// Towns for a nozzle. Every house, or every row of houses, becomes one clean body: straight walls up to a level line of eaves and a roof of flat planes on it.
// What is too small to be printed is left out or grows, narrow gaps are closed, and houses side by side that are about as high as each other share one ridge.
import { heightAt, within } from './terrain.js';
import { fill } from './raster.js';
import { ringArea } from './geo.js';
import { plain, untooth } from './teeth.js';
import { Front, tile, weld } from './houses.js';
import { boxed, crowned, square, steep } from './crown.js';
export { boxed };

/** Height of a building in mm. e: how much small houses are raised; tall buildings get less of that, towers are held back, and nothing gets so slender that it would snap off. free: a part that leans on the rest of its house. */
export const rise = (h, area, { s, e, soft }, free = false) => { const v = h * s * (e > 1 && h > 12 ? 1 + (e - 1) * (12 / h) ** 1.2 : e), t = v <= soft ? v : soft + (v - soft) * 0.5; return free ? t : Math.min(t, 2.6 + 9 * Math.sqrt(area)); };

const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const boxOf = r => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of r) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; } return [x0, y0, x1, y1]; };
const inside = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };

const oblong = ({ x, y, ux, uy }, l, w) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + (ux * l * a - uy * w * b) / 2, y + (uy * l * a + ux * w * b) / 2]);

/** How deep the wings of a building are: its width, if it were one long house with as much wall. */
const depth = b => { let p = 0; for (const r of b.rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) p += far(r[i], r[j]) / 2; return (p - Math.sqrt(Math.max(0, p * p - 4 * b.area))) / 2; };
const HOLY = /kostol|kostel|church|kirche|chapel|kapel|kapl|dom\b|d\u00f3m|chiesa|cerkev|crkva|\u00e9glise|templom|katedr|cathedr|bazilik|basilic|iglesia|ko\u015bci|biseric|\u0446\u0435\u0440\u043a|\u0441\u043e\u0431\u043e\u0440|\u0445\u0440\u0430\u043c|\u03bd\u03b1\u03cc\u03c2|minster|abbey|m\u00fcnster|(^|\s)(sv\.?|st\.?|sveti|sveta|svat|sv\u00e4t|saint|sankt|santa|santo|san|sant|sfânt|\u015bw)(\s|\S*\s)|panny|notre|zvonic/i;
/**
 * What the map tiles say about single buildings, and what can be seen from their shape: churches get a tall nave and, when nobody has drawn it, a tower in the west; castles get walls of some height; houses among blocks of flats
 * and in countries with flat roofs lose theirs. list: the outlines, some are added; points: places from the tiles; west: which way that is on the piece.
 */
