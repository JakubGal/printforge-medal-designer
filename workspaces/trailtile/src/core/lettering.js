// How the texts of the frame are set: in capitals or as they were written, with how much air between the letters, and numbers with smaller units, thin lines
// between them and an arrow that matches the letters. The layout asks here how much room a text will need, before any letters are loaded; the frame draws it.
import { LETTERS } from './letters.js';
import { setLine, minCap } from './text.js';
import { factText } from './route.js';

/**
 * The character of each lettering. caps: names stand in capitals unless somebody wants them as written; air: between the letters of a name, in heights of a capital;
 * lean: how much it leans to the right; stem: how thick an upright stroke is; soft: strokes end round.
 */
export const SET = {
  clear: { caps: true, air: 0.06, lean: 0, stem: 0.2 },
  sign: { caps: false, air: 0.015, lean: 0, stem: 0.19 },
  round: { caps: false, air: 0.015, lean: 0, stem: 0.2, soft: true },
  slab: { caps: true, air: 0.08, lean: 0, stem: 0.21 },
  bib: { caps: true, air: 0.02, lean: 0.15, stem: 0.21 },
};
/** Whether texts stand as they were written, with small letters: what somebody chose, else what suits the lettering. */
export const small = f => f.caps === null ? !SET[f.font].caps : !f.caps;

const table = Object.fromEntries(Object.entries(LETTERS).map(([id, [chars, wide, need]]) => { const l = [...chars]; return [id, new Map(l.map((c, i) => [c, [wide[i] / 100, need[i] / 100]]))]; }));
/** How much room a text needs: `cap` is the lowest height of its capitals at which it still prints, in mm; `w` how wide it is, `up` how far accents stand out above and `down` what hangs below the line, all three for every mm of height. */
export function measure(font, text, min, air = 0) {
  const L = table[font] || table.clear, s = (text || '').trim().normalize('NFC'), low = ['clear', 'sign'].includes(font) ? /[JQÇŞĘgjpqyçşęý]/ : /[QÇŞĘgjpqyçşęý]/; let w = 0, need = 0, up = 0;
  for (const c of s) { const [b, ...marks] = c.normalize('NFD'), q = L.get(c) || L.get(b) || L.get('M'); w += q[0] + air; need = Math.max(need, q[1]); if (marks.length && b === b.toLocaleUpperCase()) up = 0.4; else if (/[bdfhklťďľ]/.test(c)) up = Math.max(up, 0.09); }
  return { cap: need * min, w: Math.max(0, w - air), up, down: low.test(s) ? 0.27 : 0 };
}
/** A text as it stands on the frame: as it was written if its small letters still print with capitals `most` mm high, else in capitals. What somebody typed without any capital becomes capitals too, as long as nobody chose. */
export function worded(f, text, most, min, low = small(f)) {
  const s = (text || '').trim().replace(/[ \t]+/g, ' '), all = s.toLocaleUpperCase(); return !low || f.caps === null && s === s.toLocaleLowerCase() || measure(f.font, s, min).cap > most ? all : s;
}

// ------------------------------------------------------------------ what stands on the frame
/** How large the name of a map would like to be, for every mm of the size of the print; the other texts follow from it. */
const NAME = { hexagon: 0.04, circle: 0.04, square: 0.054, poster: 0.074 };
/** The second line and the figures of the numbers, seen from the size of the name, and how close they may come to it. */
export const SECOND = 0.56, CLOSEST = 0.84;
/** How high a second line would like to be for a name `big` mm high: about two thirds of it, because it is often what the piece is made for, such as a birthday. Small letters below a name in capitals look smaller than they are, so they get more. */
export const lineOf = (w, s, big) => Math.max(w.need(s), big * (/\p{Ll}/u.test(s) && !/\p{Ll}/u.test(w.titles[0] || 'A') ? 0.76 : 0.68));
/** The second line below a name that came out `cap` mm high instead of `big`, [text, height]: clearly smaller than the name if it can be helped, so in capitals where small letters would have to be too large. Below a long name it shrinks less than the name. */
export const secondOf = (w, big, cap = big) => { const all = w.sub.toLocaleUpperCase(), s = w.need(w.sub) > cap * CLOSEST && w.need(all) < w.need(w.sub) ? all : w.sub; return [s, Math.max(w.need(s), lineOf(w, s, cap), Math.min(lineOf(w, s, big) * 0.9, cap * CLOSEST))]; };
/**
 * The texts of a frame before anything is drawn, the same for the layout, which makes room for them, and for the frame: {titles: the name in every way in which it may stand
 * there, the best first; sub: the second line; runs; on: the numbers that somebody chose; facts: how each of them is written; big: the height of the name in mm, or `like`, if it is given; low: the smallest figures that print;
 * sized: such a height as somebody wants it, larger or smaller, but never too small to print or smaller than the numbers; wide: how wide a text is where it is as small as it prints}.
 */
