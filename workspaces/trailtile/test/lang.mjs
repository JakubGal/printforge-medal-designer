// The other languages of the page: no text is missing, none is left over, and no value gets lost.  node test/lang.mjs
import { readFile, readdir, stat } from 'node:fs/promises';
import { check, end } from './check.mjs';
import { speaker } from '../src/lang/words.js';
import { LOOKS } from '../src/core/looks.js';
import { LARGEST, SMALLEST, sizesOf, STYLES, SHAPES, FRAMES, FONTS, SIGNS, PALETTES, GROUPS, ROLES, DETAIL, FILAMENTS, GLUED, RESIN_PRINTERS, filamentNames } from '../src/core/design.js';
import { FLAGS } from '../src/core/flags.js';
import { printers, printersFor } from '../src/core/printers.js';
import { fmtDate, kmText } from '../src/core/route.js';
import { nice } from '../src/core/begin.js';
import { nameOf } from '../src/core/find.js';
import { blank, pack, unpack } from '../src/core/design.js';
import { EXAMPLES } from '../src/ui/examples.js';
import { arrangements, whyNoMore } from '../src/core/tiles.js';
import { BELOW, PAINTED, LEVELS } from '../src/core/handmade.js';

const at = p => new URL(`../src/${p}`, import.meta.url), source = p => readFile(at(p), 'utf8'), files = async d => (await readdir(at(d))).filter(f => f.endsWith('.js')).map(f => d + f);
/** The string that starts at i, and where it ends. In a template every ${value} becomes "7"; one with a condition inside is marked. */
function literal(s, i) {
  const q = s[i]; let out = '', odd = false;
  for (i++; s[i] !== q; i++) {
    if (s[i] === '\\') { const m = /^\\(?:u([0-9a-f]{4})|(.))/i.exec(s.slice(i, i + 6)); out += m[1] ? String.fromCharCode(parseInt(m[1], 16)) : m[2] === 'n' ? '\n' : m[2]; i += m[0].length - 1; }
    else if (q === '`' && s[i] === '$' && s[i + 1] === '{') { let deep = 1; for (i += 2; deep; i++) { if ("'\"`".includes(s[i])) { odd ||= s[i] === '`'; i = literal(s, i).end; } else if (s[i] === '{') deep++; else if (s[i] === '}') deep--; } i--; out += '7'; }
    else out += s[i];
  }
  return { text: out, end: i, odd };
}
/** The strings in the first argument of every call of these functions. */
function given(s, calls) {
  const out = [];
  for (const m of s.matchAll(calls)) for (let i = m.index + m[0].length, deep = 0; i < s.length; i++) {
    if ("'\"`".includes(s[i])) { const l = literal(s, i); out.push(l); i = l.end; } else if ('([{'.includes(s[i])) deep++; else if (')]}'.includes(s[i])) { if (!deep--) break; } else if (s[i] === ',' && !deep) break;
  }
  return out;
}
const holes = t => [...new Set(t.match(/\{\w+\}/g) || [])].sort().join(), few = l => `${l.length}: ${l.slice(0, 6).map(t => JSON.stringify(t)).join(', ')}`;

