// Towers that nobody has drawn: where one stands in the outline of a church or a town hall.
import { ringArea } from './geo.js';

const far = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]), clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const holds = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };

/** The smallest rectangle around an outline: its middle, the way of its longer side, how long and how wide it is and which share of it the outline fills. */
export function boxed(r) {
  let best = null; for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const l = far(r[i], r[j]); if (l < 1e-6) continue; const ux = (r[i][0] - r[j][0]) / l, uy = (r[i][1] - r[j][1]) / l; let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; for (const p of r) { const u = p[0] * ux + p[1] * uy, v = p[1] * ux - p[0] * uy; if (u < a) a = u; if (u > b) b = u; if (v < c) c = v; if (v > d) d = v; }
    const A = (b - a) * (d - c); if (!best || A < best.A - 1e-9) best = { A, ux, uy, a, b, c, d };
  }
  if (!best) return null; let { A, ux, uy, a, b, c, d } = best; const u = (a + b) / 2, v = (c + d) / 2, x = u * ux - v * uy, y = u * uy + v * ux; let l = b - a, w = d - c; if (w > l) { [l, w] = [w, l]; [ux, uy] = [-uy, ux]; } return { x, y, ux, uy, l, w, full: Math.abs(ringArea(r)) / (A || 1) };
}

/** An outline without corners that are none, without steps of a few centimetres and with whole corners where they are cut off. */
function calm(ring, s) {
  let r = ring.filter((p, i) => far(p, ring[(i + 1) % ring.length]) > 0.05 * s); const n = () => r.length, at = i => r[(i + n()) % n()];
  for (let i = 0; i < n() && n() > 5; i++) {
    const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2); if (far(b, c) > 0.9 * s) continue; const ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - d[0], vy = c[1] - d[1], k = ux * vy - uy * vx; if (Math.abs(k) < 0.5 * Math.hypot(ux, uy) * Math.hypot(vx, vy)) continue;
    const u = ((c[0] - b[0]) * vy - (c[1] - b[1]) * vx) / k, p = [b[0] + ux * u, b[1] + uy * u]; if (far(p, b) > s || far(p, c) > s) continue; r = r.filter(q => q !== c).map(q => q === b ? p : q); i = Math.max(-1, i - 2);
  }
  for (let go = true; go && n() > 4;) { go = false; for (let i = 0; i < n(); i++) { const a = at(i - 1), b = at(i), c = at(i + 1), l = far(a, c); if (l && Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / l < 0.2 * s) { r = r.filter(q => q !== b); go = true; break; } } } return r;
}

/**
 * The places where a square piece stands out of an outline, as a tower does: [{ x, y, w, t, out }]: the middle of a square whose outer wall is the outer wall of that piece, its side, the direction of that wall in radians and how far it
 * stands out. s: one metre in the unit of the outline.
 */
export function juts(ring, s = 1) {
  const r = calm(ringArea(ring) < 0 ? ring.slice().reverse() : ring, s), n = r.length, out = []; if (n < 6) return out;
  const turn = i => { const a = r[(i + n - 1) % n], b = r[i % n], c = r[(i + 1) % n]; return Math.atan2((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])) * 180 / Math.PI; };
  for (let i = 0; i < n; i++) {
    const a = r[(i + n - 1) % n], b = r[i], c = r[(i + 1) % n], d = r[(i + 2) % n], w = far(b, c); if (w < 2.4 * s || w > 12 * s || Math.abs(turn(i) - 90) > 22 || Math.abs(turn(i + 1) - 90) > 22) continue;
    // it stands out as far as the shorter of its sides that end in a corner of the house
    const deep = Math.min(turn(i + n - 1) < -40 ? far(a, b) : Infinity, turn(i + 2) < -40 ? far(c, d) : Infinity); if (deep < 0.7 * s || deep > 1.8 * w) continue;
    const ux = (c[0] - b[0]) / w, uy = (c[1] - b[1]) / w; out.push({ x: (b[0] + c[0]) / 2 - uy * w / 2, y: (b[1] + c[1]) / 2 + ux * w / 2, w, t: Math.atan2(uy, ux), out: deep });
  }
  return out;
}
/** A square around a point, one of its sides along t. */
export const square = (x, y, w, t) => { const c = Math.cos(t) * w / 2, s = Math.sin(t) * w / 2; return [[x - c + s, y - s - c], [x + c + s, y + s - c], [x + c - s, y + s + c], [x - c - s, y - s + c]]; };