export function kinds(list, points, { s, slim, west, flat }) {
  const m = 1 / s, at = (b, x, y) => inside(b.rings[0], x, y) && !b.rings.slice(1).some(r => inside(r, x, y)), boxes = list.map(b => boxOf(b.rings[0])), add = [];
  for (const p of points) {
    const c = p.p?.class, holy = c === 'place_of_worship' && !/muslim|jewish|hindu|buddhist|sikh|shinto/.test(p.p.subclass || ''); const hall = c === 'castle' || c === 'town_hall' && p.p.subclass === 'townhall'; if (!holy && !hall) continue; const [x, y] = p.at; let best = null, d = 14 * s;
    list.forEach((b, i) => { const q = boxes[i]; if (b.area < 40 * s * s || x < q[0] - d || x > q[2] + d || y < q[1] - d || y > q[3] + d) return; if (at(b, x, y)) { if (!best || d > 0 || b.area < best.area) { best = b; d = 0; } } else if (d > 0) { let g = Infinity; const r = b.rings[0]; for (let k = 0, j = r.length - 1; k < r.length; j = k++) { const ux = r[k][0] - r[j][0], uy = r[k][1] - r[j][1], t = clamp(((x - r[j][0]) * ux + (y - r[j][1]) * uy) / (ux * ux + uy * uy || 1), 0, 1); g = Math.min(g, Math.hypot(x - r[j][0] - ux * t, y - r[j][1] - uy * t)); } if (g < d) { d = g; best = b; } } }); if (!best || best.kind) continue;
    const q = boxed(best.rings[0]), real = best.area * m * m; if (!q || real > 9000) continue; if (hall) {
      best.kind = 'castle'; if (best.h < 5.1) best.h = 11; if (c !== 'town_hall' || best.h < 20 || best.h > 60 || real > 2500) continue;
      // in an old town, where houses stand close together, a height far above them is that of the tower
      const reach = 100 * s, l = list.filter((o, i) => o !== best && boxes[i][2] > x - reach && boxes[i][0] < x + reach && boxes[i][3] > y - reach && boxes[i][1] < y + reach), beside = l.map(o => o.h).sort((a, b) => a - b)[l.length >> 1] || 0; if (l.length < 8 || beside > 25 || l.reduce((v, o) => v + o.area, 0) < 0.28 * 4 * reach * reach || !steep(best.h, beside, real) || l.some(o => o.h > 0.8 * best.h && at(best, o.rings[0][0][0], o.rings[0][0][1]))) continue;
      const t = crowned(best.rings[0], s, { H: best.h, open: (u, v) => !l.some(o => at(o, u, v)) }); if (!t) continue; const w = Math.max(slim, t.w); add.push({ rings: [square(t.x, t.y, w, t.t)], h: best.h, area: w * w, kind: 'spire' }); best.h = clamp(1.15 * beside, 7, 0.6 * best.h); continue;
    }
    // a prayer room in an ordinary house is no church: the place is the building itself when it lies in its middle
    let mx = 0, my = 0; const r = best.rings[0], A = ringArea(r); r.forEach((a, i) => { const b = r[(i + 1) % r.length], k = a[0] * b[1] - b[0] * a[1]; mx += (a[0] + b[0]) * k / 6 / A; my += (a[1] + b[1]) * k / 6 / A; }); if (!HOLY.test(p.p.name || '') && (d > 0 || Math.hypot(x - mx, y - my) > Math.max(1.5 * s, 0.17 * q.w))) continue;
    const wide = Math.min(q.w, best.area / q.l * 1.15) * m, nave = clamp(1.2 * wide + 3, 7, 34), tall = best.h > 5.1 ? best.h : 0; best.kind = 'church'; { const u = untooth(r, 2.8 * s, 4.6 * s); if (u.teeth.length > 1 && ringArea(u.ring) > 0.6 * best.area) best.rings = [u.ring, ...best.rings.slice(1)]; } best.h = tall ? Math.min(tall, Math.max(nave, tall > 2 * nave ? 0 : tall)) : nave; best.roof = Math.min(best.h * 0.5, wide * 0.6);
    // a tower that is drawn on its own stands in or beside it
    const near = list.some((o, i) => o !== best && o.h > best.h * 1.12 && o.area < 260 * s * s && boxes[i][2] > x - q.l && boxes[i][0] < x + q.l && boxes[i][3] > y - q.l && boxes[i][1] < y + q.l && (at(best, (boxes[i][0] + boxes[i][2]) / 2, (boxes[i][1] + boxes[i][3]) / 2) || o.rings[0].some(a => at(best, a[0], a[1])))); if (near || real < 110 || real > 1700) continue;
    const side = Math.max(slim, clamp(0.42 * wide, 4.4, 8.5) * s), cut = g => { const X = q.x + q.ux * g, Y = q.y + q.uy * g, l = []; for (let k = 0, j = r.length - 1; k < r.length; j = k++) { const a = (r[j][0] - X) * q.ux + (r[j][1] - Y) * q.uy, b = (r[k][0] - X) * q.ux + (r[k][1] - Y) * q.uy; if (a > 0 !== b > 0) { const t = a / (a - b); l.push((r[j][0] + (r[k][0] - r[j][0]) * t - X) * -q.uy + (r[j][1] + (r[k][1] - r[j][1]) * t - Y) * q.ux); } } l.sort((a, b) => a - b); let u = null; for (let k = 0; k + 1 < l.length; k += 2) if (!u || l[k + 1] - l[k] > u[1] - u[0]) u = [l[k], l[k + 1]]; return u; };
    let end = null; for (const e of [1, -1]) { const g = e * (q.l / 2 - side * 0.52), u = cut(g); if (!u || u[1] - u[0] < side * 0.75) continue; const w = u[1] - u[0], v = e * (q.ux * west[0] + q.uy * west[1]) + (w > 0.8 * side && w < 1.7 * side && w < 0.75 * q.w ? 0.9 : 0); if (!end || v > end.v) end = { v, x: q.x + q.ux * g - q.uy * (u[0] + u[1]) / 2, y: q.y + q.uy * g + q.ux * (u[0] + u[1]) / 2 }; } if (!end) continue;
    const top = tall > 1.5 * best.h ? tall : best.h * 2.05, ring = oblong({ x: end.x, y: end.y, ux: q.ux, uy: q.uy }, side, side); add.push({ rings: [ring], h: Math.min(top, 60), area: side * side, kind: 'spire' });
  }
  // blocks of flats around: whatever stands between them has a flat roof, too, unless it is a small house
  const cell = 130 * s, map = new Map(), key = (x, y) => Math.floor(x / cell) + ',' + Math.floor(y / cell); list.forEach((b, i) => { const k = key((boxes[i][0] + boxes[i][2]) / 2, (boxes[i][1] + boxes[i][3]) / 2), v = map.get(k) || [0, 0]; if (b.h >= 22 && b.area > 170 * s * s) v[0] += b.area * Math.min(3, b.h / 22); v[1] += b.area; map.set(k, v); });
  list.forEach((b, i) => { if (b.kind || b.flat) return; const real = b.area * m * m, x = Math.floor((boxes[i][0] + boxes[i][2]) / 2 / cell), y = Math.floor((boxes[i][1] + boxes[i][3]) / 2 / cell); let a = 0, all = 0; for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) { const v = map.get(x + k + ',' + (y + j)); if (v) { a += v[0]; all += v[1]; } }
    const deep = depth(b) * m; if (b.h > 26 || deep > 24 || real > 1100 && b.h < 9.5 || real > 240 && a > 0.45 * all || flat && (flat === 2 || real > 320 || b.h > 10.5)) b.flat = true; });
  return add.length ? list.concat(add) : list;
}

