// The palettes: the route wins everywhere, houses stand out from their ground, texts can be read, and few filaments are enough, also for people who do not tell red from green.
import { PALETTES, GROUPS, FILAMENTS, palette, spoolOf, codeOf, colorsOf, looks, rgb, hex, contrast, readable, oneColour, clean, blank, unpack, resinOf } from '../src/core/design.js';
import { WALL } from '../src/ui/wall.js';
import { EXAMPLES } from '../src/ui/examples.js';
import { readFileSync } from 'node:fs';
import { clashes } from '../src/core/clash.js';
import { FLAG_INK } from '../src/core/flags.js';

let bad = 0, n = 0; const check = (what, ok, more = '') => { n++; if (!ok) bad++; console.log((ok ? 'ok   ' : 'BAD  ') + what, more); };
// How two kinds of colour blindness see a colour (Machado, Oliveira and Fernandes 2009)
const BLIND = { protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]], deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]] };
const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }, back = v => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
const seen = (h, m) => { const c = rgb(h).map(lin); return hex(m.map(r => back(Math.min(1, Math.max(0, r[0] * c[0] + r[1] * c[1] + r[2] * c[2]))))); }, blind = (a, b) => Math.min(...Object.values(BLIND).map(m => looks(seen(a, m), seen(b, m))));
const LAND = ['low', 'mid', 'high', 'peak', 'forest', 'forest2', 'water', 'stream'], TOWN = ['ground', 'road', 'wall', 'roof', 'flat', 'green', 'water'], INK = ['route', 'names', 'frame', 'label', 'accent'], f2 = v => v.toFixed(2);

check('every filament has its own name and colour', new Set(FILAMENTS.map(f => f[0])).size === FILAMENTS.length && new Set(FILAMENTS.map(f => f[1])).size === FILAMENTS.length, FILAMENTS.length + ' filaments');
check('filaments that are not plain say what they are', FILAMENTS.every(f => ['', 'silk'].includes(f[2]) && (f[2] === 'silk') === /Silk/.test(f[3]))); check('every filament is one spool with its name and number', FILAMENTS.every(f => /^PLA (Basic|Matte|Silk\+|Pure) [A-Z]/.test(f[3]) && f[4] > 10000 && f[4] < 20000 && spoolOf(f[1]) === `${f[3]} ${f[4]}` && codeOf(f[1].toUpperCase()) === f[4]) && new Set(FILAMENTS.map(f => f[4])).size === FILAMENTS.length && spoolOf('#123456') === '' && codeOf('#123456') === '');
check('flags are made of the same spools', Object.values(FLAG_INK).every(h => spoolOf(h)));
check('every palette has a name, a sentence and a group, and each id is there once', PALETTES.every(p => p.label && p.about && GROUPS[p.group]) && new Set(PALETTES.map(p => p.id)).size === PALETTES.length, PALETTES.length + ' palettes');
const links = ['wall', 'meadow', 'hiking', 'snow', 'glacier', 'forest', 'night', 'nordic', 'desert', 'autumn', 'dusk', 'rose', 'riso', 'blueprint', 'white', 'gold'];
check('the palettes that old links use are all there', links.every(id => palette(id).id === id && clean({ ...blank(), palette: id }).palette === id)); check('an unknown palette opens as the first one of old', palette('nothing').id === 'wall');

const shop = new Set(FILAMENTS.map(f => f[1])), few = [];
for (const p of PALETTES) {
  const c = colorsOf({ palette: p.id, colors: {} }), name = `palette ${p.id}: `, over = [...new Set([...LAND, ...TOWN])], count = roles => new Set(roles.concat(INK).map(r => c[r])).size;
  check(name + 'every colour is a filament', [...LAND, ...TOWN, ...INK].every(r => shop.has(c[r])));
  check(name + (p.snow ? 'tops without snow look like high ground' : 'its tops are free art, with snow or without'), c.bare === (p.snow ? c.high : c.peak) && c.bare === p.colors.bare && (!p.snow || c.peak !== c.high));
  if (p.group === 'one') { check(name + 'really everything has one colour, and the names have no outlines', oneColour(c) && new Set(Object.values(p.colors)).size === 1 && readable(c).every(b => b & 4)); few.push(p.id); continue; }
  const by = f => over.map(r => [f(c.route, c[r]), r]).sort((a, b) => a[0] - b[0])[0], [near, on] = by(looks), [dim, there] = by(blind);
  // red on dark rock is what 'wall' is known for: there the height of the line has to help those who do not tell red from grey
  check(name + 'the route wins everywhere', near >= 0.16 && dim >= (p.id === 'wall' ? 0.055 : 0.1), `closest: ${on} ${f2(near)}, for colour-blind people ${there} ${f2(dim)}`);
  const house = Math.min(looks(c.roof, c.ground), looks(c.flat, c.ground)); check(name + 'houses stand out from their ground, with a roof and without', house >= 0.12, f2(house));
  check(name + 'the text on the frame and on signs can be read', contrast(c.label, c.frame) >= 3.2, contrast(c.label, c.frame).toFixed(1));
  if (['nature', 'town'].includes(p.group)) check(name + 'water is told from the ground of a town', looks(c.water, c.ground) >= 0.12, f2(looks(c.water, c.ground)));
  const land = count(LAND), town = count(TOWN); check(name + 'few filaments', land <= 8 && town <= 8, `mountains ${land}, town ${town}`); if (land <= 6 && town <= 6) few.push(p.id);
}
check('most palettes need at most six filaments', few.length >= PALETTES.length * 0.65, `${few.length} of ${PALETTES.length}`);

