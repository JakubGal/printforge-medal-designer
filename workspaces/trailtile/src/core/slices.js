// What the printer really lays down: the solids of the print file cut into layers, and every layer into lines, the way a slicer
// does it (Bambu Studio with its standard settings is the model). Only lines that can be seen from outside are kept.
// Everything is in mm. Runs in a worker and in Node; whole ranges of layers can be made side by side.

/** Line widths and number of walls of the two nozzles, as in the standard settings of the slicer. */
export const LINES = { 0.4: { w: 0.42, inner: 0.45, loops: 2 }, 0.2: { w: 0.22, inner: 0.22, loops: 4 } };
/** Kinds of lines: the outer wall, inner walls, filled tops, the thin line that closes a gap, and what is only seen while the print grows. */
export const WALL = 0, INNER = 1, TOP = 2, GAP = 3, INSIDE = 6;
/** Two lines that lie side by side overlap a little, because their sides are round. */
export const spacing = (w, h) => w - h * (1 - Math.PI / 4);

/** The upper edges of all layers up to a height. The first layer of the fine nozzle is thinner than the others. */
export function levels(top, h, { floor = 0, first = h < 0.15 && h > 0.1 ? 0.1 : h } = {}) { const z = [floor + first]; while (z[z.length - 1] + h / 2 < top - 1e-4) z.push(+(floor + first + z.length * h).toFixed(4)); return Float32Array.from(z); }

/** An array of numbers that grows by itself. */
class Pile { constructor(T = Float32Array, n = 1024) { this.a = new T(n); this.n = 0; } room(k) { if (this.n + k > this.a.length) { const b = new this.a.constructor(Math.max(this.a.length * 2, this.n + k)); b.set(this.a.subarray(0, this.n)); this.a = b; } } put(v) { if (this.n === this.a.length) this.room(1); this.a[this.n++] = v; } clear() { this.n = 0; } done() { return this.a.slice(0, this.n); } }

/**
 * Cuts closed meshes at many heights. parts: [{pos, tri}], cuts: rising heights. at(k) gives the outlines of every part at cut k as
 * [[x0, y0, x1, y1, …], …] with the solid on their left. Asking for the cuts in rising order is quickest.
 */
export function cutter(parts, cuts, tol = 0.01) {
  const N = cuts.length, all = parts.map(({ pos, tri }) => {
    const n = tri.length / 3, first = new Int32Array(n), last = new Int32Array(n), count = new Uint32Array(N + 2), step = N > 1 ? (cuts[N - 1] - cuts[0]) / (N - 1) : 1;
    const from = z => { let k = Math.max(0, Math.min(N, Math.ceil((z - cuts[0]) / step))); while (k > 0 && cuts[k - 1] > z) k--; while (k < N && cuts[k] <= z) k++; return k; };      // the first cut above z
    for (let t = 0; t < n; t++) { const a = pos[tri[t * 3] * 3 + 2], b = pos[tri[t * 3 + 1] * 3 + 2], c = pos[tri[t * 3 + 2] * 3 + 2], lo = from(Math.min(a, b, c)), hi = from(Math.max(a, b, c)) - 1; first[t] = lo; last[t] = hi; count[hi < lo ? N + 1 : lo + 1]++; }
    for (let k = 1; k <= N; k++) count[k] += count[k - 1]; const order = new Uint32Array(count[N]), put = count.slice(); for (let t = 0; t < n; t++) if (last[t] >= first[t]) order[put[first[t]]++] = t; return { pos, tri, last, first, from: count, order, on: new Uint32Array(0), n: 0, next: -1 };
  });
  let P = new Float64Array(8192), ends = new Int32Array(16384), head = new Int32Array(8192), chain = new Int32Array(4096);
  const cut = (m, k) => {
    const { pos, tri, last, first, from, order } = m; if (m.next !== k) { let c = 0; m.on = new Uint32Array(1024); for (let i = 0; i < from[Math.min(k, N)]; i++) { const t = order[i]; if (last[t] >= k) { if (c === m.on.length) { const b = new Uint32Array(c * 2); b.set(m.on); m.on = b; } m.on[c++] = t; } } m.n = c; }      // everything that began lower down and is still there
    const more = from[k + 1] - from[k]; if (m.n + more > m.on.length) { const b = new Uint32Array((m.n + more) * 2); b.set(m.on.subarray(0, m.n)); m.on = b; } for (let i = from[k]; i < from[k + 1]; i++) m.on[m.n++] = order[i]; m.next = k + 1;
    const n = m.n, z = cuts[k]; if (!n) return []; if (P.length < n * 2) { P = new Float64Array(n * 3); ends = new Int32Array(n * 6); chain = new Int32Array(n * 2); } let bits = 1024; while (bits < n * 2) bits *= 2; if (head.length < bits) head = new Int32Array(bits); head.fill(-1, 0, bits); const mask = bits - 1, key = (a, b) => (Math.imul(a, 73856093) ^ Math.imul(b, 19349663)) >>> 7 & mask;
    // every triangle gives one piece, from the edge that goes down through the cut to the edge that comes up; a corner counts as above from the cut on, so no piece is ever lost
    let s = 0, keep = 0; for (let i = 0; i < n; i++) {
      const t = m.on[i]; const o = t * 3; let d0 = 0, d1 = 0, u0 = 0, u1 = 0; for (let e = 0; e < 3; e++) { const a = tri[o + e], b = tri[o + (e + 1) % 3], fa = pos[a * 3 + 2] >= z, fb = pos[b * 3 + 2] >= z; if (fa && !fb) { d0 = a < b ? a : b; d1 = a < b ? b : a; } else if (!fa && fb) { u0 = a < b ? a : b; u1 = a < b ? b : a; } }
      const g = (z - pos[d0 * 3 + 2]) / (pos[d1 * 3 + 2] - pos[d0 * 3 + 2]); P[s * 2] = pos[d0 * 3] + (pos[d1 * 3] - pos[d0 * 3]) * g; P[s * 2 + 1] = pos[d0 * 3 + 1] + (pos[d1 * 3 + 1] - pos[d0 * 3 + 1]) * g;
      ends[s * 4] = d0; ends[s * 4 + 1] = d1; ends[s * 4 + 2] = u0; ends[s * 4 + 3] = u1; const h = key(d0, d1); chain[s] = head[h]; head[h] = s; s++; if (last[t] > k) m.on[keep++] = t;
    } m.n = keep;
    const loops = [], gone = new Uint8Array(s); for (let i = 0; i < s; i++) { if (gone[i]) continue; const l = []; let j = i; while (j >= 0 && !gone[j]) { gone[j] = 1; l.push(P[j * 2], P[j * 2 + 1]); const a = ends[j * 4 + 2], b = ends[j * 4 + 3]; let q = head[key(a, b)]; while (q >= 0 && (gone[q] || ends[q * 4] !== a || ends[q * 4 + 1] !== b)) q = chain[q]; j = q; } const c = thin(l, tol); if (c.length > 5) loops.push(c); }
    return loops;
  };
  return { at: k => all.map(m => cut(m, k)), weight: () => { const w = new Float64Array(N); for (const m of all) for (let t = 0; t < m.last.length; t++) { if (m.last[t] >= m.first[t]) { w[m.first[t]]++; if (m.last[t] + 1 < N) w[m.last[t] + 1]--; } } for (let k = 1; k < N; k++) w[k] += w[k - 1]; return w; } };
}
/** Leaves out corners of a closed outline that lie closer than tol to the line without them. Always begins at the leftmost corner, so that an upright wall gives the very same outline in every layer. */
export function thin(l, tol) {
  const n = l.length / 2; if (n < 3) return []; let st = 0; for (let i = 1; i < n; i++) if (l[i * 2] < l[st * 2] || l[i * 2] === l[st * 2] && l[i * 2 + 1] < l[st * 2 + 1]) st = i; const X = i => l[(i + st) % n * 2], Y = i => l[(i + st) % n * 2 + 1], x0 = X(0), y0 = Y(0); let far = 0, best = -1; for (let i = 1; i < n; i++) { const d = (X(i) - x0) ** 2 + (Y(i) - y0) ** 2; if (d > best + 1e-9) { best = d; far = i; } } if (best < tol * tol) return [];
  const out = [], t2 = tol * tol, run = (a, b) => {      // from corner a to corner b (b may be n, which is corner 0 again)
    let i = a; while (i < b) { const ax = X(i), ay = Y(i); out.push(ax, ay); let j = i + 1; for (let k = i + 2; k <= b && k - i < 40; k++) { const bx = X(k) - ax, by = Y(k) - ay, L = bx * bx + by * by; let ok = L > 1e-12; for (let m = i + 1; ok && m < k; m++) { const px = X(m) - ax, py = Y(m) - ay, c = px * by - py * bx, u = px * bx + py * by; if (c * c > t2 * L || u < 0 || u > L) ok = false; } if (!ok) break; j = k; } i = j; }
  }; run(0, far); run(far, n); return out;
}

