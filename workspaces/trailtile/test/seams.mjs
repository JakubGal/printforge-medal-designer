// Builds real pictures of several tiles and checks what only they have: seams that fit, closed tiles that end at their edge, nothing cut that has to stay whole, the bow ties and the files.
//   node test/seams.mjs [mountains|flower|squares|posters|crossing|river|each|styles|resin|lands|look|adding|files]   (needs the internet for the map data)
import { readFile } from 'node:fs/promises';
import { check, end } from './check.mjs';
import { unzipSync, strFromU8 } from '../vendor/fflate.js';
import { runsIn } from '../src/core/route.js';
import { fromRuns } from '../src/core/begin.js';
import { blank, clean, unpack, ROLE_IDS } from '../src/core/design.js';
import { kernel } from '../src/core/kernel.js';
import { platform } from '../src/core/platform-node.js';
import { Whole, joined } from '../src/core/whole.js';
import { SEAM, addTile, arrange, dropTile, freeSides, setShape } from '../src/core/tiles.js';
import { bounds } from '../src/core/layout.js';
import { within } from '../src/core/terrain.js';
import { solids } from '../src/core/print.js';
import { colourPlan } from '../src/core/picture.js';
import { estimate, tileOf } from '../src/core/estimate.js';
import { TIE, ties, tieRing } from '../src/core/back.js';
import { makeFile, fileName } from '../src/core/files.js';
import { mapPieces } from '../src/core/kit.js';
import { CONFIG } from '../config.js';
import { EXAMPLES } from '../src/ui/examples.js';

const country = unpack(JSON.parse(await readFile(new URL('files/lands.json', import.meta.url), 'utf8')).slovensko), file = await readFile(new URL('files/run.gpx', import.meta.url)), run = fromRuns(runsIn('run.gpx', file.buffer.slice(file.byteOffset, file.byteOffset + file.length))), of = id => unpack(EXAMPLES.find(e => e.id === id).design), D = (x, how, land = 'more') => { const d = clean({ ...blank(), ...x }); if (typeof how === 'string') arrange(d, how, land); else for (const s of how || []) addTile(d, s); return clean(d); };
const vltava = { ...blank(), style: 'city', shape: 'square', size: 120, title: 'Praha', area: { center: [14.4046, 50.0745], width: 1200 } };      // the river runs along the seam to the right of this tile
const SETS = {
  mountains: () => [['3 hexagons in a row, mountains', D({ ...of('tatry'), size: 200 }, 'row3')]],
  flower: () => [['7 hexagons, a city in fine detail', D({ ...of('praha'), size: 120 }, 'flower7')]],
  squares: () => [['2 × 2 squares of mountains', D({ ...of('trecime'), shape: 'square', size: 160 }, 'grid2')]],
  posters: () => [['3 × 2 posters', D({ ...of('trecime'), size: 120, palette: 'forest' }, 'grid3x2')]],
  crossing: () => [['a run across four tiles', D({ route: run.route, title: 'Snowdon', shape: 'square', size: 150, frame: { ...blank().frame, flag: 'GB' } }, 'grid2', 'finer')]],
  river: () => [['a river along the seam', D(vltava, [[1, 0]])]],
  each: () => [['a frame on every tile', D({ ...of('tatry'), size: 160, join: 'each' }, 'row3')]],
  styles: () => [['layers', D({ ...of('tatry'), style: 'steps', shape: 'square', size: 130 }, [[1, 0]])], ['paper folds', D({ ...of('tatry'), style: 'facets', size: 130 }, 'flower3')], ['only lines', D({ ...of('trecime'), style: 'line', size: 130 }, [[1, 0]])], ['without a frame, magnets', D({ ...of('tatry'), size: 140, back: 'magnets', frame: { ...blank().frame, style: 'none' } }, [[1, 0]])]],
  resin: () => [['two tiles in resin', D({ ...vltava, detail: 'resin', size: 100 }, [[1, 0]])]],
  lands: () => [['a country and the borders around it', D({ ...country, detail: 'standard', size: 120, border: { ...country.border, as: 'line', near: true } }, 'row2', 'finer')], ['only the land', D({ ...country, detail: 'standard', shape: 'square', size: 120 }, 'row2', 'finer')]],
};
const K = await kernel(platform.readAsset), pick = process.argv[2], fresh = () => new Whole({ K, ...platform, paintSize: 900 });

