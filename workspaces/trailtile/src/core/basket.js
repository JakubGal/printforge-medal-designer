// The basket: maps that somebody keeps, orders or prints together. What a piece consists of, how a whole basket fits into a
// link, and what the order and the sheet for the printer say. Nothing here needs a page, so Node can test all of it.
import { deflateSync, inflateSync, strToU8, strFromU8 } from '../../vendor/fflate.js';
import { clean, pack, colorsOf, codeOf, dye, spoolOf, detailOf, filamentNames, DETAIL, SHAPES, ROLES } from './design.js';
import { layout, forOthers, isBlock } from './layout.js';
import { wholeOf, layoutsOf } from './tiles.js';
import { factText } from './route.js';
import { fileName, slug } from './files.js';
import { printersFor } from './printers.js';
import { PAINTED, offered, onOne, paintNote, painted, paintedText } from './handmade.js';
import { PAINTS } from './paints.js';
import { workText } from './effort.js';
import { magnets } from './back.js';

/** So many prints of one map, and so many different maps, are the most. */
export const MOST = 99, KINDS = 100;

const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const raw = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), squeeze = x => b64(deflateSync(strToU8(JSON.stringify(x)), { level: 9 })), unsqueeze = (s, o) => JSON.parse(strFromU8(inflateSync(raw(s), o)));
/** A design with everything that a later version of this site may do in another way: what stands at its default, and the colours that its palette has today. */
const inks = d => colorsOf({ ...d, detail: 'fine' }), whole = x => { const d = clean(x); return { ...d, inks: inks(d) }; };
/** The same design again. Where the palette has other colours by now, the ones of that day become colours of its own. What lay below a painting that is hidden now does not count: the plain print has the colours of its palette. */
const again = x => { const d = clean(x), was = onOne(x || {}) && !onOne(d) ? null : x?.inks; let now = was && inks(d); for (const r in was ? ROLES : {}) if (/^#[0-9a-f]{6}$/.test(was[r]) && was[r] !== now[r]) { dye(d, r, was[r]); now = inks(d); } return d; };
/** A design as a text for the device. */
export const freeze = d => squeeze(whole(d));
export const thaw = s => again(unsqueeze(s));
/** A short number for a text; two designs with the same one look the same. */
export const hash = s => { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); };
export const newId = () => [...crypto.getRandomValues(new Uint8Array(10))].map(v => (v % 36).toString(36)).join('');

// ------------------------------------------------------------------ one piece
/** A text that somebody typed, on one line: no control characters, no signs that turn the reading direction around, and no emoji cut in half. */
export const tidy = (s, n = 60) => [...(typeof s === 'string' ? s : '').replace(/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]|\p{Surrogate}/gu, ' ')].slice(0, n).join('').replace(/\s+/g, ' ').trim();
const between = (v, a, b) => { v = typeof v === 'number' || (typeof v === 'string' && v.trim()) ? Number(v) : NaN; return Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : null; };
/** How many prints: always a whole number from 1 to 99. */
export const times = v => Math.round(between(v, 1, MOST) ?? 1);
/** What the estimate says about one print: price, hours, grams, millilitres of resin, the filaments in their order, and the most of them in one layer; hand: the hours that somebody paints it, which are in the price too. rate: the price list it was worked out with. */
export const factsOf = f => { const price = between(f?.price, 0, 1e6), hours = between(f?.hours, 0, 1e5); return price === null || hours === null ? null : { price: Math.ceil(price), hours: Math.round(hours * 1000) / 1000, grams: Math.round(between(f.grams, 0, 1e6) ?? 0), ml: f.ml == null ? null : Math.round(between(f.ml, 0, 1e6) ?? 0), most: between(f.most, 1, 40) ?? undefined, ...between(f.hand, 0, 1e4) && { hand: Math.round(between(f.hand, 0, 1e4) * 1000) / 1000 }, colours: (Array.isArray(f.colours) ? f.colours : []).filter(c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)).slice(0, 40), rate: tidy(f.rate, 20) }; };
/**
 * Anything in, a safe piece out, or null when there is no design in it.
 * d: the design (frozen), name: what somebody calls it in the basket ('' = the title of the map), n: how many prints, at and changed: when it was put in and last changed,
 * of: for a map that was left without saving: the piece that it is another version of.
 * A price with hours of painting in it is not the price of the plain print, so it is worked out again where nobody paints.
 */
