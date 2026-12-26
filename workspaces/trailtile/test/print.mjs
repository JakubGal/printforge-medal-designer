// Builds real maps and checks the print files: closed solids, nothing overlaps, colours change only between layers.
//   node test/print.mjs [mountains|layers|city|line|single|marks|tour]   (needs the internet for the map data)
import { readFile } from 'node:fs/promises';
import { check, end } from './check.mjs';
import { unzipSync, strFromU8 } from '../vendor/fflate.js';
import { runsIn } from '../src/core/route.js';
import { fromRuns } from '../src/core/begin.js';
import { blank, clean, unpack, DETAIL } from '../src/core/design.js';
import { kernel } from '../src/core/kernel.js';
import { platform } from '../src/core/platform-node.js';
import { Builder } from '../src/core/builder.js';
import { solids, to3mf, toStlZip } from '../src/core/print.js';
import { estimate } from '../src/core/estimate.js';
import { picture } from '../src/core/picture.js';
import { CONFIG } from '../config.js';
import { EXAMPLES } from '../src/ui/examples.js';

const file = await readFile(new URL('files/run.gpx', import.meta.url)), run = fromRuns(runsIn('run.gpx', file.buffer.slice(file.byteOffset, file.byteOffset + file.length))), base = { ...blank(), route: run.route, title: 'Snowdon', size: 160 }, prague = { ...unpack(EXAMPLES.find(e => e.id === 'praha').design), size: 160 };
const dom = { ...blank(), style: 'city', shape: 'square', size: 150, title: 'Košice', area: { center: [21.2583, 48.7203], width: 130 } }, dome = { id: 'w22895889', at: [21.25815, 48.72028], name: 'Dóm svätej Alžbety' }, tower = { id: 'w25720529', at: [21.25814, 48.72066], big: 1.5 }, chapel = { id: 'w25720528', at: [21.2584, 48.71991], name: '', color: false };
const SETS = { single: [['one building, fine', { ...dom, detail: 'fine' }], ['one building, standard', { ...dom, detail: 'standard' }]], marks: [['marked buildings close up', { ...dom, detail: 'fine', shape: 'hex', area: { ...dom.area, width: 300 }, marks: [dome, tower, chapel] }], ['marked buildings on a wide map', { ...dom, detail: 'standard', area: { ...dom.area, width: 2500 }, marks: [dome, tower] }]], tour: [['tourist map of a city', { ...prague, detail: 'standard', tour: { on: true } }], ['tourist map of mountains', { ...base, detail: 'fine', size: 140, tour: { on: true, color: true } }]], mountains: [['mountains, standard', { ...base, palette: 'forest', message: 'For Dad\n2026', frame: { ...base.frame, flag: 'SK' } }], ['mountains, fine', { ...base, size: 120, detail: 'fine' }]], layers: [['layers, standard', { ...base, style: 'steps', shape: 'circle', frame: { ...base.frame, flag: 'HR' } }], ['facets', { ...base, style: 'facets', shape: 'square', frame: { ...base.frame, style: 'slim' } }]], city: [['city, standard', { ...prague, detail: 'standard', frame: { ...prague.frame, flag: 'CZ' } }], ['city, fine', { ...prague, size: 110, detail: 'fine' }]], line: [['line on a poster', { ...base, style: 'line', shape: 'poster' }], ['no frame, magnets', { ...base, size: 120, message: 'Ahoj', frame: { ...base.frame, style: 'none' }, back: 'magnets' }]] };
const jobs = process.argv[2] ? SETS[process.argv[2]] : Object.values(SETS).flat(), K = await kernel(platform.readAsset), B = new Builder({ K, ...platform, paintSize: 900 });
for (const [name, q] of jobs) {
  const d = clean(q), t = performance.now(), b = await B.build(d), s = solids(d, b, K), D = DETAIL[d.detail], zs = s.parts.map(p => { let lo = 1e9; for (let i = 2; i < p.pos.length; i += 3) lo = Math.min(lo, p.pos[i]); return lo; });
  const bad = K.sync(() => { const M = s.parts.map(p => K.solid(p.pos, p.tri)), open = M.map((m, i) => m.status() === 'NoError' && m.volume() > 0 ? '' : s.parts[i].role).filter(Boolean); let sum = 0, all = 0, worst = ''; M.forEach(m => { all += m.volume(); }); for (let i = 0; i < M.length; i++) for (let j = i + 1; j < M.length; j++) { const v = M[i].intersect(M[j]).volume(); sum += v; if (v > 1) worst += ` ${s.parts[i].role}/${s.parts[j].role} ${v.toFixed(1)}`; } return { open, share: sum / all, worst }; });
  check(`${name}: every colour is a closed solid`, !bad.open.length && s.parts.length > 2, bad.open.join(' ') || `${s.parts.length} parts in ${((performance.now() - t) / 1000).toFixed(1)} s`);
  const stray = s.parts.filter(p => !p.filament || s.plan.at[p.role]?.slot !== p.slot || s.plan.groups[p.slot - 1].color !== p.color).map(p => p.role); check(`${name}: every part has its own filament`, !stray.length && (d.frame.style === 'none' || 'frame' in s.plan.at), stray.join(' '));
  check(`${name}: no two colours fill the same space`, bad.share < (d.style === 'city' ? 0.012 : 0.0002), `${(bad.share * 100).toFixed(3)} %${bad.worst}`);
  check(`${name}: lies flat on the plate`, Math.abs(Math.min(...zs)) < 1e-4); check(`${name}: land colours change between two layers`, b.land.gr.bands.every(z => Math.abs(z / D.layer - Math.round(z / D.layer)) < 1e-4), b.land.gr.bands.map(z => z.toFixed(2)).join(', '));
  const z3 = unzipSync(to3mf(s.parts, s.plan, { title: d.title, layer: D.layer })), model = Object.keys(z3).find(n => n.endsWith('.model')); check(`${name}: 3MF has every part`, !!model && (strFromU8(z3[model]).match(/<mesh>/g) || []).length === s.parts.length); const stl = unzipSync(toStlZip(s.parts, s.plan, 'x')); check(`${name}: STL zip has every colour`, Object.keys(stl).filter(n => n.endsWith('.stl')).length === s.plan.groups.length, `${Object.keys(stl).length} files`);
  // the still picture that Claude gets: the frame and the ground are both there, seen from right above
  const F = b.lay.full, mid = [(F[0] + F[2]) / 2, (F[1] + F[3]) / 2], O = b.lay.outer, seen = p => { const q = picture(d, b, { w: 40, h: 30, ss: 1, az: 0, tilt: 89.9, zoom: 6, at: [...p, b.lv.rim] }), i = (15 * 40 + 20) * 3; return Math.max(...[236, 238, 240].map((v, k) => Math.abs(q.rgb[i + k] - v))) > 6; };
  check(`${name}: picture shows the frame and the ground`, [0, 0.35, 0.7].every(f => { const p = O[Math.floor(f * O.length)]; return seen([mid[0] + (p[0] - mid[0]) * 0.94, mid[1] + (p[1] - mid[1]) * 0.94]); }) && seen(b.lay.mid || mid));
  // buildings that stand out are there, whole and as big as wanted, and nothing else stands in them
  if (d.marks.length || d.tour.on) { const up = b.stands, want = d.marks.filter(m => m.color || m.big > 1).map(m => up.find(q => q.mark === m.id)); check(`${name}: they are all there`, up.length >= Math.max(1, want.length) && want.every(Boolean), up.map(q => `${q.name || '?'} x${q.f.toFixed(2)} ${(q.top - q.floor).toFixed(1)} mm`).join(', ')); check(`${name}: they stay on the map`, up.every(q => q.box[0] >= b.lay.box[0] - 0.01 && q.box[1] >= b.lay.box[1] - 0.01 && q.box[2] <= b.lay.box[2] + 0.01 && q.box[3] <= b.lay.box[3] + 0.01)); check(`${name}: with a colour of their own`, up.every(q => q.meshes.every(m => (m.role === 'mark') === !!q.color)) && up.some(q => q.color) === s.parts.some(p => p.role === 'mark')); }
  if (name.startsWith('one building')) check(`${name}: with walls, roofs and windows`, b.city.near && b.city.windows > 20 && ['wall', 'roof'].every(r => s.parts.some(p => p.role === r)), `${b.city.count} houses, ${b.city.windows} windows`);
  // a setting of the frame arrives at once, also when everything else is kept from the last time
  if (name === 'line on a poster') { const words = q => q.frame.texts.map(t => t.text).join(' | '), was = words(b), bad = []; for (const [k, v] of Object.entries({ comma: !d.comma, units: d.units === 'mi' ? 'km' : 'mi', title: 'Another title', subtitle: 'A second line' })) if (words(await B.build(clean({ ...d, [k]: v }))) === was) bad.push(k); check(`${name}: every setting of the frame arrives`, !bad.length && words(await B.build(d)) === was, bad.join() || was); }
  const e = estimate(d, b, CONFIG, d.detail); check(`${name}: estimate`, e.hours > 0.3 && e.hours < 200 && e.grams > 5 && e.price >= CONFIG.price[d.detail].atLeast, `${e.hours.toFixed(1)} h, ${Math.round(e.grams)} g, ${CONFIG.currency}${e.price}`);
}
end();
