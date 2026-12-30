// Has a finished map painted: gathers what a painter sees of it, lets painting.js choose the strokes, and packs everything so that it can move from the worker to the page.
import { painting } from './painting.js';
import { townOf } from './facades.js';
import { wallMap, wallList } from './walls.js';
import { effort } from './effort.js';
import { stencil } from './stencil.js';
import { clouds } from './strokes.js';
import { joined } from './whole.js';
import { heightAt, stacked, within } from './terrain.js';
import { fill } from './raster.js';
import { DETAIL, ROLE_IDS, colorsOf, onOne } from './design.js';

/** Numbers with half the bytes, which every graphics card can blend. */
const F = new Float32Array(1), I = new Uint32Array(F.buffer), half = v => { F[0] = v; const x = I[0], e = (x >> 23 & 255) - 112; return (x >> 16 & 32768) | (e <= 0 ? 0 : e > 30 ? 31743 : e << 10 | x >> 13 & 1023); };
/** The middle lines of what is raised in the colour of the route, only inside the map. */
function linesOf(lay, reg, [dx, dy] = [0, 0]) {
  const out = []; for (const l of reg?.routeLines || lay.route || []) { let Q = []; const put = () => { if (Q.length > 1) out.push(Q); Q = []; }; for (let i = 0; i < l.length; i++) { const p = l[i], q = l[i - 1], n = q ? Math.max(1, Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1]) / 0.8)) : 1; for (let k = q ? 1 : n; k <= n; k++) { const x = q ? q[0] + (p[0] - q[0]) * k / n : p[0], y = q ? q[1] + (p[1] - q[1]) * k / n : p[1]; if (within(lay.inner, x, y)) Q.push([x + dx, y + dy]); else put(); } } put(); } return out;
}
/** The middle of a raised line `w` mm wide that is known only by its outline, like the border of a country. What runs along both of its sides comes back once. */
function middleOf(rings, w, [dx, dy] = [0, 0]) {
  const out = [], s = Math.max(0.3, w * 0.7), been = new Map(), key = (x, y) => `${Math.floor(x / s)} ${Math.floor(y / s)}`; let t = 0;
  for (const r of rings) {
    const P = []; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(l / 0.5)); for (let k = 0; k < n; k++) P.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); } if (P.length < 8) continue;
    let Q = []; const put = () => { if (Q.length > 3) out.push(Q); Q = []; }; for (let i = 0; i <= P.length; i++, t++) { const p = P[i % P.length], a = P[(i - 2 + P.length) % P.length], b = P[(i + 2) % P.length], u = b[0] - a[0], v = b[1] - a[1], l = Math.hypot(u, v) || 1, x = p[0] - v / l * w / 2, y = p[1] + u / l * w / 2, k = key(x, y), was = been.get(k); if (was !== undefined && t - was > 12 && i < P.length) { put(); continue; } been.set(k, t); Q.push([x + dx, y + dy]); } put();
  } return out;
}
/** A map of nothing but a line has no land. The painter sees a ridge that follows the line, so that the strokes run with it and the colours spread from it. */
function ridgeAlong(box, lines) {
  const w = box[2] - box[0], h = box[3] - box[1], big = Math.max(w, h), g = Math.max(0.7, big / 330), nx = Math.ceil(w / g) + 3, ny = Math.ceil(h / g) + 3, x0 = box[0] - g, y0 = box[1] - g, Z = new Float32Array(nx * ny), n = clouds(31), S = [];
  for (const l of lines) for (let i = 0, a = l[0]; i < l.length; i++) { const b = l[i]; if (i < l.length - 1 && Math.hypot(b[0] - a[0], b[1] - a[1]) < big / 110) continue; S.push(a[0], a[1], b[0] - a[0], b[1] - a[1]); a = b; } if (!S.length) S.push((box[0] + box[2]) / 2, (box[1] + box[3]) / 2, 0, 0);
  for (let j = 0, o = 0; j < ny; j++) for (let i = 0; i < nx; i++, o++) { const x = x0 + i * g, y = y0 + j * g; let d = 1e9; for (let k = 0; k < S.length; k += 4) { const dx = S[k + 2], dy = S[k + 3], u = x - S[k], v = y - S[k + 1], t = Math.max(0, Math.min(1, (u * dx + v * dy) / (dx * dx + dy * dy || 1))), p = u - dx * t, q = v - dy * t, e = p * p + q * q; if (e < d) d = e; } Z[o] = big * 0.13 * Math.exp(-Math.sqrt(d) * (0.8 + 0.4 * n(x, y, big * 0.12)) / (big * 0.16)); }
  return { nx, ny, g, x0, y0, Z, raw: null, line: true };
}
/** The parts of a map as far as somebody paints: a little over its edge, where the frame begins, and not on the plate around a country, which stays as it was printed. */
function painted(m, tiles) {
  const { W, H, px, x0, y0, data } = m, on = new Uint8Array(W * H), out = new Uint8Array(W * H), plate = ROLE_IDS.indexOf('frame') + 1;
  for (const { b, at: [dx, dy] } of tiles) { const R = b.lay.inner, n = R.length, cx = R.reduce((s, p) => s + p[0], 0) / n, cy = R.reduce((s, p) => s + p[1], 0) / n; let r = 1e9; for (let i = 0; i < n; i++) { const p = R[i], q = R[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > 1e-6) r = Math.min(r, Math.abs((q[0] - p[0]) * (cy - p[1]) - (q[1] - p[1]) * (cx - p[0])) / l); } const k = 1 + 0.6 / r; fill(on, W, H, [R.map(([x, y]) => [(cx + (x - cx) * k + dx - x0) / px, (cy + (y - cy) * k + dy - y0) / px])]); }
  for (let i = 0; i < out.length; i++) if (on[i] && data[i] !== plate) out[i] = data[i]; return { ...m, data: out };
}
/** Of a resin map everything has one colour: what is a roof and what is a wall is told by how steep it is. */
function byShape(m) {
  if (m.kind === 'trees') return [{ role: 'green', pos: m.pos, tri: m.tri }]; if (m.kind !== 'houses') return []; const { pos: P, tri: T } = m, up = [], flat = [], side = [];
  for (let i = 0; i < T.length; i += 3) { const [a, b, c] = [T[i] * 3, T[i + 1] * 3, T[i + 2] * 3], ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1; (z / l > 0.985 ? flat : z / l > 0.3 ? up : side).push(T[i], T[i + 1], T[i + 2]); }
  return [['wall', side], ['roof', up], ['flat', flat]].filter(q => q[1].length).map(([role, t]) => ({ role, pos: P, tri: Uint32Array.from(t) }));
}

