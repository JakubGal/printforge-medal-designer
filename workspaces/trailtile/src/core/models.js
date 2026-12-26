// Real 3D models of famous buildings: finds them, reads them, sets them on their outline of the map and makes solids that can be printed.
import { unzipSync } from '../../vendor/fflate.js';
import { distance2, fill } from './raster.js';
import { Placement, ringArea } from './geo.js';
import { COMMONS, COPIES, LANDMARKS, MAKERS, SCANS } from './landmarks.js';

// ---------------------------------------------------------------- reading files

/** Why the last call gave null, in plain words. */
export let why = '';
const no = text => { why = text; return null; };
const MOST = 6e6;      // triangles; more than that does not fit into the memory of a browser tab beside a city

/** All pieces of a file as one mesh. A piece is { pos, tri, m }: tri = null means that every three points are a triangle, m is its place as a 4 x 4 matrix in columns, or null. */
function gather(pieces) {
  let n = 0, t = 0; for (const p of pieces) { n += p.pos.length / 3; t += (p.tri ? p.tri.length : p.pos.length / 3) / 3 | 0; } if (!t) return no('There are no surfaces in this file.'); if (t > MOST) return no('This model has too many triangles.');
  const pos = new Float32Array(n * 3), tri = new Uint32Array(t * 3); let a = 0, b = 0;
  for (const { pos: p, tri: q, m } of pieces) {
    const from = a / 3, count = p.length / 3 | 0, flip = m && m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]) < 0;
    for (let i = 0; i < count * 3; i += 3) { const x = p[i], y = p[i + 1], z = p[i + 2]; if (m) { pos[a++] = m[0] * x + m[4] * y + m[8] * z + m[12]; pos[a++] = m[1] * x + m[5] * y + m[9] * z + m[13]; pos[a++] = m[2] * x + m[6] * y + m[10] * z + m[14]; } else { pos[a++] = x; pos[a++] = y; pos[a++] = z; } }
    const k = q ? q.length - q.length % 3 : count - count % 3; for (let i = 0; i < k; i += 3) { const u = q ? q[i] : i, v = q ? q[i + 1] : i + 1, w = q ? q[i + 2] : i + 2; if (u >= count || v >= count || w >= count) continue; tri[b++] = from + u; tri[b++] = from + (flip ? w : v); tri[b++] = from + (flip ? v : w); }
  }
  return weld(pos, tri.subarray(0, b));
}

/** Joins points that lie in the same place (nearer than a hundred-thousandth of the size) and drops triangles without an area. */
function weld(pos, tri, share = 1e-5) {
  const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], n = pos.length / 3; for (let i = 0; i < tri.length; i++) { const o = tri[i] * 3; for (let k = 0; k < 3; k++) { const v = pos[o + k]; if (v < b[k]) b[k] = v; if (v > b[k + 3]) b[k + 3] = v; } }
  const size = Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]); if (!(size > 0 && size < 1e30)) return no('The points of this model make no sense.');
  const tol = size * share, T2 = tol * tol, bits = Math.ceil(Math.log2(n * 2 + 2)), mask = (1 << bits) - 1, head = new Int32Array(mask + 1).fill(-1), next = new Int32Array(n), to = new Int32Array(n).fill(-1), at = i => (Math.imul(i[0], 73856093) ^ Math.imul(i[1], 19349663) ^ Math.imul(i[2], 83492791)) >>> 0 & mask, c = [0, 0, 0], d = [0, 0, 0], e = [0, 0, 0], out = new Float32Array(n * 3); let m = 0;
  const find = i => {
    const o = i * 3, x = pos[o], y = pos[o + 1], z = pos[o + 2]; if (!(x - x + y - y + z - z === 0)) return -2;
    for (let k = 0; k < 3; k++) { const v = (pos[o + k] - b[k]) / tol; c[k] = Math.floor(v); d[k] = v - c[k] < 0.5 ? -1 : 1; }
    for (let q = 0; q < 8; q++) { e[0] = c[0] + (q & 1 ? d[0] : 0); e[1] = c[1] + (q & 2 ? d[1] : 0); e[2] = c[2] + (q & 4 ? d[2] : 0); for (let j = head[at(e)]; j >= 0; j = next[j]) { const p = j * 3, dx = out[p] - x, dy = out[p + 1] - y, dz = out[p + 2] - z; if (dx * dx + dy * dy + dz * dz <= T2) return j; } }
    out[m * 3] = x; out[m * 3 + 1] = y; out[m * 3 + 2] = z; const h = at(c); next[m] = head[h]; head[h] = m; return m++;
  };
  const t = new Uint32Array(tri.length); let k = 0; for (let i = 0; i < tri.length; i += 3) {
    const q = [tri[i], tri[i + 1], tri[i + 2]]; for (let j = 0; j < 3; j++) { if (to[q[j]] === -1) to[q[j]] = find(q[j]); q[j] = to[q[j]]; }
    if (q[0] < 0 || q[1] < 0 || q[2] < 0 || q[0] === q[1] || q[1] === q[2] || q[0] === q[2]) continue; t[k++] = q[0]; t[k++] = q[1]; t[k++] = q[2];
  }
  return k ? { pos: out.slice(0, m * 3), tri: t.slice(0, k) } : no('There are no surfaces in this file.');
}

const ARRAYS = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, MANY = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
/** The numbers of one glTF accessor; view(i) gives the bytes of a buffer view. */
function numbers(g, i, view) {
  const a = g.accessors[i], T = ARRAYS[a.componentType], n = MANY[a.type], size = T.BYTES_PER_ELEMENT, whole = a.normalized ? { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }[a.componentType] : 0; let out = new T(a.count * n);
  const read = (v, from, count, into) => { const b = view(v), step = g.bufferViews[v].byteStride || n * size, raw = new Uint8Array(into.buffer), bytes = n * size; if (from + (count - 1) * step + bytes > b.length) throw new Error('short'); if (step === bytes) raw.set(b.subarray(from, from + count * bytes)); else for (let k = 0; k < count; k++) for (let j = 0, p = from + k * step, q = k * bytes; j < bytes; j++) raw[q + j] = b[p + j]; return into; };
  if (a.bufferView !== undefined) read(a.bufferView, a.byteOffset || 0, a.count, out);
  if (a.sparse) { const s = a.sparse, I = ARRAYS[s.indices.componentType], b = view(s.indices.bufferView), o = s.indices.byteOffset || 0, at = new I(b.slice(o, o + s.count * I.BYTES_PER_ELEMENT).buffer), v = view(s.values.bufferView), p = s.values.byteOffset || 0, val = new T(v.slice(p, p + s.count * n * size).buffer); for (let k = 0; k < s.count; k++) for (let j = 0; j < n; j++) out[at[k] * n + j] = val[k * n + j]; }
  if (whole) out = Float32Array.from(out, v => Math.max(-1, v / whole)); return out;
}
const times = (a, b) => { const c = new Float64Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; c[i * 4 + j] = s; } return c; };
/** The place of a glTF node: its matrix, or move x turn x size. */
function placeOf(n) {
  if (n.matrix) return Float64Array.from(n.matrix); const [x, y, z, w] = n.rotation || [0, 0, 0, 1], [a, b, c] = n.scale || [1, 1, 1], t = n.translation || [0, 0, 0];
  return Float64Array.of((1 - 2 * (y * y + z * z)) * a, 2 * (x * y + z * w) * a, 2 * (x * z - y * w) * a, 0, 2 * (x * y - z * w) * b, (1 - 2 * (x * x + z * z)) * b, 2 * (y * z + x * w) * b, 0, 2 * (x * z + y * w) * c, 2 * (y * z - x * w) * c, (1 - 2 * (x * x + y * y)) * c, 0, t[0], t[1], t[2], 1);
}
/** What stands around a building in many models and is no part of it. */
const JUNK = /(^|[^a-z])(trees?|leaf|leaves|foliage|plants?|bush(es)?|grass|people|persons?|humans?|man|woman|cars?|vehicles?|sky(box|dome|sphere)?|clouds?|shadow|lights?|camera|water|sea|river)([^a-z]|$)/i;
/** Every drawn piece of a glTF scene: { mesh primitive, matrix }. Without pictures, lines and points. */
function drawn(g) {
  const out = [], nodes = g.nodes || [], roots = g.scenes?.[g.scene || 0]?.nodes || (() => { const below = new Set(nodes.flatMap(n => n.children || [])); return nodes.map((_, i) => i).filter(i => !below.has(i)); })();
  const walk = (i, m, deep) => { const n = nodes[i]; if (!n || deep > 80) return; const at = times(m, placeOf(n)); if (n.mesh !== undefined && !JUNK.test(n.name || '')) for (const p of g.meshes[n.mesh].primitives) if ((p.mode ?? 4) > 3 && p.attributes?.POSITION !== undefined && !JUNK.test(g.materials?.[p.material]?.name || '')) out.push({ p, m: at }); for (const c of n.children || []) walk(c, at, deep + 1); };
  for (const r of roots) walk(r, Float64Array.of(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1), 0); return out;
}
const packed = g => (g.extensionsRequired || []).some(e => /draco|meshopt/i.test(e)) && no('The surfaces of this model are packed in a way that this page cannot read (Draco or meshopt). Save it without compression.');
/** A glTF scene as one mesh in metres, y up. */
function gltf(g, view) {
  if (packed(g) === null) return null; const done = new Map(), get = i => { if (!done.has(i)) done.set(i, numbers(g, i, view)); return done.get(i); };
  return gather(drawn(g).map(({ p, m }) => {
    const pos = get(p.attributes.POSITION); let tri = p.indices === undefined ? null : get(p.indices);
    if (p.mode === 5 || p.mode === 6) { const n = tri ? tri.length : pos.length / 3, at = i => tri ? tri[i] : i, t = []; for (let i = 0; i + 2 < n; i++) if (p.mode === 6) t.push(at(0), at(i + 1), at(i + 2)); else t.push(at(i), at(i + 1 + i % 2), at(i + 2 - i % 2)); tri = Uint32Array.from(t); } return { pos, tri, m };
  }));
}
const text = b => new TextDecoder().decode(b), four = (b, o) => (b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) >>> 0;
/** The two parts of a GLB file: its description and where its numbers start. */
function glbHead(b) { if (four(b, 0) !== 0x46546c67 || four(b, 4) !== 2 || four(b, 16) !== 0x4e4f534a) return null; const n = four(b, 12); return { n, bin: 20 + n + 8, json: b.length >= 20 + n ? JSON.parse(text(b.subarray(20, 20 + n))) : null }; }
function glb(b) { const h = glbHead(b); if (!h?.json) return no('This GLB file is broken or too old.'); return gltf(h.json, buffers(h.json, () => b.subarray(h.bin))); }
/** Gives the bytes of buffer views; other(uri) finds a buffer that is a file of its own. */
function buffers(g, other) {
  const all = new Map(), whole = i => { if (!all.has(i)) { const u = g.buffers[i].uri, d = /^data:[^,]*;base64,/.exec(u || ''); all.set(i, d ? Uint8Array.from(atob(u.slice(d[0].length)), c => c.charCodeAt(0)) : other(u)); } const b = all.get(i); if (!b) throw new Error('a part of the model is missing'); return b; };
  return i => { const v = g.bufferViews[i], o = v.byteOffset || 0; return whole(v.buffer || 0).subarray(o, o + v.byteLength); };
}

// a quick reader for files made of numbers in letters: OBJ and the readable kind of STL
let at = 0;
/** The number at `at` in the bytes; moves `at` behind it. NaN when there is none on this line. */
function number(b) {
  while (b[at] === 32 || b[at] === 9) at++; let s = 1, v = 0, d = 0, any = false; if (b[at] === 45) { s = -1; at++; } else if (b[at] === 43) at++;
  for (; b[at] > 47 && b[at] < 58; at++) { v = v * 10 + b[at] - 48; any = true; } if (b[at] === 46) for (at++; b[at] > 47 && b[at] < 58; at++) { v = v * 10 + b[at] - 48; d--; any = true; }
  if (any && (b[at] | 32) === 101) { at++; const e = b[at] === 45 ? -1 : 1; if (b[at] === 45 || b[at] === 43) at++; let q = 0; for (; b[at] > 47 && b[at] < 58; at++) q = q * 10 + b[at] - 48; d += e * q; } return any ? s * v * 10 ** d : NaN;
}
const line = b => { while (at < b.length && b[at] !== 10 && b[at] !== 13) at++; while (b[at] === 10 || b[at] === 13) at++; };
/** Numbers in a list that grows. */
class Row { constructor(T) { this.a = new T(4096); this.n = 0; } push(v) { if (this.n === this.a.length) { const b = new this.a.constructor(this.n * 2); b.set(this.a); this.a = b; } this.a[this.n++] = v; } get all() { return this.a.slice(0, this.n); } }
function obj(b) {
  const pos = new Row(Float32Array), tri = new Row(Uint32Array); let skip = false; at = 0;
  while (at < b.length) {
    while (b[at] === 32 || b[at] === 9) at++; const c = b[at], d = b[at + 1];
    if (c === 118 && (d === 32 || d === 9)) { at++; for (let k = 0; k < 3; k++) pos.push(number(b)); }
    else if (c === 102 && (d === 32 || d === 9) && !skip) { at++; const f = []; for (;;) { const v = number(b); if (v !== v) break; f.push(v < 0 ? pos.n / 3 + v : v - 1); while (at < b.length && b[at] > 32) at++; } for (let i = 2; i < f.length; i++) { tri.push(f[0]); tri.push(f[i - 1]); tri.push(f[i]); } }
    else if ((c === 111 || c === 103) && d === 32) { let e = at; while (e < b.length && b[e] !== 10) e++; skip = JUNK.test(text(b.subarray(at + 2, e))); }
    line(b);
  }
  return gather([{ pos: pos.all, tri: tri.all, m: null }]);
}
function stl(b) {
  const n = b.length > 84 ? four(b, 80) : 0; if (n && b.length >= 84 + n * 50 && b.length < 84 + n * 50 + 4096) { if (n > MOST) return no('This model has too many triangles.'); const v = new DataView(b.buffer, b.byteOffset, b.length), pos = new Float32Array(n * 9); for (let i = 0, o = 96, k = 0; i < n; i++, o += 14) for (let j = 0; j < 9; j++, o += 4) pos[k++] = v.getFloat32(o, true); return gather([{ pos, tri: null, m: null }]); }
  const pos = new Row(Float32Array); at = 0; while (at < b.length) { while (b[at] === 32 || b[at] === 9) at++; if (b[at] === 118 && b[at + 1] === 101 && b[at + 5] === 120) { at += 6; for (let k = 0; k < 3; k++) pos.push(number(b)); } line(b); } return gather([{ pos: pos.all, tri: null, m: null }]);
}
function tds(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.length), out = []; let pos = null;
  const walk = (a, z) => { while (a + 6 <= z) { const id = v.getUint16(a, true), end = Math.min(z, a + Math.max(6, v.getUint32(a + 2, true))); let o = a + 6; if (id === 0x4000) while (o < end && b[o++]); if ([0x4d4d, 0x3d3d, 0x4000, 0x4100].includes(id)) walk(o, end); else if (id === 0x4110) { const n = v.getUint16(o, true); pos = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) pos[i] = v.getFloat32(o + 2 + i * 4, true); } else if (id === 0x4120 && pos) { const n = v.getUint16(o, true), tri = new Uint32Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) tri[i * 3 + k] = v.getUint16(o + 2 + i * 8 + k * 2, true); out.push({ pos, tri, m: null }); } a = end; } };
  walk(0, b.length); return gather(out);
}
const UNITS = { micron: 1e-6, millimeter: 1e-3, centimeter: 1e-2, inch: 0.0254, foot: 0.3048, meter: 1 };
/** A 3MF file: objects that are made of triangles or of other objects, and a list of what is to be printed. */
function threeMf(files) {
  const all = new Map(), items = []; let unit = 1e-3; const get = (s, k) => new RegExp(`(?:^|\\s)${k}="([^"]*)"`).exec(s)?.[1], mat = s => { const q = s?.trim().split(/\s+/).map(Number); return q?.length === 12 ? Float64Array.of(q[0], q[1], q[2], 0, q[3], q[4], q[5], 0, q[6], q[7], q[8], 0, q[9], q[10], q[11], 1) : null; };
  const names = Object.keys(files).filter(f => /\.model$/i.test(f)).sort((a, b) => /3dmodel\.model$/i.test(b) - /3dmodel\.model$/i.test(a)); for (const f of names) {
    let o = null; for (const [, end, tag, rest] of text(files[f]).matchAll(/<(\/?)(?:\w+:)?(\w+)([^>]*)>/g)) {
      if (tag === 'vertex' && o) { o.pos.push(+get(rest, 'x')); o.pos.push(+get(rest, 'y')); o.pos.push(+get(rest, 'z')); } else if (tag === 'triangle' && o) { o.tri.push(+get(rest, 'v1')); o.tri.push(+get(rest, 'v2')); o.tri.push(+get(rest, 'v3')); }
      else if (tag === 'object') { if (end) o = null; else all.set(f + '#' + get(rest, 'id'), o = { pos: new Row(Float32Array), tri: new Row(Uint32Array), parts: [] }); } else if (tag === 'component' && o) o.parts.push([(get(rest, 'p:path')?.slice(1) || f) + '#' + get(rest, 'objectid'), mat(get(rest, 'transform'))]);
      else if (tag === 'item' && f === names[0]) items.push([(get(rest, 'p:path')?.slice(1) || f) + '#' + get(rest, 'objectid'), mat(get(rest, 'transform'))]); else if (tag === 'model' && !end && f === names[0]) unit = UNITS[get(rest, 'unit')] || 1e-3;
    }
  }
  const out = [], put = (id, m, deep) => { const o = all.get(id); if (!o || deep > 20) return; if (o.tri.n) out.push({ pos: o.pos.all, tri: o.tri.all, m }); for (const [k, t] of o.parts) put(k, t ? m ? times(m, t) : t : m, deep + 1); };
  for (const [id, m] of items.length ? items : [...all.keys()].map(k => [k, null])) put(id, m, 0); const r = gather(out); return r && { ...r, unit };
}

