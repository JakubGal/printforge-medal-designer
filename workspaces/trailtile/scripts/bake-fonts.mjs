// Turns open fonts into small outline files for the engine, with one or two extra numbers per letter: how wide a line may be (as a share of
// the letter height) before the letter stops being readable, as it is (k) and drawn a little wider (w, only where that helps: M, W, N, 4), and
// with the distances between certain letters that the designers of the font chose (kern). Run only to add a font:
//   node scripts/bake-fonts.mjs <node_modules folder> [font id]
import { readFile, writeFile } from 'node:fs/promises';
import { inflateSync } from 'node:zlib';
import { fill, distance2, pieces } from '../src/core/raster.js';
const NM = process.argv[2], only = process.argv[3];
const opentype = await import('file:///' + NM.replaceAll('\\', '/') + '/opentype.js/dist/opentype.mjs');
const parse = opentype.parse || opentype.default.parse;
const FONTS = [
  ['clear', 'Clear', 'open-sans', 700, ['latin', 'latin-ext', 'cyrillic', 'greek']],
  ['sign', 'Signpost', 'fira-sans-condensed', 700, ['latin', 'latin-ext', 'cyrillic', 'greek']],
  ['round', 'Rounded', 'nunito', 800, ['latin', 'latin-ext', 'cyrillic']],
  ['slab', 'Slab', 'zilla-slab', 700, ['latin', 'latin-ext']],
  ['bib', 'Race bib', 'saira-semi-condensed', 700, ['latin', 'latin-ext']],
];
const CHARS = [];
for (const [a, b] of [[0x21, 0x7e], [0xa1, 0x17f], [0x218, 0x21b], [0x386, 0x3ce], [0x400, 0x45f], [0x490, 0x491], [0x1e80, 0x1e85], [0x1e9e, 0x1e9e]]) for (let c = a; c <= b; c++) CHARS.push(String.fromCodePoint(c));
CHARS.push('–', '—', '‘', '’', '“', '”', '„', '•', '…', '→', '↑', '′', '″', ' ');

const flat = (cmds, sc) => {                                     // outline -> rings, curves split finely
  const rings = []; let r = null, x = 0, y = 0;                  // split so finely that no point is off by more than 0.3% of the height
  const steps = (...d) => Math.max(1, Math.ceil(Math.sqrt(Math.max(...d) * sc / 0.012)));
  for (const c of cmds) {
    if (c.type === 'M') { r = [[c.x * sc, -c.y * sc]]; rings.push(r); } else if (c.type === 'L') r.push([c.x * sc, -c.y * sc]);
    else if (c.type === 'Q') for (let i = 1, N = steps(Math.hypot(x - 2 * c.x1 + c.x, y - 2 * c.y1 + c.y)); i <= N; i++) { const t = i / N, u = 1 - t; r.push([(u * u * x + 2 * u * t * c.x1 + t * t * c.x) * sc, -(u * u * y + 2 * u * t * c.y1 + t * t * c.y) * sc]); }
    else if (c.type === 'C') for (let i = 1, N = steps(3 * Math.hypot(x - 2 * c.x1 + c.x2, y - 2 * c.y1 + c.y2), 3 * Math.hypot(c.x1 - 2 * c.x2 + c.x, c.y1 - 2 * c.y2 + c.y)); i <= N; i++) { const t = i / N, u = 1 - t; r.push([(u ** 3 * x + 3 * u * u * t * c.x1 + 3 * u * t * t * c.x2 + t ** 3 * c.x) * sc, -(u ** 3 * y + 3 * u * u * t * c.y1 + 3 * u * t * t * c.y2 + t ** 3 * c.y) * sc]); }
    if (c.type !== 'Z') { x = c.x; y = c.y; }
  }
  return rings.map(q => q.filter((p, i) => { const o = q[(i + q.length - 1) % q.length]; return Math.hypot(p[0] - o[0], p[1] - o[1]) > 1e-4; })).filter(q => q.length > 2);
};

