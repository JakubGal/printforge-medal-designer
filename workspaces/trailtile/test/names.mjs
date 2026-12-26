// Names on real maps: none covers the run, another name, or a building people know; switching one off, moving one or adding one leaves the others where they are.
// As many names as somebody wants stand there, as long as they fit.   node test/names.mjs   (needs the internet for the map data)
import { check, end } from './check.mjs';
import { blank, clean, unpack, readable, colorsOf, SIGNS } from '../src/core/design.js';
import { EXAMPLES } from '../src/ui/examples.js';
import { kernel } from '../src/core/kernel.js';
import { platform, readAsset } from '../src/core/platform-node.js';
import { Builder } from '../src/core/builder.js';
import { heightAt, loadArea, within } from '../src/core/scene.js';
import { candidates, dig, placeNames } from '../src/core/names.js';
import { loadFont } from '../src/core/text.js';

const K = await kernel(readAsset), B = new Builder({ K, ...platform, paintSize: 600 }), font = await loadFont('clear', readAsset), of = id => unpack(EXAMPLES.find(e => e.id === id).design), D = blank(), town = (center, width, o) => ({ ...D, style: 'city', area: { center, width }, detail: 'fine', size: 200, ...o });
const MAPS = { mountains: of('tatry'), 'rocky towers': of('trecime'), 'mountains in steps': of('snowdon'), 'mountains, fine': { ...of('tatry'), detail: 'fine' }, 'mountains, 90 mm': { ...of('tatry'), size: 90, detail: 'fine' }, 'a small circle': { ...of('tatry'), shape: 'circle', size: 150 }, city: of('praha'), 'castle town': town([18.04, 48.894], 1600, { palette: 'nordic' }), 'old town': town([20.589, 49.026], 1100, { palette: 'hiking', detail: 'standard' }) }, times = [];
let feet = 0; for (const [name, design] of Object.entries(MAPS)) {
  const d = clean({ ...design, show: { ...design.show, buildings: false } }), b = await B.build(d), { lay, land } = b, gr = land.gr.was || land.gr, area = await loadArea(d, platform, lay), list = candidates(d, lay, area, gr), city = d.style === 'city';
  const put = (names, sign = null) => { const t = performance.now(), r = placeNames(clean({ ...d, names: { ...d.names, sign, ...names } }), lay, gr, list, font, city ? land.reg.buildings || [] : [], land.paint, [], { deck: land.reg.deck }); times.push(performance.now() - t); return r; };
  const rings = i => i.plate ? [i.plate, ...i.parts.filter(p => p.ink).flatMap(p => p.rings)] : i.parts.flatMap(p => p.rings), spot = i => `${i.x.toFixed(2)} ${i.y.toFixed(2)}`, bad = [], said = [], moved = [];
  for (const sign of [null, ...Object.keys(SIGNS)]) K.sync(() => {
    const items = put({}, sign), run = land.reg.route?.length ? K.section(land.reg.route) : null, S = items.map(i => K.section(rings(i))), at = `${sign || 'automatic'}`; said.push(items.length);
    items.forEach((i, k) => {
      const letters = K.section(i.plate ? [i.plate] : i.parts.filter(p => !p.stay).flatMap(p => p.rings)); if (run && letters.intersect(run).area() > 0.01) bad.push(`${at}: ${i.text} covers the run`); if (letters.subtract(K.section([lay.inner])).area() > 0.01) bad.push(`${at}: ${i.text} hangs over the edge`);
      for (let q = 0; q < k; q++) if (S[k].offset(0.4, 'Round', 2, 8).intersect(S[q]).area() > 0.01) bad.push(`${at}: ${i.text} touches ${items[q].text}`); const c = list.find(c => c.id === i.id); if (!c.ring && !c.lines && i.plate && within(i.plate, ...c.at)) bad.push(`${at}: ${i.text} covers its own place`);
    });
  });
  check(`${name}: names keep clear of the run, of each other and of the edge`, !bad.length, bad.length ? bad.slice(0, 4).join('; ') : `${said.join(', ')} names`);
  // on a slope the letters of a line stand on one level, and the ground makes room for them
  if (!city && !gr.flat) {
    const tall = []; for (const names of [{}, { count: 8 }]) { const all = put(names), soil = dig(gr, all.flatMap(i => i.shelf || [])), Z = soil.H ? (x, y) => { const s = soil.step; return soil.lv.low + Math.floor((heightAt(soil.G, soil.H, x, y) - soil.lv.low) / s + 1e-6) * s; } : (x, y) => heightAt(soil.G, soil.Z, x, y);
      for (const i of all) for (const p of i.parts) if (!p.stay && !p.halo) for (const r of p.rings) { const zs = r.map(q => Z(...q)), z = Math.min(...zs), h = Math.max(...zs); if (p.to - z > gr.lv.names + 0.4 + i.cap * 0.75) tall.push(`${i.text}: a letter stands ${(p.to - z).toFixed(1)} mm above the ground`); if (h > p.to - gr.lv.names / 2) tall.push(`${i.text}: a letter lies ${(h - p.to).toFixed(1)} mm below the ground`); } }
    check(`${name}: every line of a name stands on one level and close to the ground`, !tall.length, tall.length ? `${tall.length} letters, ${tall.slice(0, 3).join('; ')}` : `${put({}).filter(i => i.shelf?.length).length} names with a level spot in the slope`);
  }
  // as many names as somebody wants, always the same ones first: one less takes away one, and no other moves
  const named = names => put(names).filter(i => i.cap), odd = [], steps = []; { let last = null; for (let n = 0; n <= 12; n++) { const r = put({ count: n }), on = r.filter(i => i.cap), here = new Map(on.map(i => [i.id, spot(i)])); if (on.length !== n && !(on.length < n && r.short)) odd.push(`${on.length} names instead of ${n}`); if (last) { const gone = [...last].filter(([id, p]) => here.get(id) !== p); if (gone.length || here.size > last.size + 1) odd.push(`${n - 1} and ${n} names differ in more than one: ${gone.map(g => g[0]).join(', ')}`); } last = here; steps.push(on.length); } }
  const auto = named({}); if (named({ count: auto.length }).map(i => i.id + spot(i)).join() !== auto.map(i => i.id + spot(i)).join()) odd.push('the names chosen by themselves are not the first ones'); check(`${name}: as many names as somebody wants`, !odd.length && steps[1] === 1, odd.length ? odd.slice(0, 3).join('; ') : `${auto.length} by themselves, up to ${steps.at(-1)}`);
  // heights in feet for whoever reads miles, and in metres again afterwards, on the same map and with the same memory of places
  if (!city) {
    const high = units => placeNames(clean({ ...d, units, names: { ...d.names, heights: true, count: 6 } }), lay, gr, list, font, [], land.paint, [], { deck: land.reg.deck }).filter(i => i.kind === 'peak' && i.cap).map(i => { const c = list.find(q => q.id === i.id); return [i.text, String(Math.round(c.ele * (units === 'mi' ? 3.28084 : 1)))]; }).filter(([t]) => /\d$/.test(t)), all = ['km', 'mi', 'km'].map(high), wrong = all.flat().filter(([t, h]) => !t.endsWith(' ' + h)); if (all[1].length) feet++;
    check(`${name}: heights in metres, in feet and in metres again`, !wrong.length && String(all[0]) === String(all[2]), wrong.length ? wrong.slice(0, 3).map(w => w.join(' instead of ')).join('; ') : all[1].slice(0, 2).map(q => q[0]).join(', '));
  }
  // one change moves nothing else
  const all = auto, was = new Map(all.map(i => [i.id, spot(i)])), others = (items, but, what) => { for (const i of items) if (i.id !== but && was.has(i.id) && was.get(i.id) !== spot(i)) moved.push(`${what}: ${i.text} moved`); for (const id of was.keys()) if (id !== but && !items.some(i => i.id === id)) moved.push(`${what}: ${id} is gone`); };
  for (const i of all) for (const count of [null, all.length - 1]) { const r = named({ on: { [i.id]: false }, count }); others(r, i.id, `without ${i.text}`); if (r.some(q => q.id === i.id)) moved.push(`${i.text} is still there`); if (r.length !== all.length - 1) moved.push(`without ${i.text}: ${r.length} instead of ${all.length - 1}`); }
  const next = list.filter(c => !was.has(c.id) && within(lay.inner, ...c.at, 3)).slice(0, 5); for (const c of next) for (const count of [null, all.length]) others(named({ on: { [c.id]: true }, count }), c.id, `with ${c.name}`);
  // an own place far from all names, and one beside the map
  { const S = lay.innerW, free = Array.from({ length: 400 }, (_, i) => [lay.box[0] + (i % 20 + 0.5) * S / 20, lay.box[1] + ((i / 20 | 0) + 0.5) * S / 20]).filter(p => within(lay.inner, ...p, S * 0.06)).map(p => [p, Math.min(...all.map(i => Math.hypot(Math.max(i.x - p[0], p[0] - i.x - i.w, 0), Math.max(i.y - p[1], p[1] - i.y - i.h, 0))))]).sort((p, q) => q[1] - p[1])[0][0];
    for (const [what, at] of [['an own place', free], ['an own place outside', [lay.box[2] + S * 0.3, lay.mid[1]]]]) { const [lon, lat] = lay.placement.toLonLat(...at), own = [{ id: 'x', text: 'Hut', lon, lat, kind: 'dot' }], e = clean({ ...d, names: { ...d.names, own } }); others(placeNames(e, lay, gr, candidates(e, lay, area, gr), font, city ? land.reg.buildings || [] : [], land.paint, [], { deck: land.reg.deck }), 'own:x', `with ${what}`); } }
  check(`${name}: switching one name off or on leaves the others in place`, !moved.length, moved.length ? moved.slice(0, 4).join('; ') : `${all.map(i => i.text).join(', ')} | ${next.length} more tried`);
  const i = all.find(i => i.cap); if (i) { const by = i.at[1] < lay.mid[1] ? 30 : -30, far = put({ move: { [i.id]: [-4, by] } }), m = far.find(q => q.id === i.id); check(`${name}: a moved name goes where it is put`, m && (m.along || Math.hypot(m.x + m.w / 2 - i.at[0] + 0.04 * lay.innerW, m.y + m.h / 2 - i.at[1] - by / 100 * lay.innerW) < lay.innerW * 0.13), m ? `${spot(i)} to ${spot(m)}` : 'gone'); }
  // places that somebody added close to each other and to the ends of the run: every one gets its name, and none lies on the mark of another one or on the start or the finish
  if (!city) {
    const ends = lay.route.length ? [lay.route[0][0], lay.route.at(-1).at(-1)] : [], from = ends[0] || lay.mid, own = ['Chata', 'Prame\u0148', 'Vyhliadka', 'Sedlo'].map((text, k) => { const [lon, lat] = lay.placement.toLonLat(from[0] + (7 + 2 * k) * Math.cos(k * 1.7), from[1] + (6 + k) * Math.sin(k * 1.7)); return { id: 'o' + k, text, lon, lat, kind: 'dot' }; }), e = clean({ ...d, names: { ...d.names, own } }), over = [];
    const items = placeNames(e, lay, gr, candidates(e, lay, area, gr), font, [], land.paint, readable(colorsOf(e))), mine = items.filter(i => own.some(o => o.text === i.name)); K.sync(() => { for (const i of mine) { const l = K.section(i.parts.filter(p => p.ink && !p.stay && !p.halo).flatMap(p => p.rings)); for (const o of mine) if (o !== i && l.intersect(K.section(o.parts.filter(p => p.stay).flatMap(p => p.rings))).area() > 0.02) over.push(`${i.text} on ${o.text}`); for (const p of ends) if (l.intersect(K.CrossSection.circle(0.6, 16).translate(p)).area() > 0.02) over.push(`${i.text} on an end of the run`); } });
    const there = own.filter(o => within(lay.inner, ...lay.placement.toMm(o.lon, o.lat))).length; check(`${name}: own places keep off each other's marks`, mine.length === there && !over.length, over.join('; ') || `${mine.length} of ${there}`);
  }
}
check('finding the places is quick', times.sort((a, b) => a - b)[times.length >> 1] < 1500, `${times.length} times, half of them under ${times[times.length >> 1].toFixed(0)} ms, the slowest ${times.at(-1).toFixed(0)} ms`);
end();
