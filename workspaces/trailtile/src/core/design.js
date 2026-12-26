// The design: one small JSON object that describes a whole map. The page, the share links and the MCP server all use it.
import { deflateSync, inflateSync, strToU8, strFromU8 } from '../../vendor/fflate.js';
import { FLAGS, FLAG_ROLES, flagColors } from './flags.js';

// ------------------------------------------------------------------ what a nozzle can print
// text: every letter stroke and gap; wall / gap: raised things and the space between them; patch: flat colour areas.
// resin is another way of printing: the map comes in one colour from a resin (SLA) printer, down to single windows, and everything coloured is printed with a nozzle and glued into pockets of the map, see resin.js.
export const DETAIL = {
  standard: { id: 'standard', label: 'Standard', nozzle: 0.4, layer: 0.2, text: 0.8, wall: 0.6, gap: 0.42, patch: 0.7, line: 1.3, stream: 0.9, grid: 0.55 },
  fine: { id: 'fine', label: 'Fine', nozzle: 0.2, layer: 0.12, text: 0.42, wall: 0.3, gap: 0.22, patch: 0.36, line: 0.9, stream: 0.5, grid: 0.36 },
  resin: { id: 'resin', label: 'Resin', resin: true, nozzle: 0, layer: 0.05, text: 0.3, wall: 0.12, gap: 0.1, patch: 0.3, line: 1.3, stream: 0.34, grid: 0.2 },
};
/** What the printers of a design can do. A resin map has two: the resin printer for the map, and a nozzle for its coloured `parts` and the frame. */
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
export const SIZES = [
  { mm: 80, label: 'Magnet' }, { mm: 120, label: 'Small' }, { mm: 160, label: 'Desk' }, { mm: 200, label: 'Shelf' }, { mm: 250, label: 'Large' }, { mm: 300, label: 'Wall' },
];
export const STYLES = {
  relief: { label: 'Mountains', hint: 'Real terrain with forests, rivers and lakes' },
  city: { label: 'City', hint: 'Buildings with their real heights, streets, parks' },
  steps: { label: 'Layers', hint: 'Stacked contour plates, like cut plywood' },
  facets: { label: 'Facets', hint: 'Folded paper mountains' },
  line: { label: 'Just the line', hint: 'Your route on a plain plate' },
};
export const FRAMES = {
  text: { label: 'With text', hint: 'Name, distance, climb, time and date' },
  slim: { label: 'Slim', hint: 'A narrow border' },
  none: { label: 'No frame', hint: 'Only the map' },
};
export const FONTS = { clear: 'Clear', sign: 'Signpost', round: 'Rounded', slab: 'Slab', bib: 'Race bib' };

