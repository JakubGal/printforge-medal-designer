// Models made from photographs, ironed. Their walls and roofs are crumpled like paper: small folds in and out all over, a hand wide. Here every face takes the direction of the
// flattest piece of surface around it, as long as it looks nearly the same way, and then the points move until all faces look where they should. Walls get flat, and edges stay edges.

const RAD = Math.PI / 180, clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;

/** Directions and sizes of all faces: { N: three numbers a face, A: its area }. */
function normals(pos, tri, N = new Float32Array(tri.length), A = new Float32Array(tri.length / 3)) {
  for (let i = 0; i < tri.length; i += 3) { const a = tri[i] * 3, b = tri[i + 1] * 3, c = tri[i + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z), k = l > 1e-12 ? 1 / l : 0; N[i] = x * k; N[i + 1] = y * k; N[i + 2] = z * k; A[i / 3] = l / 2; }
  return { N, A };
}

/**
 * Whether a model was made from photographs: the share of the length of its edges that are folds of 3 to 35 degrees, 0 when nearly all of them go one way, as on a dome or a round tower.
 * A drawn model has flat faces and sharp edges, and hardly any folds.
 */
export function crumpled({ pos, tri }) {
  const { N } = normals(pos, tri), known = new Map(), end = Math.min(tri.length, 300000); let all = 0, out = 0, into = 0; for (let i = 0; i < end; i++) {
    const m = i - i % 3, a = tri[i], b = tri[m + (i + 1) % 3], far = tri[m + (i + 2) % 3] * 3, k = Math.min(a, b) * 8388608 + Math.max(a, b), o = known.get(k); if (o === undefined) { known.set(k, m); continue; }
    const l = Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]), e = Math.acos(clamp(N[o] * N[m] + N[o + 1] * N[m + 1] + N[o + 2] * N[m + 2], -1, 1)) / RAD; all += l; if (e < 3 || e > 35) continue;
    if ((pos[far] - pos[a * 3]) * N[o] + (pos[far + 1] - pos[a * 3 + 1]) * N[o + 1] + (pos[far + 2] - pos[a * 3 + 2]) * N[o + 2] > 0) into += l; else out += l;
  }
  return Math.min(into, out) > 0.18 * all ? (into + out) / all : 0;
}

/** The same surface with one point for every cell of `d` metres: for scans with far more triangles than a print can show. */
function coarser({ pos, tri }, d) {
  const cells = new Map(), to = new Int32Array(pos.length / 3), S = [], n = []; for (let i = 0; i < to.length; i++) { const k = `${Math.floor(pos[i * 3] / d)},${Math.floor(pos[i * 3 + 1] / d)},${Math.floor(pos[i * 3 + 2] / d)}`; let c = cells.get(k); if (c === undefined) { cells.set(k, c = n.length); n.push(0); S.push(0, 0, 0); } to[i] = c; n[c]++; for (let q = 0; q < 3; q++) S[c * 3 + q] += pos[i * 3 + q]; }
  const P = new Float32Array(S.length), T = [], seen = new Set(); for (let i = 0; i < P.length; i++) P[i] = S[i] / n[i / 3 | 0]; for (let i = 0; i < tri.length; i += 3) { let [a, b, c] = [to[tri[i]], to[tri[i + 1]], to[tri[i + 2]]]; if (a === b || b === c || a === c) continue; while (a > b || a > c) [a, b, c] = [b, c, a]; const k = `${a} ${b} ${c}`; if (seen.has(k)) continue; seen.add(k); T.push(a, b, c); }
  return { pos: P, tri: new Uint32Array(T) };
}

/**
 * The ironed surface: { pos, tri } like the model. fine: the smallest thing in metres that the print can show; rounds: how often the directions are evened out; soft: how far apart, as the
 * difference of two directions, faces of one wall may look (0.36 is 20 degrees).
 */
