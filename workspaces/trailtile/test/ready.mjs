// The ready maps of every country: enough of them, each one with its texts, its picture, its price and a design that opens, and which country a visitor gets. No internet.  node test/ready.mjs
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { check, end } from './check.mjs';
import { unpack, clean, pack } from '../src/core/design.js';
import { cost } from '../src/core/estimate.js';
import { unpackRoute, lineLength } from '../src/core/route.js';
import { drawFlag } from '../src/core/flags.js';
import { LANDS } from '../src/ui/lands.js';
import { CONFIG } from '../config.js';

const at = f => new URL(`../assets/ready/${f}`, import.meta.url), read = f => JSON.parse(readFileSync(at(f), 'utf8')), KINDS = ['race', 'hike', 'walk', 'long', 'building'], lands = Object.keys(LANDS), some = l => l.slice(0, 6).join(', ');
/** How large a WebP picture is, from its first bytes: [width, height]. */
const sizeOf = b => { if (b.toString('latin1', 0, 4) !== 'RIFF' || b.toString('latin1', 8, 12) !== 'WEBP') return [0, 0]; const k = b.toString('latin1', 12, 16); return k === 'VP8 ' ? [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff] : k === 'VP8X' ? [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)] : k === 'VP8L' ? [1 + (b.readUInt32LE(21) & 0x3fff), 1 + (b.readUInt32LE(21) >> 14 & 0x3fff)] : [0, 0]; };

// ------------------------------------------------------------------ the maps
const seen = new Map(), names = new Map(read('names.json').map(([id, ...n]) => [id, n]));
for (const land of lands) {
  const cards = read(`${land}.json`), maps = read(`${land}-maps.json`), bad = { texts: [], picture: [], design: [], price: [], route: [], name: [], twice: [] }, ways = cards.filter(c => c[1] !== 'building').length;
  for (const [id, kind, title, name, place, note, km, up, hours, grams, colours] of cards) {
    if (seen.has(id)) bad.twice.push(id); seen.set(id, land);
    // what stands on the card, in both languages, short enough for it and without a full stop
    if (!KINDS.includes(kind) || !title?.trim() || [name, place, note].some(t => !Array.isArray(t) || t.length !== 2 || t.some(s => !s?.trim() || s !== s.trim() || /[<>{}]|undefined|null|NaN/.test(s))) || note.some(s => s.length > 110 || /[^.]\.$/.test(s))) bad.texts.push(id);
    const f = at(`${land}/${id}.webp`), [w, h] = existsSync(f) ? sizeOf(readFileSync(f)) : [0, 0]; if (w !== 480 || h !== 360 || readFileSync(f).length > 90000) bad.picture.push(`${id} ${w} x ${h}`);
    if (!names.get(id)?.includes(name[0]) || !names.get(id).includes(name[1])) bad.name.push(id);
    let d = null; try { d = unpack(maps[id]); } catch { /* counted below */ }
    if (!d || JSON.stringify(clean(d)) !== JSON.stringify(clean(unpack(pack(d)))) || !d.title || !d.names || d.subtitle || d.frame?.runs?.length > 1) { bad.design.push(id); continue; }
    if (kind === 'building' ? d.route || !d.area || km : !d.route) bad.route.push(id);
    if (d.route) { const long = unpackRoute(d.route).reduce((s, l) => s + lineLength(l), 0) / 1000; if (![1, 2].some(n => Math.abs(long * n / km - 1) < (km > 1000 ? 0.3 : 0.2)) || d.route.seconds || d.route.date || d.route.until || !(up >= 0)) bad.route.push(`${id} ${long.toFixed(1)} for ${km}`); }      // there and back, and two laps, are drawn once; a trail across a country is drawn with fewer corners
    const p = cost({ hours, grams, colours }, CONFIG); if (!(p > 20 && p < 400) || !(hours > 0.5) || !(grams > 10) || !(colours >= 1 && colours <= 16)) bad.price.push(`${id} ${p}`);
  }
  check(`${land}: as many maps as the buttons say`, cards.length === LANDS[land] && Object.keys(maps).length === cards.length && readdirSync(at(land + '/')).length === cards.length, `${cards.length} cards, ${Object.keys(maps).length} designs`);
  check(`${land}: at least 50 runs, hikes and walks and 10 buildings`, ways >= 50 && cards.length - ways >= 10, `${ways} and ${cards.length - ways}`);
  check(`${land}: the first twelve show a little of everything`, KINDS.every(k => cards.slice(0, 12).some(c => c[1] === k)) && cards[0][1] === 'race');
  for (const [k, text] of [['texts', 'every card has its texts in both languages'], ['picture', 'every card has a picture of the right size'], ['name', 'the search knows every name'], ['design', 'every design opens, and nobody else\'s name is on it'], ['route', 'every route is as long as its card says, without a time and a date'], ['price', 'every map has a sensible price'], ['twice', 'nothing is there twice']]) check(`${land}: ${text}`, !bad[k].length, some(bad[k]));
  check(`${land}: a flag for its button`, land === 'world' || drawFlag(land.toUpperCase(), 14, 1.1).layers.length > 0);
}
// a ready map is named after its town and its way: the name of an event or of a marked trail can belong to somebody. Whoever ran there writes on the own piece what they like
const seenOf = id => { const land = LANDS[id.split('-')[0]] ? id.split('-')[0] : 'world'; return read(`${land}.json`).find(c => c[0] === id); }, EVENT = /mar[at]+h?[o\u00f3]n|\bUTMB\b|\bGR\s?\d|k[e\u00e9]kt[u\u00fa]r|ultra(balaton|trail)|st[i\u00ed]ha[c\u010d]k|sedmi[c\u010d]ka|\w(berg|see|steig|brocken|alster|hermanns)lauf\b/i, called = [...seen.keys()].filter(id => id !== 'world-marathon-athens' && EVENT.test(JSON.stringify(seenOf(id).slice(2, 6)))); check('no ready map has the name of an event or of a protected trail', !called.length, some(called));
const GONE = /je[s\u0161]t[e\u011b]d|kultur|liche|hundertwasser|reichstag|sagrada|opera house/i, still = [...seen.keys()].filter(id => { const c = seenOf(id); return c[1] === 'building' && GONE.test(JSON.stringify(c.slice(0, 4))); }); check('no building whose shape still belongs to somebody is for sale', !still.length, some(still));
check('the search has no map that is gone', [...names.keys()].every(id => seen.has(id)) && names.size === seen.size, `${names.size} names, ${seen.size} maps`);

