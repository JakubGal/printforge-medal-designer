// The frame: its plate, the raised texts on it, the coloured lines around the map, the scale bar and the height profile.
import { setLine, minCap, ringsOf, place, bend, printable, missing } from './text.js';
import { rect, inset, bounds, disc, hexagon, linesOf, isBlock, isSplit, halves, placeOf, airOf } from './layout.js';
import { SECOND, CLOSEST, lineOf, secondOf, GAPS, RUN, CALM, AIR, ONE, oneRow, small, worded, wordsOf, balance, splits, block, stacked, textLine, figures, figuresWide } from './lettering.js';
import { colorsOf, contrast, hasScale, onOne } from './design.js';
import { FLAGS, flagWidth } from './flags.js';
import { MONTHS } from './route.js';
import { lineAlong } from './tiles.js';

// ------------------------------------------------------------------ one text in its place
/** How far accents reach above the capitals, and how far letters such as J, Q or y hang below the line. */
const reach = l => { let hi = l.cap, lo = 0; for (const r of ringsOf(l)) for (const p of r) { if (p[1] > hi) hi = p[1]; if (p[1] < lo) lo = p[1]; } const t = l.cap * 0.07; return [hi - l.cap > t ? hi - l.cap : 0, -lo > t ? -lo : 0]; };
/**
 * A text as big as it fits into W mm, never cut. First its letters move closer together, then they get smaller. small: even as small as it prints it is too long; then it still
 * stands there whole, only thinner than the nozzle can draw, and the page says so.
 */
function fitText(font, f, s, W, cap, min) {
  s = printable(font, s); const low = minCap(font, s, min); let c = Math.max(cap, low); const a = textLine(font, f, s, c, min); if (a.width <= W || !a.letters.length) return a;
  let b = textLine(font, f, s, c, min, 1); if (b.width <= W) { const l = textLine(font, f, s, c, min, Math.min(1, (a.width - W) / (a.width - b.width) + 0.03)); return l.width <= W ? l : b; }
  for (let i = 0; i < 8 && b.width > W && c > low; i++) { c = Math.max(low, c * Math.min(0.985, W / b.width)); b = textLine(font, f, s, c, min, 1); }
  if (b.width > W + 0.01) { const k = Math.max(0.02, W / b.width); b = textLine(font, f, s, c * k, min * k, 1); b.small = true; } return b;
}
/** How far a line moves down in a band H mm high, so that accents and hanging letters stay inside. */
const shifted = ([up, down], cap, H) => { const slack = Math.max(0, (H - cap) / 2), least = up - slack, most = slack - down; return least > most ? (least + most) / 2 : Math.min(Math.max(0, least), most); };
/** The same inside a band H mm high; `shift` is how far it moves down there. */
function inBand(font, f, s, W, cap, min, H) {
  let l = fitText(font, f, s, W, Math.min(cap, H), min), r = reach(l); const all = l.cap + r[0] + r[1], most = H * 0.9;      // accents keep a little more air to the line above
  if (all > most && r[0] + r[1]) { const q = fitText(font, f, s, W, l.cap * most / all, min); if (!q.small || l.small) { l = q; r = reach(l); } }
  const c = l.cap * (H + 1.4) / (l.cap + r[0] + r[1]); if (c < l.cap - 0.01) { l = textLine(font, f, printable(font, s), c, min * Math.min(1, c / minCap(font, printable(font, s), min)), 1); l.small = true; r = reach(l); }      // too high for the band even as small as it prints
  l.shift = shifted(r, l.cap, H); return l;
}
/** A long name on two lines, or null: see balance(). The first line is closer to the map, where a hexagon is narrower; `room` tells how wide it is h away from the middle of the band. */
function twoLines(font, f, s, room, H, most, min) {
  let best = null; for (const t of splits(s)) {
    const P = t.map(q => printable(font, q)), low = Math.max(...P.map(q => minCap(font, q, min))), [[a0, d0], [b, d]] = P.map(q => reach(setLine(font, q, low, min)).map(v => v / low)), a = a0 + d, least = c => Math.max(min * 1.6, (b + d0) * c + 0.5), h = H - Math.max(0.8, H * 0.1); let cap = Math.min(most, h / (2.42 + a * 0.7), (h - min * 1.6) / (2 + a * 0.7), (h + 0.3) / (2 + a + b + d0));
    if (cap < low && low * (2 + a) + least(low) < H + 0.4) cap = low;
    for (let k = 0; k < 12; k++) {
      const gap = Math.max(least(cap), Math.min(cap * 0.46, H - cap * (2 + a * 0.6))), high = cap * 2 + gap, R = [room(high / 2), room(high / 2 - cap - gap)], set = tight => P.map(q => textLine(font, f, q, cap, min * Math.min(1, cap / low), tight)), over = L => Math.max(...L.map((l, i) => l.width / R[i])); let L = set(0); if (over(L) > 1) L = set(1);
      const wide = over(L); if (wide <= 1) { const thin = cap < low * 0.98, v = cap * balance(t[0], L[0].width, L[1].width) * (thin ? 0.3 : 1); if (!best || v > best.v * 1.03 || (v > best.v * 0.97 && wide < best.wide)) best = { cap, v, wide, lines: L, small: thin, part: cap / low, pitch: cap + gap, shift: Math.max(Math.min(0, (H - high) / 2 - d * cap + 0.5), Math.min(a0 * cap - 0.6 - (H - high) / 2, (H - high) / 2 - d * cap + 0.5)) }; break; }
      if (cap <= low * 0.5) break; cap = Math.max(cap > low ? low : low * 0.5, cap * Math.min(0.985, 1 / wide));
    }
  }
  return best;
}
/** The name on one line or on two, whichever is bigger, in the first of its ways that prints: {lines, cap, pitch, small, shift}. When none does, the one that comes closest to it, whole. */
function named(font, f, titles, W, room, H, most, min) {
  let last = null; for (const s of titles) {
    const one = inBand(font, f, s, W, most, min, H), n = { lines: [one], cap: one.cap, pitch: 0, shift: one.shift, small: one.small, part: one.small ? one.cap / minCap(font, one.text, min) : 1 }, two = one.small || one.cap < most * 0.82 ? twoLines(font, f, s, room, H, most, min) : null;
    const best = two && (one.small ? two.part > n.part : !two.small && two.cap > one.cap * 1.2) ? two : n; if (!best.small) return best; if (!last || best.part > last.part) last = best;
  }
  return last;
}
/** The name of a block that is equally wide everywhere. The same is asked for again with every try that leaves something else out. */
const nameIn = (c, W, H, most) => { const had = c.names ||= new Map(), k = [W, H, most].join(); if (!had.has(k)) had.set(k, named(c.font, c.f, c.words.titles, W, () => W, H, most, c.min)); return had.get(k); };