/**
 * Regions of the plate as stretches in rows. Row r is the line v = (r - half + 0.5) · g in a direction (c, s); span holds from, to, from, to … in 0.0001 mm, at[r] where row r begins.
 * Growing, shrinking and cutting regions is quick and exact enough this way (a few thousandths of a mm), no matter how many thousand houses there are.
 */
class Rows {
  constructor(n) { this.n = n; this.at = new Uint32Array(n + 1); this.span = new Int32Array(256); }
  room(k) { if (k > this.span.length) { const b = new Int32Array(Math.max(k, this.span.length * 2)); b.set(this.span); this.span = b; } return this.span; }
}
/** Turns outlines (one list of loops for each part, solid on the left) into rows: cover gets everything, own[slot] what the parts of this slot keep, for where parts overlap the last one wins. */
class Scan {
  constructor(g, half, slots) { this.g = g; this.half = half; this.n = half * 2; this.slots = slots; this.cnt = new Int32Array(this.n + 2); this.put = new Int32Array(this.n + 2); this.edge = new Float64Array(4096); this.of = new Uint8Array(1024); this.hit = new Int32Array(4096); this.deep = new Int32Array(32); this.sum = new Int32Array(32); this.mixed = new Uint32Array(32); this.lost = Array.from({ length: Math.max(...slots) + 1 }, () => new Pile(Int32Array)); }
  fill(lists, c, s, cover, own) {
    const { g, half, n, cnt, put, deep, sum: thick, mixed, lost, slots } = this; if (own) { mixed.fill(0); for (const q of lost) q.clear(); } let m = 0, k = 0; for (const loops of lists) for (const l of loops) m += l.length / 2; if (this.of.length < m) { this.of = new Uint8Array(m * 1.5); this.edge = new Float64Array(m * 6); } const E = this.edge, of = this.of; cnt.fill(0);
    lists.forEach((loops, p) => { for (const l of loops) { const e = l.length; let u0 = l[e - 2] * c + l[e - 1] * s, v0 = (l[e - 1] * c - l[e - 2] * s) / g + half - 0.5; for (let i = 0; i < e; i += 2) { const x = l[i], y = l[i + 1], u1 = x * c + y * s, v1 = (y * c - x * s) / g + half - 0.5; let a = Math.floor(v0 < v1 ? v0 : v1) + 1, b = Math.floor(v0 < v1 ? v1 : v0); if (a < 0) a = 0; if (b >= n) b = n - 1; if (a <= b) { cnt[a]++; cnt[b + 1]--; const o = k * 4; E[o] = u0; E[o + 1] = v0; E[o + 2] = u1; E[o + 3] = v1; of[k++] = p; } u0 = u1; v0 = v1; } } });
    let run = 0, sum = 0; for (let r = 0; r <= n; r++) { run += cnt[r]; cnt[r] = put[r] = sum; sum += run; } if (this.hit.length < sum) this.hit = new Int32Array(sum * 1.5); const hit = this.hit;
    for (let i = 0; i < k; i++) { const o = i * 4, u0 = E[o], v0 = E[o + 1], u1 = E[o + 2], v1 = E[o + 3], up = v1 > v0, a = Math.max(0, Math.floor(up ? v0 : v1) + 1), b = Math.min(n - 1, Math.floor(up ? v1 : v0)), d = (u1 - u0) / (v1 - v0), tag = of[i] * 2 + (up ? 1 : 0); let u = u0 + (a - v0) * d; for (let r = a; r <= b; r++, u += d) hit[put[r]++] = (Math.round(u * 10000) + 0x200000) * 64 + tag; }      // place · 64 + part · 2 + (1 = out of the solid): sorting puts them in order of place
    const o = cover.at, need = sum + 2; let S = cover.room(need), w = 0; if (own) for (const q of own) q.w = 0; for (let r = 0; r < n; r++) {
      o[r] = w; if (own) for (const q of own) q.at[r] = q.w; const a = cnt[r], b = cnt[r + 1]; if (b - a < 2) continue; if (b - a < 32) for (let i = a + 1; i < b; i++) { const v = hit[i]; let j = i - 1; while (j >= a && hit[j] > v) { hit[j + 1] = hit[j]; j--; } hit[j + 1] = v; } else hit.subarray(a, b).sort();
      let mask = 0, now = null, u0 = 0; const w0 = w; for (let i = a; i < b; i++) {
        const v = hit[i], p = v >> 1 & 31, u = (v >> 6) - 0x200000, was = mask, k = slots[p]; if (own && was & was - 1 && u - u0 > 600) { const first = slots[31 - Math.clz32(was)]; for (let q = was; q; q &= q - 1) { const s = slots[31 - Math.clz32(q & -q)]; if (s !== first) { lost[s].put(u + u0 >> 1); lost[s].put(r); } } } u0 = u; if (v & 1) { if (--deep[p] === 0) mask &= ~(1 << p); if (--thick[k] > 0) mixed[k]++; } else { if (deep[p]++ === 0) mask |= 1 << p; if (thick[k]++ > 0) mixed[k]++; } if (mask === was) continue;
        if (!was) { if (w > w0 && u - S[w - 1] < 150) w--; else S[w++] = u; } else if (!mask) S[w++] = u; if (own) { const q = mask ? own[slots[31 - Math.clz32(mask)]] : null; if (q !== now) { if (now) now.span[now.w++] = u; if (q) { if (q.w + 4 > q.span.length) q.room(q.w + 4); if (q.w > q.at[r] && u - q.span[q.w - 1] < 150) { q.w--; mixed[own.indexOf(q)]++; } else q.span[q.w++] = u; } now = q; } }
      } deep.fill(0); thick.fill(0); if (w - w0 & 1) w--; if (own) for (const q of own) if (q.w - q.at[r] & 1) q.w--;
    } o[n] = w; if (own) for (const q of own) q.at[n] = q.w;
  }
}
/** What lies in both regions. */
function meet(A, B, to) {
  const { n } = A, { at } = to, S = A.span, T = B.span, C = to.room(A.at[n] + B.at[n] + 2); let o = 0; for (let r = 0; r < n; r++) { at[r] = o; let i = A.at[r], j = B.at[r]; const i1 = A.at[r + 1], j1 = B.at[r + 1]; while (i < i1 && j < j1) { const lo = S[i] > T[j] ? S[i] : T[j], a = S[i + 1], b = T[j + 1], hi = a < b ? a : b; if (hi > lo) { C[o++] = lo; C[o++] = hi; } if (a < b) i += 2; else j += 2; } } at[n] = o; return to;
}
let one = new Int32Array(4096), two = new Int32Array(4096);
/** A region without everything that is closer than d to its edge. For every `every`-th row only, if asked. */
function shrink(A, d, g, to, every = 1, first = 0) {
  const { n, at: at0, span: S } = A, m = Math.floor(d / g), cutIn = Array.from({ length: m * 2 + 1 }, (_, i) => Math.round(Math.sqrt(d * d - ((i - m) * g) ** 2) * 10000)), { at } = to; let o = 0; for (let r = 0; r < n; r++) {
    at[r] = o; if (r < m || r >= n - m || at0[r + 1] === at0[r] || (r - first) % every) continue; let k = 0, gone = false; for (let q = r - m; q <= r + m; q++) if (at0[q + 1] === at0[q]) { gone = true; break; } if (gone) continue; const e = cutIn[m] * 2; for (let i = at0[r]; i < at0[r + 1]; i += 2) if (S[i + 1] - S[i] > e) { if (k + 2 > one.length) one = bigger(one); one[k++] = S[i] + cutIn[m]; one[k++] = S[i + 1] - cutIn[m]; }
    for (let j = 1; j <= m && k; j++) for (let side = -1; side < 2 && k; side += 2) { const q = r + side * j, e = cutIn[m + j], j1 = at0[q + 1]; let p = 0, i = 0, t = at0[q]; if (two.length < k + (j1 - t) + 2) two = bigger(two, k + j1 - t); while (i < k && t < j1) { const a = S[t] + e, b = S[t + 1] - e, lo = one[i] > a ? one[i] : a, c = one[i + 1], hi = c < b ? c : b; if (hi > lo) { two[p++] = lo; two[p++] = hi; } if (c < b) i += 2; else t += 2; } const x = one; one = two; two = x; k = p; }
    if (k) { const C = to.room(o + k); for (let i = 0; i < k; i++) C[o++] = one[i]; }
  } at[n] = o; return to;
}
const bigger = (a, k = 0) => { const b = new Int32Array(Math.max(a.length * 2, k * 2)); b.set(a); return b; };
/** A region with everything that is closer than d to it, only for every `every`-th row. */
function grow(A, d, g, to, every = 1, first = 0) {
  const { n, at: at0, span: S } = A, m = Math.floor(d / g), out = Array.from({ length: m * 2 + 1 }, (_, i) => Math.round(Math.sqrt(d * d - ((i - m) * g) ** 2) * 10000)), { at } = to; let o = 0; for (let r = 0; r < n; r++) {
    at[r] = o; if ((r - first) % every) continue; let k = 0; for (let q = Math.max(0, r - m); q <= Math.min(n - 1, r + m); q++) { const e = out[q - r + m], a = at0[q], b = at0[q + 1]; if (a === b) continue; if (one.length < k + b - a + 2) one = bigger(one, k + b - a); if (two.length < k + b - a + 2) two = bigger(two, k + b - a);
      let i = 0, t = a, p = 0; while (i < k || t < b) { let lo, hi; if (t >= b || i < k && one[i] <= S[t] - e) { lo = one[i]; hi = one[i + 1]; i += 2; } else { lo = S[t] - e; hi = S[t + 1] + e; t += 2; } if (p && lo <= two[p - 1]) { if (hi > two[p - 1]) two[p - 1] = hi; } else { two[p++] = lo; two[p++] = hi; } } const x = one; one = two; two = x; k = p; }
    if (k) { const C = to.room(o + k); for (let i = 0; i < k; i++) C[o++] = one[i]; }
  } at[n] = o; return to;
}
/** What lies in A but not in B; A must be sorted out before `to` is filled, so they have to be different ones. */
function minus(A, B, to) {
  const { n } = A, { at } = to, S = A.span, T = B.span, C = to.room(A.at[n] + B.at[n] + 2); let o = 0; for (let r = 0; r < n; r++) { at[r] = o; let j = B.at[r]; const j1 = B.at[r + 1]; for (let i = A.at[r]; i < A.at[r + 1]; i += 2) { let a = S[i]; const b = S[i + 1]; while (j < j1 && T[j + 1] <= a) j += 2; let q = j; while (a < b) { const e = q < j1 && T[q] < b ? T[q] : b; if (e > a) { C[o++] = a; C[o++] = e; } if (q >= j1) break; a = T[q + 1]; q += 2; } } } at[n] = o; return to;
}
/** Is the place (u, v) in the region? */
const holds = (A, u, v, g, half) => at(A, Math.round(v / g + half - 0.5), u), at = (A, r, u) => { if (r < 0 || r >= A.n) return false; let a = A.at[r] >> 1, b = A.at[r + 1] >> 1; const e = b, q = u * 10000, S = A.span; while (a < b) { const m = a + b >> 1; if (S[m * 2 + 1] < q) a = m + 1; else b = m; } return a < e && S[a * 2] <= q; };