export function ironed(model, { fine = 0.2, rounds = 12, moves = 12, soft = 0.36 } = {}) {
  let { pos, tri } = model; if (tri.length / 3 > 260000) ({ pos, tri } = coarser(model, clamp(fine, 0.12, 1.5))); const n = pos.length / 3, F = tri.length / 3, P = Float32Array.from(pos), { N, A } = normals(P, tri), C = new Float32Array(F * 3);
  const middles = () => { for (let f = 0; f < F; f++) { const a = tri[f * 3] * 3, b = tri[f * 3 + 1] * 3, c = tri[f * 3 + 2] * 3; for (let q = 0; q < 3; q++) C[f * 3 + q] = (P[a + q] + P[b + q] + P[c + q]) / 3; } }; middles();
  // the faces round every point, and round every face those that share a point with it: from[f] to from[f + 1] in list
  const at = new Uint32Array(n + 1); for (const v of tri) at[v + 1]++; for (let i = 0; i < n; i++) at[i + 1] += at[i]; const next = at.slice(), by = new Uint32Array(tri.length); for (let i = 0; i < tri.length; i++) by[next[tri[i]]++] = i / 3 | 0;
  let all = 0; for (let i = 0; i < tri.length; i++) all += at[tri[i] + 1] - at[tri[i]]; const list = new Uint32Array(all), from = new Uint32Array(F + 1), seen = new Int32Array(F).fill(-1); all = 0;
  for (let f = 0; f < F; f++) { for (let k = 0; k < 3; k++) { const v = tri[f * 3 + k]; for (let i = at[v], e = at[v + 1]; i < e; i++) { const g = by[i]; if (seen[g] !== f) { seen[g] = f; list[all++] = g; } } } from[f + 1] = all; }
  // what is near counts more, and big faces count more than small ones
  const far = (f, g) => (C[f * 3] - C[g * 3]) ** 2 + (C[f * 3 + 1] - C[g * 3 + 1]) ** 2 + (C[f * 3 + 2] - C[g * 3 + 2]) ** 2, share = new Float32Array(all); let wide = 0, m = 0; for (let f = 0; f < F; f += 7) { const g = list[from[f]]; if (g !== f) { wide += Math.sqrt(far(f, g)); m++; } } const near = -0.2 / Math.max(1e-6, wide / Math.max(1, m)) ** 2;
  for (let f = 0; f < F; f++) for (let i = from[f], e = from[f + 1]; i < e; i++) share[i] = A[list[i]] * Math.exp(far(f, list[i]) * near);
  const M = new Float32Array(F * 3), score = new Float32Array(F), G = new Float32Array(F * 3), Q = new Float32Array(F * 3), like = 0.25 / (soft * soft);
  for (let round = 0; round < rounds; round++) {
    // how the piece round every face looks, and how much its faces agree
    for (let f = 0, o = 0; f < F; f++, o += 3) { let x = 0, y = 0, z = 0, a = 0; for (let i = from[f], e = from[f + 1]; i < e; i++) { const g = list[i], w = A[g], h = g * 3; x += N[h] * w; y += N[h + 1] * w; z += N[h + 2] * w; a += w; } const l = Math.sqrt(x * x + y * y + z * z); score[f] = a > 0 ? l / a : 0; if (l > 0) { M[o] = x / l; M[o + 1] = y / l; M[o + 2] = z / l; } }
    // each face follows the flattest piece that it lies in: beside a ridge that is the one on its own side
    for (let f = 0, o = 0; f < F; f++, o += 3) { let b = f, s = score[f]; for (let i = from[f], e = from[f + 1]; i < e; i++) { const g = list[i]; if (score[g] > s) { s = score[g]; b = g; } } b *= 3; G[o] = M[b]; G[o + 1] = M[b + 1]; G[o + 2] = M[b + 2]; }
    for (let f = 0, o = 0; f < F; f++, o += 3) {
      const gx = G[o], gy = G[o + 1], gz = G[o + 2]; let x = 0, y = 0, z = 0; for (let i = from[f], e = from[f + 1]; i < e; i++) { const h = list[i] * 3, dx = G[h] - gx, dy = G[h + 1] - gy, dz = G[h + 2] - gz, u = 1 - (dx * dx + dy * dy + dz * dz) * like; if (u <= 0) continue; const w = share[i] * u * u; x += N[h] * w; y += N[h + 1] * w; z += N[h + 2] * w; }
      const l = Math.sqrt(x * x + y * y + z * z); if (l > 1e-12) { Q[o] = x / l; Q[o + 1] = y / l; Q[o + 2] = z / l; } else { Q[o] = N[o]; Q[o + 1] = N[o + 1]; Q[o + 2] = N[o + 2]; }
    }
    N.set(Q);
  }
  // the points move along these directions until every face lies as it should
  for (let round = 0; round < moves; round++) {
    if (round) middles(); for (let v = 0, o = 0; v < n; v++, o += 3) { const s = at[v], e = at[v + 1]; if (s === e) continue; let x = 0, y = 0, z = 0; for (let i = s; i < e; i++) { const g = by[i] * 3, d = N[g] * (C[g] - P[o]) + N[g + 1] * (C[g + 1] - P[o + 1]) + N[g + 2] * (C[g + 2] - P[o + 2]); x += N[g] * d; y += N[g + 1] * d; z += N[g + 2] * d; } P[o] += x / (e - s); P[o + 1] += y / (e - s); P[o + 2] += z / (e - s); }
  }
  return { pos: P, tri };
}