export function wordsOf(design, min, like) {
  const f = design.frame, S = design.size, name = (f.text.title ?? design.title).trim(), facts = factText(design), need = s => measure(f.font, s, min).cap, caps = !small(f);
  const [year, other] = facts.date?.match(/\d{4}/g) || []; if (year && !other && `${name} ${design.subtitle}`.includes(year)) facts.date = facts.date.replace(/\s*\d{4}$/, '');      // the name of a race often says it already
  const runs = f.runs.map(r => r.map(t => t.trim()).filter(Boolean).map(t => caps ? t.toLocaleUpperCase() : t)).filter(r => r.length), on = f.facts.filter(k => facts[k] && (!runs.length || k === 'km' || k === 'climb'));
  const low = leastFigures([...on.flatMap(k => facts[k].split('   ')), ...runs.flat()], need), bare = design.shape === 'poster' && !design.subtitle.trim() && !runs.length && !(f.profile && design.route?.ele?.length > 8), least = Math.max(need(name.toLocaleUpperCase()) * 1.25, low / CLOSEST), sized = h => f.size < 1 ? Math.max(h * f.size, Math.min(h, least)) : h * f.size, big = Math.max(like || sized(S * NAME[design.shape] * (bare ? 1.25 : 1)), low / CLOSEST), first = worded(f, name, big, min);
  return { titles: [...new Set([first, ...(f.caps === null ? [first.toLocaleUpperCase()] : [])])].filter(Boolean), sub: worded(f, design.subtitle, big * 0.8, min, f.caps !== true), runs, on, facts, big, low, need, sized, wide: s => { const q = measure(f.font, s, min); return q.cap * q.w; } };
}

