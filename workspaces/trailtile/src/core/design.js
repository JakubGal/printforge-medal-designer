// The design: one small JSON object that describes a whole map. The page, the share links and the MCP server all use it.
import { deflateSync, inflateSync, strToU8, strFromU8 } from '../../vendor/fflate.js';
import { colorsAgo } from './ago.js';
import { FLAGS, FLAG_ROLES, flagColors } from './flags.js';
import { lonIn } from './geo.js';
import { dates } from './route.js';
import { blankPaint, cleanPaint, onOne, painted, printOf } from './handmade.js';
import { ROLES, ROLE_IDS, PALETTES, palette, lab, looks, filamentNames, oneColour } from './palettes.js';
import { FAMILY, apart, need as needOf, never, inOwn } from './spools.js';

// ------------------------------------------------------------------ what a nozzle can print
// text: every letter stroke and gap; wall / gap: raised things and the space between them; patch: flat colour areas.
// resin is another way of printing: the map comes in one colour from a resin (SLA) printer, down to single windows, and everything coloured is printed with a nozzle and glued into pockets of the map, see resin.js.
export const DETAIL = {
  standard: { id: 'standard', label: 'Standard', nozzle: 0.4, layer: 0.2, text: 0.8, wall: 0.6, gap: 0.42, patch: 0.7, line: 1.3, stream: 0.9, grid: 0.55 },
  fine: { id: 'fine', label: 'Fine', nozzle: 0.2, layer: 0.12, text: 0.42, wall: 0.3, gap: 0.22, patch: 0.36, line: 0.9, stream: 0.5, grid: 0.36 },
  resin: { id: 'resin', label: 'Resin', resin: true, nozzle: 0, layer: 0.05, text: 0.3, wall: 0.12, gap: 0.1, patch: 0.3, line: 1.3, stream: 0.34, grid: 0.2 },
};
/** What the printers of a design can do. A resin map has two: the resin printer for the map, and a nozzle for its coloured `parts` and the frame. */
/** Somebody chooses a quality. With the finest one the coloured parts are fine as well: from a nozzle of 0.4 mm the name signs would be twice as big. nozzles: the ones that somebody has. */
export function setDetail(d, id, nozzles = ['fine']) { if (DETAIL[id].resin && !DETAIL[d.detail].resin) d.resin.nozzle = nozzles.includes('fine') ? 'fine' : 'standard'; d.detail = id; }
export const detailOf = d => { const D = DETAIL[d.detail]; if (!D.resin) return D; const parts = DETAIL[d.resin.nozzle]; return { ...D, parts, line: parts.line }; };
/** What can be glued into a resin map in its own colour. Everything else has the colour of the resin. */
export const GLUED = { route: 'Route', water: 'Rivers and lakes', green: 'Parks and woods', names: 'Name signs' };
/** Build plates of common resin printers in mm. A bigger map is cut into parts that fit. */
export const RESIN_PRINTERS = {
  mars: { label: 'Small, like the Elegoo Mars', plate: [143, 77] }, saturn: { label: 'Medium, like the Elegoo Saturn', plate: [218, 122] }, jupiter: { label: 'Big, like the Elegoo Jupiter', plate: [277, 156] }, whole: { label: 'Any size, in one piece', plate: null },
};

