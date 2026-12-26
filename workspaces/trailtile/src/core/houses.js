// Buildings and trees, one closed solid each: windows floor by floor, true roofs, spires, domes and chimneys. Made for resin printers; with NOZZLE for ordinary ones, too.
// Walls and roofs are cut into triangles right here, without the solid-geometry library, so that a whole old town takes about a second. Close up, from about half a
// millimetre per metre on, everything that stands out is added: frames, sills, cornices, tiles, dormers, buttresses (second half of this file).
import { ringArea, simplify } from './geo.js';
import { treeRows } from './trees.js';
import { rounded, turned, sure, moved, along, steps, bend, hub } from './round.js';

/** mm, what a resin printer still shows: widths of a window and of the wall beside it, depth of a window, width of a parapet and of the tip of a spire. */
const MIN = { window: 0.12, pier: 0.12, deep: 0.09, rib: 0.15, tip: 0.2 };
/** The same for nozzles of 0.4 mm (layers of 0.2 mm) and 0.2 mm (layers of 0.12 mm). bar: the narrowest raised line, line: a layer, out: how far something has to stand out to be seen. */
export const NOZZLE = { standard: { window: 0.5, pier: 0.5, deep: 0.35, rib: 0.6, tip: 0.8, bar: 0.42, line: 0.2, out: 0.2 }, fine: { window: 0.3, pier: 0.28, deep: 0.22, rib: 0.3, tip: 0.45, bar: 0.22, line: 0.12, out: 0.12 } };
const limits = min => { const m = { ...MIN, ...min }; m.bar ||= 0.7 * m.rib; m.line ||= 0.35 * m.rib; m.out ||= 0.58 * m.deep; return m; };
const FINE = 0.012, NEAR = 0.004, OUT = 0.1, RAD = Math.PI / 180;   // outlines are simplified by FINE, points closer than NEAR become one, `open` is asked this far outside a wall
const SHAPES = ['flat', 'gabled', 'hipped', 'half-hipped', 'pyramidal', 'skillion', 'mansard', 'gambrel', 'round', 'dome', 'onion', 'cone'], ENDS = new Set(['gabled', 'half-hipped', 'gambrel', 'round']), TIERS = new Set(['pyramidal', 'cone', 'dome', 'onion']);
/** Metres: from window to window, width of a window, height of a floor; and the share of the floor that a window is high. */
const HOME = { step: 2.9, wide: 1.2, high: 0.52, floor: 3, door: true }, WALLS = { house: HOME, flats: HOME, other: HOME, office: { step: 3.2, wide: 2.2, high: 0.55, floor: 3.5 }, glass: { step: 2.6, floor: 3.5, grid: true }, castle: { step: 4, wide: 1.4, high: 0.55, floor: 4, door: true }, hall: { step: 5.5, wide: 4, band: true }, church: { step: 5.5, wide: 1.1, lancets: true }, tower: { wide: 0.9, lone: true } };
/** Pitch of a roof in degrees, and how far up it goes at most (metres from the wall, share of the height of the house). */
const PITCH = { house: [36, 44, 6.5, 0.5], flats: [33, 38, 7, 0.5], other: [32, 40, 6.5, 0.5], castle: [42, 46, 8, 0.5], church: [50, 54, 12, 0.6], hall: [10, 10, 40, 0.35], tower: [58, 62, 9, 0.5], garage: [22, 26, 4, 0.4], shed: [20, 28, 4, 0.45], canopy: [8, 12, 20, 0.4], office: [14, 18, 12, 0.35], glass: [14, 18, 12, 0.35], chimney: [30, 30, 2, 0.2] };

const fail = why => { throw new Error(why); };
const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), num = (v, or = 0) => Number.isFinite(+v) && v !== null && v !== '' ? +v : or;
/** Numbers that look thrown but are always the same for the same building. */
function dice(...key) { let h = 2166136261; for (const q of key.join()) h = Math.imul(h ^ q.charCodeAt(0), 16777619); return () => { h = h + 0x6d2b79f5 | 0; let t = Math.imul(h ^ h >>> 15, 1 | h); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
/** How wide a shape is, as if it were a rectangle. */
const widthOf = r => { let l = 0; r.forEach((p, i) => { const q = r[(i + 1) % r.length]; l += Math.hypot(q[0] - p[0], q[1] - p[1]) / 2; }); return (l - Math.sqrt(Math.max(0, l * l - 4 * Math.abs(ringArea(r))))) / 2; };
/** A circle, more or less: a tank, a drum, a round tower. */
const roundish = r => { let l = 0; r.forEach((p, i) => { const q = r[(i + 1) % r.length]; l += Math.hypot(q[0] - p[0], q[1] - p[1]); }); return r.length > 7 && 4 * Math.PI * Math.abs(ringArea(r)) / (l * l) > 0.9; };
const inside = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
const away = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], k = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(p[0] - a[0] - dx * k, p[1] - a[1] - dy * k); };

// ---- outlines

/** Where two walls cross or touch, or null. */
function meeting(a, b, c, d) {
  if (Math.max(a[0], b[0]) < Math.min(c[0], d[0]) - 0.01 || Math.max(c[0], d[0]) < Math.min(a[0], b[0]) - 0.01 || Math.max(a[1], b[1]) < Math.min(c[1], d[1]) - 0.01 || Math.max(c[1], d[1]) < Math.min(a[1], b[1]) - 0.01) return null;
  const s = side(c, d, a), t = side(c, d, b), u = side(a, b, c), v = side(a, b, d); if (s * t < 0 && u * v < 0) { const k = s / (s - t); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; }
  return [[a, c, d], [b, c, d], [c, a, b], [d, a, b]].find(q => away(...q) < 0.002)?.[0] || null;
}
const touching = (r, q) => r.some((a, i) => q.some((c, j) => meeting(a, r[(i + 1) % r.length], c, q[(j + 1) % q.length])));

/** Curves drawn with many tiny walls get fewer and longer ones, all alike and about `least` long, where that moves the wall by hardly more than a pixel: else no window would fit. */
function curves(r, least) {
  const n = r.length; if (n < 9) return r; const len = r.map((p, i) => Math.hypot(r[(i + 1) % n][0] - p[0], r[(i + 1) % n][1] - p[1]));
  // corners at which a curve goes on: short walls on both sides, and not much of a turn
  const on = r.map((p, i) => { const h = (i + n - 1) % n, a = r[h], b = r[(i + 1) % n]; return !p[2] && !a[2] && Math.max(len[h], len[i]) < 1.3 * least && ((p[0] - a[0]) * (b[0] - p[0]) + (p[1] - a[1]) * (b[1] - p[1])) / (len[h] * len[i]) > 0.8; });
  const first = on.indexOf(false), loop = first < 0, at = i => r[((loop ? 0 : first) + i) % n], out = [];
  for (let i = 0, j; i < n; i = j) {
    out.push(at(i)); for (j = i + 1; j < n && on[((loop ? 0 : first) + j) % n]; j++); const way = [0]; for (let q = i; q < j; q++) way.push(way.at(-1) + Math.hypot(at(q + 1)[0] - at(q)[0], at(q + 1)[1] - at(q)[1])); const all = way.at(-1);
    const spot = d => { let q = 0; while (q < j - i - 1 && way[q + 1] < d) q++; const a = at(i + q), b = at(i + q + 1), k = (d - way[q]) / (way[q + 1] - way[q]); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; };
    for (let k = Math.max(loop ? 8 : 1, Math.floor(all / least)); ; k++) {
      if (k >= j - i) { for (let q = i + 1; q < j; q++) out.push(at(q)); break; }
      const p = Array.from({ length: k + 1 }, (_, q) => spot(all * q / k)); if (way.every((d, q) => { const m = Math.min(k - 1, Math.floor(d / all * k)); return away(at(i + q), p[m], p[m + 1]) < 0.04; })) { out.push(...p.slice(1, -1)); break; }
    }
  }
  return out;
}
/** An outline without doubled, needless and crossing points, counter-clockwise; null when nothing useful is left. how: what tells round walls from straight ones, see round.js; they get their bow as a third number. */
function neat(ring, least = 0, how = null) {
  let r = []; const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]); for (const p of ring || []) if (Number.isFinite(p?.[0] + p?.[1]) && (!r.length || far(p, r.at(-1)) > FINE)) r.push([p[0], p[1]]); while (r.length > 1 && far(r[0], r.at(-1)) <= FINE) r.pop();
  if (r.length < 3) return null;
  // simplified in two halves that meet at points which are corners for certain
  const most = k => { let d = -1, j = 0; r.forEach((p, i) => { const q = far(p, r[k]); if (q > d) { d = q; j = i; } }); return j; }, a = most(0), b = most(a), i = Math.min(a, b), j = Math.max(a, b); r = [...simplify(r.slice(i, j + 1), FINE).slice(0, -1), ...simplify([...r.slice(j), ...r.slice(0, i + 1)], FINE).slice(0, -1)];
  // steps shorter than a pixel and needles without any width
  for (let k = 0; k < r.length && r.length > 2;) { const n = r.length, p = r[(k + n - 1) % n], q = r[k], s = r[(k + 1) % n], u = far(p, q), v = far(q, s), dot = ((q[0] - p[0]) * (s[0] - q[0]) + (q[1] - p[1]) * (s[1] - q[1])) / (u * v || 1); if (v < 0.025 || dot < -0.9995 || Math.abs(side(p, q, s)) < 1e-9) { r.splice(k, 1); k = Math.max(0, k - 2); } else k++; }
  if (how) { if (r.length > 2 && ringArea(r) < 0) r.reverse(); r = rounded(r, { ...how, least }); } if (least) r = curves(r, least);
  // where it crosses itself, only the bigger part stays
  for (let round = 0; r.length > 2; round++) {
    let hit = null; const n = r.length; for (let k = 0; k < n && !hit; k++) for (let m = k + 2; m < n; m++) { if (!k && m === n - 1) continue; const x = meeting(r[k], r[k + 1], r[m], r[(m + 1) % n]); if (x) { hit = [k, m, x]; break; } }
    if (!hit) return sure(ringArea(r) > 0 ? r : turned(r)); if (round > 30) return null;
    const [k, m, x] = hit, one = [x, ...r.slice(k + 1, m + 1)], two = [x, ...r.slice(m + 1), ...r.slice(0, k + 1)]; r = (Math.abs(ringArea(one)) > Math.abs(ringArea(two)) ? one : two).filter((p, q, l) => far(p, l[(q + 1) % l.length]) > FINE);
  }
  return null;
}
/** The same outline, everywhere d wider. */
function wider(r, d) {
  const n = r.length, o = r.map((b, i) => { const a = r[(i + n - 1) % n], c = r[(i + 1) % n], lu = Math.hypot(b[0] - a[0], b[1] - a[1]), lv = Math.hypot(c[0] - b[0], c[1] - b[1]), ux = (b[0] - a[0]) / lu, uy = (b[1] - a[1]) / lu, vx = (c[0] - b[0]) / lv, vy = (c[1] - b[1]) / lv, k = d / Math.max(0.35, 1 + ux * vx + uy * vy); return [b[0] + (uy + vy) * k, b[1] - (ux + vx) * k]; });
  return neat(o) || r;
}
/** Outline and courtyards of a building, clean and apart from each other. Yards too narrow for the resin to run out are filled. */
function outlines(rings, least, need, how) {
  // a mast or a thin chimney grows first, it is too small to be tidied up
  let raw = rings[0].filter(p => Number.isFinite(p?.[0] + p?.[1])); const w = raw.length > 2 ? widthOf(raw) : 0; if (w > 0.03 && w < 0.12 && w < need && Math.abs(ringArea(raw)) < 2.5 * w * w) { const cx = raw.reduce((s, p) => s + p[0], 0) / raw.length, cy = raw.reduce((s, p) => s + p[1], 0) / raw.length; raw = raw.map(p => [cx + (p[0] - cx) * need / w, cy + (p[1] - cy) * need / w]); }
  const outer = neat(raw, least, how); if (!outer || ringArea(outer) < 0.004) return null; const out = [outer];
  for (const h of rings.slice(1)) {
    let r = neat(h, least, how); if (!r || widthOf(r) < 0.3) continue; const n = r.length, cx = r.reduce((s, p) => s + p[0], 0) / n, cy = r.reduce((s, p) => s + p[1], 0) / n, apart = q => q.every(p => inside(outer, p[0], p[1])) && !out.some((o, i) => touching(q, o) || q.some(p => o.some((a, j) => away(p, a, o[(j + 1) % o.length]) < 0.1)) || o.some(p => q.some((a, j) => away(p, a, q[(j + 1) % q.length]) < 0.1)) || (i && (inside(o, ...q[0]) || inside(q, ...o[0]))));
    for (const k of [1, 0.95, 0.88, 0.8]) { const q = k < 1 ? moved(r, cx * (1 - k), cy * (1 - k), k) : r; if (apart(q)) { out.push(turned(q)); break; } }
  }
  return out;
}

// ---- triangles

class Solid {
  constructor(x, y) { this.x = x; this.y = y; this.p = []; this.t = []; this.d = []; this.windows = 0; this.shells = [{ p: 0, t: 0, role: 'body' }]; this.lost = []; }
  at(x, y, z, deep = 0) { this.p.push(x, y, z); this.d.push(deep); return this.d.length - 1; }
  tri(a, b, c) { this.t.push(a, b, c); }
  /** Makes one piece that is closed in itself. It is left out when that does not work: then nothing but an ornament is missing. */
  piece(role, make, into) { const p = this.d.length, t = this.t.length, w = this.windows; try { make(); if (!(this.volume(t) > 1e-7)) fail('an empty piece'); this.shells.push({ p, t, role, into }); } catch (e) { this.p.length = 3 * p; this.d.length = p; this.t.length = t; this.windows = w; this.lost.push(e); } }
  volume(from) { const { p, t } = this, o = t[from] * 3; let v = 0; for (let i = from; i < t.length; i += 3) { const [a, b, c] = [t[i] * 3, t[i + 1] * 3, t[i + 2] * 3], ax = p[a] - p[o], ay = p[a + 1] - p[o + 1], az = p[a + 2] - p[o + 2], bx = p[b] - p[o], by = p[b + 1] - p[o + 1], bz = p[b + 2] - p[o + 2], cx = p[c] - p[o], cy = p[c + 1] - p[o + 1], cz = p[c + 2] - p[o + 2]; v += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx); } return v / 6; }
  /**
   * A piece through rings of points [x, y, z], all with the same number of them; which way round does not matter. round: the last ring meets the first one. flat: the shape of the two
   * ends as a flat polygon, needed when it is not convex. lid: cuts the far end into triangles itself. into: it reaches deep into the roof.
   */
  loft(rings, { round = false, flat = null, lid = null, role = 'wall', into = false } = {}) {
    this.piece(role, () => {
      const t0 = this.t.length, n = rings[0].length, m = rings.length, ids = rings.map(r => r.map(p => this.at(p[0], p[1], p[2])));
      for (let i = 0; i < (round ? m : m - 1); i++) for (let j = 0; j < n; j++) { const k = (j + 1) % n, a = ids[i], b = ids[(i + 1) % m]; this.tri(a[j], a[k], b[k]); this.tri(a[j], b[k], b[j]); }
      if (!round) {
        const back = flat && ringArea(flat) < 0, list = flat ? tile([(back ? flat.map((_, i) => n - 1 - i) : flat.map((_, i) => i)).map(i => [flat[i][0], flat[i][1], i])]) : Array.from({ length: n - 2 }, (_, i) => [0, i + 1, i + 2]).flat(), end = ids.at(-1);
        for (let i = 0; i < list.length; i += 3) { const [a, b, c] = back ? [list[i], list[i + 2], list[i + 1]] : [list[i], list[i + 1], list[i + 2]]; this.tri(ids[0][a], ids[0][c], ids[0][b]); if (!lid) this.tri(end[a], end[b], end[c]); }
        if (lid) this.t.push(...lid(end));
      }
      if (this.volume(t0) < 0) for (let i = t0; i < this.t.length; i += 3) { const a = this.t[i + 1]; this.t[i + 1] = this.t[i + 2]; this.t[i + 2] = a; }
    }, into);
  }
  /** Bends every piece that stands on a round wall, but not the body, which has been bent already. */
  bow(walls) {
    const L = this.shells, end = [...L.slice(1).map(q => [q.p, q.t]), [this.d.length, this.t.length]], p = this.p, d = this.d, t = this.t, n0 = end[0][0], put = (to, from, add = 0) => { for (const v of from) to.push(v + add); }, reach = walls.map(w => { const { x, y, r, a, da } = w.bow, P = [a, a + da / 2, a + da].map(q => [x + Math.cos(q) * r, y + Math.sin(q) * r]), m = 1.5 * (w.outer + w.inner); return [Math.min(...P.map(q => q[0])) - m, Math.min(...P.map(q => q[1])) - m, Math.max(...P.map(q => q[0])) + m, Math.max(...P.map(q => q[1])) + m]; });
    this.p = p.slice(0, n0 * 3); this.d = d.slice(0, n0); this.t = t.slice(0, end[0][1]);
    for (let i = 1; i < L.length; i++) {
      const q = L[i], [P, T] = end[i], b = [1e9, 1e9, -1e9, -1e9]; for (let j = q.p * 3; j < P * 3; j += 3) { b[0] = Math.min(b[0], p[j]); b[1] = Math.min(b[1], p[j + 1]); b[2] = Math.max(b[2], p[j]); b[3] = Math.max(b[3], p[j + 1]); }
      const pos = p.slice(q.p * 3, P * 3), deep = d.slice(q.p, P), tri = t.slice(q.t, T).map(v => v - q.p), near = walls.filter((_, k) => reach[k][0] < b[2] && reach[k][2] > b[0] && reach[k][1] < b[3] && reach[k][3] > b[1]); if (near.length) bend(pos, deep, tri, near); q.p = this.d.length; q.t = this.t.length; put(this.p, pos); put(this.d, deep); put(this.t, tri, q.p);
    }
  }
  /** Takes out the points that no triangle needs any more. */
  tidy() {
    const n = this.d.length, used = new Uint8Array(n); for (const v of this.t) used[v] = 1; if (!used.includes(0)) return; const to = new Uint32Array(n + 1), p = this.p, d = this.d; let o = 0;
    for (let i = 0; i < n; i++) { to[i] = o; if (!used[i]) continue; p[o * 3] = p[i * 3]; p[o * 3 + 1] = p[i * 3 + 1]; p[o * 3 + 2] = p[i * 3 + 2]; d[o++] = d[i]; } to[n] = o; p.length = o * 3; d.length = o; this.t = this.t.map(v => to[v]); for (const q of this.shells) q.p = to[q.p];
  }
  mesh() { const pos = new Float32Array(this.p.length); for (let i = 0; i < pos.length; i += 3) { pos[i] = this.p[i] + this.x; pos[i + 1] = this.p[i + 1] + this.y; pos[i + 2] = this.p[i + 2]; } return { pos, tri: new Uint32Array(this.t) }; }
}

