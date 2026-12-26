// Houses in detail for resin prints: building parts, floors, roof shapes, towers, chimneys, trees. The map tiles only have outlines
// with one height, so this asks OpenStreetMap itself (Overpass API) for one box of the world and turns the answer into plain
// records in mm. houses.js makes the solids from them. When no server answers, and for wide maps, the houses come from Overture Maps, see overture.js.
import { Placement, distM, ringArea } from './geo.js';
import { joined, pen } from './features.js';
import { fill } from './raster.js';
import { crowned, helm, square, steep } from './crown.js';

// ---------------------------------------------------------------- asking

/**
 * Overpass servers that a website may ask, also one that sells prints. People of the OpenStreetMap community run them, and they get to know which area a visitor prints.
 * The first has the whole world and no fixed limit. The second takes four questions at a time from one address and keeps the parts of the world in databases of their own (PARTS).
 */
export const OVERPASS = ['https://overpass.private.coffee/api/interpreter', 'https://ovp.dresel.systems/api/interpreter'];
/** Those parts, roughly: [name in the address, west, south, east, north], the likely one first. The wrong part answers with nothing at all and no error, so near a border two are asked. */
const PARTS = [['-oc', 112, -56, 180, -9.6], ['-oc', 141, -12, 180, 21], ['-sa', -93, -56, -77.2, 2], ['-sa', -77.2, -56, -30, 12.7], ['-ca', -92.3, 7, -59, 27.5], ['-na', -180, 14, -50, 84], ['-na', -74, 59, -30, 84], ['-na', -30, 67.5, -11, 84], ['-oc', -180, -56, -100, 29],
  ['-af', -26, -47, 34.2, 32], ['-af', -17.6, 30, -1.6, 35.95], ['-af', -2.2, 30, 11.7, 37.4], ['-af', 34, -47, 37.6, 22.5], ['-af', 37.5, -47, 41, 18.5], ['-af', 41, -47, 52, 12.6], ['-af', 45, -47, 64, 0], ['-as', 34.2, 11, 64, 35.9], ['', -32, 32, 47, 82], ['-as', 26, -12, 180, 82], ['', 47, 41, 66, 82]];
const partsOf = ([lon, lat]) => { const l = [...new Set(PARTS.filter(([, w, s, e, n]) => lon >= w && lon <= e && lat >= s && lat <= n).map(p => p[0]))].slice(0, 2); return l.length ? l : ['']; };
/** Bigger boxes are refused, km²: a house is too small there for a roof or a window. */
const MOST = 30, WOODY = 12;      // and a tree gets too small even earlier
const sleep = ms => new Promise(r => { const t = setTimeout(r, ms); t.unref?.(); });

const tag = (k, v) => v ? `["${k}"~"^(${v})$"]` : `["${k}"]`, HOUSE = [tag('building'), tag('building:part'), tag('man_made', 'chimney|tower|communications_tower|water_tower|silo|storage_tank|gasometer|lighthouse|obelisk'), tag('historic', 'city_gate|tower')];
/** Grounds with several buildings that belong together. */
const YARD = tag('historic', 'castle|fort|fortress|citadel|monastery|ruins'), SPAN = tag('man_made', 'bridge') + '["name"]';
/** What lies on the ground, only for boxes so small that a kerb or a bench can be seen: streets, squares, lawns, water, walls. And the things that are only points. */
const CLOSE = 900, GROUND = [tag('highway'), tag('area:highway'), tag('place', 'square'), tag('railway', 'rail|tram|light_rail|subway|narrow_gauge|funicular|monorail|platform'), tag('public_transport', 'platform'), tag('landuse', 'grass|forest|meadow|village_green|flowerbed|orchard|vineyard|allotments|cemetery|recreation_ground|plant_nursery|basin|reservoir'), tag('leisure', 'park|garden|pitch|playground|golf_course|dog_park|common|track|swimming_pool'), tag('natural', 'water|wood|scrub|grassland|heath|shrubbery|wetland|tree_group'), tag('waterway'), tag('barrier'), tag('man_made', 'bridge|pier|embankment|cross|quay'), tag('amenity', 'fountain|parking|grave_yard'), tag('historic'), tag('tourism', 'artwork')];
const THINGS = [tag('historic'), tag('tourism', 'artwork'), tag('amenity', 'fountain|bench|clock|drinking_water|waste_basket|post_box|telephone|table|well'), tag('man_made', 'cross|water_well|water_tap|flagpole|column|street_cabinet|advertising|obelisk'), tag('leisure', 'picnic_table'), tag('highway', 'street_lamp'), tag('barrier', 'bollard'), tag('advertising', 'column'), tag('natural', 'rock|stone')];
/** The longer side of a box in metres, and the same box at least so wide: an area that surrounds a tiny box is only found when its edge is in the question. */
const wideOf = ([s, w, n, e]) => Math.max(n - s, (e - w) * Math.cos((s + n) * Math.PI / 360)) * 111195, atLeast = ([s, w, n, e], m) => { const y = Math.max(0, m / 111195 - (n - s)) / 2, k = Math.cos((s + n) * Math.PI / 360), x = Math.max(0, m / 111195 / k - (e - w)) / 2; return [s - y, w - x, n + y, e + x]; };
const km2Of = ([s, w, n, e]) => n > s && e > w ? (n - s) * (e - w) * 12364 * Math.cos((s + n) * Math.PI / 360) : NaN, landOf = b => [b.south, b.west, b.north, b.east].map(Number);
/** A box as the servers write it. One across 180° ends further west than it begins. */
const boxText = ([s, w, n, e], digits) => `(${[s, w > 180 ? w - 360 : w < -180 ? w + 360 : w, n, e > 180 ? e - 360 : e < -180 ? e + 360 : e].map(v => v.toFixed(digits)).join()})`;
/** Whether loadDetail and loadSights answer for so much land at all. */
export const housesFit = b => km2Of(landOf(b)) <= MOST, sightsFit = b => { const box = landOf(b), w = wideOf(box); return w > 0 && w < 120000 && box[2] > box[0]; };
/** One question for everything. Lines come without the numbers of their points, which makes the answer a quarter smaller. */
const question = (box, trees, close = false) => {
  const at = b => boxText(b, 5) + ';', here = at(box), round = at(atLeast(box, 500)), all = (k, list, end = ';') => list.map(f => k + f + end).join(''), area = '["type"="multipolygon"]';
  // up close nearly every line in the box is wanted, so the server looks for them once and then only sorts them
  const [w, r] = close ? ['way.w', 'rel.r'] : ['way', 'rel' + area], few = '(if:count_members()<99);';
  return `[out:json][timeout:40][maxsize:268435456];${close ? `way${round.slice(0, -1)}->.w;rel${area}${round.slice(0, -1)}->.r;` : ''}(${all(w, [...HOUSE, YARD, SPAN], here)}node${HOUSE[2]}${here}${close ? all(w, GROUND) + all('node', [...THINGS, tag('addr:housenumber')], here) : ''});out tags geom qt;(${all(r, [...HOUSE, YARD], here)}${close ? all(r, GROUND, few) : ''});out geom qt;${trees ? `(node["natural"="tree"]${here}${w}["natural"="tree_row"]${here});out tags geom qt;` : ''}`;
};

const rests = new Map(), kept = [], said = new Map(), open = new Map(); let lately = OVERPASS[0];      // the server that answered last
/** How long a server wants to be left alone, in ms. */
const wait = u => Math.max(0, (rests.get(u)?.until || 0) - Date.now());
/** Somebody has pressed "Try again": all servers are asked again, also those that were to be left alone, and an answer that was only a stopgap is forgotten. */
export const wake = () => { rests.clear(); for (const k of kept) if (k.until < Infinity) k.until = 0; };
/** One server, one try: the answer, or null. A busy one says when it wants to be asked again. One that cannot be reached is left alone for ten minutes, unless that was clear at once: then it is perhaps only the visitor who is offline for a moment. */
async function ask(server, query, at, limit, stop) {
  const late = new AbortController(), clock = setTimeout(() => late.abort(), limit), t0 = Date.now(), rest = (s, busy = false) => { rests.set(server, { until: Date.now() + s * 1000, busy }); return null; };
  // a form is a "simple request", so the browser need not ask for permission first. Its own name it adds itself; in a worker such a header would undo that.
  const headers = globalThis.process?.versions?.node ? { 'User-Agent': 'map-maker/1.0' } : undefined, urls = server === OVERPASS[1] ? partsOf(at).map(p => server.replace('/api/', `/api${p}/`)) : [server];
  try {
    for (const url of urls) {
      const res = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: query }), headers, signal: AbortSignal.any([stop, late.signal]) });
      if (!res.ok) { res.body?.cancel().catch(() => {}); const busy = [429, 502, 503, 504].includes(res.status); return rest(busy ? +res.headers.get('Retry-After') || (res.status === 429 ? 6 : 4) : 120, busy); }
      const j = await res.json(); if (!Array.isArray(j?.elements) || /error/i.test(j.remark || '')) return rest(60);      // "runtime error: Query timed out" comes with half of the houses
      if (j.elements.length || url === urls.at(-1)) { rests.delete(server); lately = server; return j; }
    }
  } catch { return stop.aborted ? null : rest(Date.now() - t0 < 2000 ? 30 : 600); } finally { clearTimeout(clock); }
}
/**
 * Asks one server after the other, the one that answered last first. One that stays silent is not waited for: the next one is asked as well, and the first answer counts.
 * When nobody is left but some were only busy, those are asked again, up to three times within half a minute.
 */
async function askAll(query, km2, at, signal) {
  const own = new AbortController(), stop = AbortSignal.any([signal, own.signal]), halt = new Promise(r => { stop.addEventListener('abort', r, { once: true }); }), patience = 4000 + km2 * 1200, limit = Math.min(45000, 20000 + km2 * 5000);
  const order = [lately, ...OVERPASS.filter(u => u !== lately)], running = new Map(), tries = new Map(); let raw = null, last = 0, end = 0;
  try {
    while (!raw && !stop.aborted) {
      const now = Date.now(), idle = order.filter(u => !running.has(u)), fresh = idle.find(u => !tries.has(u) && !wait(u)), next = fresh || idle.filter(u => rests.get(u)?.busy && (tries.get(u) || 0) < 4).sort((a, b) => wait(a) - wait(b))[0];
      const when = next && Math.max(now + wait(next), running.size ? last + patience : 0), some = [halt, ...[...running.values()].map(q => q.answer)];
      if (!next || !fresh && when > (end ||= now + 25000)) { if (!running.size) return null; await Promise.race(some); continue; }
      if (when > now) { await Promise.race([...some, sleep(when - now)]); continue; }
      last = now; tries.set(next, (tries.get(next) || 0) + 1); running.set(next, { since: now, answer: ask(next, query, at, limit, stop).then(j => { running.delete(next); raw ||= j; }) });
    }
    return raw;
  } finally {
    if (raw) for (const [u, q] of running) if (Date.now() - q.since > patience) rests.set(u, { until: Date.now() + 120000, busy: false });      // whoever was overtaken after such a long silence need not be asked again soon
    own.abort();
  }
}

/** One question, asked once however many wait for its answer. */
async function shared(query, km2, at, signal, onProgress = () => {}) {
  signal?.throwIfAborted(); let job = open.get(query);
  if (!job || job.stop.signal.aborted) { const stop = new AbortController(); job = { stop, users: 0, t0: Date.now(), answer: askAll(query, km2, at, stop.signal) }; open.set(query, job); const j = job; job.answer.finally(() => { if (open.get(query) === j) open.delete(query); }); }
  // nobody knows how long it takes, so the bar only comes closer and closer to the end
  const quiet = new AbortController(), tick = setInterval(() => onProgress(0.95 * (1 - Math.exp((job.t0 - Date.now()) / (2500 + km2 * 500)))), 300); job.users++;
  try { return await Promise.race([job.answer, ...(signal ? [new Promise((_, no) => { signal.addEventListener('abort', () => no(signal.reason), { signal: quiet.signal }); })] : [])]); } finally {
    clearInterval(tick); quiet.abort();
    // every change of a design stops the build and starts one that asks for the same box. The question goes on for a moment, or the servers would soon have enough of us.
    if (!--job.users) { const t = setTimeout(() => { if (!job.users) job.stop.abort(); }, 2500); t.unref?.(); }
  }
}
/** The same for the small questions about landmarks, whose last answers are remembered. known: nobody is asked. */
async function asked(query, at, signal, km2 = 1, known = false) {
  signal?.throwIfAborted(); let raw = said.get(query); if (raw) { said.delete(query); said.set(query, raw); return raw; } if (known) return null;
  raw = await shared(query, km2, at, signal); if (raw) { said.set(query, raw); let n = 0; for (const v of said.values()) n += v.elements.length; for (const [k, v] of said) if (said.size > 1 && (said.size > 40 || n > 12000)) { said.delete(k); n -= v.elements.length; } else break; } return raw;
}

/** The same houses from Overture Maps, as a raw answer; null when that does not work either. */
const spare = async (boxes, signal, onProgress) => (await import('./overture.js')).loadOverture(boxes, { join: regions, signal, onProgress });
/** The question goes to Overture first when the longer side of a box has so many metres: there nobody sees that its corners are less exact, and the free servers are spared. */
const WIDE_BOX = 3000;

/**
 * Asks once for a world box {south, west, north, east}. Returns the raw answer, or null when nobody helps or the box is too big. The last answers are kept, also for boxes inside them.
 * from: 'overpass' has everything, boxes above 12 km² come without trees, those below about 900 m with the ground (see readGround). from: 'overture' has only houses.
 * stopgap: true when it is from Overture only because no server of OpenStreetMap answered. After two minutes, or after wake(), these are asked again.
 * known: nobody is asked, the last answer that has more than half of the box will do.
 */
export async function loadDetail(bounds, { signal, onProgress = () => {}, trees = true, known = false } = {}) {
  signal?.throwIfAborted(); const box = landOf(bounds), [s, w, n, e] = box, km2 = km2Of(box); if (!(km2 <= MOST)) return null; trees &&= km2 <= WOODY; const close = wideOf(box) <= CLOSE, wide = !trees && wideOf(box) > WIDE_BOX, now = Date.now();
  const old = kept.find(k => k.until > now && k.trees === trees && k.close >= close && k.km2 < km2 * 4 + 1 && k.box[0] <= s + 1e-6 && k.box[1] <= w + 1e-6 && k.box[2] >= n - 1e-6 && k.box[3] >= e - 1e-6); if (old) { onProgress(1); return old.raw; }
  if (known) return kept.findLast(({ box: k }) => Math.max(0, Math.min(k[2], n) - Math.max(k[0], s)) * Math.max(0, Math.min(k[3], e) - Math.max(k[1], w)) > (n - s) * (e - w) / 2)?.raw || null;
  let raw = wide ? await spare([box], signal, onProgress) : null, second = null;
  if (!raw) {
    // when the servers have been silent for a while the second source is fetched as well, so that it is there when they give up
    const clock = setTimeout(() => { second = spare([box], signal); second.catch(() => {}); }, 9000 + km2 * 1500); clock.unref?.();
    try { raw = await shared(question(box, trees, close), km2, [(w + e) / 2, (s + n) / 2], signal, onProgress); } finally { clearTimeout(clock); }
    if (raw) { raw.from = 'overpass'; if (close) raw.ground = true; } else if (!wide && (raw = await (second || spare([box], signal, onProgress)))) raw.stopgap = true;
  }
  // houses without trees and ground are only kept for two minutes: perhaps the servers are back by then
  if (raw && !kept.some(k => k.raw === raw)) { kept.push({ box, trees, close, km2, raw, until: raw.stopgap ? Date.now() + 120000 : Infinity }); while (kept.length > 5 || kept.length > 1 && kept.reduce((v, k) => v + k.km2, 0) > MOST) kept.shift(); }
  onProgress(1); return raw;
}

// ---------------------------------------------------------------- reading tags