export const SHAPES = {
  hexagon: { label: 'Hexagon', ratio: Math.sqrt(3) / 2 },
  circle: { label: 'Circle', ratio: 1 },
  square: { label: 'Square', ratio: 1 },
  poster: { label: 'Poster', ratio: 1.36 },
};
/** The most tiles that make one picture, see tiles.js: each is a print of its own that takes many hours, and the browser has to build them all. Circles do not touch along a side. */
export const MOST_TILES = { hexagon: 19, circle: 1, square: 25, poster: 25 };
/** How far a tile may lie from the first one, in steps. */
export const REACH = 12;
export const SIZES = [
  { mm: 80, label: 'Magnet' }, { mm: 120, label: 'Small' }, { mm: 160, label: 'Desk' }, { mm: 200, label: 'Shelf' }, { mm: 250, label: 'Large' }, { mm: 300, label: 'Wall' },
];
/** The smallest width, and for every shape the largest one: what lies on the plate of a Bambu Lab H2S (340 x 320 mm) beside the tower for six colours, see printers.js. A poster lies there on its side, a big hexagon at a slant. */
export const SMALLEST = 50, LARGEST = { hexagon: 340, circle: 312, square: 275, poster: 246 };
/** The sizes to choose from for a shape: the steps above and the largest one, without steps that hardly differ from it. */
export const sizesOf = shape => [...SIZES.filter(s => s.mm < LARGEST[shape] * 0.93), { mm: LARGEST[shape], label: 'Largest' }];
/** How the outline of a country, a region or a park is shown: as a raised line, or only its own land rises out of a flat plate. */
export const BORDERS = ['line', 'land', 'none'];
export const STYLES = {
  relief: { label: 'Mountains', hint: 'Real terrain with forests, rivers and lakes' },
  city: { label: 'City', hint: 'Buildings with their real heights, streets, parks' },
  steps: { label: 'Layers', hint: 'Stacked contour plates, like cut plywood' },
  facets: { label: 'Facets', hint: 'Folded paper mountains' },
  line: { label: 'Just the line', hint: 'Your route on a plain plate' },
};
export const FRAMES = {
  text: { label: 'With text', hint: 'Name, distance, climb, time and date' },
  plate: { label: 'Plate', hint: 'A slim frame with all the text under the map' },
  mat: { label: 'Gallery', hint: 'A wide, quiet frame with small letters, like the mat around a picture' },
  slim: { label: 'Slim', hint: 'A narrow border' },
  none: { label: 'No frame', hint: 'Only the map' },
};
export const FONTS = { clear: 'Clear', sign: 'Signpost', round: 'Rounded', slab: 'Slab', bib: 'Race bib' };
/** What carries the names on the map. null in the design = what suits the map, see signOf. */
export const SIGNS = {
  plain: { label: 'Letters on the ground', hint: 'Raised letters, nothing around them' },
  low: { label: 'Low base', hint: 'A low base in the colour of the ground, with a tip that points to the place' },
  slim: { label: 'Slim sign', hint: 'A small sign in the colour of the frame' },
};
/** What carries the names of a design. D: its detail, see detailOf. A resin map has its names in the resin or on signs that are glued in. */
export const signOf = (d, D) => { const { sign, plates } = d.names, city = d.style === 'city'; if (D.parts) return glued(d).includes('names') ? 'slim' : sign && sign !== 'slim' ? sign : city ? 'low' : 'plain'; return sign || (plates ? 'slim' : city ? 'low' : 'plain'); };

export * from './palettes.js';

