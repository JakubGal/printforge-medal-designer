// A map described in words: place names and simple settings in, a finished design out.
// The links that an assistant writes (#via=...) and the MCP server both use this file, so they understand the same words.
import { blank, clean, roofIsEnough, BORDERS, STYLES, SHAPES, FRAMES, FONTS, SIGNS, PALETTES, ROLES, DETAIL, RESIN_PRINTERS, SMALLEST, LARGEST, setDetail } from './design.js';
import { lookUp, isBuilding, spanOf, pool, routeOnFoot, trailInfo, trailLine, trailsIn, findTrails } from './data.js';
import { plain } from './find.js';
import { FLAGS, FLAG_ROLES, flagCode } from './flags.js';
import { PAINTED, PAINTED_IDS, LEVELS, offered, onOne, paintAs } from './handmade.js';
import { inOne } from './printers.js';
import { packRoute, lineLength, unpackRoute, parseTime, dates } from './route.js';
import { distM, decodeLine } from './geo.js';
import { firstDesign, framed } from './looks.js';
import { layout } from './layout.js';
import { ARRANGEMENTS, arrange, arrangements, setShape, stepsOf, wholeOf } from './tiles.js';

const PARTS = Object.keys(ROLES).filter(r => !(r in FLAG_ROLES));
/**
 * Every setting that is understood. llms.txt and the tools of the MCP server are written from this list.
 * say: the meaning; list: several values (in a link separated by |); of: the values allowed; number: a number.
 */
