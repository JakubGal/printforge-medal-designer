// Flat faces out of a height field. A scan knows a roof as thousands of samples; here it becomes what it is in the street: a few planes that meet in straight ridges, and walls that stand upright.
//   1. pieces of one plane grow from the flattest spots, every cell goes to the piece it fits best, and small ones go to their neighbours
//   2. the borders between them become straight lines: a ridge runs where its two planes meet, a wall where its cells lie, a corner where its lines cross
//   3. every piece is one flat face, and between two that are not equally high stands a wall
// The borders are shared, so nothing gapes; where straight lines would cross each other, the border stays as the cells have it.
import { areas, tile } from './houses.js';
import { ringArea } from './geo.js';

const clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v, OFF = -1, FREE = -2;

/** Sums over samples, from which the plane that fits them best comes: z = a + p x + q y. */
class Fit {
  constructor() { this.n = this.x = this.y = this.z = this.xx = this.xy = this.yy = this.xz = this.yz = this.zz = 0; }
  add(x, y, z) { this.n++; this.x += x; this.y += y; this.z += z; this.xx += x * x; this.xy += x * y; this.yy += y * y; this.xz += x * z; this.yz += y * z; this.zz += z * z; }
  join(o) { for (const k of ['n', 'x', 'y', 'z', 'xx', 'xy', 'yy', 'xz', 'yz', 'zz']) this[k] += o[k]; return this; }
  /** e: how far the samples lie beside it in the mean. */
  plane() {
    const { n } = this, X = this.x / n, Y = this.y / n, Z = this.z / n, xx = this.xx - n * X * X + 1e-3, xy = this.xy - n * X * Y, yy = this.yy - n * Y * Y + 1e-3, xz = this.xz - n * X * Z, yz = this.yz - n * Y * Z, D = xx * yy - xy * xy; let p = (xz * yy - yz * xy) / D, q = (yz * xx - xz * xy) / D;
    if (!(D > 1e-9) || n < 3) p = q = 0; return { p, q, a: Z - p * X - q * Y, x: X, y: Y, z: Z, e: Math.sqrt(Math.max(0, this.zz - n * Z * Z - p * xz - q * yz) / n) };
  }
}

/** The heights without what is thinner than k cells, without crumbs that stand alone, and with little holes filled from their rims. */
function whole(z0, w, h, d, k) {
  const z = Float32Array.from(z0), n = w * h, seen = new Uint8Array(n), near = [1, -1, w, -w]; for (let i = 0; i < w; i++) z[i] = z[n - 1 - i] = NaN; for (let j = 0; j < h; j++) z[j * w] = z[j * w + w - 1] = NaN;
  // sums of cells that stand say at once whether a square of them is full
  const S = new Int32Array((w + 1) * (h + 1)), W = w + 1; let all = 0; const sums = keep => { for (let j = 0; j < h; j++) { let r = 0; for (let i = 0; i < w; i++) { r += keep(j * w + i) ? 1 : 0; S[(j + 1) * W + i + 1] = S[j * W + i + 1] + r; } } }, box = (i, j, a, b) => S[b * W + a] - S[j * W + a] - S[b * W + i] + S[j * W + i];
  sums(o => { if (z[o] !== z[o]) return false; all++; return true; }); const full = new Uint8Array(n); for (let j = 0; j + k <= h; j++) for (let i = 0; i + k <= w; i++) if (box(i, j, i + k, j + k) === k * k) full[j * w + i] = 1; sums(o => full[o]); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const o = j * w + i; if (z[o] === z[o] && !box(Math.max(0, i - k + 1), Math.max(0, j - k + 1), i + 1, j + 1)) z[o] = NaN; }
  for (let o = 0; o < n; o++) {
    if (seen[o]) continue; const on = z[o] === z[o], l = [o]; let rim = 0, high = 0, open = false; seen[o] = 1; for (let m = 0; m < l.length; m++) { const c = l[m], i = c % w; if (!on && (i < 1 || i > w - 2 || c < w || c >= n - w)) open = true; for (const s of near) { const q = c + s; if (q < 0 || q >= n || i === 0 && s === -1 || i === w - 1 && s === 1) continue; if ((z[q] === z[q]) !== on) { rim++; if (!on) high += z[q]; } else if (!seen[q]) { seen[q] = 1; l.push(q); } } }
    const area = l.length * d * d; if (on ? l.length < all * 0.3 && (area < 40 || 2 * area / (rim * d) < 1.8) : !open && area < 3) for (const c of l) z[c] = on ? NaN : high / rim;
  } return z;
}

/**
 * Which piece each cell belongs to: { L: a number for every cell, planes: [{ a, p, q, lo, hi }] by that number, in cells and metres, perched: what stands on the roofs }. z: heights, NaN where nothing stands; d: how wide a cell is, metres;
 * tol: how far samples of one plane lie apart; least: the smallest piece worth having, square metres; fine: what is smaller than that, in metres, cannot be shown
 */