/**
 * Gets solids ready to be cut into lines. K: the geometry library, parts: [{pos, tri, slot}] in the order of the print file (where two overlap, the later one wins,
 * like in the slicer), around the middle of the plate; z: upper edges of all layers, o: {nozzle, layer, floor: the height of the plate}.
 * Gives a function (from, to) for the lines of a range of layers: {x, y, w (per corner), from (where a line begins), layer, colour, kind (per line)}.
 */
export function slicer(K, parts, z, o) {
  const h = o.layer, { w, inner, loops: turns } = LINES[o.nozzle] || LINES[0.4], s0 = spacing(w, h), s1 = spacing(inner, h), g = s0 / 3, wide = 1.1 * s0, mid = z.map((v, i) => (v + (i ? z[i - 1] : o.floor || 0)) / 2), cut = cutter(parts, mid, 0.01), slots = [...new Set(parts.map(p => p.slot))], of = parts.map(p => slots.indexOf(p.slot)), c = Math.SQRT1_2; let far = 1, X0 = 1e9, X1 = -1e9; for (const p of parts) for (let i = 0; i < p.pos.length; i += 3) { const x = p.pos[i], d = x * x + p.pos[i + 1] ** 2; if (d > far) far = d; if (x < X0) X0 = x; if (x > X1) X1 = x; }
  const half = Math.ceil((Math.sqrt(far) + 1) / s0) * 3, N = half * 2, scan = new Scan(g, half, of), [low, up, both, hidden, core, one, two, close, deep, top, broad, open] = Array.from({ length: 12 }, () => new Rows(N)), own = slots.map(() => new Rows(N)), near = new Near(X0, X1, Math.sqrt(far)), out = { x: new Pile(), y: new Pile(), w: new Pile(), from: new Pile(Uint32Array), layer: new Pile(Uint16Array), colour: new Pile(Uint8Array), kind: new Pile(Uint8Array) }, kept = { now: new Map(), old: new Map() };
  const line = (l, colour, kind) => { out.from.put(out.x.n); out.layer.put(l); out.colour.put(colour); out.kind.put(kind); }, corner = (x, y, ww) => { out.x.put(x); out.y.put(y); out.w.put(ww); };
  const least = inner, reach = 1.5 * (w + s1 * (turns - 1)) - 0.9 * s1 * (turns - 1) + least - s0 / 2;      // a step narrower than about this gets all its walls, a wider one a single wall and filled lines, also this far around it
  return (from = 0, to = z.length) => { for (const p of Object.values(out)) p.clear(); let here = cut.at(from); for (let l = from; l < to; l++) {
    const next = l + 1 < z.length ? cut.at(l + 1) : parts.map(() => []), s = l & 1 ? -c : c, T = lines.time;      // filled lines turn by 90 degrees from layer to layer: "/" in the first one, "\" in the second
    let t = T && performance.now(); const lap = k => { if (T) { const n = performance.now(); T[k] = (T[k] || 0) + n - t; t = n; } };
    scan.fill(here, c, s, low, own); scan.fill(next, c, s, up); lap('fill'); shrink(meet(low, up, both), w * 0.75, g, hidden); grow(up, least, g, close, 3, 1); lap('hidden'); const seen = (x, y) => !holds(hidden, x * c + y * s, y * c - x * s, g, half);
    slots.forEach((slot, k) => {
      const R = own[k]; if (!R.at[N]) return; const inside = (x, y) => holds(R, x * c + y * s, y * c - x * s, g, half), mine = here.filter((_, i) => of[i] === k).flat(), loops = near.set(mine) && scan.mixed[k] ? near.joined(K, mine, kept) : mine; if (loops !== mine) near.set(loops); if (scan.lost[k].n > 16) { const all = [], rest = [], near2 = spots(scan.lost[k], g, half); for (const q of loops) if (!near2(q, c, s, 1)) rest.push(q); else if (some(R, q, c, s, g, half)) all.push(q); for (const q of here.filter((_, i) => of[i] > k).flat()) if (near2(q, c, s, 0)) { const t = turned(q); if (beside(t, inside)) all.push(t); } near.set(rest.concat(near.set(all).joined(K, all, kept, inside))); } lap('join'); const walls = near.inset(w / 2, inside); lap('walls'); for (const q of walls) wall(q, seen, () => line(l, slot, WALL), (x, y) => corner(x, y, w)); lap('seen');
      grow(shrink(R, s0 + wide / 2, g, core), wide / 2 - 0.1 * s0, g, one, 3, 1); if (l + 1 < z.length) grow(minus(shrink(R, w / 2, g, deep, 3, 1), close, top), reach, g, broad, 3, 1); else broad.at.fill(0); minus(minus(R, hidden, both), broad, open); lap('room'); const slim = (x, y) => { const u = x * c + y * s, v = y * c - x * s; return !at(broad, Math.round((v / g + half - 1.5) / 3) * 3 + 1, u) && seen(x, y); };
      gaps(near, w, s0, s1, seen, (x, y) => !slim(x, y), (x, y) => { const v = y * c - x * s; return at(close, Math.round((v / g + half - 1.5) / 3) * 3 + 1, x * c + y * s); }, h, () => line(l, slot, GAP), corner); lap('gaps');
      let steps = 0; for (let r = 1; r < N; r += 3) for (let i = open.at[r]; i < open.at[r + 1]; i += 2) if (open.span[i + 1] - open.span[i] > (w + s0) * 5000) steps++; if (steps) {      // narrow steps: more walls
        for (let q = 1; q < turns; q++) for (const p of near.inset(w / 2 + (s0 + s1) / 2 + (q - 1) * s1, inside, slim)) wall(p, slim, () => line(l, slot, INNER), (x, y) => corner(x, y, inner)); grow(shrink(R, s0 + s1 * (turns - 1) + wide / 2, g, core), wide / 2 - 0.1 * s0, g, two, 3, 1); lap('steps');
      } else two.at.fill(0);
      for (let r = 1; r < N; r += 3) { fill(one, broad, r, true); if (steps) fill(two, broad, r, false); } lap('tops');
      /** Filled lines in row r: where A is, inside or outside of B, and nothing hides them. */
      function fill(A, B, r, want) { const v = (r - half + 0.5) * g, H = hidden.span, h1 = hidden.at[r + 1], S = B.span, b1 = B.at[r + 1]; let j = hidden.at[r], m = B.at[r]; for (let i = A.at[r]; i < A.at[r + 1]; i += 2) { let a = A.span[i]; const e = A.span[i + 1]; while (a < e) { while (m < b1 && S[m + 1] <= a) m += 2; const isIn = m < b1 && S[m] <= a; let b = Math.min(e, m < b1 ? isIn ? S[m + 1] : S[m] : e); if (isIn !== want) { a = b; continue; } while (j < h1 && H[j + 1] <= a) j += 2; if (j < h1 && H[j] <= a) { a = Math.min(b, H[j + 1]); continue; } if (j < h1 && H[j] < b) b = H[j]; if (b - a > 400) { line(l, slot, TOP); const u0 = a / 10000, u1 = b / 10000; corner(u0 * c - v * s, u0 * s + v * c, w); corner(u1 * c - v * s, u1 * s + v * c, w); } a = b; } } }
    }); here = next; kept.old = kept.now; kept.now = new Map();
  }
  out.from.put(out.x.n); return Object.fromEntries(Object.entries(out).map(([k, p]) => [k, p.done()])); };
}
/** The same for a print that is done in one go. */
export const lines = (K, parts, z, o, from, to) => slicer(K, parts, z, o)(from, to);

