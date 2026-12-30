// How long a person needs for a painting, layer after layer. The strokes are those of the picture; the speeds are estimates of a calm hand with some practice.

import { PAINTED_IDS, isTown } from './handmade.js';
import { isLoose } from './border.js';
import { outline } from './layout.js';
import { ringArea } from './geo.js';

/** Seconds for one layer, without what it takes to dry. hand: how the brush is used, count: strokes, mm: how long they are together, area: what they cover in mm². */
const HANDS = {
  dry: l => 40 + l.area / 95,                                      // a wide, nearly dry brush, moved quickly back and forth
  cover: l => 30 + l.area / ((l.size || 2) * (l.on ? 9 : 12)),      // strokes side by side until nothing is left out; slower between streets and houses
  stroke: l => 20 + l.count * 0.9 + l.mm / 45,                      // single strokes that one can see
  pen: l => 20 + l.count * 0.55 + l.mm / 16,                        // fine lines
  line: l => 30 + l.count * 4 + l.mm / 5.5,                         // the route, twice
  dab: l => 15 + (l.dabs || l.count) * 0.55,
  wash: l => 45 + (l.area || 0) / 55,
  roof: l => 30 + Math.min((l.roofs || 0) * 2.2, l.area / 3) + l.area / 22,      // roofs that are smaller than the brush are painted several at once
  wall: l => 30 + l.area / 18,
};
/** Mixing a colour and cleaning the brush, for every layer; and laying out everything, once. */
const TURN = 75, START = 600;
/** Minutes that thin paint needs until the next layer can follow. */
const DRY = { wash: 12, dry: 2 }, REST = 5;

/** What painting costs: the hours of a person and the paint. config: that of the site; without a price for painting in it these examples count. */
export const handPrice = (hours, config) => { const c = config.price.hand || { perHour: 14, paints: 3 }; return Math.ceil(c.paints + hours * c.perHour); };
/** Seconds for one stroke of somebody's own brush. A roof, a meadow or the walls of a house are painted with many strokes; what stays free costs nothing. */
const OWN = { fill: () => 14, walls: s => s.f ? 0 : 18, off: () => 0, pen: s => 2.5 + s.l.length * 0.09, dab: s => 2 + s.l.length * 0.07, brush: s => 2.5 + s.l.length * 0.05 };
/** The strokes of the own brush, paint after paint: [{ paint, count, minutes }]. */
export const ownWork = d => { const by = new Map(); for (const s of d.paint?.own || []) { const t = OWN[s.k](s); if (t) { const q = by.get(s.p) || by.set(s.p, { paint: s.p, count: 0, sum: TURN }).get(s.p); q.count++; q.sum += t; } } return [...by.values()].map(({ sum, ...q }) => ({ ...q, minutes: Math.max(1, Math.round(sum / 60)), sum })); };
/** Hours that the strokes of somebody's own brush take: laying them, and another colour now and then. */
export const ownHours = d => { const l = ownWork(d); return l.length ? l.reduce((s, q) => s + q.sum, 0) / 3600 + (d.paint.kind ? 0 : START / 3600) : 0; };
/** What a painting is likely to take, until its strokes have been counted: hours for 200 cm² of map, for every kind in the order of PAINTED. Averages of three maps of mountains and four of towns; one with very many small houses takes up to twice as long. */
const LIKELY = {
  land: { quick: [0.46, 0.53, 0.39, 0.55, 0.58, 0.63, 0.5, 0.33, 0.46, 0.77, 0.57, 0.41], fine: [0.8, 0.96, 0.52, 0.98, 0.95, 0.98, 0.72, 0.39, 0.6, 1.27, 0.99, 0.65] },
  town: { quick: [1.8, 1.88, 1.65, 1.93, 1.62, 2, 2.02, 0.47, 1.9, 1.9, 2.63, 0.25], fine: [4.56, 5.68, 4.27, 4.56, 4.38, 3.05, 3.23, 2.97, 2.85, 5.21, 4.65, 2.86] },
};
/** How much of a map there is to paint: 1 for 200 cm² inside the frame, like a hexagon 20 cm wide. The land of a country alone does not fill its plate. */
export const groundOf = d => Math.abs(ringArea(outline(d).inner)) / 20000 * (d.tiles?.length || 1) * (isLoose(d) ? 0.5 : 1);
/** The hours of a painting that is k times as large. */
export const largerHours = (hours, k) => START / 3600 + Math.max(0, hours - START / 3600) * k;
/** How long somebody paints: minutes in steps of five, then half hours. */
export const workText = (h, { tx, number }) => h < 0.92 ? tx('{n} min', { n: Math.max(5, Math.round(h * 12) * 5) }) : `${number(h < 5 ? Math.round(h * 2) / 2 : Math.round(h))} h`;
export const likelyHours = d => { const h = LIKELY[isTown(d) ? 'town' : 'land'][d.paint.level][Math.max(0, PAINTED_IDS.indexOf(d.paint.kind))]; return largerHours(h, groundOf(d)); };

/** layers: those of a Sheet. Gives { hours: of work, dries: hours of waiting, layers: [{ at: its place in the list, name, paints: the most needed first, hand, size, count, minutes }] }; what somebody cannot see is left out. */
export function effort(layers) {
  const out = []; let sum = START, wait = 0;
  for (const [at, l] of layers.entries()) { if (!(l.count || l.dabs || l.fill || l.want || l.walls) || l.name === 'eraser') continue; const s = (HANDS[l.hand] || HANDS.stroke)(l); if (!(s > 0) || l.want && !(l.area > 20)) continue; sum += s + TURN; wait += (DRY[l.hand] ?? REST) * 60; out.push({ at, name: l.name, paints: l.paints || [l.paint], hand: l.hand, size: l.size, count: l.dabs || l.roofs || l.count || 0, minutes: Math.max(1, Math.round((s + TURN) / 60)) }); }
  return { hours: out.length ? sum / 3600 : 0, dries: wait / 3600, layers: out };
}