// ------------------------------------------------------------------ whose maps a visitor sees
const memory = new Map(), was = { fetch: globalThis.fetch, zone: Intl.DateTimeFormat.prototype.resolvedOptions }; let zone = 'UTC', tongues = ['en'], answer = '';
globalThis.localStorage = { getItem: k => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, String(v)), removeItem: k => memory.delete(k) };
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { get languages() { return tongues; }, get language() { return tongues[0]; } } });
Intl.DateTimeFormat.prototype.resolvedOptions = function () { return { ...was.zone.call(this), timeZone: zone }; };
globalThis.fetch = async () => { if (answer === 'silent') return new Promise((_, no) => setTimeout(() => no(new Error('time is over')), 60)); if (!answer) throw new TypeError('no connection'); return { ok: true, text: async () => `fl=1\nip=192.0.2.1\nloc=${answer}\ntls=1\n` }; };
const { whereFrom, chooseLand, chosenLand, matching } = await import('../src/ui/country.js'), from = async (a, z = 'UTC', l = ['en']) => { answer = a; zone = z; tongues = l; return whereFrom(200); };
for (const [code, land] of [['SK', 'sk'], ['CZ', 'cz'], ['PL', 'pl'], ['HU', 'hu'], ['AT', 'at'], ['DE', 'de'], ['US', 'world'], ['FR', 'world'], ['JP', 'world']]) check(`a visitor from ${code}`, await from(code) === land, land);
check('without an answer the clock decides', await from('', 'Europe/Warsaw') === 'pl' && await from('', 'Europe/Vienna') === 'at' && await from('', 'America/New_York') === 'world');
check('one clock for Bratislava, Prague and Budapest: the language decides', await from('', 'Europe/Budapest', ['sk-SK', 'en']) === 'sk' && await from('', 'Europe/Prague', ['cs', 'en']) === 'cz' && await from('', 'Europe/Budapest', ['en']) === 'hu');
check('a server that does not answer keeps nobody waiting', await from('silent', 'Europe/Bratislava', ['sk']) === 'sk');
check('an address that says nothing (a hidden network)', await from('T1', 'UTC', ['cs-CZ']) === 'cz' && await from('XX', 'UTC', ['de-AT']) === 'at');
chooseLand('pl'); check('the own choice wins and is remembered', chosenLand() === 'pl' && await from('SK') === 'pl'); memory.set('trailtile.land', 'atlantis'); check('rubbish in the memory does no harm', chosenLand() === '' && await from('SK') === 'sk');

// ------------------------------------------------------------------ found by name
const list = read('names.json'), hits = (q, here) => matching(list, q, here).map(o => o.id);
check('the own country comes first', hits('maraton', 'sk')[0] === 'sk-kosice-42' && hits('maraton', 'cz')[0].startsWith('cz-') && hits('rysy', 'pl')[0] === 'pl-rysy' && hits('Rysy', 'sk')[0] === 'sk-rysy', some(hits('maraton', 'sk')));
check('only maps that fit', hits('Rysy', 'hu').length === 2 && !hits('qwertz', 'sk').length && !hits('ko', 'sk').length, some(hits('Rysy', 'hu')));
check('without accents, in both languages, by its place', hits('kosice', 'world')[0].startsWith('sk-') && hits('Eiffelova veža', 'sk')[0]?.startsWith('world-') && hits('eiffel tower', 'sk')[0]?.startsWith('world-') && hits('PRAZSKY HRAD', 'de')[0].startsWith('cz-'), some(hits('eiffel tower', 'sk')));
check('a famous one from abroad goes before a half fitting one at home', hits('London 42', 'sk')[0] === 'world-london-42' && hits('Schneeberg', 'sk')[0] === 'at-schneeberg');
check('a run is found by its town and the word for its length', hits('London marathon', 'sk')[0] === 'world-london-42' && hits('Ko\u0161ick\u00fd marat\u00f3n', 'sk')[0] === 'sk-kosice-42' && hits('Berlin marathon', 'de')[0] === 'de-berlin-42' && hits('polmarat\u00f3n', 'sk')[0] === 'sk-kosice-sena', some(hits('London marathon', 'sk')));
end();