// ------------------------------------------------------------------ numbers
/** A date in figures and without air: 5.4.2026, 3.–8.8.2026, 28.12.2026–3.1.2027. One day without its year is short enough as it is. */
const shortDate = s => /^\d+(\.| [A-Z]{3}) .*\d{4}$|^\d+.*\u2013/.test(s) ? s.replace(/ ([A-Z]{3})/g, (_, m) => `.${MONTHS.indexOf(m) + 1}.`).replace(/^(\d+)\u2013/, '$1.\u2013').replace(/ /g, '') : s;
/** Shorter ways to write a number, because half a number would be a wrong one. `tight` says the same: the arrow already tells that it is a climb. `least` says less: the year, whole kilometres. */
const tight = s => shortDate(s).replace(/^(\u2191 [\d ]+) (M|FT)$/, '$1'), least = s => tight(s).replace(/^\d+\.(?:\d+\.)?(?:(\d{4})?\u2013\d+\.\d+\.)?(\d{4})$/, (_, a, b) => a ? `${a}\u2013${b}` : b).replace(/^(\d{2,})[.,](\d+) (KM|MI)$/, (_, a, b, u) => `${Math.round(`${a}.${b}`)} ${u}`), WAYS = [s => s, shortDate, tight];
/** The same numbers in every way that may be printed, the best first: [texts, what is missing: {text, short}]. First all of them get shorter from the last one on, then the last one goes. */
function* shorter(q) { const less = t => least(t) !== tight(t); for (let n = q.length; n > 0; n--) { const some = q.slice(0, n), gone = q.slice(n).map(text => ({ text })); for (const w of WAYS) yield [some.map(w), gone]; for (let k = n - 1; k >= 0; k--) if (less(q[k])) yield [some.map((t, i) => i < k ? tight(t) : least(t)), [...some.slice(k).filter(less).map(text => ({ text, short: least(text) })), ...gone]]; } }
/** Rows of numbers whose figures all have one height, as high as they fit, N at most: [{items, W: figures' height -> how wide the row may be}] -> lines, or null. */
function rowsOf(font, f, rows, N, low, min) {
  for (let n = Math.max(N, low); ; n = Math.max(low, n * 0.95)) {
    for (const gap of GAPS) if (rows.every(r => figuresWide(f, r.items, n, min, gap) < r.W(n) * 1.05)) { const L = rows.map(r => figures(font, f, r.items, n, min, { gap })); if (L.every((l, i) => l.width <= rows[i].W(n))) return L; }
    if (n <= low) return null;
  }
}
/** Runs below each other: the years begin on one line, and the times end on one. */
function lineUp(lines, runs) {
  const part = q => q.word.split('/')[0], cut = lines.map((l, i) => runs[i][1] ? l.letters.findIndex(q => part(q) === part(l.letters.at(-1))) : l.letters.length), end = lines.map((l, i) => Math.max(0, ...l.letters.slice(0, cut[i]).map(q => q.x + q.w))), from = lines.map((l, i) => l.letters[cut[i]]?.x ?? l.width);
  const w = Math.max(...end) + Math.max(...lines.map((l, i) => from[i] - end[i])) + Math.max(...lines.map((l, i) => l.width - from[i])); lines.forEach((l, i) => { const d = w - l.width; for (const q of l.letters.slice(cut[i])) { q.x += d; q.rings = q.rings.map(r => r.map(p => [p[0] + d, p[1]])); } l.width = w; }); return w;
}
/**
 * Several runs in a box: the rows and columns that allow the biggest figures, or null if there is no room. `room` tells how wide the box is
 * for lines that are h high together; `wide` prefers few long rows. The years go down the first column, then down the next. Columns of the same length look best.
 */
function gridOf(font, f, runs, room, H, most, low, min, wide = false) {
  const gut = c => Math.max(min * 6, c * 1.3), nice = g => g.cap * (g.rows * g.cols > runs.length ? 0.68 : 1); let best = null;
  for (let cols = 1; cols <= Math.min(runs.length, 6); cols++) {
    const rows = Math.ceil(runs.length / cols); if ((cols - 1) * rows >= runs.length) continue; const top = Math.min(Math.max(most * (wide ? CALM[Math.min(rows, 2) - 1] : 1), low), H / (rows + 0.42 * (rows - 1)), (H - (rows - 1) * min * 1.6) / rows); if (top < low - 0.05) continue; let found = null;
    const between = c => Math.max(min * 1.6, c * 0.42, Math.min(c * 0.62, (H - rows * c) / (rows + 0.4)));
    for (const gap of cols > 1 ? RUN.slice(1) : RUN) {
      if (cols * Math.max(...runs.map(r => figuresWide(f, r, low, min, gap))) + (cols - 1) * gut(low) > room(rows * low + (rows - 1) * between(low)) * 1.06) continue;      // hopeless, not worth drawing
      let cap = Math.max(top, low); for (let k = 0; k < 7; k++) {
        const lines = runs.map(r => figures(font, f, r, cap, min, { gap, bar: false })), w = lineUp(lines, runs), high = rows * cap + (rows - 1) * between(cap), all = cols * w + (cols - 1) * gut(cap), free = room(high);
        if (all <= free) { found = { cap, rows, cols, lines, w, gut: gut(cap), pitch: cap + between(cap), high, all }; break; } if (cap <= low) break; cap = Math.max(low, cap * Math.min(0.98, free / all));
      }
      if (found) break;
    }
    if (found && (!best || nice(found) > nice(best) * (wide ? 0.97 : 1.12))) best = found;
  }
  return best;
}

// ------------------------------------------------------------------ the whole frame
/** Whether the line around the map has the colour of the frame, as in quiet looks. */
export const unseen = d => { const c = colorsOf(d), l = contrast(c.accent, c.frame); return l < 1.5 && contrast(c.label, c.frame) > l; };
/**
 * Everything of the frame as prisms, plus where each text sits (for clicking on it) and what did not fit.
 * Returns {prisms: [{role, rings, from, to}], texts: [{slot, text, x, y, w, h, deg, small}], warnings: [], missing: letters that this font does not have, flag: {code, x, y, h, deg}}; the flag is cut out later, see flags.js.
 * x and y are the middle of a text, w its width, h the height of its capitals, deg how it is turned; arc: it follows a circle around the middle of the map.
 */