/** Cuts a flat area into triangles: rings of [x, y, number], the outer one counter-clockwise, holes clockwise. Gives the numbers, three by three. */
export function tile(rings) {
  let r = rings[0]; const rest = rings.slice(1), same = (a, b) => a[0] === b[0] && a[1] === b[1], turn = (l, i, q) => { const a = l[(i + l.length - 1) % l.length], b = l[i], c = l[(i + 1) % l.length], u = side(a, b, q) > 0, v = side(b, c, q) > 0; return side(a, b, c) > 0 ? u && v : u || v; };
  // a hole is joined to the outline by the shortest line that crosses nothing
  while (rest.length) {
    let best = null, near = Infinity; const all = [r, ...rest], clear = (p, q) => all.every(l => l.every((a, i) => { const b = l[(i + 1) % l.length]; return same(a, p) || same(a, q) || same(b, p) || same(b, q) || side(p, q, a) * side(p, q, b) > 0 || side(a, b, p) * side(a, b, q) > 0; }));
    rest.forEach((h, k) => h.forEach((q, j) => r.forEach((p, i) => { const d = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2; if (d < near && turn(r, i, q) && turn(h, j, p) && clear(p, q)) { near = d; best = [i, k, j]; } })));
    if (!best) fail('a hole without a way out'); const [i, k, j] = best, [h] = rest.splice(k, 1); r = [...r.slice(0, i + 1), ...h.slice(j), ...h.slice(0, j + 1), ...r.slice(i)];
  }
  const n = r.length, out = [], prev = r.map((_, i) => (i + n - 1) % n), next = r.map((_, i) => (i + 1) % n), size = (a, b, c) => Math.max((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2, (b[0] - c[0]) ** 2 + (b[1] - c[1]) ** 2, (c[0] - a[0]) ** 2 + (c[1] - a[1]) ** 2);
  // the best-shaped corner is always cut off first
  const worth = i => { const a = r[prev[i]], b = r[i], c = r[next[i]], A = side(a, b, c); if (A < 1e-9) return -1; for (let k = next[next[i]]; k !== prev[i]; k = next[k]) { const p = r[k]; if (side(a, b, p) > -1e-10 && side(b, c, p) > -1e-10 && side(c, a, p) > -1e-10 && !same(p, a) && !same(p, b) && !same(p, c)) return -1; } return A / size(a, b, c); };
  const w = r.map((_, i) => worth(i)); let left = n, at = 0;
  while (left > 2) {
    let best = -1, b = -1; const find = () => { best = -1; b = -1; for (let k = 0, i = at; k < left; k++, i = next[i]) if (w[i] > best) { best = w[i]; b = i; } }; find();
    if (best <= 0) { for (let k = 0, i = at; k < left; k++, i = next[i]) w[i] = worth(i); find(); }
    // folded back by less than the printer can show: the least bad corner will do
    if (best <= 0) { let least = -0.006; for (let k = 0, i = at; k < left; k++, i = next[i]) { const q = [r[prev[i]], r[i], r[next[i]]], v = side(...q) / Math.sqrt(size(...q)); if (v > least) { least = v; b = i; } } if (b < 0) fail(`${left} of ${n} corners left`); }
    const a = prev[b], c = next[b]; out.push([r[a], r[b], r[c]]); next[a] = c; prev[c] = a; at = a; left--; if (left > 2) { w[a] = worth(a); w[c] = worth(c); }
  }
  return smooth(out, size).flatMap(t => t.map(p => p[2]));
}
/** Turns the diagonal under triangles that are hardly more than a line. */
function smooth(tris, size) {
  const thin = t => side(...t) / Math.sqrt(size(...t));
  for (let round = 0; round < 12; round++) {
    let done = true;
    for (const t of tris) {
      if (thin(t) > 0.003) continue; const l = [0, 1, 2].map(i => (t[i][0] - t[(i + 1) % 3][0]) ** 2 + (t[i][1] - t[(i + 1) % 3][1]) ** 2), i = l.indexOf(Math.max(...l)), a = t[i], b = t[(i + 1) % 3], c = t[(i + 2) % 3];
      const u = tris.find(q => q !== t && q.some((p, k) => p[2] === b[2] && q[(k + 1) % 3][2] === a[2])); if (!u) continue; const d = u.find(p => p[2] !== a[2] && p[2] !== b[2]), one = [c, a, d], two = [d, b, c]; if (!d || side(...one) <= 0 || side(...two) <= 0 || Math.min(thin(one), thin(two)) <= Math.min(thin(t), thin(u)) * 1.01) continue;
      t.splice(0, 3, ...one); u.splice(0, 3, ...two); done = false;
    }
    if (done) break;
  }
  return tris;
}

/** Triangles between two lines of points [x, y, number] that both run from left to right, `low` under `high`. */
function between(S, low, high) {
  const out = [], put = (a, b, c) => out.push([a, b, c]), q = []; let i = 0, j = 0; while (i < low.length || j < high.length) { const l = j >= high.length || (i < low.length && low[i][0] <= high[j][0]); q.push(l ? low[i++] : high[j++]); q.push(l); }
  // points that could not be joined yet wait on a stack
  let wait = [q[0], q[2]], of = q[3], rest = null; const bulge = (a, b, c) => side(a, b, c) / (Math.hypot(c[0] - a[0], c[1] - a[1]) || 1);
  for (let k = 4; k < q.length; k += 2) {
    const v = q[k], l = q[k + 1];
    if (l !== of) { for (let m = 0; m + 1 < wait.length; m++) if (l) put(v, wait[m + 1], wait[m]); else put(v, wait[m], wait[m + 1]); wait = [wait.at(-1), v]; of = l; continue; }
    if (k === q.length - 2) { const r = [...wait, v]; rest = l ? r : r.reverse(); break; }
    let last = wait.pop(); while (wait.length) { const a = wait.at(-1); if (bulge(a, last, v) * (l ? 1 : -1) < 0.002) break; if (l) put(a, last, v); else put(v, last, a); last = wait.pop(); } wait.push(last, v);
  }
  if (out.some(t => side(...t) < -1e-9) || rest && area2(rest) < -1e-9) { S.t.push(...tile([[...low, ...high.slice().reverse()]])); return; }
  for (const t of out) S.tri(t[0][2], t[1][2], t[2][2]); if (rest) S.t.push(...tile([rest]));
}
const area2 = r => r.reduce((v, p, i) => { const q = r[(i + 1) % r.length]; return v + p[0] * q[1] - q[0] * p[1]; }, 0);
/** Two triangles for four points, counter-clockwise, by the diagonal that lies inside. */
const four = (S, a, b, c, d) => { if (side(a, b, c) > 1e-9 && side(a, c, d) > 1e-9) { S.tri(a[2], b[2], c[2]); S.tri(a[2], c[2], d[2]); } else { S.tri(a[2], b[2], d[2]); S.tri(b[2], c[2], d[2]); } };

// ---- roofs

/**
 * The outline moving inwards, the way a hipped roof grows. Every edge keeps its direction and runs at its own speed (0: the wall of a gable). Edges that have become
 * too short go away, corners that run into another edge cut the area in two, and each edge leaves its face of the roof behind: always closed, whatever the outline.
 */
export class Front {
  constructor(rings, rnd) {
    this.pts = []; this.faces = []; this.loops = []; this.t = this.top = 0; let wall = 0;
    for (const r of rings) {
      // every corner is moved by a hair, so that no two things ever happen at the very same time and no two edges are quite parallel
      const q = r.map(p => [p[0] + (rnd() - 0.5) * 4e-5, p[1] + (rnd() - 0.5) * 4e-5]), first = this.pts.length; for (const p of r) this.pts.push([p[0], p[1], 0]);
      this.loops.push(q.map((p, i) => { const g = q[(i + 1) % q.length], l = Math.hypot(g[0] - p[0], g[1] - p[1]), ux = (g[0] - p[0]) / l, uy = (g[1] - p[1]) / l, d = p[1] * ux - p[0] * uy; return { x: p[0], y: p[1], s: first + i, b: { ux, uy, nx: -uy, ny: ux, d, w: 1, wall: wall++ } }; }));
    }
  }
  /** Lets the edges run for the time T, or until nothing is left. False when that went wrong. */
  run(T = Infinity, speed = () => 1) {
    const t0 = this.t, edges = new Set(); let live = [], now = 0, left = 0; const node = (x, y) => this.pts.push([x, y, t0 + now]) - 1, X = v => v.x + v.vx * (now - v.t), Y = v => v.y + v.vy * (now - v.t), link = (p, n) => { p.n = n; n.p = p; };
    for (const l of this.loops) for (const q of l) if (!edges.has(q.b)) { edges.add(q.b); q.b.w = speed(q.b.wall); q.b.arcs = []; q.b.segs = []; }
    const born = (x, y, s, a, b) => {
      const v = { x, y, t: now, s, a, b, vx: 0, vy: 0, p: null, n: null, shut: Infinity, hits: [], k: 0, gone: false, seen: false, e: 0 }, det = a.nx * b.ny - a.ny * b.nx;
      if (Math.abs(det) > 1e-13) { v.vx = (a.w * b.ny - b.w * a.ny) / det; v.vy = (b.w * a.nx - a.w * b.nx) / det; } else { const k = a.nx * b.nx + a.ny * b.ny > 0 ? 0 : 1e9; v.vx = a.nx * a.w + b.ux * k; v.vy = a.ny * a.w + b.uy * k; }
      // a corner that points inwards can run into any other edge: the times when it reaches their lines
      if (det < 0) { for (const e of edges) if (e !== a && e !== b) { const far = e.nx * x + e.ny * y - e.d - e.w * now, k = e.w - e.nx * v.vx - e.ny * v.vy; if (far > 0 && k > 0 && now + far / k < T) v.hits.push([now + far / k, e]); } v.hits.sort((p, q) => p[0] - q[0]); }
      b.segs.push(v); live.push(v); left++; return v;
    };
    const meet = v => { const m = v.n, e = v.b, t = Math.max(v.t, m.t), gap = (m.x + m.vx * (t - m.t) - v.x - v.vx * (t - v.t)) * e.ux + (m.y + m.vy * (t - m.t) - v.y - v.vy * (t - v.t)) * e.uy, k = (v.vx - m.vx) * e.ux + (v.vy - m.vy) * e.uy; v.shut = k > 1e-13 ? t + Math.max(0, gap) / k : Infinity; };
    const end = (v, s) => { v.gone = true; left--; v.a.arcs.push([v.s, s]); v.b.arcs.push([s, v.s]); };
    for (const l of this.loops) { const vs = l.map((q, i) => born(q.x, q.y, q.s, l[(i + l.length - 1) % l.length].b, q.b)); vs.forEach((v, i) => link(v, vs[(i + 1) % vs.length])); for (const v of vs) { meet(v); v.b.arcs.push([v.s, v.n.s]); } }
    for (let round = 0, most = 60 + 8 * left * left; left; round++) {
      let who = null, t = T, hit = false; if (live.length > 2 * left + 16) live = live.filter(v => !v.gone);
      for (const v of live) if (!v.gone) { if (v.shut < t) { t = v.shut; who = v; hit = false; } if (v.k < v.hits.length && v.hits[v.k][0] < t) { t = v.hits[v.k][0]; who = v; hit = true; } }
      if (!who) { if (T === Infinity) return false; break; } if (round > most) return false; now = Math.max(now, t);
      if (hit) {
        const e = who.hits[who.k++][1], x = X(who), y = Y(who), s = e.segs.find(q => !q.gone && q !== who.n && q.n !== who.p && (x - X(q)) * e.ux + (y - Y(q)) * e.uy > 0 && (X(q.n) - x) * e.ux + (Y(q.n) - y) * e.uy > 0); if (!s) continue;
        const q = s.n, p = who.p, n = who.n, id = node(x, y); end(who, id); const one = born(x, y, id, who.a, e), two = born(x, y, id, e, who.b); link(p, one); link(one, q); link(s, two); link(two, n); for (const v of [p, one, s, two]) meet(v); continue;
      }
      const m = who.n, slow = Math.hypot(who.vx, who.vy) < Math.hypot(m.vx, m.vy) ? who : m, x = X(slow), y = Y(slow), id = node(x, y), p = who.p, n = m.n; end(who, id); end(m, id);
      if (n === who) continue; if (n === p) { end(n, id); continue; } const c = born(x, y, id, who.a, m.b); link(p, c); link(c, n); meet(p); meet(c);
    }
    this.top = t0 + now; this.t = t0 + (T < Infinity ? T : now); this.loops = [];
    if (left) {
      now = T; this.top = t0 + T; for (const v of live) if (!v.gone) v.e = node(X(v), Y(v));
      for (const f of live) if (!f.gone && !f.seen) { const l = []; let v = f; do { v.seen = true; l.push({ x: X(v), y: Y(v), s: v.e, b: v.b }); v.a.arcs.push([v.s, v.e]); v.b.arcs.push([v.e, v.s], [v.n.e, v.e]); v = v.n; } while (v !== f); this.loops.push(l); }
    }
    for (const e of edges) {
      if (T < Infinity) e.d += e.w * T; const next = new Map(); for (const [a, b] of e.arcs) { if (next.has(a)) return false; next.set(a, b); }
      while (next.size) { const [first] = next.keys(), ids = []; let a = first; do { ids.push(a); const b = next.get(a); if (b === undefined) return false; next.delete(a); a = b; } while (a !== first); this.faces.push({ ids, e, gable: e.w === 0 }); }
    }
    return true;
  }
}

/** A ring of numbers without repeated points: where it touches itself it falls into several rings, and needles go away. */
function rings(ids) {
  const out = [], l = []; for (const id of ids) { const i = l.indexOf(id); if (i >= 0) { const part = l.splice(i, l.length); if (part.length > 2) out.push(part); } l.push(id); } if (l.length > 2) out.push(l); return out;
}
/**
 * Points closer together than the printer can show become one (seen from above: a steep roof only stretches the gap), and faces that are only a line go away. A corner of a face without any width goes to the face beside it,
 * so that no slivers stay.
 */
export function weld(pts, faces, loops) {
  const up = pts.map((_, i) => i), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }; let any = false;
  const join = ids => ids.forEach((p, i) => { const a = root(p), b = root(ids[(i + 1) % ids.length]); if (a !== b && Math.hypot(pts[a][0] - pts[b][0], pts[a][1] - pts[b][1]) < NEAR && Math.abs(pts[a][2] - pts[b][2]) < 5 * NEAR) { up[Math.max(a, b)] = Math.min(a, b); any = true; } });
  for (const f of faces) join(f.ids); for (const l of loops) join(l); const thin = ids => rings(ids.map(root).filter((a, i, l) => a !== l[(i + 1) % l.length]));
  if (any) { faces = faces.flatMap(f => thin(f.ids).map(ids => ({ ...f, ids }))); loops = loops.flatMap(thin); }
  /** p lies on the way from a to b. */
  const upon = (p, a, b) => { let k = 0, l = 0, d = 0; for (let i = 0; i < 3; i++) { k += (p[i] - a[i]) * (b[i] - a[i]); l += (b[i] - a[i]) ** 2; } k /= l || 1; if (k <= 0 || k >= 1) return false; for (let i = 0; i < 3; i++) d += (p[i] - a[i] - (b[i] - a[i]) * k) ** 2; return d < NEAR * NEAR; };
  for (let round = 0; round < 60; round++) {
    let hit = null; for (const f of faces) { const l = f.ids, n = l.length; for (let i = 0; i < n && !hit; i++) { const a = l[(i + n - 1) % n], b = l[i], c = l[(i + 1) % n]; if (upon(pts[c], pts[b], pts[a])) hit = { f, i, from: b, to: a, by: c }; else if (upon(pts[a], pts[b], pts[c])) hit = { f, i, from: c, to: b, by: a }; else continue; hit.g = faces.find(g => g !== f && g.ids.some((q, j) => q === hit.from && g.ids[(j + 1) % g.ids.length] === hit.to)); if (!hit.g || hit.g.ids.includes(hit.by)) hit = null; } if (hit) break; }
    if (!hit) break; const { f, i, g, from, by } = hit; f.ids = f.ids.filter((_, j) => j !== i); g.ids = g.ids.flatMap(q => q === from ? [q, by] : [q]); if (f.ids.length < 3) faces = faces.filter(q => q !== f);
  }
  return [faces, loops];
}
/** Rings that can carry upright walls: they do not touch in a point, where four walls would share an edge, and have no needles, where two walls would stand back to back. */
const sound = (loops, pts) => {
  const all = loops.flat(); if (!all.length || new Set(all).size < all.length) return false;
  return loops.every(l => l.every((k, i) => { const a = pts[l[(i + l.length - 1) % l.length]], b = pts[k], c = pts[l[(i + 1) % l.length]], ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1]; return ux * vx + uy * vy > -0.9995 * Math.hypot(ux, uy) * Math.hypot(vx, vy); }));
};
/** Loops as areas: each outer ring with the holes that lie in it. */
export function areas(loops, pts) {
  const at = loops.map(l => l.map(i => [pts[i][0], pts[i][1], i])), out = at.filter(l => ringArea(l) > 0).map(l => [l]);
  for (const h of at) if (ringArea(h) <= 0) { const o = out.filter(a => inside(a[0], h[0][0], h[0][1])).sort((a, b) => ringArea(a[0]) - ringArea(b[0]))[0]; if (!o) fail('a hole outside'); o.push(h); }
  return out;
}

/** How many walls touch a neighbour. */
function party(b, c) {
  const r = b.rings[0], n = r.length, k = c.s * num(c.e, 1); let hits = 0; if (!c.open || n > 40) return 0;
  r.forEach((p, i) => { const q = r[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]), x = (p[0] + q[0]) / 2 + (q[1] - p[1]) / l * OUT, y = (p[1] + q[1]) / 2 - (q[0] - p[0]) / l * OUT; if (l / c.s > 3 && !c.open(x, y, num(c.ground?.(x, y)) + num(b.h, 6) * k * 0.45)) hits++; }); return hits;
}
/** The roof chosen for a building when the map does not say it. With `c` as in house() its real width and its neighbours count as well. */
export function roofOf(b, c) {
  const want = String(b?.roof?.shape || ''); if (SHAPES.includes(want)) return want;
  const r = b?.rings?.[0] || [], n = r.length, kind = b?.kind || 'other', s = c?.s || 0.2, A = Math.abs(ringArea(r)), w = n > 2 ? widthOf(r) : 0, wide = w / s, area = A / (s * s), h = num(b?.h, 6), floors = num(b?.levels) || Math.round(h / 3.2), long = w ? A / w / w : 1, rnd = dice(b?.id ?? A.toFixed(3), 'roof');
  const circle = roundish(r);
  if (['office', 'glass', 'canopy', 'garage', 'chimney'].includes(kind)) return 'flat';
  if (kind === 'tower') return h - num(b.min) > 70 || wide > 22 ? 'flat' : circle ? 'cone' : 'pyramidal';
  if (kind === 'church') return circle ? 'dome' : 'gabled';
  if (kind === 'hall') return wide > 36 || circle ? 'flat' : 'gabled';
  if (b?.part) return 'flat';      // whoever has drawn a house in parts and says nothing of the roof means a flat one
  if (kind === 'castle') return wide > 40 ? 'flat' : 'hipped'; if (kind === 'shed') return area > 60 ? 'gabled' : rnd() < 0.5 ? 'gabled' : 'skillion';
  if (circle) return 'flat'; const small = kind === 'house' || (kind === 'other' && area < 400 && floors < 4);
  if (small) return wide > 24 ? 'flat' : n === 4 && long < 1.12 ? (rnd() < 0.55 && !(c?.open && party(b, c)) ? 'pyramidal' : 'gabled') : b.rings.length > 1 || rnd() < 0.25 ? 'hipped' : 'gabled';
  return floors > 6 || wide > 19 || (floors > 4 && long > 3.2 && b.rings.length < 2) ? 'flat' : n > 4 || rnd() < 0.3 ? 'hipped' : 'gabled';
}

/** Height of the roof in metres. `span` is the width it has to cross, `all` the height of the building. */
function rise(b, shape, span, all, rnd) {
  const kind = PITCH[b.kind] ? b.kind : 'other', [lo, hi, most, share] = PITCH[kind], slim = all > 2 * span && (kind === 'tower' || kind === 'church' || b.min > 0), full = b.min > 0 ? 1 : 0.65, p = Math.tan((lo + (hi - lo) * rnd()) * RAD); let h;
  if (shape === 'skillion') h = Math.min(all * 0.35, span * 0.2); else if (shape === 'mansard') h = Math.min(all * 0.42, 3.4 + span * 0.12); else if (shape === 'gambrel') h = Math.min(all * 0.5, span * 0.45); else if (shape === 'round') h = Math.min(all * 0.5, span * 0.32);
  else if (shape === 'dome') h = Math.min(all * full, span * 0.5); else if (shape === 'onion') h = Math.min(all * full, span * 1.5); else if (slim && TIERS.has(shape)) h = Math.min(all * full, span * 1.7); else h = Math.min(all * share, Math.min(span / 2, most) * p);
  // rooms need their height: with known floors the roof only gets what they leave
  const rest = all - num(b.levels) * 2.7; return b.levels > 0 && !b.part && !(b.min > 0) && WALLS[kind] === HOME && rest > 1.2 ? Math.min(h, rest) : h;
}

/** How high the roof of a house gets when the map does not say it, metres. */
export const roofUp = (b, shape, s) => shape === 'flat' ? 0 : rise({ ...b, min: 0 }, shape, widthOf(b.rings[0]) / s, num(b.h, 6), () => 0.5);

/** Which walls carry a gable: party walls and, unless `only` those are wanted, the ends of the wings. */
function gables(W, faces, b, s, shut, rnd, only) {
  const good = w => w.turn > 0.6 && W[w.n].turn > 0.6 && W[w.p].ux * W[w.n].ux + W[w.p].uy * W[w.n].uy < -0.75, a = b.roof?.dir, dir = a === null || a === undefined || a === '' || !Number.isFinite(+a) ? null : [Math.cos(a * RAD), Math.sin(a * RAD)], fall = w => Math.abs(w.nx * dir[0] + w.ny * dir[1]);
  if (!only && W.length === 4 && W.every(good)) {
    const len = [(W[0].len + W[2].len) / 2, (W[1].len + W[3].len) / 2], next = [0, 1].map(i => shut(W[i]) + shut(W[i + 2])), along = b.roof?.along, short = len[0] < len[1] ? 0 : 1; let k = short;
    if (dir) k = fall(W[0]) < fall(W[1]) ? 0 : 1; else if (along === true) k = short; else if (along === false) k = 1 - short;
    else { const q = next[0] > next[1] ? 0 : next[1] > next[0] ? 1 : -1; if (q >= 0 && (len[q] / s < 16 || len[q] < len[1 - q] * 1.5) && (next[q] > 1 || len[q] < len[1 - q] * 1.35)) k = q; else if (Math.abs(len[0] / len[1] - 1) < 0.08) k = rnd() < 0.5 ? 0 : 1; }
    return new Set([k, k + 2]);
  }
  const ends = new Set(faces.filter(f => f.ids.length === 3).map(f => f.e.wall)), out = new Set(), list = W.filter(w => good(w) && (only || !dir || fall(w) < 0.7) && ((!only && ends.has(w.i)) || (shut(w) && w.len / s < 16))).sort((p, q) => shut(q) - shut(p) || p.len - q.len);
  for (const w of list) if (!out.has(w.p) && !out.has(w.n)) out.add(w.i); return out;
}

/** How far a roof has come after each part of its way: [way, height], both as shares. */
const PROFILE = { mansard: (H, T) => { const t = clamp(0.7 * H / 2.6, T * 0.06, T * 0.45) / T; return [[t, 0.72], [1, 1]]; }, gambrel: () => [[0.42, 0.68], [1, 1]], round: (H, T) => { const n = 6, out = [], R = H < T ? (T * T + H * H) / (2 * H) : 0, a = R ? Math.asin(Math.min(1, T / R)) : 0; for (let i = 1; i <= n; i++) out.push(R ? [(T - R * Math.sin(a * (1 - i / n))) / T, (R * Math.cos(a * (1 - i / n)) - R + H) / H] : [1 - Math.cos(i / n * Math.PI / 2), Math.sin(i / n * Math.PI / 2)]); return out; } };
/** Rings of an onion: [height, width]; it never leans out more than the resin can carry. */
const ONION = [[0.05, 0.86], [0.13, 0.95], [0.22, 1.02], [0.31, 1.0], [0.41, 0.86], [0.5, 0.64], [0.59, 0.42], [0.69, 0.25], [0.82, 0.13]];
/** A smooth line through points, with n parts between two of them. */
const flowing = (l, n) => n < 2 ? l : l.flatMap((p, i) => { const a = l[i - 1] || [0, 1], b = l[i - 2] || a, c = l[i + 1] || p; return Array.from({ length: n }, (_, j) => { const t = (j + 1) / n; return [0, 1].map(k => a[k] + (p[k] - b[k]) * t / 2 + (2 * b[k] - 5 * a[k] + 4 * p[k] - c[k]) * t * t / 2 + (3 * a[k] - b[k] - 3 * p[k] + c[k]) * t * t * t / 2); }); });

/**
 * A roof on the outline: { pts: [x, y, z], first the corners of the outline; faces: triangles of numbers; hold, ends: faces of the roof and of gables that are still whole }. It throws
 * when this shape does not work here. All in mm; `tall` gives its height for a span, `top` is where it ends.
 */
function roofOn(shape, o) {
  const { rs, W, m, rnd, top, tall, s, e, b, shut } = o, n = W.length, corners = rs.flat(); let H = 0;
  const flatTop = (pts, loops, faces) => { for (const q of areas(loops, pts)) faces.push(...tile(q)); return true; };
  if (shape === 'flat') {
    const faces = [], pts = corners.map(p => [p[0], p[1], top]), all = pts.map((_, i) => i); let at = 0; const plain = rs.map(r => all.slice(at, at += r.length)), high = ['garage', 'shed', 'canopy'].includes(b.kind) || m.rib > 1.1 * s ? 0 : Math.min(o.near ? clamp(0.65 * s * e, 0.12, 2) : clamp(0.9 * s * e, 0.08, 0.3), o.room * 0.4);
    if (high > 0.05) for (const wide of [1, 1.15, 1.3]) try {
      const f = new Front(rs, rnd), across = Math.max(m.rib, o.near ? 0.3 * s : 0) * wide; if (!f.run(across) || !f.loops.length) break; const [fs, ls] = weld(f.pts.map(p => [p[0], p[1], 0]), f.faces, f.loops.map(l => l.map(q => q.s))); if (!ls.length || Math.max(...ls.map(l => widthOf(l.map(i => f.pts[i])))) < 0.35) break;
      if (sound(ls, f.pts)) {
        const P = f.pts.map(p => [p[0], p[1], top]), rim = fs.flatMap(q => tile([q.ids.map(i => [P[i][0], P[i][1], i])]));
        const low = new Map(), down = i => { if (!low.has(i)) low.set(i, P.push([P[i][0], P[i][1], top - high]) - 1); return low.get(i); }; for (const l of ls) l.forEach((a, i) => { const c = l[(i + 1) % l.length]; rim.push(a, c, down(c), a, down(c), down(a)); });
        flatTop(P, ls.map(l => l.map(down)), rim); return { pts: P, faces: rim, ends: [], H: 0, low: high, rim: across, floor: ls.map(l => l.map(i => [P[i][0], P[i][1]])) };
      }
    } catch { /* a slightly wider one, or none */ }
    flatTop(pts, plain, faces); return { pts, faces, ends: [], H: 0, low: 0 };
  }
  if (shape === 'skillion') {
    let d = b.roof?.dir; if (d === null || d === undefined || !Number.isFinite(+d)) { const w = W.reduce((p, q) => q.len > p.len ? q : p), k = rnd() < 0.5 ? 1 : -1; d = [w.nx * k, w.ny * k]; } else d = [Math.cos(d * RAD), Math.sin(d * RAD)];
    const v = corners.map(p => p[0] * d[0] + p[1] * d[1]), lo = Math.min(...v), hi = Math.max(...v), pts = corners.map(p => [p[0], p[1], 0]), faces = []; H = tall((hi - lo) / s); v.forEach((q, i) => { pts[i][2] = top - H * (q - lo) / (hi - lo); }); let at = 0; const over = (x, y) => top - H * (x * d[0] + y * d[1] - lo) / (hi - lo);
    flatTop(pts, rs.map(r => r.map(() => at++)), faces); return { pts, faces, ends: [], H, low: 0, over };
  }
  const hip = new Front(rs, rnd); if (!hip.run()) fail('no way to the ridge'); const T0 = hip.top;
  if (TIERS.has(shape) && rs.length === 1) {
    // the middle: a point that sees every wall well
    const r = rs[0], A = ringArea(r); let cx = 0, cy = 0; r.forEach((p, i) => { const q = r[(i + 1) % n], c = p[0] * q[1] - q[0] * p[1]; cx += (p[0] + q[0]) * c / 6 / A; cy += (p[1] + q[1]) * c / 6 / A; }); const peak = hip.pts.reduce((p, q) => q[2] > p[2] ? q : p), sees = (x, y) => Math.min(...W.map(w => (x - w.x) * w.nx + (y - w.y) * w.ny));
    const mid = [[cx, cy], peak].find(p => sees(p[0], p[1]) > T0 * 0.4);
    if (mid) {
      const w = 2 * sees(mid[0], mid[1]), tip = Math.min(0.9, m.tip / w); H = tall(w / s); const far = Math.max(...W.map(q => (mid[0] - q.x) * q.nx + (mid[1] - q.y) * q.ny)), round = Math.min(1, 0.8 * H / far);
      const fine = o.near ? 3 : 1, steps = shape === 'dome' ? Array.from({ length: 9 * fine }, (_, i) => [Math.sin((i + 1) * 9.3 / fine * RAD), Math.cos((i + 1) * 9.3 / fine * RAD)]) : shape === 'onion' ? flowing(ONION, fine).map(([h, k]) => [h, k > 0.8 ? 1 + (k - 1) * round : k]) : []; for (const q of steps) if (q[1] < tip) q[1] = tip;
      const list = [...steps.filter((q, i) => q[1] > tip || !i || steps[i - 1][1] > tip), ...(shape === 'dome' ? [] : [[1, tip]])], z0 = top - H;
      const lift = shape === 'dome' ? 1 / list.at(-1)[0] : 1, levels = list.map(([h, k]) => [z0 + H * Math.min(1, h * lift), k]); levels.foot = z0;
      const tiers = levels => { const pts = corners.map(p => [p[0], p[1], z0]), faces = []; let last = corners.map((_, i) => i); for (const [z, k] of levels) { const ring = r.map(p => pts.push([mid[0] + (p[0] - mid[0]) * k, mid[1] + (p[1] - mid[1]) * k, z]) - 1); ring.forEach((a, i) => { const j = (i + 1) % n; faces.push(last[i], last[j], ring[j], last[i], ring[j], a); }); last = ring; } flatTop(pts, [last], faces); return { pts, faces }; };
      const all = tiers(levels), [z1, k1] = levels[0]; return { ...all, ends: [], H, low: 0, mid, levels, tiers, straight: shape === 'pyramidal' || shape === 'cone', reach: w / 2, tan: (z1 - z0) / Math.max(1e-3, (1 - k1) * w / 2), spokes: r.map((_, i) => Array.from({ length: levels.length + 1 }, (_, j) => all.pts[j * n + i])) };
    }
  }
  // everything else grows from the walls inwards
  let f = hip, T = T0, stop = new Set(); const speed = w => stop.has(w) ? 0 : 1, plan = shape === 'dome' || shape === 'onion' ? 'round' : shape;
  const row = gables(W, [], b, s, shut, rnd, true); { stop = ENDS.has(shape) ? gables(W, weld(hip.pts, hip.faces, [])[0], b, s, shut, rnd) : row; if (stop.size) { const g = new Front(rs, rnd); if (g.run(Infinity, speed)) { f = g; T = g.top; } else stop = new Set(); } }
  H = tall(2 * T / s); let line = [[1, 1]]; const stops = [stop];
  if (PROFILE[plan] || (shape === 'half-hipped' && stop.size)) {
    line = shape === 'half-hipped' ? [[0.55, 0.55], [1, 1]] : PROFILE[plan](plan === 'mansard' ? H / e : H, T); const g = new Front(rs, rnd);
    for (let i = 0, was = 0; i < line.length; i++) { if (shape === 'half-hipped' && i) stops.push(stop = new Set([...stop].filter(w => row.has(w)))); if (!g.run(i < line.length - 1 ? (line[i][0] - was) * T : Infinity, speed)) fail('no way up in steps'); was = line[i][0]; } f = g; T = g.top;
  }
  const high = t => { const q = Math.min(1, t / T); let a = [0, 0]; for (const c of line) { if (q <= c[0]) return a[1] + (c[1] - a[1]) * (q - a[0]) / (c[0] - a[0]); a = c; } return 1; }, z0 = top - H, pts = f.pts.map(p => [p[0], p[1], z0 + H * high(p[2])]), [fs] = weld(pts, f.faces, []), ends = [], hold = [];
  for (const q of fs) (q.gable ? ends : hold).push(q); return { pts, faces: [], ends, H, low: 0, hold, grow: { line, T, z0, stops, times: f.pts.map(p => p[2]).filter(t => t > 0) }, tan: H * line[0][1] / (T * line[0][0]) };
}

/** Every edge between two faces must be there once in each direction, the edges of the outline once. */
function whole(R, W) {
  const seen = new Set(), N = R.pts.length, add = (a, b) => { const k = a * N + b; if (seen.has(k)) return false; seen.add(k); return true; };
  for (let i = 0; i < R.faces.length; i += 3) for (let j = 0; j < 3; j++) if (!add(R.faces[i + j], R.faces[i + (j + 1) % 3])) return false;
  for (const l of R.ends) for (let j = 0; j < l.ids.length; j++) if (!add(l.ids[j], l.ids[(j + 1) % l.ids.length])) return false;
  for (const w of W) if (!add(w.b, w.a)) return false; for (const k of seen) if (!seen.has(k % N * N + Math.floor(k / N))) return false; return true;
}

// ---- walls