// ------------------------------------------------------------------ colours
export const ROLES = {
  low: 'Low ground', mid: 'Middle ground', high: 'High ground', peak: 'Mountain tops',
  forest: 'Forest', forest2: 'High forest', water: 'Rivers and lakes', stream: 'Streams',
  ground: 'Ground', road: 'Main roads', wall: 'Buildings', roof: 'House roofs', flat: 'Flat roofs', green: 'Parks and woods',
  route: 'Route', names: 'Names', frame: 'Frame', label: 'Frame text', accent: 'Frame line', ...FLAG_ROLES, resin: 'Resin', mark: 'Marked buildings',
};
export const ROLE_IDS = Object.keys(ROLES);
const P = (id, label, about, b, o) => {
  const c = { low: b[0], mid: b[1], high: b[2], peak: b[3], forest: o.f, forest2: o.g || o.f, water: o.w, stream: o.s || o.w, route: o.r, names: o.t, frame: o.k, label: o.l || o.t, accent: o.a || o.r };
  const y = o.city || {};
  return { id, label, about, colors: { ...c, ground: y.ground || b[0], road: y.road || b[1], wall: y.wall || b[3], roof: y.roof || b[1], flat: y.flat || b[2], green: y.green || o.f } };
};
export const PALETTES = [
  P('wall', 'Trail wall', 'dark grey, brown and green, white text, red route', ['#2e3038', '#643f30', '#606565', '#9ca3a6'], { f: '#82803f', g: '#058c6d', w: '#258dfc', s: '#53cdf3', r: '#e63328', t: '#f0f0f0', k: '#2e3038', city: { road: '#606565', roof: '#b15533', flat: '#9ca3a6' } }),
  P('meadow', 'Alpine meadow', 'soft greens and cream, orange route', ['#93a68a', '#bdb394', '#ddd2bc', '#f7f5f0'], { f: '#40604d', w: '#3b82b0', r: '#ff5a1f', t: '#2b2b2b', l: '#f7f5f0', k: '#2b2b2b', city: { ground: '#ddd2bc', road: '#f7f5f0', wall: '#f7f5f0', roof: '#c9724a', flat: '#bdb394', green: '#93a68a' } }),
  P('hiking', 'Hiking map', 'light green and yellow like a paper map, red route', ['#b4cc98', '#d3dca0', '#f0e4be', '#ffffff'], { f: '#6aa165', w: '#55a5da', r: '#e0322b', t: '#1f2326', k: '#ffffff', city: { ground: '#f0e4be', road: '#ffffff', wall: '#d9d5cc', roof: '#d98b6a', flat: '#c3beb3', green: '#b4cc98' } }),
  P('snow', 'Fresh snow', 'white and pale grey, red route', ['#aeb7bd', '#cbd2d6', '#e6eaec', '#ffffff'], { f: '#7c8d7f', w: '#5fb0dc', r: '#de2f2f', t: '#2c3036', k: '#ffffff', city: { ground: '#e6eaec', road: '#ffffff', wall: '#ffffff', roof: '#aeb7bd', flat: '#cbd2d6', green: '#9fb894' } }),
  P('glacier', 'Glacier', 'blues and white, orange route', ['#23476e', '#4f86ad', '#a3cfe0', '#ffffff'], { f: '#14304a', g: '#33606b', w: '#1f7fd1', r: '#ff6a13', t: '#ffffff', k: '#14304a', city: { ground: '#dcebf1', road: '#ffffff', wall: '#ffffff', roof: '#5b8bab', flat: '#a3cfe0', green: '#93b8a8' } }),
  P('forest', 'Deep forest', 'deep greens and sand, yellow route', ['#24402f', '#4b6b4e', '#94a583', '#e8dbb7'], { f: '#1b2a21', w: '#3c8fa8', r: '#f7c331', t: '#f7f3e8', k: '#1b2a21', city: { ground: '#94a583', road: '#e8dbb7', wall: '#e8dbb7', roof: '#ae835b', flat: '#cdbf98', green: '#4b6b4e' } }),
  P('night', 'Night run', 'almost black, yellow route', ['#15171b', '#252a32', '#3a414b', '#5b6470'], { f: '#1f3a33', w: '#2f6d9e', r: '#ffd23f', t: '#f3f1e9', k: '#15171b', city: { road: '#3a414b', wall: '#5b6470', roof: '#3a414b', flat: '#3a414b' } }),
  P('nordic', 'Nordic', 'blue grey and white, amber route', ['#35424b', '#5c6e79', '#97a7ae', '#e3e8e9'], { f: '#2f5146', w: '#55aada', r: '#f2b632', t: '#ffffff', k: '#24303a', city: { ground: '#35424b', road: '#5c6e79', wall: '#e3e8e9', roof: '#97a7ae', flat: '#c0cace' } }),
  P('desert', 'Red desert', 'red rock and sand, white route', ['#7d3f27', '#b0603a', '#d3935c', '#ebc58e'], { f: '#6d6a38', w: '#2fa39f', r: '#fff8ea', t: '#fff8ea', k: '#3b211a', city: { ground: '#d3935c', road: '#ebc58e', wall: '#ebc58e', roof: '#b0603a', flat: '#d9b586', green: '#6d6a38' } }),
  P('autumn', 'Autumn', 'brown, rust and gold, white route', ['#4b2d1e', '#8b4a23', '#c77a2e', '#ecbb60'], { f: '#5f5c2c', w: '#3f748f', r: '#fbf3e2', t: '#fbf3e2', k: '#33201a' }),
  P('dusk', 'Dusk', 'violet and pink, yellow route', ['#35264d', '#6a4480', '#b26a90', '#f3b59d'], { f: '#2d5a58', w: '#2a7fb8', r: '#ffe27a', t: '#fff4e2', k: '#241938', city: { road: '#6a4480', wall: '#f3b59d', roof: '#b26a90', flat: '#8f5a90', green: '#2d5a58' } }),
  P('rose', 'Rose', 'rose and white, dark red route', ['#b1677d', '#d295a3', '#ecc3ca', '#fdf3f3'], { f: '#7f8f73', w: '#6fa9bd', r: '#8c1d4f', t: '#3a1a2b', k: '#fdf3f3', city: { ground: '#f6dfe2', road: '#fdf3f3', wall: '#fdf3f3', roof: '#d98a9a', flat: '#ecc3ca', green: '#9fb894' } }),
  P('riso', 'Print shop', 'sand and teal, hot pink route', ['#d2ae80', '#e2c8a3', '#efe0c8', '#f9f3ea'], { f: '#5e7a5a', w: '#1f9aa8', r: '#ff3d7f', t: '#2f2a26', l: '#f9f3ea', k: '#2f2a26', city: { ground: '#efe0c8', road: '#f9f3ea', wall: '#f9f3ea', roof: '#1f9aa8', flat: '#d2ae80', green: '#8fa98a', water: '#1f9aa8' } }),
  P('blueprint', 'Blueprint', 'blue with white lines', ['#10305c', '#1b4883', '#3268ad', '#6d9bd0'], { f: '#081c36', w: '#081c36', r: '#ffffff', t: '#ffffff', k: '#10305c', city: { road: '#3268ad', wall: '#6d9bd0', roof: '#3268ad', flat: '#4c80bd', green: '#1b4883' } }),
  P('white', 'White and red', 'all white, red route', ['#f4f4f1', '#f4f4f1', '#f4f4f1', '#f4f4f1'], { f: '#f4f4f1', w: '#f4f4f1', r: '#d92b2b', t: '#d92b2b', k: '#f4f4f1' }),
  P('gold', 'Black and gold', 'all black, gold route', ['#1c1c1f', '#1c1c1f', '#1c1c1f', '#1c1c1f'], { f: '#1c1c1f', w: '#1c1c1f', r: '#c8a14b', t: '#c8a14b', k: '#1c1c1f' }),
];
export const palette = id => PALETTES.find(p => p.id === id) || PALETTES[0];