export function buildFrame(design, lay, font, lv) {
  const D = lay.F, f = design.frame, out = { prisms: [], texts: [], warnings: [], missing: '' }, z0 = lv.rim, z1 = lv.rim + lv.text; if (lay.style === 'none') return out;
  const rim = linesOf(design, D), hole = lay.hole || lay.inner, raise = (role, rings) => { if (rings.length) out.prisms.push({ role, rings, from: z0 - 0.2, to: z1 }); }; lay.lineW = rim.all;
  out.prisms.push({ role: 'frame', rings: [lay.outer], from: 0, to: z0, plate: true }); for (const [a, b] of rim.at) raise('accent', lay.tile ? lineAlong(lay, hole, b - a, a) : [grow(hole, b), grow(hole, a).slice().reverse()]);
  if (lay.style === 'slim') return out;
  const min = D.text, code = f.flag in FLAGS ? f.flag : '', label = [], bars = [], say = (slot, text, more) => { out.warnings.push({ slot, text, ...more }); }, seat = isBlock(design) ? placeOf(design, lay.border, min) : null, quiet = unseen(design), thin = q => !!q.role && !!f.line && !quiet;      // the lines between numbers take the colour of the line around the map, or of the letters where that cannot be seen
  const c = {
    design, lay, font, f, min, out, lv, code, raise, seat, words: wordsOf(design, min, seat?.big), T: f.text, S: lay.size, edge: 1.1,
    /** Draws a line of text with its middle at x, y. */
    put(slot, l, x, y, deg = 0, extra) {
      const a = deg * Math.PI / 180, u = l.width / 2, v = l.cap / 2, ox = x - u * Math.cos(a) + v * Math.sin(a), oy = y - u * Math.sin(a) - v * Math.cos(a); for (const q of l.letters) (thin(q) ? bars : label).push(...place(q.rings, ox, oy, deg));
      if (slot) out.texts.push({ slot, text: l.text, x, y, w: l.width, h: l.cap, deg, small: !!l.small, ...extra }); if (l.small && slot !== 'title') say(slot, l.text);
    },
    /** The name on its one or two lines, `up` = the foot of the lowest line, x its middle or its left edge. */
    title(n, x, up, side = 0) { n.lines.forEach((l, i) => this.put('title', Object.assign(l, { small: n.small }), x + side * l.width / 2, up + n.cap / 2 + (n.lines.length - 1 - i) * n.pitch)); if (n.small) say('title', n.lines.map(l => l.text).join(' ')); },
    /** Draws a line of text around the middle of the map: r = how far out the middle of its letters is, deg = where its middle stands. Above the middle it is read from outside, below it from inside. */
    arc(slot, l, r, deg, extra) {
      const top = Math.sin(deg * Math.PI / 180) > 0, foot = top ? r - l.cap / 2 : r + l.cap / 2, a = deg * Math.PI / 180; for (const [to, on] of [[label, false], [bars, true]]) to.push(...bend({ ...l, letters: l.letters.filter(q => thin(q) === on) }, 0, 0, foot, deg, top));
      out.texts.push({ slot, text: l.text, x: r * Math.cos(a), y: r * Math.sin(a), w: l.width, h: l.cap, deg: top ? deg - 90 : deg + 90, small: !!l.small, arc: true, ...extra }); if (l.small) say(slot, l.text);
    },
    flag(x, y, h, deg = 0) { out.flag = { code, x, y, h, deg }; out.texts.unshift({ slot: 'flag', text: FLAGS[code][0], x, y, w: flagWidth(code, h), h, deg, small: false }); },
    /** Tells which numbers found no room, or only in a shorter way. */
    noRoom(q) { for (const t of q) say('facts', t.text ?? t, t.short && { short: t.short }); },
    lost(n) { if (n > 0) say('runs', `${n} more`); }, say,
  };
  const sides = seat || lay.shape === 'poster' ? ['left'] : lay.shape === 'hexagon' ? ['left', 'right', 'upperLeft', 'upperRight'] : ['left', 'right', 'top']; out.missing = missing(font, [c.words.titles[0], c.words.sub, ...c.words.runs.flat(), ...sides.map(k => f.text[k])].join(' '));
  if (isSplit(design)) {      // a route on its own: one block above the map, and one below it
    const [x0, , x1, y1] = lay.full, [up, low] = halves(design), part = (d, more) => { const seat = placeOf(d, lay.border, min); return { ...c, design: d, f: d.frame, T: d.frame.text, seat, words: { ...wordsOf(d, min, seat.big), facts: c.words.facts }, ...more }; };
    inBlock(part(up, { lay: { ...lay, full: [x0, lay.box[3] + rim.all, x1, y1], box: [lay.box[0], y1 + rim.all, lay.box[2], y1] } })); (isBlock(low) ? inBlock : onPoster)(part(low, { code: '' }));
  } else (seat ? inBlock : lay.shape === 'hexagon' ? onSides : lay.shape === 'circle' ? onArcs : onPoster)(c);
  raise('label', label); raise('accent', bars); return out;
}
/** Which numbers belong together: how far and how high on the left, how long and when on the right. Without one of the two, the others are shared out. */
function pairs(on, facts, alone) {
  const far = on.filter(k => k === 'km' || k === 'climb' || k === 'pace'), when = on.filter(k => k === 'time' || k === 'date'), [north, east] = on.includes('coords') ? facts.coords.split('   ') : [], L = far.map(k => facts[k]).concat(north || []), R = when.map(k => facts[k]).concat(east || []);
  if (alone) { if (!R.length && L.length > 1) R.push(...L.splice(Math.ceil(L.length / 2))); else if (!L.length && R.length > 1) L.push(...R.splice(0, Math.ceil(R.length / 2))); } return [L, R];
}

