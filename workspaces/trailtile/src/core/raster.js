// Pixel tools shared by the engine: filling shapes, exact distances, blurring, finding pieces.

/** Fills rings ([x, y] in pixels) into a mask with the non-zero rule; value is written where the shape covers a pixel centre. */
export function fill(mask, W, H, rings, value = 1) {
  let y0 = Infinity, y1 = -Infinity, n = 0;
  for (const r of rings) { n += r.length; for (const p of r) { if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; } }
  const a = Math.max(0, Math.ceil(y0 - 0.5)), b = Math.min(H - 1, Math.floor(y1 - 0.5));
  if (b < a) return;
  const rows = b - a + 1, count = new Uint32Array(rows + 1), edges = new Float64Array(n * 4); let m = 0;
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const p = r[j], q = r[i]; if (p[1] === q[1]) continue;
    const lo = Math.max(a, Math.ceil(Math.min(p[1], q[1]) - 0.5)), hi = Math.min(b, Math.ceil(Math.max(p[1], q[1]) - 0.5) - 1);
    if (hi < lo) continue;
    edges[m] = lo; edges[m + 1] = hi; const k = (q[0] - p[0]) / (q[1] - p[1]); edges[m + 2] = p[0] + (lo + 0.5 - p[1]) * k; edges[m + 3] = q[1] > p[1] ? k : k + 1e9; m += 4;
    count[lo - a]++; if (hi + 1 - a <= rows) count[hi + 1 - a]--;
  }
  for (let i = 1; i <= rows; i++) count[i] = (count[i] + count[i - 1]) >>> 0;
  const start = new Uint32Array(rows + 1); for (let i = 0; i < rows; i++) start[i + 1] = start[i] + count[i];
  const xs = new Float32Array(start[rows]), dir = new Int8Array(start[rows]), at = start.slice();
  for (let e = 0; e < m; e += 4) {
    let k = edges[e + 3], d = 1; if (k > 5e8) { k -= 1e9; d = -1; }
    for (let y = edges[e] - a, x = edges[e + 2], end = edges[e + 1] - a; y <= end; y++, x += k) { const q = at[y]++; xs[q] = x; dir[q] = d; }
  }
  for (let y = 0; y < rows; y++) {
    const s = start[y], e = start[y + 1];
    for (let i = s + 1; i < e; i++) { const x = xs[i], d = dir[i]; let j = i - 1; while (j >= s && xs[j] > x) { xs[j + 1] = xs[j]; dir[j + 1] = dir[j]; j--; } xs[j + 1] = x; dir[j + 1] = d; }
    const row = (y + a) * W; let w = 0;
    for (let i = s; i < e - 1; i++) { w += dir[i]; if (w) { const l = Math.max(0, Math.ceil(xs[i] - 0.5)), r = Math.min(W, Math.ceil(xs[i + 1] - 0.5)); if (r > l) mask.fill(value, row + l, row + r); } }
  }
}

/** Squared distance (pixels) from every pixel to the nearest pixel where on(i) is true; 1e12 when there is none. */
export function distance2(W, H, on) {
  const INF = 1e12, f = new Float32Array(W * H), up = new Int32Array(W).fill(-1e8);
  // first the way up and down to the nearest one in the same column, row by row, so the memory is read in order
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) { if (on(i)) up[x] = y; f[i] = y - up[x]; }
  up.fill(1e8); for (let y = H - 1; y >= 0; y--) for (let x = 0, i = y * W; x < W; x++, i++) { if (f[i] === 0) up[x] = y; const d = up[x] - y; if (d < f[i]) f[i] = d; }
  // then along each row the lowest of the parabolas that stand on these
  const v = new Int32Array(W), z = new Float64Array(W + 1), g = new Float64Array(W);
  for (let y = 0; y < H; y++) {
    const o = y * W; let k = -1; for (let q = 0; q < W; q++) { const d = f[o + q]; if (d > 1e7) continue; const h = g[q] = d * d; let s = -INF; while (k >= 0) { const p = v[k]; s = (h + q * q - g[p] - p * p) / (2 * q - 2 * p); if (s > z[k]) break; k--; } if (k < 0) s = -INF; v[++k] = q; z[k] = s; }
    if (k < 0) { f.fill(INF, o, o + W); continue; } z[k + 1] = INF; let i = 0; for (let q = 0; q < W; q++) { while (z[i + 1] < q) i++; const d = q - v[i]; f[o + q] = d * d + g[v[i]]; }
  }
  return f;
}