/** Common filament colours to choose from (screen colours; a real spool always looks a little different). */
export const FILAMENTS = [
  ['White', '#ffffff'], ['Ivory', '#f4f0e6'], ['Bone', '#cbc6b8'], ['Light grey', '#d1d3d5'], ['Ash grey', '#9b9ea0'], ['Steel grey', '#606565'], ['Dark grey', '#454a50'], ['Charcoal', '#2e3038'], ['Black', '#17181a'],
  ['Sand', '#e8dbb7'], ['Khaki', '#c9ba93'], ['Latte', '#d3b7a7'], ['Caramel', '#ae835b'], ['Terracotta', '#b15533'], ['Rust', '#8b4a23'], ['Brown', '#643f30'], ['Chocolate', '#3f2a20'],
  ['Red', '#e63328'], ['Dark red', '#a82a32'], ['Coral', '#f2664b'], ['Orange', '#ff6a13'], ['Mandarin', '#f99963'], ['Peach', '#f3b99e'], ['Sunflower', '#f7c331'], ['Lemon', '#f7e04a'],
  ['Lime', '#b9d14a'], ['Apple green', '#b7d097'], ['Grass green', '#5fb36b'], ['Emerald', '#058c6d'], ['Olive', '#82803f'], ['Pine green', '#40604d'], ['Dark green', '#24402f'], ['Sage', '#93a68a'],
  ['Mint', '#9fd8c4'], ['Turquoise', '#1f9aa8'], ['Ice blue', '#a3d8e1'], ['Sky blue', '#53cdf3'], ['Blue', '#258dfc'], ['Ocean blue', '#2b6ea6'], ['Light blue', '#7db1dc'], ['Royal blue', '#1f4a85'], ['Navy', '#10305c'],
  ['Lilac', '#ae96d4'], ['Purple', '#5e43b7'], ['Violet', '#5b3f78'], ['Aubergine', '#33244c'], ['Plum', '#6a2650'], ['Old rose', '#cb8c9b'], ['Raspberry', '#9a4f66'], ['Pink', '#ebb9c9'], ['Hot pink', '#ff3d7f'], ['Gold', '#c8a14b'], ['Silver', '#a6a9aa'], ['Bronze', '#847d48'],
];