/** Always the same small numbers. */
const shaker = () => { let h = 7; return () => (h = h * 16807 % 2147483647) / 2147483647; };

/**
 * A roof on clean rings (the outer one counter-clockwise, yards clockwise) that lies on the level z: a closed shell, added to out = {pos, tri}. still: the walls that stay upright, gables and those that
 * lean on a higher neighbour. tan: how steep it is, most: how high it may get; a deep house gets a flatter roof, a very deep one a level top. Gives its height, 0 when it cannot be drawn.
 */
function roof(out, rs, z, { tan, most, still }) {
  const speed = w => still.has(w) ? 0 : 1, start = () => new Front(rs, shaker()); let f = start(); if (!f.run(Infinity, speed)) return 0;
  let T = f.top, loops = []; if (T * tan > most) { if (most / T > 0.42 * tan) tan = most / T; else { tan *= 0.55; T = most / tan; f = start(); if (!f.run(T, speed)) return 0; loops = f.loops.map(l => l.map(q => q.s)); } }
  const P = f.pts, [faces, ls] = weld(P, f.faces, loops), tris = []; for (const q of faces) { const e = q.e; tris.push(...tile([q.ids.map(i => q.gable ? [P[i][0] * e.ux + P[i][1] * e.uy, P[i][2], i] : [P[i][0], P[i][1], i])])); }
  if (ls.length) for (const q of nest(ls.map(l => l.map(i => [P[i][0], P[i][1], i])))) tris.push(...tile(q));
  let at = 0; const ground = tile(rs.map(r => r.map(p => [p[0], p[1], at++]))); for (let i = 0; i < ground.length; i += 3) tris.push(ground[i], ground[i + 2], ground[i + 1]);
  const n = P.length, seen = new Set(); for (let i = 0; i < tris.length; i += 3) for (let k = 0; k < 3; k++) { const a = tris[i + k], b = tris[i + (k + 1) % 3]; if (a === b || seen.has(a * n + b)) return 0; seen.add(a * n + b); } for (const k of seen) if (!seen.has(k % n * n + Math.floor(k / n))) return 0;
  const id = new Map(), o = out.pos.length / 3; for (const i of tris) { if (!id.has(i)) { id.set(i, o + id.size); out.pos.push(P[i][0], P[i][1], z + P[i][2] * tan); } out.tri.push(id.get(i)); } return Math.min(most, f.top * tan);
}
/** The same for a rectangle a, b, c, d: a ridge from the middle of the wall b-c to the middle of the wall d-a. */
function gabled(out, [a, b, c, d], z, h) {
  const o = out.pos.length / 3, m = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2], n = [(d[0] + a[0]) / 2, (d[1] + a[1]) / 2]; for (const p of [a, b, c, d]) out.pos.push(p[0], p[1], z); for (const p of [m, n]) out.pos.push(p[0], p[1], z + h);
  for (const [i, j, k] of [[0, 1, 4], [0, 4, 5], [1, 2, 4], [2, 3, 5], [2, 5, 4], [3, 0, 5], [0, 2, 1], [0, 3, 2]]) out.tri.push(o + i, o + j, o + k);
}
/** Rings as areas: each outer one with the yards that lie in it. */
function nest(rs) { const out = rs.filter(r => ringArea(r) > 0).map(r => [r]); for (const h of rs) if (ringArea(h) <= 0) { let o = null; for (const a of out) if ((!o || ringArea(a[0]) < ringArea(o[0])) && inside(a[0], h[0][0], h[0][1])) o = a; o?.push(h); } return out; }