// ------------------------------------------------------------------ numbers
/** The parts of a number: {up: the arrow of a climb} | {t: figures} | {unit}. {say: words} may stand among the numbers, they stay as they are, and {run: [year, time]}. */
function partsOf(text) {
  if (text.say) return [text]; if (text.run) return text.run.map((t, i) => ({ t, gap: i ? SPACE.run : 0 })); let m = /^\u2191 (.+?)(?: (M|FT))?$/.exec(text); if (m) return [{ up: true }, { t: m[1] }, ...(m[2] ? [{ unit: m[2] }] : [])];
  m = /^(.*\d) (\/?(?:KM|MI|M))$/.exec(text) || /^(.+\u00b0) ([NSEW])$/.exec(text); return m ? [{ t: m[1] }, { unit: m[2] }] : [{ t: text }];
}
/** The unit behind figures N mm high: {t, cap}. Its letters are as small as they print, but not smaller than 0.64 of the figures. */
const unitOf = (font, low, unit, N, need) => { const s = unit.toLowerCase(); if (low && !/[NSEW]/.test(unit) && need(s) <= N) return { t: s, cap: Math.max(N * 0.84, need(s)) }; return { t: unit, cap: Math.min(N, Math.max(N * 0.64, need(unit))) }; };
/** A month as it was written, where small letters print: 5 Apr 2026, 3–8 Aug, 28 Jul – 3 Aug 2026. */
const monthOf = (low, t, N, need) => low && /^(\d+\u2013)?\d+ [A-Z]{3}( \d{4})?( \u2013 \d+ [A-Z]{3}( \d{4})?)?$/.test(t) ? (s => need(s) <= N ? s : t)(t.replace(/[A-Z]{3}/g, q => q[0] + q.slice(1).toLowerCase())) : t;
/** The smallest height of figures at which all these numbers still print. */
export const leastFigures = (items, need) => Math.max(0, ...items.flatMap(partsOf).map(p => need(p.t || p.unit || p.say || '')));
/** The air on both sides of the thin line between two numbers, in heights of the figures: as it looks best, and where it is tight. */
export const GAPS = [0.8, 0.52];
/** Half the air between the year and the time of a run, in the same way. */
export const RUN = [0.5, 0.36];
/** The runs under a map are set this much smaller than the other numbers: in one row, in several. */
export const CALM = [0.88, 0.74];
const SPACE = { word: 0.44, digits: 0.36, unit: 0.28, arrow: 0.22, run: 0.7 }, spaced = (t, was) => /^\d{3}$/.test(t) && /^\d+$/.test(was) ? SPACE.digits : SPACE.word, barOf = (N, min) => Math.max(min, N * 0.09), headOf = N => N * 0.36;
/** How wide such numbers are, for the layout. */
export function figuresWide(f, items, N, min, gap = GAPS[0]) {
  const low = small(f), need = s => measure(f.font, s, min).cap; let w = Math.max(0, items.length - 1) * (2 * Math.max(gap * N, min * 1.6) + barOf(N, min));
  for (const i of items) for (const p of partsOf(i)) if (p.say) w += measure(f.font, p.say, min, SET[f.font].air).w * N; else if (p.up) w += (headOf(N) * 2 + SPACE.arrow * N); else if (p.unit) { const u = unitOf(f.font, low, p.unit, N, need); w += SPACE.unit * N + measure(f.font, u.t, min).w * u.cap; } else { const l = monthOf(low, p.t, N, need).split(/\s+/); w += (p.gap || 0) * N + l.reduce((n, t, i) => n + (i ? spaced(t, l[i - 1]) * N : 0) + measure(f.font, t, min, 0.02).w * N, 0); }
  return w;
}

// ------------------------------------------------------------------ lines below each other
/** Small words that must not hang at the end of a line: "Tour / du Mont Blanc", not "Tour du / Mont Blanc". */
export const SMALL = /(^|\s+)(&|a|am|an|and|at|by|d|da|de|del|della|den|der|des|di|die|do|du|e|et|for|im|in|k|ku|la|le|les|na|nad|o|od|of|on|po|pod|pri|s|so|the|to|u|und|v|ve|vo|von|y|z|za|ze|zo|zu|zum|zur)$/i;
/** How good two lines of a name look, up to 1: about equally long ones, rather a longer one below than above. first: the words of the upper line; a, b: how long both are. */
export const balance = (first, a, b) => (SMALL.test(first) ? 0.71 : 1) * (1 - (a > b ? 0.3 : 0.15) * Math.abs(a - b) / Math.max(a, b));
/** Every way to go on with a name on a second line: after a space or a hyphen. */
export const splits = s => s.split(/(?<=[\s-])(?=[^\s-])/).map((_, i, l) => [l.slice(0, i).join('').trim(), l.slice(i).join('')]).slice(1);

/** Numbers rather stand on one row with figures this much smaller than on two rows. */
export const ONE = 0.68, oneRow = (f, all, free, N, low, min) => figuresWide(f, all, Math.max(low, N * ONE), min, GAPS[1]) <= free;
/** The air in a block of lines, in heights of its name: above the name, above the second line and above the numbers, and below the last line. */
export const AIR = { top: 0.74, second: 0.52, numbers: 0.68, foot: 0.74 };
/**
 * Lines below each other in a frame that may get narrower towards its edge: {at: how high the foot of every line stands above the edge of the print, high: how high all of them reach}.
 * A line: {h: how high, w: how wide, up and down: how far accents and tails stand out, air: what it likes to have above it}. room: height above the edge -> how wide a line may be there.
 */