/** A window: a shallow recess whose outline is `ring` ([along the wall, height, number], counter-clockwise from outside). */
function recess(S, w, ring, deep, splay = 0) {
  // a slanted reveal must not get so narrow at the tip of an arch that its edges change places
  const n = ring.length; let back = ring; for (let i = 0; splay && i < 6; i++, splay *= 0.6) { const l = aside(ring, splay, true); if (l.every((p, i) => { const q = l[(i + 1) % n], a = ring[i], b = ring[(i + 1) % n]; return (q[0] - p[0]) * (b[0] - a[0]) + (q[1] - p[1]) * (b[1] - a[1]) > 0; })) { back = l; break; } }
  const q = back.map(p => S.at(w.x + w.ux * p[0] + w.nx * deep, w.y + w.uy * p[0] + w.ny * deep, p[1], 1)); S.windows++;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; S.tri(ring[i][2], ring[j][2], q[j]); S.tri(ring[i][2], q[j], q[i]); } for (let i = 1; i < n - 1; i++) S.tri(q[0], q[i], q[i + 1]);
}
const on = (S, w, u, z) => [u, z, S.at(w.x + w.ux * u, w.y + w.uy * u, z)];
/** The points of a window on the wall: two below, then the upper ones from left to right (three or more when it ends in an arch). */
function frame(S, w, q) {
  if (q.n) {
    const [low, high] = edge(q).map(l => l.map(p => on(S, w, p[0], p[1]))); if (!q.arch) return { low, high };
    // an arch gets a box round it, so that everything beside it only has to do with straight lines
    const d = 0.04, disc = q.arch === 'circle', [tr, tl, bl, br] = [[q.u1 + d, q.z1 + d], [q.u0 - d, q.z1 + d], ...disc ? [[q.u0 - d, q.z0 - d], [q.u1 + d, q.z0 - d]] : []].map(p => on(S, w, p[0], p[1])), ring = [...low, ...high.slice().reverse()];
    S.t.push(...tile(disc ? [[bl, br, tr, tl], ring.slice().reverse()] : [[low[0], ...high, low[1], tr, tl]])); return { low: disc ? [bl, br] : low, high: [tl, tr], ring };
  }
  const { u0, u1, z0, z1, arch } = q, r = arch ? Math.min((u1 - u0) * (arch === 'round' ? 0.5 : 0.75), (z1 - z0) * 0.5) : 0, low = [on(S, w, u0, z0), on(S, w, u1, z0)], high = [on(S, w, u0, z1 - r)], mid = (u0 + u1) / 2, half = (u1 - u0) / 2;
  if (arch) for (const k of arch === 'round' ? [-0.62, 0, 0.62] : [0]) high.push(on(S, w, mid + half * k, z1 - r + r * Math.sqrt(1 - k * k))); high.push(on(S, w, u1, z1 - r)); return { low, high };
}
/** One wall with its rows of windows from below. `end` are the numbers of its corners: below left, below right, above right, above left, seen from outside. */
function wall(S, w, end, z, rows, deep) {
  const [bl, br, tr, tl] = end; if (!rows.length) { S.tri(bl, br, tr); S.tri(bl, tr, tl); return; }
  let under = [[0, z[0], bl], [w.len, z[1], br]]; const left = [], right = [], turned = l => l.map(p => [p[1], -p[0], p[2]]);
  for (const row of rows) {
    const low = [], high = []; let last = null;
    for (const q of row) { const f = frame(S, w, q); recess(S, w, f.ring || [...f.low, ...f.high.slice().reverse()], q.deep || deep, q.splay); if (last) four(S, last.low.at(-1), f.low[0], f.high[0], last.high.at(-1)); low.push(...f.low); high.push(...f.high); last = f; }
    // openings of different heights in one row get a box round them, else the lines from row to row could run across them
    const lo = Math.min(...low.map(p => p[1])), hi = Math.max(...high.map(p => p[1])); if (row.some(q => q.n) && (low.some(p => p[1] > lo + 1e-9) || high.some(p => p[1] < hi - 1e-9))) {
      const d = 0.04, a = low[0], b = high[0], c = low.at(-1), e = high.at(-1), u0 = Math.min(a[0], b[0]) - d, u1 = Math.max(c[0], e[0]) + d, [bl, br, tr, tl] = [[u0, lo - d], [u1, lo - d], [u1, hi + d], [u0, hi + d]].map(p => on(S, w, p[0], p[1]));
      between(S, [bl, br], low); between(S, high, [tl, tr]); four(S, bl, a, b, tl); four(S, c, br, tr, e); low.splice(0, low.length, bl, br); high.splice(0, high.length, tl, tr);
    }
    between(S, under, low); left.push([low[0], high[0]]); right.push([low.at(-1), high.at(-1)]); under = high;
  }
  // under a sloping roof the upper rows stand higher than one corner of the wall: their ends are then steps of the strip below the roof
  const above = (l, z) => { const r = []; while (l.length && l.at(-1)[1][1] > z) r.unshift(l.pop()); return r; }, a = above(left, z[3]), b = above(right, z[2]);
  if (a.length) under = [left.at(-1)?.[1] || [0, z[0], bl], ...a.flat().slice(0, -1), ...under]; if (b.length) under = [...under, ...b.flat().reverse().slice(1), right.at(-1)?.[1] || [w.len, z[1], br]];
  between(S, under, [[0, z[3], tl], [w.len, z[2], tr]]);
  between(S, turned(left.flat()), turned([[0, z[0], bl], [0, z[3], tl]])); between(S, turned([[w.len, z[1], br], [w.len, z[2], tr]]), turned(right.flat()));
}

/** The rows of windows of every wall: lists of { u0, u1, z0, z1, arch }. */
function windows(b, c, o) {
  const { W, m, from, low, zs, H, all, free, dull, ground, s, k, room, deep } = o, kind = WALLS[b.kind] ? b.kind : 'other', slim = kind === 'church' && all * s > 2.2 * o.span && o.span / s < 14, st = slim ? WALLS.tower : WALLS[kind], high = low - from, out = W.map(() => []); if (high < m.window + 0.1 || (kind === 'hall' && o.tank)) return out;
  const ok = (w, u0, u1, z0, z1) => { const g = ground(w, (u0 + u1) / 2), t = u => o.over ? Math.min(o.over(w.x + w.ux * u, w.y + w.uy * u), o.over(w.x + w.ux * u + w.nx * deep, w.y + w.uy * u + w.ny * deep)) : zs[w.a]; return z0 > g + 0.03 && z1 < Math.min(t(u0), t(u1)) - 0.05 && room[w.i].some(r => u0 >= r[0] - 1e-6 && u1 <= r[1] + 1e-6) && free(w, (u0 + u1) / 2, (z0 + z1) / 2) && free(w, u0, z0) && free(w, u1, z0); };
  // the rows: floors, a band under the roof, tall church windows, or a few small ones up a tower
  const rows = []; let f = 0, n = 0;
  if (st.band) { const h = clamp(high * 0.22, m.window, Math.max(m.window, 2.2 * k)), z = low - Math.max(0.08, 0.7 * k); if (z - h > from + 0.1) rows.push([z - h, z]); }
  else if (st.lancets) { const h = Math.min(high * 0.56, Math.max(m.window, st.wide * s) * 9 * Math.max(1, k / s)); rows.push([from + (high - h) * 0.52, from + (high - h) * 0.52 + h, 'pointed']); }
  else if (st.lone) { const bell = Math.max(m.window * 1.4, Math.min(3 * k, high * 0.2)); let z = low - Math.max(0.09, 0.9 * k); if (z - bell > from + 0.1) rows.unshift([z - bell, z, 'round', 1.7]); z -= bell + Math.max(0.4, 4.5 * k); const h = Math.max(m.window * 1.25, 1.5 * k); for (; z - h > from + Math.max(0.3, 2.5 * k); z -= Math.max(0.6, 6.5 * k)) rows.unshift([z - h, z]); }
  else {
    const tall = high / k; n = b.levels > 0 ? Math.round(b.min > 0 ? b.levels * tall / Math.max(1, b.h - H / k) : b.levels) : 0; if (!n || tall / n < 2.2 || tall / n > 6.5) n = Math.max(1, Math.round(tall / st.floor)); f = high / (n + 0.15);
    // where floors are lower than a window and the wall above it can be, two or more of them share a row
    const g = Math.max(1, Math.ceil((m.window + m.pier) / f - 1e-6)), more = Math.floor((Math.max(...zs) - low) / f); for (let i = 0; i < (Math.floor(n / g) || 1) + more; i++) { const z0 = from + (i ? (i * g + 0.15) * f : 0), z1 = Math.max(z0 + m.window + 0.1, from + ((i + 1) * g + 0.15) * f), q = z1 - z0, h = st.grid ? q - m.pier : Math.min(q - m.pier, Math.max(m.window, st.high * Math.min(q, 1.15 * st.floor * k * g))), sill = Math.min((q - h) * (q - h > 0.3 ? 0.6 : 0.5), Math.max(m.pier, 1.3 * k)); rows.push([z0 + sill, z0 + sill + h]); }
  }
  let front = null;
  for (const w of W) {
    // near a corner a window keeps clear of the ones round the corner, unless the neighbour stands there
    const edge = (t, v) => { const a = Math.atan2(t.turn, t.bend) / 2; return a > 0 && dull(v) ? m.pier / 2 : a > 0 ? (m.pier / 2 + deep * Math.sin(a)) / Math.cos(a) : Math.max(m.pier * -Math.sin(a) * 1.4, m.pier / 2 / Math.cos(a)); }, near = Math.max(edge(w, W[w.p]), edge(W[w.n], W[w.n])) + 1e-6; if (w.len < m.window + 2 * near) continue;
    let V = Math.max(m.window, (st.wide || 0) * s), P = m.pier, spots = []; const step = Math.max(st.step * s || 0, V + P);
    if (st.grid) { const M = Math.max(near, Math.min(m.pier, (w.len - m.window) / 2)), N = Math.max(1, Math.floor((w.len - 2 * M + P) / Math.max(step, 3 * P))); V = (w.len - 2 * M - (N - 1) * P) / N; spots = Array.from({ length: N }, (_, i) => M + i * (V + P)); }
    else if (st.lone) { const B = 7 * s, N = clamp(Math.min(Math.floor(w.len / s / 7 + 0.25), Math.floor((w.len - 2 * near + P) / (1.7 * V + P))), 1, 4); spots = Array.from({ length: N }, (_, i) => w.len / 2 + (i - (N - 1) / 2) * Math.min(B, (w.len - 2 * near - 1.7 * V) / Math.max(1, N - 1)) - V / 2); }
    else if (st.lancets) { const B = Math.max(st.step * s, V + 3 * P), N = Math.max(1, Math.round((w.len - 2 * Math.max(0, near - P)) / B)), q = w.len / N, two = q > 2 * V + 5 * P && q / 2 - V - P / 2 > near ? Math.max(P, 0.5 * s) : 0; if (q - V < 2 * near) spots = w.len > V + 2 * near ? [(w.len - V) / 2] : []; else for (let i = 0; i < N; i++) { const u = (i + 0.5) * q; if (two) spots.push(u - two / 2 - V, u + two / 2); else spots.push(u - V / 2); } }
    else { const M = Math.max(near, (step - V) / 2), R = w.len - 2 * M, N = R < V ? 1 : Math.max(1, Math.min(Math.floor((R - V) / (V + P) + 1e-6), Math.round((R - V) / step)) + 1); spots = N === 1 ? [(w.len - V) / 2] : Array.from({ length: N }, (_, i) => M + i * (R - V) / (N - 1)); }
    rows.forEach(([z0, z1, arch, more = 1], i) => { const v = Math.min(V * more, w.len - 2 * near), row = []; for (const u of spots) { const a = u + (V - v) / 2; if (ok(w, a, a + v, z0, z1)) row.push({ u0: a, u1: a + v, z0, z1, arch }); } if (row.length) { if (!i && st.door && row.length > 1 && !(b.min > 0) && w.a < o.n && (!front || w.len > front.w.len)) front = { w, row }; out[w.i].push(row); } });
  }
  // where the roof slopes along a wall, no upper row may reach further to the low side than the one below it
  if (o.over) for (const w of W) { const l = out[w.i], za = zs[w.a], zb = zs[w.b], keep = []; let u0 = 0, u1 = w.len; for (const row of l) { const q = row.filter(p => p.z1 <= Math.min(za, zb) || (za < zb ? p.u0 >= u0 - 1e-9 : p.u1 <= u1 + 1e-9)); if (q.length) { keep.push(q); u0 = q[0].u0; u1 = q.at(-1).u1; } } out[w.i] = keep; }
  // the door: on the longest free wall, in the middle, down to the ground
  if (front) { const q = front.row[front.row.length >> 1], g = ground(front.w, (q.u0 + q.u1) / 2) + 0.03; if (q.z0 - g < 2.2 * k + 0.1) q.z0 = g; }
  return out;
}

/** Windows in the triangle of a gable: as many as fit, up to three. */
function attic(S, w, R, ids, o, st, L) {
  if (st.band || st.grid) return null; const { m, s, k, free, room } = o, P = ids.map(i => [(R.pts[i][0] - w.x) * w.ux + (R.pts[i][1] - w.y) * w.uy, R.pts[i][2], i]), z = Math.min(...P.map(p => p[1])), top = P.reduce((a, p) => p[1] > a[1] ? p : a), H = top[1] - z, V = Math.max(m.window, (st.lancets ? 1.1 : 1) * s), h = Math.max(m.window, Math.min(1.35 * k, H * 0.32)), low = z + Math.max(0.07, Math.min(0.9 * k, H * 0.16));
  if (H < h + 0.25) return null; const clear = p => inside(P, p[0], p[1]) && P.every((a, i) => away(p, a, P[(i + 1) % P.length]) > (L ? Math.max(0.065, 0.32 * s) : 0.065)), step = Math.max(V + m.pier, 2.6 * s);
  for (const n of st.lancets ? [1] : [3, 2, 1]) { const q = Array.from({ length: n }, (_, i) => { const u = top[0] + (i - (n - 1) / 2) * step; return { u0: u - V / 2, u1: u + V / 2, z0: low, z1: low + h, arch: st.lancets ? 'round' : '' }; }); if (q.every(a => [[a.u0, a.z0], [a.u1, a.z0], [a.u1, a.z1], [a.u0, a.z1]].every(clear) && room[w.i].some(r => a.u0 >= r[0] && a.u1 <= r[1]) && free(w, (a.u0 + a.u1) / 2, (a.z0 + a.z1) / 2) && free(w, a.u0, a.z0) && free(w, a.u1, a.z0))) return L ? q.map(a => ({ ...a, n: 6, arch: L.arch || '', type: L.arch ? 'slit' : 'window', bars: L.arch ? '' : 'cross', trim: L.trim && !L.arch ? Math.max(L.trim * s, m.bar * 1.3) : 0 })) : q; }
  return null;
}

/** Chimneys stand beside the ridge, wholly on one face of the roof, so that they are part of the same solid: the corners of each, by face. */
function chimneys(R, b, o) {
  const { s, rnd } = o, out = new Map(), kind = b.kind || 'other'; if (!R.hold || !['house', 'flats', 'other', 'castle'].includes(kind) || b.part || R.H < 0.25) return out;
  const a = Math.max(0.25, 1.15 * o.m.rib, 0.8 * s); if (a > 0.2 * o.span) return out; const list = R.hold.map(f => { let best = null; f.ids.forEach((i, j) => { const p = R.pts[i], q = R.pts[f.ids[(j + 1) % f.ids.length]], l = Math.hypot(q[0] - p[0], q[1] - p[1]), up = Math.min(p[2], q[2]) - (o.top - R.H); if (up > R.H * 0.8 && (!best || l > best.l)) best = { p, q, l }; }); return best && { f, ...best }; }).filter(q => q && q.l > a + 0.2).sort((p, q) => q.l - p.l || p.f.e.wall - q.f.e.wall); if (!list.length) return out;
  const want = list[0].l / s > 13 && list[0].l > 4 * a ? 2 : 1, spot = 0.22 + rnd() * 0.16, other = rnd() < 0.5;
  for (let i = 0; i < want; i++) {
    const { f, p, q, l } = list[other && list[1]?.l > list[0].l * 0.8 ? 1 : 0], u = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], n = [-u[1], u[0]], at = i ? l * (1 - spot) : l * spot, poly = f.ids.map(j => R.pts[j]), g = [[-a / 2, 0], [a / 2, 0], [a / 2, a], [-a / 2, a]].map(([x, y]) => [p[0] + u[0] * (at + x) + n[0] * (y + 0.05), p[1] + u[1] * (at + x) + n[1] * (y + 0.05)]);
    if (!g.every(v => inside(poly, v[0], v[1]) && poly.every((z, j) => away(v, z, poly[(j + 1) % poly.length]) > 0.03))) continue; if (!out.has(f)) out.set(f, []); out.get(f).push(g);
  }
  return out;
}

/** The height of a flat face of the roof above any point: what stands on it, stands on its plane. */
function plane(q) {
  const n = q.length, N = [0, 0, 0], M = [0, 0, 0]; q.forEach((a, i) => { const b = q[(i + 1) % n]; N[0] += (a[1] - b[1]) * (a[2] + b[2]); N[1] += (a[2] - b[2]) * (a[0] + b[0]); N[2] += (a[0] - b[0]) * (a[1] + b[1]); for (let k = 0; k < 3; k++) M[k] += a[k] / n; });
  return p => M[2] - (N[0] * (p[0] - M[0]) + N[1] * (p[1] - M[1])) / N[2];
}

// ---- close up: pieces
// From about half a millimetre per metre on, a house gets everything that stands out of its walls and its roof. Every piece is a closed solid of its own that reaches
// into the house: they overlap on purpose. weld() makes one solid of them all where the geometry library is at hand.

const unit = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
/** A line of points moved to its left by d. `round`: it is closed. */
function aside(r, d, round) {
  const n = r.length; return r.map((p, i) => { const u = round || i ? unit(r[(i + n - 1) % n], p) : unit(p, r[1]), v = round || i < n - 1 ? unit(p, r[(i + 1) % n]) : u, q = d / Math.max(0.3, 1 + u[0] * v[0] + u[1] * v[1]); return [p[0] - (u[1] + v[1]) * q, p[1] + (u[0] + v[0]) * q]; });
}
/** A point in front of a wall: u along it, n out of it, z up. */
const face = w => (u, n, z) => [w.x + w.ux * u - w.nx * n, w.y + w.uy * u - w.ny * n, z];

/** The edge of an opening: points below and above, each from left to right. n: into how many parts an arch is cut. */
function edge({ u0, u1, z0, z1, arch, n = 6 }) {
  const V = u1 - u0, mid = (u0 + u1) / 2, h = z1 - z0; if (!arch) return [[[u0, z0], [u1, z0]], [[u0, z1], [u1, z1]]];
  if (arch === 'circle') { const N = 2 * n, a = i => (i + 0.5) * Math.PI / n, p = i => [mid + V / 2 * Math.cos(a(i)) / Math.cos(Math.PI / N), (z0 + z1) / 2 + h / 2 * Math.sin(a(i)) / Math.cos(Math.PI / N)]; return [Array.from({ length: n }, (_, i) => p(n + i)), Array.from({ length: n }, (_, i) => p(n - 1 - i))]; }
  const r = Math.min(h * 0.6, V * (arch === 'round' ? 0.5 : arch === 'pointed' ? 0.95 : 0.14)), zs = z1 - r, high = [];
  for (let i = 0; i <= n; i++) {
    const x = -1 + 2 * i / n; let y;      // from side to side: x along, y up, both as shares
    if (arch === 'pointed') { const a = Math.acos(0.5) * (1 - Math.abs(x)); high.push([mid + Math.sign(x) * V / 2 * (2 * Math.cos(a) - 1), zs + r * Math.sin(a) / Math.sin(Math.acos(0.5))]); continue; }
    if (arch === 'round') { const a = Math.PI * i / n; high.push([mid - V / 2 * Math.cos(a), zs + r * Math.sin(a)]); continue; }
    y = 1 - x * x; high.push([mid + x * V / 2, zs + r * y]);
  }
  return [[[u0, z0], [u1, z0]], high];
}
/** The whole edge of an opening, counter-clockwise from its lower left corner. */
const rim = q => { const [low, high] = edge(q); return [...low, ...high.slice().reverse()]; };
/** How high an opening is above the point u. */

/** A box in front of a wall. */
const cube = (S, at, u0, u1, n0, n1, z0, z1, role) => S.loft([n0, n1].map(n => [at(u0, n, z0), at(u1, n, z0), at(u1, n, z1), at(u0, n, z1)]), { role });
/** A raised line along `path` ([along, up]), `l` to the left and `r` to the right of it: a frame, a bar, an arch. With a bevel its edges are slanted. */
function strip(S, at, path, l, r, n0, n1, { round = false, bevel = 0, role } = {}) {
  const A = aside(path, l, round), B = aside(path, -r, round), C = bevel ? aside(path, l - bevel, round) : A, D = bevel ? aside(path, bevel - r, round) : B;
  S.loft(path.map((_, i) => [at(A[i][0], n0, A[i][1]), at(C[i][0], n1, C[i][1]), at(D[i][0], n1, D[i][1]), at(B[i][0], n0, B[i][1])]), { round, role });
}
/** A flat piece on a wall: a counter-clockwise polygon [along, up] from n0 to n1. */
function plate(S, at, poly, n0, n1, { bevel = 0, role } = {}) {
  const ring = (p, n) => p.map(q => at(q[0], n, q[1])); S.loft(bevel ? [ring(poly, n0), ring(poly, n1 - bevel), ring(aside(poly, bevel, true), n1)] : [ring(poly, n0), ring(poly, n1)], { flat: poly, role });
}
/** A ledge along a wall from u0 to u1 with the profile [out, up]. */
const ledge = (S, at, u0, u1, prof, role) => S.loft([u0, u1].map(u => prof.map(([n, z]) => at(u, n, z))), { flat: prof, role });
/** The same round the corners of a house. run: [wall, from, to], one after the other. */
function belt(S, run, prof, role) {
  const rings = []; run.forEach(([w, u0, u1], i) => {
    const at = face(w), next = run[i + 1]; if (!i) rings.push(prof.map(([n, z]) => at(u0, n, z)));
    if (next) { const v = next[0], t = Math.min(2, Math.tan(Math.atan2(v.turn, v.bend) / 2)); rings.push(prof.map(([n, z]) => at(w.len + n * t, n, z))); } else rings.push(prof.map(([n, z]) => at(u1, n, z)));
  });
  S.loft(rings, { flat: prof, role });
}
/** A lip that stands out by p, t high, its upper edge at z. What stands out far gets a slope below, so that it prints without supports. */
const lip = (o, z, t, p, fall = 0) => { const u = o.nozzle || p > 0.22 ? p * o.under : 0, B = o.sink; return [[-B, z], [p, z - fall], [p, z - t], ...(u ? [[0, z - t - u]] : []), [-B, z - t - u]]; };

/** The free parts of walls put together to runs that go round outer corners. parts: for each wall a list of [from, to]. Ends in an inner corner reach into the other wall. */
function runs(W, parts, sink) {
  const out = [], used = new Set(), full = (w, q) => q[1] > w.len - 1e-6, next = (w, q) => { if (!full(w, q)) return null; const v = W[w.n], a = Math.atan2(v.turn, v.bend), g = a > -0.3 && a < 2.3 && parts[v.i].find(p => p[0] < 1e-6); return g ? [v, g] : null; };
  const before = new Set(); for (const w of W) for (const q of parts[w.i]) { const n = next(w, q); if (n) before.add(n[1]); }
  const follow = (w, q) => { const run = []; while (q && !used.has(q)) { used.add(q); run.push([w, q[0], q[1]]); const n = next(w, q); [w, q] = n || [w, null]; } return run; }, inner = (v, w) => Math.atan2(v.turn, v.bend) < -0.3 && w;
  for (const w of W) for (const q of parts[w.i]) if (!before.has(q) && !used.has(q)) out.push(follow(w, q));
  // all the way round: two halves that overlap a little in the middle of two walls. A ring in one piece would lie round the house like a hole for some slicers
  for (const w of W.slice().sort((a, b) => b.len - a.len)) for (const q of parts[w.i]) if (!used.has(q)) { const l = follow(w, q).map(r => r[0]), i = l.reduce((a, v, j) => j && Math.abs(j - l.length / 2) < l.length / 4 + 0.6 && (!a || v.len > l[a].len) ? j : a, 0) || l.length >> 1; for (const [a, b] of [[0, i], [i, l.length]]) { const run = []; for (let j = a; j <= b; j++) { const v = l[j % l.length]; run.push([v, j === a ? v.len / 2 : 0, j === b ? v.len / 2 + 0.04 : v.len]); } run.loop = true; out.push(run); } }
  for (const r of out) { const a = r[0], b = r.at(-1); if (a[1] < 1e-6 && inner(a[0], true)) a[1] = -sink; if (full(b[0], [b[1], b[2]]) && inner(W[b[0].n], true)) b[2] = b[0].len + sink; }
  return out;
}

/** A box that stands out of a wall, with openings in its front: a stack of loggias, a porch, a bay. */
function bay(S, w, u0, u1, z0, z1, out, sink, rows, deep) {
  const at = face(w), [x, y] = at(u0, out, 0), v = { ...w, x, y, len: u1 - u0 }; S.piece('wall', () => { const p = [[u0, out], [u1, out], [u1, -sink], [u0, -sink]], low = p.map(([u, n]) => S.at(...at(u, n, z0))), high = p.map(([u, n]) => S.at(...at(u, n, z1)));
  wall(S, v, [low[0], low[1], high[1], high[0]], [z0, z0, z1, z1], rows, deep); for (const i of [1, 2, 3]) { const j = (i + 1) % 4; S.tri(low[i], low[j], high[j]); S.tri(low[i], high[j], high[i]); }
  S.tri(low[0], low[2], low[1]); S.tri(low[0], low[3], low[2]); S.tri(high[0], high[1], high[2]); S.tri(high[0], high[2], high[3]); }); return v;
}

// ---- close up: styles and openings

/** How buildings look close up, in metres: width and height of windows, from axis to axis, height of a floor and of a sill above it, share of the ground floor, bars, and so on. */
const LOOKS = {
  village: { wide: [1, 1.25], tall: 1.4, step: [2.7, 3.2], floor: 2.8, sill: 0.95, bars: ['T', 'cross', 'two'], trim: 0.14, plinth: 0.45, eaves: 0.45, verge: 0.2, cover: 'tile', steps: 2 },
  villa: { wide: [1.7, 2.1], tall: 1.4, step: [3.5, 4], floor: 2.8, sill: 0.9, bars: ['two', 'three'], trim: 0, plinth: 0.35, eaves: 0.55, verge: 0.35, cover: 'tile', steps: 1 },
  town: { wide: [1.05, 1.2], tall: 1.95, step: [2.5, 2.9], floor: 3.5, sill: 0.8, ground: 1.2, bars: ['T'], trim: 0.16, plinth: 0.6, course: true, eaves: 0.42, classic: true, verge: 0.12, cover: 'tile', gate: true, steps: 1 },
  panel: { wide: [2, 2.1], tall: 1.45, step: [3.3, 3.6], floor: 2.8, sill: 0.9, bars: ['three'], trim: 0, plinth: 0.5, eaves: 0.06, verge: 0.1, loggia: true, steps: 1 },
  modern: { wide: [2.3, 2.6], tall: 1.8, step: [3, 3.3], floor: 3.5, sill: 0.85, bars: ['two'], trim: 0, plinth: 0.3, eaves: 0.08, verge: 0.15, steps: 1 },
  glass: { grid: true, step: [2, 2.6], floor: 3.5, bars: ['two'], trim: 0, plinth: 0, eaves: 0.08, verge: 0.1 },
  gothic: { arch: 'pointed', wide: [1.4, 1.7], step: [4.6, 5.4], trim: 0, plinth: 0.9, eaves: 0.35, verge: 0.18, cover: 'tile', buttress: true, splay: 0.22 },
  baroque: { arch: 'round', wide: [1.4, 1.6], step: [4.8, 5.4], trim: 0.2, plinth: 0.9, eaves: 0.5, classic: true, verge: 0.18, cover: 'tile', pilaster: true },
  castle: { wide: [0.9, 1.1], tall: 1.5, step: [4, 4.8], floor: 4, sill: 1.1, bars: ['cross'], trim: 0.18, plinth: 0.8, batter: true, eaves: 0.35, verge: 0.12, cover: 'tile', gate: true, quoins: true, steps: 1 },
  hall: { band: true, step: [5, 6], plinth: 0.4, eaves: 0.12, verge: 0.12, cover: 'seam', trim: 0 },
  tower: { arch: 'round', wide: [1, 1.2], step: [4.8, 5.4], trim: 0.16, plinth: 0.7, eaves: 0.35, verge: 0.12, cover: 'tile' },
  chapel: { arch: 'round', wide: [1.2, 1.5], step: [4.2, 5], trim: 0, plinth: 0.4, eaves: 0.35, verge: 0.2, cover: 'seam' },
  garage: { trim: 0, plinth: 0, eaves: 0.1, verge: 0.1, cover: 'seam', bare: true },
  chimney: { trim: 0, plinth: 0, eaves: 0, verge: 0, bare: true },
};
const pick = (list, rnd) => list[Math.floor(rnd() * list.length)], from2 = ([a, b], rnd) => a + (b - a) * rnd();