/**
 * Reads a model that somebody has on the computer: GLB, glTF, STL, OBJ, 3MF, 3DS, or a zip with one of them inside.
 * Returns { pos, tri, up: 'y' | 'z', unit: metres per unit or 0 when the file does not say } or null, and `why` says what is wrong.
 */
export function readModel(bytes, name = '') {
  try {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), up = (m, u, unit = 0) => m && { unit, ...m, up: u }; why = ''; if (b.length < 40) return no('This file is empty.');
    if (four(b, 0) === 0x46546c67) return up(glb(b), 'y', 1);
    if (four(b, 0) === 0x04034b50) {
      const files = unzipSync(b, { filter: f => /\.(gltf|glb|bin|obj|stl|3ds|model|3mf|zip)$/i.test(f.name) && !/(^|\/)(__MACOSX|\._)/.test(f.name) }), all = Object.keys(files), big = k => all.filter(f => k.test(f)).sort((p, q) => files[q].length - files[p].length)[0]; if (big(/\.model$/i)) return up(threeMf(files), 'z');
      const g = big(/\.gltf$/i); if (g) { const j = JSON.parse(text(files[g])), dir = g.replace(/[^/]*$/, ''); return up(gltf(j, buffers(j, u => files[dir + decodeURIComponent(u || '')] || files[big(/\.bin$/i)])), 'y', 1); }
      const one = big(/\.(glb|3mf)$/i) || big(/\.(obj|stl|3ds|zip)$/i); return one ? readModel(files[one], one) : no('There is no 3D model in this zip file that this page can read.');
    }
    if (b[0] === 0x4d && b[1] === 0x4d && four(b, 2) <= b.length) return up(tds(b), 'z');
    const start = text(b.subarray(0, 2000)).trimStart(); if (start[0] === '{') { const j = JSON.parse(text(b)); return up(gltf(j, buffers(j, () => no('This glTF file needs its .bin file: put both into one zip.'))), 'y', 1); }
    if (/\.obj$/i.test(name) || /(^|\n)\s*(v|vn|vt|mtllib|usemtl|o|g)\s/.test(start) && !/^solid/.test(start)) return up(obj(b), 'y'); return up(stl(b), 'z') || no(/\.(stl|obj)$/i.test(name) && why ? why : 'This is no 3D file that this page can read. It takes GLB, STL, OBJ, 3MF and 3DS.');
  } catch (e) { return no(why || (/invalid|unexpected|short|bounds|range|missing|JSON/i.test(e.message) ? 'This file is broken or not complete.' : 'This file could not be read.')); }
}

// ---------------------------------------------------------------- finding models and loading them
// Every source here can be asked from a page on any site, without an account and without a key.

const REPO = 'https://3dmr.eu', HEAP = 'https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/', FAB = 'https://api.sketchfab.com/v3/', WIKI = 'https://upload.wikimedia.org/wikipedia/commons/';
const LIMIT = 20000;      // ms; after that the building is made from the data of the map
/** Whether prints of it may be changed and sold. */
const free = l => /^(CC0|CC BY(-SA)? |Public domain)/i.test(l || '');
const LABELS = { 'CC0 Public Domain': 'CC0 1.0', 'CC Attribution': 'CC BY 4.0', 'CC Attribution-ShareAlike': 'CC BY-SA 4.0' };
/** The line that has to stand beside a print and on the page. */
const creditOf = m => [m.title, m.author, m.licence, m.page || m.url].filter(Boolean).join(', ');

/** A signal that ends when the visitor goes on to something else, or after some time. */
function clock(signal, ms) {
  const c = new AbortController(), stop = () => c.abort(), t = setTimeout(stop, ms); if (signal?.aborted) stop(); signal?.addEventListener('abort', stop);
  return { signal: c.signal, late: () => { clearTimeout(t); signal?.removeEventListener('abort', stop); } };
}
/** Asks a server for data, null when it does not answer. */
async function ask(url, { signal, fetch: get = fetch, ms = 9000, ...init } = {}) { const c = clock(signal, ms); try { const r = await get(url, { ...init, signal: c.signal }); return r.ok ? await r.json() : null; } catch { return null; } finally { c.late(); } }

// ---- names and places
const GENERIC = new Set('the and of de la le du des del der die das von zu im am na pri pod nad saint sainte sankt santa santo san sant sveteho svateho svatej svate svaty svata panny marie church cathedral chapel basilica castle palace tower gate bridge house hall town city old new building museum monument monastery abbey kostol kostel dom chram katedrala bazilika kaplnka kaple hrad zamok zamek kastiel palac veza vez brana most dum radnica radnice stara stary nova novy klastor klaster muzeum pomnik kirche kathedrale kapelle burg schloss turm tor brucke rathaus eglise cathedrale chateau tour pont porte chiesa torre castello ponte iglesia catedral castillo puente model scan photogrammetry'.split(' '));
/** The words that tell one building from another. */
const words = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 2 && !GENERIC.has(w));
/** Whether a title speaks about a place: at least half of its telling words, in any language of the map. */
export function speaksOf(title, place) { const t = words(title); return [place.name, ...Object.values(place.names || {})].some(n => { const w = words(n); return w.length > 0 && w.filter(a => t.some(b => a === b || a.length > 4 && b.length > 4 && (a.startsWith(b.slice(0, -1)) || b.startsWith(a.slice(0, -1))))).length >= Math.max(1, w.length / 2); }); }
/** Metres from a point to the outline of a place, 0 inside. */
function away(place, [lon, lat]) {
  const rings = ringsOf(place.ringLL || place.ring), k = 111319.5, c = Math.cos(lat * Math.PI / 180) * k; let best = Math.hypot((place.at[0] - lon) * c, (place.at[1] - lat) * k), inside = false;
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const ax = (r[j][0] - lon) * c, ay = (r[j][1] - lat) * k, bx = (r[i][0] - lon) * c, by = (r[i][1] - lat) * k, t = Math.max(0, Math.min(1, -(ax * (bx - ax) + ay * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1))); best = Math.min(best, Math.hypot(ax + (bx - ax) * t, ay + (by - ay) * t)); if (ay > 0 !== by > 0 && ax + (bx - ax) * -ay / (by - ay) > 0) inside = !inside; }
  return inside ? 0 : best;
}

// ---- the sources
const kept = new Map();      // answers that several buildings of one map need
const once = (key, make) => { if (!kept.has(key)) { if (kept.size > 60) kept.delete(kept.keys().next().value); const p = make(); kept.set(key, p); p.then(v => { if (v === null) kept.delete(key); }); } return kept.get(key); };