export function parts({ w, h, d, z: z0 }, { tol = 0.16, least = 2.4, fine = 0 } = {}) {
  const z = whole(z0, w, h, d, clamp(Math.round(1.5 * fine / d), 2, 8));
  const n = w * h, L = new Int32Array(n).fill(OFF), E = new Float32Array(n).fill(1e9), P = new Float32Array(n), Q = new Float32Array(n), few = Math.max(6, Math.round(least / d / d)); for (let o = 0; o < n; o++) if (z[o] === z[o]) L[o] = FREE;
  const on = o => L[o] !== OFF, near = [1, -1, w, -w], around = [1, -1, w, -w, w + 1, w - 1, 1 - w, -w - 1];
  // the plane through each cell and its neighbours, and then for each cell the flattest one it belongs to: near a wall or a ridge that lies on one side
  const e0 = new Float32Array(n).fill(1e9), p0 = new Float32Array(n), q0 = new Float32Array(n); for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
    const o = j * w + i; let s = 0, sx = 0, sy = 0, ss = 0; const m = z[o]; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const v = z[o + b * w + a] - m; s += v; sx += a * v; sy += b * v; ss += v * v; } if (s !== s) continue; e0[o] = Math.sqrt(Math.max(0, ss - s * s / 9 - sx * sx / 6 - sy * sy / 6) / 9); p0[o] = sx / 6; q0[o] = sy / 6;
  }
  for (let o = 0; o < n; o++) if (on(o)) { let b = o; for (const k of around) if (e0[o + k] < e0[b]) b = o + k; E[o] = e0[b]; P[o] = p0[b]; Q[o] = q0[b]; }
  // pieces grow from the flattest cells
  const at = new Uint32Array(258), slot = o => Math.min(255, E[o] * 1000 | 0), order = []; for (let o = 0; o < n; o++) if (E[o] < 0.25) at[slot(o) + 1]++; for (let i = 1; i < 258; i++) at[i] += at[i - 1]; { const l = new Uint32Array(at[256]); for (let o = 0; o < n; o++) if (E[o] < 0.25) l[at[slot(o)]++] = o; order.push(l); }
  const fits = [], tried = new Uint8Array(n); for (const seed of order[0]) {
    if (L[seed] !== FREE || tried[seed]) continue; const id = fits.length, f = new Fit(), cells = [seed], x0 = seed % w, y0 = (seed - x0) / w; let g = { a: z[seed], p: P[seed], q: Q[seed] }, next = 12; L[seed] = id; f.add(0, 0, z[seed]);
    for (let k = 0; k < cells.length; k++) {
      const o = cells[k]; for (const s of near) { const c = o + s; if (L[c] !== FREE) continue; const x = c % w - x0, y = Math.floor(c / w) - y0, off = Math.abs(z[c] - g.a - g.p * x - g.q * y); if (off > tol * (1 + 0.6 * Math.hypot(g.p, g.q))) continue; const u = P[c] - g.p, v = Q[c] - g.q, t = d * (0.3 + 0.35 * Math.hypot(g.p, g.q) / d); if (E[c] < 0.12 && u * u + v * v > t * t) continue; L[c] = id; cells.push(c); f.add(x, y, z[c]); }
      if (cells.length >= next && k < cells.length - 1) { next = Math.ceil(cells.length * 1.5); g = f.plane(); }
    }
    if (cells.length < few) { for (const c of cells) L[c] = FREE; tried[seed] = 1; continue; } g = f.plane(); fits.push({ x0, y0, g, n: cells.length });
  }
  // two pieces side by side are one when one plane does for both: real roofs sag a little
  const unite = () => { const up = planes.map((_, i) => i), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }; F = planes.map(() => new Fit()); for (let o = 0; o < n; o++) if (L[o] >= 0) F[L[o]].add(o % w, Math.floor(o / w), z[o]); planes = F.map((f, i) => f.n ? f.plane() : planes[i]); for (let round = 0; round < 6; round++) {
    const seen = new Map(); for (let o = 0; o < n - w; o++) if (L[o] >= 0) for (const s of [1, w]) if (L[o + s] >= 0) { const a = root(L[o]), b = root(L[o + s]); if (a !== b) { const k = Math.min(a, b) * 1048576 + Math.max(a, b), e = seen.get(k); if (e) { e.c++; if (Math.abs(z[o] - z[o + s]) < 0.7) e.near++; } else seen.set(k, { a: Math.min(a, b), b: Math.max(a, b), c: 1, near: +(Math.abs(z[o] - z[o + s]) < 0.7) }); } }
    const list = []; for (const e of seen.values()) { if (e.c < 3 || e.near < e.c * 0.5) continue; const A = planes[e.a], B = planes[e.b], du = A.p - B.p, dv = A.q - B.q; if (Math.hypot(du, dv) > 0.24 * d) continue; const g = new Fit().join(F[e.a]).join(F[e.b]).plane(), off = q => Math.abs(g.a + g.p * q.x + g.q * q.y - q.z); if (g.e > Math.max(1.5 * tol, 1.2 * Math.max(A.e, B.e)) || off(A) > 2.6 * tol || off(B) > 2.6 * tol) continue; list.push([g.e - Math.max(A.e, B.e) * 0.5, e]); }
    if (!list.length) break; const used = new Set(); for (const [, e] of list.sort((p, q) => p[0] - q[0])) { if (used.has(e.a) || used.has(e.b)) continue; used.add(e.a); used.add(e.b); up[e.b] = e.a; F[e.a].join(F[e.b]); planes[e.a] = F[e.a].plane(); }
  } for (let o = 0; o < n; o++) if (L[o] >= 0) L[o] = root(L[o]); }; let F, planes = fits.map(f => ({ ...f.g, a: f.g.a - f.g.p * f.x0 - f.g.q * f.y0 })); unite();
  /** How badly a cell fits a piece, 0 to 3. */
  const cost = (o, l) => { const g = planes[l]; return Math.min(3, Math.abs(z[o] - g.a - g.p * (o % w) - g.q * Math.floor(o / w)) / tol); };
  // cells that nobody took go to a neighbour that they fit; heaps of those that fit none are pieces of their own if they are big enough: dormers, chimneys, parapets
  const fill = most => { let edge = []; for (let o = 0; o < n; o++) if (L[o] === FREE && near.some(s => L[o + s] >= 0)) edge.push(o); while (edge.length) { const more = []; for (const o of edge) { if (L[o] !== FREE) continue; let b = -1, c = most; for (const s of near) { const l = L[o + s]; if (l >= 0) { const v = cost(o, l); if (v < c) { c = v; b = l; } } } if (b < 0) continue; L[o] = b; for (const s of near) if (L[o + s] === FREE) more.push(o + s); } edge = more; } };
  const heaps = fn => { const seen = new Uint8Array(n); for (let o = 0; o < n; o++) if (on(o) && !seen[o]) { const l = [o]; seen[o] = 1; for (let k = 0; k < l.length; k++) for (const s of near) { const c = l[k] + s; if (!seen[c] && L[c] === L[o]) { seen[c] = 1; l.push(c); } } fn(l, L[o]); } };
  const thick = l => { const s = new Set(l); return l.some(o => s.has(o + 1) && s.has(o + w) && s.has(o + w + 1)); };
  fill(1.6); heaps((l, id) => {
    if (id !== FREE || l.length * d * d < Math.min(1.1, least * 0.45) || !thick(l)) return; const f = new Fit(); for (const o of l) f.add(o % w, Math.floor(o / w), z[o]); let g = f.plane(); if (Math.hypot(g.p, g.q) > 1.3 * d || g.e > 0.6) { const s = l.map(o => z[o]).sort((a, b) => a - b); g = { p: 0, q: 0, a: s[Math.floor(s.length * 0.6)], x: g.x, y: g.y, z: g.z, e: g.e }; } const k = planes.push(g) - 1; for (const o of l) L[o] = k;
  }); fill(9); for (let o = 0; o < n; o++) if (L[o] === FREE) L[o] = OFF;
  // every cell at a border asks itself where it belongs: to what it fits and to what is around it
  const vote = (rounds, weight) => { for (let r = 0; r < rounds; r++) { let moved = 0; for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
    const o = j * w + i, own = L[o]; if (own < 0) continue; let edge = false; for (const s of near) if (L[o + s] !== own) edge = true; if (!edge) continue; let best = own, c = 1e9; const tell = l => { let k = 0; for (let m = 0; m < 8; m++) if (L[o + around[m]] !== l) k += m < 4 ? 1 : 0.6; const v = cost(o, l) + weight * k; if (v < c - 1e-6) { c = v; best = l; } }; tell(own); for (const s of around) { const l = L[o + s]; if (l >= 0 && l !== own) tell(l); } if (best !== own) { L[o] = best; moved++; }
  } if (!moved) break; } };
  /** Small pieces, and strips along an edge that is hardly higher or lower, go to the neighbour that they fit best. */
  const sweep = least => { const todo = []; heaps((l, id) => { if (id < 0) return; let side = 0; for (const o of l) for (const s of near) if (L[o + s] !== id) side++; const thin = 2 * l.length * d / side < 1.3 && side * d > 9; if (l.length * d * d < least || !thick(l)) todo.push([l, 9]); else if (thin) todo.push([l, 1.1]); }); todo.sort((a, b) => a[0].length - b[0].length); for (const [l, most] of todo) {
    const own = L[l[0]], by = new Map(); for (const o of l) for (const s of near) { const q = L[o + s]; if (q >= 0 && q !== own) by.set(q, (by.get(q) || 0) + 1); } let best = OFF, c = 1e9, e = 1e9; for (const [q, m] of by) { let v = 0, u = 0; for (const o of l) { v += cost(o, q); const g = planes[q]; u += Math.abs(z[o] - g.a - g.p * (o % w) - g.q * Math.floor(o / w)); } v = v / l.length - m / l.length; if (v < c) { c = v; best = q; e = u / l.length; } } if (most > 8 || best >= 0 && e < most) for (const o of l) L[o] = best;
  } };
  /** Dormers, chimneys and turrets: small pieces on a roof become little bodies of their own, and the roof goes on below them. What has no clear shape goes. */
  const perch = () => {
    const list = [], who = new Int32Array(n).fill(-1), out = [], up = []; heaps((l, k) => { if (k < 0) return; for (const o of l) who[o] = list.length; up.push(list.length); list.push({ l, k, small: l.length * d * d < 10 }); });
    const root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }; for (let o = 0; o < n - w; o++) if (who[o] >= 0) for (const s of [1, w]) { const a = who[o], b = who[o + s]; if (b >= 0 && a !== b && list[a].small && list[b].small) up[root(b)] = root(a); }
    const heap = new Map(); list.forEach((q, i) => { if (q.small) { const r = root(i); heap.set(r, (heap.get(r) || []).concat(q.l)); } });
    for (const cells of heap.values()) {
      const m = cells.length, own = new Set(cells); if (m * d * d > 18) continue; const by = new Map(); let sides = 0, off = 0, X = 0, Y = 0; for (const o of cells) { X += o % w; Y += Math.floor(o / w); for (const s of near) if (!own.has(o + s)) { sides++; const l = L[o + s]; if (l < 0) off++; else by.set(l, (by.get(l) || 0) + 1); } } X /= m; Y /= m; if (off > sides * 0.6) continue;
      const lie = (l, x, y) => { const g = planes[l]; return g.a + g.p * x + g.q * y; }, over = [...by].filter(([l]) => { const v = cells.map(o => z[o] - lie(l, o % w, Math.floor(o / w))).sort((a, b) => a - b); return v[m >> 1] > 0.3; }).sort((a, b) => b[1] - a[1]); if (!over.length) { if (by.size) { const [l] = [...by].sort((a, b) => b[1] - a[1])[0]; if (m * d * d < 6) for (const o of cells) { L[o] = l; z[o] = lie(l, o % w, Math.floor(o / w)); } } continue; }
      const parent = over[0][0], roofs = over.filter(([l, c]) => c > sides * 0.12 && Math.abs(lie(l, X, Y) - lie(parent, X, Y)) < 1.5).map(q => q[0]), roof = (x, y) => Math.min(...roofs.map(l => lie(l, x, y))), g = planes[parent], k = Math.hypot(g.p, g.q), c = k > 0.1 * d ? g.p / k : 1, s = k > 0.1 * d ? g.q / k : 0;
      let uu = 0, vv = 0; const U = [], V = []; for (const o of cells) { const a = o % w - X, b = Math.floor(o / w) - Y, u = a * c + b * s, v = b * c - a * s; U.push(u); V.push(v); uu += u * u; vv += v * v; } let lu = Math.sqrt(12 * uu / m + 1), lv = Math.sqrt(12 * vv / m + 1); const Z = cells.map(o => z[o]), part = (l, q) => l.length ? l.sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(l.length * q))] : NaN, top = part(Z.slice(), 0.85), body = { x: X, y: Y, c, s, lu, lv, top, on: parent, roofs, k, kind: '' };
      if (m > lu * lv * 0.55 && Math.min(lu, lv) * d > Math.max(0.6, fine * 0.55)) {
        const back = part(Z.filter((_, i) => U[i] > lu * 0.25), 0.5) - roof(X + c * lu * 0.38, Y + s * lu * 0.38), wide = Math.max(lu, lv) * d, tall = part(Z.slice(), 0.97) - roof(X, Y);
        if (tall > Math.max(3.5, 1.4 * wide)) { const over = part(Z.slice(), 0.97), zs = Z.slice().sort((a, b) => b - a), half = zs[Math.floor(m * 0.62)]; body.kind = 'turret'; body.round = m * d * d > 5 && cells.filter((_, i) => Math.abs(U[i]) / lu + Math.abs(V[i]) / lv > 0.8).length < m * 0.035; body.top = over - half > 0.35 * wide ? half : over; body.tip = over - half > 0.35 * wide ? over + (over - half) * 0.15 : null; }
        else if (k < 0.12 * d || Math.max(lu, lv) * d < 2.6 && back > 0.45) body.kind = 'box';
        else { const mid = part(Z.filter((_, i) => Math.abs(V[i]) < lv / 6), 0.5), rim = part(Z.filter((_, i) => Math.abs(V[i]) > lv / 3), 0.5), t = clamp(3 * (mid - rim) / (lv * d), 0, 1.1); body.kind = 'dormer'; body.top = part(Z.filter((_, i) => Math.abs(V[i]) < lv / 6), 0.7); body.t = t > 0.3 && lv * d > 1.5 ? Math.max(0.5, t) : 0; if (body.t) body.top += body.t * lv * d / 12; }
        out.push(body);
      }
      for (const o of cells) { const x = o % w, y = Math.floor(o / w); let b = parent; for (const l of roofs) if (lie(l, x, y) < lie(b, x, y)) b = l; L[o] = b; z[o] = lie(b, x, y); }
    }
    // the dormers of one roof stand in a row and are one like the other
    const rows = new Map(); for (const q of out) if (q.kind === 'dormer') { if (!rows.has(q.on)) rows.set(q.on, []); rows.get(q.on).push(q); } for (const l of rows.values()) {
      for (const q of l) { q.f = q.x * q.c + q.y * q.s - q.lu / 2; q.v = q.y * q.c - q.x * q.s; } l.sort((a, b) => a.f - b.f); const todo = l.slice(); while (todo.length) { const a = todo.shift(), row = [a]; for (let i = todo.length - 1; i >= 0; i--) if (Math.abs(todo[i].f - a.f) * d < 1.3 && Math.abs(Math.log(todo[i].lv / a.lv)) < 0.4) row.push(...todo.splice(i, 1)); const mid = key => row.map(q => q[key]).sort((a, b) => a - b)[row.length >> 1], f = mid('f'), lv = mid('lv'), top = mid('top'), t = row.filter(q => q.t).length > row.length / 2 ? row.map(q => q.t).filter(Boolean).sort((a, b) => a - b)[row.filter(q => q.t).length >> 1] : 0; if (row.length > 1) for (const q of row) Object.assign(q, { f, lv, top, t }); }
    } return out;
  };
  vote(6, 0.45); sweep(least * 0.45); const perched = stems(true); perched.push(...perch()); unite(); vote(4, 0.45); slim();
  /** What stands above everything around it on a simple outline becomes one body: a rectangle, an octagon or a circle, and its roof has at each distance from the walls the height that was seen there. Towers, spires, domes, and whole small houses. */
  function stems(spires) {
    const out = [], X = o => o % w, Y = o => Math.floor(o / w), low = (l, q) => l[Math.min(l.length - 1, Math.floor(l.length * q))];
    /** The simple outline that covers these cells best: { x, y, c, s, a, b: half its sides, or R, form, fit: how much of both is common }. */
    const shape = cells => {
      const m = cells.length; let x = 0, y = 0; for (const o of cells) { x += X(o); y += Y(o); } x /= m; y /= m; const xs = cells.map(o => X(o) - x), ys = cells.map(o => Y(o) - y); let best = null;
      for (let i = 0; i < 30; i++) { const t = i * Math.PI / 60, c = Math.cos(t), s = Math.sin(t); let u1 = 1e9, u2 = -1e9, v1 = 1e9, v2 = -1e9, uu = 0, vv = 0; for (let k = 0; k < m; k++) { const u = xs[k] * c + ys[k] * s, v = ys[k] * c - xs[k] * s; if (u < u1) u1 = u; if (u > u2) u2 = u; if (v < v1) v1 = v; if (v > v2) v2 = v; uu += u * u; vv += v * v; } const q = (u2 - u1 + 1) * (v2 - v1 + 1) * (i ? 1 : 0.97); if (!best || q < best.q) best = { q, c, s, a: Math.sqrt(3 * uu / m + 0.25), b: Math.sqrt(3 * vv / m + 0.25) }; }
      let { c, s, a, b } = best; if (b > a) [a, b, c, s] = [b, a, -s, c]; const common = (form, R, area) => { const f = { x, y, c, s, a, b, R, form }; let k = 0; for (let i = 0; i < m; i++) if (depth(f, xs[i], ys[i]) >= 0) k++; return { ...f, fit: k / (m + area - k) }; };
      return [common('rect', b, 4 * a * b), common('oct', Math.sqrt(m / 3.3137), m), common('ball', Math.sqrt(m / Math.PI), m)].sort((p, q) => q.fit - p.fit)[0];
    }
    /** How far a place lies inside such an outline. */
    const depth = (f, x, y) => { const u = Math.abs(x * f.c + y * f.s), v = Math.abs(y * f.c - x * f.s); return f.form === 'rect' ? Math.min(f.a - u, f.b - v) : f.form === 'oct' ? f.R - Math.max(u, v, (u + v) * Math.SQRT1_2) : f.R - Math.hypot(x, y); };
    /** The height of its roof by the distance from the walls, read in the way that goes best with what was seen: { way, line: [[distance, height]], miss: metres in the mean, deep }. at: where its tip is */
    const crown = (cells, f, at) => {
      const tx = at ? at[0] - f.x : 0, ty = at ? at[1] - f.y : 0, tu = tx * f.c + ty * f.s, tv = ty * f.c - tx * f.s, { a, b, R } = f, m = cells.length, xs = cells.map(o => X(o) - f.x), ys = cells.map(o => Y(o) - f.y), us = xs.map((x, i) => x * f.c + ys[i] * f.s), vs = xs.map((x, i) => ys[i] * f.c - x * f.s);
      const ways = f.form !== 'rect' ? [['point', i => { const r = Math.hypot(xs[i], ys[i]); if (!at) return depth(f, xs[i], ys[i]); const q = Math.hypot(us[i] - tu, vs[i] - tv); return depth(f, xs[i], ys[i]) / Math.max(1e-6, depth(f, xs[i], ys[i]) + q) * R || r * 0; }, R]] : [a < 1.25 * b || at ? ['point', i => Math.min((a - us[i]) / (a - tu), (a + us[i]) / (a + tu), (b - vs[i]) / (b - tv), (b + vs[i]) / (b + tv)) * b, b] : ['hip', i => Math.min(a - Math.abs(us[i]), b - Math.abs(vs[i])), b], ['across', i => b - Math.abs(vs[i]), b], ['along', i => a - Math.abs(us[i]), a], ...a < 1.25 * b ? [['spire', i => b - Math.hypot(us[i] - tu, vs[i] - tv), b]] : []]; let pick = null;
      for (const [way, far, deep] of ways) {
        const k = clamp(Math.round(deep / 1.3), 3, 16), bins = Array.from({ length: k }, () => []), D = cells.map((_, i) => far(i)), mean = new Float64Array(k); for (let i = 0; i < m; i++) if (D[i] > 0.6) { const q = Math.min(k - 1, Math.floor(D[i] / deep * k)); bins[q].push(z[cells[i]]); mean[q] += D[i]; } bins.forEach((l, i) => { mean[i] = l.length ? mean[i] / l.length : (i + 0.5) / k * deep; }); const mid = bins.map(l => l.length ? low(l.sort((p, q) => p - q), 0.5) : NaN); for (let i = 0; i < k; i++) if (mid[i] !== mid[i]) mid[i] = mid[i - 1] ?? NaN; if (mid.some(v => v !== v)) continue; const line = mid.map((v, i) => [mean[i], v]), read = t => { let i = 1; while (i < k - 1 && line[i][0] < t) i++; const [p, u] = line[i - 1], [q, v] = line[i]; return u + (v - u) * clamp((t - p) / (q - p), -0.5, 1.5); }; let miss = 0, count = 0; for (let i = 0; i < m; i++) if (D[i] > 0.6) { miss += Math.min(2.5, Math.abs(z[cells[i]] - read(D[i]))); count++; } miss = miss / count * (way === 'spire' ? 1.1 : 1); if (!pick || miss < pick.miss) pick = { way, miss, line, deep };
      }
      if (!pick) return null; const all = cells.map(o => z[o]).sort((p, q) => p - q), rise = low(all, 0.97) - low(all, 0.1); if (pick.miss > 0.3 + 0.05 * rise + 0.5 * Math.max(0, rise / pick.deep - 1.2) - (m * d * d < 25 ? 0.1 : 0)) return null;
      // from the walls to the middle it only rises: what is higher at the rim is a parapet, and then the top is flat there
      const { line, deep } = pick; let P = line.map(q => q.slice()); const first = P[0][1] - clamp((P[1][1] - P[0][1]) / (P[1][0] - P[0][0]), 0, 2.5 * d) * P[0][0]; if (Math.max(...P.map(q => q[1])) < P[0][1] + 0.8) P = [[0, low(all, 0.6)], [deep, low(all, 0.6)]]; else { P = [[0, first], ...P]; const l = P.at(-1), k = P.at(-2), on = Math.max(0, (l[1] - k[1]) / (l[0] - k[0])), top = Math.max(all.at(-1), l[1]); P.push([deep, clamp(l[1] + on * (deep - l[0] + 0.5), top, top + Math.max(0.3, 0.35 * on))]); for (let i = 1; i < P.length; i++) P[i][1] = Math.max(P[i][1], P[i - 1][1]); }
      const tight = Math.max(0.28, fine * 0.35), keep = [0, P.length - 1], todo = [[0, P.length - 1]]; while (todo.length) { const [p, q] = todo.pop(); let v = tight, at = -1; for (let i = p + 1; i < q; i++) { const e = Math.abs(P[i][1] - P[p][1] - (P[q][1] - P[p][1]) * (P[i][0] - P[p][0]) / (P[q][0] - P[p][0])); if (e > v) { v = e; at = i; } } if (at > 0) { keep.push(at); todo.push([p, at], [at, q]); } } return { ...pick, line: keep.sort((p, q) => p - q).map(i => P[i]), tip: at || [f.x, f.y] };
    };
    const good = (f, m, slack = 0) => f.fit > 0.93 - slack - 1.6 / Math.sqrt(m) && (f.form !== 'rect' || f.b * 2 * d > Math.max(1.8, fine));
    /** Its cells go to the lower roofs beside it, as far as is needed so that no slit stays between them, and the rest becomes empty: it is a body of its own. */
    const clear = cells => {
      const own = new Set(cells), next = new Map(); let edge = []; for (const o of cells) for (const s of near) { const l = L[o + s]; if (!own.has(o + s) && l >= 0 && !next.has(o)) { next.set(o, l); edge.push(o); } } for (let r = 0; r < Math.max(3, Math.round(0.8 / d)); r++) { const more = []; for (const o of edge) for (const s of near) if (own.has(o + s) && !next.has(o + s)) { next.set(o + s, next.get(o)); more.push(o + s); } edge = more; }
      for (const o of cells) { const l = next.get(o); if (l === undefined) { L[o] = OFF; z[o] = NaN; } else { const g = planes[l]; L[o] = l; z[o] = clamp(g.a + g.p * X(o) + g.q * Y(o), g.lo ?? -1e9, g.hi ?? 1e9); } }
    };
    const rim = cells => { const own = new Set(cells); let sides = 0, free = 0, higher = 0; for (const o of cells) for (const s of near) { const q = o + s; if (own.has(q)) continue; sides++; if (L[q] < 0 || z[o] - z[q] > 1.4) free++; else if (z[o] - z[q] < -0.8) higher++; } return [free / sides, higher / sides]; };
    // what rises to one tip from all around is a spire or a dome, also where a ridge runs into it
    const tips = planes.map(() => null), fan = new Uint8Array(n); for (let o = 0; o < n; o++) if (L[o] >= 0) { const g = planes[L[o]], v = g.a + g.p * X(o) + g.q * Y(o), t = tips[L[o]]; if (!t) tips[L[o]] = { v, o, n: 1 }; else { t.n++; if (v > t.v) { t.v = v; t.o = o; } } }
    if (spires) for (const [t] of tips.map((t, i) => [t, i]).filter(([t, i]) => t && Math.hypot(planes[i].p, planes[i].q) > 0.35 * d).sort((a, b) => b[0].v - a[0].v)) {
      if (fan[t.o] || L[t.o] < 0) continue; let x0 = X(t.o), y0 = Y(t.o), l, some = true; for (let round = 0; round < 3 && some; round++) {
        const start = Math.round(y0) * w + Math.round(x0); if (!(L[start] >= 0) || fan[start]) { l = null; some = false; break; } l = [start]; const turns = new Uint32Array(8); fan[start] = 1; let A = 1e-6, B = 0, C = 1e-6, U = 0, V = 0; for (let k = 0; k < l.length && l.length * d * d < 420; k++) for (const s of near) {
          const q = l[k] + s; if (L[q] < 0 || fan[q]) continue; const x = X(q) - x0, y = Y(q) - y0, r = Math.hypot(x, y), g = planes[L[q]], m = Math.hypot(g.p, g.q); if (Math.abs(z[q] - z[l[k]]) > 1.6 + 1.3 * m) continue; if (r * d > 4 && m < 0.3 * d || r * d > 2 && m > 0.08 * d && -(g.p * x + g.q * y) < (round ? 0.68 : 0.5) * m * r || r * d > 2 && m < 0.08 * d && tips[L[q]].n * d * d > 6) continue; fan[q] = 1; l.push(q); if (r * d > 1.2) turns[Math.floor((Math.atan2(y, x) / Math.PI + 1) * 4) % 8]++; if (m > 0.3 * d) { const a = -g.q / m, b = g.p / m, e = a * x + b * y; A += a * a; B += a * b; C += b * b; U += a * e; V += b * e; }
        }
        some = l.length * d * d > 7 && turns.filter(v => v > 1).length > 5 + (round > 1 ? 1 : 0); if (!some || round > 1) break; for (const o of l) fan[o] = 0; const D = A * C - B * B; x0 += (U * C - V * B) / D; y0 += (V * A - U * B) / D; if (!(x0 > 1 && y0 > 1 && x0 < w - 2 && y0 < h - 2)) { some = false; l = null; }
      }
      if (!some) { if (l) for (const o of l) fan[o] = 0; continue; }
      // pieces that are mostly in it are in it with all their cells
      { const by = new Map(), far = Math.sqrt(l.length / Math.PI) * 1.6 + 1; for (const o of l) by.set(L[o], (by.get(L[o]) || 0) + 1); for (const [k, c] of by) if (c < tips[k].n * 0.55 || c === tips[k].n) by.delete(k); if (by.size) for (let j = Math.max(1, Math.floor(y0 - far)); j < Math.min(h - 1, y0 + far); j++) for (let i = Math.max(1, Math.floor(x0 - far)); i < Math.min(w - 1, x0 + far); i++) { const o = j * w + i; if (by.has(L[o]) && !fan[o]) { fan[o] = 1; l.push(o); } } }
      const f = shape(l), roof = good(f, l.length, 0.05) && rim(l)[1] < 0.25 ? crown(l, f, [x0, y0]) : null; if (!roof) { for (const o of l) fan[o] = 0; continue; }
      // a gallery or a parapet around it belongs to the tower as well
      const own = new Set(l), more = new Map(), eave = roof.line[0][1]; for (const o of l) for (const s of near) { const q = o + s; if (L[q] >= 0 && !own.has(q) && !more.has(L[q]) && tips[L[q]].n * d * d < Math.max(30, l.length * d * d) && Math.abs(z[q] - z[o]) < 2.5) more.set(L[q], []); }
      const reach = Math.sqrt(l.length / Math.PI) + 4 / d, ring = []; if (more.size) for (let j = Math.max(1, Math.floor(y0 - reach)); j < Math.min(h - 1, y0 + reach); j++) for (let i = Math.max(1, Math.floor(x0 - reach)); i < Math.min(w - 1, x0 + reach); i++) { const o = j * w + i; if (L[o] >= 0 && more.has(L[o]) && !own.has(o) && Math.abs(z[o] - eave) < 3) ring.push(o); }
      let foot = null; if (ring.length > l.length * 0.06) { const all = l.concat(ring), g = shape(all); if (good(g, all.length, 0.03) && rim(all)[1] < 0.25) { foot = { ...g, z: low(ring.map(o => z[o]).sort((a, b) => a - b), 0.6) }; for (const o of ring) { fan[o] = 1; l.push(o); } } }
      // crumbs of its walls that are left over go with it
      { const all = new Set(l); let edge = l; for (let r = 0; r * d < 2.5 && edge.length; r++) { const next = []; for (const o of edge) for (const s of near) { const q = o + s; if (L[q] >= 0 && !all.has(q) && tips[L[q]] && tips[L[q]].n * d * d < 10 && z[q] > eave - 6) { all.add(q); next.push(q); } } edge = next; } l = [...all]; }
      // where a roof goes on around it, it comes out of that roof
      const on = new Set(l), level = []; let sides = 0; for (const o of l) for (const s of near) if (!on.has(o + s)) { sides++; if (L[o + s] >= 0) level.push(z[o + s]); } let low0 = null; if (!foot && level.length > sides * 0.8) {
        level.sort((p, q) => p - q); const at = low(level, 0.5), [[, u], [t1, v], [t2, v2] = [0, 0]] = roof.line, k = Math.max((v - u) / t1, t2 ? (v2 - v) / (t2 - t1) : 0), more = k > 0 ? (u - at) / k : 9; if (at > u - Math.max(6, 2.5 * k) && level[0] > at - 6) { low0 = level[0]; if (more > 0.2 && more < 3) { f.a += more; f.b += more; f.R += more; roof.deep += more; roof.line = [[0, at], ...roof.line.slice(1).map(([p, q]) => [p + more, q])]; } }
      }
      out.push({ kind: 'stem', ...f, ...roof, foot, low: low0 }); clear(l);
    }
    if (spires) return out;
    // blocks: pieces that hang together without a step between them
    const up = planes.map((_, i) => i), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, seen = new Map(), heap = new Map(); for (let o = 0; o < n - w; o++) if (L[o] >= 0) for (const s of [1, w]) { const a = L[o], b = L[o + s]; if (b >= 0 && a !== b) { const k = Math.min(a, b) * 1048576 + Math.max(a, b), e = seen.get(k) || [0, 0]; e[0]++; if (Math.abs(z[o] - z[o + s]) < 1.1) e[1]++; seen.set(k, e); } } for (const [k, [c, m]] of seen) if (m * d > 1 && m > c * 0.55) up[root(k % 1048576)] = root(Math.floor(k / 1048576));
    for (let o = 0; o < n; o++) if (L[o] >= 0) { const r = root(L[o]), l = heap.get(r); if (l) l.push(o); else heap.set(r, [o]); }
    for (const l of heap.values()) { const m2 = l.length * d * d; if (m2 < 7 || m2 > 900 || l.length < 40) continue; const [free, higher] = rim(l); if (free < 0.8 || higher > 0.08) continue; const f = shape(l), roof = good(f, l.length) && crown(l, f); if (roof) { out.push({ kind: 'stem', ...f, ...roof, foot: null }); clear(l); } }
    return out;
  };
  /** A cell that is in no square of four of its own kind is a needle: it goes to a neighbour. */
  function slim() { for (let r = 0; r < 4; r++) { let some = false; for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
    const o = j * w + i, l = L[o]; if (l < 0) continue; const e = L[o + 1] === l, a = L[o - 1] === l, u = L[o + w] === l, v = L[o - w] === l; if (e && (u && L[o + w + 1] === l || v && L[o - w + 1] === l) || a && (u && L[o + w - 1] === l || v && L[o - w - 1] === l)) continue; let b = -1, c = 1e9; for (const s of near) { const q = L[o + s]; if (q < 0 || q === l) continue; let k = 0; for (const s of near) if (L[o + s] === q) k++; const v = cost(o, q) - k; if (v < c) { c = v; b = q; } } if (b >= 0) { L[o] = b; some = true; }
  } if (!some) break; } }
  // each piece hangs together, and its plane fits what it has now. Hardly any slope is none, and one that is nearly square to the walls is square to them
  const settle = () => { const list = []; heaps((l, id) => { if (id >= 0) list.push([l, planes[id]]); }); planes = list.map(([l, was], k) => {
    const f = new Fit(); let lo = 1e9, hi = -1e9; for (const o of l) { L[o] = k; const c = Math.abs(z[o] - was.a - was.p * (o % w) - was.q * Math.floor(o / w)); if (c < 2.5 * tol) f.add(o % w, Math.floor(o / w), z[o]); } let g = f.n > l.length * 0.4 && f.n > 8 ? f.plane() : was; const m = Math.hypot(g.p, g.q), mid = [g.x, g.y, g.a + g.p * g.x + g.q * g.y];
    const miss = g => { let v = 0; for (const o of l) v += Math.min(1, Math.abs(z[o] - g.a - g.p * (o % w) - g.q * Math.floor(o / w))); return v / l.length; }, as = (p, q) => ({ ...g, p, q, a: mid[2] - p * mid[0] - q * mid[1] }), t = Math.atan2(g.q, g.p), r = Math.round(t / Math.PI * 2) * Math.PI / 2, best = miss(g);
    for (const [ok, p, q] of [[m < 0.1 * d, 0, 0], [Math.abs(t - r) < 0.14, m * Math.round(Math.cos(r)), m * Math.round(Math.sin(r))]]) if (ok) { const u = as(p, q); if (miss(u) < best + 0.05) { g = u; break; } }
    for (const o of l) { const v = g.a + g.p * (o % w) + g.q * Math.floor(o / w); if (v < lo) lo = v; if (v > hi) hi = v; } return { ...g, lo, hi, n: l.length };
  }); }; settle(); perched.push(...stems(false)); slim(); settle();
  // where two planes meet in a ridge, a hip or a valley, the border is where they are equally high
  for (let round = 0; round < 3; round++) {
    const by = new Map(), z1 = (l, o) => { const g = planes[l]; return g.a + g.p * (o % w) + g.q * Math.floor(o / w); }; for (let o = 0; o < n - w; o++) if (L[o] >= 0) for (const s of [1, w]) { const a = L[o], b = L[o + s]; if (b >= 0 && a !== b) { const k = Math.min(a, b) * 1048576 + Math.max(a, b); let e = by.get(k); if (!e) by.set(k, e = { a: Math.min(a, b), b: Math.max(a, b), off: [], out: 0 }); e.off.push(Math.abs(z1(a, o) - z1(b, o))); // which of the two is higher beyond the border says whether it is a ridge or a valley
      const A = o - 2 * s, B = o + 3 * s; if (L[A] === a) e.out += Math.sign(z1(b, A) - z1(a, A)); if (L[B] === b) e.out += Math.sign(z1(a, B) - z1(b, B)); } }
    const folds = new Map(); for (const [k, e] of by) { e.off.sort((p, q) => p - q); if (e.off[e.off.length >> 1] < 0.55 && e.out && Math.hypot(planes[e.a].p - planes[e.b].p, planes[e.a].q - planes[e.b].q) > 0.1 * d) folds.set(k, Math.sign(e.out)); }
    for (let r = 0; r < 3; r++) { let moved = 0; for (let o = w; o < n - w; o++) { const a = L[o]; if (a < 0) continue; for (const s of near) { const b = L[o + s]; if (b < 0 || b === a) continue; const f = folds.get(Math.min(a, b) * 1048576 + Math.max(a, b)); const e = f && (z1(a, o) - z1(b, o)) * f; if (e > 1e-3 && e < 0.9) { L[o] = b; moved++; break; } } } if (!moved) break; }
    slim(); sweep(least * 0.45); settle();
  }
  // no piece touches itself, or another, only in a corner
  for (let round = 0; round < 20; round++) { let some = false; for (let j = 1; j < h; j++) for (let i = 1; i < w; i++) { const d0 = j * w + i, c = d0 - 1, b = d0 - w, a = b - 1; for (const [p, q, r, s] of [[a, d0, b, c], [b, c, a, d0]]) if (L[p] === L[q] && L[r] !== L[p] && L[s] !== L[p]) { const t = L[r] === OFF || L[s] !== OFF && L[p] !== OFF && cost(r, L[p]) < cost(s, L[p]) ? r : s; if (L[p] === OFF) { L[p] = L[r] !== OFF ? L[r] : L[s]; } else L[t] = L[p]; some = true; } } if (!some) break; }
  return { L, planes, perched };
}

