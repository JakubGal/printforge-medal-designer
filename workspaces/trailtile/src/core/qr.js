// A QR code for an address, so that a phone can open what a computer shows (ISO/IEC 18004, bytes, error level L, up to 271 letters).
const EXP = [], LOG = []; for (let i = 0, x = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x = x << 1 ^ (x > 127 ? 0x11d : 0); }
// for the sizes 1 to 10: how many bytes for errors every block has, and how many bytes of data the blocks hold
const SIZES = [[7, 19], [10, 34], [15, 55], [20, 80], [26, 108], [18, 68, 68], [20, 78, 78], [24, 97, 97], [30, 116, 116], [18, 68, 68, 69, 69]];
const MASKS = [(r, c) => (r + c) % 2, r => r % 2, (r, c) => c % 3, (r, c) => (r + c) % 3, (r, c) => ((r >> 1) + Math.floor(c / 3)) % 2, (r, c) => r * c % 2 + r * c % 3, (r, c) => (r * c % 2 + r * c % 3) % 2, (r, c) => ((r + c) % 2 + r * c % 3) % 2];

/** The bytes that let a reader repair a block (Reed-Solomon). */
function repair(data, n) {
  let g = [1]; for (let i = 0; i < n; i++) { const h = [...g, 0]; for (let j = 0; j < g.length; j++) h[j + 1] ^= EXP[LOG[g[j]] + i]; g = h; }
  const out = [...data, ...new Array(n).fill(0)]; for (let i = 0; i < data.length; i++) { const f = out[i]; if (f) for (let j = 0; j < g.length; j++) if (g[j]) out[i + j] ^= EXP[LOG[g[j]] + LOG[f]]; } return out.slice(data.length);
}
/** Extra bits that protect the few numbers about the code itself. */
const guard = (v, bits, poly) => { let r = v << bits; for (let i = 31 - Math.clz32(r); i >= bits; i = 31 - Math.clz32(r)) r ^= poly << (i - bits); return v << bits | r; };

/** Rows of true (dark) and false, without the empty edge of four squares that every code needs around it. null when the text is too long. */
export function qr(text) {
  const bytes = new TextEncoder().encode(text), v = 1 + SIZES.findIndex(([, ...b], i) => b.reduce((s, n) => s + n, 0) * 8 >= 4 + (i < 9 ? 8 : 16) + bytes.length * 8); if (!v) return null;
  const [n, ...sizes] = SIZES[v - 1], room = sizes.reduce((s, q) => s + q, 0), bits = [], put = (x, k) => { for (let i = k - 1; i >= 0; i--) bits.push(x >> i & 1); };
  put(4, 4); put(bytes.length, v < 10 ? 8 : 16); for (const b of bytes) put(b, 8); put(0, Math.min(4, room * 8 - bits.length)); while (bits.length % 8) bits.push(0); for (let i = 0; bits.length < room * 8; i++) put(i % 2 ? 17 : 236, 8);
  const data = Array.from({ length: room }, (_, i) => bits.slice(i * 8, i * 8 + 8).reduce((s, b) => s * 2 + b, 0)), blocks = []; let at = 0; for (const q of sizes) blocks.push(data.slice(at, at += q)); const extra = blocks.map(b => repair(b, n)), all = [];
  for (let i = 0; i < Math.max(...sizes); i++) for (const b of blocks) if (i < b.length) all.push(b[i]); for (let i = 0; i < n; i++) for (const b of extra) all.push(b[i]);

  const S = 17 + 4 * v, dark = Array.from({ length: S }, () => new Array(S).fill(false)), fixed = dark.map(r => r.slice()), set = (r, c, on) => { if (r >= 0 && c >= 0 && r < S && c < S) { dark[r][c] = !!on; fixed[r][c] = true; } };
  for (let i = 0; i < S; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [r, c] of [[3, 3], [3, S - 4], [S - 4, 3]]) for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const d = Math.max(Math.abs(i), Math.abs(j)); set(r + i, c + j, d !== 2 && d !== 4); }
  const eyes = v < 2 ? [] : v < 7 ? [6, S - 7] : [6, S / 2 - 0.5, S - 7]; for (const r of eyes) for (const c of eyes) if (!(r === 6 && c === 6) && !(r === 6 && c === S - 7) && !(r === S - 7 && c === 6)) for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) set(r + i, c + j, Math.max(Math.abs(i), Math.abs(j)) !== 1);
  if (v > 6) { const w = guard(v, 12, 0x1f25); for (let i = 0; i < 18; i++) { const a = S - 11 + i % 3, b = Math.floor(i / 3); set(a, b, w >> i & 1); set(b, a, w >> i & 1); } }
  const about = mask => { const w = guard(8 | mask, 10, 0x537) ^ 0x5412, b = i => w >> i & 1; for (let i = 0; i < 15; i++) { set(...(i < 6 ? [i, 8] : i < 8 ? [i + 1, 8] : i === 8 ? [8, 7] : [8, 14 - i]), b(i)); set(...(i < 8 ? [8, S - 1 - i] : [S - 15 + i, 8]), b(i)); } set(S - 8, 8, true); }; about(0);

  // the data runs up and down in pairs of columns, from the right to the left
  let k = 0; for (let c = S - 1; c > 0; c -= 2) { if (c === 6) c = 5; for (let i = 0; i < S; i++) for (let j = 0; j < 2; j++) { const r = (c + 1 & 2) === 0 ? S - 1 - i : i, x = c - j; if (!fixed[r][x]) { dark[r][x] = k < all.length * 8 && !!(all[k >> 3] >> (7 - k % 8) & 1); k++; } } }
  // one of eight patterns is laid over the data; the one with the fewest long lines, blocks and false eyes is the easiest to read
  let best = null; for (let m = 0; m < 8; m++) { about(m); const q = dark.map((row, r) => row.map((d, c) => d !== (!fixed[r][c] && MASKS[m](r, c) === 0))), f = faults(q); if (!best || f < best.f) best = { f, q }; } return best.q;
}
function faults(q) {
  const S = q.length; let f = 0, on = 0; const line = at => { let run = 0, s = ''; for (let i = 0; i < S; i++) { const d = at(i); s += d ? 1 : 0; run = i && d === at(i - 1) ? run + 1 : 1; if (run === 5) f += 3; else if (run > 5) f++; } for (let i = 0; i < S - 10; i++) { const p = s.slice(i, i + 11); if (p === '10111010000' || p === '00001011101') f += 40; } };
  for (let i = 0; i < S; i++) { line(j => q[i][j]); line(j => q[j][i]); for (let j = 0; j < S; j++) { if (q[i][j]) on++; if (i && j && q[i][j] === q[i - 1][j] && q[i][j] === q[i][j - 1] && q[i][j] === q[i - 1][j - 1]) f += 3; } } return f + 10 * Math.floor(Math.abs(on / S / S - 0.5) * 20);
}
