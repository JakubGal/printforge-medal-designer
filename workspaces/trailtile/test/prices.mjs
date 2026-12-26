// What the page says about price and hours while a map is still being made: never a number that grows with every tile.  node test/prices.mjs
import { check, end } from './check.mjs';
import { CONFIG } from '../config.js';
import { DETAIL, blank, clean } from '../src/core/design.js';
import { addTile, arrange, setShape, stepsOf } from '../src/core/tiles.js';
import { likely, resized } from '../src/core/estimate.js';
import { layout } from '../src/core/layout.js';
import { fit, nozzleOf, tooWide } from '../src/core/printers.js';
import { Prices } from '../src/ui/prices.js';

/** An estimate like the engine's. tiles: how many are there, missing: how many are still to come. */
const one = (price, hours, tiles = 0, missing = 0) => ({ standard: { detail: 'standard', price, hours, grams: price * 3, solid: 60000, hollow: 90000, edge: 40000, changes: 200, waste: 20000, colours: 6, most: 5, missing, ...(tiles ? { tiles: Array.from({ length: tiles }, () => ({ hours: hours / tiles })) } : {}) } });
const est = (...a) => { const { standard } = one(...a); return { standard, fine: { ...standard, detail: 'fine', price: standard.price * 2, hours: standard.hours * 3 }, resin: { detail: 'resin', price: standard.price * 1.5, hours: 5, ml: 200, grams: 50, pieces: 2 * Math.max(1, (standard.tiles?.length || 0) + standard.missing), prints: 1, most: 3, colours: 4 } }; };
const map = (x = {}, how) => { const d = clean({ ...blank(), area: { center: [20.1, 49.2], width: 12000 }, ...x }); if (how) arrange(d, how, 'more'); return clean(d); };
const seen = (P, d) => P.of(d, d.detail)?.price;

{ // a map that is opened for the first time
  const P = new Prices(CONFIG), d = map({ detail: 'fine' }, 'row3'), said = []; P.ask(d); said.push(seen(P, d));
  P.take({ estimate: est(63, 20, 1, 2), later: true, rough: true }); said.push(seen(P, d)); check('a first tile without its houses says no price', said.every(v => v === undefined) && !P.sure(d));
  P.take({ estimate: est(100, 30, 3) }); check('all tiles are there: the right price', seen(P, d) === 200 && P.sure(d) && P.of(d, 'fine').exact && !P.of(d, 'standard').exact, `${seen(P, d)}`);
}
{ // with its houses the first tile is good enough for a forecast, and that stays the same until the end
  const P = new Prices(CONFIG), d = map({}, 'flower7'), said = new Set(); P.ask(d); P.take({ estimate: est(280, 70, 1, 6), later: true }); said.add(seen(P, d)); P.take({ estimate: est(301, 75, 7), later: true }); said.add(seen(P, d));
  check('one forecast, however many tiles have come', said.size === 1 && said.has(280) && !P.sure(d)); P.take({ estimate: est(305, 76, 7) }); check('and then the sum of all of them', seen(P, d) === 305 && P.sure(d));
}
{ // more tiles, less tiles, other sizes and shapes of a map that was counted
  const P = new Prices(CONFIG), d = map(); P.ask(d); P.take({ estimate: est(66, 14) }); const three = map({}, 'row3'), said = [seen(P, three)]; check('three tiles are likely to cost as much as three', said[0] === 198 && Math.abs(P.of(three, 'standard').hours - 42) < 0.01 && !P.sure(three) && P.sure(d), `${said[0]}`);
  check('every tile has its hours', P.of(three, 'standard').tiles.length === 3 && P.of(three, 'standard').tiles.every(t => Math.abs(t.hours - 14) < 0.01)); check('all levels of detail have a forecast', Object.keys(DETAIL).every(k => P.of(three, k).price > 100) && P.of(three, 'resin').pieces === 6);
  P.ask(three); P.take({ estimate: est(126, 30, 1, 2), later: true, rough: true }); P.take({ estimate: est(190, 40, 2, 1), later: true }); check('what comes meanwhile does not change it', seen(P, three) === 198); P.take({ estimate: est(207, 43, 3) }); check('the last tile brings the right number', seen(P, three) === 207 && P.sure(three));
  check('and back to one tile it is there at once, black', seen(P, d) === 66 && P.sure(d)); const less = clean(structuredClone(three)); less.tiles = less.tiles.slice(0, 2); check('a tile less costs less', seen(P, clean(less)) === 138, `${seen(P, clean(less))}`);
  const R = new Prices(CONFIG), real = est(1, 1); for (const k in real) if (k !== 'resin') real[k] = resized(real[k], 1, CONFIG); R.ask(d); R.take({ estimate: real }); const small = map({ size: 120 }), square = map(); setShape(square, 'square'); const wide = clean({ ...square, size: 200 }), l = [small, d, wide].map(q => seen(R, q)); check('smaller is cheaper, a square of the same width dearer', l[0] < l[1] && l[1] < l[2], l.join(', '));
  P.forget(); check('another map starts without a price', seen(P, map({ area: { center: [14.4, 50.1], width: 3000 } })) === undefined && seen(P, three) === 207);
}
{ // somebody changes the map while it is built
  const P = new Prices(CONFIG), a = map(), b = map({ size: 160 }); P.ask(a); P.take({ estimate: est(66, 14) }); const old = P.of(b, 'standard'); check('the numbers of the old map are not taken for those of the new one', !P.sure(b) && old.price < 66); P.ask(b); P.take({ estimate: est(51, 9) }); check('each map keeps its own', seen(P, a) === 66 && seen(P, b) === 51 && P.sure(a) && P.sure(b));
}
{ const e = est(66, 14).standard, d = map(), k = likely(e, d, map({ size: 160 }), CONFIG); check('one tile in another size counts like in the room', Math.abs(k.hours - resized(e, 0.8, CONFIG).hours) < 1e-9 && likely(e, d, map({ title: 'Rysy' }), CONFIG) === e && likely(undefined, d, d, CONFIG) === undefined); }