const NUMBER = /(\d+(?:\.\d+)?)\s*(?:(cm\b)|('|\u2032|\u2019|ft\b|feet\b|foot\b)\s*(?:(\d+(?:\.\d+)?)\s*(?:"|\u2033|\u201d|''|in\b|inch))?)?/gi;
/** A length in metres out of "12", "12,5 m", "~12", "40'", "40 ft 6 in"; of "12-15" and "12;15" the bigger one. 0 when it makes no sense. */
function metres(v) {
  if (v === undefined || /^\s*-/.test(v)) return 0; let best = 0;
  for (const m of String(v).replace(/(\d),(\d)/g, '$1.$2').matchAll(NUMBER)) best = Math.max(best, m[2] ? m[1] / 100 : m[3] ? m[1] * 0.3048 + (m[4] || 0) * 0.0254 : +m[1]); return best;
}
/** The first of several tags that gives a sensible number. */
const first = (t, keys, most) => { for (const k of keys) { const v = metres(t[k]); if (v > 0 && v <= most) return v; } return 0; };
const WINDS = 'N NNE NE ENE E ESE SE SSE S SSW SW WSW W WNW NW NNW'.split(' ');
/** A direction as degrees clockwise from north out of "135", "SE", "south-east"; null when it is none. */
function bearing(v) {
  if (v === undefined) return null; const d = /^\s*(-?\d+(?:[.,]\d+)?)/.exec(v); if (d) return (+d[1].replace(',', '.') % 360 + 360) % 360;
  const i = WINDS.indexOf(String(v).toUpperCase().replace(/(N)ORTH|(S)OUTH|(E)AST|(W)EST/g, '$1$2$3$4').replace(/[\s_-]/g, '')); return i < 0 ? null : i * 22.5;
}
/** A compass direction at a place as an angle on the piece, which may be turned: degrees counter-clockwise from +x. */
const headingOn = (toMm, { lon, lat }, deg) => { const a = deg * Math.PI / 180, p = toMm(lon, lat), q = toMm(lon + Math.sin(a) * 1e-4 / Math.cos(lat * Math.PI / 180), lat + Math.cos(a) * 1e-4); return (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180 / Math.PI + 360) % 360; };
/** Whether the map says in words that something is round; silos, tanks and chimneys always are. */
const circular = t => /round|circ|cylind|oval|ellip/i.test(`${t['building:shape'] ?? ''} ${t.shape ?? ''} ${t['tower:shape'] ?? ''}`) || /^(silo|storage_tank|gasometer|chimney)$/.test(t.man_made ?? t.building);
/** Every roof shape that people write, as the nearest one that houses.js can build. */
const ROOFS = [[/half.?hip|clipped|jerkin/, 'half-hipped'], [/hip|gablet/, 'hipped'], [/gambrel/, 'gambrel'], [/mansard/, 'mansard'], [/onion|bulb/, 'onion'], [/dome|cupola|spher/, 'dome'], [/^con(e|ical)/, 'cone'], [/pyramid|spire|tent|helm|rhomb/, 'pyramidal'], [/skillion|lean|shed|mono|saw|pent/, 'skillion'], [/round|barrel|arch|vault|wave|zakomar/, 'round'], [/gabl|saltbox|pitch/, 'gabled'], [/flat|terrace|butterfly/, 'flat']];
const roofOf = t => { const v = String(t['roof:shape'] ?? t['building:roof:shape'] ?? t['roof:type'] ?? t['building:roof:type'] ?? '').split(';')[0].trim().toLowerCase(); return v ? ROOFS.find(r => r[0].test(v))?.[1] || '' : ''; };

const KINDS = new Map(Object.entries({
  house: 'house detached semidetached_house semi_detached semi terrace terraced terraced_house townhouse row_house bungalow cabin villa farm farmhouse cottage chalet static_caravan houseboat family_house allotment_house summer_house',
  flats: 'apartments apartment flats dormitory hotel hostel guest_house pension tenement mixed_use nursing_home retirement_home block',
  office: 'office commercial civic public government school university college kindergarten hospital clinic doctors townhall courthouse bank library museum police fire_station train_station station administrative embassy theatre cinema arts_centre community_centre social_facility palace manor post_office research_institute research music_school conference_centre presbytery parish_hall monastery convent cloister',
  hall: 'industrial retail warehouse supermarket factory manufacture hangar sports_hall sports_centre sport stadium grandstand riding_hall barn farm_auxiliary cowshed stable sty transportation parking depot market market_hall marketplace mall store shop works brewery fitness_centre ice_rink swimming_pool car_repair car_wash data_center substation storage_tank silo gasometer digester bunker_silo',
  church: 'church cathedral chapel mosque synagogue temple basilica shrine religious place_of_worship',
  tower: 'tower bell_tower communications_tower water_tower lighthouse steeple minaret spire turret campanile obelisk watchtower', chimney: 'chimney', garage: 'garage garages', glass: 'greenhouse glasshouse conservatory orangery winter_garden', castle: 'castle fort fortress citadel gatehouse city_gate city_wall bastion',
  shed: 'shed hut outbuilding toilets kiosk container boathouse bunker service transformer_tower carport_shed bicycle_parking guardhouse tent slurry_tank ruins', canopy: 'roof canopy carport shelter porch veranda',
}).flatMap(([k, s]) => s.split(' ').map(w => [w, k])));
const NEVER = new Set(['no', 'none', 'proposed', 'planned', 'demolished', 'razed', 'removed', 'destroyed']), addressed = t => !!(t['addr:housenumber'] || t['addr:conscriptionnumber'] || t['addr:streetnumber'] || t['addr:street']);

const HOMES = /^(house|detached|residential|apartments|terrace|semidetached_house|garages?|hotel|retail|commercial|office|industrial|school|kindergarten|university|hospital|farm|barn|greenhouse)$/;
/** Whether people use a building, so that it must have a roof. */
const used = t => HOMES.test(t.building) || addressed(t) || !!(t.shop || t.office || t.craft) || /^(museum|gallery|hotel|hostel|guest_house|apartment|chalet|alpine_hut|information)$/.test(t.tourism) || !!t.amenity && !/^(fountain|bench|shelter|clock)$/.test(t.amenity) || /^(museum|church|cathedral)$/.test(t.building);
/** Whether something lies in ruins: a tag says so, or it is an old site and no building that people use. */
const ruined = t => !!t.ruins && t.ruins !== 'no' || !!(t['ruins:building'] || t['ruins:historic']) || /ruin/.test(`${t.building} ${t.castle_type} ${t['castle_type:de']} ${t.condition} ${t.conservation} ${t['building:condition']}`) || /^(ruins|archaeological_site)$/.test(t.historic) && !(solid(t) && used(t));
/** Whether an outline is only the wall of a town or a castle: many of them are drawn as buildings. */
const onlyWall = ({ t, m2, l }) => !used(t) && !roofOf(t) && !/tower|gate/.test(`${t.building} ${t.historic} ${t.man_made}`) && (/^(city|castle)_wall$/.test(t.barrier) || t.wall === 'castle_wall' || /^(city_)?wall$/.test(t.building) || t.historic === 'citywalls' && m2 < l * l * 0.25);

/** What a house is: from its tags, else from its size and whether it has an address. tight: it stands in a dense old town. */
function kindOf(t, m2, floors, tight, sheds) {
  const made = t.man_made, v = t.building || t['building:part'] || '';
  if (made === 'chimney') return 'chimney'; if (made === 'tower' && t['tower:type'] === 'cooling') return 'chimney'; if (made && KINDS.get(made) === 'tower') return 'tower';
  const k = KINDS.get(v); if (/glass/.test(t['building:material'] || t['building:facade:material']) && !/house|shed|garage|canopy|church/.test(k)) return 'glass'; if (k && !(k === 'shed' && m2 > 150)) return k === 'castle' && /palace|manor|stately/.test(t.castle_type) ? 'office' : m2 < (k === 'hall' ? 24 : 10) && floors < 3 && /house|flats|office|hall/.test(k) ? 'shed' : k;
  if (v === 'residential') return floors > 3 || m2 > 240 || tight && m2 > 130 ? 'flats' : 'house';
  if (made && KINDS.has(made)) return KINDS.get(made); if (t.historic === 'city_gate' || t.historic === 'tower') return 'tower'; if (/castle|^fort|citadel/.test(t.historic) && !/palace|manor|stately/.test(t.castle_type)) return 'castle';
  for (const key of ['amenity', 'tourism', 'leisure', 'healthcare', 'building:use']) if (KINDS.has(t[key])) return KINDS.get(t[key]); if (t.office) return 'office'; if (t.industrial || t.craft && m2 > 300) return 'hall'; if (t.shop) return m2 > 700 && floors < 3 ? 'hall' : m2 < 25 ? 'shed' : 'flats';
  if (m2 < 14 || m2 < 48 && sheds && !addressed(t) && floors < 2) return 'shed'; if (floors >= 4) return m2 < 1500 ? 'flats' : 'office'; if (m2 > 1200 && !tight) return floors === 1 ? 'hall' : 'other';
  return tight && m2 > 130 || m2 > 280 && floors > 2 ? 'flats' : m2 > 280 ? 'other' : 'house';
}

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
/** The usual height of such a house in metres, roof included. */
const usual = (kind, m2, tight) => { const w = Math.sqrt(m2); return { house: Math.min(9, 4.6 + m2 / 62), flats: tight ? 13 : 15, office: clamp(5 + m2 / 60, 5, 12), hall: 4 + Math.min(7, w / 9), church: Math.min(32, 4.5 + w * 0.52), tower: clamp(w * 3.2, 10, 45), chimney: clamp(w * 11, 8, 70), garage: 2.8, shed: 2.7, canopy: 4.2, glass: 4, castle: 13, other: m2 < 250 ? 7 : tight ? 11 : 8.5 }[kind]; };
/** Tanks and silos, by their width. */
const TANKS = { silo: w => clamp(w * 2.5, 6, 24), storage_tank: w => clamp(w * 0.6, 3, 16), gasometer: w => clamp(w * 0.8, 8, 45) };
/** How high a roof of this shape usually is over a house `w` metres wide; steep on a tower. */
const usualRoof = (shape, w, steep) => ({ gabled: Math.min(6, w * 0.4), hipped: Math.min(5.5, w * 0.36), 'half-hipped': Math.min(5.5, w * 0.38), pyramidal: steep ? w * 0.9 : Math.min(7, w * 0.42), skillion: Math.min(3, w * 0.18), mansard: clamp(w * 0.34, 2.5, 5.5), gambrel: clamp(w * 0.36, 2.5, 5.5), round: Math.min(6, w * 0.28), dome: w * 0.5, onion: w * 1.1, cone: w * 0.8 })[shape] || 0;

// ---------------------------------------------------------------- clean outlines

// in mm: points nearer than NEAR are one, LINE is how far a point may be off a straight wall, SAME is the same place
const NEAR = 0.01, LINE = 0.002, SAME = 2e-5, LEAST = 0.01, tolOf = s => clamp(0.015 * s, SAME, 0.004);      // the map itself is only exact to a centimetre
/** An outline without double points, without spikes and without points on a straight wall; null when nothing is left. */
function tidy(pts) {
  const r = []; for (const p of pts) { const q = r.at(-1); if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) >= NEAR) r.push(p); }
  for (let i = 0, fine = 0; fine < r.length;) {
    const n = r.length; if (n < 3) return null; i = (i + n) % n; const a = r[(i + n - 1) % n], b = r[i], c = r[(i + 1) % n], ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1], u = Math.hypot(ux, uy), v = Math.hypot(vx, vy);
    if (u < NEAR || v < NEAR || Math.abs(ux * vy - uy * vx) < LINE * Math.max(u, v, Math.hypot(ux + vx, uy + vy))) { r.splice(i, 1); i--; fine = 0; } else { i++; fine++; }
  }
  return r.length > 2 ? r : null;
}
const side = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
/** Where a point lies on the wall a-b, from 0 to 1; -1 when it is beside it. */
function upon(p, a, b, tol = SAME) { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, u = l ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l : -1; return u >= 0 && u <= 1 && Math.hypot(a[0] + u * dx - p[0], a[1] + u * dy - p[1]) < tol ? u : -1; }
/** Whether an outline crosses or touches itself. */
function knotted(r) {
  const n = r.length; for (let i = 0; i < n; i++) {
    const a = r[i], b = r[(i + 1) % n], x0 = Math.min(a[0], b[0]) - SAME, x1 = Math.max(a[0], b[0]) + SAME, y0 = Math.min(a[1], b[1]) - SAME, y1 = Math.max(a[1], b[1]) + SAME;
    for (let j = i + 2; j < n - (i ? 0 : 1); j++) { const c = r[j], d = r[(j + 1) % n]; if (c[0] < x0 && d[0] < x0 || c[0] > x1 && d[0] > x1 || c[1] < y0 && d[1] < y0 || c[1] > y1 && d[1] > y1) continue; if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0 || upon(c, a, b) >= 0 || upon(d, a, b) >= 0 || upon(a, c, d) >= 0 || upon(b, c, d) >= 0) return true; }
  }
  return false;
}
/** How often the rings run around a point; 0 is outside. */
function around(rings, x, y) { let w = 0; for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[j], b = r[i]; if (a[1] <= y ? b[1] > y && (b[0] - a[0]) * (y - a[1]) > (x - a[0]) * (b[1] - a[1]) : b[1] <= y && (b[0] - a[0]) * (y - a[1]) < (x - a[0]) * (b[1] - a[1])) w += b[1] > a[1] ? 1 : -1; } return w; }
/** The box around the rings and its middle, by which records are told apart. */
const placeOf = rings => { const box = boxOf(rings); return { box, x: (box[0] + box[2]) / 2, y: (box[1] + box[3]) / 2 }; };
const boxOf = rings => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const r of rings) for (const p of r) { if (p[0] < a) a = p[0]; if (p[0] > c) c = p[0]; if (p[1] < b) b = p[1]; if (p[1] > d) d = p[1]; } return [a, b, c, d]; };

/**
 * The area inside any shape of `add` and outside every shape of `cut`, as [[outer, ...holes], ...]; a shape is a list of rings. Shared
 * walls, slits and crossing lines are all common in map data, so every wall is split where others meet it (nearer than `tol` is the same
 * place) until nothing meets any more, and a piece of wall stays when it has the area on one side only. null when the pieces do not close.
 */
function regions(add, cut = [], tol = SAME) {
  const pts = [], cells = new Map(), n = add.length, all = [...add, ...cut]; let segs = [];
  const id = p => { const i = Math.round(p[0] / tol), j = Math.round(p[1] / tol); for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) { const k = cells.get(a * 67108864 + b); if (k !== undefined && Math.hypot(pts[k][0] - p[0], pts[k][1] - p[1]) < tol) return k; } cells.set(i * 67108864 + j, pts.length); return pts.push([p[0], p[1]]) - 1; };
  all.forEach((rings, k) => { for (const r of rings) { const q = r.map(id); for (let i = 0, j = q.length - 1; i < q.length; j = i++) if (q[i] !== q[j]) segs.push({ a: q[j], b: q[i], k }); } });
  for (let round = 0, more = true; more && round < 8; round++) {
    more = false; for (const s of segs) { const a = pts[s.a], b = pts[s.b]; s.x0 = Math.min(a[0], b[0]) - tol; s.x1 = Math.max(a[0], b[0]) + tol; s.y0 = Math.min(a[1], b[1]) - tol; s.y1 = Math.max(a[1], b[1]) + tol; s.at = null; } segs.sort((p, q) => p.x0 - q.x0);
    const split = (s, u, k) => { if (k !== s.a && k !== s.b) { (s.at ||= []).push([u, k]); more = true; } };
    for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length && segs[j].x0 <= segs[i].x1; j++) {
      const p = segs[i], q = segs[j]; if (p.y0 > q.y1 || q.y0 > p.y1) continue; const a = pts[p.a], b = pts[p.b], c = pts[q.a], d = pts[q.b]; let met = false;
      for (const [s, k] of [[p, q.a], [p, q.b], [q, p.a], [q, p.b]]) if (k === s.a || k === s.b) met = true; else { const u = upon(pts[k], pts[s.a], pts[s.b], tol); if (u >= 0) { split(s, u, k); met = true; } }
      if (met) continue; const c1 = side(a, b, c), d1 = side(a, b, d), a1 = side(c, d, a), b1 = side(c, d, b); if (c1 * d1 >= 0 || a1 * b1 >= 0) continue;
      const u = a1 / (a1 - b1), k = id([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]); split(p, u, k); split(q, c1 / (c1 - d1), k);
    }
    if (more) segs = segs.flatMap(s => { if (!s.at) return [s]; const out = []; let a = s.a; for (const [, b] of [...s.at.sort((p, q) => p[0] - q[0]), [1, s.b]]) if (b !== a) { out.push({ a, b, k: s.k }); a = b; } return out; });
  }
  // walls that several shapes share are one, which knows how often each shape runs along it; what runs there and back is nothing
  const N = pts.length, walls = new Map(), out = new Map(); for (const { a, b, k } of segs) { const i = Math.min(a, b), j = Math.max(a, b); let w = walls.get(i * N + j); if (!w) walls.set(i * N + j, w = { a: pts[i], b: pts[j], i, j, runs: new Map() }); w.runs.set(k, (w.runs.get(k) || 0) + (a < b ? 1 : -1)); }
  for (const w of walls.values()) {
    // how often every shape runs around the middle of the wall: count what a line from there meets. One side of the wall has the wall itself in its way as well.
    const x = (w.a[0] + w.b[0]) / 2, y = (w.a[1] + w.b[1]) / 2, dx = w.b[0] - w.a[0], dy = w.b[1] - w.a[1], v = Math.abs(dy) > Math.abs(dx) ? 1 : 0, turns = new Int32Array(all.length), own = new Int32Array(all.length);
    for (const { a, b, runs } of walls.values()) { const m = v ? y : x; if (a[v] <= m === b[v] <= m) continue; const at = a[1 - v] + (m - a[v]) / (b[v] - a[v]) * (b[1 - v] - a[1 - v]), up = b[v] > a[v] === !!v ? 1 : -1; if (a === w.a && b === w.b) for (const [k, r] of runs) own[k] = r * up; else if (at > (v ? x : y)) for (const [k, r] of runs) turns[k] += r * up; }
    const here = beyond => { let yes = false; for (let k = 0; k < all.length; k++) if (turns[k] + (beyond ? 0 : own[k])) { if (k >= n) return false; yes = true; } return yes; }, far = here(true), near = here(false); if (far === near) continue;
    const left = (v ? dy < 0 : dx > 0) ? far : near, [f, t] = left ? [w.i, w.j] : [w.j, w.i]; if (out.has(f)) out.get(f).push(t); else out.set(f, [t]);
  }
  // walk along the walls with the area on the left; where several meet, the sharpest left turn stays on the same piece, and a point met twice ends a loop
  const loops = [], pos = new Int32Array(N).fill(-1), turn = (a, b, c) => { const t = Math.atan2(pts[a][1] - pts[b][1], pts[a][0] - pts[b][0]) - Math.atan2(pts[c][1] - pts[b][1], pts[c][0] - pts[b][0]); return t <= 1e-12 ? t + 2 * Math.PI : t; };
  for (const [from, to] of out) while (to.length) {
    const path = [from]; pos[from] = 0; let b = to.pop();
    for (;;) {
      if (pos[b] >= 0) { const l = path.splice(pos[b]); for (const k of l) pos[k] = -1; loops.push(l.map(k => pts[k])); if (!path.length) break; }
      const a = path.at(-1), o = out.get(b); if (!o?.length) return null; pos[b] = path.push(b) - 1;
      let i = 0; for (let j = 1; j < o.length; j++) if (turn(a, b, o[j]) < turn(a, b, o[i])) i = j; b = o.splice(i, 1)[0];
    }
  }
  const shapes = loops.filter(r => ringArea(r) > 0).map(r => [r]).sort((p, q) => ringArea(p[0]) - ringArea(q[0]));
  for (const h of loops) if (ringArea(h) < 0) { const l = Math.hypot(h[1][0] - h[0][0], h[1][1] - h[0][1]) / (SAME * 4), x = (h[0][0] + h[1][0]) / 2 - (h[1][1] - h[0][1]) / l, y = (h[0][1] + h[1][1]) / 2 + (h[1][0] - h[0][0]) / l; shapes.find(s => around([s[0]], x, y))?.push(h); }
  return shapes;
}