export const WORDS = {
  via: { list: true, say: 'Route through these places, in this order. Each one is a name ("Rysy") or "lat,lon". Between them the line follows real paths and streets, so two to six places are usually enough.' },
  way: { of: ['oneway', 'loop', 'return'], say: 'For via: loop = back to the start on paths, return = back the same way. Default: oneway' },
  trail: { say: 'A marked hiking trail by its name, for example "Tour du Mont Blanc". Add near if the name is common.' },
  near: { say: 'A place that helps to find the right via, trail or place when names are common.' },
  line: { list: true, say: 'The route as an encoded polyline with precision 5.' },
  place: { say: 'A map around this place, without a route. It can be a mountain, a town, a whole country, a region, a national park or a single building, such as "Saint Elisabeth Cathedral, Košice".' },
  width: { number: true, say: 'Kilometres shown across the map, down to 0.01 (10 metres) for a single house or a statue. Left out: the route fits nicely, or a width that suits the place.' },
  border: { of: BORDERS, say: 'Only with a place that has a border, such as a country, a region or a national park: land = only that land rises like a relief out of a flat plate; line = its border is a raised line, and the land around it is there as well; none = without. Default: land, and line for an island state' },
  neighbours: { of: ['on', 'off'], say: 'Only with border=line or none: on = the borders of the neighbouring countries are there as well, as thinner lines, off = without them. Default: on' },
  title: { say: 'Name on the frame. Left out: a peak, lake or town on the route.' },
  subtitle: { say: 'Second, smaller line on the frame. Left out: the country of a place, the town of a building, the height of a peak.' },
  km: { number: true, say: 'Distance to print, if it should differ from the measured one, for example the official 42.195.' },
  climb: { number: true, say: 'Metres climbed to print, if they should differ from the measured ones.' },
  time: { say: 'Finish time, like 4:05:30.' },
  date: { say: 'Date, like 2026-05-17. The first day of something that took several.' },
  until: { say: 'Last day of something that took several, like 2026-08-08: with date=2026-08-03 the frame says 3\u20138 AUG 2026. Left out: it took one day.' },
  runs: { list: true, say: 'Several runs on the same route, each with a label and a time: "2024 4:12:07". They are all listed on the one frame.' },
  style: { of: Object.keys(STYLES), say: `${Object.entries(STYLES).map(([k, v]) => `${k} = ${v.hint[0].toLowerCase()}${v.hint.slice(1)}`).join('; ')}. Left out: city wherever people live and the print would show the houses, relief elsewhere.` },
  palette: { of: PALETTES.map(p => p.id), say: `Colours: ${PALETTES.filter(p => !p.old).map(p => `${p.id} (${p.about})`).join(', ')}. Left out: one that suits this kind of map.` },
  colors: { list: true, say: `Single parts in other colours, such as "route:#ff3300". Parts: ${PARTS.join(', ')}.` },
  filaments: { number: true, say: 'At most this many colours, 1 to 12. Fewer colours print faster and cost less.' },
  paint: { of: [...PAINTED_IDS, 'none'], say: `Once it is printed, somebody paints it by hand with a brush and acrylic paint. The site paints the map by itself, stroke by stroke, and writes a plan with the paints, the brushes and every step. ${PAINTED_IDS.map(k => `${k} = ${PAINTED[k].hint}`).join('; ')}. Left out: none, it stays as it is printed` },
  paint_detail: { of: Object.keys(LEVELS), say: 'Only with paint: quick = a few fast strokes on peaks, heights and the route, enough for most runs; fine = fine strokes everywhere, and in towns every roof and window, which takes a few hours. Default: fine for towns, quick for everything else' },
  paint_base: { of: ['one', 'own'], say: `Only with paint: one = everything below the paint is printed in one colour, quicker and cheaper; own = it is printed in the colours of the palette, and the paint gives them light and shadow, only for ${PAINTED_IDS.filter(k => PAINTED[k].on.includes('own')).join(', ')}. Left out: what suits the kind of painting` },
  shape: { of: Object.keys(SHAPES), say: 'Outline of the piece. A poster has room for a height profile and more text. Default: hexagon' },
  size: { number: true, say: `Width in mm, any whole number from ${SMALLEST}: 80 fridge magnet, 120 small, 160 desk, 200 shelf, 250 large, 300 wall. The largest that fits on a Bambu Lab H2S: ${Object.entries(LARGEST).map(([k, v]) => `${v} for a ${k}`).join(', ')}. Default: 200` },
  tiles: { of: ARRANGEMENTS, say: 'Several prints that lie side by side and make one larger picture; size is then the width of one of them. Hexagons: row2 = 2 side by side, row3 = 3 in a row, flower3 = 3 as a triangle, flower7 = 7 as a flower. Squares and posters: row2, row3, grid2 = 2 x 2, grid3x2 = 3 x 2, grid3 = 3 x 3. The map is spread over all of them, so everything on it gets larger; for more land give a larger width as well. Every tile is printed on its own. Default: one' },
  detail: { of: Object.keys(DETAIL), say: 'standard = 0.4 mm nozzle, quick and cheaper, for mountains and big pieces. fine = 0.2 mm nozzle, shows small houses and narrow streets, takes about four times as long, for cities and small pieces. resin = for a resin (SLA) printer, the finest: the map in one colour with roofs, towers and windows; the route, the water and the parks are separate coloured parts from a filament printer that are glued in. Best for old towns, 1 to 2 km across. Default: fine' },
  gap: { number: true, say: 'Only with detail=resin: room around every glued-in part in mm, 0.05 to 0.4. Default: 0.15' },
  printer: { of: Object.keys(RESIN_PRINTERS), say: 'Only with detail=resin: the size of the resin printer, so that a big map is cut into pieces that fit. mars = small, saturn = medium, jupiter = big, whole = never cut. Default: saturn' },
  height: { number: true, say: 'Height of the mountains or buildings: 1 = normal, 0.3 to 2.5.' },
  turn: { number: true, say: 'Degrees the map is turned, 0 = north up.' },
  mark: { list: true, say: 'Buildings that stand out, each in a colour of its own and with its name: a name ("Eiffel Tower") or "lat,lon". Add x2 at the end to make one twice as big as it really is, 1 to 6.' },
  tourist: { say: 'on = a tourist map: the best-known buildings are bigger than they really are and carry their names. A number from 1 to 3 says how much bigger, off = everything in its real size. Default: off' },
  names: { list: true, say: 'Extra places to mark on the map.' },
  count: { number: true, say: 'How many names are chosen automatically, 0 to 30.' },
  hide: { list: true, say: 'Names that should not be shown.' },
  signs: { of: Object.keys(SIGNS), say: `What carries the names on the map: ${Object.entries(SIGNS).map(([k, v]) => `${k} = ${v.hint[0].toLowerCase()}${v.hint.slice(1)}`).join('; ')}. Left out: low on city maps, plain on all others.` },
  lang: { say: 'Language of the names, two letters such as en, de or sk. Default: as on local maps.' },
  frame: { of: Object.keys(FRAMES), say: `${Object.entries(FRAMES).map(([k, v]) => `${k} = ${v.hint[0].toLowerCase()}${v.hint.slice(1)}`).join('; ')}. Default: text` },
  font: { of: Object.keys(FONTS), say: 'Letters on the frame: clear, sign (like trail signs), round, slab, bib (like race numbers). Default: clear' },
  caps: { of: ['capitals', 'written'], say: 'Texts on the frame only in capitals, or exactly as they are written. Left out: what suits the letters.' },
  facts: { list: true, say: 'Numbers on the frame and their order, any of: km, climb, pace, time, date, and coords, the latitude and longitude of a map without a route.' },
  units: { of: ['km', 'mi'], say: 'Default: km' },
  format: { of: ['point', 'comma'], say: 'How numbers and dates are written on the frame: point = 26.3 KM, 5 APR 2026; comma = 26,3 KM, 5. 4. 2026, as in most of Europe. Default: point' },
  flag: { say: `Flag of a country on the frame, in its own colours: the name of the country or its code. Left out: no flag. There are ${Object.keys(FLAGS).join(', ')}.` },
  message: { say: 'A personal message for the back of the piece, such as For Dad, Christmas 2026. It is cut into the underside. Up to 160 letters' },
  back: { of: ['nail', 'magnets', 'stand', 'plain'], say: 'What is on the back: a slot for a nail, holes for magnets, feet for a desk, or nothing. Default: nail' },
  trim: { number: true, say: 'The line is hidden this many metres around the start and the finish, so nobody sees where someone lives.' },
};