/** A hexagon: the name on the side towards the reader, the numbers on the two sides beside it, a second line on the far side. */
function onSides(c) {
  const { design, lay, font, f, min, S, T, code, words: w, put } = c, R = S / 2, line = lay.lineW, apart = b => R * Math.sqrt(3) / 2 - (b - line) / 2, band = lay.border - line - 2 * c.edge, mid = apart(lay.border), foot = Math.max(lay.border, lay.caption || 0), deep = foot - line - 2 * c.edge, low = apart(foot), has = s => !lay.tile || lay.tile.slots.includes(s);      // a tile has a frame only where it has no neighbour
  const across = h => 2 * (mid - h) * Math.tan(Math.PI / 6), side = cap => across(cap / 2) - Math.min(5, S * 0.04), at = (slot, l, dir, along = 0, extra) => { const a = dir * Math.PI / 180, up = dir > 0, deg = up ? dir - 90 : dir + 90, d = deg * Math.PI / 180, r = up ? mid - (l.shift || 0) : mid + (l.shift || 0); put(slot, l, r * Math.cos(a) + along * Math.cos(d), r * Math.sin(a) + along * Math.sin(d), deg, extra); };
  const big = Math.min(band * 0.9, w.big), high = Math.min(band * 0.8, 13), wide = code ? flagWidth(code, high) : 0, lead = code ? wide + Math.max(4, band * 0.4) : 0, sides = { left: -150, right: -30, upperLeft: 150, upperRight: 30, top: 90 }, say = {};
  // the name
  const typedIn = (s, W) => inBand(font, f, s, W, Math.max(N, w.need(s)), min, band), second = W => { const [s, cap] = secondOf(w, big, name?.cap); return inBand(font, f, s, W, cap, min, band); }; let N = Math.max(w.low, big * SECOND); const alone = !w.on.length && !w.runs.length && !Object.keys(sides).some(s => T[s]?.trim());
  const under = h => alone ? Math.max(2 * (low - h) * Math.tan(Math.PI / 6) - 3.6, S - 2 * (low + Math.min(0, -h)) * Math.tan(Math.PI / 6) - 9) : 2 * (low - h) * Math.tan(Math.PI / 6) - 3.6;      // without numbers beside it a name has the whole width of the frame there
  let name = w.titles.length ? named(font, f, w.titles, side(big), under, deep, big, min) : null; if (name) N = Math.max(w.low, Math.min(N, name.cap * CLOSEST));
  // The flag stands before the second line on the far side; where that would get too long, before the name, or alone on a free side.
  const away = code && w.sub && second(side(high) - lead).small, near = away && name?.lines.length === 1 ? named(font, f, w.titles, side(Math.max(big, high)) - lead, () => 0, band, big, min) : null, flagged = near && !near.small && near.cap > name.cap * 0.8 && near.lines.length === 1;
  if (flagged) { name = near; const l = name.lines[0]; at('title', l, -90, lead / 2); c.flag(-(lead + l.width) / 2 + wide / 2, -mid, high); }
  else if (name) c.title(name, 0, -low - name.shift - ((name.lines.length - 1) * name.pitch + name.cap) / 2);
  // texts that somebody typed for a side, then the numbers on the free ones
  const own = Object.keys(sides).filter(s => s !== 'top' && T[s] !== undefined); for (const s of own) { say[s] = '-'; if (T[s].trim() && has(s)) at(s, typedIn(worded(f, T[s], N, min), side(N)), sides[s]); }
  if (away && !flagged) { const lone = ['upperLeft', 'upperRight'].find(s => !say[s] && has(s)); if (lone) { const a = sides[lone] * Math.PI / 180; say[lone] = '-'; c.flag(mid * Math.cos(a), mid * Math.sin(a), high, sides[lone] - 90); } }
  const typed = say.left || say.right, [L, Q] = pairs(w.on, w.facts, !typed && !w.runs.length), upper = s => !say[s] && has(s), row = items => ({ items, W: side });
  if (say.left) L.length = 0; if (say.right) Q.length = 0; const n = L.length, all = [...L, ...Q];
  if (all.length === 1 && !typed && !w.runs.length && !w.sub && !code && !f.scale && has('top')) { const l = rowsOf(font, f, [row(all)], N, w.low, min); if (l) { at('facts', l[0], 90); say.top = '-'; all.length = 0; } }
  if (all.length) {
    let done = false; for (const [q, gone] of shorter(all)) {
      const [a, b] = [q.slice(0, n), q.slice(n)], plans = [[['left', a], ['right', b]]]; for (const k of [1, 2]) if ((a.length > k || b.length > k) && k <= Math.max(a.length, b.length)) plans.push([...(a.length > k && upper('upperLeft') ? [['upperLeft', a.slice(0, k)], ['left', a.slice(k)]] : [['left', a]]), ...(b.length > k && upper('upperRight') ? [['right', b.slice(0, k)], ['upperRight', b.slice(k)]] : [['right', b]])]);
      for (const p of plans) { const on = p.filter(t => t[1].length), l = rowsOf(font, f, on.map(t => row(t[1])), N, w.low, min); if (!l) continue; on.forEach(([s], i) => { say[s] = '-'; at(s, l[i], sides[s]); }); c.noRoom(gone); done = true; break; } if (done) break;
    }
    if (!done) c.noRoom(all);
  }
  // The scale bar stands on a free side near the reader. High ground could hide it on the far sides, so there it only goes when somebody asked for it.
  const here = hasScale(design) && ['right', 'left', ...(f.scale ? [w.sub || code ? '' : 'top', 'upperRight', 'upperLeft'] : [])].find(s => s && !say[s] && has(s) && (s !== 'right' || !w.runs.length)), bar = here && scaleBar(design, lay, font, f, min, N * 0.86, side(N) * 0.6); if (bar) { say[here] = '-'; at('', bar, sides[here]); }
  // The runs: on the lower right side, or shared out evenly to more sides where that makes them much bigger. They read clockwise. Too many of them stand closer together, as many as go.
  if (w.runs.length && T.right === undefined) {
    const free = ['right', 'upperRight', 'top', 'upperLeft'].filter(s => has(s) && !say[s] && (s !== 'top' || !w.sub && !code)), all = w.runs, close = band - Math.min(0.6, band * 0.06), whole = band + 2 * c.edge - 0.6;
    const grid = (q, H, cap = N) => {      // letters that hang below the last row or reach above the first one stay on the frame as well
      const set = H => gridOf(font, f, q, h => across(h / 2) - 4, H, cap, w.low, min), ends = g => [0, 1].map(k => Math.max(0, ...g.lines.filter((_, i) => i % g.rows === (k ? g.rows - 1 : 0)).map(l => reach(l)[k])));
      let g = set(H); if (!g) return g; let e = ends(g); if (g.high + e[0] + e[1] > whole) { const s = set(whole - e[0] - e[1]); if (s) { g = s; e = ends(g); } } g.move = shifted(e, g.high, whole); return g;
    }; let best = null;
    for (const H of [band + 2 * c.edge - airOf(w.low), close]) for (let m = 1; m <= free.length && (H !== close || !best); m++) { const n = Math.ceil(all.length / m), l = Array.from({ length: m }, (_, i) => all.slice(i * n, i * n + n)); if (!l[m - 1].length) break; const g = l.map(q => grid(q, H)), cap = Math.min(...g.map(v => v ? v.cap : 0)); if (cap && (!best || cap > best.cap * 1.3)) best = { l, cap, H }; }
    if (!best) { const l = []; let left = all; for (const _ of free) { let n = left.length; while (n > 0 && !grid(left.slice(0, n), close)) n--; if (!n) break; l.push(left.slice(0, n)); left = left.slice(n); if (!left.length) break; } best = { l, cap: Math.min(...l.map(q => grid(q, close).cap)), H: close }; c.lost(left.length); }
    const on = ['upperLeft', 'top', 'upperRight', 'right'].filter(s => free.slice(0, best.l.length).includes(s)); let row = 0;
    best.l.forEach((q, i) => { const s = on[i], g = grid(q, best.H, best.cap); say[s] = '-'; g.lines.forEach((l, i) => { l.shift = i % g.rows * g.pitch + g.cap / 2 - g.high / 2 + g.move; at('runs', l, sides[s], -g.all / 2 + Math.floor(i / g.rows) * (g.w + g.gut) + g.w / 2, { row: row++ }); }); });
  }
  // the far side: the flag and a second line of text
  if (code && !c.out.flag) { const l = w.sub ? second(side(high) - lead) : null, gap = l ? Math.max(4, band * 0.4) : 0, x = -(wide + (l ? gap + l.width : 0)) / 2; c.flag(x + wide / 2, mid, high); if (l) at('subtitle', l, 90, x + wide + gap + l.width / 2); }
  else if (w.sub) at('subtitle', second(side(Math.min(band * 0.9, lineOf(w, w.sub, big)))), 90);
}