/** Whether a church ends in a choir with slanted walls, the way gothic ones do. */
const choir = rings => { const r = rings?.[0] || [], n = r.length, least = 0.1 * Math.sqrt(Math.abs(ringArea(r))); return r.filter((p, i) => { const a = r[(i + n - 1) % n], b = r[(i + 1) % n], [ux, uy] = unit(a, p), [vx, vy] = unit(p, b), t = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy); return t > 0.4 && t < 1.25 && Math.hypot(p[0] - a[0], p[1] - a[1]) > least && Math.hypot(b[0] - p[0], b[1] - p[1]) > least; }).length > 2; };
/** Gothic or baroque? From what the map says, else from the roofs and the outline. */
const holy = (list, rnd) => { const text = list.map(b => b.style || '').join(' ').toLowerCase(), year = list.map(b => num(b.year)).find(Boolean) || 0; return /goth/.test(text) ? 'gothic' : /baro|roco|class|renais|roman/.test(text) ? 'baroque' : year > 1945 || /modern|function|contemp/.test(text) ? 'chapel' : year ? (year > 1580 && year < 1840 ? 'baroque' : 'gothic') : list.some(b => /onion|dome/.test(b.roof?.shape)) ? 'baroque' : list.some(b => choir(b.rings)) || rnd() < 0.5 ? 'gothic' : 'baroque'; };
const PITCHED = /gab|hip|mans|pyr|dome|onion|cone|gambrel/;
/**
 * One look for all parts of a building: called once with all records it gives `look` to those that have company, because a tower alone cannot know that it stands at a baroque church.
 * And `round` to a piece of a tower that has only eight corners when the piece above or below it, just as wide, is drawn as a circle.
 */
export function family(list) {
  const all = new Map(); for (const b of list) { const k = b.of ?? b.id; if (!all.has(k)) all.set(k, []); all.get(k).push(b); }
  for (const [id, l] of all) {
    if (l.length < 2) continue; const has = k => l.some(b => b.kind === k), year = l.map(b => num(b.year)).find(Boolean) || 0, old = year ? year < 1946 : l.some(b => PITCHED.test(b.roof?.shape)), look = has('church') ? holy(l, dice(id, 'holy')) : has('castle') ? 'castle' : old ? 'town' : has('flats') ? 'panel' : has('office') || has('glass') || has('hall') ? 'modern' : ''; for (const b of l) if (look) b.look = look;
    const hubs = l.map(b => hub(b.rings?.[0])); hubs.forEach((h, i) => { if (h && h.n < 12 && l.some((q, j) => { const g = hubs[j]; return j !== i && g && (g.n > 11 || q.round || q.roof?.shape === 'cone') && Math.max(g.r, h.r) < 1.3 * Math.min(g.r, h.r) && Math.hypot(g.x - h.x, g.y - h.y) < 0.12 * h.r; })) l[i].round = true; });
  }
  return list;
}

/** The style of a building: from its year or its architecture when the map knows them, else from its kind, its floors, its roof and its neighbours; the rest is thrown once for every house. */
function styleOf(b, o, shape, next) {
  const rnd = dice(b.of ?? b.id ?? '', 'style'), kind = b.kind || 'other', year = num(b.year), text = String(b.style || '').toLowerCase(), floors = num(b.levels) || Math.round(o.all / o.k / 3.2), flat = shape === 'flat', old = year ? year < 1946 : /modern|function|brutal|contemp|international/.test(text) && !/nouveau/.test(text) ? false : /goth|baro|roco|renais|class|nouveau|secess|roman|histori|eclect/.test(text) || !flat, area = o.area / (o.s * o.s); let name;
  if (['garage', 'shed', 'canopy'].includes(kind)) name = 'garage'; else if (kind === 'chimney' || kind === 'glass') name = kind;
  else if (kind === 'tower') name = b.look && b.look !== 'town' ? b.look : b.fort === 'castle' ? 'castle' : /goth/.test(text) || year && year < 1580 ? 'gothic' : b.look ? 'baroque' : flat && (o.all > 60 || o.span / o.s > 15) ? 'modern' : /onion|dome/.test(shape) ? 'baroque' : 'tower';
  else if (kind === 'hall' && b.look !== 'castle') name = kind; else if (b.look) name = b.look; else if (kind === 'church') name = holy([{ ...b, roof: { shape } }], rnd); else if (kind === 'castle') name = kind;
  else if (kind === 'office') name = old && floors < 10 ? 'town' : 'modern'; else if (kind === 'flats') name = old && !(floors > 6 && !next) ? 'town' : 'panel';
  else name = next > 0 && floors > 1 && old ? 'town' : floors > 4 ? 'panel' : (year ? year > 1955 : rnd() < 0.2) ? 'villa' : kind === 'other' && area > 500 ? (old ? 'town' : 'modern') : 'village';
  const sacred = kind === 'church' || ['gothic', 'baroque', 'chapel'].includes(b.look), L = { name, ...LOOKS[name], clock: !!b.clock || sacred && b.fort !== 'castle' }; if (!sacred) L.buttress = false; for (const q of ['wide', 'step']) if (L[q]) L[q] = from2(L[q], rnd); if (L.bars) L.bars = pick(L.bars, rnd);
  if (name === 'village') { L.trim = rnd() < 0.65 ? L.trim : 0; L.shutters = rnd() < 0.3; L.porch = rnd() < 0.45; }
  if (name === 'town') { L.hood = pick(['flat', 'flat', 'gable', ''], rnd); L.segment = rnd() < 0.2; L.quoins = rnd() < 0.4; L.dormers = rnd() < 0.5; L.shop = next > 0 && kind !== 'office'; L.rustic = !L.shop && rnd() < 0.5; }
  if (name === 'gothic' || name === 'baroque') L.cover = rnd() < 0.8 ? 'tile' : 'seam'; if (name === 'panel' || name === 'modern') { L.balcony = kind !== 'office' && rnd() < 0.5; L.loggia = kind === 'flats' && !L.balcony; }
  if (name === 'village' || name === 'villa') L.dormers = rnd() < 0.25; if (/metal|copper|zinc|tin|steel/.test(b.cover)) L.cover = 'seam'; else if (/tile|slate|shingle|wood|eternit/.test(b.cover)) L.cover = 'tile';
  return L;
}

/** The floors from below, [{ z, h }] in mm: the lowest one starts a step above the ground. */
function storeys(b, o, L) {
  const high = o.low - o.from, tall = high / o.k; let n = b.levels > 0 ? Math.round(b.min > 0 ? b.levels * tall / Math.max(1, b.h - o.H / o.k) : b.levels) : 0; if (!n || tall / n < 2.3 || tall / n > 6.5) n = Math.max(1, Math.round(tall / L.floor));
  const up = b.min > 0 ? 0 : Math.min((L.steps || 0) * 0.17 * o.k, high * 0.12), share = Array.from({ length: n }, (_, i) => i || b.min > 0 || n < 2 ? 1 : L.ground || 1), unitH = (high - up) / share.reduce((a, v) => a + v, 0), out = []; let z = o.from + up; for (const q of share) { out.push({ z, h: q * unitH }); z += q * unitH; } return out;
}

/** The middles of the windows along a wall, for windows V wide with at least P between them. */
function axes(w, V, step, near, P) {
  if (w.len < V + 2 * near) return []; const M = Math.max(near, (step - V) / 2), R = w.len - 2 * M, n = R < V ? 1 : Math.max(1, Math.min(Math.floor((R - V) / (V + P) + 1e-6), Math.round((R - V) / step)) + 1);
  return n === 1 ? [w.len / 2] : Array.from({ length: n }, (_, i) => M + V / 2 + i * (R - V) / (n - 1));
}

/** All openings close up: for every wall its rows from below, each a list of { u0, u1, z0, z1, arch, type, bars, deep }. Says in `o` which wall is the front and where the floors are. */
function apertures(b, c, o, L) {
  const { W, m, s, k, from, low, all, free, ground, room, rnd, span } = o, out = W.map(() => []), X = (v, least = 0) => Math.max(v * s, least), Y = (v, least = 0) => Math.max(v * k, least), high = low - from, raised = b.min > 0; o.F = [];
  const D = o.deep, clear = w => { const e = (t, v) => { const a = Math.atan2(t.turn, t.bend) / 2; return a > 0 && o.dull(v) ? m.pier / 2 : a > 0 ? (m.pier / 2 + D * Math.sin(a)) / Math.cos(a) : Math.max(m.pier * -Math.sin(a) * 1.4, m.pier / 2 / Math.cos(a)); }; return Math.max(e(w, W[w.p]), e(W[w.n], W[w.n]), Math.min(X(0.4), w.len * 0.16)) + 1e-6; };
  const roof = (w, u) => o.over ? Math.min(o.over(w.x + w.ux * u, w.y + w.uy * u), o.over(w.x + w.ux * u + w.nx * D, w.y + w.uy * u + w.ny * D)) : o.zs[w.a];
  const ok = (w, q) => q.u1 - q.u0 > m.window * 0.99 && q.z1 - q.z0 > m.window * 0.99 && q.z0 > (raised ? from : ground(w, (q.u0 + q.u1) / 2)) + 0.03 && q.z1 < Math.min(roof(w, q.u0), roof(w, q.u1)) - 0.05 && room[w.i].some(r => q.u0 >= r[0] - 1e-6 && q.u1 <= r[1] + 1e-6) && free(w, (q.u0 + q.u1) / 2, (q.z0 + q.z1) / 2) && free(w, q.u0, q.z0) && free(w, q.u1, q.z0) && free(w, (q.u0 + q.u1) / 2, q.z1);
  /** The surround of an opening ends below the eaves as well, or it comes out of the roof as a white dash. */
  const tuck = (w, q) => { const over = q.trim && o.H ? q.z1 + q.trim + Y(0.12, 2 * m.line) + 0.03 - Math.min(roof(w, q.u0), roof(w, q.u1)) : 0; if (!(over > 0)) return; const d = Math.min(over, 0.3 * (q.z1 - q.z0)); if (q.type === 'window' && q.z0 - d > from + Y(0.5)) q.z0 -= d; q.z1 -= d; if (over > d) q.trim = Math.max(0, q.trim - over + d); };
  const put = (w, row) => { const r = row.filter(q => { tuck(w, q); return ok(w, q); }); if (r.length) out[w.i].push(r); return r; }, item = (u, V, z0, z1, more) => ({ u0: u - V / 2, u1: u + V / 2, z0, z1, n: clamp(2 * Math.round(V / 0.4), 6, 16), ...more });
  // the front: the wall with the most open space before it, then the longest one. A direction in the record wins
  const wide = w => { let d = 0; for (const q of [2, 4, 7, 11]) { if (![0.3, 0.5, 0.7].every(t => free(w, w.len * t, from + Y(1.5), q * s))) break; d = q; } return d; }, look = Number.isFinite(b.front) ? w => -(w.nx * Math.cos(b.front * RAD) + w.ny * Math.sin(b.front * RAD)) * 40 : () => 0;
  const doors = raised ? [] : W.filter(w => w.a < o.n && w.len > X(2.2) && free(w, w.len / 2, from + Y(1.2))).map(w => [w, look(w) + wide(w) * 1.2 + Math.min(18, w.len / s)]).sort((p, q) => q[1] - p[1]).map(p => p[0]), front = o.front = doors[0] || null;
  if (L.name === 'chimney' || high < m.window + 0.15) return out;

  if (L.name === 'garage') {
    if (!front || b.kind === 'canopy') return out; const w = doors.slice().sort((p, q) => p.len - q.len).find(q => q.len > X(2.6)) || front, V = Math.min(b.kind === 'shed' ? X(1) : X(2.5), w.len - 2 * clear(w)), n = b.kind === 'shed' ? 1 : Math.max(1, Math.min(6, Math.floor((w.len - 2 * clear(w) + X(0.6)) / (V + X(0.6)))));
    put(w, axes(w, V, V + X(0.6), clear(w), X(0.5)).slice(0, n).map(u => item(u, V, ground(w, u) + 0.04, Math.min(low - Y(0.25, 0.15), from + Y(b.kind === 'shed' ? 1.95 : 2.15)), { type: b.kind === 'shed' ? 'door' : 'garage', deep: Math.min(D, X(0.12, m.deep)) }))); return out;
  }
  if (L.name === 'hall') {
    // a band of windows under the roof, broken by posts, and a gate in the shorter wall that is free
    const h = clamp(high * 0.2, m.window, Y(1.8, m.window)), z1 = low - Y(0.7, 0.12), gate = doors.slice().sort((p, q) => p.len - q.len).find(w => w.len > X(7)); if (o.tank) return out;
    for (const w of W) {
      const P = Math.max(m.pier, X(0.5, m.rib * 1.6)), ax = axes(w, L.step * s - P, L.step * s, clear(w), P), V = Math.min(ax.length > 1 ? ax[1] - ax[0] - P : L.step * s - P, 2 * ((ax[0] || 0) - clear(w))); if (!ax.length || V < m.window) continue; o.posts ||= []; if (ax.length > 1) o.posts.push([w, ax.slice(1).map((u, i) => (u + ax[i]) / 2), P * 0.62]);
      if (w === gate && !raised) { const mid = ax.reduce((p, q) => Math.abs(q - w.len / 2) < Math.abs(p - w.len / 2) ? q : p), G = Math.min(V, X(4)), top = Math.min(z1 - h - Y(0.5, 0.2), from + Y(4.2)); if (top - from > Y(2.4)) put(w, [item(mid, G, ground(w, mid) + 0.04, top, { type: 'gate', deep: Math.min(D, X(0.2, m.deep)) })]); }
      if (z1 - h > from + 0.1) put(w, ax.map(u => item(u, V, z1 - h, z1, { type: 'window', bars: 'many' })));
    }
    return out;
  }
  // round towers: a window on every fourth part of the way round
  const n0 = o.n, some = Math.max(1, Math.round(n0 / 4)), turn = front ? front.a : 0, mine = (w, i = 0) => n0 < 9 || w.a >= n0 || (w.a - turn + i * Math.max(1, some >> 1) + 4 * n0) % some === 0, tools = { out, X, Y, clear, put, item, ok, doors, high, raised, mine };
  if (L.arch) return church(b, o, L, tools); if (L.name === 'castle' && (span < 4.5 * s || (all * s > 1.6 * span && span < 16 * s))) return keep(b, o, L, tools);

  const F = o.F = storeys(b, o, L); o.stacks = []; o.balconies = []; const V = Math.max(m.window, X(L.wide || 1)), trim = L.trim ? X(L.trim, m.bar * 1.3) : 0, P = Math.max(m.pier + 2 * trim, X(0.45)), fine = V > 2.4 * m.window;
  const dense = L.shop && front && !raised && F[0].h > Y(2.6);
  for (const w of W) {
    const near = clear(w) + (trim && fine ? trim * 0.5 : 0), step = Math.max(L.step * s, V + P);
    if (L.grid) { const p = Math.max(m.pier, X(0.12)), n = Math.max(1, Math.floor((w.len - 2 * near + p) / Math.max(step, 3 * p))), v = (w.len - 2 * near - (n - 1) * p) / n; if (v < m.window) continue; for (const f of F) { const t = Math.max(m.pier, Y(0.35)); put(w, Array.from({ length: n }, (_, i) => ({ u0: near + i * (v + p), u1: near + i * (v + p) + v, z0: f.z + t / 2, z1: f.z + f.h - t / 2, type: 'glass', bars: 'grid' }))); } continue; }
    const ax = axes(w, V, step, near, P); if (!ax.length) continue; const gap = ax.length > 1 ? ax[1] - ax[0] : w.len - 2 * near, street = w === front, at = street && !raised ? (L.gate ? (ax.length < 3 ? ax.length - 1 : pick([0, ax.length >> 1, ax.length >> 1, ax.length - 1], rnd)) : ax.length >> 1) : -1, away1 = new Set(), french = new Set();
    // blocks of flats: loggias in front of every third window, one above the other down to the ground, or balconies
    if ((L.loggia || (L.balcony && o.nozzle && L.name !== 'town')) && !raised && F.length > 2 && ax.length > 3) {
      const bw = Math.min(gap - m.pier, X(3.1)), p = X(1.25, 2.2 * D), t = Math.max(m.rib, X(0.14)), inner = bw - 2 * t, two = inner > 6 && o.nozzle, off = 1 + Math.floor(rnd() * 2);
      ax.forEach((u, j) => { if ((j + off) % 3 || j === at || inner < 2 * m.window || u < bw / 2 || u > w.len - bw / 2 || ![0.05, 0.5, 0.95].every(q => [-0.45, 0, 0.45].every(e => free(w, u + bw * e, from + high * q, p + X(0.6))))) return; away1.add(j); o.stacks.push({ w, u0: u - bw / 2, u1: u + bw / 2, z1: low - Y(0.15, 0.05), out: p, deep: D, rows: F.map(f => (two ? [[t, bw / 2 - t / 2], [bw / 2 + t / 2, bw - t]] : [[t, bw - t]]).map(([u0, u1]) => ({ u0, u1, z0: f.z + Y(1.05), z1: f.z + f.h - Math.max(m.pier * 0.7, Y(0.24)), type: 'loggia', bars: two ? '' : 'two', deep: Math.min(p - 0.04, o.nozzle ? 4 : 2.4) }))).filter(r => r[0].z1 - r[0].z0 > m.window) }); });
    } else if (L.balcony && !raised && F.length > 2 && fine) ax.forEach((u, j) => { if (L.name === 'town' ? j === at : ax.length > 2 && j % 2 === 1 && j !== at) { const p = X(L.name === 'town' ? 0.9 : 1.25), bw = Math.min(gap * 0.94, X(3), 2 * Math.min(u, w.len - u) - X(0.2)); if (p > 2.6 * m.rib && bw > V + 2 * m.rib && [0.4, 0.9].every(q => free(w, u, from + high * q, p + X(1)))) { french.add(j); F.forEach((f, i) => { if (i && (i === 1 || L.name !== 'town')) o.balconies.push({ w, u0: u - bw / 2, u1: u + bw / 2, z: f.z + Y(0.06), out: p }); }); } } });
    F.forEach((f, i) => {
      // an old town house has its best rooms on the first floor and low ones under the roof
      const grade = L.name !== 'town' || F.length < 3 ? 1 : i === 1 ? 1.08 : i === F.length - 1 ? 0.72 : i ? 0.92 : 0.95, h = Math.max(m.window, Math.min(L.tall * grade * k, f.h * 0.66)), z0 = f.z + Math.max(0.5 * m.pier, Math.min(L.sill * k, (f.h - h) * 0.7)), row = ax.map((u, j) => { const door = french.has(j) && i && (i === 1 || L.name !== 'town'), up = door || !french.has(j) || i + 1 >= F.length || (L.name === 'town' && i) ? z0 + h : Math.min(z0 + h, f.z + f.h - Y(0.7)); return item(u, V, door ? f.z + Y(0.12) : z0, up, { type: 'window', bars: L.bars, arch: L.segment ? 'segment' : '', floor: i, door, trim: trim && fine ? trim : 0 }); });
      if (!i && at >= 0) {
        const g = ground(w, ax[at]) + Math.max(0.04, Math.min(f.z - from, Y(0.34))), big = L.gate, dv = big ? Math.min(X(2), gap - P) : Math.min(X(1.1, m.window * 1.4), gap - m.pier), top = big ? Math.min(f.z + f.h - Y(0.55, 0.2), g + Y(3.1)) : Math.max(z0 + h, Math.min(g + Y(2.15), f.z + f.h - Y(0.35, 0.12)));
        if (dense) ax.forEach((u, j) => { if (j !== at) { const v = Math.min(X(2.3), gap - Math.max(m.pier, X(0.4)) - (Math.abs(j - at) === 1 ? 0 : 0)); row[j] = item(u, Math.min(v, 2 * Math.min(u, w.len - u) - 2 * near), g + Y(0.35), Math.min(f.z + f.h - Y(0.85, 0.35), g + Y(3)), { type: 'shop', bars: 'shop', floor: 0 }); } });
        row[at] = item(ax[at], Math.max(dv, m.window), g, top, { type: 'door', big, arch: big ? pick(['round', 'segment'], rnd) : '', trim: trim && fine ? trim * (big ? 1.3 : 1) : 0, floor: 0, deep: big ? Math.min(D * 1.6, X(0.35)) : D }); if (!ok(w, row[at])) row[at] = item(ax[at], V, z0, z0 + h, { type: 'window', bars: L.bars, floor: 0, trim: trim && fine ? trim : 0 }); else o.door = { w, q: row[at] };
      }
      put(w, row.filter((_, j) => !away1.has(j)));
    });
  }
  return out;
}

/** The openings of castle towers and walls: few and small ones, that follow the stairs round a tower; real windows only at the top. */
function keep(b, o, L, { out, X, Y, clear, put, item, doors, raised, mine }) {
  const { W, m, s, span, ground } = o, slim = span < 4.5 * s, F = o.F = storeys(b, o, { ...L, floor: 4.6, steps: 0 });
  for (const w of W) {
    const wide = w.len - 2 * clear(w), us = w.len > X(9) ? axes(w, X(1), X(5.5), clear(w), X(2)) : [w.len / 2]; if (wide < m.window) continue; const gate = w === doors[0] && !raised && w.len > X(2) ? us.length >> 1 : -1;
    F.forEach((f, i) => {
      const top = i === F.length - 1 && i && !slim, v = Math.min(wide, Math.max(m.window, X(top ? 0.95 : 0.34))), h = top ? Math.min(f.h * 0.5, Math.max(v * 1.25, Y(1.5))) : Math.min(f.h * 0.5, Math.max(v * 1.8, Y(1.35))), z = f.z + f.h * 0.52, row = us.map(u => item(u, v, z - h / 2, z + h / 2, top ? { type: 'window', bars: 'cross', floor: i, trim: v > 2.4 * m.window ? X(L.trim, m.bar * 1.3) : 0 } : { type: 'slit', floor: i }));
      if (!i && gate >= 0) { const g = ground(w, us[gate]) + Y(0.12, 0.04), q = item(us[gate], Math.min(wide, X(slim ? 2.6 : 1.7, m.window * 1.4)), g, Math.min(f.z + f.h - Y(0.5, 0.2), g + Y(3.1)), { type: 'door', big: true, arch: 'round', trim: X(0.24, m.bar * 1.3), floor: 0, deep: Math.min(o.deep * 1.8, X(0.45, m.deep)) }), l = put(w, [...row.slice(0, gate), q, ...row.slice(gate + 1)]); if (l.includes(q)) o.door = { w, q }; return; }
      if (mine(w, top ? 0 : i)) put(w, row);
    });
  }
  return out;
}

/** The openings of churches and towers: tall windows between the buttresses, a portal and a rose in the west front, slits and belfry windows in towers. */
function church(b, o, L, { out, X, Y, clear, put, item, doors, high, raised, mine }) {
  const { W, m, s, k, from, low, all, span, ground } = o, tower = b.kind === 'tower' || (all * s > 2.2 * span && span / s < 14 && (b.part || o.area < 130 * s * s)), arch = L.arch, D = o.deep; o.tower = tower; o.bays = [];
  if (tower) {
    // storeys about seven metres high: belfry windows at the top, small ones below, a clock between them
    const n = Math.max(1, Math.round(high / k / 7.5)), h = high / n; o.F = Array.from({ length: n }, (_, i) => ({ z: from + i * h, h }));
    for (const w of W) {
      const near = clear(w) + (L.buttress ? X(0.5) : X(0.35)), wide = w.len - 2 * near; if (wide < m.window) continue; const top = o.F.at(-1), V = Math.min(X(1.15, m.window * 1.3), wide), two = wide > 2 * V + Math.max(2 * m.pier, X(0.7)), z1 = top.z + h - Math.max(Y(1, 0.2), h * 0.16), bh = Math.max(h * 0.3, Math.min(Y(3.6), h * 0.55, z1 - top.z - (L.clock ? 10.6 * m.bar + Y(0.65) : 0))), off = two ? Math.min(wide / 2 - V / 2, V * 0.5 + Math.max(m.pier * 1.2, X(0.38))) : 0;
      if (n > 1 && o.door !== null && w === doors[0] && !raised) { const v = Math.min(X(1.5, m.window * 1.4), wide), g = ground(w, w.len / 2) + Y(0.3, 0.05), q = item(w.len / 2, v, g, g + Math.min(Y(3), h * 0.55), { arch, type: 'door', big: v > X(1.3), trim: X(0.2, m.bar * 1.3), deep: Math.min(D * 1.6, X(0.4)) }); if (put(w, [q]).length) o.door = { w, q }; }
      for (let i = o.door?.w === w ? 1 : 0; i < n - 1; i++) { if (!mine(w, i)) continue; const v = Math.max(m.window, X(0.55)), hh = Math.max(v * 1.8, Y(1.5)), z = o.F[i].z + h * 0.5; if (wide >= v && hh < h * 0.6) put(w, [item(w.len / 2, v, z - hh / 2, z + hh / 2, { arch, type: 'slit', trim: 0 })]); }
      // the roof of the nave may reach up to the belfry: then its openings begin above it
      if (mine(w)) { const us = (two ? [-off, off] : [0]).map(d => w.len / 2 + d), hid = z => us.some(u => !o.free(w, u - V / 2, z) || !o.free(w, u + V / 2, z)); let z0 = z1 - bh; if (hid(z0)) { while (z0 < z1 - V && hid(z0)) z0 += bh / 16; z0 += Y(0.3, 0.1); } put(w, us.map(u => item(u, V, z0, z1, { arch, type: 'bell', bars: 'louvre', trim: X(0.16, m.bar * 1.2) }))); }
    }
    return out;
  }
  const gable = new Set(o.gables || []), ends = W.filter(w => gable.has(w.i) && o.free(w, w.len / 2, from + high * 0.3)), west = raised ? null : ends.filter(w => o.free(w, w.len / 2, from + Y(1.5), 2 * s)).sort((p, q) => (Number.isFinite(b.front) ? (p.nx - q.nx) * Math.cos(b.front * RAD) + (p.ny - q.ny) * Math.sin(b.front * RAD) : q.nx - p.nx))[0] || null; o.west = west;
  for (const w of W) {
    const near = clear(w); if (w === west) {
      const v = Math.min(X(2.6), w.len * 0.36), g = ground(w, w.len / 2) + Y(0.45, 0.05), ph = Math.min(high * 0.42, v * 1.9 * k / s), q = item(w.len / 2, v, g, g + ph, { arch, type: 'door', big: true, portal: true, trim: X(0.3, m.bar * 1.5), deep: Math.min(X(0.7), D * 2.5) }); if (put(w, [q]).length) o.door = { w, q };
      const r = Math.min(X(4.4), w.len * 0.42, low - q.z1 - Y(1.6)), z = q.z1 + (low - q.z1) * 0.54; if (r > Math.max(X(1.6), 5 * m.window)) put(w, [{ u0: w.len / 2 - r / 2, u1: w.len / 2 + r / 2, z0: z - r / 2, z1: z + r / 2, arch: 'circle', n: clamp(2 * Math.round(r / 0.5), 10, 24), type: 'rose', trim: X(0.25, m.bar * 1.4) }]);
      else if (high * 0.4 > Y(2)) put(w, [item(w.len / 2, Math.max(m.window, X(1.3)), q.z1 + Y(1, 0.2), low - Y(0.6, 0.15), { arch, type: 'lancet', bars: 'tracery' })]); continue;
    }
    const V = Math.min(Math.max(m.window, X(L.wide)), (w.len - 2 * near) * 0.8), n = Math.max(1, Math.round((w.len - (L.buttress ? 0 : near)) / (L.step * s))), bay = w.len / n; if (V < m.window || w.len < V + 2 * near) continue;
    const side = w === doors.find(q => q !== west && q.len > X(9)) && !o.door ? n >> 1 : -1, z1 = low - Math.max(Y(0.9, 0.18), high * 0.09), z0 = Math.max(from + high * (arch === 'round' ? 0.36 : 0.26), from + Math.min(Y(2.4), high * 0.4)), row = Array.from({ length: n }, (_, i) => item((i + 0.5) * bay, Math.min(V, bay * 0.5), z0, z1, { arch, type: 'lancet', bars: 'tracery', trim: L.trim ? X(L.trim, m.bar * 1.3) : 0, splay: L.splay ? Math.max(0, Math.min(X(L.splay), (Math.min(V, bay * 0.5) - m.window) / 2, (z1 - z0) * 0.08)) : 0 }));
    if (side >= 0 && !raised) { const u = (side + 0.5) * bay, g = ground(w, u) + Y(0.17, 0.04), q = item(u, Math.min(X(1.3, m.window * 1.4), bay * 0.5), g, Math.min(z0 - Y(0.35, 0.15), g + Y(2.5)), { arch, type: 'door', trim: X(0.18, m.bar * 1.3) }); if (q.z1 - q.z0 > Y(1.7) && put(w, [q]).length) o.door = { w, q }; }
    put(w, row); if (bay > V * 1.6) o.bays.push([w, bay, n]);
  }
  return out;
}

