// A small lasting picture of a piece: its colours, its heights and its outline, without the full geometry. A wall can show dozens of them.
//   const b = await bake(app.viewer, { px: 1024 })     a plain object with Blobs (200 to 500 KB) that fits into IndexedDB. Everything is drawn before the first wait, so it also works inside viewer.lend().
//   const g = await restore(b)                          a Group in mm: the middle at 0/0, the back at z = 0, the front towards +z, y up
//   const o = await opened(b)                           the unpacked pictures, for whoever draws the piece in another way (hang.js): { map, w, h, z: heights in mm, -1 outside, ...}
//   const o = await taken(app.viewer, { px })           the same straight from the viewer, without packing anything; packed(o) does that later
import * as T from '../../vendor/three.js';
import { el } from './dom.js';

const STEP = 0.02;      // heights are kept in steps of 0.02 mm
const canvas = (w, h) => { const c = el('canvas'); c.width = w; c.height = h; return c; };
const pack = (c, type = 'image/webp', q = 0.88) => new Promise((ok, bad) => c.toBlob(b => b ? ok(b) : bad(new Error('picture')), type, q));

/** Colours run on a little beyond the edge, so that no pale line shows there when the picture is made smaller. */
function bleed(c, z, w, h, turns = 6) {
  const g = c.getContext('2d'), im = g.getImageData(0, 0, w, h), D = im.data, on = new Uint8Array(w * h); let edge = []; for (let i = 0; i < on.length; i++) on[i] = z[i] >= 0 ? 1 : 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (on[i]) continue; if ((x && on[i - 1]) || (x < w - 1 && on[i + 1]) || (y && on[i - w]) || (y < h - 1 && on[i + w])) edge.push(i); }
  for (let t = 0; t < turns && edge.length; t++) {
    const next = new Set(), put = []; for (const i of edge) { let R = 0, G = 0, B = 0, k = 0; const x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h) { if (on[j] === 1) { R += D[j * 4]; G += D[j * 4 + 1]; B += D[j * 4 + 2]; k++; } else next.add(j); } if (k) put.push([i, R / k, G / k, B / k]); }
    for (const [i, R, G, B] of put) { on[i] = 1; D[i * 4] = R; D[i * 4 + 1] = G; D[i * 4 + 2] = B; next.delete(i); } edge = [...next];
  }
  let R = 0, G = 0, B = 0, k = 0; for (let i = 0; i < w * h; i += 7) if (z[i] >= 0) { R += D[i * 4]; G += D[i * 4 + 1]; B += D[i * 4 + 2]; k++; }
  for (let i = 0; i < w * h; i++) { if (!on[i]) { D[i * 4] = R / k; D[i * 4 + 1] = G / k; D[i * 4 + 2] = B / k; } D[i * 4 + 3] = 255; } const o = canvas(w, h); o.getContext('2d').putImageData(im, 0, 0); return o;
}
const squeeze = async (b, way) => (typeof CompressionStream === 'function' ? { z: 1, b: await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream('deflate-raw'))).blob() } : { z: 0, b: new Blob([b]) });
const loosen = async (b, z) => new Uint8Array(await (z ? new Response(b.stream().pipeThrough(new DecompressionStream('deflate-raw'))) : b).arrayBuffer());