export const piece = x => !x || typeof x.d !== 'string' || !x.d ? null : { id: typeof x.id === 'string' && /^[\w-]{1,40}$/.test(x.id) ? x.id : newId(), d: x.d, name: tidy(x.name), n: times(x.n), at: between(x.at, 0, 1e14) ?? 0, changed: between(x.changed, 0, 1e14) ?? 0, facts: offered.painting || !x.facts?.hand ? factsOf(x.facts) : null, ...typeof x.of === 'string' && /^[\w-]{1,40}$/.test(x.of) && { of: x.of } };

const seen = new Map();
/** Opens the design of a piece. Every page asks for it again and again, so it is done only once. */
function look(p) { let v = seen.get(p.d); if (!v) { try { const d = thaw(p.d), text = JSON.stringify(d); v = { d, text, key: hash(text) }; } catch { v = { d: null, text: '', key: hash(p.d) }; } if (seen.size > 250) seen.delete(seen.keys().next().value); seen.set(p.d, v); } return v; }
/** The design of a piece, or null when it cannot be read; the same as a text to compare it with others; and a short name for it, under which its pictures are kept. */
export const designOf = p => look(p).d, textOf = p => look(p).text, keyFor = p => look(p).key;
export const titleOf = (p, { tx }) => { const d = designOf(p); return p.name || [d?.title, d?.frame.text.title, d?.subtitle].map(t => tidy(t)).find(Boolean) || tx('Map'); };
/** The real width and height in mm, over all; several tiles count as the one picture that they make. */
export const sizeOf = d => { const { w, h } = wholeOf(d); return [w, h]; };
/** The size in cm. exact: with millimetres, for whoever prints it. */
export const sizeText = (d, { tx, number }, exact = true) => { const { n } = wholeOf(d), [w, h] = sizeOf(d).map(v => number(exact || v < 100 ? Math.round(v) / 10 : Math.round(v / 10))); return n > 1 ? tx('{n} tiles, {w} \u00d7 {h} cm', { n, w, h }) : d.shape === 'circle' ? tx('{w} cm across', { w }) : tx('{w} \u00d7 {h} cm', { w, h }); };
/** What stands on the frame, as somebody reads it: the name, the second line, the numbers or what was written in their place, and several runs. frame.js puts it there. */
export function frameText(d) {
  const f = d.frame, T = f.text; if (f.style === 'slim' || f.style === 'none') return []; const nums = factText(d), runs = f.runs.map(r => r.filter(Boolean).join(' ')).filter(Boolean), on = f.facts.filter(k => nums[k] && (!runs.length || k === 'km' || k === 'climb')), say = l => on.filter(k => !l || l.includes(k)).map(k => nums[k]);
  const own = k => T[k] !== undefined && [T[k]], arc = d.shape === 'circle', one = isBlock(d) || d.shape === 'poster', top = !one && arc && own('top'), sides = [...own('left') || say(['km', 'climb', 'pace', 'coords']), ...own('right') || (runs.length && !arc ? runs : say(['time', 'date']))];
  const below = one ? own('left') || [...say(), ...runs] : !arc ? [...sides, T.upperLeft, T.upperRight] : !top ? [...sides, ...runs] : own('left') || own('right') ? sides : [];
  return [T.title ?? d.title, ...top || [d.subtitle], ...below].map(t => tidy(t, 90)).filter(Boolean);
}
/** 3D models that somebody put in the place of a building. They stay on that person's device, so no link can bring them along. */
export const ownModels = d => [...new Set((d?.marks || []).filter(m => !m.hide && m.model.startsWith('own:')).map(m => m.model.slice(4)))];

