// What stands on the ground of a map close up: stairs, walls, hedges, fences, fountains, statues, lamps, trees. Every piece is a closed solid with a flat
// bottom under the ground, and nothing hangs over by more than 45 degrees, so all of it prints without supports.
import { ringArea } from './geo.js';

const RAD = Math.PI / 180, SIDE = 25, MOST = 105000;      // mm: a square of the map whose small things make one solid; triangles after which benches and lamps are left out
/** Metres: how much higher one step is. */
const STEP = 0.16;
/** Things that nobody misses, and how thick they are in metres. For a nozzle they are left out until they are a millimetre thick. */
const SLIM = { bench: 0.6, table: 0.8, lamp: 0.24, bollard: 0.24, flagpole: 0.16, clock: 0.6, basket: 0.5, post_box: 0.6, phone: 1, tap: 0.3, cabinet: 0.6, pillar: 1.4 };
/** The most important first, for when there is no room for all. */
const ORDER = 'fountain monument statue column obelisk cross shrine sculpture bust well tomb cannon stone pillar clock phone bench table lamp flagpole post_box cabinet basket tap bollard'.split(' ');

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), side = (a, b, x, y) => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
const boxOf = l => { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const [x, y] of l) { if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; } return b; };
/** Numbers that look thrown but are always the same at the same place. */
const luck = (x, y, k = 0) => { const v = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };
/** A region to ask whether a spot is in it and where its nearest edge is. */
function region(rings) {
  const l = rings.filter(r => r.length > 2).map(r => ({ r, b: boxOf(r) })), size = l.reduce((v, { r }) => v + r.length, 0);
  return { size,
    has(x, y) { let w = 0; for (const { r, b } of l) { if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const p = r[j], q = r[i]; if (p[1] <= y ? q[1] > y && side(p, q, x, y) > 0 : q[1] <= y && side(p, q, x, y) < 0) w += p[1] <= y ? 1 : -1; } } return w > 0; },
    /** [distance, x, y] of the nearest spot on an edge, or null when it is further than `most`. */
    edge(x, y, most) { let d = most, at = null; for (const { r, b } of l) { if (x < b[0] - d || x > b[2] + d || y < b[1] - d || y > b[3] + d) continue; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const p = r[j], ex = r[i][0] - p[0], ey = r[i][1] - p[1], u = clamp(((x - p[0]) * ex + (y - p[1]) * ey) / (ex * ex + ey * ey || 1), 0, 1), qx = p[0] + u * ex, qy = p[1] + u * ey, v = Math.hypot(x - qx, y - qy); if (v < d) { d = v; at = [v, qx, qy]; } } } return at; } };
}
/** A line as wide as `w`, with sharp corners: a strip for every bit of it, and the corner where two meet. */
function strip(l, w, out = []) {
  const r = w / 2, shut = l.length > 3 && far(l[0], l.at(-1)) < 1e-6; let last = null, first = null; const add = q => { if (Math.abs(ringArea(q)) > 1e-9) out.push(ringArea(q) > 0 ? q : q.reverse()); };
  const corner = (p, m, n) => { const c = m[0] * n[1] - m[1] * n[0], d = m[0] * n[0] + m[1] * n[1], k = c > 0 ? -r : r; if (Math.abs(c) < 1e-6 && d > 0) return; const a = [p[0] + m[0] * k, p[1] + m[1] * k], b = [p[0] + n[0] * k, p[1] + n[1] * k]; add(d > -0.5 ? [p, a, [p[0] + (m[0] + n[0]) * k / (1 + d), p[1] + (m[1] + n[1]) * k / (1 + d)], b] : [p, a, b]); };
  for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i], d = far(a, b); if (d < 1e-6) continue; const n = [(a[1] - b[1]) / d, (b[0] - a[0]) / d]; add([[a[0] - n[0] * r, a[1] - n[1] * r], [b[0] - n[0] * r, b[1] - n[1] * r], [b[0] + n[0] * r, b[1] + n[1] * r], [a[0] + n[0] * r, a[1] + n[1] * r]]); if (last) corner(a, last, n); last = n; first ||= n; }
  if (shut && last) corner(l[0], last, first); return out;
}
/** The stretches of a line where `free` says so, tried every `step` mm. */
function stretches(l, step, free) {
  const out = []; let run = null; for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i], n = Math.max(1, Math.ceil(far(a, b) / step)); for (let k = i > 1 ? 1 : 0; k <= n; k++) { const p = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]; if (!free(...p)) { run = null; continue; } if (!run) out.push(run = [p]); else { if (run.length > 1 && k > 1) run.pop(); run.push(p); } } }
  return out.filter(r => r.length > 1);
}

// ---------------------------------------------------------------- shapes. Outlines are rows of [u, v, z] in mm: u to the front, v to the left, z above the ground; the first row stands on the ground

/** A closed solid through outlines that lie one after the other, all with the same number of corners, and all of them seen from their middle. */
function loft(rows) {
  const n = rows[0].length, all = rows.length * n, pos = new Float32Array(all * 3 + 6), tri = [], last = all - n; let at = 0, v = 0; for (const r of rows) for (const p of r) for (const q of p) pos[at++] = q; for (const r of [rows[0], rows.at(-1)]) for (const k of [0, 1, 2]) { let m = 0; for (const p of r) m += p[k]; pos[at++] = m / n; }
  for (let k = 0; k < last; k += n) for (let i = 0; i < n; i++) { const a = k + i, b = k + (i + 1) % n; tri.push(a, b, b + n, a, b + n, a + n); } for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri.push(all, j, i, all + 1, last + i, last + j); }
  const [ox, oy, oz] = pos; for (let i = 0; i < tri.length; i += 3) { const [ax, ay, az, bx, by, bz, cx, cy, cz] = [0, 1, 2].flatMap(q => { const o = tri[i + q] * 3; return [pos[o] - ox, pos[o + 1] - oy, pos[o + 2] - oz]; }); v += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx); }
  if (v < 0) for (let i = 0; i < tri.length; i += 3) [tri[i], tri[i + 1]] = [tri[i + 1], tri[i]]; return [pos, Uint32Array.from(tri)];
}
const oval = n => (z, a, b, u, v, turn = 0) => Array.from({ length: n }, (_, i) => { const w = (i + 0.5) * 2 * Math.PI / n, p = a * Math.cos(w), q = b * Math.sin(w), c = Math.cos(turn), d = Math.sin(turn); return [u + p * c - q * d, v + p * d + q * c, z]; });
const block = (z, a, b, u, v) => [[u - a, v - b, z], [u + a, v - b, z], [u + a, v + b, z], [u - a, v + b, z]];
/** Rows from a list of [z, half of the depth, half of the width, u, v]. Nothing gets wider faster than it gets higher, and nothing thinner than 2 t. */
const rise = (make, t, list) => { let la, lb, lz; return list.map(([z, a, b = a, u = 0, v = 0, turn = 0], i) => { a = Math.max(a, t); b = Math.max(b, t); if (i) { const d = Math.max(0, z - lz); a = Math.min(a, la + d); b = Math.min(b, lb + d); } la = a; lb = b; lz = z; return make(z, a, b, u, v, turn); }); };
/** A flat shape that stands upright: points [v, z], from u = a to u = b. */
const upright = (pts, a, b) => [a, b].map(u => pts.map(([v, z]) => [u, v, z]));
/** Rows that stand on something else, not on the ground. */
const on = rows => ({ rows, up: true });

