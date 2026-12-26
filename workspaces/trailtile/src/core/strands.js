// Gets the lines of a print ready for the graphics card. Long lines are cut into pieces, all pieces are sorted into squares of the plate and
// inside a square by layer, so that one number per square says how much of it has to be drawn up to a layer. Runs in a worker and in Node.

/** The size of a square in mm, the longest piece of a line, and how far a square reaches beyond its edge. */
export const CELL = 24, MOST = 12, EDGE = MOST / 2 + 0.5, SPAN = CELL + 2 * EDGE;
/** What a corner stands for: a piece ends here, a piece starts here, or a round end (or the outside of a sharp turn). */
const LAST = 0, FIRST = 1, ROUND = 2, SOFT = 0.62, TAU = 2 * Math.PI;

/**
 * sets: [{lines, z, h, lift}]: lines as slices.js makes them, the upper edges and heights of their layers, and the height of the plate they lie on.
 * levels: the upper edges of all layers of the whole piece. Every corner takes four numbers of 32 bits (see `BEAD` in src/ui/studio.js):
 *   place in the square (2 x 16) | width, bend, colour, chance (4 x 8) | upper edge (16), height, kind (8) | the slice of a round end (2 x 16)
 * Gives {data, width, height, n, squares: [{at, body, dots, upto, also, box}]}: upto[k] pieces and also[k] round ends lie below level k.
 */
