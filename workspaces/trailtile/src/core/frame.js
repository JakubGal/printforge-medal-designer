// The frame: its plate, the raised texts on it, the thin coloured line, the scale bar and the height profile.
import { fitLine as fitOne, setLine, minCap, ringsOf, place, bend, printable } from './text.js';
import { rect, inset, bounds, disc, hexagon } from './layout.js';
import { factText } from './route.js';
import { hasScale } from './design.js';
import { FLAGS, flagWidth } from './flags.js';

/** Small words that must not hang at the end of a line: "Tour / du Mont Blanc", not "Tour du / Mont Blanc". */
const SMALL = /(^|\s+)(&|a|am|an|and|at|by|d|da|de|del|della|den|der|des|di|die|do|du|e|et|for|im|in|k|ku|la|le|les|na|nad|o|od|of|on|po|pod|pri|s|so|the|to|u|und|v|ve|vo|von|y|z|za|ze|zo|zu|zum|zur)$/i;

/** One line of text as big as it fits. What is too long is cut after a word, so nothing ever hangs over the edge of the print. */
function fitLine(font, s, o) {
  const whole = fitOne(font, s, o); if (!whole.small) return whole; const full = whole.text, words = full.split(/\s+/).filter(Boolean);
  const cut = t => { const l = fitOne(font, t.replace(/[\s\u2022,/-]+$/, '').replace(SMALL, ''), o); return l.small ? null : Object.assign(l, { small: true, full }); };
  for (let n = words.length - 1; n > 0; n--) { const l = cut(words.slice(0, n).join(' ')); if (l) return l; } for (let n = words[0].length - 1; n > 0; n--) { const l = cut(words[0].slice(0, n)); if (l) return l; } return Object.assign(fitOne(font, '', o), { small: true, full });
}
/** How far accents reach above the capitals, and how far letters such as J, Q or Ç hang below the line. */
const reach = l => { let hi = l.cap, lo = 0; for (const r of ringsOf(l)) for (const p of r) { if (p[1] > hi) hi = p[1]; if (p[1] < lo) lo = p[1]; } const t = l.cap * 0.07; return [hi - l.cap > t ? hi - l.cap : 0, -lo > t ? -lo : 0]; };
const over = l => reach(l)[0], under = l => reach(l)[1];
/** One line of text that stays inside a band of height H with its accents and hanging letters; `shift` is how far it moves down for them. */
function inBand(font, s, o, H) {
  o = { ...o, maxCap: Math.min(o.maxCap, H) }; let l = fitLine(font, s, o), [a, b] = reach(l); const all = l.cap + a + b;
  if (a + b && all > H * 0.92) { const c = fitLine(font, s, { ...o, maxCap: l.cap * H * 0.92 / all }); if (!c.small || l.small) { l = c; [a, b] = reach(l); } }
  const slack = Math.max(0, (H - l.cap) / 2), least = a - slack, most = slack - b; l.shift = least > most ? (least + most) / 2 : Math.min(Math.max(0, least), most); return l;
}
/** Where a long name can go on to a second line: after a space or a hyphen. */
const splits = s => [...s.matchAll(/[\s-]+(?=\S)/g)].map(m => [s.slice(0, m.index) + (m[0].includes('-') ? '-' : ''), s.slice(m.index + m[0].length)]).filter(t => t[0]);
/** A long name on two lines, or null. The first line is closer to the map, where a hexagon is narrower; `room` tells how wide it is h away from the middle of the band. */
function twoLines(font, s, room, H, maxCap, min) {
  let best = null; for (const t of splits(s)) {
    const P = t.map(q => printable(font, q)), low = Math.max(...P.map(q => minCap(font, q, min))), [[a0, d0], [b, d]] = P.map(q => reach(setLine(font, q, low, min)).map(v => v / low)), a = a0 + d, least = c => Math.max(min * 1.6, (b + d0) * c + 0.5); let cap = Math.min(maxCap, H / (2.42 + a * 0.7), (H - min * 1.6) / (2 + a * 0.7), (H + 0.3) / (2 + a + b + d0));
    if (cap < low) { if (low * (2 + a) + least(low) > H + 0.9) continue; cap = low; }
    for (let k = 0; k < 6; k++) {
      const gap = Math.max(least(cap), Math.min(cap * 0.42, H - cap * (2 + a * 0.6))), high = cap * 2 + gap, R = [room(high / 2), room(high / 2 - cap - gap)], L = t.map((q, i) => fitLine(font, q, { maxW: R[i], maxCap: cap, minW: min })); if (L.some(l => l.small)) break;
      const c = Math.min(L[0].cap, L[1].cap); if (c > cap * 0.995) { const v = c / (SMALL.test(t[0]) ? 1.4 : 1), wide = Math.max(L[0].width / R[0], L[1].width / R[1]); if (!best || v > best.v * 1.03 || (v > best.v * 0.97 && wide < best.wide)) best = { cap: c, v, wide, lines: L, pitch: c + gap, shift: Math.max(Math.min(0, (H - high) / 2 - d * c + 0.5), Math.min(a0 * c - 0.6 - (H - high) / 2, (H - high) / 2 - d * c + 0.5)) }; break; } if (c < low * 0.995) break; cap = c;
    }
  }
  return best;
}
/**
 * Several runs in a box: the rows and columns that allow the biggest letters, or null if there is no room. `room` tells how wide the box is
 * for lines that are h high together; `wide` prefers few long rows. The years go down the first column, then down the next.
 */