/** Gaussian blur of a Float32Array (three box passes), edges held. */
export function blur(a, W, H, sigma) {
  if (sigma < 0.3) return a.slice();
  const r = Math.max(1, Math.round(Math.sqrt(sigma * sigma * 4 + 1) / 2 - 0.5)), w = 2 * r + 1; let src = a, tmp = new Float32Array(W * H), out = new Float32Array(W * H);
  for (let k = 0; k < 3; k++) {
    for (let y = 0; y < H; y++) { const o = y * W; let s = 0; for (let i = -r; i <= r; i++) s += src[o + Math.max(0, Math.min(W - 1, i))]; for (let x = 0; x < W; x++) { tmp[o + x] = s / w; s += src[o + Math.min(W - 1, x + r + 1)] - src[o + Math.max(0, x - r)]; } }
    for (let x = 0; x < W; x++) { let s = 0; for (let i = -r; i <= r; i++) s += tmp[Math.max(0, Math.min(H - 1, i)) * W + x]; for (let y = 0; y < H; y++) { out[y * W + x] = s / w; s += tmp[Math.min(H - 1, y + r + 1) * W + x] - tmp[Math.max(0, y - r) * W + x]; } }
    src = out;
  }
  return out;
}

/** Connected pieces of a mask (4-neighbour): {ids: Int32Array (0 = none), sizes: [0, n1, n2, ...]}. */
export function pieces(mask, W, H, test = v => v) {
  const ids = new Int32Array(W * H), sizes = [0], stack = new Int32Array(W * H);
  for (let s = 0; s < ids.length; s++) {
    if (ids[s] || !test(mask[s])) continue;
    const id = sizes.length; let top = 0, n = 0; stack[top++] = s; ids[s] = id;
    while (top) {
      const i = stack[--top], x = i % W; n++;
      if (x > 0 && !ids[i - 1] && test(mask[i - 1])) { ids[i - 1] = id; stack[top++] = i - 1; }
      if (x < W - 1 && !ids[i + 1] && test(mask[i + 1])) { ids[i + 1] = id; stack[top++] = i + 1; }
      if (i >= W && !ids[i - W] && test(mask[i - W])) { ids[i - W] = id; stack[top++] = i - W; }
      if (i < W * (H - 1) && !ids[i + W] && test(mask[i + W])) { ids[i + W] = id; stack[top++] = i + W; }
    }
    sizes.push(n);
  }
  return { ids, sizes };
}

let scratch = new Float32Array(4096);
/** Calls put(pixel, share) for every pixel that a shape touches; share is the exact part of the pixel it covers. Every edge leaves in its rows what lies to its right, and added up along a row that is the share. whole(from, to), if it is given, hears of the pixels of a row that are covered completely. */
export function cover(W, H, rings, put, whole = null) {
  let ax = Infinity, ay = Infinity, bx = -Infinity, by = -Infinity; for (const ring of rings) for (const p of ring) { if (p[0] < ax) ax = p[0]; if (p[0] > bx) bx = p[0]; if (p[1] < ay) ay = p[1]; if (p[1] > by) by = p[1]; }
  const x0 = Math.max(0, Math.floor(ax)), y0 = Math.max(0, Math.floor(ay)), w = Math.min(W, Math.ceil(bx)) - x0 + 2, h = Math.min(H, Math.ceil(by)) - y0; if (w <= 2 || h <= 0) return;
  if (scratch.length < w * h) scratch = new Float32Array(w * h * 2); const acc = scratch; acc.fill(0, 0, w * h);
  for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    let px = ring[j][0] - x0, py = ring[j][1] - y0, qx = ring[i][0] - x0, qy = ring[i][1] - y0; if (py === qy) continue; let dir = 1; if (py > qy) { dir = -1; [px, py, qx, qy] = [qx, qy, px, py]; }
    const k = (qx - px) / (qy - py); let x = py < 0 ? px - py * k : px;
    for (let y = Math.max(0, Math.floor(py)), end = Math.min(h, Math.ceil(qy)); y < end; y++) {
      const o = y * w, dy = Math.min(y + 1, qy) - Math.max(y, py), xn = x + k * dy, t = dy * dir; let lo = Math.max(0, Math.min(w - 2, Math.min(x, xn))), hi = Math.max(0, Math.min(w - 2, Math.max(x, xn))); x = xn;
      const l = Math.floor(lo), r = Math.ceil(hi); if (r <= l + 1) { const m = (lo + hi) / 2 - l; acc[o + l] += t - t * m; acc[o + l + 1] += t * m; continue; }
      const s = 1 / (hi - lo), f = lo - l, a0 = 0.5 * s * (1 - f) * (1 - f), g = hi - r + 1, am = 0.5 * s * g * g; acc[o + l] += t * a0;
      if (r === l + 2) acc[o + l + 1] += t * (1 - a0 - am); else { const a1 = s * (1.5 - f); acc[o + l + 1] += t * (a1 - a0); for (let c = l + 2; c < r - 1; c++) acc[o + c] += t * s; acc[o + r - 1] += t * (1 - (a1 + (r - l - 3) * s) - am); } acc[o + r] += t * am;
    }
  }
  for (let y = 0; y < h; y++) { let s = 0; const o = y * w, q = (y + y0) * W + x0; for (let c = 0; c < w - 2; c++) { s += acc[o + c]; const v = Math.min(1, Math.abs(s)); if (v <= 0.003) { while (c < w - 3 && acc[o + c + 1] === 0) c++; continue; } if (!whole || v < 0.997) { put(q + c, v); continue; } const a = c; while (c < w - 3 && acc[o + c + 1] === 0) c++; whole(q + a, q + c + 1); } }
}