// ---- close up: windows, doors and everything around them

/** Where a line crosses a ring of [along, up]: i = 0: from which height to which above the point v; i = 1: from where to where at the height v. */
const across = (r, v, i) => { let lo = Infinity, hi = -Infinity; r.forEach((a, j) => { const b = r[(j + 1) % r.length]; if ((a[i] - v) * (b[i] - v) <= 0 && a[i] !== b[i]) { const t = a[1 - i] + (b[1 - i] - a[1 - i]) * (v - a[i]) / (b[i] - a[i]); lo = Math.min(lo, t); hi = Math.max(hi, t); } }); return [lo, hi]; };

/** Everything that belongs to one opening: frame and bars or the leaves of a door inside it, sill, surround, hood, shutters and steps outside. */
function dress(S, w, q, o, L) {
  const { m, s, k, sink } = o, at = face(w), X = (v, least = 0) => Math.max(v * s, least), Y = (v, least = 0) => Math.max(v * k, least), G = -(q.deep || o.deep), bar = X(0.07, m.bar), high = Y(0.07, Math.max(2 * m.line, m.bar * 0.8)), pane = 1.6 * m.bar, fd = Math.min(-G * 0.6, X(0.06, m.out)), e = 0.03;
  const hole = rim(q), ring = q.splay ? aside(hole, q.splay, true) : hole, us = ring.map(p => p[0]), zs = ring.map(p => p[1]), a = Math.min(...us), z = Math.min(...zs), V = Math.max(...us) - a, h = Math.max(...zs) - z, mid = a + V / 2;
  const frame = V >= 2 * bar + 2 * pane && h >= 2 * high + 2 * pane, f = frame ? bar : 0, Vi = V - 2 * f, front = G + fd * 0.8, back = G - 0.05;
  const post = (u, z0 = -1e9, z1 = 1e9, t = bar) => { const p = across(ring, u - t / 2, 0), r = across(ring, u + t / 2, 0), lo = Math.max(z0, Math.min(p[0], r[0]) - e), hi = Math.min(z1, Math.max(p[1], r[1]) + e); if (hi - lo > t) cube(S, at, u - t / 2, u + t / 2, back, front, lo, hi); };
  const rail = (y, u0 = -1e9, u1 = 1e9, t = high) => { const p = across(ring, y - t / 2, 1), r = across(ring, y + t / 2, 1), lo = Math.max(u0, Math.min(p[0], r[0]) - e), hi = Math.min(u1, Math.max(p[1], r[1]) + e); if (hi - lo > t) cube(S, at, lo, hi, back, front - 0.012, y - t / 2, y + t / 2); };
  const fit = (n, len, t) => Math.max(1, Math.min(n, Math.floor((len + t) / (pane + t)))), posts = (n, z0, z1) => { n = fit(n, Vi, bar); for (let i = 1; i < n; i++) post(a + f + Vi * i / n, z0, z1); return n; }, rails = (n, z0 = z, z1 = z + h) => { n = fit(n, z1 - z0, high); for (let i = 1; i < n; i++) rail(z0 + (z1 - z0) * i / n); };
  if (frame && q.type !== 'slit') strip(S, at, ring, bar, 0.04, back, G + fd, { round: true });
  const spring = () => q.arch ? Math.min(...edge(q)[1].map(p => p[1])) : z + h;

  if (q.bars === 'T') { if (h * 0.3 > pane + high && Vi > 2 * pane + bar) { rail(z + h * 0.68); post(mid, -1e9, z + h * 0.68); } else if (Vi > 2 * pane + bar) post(mid); }
  else if (q.bars === 'cross') { posts(2); if (h * 0.36 > pane + high) rail(z + h * 0.64); } else if (q.bars === 'two') posts(2); else if (q.bars === 'three') { if (Vi > 3 * pane + 2 * bar) posts(3); else posts(2); }
  else if (q.bars === 'many') posts(Math.round(Vi / X(1.3))); else if (q.bars === 'grid') { posts(Math.max(2, Math.round(Vi / X(1.3)))); if (h * 0.3 > pane + high) rail(z + h * 0.72); }
  else if (q.bars === 'louvre') rails(Math.round(h / Y(0.42)));
  else if (q.bars === 'shop') { if (h * 0.22 > pane + high) rail(z + h * 0.76); posts(Math.round(Vi / X(1.1)), -1e9, z + h * 0.76); if (Y(0.35) > 2 * high) cube(S, at, a - e, a + V + e, back, front, z - e, z + Y(0.3)); }
  else if (q.bars === 'tracery') {
    // slender lights with an arch each, and a round one above them
    const n = fit(Vi > X(2) ? 3 : 2, Vi, bar), zsp = spring() - V * 0.12, v = V / n, r = V * 0.21; if (n > 1) for (let i = 1; i < n; i++) post(a + v * i, -1e9, zsp + 0.02);
    if (n > 1 && q.arch !== 'circle' && v > 2 * pane) for (let i = 0; i < n; i++) strip(S, at, edge({ u0: a + v * i, u1: a + v * (i + 1), z0: zsp - v * 4, z1: zsp + v * (q.arch === 'round' ? 0.5 : 0.86), arch: q.arch, n: 6 })[1], bar / 2, bar / 2, back, front);
    if (n === 2 && r - bar / 2 > pane * 0.6) { const y = zsp + v * 0.86 + r * 0.62; strip(S, at, rim({ u0: mid - r, u1: mid + r, z0: y - r, z1: y + r, arch: 'circle', n: 7 }), bar / 2, bar / 2, back, front - 0.006, { round: true }); }
    const sad = Math.floor((zsp - z) / Y(1.6)); if (Y(1.6) > 4 * pane) for (let i = 1; i <= sad; i++) rail(z + (zsp - z) * i / (sad + 1), -1e9, 1e9, Math.max(2 * m.line, m.bar * 0.7));
  }
  if (q.type === 'rose') {
    const R = V / 2 - f, r = R * 0.34, y = z + h / 2, n = R > 9 * pane ? 12 : R > 4 * pane ? 8 : 6, turn = Math.PI / n; if (r > pane) strip(S, at, rim({ u0: mid - r, u1: mid + r, z0: y - r, z1: y + r, arch: 'circle', n: 8 }), bar / 2, bar / 2, back, front, { round: true });
    for (let i = 0; i < n; i++) { const c = Math.cos(turn + i * 2 * Math.PI / n), d = Math.sin(turn + i * 2 * Math.PI / n), r0 = r > pane ? r : 0, r1 = R + f * 0.6; strip(S, at, [[mid + c * r0, y + d * r0], [mid + c * r1, y + d * r1]], bar / 2, bar / 2, back, front - 0.012); }
    // a small arch between every two spokes
    if (R * Math.sin(turn) > 2 * pane) for (let i = 0; i < n; i++) { const c = (i + 1) * 2 * Math.PI / n, ra = R * Math.sin(turn) / (1 + Math.sin(turn)), p = Array.from({ length: 7 }, (_, j) => { const t = c + Math.PI / 2 - Math.PI * j / 6; return [mid + Math.cos(c) * (R - ra) + Math.cos(t) * ra, y + Math.sin(c) * (R - ra) + Math.sin(t) * ra]; }); strip(S, at, p.reverse(), bar / 2, bar / 2, back, front - 0.02); }
  }
  if (q.type === 'door') {
    const zt = q.arch ? spring() : h > Y(2.5) ? z + h * 0.78 : z + h, n = V > X(1.45) ? 2 : 1, v = (V - 2 * f) / n; if (n > 1) post(mid, -1e9, zt); if (zt < z + h - high - pane) { rail(zt); if (n > 1 || V > 4 * pane) posts(V > 6 * pane + 4 * bar ? 4 : 2, zt); }
    const g = Math.max(bar * 0.9, v * 0.16), rows = zt - z > 3 * v ? 3 : 2, tall = zt - z - high; if (v - 2 * g > 1.5 * m.bar) for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) { const u = a + f + v * i + g, y0 = z + g + (tall - g) * j / rows, y1 = z + (tall - g) * (j + 1) / rows; if (y1 - y0 > 1.5 * m.bar) plate(S, at, [[u, y0], [u + v - 2 * g, y0], [u + v - 2 * g, y1], [u, y1]], back, G + fd * 0.55, { bevel: Math.min(fd * 0.4, 0.12) }); }
  }
  if (q.type === 'garage' || q.type === 'gate') { rails(q.type === 'gate' ? 4 : 5); if (q.type === 'gate') posts(4); }

  // outside
  const out = X(0.05, m.out), p = X(0.09, m.out * 1.5), trim = q.trim || 0, zt = q.z1, left = q.u0, right = q.u1; if (['glass', 'loggia', 'rose', 'slit'].includes(q.type)) { if (q.type === 'rose' && trim) strip(S, at, hole, -0.015, trim, -sink, out, { round: true, bevel: out * 0.4 }); return; }
  if (trim) {
    const path = [...edge(q)[1]].reverse(); path.unshift([right, q.z0 - 0.03]); path.push([left, q.z0 - 0.03]); strip(S, at, path, -0.015, trim, -sink, out, { bevel: out * 0.4 });
    const kz = zt + (o.nozzle ? 0.01 : -trim * 0.15); if (q.big && !q.portal && q.arch && Y(0.3) > 3 * m.bar) plate(S, at, [[mid - trim * 0.42, kz], [mid + trim * 0.42, kz], [mid + trim * 0.65, zt + trim * 1.35], [mid - trim * 0.65, zt + trim * 1.35]], -sink, o.nozzle ? Math.min(out * 1.8, Math.max(out, 0.55)) : out * 1.8);      // the keystone
  }
  if (q.portal) for (const [i, r] of [[1, 0.42], [2, 0.8]]) { const g = X(r), path = [...edge(q)[1]].reverse(); path.unshift([right, o.floor]); path.push([left, o.floor]); strip(S, at, path, -(trim + g * 0.6), trim + g * 0.6 + X(0.2, m.bar), -sink, out + i * X(0.09, m.out * 0.7), { bevel: out * 0.4 }); }
  if (['window', 'lancet', 'bell'].includes(q.type) && !q.door) ledge(S, at, left - trim - X(0.05), right + trim + X(0.05), lip(o, q.z0 + 0.014, Y(0.07, 2 * m.line), p, q.type === 'window' ? 0 : p * 0.5));
  if (L.hood && q.floor === 1 && q.type === 'window' && Y(0.1) * 2 > 2 * m.line && zt + trim + Y(0.1) + 2 * Y(0.12, 2 * m.line) < o.low) {
    const y = zt + trim + Y(0.1), t = Y(0.09, 2 * m.line), r = X(0.17, m.out * 2), u0 = left - trim - X(0.08), u1 = right + trim + X(0.08), f2 = lip(o, y + t, t, r); ledge(S, at, u0, u1, f2);
    if (L.hood === 'gable') { const rise = (u1 - u0) * 0.24, b2 = Math.max(2 * m.line, X(0.09)); plate(S, at, [[u0, y + t - 0.02], [u1, y + t - 0.02], [mid, y + t + rise]], -sink, r * 0.45); strip(S, at, [[u1, y + t + b2 * 0.3], [mid, y + t + rise + b2 * 0.3], [u0, y + t + b2 * 0.3]], b2 * 0.7, b2 * 0.5, -sink, r); }
  }
  if (L.shutters && q.type === 'window' && !q.arch) { const v = V * 0.46, g = trim + X(0.04); if (v > 3 * m.bar) for (const u of [left - g - v, right + g]) { plate(S, at, [[u, q.z0], [u + v, q.z0], [u + v, zt], [u, zt]], -sink, out * 1.2, { bevel: out * 0.4 }); const n = v > 5 * m.bar ? 2 : 0, i = v * 0.16; for (let j = 0; j < n; j++) plate(S, at, [[u + i, q.z0 + h * (j + 0.12) / n], [u + v - i, q.z0 + h * (j + 0.12) / n], [u + v - i, q.z0 + h * (j + 0.88) / n], [u + i, q.z0 + h * (j + 0.88) / n]], 0, out * 1.2 + m.out * 0.7, { bevel: m.out * 0.5 }); } }
  if (q.type === 'shop') { const y = zt + Y(0.12), t = Y(0.42); if (t > 3 * m.line) plate(S, at, [[left - X(0.08), y], [right + X(0.08), y], [right + X(0.08), y + t], [left - X(0.08), y + t]], -sink, X(0.09, m.out * 1.3), { bevel: X(0.04, m.out * 0.6) }); }
  if (q.type === 'door') {
    // steps from the ground up to the door, and a small roof above it
    const g = o.ground(w, mid), rise = q.z0 - g, n = Math.max(1, Math.min(4, Math.round(rise / Y(0.17)))), tread = X(0.3, m.rib * 0.8); if (rise > 0.05) for (let i = 0; i < n; i++) cube(S, at, left - trim - X(0.12) - tread * i * 0.6, right + trim + X(0.12) + tread * i * 0.6, -sink, tread * (i + 1) + X(0.15), o.floor, q.z0 + 0.012 - rise * i / n);
    if (L.porch) { const y = zt + Y(0.42), r = Math.min(X(0.8), o.nozzle ? 1.6 : 2.2), t = Y(0.1, 2 * m.line), u0 = left - X(0.35), u1 = right + X(0.35); ledge(S, at, u0, u1, [[-sink, y + sink * 0.4], [r, y - r * 0.4], [r, y - r * 0.4 - t], [r * 0.8, y - r * 0.4 - t], [0, y - r * 0.4 - t - r * 0.8 * Math.max(o.under, 0.8)], [-sink, y - r * 0.4 - t - r * 0.8 * Math.max(o.under, 0.8)]], 'roof'); }
  }
}

// ---- close up: ledges, corners and roofs

/** Where a wall is free at the height z, as a list of [from, to] without the `gaps`. */
function openParts(o, w, z, gaps = []) {
  const n = clamp(Math.ceil(w.len / Math.max(0.35, 0.5 * o.s)), 2, 48), out = []; let a = -1;
  for (let i = 0; i <= n; i++) if (i < n && o.free(w, w.len * (i + 0.5) / n, z)) { if (a < 0) a = i; } else if (a >= 0) { out.push([w.len * a / n, w.len * i / n]); a = -1; }
  return gaps.reduce((l, [g0, g1]) => l.flatMap(([p, q]) => [[p, Math.min(q, g0)], [Math.max(p, g1), q]].filter(r => r[1] - r[0] > 0.05)), out);
}
/** A part of a run, measured along the walls. */
function slice(run, d0, d1) { const out = []; let d = 0; for (const [w, a, b] of run) { const p = Math.max(a, a + d0 - d), q = Math.min(b, a + d1 - d); if (q > p + 1e-6) out.push([w, p, q]); d += b - a; } return out; }
/** The edges where two slopes of a roof meet and fall away to both sides: [a, b, slope to the left, slope to the right]. */
function crests(P) {
  const who = new Map(), out = []; P.hold.forEach((f, i) => f.ids.forEach((a, j) => who.set(a + ' ' + f.ids[(j + 1) % f.ids.length], i)));
  P.hold.forEach((f, i) => f.ids.forEach((a, j) => {
    const b = f.ids[(j + 1) % f.ids.length], g = who.get(b + ' ' + a), p = P.pts[a], q = P.pts[b]; if (g === undefined || g <= i || P.hold[g].e.wall === f.e.wall || P.hold[g].e.nx * f.e.nx + P.hold[g].e.ny * f.e.ny > 0.93) return; const [ux, uy] = unit(p, q), z = [f, P.hold[g]].map(h => plane(h.ids.map(v => P.pts[v]))), x = (p[0] + q[0]) / 2, y = (p[1] + q[1]) / 2, h = (p[2] + q[2]) / 2;
    const l = z[0]([x - uy, y + ux]) - h, r = z[1]([x + uy, y - ux]) - h; if (l < -0.05 && r < -0.05) out.push([p, q, l, r]);
  })); return out;
}

