// The hand of the painter: where each stroke of a brush goes on a printed map. Nothing is drawn here; ui/brush.js puts the strokes on the map, and the painting plan counts them.
import { blur } from './raster.js';

/** Numbers that look thrown but are always the same for the same map. */
export function dice(seed) { let h = seed >>> 0 || 1; return () => { h = h + 0x6d2b79f5 | 0; let t = Math.imul(h ^ h >>> 15, 1 | h); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const step = (a, b, v) => { const f = Math.max(0, Math.min(1, (v - a) / (b - a))); return f * f * (3 - 2 * f); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** Soft hills between 0 and 1, some mm wide. */
export function clouds(seed) {
  const roll = dice(seed), T = Float32Array.from({ length: 4096 }, roll), at = (i, j) => T[(i * 73 + j * 1571) & 4095]; const one = (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, f = a * a * (3 - 2 * a), g = b * b * (3 - 2 * b); return (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g; };
  return (x, y, size) => one(x / size, y / size) * 0.65 + one(x / size * 2.3 + 11, y / size * 2.3 + 5) * 0.35;
}

/** What the painter sees of the land. grid: { nx, ny, g, x0, y0, Z } in mm, map: { W, H, px, x0, y0, data }: the number of a part for every small square. */
export class Land {
  constructor({ grid, map, parts, names = [] }) {
    const { nx, ny, g, Z } = grid, n = nx * ny; Object.assign(this, { ...grid, n, map, parts });
    const z = this.z = Float32Array.from(Z), soft = this.soft = blur(z, nx, ny, 1.3 / g), wide = blur(z, nx, ny, 3.2 / g), far = blur(z, nx, ny, 9 / g);
    let lo = Infinity, hi = -Infinity; const some = []; for (let i = 0; i < n; i += 5) if (this.inside(i)) some.push(z[i]); some.sort((a, b) => a - b); lo = some[some.length * 0.01 | 0] ?? 0; hi = some[Math.min(some.length - 1, some.length * 0.997 | 0)] ?? 1; this.lo = lo; this.hi = Math.max(hi, lo + 0.5);
    const gx = this.gx = new Float32Array(n), gy = this.gy = new Float32Array(n), t = this.t = new Float32Array(n), lean = this.lean = new Float32Array(n), fine = this.fine = new Float32Array(n), ridge = this.ridge = new Float32Array(n), crest = this.crest = new Float32Array(n);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const o = j * nx + i, l = i ? o - 1 : o, r = i < nx - 1 ? o + 1 : o, d = j ? o - nx : o, u = j < ny - 1 ? o + nx : o; gx[o] = (soft[r] - soft[l]) / ((r - l) * g || 1); gy[o] = (soft[u] - soft[d]) / ((u - d) / nx * g || 1); lean[o] = Math.hypot(gx[o], gy[o]); t[o] = (z[o] - this.lo) / (this.hi - this.lo); fine[o] = z[o] - soft[o]; ridge[o] = soft[o] - wide[o]; crest[o] = wide[o] - far[o]; }
    // on nearly flat ground a stroke follows the wide shape of the land, or strokes would cross each other like cloth
    const vx = this.vx = new Float32Array(n), vy = this.vy = new Float32Array(n); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const o = j * nx + i, l = i ? o - 1 : o, r = i < nx - 1 ? o + 1 : o, d = j ? o - nx : o, u = j < ny - 1 ? o + nx : o, k = step(0.12, 0.5, lean[o]), a = (far[r] - far[l]) / ((r - l) * g || 1), b = (far[u] - far[d]) / ((u - d) / nx * g || 1); vx[o] = gx[o] * k + a * (1 - k); vy[o] = gy[o] * k + b * (1 - k); }
    const size = a => { let s = 0, c = 0; for (let i = 0; i < n; i += 3) { s += a[i] * a[i]; c++; } return Math.sqrt(s / c) || 1; }; for (const a of [fine, ridge, crest]) { const k = 1 / Math.max(size(a), 1e-3); for (let i = 0; i < n; i++) a[i] = clamp(a[i] * k, -3, 3); }
    this.seen = clouds(77); this.role = new Uint8Array(n); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) this.role[j * nx + i] = this.partAt(this.x0 + i * g, this.y0 + j * g);
    this.quiet = this.near(names);
  }
  /** How close to the names on the map a place is, 0 to 1: there the painter leaves the plastic bare, or nobody could read them. meshes: [{ pos, tri }]. */
  near(meshes, wide = 1.5) {
    const { nx, ny, g, x0, y0, n } = this, a = new Float32Array(n); if (!meshes.length) return a; const put = (x, y) => { const i = Math.round((x - x0) / g), j = Math.round((y - y0) / g); if (i >= 0 && j >= 0 && i < nx && j < ny) a[j * nx + i] = 1; };
    for (const { pos: P, tri: I } of meshes) for (let t = 0; t < I.length; t += 3) { const [u, v, w] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3], m = Math.min(12, Math.ceil(Math.max(Math.hypot(P[u] - P[v], P[u + 1] - P[v + 1]), Math.hypot(P[w] - P[v], P[w + 1] - P[v + 1]), Math.hypot(P[u] - P[w], P[u + 1] - P[w + 1])) / g)) || 1; for (let p = 0; p <= m; p++) for (let q = 0; p + q <= m; q++) { const b = p / m, c = q / m, e = 1 - b - c; put(P[u] * e + P[v] * b + P[w] * c, P[u + 1] * e + P[v + 1] * b + P[w + 1] * c); } }
    const b = blur(a, nx, ny, wide / g); for (let i = 0; i < n; i++) b[i] = step(0.03, 0.22, b[i]); return b;
  }
  /** mm from the nearest place where test(i) is not true, up to `most`. */
  away(test, most = 30) {
    const { nx, ny, g, n } = this, D = new Float32Array(n), k = Math.SQRT2 * g; for (let i = 0; i < n; i++) D[i] = test(i) ? most : 0;
    for (let j = 0; j < ny; j++) for (let i = 0, o = j * nx; i < nx; i++, o++) { if (!D[o]) continue; let d = D[o]; if (i) d = Math.min(d, D[o - 1] + g); if (j) { d = Math.min(d, D[o - nx] + g); if (i) d = Math.min(d, D[o - nx - 1] + k); if (i < nx - 1) d = Math.min(d, D[o - nx + 1] + k); } D[o] = d; }
    for (let j = ny - 1; j >= 0; j--) for (let i = nx - 1, o = j * nx + i; i >= 0; i--, o--) { if (!D[o]) continue; let d = D[o]; if (i < nx - 1) d = Math.min(d, D[o + 1] + g); if (j < ny - 1) { d = Math.min(d, D[o + nx] + g); if (i) d = Math.min(d, D[o + nx - 1] + k); if (i < nx - 1) d = Math.min(d, D[o + nx + 1] + k); } D[o] = d; } return D;
  }
  /** Which way a river runs: along its banks, also in its middle, between two bridges and where the map ends. test(i): water. Gives (x, y) => [u, v], or null where it runs nowhere, like in the middle of a round lake. */
  flow(test, bridge = 2.6, wide = 4.5) {
    const { nx, ny, g, n } = this, W = this.away(i => !test(i), bridge + 1), E = this.away(i => !this.role[i] || W[i] < bridge, bridge + 30), T = [0, 1, 2].map(() => new Float32Array(n));
    for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const o = j * nx + i; if (!this.role[o] || E[o] < bridge * 0.6) continue; const x = E[o + 1] - E[o - 1], y = E[o + nx] - E[o - nx]; T[0][o] = x * x - y * y; T[1][o] = 2 * x * y; T[2][o] = x * x + y * y; }
    const [a, b, c] = T.map(q => blur(q, nx, ny, wide / g)); return (x, y) => { const o = this.cell(x, y), l = Math.hypot(a[o], b[o]); if (l < 1e-6 || l < 0.25 * c[o]) return null; const t = Math.atan2(b[o], a[o]) / 2 + Math.PI / 2; return [Math.cos(t), Math.sin(t)]; };
  }
  /** Lines along which a field has the value `at`, as lists of points in mm. */
  contour(A, at) {
    const { nx, ny, g, x0, y0 } = this, next = new Map(), out = [], E = (o, v) => o * 2 + v, P = new Map(), pt = (e, a, b, va, vb) => { if (!P.has(e)) { const f = (at - va) / (vb - va); P.set(e, [x0 + (a % nx + (b % nx - a % nx) * f) * g, y0 + ((a / nx | 0) + ((b / nx | 0) - (a / nx | 0)) * f) * g]); } return e; };
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const o = j * nx + i, a = A[o], b = A[o + 1], c = A[o + nx + 1], d = A[o + nx], k = (a > at ? 1 : 0) | (b > at ? 2 : 0) | (c > at ? 4 : 0) | (d > at ? 8 : 0); if (!k || k === 15) continue; const s = () => pt(E(o, 0), o, o + 1, a, b), e = () => pt(E(o + 1, 1), o + 1, o + nx + 1, b, c), t = () => pt(E(o + nx, 0), o + nx, o + nx + 1, d, c), w = () => pt(E(o, 1), o, o + nx, a, d), go = (p, q) => { next.set(p, q); };
      switch (k) { case 1: go(s(), w()); break; case 2: go(e(), s()); break; case 3: go(e(), w()); break; case 4: go(t(), e()); break; case 5: go(s(), w()); go(t(), e()); break; case 6: go(t(), s()); break; case 7: go(t(), w()); break; case 8: go(w(), t()); break; case 9: go(s(), t()); break; case 10: go(w(), t()); go(e(), s()); break; case 11: go(e(), t()); break; case 12: go(w(), e()); break; case 13: go(s(), e()); break; case 14: go(w(), s()); break; }
    }
    const ends = new Set(next.values()), run = p => { const l = []; let q = p; while (q !== undefined && P.has(q)) { l.push(P.get(q)); const r = next.get(q); next.delete(q); q = r; if (q === p) { l.push(P.get(p)); break; } } if (l.length > 2) out.push(l); }; for (const p of [...next.keys()]) if (!ends.has(p) && next.has(p)) run(p); for (const p of [...next.keys()]) if (next.has(p)) run(p); return out;
  }
  /** Lines along the ridges, the strongest first: [[x, y, strength], ...]. */
  ridges({ scale = 2.2, from = 0.9, stop = 0.35, long = 5, apart = 2.2, where = () => 1 } = {}) {
    const { nx, ny, g, n, x0, y0 } = this, z = blur(this.z, nx, ny, scale / g), K = new Float32Array(n), ax = new Float32Array(n), ay = new Float32Array(n);
    for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const o = j * nx + i, xx = z[o + 1] + z[o - 1] - 2 * z[o], yy = z[o + nx] + z[o - nx] - 2 * z[o], xy = (z[o + nx + 1] + z[o - nx - 1] - z[o + nx - 1] - z[o - nx + 1]) / 4, m = (xx + yy) / 2, r = Math.hypot((xx - yy) / 2, xy), lo = m - r; K[o] = lo < 0 && this.role[o] ? -lo / (g * g) : 0; const a = Math.atan2(2 * xy, xx - yy) / 2; ax[o] = Math.cos(a); ay[o] = Math.sin(a); }      // along the ridge: the way it bends least
    let sum = 0, c = 0; for (let i = 0; i < n; i += 3) if (K[i] > 0) { sum += K[i]; c++; } const k = 1 / (sum / (c || 1) * 2.4 || 1), seeds = []; for (let i = 0; i < n; i++) { K[i] = Math.min(3, K[i] * k) * where(i); if (K[i] > from) seeds.push(i); } seeds.sort((a, b) => K[b] - K[a]);
    const used = new Uint8Array(n), R = Math.ceil(apart / g), out = [], ds = Math.max(0.5, g), mark = P => { for (const [x, y] of P) { const u = Math.round((x - x0) / g), v = Math.round((y - y0) / g); for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) if (a * a + b * b <= R * R && u + a >= 0 && v + b >= 0 && u + a < nx && v + b < ny) used[(v + b) * nx + u + a] = 1; } };
    for (const s of seeds) {
      if (used[s] || out.length > 900) continue; const go = sign => { const P = []; let x = x0 + (s % nx) * g, y = y0 + (s / nx | 0) * g, px = 0, py = 0; for (let e = 0; e < 400; e++) { const o = this.cell(x, y); let a = ax[o], b = ay[o]; if (e ? a * px + b * py < 0 : sign < 0) { a = -a; b = -b; } if (e) { a = a * 0.5 + px * 0.5; b = b * 0.5 + py * 0.5; const l = Math.hypot(a, b) || 1; a /= l; b /= l; } px = a; py = b; x += a * ds; y += b * ds; let best = 0, bx = x, by = y; for (const q of [-0.8, -0.4, 0, 0.4, 0.8]) { const u = x - b * q, v = y + a * q; if (!this.on(u, v)) continue; const w = this.at(K, u, v) - Math.abs(q) * 0.03; if (w > best) { best = w; bx = u; by = v; } } if (best < stop || used[this.cell(bx, by)]) break; x = x * 0.6 + bx * 0.4; y = y * 0.6 + by * 0.4; P.push([x, y, best]); } return P; };
      const P = [...go(-1).reverse(), [x0 + (s % nx) * g, y0 + (s / nx | 0) * g, K[s]], ...go(1)]; if ((P.length - 1) * ds < long) continue; mark(P); out.push(P);
    } return out;
  }
  inside(i) { return this.partAt(this.x0 + (i % this.nx) * this.g, this.y0 + (i / this.nx | 0) * this.g) > 0; }
  partAt(x, y) { const m = this.map, i = Math.floor((x - m.x0) / m.px), j = Math.floor((y - m.y0) / m.px); return i < 0 || j < 0 || i >= m.W || j >= m.H ? 0 : m.data[j * m.W + i]; }
  cell(x, y) { return clamp(Math.round((y - this.y0) / this.g), 0, this.ny - 1) * this.nx + clamp(Math.round((x - this.x0) / this.g), 0, this.nx - 1); }
  /** A field between its points. */
  at(a, x, y) { const u = clamp((x - this.x0) / this.g, 0, this.nx - 1.001), v = clamp((y - this.y0) / this.g, 0, this.ny - 1.001), i = u | 0, j = v | 0, f = u - i, h = v - j, o = j * this.nx + i; return (a[o] * (1 - f) + a[o + 1] * f) * (1 - h) + (a[o + this.nx] * (1 - f) + a[o + this.nx + 1] * f) * h; }
  on(x, y) { return x > this.x0 && y > this.y0 && x < this.x0 + (this.nx - 1) * this.g && y < this.y0 + (this.ny - 1) * this.g; }
}