// ------------------------------------------------------------------ the colours of a design
/** A palette of one colour, such as a plaster model, gets a resin of that colour, and nothing is glued in that would look the same. */
const inOne = d => oneColour(palette(d.palette).colors), DYED = { route: ['route'], water: ['water'], green: ['green', 'forest', 'forest2'], names: ['names', 'frame'] };
export const resinOf = d => d.colors.resin || (inOne(d) ? palette(d.palette).colors.frame : '#b7bcc1');
/** The coloured parts that are glued into a resin map: what the person chose, else what suits the map. In the mountains the woods would fall apart into many pieces and signs would stand there like boxes, so both stay in the resin. So do the names of a few houses: a resin printer writes them so small that they hide none. Where somebody paints, only the signs with names are glued in: the paint gives everything else its colour. */
export const glued = d => Object.keys(GLUED).filter(k => !(k === 'route' && d.border && !d.route)).filter(k => d.resin.glue[k] ?? (onOne(d) ? k === 'names' && (d.names.sign ? d.names.sign === 'slim' : d.names.plates || d.style === 'city' && !(d.area && d.area.width < d.size * 3)) : inOne(d) ? DYED[k].some(r => d.colors[r] && d.colors[r] !== resinOf(d)) : k === 'route' || k === 'water' || (d.style === 'city' && !(k === 'names' && (d.area && d.area.width < d.size * 3 || d.names.sign && d.names.sign !== 'slim'))) || (k === 'names' && (d.names.sign ? d.names.sign === 'slim' : d.names.plates))));
/** The roles that are printed in the resin itself: all of the map except what is glued in. */
export const inResin = d => { const g = glued(d); return ['low', 'mid', 'high', 'peak', 'bare', 'stream', 'ground', 'road', 'wall', 'roof', 'flat', 'resin', ...(g.includes('green') ? [] : ['forest', 'forest2', 'green']), ...['route', 'water'].filter(r => !g.includes(r))]; };
/** In a model of one colour a marked building is the only thing that has another one: terracotta on what is light, ivory on what is dark. */
const loud = h => light(h) > 0.35 ? '#9b5846' : '#f2f2ec';
export { PAINTED, PAINTED_IDS, LEVELS, painted, onOne, printOf } from './handmade.js';
/** A map that is painted by hand can be printed in one colour, with its letters and the thin line of the frame in two more. A flag keeps its own. */
function underPaint(d) {
  const near = h => d.only?.length > 1 ? d.only.reduce((b, q) => looks(q, h) < looks(b, h) ? q : b) : h, p = printOf(d), base = near(p.base), own = near(p.text), text = own !== base ? own : d.only?.length > 1 ? [...d.only].sort((a, b) => contrast(b, base) - contrast(a, base))[0] : own;
  const c = Object.fromEntries(Object.keys(ROLES).filter(r => !(r in FLAG_ROLES)).map(r => [r, base])); c.names = c.label = text; c.accent = near(p.line); for (const r in FLAG_ROLES) if (d.colors[r]) c[r] = d.colors[r]; const all = { ...flagColors(c, lab), ...c }; if (d.only?.length > 1) for (const r of Object.keys(FLAG_ROLES)) if (!d.only.includes(all[r])) all[r] = near(all[r]); return all;
}
/** Which of the three colours below the paint a part of the map has: 'base', 'text' or 'line'; '' where every part has its own. */
export const below = (d, role) => !onOne(d) || role in FLAG_ROLES ? '' : role === 'accent' ? 'line' : ['names', 'label'].includes(role) ? 'text' : 'base';
/** Gives a part of the map a colour; without one it gets back that of its palette, or of its kind of painting. */
export function dye(d, role, hex) { const k = below(d, role), to = k ? d.paint.print : d.colors; if (hex) to[k || role] = hex.toLowerCase(); else delete to[k || role]; }
/** The colour of every role in a design, before any limit on the number of filaments. */
export const colorsOf = d => {
  if (onOne(d)) return underPaint(d);
  const from = palette(d.palette), own = { resin: resinOf(d), ...from.colors }, c = { ...own, ...d.colors }, alone = !d.colors.mark && oneColour(c) && !!d.marks?.some(m => m.color && !m.hide), near = (l, h) => l.reduce((b, q) => looks(q, h) < looks(b, h) ? q : b);
  c.mark = d.colors.mark || (alone ? loud(c.frame) : c.route);      // marked buildings look like the run, so they need no filament of their own
  c.bare = d.colors.bare || (from.snow ? c.high : c.peak);
  if (DETAIL[d.detail]?.resin) for (const r of inResin(d)) c[r] = c.resin;
  // a frame in another colour keeps text that can be read on it, unless the text got a colour of its own
  if (d.colors.frame && !d.colors.label && contrast(c.frame, c.label) < 2.6) c.label = [c.names, own.frame, '#f2f2ec', '#222323'].find(v => contrast(c.frame, v) >= 3.2);
  if (d.only?.length > 1) { const got = inOwn(c, d.only, d.style, Object.keys(d.colors), DETAIL[d.detail]?.resin ? inResin(d) : []); Object.assign(c, got); if (alone) c.mark = near(d.only.filter(h => h !== c.frame), c.mark); else if (!d.colors.mark && got.route) c.mark = c.route; if (!d.only.includes(d.colors.bare)) c.bare = got.high ? from.snow ? c.high : c.peak : c.bare; }
  const all = { ...flagColors(c, lab), ...c }; if (d.only?.length > 1) for (const r of ['mark', ...Object.keys(FLAG_ROLES)]) if (!d.only.includes(all[r])) all[r] = near(d.only, all[r]);
  return all;
};
const light = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
/** How well text of one colour can be read on another, from 1 to 21. */
export const contrast = (a, b) => { const p = light(a), q = light(b); return (Math.max(p, q) + 0.05) / (Math.min(p, q) + 0.05); };
/** For every part of the map: can the names be read on it (1), would the colour of the frame be readable there (2), and do the names stand out well (4)? In a piece of one colour the letters are read by their shadow, and an outline would only blur them. */
export const readable = colors => oneColour(colors) ? ROLE_IDS.map(() => 5) : ROLE_IDS.map(r => (contrast(colors.names, colors[r]) >= 2.5 ? 1 : 0) + (contrast(colors.frame, colors[r]) >= 3.2 ? 2 : 0) + (contrast(colors.names, colors[r]) >= 2.6 ? 4 : 0));

