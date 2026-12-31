// Painting a printed map by hand: which kinds there are, what is printed below the paint, and what a design remembers of it.
// How each kind is painted stands in kinds.js, which is loaded only when somebody paints.
import { PAINT_IDS } from './paints.js';
import { Placement, encodeLine, decodeLine } from './geo.js';

/**
 * on: what can be printed below. 'one' = everything in one colour (base), with the letters (text) and the thin line of the frame (line) in two more; 'own' = in the colours of the design.
 * The colours of the print are filaments of the list in palettes.js.
 * town: what is said of it on a map of houses.
 * drawn: the land (a colour) and the route (a paint) in a small drawing of the map, as long as there is no picture of it.
 */
export const PAINTED = {
  snow: { label: 'First snow', hint: 'a dark print, brushed lighter and lighter up to white peaks', town: 'a dark print, brushed lighter and lighter up to white roofs', base: '#222323', text: '#f2f2ec', line: '#c13634', drawn: ['#50575d', 'red'], on: ['one', 'own'] },
  nature: { label: 'True to nature', hint: 'woods, meadows, rock and snow as they are outside', town: 'roofs, walls, streets and trees in the colours they have outside', base: '#92979b', text: '#f2f2ec', line: '#c13634', drawn: ['#889280', 'red'], on: ['one'] },
  water: { label: 'Watercolour', hint: 'thin paint that runs, on a white print', base: '#f2f2ec', text: '#222323', line: '#c13634', drawn: ['#bfcbc2', 'red'], on: ['one'] },
  glow: { label: 'Evening sun', hint: 'warm light on one side, blue shade on the other', base: '#2e4363', text: '#f2f2ec', line: '#f57339', drawn: ['#505870', 'white'], on: ['one', 'own'] },
  ink: { label: 'Sketchbook', hint: 'black ink and a little colour, as if drawn on the way', base: '#f2f2ec', text: '#222323', line: '#222323', drawn: ['#dddcd2', 'red'], on: ['one', 'own'] },
  night: { label: 'Night lights', hint: 'moonlight on the slopes, lamps in the streets and light behind the windows', base: '#222323', text: '#f2f2ec', line: '#ffc01d', drawn: ['#2e4c79', 'ice_yellow'], on: ['one'] },
  story: { label: 'Storybook', hint: 'friendly colours, and a little fir tree for every wood', town: 'friendly colours, and every house in another one', base: '#f2f2ec', text: '#523f65', line: '#f66989', drawn: ['#b7beae', 'red'], on: ['one'] },
  gold: { label: 'Golden lines', hint: 'a black print with fine golden ridges', town: 'a black print with fine golden edges', base: '#222323', text: '#eab84d', line: '#eab84d', drawn: ['#2f2d2a', 'ivory'], on: ['one', 'own'] },
  layers: { label: 'Sunset layers', hint: 'every height in its own colour, from night blue to yellow', base: '#2e4363', text: '#f2f2ec', line: '#fb945b', drawn: ['#ad6d60', 'white'], on: ['one'] },
  atlas: { label: 'Old atlas', hint: 'fine brown strokes, like a map from two hundred years ago', base: '#ccc099', text: '#5a4a41', line: '#5a4a41', drawn: ['#dbcdad', 'red'], on: ['one', 'own'] },
  thick: { label: 'Thick paint', hint: 'bright, thick strokes like an oil painting', base: '#2e4363', text: '#f2f2ec', line: '#ffc01d', drawn: ['#6c808d', 'white'], on: ['one'] },
  shade: { label: 'Light and shadow', hint: 'dark hollows, light ridges and white peaks on your own colours', town: 'dark corners and light edges on your own colours', on: ['own'] },
};
export const PAINTED_IDS = Object.keys(PAINTED);
/** What is printed in a colour of its own below the paint. */
export const BELOW = { base: 'The print', text: 'Letters', line: 'Frame line' };
/** How much work somebody puts into it. */
export const LEVELS = { quick: { label: 'Quick', hint: 'a few fast strokes on peaks, heights and the route' }, fine: { label: 'Detailed', hint: 'fine strokes everywhere, and in towns every roof and window' } };
/** What the own brush can do: a wide brush, a pen, a dab, paint that fills a whole roof or meadow, all walls of a house, and leaving a place free of paint. */
export const TOOLS = ['brush', 'pen', 'dab', 'fill', 'walls', 'off'];
const MOST = 400, LONG = 1500;      // own strokes in a design, and signs of one of them

