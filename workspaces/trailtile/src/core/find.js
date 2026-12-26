// The names in the map data: which one a place gets on the map, and finding things in the part that is already loaded: huts, squares, bridges, shops. No service is asked.
import { collect } from './features.js';
import { within } from './terrain.js';

export const plain = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const KIND = { alpine_hut: 'hut', wilderness_hut: 'hut', place_of_worship: 'church', isolated_dwelling: 'hamlet', suburb: 'district', quarter: 'district', neighbourhood: 'district', tram_stop: 'tram stop', bus_stop: 'bus stop', railway: 'station', lodging: 'hotel', guidepost: 'signpost', board: 'information board', map: 'information board', office: 'information' }, MINOR = /^(guidepost|board|map|office|tram_stop|bus_stop|bus_station)$/;

const HALVES = /\s+[/|\u2013-]\s+|\s*;\s*/, LATIN = /\p{Script=Latin}/u;
const OTHER = /(?<![\p{L}\p{M}])(?![\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}])(?:(?!\p{Script=Latin})[\p{L}\p{M}])+(?![\p{L}\p{M}])/gu, ENDS = /^[\s,;:/\u2013-]+|[\s,;:/(\u2013-]+$/g;
/** What can be printed of a name in several scripts: "Casablanca" of the one that also stands there in Berber and in Arabic. */
const mixed = s => s.replace(OTHER, ' ') !== s, latin = s => mixed(s) ? s.replace(OTHER, ' ').replace(/\s+/g, ' ').replace(ENDS, '') : s;
const CLOSE = { sk: ['sk', 'cs'], cs: ['cs', 'sk'] };      // who reads the one also reads the other
/** The name in the wished language. A double name ("Babia Góra / Babia hora") becomes the half in the language of whoever makes the map, or else its first half, which often is the one that more people there use. */
export function nameOf(p, lang, maker = '') {
  const local = LATIN.test(p.name || '') ? p.name : p['name:latin'] || p['name:en'] || p.name_en || p.name || '', own = lang && (p['name:' + lang] || (lang === 'en' && p.name_en) || (lang === 'de' && p.name_de)), all = (own || local).split(HALVES).map(s => s.trim()), some = all.some(mixed) ? all.map(latin).filter(s => LATIN.test(s)) : [], halves = some.length ? some : all;
  let one = halves[0] || ''; if (maker && halves.length > 1 && !own) for (const l of CLOSE[maker] || [maker]) { const n = plain(p['name:' + l]), h = n && halves.find(s => plain(s) === n); if (h) { one = h; break; } }
  const both = one.split('/'); if (both.length === 2 && !own && both.every(s => s.length > 2) && both.includes(p['name:en'])) one = p['name:en'];      // Casteddu/Cagliari
  return one.length > 2 ? one : own || local;
}

/** [{name, kind, lon, lat}], the best match first. lang: the language of the names on the map; own: the language of the person who searches. */
export function findInMap(q, lay, tiles, { lang = '', own = '', limit = 5 } = {}) {
  const t = plain(q); if (t.length < 2) return []; const names = p => [lang && p['name:' + lang], nameOf(p, '', own === 'en' ? '' : own), ...String(p.name || '').split(HALVES), p.name, own && p['name:' + own], p['name:en'], p['name:latin']].filter(Boolean);
  const fit = n => { const s = plain(n); return s === t ? 0 : s.startsWith(t) ? 1 : s.includes(' ' + t) ? 2 : t.length > 3 && s.includes(t) ? 3 : 9; }, hit = p => names(p).some(n => fit(n) < 9), all = [];
  const F = collect(tiles, lay.placement, lay.box, { poi: hit, place: hit, mountain_peak: hit, water_name: hit, park: hit, waterway: hit }, 0.2);
  const add = ({ p, layer }, at, line) => { if (!within(lay.inner, at[0], at[1])) return; const name = names(p).sort((a, b) => fit(a) - fit(b))[0], sub = p.subclass || p.class || '', [lon, lat] = lay.placement.toLonLat(...at); all.push({ name, kind: KIND[sub] || KIND[p.class] || sub.replace(/_/g, ' '), lon, lat, at, line, f: fit(name) * 100 + (/^water/.test(layer) ? 0 : Math.min(60, +p.rank || 30)) + name.length * 0.2 + (MINOR.test(sub) ? 45 : 0) }); };
  for (const f of F.points) add(f, f.at); for (const f of F.lines) add(f, f.line[f.line.length >> 1], true);      // a lake goes before the restaurant and the station that are called like it
  const out = []; for (const p of all.sort((a, b) => a.f - b.f)) { if (out.some(o => plain(o.name) === plain(p.name) && (o.line && p.line || Math.hypot(o.at[0] - p.at[0], o.at[1] - p.at[1]) < lay.innerW * 0.06))) continue; out.push(p); if (out.length >= limit) break; }
  return out.map(({ at, f, line, ...p }) => p);
}