/**
 * Final colours for the roles in use ({role: share of the picture}), at most `max` different filaments.
 * The two colours that look most alike are merged first.
 */
export function filaments(colors, used, max = 99) {
  let groups = []; const at = {};
  for (const role of ROLE_IDS) {
    if (!(role in used)) continue;
    const c = colors[role]; let g = groups.find(q => looks(q.color, c) < 0.012);
    if (!g) groups.push(g = { color: c, roles: [], share: 0 });
    g.roles.push(role); g.share += used[role] || 0;
  }
  const need = g => needOf(g.roles), only = g => g.roles.every(r => r in FLAG_ROLES);
  while (groups.length > Math.max(2, max)) {
    let best = null;
    for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) {
      const a = groups[i], b = groups[j], cost = looks(a.color, b.color) * Math.min(need(a), need(b)) + apart(a.roles, b.roles) + (never(a.roles, b.roles) ? 5 : 0);
      if (!best || cost < best[0]) best = [cost, i, j];
    }
    const [, i, j] = best, a = groups[i], b = groups[j], wet = g => g.roles.every(r => FAMILY[r] === 'water');
    const lead = only(a) !== only(b) ? (only(a) ? b : a) : wet(a) !== wet(b) ? (wet(a) ? b : a) : need(a) !== need(b) ? (need(a) > need(b) ? a : b) : a.share >= b.share ? a : b;
    groups[i] = { color: lead.color, roles: a.roles.concat(b.roles), share: a.share + b.share }; groups.splice(j, 1);
  }
  groups.sort((a, b) => b.share - a.share);
  const called = filamentNames(groups.map(g => g.color)); groups.forEach((g, i) => { g.slot = i + 1; g.name = called[i]; for (const r of g.roles) at[r] = g; });
  return { groups, at, colorOf: role => at[role]?.color || colors[role] };
}

// ------------------------------------------------------------------ the design itself
export const hasScale = d => d.frame.scale ?? d.style === 'city';
/** The narrowest map in metres: one house fills it. The widest one shows a whole country, however large it is. */
export const LEAST_WIDTH = 10, MOST_WIDTH = 1e7;
/** Whether some buildings stand out from the others, and all that decides how: a map is built again only when this changes. */
export const anyChosen = d => d.marks.length > 0 || d.tour.on;
/** Whether the walls of a building stand high on the piece. Then its roof alone is enough to mark it: that looks better, and a second colour through every layer of a house costs far more. p: {h, size} in metres, scale: mm on the piece for a metre. */
export const roofIsEnough = (d, p, scale) => d.style === 'city' && d.detail !== 'resin' && (p.h || 0) * scale > 6 && p.h < (p.size || 0) * 1.2;
export const choiceKey = d => [d.marks.map(m => [m.id, m.at, m.color, m.big, m.model, m.hide, m.label, m.name, !!m.roof, !!m.tour]), d.tour.on ? d.tour : 0];
export const blank = () => ({
  v: 2, title: '', subtitle: '',
  route: null,                                  // {lines: [encoded...], km, climb, seconds, date, until: the last day, only there when it took several, ele: [...]}
  trim: 0,                                      // the line is hidden so many metres around the start and the finish
  area: null,                                   // {center: [lon, lat], width: metres across the map}; null = fit the route
  zoom: 1, turn: 0,                             // used when area is null
  border: null,                                 // {lines: [encoded rings], per, as: 'line' | 'land' | 'none', near: whether the borders between its neighbours are there as well, left out when it lies alone in the sea}: the outline of the country, region or park that the map shows, see border.js
  shape: 'hexagon', size: 200, style: 'relief', detail: 'standard',
  tiles: [[0, 0]], join: 'one', keys: true,     // several tiles as one picture: the steps from the first tile to the others, see tiles.js. size and area are those of the first one. join: 'one' = only the rim of the whole picture has a frame, 'each' = every tile. keys: pockets for printed bow ties in the back
  height: 1,                                    // mountain (or building) height, 1 = automatic
  show: { forest: true, water: true, streams: true, roads: null, buildings: true, roofs: true, markers: true, models: true },   // null = as the style suits; models: real 3D models of landmarks where there are some
  routeWidth: 1,
  palette: 'wall', colors: {}, maxColors: 0, only: [],              // only: the filaments that somebody has, the map is then made of nothing else (spools.js); empty = any
  names: { count: null, on: {}, move: {}, text: {}, own: [], size: 1, heights: true, plates: false, sign: null, caps: null, lang: '', maker: '', hide: [], like: [] },      // maker: the language of whoever makes the map; it chooses between two local names of one place
  frame: { style: 'text', font: 'clear', facts: ['km', 'climb', 'time', 'date'], text: {}, runs: [], flag: '', size: 1, caps: null, scale: null, line: true, profile: true },   // flag = a country code; size: of all letters, 1 = as it suits the print; caps: only capitals, false = as written, null = as it suits the letters; scale null = on city maps, where a side near the reader is free; line: 'double' = a second, thinner one outside
  resin: { glue: {}, gap: 0.15, nozzle: 'standard', printer: 'saturn' },      // only for detail 'resin': which coloured parts are glued in (empty = as it suits the map), the clearance around them in mm, the nozzle they are printed with, the resin printer
  marks: [],                                    // buildings that somebody picked: [{id: 'w123', at: [lon, lat], name, label: its name stands on the map, color: in the colour of marked buildings, roof: only its roof, big: times bigger than real, model: '' = the best that is found | 'none' = from map data | a key of models.js, hide: left out, tour: only its size or model was chosen, so the tourist map gives it colour and name}]
  tour: { on: false, big: 1.6, names: true, color: true, off: [] },      // the tourist map: landmarks stand bigger than they are, off: ids that stay ordinary
  paint: blankPaint(),                          // painted by hand: how, and what is printed below, see handmade.js
  back: 'nail', message: '', units: 'km', comma: false,          // comma: 26,3 KM and 5. 4. 2026 instead of 26.3 KM and 5 APR 2026
});