/** Whether painting is offered here. Where it is not, every design that is opened loses its paint and shows the print in its own colours. The page sets this in ui/hidden.js, and the tools for Claude do it with `painting` in config.js. */
export const offered = { painting: true };
export const blankPaint = () => ({
  kind: '', level: 'quick', base: 'one',      // kind: one of PAINTED, '' = nobody paints. base: see PAINTED
  print: {},                                  // {base, text, line}: other colours for what is printed below
  swap: {},                                   // {paint: another paint}, see paints.js
  own: [], from: null,                        // strokes of the own brush: [{p: paint, w: width in mm, k: one of TOOLS, l: its points, packed, f: 1 = it goes over all lines, see stencil.js}], in mm around the place `from` = [lon, lat, mm for a metre, turn of the map]
});
const num = (v, a, b, d) => { v = v === null || typeof v === 'object' ? NaN : Number(v); return Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d; }, hex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v), one = (v, l, d) => l.includes(v) ? v : d;
/** Any object in, a safe one out. */
export function cleanPaint(x) {
  const b = blankPaint(); if (!offered.painting || !x || typeof x !== 'object') return b; const kind = one(x.kind, PAINTED_IDS, ''), on = PAINTED[kind]?.on || ['one', 'own'], P = x.print && typeof x.print === 'object' ? x.print : {}, S = x.swap && typeof x.swap === 'object' ? x.swap : {}, F = Array.isArray(x.from) && x.from.length === 4 ? [num(x.from[0], -180, 180, NaN), num(x.from[1], -84, 84, NaN), num(x.from[2], 1e-8, 1e4, NaN), num(x.from[3], -180, 180, NaN)] : null, from = F?.every(Number.isFinite) ? F : null;
  const own = from ? (Array.isArray(x.own) ? x.own : []).slice(0, MOST).filter(s => s && typeof s.l === 'string' && s.l.length > 1 && s.l.length <= LONG && /^[?-~]+$/.test(s.l)).map(s => ({ p: one(s.p, PAINT_IDS, 'white'), w: Math.round(num(s.w, 0.2, 12, 1.5) * 10) / 10, k: one(s.k, TOOLS, 'brush'), l: s.l, ...s.f && { f: 1 } })) : [];
  return { kind, level: one(x.level, Object.keys(LEVELS), b.level), base: one(x.base, on, on[0]), print: Object.fromEntries(['base', 'text', 'line'].filter(k => hex(P[k])).map(k => [k, P[k].toLowerCase()])), swap: Object.fromEntries(Object.keys(S).slice(0, 60).filter(k => PAINT_IDS.includes(k) && PAINT_IDS.includes(S[k]) && S[k] !== k).map(k => [k, S[k]])), own, from: own.length ? from : null };
}

/** Whether somebody paints on the print, and whether the print below has only one colour. */
export const painted = d => !!(d.paint?.kind || d.paint?.own.length), onOne = d => !!d.paint?.kind && d.paint.base === 'one';
/** What somebody paints on the print, in a few words: "First snow, quick, own strokes". '' when nobody paints. */
export const paintedText = (d, tx) => [d.paint?.kind && tx(PAINTED[d.paint.kind].label), d.paint?.kind && tx(LEVELS[d.paint.level].label).toLowerCase(), d.paint?.own.length && tx('own strokes')].filter(Boolean).join(', ');
/** What is said beside the files of a print that somebody paints afterwards. */
export const paintNote = (d, tx) => painted(d) ? tx('When it is printed, it is painted by hand: {what}. Its painting plan has the paints, the brushes and every step with a picture. You find it on the website: open the map there and choose Painting, then Painting plan.', { what: paintedText(d, tx) }) : '';
/** Whether houses make this map: then roofs, walls and streets are painted, else mountains and meadows. */
export const isTown = d => d.style === 'city';
/** What a kind of painting looks like on this map. */
export const hintFor = (k, d) => isTown(d) && PAINTED[k].town || PAINTED[k].hint;
/** The kinds of painting for a map, the best first. */
export const paintedFor = d => isTown(d) ? ['story', 'nature', 'night', 'ink', 'glow', 'water', 'thick', 'gold', 'layers', 'atlas', 'snow', 'shade'] : ['snow', 'nature', 'glow', 'water', 'layers', 'gold', 'story', 'ink', 'thick', 'night', 'atlas', 'shade'];
/** Has a design painted in one of these ways, on the print that belongs to it. The first one also decides how finely: a town deserves its windows, a run is done with a few strokes. '' = nobody paints. */
export function paintAs(d, kind) { const q = d.paint; if (kind && !q.kind) q.level = isTown(d) ? 'fine' : 'quick'; q.kind = kind; q.print = {}; if (kind) q.base = PAINTED[kind].on[0]; }
/** The colours of the print below the paint: { base, text, line }. */
export const printOf = d => { const { base, text, line } = PAINTED[d.paint.kind]; return { base, text, line, ...d.paint.print }; };

/** The points of a stroke in mm, kept in steps of 0.1 mm. */
export const packStroke = P => encodeLine(P.map(([x, y]) => [x / 1e4, y / 1e4])), unpackStroke = s => decodeLine(s, 10);
/** Where the strokes of a design are measured from, when the map lies like this. */
export const frameOf = place => [+place.center[0].toFixed(7), +place.center[1].toFixed(7), +place.mmPerM.toPrecision(8), place.turn];
const placeOf = from => new Placement([from[0], from[1]], from[2], from[3]);
/** The own strokes where they lie on this map, in mm: [{ p, w, k, P }]. They stay on their place in the world when the map is moved or made larger. */
export function ownStrokes(d, place) { const { own, from } = d.paint; if (!own.length || !from) return []; const F = placeOf(from); return own.map(({ l, ...s }) => ({ ...s, P: unpackStroke(l).map(p => place.toMm(...F.toLonLat(p[0], p[1]))) })); }
/** Adds a stroke, P in mm on this map, to a design. */
export function addStroke(d, place, { P, ...s }) { const q = d.paint; q.from ||= frameOf(place); const F = placeOf(q.from), l = packStroke(P.map(p => F.toMm(...place.toLonLat(p[0], p[1])))); if (l.length > LONG || q.own.length >= MOST) return false; q.own.push({ ...s, l }); return true; }
