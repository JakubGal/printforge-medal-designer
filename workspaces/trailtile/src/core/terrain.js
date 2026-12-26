// The ground: heights sampled on a grid in mm, cut exactly to the map window, and turned into closed solids.
import { blur, fill } from './raster.js';

/** Samples heights (metres) on a grid over a box in mm. at: where a tile lies in its picture; all tiles of a picture have their points on one common grid, so they meet in the same heights. */
export function sample(dem, place, box, g, smooth, at = null) {
  const [bx0, by0, bx1, by1] = box; let nx = Math.ceil((bx1 - bx0) / g) + 3, ny = Math.round((by1 - by0) / g) + 3;
  let x0 = (bx0 + bx1) / 2 - (nx - 1) / 2 * g + 0.0137, y0 = (by0 + by1) / 2 - (ny - 1) / 2 * g + (ny % 2 ? 0 : 0) + g * 0.5 * ((Math.round((by1 - by0) / g) + 3) % 2 ? 0 : 0) + 0.0091;
  if (at) { const i = Math.floor((bx0 + at[0]) / g) - 1, j = Math.floor((by0 + at[1]) / g) - 1; nx = Math.ceil((bx1 + at[0]) / g) + 2 - i; ny = Math.ceil((by1 + at[1]) / g) + 2 - j; x0 = i * g - at[0] + 0.0137; y0 = j * g - at[1] + 0.0091; }
  const { data, W, H } = dem, h = new Float32Array(nx * ny);
  // affine: mm -> dem pixel
  const p0 = dem.px(...place.mmToWorld(0, 0)), px = dem.px(...place.mmToWorld(1, 0)), py = dem.px(...place.mmToWorld(0, 1)), ax = px[0] - p0[0], bx = px[1] - p0[1], ay = py[0] - p0[0], by = py[1] - p0[1];
  const step = Math.hypot(ax, bx) * g, src = step > 1.3 ? blur(data, W, H, step * 0.42) : data;
  const cub = t => [((-0.5 * t + 1) * t - 0.5) * t, (1.5 * t - 2.5) * t * t + 1, ((-1.5 * t + 2) * t + 0.5) * t, (0.5 * t - 0.5) * t * t];
  for (let j = 0, q = 0; j < ny; j++) for (let i = 0; i < nx; i++, q++) {
    const x = x0 + i * g, y = y0 + j * g, u = Math.max(1, Math.min(W - 3.001, p0[0] + x * ax + y * ay)), v = Math.max(1, Math.min(H - 3.001, p0[1] + x * bx + y * by)), iu = u | 0, iv = v | 0, a = cub(u - iu), b = cub(v - iv); let s = 0;
    for (let k = 0; k < 4; k++) { const o = (iv + k - 1) * W + iu - 1; s += b[k] * (a[0] * src[o] + a[1] * src[o + 1] + a[2] * src[o + 2] + a[3] * src[o + 3]); }
    h[q] = s;
  }
  return { x0, y0, nx, ny, g, h: smooth ? blur(h, nx, ny, smooth) : h };
}

/** Height (or anything on the grid) at a point, straight between grid points along the same diagonal as the mesh. */
export function heightAt(G, z, x, y) {
  let u = (x - G.x0) / G.g, v = (y - G.y0) / G.g; u = u < 0 ? 0 : u > G.nx - 1.001 ? G.nx - 1.001 : u; v = v < 0 ? 0 : v > G.ny - 1.001 ? G.ny - 1.001 : v;
  const i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * G.nx + i, z00 = z[o], z10 = z[o + 1], z01 = z[o + G.nx], z11 = z[o + G.nx + 1];
  return a >= b ? z00 + (z10 - z00) * a + (z11 - z10) * b : z00 + (z11 - z01) * a + (z01 - z00) * b;
}

/**
 * The grid cut to a convex window: {x, y, z, tri, loop}. Points on the rim are shared between neighbouring
 * triangles, so every solid built from it is closed.
 */