/** The message on the back, line by line. */
export const backLines = d => d.message.split('\n').map(l => tidy(l, 160)).filter(Boolean);
/** The whole basket: how many prints, what they cost together, and for how many maps there is no price yet. */
export const sum = list => { const s = { n: 0, price: 0, hours: 0, hand: 0, open: 0 }; for (const p of list) { s.n += p.n; if (p.facts) { s.price += p.facts.price * p.n; s.hours += p.facts.hours * p.n; s.hand += (p.facts.hand || 0) * p.n; } else s.open++; } return s; };

/** What a card shows until there is a picture: the outline of every tile, the route and their colours. */
export function sketch(d) {
  const L = layout(d), c = colorsOf(d), [land, line] = onOne(d) && PAINTED[d.paint.kind].drawn || [], { box, w, n } = wholeOf(d), at = (P, [x, y]) => P.map(p => [p[0] + x, p[1] + y]); return { full: box, tiles: n > 1 ? layoutsOf(d).map(t => ({ outer: at(t.lay.outer, t.at), inner: at(t.lay.inner, t.at) })) : [{ outer: L.outer, inner: L.inner }], line: Math.max(1.4, w * 0.009) * d.routeWidth, route: L.route.map(l => { const n = Math.ceil(l.length / 500); return l.filter((_, i) => i % n === 0 || i === l.length - 1); }), colors: { frame: c.frame, accent: c.accent, land: land || (d.style === 'city' ? c.ground : c.mid), route: line ? PAINTS[d.paint.swap[line] || line][2] : c.route } };
}

// ------------------------------------------------------------------ a link that opens the whole basket
const kept = new Map(), once = (key, f) => { let v = kept.get(key); if (v === undefined) { if (kept.size > 500) kept.delete(kept.keys().next().value); kept.set(key, v = f()); } return v; };      // the text of an order is written anew with every letter that somebody types
/** The design of a piece as others may see it: everything that leaves the device goes through forOthers(), which leaves out what the person hid, such as the start at home. */
const shown = p => once('d' + p.d, () => { const d = designOf(p); return d && forOthers(d); });
/** All pieces as one text for a link. */
export const packBasket = list => '1.' + squeeze({ p: list.map(p => [p, shown(p)]).filter(q => q[1]).map(([p, d]) => [whole(d), p.n, p.name, p.facts && [p.facts.price, p.facts.hours, p.facts.grams, p.facts.ml, p.facts.colours, p.facts.rate, p.facts.most, p.facts.hand]]) });
/** The pieces in such a link. A link that was cut off on its way throws an error. */
export function unpackBasket(text) {
  const [, v, s] = /^(\d+)\.([\w-]+)$/.exec(text) || []; if (v !== '1') throw new SyntaxError('basket'); const { p } = unsqueeze(s, { out: new Uint8Array(Math.min(1 << 24, 65536 + s.length * 400)) }); if (!Array.isArray(p)) throw new SyntaxError('basket');
  return p.slice(0, KINDS).map(q => { const [d, n, name, f] = Array.isArray(q) ? q : []; return d && typeof d === 'object' ? piece({ d: freeze(again(d)), n, name, facts: Array.isArray(f) && { price: f[0], hours: f[1], grams: f[2], ml: f[3], colours: f[4], rate: f[5], most: f[6], hand: f[7] } }) : null; }).filter(Boolean);
}
/** base: the address of this site without the part after #, or a function that gives it: base(whether somebody paints a map in this link). */
export function linksOf(base, list) {
  const to = l => typeof base === 'function' ? base(l.some(d => !!d && painted(d))) : base, all = list.map(shown);
  return { each: all.map((d, i) => d ? `${to([d])}#d=${once('l' + list[i].d, () => pack(d))}` : ''), all: `${to(all)}#basket=${once(hash(JSON.stringify(list.map(p => [p.d, p.n, p.name, p.facts]))), () => packBasket(list))}` };
}

