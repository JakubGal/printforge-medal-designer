// Small drawings of where to click on another website or in an app: grey bars for everything that does not matter, yellow for what does, 1 and 2 for the order.
// They show the place and not the look, because the look belongs to the others and changes. A word that begins with ~ gets a grey bar for the part that nobody can be sure of.
import { svg } from './dom.js';
import { tx, lang } from './lang.js';

const GREY = '#d6dcdf', DARK = '#aab3b8', INK = '#16181a', SIGN = '#ffcb05', MARK = '#d8232a', PALE = '#eef1f2', EDGE = 40;
const ruler = document.createElement('canvas').getContext('2d'), wide = t => { ruler.font = '500 13px "Fira Sans Condensed", sans-serif'; return t[0] === '~' ? EDGE + ruler.measureText(t.slice(1)).width : ruler.measureText(t).width; };
const bar = (x, y, w, fill = GREY, h = 7) => svg('rect', { x, y: y - h / 2, width: w, height: h, rx: h / 2, fill });
const word = (x, y, t) => t[0] === '~' ? [bar(x, y, EDGE - 7, DARK), word(x + EDGE, y, t.slice(1))] : svg('text', { x, y: y + 4.6, fill: INK }, t);
/** A word that somebody has to click, marked like with a pen. */
const hit = (x, y, t) => [svg('rect', { x: x - 7, y: y - 11, width: wide(t) + 14, height: 22, rx: 5, fill: SIGN, stroke: INK, 'stroke-width': 1.4 }), word(x, y, t)];
const count = (x, y, n) => [svg('circle', { cx: x, cy: y, r: 8, fill: INK }), svg('text', { x, y: y + 4, 'text-anchor': 'middle', fill: '#fff', style: 'font-size:11.5px;font-weight:700' }, n)];
const line = (x, y, d, w = 2) => svg('path', { transform: `translate(${x - 9} ${y - 9}) scale(.75)`, d, fill: 'none', stroke: INK, 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
const SIGNS = {
  dots: (x, y) => [-5.5, 0, 5.5].map(d => svg('circle', { cx: x + d, cy: y, r: 1.9, fill: INK })),
  more: (x, y) => [-5.5, 0, 5.5].map(d => svg('circle', { cx: x, cy: y + d, r: 1.9, fill: INK })),
  gear: (x, y) => line(x, y, 'M12 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7ZM10 3h4l.5 2.600 2 1.100 2.500-.9 2 3.500-2 1.700v2l2 1.700-2 3.500-2.500-.9-2 1.100-.5 2.600h-4l-.5-2.600-2-1.100-2.500.9-2-3.500 2-1.700v-2l-2-1.700 2-3.500 2.500.9 2-1.100Z', 1.9),
  share: (x, y) => line(x, y - 0.5, 'M12 15V3.500M7.500 7.500 12 3l4.500 4.500M8 11H5.500v9.500h13V11H16'),
  save: (x, y) => line(x, y, 'M12 4v11.500M7 11l5 5 5-5M5 20h14'),
  route: (x, y) => line(x, y, 'M8 19h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.500M6 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM18 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z'),
  face: (x, y) => line(x, y, 'M12 11.500a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.500 20.500c.6-4.200 3.500-6 7.500-6s6.900 1.800 7.500 6Z'),
};
const picture = (h, ...kids) => svg('svg', { viewBox: `0 0 320 ${h}`, class: 'where', 'aria-hidden': 'true' }, ...kids.flat(9));
const card = (x, y, w, h) => svg('rect', { x, y, width: w, height: h, rx: 7, fill: '#fff', stroke: DARK, 'stroke-width': 1.2, style: 'filter:drop-shadow(0 2px 5px rgba(22,24,26,.28))' });
/** A window of a browser with the top of some website. */
const page = (h, ...kids) => picture(h, svg('rect', { x: 0.75, y: 0.75, width: 318.5, height: h - 1.5, rx: 9, fill: '#fff', stroke: DARK, 'stroke-width': 1.5 }), svg('path', { d: 'M1.500 24.500V10A8.500 8.500 0 0 1 10 1.500h300a8.500 8.500 0 0 1 8.500 8.500v14.500Z', fill: PALE }), bar(12, 13, 46, DARK), [76, 116, 156].map(x => bar(x, 13, 30)), ...kids);
/** A small map with the line of a run. */
const land = (x, y, w, h) => svg('svg', { x, y, width: w, height: h, viewBox: '0 0 120 70', preserveAspectRatio: 'xMidYMid slice' }, svg('rect', { width: 120, height: 70, fill: '#dfe7d3' }), svg('path', { d: 'M0 52C22 44 30 62 54 56s30-24 66-20', fill: 'none', stroke: '#a9cbe0', 'stroke-width': 5 }), svg('path', { d: 'M14 42c5-11 17-5 27-13s19-7 27 1 3 15 15 14 14-9 23-13', fill: 'none', stroke: MARK, 'stroke-width': 2.4, 'stroke-linecap': 'round' }));
/** A round button with a sign, or a square one with a word. */
const button = (x, y, name) => SIGNS[name] ? [svg('circle', { cx: x, cy: y, r: 13, fill: SIGN, stroke: INK, 'stroke-width': 1.4 }), SIGNS[name](x, y)] : hit(x + 6 - wide(name), y, name);
/** The menu that a button opens, with the word to click (the last one, if nothing else is said). */
const list = (x, y, items, n = items.length - 1) => { const w = Math.max(...items.map(wide)) + 34; return [card(x, y, w, items.length * 25 + 8), items.map((t, i) => (i === n ? hit : word)(x + 17, y + 16.5 + i * 25, t)), count(x + 3, y + 16.5 + n * 25, 2)]; };
const room = items => ({ w: Math.max(...items.map(wide)) + 34, h: items.length * 25 + 8 });
const RUNS = () => [tx('Sunday run'), tx('Marathon'), tx('Hills')];

const named = () => RUNS().map((t, i) => { const y = 41 + i * 23; return [bar(12, y, 40), i === 1 ? hit(74, y, t) : word(74, y, t), bar(196, y, 34), bar(242, y, 26), bar(280, y, 26)]; });
/** The list of runs, with one name marked. */
export const runs = () => page(102, named());
/** The same with the small menu that comes up when a finger rests on the name. */
export const hold = copy => page(116, named(), count(62, 53, 1), list(Math.min(180, 309 - room(['~', copy]).w), 50, ['~', copy]));
/** The same with a menu for every run. */
export const rows = items => page(112, RUNS().map((t, i) => { const y = 43 + i * 24; return [bar(12, y, 26), word(54, y, t), i === 0 ? button(150, y, 'dots') : SIGNS.dots(150, y)]; }), count(135, 32, 1), list(172, 40, items));
/** A month with one run marked. */
export const month = () => page(110, [0, 1, 2].map(j => [0, 1, 2, 3, 4, 5, 6].map(i => { const x = 13 + i * 42.4, y = 32 + j * 24.5, on = j === 1 && i === 5; return [svg('rect', { x, y, width: 39, height: 21, rx: 3, fill: on ? SIGN : PALE, stroke: on ? INK : 'none', 'stroke-width': 1.4 }), on ? word(x + 19.5 - wide('21 km') / 2, y + 10.5, '21 km') : (i * 3 + j) % 4 === 1 && bar(x + 8, y + 10.5, 23)]; })));
/** The page of a run: a button at the left edge, at the right edge or beside the title, and the menu that it opens. */
export function menu(side, name, items, n) {
  const { w, h } = room(items), left = side === 'left', bx = left ? 28 : side === 'title' ? 128 : 292, H = Math.max(left ? 118 : 104, h + (left ? 44 : 72)), by = left ? H - 24 : 44, x = left ? 56 : side === 'title' ? 144 : 306 - w, y = left ? H - 12 - h : 62;
  return page(H, left ? [40, 54, 68].map(v => v < by - 16 && bar(14, v, 30)) : [bar(14, 44, 92, DARK), bar(14, 60, 60)], left ? land(56, 34, 252, H - 46) : land(14, 74, 292, H - 86), button(bx, by, name), list(x, y, items, n), count(left ? bx + 14 : bx - (SIGNS[name] ? 15 : wide(name) + 3), by - 11, 1));
}
/** Two fields for dates with the same day in them, and the button below. */
export const dates = (day, go) => page(106, [24, 170].map(x => [bar(x + 1, 37, 34), hit(x + 7, 56, day)]), count(24, 45, 1), hit(31, 87, go), count(24, 76, 2));

/** The list of finished downloads in a browser, and the menu of the right mouse button on the file in it. */
export const saved = item => page(114, bar(14, 44, 92, DARK), bar(14, 60, 60), card(162, 29, 146, 36), svg('rect', { x: 169, y: 34, width: 132, height: 26, rx: 5, fill: SIGN, stroke: INK, 'stroke-width': 1.4 }), svg('path', { d: 'M178 40h6l3.500 3.500V54h-9.500Z', fill: '#fff', stroke: INK, 'stroke-width': 1.3, 'stroke-linejoin': 'round' }), bar(195, 44, 74, INK, 5), bar(195, 52, 40, INK, 4), svg('path', { d: 'M283 40v7.500h11M283 44a5.500 4.500 0 0 1 11 0v6a5.500 5 0 0 1-11 0Z', fill: '#fff', stroke: INK, 'stroke-width': 1.3 }), svg('path', { d: 'M288.500 39.700a5.500 4.500 0 0 1 5.500 4.300v3.500h-5.500Z', fill: MARK }), count(163, 33, 1), list(302 - wide(item) - 34, 72, [item]));

const shell = (h, ...kids) => picture(h, svg('path', { d: `M50 ${h + 9}V24A20 20 0 0 1 70 4h180a20 20 0 0 1 20 20v${h - 15}Z`, fill: '#fff', stroke: DARK, 'stroke-width': 2 }), svg('path', { d: 'M74 24l-6 6 6 6', fill: 'none', stroke: DARK, 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }), bar(88, 30, 74, DARK), ...kids);
/** The page of a run in an app on the phone: a button at the top right and its menu. */
export function phone(name, items, n) { const { w, h } = room(items), H = Math.max(112, h + 62); return shell(H, land(58, 50, 204, H - 72), [58, 128, 198].map(x => bar(x, H - 10, 52)), button(246, 30, name), list(262 - w, 52, items, n), count(229, 19, 1)); }
/** A page of settings: the own picture at the top right and a button right at the bottom. */
export const account = (name, text) => shell(106, [52, 66].map((y, i) => bar(66, y, 150 - i * 40)), button(246, 30, name), count(229, 19, 1), hit(160 - wide(text) / 2, 89, text), count(160 - wide(text) / 2 - 12, 79, 2));
/** What the menu of an app says in English. In another language the drawing keeps only the part that is the same there. */
export const own = (text, same) => lang === 'en' ? text : `~${same}`;