const same = (p, q) => p[0] === q[0] && p[1] === q[1], long = l => { let d = 0; for (let i = 1; i < l.length; i++) d += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); return d; };
/** The closed lines of a way or a relation in mm, the outer ones and those of its yards. */
function loopsOf(e, toMm) {
  const line = g => (Array.isArray(g) ? g : []).filter(p => Number.isFinite(p?.lat) && Number.isFinite(p?.lon)).map(p => toMm(p.lon, p.lat));
  // a line that nearly closes was meant to close; anything more open is no house
  const loop = l => l.length > 3 && Math.hypot(l[0][0] - l.at(-1)[0], l[0][1] - l.at(-1)[1]) <= long(l) * 0.2, loops = ls => { const bits = ls.filter(l => l.length > 1 && !same(l[0], l.at(-1))); return [...ls.filter(l => l.length > 3 && same(l[0], l.at(-1))), ...(bits.length > 1 ? joined(bits, 0.001) : bits)].filter(loop).map(tidy).filter(Boolean); };
  const ways = (Array.isArray(e.members) ? e.members : []).filter(m => m?.type === 'way'); return { outer: loops(e.geometry ? [line(e.geometry)] : ways.filter(m => m.role !== 'inner' && m.role !== 'part').map(m => line(m.geometry))), inner: loops(ways.filter(m => m.role === 'inner').map(m => line(m.geometry))) };
}
/** The clean outlines of a way or a relation in mm: [[outer, ...holes], ...], the outer ones counter-clockwise, holes clockwise. */
const shapesOf = (e, toMm, tol) => { const { outer, inner } = loopsOf(e, toMm); return shaped(outer, inner, tol); };
function shaped(outer, inner, tol = SAME) {
  let out = outer.map(r => [r]); if (inner.length || outer.some(knotted)) out = regions(out, inner.map(r => [r]), tol) || out.filter(s => !knotted(s[0]));
  return out.map(s => clean(s)).filter(Boolean);
}
/** One shape made ready: every ring tidy and in its direction, tiny holes closed. null when it is too small to print. */
function clean([outer, ...holes]) {
  const o = tidy(outer); if (!o) return null; const a = ringArea(o); if (Math.abs(a) < LEAST) return null; if (a < 0) o.reverse();
  return [o, ...holes.map(tidy).filter(h => { const v = h ? ringArea(h) : 0; if (v > 0) h.reverse(); return Math.abs(v) >= LEAST; })];
}
/** The short and the long side of the smallest box around an outline. */
function sides(r) {
  let best = [Infinity, Infinity]; for (let i = 0, step = Math.ceil(r.length / 24); i < r.length; i += step) {
    const a = r[i], b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), x = (b[0] - a[0]) / l, y = (b[1] - a[1]) / l, u = far(r, x, y), v = far(r, -y, x); if (u * v < best[0] * best[1]) best = u < v ? [u, v] : [v, u];
  }
  return best;
}
/** How far an outline reaches along a direction. */
const far = (r, x, y) => { let a = Infinity, b = -Infinity; for (const p of r) { const v = p[0] * x + p[1] * y; if (v < a) a = v; if (v > b) b = v; } return b - a; };
/** A few points inside an outline, `d` away from its walls. */
const inside = (r, d) => { const out = []; for (let i = 0, step = Math.ceil(r.length / 8); i < r.length; i += step) { const a = r[i], b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); out.push([(a[0] + b[0]) / 2 - (b[1] - a[1]) / l * d, (a[1] + b[1]) / 2 + (b[0] - a[0]) / l * d]); } return out; };
/** Which share of an outline each group of parts covers, from 0 to 1, counted on a small grid. */
function covered(o, ...groups) {
  const [x0, y0, x1, y1] = o.box, px = Math.max(x1 - x0, y1 - y0) / 64, W = Math.ceil((x1 - x0) / px) + 1, H = Math.ceil((y1 - y0) / px) + 1, draw = list => { const m = new Uint8Array(W * H); for (const b of list) fill(m, W, H, b.rings.map(r => r.map(p => [(p[0] - x0) / px, (p[1] - y0) / px]))); return m; }, all = draw([o]); let n = 0; for (const v of all) n += v;
  return groups.map(g => { const m = draw(g); let k = 0; for (let i = 0; i < m.length; i++) if (m[i] && all[i]) k++; return n ? k / n : 0; });
}
/** A part with its points moved onto the walls of the outline where they were meant to be the same, so that no slivers stay between them. */
function snapped(rings, walls, reach) {
  return rings.map(r => r.map(p => {
    let best = reach, q = p; for (const w of walls) for (const c of w) { const d = Math.hypot(c[0] - p[0], c[1] - p[1]); if (d < best) { best = d; q = c; } } if (q !== p) return q;
    for (const w of walls) for (let i = 0, j = w.length - 1; i < w.length; j = i++) { const a = w[j], b = w[i], dx = b[0] - a[0], dy = b[1] - a[1], u = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy), 0, 1), x = a[0] + u * dx, y = a[1] + u * dy, d = Math.hypot(x - p[0], y - p[1]); if (d < best) { best = d; q = [x, y]; } } return q;
  }));
}

// ---------------------------------------------------------------- trees

const NEEDLES = /pinus|picea|abies|larix|cedrus|thuja|taxus|juniper|cupress|sequoia|tsuga|taxodium|araucaria|cryptomeria|chamaecyparis/i;
/** Height and crown of a tree in metres. Most trees in the data are only a point: those get the size of a common street tree. */
function treeOf(t) {
  const needle = t.leaf_type ? t.leaf_type === 'needleleaved' : NEEDLES.test(`${t.genus} ${t.species} ${t.taxon}`), crown = first(t, ['diameter_crown', 'crown_diameter'], 40), c = first(t, ['circumference'], 2000), trunk = c > 20 ? c / 100 : c;
  const h = Math.max(1.5, first(t, ['height', 'est_height'], 120) || (crown ? 2 + crown * (needle ? 2.4 : 1.3) : trunk ? clamp(4 + trunk * 7, 4, 28) : needle ? 12 : 9)); return { h, r: clamp(crown / 2 || h * (needle ? 0.2 : 0.32), 0.6, 20), needle };
}

// ---------------------------------------------------------------- the records

const CELL = 60, MOSTLY = 0.85, put = (m, k, v) => { if (m.has(k)) m.get(k).push(v); else m.set(k, [v]); };
/** Something built, and not only a line, a square or the grounds of a castle. */
const solid = t => !!(t.building && !NEVER.has(t.building) || t['building:part'] || /^(chimney|tower|communications_tower|water_tower|silo|storage_tank|gasometer|lighthouse|obelisk)$/.test(t.man_made) || /^(city_gate|tower)$/.test(t.historic));
const written = t => { const s = String(t.start_date || t.year_of_construction || t.construction_date || ''), y = /(?:^|\D)(\d{3,4})(?:\D|$)/.exec(s), c = /\bC(\d\d?)\b|(\d\d?)(?:st|nd|rd|th) cent/i.exec(s); return y ? +y[1] : c ? (c[1] || c[2]) * 100 - 50 : 0; };
/** The year in which it was built, 0 = unknown. A whole date of our time is that of an entry in the register of the land, as in Czechia: it says nothing about what is clearly older. */
const ageOf = (t, sort = '') => { const y = written(t), is = v => !!v && v !== 'no'; return y > 1945 && /^\d{4}-\d\d-\d\d$/.test(t.start_date) && (is(t.historic) || is(t.heritage) || /^(townhall|church|castle|palace|monastery)$/.test(sort)) ? 0 : y; };
/** What the map says about the looks of a building, see read(). */
const tells = (b, whole) => {
  const t = b.t, u = whole.t || {}, year = ageOf(t, whole.sort) || ageOf(u, whole.sort), style = t['building:architecture'] || u['building:architecture'] || t.architecture || u.architecture, cover = t['roof:material'] || u['roof:material'], clock = whole.sort === 'townhall' || [t, u].some(q => /clock/.test(`${q['tower:type']} ${q.man_made}`));
  return { ...(year ? { year } : {}), ...(style ? { style: String(style) } : {}), ...(cover ? { cover: String(cover) } : {}), ...(clock ? { clock } : {}) };
};
/** Houses that used to be built with a tower: town halls, castles, monasteries, schools and whatever is listed. Offices, flats and hotels are not, unless the map calls them old, and nothing that is new. */
const TOWERED = /^(townhall|courthouse|monastery|abbey|school|university|college|fire_station|library|theatre|museum|station|train_station|castle|palace|manor|public|civic|government)$/;
/** Names of what is a tower as a whole. */
const TOWER = /tower|turm|v[e\u011b]\u017e|wie\u017c|torre|\btour\b|toren|torony|zvoni[ck]|dzwonnic|donjon|bergfried|\bkeep\b|br\u00e1na|brama|\bgate|(^|\s)tor$/i;
const stately = (t, sort) => {
  if (/^(tower|gate|monument|ruins|bridge|hut|stadium)$/.test(sort) || TOWER.test(`${t.name || ''} ${t['name:en'] || ''}`)) return '';
  const year = ageOf(t, sort), style = String(t['building:architecture'] || t.architecture || '').toLowerCase(), old = year ? year < 1930 : /goth|baro|roco|renais|class|nouveau|secess|roman|histori|eclect/.test(style) || !!t.heritage && t.heritage !== 'no' || !!t.historic && !/^(no|memorial|wayside)/.test(t.historic);
  if (year >= 1930 || /modern|function|brutal|contemp|international/.test(style) && !/nouveau/.test(style) || /glass|concrete/.test(t['building:material'] || t['building:facade:material']) || roofOf(t) === 'flat' && !old) return ''; if (old) return 'old';
  return !/^(apartments|residential|commercial|retail|office|hotel|hospital|industrial|warehouse|dormitory|house|detached)$/.test(t.building) && [sort, t.amenity, t.tourism, t.building].some(v => TOWERED.test(v)) ? 'maybe' : '';
};
/** Not there, or nothing to see above the ground. */
const hidden = t => NEVER.has(t.building ?? t['building:part']) || /underground|underwater|indoor/.test(t.location) || (t.layer < 0 || metres(t['building:levels:underground']) > 0 && +t['building:levels'] === 0) && !first(t, ['height', 'building:levels'], 1100);

/**
 * Raw answer -> records in mm on the piece, for a layout {placement, box, scale}: {buildings, trees, count}.
 *   building: id 'w123' | 'r45' (a relation with several outer lines gives several records with its id; 'n7' is a chimney that is only a point, 'o1f2e...' a house that only Overture knows), part, rings [outer, ...holes],
 *   area mm², h and min (top and start above the ground, metres), levels (floors without the roof, 0 = unknown, may be 5.5), roof {shape, h, dir, along}, kind, known, exact (true: the map has a height in metres and not only floors),
 *   lean: [x, y] in mm for a part that starts high up beside a wall, like a turret at the corner of a tower: a spot in that wall from which a slope of 45 degrees can carry it. Else null.
 *   ruin: true for what has no roof because it lies in ruins or is only a wall, else it is not there; round: true when the map says so in words, however few corners it draws
 *   fort: 'castle' or 'palace' for what belongs to one, else it is not there
 *   year, style, cover: when it was built, its architecture and what its roof is made of, clock: true where one belongs, all only if the map says so; a part takes them from its building
 *   made: true for a tower that nobody has drawn: the map has only its height, see crown.js.   roof.guess: true where the roof is only what such a building usually has, so that a scan may know better
 *   and 'of': the whole building it belongs to, which is the outline under a part, the church under a nameless tower, the castle around nameless walls
 *   tree: x, y, h and r (height and crown radius, metres), needle.   count: houses, each once however many parts it has
 *   places: the whole buildings with a name or a sign of importance (see wholes).   doors {id: 'street 12'} and map (numbers of the layout) are for placeAt
 */