// ------------------------------------------------------------------ the order
const detailText = (d, { tx, number }) => { const what = { standard: tx('Simple'), fine: tx('Fine#quality'), resin: tx('Finest, one colour') }[d.detail]; return DETAIL[d.detail].resin ? tx('Quality: {what} (resin printer, coloured parts with a {n} mm nozzle)', { what, n: number(DETAIL[d.resin.nozzle].nozzle) }) : tx('Quality: {what} ({n} mm nozzle)', { what, n: number(DETAIL[d.detail].nozzle) }); }, coloursOf = (p, { filament }) => { const l = p.facts?.colours || []; return filamentNames(l).map((n, i) => filament(n) + (codeOf(l[i]) && ` (${codeOf(l[i])})`)); };      // with the number of the spool, so that the maker takes the right one
/** The colour of the resin, where a map is printed in it. The usual grey has no name among the filaments. */
const resinOf = (d, { tx, filament }) => { const c = colorsOf(d).resin; return !DETAIL[d.detail].resin ? [] : c === colorsOf(clean({})).resin ? [tx('Resin: grey')] : [tx('Resin: {colour}', { colour: filament(filamentNames([c])[0]).toLowerCase() })]; };
export const piecesText = (n, { tx }) => n === 1 ? tx('1 piece') : tx('{n} pieces', { n });
const eachTile = (d, words) => { const { tx } = words; return wholeOf(d).n > 1 ? [tx('Each tile: {size}', { size: sizeText({ ...d, tiles: [[0, 0]] }, words) })] : []; };
export const backText = (d, { tx }) => ({ nail: tx('Slot for a nail'), magnets: tx('Holes for magnets'), stand: tx('Feet for a desk'), plain: tx('Flat') })[d.back];
/** How long the printer is busy with it. When it is ready is for the maker to say. */
export const timeText = (hours, { tx }) => { const n = Math.max(1, Math.round(hours)); return hours > 48 ? tx('Printing takes about {n} days', { n: Math.round(hours / 24) }) : n === 1 ? tx('Printing takes about 1 hour') : tx('Printing takes about {n} hours', { n }); };
/** What is painted on it by hand, and how long that takes; '' where nobody paints. */
export const paintText = (d, { tx }) => painted(d) ? tx('Painted by hand: {what}', { what: paintedText(d, tx) }) : '';
export const handText = (hours, words) => hours > 0 ? words.tx('Painting by hand takes about {time}', { time: workText(hours, words) }) : '';
/** How long the maker usually needs, as config.js says it; nothing when it says nothing. */
export const readyText = (days, { tx }) => { const n = Math.round(between(days, 0, 999) ?? 0); return !n ? '' : n === 1 ? tx('Usually ready in about 1 day, plus delivery') : tx('Usually ready in about {n} days, plus delivery', { n }); };
/** The first day by which somebody can need it, as a date field writes it; and such a day in words. */
export const tomorrow = (now = new Date()) => { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(v => String(v).padStart(2, '0')).join('-'); };
export const dayText = (iso, lang) => { const [y, m, d] = iso.split('-'); return new Date(y, m - 1, d).toLocaleDateString(lang === 'en' ? 'en-GB' : lang, { day: 'numeric', month: 'long', year: 'numeric' }); };
/** What it all costs, as far as it is known. */
export const totalText = (list, words) => { const { tx, money } = words, s = sum(list), n = piecesText(s.n, words); return s.open === list.length ? tx('Total: {pieces}', { pieces: n }) : s.open ? tx('Total: {pieces}, about {price} and what has no price yet', { pieces: n, price: money(s.price) }) : tx('Total: {pieces}, about {price}', { pieces: n, price: money(s.price) }); };

/**
 * The order as a text that somebody can send to a maker.
 * words: {tx, number, filament, money, day}, o: {base, name, contact, by: the day by which it is needed (2027-01-16), note, own: {id of a piece: names of its own 3D files}, links: 'each' (one for every piece, and one for all of them when there are several), 'all' (only that one) or 'none'}
 */
