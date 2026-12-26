// Water in the ground of towns and close maps. A lake lies level. A stream falls with the land, but is level from bank to bank. The banks rise softly beside it, so that no blue stands upright and no bank has teeth.
import { blur, fill } from './raster.js';
import { ringArea } from './geo.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, SOFT = 5;      // mm: no bank is wider than this

/** How far every node of a grid is from the lines of some rings, all in squares of the grid; Infinity beyond `most`. */
export function toLines(W, H, rings, most) {
  const out = new Float32Array(W * H).fill(Infinity); for (const r of rings) for (let k = 0, m = r.length - 1; k < r.length; m = k++) {
    // a long line is walked in pieces, so that no big box has to be searched for it
    const [ax, ay] = r[m], [bx, by] = r[k], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 12)), ux = (bx - ax) / n, uy = (by - ay) / n, l = ux * ux + uy * uy || 1e-9;
    for (let q = 0; q < n; q++) {
      const x = ax + ux * q, y = ay + uy * q, i0 = Math.max(0, Math.ceil(Math.min(x, x + ux) - most)), i1 = Math.min(W - 1, Math.floor(Math.max(x, x + ux) + most)), j0 = Math.max(0, Math.ceil(Math.min(y, y + uy) - most)), j1 = Math.min(H - 1, Math.floor(Math.max(y, y + uy) + most));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const t = clamp(((i - x) * ux + (j - y) * uy) / l, 0, 1), d = Math.hypot(i - x - ux * t, j - y - uy * t), o = j * W + i; if (d < out[o] && d <= most) out[o] = d; }
    }
  } return out;
}

/**
 * Lets the water into the ground Z of the grid G. all: its rings in mm, the largest first, islands clockwise; over(number of a lake, from 1): its height where it is known already, else null; keep(node): 0 where the ground must stay as it is, up to 1.
 * Answer: the number of the lake at every node, 0 on land.
 */
export function waters(G, Z, all, over = () => null, keep = () => 1) {
  const { nx: W, ny: H, g } = G, N = W * H, id = new Uint16Array(N), at = all.map(r => r.map(p => [(p[0] - G.x0) / g, (p[1] - G.y0) / g])), lakes = [null]; if (!all.length) return id;
  at.forEach((r, i) => { const lake = ringArea(all[i]) > 0; if (lake) lakes.push(all[i]); fill(id, W, H, [r.map(p => [p[0] + 0.5, p[1] + 0.5])], lake ? lakes.length - 1 : 0); });
  // the water reaches as far as the squares that it touches, or a part of it would lie on the slope of the bank
  const NEXT = 0.75, far = toLines(W, H, at, SOFT / g + NEXT), wet = id.slice(), next = [1, -1, W, -W, W + 1, W - 1, 1 - W, -1 - W]; for (let o = W + 1; o < N - W - 1; o++) if (!id[o] && far[o] <= NEXT) for (const q of next) if (id[o + q]) { wet[o] = id[o + q]; break; }
  const cells = lakes.map(() => []); for (let o = 0; o < N; o++) if (wet[o]) cells[wet[o]].push(o); const L = new Float32Array(N), M = new Float32Array(N);
  cells.forEach((l, k) => {
    if (!l.length) return; const hs = l.map(o => Z[o]).sort((a, b) => a - b), r = lakes[k], known = over(k), area = Math.abs(ringArea(r)); let round = 0; r.forEach((p, i) => { const q = r[(i + 1) % r.length]; round += Math.hypot(q[0] - p[0], q[1] - p[1]); });
    if (known !== null || !(hs[Math.floor(hs.length * 0.9)] - hs[Math.floor(hs.length * 0.1)] > 0.4 && round * round > 38 * area)) { const m = known ?? hs[Math.floor(hs.length * 0.3)]; for (const o of l) if (Math.abs(Z[o] - m) < 3) { L[o] = m; M[o] = 1; } return; }
    // a stream: everywhere as low as the lowest ground beside it, and that evened out along its way
    const wide = 2 * area / round, s = clamp(wide, 2.5, 12) / g, R = clamp(Math.round((wide / 2 + 1) / g), 1, 8), step = Math.max(1, R >> 2); let [i0, i1, j0, j1] = [W, 0, H, 0]; for (const o of l) { const i = o % W, j = o / W | 0; i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j); }
    const w = i1 - i0 + 1, h = j1 - j0 + 1, a = new Float32Array(w * h), b = new Float32Array(w * h); for (const o of l) { const i = o % W, j = o / W | 0; let low = Z[o]; for (let v = -R; v <= R; v += step) for (let u = -R; u <= R; u += step) if (u * u + v * v <= R * R + 1 && i + u >= 0 && i + u < W && j + v >= 0 && j + v < H) low = Math.min(low, Z[o + v * W + u]); const q = (j - j0) * w + i - i0; a[q] = low; b[q] = 1; }
    const A = blur(a, w, h, s), B = blur(b, w, h, s); for (const o of l) { const q = ((o / W | 0) - j0) * w + o % W - i0; L[o] = A[q] / B[q]; M[o] = 1; }
  });
  // beyond the shore the level of the water goes on, and the ground leaves it softly
  const A = blur(L.map((v, o) => v * M[o]), W, H, 2.2 / g), B = blur(M, W, H, 2.2 / g); for (let o = 0; o < N; o++) {
    if (M[o]) { Z[o] += (L[o] - Z[o]) * keep(o); continue; } if (wet[o] || !(far[o] < Infinity) || !(B[o] > 1e-3)) continue;
    const level = A[o] / B[o], e = Z[o] - level, t = (far[o] - NEXT) * g / clamp(2.2 * Math.abs(e), 2 * g, SOFT); if (t < 1) Z[o] += (level + (t > 0 ? e * t * t * (3 - 2 * t) : 0) - Z[o]) * keep(o);
  }
  return id;
}