export const readDetail = (raw, lay) => { const { buildings, trees, count, places, doors, map } = read(raw, lay); return { buildings, trees, count, places, doors, map }; };
function read(raw, lay) {
  const s = lay.scale, B = lay.box, toMm = (lon, lat) => lay.placement.toMm(lon, lat), tol = tolOf(s), list = Array.isArray(raw?.elements) ? raw.elements : [], all = [], trees = [], rows = [], yards = [], spans = [], posts = [], twin = new Map(), extra = new Map();
  const add = (id, rings, t, at) => { const area = rings.reduce((v, r) => v + ringArea(r), 0); if (area >= LEAST) all.push({ id, t, at, rings, area, ...placeOf(rings), m2: area / (s * s), part: !t.building && !!t['building:part'], up: null, over: [] }); };
  const inBox = (x, y) => x > B[0] && x < B[2] && y > B[1] && y < B[3];
  // the outer line of a building relation is sometimes a building of its own too. That is one house, and only the relation knows its yards.
  for (const e of list) if (e?.type === 'relation' && e.tags?.building && !NEVER.has(e.tags.building) && Array.isArray(e.members)) { const o = e.members.filter(m => m?.type === 'way' && m.role !== 'inner'); for (const m of o) twin.set(m.ref, o.length === 1 && e.id); }
  for (const e of list) if (e?.type === 'way' && e.tags?.building && twin.get(e.id)) extra.set(twin.get(e.id), e.tags);
  for (const e of list) try {
    let t = e?.tags; if (!t) continue; const at = e.type === 'node' ? e : e.geometry?.find(Boolean) || e.members?.find(m => m?.geometry?.length)?.geometry.find(Boolean); if (!at) continue;
    if (t.natural === 'tree') { const [x, y] = toMm(at.lon, at.lat); if (inBox(x, y)) trees.push({ x, y, ...treeOf(t) }); continue; } if (t.natural === 'tree_row') { rows.push(e); continue; }
    if (e.type === 'node' && t['addr:housenumber'] && !t.man_made) { const a = addressOf(t); if (a) posts.push({ at: toMm(at.lon, at.lat), a }); continue; }
    if (!solid(t)) { const into = YARDS.test(t.historic) && signed(t) ? yards : t.man_made === 'bridge' && signed(t) ? spans : null; if (into && e.type !== 'node') for (const rings of shapesOf(e, toMm, tol)) { const area = rings.reduce((v, r) => v + ringArea(r), 0); into.push({ id: e.type[0] + e.id, t, rings, area, ...placeOf(rings), m2: area / (s * s) }); } continue; }
    if (NEVER.has(t.building) && t['building:part']) { t = { ...t }; delete t.building; } if (e.type === 'relation' && extra.has(e.id)) t = { ...extra.get(e.id), ...t }; if (e.type === 'way' && t.building && twin.has(e.id) || hidden(t)) continue;
    if (e.type === 'node') {
      // a chimney or a tower that is only a point is drawn round and as thick as they usually are, if its height is known. Masts are nothing solid.
      const h = first(t, ['height', 'est_height'], 1100); if (!h || !KINDS.has(t.man_made) || /communication|lighting|radar/.test(t['tower:type'])) continue;
      const [x, y] = toMm(at.lon, at.lat), r = (first(t, ['diameter'], 60) / 2 || clamp(h * 0.035, 0.7, 6)) * s; add('n' + e.id, [Array.from({ length: 16 }, (_, i) => [x + r * Math.cos(i * Math.PI / 8), y + r * Math.sin(i * Math.PI / 8)])], { building: t.man_made, ...t }, at); continue;
    }
    for (const rings of shapesOf(e, toMm, tol)) add(e.type[0] + e.id, rings, t, at);
  } catch { /* one broken entry must not cost the others */ }
  // a tower that is a point in a building is square like most of them, and stands along its longest wall
  for (const b of all) if (b.id[0] === 'n' && b.t.man_made === 'tower' && !circular(b.t)) { const o = all.find(q => q.id[0] !== 'n' && around(q.rings, b.x, b.y)); if (!o) continue; const r = o.rings[0], w = clamp(first(b.t, ['height', 'est_height'], 1100) * 0.13, 4, 9) * s; let l = 0, a = 0; r.forEach((p, i) => { const q = r[(i + 1) % r.length], d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d > l) { l = d; a = Math.atan2(q[1] - p[1], q[0] - p[0]); } }); b.rings = [square(b.x, b.y, w, a)]; b.area = w * w; b.m2 = w * w / (s * s); Object.assign(b, placeOf(b.rings)); }

  // ---- numbers from the tags
  for (const b of all) {
    const t = b.t, [w, l] = sides(b.rings[0]), d = bearing(t['roof:direction'] ?? t['roof:slope:direction']); b.w = w / s; b.l = l / s; b.shape = roofOf(t); b.dir = d === null ? null : headingOn(toMm, b.at, d);
    b.H = first(t, ['height', 'building:height', 'est_height'], 1100); b.L = first(t, ['building:levels', 'building:levels:aboveground'], 170); b.lo = first(t, ['min_height', 'building:min_height'], 1000); b.low = first(t, ['building:min_level', 'min_level'], 170);
    const o = t['roof:orientation'] ?? t['building:roof:orientation'], a = first(t, ['roof:angle', 'building:roof:angle'], 80), n = first(t, ['roof:levels', 'building:roof:levels'], 20); b.along = o === 'along' ? true : o === 'across' ? false : null; b.R = first(t, ['roof:height', 'building:roof:height'], 200);
    if (!b.R && a && b.shape && b.shape !== 'flat') b.R = Math.tan(a * Math.PI / 180) * (b.shape !== 'skillion' ? b.w / 2 : b.dir === null ? b.w : far(b.rings[0], Math.cos(b.dir * Math.PI / 180), Math.sin(b.dir * Math.PI / 180)) / s); if (!b.R && n) b.R = n * 2.8;
  }

  // ---- which outline a part belongs to: the one that has most of it, and the smallest of several
  const outlines = all.filter(b => !b.part), parts = all.filter(b => b.part), cell = (x, y, c = CELL) => Math.floor(x / (c * s)) * 65536 + Math.floor(y / (c * s)), cells = new Map(), built = new Map();
  for (const o of outlines) for (let i = Math.floor(o.box[0] / (CELL * s)); i <= Math.floor(o.box[2] / (CELL * s)); i++) for (let j = Math.floor(o.box[1] / (CELL * s)); j <= Math.floor(o.box[3] / (CELL * s)); j++) put(cells, i * 65536 + j, o);
  for (const p of parts) {
    let at = inside(p.rings[0], p.w * s * 0.3).filter(q => around(p.rings, ...q)); if (at.length < 3) at = inside(p.rings[0], Math.min(0.3, p.w * 0.1) * s); let best = 0.49; for (const o of new Set(at.flatMap(q => cells.get(cell(...q)) || []))) {
      if (o.box[0] > p.box[2] || o.box[2] < p.box[0] || o.box[1] > p.box[3] || o.box[3] < p.box[1]) continue; const v = at.filter(q => around([o.rings[0]], ...q)).length / at.length; if (!v) continue;      // a roof over the yard belongs to the house as well
      o.over.push(p); if (v > best + 0.01 || v > best - 0.01 && p.up && o.area < p.up.area) { best = v; p.up = o; }
    }
  }

  // ---- what kind of house it is
  const slender = b => b.H > 11 && b.H - b.lo > b.w * 2.2 && b.l < b.w * 1.8 && b.m2 > 3;
  // a church, a town hall or a block of flats does not turn into a tower because of a great height
  const itself = b => b.m2 > 110 && (b.kind === 'church' || /flats|office|glass/.test(b.kind) && (b.L > 4 || /^(apartments|residential|office|commercial|hotel|dormitory|hospital)$/.test(b.t.building) || !!stately(b.t, sightKind(b.t, b.kind))));
  for (const o of outlines) { const k = cell(o.x, o.y); built.set(k, (built.get(k) || 0) + o.m2); }
  // where most houses have an address of their own, a small one without is a shed; elsewhere addresses are points, and Overture has none
  const middle = outlines.filter(o => o.m2 > 70 && o.m2 < 500), sheds = raw?.from === 'overture' || middle.filter(o => addressed(o.t)).length > middle.length * 0.3;
  for (const o of outlines) {
    const i = Math.floor(o.x / (CELL * s)), j = Math.floor(o.y / (CELL * s)), c = CELL * s, wide = Math.min((i + 2) * c, B[2]) - Math.max((i - 1) * c, B[0]), high = Math.min((j + 2) * c, B[3]) - Math.max((j - 1) * c, B[1]); let sum = 0; for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) sum += built.get(a * 65536 + b) || 0;
    o.tight = wide > c && high > c && sum * s * s > wide * high * 0.36; o.kind = kindOf(o.t, o.m2, o.L || o.H / 3.4, o.tight, sheds); if (slender(o) && o.kind !== 'chimney' && !itself(o)) o.kind = 'tower'; else if (onlyWall(o)) { o.wall = true; o.kind = 'castle'; o.shape = 'flat'; }
  }
  for (const p of parts) {
    const t = p.t, v = t['building:part'], u = p.up; let k = v !== 'yes' && KINDS.get(v) || (/tower|chimney/.test(t.man_made) || !u || /glass/.test(t['building:material']) ? kindOf(t, p.m2, p.L || p.H / 3.4, false, false) : u.kind);
    if (k === 'canopy' && u && (p.H || p.L * 3.1 || u.H || u.L * 3.1) > 8) k = u.kind; p.kind = slender(p) && !/chimney|canopy/.test(k) ? 'tower' : k;
    // a part that says nothing about its roof has a flat one, only the main part takes that of the outline
    if (!p.shape) { if (u?.shape && p.m2 > u.m2 * 0.6) { p.shape = u.shape; p.R ||= u.R; p.along ??= u.along; p.dir ??= u.dir; } else { p.shape = 'flat'; p.plain = true; } }
  }

  // ---- heights
  const pitched = b => b.shape && b.shape !== 'flat', loft = b => b.shape ? 0 : b.kind === 'house' ? b.L <= 3 ? Math.min(3.2, b.w * 0.32) : 0 : b.kind === 'church' ? Math.min(7, b.w * 0.5) : b.kind === 'castle' || /flats|office|other/.test(b.kind) && b.L <= 4 && b.w < 18 ? Math.min(4, b.w * 0.28) : 0;
  /** Sets the top, the roof and the walls; h: a height that somebody else has found out. false when neither the tags nor the outline know it. */
  const measure = (b, h = 0) => {
    const { L, R, up } = b, v = b.H && L ? (b.H - R) / L : 0, storey = b.storey = v > 2.4 && v < 6.5 ? v : up?.storey || 3.1, H = b.H, rise = R || (pitched(b) ? usualRoof(b.shape, b.w, (H || L * storey) > b.w * 1.7) : 0), spare = rise || loft(b);
    b.known = !!(H || L); b.top = R;
    if (H || h) { b.h = H || h; if (!R && pitched(b)) { const d = H - L * 3.1; b.top = L && d > 0.7 && d < rise * 1.8 ? d : 0; } b.walls = Math.max(b.h * 0.3, b.h - (b.top || spare)); }
    else if (L) { b.walls = L * storey; b.h = b.walls + spare; b.top = rise; const u = usual(b.kind, b.m2, b.tight); if (/hall|church/.test(b.kind) && L <= 2 && !up && u > b.h) { b.walls += u - b.h; b.h = u; b.known = false; } }      // one floor says little about a church or a hall
    else if (up?.h) { b.walls = up.walls * (b.t['building:part'] === 'buttress' ? 0.75 : 1); b.h = b.walls + rise; b.top = rise; b.known = up.known; }
    else return false;
    b.min = b.lo || b.low * storey; if (b.min && b.h < b.min + 0.2) { const swapped = H > b.min * 0.8; if (swapped) { b.h = Math.max(b.min, H + 0.3); b.min = H; } else b.h = b.min + (H || rise || storey); b.walls = Math.max(b.min, b.h - rise); }      // some count the height of a part from its own start, some mix up its start and its end
    if (b.shape === 'flat') { b.walls = b.h; b.top = 0; } b.top = Math.min(b.top, b.h - b.min); return true;
  };
  for (const o of outlines) { if (o.H && o.L && !o.over.length && (o.H < o.L * 1.9 || o.L >= 2 && o.H > o.L * 15 && /house|flats/.test(o.kind))) o.H = 0; measure(o); }      // floors typed in as metres, or a point too many
  for (const p of parts) if (p.H || p.L || p.up?.h) { measure(p); if (!p.H && !p.L && p.m2 < 4 && p.t['building:part'] === 'yes' && !roofOf(p.t)) p.gone = true; }      // a crumb of which nobody knows more than that it is there
  // churches and towers are all different, and the number of a house with parts may be that of its tower or of nothing at all
  const near = new Map(), alone = /church|tower|chimney|castle|canopy/; for (const b of all) if (b.known && b.h > b.min + 2 && !b.over.length && !alone.test(b.kind) && (!b.part || !b.min && b.up && b.m2 > b.up.m2 * 0.4)) put(near, cell(b.x, b.y, 100), b);
  /** The height of similar houses around: the middle one, where the near ones and those of the same size count more. The usual height counts as well, or one tower block would lift every shed around it. */
  const like = b => {
    if (b.wall) return Math.min(7, 2.5 + b.l / 4);
    const tank = TANKS[b.t.man_made], u = tank ? tank(b.w) : usual(b.kind, b.m2, b.tight); if (tank || alone.test(b.kind)) return u; const i = Math.floor(b.x / (100 * s)), j = Math.floor(b.y / (100 * s)), found = [[u, 0.01]]; let sum = found[0][1];
    for (let p = i - 1; p <= i + 1; p++) for (let q = j - 1; q <= j + 1; q++) for (const o of near.get(p * 65536 + q) || []) { if (o === b || o.kind !== b.kind && (!b.t.building || o.t.building !== b.t.building)) continue; const d = Math.hypot(o.x - b.x, o.y - b.y) / s, z = Math.abs(Math.log(o.m2 / b.m2)); if (d > 100 || z > 1.4) continue; const v = 1 / ((20 + d) * (0.4 + z)); sum += v; found.push([o.h, v]); }
    found.sort((p, q) => p[0] - q[0]); sum /= 2; for (const [h, v] of found) if ((sum -= v) <= 1e-12) return h; return u;
  };
  for (const b of [...outlines, ...parts]) if (!b.h && !(b.part && measure(b))) measure(b, like(b));

  // ---- parts instead of their outline
  // The rule of "Simple 3D Buildings" is that parts replace the outline, but many houses have only some of their parts drawn. So the covered area decides: from 85 % on the outline goes.
  // Below that it stays for the rest. Parts that are higher just stand in it. One that the outline would hide, or a wing with a roof of its own, is cut out of it.
  const found = []; for (const o of outlines) found.push(...(o.over = o.over.filter(p => !p.gone)).length ? rest(o, s) : [o]);
  const keep = [...found, ...parts.filter(p => !p.gone)].filter(b => b.box[2] > B[0] && b.box[0] < B[2] && b.box[3] > B[1] && b.box[1] < B[3]);
  // the same outline twice is a mistake of the map, and two solids in the same place are one for the printer
  const once = new Map(); for (const b of keep) { const k = [b.x, b.y, b.area, b.min * s, +b.part].map(v => Math.round(v * 20)).join(), o = once.get(k); if (!o || b.known && !o.known) once.set(k, b); } const bodies = [...once.values()]; settle(bodies, s);

  // ---- a height that is only that of the tower: people write it on the whole house. The house gets the height of its neighbours, and the tower stands where it fits, see crown.js
  for (const b of bodies.slice()) {
    const { H, L, t } = b, holy = b.kind === 'church', sort = H && !b.part && !b.all && !b.over.some(p => p.h > 0.55 * H || p.m2 > 0.35 * b.m2) && !b.wall && !b.min && b.kind !== 'tower' && (holy ? b.m2 > 90 : b.m2 > (b.kind === 'castle' ? 260 : 110)) ? holy ? 'old' : stately(t, sightKind(t, b.kind)) : ''; if (!sort) continue;
    const i = Math.floor(b.x / (100 * s)), j = Math.floor(b.y / (100 * s)), l = []; for (let p = i - 1; p <= i + 1; p++) for (let q = j - 1; q <= j + 1; q++) for (const o of near.get(p * 65536 + q) || []) if (o !== b && Math.hypot(o.x - b.x, o.y - b.y) < 100 * s) l.push(o.h); l.sort((p, q) => p - q);
    const beside = l.length > 2 ? l[l.length >> 1] : 10, size = holy ? usual('church', b.m2) : Math.max(1.15 * beside, Math.min(11, 6 + b.m2 / 60)), floors = L ? L * 3.4 + Math.min(5, b.w * 0.3) : 0; if (!steep(H, beside, b.m2, holy ? size : 0) || H < 1.5 * floors + 5 || !holy && (beside > 25 || H > 60 && sort === 'maybe')) continue;
    const a = headingOn(toMm, b.at, 270) * Math.PI / 180, c = crowned(b.rings[0], s, { H, holy, west: [Math.cos(a), Math.sin(a)], open: (x, y) => !(cells.get(cell(x, y)) || []).some(o => around(o.rings, x, y)) }); if (!c) continue;
    const h = clamp(floors > 0.7 * size ? floors : size, 7, 0.6 * H), w = c.w / s, tip = /pyramidal|cone|dome|onion/.test(b.shape) ? b.shape : '', high = tip && b.R > 3 && b.R < 0.8 * H ? b.R : helm(w, H - h, { kind: b.kind, year: ageOf(t), style: t['building:architecture'] || t.architecture }), rings = [square(c.x, c.y, c.w, c.t)], year = ageOf(t), shape = tip ? '' : b.shape;
    bodies.push({ ...b, all: b, part: true, made: true, rings, area: c.w * c.w, m2: w * w, ...placeOf(rings), w, l: w, L: 0, shape: tip || (year > 1600 && year < 1820 || /baro|roco/i.test(t['building:architecture']) ? 'onion' : 'pyramidal'), top: high, walls: H - high, kind: 'tower', known: true, dir: null, along: null });
    const roof = shape || (/church|castle/.test(b.kind) ? '' : 'hipped'), top = roof === 'flat' ? 0 : b.R && b.R < 0.6 * h && !tip ? b.R : Math.min(usualRoof(roof, b.w), 0.5 * h); Object.assign(b, { H: 0, h, known: false, shape: roof, top, walls: h - (top || loft(b)) });
  }

  // ---- rows of trees
  const spots = new Map(); for (const t of trees) put(spots, cell(t.x, t.y, 10), t);
  for (const e of rows) try {
    const l = e.geometry.filter(Boolean).map(p => toMm(p.lon, p.lat)), t = treeOf(e.tags), gap = clamp(t.r * 2.6, 4, 14) * s; let left = gap / 2;
    for (let i = 1; i < l.length; i++) {
      const [ax, ay] = l[i - 1], dx = l[i][0] - ax, dy = l[i][1] - ay, d = Math.hypot(dx, dy); for (; left <= d; left += gap) {
        const x = ax + dx * left / d, y = ay + dy * left / d; if (!inBox(x, y)) continue; let free = true;
        for (const a of [-10, 0, 10]) for (const b of [-10, 0, 10]) for (const q of spots.get(cell(x + a * s, y + b * s, 10)) || []) if (Math.hypot(q.x - x, q.y - y) < gap * 0.6) free = false; if (free) trees.push({ x, y, ...t });      // often every tree of the row is there as a point as well
      }
      left -= d;
    }
  } catch { /* a broken row */ }
  const { whole, fort, places, doors, members } = wholes({ outlines, parts, yards, spans, posts, bodies, cells, cell }, lay), P = lay.placement;
  return {
    buildings: bodies.map(b => ({ id: b.id, of: whole(b).id, part: b.part, rings: b.rings, area: b.area, h: b.h, min: b.min, levels: b.L, roof: { shape: b.shape, h: b.top, dir: b.dir, along: b.along, ...(b.plain ? { guess: true } : {}) }, kind: b.kind, known: b.known, exact: !!b.H, lean: b.min > 0 && b.lean || null, ...(b.ruin ? { ruin: true } : {}), ...(b.made ? { made: true } : {}), ...(circular(b.t) ? { round: true } : {}), ...(fort(b) ? { fort: fort(b) } : {}), ...tells(b, whole(b)) })),
    trees, count: new Set(bodies.map(b => (b.up || b).id)).size, places, doors, members, map: { center: [...P.center], mmPerM: P.mmPerM, turn: P.turn, origin: [P.ox, P.oy] },
  };
}

