// Which printers a piece fits on, and how it lies there. A print in several colours also needs room for a tower on which the
// slicer cleans its nozzle from one colour to the next, so a square cannot be as wide as the plate.
import { DETAIL, SHAPES, SMALLEST, LARGEST, ROLE_IDS, colorsOf, inResin } from './design.js';
import { FLAG_ROLES } from './flags.js';
import { hexagon, disc, rect } from './layout.js';

/** Print plates of common printers in mm, the biggest last: LARGEST in design.js is what fits on that one. */
export const PRINTERS = [[180, 180, 'Bambu Lab A1 mini'], [220, 220, 'Creality Ender-3'], [250, 210, 'Prusa MK4S'], [256, 256, 'Bambu Lab A1, P1 and X1'], [325, 320, 'Bambu Lab A2L and H2D'], [340, 320, 'Bambu Lab H2S']];
/** Printers under their own names, the way somebody looks for one in a list: [name, width, depth of the plate in mm]. */
export const BY_NAME = [['Anycubic Kobra 3', 250, 250], ['Bambu Lab A1', 256, 256], ['Bambu Lab A1 mini', 180, 180], ['Bambu Lab A2L', 325, 320], ['Bambu Lab H2D', 325, 320], ['Bambu Lab H2S', 340, 320], ['Bambu Lab P1P, P1S', 256, 256], ['Bambu Lab P2S', 256, 256], ['Bambu Lab X1', 256, 256], ['Creality Ender-3', 220, 220], ['Creality K1', 220, 220], ['Creality K1 Max', 300, 300], ['Elegoo Centauri Carbon', 256, 256], ['Elegoo Neptune 4', 225, 225], ['Prusa CORE One', 250, 220], ['Prusa MINI', 180, 180], ['Prusa MK4S', 250, 210], ['Prusa XL', 360, 360]];
/** Air around the piece and the tower to the edge of the plate, and between the two. */
const EDGE = 1, GAP = 2;
/** What goes onto the tower at every change of colour, in mm³, and how wide the tower gets with its ribs and its brim: read from slices of the H2S with 2 to 10 colours, met within 1 mm. */
const PRIME = 45, FOOT = { standard: [11.2, 1.345], fine: [3.7, 1.44] };
/** The side of the tower in mm. most: how many colours the busiest layer has. */
export const towerOf = (most, detail = 'standard') => { const [a, b] = FOOT[detail] || FOOT.standard; return most < 2 ? 0 : a + b * Math.sqrt((most - 1) * PRIME / DETAIL[FOOT[detail] ? detail : 'standard'].layer); };

const outlineOf = (shape, w) => { const h = w * SHAPES[shape].ratio; return shape === 'hexagon' ? hexagon(w / 2) : shape === 'circle' ? disc(w / 2, 120) : rect(-w / 2, -h / 2, w / 2, h / 2, w * 0.02); };
const away = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
/** The air between a convex outline and an upright square, 0 when they touch. */
function air(P, x, y, t) {
  const Q = [[x, y], [x + t, y], [x + t, y + t], [x, y + t]], side = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) >= 0; let d = Infinity;
  if (Q.some(q => P.every((a, i) => side(a, P[(i + 1) % P.length], q))) || P.some(p => p[0] > x && p[0] < x + t && p[1] > y && p[1] < y + t)) return 0;
  P.forEach((a, i) => { const b = P[(i + 1) % P.length]; for (let k = 0; k < 4; k++) d = Math.min(d, away(Q[k], a, b), away(a, Q[k], Q[(k + 1) % 4])); }); return d;
}
const TURNS = [0, 90, ...Array.from({ length: 179 }, (_, i) => (i + 1) / 2)];
/**
 * How a piece lies on a plate beside the tower: {turn: degrees, at: its middle, tower: the middle of the tower, null without one}, or null when it does not fit.
 * Upright if it can, else turned: a hexagon of 340 mm fits on 340 x 320 mm only at a slant.
 */
export function lie(shape, width, [W, H] = PRINTERS.at(-1), tower = 0) {
  const base = outlineOf(shape, width), h = tower / 2;
  for (const turn of TURNS) {
    const c = Math.cos(turn * Math.PI / 180), s = Math.sin(turn * Math.PI / 180), P = base.map(([x, y]) => [x * c - y * s, x * s + y * c]), hx = Math.max(...P.map(p => p[0])), hy = Math.max(...P.map(p => p[1])); if (hx + EDGE > W / 2 + 1e-6 || hy + EDGE > H / 2 + 1e-6) continue;
    const at = (x, y) => { if (!tower) return { turn, at: [x, y], tower: null }; const Q = P.map(p => [p[0] + x, p[1] + y]); for (const [u, v] of [[W - EDGE - tower, H - EDGE - tower], [EDGE, H - EDGE - tower], [W - EDGE - tower, EDGE], [EDGE, EDGE]]) if (air(Q, u, v, tower) >= GAP) return { turn, at: [x, y], tower: [u + h, v + h] }; return null; };
    const found = at(W / 2, H / 2) || at(hx + EDGE, hy + EDGE); if (found) return found;
  }
  return null;
}
/** The widest piece in whole mm that lies on a plate beside the tower. */
export function widest(shape, plate = PRINTERS.at(-1), tower = 0) { let a = 20, b = 420; while (b - a > 1) { const m = (a + b) >> 1; if (lie(shape, m, plate, tower)) a = m; else b = m; } return a; }
/** Where a piece lies in its print file: in the middle of a plate of 256 mm if it fits there, else on the smallest plate that is big enough. */
export function lying(shape, width, most, detail) { const t = towerOf(most, detail); for (const tower of [t, 0]) for (const p of PRINTERS.slice(3)) { const q = lie(shape, width, p, tower); if (q) return { ...q, plate: p }; } return { turn: 0, at: [128, 128], tower: null, plate: null }; }