/** The sides that two tiles share: [{A, B, p, q: its ends around the middle of A, l: how long, u: along it, out: from A to B}] */
function seamsOf(b) {
  const list = []; for (const A of b.tiles) { const P = A.b.lay.tile.cell; P.forEach((p, k) => { if (A.b.lay.tile.free[k]) return; const q = P[(k + 1) % P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), u = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], out = [u[1], -u[0]], m = [(p[0] + q[0]) / 2 + out[0] * l / 2 + A.at[0], (p[1] + q[1]) / 2 + out[1] * l / 2 + A.at[1]], B = b.tiles.reduce((a, t) => Math.hypot(t.at[0] - m[0], t.at[1] - m[1]) < Math.hypot(a.at[0] - m[0], a.at[1] - m[1]) ? t : a); if (A.id < B.id) list.push({ A, B, p, q, l, u, out }); }); } return list;
}
const over = ({ A, B }, x, y) => [x + A.at[0] - B.at[0], y + A.at[1] - B.at[1]];      // the same point, seen from the neighbour
const zAt = ({ G, Z }, x, y) => { const u = (x - G.x0) / G.g, v = (y - G.y0) / G.g, i = Math.floor(u), j = Math.floor(v), a = u - i, c = v - j, o = j * G.nx + i; return i < 0 || j < 0 || i >= G.nx - 1 || j >= G.ny - 1 ? NaN : (Z[o] * (1 - a) + Z[o + 1] * a) * (1 - c) + (Z[o + G.nx] * (1 - a) + Z[o + G.nx + 1] * a) * c; }, inkAt = (p, x, y) => p.data[Math.floor((y - p.y0) / p.px) * p.W + Math.floor((x - p.x0) / p.px)];
/** The highest solid over each point: [{z, role}]. near: only triangles that come close to this line count, so it is quick. */
function tops(parts, points) {
  const [a, b, c, d] = bounds(points), out = points.map(() => ({ z: -1, role: '' })); for (const { pos, tri, role } of parts) for (let i = 0; i < tri.length; i += 3) {
    const [p, q, r] = [tri[i] * 3, tri[i + 1] * 3, tri[i + 2] * 3], x0 = Math.min(pos[p], pos[q], pos[r]), x1 = Math.max(pos[p], pos[q], pos[r]), y0 = Math.min(pos[p + 1], pos[q + 1], pos[r + 1]), y1 = Math.max(pos[p + 1], pos[q + 1], pos[r + 1]); if (x0 > c || x1 < a || y0 > d || y1 < b) continue; const n = (pos[q] - pos[p]) * (pos[r + 1] - pos[p + 1]) - (pos[q + 1] - pos[p + 1]) * (pos[r] - pos[p]); if (n <= 1e-9) continue;
    points.forEach(([x, y], k) => { if (x < x0 || x > x1 || y < y0 || y > y1) return; const s = ((x - pos[p]) * (pos[r + 1] - pos[p + 1]) - (y - pos[p + 1]) * (pos[r] - pos[p])) / n, t = ((pos[q] - pos[p]) * (y - pos[p + 1]) - (pos[q + 1] - pos[p + 1]) * (x - pos[p])) / n; if (s < 0 || t < 0 || s + t > 1) return; const z = pos[p + 2] + s * (pos[q + 2] - pos[p + 2]) + t * (pos[r + 2] - pos[p + 2]); if (z > out[k].z) out[k] = { z, role }; });
  } return out;
}
/** Where a route comes to a seam: [[from, to, how high]] in mm along it. air: so near to the end of the tile its corners lie. */
function crossings(r, p, u, out, l, air = 0.02) {
  if (!r) return []; const at = []; for (let i = 0; i < r.pos.length; i += 3) { const x = r.pos[i] - p[0], y = r.pos[i + 1] - p[1], s = x * u[0] + y * u[1]; if (Math.abs(x * out[0] + y * out[1]) < SEAM + air && s > 0 && s < l) at.push([s, r.pos[i + 2]]); }
  const list = []; for (const [s, z] of at.sort((a, b) => a[0] - b[0])) { const q = list.at(-1); if (q && s - q[1] < 2.5) { q[1] = s; q[2] = Math.max(q[2], z); } else list.push([s, s, z]); } return list;
}
const GROUND = ['low', 'mid', 'high', 'peak', 'bare'], share = (l, f) => l.length ? l.filter(f).length / l.length : 0, middle = l => l.slice().sort((a, b) => a - b)[l.length >> 1] ?? 0, pc = v => (v * 100).toFixed(1) + ' %';