/** Straight lines through a border of cell corners: [{ x, y, c, s, l }] with the corners between them, as long as no point lies more than tol beside. What steps back by less than `fine` cells does not step at all, and what steps does so squarely. */
function straight(P, closed, tol, fine = 0) {
  const n = closed ? P.length - 1 : P.length, off = (p, a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return l ? Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l : Math.hypot(p[0] - a[0], p[1] - a[1]); }; let from = 0, keys = [0, n - 1];
  if (closed) { for (let i = 1; i < n; i++) if (P[i][0] + P[i][1] * 0.37 < P[from][0] + P[from][1] * 0.37) from = i; let e = 1; const o = P[from]; for (let i = 1; i < n; i++) { const p = P[(from + i) % n], q = P[(from + e) % n]; if (Math.hypot(p[0] - o[0], p[1] - o[1]) > Math.hypot(q[0] - o[0], q[1] - o[1])) e = i; } keys = [0, e, n]; }
  const Q = k => P[(from + k) % n], todo = keys.slice(1).map((b, i) => [keys[i], b]); while (todo.length) { const [a, b] = todo.pop(); let m = -1, v = tol; for (let k = a + 1; k < b; k++) { const q = off(Q(k), Q(a), Q(b)); if (q > v) { v = q; m = k; } } if (m > 0) { keys.push(m); todo.push([a, m], [m, b]); } } keys.sort((a, b) => a - b);
  // the middles of the steps lie on the wall, their corners beside it. A line can have several stretches of the border, with steps between them that nobody sees
  const fit = list => { let X = 0, Y = 0, XX = 0, XY = 0, YY = 0, m = 0; for (const [a, b] of list) { m += b - a; for (let k = a; k < b; k++) { const p = Q(k), q = Q(k + 1), x = (p[0] + q[0]) / 2, y = (p[1] + q[1]) / 2; X += x; Y += y; XX += x * x; XY += x * y; YY += y * y; } } X /= m; Y /= m; const p = Q(list[0][0]), q = Q(list.at(-1)[1]), l = Math.hypot(q[0] - p[0], q[1] - p[1]); let t = m > 2 ? Math.atan2(2 * (XY / m - X * Y), XX / m - X * X - YY / m + Y * Y) / 2 : Math.atan2(q[1] - p[1], q[0] - p[0]);
    const g = Math.round(t / Math.PI * 2) * Math.PI / 2, e = Math.abs(t - g); if (e < 0.1 && Math.sin(e) * l < Math.max(1.6, fine) || e < 0.2 && Math.sin(e) * l < 1.6) t = g; if (Math.cos(t) * (q[0] - p[0]) + Math.sin(t) * (q[1] - p[1]) < 0) t += Math.PI; return { x: X, y: Y, c: Math.cos(t), s: Math.sin(t), l, list, a: list[0][0], b: list.at(-1)[1] }; };
  let lines = keys.slice(1).map((b, i) => fit([[keys[i], b]])); const turn = (p, q) => Math.abs(p.c * q.s - p.s * q.c), same = (p, q) => p.c * q.c + p.s * q.s > 0, beside = (l, p) => Math.abs((p[1] - l.y) * l.c - (p[0] - l.x) * l.s);
  if (fine > 1) for (let guard = 0; guard < 400; guard++) {
    // the smallest step first: a short line between two that run on in the same direction
    let best = null, least = fine; const m = lines.length; if (m < (closed ? 5 : 3)) break; for (let i = 0; i < m; i++) { if (!closed && (i < 1 || i > m - 2)) continue; const p = lines[(i + m - 1) % m], j = lines[i], q = lines[(i + 1) % m]; if (closed && (i < 1 || i > m - 2) || !same(p, q) || turn(p, q) > 0.26 || j.l > Math.max(p.l, q.l) * 1.2) continue; const big = p.l > q.l ? p : q, k = p.l > q.l ? q : p, v = beside(big, [(Q(k.a)[0] + Q(k.b)[0]) / 2, (Q(k.a)[1] + Q(k.b)[1]) / 2]); if (v < least) { least = v; best = i; } }
    if (best !== null) { const p = lines[best - 1], q = lines[best + 1]; lines.splice(best - 1, 3, fit(p.l > 4 * q.l ? [...p.list, [q.b, q.b]] : q.l > 4 * p.l ? [[p.a, p.a], ...q.list] : [...p.list, ...q.list])); continue; }
    // and two that hardly turn are one
    for (let i = 0; i + 1 < m; i++) { const p = lines[i], q = lines[i + 1]; if (!same(p, q) || turn(p, q) > 0.2) continue; const u = fit([...p.list, ...q.list]); let v = 0; for (const [a, b] of u.list) for (let k = a; k <= b; k += Math.max(1, b - a >> 3)) v = Math.max(v, beside(u, Q(k))); if (v < Math.max(tol, fine * 0.6)) { lines.splice(i, 2, u); best = i; break; } } if (best === null) break;
  }
  // a short one between two that run on is square to them
  for (let i = 0; i < lines.length; i++) { const p = lines[i ? i - 1 : closed ? lines.length - 1 : 0], j = lines[i], q = lines[i + 1 < lines.length ? i + 1 : closed ? 0 : i]; if (p === j || q === j || j.l > Math.min(p.l, q.l) || turn(p, q) > 0.2) continue; const big = p.l > q.l ? p : q; if (turn(big, j) < 0.7) continue; const k = big.c * j.s - big.s * j.c > 0 ? 1 : -1; j.c = -big.s * k; j.s = big.c * k; }
  return { lines, at: [...lines.map(l => Q(l.a)), Q(lines.at(-1).b)] };
}
const onto = (l, p) => { const q = (p[1] - l.y) * l.c - (p[0] - l.x) * l.s; return [p[0] + q * l.s, p[1] - q * l.c]; };
const cross = (p, q) => { const D = p.c * q.s - p.s * q.c; if (Math.abs(D) < 0.2) return null; const u = ((q.x - p.x) * q.s - (q.y - p.y) * q.c) / D; return [p.x + u * p.c, p.y + u * p.s]; };
/** The corner between two lines near the point k. */
const corner = (p, q, k, far) => { const x = cross(p, q); return x && Math.hypot(x[0] - k[0], x[1] - k[1]) < far ? x : p.l > q.l ? onto(p, k) : onto(q, k); };