export function stacked(rows, room, foot, min, k = 1) {
  const at = []; let y = foot; for (let i = rows.length - 1; i >= 0; i--) { const r = rows[i], p = rows[i + 1]; if (p) y += p.h + Math.max(p.air * k, p.up + r.down + min * 1.5); else y = Math.max(y, r.down + min * 2); for (let n = 0; n < 160 && room(y) < r.w; n++) y += 0.5; at[i] = y; }
  return { at, high: rows.length ? y + rows[0].h : 0 };
}
/**
 * A block with the name, the second line and the numbers, one below the other, from the top down. make: how each of them is set, for real or only guessed: name(free, high),
 * second(free, [text, height], N), numbers(free, N) -> lines as in stacked(), N: how high the figures are. Both follow from the size of the name as it came out, the numbers also from how wide the frame is near its foot, so that they stand low;
 * only where they do not fit there at all, at the foot of a small circle, they stand a little higher, and so does the second line.
 */
export function block(w, make, room, big, foot, min) {
  let N = Math.max(w.low, big * SECOND), M = secondOf(w, big), rows; const next = (up = 0) => { const p = stacked(rows, room, foot, min); return room((rows.length ? p.high + rows[0].air : foot) + up * big); };
  for (let i = 0; i < 3; i++) {
    let n = [], was = -1; rows = []; for (let up = 0.5; up < 4 && !n.length; up += 0.5) { const free = room(foot + big * up); if (free > was + 0.1) n = make.numbers(was = free, N); } rows.unshift(...n); let s = null; was = -1; for (let i = 0; i < 15 && (!i || s?.small); i++) { const free = next(i / 5); if (free > was + 0.1 && (!i || i > 13 || w.wide(M[0]) < free * 1.06)) s = make.second(was = free, M, N); } if (s) rows.unshift(s); const t = make.name(next(), big); if (t) rows.unshift(t); if (!t?.cap) break; const less = Math.max(w.low, Math.min(N, t.cap * CLOSEST)), m = secondOf(w, big, t.cap); if (less > N - 0.01 && m[0] === M[0] && Math.abs(m[1] - M[1]) < 0.01) break; N = less; M = m;
  }
  return rows;
}
/** How high such a block is before anything is drawn, with the air around it. flag: how wide the flag before the name is, for every mm of its height. */
export function blockHigh(design, min, room, big, flag) {
  const f = design.frame, w = wordsOf(design, min, big), m = s => measure(f.font, s, min), own = f.text.left, line = (h, wide, air, q = {}) => ({ h, w: wide, up: (q.up || 0) * h, down: (q.down || 0) * h, air });
  const make = {
    name(free) {
      const s = w.titles[0]; if (!s) return flag ? { ...line(big, flag * big, 0), cap: big } : null; const t = m(s), space = free - (flag && (flag + 0.55) * big), one = Math.max(t.cap, Math.min(big, space / t.w)); let two = null;
      if (one < big * 0.82 || t.w * t.cap > space) for (const l of splits(s)) { const [p, q] = l.map(m), low = Math.max(p.cap, q.cap), c = Math.max(low, Math.min(big * 0.94, space / Math.max(p.w, q.w))), v = c * balance(l[0], p.w, q.w); if (!two || v > two.v) two = { v, c, p, q, w: Math.max(p.w, q.w) * c }; }
      if (two && (two.c > one * 1.2 || t.w * t.cap > space)) { const { c, p, q } = two; return { h: c * 2 + Math.max(min * 1.6, c * 0.46, (q.up + p.down) * c + 0.5), w: Math.min(free, two.w + free - space), up: p.up * c, down: q.down * c, air: 0, cap: c }; } return { ...line(one, Math.min(free, t.w * one + free - space), 0, t), cap: one };
    },
    second(free, [s, M], N) { const far = w.runs.length && own === undefined ? w.on : []; if (!w.sub) return far.length ? line(N, figuresWide(f, far.map(k => w.facts[k]), N, min), AIR.second * big) : null; const q = m(s), c = Math.max(q.cap, Math.min(M, free / q.w)); return { ...line(c, Math.min(free, q.w * c), AIR.second * big, q), small: q.w * q.cap > free }; },
    numbers(free, N) {
      const air = AIR.numbers * big; if (own !== undefined) { const s = own.trim(); return s ? [line(Math.max(m(s).cap, N), Math.min(free, m(s).w * N), air, m(s))] : []; }
      if (w.runs.length) {      // as many rows as it takes for figures of a calm size
        const r = runsOf(w, f, min), size = n => Math.max(1, Math.min(N * CALM[Math.min(n, 2) - 1], w.low * free / r.wide(Math.ceil(r.n / n))) / w.low), least = Math.ceil(r.n / r.across(free)); let rows = least; while (rows < Math.min(r.n, 4) && size(rows) * w.low < N * 0.56) rows++;
        return [line(r.high(rows) * size(rows) * 1.06, Math.min(free, r.wide(Math.ceil(r.n / rows)) * size(rows)), air)];
      }
      const all = w.on.flatMap(k => w.facts[k].split('   ')), wide = (q, k = N) => figuresWide(f, q, k, min, GAPS[1]), low = Math.max(w.low, N * ONE), n = Math.ceil(all.length / 2); if (!all.length) return []; if (oneRow(f, all, free, N, w.low, min)) { const h = Math.max(low, Math.min(N, N * free / wide(all))); return [line(h, Math.min(free, wide(all, h)), air)]; }
      return [line(N, Math.min(free, wide(all.slice(0, n))), air), line(N, Math.min(free, wide(all.slice(n))), N * 0.62)];
    },
  };
  const rows = block(w, make, room, big, AIR.foot * big, min); return rows.length ? stacked(rows, room, AIR.foot * big, min).high + Math.max(AIR.top * big, rows[0].up + min * 2) : 0;
}
/** The same for the block of a poster W mm wide, with a name that is just large enough: only on a small poster this is more than the block has anyway. */
export function posterHigh(design, min, W, flag) { const w = wordsOf(design, min), big = Math.max(w.low / CLOSEST, w.titles.length ? w.need(w.titles.at(-1)) * 1.1 : 0); return blockHigh(design, min, () => W, big, flag) - AIR.foot * big + (w.runs.length && w.on.length && w.sub ? w.low * 1.9 : 0); }
/** How many runs there are, how many of them fit side by side in `free` mm with figures as small as they print, how high so many rows and how wide so many columns are. */
export function runsOf(w, f, min) { const c = w.low, one = Math.max(0, ...w.runs.map(r => figuresWide(f, r, c, min, RUN[1]))); return { n: w.runs.length, across: free => Math.max(1, Math.floor((free + c * 1.3) / (one + c * 1.3))), high: rows => rows * c + (rows - 1) * Math.max(min * 1.6, c * 0.42), wide: n => n * one + (n - 1) * c * 1.3 }; }