/** Whether a height belongs to a tower and not to the house: it is far above the houses around and above what a house of that size reaches. beside: the usual height there, m2: how big the house is, usual: how high a church of that size is. */
export const steep = (H, beside, m2, usual = 0) => usual ? H > 1.8 * usual + 2 : H > Math.max(2 * beside, 1.35 * (12 + 0.25 * Math.sqrt(m2)));

/**
 * Where the tower stands on a house whose height on the map is that of its tower: { x, y, w, t } as juts() gives it, or null when there is no room for one. A piece that stands out like a tower is its place, else a church has it at its
 * western end and any other house in the middle of its front, which is the long wall with the most room before it.
 * ring: the outline, s: one metre in its unit, H: how high the tower is, west: the direction of the west [x, y], open(x, y): nothing is built there.
 */
export function crowned(ring, s, { H, holy = false, west = [-1, 0], open = () => true }) {
  const r = ringArea(ring) < 0 ? ring.slice().reverse() : ring, q = boxed(r); if (!q) return null; const wide = Math.min(q.w, ringArea(r) / q.l * 1.15) / s, want = Math.min(holy ? clamp(0.42 * wide, 4.4, 8.5) : clamp(H / 6, 4, 8), (holy ? 0.8 : 0.5) * wide) * s, l = []; if (want < 2.4 * s) return null;
  for (const j of juts(r, s)) {
    const a = ((j.x - q.x) * q.ux + (j.y - q.y) * q.uy) / (q.l / 2), b = Math.abs((j.y - q.y) * q.ux - (j.x - q.x) * q.uy), fit = Math.abs(Math.log(j.w / want)); if (fit > 0.75) continue;
    // the tower of a church stands on its long axis; what stands out at the side is more often the sacristy
    l.push({ ...j, v: holy ? Math.sign(a) * (q.ux * west[0] + q.uy * west[1]) + (Math.abs(a) > 0.5 && b < 0.25 * q.w ? 1 : -0.6) - fit : 1 - fit });
  }
  if (holy) for (const e of [1, -1]) {
    const g = e * (q.l / 2 - want * 0.52), X = q.x + q.ux * g, Y = q.y + q.uy * g, at = []; for (let k = 0, j = r.length - 1; k < r.length; j = k++) { const a = (r[j][0] - X) * q.ux + (r[j][1] - Y) * q.uy, b = (r[k][0] - X) * q.ux + (r[k][1] - Y) * q.uy; if (a > 0 !== b > 0) { const t = a / (a - b); at.push((r[j][0] + (r[k][0] - r[j][0]) * t - X) * -q.uy + (r[j][1] + (r[k][1] - r[j][1]) * t - Y) * q.ux); } }
    at.sort((a, b) => a - b); let u = null; for (let k = 0; k + 1 < at.length; k += 2) if (!u || at[k + 1] - at[k] > u[1] - u[0]) u = [at[k], at[k + 1]]; if (!u || u[1] - u[0] < want * 0.75) continue;
    const w = u[1] - u[0], m = (u[0] + u[1]) / 2; l.push({ x: X - q.uy * m, y: Y + q.ux * m, w: want, t: Math.atan2(q.uy, q.ux), v: e * (q.ux * west[0] + q.uy * west[1]) + (w > 0.8 * want && w < 1.7 * want && w < 0.75 * q.w ? 0.9 : 0) });
  } else r.forEach((a, i) => {
    const b = r[(i + 1) % r.length], d = far(a, b); if (d < 1.4 * want) return; const ux = (b[0] - a[0]) / d, uy = (b[1] - a[1]) / d, mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, x = mx - uy * (want / 2 - 0.5 * s), y = my + ux * (want / 2 - 0.5 * s); if (!holds(r, mx - uy * want * 0.9, my + ux * want * 0.9)) return;
    let room = 0; for (const g of [2, 5, 9, 14, 20, 28]) { if (!open(mx + uy * g * s, my - ux * g * s)) break; room = g; } l.push({ x, y, w: want, t: Math.atan2(uy, ux), v: 0.022 * room + 0.25 * d / q.l - 0.35 });
  });
  const best = l.reduce((p, q) => !p || q.v > p.v ? q : p, null); return best && { x: best.x, y: best.y, w: best.w, t: best.t };
}
/** How high the roof of such a tower is: slender, more so on a gothic church, but never most of what stands out of the house. */
export const helm = (w, up, b = {}) => Math.min((b.kind === 'church' && (/goth/i.test(b.style) || b.year > 1840 && b.year < 1920 || b.year && b.year < 1580) ? 2.6 : 1.7) * w, up * 0.6);