export function pack(sets, levels, width = 4096) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const { lines: { x, y } } of sets) for (let i = 0; i < x.length; i++) { if (x[i] < x0) x0 = x[i]; if (x[i] > x1) x1 = x[i]; if (y[i] < y0) y0 = y[i]; if (y[i] > y1) y1 = y[i]; }
  if (x1 < x0) return { data: new Uint32Array(width * 4), width, height: 1, n: 0, squares: [] }; x0 -= 0.1; y0 -= 0.1; const C = Math.floor((x1 - x0) / CELL) + 1, R = Math.floor((y1 - y0) / CELL) + 1, N = levels.length, S = C * R * 2, count = new Uint32Array(S * (N + 1) + 1), k16 = 65535 / SPAN;
  let some = 1 << 16, n = 0, rec = new Uint32Array(some * 5); const lo = new Float32Array(C * R).fill(1e9), hi = new Float32Array(C * R).fill(-1e9);
  for (const { lines: L, z, h, lift = 0 } of sets) {
    const { x: X, y: Y, w: W, from, layer, colour, kind } = L, at = Array.from(z, v => { let k = 0; while (k < N - 1 && levels[k] < v + lift - 1e-3) k++; return k; });
    for (let k = 0; k < layer.length; k++) {
      const a = from[k], b = from[k + 1] - 1; if (b <= a) continue; const l = layer[k], top = lift + z[l], c0 = colour[k] - 1 << 16 | (Math.imul(k + 1, 2654435761) >>> 24) << 24, c2 = Math.round(top * 500) | Math.round(h[l] * 200) << 16, reach = kind[k] === 2 ? W[a] * 0.31 : 0;      // filled lines run a little into the wall, like the ones of the printer do
      const closed = b - a > 2 && (X[a] - X[b]) ** 2 + (Y[a] - Y[b]) ** 2 < 1e-3;
      const put = (sq, px, py, w, what, bend, slice) => {
        if (n === some) { some *= 2; const q = new Uint32Array(some * 5); q.set(rec); rec = q; } const o = n++ * 5, key = (sq * 2 + (what === ROUND ? 1 : 0)) * (N + 1) + at[l], ox = x0 + sq % C * CELL - EDGE, oy = y0 + Math.floor(sq / C) * CELL - EDGE; count[key + 1]++;
        rec[o] = key; rec[o + 1] = Math.round((px - ox) * k16) | Math.round((py - oy) * k16) << 16; rec[o + 2] = Math.min(255, Math.max(1, Math.round(w * 200))) | (Math.round(bend * 300) + 128) << 8 | c0; rec[o + 3] = c2 | what << 24; rec[o + 4] = slice; if (top > hi[sq]) hi[sq] = top; if (top - h[l] < lo[sq]) lo[sq] = top - h[l];
      }, round = (sq, px, py, w, start, sweep) => put(sq, px, py, w, ROUND, 0, Math.round((start / TAU - Math.floor(start / TAU)) * 65535) | Math.round(Math.min(1, sweep / Math.PI) * 65535) << 16);
      const turn = (from, to) => { const t = to - from; return t - TAU * Math.round(t / TAU); }, dir = i => Math.atan2(Y[i + 1] - Y[i], X[i + 1] - X[i]); let d = dir(a), bend = closed ? turn(dir(b - 1), d) : NaN, was = -1;
      for (let i = a; i < b; i++) {
        let ax = X[i], ay = Y[i], bx = X[i + 1], by = Y[i + 1]; const w = W[i], dx = Math.cos(d), dy = Math.sin(d); if (reach && i === a) { ax -= dx * reach; ay -= dy * reach; } if (reach && i + 1 === b) { bx += dx * reach; by += dy * reach; }
        const next = i + 1 < b ? dir(i + 1) : closed ? dir(a) : NaN, after = turn(d, next), m = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / MOST)); let px = ax, py = ay;
        for (let j = 1; j <= m; j++) {
          const qx = ax + (bx - ax) * j / m, qy = ay + (by - ay) * j / m, sq = Math.min(C - 1, Math.max(0, Math.floor(((px + qx) / 2 - x0) / CELL))) + C * Math.min(R - 1, Math.max(0, Math.floor(((py + qy) / 2 - y0) / CELL)));
          let soft = 0; if (j === 1) { if (Number.isNaN(bend)) { round(sq, px, py, w, d + Math.PI / 2, Math.PI); was = -1; } else if (Math.abs(bend) < SOFT) soft = Math.tan(bend / 2); else { round(sq, px, py, w, bend > 0 ? d - Math.PI / 2 - bend : d + Math.PI / 2, Math.abs(bend)); was = -1; } }
          if (was !== sq && was >= 0) put(was, px, py, w, LAST, soft, 0); put(sq, px, py, w, FIRST, soft, 0); was = sq; px = qx; py = qy;      // a piece ends where the next record of its square stands
        }
        const wide = W[i + 1], gentle = Math.abs(after) < SOFT; if (i + 1 === b || !gentle) { put(was, px, py, wide, LAST, gentle ? Math.tan(after / 2) : 0, 0); if (Number.isNaN(next)) round(was, px, py, wide, d - Math.PI / 2, Math.PI); was = -1; } bend = after; d = next;
      }
    }
  }
  // what belongs together moves together: squares, then pieces and round ends, then layers
  for (let k = 1; k < count.length; k++) count[k] += count[k - 1]; const height = Math.max(1, Math.ceil(n / width)), data = new Uint32Array(width * height * 4), put = count.slice(); for (let i = 0; i < n; i++) { const o = i * 5, p = put[rec[o]]++ * 4; data[p] = rec[o + 1]; data[p + 1] = rec[o + 2]; data[p + 2] = rec[o + 3]; data[p + 3] = rec[o + 4]; }
  const squares = []; for (let s = 0; s < C * R; s++) { const row = e => { const a = (s * 2 + e) * (N + 1), first = count[a]; return [first, count.slice(a, a + N + 1).map(v => v - first)]; }, [body, upto] = row(0), [dots, also] = row(1); if (upto[N]) { const x = x0 + s % C * CELL - EDGE, y = y0 + Math.floor(s / C) * CELL - EDGE; squares.push({ at: [x, y], body, dots, upto, also, box: [x, y, lo[s], x + SPAN, y + SPAN, hi[s]] }); } }
  return { data, width, height, n, squares };
}