export function cut(G, z, poly) {
  const { x0, y0, nx, ny, g } = G, room = nx * ny + 60000, X = new Float64Array(room), Y = new Float64Array(room), Z = new Float32Array(room), T = new Uint32Array(nx * ny * 6 + 400000), ids = new Int32Array(nx * ny).fill(-1), rim = new Map(), cells = new Map(), q = 1e4; let N = 0, M = 0;
  const n = poly.length, E = poly.map((p, i) => { const r = poly[(i + 1) % n], l = Math.hypot(r[0] - p[0], r[1] - p[1]), a = (r[1] - p[1]) / l, b = -(r[0] - p[0]) / l; return [a, b, a * p[0] + b * p[1]]; });
  const add = (x, y, v) => { X[N] = x; Y[N] = y; Z[N] = v; return N++; };
  const node = (i, j) => { const o = j * nx + i; return ids[o] >= 0 ? ids[o] : (ids[o] = add(x0 + i * g, y0 + j * g, z[o])); };
  // Places that lie next to each other become one point. Which one is settled only once for every place: all triangles around it have to agree, or the ground has a hole.
  const rimPoint = p => {
    const fi = (p[0] - x0) / g, fj = (p[1] - y0) / g, i = Math.round(fi), j = Math.round(fj);
    if (Math.abs(fi - i) < 1e-6 && Math.abs(fj - j) < 1e-6) return node(i, j);
    const own = p[0].toFixed(8) + ' ' + p[1].toFixed(8); let id = rim.get(own); if (id !== undefined) return id; const kx = Math.round(p[0] * q), ky = Math.round(p[1] * q), here = kx * 1e8 + ky;
    for (let a = -1; a <= 1 && id === undefined; a++) for (let b = -1; b <= 1 && id === undefined; b++) id = cells.get(here + a * 1e8 + b)?.find(k => Math.abs(X[k] - p[0]) < 3e-5 && Math.abs(Y[k] - p[1]) < 3e-5);
    if (id === undefined) { id = add(p[0], p[1], heightAt(G, z, p[0], p[1])); if (cells.has(here)) cells.get(here).push(id); else cells.set(here, [id]); } rim.set(own, id); return id;
  };
  // which grid cells lie completely inside
  const L = new Float64Array(ny), R = new Float64Array(ny), full = new Uint8Array(nx * ny), part = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++) { const y = y0 + j * g; let a = -1e9, b = 1e9; for (const [nxx, nyy, d] of E) { const r = d - nyy * y; if (Math.abs(nxx) < 1e-12) { if (r < 0) a = 1e9; } else if (nxx > 0) b = Math.min(b, r / nxx); else a = Math.max(a, r / nxx); } L[j] = a; R[j] = b; }
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const xa = x0 + i * g, xb = xa + g, in0 = xa >= L[j] && xa <= R[j], in1 = xb >= L[j] && xb <= R[j], in2 = xa >= L[j + 1] && xa <= R[j + 1], in3 = xb >= L[j + 1] && xb <= R[j + 1];
    if (in0 && in1 && in2 && in3) full[j * nx + i] = 1; else if (in0 || in1 || in2 || in3 || !(xb < Math.min(L[j], L[j + 1]) || xa > Math.max(R[j], R[j + 1]) || (L[j] > R[j] && L[j + 1] > R[j + 1]))) part[j * nx + i] = 1;
  }
  for (const p of poly) { const o = Math.floor((p[1] - y0) / g) * nx + Math.floor((p[0] - x0) / g); full[o] = 0; part[o] = 1; }
  // edges that have no partner yet; what is left at the end is the rim
  const open = new Map(), key = (a, b) => a * 4194304 + b, edge = (a, b) => { const r = key(b, a); if (open.has(r)) open.delete(r); else open.set(key(a, b), [a, b]); };
  const tri = (a, b, c) => { T[M++] = a; T[M++] = b; T[M++] = c; edge(a, b); edge(b, c); edge(c, a); };
  const clip = P => {
    const bx0 = Math.min(P[0][0], P[1][0], P[2][0]) - 1e-9, bx1 = Math.max(P[0][0], P[1][0], P[2][0]) + 1e-9, by0 = Math.min(P[0][1], P[1][1], P[2][1]) - 1e-9, by1 = Math.max(P[0][1], P[1][1], P[2][1]) + 1e-9;
    for (const [a, b, d] of E) {
      if (Math.max(a * bx0, a * bx1) + Math.max(b * by0, b * by1) <= d) continue;
      const out = [];
      for (let i = 0; i < P.length; i++) {
        const p = P[i], r = P[(i + 1) % P.length], sp = a * p[0] + b * p[1] - d, sr = a * r[0] + b * r[1] - d;
        if (sp <= 0) out.push(p);
        if ((sp < 0 && sr > 0) || (sp > 0 && sr < 0)) { const [f, h, sf, sh] = p[0] < r[0] || (p[0] === r[0] && p[1] < r[1]) ? [p, r, sp, sr] : [r, p, sr, sp], t = sf / (sf - sh); out.push([f[0] + (h[0] - f[0]) * t, f[1] + (h[1] - f[1]) * t]); }
      }
      P = out; if (P.length < 3) return;
    }
    const id = P.map(rimPoint).filter((v, i, s) => v !== s[(i + s.length - 1) % s.length]);
    for (let i = 1; i < id.length - 1; i++) if (id[0] !== id[i] && id[i] !== id[i + 1] && id[0] !== id[i + 1]) tri(id[0], id[i], id[i + 1]);
  };
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = j * nx + i;
    if (full[o]) {
      const a = node(i, j), b = node(i + 1, j), c = node(i + 1, j + 1), d = node(i, j + 1); T[M++] = a; T[M++] = b; T[M++] = c; T[M++] = a; T[M++] = c; T[M++] = d;
      if (!full[o - nx]) edge(a, b); if (!full[o + 1]) edge(b, c); if (!full[o + nx]) edge(c, d); if (!full[o - 1]) edge(d, a);
    } else if (part[o]) { const xa = x0 + i * g, ya = y0 + j * g, xb = xa + g, yb = ya + g; clip([[xa, ya], [xb, ya], [xb, yb]]); clip([[xa, ya], [xb, yb], [xa, yb]]); }
  }
  const next = new Map(); for (const [a, b] of open.values()) next.set(a, b);
  const loops = []; while (next.size) { let v = next.keys().next().value; const l = []; while (next.has(v)) { l.push(v); const w = next.get(v); next.delete(v); v = w; } loops.push(l); }
  loops.sort((a, b) => b.length - a.length);
  return { n: N, x: Float32Array.from(X.subarray(0, N)), y: Float32Array.from(Y.subarray(0, N)), z: Z.slice(0, N), tri: T.slice(0, M), loop: Uint32Array.from(loops[0] || []), holes: loops.length - 1 };
}

