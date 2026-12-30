// What a painter sees of the houses of a map: every wall with its place, length, height and direction, every slope of a roof, and the whole town from above.
// It is read from the finished shapes, so it is the same for blocks, for houses with their real roofs and for 3D models of landmarks.

const find = (P, i) => { while (P[i] !== i) { P[i] = P[P[i]]; i = P[i]; } return i; }, STEEP = 0.34;

/**
 * meshes: [{ role, pos, tri }], groundAt(x, y): how high the ground is there, box: [x0, y0, x1, y1] in mm, px: mm of a square of the picture from above.
 * Gives { walls: [{ x, y: where it begins, ux, uy: which way it goes on, nx, ny: which way it looks, len, foot, eave, top, low: where it really begins, deep: how far it leans back, P: its corners when it leans, house, role, panes: how many windows it has, hole: how deep they are, of: the wall in which these are the backs (pane) or sides of windows, one above the other, floors, dz: how many and how far apart }], slopes: [{ nx, ny, nz, tilt: how much it leans on the whole (0 = flat), area, house, role, box }], houses: [{ x, y, area, foot, top, roles, walls, slopes }],
 *   tops: { pos, slope }: the triangles of the roofs, lines: [{ ax, ay, bx, by, len, kind: 'ridge' | 'valley' | 'edge', slope, other }]: where a fine brush draws,
 *   above: { W, H, px, x0, y0, z: height of what lies on top (-1: ground), slope: its number + 1 } }.
 */