/** The seen stretches of an outer wall. A closed one starts at a corner at the back and ends a hair before its start: the seam. */
function wall({ p: q, open }, seen, line, corner) {
  const n = q.length / 2, m = open ? n - 1 : n; let st = 0, best = -1e9; if (!open) for (let i = 0; i < n; i++) { const p = (i + n - 1) % n, e = (i + 1) % n, ax = q[i * 2] - q[p * 2], ay = q[i * 2 + 1] - q[p * 2 + 1], bx = q[e * 2] - q[i * 2], by = q[e * 2 + 1] - q[i * 2 + 1], v = q[i * 2 + 1] + (Math.abs(ax * by - ay * bx) > 0.5 * Math.hypot(ax, ay) * Math.hypot(bx, by) ? 1.5 : 0); if (v > best) { best = v; st = i; } }
  let on = false; for (let i = 0; i < m; i++) {
    const a = (st + i) % n, b = (st + i + 1) % n, ax = q[a * 2], ay = q[a * 2 + 1]; let dx = q[b * 2] - ax, dy = q[b * 2 + 1] - ay, len = Math.hypot(dx, dy); if (len < 1e-6) continue; if (!open && i === m - 1 && len > 0.2) { const t = (len - 0.06) / len; dx *= t; dy *= t; len -= 0.06; }
    const k = Math.ceil(len / 0.3); for (let e = 0; e < k; e++) { const t = (e + 0.5) / k, see = seen(ax + dx * t, ay + dy * t); if (see !== on) { const u = e / k; if (see) { line(); corner(ax + dx * u, ay + dy * u); } else if (e) corner(ax + dx * u, ay + dy * u); on = see; } } if (on) corner(ax + dx, ay + dy);
  }
}
const off2 = (px, py, ax, ay, ux, uy) => { const L = ux * ux + uy * uy; let t = L > 0 ? ((px - ax) * ux + (py - ay) * uy) / L : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const x = ax + ux * t - px, y = ay + uy * t - py; return x * x + y * y; };
/** The squared distance of two stretches. */
const apart2 = (ax, ay, bx, by, cx, cy, dx, dy) => { const ux = bx - ax, uy = by - ay, vx = dx - cx, vy = dy - cy, d = ux * vy - uy * vx; if (d > 1e-12 || d < -1e-12) { const wx = cx - ax, wy = cy - ay, s = (wx * vy - wy * vx) / d, t = (wx * uy - wy * ux) / d; if (s >= 0 && s <= 1 && t >= 0 && t <= 1) return 0; } return Math.min(off2(ax, ay, cx, cy, vx, vy), off2(bx, by, cx, cy, vx, vy), off2(cx, cy, ax, ay, ux, uy), off2(dx, dy, ax, ay, ux, uy)); };
/** Edges found by their place. */
class Grid {
  constructor(x0, x1, y, c = 0.8) { this.c = c; this.x = x0 - 3; this.y = -y - 3; this.w = Math.ceil((x1 - x0 + 6) / c) + 1; this.h = Math.ceil((2 * y + 6) / c) + 1; this.head = new Int32Array(this.w * this.h).fill(-1); this.next = new Int32Array(4096); this.edge = new Int32Array(4096); this.E = new Float64Array(4096); this.used = new Pile(Int32Array); this.m = 0; this.n = 0; }
  clear() { for (let i = 0; i < this.used.n; i++) this.head[this.used.a[i]] = -1; this.used.clear(); this.m = this.n = 0; }
  put(k, id) { const h = this.head[k]; if (h < 0) this.used.put(k); else if (this.edge[h] === id) return; if (this.m === this.next.length) { this.next = bigger(this.next); this.edge = bigger(this.edge); } this.next[this.m] = h; this.edge[this.m] = id; this.head[k] = this.m++; }
  add(ax, ay, bx, by) {
    const { c, x, y, w } = this, id = this.n++, o = id * 4; if (o + 4 > this.E.length) { const e = new Float64Array(this.E.length * 2); e.set(this.E); this.E = e; } const E = this.E; E[o] = ax; E[o + 1] = ay; E[o + 2] = bx; E[o + 3] = by; let u = (ax - x) / c | 0, v = (ay - y) / c | 0; const ue = (bx - x) / c | 0, ve = (by - y) / c | 0; this.put(u + v * w, id); if (u === ue && v === ve) return;
    const m = Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay)) / c); for (let k = 1; k <= m; k++) { const u1 = (ax + (bx - ax) * k / m - x) / c | 0, v1 = (ay + (by - ay) * k / m - y) / c | 0; if (u1 !== u && v1 !== v) { this.put(u1 + v * w, id); this.put(u + v1 * w, id); } this.put(u1 + v1 * w, id); u = u1; v = v1; }
  }
  /** Calls f(edge) for the edges around a stretch, some of them more than once, until f says true. */
  around(ax, ay, bx, by, d, f) {
    const { c, x, y, w, head, next, edge } = this, m = Math.ceil(Math.hypot(bx - ax, by - ay) / 3) || 1; for (let k = 0; k < m; k++) { const px = ax + (bx - ax) * k / m, py = ay + (by - ay) * k / m, qx = ax + (bx - ax) * (k + 1) / m, qy = ay + (by - ay) * (k + 1) / m, u0 = ((px < qx ? px : qx) - d - x) / c | 0, u1 = ((px < qx ? qx : px) + d - x) / c | 0, v0 = ((py < qy ? py : qy) - d - y) / c | 0, v1 = ((py < qy ? qy : py) + d - y) / c | 0;
      for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) for (let i = head[u + v * w]; i >= 0; i = next[i]) if (f(edge[i])) return true; } return false;
  }
  /** Does any edge come closer than d to the stretch? */
  touches(ax, ay, bx, by, d) { const E = this.E, d2 = d * d, x0 = (ax < bx ? ax : bx) - d, x1 = (ax < bx ? bx : ax) + d, y0 = (ay < by ? ay : by) - d, y1 = (ay < by ? by : ay) + d; return this.around(ax, ay, bx, by, d, e => { const o = e * 4, cx = E[o], cy = E[o + 1], dx = E[o + 2], dy = E[o + 3]; if (cx < x0 && dx < x0 || cx > x1 && dx > x1 || cy < y0 && dy < y0 || cy > y1 && dy > y1) return false; return apart2(ax, ay, bx, by, cx, cy, dx, dy) < d2; }); }
}
/** The outlines of one colour in one layer. */
class Near extends Grid {
  constructor(x0, x1, y) { super(x0, x1, y); this.raw = new Grid(x0, x1, y); this.loop = new Int32Array(1024); }
  set(loops) { this.clear(); this.loops = loops; loops.forEach((l, k) => { for (let i = 0, n = l.length; i < n; i += 2) { const j = i + 2 < n ? i + 2 : 0; if (this.n === this.loop.length) this.loop = bigger(this.loop); this.loop[this.n] = k; this.add(l[i], l[i + 1], l[j], l[j + 1]); } }); return this; }
  /** Joins outlines of one colour that touch or overlap; the others stay as they are. kept: results of the layer below, for most houses are the same there. own(x, y), only if some outlines are turned ones of other colours: is the place left to this colour? */
  joined(K, loops, kept, own) {
    const up = loops.map((_, i) => i), top = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, { E, loop } = this; let any = false, e = 0; for (let k = 0; k < loops.length; k++) { const n = loops[k].length / 2, e0 = e; for (let i = 0; i < n; i++, e++) { const o = e * 4, ax = E[o], ay = E[o + 1], bx = E[o + 2], by = E[o + 3]; this.around(ax, ay, bx, by, 0.01, f => { const q = loop[f]; if (f <= e || q === k) return false; const a = top(k), b = top(q); if (a === b) return false; const p = f * 4; if (apart2(ax, ay, bx, by, E[p], E[p + 1], E[p + 2], E[p + 3]) < 1e-4) { up[a > b ? a : b] = a > b ? b : a; any = true; } return false; }); } } if (!any && !own) return loops;
    const by = new Map(), out = []; loops.forEach((l, i) => { const a = top(i); if (by.has(a)) by.get(a).push(l); else by.set(a, [l]); }); for (const c of by.values()) { if (c.length === 1) { out.push(c[0]); continue; } let h = c.length | 0, mx = 1e9, my = 0; for (const l of c) for (let i = 0; i < l.length; i += 2) { h = Math.imul(Math.imul(h ^ Math.round(l[i] * 2000), 16777619) + 13 ^ Math.round(l[i + 1] * 2000), 16777619) + 13 | 0; if (l[i] < mx) { mx = l[i]; my = l[i + 1]; } } const hole = this.wound(mx - 1e-6, my) > 0, key = h + '/' + c.length + hole, r = kept.now.get(key) || kept.old.get(key) || union(K, c, hole); kept.now.set(key, r); if (own) { for (const l of r) if (beside(l, own)) out.push(l); } else out.push(...r); } return out;
  }
  /** How many times the outlines go around a place. */
  wound(px, py) { const { c, x, y, w, head, next, edge, E } = this, v = ((py - y) / c | 0) * w; let n = 0; for (let u = (px - x) / c | 0; u >= 0; u--) for (let i = head[u + v]; i >= 0; i = next[i]) { const o = edge[i] * 4, ay = E[o + 1], by = E[o + 3]; if (ay > py === by > py) continue; const X = E[o] + (E[o + 2] - E[o]) * (py - ay) / (by - ay); if (X < px && ((X - x) / c | 0) === u) n += by < ay ? 1 : -1; } return n; }
  /** Does a true edge, one with nothing on its outer side, come closer than d to a place? Where an outline laps over itself there are edges in the middle of the solid too. */
  bare(x, y, d) { const { E } = this; return this.around(x, y, x, y, d, e => { const o = e * 4, ax = E[o], ay = E[o + 1], dx = E[o + 2] - ax, dy = E[o + 3] - ay, L = Math.hypot(dx, dy) || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L / L)), px = ax + dx * t, py = ay + dy * t; return Math.hypot(px - x, py - y) < d && this.wound(px + dy / L * 1e-3, py - dx / L * 1e-3) <= 0; }); }
  /** The outlines moved inwards by d: closed walls and, where they come too close to each other, open stretches that meet end to end. inside(x, y): is this place in the region? want(x, y): is a wall here of any use? */
  inset(d, inside, want) {
    const out = [], bad = [], { raw } = this; for (const l of this.loops) { const m = moved(l, d); if (!m) continue; const { q, wild } = m, n = q.length / 4, no = new Uint8Array(n); let some = 0; for (let i = 0, o = 0; i < n; i++, o += 4) if (want && !useful(want, q[o], q[o + 1], q[o + 2], q[o + 3])) { no[i] = 2; some++; } else if (wild || this.touches(q[o], q[o + 1], q[o + 2], q[o + 3], d - 0.003) || !inside((q[o] + q[o + 2]) / 2, (q[o + 1] + q[o + 3]) / 2)) { no[i] = 1; some++; } if (some) { bad.push({ q, no }); continue; } const p = []; for (let o = 0; o < q.length; o += 4) p.push(q[o], q[o + 1]); out.push({ p }); } if (!bad.length) return out;
    raw.clear(); for (const { q, no } of bad) for (let i = 0; i < no.length; i++) if (no[i]) raw.add(q[i * 4], q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3]); let me = -1; for (const { q, no } of bad) {
      const R = []; let run = null; const end = () => { if (run && run.length > 3) R.push(run); run = null; }, go = (ax, ay, bx, by) => { if (run && (run[run.length - 2] !== ax || run[run.length - 1] !== ay)) end(); (run ||= [ax, ay]).push(bx, by); };
      for (let i = 0; i < no.length; i++) { const o = i * 4, ax = q[o], ay = q[o + 1], bx = q[o + 2], by = q[o + 3], ux = bx - ax, uy = by - ay, len = Math.hypot(ux, uy); if (no[i] !== 1) { if (no[i]) me++; else if (len > 0) go(ax, ay, bx, by); continue; } me++; const id = me, F = raw.E, cuts = [0, 1]; if (len < 1e-7) continue;
        raw.around(ax, ay, bx, by, 0.05, f => { if (f === id) return false; const e = f * 4, vx = F[e + 2] - F[e], vy = F[e + 3] - F[e + 1], D = ux * vy - uy * vx; if (D < 1e-12 && D > -1e-12) return false; const wx = F[e] - ax, wy = F[e + 1] - ay, s = (wx * vy - wy * vx) / D, t = (wx * uy - wy * ux) / D, e2 = 0.05 / Math.hypot(vx, vy); if (s > 0 && s < 1 && t >= -e2 && t <= 1 + e2) cuts.push(s); return false; }); cuts.sort((a, b) => a - b);
        const free = m => { const x = ax + ux * m, y = ay + uy * m; return inside(x, y) && !this.bare(x, y, d - 0.004); }, reach = (good, bad) => { for (let k = 0; k < 10; k++) { const m = (good + bad) / 2; if (free(m)) good = m; else bad = m; } return good; }, tip = Math.min(0.02 / len, 0.1);
        let sx = ax, sy = ay; for (let k = 1; k < cuts.length; k++) { const a = cuts[k - 1], b = cuts[k]; if (b < 1 && (b - a) * len < 0.002) { cuts[k] = a; continue; } const m = (a + b) / 2, x = ax + ux * m, y = ay + uy * m, ex = b === 1 ? bx : ax + ux * b, ey = b === 1 ? by : ay + uy * b; if (!inside(x, y) || this.touches(x, y, x, y, d - 0.004)) end(); else {      // a piece may still reach too far where the edge that should have cut it got lost
          const a1 = free(a + (b - a) * tip) ? a : reach(m, a), b1 = free(b - (b - a) * tip) ? b : reach(m, b); go(a1 > a ? ax + ux * a1 : sx, a1 > a ? ay + uy * a1 : sy, b1 < b ? ax + ux * b1 : ex, b1 < b ? ay + uy * b1 : ey); if (b1 < b) end(); } sx = ex; sy = ey; } }
      const a = R[0]; if (run && a && a !== run && run[run.length - 2] === a[0] && run[run.length - 1] === a[1]) { run.push(...a.slice(2)); R[0] = run; run = null; } end(); for (const p of R) out.push({ p, open: true });
    } return out;
  }
  /** How far a ray gets (at most `most`) before it meets an edge that runs against (dx, dy); 9 if it meets none. Remembers the edge in .hit. */
  ray(px, py, nx, ny, most, dx, dy) { const { E } = this; let best = 9; this.around(px, py, px + nx * most, py + ny * most, 0, e => { const o = e * 4, ax = E[o] - px, ay = E[o + 1] - py, ex = E[o + 2] - px - ax, ey = E[o + 3] - py - ay, d = nx * ey - ny * ex; if (d > -1e-9 && d < 1e-9) return false; const t = (ax * ey - ay * ex) / d, q = (ax * ny - ay * nx) / d; if (t > 1e-3 && t < best && t <= most && q >= 0 && q <= 1 && (dx === 0 && dy === 0 || ex * dx + ey * dy < 0)) { best = t; this.hit = e; } return false; }); return best; }
}
const useful = (want, ax, ay, bx, by) => { const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 0.3); for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; if (want(ax + (bx - ax) * t, ay + (by - ay) * t)) return true; } return false; };
/** One closed outline moved inwards by d with sharp corners, as edges {q: [x0, y0, x1, y1, …]}; edges that get lost on the way are left out. Where it runs into itself it stays as it is, that is for others to sort out. wild: too thin to come out right. */
function moved(l, d) {
  const n = l.length / 2, tx = new Float64Array(n), ty = new Float64Array(n), len = new Float64Array(n), prev = new Int32Array(n), next = new Int32Array(n), P = new Float64Array(n * 4), S0 = new Float64Array(n), E0 = new Float64Array(n), gone = new Uint8Array(n); let left = 0, wild = false; for (let i = 0; i < n; i++) { const j = (i + 1) % n, x = l[j * 2] - l[i * 2], y = l[j * 2 + 1] - l[i * 2 + 1], L = len[i] = Math.hypot(x, y); if (L < 1e-7) { gone[i] = 1; continue; } tx[i] = x / L; ty[i] = y / L; E0[i] = L; left++; } if (left < 3) return null;
  let last = -1, first = -1; for (let i = 0; i < n; i++) if (!gone[i]) { if (last >= 0) { next[last] = i; prev[i] = last; } else first = i; last = i; } next[last] = first; prev[first] = last;
  const join = (a, b) => {      // where the moved edges a and b meet: end of a, start of b
    const ax = -ty[a], ay = tx[a], bx = -ty[b], by = tx[b], X = l[b * 2], Y = l[b * 2 + 1], k = 1 + ax * bx + ay * by, D = ax * by - ay * bx, A = a * 4 + 2, B = b * 4; let x, y;
    if (l[(a + 1) % n * 2] === X && l[(a + 1) % n * 2 + 1] === Y) { if (D < 0 && k < 2 / 9) { let mx = ax + bx, my = ay + by; const L = Math.hypot(mx, my); if (L < 1e-6) { mx = tx[a]; my = ty[a]; } else { mx /= L; my /= L; } const w = d * (1 - (mx * ax + my * ay)) / (mx * ay - my * ax || 1e9), v = d * (1 - (mx * bx + my * by)) / (mx * by - my * bx || 1e9); P[A] = X + mx * d - my * w; P[A + 1] = Y + my * d + mx * w; P[B] = X + mx * d - my * v; P[B + 1] = Y + my * d + mx * v; return true; } if (k < 1e-5) return false; x = X + (ax + bx) * d / k; y = Y + (ay + by) * d / k; }
    else { const ca = l[a * 2] * ax + l[a * 2 + 1] * ay + d, cb = X * bx + Y * by + d; if (D < 1e-7 && D > -1e-7) { if (k < 1 || Math.abs(ca - cb) > 1e-3) return false; x = X + bx * d; y = Y + by * d; } else { x = (ca * by - cb * ay) / D; y = (cb * ax - ca * bx) / D; const x0 = ((ca - d) * by - (cb - d) * ay) / D, y0 = ((cb - d) * ax - (ca - d) * bx) / D; E0[a] = (x0 - l[a * 2]) * tx[a] + (y0 - l[a * 2 + 1]) * ty[a]; S0[b] = (x0 - X) * tx[b] + (y0 - Y) * ty[b]; } } P[A] = P[B] = x; P[A + 1] = P[B + 1] = y; return true;
  }, drop = i => { gone[i] = 1; left--; const a = prev[i], b = next[i]; next[a] = b; prev[b] = a; return a; };
  for (let i = first, k = 0; k < left; k++, i = next[i]) if (!join(i, next[i])) P[i * 4 + 2] = P[next[i] * 4] = 1e9;
  const now = i => { const o = i * 4; return P[o] < 1e8 && P[o + 2] < 1e8 ? (P[o + 2] - P[o]) * tx[i] + (P[o + 3] - P[o + 1]) * ty[i] : -1e9; }, end = i => { const a = E0[i] - S0[i]; return a <= 0 ? 0 : a / (a - now(i)); };      // how long an edge is after the move, and how early on the way it was gone
  let i = first, calm = 0; while (left > 2 && calm < left) {
    if (now(i) >= -1e-9) { calm++; i = next[i]; continue; } calm = 0; for (;;) { const a = prev[i], b = next[i], t = end(i); if (now(a) < -1e-9 && end(a) < t) i = a; else if (now(b) < -1e-9 && end(b) < t) i = b; else break; }
    let a = drop(i), b = next[a]; if (left < 3) break; if (!join(a, b)) { a = drop(a); if (left < 3) break; b = next[a]; if (!join(a, b)) P[a * 4 + 2] = P[b * 4] = 1e9; } i = prev[a];
  }
  if (left < 3) return null; const q = [], most = 3 * d + 0.01; let e = 0; while (gone[e]) e++; for (let k = 0, j = e; k < left; k++, j = next[j]) { const o = j * 4, X = l[j * 2], Y = l[j * 2 + 1], t0 = (P[o] - X) * tx[j] + (P[o + 1] - Y) * ty[j], t1 = (P[o + 2] - X) * tx[j] + (P[o + 3] - Y) * ty[j]; if (t0 < -most || t1 > len[j] + most) { wild = true; const a = Math.max(t0, -most), b = Math.min(t1, len[j] + most); P[o] = X + tx[j] * a - ty[j] * d; P[o + 1] = Y + ty[j] * a + tx[j] * d; P[o + 2] = X + tx[j] * b - ty[j] * d; P[o + 3] = Y + ty[j] * b + tx[j] * d; } }
  for (let k = 0, j = e; k < left; k++, j = next[j]) { const o = j * 4, b = next[j] * 4; q.push(P[o], P[o + 1], P[o + 2], P[o + 3]); if (!wild && (P[o + 2] !== P[b] || P[o + 3] !== P[b + 1])) q.push(P[o + 2], P[o + 3], P[b], P[b + 1]); } return { q, wild };
}
/** Where two walls leave a gap that is too narrow for another wall or for filled lines, one thin line closes it. On top surfaces (free) the slicer counts only what is not close to the layer above. */
function gaps(near, w, s0, s1, seen, free, close, h, line, corner) {
  const two = 2 * s0, slit = (s0 + s1) / 2, least = 0.12 * w, extra = h * (1 - Math.PI / 4), most = two + 1.9 * s0; let id = 0; for (const l of near.loops) {
    const n = l.length; let run = []; const flush = () => {      // short breaks were bridged on the way; corners that change nothing go
      let len = 0; const m = run.length; for (let i = 3; i < m; i += 3) len += Math.hypot(run[i] - run[i - 3], run[i + 1] - run[i - 2]); if (len > 0.5) { line(); let i = 0; while (i < m) { corner(run[i], run[i + 1], run[i + 2]); let j = i + 3; for (let k = i + 6; k < m && k < i + 60; k += 3) { let ok = true; for (let q = i + 3; ok && q < k; q += 3) ok = off2(run[q], run[q + 1], run[i], run[i + 1], run[k] - run[i], run[k + 1] - run[i + 1]) < 1e-4 && Math.abs(run[q + 2] - run[i + 2]) < 0.04; if (!ok) break; j = k; } i = j; } } run = [];
    };
    for (let i = 0; i < n; i += 2, id++) { const ax = l[i], ay = l[i + 1], j = i + 2 < n ? i + 2 : 0; let dx = l[j] - ax, dy = l[j + 1] - ay; const len = Math.hypot(dx, dy); if (len < 1e-6) continue; dx /= len; dy /= len; const m = Math.ceil(len / 0.25);
      for (let e = 0; e < m; e++) {
        const t = (e + 0.5) / m * len, px = ax + dx * t, py = ay + dy * t; if (!seen(px - dy * s0, py + dx * s0)) continue; const d = near.ray(px, py, -dy, dx, most, dx, dy); if (d > 8 || near.hit < id) continue;
        let a = w / 2, b = d - w / 2; if (free(px - dy * d / 2, py + dx * d / 2)) { const k = Math.ceil((b - a) / 0.04), q = (b - a) / k; let from = -1, A = 0, B = 0; for (let u = 0; u <= k; u++) { const y = a + q * u, no = close(px - dy * y, py + dx * y); if (!no && from < 0) from = y; if (from >= 0 && (no || u === k)) { const to = no ? y - q : y; if (to - from > B - A) { A = from; B = to; } from = -1; } } a = A; b = B; if (b - a > two + 1.1 * s0 - w) continue; }
        const g = b - a - slit, x = px - dy * (a + b) / 2, y = py + dx * (a + b) / 2; if (g < least || near.ray(px - dy * d / 2, py + dx * d / 2, dx, dy, w * 0.9, 0, 0) < 8 || near.ray(px - dy * d / 2, py + dx * d / 2, -dx, -dy, w * 0.9, 0, 0) < 8) continue;
        const k = run.length; if (k) { const X = x - run[k - 3], Y = y - run[k - 2], D = Math.hypot(X, Y); if (D > 0.6 && (D > d * 1.5 || Math.abs(X * dy - Y * dx) > 0.2 * D)) flush(); } run.push(x, y, g + extra);
      } } flush();
  }
}