/** People: [share of the height, half of the width, half of the depth], from the hem of a long coat to the top of the head. */
const BODY = [[0, 0.2, 0.17], [0.04, 0.195, 0.165], [0.25, 0.16, 0.14], [0.45, 0.125, 0.11], [0.57, 0.108, 0.09], [0.68, 0.128, 0.092], [0.77, 0.15, 0.088], [0.805, 0.14, 0.08], [0.838, 0.072, 0.058], [0.856, 0.05, 0.05], [0.876, 0.054, 0.058], [0.91, 0.068, 0.076], [0.95, 0.065, 0.075], [0.985, 0.042, 0.05], [1, 0.018, 0.02]];
const HEAD = [[0, 0.24, 0.2], [0.2, 0.42, 0.26], [0.36, 0.46, 0.25], [0.48, 0.27, 0.2], [0.54, 0.15, 0.15], [0.62, 0.16, 0.17], [0.76, 0.2, 0.225], [0.9, 0.18, 0.21], [1, 0.08, 0.09]];
/** Somebody who stands at height z and is h tall, on something that is 2 `room` wide. Big enough, there are arms: one is raised, or both hold a book. */
function figure(z, h, c, room, u = 0, v = 0) {
  const n = h > 7 ? 20 : h > 3 ? 12 : 8, r = Math.max(c.t, 0.047 * h), k = c.luck < 0.5 ? 1 : -1, arm = (list, q = 6) => on(list.map(([z1, u1, v1, w]) => oval(q)(z + z1 * h, Math.max(c.t, r * w), Math.max(c.t, r * w), u + u1 * h, v + v1 * h)));
  const coat = rise(oval(n), c.t, BODY.map(([q, b, a]) => [z - (q ? 0 : 0.02) + q * h, q ? a * h : Math.min(a * h, room), q ? b * h : Math.min(b * h, room), u + h * 0.012 * Math.sin(q * 7), v + h * 0.014 * Math.sin(q * 5)])); if (h < c.t * 18) return [on(coat)];
  if (h > 3) coat.forEach((row, i) => { const f = Math.max(0, 0.2 - 0.36 * BODY[i][0]); row.forEach((p, j) => { if (j % 2) { p[0] += (u - p[0]) * f; p[1] += (v - p[1]) * f; } }); });
  const sleeve = q => arm([[0.4, 0, 0.05 * q, 0.7], [0.45, 0, 0.09 * q, 0.85], [0.56, 0.02, 0.152 * q, 1.05], [0.78, 0, 0.122 * q, 0.95]]); return [on(coat), sleeve(-k), ...(c.luck * 10 % 1 < 0.6 ? [arm([[0.64, 0.01, 0.07 * k, 1], [0.77, 0.02, 0.15 * k, 1], [0.95, 0.05, 0.24 * k, 0.75], [0.99, 0.05, 0.245 * k, 0.8]])] : [sleeve(k), ...(h < c.t * 23 ? [] : [on([[0.5, 0.05, 0.02], [0.59, 0.125, 0.06], [0.7, 0.13, 0.06]].map(([q, m, w]) => block(z + q * h, Math.max(c.t * 0.7, 0.03 * h), Math.max(c.t, w * h), u + m * h, v)))])])];
}
const plinth = (h, a, b, c) => rise(block, c.t, [[0, a, b], [0.14, a, b], [0.18, 0.84 * a, 0.84 * b], [0.8, 0.82 * a, 0.82 * b], [0.92, 0.95 * a, 0.95 * b], [1, 0.95 * a, 0.95 * b]].map(([z, ...q]) => [z * h, ...q]));
const turned = (list, c, r = c.R) => rise(oval(c.n(r)), c.t, list.map(([z, q]) => [z * c.H, q * r]));