const clamp = (v, a, b, d) => { v = v === null || v === '' || typeof v === 'object' ? NaN : Number(v); return Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d; };
const pick = (v, o, d) => (o instanceof Array ? o.includes(v) : typeof v === 'string' && Object.hasOwn(o, v)) ? v : d;
const str = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f<>]/g, ' ').slice(0, n).replace(/[\ud800-\udbff]$/, '') : '';      // never half an emoji at the end
const note = (v, n, rows) => typeof v === 'string' ? v.replace(/\r\n?/g, '\n').split('\n').slice(0, rows).map(s => str(s, n)).join('\n').slice(0, n) : '';
const isHex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
/** Whatever else stands where an object should be counts as an empty one. */
const bag = v => v && typeof v === 'object' ? v : {}, fits = (re, v) => typeof v === 'string' && re.test(v), word = v => v === null || typeof v === 'object' || v === undefined ? '' : String(v);
const map = (o, n, f) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).slice(0, n).map(([k, v]) => [String(k).slice(0, 60), f(v, k)]).filter(e => e[1] !== undefined));

/** Steps to the tiles as [column, row]: whole numbers, every place once, the first tile first. */
function stepsFrom(list, most) {
  const seen = new Set(), l = (Array.isArray(list) ? list : []).slice(0, 200).filter(s => Array.isArray(s) && s.length === 2 && s.every(v => Number.isInteger(v) && Math.abs(v) <= 99)), o = l.find(s => !s[0] && !s[1]) || l[0] || [0, 0];
  return [o, ...l].map(s => [s[0] - o[0], s[1] - o[1]]).filter(s => s.every(v => Math.abs(v) <= REACH) && !seen.has(s.join()) && seen.add(s.join())).slice(0, most);
}

