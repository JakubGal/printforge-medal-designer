// Reads the two picture formats height tiles come in (lossless WebP and PNG) straight from their bytes. Browsers may
// alter pixels read through a canvas a little, to protect privacy; for heights that would mean 256 m spikes.
import { unzlibSync } from '../../vendor/fflate.js';

/** bytes -> {width, height, data: RGBA} */
export async function decodeImage(b) {
  if (b[0] === 0x89 && b[1] === 0x50) return png(b);
  if (b[0] === 0x52 && b[8] === 0x57) return webp(b);
  throw new Error('unknown picture format');
}

function png(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), idat = []; let p = 8, w = 0, h = 0, type = 0;
  while (p < bytes.length) {
    const n = v.getUint32(p), t = String.fromCharCode(bytes[p + 4], bytes[p + 5], bytes[p + 6], bytes[p + 7]), d = bytes.subarray(p + 8, p + 8 + n);
    if (t === 'IHDR') { w = v.getUint32(p + 8); h = v.getUint32(p + 12); type = d[9]; if (d[8] !== 8 || d[12]) throw new Error('unsupported PNG'); }
    if (t === 'IDAT') idat.push(d); if (t === 'IEND') break; p += n + 12;
  }
  let size = 0; for (const d of idat) size += d.length; const z = new Uint8Array(size); size = 0; for (const d of idat) { z.set(d, size); size += d.length; }
  const ch = type === 6 ? 4 : type === 2 ? 3 : 1, raw = unzlibSync(z), st = w * ch, out = new Uint8Array(w * h * 4), cur = new Uint8Array(st), prev = new Uint8Array(st);
  for (let y = 0, q = 0; y < h; y++) {
    const f = raw[q++];
    for (let i = 0; i < st; i++) {
      const a = i >= ch ? cur[i - ch] : 0, u = prev[i], c = i >= ch ? prev[i - ch] : 0; let e = 0;
      if (f === 1) e = a; else if (f === 2) e = u; else if (f === 3) e = (a + u) >> 1; else if (f === 4) { const pa = Math.abs(u - c), pb = Math.abs(a - c), pc = Math.abs(a + u - 2 * c); e = pa <= pb && pa <= pc ? a : pb <= pc ? u : c; }
      cur[i] = raw[q++] + e;
    }
    for (let x = 0, o = y * w * 4; x < w; x++, o += 4) { const s = x * ch; out[o] = cur[s]; out[o + 1] = ch > 1 ? cur[s + 1] : cur[s]; out[o + 2] = ch > 1 ? cur[s + 2] : cur[s]; out[o + 3] = 255; }
    prev.set(cur);
  }
  return { width: w, height: h, data: out };
}