/** What a thing looks like. c: { H, R: height and half of the width in mm, t: half of the thinnest that prints, rib, m, k: mm per metre along the ground and upwards, lean: half of the thickness that a mast needs for every mm of its height, n(r): corners of a circle, luck } */
const LOOK = {
  statue: c => { const p = c.H * 0.42; return [{ rows: plinth(p, c.R, c.R, c) }, ...figure(p, c.H - p, c, 0.93 * c.R)]; },
  bust: c => { const p = c.H * 0.68, h = c.H - p; return [{ rows: plinth(p, c.R * 0.9, c.R, c) }, on(rise(oval(c.H > 6 ? 14 : 8), c.t, HEAD.map(([q, b, a]) => [p - (q ? 0 : 0.02) + q * h, a * h, b * h])))]; },
  column: c => {
    const w = Math.max(c.t, 0.22 * c.R, c.H * c.lean), H = c.H, up = z => z * H, small = c.R > 2 && c.t < 0.15, saint = Math.min(0.13 * H, 1.7 * c.R); return [{ rows: rise(block, c.t, [[0, c.R], [up(0.035), c.R], [up(0.035), 0.9 * c.R], [up(0.07), 0.9 * c.R], [up(0.075), small ? 0.42 * c.R : 0.54 * c.R], [up(0.22), small ? 0.4 * c.R : 0.5 * c.R], [up(0.25), 0.58 * c.R], [up(0.27), 0.58 * c.R]]) },
      on(rise(oval(c.n(w)), c.t, [[up(0.26), Math.min(1.25 * w, Math.max(c.t, 0.57 * c.R))], [up(0.3), 1.25 * w], [up(0.31), w], [up(0.75), 0.86 * w], [up(0.79), 1.7 * w], [up(0.81), 1.7 * w]])), ...figure(up(0.81), up(0.19), c, 1.6 * w), ...(small ? [[1, 1], [1, -1], [-1, 1], [-1, -1]].flatMap(([p, q]) => figure(up(0.07), saint, { ...c, luck: luck(p, q) }, saint, p * (0.88 * c.R - 0.2 * saint), q * (0.88 * c.R - 0.2 * saint))) : [])];
  },
  obelisk: c => [{ rows: rise(block, c.t, [[0, c.R], [0.05, c.R], [0.05, 0.82 * c.R], [0.19, 0.78 * c.R], [0.21, 0.5 * c.R], [0.9, 0.33 * c.R], [1, 0]].map(([z, a]) => [z * c.H, a])) }],
  cross: c => { const p = Math.max(c.t, 0.045 * c.H), z = Math.min(0.76 * c.H, c.H - 2.5 * p), l = 0.17 * c.H, foot = 0.3 * c.H; return [{ rows: rise(block, c.t, [[0, c.R], [0.08 * c.H, c.R], [0.08 * c.H, 0.75 * c.R], [foot, 0.6 * c.R]]) }, on(rise(block, c.t, [[foot - 0.02, p], [c.H, p]])), ...(z - l < foot || l < 0.6 * p ? [] : [on(upright([[-p, z - l], [p, z - l], [p + l, z], [p + l, z + 2 * p], [-p - l, z + 2 * p], [-p - l, z]], -p * 0.96, p * 0.96))])]; },
  shrine: c => {
    const a = c.R * 0.8, b = c.R; return [{ rows: rise(block, c.t, [[0, a, b], [0.08, a, b], [0.1, 0.66 * a, 0.66 * b], [0.46, 0.62 * a, 0.62 * b], [0.56, 0.86 * a, 0.86 * b], [0.8, 0.86 * a, 0.86 * b], [0.84, a, b], [0.86, a, b], [0.99, 0.12 * a, 0.12 * b], [1, 0.1 * a, 0.1 * b]].map(([z, ...q]) => [z * c.H, ...q])) },
      // the niche for the picture, with a pointed top
      ...(0.5 * b > 2 * c.rib ? [{ less: true, rows: upright([[-0.45 * b, 0.6 * c.H], [0.45 * b, 0.6 * c.H], [0.45 * b, 0.68 * c.H], [0, 0.68 * c.H + 0.5 * b], [-0.45 * b, 0.68 * c.H]].map(([v, z]) => [v, Math.min(z, 0.785 * c.H)]), 0.5 * a, 2 * a) }] : [])];
  },
  sculpture: c => { const twist = Math.min(2.4, 0.55 * c.H / Math.max(c.t, 0.6 * c.R)); return [{ rows: rise(block, c.t, [[0, c.R * 0.8], [0.16 * c.H, c.R * 0.8]]) }, on(rise(oval(12), c.t, Array.from({ length: 10 }, (_, i) => { const q = i / 9, w = c.R * (0.5 + 0.14 * Math.sin(q * 6 + c.luck * 6)) * (1 - 0.35 * q); return [c.H * (0.15 + 0.85 * q), w, w * 0.5, 0, 0, q * twist + c.luck * 6]; })))]; },
  stone: c => { const n = 7, w = Array.from({ length: n }, (_, i) => 0.78 + 0.22 * luck(c.luck, i)); return [{ rows: [[0, 1], [0.4, 0.98], [0.75, 0.76], [1, 0.4]].map(([z, q], j) => oval(n)(z * c.H, 1, 1, 0, 0).map(([u, v, h], i) => { const r = Math.max(c.t, c.R * q * (j > 2 ? 1 : w[i])); return [u * r, v * r * 0.8, h * (j > 2 ? 0.92 + 0.08 * w[i] : 1)]; })) }]; },
  well: c => [{ tub: c.R, z: c.H, wet: c.H * 0.45, wall: Math.max(c.rib, 0.25 * c.m) }],
  cannon: c => {
    const { H, R } = c, w = Math.max(c.t, 0.16 * R), q = 0.42 * H, o = 0.42 * q; return [{ rows: [block(0, 0.75 * R, w * 1.1, 0, 0), block(0.5 * H, 0.75 * R, w * 1.1, 0, 0)] }, on([-w, w].map(v => [[-0.74 * R, 0.44 * H], [0.74 * R, 0.44 * H], [0.74 * R + 0.34 * H, 0.8 * H], [0.7 * R + 0.34 * H, H], [-0.74 * R, 0.76 * H]].map(([u, z]) => [u, v, z]))),
      ...[-1, 1].map(k => ({ up: true, down: true, rows: [w * 0.9, w * 0.9 + Math.max(2 * c.t, 0.1 * c.m)].map(v => [[-o, -1], [o, -1], [o, 0], [q, q - o], [q, q + o], [o, 2 * q], [-o, 2 * q], [-q, q + o], [-q, q - o], [-o, 0]].map(([u, z]) => [u, k * v, z])) }))];
  },
  tomb: c => [{ rows: rise(block, c.t, [[0, c.R, 0.5 * c.R], [0.1 * c.H, c.R, 0.5 * c.R], [0.1 * c.H, 0.9 * c.R, 0.42 * c.R], [0.4 * c.H, 0.88 * c.R, 0.4 * c.R], [0.6 * c.H, 0.7 * c.R, 0.12 * c.R]]) }, { rows: rise(block, c.t, [[0, Math.max(c.t, 0.09 * c.R), 0.42 * c.R, -0.86 * c.R], [c.H, Math.max(c.t, 0.08 * c.R), 0.38 * c.R, -0.86 * c.R]]) }],
  monument: c => [{ rows: rise(block, c.t, [[0, c.R], [0.07, c.R], [0.07, 0.8 * c.R], [0.14, 0.8 * c.R], [0.14, 0.52 * c.R], [0.26, 0.5 * c.R], [0.28, 0.4 * c.R], [0.9, 0.3 * c.R], [1, 0.02 * c.R]].map(([z, a]) => [z * c.H, a])) }],
  bench: c => { const d = 0.28 * c.m, b = Math.max(c.rib, 0.1 * c.m) / 2; return [{ rows: rise(block, c.t, [[0, d, c.R], [0.52 * c.H, d, c.R]]) }, { rows: rise(block, b, [[0, b, c.R, b - d], [c.H, b, c.R, b - d]]) }]; },
  table: c => { const d = 0.4 * c.m, z = 0.93 * c.H, open = d > 4 * c.t; return [{ rows: rise(block, c.t, open ? [[0, 0.4 * d, 0.6 * c.R], [0.45 * z, 0.4 * d, 0.6 * c.R], [0.85 * z, d, c.R], [z, d, c.R]] : [[0, d, c.R], [z, d, c.R]]) }, ...(open ? [-1, 1].map(k => ({ rows: rise(block, c.t, [[0, 0.3 * d, 0.95 * c.R, k * 1.75 * d], [0.58 * z, 0.3 * d, 0.95 * c.R, k * 1.75 * d]]) })) : [])]; },
  lamp: c => { const p = Math.max(c.t, 0.06 * c.m, c.H * c.lean), H = c.H; return [{ rows: rise(oval(p > 0.3 ? 8 : 6), c.t, [[0, 2 * p], [0.05 * H, 2 * p], [0.09 * H, p], [0.82 * H, p], [0.82 * H + 1.2 * p, 2.1 * p], [0.93 * H, 2.1 * p], [H, 0.5 * p]]) }]; },
  bollard: c => { const p = Math.max(c.t, c.R); return [{ rows: rise(oval(p > 0.3 ? 8 : 6), c.t * 0.6, [[0, p], [0.78 * c.H, p], [c.H, 0.55 * p]]) }]; },
  flagpole: c => { const p = Math.max(c.t, c.R, c.H * c.lean), l = Math.min(1.5 * c.m, 0.26 * c.H), z = 0.97 * c.H; return [{ rows: rise(oval(8), c.t * 0.8, [[0, 2 * p], [0.04 * c.H, 2 * p], [0.07 * c.H, p], [c.H, 0.8 * p]]) }, on(upright([[0, z - l - p], [l + p, z], [0, z]], -c.rib / 2, c.rib / 2))]; },
  clock: c => { const p = Math.max(c.t, c.H * c.lean), q = Math.max(0.14 * c.H, 2.4 * p), z = c.H - 0.95 * q, d = Math.max(1.05 * p, 0.12 * c.m); return [{ rows: rise(oval(8), c.t, [[0, 2 * p], [0.05 * c.H, 2 * p], [0.1 * c.H, p], [z, p]]) }, on(upright([[0, z - 1.3 * q], [0.95 * q, z - 0.35 * q], [0.95 * q, z + 0.4 * q], [0.42 * q, z + 0.95 * q], [-0.42 * q, z + 0.95 * q], [-0.95 * q, z + 0.4 * q], [-0.95 * q, z - 0.35 * q]], -d, d))]; },
  pillar: c => [{ rows: turned([[0, 1], [0.07, 1], [0.07, 0.9], [0.8, 0.9], [0.86, 1], [0.9, 1], [0.97, 0.55], [1, 0.12]], c) }],
  post_box: c => [{ rows: rise(block, c.t, [[0, 0.75 * c.R, c.R], [0.84 * c.H, 0.75 * c.R, c.R], [c.H, 0.45 * c.R, 0.7 * c.R]]) }], phone: c => [{ rows: rise(block, c.t, [[0, 0.92 * c.R], [0.86 * c.H, 0.92 * c.R], [0.9 * c.H, c.R], [0.93 * c.H, c.R], [c.H, 0.3 * c.R]]) }],
  basket: c => [{ rows: turned([[0, 0.8], [0.85, 1], [1, 0.75]], c) }], tap: c => [{ rows: rise(block, c.t, [[0, 0.6 * c.R], [0.85 * c.H, 0.55 * c.R], [c.H, 0.3 * c.R]]) }], cabinet: c => [{ rows: rise(block, c.t, [[0, 0.5 * c.R, c.R], [0.93 * c.H, 0.5 * c.R, c.R], [c.H, 0.4 * c.R, 0.95 * c.R]]) }],
  fountain: c => { const w = Math.max(c.rib, 0.3 * c.m), rim = clamp(0.6 * c.k, 3 * c.layer, c.H); return [{ tub: c.R, z: rim, wet: 0.62 * rim, wall: w }, ...bowls(c, Math.max(c.R - w, c.t))]; },
};
/** The middle of a fountain in a basin of radius r: a bowl on a foot, and a smaller one above it. */
function bowls(c, r) {
  const q = Math.min(0.62 * r, 1.4 * c.m), h = clamp(1.05 * r, 1.3 * c.k, 3 * c.k), n = c.n(q); if (r < 3 * c.t) return []; if (q < 3.2 * c.t) return [{ rows: rise(oval(n), c.t, [[0, 0.7 * q], [h, 0]]) }];
  return [{ rows: rise(oval(n), c.t, [[0, 0.5 * q], [0.12, 0.42 * q], [0.18, 0.2 * q], [0.4, 0.2 * q], [0.62, q], [0.66, q], [0.67, 0.18 * q], [0.76, 0.15 * q], [0.86, 0.48 * q], [0.89, 0.48 * q], [0.9, 0.12 * q], [1, 0.02 * q]].map(([z, a]) => [z * h, a])) }];
}

