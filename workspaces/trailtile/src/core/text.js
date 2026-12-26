// Lettering that a nozzle can draw: every stroke, every hole and every gap is at least minW wide.
import { ringArea } from './geo.js';

const cache = new Map();
// Signs every font gets: a climb arrow and a wide space between two facts.
const SIGNS = { '↑': { a: 760, k: 0.2, r: [[250, 0, 450, 0, 450, 560, 640, 370, 740, 520, 350, 960, -40, 520, 60, 370, 250, 560]] }, '\u2003': { a: 1150, r: [] } };
export async function loadFont(id, readAsset) {
  if (!cache.has(id)) cache.set(id, (async () => {
    const f = JSON.parse(new TextDecoder().decode(await readAsset(`assets/fonts/${id}.json`)));
    f.shape = new Map(); Object.assign(f.glyphs, SIGNS); return f;
  })());
  return cache.get(id);
}

/** Letters a font lacks: without the accent, else left out. Every kind of space is a plain space (pasted texts and Slovak ones have non-breaking ones). */
const known = (font, ch) => ch in font.glyphs ? ch : (ch.normalize('NFD')[0] in font.glyphs ? ch.normalize('NFD')[0] : null);
export const printable = (font, s) => [...s.normalize('NFC').replace(/[^\S\t\n\r\u2003]/g, ' ').replace(/ {2,}/g, '\u2003').replace(/[\t\n\r]+/g, ' ')].map(c => known(font, c)).filter(c => c !== null).join('');

/** The letters of a text that a font does not have, each once. */
export const missing = (font, s) => [...new Set([...(s || '').normalize('NFC')].filter(c => !/[\s\p{M}\p{C}\p{Emoji_Modifier}]/u.test(c) && known(font, c) === null))].join('');

/** A letter at height 1: its body and, for accented letters, the marks that sit apart from it. */
function shape(font, ch) {
  let s = font.shape.get(ch); if (s) return s;
  const g = font.glyphs[ch], rings = g.r.map(r => { const o = []; for (let i = 0; i < r.length; i += 2) o.push([r[i] / 1000, r[i + 1] / 1000]); return o; });
  const big = rings.reduce((m, r) => Math.max(m, Math.abs(ringArea(r))), 0), dir = Math.sign(ringArea(rings.find(r => Math.abs(ringArea(r)) === big) || [[0, 0], [1, 0], [0, 1]]));
  if (dir < 0) rings.forEach(r => r.reverse());
  const accented = ch.normalize('NFD').length > 1, marks = accented ? rings.filter(r => ringArea(r) > 0 && ringArea(r) < 0.3 * big) : [];
  // a ring accent (ů, å) is an outline with a hole: the two stay together
  for (const m of marks) { const b = box([m]); m.hole = rings.find(r => { const q = box([r]); return ringArea(r) < 0 && q[0] > b[0] && q[1] > b[1] && q[2] < b[2] && q[3] < b[3]; }); }
  s = { a: g.a / 1000, k: g.k || 1, w: g.w || 0, body: rings.filter(r => !marks.includes(r) && !marks.some(m => m.hole === r)), marks };
  font.shape.set(ch, s); return s;
}