function seams(name, d, b) {
  const list = seamsOf(b), resin = !!b.resin, T = Object.fromEntries(b.tiles.map(t => { const q = tileOf(d, b, t.id), R = q.b.resin, s = R ? { parts: [...R.body.map(m => ({ ...m, role: m.kind })), ...R.parts], plan: colourPlan(q.d, q.b) } : solids(q.d, q.b, K); return [t.id, { t, s, q }]; })), all = Object.values(T), foot = b.resin?.from || 0; let far = 0, stray = '', n = 0;
  check(`${name}: every tile is a print of closed solids that lies flat`, all.every(({ s }) => s.parts.length > 1 && K.sync(() => s.parts.every(p => { const m = K.solid(p.pos, p.tri); return m.status() === 'NoError' && m.volume() > 0; })) && Math.abs(Math.min(...s.parts.map(p => { let lo = 9; for (let i = 2; i < p.pos.length; i += 3) lo = Math.min(lo, p.pos[i]); return lo; })) - foot) < (resin ? 0.02 : 1e-4)), all.map(({ t, s }) => `${t.name}: ${s.parts.length} parts`).join(', '));
  // nothing stands out over the edge of its tile
  for (const { t, s } of all) { const P = t.b.lay.tile.cell; for (const { pos, role } of s.parts) for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < P.length; k++) { const a = P[k], c = P[(k + 1) % P.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]), e = ((a[0] - pos[i]) * (c[1] - a[1]) - (a[1] - pos[i + 1]) * (c[0] - a[0])) / l * -1, over = e + (t.b.lay.tile.free[k] ? 0 : SEAM); if (over > far) { far = over; stray = `${role} of ${t.name}`; } } }
  check(`${name}: every tile ends ${SEAM} mm before the seam, houses as well`, far < 0.03, `at most ${far.toFixed(3)} mm over ${stray}`);
  check(`${name}: the same filaments with the same numbers everywhere`, new Set(all.map(({ s }) => JSON.stringify(s.plan.groups.map(g => [g.slot, g.color])))).size === 1 && (resin || all.every(({ s }) => s.parts.every(p => s.plan.groups[p.slot - 1]?.color === p.color))), all[0].s.plan.groups.map(g => g.name).join(', '));
  // the ground: the grids of both tiles go on beyond the seam, so they can be compared at the same points
  if (d.join !== 'each') {
    const dz = [], ink = [], patch = [], solid = [], way = []; for (const e of list) {
      const { A, B, p, l, u, out } = e, S = Array.from({ length: Math.floor((l - 4) / 0.5) }, (_, i) => 2 + i * 0.5), on = (s, off) => [p[0] + u[0] * s + out[0] * off, p[1] + u[1] * s + out[1] * off], inA = (s, off) => on(s, -off), inB = (s, off) => over(e, ...on(s, off)), line = [], near = (t, f, s, v) => [-0.9, -0.45, 0, 0.45, 0.9].some(a => [0.3, 0.6, 0.9, 1.2].some(o => inkAt(t.b.land.paint, ...f(s + a, o)) === v));
      for (const s of S) { const z = Math.abs(zAt(A.b.land.gr, ...on(s, 0)) - zAt(B.b.land.gr, ...over(e, ...on(s, 0)))); if (z === z) dz.push(z); const v = inkAt(A.b.land.paint, ...inA(s, 0.3)), w = inkAt(B.b.land.paint, ...inB(s, 0.3)); if (v && w) { ink.push(v === w || near(B, inB, s, v) || near(A, inA, s, w)); line.push([s, v, w]); } }
      // streams, lakes and woods: every piece of them at the edge of one tile has its other half on the next one
      for (const i of [1, 2]) for (let a = 0; a < line.length;) { let c = a; while (c + 1 < line.length && line[c + 1][i] === line[a][i]) c++; if (!GROUND.includes(ROLE_IDS[line[a][i] - 1]) && c - a > 1) patch.push(line.some(q => q[0] > line[a][0] - 1.6 && q[0] < line[c][0] + 1.6 && q[3 - i] === line[a][i])); a = c + 1; }
      const ends = [[A, p], [B, over(e, ...p)]].map(([t, o]) => crossings(t.b.route, o, u, out, l, d.border ? 0.1 : 0.02)); if (ends[0].length || ends[1].length) way.push([d.border ? [0, 1].every(i => ends[i].every(a => a[1] - a[0] < 0.3 || ends[1 - i].some(b => a[0] < b[1] + 0.3 && a[1] > b[0] - 0.3 && Math.abs(a[2] - b[2]) < 0.15))) : ends[0].length === ends[1].length && ends[0].every((a, i) => a.every((v, k) => Math.abs(v - ends[1][i][k]) < [0.3, 0.3, 0.15][k])), ends]);      // the border of a country bends all the time: it may just touch a seam and turn back, or cross it at a slant
      if (!resin) { const [a1, a2, b1, b2] = [[A, inA, 0.25], [A, inA, 0.65], [B, inB, 0.25], [B, inB, 0.65]].map(([t, f, off]) => tops(T[t.id].s.parts, S.map(s => f(s, off)))); S.forEach((_, i) => { if (![a1, a2, b1, b2].every(q => q[i].z > 0) || a1[i].role !== a2[i].role || b1[i].role !== b2[i].role || Math.abs(a1[i].z - a2[i].z) > 0.6 || Math.abs(b1[i].z - b2[i].z) > 0.6) return; const to = (n, m) => n.z + (n.z - m.z) * 0.625; solid.push(Math.abs(to(a1[i], a2[i]) - to(b1[i], b2[i]))); }); } n++;
    }
    check(`${name}: the ground has the same height on both sides of a seam`, dz.length > 50 && middle(dz) < 0.01 && share(dz, v => v < 0.12) > 0.97, `${n} seams, ${dz.length} points: middle ${middle(dz).toFixed(4)} mm, worst ${Math.max(...dz).toFixed(3)} mm`);
    check(`${name}: and the same colours`, share(ink, Boolean) > (/river/.test(name) ? 0.9 : 0.975) && patch.filter(v => !v).length <= Math.max(2, patch.length * 0.07), `${pc(share(ink, Boolean))} of ${ink.length} points, ${patch.filter(Boolean).length} of ${patch.length} streams, lakes and woods go on`);
    if (!resin) check(`${name}: the printed tops meet`, solid.length > dz.length * 0.5 && middle(solid) < 0.08 && share(solid, v => v < 0.4) > 0.85, `middle ${middle(solid).toFixed(3)} mm, ${pc(share(solid, v => v < 0.4))} of ${solid.length} points within 0.4 mm`);      // only where no wall stands within half a millimetre
    if (way.length) { const bad = way.filter(w => !w[0]); check(`${name}: the route goes on across the seams, at the same place and as high`, !bad.length, bad.length ? JSON.stringify(bad[0][1].map(l => l.map(a => a.map(v => +v.toFixed(2))))) : `${way.reduce((s, w) => s + w[1][0].length, 0)} times`); }
  }
  // names, signs and frame texts stay whole
  const cut = []; for (const t of b.tiles) { const P = t.b.lay.inner, F = t.b.lay.outer, inside = (Q, x, y, gap) => Q.every((a, i) => { const c = Q[(i + 1) % Q.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; return ((c[0] - a[0]) * (y - a[1]) - (c[1] - a[1]) * (x - a[0])) / l >= gap; }); for (const i of t.b.names.items) if (!i.parts.flatMap(p => p.rings).flat().every(p => inside(P, ...p, 0.05))) cut.push(i.name); for (const p of t.b.frame.prisms) if (!p.plate && p.role === 'text' && !p.rings.flat().every(q => inside(F, ...q, 0.3))) cut.push('a text of the frame'); }
  check(`${name}: no name and no letter is cut by a seam`, !cut.length, cut.join(', ') || `${b.names.items.length} names`); const twice = b.names.items.map(i => i.id).filter((v, i, l) => l.indexOf(v) !== i); check(`${name}: no name stands there twice`, !twice.length, twice.join(', '));
  keys(name, d, b, T, list); const e = estimate(d, b, CONFIG); check(`${name}: hours and price are the sum of all tiles`, e.tiles.length === b.tiles.length && Math.abs(e.hours - e.tiles.reduce((s, t) => s + t.hours, 0)) < 1e-6 && e.price === e.tiles.reduce((s, t) => s + t.price, 0) && e.tiles.every(t => t.hours > 0.3), `${e.hours.toFixed(1)} h, ${Math.round(e.grams)} g, ${CONFIG.currency}${e.price}`);
}

