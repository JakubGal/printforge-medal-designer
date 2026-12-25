// node scripts/places.mjs sk [folder with answers from an earlier run]
// Writes src/lang/sk-places.js: cities, towns, islands and mountains whose Slovak name differs from the local one (Viedeň for Wien).
// The quick search knows only local and English names, so the page needs this list. From OpenStreetMap (ODbL); countries from Natural Earth (public domain).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const lang = process.argv[2] || 'sk', folder = process.argv[3], here = dirname(fileURLToPath(import.meta.url)), agent = { 'User-Agent': 'Trailtile/1.0 (map maker)' }, key = `"name:${lang}"`;
const HOME = { sk: ['SK', 19.7, 48.7] };
// where the coarse outline of the countries is wrong or says nothing, and names that would hide a place at home or are mistakes in the data
const LAND = { 'Český Tešín': 'CZ', 'Dachla': 'EH', 'El-Aaiún': 'EH', 'Gibraltár': 'GI', 'Gorica': 'IT', 'Jeruzalem': '', 'Jevpatorija': 'UA', 'Kosovská Mitrovica': 'XK', 'Kostnica': 'DE', 'Macao': 'MO', 'Monako': 'MC', 'Nové Mesto pod Šiatrom': 'HU', 'Priština': 'XK', 'Salechard': 'RU', 'Sevastopoľ': 'UA', 'Simferopol': 'UA', 'Solotvyno': 'UA' };
const LEAVE = ['Komárno', 'Makov', 'Boťany', 'Svätá Lucia', 'Compton (Kalifornia)'];
const ASK = {
  city: `(node["place"="city"][${key}];node["place"="town"][${key}](43.5,8.5,52.5,27.5););out;`,
  island: `rel["place"="island"][${key}](27,-32,72,45);out tags bb;`,
  peak: `node["natural"~"^(peak|volcano)$"][${key}](27,-19,66,45);out;`,
};
const have = (name, ask) => folder && existsSync(join(folder, name)) ? JSON.parse(readFileSync(join(folder, name), 'utf8')) : ask();
const osm = q => async () => { const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', headers: agent, body: new URLSearchParams({ data: `[out:json][timeout:60];${q}` }), signal: AbortSignal.timeout(70000) }), j = r.ok ? await r.json() : null; if (!j || j.remark) throw new Error(`OpenStreetMap did not answer: ${j?.remark || r.status}`); return j; };
const land = await have('countries-50m.json', async () => (await fetch('https://cdn.jsdelivr.net/npm/world-atlas@2/countries-50m.json', { headers: agent })).json());

// the country around a point
const { scale, translate } = land.transform, arcs = land.arcs.map(a => { let x = 0, y = 0; return a.map(([dx, dy]) => [(x += dx) * scale[0] + translate[0], (y += dy) * scale[1] + translate[1]]); });
const ring = r => r.flatMap((i, n) => { const a = i < 0 ? [...arcs[~i]].reverse() : arcs[i]; return n ? a.slice(1) : a; });
const countries = land.objects.countries.geometries.filter(g => g.type && g.id).map(g => ({ code: new Intl.Locale(`und-${g.id}`).region, rings: (g.type === 'Polygon' ? [g.arcs] : g.arcs).flat().map(ring) }));
const inside = (x, y, rings) => { let hit = false; for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) hit = !hit; return hit; };
const around = [[0, 0], ...[0.05, 0.15, 0.3, 0.7, 1.2].flatMap(d => [[d, 0], [-d, 0], [0, d], [0, -d], [d, d], [-d, d], [d, -d], [-d, -d]])];      // towns at the coast lie outside of the coarse outline
const countryOf = (x, y) => { for (const [dx, dy] of around) { const c = countries.find(c => inside(x + dx, y + dy, c.rings)); if (c) return /^[A-Z]{2}$/.test(c.code) ? c.code : ''; } return ''; };

const plain = s => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ł/g, 'l').replace(/đ/g, 'd').replace(/ø/g, 'o').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const latin = s => !!s && !/[^\p{Script=Latin}\p{N}\p{P}\p{Zs}\p{M}]/u.test(s), rows = [], seen = new Set();
for (const [sort, q] of Object.entries(ASK)) {
  let j; try { j = await have(`${sort}.json`, osm(q)); } catch (e) { console.log(`${sort}: ${e.message}`); if (sort === 'city') process.exit(1); continue; }
  for (const e of j.elements) {
    const t = e.tags, own = t[`name:${lang}`].split(/[;/]/)[0].trim(), local = [t.name, t['name:en'], t.int_name].find(latin) || '', b = e.bounds, [lon, lat] = b ? [(b.minlon + b.maxlon) / 2, (b.minlat + b.maxlat) / 2] : [e.lon, e.lat];
    if (!latin(own) || /[|\n]/.test(own + local) || own === t.name || LEAVE.includes(own) || own.length > 32) continue;
    if (sort === 'peak' && plain(t.name).includes(plain(own))) continue;      // a border mountain with both names
    const km = b ? Math.round(Math.max((b.maxlat - b.minlat) * 111, (b.maxlon - b.minlon) * 111 * Math.cos(lat * Math.PI / 180))) : 0, id = `${plain(own)} ${lon.toFixed(0)} ${lat.toFixed(0)}`; if (sort === 'island' && km < 12 || seen.has(id)) continue; seen.add(id);
    rows.push({ sort, own, local: plain(local) === plain(own) ? '' : local, code: LAND[own] ?? countryOf(lon, lat), lon, lat, km, people: +t.population || 0, place: t.place });
  }
}
const line = r => [r.own, r.local, r.code, r.lon.toFixed(3), r.lat.toFixed(3), r.sort === 'island' ? r.km : r.sort === 'peak' ? 'p' : r.place === 'town' ? 't' : ''].join('|').replace(/\|$/, '');
rows.sort((a, b) => (a.sort === 'peak') - (b.sort === 'peak') || b.people - a.people || a.own.localeCompare(b.own, lang));
writeFileSync(join(here, `../src/lang/${lang}-places.js`), `// Written by scripts/places.mjs. Places with a name of their own in this language, the biggest cities first. \u00a9 OpenStreetMap contributors (ODbL).\n// name|local name|country|longitude|latitude|kind (nothing: city, t: town, p: mountain, a number: an island so many km long)\n// HOME: the country where this language is spoken, and its middle. Of several names that begin like the typed letters, the ones closest to it come first.\nexport const HOME = ${JSON.stringify(HOME[lang])};\nexport const PLACES = \`${rows.map(line).join('\n')}\`;\n`);
const n = k => rows.filter(r => r.sort === k).length; console.log(`src/lang/${lang}-places.js: ${n('city')} cities and towns, ${n('island')} islands, ${n('peak')} mountains; without a country: ${rows.filter(r => !r.code).map(r => r.own).join(', ') || 'none'}`);
