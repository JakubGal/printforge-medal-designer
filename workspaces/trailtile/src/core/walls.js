// The walls of a town as a list for the 3D view: which wall stands where, and how somebody painted it. See COAT in ui/brush.js.

/**
 * Which walls stand on every small square of the map, up to four of them, the largest first. town: see facades.js, box in mm.
 * Gives { W, V, px, x0, y0, data: numbers of walls + 1, order: the walls in that order }. It is the same for every painting of this town.
 */
export function wallMap(town, box, few = false) {
  const { walls } = town, order = walls.map((_, i) => i).sort((a, b) => walls[b].area - walls[a].area).slice(0, 65000), [x0, y0, x1, y1] = box, px = Math.max(few ? 0.2 : 0.13, Math.max(x1 - x0, y1 - y0) / (few ? 1400 : 2600)), W = Math.ceil((x1 - x0) / px), V = Math.ceil((y1 - y0) / px), M = new Uint16Array(W * V * 4);
  order.forEach((i, k) => {
    const w = walls[i], id = k + 1, put = (x, y) => { const a = Math.floor((x - x0) / px), b = Math.floor((y - y0) / px); if (a < 0 || b < 0 || a >= W || b >= V) return; const q = (b * W + a) * 4; for (let e = 0; e < 4; e++) { if (M[q + e] === id) return; if (!M[q + e]) { M[q + e] = id; return; } } };
    if (w.P) for (let t = 0; t < w.P.length; t += 9) { const [ax, ay, , bx, by, , cx, cy] = w.P.slice(t, t + 9), m = Math.max(1, Math.ceil(Math.max(Math.hypot(ax - bx, ay - by), Math.hypot(bx - cx, by - cy), Math.hypot(cx - ax, cy - ay)) / px * 1.6)); for (let u = 0; u <= m; u++) for (let v = 0; u + v <= m; v++) { const f = u / m, g = v / m, e = 1 - f - g; put(ax * e + bx * f + cx * g + w.nx * px * 0.4, ay * e + by * f + cy * g + w.ny * px * 0.4); put(ax * e + bx * f + cx * g, ay * e + by * f + cy * g); } }
    else for (let u = 0, E = [-0.6, 0, 0.6, ...Array.from({ length: Math.ceil((w.hole || 0) / px / 0.8) }, (_, k) => -0.6 - 0.8 * (k + 1))]; ; u += px * 0.5) { const at = Math.min(u, w.len); for (const e of E) put(w.x + w.ux * at + w.nx * e * px, w.y + w.uy * at + w.ny * e * px); if (u >= w.len) break; }
  });
  return { W, V, px, x0, y0, data: M, order };
}
/** Where the colour and the cover of a wall stand among its numbers, and whether it is the side of a tree. */
export const ROW = 44, INK = 8, TREE = 39;
/** Eleven times four numbers for every wall, 256 walls in a row. bare: walls without a look get a row too, for paint of somebody's own brush. looks: what the painting says of a wall: { ink: [r, g, b], cover, gloss, foot: how much darker it is below, cols, rows, dx, dz, u0, z0, w, h, pane, chance, lit, frame, frameInk, line, lineW }; a wall without one stays as it is. */
export function wallList({ walls }, { order }, looks, bare = false) {
  const H = Math.max(1, Math.ceil(order.length / 256)), D = new Float32Array(256 * 11 * H * 4), no = [0, 0, 0];
  order.forEach((i, k) => {
    const w = walls[i], l = looks?.[i] || (bare ? { ink: no, cover: 0 } : null); if (!l) { D[k * 44 + 7] = -99; return; }
    D.set([w.x, w.y, w.ux, w.uy, w.len, w.foot, w.eave, w.top, ...l.ink, l.cover ?? 1, (i * 0.618034) % 1, w.deep || 0, l.gloss || 0, l.foot || 0, l.cols || 0, l.rows || 0, l.dx || 1, l.dz || 1, l.u0 || 0, l.z0 || 0, l.w || 0, l.h || 0, ...(l.pane || no), l.chance || 0, ...(l.lit || no), l.frame || 0, ...(l.line || no), l.lineW || 0, ...(l.frameInk || no), l.tree ? 1 : 0, w.low, w.dz || 1, w.hole ? w.hole + 0.06 : 0, w.of >= 0 ? w.pane ? 2 : 1 : 0], k * 44);
  });
  return D;
}
