// What the engine needs from Node: reading its own files and writing pictures.
import { deflateSync, crc32 } from 'node:zlib';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { decodeImage } from './images.js';

export function encodePng(w, h, px) {
  const n = px.length / w / h, raw = Buffer.alloc((w * n + 1) * h); // 3 values per pixel, or 4 with transparency
  for (let y = 0; y < h; y++) Buffer.from(px.buffer, px.byteOffset + y * w * n, w * n).copy(raw, y * (w * n + 1) + 1);
  const chunk = (t, d) => { const b = Buffer.alloc(d.length + 12); b.writeUInt32BE(d.length); b.write(t, 4, 'latin1'); d.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + d.length)), 8 + d.length); return b; };
  const head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = n === 4 ? 6 : 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 7 })), chunk('IEND', Buffer.alloc(0))]);
}

const ZIG = [0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28, 35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63];
const LUMA = [16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62, 18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99], CHROMA = [17, 18, 24, 47, 18, 21, 26, 66, 24, 26, 56, 99, 47, 66, 99, 99];
const COS = Array.from({ length: 64 }, (_, i) => Math.cos(((i >> 3) * 2 + 1) * (i & 7) * Math.PI / 16) * ((i & 7) ? 0.5 : Math.SQRT1_2 / 2));
/** A small JPEG (4:4:4), so pictures for Claude stay light. The code tables are fitted to the picture. */
export function encodeJpeg(w, h, rgb, quality = 84) {
  const k = quality < 50 ? 5000 / quality : 200 - quality * 2, scale = t => t.map(v => Math.max(1, Math.min(255, Math.floor((v * k + 50) / 100)))), Q = [scale(LUMA), scale(Array.from({ length: 64 }, (_, i) => (i >> 3) < 4 && (i & 7) < 4 ? CHROMA[(i >> 3) * 4 + (i & 7)] : 99))];
  const size = v => 32 - Math.clz32(Math.abs(v)), codes = [], freq = [0, 1, 2, 3].map(() => new Uint32Array(257)), px = new Float32Array(64), tmp = new Float32Array(64), last = [0, 0, 0], emit = (t, sym, bits, n) => { freq[t][sym]++; codes.push(t << 8 | sym, n, bits); };
  for (let by = 0; by < h; by += 8) for (let bx = 0; bx < w; bx += 8) for (let c = 0; c < 3; c++) {
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const o = (Math.min(h - 1, by + j) * w + Math.min(w - 1, bx + i)) * 3, r = rgb[o], g = rgb[o + 1], b = rgb[o + 2]; px[j * 8 + i] = c === 0 ? 0.299 * r + 0.587 * g + 0.114 * b - 128 : c === 1 ? -0.168736 * r - 0.331264 * g + 0.5 * b : 0.5 * r - 0.418688 * g - 0.081312 * b; }
    for (let j = 0; j < 8; j++) for (let u = 0; u < 8; u++) { let s = 0; for (let i = 0; i < 8; i++) s += px[j * 8 + i] * COS[i * 8 + u]; tmp[j * 8 + u] = s; }
    const q = Q[c ? 1 : 0], z = new Int32Array(64); for (let n = 0; n < 64; n++) { const p = ZIG[n], v = p >> 3, u = p & 7; let s = 0; for (let j = 0; j < 8; j++) s += tmp[j * 8 + u] * COS[j * 8 + v]; z[n] = Math.round(s / q[p]); }
    const put = (t, run, v) => { const n = size(v); emit(t, run << 4 | n, v < 0 ? v + (1 << n) - 1 : v, n); }, dc = c ? 1 : 0; put(dc, 0, z[0] - last[c]); last[c] = z[0];
    let run = 0, end = 63; while (end && !z[end]) end--; for (let n = 1; n <= end; n++) { if (!z[n]) { run++; continue; } while (run > 15) { emit(2 + dc, 0xf0, 0, 0); run -= 16; } put(2 + dc, run, z[n]); run = 0; } if (end < 63) emit(2 + dc, 0, 0, 0);
  }
  // Huffman tables as in the standard: at most 16 bits, no code of ones only
  const table = f => { f[256] = 1; const n = f.slice(), len = new Uint8Array(257), next = new Int32Array(257).fill(-1); for (;;) { let a = -1, b = -1; for (let i = 0; i < 257; i++) if (n[i]) { if (a < 0 || n[i] <= n[a]) { b = a; a = i; } else if (b < 0 || n[i] <= n[b]) b = i; } if (b < 0) break; n[a] += n[b]; n[b] = 0; for (len[a]++; next[a] >= 0; len[a]++) a = next[a]; next[a] = b; for (len[b]++; next[b] >= 0; len[b]++) b = next[b]; }
    const bits = new Uint32Array(64); for (const l of len) if (l) bits[l]++; for (let i = 63; i > 16; i--) while (bits[i]) { let j = i - 2; while (!bits[j]) j--; bits[i] -= 2; bits[i - 1]++; bits[j + 1] += 2; bits[j]--; } let top = 16; while (!bits[top]) top--; bits[top]--;
    const order = Array.from({ length: 256 }, (_, i) => i).filter(i => len[i]).sort((a, b) => len[a] - len[b] || a - b), code = [], L = []; let c = 0, at = 0; for (let l = 1; l <= 16; l++) { for (let i = 0; i < bits[l]; i++) { code[order[at]] = c++; L[order[at++]] = l; } c <<= 1; } return { bits: [...bits.slice(1, 17)], order, code, L }; };
  const T = freq.map(table), out = [], seg = (m, ...d) => { const b = d.flat(); out.push(0xff, m, b.length + 2 >> 8, b.length + 2 & 255, ...b); }, zig = t => ZIG.map(i => t[i]);
  out.push(0xff, 0xd8); seg(0xe0, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0); seg(0xdb, 0, zig(Q[0])); seg(0xdb, 1, zig(Q[1])); seg(0xc0, 8, h >> 8, h & 255, w >> 8, w & 255, 3, 1, 0x11, 0, 2, 0x11, 1, 3, 0x11, 1); T.forEach((t, i) => seg(0xc4, (i > 1 ? 16 : 0) | (i & 1), t.bits, t.order)); seg(0xda, 3, 1, 0, 2, 0x11, 3, 0x11, 0, 63, 0);
  const body = Buffer.alloc(codes.length * 3 + 64); let at = 0, acc = 0, have = 0; const write = (v, n) => { while (n > 0) { const m = Math.min(n, 8 - have); acc = acc << m | v >> n - m & (1 << m) - 1; have += m; n -= m; if (have === 8) { body[at++] = acc; if (acc === 255) body[at++] = 0; acc = have = 0; } } };
  for (let i = 0; i < codes.length; i += 3) { const t = T[codes[i] >> 8], s = codes[i] & 255; write(t.code[s], t.L[s]); write(codes[i + 2], codes[i + 1]); } if (have) write(127, 8 - have);
  return Buffer.concat([Buffer.from(out), body.subarray(0, at), Buffer.from([0xff, 0xd9])]);
}

const root = new URL('../../', import.meta.url);
export const readAsset = async path => new Uint8Array(await readFile(fileURLToPath(new URL(path, root))));
export const platform = { decodeImage, readAsset, fine: true };