/** A smooth line through points, with a point about every ds mm. */
export function smooth(P, ds = 0.6, rounds = 2) {
  const out = [P[0]]; let d = 0; for (let i = 1; i < P.length; i++) { const [x0, y0] = P[i - 1], [x1, y1] = P[i], l = Math.hypot(x1 - x0, y1 - y0); let s = ds - d; for (; s <= l; s += ds) out.push([x0 + (x1 - x0) * s / l, y0 + (y1 - y0) * s / l]); d = l - (s - ds); } out.push(P.at(-1));
  for (let r = 0; r < rounds; r++) for (let i = 1; i < out.length - 1; i++) out[i] = [(out[i - 1][0] + out[i][0] * 2 + out[i + 1][0]) / 4, (out[i - 1][1] + out[i][1] * 2 + out[i + 1][1]) / 4]; return out;
}
export const KIND = { bristle: 0, pen: 1, dab: 2, soft: 3 };
const HEAD = 16;      // numbers of a stroke: where its points begin, how many, how long and how wide it is in mm, kind, paint, second paint, how much of it, load, dry, cover, seed, light, relief, wet, how thick the paint stands

/** The strokes of a painting, one after the other as a person would paint them. */
export class Sheet {
  constructor() { this.heads = []; this.pts = []; this.layers = []; }
  /** P: [[x, y, pressure = 1], ...] in mm. */
  stroke(P, { w = 1, kind = 'bristle', paint = 0, other = paint, mix = 0, load = 1, dry = 0, cover = 1, seed = Math.random(), light = 0, relief = 0.5, wet = 0, fat = 0 } = {}) {
    let l = 0; for (let i = 1; i < P.length; i++) l += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (P.length < 2 || !(l > 0)) return 0; this.heads.push(this.pts.length / 3, P.length, l, w, KIND[kind], paint, other, mix, load, dry, cover, seed, light, relief, wet, fat); for (const p of P) this.pts.push(p[0], p[1], p[2] ?? 1); return l;
  }
  get count() { return this.heads.length / HEAD; }
  /** Begins a layer: one paint with one brush. name: what it does, for the plan. */
  layer(o) { const l = { ...o, from: this.count, count: 0, mm: 0 }; this.layers.push(l); this.now = l; return l; }
  end() { const l = this.now; l.count = this.count - l.from; let mm = 0, area = 0; for (let i = l.from; i < this.count; i++) { mm += this.heads[i * HEAD + 2]; area += this.heads[i * HEAD + 2] * this.heads[i * HEAD + 3]; } l.mm = mm; l.area = area; return l; }
}
Sheet.HEAD = HEAD;