/** Everything that stands out of the walls and the roof. rows: the openings; R: the roof, R.plain: the same without its rows of tiles. */
function adorn(S, b, c, o, L, rows, R) {
  const { W, m, s, k, from, low, top, free, sink, under, nozzle } = o, rnd = dice(b.id ?? '', 'adorn'), X = (v, least = 0) => Math.max(v * s, least), Y = (v, least = 0) => Math.max(v * k, least), raised = b.min > 0, P = R.plain, gable = new Set(o.gables), flat = !R.H, tiers = !!R.spokes, all = rows.map(r => r.flat()), line = m.line, highest = Math.max(from, ...all.flat().map(q => q.z1 + (q.trim || 0)));
  const holes = (w, z0, z1, more = 0) => all[w.i].filter(q => q.z0 < z1 && q.z1 + (q.trim || 0) > z0).map(q => { const d = (q.trim || 0) + more + (q.portal ? X(1.1) + m.bar : 0); return [q.u0 - d, q.u1 + d]; });
  const around = (z, prof, { role = 'wall', gaps = () => [], only = () => true } = {}) => { for (const r of runs(W, W.map(w => only(w) ? openParts(o, w, z, gaps(w)) : []), sink)) belt(S, r, prof, role); };
  for (const w of W) for (const q of all[w.i]) dress(S, w, q, o, L);
  if (L.bare && L.name === 'chimney') { const p = X(0.12, m.out * 1.3); for (const z of [top - Y(0.9, 0.2), top - Y(3, 0.7)]) if (z > from + Y(3)) around(z, lip(o, z, Y(0.4, 3 * line), p)); return; }

  // from below: the plinth, bands of dressed stone, a ledge between the floors, corner stones
  const course = z => lip(o, z, Y(0.18, 3 * line), X(0.1, m.out * 1.4), Math.min(Y(0.04), 0.1)), F = o.F || [], foot = from + Y(L.plinth || 0); let ledges = [];
  if (L.plinth && !raised && high(foot)) { const p = X(0.06, m.out), d = L.batter ? X(0.4, m.out * 2) : p; around(from + Math.min(Y(0.25), 0.4), [[-sink, o.floor], [d, o.floor], [p, foot], [0, foot + p], [-sink, foot + p]], { gaps: w => holes(w, o.floor, foot + p, 0.01) }); }
  function high(z) { return z < low - Y(1); }
  if (L.course && F.length > 1 && !raised) ledges = [F[1].z + Y(0.12)]; else if (o.tower) ledges = F.slice(1).map(f => f.z); else if (L.arch && !raised) { const l = all.flat().filter(q => q.type === 'lancet'); if (l.length) ledges = [Math.min(...l.map(q => q.z0)) - Y(0.4, 0.12)]; }
  for (const z of ledges) if (z > foot + Y(0.4) && z < low - Y(1)) around(z - Y(0.1), course(z), { gaps: w => holes(w, z - Y(0.3), z + 0.02, 0.01) });
  if (L.rustic && F.length > 1 && Y(0.42) > 3.2 * m.bar) { const z1 = F[1].z - Y(0.16), p = X(0.035, m.out), n = Math.round((z1 - foot - p) / Y(0.42)), d = (z1 - foot - p) / n, g = Math.max(m.out, Y(0.05)); for (let i = 0; i < n; i++) { const z = foot + p + i * d + g, y = z + d - g, e = Math.min(p * 0.6, d * 0.2); around(z, [[-sink, z], [p - e, z], [p, z + e], [p, y - e], [p - e, y], [-sink, y]], { gaps: w => holes(w, z, y, 0.02) }); } }
  const under1 = z => z - Y(0.7, 0.2); if (L.quoins && Y(0.4) > 5 * line && Y(0.4) > 2.4 * m.bar) for (const w of W) {
    const v = W[w.n], a = Math.atan2(v.turn, v.bend), z0 = Math.max(foot + X(0.06, m.out), from), z1 = under1(low), n = Math.round((z1 - z0) / Y(0.4)), d = (z1 - z0) / n, g = Math.max(m.out, Y(0.03)), room = Math.min(w.len - Math.max(0, ...all[w.i].map(q => q.u1 + (q.trim || 0))), Math.min(v.len, ...all[v.i].map(q => q.u0 - (q.trim || 0)))) - m.pier * 0.6; if (a < 0.9 || a > 2.2 || room < 2 * m.bar) continue;
    for (let i = 0; i < n; i++) { const z = z0 + i * d, [p, q] = i % 2 ? [0.6, 0.36] : [0.36, 0.6], mid = z + d / 2; if (free(w, w.len - X(0.2), mid) && free(v, X(0.2), mid)) belt(S, [[w, w.len - Math.min(X(p, 1.6 * m.bar), room, w.len * 0.45), w.len], [v, 0, Math.min(X(q, 1.6 * m.bar), room, v.len * 0.45)]], [[-sink, z + g / 2], [X(0.04, m.out), z + g / 2], [X(0.04, m.out), z + d - g / 2], [-sink, z + d - g / 2]]); }
  }
  // buttresses and pilasters between the windows, posts of a hall
  const strut = (w, u, width, d1, z1, z2, deep = sink) => { const d2 = d1 * 0.62, a = from + (z2 - from) * 0.52; ledge(S, face(w), u - width / 2, u + width / 2, [[-deep, o.floor], [d1, o.floor], [d1, a], [d2, a + (d1 - d2) * 1.4], [d2, z2 - d2 * 1.2], [0, z2 + d2 * 0.2], [-deep, z2 + d2 * 0.2]]); };
  const corner = w => { const v = W[w.n], l = Math.hypot(w.nx + v.nx, w.ny + v.ny) || 1, nx = (w.nx + v.nx) / l, ny = (w.ny + v.ny) / l; return { ...w, x: v.x, y: v.y, nx, ny, ux: ny, uy: -nx, len: 0 }; }, sharp = w => { const v = W[w.n], a = Math.atan2(v.turn, v.bend); return a > 0.3 && a < 2 && w.len > X(2.5) && v.len > X(2.5) && free(w, w.len * 0.85, from + Y(1.5)) && free(v, v.len * 0.15, from + Y(1.5)); };
  if (L.buttress && !raised && !b.finned) {
    const bw = X(0.8, m.rib * 1.4), d = X(o.tower ? 1.1 : 1.5, m.rib * 1.6); for (const [w, bay, n] of o.bays || []) for (let i = 1; i < n; i++) if (!all[w.i].some(q => q.u0 - (q.trim || 0) < i * bay + bw / 2 && q.u1 + (q.trim || 0) > i * bay - bw / 2) && [0.2, 1.1].every(f => free(w, i * bay, from + Y(1.2), d * f))) strut(w, i * bay, bw, d, 0, low - Y(0.7));
    for (const w of W) if (sharp(w)) { const q = corner(w); if (free(q, 0, from + Y(1.2), d * 1.1)) strut(q, 0, bw, d, 0, o.tower ? from + (low - from) * 0.8 : low - Y(0.7), sink + bw * 0.6); }
  }
  if (L.pilaster) { const v = X(0.6, m.bar * 2), p = X(0.09, m.out), z1 = under1(low); for (const [w, bay, n] of o.bays || []) for (let i = 1; i < n; i++) if (free(w, i * bay, from + Y(2))) plate(S, face(w), [[i * bay - v / 2, foot], [i * bay + v / 2, foot], [i * bay + v / 2, z1], [i * bay - v / 2, z1]], -sink, p); if (o.tower || o.bays) for (const w of W) if (sharp(w)) belt(S, [[w, w.len - v, w.len], [W[w.n], 0, v]], [[-sink, foot], [p, foot], [p, z1], [-sink, z1]]); }
  for (const [w, us, v] of o.posts || []) for (const u of us) if (free(w, u, from + Y(2)) && !holes(w, from, low - Y(1)).some(q => q[0] < u + v && q[1] > u - v && q[1] - q[0] > X(3.5))) cube(S, face(w), u - v / 2, u + v / 2, -sink, X(0.14, m.out * 1.3), o.floor, low - 0.03);
  for (const q of o.stacks || []) { const n = openParts(o, q.w, from + (low - from) * 0.5); if (n.some(r => r[0] <= q.u0 && r[1] >= q.u1)) { const v = bay(S, q.w, q.u0, q.u1, o.floor, q.z1, q.out, sink, q.rows, q.deep); for (const p of q.rows.flat()) dress(S, v, p, o, {}); } }
  for (const q of o.balconies || []) {
    const at = face(q.w), a = q.out, t = Math.max(m.rib, X(0.1)), d = Y(0.14, 2 * line), z = q.z, h = Y(1); ledge(S, at, q.u0, q.u1, [[-sink, z - d - a * (nozzle ? 1 : 0.35)], [0, z - d - a * (nozzle ? 1 : 0.35)], [a, z - d], [a, z + h], [a - t, z + h], [a - t, z], [-sink, z]]); for (const u of [q.u0, q.u1 - t]) cube(S, at, u, u + t, -sink, a - 0.012, z - 0.03, z + h - 0.012);
    const v = Math.max(m.bar, X(0.06)), n = Math.floor((q.u1 - q.u0 - v) / (2.6 * v)); if (X(0.1) > 1.4 * m.bar) for (let i = 0; i <= n; i++) { const u = q.u0 + i * (q.u1 - q.u0 - v) / n; cube(S, at, u, u + v, a - 0.05, a + m.out * 0.8, z + Y(0.1), z + h - Y(0.08)); }
  }

  // the edge of the roof
  const room = low - highest - Y(0.06), tan = R.tan || 0, wide = Math.min(X(L.eaves || 0, m.out * 1.5), nozzle ? 2.4 : 1.8);
  if (L.name !== 'chimney' && !(flat && L.name === 'castle')) {
    const t = Y(0.12, 2 * line), drop = a => Math.min(a * tan * 0.45, Y(0.22)), need = a => drop(a) + 2.2 * t + a * Math.max(under, 0.5), a = need(wide) > room && !flat ? Math.max(m.out * 1.2, wide * clamp((room - 2.2 * t) / (need(wide) - 2.2 * t), 0.2, 1)) : wide, f = flat ? 0 : drop(a), z0 = (flat ? top : low) + 0.014, U = Math.max(under, L.classic ? 0.7 : 0), eave = w => !gable.has(w.i) && (flat || Math.abs(o.zs[w.a] - o.zs[w.b]) < 1e-3);
    const parts = W.map(w => eave(w) && !(o.over && o.zs[w.a] > low + 0.05) ? openParts(o, w, low - 0.06).map(([p, q]) => [p, q]) : []);
    // over a gable the roof stands out as well: the ends of the eaves meet it
    const v = Math.min(X(L.verge || 0, m.out), nozzle ? 0.5 : 0.9), reach = w => gable.has(w.i) && free(w, w.len / 2, low + R.H * 0.3) ? v : 0; for (const w of W) for (const q of parts[w.i]) { if (q[1] > w.len - 1e-6 && gable.has(w.n) && W[w.n].turn > 0.5) q[1] = w.len + Math.max(1e-5, reach(W[w.n])); if (q[0] < 1e-6 && gable.has(w.p) && w.turn > 0.5) q[0] = -Math.max(1e-5, reach(W[w.p])); }
    const list = runs(W, parts, sink), B = Math.max(sink, flat ? o.rim + m.out * 0.8 : 0), slab = flat ? [[-B, z0 - 0.03], [a, z0 - 0.03], [a, z0 + t], [-B, z0 + t]] : [[-sink, z0 + Math.min(tan, 3) * sink * 0.8], [0, z0], [a, z0 - f], [a, z0 - f - t], [-sink, z0 - f - t]];
    o.eaves = Math.min(o.eaves, list.length ? z0 - (flat ? 0.03 : f + t) : 1e9);
    // gutters, and pipes that lead the water down at the ends of a wall
    const g = X(0.13), pipe = Math.max(X(0.1), m.bar), zg = z0 - f - 0.02; if (!nozzle && !flat && !raised && g > 1.3 * m.out && ['village', 'villa', 'town'].includes(L.name) && a > 2 * m.out) for (const r of list) {
      belt(S, r, [[a - 0.03, zg], [a + g, zg], [a + g * 0.93, zg - g * 0.5], [a + g * 0.5, zg - g * 0.9], [a - 0.03, zg - g]], 'roof'); if (X(0.1) < m.bar) continue;
      for (const [w, u, d] of [[r[0][0], r[0][1], 1], [r.at(-1)[0], r.at(-1)[2], -1]]) { if (r.loop || w.len < X(3)) continue; const v = clamp(u, 0, w.len) + d * X(0.28); if (all[w.i].some(q => q.u0 - (q.trim || 0) < v + pipe && q.u1 + (q.trim || 0) > v - pipe) || !free(w, v, from + (low - from) * 0.4)) continue; const at = face(w); S.loft([[pipe * 0.4, foot], [pipe * 0.4, low - Y(0.75)], [a + g * 0.45, zg - g * 0.7]].map(([n, z], i) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => at(v + x * pipe / 2, n + y * pipe * (i < 2 && y < 0 ? 0.9 : 0.5), z)))); }
    }
    // what lies on the wall round a flat roof has the colour of the wall: two strips along a narrow roof would look like a mistake
    for (const r of list) {
      belt(S, r, slab, flat && o.rim ? 'wall' : 'roof'); const y = z0 - f - (flat ? 0.02 : t) + 0.012, q = nozzle ? Math.max(a * 0.8, a - 0.3) : a * 0.8, h = Math.max(line * 2, t * 0.7); if (flat && !L.classic && a < 0.3) continue; if (q < m.out) continue;
      belt(S, r, L.classic && a > 4 * m.out ? [[-sink, y], [q, y], [q, y - h], [q * 0.62, y - h - q * 0.38 * U], [q * 0.62, y - h * 1.6 - q * 0.38 * U], [q * 0.24, y - h * 1.6 - q * 0.76 * U], [q * 0.24, y - h * 2.4 - q * 0.76 * U], [0, y - h * 2.4 - q * U], [-sink, y - h * 2.4 - q * U]] : [[-sink, y], [q, y], [q, y - line], [0, y - line - q * U], [-sink, y - line - q * U]], 'wall');
    }
    if (o.over) for (const w of W) if (free(w, w.len / 2, Math.min(o.zs[w.a], o.zs[w.b]) - 0.06)) { const [za, zb] = [o.zs[w.a], o.zs[w.b]], g = (zb - za) / w.len, e = X(0.25, m.out * 1.5); if (za > low + 0.05 || zb > low + 0.05) strip(S, face(w), [[w.len + e, zb + g * e], [-e, za - g * e]], t, m.out * 0.5, -sink, e, { role: 'roof' }); }
    // boards along the slopes of a gable
    for (const g of P?.ends || []) {
      const v0 = o.V[g.e.wall], w = W[v0.of], q = g.ids.map(i => [(P.pts[i][0] - w.x) * w.ux + (P.pts[i][1] - w.y) * w.uy, P.pts[i][2], i]), i = q.findIndex(p => p[2] === v0.b); if (i < 0 || !reach(w)) continue; const path = [...q.slice(i), ...q.slice(0, i)]; if (path.at(-1)[2] !== v0.a) continue;
      const chain = path.map(p => [p[0], p[1] + 0.014]), far = W[w.n], near = W[w.p]; if (parts[far.i].some(p => p[0] < 0)) chain.unshift([w.len + a, z0 - f]); if (parts[near.i].some(p => p[1] > near.len)) chain.push([-a, z0 - f]); strip(S, face(w), chain, Y(0.17, 3 * line), Math.max(R.step || 0, m.out * 0.6), -sink, v, { role: 'roof' });
    }
  }
  if (tiers) spire(S, o, L, R, X, Y); if (o.tower && !raised || (o.tower && raised)) belfry(S, b, o, L, R, all, X, Y, rnd); if (flat) { if (L.name === 'castle') battlement(S, o, X, Y); else terrace(S, b, o, L, X, Y, rnd); }
  if (!P || !P.hold) return;

  // on the roof: ridge tiles, seams, chimneys, dormers
  const half = X(0.12, m.bar * 0.8), t = Math.max(Y(0.05), m.out, (R.step || 0) + m.out * 0.6); for (const [p, q, l, r] of crests(P)) { const len = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); if (len < 2 * half) continue; const [ux, uy] = unit(p, q), e = half * 0.6 / len, drops = Math.abs(p[2] - q[2]) > len * 0.05, end = i => { const g = i ? 1 + (drops && q[2] < p[2] ? 0 : e) : drops && p[2] < q[2] ? 0 : -e, x = p[0] + (q[0] - p[0]) * g, y = p[1] + (q[1] - p[1]) * g, z = p[2] + (q[2] - p[2]) * g; return [[-half, l * half - sink - t], [half, r * half - sink - t], [half, r * half + t * 0.75], [0, t], [-half, l * half + t * 0.75]].map(([d, h]) => [x + uy * d, y - ux * d, z + h]); }; S.loft([end(0), end(1)], { role: 'roof' }); }
  const roofs = P.hold.map(f => ({ f, w: o.V[f.e.wall], z: plane(f.ids.map(i => P.pts[i])), poly: f.ids.map(i => P.pts[i]) })), taken = [], fits = (poly, list, d) => list.every(p => inside(poly, p[0], p[1]) && poly.every((q, i) => away(p, q, poly[(i + 1) % poly.length]) > d));
  if (L.dormers && !raised) for (const { w, z, poly, f } of roofs) {
    const at = face(w), tan = (z([w.x + w.nx, w.y + w.ny]) - z([w.x, w.y])), D = X(1.5, m.window + 3 * m.bar), V = Math.max(m.window, D * 0.56), d0 = X(0.6), zf = low + tan * d0, ze = zf + Y(1.45), zr = ze + D * 0.4; if (tan / (k / s) < 0.55 || f.ids.indexOf(w.a) < 0 || zr > top - Y(0.35) || w.len < X(6) || !free(w, w.len / 2, low - 0.06)) continue;
    const d1 = (zr - low) / tan, us = axes(w, D, X(4.2), X(1.6), X(1.8)); for (const u of us) {
      if (!fits(poly, [at(u - D / 2, -d0, 0), at(u + D / 2, -d0, 0), at(u - D / 2, -(ze - low) / tan, 0), at(u + D / 2, -(ze - low) / tan, 0), at(u, -d1, 0)], X(0.35))) continue; const [x, y] = at(0, -d0, 0), g = { ...w, x, y }, on = face(g), pent = n => [[u - D / 2, zf - Y(0.4)], [u + D / 2, zf - Y(0.4)], [u + D / 2, ze], [u, zr], [u - D / 2, ze]].map(p => on(p[0], n, p[1]));
      const q = { u0: u - V / 2, u1: u + V / 2, z0: zf + Y(0.22, 0.06), z1: ze - Y(0.06, 0.05), type: 'window', bars: 'two', trim: 0, deep: Math.min(o.deep, D * 0.2) }; S.loft([pent(-(d1 - d0) - X(0.1)), pent(0)], { lid: ids => { const hole = frame(S, g, { ...q, n: 6 }), ring = [...hole.low, ...hole.high.slice().reverse()]; recess(S, g, ring, q.deep); return tile([ids.map((i, j) => [[u - D / 2, zf - Y(0.4)], [u + D / 2, zf - Y(0.4)], [u + D / 2, ze], [u, zr], [u - D / 2, ze]][j].concat(i)), ring.slice().reverse()]); }, into: true });
      dress(S, g, q, o, {}); const e = X(0.14, m.out), r = Y(0.1, 2 * line); strip(S, on, [[u + D / 2 + e, ze - e * 0.8], [u, zr], [u - D / 2 - e, ze - e * 0.8]], 0.03, r, -(d1 - d0) - X(0.05), X(0.14, m.out), { role: 'roof' }); taken.push(at(u, -d0, 0));
    }
  }
  if (!raised && !b.part && L.cover === 'tile') { const l = chimneys({ pts: P.pts, hold: P.hold, H: R.H }, b, o); for (const g of [...l.values()].flat()) {
    const x = g.reduce((v, p) => v + p[0], 0) / 4, y = g.reduce((v, p) => v + p[1], 0) / 4, ring = (d, z) => g.map(p => { const l = Math.hypot(p[0] - x, p[1] - y); return [p[0] + (p[0] - x) / l * d * 1.414, p[1] + (p[1] - y) / l * d * 1.414, z]; }), z0 = Math.min(...roofs.map(r => inside(r.poly, x, y) ? r.z([x, y]) : 1e9)), z1 = top + Y(0.75, 0.15), e = X(0.07, m.out), h = Y(0.1, 2 * line); if (z0 > 1e8) continue;
    S.loft([ring(0, z0 - Y(0.8, 0.3)), ring(0, z1 - h - e), ring(e, z1 - h), ring(e, z1)], { role: 'roof' }); const w = Math.hypot(g[1][0] - g[0][0], g[1][1] - g[0][1]); if (w * 0.5 > m.rib * 1.4) S.loft([ring(-w * 0.27, z1 - 0.03), ring(-w * 0.27, z1 + Y(0.28)), ring(-w * 0.33, z1 + Y(0.3))], { role: 'roof' }); } }
  if (L.cover === 'seam' && !R.step) { const step = X(0.6, 4 * m.bar), v = m.bar, h = m.out; for (const { w, z, poly } of roofs) { const own = W[w.of]; if (own.bow && (w.i - o.at[own.i]) % Math.max(1, Math.round(step / w.len))) continue; const ds = poly.map(p => (p[0] - w.x) * w.ux + (p[1] - w.y) * w.uy), a = Math.min(...ds), n = Math.floor((Math.max(...ds) - a) / step); for (let i = 0; i <= n; i++) { const u = a + (Math.max(...ds) - a - n * step) / 2 + i * step, q = across(poly.map(p => [(p[0] - w.x) * w.ux + (p[1] - w.y) * w.uy, (p[0] - w.x) * w.nx + (p[1] - w.y) * w.ny]), u, 0); if (q[1] - q[0] < 4 * v) continue; const end = d => [[-v / 2, -sink], [v / 2, -sink], [v / 2, h], [-v / 2, h]].map(([x, y]) => { const p = face(w)(u + x, -d, 0); return [p[0], p[1], z(p) + y]; }); S.loft([end(q[0] + 0.02), end(q[1] - 0.02)], { role: 'roof' }); } } }
}

/** Ribs on the edges of a spire or a dome, on churches with a ball and a cross at its end. */
function spire(S, o, L, R, X, Y) {
  const { m, sink } = o, [cx, cy] = R.mid, n = R.spokes.length, v = X(0.11, m.bar * 0.9), t = X(0.07, m.out), pick = n <= 12 ? 1 : Math.max(1, Math.round(n / 8)); if (L.name === 'chimney') return; const smooth = o.W.some(w => w.bow), ribs = !smooth || (!R.straight && o.span > X(9));
  if (ribs) R.spokes.forEach((l, i) => { if (i % pick) return; const rings = l.filter((p, j) => !j || p[2] > l[j - 1][2] + 1e-4).map(p => { const r = Math.hypot(p[0] - cx, p[1] - cy) || 1, x = (p[0] - cx) / r, y = (p[1] - cy) / r, q = Math.min(sink * 2, r * 0.9); return [[r - q, -v], [r + t, -v * 0.8], [r + t, v * 0.8], [r - q, v]].map(([d, u]) => [cx + x * d - y * u, cy + y * d + x * u, p[2]]); }); if (rings.length > 1) S.loft(rings, { role: 'roof' }); });
  if (!o.nozzle && ['gothic', 'baroque', 'chapel'].includes(L.name) && X(0.35) > m.tip) {
    const q = Math.max(m.tip, X(0.12)), r = Math.max(0.75 * q, X(0.2)), z = o.top, h = Math.min(Y(1.5), 8 * q), [ux, uy] = o.W.length ? [o.W[0].ux, o.W[0].uy] : [1, 0], ring = (d, y) => Array.from({ length: 8 }, (_, i) => [cx + Math.cos(i * Math.PI / 4) * d, cy + Math.sin(i * Math.PI / 4) * d, y]), bar = (a, z0, z1) => S.loft([z0, z1].map(y => [[-a, -q / 2], [a, -q / 2], [a, q / 2], [-a, q / 2]].map(([u, v]) => [cx + ux * u - uy * v, cy + uy * u + ux * v, y])), { role: 'roof' });
    S.loft([[0.55, -0.35], [0.9, 0.35], [1, 0.9], [0.8, 1.55], [0.4, 1.9]].map(([d, y]) => ring(r * d, z + r * y)), { role: 'roof' }); bar(q / 2, z + r * 1.5, z + r * 1.8 + h); bar(Math.max(h * 0.27, q), z + r * 1.8 + h * 0.6, z + r * 1.8 + h * 0.6 + q);
  }
}

/** The upper end of a tower: a clock on every free side of a church or a town hall, corner turrets round a gothic spire, pinnacles when it is flat. */
function belfry(S, b, o, L, R, all, X, Y, rnd) {
  const { W, m, low, free, sink } = o, F = o.F || [], last = F.at(-1); if (!last) return;
  if (L.clock && F.length > 1) for (const w of W) {
    const bell = all[w.i].filter(q => q.type === 'bell'); if (!bell.length) continue; const z1 = bell[0].z0 - Y(0.35), r = Math.min(X(1.15, 5.2 * m.bar), (z1 - last.z - Y(0.25)) / 2, w.len * 0.34), z = z1 - r, u = w.len / 2, at = face(w); if (r < 5 * m.bar || !free(w, u - r, z) || !free(w, u + r, z)) continue;
    const ring = d => rim({ u0: u - d, u1: u + d, z0: z - d, z1: z + d, arch: 'circle', n: 10 }), p = X(0.05, m.out); plate(S, at, ring(r), -sink, p, { bevel: p * 0.4 }); strip(S, at, ring(r * 0.9), m.bar * 0.55, m.bar * 0.55, 0, p + m.out * 0.8, { round: true }); for (const [d, a] of [[0.72, 0.4], [0.5, 2.6]]) strip(S, at, [[u - Math.cos(a) * r * 0.12, z - Math.sin(a) * r * 0.12], [u + Math.cos(a) * r * d, z + Math.sin(a) * r * d]], m.bar / 2, m.bar / 2, 0, p + m.out * 0.8);
  }
  if (L.buttress && !R.H && !b.raised) for (const w of W) {
    const v = W[w.n], a = Math.atan2(v.turn, v.bend), r = X(0.4, m.tip * 0.6); if (a < 1.2 || a > 2 || w.len < 6 * r || v.len < 6 * r || !free(w, w.len - 0.05, low - Y(0.3)) || !free(v, 0.05, low - Y(0.3))) continue; const x = v.x + (w.nx + v.nx) * r * 0.75, y = v.y + (w.ny + v.ny) * r * 0.75, ring = (d, z) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [x + w.ux * i * d - w.uy * j * d, y + w.uy * i * d + w.ux * j * d, z]), e = X(0.07, m.out), z = o.top + Y(1.3);
    S.loft([ring(r, low - Y(0.4)), ring(r, z), ring(r + e, z + e), ring(r + e, z + e + Y(0.12, 2 * m.line)), ring(m.tip / 2, z + Y(2.6, r * 3))]);
  }
  if (L.buttress && R.spokes && W.length <= 8 && o.span > X(4.5) && rnd() < 0.6) for (const w of W) {
    const v = W[w.n], a = Math.atan2(v.turn, v.bend), r = X(0.62, m.tip * 0.8); if (a < 1.2 || a > 2 || w.len < 5 * r || v.len < 5 * r || !free(w, w.len - r, low - Y(0.4)) || !free(v, r, low - Y(0.4)) || !free(w, w.len - 0.05, low + Y(0.6)) || !free(v, 0.05, low + Y(0.6))) continue;
    const l = Math.hypot(w.nx + v.nx, w.ny + v.ny), x = v.x + (w.nx + v.nx) / l * r * 0.5, y = v.y + (w.ny + v.ny) / l * r * 0.5, ring = (d, z) => Array.from({ length: 8 }, (_, i) => [x + Math.cos((i + 0.5) * Math.PI / 4) * d, y + Math.sin((i + 0.5) * Math.PI / 4) * d, z]), z0 = low - Y(1.9), z1 = low + Y(2.2), e = X(0.08, m.out), d = X(0.1, m.out * 1.4);
    S.loft([ring(r * 0.2, z0 - r * 1.1), ring(r, z0), ring(r, z1), ring(r + e, z1 + e), ring(r + e, z1 + e + d), ring(m.tip / 2, z1 + Y(3.4, r * 3))], { role: 'wall' });
  }
}

/** The top of a castle tower or wall: a parapet that stands out on a slope, with merlons. It is all of the colour of the wall. */
function battlement(S, o, X, Y) {
  const { W, m, low, top, sink, from } = o, p = X(0.3, m.out * 2), t = Math.max(o.rim, m.rib), z = Math.max(from + 0.1, top - Y(1.1, 0.2)), wide = X(0.85, m.rib * 1.5), gap = X(0.65, m.pier * 1.15), h = Y(0.75, Math.max(0.2, m.rib)), body = [[-sink, z - p * 1.15], [0, z - p * 1.15], [p, z], [p, top + 0.012], [-t, top + 0.012], [-t, top - Math.min(0.1, Y(0.1))], [-sink, top - Math.min(0.1, Y(0.1))]].filter((q, i, l) => t > sink + 0.01 || i < 5), tooth = [[-t, top - 0.03], [p, top - 0.03], [p, top + h], [-t, top + h]];
  for (const r of runs(W, W.map(w => openParts(o, w, low - 0.06)), sink)) {
    belt(S, r, body); o.stone = true; const len = r.reduce((a, q) => a + q[2] - q[1], 0), n = Math.max(1, Math.round((len + gap) / (wide + gap))), loop = !!r.loop, step = loop ? len / n : n > 1 ? (len - wide) / (n - 1) : 0;
    for (let i = 0; i < n; i++) { const a = loop ? i * step + (step - wide) / 2 : n > 1 ? i * step : (len - wide) / 2, q = slice(r, a, a + wide); if (q.length) belt(S, q, tooth); }
  }
}

/** What stands on a flat roof: the head of the stairs, a skylight or two. */
function terrace(S, b, o, L, X, Y, rnd) {
  const { m, W, low, rs, area, s } = o, at = low, r = rs[0], real = area / s / s; if (real < 120 || L.name === 'garage' || !o.rim || b.fort) return; const clear = (x, y, d) => inside(r, x, y) && rs.every(l => l.every((p, i) => away([x, y], p, l[(i + 1) % l.length]) > d)) && !rs.slice(1).some(l => inside(l, x, y));
  const w = W.reduce((a, q) => q.len > a.len ? q : a), done = [], along = r.map(p => (p[0] - w.x) * w.ux + (p[1] - w.y) * w.uy), across = r.map(p => (p[0] - w.x) * w.nx + (p[1] - w.y) * w.ny), a0 = Math.min(...along), a1 = Math.max(...along), v0 = Math.min(...across), v1 = Math.max(...across); const put = (sizes, n, side) => { for (let i = 0; i < n; i++) { const u = a0 + (a1 - a0) * (i + 0.5) / n, v = v0 + (v1 - v0) * side, x = w.x + w.ux * u + w.nx * v, y = w.y + w.uy * u + w.ny * v, [a, d, h] = sizes, R = Math.hypot(X(a), X(d)) / 2; if (!clear(x, y, R + X(0.9)) || done.some(q => Math.hypot(q[0] - x, q[1] - y) < q[2] + R + X(0.6))) continue; done.push([x, y, R]); const ring = (e, z) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [x + w.ux * i * (X(a) / 2 + e) - w.uy * j * (X(d) / 2 + e), y + w.uy * i * (X(a) / 2 + e) + w.ux * j * (X(d) / 2 + e), z]), e = X(0.08, m.out), t = Y(0.12, 2 * m.line), z = at + Y(h, 0.2); S.loft([ring(0, at - 0.1), ring(0, z - t - e), ring(e, z - t), ring(e, z)], { role: 'roof' }); } };
  put([4.2, 3.2, 2.6], L.name === 'panel' ? Math.max(1, Math.round(w.len / X(16))) : real > 250 ? 1 : 0, 0.5); if (X(1.1) > 3 * m.rib) put([1.4, 1.1, 0.5], Math.min(6, Math.round(real / 110)), rnd() < 0.5 ? 0.3 : 0.7);
}

/**
 * The roof with rows of tiles: every row begins with a small step, so that a close look finds them. way: how wide a row is along the slope, up: how far its edge stands out.
 * R.plain stays the roof without them, for everything that is put on it.
 */
function tiled(R, o, way, up) {
  if (R.tiers) {
    const out = []; let last = [R.levels.foot, 1], step = 0; if (!R.straight) return R;
    for (const [z, k] of R.levels) { const run = (last[1] - k) * R.reach, high = z - last[0], len = Math.hypot(run, high), n = run > 1e-6 ? Math.max(1, Math.round(len / way)) : 1; step = n > 1 ? Math.min(up * len / run, 0.4 * high / n) : 0; for (let j = 1; j <= n; j++) { const q = [last[0] + high * j / n, last[1] + (k - last[1]) * j / n]; out.push(q); if (j < n) out.push([q[0] + step, q[1]]); } last = [z, k]; }
    return { ...R, ...R.tiers(out), step };
  }
  if (R.grow.T < 1.5 * way) return R;
  // no row may begin at the very height where a ridge ends: there the two slopes are only a hair apart
  const { line, T, z0, stops, times } = R.grow, apart = t => { for (let i = 0; i < 9; i++) { const q = times.find(v => Math.abs(v - t) < 0.02); if (q === undefined) break; t = q + 0.0201; } return t; }, H = R.H, g = new Front(o.rs, o.rnd), P = g.pts, z = P.map(() => z0), steep = []; let t0 = 0, from = z0, was = [0, 0], step = 0, done = false;
  line.forEach(([a, h], i) => {
    const run = (a - was[0]) * T, high = (h - was[1]) * H, len = Math.hypot(run, high), n = Math.max(1, Math.min(Math.round(len / way), Math.floor(run / 0.05))), stop = stops[i] || stops[0]; step = Math.min(up * len / run, 0.4 * high / n);
    for (let j = 1; j <= n && !done; j++) {
      const last = i === line.length - 1 && j === n, at = (was[0] + (a - was[0]) * j / n) * T, t1 = last ? at : apart(at); if (t1 > at + 0.4 * run / n) continue; const to = z0 + was[1] * H + high * (run > 1e-6 ? (t1 / T - was[0]) / (a - was[0]) : j / n), first = P.length, k = t1 > t0 ? (to - from) / (t1 - t0) : 0; if (!g.run(last ? Infinity : t1 - t0, w => stop.has(w) ? 0 : 1)) fail('no way up in rows');
      for (let q = first; q < P.length; q++) z[q] = from + (P[q][2] - t0) * k; done = last || !g.loops.length; if (done) break;
      for (const l of g.loops) { const twin = l.map(q => { z.push(to + step); return P.push([q.x, q.y, t1]) - 1; }); l.forEach((q, m) => { const v = (m + 1) % l.length; steep.push({ ids: [q.s, l[v].s, twin[v], twin[m]], e: q.b, gable: q.b.w === 0, steep: true }); }); l.forEach((q, m) => { q.s = twin[m]; }); } from = to + step; t0 = t1;
    }
    was = [a, h];
  });
  const pts = P.map((p, i) => [p[0], p[1], z[i]]), [fs] = weld(pts, [...g.faces, ...steep], []), hold = fs.filter(f => !f.gable && !f.steep), wallsOf = new Map(); for (const f of fs) if (f.gable) { if (!wallsOf.has(f.e.wall)) wallsOf.set(f.e.wall, []); wallsOf.get(f.e.wall).push(f); }
  // a gable is one face from the eaves to the ridge again: what its rows share goes away
  const ends = [...wallsOf.values()].flatMap(list => { const next = new Map(); for (const f of list) f.ids.forEach((a, i) => { const b = f.ids[(i + 1) % f.ids.length]; if (next.get(b)?.delete(a)) return; if (!next.has(a)) next.set(a, new Set()); next.get(a).add(b); }); const out = []; for (const a of next.keys()) while (next.get(a)?.size) { const ids = []; let q = a; do { ids.push(q); const s = next.get(q); if (!s || s.size !== 1) fail('a gable in pieces'); const [v] = s; s.delete(v); q = v; } while (q !== a); out.push({ ids, e: list[0].e, gable: true }); } return out; });
  return { ...R, pts, faces: [], hold, steep: fs.filter(f => f.steep && !f.gable), ends, step, plain: R };
}