/** Painting by hand has words of its own. Where it is not offered, they mean as little as any other strange word. */
const HAND = ['paint', 'paint_detail', 'paint_base'], strange = k => !Object.hasOwn(WORDS, k) || !offered.painting && HAND.includes(k);
/** The words that this site understands today. */
export const wordsNow = () => Object.fromEntries(Object.entries(WORDS).filter(([k]) => !strange(k)));

const list = v => (Array.isArray(v) ? v : String(v ?? '').split('|')).map(s => String(s).trim()).filter(Boolean);
const number = (v, what) => { const n = Number(String(v).replace(',', '.').replace(/[^\d.+-]/g, '')); if (!Number.isFinite(n)) throw new Error(`"${v}" is not a number (${what}).`); return n; };
const oneOf = (v, o, what) => { const s = String(v).trim().toLowerCase(), keys = Array.isArray(o) ? o : Object.keys(o); const hit = keys.find(k => k === s) || keys.find(k => o[k]?.label?.toLowerCase() === s || String(o[k]).toLowerCase() === s); if (!hit) throw new Error(`"${v}" is not a ${what}. Choose from: ${keys.join(', ')}.`); return hit; };
export const seconds = (v, km) => { const s = parseTime(v, km); if (s == null) throw new Error(`"${v}" is not a time. Write it like 4:05:30.`); return s; };
const dayOf = v => { const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(v.trim()), t = m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : '', at = Date.parse(t); if (!Number.isFinite(at) || new Date(at).toISOString().slice(0, 10) !== t) throw new Error(`"${v}" is not a date. Write it like 2026-05-17.`); return t; };
/** Writes the first and the last day into a route. Both may stand in `date`, like 2026-08-03/2026-08-08. What is not said stays, but a last day that a new first one has passed goes. */
function days(r, date, until) {
  const both = date && /^\s*(\S+?)\s*(?:\/|\.\.|[\u2013\u2014]|\s(?:-|to|until)\s)\s*(\S+)\s*$/i.exec(String(date)), first = date ? dayOf(both ? both[1] : String(date)) : r.date, said = until || (both ? both[2] : ''), last = said ? dayOf(String(said)) : r.until;
  if (said && !first) throw new Error('"until" is the last day of something that took several. Say the first one as well, with "date".'); if (said && last < first) throw new Error(`"until" is ${last}, which is before the first day, ${first}.`);
  delete r.until; Object.assign(r, dates(first, last));
}
const coords = s => { const m = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/.exec(s); return m && Math.abs(m[1]) <= 85 && Math.abs(m[2]) <= 180 ? { name: '', lat: +m[1], lon: +m[2], detail: 'coordinates' } : null; };
const at = p => [p.lon, p.lat], far = (a, b) => distM(at(a), at(b));
const label = p => p.name ? `${p.name}${p.detail && p.detail !== 'coordinates' ? `, ${p.detail}` : ''}` : `${p.lat.toFixed(4)}, ${p.lon.toFixed(4)}`;