/** 3D Model Repository: models that people made for OpenStreetMap, in metres and looking north. An object of the map names its model in the tag 3dmr. */
async function fromRepo(id, o) {
  const i = await once('3dmr:' + id, () => ask(`${REPO}/api/info/${id}`, o)); if (!i?.title) return null;
  const licence = ['CC0 1.0', 'CC BY 4.0'][i.license]; if (!licence) return null; const who = MAKERS[i.author] ? { user: { display_name: MAKERS[i.author] } } : await once('osm:' + i.author, () => ask(`https://api.openstreetmap.org/api/0.6/user/${i.author}.json`, { ...o, ms: 5000 }));
  return { key: '3dmr:' + id, source: '3dmr', title: i.title, author: who?.user?.display_name || 'OpenStreetMap user ' + i.author, licence, url: `${REPO}/api/model/${id}`, page: `${REPO}/model/${id}`, format: 'glb', bytes: 0, north: true, unit: 1, at: [i.lon, i.lat] };
}
/** The models of that repository around a place, asked once for the whole neighbourhood. The question goes as plain text: a page that says it sends JSON has to ask for leave first, and that server refuses. */
async function repoNear(place, o) {
  const lat = Math.round(place.at[1] * 10) / 10, lon = Math.round(place.at[0] * 10) / 10, body = JSON.stringify({ lat, lon, range: 13000, page: 1, format: ['id', 'latitude', 'longitude', 'title'] });
  const l = await once(`near:${lat},${lon}`, () => ask(REPO + '/api/search/full', { ...o, method: 'POST', body })); if (!Array.isArray(l)) return [];
  return l.map(([id, la, lo, title]) => ({ id: String(id), title: String(title), d: away(place, [lo, la]) })).filter(m => m.d < 40).sort((a, b) => a.d - b.d);
}
/** Models that lie in Objaverse, a free copy of what was on Sketchfab under an open licence until 2022. key: 'objaverse:000-084/d9e6…' */
async function fromHeap(id, o) {
  if (!/^\d{3}-\d{3}\/[0-9a-f]{32}$/.test(id)) return null; const uid = id.slice(8), i = await once('fab:' + uid, () => ask(FAB + 'models/' + uid, o)), licence = LABELS[i?.license?.label]; if (!licence) return null;
  return { key: 'objaverse:' + id, source: 'Objaverse', title: i.name, author: i.user?.displayName || i.user?.username || '', licence, page: 'https://sketchfab.com/3d-models/' + uid, picture: pictureOf(i), ...heap(id) };
}
const heap = id => ({ url: HEAP + id + '.glb', format: 'glb', bytes: 0 });
const pictureOf = i => (i.thumbnails?.images || []).filter(p => p.width >= 128).sort((a, b) => a.width - b.width)[0]?.url || '';
/** Files of Wikimedia Commons that Wikidata names as the 3D model of a building (P4896). */
async function fromWiki(name, o) {
  const j = await once('wiki:' + name, () => ask('https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ action: 'query', titles: 'File:' + name, prop: 'imageinfo', iiprop: 'url|size|extmetadata', iiextmetadatafilter: 'LicenseShortName|Artist', format: 'json', origin: '*' }), o)), i = Object.values(j?.query?.pages || {})[0]?.imageinfo?.[0], m = i?.extmetadata, licence = m?.LicenseShortName?.value;
  return i && free(licence) ? wiki(name, i.url.slice(WIKI.length).split('/')[1], licence, (m.Artist?.value || '').replace(/<[^>]*>/g, '').trim(), i.size) : null;
}
const wiki = (name, dir, licence, author, bytes) => { const f = encodeURIComponent(name.replaceAll(' ', '_')); return { key: 'commons:' + name, source: 'Wikimedia Commons', title: name.replace(/\.stl$/i, ''), author, licence, url: `${WIKI}${dir[0]}/${dir}/${f}`, page: 'https://commons.wikimedia.org/wiki/File:' + f, picture: `${WIKI}thumb/${dir[0]}/${dir}/${f}/120px-${f}.png`, format: 'stl', bytes }; };

/** An entry of the list of landmarks as a found model. */
const listed = e => { const [source, id] = [e.key.slice(0, e.key.indexOf(':')), e.key.slice(e.key.indexOf(':') + 1)], uid = id.slice(8); return { ...(source === '3dmr' ? { source: '3dmr', url: `${REPO}/api/model/${id}`, page: `${REPO}/model/${id}`, format: 'glb', north: true, unit: 1 } : { source: 'Objaverse', page: 'https://sketchfab.com/3d-models/' + uid, ...heap(id) }), ...e }; };
const wikiOf = q => { const w = COMMONS[q]; return w && { ...wiki(...w), trust: 0.9 }; };
/** Whether the outline of a place lies in an area, both in degrees. */
const within = (place, area) => { const l = ringsOf(place.ringLL || place.ring).flat(), on = ([x, y]) => { let c = false; for (let i = 0, j = area.length - 1; i < area.length; j = i++) { const p = area[i], q = area[j]; if (p[1] > y !== q[1] > y && x < (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]) + p[0]) c = !c; } return c; }; return l.length > 2 && l.filter(on).length > l.length * 0.8; };
/** One building out of the scan of a castle: the same file, cut to another outline. */
const partOf = e => ({ ...listed(e), key: e.key + '#part', area: undefined, trust: 0.9 });
/** What the list of landmarks has for a place: by its Wikidata id, or by position and name. */
const chosen = place => LANDMARKS.flatMap(e => (place.wikidata ? e.wikidata === place.wikidata : e.at && away(place, e.at) < 30 && speaksOf(e.name, place)) ? [listed(e)] : e.area && within(place, e.area) ? [partOf(e)] : []).map(e => ({ trust: 0.95, ...e, near: place.at }));

/** Everything a key stands for: { key, source, title, author, licence, url, page, … } or null. */
async function about(key, o) {
  const [file, part] = String(key).split('#'), e = LANDMARKS.find(e => e.key === file); if (e) return part ? partOf(e) : listed(e); const i = String(key).indexOf(':'), id = key.slice(i + 1), w = Object.values(COMMONS).find(w => 'commons:' + w[0] === key); if (w) return wiki(...w);
  return { '3dmr': fromRepo, objaverse: fromHeap, commons: fromWiki }[key.slice(0, i)]?.(id, o) ?? null;
}

/** Finished models of a place that are surely of this building, the best first. all: also those that only might be. */
async function candidates(place, o, all) {
  const out = [], add = m => { if (m && !out.some(q => q.key === m.key)) out.push(m); }, mine = chosen(place), done = () => !all && out.some(m => m.trust >= 0.8);
  for (const m of mine) if (m.first) add(m); if (done()) return out;
  if (place.model) { const m = await fromRepo(place.model, o); if (m && away(place, m.at) < 1500) add({ ...m, trust: 1 }); if (done()) return out; }
  for (const m of mine) add(m); add(wikiOf(place.wikidata)); if (done()) return out;
  for (const n of (await repoNear(place, o)).slice(0, 4)) { const same = speaksOf(n.title, place); if (!same && !all) continue; const m = await fromRepo(n.id, o); if (m) add({ ...m, trust: same ? 0.9 : 0.5 }); if (done()) return out; }
  return out;
}

/**
 * The best model of a building, or null. place: an entry of osm.js: { name, names, wikidata, model: its number in the 3D Model Repository, at: [lon, lat], ringLL }.
 * Gives { key: a short text that a link can carry, source, title, author, licence, url, page, bytes, format, trust: 0.8 and more = surely this building }.
 */
export async function findModel(place, o = {}) {
  why = ''; const c = clock(o.signal, LIMIT); try { return (await candidates(place, { ...o, signal: c.signal }, false)).find(m => m.trust >= 0.8) || no('Nobody has made a free model of this building yet.'); } catch { return no('The sources of 3D models do not answer.'); } finally { c.late(); }
}

/** For the page: { found: models that can be used at once, more: { title, page, licence, author, picture } that have to be downloaded by hand }. */
export async function lookAround(place, o = {}) {
  const c = clock(o.signal, LIMIT), q = { ...o, signal: c.signal }, found = [], more = SCANS.filter(s => s.wikidata === place.wikidata).map(s => ({ ...s, page: 'https://sketchfab.com/3d-models/' + s.uid })); try {
    const [a, b] = await Promise.all([candidates(place, q, true).catch(() => []), onFab(place, q).catch(() => [])]); found.push(...a.sort((x, y) => (y.first ? 2 : 0) + y.trust - (x.first ? 2 : 0) - x.trust)); for (const m of b) if (!found.some(f => f.page === m.page) && !more.some(f => f.page === m.page)) (m.key ? found : more).push(m);
  } finally { c.late(); } return { found, more };
}
/** Free models on Sketchfab whose title names the place. The older ones lie in Objaverse too, where nobody needs an account. */
async function onFab(place, o) {
  const name = place.names?.en || place.name, out = []; if (!words(name).length) return out;
  for (const q of new Set([name, place.name])) { const j = await ask(`${FAB}search?${new URLSearchParams({ type: 'models', downloadable: 'true', count: '24', q })}`, o); for (const r of j?.results || []) { const licence = LABELS[r.license?.label]; if (licence && !out.some(m => m.uid === r.uid) && !COPIES.test(r.user?.displayName || '') && speaksOf(r.name, place)) out.push({ uid: r.uid, title: r.name, author: r.user?.displayName || '', licence, page: 'https://sketchfab.com/3d-models/' + r.uid, picture: pictureOf(r), old: (r.publishedAt || '') < '2023', likes: r.likeCount || 0 }); } }
  out.sort((a, b) => b.likes - a.likes); const old = out.filter(m => m.old).slice(0, 6); if (old.length) {
    const body = new URLSearchParams(); for (const m of old) for (let i = 0; i < 160; i++) body.append('paths', `glbs/000-${String(i).padStart(3, '0')}/${m.uid}.glb`);
    for (const f of await ask('https://huggingface.co/api/datasets/allenai/objaverse/paths-info/main', { ...o, method: 'POST', body }) || []) { const id = f.path.slice(5, -4), m = old.find(m => id.endsWith(m.uid)); if (m && f.size < 7e7) Object.assign(m, { key: 'objaverse:' + id, source: 'Objaverse', ...heap(id), bytes: f.size, trust: 0.5 }); }
  }
  return out.slice(0, 12).map(({ uid, old, likes, ...m }) => m);
}

// ---- loading
/** Reads an answer while it comes in. It may take long only as long as the end is in sight. */
async function drink(r, o, all = +r.headers.get('content-length') || 0) {
  const t0 = Date.now(), parts = []; let n = 0; const late = () => { const t = Date.now() - t0; return t > LIMIT && (!all || t * (all - n) / n > LIMIT); };
  if (!r.body?.getReader) return new Uint8Array(await r.arrayBuffer()); const read = r.body.getReader(); for (;;) { const { done, value } = await read.read(); if (done) break; parts.push(value); n += value.length; o.got?.(value.length); if (n > MOSTBYTES || late()) { await read.cancel(); return no(n > MOSTBYTES ? 'This model is too big.' : 'The model takes too long to arrive.'); } }
  const b = new Uint8Array(n); let k = 0; for (const p of parts) { b.set(p, k); k += p.length; } return b;
}
const MOSTBYTES = 15e7;
/** Bytes a … b of a file, or the whole file when the server does not cut: { bytes, whole, url }. Not through the store of the browser: Chrome cannot keep several parts of one file at a time. */
async function piece(url, a, b, { fetch: get, ...o }) { const r = await get(url, { signal: o.signal, cache: 'no-store', headers: { Range: `bytes=${a}-${b}` } }); if (!r.ok) return null; const bytes = await drink(r, o); return bytes && { bytes, whole: r.status !== 206, url: r.url || url, all: +/\/(\d+)$/.exec(r.headers.get('content-range') || '')?.[1] || 0 }; }
/** Only the shapes of a GLB file, without its pictures, which are most of it: first its list of contents, then the parts that are needed. */
async function shapes(url, o) {
  const first = await piece(url, 0, 262143, o); if (!first) return null; if (first.whole) return readModel(first.bytes, 'a.glb'); url = first.url; let b = first.bytes, h = glbHead(b); if (!h) return no('This is no GLB file.');
  if (!h.json) { const rest = await piece(url, b.length, h.bin - 1, o); if (!rest || rest.whole) return null; const c = new Uint8Array(b.length + rest.bytes.length); c.set(b); c.set(rest.bytes, b.length); b = c; h = glbHead(b); }
  const g = h.json, need = [], add = i => { if (i === undefined) return; const a = g.accessors[i], one = (v, off, size) => { const w = g.bufferViews[v]; if (w.buffer) throw new Error('other files'); need.push([v, off, Math.min(size, w.byteLength - off)]); }, size = ARRAYS[a.componentType].BYTES_PER_ELEMENT * MANY[a.type]; if (a.bufferView !== undefined) one(a.bufferView, a.byteOffset || 0, (a.count - 1) * (g.bufferViews[a.bufferView].byteStride || size) + size); if (a.sparse) for (const s of [a.sparse.indices, a.sparse.values]) one(s.bufferView, 0, Infinity); };
  if (packed(g) !== false) return null; for (const { p } of drawn(g)) { add(p.attributes.POSITION); add(p.indices); } if (!need.length) return no('There are no surfaces in this file.');
  const from = ([v, off]) => h.bin + (g.bufferViews[v].byteOffset || 0) + off; need.sort((x, y) => from(x) - from(y)); let runs; for (let gap = 60000; ; gap *= 3) { runs = []; for (const q of need) { const a = from(q), e = a + q[2], l = runs.at(-1); if (l && a - l.e < gap) { l.e = Math.max(l.e, e); l.of.push(q); } else runs.push({ a, e, of: [q] }); } if (runs.length < 13) break; }
  const views = new Map(), all = runs.reduce((s, r) => s + r.e - r.a, 0); let n = 0; const q = { ...o, got: k => o.onProgress?.(Math.min(1, (n += k) / all)) }, todo = runs.slice(); let bad = false; o.onProgress?.(0);
  const work = async () => { while (todo.length && !bad) { const r = todo.shift(), p = r.e <= b.length ? { bytes: b.subarray(r.a, r.e) } : await piece(url, r.a, r.e - 1, q); if (!p || p.whole || p.bytes.length < r.e - r.a) { bad = true; return; } for (const [v, off, size] of r.of) { if (!views.has(v)) views.set(v, new Uint8Array(g.bufferViews[v].byteLength)); const a = from([v, off]) - r.a; views.get(v).set(p.bytes.subarray(a, a + size), off); } } };
  await Promise.all([work(), work(), work()]); const m = bad ? null : gltf(g, v => views.get(v)); return m && { ...m, up: 'y', unit: 1 };
}

const loaded = new Map();      // the last few files, for the next change of the map
/** Loads a model. what: a key or what findModel() gave. Gives { pos, tri, up, unit, credit, found } for fitModel(), or null; then `why` says why. */
export async function loadModel(what, { signal, fetch: get = globalThis.fetch, onProgress } = {}) {
  why = ''; const c = clock(signal, LIMIT * 2.5), o = { signal: c.signal, fetch: get, onProgress }; try {
    const found = what?.url ? what : what ? await about(what.key || what, o) : null; if (!found?.url) return no('There is no such model.'); const { url } = found; let p = loaded.get(url); loaded.delete(url);
    p ||= (async () => {
      let m = null; if (found.source === 'Objaverse') { try { m = await shapes(url, o); } catch { /* then all of it */ } }
      if (!m && !c.signal.aborted) { const r = await get(url, { signal: c.signal }); if (!r.ok) return no('The server of this model does not answer.'); const all = +r.headers.get('content-length') || found.bytes || 0; let n = 0; const b = await drink(r, { got: k => all && onProgress?.(Math.min(1, (n += k) / all)) }, all); m = b && await readModel(b, 'a.' + found.format); }
      return m;
    })().catch(() => no('The model did not arrive.')); loaded.set(url, p); if (loaded.size > 6) loaded.delete(loaded.keys().next().value);
    const m = await p; if (!m) { if (loaded.get(url) === p) loaded.delete(url); return null; } return { ...m, unit: found.unit || m.unit, north: !!found.north, fix: found.fix, area: found.area, credit: creditOf(found), found };
  } catch { return no('The model did not arrive.'); } finally { c.late(); }
}

// ---------------------------------------------------------------- setting a model on its outline
// The model is looked at from above. Its footprint is turned, sized and moved until it covers the outline of the map as well as it can.

const ringsOf = c => c?.length ? typeof c[0][0] === 'number' ? [c] : c : [];
/** Which side of a file is up: where x, y and z come from and their signs. */
const UP = { z: [0, 1, 2, 1, 1, 1], y: [0, 2, 1, 1, -1, 1], x: [1, 2, 0, 1, 1, 1], '-z': [0, 1, 2, 1, -1, -1], '-y': [0, 2, 1, 1, 1, -1], '-x': [2, 1, 0, 1, 1, -1] };
const stand = (p, up) => { const [a, b, c, sa, sb, sc] = UP[up] || UP.z, q = new Float32Array(p.length); for (let i = 0; i < p.length; i += 3) { q[i] = p[i + a] * sa; q[i + 1] = p[i + b] * sb; q[i + 2] = p[i + c] * sc; } return q; };

/** The view from above: the highest point over every cell of a grid with about `cells` cells along the longer side; -Infinity where nothing is. And where most of the surface lies: 0 = at the bottom, 1 = at the top. */
function above(P, T, cells) {
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity; for (const i of T) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  const step = Math.max(x1 - x0, y1 - y0) / cells || 1, W = Math.ceil((x1 - x0) / step) + 1, H = Math.ceil((y1 - y0) / step) + 1, z = new Float32Array(W * H).fill(-Infinity); let sum = 0, all = 0;
  const put = (x, y, v) => { const o = Math.min(H - 1, y | 0) * W + Math.min(W - 1, x | 0); if (v > z[o]) z[o] = v; };
  for (let i = 0; i < T.length; i += 3) {
    const a = T[i] * 3, b = T[i + 1] * 3, c = T[i + 2] * 3, ax = (P[a] - x0) / step, ay = (P[a + 1] - y0) / step, az = P[a + 2], bx = (P[b] - x0) / step, by = (P[b + 1] - y0) / step, bz = P[b + 2], cx = (P[c] - x0) / step, cy = (P[c + 1] - y0) / step, cz = P[c + 2], d = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    const q = Math.hypot((by - ay) * (cz - az) - (bz - az) * (cy - ay), (bz - az) * (cx - ax) - (bx - ax) * (cz - az), d * step); sum += q * (az + bz + cz) / 3; all += q; put(ax, ay, az); put(bx, by, bz); put(cx, cy, cz); if (!d) continue;
    for (let y = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)), e = Math.min(H - 1, Math.floor(Math.max(ay, by, cy) - 0.5)); y <= e; y++) for (let x = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)), f = Math.min(W - 1, Math.floor(Math.max(ax, bx, cx) - 0.5)); x <= f; x++) { const px = x + 0.5 - ax, py = y + 0.5 - ay, u = (px * (cy - ay) - py * (cx - ax)) / d, w = (py * (bx - ax) - px * (by - ay)) / d; if (u < 0 || w < 0 || u + w > 1) continue; const v = az + u * (bz - az) + w * (cz - az); if (v > z[y * W + x]) z[y * W + x] = v; }
  }
  return { W, H, x0, y0, step, z, z0, z1, mid: all ? (sum / all - z0) / (z1 - z0 || 1) : 0 };
}

/** At which share of its height the ground of a scan lies: where most of what is seen from above is equally high. 0 when that is the bottom. */
function level(A) { const n = new Uint32Array(50), k = 50 / (A.z1 - A.z0 || 1); let all = 0; for (const v of A.z) if (v > -Infinity) { n[Math.min(49, (v - A.z0) * k | 0)]++; all++; } let b = 0; for (let i = 1; i < 40; i++) if (n[i] > n[b]) b = i; return b > 2 && n[b] + n[b + 1] + n[b - 1] > all * 0.2 ? (b + 1) / 50 : 0; }

/** What stands higher than z: { on, area, x, y } with the middle of its mass, in the units of the model. */
function footprint(A, z) { const { W, H, step } = A, on = new Uint8Array(W * H); let n = 0, x = 0, y = 0; for (let j = 0, i = 0; j < H; j++) for (let k = 0; k < W; k++, i++) if (A.z[i] > z) { on[i] = 1; n++; x += k; y += j; } return { on, area: n * step * step, x: A.x0 + (x / n + 0.5) * step, y: A.y0 + (y / n + 0.5) * step }; }

/** The outline as a picture of n x n cells around its middle. */
function target(rings, n) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const r of rings) for (const [x, y] of r) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const ax = (x0 + x1) / 2, ay = (y0 + y1) / 2, step = Math.max(x1 - x0, y1 - y0) * 1.16 / n, on = new Uint8Array(n * n), ox = ax - step * n / 2, oy = ay - step * n / 2; fill(on, n, n, rings.map(r => r.map(p => [(p[0] - ox) / step, (p[1] - oy) / step]))); let m = 0, x = 0, y = 0; for (let i = 0; i < on.length; i++) if (on[i]) { m++; x += i % n; y += i / n | 0; }
  return { n, on, ox, oy, step, ax, ay, w: x1 - x0, h: y1 - y0, area: m * step * step, x: ox + (x / m + 0.5) * step, y: oy + (y / m + 0.5) * step };
}

/** How well a footprint lies on the outline, 0…1: what both cover as a share of what either covers. p = [x, y, size, turn]: where the middle of the footprint goes. */
function overlap(O, A, F, p, flip = 1) {
  const c = Math.cos(p[3]) / p[2], s = Math.sin(p[3]) / p[2], { n, on, step } = O, { W, H } = A, k = 1 / A.step, du = c * step * k * flip, dv = -s * step * k; let both = 0;
  for (let j = 0, i = 0; j < n; j++) {
    const y = O.oy + (j + 0.5) * step - p[1], x = O.ox + 0.5 * step - p[0]; let u = (flip * (x * c + y * s) + F.x - A.x0) * k, v = (-x * s + y * c + F.y - A.y0) * k;
    for (let q = 0; q < n; q++, i++, u += du, v += dv) if (on[i] && u >= 0 && v >= 0 && u < W && v < H && F.on[(v | 0) * W + (u | 0)]) both++;
  }
  both *= step * step; return both / (O.area + F.area * p[2] * p[2] - both);
}

/** Which share of the outline lies under the model. */
const covered = (O, A, F, p) => { let n = 0, m = 0; const c = Math.cos(p[3]) / p[2], s = Math.sin(p[3]) / p[2]; for (let i = 0; i < O.on.length; i++) if (O.on[i]) { const x = O.ox + (i % O.n + 0.5) * O.step - p[0], y = O.oy + ((i / O.n | 0) + 0.5) * O.step - p[1], u = (x * c + y * s + F.x - A.x0) / A.step, v = (-x * s + y * c + F.y - A.y0) / A.step; m++; if (u >= 0 && v >= 0 && u < A.W && v < A.H && F.on[(v | 0) * A.W + (u | 0)]) n++; } return n / m; };