/**
 * Everything that stands on the ground of a close map, as closed solids [{ role, kind, base, foot, pos, tri }]: flat at z = base, straight up from there to the ground along `foot` (rings in mm, outer counter-clockwise), and never wider below than that.
 *   g: from readGround in osm.js; trees and homes: trees and buildings of readDetail (trees only for a nozzle, resin has its own in houses.js); s: mm per metre, e: how much higher than wide; level(x, y): the ground in mm
 *   least: { rib, tip, layer }: the thinnest wall and thinnest free-standing thing in mm, and one layer; inside, free: rings where the map is, and where nothing may stand; floor(z): where the solid starts whose lowest ground is z
 * role: 'ground' (steps), 'wall', 'green' (hedges, trees), or 'resin' for all. kind: steps wall fence hedge tree, a kind of `things`, or 'things' for the small ones of one square. Solids of different roles never share a spot. All its own solids are freed again.
 */
export const yard = (K, g, o) => K.sync(() => build(K, g || {}, o));

function build(K, g, { s, e = 1, level, trees = [], homes = [], least, resin = false, inside, free = [], floor }) {
  const { rib, tip } = least, layer = least.layer || (resin ? 0.05 : rib > 0.4 ? 0.2 : 0.08), k = s * e, low = 2 * layer, S = rs => K.section(rs), jobs = new Map(); let load = 0;
  const map = region(inside), blocked = region([...free, ...homes.flatMap(b => b.rings)]), open = (x, y) => map.has(x, y) && !blocked.has(x, y);
  const less = (a, b) => a.isEmpty() || b.isEmpty() ? a : a.subtract(b), none = S([]), plain = S(inside);
  /** Places that are taken. Something is only cut where one of them is near: with thousands of houses that saves seconds. */
  const taken = rings => { const l = rings.map(r => [r, boxOf(r)]); return { l, add: cs => { for (const r of cs.toPolygons()) l.push([r, boxOf(r)]); }, off(cs) { if (cs.isEmpty()) return cs; const { min: [a, b], max: [c, d] } = cs.bounds(), n = l.filter(([, q]) => q[0] < c && q[2] > a && q[1] < d && q[3] > b).map(q => q[0]); return n.length ? cs.subtract(S(n)) : cs; } }; };
  const bars = [free, homes.flatMap(b => b.rings)].map(taken), used = taken([]), room = cs => bars.reduce((c, t) => t.off(c), cs.intersect(plain));
  /** All of one role and kind in the same square becomes one solid. lo: the lowest ground under it, make(base) -> solids. */
  const put = (role, kind, [x, y], lo, make) => { role = resin ? 'resin' : role; const id = [role, kind, Math.floor(x / SIDE), Math.floor(y / SIDE)].join(); let j = jobs.get(id); if (!j) jobs.set(id, j = { role, kind, lo: Infinity, make: [] }); j.lo = Math.min(j.lo, lo); j.make.push(make); };
  /** Without what is too thin to be printed, and cut into squares; small pieces stay whole. */
  const cut = (cs, thin) => { const c = cs.isEmpty() ? cs : cs.offset(-thin / 2, 'Miter', 2).offset(thin / 2, 'Miter', 2).intersect(cs); return c.isEmpty() ? [] : c.decompose().flatMap(p => { const { min: [a, b], max: [x, y] } = p.bounds(); if (p.area() < thin * thin) return []; if (Math.max(x - a, y - b) < SIDE * 1.6) return [{ cs: p, at: [(a + x) / 2, (b + y) / 2] }]; const out = []; for (let i = Math.floor(a / SIDE); i * SIDE < x; i++) for (let j = Math.floor(b / SIDE); j * SIDE < y; j++) { const q = p.intersect(S([[[i * SIDE, j * SIDE], [(i + 1) * SIDE, j * SIDE], [(i + 1) * SIDE, (j + 1) * SIDE], [i * SIDE, (j + 1) * SIDE]]])); if (!q.isEmpty() && q.area() > thin * thin) out.push({ cs: q, at: [(i + 0.5) * SIDE, (j + 0.5) * SIDE] }); } return out; }); };
  /** More corners along the edges where the ground is bent, so that a top that follows it does so everywhere. */
  const bent = rs => rs.map(r => r.flatMap((a, i) => { const b = r[(i + 1) % r.length], out = [a], at = u => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], l = far(a, b), split = (u, v, zu, zv, d) => { if (d > 6 || (v - u) * l < 0.7) return; const m = (u + v) / 2, z = level(...at(m)); if (Math.abs(z - (zu + zv) / 2) < 0.02 && [0.25, 0.75].every(q => Math.abs(level(...at(u + (v - u) * q)) - zu - (zv - zu) * q) < 0.02)) return; split(u, m, zu, z, d + 1); out.push(at(m)); split(m, v, z, zv, d + 1); }; split(0, 1, level(...a), level(...b), 0); return out; }));
  /** An upright solid over a region: flat below, and above as high as `top` says at every corner. */
  const column = (rs, base, top) => { load += rs.reduce((v, r) => v + r.length * 4, 0); return S(rs).extrude(1).warpBatch((v, n) => { for (let i = 0; i < n; i++) { const q = i * 3; v[q + 2] = v[q + 2] > 0.5 ? top(v[q], v[q + 1]) : base; } }); };
  const lowest = rs => { let z = Infinity; for (const r of rs) for (const p of r) z = Math.min(z, level(...p)); return z; };

  // ---- walls, the highest first: where two meet, the spot belongs to the higher one
  const groups = (list, thin) => { const m = new Map(); for (const q of list || []) { const h = q.h * k, w = Math.max(q.w * s, thin); if (!(h >= low)) continue; const id = `${q.kind} ${Math.round(h / 0.05)} ${Math.round(w / 0.05)}`; if (!m.has(id)) m.set(id, { kind: q.kind || '', h, w, real: q.h, rings: [], list: [] }); const c = m.get(id); c.rings.push(...q.rings || strip(q.line, w)); c.list.push(q); } return [...m.values()].sort((a, b) => b.h - a.h); };
  for (const c of groups(g.wall, rib)) {
    const cs = used.off(room(S(c.rings))); if (cs.isEmpty()) continue; used.add(cs); const { h, w } = c, bank = c.kind === 'retaining_wall', around = (x, y) => Math.max(...[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => level(x + a * (w / 2 + s), y + b * (w / 2 + s))));
    // a wall that holds back the ground is hardly higher than the ground behind it
    const top = bank ? (x, y) => Math.max(level(x, y) + Math.max(low, 0.45 * h), around(x, y) + Math.max(low, 0.25 * k)) : up => (x, y) => level(x, y) + up;
    // battlements: a parapet on both sides where there is room for it, with a gap after every 1.4 m
    const wide = Math.max(1.4 * s, 2 * rib), gap = Math.max(s, 1.8 * rib), par = Math.max(rib, 0.4 * s), teeth = /city|castle/.test(c.kind) && c.real > 3.4 && 1.4 * s > 1.4 * rib && k > low, walk = teeth && w > 3.4 * par ? cs.offset(-par, 'Miter', 2) : none;
    const merlons = !teeth ? none : S(c.list.flatMap(q => q.line.slice(1).flatMap((b, i) => { const a = q.line[i], l = far(a, b), n = Math.floor((l + gap * 0.3) / (wide + gap)), at = u => [a[0] + (b[0] - a[0]) * u / l, a[1] + (b[1] - a[1]) * u / l], d = (l - n * (wide + gap) + gap) / 2; return Array.from({ length: n }, (_, j) => strip([at(d + j * (wide + gap)), at(d + j * (wide + gap) + wide)], q.rings ? 2 * par : w + 0.1)).flat(); }))).intersect(less(cs, walk));
    for (const { cs: p, at } of cut(cs, rib * 0.6)) {
      const rs = bent(p.toPolygons()), lo = lowest(rs); if (!teeth) { put('wall', 'wall', at, lo, base => [column(rs, base, bank ? top : top(h))]); continue; }
      const m = merlons.intersect(p), inner = walk.isEmpty() ? none : walk.intersect(p), rim = inner.isEmpty() ? null : bent(less(p, inner).toPolygons()), mid = inner.isEmpty() ? null : bent(inner.toPolygons()), tops = m.isEmpty() ? null : m.toPolygons(); put('wall', 'wall', at, lo, base => [column(mid || rs, base, top(h - (mid ? 1.9 : 1) * k)), ...(rim ? [column(rim, base, top(h - k))] : []), ...(tops ? [column(tops, base, top(h))] : [])]);
    }
  }

  // ---- things
  const corners = r => clamp(Math.round(Math.sqrt(r) * (resin ? 15 : 9)), 6, 32), feet = [], things = (g.things || []).filter(t => LOOK[t.kind] && !(SLIM[t.kind] * s < (resin ? tip / 3 : 1))).sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind)), wet = region([...g.water || [], ...g.pool || []]);
  const benches = things.some(t => t.dir === null && /bench|table/.test(t.kind)), path = benches && g.walk?.length ? region(S(g.walk).toPolygons()) : region([]), solid = benches ? region([...homes.flatMap(b => b.rings), ...used.l.map(q => q[0])]) : null;
  /** Where a bench looks when nobody has written it down: away from the wall behind it, or to the path that it stands at. */
  const looks = (x, y) => { let q = solid.edge(x, y, 2.5 * s), away = true; if (!q) { q = path.edge(x, y, 6 * s); away = path.has(x, y); } if (!q || q[0] < 1e-6) return -90; const a = Math.atan2(y - q[2], x - q[1]) / RAD; return away ? a : a + 180; };
  /** Whether what is wider above than below stays inside the map as well. */
  const fits = (parts, P) => parts.every(p => !p.rows || p.rows.every(r => r.every(([u, v]) => map.has(...P(u, v)))));
  for (const t of things) {
    const H = t.h * k, own = !(t.kind in SLIM); if (H < low || !own && load > MOST) continue; const dir = (t.dir ?? (/bench|table/.test(t.kind) ? looks(t.x, t.y) : -90)) * RAD, C = Math.cos(dir), D = Math.sin(dir), P = (u, v) => [t.x + u * C - v * D, t.y + u * D + v * C], area = t.ring && /fountain|monument/.test(t.kind), full = things.some(q => q !== t && t.kind === 'fountain' && q.kind !== 'fountain' && far([q.x, q.y], [t.x, t.y]) < t.r * s * 0.9);
    const c = { H, R: Math.max(t.r * s, tip / 2), t: tip / 2, rib, layer, m: s, k, n: corners, lean: resin ? 1 / 44 : 1 / 30, luck: luck(t.x, t.y) };
    if (area) {
      // the basin or the steps have the shape that somebody has drawn; the middle of it is one of ours
      const ring = S([t.ring]), rs = [], w = t.kind === 'fountain' ? Math.max(rib, 0.35 * s) : 0, z0 = Math.max(...t.ring.map(p => level(...p))), parts = t.kind === 'fountain' ? (full ? [] : bowls(c, Math.min(t.r * s, 5 * s))) : LOOK.monument({ ...c, R: Math.min(0.45 * t.r, 2.2) * s });
      if (t.kind === 'fountain') { const rim = ring.offset(w, 'Miter', 2).subtract(ring), z = Math.max(0.45 * k, 3 * layer); rs.push([rim, z]); if (resin || !wet.has(t.x, t.y)) rs.push([ring, z * 0.55]); } else for (let i = 0, q = ring; i < 3 && !q.isEmpty(); i++) { rs.push([q, Math.max(0.3 * k, low) * (i + 1)]); q = q.offset(-0.4 * s, 'Miter', 2); }
      const l = rs.map(([cs, z]) => [room(cs), z]).filter(q => !q[0].isEmpty()).map(([cs, z]) => [cs.toPolygons(), z]); if (!l.length) continue; feet.push(...l.flatMap(q => q[0])); const mid = open(t.x, t.y) && parts.length && fits(parts, P) ? stand(parts, P, z0) : null, lo = lowest(l.flatMap(q => q[0])); put('wall', t.kind, [t.x, t.y], lo, base => [...l.map(([r, z]) => column(r, base, () => z0 + z)), ...(mid ? mid(base) : [])]); continue;
    }
    // what does not fit in its place becomes a little smaller, or is left out
    for (const f of own ? [1, 0.8, 0.65] : [1]) {
      const parts = LOOK[t.kind]({ ...c, R: Math.max(c.R * f, tip / 2) }), foot = parts.filter(p => !p.up && !p.less).map(p => p.tub ? oval(corners(p.tub))(0, p.tub, p.tub, 0, 0) : p.rows[0]).map(r => r.map(([u, v]) => P(u, v))); if (!open(t.x, t.y)) break; if (!foot.flat().every(p => open(...p)) || !fits(parts, P)) continue;
      const zs = foot.flat().map(p => level(...p)), z0 = Math.max(level(t.x, t.y), ...zs); load += parts.reduce((v, p) => v + (p.rows ? p.rows.length * p.rows[0].length * 2 : 150), 0); feet.push(...foot.map(r => ringArea(r) > 0 ? r : r.slice().reverse())); put('wall', own ? t.kind : 'things', [t.x, t.y], Math.min(...zs), stand(parts, P, z0)); break;
    }
  }
  /** Puts the parts of a thing in their place: those on the ground reach down to the base. */
  function stand(parts, P, z0) {
    return base => {
      const solids = [], holes = []; for (const p of parts) {
        if (p.tub) { const n = corners(p.tub), ring = r => oval(n)(0, r, r, 0, 0).map(([u, v]) => P(u, v)), r = p.tub - p.wall; if (r < Math.max(p.wall, tip)) solids.push(column([ring(p.tub)], base, () => z0 + p.z)); else solids.push(column([ring(p.tub), ring(r).reverse()], base, () => z0 + p.z), column([ring(r)], base, () => z0 + p.wet)); continue; }
        const l = p.rows.map(r => r.map(([u, v, z]) => [...P(u, v), p.down && z < 0 ? base : z0 + z])); if (!p.up && !p.less) l.unshift(l[0].map(q => [q[0], q[1], base])); (p.less ? holes : solids).push(K.solid(...loft(l)));
      }
      return holes.length ? [K.Manifold.union(solids).subtract(K.Manifold.union(holes))] : solids;
    };
  }
  if (feet.length && !resin) used.add(S(feet));

  // ---- steps: one flat tread after the other
  for (const q of g.steps || []) {
    let dir = q.dir; const span = a => { const c = Math.cos(a * RAD), d = Math.sin(a * RAD), t = q.ring.map(p => p[0] * c + p[1] * d), v = q.ring.map(p => p[1] * c - p[0] * d), t0 = Math.min(...t), t1 = Math.max(...t), v0 = Math.min(...v), v1 = Math.max(...v), vm = (v0 + v1) / 2; return { t0, t1, v0, v1, at: u => [u * c - vm * d, u * d + vm * c] }; };
    let b = span(dir); const run = b.t1 - b.t0, full = q.n * STEP * k, wall = (u, o) => [0.4, 1.2].some(m => blocked.has(...b.at(u + o * m * s))) && map.has(...b.at(u)); let dz = level(...b.at(b.t1)) - level(...b.at(b.t0)), slope = Math.abs(dz) > Math.max(low, 0.3 * full), sure = q.sure || slope, house = wall(b.t1, 1);
    // the ground knows best which end is up, then whoever drew it, then the building that they lead to
    if (slope ? dz < 0 : !q.sure && !house && wall(b.t0, -1)) { dir = (dir + 180) % 360; b = span(dir); dz = -dz; house = !slope; } if (!slope && house) sure = true;
    const cs = used.off(room(S([q.ring]))), least = resin ? 0.25 : tip; if (cs.isEmpty() || run < least) continue; if (!resin) used.add(cs);
    const high = slope ? dz : Math.max(dz, Math.min(q.n, 8) * (house ? STEP : 0.1) * k), n = Math.min(q.n, Math.floor(run / least), Math.floor(high / layer)); let tops;
    if (sure && n > 0 && high >= low) {
      // long stairs follow the ground: straight for some metres, but never down again
      const bits = slope ? Math.max(1, Math.round(run / (9 * s))) : 1, zs = Array.from({ length: bits + 1 }, (_, i) => slope ? level(...b.at(b.t0 + run * i / bits)) : level(...b.at(b.t0)) + high * i); for (let i = 1; i <= bits; i++) zs[i] = Math.max(zs[i], zs[i - 1]); tops = Array.from({ length: n }, (_, i) => { const u = (i + 1) / n * bits, j = Math.min(bits - 1, Math.floor(u - 1e-9)); return [b.t0 + run * (i + 1) / n, zs[j] + (zs[j + 1] - zs[j]) * (u - j)]; });
    } else if (resin && run > 1) { const m = Math.min(q.n * 2 - 1, Math.floor(run / 0.2) | 1); tops = Array.from({ length: m }, (_, i) => { const u = b.t0 + run * (i + 1) / m; return [u, level(...b.at(u - run / m / 2)) + (i % 2 ? 0.02 : 0.1)]; }); } else continue;
    for (const { cs: p, at } of cut(cs, resin ? 0.1 : rib)) {
      const rs = p.toPolygons(), lo = lowest(rs), z = tops.map(t => Math.max(t[1], lo + layer)), hi = Math.max(...z) + 1; put('ground', 'steps', at, lo, base => { const line = [[b.t0 - 1, base - 1], [b.t1 + 1, base - 1]]; for (let i = tops.length - 1; i >= 0; i--) line.push([i === tops.length - 1 ? b.t1 + 1 : tops[i][0], z[i]], [i ? tops[i - 1][0] : b.t0 - 1, z[i]]); return [S([line]).extrude(b.v1 - b.v0 + 2).rotate([90, 0, 0]).translate([0, b.v1 + 1, 0]).rotate([0, 0, dir]).intersect(column(rs, base, () => hi))]; });
    }
  }

  // ---- hedges with a round top edge
  const spot = (x, y) => `${Math.round(x * 1e4)},${Math.round(y * 1e4)}`;
  /** Columns that touch each other along the corners in `seams` as one solid, without the walls between them. That takes a tenth of the time of a union. */
  const joined = (cols, seams) => {
    if (cols.length < 2) return cols; const at = new Map(), pos = [], tri = []; for (const c of cols) { const m = K.mesh(c), xy = [], id = []; for (let i = 0; i < m.pos.length; i += 3) { const q = spot(m.pos[i], m.pos[i + 1]), z = `${q},${Math.round(m.pos[i + 2] * 1e4)}`; xy.push(q); let n = at.get(z); if (n === undefined) { at.set(z, n = pos.length / 3); pos.push(m.pos[i], m.pos[i + 1], m.pos[i + 2]); } id.push(n); } for (let i = 0; i < m.tri.length; i += 3) { const [a, b, d] = m.tri.subarray(i, i + 3); if ((xy[a] === xy[b] || xy[b] === xy[d] || xy[d] === xy[a]) && seams.has(xy[a]) && seams.has(xy[b]) && seams.has(xy[d])) continue; tri.push(id[a], id[b], id[d]); } }
    try { const m = K.solid(Float32Array.from(pos), Uint32Array.from(tri)); return m.isEmpty() ? cols : [m]; } catch { return cols; }
  };
  for (const c of groups(g.hedge, resin ? 2 * rib : tip)) {
    const cs = used.off(room(S(c.rings))); if (cs.isEmpty()) continue; if (!resin) used.add(cs); const { h, w } = c, rows = w > 0.7 ? [[0, 0.68], [0.13 * w, 0.88], [0.3 * w, 1]] : [[0, 0.75], [0.25 * w, 1]];
    for (const { cs: p, at } of cut(cs, rib * 0.6)) {
      const bands = []; let q = p; rows.forEach(([d, z], i) => { if (q.isEmpty()) return; const next = i + 1 < rows.length ? p.offset(-rows[i + 1][0], 'Miter', 2) : none, inner = next.isEmpty() ? [] : bent(next.toPolygons()); bands.push([[...i ? bands.at(-1)[3] : bent(q.toPolygons()), ...inner.map(r => r.slice().reverse())], z * h, (rows[i + 1]?.[1] || z) * h, inner]); q = next; });
      const lo = lowest(bands[0][0]); put('green', 'hedge', at, lo, base => { const seams = new Set(); return joined(bands.map(([rs, za, zb, inner]) => { const up = new Set(inner.flat().map(v => spot(...v))); for (const v of up) seams.add(v); return column(rs, base, (x, y) => level(x, y) + (up.has(spot(x, y)) ? zb : za)); }), seams); });
    }
  }

  // ---- fences, only in resin: bars between posts, every opening with a pointed top
  if (resin && s >= 1) {
    const post = Math.max(1.7 * rib, 0.1 * s) / 2, spare = (x, y) => [[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]].every(([a, b]) => open(x + a * post, y + b * post));
    const runs = (g.fence || []).filter(q => q.h * k >= 0.5).flatMap(q => stretches(q.line, 0.2, spare).map(l => ({ kind: q.kind || '', h: q.h * k, l }))), all = runs.reduce((v, { l }) => v + l.slice(1).reduce((m, p, i) => m + far(p, l[i]), 0), 0), pitch = Math.max(0.5, 0.14 * s, all / 2600), bar = Math.max(rib, 0.04 * s);
    for (const { kind, h, l } of runs) for (let i = 1; i < l.length; i++) {
      const a = l[i - 1], b = l[i], d = far(a, b), chain = /chain|cable/.test(kind), n = chain ? 1 : Math.max(1, Math.round(d / Math.max(2.5 * s, 2.5))), w = d / n, turn = Math.atan2(b[1] - a[1], b[0] - a[0]) / RAD, at = u => [a[0] + (b[0] - a[0]) * u / d, a[1] + (b[1] - a[1]) * u / d]; if (d < 2 * rib) continue;
      for (let j = 0; j <= n; j++) {
        const p = at(j * w), z = level(...p); if (!chain && (j < n || i === l.length - 1)) put('wall', 'fence', p, z, base => { const o = [[-post, -post], [post, -post], [post, post], [-post, post]].map(([x, y]) => [p[0] + x * Math.cos(turn * RAD) - y * Math.sin(turn * RAD), p[1] + x * Math.sin(turn * RAD) + y * Math.cos(turn * RAD)]); load += 12; return [column([o], base, () => z + h * 1.05)]; }); if (j === n) break;
        const m = at((j + 0.5) * w), q = at((j + 1) * w), zs = [z, level(...m), level(...q)], z0 = (zs[0] + zs[2]) / 2, holes = [], count = Math.floor((w - 2 * post) / pitch), foot = Math.max(0.3, 0.12 * h) + Math.max(0, zs[1] - z0, zs[0] - z0, zs[2] - z0), rail = Math.max(rib, 0.07 * h);
        let line = [[w, h], [0, h]]; if (chain) line = Array.from({ length: 7 }, (_, t) => { const u = 1 - t / 6; return [u * w, h * (0.42 + 0.45 * (2 * u - 1) ** 2)]; }); else if (/fence|rail/.test(kind) && !/guard/.test(kind) && h - foot - rail > 1.3 && count > 0) {
          const step = (w - 2 * post) / count, wide = step - bar, tiers = Math.ceil((h - foot) / 2.6), high = (h - foot) / tiers; if (wide > 0.22) for (let c = 0; c < count; c++) for (let r = 0; r < tiers; r++) { const u = post + c * step + bar / 2, z1 = foot + r * high, z2 = z1 + high - rail - wide / 2; if (z2 > z1 + 0.1) holes.push([[u, z1], [u, z2], [u + wide / 2, z2 + wide / 2], [u + wide, z2], [u + wide, z1]]); }
        }
        put('wall', 'fence', m, Math.min(...zs), base => { load += 12 + holes.length * 22; return [S([[[0, base - z0], [w, base - z0], ...line], ...holes]).extrude(rib).rotate([90, 0, 0]).translate([0, rib / 2, 0]).rotate([0, 0, turn]).translate([...at(j * w), z0])]; });
      }
    }
  }

  // ---- trees for a nozzle: a drop that grows out of the ground
  if (!resin && trees.length) {
    const near = tip > 0.6 ? 0.85 : 0.53, full = used.l.length ? region(used.l.map(q => q[0])) : null, cells = new Map(), cell = 8, key = (i, j) => i * 65536 + j; let left = 800;
    for (const t of trees.map(t => ({ t, v: luck(t.x, t.y, 3) })).sort((a, b) => a.v - b.v).map(q => q.t)) {
      if (!left || !open(t.x, t.y) || full?.has(t.x, t.y)) continue; let r = Math.max(t.r * s, near); const wall = Math.min(...[map, blocked, full].map(q => q?.edge(t.x, t.y, r)?.[0] ?? r)); if (wall < near) continue; r = Math.min(r, wall);
      const i = Math.floor(t.x / cell), j = Math.floor(t.y / cell); let ok = true; for (let a = i - 1; a <= i + 1 && ok; a++) for (let b = j - 1; b <= j + 1 && ok; b++) for (const q of cells.get(key(a, b)) || []) if (Math.hypot(q[0] - t.x, q[1] - t.y) < 0.8 * (q[2] + r)) { ok = false; break; } if (!ok) continue;
      if (!cells.has(key(i, j))) cells.set(key(i, j), []); cells.get(key(i, j)).push([t.x, t.y, r]); left--; const n = clamp(corners(r), 7, 14), a = Math.max(tip / 2, 0.42 * r), z1 = r - a, H = clamp(t.h * k, z1 + 1.15 * r, 5 * r), P = (u, v) => [t.x + u, t.y + v], foot = oval(n)(0, a, a, 0, 0).map(([u, v]) => P(u, v)), zs = foot.map(p => level(...p)), mid = Math.max(z1, 0.36 * H);
      const list = t.needle ? [[0, a], [z1, r], [0.55 * H + 0.45 * z1, 0.6 * r], [H, 0.12 * r]] : [[0, a], [mid - z1, a], [mid, r], [mid + 0.4 * (H - mid), 0.94 * r], [mid + 0.76 * (H - mid), 0.66 * r], [H, 0.2 * r]]; load += list.length * n * 2; put('green', 'tree', [t.x, t.y], Math.min(...zs), stand([{ rows: rise(oval(n), 0.1, list) }], P, Math.max(...zs)));
    }
  }

  // ---- every square one solid
  const out = []; for (const { role, kind, lo, make } of jobs.values()) {
    const base = floor(lo), l = make.flatMap(f => f(base)).filter(m => !m.isEmpty()); if (!l.length) continue; const m = l.length > 1 ? K.Manifold.union(l) : l[0]; if (m.isEmpty()) continue; out.push({ role, kind, base, foot: m.slice(base + 0.01).toPolygons(), ...K.mesh(m) });
  }
  return out;
}