/** Largest line width (share of cap height) at which strokes, holes and openings of a letter all survive. */
function keeps(rings) {
  const S = 150, pad = 30, xs = rings.flat().map(p => p[0]), ys = rings.flat().map(p => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys);
  const W = Math.ceil((Math.max(...xs) - x0) * S) + 2 * pad, H = Math.ceil((Math.max(...ys) - y0) * S) + 2 * pad, m = new Uint8Array(W * H);
  fill(m, W, H, rings.map(r => r.map(p => [(p[0] - x0) * S + pad, (p[1] - y0) * S + pad])));
  const dIn = distance2(W, H, i => !m[i]), dOut = distance2(W, H, i => m[i]), count = (t, v) => pieces(t, W, H, q => q === v).sizes.slice(1).filter(n => n > 12).length;
  const solids = count(m, 1), voids = count(m, 0), big = (t, lim) => Math.max(0, ...pieces(t, W, H).sizes.slice(1)) > lim * S * S;
  const bad = w => {
    const r = w * S / 2, r2 = r * r, er = new Uint8Array(W * H), di = new Uint8Array(W * H);
    for (let i = 0; i < m.length; i++) { er[i] = dIn[i] > r2 ? 1 : 0; di[i] = dOut[i] > r2 ? 1 : 0; }
    if (!er.includes(1)) return true;
    const a = distance2(W, H, i => er[i]), b = distance2(W, H, i => di[i]), op = new Uint8Array(W * H), cl = new Uint8Array(W * H), lost = new Uint8Array(W * H), shut = new Uint8Array(W * H);
    for (let i = 0; i < m.length; i++) { op[i] = a[i] <= r2 ? 1 : 0; cl[i] = b[i] <= r2 ? 0 : 1; lost[i] = m[i] && !op[i] ? 1 : 0; shut[i] = !m[i] && cl[i] ? 1 : 0; }
    return count(op, 1) !== solids || count(cl, 0) !== voids || big(lost, 0.012) || big(shut, 0.03);
  };
  let lo = 0.03, hi = 0.34; if (bad(lo)) return lo;
  for (let i = 0; i < 7; i++) { const w = (lo + hi) / 2; if (bad(w)) hi = w; else lo = w; }
  return Math.round(lo * 1000) / 1000;
}

/** The same distances worked out from the shapes, for a font whose file has none: two letters move together until the room between them is as big as between two H, but never so far that they would touch. */
function byEye(gl, chars) {
  const N = 34, y0 = -0.24, st = (1.04 - y0) / N, side = {}, T = 0.42;
  for (const c of chars) { const g = gl[c]; if (!g) continue; const l = new Array(N).fill(9), r = new Array(N).fill(9); for (const q of g.r) for (let i = 0, n = q.length; i < n; i += 2) { const [x1, a, x2, b] = [q[i], q[i + 1], q[(i + 2) % n], q[(i + 3) % n]].map(v => v / 1000), m = Math.max(1, Math.ceil(Math.abs(b - a) / st * 2)); for (let k = 0; k <= m; k++) { const x = x1 + (x2 - x1) * k / m, j = Math.floor((a + (b - a) * k / m - y0) / st); if (j >= 0 && j < N) { l[j] = Math.min(l[j], x); r[j] = Math.min(r[j], g.a / 1000 - x); } } } side[c] = { l, r }; }
  const lo = Math.floor(-y0 / st), hi = N - 2, mean = (a, b) => { let m = 0; for (let j = lo; j <= hi; j++) m += Math.min(T, side[a].r[j] + side[b].l[j]); return m / (hi - lo + 1); }, near = (a, b) => { let m = 9; for (let j = 0; j < N; j++) for (let d = -1; d <= 1; d++) m = Math.min(m, side[a].r[j] + (side[b].l[j + d] ?? 9)); return m; }, g0 = mean('H', 'H') * 1.12, least = near('H', 'H') * 0.62;
  return (a, b) => { if (!side[a] || !side[b]) return 0; const over = mean(a, b) - g0, k = over > 0 ? -Math.min(0.13, over * 0.8, near(a, b) - least) : 0, half = /\d/.test(a) && /\d/.test(b) ? 0.5 : 1; return k < -0.02 ? Math.round(k * half * 1000) : 0; };
}

