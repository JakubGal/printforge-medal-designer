// Little drawings for the choices: palettes, styles, shapes, sizes, letters.
import { svg } from './dom.js';
import { tx } from './lang.js';
import { setLine, ringsOf, loadFont } from '../core/text.js';
import { SHAPES } from '../core/design.js';

const HEX = 'M94 43.3 72 81.4H28L6 43.3 28 5.2H72Z', IN = 'M86.5 43.3 68.2 75H31.8L13.5 43.3 31.8 11.6H68.2Z'; let n = 0;
/** A tiny map in the colours of a palette. */
export function paletteArt(c) {
  const id = 'pa' + ++n;
  return svg('svg', { viewBox: '0 0 100 86.6', 'aria-hidden': 'true' }, svg('clipPath', { id }, svg('path', { d: IN })), svg('path', { d: HEX, fill: c.frame }), svg('path', { d: IN, fill: c.accent }),
    svg('g', { 'clip-path': `url(#${id})` }, svg('path', { d: 'M15.5 43.3 32.8 13.3H67.2L84.5 43.3 67.2 73.3H32.8Z', fill: c.low }), svg('path', { d: 'M10 40 30 30 46 38 64 26 92 40V0H10Z', fill: c.mid }), svg('path', { d: 'M18 30 34 22 46 27 62 17 86 32V0H18Z', fill: c.high }), svg('path', { d: 'M28 21 38 15.5 47 19.5 60 11 76 21V0H28Z', fill: c.peak }),
      svg('path', { d: 'M14 52 26 46 38 50 36 62 24 72 14 64Z', fill: c.forest }), svg('path', { d: 'M66 46 80 42 88 54 74 58Z', fill: c.forest2 }), svg('path', { d: 'M56 58c5-3 11-1 11 3s-7 6-12 4-3-5 1-7Z', fill: c.water }), svg('path', { d: 'M61 58c-2-6 3-8 1-15', fill: 'none', stroke: c.stream, 'stroke-width': 1.6 }),
      svg('path', { d: 'M40 74c-4-8 8-9 5-17s-10-8-4-14 9-2 12-9 0-8 6-13', fill: 'none', stroke: c.route, 'stroke-width': 3.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })));
}
const G = { a: '#dfe3e5', b: '#bcc4c8', c: '#8f9a9f', d: '#667177', r: '#d8232a' };
const line = (d, w = 3) => svg('path', { d, fill: 'none', stroke: G.r, 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }), p = (d, fill) => svg('path', { d, fill });
export const styleArt = {
  relief: () => svg('svg', { viewBox: '0 0 72 44' }, p('M0 44 18 18 28 28 42 8 72 44Z', G.b), p('M42 8 33.4 20.3 39 24l4-4 5 5 3.6-4.2Z', '#fff'), p('M42 8 72 44H48L43 25Z', G.c), p('M18 18 28 28 24 44H0Z', G.a), line('M8 40c10-2 10-8 18-8s6-6 12-7')),
  city: () => svg('svg', { viewBox: '0 0 72 44' }, p('M4 34 36 22 68 32 36 44Z', G.a), p('M12 32V20l9-3v18ZM41 40V10l10 3v24Z', G.c), p('M21 17l8 3v17l-8-2ZM51 13l7-3v24l-7 3Z', G.d), p('M12 20l9-3 8 3-9 3ZM41 10l8-3 9 3-7 3Z', '#fff'), p('M60 36V26l5-1.4V34Z', G.c), line('M6 35l28-11 6 3', 2.6)),
  steps: () => svg('svg', { viewBox: '0 0 72 44' }, p('M4 36c0-7 14-13 32-13s32 5 32 11-14 9-32 9S4 41 4 36Z', G.a), p('M12 30c0-6 11-10 25-10s23 4 23 9-10 8-24 8-24-3-24-7Z', G.b), p('M22 23c0-5 7-8 16-8s14 3 14 7-6 7-15 7-15-2-15-6Z', G.c), p('M31 15c0-3 4-5 9-5s7 2 7 4-3 4-8 4-8-1-8-3Z', G.d), line('M10 37c8 2 12-2 16-6s8-5 11-9', 2.6)),
  facets: () => svg('svg', { viewBox: '0 0 72 44' }, p('M0 44 14 24 26 34 24 44Z', G.a), p('M14 24 34 8 26 34Z', G.b), p('M34 8 48 28 26 34Z', '#fff'), p('M48 28 26 34 24 44H50Z', G.b), p('M34 8 60 26 48 28Z', G.c), p('M60 26 72 44H50L48 28Z', G.d), line('M8 42c8-3 10-9 20-10s10-8 14-9', 2.6)),
  line: () => svg('svg', { viewBox: '0 0 72 44' }, svg('rect', { x: 8, y: 3, width: 56, height: 38, rx: 3, fill: G.a }), line('M18 32c-2-8 8-6 9-13s9-10 13-3-6 11 2 15 12-4 12-12', 3.4)),
};
export function shapeArt(shape, w = 40) {
  const r = SHAPES[shape].ratio, W = shape === 'poster' ? 29 : 40, H = W * r, x = 22 - W / 2, y = 22 - H / 2, at = { viewBox: '0 0 44 44', width: w, height: w };
  if (shape === 'hexagon') return svg('svg', at, svg('path', { d: 'M42 22 32 39.3H12L2 22 12 4.7H32Z', fill: 'none', stroke: 'currentColor', 'stroke-width': 2.4, 'stroke-linejoin': 'round' }));
  if (shape === 'circle') return svg('svg', at, svg('circle', { cx: 22, cy: 22, r: 18.5, fill: 'none', stroke: 'currentColor', 'stroke-width': 2.4 }));
  return svg('svg', at, svg('rect', { x: x + 1.2, y: y + 1.2, width: W - 2.4, height: H - 2.4, rx: 2, fill: 'none', stroke: 'currentColor', 'stroke-width': 2.4 }), svg('path', { d: `M${x + 5} ${y + H - (shape === 'poster' ? 9 : 7)}H${x + W * 0.62}`, stroke: 'currentColor', 'stroke-width': 2.4 }));
}
/** The kinds of frame, on a hexagon: with a name on it, a plate with all the text, a wide quiet one, a narrow border, none. */
export function frameArt(id) {
  const land = [p('M22 24 46 12 62 22 74 34 60 48 34 46Z', G.b), p('M46 12 62 22 52 26Z', '#fff'), line('M26 40c8-2 9-9 18-10s8-9 14-10', 3.4)], hex = k => { const w = 38 * k, h = 33 * k; return `M${48 + w} 33 ${48 + w / 2} ${33 + h}H${48 - w / 2}L${48 - w} 33 ${48 - w / 2} ${33 - h}H${48 + w / 2}Z`; }, cut = 'fa' + ++n, flat = (k, y) => { const w = 38 * k, h = 33 * k, q = w - w / 2 * y / h; return `M${48 + w} 33 ${48 + q} ${33 + y}H${48 - q}L${48 - w} 33 ${48 - w / 2} ${33 - h}H${48 + w / 2}Z`; }, map = id === 'plate' ? flat(0.92, 11) : hex({ text: 0.74, mat: 0.6, slim: 0.92, none: 1 }[id]), text = (d, w, stroke = '#fff') => svg('path', { d, stroke, 'stroke-width': w, 'stroke-linecap': 'round', fill: 'none' });
  return svg('svg', { viewBox: '8 -2 80 70' }, svg('clipPath', { id: cut }, svg('path', { d: map })), id !== 'none' && svg('path', { d: hex(1), fill: '#3a4146' }), svg('path', { d: map, fill: G.a }), svg('g', { 'clip-path': `url(#${cut})` }, ...land), ...({ text: [text('M36 61.600H60', 4.2), text('M18.500 42 26 55M77.500 42 70 55', 2.4, '#c9d0d4')], plate: [text('M37 52H59', 4.4), text('M34 59.500H62', 2.4, '#c9d0d4')], mat: [svg('path', { d: hex(0.68), fill: 'none', stroke: G.r, 'stroke-width': 1.5 }), text('M42 61H54', 3)] }[id] || []));
}
const LAND = 'M5 28 11 17 21 19 28 11 37 15 46 9 56 13 67 15 62 26 52 27 45 32 34 30 27 37 13 36Z';
/** What to do with the outline of a country: only the land itself on a plate, a line around it, nothing. */
export function borderArt(as) {
  const id = 'ba' + ++n, own = as === 'land', plate = more => svg('rect', { width: 72, height: 44, rx: 3, ...more });
  return svg('svg', { viewBox: '0 0 72 44' }, svg('clipPath', { id }, own ? svg('path', { d: LAND }) : plate()), own && plate({ fill: '#3a4146' }), own && svg('path', { d: LAND, transform: 'translate(0 2.6)', fill: '#1b2023' }),
    svg('g', { 'clip-path': `url(#${id})` }, plate({ fill: G.a }), p('M0 44V27l11-9 9 9 15-18 11 15 8-9 18 17v14Z', G.b), p('M35 9l11 15 5 20H29l9-20Z', G.c), p('M35 9l6 8-5 3-6-4Z', '#fff'), p('M54 15l18 17v12H57l-6-20Z', G.c)), as === 'line' && line('M20 19 16 0M47 9 52 0M66 16 72 13M52 27 57 44M14 36 8 44', 1.5), as === 'line' && line(LAND, 3.2));
}
/** The outline of a size next to a sheet of A4 paper. */
export function sizeArt(shape, mm) {
  const r = SHAPES[shape].ratio, w = mm, h = mm * r, k = 340; const x = (k - w) / 2, y = k - h, d = shape === 'hexagon' ? `M${x} ${y + h / 2}L${x + w / 4} ${y}H${x + w * 3 / 4}L${x + w} ${y + h / 2}L${x + w * 3 / 4} ${y + h}H${x + w / 4}Z` : '';
  return svg('svg', { viewBox: `-4 -4 ${k + 8} ${k + 8}` }, svg('rect', { x: (k - 210) / 2, y: k - 297, width: 210, height: 297, fill: 'none', stroke: '#b9c1c5', 'stroke-width': 4, 'stroke-dasharray': '10 9' }), d ? svg('path', { d, fill: 'currentColor' }) : shape === 'circle' ? svg('circle', { cx: k / 2, cy: k - w / 2, r: w / 2, fill: 'currentColor' }) : svg('rect', { x, y, width: w, height: h, rx: w * 0.03, fill: 'currentColor' }));
}