/** A closed solid between two surfaces over the patch. lo / hi: a height or a function of the vertex index. */
export function between(tin, lo, hi) {
  const { n, x, y, tri, loop } = tin, flat = typeof lo === 'number', m = loop.length, at = (f, i) => typeof f === 'number' ? f : f(i);
  const V = new Float32Array((n + (flat ? m + 1 : n)) * 3), F = new Uint32Array(tri.length + m * 6 + (flat ? m * 3 : tri.length));
  for (let i = 0; i < n; i++) { V[i * 3] = x[i]; V[i * 3 + 1] = y[i]; V[i * 3 + 2] = at(hi, i); }
  F.set(tri); let f = tri.length;
  if (flat) {
    let cx = 0, cy = 0; for (let i = 0; i < m; i++) { const v = loop[i], o = (n + i) * 3; V[o] = x[v]; V[o + 1] = y[v]; V[o + 2] = lo; cx += x[v]; cy += y[v]; }
    const c = n + m; V[c * 3] = cx / m; V[c * 3 + 1] = cy / m; V[c * 3 + 2] = lo;
    for (let i = 0; i < m; i++) { const j = (i + 1) % m; F[f++] = c; F[f++] = n + j; F[f++] = n + i; F[f++] = loop[i]; F[f++] = n + i; F[f++] = n + j; F[f++] = loop[i]; F[f++] = n + j; F[f++] = loop[j]; }
  } else {
    for (let i = 0; i < n; i++) { const o = (n + i) * 3; V[o] = x[i]; V[o + 1] = y[i]; V[o + 2] = at(lo, i); }
    for (let i = 0; i < tri.length; i += 3) { F[f++] = n + tri[i]; F[f++] = n + tri[i + 2]; F[f++] = n + tri[i + 1]; }
    for (let i = 0; i < m; i++) { const a = loop[i], b = loop[(i + 1) % m]; F[f++] = a; F[f++] = n + a; F[f++] = n + b; F[f++] = a; F[f++] = n + b; F[f++] = b; }
  }
  return { verts: V, tris: F };
}

