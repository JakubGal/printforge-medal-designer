// What somebody's own brush keeps to, seen from above: the parts of the ground, the roofs, the route and the letters. A stroke that begins on a roof stays on roofs, one that begins
// in a meadow leaves the route and the river free. It also knows which roof and which walls belong to one house, so that one touch can paint all of it.

/** Numbers in the picture from above. Those of the parts of the ground end far below them. */
export const ROOF = 27, ROUTE = 28, LETTER = 29;

/**
 * S: what Atelier.see() gives, wide: the width of the route in mm. The border of a country counts as route.
 * Gives { W, H, px, x0, y0, data: a number for every square, roofs: { pos, house, way: which way every triangle of a roof falls } or null, walls: the house of every wall in the list, or null }.
 */
export function stencil({ map: m, town, names, route, edge, walls }, wide) {
  const { W, H, px, x0, y0 } = m, data = Uint8Array.from(m.data), row = y => (y - y0) / px, col = x => (x - x0) / px;
  if (town) { const A = town.above, ok = Uint8Array.from(town.slopes, s => s.house >= 0 && s.role !== 'green' ? 1 : 0); for (let j = 0; j < H; j++) { const b = Math.floor((y0 + (j + 0.5) * px - A.y0) / A.px); if (b < 0 || b >= A.H) continue; for (let i = 0; i < W; i++) { const a = Math.floor((x0 + (i + 0.5) * px - A.x0) / A.px); if (a < 0 || a >= A.W || !data[j * W + i]) continue; const s = A.slope[b * A.W + a]; if (s && ok[s - 1]) data[j * W + i] = ROOF; } } }
  for (const [lines, w] of [[route, wide], [edge?.lines || [], edge?.wide]]) for (const l of lines) for (let r = (w / 2 + 0.05) / px, k = 1; k < l.length; k++) {
    const ax = col(l[k - 1][0]), ay = row(l[k - 1][1]), dx = col(l[k][0]) - ax, dy = row(l[k][1]) - ay, q = dx * dx + dy * dy || 1;
    for (let j = Math.max(0, Math.floor(Math.min(ay, ay + dy) - r)); j <= Math.min(H - 1, Math.ceil(Math.max(ay, ay + dy) + r)); j++) for (let i = Math.max(0, Math.floor(Math.min(ax, ax + dx) - r)); i <= Math.min(W - 1, Math.ceil(Math.max(ax, ax + dx) + r)); i++) { const t = Math.max(0, Math.min(1, ((i + 0.5 - ax) * dx + (j + 0.5 - ay) * dy) / q)), u = i + 0.5 - ax - dx * t, v = j + 0.5 - ay - dy * t, o = j * W + i; if (u * u + v * v <= r * r && data[o] && data[o] !== ROOF) data[o] = ROUTE; }
  }
  for (const { pos: P, tri: T } of names) for (let t = 0; t < T.length; t += 3) {
    const [a, b, c] = [T[t] * 3, T[t + 1] * 3, T[t + 2] * 3], ax = col(P[a]), ay = row(P[a + 1]), bx = col(P[b]), by = row(P[b + 1]), cx = col(P[c]), cy = row(P[c + 1]), D = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (Math.abs(D) < 1e-6) continue;
    for (let j = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)); j <= Math.min(H - 1, Math.floor(Math.max(ay, by, cy) - 0.5)); j++) for (let i = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)); i <= Math.min(W - 1, Math.floor(Math.max(ax, bx, cx) - 0.5)); i++) { const x = i + 0.5 - ax, y = j + 0.5 - ay, v = (x * (cy - ay) - y * (cx - ax)) / D, w = ((bx - ax) * y - (by - ay) * x) / D; if (v >= -0.02 && w >= -0.02 && v + w <= 1.02 && data[j * W + i]) data[j * W + i] = LETTER; }
  }
  let roofs = null; if (town) { const { pos, slope } = town.tops, n = slope.length, house = new Int32Array(n), way = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const s = town.slopes[slope[i]]; house[i] = s.role === 'green' ? -1 : s.house; way[i * 2] = s.nx; way[i * 2 + 1] = s.ny; } roofs = { pos, house, way }; }
  return { W, H, px, x0, y0, data, roofs, walls: town && walls ? Int32Array.from(walls.order, i => town.walls[i].of >= 0 ? -1 : town.walls[i].house) : null };
}