/** Finds places that belong together: of all places with these names, the ones that lie closest to each other. */
export async function findPlaces(names, { near = null, signal, lang } = {}) {
  const cities = new Set(), look = async (q, by) => { const c = coords(q); if (c) return [c]; const r = await lookUp(q, { near: by, signal, lang }); if (r[0]?.kind === 'city') cities.add(q); return cities.has(q) ? r.filter(p => /^(city|town)$/.test(p.kind)) : r; };      // Berlin is the city, not a bar called Berlin near the other places
  let options = await pool(names, 2, n => look(n, near));
  names.forEach((n, i) => { if (!options[i].length) throw new Error(`"${n}" was not found on the map. Try another spelling, add the region, or give its position as "lat,lon".`); });
  const best = () => {                                         // the chain of places with the shortest way, a little in favour of the better known ones
    let row = options[0].map((p, k) => ({ cost: k * 4000 + (near ? distM(near, at(p)) * 0.5 : 0), way: [p] }));
    for (let i = 1; i < options.length; i++) row = options[i].map((p, k) => row.reduce((b, r) => { const c = r.cost + far(r.way.at(-1), p) + k * 4000; return c < b.cost ? { cost: c, way: [...r.way, p] } : b; }, { cost: Infinity }));
    return row.reduce((a, b) => b.cost < a.cost ? b : a).way;
  };
  let way = best();
  // common names (a hill, a hut) are often only found when the search knows the region
  if (names.length > 1 || near) {
    const middle = near || at(way.map(p => [p, way.map(q => far(p, q)).sort((a, b) => a - b)[way.length >> 1]]).sort((a, b) => a[1] - b[1])[0][0]);
    if (way.some(p => distM(middle, at(p)) > 25000)) { const again = await pool(names, 2, (n, i) => distM(middle, at(way[i])) > 25000 && !coords(n) ? look(n, middle) : null); options = options.map((o, i) => again[i]?.length ? [...again[i], ...o] : o); way = best(); }
  }
  return way;
}

/** The trail somebody means. Of several with one name it is the longest: the others are sections of it. */
async function findTrail(name, middle, signal) {
  const all = await findTrails(name, { signal }), o = 0.35, near = middle ? await trailsIn([middle.lon - o, middle.lat - o * 0.7, middle.lon + o, middle.lat + o * 0.7], { limit: 100, signal }).catch(() => []) : [], ids = new Set(near.map(n => n.id));
  const here = all.filter(t => ids.has(t.id)), hits = here.length ? here : middle ? near.filter(t => plain(t.name).includes(plain(name))) : all, same = hits.filter(t => plain(t.name) === plain(hits[0].name)); if (same.length < 2) return hits[0] || null;
  const long = await pool(same.slice(0, 6), 2, async t => ({ ...t, of: same.length, metres: (await trailInfo(t.id, { signal }).catch(() => null))?.length || 0 })); return long.reduce((a, b) => b.metres > a.metres ? b : a);
}

/**
 * {design, notes: [what was understood], places, guess}. on(text, 0..1) reports progress. base: the map to change; without it a new one is made, see firstDesign(). start: a recorded run for the new map, {route, title, runs}.
 * speak: the language for the names of the places. guess: whether the style still has to be found out, because the map data did not come in time.
 */
