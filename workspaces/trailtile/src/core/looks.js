// What kind of map somebody begins, the ready looks that suit it, and the whole first design: the right piece of land, style, colours, frame
// and names, so that the very first picture is a good one. The page, the links of assistants and the MCP server all begin a map here.
import { blank, clean, oneColour, palette as colorOf, MOST_WIDTH, SHAPES } from './design.js';
import { layout, outline, fit } from './layout.js';
import { ashore, borderFrom, shoreOf } from './border.js';
import { setShape, stepsOf, timesWider } from './tiles.js';
import { packRoute, unpackRoute, lineLength } from './route.js';
import { isBuilding, loadMap, mapZoom, outlineOf, spanOf, widthFor, WIDE } from './data.js';
import { factsAt, factsAlong, factsOver, steepness } from './guess.js';
import { nameOf } from './find.js';
import { distM, lonIn, metresPerWorld, xToLon, yToLat } from './geo.js';
import { arid, snowFrom } from './climate.js';

// ------------------------------------------------------------------ kinds of maps
/** built: houses make the map, so it is a city map; everything else is about the land. */
export const KINDS = {
  building: { built: true }, village: { built: true }, town: { built: true }, city: { built: true }, cityrun: { built: true },
  trail: {}, ultra: {}, mountain: {}, island: {}, lake: {}, region: {}, desert: {},
};
const long = r => r.km >= 50 || (r.km >= 42 && r.climb >= 1200);
/** The kind of a map, from the design alone. It says the same before and after somebody tries another style, as long as the map shows the same land. */
export function kindOf(design) {
  const d = design, { width, center: at } = d.area || (d.route ? layout(d) : { width: 9000 }), w = width * timesWider(d), city = d.style === 'city'; if (!city && at && arid(at)) return 'desert';
  if (d.route) return city ? 'cityrun' : long(d.route) ? 'ultra' : 'trail';
  if (city) return w < 700 ? 'building' : w < 1450 ? 'village' : w < 2750 ? 'town' : 'city'; return w > 30000 ? 'region' : 'mountain';
}

