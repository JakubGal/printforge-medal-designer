// All map data comes straight from free public services; there is no server of our own.
//   heights   Mapterhorn (lidar where countries publish it), else the AWS terrain tiles
//   map       OpenFreeMap vector tiles, made from OpenStreetMap
//   search    Photon      paths   Valhalla run by OpenStreetMap Germany, else BRouter, else OSRM
import { lonToX, latToY, lonIn, metresPerWorld, distM, decodeLine, onward } from './geo.js';
import { readTile } from './mvt.js';
import { fill } from './raster.js';
import { plain } from './find.js';
import { MOST_WIDTH } from './design.js';

export const SOURCES = {
  demFine: (z, x, y) => `https://tiles.mapterhorn.com/${z}/${x}/${y}.webp`,
  demBasic: (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`,
  mapIndex: 'https://tiles.openfreemap.org/planet',
  photon: 'https://photon.komoot.io',
};
export const ATTRIBUTION = '© OpenStreetMap contributors (ODbL) · Overture Maps Foundation · OpenFreeMap · OpenMapTiles · Mapterhorn · AWS Terrain Tiles';

const sleep = ms => new Promise(r => setTimeout(r, ms));
export async function get(url, { tries = 3, timeout = 15000, as = 'bytes', signal, headers } = {}) {
  let err;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers, signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(timeout)]) : AbortSignal.timeout(timeout) });
      if (res.status === 404 || res.status === 204) return null;
      if (!res.ok) throw Object.assign(new Error(`${new URL(url).host} answered ${res.status}`), { busy: res.status === 429 || res.status === 503, status: res.status });
      return as === 'json' ? await res.json() : new Uint8Array(await res.arrayBuffer());
    } catch (e) { if (signal?.aborted) throw e; err = e; if (i < tries - 1) await sleep((e.busy ? 1200 : 300) * 2 ** i); }
  }
  throw err;
}

/** Runs jobs a few at a time. */
export async function pool(items, n, fn) {
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); } }));
  return out;
}

const tilesIn = (box, z) => {
  const n = 2 ** z, c = v => Math.max(0, Math.min(n - 1, Math.floor(v * n))), out = [];
  for (let y = c(box[1]); y <= c(box[3]); y++) for (let x = Math.floor(box[0] * n); x <= Math.floor(box[2] * n); x++) out.push([z, x, y]);
  return out;
};
/** The column of a tile: beyond 180° the world begins again. */
const col = (z, x) => { const n = 2 ** z; return (x % n + n) % n; };

// ---------------------------------------------------------------- heights

const demCache = new Map();
// So much of the map and of the heights is kept for the next change: points of the map tiles, and height tiles. A phone has less room, see lean().
const most = { points: 3.5e6, heights: 160 }; let rest = 0;
export const lean = () => { most.points = 1.2e6; most.heights = 48; };
/** Whoever says "Try again" does not want to wait until the exact heights are asked again by themselves. */
export const wake = () => { rest = 0; };
/** The second source of heights knows the bottom of the sea, where the first one has 0 m. So every sea on the map gets level. */
async function calm(dem, box, zoom, signal) {
  const on = new Uint8Array(dem.W * dem.H); let any = false;
  for (const t of await loadMap(box, zoom, { signal })) { const l = t.layers.water, n = 2 ** t.z; for (const f of l?.features || []) if (f.type === 3 && f.props.class === 'ocean') { any = true; fill(on, dem.W, dem.H, f.parts.map(r => r.map(p => dem.px((t.x + p[0] / l.extent) / n, (t.y + p[1] / l.extent) / n).map(v => v + 0.5)))); } }
  if (any) for (let i = 0; i < on.length; i++) if (on[i]) dem.data[i] = 0;
}
/** A piece of a height tile, seen `up` steps closer. */
function part(t, x, y, up) {
  const S = t.size, n = 2 ** up, h = new Float32Array(S * S), spot = (k, i) => Math.max(0, Math.min(S - 1.001, ((k % n + n) % n + (i + 0.5) / S) / n * S - 0.5));
  for (let j = 0, o = 0; j < S; j++) { const v = spot(y, j), b = v | 0, f = v - b; for (let i = 0; i < S; i++, o++) { const u = spot(x, i), a = u | 0, e = u - a, q = b * S + a; h[o] = (t.h[q] * (1 - e) + t.h[q + 1] * e) * (1 - f) + (t.h[q + S] * (1 - e) + t.h[q + S + 1] * e) * f; } } return { size: S, h };
}
/** ms: so long nobody asks for the exact heights again after they did not come. */
export const PAUSE = 60000;
/**
 * Heights for a world box, fine enough for `metresPerSample`. decode(bytes, mime) -> {width, height, data RGBA}.
 * like: a box of the usual size, for one of several tiles side by side: all of them take the same zoom, and where the fine heights have a gap only that gap is filled from the coarser ones, so they meet in the same land.
 * Returns {data, W, H, px(wx, wy), source, second: when the first source did not answer although it should have, so that this is only the second best}.
 */
export async function loadHeights(box, lat, metresPerSample, decode, { fine = true, onProgress = () => {}, signal, like = null } = {}) {
  const attempt = async (src, size, maxZ, mime) => {
    let z = Math.ceil(Math.log2(metresPerWorld(lat) / (size * metresPerSample)));
    z = Math.max(0, Math.min(maxZ, z));
    const count = z => like ? (Math.ceil((like[2] - like[0]) * 2 ** z) + 1) * (Math.ceil((like[3] - like[1]) * 2 ** z) + 1) : tilesIn(box, z).length; while (z > 0 && count(z) > (size === 512 ? 30 : 64)) z--;
    const list = tilesIn(box, z); let done = 0;
    const one = async (z, x, y) => {
      const key = src(z, col(z, x), y); let t = demCache.get(key);
      if (!t) {
        const b = await get(key, { signal }); if (!b) return null;
        const img = await decode(b, mime), n = img.width * img.height, h = new Float32Array(n), d = img.data;
        for (let i = 0, j = 0; i < n; i++, j += 4) h[i] = d[j] * 256 + d[j + 1] + d[j + 2] / 256 - 32768;
        t = { size: img.width, h }; demCache.set(key, t); if (demCache.size > most.heights) demCache.delete(demCache.keys().next().value);
      }
      return t;
    };
    const tiles = await pool(list, 8, async ([, x, y]) => {
      let t = await one(z, x, y); if (!t && size === 512) { const up = z > 12 && await one(12, x >> z - 12, y >> z - 12); if (!up) t = { size, h: new Float32Array(size * size), sea: true }; else if (like) t = part(up, x, y, z - 12); }      // where even the coarse tile is missing there is only the open sea
      if (!t) throw Object.assign(new Error('no tile'), { missing: true }); onProgress(++done / list.length); return t;
    });
    if (!like && tiles.every(t => t.sea)) throw Object.assign(new Error('no tile'), { missing: true });
    const x0 = Math.min(...list.map(t => t[1])), y0 = Math.min(...list.map(t => t[2])), x1 = Math.max(...list.map(t => t[1])), y1 = Math.max(...list.map(t => t[2]));
    const S = tiles[0].size, W = (x1 - x0 + 1) * S, H = (y1 - y0 + 1) * S, m = new Float32Array(W * H);
    list.forEach(([, x, y], i) => { const t = tiles[i], ox = (x - x0) * S, oy = (y - y0) * S; for (let r = 0; r < S; r++) m.set(t.h.subarray(r * S, r * S + S), (oy + r) * W + ox); });
    const n = 2 ** z * S;
    return {
      zoom: z, metresPerPx: metresPerWorld(lat) / n, W, H, data: m,
      px: (wx, wy) => [wx * n - x0 * S - 0.5, wy * n - y0 * S - 0.5],
    };
  };
  let dem = null, down = fine && Date.now() < rest; const silent = () => { down = true; rest = Date.now() + PAUSE; };
  if (fine && !down) {
    try { dem = await attempt(SOURCES.demFine, 512, 14, 'image/webp'); dem.source = 'Mapterhorn'; }
    catch (e) {
      if (signal?.aborted) throw e;
      if (e.missing) try { dem = await attempt(SOURCES.demFine, 512, 12, 'image/webp'); dem.source = 'Mapterhorn'; } catch (e2) { if (signal?.aborted) throw e2; if (!e2.missing) silent(); } else silent();
    }
  }
  if (!dem) { dem = await attempt(SOURCES.demBasic, 256, 14, 'image/png'); dem.source = 'AWS Terrain Tiles'; if (down) dem.second = Date.now(); await calm(dem, box, mapZoom(like || box, { across: 6.8 }), signal).catch(e => { if (signal?.aborted) throw e; }); }
  return dem;
}

// ---------------------------------------------------------------- map features

let mapUrl = null, asked = 0, points = 0;
const vecCache = new Map(), sizeOf = layers => { let n = 0; for (const k in layers) for (const f of layers[k].features) for (const p of f.parts) n += p.length + 4; return n; };
const LAYERS = ['water', 'waterway', 'landcover', 'landuse', 'park', 'place', 'mountain_peak', 'water_name', 'transportation', 'transportation_name', 'building', 'poi', 'boundary'];

/** Map tiles covering a world box: [{z, x, y, layers}]. */
export async function loadMap(box, zoom, { onProgress = () => {}, signal } = {}) {
  // every week the map moves to a new address and the old one goes some time later, so a page that stays open for days asks again
  if (!mapUrl || Date.now() - asked > 6 * 3600e3) try { mapUrl = (await get(SOURCES.mapIndex, { as: 'json', signal })).tiles[0]; asked = Date.now(); } catch (e) { if (!mapUrl || signal?.aborted) throw e; }
  const list = tilesIn(box, zoom), up = Math.ceil(-box[1] * 2 ** zoom), north = up > 0 ? tilesIn([box[0], 0, box[2], 0], zoom).map(([z, x]) => ({ z, x, y: -1, layers: { water: { extent: 1, features: [{ type: 3, props: { class: 'ocean' }, parts: [[[0, 1 - up], [1, 1 - up], [1, 1.02], [0, 1.02], [0, 1 - up]]] }] } } })) : []; let done = 0;      // the map of the world ends at 85 degrees, and there is only sea beyond
  return [...north, ...await pool(list, 8, async ([z, x, y]) => {
    const w = col(z, x), key = `${z}/${w}/${y}`; let layers = vecCache.get(key)?.layers;
    if (!layers) {
      const b = await get(mapUrl.replace('{z}', z).replace('{x}', w).replace('{y}', y), { signal });
      layers = b && b.length ? readTile(b, LAYERS) : {};
      const n = sizeOf(layers); points += n - (vecCache.get(key)?.n || 0); vecCache.set(key, { layers, n }); while (points > most.points && vecCache.size > 1) { const [old, q] = vecCache.entries().next().value; points -= q.n; vecCache.delete(old); }
    }
    onProgress(++done / list.length); return { z, x, y, layers };
  })];
}
/** The zoom that fits a box. Coasts are finer from zoom `min` on, so wide maps take that one too, as long as it is not more than about 64 tiles: Canada would be 200. */
export function mapZoom(box, { min = 5, max = 14, across = 6.5 } = {}) {
  const w = box[2] - box[0], h = box[3] - box[1], z = Math.min(max, Math.floor(Math.log2(across / Math.max(w, h)))); let up = Math.max(min, z);
  while (up > Math.max(0, z) && (w * 2 ** up + 1) * (h * 2 ** up + 1) > 80) up--; return up;
}

// ---------------------------------------------------------------- search and routing

const LATIN = /\p{Script=Latin}/u, landIn = (code, lang) => { try { return new Intl.DisplayNames([lang], { type: 'region' }).of(code); } catch { return ''; } };
/** What lies on both sides of the 180th degree has a box once around the whole earth, with its middle in Africa. Then it is as wide as it is high, around the place itself. */
export const boxAt = (b, lon, lat) => { if (!b || !b.every(Number.isFinite)) return null; if (b[2] < b[0]) return [b[0], b[1], b[2] + 360, b[3]]; if (b[2] - b[0] < 180) return b; const h = (b[3] - b[1]) / 2 / Math.max(0.1, Math.cos(lat * Math.PI / 180)); return [lon - h, b[1], lon + h, b[3]]; };
/** Where houses have two numbers, 33/10, the second one belongs to the street, and people say "number 10". Elsewhere, as in 10/3, the part behind it is a door. */
const door = (no, land) => /^(SK|CZ)$/i.test(land) && String(no || '').split('/')[1]?.trim() || no || '';
/** What an address in the list is called: with both numbers when somebody typed both. */
const inWords = (q, p) => p.no && p.both !== p.no && p.name === `${p.road} ${p.no}` && ` ${q} `.includes(p.both) ? { ...p, name: `${p.road} ${p.both}` } : p;
/** Who types "Hlavná 37" means number 37 of that street: this house goes before a shop in it, and both before a house that has a 37 only somewhere in its number. */
const byNumber = (q, r) => {
  const typed = q.toLowerCase().split(/[\s,]+/).filter(w => /^\d{1,4}[a-z]?(\/\d{1,4}[a-z]?)?$/.test(w)), words = plain(q).split(' ').filter(w => w.length > 3); if (!typed.length) return r;
  const rank = p => !p.no || !plain(p.road).split(' ').some(w => words.some(t => w.startsWith(t) || t.startsWith(w) && w.length > 3)) ? 2 : ![p.no, p.both].some(n => typed.includes(n.toLowerCase())) ? 3 : atDoor(p) ? 0 : 1;
  return r.map((p, i) => [inWords(q, p), rank(p), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(t => t[0]);
};
const placeOf = (f, lang) => {
  const p = f.properties, [lon, lat] = f.geometry.coordinates, e = p.extent, land = lang !== 'en' && landIn(p.countrycode, lang) || p.country, no = door(p.housenumber, p.countrycode), road = p.street || p.district || p.city || '';
  return { name: p.name || (no ? `${road} ${no}`.trim() : p.street) || '', ...no && { no, both: p.housenumber, road }, detail: [p.city !== p.name && p.city, p.state, land].filter(Boolean).join(', '), kind: p.osm_value === 'administrative' && WIDE.test(p.type) ? p.type : p.osm_value, sort: p.osm_key, id: idOf(p.osm_type, p.osm_id), country: p.countrycode, town: p.city !== p.name && p.city || '', part: [p.district, p.locality].find(s => s && s !== p.city && s !== p.name) || '', lon, lat, box: e ? boxAt([e[0], e[3], e[2], e[1]], lon, lat) : null };
};
/** The number of a way or an area as osm.js writes it, or ''. */
const idOf = (type, id) => { const t = String(type || '')[0]?.toLowerCase(); return id && (t === 'w' || t === 'r') ? t + id : ''; };
/** Whether a place is an address, and not something with a name of its own that stands there. */
export const atDoor = p => !!p.no && [p.no, p.both].some(n => p.name === `${p.road} ${n}`);
/** Whether a place is a single building, and not a town, a street or a mountain. */
export const isBuilding = p => (p.kind === 'house' || atDoor(p) || p.kind === 'viewpoint' && !!p.id || /^(building|historic|amenity|tourism|man_made|office|shop|craft|railway|aeroway)$/.test(p.sort || '') && !/^(archaeological_site|battlefield|district|information|viewpoint|zoo|theme_park|camp_site|parking|bench|rail|tram|university|school)$/.test(p.kind || '')) && spanOf(p) < 420;      // a house is an address, a viewpoint with an outline is a tower
/** How big it is, in metres; 0 for a point. */
export const spanOf = p => p.box ? Math.max(distM([p.box[0], p.lat], [p.box[2], p.lat]), distM([p.lon, p.box[1]], [p.lon, p.box[3]])) : 0;
let lastAsk = 0, photonRests = 0;
const first = q => plain(q.split(',')[0]), lists = {};
/** Whether one of these places is called like that, or begins like that. */
export const named = (q, places, begins = false) => { const k = first(q); return places.some(p => begins ? plain(p.name).startsWith(k) : plain(p.name) === k); };
/** The list of places with a name of their own in this language, such as Viedeň for Wien: src/lang/sk-places.js */
const listOf = lang => lists[lang] ??= import(`../lang/${lang}-places.js`).then(m => ({ HOME: m.HOME, PLACES: m.PLACES.split('\n').map(l => { const [name, local, country, lon, lat, sort] = l.split('|'); return { name, local, country, lon: +lon, lat: +lat, sort, key: plain(name) }; }) }), () => ({ HOME: [], PLACES: [] }));
async function ownNames(q, lang, near) {
  const k = first(q); if (lang === 'en' || k.length < 3) return []; const { HOME, PLACES } = await listOf(lang);
  const rank = p => distM(near || HOME.slice(1), [p.lon, p.lat]) * (p.sort === 'p' ? 4 : p.sort === 't' ? 2 : 1) + (p.sort === 'p' ? 3e5 : 0) + (p.key === k ? 0 : 1e9);
  return PLACES.filter(p => p.key.startsWith(k)).sort((a, b) => rank(a) - rank(b)).slice(0, 2).map(p => { const y = +p.sort / 222.6 || 0, x = y / Math.cos(p.lat * Math.PI / 180); return { name: p.name, local: p.local, detail: [p.local, landIn(p.country, lang)].filter(Boolean).join(', '), kind: y ? 'island' : { p: 'peak', t: 'town' }[p.sort] || 'city', country: p.country, lon: p.lon, lat: p.lat, box: y ? [p.lon - x, p.lat - y, p.lon + x, p.lat + y] : null }; });
}
/**
 * Suggestions while typing. After a failure the service gets a minute of rest. It has no names in small languages such as Slovak (`lang`):
 * those get the local names, or the English ones where the local ones are in another script, and the names of our own list.
 * slow: called with the names of our own list when the service has not answered after a second, so that something is on the screen.
 */
export async function searchPlace(q, { near, limit = 6, signal, timeout = 4500, lang = 'en', slow } = {}) {
  const own = await ownNames(q, lang, near); if (Date.now() < photonRests) { if (own.length) return own; throw new Error('The quick search does not answer.'); }
  const u = new URL('/api/', SOURCES.photon); u.searchParams.set('q', q); u.searchParams.set('limit', limit);
  if (near) { u.searchParams.set('lon', near[0].toFixed(2)); u.searchParams.set('lat', near[1].toFixed(2)); }
  const ask = async l => { u.searchParams.set('lang', l); return (await get(u.href, { as: 'json', tries: 1, timeout, signal }))?.features || []; }, id = f => f.properties.osm_type + f.properties.osm_id;
  const late = slow && setTimeout(() => { if (!signal?.aborted) slow(own); }, 1000);
  try {
    let r = await ask(lang === 'en' ? 'en' : 'default'); if (lang !== 'en' && r.some(f => f.properties.name && !LATIN.test(f.properties.name))) { const en = new Map((await ask('en').catch(() => [])).map(f => [id(f), f])); r = r.map(f => LATIN.test(f.properties.name) ? f : en.get(id(f)) || f).filter(f => LATIN.test(f.properties.name) || !LATIN.test(q)); }
    r = byNumber(q, once(townsFirst(sorted(q, r.map(f => placeOf(f, lang)).filter(p => p.name)), q))); if (!own.length) return r;
    // the whole name before a beginning, and there: a place at home or near the map, then the own names, then the rest. Hills with own names are too many and too small to go first.
    const { HOME: [land] } = await listOf(lang), home = p => p.country === land && /^(city|town|village|peak)$/.test(p.kind) || !!near && distM(near, [p.lon, p.lat]) < 30000, rank = p => (named(q, [p]) ? 0 : named(q, [p], true) ? 10 : 20) + (own.includes(p) ? p.kind === 'peak' ? 3 : 1 : home(p) ? 0 : 2);
    return [...own, ...r.filter(p => !own.some(o => [o.name, o.local].some(n => plain(n) === plain(p.name)) && distM([o.lon, o.lat], [p.lon, p.lat]) < 30000))].map(p => [p, rank(p)]).sort((a, b) => a[1] - b[1]).map(t => t[0]).slice(0, limit);
  } catch (e) { if (signal?.aborted) throw e; photonRests = Date.now() + 60000; if (own.length) return own; throw e; } finally { clearTimeout(late); }
}
/** "Isle of Skye" is the island Skye, not the small Canadian peak that somebody named after it. */
export const sorted = (q, r) => { const rank = p => /^(island|islet|archipelago)$/.test(p.kind) ? 0 : 1; return /\b(isles?|islands?)\b/i.test(q) ? r.map((p, i) => [p, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(t => t[0]) : r; };
const TOWN = /^(city|town|village|hamlet|suburb|borough|municipality|administrative)$/;
export const WIDE = /^(county|province|region|state|state_district|country)$/;
/** What an area in the map data is: "administrative" is said of a village and of a whole state. */
const areaKind = (kind, type) => kind === 'geomorphological-unit' ? 'natural_region' : kind === 'administrative' && (WIDE.test(type) || /^(city|town|village|hamlet|suburb|borough|municipality)$/.test(type)) ? type : kind;
/** Who types Matera, Siena, Salzburg or New York means the town, not the province, canton or state that is called like it. */
export const townsFirst = (r, q = '') => { const t = plain(q), late = p => WIDE.test(p.kind) && r.some(o => o !== p && (plain(o.name) === plain(p.name) || plain(o.name) === t && ` ${plain(p.name)} `.includes(` ${t} `)) && /^(city|town|village|municipality)$/.test(o.kind)) ? 1 : 0; return r.map((p, i) => [p, late(p), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(t => t[0]); };
/** Whether somebody typed exactly this place: its name, maybe with a part of its address behind it ("Bled, Slovenia"). */
const meant = (p, t) => { const n = plain(p.name), q = plain(t); if (q === n) return true; if (!n || !q.startsWith(n + ' ')) return false; const d = ` ${plain(p.detail)} `; return q.slice(n.length + 1).split(' ').every(w => d.includes(` ${w} `)); };
/** The one place that somebody must have meant with this text, or null when there is a choice. "York, England" is only written in the address of the county, and still the city in it is meant. */
export function theOne(t, r) {
  const same = r.filter(p => meant(p, t)), one = same.length === 1 || same.length > 1 && same.slice(1).every(p => same[0].fame - p.fame >= 0.2) || same.length > 1 && WIDE.test(same[1].kind) && !WIDE.test(same[0].kind) ? same[0] : r.length === 1 ? r[0] : null, b = one?.box;
  return one && b && WIDE.test(one.kind) && r.find(p => TOWN.test(p.kind) && plain(p.name) === plain(one.name) && p.lon > b[0] && p.lon < b[2] && p.lat > b[1] && p.lat < b[3]) || one;
}
/** A town is often in the data twice, as a point and as an area, and a street in many bits. The list shows them once; what is left with the same words, like the Hlavná of another part of the town, says where it is. */
export const once = r => { const same = (o, p) => o.name === p.name && o.detail === p.detail, both = (is, o, p) => is(o) && is(p); r = r.slice(); for (let i = 0; i < r.length; i++) { const j = r[i].sort === 'highway' && r[i].kind !== 'pedestrian' ? r.findIndex((p, k) => k > i && p.kind === 'pedestrian' && p.name === r[i].name && (p.town || p.detail) === (r[i].town || r[i].detail)) : -1; if (j > 0) [r[i], r[j]] = [r[j], r[i]]; }      // who types a street that is there twice means the promenade
  const l = r.filter((p, i) => !(p.kind === 'cadastral_community' && r.some(o => o !== p && o.name === p.name && TOWN.test(o.kind) && distM([o.lon, o.lat], [p.lon, p.lat]) < 30000)) && !r.slice(0, i).some(o => same(o, p) && distM([o.lon, o.lat], [p.lon, p.lat]) < (both(q => TOWN.test(q.kind), o, p) ? 30000 : both(q => q.sort === 'highway', o, p) ? 2500 : 500))); return l.map(p => p.part && l.some(o => o !== p && same(o, p)) ? { ...p, detail: `${p.part}, ${p.detail}` } : p); };
/**
 * Complete names only (not while typing): asks Photon, and OpenStreetMap's own search when Photon does not answer or guesses. Photon finds
 * something for every word; the other one knows the names in all languages. all: ask both in any case, at the same time.
 */
export async function lookUp(q, { near, limit = 8, signal, lang = 'en', all = false } = {}) {
  let err, quick = []; const asked = searchPlace(q, { near, limit, signal, lang, timeout: 3500 }).then(r => { quick = r; }, e => { err = e; });
  if (!all) { await asked; if (err && signal?.aborted) throw err; if (quick.length && (named(q, quick) || lang === 'en' && /^[ -~]*$/.test(q))) return quick; }
  const wait = lastAsk + 1100 - Date.now(); lastAsk = Math.max(Date.now(), lastAsk + 1100); if (wait > 0) await sleep(wait);      // one question a second is their limit
  const u = new URL('https://nominatim.openstreetmap.org/search'); u.searchParams.set('q', q); u.searchParams.set('format', 'jsonv2'); u.searchParams.set('limit', limit); u.searchParams.set('accept-language', lang); u.searchParams.set('addressdetails', 1); if (lang !== 'en') u.searchParams.set('namedetails', 1); if (near) u.searchParams.set('viewbox', [near[0] - 0.7, near[1] + 0.5, near[0] + 0.7, near[1] - 0.5].map(v => v.toFixed(3)).join(','));
  try { const j = await get(u.href, { as: 'json', tries: 1, timeout: 9000, signal, headers: typeof document === 'undefined' ? { 'User-Agent': 'map-maker/1.0' } : undefined }); await Promise.race([asked, sleep(700)]); const read = s => lang === 'en' || LATIN.test(s), words = s => !/^[\d\s/-]+[a-z]?$/i.test(s);      // house numbers and post codes say little in a list of places
    const no = r => door(r.address?.house_number, r.address?.country_code), title = r => { const [a, b] = r.display_name.split(', '); return r.name && read(r.name) ? r.name : [words(a) || !b ? a : `${b} ${a === r.address?.house_number ? no(r) : a}`, r.namedetails?.['name:en'], r.namedetails?.int_name].find(s => s && read(s)) || r.name || a; };
    // 'Hlavná, Košice, Slovensko' for something in a town, 'Tatranská Javorina, Prešovský kraj, Slovensko' elsewhere
    const parts = r => { const n = title(r); return r.display_name.split(', ').slice(1).filter(s => words(s) && read(s) && !n.startsWith(s + ' ')); }, townOf = r => [r.address?.city, r.address?.town, r.address?.village].find(s => parts(r).includes(s)) || '', where = r => { const l = parts(r), t = townOf(r); return l.filter((s, i) => i === 0 || (t ? s === t || i === l.length - 1 : i >= l.length - 2)).join(', '); };
    const found = byNumber(q, once(townsFirst(sorted(q, (j || []).map(r => ({ name: title(r), detail: where(r), ...no(r) && { no: no(r), both: r.address.house_number, road: r.address.road || r.address.place || '' }, kind: areaKind(r.type, r.addresstype), sort: r.category, id: idOf(r.osm_type, r.osm_id), country: String(r.address?.country_code || '').toUpperCase(), town: townOf(r), part: [r.address?.suburb, r.address?.city_district, r.address?.quarter].find(s => s && s !== townOf(r)) || '', fame: +r.importance || 0, lon: +r.lon, lat: +r.lat, box: r.boundingbox ? boxAt([+r.boundingbox[2], +r.boundingbox[0], +r.boundingbox[3], +r.boundingbox[1]], +r.lon, +r.lat) : null }))), q)));
    return [...found, ...quick.filter(p => !found.some(o => plain(o.name) === plain(p.name) && distM([o.lon, o.lat], [p.lon, p.lat]) < 30000))].slice(0, limit);
  } catch (e) { if (signal?.aborted) throw e; await asked; if (quick.length) return quick; if (err) throw Object.assign(new Error('The place search does not answer right now. Try again in a minute, or give positions as "lat,lon".'), { silent: true }); return []; }
}
const outlines = new Map();
/** The outline of an area as GeoJSON, asked once, or null for what has none. p: a place that was found, with its number in the map data (r14296) and its box. */
export function outlineOf({ id, box, lat }, { signal } = {}) {
  if (!/^[rw]\d+$/.test(id || '') || !box) return Promise.resolve(null); if (outlines.has(id)) return outlines.get(id);
  const ask = async () => {
    const wait = lastAsk + 1100 - Date.now(); lastAsk = Math.max(Date.now(), lastAsk + 1100); if (wait > 0) await sleep(wait);
    const u = new URL('https://nominatim.openstreetmap.org/lookup'), exact = Math.min(0.012, Math.max((box[2] - box[0]) * Math.cos(lat * Math.PI / 180), box[3] - box[1]) / 1700); for (const [n, v] of [['osm_ids', id.toUpperCase()], ['format', 'jsonv2'], ['polygon_geojson', 1], ['polygon_threshold', exact.toPrecision(2)]]) u.searchParams.set(n, v);
    return (await get(u.href, { as: 'json', tries: 1, timeout: 9000, signal, headers: typeof document === 'undefined' ? { 'User-Agent': 'map-maker/1.0' } : undefined }))?.[0]?.geojson || null;
  };
  const p = ask(); outlines.set(id, p); p.catch(() => outlines.delete(id)); return p;
}
const lands = new Map();
/** The country around a spot as its two-letter code, or ''. The spot is rounded to about 2 km and asked once. */
export async function countryAt([lon, lat], { signal } = {}) {
  const [x, y] = [lon, lat].map(v => (Math.round(v * 50) / 50).toFixed(2)), k = x + ' ' + y; if (lands.has(k)) return lands.get(k);
  const wait = lastAsk + 1100 - Date.now(); lastAsk = Math.max(Date.now(), lastAsk + 1100); if (wait > 0) await sleep(wait);
  const u = new URL('https://nominatim.openstreetmap.org/reverse'); for (const [n, v] of [['lat', y], ['lon', x], ['zoom', 3], ['format', 'jsonv2']]) u.searchParams.set(n, v);
  const j = await get(u.href, { as: 'json', tries: 1, timeout: 9000, signal, headers: typeof document === 'undefined' ? { 'User-Agent': 'map-maker/1.0' } : undefined }), c = String(j?.address?.country_code || '').toUpperCase(); lands.set(k, c); return c;
}
/** How many metres a map around a place should show, so that what makes the place is visible. It answers at once and knows only what the search said; landFor() in looks.js also looks at the map. */
export function widthFor(p, { size = 200, detail = 'fine', style = 'relief' } = {}) {
  const across = spanOf(p); if (p.size || isBuilding(p) && style !== 'line') return Math.round(Math.max(30, Math.max(p.size || across || 40, (p.h || 0) * 0.9) * 1.7) / 5) * 5;      // one building fills the piece, with a little of what is around it; a tower needs more room than its foot
  const near = detail === 'resin', grow = Math.sqrt(size / 200);      // a resin map shows windows, so it stays close
  if (/^(city|town|village|suburb|quarter|neighbourhood|borough|district|hamlet|municipality|administrative|locality)$/.test(p.kind) && (across < 90000 || style === 'city') || style === 'city') return Math.max(near ? 1000 : 900, Math.min(near ? size * 8 : (p.kind === 'city' ? 3200 : /^(village|hamlet|locality)$/.test(p.kind) ? 1200 : 2200) * grow, across * 0.8 || Infinity));
  if (/^(peak|volcano|saddle|glacier|ridge)$/.test(p.kind)) return 9000; return across > 500 ? Math.max(1500, Math.min(MOST_WIDTH, across * 1.3)) : 4000;
}

export const straight = pts => ({ line: pts.map(p => p.slice(0, 2)), snapped: false });
const lengthOf = l => { let d = 0; for (let i = 1; i < l.length; i++) d += distM(l[i - 1], l[i]); return d; };
const ROUTERS = [
  // knows mountain paths of every difficulty
  async (a, b, o) => { const j = await get('https://valhalla1.openstreetmap.de/route?json=' + encodeURIComponent(JSON.stringify({ locations: [a, b].map(p => ({ lon: +p[0].toFixed(6), lat: +p[1].toFixed(6) })), costing: 'pedestrian', costing_options: { pedestrian: { max_hiking_difficulty: 6, use_ferry: 0 } }, directions_type: 'none' })), o); return j?.trip?.legs?.flatMap(l => decodeLine(l.shape, 1e6)); },
  async (a, b, o) => (await get(`https://brouter.de/brouter?lonlats=${a[0].toFixed(6)},${a[1].toFixed(6)}%7C${b[0].toFixed(6)},${b[1].toFixed(6)}&profile=trekking&alternativeidx=0&format=geojson`, o))?.features?.[0]?.geometry?.coordinates.map(c => c.slice(0, 2)),
  async (a, b, o) => (await get(`https://routing.openstreetmap.de/routed-foot/route/v1/foot/${a[0].toFixed(6)},${a[1].toFixed(6)};${b[0].toFixed(6)},${b[1].toFixed(6)}?overview=full&geometries=geojson`, o))?.routes?.[0]?.geometry?.coordinates,
];
/** One leg along real paths. A router that starts somewhere else or takes a huge detour is not believed. One that does not answer is left alone for some minutes, so nobody waits for it at every leg. */
const resting = new Map(), rests = ask => (resting.get(ask) || 0) > Date.now();
export async function leg(a, b, { signal } = {}) {
  const d = distM(a, b), [from, to] = [a, b].map(p => [lonIn(p[0]), p[1]]); if (d < 15 || d > 80000) return straight([a, b]);      // beside 180° the flat map says 180.1, which no router knows
  for (const ask of ROUTERS.some(r => !rests(r)) ? ROUTERS.filter(r => !rests(r)) : ROUTERS) {
    try {
      const l = await ask(from, to, { as: 'json', tries: 1, timeout: 8000, signal }), near = Math.max(80, d * 0.12);
      if (l?.length > 1 && distM(l[0], a) < near && distM(l.at(-1), b) < near && lengthOf(l) < d * 4 + 1500) return { line: onward([l])[0], snapped: true };
    } catch (e) { if (signal?.aborted) throw e; if (!e.status || e.busy) resting.set(ask, Date.now() + (e.status ? 60000 : 300000)); }
  }
  return straight([a, b]);
}
/** A path on foot through all points; pieces without a path are straight. */
export async function routeOnFoot(pts, opts) {
  if (pts.length < 2) return straight(pts);
  const legs = await pool(pts.slice(1), 3, (p, i) => leg(pts[i], p, opts));
  return { line: legs.flatMap((l, i) => i ? l.line.slice(1) : l.line), snapped: legs.every(l => l.snapped), legs };
}

const WMT = 'https://hiking.waymarkedtrails.org/api/v1';
const toMerc = (lon, lat) => [(lonToX(lon) - 0.5) * 40075016.686, (0.5 - latToY(lat)) * 40075016.686];
const fromMerc = ([x, y]) => [x / 40075016.686 * 360, Math.atan(Math.sinh(y / 6378137)) * 180 / Math.PI];
/** Waymarked hiking trails in a lon/lat box, and the line of one of them. */
export async function trailsIn([w, s, e, n], { limit = 20, signal } = {}) {
  const a = toMerc(w, s), b = toMerc(e, n);
  const j = await get(`${WMT}/list/by_area?bbox=${[...a, ...b].map(Math.round).join(',')}&limit=${limit}`, { as: 'json', tries: 2, signal });
  return (j?.results || []).map(r => ({ id: r.id, name: r.name || r.ref || 'Trail', ref: r.ref, named: !!r.name, group: r.group, from: r.itinerary?.[0], to: r.itinerary?.at(-1), symbol: r.symbol_id ? `${WMT}/symbols/id/${encodeURIComponent(r.symbol_id)}.svg` : null }));
}
const bare = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^\p{L}\p{N}]+/u), COMMON = new Set('the and trail trails way path paths route track hike hiking loop walk tour circuit chodnik cesta trasa okruh szlak stezka weg wanderweg rundweg pfad steig sentiero sentier chemin camino sendero such not'.split(' '));
/** Waymarked hiking trails by name, the best match first. The search is generous, so a trail has to share a telling word with the question. */
export async function findTrails(name, { limit = 20, signal } = {}) {
  const j = await get(`${WMT}/list/search?query=${encodeURIComponent(name)}&limit=${limit}`, { as: 'json', tries: 2, signal }), q = name.trim().toLowerCase(), key = bare(name).filter(w => w.length > 2 && !COMMON.has(w));
  const fits = r => { const has = bare(`${r.name} ${r.ref}`).join(' '); return !key.length || key.some(w => has.includes(w)) || r.ref?.toLowerCase() === q; };
  return (j?.results || []).filter(fits).map(r => ({ id: r.id, name: r.name || r.ref || 'Trail', ref: r.ref, group: r.group })).sort((a, b) => (b.name.toLowerCase() === q || b.ref?.toLowerCase() === q) - (a.name.toLowerCase() === q || a.ref?.toLowerCase() === q));
}
/** One trail in full: its lines, its best name and its length in metres. Asked once per visit. */
const known = new Map();
export function trailInfo(id, { signal } = {}) {
  if (!known.has(id)) { const p = readTrail(id, signal); known.set(id, p); p.catch(() => known.delete(id)); } return known.get(id);
}
export const trailLine = async (id, o) => (await trailInfo(id, o)).lines;
async function readTrail(id, signal) {
  const j = await get(`${WMT}/details/relation/${id}`, { as: 'json', tries: 2, signal }), lines = [];
  const walk = o => {
    if (Array.isArray(o)) return o.forEach(walk);
    if (!o || typeof o !== 'object') return;
    const g = o.geometry;
    if (g?.type === 'LineString') lines.push(g.coordinates); else if (g?.type === 'MultiLineString') lines.push(...g.coordinates);
    for (const k of ['main', 'ways', 'forward']) walk(o[k]);
  };
  walk(j?.route); const t = j?.tags || {};
  return { lines: joinLines(lines.map(l => l.map(fromMerc))), name: j?.name || (t.from && t.to ? `${t.from} - ${t.to}` : '') || (t.description || '').slice(0, 90) || j?.ref || '', length: j?.route?.length || null };
}
/** Chains pieces that touch end to end. */
export function joinLines(lines) {
  const rest = lines.filter(l => l.length > 1).map(l => l.slice()), out = [];
  while (rest.length) {
    let cur = rest.shift();
    for (let hit = true; hit;) {
      hit = false;
      for (let i = 0; i < rest.length; i++) {
        const l = rest[i], a = cur.at(-1), z = cur[0];
        const near = (p, q) => distM(p, q) < 25;
        if (near(a, l[0])) cur = cur.concat(l.slice(1)); else if (near(a, l.at(-1))) cur = cur.concat(l.slice().reverse().slice(1));
        else if (near(z, l.at(-1))) cur = l.concat(cur.slice(1)); else if (near(z, l[0])) cur = l.slice().reverse().concat(cur.slice(1)); else continue;
        rest.splice(i, 1); hit = true; break;
      }
    }
    out.push(cur);
  }
  return out.sort((p, q) => q.length - p.length);
}
