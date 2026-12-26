// A small software renderer: turns a built design into a picture without a graphics card (for the MCP server and tests).
import { ROLE_IDS, colorsOf, filaments, rgb } from './design.js';
import { fill } from './raster.js';
import { peaks } from './geo.js';

const norm = v => { const l = Math.hypot(...v) || 1; return v.map(q => q / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const lin = c => c.map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });

/** All coloured roles that are visible in a built design, with their share of the picture. */
export function usedRoles(b) {
  if (b.used) return b.used;      // of all tiles together
  if (b.resin) { const u = b.lay.style === 'none' ? {} : { frame: 0.3 }; for (const m of [...b.frame.meshes, ...b.resin.parts]) u[m.role] = (u[m.role] || 0) + 0.02; return u; }      // the resin itself is no filament
  const u = { ...b.land.share }; for (const w of b.land.walls) u[w.role] = (u[w.role] || 0) + 0.01; if (b.route) u.route = (u.route || 0) + 0.02; if (b.lay.style !== 'none') u.frame = (u.frame || 0) + 0.2;      // the body of the frame
  for (const m of [...b.frame.meshes, ...b.names.meshes.flat(), ...(b.city?.meshes || [])]) u[m.role] = (u[m.role] || 0) + 0.02; return u;
}
export const colourPlan = (design, b) => filaments(colorsOf(design), usedRoles(b), design.maxColors || 99);

/**
 * view: {az, tilt (degrees above the table, 90 = from above), zoom, at: [x, y]}. Without `at` the whole piece fills the picture. Returns {w, h, rgb}.
 */