/** The number at a place in mm, 0 beside the map. */
export function partAt(q, x, y) { const i = Math.floor((x - q.x0) / q.px), j = Math.floor((y - q.y0) / q.px); return i < 0 || j < 0 || i >= q.W || j >= q.H ? 0 : q.data[j * q.W + i]; }
/** The house whose roof lies on top at a place, or -1. A touch just beside a roof still finds it. */
export function houseAt(q, x, y) {
  if (!q.roofs) return -1; const { pos: P, house } = q.roofs; let best = -1, high = -1e9;
  for (const [dx, dy] of [[0, 0], [0.15, 0], [-0.15, 0], [0, 0.15], [0, -0.15], [0.3, 0.3], [-0.3, 0.3], [0.3, -0.3], [-0.3, -0.3]]) {
    const u = x + dx, v = y + dy; for (let t = 0, o = 0; t < house.length; t++, o += 9) { if (house[t] < 0) continue; const ax = P[o] - u, ay = P[o + 1] - v, bx = P[o + 3] - u, by = P[o + 4] - v, cx = P[o + 6] - u, cy = P[o + 7] - v, A = bx * cy - by * cx, B = cx * ay - cy * ax, C = ax * by - ay * bx; if ((A < 0 || B < 0 || C < 0) && (A > 0 || B > 0 || C > 0)) continue; const D = A + B + C; if (Math.abs(D) < 1e-9) continue; const z = (A * P[o + 2] + B * P[o + 5] + C * P[o + 8]) / D; if (z > high) { high = z; best = house[t]; } } if (best >= 0) return best;
  } return -1;
}
/** Everything that hangs together with a place and belongs to the same part. Gives { mask: 1 for every such square, box: [i0, j0, i1, j1], n: how many }, or null beside the map. */
export function areaAt(q, x, y) {
  const { W, H, data } = q, i0 = Math.floor((x - q.x0) / q.px), j0 = Math.floor((y - q.y0) / q.px); if (i0 < 0 || j0 < 0 || i0 >= W || j0 >= H) return null; const v = data[j0 * W + i0]; if (!v) return null;
  const mask = new Uint8Array(W * H), box = [i0, j0, i0, j0]; let n = 0;
  if (v === ROUTE) { for (let o = 0; o < data.length; o++) if (data[o] === v) { mask[o] = 1; n++; } return { mask, box: [0, 0, W - 1, H - 1], n }; }      // the route is one line, also where it goes under a bridge
  const todo = [j0 * W + i0]; while (todo.length) {
    const o = todo.pop(); if (mask[o] || data[o] !== v) continue; const j = Math.floor(o / W), start = j * W; let a = o, b = o; while (a > start && data[a - 1] === v && !mask[a - 1]) a--; while (b < start + W - 1 && data[b + 1] === v && !mask[b + 1]) b++;
    let up = false, down = false; for (let k = a; k <= b; k++) { mask[k] = 1; n++; if (j > 0) { const f = data[k - W] === v && !mask[k - W]; if (f && !up) todo.push(k - W); up = f; } if (j < H - 1) { const f = data[k + W] === v && !mask[k + W]; if (f && !down) todo.push(k + W); down = f; } }
    if (a - start < box[0]) box[0] = a - start; if (b - start > box[2]) box[2] = b - start; if (j < box[1]) box[1] = j; if (j > box[3]) box[3] = j;
  } return { mask, box, n };
}