/** The pieces of a house, by their numbers, as solids of the geometry library. Those that do not touch each other go into one solid together: that is quicker than one by one. */
function clumps(K, m, which) {
  const list = m.shells || [{ p: 0, t: 0 }], out = []; for (const i of which) {
    const { p, t } = list[i], e = list[i + 1], P = e ? e.p : m.deep.length, T = e ? e.t : m.tri.length, b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (let q = p * 3; q < P * 3; q++) { const v = m.pos[q], a = q % 3; if (v < b[a]) b[a] = v; if (v > b[a + 3]) b[a + 3] = v; }
    let g = out.find(o => !o.some(({ b: c }) => c[0] < b[3] + 1e-3 && c[3] > b[0] - 1e-3 && c[1] < b[4] + 1e-3 && c[4] > b[1] - 1e-3 && c[2] < b[5] + 1e-3 && c[5] > b[2] - 1e-3)); if (!g) out.push(g = []); g.push({ p, t, P, T, b });
  }
  return out.map(g => { const q = joined(m, g); return K.solid(q.pos, q.tri, q.deep); });
}
/** Some pieces of a mesh as a mesh of their own. */
function joined(m, list) {
  const pos = new Float32Array(list.reduce((v, q) => v + q.P - q.p, 0) * 3), tri = new Uint32Array(list.reduce((v, q) => v + q.T - q.t, 0)), deep = new Uint8Array(pos.length / 3); let a = 0, b = 0;
  for (const { p, t, P, T } of list) { pos.set(m.pos.subarray(p * 3, P * 3), a * 3); deep.set(m.deep.subarray(p, P), a); for (let i = t; i < T; i++) tri[b++] = m.tri[i] - p + a; a += P - p; } return { pos, tri, deep };
}
const union = (K, l) => l.length > 1 ? K.Manifold.union(l) : l[0];

/** One clean solid out of all the pieces of a house (K: from kernel.js): some slicers and every solid-geometry program like that better than pieces that reach into each other. */
export function fuse(K, m) { return m.shells?.length > 1 ? K.sync(() => ({ ...m, ...K.marked(union(K, clumps(K, m, m.shells.map((_, i) => i)))), shells: null })) : m; }

/**
 * What takes the colour of the roof, as a solid to cut a house with: everything above the eaves but the gables. They keep the colour of the wall under a skin of roof, and so does
 * the parapet of a flat roof. P: the roof without rows of tiles; skin: how thick the roof colour is above a gable or on a flat roof, in mm.
 */
function roofside(K, S, o, P, skin) {
  const above = z => K.section([[[-900, -900], [900, -900], [900, 900], [-900, 900]]]).extrude(900).translate([S.x, S.y, z]);
  // a hair away from the parapet, or a film without any thickness would stay on it
  if (!o.H) return P.floor ? K.section(P.floor.map(r => r.map(p => [p[0] + S.x, p[1] + S.y]))).offset(-0.01, 'Miter', 2).extrude(900).translate([0, 0, o.low - skin]) : above(o.top - skin);
  // a roof with one slope is a slab: what is under it stays wall on all sides
  if (P.over) { const T = new Solid(S.x, S.y), [x0, y0, x1, y1] = o.rs[0].reduce((q, p) => [Math.min(q[0], p[0] - 9), Math.min(q[1], p[1] - 9), Math.max(q[2], p[0] + 9), Math.max(q[3], p[1] + 9)], [1e9, 1e9, -1e9, -1e9]), l = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], drop = skin * Math.hypot(1, P.over(1, 0) - P.over(0, 0), P.over(0, 1) - P.over(0, 0)); T.loft([l.map(p => [...p, P.over(...p) - drop]), l.map(p => [...p, 900])]); return clumps(K, { ...T.mesh(), deep: new Uint8Array(T.d), shells: T.shells }, [1])[0]; }
  const T = new Solid(S.x, S.y), d = Math.max(1.5 * o.m.rib, 0.3), low = o.eaves - 1; for (const g of P.ends || []) {
    const w = o.V[g.e.wall], i = g.ids.indexOf(w.b), l = [...g.ids.slice(i), ...g.ids.slice(0, i)]; if (i < 0 || l.at(-1) !== w.a) continue; const q = aside(l.map(i => [(P.pts[i][0] - w.x) * w.ux + (P.pts[i][1] - w.y) * w.uy, P.pts[i][2]]), skin), ends = [w.len - 0.02, 0.02];
    for (const [a, b, u] of [[0, 1, ends[0]], [q.length - 1, q.length - 2, ends[1]]]) { const v = (q[b][1] - q[a][1]) / (q[b][0] - q[a][0] || 1); q[a] = [u, Math.max(low + 0.05, q[a][1] + (Math.abs(v) < 50 ? v : 0) * (u - q[a][0]))]; }
    const ring = [[ends[1], low], [ends[0], low], ...q]; if (ringArea(ring) > 0.02) T.loft([-d, d].map(n => ring.map(p => face(w)(p[0], n, p[1]))), { flat: ring });
  }
  if (T.shells.length < 2) return above(o.eaves); const M = { ...T.mesh(), deep: new Uint8Array(T.d), shells: T.shells }; return K.Manifold.difference([above(o.eaves), ...clumps(K, M, T.shells.slice(1).map((_, i) => i + 1))]);
}
/** The shells of one role, without the body. high: only those that reach above this height and do not just lie on a gable. */
const those = (m, o, S, role, high = -1e9) => (m.shells || []).flatMap((q, i, l) => {
  if (!i || q.role !== role) return []; if (high < -1e8) return [i]; const P = l[i + 1]?.p ?? m.deep.length; let top = -1e9; for (let v = q.p; v < P; v++) top = Math.max(top, m.pos[v * 3 + 2]); if (top <= high) return [];
  const d = Math.max(1.5 * o.m.rib, 0.3) - 0.01; return o.gables.some(g => { const w = o.W[g]; for (let v = q.p; v < P; v++) if (Math.abs((m.pos[v * 3] - S.x - w.x) * w.nx + (m.pos[v * 3 + 1] - S.y - w.y) * w.ny) > d) return false; return true; }) ? [] : [i];
});
/** The house as two solids for two colours that share their cut exactly: walls, gables and everything of stone; and the roof with its edge. Either can be null. */
function parted(K, m, S, o, P, skin) {
  if (o.stone) return { wall: fuse(K, m), roof: null };
  return K.sync(() => {
    const cut = roofside(K, S, o, P, skin), roof = clumps(K, m, those(m, o, S, 'roof')), stone = clumps(K, m, those(m, o, S, 'wall', Math.min(o.eaves, o.low - skin))); let top = clumps(K, m, [0])[0].intersect(cut); if (stone.length) top = K.Manifold.difference([top, ...stone]); if (roof.length) top = union(K, [top, ...roof]);
    // what is thinner than paper belongs to nobody
    const tidy = q => { const l = q.decompose(), k = l.filter(p => p.volume() > 0.003); return k.length < l.length ? k.length ? K.Manifold.union(k) : null : q; }, whole = union(K, clumps(K, m, (m.shells || [0]).map((_, i) => i))), roofs = tidy(top), wall = tidy(roofs ? whole.subtract(roofs) : whole);
    return { wall: wall && K.marked(wall), roof: roofs && K.marked(roofs) };
  });
}
/**
 * The same for a map with many houses, without joining anything: only the body is cut in two. What stands out of it goes whole to the side it belongs to, as a mesh of its own (`trim`),
 * and only dormers, which reach deep into the roof, are taken out of it. -> { wall: [mesh, ...], roof: [mesh, ...] }
 */
function sorted(K, m, S, o, P, skin) {
  const list = m.shells || [], part = i => ({ p: list[i].p, t: list[i].t, P: list[i + 1]?.p ?? m.deep.length, T: list[i + 1]?.t ?? m.tri.length }), trims = Object.fromEntries(['wall', 'roof'].map(role => { const l = those(m, o, S, role); return [role, l.length ? [{ ...joined(m, l.map(part)), trim: true }] : []]; })), body = list.length > 1 ? joined(m, [part(0)]) : { pos: m.pos, tri: m.tri, deep: m.deep };
  if (o.stone) return { wall: [body, ...trims.wall, ...trims.roof], roof: [] };
  return K.sync(() => {
    const [top, rest] = K.solid(body.pos, body.tri, body.deep).split(roofside(K, S, o, P, skin)), deep = list.flatMap((q, i) => q.into ? [i] : []), real = q => q.isEmpty() || q.volume() < 0.003 ? [] : [K.marked(q)];
    try { return { wall: [...real(rest), ...trims.wall], roof: [...real(deep.length && !top.isEmpty() ? K.Manifold.difference([top, ...clumps(K, m, deep)]) : top), ...trims.roof] }; } finally { top.delete(); rest.delete(); }
  });
}

// ---- windows for the flat walls of a scanned building

/**
 * The flat upright faces of a mesh in metres: { x, y, ux, uy, nx, ny, len, cols }, the building to the left of the way from x, y along ux, uy. cols: from which height to which the face is
 * closed, for every quarter of a metre along it; what reaches the bottom of the mesh goes on below it.
 */
function faces({ pos: p, tri: t }) {
  // upright triangles as lines on the ground plan, every line only once
  let foot = Infinity; for (let i = 2; i < p.length; i += 3) if (p[i] < foot) foot = p[i];
  const ids = new Map(), X = [], Y = [], at = [], lines = new Map(), id = q => { const k = (Math.round(p[q] * 500) + 1e6) * 4e6 + Math.round(p[q + 1] * 500) + 1e6; let i = ids.get(k); if (i === undefined) { ids.set(k, i = X.length); X.push(p[q]); Y.push(p[q + 1]); at.push([]); } return i; };
  for (let i = 0; i < t.length; i += 3) {
    const a = t[i] * 3, b = t[i + 1] * 3, c = t[i + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; if (!(z * z < 4e-4 * (x * x + y * y))) continue;
    const d = [ux * ux + uy * uy, (vx - ux) ** 2 + (vy - uy) ** 2, vx * vx + vy * vy], far = Math.max(...d); let [q, r] = [[a, b], [b, c], [c, a]][d.indexOf(far)]; if (far < 1e-5) continue; if (x * (p[r + 1] - p[q + 1]) < y * (p[r] - p[q])) [q, r] = [r, q];
    const A = id(q), B = id(r); if (A === B) continue; const k = A * 4e6 + B; let s = lines.get(k); if (!s) { lines.set(k, s = { A, B, l: Math.sqrt(far), t: [] }); at[A].push(s); at[B].push(s); } s.t.push(i);
  }
  // from the longest line on, whatever goes on in the same plane belongs to the same face
  const out = []; for (const s of [...lines.values()].sort((a, b) => b.l - a.l || a.A - b.A || a.B - b.B)) if (!s.used) {
    const x0 = X[s.A], y0 = Y[s.A], R = [], m = [0, 0, 0, 0, 0, 0]; let c = (X[s.B] - x0) / s.l, e = (Y[s.B] - y0) / s.l, cx = 0, cy = 0; const off = v => Math.abs((X[v] - x0 - cx) * e - (Y[v] - y0 - cy) * c);
    const add = q => { q.used = true; R.push(q); for (const v of [q.A, q.B]) { const x = X[v] - x0, y = Y[v] - y0; [1, x, y, x * x, x * y, y * y].forEach((g, i) => { m[i] += g * q.l; }); } if (R.length > 60 && R.length % 25) return; cx = m[1] / m[0]; cy = m[2] / m[0]; const a = Math.atan2(2 * (m[4] / m[0] - cx * cy), m[3] / m[0] - cx * cx - m[5] / m[0] + cy * cy) / 2, w = c * Math.cos(a) + e * Math.sin(a) < 0 ? -1 : 1; c = w * Math.cos(a); e = w * Math.sin(a); };
    add(s); for (let i = 0; i < R.length; i++) for (const v of [R[i].A, R[i].B]) for (const q of at[v]) if (!q.used && ((X[q.B] - X[q.A]) * c + (Y[q.B] - Y[q.A]) * e) > q.l * (q.l < 0.12 ? 0.3 : 0.95) && off(q.A) < 0.04 && off(q.B) < 0.04) add(q);
    let lo = Infinity, hi = -Infinity; for (const q of R) for (const v of [q.A, q.B]) { const u = (X[v] - x0 - cx) * c + (Y[v] - y0 - cy) * e; if (u < lo) lo = u; if (u > hi) hi = u; } const len = hi - lo; if (len < 1.4) continue;
    const x = x0 + cx + c * lo, y = y0 + cy + e * lo, n = Math.max(1, Math.round(len * 4)), bits = Array.from({ length: n }, () => []);
    for (const q of R) for (const i of q.t) { const r = [0, 1, 2].map(j => { const o = t[i + j] * 3; return [(p[o] - x) * c + (p[o + 1] - y) * e, p[o + 2]]; }), a = Math.min(r[0][0], r[1][0], r[2][0]) / len * n - 0.5, b = Math.max(r[0][0], r[1][0], r[2][0]) / len * n - 0.5; for (let j = Math.max(0, Math.ceil(a)); j <= Math.min(n - 1, b); j++) { const g = across(r, (j + 0.5) / n * len, 0); if (g[1] > g[0]) bits[j].push(g); } }
    const cols = bits.map(l => { l.sort((a, b) => a[0] - b[0]); let best = [0, 0], g = null; for (const q of l) { if (g && q[0] < g[1] + 0.12) g[1] = Math.max(g[1], q[1]); else g = q.slice(); if (g[1] - g[0] > best[1] - best[0]) best = g; } return best[1] > best[0] && best[0] < foot + 0.1 ? [-1e3, best[1]] : best; }); if (cols.some(q => q[1] - q[0] > 2.4)) out.push({ x, y, ux: c, uy: e, nx: -e, ny: c, len, cols });
  }
  return out;
}

/** How high the top of a mesh lies at a place, NaN beside it. */
function above({ pos: p, tri: t }) {
  const by = new Map(), c = v => Math.floor(v / 4); for (let i = 0; i < t.length; i += 3) {
    const [a, b, d] = [t[i] * 3, t[i + 1] * 3, t[i + 2] * 3]; if ((p[b] - p[a]) * (p[d + 1] - p[a + 1]) - (p[b + 1] - p[a + 1]) * (p[d] - p[a]) < 1e-6) continue;
    for (let x = c(Math.min(p[a], p[b], p[d])); x <= c(Math.max(p[a], p[b], p[d])); x++) for (let y = c(Math.min(p[a + 1], p[b + 1], p[d + 1])); y <= c(Math.max(p[a + 1], p[b + 1], p[d + 1])); y++) { const k = x * 1e5 + y; if (by.has(k)) by.get(k).push(i); else by.set(k, [i]); }
  }
  return (x, y) => { let z = NaN; for (const i of by.get(c(x) * 1e5 + c(y)) || []) { const [a, b, d] = [t[i] * 3, t[i + 1] * 3, t[i + 2] * 3], ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], vx = p[d] - p[a], vy = p[d + 1] - p[a + 1], D = ux * vy - uy * vx, u = ((x - p[a]) * vy - (y - p[a + 1]) * vx) / D, v = (ux * (y - p[a + 1]) - uy * (x - p[a])) / D; if (u < 0 || v < 0 || u + v > 1) continue; const h = p[a + 2] + (p[b + 2] - p[a + 2]) * u + (p[d + 2] - p[a + 2]) * v; if (!(h <= z)) z = h; } return z; };
}

/**
 * Windows, a door and what is round them for the flat walls of a scanned building (cityMesh in surface.js), in the style of its kind: rows by floors for castles, tall pointed windows between
 * the buttresses of a gothic church, round ones for others, bell windows for towers; nothing for ruins and monuments. mesh: the scan, { pos, tri } in metres with z up; its flat walls are
 * found here. Or without a mesh walls: [{ a, b, top, foot }] in metres, the building to the left of a -> b, flat from `foot` to `top`. s: mm per metre, up: the same for heights, least:
 * the smallest sizes in mm (NOZZLE, else those of resin), level(x, y): how high the ground outside lies, in metres, in the frame of the scan. id: always gives the same building the same look;
 * year, style: as in the records of house().
 * -> { cut, add, windows, doors }: solids { pos, tri, deep, shells } in mm, in the frame of the scan times s (heights times up). First take `cut` away from the building, then put fuse(K, add)
 * to it; both can be null.
 */
export function openings(walls, opt = {}) {
  const none = { cut: null, add: null, windows: 0, doors: 0 }, { s, up = s, mesh, kind = '' } = opt || {}; if (!(s > 0 && up > 0) || !(mesh?.tri?.length || walls?.length) || /ruin|monument|bridge/.test(kind)) return none;
  try { return pierced(walls, { ...opt, kind, k: up }) || none; } catch { return none; }
}
function pierced(walls, { mesh, kind, s, k, least, level, id = '', year = 0, style = '', close = true }) {
  const m = limits(least), nozzle = m.rib > 0.25, near = close !== false && s >= 3 * m.rib, rnd = dice(id, 'scan'), rows = [], part = (l, f) => l.slice().sort((a, b) => a - b)[Math.floor((l.length - 1) * f)] ?? 0, middle = (l, f, g, share = 0.5) => { const q = l.slice().sort((a, b) => f(a) - f(b)); let left = q.reduce((v, w) => v + g(w), 0) * share; for (const w of q) if ((left -= g(w)) <= 0) return f(w); return 0; };
  const W = mesh?.tri?.length ? faces(mesh) : walls.flatMap(({ a, b, top, foot }) => { const len = Math.hypot(b[0] - a[0], b[1] - a[1]), [ux, uy] = unit(a, b); return len > 1.4 && top > 0 ? [{ x: a[0], y: a[1], ux, uy, nx: -uy, ny: ux, len, cols: Array.from({ length: Math.round(len * 4) }, () => [Number.isFinite(foot) ? foot : -1e3, top]) }] : []; });
  for (const w of W) {
    w.land = u => { const z = level ? +level(w.x + w.ux * u - w.nx * 0.8, w.y + w.uy * u - w.ny * 0.8) : 0; return Number.isFinite(z) ? z : 0; }; w.cols = w.cols.map(([a, b], i) => [Math.max(a, w.land((i + 0.5) / w.cols.length * w.len)), b]);
    const use = w.cols.filter(q => q[1] - q[0] > 2.2); w.high = part(use.map(q => q[1]), 0.35); w.base = part(use.map(q => q[0]), 0.5); w.wide = use.length / w.cols.length * w.len; w.done = []; w.size = w.wide * (w.high - w.base);
  }
  // all in metres: the least width and height of a window and of the wall beside and above it, how deep a window is, and how far it stays away from a corner
  const D = near ? Math.max(m.deep, Math.min(0.2 * s, nozzle ? 0.6 : 1.4)) : Math.max(m.deep, Math.min(0.12, 0.5 * Math.max(m.window, 1.2 * s))), vw = m.window / s, vh = m.window / k, pw = m.pier / s, ph = m.pier / k, edge = Math.max(0.55, D / s + pw / 2, pw), full = W.filter(w => w.wide > 1.4 && w.high - w.base > 2.6), trim = v => near && v * s > 2.4 * m.window ? Math.max(0.17, m.bar * 1.3 / s) : 0; if (!full.length) return null;
  const span = (w, a, b) => { const n = w.cols.length; let lo = -Infinity, hi = Infinity; for (let i = clamp(Math.floor(a / w.len * n), 0, n - 1); i <= clamp(Math.floor(b / w.len * n), 0, n - 1); i++) { lo = Math.max(lo, w.cols[i][0]); hi = Math.min(hi, w.cols[i][1]); } return [lo, hi]; };
  /** Whether the wall is so thin there that a window would go right through it. */
  const thin = (w, q) => (w.backs ||= W.flatMap(v => { if (w.ux * v.ux + w.uy * v.uy > -0.9) return []; const on = u => [(v.x + v.ux * u - w.x) * w.ux + (v.y + v.uy * u - w.y) * w.uy, (v.x + v.ux * u - w.x) * w.nx + (v.y + v.uy * u - w.y) * w.ny], [a, b] = [on(v.len), on(0)], t = Math.min(a[1], b[1]); return t > 0 && t < D * 1.8 / s + pw && b[0] > 0 && a[0] < w.len ? [[a[0], b[0], Math.max(...v.cols.map(c => c[1]))]] : []; })).some(([a, b, top]) => a < q.u1 && b > q.u0 && top > q.z0);
  /** The place an opening takes in the ground plan, and whether two of them come too near to each other: at a corner, or where the scan shows two faces one behind the other. */
  const plot = (w, q) => { const u = (q.u0 + q.u1) / 2, b = (q.deep || D) / s / 2; return { w, q, x: w.x + w.ux * u + w.nx * b, y: w.y + w.uy * u + w.ny * b, a: (q.u1 - q.u0) / 2 + (q.trim || 0), b }; };
  const meet = (p, q) => ![p, q].some(({ w }) => [[w.ux, w.uy], [w.nx, w.ny]].some(([x, y]) => Math.abs((p.x - q.x) * x + (p.y - q.y) * y) > [p, q].reduce((v, r) => v + r.a * Math.abs(r.w.ux * x + r.w.uy * y) + r.b * Math.abs(r.w.nx * x + r.w.ny * y), 0.49 * pw)));
  const put = (w, q) => {
    const t = q.trim || 0, a = q.u0 - t, b = q.u1 + t, side = Math.min(edge, w.len * 0.2 + pw), [lo, hi] = span(w, a, b); if (q.u1 - q.u0 < vw * 0.99 || q.z1 - q.z0 < vh * 0.99 || a < side || b > w.len - side || q.z1 + t + (q.room || 0) + Math.max(0.25, ph * 0.7) > hi || q.z0 - (q.type === 'door' ? 0 : 0.45) < lo) return false;
    if (w.done.some(r => a < r.u1 + r.trim + pw - 1e-4 && b > r.u0 - r.trim - pw + 1e-4 && q.z0 < r.z1 + r.trim + ph + 0.1 && q.z1 + t > r.z0 - ph - 0.1) || thin(w, q)) return false; const me = plot(w, q); if (rows.some(r => r.w !== w && r.q.z0 < q.z1 + ph && r.q.z1 > q.z0 - ph && Math.abs(r.x - me.x) + Math.abs(r.y - me.y) < 2 * (r.a + me.a + r.b + me.b + pw) && meet(r, me))) return false; w.done.push({ ...q, trim: t }); rows.push(me); return true;
  };
  const item = (u, v, z0, z1, more) => ({ u0: u - v / 2, u1: u + v / 2, z0, z1, n: clamp(2 * Math.round(v * s / 0.4), 6, 16), ...more }); let L, doors = 0;
  /** A gate at the ground in the first of these walls that has room for it. */
  const gate = (list, size) => { for (const w of list) { const u = w.len / 2, q = size(w), t = trim(q.v) * 1.4, [lo] = span(w, u - q.v / 2 - t, u + q.v / 2 + t), g = lo + 0.1; if (lo - Math.max(w.land(u - q.v / 2), w.land(u + q.v / 2)) < 0.3 && put(w, item(u, q.v, g, g + q.h, { type: 'door', big: true, floor: 0, deep: Math.min(D * 1.8, Math.max(D, 0.5 * s)), room: 0.4, ...q, trim: t }))) { doors++; return w; } } return null; };
  const axis = [], free = (w, u, far) => { const x = w.x + w.ux * u, y = w.y + w.uy * u; if (axis.some(a => a.w !== w && a.w.ux * w.ux + a.w.uy * w.uy > 0.98 && Math.hypot(a.x - x, a.y - y) < far && a.w.base < w.high && a.w.high > w.base)) return false; axis.push({ w, x, y }); return true; };

  if (/church|chapel|cathedral|abbey|monastery/.test(kind)) {
    // gothic when it says so, or when buttresses break its walls into bays: two walls in one line with a gap between them
    const text = String(style).toLowerCase(), bays = full.filter(w => full.some(v => { const g = (v.x - w.x) * w.ux + (v.y - w.y) * w.uy - w.len, d = (v.x - w.x) * w.nx + (v.y - w.y) * w.ny; return v !== w && w.ux * v.ux + w.uy * v.uy > 0.99 && g > 0.5 && g < 4 && Math.abs(d) < 1.6; })).length, y = num(year), gothic = /goth/.test(text) || (!/baro|roco|class|renais|roman|modern/.test(text) && (y ? y < 1560 || (y > 1840 && y < 1915) : bays > 2)), arch = gothic ? 'pointed' : 'round'; L = { name: gothic ? 'gothic' : 'baroque', ...LOOKS[gothic ? 'gothic' : 'baroque'] };
    // a tower stands far above the other walls: bell windows at its top, small ones below
    const eaves = middle(full, w => w.high, w => w.wide), tower = w => w.high > 1.45 * eaves && w.high - eaves > 8 && w.len < 18, list = full.filter(w => !tower(w)).sort((a, b) => b.high - a.high), groups = [];
    gate(full.filter(w => w.wide > 5.5 && w.high - w.base > 8.5).sort((a, b) => b.size - a.size), w => ({ v: Math.min(2.4, w.len * 0.34), h: clamp((Math.min(w.high, eaves) - w.base) * 0.36, 2.8, 4.6), arch, portal: near }));
    for (const w of full.filter(tower)) {
      const H = w.high - Math.max(w.base, eaves), hb = clamp(0.28 * H, 2.4, 6.5), top = w.high - clamp(0.07 * H, 0.9, 2.2), t = L.trim || gothic ? trim(1.2) : 0, gap = Math.max(pw + 2 * t, 0.7), pair = Math.min(clamp(0.3 * hb, 0.9, 1.9), (w.len - gap - 2 * t) / 2 - Math.max(edge, 0.12 * w.len)), two = pair > Math.max(vw, 1), v = two ? pair : Math.max(vw, Math.min(clamp(0.3 * hb, 0.9, 1.9), 0.3 * w.len)); for (const d of two ? [-1, 1] : [0]) put(w, item(w.len / 2 + d * (v + gap) / 2, v, top - hb, top, { arch, type: 'bell', bars: 'louvre', trim: t }));
      for (let z = top - hb - 3; z > w.base + 4; z -= 8) { const v = Math.max(vw, 0.85), h = Math.max(vh, 2.4); put(w, item(w.len / 2, v, z - h, z, { arch, type: 'lancet', bars: 'two', trim: L.trim ? trim(v) : 0 })); }
    }
    // walls of about the same height belong together: their windows begin and end at the same heights
    for (const w of list) { const g = groups.at(-1); if (g && w.high > g[0].high * 0.86) g.push(w); else groups.push([w]); }
    for (const g of groups) {
      const low = part(g.map(w => w.high), 0.25), H = low - middle(g, w => w.base, w => w.size), top = low - Math.max(0.8, 0.07 * H), sill = low - H + H * (H < 6 ? 0.34 : gothic ? 0.25 : 0.38);
      for (const w of g) for (let i = 0, n = Math.max(1, Math.round(w.len / (H < 8 ? 3.8 : 5.2))), bay = w.len / n; i < n; i++) {
        const u = (i + 0.5) * bay, v = Math.max(vw, Math.min(clamp(0.125 * H, 0.9, 2.3), 0.44 * bay, 0.6 * (top - sill))), t = L.trim ? trim(v) : 0, [lo, hi] = span(w, u - v / 2 - t, u + v / 2 + t), z1 = Math.min(top, hi - t - Math.max(0.6, 0.05 * H, ph)), door = w.done.find(q => q.type === 'door' && q.u0 - 1 < u + v / 2 && q.u1 + 1 > u - v / 2), z0 = Math.max(sill, lo + 1.2, door ? door.z1 + door.trim + 1 : -Infinity);
        if (z1 - z0 > Math.max(1.6 * v, 1.2, vh)) put(w, item(u, v, z0, z1, { arch, type: 'lancet', bars: 'tracery', trim: t, splay: gothic && near ? Math.max(0, Math.min(0.24, (v - vw) / 2, (z1 - z0) * 0.08)) : 0 }));
      }
    }
  } else if (/tower|gate|belfry|lighthouse/.test(kind)) {
    L = { name: 'tower', ...LOOKS.tower }; for (const w of full) {
      const H = w.high - w.base, n = Math.max(1, Math.round(H / 6.5)), f = H / n; for (let i = 0; i < n; i++) { const top = i === n - 1 && n > 1, v = Math.max(vw, top ? 1.2 : 0.8), h = Math.max(vh, Math.min(top ? 3.2 : 1.8, f * 0.5)), z = w.base + f * (i + 0.55), gap = Math.max(pw + 2 * trim(v), 0.8); for (const d of top && w.len > 2 * v + gap + 2 * Math.max(edge, 0.9) ? [-1, 1] : [0]) put(w, item(w.len / 2 + d * (v + gap) / 2, v, z - h / 2, z + h / 2, { arch: 'round', type: top ? 'bell' : 'window', bars: top ? 'louvre' : 'two', trim: trim(v), floor: i })); }
    }
  } else {
    // bastions and defence walls have a terrace or nothing behind their top, and no windows
    const roof = mesh?.tri?.length ? above(mesh) : () => NaN;
    const roofed = full.filter(w => { const l = [0.15, 0.3, 0.5, 0.7, 0.85].map(f => roof(w.x + w.ux * f * w.len + w.nx * 2.5, w.y + w.uy * f * w.len + w.ny * 2.5) - w.cols[Math.floor(f * w.cols.length)][1]).filter(v => v === v); return !l.length || part(l, 0.5) > 0.7; }), sizes = l => l.reduce((v, w) => v + w.size, 0), some = sizes(roofed) > 0.3 * sizes(full) ? roofed : full;
    // the same floors all the way round, towers go on above them; what is much lower has floors of its own
    const E = middle(some, w => w.high, w => w.size), main = some.filter(w => w.high > 0.85 * E), B = middle(main, w => w.base, w => w.size, 0.3), floors = (from, to) => { const H = to - from; let n = Math.max(1, Math.round(H / clamp(H / 5, 3.8, 5.8))); while (n > 1 && H / n < vh + ph * 1.2) n--; return { from, f: H / n, n }; }, all = floors(B, E), rich = all.n > 2; L = { name: 'castle', ...LOOKS.castle, bars: pick(['cross', 'T'], rnd), hood: rich ? pick(['flat', 'gable'], rnd) : '' };
    const share = (i, n) => n > 3 ? (i === 0 || i === n - 1 ? 0.3 : i < n ? 0.48 : 0.4) : n > 2 ? (i === 1 ? 0.48 : 0.36) : 0.44, step = rich ? 4 + rnd() * 0.7 : 3.2 + rnd() * 0.5, wide = 1.15 + rnd() * 0.25, v0 = Math.max(vw, wide), P = Math.max(0.9, pw + 2 * trim(wide));
    gate(main.filter(w => w.wide > 6).sort((a, b) => b.size - a.size), () => ({ v: Math.min(2.8, step - P), h: Math.min(4.3, all.f * 0.74), arch: 'round' }));
    for (const w of some.slice().sort((a, b) => b.len - a.len)) {
      const same = w.high > E - 0.35 * all.f, F = same ? all : floors(w.base, w.high), ax = (w.len < 2 * step ? [w.len / 2] : axes(w, v0, Math.max(step, v0 + P), Math.min(edge, (w.len - v0) / 2), P)).filter(u => free(w, u, 0.72 * step)), top = Math.max(...w.cols.map(q => q[1]));
      for (let i = 0; i < 40 && F.from + i * F.f < top; i++) { const h = Math.max(vh, Math.min(3.2, F.f * share(i, F.n))), z = F.from + F.f * (i + (i ? 0.5 : 0.56)), v = Math.max(vw, Math.min(h < v0 * 1.2 ? v0 * 0.86 : v0, w.len * 0.45)), hood = same && i === 1 && L.hood; for (const u of ax) put(w, item(u, v, z - h / 2, z + h / 2, { type: 'window', bars: h < 1.6 ? 'two' : L.bars, floor: same ? i : 0, trim: trim(v), room: hood ? 0.9 : 0 })); }
    }
  }

  // from metres to closed solids in mm
  const C = new Solid(0, 0), A = new Solid(0, 0), out = Math.min(Math.max(0.2, 0.1 * s), 0.9 * edge * s); let windows = 0;
  for (const { w, q } of rows) {
    const g = { ...w, x: w.x * s, y: w.y * s, len: w.len * s }, at = face(g), a = { ...q, u0: q.u0 * s, u1: q.u1 * s, z0: q.z0 * k, z1: q.z1 * k, trim: (q.trim || 0) * s, splay: (q.splay || 0) * s, deep: q.deep || D }, hole = rim(a), back = a.splay ? aside(hole, a.splay, true) : hole, ring = (l, n) => l.map(p => at(p[0], n, p[1])), n0 = C.shells.length;
    C.loft([ring(hole, out), ring(hole, 0), ring(back, -a.deep)], { flat: hole, role: 'cut' }); if (C.shells.length === n0) continue; for (let i = C.d.length - hole.length; i < C.d.length; i++) C.d[i] = 1; if (q.type !== 'door') windows++;
    if (near) dress(A, g, a, { m, s, k, deep: D, nozzle, under: nozzle ? 1 : 0.5, sink: nozzle ? 0.25 : 0.12, floor: Math.min(w.land(q.u0), w.land(q.u1)) * k - 0.3, ground: (_, u) => w.land(u / s) * k }, L);
  }
  const all = S => S.d.length ? { ...S.mesh(), deep: new Uint8Array(S.d), shells: S.shells.slice(1) } : null; return { cut: all(C), add: all(A), windows, doors };
}