// ------------------------------------------------------------------ drawing
const boxOf = rings => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const r of rings) for (const [x, y] of r) { if (x < a) a = x; if (y < b) b = y; if (x > c) c = x; if (y > d) d = y; } return [a, b, c, d]; };
const round = (x, y, r, from, to, n = 8) => Array.from({ length: n + 1 }, (_, i) => { const t = (from + (to - from) * i / n) * Math.PI / 180; return [x + r * Math.cos(t), y + r * Math.sin(t)]; });
/** An arrow that points up, H mm high, with strokes t thick; its middle at x = 0. */
function arrow(H, t, soft) {
  const a = headOf(H), q = t / Math.SQRT2, h = t / 2, in_ = H - Math.SQRT2 * t - h; if (!soft) return [[-h, 0], [h, 0], [h, in_], [a - q, H - a - q], [a, H - a], [0, H], [-a, H - a], [q - a, H - a - q], [-h, in_]];
  const e = q / 2, up = q; return [...round(0, h, h, 180, 360), [h, in_], ...round(a - e, H - a - e, h, 225, 405), ...round(0, H - up, h, 45, 135, 4), ...round(e - a, H - a - e, h, 135, 315), [-h, in_]];
}

/** A line of the frame made of parts next to each other: [line, gap before it, dy, role]. It leans as the lettering does. */
export function joined(font, f, parts, cap, text) {
  const k = SET[f.font].lean; let x = 0, word = 0; const letters = [];
  for (const [l, gap = 0, dy = 0, role] of parts) { if (!l.letters.length) continue; if (letters.length) x += gap; for (const q of l.letters) letters.push({ ...q, role, word: `${word}/${q.word}`, rings: q.rings.map(r => r.map(p => [p[0] + x + (p[1] + dy) * k, p[1] + dy])) }); x += l.width; word++; }
  if (!letters.length) return { text, width: 0, cap, top: cap, bottom: 0, letters }; for (const q of letters) { const b = boxOf(q.rings); q.x = b[0]; q.w = b[2] - b[0]; q.b = b; }
  const x0 = Math.min(...letters.map(q => q.x)), out = { text, cap, width: Math.max(...letters.map(q => q.x + q.w)) - x0, top: Math.max(...letters.map(q => q.b[3])), bottom: Math.min(0, ...letters.map(q => q.b[1])), letters }; for (const q of letters) { q.x -= x0; q.rings = q.rings.map(r => r.map(p => [p[0] - x0, p[1]])); delete q.b; } return out;
}
/** A name or a sentence at a height. tight: 0 = with the air that suits the lettering, 1 = without any. While a frame looks for the best sizes it asks for the same line again and again, so the last ones are kept. */
export function textLine(font, f, s, cap, min, tight = 0) {
  const had = font.lines ||= new Map(), k = [s, cap, min, tight, f.font].join('\n'); let l = had.get(k); if (l) had.delete(k); else { l = joined(font, f, [[setLine(font, s, cap, min, SET[f.font].air * (1 - tight) * cap)]], cap, s); if (had.size > 99) had.delete(had.keys().next().value); } had.set(k, l);
  return { ...l, letters: l.letters.map(q => ({ ...q })) };
}
/** Numbers beside each other, with thin lines between them: ["26.3 KM", "\u2191 1 523 M"]. N: how high the figures are; bar: false = only air between them. */
export function figures(font, f, items, N, min, { gap = GAPS[0], bar = true } = {}) {
  const low = small(f), set = SET[f.font], need = s => minCap(font, s, min), parts = [], air = Math.max(gap * N, min * 1.6), line = (s, cap = N) => setLine(font, s, cap, min, 0.02 * cap), solid = (rings, width) => ({ width, letters: [{ ch: '', x: 0, w: width, rings, word: 0 }] });
  items.forEach((item, i) => {
    let before = i ? air : 0; const add = (l, gap, dy, role) => { parts.push([l, before || gap, dy, role]); before = 0; }; if (i && bar) { const w = barOf(N, min); add(solid([[[0, 0], [w, 0], [w, N], [0, N]]], w), 0, 0, 'accent'); before = air; } else if (i) before = air * 2;
    for (const p of partsOf(item)) {
      if (p.say) add(setLine(font, p.say, N, min, set.air * N), 0);
      else if (p.up) { const t = Math.max(min, set.stem * N), a = headOf(N); add(solid([arrow(N, t, set.soft).map(q => [q[0] + a, q[1]])], 2 * a), 0); }
      else if (p.unit) { const u = unitOf(font, low, p.unit, N, need); add(line(u.t, u.cap), SPACE.unit * N); }
      else monthOf(low, p.t, N, need).split(/\s+/).forEach((t, k, all) => {      // the colon of a time and the dash between two days stand at half the height of the figures
        const l = line(t); if (/\d:\d|\u2013/.test(t)) for (const q of l.letters) if (q.ch === ':' || q.ch === '\u2013') { const b = boxOf(q.rings), dy = (N - b[1] - b[3]) / 2; q.rings = q.rings.map(r => r.map(v => [v[0], v[1] + dy])); } add(l, (k ? spaced(t, all[k - 1]) : p.gap ?? SPACE.arrow) * N);
      });
    }
  });
  return joined(font, f, parts, N, items.map(i => i.say || i.run?.join('   ') || i).join('   '));
}