// ---------------------------------------------------------------- names and landmarks

/** Grounds whose nameless walls and towers are one thing together. */
const YARDS = /^(castle|fort|fortress|citadel|monastery|ruins)$/, signed = t => !!(t.name || t.wikidata || t.wikipedia), noted = t => !!(t.wikidata || t.wikipedia);
/** 'street 12'. Where a house has two numbers, as in Slovakia, people use the one of the street. */
const addressOf = t => { const a = t['addr:street'] || t['addr:place'] || t['addr:city'], n = t['addr:streetnumber'] || t['addr:housenumber']; return a && n ? `${a} ${n}`.replace(/\s*;\s*/g, ', ') : ''; };
const TOWNHALL = /\b(radnic[ae]|rathaus|town hall|city hall|ratusz|városháza|mestni magistrat)\b|h[oô]tel de ville/i;
/** What a landmark is, in one word: bridge hut gate church palace castle townhall theatre museum monastery monument tower ruins station stadium, else what the tag says of the building (kinds of records), 'other' when it says nothing. */
function sightKind(t, kind = 'other') {
  const b = t.building || '', h = t.historic || '', a = t.amenity || '', o = t.tourism || '', m = t.man_made || '', any = (v, s) => s.split(' ').includes(v);
  if (m === 'bridge' || any(h, 'bridge aqueduct')) return 'bridge'; if (any(o, 'alpine_hut wilderness_hut')) return 'hut'; if (h === 'city_gate') return 'gate';
  if (KINDS.get(b) === 'church' || a === 'place_of_worship' || any(h, 'church chapel cathedral synagogue mosque temple') || kind === 'church') return 'church';
  if (any(h, 'castle fort fortress citadel manor palace') || any(b, 'castle palace fortress fort')) return /palace|manor|stately|chateau/i.test(t.castle_type || '') || any(h, 'manor palace') || b === 'palace' ? 'palace' : 'castle';
  if (any(b, 'townhall town_hall') || a === 'townhall' || TOWNHALL.test(`${t.name} ${t['name:en']}`) && m !== 'tower') return 'townhall'; if (any(a, 'theatre concert_hall opera_house') || any(b, 'theatre opera_house opera concert_hall')) return 'theatre';
  if (any(o, 'museum gallery') || b === 'museum') return 'museum'; if (h === 'monastery' || a === 'monastery' || any(b, 'monastery convent abbey')) return 'monastery'; if (any(m, 'tower communications_tower lighthouse water_tower') || b === 'tower' || t.attraction === 'big_wheel') return 'tower'; if (any(h, 'monument memorial') || any(m, 'obelisk column') || o === 'artwork' || any(b, 'monument triumphal_arch')) return 'monument';
  if (h === 'tower' || kind === 'tower') return 'tower'; if (any(h, 'ruins archaeological_site') || b === 'ruins') return 'ruins'; if (t.railway === 'station' || b === 'train_station') return 'station'; return t.leisure === 'stadium' || b === 'stadium' ? 'stadium' : KINDS.get(b) || (KINDS.has(m) ? KINDS.get(m) : 'other');
}
// What makes a building worth a look. The numbers were tuned until the sights of every guide book of Prague, Vienna, Paris, Bratislava and Košice came first.
const WORTH = { attraction: 1.2, museum: 0.9, gallery: 0.4, viewpoint: 0.5, artwork: 0.4, alpine_hut: 1.2, wilderness_hut: 0.3 }, OLD = { castle: 1.4, fort: 1, fortress: 1, citadel: 1.2, city_gate: 1, monument: 1.2, palace: 0.8, tower: 0.7, monastery: 0.6, ruins: 0.4, archaeological_site: 0.4, church: 0.3, cathedral: 0.5, manor: 0.3, aqueduct: 1, bridge: 0.5, citywalls: 0.4, memorial: 0.2, building: 0.1 };
const SORT = { bridge: 0.4, church: 0.1, castle: 0.4, palace: 0.1, townhall: 0.7, theatre: 0.8, museum: 0.1, tower: 0.4, gate: 0.2, stadium: 0.7, station: 0.6, monument: 0.2 };
/** What nobody travels for, even when it has an article of its own: hotels, schools, shops. */
const DULL = { tourism: /^(hotel|hostel|guest_house|motel|apartment|chalet|information)$/, amenity: /^(school|kindergarten|university|college|hospital|clinic|doctors|bank|restaurant|cafe|fast_food|bar|pub|nightclub|cinema|casino|parking|police|fire_station|post_office|pharmacy|dormitory|prison|fuel|courthouse|social_facility|music_school)$/, building: /^(hotel|school|university|college|hospital|kindergarten|dormitory|supermarket|parking)$/, office: /^(?!government$)./, shop: /./, healthcare: /./ };
/** How well known a landmark is, from 0 to 1, only from what the map says: in how many languages it has a name, whether there is an article, what it is. up: how many times higher it is than the houses around, size: metres. */
function fameOf(t, kind, up = 1, size = 50) {
  let langs = 0, article = false; for (const k in t) { if (/^name:[a-z]{2,3}$/.test(k)) langs++; if (k.startsWith('wikipedia')) article = true; }
  const palace = kind === 'palace', look = WORTH[t.tourism] || (t.attraction ? 0.6 : 0), old = palace ? 0.2 : OLD[t.historic] || 0, heritage = t.heritage ? { 1: 1, 2: 0.7, 3: 0.4 }[t.heritage] || 0.5 : 0, b = t.building, noted = article || !!t.wikidata;
  let v = 0.8 * Math.log2(1 + langs) + (article ? 0.7 : 0) + (t.wikidata ? 0.3 : 0) + (t.wikimedia_commons || t.image ? 0.3 : 0) + (t['3dmr'] ? 0.3 : 0) + (t.architect ? 0.1 : 0) + look + old + heritage + (SORT[kind] || 0) + (b === 'cathedral' || t['church:type'] === 'cathedral' ? 1.4 : b === 'castle' || b === 'palace' ? 0.5 : /^(chapel|wayside_shrine)$/.test(b) ? -0.3 : 0);
  if (kind === 'church' && !noted) v += 0.4;      // in a village it is the landmark, in a city one of a hundred
  if (noted && size > 60) v += 0.2 * Math.log2(Math.min(size, 500) / 60); if (up > 1.6) v += Math.min(0.8, Math.log2(up / 1.6) * 0.6); if (t.amenity === 'concert_hall' || /opera/.test(`${t['theatre:genre']} ${b}`)) v += 0.4;
  if (kind === 'tower') v += /communication|observation/.test(`${t['tower:type']} ${t.man_made}`) && noted ? 0.6 : /water_tower/.test(t.man_made) ? -0.5 : 0;
  if (Object.entries(DULL).some(([k, re]) => t[k] && re.test(t[k]))) v *= (look > 1 || old && !palace || kind === 'theatre' || kind === 'townhall' ? 0.85 : palace || look || heritage > 0.5 ? 0.65 : 0.4) + Math.min(langs, 6) / 40;
  if (!t.name) v *= 0.4; if (size < 12 && /ruins|other|shed|house/.test(kind)) v *= 0.7; if (size < 15 && !b && kind === 'monument') v *= 0.8; return Math.round((1 - Math.exp(-Math.max(0, v) / 3.5)) * 1000) / 1000;
}
/** A point well inside: the centre of mass, or where that is outside (an L, a crescent) the middle of the widest stretch at that height. */
function middle(rings) {
  const r = rings.reduce((a, b) => Math.abs(ringArea(b)) > Math.abs(ringArea(a)) ? b : a), [ox, oy] = r[0]; let x = 0, y = 0, a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const px = r[j][0] - ox, py = r[j][1] - oy, qx = r[i][0] - ox, qy = r[i][1] - oy, c = px * qy - qx * py; a += c; x += (px + qx) * c; y += (py + qy) * c; } x = ox + x / (3 * a); y = oy + y / (3 * a);
  if (around([r], x, y)) return [x, y]; const cuts = [], best = [0, 0]; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y) cuts.push(r[i][0] + (y - r[i][1]) / (r[j][1] - r[i][1]) * (r[j][0] - r[i][0])); cuts.sort((p, q) => p - q);
  for (let i = 1; i < cuts.length; i += 2) if (cuts[i] - cuts[i - 1] > best[1] - best[0]) { best[0] = cuts[i - 1]; best[1] = cuts[i]; } return [(best[0] + best[1]) / 2, y];
}
/** One entry of `places`. */
function entry(id, t, kind, ring, h, up, place, s) {
  const [x, y] = middle(ring), size = sides(ring.flat())[1] / s, ll = p => { const q = place.toLonLat(p[0], p[1]); return [Math.round(q[0] * 1e7) / 1e7, Math.round(q[1] * 1e7) / 1e7]; }, names = {}; if (t.name) names.local = t.name; for (const k in t) { const m = /^name:([a-z]{2,3})$/.exec(k); if (m) names[m[1]] = t[k]; }
  return { id, name: t.name || names.en || '', names, kind, fame: fameOf(t, kind, up, size), at: ll([x, y]), x, y, ring, ringLL: ring.map(r => r.map(ll)), h, size, wikidata: /Q\d+/.exec(t.wikidata)?.[0] || '', wikipedia: t.wikipedia || '', model: /\d+/.exec(t['3dmr'])?.[0] || '', year: /^\s*~?\s*(\d{3,4})\b/.exec(t.start_date || t.year_of_construction || t.construction_date || '')?.[1] || '', address: addressOf(t), within: '', ...(ruined(t) ? { ruin: true } : {}) };
}
/** Which share of an outline runs along the walls of another one, and how many metres that is. */
function along(o, c, s) {
  let all = 0, on = 0; const r = o.rings[0], d = 0.35 * s; for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[j], b = r[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); all += l; let n = 0; for (const u of [0.1, 0.3, 0.5, 0.7, 0.9]) { const p = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]; if (c.rings.some(w => w.some((q, k) => upon(p, w[(k || w.length) - 1], q, d) >= 0))) n++; } on += l * n / 5;
  }
  return [on / all, on / s];
}
/** Whether a nameless building is only the tower or a chapel of the church (or castle) beside it: they share a wall, and nothing says that it is a house. */
function annex(o, c, s) {
  const t = o.t; if (addressed(t) || HOMES.test(t.building)) return false; const [share, m] = along(o, c, s); if (m < 1) return false;
  return o.m2 < c.m2 && (o.kind === 'tower' || /church|castle|tower/.test(KINDS.get(t.building)) || !!t.religion || t.amenity === 'place_of_worship') || share > 0.4 && o.m2 < Math.max(40, c.m2 * 0.12);
}

/**
 * Which whole building every record belongs to, and those that mean something to people.
 * A place: id, name ('' = none), names {local, en, sk, ...}, kind (see sightKind), fame 0 to 1, at [lon, lat] and x, y in mm (a point inside), ring [outline, ...] in mm (without yards) and ringLL in degrees,
 *   h (metres, the highest part), size (metres, the longer side), wikidata 'Q...', wikipedia 'sk:...', model (number in the 3D Model Repository), year, address, within: the id of the place it stands in, like a cathedral in a castle ('' = none),
 *   ruin: true when it has no roof because it lies in ruins or is only a wall, else it is not there
 */