/** Rings where a grid passes a level, high ground on the left (closed at the grid's edge). */
export function contours(G, z, level) {
  const { x0, y0, nx, ny, g } = G, W = nx + 2, H = ny + 2, val = (i, j) => i < 1 || j < 1 || i > nx || j > ny ? -1e6 : z[(j - 1) * nx + i - 1] - level, seg = new Map();
  const cross = (i, j, k) => k === 0 ? [i + clampT(val(i, j), val(i + 1, j)), j] : [i, j + clampT(val(i, j), val(i, j + 1))];
  const pts = new Map(), pt = (i, j, k) => { const q = (j * W + i) * 2 + k; if (!pts.has(q)) { const [u, v] = cross(i, j, k); pts.set(q, [x0 + (u - 1) * g, y0 + (v - 1) * g]); } return q; };
  // which points lie above, two rows at a time: most cells are all above or all below and pass quickly
  let low = new Uint8Array(W), up = new Uint8Array(W); const put = (p, q) => seg.set(p, q);
  for (let j = 0; j < H - 1; j++) {
    up.fill(0); if (j < ny) for (let i = 0, o = j * nx; i < nx; i++) if (z[o + i] - level >= 0) up[i + 1] = 1;
    for (let i = 0; i < W - 1; i++) {
      const s = low[i] | low[i + 1] << 1 | up[i + 1] << 2 | up[i] << 3; if (!s || s === 15) continue;
      const B = () => pt(i, j, 0), Rr = () => pt(i + 1, j, 1), Tt = () => pt(i, j + 1, 0), Ll = () => pt(i, j, 1);
      if (s === 1) put(B(), Ll()); else if (s === 2) put(Rr(), B()); else if (s === 3) put(Rr(), Ll()); else if (s === 4) put(Tt(), Rr());
      else if (s === 5) { put(B(), Ll()); put(Tt(), Rr()); } else if (s === 6) put(Tt(), B()); else if (s === 7) put(Tt(), Ll()); else if (s === 8) put(Ll(), Tt());
      else if (s === 9) put(B(), Tt()); else if (s === 10) { put(Rr(), B()); put(Ll(), Tt()); } else if (s === 11) put(Rr(), Tt()); else if (s === 12) put(Ll(), Rr()); else if (s === 13) put(B(), Rr()); else put(Ll(), B());
    }
    [low, up] = [up, low];
  }
  const rings = []; for (const s of seg.keys()) { const r = []; let v = s; for (let w; (w = seg.get(v)) !== undefined; v = w) { r.push(pts.get(v)); seg.delete(v); } if (r.length > 3) rings.push(r); } return rings;
}
const clampT = (a, b) => Math.max(0.001, Math.min(0.999, a / (a - b)));

/** Which grid points lie in an area (rings in mm): Uint8Array over the grid. */
export function mark(G, rings, out = new Uint8Array(G.nx * G.ny), value = 1) { fill(out, G.nx, G.ny, rings.map(r => r.map(p => [(p[0] - G.x0) / G.g + 0.5, (p[1] - G.y0) / G.g + 0.5])), value); return out; }

/** Is a point inside a convex outline, at least d from its edge? */
export function within(poly, x, y, d = 0) { for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const ax = poly[j][0], ay = poly[j][1], bx = poly[i][0], by = poly[i][1]; if ((bx - ax) * (y - ay) - (by - ay) * (x - ax) < d * Math.hypot(bx - ax, by - ay)) return false; } return true; }