// ------------------------------------------------------------------ the right piece of land
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), round = w => { const s = w < 1000 ? 50 : w < 10000 ? 100 : 1000; return Math.round(w / s) * s; };
const LIVES = /^(administrative|city|town|village|hamlet|suburb|quarter|neighbourhood|borough|district|city_district|municipality|locality|isolated_dwelling|residential|allotments)$/, TOP = /^(peak|volcano|saddle|ridge|hill|glacier|cliff|rock|arete)$/, ISLE = /^(island|islet|archipelago)$/, LAKE = /^(lake|reservoir|pond|lagoon|water|bay|fjord|basin|oxbow)$/, VALLEY = /^(valley|canyon|gorge|ravine)$/, GREEN = /^(park|garden|square|pedestrian|marketplace|zoo|theme_park|stadium|golf_course|cemetery|university|campus|marina|nature_reserve)$/;
/** An oval inside the box of a place, seen through the frame of this design: {center, width}. air: how much bigger than the place. */
function holding(box, design, air, spot = null) {
  const at = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2]; if (spot && (box[2] - box[0] > 60 || box[3] - box[1] > 40)) return { center: spot, width: 1.2e6 };      // a state with islands on the other side of the world: its box says nothing
  const a = distM([box[0], at[1]], [box[2], at[1]]) / 2 * air, b = distM([at[0], box[1]], [at[0], box[3]]) / 2 * air, o = outline(design), f = fit(Array.from({ length: 28 }, (_, i) => [a * Math.cos(i / 14 * Math.PI), b * Math.sin(i / 14 * Math.PI)]), o.inner, o.mid, o.innerW * 0.03);
  return { center: at, width: o.innerW / f.scale };
}
/** Whether a place is an area whose outline says what the map is about: a country, a region, a national park. */
const bounded = p => !!p.id && !!p.box && (WIDE.test(p.kind) || p.sort === 'boundary' || /^(national_park|protected_area|nature_reserve)$/.test(p.kind));
/** Its outline for the design, and the window that it fills: {border, center, width}, or null. */
async function bordered(p, design, signal) {
  const geo = await outlineOf(p, { signal }), all = geo && borderFrom(geo); if (!all) return null; const b = around(shoreOf(all).points), z = mapZoom(b, { min: 0, max: 12, across: 1.2 }), { points: pts, alone } = shoreOf(all, await soon(loadMap([b[0], -b[3], b[2], -b[1]], z, { signal }), 900, signal)), [x0, y0, x1, y1] = around(pts), border = ashore(all, pts);
  border.as = alone ? 'line' : 'land'; if (!alone) border.near = true;      // among neighbours a country is best seen on its own, or with all of their borders, an island in its sea
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, m = metresPerWorld(yToLat(-my)), o = outline(design), P = pts.map(q => [(q[0] - mx) * m, (q[1] - my) * m]), f = middling(P, o, Math.max(3.2, o.innerW * 0.04)), [x, y] = f.center, lat = yToLat(-my - y / m);
  return { border, center: [lonIn(xToLon(mx + x / m)), lat], width: o.innerW / f.scale * metresPerWorld(lat) / m };
}
/** The outline of a place for a map that shows it already: the design's border, or null. area: the window on the map; of a much smaller one the outline would hardly be seen. */
export async function borderFor(p, area, design, { signal, wait = 2600 } = {}) {
  const o = p && bounded(p) ? await soon(bordered(p, design, signal), wait, signal) : null; return o && area.width > o.width * 0.35 && distM(o.center, area.center) < (o.width + area.width) / 2 ? o.border : null;
}
/** A map with the outline of its country, which came late: {border, center, width}. The middle of a country is no place, so its frame does not say where that is. */
export const framed = (d, { border, center, width }) => ({ ...d, border, area: { center, width }, frame: { ...d.frame, facts: d.frame.facts.filter(f => f !== 'coords') } });
/** The same as fit(), but the shape stays near its own middle when that costs only a little of its size: a country that is wide at the top would hang far down in a hexagon otherwise. The middle of the points is [0, 0]. */
function middling(P, o, margin) {
  const best = fit(P, o.inner, o.mid, margin), poly = o.inner.map(p => [p[0] - o.mid[0], p[1] - o.mid[1]]), E = poly.map((p, i) => { const q = poly[(i + 1) % poly.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, a = (q[1] - p[1]) / l, b = -(q[0] - p[0]) / l; return [a, b, a * p[0] + b * p[1] - margin, Math.max(...P.map(t => a * t[0] + b * t[1]))]; });
  for (let t = 0; t < 1; t += 0.05) { const [x, y] = best.center.map(v => v * t), scale = Math.min(...E.map(([a, b, d, h]) => d / Math.max(1e-9, h - a * x - b * y))); if (scale > best.scale * 0.93) return { scale, center: [x, y] }; } return best;
}
const around = l => l.reduce((b, q) => [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[0]), Math.max(b[3], q[1])], [9, 9, -9, -9]);
/** How wide a place where people live is shown: its old middle, near enough to see the houses. homes: 0..1 of the ground within 1.2 km. */
function town(kind, homes, rank) { const w = 480 + 1700 * Math.sqrt(homes); return kind === 'city' ? rank <= 3 ? 3600 : rank <= 7 ? 3200 : 2800 : kind === 'town' ? clamp(w, 1400, 2400) : clamp(w, 650, 1500); }
/**
 * The piece of land that shows a place at its best: {center, width, kind, style, label, sure, border: the outline of a country, late: the same as a promise when it takes too long}. p: what the search found; design: its shape, size and detail count.
 * Asks for one small map tile, and does without when that takes too long.
 */