/** The table of a font file that says which letters stand closer together (or further apart): (left glyph, right glyph) => units. */
function pairsOf(file) {
  const v = new DataView(file.buffer, file.byteOffset, file.byteLength); let D = null; for (let i = 0, p = 44; i < v.getUint16(12); i++, p += 20) if (file.toString('latin1', p, p + 4) === 'GPOS') { const o = v.getUint32(p + 4), l = v.getUint32(p + 8), raw = file.subarray(o, o + l), t = l < v.getUint32(p + 12) ? inflateSync(raw) : raw; D = new DataView(t.buffer, t.byteOffset, t.byteLength); }
  if (!D) return null; const u = o => D.getUint16(o), i16 = o => D.getInt16(o), tag = o => String.fromCharCode(...[0, 1, 2, 3].map(i => D.getUint8(o + i))), F = u(6), L = u(8), use = new Set();
  for (let i = 0; i < u(F); i++) if (tag(F + 2 + i * 6) === 'kern') { const o = F + u(F + 2 + i * 6 + 4); for (let k = 0; k < u(o + 2); k++) use.add(u(o + 4 + k * 2)); }
  const cover = (o, g) => { if (u(o) === 1) { for (let i = 0; i < u(o + 2); i++) if (u(o + 4 + i * 2) === g) return i; return -1; } for (let i = 0, p = o + 4; i < u(o + 2); i++, p += 6) if (g >= u(p) && g <= u(p + 2)) return u(p + 4) + g - u(p); return -1; };
  const cls = (o, g) => { if (u(o) === 1) { const s = u(o + 2); return g >= s && g < s + u(o + 4) ? u(o + 6 + (g - s) * 2) : 0; } for (let i = 0, p = o + 4; i < u(o + 2); i++, p += 6) if (g >= u(p) && g <= u(p + 2)) return u(p + 4); return 0; };
  const bits = n => { let c = 0; for (; n; n >>= 1) c += n & 1; return c; }, subs = [...use].sort((a, b) => a - b).map(k => { const o = L + u(L + 2 + k * 2), type = u(o), l = []; for (let i = 0; i < u(o + 4); i++) { let q = o + u(o + 6 + i * 2), t = type; if (t === 9) { t = u(q + 2); q += D.getUint32(q + 4); } if (t === 2) l.push(q); } return l; });
  return (a, b) => { let sum = 0; for (const l of subs) for (const q of l) {
    const c = cover(q + u(q + 2), a); if (c < 0) continue; const f1 = u(q + 4), n1 = bits(f1), n2 = bits(u(q + 6)), at = bits(f1 & 3) * 2, has = f1 & 4;
    if (u(q) === 1) { const p = q + u(q + 10 + c * 2), z = 2 + (n1 + n2) * 2; let hit = false; for (let i = 0; i < u(p); i++) if (u(p + 2 + i * z) === b) { sum += has ? i16(p + 2 + i * z + 2 + at) : 0; hit = true; break; } if (hit) break; }
    else { const k = cls(q + u(q + 8), a) * u(q + 14) + cls(q + u(q + 10), b); sum += has ? i16(q + 16 + k * (n1 + n2) * 2 + at) : 0; break; }
  } return sum; };
}