/** A circle: the name at the bottom, the numbers left and right of it, a second line around the top. */
function onArcs(c) {
  const { lay, font, f, min, S, T, code, words: w, arc } = c, line = lay.lineW, band = lay.border - line - 2 * c.edge, mid = S / 2 - lay.border + line + c.edge + band / 2, rad = Math.PI / 180, big = Math.min(band * 0.9, w.big), high = Math.min(band * 0.8, 13), wide = code ? flagWidth(code, high) : 0, lead = code ? wide + Math.max(4, band * 0.4) : 0;
  const long = deg => (mid - big / 2) * deg * rad, put = (slot, l, deg) => arc(slot, l, deg > 0 ? mid - (l.shift || 0) : mid + (l.shift || 0), deg); let N = Math.max(w.low, big * SECOND), name = null;
  for (const deg of [118, 150, 215]) if (w.titles.length && (!name || name.small || name.cap < big * 0.86)) for (const s of w.titles) { const l = inBand(font, f, s, long(deg) - lead, big, min, band); if (!name || name.small && !l.small || (name.small || !l.small) && l.cap > name.cap * 1.05) name = l; if (!l.small) break; }
  const title = name ? name.width : 0, half = (title + (title && lead) || wide) / 2 / mid / rad; if (name) { N = Math.max(w.low, Math.min(N, name.cap * CLOSEST)); put('title', name, -90 + lead / 2 / mid / rad); } if (code) c.flag(-mid * Math.sin((half - wide / 2 / mid / rad) * rad), -mid * Math.cos((half - wide / 2 / mid / rad) * rad), high, -(half - wide / 2 / mid / rad));
  // Left and right of the name: numbers, or what somebody typed there. Their middles stand where those of the sides of a hexagon are, further out only beside a long name, and close to a short one when that makes room for what stands around the top.
  const gap = Math.max(7, N * 1.6) / mid / rad, most = 94, free = n => (mid - n / 2) * (most - half - gap) * rad; let beside = [], near = false, rest = [];
  const seats = () => beside.map(([l, s, dir]) => { const h = l.width / 2 / mid / rad, next = half + gap + h; return { l, s, h, deg: dir * (near ? next : Math.max(next, Math.min(60, most - h))) }; }), draw = () => { for (const { l, s, deg } of seats()) put(s, l, -90 + deg); };
  const over = deg => Math.min(deg, 360 - 2 * (Math.max(half, ...seats().map(q => Math.abs(q.deg) + q.h)) + gap)), closer = (set, better) => { const a = set(); if (!beside.length || !better(null, a)) return a; near = true; const b = set(); if (better(a, b)) return b; near = false; return a; };      // over: how much of the circle is free above them
  const typed = ['left', 'right'].filter(s => T[s] !== undefined), own = s => worded(f, T[s], N, min), text = (s, W, cap = N) => inBand(font, f, s, W, Math.max(cap, w.need(s)), min, band), above = (s, cap) => closer(() => text(s, long(over(200)), cap), (a, b) => a ? b.cap > a.cap * 1.05 || a.small && !b.small : b.small || b.cap < cap * 0.8);
  if (typed.length) { const room = free(N), on = typed.filter(s => T[s].trim()); if (room > N) beside = on.map(s => [text(own(s), room), s, s === 'left' ? -1 : 1]); else for (const s of on) c.say(s, T[s].trim(), { gone: true }); }
  const [L, Q] = T.top !== undefined && !typed.length ? [[], []] : pairs(w.on, w.facts, !typed.length); if (typed.includes('left')) L.length = 0; if (typed.includes('right')) Q.length = 0;
  if (L.length + Q.length) {
    const n = L.length, all = [...L, ...Q]; rest = all; if (free(w.low) > 0) for (const q of [all, all.map(shortDate), all.map(tight)]) { const on = [[q.slice(0, n), 'left', -1], [q.slice(n), 'right', 1]].filter(t => t[0].length), l = rowsOf(font, f, on.map(t => ({ items: t[0], W: free })), N, w.low, min); if (l) { const r = l.map(reach), shift = shifted([Math.max(...r.map(v => v[0])), Math.max(...r.map(v => v[1]))], l[0].cap, band); beside = l.map((v, i) => [Object.assign(v, { shift }), on[i][1], on[i][2]]); rest = []; break; } }
  }
  // around the top: the second line, several runs, and numbers without room beside the name
  if (T.top !== undefined) { const s = worded(f, T.top, (name?.cap || big) * CLOSEST, min), l = s && above(s, lineOf(w, s, name?.cap || big)); draw(); if (l) put('top', l, 90); c.noRoom(rest); c.lost(w.runs.length); return; }
  const runs = w.runs.map(run => ({ run })), items = [...rest, ...runs], full = q => [...(w.sub ? [{ say: w.sub }] : []), ...q], least = Math.max(w.low, w.sub ? w.need(w.sub) : 0);
  const reads = q => { for (let n = Math.max(N, least), i = 0; i < 4 && n >= least; i++) { const l = rowsOf(font, f, [{ items: full(q), W: n => (mid - n / 2) * over(240) * rad }], n, least, min)?.[0]; if (!l) return null; const [a, b] = reach(l), high = l.cap + a + b, room = band + 1.4; if (high <= room) return l; n = l.cap > least + 0.01 ? Math.max(least, l.cap * room / high * 0.99) : 0; } return null; };
  const all = () => {
    if (runs.length) for (let n = rest.length; n >= 0; n--) for (let k = runs.length; k > 0; k--) { const l = reads([...rest.slice(0, n), ...runs.slice(0, k)]); if (l) return { l, gone: [...rest.slice(n), ...Array(runs.length - k).fill(0)] }; }
    else for (const [q, gone] of shorter(rest)) { const l = reads(q); if (l) return { l, gone }; } return { gone: items };
  };
  /** The runs on two lines, one around the other: the second line of text on the outer one, where all of them fit on the inner one, else half of everything on each. */
  const twice = () => {
    const H = band + 2 * c.edge - 2.4, W = (mid - H / 2) * over(240) * rad, onto = (a, b) => { const [p, q] = [reach(a), reach(b)], cap = Math.min(a.cap, b.cap), tight = a.cap + b.cap + Math.max(min * 1.6, cap * 0.42, p[1] + q[0] + 0.5), high = tight + Math.min(cap * 0.25, Math.max(0, H - tight - p[0] - q[1]) / 3); return high + p[0] + q[1] < H + 1.4 && { high, move: shifted([p[0], q[1]], high, H) }; };
    for (let k = items.length; k > rest.length; k--) {
      const some = items.slice(0, k), gone = Array(items.length - k).fill(0), line = full(some), half = Math.ceil(line.length / 2);
      if (w.sub) { const [s, cap] = secondOf(w, big, name?.cap), a = text(s, W, Math.min(cap, H - w.low * 1.42)), b = !a.small && rowsOf(font, f, [{ items: some, W: () => W }], Math.min(N, (H - a.cap) / 1.42), w.low, min)?.[0], at = b && onto(a, b); if (at) return { rows: [['subtitle', a], ['runs', b]], gone, cap: b.cap, ...at }; }
      const l = line.length > 1 && rowsOf(font, f, [line.slice(0, half), line.slice(half)].map(items => ({ items, W: () => W })), Math.min(N, H / 2.42), least, min), at = l && onto(...l); if (at) return { rows: [['runs', l[0]], ['runs', l[1], { row: half - (line.length - k) - rest.length }]], gone, cap: l[0].cap, ...at };
    }
    return { gone: items };
  };
  const one = closer(all, (a, b) => a ? b.gone.length < a.gone.length : b.gone.length > 0), was = near; let two = null; if (runs.length && (one.gone.length || one.l.cap < N * 0.8)) { near = false; two = closer(twice, (a, b) => a ? b.gone.length < a.gone.length : b.gone.length > 0); if (!two.rows || two.gone.length > one.gone.length || two.gone.length === one.gone.length && two.cap < one.l.cap * 1.1) { two = null; near = was; } }
  const { l, gone } = two || one, alone = !l && !two && w.sub ? above(...secondOf(w, big, name?.cap)) : null; draw(); if (two) { const [a, b] = two.rows, r = mid - two.move; arc(a[0], a[1], r + (two.high - a[1].cap) / 2, 90, a[2]); arc(b[0], b[1], r - (two.high - b[1].cap) / 2, 90, b[2]); }
  c.noRoom(gone.filter(Boolean).filter(t => !t.run)); c.lost(gone.filter(t => t === 0 || t.run).length); if (l) { l.shift = shifted(reach(l), l.cap, band); put(runs.length ? 'runs' : 'top', l, 90); } else if (alone) put('subtitle', alone, 90);
}