function gridOf(font, runs, room, H, maxCap, min, wide = false) {
  const say = gap => runs.map(r => printable(font, r.join(gap))), lowest = Math.max(...say(' ').map(s => minCap(font, s, min))), ends = say(' ').map(s => reach(setLine(font, s, lowest, min)).map(v => v / lowest)), a = Math.max(...ends.map(q => q[0])), b = Math.max(...ends.map(q => q[1])), between = c => Math.max(min * 1.6, c * 0.42, a + b ? c * (a + b) + min * 0.7 : 0), gut = c => Math.max(min * 6, c * 1.3); let best = null;
  for (let cols = 1; cols <= Math.min(runs.length, 6); cols++) {
    const rows = Math.ceil(runs.length / cols); if ((cols - 1) * rows >= runs.length) continue;
    const most = Math.min(Math.max(maxCap, lowest), H / (rows + Math.max(0.42, a + b) * (rows - 1) + (a + b) * 0.8), (H - (rows - 1) * min * 1.6) / (rows + (a + b) * 0.8)); if (most < lowest - 0.05) continue; let found = null;
    for (const gap of cols > 1 ? [' '] : ['   ', '  ', ' ']) {
      const texts = say(gap); let cap = Math.max(most, lowest);
      for (let k = 0; k < 6; k++) {
        const lines = texts.map(s => Object.assign(setLine(font, s, cap, min), { text: s })), w = Math.max(...lines.map(l => l.width)), high = rows * cap + (rows - 1) * between(cap), all = cols * w + (cols - 1) * gut(cap), free = room(high);
        if (all <= free) { found = { cap, rows, cols, lines, w, gut: gut(cap), pitch: cap + between(cap), high, all, up: a * cap, down: b * cap }; break; }
        if (cap <= lowest) break; cap = Math.max(lowest, cap * Math.min(0.98, free / all));
      }
      if (found) break;
    }
    if (found && (!best || (wide ? found.cap > best.cap * 0.97 : found.cap > best.cap * 1.12))) best = found;
  }
  return best;
}
const shortDate = s => { const m = /^(\d+) (\w+) (\d{4})$/.exec(s); return m ? `${m[1]}.${'JANFEBMARAPRMAYJUNJULAUGSEPOCTNOVDEC'.indexOf(m[2]) / 3 + 1}.${m[3]}` : s.replace(/^(\d+)\. (\d+)\. (\d{4})$/, '$1.$2.$3'); };
/** Shorter ways to write a number, because half a number would be a wrong one. `tight` says the same: the arrow already tells that it is a climb. `least` says less: the year, whole kilometres. */
const tight = s => shortDate(s).replace(/^(\u2191 [\d ]+) (M|FT)$/, '$1'), least = s => tight(s).replace(/^\d+\.\d+\.(\d{4})$/, '$1').replace(/^(\d{2,})[.,](\d+) (KM|MI)$/, (_, a, b, u) => `${Math.round(`${a}.${b}`)} ${u}`), WAYS = [s => s, shortDate, tight];
/** The same numbers in every way that may be printed, the best first: [texts, what is missing: {text, short}]. First all of them get shorter from the last one on, then the last one goes. */
function* shorter(q) { const less = t => least(t) !== tight(t); for (let n = q.length; n > 0; n--) { const some = q.slice(0, n); const gone = q.slice(n).map(text => ({ text })); for (const w of WAYS) yield [some.map(w), gone]; for (let k = n - 1; k >= 0; k--) if (less(q[k])) yield [some.map((t, i) => i < k ? tight(t) : least(t)), [...some.slice(k).filter(less).map(text => ({ text, short: least(text) })), ...gone]]; } }