/**
 * The height field of surface.js as a closed solid of flat faces down to `floor`, around the middle at x, y: { pos, tri, faces: how many pieces }, or null when it cannot be done.
 * F: { w, h, d, x0, y0, c, s, z }: z in metres, NaN where nothing stands; tol, least: see parts(); fine: what is smaller than that, in metres, need not be seen
 */
export function planar(F, { x: x1 = 0, y: y1 = 0, floor = 0, tol = 0.16, least = 2.4, fine = 0 } = {}) {
  const { w, h, d, x0, y0, c, s } = F, { L, planes, perched } = parts(F, { tol, least, fine }), W = w + 1, wave = clamp(fine / d, 1.1, 5); for (const g of planes) floor = Math.min(floor, g.lo - 1.4); const lab = (i, j) => i < 0 || j < 0 || i >= w || j >= h ? OFF : L[j * w + i];
  // borders: from cell corner to cell corner, the piece on the left and the one on the right
  const flat = new Uint8Array(W * (h + 1)), up = new Uint8Array(W * (h + 1)), many = new Uint8Array(W * (h + 1)); for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) { const o = j * W + i, a = lab(i, j); if (i < w && a !== lab(i, j - 1)) { flat[o] = 1; many[o]++; many[o + 1]++; } if (j < h && a !== lab(i - 1, j)) { up[o] = 1; many[o]++; many[o + W]++; } }
  const chains = [], used = [new Uint8Array(flat.length), new Uint8Array(flat.length)], go = (o, way) => { const i = o % W, j = (o - i) / W; return way === 0 ? flat[o] && !used[0][o] ? { on: [0, o], to: o + 1, l: lab(i, j), r: lab(i, j - 1) } : null : way === 1 ? up[o] && !used[1][o] ? { on: [1, o], to: o + W, l: lab(i - 1, j), r: lab(i, j) } : null : way === 2 ? i && flat[o - 1] && !used[0][o - 1] ? { on: [0, o - 1], to: o - 1, l: lab(i - 1, j - 1), r: lab(i - 1, j) } : null : j && up[o - W] && !used[1][o - W] ? { on: [1, o - W], to: o - W, l: lab(i, j - 1), r: lab(i - 1, j - 1) } : null; };
  const follow = (o, way) => { let e = go(o, way); if (!e) return; const { l, r } = e, pts = [o]; let at = o; while (e) { used[e.on[0]][e.on[1]] = 1; at = e.to; pts.push(at); if (many[at] !== 2 || at === o) break; e = null; for (let k = 0; k < 4 && !e; k++) { const q = go(at, k); if (q && q.l === l && q.r === r) e = q; } } chains.push({ l, r, pts, closed: at === o && many[o] === 2 }); };
  for (let o = 0; o < many.length; o++) if (many[o] > 2) for (let k = 0; k < 4; k++) follow(o, k); for (let o = 0; o < many.length; o++) if (many[o] === 2) for (let k = 0; k < 4; k++) follow(o, k);
  // cell corners lie half a cell beside the middles
  const xy = o => [o % W - 0.5, Math.floor(o / W) - 0.5], high = (l, p) => { const g = planes[l]; return clamp(g.a + g.p * p[0] + g.q * p[1], g.lo - 0.35, g.hi + 0.35); };
  for (const q of chains) {
    q.P = q.pts.map(xy); if (q.l < 0 || q.r < 0) continue; const A = planes[q.l], B = planes[q.r], u = A.p - B.p, v = A.q - B.q, m = Math.hypot(u, v); if (m < 0.1 * d) continue; const off = p => (A.a - B.a + u * p[0] + v * p[1]) / m, list = q.P.map(p => Math.abs(off(p))).sort((a, b) => a - b); if (list[Math.floor(list.length * 0.8)] > 1.6) continue;
    const p = q.P[q.P.length >> 1], k = off(p), t = q.P.at(-1), f = q.P[0]; let cc = -v / m, ss = u / m; if (cc * (t[0] - f[0]) + ss * (t[1] - f[1]) < 0) { cc = -cc; ss = -ss; } q.fold = { x: p[0] - k * u / m, y: p[1] - k * v / m, c: cc, s: ss, l: 14 };
  }
  const at = new Map(), joints = new Map(); for (const q of chains) { q.wild = 0; if (!q.closed) for (const [o, k] of [[q.pts[0], 0], [q.pts.at(-1), 1]]) { if (!joints.has(o)) joints.set(o, []); joints.get(o).push([q, k]); } }
  for (let round = 0; ; round++) {
    // 2. straight borders, and joints where they cross. wild: from 1, when a border keeps close to its cells, to 3, when it stays exactly as they have it
    for (const q of chains) if (q.was !== q.wild) { q.was = q.wild; const ends = [q.P[0], q.P.at(-1)]; q.line = q.wild > 2 ? { lines: [], at: q.P } : q.fold && !q.closed && q.wild < 2 ? { lines: q.wild ? [] : [q.fold], at: ends } : straight(q.P, q.closed, q.wild ? 0.75 : 1.05, q.wild ? 0 : fine / d); if (q.wild > 1) q.line.lines = []; }
    at.clear(); for (const [o, l] of joints) {
      const p = xy(o); if (l.some(([q]) => q.wild)) { at.set(o, p); continue; } let a = 0.12, b = 0, e = 0.12, u = 0, v = 0; for (const [q, k] of l) { const t = k ? q.line.lines.at(-1) : q.line.lines[0], m = Math.min(14, t.l) ** 1.3 * (q.fold ? 0.7 : 1), nx = -t.s, ny = t.c, r = (t.x - p[0]) * nx + (t.y - p[1]) * ny; a += m * nx * nx; b += m * nx * ny; e += m * ny * ny; u += m * nx * r; v += m * ny * r; }
      const D = a * e - b * b; let dx = (u * e - v * b) / D, dy = (v * a - u * b) / D; const m = Math.hypot(dx, dy); if (m > wave + 1.5) { dx *= 0.4 / m; dy *= 0.4 / m; } at.set(o, [p[0] + dx, p[1] + dy]);
    }
    for (const q of chains) { const { lines: l, at: k } = q.line, far = q.wild ? 1.2 : wave + 1.5; if (!l.length) { q.out = k; continue; } q.out = k.map((p, i) => q.closed ? i === k.length - 1 ? null : corner(l[(i + l.length - 1) % l.length], l[i], p, far) : i && i < k.length - 1 ? corner(l[i - 1], l[i], p, far) : at.get(i ? q.pts.at(-1) : q.pts[0])).filter(Boolean); if (q.closed) q.out.push(q.out[0]); }
    // where two of them cross, both go back towards the cells
    const bad = crossing(chains); if (!bad.size) break; let some = false; for (const q of bad) if (q.wild < 3) { q.wild++; some = true; } if (!some || round > 40) return null;
  }
  // 3. points with all their heights
  const spots = [], known = new Map(), spot = (p, key) => { let i = key === undefined ? undefined : known.get(key); if (i === undefined) { i = spots.push({ p, by: new Map(), z: null, ids: null }) - 1; if (key !== undefined) known.set(key, i); } return i; };
  for (const q of chains) { q.ids = q.out.map((p, i) => i === 0 || i === q.out.length - 1 ? spot(p, q.closed ? undefined : i ? q.pts.at(-1) : q.pts[0]) : spot(p)); if (q.closed) q.ids[q.ids.length - 1] = q.ids[0]; for (const i of q.ids) for (const l of [q.l, q.r]) spots[i].by.set(l, l < 0 ? floor : high(l, spots[i].p)); }
  const size = l => l < 0 ? 0 : planes[l].n; for (const t of spots) stack(t, size);
  // a wall whose top crosses its foot ends where they meet
  for (const q of chains) { const ids = [q.ids[0]]; for (let i = 0; i + 1 < q.ids.length; i++) { const A = spots[q.ids[i]], B = spots[q.ids[i + 1]], a = A.lev.get(q.l) - A.lev.get(q.r), b = B.lev.get(q.l) - B.lev.get(q.r); if (a * b < 0) { const e = A.z[A.lev.get(q.l)] - A.z[A.lev.get(q.r)], f = B.z[B.lev.get(q.l)] - B.z[B.lev.get(q.r)], t = e / (e - f), p = [A.p[0] + (B.p[0] - A.p[0]) * t, A.p[1] + (B.p[1] - A.p[1]) * t], v = A.z[A.lev.get(q.l)] * (1 - t) + B.z[B.lev.get(q.l)] * t, k = spot(p); spots[k].by.set(q.l, v); spots[k].by.set(q.r, v); stack(spots[k], size); ids.push(k); } ids.push(q.ids[i + 1]); } q.ids = ids; }
  const pos = [], tri = [], id = (i, lev) => { const t = spots[i]; t.ids ||= []; if (t.ids[lev] === undefined) { const a = x0 + t.p[0] * d, b = y0 + t.p[1] * d; pos.push(a * c - b * s - x1, a * s + b * c - y1, t.z[lev]); t.ids[lev] = pos.length / 3 - 1; } return t.ids[lev]; };
  /** The rings of a piece, or of everything that stands: borders one after the other with it on their left. */
  const loops = has => { const next = new Map(), out = []; for (const q of chains) { const a = has(q.l), b = has(q.r); if (a === b) continue; const ids = a ? q.ids : q.ids.slice().reverse(); if (ids[0] === ids.at(-1)) out.push(ids.slice(0, -1)); else { if (next.has(ids[0])) return null; next.set(ids[0], ids); } } while (next.size) { const [k, first] = next.entries().next().value, ring = []; let l = first; next.delete(k); for (;;) { ring.push(...l.slice(0, -1)); const e = l.at(-1); if (e === k) break; l = next.get(e); if (!l) return null; next.delete(e); } out.push(ring); } return out; };
  const face = (has, lev, down) => { const l = loops(has); if (!l) return false; const pts = spots.map(t => t.p); try { for (const a of areas(l.filter(r => r.length > 2), pts)) { const t = tile(a); for (let i = 0; i < t.length; i += 3) { const [u, v, m] = [t[i], t[i + 1], t[i + 2]].map(k => id(k, lev(k))); if (down) tri.push(u, m, v); else tri.push(u, v, m); } } } catch { return false; } return true; };
  for (let k = 0; k < planes.length; k++) if (!face(l => l === k, i => spots[i].lev.get(k), false)) return null; if (!face(l => l >= 0, () => 0, true)) return null;
  for (const q of chains) for (let i = 0; i + 1 < q.ids.length; i++) {
    let a = q.ids[i], b = q.ids[i + 1], [A, B] = [spots[a], spots[b]], hi = q.l, lo = q.r; const dif = (A.lev.get(hi) - A.lev.get(lo)) || (B.lev.get(hi) - B.lev.get(lo)); if (!dif) continue; if (dif < 0) { [a, b, A, B, hi, lo] = [b, a, B, A, lo, hi]; }
    const run = (k, S) => { const l = []; for (let e = S.lev.get(lo); e <= S.lev.get(hi); e++) l.push(id(k, e)); return l; }, l = run(a, A), r = run(b, B); let m = 0, k = 0; while (m + 1 < l.length || k + 1 < r.length) if (k + 1 === r.length || m + 1 < l.length && pos[l[m + 1] * 3 + 2] <= pos[r[k + 1] * 3 + 2]) { tri.push(l[m], r[k], l[m + 1]); m++; } else { tri.push(l[m], r[k], r[k + 1]); k++; }
  }
  // what stands on the roofs: each a closed body that reaches a little into them
  const lift = (x, y) => { const i = Math.round(x), j = Math.round(y), l = lab(i, j); if (!(l >= 0)) return floor; const g = planes[l]; return g.a + g.p * x + g.q * y; }, put = (x, y, z) => { const a = x0 + x * d, b = y0 + y * d; pos.push(a * c - b * s - x1, a * s + b * c - y1, z); return pos.length / 3 - 1; };
  /** Rings of points one above the other or one behind the other, closed at both ends; tip: a point instead of the last end. */
  const loft = (rings, tip) => { const R = rings.map(r => r.map(p => put(...p))), n = R[0].length, T = []; for (let i = 0; i + 1 < R.length; i++) for (let k = 0; k < n; k++) { const m = (k + 1) % n; T.push([R[i][k], R[i][m], R[i + 1][m]], [R[i][k], R[i + 1][m], R[i + 1][k]]); } const a = R[0], b = R.at(-1); for (let k = 1; k + 1 < n; k++) T.push([a[0], a[k + 1], a[k]]); if (tip) { const q = put(...tip); for (let k = 0; k < n; k++) T.push([b[k], b[(k + 1) % n], q]); } else for (let k = 1; k + 1 < n; k++) T.push([b[0], b[k], b[k + 1]]);
    let v = 0; const P = i => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]; for (const t of T) { const [p, q, r] = t.map(P); v += p[0] * (q[1] * r[2] - q[2] * r[1]) - p[1] * (q[0] * r[2] - q[2] * r[0]) + p[2] * (q[0] * r[1] - q[1] * r[0]); } for (const t of T) if (v > 0) tri.push(...t); else tri.push(t[0], t[2], t[1]); };
  for (const q of perched) if (q.kind === 'stem') {
    const { line, way, foot } = q, flat = line.at(-1)[1] - line[0][1] < 0.1, z0 = line[0][1], round = R => clamp(Math.round(2 * Math.PI * R * d / Math.max(0.8, 1.2 * fine) / 4) * 4, 16, 48), at = (f, u, v, z) => [f.x + u * f.c - v * f.s, f.y + u * f.s + v * f.c, z];
    const circle = (f, r, z, k) => Array.from({ length: k }, (_, i) => { const e = (i + 0.5) / k * 2 * Math.PI, g = r * (k === 8 ? 1 / Math.cos(Math.PI / k) : 1 + (1 / Math.cos(Math.PI / k) - 1) / 2); return at(f, Math.cos(e) * g, Math.sin(e) * g, z); }), box = (f, a, b, z) => [at(f, -a, -b, z), at(f, a, -b, z), at(f, a, b, z), at(f, -a, b, z)], outline = (f, z) => f.form === 'rect' ? box(f, f.a, f.b, z) : circle(f, f.R, z, f.form === 'oct' ? 8 : round(f.R)), tip = [q.x, q.y, line.at(-1)[1]], to = (ring, t, z) => ring.map(p => [p[0] + (tip[0] - p[0]) * t, p[1] + (tip[1] - p[1]) * t, z]);
    if (foot) loft([outline(foot, floor), outline(foot, foot.z)]); const base = foot ? Math.min(foot.z, z0) - 0.8 : q.low != null ? q.low - 0.8 : floor;
    if (way === 'across' || way === 'along') { const [l, m] = way === 'across' ? [q.a, q.b] : [q.b, q.a], side = u => [[0, base], [m, base], ...line.map(([t, z]) => [m - t, z]), ...line.slice(0, -1).reverse().map(([t, z]) => [t - m, z]), [-m, base]].map(([v, z]) => way === 'across' ? at(q, u, v, z) : at(q, -v, u, z)); loft([side(-l), side(l)]); }
    else if (flat) loft([outline(q, base), outline(q, z0)]);
    else if (way === 'hip') loft([outline(q, base), ...line.map(([t, z]) => box(q, Math.max(q.a - t, 0.02), Math.max(q.b - t, 0.02), z))]);
    else if (way === 'spire') { if (!foot) loft([outline(q, base), outline(q, z0)]); loft([circle(q, q.b * 0.985, (foot ? Math.min(foot.z, z0) : z0) - 0.8, 8), circle(q, q.b * 0.985, z0, 8), ...line.slice(1, -1).map(([t, z]) => circle(q, q.b - t, z, 8))], tip); }
    else { const ring = outline(q, z0); loft([outline(q, base), ring, ...line.slice(1, -1).map(([t, z]) => to(ring, t / q.deep, z))], tip); }
  } else {
    if (perched.some(o => { if (o.kind !== 'stem') return false; const x = q.x - o.x, y = q.y - o.y, f = o.foot || o, e = 1.4 / d; return Math.abs(x * f.c + y * f.s) < (f.form === 'rect' ? f.a : f.R) + e && Math.abs(y * f.c - x * f.s) < (f.form === 'rect' ? f.b : f.R) + e; })) continue; const small = Math.max(fine, 0.7) / d, at = (u, v) => [q.x + u * q.c - v * q.s, q.y + u * q.s + v * q.c]; if (q.kind === 'dormer') {
      const lv = Math.max(q.lv, small * 1.25), g = planes[lab(Math.round(q.x), Math.round(q.y))]; if (!g || g.p * q.c + g.q * q.s < 0.1 * d) continue; if (q.f !== undefined) { const m = q.x * q.c + q.y * q.s, e = q.f + q.lu / 2 - m; q.x += e * q.c; q.y += e * q.s; }
      const high = (u, v) => { const [x, y] = at(u, v); return g.a + g.p * x + g.q * y; }, slope = g.p * q.c + g.q * q.s; let f = -q.lu / 2, k = 0; const good = () => [-0.5, 0, 0.5].every(v => { const p = at(f - 0.9, v * lv); return lift(...p) > high(f - 0.9, v * lv) - 1.2; }); while (!good() && k++ < 3 / d) f += 0.5; const foot = Math.min(high(f, -lv / 2), high(f, lv / 2)), top = q.top, eave = Math.max(foot + 0.5, top - q.t * lv * d / 2); if (top < foot + 0.7) continue;
      const long = Math.min((top - foot) / slope + 0.5 / d, 14 / d), low = foot - 0.6, side = u => (q.t && top - eave > 0.15 ? [[-lv / 2, low], [lv / 2, low], [lv / 2, eave], [0, top], [-lv / 2, eave]] : [[-lv / 2, low], [lv / 2, low], [lv / 2, top], [-lv / 2, top]]).map(([v, z]) => [...at(u, v), z]); loft([side(f), side(f + long)]); continue;
    }
    const lu = Math.max(q.lu, small), lv = Math.max(q.lv, small), n = q.round ? 8 : 4, ring = (k, z) => Array.from({ length: n }, (_, i) => { const a = (i + 0.5) / n * 2 * Math.PI, r = 0.5 / Math.cos(Math.PI / n) * k; return [...at(Math.cos(a) * r * lu, Math.sin(a) * r * lv), z]; }), rest = () => Math.min(...ring(1.15, 0).map(p => lift(p[0], p[1]))); let foot = rest(); const under = planes[lab(Math.round(q.x), Math.round(q.y))], level = under ? under.a + under.p * q.x + under.q * q.y : foot; if (foot < level - 2) { const from = [q.x, q.y]; let ok = false; for (let r = 1; r * d < 1.7 && !ok; r++) for (let i = 0; i < 8 && !ok; i++) { q.x = from[0] + r * Math.cos(i * Math.PI / 4); q.y = from[1] + r * Math.sin(i * Math.PI / 4); if (rest() > level - 2) ok = true; } if (!ok) [q.x, q.y] = from; foot = rest(); if (!ok && (q.kind === 'box' || q.lu * q.lv * d * d < 9)) continue; } const base = foot <= floor ? floor : foot - 0.6; if (q.top < foot + 0.4) continue; loft([ring(1, base), ring(1, q.top)], q.tip ? [q.x, q.y, q.tip] : null);
  }
  // every side has its other side, or it is no solid
  const sides = new Map(), N = pos.length / 3; for (let i = 0; i < tri.length; i += 3) for (let k = 0; k < 3; k++) { const a = tri[i + k], b = tri[i + (k + 1) % 3], key = a < b ? a * N + b : b * N + a; sides.set(key, (sides.get(key) || 0) + (a < b ? 1 : -1)); } for (const v of sides.values()) if (v) return null;
  return { pos: new Float32Array(pos), tri: new Uint32Array(tri), faces: planes.length, perched: perched.length, raw: chains.filter(q => q.wild).length, chains: chains.length };
}