/** The glyph of a letter; digits that all stand on the line, where a font hides them behind old-style ones. */
const glyph = (f, ch) => { const i = /\d/.test(ch) ? f.nameToGlyphIndex(`uni${ch.codePointAt(0).toString(16).padStart(4, '0').toUpperCase()}.pnum_lnum`) : 0; return i > 0 ? f.glyphs.get(i) : f.charToGlyph(ch); };
const WIDER = 1.12, KERN = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.,:;-/&()'];
const base = ch => { const d = ch.normalize('NFD'); return d.length > 1 ? d[0] : ch; };
for (const [id, label, pkg, wt, subs] of FONTS) {
  if (only && only !== id) continue;
  const fonts = []; let first = null;
  for (const s of subs) try { const b = await readFile(`${NM}/@fontsource/${pkg}/files/${pkg}-${s}-${wt}-normal.woff`); first ||= b; fonts.push(parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))); } catch { console.log(id, 'has no', s); }
  const H = fonts[0].charToGlyph('H').getPath(0, 0, fonts[0].unitsPerEm).getBoundingBox(), cap = -H.y1, out = { id, label, css: pkg, weight: wt, glyphs: {} }, K = {};
  for (const ch of CHARS) {
    const f = fonts.find(q => q.charToGlyphIndex(ch) > 0); if (!f) continue;
    const g = glyph(f, ch), rings = flat(g.getPath(0, 0, f.unitsPerEm).commands, 1 / cap), a = Math.round(g.advanceWidth / cap * 1000);
    if (!rings.length && ch.trim()) continue;
    const e = { a, r: rings.map(r => r.flatMap(p => [Math.round(p[0] * 1000), Math.round(p[1] * 1000)])) };
    const b = base(ch);
    if (rings.length && /[\p{L}\d]/u.test(ch)) { if (!(b in K)) { const fb = fonts.find(q => q.charToGlyphIndex(b) > 0) || f, r = flat(glyph(fb, b).getPath(0, 0, fb.unitsPerEm).commands, 1 / cap); K[b] = [keeps(r), keeps(r.map(q => q.map(p => [p[0] * WIDER, p[1]])))]; } e.k = K[b][0]; if (K[b][1] > e.k * 1.04) e.w = K[b][1]; }
    out.glyphs[ch] = e;
  }
  out.glyphs[' '] = { a: Math.round(fonts[0].charToGlyph(' ').advanceWidth / cap * 1000), r: [] };
  const near = pairsOf(first), eye = byEye(out.glyphs, KERN), pair = {}, num = ch => glyph(fonts[0], ch)?.index || 0, all = (get, least) => { for (const l of KERN) for (const r of KERN) { const v = get(l, r); if (Math.abs(v) >= least) pair[l + r] = v; } };
  if (near) all((l, r) => Math.round(near(num(l), num(r)) / cap * 1000), 6); if (!Object.keys(pair).length) all(eye, 6); out.kern = pair;
  await writeFile(new URL(`../assets/fonts/${id}.json`, import.meta.url), JSON.stringify(out));
  const caps = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'].map(c => [Math.max(...K[c]), c]).sort((p, q) => p[0] - q[0]);
  console.log(id, Object.keys(out.glyphs).length, 'letters | capitals and digits need', (0.8 / caps[0][0]).toFixed(2), 'mm height for 0.8 mm lines | tightest', caps.slice(0, 7).map(c => c[1] + ' ' + c[0]).join(', '), '| pairs', Object.keys(pair).length);
}

// The size of every letter and sign without its outline, so that the layout can tell at once how much room a text needs.
const lines = [];
for (const [id] of FONTS) {
  const { glyphs } = JSON.parse(await readFile(new URL(`../assets/fonts/${id}.json`, import.meta.url), 'utf8')), keep = Object.keys(glyphs).filter(c => c === base(c) && !/\u00ad/.test(c) && glyphs[c].a);
  lines.push(`  ${id}: [${JSON.stringify(keep.join(''))}, ${JSON.stringify(keep.map(c => Math.round(glyphs[c].a / 10)))}, ${JSON.stringify(keep.map(c => glyphs[c].k ? Math.ceil(101 / Math.max(glyphs[c].k, glyphs[c].w || 0)) : 0))}],`);
}
await writeFile(new URL('../src/core/letters.js', import.meta.url), `// Made by scripts/bake-fonts.mjs from assets/fonts: the letters, how wide each one is (in % of the height of a capital), and how high a capital
// has to be for this letter to print (in % of a mm for every mm of the thinnest line).
export const LETTERS = {\n${lines.join('\n')}\n};\n`);