export function orderText(list, words, o = {}) {
  const { tx, money } = words, links = o.links === 'none' ? null : linksOf(o.base, list), out = [list.length === 1 ? tx('Please print this map for me:') : tx('Please print these maps for me:')];
  list.forEach((p, i) => {
    const d = designOf(p); out.push('', `${i + 1}. ${titleOf(p, words)}`); if (!d) return; const c = coloursOf(p, words), own = o.own?.[p.id];
    out.push(tx('Quantity: {n}', { n: p.n }), tx('Size: {size}, {shape}', { size: sizeText(d, words), shape: tx(SHAPES[d.shape].label).toLowerCase() }), ...eachTile(d, words), detailText(d, words), ...resinOf(d, words), ...[paintText(d, words)].filter(Boolean), tx('Back: {what}', { what: backText(d, words).toLowerCase() }));
    const e = shown(p), says = frameText(e), { km } = factText(e), written = backLines(e); if (says.length) out.push(tx('Text on the frame: {text}', { text: says.join(' | ') })); if (written.length) out.push(tx('Text on the back: {text}', { text: written.join(' | ') })); if (km && !says.includes(km)) out.push(tx('Route: {length}', { length: km.toLowerCase() }));
    if (c.length) out.push(onOne(d) ? tx('Printed in: {list}', { list: c.join(', ') }) : tx('Colours: {list}', { list: c.join(', ') })); if (p.facts) out.push(p.n > 1 ? tx('Price: about {price} each, {all} together', { price: money(p.facts.price), all: money(p.facts.price * p.n) }) : tx('Price: about {price}', { price: money(p.facts.price) }));
    if (own?.length) out.push(tx('It contains a 3D model of my own that is not in the link: {files}', { files: own.join(', ') })); if (links && o.links !== 'all') out.push(links.each[i]);
  });
  const all = sum(list); out.push('', totalText(list, words), ...all.open ? [] : [timeText(all.hours, words), handText(all.hand, words)].filter(Boolean), tx('Delivery is not included. Please tell me the final price, how to pay, how I get it and when it can be ready.'), ''); if (links && (list.length > 1 || o.links === 'all')) out.push(tx('All pieces together, with their print files:'), links.all, '');
  const name = tidy(o.name, 100), contact = tidy(o.contact, 200), note = String(o.note || '').split(/\r?\n/).slice(0, 40).map(l => tidy(l, 1000)).join('\n').trim().slice(0, 3000); if (/^\d{4}-\d\d-\d\d$/.test(o.by || '')) out.push(tx('Needed by {day}', { day: words.day(o.by) })); if (name) out.push(tx('Name: {name}', { name })); if (contact) out.push(tx('Contact: {contact}', { contact })); if (note) out.push(tx('Remark: {text}', { text: note })); return out.join('\n').trim().replace(/\p{Surrogate}/gu, '');
}
/** The subject of the email. */
export const orderSubject = (list, words, site) => { const { tx } = words, title = titleOf(list[0], words), n = list.length - 1; return tx('{site} order: {title}', { site, title: n ? tx('{title} and {n} more', { title, n }) : title }); };
/**
 * The address that opens the mail program with the order in it. Windows opens nothing at all when it is longer than about 2000 characters, and the links
 * of several runs are longer than that. So `room` says how many there may be; when even the one link for all pieces does not fit, the email only
 * announces the order, and the person pastes it (paste: true).
 */
export function orderMail(list, words, o) {
  const { tx, money } = words, enc = s => encodeURIComponent(s.replace(/\r?\n/g, '\r\n')), url = body => `mailto:${o.to}?subject=${enc(orderSubject(list, words, o.site))}&body=${enc(body)}`;
  for (const links of ['each', 'all']) { const u = url(orderText(list, words, { ...o, links })); if (u.length <= o.room) return { url: u, paste: false }; }
  const s = sum(list), all = piecesText(s.n, words), short = names => (list.length === 1 ? tx('Please print this map for me:') : tx('Please print these maps for me:')) + ' ' + [names, s.open < list.length ? tx('{pieces}, about {price}', { pieces: all, price: money(s.price) }) : all].filter(Boolean).join('; ') + '\n\n' + tx('The whole order:') + '\n\n', full = url(short(list.map(p => `${p.n} \u00d7 ${titleOf(p, words)}`).join(', '))); return { url: full.length <= o.room ? full : url(short('')), paste: true };
}