/** Tiles lie 0.3 mm apart. Across a room nobody sees the wall in that gap, but a coarse net would show it as a pale line: here they touch. */
const tight = P => { const n = P.length, ax = P.reduce((s, p) => s + p[0], 0) / n, ay = P.reduce((s, p) => s + p[1], 0) / n, near = Math.min(...P.map((p, i) => { const q = P[(i + 1) % n]; return Math.abs((q[0] - p[0]) * (ay - p[1]) - (q[1] - p[1]) * (ax - p[0])) / (Math.hypot(q[0] - p[0], q[1] - p[1]) || 1e-6); })), f = 1 + 0.16 / Math.max(5, near); return P.map(([x, y]) => [ax + (x - ax) * f, ay + (y - ay) * f]); };
/** The line around a picture of several tiles: all their sides without those that two of them share. Two tiles end a little before their common line, so a side counts as shared when both ends are within 1 mm. */
export function around(rings) {
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), all = rings.flatMap((R, k) => R.map((p, i) => [p, R[(i + 1) % R.length], k])), left = all.filter(([a, b, k]) => !all.some(([c, d, m]) => k !== m && far(a, d) < 1 && far(b, c) < 1)), loops = [], area = P => Math.abs(P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0));
  while (left.length) { const L = [left.shift()]; for (;;) { const end = L.at(-1)[1]; let best = -1, d = 1; left.forEach((e, i) => { const f = far(e[0], end); if (f < d) { d = f; best = i; } }); if (best < 0) break; L.push(...left.splice(best, 1)); } loops.push(L.map(e => e[0])); } return loops.sort((a, b) => area(b) - area(a))[0];
}
/** The piece in the viewer, ready to be drawn or packed: { shape, size, top, rim, back, outer: the outline around 0/0, edge: the colour of the side at every corner, map: a canvas, z: heights in mm (-1 outside), w, h: how many of them }. A picture of several tiles also has parts and edges: outline and colours of every tile. lit: false saves the time for the soft light, which only the small picture `thumb` needs. */
export async function taken(viewer, { px = 1024, lit = true } = {}) {
  if (!viewer.lent) await viewer.setting; const { lay, apart } = viewer; if (!lay) throw new Error('nothing to show'); if (apart) { viewer.lift = null; viewer.spread(0); } const a = viewer.above({ px, lit }); if (apart) viewer.spread(apart); return cutOut(await a, lay);      // tiles that are shown apart come together for the moment of the picture
}
/** Makes a piece of what viewer.above() gives. */
export function cutOut(a, lay) {
  const { w, h, box } = a, [x0, y0, x1, y1] = box, rings = lay.tiles?.length > 1 ? lay.tiles.map(t => t.outer) : null, k = Math.max(1, Math.round(Math.max(w, h) / (rings ? 768 : 512))), gw = Math.floor(w / k), gh = Math.floor(h / k), z = new Float32Array(gw * gh), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { let s = 0, m = 0; for (let j = 0; j < k; j++) for (let i = 0, o = (y * k + j) * w + x * k; i < k; i++, o++) { const v = a.heights[o]; if (v >= 0) { s += v; m++; } } z[y * gw + x] = m ? s / m : -1; }
  const map = bleed(a.colours, a.heights, w, h), D = map.getContext('2d').getImageData(0, 0, w, h).data, line = rings ? around(rings) : a.outer, round = P => P.map(([x, y]) => [+(x - cx).toFixed(2), +(y - cy).toFixed(2)]), tone = P => { const ax = P.reduce((s, p) => s + p[0], 0) / P.length, ay = P.reduce((s, p) => s + p[1], 0) / P.length; return P.map(([x, y]) => { const f = 1 - 1.6 * (x1 - x0) / w / Math.hypot(x - ax, y - ay), i = Math.min(w - 1, Math.max(0, Math.floor((ax + (x - ax) * f - x0) / (x1 - x0) * w))), j = Math.min(h - 1, Math.max(0, Math.floor((y1 - ay - (y - ay) * f) / (y1 - y0) * h))), o = (j * w + i) * 4; return D[o] << 16 | D[o + 1] << 8 | D[o + 2]; }); };
  return { v: 1, shape: lay.shape, size: [x1 - x0, y1 - y0], top: a.top, rim: lay.levels?.rim || 0, back: lay.back || '', outer: round(line), edge: tone(line), ...(rings && { parts: rings.map(r => round(tight(r))), edges: rings.map(tone) }), map, z, w: gw, h: gh, soft: a.light };
}
/** Takes the lasting picture of what stands in the viewer. */
export const bake = async (viewer, how) => packed(await taken(viewer, how));
export async function packed({ map, z, w, h, soft, ...o }) {
  const n = w * h, q = new Uint16Array(n); for (let i = 0; i < n; i++) q[i] = z[i] < 0 ? 0 : Math.round(z[i] / STEP) + 1; const two = new Uint8Array(n * 2), long = Math.max(map.width, map.height), [sx, sy] = o.size;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, d = (q[i] - (x ? q[i - 1] : y ? q[i - w] : 0)) & 65535, s = d & 32768 ? ((~d & 32767) << 1) | 1 : d << 1; two[i] = s >> 8; two[n + i] = s & 255; }      // the difference to the neighbour, small and large halves apart: that packs well
  const small = canvas(Math.round(map.width * 240 / long), Math.round(map.height * 240 / long)), g = small.getContext('2d'); g.beginPath(); for (const [x, y] of o.outer) g.lineTo((x / sx + 0.5) * small.width, (0.5 - y / sy) * small.height); g.closePath(); g.clip(); g.imageSmoothingQuality = 'high'; g.drawImage(map, 0, 0, small.width, small.height); if (soft) { g.globalCompositeOperation = 'multiply'; g.drawImage(soft, 0, 0, small.width, small.height); }
  const [colours, heights, thumb] = await Promise.all([pack(map), squeeze(two), pack(small, 'image/webp', 0.85)]); return { ...o, colours, heights: heights.b, packed: heights.z, grid: [w, h], thumb };
}