/** The heights at a spot from the ground up: those that are nearly the same become one. */
function stack(t, size) {
  const l = [...t.by].sort((a, b) => a[1] - b[1]); t.z = []; t.lev = new Map(); for (let i = 0; i < l.length;) { let k = i + 1; while (k < l.length && l[k][0] >= 0 && l[i][0] >= 0 && l[k][1] - l[k - 1][1] < 0.3) k++; const m = l.slice(i, k), z = m.reduce((a, q) => size(q[0]) > size(a[0]) ? q : a)[1]; for (const [q] of m) t.lev.set(q, t.z.length); t.z.push(z); i = k; }
}

/** Borders that cross or touch another one, or themselves, anywhere but in their common ends. */
function crossing(chains) {
  const S = [], bad = new Set(), cells = new Map(), g = 4; for (const q of chains) for (let i = 0; i + 1 < q.out.length; i++) { const a = q.out[i], b = q.out[i + 1]; if (a[0] === b[0] && a[1] === b[1]) { if (q.out.length > 2) bad.add(q); continue; } const k = S.push([a, b, q]) - 1; for (let v = Math.floor(Math.min(a[1], b[1]) / g); v <= Math.floor(Math.max(a[1], b[1]) / g); v++) for (let u = Math.floor(Math.min(a[0], b[0]) / g); u <= Math.floor(Math.max(a[0], b[0]) / g); u++) { const o = v * 65536 + u, l = cells.get(o); if (l) l.push(k); else cells.set(o, [k]); } }
  const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), same = (a, b) => a[0] === b[0] && a[1] === b[1]; for (const l of cells.values()) for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
    const [a, b, p] = S[l[i]], [e, f, q] = S[l[j]]; if (bad.has(p) && bad.has(q)) continue; if (Math.max(a[0], b[0]) < Math.min(e[0], f[0]) || Math.max(e[0], f[0]) < Math.min(a[0], b[0]) || Math.max(a[1], b[1]) < Math.min(e[1], f[1]) || Math.max(e[1], f[1]) < Math.min(a[1], b[1])) continue;
    const m = same(a, e) || same(a, f) ? a : same(b, e) || same(b, f) ? b : null; let hit; if (m) { const u = same(m, a) ? b : a, v = same(m, e) ? f : e; hit = same(u, v) ? true : Math.abs(side(m, u, v)) < 1e-6 && (u[0] - m[0]) * (v[0] - m[0]) + (u[1] - m[1]) * (v[1] - m[1]) > 0; } else hit = side(a, b, e) * side(a, b, f) <= 0 && side(e, f, a) * side(e, f, b) <= 0; if (hit) { bad.add(p); bad.add(q); }
  }
  // a ring that lost its inside
  for (const q of chains) if (q.closed && q.wild < 3 && !(Math.abs(ringArea(q.out.slice(0, -1))) > 1)) bad.add(q); return bad;
}