/** Which way a stroke goes on the land, as [x, y] of length 1. */
export const WAYS = {
  down: (L, x, y) => { const a = L.at(L.vx, x, y), b = L.at(L.vy, x, y), l = Math.hypot(a, b) || 1; return [-a / l, -b / l]; },
  level: (L, x, y) => { const a = L.at(L.vx, x, y), b = L.at(L.vy, x, y), l = Math.hypot(a, b) || 1; return [-b / l, a / l]; },
};
export const turned = (way, deg) => { const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180); return (L, x, y) => { const [a, b] = (WAYS[way] || way)(L, x, y); return [a * c - b * s, a * s + b * c]; }; };
export const straight = deg => { const v = [Math.cos(deg * Math.PI / 180), Math.sin(deg * Math.PI / 180)]; return () => v; };

/**
 * Covers a part of the land with strokes. want(i, x, y): how much paint this place wants, 0 to 1. gap: mm between two strokes. w, long: [from, to] in mm. way: see WAYS. from: 'start' the stroke begins at its place, 'middle' it goes both ways.
 * tint(i, x, y): how much of the second paint. A stroke ends where less than `stop` is wanted. over: no stroke begins where so many lie already, because nobody paints the same place again and again; 0: a nearly dry brush goes over it as often as it likes.
 */
