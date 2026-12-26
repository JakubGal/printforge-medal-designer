// What wide maps are made of: in a map of a whole city most houses are far smaller than anything a nozzle can print. They are drawn as mapmakers do it, as calm blocks between the streets,
// each as high as its houses are on average. Also here: quick ways to draw lines of a width and to clean thousands of small green areas.
import { contours } from './terrain.js';
import { cover, distance2, fill } from './raster.js';
import { ringArea, simplify } from './geo.js';

/** Is a house so small on this map that it can only be shown as part of a block? */
export const isWide = ({ scale, D }) => 18 * scale < 1.4 * D.wall + D.gap;

/** Lines drawn with a pen of this width, each as one closed outline; where one crosses itself or others, uniting them (what is positive counts) sorts it out. */
export function ribbons(lines, width, out = []) {
  const r = width / 2, turn = (to, c, a, by, n) => { for (let k = 1; k < n; k++) { const w = a + by * k / n; to.push([c[0] + r * Math.cos(w), c[1] + r * Math.sin(w)]); } };
  for (const line of lines) {
    const p = [line[0]]; for (const q of line) { const o = p.at(-1); if (Math.abs(q[0] - o[0]) + Math.abs(q[1] - o[1]) > 1e-3) p.push(q); } const n = p.length; if (n < 2) { const o = []; turn(o, p[0], 0, 2 * Math.PI, 9); out.push(o); continue; }
    const way = i => Math.atan2(p[i + 1][1] - p[i][1], p[i + 1][0] - p[i][0]), right = [], left = []; let a = way(0); const put = (o, c, w) => o.push([c[0] + r * Math.cos(w), c[1] + r * Math.sin(w)]);
    put(right, p[0], a - Math.PI / 2); put(left, p[0], a + Math.PI / 2);
    for (let i = 1; i < n; i++) {
      put(right, p[i], a - Math.PI / 2); put(left, p[i], a + Math.PI / 2); if (i === n - 1) break; const b = way(i); let d = b - a; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; const steps = Math.ceil(Math.abs(d) / 0.7);
      if (Math.abs(d) < 0.25) { const m = a + d / 2, k = 1 / Math.cos(d / 2); for (const [o, s] of [[right, -1], [left, 1]]) o[o.length - 1] = [p[i][0] + r * k * Math.cos(m + s * Math.PI / 2), p[i][1] + r * k * Math.sin(m + s * Math.PI / 2)]; }
      else { if (d > 0) turn(right, p[i], a - Math.PI / 2, d, steps); else turn(left, p[i], a + Math.PI / 2, d, steps); put(right, p[i], b - Math.PI / 2); put(left, p[i], b + Math.PI / 2); } a = b;
    }
    turn(right, p[n - 1], a - Math.PI / 2, Math.PI, 4); left.reverse(); const o = right.concat(left); turn(o, p[0], way(0) + Math.PI / 2, Math.PI, 4); out.push(o);
  }
  return out;
}

const grid = (lay, px) => { let [x0, y0, x1, y1] = lay.box; if (lay.tile) [x0, y0] = [x0, y0].map((v, i) => Math.floor((v + lay.tile.at[i]) / px) * px - lay.tile.at[i]);      // tiles side by side have their pixels in line
  return { px, W: Math.ceil((x1 - x0) / px) + 8, H: Math.ceil((y1 - y0) / px) + 8, ox: x0 - 4 * px, oy: y0 - 4 * px }; };

/**
 * Closes gaps narrower than 2 * shut in a mask of pixels, then drops what is thinner than 2 * open, and gives the outlines, moved out by grow. All in pixels; the edges come from distances, so they are smooth and not in steps.
 */
function tidied({ W, H, px, ox, oy }, mask, shut, open, grow, tol) {
  const a = distance2(W, H, i => mask[i]), r2 = shut * shut, b = distance2(W, H, i => a[i] > r2); let f = new Float32Array(W * H), at = shut + open;
  if (open > 0) { const lim = at * at, c = distance2(W, H, i => b[i] >= lim); for (let i = 0; i < f.length; i++) f[i] = open + grow - Math.sqrt(c[i]); } else for (let i = 0; i < f.length; i++) f[i] = Math.sqrt(b[i]) - shut + grow;
  const out = []; for (const r of contours({ x0: ox + px / 2, y0: oy + px / 2, nx: W, ny: H, g: px }, f, 0)) { const q = simplify([...r, r[0]], tol); q.pop(); if (q.length > 2) out.push(q); } return out;
}