/** The walls that get a gable: the ends of wings and rows, where the roof would else end in one small slope. */
function ends(rs, still, wide) {
  const f = new Front(rs, shaker()); if (!f.run(Infinity, w => still.has(w) ? 0 : 1)) return []; const [faces] = weld(f.pts, f.faces, []), out = [], W = rs.flatMap(r => r.map((p, i) => { const n = r.length, a = r[(i + n - 1) % n], q = r[(i + 1) % n], v = r[(i + 2) % n], l = far(p, q); const turn = (a, b, c) => side(a, b, c) / (far(a, b) * far(b, c) || 1); return { l, a: turn(a, p, q), b: turn(p, q, v) }; }));
  for (const q of faces) if (q.ids.length === 3 && !q.gable) { const w = W[q.e.wall]; if (w.a > 0.8 && w.b > 0.8 && w.l < wide) out.push(q.e.wall); } return out;
}

/**
 * The buildings of one bin: prisms [{role, rings, from, to}] for walls and level tops, and for the roofs one closed mesh {role, pos, tri, from, to}. `free` are shapes ([[ring, ...], ...]) kept clear: name plates, buildings
 * that stand out. Blocks that do not touch are worked on together, each from its highest walls down, so it takes few rounds.
 */
export function townBin(K, ctx, bin, free = []) {
  const { D, G, Z, s, floor, roofs, e, soft } = ctx, L = D.layer, W = D.wall, slim = 1.4 * W, least = 1.25 * slim * slim, tol = 0.17 * W, list = bin.list, N = list.length, mm = (h, area) => rise(h, area, { s, e, soft }), up = Math.min(e, 1.35);
  const seg = ['Miter', 2], shut = (c, g) => c.offset(g / 2, ...seg).offset(-g / 2, ...seg), open = (c, w) => c.offset(-w / 2, ...seg).offset(w / 2, ...seg), keep = free.map(rs => boxOf(rs.flat())), hits = list.map(b => b.hit || (keep.length > 0 && (q => keep.some(k => q[0] < k[2] && q[2] > k[0] && q[1] < k[3] && q[3] > k[1]))(boxOf(b.rings[0]))));
  // which building covers which pixel, and which ones stand side by side
  const px = D.gap / 2, w = Math.ceil((bin.box[2] - bin.box[0]) / px) + 12, h = Math.ceil((bin.box[3] - bin.box[1]) / px) + 12, ox = bin.box[0] - 6 * px, oy = bin.box[1] - 6 * px, to = r => r.map(p => [(p[0] - ox) / px, (p[1] - oy) / px]), own = new Uint16Array(w * h); list.forEach((b, i) => fill(own, w, h, b.rings.map(to), i + 1));
  const pairs = new Map(), meet = (a, b) => { if (a && b && a !== b) { const k = a < b ? a * 65536 + b : b * 65536 + a; pairs.set(k, (pairs.get(k) || 0) + 1); } }; for (let y = 0, i = 0; y < h - 2; y++, i += 2) for (let x = 0; x < w - 2; x++, i++) { const a = own[i]; if (!a) continue; meet(a, own[i + 1] || own[i + 2]); meet(a, own[i + w] || own[i + 2 * w]); }
  const trees = n => { const p = Int32Array.from({ length: n }, (_, i) => i), root = i => { while (p[i] !== i) i = p[i] = p[p[i]]; return i; }; return { root, join: (a, b) => { p[Math.max(a, b)] = Math.min(a, b); } }; };
  const block = trees(N), row = trees(N), touch = [...pairs].filter(q => q[1] > 1).map(([k, n]) => [Math.floor(k / 65536) - 1, k % 65536 - 1, n]); for (const [a, b] of touch) { const p = block.root(a), q = block.root(b); if (p !== q) block.join(p, q); }
  const size = new Int32Array(N); for (let i = 0; i < N; i++) size[block.root(i)]++;
  // pitched or level, and how high the walls end above the plate
  const real = list.map(b => b.area / (s * s)), kind = list.map(b => b.kind || ''), pitch = list.map((b, i) => b.kind && b.kind !== 'block' || roofs && !b.flat && real[i] > 14), land = list.map(b => { if (b.land !== undefined) return b.land; const r = b.rings[0], st = Math.max(1, r.length >> 3); let z = 0, n = 0; for (let i = 0; i < r.length; i += st) { z += heightAt(G, Z, r[i][0], r[i][1]); n++; } return z / n; });
  // a low wing of a high block of flats has a level top like the block, and a small tall one that stands in or beside houses with roofs is a tower
  for (const [a, b] of touch) for (const [p, q] of [[a, b], [b, a]]) { if (pitch[p] && !kind[p] && !pitch[q] && list[q].h > 20 && list[q].h > 2 * list[p].h) pitch[p] = false; if (!kind[p] && real[p] < 170 && list[p].h > 15 && list[p].h > 1.4 * list[q].h && (kind[q] || pitch[q])) { kind[p] = 'spire'; pitch[p] = true; } }
  const slope = { '': [0.78 * up, 6.5 * s * up], church: [1.3, 15 * s * up], castle: [1 * up, 9 * s * up], spire: [3, 60 * s * up], block: [1, Math.max(2, Math.round(0.26 / L)) * L] };
  const wall = list.map((b, i) => { const h = Math.max(3, b.h); return land[i] + mm(!pitch[i] ? h : kind[i] === 'spire' ? h - Math.min(0.45 * h, 1.5 * Math.sqrt(real[i])) : kind[i] === 'block' ? h : h - (b.roof ?? clamp(0.34 * h, 1.4, 5)), b.area) - (kind[i] === 'block' && pitch[i] ? slope.block[1] : 0); });
  // rows: neighbours that are about as high as each other get walls of one height
  const lo = wall.slice(), hi = wall.slice(), sum = wall.map((z, i) => z * list[i].area), all = list.map(b => b.area), spread = Math.max(2.2 * L, Math.min(0.5, 2.6 * s * e)); for (const [a, b] of touch.sort((p, q) => Math.abs(wall[p[0]] - wall[p[1]]) - Math.abs(wall[q[0]] - wall[q[1]]))) {
    if (pitch[a] !== pitch[b] || kind[a] || kind[b] || list[a].seam || list[b].seam) continue; const p = row.root(a), q = row.root(b); if (p === q || Math.max(hi[p], hi[q]) - Math.min(lo[p], lo[q]) > spread) continue; row.join(p, q); const r = Math.min(p, q), o = Math.max(p, q); lo[r] = Math.min(lo[r], lo[o]); hi[r] = Math.max(hi[r], hi[o]); sum[r] += sum[o]; all[r] += all[o];
  }
  const level = list.map((b, i) => { const r = row.root(i); return Math.max(Math.round(sum[r] / all[r] / L), Math.ceil(land[i] / L) + Math.ceil(0.34 / L)); }), walls = new Map(), tops = new Map(), hat = { pos: [], tri: [] }; let high = 0; const put = (m, k, rs) => { if (!m.has(k)) m.set(k, []); m.get(k).push(...rs); };
  const cover = (rs, k, kind, still) => {
    const z = k * L, [tan, most] = slope[kind || ''], o = { tan, most, still }; if (kind !== 'spire' && kind !== 'block') for (const i of ends(rs, still, 17 * s)) o.still.add(i); let r = 0; for (const q of [o.still, still, new Set()]) { try { r = roof(hat, rs, z, { ...o, still: q }); } catch { r = 0; } if (r) break; } if (!r) return false; high = Math.max(high, z + r); return true;
  };
  const build = (rs, k, tall, kind, still = new Set()) => { put(walls, k, rs); if (!tall || !cover(rs, k, kind, still)) put(tops, k, rs); };
  const alone = i => size[block.root(i)] === 1 && !hits[i];
  for (let i = 0; i < N; i++) if (alone(i)) {
    const b = list[i], r = b.rings[0], q = boxed(r), k = level[i]; if (!q || b.area < least && (real[i] < 34 || b.area < 0.3 * least)) continue;
    if (b.rings.length === 1 && !kind[i] && (q.full > 0.8 || q.full > 0.55 && b.area < 3 * least)) { const f = Math.sqrt(Math.max(q.full, 0.6)), wide = Math.max(slim, q.w * f), long = Math.max(wide, q.l * f), rect = oblong(q, long, wide); put(walls, k, [rect]); if (pitch[i]) { const rise = Math.min(wide / 2 * slope[''][0], slope[''][1]); gabled(hat, rect, k * L, rise); high = Math.max(high, k * L + rise); } else put(tops, k, [rect]); continue; }
    const rs = b.rings.map((r, n) => n && Math.abs(ringArea(r)) < 3 * D.gap * D.gap ? null : plain(r, tol)).filter(Boolean).map((r, n) => ringArea(r) > 0 === !n ? r : r.slice().reverse()); if (rs.length) build(rs, k, pitch[i], kind[i]);
  }
  return K.sync(() => {
    let area = null; if (hits.some(Boolean)) { area = K.section([ctx.inner]).offset(-0.01, 'Miter', 2); const cuts = [...(bin.cuts.length ? [K.section(bin.cuts)] : []), ...free.map(f => K.section(f))]; if (cuts.length) area = area.subtract(K.CrossSection.union(cuts)); } const inside = c => area ? c.intersect(area) : c;
    const per = new Map(); for (let i = 0; i < N; i++) if (!alone(i)) { if (real[i] < 30 && !kind[i] && list[i].area < 4 * least) continue; const v = block.root(i), key = level[i] * 16 + ['', 'castle', 'church', 'spire', 'block'].indexOf(kind[i]) * 2 + (pitch[i] ? 1 : 0); if (!per.has(v)) per.set(v, new Map()); const m = per.get(v); if (!m.has(key)) m.set(key, { k: level[i], tall: pitch[i], kind: kind[i], rs: [] }); m.get(key).rs.push(...list[i].rings); }
    const order = new Map([...per].map(([v, m]) => [v, [...m].sort((a, b) => b[0] - a[0]).map(q => q[1])])), rounds = Math.max(0, ...[...order.values()].map(l => l.length)), done = new Uint16Array(w * h);
    const at = (x, y) => { const i = Math.floor((x - ox) / px), j = Math.floor((y - oy) / px); return i < 1 || j < 1 || i >= w - 1 || j >= h - 1 ? -1 : j * w + i; }, blockOf = r => { const votes = new Map(); let best = -1, m = 0; const st = Math.max(1, r.length / 12 | 0); for (let i = 0; i < r.length; i += st) { const q = r[(i + 1) % r.length], l = far(r[i], q) || 1, x = (r[i][0] + q[0]) / 2 - (q[1] - r[i][1]) / l * px * 0.7, y = (r[i][1] + q[1]) / 2 + (q[0] - r[i][0]) / l * px * 0.7, o = at(x, y); if (o < 0) continue; const g = own[o] || own[o + 1] || own[o - 1] || own[o + w] || own[o - w]; if (!g) continue; const v = block.root(g - 1), n = (votes.get(v) || 0) + 1; votes.set(v, n); if (n > m) { m = n; best = v; } } return best; };
    // what is already built is only needed again by the blocks that have more to come
    const made = new Map(); for (let r = 0; r < rounds; r++) {
      const add = [], old = []; for (const [v, l] of order) if (l.length > r) { add.push(...l[r].rs); if (made.has(v)) old.push(...made.get(v)); }
      const A = inside(K.section(add)), O = old.length ? K.section(old) : null, R = inside(shut(O ? O.add(A) : A, D.gap)), T = open(O ? R.subtract(O) : R, slim * 0.9);
      for (const q of nest(T.isEmpty() ? [] : T.toPolygons())) {
        if (ringArea(q[0]) < least) continue; const v = blockOf(q[0]), o = order.get(v)?.[r]; if (!o) continue; const rs = q.map((p, n) => n && -ringArea(p) < 3 * D.gap * D.gap ? null : plain(p, tol)).filter(Boolean); if (!rs.length || ringArea(rs[0]) < least) continue;
        // walls that lean on something higher, and those at the edge of the map
        const still = new Set(); let n = 0; for (const p of rs) p.forEach((a, i) => { const b = p[(i + 1) % p.length], l = far(a, b) || 1, nx = (b[1] - a[1]) / l * px * 1.1, ny = (a[0] - b[0]) / l * px * 1.1; let hit = 0; for (const t of [0.2, 0.5, 0.8]) { const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, o = at(x + nx, y + ny); if (o >= 0 && done[o] || !within(ctx.inner, x, y, 0.05)) hit++; } if (hit > 1) still.add(n); n++; });
        if (order.get(v).length > r + 1) { if (!made.has(v)) made.set(v, []); made.get(v).push(...rs); } fill(done, w, h, rs.map(to), 1); build(rs, o.k, o.tall, o.kind, still.size < n - 1 ? still : new Set());
      }
    }
    const skin = Math.max(2, Math.round(0.36 / L)) * L, prisms = []; for (const [k, rs] of walls) { const flat = tops.get(k); if (!flat) prisms.push({ role: 'wall', rings: rs, from: floor, to: k * L }); else { const set = new Set(flat), rest = rs.filter(r => !set.has(r)); if (rest.length) prisms.push({ role: 'wall', rings: rest, from: floor, to: k * L }); prisms.push({ role: 'wall', rings: flat, from: floor, to: k * L - skin }, { role: 'flat', rings: flat, from: k * L - skin, to: k * L }); } }
    if (hat.tri.length) { let from = Infinity; for (let i = 2; i < hat.pos.length; i += 3) if (hat.pos[i] < from) from = hat.pos[i]; prisms.push({ role: 'roof', pos: new Float32Array(hat.pos), tri: new Uint32Array(hat.tri), from, to: high }); } return prisms;
  });
}