/** The runs in columns, as many as fit, and drawing them around the middle x, or on a poster from its left edge x0 to the right one. y: the foot of the lowest row. */
const manyRuns = (c, W, H, cap) => { const { font, f, min, words: w } = c; let n = w.runs.length, g = null; while (n > 0 && !(g = gridOf(font, f, w.runs.slice(0, n), () => W, H, cap, w.low, min, true))) n--; return g && Object.assign(g, { n, lost: w.runs.length - n }); };
const drawRuns = (c, g, y, x, x0) => { const step = x0 === undefined || g.cols < 2 ? g.w + g.gut : (c.W - g.w) / (g.cols - 1), from = x0 ?? x - g.all / 2; g.lines.forEach((l, i) => c.put('runs', l, from + Math.floor(i / g.rows) * step + (x0 === undefined ? g.w : l.width) / 2, y + g.high - g.cap / 2 - i % g.rows * g.pitch, 0, { row: i })); };

/** A block under the map, all of it around the middle: the name, the second line, the numbers or the runs. */
function inBlock(c) {
  const { lay, font, f, min, T, code, words: w, put } = c, { room, big } = c.seat, y0 = lay.full[1], top = lay.box[1] - lay.lineW - y0, own = T.left, typed = (own || '').trim(), far = w.runs.length && own === undefined ? w.on.map(k => w.facts[k]) : [], all = own !== undefined || w.runs.length ? [] : w.on.flatMap(k => w.facts[k].split('   '));
  /** The block with everything in it that `keep` allows, or null when it is too high. k: how much smaller than it would like to be; edge: how much air there has to be, as a stroke that prints. */
  const tryIt = (k, keep, edge) => {
    let told = {}, some = false; const line = (slot, l, air) => { const [up, down] = reach(l); return { h: l.cap, w: l.width, up, down, air, small: l.small, draw: y => put(slot, l, 0, y + l.cap / 2) }; }, mixed = (q, free, N) => rowsOf(font, f, [{ items: [...(w.sub ? [{ say: w.sub }] : []), ...q], W: () => free }], N, Math.max(w.low, w.sub ? w.need(w.sub) : 0), min)?.[0];
    const make = {
      name(free, cap) {
        if (!w.titles.length) return code ? { h: cap, w: flagWidth(code, cap), up: 0, down: 0, air: 0, cap, draw: y => c.flag(0, y + cap / 2, cap) } : null; const beside = h => code ? flagWidth(code, h) + h * 0.55 : 0, W = free - beside(cap);
        const n = nameIn(c, W, top * 0.7, cap), h = n.cap + (n.lines.length - 1) * n.pitch, fh = Math.min(h, cap), wide = Math.max(...n.lines.map(l => l.width)); return { h, w: wide + beside(fh), up: reach(n.lines[0])[0], down: reach(n.lines.at(-1))[1], air: 0, cap: n.cap, draw: y => { c.title(n, beside(fh) / 2, y); if (code) c.flag(-(wide + beside(fh)) / 2 + flagWidth(code, fh) / 2, y + h / 2, fh); } };
      },
      second(free, [s, M], N) {      // with the distance and the climb when the runs take their usual place
        delete told.second; const air = AIR.second * big; if (!w.sub && !far.length) return null; if (!keep.second) { told.second = () => { if (w.sub) c.say('subtitle', w.sub, { gone: true }); c.noRoom(far); }; return null; }
        if (far.length) for (const [q, gone] of shorter(far)) { const l = mixed(q, free, N); if (l) { told.second = () => c.noRoom(gone); return line(w.sub ? 'subtitle' : 'facts', l, air); } } if (far.length) told.second = () => c.noRoom(far); return w.sub ? line('subtitle', fitText(font, f, s, free, M, min), air) : null;
      },
      numbers(free, N) {
        delete told.numbers; const air = AIR.numbers * big; if (!keep.numbers) { told.numbers = () => { if (typed) c.say('left', typed, { gone: true }); c.noRoom(all); if (own === undefined) c.lost(w.runs.length); }; return []; }
        if (own !== undefined) return typed ? [line('left', fitText(font, f, worded(f, typed, N, min), free, N, min), air)] : [];
        if (w.runs.length) { const g = manyRuns(c, free, Math.max(w.low, top - (AIR.top + AIR.foot) * big * k * 0.8 - (w.titles.length ? big * k + air : 0) - (keep.second && (w.sub || far.length) ? (far.length ? N : secondOf(w, big * k)[1]) + AIR.second * big : 0)), N); if (!g) { told.numbers = () => c.lost(w.runs.length); return []; } told.numbers = () => c.lost(g.lost); some = true; return [{ h: g.high, w: g.all, up: 0, down: 0, air, draw: y => drawRuns(c, g, y, 0) }]; }
        const set = (q, gone, two) => { const h = Math.ceil(q.length / 2), l = rowsOf(font, f, (two ? [q.slice(0, h), q.slice(h)] : [q]).map(items => ({ items, W: () => free })), N, two ? w.low : Math.max(w.low, N * (keep.numbers > 1 ? ONE : 0)), min); told.numbers = () => c.noRoom(gone); return l && l.map((v, i) => line('facts', v, i ? v.cap * 0.62 : air)); };
        for (const [q, gone] of all.length ? shorter(all) : []) { const two = keep.numbers > 1 && q.length > 1, l = two && !oneRow(f, q, free, N, w.low, min) ? set(q, gone, true) || set(q, gone) : set(q, gone) || (two ? set(q, gone, true) : null); if (l) { some = true; return l; } } told.numbers = () => c.noRoom(all); return [];
      },
    };
    const cap = big * k, rows = block(w, make, room, cap, AIR.foot * cap, edge), done = () => { for (const t in told) told[t](); }; if (keep.numbers && !some && (all.length || w.runs.length && own === undefined)) return null; if (!rows.length) return done;
    let s = 1.1, p, a; do { s -= 0.1; p = stacked(rows, room, AIR.foot * cap * s, edge, s); a = Math.max(AIR.top * cap * s, rows[0].up + edge * 2); } while (p.high + a > top + 0.05 && s > 0.55); if (p.high + a > top + 0.05) return null;
    return () => { const lift = (top - p.high - a) / 2; rows.forEach((r, i) => r.draw(y0 + p.at[i] + lift)); done(); };
  };
  for (const edge of [min, min * 0.6]) for (const keep of [{ second: 1, numbers: 2 }, { second: 1, numbers: 1 }, ...(w.sub ? [{ second: 1 }] : []), { numbers: 2 }, { numbers: 1 }, { second: 1 }, {}]) for (let k = 1; k > 0.5; k -= 0.1) { const draw = tryIt(k, keep, edge); if (draw) return draw(); }      // real accents may stand out more than the frame has left room for: then with less air
  if (w.titles.length) c.say('title', w.titles[0], { gone: true }); if (w.sub) c.say('subtitle', w.sub, { gone: true }); if (typed) c.say('left', typed, { gone: true }); c.noRoom([...far, ...all]); if (own === undefined) c.lost(w.runs.length);
}