export function townOf(meshes, { groundAt, box, px = 0.16 }) {
  const [x0, y0, x1, y1] = box, W = Math.ceil((x1 - x0) / px), H = Math.ceil((y1 - y0) / px), Z = new Float32Array(W * H).fill(-1), S = new Uint32Array(W * H), slopes = [], raw = [], where = new Map(), same = [], ids = new Map(), rims = new Map(), tops = [], topOf = [], key = (x, y, z) => ((Math.round(x * 50) + 16384) * 32768 + Math.round(y * 50) + 16384) * 16384 + Math.round(z * 50) + 1024, spot = k => { let i = ids.get(k); if (i === undefined) ids.set(k, i = ids.size); return i; };
  for (const { role, pos: P, tri: I } of meshes) {
    const n = P.length / 3, up = new Uint32Array(n), side = new Uint32Array(n), m = I.length / 3, kind = new Uint8Array(m), N = new Float32Array(m * 3); for (let i = 0; i < n; i++) up[i] = side[i] = i;
    for (let t = 0; t < m; t++) {
      const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2], ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2], bx = P[b * 3] - ax, by = P[b * 3 + 1] - ay, bz = P[b * 3 + 2] - az, cx = P[c * 3] - ax, cy = P[c * 3 + 1] - ay, cz = P[c * 3 + 2] - az, u = by * cz - bz * cy, v = bz * cx - bx * cz, w = bx * cy - by * cx, l = Math.hypot(u, v, w); if (l < 1e-9) continue;
      N[t * 3] = u / l; N[t * 3 + 1] = v / l; N[t * 3 + 2] = w / l; const k = kind[t] = w / l >= STEEP ? 1 : w / l > -STEEP ? 2 : 0; if (!k) continue; const F = k === 1 ? up : side, p = find(F, a); F[find(F, b)] = p; F[find(F, c)] = p;
    }
    const own = new Map(), parts = new Map();
    for (let t = 0; t < m; t++) {
      if (!kind[t]) continue; const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2], nx = N[t * 3], ny = N[t * 3 + 1], nz = N[t * 3 + 2], area = Math.abs((P[b * 3] - P[a * 3]) * (P[c * 3 + 1] - P[a * 3 + 1]) - (P[b * 3 + 1] - P[a * 3 + 1]) * (P[c * 3] - P[a * 3])) / 2;
      if (kind[t] === 1) {
        const r = find(up, a); let s = own.get(r); if (s === undefined) { s = slopes.length; own.set(r, s); slopes.push({ nx: 0, ny: 0, nz: 0, tilt: 0, area: 0, role, box: [1e9, 1e9, -1e9, -1e9], low: 1e9, high: -1e9 }); same.push(s); } const q = slopes[s]; q.nx += nx * area; q.ny += ny * area; q.nz += nz * area; q.tilt += (1 - nz) * area; q.area += area;
        const E = [0, 0, 0]; let e0 = 0; tops.push(P[a * 3], P[a * 3 + 1], P[a * 3 + 2], P[b * 3], P[b * 3 + 1], P[b * 3 + 2], P[c * 3], P[c * 3 + 1], P[c * 3 + 2]); topOf.push(s);
        for (const i of [a, b, c]) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; if (x < q.box[0]) q.box[0] = x; if (y < q.box[1]) q.box[1] = y; if (x > q.box[2]) q.box[2] = x; if (y > q.box[3]) q.box[3] = y; if (z < q.low) q.low = z; if (z > q.high) q.high = z; const k = key(x, y, z), o = where.get(k); E[e0++] = spot(k); if (o === undefined) where.set(k, s); else { const e = find(same, o), f = find(same, s); if (e !== f) same[f] = e; } }
        for (let e = 0; e < 3; e++) { const i = [a, b, c][e], j = [b, c, a][e], u = E[e], v = E[(e + 1) % 3]; if (u === v) continue; const k = Math.min(u, v) * 16777216 + Math.max(u, v), o = rims.get(k); if (!o) rims.set(k, { s, o: -1, n: 1, P: [P[i * 3], P[i * 3 + 1], P[i * 3 + 2], P[j * 3], P[j * 3 + 1], P[j * 3 + 2]] }); else { o.n++; if (o.s !== s) o.o = s; } }
        lay(P, a, b, c, s + 1);
      } else {
        const l = Math.hypot(nx, ny) || 1, ang = Math.round(Math.atan2(ny / l, nx / l) / (Math.PI / 18)), k = find(side, a) * 40 + ang + 18; let w = parts.get(k); if (!w) { w = { nx: 0, ny: 0, area: 0, P: [], A: [], role }; parts.set(k, w); } const full = Math.hypot((P[b * 3 + 1] - P[a * 3 + 1]) * (P[c * 3 + 2] - P[a * 3 + 2]) - (P[b * 3 + 2] - P[a * 3 + 2]) * (P[c * 3 + 1] - P[a * 3 + 1]), (P[b * 3 + 2] - P[a * 3 + 2]) * (P[c * 3] - P[a * 3]) - (P[b * 3] - P[a * 3]) * (P[c * 3 + 2] - P[a * 3 + 2]), area * 2) / 2; w.nx += nx / l * full; w.ny += ny / l * full; w.area += full; w.A.push(nx / l * full, ny / l * full, full); for (const i of [a, b, c]) w.P.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
      }
    } for (const w of parts.values()) if (role === 'green') raw.push(w); else raw.push(...apart(w));
  }
  /** Walls of one house that look the same way are several ones when they stand one behind the other or with a gap between them, like the wings of a house or the back of a window. */
  function apart(w) {
    const { P, A } = w, m = A.length / 3; if (m < 3) return [w]; const up = Array.from({ length: m }, (_, t) => t), at = new Map(); for (let t = 0; t < m; t++) for (let i = t * 9; i < t * 9 + 9; i += 3) { const k = key(P[i], P[i + 1], P[i + 2]), o = at.get(k); if (o === undefined) at.set(k, t); else up[find(up, t)] = find(up, o); }
    const by = new Map(); for (let t = 0; t < m; t++) { const r = find(up, t); (by.get(r) || by.set(r, []).get(r)).push(t); } if (by.size < 2) return [w];
    // pieces of one wall may touch without a common corner: they are one again when they lie in one plane and close to each other
    const Q = [...by.values()].map(T => { let nx = 0, ny = 0, a = 0; for (const t of T) { nx += A[t * 3]; ny += A[t * 3 + 1]; a += A[t * 3 + 2]; } const l = Math.hypot(nx, ny) || 1; return { T, nx: nx / l, ny: ny / l, a }; }).sort((p, q) => q.a - p.a), out = [];
    for (const q of Q) { const see = o => { let e0 = 1e9, e1 = -1e9, u0 = 1e9, u1 = -1e9, z0 = 1e9, z1 = -1e9; for (const t of q.T) for (let i = t * 9; i < t * 9 + 9; i += 3) { const e = P[i] * o.nx + P[i + 1] * o.ny, u = P[i + 1] * o.nx - P[i] * o.ny, z = P[i + 2]; if (e < e0) e0 = e; if (e > e1) e1 = e; if (u < u0) u0 = u; if (u > u1) u1 = u; if (z < z0) z0 = z; if (z > z1) z1 = z; } return [e0, e1, u0, u1, z0, z1]; };
      const o = out.find(o => { const [e0, e1, u0, u1, z0, z1] = see(o), b = o.box; return e0 > b[0] - 0.04 && e1 < b[1] + 0.04 && u0 < b[3] + 0.15 && u1 > b[2] - 0.15 && z0 < b[5] + 0.15 && z1 > b[4] - 0.15; }); if (!o) { q.box = see(q); out.push(q); continue; } const b = see(o); o.T.push(...q.T); for (const i of [0, 2, 4]) { o.box[i] = Math.min(o.box[i], b[i]); o.box[i + 1] = Math.max(o.box[i + 1], b[i + 1]); } }
    if (out.length < 2) return [w]; return out.map(({ T }) => { const v = { nx: 0, ny: 0, area: 0, P: [], role: w.role }; for (const t of T) { v.nx += A[t * 3]; v.ny += A[t * 3 + 1]; v.area += A[t * 3 + 2]; for (let i = t * 9; i < t * 9 + 9; i++) v.P.push(P[i]); } return v; });
  }
  function lay(P, a, b, c, id) {
    const ax = (P[a * 3] - x0) / px, ay = (P[a * 3 + 1] - y0) / px, az = P[a * 3 + 2], bx = (P[b * 3] - x0) / px, by = (P[b * 3 + 1] - y0) / px, bz = P[b * 3 + 2], cx = (P[c * 3] - x0) / px, cy = (P[c * 3 + 1] - y0) / px, cz = P[c * 3 + 2], D = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (Math.abs(D) < 1e-9) return;
    const j0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)), j1 = Math.min(H - 1, Math.floor(Math.max(ay, by, cy) - 0.5)), i0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)), i1 = Math.min(W - 1, Math.floor(Math.max(ax, bx, cx) - 0.5));
    for (let j = j0; j <= j1; j++) { const y = j + 0.5; for (let i = i0; i <= i1; i++) { const x = i + 0.5, v = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / D, w = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / D; if (v < -1e-6 || w < -1e-6 || v + w > 1 + 1e-6) continue; const z = az + (bz - az) * v + (cz - az) * w, o = j * W + i; if (z > Z[o]) { Z[o] = z; S[o] = id; } } }
  }
  // houses: slopes that touch each other
  const houses = [], number = new Map(), small = q => q.area < 0.3, rank = s => { const r = find(same, s); let h = number.get(r); if (h === undefined) { h = houses.length; number.set(r, h); houses.push({ x: 0, y: 0, area: 0, foot: 1e9, top: -1e9, roles: new Set(), walls: [], slopes: [] }); } return h; };
  slopes.forEach((q, s) => { const l = Math.hypot(q.nx, q.ny, q.nz) || 1; q.nx /= l; q.ny /= l; q.nz /= l; q.tilt /= q.area || 1; q.house = -1; if (small(q)) return; const h = houses[q.house = rank(s)], x = (q.box[0] + q.box[2]) / 2, y = (q.box[1] + q.box[3]) / 2; h.x += x * q.area; h.y += y * q.area; h.area += q.area; h.top = Math.max(h.top, q.high); h.roles.add(q.role); h.slopes.push(s); }); for (const h of houses) { h.x /= h.area || 1; h.y /= h.area || 1; }
  // lines for a fine brush: where two slopes meet, and where a roof ends; short pieces on one line become one
  const runs = new Map(), lines = [];
  for (const { s, o, n, P } of rims.values()) {
    if (o < 0 && n > 1 || slopes[s].house < 0) continue; let kind = 'edge', other = -1; if (o >= 0) { const A = slopes[s], B = slopes[o]; if (A.nx * B.nx + A.ny * B.ny + A.nz * B.nz > 0.995) continue; other = o; const mx = (B.box[0] + B.box[2] - P[0] - P[3]) / 2, my = (B.box[1] + B.box[3] - P[1] - P[4]) / 2, l = Math.hypot(P[3] - P[0], P[4] - P[1]) || 1, ex = -(P[4] - P[1]) / l, ey = (P[3] - P[0]) / l, side = Math.sign(mx * ex + my * ey) || 1; kind = side * (ex * (B.nx / B.nz - A.nx / A.nz) + ey * (B.ny / B.nz - A.ny / A.nz)) > 0 ? 'ridge' : 'valley'; }
    let dx = P[3] - P[0], dy = P[4] - P[1]; const l = Math.hypot(dx, dy); if (l < 0.02) continue; dx /= l; dy /= l; if (dy < 0 || dy === 0 && dx < 0) { dx = -dx; dy = -dy; } const u0 = P[0] * dx + P[1] * dy, u1 = P[3] * dx + P[4] * dy, off = -P[0] * dy + P[1] * dx, k = `${kind}|${Math.min(s, other < 0 ? s : other)}|${Math.max(s, other)}|${Math.round(Math.atan2(dy, dx) * 28)}|${Math.round(off * 8)}`; (runs.get(k) || runs.set(k, []).get(k)).push([Math.min(u0, u1), Math.max(u0, u1), off, dx, dy, kind, s, other]);
  }
  for (const R of runs.values()) { R.sort((a, b) => a[0] - b[0]); let c = null; const put = () => { if (c && c[1] - c[0] > 0.25) { const [u, v, off, dx, dy, kind, s, o] = c; lines.push({ ax: u * dx - off * dy, ay: u * dy + off * dx, bx: v * dx - off * dy, by: v * dy + off * dx, len: v - u, kind, slope: s, other: o }); } }; for (const r of R) { if (c && r[0] < c[1] + 0.08) c[1] = Math.max(c[1], r[1]); else { put(); c = [...r]; } } put(); }
  const slopeAt = (x, y) => { const i = Math.floor((x - x0) / px), j = Math.floor((y - y0) / px); return i < 0 || j < 0 || i >= W || j >= H ? 0 : S[j * W + i]; }, walls = [];
  for (const w of raw) {
    const l = Math.hypot(w.nx, w.ny); if (l < 1e-6 || w.area < 0.03) continue; const nx = w.nx / l, ny = w.ny / l, ux = -ny, uy = nx, Q = w.P; let u0 = 1e9, u1 = -1e9, z0 = 1e9, z1 = -1e9, d = 0, dm = -1e9, dl = 1e9; for (let i = 0; i < Q.length; i += 3) { const u = Q[i] * ux + Q[i + 1] * uy, e = Q[i] * nx + Q[i + 1] * ny, z = Q[i + 2]; if (u < u0) u0 = u; if (u > u1) u1 = u; if (z < z0) z0 = z; if (z > z1) z1 = z; if (e > dm) dm = e; if (e < dl) dl = e; }
    const len = u1 - u0; if (len < 0.06) continue; d = dm; const x = u0 * ux + d * nx, y = u0 * uy + d * ny; let house = -1, eave = z1;
    // the wall belongs to the house whose roof lies behind it; where a gable rises, the straight part ends at its lower corners
    for (const f of [0.5, 0.3, 0.7, 0.15, 0.85]) { for (const e of [0.12, 0.35, 0.8]) { const s = slopeAt(x + ux * len * f - nx * e, y + uy * len * f - ny * e); if (s && slopes[s - 1].house >= 0) { house = slopes[s - 1].house; break; } } if (house >= 0) break; }
    let a = -1e9, b = -1e9; for (let i = 0; i < Q.length; i += 3) { const u = Q[i] * ux + Q[i + 1] * uy; if (u - u0 < 0.05) a = Math.max(a, Q[i + 2]); if (u1 - u < 0.05) b = Math.max(b, Q[i + 2]); } eave = Math.min(z1, a > -1e8 ? a : z1, b > -1e8 ? b : z1);
    let foot = -1e9; for (const f of [0.05, 0.35, 0.65, 0.95]) foot = Math.max(foot, groundAt(x + ux * len * f + nx * 0.3, y + uy * len * f + ny * 0.3)); foot = Math.max(z0, foot); if (z1 - foot < 0.06) continue;
    const deep = dm - dl; walls.push({ x, y, ux, uy, nx, ny, len, foot, eave: Math.max(foot, eave), top: z1, low: z0, deep, P: deep > 0.12 ? Q : null, house, role: w.role, area: w.area, of: -1, panes: 0 });
  }
  // the backs and sides of windows lie a little behind a larger wall
  const near = new Map(), CELL = 2, cell = (x, y) => Math.floor(x / CELL) * 65536 + Math.floor(y / CELL); walls.forEach((w, i) => { if (w.len < 0.8 || w.top - w.foot < 0.7) return; for (let u = 0, last = null; u <= w.len + CELL / 2; u += CELL / 2) { const k = cell(w.x + w.ux * Math.min(u, w.len), w.y + w.uy * Math.min(u, w.len)); if (k === last) continue; last = k; (near.get(k) || near.set(k, []).get(k)).push(i); } });
  walls.forEach((w, i) => {
    if (w.len > 12 || w.area > 40) return; const mx = w.x + w.ux * w.len / 2, my = w.y + w.uy * w.len / 2, mz = (w.foot + w.top) / 2; let best = 0.62;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const k of near.get(cell(mx + a * CELL, my + b * CELL)) || []) { if (k === i) continue; const q = walls[k]; if (q.area < w.area * 1.3) continue; const d = -((mx - q.x) * q.nx + (my - q.y) * q.ny), u = (mx - q.x) * q.ux + (my - q.y) * q.uy; if (d < 0.015 || d > best || u < 0 || u > q.len || mz < q.foot - 0.1 || mz > q.top + 0.1) continue; const same = w.nx * q.nx + w.ny * q.ny; if (same > 0.985 ? d < 0.05 || w.top > q.top - 0.12 || w.top - w.low > 0.8 * (q.top - q.low) : Math.abs(same) > 0.35 || w.len > 0.7) continue; best = d; w.of = k; w.pane = same > 0.985; w.back = d; }
  });
  // windows one above the other are one entry
  const all = [], now = new Int32Array(walls.length).fill(-1), piles = new Map(); walls.forEach((w, i) => { if (w.of >= 0) return; now[i] = all.length; all.push(w); if (w.house >= 0) { const h = houses[w.house]; h.walls.push(now[i]); h.foot = Math.min(h.foot, w.foot); h.round = (h.round || 0) + w.len; } });
  for (const w of walls) { if (w.of < 0) continue; let k = w.of, n = 0; while (walls[k].of >= 0 && n++ < 4) k = walls[k].of; if (now[k] < 0) continue; const q = all[now[k]], id = `${now[k]}|${w.pane ? 1 : 0}|${Math.round((w.x + w.ux * w.len / 2) * 7)}|${Math.round((w.y + w.uy * w.len / 2) * 7)}|${Math.round(Math.atan2(w.ny, w.nx) * 3)}`, o = piles.get(id); if (w.pane) { q.panes++; q.hole = Math.max(q.hole || 0, w.back); } if (o) { o.at.push(w.low); o.low = Math.min(o.low, w.low); o.top = Math.max(o.top, w.top); o.area += w.area; } else piles.set(id, { ...w, of: now[k], house: q.house, at: [w.low] }); }
  for (const o of piles.values()) { o.at.sort((a, b) => a - b); o.floors = o.at.length; let d = 99; for (let i = 1; i < o.at.length; i++) d = Math.min(d, Math.max(0.3, o.at[i] - o.at[i - 1])); o.dz = d; o.foot = o.low; o.eave = o.top; delete o.at; all.push(o); }
  for (const h of houses) { const q = h.slopes.map(k => slopes[k]), w = Math.max(...q.map(b => b.box[2])) - Math.min(...q.map(b => b.box[0])), d = Math.max(...q.map(b => b.box[3])) - Math.min(...q.map(b => b.box[1])); h.thin = h.area / Math.hypot(w, d) < 0.8; }
  return { walls: all, slopes, houses, lines, tops: { pos: Float32Array.from(tops), slope: Uint32Array.from(topOf) }, above: { W, H, px, x0, y0, z: Z, slope: S } };
}