/** Thousands of small areas (rings in mm) as a few clean ones: gaps under `gap` are closed, parts thinner than `wall` left out. Works on pixels, so its time does not depend on how many there are. */
export function merged(lay, rings, gap, wall, { area, hole }) {
  const g = grid(lay, Math.max(gap / 2.4, lay.innerW / 1900)), mask = new Uint8Array(g.W * g.H); fill(mask, g.W, g.H, rings.map(r => r.map(p => [(p[0] - g.ox) / g.px, (p[1] - g.oy) / g.px]))); return tidied(g, mask, gap / 2 / g.px, wall / 2 / g.px, 0, 0.05).filter(r => { const a = ringArea(r); return a > 0 ? a >= area : -a >= hole; });
}

/**
 * The buildings of a wide map: small ones become blocks {rings, h, area, kind: 'block'}, big and tall ones and what has a kind of its own stay as they are.
 * lanes: the streets that part the blocks, [{lines, width}]; keep: rings that stay free (water, rails).
 */
export function blocks(K, list, { lanes, keep, lay }) {
  const { D, scale: s } = lay, m2 = s * s, small = b => !b.kind && (b.area < 700 * m2 && b.h < 20 || b.area < 250 * m2), g = grid(lay, Math.max(D.gap * 0.45, lay.innerW / 1900)), { W, H, px, ox, oy } = g, few = new Float32Array(W * H), high = new Float32Array(W * H), own = []; let n = 0;
  for (const b of list) { if (!small(b)) { own.push(b); continue; } n++; for (const r of b.rings.slice(0, 1)) cover(W, H, [r.map(p => [(p[0] - ox) / px, (p[1] - oy) / px])], (i, v) => { few[i] = Math.min(1, few[i] + v); high[i] += v * b.h; }); }
  if (!n) return list; const slim = 1.4 * D.wall, rs = tidied(g, few.map(v => v > 0.28 ? 1 : 0), Math.max(D.gap * 0.8, 21 * s) / px, 0, Math.max(0.05, 2.5 * s) / px, 0.11); if (!rs.length) return own;
  const found = K.sync(() => {
    const cut = [...lanes.map(l => K.section(ribbons(l.lines, l.width))), ...(keep.length ? [K.section(keep)] : [])], seg = ['Miter', 2]; let c = K.section(rs); if (cut.length) c = c.subtract(K.CrossSection.union(cut)); c = c.offset(-slim / 2, ...seg).offset(slim / 2, ...seg).simplify(0.05); return c.isEmpty() ? [] : c.toPolygons();
  });
  const outer = found.filter(r => ringArea(r) > 2 * slim * slim).map(r => ({ rings: [r], box: r.reduce((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])], [1e9, 1e9, -1e9, -1e9]) })).sort((a, b) => ringArea(b.rings[0]) - ringArea(a.rings[0])), id = new Int32Array(W * H);
  outer.forEach((o, i) => fill(id, W, H, [o.rings[0].map(p => [(p[0] - ox) / px, (p[1] - oy) / px])], i + 1)); const sum = new Float64Array(outer.length * 2 + 2); for (let i = 0; i < id.length; i++) if (id[i] && few[i]) { sum[id[i] * 2] += few[i]; sum[id[i] * 2 + 1] += high[i]; }
  for (const h of found) if (ringArea(h) < -3 * D.gap * D.gap) { let best = null; for (const o of outer) { const [x, y] = h[0], b = o.box; if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue; let c = false; const r = o.rings[0]; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; if (c) best = o; } best?.rings.push(h); }
  outer.forEach((o, i) => { const area = o.rings.reduce((a, r) => a + ringArea(r), 0), v = sum[(i + 1) * 2]; if (v * px * px > 0.11 * area) own.push({ rings: o.rings, h: sum[(i + 1) * 2 + 1] / v, area, kind: 'block' }); }); return own;
}