/** Moves, turns and sizes a little as long as it gets better. free: which of the four may change. */
function settle(O, A, F, p, flip, free = [1, 1, 1, 1], span = 1) {
  p = p.slice(); let best = overlap(O, A, F, p, flip); const size = Math.max(O.w, O.h), d = [size * 0.04 * span, size * 0.04 * span, 0.05 * span, 0.06 * span];
  for (let round = 0; round < 40 && d[0] > size * 0.0015; round++) { let any = false; for (let k = 0; k < 4; k++) if (free[k]) for (const s of [1, -1]) { const q = p.slice(); q[k] = k === 2 ? q[k] * (1 + s * d[k]) : q[k] + s * d[k]; const v = overlap(O, A, F, q, flip); if (v > best + 1e-6) { best = v; p = q; any = true; break; } } if (!any) for (let k = 0; k < 4; k++) d[k] /= 2; }
  return { p, score: best };
}

/** The good ways in which a model can lie on the outline, best first. O and o: the outline fine and coarse. */
function ways(O, o, A, { turn, size, known }, flip = 1) {
  const list = [], high = A.z1 - A.z0, flat = level(A); for (const share of [0, 0.015, 0.04, 0.08, 0.15, 0.25, ...(flat ? [flat + 0.02, flat + 0.07, flat + 0.15] : [])]) {
    const F = footprint(A, A.z0 + high * share - high * 1e-4); if (!(F.area > 0)) continue; const s0 = Math.sqrt(o.area / F.area);
    for (const s of known ? [known, s0] : size ? [size] : [s0]) for (let a = 0; a < 72; a++) { const t = turn === undefined ? a * Math.PI / 36 : turn + (a - 2) * Math.PI / 90; if (turn !== undefined && a > 4) break; const p = [o.x, o.y, s, t]; list.push({ share, F, p, flip, score: overlap(o, A, F, p, flip) }); }
  }
  // the best of every direction and of every height is worked out
  list.sort((a, b) => b.score - a.score); const out = []; for (const q of list) if (out.length < 7 && !out.some(r => r.share === q.share && Math.cos(r.p[3] - q.p[3]) > 0.9 && Math.abs(r.p[2] / q.p[2] - 1) < 0.05)) out.push(q);
  return out.map(q => ({ ...q, ...settle(O, A, q.F, settle(o, A, q.F, q.p, flip).p, flip, [1, 1, 1, 1], 0.4) })).sort((a, b) => b.score - a.score);
}

const DEG = 180 / Math.PI, part = (list, q) => { list.sort((a, b) => a - b); return list[Math.min(list.length - 1, Math.floor(list.length * q))]; };
/**
 * Sets a model on the outline of its building. ring: the outline in metres (or a list of outlines: walls, courtyards), x east, y north. h: height of the building in metres or 0.
 * dir: the turn in degrees (counter-clockwise) if it is known, kind: of the building ('church' …), parts: [{ ring, h }] if the map knows how high the parts of the building are.
 * at: [lon, lat] of the zero point of these metres, for models of the list of landmarks whose place on Earth is known.
 * Gives { pos, tri } in metres, z up, x east, y north, in the numbers of the ring and with the ground at 0, and score 0…1: how well the footprint covers the outline. clip and low are for printable().
 * soil: [[x, y, z] …], points of the ground around it, if the model knows it: so a castle can be set on its hill.
 * null when it does not fit; then `why` says why.
 */
export function fitModel(model, ring, { h = 0, dir, kind = '', parts, at = model?.found?.near } = {}) {
  why = ''; try {
    const fix = model?.fix || {}, earth = fix.zero && at && new Placement(at, 1), rings = earth && model.area ? [model.area.map(p => earth.toMm(...p))] : ringsOf(ring); if (!model?.tri?.length || !(rings[0]?.length > 2)) return no('There is nothing to set.'); const O = target(rings, 160), o = target(rings, 56); if (!(O.area > 0)) return no('This building has no outline.');
    // a piece of a city model lies in its place already
    const placed = model.placed ?? model.up === undefined; let { pos, tri } = model; if (model.up === undefined) { const w = weld(pos, tri); if (!w) return null; ({ pos, tri } = w); }
    let P, A, best; if (placed) { P = pos; A = above(P, tri, 256); for (const s of [0, 0.03, 0.08, 0.15]) { const F = footprint(A, A.z0 + (A.z1 - A.z0) * s); if (!(F.area > 0)) continue; const p = [F.x + O.ax, F.y + O.ay, 1, 0], score = overlap(O, A, F, p); if (!best || score > best.score) best = { F, p, score }; } if (best) best.score = 0.6 + best.score * 0.4; else return no('This model is empty.'); }
    else if (earth) {
      // somebody has set it on the map of its place already
      P = stand(pos, fix.up || model.up || 'z'); A = above(P, tri, 320); const F = footprint(A, A.z0 - 1), t = fix.turn / DEG, k = fix.size, [zx, zy] = earth.toMm(...fix.zero), p = [zx + (F.x * Math.cos(t) - F.y * Math.sin(t)) * k, zy + (F.x * Math.sin(t) + F.y * Math.cos(t)) * k, k, t]; best = { F, p, up: fix.up || model.up || 'z', score: covered(O, A, F, p) }; if (best.score < 0.6) return no('The outline of this building is not where the model should stand.');
    } else {
      const first = fix.up || model.up || 'z', known = model.north && model.unit || 0, turn = fix.turn ?? dir ?? undefined, look = {}, all = [];
      for (const up of [first, ...Object.keys(UP).filter(u => u !== first)]) {
        if (up !== first && (fix.up || known || all[0]?.good > 0.86)) break; const Q = stand(pos, up), B = above(Q, tri, 256); look[up] = { Q, B }; if (!(B.z1 > B.z0)) continue;
        for (const q of ways(O, o, B, { turn: turn === undefined ? undefined : turn / DEG, size: fix.size, known })) { const r = h > 0 ? Math.abs(Math.log((B.z1 - B.z0) * q.p[2] / h)) : 0; all.push({ ...q, up, good: q.score - Math.min(0.25, Math.max(0, r - 0.35) * 0.4) - (up === first ? 0 : 0.08) - (B.mid > 0.56 ? 0.1 : 0) }); }
        // a model of true size that looks north stays as it is when that is nearly as good
        if (known && up === first) for (const share of [0, 0.04, 0.15]) { const F = footprint(B, B.z0 + (B.z1 - B.z0) * share); if (F.area > 0) { const s = settle(O, B, F, settle(o, B, F, [o.x, o.y, known, 0], 1, [1, 1, 0, 0]).p, 1, [1, 1, 0, 0], 0.4); all.push({ share, F, ...s, up, good: s.score + 0.1, asIs: true }); } }
        all.sort((a, b) => b.good - a.good);
      }
      best = all[0]; if (!best) return no('This model is empty.'); ({ Q: P, B: A } = look[best.up]);
      if (!best.asIs && turn === undefined) {
        // a mirrored model fits its outline only when it is seen from below
        if (best.score < 0.94) { const m = ways(O, o, A, { size: fix.size, known }, -1)[0]; if (m && m.score > best.score + 0.06) return no('This model is mirrored.'); }
        // many buildings look the same from above when they are turned half around; then heights decide, and churches have their towers in the west
        const same = all.filter(q => q.up === best.up && q.good > best.good - 0.025); if (same.length > 1) {
          const T = footprint(A, A.z0 + (A.z1 - A.z0) * 0.6), lean = q => parts?.length ? likeness(O, A, q, parts) : /church|cathedral|chapel|basilica|monastery/.test(kind) && T.area > 0 && T.area < q.F.area * 0.6 ? -((T.x - q.F.x) * Math.cos(q.p[3]) - (T.y - q.F.y) * Math.sin(q.p[3])) * q.p[2] / O.w : 0;
          best = same.map(q => ({ q, v: lean(q) + q.good * 0.5 })).sort((a, b) => b.v - a.v)[0].q;
        }
      }
    }
    const { F, p, score } = best, [tx, ty, size, turn] = p, c = Math.cos(turn), s = Math.sin(turn); if (!(score > 0.55)) return no('The shape of this model does not match the outline of the building.');
    // the ground: what lies around the outline, or else the lowest point
    const n = 128, reach = Math.max(O.w, O.h) / 2 + 6, cell = reach * 2 / n, on = new Uint8Array(n * n), up = new Float32Array(n * n), band = []; fill(on, n, n, rings.map(r => r.map(q => [(q[0] - O.ax + reach) / cell, (q[1] - O.ay + reach) / cell]))); const far = distance2(n, n, i => on[i] === 1);
    for (let j = 0, i = 0; j < n; j++) for (let k = 0; k < n; k++, i++) {
      const x = (k + 0.5) * cell - reach + O.ax - tx, y = (j + 0.5) * cell - reach + O.ay - ty, u = ((x * c + y * s) / size + F.x - A.x0) / A.step, v = ((-x * s + y * c) / size + F.y - A.y0) / A.step, d = Math.sqrt(far[i]) * cell;
      up[i] = u >= 0 && v >= 0 && u < A.W && v < A.H ? A.z[(v | 0) * A.W + (u | 0)] * size : -Infinity; if (!on[i] && d > 0.9 && d < 0.9 + Math.max(2, cell * 1.5)) band.push(i);
    }
    const seen = band.filter(i => up[i] > -Infinity), w = Math.ceil(3 / cell), floors = seen.map(i => { let v = Infinity; for (let a = -w; a <= w; a++) for (let b = -w; b <= w; b++) { const q = i + a * n + b; if (q >= 0 && q < up.length && !on[q] && up[q] > -Infinity && up[q] < v) v = up[q]; } return v; }), around = seen.length > band.length * (placed ? 0.2 : 0.5), every = Math.ceil(seen.length / 60);
    const ground = seen.map((i, k) => [(i % n + 0.5) * cell - reach + O.ax, ((i / n | 0) + 0.5) * cell - reach + O.ay, floors[k]]).filter((_, k) => k % every === 0), z = fix.z !== undefined ? fix.z * size : placed ? 0 : around ? part(floors, 0.04) : model.north && A.z0 <= 0 && -A.z0 < (A.z1 - A.z0) * 0.2 ? 0 : A.z0 * size, low = around && (placed || earth) ? Math.max(-40, Math.min(0, (earth ? part([...floors, ...up.filter((v, i) => on[i] && v > -Infinity)], 0.004) - 0.3 : part(floors, 0.05)) - z)) : 0;
    const out = new Float32Array(P.length); for (let i = 0; i < P.length; i += 3) { const x = (P[i] - F.x) * size, y = (P[i + 1] - F.y) * size; out[i] = x * c - y * s + tx; out[i + 1] = x * s + y * c + ty; out[i + 2] = P[i + 2] * size - z; }
    return { pos: out, tri, score, h: A.z1 * size - z, low, soil: around ? ground.map(p => [p[0], p[1], p[2] - z]) : null, bare: !model.area && !/castle|ruins|fort/.test(kind), clip: around ? rings.filter(r => ringArea(r) * ringArea(rings[0]) > 0) : null, turn: turn * DEG, size, up: 'z', unit: 1, side: best.up || 'z', placed: true, credit: model.credit };
  } catch (e) { return no(`This model cannot be set on its outline (${e.message}).`); }
}

/** How well the heights of a model go with those that the map knows of the parts of the building, -1…1. */
function likeness(O, A, { F, p }, parts) {
  const { n, step } = O, E = new Float32Array(n * n), m = new Uint8Array(n * n); for (const { ring, h } of [...parts].sort((a, b) => a.h - b.h)) { m.fill(0); fill(m, n, n, ringsOf(ring).map(r => r.map(q => [(q[0] - O.ox) / step, (q[1] - O.oy) / step]))); for (let i = 0; i < m.length; i++) if (m[i]) E[i] = h; }
  const c = Math.cos(p[3]) / p[2], s = Math.sin(p[3]) / p[2], a = [], b = []; for (let i = 0; i < E.length; i++) if (E[i]) { const x = O.ox + (i % n + 0.5) * step - p[0], y = O.oy + ((i / n | 0) + 0.5) * step - p[1], u = (x * c + y * s + F.x - A.x0) / A.step, v = (-x * s + y * c + F.y - A.y0) / A.step, z = u >= 0 && v >= 0 && u < A.W && v < A.H ? A.z[(v | 0) * A.W + (u | 0)] : -Infinity; a.push(E[i]); b.push(z > -Infinity ? z - A.z0 : 0); }
  const mean = l => l.reduce((x, y) => x + y, 0) / l.length, ma = mean(a), mb = mean(b); let ab = 0, aa = 1e-9, bb = 1e-9; for (let i = 0; i < a.length; i++) { ab += (a[i] - ma) * (b[i] - mb); aa += (a[i] - ma) ** 2; bb += (b[i] - mb) ** 2; } return ab / Math.sqrt(aa * bb);
}

// ---------------------------------------------------------------- fewer triangles

/**
 * Joins points of a closed mesh while the surface moves by less than `tol` (mm) or until only `most` triangles are left. Every point remembers the planes
 * around it, so edges stay sharp; the mesh stays closed, because an edge only goes when its ends have exactly two neighbours in common.
 */