export const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export const hex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
/** OKLab, so "how different do two colours look" is one distance. */
export function lab(h) {
  const [r, g, b] = rgb(h).map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
export const looks = (a, b) => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
/** The closest filament by name; its tone counts more than how light it is, so a pale blue is never called silver. */
const farFrom = (p, f) => { const q = lab(f[1]); return Math.hypot((p[0] - q[0]) * 0.8, (p[1] - q[1]) * 1.9, (p[2] - q[2]) * 1.9); };
export const filamentName = h => { const p = lab(h); return FILAMENTS.reduce((b, f) => { const d = farFrom(p, f); return d < b[1] ? [f[0], d] : b; }, ['', 9])[0]; };
/** Names for all colours of one piece. No name comes twice: the next closest filament is taken, or "Light" and "Dark" tell two apart. */
export function filamentNames(list) {
  const all = list.flatMap((h, i) => { const p = lab(h); return FILAMENTS.map(f => [farFrom(p, f), i, f[0]]); }).sort((a, b) => a[0] - b[0]), out = [], used = new Map();
  for (const [d, i, n] of all) if (!out[i] && !used.has(n) && d < 0.085) { out[i] = n; used.set(n, i); }
  list.forEach((h, i) => { if (out[i]) return; const n = filamentName(h), o = used.get(n), word = o === undefined ? '' : lab(h)[0] < lab(list[o])[0] ? 'Dark ' : 'Light '; let s = word ? word + n[0].toLowerCase() + n.slice(1) : n; while (out.includes(s)) s += ' 2'; out[i] = s; if (o === undefined) used.set(n, i); });
  return out;
}

/** The coloured parts that are glued into a resin map: what the person chose, else what suits the map. In the mountains the woods would fall apart into many pieces and signs would stand there like boxes, so both stay in the resin. So do the names of a few houses: a resin printer writes them so small that they hide none. */
export const glued = d => Object.keys(GLUED).filter(k => d.resin.glue[k] ?? (k === 'route' || k === 'water' || (d.style === 'city' && !(k === 'names' && d.area && d.area.width < d.size * 3)) || (k === 'names' && d.names.plates)));
/** The roles that are printed in the resin itself: all of the map except what is glued in. */
export const inResin = d => { const g = glued(d); return ['low', 'mid', 'high', 'peak', 'stream', 'ground', 'road', 'wall', 'roof', 'flat', 'resin', ...(g.includes('green') ? [] : ['forest', 'forest2', 'green']), ...['route', 'water'].filter(r => !g.includes(r))]; };
/** The colour of every role in a design, before any limit on the number of filaments. */
export const colorsOf = d => {
  const own = { resin: '#b7bcc1', ...palette(d.palette).colors }, c = { ...own, ...d.colors }; c.mark = d.colors.mark || c.route;      // marked buildings look like the run, so they need no filament of their own
  if (DETAIL[d.detail]?.resin) for (const r of inResin(d)) c[r] = c.resin;
  // a frame in another colour keeps text that can be read on it, unless the text got a colour of its own
  if (d.colors.frame && !d.colors.label && contrast(c.frame, c.label) < 2.6) c.label = [c.names, own.frame, '#ffffff', '#17181a'].find(v => contrast(c.frame, v) >= 3.2);
  return { ...flagColors(c, lab), ...c };
};
const light = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
/** How well text of one colour can be read on another, from 1 to 21. */
export const contrast = (a, b) => { const p = light(a), q = light(b); return (Math.max(p, q) + 0.05) / (Math.min(p, q) + 0.05); };
/** For every part of the map: can the names be read on it (1), would the colour of the frame be readable there (2), and do the names stand out well (4)? */
export const readable = colors => ROLE_IDS.map(r => (contrast(colors.names, colors[r]) >= 2.15 ? 1 : 0) + (contrast(colors.frame, colors[r]) >= 3.2 ? 2 : 0) + (contrast(colors.names, colors[r]) >= 2.6 ? 4 : 0));

// What belongs together when filaments run short: land with land, forest with land, water only with water.
const FAMILY = { mark: 'route', resin: 'land', low: 'land', mid: 'land', high: 'land', peak: 'land', ground: 'land', road: 'built', wall: 'built', roof: 'built', flat: 'built', forest: 'green', forest2: 'green', green: 'green', water: 'water', stream: 'water', route: 'route', accent: 'accent', names: 'text', label: 'text', frame: 'frame' };
const APART = { 'land green': 0.1, 'built land': 0.05, 'built green': 0.4, 'frame land': 0, 'built frame': 0.05, 'frame green': 0.12, 'land text': 0.22, 'built text': 0.22, 'accent route': 0, 'accent text': 0.02, 'route text': 0.3, 'accent land': 0.15 };
for (const r in FLAG_ROLES) FAMILY[r] = 'flag';
const apart = (a, b) => { let m = 0; for (const p of a) for (const q of b) { const f = FAMILY[p], g = FAMILY[q]; if (f !== g && f !== 'flag' && g !== 'flag') m = Math.max(m, APART[[f, g].sort().join(' ')] ?? (f === 'water' || g === 'water' ? 0.8 : 0.3)); } return m; };
const WEIGHT = { route: 3.2, mark: 2.6, names: 2.6, label: 2.4, water: 1.6, frame: 1.4, green: 1.15, forest: 1.15, accent: 1, low: 1.2, peak: 1.2, ground: 1.3, wall: 1.2 };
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
  const need = g => Math.max(...g.roles.map(r => WEIGHT[r] || (r in FLAG_ROLES ? 2.2 : 1))), flag = g => g.roles.some(r => r in FLAG_ROLES), only = g => g.roles.every(r => r in FLAG_ROLES);
  const clash = (a, b) => { const on = a.roles.concat(b.roles); return (on.includes('route') && on.some(r => ['low', 'mid', 'high', 'peak', 'forest', 'ground', 'green', 'wall', 'roof', 'flat', 'road'].includes(r))) || (on.includes('names') && on.some(r => ['low', 'mid', 'forest', 'ground', 'green'].includes(r))) || (on.includes('label') && on.includes('frame')) || (flag(a) && flag(b)); };
  while (groups.length > Math.max(2, max)) {
    let best = null;
    for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) {
      const a = groups[i], b = groups[j], cost = looks(a.color, b.color) * Math.min(need(a), need(b)) + apart(a.roles, b.roles) + (clash(a, b) ? 5 : 0);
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
/** The narrowest map in metres: one house fills it. */
export const LEAST_WIDTH = 10;
/** Whether some buildings stand out from the others, and all that decides how: a map is built again only when this changes. */
export const anyChosen = d => d.marks.length > 0 || d.tour.on;
export const choiceKey = d => [d.marks.map(m => [m.id, m.at, m.color, m.big, m.model, m.hide, m.label, m.name]), d.tour.on ? d.tour : 0];
export const blank = () => ({
  v: 1, title: '', subtitle: '',
  route: null,                                  // {lines: [encoded...], km, climb, seconds, date, ele: [...]}
  trim: 0,                                      // the line is hidden so many metres around the start and the finish
  area: null,                                   // {center: [lon, lat], width: metres across the map}; null = fit the route
  zoom: 1, turn: 0,                             // used when area is null
  shape: 'hexagon', size: 200, style: 'relief', detail: 'standard',
  height: 1,                                    // mountain (or building) height, 1 = automatic
  show: { forest: true, water: true, streams: true, roads: null, buildings: true, roofs: true, markers: true, models: true },   // null = as the style suits; models: real 3D models of landmarks where there are some
  routeWidth: 1,
  palette: 'wall', colors: {}, maxColors: 0,
  names: { count: null, on: {}, move: {}, text: {}, own: [], size: 1, heights: true, plates: false, lang: '', maker: '', hide: [], like: [] },      // maker: the language of whoever makes the map; it chooses between two local names of one place
  frame: { style: 'text', font: 'clear', facts: ['km', 'climb', 'time', 'date'], text: {}, runs: [], flag: '', scale: null, line: true, profile: true },   // flag = a country code; scale null = on flat city maps, where nothing hides it
  resin: { glue: {}, gap: 0.15, nozzle: 'standard', printer: 'saturn' },      // only for detail 'resin': which coloured parts are glued in (empty = as it suits the map), the clearance around them in mm, the nozzle they are printed with, the resin printer
  marks: [],                                    // buildings that somebody picked: [{id: 'w123', at: [lon, lat], name, label: its name stands on the map, color: in the colour of marked buildings, big: times bigger than real, model: '' = the best that is found | 'none' = from map data | a key of models.js, hide: left out}]
  tour: { on: false, big: 1.6, names: true, color: true, off: [] },      // the tourist map: landmarks stand bigger than they are, off: ids that stay ordinary
  back: 'nail', message: '', units: 'km', comma: false,          // comma: 26,3 KM and 5. 4. 2026 instead of 26.3 KM and 5 APR 2026
});

const clamp = (v, a, b, d) => { v = Number(v); return Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d; };
const pick = (v, o, d) => (o instanceof Array ? o.includes(v) : typeof v === 'string' && Object.hasOwn(o, v)) ? v : d;
const str = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f<>]/g, ' ').slice(0, n) : '';
const note = (v, n, rows) => typeof v === 'string' ? v.replace(/\r\n?/g, '\n').split('\n').slice(0, rows).map(s => str(s, n)).join('\n').slice(0, n) : '';
const isHex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const map = (o, n, f) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).slice(0, n).map(([k, v]) => [String(k).slice(0, 60), f(v, k)]).filter(e => e[1] !== undefined));