export async function landFor(p, design = blank(), { lang = '', maker = '', signal, wait = 2600 } = {}) {
  const at = [p.lon, p.lat], span = spanOf(p), grow = Math.sqrt(design.size / 200), put = (kind, center, width, style, more) => ({ kind, center: center.map(v => +v.toFixed(6)), width: Math.max(30, width >= 400 ? round(width) : width), style, label: null, sure: true, ...more });
  if (p.size || isBuilding(p)) { const b = p.box; return put('building', b ? [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2] : at, widthFor(p, design), 'city'); }
  const settled = LIVES.test(p.kind) && p.sort !== 'highway', near = design.detail === 'resin' ? design.size * 8 : Infinity, ask = f => soon(f, wait, signal);
  if (p.box && span > 400 && (ISLE.test(p.kind) || LAKE.test(p.kind))) {
    const lake = LAKE.test(p.kind), h = holding(p.box, design, lake ? 1.35 : 1.12), f = h.width < 5000 ? await ask(factsOver(h.center, h.width, { lang, maker, signal })) : null; return put(lake ? 'lake' : 'island', h.center, clamp(h.width, 1200, MOST_WIDTH), f && f.homes > (lake ? 0.04 : 0.2) ? 'city' : 'relief', { sure: h.width >= 5000 || !!f });
  }
  if (TOP.test(p.kind)) { const f = await ask(factsAt(at, { name: p.name, lang, maker, signal })), ele = p.ele || f?.label?.ele || f?.labels.find(l => l.kind === 'peak' && l.far < 400)?.ele || 1800; return put('mountain', at, clamp(3500 + ele * 2.2, 5000, 14000) * grow, 'relief', { label: f?.label, ele: f?.label?.ele || null, sure: !!f }); }
  const job = bounded(p) && (!settled || span > 40000) ? bordered(p, design, signal).catch(() => null) : null, line = job && ask(job), late = o => job && !o ? job : null;      // side by side with the other questions; late: the outline that did not come in time
  if (p.box && span > 300 && p.sort !== 'highway' && (GREEN.test(p.kind) || !settled)) { const o = await line, h = o || holding(p.box, design, 1.15, at), f = h.width < 14000 ? await ask(factsOver(h.center, h.width, { lang, maker, signal })) : null, city = (f?.homes || 0) > 0.12; return put(city ? h.width < 2750 ? 'town' : 'city' : 'region', h.center, clamp(h.width, 600, MOST_WIDTH), city ? 'city' : 'relief', { sure: h.width >= 14000 || !!f, border: city ? null : o?.border, late: city ? null : late(o) }); }
  if (p.sort === 'highway') return put('town', at, clamp(span * 1.2, 300, 3000), 'city');
  const f = await ask(factsAt(at, { name: p.name, settled, lang, maker, signal })), o = await line, l = f?.label, wild = /^(natural|waterway)$/.test(p.sort) || p.kind === 'locality', homes = f ? f.homes : wild ? 0 : 0.6;
  if (settled && !l?.same && span > 40000 && p.box) { const h = o || holding(p.box, design, 1.06, at); return put('region', h.center, clamp(h.width, 5000, MOST_WIDTH), 'relief', { sure: !!f, border: o?.border, late: late(o) }); }      // a country or a county is an area like a town, but nobody lives in its middle
  if ((!settled || wild) && homes < 0.3 || f && !f.houses && homes < 0.05) return put('mountain', at, (VALLEY.test(p.kind) || arid(at) ? 9000 : 5000) * grow, 'relief', { label: l, sure: !!f });      // a name on the map where nobody lives, or whose houses are not in the data: without them a map of houses is an empty plate
  const sub = l?.sub || p.kind, kind = sub === 'city' ? 'city' : sub === 'town' || (/^(suburb|quarter|neighbourhood|borough|district|city_district|administrative|municipality)$/.test(sub) || !settled) && homes > 0.4 ? 'town' : 'village';
  return put(kind, f?.heart || at, Math.min(near, town(kind, homes, l?.rank ?? 5) * grow), 'city', { label: l, sure: !!f });
}
/** What a promise gives, or null when it takes too long or fails: a first picture never waits for a slow server. */
const soon = async (p, ms, signal) => { let t; try { return await Promise.race([p, new Promise(ok => { t = setTimeout(ok, ms, null); })]); } catch (e) { if (signal?.aborted) throw e; return null; } finally { clearTimeout(t); } };

// ------------------------------------------------------------------ ready looks
/**
 * Complete designs to choose with one click. set: palette, shape, land (how mountains are drawn; a map of houses stays one), frame, font, size (of the letters on the frame), line, profile, height, routeWidth, show,
 * names (their size), count (how many), sign (what carries them), tour (how much bigger landmarks stand). What is not said is as on any new map.
 * What a person typed or picked (title, names, numbers, marked buildings, message), the size, the quality and the land stay as they are.
 */