// ------------------------------------------------------------------ WebP, lossless (RFC 9649)
const ORDER = [17, 18, 0, 1, 2, 3, 4, 5, 16, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
const NEAR = [[0, 1], [1, 0], [1, 1], [-1, 1], [0, 2], [2, 0], [1, 2], [-1, 2], [2, 1], [-2, 1], [2, 2], [-2, 2], [0, 3], [3, 0], [1, 3], [-1, 3], [3, 1], [-3, 1], [2, 3], [-2, 3], [3, 2], [-3, 2], [0, 4], [4, 0], [1, 4], [-1, 4], [4, 1], [-4, 1], [3, 3], [-3, 3], [2, 4], [-2, 4], [4, 2], [-4, 2], [0, 5], [3, 4], [-3, 4], [4, 3], [-4, 3], [5, 0], [1, 5], [-1, 5], [5, 1], [-5, 1], [2, 5], [-2, 5], [5, 2], [-5, 2], [4, 4], [-4, 4], [3, 5], [-3, 5], [5, 3], [-5, 3], [0, 6], [6, 0], [1, 6], [-1, 6], [6, 1], [-6, 1], [2, 6], [-2, 6], [6, 2], [-6, 2], [4, 5], [-4, 5], [5, 4], [-5, 4], [3, 6], [-3, 6], [6, 3], [-6, 3], [0, 7], [7, 0], [1, 7], [-1, 7], [5, 5], [-5, 5], [7, 1], [-7, 1], [4, 6], [-4, 6], [6, 4], [-6, 4], [2, 7], [-2, 7], [7, 2], [-7, 2], [3, 7], [-3, 7], [7, 3], [-7, 3], [5, 6], [-5, 6], [6, 5], [-6, 5], [8, 0], [4, 7], [-4, 7], [7, 4], [-7, 4], [8, 1], [8, 2], [6, 6], [-6, 6], [8, 3], [5, 7], [-5, 7], [7, 5], [-7, 5], [8, 4], [6, 7], [-6, 7], [7, 6], [-7, 6], [8, 5], [7, 7], [-7, 7], [8, 6], [8, 7]];

class Bits {
  constructor(b, p) { this.b = b; this.p = p; this.v = 0; this.n = 0; }
  need() { while (this.n <= 24) { this.v |= (this.b[this.p++] || 0) << this.n; this.n += 8; } }
  read(k) { if (!k) return 0; if (k > 16) { const a = this.read(16); return a + this.read(k - 16) * 65536; } if (this.n < k) this.need(); const r = this.v & ((1 << k) - 1); this.v >>>= k; this.n -= k; return r; }
}
const ROOT = 8;
/** Canonical codes as a table of 2^8 entries plus small second tables: entry = symbol << 4 | bits. */
function table(len) {
  const count = new Uint16Array(16); let n = 0, only = 0; for (let i = 0; i < len.length; i++) if (len[i]) { count[len[i]]++; n++; only = i; }
  if (n < 2) return { one: n ? only : 0 };
  const next = new Uint32Array(17); for (let i = 1, c = 0; i < 16; i++) { c = (c + count[i - 1] * (i > 1)) << 1; next[i] = c; }
  const rev = (c, l) => { let r = 0; for (let i = 0; i < l; i++) { r = r << 1 | c & 1; c >>= 1; } return r; }, codes = [], sub = new Map();
  for (let i = 0; i < len.length; i++) if (len[i]) { const l = len[i], r = rev(next[l]++, l); codes.push([r, l, i]); if (l > ROOT) { const k = r & 255; sub.set(k, Math.max(sub.get(k) || 0, l - ROOT)); } }
  let size = 256; const at = new Map(); for (const [k, m] of sub) { at.set(k, [size, m]); size += 1 << m; }
  const t = new Uint32Array(size); for (const [k, [o, m]] of at) t[k] = (o << 8 | m << 4 | 15) >>> 0;
  for (const [r, l, s] of codes) { if (l <= ROOT) for (let i = r; i < 256; i += 1 << l) t[i] = s << 4 | l; else { const [o, m] = at.get(r & 255); for (let i = r >> ROOT; i < 1 << m; i += 1 << (l - ROOT)) t[o + i] = s << 4 | (l - ROOT); } }
  return { t };
}
function symbol(b, h) {
  if (h.t === undefined) return h.one; if (b.n < 16) b.need();
  let e = h.t[b.v & 255], l = e & 15;
  if (l === 15) { b.v >>>= ROOT; b.n -= ROOT; e = h.t[(e >>> 8) + (b.v & ((1 << (e >> 4 & 15)) - 1))]; l = e & 15; }
  b.v >>>= l; b.n -= l; return e >>> 4;
}
function codeOf(b, size) {
  const len = new Uint8Array(size);
  if (b.read(1)) { const two = b.read(1), s = b.read(b.read(1) ? 8 : 1); len[s] = 1; if (two) len[b.read(8)] = 1; return table(len); }
  const cl = new Uint8Array(19), n = 4 + b.read(4); for (let i = 0; i < n; i++) cl[ORDER[i]] = b.read(3);
  let max = size; if (b.read(1)) max = 2 + b.read(2 + 2 * b.read(3)); const h = table(cl); let prev = 8;
  for (let i = 0; i < size && max-- > 0;) { const s = symbol(b, h); if (s < 16) { len[i++] = s; if (s) prev = s; } else { const v = s === 16 ? prev : 0; let k = s === 16 ? 3 + b.read(2) : s === 17 ? 3 + b.read(3) : 11 + b.read(7); while (k-- && i < size) len[i++] = v; } }
  return table(len);
}
const prefix = (b, s) => { if (s < 4) return s + 1; const e = (s - 2) >> 1; return ((2 + (s & 1)) << e) + b.read(e) + 1; };

function pixels(b, w, h, main) {
  const bits = b.read(1) ? b.read(4) : 0, cache = bits ? new Uint32Array(1 << bits) : null; let meta = null, mb = 0, mw = 0, groups = 1;
  if (main && b.read(1)) { mb = b.read(3) + 2; mw = (w + (1 << mb) - 1) >> mb; meta = pixels(b, mw, (h + (1 << mb) - 1) >> mb, false); for (let i = 0; i < meta.length; i++) { meta[i] = meta[i] >>> 8 & 0xffff; if (meta[i] >= groups) groups = meta[i] + 1; } }
  const G = Array.from({ length: groups }, () => [codeOf(b, 280 + (cache ? cache.length : 0)), codeOf(b, 256), codeOf(b, 256), codeOf(b, 256), codeOf(b, 40)]), out = new Uint32Array(w * h), N = w * h; let g = G[0], seen = 0, x = 0, y = 0;
  const store = upto => { if (cache) for (; seen < upto; seen++) { const c = out[seen]; cache[Math.imul(0x1e35a7bd, c) >>> (32 - bits)] = c; } };
  for (let i = 0; i < N;) {
    if (meta) g = G[meta[(y >> mb) * mw + (x >> mb)]];
    const s = symbol(b, g[0]);
    if (s < 256) { const r = symbol(b, g[1]), bl = symbol(b, g[2]), a = symbol(b, g[3]); out[i++] = (a << 24 | r << 16 | s << 8 | bl) >>> 0; if (++x === w) { x = 0; y++; } }
    else if (s < 280) {
      const len = prefix(b, s - 256), dc = prefix(b, symbol(b, g[4])); let d = dc - 120; if (dc <= 120) { const [dx, dy] = NEAR[dc - 1]; d = Math.max(1, dx + dy * w); }
      for (let k = 0; k < len && i < N; k++, i++) out[i] = out[i - d]; x += len; while (x >= w) { x -= w; y++; }
    } else { store(i); out[i++] = cache[s - 280]; if (++x === w) { x = 0; y++; } }
  }
  return out;
}

const avg = (a, b) => ((a & b) + (((a ^ b) & 0xfefefefe) >>> 1)) >>> 0, plus = (a, b) => (((a & 0xff00ff00) >>> 0) + ((b & 0xff00ff00) >>> 0) & 0xff00ff00 | (a & 0x00ff00ff) + (b & 0x00ff00ff) & 0x00ff00ff) >>> 0;
const c8 = v => v < 0 ? 0 : v > 255 ? 255 : v;
function select(L, T, TL) { let p = 0; for (let k = 0; k < 32; k += 8) { const l = L >>> k & 255, t = T >>> k & 255, c = TL >>> k & 255; p += Math.abs(t - c) - Math.abs(l - c); } return p < 0 ? L : T; }
function clampAdd(a, b, c, half) { let r = 0; for (let k = 0; k < 32; k += 8) { const p = a >>> k & 255, q = b >>> k & 255, s = c >>> k & 255, v = half ? p + Math.trunc((p - s) / 2) : p + q - s; r = (r | c8(v) << k) >>> 0; } return r; }

function webp(f) {
  let p = 12; while (p < f.length && !(f[p] === 0x56 && f[p + 1] === 0x50 && f[p + 2] === 0x38 && f[p + 3] === 0x4c)) p += 8 + ((f[p + 4] | f[p + 5] << 8 | f[p + 6] << 16) + 1 & ~1);
  if (f[p + 8] !== 0x2f) throw new Error('unsupported WebP');
  const b = new Bits(f, p + 9), width = b.read(14) + 1, height = b.read(14) + 1; b.read(1); b.read(3); let w = width; const T = [];
  while (b.read(1)) {
    const type = b.read(2), t = { type, w };
    if (type < 2) { t.bits = b.read(3) + 2; t.bw = (w + (1 << t.bits) - 1) >> t.bits; t.data = pixels(b, t.bw, (height + (1 << t.bits) - 1) >> t.bits, false); }
    else if (type === 3) { const n = b.read(8) + 1; t.data = pixels(b, n, 1, false); for (let i = 1; i < n; i++) t.data[i] = plus(t.data[i], t.data[i - 1]); t.pack = n <= 2 ? 3 : n <= 4 ? 2 : n <= 16 ? 1 : 0; w = (w + (1 << t.pack) - 1) >> t.pack; }
    T.push(t);
  }
  let px = pixels(b, w, height, true);
  for (const t of T.reverse()) {
    w = t.w;
    if (t.type === 2) for (let i = 0; i < px.length; i++) { const c = px[i], g = c >>> 8 & 255; px[i] = ((c & 0xff00ff00) | ((c & 0x00ff00ff) + (g << 16 | g) & 0x00ff00ff)) >>> 0; }
    else if (t.type === 1) { const s8 = v => v << 24 >> 24; for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < w; x++, i++) { const m = t.data[(y >> t.bits) * t.bw + (x >> t.bits)], c = px[i], g = s8(c >>> 8 & 255); let r = c >>> 16 & 255, bl = c & 255; r = r + (s8(m & 255) * g >> 5) & 255; bl = bl + (s8(m >>> 8 & 255) * g >> 5) & 255; bl = bl + (s8(m >>> 16 & 255) * s8(r) >> 5) & 255; px[i] = ((c & 0xff00ff00) | r << 16 | bl) >>> 0; } }
    else if (t.type === 3) { const out = new Uint32Array(w * height), per = 1 << t.pack, bw = (w + per - 1) >> t.pack, bpp = 8 >> t.pack, mask = (1 << bpp) - 1; for (let y = 0; y < height; y++) for (let x = 0; x < w; x++) { const v = px[y * bw + (x >> t.pack)] >>> 8 & 255; out[y * w + x] = t.data[v >> (x & per - 1) * bpp & mask] || 0; } px = out; }
    else for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < w; x++, i++) {
      let q; if (!i) q = 0xff000000; else if (!y) q = px[i - 1]; else if (!x) q = px[i - w]; else {
        const L = px[i - 1], U = px[i - w], UR = px[i - w + 1], UL = px[i - w - 1];
        switch (t.data[(y >> t.bits) * t.bw + (x >> t.bits)] >>> 8 & 15) {
          case 1: q = L; break; case 2: q = U; break; case 3: q = UR; break; case 4: q = UL; break; case 5: q = avg(avg(L, UR), U); break; case 6: q = avg(L, UL); break; case 7: q = avg(L, U); break; case 8: q = avg(UL, U); break; case 9: q = avg(U, UR); break;
          case 10: q = avg(avg(L, UL), avg(U, UR)); break; case 11: q = select(L, U, UL); break; case 12: q = clampAdd(L, U, UL, false); break; case 13: q = clampAdd(avg(L, U), 0, UL, true); break; default: q = 0xff000000;
        }
      }
      px[i] = plus(px[i], q);
    }
  }
  const data = new Uint8Array(width * height * 4); for (let i = 0, o = 0; i < px.length; i++, o += 4) { const c = px[i]; data[o] = c >>> 16; data[o + 1] = c >>> 8; data[o + 2] = c; data[o + 3] = c >>> 24; }
  return { width, height, data };
}