/** Bow ties: both sides of a seam have the same pockets, a key goes in without touching anything, and there is a roof over it. */
function keys(name, d, b, T, list) {
  const places = t => ties(t.b.lay).map(q => ({ ...q, X: q.x + t.at[0], Y: q.y + t.at[1] })), all = b.tiles.flatMap(places); if (!d.keys || b.resin) { check(`${name}: no pockets where none are wanted`, !all.length); return; }
  const lone = all.filter(q => all.filter(o => Math.hypot(o.X - q.X, o.Y - q.Y) < 0.01 && o.v[0] * q.v[0] + o.v[1] * q.v[1] < -0.999).length !== 1); check(`${name}: every pocket has its other half in the next tile`, !lone.length && all.length >= list.length * 2, `${all.length / 2} bow ties for ${list.length} seams`);
  let hit = 0, roof = Infinity; for (const { t, s } of Object.values(T)) K.sync(() => { const base = K.Manifold.union(s.parts.map(p => K.solid(p.pos, p.tri))); for (const q of ties(t.b.lay)) { const key = K.section([tieRing(q)]); hit = Math.max(hit, base.intersect(key.extrude(TIE.thick).translate([0, 0, 0.02])).volume()); const half = K.section([tieRing(q, 0, true)]).intersect(K.section([t.b.lay.outer]).offset(-0.5, 'Miter', 2)); roof = Math.min(roof, base.intersect(half.extrude(0.8).translate([0, 0, TIE.deep + 0.05])).volume() / half.area() / 0.8); } });
  check(`${name}: a bow tie fits into its pocket, under a closed roof`, hit < 0.01 && roof > 0.97, `${hit.toFixed(3)} mm³ in the way, ${pc(roof)} of the roof`);
}