function fewer(pos, tri, tol, most = 0) {
  let n = pos.length / 3, nt = tri.length / 3; const P = Float64Array.from(pos), T = tri.slice(), Q = new Float64Array(n * 11), err = new Float32Array(nt), dirty = new Uint8Array(nt), gone = new Uint8Array(nt), from = new Uint32Array(n), many = new Uint32Array(n), stamp = new Int32Array(n), V = new Float64Array(3); let ref = null, refs = 0, mark = 0, left = nt;
  const plane = (t, add) => { const a = T[t * 3] * 3, b = T[t * 3 + 1] * 3, c = T[t * 3 + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.sqrt(x * x + y * y + z * z); if (!l) return; x /= l; y /= l; z /= l; const d = -(x * P[a] + y * P[a + 1] + z * P[a + 2]); for (let k = 0; k < 3; k++) { const q = T[t * 3 + k] * 11; Q[q] += l * x * x; Q[q + 1] += l * x * y; Q[q + 2] += l * x * z; Q[q + 3] += l * x * d; Q[q + 4] += l * y * y; Q[q + 5] += l * y * z; Q[q + 6] += l * y * d; Q[q + 7] += l * z * z; Q[q + 8] += l * z * d; Q[q + 9] += l * d * d; Q[q + 10] += l; } };
  for (let t = 0; t < nt; t++) plane(t);
  /** The mean squared distance from the planes of both ends when they meet in the best place, which is left in V. */
  const cost = (u, v) => {
    const a = u * 11, b = v * 11, q0 = Q[a] + Q[b], q1 = Q[a + 1] + Q[b + 1], q2 = Q[a + 2] + Q[b + 2], q3 = Q[a + 3] + Q[b + 3], q4 = Q[a + 4] + Q[b + 4], q5 = Q[a + 5] + Q[b + 5], q6 = Q[a + 6] + Q[b + 6], q7 = Q[a + 7] + Q[b + 7], q8 = Q[a + 8] + Q[b + 8], q9 = Q[a + 9] + Q[b + 9], w = Q[a + 10] + Q[b + 10] || 1;
    // a weak pull to the middle of the edge keeps points on flat walls evenly spread
    const mx = (P[u * 3] + P[v * 3]) / 2, my = (P[u * 3 + 1] + P[v * 3 + 1]) / 2, mz = (P[u * 3 + 2] + P[v * 3 + 2]) / 2, e = w * 0.003, A = q0 + e, D = q4 + e, F = q7 + e, r = e * mx - q3, s = e * my - q6, t = e * mz - q8, c0 = D * F - q5 * q5, c1 = q2 * q5 - q1 * F, c2 = q1 * q5 - q2 * D, det = A * c0 + q1 * c1 + q2 * c2;
    const x = (c0 * r + c1 * s + c2 * t) / det, y = (c1 * r + (A * F - q2 * q2) * s + (q1 * q2 - A * q5) * t) / det, z = (c2 * r + (q1 * q2 - A * q5) * s + (A * D - q1 * q1) * t) / det; V[0] = x; V[1] = y; V[2] = z;
    return Math.abs(q0 * x * x + 2 * q1 * x * y + 2 * q2 * x * z + 2 * q3 * x + q4 * y * y + 2 * q5 * y * z + 2 * q6 * y + q7 * z * z + 2 * q8 * z + q9) / w;
  };
  const least = t => { const a = T[t * 3], b = T[t * 3 + 1], c = T[t * 3 + 2]; return Math.min(cost(a, b), cost(b, c), cost(c, a)); };
  for (let t = 0; t < nt; t++) err[t] = least(t);
  const refer = () => { many.fill(0); for (let t = 0; t < nt; t++) if (!gone[t]) for (let k = 0; k < 3; k++) many[T[t * 3 + k]]++; let s = 0; for (let i = 0; i < n; i++) { from[i] = s; s += many[i]; many[i] = 0; } if (!ref || ref.length < s * 2 + 1000) ref = new Uint32Array(s * 2 + 1000); refs = s; for (let t = 0; t < nt; t++) if (!gone[t]) for (let k = 0; k < 3; k++) { const v = T[t * 3 + k]; ref[from[v] + many[v]++] = t; } };
  /** Whether a triangle around u would turn over when u moves to V; those that touch v go anyway. */
  const flips = (u, v) => { for (let i = from[u], e = i + many[u]; i < e; i++) { const t = ref[i] * 3; if (gone[ref[i]]) continue; let a = T[t], b = T[t + 1], c = T[t + 2]; if (a === v || b === v || c === v) continue; if (b === u) { const s = a; a = b; b = c; c = s; } else if (c === u) { const s = a; a = c; c = b; b = s; }
    const bx = P[b * 3], by = P[b * 3 + 1], bz = P[b * 3 + 2], cx = P[c * 3] - bx, cy = P[c * 3 + 1] - by, cz = P[c * 3 + 2] - bz, ox = P[a * 3] - bx, oy = P[a * 3 + 1] - by, oz = P[a * 3 + 2] - bz, nx = V[0] - bx, ny = V[1] - by, nz = V[2] - bz, x0 = cy * oz - cz * oy, y0 = cz * ox - cx * oz, z0 = cx * oy - cy * ox, x1 = cy * nz - cz * ny, y1 = cz * nx - cx * nz, z1 = cx * ny - cy * nx, l1 = Math.sqrt(x1 * x1 + y1 * y1 + z1 * z1), l0 = Math.sqrt(x0 * x0 + y0 * y0 + z0 * z0);
    if (l1 < 1e-7 || l0 > 1e-9 && x0 * x1 + y0 * y1 + z0 * z1 < 0.3 * l0 * l1 || l1 < 0.03 * (cx * cx + cy * cy + cz * cz)) return true; } return false; };
  const steps = [0.04, 0.12, 0.25, 0.45, 0.7, 1, 1, 1]; if (most) for (let i = 0; i < 14; i++) steps.push(1.5 ** (i + 1));
  for (let round = 0; round < steps.length; round++) {
    if (round > 7 && left <= most) break; const limit = (tol * steps[round]) ** 2; dirty.fill(0); refer(); const before = left;
    for (let t = 0; t < nt; t++) {
      if (gone[t] || dirty[t] || err[t] > limit) continue;
      for (let k = 0; k < 3; k++) {
        const u = T[t * 3 + k], v = T[t * 3 + (k + 1) % 3]; if (cost(u, v) > limit) continue; const x = V[0], y = V[1], z = V[2]; let both = 0; mark++;
        for (let i = from[u], e = i + many[u]; i < e; i++) if (!gone[ref[i]]) for (let j = 0; j < 3; j++) stamp[T[ref[i] * 3 + j]] = mark; mark++;
        for (let i = from[v], e = i + many[v]; i < e; i++) if (!gone[ref[i]]) for (let j = 0; j < 3; j++) { const w = T[ref[i] * 3 + j]; if (w !== u && w !== v && stamp[w] === mark - 1) { stamp[w] = mark; both++; } }
        if (both !== 2 || flips(u, v) || flips(v, u)) continue;
        // u takes the place and the planes of both, and all triangles of v
        P[u * 3] = x; P[u * 3 + 1] = y; P[u * 3 + 2] = z; for (let i = 0; i < 11; i++) Q[u * 11 + i] += Q[v * 11 + i]; if (refs + many[u] + many[v] > ref.length) { const b = new Uint32Array(ref.length * 2); b.set(ref); ref = b; } const at = refs;
        for (const w of [u, v]) for (let i = from[w], e = i + many[w]; i < e; i++) { const s = ref[i]; if (gone[s]) continue; const o = s * 3; let hu = false, hv = -1; for (let j = 0; j < 3; j++) if (T[o + j] === u) hu = true; else if (T[o + j] === v) hv = j; if (hv >= 0) { if (hu) { gone[s] = 1; left--; continue; } T[o + hv] = u; } ref[refs++] = s; }
        from[u] = at; many[u] = refs - at; many[v] = 0; for (let i = at; i < refs; i++) { const s = ref[i]; dirty[s] = 1; err[s] = least(s); } break;
      }
    }
    if (round > 7 && left > before * 0.995 && round > 14) break;
  }
  const to = new Int32Array(n).fill(-1), out = new Float32Array(n * 3), t2 = new Uint32Array(left * 3); let m = 0, k = 0; for (let t = 0; t < nt; t++) if (!gone[t]) for (let j = 0; j < 3; j++) { const v = T[t * 3 + j]; if (to[v] < 0) { to[v] = m; out[m * 3] = P[v * 3]; out[m * 3 + 1] = P[v * 3 + 1]; out[m * 3 + 2] = P[v * 3 + 2]; m++; } t2[k++] = to[v]; } return { pos: out.slice(0, m * 3), tri: t2 };
}

// ---------------------------------------------------------------- solids for the printer
// A grid of points is laid over the model. For each one it is found out whether it lies inside; then the surface between inside and outside is made anew,
// with the planes of the old one, so walls stay flat and edges sharp. That works for scans with holes and for models that are drawn as loose sheets.

const CELLS = 2e7;

/** The unit normal of every triangle. */
function normals(P, T) { const N = new Float32Array(T.length); for (let i = 0; i < T.length; i += 3) { const a = T[i] * 3, b = T[i + 1] * 3, c = T[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1; N[i] = x / l; N[i + 1] = y / l; N[i + 2] = z / l; } return N; }

/** Where the lines of the grid along one axis go through the triangles: those of line l are from[l] … from[l + 1], in order: `at` which place and by which triangle (`by`, negative when its front looks against the axis). */
function pierce(P, T, N, axis, G) {
  const b = (axis + 1) % 3, c = (axis + 2) % 3, nb = G.n[b], nc = G.n[c], from = new Uint32Array(nb * nc + 1), nt = T.length / 3; let at = null, by = null, next = null;
  for (let round = 0; round < 2; round++) {
    for (let t = 0; t < nt; t++) {
      const o = t * 3, i0 = T[o] * 3, i1 = T[o + 1] * 3, i2 = T[o + 2] * 3, v0 = P[i0 + c], v1 = P[i1 + c], v2 = P[i2 + c], lo = Math.max(0, Math.ceil(Math.min(v0, v1, v2))), hi = Math.min(nc - 1, Math.ceil(Math.max(v0, v1, v2)) - 1); if (lo > hi) continue;
      const na = N[o + axis]; if (na === 0) continue; const w0 = P[i0 + axis], w1 = P[i1 + axis], w2 = P[i2 + axis], wl = Math.min(w0, w1, w2), wh = Math.max(w0, w1, w2), gu = -N[o + b] / na, gv = -N[o + c] / na, sign = na > 0 ? t + 1 : -t - 1;
      for (let v = lo; v <= hi; v++) {
        // a side is cut in the same way for both of its triangles, so no line slips through between them
        let x0 = Infinity, x1 = -Infinity; for (let k = 0; k < 3; k++) { let p = k === 0 ? i0 : k === 1 ? i1 : i2, q = k === 0 ? i1 : k === 1 ? i2 : i0; if (p > q) { const s = p; p = q; q = s; } const a = P[p + c], z = P[q + c]; if (a <= v === z <= v) continue; const x = P[p + b] + (v - a) * (P[q + b] - P[p + b]) / (z - a); if (x < x0) x0 = x; if (x > x1) x1 = x; }
        const l = Math.max(0, Math.ceil(x0)), e = Math.min(nb - 1, Math.ceil(x1) - 1), row = v * nb; if (!round) for (let u = l; u <= e; u++) from[row + u + 1]++; else for (let u = l; u <= e; u++) { const w = w0 + (u - P[i0 + b]) * gu + (v - v0) * gv, i = next[row + u]++; at[i] = w < wl ? wl : w > wh ? wh : w; by[i] = sign; }
      }
    }
    if (!round) { for (let i = 0; i < nb * nc; i++) from[i + 1] += from[i]; next = from.slice(0, nb * nc); at = new Float32Array(from[nb * nc]); by = new Int32Array(from[nb * nc]); }
  }
  for (let l = 0; l < nb * nc; l++) for (let i = from[l] + 1; i < from[l + 1]; i++) { const w = at[i], q = by[i]; let j = i - 1; while (j >= from[l] && at[j] > w) { at[j + 1] = at[j]; by[j + 1] = by[j]; j--; } at[j + 1] = w; by[j + 1] = q; }
  return { from, at, by, nb };
}

/** The pieces of a mesh that hang together: `of` = the piece of every triangle, open = how many edges of a piece do not have as many triangles on one side as on the other, per triangle. */
function shells(n, T) {
  const up = new Int32Array(n), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }; for (let i = 0; i < n; i++) up[i] = i; for (let i = 0; i < T.length; i += 3) { const a = root(T[i]); up[root(T[i + 1])] = a; up[root(T[i + 2])] = root(a); }
  const of = new Int32Array(T.length / 3), id = new Int32Array(n).fill(-1), key = new Float64Array(T.length); let count = 0; for (let i = 0; i < of.length; i++) { const r = root(T[i * 3]); of[i] = id[r] < 0 ? id[r] = count++ : id[r]; }
  const open = new Float32Array(count), many = new Float32Array(count); for (const s of of) many[s]++; for (let i = 0; i < T.length; i++) { const a = T[i], b = T[i % 3 === 2 ? i - 2 : i + 1]; key[i] = a < b ? (a * n + b) * 2 : (b * n + a) * 2 + 1; } key.sort();
  for (let i = 0; i < key.length;) { const e = Math.floor(key[i] / 2); let s = 0; for (; i < key.length && Math.floor(key[i] / 2) === e; i++) s += key[i] % 2 ? -1 : 1; if (s) open[id[root(Math.floor(e / n))]]++; } return { of, count, open: open.map((v, i) => v / many[i]) };
}

/**
 * Turns pieces whose back is what one sees from outside: models drawn by hand are often a mix. And says what each piece is: 1 = closed, 2 = open, but one sees (nearly) only fronts,
 * it stands on the ground and has few holes, so front and back tell where inside is; 0 = loose sheets, or a piece that is turned here so and there so.
 */
function turnOut(P, T, N, L, { of, count, open }, low) {
  const seen = new Float64Array(count), all = new Float64Array(count), see = (q, front) => { const s = of[Math.abs(q) - 1]; seen[s] += front ? 1 : -1; all[s]++; };
  const look = (axis, back) => { const { from, by } = L[axis]; for (let l = 0; l < from.length - 1; l++) if (from[l + 1] > from[l]) { const q = by[back ? from[l] : from[l + 1] - 1]; see(q, q > 0 !== back); } };
  // from above first: what is open there and there (a scan with its surroundings) may be cut off right through a house at its sides
  look(2, false); const sky = seen.map((v, i) => open[i] && all[i] > 200 && Math.abs(v) > all[i] * 0.8 ? v : 0); for (const axis of [0, 1]) { look(axis, false); look(axis, true); } sky.forEach((v, i) => { if (v) { seen[i] = v; all[i] = Math.abs(v); } });
  for (let i = 0; i < of.length; i++) if (seen[of[i]] < 0) { for (let k = 0; k < 3; k++) N[i * 3 + k] *= -1; const v = T[i * 3 + 1]; T[i * 3 + 1] = T[i * 3 + 2]; T[i * 3 + 2] = v; } for (const { by } of L) for (let i = 0; i < by.length; i++) if (seen[of[Math.abs(by[i]) - 1]] < 0) by[i] = -by[i];
  const foot = new Float32Array(count).fill(1e9), many = new Float32Array(count), least = Math.max(200, of.length * 0.01); for (const s of of) many[s]++; for (let i = 0; i < T.length; i++) { const s = of[i / 3 | 0], z = P[T[i] * 3 + 2]; if (z < foot[s]) foot[s] = z; } return Uint8Array.from(open, (v, i) => !v ? 1 : v < 0.35 && many[i] > least && foot[i] < low && Math.abs(seen[i]) > all[i] * 0.5 ? 2 : 0);
}

/**
 * Which points lie inside: 1 = in a closed piece, 2 = in what is open. There one looks from each point along the five directions of the grid that are not down:
 * does the next surface show its back (then one stands inside) or its front? Most votes count, so holes in roofs and walls do no harm, and an open bottom does none either.
 */
function inside(G, L, of, kind) {
  const [nx, ny, nz] = G.n, S = new Int8Array(nx * ny * nz), step = [1, nx, nx * ny], out = new Uint8Array(S.buffer);
  if (kind.includes(2)) {
    for (let axis = 0; axis < 3; axis++) {
      const { from, at, by, nb } = L[axis], b = step[(axis + 1) % 3], c = step[(axis + 2) % 3], n = G.n[axis], st = step[axis], up = axis === 2, yes = up ? 10 : 5, none = up ? -4 : -2;
      for (let l = 0; l < from.length - 1; l++) {
        const o = l % nb * b + Math.floor(l / nb) * c, e = from[l + 1]; let k = 0, back = up ? 0 : -2;
        for (let i = from[l]; i <= e; i++) { const q = i < e ? by[i] : 0; if (q && kind[of[(q < 0 ? -q : q) - 1]] !== 2) continue; const end = q ? Math.min(n, Math.ceil(at[i])) : n, v = (q ? q > 0 ? yes : -yes : none) + back; for (; k < end; k++) S[o + k * st] += v; if (!up) back = q < 0 ? 5 : -5; }
      }
    }
    for (let i = 0; i < out.length; i++) out[i] = S[i] > 0 ? 2 : 0;
  }
  const { from, at, by } = L[0]; if (kind.includes(1)) for (let l = 0; l < from.length - 1; l++) { let w = 0, k = 0; for (let i = from[l]; i < from[l + 1]; i++) { const q = by[i]; if (kind[of[(q < 0 ? -q : q) - 1]] !== 1) continue; const end = Math.min(nx, Math.ceil(at[i])); if (w > 0 && end > k) out.fill(1, l * nx + k, l * nx + end); k = end; w += q < 0 ? 1 : -1; } }
  return out;
}

/** Sheets without a thickness, and what is so thin that no point of the grid lies in it, get the point that is nearest (3). Edges that a line only grazes are no such thing: there are points inside beside it. */
function sheets(G, S, L, of, kind, low, mask) {
  const A = G.n[0] * G.n[1], step = [1, G.n[0], A];
  for (let round = 0; round < 2; round++) for (let axis = 0; axis < 3; axis++) { const { from, at, by, nb } = L[axis], b = step[(axis + 1) % 3], c = step[(axis + 2) % 3], st = step[axis], n = G.n[axis];
    for (let l = 0; l < from.length - 1; l++) { const u = l % nb, v = (l - u) / nb, z = axis === 0 ? v : axis === 1 ? u : low; if (z < low) continue; for (let i = from[l]; i < from[l + 1]; i++) {
      const f = Math.ceil(at[i]); if (f < 2 || f > n - 2 || axis === 2 && f <= low + 1) continue; const q = u * b + v * c + f * st, p = q - st; if (S[q] || S[p] || mask && !mask[q % A]) continue; const loose = !kind[of[Math.abs(by[i]) - 1]];
      // what is left out at first beside a body joins the sheet to it
      if (round ? loose || !(S[q - b] === 3 || S[q + b] === 3 || S[q - c] === 3 || S[q + c] === 3 || S[p - b] === 3 || S[p + b] === 3 || S[p - c] === 3 || S[p + c] === 3) : !loose && (S[q - b] | S[q + b] | S[q - c] | S[q + c] | S[p - b] | S[p + b] | S[p - c] | S[p + c]) & 3 && [q - b, q + b, q - c, q + c, p - b, p + b, p - c, p + c].some(j => S[j] === 1 || S[j] === 2)) continue; S[f - at[i] < 0.5 ? q : p] = 3;
    } } }
}

/** Masts, crosses and tips that no line of the grid has met: along the edges of the triangles every point with nothing around it gets one. Not for scans, where that would only be noise. */
function rods(G, S, P, T, of, kind, low, mask) {
  const [nx, ny, nz] = G.n, A = nx * ny; for (let t = 0; t < of.length; t++) if (kind[of[t]] !== 2) for (let k = 0; k < 3; k++) {
    const a = T[t * 3 + k] * 3, b = T[t * 3 + (k + 1) % 3] * 3; if (a > b) continue; const dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2], n = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) * 1.5); if (n > 5000) continue;
    for (let i = 0; i <= n; i++) { const u = n ? i / n : 0, x = P[a] + dx * u, y = P[a + 1] + dy * u, z = P[a + 2] + dz * u, X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); if (Z < low || X < 1 || Y < 1 || X > nx - 3 || Y > ny - 3 || Z > nz - 3) continue; const q = X + Y * nx + Z * A; if (S[q] || S[q + 1] || S[q + nx] || S[q + nx + 1] || S[q + A] || S[q + A + 1] || S[q + A + nx] || S[q + A + nx + 1]) continue; const o = q + (x - X > 0.5 ? 1 : 0) + (y - Y > 0.5 ? nx : 0) + (z - Z > 0.5 ? A : 0); if (!mask || mask[o % A]) S[o] = 3; }
  }
}