/**
 * A poster: the name large on the left, a second line, the climb as a line, and the numbers from edge to edge at the foot. The name gets smaller when that makes room for more below it;
 * where even that does not help, the numbers go first, then the runs, and the second line last.
 */
function onPoster(c) {
  const { design, lay, font, f, min, S, T, code, words: w, put } = c, [x0, y0, x1] = lay.full, m = lay.margin + Math.max(1, S * 0.008), W = c.W = x1 - x0 - 2 * m, x = x0 + m, top = lay.box[1] - lay.lineW, foot = y0 + lay.margin * 1.05, left = (slot, l, y, at = x) => put(slot, l, at + l.width / 2, y + l.cap / 2);
  const own = T.left !== undefined, typed = own ? T.left.trim() : '', all = own ? [] : w.on.flatMap(k => w.facts[k].split('   ')), runs = !own && w.runs.length, e = f.profile && design.route?.ele?.length > 8 ? design.route.ele : null; let full = 0;
  /** The numbers at the foot of the poster, in the first way that has room: [the lines: [line, how far from the left edge, its row], what is missing]. free: how much height there is. */
  const numbers = (N, free) => {
    const spread = q => { for (let k = Math.max(N, w.low); ; k = Math.max(w.low, k * 0.95)) { const L = q.map(t => figures(font, f, [t], k, min)), gap = (W - L.reduce((a, l) => a + l.width, 0)) / Math.max(1, q.length - 1); if (gap > k * 1.2 || q.length === 1 && gap >= 0) return L.map((l, i) => [l, L.slice(0, i).reduce((a, v) => a + v.width + gap, 0), 0]); if (k <= w.low) return null; } };
    const two = q => { const n = Math.ceil(q.length / 2), step = (W + N) / n, L = q.map(t => figures(font, f, [t], w.low, min)); return q.length > 1 && L.every(l => l.width < step - w.low) ? L.map((l, i) => [l, i % n * step, i < n ? 1 : 0]) : null; };      // two rows, in columns
    const ways = [...shorter(all)], deep = free > w.low * 3, tries = [...ways.slice(0, 3).map(t => [spread, t]), ...(deep ? [[two, ways[0]]] : []), ...ways.slice(3).flatMap(t => [[spread, t], ...(deep ? [[two, t]] : [])])]; for (const [how, [q, gone]] of tries) { const set = how(q); if (set) return [set, gone]; } return [null, all.map(text => ({ text }))];
  };
  /** All that `keep` allows, with a name k times as large as it would like to be: {draw, cost: how much that leaves to be wished for}, or null when the lines from above meet those from below. */
  const tryIt = (k, keep) => {
    const big = w.big * k, high = big * 0.86, wide = code ? flagWidth(code, high) : 0, free = W - (code ? wide + high * 0.5 : 0), draw = []; let N = Math.max(w.low, S * 0.031), y = top - AIR.top * big, down = null, low = foot, lost = 0;
    // the flag stands on the right, level with the name
    const n = w.titles.length ? named(font, f, w.titles, free, () => free, Math.max(S * 0.17, w.need(w.titles.at(-1)) * 3.2 + 1), big, min) : null, flag = v => { if (code) draw.push(() => c.flag(x + W - wide / 2, v, high)); };
    if (n) { y = Math.min(y, top - reach(n.lines[0])[0] - min * 2); flag(y - Math.max(high, n.cap) / 2); const up = y -= n.cap + (n.lines.length - 1) * n.pitch; draw.push(() => c.title(n, x, up, 1)); down = reach(n.lines.at(-1))[1]; full ||= n.cap; if (code) down = Math.max(down, high - n.cap - (n.lines.length - 1) * n.pitch); N = Math.max(w.low, Math.min(N, n.cap * CLOSEST)); } else if (code) { flag(y - high / 2); y -= high; down = 0; }
    if (w.sub && !keep.sub) draw.push(() => c.say('subtitle', w.sub, { gone: true }));
    if (w.sub && keep.sub) { const [s, cap] = secondOf(w, big, n?.cap), l = fitText(font, f, s, W, Math.max(w.need(s), cap * 0.88), min), [a, b] = reach(l); y -= (down === null ? 0 : Math.max(big * 0.5, down + a + min * 2)) + l.cap; const at = y; draw.push(() => left('subtitle', l, at)); y -= b; } else y -= down || 0;
    const air = Math.max(big * 0.34, N * 0.6, min * 3);
    if (typed) { if (keep.numbers) { const l = fitText(font, f, worded(f, typed, N, min), W, N, min), d = Math.max(0, reach(l)[1] - lay.margin * 0.5); draw.push(() => left('left', l, foot + d)); low = foot + d + l.cap + reach(l)[0]; } else draw.push(() => c.say('left', typed, { gone: true })); }
    else if (all.length) {
      const [set, gone] = keep.numbers ? numbers(N, y - foot - air) : [null, all.map(text => ({ text }))]; if (keep.numbers && !set) return null; lost += gone.filter(t => !t.short).length; draw.push(() => c.noRoom(gone));
      if (set) { const h = Math.min(...set.map(t => t[0].cap)), pitch = h * 1.7; draw.push(() => { for (const [l, at, up] of set) left('facts', l, foot + up * pitch, x + at); }); low = foot + h + (set.some(t => t[2]) ? pitch : 0); }
    }
    if (runs) { const at = low > foot ? low + N * 0.9 : foot, room = y - at - air, g = keep.runs && room >= w.low ? manyRuns(c, W, e ? Math.max(w.low, room * 0.6) : room, N) : null; if (keep.runs && !g) return null; const less = g ? g.lost : runs; lost += less; if (g) { draw.push(() => drawRuns(c, g, at, 0, x)); low = at + g.high; } draw.push(() => c.lost(less)); }
    if (low > foot && y - low < air) return null; if (y < foot) return null;
    // the climb as a raised line in the colour of the route; below a painting the route has the colour of the plate, so the line takes that of the thin line around the map
    if (e) { const side = Math.max(big * 0.34, 3.4), h = Math.min(y - low - 2 * side, S * 0.15); if (h > 5) { const at = low + (y - low - h) / 2, t = Math.max(lay.F.wall, S * 0.0056), n = 160, lo = Math.min(...e), hi = Math.max(...e), rg = Math.max(hi - lo, 30), P = []; for (let i = 0; i <= n; i++) { const u = i / n * (e.length - 1), k = Math.min(e.length - 2, u | 0); P.push([x + W * i / n, at + t / 2 + (e[k] + (e[k + 1] - e[k]) * (u - k) - lo) / rg * (h - t)]); } draw.push(() => { c.raise(onOne(design) ? 'accent' : 'route', [ribbon(P, t)]); c.out.profile = [x, at, W, h]; }); } }
    return { draw, cost: lost * 0.15 + (n ? 1 - n.cap / full + (n.cap < N * 1.05 ? 0.3 : 0) : 1 - k) };
  };
  let last = null; for (const keep of [{ sub: 1, numbers: 1, runs: 1 }, ...(runs ? [{ sub: 1, runs: 1 }] : []), { sub: 1 }, { numbers: 1, runs: 1 }, ...(runs ? [{ runs: 1 }] : []), {}]) {
    if (!w.sub && keep.sub && !keep.numbers && !keep.runs) continue; let best = null; for (let k = 1; k > 0.44; k -= 0.05) { const r = tryIt(k, keep); if (!r) continue; if (!best || r.cost < best.cost - 1e-6) best = r; if (best.cost < 1e-6) break; }
    if (best) { last = best; break; }
  }
  if (!last) last = { draw: [] }; for (const d of last.draw) d();
}
/** A line of a given thickness along points that go from left to right. */
function ribbon(P, t) { const off = P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], s = (b[1] - a[1]) / (b[0] - a[0]); return t / 2 * Math.sqrt(1 + s * s); }); return [...P.map((p, i) => [p[0], p[1] - off[i]]), ...P.map((p, i) => [p[0], p[1] + off[i]]).reverse()]; }