const by = colors => colorsOf({ palette: 'meadow', colors }), art = colors => colorsOf({ palette: 'wall', colors }); check('tops without snow go along with a colour chosen by hand', by({ high: '#123456' }).bare === '#123456' && by({ peak: '#123456' }).bare === palette('meadow').colors.high && art({ peak: '#123456' }).bare === '#123456' && by({ high: '#123456', bare: '#654321' }).bare === '#654321');

// colours chosen by hand that can hardly be told apart: said once, with one way out that works
const F = Object.fromEntries(FILAMENTS), USED = { relief: { low: 0.2, mid: 0.25, high: 0.2, peak: 0.15, forest: 0.12, forest2: 0.04, water: 0.02, stream: 0.02 }, city: { ground: 0.5, road: 0.1, green: 0.1, water: 0.05, wall: 0.1, roof: 0.2, flat: 0.1 } }; for (const u of Object.values(USED)) Object.assign(u, { route: 0.02, frame: 0.2, label: 0.02, names: 0.02, accent: 0.02 });
const made = (id, style, colors, more) => clean({ ...blank(), palette: id, style, colors, ...more }), told = d => clashes(d, USED[d.style]), mend = d => { const q = told(d).find(q => q.fix); if (!q) return null; for (const r of q.fix.roles) d.colors[r] = q.fix.color; return d; }, styles = Object.keys(USED);
check('a palette never clashes, not even when all of it was chosen by hand', PALETTES.every(p => styles.every(s => { const { names, ...all } = p.colors; return !told(made(p.id, s, {})).length && !told(made(p.id, s, all)).length; })));
const petra = made('autumn', 'relief', { route: F['Marine blue'] }), [q] = told(petra); check('a blue route between blue rivers is told, and paler rivers are offered', q?.what === 'route' && q.on === 'water' && q.fix.part === 'water' && q.fix.how === 'paler' && shop.has(q.fix.color), q?.fix.color); mend(petra); check('that is enough, and the route stays as it was chosen', !told(petra).length && petra.colors.route === F['Marine blue'] && petra.colors.stream === petra.colors.water);
check('rivers in the colour of the route: the route gives way', told(made('hiking', 'city', { water: F.Red }))[0]?.fix.part === 'route'); check('letters in the colour of the frame are told, and the other letters are offered', told(made('white', 'relief', { label: F['Ivory white'] }))[0]?.fix.color === F.Red); check('pale names on pale ground are told', told(made('oldtown', 'city', { names: F['Ivory white'] }))[0]?.what === 'names'); check('one colour for everything is no mistake', !told(made('plaster', 'city', {})).length && !told(made('meadow', 'relief', Object.fromEntries(Object.keys(palette('meadow').colors).map(r => [r, F['Ivory white']])))).length);
let long = 0, left = []; for (const p of PALETTES) for (const s of styles) for (const [name, h, kind] of FILAMENTS) { if (kind) continue; const d = made(p.id, s, { route: h }); let k = 0; while (k < 6 && told(d).length && mend(d)) k++; long = Math.max(long, k); if (told(d).length) left.push(`${p.id} ${s} ${name}`); } check('every route colour on every palette is right after at most two repairs', long <= 2 && !left.length, `${long}, ${left.length} left: ${left.slice(0, 4).join(', ')}`);
check('a resin map: only what is glued in has a colour', told(made('meadow', 'relief', { route: F['Marine blue'] }, { detail: 'resin' })).every(q => ['water', 'resin'].includes(q.on)));
// what the site shows can be bought: the wall of the start page, the examples and every ready map
const SITE = [...WALL.map(w => ['wall', w[0], w[1]]), ...EXAMPLES.map(e => ['example', e.id, e.design]), ...['sk', 'cz', 'pl', 'hu', 'at', 'de', 'world'].flatMap(c => Object.entries(JSON.parse(readFileSync(new URL(`../assets/ready/${c}-maps.json`, import.meta.url), 'utf8'))).map(([id, code]) => ['ready', id, code]))].map(([where, id, code]) => [where + ' ' + id, unpack(code)]);
const strange = SITE.flatMap(([id, d]) => Object.entries(colorsOf(d)).filter(([r, h]) => r !== 'resin' && !FILAMENTS.some(f => f[1] === h) && !(d.detail === 'resin' && h === resinOf(d))).slice(0, 1).map(q => `${id}: ${q.join(' ')}`));
check('every map of the site is printed from filaments of the list', SITE.length > 500 && !strange.length, `${SITE.length} maps, ${strange.length} not: ${strange.slice(0, 4).join(', ')}`);
console.log(bad ? `${bad} of ${n} checks failed` : `All ${n} checks passed`); process.exit(bad ? 1 : 0);