/** The grid as single bits, 32 points at once: whole shapes grow, shrink and fill in no time. nx is a multiple of 32. */
class Bits {
  constructor(n) { this.n = n; this.w = [0, n[0] / 32, n[0] / 32 * n[1]]; this.a = new Uint32Array(this.w[2] * n[2]); }
  /** The points of S that are not 0, or only those that are 1. */
  static of(n, S, one) { const B = new Bits(n), { a } = B, s = new Uint32Array(S.buffer), k = one ? 0 : 0x01010101; for (let i = 0, q = 0; i < a.length; i++) { let v = 0; for (let b = 0; b < 32; b += 4) { const w = s[q++]; if (w) v |= (Math.imul(w & 0x01010101 | w >>> 1 & k, 0x01020408) >>> 24 & 15) << b; } a[i] = v; } return B; }
  bytes(S = new Uint8Array(this.a.length * 32)) { const { a } = this, s = new Uint32Array(S.buffer); for (let i = 0, q = 0; i < a.length; i++) { const v = a[i]; for (let b = 0; b < 32; b += 4) s[q++] = NIBBLE[v >>> b & 15]; } return S; }
  copy() { const b = new Bits(this.n); b.a.set(this.a); return b; }
  /** This grid and another, word by word. */
  with(o, f) { const { a } = this, b = o.a; for (let i = 0; i < a.length; i++) a[i] = f(a[i], b[i]); return this; }
  not() { const { a } = this; for (let i = 0; i < a.length; i++) a[i] = ~a[i]; return this; }
  get many() { let n = 0; for (let v of this.a) for (; v; v &= v - 1) n++; return n; }
  get none() { return !this.a.some(v => v); }
  layer(k, v) { this.a.fill(v, k * this.w[2], (k + 1) * this.w[2]); return this; }
  /** Every point also gets (grow) or loses (not grow) what lies s points further back or ahead on an axis. */
  step(axis, s, grow, back) {
    const { a } = this, N = a.length; if (axis) { const o = this.w[axis] * s; if (o >= N) return this; if (back) for (let i = N - 1; i >= o; i--) a[i] = grow ? a[i] | a[i - o] : a[i] & a[i - o]; else for (let i = 0; i < N - o; i++) a[i] = grow ? a[i] | a[i + o] : a[i] & a[i + o]; if (!grow) if (back) a.fill(0, 0, o); else a.fill(0, N - o); return this; }
    const r = 32 - s; if (back) for (let i = N - 1; i >= 0; i--) { const v = a[i] << s | (i ? a[i - 1] >>> r : 0); a[i] = grow ? a[i] | v : a[i] & v; } else for (let i = 0; i < N; i++) { const v = a[i] >>> s | (i + 1 < N ? a[i + 1] << r : 0); a[i] = grow ? a[i] | v : a[i] & v; } return this;
  }
  /** The same for all points up to s away, on all axes. */
  sweep(s, grow, back) { for (const axis of [0, 1, 2]) for (let left = s, k = 1; left > 0; left -= k, k = Math.min(k * 2, left, 16)) this.step(axis, Math.min(k, left), grow, back); return this; }
  both(s) { return this.sweep(s, true, false).sweep(s, true, true); }
  /** Spreads the set points over everything in `free` that hangs together with them. */
  flow(free) {
    const { a } = this, f = free.a, [, wx, wy] = this.w, N = a.length; for (let more = true; more;) {
      more = false; for (const d of [1, -1]) for (let i = d > 0 ? 0 : N - 1; i >= 0 && i < N; i += d) {
        const p = f[i], v = a[i]; if (!p || v === p) continue; let g = v; const x = i % wx; if (d > 0) { if (x) g |= a[i - 1] >>> 31; if (i >= wx) g |= a[i - wx]; if (i >= wy) g |= a[i - wy]; } else { if (x < wx - 1) g |= a[i + 1] << 31; if (i + wx < N) g |= a[i + wx]; if (i + wy < N) g |= a[i + wy]; }
        g &= p; if (!g) continue; let l = g, r = g, q = p; l |= q & l << 1; q &= q << 1; l |= q & l << 2; q &= q << 2; l |= q & l << 4; q &= q << 4; l |= q & l << 8; q &= q << 8; l |= q & l << 16; q = p; r |= q & r >>> 1; q &= q >>> 1; r |= q & r >>> 2; q &= q >>> 2; r |= q & r >>> 4; q &= q >>> 4; r |= q & r >>> 8; q &= q >>> 8; r |= q & r >>> 16;
        g = (l | r) >>> 0; if (g !== v) { a[i] = g; more = true; }
      }
    }
    return this;
  }
  /** What can be reached from the sides and the top of the grid without crossing a set point. */
  outside() { const free = this.copy().not(), O = new Bits(this.n), { a } = O, [, wx, wy] = this.w; for (let i = 0; i < a.length; i++) if (i % wx === 0) a[i] = 1; a.fill(0xffffffff, a.length - wy); O.with(free, (x, y) => x & y); return O.flow(free); }
}
const NIBBLE = Uint32Array.from({ length: 16 }, (_, v) => (v & 1) + (v >> 1 & 1) * 256 + (v >> 2 & 1) * 65536 + (v >> 3) * 16777216);

/** What is clearly thinner than m points gets a neighbour on every side until it is thick enough. */
function thicken(B, m) {
  const clear = Math.max(2, Math.ceil(m * 0.75)); let last = null; for (let k = 2; k <= m; k++) {
    // thick is where a cube of k points fits. Ridges, corners and narrow ledges stick out of that a little and stay as they are
    const t = k + (k >> 1), D = B.copy().sweep(k - 1, false, false).sweep(k - 1, true, true), M = k > clear ? last : D.copy().both(t).with(B, (x, y) => y & ~x); if (M.none) { if (k < clear) continue; return; }
    const near = M.copy().both(k > clear ? 2 : t + 1), a = near.a, b = B.a, d = D.a; for (let i = 0; i < a.length; i++) a[i] &= b[i] & ~d[i]; if (k > clear) M.with(near, (x, y) => x & y); else M.flow(near); last = M;
    for (const axis of [0, 1, 2]) M.step(axis, 1, true, k % 2 === 0); B.with(M, (x, y) => x | y);
  }
}

/** Rooms are filled: what a ball of the size q cannot reach from outside, though one of twice the size would fit in. Windows stay as niches, arcades stay open. Then all closed hollows. */
function fillRooms(B, q) {
  B.layer(0, 0xffffffff); const D = B.copy().both(q), C = D.outside().with(D, (x, y) => ~(x | y)); const big = C.copy().sweep(q, false, false).sweep(q, false, true); if (!big.none) B.with(big.flow(C).both(q), (x, y) => x | y); const O = B.outside(); B.with(O, (x, y) => ~y).layer(0, 0);
}

/** Pieces in the air: big ones get a foot that goes down to what is below, crumbs fall away. */
function land(B, small) {
  const [nx, ny, nz] = B.n, A = nx * ny, main = new Bits(B.n), [, , wy] = B.w; main.a.set(B.a.subarray(wy, 2 * wy), wy); main.flow(B); const rest = B.copy().with(main, (x, y) => x & ~y); if (rest.none) return; const S = main.bytes(), R = rest.bytes();
  for (let w = 0; w < rest.a.length; w++) if (rest.a[w]) for (let i = w * 32; i < w * 32 + 32; i++) if (R[i] === 1) {
    // all of this piece, as stretches along x
    const runs = [], todo = [i]; let count = 0; while (todo.length) { const q = todo.pop(); if (R[q] !== 1) continue; const row = q - q % nx, y = row / nx % ny; let a = q, b = q; while (a > row && R[a - 1] === 1) a--; while (b < row + nx - 1 && R[b + 1] === 1) b++; R.fill(2, a, b + 1); count += b - a + 1; runs.push(a, b);
      for (const o of [y ? -nx : 0, y < ny - 1 ? nx : 0, row >= A ? -A : 0, row < A * (nz - 1) ? A : 0]) if (o) for (let j = a + o, on = false; j <= b + o; j++) { const v = R[j] === 1; if (v && !on) todo.push(j); on = v; } }
    if (count >= small) {
      let gap = Infinity; const feet = []; for (let k = 0; k < runs.length; k += 2) for (let q = runs[k]; q <= runs[k + 1]; q++) if (R[q - A] !== 2) { let d = 1; while (q - d * A >= A && !S[q - d * A] && !R[q - d * A]) d++; if (R[q - d * A]) continue; feet.push(q, d); if (d < gap) gap = d; }
      for (let k = 0; k < feet.length; k += 2) if (feet[k + 1] <= gap + 1) for (let d = 1; d < feet[k + 1]; d++) S[feet[k] - d * A] = 1; for (let k = 0; k < runs.length; k += 2) S.fill(1, runs[k], runs[k + 1] + 1);
    }
    for (let k = 0; k < runs.length; k += 2) R.fill(0, runs[k], runs[k + 1] + 1);
  }
  B.a.set(Bits.of(B.n, S).a);
}

/** Points that touch only across an edge or a corner would make a surface that is no solid: one more is filled in between, until there are none. */
function neatly(G, S) {
  const [nx, ny, nz] = G.n, A = nx * ny, FLAT = [[1, nx], [1, A], [nx, A]], ACROSS = [[0, 1 + nx + A, 1, 1 + nx], [1, nx + A, 0, nx], [nx, 1 + A, 0, 1], [1 + nx, A, 1, 0]]; let list = [];
  const look = q => {
    const n = S[q] + S[q + 1] + S[q + nx] + S[q + nx + 1] + S[q + A] + S[q + A + 1] + S[q + A + nx] + S[q + A + nx + 1]; if (n < 2 || n > 6) return; const s = S[q], add = i => { if (!S[i]) { S[i] = 1; list.push(i); } };
    for (let m = 0; m < 3; m++) { const a = FLAT[m][0], b = FLAT[m][1]; if (s === S[q + a + b] && S[q + a] === S[q + b] && s !== S[q + a]) { add(s ? q + a : q); return; } }
    // the three other sides of the cube
    const e = q + 1 + nx + A, t = S[e]; for (let m = 0; m < 3; m++) { const a = FLAT[m][0], b = FLAT[m][1]; if (t === S[e - a - b] && S[e - a] === S[e - b] && t !== S[e - a]) { add(t ? e - a : e); return; } }
    if (n === 2 || n === 6) for (const [a, b, c, d] of ACROSS) { const w = n === 2 ? 1 : 0; if (S[q + a] === w && S[q + b] === w) { if (w) { add(q + c); add(q + d); } else add(q + a); return; } }
  };
  for (let k = 0; k + 1 < nz; k++) for (let j = 0; j + 1 < ny; j++) { const [a, b] = G.span(j, k); for (let q = (k * ny + j) * nx + a, e = q + b - a; q < e; q++) look(q); }
  for (let round = 0; list.length && round < 1e4; round++) { const last = list; list = []; for (const i of last) for (let d = 0; d < 8; d++) look(i - (d & 1) - (d & 2 ? nx : 0) - (d & 4 ? A : 0)); }
}