function wholes({ outlines, parts, yards, spans, posts, bodies, cells, cell }, lay) {
  const s = lay.scale, B = lay.box, up = new Map(), whole = b => { b = b.all || b; for (let u = up.get(b); u; u = up.get(b)) b = u; return b; }, reach = (o, d = 0) => { const c = CELL * s, out = new Set(); for (let i = Math.floor((o.box[0] - d) / c); i <= Math.floor((o.box[2] + d) / c); i++) for (let j = Math.floor((o.box[1] - d) / c); j <= Math.floor((o.box[3] + d) / c); j++) for (const q of cells.get(i * 65536 + j) || []) out.add(q); out.delete(o); return out; };
  const meets = (a, b, d) => a.box[0] < b.box[2] + d && a.box[2] > b.box[0] - d && a.box[1] < b.box[3] + d && a.box[3] > b.box[1] - d, lies = (o, c) => { const at = inside(o.rings[0], Math.min(0.3, o.w * 0.1) * s); return at.filter(q => around(c.rings, ...q)).length > at.length * 0.8; };
  for (const o of outlines) o.sort = sightKind(o.t, o.kind);
  // a nameless one inside another one, or a tower that is drawn beside its church
  for (const o of outlines) {
    if (o.t.name) continue; let best = null; for (const c of reach(o, 0.4 * s)) {
      if (c.id === o.id || !meets(o, c, 0.4 * s) || noted(o.t) && o.t.wikidata !== c.t.wikidata) continue;
      if (c.m2 > o.m2 * 1.05 ? lies(o, c) : false) { if (!best || best.m2 > c.m2) best = c; } else if (!best && signed(c.t) && (/church|castle|monastery/.test(c.sort) || noted(o.t)) && annex(o, c, s)) best = c;
    }
    if (best) up.set(o, best);
  }
  // the grounds of a castle hold everything that has no article of its own; "residential tower" is no name that people look for
  const ground = b => { let best = null; for (const y of yards) if (y.id !== b.id && y.m2 < 3e5 && y.m2 > b.m2 * (yards.includes(b) ? 1.001 : 0.9) && (!best || y.m2 < best.m2) && meets(b, y, 0) && lies(b, y)) best = y; return best; }, within = new Map();
  for (const y of yards) { [y.w, y.l] = sides(y.rings[0]).map(v => v / s); y.sort = sightKind(y.t); }
  for (const b of [...yards, ...outlines]) { if (up.has(b)) continue; const y = ground(b); if (!y) continue; if (yards.includes(b) || noted(b.t) || b.t.name && (HOMES.test(b.t.building) || b.sort === 'church' && b.t.building !== 'chapel')) within.set(b, y); else up.set(b, y); }
  // a part with an article of its own is a place as well: the old palace in the castle, the tower on the library
  const stars = parts.filter(p => p.t.name && noted(p.t)); for (const p of stars) { p.sort = sightKind(p.t, p.kind); if (p.up) within.set(p, p.up); }
  for (const p of parts) { if (stars.includes(p)) continue; const star = stars.find(q => q.m2 > p.m2 && meets(p, q, 0) && lies(p, q)); if (star || p.up) up.set(p, star || p.up); }
  // what starts high up beside a house, like a turret at its corner, belongs to the house that it touches most
  const starts = b => b.lo || b.low * 3.1;
  for (const p of [...parts, ...outlines]) if (!up.has(p) && !stars.includes(p) && !signed(p.t) && !addressed(p.t) && !HOMES.test(p.t.building) && starts(p) > 2) { let best = null, most = 0; for (const c of reach(p, 0.5 * s)) if (c.id !== p.id && starts(c) < starts(p) - 1 && meets(p, c, 0.5 * s)) { const at = inside(p.rings[0], Math.min(0.3, p.w * 0.1) * s), v = at.filter(q => around(c.rings, ...q)).length / at.length + 0.1 * (1 - Math.min(...at.map(q => gap(c.rings, ...q, 0.8 * s))) / (0.8 * s)); if (v > most) { most = v; best = c; } } if (best) up.set(p, best); }
  // parts without any outline: those that touch are one building, called after the one with a name or the biggest
  const loose = parts.filter(p => !up.has(p) && !stars.includes(p)).sort((a, b) => !!b.t.name - !!a.t.name || b.m2 - a.m2); loose.forEach((p, i) => { const y = ground(p); if (y) { up.set(p, y); return; } for (let k = 0; k < i; k++) if (whole(loose[k]) !== p && meets(p, loose[k], 0.4 * s) && (lies(p, loose[k]) || along(p, loose[k], s)[1] > 1)) { up.set(p, whole(loose[k])); break; } });

  // Most ruins are marked. For a castle that is not, like Spiš Castle, it is said by what stands in it: a nameless piece of it lies in ruins, nobody has drawn a roof, and hardly anything there is in use
  for (const y of yards) { y.ruin = ruined(y.t); if (y.ruin || y.t.ruins === 'no') continue; const here = [...outlines, ...parts].filter(b => meets(b, y, 0) && lies(b, y)); const m2 = l => l.reduce((v, b) => v + b.m2, 0); y.ruin = here.some(b => ruined(b.t) && !signed(b.t)) && !here.some(b => roofOf(b.t)) && m2(here.filter(b => used(b.t))) < m2(here) * 0.1; }
  const busy = b => used(b.t) || b.t.ruins === 'no' || !!b.up && busy(b.up);
  for (const b of [...outlines, ...parts]) b.ruin = !!b.wall || ruined(b.t) || !!b.up && ruined(b.up.t);
  for (const b of [...outlines, ...parts]) if (!b.ruin && !busy(b)) { const w = whole(b); b.ruin = !!(w !== b && w.ruin && !w.wall || within.get(w)?.ruin && !busy(w)); }
  // the usual heights are those of whole houses: without the roof, and of a tower only the stump
  for (const b of bodies) { b.ruin = (b.all || b).ruin; if (!b.ruin || b.part || roofOf(b.t)) continue; if (!b.known && !b.min) b.h = b.kind === 'tower' ? b.h * 0.6 : b.walls; b.shape = 'flat'; b.top = 0; b.walls = b.h; }

  const doors = {}, members = new Map(), heads = new Map(), tall = new Map(), kin = new Map(); for (const b of [...outlines, ...parts]) { const w = whole(b); if (!members.has(w.id)) members.set(w.id, new Set([w.id])); members.get(w.id).add(b.id); put(kin, w.id, b); }
  for (const b of [...yards, ...outlines, ...parts]) if (whole(b) === b) put(heads, b.id, b); for (const b of bodies) { const id = whole(b).id; tall.set(id, Math.max(tall.get(id) || 0, b.h)); }
  // numbers are often points: in the middle of the house, or in the wall where the door is. Of several the one nearest to the middle counts.
  for (const { at: [x, y], a } of posts) for (const o of cells.get(cell(x, y)) || []) { const d = 0.5 * s, v = (o.x - x) ** 2 + (o.y - y) ** 2; if (x > o.box[0] - d && x < o.box[2] + d && y > o.box[1] - d && y < o.box[3] + d && !(o.door?.v <= v) && [[0, 0], [d, d], [d, -d], [-d, d], [-d, -d]].some(q => around(o.rings, x + q[0], y + q[1]))) o.door = { v, a }; }
  const homes = new Map(); for (const o of outlines) put(homes, cell(o.x, o.y, 100), o.h); const usualHere = b => { const i = Math.floor(b.x / (100 * s)), j = Math.floor(b.y / (100 * s)), l = []; for (let p = i - 1; p <= i + 1; p++) for (let q = j - 1; q <= j + 1; q++) l.push(...homes.get(p * 65536 + q) || []); return l.sort((p, q) => p - q)[l.length >> 1] || 10; };

  const places = [], byId = new Map(); for (const [id, hs] of heads) {
    const b = hs[0], t = b.t, h = tall.get(id) || 0, yard = yards.includes(b); if (!h && !yard) continue; const address = addressOf(t) || hs.find(o => o.door)?.door.a || '';
    if (!(signed(t) || t.heritage || t['3dmr'] || WORTH[t.tourism] || /church|castle|palace|gate|monument/.test(b.sort || ''))) { if (address) doors[id] = address; continue; }
    let ring = (yard ? hs : loose.includes(b) ? kin.get(id) : kin.get(id).filter(o => !o.part || o === b)).map(o => o.rings[0]); if (ring.length > 1) ring = regions(ring.map(r => [r]), [], tolOf(s))?.map(q => q[0]) || ring;
    const p = entry(id, t, b.sort || sightKind(t, b.kind), ring, h, h > 20 ? h / usualHere(b) : 1, lay.placement, s); p.address ||= address; if (hs.some(o => o.ruin)) p.ruin = true; const y = within.get(b) || hs.map(o => within.get(o)).find(Boolean); p.within = y ? whole(y).id : ''; places.push(p); byId.set(id, p);
  }
  // a castle is as high as the highest thing in it; one without any building on the piece is no place
  for (const p of places) for (let q = byId.get(p.within), n = 0; q && n < 5; q = byId.get(q.within), n++) if (p.h > q.h) q.h = p.h;
  for (const o of spans) if (!byId.has(o.id) && meets(o, { box: B }, 0)) { const p = entry(o.id, o.t, 'bridge', [o.rings[0]], 0, 1, lay.placement, s); places.push(p); byId.set(o.id, p); }
  const shown = places.filter(p => p.h || p.kind === 'bridge'), there = new Set(shown.map(p => p.id)); for (const p of shown) if (!there.has(p.within)) p.within = '';
  const fort = b => { let out = ''; for (let w = whole(b), n = 0; w && n < 5; w = within.get(w), n++) if (w.sort === 'castle') return 'castle'; else if (w.sort === 'palace') out = 'palace'; return out; };
  return { whole, fort, places: shown.sort((a, b) => b.fame - a.fame), doors, members };
}

/** How far a point is from the walls of some rings, up to `most`. */
const gap = (rings, x, y, most) => { let best = most; for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[j], dx = r[i][0] - a[0], dy = r[i][1] - a[1], u = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1); best = Math.min(best, Math.hypot(a[0] + u * dx - x, a[1] + u * dy - y)); } return best; };
/** The whole building at a point in mm on the piece, as in `places` but also when it has no name; null where nothing stands. Who clicks on a wall hits the edge of the outline, so the nearest one within `reach` mm counts as well. */
export function placeAt(result, x, y, reach = 0.15) {
  let top = null, d = reach; for (const b of result.buildings) if ((!top || b.h > top.h) && around(b.rings, x, y)) top = b;
  if (!top) { const p = result.places.find(p => p.kind === 'bridge' && around(p.ring, x, y)); if (p) return p; for (const b of result.buildings) { const v = gap(b.rings, x, y, d); if (v < d) { d = v; top = b; } } if (!top) return null; }
  const known = result.places.find(p => p.id === top.of); if (known) return known;
  const own = result.buildings.filter(b => b.of === top.of), { center, mmPerM, turn, origin } = result.map; let ring = own.map(b => b.rings[0]); if (ring.length > 1) ring = regions(ring.map(r => [r]), [], tolOf(mmPerM))?.map(q => q[0]) || ring;
  return { ...entry(top.of, {}, own.reduce((a, b) => b.area > a.area ? b : a).kind, ring, Math.max(...own.map(b => b.h)), 1, new Placement(center, mmPerM, turn, origin), mmPerM), address: result.doors[top.of] || '', ...(own.some(b => b.ruin) ? { ruin: true } : {}) };
}

/** A layout without a piece, 1 mm = 1 m, for questions about single buildings. */
const flat = (at, half) => ({ placement: new Placement(at, 1), scale: 1, box: [-half, -half, half, half] }), HEAD = '[out:json][timeout:40][maxsize:268435456];', MULTI = '["type"="multipolygon"]';
const bare = ({ x, y, ring, ...p }) => p;
/** The ids (`of`) of a place and of everything that stands in it: who marks a castle means its cathedral as well. */
export function family(places, id) { const ids = new Set([id]); for (let n = 0; n < ids.size;) { n = ids.size; for (const p of places) if (ids.has(p.within)) ids.add(p.id); } return ids; }

// What landmarks are tagged with. Nearly all have a number in Wikidata, and that alone sorts out most of a city. FAMOUS is what people travel for, SPOTS are the same things where they are only a point.
const ID = '["wikidata"]', NAME = '["name"]', SIGHTS = 'castle|fort|fortress|citadel|city_gate|tower|monument|ruins|monastery', FAMOUS = [HOUSE[0] + ID + tag('tourism', 'attraction|museum|gallery|viewpoint|alpine_hut|artwork'), HOUSE[0] + ID + tag('historic'), tag('building', 'cathedral|basilica|castle|palace|theatre|opera|opera_house|townhall|tower|monastery|triumphal_arch|stadium') + ID, tag('historic', SIGHTS + '|aqueduct|palace') + NAME + ID, tag('man_made', 'tower|communications_tower|lighthouse|obelisk') + NAME + ID, tag('man_made', 'bridge') + NAME + ID, tag('attraction', 'big_wheel') + ID, tag('tourism', 'alpine_hut') + NAME];
const KNOWN = [HOUSE[0] + ID, HOUSE[0] + tag('tourism', 'attraction|museum|viewpoint') + NAME], SPOTS = [tag('tourism', 'alpine_hut') + NAME, tag('man_made', 'tower|lighthouse|obelisk') + NAME + ID, tag('historic', SIGHTS) + NAME + ID];
const ROUND = { tower: 5, gate: 6, monument: 3, hut: 7, castle: 25, church: 10, ruins: 12 };
/**
 * The landmarks of a wide map (a city, a mountain range, up to about 100 km), best first, as entries of `places` without x, y and ring but with ringLL, and spot: true for a ruin or a tower that is only a point on the map (its ring is a circle). Two small questions: one for the tags of
 * everything that may count, and one for the outlines of the best `most`. h is only what the outline says or what is usual; loadBuildings knows the towers. null when no server helps.
 */
export async function loadSights(bounds, { signal, most = 60, known = false } = {}) {
  const box = landOf(bounds), here = boxText(box, 4) + ';', middle = [(box[1] + box[3]) / 2, (box[0] + box[2]) / 2]; if (!sightsFit(bounds)) return null;
  const set = (k, l, end = '') => `(${l.map(f => k + f + end + here).join('')})`, some = (k, n, end) => `${set(k, FAMOUS, end)}->.a;.a out tags bb ${n * 4};${set(k, KNOWN, end)}->.b;(.b; - .a;)->.b;${[['>24', 1.25], ['>14', 1], ['<15', 0.4]].map(([v, m], i) => `${k}.b(if:count_tags()${v}${i === 1 ? '&&count_tags()<25' : ''});out tags bb ${n * m};`).join('')}`;      // of all the others in a big city those with the most tags come first, like names in many languages
  const raw = await asked(`${HEAD}${some('way', 200)}${some('rel', 80, MULTI)}${set('node', SPOTS)};out 150;`, middle, signal, 5, known); if (!raw) return null; const list = [];
  for (const e of raw.elements) {
    const t = e.tags, b = e.bounds, at = b ? [(b.minlon + b.maxlon) / 2, (b.minlat + b.maxlat) / 2] : [e.lon, e.lat]; if (!t || !at.every(Number.isFinite) || t.razed === 'yes' || /underground/.test(t.location)) continue;
    const kind = sightKind(t); list.push({ e, t, kind, at, id: e.type[0] + e.id, fame: fameOf(t, kind, first(t, ['height'], 1100) / 15, b ? distM([b.minlon, b.minlat], [b.maxlon, b.maxlat]) : 50) * (b ? 1 : 0.6) });
  }
  // a tower and its town hall, or a point and an outline, are often the same thing twice
  const best = []; for (const p of list.sort((a, b) => b.fame - a.fame)) { if (best.length >= most) break; if (!best.some(q => ['wikidata', 'wikipedia', 'name'].some(k => p.t[k] && p.t[k] === q.t[k]) && distM(p.at, q.at) < 400)) best.push(p); } if (!best.length) return [];
  const ids = k => { const l = best.filter(p => p.id[0] === k[0]).map(p => p.e.id); return l.length ? `${k}(id:${l.join()});` : ''; }, near = (k, end = '') => best.filter(p => p.id[0] === 'n').map(p => `${k}${HOUSE[0]}${end}(around:15,${p.at[1].toFixed(6)},${p.at[0].toFixed(6)});`).join('');
  const geo = await asked(`${HEAD}(${ids('way')}${near('way')});out tags geom;(${ids('rel')}${near('rel', MULTI)});out geom;`, middle, signal, 2, known), drawn = new Map((geo?.elements || []).map(e => [e.type[0] + e.id, e]));
  const out = best.map(p => {
    const lay = flat(p.at, 1000), P = lay.placement, toMm = (lon, lat) => P.toMm(lon, lat), b = p.e.bounds, rings = e => shapesOf(e, toMm).map(r => r[0]); let ring = drawn.has(p.id) ? rings(drawn.get(p.id)) : [], { id, t } = p, spot = !b;
    // of a thing that is only a point, the building around it or right beside it is what people see
    if (!b) { let d = 15; for (const e of drawn.values()) if (e.tags?.building && !NEVER.has(e.tags.building) && !hidden(e.tags)) { const r = rings(e), v = !r.length ? 99 : r.some(q => around([q], 0, 0)) ? 0 : gap(r, 0, 0, 99); if (v < d) { d = v; ring = r; id = e.type[0] + e.id; t = { ...e.tags, ...p.t }; spot = false; } } }
    if (!ring.length) { const r = ROUND[p.kind] || 8, [x0, y0, x1, y1] = b ? [...toMm(b.minlon, b.minlat), ...toMm(b.maxlon, b.maxlat)] : []; ring = [b ? [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] : Array.from({ length: 16 }, (_, i) => [r * Math.cos(i * Math.PI / 8), r * Math.sin(i * Math.PI / 8)])]; }
    const m2 = ring.reduce((v, r) => v + ringArea(r), 0), kind = KINDS.has(p.kind) && p.kind !== 'castle' ? KINDS.get(p.kind) : { castle: 'castle', gate: 'castle', ruins: 'shed', monument: 'garage' }[p.kind] || 'office', high = first(t, ['height'], 1100) || first(t, ['building:levels'], 170) * 3.1, own = p.kind === 'bridge' ? 0 : high && !/church|castle|tower/.test(kind) ? high : Math.max(high, usual(kind, Math.min(m2, 6000), true));
    return { ...bare(entry(id, t, p.kind, ring, own, 1, P, 1)), fame: Math.round(p.fame * 1000) / 1000, spot };
  }).filter((p, i, l) => l.findIndex(q => q.id === p.id) === i);
  for (const p of out) { let least = Infinity; for (const q of out) if (q !== p && /castle|palace|monastery/.test(q.kind) && q.size > p.size && q.size < least && q.ringLL.some(r => around([r], ...p.at))) { least = q.size; p.within = q.id; } } return out;
}

const around200 = ([lon, lat], d = 200 / 111195, k = Math.cos(lat * Math.PI / 180)) => [lat - d, lon - d / k, lat + d, lon + d / k];
/** The building at a point of the world, or the nearest one within `reach` metres, as an entry of `places` (without x, y and ring, but with ringLL), also when it has no name; null where nothing stands or nobody answers. sure: when nobody answers it throws an error with silent: true. */
export async function buildingAt(lon, lat, { signal, reach = 3, sure = false } = {}) {
  // a wall of the building is near, or the building is so big that it is a long way around it
  const at = r => `(around:${r},${lat.toFixed(6)},${lon.toFixed(6)})`, near = k => [HOUSE[0], HOUSE[2], HOUSE[3]].map(f => `${k}${f}${at(45)};${k}${f}${at(300)}(if:length()>280);`).join('');
  const raw = await asked(`${HEAD}(${near('way')}way${HOUSE[1]}${at(120)};way${YARD}${at(400)};way${SPAN}${at(300)};node${tag('addr:housenumber')}${at(60)};);out tags geom qt;(${near('rel' + MULTI)}rel${HOUSE[1]}${MULTI}${at(120)};rel${YARD}${MULTI}${at(400)};);out geom qt;`, [lon, lat], signal) || await spare([around200([lon, lat])], signal); if (!raw && sure) throw Object.assign(new Error('The map server does not answer right now.'), { silent: true });
  const p = raw && placeAt(read(raw, flat([lon, lat], 700)), 0, 0, Math.min(reach, 40)); return p ? bare(p) : null;
}

/**
 * Raw data, in the form of loadDetail, of only these buildings with all their parts: entries of `places`, of loadSights or buildingAt, or {id, at: [lon, lat]}.
 * For wide maps, where a few landmarks need their full shape and not the thousands of houses around them. null when no server helps.
 * known: nobody is asked, what the last answers have of them will do.
 */
