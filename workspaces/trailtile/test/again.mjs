// A map that is changed step by step is the same map as one that is built from the beginning: no step remembers something it should have done again.
//   node test/again.mjs   (needs the internet for the map data of two small places)
import { check, end } from './check.mjs';
import { blank, clean } from '../src/core/design.js';
import { kernel } from '../src/core/kernel.js';
import { platform } from '../src/core/platform-node.js';
import { Builder } from '../src/core/builder.js';
import { Whole } from '../src/core/whole.js';

const K = await kernel(platform.readAsset), make = () => new Builder({ K, ...platform, paintSize: 500 }), base = blank(), t0 = performance.now();
const map = o => clean({ ...base, style: 'city', shape: 'square', size: 80, title: 'Košice', area: { center: [21.2583, 48.7203], width: 60 }, ...o, frame: { ...base.frame, ...o.frame }, names: { ...base.names, ...o.names }, resin: { ...base.resin, ...o.resin } });
/** What every part of a map looks like: how many points and triangles, and the sums of their places. */
const sum = l => (l || []).filter(m => m?.pos).map(m => { let s = 0; for (let i = 0; i < m.pos.length; i++) s += m.pos[i] * (1 + i % 7); return `${m.role || ''} ${m.pos.length} ${m.tri.length} ${s.toFixed(0)}`; }).join(), parts = b => ({ frame: sum(b.frame.meshes), back: sum(b.back.meshes), ground: sum(b.land.walls) + b.land.tin.tri.length, route: sum([b.route]), names: sum(b.names.meshes), city: sum(b.city?.meshes), resin: sum(b.resin?.body), inlays: sum(b.resin?.parts) });
async function same(name, ...steps) { const B = make(); let b; for (const o of steps) b = await B.build(map(o), { models: false }); const x = parts(b), y = parts(await make().build(map(steps.at(-1)), { models: false })), off = Object.keys(x).filter(k => x[k] !== y[k]); check(name, !off.length, off.length ? 'different: ' + off.join(', ') : `${((performance.now() - t0) / 1000).toFixed(0)} s`); }

const bare = { detail: 'resin', frame: { style: 'none' }, back: 'plain' }, named = glue => ({ detail: 'resin', names: { own: [{ id: 'a', text: 'Dóm', lon: 21.25845, lat: 48.7201, kind: 'dot' }], sign: 'plain', plates: true }, resin: { glue: { route: true, water: true, green: false, names: glue } } });
await same('the finer nozzle for the coloured parts of a resin map without a frame', bare, { ...bare, resin: { nozzle: 'fine' } });
await same('name signs of a resin map that are glued in', named(false), named(true));
const slope = { area: { center: [18.8929, 48.4586], width: 250 } }; await same('the houses beside a landmark that grows, on the ground that gets level for it', slope, { ...slope, tour: { on: true, big: 2 } });
const hill = marks => ({ area: { center: [18.8929, 48.4586], width: 500 }, marks }), castle = { id: 'w1490512231', at: [18.8909845, 48.4595773], color: true }; await same('a building in a castle that gets a mark of its own', hill([castle]), hill([castle, { id: 'w1126739641', at: [18.8907435, 48.4599214], color: true, big: 1.4 }]));
// what would leave room for a name that is too long takes many tries, so it is looked for at last: the frame and the map do not wait for it, and it is asked for only once
for (const [name, ...tiles] of [['one piece', [0, 0]], ['two tiles', [0, 0], [1, 0]]]) {
  const B = new Whole({ K, ...platform, paintSize: 500 }), long = map({ title: 'Bratislava \u2013 Ko\u0161ice \u2013 Pre\u0161ov \u2013 Bardejov \u2013 Svidn\u00edk', tiles }), told = async d => { const l = []; await B.build(d, { models: false, first: () => {}, emit: (n, v) => l.push([n, v?.better, v]) }); return l; }, a = await told(long), b = await told({ ...long, height: 2 }), of = l => l.filter(q => q[0] === 'frame'), [x, y] = of(a);
  check(`a longer name than the frame can take holds nothing up: ${name}`, x[2].warnings.length > 0 && !x[1] && a.indexOf(x) < a.findIndex(q => q[0] === 'land') && y === a.at(-1) && !!(y[1]?.size || y[1]?.font) && of(b).length === 1 && of(b)[0][2] === y[2], `${of(a).map(q => JSON.stringify(q[1])).join(', ')} | ${of(b).length}`);
}
// the frame around every tile leaves less land than the one around the whole picture, so the mountains of what is left may be drawn a little higher
{ const d = map({ style: 'relief', shape: 'hexagon', area: { center: [18.8929, 48.4586], width: 500 }, tiles: [[0, 0], [1, 0], [0, 1], [0, 2]], show: { ...base.show, buildings: false } }), each = { ...d, join: 'each' }, B = new Whole({ K, ...platform, paintSize: 500 }), of = async (w, q) => { const { lo, hi, ex, top } = (await w.build(q, { models: false })).land.gr; return [lo, hi, ex, top].map(v => v.toFixed(4)).join(' '); }, was = await of(B, d), now = await of(B, each), fresh = await of(new Whole({ K, ...platform, paintSize: 500 }), each);
  check('a frame on every tile instead of one around everything', now === fresh, `${was} | ${now} | ${fresh}`); }
// somebody who changes something again does not wait for the map in between
{ const B = make(), d = map({ style: 'relief' }), stop = new AbortController(), l = []; let told = ''; await B.build(d, { models: false }); await B.build({ ...d, height: 2 }, { models: false, signal: stop.signal, emit: n => { l.push(n); if (n === 'layout') setTimeout(() => stop.abort()); } }).catch(e => { told = e.name; }); check('a map that nobody wants any more is given up at once', told === 'AbortError' && !l.includes('land'), `${told} after ${l.join(', ')}`); }
end();