// ------------------------------------------------------------------ printing it yourself
/** The names of the files in the ZIP, one for each piece: a number, the name, the size and the nozzle. */
export const fileOf = (p, i, words) => { const d = designOf(p), f = fileName({ ...d, title: titleOf(p, words) }, '3mf'); return `${String(i + 1).padStart(2, '0')}-${f}`; };
/** The sheet that lies beside the files: what to print how often, with which nozzle, layers and colours. done: [{file, folder, error}] for every piece; words also has `said`. */
export function sheet(list, done, words) {
  const { tx, number, said, filament } = words, out = [list.length === 1 ? tx('HOW TO PRINT THIS MAP') : tx('HOW TO PRINT THESE MAPS'), '', `1. ${tx('Open a file in the program of your printer')}: ${tx('Bambu Studio, OrcaSlicer or PrusaSlicer. If Bambu Studio says it will load only the geometry, click OK; the colours are kept.')}`, `2. ${tx('Give every colour its filament')}. ${tx('The order of the colours is below.')}`, `3. ${tx('It prints lying flat, without supports. Move the small colour tower to a free corner of the plate.')}`];
  list.forEach((p, i) => {
    const d = designOf(p), t = done[i] || {}, title = titleOf(p, words); out.push('', '', `${i + 1}. ${title}`, '-'.repeat(Math.min(60, [...title].length + 3))); if (!d) return; if (t.error) { out.push(tx('This file could not be made: {why}', { why: t.error })); return; }
    const D = detailOf(d), n = D.parts || D, c = p.facts?.colours || [], names = filamentNames(c).map(filament), bare = p.facts?.ml > 0 && !Math.round(p.facts.grams); out.push(t.folder ? tx('Folder: {name}', { name: t.folder }) : tx('File: {name}', { name: t.file })); if (p.n > 1) out.push(tx('Print it {n} times', { n: p.n }));
    out.push(tx('Size: {size}, {shape}', { size: sizeText(d, words), shape: tx(SHAPES[d.shape].label).toLowerCase() }), ...eachTile(d, words), ...(bare ? [] : [tx('Nozzle: {n} mm', { n: number(n.nozzle) }), tx('Layer height: {n} mm', { n: number(n.layer) })]));
    if (D.resin) out.push(...resinOf(d, words), tx('The map itself comes from a resin printer. The guide in the folder explains every step.')); else out.push(...t.folder ? [tx('Every tile has a file of its own. The page in the folder shows how to join them.')] : [], said(printersFor(d, p.facts)));
    if (p.facts) out.push(bare ? tx('For one: about {h} h, {ml} ml of resin', { h: number(Math.max(1, Math.round(p.facts.hours))), ml: number(p.facts.ml) }) : p.facts.ml ? tx('For one: about {h} h, {ml} ml of resin, {g} g of filament', { h: number(Math.max(1, Math.round(p.facts.hours))), ml: number(p.facts.ml), g: number(p.facts.grams) }) : tx('For one: about {h} h, {g} g of filament', { h: number(Math.max(1, Math.round(p.facts.hours))), g: number(p.facts.grams) }));
    if (painted(d)) out.push(paintNote(d, tx)); if (c.length) out.push(tx('Colours:'), ...c.map((v, k) => `  ${k + 1}  ${names[k]}  ${v}  ${spoolOf(v)}`.trimEnd())); if (d.back === 'magnets') out.push(tx('Magnets, 10 x 2 mm: {n}', { n: layoutsOf(d).reduce((n, t) => n + magnets(t.lay).length, 0) }));
  });
  out.push('', '', tx('Map by OpenMapTiles, data from OpenStreetMap (openstreetmap.org/copyright) and Overture Maps Foundation, heights from Mapterhorn (mapterhorn.com/attribution).'), tx('If you sell the print, put this line on the packaging and on the product page.'), ''); return out.join('\r\n').replace(/\p{Surrogate}/gu, '');
}
/** The name of the ZIP with everything. */
export const zipName = (list, words) => { const { tx } = words; return `${slug(list.length === 1 ? titleOf(list[0], words) : tx('my maps'))}-3mf.zip`; };