/** The height of the plate that a point of the smooth ground belongs to. */
export const plateOf = (h, base, step) => base + step * Math.max(0, Math.floor((h - base) / step + 1e-6));
/** Plates on the grid. wide: every edge moves one grid point down the slope, so what lies on the ground never sinks into a plate. */
export function stacked(G, H, base, step, wide) {
  const { nx, ny } = G, p = new Float32Array(H.length); for (let i = 0; i < p.length; i++) p[i] = plateOf(H[i], base, step); if (!wide) return p;
  const a = new Float32Array(p.length), b = new Float32Array(p.length); for (let j = 0, o = 0; j < ny; j++) for (let i = 0; i < nx; i++, o++) a[o] = Math.max(p[i ? o - 1 : o], p[o], p[i < nx - 1 ? o + 1 : o]);
  for (let j = 0, o = 0; j < ny; j++) for (let i = 0; i < nx; i++, o++) b[o] = Math.max(a[j ? o - nx : o], a[o], a[j < ny - 1 ? o + nx : o]); return b;
}
/** Stacked plates: the patch (with the smooth heights as z) is cut exactly along its contour lines, with an upright wall at each of them. */
export function terraced(tin, base, step) {
  const { n, x, y, z, tri, loop } = tin, h = new Float64Array(n), lev = new Int32Array(n);
  for (let i = 0; i < n; i++) { let v = (z[i] - base) / step; const r = Math.round(v); if (r >= 1 && Math.abs(v - r) < 1e-3) v = r + 1e-3; h[i] = v; lev[i] = Math.max(0, Math.floor(v)); }
  let cuts = 0; for (let i = 0; i < tri.length; i += 3) { const a = lev[tri[i]], b = lev[tri[i + 1]], c = lev[tri[i + 2]]; cuts += Math.max(a, b, c) - Math.min(a, b, c); }
  const X = new Float32Array(n + cuts * 4 + 8), Y = new Float32Array(X.length), Z = new Float32Array(X.length), T = new Uint32Array(tri.length + cuts * 24), at = new Map(); X.set(x); Y.set(y); for (let i = 0; i < n; i++) Z[i] = base + lev[i] * step; let N = n, M = 0;
  // where an edge passes level m: the point on the lower plate; the one on the upper plate follows it
  const cross = (u, v, m) => { if (u > v) { const w = u; u = v; v = w; } const k = (u * n + v) * 64 + (m & 63); let id = at.get(k); if (id === undefined) { const t = (m - h[u]) / (h[v] - h[u]); id = N; for (const l of [m - 1, m]) { X[N] = x[u] + (x[v] - x[u]) * t; Y[N] = y[u] + (y[v] - y[u]) * t; Z[N++] = base + l * step; } at.set(k, id); } return id; };
  const put = (a, b, c) => { T[M++] = a; T[M++] = b; T[M++] = c; };
  for (let i = 0; i < tri.length; i += 3) {
    const v = [tri[i], tri[i + 1], tri[i + 2]], l = v.map(q => lev[q]), lo = Math.min(...l), hi = Math.max(...l); if (lo === hi) { put(...v); continue; }
    for (let k = lo; k <= hi; k++) {
      const P = []; let into = -1, out = -1;
      for (let e = 0; e < 3; e++) { const a = v[e], b = v[(e + 1) % 3], la = l[e], lb = l[(e + 1) % 3]; if (la === k) P.push(a);
        if (la < k && lb >= k) { into = cross(a, b, k); P.push(into + 1); } if (la <= k && lb > k) P.push(cross(a, b, k + 1)); if (la > k && lb <= k) P.push(cross(a, b, k + 1)); if (la >= k && lb < k) { out = cross(a, b, k); P.push(out + 1); } }
      for (let q = 1; q < P.length - 1; q++) put(P[0], P[q], P[q + 1]); if (into >= 0 && out >= 0) { put(out, into, into + 1); put(out, into + 1, out + 1); }
    }
  }
  const rim = []; for (let i = 0; i < loop.length; i++) { const a = loop[i], b = loop[(i + 1) % loop.length]; rim.push(a); for (let m = lev[a] + 1; m <= lev[b]; m++) { const c = cross(a, b, m); rim.push(c, c + 1); } for (let m = lev[a]; m > lev[b]; m--) { const c = cross(a, b, m); rim.push(c + 1, c); } }
  return { n: N, x: X.slice(0, N), y: Y.slice(0, N), z: Z.slice(0, N), tri: T.slice(0, M), loop: Uint32Array.from(rim), holes: tin.holes };
}

