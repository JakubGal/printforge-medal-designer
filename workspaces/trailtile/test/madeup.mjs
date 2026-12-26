// Maps of made-up land, without the internet: what happens when the exact heights do not answer, bridges, the feet of a piece without a frame, and what is changed in the same visit.  node test/madeup.mjs
import { check, end } from './check.mjs';
import { blank, clean } from '../src/core/design.js';
import { kernel } from '../src/core/kernel.js';
import { platform } from '../src/core/platform-node.js';
import { Builder } from '../src/core/builder.js';
import { Whole } from '../src/core/whole.js';
import { solids, stand } from '../src/core/print.js';
import { heightAt, within } from '../src/core/terrain.js';
import { inRings } from '../src/core/border.js';
import { ties } from '../src/core/back.js';
import { tiesIn } from '../src/core/tilekit.js';
import { lonToX, latToY, xToLon, yToLat } from '../src/core/geo.js';
import { PAUSE } from '../src/core/data.js';

const K = await kernel(platform.readAsset), real = Date.now; let later = 0; Date.now = () => real() + later;

// ------------------------------------------------------------------ made-up services
class Bytes { constructor() { this.b = []; } v(n) { while (n > 127) { this.b.push(n % 128 | 128); n = Math.floor(n / 128); } this.b.push(n); return this; } tag(f, w) { return this.v(f << 3 | w); } sub(f, w) { this.tag(f, 2).v(w.b.length); for (const x of w.b) this.b.push(x); return this; } str(f, s) { return this.sub(f, { b: [...Buffer.from(s, 'utf8')] }); } }
/** {name: [{type: 1 point, 2 line, 3 area, props of texts, parts: [[[x, y], ...]] in a tile of 4096}]} as a map tile. */
function tile(layers) {
  const out = new Bytes(), zig = n => n < 0 ? -n * 2 - 1 : n * 2;
  for (const [name, list] of Object.entries(layers)) {
    const l = new Bytes(), keys = [], vals = [], at = (a, v) => a.includes(v) ? a.indexOf(v) : a.push(v) - 1; l.tag(15, 0).v(2); l.str(1, name);
    for (const { type, props, parts } of list) {
      const f = new Bytes(), tags = new Bytes(), g = new Bytes(); for (const [k, v] of Object.entries(props)) tags.v(at(keys, k)).v(at(vals, v)); let x = 0, y = 0; const to = ([a, b]) => { a = Math.round(a); b = Math.round(b); g.v(zig(a - x)).v(zig(b - y)); x = a; y = b; };
      for (const p of parts) { g.v(1 << 3 | 1); to(p[0]); if (p.length > 1) { g.v(p.length - 1 << 3 | 2); p.slice(1).forEach(to); } if (type === 3) g.v(1 << 3 | 7); } f.sub(2, tags); f.tag(3, 0).v(type); f.sub(4, g); l.sub(2, f);
    }
    for (const k of keys) l.str(3, k); for (const v of vals) l.sub(4, new Bytes().str(1, v)); l.tag(5, 0).v(4096); out.sub(3, l);
  } return Uint8Array.from(out.b);
}
const count = { fine: 0, second: 0, index: 0, map: 0 };
/** land(lon, lat): metres; deep: the same from the second source; up(): whether the exact heights answer; map(to): what lies on a tile, to([lon, lat]) -> its units. */
function world({ land, deep = land, up = () => true, map = () => ({}) }) {
  globalThis.fetch = async u => {
    const url = String(u.url || u), n = /(\d+)\/(\d+)\/(\d+)\.\w+$/.exec(url)?.slice(1).map(Number);
    if (/mapterhorn/.test(url)) { count.fine++; if (!up()) throw new TypeError('fetch failed'); return new Response(JSON.stringify({ n, s: 512 })); }
    if (/terrarium/.test(url)) { count.second++; return new Response(JSON.stringify({ n, s: 256 })); }
    if (/openfreemap\.org\/planet$/.test(url)) { count.index++; return new Response(JSON.stringify({ tiles: [`https://tiles.openfreemap.org/planet/week${count.index}/{z}/{x}/{y}.pbf`] })); }
    if (/openfreemap\.org\/planet\/week/.test(url)) { count.map++; const [z, x, y] = n, k = 2 ** z; return new Response(tile(map(([lon, lat]) => [(lonToX(lon) * k - x) * 4096, (latToY(lat) * k - y) * 4096], [z, x, y]))); }
    throw new Error('nothing but made-up services: ' + new URL(url).host);
  };
  const decodeImage = async bytes => { const { n: [z, x, y], s } = JSON.parse(Buffer.from(bytes).toString()), d = new Uint8Array(s * s * 4), k = 2 ** z, f = s === 256 ? deep : land; for (let j = 0, i = 0; j < s; j++) { const lat = yToLat((y + (j + 0.5) / s) / k); for (let a = 0; a < s; a++, i += 4) { const v = f(xToLon((x + (a + 0.5) / s) / k), lat) + 32768, w = Math.floor(v); d[i] = w >> 8; d[i + 1] = w & 255; d[i + 2] = Math.min(255, Math.floor((v - w) * 256)); d[i + 3] = 255; } } return { width: s, height: s, data: d }; };
  return { K, ...platform, decodeImage, paintSize: 400 };
}
const M = 111195, D = o => clean({ ...blank(), size: 160, title: 'Test', names: { ...blank().names, count: 0 }, ...o }), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ------------------------------------------------------------------ the exact heights do not answer
{
  const C = [40.35, 42.65], k = Math.cos(C[1] * Math.PI / 180), out = (lon, lat) => ((lon - C[0]) * k * 0.3 + (lat - C[1])) * M, land = (lon, lat) => { const e = out(lon, lat); return e < 0 ? Math.min(300, -e * 0.12) : 0; }, deep = (lon, lat) => { const e = out(lon, lat); return e < 0 ? Math.min(300, -e * 0.12) : -Math.min(120, e * 0.05); };
  // the sea: everything on the far side of a straight shore, as one area far beyond the tile
  const shore = l => [C[0] + l / M / k, C[1] - l * 0.3 / M], wide = 120000, map = to => ({ water: [{ type: 3, props: { class: 'ocean' }, parts: [[to(shore(-wide)), to(shore(wide)), to([shore(wide)[0] + 0.1, C[1] + 0.4]), to([shore(-wide)[0] + 0.1, C[1] + 0.4])]] }] }); let up = false; const env = world({ land, deep, map, up: () => up }), d = o => D({ area: { center: C, width: 8000 }, ...o });
  const sea = b => { const { G, Z } = b.land.gr, zs = [], [x0, y0, x1, y1] = b.lay.box; for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) if (within(b.lay.inner, x, y, 0.5) && out(...b.lay.placement.toLonLat(x, y)) > 80) zs.push(heightAt(G, Z, x, y)); return Math.max(...zs) - Math.min(...zs); }, ground = b => [b.land.gr.lo, b.land.gr.bands].flat().map(v => +v.toFixed(2));
  const B = new Builder(env), first = await B.build(d()); check('without the exact heights the sea is level all the same', count.second > 0 && sea(first) < 0.15 && first.land.gr.lo > -6, `${sea(first).toFixed(2)} mm, lowest ground ${first.land.gr.lo.toFixed(0)} m`); check('and the page hears that the ground is coarser', first.coarse === true);
  up = true; count.fine = 0; const soon = await B.build(d({ height: 1.5 })); check('they are not asked again at every change', count.fine === 0 && soon.coarse); later += PAUSE + 1000; const good = await B.build(d({ height: 1.5 })), fresh = await new Builder(env).build(d({ height: 1.5 })); check('a minute later they are, and the ground is the exact one', count.fine > 0 && !good.coarse && same(ground(good), ground(fresh)), ground(good).join(' '));
  up = false; later += 1e6; const other = new Builder(env); await other.build(d({ area: { center: [C[0] + 0.4 / k, C[1] - 0.12], width: 8000 } })); up = true; count.fine = 0; const now = await other.build(d({ area: { center: [C[0] + 0.4 / k, C[1] - 0.12], width: 8000 } }), { again: true }); check('"Try again" asks them at once', count.fine > 0 && !now.coarse);
  up = false; later += 1e6; const two = o => d({ shape: 'square', size: 110, tiles: [[0, 0], [1, 0]], area: { center: [C[0] - 0.5 / k, C[1] + 0.15], width: 6000 }, ...o }), W = new Whole(env), a = await W.build(two()); check('several tiles: the sea is level on all of them', a.coarse && a.tiles.every(t => sea(t.b) < 0.15), a.tiles.map(t => sea(t.b).toFixed(2)).join(' '));
  up = true; later += PAUSE + 1000; const b = await W.build(two()), f = await new Whole(env).build(two()); check('and all of them get the exact ground later', !b.coarse && b.tiles.every((t, i) => same(ground(t.b), ground(f.tiles[i].b))), b.tiles.map(t => ground(t.b).join(' ')).join(' | '));
  const n = count.index; later += 7 * 3600e3; await new Builder(env).build(d({ area: { center: [C[0], C[1]], width: 7000 } })); check('a page that stays open asks for the new address of the map', count.index === n + 1);
}