export const LOOKS = [
  { id: 'natural', label: 'True to nature', hint: 'Meadows, woods, rock and water in their own colours', set: { palette: 'meadow' } },
  { id: 'desert', label: 'Red desert', hint: 'Red rock on pale sand, with turquoise water', set: { palette: 'desert' } },
  { id: 'town', label: 'Old town', hint: 'Brick roofs and white walls in a navy frame', set: { palette: 'oldtown' } },
  { id: 'tourist', label: 'Tourist map', hint: 'Castles, churches and towers stand bigger and have their names', set: { palette: 'hiking', font: 'round', tour: 1.7 } },
  { id: 'plaster', label: 'Plaster model', hint: 'All in one white, like the model of an architect', set: { palette: 'plaster', count: 0, frame: 'mat' } },
  { id: 'petrol', label: 'Blue hour', hint: 'White on blue grey in a black round frame, with one orange line', set: { palette: 'petrol', shape: 'circle' } },
  { id: 'lights', label: 'City lights', hint: 'Yellow houses on black, like a town at night from a plane', set: { palette: 'night' } },
  { id: 'gold', label: 'Black and gold', hint: 'Gold lines and letters on black', set: { palette: 'gold', font: 'slab', line: 'double' } },
  { id: 'layers', label: 'Wood-tone layers', hint: 'Stacked plates in four tones like wood, water like blue resin', set: { palette: 'wood', land: 'steps', font: 'slab', count: 0, show: { forest: false } } },
  { id: 'poster', label: 'Bright poster', hint: 'Tall, with strong colours and big letters', set: { palette: 'riso', shape: 'poster', font: 'bib' } },
  { id: 'nordic', label: 'Nordic', hint: 'White, grey and forest green in a sand frame, for a quiet room', set: { palette: 'nordic', shape: 'circle' } },
  { id: 'porcelain', label: 'Blue porcelain', hint: 'White and blue on a square, like a painted tile', set: { palette: 'glacier', shape: 'square', frame: 'mat', font: 'round', line: 'double' } },
  { id: 'folded', label: 'Folded paper', hint: 'Mountains with sharp folds in the colours of dusk', set: { palette: 'dusk', land: 'facets' } },
  { id: 'wedding', label: 'White and gold', hint: 'A round piece for a wedding, an anniversary or a new home', set: { palette: 'pearl', shape: 'circle', font: 'slab', line: 'double' } },
  { id: 'granite', label: 'Granite', hint: 'Dark rock, snow and a red line, letters as on a signpost', set: { palette: 'wall', font: 'sign' } },
  { id: 'hiking', label: 'Hiking map', hint: 'White and light green with many names, like a printed map', set: { palette: 'hiking', font: 'sign', count: 14 } },
];
/** What suits a kind of map, the best first. The first one is the look of every new map of that kind. */
const BEST = {
  building: 'town plaster petrol wedding porcelain gold', village: 'town tourist wedding plaster nordic porcelain petrol', town: 'town tourist plaster lights wedding petrol porcelain gold poster', city: 'town lights petrol porcelain poster gold plaster wedding tourist', cityrun: 'town gold poster lights petrol porcelain wedding tourist',
  trail: 'natural granite petrol layers hiking gold poster nordic folded', ultra: 'natural gold petrol granite poster hiking layers folded nordic', mountain: 'natural layers petrol granite nordic folded plaster hiking gold', island: 'natural layers porcelain petrol poster nordic folded wedding', lake: 'natural layers nordic petrol porcelain folded wedding hiking', region: 'natural layers folded petrol porcelain granite nordic poster',
  desert: 'desert layers gold petrol granite poster folded natural',
};
/** The looks for a kind of map, the best first. */
export const looksFor = kind => (BEST[kind] || BEST.mountain).split(' ').map(id => LOOKS.find(l => l.id === id));
/** Whether the colours of a palette show what this kind of map is about: a look that suits it wears them. */
const goesWith = (id, kind) => looksFor(kind).some(l => l.set.palette === id);
/** How the land is drawn in a look: a map of houses stays one. */
const styleIn = (d, l, kind) => d.style === 'city' || KINDS[kind]?.built && d.style !== 'relief' ? 'city' : l.set.land || 'relief';
/** Whether b is another map than a and not the same one with other words, another crop or another turn. */
export const another = (a, b) => a.route || b.route ? JSON.stringify(a.route?.lines) !== JSON.stringify(b.route?.lines) : !a.area || !b.area || distM(a.area.center, b.area.center) > Math.min(a.area.width, b.area.width) / 2 || Math.abs(Math.log(a.area.width / b.area.width)) > 1;
/** The look that a map wears, '' for none. Its heights, its names and what it shows may be changed without leaving it. */
export const lookOf = (d, kind = kindOf(d)) => Object.keys(d.colors).length ? '' : looksFor(kind).find(({ set: s }, i, l) => d.palette === s.palette && (s.shape !== 'poster' || d.shape === 'poster' || stepsOf(d).length > 1) && d.style === styleIn(d, l[i], kind) && d.frame.style === (s.frame || 'text') && d.frame.font === (s.font || 'clear') && d.tour.on === !!s.tour)?.id || '';