/**
 * Puts the `cut` and the `add` of openings() into a building that is there as solids of the geometry library: its wall, and its roof where that has a colour of its own (else null).
 * All of them stand in their place already, and `add` went through fuse() before. A frame gets the colour of what it sits in, or a window high up in a spire would need a change of
 * colour for each of its layers. Crumbs are dropped, and so is a frame that nothing holds. To be called inside K.sync. -> [wall, roof or null]
 */
export function fitted(K, wall, roof, cut, add = null) {
  const U = K.Manifold, none = q => !q || q.isEmpty() || !(q.volume() > 0.02); if (none(roof)) roof = null; const parts = add && !add.isEmpty() ? add.decompose() : [], boxes = parts.map(p => p.boundingBox()), within = p => { const b = p.boundingBox(); return boxes.findIndex(q => [0, 1, 2].every(k => b.min[k] > q.min[k] - 1e-3 && b.max[k] < q.max[k] + 1e-3)); };
  const tidy = q => { const l = q.decompose(), k = l.filter(p => p.volume() > 0.02 && within(p) < 0); return k.length < l.length && k.length ? U.union(k) : q; }; let mine = [], rest = parts.length ? [add] : [];
  if (rest.length && roof) {
    // how much of every frame lies in the one and how much in the other, before anything is cut out
    const share = body => { const v = parts.map(() => 0); for (const p of add.intersect(body).decompose()) { const i = within(p); if (i >= 0) v[i] += p.volume(); } return v; }, r = share(roof);
    if (r.some(v => v > 0)) { const w = share(wall); mine = parts.filter((_, i) => r[i] > w[i]); rest = parts.filter((_, i) => r[i] <= w[i]); }
  }
  const put = (body, own, other) => { const away = [cut, ...other].filter(Boolean); if (away.length) body = body.subtract(away.length > 1 ? U.union(away) : away[0]); return tidy(own.length ? U.union([body, ...own]) : body); };
  wall = put(wall, rest, mine); roof = roof && put(roof, mine, rest); return [wall, none(roof) ? null : roof];
}

// ---- the whole building

/** The walls round some rings: where each begins, how long it is, along and into the house, and how it turns from the one before it. */
function sides(rs) {
  const W = []; let first = 0; for (const r of rs) { const n = r.length; r.forEach((p, i) => { const q = r[(i + 1) % n], len = Math.hypot(q[0] - p[0], q[1] - p[1]), ux = (q[0] - p[0]) / len, uy = (q[1] - p[1]) / len; W.push({ i: first + i, a: first + i, b: first + (i + 1) % n, p: first + (i + n - 1) % n, n: first + (i + 1) % n, x: p[0], y: p[1], len, ux, uy, nx: -uy, ny: ux, bow: p[2] || null }); }); first += n; }
  for (const w of W) { const p = W[w.p]; w.turn = p.ux * w.uy - p.uy * w.ux; w.bend = p.ux * w.ux + p.uy * w.uy; } return W;
}
/** Whether a building is round for certain, so that eight corners are enough: the map says so, or its roof does. */
export const isRound = (b, s) => !!b.round || b.roof?.shape === 'cone' || (/dome|onion/.test(b.roof?.shape) && widthOf(b.rings[0]) / s < (b.roof.shape === 'dome' ? 11 : 5));

function build(b, c, shape, how) {
  const bare = how === 'bare', near = how === 'near' || how === 'plain', m = limits(c.min), s = c.s, e = Math.max(0.02, num(c.e, 1) || 1), k = s * e, rnd = dice(b.id ?? '', b.rings?.[0]?.[0]?.map(v => v.toFixed(2))); const rim = (b.rings?.[0] || []).filter(p => Number.isFinite(p?.[0] + p?.[1])), min = num(b.min) >= 2 ? num(b.min) : 0, h = Math.max(num(b.h) || num(b.levels) * 3.1 || 6, min + 1); if (rim.length < 3) return null;
  let mean = 0; for (const p of rim) mean += num(c.ground?.(p[0], p[1])) / rim.length; const floor = Math.min(num(c.floor, mean - 1), mean - 0.05), up = v => c.up ? num(c.up(v), v * k) : v * k, top = mean + Math.max(up(h), 0.15 + up(min)), from = min ? mean + up(min) : floor, foot = min ? from : mean;
  // slender things get as thick as they have to be to print and to stay whole: a tenth of the height by which they rise above whatever they lean on
  const held = q => rim.some((p, i) => { const r = rim[(i + 1) % rim.length], l = Math.hypot(r[0] - p[0], r[1] - p[1]); return l > 0.01 && !c.open((p[0] + r[0]) / 2 + (r[1] - p[1]) / l * OUT, (p[1] + r[1]) / 2 - (r[0] - p[0]) / l * OUT, foot + (top - foot) * q); }), thin = widthOf(rim) < (top - foot) / 10, lean = thin && c.open ? [0.75, 0.5, 0.25].find(held) || 0 : 0;
  const need = Math.max(m.tip, (top - foot) * (1 - lean) / 10), glazed = !bare && c.windows !== false && !b.ruin && (WALLS[b.kind] || !PITCH[b.kind]) && widthOf(rim) > 2.2 * s; const curve = { s, round: isRound(b, s), holy: b.kind === 'church' || /gothic|baroque|chapel/.test(b.look) }; let rs = outlines(b.rings, glazed ? m.window + m.pier + 0.07 : 0, need, bare ? null : curve); if (!rs) return null;
  const r0 = rs[0], ox = r0[0][0], oy = r0[0][1], land = (x, y) => num(c.ground?.(x + ox, y + oy)); rs = rs.map(r => moved(r, -ox, -oy)); const w0 = widthOf(rs[0]); if (w0 < need) { const had = rs[0].some(p => p[2]); rs[0] = wider(rs[0], (need - w0) / 2); if (had) rs[0] = rounded(rs[0], { ...curve, round: true }); }
  // the walls as they carry windows and ornaments, W; and with every curve in small steps, V, for the roof and the floor. at: the number in V of every corner in W
  const W = sides(rs); for (const w of W) { w.k = w.bow ? steps(w.bow, 0.8 * m.rib) : 1; if (w.k < 2) w.bow = null; } const curved = W.filter(w => w.bow), rf = curved.length ? (at => rs.map(r => r.flatMap(p => { const w = W[at++]; return [[p[0], p[1]], ...(w.bow ? along(w.bow, w.k) : [])]; })))(0) : rs, V = curved.length ? sides(rf) : W, at = []; { let i = 0; for (const w of W) { at.push(i); for (let j = 0; j < w.k; j++) V[i++].of = w.i; } }
  const free = (w, u, z, d = OUT) => !!(c.open ? c.open(w.x + w.ux * u - w.nx * d + ox, w.y + w.uy * u - w.ny * d + oy, z) : true), shut = w => (w.shut ??= free(w, w.len / 2, foot + (top - foot) * 0.45) ? 0 : 1), all = top - foot, span = widthOf(rs[0]), nozzle = m.rib > 0.25, area = rs.reduce((a, r) => a + ringArea(r), 0), L = near ? styleOf(b, { s, k, all: h - min, area, dir: 0 }, shape, W.filter(w => shut(w) && w.len > 3 * s).length) : null;
  // pinnacles and other small things on churches and castles are of stone up to their tip
  const stone = b.fin || area < 6 * s * s && (/church|castle|tower/.test(b.kind) || /gothic|baroque|castle|chapel/.test(b.look)) && shape !== 'dome' && shape !== 'onion'; if (stone && L) Object.assign(L, { cover: '', eaves: Math.min(L.eaves, 0.1), verge: Math.min(L.verge, 0.06) });
  const given = num(b.roof?.h), tall = width => { const v = given > 0 ? Math.min(given, h) : rise({ ...b, min }, shape, width, h - min, rnd); return clamp(up(h) - up(h - v), 0.02, all - 0.05); }, on = { rs: rf, W: V, m, rnd, top, tall, s, e, b, shut, room: all, near }; let R = roofOn(shape, on); if (!R) return null;
  if (near) { R.plain = R; const way = Math.max(0.33 * s, 1.8 * m.bar); if (how === 'near' && s > 2.4 && !nozzle && L.cover === 'tile' && (R.grow || R.tiers))      // rows of tiles only where they are finer than what else is on the house; smaller they look like steps
    try { R = tiled(R, on, way, Math.max(m.out, 0.045 * s)); } catch (q) { c.tell?.(q, b); } }
  const S = new Solid(ox, oy), zs = W.map((_, i) => R.pts[at[i]][2]), low = Math.min(...V.map((_, i) => R.pts[i][2])) - R.low, st = WALLS[b.kind] || HOME, o = { W, V, at, m, s, k, rnd, from: foot, low, top, zs, H: R.H, all: h - min, span, free, n: rs[0].length, tank: roundish(rs[0]) && span / s < 45, ground: (w, u) => land(w.x + w.ux * u, w.y + w.uy * u), over: R.over, dull: null, deep: near ? Math.max(m.deep, Math.min(0.17 * s, nozzle ? 0.6 : 1.2)) : Math.max(m.deep, Math.min(0.12, 0.45 * Math.max(m.window, (st.wide || 1) * s))), room: null, rs, area, floor, nozzle, under: nozzle ? 1 : 0.5, sink: nozzle ? 0.25 : 0.12, rim: R.rim || 0, gables: [...new Set(R.ends.map(q => V[q.e.wall].of))], eaves: R.H ? low : low - 0.4 };
  // where the wall is thick enough for a window: what is left of it a little further inside. A wall with a neighbour all along it takes nothing away
  o.dull = w => (w.dull ??= [0.5, Math.min(0.5, 0.1 / w.len), Math.max(0.5, 1 - 0.1 / w.len)].every(q => !free(w, w.len * q, low - 0.05)));
  const f = glazed ? new Front(rs, rnd) : null; if (f && f.run(o.deep + m.pier / 2, w => o.dull(W[w]) ? 0 : 1)) { o.room = W.map(() => []); for (const l of f.loops) l.forEach((q, i) => { const g = l[(i + 1) % l.length], w = W[q.b.wall]; o.room[w.i].push([(q.x - w.x) * w.ux + (q.y - w.y) * w.uy, (g.x - w.x) * w.ux + (g.y - w.y) * w.uy]); }); }
  // the faces that are still whole: chimneys grow out of some
  const stacks = bare || near ? new Map() : chimneys(R, b, o), late = [];
  for (const q of R.hold || []) {
    const hole = stacks.get(q) || [], z = plane(q.ids.map(i => R.pts[i])), t = tile([q.ids.map(i => [R.pts[i][0], R.pts[i][1], i]), ...hole.map(g => { const ids = g.map(p => R.pts.push([p[0], p[1], z(p)]) - 1); late.push(ids); return ids.map((i, j) => [g[j][0], g[j][1], i]).reverse(); })]);
    R.faces.push(...t);
  }
  // the small steps between two rows of tiles stand upright
  for (const q of R.steep || []) R.faces.push(...tile([q.ids.map(i => [R.pts[i][0] * q.e.ux + R.pts[i][1] * q.e.uy, R.pts[i][2], i])]));
  for (const ids of late) { const z = top + Math.max(0.12, 0.7 * k), up = ids.map(i => R.pts.push([R.pts[i][0], R.pts[i][1], z]) - 1); ids.forEach((a, i) => { const j = (i + 1) % 4; R.faces.push(a, ids[j], up[j], a, up[j], up[i]); }); R.faces.push(up[0], up[1], up[2], up[0], up[2], up[3]); }
  if (!whole(R, V)) fail('an open roof'); const id = new Map(), use = i => { if (!id.has(i)) id.set(i, S.at(...R.pts[i])); return id.get(i); }; V.forEach((_, i) => use(i)); for (let i = 0; i < R.faces.length; i += 3) S.tri(use(R.faces[i]), use(R.faces[i + 1]), use(R.faces[i + 2]));
  const more = [];
  for (const q of R.ends) {
    const w = W[V[q.e.wall].of], P = q.ids.map(i => [(R.pts[i][0] - w.x) * w.ux + (R.pts[i][1] - w.y) * w.uy, R.pts[i][2], use(i)]), holes = ((o.room && attic(S, w, R, q.ids, o, st, L)) || []).map(a => { const g = frame(S, w, a), ring = [...g.low, ...g.high.slice().reverse()]; recess(S, w, g.ring || ring, a.deep || o.deep); if (near) more.push([w, a]); return ring.reverse(); });
    const t = tile([P, ...holes]); for (let i = 0; i < t.length; i += 3) S.tri(t[i], t[i + 1], t[i + 2]);
  }
  // walls, and what is under them: the floor, or for a raised part whatever carries it
  const foots = V.map(w => S.at(w.x, w.y, from)), rows = !o.room ? null : near ? apertures({ ...b, min }, c, o, L) : windows(b, c, o); for (const w of W) {
    const a = at[w.a], z = at[w.b], t0 = S.t.length; wall(S, w, [foots[a], foots[z], id.get(z), id.get(a)], [from, from, zs[w.b], zs[w.a]], rows ? rows[w.i] : [], o.deep); if (!w.bow) continue;
    // its upper and its lower edge have the points of the roof and of the floor
    const own = S.t.splice(t0), still = new Map(), seeds = new Map(); for (const l of [foots, V.map((_, i) => id.get(i))]) for (let j = 0; j <= w.k; j++) { const i = l[j < w.k ? a + j : z], t = w.bow.a + w.bow.da * j / w.k, d = w.bow.r * Math.cos(w.bow.da / 2) / Math.cos(t - w.bow.a - w.bow.da / 2); still.set(i, [w.bow.x + Math.cos(t) * d, w.bow.y + Math.sin(t) * d]); if (j && j < w.k) { const p = l[a + j - 1], q = l[z]; seeds.set(`${Math.min(p, q)} ${Math.max(p, q)} ${j}`, i); } }
    bend(S.p, S.d, own, [{ bow: w.bow, k: w.k, inner: o.deep * 2.5 + 0.6, outer: 0.3 }], { still, set: (p, q, _, j) => seeds.get(`${p} ${q} ${j}`) }); for (const v of own) S.t.push(v);
  }
  let count = 0, base = rf.map(r => r.map(() => count++)), pts = rf.flat(), ids = foots;
  // what hangs beside a wall, like a turret at the corner of a tower, is carried by a slope down to a spot in that wall (lean, see osm.js)
  const at0 = b.lean && [b.lean[0] - ox, b.lean[1] - oy], reach = min && at0 && rf.length === 1 && rf[0].every((p, i, r) => side(r[(i || r.length) - 1], p, r[(i + 1) % r.length]) > -1e-6) ? 1.02 * Math.max(...rf[0].map(p => Math.hypot(p[0] - at0[0], p[1] - at0[1]))) : 0;
  if (reach > 0 && from - reach > floor + 0.05) { const tip = S.at(...at0, from - reach); for (const w of V) S.tri(foots[w.b], foots[w.a], tip); base = []; } else if (min) {
    // a wall that stands on the roof of something wider goes straight down into it; where it hangs free, a slope leads to a narrower core, and the windows below it stay open
    const hang = V.map(w => free(w, w.len / 2, from - Math.max(0.06, 0.2 * min * k))), wide = new Front(rf, rnd), fall = curved.length ? 1.2 : 1.1, most = hang.some(Boolean) && wide.run() ? Math.min(wide.top * 0.6, (from - floor - 0.05) / fall) : 0;
    for (const T of [1, 0.85, 0.7, 0.55, 0.4].map(q => q * most)) try {
      const u = new Front(rf, rnd); if (T < 0.03 || !u.run(T, w => hang[w] ? 1 : 0)) break;
      const P = u.pts.map(p => [p[0], p[1], from - p[2] * fall]), [fs, ls] = weld(P, u.faces, u.loops.map(l => l.map(q => q.s))), tris = fs.flatMap(q => tile([q.ids.map(i => q.gable ? [P[i][0] * q.e.ux + P[i][1] * q.e.uy, -P[i][2], i] : [P[i][0], P[i][1], i])])); if (!sound(ls, P)) continue; areas(ls, P);
      const n = new Map(foots.map((q, i) => [i, q])), g = i => { if (!n.has(i)) n.set(i, S.at(...P[i])); return n.get(i); }; for (let i = 0; i < tris.length; i += 3) S.tri(g(tris[i + 2]), g(tris[i + 1]), g(tris[i])); base = ls; pts = P; ids = P.map((_, i) => n.get(i)); break;
    } catch { /* a smaller slope, or straight down */ }
    const deep = new Map(), d = q => { if (!deep.has(q)) deep.set(q, S.at(pts[q][0], pts[q][1], floor)); return deep.get(q); }; for (const l of base) l.forEach((a, i) => { const z = l[(i + 1) % l.length]; S.tri(d(a), d(z), ids[z]); S.tri(d(a), ids[z], ids[a]); }); ids = pts.map((_, i) => deep.get(i));
  }
  for (const q of areas(base, pts)) { const t = tile(q); for (let i = 0; i < t.length; i += 3) S.tri(ids[t[i + 2]], ids[t[i + 1]], ids[t[i]]); }
  if (near) { adorn(S, { ...b, min }, c, o, L, rows || W.map(() => []), R); for (const [w, q] of more) dress(S, w, q, o, L); for (const q of S.lost) c.tell?.(q, b, true); if (curved.length) S.bow(curved.map(w => ({ bow: w.bow, k: w.k, inner: o.deep + o.sink + 1.2 * s + 0.4, outer: 3.2 }))); }
  if (curved.length) S.tidy();
  if (stone) o.stone = true; const r = { ...S.mesh(), deep: new Uint8Array(S.d), windows: S.windows, roof: shape, eaves: Math.max(from + 0.05, o.eaves), shells: S.shells }; if (o.stone) for (let i = 2; i < S.p.length; i += 3) r.eaves = Math.max(r.eaves, S.p[i]);
  if (!c.K || c.split === 'flat' && shape !== 'flat') return r; const skin = Math.max(0.4, 2 * m.line); if (c.split === 'quick' || c.split === 'flat') return { ...r, split: sorted(c.K, r, S, o, R.plain || R, skin) }; if (c.split) r.split = parted(c.K, r, S, o, R.plain || R, c.split > 0.05 && c.split !== true ? c.split : skin); return fuse(c.K, r);
}

/**
 * One building as closed solids { pos, tri, windows, roof, deep, eaves, shells }, z in mm. `deep` is 1 for every point at the bottom of a window, `eaves` the height where the
 * wall ends and the roof begins (the very top where all is wall: battlements). What cannot be built the way it is asked for gets a simpler roof; null only when there is no outline.
 * Close up, `pos` and `tri` hold many closed solids that reach into each other, `shells` says where each begins: { p: point, t: place in tri, role: body | wall | roof }.
 * A slicer joins them; so do boolean operations. More than a caller has to give: `c.up`, metres above the ground -> mm, where high buildings are squeezed (else all is
 * s * e times as high); `c.close` false: never close up; `c.K` (kernel.js): the pieces are joined into one solid, which is slow, so only for single buildings; `c.split` with it:
 * also `split`, the same house as two solids { wall, roof } with the gables in the wall; `c.split` 'quick': the same in a few ms, nothing is joined and both are lists of meshes
 * { pos, tri, deep, trim } (trim: all that stands out, apart from the body), 'flat': the same, but only under a flat roof; `c.tell(error, b, soft)` hears about every roof (soft: ornament) that did not work.
 */
export function house(b, c) {
  let shape = 'flat'; try { shape = roofOf(b, c); } catch { /* odd input: flat */ }
  const near = c?.close !== false && !b?.fin && c?.s >= 3 * limits(c?.min).rib;      // half a millimetre per metre in resin, one or two with a nozzle
  for (const [q, how] of [[shape, 'near'], [shape, 'plain'], [shape, ''], ['hipped', ''], ['flat', ''], ['flat', 'bare']]) { if (((how === 'near' || how === 'plain') && !near) || (q === 'hipped' && (shape === 'flat' || shape === 'skillion'))) continue; try { const r = build(b, c, q, how); if (r) return r; c.tell?.(new Error(`no ${q} roof`), b); } catch (e) { c?.tell?.(e, b); } }
  return null;
}

/** A tree as one solid that stands in the ground, see trees.js. t = { x, y, h, r, needle }, metres. */
export function tree(t, c) {
  const k = c.s * Math.max(0.02, num(c.e, 1) || 1), r = Math.max(0.16, num(t.r, 3) * c.s), h = clamp(num(t.h, 8) * k, r * 1.7, r * 8), g = num(c.ground?.(t.x, t.y)), floor = Math.min(num(c.floor, g - 0.3), g - 0.05), S = new Solid(t.x, t.y);
  const ids = treeRows({ r, h, stem: clamp(0.24 * r, 0.13, 0.35), needle: t.needle, rnd: dice(t.x.toFixed(2), t.y.toFixed(2)), fine: c.close === false || c.s < 0.5 ? 0.4 : 0.3 }).map((row, i) => row.map(p => S.at(p[0], p[1], i ? g + p[2] : floor))), n = ids[0].length, l = ids.at(-1);
  for (let i = 1; i < n - 1; i++) { S.tri(ids[0][0], ids[0][i + 1], ids[0][i]); S.tri(l[0], l[i], l[i + 1]); } for (let i = 1; i < ids.length; i++) for (let j = 0; j < n; j++) { const v = (j + 1) % n, p = ids[i - 1], q = ids[i]; S.tri(p[j], p[v], q[v]); S.tri(p[j], q[v], q[j]); } return S.mesh();
}