/** Any object in, a safe and complete design out. Links and files from other people go through this. */
export function clean(x) {
  const b = blank(); if (!x || typeof x !== 'object') return b;
  const n = x.names || {}, f = x.frame || {}, r = x.route, s = x.show || {}, q = x.resin || {}, t = x.tour || {}, lonLat = v => [clamp(v[0], -180, 180, 0), clamp(v[1], -84, 84, 0)], ids = new Set();
  const d = {
    v: 1, title: str(x.title, 60), subtitle: str(x.subtitle, 80),
    route: r && Array.isArray(r.lines) && r.lines.length ? {
      lines: r.lines.slice(0, 200).filter(l => typeof l === 'string' && l.length < 60000), km: clamp(r.km, 0, 50000, null), climb: r.climb == null ? null : clamp(r.climb, 0, 200000, null),
      seconds: r.seconds == null ? null : clamp(r.seconds, 0, 1e8, null), date: /^\d{4}-\d\d-\d\d$/.test(r.date) ? r.date : null, ele: Array.isArray(r.ele) ? r.ele.slice(0, 400).map(v => clamp(v, -500, 9000, 0)) : null } : null,
    trim: clamp(x.trim, 0, 5000, 0),
    area: Array.isArray(x.area?.center) ? { center: [clamp(x.area.center[0], -180, 180, 0), clamp(x.area.center[1], -84, 84, 0)], width: clamp(x.area.width, LEAST_WIDTH, 2e6, 10000) } : null,
    zoom: clamp(x.zoom, 0.2, 1.6, 1), turn: clamp(x.turn, -180, 180, 0),
    shape: pick(x.shape, SHAPES, b.shape), size: Math.round(clamp(x.size, 50, 340, b.size)), style: pick(x.style, STYLES, b.style), detail: pick(x.detail, DETAIL, b.detail),
    height: clamp(x.height, 0.2, 3, 1), show: Object.fromEntries(Object.keys(b.show).map(k => [k, k in s ? (s[k] === null ? null : !!s[k]) : b.show[k]])), routeWidth: clamp(x.routeWidth, 0.5, 2.5, 1),
    palette: PALETTES.some(p => p.id === x.palette) ? x.palette : b.palette, colors: map(x.colors, 30, (v, k) => k in ROLES && isHex(v) ? v.toLowerCase() : undefined), maxColors: Math.round(clamp(x.maxColors, 0, 20, 0)),
    names: { count: n.count == null ? null : Math.round(clamp(n.count, 0, 40, 5)), on: map(n.on, 200, v => !!v), move: map(n.move, 200, v => Array.isArray(v) ? [clamp(v[0], -100, 100, 0), clamp(v[1], -100, 100, 0), ...(v[2] > 0 ? [Math.round(clamp(v[2], 1, 9, 1))] : [])] : undefined),
      text: map(n.text, 200, v => str(v, 60)), size: clamp(n.size, 0.6, 2.2, 1), heights: 'heights' in n ? !!n.heights : true, plates: !!n.plates, hide: (Array.isArray(n.hide) ? n.hide : []).slice(0, 60).map(v => str(v, 60)).filter(Boolean), like: (Array.isArray(n.like) ? n.like : []).slice(0, 24).map(v => str(v, 60)).filter(Boolean), lang: /^[a-z]{2}$/.test(n.lang) ? n.lang : '', maker: /^[a-z]{2}$/.test(n.maker) ? n.maker : '',
      own: (Array.isArray(n.own) ? n.own : []).slice(0, 40).map((o, i) => ({ id: str(o.id, 20) || 'own' + i, text: str(o.text, 60), lon: clamp(o.lon, -180, 180, 0), lat: clamp(o.lat, -84, 84, 0), kind: pick(o.kind, ['dot', 'peak', 'none'], 'dot') })).filter(o => o.text) },
    frame: { style: pick(f.style, FRAMES, b.frame.style), font: pick(f.font, FONTS, b.frame.font), flag: pick(f.flag, FLAGS, ''), facts: Array.isArray(f.facts) ? f.facts.filter(v => ['km', 'climb', 'time', 'date', 'pace', 'coords'].includes(v)).slice(0, 6) : b.frame.facts,
      text: map(f.text, 12, v => str(v, 60)), runs: (Array.isArray(f.runs) ? f.runs : []).slice(0, 12).map(q => [str(String(q[0] ?? ''), 24), str(String(q[1] ?? ''), 24)]), scale: 'scale' in f && f.scale !== null ? !!f.scale : null, line: 'line' in f ? !!f.line : true, profile: 'profile' in f ? !!f.profile : true },
    resin: { glue: map(q.glue, 9, (v, k) => k in GLUED ? !!v : undefined), gap: Math.round(clamp(q.gap, 0.03, 0.5, b.resin.gap) * 100) / 100, nozzle: pick(q.nozzle, ['standard', 'fine'], b.resin.nozzle), printer: pick(q.printer, RESIN_PRINTERS, b.resin.printer) },
    marks: (Array.isArray(x.marks) ? x.marks : []).filter(m => Array.isArray(m?.at) && !ids.has(str(m.id, 40)) && ids.add(str(m.id, 40))).slice(0, 40).map(m => ({ id: str(m.id, 40), at: lonLat(m.at), name: str(m.name, 60), label: 'label' in m ? !!m.label : true, color: 'color' in m ? !!m.color : true, big: Math.round(clamp(m.big, 1, 6, 1) * 100) / 100, model: str(m.model, 200), hide: !!m.hide })),
    tour: { on: !!t.on, big: Math.round(clamp(t.big, 1, 6, b.tour.big) * 100) / 100, names: 'names' in t ? !!t.names : true, color: 'color' in t ? !!t.color : true, off: (Array.isArray(t.off) ? t.off : []).slice(0, 60).map(v => str(v, 40)).filter(Boolean) },
    back: pick(x.back, ['nail', 'magnets', 'stand', 'plain'], b.back), message: note(x.message, 160, 7), units: pick(x.units, ['km', 'mi'], 'km'), comma: !!x.comma,
  };
  return d;
}

const slim = (o, b) => { const out = {}; for (const k in o) { const v = o[k], w = b?.[k]; if (JSON.stringify(v) === JSON.stringify(w)) continue; out[k] = v && w && typeof v === 'object' && !Array.isArray(v) && typeof w === 'object' && !Array.isArray(w) ? slim(v, w) : v; } return out; };
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
/** A design as a short text for links, and back. Only what differs from the defaults is stored. */
export const pack = d => b64(deflateSync(strToU8(JSON.stringify(slim(d, blank()))), { level: 9 }));
export const unpack = s => {
  const u = Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), o = JSON.parse(strFromU8(inflateSync(u, { out: new Uint8Array(1 << 21) }))), b = blank();
  return clean({ ...b, ...o, show: { ...b.show, ...o.show }, names: { ...b.names, ...o.names }, frame: { ...b.frame, ...o.frame }, resin: { ...b.resin, ...o.resin }, tour: { ...b.tour, ...o.tour } });
};