/**
 * Everything of the frame as prisms, plus where each text sits (for clicking on it) and what did not fit.
 * Returns {prisms: [{role, rings, from, to}], texts: [{slot, text, x, y, w, h, deg, small}], warnings: [], flag: {code, x, y, h, deg}}; the flag is cut out later, see flags.js
 */
export function buildFrame(design, lay, font, lv) {
  const D = lay.D, f = design.frame, out = { prisms: [], texts: [], warnings: [] }, z0 = lv.rim, z1 = lv.rim + lv.text, up = s => (s || '').toLocaleUpperCase();
  if (lay.style === 'none') return out;
  out.prisms.push({ role: 'frame', rings: [lay.outer], from: 0, to: z0, plate: true });
  if (f.line) { const w = Math.max(D.id === 'fine' ? 0.5 : 0.85, lay.size * 0.0042), a = grow(lay.inner, 0.02 - 0.02), b = grow(lay.inner, w); out.prisms.push({ role: 'accent', rings: [b, a.slice().reverse()], from: z0 - 0.2, to: z1 }); lay.lineW = w; }
  if (lay.style !== 'text') return out;
  const label = [], line = f.line ? lay.lineW : 0, edge = 1.1;
  const put = (slot, l, rs, x, y, deg, extra) => { label.push(...rs); out.texts.push({ slot, text: l.text, x, y, w: l.width, h: l.cap, deg, small: !!l.small, ...extra }); if (l.small) out.warnings.push({ slot, text: l.full || l.text }); };
  const min = D.text, T = f.text, facts = factText(design), title = up(T.title ?? design.title), sub = up(design.subtitle), runs = f.runs.map(r => r.filter(Boolean).map(up)).filter(r => r.length), chosen = f.facts.filter(k => facts[k] && (!runs.length || k === 'km' || k === 'climb')), lost = n => { if (n > 0) out.warnings.push({ slot: 'runs', text: `${n} more` }); }, noRoom = q => { for (const t of q) out.warnings.push({ slot: 'facts', ...(typeof t === 'string' ? { text: t } : t) }); };

  // the flag stands before the texts of the upper side of a hexagon, and beside the name on the other shapes; there too where a second line would be cut because of it
  const code = f.flag in FLAGS ? f.flag : '', wide = h => code ? flagWidth(code, h) : 0, flag = (x, y, h, deg = 0) => { out.flag = { code, x, y, h, deg }; out.texts.unshift({ slot: 'flag', text: FLAGS[code][0], x, y, w: wide(h), h, deg, small: false }); };

  if (lay.shape === 'hexagon' || lay.shape === 'circle') {
    const cos = Math.sqrt(3) / 2, R = lay.size / 2, ap = lay.shape === 'hexagon' ? R * cos : R, inn = ap - lay.border, band = lay.border - line - 2 * edge, mid = inn + line + edge + band / 2, high = Math.min(band * 0.86, 13), lead = code ? wide(high) + Math.max(4, band * 0.4) : 0;
    const side = (cap, d = 0) => 2 * (mid - cap / 2 - d) * Math.tan(Math.PI / 6) - Math.min(5, lay.size * 0.04);              // usable length of one side
    const at = (slot, l, dir, along = 0) => { const top = dir > 0, h = l.cap, a = dir * Math.PI / 180, deg = top ? dir - 90 : dir + 90, base = top ? mid - h / 2 - (l.shift || 0) : mid + h / 2 + (l.shift || 0), c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180), x = along - l.width / 2; put(slot, l, place(ringsOf(l), base * Math.cos(a) + x * c, base * Math.sin(a) + x * s, deg), mid * Math.cos(a) + along * c, mid * Math.sin(a) + along * s, deg); };
    let small = Math.min(band * 0.62, 8);                                                               // the numbers, never bigger than the name
    const keepUnder = cap => { small = Math.min(small, Math.max(cap, min * 6)); };
    if (lay.shape === 'hexagon') {
      const cap = Math.min(band * 0.84, 11), l = inBand(font, title, { maxW: side(cap), maxCap: cap, minW: min }, band); 
      const two = l.small || title.length > 18 ? twoLines(font, title, h => 2 * (mid - h) * Math.tan(Math.PI / 6) - 3.6, band, cap, min) : null;
      const split = two && (l.small || two.cap > l.cap * 1.25), away = code && sub && fitLine(font, sub, { maxW: side(high) - lead, maxCap: small, minW: min }).small, near = away && title && !split ? inBand(font, title, { maxW: side(Math.max(cap, high)) - lead, maxCap: cap, minW: min }, band) : null, low = near && !near.small && near.cap > l.cap * 0.8 ? near : null;
      if (split) two.lines.forEach((q, i) => { const y = -(mid + (two.cap + two.pitch) / 2 + two.shift - (1 - i) * two.pitch); put('title', q, place(ringsOf(q), -q.width / 2, y), 0, y + two.cap / 2, 0); }); else if (low) { at('title', low, -90, lead / 2); flag(-(lead + low.width) / 2 + wide(high) / 2, -mid, high); } else if (title) at('title', l, -90);
      if (title) keepUnder(split ? two.cap : (low || l).cap);
      const sides = { left: -150, right: -30, upperLeft: 150, upperRight: 30 }, fit = s => inBand(font, s, { maxW: side(small), maxCap: small, minW: min }, band);
      const want = { left: chosen.filter(k => k === 'km' || k === 'climb' || k === 'pace'), right: chosen.filter(k => k === 'time' || k === 'date' || k === 'coords') }, say = {};
      for (const s of ['left', 'right']) {
        if (T[s] !== undefined) { say[s] = up(T[s]); continue; }
        if (s === 'right' && runs.length) continue;
        const all = want[s].map(k => facts[k]), upper = s === 'left' ? 'upperLeft' : 'upperRight', two = T[upper] === undefined, line = q => { for (const w of WAYS) { const l = fit(q.map(w).join('   ')); if (!l.small) return l.text; } return ''; };
        if (!all.length || (say[s] = line(all))) continue;
        for (let k = 1; two && k < all.length && !say[upper]; k++) { const a = line(all.slice(0, k)), b = line(all.slice(k)); if (a && b) [say[upper], say[s]] = [a, b]; }
        if (say[s]) continue; const own = all.map(t => line([t]) || (fit(least(t)).small ? '' : least(t))), have = own.map((t, i) => t ? i : -1).filter(i => i >= 0).slice(0, two ? 2 : 1);
        if (have.length) say[s] = own[have[have.length - 1]]; if (have.length > 1) say[upper] = own[have[0]]; noRoom(all.map((text, i) => have.includes(i) ? line([text]) ? null : { text, short: own[i] } : text).filter(Boolean));
      }
      for (const s of ['upperLeft', 'upperRight']) if (T[s] !== undefined) say[s] = up(T[s]);
      for (const s in say) if (say[s]) at(s, fit(say[s]), sides[s]);
      const barBy = flagged => hasScale(design) ? scaleBar(design, lay, font, min, Math.min(small, band * 0.5), flagged ? Math.min(side(small) * 0.5, side(high) - lead) * (sub ? 0.7 : 1) : side(small) * (sub ? 0.36 : 0.6)) : null; let bar = barBy(code && !low);
      // every run on the lower right side; only what finds no room there goes on to the next free sides
      if (runs.length && T.right === undefined) {
        const free = [['right', -30], ['upperRight', 30], ['top', 90], ['upperLeft', 150]].filter(([s]) => s === 'top' ? !sub && !bar && !code : !say[s]), room = h => 2 * (mid - h / 2) * Math.tan(Math.PI / 6) - 4, used = []; let left = runs.slice(), cap = small;
        for (const [s, dir] of free) { let n = left.length, g = null; while (n > 0 && !(g = gridOf(font, left.slice(0, n), room, band, cap, min))) n--; if (!g) break; say[s] = '-'; used.push([g, left.slice(0, n), dir]); cap = Math.min(cap, g.cap); left = left.slice(n); if (!left.length) break; }
        let k = 0; for (const [, own, dir] of used) {
          const g = gridOf(font, own, room, band, cap, min), upper = dir > 0, a = dir * Math.PI / 180, deg = upper ? dir - 90 : dir + 90, [c, s] = [Math.cos(deg * Math.PI / 180), Math.sin(deg * Math.PI / 180)];
          g.lines.forEach((l, i) => { const row = i % g.rows, col = Math.floor(i / g.rows), off = g.high / 2 - g.cap / 2 - row * g.pitch + (g.down - g.up) / 2, base = upper ? mid + off - g.cap / 2 : mid - off + g.cap / 2, u = -g.all / 2 + col * (g.w + g.gut) + (g.w - l.width) / 2, x = base * Math.cos(a) + u * c, y = base * Math.sin(a) + u * s; put('runs', l, place(ringsOf(l), x, y, deg), x + l.width / 2 * c - g.cap / 2 * s, y + l.width / 2 * s + g.cap / 2 * c, deg, { row: k++ }); });
        }
        lost(left.length);
      }
      const lone = away && !low ? ['upperLeft', 'upperRight'].find(s => !say[s]) : ''; if (lone) { const a = sides[lone] * Math.PI / 180; flag(mid * Math.cos(a), mid * Math.sin(a), high, sides[lone] - 90); bar = barBy(false); }
      // the top side: the flag, a second line of text and the scale bar, as far as there is room
      if (code && !out.flag) {
        const free = side(high), row = []; let b = bar, l = sub ? fitLine(font, sub, { maxW: free - lead - (b ? b.w + 6 : 0), maxCap: small, minW: min }) : null; if (l?.small && b) { b = null; l = fitLine(font, sub, { maxW: free - lead, maxCap: small, minW: min }); }
        row.push([wide(high), x => flag(x + wide(high) / 2, mid, high)]); if (l) row.push([l.width, x => put('subtitle', l, place(ringsOf(l), x, mid - l.cap / 2), x + l.width / 2, mid, 0)]); if (b) row.push([b.w, x => label.push(...place(b.rings, x, mid - b.h / 2))]);
        const all = row.reduce((n, q) => n + q[0], 0), gap = Math.max(4, Math.min(band * 1.5, (free - all) / (row.length + 1))); let x = -(all + gap * (row.length - 1)) / 2; for (const [w, draw] of row) { draw(x); x += w + gap; }
      } else if (sub) { const l3 = fitLine(font, sub, { maxW: side(small) - (bar ? bar.w + 6 : 0), maxCap: small, minW: min }); if (bar && !l3.small && l3.width + bar.w + 6 <= side(small)) { const all = l3.width + 6 + bar.w, x = -all / 2; put('subtitle', l3, place(ringsOf(l3), x, mid - l3.cap / 2), x + l3.width / 2, mid, 0); label.push(...place(bar.rings, x + l3.width + 6, mid - bar.h / 2)); } else at('subtitle', fit(sub), 90); }
      else if (bar) label.push(...place(bar.rings, -bar.w / 2, mid - bar.h / 2));
    } else {
      const arc = (s, cap, deg, top, slot, before = 0) => { const reach = (top ? mid - cap / 2 : mid + cap / 2) * deg * Math.PI / 180 - before, l = inBand(font, s, { maxW: reach, maxCap: cap, minW: min }, band), r = top ? mid - l.cap / 2 - l.shift : mid + l.cap / 2 + l.shift; put(slot, l, bend(l, 0, 0, r, top ? 90 : -90 + before / 2 / mid * 180 / Math.PI, top), 0, top ? mid : -mid, 0, { arc: true }); return l; };
      const big = Math.min(band * 0.84, 11), short = deg => !fitLine(font, title, { maxW: (mid + big / 2) * deg * Math.PI / 180 - lead, maxCap: big, minW: min }).small, t = title ? arc(title, big, short(150) ? 150 : 215, false, 'title', lead) : null, used = (t ? t.width + lead : wide(high)) / mid * 180 / Math.PI; if (t) keepUnder(t.cap);
      const room = Math.min(250, 340 - used), reach = (mid - small / 2) * room * Math.PI / 180, all = chosen.map(k => facts[k]), parts = runs.length ? runs.map(r => r.join(' ')) : all; let s = up(T.top);
      if (T.top === undefined) {
        const line = q => ['  \u2022  ', ' \u2022 '].map(gap => [sub, ...q].filter(Boolean).join(gap)).find(t => !fitLine(font, t, { maxW: reach, maxCap: small, minW: min }).small), before = runs.length ? all.slice() : []; s = '';
        while (before.length && !line([...before, ...parts])) before.pop();                                 // the distance and the climb stand before several runs, if there is room
        let gone = parts; for (const [q, not] of shorter(parts)) if ((s = line([...before, ...q]))) { gone = not; break; } s ||= sub; if (runs.length) { noRoom(all.slice(before.length)); lost(gone.length); } else noRoom(gone);
      }
      if (s) arc(s, small, room, true, 'top');
      if (code) { const a = t ? ((lead - wide(high)) / mid + t.width / (mid + t.cap / 2 + t.shift)) / 2 : 0; flag(-mid * Math.sin(a), -mid * Math.cos(a), high, -a * 180 / Math.PI); }
    }
  } else {
    // square and poster: a caption panel under the map
    const [x0, y0, x1] = lay.full, m = lay.margin + Math.max(1, lay.size * 0.008), W = x1 - x0 - 2 * m, bottom = y0 + lay.margin * 0.9, top = lay.box[1] - line - Math.max(2, lay.size * 0.018), H = top - bottom, poster = lay.shape === 'poster';
    const tall = Math.min(H * 0.2, lay.size * 0.065), beside = cap => code ? poster ? wide(tall) + tall * 0.55 : wide(cap) + cap * 0.55 : 0;
    const left = (slot, l, x, y, extra) => put(slot, l, place(ringsOf(l), x, y), x + l.width / 2, y + l.cap / 2, 0, extra);
    const parts = chosen.map(k => [k, facts[k]]), small = Math.max(minCap(font, 'M4', min), Math.min(H * (poster ? 0.13 : 0.24), lay.size * 0.034));
    /** The runs in columns, as many as fit, and drawing them from the left or around the middle. */
    const plan = (H, maxCap) => { let n = runs.length, g = null; while (n > 0 && !(g = gridOf(font, runs.slice(0, n), () => W, H, maxCap, min, true))) n--; lost(runs.length - n); return g; };
    const draw = (g, y, middle) => { const step = g.w + (middle ? g.gut : Math.max(g.gut, g.cols > 1 ? Math.min((W - g.all) / (g.cols - 1) + g.gut, g.w * 0.5) : 0)), x = middle ? -g.all / 2 : x0 + m; g.lines.forEach((l, i) => left('runs', l, x + Math.floor(i / g.rows) * step + (middle ? (g.w - l.width) / 2 : 0), y + g.high - g.cap - (i % g.rows) * g.pitch, { row: i })); };
    const digits = minCap(font, '4', min), own = T.left !== undefined, far = runs.length && !own ? parts.map(p => p[1]) : [];
    /** The second line: the one that was typed in, with the distance and the climb when the runs take their usual place. */
    const lineTwo = (cap, less = 0) => { const o = { maxW: W - less, maxCap: cap, minW: min }; for (const [q, gone] of shorter(far)) { const l = fitLine(font, (sub ? [sub, q.join('   ')] : [q.join('   ')]).join('  \u2022  '), o); if (!l.small) { noRoom(gone); return l; } } noRoom(far); return sub ? fitLine(font, sub, o) : null; }, two = sub ? 'subtitle' : 'facts', noLine = () => { if (sub) out.warnings.push({ slot: two, text: sub }); else noRoom(far); };
    /** The name on one line, or on two where it would be cut. */
    const name = (H, maxCap) => { const free = W - beside(Math.min(maxCap, H)), l = inBand(font, title, { maxW: free, maxCap, minW: min }, H), two = l.small ? twoLines(font, title, () => free, H, maxCap, min) : null, lines = two ? two.lines : [l], n = { lines, pitch: two ? two.pitch : 0, high: two ? two.cap + two.pitch : l.cap, over: over(lines[0]), under: under(lines[lines.length - 1]) }; n.all = n.high + n.over + n.under; return n; };
    const nothing = () => { if (own) out.warnings.push({ slot: 'left', text: up(T.left) }); else if (runs.length) lost(runs.length); else noRoom(parts.map(p => p[1])); };
    /** The numbers on one line, or on two; what still finds no room is told. */
    const numbers = most => {
      const all = parts.map(p => p[1]), line = q => ['   ', '  '].map(gap => fitLine(font, q.join(gap), { maxW: W, maxCap: small, minW: min })).find(l => !l.small);
      for (const [q, gone] of shorter(all)) { const one = line(q), h = Math.ceil(q.length / 2), two = !one && q.length > 1 && most > 1 ? [line(q.slice(0, h)), line(q.slice(h))] : null, k = one ? [one] : two && two.every(Boolean) ? two : null; if (k) { noRoom(gone); return k; } } noRoom(all); return null;
    };
    if (!poster) {
      // the name, a second line, then the numbers or the runs, all around the middle of the caption
      const o = { maxW: W, minW: min }, air = Math.max(min * 2, lay.size * 0.017), big = Math.max(lay.size * 0.06, small * 1.35), second = lineTwo(Math.max(minCap(font, sub || far.join(' ') || 'M', min), lay.size * 0.032));
      for (const [s, most] of [[second, 2], [second, 1], [null, 2], [null, 1], [second, 0], [null, 0]]) {
        const rest = H - (s ? s.cap + over(s) + under(s) + air : 0), wish = name(rest, big), rows = [], told = out.warnings.length; let g = null, k = null, low = 0;
        if (!most) nothing();
        else if (own) k = T.left.trim() ? [fitLine(font, up(T.left), { ...o, maxCap: small })] : null;
        else if (runs.length) { const need = title ? Math.min(wish.all, name(minCap(font, title, min), big).all) : 0, cap = Math.max(lay.size * 0.034, digits), fits = h => h > 0 && gridOf(font, runs, () => W, h, cap, min, true), h = rest - (title ? wish.all + air : 0); g = plan(fits(h) ? h : Math.max(digits, rest - (title ? need + air : 0)), cap); }
        else k = numbers(most);
        if (g) { low = g.high; rows.push([low, g.up, g.down, y => draw(g, y, true)]); } if (k) { const pitch = k[0].cap + Math.max(min * 1.8, k[0].cap * 0.36); low = k[0].cap + (k.length - 1) * pitch; rows.push([low, over(k[0]), under(k[k.length - 1]), y => k.forEach((l, i) => left(own ? 'left' : 'facts', l, -l.width / 2, y + (k.length - 1 - i) * pitch))]); }
        if (s) rows.push([s.cap, over(s), under(s), y => left(two, s, -s.width / 2, y)]); if (title) { const n = name(Math.max(minCap(font, title, min), rest - (low ? low + air * 1.4 : 0)), big); rows.push([n.high, n.over, Math.max(n.under, n.lines[0].cap * 0.44 - min), y => { const cap = Math.min(n.high, big), w = Math.max(...n.lines.map(l => l.width)), x = beside(cap) / 2; n.lines.forEach((l, i) => left('title', l, x - l.width / 2, y + (n.lines.length - 1 - i) * n.pitch)); if (code) flag(-(w + beside(cap)) / 2 + wide(cap) / 2, y + n.high / 2, cap); }]); } else if (code) rows.push([big, 0, 0, y => flag(0, y + big / 2, big)]);
        const gaps = rows.slice(1).map((r, i) => Math.max(air, r[2] + rows[i][1] + min)), spaces = gaps.reduce((n, v) => n + v, 0), sum = rows.reduce((n, r) => n + r[0], 0) + spaces + (rows.length ? rows[rows.length - 1][1] : 0), tight = sum > H ? Math.max(0.6, 1 - (sum - H) / (spaces || 1)) : 1;
        if (sum - spaces * (1 - tight) > H + 0.4 && (s || most)) { out.warnings.length = told; continue; } if (second && !s) noLine();
        let y = bottom + Math.max(0, (H - sum) / 2); rows.forEach((r, i) => { r[3](y); y += r[0] + (gaps[i] || 0) * tight; }); break;
      }
    } else {
      const n = title ? name(H * 0.4, Math.min(H * 0.24, lay.size * 0.075)) : null; let y = top;
      if (n) { y = top - Math.max(H * 0.05, n.over + 0.8) - n.high; n.lines.forEach((l, i) => left('title', l, x0 + m, y + (n.lines.length - 1 - i) * n.pitch)); }
      let low = Infinity; if (code) { const up = n ? y + n.high : top - H * 0.05; flag(x0 + m + W - wide(tall) / 2, up - tall / 2, tall); low = up - tall; if (!n) y = low; }
      const s = lineTwo(small, low < y - 0.5 ? beside(tall) : 0); if (s) { const step = s.cap + Math.max(min * 2, H * 0.07, over(s) + (n ? n.under : 0) + min); if (y - step > bottom + small + min * 3) { y -= step; left(two, s, x0 + m, y); } else noLine(); }
      const rowY = bottom + H * 0.02, air = min * 2.2; let high = rowY;
      if (y - rowY < small + air) nothing();
      else if (runs.length && !own) { const box = k => Math.max(digits, Math.min((y - rowY) * k, y - rowY - air)), cap = Math.max(small * 0.85, digits), k = (f.profile && design.route?.ele?.length > 8 ? [0.42, 0.6, 0.92] : [0.92]).find((k, i, all) => i === all.length - 1 || gridOf(font, runs, () => W, box(k), cap, min, true)); const g = plan(box(k), cap); if (g) { draw(g, rowY, false); high = rowY + g.high; } }
      else if (own ? T.left.trim() : parts.length) {
        const o = { maxW: W, maxCap: small, minW: min }, pitch = small + Math.max(min * 1.8, small * 0.4), all = parts.map(p => p[1]), high2 = y - rowY >= small + pitch + air;
        /** Numbers side by side from edge to edge, in columns on two rows, or on two rows of their own. */
        const row = (q, up = 0) => { const set = q.map(t => fitLine(font, t, o)), w = set.reduce((n, l) => n + l.width, 0), gap = set.length > 1 ? (W - w) / (set.length - 1) : 0; if (set.some(l => l.small) || w > W || (set.length > 1 && gap < small * 1.1)) return null; let x = x0 + m; return set.map(l => { const at = [l, x, up]; x += l.width + gap; return at; }); };
        const grid = q => { const cols = Math.ceil(q.length / 2), step = (W + small) / cols, set = q.map(t => fitLine(font, t, { ...o, maxW: step - small * 0.9 })); return set.some(l => l.small) ? null : set.map((l, i) => [l, x0 + m + (i % cols) * step, i < cols ? 1 : 0]); }, pair = q => { const h = Math.ceil(q.length / 2), a = row(q.slice(0, h), 1), b = row(q.slice(h)); return a && b && [...a, ...b]; };
        let set = own ? [[fitLine(font, up(T.left), o), x0 + m, 0]] : null, gone = own ? [] : all; if (!own) for (const [q, not] of shorter(all)) if ((set = row(q) || (high2 && q.length > 1 ? grid(q) || pair(q) : null))) { gone = not; break; }
        if (set) { for (const [l, x, up] of set) left(own ? 'left' : 'facts', l, x, rowY + up * pitch); high = rowY + small + (set.some(q => q[2]) ? pitch : 0); } noRoom(gone);
      }
      // the height profile, raised in the colour of the route
      const e = design.route?.ele; if (f.profile && e?.length > 8) { const h = y - high - H * 0.13, lo = Math.min(...e), hi = Math.max(...e); if (h > 4) { const b = high + H * 0.07, n = 120, floor = Math.max(D.wall * 1.6, h * 0.1), rg = Math.max(hi - lo, 30), P = []; for (let i = 0; i <= n; i++) { const t = i / n * (e.length - 1), k = Math.min(e.length - 2, t | 0), v = e[k] + (e[k + 1] - e[k]) * (t - k); P.push([x0 + m + W * i / n, b + floor + (v - lo) / rg * (h - floor)]); } out.prisms.push({ role: 'route', rings: [[[x0 + m, b], [x0 + m + W, b], ...P.reverse()]], from: z0 - 0.2, to: z1 }); out.profile = [x0 + m, b, W, h]; } }
    }
  }
  if (label.length) out.prisms.push({ role: 'label', rings: label, from: z0 - 0.2, to: z1 });
  return out;
}