/** The twelve edges of a cell: which list of cuts, and at which corner in x and y they start. */
const EDGE = [[0, 0, 0], [0, 0, 1], [1, 0, 0], [1, 0, 1], [2, 0, 0], [2, 1, 0], [3, 0, 0], [3, 1, 0], [4, 0, 0], [4, 1, 0], [4, 0, 1], [4, 1, 1]];
const XS = new Float32Array(12), YS = new Float32Array(12), ZS = new Float32Array(12), MS = new Int32Array(12);
/** The surface between the points inside and outside. Every cell on it gets one corner, where the planes through its cuts meet. W: the walls along which the model was cut off. */
function skin(G, S, L, N, W, low) {
  const [nx, ny, nz] = G.n, A = nx * ny, pos = new Row(Float32Array), tri = new Row(Uint32Array), id = [new Int32Array(A), new Int32Array(A)], cutT = [], cutN = []; for (let i = 0; i < 5; i++) { cutT.push(new Float32Array(A)); cutN.push(new Int32Array(A)); }
  // cuts: 0 and 1 along x below and above the layer, 2 and 3 along y, 4 along z
  const cut = (axis, k, t, m) => {
    const { from, at, by, nb } = L[axis], h = Math.max(k, low), base = k * A; m.fill(0); if (k >= nz) return;
    // the old surface at a change between point i and i + 1 of line l
    const near = (c, l, i, leaving, w) => { m[c] = -1; t[c] = 0.5; let d = 0.3; for (let j = from[l]; j < from[l + 1]; j++) { const f = at[j] - i; if (f < -0.25) continue; if (f > 1.25) break; if (by[j] > 0 !== leaving) continue; const off = f < 0 ? -f : f > 1 ? f - 1 : 0; if (off < d || off === d && leaving) { d = off; m[c] = Math.abs(by[j]); t[c] = f < 0 ? 0 : f > 1 ? 1 : f; } } if (w && m[c] < 0) for (const [x, e] of w) if (x >= i && x <= i + 1) { m[c] = e; t[c] = x - i; } };
    if (axis === 2) { if (k + 1 < nz) for (let j = 0; j < ny; j++) { const [a, b] = G.span(j, k); for (let q = j * nx + a, e = q + b - a + 1; q < e; q++) if (S[q + base] !== S[q + base + A]) near(q, q, k, S[q + base] === 1, null); } return; }
    for (let j = 0; j < ny; j++) { const [a, b] = G.span(axis ? j : Math.max(0, j - 1), Math.max(0, k - 1)), st = axis ? nx : 1; if (axis && j + 1 === ny) break; for (let i = a, q = j * nx + a; i < b + 1 && i < nx - 1; i++, q++) if (S[q + base] !== S[q + base + st]) near(q, axis ? h + i * nb : j + h * nb, axis ? j : i, S[q + base] === 1, W && W[axis][axis ? i : j]); }
  };
  const free = new Row(Uint8Array), ring = new Row(Uint32Array), quad = (a, b, c, d, turn) => { if (free.a[a] || free.a[b] || free.a[c] || free.a[d]) { ring.push(a); ring.push(b); ring.push(c); ring.push(d); } const p = pos.a, e = (i, j) => (p[i * 3] - p[j * 3]) ** 2 + (p[i * 3 + 1] - p[j * 3 + 1]) ** 2 + (p[i * 3 + 2] - p[j * 3 + 2]) ** 2; if (turn) { const s = b; b = d; d = s; } if (e(a, c) <= e(b, d)) { tri.push(a); tri.push(b); tri.push(c); tri.push(a); tri.push(c); tri.push(d); } else { tri.push(a); tri.push(b); tri.push(d); tri.push(b); tri.push(c); tri.push(d); } };
  cut(0, 0, cutT[1], cutN[1]); cut(1, 0, cutT[3], cutN[3]);
  for (let k = 0; k + 1 < nz; k++) {
    for (const [a, b] of [[0, 1], [2, 3]]) { [cutT[a], cutT[b]] = [cutT[b], cutT[a]]; [cutN[a], cutN[b]] = [cutN[b], cutN[a]]; } cut(0, k + 1, cutT[1], cutN[1]); cut(1, k + 1, cutT[3], cutN[3]); cut(2, k, cutT[4], cutN[4]); const now = id[k & 1], old = id[(k + 1) & 1];
    for (let j = 0; j + 1 < ny; j++) { const [x0, x1] = G.span(j, k); for (let i = x0; i < x1; i++) {
      const q = j * nx + i, s0 = q + k * A, all = S[s0] + S[s0 + 1] + S[s0 + nx] + S[s0 + nx + 1] + S[s0 + A] + S[s0 + A + 1] + S[s0 + A + nx] + S[s0 + A + nx + 1]; if (all === 0 || all === 8) continue; let n = 0, mx = 0, my = 0, mz = 0;
      for (let h = 0; h < 12; h++) { const e = EDGE[h], o = q + e[1] + e[2] * nx, m = cutN[e[0]][o]; if (!m) continue; const f = cutT[e[0]][o]; mx += XS[n] = h < 4 ? f : e[1]; my += YS[n] = h > 3 && h < 8 ? f : e[2]; mz += ZS[n] = h > 7 ? f : e[0] & 1; MS[n++] = m; }
      // the point with the least distance to all planes, drawn a little to the middle of the cuts
      mx /= n; my /= n; mz /= n; let a = 0.04, b = 0, c = 0, d = 0.04, e = 0, f = 0.04, u = 0, v = 0, w = 0;
      for (let s = 0; s < n; s++) { if (MS[s] < 0) continue; const o = (MS[s] - 1) * 3, x = N[o], y = N[o + 1], z = N[o + 2], g = x * (XS[s] - mx) + y * (YS[s] - my) + z * (ZS[s] - mz); a += x * x; b += x * y; c += x * z; d += y * y; e += y * z; f += z * z; u += g * x; v += g * y; w += g * z; }
      const A1 = d * f - e * e, B1 = c * e - b * f, C1 = b * e - c * d, D = a * A1 + b * B1 + c * C1, x = mx + (A1 * u + B1 * v + C1 * w) / D, y = my + (B1 * u + (a * f - c * c) * v + (b * c - a * e) * w) / D, z = mz + (C1 * u + (b * c - a * e) * v + (a * d - b * b) * w) / D;
      now[q] = pos.n / 3; free.push(a + d + f < 0.2 ? 1 : 0); pos.push(i + (x < 0 ? 0 : x > 1 ? 1 : x)); pos.push(j + (y < 0 ? 0 : y > 1 ? 1 : y)); pos.push(k + (z < 0 ? 0 : z > 1 ? 1 : z));
    } }
    // four cells meet at every cut: they make one piece of the surface
    for (let j = 1; j + 1 < ny; j++) { const [x0, x1] = G.span(j - 1, Math.max(0, k - 1)), [x2, x3] = G.span(j, k); for (let i = Math.max(1, Math.min(x0, x2)), e = Math.min(nx - 2, Math.max(x1, x3)); i <= e; i++) { const q = j * nx + i, s = S[q + k * A] !== 1; if (cutN[4][q]) quad(now[q - nx - 1], now[q - nx], now[q], now[q - 1], s); if (k && cutN[0][q]) quad(old[q - nx], old[q], now[q], now[q - nx], s); if (k && cutN[2][q]) quad(old[q - 1], now[q - 1], now[q], old[q], s); } }
  }
  const p = pos.all, R = ring.all, sum = new Float32Array(R.length ? p.length : 0), n = new Uint8Array(R.length ? p.length / 3 : 0); if (R.length) for (let round = 0; round < 6; round++) {
    sum.fill(0); n.fill(0); for (let i = 0; i < R.length; i += 4) for (let k = 0; k < 4; k++) { const u = R[i + k], v = R[i + (k + 1) % 4]; for (const [a, b] of [[u, v], [v, u]]) if (free.a[a]) { sum[a * 3] += p[b * 3]; sum[a * 3 + 1] += p[b * 3 + 1]; sum[a * 3 + 2] += p[b * 3 + 2]; n[a]++; } }
    for (let i = 0; i < n.length; i++) if (n[i]) for (let k = 0; k < 3; k++) { const o = i * 3 + k; if (k === 2 && p[o] < 1) continue; p[o] += (sum[o] / n[i] - p[o]) * 0.6; }
  }
  return { pos: p, tri: tri.all };
}

/** Cuts the model to its outline. What sticks out by up to a metre stays when it ends there (eaves, buttresses); the ground, trees and the houses next door go on, so they are cut off at the wall. */
function trim(G, S, L, rings, m, low, bare) {
  const [nx, ny, nz] = G.n, A = nx * ny, mask = new Uint8Array(A); fill(mask, nx, ny, rings.map(r => r.map(p => [p[0] + 0.5, p[1] + 0.5]))); const d = distance2(nx, ny, i => mask[i] === 1);
  // how high the ground lies there: the lowest that is seen from above in every square beside it and around that
  const w = Math.max(4, Math.round(m * 1.5)), W = Math.ceil(nx / w) + 2, ground = i => { const q = (Math.floor(i / nx / w) + 1) * W + Math.floor(i % nx / w) + 1; let g = Infinity; for (const a of [-W, 0, W]) for (const b of [-1, 0, 1]) g = Math.min(g, soil[q + a + b]); return g + 0.7 * m; }, soil = new Float32Array(W * (Math.ceil(ny / w) + 2)).fill(Infinity), top = L[2]; for (let i = 0; i < A; i++) if (d[i] > m * m && top.from[i + 1] > top.from[i]) { const q = (Math.floor(i / nx / w) + 1) * W + Math.floor(i % nx / w) + 1; soil[q] = Math.min(soil[q], top.at[top.from[i + 1] - 1]); }
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const i = y * nx + x, rim = !x || !y || x === nx - 1 || y === ny - 1; if (mask[i] && !rim) continue; if (rim || d[i] > m * m) { for (let q = i; q < S.length; q += A) S[q] = 0; continue; }
    const gx = d[i + 1] - d[i - 1], gy = d[i + nx] - d[i - nx], side = Math.abs(gy) > Math.abs(gx) ? 1 : 0, out = (side ? gy : gx) > 0, p = side ? y : x, reach = (m - Math.sqrt(d[i])) * 1.5 + 0.4 * m, { from, at, by } = L[side];
    for (let k = low; k < nz; k++) if (S[i + k * A]) {
      const l = side ? k + x * nz : y + k * ny; let ends = false; if (out) for (let j = from[l]; j < from[l + 1]; j++) { if (at[j] < p) continue; ends = by[j] > 0 && at[j] - p < reach; break; } else for (let j = from[l + 1] - 1; j >= from[l]; j--) { if (at[j] > p) continue; ends = by[j] < 0 && p - at[j] < reach; break; }
      if (!ends) S[i + k * A] = 0;
    }
    // bumps of the ground end within a metre too, but they are nothing of the building
    const g = ground(i); if (g < Infinity) for (let k = low, a = -1; k < nz; k++) { const on = S[i + k * A]; if (on && a < 0) a = k; if (!on && a >= 0) { if (k - 1 < g) for (; a < k; a++) S[i + a * A] = 0; a = -1; } }
  }
  // the same inside, from the rim to the walls: the outline of the map often goes along the eaves. A castle keeps its hill
  if (bare) for (let list = Array.from({ length: A }, (_, i) => i).filter(i => mask[i] && !(mask[i - 1] && mask[i + 1] && mask[i - nx] && mask[i + nx])), n = 0; n < list.length; n++) {
    const i = list[n]; if (mask[i] !== 1) continue; let k = nz - 1; while (k >= low && !S[i + k * A]) k--; const g = ground(i); if (g === Infinity || k >= g) continue; mask[i] = 2; for (; k >= low; k--) S[i + k * A] = 0; for (const j of [i - 1, i + 1, i - nx, i + nx]) if (mask[j] === 1) list.push(j);
  }
  return mask.map(v => v === 1 ? 1 : 0);
}

/** Where a scan has seen nothing, like in a narrow yard, there is no hole but ground, as high as the lowest beside it. */
function closeGaps(G, S, mask, low) {
  const [nx, , nz] = G.n, A = mask.length, top = new Int32Array(A).fill(-1), done = new Uint8Array(A); let all = 0; for (let i = 0; i < A; i++) if (mask[i]) { all++; for (let k = nz - 1; k >= low; k--) if (S[i + k * A]) { top[i] = k; break; } }
  for (let i = 0; i < A; i++) if (mask[i] && top[i] < 0 && !done[i]) {
    const list = [i], rim = []; let edge = 0; done[i] = 1; for (let n = 0; n < list.length; n++) for (const d of [1, -1, nx, -nx]) { const q = list[n] + d; if (!mask[q]) { edge++; continue; } if (done[q]) continue; if (top[q] < 0) { done[q] = 1; list.push(q); } else rim.push(top[q]); }
    if (edge >= rim.length || list.length > all * 0.3) continue; rim.sort((a, b) => a - b); const h = Math.max(low, rim[rim.length * 0.15 | 0]); for (const q of list) for (let k = low; k <= h; k++) S[q + k * A] = 1;
  }
}

/** Where the walls of the outline cross the lines of the grid along x and y, and their normals behind those of the triangles. */
function cutWalls(G, rings, count) {
  const X = Array.from({ length: G.n[1] }, () => []), Y = Array.from({ length: G.n[0] }, () => []), more = []; for (const r of rings) { const s = ringArea(r) > 0 ? 1 : -1; for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [ax, ay] = r[j], [bx, by] = r[i], l = Math.hypot(bx - ax, by - ay); if (!l) continue; const e = count + more.length / 3 + 1; more.push(s * (by - ay) / l, s * (ax - bx) / l, 0);
    for (let v = Math.max(0, Math.ceil(Math.min(ay, by))); v <= Math.max(ay, by) && v < X.length; v++) if (ay !== by) X[v].push([ax + (v - ay) * (bx - ax) / (by - ay), e]); for (let v = Math.max(0, Math.ceil(Math.min(ax, bx))); v <= Math.max(ax, bx) && v < Y.length; v++) if (ax !== bx) Y[v].push([ay + (v - ax) * (by - ay) / (bx - ax), e]);
  } } return { W: [X, Y], more };
}

/**
 * A closed mesh without posts and blades thinner than `tol`: points that lie closer together than that become one, and what then has two faces back to back and nothing between them goes. null when nothing changes or the rest would not be closed.
 */
function slimmer(K, { pos, tri }, tol) {
  const n = pos.length / 3, up = Int32Array.from({ length: n }, (_, i) => i), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, E = [], B = new Float32Array(n * 6), S = Float64Array.from(pos), m = new Uint32Array(n).fill(1); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) B[i * 6 + k] = B[i * 6 + 3 + k] = pos[i * 3 + k];
  for (let i = 0; i < tri.length; i++) { const a = tri[i], b = tri[i - i % 3 + (i + 1) % 3]; if (a > b) continue; const l = Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]); if (l < tol) E.push([l, a, b]); } if (!E.length) return null;
  for (const [, x, y] of E.sort((p, q) => p[0] - q[0])) { const a = root(x), b = root(y); if (a === b) continue; let d = 0; for (let k = 0; k < 3; k++) d += (Math.max(B[a * 6 + 3 + k], B[b * 6 + 3 + k]) - Math.min(B[a * 6 + k], B[b * 6 + k])) ** 2; if (d > tol * tol) continue; up[b] = a; m[a] += m[b]; for (let k = 0; k < 3; k++) { B[a * 6 + k] = Math.min(B[a * 6 + k], B[b * 6 + k]); B[a * 6 + 3 + k] = Math.max(B[a * 6 + 3 + k], B[b * 6 + 3 + k]); S[a * 3 + k] += S[b * 3 + k]; } }
  const id = new Int32Array(n).fill(-1), P = [], at = i => { const r = root(i); if (id[r] < 0) { id[r] = P.length / 3; P.push(S[r * 3] / m[r], S[r * 3 + 1] / m[r], S[r * 3 + 2] / m[r]); } return id[r]; }, T = []; for (let i = 0; i < tri.length; i += 3) { const a = at(tri[i]), b = at(tri[i + 1]), c = at(tri[i + 2]); if (a !== b && b !== c && a !== c) T.push(a, b, c); }
  // pieces of the surface that hang together over sides with two faces; where four faces meet, a blade stands on the rest
  const N = P.length / 3, F = T.length / 3, key = (a, b) => a < b ? a * N + b : b * N + a, sides = new Map(); for (let i = 0; i < T.length; i++) { const k = key(T[i], T[i - i % 3 + (i + 1) % 3]), l = sides.get(k); if (l) l.push(i / 3 | 0); else sides.set(k, [i / 3 | 0]); }
  const of = Int32Array.from({ length: F }, (_, i) => i), head = i => { while (of[i] !== i) i = of[i] = of[of[i]]; return i; }; for (const l of sides.values()) if (l.length === 2) of[head(l[1])] = head(l[0]);
  const vol = new Map(), area = new Map(); for (let f = 0; f < F; f++) { const [a, b, c] = [T[f * 3] * 3, T[f * 3 + 1] * 3, T[f * 3 + 2] * 3], h = head(f), o = T[h * 3] * 3, [ax, ay, az, bx, by, bz, cx, cy, cz] = [a, b, c].flatMap(q => [P[q] - P[o], P[q + 1] - P[o + 1], P[q + 2] - P[o + 2]]), x = (by - ay) * (cz - az) - (bz - az) * (cy - ay), y = (bz - az) * (cx - ax) - (bx - ax) * (cz - az), z = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); vol.set(h, (vol.get(h) || 0) + (ax * x + ay * y + az * z) / 6); area.set(h, (area.get(h) || 0) + Math.hypot(x, y, z) / 2); }
  const open = new Map(); for (const [k, l] of sides) if (l.length > 2) for (const f of l) { const h = head(f), q = [T[f * 3], T[f * 3 + 1], T[f * 3 + 2]], a = Math.floor(k / N), b = k % N, way = q[(q.indexOf(a) + 1) % 3] === b ? 1 : -1; if (!open.has(h)) open.set(h, new Map()); open.get(h).set(k, (open.get(h).get(k) || 0) + way); }
  const gone = new Set(); for (const [h, l] of open) if (Math.abs(vol.get(h)) < area.get(h) * tol * 0.3 && [...l.values()].every(v => !v)) gone.add(h); const left = []; for (let f = 0; f < F; f++) if (!gone.has(head(f))) left.push(T[f * 3], T[f * 3 + 1], T[f * 3 + 2]);
  try { const f = { pos: new Float32Array(P), tri: new Uint32Array(left) }; return K.solid(f.pos, f.tri).isEmpty() ? null : f; } catch { return null; }
}