const read = async path => new Uint8Array(await (await fetch(new URL('../../' + path, import.meta.url))).arrayBuffer());
/** A word in one of the frame's letter styles, drawn exactly as it is printed. */
export async function letters(id, text) {
  const f = await loadFont(id, read), l = setLine(f, text, 10, 0.3), d = ringsOf(l).map(r => 'M' + r.map(q => q[0].toFixed(2) + ' ' + (10 - q[1]).toFixed(2)).join('L') + 'Z').join(''); return svg('svg', { viewBox: `-0.5 -2.6 ${(l.width + 1).toFixed(1)} 14.4`, class: 'letters', 'aria-hidden': 'true' }, svg('path', { d, fill: 'currentColor', 'fill-rule': 'evenodd' }));
}
/** The height profile of the route. */
export function profileArt(ele, w = 320, h = 64) {
  const lo = Math.min(...ele), hi = Math.max(...ele, lo + 40), pts = ele.map((e, i) => `${(i / (ele.length - 1) * w).toFixed(1)} ${(h - 3 - (e - lo) / (hi - lo) * (h - 10)).toFixed(1)}`);
  return svg('svg', { viewBox: `0 0 ${w} ${h}`, class: 'profile', role: 'img', 'aria-label': tx('Height profile from {lo} to {hi} metres', { lo, hi: Math.max(...ele) }), preserveAspectRatio: 'none' }, svg('path', { d: `M0 ${h}L${pts.join('L')}L${w} ${h}Z`, fill: 'var(--soft-fill)' }), svg('path', { d: 'M' + pts.join('L'), fill: 'none', stroke: 'var(--mark)', 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke', 'stroke-linejoin': 'round' }));
}