// ------------------------------------------------------------------ bridges
{
  const C = [20, 49], k = Math.cos(C[1] * Math.PI / 180), at = (x, y) => [C[0] + x / M / k, C[1] + y / M], line = (to, a, b) => [Array.from({ length: 21 }, (_, i) => to(at(a[0] + (b[0] - a[0]) * i / 20, a[1] + (b[1] - a[1]) * i / 20)))];
  const way = (to, y, props) => [[[-3000, y], [-60, y], {}], [[-60, y], [60, y], { brunnel: 'bridge' }], [[60, y], [3000, y], {}]].map(([a, b, more]) => ({ type: 2, props: { ...props, ...more }, parts: line(to, a, b) })), map = to => ({ water: [{ type: 3, props: { class: 'river' }, parts: [[[-55, -4000], [-55, 4000], [55, 4000], [55, -4000]].map(p => to(at(...p)))] }], transportation: [...way(to, 300, { class: 'primary' }), ...way(to, -100, { class: 'rail' }), ...way(to, -400, { class: 'path' })] });
  const env = world({ land: () => 200, map });
  for (const [name, more] of [['streets', {}], ['without streets', { show: { ...blank().show, roads: false } }]]) {
    const d = D({ style: 'city', area: { center: C, width: 1800 }, ...more }), b = await new Builder(env).build(d), { reg, gr } = b.land, spots = [], [x0, y0, x1, y1] = b.lay.box; for (let y = y0; y < y1; y += 0.31) for (let x = x0; x < x1; x += 0.31) if (inRings(reg.deck || [], x, y) && within(b.lay.inner, x, y, 0.5)) spots.push([x, y, -1, '']);
    for (const p of solids(d, b, K).parts) for (let i = 0; i < p.tri.length; i += 3) { const [a, q, r] = [0, 1, 2].map(j => p.tri[i + j] * 3).map(o => [p.pos[o], p.pos[o + 1], p.pos[o + 2]]), e = (q[0] - a[0]) * (r[1] - a[1]) - (q[1] - a[1]) * (r[0] - a[0]); if (Math.abs(e) < 1e-9) continue; for (const s of spots) { const u = ((s[0] - a[0]) * (r[1] - a[1]) - (s[1] - a[1]) * (r[0] - a[0])) / e, v = ((q[0] - a[0]) * (s[1] - a[1]) - (q[1] - a[1]) * (s[0] - a[0])) / e; if (u < 0 || v < 0 || u + v > 1) continue; const z = a[2] + (q[2] - a[2]) * u + (r[2] - a[2]) * v; if (z > s[2]) { s[2] = z; s[3] = p.role; } } }
    const low = spots.filter(s => s[2] < heightAt(gr.G, gr.Z, s[0], s[1]) - 0.05).length, on = r => spots.filter(s => s[3] === r).length; check(`${name}: bridges carry the ground over the river, no trench`, spots.length > 20 && !low, `${low} of ${spots.length} spots lie deeper`); if (!Object.keys(more).length) check('a street goes on over its bridge, and so do the rails', on('road') > 5 && on('flat') > 5 && on('ground') > 5, `street ${on('road')}, rails ${on('flat')}, ground ${on('ground')}`);
  }
}

