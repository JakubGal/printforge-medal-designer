// Picking buildings: the marks, the tourist map, small maps, own 3D models and the words for all of it. No browser, no internet.  node test/picks.mjs
import { readFile } from 'node:fs/promises';
import { check, end } from './check.mjs';
import { markOf, looks, setMark, mark, tick, named, showName, rows, step, next, around, beside, MOST } from '../src/ui/marks.js';
import { blank, clean, pack, unpack, LEAST_WIDTH } from '../src/core/design.js';
import { typeOf, hashOf, readOwn, ownName, TYPES } from '../src/core/own.js';
import { isBuilding, widthFor, spanOf } from '../src/core/data.js';
import { strToU8, zipSync } from '../vendor/fflate.js';

const src = f => readFile(new URL('../' + f, import.meta.url), 'utf8'), fresh = (o = {}) => clean({ ...blank(), ...o, tour: { ...blank().tour, ...o.tour } });
const dom = { id: 'w22895889', at: [21.2581501, 48.7202755], name: 'D\u00f3m sv\u00e4tej Al\u017ebety', kind: 'church', fame: 0.86, on: '', big: 1, size: 62, h: 52 }, house = { id: 'w1', at: [21.26, 48.721], name: '', kind: 'house', fame: 0, on: '', big: 1, size: 12, h: 8 };

// ------------------------------------------------------------------ marks
let d = fresh(); mark(d, dom); let l = looks(d, dom); check('Mark it: in colour, with its name', l.color && l.label && l.on === 'mark' && l.name === dom.name && d.marks.length === 1);
mark(d, dom); check('... and a second time takes everything back', !d.marks.length && !looks(d, dom).color && !looks(d, dom).label);
mark(d, house); check('a house without a name gets only the colour', looks(d, house).color && !looks(d, house).label); setMark(d, house, { name: 'Na\u0161a chalupa' }); showName(d, house, true); check('... and a name of one\u2019s own', named(d, house) && markOf(d, house).name === 'Na\u0161a chalupa');
d = fresh(); setMark(d, dom, { big: 1.5 }); setMark(d, dom, { big: 1 }); check('back to the real size leaves nothing behind', !d.marks.length); setMark(d, dom, { hide: true }); check('left out of the map', looks(d, dom).hide && d.marks[0].hide && !named(d, dom)); setMark(d, dom, { hide: false }); check('... and put back', !d.marks.length);
d = fresh(); mark(d, dom); check('the same building under another number', markOf(d, { ...dom, id: 'r77' }) === d.marks[0] && markOf(d, { ...house, id: 'r78' }) === null);
d = fresh(); for (let i = 0; i < MOST; i++) mark(d, { ...house, id: 'w' + (100 + i), at: [21 + i / 1000, 48] }); check(`a map is full with ${MOST} marks and says so`, d.marks.length === MOST && mark(d, dom) === false && mark(d, { ...house, id: 'w100', at: [21, 48] }) !== false);
d = clean(d); check('... and the design keeps all of them', d.marks.length === MOST - 1);

// ------------------------------------------------------------------ the tourist map
const up = { ...dom, on: 'tour', big: 1.6 }; d = fresh({ tour: { on: true } }); l = looks(d, up); check('a landmark is bigger and has its name', l.on === 'tour' && l.big === d.tour.big && l.label && l.color === d.tour.color && !d.marks.length);
mark(d, up); check('... and can lose its colour, but not its size', !looks(d, up).color && looks(d, up).big === d.tour.big && looks(d, up).label); mark(d, up); check('... and get it back', looks(d, up).color && !d.marks.length);
tick(d, up, false); check('without its tick it stays ordinary', d.tour.off.includes(dom.id) && !d.marks.length && looks(d, dom).on === ''); tick(d, dom, true); check('... until it gets the tick again', !d.tour.off.length && !d.marks.length);
setMark(d, up, { big: 3 }); check('one can be bigger than the others', looks(d, up).big === 3 && looks(d, up).label && d.marks.length === 1); setMark(d, up, { big: d.tour.big }); check('... and like them again', !d.marks.length);
tick(d, house, true); check('a house that somebody ticks looks like the landmarks', looks(d, house).big === d.tour.big && looks(d, house).on === 'mark'); d.tour.on = false; check('without the tourist map only the marked house stands out', looks(d, dom).on === '' && looks(d, house).on === 'mark');
check('a bridge is not made bigger by itself', looks(fresh({ tour: { on: true } }), { ...dom, kind: 'bridge' }).on === '');
d = fresh({ tour: { on: true } }); mark(d, house); const list = rows(d, [up, { ...dom, id: 'w5', at: [21.3, 48.7], on: '', name: 'Kaplnka', fame: 0.3 }, { ...house, on: 'mark' }]); check('the list: marked ones, landmarks that stand out, then the others', list.map(r => r.p.id).join() === 'w1,w22895889,w5' && list.map(r => r.up).join() === 'true,true,false', list.map(r => r.p.id).join());
check('one that was marked just now is in the list before the engine answers', rows(d, []).length === 1 && rows(d, [])[0].p.id === 'w1');