/** The solid without sheets that have a front and a back on the same plane and nothing between them: drawn models have such strips where two halves of an arch meet. They would stand in the picture as blades. */
function sheetless(K, solid) {
  const { pos, tri } = K.mesh(solid), F = tri.length / 3, N = new Float64Array(F * 4), half = new Map(), mate = new Int32Array(tri.length).fill(-1);
  for (let f = 0; f < F; f++) { const [a, b, c] = [tri[f * 3] * 3, tri[f * 3 + 1] * 3, tri[f * 3 + 2] * 3], u = [0, 1, 2].map(k => pos[b + k] - pos[a + k]), v = [0, 1, 2].map(k => pos[c + k] - pos[a + k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n); for (let k = 0; k < 3; k++) N[f * 4 + k] = l ? n[k] / l : 0; N[f * 4 + 3] = l / 2; }
  for (let i = 0; i < tri.length; i++) { const a = tri[i], b = tri[i % 3 === 2 ? i - 2 : i + 1], q = half.get(b * 8388608 + a); if (q === undefined) half.set(a * 8388608 + b, i); else { mate[i] = q; mate[q] = i; } }
  const along = (f, g) => N[f * 4] * N[g * 4] + N[f * 4 + 1] * N[g * 4 + 1] + N[f * 4 + 2] * N[g * 4 + 2], off = (f, g) => Math.max(...[0, 1, 2].map(k => { const a = tri[f * 3] * 3, p = tri[g * 3 + k] * 3; return Math.abs((pos[p] - pos[a]) * N[f * 4] + (pos[p + 1] - pos[a + 1]) * N[f * 4 + 1] + (pos[p + 2] - pos[a + 2]) * N[f * 4 + 2]); })), cuts = [], done = new Set();
  for (let i = 0; i < tri.length && cuts.length < 400; i++) {
    const f = i / 3 | 0, g = mate[i] / 3 | 0; if (mate[i] < i || done.has(f) || N[f * 4 + 3] < 0.02 || N[g * 4 + 3] < 0.02 || along(f, g) > -0.998 || off(f, g) > 0.03) continue;
    const n = [N[f * 4], N[f * 4 + 1], N[f * 4 + 2]], u = Math.abs(n[2]) < 0.9 ? [-n[1], n[0], 0] : [0, -n[2], n[1]], l = Math.hypot(...u); u.forEach((v, k) => { u[k] = v / l; }); const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]], o = tri[f * 3] * 3, at = p => { const d = [pos[p * 3] - pos[o], pos[p * 3 + 1] - pos[o + 1], pos[p * 3 + 2] - pos[o + 2]]; return [d[0] * u[0] + d[1] * u[1] + d[2] * u[2], d[0] * v[0] + d[1] * v[1] + d[2] * v[2]]; };
    // everything that lies on this plane round the fold, once looking forwards and once backwards: a sheet is where both are
    const side = (from, way) => { const list = [from], seen = new Set(list); for (let k = 0; k < list.length && k < 500; k++) for (let j = 0; j < 3; j++) { const m = mate[list[k] * 3 + j], q = m < 0 ? -1 : m / 3 | 0; if (q >= 0 && !seen.has(q) && way * along(f, q) > 0.998 && off(f, q) < 0.03) { seen.add(q); list.push(q); } } for (const q of list) done.add(q); return K.section(list.map(q => { const r = [0, 1, 2].map(j => at(tri[q * 3 + j])); return way > 0 ? r : r.reverse(); })); };
    const both = side(f, 1).intersect(side(g, -1)); if (both.isEmpty() || both.area() < 0.02) continue; cuts.push(both.extrude(0.08).translate([0, 0, -0.04]).transform([...u, 0, ...v, 0, ...n, 0, pos[o], pos[o + 1], pos[o + 2], 1]));
  }
  return cuts.length ? solid.subtract(K.Manifold.union(cuts)) : solid;
}

/** A model that is drawn as closed bodies is joined as it is, so all its edges stay exact; only what the grid has added to it (thin parts, rooms, feet) comes from there. P in mm. */
function joined(K, P, T, { of, count, open }, extra, base, floor) {
  const list = Array.from({ length: count }, () => []); for (let i = 0; i < of.length; i++) if (!open[of[i]]) list[of[i]].push(i); const solids = extra ? [extra] : [], to = new Int32Array(P.length / 3).fill(-1);
  for (const q of list) if (q.length) { const pos = [], used = [], tri = new Uint32Array(q.length * 3); q.forEach((t, i) => { for (let k = 0; k < 3; k++) { const v = T[t * 3 + k]; if (to[v] < 0) { to[v] = used.length; used.push(v); pos.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); } tri[i * 3 + k] = to[v]; } }); for (const v of used) to[v] = -1; const s = K.solid(new Float32Array(pos), tri), v = s.volume(); if (v < 0) { for (let i = 0; i < tri.length; i += 3) { const a = tri[i]; tri[i] = tri[i + 1]; tri[i + 1] = a; } solids.push(K.solid(new Float32Array(pos), tri)); } else if (v > 0) solids.push(s); }
  let s = K.Manifold.union(solids); const foot = s.slice(base); s = K.Manifold.union([s.trimByPlane([0, 0, 1], base), foot.extrude(base - floor).translate([0, 0, floor])]);
  // hollows are bodies inside out, and what does not reach the ground is loose
  const parts = s.decompose().filter(p => p.volume() > 0 && p.boundingBox().min[2] < floor + 0.01); return parts.length ? K.Manifold.union(parts) : null;
}

/** A mesh without closed hollows, without what hangs in the air and without slivers that stand alone. */
function whole({ pos, tri }, floor, thin) {
  const { of, count } = shells(pos.length / 3, tri); if (count < 2) return { pos, tri }; const v = new Float64Array(count), z = new Float32Array(count).fill(Infinity), top = new Float32Array(count).fill(-Infinity);
  for (let i = 0; i < tri.length; i += 3) { const a = tri[i] * 3, b = tri[i + 1] * 3, c = tri[i + 2] * 3, s = of[i / 3]; v[s] += pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1]) + pos[a + 1] * (pos[b + 2] * pos[c] - pos[b] * pos[c + 2]) + pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c]); z[s] = Math.min(z[s], pos[a + 2], pos[b + 2], pos[c + 2]); top[s] = Math.max(top[s], pos[a + 2], pos[b + 2], pos[c + 2]); }
  return { pos, tri: tri.filter((_, i) => { const s = of[i / 3 | 0]; return v[s] / 6 > (top[s] - z[s]) * thin * thin * 1.5 && z[s] < floor + 0.01; }) };
}

const made = new WeakMap();      // what was made of a model last, for the next change of the map
/**
 * A model that fitModel() has set in its place as solids of the printer: closed, nothing thinner than `thin` mm, no loose pieces, no rooms inside. Gives [{ pos, tri }] in mm of the print
 * (x east, y north, z up, 0, 0, 0 stays where it is in the model) or null, then `why` says why.
 * mm: millimetres per metre sideways, up: the same in height, floor: how deep the walls go straight down below the ground, clip: an outline in mm that nothing may cross.
 */
export function printable(K, model, { mm, up = mm, thin = 0.42, floor = -1, clip = null, most = thin < 0.25 ? 250000 : 60000 } = {}) {
  why = ''; try {
    const key = [mm, up, thin, floor, most, JSON.stringify(clip)].join(), old = made.get(model.pos); if (old?.key === key) return old.list;
    const T = model.tri.slice(), H = shells(model.pos.length / 3, T); let n = 0; for (const s of H.of) n += H.open[s] ? 0 : 1;
    const o = { mm, up, thin, floor: -Math.abs(floor), edge: ringsOf(clip), outline: ringsOf(model.clip).map(r => r.map(p => [p[0] * mm, p[1] * mm])), most }; o.exact = !o.outline.length && H.count < 4000 && n > H.of.length * 0.9;
    const exact = () => { try { return solid(K, model, T, H, o); } catch { return null; } }, plain = () => { try { return asDrawn(K, model, T, H, o); } catch { return null; } }, s = K.sync(() => model.clean && !o.outline.length && !o.edge.length && plain() || o.exact && exact() || solid(K, model, T, H, { ...o, exact: false })), list = s && [s]; made.set(model.pos, { key, list }); return list;
  } catch (e) { return no(`This model cannot be made solid (${e.message}).`); }
}

/** Bodies that were drawn for the printer already (planes.js) only have to be joined and set on the floor. */
function asDrawn(K, model, T, H, { mm, up, floor, most }) {
  const P = new Float32Array(model.pos.length); for (let i = 0; i < P.length; i++) P[i] = model.pos[i] * (i % 3 === 2 ? up : mm); const s = joined(K, P, T, H, null, Math.max(floor, (model.low || 0) * up) + 0.25 * up, floor); if (!s || !s.numTri()) return null;
  const g = K.mesh(s), f = fewer(g.pos, g.tri, 0.006, most); for (let i = 2; i < f.pos.length; i += 3) if (f.pos[i] < floor + 0.02) f.pos[i] = floor; K.solid(f.pos, f.tri); return f;
}

function solid(K, model, T, H, { mm, up, thin, floor, edge, outline, most, exact }) {
  const M = model.pos, P = new Float32Array(M.length), b = [Infinity, Infinity, -Infinity, -Infinity, -Infinity], low = Math.max(floor, (model.low || 0) * up);
  for (const i of T) { const x = M[i * 3] * mm, y = M[i * 3 + 1] * mm, z = M[i * 3 + 2] * up; if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; if (z > b[4]) b[4] = z; }
  for (const [rings, more] of [[outline, 1.5 * mm], [edge, 0]]) if (rings.length) for (const k of [0, 1]) { let u = Infinity, v = -Infinity; for (const p of rings.flat()) { u = Math.min(u, p[k]); v = Math.max(v, p[k]); } b[k] = Math.max(b[k], u - more); b[k + 2] = Math.min(b[k + 2], v + more); } if (!(b[2] > b[0] && b[3] > b[1] && b[4] > floor)) return no('There is nothing of this model above the ground.');
  // as fine as the printer can show, as long as the grid does not get too big
  const V = (b[2] - b[0]) * (b[3] - b[1]) * (b[4] - floor); let r = Math.max(thin / 6, Math.cbrt(V / CELLS * 5)); if (!exact && r > thin / 2) r = Math.max(thin / 2, Math.cbrt(V / CELLS)); const ball = Math.max(1, Math.min(16, Math.round(mm / r)));
  const o = [b[0] - (ball + 2.37) * r, b[1] - (ball + 2.41) * r, floor - 0.5 * r], G = { n: [Math.ceil(((b[2] - o[0]) / r + ball + 3) / 32) * 32, Math.ceil((b[3] - o[1]) / r) + ball + 3, Math.ceil((b[4] - o[2]) / r) + ball + 3] }, [nx, ny, nz] = G.n, A = nx * ny; if (A * nz > CELLS * 3) return no('This model is too long for its size.');
  /** From which to which point the four rows around a cell are not empty. */
  G.span = (j, k) => { const s = G.ends; let a = nx, z = -1; for (let d = 0; d < 4; d++) { const jj = j + (d & 1), kk = k + (d >> 1); if (jj >= ny || kk >= nz) continue; const i = (kk * ny + jj) * 2; if (s[i] < a) a = s[i]; if (s[i + 1] > z) z = s[i + 1]; } return z < 0 ? [0, -1] : [Math.max(0, a - 1), Math.min(nx - 1, z + 1)]; };
  const measure = S => { const s = G.ends = new Int32Array(ny * nz * 2); for (let i = 0; i < ny * nz; i++) { let a = 0, z = nx - 1; const q = i * nx; while (a < nx && !S[q + a]) a++; while (z >= a && !S[q + z]) z--; s[i * 2] = a; s[i * 2 + 1] = a < nx ? z : -1; } };
  const even = f => { const p = f.pos; for (let i = 2; i < p.length; i += 3) if (p[i] < floor + 0.02) p[i] = floor; return f; };
  const back = p => { for (let i = 0; i < p.length; i += 3) { p[i] = p[i] * r + o[0]; p[i + 1] = p[i + 1] * r + o[1]; p[i + 2] = p[i + 2] < 1 ? floor : p[i + 2] * r + o[2]; } return p; };
  for (let i = 0; i < P.length; i++) P[i] = (M[i] * (i % 3 === 2 ? up : mm) - o[i % 3]) / r; let N = normals(P, T); const L = [0, 1, 2].map(k => pierce(P, T, N, k, G)), base = Math.max(1, Math.min(nz - 3, Math.ceil((low + 0.25 * up - o[2]) / r))), m = Math.max(1, Math.round(thin / r)); const kind = turnOut(P, T, N, L, H, base + nz * 0.1);
  // below the ground the walls go straight down to the floor; outside of the cut there is nothing
  const S = inside(G, L, H.of, kind); const lines = rs => rs.map(q => q.map(p => [(p[0] - o[0]) / r, (p[1] - o[1]) / r])), cutOut = lines(outline), cutEdge = lines(edge), within = outline.length ? trim(G, S, L, cutOut, mm / r, base, model.bare) : null; if (within) closeGaps(G, S, within, base); if (!exact || m > 1) { sheets(G, S, L, H.of, kind, base, within); rods(G, S, P, T, H.of, kind, base, within); }
  // what hangs only a little above the ground stands on it: many scans have a bottom that is not level
  for (let i = 0, reach = Math.min(nz - 1, base + Math.round((within ? 1.6 : 0.6) * mm / r)); i < A; i++) if (!S[base * A + i]) for (let k = base + 1; k <= reach; k++) if (S[k * A + i]) { while (--k >= base) S[k * A + i] = 3; break; }
  for (let k = 1; k < base; k++) S.copyWithin(k * A, base * A, (base + 1) * A);
  const was = exact && Bits.of(G.n, S, true); if (edge.length && !exact) { const e = new Uint8Array(A); fill(e, nx, ny, cutEdge.map(q => q.map(p => [p[0] + 0.5, p[1] + 0.5]))); for (let i = 0; i < A; i++) if (!e[i]) for (let q = i; q < S.length; q += A) S[q] = 0; }
  const B = Bits.of(G.n, S).layer(0, 0).layer(nz - 1, 0); fillRooms(B, ball); thicken(B, m); B.layer(0, 0); land(B, Math.max(30, (0.8 / r) ** 3));
  if (exact) {
    // only what is new, and a little of what it hangs on
    const X = B.copy().with(was, (x, y) => x & ~y), all = B.many, more = X.many; if (more > all * 0.25) return null; let extra = null;
    if (more) { X.both(2).with(B, (x, y) => x & y).bytes(S); measure(S); neatly(G, S); measure(S); const s = skin(G, S, L, N, null, base), f = fewer(back(s.pos), s.tri, r * 0.2); extra = K.solid(f.pos, f.tri); }
    for (let i = 0; i < P.length; i++) P[i] = M[i] * (i % 3 === 2 ? up : mm); let p = P, q = T, h = H; if (T.length > 4e5) { ({ pos: p, tri: q } = fewer(P, T, 0.008)); h = shells(p.length / 3, q); } let s = joined(K, p, q, h, extra, base * r + o[2], floor); if (s) s = sheetless(K, s); if (s && edge.length) s = s.intersect(K.section(edge.map(q => ringArea(q) < 0 ? q.slice().reverse() : q)).extrude(b[4] - floor + 2).translate([0, 0, floor - 1])); if (!s || !s.numTri()) return null; let g = K.mesh(s); g = slimmer(K, g, Math.min(0.12, thin / 2)) || g; const f = even(fewer(g.pos, g.tri, 0.01, most)); K.solid(f.pos, f.tri); return f;
  }
  B.bytes(S); measure(S); neatly(G, S); measure(S); const all = [...cutOut, ...cutEdge]; let W = null; if (all.length) { const w = cutWalls(G, all, T.length / 3), n = new Float32Array(N.length + w.more.length); n.set(N); n.set(w.more, N.length); N = n; W = w.W; }
  const s = skin(G, S, L, N, W, base); if (!s.tri.length) return no('Nothing of this model is big enough to be printed.');
  const { pos, tri } = whole({ pos: back(s.pos), tri: s.tri }, floor, thin); if (!tri.length) return no('Nothing of this model is big enough to be printed.'); const f = even(fewer(pos, tri, Math.max(0.012, r * 0.1), most)); K.solid(f.pos, f.tri); return f;
}