export class Atelier {
  constructor() { this.of = []; this.last = null; }
  /** What a painter sees of this map. It is looked at again only when it has changed. r: what a Builder gives. */
  see(r, few) {
    const parts = b => [b.land, b.names?.meshes, b.city, b.resin], of = [few, ...(r.tiles ? r.tiles.flatMap(t => parts(t.b)) : []), ...parts(r)]; if (this.last && of.length === this.of.length && of.every((v, i) => v === this.of[i])) return this.last;
    const b = joined(r), { land, lay, names, city, resin } = b, { G, H, Z, lv, step } = land.gr, m = land.paint, box = [m.x0, m.y0, m.x0 + m.W * m.px, m.y0 + m.H * m.px], heights = H ? stacked(G, H, lv.low, step) : Z, flat = l => l.flatMap(q => Array.isArray(q) ? q : [q]);
    const houses = resin ? resin.body.flatMap(byShape) : (city?.meshes || []).map(q => ({ role: q.role, pos: q.pos, tri: q.tri })), town = houses.length ? townOf(houses, { groundAt: (x, y) => heightAt(G, heights, x, y), box, px: Math.max(few ? 0.16 : 0.1, (box[2] - box[0]) / (few ? 1400 : 2400)) }) : null;
    const route = r.tiles ? r.tiles.flatMap(t => linesOf(t.b.lay, t.b.land.reg, t.at)) : linesOf(lay, land.reg);
    const tiles = r.tiles || [{ b: r, at: [0, 0] }], edge = { wide: lay.D.line * 0.8, lines: [] }; for (const t of tiles) { const { reg } = t.b.land; if (reg?.border?.length) { edge.wide = reg.borderWidth || edge.wide; edge.lines.push(...middleOf(reg.border, edge.wide, t.at)); } }
    this.of = of; this.last = { grid: land.gr.flat ? ridgeAlong(box, route.length ? route : edge.lines) : { nx: G.nx, ny: G.ny, g: G.g, x0: G.x0, y0: G.y0, Z: heights, raw: H || null }, map: painted(m, tiles), edge, box, town, walls: town && wallMap(town, box, few), names: flat(names?.meshes || []).map(q => ({ pos: q.pos, tri: q.tri })), route }; return this.last;
  }
  /**
   * The painting of a design. Gives { kind, level, box, ground: heights and ridges for the brush, heads, pts, layers: see Sheet, inks, walls: { map, list }, hand: see effort(), stencil: see stencil.js }.
   * few: a small picture is enough, brief: only what it takes, { hand, paints }, own: somebody paints on it with an own brush.
   */
  paint(d, r, { few = false, brief = false, own = d.paint.own.length > 0 } = {}) {
    const S = this.see(r, few), { kind, level, swap } = d.paint, D = DETAIL[d.detail], line = D.resin ? DETAIL[d.resin.nozzle].line : D.line, { L, sheet, inks, looks, paints } = painting({ ...S, kind, level, swaps: swap, parts: ROLE_IDS, wide: line * d.routeWidth, own: onOne(d) || !kind ? null : colorsOf(d) }), n = L.nx * L.ny, data = new Uint16Array(n * 4);
    if (brief) return { hand: effort(sheet.layers), paints }; for (let i = 0; i < n; i++) { data[i * 4] = half(L.z[i]); data[i * 4 + 1] = half(L.fine[i]); data[i * 4 + 2] = half(L.ridge[i]); data[i * 4 + 3] = half(L.lean[i]); }
    if (own && S.sten?.wide !== line * d.routeWidth) { S.sten = stencil(S, line * d.routeWidth); S.sten.wide = line * d.routeWidth; }
    return { kind, level, base: d.paint.base, box: S.box, stencil: own ? S.sten : null, stair: D.layer, ground: { nx: L.nx, ny: L.ny, g: L.g, x0: L.x0, y0: L.y0, data }, parts: { W: S.map.W, H: S.map.H, px: S.map.px, x0: S.map.x0, y0: S.map.y0, data: S.map.data }, heads: Float32Array.from(sheet.heads), pts: Float32Array.from(sheet.pts), layers: sheet.layers, inks, walls: looks && S.walls ? { map: S.walls, list: wallList(S.town, S.walls, looks, own) } : null, hand: effort(sheet.layers), paints };
  }
}
/** What can move to the page without a copy: all that was made for this painting alone. */
export const loose = p => [p.ground.data.buffer, p.heads.buffer, p.pts.buffer, ...(p.walls ? [p.walls.list.buffer] : []), ...p.layers.flatMap(l => [...(l.want ? [l.want.buffer] : []), ...(l.fill ? [l.fill.pos.buffer, l.fill.tint.buffer, l.fill.way.buffer] : [])])];