check('a building at the edge is only part of the map with its middle', !beside([0, 0], [-50, -40, 50, 50]) && !beside([50, -40], [-50, -40, 50, 50]) && beside([50.1, 0], [-50, -40, 50, 50]) && beside([0, -41], [-50, -40, 50, 50]));

// ------------------------------------------------------------------ names
d = fresh({ title: dom.name }); mark(d, dom); check('a name that is the title as well stands only on the frame', looks(d, dom).label && !named(d, dom)); showName(d, dom, true); check('... unless somebody wants it on the map too', named(d, dom) && d.names.on['mark:' + dom.id] === true);
mark(d, dom, false); check('taking the mark back forgets that', !Object.keys(d.names.on).length && !d.marks.length);

// ------------------------------------------------------------------ links and files
d = fresh({ tour: { on: true, big: 2.2 }, area: { center: dom.at, width: 25 } }); mark(d, house); setMark(d, house, { model: 'own:' + 'a1'.repeat(12), big: 2 }); const back = unpack(pack(d)); check('a link carries marks, the tourist map and a tiny area', JSON.stringify([back.marks, back.tour, back.area]) === JSON.stringify([clean(d).marks, clean(d).tour, clean(d).area]) && back.marks[0].model.startsWith('own:'), JSON.stringify(back.marks[0]));
const enc = new TextEncoder(), stl = new Uint8Array(84 + 50 * 3); new DataView(stl.buffer).setUint32(80, 3, true); const glb = new Uint8Array(24); glb.set(enc.encode('glTF')); new DataView(glb.buffer).setUint32(4, 2, true);
const kinds = { stl, 'stl with words': enc.encode('solid house\n facet normal 0 0 1\n  outer loop\n   vertex 0 0 0\n   vertex 1 0 0\n   vertex 0 1 0\n  endloop\n endfacet\nendsolid'), obj: enc.encode('# made here\no house\nv 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n'), '3mf': zipSync({ '3D/3dmodel.model': strToU8('<model/>') }), glb };
check('files are known by what is in them, not by their name', Object.entries(kinds).every(([k, b]) => k.startsWith(typeOf(b)) && typeOf(b)), Object.values(kinds).map(typeOf).join()); check('... and others are turned away', [enc.encode('<gpx></gpx>'), enc.encode('hello'), zipSync({ 'run.gpx': strToU8('<gpx/>') }), new Uint8Array(3)].every(b => typeOf(b) === ''));
const h = [await hashOf(stl), await hashOf(glb), await hashOf(stl)]; check('the same file has the same number', h[0] === h[2] && h[0] !== h[1] && /^[0-9a-f]{24}$/.test(h[0])); check('without a browser there are no kept files, and no error', await readOwn(h[0]) === null && await ownName(h[0]) === null);