/** Unpacks one. Gives { ...b, map: the colours as an ImageBitmap, z: Float32Array of heights in mm (-1 outside), w, h: how many of them }. */
export async function opened(b) {
  const [gw, gh] = b.grid, n = gw * gh, [two, map] = await Promise.all([loosen(b.heights, b.packed), createImageBitmap(b.colours)]), z = new Float32Array(n), q = new Uint16Array(n);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const i = y * gw + x, s = two[i] << 8 | two[n + i], d = s & 1 ? ~(s >> 1) : s >> 1; q[i] = (x ? q[i - 1] : y ? q[i - gw] : 0) + d; z[i] = q[i] ? (q[i] - 1) * STEP : -1; }
  return { ...b, map, z, w: gw, h: gh };
}

const convex = P => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], c = P[(i + 2) % P.length], k = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); if (Math.abs(k) < 1e-4) continue; if (s && Math.sign(k) !== s) return 0; s = Math.sign(k); } return s; };
/** The front of a piece as a net of squares, cut along its outline, and its sides; of several tiles every one for itself. cells: how many squares along the longer side. Gives { top, side } as geometries; the colours of the sides stand in `color`. */
export function relief(o, cells = 220) {
  const [sx, sy] = o.size, long = Math.max(sx, sy), nx = Math.max(8, Math.round(cells * sx / long)), ny = Math.max(8, Math.round(cells * sy / long)), floor = o.rim || 0.4, pos = [], uv = [], tri = [], sp = [], sn = [], sc = [], st = [], col = new T.Color(), X = i => (i / nx - 0.5) * sx, Y = j => (j / ny - 0.5) * sy;
  const high = (x, y) => { const u = Math.min(o.w - 1, Math.max(0, (x / sx + 0.5) * o.w - 0.5)), v = Math.min(o.h - 1, Math.max(0, (0.5 - y / sy) * o.h - 0.5)), i = Math.min(o.w - 2, Math.floor(u)), j = Math.min(o.h - 2, Math.floor(v)), f = u - i, g = v - j; let s = 0, m = 0; for (const [a, b, w] of [[i, j, (1 - f) * (1 - g)], [i + 1, j, f * (1 - g)], [i, j + 1, (1 - f) * g], [i + 1, j + 1, f * g]]) { const e = o.z[b * o.w + a]; if (e >= 0 && w > 0) { s += e * w; m += w; } } if (m) return s / m; for (let r = 1; r < 6; r++) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const e = o.z[Math.min(o.h - 1, Math.max(0, j + b)) * o.w + Math.min(o.w - 1, Math.max(0, i + a))]; if (e >= 0) return e; } return floor; };
  const put = (x, y) => { pos.push(x, y, high(x, y)); uv.push(x / sx + 0.5, 0.5 - y / sy); return pos.length / 3 - 1; };
  (o.parts || [o.outer]).forEach((ring, part) => {
    const way = convex(ring), back = way < 0, P = back ? [...ring].reverse() : ring, E = back ? [...(o.edges?.[part] || o.edge)].reverse() : o.edges?.[part] || o.edge, n = P.length, at = (i, j) => j * (nx + 1) + i, id = new Map(), F = new Map(), grid = (v, s, k, up) => Math.min(k, Math.max(0, up ? Math.ceil((v / s + 0.5) * k) : Math.floor((v / s + 0.5) * k)));
    const i0 = grid(Math.min(...P.map(p => p[0])), sx, nx), i1 = grid(Math.max(...P.map(p => p[0])), sx, nx, true), j0 = grid(Math.min(...P.map(p => p[1])), sy, ny), j1 = grid(Math.max(...P.map(p => p[1])), sy, ny, true), far = (x, y) => { let m = Infinity; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-6) continue; m = Math.min(m, ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / l); } return m; };
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) F.set(at(i, j), way ? far(X(i), Y(j)) : 1); const node = (i, j) => { const k = at(i, j); if (!id.has(k)) id.set(k, put(X(i), Y(j))); return id.get(k); };
    const cut = Q => { for (let i = 0; i < n && Q.length; i++) { const a = P[i], b = P[(i + 1) % n], d = q => (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]), R = []; for (let k = 0; k < Q.length; k++) { const p = Q[k], q = Q[(k + 1) % Q.length], e = d(p), f = d(q); if (e >= 0) R.push(p); if ((e < 0) !== (f < 0)) { const t = e / (e - f); R.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } } Q = R; } return Q; };
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
      const f = [F.get(at(i, j)), F.get(at(i + 1, j)), F.get(at(i + 1, j + 1)), F.get(at(i, j + 1))]; if (Math.max(...f) < -long / cells * 2) continue; if (Math.min(...f) >= 0) { const a = node(i, j), b = node(i + 1, j), c = node(i + 1, j + 1), d = node(i, j + 1); tri.push(a, b, c, a, c, d); continue; }
      const Q = cut([[X(i), Y(j)], [X(i + 1), Y(j)], [X(i + 1), Y(j + 1)], [X(i), Y(j + 1)]]); if (Q.length < 3) continue; const v = Q.map(q => put(...q)); for (let k = 1; k < v.length - 1; k++) tri.push(v[0], v[k], v[k + 1]);
    }
    // the sides: corners stay sharp, round outlines stay round
    const nor = i => { const a = P[i], b = P[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; };
    for (let i = 0; i < n; i++) {
      const a = P[i], b = P[(i + 1) % n], m = nor(i), soft = j => { const q = nor((j + n) % n); return q[0] * m[0] + q[1] * m[1] > 0.9 ? [m[0] + q[0], m[1] + q[1]] : m; }, na = soft(i - 1), nb = soft(i + 1), k = sp.length / 3;
      for (const [p, q, e] of [[a, na, E[i]], [b, nb, E[(i + 1) % n]]]) { const l = Math.hypot(...q), z = high(p[0] - m[0] * 0.3, p[1] - m[1] * 0.3); col.set(e); for (const h of [0, z]) { sp.push(p[0], p[1], h); sn.push(q[0] / l, q[1] / l, 0); sc.push(col.r, col.g, col.b); } } st.push(k, k + 2, k + 3, k, k + 3, k + 1);
    }
  });
  const net = (index, L) => { const g = new T.BufferGeometry(); for (const [k, v, m] of L) g.setAttribute(k, new T.BufferAttribute(new Float32Array(v), m)); g.setIndex(new T.BufferAttribute(new Uint32Array(index), 1)); return g; }; return { top: net(tri, [['position', pos, 3], ['uv', uv, 2]]), side: net(st, [['position', sp, 3], ['normal', sn, 3], ['color', sc, 3]]) };
}
/** The colours as a texture that stays calm from far away. */
export function colourMap(o, r) { const t = new T.Texture(o.map); t.colorSpace = T.SRGBColorSpace; t.flipY = false; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t; }