export function picture(design, b, { w = 1200, h = 900, az = -20, tilt = 52, zoom = 1, at, ss = 2, background = [236, 238, 240], fov = 24 } = {}) {
  const plan = colourPlan(design, b), col = Object.fromEntries(ROLE_IDS.map(r => [r, lin(rgb(plan.colorOf(r)))])), byId = [null, ...ROLE_IDS.map(r => col[r])], W = w * ss, H = h * ss, full = b.lay.full;
  const mid = at || [(full[0] + full[2]) / 2, (full[1] + full[3]) / 2], target = [mid[0], mid[1], at?.[2] ?? b.lv.rim + 2], A = az * Math.PI / 180, T = Math.min(89.9, tilt) * Math.PI / 180, dir = [Math.sin(A) * Math.cos(T), -Math.cos(A) * Math.cos(T), Math.sin(T)];
  const half = Math.tan(fov * Math.PI / 360), F = dir.map(v => -v), R = norm(cross(F, [0, 0, 1])), U = cross(R, F), f = H / 2 / half; let dist = Math.hypot(full[2] - full[0], (full[3] - full[1]) * 0.9) / 2 * 0.84 / zoom / half * Math.max(1, h / w * 1.1);
  if (!at) {      // move the camera until the outline just fits, with a little air around it
    const high = b.lay.style === 'none' ? b.lv.rim : b.lv.rim + b.lv.text, rim = (b.lay.outer?.length ? b.lay.outer : [[full[0], full[1]], [full[2], full[1]], [full[2], full[3]], [full[0], full[3]]]).flatMap(p => [[p[0], p[1], 0], [p[0], p[1], high]]); rim.push(...peaks([...(b.city?.meshes || []), ...(b.resin?.body || [])], full, high + 4));
    for (let n = 0; n < 6; n++) { let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const p of rim) { const q = p.map((v, i) => v - target[i] - dir[i] * dist), z = dot(q, F), x = dot(q, R) / z / half / (w / h), y = dot(q, U) / z / half; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } const cx = (x0 + x1) / 2 * half * (w / h) * dist, cy = (y0 + y1) / 2 * half * dist; for (let i = 0; i < 3; i++) target[i] += R[i] * cx + U[i] * cy; dist *= Math.max(x1 - x0, (y1 - y0) * 1.03) / 2 / 0.9; }
    dist /= zoom;
  }
  const eye = target.map((v, i) => v + dir[i] * dist);
  const meshes = [], add = (m, o) => { if (m && m.tri.length) meshes.push({ pos: m.pos, tri: m.tri, ...o }); };
  for (const m of [...b.back.meshes, ...b.frame.meshes]) add(m, { c: col[m.role] });
  if (b.resin) for (const m of [...b.resin.body, ...b.resin.parts]) add(m, { c: col[m.role], smooth: m.kind === 'ground' && design.style === 'relief' }); else for (const m of b.land.walls) add(m, { c: col[m.role] });
  const t = b.land.tin, tp = new Float32Array(t.n * 3); for (let i = 0; i < t.n; i++) { tp[i * 3] = t.x[i]; tp[i * 3 + 1] = t.y[i]; tp[i * 3 + 2] = t.z[i]; }
  if (!b.resin) add({ pos: tp, tri: t.tri }, { land: 1 });
  if (b.land.banks && !b.resin) { const q = tp.slice(); for (let i = 2; i < q.length; i += 3) q[i] -= b.land.waterDrop; add({ pos: q, tri: t.tri }, { land: 2 }); add(b.land.banks, { c: col[b.land.roles[0]], both: true }); }
  if (!b.resin) { add(b.route, { c: col.route }); for (const m of b.names.meshes.flat()) add(m, { c: col[m.role] }); for (const m of b.city?.meshes || []) add(m, { c: col[m.role] }); }

  // light: a depth map seen from the lamp
  const lamp = norm([-0.55, 0.62, 0.78]), Lx = norm(cross([0, 0, 1], lamp)), Ly = cross(lamp, Lx), rad = Math.hypot(full[2] - full[0], full[3] - full[1]) / 2 + 12, SN = 1400, sk = SN / (2 * rad), sh = new Float32Array(SN * SN).fill(-1e9);
  const raster = (ax, ay, bx, by, cx, cy, w2, h2, fn) => {
    const den = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (Math.abs(den) < 1e-12) return; const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)), x1 = Math.min(w2 - 1, Math.floor(Math.max(ax, bx, cx) - 0.5)), y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)), y1 = Math.min(h2 - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const px = x + 0.5, py = y + 0.5, u = ((px - ax) * (cy - ay) - (py - ay) * (cx - ax)) / den, v = ((bx - ax) * (py - ay) - (by - ay) * (px - ax)) / den; if (u >= -1e-7 && v >= -1e-7 && u + v <= 1 + 1e-7) fn(x, y, u, v); }
  };
  const P = b.land.paint, role = (x, y) => { const i = Math.floor((x - P.x0) / P.px), j = Math.floor((y - P.y0) / P.px); return i < 0 || j < 0 || i >= P.W || j >= P.H ? 0 : P.data[j * P.W + i]; }, WATER = b.ID.water;
  for (const m of meshes) {
    const { pos: p, tri } = m, n = p.length / 3, X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n);
    for (let i = 0; i < n; i++) { const q = [p[i * 3] - target[0], p[i * 3 + 1] - target[1], p[i * 3 + 2]]; X[i] = (dot(q, Lx) + rad) * sk; Y[i] = (dot(q, Ly) + rad) * sk; Z[i] = dot(q, lamp); }
    if (m.land === 2) continue;
    for (let i = 0; i < tri.length; i += 3) { const a = tri[i], q = tri[i + 1], c = tri[i + 2]; raster(X[a], Y[a], X[q], Y[q], X[c], Y[c], SN, SN, (x, y, u, v) => { const z = Z[a] + (Z[q] - Z[a]) * u + (Z[c] - Z[a]) * v, o = y * SN + x; if (z > sh[o]) sh[o] = z; }); }
  }
  const lit = (x, y, z, bias = 0.35) => { const q = [x - target[0], y - target[1], z], u = (dot(q, Lx) + rad) * sk - 0.5, v = (dot(q, Ly) + rad) * sk - 0.5, d = dot(q, lamp) + bias; let s = 0; for (const [i, j] of [[-0.7, -0.3], [0.3, -0.7], [0.7, 0.3], [-0.3, 0.7], [0, 0], [1.4, 1.2], [-1.3, 1.4], [1.3, -1.4], [-1.4, -1.2]]) { const a = Math.round(u + i), c = Math.round(v + j); if (a < 0 || c < 0 || a >= SN || c >= SN || sh[c * SN + a] <= d) s++; } return s / 9; };

  const zb = new Float32Array(W * H).fill(1e9), img = new Float32Array(W * H * 3), bg = lin(background);
  // the table with its shadow
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = (y * W + x) * 3, sx = (x + 0.5 - W / 2) / f, sy = (H / 2 - y - 0.5) / f, d = [F[0] + R[0] * sx + U[0] * sy, F[1] + R[1] * sx + U[1] * sy, F[2] + U[2] * sy]; let k = 1; if (d[2] < -1e-4) { const t2 = -eye[2] / d[2], gx = eye[0] + d[0] * t2, gy = eye[1] + d[1] * t2; if (Math.hypot(gx - target[0], gy - target[1]) < rad * 1.4 && (x ^ y) >= 0) k = 0.62 + 0.38 * lit(gx, gy, 0); } img[o] = bg[0] * k; img[o + 1] = bg[1] * k; img[o + 2] = bg[2] * k; }
  for (const m of meshes) {
    const { pos: p, tri } = m, n = p.length / 3, X = new Float32Array(n), Y = new Float32Array(n), D = new Float32Array(n);
    for (let i = 0; i < n; i++) { const q = [p[i * 3] - eye[0], p[i * 3 + 1] - eye[1], p[i * 3 + 2] - eye[2]], z = dot(q, F); X[i] = W / 2 + dot(q, R) / z * f; Y[i] = H / 2 - dot(q, U) / z * f; D[i] = 1 / z; }
    let N = null; if (m.land || m.smooth) { N = new Float32Array(p.length); for (let i = 0; i < tri.length; i += 3) { const a = tri[i] * 3, q = tri[i + 1] * 3, c = tri[i + 2] * 3, nn = cross([p[q] - p[a], p[q + 1] - p[a + 1], p[q + 2] - p[a + 2]], [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]]); for (const v of [a, q, c]) { N[v] += nn[0]; N[v + 1] += nn[1]; N[v + 2] += nn[2]; } } if (design.style === 'facets' || design.style === 'steps') N = null; }
    for (let i = 0; i < tri.length; i += 3) {
      const a = tri[i], q = tri[i + 1], c = tri[i + 2], area = (X[q] - X[a]) * (Y[c] - Y[a]) - (Y[q] - Y[a]) * (X[c] - X[a]); if (area >= 0 && !m.both) continue;
      const A3 = a * 3, B3 = q * 3, C3 = c * 3; let fn = norm(cross([p[B3] - p[A3], p[B3 + 1] - p[A3 + 1], p[B3 + 2] - p[A3 + 2]], [p[C3] - p[A3], p[C3 + 1] - p[A3 + 1], p[C3 + 2] - p[A3 + 2]])); if (m.both && dot(fn, F) > 0) fn = fn.map(v => -v);
      raster(X[a], Y[a], X[q], Y[q], X[c], Y[c], W, H, (x, y, u, v) => {
        const inv = D[a] + (D[q] - D[a]) * u + (D[c] - D[a]) * v, z = 1 / inv, o = y * W + x; if (z >= zb[o]) return;
        const wa = (1 - u - v) * D[a] * z, wb = u * D[q] * z, wc = v * D[c] * z, gx = p[A3] * wa + p[B3] * wb + p[C3] * wc, gy = p[A3 + 1] * wa + p[B3 + 1] * wb + p[C3 + 1] * wc, gz = p[A3 + 2] * wa + p[B3 + 2] * wb + p[C3 + 2] * wc;
        let k = m.c, nn = fn; if (m.land) { const r = role(gx, gy); if ((r === WATER) !== (m.land === 2) && b.land.banks) return; k = byId[r] || byId[1]; if (N) nn = norm([N[A3] * wa + N[B3] * wb + N[C3] * wc, N[A3 + 1] * wa + N[B3 + 1] * wb + N[C3 + 1] * wc, N[A3 + 2] * wa + N[B3 + 2] * wb + N[C3 + 2] * wc]); }
        if (m.smooth) { const q2 = norm([N[A3] * wa + N[B3] * wb + N[C3] * wc, N[A3 + 1] * wa + N[B3 + 1] * wb + N[C3 + 1] * wc, N[A3 + 2] * wa + N[B3 + 2] * wb + N[C3 + 2] * wc]); if (dot(q2, fn) > 0.9) nn = q2; }      // edges of the pockets stay sharp
        zb[o] = z; const s = Math.max(0, dot(nn, lamp)), l = s > 0 ? lit(gx, gy, gz, 0.16 + 0.3 / Math.max(0.25, s)) : 0, e = 0.36 + 0.2 * nn[2] + 0.1 * Math.max(0, -nn[1]) + 0.86 * s * l; img[o * 3] = k[0] * e; img[o * 3 + 1] = k[1] * e; img[o * 3 + 2] = k[2] * e;
      });
    }
  }
  const out = new Uint8Array(w * h * 3), enc = v => { v = Math.min(1, v); return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)); };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) { let s = 0; for (let j = 0; j < ss; j++) for (let i = 0; i < ss; i++) s += img[((y * ss + j) * W + x * ss + i) * 3 + k]; out[(y * w + x) * 3 + k] = enc(s / ss / ss); }
  return { w, h, rgb: out, plan };
}
export { fill };