/** Folded-paper mountains: a few hundred points that matter most, joined by flat triangles. */
export const facets = (G, H, inner, spacing) => folds(G, H, inner.length > 12 ? [] : inner.map((a, i) => [a, inner[(i + 1) % inner.length]]), spacing).z;
/** The heights of such mountains on a grid. H: the ground itself, for spots beside all triangles. */
export function folded(G, H, pts, T) {
  const { x0, y0, nx, ny, g } = G, z = new Float32Array(nx * ny).fill(NaN); for (const [a, b, c] of T) { const [ax, ay, az] = pts[a], [bx, by, bz] = pts[b], [cx, cy, cz] = pts[c], d = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (Math.abs(d) < 1e-9) continue; const i0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) - x0) / g - 1e-6)), i1 = Math.min(nx - 1, Math.floor((Math.max(ax, bx, cx) - x0) / g + 1e-6)), j0 = Math.max(0, Math.ceil((Math.min(ay, by, cy) - y0) / g - 1e-6)), j1 = Math.min(ny - 1, Math.floor((Math.max(ay, by, cy) - y0) / g + 1e-6)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = x0 + i * g - ax, y = y0 + j * g - ay, u = (x * (cy - ay) - y * (cx - ax)) / d, v = ((bx - ax) * y - (by - ay) * x) / d; if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6) z[j * nx + i] = az + (bz - az) * u + (cz - az) * v; } } for (let o = 0; o < z.length; o++) if (z[o] !== z[o]) z[o] = H[o]; return z;
}
/** Looks for these points: {pts: [[x, y, height]], tris, z: the heights on the grid}. edges: lines along which the rim is straight; most: how many points a round may add, thin: only every so many points of the grid are looked at. */
export function folds(G, H, edges, spacing, most = 160, thin = 1) {
  const { x0, y0, nx, ny, g } = G, X = x0 + (nx - 1) * g, Y = y0 + (ny - 1) * g, pts = [], at = (x, y) => heightAt(G, H, x, y), add = (x, y) => pts.push([x, y, at(x, y)]);
  for (const [x, y] of [[x0, y0], [X, y0], [X, Y], [x0, Y]]) add(x, y);
  for (const [a, b] of edges) { const m = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / spacing / 1.3)); for (let k = 0; k < m; k++) add(a[0] + (b[0] - a[0]) * k / m, a[1] + (b[1] - a[1]) * k / m); }
  const st = Math.max(thin, Math.round(spacing / 6 / g)); let tris = delaunay(pts), z = folded(G, H, pts, tris);
  for (let round = 0; round < 7; round++) {
    const min = spacing * (round < 2 ? 1.9 : round < 4 ? 1.3 : 0.9), cand = []; for (let j = st; j < ny - st; j += st) for (let i = st; i < nx - st; i += st) { const o = j * nx + i; cand.push([Math.abs(H[o] - z[o]), x0 + i * g, y0 + j * g]); }
    cand.sort((a, b) => b[0] - a[0]); const floor = cand[0]?.[0] * 0.12, cell = min, grid = new Map(), key = (x, y) => Math.floor((x - x0) / cell) * 4096 + Math.floor((y - y0) / cell); for (const p of pts) { const k = key(p[0], p[1]); grid.has(k) ? grid.get(k).push(p) : grid.set(k, [p]); }
    let put = 0; for (const [e, x, y] of cand) { if (e < floor || put > most) break; let ok = true; const a = Math.floor((x - x0) / cell), b = Math.floor((y - y0) / cell); for (let i = a - 1; ok && i <= a + 1; i++) for (let j = b - 1; ok && j <= b + 1; j++) for (const p of grid.get(i * 4096 + j) || []) if ((p[0] - x) ** 2 + (p[1] - y) ** 2 < min * min) { ok = false; break; } if (!ok) continue; const p = [x, y, at(x, y)]; pts.push(p); const k = a * 4096 + b; grid.has(k) ? grid.get(k).push(p) : grid.set(k, [p]); put++; }
    if (!put) break; tris = delaunay(pts); z = folded(G, H, pts, tris);
  }
  return { pts, tris, z };
}
/** Delaunay triangles of a few hundred points (Bowyer and Watson). */
function delaunay(P) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of P) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); } const d = Math.max(x1 - x0, y1 - y0) * 20, mx = (x0 + x1) / 2, my = (y0 + y1) / 2, n = P.length, Q = P.map((p, i) => [p[0] + Math.sin(i * 12.9898) * 1e-5, p[1] + Math.sin(i * 78.233) * 1e-5]).concat([[mx - d, my - d], [mx + d, my - d], [mx, my + d]]);
  const circ = (a, b, c) => { const [ax, ay] = Q[a], bx = Q[b][0] - ax, by = Q[b][1] - ay, cx = Q[c][0] - ax, cy = Q[c][1] - ay, D = 2 * (bx * cy - by * cx), B = bx * bx + by * by, C = cx * cx + cy * cy, ux = (cy * B - by * C) / D, uy = (bx * C - cx * B) / D; return { a, b, c, x: ax + ux, y: ay + uy, r: ux * ux + uy * uy }; };
  const order = Array.from({ length: n }, (_, i) => i).sort((p, q) => Q[p][0] - Q[q][0]); let open = [circ(n, n + 1, n + 2)]; const done = [];
  for (const i of order) {
    const [x, y] = Q[i], edges = new Map(), keep = []; for (const t of open) { const dx = x - t.x; if (dx > 0 && dx * dx > t.r) { done.push(t); continue; } if (dx * dx + (y - t.y) ** 2 >= t.r) { keep.push(t); continue; } for (const [p, q] of [[t.a, t.b], [t.b, t.c], [t.c, t.a]]) { const k = q * 65536 + p; if (edges.has(k)) edges.delete(k); else edges.set(p * 65536 + q, [p, q]); } }
    for (const [p, q] of edges.values()) keep.push(circ(p, q, i)); open = keep;
  }
  return done.concat(open).filter(t => t.a < n && t.b < n && t.c < n).map(t => [t.a, t.b, t.c]);
}