/** A list of filaments: every colour once, at least two of them, else there is no limit. */
const onlyFrom = l => { const q = [...new Set((Array.isArray(l) ? l : []).filter(isHex).map(h => h.toLowerCase()))].slice(0, 40); return q.length > 1 ? q : []; };
/** Any object in, a safe and complete design out. Links and files from other people go through this. */
export function clean(x) {
  const b = blank(); if (!x || typeof x !== 'object') return b;
  const n = bag(x.names), f = bag(x.frame), r = bag(x.route), way = (Array.isArray(r.lines) ? r.lines : []).slice(0, 2000).filter(l => typeof l === 'string' && l.length && l.length < 60000), s = bag(x.show), q = bag(x.resin), t = bag(x.tour), lonOf = v => lonIn(clamp(v, -1e4, 1e4, 0)), lonLat = v => [lonOf(v[0]), clamp(v[1], -84, 84, 0)], ids = new Set(), shape = pick(x.shape, SHAPES, b.shape), rings = (Array.isArray(x.border?.lines) ? x.border.lines : []).filter(l => typeof l === 'string' && l.length < 12000).slice(0, 80);
  const d = {
    v: 2, title: str(x.title, 60), subtitle: str(x.subtitle, 80),
    route: way.length ? {
      lines: way, km: clamp(r.km, 0, 50000, null), climb: r.climb == null ? null : clamp(r.climb, 0, 200000, null),
      seconds: r.seconds == null ? null : clamp(r.seconds, 0, 1e8, null), ...dates(...[r.date, r.until].map(v => fits(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, v) && v)), ele: Array.isArray(r.ele) ? r.ele.slice(0, 400).map(v => clamp(v, -500, 9000, 0)) : null } : null,
    trim: clamp(x.trim, 0, 5000, 0),
    area: Array.isArray(x.area?.center) ? { center: lonLat(x.area.center), width: clamp(x.area.width, LEAST_WIDTH, MOST_WIDTH, 10000) } : null,
    zoom: clamp(x.zoom, 0.2, 1.6, 1), turn: clamp(x.turn, -180, 180, 0),
    border: rings.length ? { lines: rings, per: Math.round(clamp(x.border.per, 10, 1e5, 1e5)), as: pick(x.border.as, BORDERS, 'line'), ...(typeof x.border.near === 'boolean' ? { near: x.border.near } : {}) } : null,      // the steps of the outline of Russia are fifty for one degree
    shape, size: Math.round(clamp(x.size, SMALLEST, LARGEST[shape], b.size)), style: pick(x.style, STYLES, b.style), detail: pick(x.detail, DETAIL, b.detail),
    tiles: stepsFrom(x.tiles, shape === 'circle' ? 25 : MOST_TILES[shape]), join: pick(x.join, ['one', 'each'], b.join), keys: 'keys' in x ? !!x.keys : true,
    height: clamp(x.height, 0.2, 3, 1), show: Object.fromEntries(Object.keys(b.show).map(k => [k, k in s ? (s[k] === null ? null : !!s[k]) : b.show[k]])), routeWidth: clamp(x.routeWidth, 0.5, 2.5, 1),
    palette: PALETTES.some(p => p.id === x.palette) ? x.palette : b.palette, colors: map(x.colors, 40, (v, k) => k in ROLES && isHex(v) ? v.toLowerCase() : undefined), maxColors: Math.round(clamp(x.maxColors, 0, 20, 0)), only: onlyFrom(x.only),
    names: { count: n.count == null ? null : Math.round(clamp(n.count, 0, 200, 5)), on: map(n.on, 200, v => !!v), move: map(n.move, 200, v => Array.isArray(v) ? [clamp(v[0], -100, 100, 0), clamp(v[1], -100, 100, 0), ...(v[2] > 0 ? [Math.round(clamp(v[2], 1, 9, 1))] : [])] : undefined),
      text: map(n.text, 200, v => str(v, 60)), size: clamp(n.size, 0.6, 2.2, 1), heights: 'heights' in n ? !!n.heights : true, plates: !!n.plates, sign: pick(n.sign, SIGNS, null), caps: typeof n.caps === 'boolean' ? n.caps : null, hide: (Array.isArray(n.hide) ? n.hide : []).slice(0, 60).map(v => str(v, 60)).filter(Boolean), like: (Array.isArray(n.like) ? n.like : []).slice(0, 24).map(v => str(v, 60)).filter(Boolean), lang: fits(/^[a-z]{2}$/, n.lang) ? n.lang : '', maker: fits(/^[a-z]{2}$/, n.maker) ? n.maker : '',
      own: (Array.isArray(n.own) ? n.own : []).filter(Boolean).slice(0, 40).map((o, i) => ({ id: str(o.id, 20) || 'own' + i, text: str(o.text, 60), lon: lonOf(o.lon), lat: clamp(o.lat, -84, 84, 0), kind: pick(o.kind, ['dot', 'peak', 'none'], 'dot') })).filter(o => o.text) },
    frame: { style: pick(f.style, FRAMES, b.frame.style), font: pick(f.font, FONTS, b.frame.font), flag: pick(f.flag, FLAGS, ''), size: clamp(f.size, 0.5, 1.5, 1), facts: Array.isArray(f.facts) ? f.facts.filter(v => ['km', 'climb', 'time', 'date', 'pace', 'coords'].includes(v)).slice(0, 6) : b.frame.facts,
      text: map(f.text, 12, v => str(v, 60)), runs: (Array.isArray(f.runs) ? f.runs : []).filter(Array.isArray).slice(0, 12).map(q => [str(word(q[0]), 24), str(word(q[1]), 24)]), caps: typeof f.caps === 'boolean' ? f.caps : null, scale: 'scale' in f && f.scale !== null ? !!f.scale : null, line: f.line === 'double' ? f.line : 'line' in f ? !!f.line : true, profile: 'profile' in f ? !!f.profile : true },
    resin: { glue: map(q.glue, 9, (v, k) => k in GLUED ? !!v : undefined), gap: Math.round(clamp(q.gap, 0.03, 0.5, b.resin.gap) * 100) / 100, nozzle: pick(q.nozzle, ['standard', 'fine'], b.resin.nozzle), printer: pick(q.printer, RESIN_PRINTERS, b.resin.printer) },
    marks: (Array.isArray(x.marks) ? x.marks : []).filter(m => Array.isArray(m?.at) && !ids.has(str(m.id, 40)) && ids.add(str(m.id, 40))).slice(0, 40).map(m => ({ id: str(m.id, 40), at: lonLat(m.at), name: str(m.name, 60), label: 'label' in m ? !!m.label : true, color: 'color' in m ? !!m.color : true, big: Math.round(clamp(m.big, 1, 6, 1) * 100) / 100, model: str(m.model, 200), hide: !!m.hide, ...m.roof && { roof: true }, ...m.tour && m.color === false && m.label === false && { tour: true } })),
    tour: { on: !!t.on, big: Math.round(clamp(t.big, 1, 6, b.tour.big) * 100) / 100, names: 'names' in t ? !!t.names : true, color: 'color' in t ? !!t.color : true, off: (Array.isArray(t.off) ? t.off : []).slice(0, 60).map(v => str(v, 40)).filter(Boolean) },
    paint: cleanPaint(x.paint), back: pick(x.back, ['nail', 'magnets', 'stand', 'plain'], b.back), message: note(x.message, 160, 7), units: pick(x.units, ['km', 'mi'], 'km'), comma: !!x.comma,
  };
  if (d.style === 'line' && d.frame.style === 'plate') d.frame.style = 'text';      // a route on its own has no plate with all the text below it
  return d;
}