/**
 * The roofs of an ironed model, as one closed skin in its metres: { pos, tri, under }, under: 1 for the points of its lower side, which lie on the same spots as the upper ones: how thick the skin
 * is, says who uses it. null without any roof. ground(x, y): how high the ground lies there. A roof is a piece of surface that slopes, that is flat or bends one way only, like a cone, and that
 * lies high above the ground; rocks and bushes bend to and fro, those far up a little less. At its edge it falls away, while walls rise from a courtyard on a slope. What touches a roof and is smaller, like the end of a hipped one or a dormer, belongs to it.
 * tall: from which height in metres on something upright is a wall and not just a fold in a roof. tell: hears about every piece.
 */
export function roofs({ pos: p, tri }, { ground = () => 0, least = 14, tall = 0.8, tell } = {}) {
  const F = tri.length / 3, { N, A } = normals(p, tri), beside = new Int32Array(F * 3).fill(-1), open = new Map(), of = new Int32Array(F).fill(-1), list = [], near = Math.cos(14 * RAD), steepest = 0.2, slope = f => N[f * 3 + 2] > steepest && N[f * 3 + 2] < 0.975, after = i => i % 3 === 2 ? i - 2 : i + 1;
  for (let i = 0; i < tri.length; i++) { const q = tri[i], r = tri[after(i)], k = Math.min(q, r) * 8388608 + Math.max(q, r), o = open.get(k); if (o === undefined) open.set(k, i); else if (tri[o] === r) { beside[o] = i; beside[i] = o; open.delete(k); } }
  const dot = (g, h) => N[g * 3] * N[h * 3] + N[g * 3 + 1] * N[h * 3 + 1] + N[g * 3 + 2] * N[h * 3 + 2], grow = (f, id, fits) => { const l = [f]; of[f] = id; for (let i = 0; i < l.length; i++) for (let k = 0; k < 3; k++) { const o = beside[l[i] * 3 + k], g = o / 3 | 0; if (o >= 0 && of[g] < 0 && fits(g, l[i])) { of[g] = id; l.push(g); } } return l; };
  const mid = (g, q) => (p[tri[g * 3] * 3 + q] + p[tri[g * 3 + 1] * 3 + q] + p[tri[g * 3 + 2] * 3 + q]) / 3, reach = l => { let lo = Infinity, hi = -Infinity; for (const g of l) for (let k = 0; k < 3; k++) { const z = p[tri[g * 3 + k] * 3 + 2]; if (z < lo) lo = z; if (z > hi) hi = z; } return { lo, hi }; };
  for (let f = 0; f < F; f++) if (of[f] < 0 && slope(f)) {
    const faces = grow(f, list.length, (g, h) => slope(g) && dot(g, h) > near); let area = 0, up = 0, down = 0, falls = 0, rises = 0; for (const g of faces) area += A[g]; const q = { faces, area, ...reach(faces), rough: 9, low: -9, falls: 0, by: new Set() }; list.push(q); if (area < 1.5) continue;
    for (const g of faces) for (let k = 0; k < 3; k++) {
      const i = g * 3 + k, o = beside[i], h = o / 3 | 0; if (o < 0) continue; const a = tri[i] * 3, b = tri[after(i)] * 3, c = tri[after(after(o))] * 3, long = Math.hypot(p[a] - p[b], p[a + 1] - p[b + 1], p[a + 2] - p[b + 2]), over = (p[c] - p[a]) * N[g * 3] + (p[c + 1] - p[a + 1]) * N[g * 3 + 1] + (p[c + 2] - p[a + 2]) * N[g * 3 + 2] > 0;
      if (of[h] !== of[g]) { if (of[h] >= 0) q.by.add(of[h]); if (over) rises += long; else falls += long; continue; } if (o < i) continue; const e = Math.acos(Math.min(1, dot(g, h))); if (e < 5 * RAD) continue; if (over) down += e * long; else up += e * long;
    }
    const zs = faces.map(g => [mid(g, 2) - ground(mid(g, 0), mid(g, 1)), A[g]]).sort((a, b) => a[0] - b[0]); let i = 0, s = 0; while (i < zs.length - 1 && (s += zs[i][1]) < area * 0.1) i++; q.low = zs[i][0]; q.rough = Math.min(up, down) / area; q.falls = falls / (falls + rises || 1);
  }
  const calm = q => q.low > 4.5 && q.falls > (q.low < 20 ? 0.45 : 0.35) && q.rough < (q.low < 12 ? 0.1 : q.low < 18 ? 0.13 : 0.3), on = list.map(q => q.area >= (q.low > 18 ? 5 : least) && calm(q)); list.forEach((q, i) => { for (const j of q.by) list[j].by.add(i); });
  for (let more = true, n = 0; more && n < 3; n++) { more = false; list.forEach((q, i) => { if (!on[i] && q.area >= 1.5 && q.area < least && calm(q) && [...q.by].some(j => on[j] === true && q.lo > list[j].lo - 1.5)) { on[i] = 1; more = true; } }); for (let i = 0; i < on.length; i++) if (on[i] === 1) on[i] = true; }
  if (tell) list.forEach((q, i) => { if (q.area >= 1.5) tell({ ...q, on: on[i] }); }); if (!on.includes(true)) return null;
  // a spire is steep all around, much higher than wide, and gets narrower to its tip
  const spire = (l, { lo, hi }) => { let a = 0, up = 0, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (const g of l) { const x = mid(g, 0), y = mid(g, 1); a += A[g]; up += N[g * 3 + 2] * A[g]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return up > 0.08 * a && hi - lo > 1.3 * Math.max(x1 - x0, y1 - y0) && lo - ground((x0 + x1) / 2, (y0 + y1) / 2) > 9; };
  // 1: roof, 2: a wall that rises out of a roof or carries it. Small holes in the roofs are closed, up to the walls, and thin points go
  const is = new Uint8Array(F); list.forEach((q, i) => { if (on[i]) for (const g of q.faces) is[g] = 1; }); for (let f = 0; f < F; f++) if (of[f] < 0 && N[f * 3 + 2] <= steepest) { const l = grow(f, list.length, g => N[g * 3 + 2] <= steepest), z = reach(l); if (z.hi - z.lo < tall) continue; const v = spire(l, z) ? 1 : 2; for (const g of l) is[g] = v; }
  const steps = (n, may, by, v) => { for (let i = 0; i < n; i++) { const l = []; for (let f = 0; f < F; f++) if (may(f)) for (let k = 0; k < 3; k++) { const o = beside[f * 3 + k]; if (by(o < 0 ? 2 : is[o / 3 | 0])) { l.push(f); break; } } for (const f of l) is[f] = v; } }, seed = is.slice();
  steps(3, f => !is[f] && N[f * 3 + 2] > 0.1, v => v === 1, 1); steps(3, f => is[f] === 1 && !seed[f], v => !v, 0); const full = is.slice(); steps(2, f => is[f] === 1, v => v !== 1, 0); steps(2, f => full[f] === 1 && !is[f], v => v === 1, 1);
  // the skin: every point once for each fan of faces around it, so that pieces which touch in one point stay apart
  const lead = new Int32Array(F * 3), root = i => { while (lead[i] !== i) i = lead[i] = lead[lead[i]]; return i; }; for (let i = 0; i < lead.length; i++) lead[i] = i; for (let i = 0; i < beside.length; i++) { const o = beside[i]; if (o > i && is[i / 3 | 0] === 1 && is[o / 3 | 0] === 1) { lead[root(i)] = root(after(o)); lead[root(after(i))] = root(o); } }
  const to = new Map(), P = [], under = [], T = [], at = i => { const r = root(i); let n = to.get(r); if (n === undefined) { to.set(r, n = under.length); const v = tri[i] * 3; for (const u of [0, 1]) { P.push(p[v], p[v + 1], p[v + 2]); under.push(u); } } return n; };
  for (let f = 0; f < F; f++) if (is[f] === 1) { const [a, b, c] = [0, 1, 2].map(k => at(f * 3 + k)); T.push(a, b, c, a + 1, c + 1, b + 1); for (let k = 0; k < 3; k++) { const i = f * 3 + k, o = beside[i]; if (o >= 0 && is[o / 3 | 0] === 1) continue; const u = at(i), v = at(after(i)); T.push(u, u + 1, v + 1, u, v + 1, v); } }
  return T.length ? { pos: Float32Array.from(P), tri: Uint32Array.from(T), under: Uint8Array.from(under) } : null;
}