/** One sentence for people: on which printers a piece fits. most: how many colours its busiest layer has (`most` of an estimate). */
export function printers(shape, width, most = 6, detail = 'standard') {
  const t = towerOf(most, detail), ok = PRINTERS.filter(p => lie(shape, width, p, t)).map(p => p[2]), last = PRINTERS.at(-1);
  if (!ok.length) return `Fits the ${last[2]}, but not with so many colours: their colour tower needs room beside the piece. Choose ${widest(shape, last, t)} mm or fewer colours.`;
  return ok.length === PRINTERS.length ? 'Fits every common home printer.' : ok.length > 1 ? `Fits printers like the ${ok[0]} or the ${ok[1]}, and bigger ones.` : `Fits the ${ok[0]} and bigger printers.`;
}
/** How a design lies on the plate of the H2S: {fits, size: the widest tile that lies there beside its colour tower}. e: its estimate. */
export function onLargest(d, e) { const plate = PRINTERS.at(-1), t = towerOf(e?.most ?? 6, DETAIL[d.detail].resin ? d.resin.nozzle : d.detail); return lie(d.shape, d.size, plate, t) ? { fits: true, size: d.size } : { fits: false, size: widest(d.shape, plate, t) }; }
/** As high as the H2S prints, and a resin printer like the Saturn 2, in mm. */
export const HIGHEST = { nozzle: 340, resin: 250 };
const isResin = d => !!DETAIL[d.detail].resin;
/** The height of a built map in mm when no printer can make it that high, else 0. A map of a few metres in the middle of a church rises higher than it is wide. e: its estimate, most: what somebody's own printer manages. */
export function tooHigh(d, e, most = Infinity) { const h = (isResin(d) ? e?.high : e?.height) || 0; return h > Math.min(most, HIGHEST[isResin(d) ? 'resin' : 'nozzle']) ? h : 0; }
/** How high a printer with this plate surely prints: makers leave at least as much room upwards as across. */
export const highOn = plate => plate[0] >= PRINTERS.at(-1)[0] ? HIGHEST.nozzle : Math.min(...plate);
/** Shows more land around the middle, so that a map of h mm becomes low enough. */
export function lower(d, h, most = Infinity) { const k = h / (0.92 * Math.min(most, HIGHEST[isResin(d) ? 'resin' : 'nozzle'])); if (d.area) d.area.width = Math.ceil(d.area.width * k); else d.size = Math.max(SMALLEST, Math.floor(d.size / k)); return d; }
/** The same sentence for a design. e: its estimate, if there is one yet. */
export const printersFor = (d, e) => tooHigh(d, e) ? `Too high for every printer: ${Math.ceil(tooHigh(d, e) / 10)} cm. Show more land around it.` : printers(d.shape, d.size, e?.most, DETAIL[d.detail].resin ? d.resin.nozzle : d.detail);

/** The nozzle that a design is made for; a resin map has one for its frame and its coloured parts. */
export const nozzleOf = d => DETAIL[d.detail].resin ? d.resin.nozzle : d.detail;
/** 0 when a piece lies on this plate beside its colour tower, else the widest that does. most: how many colours the busiest layer has. */
export function tooWide(d, plate, most) { const t = towerOf(most, nozzleOf(d)); return lie(d.shape, d.size, plate, t) ? 0 : Math.max(SMALLEST, Math.min(LARGEST[d.shape], widest(d.shape, plate, t))); }
/** Whether every part that is printed with filament has the same colour. */
const single = d => { const c = colorsOf({ ...d, only: [] }), skip = ['resin', ...Object.keys(FLAG_ROLES), ...(DETAIL[d.detail].resin ? inResin(d) : [])]; return new Set(ROLE_IDS.filter(r => !skip.includes(r)).map(r => c[r])).size < 2; };
/** Makes a design that needs one filament only: one colour and no flag. */
export function inOne(d) { const one = () => { if (d.marks.some(m => m.color && !m.hide)) d.colors.mark = colorsOf({ ...d, only: [] }).frame; return single(d); }; if (!one()) { d.palette = 'plaster'; d.colors = {}; one(); } d.frame.flag = ''; return d; }
/** Changes a design so that somebody can print it at home. m: {plate: [w, h] or null when only the filaments are known, nozzles: ['standard', 'fine'], many: filaments at once (0: any number), colors: the filaments (empty: any), use: false = they are not asked for now}. */
export function fit(d, m, most = 6) {
  const many = m.plate ? m.many : 0; if (m.plate && !m.nozzles.includes(nozzleOf(d))) { if (DETAIL[d.detail].resin) d.resin.nozzle = m.nozzles[0]; else d.detail = m.nozzles[0]; } const own = m.use !== false && m.colors.length > 1 && many !== 1;
  if (many === 1) inOne(d); d.only = own ? [...m.colors] : []; if (many > 1 && (!d.maxColors || d.maxColors > many)) d.maxColors = many; if (!m.plate) return d;
  const w = tooWide(d, m.plate, Math.min(most, many || 99, own ? m.colors.length : 99)); if (w) d.size = w; return d;
}