export function cover(S, L, roll, { want, gap = 3, w = [2, 4], long = [8, 16], way = 'down', from = 'middle', stop = 0.28, sway = 0.12, tint = null, choose = null, thick = null, taper = 0, swell = false, order = 'low', most = 40000, vary = 0.1, fat = 0, over = 0, ...o }) {
  const seeds = [], dir = WAYS[way] || way, X1 = L.x0 + (L.nx - 1) * L.g, Y1 = L.y0 + (L.ny - 1) * L.g; let row = 0;
  for (let y = L.y0; y < Y1; y += gap * 0.87) { row++; for (let x = L.x0 + (row % 2) * gap / 2; x < X1; x += gap) { const px = x + (roll() - 0.5) * gap * 0.9, py = y + (roll() - 0.5) * gap * 0.9; if (!L.on(px, py)) { roll(); continue; } const i = L.cell(px, py), q = L.role[i] ? want(i, px, py) : 0; if (roll() < q) seeds.push([px, py, q, i, (order === 'low' ? L.t[i] : order === 'high' ? -L.t[i] : 0) + roll() * (order ? 0.35 : 1)]); } }
  const lies = over ? new Uint8Array(L.n) : null, by = over ? new Uint32Array(L.n) : null, lay = (P, W, k) => { const r = Math.max(0, W * 0.40 / L.g - 0.3), m = Math.ceil(r); for (const [x, y] of P) { const a = Math.round((x - L.x0) / L.g), b = Math.round((y - L.y0) / L.g); for (let v = -m; v <= m; v++) for (let u = -m; u <= m; u++) { const i = a + u, j = b + v; if (u * u + v * v > r * r + 0.1 || i < 0 || j < 0 || i >= L.nx || j >= L.ny) continue; const c = j * L.nx + i; if (by[c] !== k) { by[c] = k; if (lies[c] < 250) lies[c]++; } } } };
  seeds.sort((a, b) => a[4] - b[4]); const every = Math.max(1, seeds.length / most);
  for (let k = 0; k < seeds.length; k += every) {
    const [sx, sy, q, i] = seeds[k | 0]; if (lies && lies[i] >= over) continue; const W = w[0] + (w[1] - w[0]) * roll(), len = (long[0] + (long[1] - long[0]) * roll()) * (0.55 + 0.45 * q), ds = clamp(len / 7, 0.35, 2.5), bent = (roll() - 0.5) * sway * 2;
    const walk = (sign, far) => { const P = []; let x = sx, y = sy, px = 0, py = 0; for (let s = ds; s <= far + 1e-6; s += ds) { let [a, b] = dir(L, x, y); a *= sign; b *= sign; if (px * a + py * b < 0) { a = -a; b = -b; } if (px || py) { a = a * 0.6 + px * 0.4; b = b * 0.6 + py * 0.4; const l = Math.hypot(a, b) || 1; a /= l; b /= l; } const c = a - b * bent, d = b + a * bent; px = a; py = b; x += c * ds; y += d * ds; if (!L.on(x, y)) break; const j = L.cell(x, y); if (!L.role[j] || want(j, x, y) < stop) break; P.push([x, y]); } return P; };
    const P = from === 'start' ? [[sx, sy], ...walk(1, len)] : [...walk(-1, len / 2).reverse(), [sx, sy], ...walk(1, len / 2)]; if (P.length < 2) continue; if (lies) lay(P, W, (k | 0) + 1);
    const own = choose && choose(i, sx, sy), m = P.length - 1; if (swell) P.forEach((p, k) => { p[2] = 0.12 + 0.88 * Math.sin(Math.PI * (k + 0.3) / (m + 0.6)) ** 0.7; }); if (taper) P.forEach((p, k) => { p[2] = 1 - (1 - taper) * (k / m); });
    S.stroke(P, { ...o, ...(own ? { paint: own[0], other: own[1] } : {}), w: W * (thick ? thick(i) : 1), mix: own ? own[2] : tint ? clamp(tint(i, sx, sy) + (roll() - 0.5) * 0.25, 0, 1) : o.mix || 0, seed: roll(), light: (roll() - 0.5) * vary, dry: o.kind === 'pen' ? o.dry || 0 : clamp((o.dry || 0) + (roll() - 0.5) * 0.12, 0, 1), fat });
  }
}