export async function loadBuildings(list, { signal, known = false } = {}) {
  const want = list.filter(p => /^([wrn]\d+|o[\w-]+)$/.test(p?.id)).map(p => { const at = p.at || [p.lon, p.lat], k = Math.cos(at[1] * Math.PI / 180), box = l => [Math.min(...l.map(q => q[1])), Math.min(...l.map(q => q[0])), Math.max(...l.map(q => q[1])), Math.max(...l.map(q => q[0]))], d = (p.size || 150) / 111195, b = p.ringLL?.length ? box(p.ringLL.flat()) : [at[1] - d, at[0] - d / k, at[1] + d, at[0] + d / k]; return { id: p.id, at, b, sure: !!p.ringLL?.length }; }).filter(p => p.b.every(Number.isFinite)); if (!want.length) return { elements: [] };
  const seek = () => { const ids = k => { const l = want.filter(p => p.id[0] === k[0]).map(p => p.id.slice(1)); return l.length ? `${k}(id:${l.join()});` : ''; }, round = k => want.map(({ b: [s, w, n, e] }) => { const at = boxText([s - 5e-5, w - 8e-5, n + 5e-5, e + 8e-5], 5) + ';'; return k + HOUSE[0] + at + k + HOUSE[1] + at; }).join(''); return asked(`${HEAD}(${ids('node')}${ids('way')}${round('way')});out tags geom qt;(${ids('rel')}${round('rel' + MULTI)});out geom qt;`, want[0].at, signal, 3); };
  const own = want.filter(p => p.id[0] === 'o'), far = l => spare(l.map(p => p.b), signal); let raw = known ? { elements: [...new Map([...said.values()].flatMap(v => v.elements).filter(e => e.geometry || e.members?.some(m => m.geometry)).map(e => [e.type + e.id, e])).values()].sort((a, b) => a.id - b.id) } : own.length < want.length ? await seek() : null; if (!raw) raw = await far(want); else if (own.length && !known) raw = { ...raw, elements: [...raw.elements, ...((await far(own))?.elements || []).filter(e => e.type === 'overture')] }; if (!raw) return null;
  // of a bare position nobody knew how big the building is: when it reaches beyond the first guess, its other parts are asked for as well
  let more = false; if (!known) for (const p of want) if (!p.sure) { const e = raw.elements.find(q => q.type[0] + q.id === p.id), l = e && [e.geometry || [], ...(e.members || []).map(m => m.geometry || [])].flat().filter(Boolean); if (!l?.length) continue; const b = l.reduce((v, q) => [Math.min(v[0], q.lat), Math.min(v[1], q.lon), Math.max(v[2], q.lat), Math.max(v[3], q.lon)], [90, 180, -90, -180]); if (b[0] < p.b[0] || b[1] < p.b[1] || b[2] > p.b[2] || b[3] > p.b[3]) more = true; p.b = b; p.sure = true; }
  if (more) raw = raw.from === 'overture' ? await far(want) || raw : await seek() || raw;
  const lay = flat(want[0].at, 1e5), all = read(raw, lay), { members, places } = all, keep = new Set(), take = id => { if (!members.has(id)) for (const [k, m] of members) if (m.has(id)) id = k; if (keep.has(id)) return; keep.add(id); for (const m of members.get(id) || []) keep.add(m); for (const p of places) if (p.within === id) take(p.id); }; for (const p of want) { const there = members.has(p.id) || [...members.values()].some(m => m.has(p.id)); take(there ? p.id : placeAt(all, ...lay.placement.toMm(...p.at), 3)?.id); }      // numbers change now and then, the place stays
  for (const e of raw.elements) if (e.type === 'relation' && keep.has('r' + e.id)) for (const m of e.members || []) if (m.type === 'way') keep.add('w' + m.ref); return { ...raw, elements: raw.elements.filter(e => keep.has(e.type[0] + e.id)) };
}

// ---------------------------------------------------------------- the ground close up

/** Usual widths in metres of what is drawn as a line. */
const WIDE = { motorway: 11, trunk: 9, primary: 8, secondary: 7.5, tertiary: 7, residential: 5.5, unclassified: 5.5, road: 5.5, living_street: 5, service: 3.5, busway: 3.5, raceway: 8, track: 2.8, pedestrian: 4.5, footway: 2, path: 1.3, cycleway: 2, bridleway: 1.6, platform: 2.5, river: 12, canal: 6, stream: 1.5, ditch: 0.9, drain: 0.9, tidal_channel: 3 };
const WALK = /^(pedestrian|footway|path|cycleway|bridleway|platform)$/, WHEELS = /^((motorway|trunk|primary|secondary|tertiary)(_link)?|residential|unclassified|road|living_street|service|busway|raceway|track)$/;
const LAWN = { landuse: /^(grass|forest|meadow|village_green|flowerbed|orchard|vineyard|allotments|cemetery|recreation_ground|plant_nursery)$/, leisure: /^(park|garden|pitch|playground|golf_course|dog_park|common)$/, natural: /^(wood|scrub|grassland|heath|shrubbery|wetland|tree_group)$/, amenity: /^grave_yard$/ };
/** Height and half of the width in metres of the usual thing of its kind. */
const THING = { fountain: [1, 1.6], monument: [3, 0.9], statue: [3, 0.6], bust: [1.8, 0.35], sculpture: [2.2, 0.7], column: [8, 0.8], obelisk: [8, 0.8], cross: [3.2, 0.7], shrine: [2.8, 0.6], stone: [1.2, 0.5], well: [1.1, 0.9], cannon: [1.2, 1], tomb: [1, 0.9], bench: [0.8, 0.9], table: [0.8, 0.9], lamp: [5, 0.12], bollard: [0.8, 0.12], flagpole: [8, 0.08], clock: [3.5, 0.3], basket: [1, 0.25], post_box: [1.3, 0.3], phone: [2.3, 0.5], tap: [1, 0.2], pillar: [3.2, 0.7], cabinet: [1.4, 0.5] };
const NAMED = Object.entries({ table: 'amenity=table leisure=picnic_table', fountain: 'amenity=fountain historic=fountain artwork_type=fountain', column: 'memorial=column artwork_type=column man_made=column', obelisk: 'memorial=obelisk man_made=obelisk artwork_type=obelisk', bust: 'memorial=bust artwork_type=bust', statue: 'memorial=statue artwork_type=statue', cross: 'historic=wayside_cross man_made=cross memorial=cross', shrine: 'historic=wayside_shrine', sculpture: 'artwork_type=sculpture memorial=sculpture artwork_type=installation', stone: 'memorial=stone memorial=stele artwork_type=stone artwork_type=stele historic=stone historic=boundary_stone historic=milestone natural=stone natural=rock', cannon: 'historic=cannon', tomb: 'historic=tomb', well: 'man_made=water_well historic=well amenity=well', monument: 'historic=monument historic=memorial artwork_type=architecture', bench: 'amenity=bench', lamp: 'highway=street_lamp', bollard: 'barrier=bollard', flagpole: 'man_made=flagpole', clock: 'amenity=clock', basket: 'amenity=waste_basket', post_box: 'amenity=post_box', phone: 'amenity=telephone', tap: 'amenity=drinking_water man_made=water_tap', pillar: 'advertising=column', cabinet: 'man_made=street_cabinet', Sculpture: 'tourism=artwork' }).flatMap(([kind, s]) => s.split(' ').map(w => [...w.split('='), kind.toLowerCase()]));      // the first that fits counts
const IN_WATER = /^(statue|bust|sculpture|column|obelisk|cross|monument)$/;
/** What stands there, '' when it is flat, hangs on a wall or lies under a roof. */
const thingOf = t => /^(plaque|stolperstein|bench|plate|blue_plaque|ghost_bike)$/.test(t.memorial) || /^(mural|mosaic|graffiti|relief|painting|street_art|tilework|azulejo)$/.test(t.artwork_type) || /wall|building|ceiling|roof/.test(`${t.support} ${t.lamp_mount} ${t.location}`) || t.indoor === 'yes' || metres(t.level) || /^-/.test(t.level) ? '' : NAMED.find(([k, v]) => t[k] === v)?.[2] || '';
const BARS = { wall: [2, 0.4], retaining_wall: [1.5, 0.5], city_wall: [7, 1.8], castle_wall: [6, 1.5], jersey_barrier: [0.9, 0.5], fence: [1.5, 0.1], railing: [1.1, 0.1], handrail: [1, 0.1], guard_rail: [0.8, 0.2], cable_barrier: [0.8, 0.1], chain: [0.8, 0.1], gate: [1.5, 0.1], hedge: [1.5, 0.9] };

/** The part of a ring in a box; where it leaves the box it runs along the edge. */
function cropped(r, [x0, y0, x1, y1]) {
  for (const [k, at, up] of [[0, x0, 1], [0, x1, -1], [1, y0, 1], [1, y1, -1]]) {
    if (r.every(p => (p[k] - at) * up >= 0)) continue; const out = []; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[j], b = r[i], p = (a[k] - at) * up, q = (b[k] - at) * up; if (p < 0 !== q < 0) { const u = p / (p - q), c = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]; c[k] = at; out.push(c); } if (q >= 0) out.push(b); } r = out; if (r.length < 3) return null;
  }
  return r;
}
/** The pieces of a line that lie where `there` says so, tried every `step` mm; a bit counts when its middle or one of its ends does. */
function piecesOf(l, step, there) {
  const out = []; let run = null, a = l[0], on = there(...a); for (let i = 1; i < l.length; i++) {
    const [u, v] = l[i - 1], [x, y] = l[i], n = Math.max(1, Math.ceil(Math.hypot(x - u, y - v) / step)); for (let k = 1; k <= n; k++) {
      const b = k === n ? l[i] : [u + (x - u) * k / n, v + (y - v) * k / n], next = there(...b); if (on || next || there((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) { run ||= [a]; if (k > 1 && run.length > 1) run.pop(); run.push(b); } else if (run) { out.push(run); run = null; } a = b; on = next;
    }
  }
  if (run) out.push(run); return out;
}
/** How far a point is from the line through two others. */
const off = (p, a, b) => Math.abs(side(a, b, p)) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1);
/** A long band taken apart at its bends: [[a, b, c, d], ...] with a-b on one edge and c-d on the other; null when it is no band. */
function band(ring, tol) {
  // corners that are hardly bent are where somebody has tied a path to it
  const r = ring.slice(); for (;;) { let k = -1, low = tol; for (let i = 0; i < r.length; i++) { const v = off(r[i], r[(i || r.length) - 1], r[(i + 1) % r.length]); if (v < low) { low = v; k = i; } } if (k < 0 || r.length < 5) break; r.splice(k, 1); }
  const n = r.length, m = n / 2 - 1, d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), all = ringArea(r); let best = null, least = Infinity; if (n < 6 || n % 2 || n > 60) return null;
  for (let i = 0; i < n; i++) {
    const at = j => r[(i + j) % n], ends = Array.from({ length: m + 1 }, (_, j) => d(at(j), at(n - 1 - j))), wide = Math.max(...ends); if (wide >= least || wide > Math.min(...ends) * 2) continue;
    const quads = Array.from({ length: m }, (_, j) => [at(j), at(j + 1), at(n - 2 - j), at(n - 1 - j)]), sizes = quads.map(ringArea); if (sizes.every(v => v > 0) && Math.abs(sizes.reduce((v, a) => v + a, 0) - all) < all * 0.02 && quads.reduce((v, q) => v + d(q[0], q[1]), 0) > wide * 2) { best = quads; least = wide; }
  }
  return best;
}
/** Which way it is uphill from the first to the last point: 1, -1, or 0 when nobody wrote it down. */
const uphill = t => t.incline === 'up' || /^\s*\+?\s*\d/.test(t.incline) ? 1 : t.incline === 'down' || /^\s*-\s*\d/.test(t.incline) ? -1 : 0;

/**
 * Raw answer -> what lies and stands on the ground, for a map of one building or a small quarter. null when the box was too big to ask for it (longer side above 900 m).
 *   steps rail road walk bridge pool water green: each lies on top of those after it. A flat list of rings in mm like everywhere here (outer counter-clockwise, holes clockwise), for K.section, which unites those that overlap.
 *     Lawns and ponds in a square or a car park are already cut out of it. Lines have the width of their tag or the usual one, but at least `least` mm; where an area is drawn as well, the line is left out.
 *   steps [{ring, dir, n, sure}]: one per straight flight (a bent one is taken apart); dir: uphill, degrees counter-clockwise from +x on the piece; n steps; sure: false when nobody wrote down which end is the upper one
 *   wall, hedge [{kind, line, h, w}] and fence [{kind, line, h}]: mm, h and w in metres; kind as in BARS; a closed one ends at its first point; rings: its footprint, when it is drawn as an area
 *   things [{x, y, kind, h, r, dir, ring}]: h and r (half of the width) in metres, dir: which way it looks, or null; ring in mm or null. kind: see THING
 * Not in here: seas, big rivers and woods with a hundred parts, whatever is under the ground, and what stands inside a building.
 */