// ------------------------------------------------------------------ how much land
const all = []; for (let m = LEAST_WIDTH; m < 400000; m *= 1.02) all.push(step(m)); check('widths only grow, in round steps', all.every((v, i) => !i || v >= all[i - 1]) && step(3) === LEAST_WIDTH && step(62.3) === 62 && step(148) === 150 && step(337) === 340 && step(1234) === 1200, `${LEAST_WIDTH} m to ${all.at(-1) / 1000} km`);
{ const go = (w, way, n) => { const l = [w]; while (n--) l.push(next(l.at(-1), way)); return l; }, up = go(LEAST_WIDTH, 1, 100), down = go(up.at(-1), -1, 100); check('the arrow keys get through every width and back', up.every((v, i) => !i || v > up[i - 1]) && up[1] === LEAST_WIDTH + 1 && down.at(-1) === LEAST_WIDTH && next(LEAST_WIDTH, -1) === LEAST_WIDTH && next(400000, 1) === 400000 && next(2600, 1) === 2700, `${up.slice(0, 4)} … ${up.slice(-3)}, back to ${down.at(-1)}`); }
check('a statue, a house, a cathedral, a tower and a castle', [{ size: 3 }, { size: 12, h: 8 }, dom, { size: 14, h: 50 }, { size: 300 }].map(b => around(b).only).join() === '30,30,105,77,510', [{ size: 3 }, { size: 12, h: 8 }, dom, { size: 14, h: 50 }, { size: 300 }].map(b => around(b).only).join());
check('building, street and quarter are three different widths', [3, 12, 62, 300].every(size => { const a = around({ size }); return a.only < a.street && a.street < a.quarter; })); check('the design allows that', clean({ ...blank(), area: { center: dom.at, width: 2 } }).area.width === LEAST_WIDTH);
const place = (sort, kind, m = 0, id = 'w9') => ({ name: 'x', sort, kind, id, lon: 21, lat: 48, box: m ? [21 - m / 149000, 48 - m / 222640, 21 + m / 149000, 48 + m / 222640] : null });
const yes = [place('place', 'house'), place('building', 'apartments', 40), place('tourism', 'viewpoint', 15), place('amenity', 'place_of_worship', 62), place('historic', 'castle', 300)], no = [place('place', 'city', 9000), place('highway', 'residential', 300), place('natural', 'peak'), place('tourism', 'viewpoint', 0, ''), place('historic', 'castle', 900)];
check('an address, a tower and a church are buildings, a town, a street and a hill are not', yes.every(isBuilding) && !no.some(isBuilding), yes.map(isBuilding) + ' ' + no.map(isBuilding)); check('a search for a building starts close', yes.every(p => { const w = widthFor(p, {}); return w >= 30 && w <= 520 && Math.abs(w / around({ size: spanOf(p) || 40 }).only - 1) < 0.05; }), yes.map(p => widthFor(p, {})).join());

// ------------------------------------------------------------------ words
const card = await src('src/ui/card.js'), keys = name => [...(new RegExp(`const ${name} = \\{([\\s\\S]*?)\\};`).exec(card)?.[1] || '').matchAll(/(?:'([^']+)'|(\w+)): tx\(/g)].map(m => m[1] || m[2]), why = keys('WHY'), what = keys('WHAT');
const reasons = [...(await src('src/core/stand.js')).matchAll(/\bno = '([^']+)'/g)].map(m => m[1]); check('every reason why a building is missing has a sentence', reasons.length > 1 && reasons.every(r => why.includes(r)) && why.every(r => reasons.includes(r)), reasons.join(' | '));
const osm = await src('src/core/osm.js'), sights = (/in one word: ([a-z ]+), else/.exec(osm)?.[1] || '').split(' '), plain = [...(/const KINDS = new Map\(([\s\S]*?)\.flatMap/.exec(osm)?.[1] || '').matchAll(/(\w+): '/g)].map(m => m[1]); check('every kind of building has a word', sights.length > 12 && plain.length > 8 && [...sights, ...plain, 'other'].every(k => what.includes(k)), [...sights, ...plain].filter(k => !what.includes(k)).join() || `${what.length} kinds`);
check('the page asks for the files that can be read', TYPES.every(t => card.includes('.' + t)) && /accept: '\.stl,\.obj,\.3mf,\.glb'/.test(card)); check('no text still says 30 m', ![card, await src('src/ui/places.js'), await src('src/ui/map.js'), await src('src/ui/panels.js'), await src('llms.txt').catch(() => '')].some(t => /\b30 ?m\b(?!m)/.test(t)));
end();