/** Outline moved outwards by d, with the same number of corners. */
export const grow = (poly, d) => d ? inset(poly, -d) : poly;

/** A scale bar with its length written behind it. */
function scaleBar(design, lay, font, min, cap, maxW) {
  const mi = design.units === 'mi', unit = mi ? 1609.344 : 1000; let best = null;
  for (const n of [0.1, 0.2, 0.25, 0.5, 1, 2, 3, 5, 10, 20, 50, 100, 200, 500]) {
    const w = n * unit * lay.scale, l = setLine(font, `${n < 1 && !mi ? n * 1000 : design.comma ? String(n).replace('.', ',') : n} ${n < 1 && !mi ? 'M' : mi ? 'MI' : 'KM'}`, Math.max(cap, minCap(font, '40KM', min)), min), all = w + 3 + l.width; if (all > maxW || w < 7) continue; best = { n, w, l, all };
  }
  if (!best) return null; const h = best.l.cap, t = Math.max(min, h * 0.24), tick = h * 0.92, w = best.w;
  return { w: best.all, h, rings: [[[0, 0], [w, 0], [w, tick], [w - t, tick], [w - t, t], [t, t], [t, tick], [0, tick]], ...place(ringsOf(best.l), w + 3, 0)] };
}
export { rect, bounds, disc, hexagon };