const slim = (o, b) => { const out = {}; for (const k in o) { const v = o[k], w = b?.[k]; if (JSON.stringify(v) === JSON.stringify(w)) continue; out[k] = v && w && typeof v === 'object' && !Array.isArray(v) && typeof w === 'object' && !Array.isArray(w) ? slim(v, w) : v; } return out; };
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
/** A design as a short text for links, and back. Only what differs from the defaults is stored, and the version: the first one had none, and its palettes were other ones. */
export const pack = d => b64(deflateSync(strToU8(JSON.stringify({ ...slim(d, blank()), v: 2 })), { level: 9 }));
/** A map from the first version keeps the colours that it was made with, as if somebody had chosen every one of them by hand. */
function asItWas(d) {
  const own = d.colors, was = colorsAgo(d.palette), c = { ...was, bare: own.peak || was.peak, ...own };
  if (own.frame && !own.label && contrast(c.frame, c.label) < 2.6) c.label = [c.names, was.frame, '#ffffff', '#17181a'].find(v => contrast(c.frame, v) >= 3.2) || c.label; d.colors = c; return d;
}
export const unpack = s => {
  const u = Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), o = JSON.parse(strFromU8(inflateSync(u, { out: new Uint8Array(1 << 21) }))), b = blank();
  const d = clean({ ...b, ...o, show: { ...b.show, ...o.show }, names: { ...b.names, ...o.names }, frame: { ...b.frame, ...o.frame }, resin: { ...b.resin, ...o.resin }, tour: { ...b.tour, ...o.tour }, paint: { ...b.paint, ...o.paint } }); return o.v > 1 ? d : asItWas(d);
};