const segD2 = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy; let u = l ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l : 0; u = u < 0 ? 0 : u > 1 ? 1 : u; const x = p[0] - a[0] - u * dx, y = p[1] - a[1] - u * dy; return x * x + y * y; };
/** Gap between two sets of outlines (0 when an edge point of one lies on the other). most: a gap that is as wide as this need not be known any better, and that is a hundred times quicker for letters that are not close. */
export function gapOf(A, B, most = Infinity) {
  const a = box(A), b = box(B), off = (x0, x1, y0, y1, q) => { const x = Math.max(q[0] - x1, x0 - q[2], 0), y = Math.max(q[1] - y1, y0 - q[3], 0); return x * x + y * y; }; let d = most * most; if (off(a[0], a[2], a[1], a[3], b) >= d) return most;
  for (const [P, Q, k] of [[A, B, b], [B, A, a]]) for (const r of P) for (const p of r) { if (off(p[0], p[0], p[1], p[1], k) >= d) continue; for (const q of Q) for (let i = 0, j = q.length - 1; i < q.length; j = i++) { const e = segD2(p, q[j], q[i]); if (e < d) d = e; } }
  return d < most * most ? Math.sqrt(d) : most;
}
const move = (rings, x, y) => rings.map(r => r.map(p => [p[0] + x, p[1] + y]));
const scale = (rings, s) => rings.map(r => r.map(p => [p[0] * s, p[1] * s]));
const box = rings => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const r of rings) for (const p of r) { if (p[0] < a) a = p[0]; if (p[1] < b) b = p[1]; if (p[0] > c) c = p[0]; if (p[1] > d) d = p[1]; } return [a, b, c, d]; };
const circle = (x, y, r, n = 32) => Array.from({ length: n }, (_, i) => [x + r * Math.cos(i / n * 2 * Math.PI), y + r * Math.sin(i / n * 2 * Math.PI)]);
/** Thickness of a small mark: a dot's diameter or an accent's stroke. */
function thickness(r) {
  let P = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) P += Math.hypot(r[i][0] - r[j][0], r[i][1] - r[j][1]);
  const A = Math.abs(ringArea(r)), b = box([r]); return 4 * Math.PI * A / (P * P) > 0.76 ? Math.min(b[2] - b[0], b[3] - b[1]) : 2.15 * A / P;
}
/** Grows an outline outwards by d (small marks only, so a plain normal offset is enough). */
const grow = (r, d) => r.map((p, i) => {
  const a = r[(i + r.length - 1) % r.length], b = r[(i + 1) % r.length]; let n1 = [p[1] - a[1], a[0] - p[0]], n2 = [b[1] - p[1], p[0] - b[0]];
  const u = Math.hypot(...n1) || 1, v = Math.hypot(...n2) || 1; n1 = [n1[0] / u, n1[1] / u]; n2 = [n2[0] / v, n2[1] / v];
  const m = [n1[0] + n2[0], n1[1] + n2[1]], q = Math.max(0.35, (m[0] * m[0] + m[1] * m[1]) / 2); return [p[0] + m[0] * d / q, p[1] + m[1] * d / q];
});

/** Smallest letter height at which all letters of s survive lines of minW. A few letters (M, W, N, 4) are drawn wider when the text is that small. */
export const minCap = (font, s, minW) => Math.max(0, ...[...s].filter(c => c.trim() && font.glyphs[c]?.k).map(c => minW / Math.max(shape(font, c).k, shape(font, c).w))) * 1.01;
const WIDER = 1.12, plainOf = c => c && c.normalize('NFD')[0], tail = /[ďľťĽ]/;      // tail: letters whose accent stands beside them

/**
 * Sets one line of text. Letters are spaced until neighbours are minW apart; accents are thickened and lifted.
 * Returns {width, top, bottom, letters: [{ch, x, w, rings, word}]} with the baseline at y = 0 and the left edge at x = 0. `word` tells which letters belong together.
 */