const FACTS = ['km', 'climb', 'time', 'date', 'coords'], CALM = 0.7;
/** One building speaks for itself: its frame has only the name, in small letters, until somebody chooses more. */
const quiet = f => same(f.facts, FACTS) ? { ...f, facts: blank().frame.facts, scale: f.scale ?? false } : f;
/** The shape that somebody gave a map by hand, '' for the one that came with its look. */
const ownShape = d => { const l = LOOKS.filter(q => q.set.palette === d.palette).map(q => q.set.shape || 'hexagon'); if (d.palette === 'grey') l.push('square');      // the look of this palette is no longer there, but older maps came with its shape
  return (l.length ? l : ['hexagon']).includes(d.shape) ? '' : d.shape; };
/** The same map in another look. Several tiles keep their shape, because they were put together by hand, and so does a shape that somebody chose, except in a poster; what the printer can do stays as well. */
export function wear(design, look, kind = kindOf(design)) {
  const b = blank(), s = look.set, d = structuredClone(design), few = kind === 'building' || kind === 'village' || kind === 'town';
  d.style = styleIn(design, look, kind); d.palette = s.palette; d.colors = {}; if (d.detail === 'resin') d.detail = 'fine'; if (stepsOf(d).length < 2) { d.tiles = b.tiles; setShape(d, s.shape !== 'poster' && ownShape(design) || s.shape || 'hexagon'); } d.height = s.height || 1; d.routeWidth = s.routeWidth || 1; d.show = { ...b.show, ...s.show };
  d.frame = { ...(kind === 'building' ? quiet(d.frame) : d.frame), style: s.frame || 'text', font: s.font || 'clear', size: s.size || (kind === 'building' ? CALM : 1), line: s.line ?? true, profile: s.profile ?? true }; d.names = { ...d.names, count: s.count ?? (few ? 0 : null), size: s.names || 1, sign: s.sign || null, plates: false, heights: true }; d.tour = { ...d.tour, on: !!s.tour, big: s.tour || b.tour.big, names: true, color: true };
  return clean(d);
}

/**
 * One look after the other. A poster cannot be as high as a hexagon is wide, so a large map may get smaller with its look; the next look gives the size back.
 * kept is what the last call gave back, or null. Returns {design, kept}.
 */
export function rewear(d, look, kind, kept = null) {
  const long = s => Math.max(1, SHAPES[s].ratio), mm = kept && kept.to === d.size && kept.shape === d.shape ? kept.mm : d.size * long(d.shape), design = wear({ ...d, size: mm / long(d.shape) }, look, kind);
  return { design, kept: { to: design.size, shape: design.shape, mm } };
}

// ------------------------------------------------------------------ the first design
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/**
 * What somebody changed by hand on the map before, as far as it says something about the next one too: like = that map now, was = the same map when it was made or opened.
 * An example that was only looked at gives nothing, and neither does anything that belongs to one piece of land, such as its height.
 */