/** The piece for any three.js scene. */
export async function restore(b, { cells = 220 } = {}) {
  const o = await opened(b), { top, side } = relief(o, cells), [sx, sy] = o.size, N = new Uint8Array(o.w * o.h * 4), dx = sx / o.w, dy = sy / o.h, at = (x, y) => { const e = o.z[Math.min(o.h - 1, Math.max(0, y)) * o.w + Math.min(o.w - 1, Math.max(0, x))]; return e < 0 ? o.rim : e; };
  for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++) { const a = -(at(x + 1, y) - at(x - 1, y)) / 2 / dx, c = (at(x, y + 1) - at(x, y - 1)) / 2 / dy, l = Math.hypot(a, c, 1), i = (y * o.w + x) * 4; N[i] = 127.5 + 127.5 * a / l; N[i + 1] = 127.5 + 127.5 * c / l; N[i + 2] = 127.5 + 127.5 / l; N[i + 3] = 255; }
  const nm = new T.DataTexture(N, o.w, o.h, T.RGBAFormat, T.UnsignedByteType); nm.minFilter = T.LinearMipmapLinearFilter; nm.magFilter = T.LinearFilter; nm.generateMipmaps = true; nm.anisotropy = 4; nm.needsUpdate = true; top.computeVertexNormals();
  const g = new T.Group(), a = new T.Mesh(top, new T.MeshStandardMaterial({ map: colourMap(o), normalMap: nm, normalMapType: 1, roughness: 0.62, metalness: 0 })), c = new T.Mesh(side, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 })); a.castShadow = a.receiveShadow = c.castShadow = c.receiveShadow = true; g.add(a, c); g.userData = { size: o.size, top: o.top, shape: o.shape }; return g;
}