const page = new Set(); for (const f of [...await files('ui/'), 'core/files.js', 'core/kit.js', 'core/tilekit.js', 'core/basket.js', 'core/handmade.js', 'core/effort.js']) for (const l of given(await source(f), /(?<![\w.$])(?:tx|rich)\(/g)) page.add(l.text);
const html = await readFile(new URL('../index.html', import.meta.url), 'utf8'); for (const re of [/<title>(.*?)</g, /name="description" content="(.*?)"/g, /class="skip"[^>]*>(.*?)</g, /aria-label="(.*?)"/g]) for (const m of html.matchAll(re)) page.add(m[1]);
for (const l of [...Object.keys(SHAPES).map(sizesOf), STYLES, SHAPES, FRAMES, SIGNS, DETAIL, RESIN_PRINTERS, PALETTES, LOOKS].flatMap(Object.values)) { page.add(l.label); if (l.hint) page.add(l.hint); }
for (const t of [...Object.values(GLUED), ...Object.values(FONTS), ...Object.values(ROLES), 'Border', 'Base', 'Frame and base', ...Object.values(GROUPS), ...FILAMENTS.map(f => f[0]), ...Object.values(FLAGS).map(f => f[0]), ...EXAMPLES.flatMap(e => [e.title, e.note]), 'Light {colour}', 'Dark {colour}']) page.add(t);
// painting by hand: the kinds, what is printed below, the tools of the own brush, and the steps, which are named where they are painted
for (const l of [PAINTED, LEVELS].flatMap(Object.values)) for (const t of [l.label, l.hint, l.town]) if (t) page.add(t); for (const t of Object.values(BELOW)) page.add(t);
const [kinds, painting, bar] = await Promise.all(['core/kinds.js', 'core/painting.js', 'ui/handbrush.js'].map(source)), steps = [...[kinds, painting].flatMap(s => given(s, /\bc\.(?:brush|coat|dabs|dots|pen|rims|rings|scribble|trees|wash)\(/g)), ...given(painting, /(?<![\w.])(?:layer|line)\(/g)].map(l => /^(height|band) \d$/.test(l.text) ? l.text.replace(/\d/, '{n}') : l.text).filter(t => t !== 'eraser'), tools = [...bar.slice(bar.indexOf('const TOOLS = {')).split('\n')[0].matchAll(/: \['([^']+)'/g)].map(m => m[1]);
check('the steps of a painting and the tools of the brush are found', steps.length > 60 && steps.includes('roofs and trees') && steps.includes('height {n}') && tools.length === 5, `${new Set(steps).size} steps, ${tools}`); for (const t of [...steps, ...tools, 'Undo', 'Redo']) page.add(t);
for (const shape in SHAPES) for (const a of arrangements({ ...blank(), shape })) page.add(a.label); for (const shape of ['circle', 'hexagon', 'square']) page.add(whyNoMore({ shape, tiles: Array.from({ length: 99 }, (_, i) => [i, 0]) }));
for (const t of ['aria-label', 'Heights: {a}']) page.delete(t);      // code and a comment in lang.js

// a sentence that somebody wrote without tx() would stay English on every page
const bare = []; for (const f of await files('ui/')) { const s = (await source(f)).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1'); for (const m of s.matchAll(/(?<!\w)(['"`])([A-Z](?:\\.|(?!\1)[^\\\n])*)\1/g)) { const { text } = literal(m[0], 0); if (/^\S+ [a-z]+ [a-z]/.test(text) && !page.has(text)) bare.push(`${f}: ${text}`); } }
const FINE = /No map is open/; check('every sentence of the page goes through tx()', !bare.some(t => !FINE.test(t)), few(bare.filter(t => !FINE.test(t))));

// what the engine says: errors, progress and notes. Some have parts that come and go, so they are written out here.
const INSIDE = /^(stopped|no tile|helper|7 answered 7|unknown picture format|unsupported (PNG|WebP)|bad tile|no 7 roof|overtaken|short|a part of the model is missing|other files|no LERC|no LEPCC|too many|)$/;
const spoken = new Set(['No marked trail called "7" was found near 7. Describe the route with "via" instead.', 'No marked trail called "7" was found. Describe the route with "via" instead.', 'The line of "7" could not be loaded.', 'Trail: 7, 7 km', 'Trail: 7, 7 km, the longest of 7 with this name', '7, 7 km', '7, 7 km, the longest of 7 with this name', 'no room at this size', 'these letters cannot be printed',
  '"7" (7) and "7" (7) are 7 km apart. Add places in between, or say more exactly which ones you mean.', 'No path was found between 7 and 7, so that part is a straight line.', 'Route: 7', 'Map around 7, 7 km wide', 'Not understood: 7.', 'A file of this site is missing: 7']);
for (const f of [...await files('core/'), 'worker.js']) { const s = await source(f); for (const l of [...given(s, /new Error\(/g), ...given(s, /(?<![\w.$])(?:o\.)?(?:progress|on)(?:\?\.)?\(/g), ...given(s, /notes\.push\(/g)]) if (!l.odd && !INSIDE.test(l.text)) spoken.add(l.text); }
for (const m of (await source('worker.js')).matchAll(/'([A-Z][^']+\.)'/g)) spoken.add(m[1]); spoken.delete('A file of this site is missing: ');
for (const s in SHAPES) for (const mm of [SMALLEST, 130, 200, 240, 262, LARGEST[s]]) for (const n of [1, 6, 10]) spoken.add(printers(s, mm, n)); spoken.add(printersFor(blank(), { height: 400 }));

/** Texts that stand twice in one list: the second line would win without a word. */
const twice = s => [...s.matchAll(/^export const \w+ = \{\n([\s\S]*?)^\};/gm)].flatMap(([, body]) => { const keys = []; body.replace(/^\s*\/\/.*$/gm, '').replace(/('(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")(\s*:)?/g, (_, t, colon) => { if (colon) keys.push(literal(t, 0).text); }); return keys.filter((k, i) => keys.indexOf(k) !== i); });

for (const id of ['sk']) {
  const both = twice(await source(`lang/${id}.js`)); check(`${id}: no text stands there twice`, !both.length, few(both));
  const warn = console.warn; let heard = []; console.warn = t => heard.push(t);
  const book = await import(at(`lang/${id}.js`)), { WORDS, SAID, KINDS } = book, { tx, said, kind, filament } = speaker(book), all = { ...WORDS, ...SAID };
  check(`${id}: every text of the page is there`, ![...page].some(t => !Object.hasOwn(WORDS, t)), few([...page].filter(t => !Object.hasOwn(WORDS, t)))); check(`${id}: no text is left over`, !Object.keys(WORDS).some(t => !page.has(t)), few(Object.keys(WORDS).filter(t => !page.has(t))));
  const lost = [...spoken].filter(t => said(t) === t && !/^7, 7 km$/.test(t)), used = new Set(), forms = Object.keys(SAID).map(k => [k, new RegExp('^' + k.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\w+\}/g, '(.+?)') + '$', 's')]); for (const t of spoken) used.add(forms.find(([, re]) => re.test(t))?.[0]);
  check(`${id}: the engine is understood (${spoken.size} sentences)`, !lost.length, few(lost)); check(`${id}: no sentence is left over`, !Object.keys(SAID).some(k => !used.has(k)), few(Object.keys(SAID).filter(k => !used.has(k))));
  const bad = Object.entries(all).filter(([k, v]) => [v].flat().some(t => holes(t) !== holes(k)) || (Array.isArray(v) && (v.length !== 3 || !k.includes('{n}') && k !== '{m} minutes'))).map(([k]) => k); check(`${id}: no value gets lost`, !bad.length, few(bad));
  const edges = Object.entries(all).filter(([k, v]) => [v].flat().some(t => !t.trim() || /^\s/.test(t) !== /^\s/.test(k) || /\s$/.test(t) !== /\s$/.test(k) || /  |\u201d|[^\s(]\u201e|\.\.\./.test(t))).map(([k]) => k); check(`${id}: spaces and quotes are right`, !edges.length, few(edges));
  const kinds = [...(await source('core/names.js')).matchAll(/(?:PLACE|SIGHT|DISTRICT) = \{(.*?)\}/g)].flatMap(m => [...m[1].matchAll(/(\w+):/g)].map(k => k[1].replace(/_/g, ' '))), strange = ['pass', 'yours', 'district', 'signpost', ...kinds].filter(k => !Object.hasOwn(KINDS, k)); check(`${id}: every kind of place has a word`, !strange.length, few(strange));
  const colours = filamentNames(['#1f6fb5', '#1f6fb8', '#1c69ad', '#e8e4d8', '#e6e2d4']).map(filament); check(`${id}: filaments that look alike`, colours.every(Boolean) && new Set(colours).size === 5, colours.join(', '));
  console.warn = warn; check(`${id}: nothing was asked for in vain`, !heard.length, few(heard)); heard = [];
  if (id === 'sk') {
    check('one, a few and many in Slovak', [1, 2, 4, 5, 21].map(n => tx('{n} filaments instead of {m}', { n, m: 9 })).join() === '1 filament namiesto 9,2 filamenty namiesto 9,4 filamenty namiesto 9,5 filamentov namiesto 9,21 filamentov namiesto 9');
    const s = [said('The line drawn is 26.3 km long, so its climb would not fit 30.5 km. It was left off the frame; give "climb" to print one.'), said('Fits printers like the Bambu Lab A1, P1 and X1 or the Bambu Lab A2L and H2D, and bigger ones.'), kind('place_of_worship'), kind('something_new'), filament('Dark marine blue 2')]; check('sentences of the engine in Slovak', s[0].includes('26,3\u00a0km') && s[0].includes('30,5\u00a0km') && s[1] === 'Zmestí sa na tlačiarne ako Bambu Lab A1, P1 a\u00a0X1 alebo Bambu Lab A2L a\u00a0H2D a\u00a0na väčšie.' && s[2] === 'kostol' && s[3] === 'miesto' && s[4] === 'Tmavšia morská modrá 2', s.join(' | '));
    const top = { name: 'Babia Góra / Babia hora', 'name:pl': 'Babia Góra', 'name:sk': 'Babia hora' }, stones = { name: 'Śląskie Kamienie / Dívčí kameny', 'name:pl': 'Śląskie Kamienie', 'name:cs': 'Dívčí kameny' }, two = [nameOf(top, ''), nameOf(top, '', 'sk'), nameOf(top, 'pl', 'sk'), nameOf(stones, '', 'sk'), nameOf({ name: 'Vahrn - Varna' }, '', 'sk'), nameOf({ name: 'Wien', 'name:sk': 'Viedeň' }, '', 'sk')].join('|');
    const kept = { ...blank(), names: { ...blank().names, maker: 'sk' } }; check('a place with two names gets the Slovak one, then the Czech one', two === 'Babia Góra|Babia hora|Babia Góra|Dívčí kameny|Vahrn|Wien' && unpack(pack(kept)).names.maker === 'sk' && blank().names.maker === '', two);
    const mixed = ['\u1403\u1483\u1431\u140a\u1550\u152a\u1483 Arctic Bay', 'F\u00e8s \u2d3c\u2d30\u2d59 \u0641\u0627\u0633', '\u0426\u0440\u043d\u0430 \u0413\u043e\u0440\u0430 / Crna Gora', '\u02bbIolani Palace', '\u0126al Qormi', '\u00c5'].map(name => nameOf({ name }, '')).join('|'); check('of a name in several scripts the letters stay that can be printed', mixed === 'Arctic Bay|F\u00e8s|Crna Gora|\u02bbIolani Palace|\u0126al Qormi|\u00c5', mixed);
    check('dull Slovak names are left out', ['Ranný beh', 'Popoludňajší beh', 'Večerný beh v teréne', 'Obedná prechádzka', 'Nočná turistika', 'Nitra Beh', 'Vianočný beh'].map(nice).join('|') === '|||||Nitra|Vianočný beh');
    // the search knows Slovak names: its own list stands before the guesses of the service, and still answers when the service does not
    const lines = (await import(at('lang/sk-places.js'))).PLACES.split('\n'), odd = lines.filter(l => { const [name, local, land, lon, lat, sort = '', ...more] = l.split('|'); return !name || more.length || !/^([A-Z]{2})?$/.test(land) || !(Math.abs(lon) <= 180) || !(Math.abs(lat) <= 90) || !/^(t|p|\d+)?$/.test(sort) || local === name; }); check(`the Slovak names of ${lines.length} places`, !odd.length && lines.length > 500, few(odd));
    const spot = (name, lon, lat, countrycode, osm_value = 'city', osm_id = name) => ({ properties: { name, countrycode, osm_value, osm_type: 'N', osm_id }, geometry: { coordinates: [lon, lat] } }), real = globalThis.fetch, asked = [], show = r => r.map(p => `${p.name} (${p.detail})`).join(' | '); let down = false;
    const quick = { 'Vienna': [spot('Vienna', 16.37, 48.21, 'AT'), spot('Vienna', -77.27, 38.9, 'US')], 'Viedeň': [spot('Viedenka', 18, 48.4, 'SK', 'stream')], 'Vied': [spot('Viedma', -63, -40.8, 'AR')], 'Brat': [spot('Brattleboro', -72.6, 42.9, 'US', 'town'), spot('Bratislava', 17.11, 48.14, 'SK')], 'Volovec': [spot('Volovec', 19.76, 49.21, 'SK', 'peak')], 'Berlín': [spot('Berlin', 13.4, 52.52, 'DE'), spot('Berlín', -88.5, 13.5, 'SV', 'town')], 'Krakov': [spot('Krakov', 13.9, 50.1, 'CZ', 'hamlet'), spot('Kraków', 19.94, 50.06, 'PL')], 'Perm': [spot('Пермь', 56.2, 58, 'RU', 'city', 1), spot('Пермский край', 56, 59, 'RU', 'state', 2)], 'Čierny Balog': [spot('Čierny potok', 19, 48.7, 'SK', 'stream')] }, slow = { 'Čierny Balog': [{ name: 'Čierny Balog', display_name: 'Čierny Balog, okres Brezno, Banskobystrický kraj, 976 52, Slovensko', type: 'village', lon: '19.65', lat: '48.75', boundingbox: ['48.7', '48.8', '19.5', '19.8'] }] };
    globalThis.fetch = async a => { const u = new URL(a), q = u.searchParams.get('q'); asked.push(u); if (down) throw new TypeError('no answer'); return Response.json(!u.host.startsWith('photon') ? slow[q] || [] : { features: u.searchParams.get('lang') === 'en' && q === 'Perm' ? [spot('Perm', 56.2, 58, 'RU', 'city', 1)] : quick[q] || [] }); };
    try {
      const { searchPlace, lookUp } = await import('../src/core/data.js'), sk = { lang: 'sk' }, found = {}; for (const q of ['Viedeň', 'Vied', 'Brat', 'Volovec', 'Berlín', 'Krakov', 'Perm']) found[q] = show(await searchPlace(q, sk)); found.Vienna = show(await searchPlace('Vienna')); found.balog = show(await lookUp('Čierny Balog', sk)); const english = asked.filter(u => u.searchParams.get('q') === 'Vienna').map(u => u.searchParams.get('lang')).join(); down = true; found.down = show(await searchPlace('Viedeň', sk)); found.none = await searchPlace('Nikde', sk).then(show, e => said(e.message));
      const wien = 'Viedeň (Wien, Rakúsko) | Viedenské Nové Mesto (Wiener Neustadt, Rakúsko)', want = { 'Viedeň': `${wien} | Viedenka (Slovensko)`, 'Vied': `${wien} | Viedma (Argentína)`, 'Brat': 'Bratislava (Slovensko) | Bratsk (Rusko) | Brattleboro (Spojené štáty)', 'Volovec': 'Volovec (Slovensko) | Volovec (Volovets, Ukrajina)', 'Berlín': 'Berlín (Nemecko) | Berlín (Salvádor)', 'Krakov': 'Krakov (Kraków, Poľsko) | Krakov (Česko)', 'Perm': 'Perm (Rusko)', Vienna: 'Vienna () | Vienna ()', balog: 'Čierny Balog (okres Brezno, Banskobystrický kraj, Slovensko) | Čierny potok (Slovensko)', down: wien, none: 'Rýchle vyhľadávanie neodpovedá.' }, wrong = Object.keys(want).filter(k => found[k] !== want[k]);
      // two numbers on a Slovak house: the one of the street counts, and the house goes before the shop in it
      down = false; const house = (n, road, city, name = '', land = 'sk') => ({ name, display_name: [name, n, road, city].filter(Boolean).join(', '), category: name ? 'shop' : 'building', type: 'yes', lon: '21.25', lat: '48.72', address: { house_number: n, road, city, country_code: land } }); slow['Hlavná 37, Košice'] = [house('37/68', 'Hlavná', 'Košice'), house('105/37', 'Hlavná', 'Košice', 'Obuv'), house('105/37', 'Hlavná', 'Košice')]; slow['Ring 10, Wien'] = [house('10/3', 'Ring', 'Wien', '', 'at')]; slow['Hlavná 105/37'] = [house('105/37', 'Hlavná', 'Košice')];
      const doors = []; for (const q of ['Hlavná 37, Košice', 'Ring 10, Wien', 'Hlavná 105/37']) doors.push((await lookUp(q, { ...sk, all: true })).map(p => p.name).join(', ')); check('an address finds the house with the number of the street', doors.join(' | ') === 'Hlavná 37, Obuv, Hlavná 68 | Ring 10/3 | Hlavná 105/37', doors.join(' | '));
      check('the search finds places by their Slovak names', !wrong.length && english === 'en', wrong.map(k => `${k}: ${found[k]}`).join('; ') || Object.values(found).slice(0, 3).join('; '));
    } finally { globalThis.fetch = real; }
  }
}
const gone = []; for (const e of EXAMPLES) for (const k of ['', '-comma']) if (!await stat(new URL(`../assets/examples/${e.id}${k}.webp`, import.meta.url)).catch(() => null)) gone.push(e.id + k); check('every example has a picture with a point and one with a comma', !gone.length, few(gone));
const en = speaker(null); check('English stays as it is written', en.tx('Clear#choice') === 'Clear' && en.tx('{a} mm instead of {b}', { a: 120, b: 200 }) === '120 mm instead of 200' && en.said('Fits every common home printer.') === 'Fits every common home printer.' && en.number(0.4) === '0.4');
check('numbers and dates in both ways', fmtDate('2026-04-05') === '5 APR 2026' && fmtDate('2026-04-05', true) === '5. 4. 2026' && kmText(26.29) === '26.3' && kmText(26.29, true) === '26,3' && kmText(42.195, true) === '42,195');
end();