for (const [set, make] of Object.entries(SETS)) if (!pick || pick === set) for (const [name, d] of make()) { const t = performance.now(), b = await fresh().build(d); console.log(`     ${name}: built in ${((performance.now() - t) / 1000).toFixed(1)} s`); seams(name, d, b); }

if (!pick || pick === 'crossing') { const d = SETS.crossing()[0][1], b = await fresh().build(d), on = b.tiles.filter(t => t.b.route).length; check('the run is drawn on every tile that it crosses', on >= 3, `${on} of ${b.tiles.length}`); }
if (!pick || pick === 'river') { const d = SETS.river()[0][1], b = await fresh().build(d), W = ROLE_IDS.indexOf('water') + 1, [e] = seamsOf(b); let both = 0, n = 0; for (let s = 2; s < e.l - 2; s += 0.5) { const p = [e.p[0] + e.u[0] * s, e.p[1] + e.u[1] * s], a = inkAt(e.A.b.land.paint, p[0] - e.out[0] * 0.3, p[1] - e.out[1] * 0.3), c = inkAt(e.B.b.land.paint, ...over(e, p[0] + e.out[0] * 0.3, p[1] + e.out[1] * 0.3)); if (a === W || c === W) { n++; if (a === c) both++; } } check('a river along the seam lies on both sides', n > 40 && both / n > 0.85, `${both} of ${n} points`); }
if (!pick || pick === 'look') {
  // what the page shows while it waits: all tiles in the rough at once, then one after the other finished, and never an empty place again
  const d = D({ ...of('tatry'), size: 120, frame: { ...blank().frame, style: 'slim' } }, 'row3'), w = fresh(), raw = new Set(), sunk = [], see = async d => { const log = [], b = await w.build(clean(d), { first: () => {}, emit: (name, v, t) => { if (name === 'names') sunk.push(...v.items.filter(i => raw.has(i.tile))); if (name !== 'land') return; log.push({ rough: v.all, id: t.id, with: t.with, paint: t.sheet(1400).paint }); if (v.all) for (const q of v.all) raw.add(q.id); else raw.delete(t.id); } }); return { b, log, all: b.tiles.map(t => t.id).join(' ') }; }, rough = l => (l.log[0].rough || []).map(q => q.id).join(' ');
  const a = await see(d), done = a.log.slice(1).map(l => l.id).filter((v, i, l) => l.indexOf(v) === i).join(' '), dz = [], ink = []; check('first all tiles are there in the rough, then one after the other is finished', rough(a) === a.all && done === a.all && a.log.slice(1).every(l => !l.rough) && a.log.every(l => l.with.length === 3), `${rough(a)} | ${done}`);
  for (const { id, land } of a.log[0].rough) { const t = a.b.tiles.find(q => q.id === id).b, [x0, y0, x1, y1] = t.lay.box; for (let y = y0 + 1; y < y1; y += 2) for (let x = x0 + 1; x < x1; x += 2) if (within(t.lay.inner, x, y)) { dz.push(Math.abs(zAt(land.gr, x, y) - zAt(t.land.gr, x, y))); ink.push(inkAt(land.paint, x, y) === inkAt(t.land.paint, x, y)); } }
  check('the first look is close to the finished picture', dz.length > 3000 && middle(dz) < 0.5 && share(ink, Boolean) > 0.8, `heights: middle ${middle(dz).toFixed(2)} mm, the same colour at ${pc(share(ink, Boolean))}`); check('and it has no holes', a.log[0].rough.every(({ land: { tin } }) => tin.n > 1000 && !tin.holes) && a.log[0].paint.data.some(v => v));
  for (const [name, change] of [['colours', q => { q.palette = 'wall'; }], ['names', q => { q.names.count = 6; }], ['the height', q => { q.height = 1.3; }], ['the detail', q => { q.detail = 'fine'; }]]) { change(d); const l = await see(d); check(`after a change of ${name} every tile stays until the new one is there`, l.log.every(e => !e.rough && e.with.length === 3), `${l.log.length} tiles made again`); }
  d.size = 100; const s = await see(d); check('in another size all of them are shown in the rough again', rough(s) === s.all); const step = freeSides(d)[0].step; addTile(d, step); const m = await see(d), near = m.b.tiles.find(t => t.id === step.join()).b.lay.tile.beside; check('a new tile is there in the rough, and its neighbours without their frame', rough(m).split(' ').includes(step.join()) && rough(m).split(' ').every(id => id === step.join() || near.includes(id)) && m.log.every(l => l.with.length === 4), rough(m));
  check('no name stands on a rough ground', !raw.size && !sunk.length && m.b.names.items.length > 0, `${m.b.names.items.length} names in the end`);
  const num = b => JSON.stringify(b.tiles.map(t => [t.id, t.b.land.tin.n, t.b.names.items.length, Array.from(t.b.land.gr.Z).reduce((q, v) => q + v, 0).toFixed(2)])); check('what is finished does not depend on the first look', num(m.b) === num(await fresh().build(clean(d))));
}
if (!pick || pick === 'adding') {
  // tiles that come one after the other give the same picture as all at once
  const d = D({ ...of('tatry'), size: 120 }), w = fresh(), num = b => JSON.stringify((b.tiles || [{ id: '0,0', b }]).map(t => [t.id, t.b.land.gr.ex.toFixed(6), t.b.land.tin.n, t.b.names.items.map(i => [i.id, i.x.toFixed(3), i.y.toFixed(3)]), t.b.route?.pos.length, Array.from(t.b.land.gr.Z).reduce((s, v) => s + v, 0).toFixed(2)])); await w.build(clean(d)); let b; const steps = [[1, 0], [0, 1], [-1, 0]]; for (const s of steps) { addTile(d, s); b = await w.build(clean(d)); }
  const now = num(b); check('tiles added one after the other are the same as all of them at once', now === num(await fresh().build(clean(d))), `${b.tiles.length} tiles`);
  // the names of the whole picture: one that somebody leaves out goes, one that is moved moves, one more comes, and none of the others changes. The numbers are those that the page gives, see tickName() and moveName().
  { const odd = [], said = b => new Map(b.names.items.map(i => [i.id, `${i.tile} ${i.x.toFixed(2)} ${i.y.toFixed(2)}`])), same = (a, b, but) => [...new Set([...a.keys(), ...b.keys()])].filter(id => id !== but && a.get(id) !== b.get(id)); let n = 0;
    for (const count of [null, 5, 40]) {
      const e = clean({ ...d, names: { ...d.names, count } }), all = await w.build(e), was = said(all), l = all.names.items.filter(i => i.cap), with2 = async o => said(await w.build(clean({ ...e, names: { ...e.names, count: l.length, ...o } }))), at = `${count ?? 'by itself'}, ${l.length} names`; n += l.length; if (count && l.length > count) odd.push(`${at}: too many`);
      for (const it of [l[0], l.at(-1)]) { const off = same(was, await with2({ on: { [it.id]: false }, count: l.length - 1 }), it.id), far = same(was, await with2({ on: { [it.id]: true }, move: { [it.id]: [(it.x + it.w / 2 + 3 - it.at[0]) / all.lay.innerW * 100, (it.y + it.h / 2 + 2 - it.at[1]) / all.lay.innerW * 100] }, count: l.length - 1 }), it.id); if (off.length) odd.push(`${at}: without ${it.name} ${off.length} others change`); if (far.length) odd.push(`${at}: ${it.name} moved, ${far.length} others change`); }
      const less = await with2({ count: l.length - 1 }), more = await with2({ count: l.length + 1 }); if (less.size !== was.size - 1 || same(was, less).length !== 1) odd.push(`${at}: one less changes ${same(was, less).length}`); if (count !== 40 && (more.size !== was.size + 1 || same(was, more).length !== 1)) odd.push(`${at}: one more changes ${same(was, more).length}`);
    } check('several tiles: one name more, less or moved changes no other name', !odd.length, odd.join('; ') || `${n} names`); }
  dropTile(d, [1, 0]); const less = num(await w.build(clean(d))); check('and so is a picture from which one was taken away', less === num(await fresh().build(clean(d)))); while (d.tiles.length > 1) dropTile(d, d.tiles.at(-1)); const one = await w.build(clean(d)); check('a single tile is an ordinary map again', !one.tiles && !one.lay.tile); setShape(d, 'circle'); check('a circle after several tiles', !(await w.build(clean(d))).tiles);
}
if (!pick || pick === 'files') {
  const d = D({ ...of('tatry'), size: 120, title: 'Tatry & 1' }, 'row3'), b = await fresh().build(d), parts = [], z = unzipSync(await makeFile(K, d, b, '3mf')), names = Object.keys(z), tile = names.filter(n => /Tile [A-C]1\.3mf$/.test(n)), guide = strFromU8(z['How to put it together.html']), paper = strFromU8(z['Paper plan for the wall.html']); await makeFile(K, d, b, '3mf', undefined, undefined, { put: u => parts.push(u.length) });
  check('the ZIP has one print file per tile, the bow ties, a guide and a paper plan', tile.length === 3 && names.includes('2 Bow ties.3mf') && names.length === 6 && fileName(d, '3mf') === 'tatry-1-3-tiles-120mm-0.4-3mf.zip', names.join(', ')); check('it can also be handed over in pieces', parts.reduce((s, v) => s + v, 0) > 1e5 && parts.length > 10);
  const model = u => strFromU8(Object.entries(unzipSync(u)).find(([n]) => n.endsWith('.model'))[1]), M = tile.map(n => model(z[n])), bases = M.map(m => m.match(/<basematerials.*?<\/basematerials>/s)[0]); check('every file lists the same filaments in the same order', new Set(bases).size === 1 && bases[0].split('<base ').length > 4); check('and has its own name', M.every(m => /<metadata name="Title">Tatry &amp; 1 [A-C]1</.test(m)));
  check('the guide names every tile and file, and nothing in it is broken', ['A1', 'B1', 'C1'].every(n => guide.includes(`Tile ${n}.3mf`) && guide.includes(`>${n}</text>`)) && guide.includes('Tatry &amp; 1') && !/undefined|NaN|\{\w+\}|& 1/.test(guide + paper) && (n => n >= 4 && n === (guide.match(/fill="#d8232a"/g) || []).length)(b.tiles.reduce((s, t) => s + ties(t.b.lay).length, 0)) && (paper.match(/<section>/g) || []).length >= 2);
  const one = await makeFile(K, d, b, '3mf', undefined, undefined, { tile: '1,0' }); check('one tile alone is one ordinary print file', /<metadata name="Title">Tatry &amp; 1 C1</.test(model(one)) && fileName(d, '3mf', '1,0') === 'tatry-1-c1-120mm-0.4.3mf'); const stl = Object.keys(unzipSync(await makeFile(K, d, b, 'stl'))); check('STL: a folder for every tile', ['A1', 'B1', 'C1'].every(n => stl.filter(f => f.startsWith(`1 Tiles/Tile ${n}/`)).length > 2) && stl.includes('2 Bow ties.stl'), `${stl.length} files`);
  const r = clean({ ...D({ ...vltava, detail: 'resin', size: 100 }, [[1, 0]]) }), q = await fresh().build(r), k = unzipSync(await makeFile(K, r, q, '3mf')), l = Object.keys(k); check('resin: a folder with map, frame, parts, plan and guide for every tile, one fit test for all', ['A1', 'B1'].every(n => ['.stl', '.3mf', '.svg', '.txt'].every(x => l.some(f => f.startsWith(`1 Tiles/Tile ${n}/`) && f.endsWith(x)))) && l.filter(f => /^3 /.test(f)).length === 2 && fileName(r, '3mf') === 'praha-2-tiles-100mm-resin.zip', l.length + ' files'); check('resin: the pieces of a tile have other names than the tiles', mapPieces(K, tileOf(r, q, '0,0').d, q.tiles[0].b).list.every(p => /^[a-z]\d$/.test(p.name)));
  check('a picture of all tiles for Claude', (() => { const j = joined(b); return !j.tiles && j.land.tin.n > b.tiles[0].b.land.tin.n * 2; })());
}
end();