/** Outline moved outwards by d, with the same number of corners. */
export const grow = (poly, d) => d ? inset(poly, -d) : poly;

/** A scale bar with its length written behind it, as a line of text. */
function scaleBar(design, lay, font, f, min, cap, most) {
  const mi = design.units === 'mi', unit = mi ? 1609.344 : 1000, low = Math.max(minCap(font, '40', min), minCap(font, small(f) ? 'km' : 'KM', min)); let best = null; cap = Math.max(cap, low);
  for (const n of [0.1, 0.2, 0.25, 0.5, 1, 2, 3, 5, 10, 20, 50, 100, 200, 500]) {
    const w = n * unit * lay.scale, text = `${n < 1 && !mi ? n * 1000 : design.comma ? String(n).replace('.', ',') : n} ${n < 1 && !mi ? 'M' : mi ? 'MI' : 'KM'}`, l = figures(font, f, [text], cap, min); if (w + cap * 0.8 + l.width > most || w < 7) continue; best = { w, l, text };
  }
  if (!best) return null; const { w, l, text } = best, t = Math.max(min, cap * 0.16), tick = cap * 0.62, x = w + cap * 0.8;
  return { text, cap, width: x + l.width, letters: [{ x: 0, w, word: 'bar', rings: [[[0, 0], [w, 0], [w, tick], [w - t, tick], [w - t, t], [t, t], [t, tick], [0, tick]]] }, ...l.letters.map(q => ({ ...q, x: q.x + x, rings: place(q.rings, x, 0) }))] };
}
export { rect, bounds, disc, hexagon };