{ // more tiles can show a town larger, or more of it: larger, its houses are drawn one by one, and that takes longer
  const d = map({ style: 'city', detail: 'fine', area: { center: [18.9, 48.46], width: 1700 } }), e = resized({ ...est(1, 1).fine, town: true, near: false, scale: layout(d).scale }, 1, CONFIG), of = how => { const q = clean(structuredClone(d)); arrange(q, 'flower7', how); return likely(e, d, clean(q), CONFIG).price / e.price; }, near = map({ ...d, area: { ...d.area, width: 700 } });
  check('the same town larger costs more than so many tiles, more of the town does not', of('finer') > 8 && of('finer') < 12 && Math.abs(of('more') - 7) < 0.2, `${of('finer').toFixed(1)} and ${of('more').toFixed(1)} times`); check('and so does a smaller piece of the town', likely(e, d, near, CONFIG).price > e.price * 1.15, `${likely(e, d, near, CONFIG).price} after ${e.price}`);
}

// ---- my own printer: of several tiles the width of one of them counts
const PLATES = { 'A1 mini': [180, 180], Ender: [220, 220], MK4S: [250, 210], P1S: [256, 256], H2S: [340, 320] };
for (const [shape, hows] of Object.entries({ hexagon: ['row3', 'flower3', 'flower7'], square: ['row2', 'grid2', 'grid3x2', 'grid3'], poster: ['row2', 'grid2', 'grid3x2'] })) {
  const bad = []; let n = 0; for (const how of hows) for (const size of [120, 200, 'most']) for (const detail of Object.keys(DETAIL)) for (const [name, plate] of Object.entries(PLATES)) for (const many of [1, 4, 0]) {
    const d = map({ detail }); if (shape !== 'hexagon') setShape(d, shape); d.size = size === 'most' ? 999 : size; const all = clean(d); arrange(all, how, 'more'); const was = clean(all), m = { plate, nozzles: [nozzleOf(was)], many, colors: [] }, q = clean(fit(clean(structuredClone(was)), m, 6)), most = many || 6; n++;
    if (tooWide(q, plate, most) || JSON.stringify(q.tiles) !== JSON.stringify(was.tiles) || q.size > was.size || q.area.width !== was.area.width || (!tooWide(was, plate, Math.min(6, most)) && q.size !== was.size)) bad.push(`${how} ${size} ${detail} ${name} ${many}: ${was.size} to ${q.size}, ${stepsOf(q).length} tiles`);
  }
  check(`${shape}: every tile lies on the plate, and the picture keeps its tiles and its land`, !bad.length, bad.length ? bad.slice(0, 4).join('; ') : `${n} pictures`);
}
{ const d = map(); addTile(d, [1, 0]); addTile(d, [0, 1]); const one = map(), P = PLATES['A1 mini']; check('three tiles need no other plate than one', tooWide(clean(d), P, 5) === tooWide(one, P, 5) && tooWide(one, P, 5) > 100, `${tooWide(one, P, 5)} mm on 180 x 180`); }
end();
