// Finds the spot of a map where most different things meet: streets, streams, woods. Close-ups look there.
import { within } from './terrain.js';

/** lay: {box, inner}; paint: the coloured map; pts: where to look, in mm (empty = everywhere); w x h: how much a close-up shows, in mm; worth(p): 0 to 1, how much a place is liked besides that. */
export function busiest(lay, paint, pts = [], w = 40, h = 26, worth = () => 1) {
  const P = paint, s = 3, nx = Math.floor(P.W / s), ny = Math.floor(P.H / s), sum = new Uint32Array((nx + 1) * (ny + 1)), v = (i, j) => P.data[j * s * P.W + i * s], mm = P.px * s, [x0, y0, x1, y1] = lay.box;
  for (let j = 0; j < ny; j++) { let row = 0; for (let i = 0; i < nx; i++) { const a = v(i, j); if (i + 1 < nx && a !== v(i + 1, j) || j + 1 < ny && a !== v(i, j + 1)) row++; sum[(j + 1) * (nx + 1) + i + 1] = sum[j * (nx + 1) + i + 1] + row; } }
  const col = x => Math.max(0, Math.min(nx, Math.round((x - P.x0) / mm))), lin = y => Math.max(0, Math.min(ny, Math.round((y - P.y0) / mm))), much = ([x, y]) => { const a = col(x - w / 2), b = col(x + w / 2), c = lin(y - h / 2), d = lin(y + h / 2), W = nx + 1; return sum[d * W + b] - sum[c * W + b] - sum[d * W + a] + sum[c * W + a]; };
  const all = pts.length ? pts.filter((_, i) => i % Math.ceil(pts.length / 400) === 0) : Array.from({ length: 400 }, (_, i) => [x0 + (x1 - x0) * ((i % 20) + 0.5) / 20, y0 + (y1 - y0) * (Math.floor(i / 20) + 0.5) / 20]);
  return all.filter(p => within(lay.inner, p[0], p[1], Math.min(w, h, (x1 - x0) / 3) / 2)).reduce((b, p) => { const n = much(p) * worth(p); return n > b[1] ? [p, n] : b; }, [[(x0 + x1) / 2, (y0 + y1) / 2], 0])[0].slice(0, 2);
}