export async function designFrom(q, { on = () => {}, base = null, start = null, signal, speak: lang } = {}) {
  const odd = Object.keys(q).filter(k => strange(k) && q[k] !== undefined && q[k] !== ''), notes = []; q = Object.fromEntries(Object.entries(q).filter(([k]) => !strange(k))); let d = structuredClone(base || blank()), guess = false;
  const laid = stepsOf(d); if (laid.length > 1 && ['place', 'via', 'trail', 'line', 'width'].some(k => k in q)) d.tiles = [[0, 0]];      // width and place speak of the whole picture: it is chosen for one tile and laid out again below
  const none = k => k in q && q[k] !== undefined && q[k] !== null && /^\s*-?\s*$/.test(String(q[k])), has = k => q[k] !== undefined && q[k] !== null && !none(k);      // '' or '-' takes something away again
  if (odd.length) notes.push(`Not understood: ${odd.join(', ')}.`);
  let lines = null, middle = null, places = [];
  if (has('near')) { on('Looking up the places', 0.05); [middle] = await findPlaces([String(q.near)], { signal, lang }); }
  if (has('via')) {
    const names = list(q.via); if (names.length < 2 && !['loop', 'return'].includes(q.way)) throw new Error('A route needs at least two places in "via", separated by |. For a map without a route use "place".');
    on('Looking up the places', 0.1); places = await findPlaces(names, { near: middle && at(middle), signal, lang }); const way = has('way') ? oneOf(q.way, ['oneway', 'loop', 'return'], 'way') : 'oneway';
    const pts = places.map(at), long = pts.slice(1).findIndex((p, i) => distM(pts[i], p) > 80000); if (long >= 0) throw new Error(`"${names[long]}" (${label(places[long])}) and "${names[long + 1]}" (${label(places[long + 1])}) are ${Math.round(far(places[long], places[long + 1]) / 1000)} km apart. Add places in between, or say more exactly which ones you mean.`);
    if (way === 'loop' && distM(pts[0], pts.at(-1)) > 30) { pts.push(pts[0]); } on('Finding the path', 0.35);
    const r = await routeOnFoot(pts, { signal }); let l = r.line; r.legs?.forEach((g, i) => { if (!g.snapped && distM(pts[i], pts[i + 1]) > 40) notes.push(`No path was found between ${label(places[i])} and ${label(places[(i + 1) % places.length])}, so that part is a straight line.`); });
    if (way === 'return') l = [...l, ...l.slice(0, -1).reverse()]; lines = [l]; notes.push(`Route: ${places.map(label).join(' \u2192 ')}`);
  } else if (has('trail')) {
    on('Looking up the trail', 0.15); let t; if (/^\d+$/.test(String(q.trail).trim())) t = { id: +q.trail, name: (await trailInfo(+q.trail, { signal })).name };
    else t = await findTrail(String(q.trail), middle, signal);
    if (!t) throw new Error(`No marked trail called "${q.trail}" was found${middle ? ` near ${middle.name}` : ''}. Describe the route with "via" instead.`);
    on('Loading the trail', 0.4); lines = await trailLine(t.id, { signal }); if (!lines.length) throw new Error(`The line of "${t.name || q.trail}" could not be loaded.`); if (!has('title') && !d.title && t.name) d.title = t.name; notes.push(`Trail: ${t.name || t.id}, ${Math.round(lines.reduce((s, l) => s + lineLength(l), 0) / 100) / 10} km${t.of > 1 ? `, the longest of ${t.of} with this name` : ''}`);
  } else if (has('line')) { lines = list(q.line).map(s => decodeLine(s)).filter(l => l.length > 1); if (!lines.length) throw new Error('The "line" could not be read. It has to be an encoded polyline with precision 5.'); }
  // a new map: everything that is not said is chosen to suit the place or the route
  const begin = async what => { const set = base ? { shape: base.shape, size: base.size, detail: base.detail } : {}; if (has('style')) set.style = oneOf(q.style, STYLES, 'style'); if (has('shape')) set.shape = oneOf(q.shape, SHAPES, 'shape'); if (has('detail')) set.detail = oneOf(q.detail, DETAIL, 'detail level'); if (has('size')) set.size = number(q.size, 'size'); on('Looking at the land', 0.5); const r = await firstDesign({ title: d.title, ...what }, { set, maker: !lang || lang === 'en' ? '' : lang, signal }), o = await r.late?.catch(() => null); d = o ? framed(r.design, o) : r.design; guess = !r.sure && !set.style; };      // nobody sees the map yet, so there is time to wait for the outline of a country
  if (start && !base) await begin(start); else if (lines && !base) await begin({ lines });
  if (lines) { if (base) d.route = packRoute(lines, { km: Math.round(lines.reduce((s, l) => s + lineLength(l), 0) / 10) / 100, climb: null, seconds: null, date: null, ele: null }); if (base) { d.area = null; d.zoom = 1; d.border = null; } d.names = { ...d.names, on: {}, move: {}, like: has('via') ? [...new Set([...places.map(p => p.name), ...list(q.via).filter(n => !coords(n)).map(n => n.split(',')[0].trim())])].filter(Boolean) : [] }; }

  if (has('place')) {
    on('Looking up the place', 0.2); const [p] = await findPlaces([String(q.place)], { near: middle && at(middle), signal, lang }); places.push(p);
    const w = has('width') ? number(q.width, 'width') * 1000 : 0, was = d; await begin({ place: p, width: w }); if (base) { d = { ...was, area: d.area, border: d.border, frame: d.border || was.border ? { ...was.frame, facts: d.frame.facts } : was.frame, title: was.title || p.name, style: ['city', 'relief'].includes(was.style) ? d.style : was.style }; guess = false; } const wide = d.area.width; notes.push(`Map around ${label(p)}, ${wide < 1000 ? `${Math.round(wide)} m` : `${Math.round(wide / 100) / 10} km`} wide`);
  } else if (has('width') && (d.route || d.area)) {
    const w = number(q.width, 'width') * 1000; if (d.area) d.area.width = w; else { const { layout } = await import('./layout.js'), c = clean({ ...d, zoom: 1 }), L = layout(c); d.area = { center: L.center, width: w }; }
  }
  if (none('border') && d.border) d.border.as = 'none'; if (has('border')) { const as = oneOf(q.border, BORDERS, 'way to show a border'); if (d.border) d.border.as = as; else if (as !== 'none') notes.push('This map has no border to show. For that "place" has to be a country, a region or a national park.'); }
  if (has('neighbours')) { const on = oneOf(q.neighbours, WORDS.neighbours.of, 'choice for the neighbours') === 'on'; if (typeof d.border?.near === 'boolean') { d.border.near = on; if (on && !has('border') && d.border.as === 'land') d.border.as = 'line'; } else if (on) notes.push('There are no borders of neighbours to show on this map.'); }
  if (!d.route && !d.area) throw new Error('Say what the map should show: "via" for a route through places, "trail" for a marked trail, or "place" for an area.');

  if (base) { for (const k of ['title', 'subtitle']) if (none(k)) d[k] = ''; if (none('message')) d.message = ''; if (none('runs')) d.frame.runs = []; if (none('flag')) d.frame.flag = ''; if (none('colors')) d.colors = {}; if (none('names')) d.names.own = []; if (none('mark')) d.marks = []; if (none('tourist')) d.tour = { ...d.tour, on: false }; if (none('hide')) d.names.hide = []; if (none('count')) d.names.count = null; if (none('lang')) d.names.lang = ''; if (none('filaments')) d.maxColors = 0; if (none('paint')) paintAs(d, ''); if (d.route) { if (none('time')) d.route.seconds = null; if (none('date')) d.route.date = null; if (none('date') || none('until')) delete d.route.until; } if (none('width')) { d.zoom = 1; if (d.route) d.area = null; } }
  if (has('title')) d.title = String(q.title); if (has('subtitle')) d.subtitle = String(q.subtitle);
  if (d.route) { const drawn = d.route.km; if (has('km')) d.route.km = number(q.km, 'km'); if (has('km') && !has('climb') && !has('facts') && drawn && Math.abs(d.route.km / drawn - 1) > 0.2) { d.frame.facts = d.frame.facts.filter(f => f !== 'climb'); notes.push(`The line drawn is ${Math.round(drawn * 10) / 10} km long, so its climb would not fit ${d.route.km} km. It was left off the frame; give "climb" to print one.`); } if (has('climb')) d.route.climb = number(q.climb, 'climb'); if (has('time')) d.route.seconds = seconds(q.time, d.route.km); if (has('date') || has('until')) days(d.route, has('date') && q.date, has('until') && q.until); }
  if (has('runs')) d.frame.runs = list(q.runs).map(r => { const m = /^(.*?)\s+(\d{1,3}(?::\d{2}){1,2}|\d{1,2}\s?h(?:\s?\d{1,2})?(?:\s?m(?:in)?)?)$/i.exec(r); return m ? [m[1].trim(), m[2].trim()] : [r, '']; });
  if (has('style')) d.style = oneOf(q.style, STYLES, 'style'); if (laid.length > 1 && d.tiles.length < 2) arrange(d, laid, 'finer'); if (has('shape')) setShape(d, oneOf(q.shape, SHAPES, 'shape')); if (has('detail')) { if (!base) d.detail = 'fine'; setDetail(d, oneOf(q.detail, DETAIL, 'detail level')); } if (has('gap')) d.resin.gap = number(q.gap, 'gap'); if (has('printer')) d.resin.printer = oneOf(q.printer, RESIN_PRINTERS, 'resin printer'); if (has('size')) d.size = number(q.size, 'size');
  if (has('tiles') || none('tiles')) { const id = none('tiles') ? 'one' : oneOf(q.tiles, ARRANGEMENTS, 'arrangement of tiles'); if (d.shape === 'circle' && id !== 'one') throw new Error('Circles do not touch along a side, so a circle stays on its own. Choose another shape for several tiles.'); if (d.shape !== 'circle' && !arrange(d, id, 'finer')) throw new Error(`"${id}" does not fit the shape ${d.shape}. Choose from: ${arrangements(d).map(a => a.id).join(', ')}.`); }
  if (has('width') && d.area && stepsOf(d).length > 1) d.area.width = number(q.width, 'width') * 1000 * d.size / wholeOf(d).w;
  if (has('palette')) { d.palette = oneOf(q.palette, Object.fromEntries(PALETTES.map(p => [p.id, p])), 'palette'); d.colors = {}; }
  if (has('colors')) for (const c of (typeof q.colors === 'object' && !Array.isArray(q.colors) ? Object.entries(q.colors).map(e => e.join(':')) : list(q.colors))) { const m = /^\s*(\w+)\s*[:=]\s*#?([0-9a-f]{6})\s*$/i.exec(c); if (!m || !(m[1] in ROLES)) throw new Error(`"${c}" is not a colour. Write it like route:#ff3300. Parts: ${PARTS.join(', ')}.`); d.colors[m[1]] = '#' + m[2].toLowerCase(); }
  if (has('paint')) { const k = oneOf(q.paint, { ...PAINTED, none: {} }, 'way to paint a map'); paintAs(d, k === 'none' ? '' : k); }
  if (has('paint_detail')) { const l = oneOf(q.paint_detail, LEVELS, 'level of painting'); if (d.paint.kind) d.paint.level = l; else notes.push('Nobody paints this map, so "paint_detail" changes nothing. Give "paint" as well.'); }
  if (d.paint.kind) { const { on, label } = PAINTED[d.paint.kind], b = has('paint_base') ? oneOf(q.paint_base, ['one', 'own'], 'print below the paint') : onOne(d) && on.includes('own') && (has('palette') || has('colors')) ? 'own' : d.paint.base; const single = b === 'one'; if (on.includes(b)) d.paint.base = b; else notes.push(single ? `"${label}" is made for a print in several colours, so the map is printed in those of its palette.` : `"${label}" covers the whole print, so it is printed in one colour.`); if (onOne(d) && has('palette') && !has('paint_base')) notes.push(`"${label}" covers the whole print, so nobody sees the palette.`); }
  if (has('filaments')) d.maxColors = number(q.filaments, 'filaments'); if (has('height')) d.height = number(q.height, 'height'); if (has('turn')) d.turn = number(q.turn, 'turn'); if (has('trim')) d.trim = number(q.trim, 'trim');
  if (has('count')) d.names.count = number(q.count, 'count'); if (has('lang')) d.names.lang = String(q.lang).trim().toLowerCase().slice(0, 2);
  if (has('frame')) d.frame.style = oneOf(q.frame, FRAMES, 'frame'); if (has('font')) d.frame.font = oneOf(q.font, FONTS, 'font'); if (has('caps')) d.frame.caps = oneOf(q.caps, ['capitals', 'written'], 'way to write the texts') === 'capitals'; if (has('signs')) d.names.sign = oneOf(q.signs, SIGNS, 'kind of sign'); if (has('facts')) d.frame.facts = list(String(q.facts).replace(/,/g, '|')).map(f => oneOf(f, ['km', 'climb', 'pace', 'time', 'date', 'coords'], 'number for the frame'));
  if (has('flag')) { const f = flagCode(q.flag); if (!f) throw new Error(`There is no flag for "${q.flag}". Choose from: ${Object.values(FLAGS).map(v => v[0]).join(', ')}.`); d.frame.flag = f; if (['slim', 'none'].includes(d.frame.style)) notes.push('The flag only shows on a frame with text.'); }
  if (has('units')) d.units = oneOf(q.units, ['km', 'mi'], 'unit'); if (has('format')) d.comma = oneOf(q.format, ['point', 'comma'], 'format') === 'comma'; if (has('back')) d.back = oneOf(q.back, ['nail', 'magnets', 'stand', 'plain'], 'back'); if (has('message')) d.message = String(q.message);
  if (has('names')) {
    on('Looking up the names', 0.7); const c = d.area?.center || unpackRoute(d.route).flat().at(0), found = await pool(list(q.names), 2, async n => { try { return [n, (await findPlaces([n], { near: c, signal, lang }))[0]]; } catch { return [n, null]; } });
    for (const [n, p] of found) if (p && distM(c, at(p)) < Math.max(400000, d.border ? d.area.width : 0)) d.names.own.push({ id: Math.random().toString(36).slice(2, 8), text: coords(n) ? n : p.name || n, lon: p.lon, lat: p.lat, kind: 'dot' }); else notes.push(`"${n}" was not found near this map, so it is not marked.`);
  }
  if (has('mark')) {
    on('Looking up the buildings', 0.8); const c = d.area?.center || unpackRoute(d.route).flat().at(0), { buildingAt } = await import('./osm.js'), wish = list(q.mark).map(v => { const m = /^(.*?)\s+x\s*(\d+(?:[.,]\d+)?)$/i.exec(v); return m ? [m[1].trim(), number(m[2], 'mark')] : [v, 1]; });
    const found = await pool(wish, 2, async ([n]) => { try { const [p] = await findPlaces([n], { near: c, signal, lang }); if (!p || distM(c, at(p)) > 100000) return null; if (p.id && isBuilding(p)) return { id: p.id, at: at(p), name: p.name, size: spanOf(p), h: 9 }; const b = await buildingAt(p.lon, p.lat, { signal, reach: 60, sure: true }); return b && { id: b.id, at: b.at, name: b.name || (coords(n) ? '' : p.name), size: b.size, h: b.h }; } catch (e) { return e.silent ? 0 : null; } });
    const scale = found.some(Boolean) ? layout(clean(d)).scale : 0; found.forEach((b, i) => { if (b) { const { size, h, ...m } = b, big = wish[i][1]; d.marks = [...(d.marks || []).filter(o => o.id !== b.id), { ...m, big, roof: roofIsEnough(d, { size, h }, scale * big) }]; } else notes.push(b === 0 ? `"${wish[i][0]}" could not be looked up, because the map server does not answer right now. Try again in a few minutes.` : `"${wish[i][0]}" was not found as a building near this map, so it is not marked.`); });
  }
  if (has('tourist')) { const v = String(q.tourist).trim().toLowerCase(); d.tour = { ...d.tour, on: !/^(off|no|false|0)$/.test(v), ...(/^\d/.test(v) && +v.replace(',', '.') >= 1 ? { big: number(v, 'tourist') } : {}) }; }
  if (has('hide')) { const gone = list(q.hide), low = new Set(gone.map(h => h.toLowerCase())); d.names.own = d.names.own.filter(o => !low.has(o.text.toLowerCase())); d.names.hide = [...new Set([...(d.names.hide || []), ...gone])]; }
  if (has('names')) { const back = new Set(list(q.names).map(n => n.toLowerCase())); d.names.hide = (d.names.hide || []).filter(h => !back.has(h.toLowerCase())); }
  if (d.maxColors === 1) { inOne(d); d.maxColors = 0; }
  on('Building the map', 0.9); return { design: clean(d), notes, places: places.map(p => ({ name: p.name, detail: p.detail, lat: p.lat, lon: p.lon })), guess };
}