const TINY = /^(town|city|cityrun)$/;      // in one colour nobody would see its small houses at first
function byHand(like, was) {
  const take = (o, w, keys) => Object.fromEntries(keys.filter(k => !same(o[k], w[k])).map(k => [k, structuredClone(o[k])])); if (!like || !was) return { top: {}, frame: {}, names: {} };
  return { as: like.border && was.border && like.border.as !== was.border.as && like.border.as, near: like.border?.near !== was.border?.near ? like.border?.near : undefined, top: take(like, was, [...like.tiles.length > 1 ? [] : ['size'], 'shape', 'detail', 'maxColors', 'only', 'resin', 'back', 'units', 'comma', 'palette']), colors: like.colors, frame: take(like.frame, was.frame, ['style', 'font', 'size', 'caps', 'line', 'scale']), names: take(like.names, was.names, ['size', 'plates', 'sign', 'lang']) };
}
/** How much of a map a route fills: there is some air around the line, and the map never shows only a sports ground. w: metres across when the route fills all of it. */
export const airy = w => clamp(Math.min(0.9, w / 900), 0.2, 1);
/** Whether a route belongs to a map that shows a place and has no route yet: it runs on the same land, and the map does not have to show much more for it. */
export function onLand(d, route) {
  if (d.route || !d.area || !route) return false; const now = d.area.width * timesWider(d), to = layout({ ...d, route, area: null, zoom: 1, tiles: blank().tiles }); return distM(d.area.center, to.center) < now && to.width < now * 5;
}
/**
 * The first design of a new map, ready to be built.
 * what: one of place (what the search found, or {name, lon, lat, size, h} for a building), route (as fromRuns makes it) or lines (a drawn or marked route);
 *   also title, runs (the list for the frame), name (of a trail), width (metres across, around a place), area and turn (the window that somebody chose by hand).
 * like and was: the map before as it is now, and as it was when it was made or opened; what somebody changed on it by hand, such as the shape or the size, stays for the new map, colours only when they suit it. set: parts of the design that are decided already.
 * lang: the language of the names, '' as on local maps; maker: see nameOf() in find.js; wait: how many ms the map data may take.
 * Returns {design, plain, kind, sure, second, late}: plain is the design without what came from the map before, so that `was` of the map after it can tell what somebody chose; sure is false when the data did not come in time, so the kind is only a guess; second: a second line that a building could have; late: a promise of the outline of a country when that takes longer, for framed().
 */