/** Where a colour lost room (see Scan): tells whether that was near an outline, or up to `more` squares of 2 mm away from it. */
const spots = (q, g, half) => { const n = Math.ceil(half * 2 * g / 2) + 2, on = new Uint8Array(n * n), at = v => Math.max(0, Math.min(n - 1, (v / g + half) * g / 2 | 0)); for (let i = 0; i < q.n; i += 2) on[at(q.a[i] / 10000) + n * at((q.a[i + 1] - half + 0.5) * g)] = 1; return (l, c, s, more) => { let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (let i = 0; i < l.length; i += 2) { const u = l[i] * c + l[i + 1] * s, v = l[i + 1] * c - l[i] * s; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; } const m = more * 2; for (let v = at(v0 - m); v <= at(v1 + m); v++) for (let u = at(u0 - m); u <= at(u1 + m); u++) if (on[u + n * v]) return true; return false; }; };
/** An outline the other way around, from the same corner: what was solid is empty now. */
const turned = l => { const n = l.length, o = new Array(n); o[0] = l[0]; o[1] = l[1]; for (let i = 2; i < n; i += 2) { o[i] = l[n - i]; o[i + 1] = l[n - i + 1]; } return o; };
/** Is there room of this colour anywhere along the solid side of an outline? */
const beside = (l, own) => { for (let i = 0, n = l.length; i < n; i += 2) { const j = i + 2 < n ? i + 2 : 0, dx = l[j] - l[i], dy = l[j + 1] - l[i + 1], d = Math.hypot(dx, dy); if (d < 0.02) continue; const m = Math.ceil(d / 0.6), s = 0.08 / d; for (let e = 0; e < m; e++) { const t = (e + 0.5) / m; if (own(l[i] + dx * t - dy * s, l[i + 1] + dy * t + dx * s)) return true; } } return false; };
/** Does a region have anything near an outline, or inside of it? */
const some = (A, l, c, s, g, half) => { let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (let i = 0; i < l.length; i += 2) { const u = l[i] * c + l[i + 1] * s, v = l[i + 1] * c - l[i] * s; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; } const a = u0 * 10000, b = u1 * 10000, S = A.span; for (let r = Math.max(0, Math.ceil(v0 / g + half - 0.5)); r <= Math.min(A.n - 1, Math.floor(v1 / g + half - 0.5)); r++) { let i = A.at[r] >> 1, j = A.at[r + 1] >> 1; const e = j; while (i < j) { const m = i + j >> 1; if (S[m * 2 + 1] < a) i = m + 1; else j = m; } if (i < e && S[i * 2] < b) return true; } return false; };
/** Overlapping outlines made one. hole: they lie in the middle of a solid. Many are done in upright strips, because that is many times quicker. */
function union(K, loops, hole) {
  let n = 0, x0 = 1e9, x1 = -1e9; if (hole) { let y0 = 1e9, y1 = -1e9; for (const l of loops) for (let i = 0; i < l.length; i += 2) { x0 = Math.min(x0, l[i]); x1 = Math.max(x1, l[i]); y0 = Math.min(y0, l[i + 1]); y1 = Math.max(y1, l[i + 1]); } hole = x0 - 0.5; loops = [[x0 - 1, y0 - 1, x1 + 1, y0 - 1, x1 + 1, y1 + 1, x0 - 1, y1 + 1], ...loops]; }      // a frame around them stands for that solid
  const box = loops.map(l => { let a = 1e9, b = -1e9; for (let i = 0; i < l.length; i += 2) { if (l[i] < a) a = l[i]; if (l[i] > b) b = l[i]; } n += l.length / 2; if (a < x0) x0 = a; if (b > x1) x1 = b; return [a, b]; }), cols = Math.max(1, Math.min(60, Math.round(n / 800))), step = (x1 - x0) / cols, to = { walls: [], open: [] };
  for (let j = 0; j < cols; j++) {
    const a = j ? x0 + j * step : -1e9, b = j < cols - 1 ? x0 + (j + 1) * step : 1e9, some = cols === 1 ? loops : []; if (cols > 1) loops.forEach((l, k) => { const [p, q] = box[k]; if (q < a - 0.1 || p > b + 0.1) return; if (p >= a - 0.1 && q <= b + 0.1) some.push(l); else { const c = strip(l, a - 0.1, b + 0.1); if (c.length > 5) some.push(c); } }); if (!some.length) continue;
    K.sync(() => { for (const l of flat(K.section(pairs(some)))) if (cols === 1) to.walls.push(l); else pieces(l, a, b, j, to); });
  } if (to.open.length) sew(to); return hole === false ? to.walls : to.walls.filter(l => { for (let i = 0; i < l.length; i += 2) if (l[i] < hole) return false; return true; });
}
/** The part of a closed outline between two upright lines. */
function strip(l, a, b) { for (const [e, side] of [[a, 1], [b, -1]]) { const o = [], n = l.length; let px = l[n - 2], py = l[n - 1], pin = (px - e) * side >= 0; for (let i = 0; i < n; i += 2) { const x = l[i], y = l[i + 1], q = (x - e) * side >= 0; if (q !== pin) o.push(e, py + (y - py) * (e - px) / (x - px)); if (q) o.push(x, y); px = x; py = y; pin = q; } l = o; if (!l.length) break; } return l; }
/** Keeps what lies inside its own strip; stretches that go on in the next strip are kept open, with the place where they cross over. */
function pieces(l, a, b, j, to) {
  const n = l.length / 2; let st = -1, some = false; for (let i = 0; i < n; i++) if (l[i * 2] < a || l[i * 2] >= b) { if (st < 0) st = i; } else some = true; if (st < 0) { to.walls.push(l); return; } let run = null, head = 0, any = some; if (!any) for (let i = 0; i < n && !any; i++) { const p = l[i * 2], q = l[(i + 1) % n * 2]; any = p < a && q >= b || q < a && p >= b; } if (!any) return;
  for (let i = 0; i < n; i++) {
    const p = (st + i) % n, q = (p + 1) % n, ax = l[p * 2], ay = l[p * 2 + 1], bx = l[q * 2], by = l[q * 2 + 1], dx = bx - ax; let t0 = 0, t1 = 1, e0 = -1, e1 = -1; if (ax < a) { t0 = dx > 0 ? (a - ax) / dx : 2; e0 = j; } else if (ax >= b) { t0 = dx < 0 ? (b - ax) / dx : 2; e0 = j + 1; } if (bx < a) { t1 = dx < 0 ? (a - ax) / dx : -1; e1 = j; } else if (bx >= b) { t1 = dx > 0 ? (b - ax) / dx : -1; e1 = j + 1; }
    if (t0 >= t1) { run = null; continue; } if (!run) { run = [ax + dx * t0, ay + (by - ay) * t0]; head = e0; } run.push(ax + dx * t1, ay + (by - ay) * t1); if (e1 >= 0) { to.open.push({ p: run, head, tail: e1 }); run = null; }
  }
}
/** Joins the stretches of all strips to closed outlines again. */
function sew(q) {
  const at = new Map(), key = (e, y) => e * 1e7 + Math.round(y * 200); for (const o of q.open) { const k = key(o.head, o.p[1]); if (at.has(k)) at.get(k).push(o); else at.set(k, [o]); } const find = o => { const y = o.p[o.p.length - 1], k = key(o.tail, y); for (const d of [0, 1, -1]) { const l = at.get(k + d); if (l) for (const e of l) if (!e.used && e.tail >= 0) return e; } return null; };
  for (const o of q.open) { if (o.used) continue; o.used = true; const l = o.p.slice(); let e = o; for (;;) { const k = key(e.tail, e.p[e.p.length - 1]); if (Math.abs(k - key(o.head, o.p[1])) < 2) break; e = find(e); if (!e) break; e.used = true; for (let i = 2; i < e.p.length; i++) l.push(e.p[i]); } if (l[0] === l[l.length - 2] && Math.abs(l[1] - l[l.length - 1]) < 0.02) l.length -= 2; if (l.length > 5) q.walls.push(l); } q.open = [];
}
const pairs = loops => loops.map(l => { const p = new Array(l.length / 2); for (let i = 0; i < p.length; i++) p[i] = [l[i * 2], l[i * 2 + 1]]; return p; });
/** Outlines of a region as flat lists of numbers. */
const flat = c => { if (c.isEmpty()) return []; const q = c._ToPolygonsPacked(), points = Float64Array.from(q.points), offsets = Uint32Array.from(q.offsets), l = []; for (let i = 0; i + 1 < offsets.length; i++) l.push(points.subarray(offsets[i] * 2, offsets[i + 1] * 2)); return l; };