// ------------------------------------------------------------------ the feet, and changes in the same visit
{
  const env = world({ land: (lon, lat) => 700 + 400 * Math.sin(lon * 250) * Math.cos(lat * 250) }), area = { center: [20, 49], width: 9000 };
  // a piece of this thickness, pushed down behind the lip as far as it goes: {down: how deep it gets, lip: how much of the 2 mm at its foot the lip covers, gap: how far it is to the back}
  const L = (u, v) => { const c = Math.cos(Math.PI / 15), s = Math.sin(Math.PI / 15); return [u * c + v * s, v * c - u * s]; }, put = (m, thick) => K.sync(() => { const F = K.solid(m.pos, m.tri), hit = (a, b, v, w) => F.intersect(K.section([[L(a, v), L(b, v), L(b, w), L(a, w)]]).extrude(14)).volume(); let v = 40; while (v > 0 && hit(0.2, 0.2 + thick, v - 0.2, v + 45) < 0.5) v -= 0.2; return { down: v, lip: hit(-2, -0.3, v, v + 2) / (1.7 * 2 * 14), gap: [...Array(60).keys()].map(i => i / 5).find(g => hit(thick + g, thick + g + 0.3, v + 5, v + 12) > 20) ?? 99 }; });
  for (const [shape, size, style, detail] of [['hexagon', 160, 'none', 'standard'], ['circle', 120, 'none', 'standard'], ['poster', 90, 'none', 'fine'], ['hexagon', 120, 'none', 'resin'], ['square', 150, 'text', 'standard'], ['poster', 240, 'text', 'standard'], ['hexagon', 50, 'slim', 'standard']]) {
    const d = D({ shape, size, detail, area, frame: { style }, back: 'stand' }), b = await new Builder(env).build(d), parts = b.resin ? [...b.resin.body, ...b.resin.parts] : solids(d, b, K).parts, foot = b.lay.full[1]; let lo = 99, hi = 0; for (const p of parts) for (let i = 0; i < p.pos.length; i += 3) { lo = Math.min(lo, p.pos[i + 2]); if (Math.abs(p.pos[i]) < size * 0.1 && p.pos[i + 1] < foot + 2.6) hi = Math.max(hi, p.pos[i + 2]); }
    if (style !== 'none') hi = lo + b.lv.rim + b.lv.text; const m = stand(K, d, b), q = put(m, hi - lo), sole = Math.max(...m.pos.filter((v, i) => i % 3 === 0)) / 2, F = b.lay.full, mid = L((hi - lo) / 2, q.down + (F[3] - F[1]) / 2)[0]; check(`${shape} ${size}, frame ${style}, ${detail}: the feet hold the piece behind their lip, and it does not tip over`, q.lip > 0.95 && q.gap < 6 && mid < sole - 4, `${(hi - lo).toFixed(1)} mm thick, lip ${(q.lip * 100).toFixed(0)} %, back ${q.gap} mm behind it, its middle at ${mid.toFixed(0)} of ${sole.toFixed(0)} mm`);
  }
  // the small pictures of the looks are drawn from a quick build, which leaves out holes and texts of the back but not the body of the frame
  { const wide = l => l.reduce((v, m) => { for (let i = 0; i < m.pos.length; i += 3) v = Math.max(v, Math.abs(m.pos[i])); return v; }, 0), quick = o => new Builder({ ...env, rough: 0.2 }).build(D({ area, ...o })), a = await quick({ frame: { style: 'mat' }, shape: 'square' }), b = await quick({ frame: { style: 'none' } }); check('a quick build has the body of its frame too', a.back.meshes.length === 1 && a.back.meshes[0].role === 'frame' && wide(a.back.meshes) > 79 && !b.back.meshes.length); }
  const base = { area, tiles: [[0, 0], [1, 0], [0, 1], [1, 1]] }; for (const [a, b] of [['magnets', 'nail'], ['nail', 'magnets']]) { const W = new Whole(env); await W.build(D({ ...base, back: a })); const r = await W.build(D({ ...base, back: b })), f = await new Whole(env).build(D({ ...base, back: b })), all = q => q.tiles.map(t => ties({ ...t.b.lay, back: b }).length); check(`${a}, then ${b}: as many bow ties as the tiles have room for`, tiesIn(r) === tiesIn(f) && same(all(r), all(f)) && r.tiles.every(t => t.b.lay.back === b), `${tiesIn(r)}, fresh ${tiesIn(f)}`); }
  const bare = o => D({ area, tiles: [[0, 0], [1, 0]], frame: { style: 'none' }, ...o }), W = new Whole(env); await W.build(bare({ back: 'nail' })); const r = await W.build(bare({ back: 'plain' })), f = await new Whole(env).build(bare({ back: 'plain' })), bands = q => q.tiles.map(t => t.b.land.gr.bands.map(v => +v.toFixed(2))); check('a thinner base takes the colour bands along', same(bands(r), bands(f)), `${bands(r)[0]} and fresh ${bands(f)[0]}`);
}
end();