export async function firstDesign({ place = null, route = null, lines = null, title = '', runs = [], name = '', width = 0, area = null, turn = 0 }, { like = null, was = null, set = {}, lang = '', maker = '', signal, wait = 2600 } = {}) {
  const b = blank(), old = byHand(like, was), { palette, ...top } = old.top, all = { lang, maker, signal }; route = route ? { ...route } : lines?.length ? packRoute(lines, { km: Math.round(lines.reduce((s, l) => s + lineLength(l), 0) / 10) / 100, climb: null, seconds: null, date: null, ele: null }) : null;
  let d = { ...b, detail: 'fine', ...top, names: { ...b.names, lang, maker }, frame: { ...b.frame, facts: FACTS, runs }, route, title, area, turn: turn || 0, ...set }, kind, style, sure = true, second = '', late = null;
  if (route) {
    const line = unpackRoute(route), low = { ...d, style: 'relief' }; let w = layout(low).width; const [f, h] = await Promise.all([soon(factsAlong(line, all), wait, signal), route.climb == null || !route.ele ? soon(steepness(line, signal), wait, signal) : null]);
    const steep = route.km && route.climb != null ? route.climb / route.km : h?.steep ?? null, rise = route.ele ? Math.max(...route.ele) - Math.min(...route.ele) : h?.rise ?? Infinity, streets = f?.streets ?? (steep !== null && steep < 14 ? 0.4 : 0); sure = !!f;
    if (!area) { d.zoom = airy(w); w /= d.zoom; }
    const flat = steep !== null && steep < 9 && rise < w * 0.012;
    kind = w < 24000 && (streets > 0.5 || streets > 0.28 && w < 12000 && (steep ?? 0) < 25) ? 'cityrun' : long(route) ? 'ultra' : 'trail'; style = kind === 'cityrun' || kind === 'trail' && flat && w < 9000 ? 'city' : 'relief';
    if (style === 'relief' && arid(area?.center || layout(low).center)) kind = 'desert';
    if (!title && kind === 'cityrun' && f) { const reach = { city: 12000, town: 5000, village: 2500 }, l = f.labels.filter(l => l.kind === 'place' && l.far < (reach[l.sub] || 0)).sort((p, q) => p.far / reach[p.sub] - q.far / reach[q.sub])[0]; if (l) d.title = l.name; } if (!d.title && name && name.length <= 28) d.title = name;
  } else if (!place && !area) throw new Error('A map needs a place or a route.');
  else {
    const l = area ? null : await landFor(place, d, { ...all, wait }), own = area || width && Math.abs(width / l.width - 1) > 0.2 && { center: l.center, width }, on = place && (!own || distM(own.center, [place.lon, place.lat]) < own.width / 2);
    if (own) {
      const w = own.width, f = await soon(factsOver(own.center, w, all), wait, signal), homes = f ? f.homes : place && LIVES.test(place.kind) ? 0.5 : 0; sure = !!f;
      kind = on && (place.size || isBuilding(place)) && w < 2500 ? 'building' : w < 16000 && homes > (w < 3000 ? 0.08 : w < 7000 ? 0.16 : 0.28) ? w < 1450 ? 'village' : w < 2750 ? 'town' : 'city' : on && ISLE.test(place.kind) ? 'island' : on && LAKE.test(place.kind) ? 'lake' : w > 30000 ? 'region' : 'mountain'; style = KINDS[kind].built ? 'city' : 'relief';
    } else { kind = l.kind; style = l.style; sure = l.sure; } d.area = own || { center: l.center, width: l.width }; const border = style !== 'relief' ? null : l ? (!own || own.width > l.width * 0.35) && l.border : on && await borderFor(place, own, d, { signal, wait }); if (border) d = framed(d, { border, ...d.area }); if (style === 'relief' && l?.late && !own) late = l.late.then(o => o && { ...o, center: o.center.map(v => +v.toFixed(6)), width: round(o.width) }); if (style === 'relief' && arid(d.area.center) && !(place?.lat > 0 && l?.ele > 1.5 * snowFrom(place.lat))) kind = 'desert'; if (on) { const label = l?.label; d.title = title || place.title || (label && (label.same || !place.name && label.far < 3000) && !/^(island|lake)$/.test(kind) && / [/|–-] /.test(place.name || ' - ') ? label.name : nameOf({ name: place.name }, '', all.maker)); second = under(place, { kind, ele: l?.ele }); if (kind !== 'building') d.subtitle = second; }
  }
  const bare = d; d = { ...wear({ ...d, style }, looksFor(kind)[0], kind), ...top }; if (palette && goesWith(palette, kind) && !(TINY.test(kind) && oneColour(colorOf(palette).colors))) Object.assign(d, { palette, colors: old.colors }); Object.assign(d.frame, old.frame); Object.assign(d.names, old.names); if (d.border && old.as) d.border.as = old.as; if (typeof d.border?.near === 'boolean') d.border.near = old.near ?? d.border.near; for (const k in set) d[k] = structuredClone(bare[k]);
  const plain = wear({ ...bare, ...Object.fromEntries(Object.keys(old.top).filter(k => !(k in set)).map(k => [k, k === 'detail' ? 'fine' : structuredClone(b[k])])), style }, looksFor(kind)[0], kind); for (const k in set) plain[k] = structuredClone(bare[k]);
  return { design: clean(d), plain, kind, sure, second, late };
}
/** The second line of a place: how high a mountain is, the town of a building, the state in very big countries, the country elsewhere. */
export function under(p, { kind, ele }) {
  if (/^(mountain|desert)$/.test(kind) && ele) return `${Math.round(ele)} m`; const l = (p.detail || '').split(',').map(s => s.trim()).filter(s => s && s !== p.name && s !== 'coordinates');
  return kind === 'building' && p.town || (/^(US|CA|AU|BR|IN)$/i.test(p.country || '') && l.at(-2)) || l.at(-1) || '';
}