export function readGround(raw, lay, { least = 0 } = {}) {
  if (!raw?.ground) return null; const s = lay.scale, B = lay.box, box = [B[0] - 2, B[1] - 2, B[2] + 2, B[3] + 2], toMm = (lon, lat) => lay.placement.toMm(lon, lat), tol = tolOf(s), A = { road: [], walk: [], bridge: [], pool: [], water: [], green: [], steps: [] }, L = { road: [], walk: [], rail: [], bridge: [], water: [], steps: [] }, out = { steps: [], rail: [], road: [], walk: [], bridge: [], pool: [], water: [], green: [], wall: [], fence: [], hedge: [], things: [] }, homes = [], spots = [];
  const near = (x, y) => x > box[0] && x < box[2] && y > box[1] && y < box[3], touches = b => b[2] > box[0] && b[0] < box[2] && b[3] > box[1] && b[1] < box[3], holds = (a, x, y) => x > a.box[0] && x < a.box[2] && y > a.box[1] && y < a.box[3] && around(a.rings, x, y);
  // cut to the box before anything else: a wood may have thousands of corners
  const area = (list, e, t) => { const { outer, inner } = loopsOf(e, toMm); if (!outer.length || !touches(boxOf(outer))) return; const crop = l => l.map(r => cropped(r, box)).filter(Boolean), sum = l => l.reduce((v, r) => v + Math.abs(ringArea(r)), 0), size = sum(outer) - sum(inner); for (const rings of shaped(crop(outer), crop(inner), tol)) list.push({ t, rings, box: boxOf(rings), size }); };
  const line = (list, e, t, wide, more) => { const l = (e.geometry || []).filter(p => Number.isFinite(p?.lat) && Number.isFinite(p?.lon)).map(p => toMm(p.lon, p.lat)); if (l.length > 1 && touches(boxOf([l]))) list.push({ t, l, wide, ...more }); };
  for (const e of raw.elements) try {
    const t = e?.tags; if (!t || t.natural === 'tree' || t.natural === 'tree_row') continue; const rel = e.type === 'relation', g = e.geometry, shut = rel || g?.length > 3 && g[0]?.lat === g.at(-1)?.lat && g[0]?.lon === g.at(-1)?.lon, flat = shut && (rel || t.area === 'yes'), under = t.tunnel && !/^(no|building_passage)$/.test(t.tunnel) || t.layer < 0 && !t.waterway && !t.natural || /^-/.test(t.level) || t.indoor === 'yes' || /underground|indoor/.test(t.location);
    if (under) continue; if (e.type === 'node') { const kind = thingOf(t), [x, y] = toMm(e.lon, e.lat); if (kind && near(x, y)) spots.push({ x, y, kind, t, ll: e }); continue; }
    if (solid(t)) { if (t.building && !hidden(t)) { if (rel) area(homes, e, t); else { const r = g.filter(Boolean).map(p => toMm(p.lon, p.lat)), b = boxOf([r]); if (touches(b)) homes.push({ rings: [r], box: b }); } } continue; }
    const way = t.highway, ground = t['area:highway'], bar = t.barrier || (/^citywalls$/.test(t.historic) ? 'city_wall' : ''), kind = thingOf(t), tagged = first(t, ['width', 'est_width'], 80);
    if (kind && shut) { const list = []; area(list, e, t); for (const a of list) { const [x, y] = middle([a.rings[0]]); if (near(x, y)) spots.push({ x, y, kind, t, ll: rel ? null : g[0], ring: a.rings[0] }); if (kind === 'fountain' && t.natural !== 'water') A.water.push(a); } if (!t.natural && !t.leisure) continue; }
    if (BARS[bar]) {
      const [h, w] = BARS[t.wall === 'castle_wall' ? 'castle_wall' : bar], to = out[/wall|jersey/.test(bar) ? 'wall' : bar === 'hedge' ? 'hedge' : 'fence'], high = first(t, ['height'], 60) || h, list = [], lines = []; if (flat) area(list, e, t); else line(lines, e, t);
      const sort = t.wall === 'castle_wall' ? 'castle_wall' : bar; for (const a of list) to.push({ kind: sort, line: [...a.rings[0], a.rings[0][0]], h: high, w: tagged || w, rings: a.rings }); for (const { l } of lines) for (const p of piecesOf(l, Math.max(0.5, 3 * s), near)) to.push(to === out.fence ? { kind: sort, line: p, h: high } : { kind: sort, line: p, h: high, w: tagged && tagged < 12 ? tagged : w }); continue;
    }
    if (t.leisure === 'swimming_pool') { if (shut) area(A.pool, e, t); continue; } if (t.natural === 'water' || /^(basin|reservoir)$/.test(t.landuse) || /^(riverbank|dock)$/.test(t.waterway)) { if (shut) area(A.water, e, t); continue; }
    if (t.waterway) { if (WIDE[t.waterway] && !rel) line(L.water, e, t, tagged || WIDE[t.waterway]); continue; } if (t.man_made === 'bridge') { if (shut) area(A.bridge, e, t); continue; }
    if (ground) { if (shut) { if (ground === 'steps') area(A.steps, e, t); else if (WALK.test(ground) || /^(traffic_island|bus_stop)$/.test(ground)) area(A.walk, e, t); else if (WHEELS.test(ground) || /parking/.test(ground)) area(A.road, e, t); } continue; }
    if (way === 'steps') { if (flat) area(A.steps, e, t); else line(L.steps, e, t, tagged || 2); continue; }
    if (WALK.test(way) || t.railway === 'platform' || t.public_transport === 'platform' || t.man_made === 'pier' || t.place === 'square') { if (flat || shut && !way) area(A.walk, e, t); else if (!rel && ![t.footway, t.path, t.cycleway].includes('crossing') && t.place !== 'square') line(L.walk, e, t, tagged || WIDE[way] || 2.5); if (!flat && t.bridge && t.bridge !== 'no') line(L.bridge, e, t, (tagged || WIDE[way] || 2.5) + 0.8); continue; }
    if (WHEELS.test(way)) { const lanes = first(t, ['lanes'], 12), base = WIDE[way] || 4.5, w = tagged > 1.5 ? tagged : lanes ? lanes * 3 + (lanes > 1 ? 0.5 : 0) : base * (t.oneway === 'yes' && !/motorway|link/.test(way) ? 0.7 : 1); if (flat) area(A.road, e, t); else { line(L.road, e, t, w, { back: way === 'service' }); if (t.bridge && t.bridge !== 'no') line(L.bridge, e, t, w + 1.2); } continue; }
    if (t.amenity === 'parking') { if (shut && !/underground|multi-storey|rooftop|sheds|carports/.test(t.parking)) area(A.road, e, t); continue; }
    if (/^(rail|tram|light_rail|subway|narrow_gauge|funicular|monorail)$/.test(t.railway) && !rel) { const gauge = clamp(first(t, ['gauge'], 2000) / 1000 || 1.435, 0.5, 1.7), w = t.railway === 'tram' ? gauge + 0.4 : gauge * 1.8; line(L.rail, e, t, w); if (t.bridge && t.bridge !== 'no') line(L.bridge, e, t, w + 1.5); continue; }
    if (shut && Object.entries(LAWN).some(([k, re]) => re.test(t[k]))) area(A.green, e, t);
  } catch { /* one broken entry must not cost the others */ }

  // the smaller one lies on top: a flower bed in the square, but the playground path in the park
  const soft = [...A.green, ...A.water, ...A.pool]; for (const k of ['road', 'walk']) for (const a of A[k]) { const in_ = soft.filter(g => g.size < a.size * 0.8 && g.box[0] < a.box[2] && g.box[2] > a.box[0] && g.box[1] < a.box[3] && g.box[3] > a.box[1]); a.left = in_.length && regions([a.rings], in_.map(g => g.rings), tol)?.map(clean).filter(Boolean).flat() || a.rings; }
  for (const k of ['road', 'walk', 'bridge', 'pool', 'water', 'green']) for (const a of A[k]) out[k].push(...a.left || a.rings);
  // a line only where no area of its kind is drawn; a delivery road across a square is only an idea of the people with sat navs
  const drawn = { rail: [], road: A.road, walk: A.walk, bridge: A.bridge, water: A.water }; for (const k in drawn) for (const q of L[k]) { const on = q.back ? [...A.road, ...A.walk] : drawn[k], hit = on.filter(a => a.box[0] < box[2]); for (const l of piecesOf(q.l, Math.max(0.5, 3 * s), (x, y) => near(x, y) && !hit.some(a => holds(a, x, y)))) pen([l], Math.max(q.wide * s, least), out[k]); }

  // ---- steps
  const angle = (a, b) => (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI + 360) % 360, treads = (t, m) => Math.round(first(t, ['step_count'], 2000)) || Math.max(2, Math.round(m / 0.33)), used = new Set(), half = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], ahead = (l, a, b) => Math.sign((l.at(-1)[0] - l[0][0]) * (b[0] - a[0]) + (l.at(-1)[1] - l[0][1]) * (b[1] - a[1]));
  for (const a of A.steps) {
    // the way up is in the line that somebody has drawn across them
    const r = a.rings[0], mine = []; for (const q of L.steps) { let on = 0, n = 0; for (let i = 1; i < q.l.length; i++) for (let k = 0; k < 6; k++) { const u = (k + 0.5) / 6; n++; if (holds(a, q.l[i - 1][0] + (q.l[i][0] - q.l[i - 1][0]) * u, q.l[i - 1][1] + (q.l[i][1] - q.l[i - 1][1]) * u)) on++; } if (on > n * 0.4) { used.add(q); mine.push({ ...q, up: uphill(q.t), at: q.l.length > 2 ? q.l[q.l.length >> 1] : half(...q.l), on: on / n }); } }
    const parts = band(r, 0.25 * s), wide = parts ? parts.reduce((v, q) => v + Math.hypot(q[1][0] - q[2][0], q[1][1] - q[2][1]), 0) / parts.length : 0;
    if (parts && !mine.some(q => long(q.l) > wide * 2)) {
      // a terrace with steps all along its edge: every straight bit of it goes up to the same side
      const ups = parts.map(p => { const q = mine.find(q => q.up && (around([p], ...q.at) || gap([p], ...q.at, wide) < wide * 0.5)); return q ? q.up * ahead(q.l, half(p[0], p[1]), half(p[2], p[3])) : 0; }), all = Math.sign(ups.reduce((v, u) => v + u, 0)); parts.forEach((p, i) => { const up = ups[i] || all, run = [p[1][0] - p[0][0] + p[2][0] - p[3][0], p[1][1] - p[0][1] + p[2][1] - p[3][1]]; out.steps.push({ ring: p, dir: (angle([0, 0], run) + (up < 0 ? 270 : 90)) % 360, n: treads({ ...mine[0]?.t, ...a.t }, wide / s), sure: !!up }); }); continue;
    }
    const best = mine.sort((p, q) => q.on - p.on)[0]; if (best) { const up = best.up || uphill(a.t); out.steps.push({ ring: r, dir: (angle(best.l[0], best.l.at(-1)) + (up < 0 ? 180 : 0)) % 360, n: treads({ ...best.t, ...a.t }, long(best.l) / s), sure: !!up }); continue; }
    let axis = 0, short = Infinity; for (let i = 0; i < r.length; i++) { const d = angle(r[i], r[(i + 1) % r.length]) * Math.PI / 180, w = far(r, -Math.sin(d), Math.cos(d)), l = far(r, Math.cos(d), Math.sin(d)); if (w <= l && w < short) { short = w; axis = (d * 180 / Math.PI + 90) % 360; } } out.steps.push({ ring: r, dir: axis, n: treads(a.t, short / s), sure: false });
  }
  for (const q of L.steps) {
    if (used.has(q)) continue; const up = uphill(q.t), all = long(q.l), n = treads(q.t, all / s), w = Math.max(q.wide * s, least) / 2, runs = []; for (let i = 1; i < q.l.length; i++) { const a = q.l[i - 1], b = q.l[i], last = runs.at(-1); if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-6) continue; if (last && Math.abs((angle(...last) - angle(a, b) + 540) % 360 - 180) < 15) last[1] = b; else runs.push([a, b]); }
    for (const [a, b] of runs) { const d = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / d * w, ny = (b[0] - a[0]) / d * w; if (!near((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) continue; out.steps.push({ ring: [[a[0] - nx, a[1] - ny], [b[0] - nx, b[1] - ny], [b[0] + nx, b[1] + ny], [a[0] + nx, a[1] + ny]], dir: (angle(a, b) + (up < 0 ? 180 : 0)) % 360, n: Math.max(1, Math.round(n * d / all)), sure: !!up }); }
  }

  // ---- things: once each, and not those in a house
  for (const { x, y, kind, t, ll, ring = null } of spots.sort((a, b) => !!b.ring - !!a.ring)) {
    if (homes.some(h => holds(h, x, y)) || !ring && out.things.some(q => q.ring && (q.kind === kind || !/bench|lamp|basket|bollard/.test(kind) && !(q.kind === 'fountain' && IN_WATER.test(kind))) && around([q.ring], x, y) || q.kind === kind && Math.hypot(q.x - x, q.y - y) < 0.7 * s)) continue;
    const [h, r] = THING[kind], d = bearing(t.direction), dir = d === null || !ll ? null : headingOn(toMm, ll, d), high = first(t, ['height'], 120) || (ring && kind === 'monument' ? 4 : h); out.things.push({ x, y, kind, h: high, r: ring ? Math.sqrt(ringArea(ring) / Math.PI) / s : first(t, ['diameter', 'width'], 40) / 2 || r * (high > h ? Math.sqrt(high / h) : 1), dir, ring });
  }
  return out;
}

/** What stays of an outline that has parts: nothing, the whole of it, or the pieces between them. */
function rest(o, s) {
  let ground = o.over.filter(p => p.min < o.min + 2.5); const [low, every] = covered(o, ground, o.over);
  if (low > 0.5) ground = o.over.filter(p => p.min < o.min + 6.6); if (low >= MOSTLY || low > 0.5 && covered(o, ground)[0] >= MOSTLY) return [];      // a wing that starts one or two floors up is a passage, there is nothing under it
  // the height of a house is often that of its tower. Then the floors, or else the lowest of the big parts, say how high the rest is.
  const main = ground.filter(p => p.m2 > o.m2 * 0.1 && p.h < p.w * 3), top = Math.max(...o.over.map(p => p.h)), tower = o.H && Math.abs(top - o.H) < 1.5 && !(o.shape && o.shape !== 'flat') && !o.R && o.over.some(p => p.h > top - 1 && p.m2 < o.m2 * 0.4 && p.h > p.w * 2.2);
  if (tower || !o.known) { const h = tower && o.L ? o.L * 3.1 : main.length ? Math.min(...main.map(p => p.walls)) : tower ? Math.min(o.h * 0.6, usual(o.kind, o.m2, o.tight)) : o.h; o.h = Math.max(h, o.min + 2.5); o.walls = Math.min(o.walls, o.h); o.top = Math.min(o.top, (o.h - o.min) * 0.6); o.known = !!(tower && o.L); }
  // a base that carries the upper parts ends where they begin, and is flat
  const from = Math.min(...o.over.filter(p => !ground.includes(p) && p.m2 > o.m2 * 0.1).map(p => p.min)); if (from <= o.h + 1.5 && (every - low > 0.4 || from > o.h - 1.5)) { o.h = o.walls = from; o.shape = 'flat'; o.top = 0; }
  const level = o.shape && o.shape !== 'flat' ? o.walls : o.h, cut = [];
  for (const p of ground) { const under = p.h <= level + 0.3; if (under && p.m2 < 4) { p.gone = p.up === o; continue; } if (under || p.m2 > o.m2 * 0.08 && p.walls < o.h - 0.5) cut.push(p); }
  if (!cut.length) return [o];
  const pieces = regions([o.rings], cut.map(p => snapped(p.rings, o.rings, 0.3 * s)), tolOf(s)); if (!pieces) { o.h = Math.min(o.h, ...cut.map(p => p.h)); return [o]; }
  // what is narrower than a metre lies between two outlines that were meant to touch, and a piece that is mostly under a part is replaced like a whole outline
  return pieces.map(clean).filter(Boolean).map(rings => { const area = rings.reduce((v, r) => v + ringArea(r), 0), round = rings.reduce((v, r) => v + long([...r, r[0]]), 0); return area < Math.max(LEAST, clamp(o.m2 * 0.01, 6, 25) * s * s) || 2 * area / round < s ? null : { ...o, all: o, rings, area, ...placeOf(rings) }; }).filter(q => q && covered(q, ground)[0] < MOSTLY);
}

/** What carries a part that starts high up: the share of it that stands on something and how high that is, a neighbour that it leans on, and the next thing below. */
function carried(p, others, s) {
  const px = clamp(Math.max(p.box[2] - p.box[0], p.box[3] - p.box[1]) / 40, 0.05 * s, 0.4 * s), x0 = p.box[0] - 3 * px, y0 = p.box[1] - 3 * px, W = Math.ceil((p.box[2] - x0) / px) + 3, H = Math.ceil((p.box[3] - y0) / px) + 3, draw = b => { const m = new Uint8Array(W * H); fill(m, W, H, b.rings.map(r => r.map(q => [(q[0] - x0) / px, (q[1] - y0) / px]))); return m; };
  const own = draw(p), rim = own.slice(), stands = new Uint8Array(W * H); let n = 0, edge = 0, lean = 0, on = 0, floor = 0, below = 0, by = null, touch = 0; for (const v of own) n += v;
  for (let k = 2; k < 4; k++) for (let i = W; i < W * (H - 1); i++) if (!rim[i] && [i - 1, i + 1, i - W, i + W].some(j => rim[j] && rim[j] < k)) { rim[i] = k; edge++; }
  for (const b of others) {
    if (b.min > p.min - 0.1 && !(b.h > p.min + 1 && b.min < p.min + 0.5)) continue; const m = draw(b); let a = 0, r = 0; for (let i = 0; i < m.length; i++) if (m[i]) if (own[i]) a++; else if (rim[i]) r++;
    if (b.h > p.min + 1) { lean += r; if (r + a > touch) { touch = r + a; by = b; } } if (b.min > p.min - 0.1) continue; if (b.h < p.min - 1) { if (a > n * 0.5) below = Math.max(below, b.walls); continue; }
    if (a > n * 0.15) floor = Math.max(floor, b.walls); for (let i = 0; i < m.length; i++) if (m[i] && own[i]) stands[i] = 1;
  }
  for (const v of stands) on += v; return { on: n ? on / n : 0, floor, lean: lean > edge * 0.1 ? by : null, below };
}
/** The spot in the wall of a neighbour from which a part that hangs beside it can be carried by a slope of 45 degrees; null when that would end below the ground. */
function held(p, by, s) {
  const fits = q => p.rings[0].every(c => Math.hypot(c[0] - q[0], c[1] - q[1]) < p.min * s * 0.8) ? q : null; if (around(by.rings, p.x, p.y)) return fits([p.x, p.y]); let best = Infinity, at = null; for (const r of by.rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[j], dx = r[i][0] - a[0], dy = r[i][1] - a[1], u = clamp(((p.x - a[0]) * dx + (p.y - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1), q = [a[0] + u * dx, a[1] + u * dy], d = Math.hypot(q[0] - p.x, q[1] - p.y); if (d < best) { best = d; at = q; } }
  const k = 0.35 * s / (best || 1), q = [at[0] + (at[0] - p.x) * k, at[1] + (at[1] - p.y) * k]; return fits(around(by.rings, ...q) ? q : at);
}
/**
 * A part may start high up: a spire on a roof, a turret at the corner of a tower, rooms over a passage. But often it only seems to, because nobody
 * drew what is under it. Nothing can hang in the air in a print, so such a part reaches down to the next thing below or to the ground, and one that
 * stands on a roof reaches down into it.
 */
function settle(list, s) {
  const grid = new Map(), air = new Map(), c = CELL * s, cells = b => { const out = []; for (let i = Math.floor((b.box[0] - s) / c); i <= Math.floor((b.box[2] + s) / c); i++) for (let j = Math.floor((b.box[1] - s) / c); j <= Math.floor((b.box[3] + s) / c); j++) out.push(i * 65536 + j); return out; }, lay = b => { for (const k of cells(b)) put(grid, k, b); };
  const look = p => carried(p, new Set(cells(p).flatMap(k => grid.get(k) || []).filter(b => b.box[0] < p.box[2] + s && b.box[2] > p.box[0] - s && b.box[1] < p.box[3] + s && b.box[3] > p.box[1] - s)), s), stand = (p, r) => { if (r.on < 0.2) return false; p.min = Math.min(p.min, r.floor || p.min); if (r.on < 0.85 && r.lean) p.lean = held(p, r.lean, s); lay(p); return true; };
  for (const b of list) if (b.part && b.min > 2.5 && b.kind !== 'canopy') put(air, b.up || b, b); else lay(b);
  for (const [u, parts] of air) {
    let loose = parts.sort((p, q) => p.min - q.min).filter(p => !stand(p, look(p))); const many = !u.part && loose.reduce((v, p) => v + p.area, 0) > u.area * 0.35;
    while (loose.length) { const n = loose.length; loose = loose.filter(p => { const r = look(p); if (stand(p, r)) return false; if (many || !r.lean) return true; p.lean = held(p, r.lean, s); lay(p); return false; }); if (loose.length === n) { const p = loose.shift(); p.min = look(p).below || (u.part ? 0 : u.min); lay(p); } }
  }
}