export function setLine(font, s, cap, minW, track = 0) {
  let pen = 0, word = 0, prev = ''; const letters = [];
  for (const ch of printable(font, s)) {
    const g = shape(font, ch);
    if (!g.body.length) { pen += g.a * cap + track; letters.push(null); word++; prev = ''; continue; }
    const wide = g.w && cap < minW / g.k ? WIDER : 1, body = scale(g.body, cap).map(r => wide > 1 ? r.map(p => [p[0] * wide, p[1]]) : r); let extra = 0; if (prev && !tail.test(prev)) pen += (font.kern?.[plainOf(prev) + plainOf(ch)] || 0) / 1000 * cap; prev = ch; const marks = [], holes = [];
    for (const mark of g.marks) {
      let m = scale([mark], cap)[0].map(p => [p[0] + (wide - 1) * g.a / 2 * cap, p[1]]); const t = thickness(m);
      if (mark.hole) { const b = box([m]), h = box(scale([mark.hole], cap)), r = Math.max((h[2] - h[0]) / 2, minW * 0.42); holes.push([marks.length, r]); m = circle((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, Math.max((b[2] - b[0]) / 2, r + minW)); }
      else if (t < minW) m = grow(m, (minW - t) / 2 + 0.01);
      const b = box([m]); let dir = b[1] >= 0.6 * cap ? [0, 1] : b[3] <= 0.15 * cap ? [0, -1] : [1, 0];
      for (let i = 0; i < 40; i++) {
        const d = gapOf(body, [m], minW); if (d >= minW) break;
        const st = minW - d + 0.02, m2 = move([m], dir[0] * st, dir[1] * st)[0];
        if (!dir[0] && gapOf(body, [m2], d + 0.5 * st) < d + 0.5 * st) { dir = [1, 0]; continue; }
        m = m2; extra += dir[0] * st;
      }
      marks.push(m);
    }
    if (marks.length === 2) for (let i = 0; i < 10; i++) { const d = gapOf([marks[0]], [marks[1]], minW); if (d >= minW) break; const h = (minW - d) / 2 + 0.01, l = box([marks[0]])[0] < box([marks[1]])[0] ? 0 : 1; marks[l] = move([marks[l]], -h, 0)[0]; marks[1 - l] = move([marks[1 - l]], h, 0)[0]; }
    let rings = move(body.concat(marks, holes.map(([i, r]) => { const b = box([marks[i]]); return circle((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, r).reverse(); })), pen, 0);
    for (const o of letters.slice(-2)) if (o) for (let i = 0; i < 24; i++) { const d = gapOf(o.rings, rings, minW); if (d >= minW) break; const h = minW - d + 0.02; rings = move(rings, h, 0); pen += h; }
    letters.push({ ch, rings, word }); pen += g.a * cap * wide + extra + track;
  }
  const out = letters.filter(Boolean); if (!out.length) return { width: 0, top: cap, bottom: 0, cap, letters: [] };
  const b = box(out.flatMap(l => l.rings));
  return { width: b[2] - b[0], top: b[3], bottom: Math.min(0, b[1]), cap, letters: out.map(l => { const r = move(l.rings, -b[0], 0), q = box(r); return { ch: l.ch, x: q[0], w: q[2] - q[0], rings: r, word: l.word }; }) };
}

/** Lines set below each other and centred: a block that is used like a single line. */
export function stack(L, minW) {
  const width = Math.max(...L.map(l => l.width)), rows = []; let y = 0;
  for (let i = L.length - 1; i >= 0; i--) {
    const l = L[i], dx = (width - l.width) / 2, up = y; rows.unshift(l.letters.map(q => ({ ...q, x: q.x + dx, word: `${i}/${q.word}`, rings: move(q.rings, dx, up) })));
    y += l.cap; if (i) y += Math.max(minW * 1.6, l.cap * 0.55, l.top - l.cap - L[i - 1].bottom + minW);      // accents of the lower line and tails of the upper one stay apart
  }
  return { width, height: y, cap: L[0].cap, top: y + L[0].top - L[0].cap, bottom: L.at(-1).bottom, letters: rows.flat() };
}

/** The biggest size up to maxCap at which s fits into maxW. `small` is set when even the smallest readable size is too long. */
export function fitLine(font, s, { maxW, maxCap, minW, track = 0, floor = 0 }) {
  s = printable(font, s); const low = Math.max(minCap(font, s, minW), floor);
  let cap = Math.max(maxCap, low), l = setLine(font, s, cap, minW, track);
  for (let i = 0; i < 7 && l.width > maxW && cap > low; i++) { cap = Math.max(low, cap * Math.min(0.985, maxW / l.width)); l = setLine(font, s, cap, minW, track); }
  l.small = l.width > maxW + 0.01; l.text = s; return l;
}

export const ringsOf = l => l.letters.flatMap(q => q.rings);
/** Moves and turns text (degrees, counter-clockwise) to where it belongs. */
export const place = (rings, x, y, deg = 0) => { const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180); return rings.map(r => r.map(p => [x + p[0] * c - p[1] * s, y + p[0] * s + p[1] * c])); };
/** Bends a line around a circle. top: read along the top (outward letters), else along the bottom. */
export function bend(line, cx, cy, R, midDeg, top) {
  return line.letters.flatMap(l => {
    const m = l.x + l.w / 2 - line.width / 2, a = top ? midDeg - m / R * 180 / Math.PI : midDeg + m / R * 180 / Math.PI, t = a * Math.PI / 180, rot = top ? a - 90 : a + 90;
    return place(l.rings.map(r => r.map(p => [p[0] - l.x - l.w / 2, p[1]])), cx + R * Math.cos(t), cy + R * Math.sin(t), rot);
  });
}
