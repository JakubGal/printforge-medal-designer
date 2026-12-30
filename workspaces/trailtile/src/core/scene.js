// Builds everything that is seen: the ground, water, forests, streets, the route. The result is used by the 3D view,
// by the picture maker and, together with print.js, for the print file.
import { layout, isClose } from './layout.js';
import { wider } from './tiles.js';
import { loadHeights, loadMap, mapZoom } from './data.js';
import { joined, collect, pen, tidy, tidier } from './features.js';
import { sample, heightAt, cut, contours, mark, within, plateOf, stacked, terraced, facets, folded } from './terrain.js';
import { fill, blur, cover, distance2 } from './raster.js';
import { waters } from './water.js';
import { ROLE_IDS } from './design.js';
import { cityFeatures, cityRegions } from './city.js';
import { simplify, ringArea } from './geo.js';
import { snowFrom } from './climate.js';
import { bankOf, enclosed, isLoose, landOn, seaIn } from './border.js';
import { frontiers } from './frontiers.js';

export const ID = Object.fromEntries(ROLE_IDS.map((r, i) => [r, i + 1]));
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const layerAt = (z, L) => Math.round(z / L) * L;

/** A resin map without a frame: how deep the pockets at its back may be, and how high its lowest ground lies. */
export const alone = back => { const dig = { nail: 4.4, magnets: 3 }[back] || 0.9; return { dig, low: dig + (dig < 1 ? 1.7 : 1.3) }; };
/** Heights of the print, in mm above the table. */
export function levels(lay) {
  const S = lay.size, rim = lay.style === 'none' ? 0 : S >= 150 || lay.tile?.keys ? 4 : S >= 100 ? 3.2 : 2.6, L = lay.F.layer, bare = lay.back === 'nail' ? 4.8 : lay.tile?.keys ? 4 : lay.back === 'magnets' ? 3.4 : S >= 150 ? 2.4 : 1.8;      // keys: pockets for bow ties, 3 mm deep, also below a frame
  // A resin map lies `sink` deep in its frame, which stays thick enough for a nail or magnets below it (`thick`). No pocket of a coloured part goes deeper than `dig`.
  if (lay.D.parts) {
    const own = { text: layerAt(S >= 150 ? 0.8 : 0.6, L), skin: 0.8, route: 0.6, names: 0.5, water: 0.4 }; if (rim) return { ...own, rim: 4, sink: 0.8, thick: 3.2, low: 5.6, dig: 4 };
    const { dig, low } = alone(lay.back); return { ...own, rim: 0, sink: 0, low, dig };
  }
  return { rim: layerAt(rim, L), low: layerAt(lay.style === 'none' ? bare : rim + 0.8, L), text: layerAt(S >= 150 ? 0.8 : 0.6, L), skin: 0.8, route: layerAt(0.7, L), names: layerAt(0.8, L), water: layerAt(0.45, L) };
}

// ------------------------------------------------------------------ the ground
export async function loadArea(design, env, lay, on = () => {}, signal) {
  const city = design.style === 'city', m = 2.5, around = ([x0, y0, x1, y1]) => lay.placement.worldBox(x0 - m, y0 - m, x1 + m, y1 + m), box = around((lay.tile ? wider(lay) : lay).box), like = lay.tile && around(lay.tile.like), lat = lay.lat ?? lay.center[1];
  const plain = design.style === 'line', z = mapZoom(like || box, city ? { across: 11 } : { across: 6.8 });
  let a = 0, b = 0; const tick = () => on(0.75 * a + 0.25 * b);
  const [dem, tiles] = await Promise.all([
    plain ? null : loadHeights(lay.tile ? around(wider(lay, padOf(design)).box) : box, lat, lay.D.grid / lay.scale * 0.9, env.decodeImage, { fine: env.fine, signal, like, onProgress: v => { a = v; tick(); } }),
    loadMap(box, z, { signal, onProgress: v => { b = v; tick(); } }),
  ]);
  return { dem, tiles, zoom: z, land: design.border ? enclosed(env.K, design, lay, seaIn(collect(tiles, lay.placement, lay.box, { water: p => p.class === 'ocean' }, lay.D.rough || 0.03))) : null };
}

/** Average slope of the ground at natural height, seen at the size of the piece (0.5 in the High Tatras). */
export function slope(G, inner, scale, dx = 0, dy = 0, on = null) {
  const st = Math.max(1, Math.round(1.5 / G.g)); let s = 0, n = 0;
  for (let j = 0; j + st < G.ny; j += st) for (let i = 0; i + st < G.nx; i += st) if ((!on || on[j * G.nx + i]) && within(inner, G.x0 + i * G.g - dx, G.y0 + j * G.g - dy)) { const k = j * G.nx + i; s += Math.hypot(G.h[k + st] - G.h[k], G.h[k + st * G.nx] - G.h[k]); n++; }
  return Math.max(1e-6, s / Math.max(1, n) / (st * G.g) * scale);
}

/** The ground as the land survey measured it, in place of the coarser one of the map tiles, for a map of a few houses. The two count from slightly different seas. */
function surveyed(G, lay, seen) {
  const h = new Float32Array(G.h.length), off = []; for (let j = 0, q = 0; j < G.ny; j++) for (let i = 0; i < G.nx; i++, q++) { const v = h[q] = seen.ground(...lay.placement.toLonLat(G.x0 + i * G.g, G.y0 + j * G.g)); if (v === v) off.push(G.h[q] - v); }
  if (off.length < h.length * 0.5) return null; off.sort((a, b) => a - b); const d = off[off.length >> 1]; for (let q = 0; q < h.length; q++) if (h[q] !== h[q]) h[q] = G.h[q] - d; return blur(h, G.nx, G.ny, 0.5 / G.g);
}
/** How far beyond its seams a tile knows the ground, in mm: a house can reach far over a seam, and it stands on all of its ground. */
const padOf = design => design.style === 'city' ? 40 : 8;
/** The heights of a box on a grid of g mm, smoothed for the style. at: where a tile lies in its picture. */
export function relief(design, lay, dem, box, g, at) {
  const city = design.style === 'city', G = sample(dem, lay.placement, box, g, city ? 1.5 / g : design.style === 'steps' ? 1.7 / g : design.style === 'facets' ? 0.8 / g : lay.D.parts ? 0.35 : lay.D.id === 'fine' ? 0.45 : 0.6, at);
  // ridges and valleys a little crisper than in nature: small shapes get lost at this scale otherwise
  if (design.style === 'relief') { const s = blur(G.h, G.nx, G.ny, 1.3 / G.g); for (let i = 0; i < s.length; i++) G.h[i] += 0.55 * (G.h[i] - s[i]); } return G;
}
/** The heights inside a window, the lowest first. (dx, dy): where the window lies on the grid; on: the points that count, all of them when it is left out. */
export function heightsIn(G, inner, dx = 0, dy = 0, on = null) {
  const inside = [], st = Math.max(1, Math.round(1.2 / G.g)); for (let j = 0; j < G.ny; j += st) for (let i = 0; i < G.nx; i += st) if ((!on || on[j * G.nx + i]) && within(inner, G.x0 + i * G.g - dx, G.y0 + j * G.g - dy)) inside.push(G.h[j * G.nx + i]); return inside.sort((p, q) => p - q);
}
/**
 * How the heights are drawn: {lo, hi, ex: times higher than in nature, bands: where the colours of the land change, roles: what is below, between and above them, top, step, rise: how high the lowest land stands above the plate, when only the land is shown}. sets: the heights in every window, see heightsIn(); slopes: how steep each of them is.
 * Several tiles have all of this in common. As long as the first one can keep its look it does, so that nothing jumps when another tile is added.
 */
export function drawnAs(design, lay, sets, slopes) {
  const lv = levels(lay), L = lay.D.layer, riser = (b, step) => layerAt(lv.low + Math.round((b - lv.low) / step) * step - step, L) + 2 * L, city = design.style === 'city', many = sets.length > 1, q = (a, f) => a[Math.min(a.length - 1, Math.floor(f * a.length))] ?? 0, lo = Math.min(...sets.map(a => q(a, 0.002))), hi = Math.max(...sets.map(a => q(a, 0.9995))), range = Math.max(hi - lo, 0.01), nat = range * lay.scale;
  const wide = lay.innerW / lay.scale / 1000, most = Math.max(8, (design.border ? 0.3 : 0.17) * wide ** 0.6);      // on the map of a whole country even the Alps are less than a millimetre high
  const aim = lay.innerW * (city ? 0.022 : 0.066), wish = (nat, steep, aim) => isClose(design, lay) ? 1 : city ? clamp(aim / nat, 0.5, 2.2) : clamp(aim / nat, 1, Math.min(most, Math.max(1, 0.55 / steep))); // hills never get steeper than real high mountains: a wide region of small ones would turn into spikes
  const auto = many ? Math.min(wish(Math.max(q(sets[0], 0.9995) - q(sets[0], 0.002), 0.01) * lay.scale, slopes[0], aim), wish(nat, Math.max(...slopes), aim * 2)) : wish(nat, slopes[0], aim);
  let ex = auto * design.height; if (city) ex = clamp(auto * Math.sqrt(design.height), 0.3, 4); ex = Math.min(ex, lay.innerW * 0.24 / nat);
  // Land colours change at whole layers, so a whole layer never needs two land colours. The sea has no part in them, on a small island all of them would lie in it otherwise, and neither have the small ups and downs of a wide plain.
  const all = many ? Array.from(Float64Array.from(sets.flat()).sort()) : sets[0], zs = all.map(h => lv.low + Math.max(0, h - lo) * lay.scale * ex), top = (zs.at(-1) ?? lv.low) - lv.low, sea = all.findIndex(h => h > 1.5), dry = sea > all.length * 0.03 && sea < all.length * 0.99 ? zs.slice(sea) : zs, at = (f, up) => Math.max(dry[Math.min(dry.length - 1, Math.floor(f * dry.length))] ?? 0, lv.low + top * up); let bands = [], step = 0, roles = ['ground'];
  if (!city) { bands = top < 2.2 ? [at(0.5, 0.15)] : top < 4.5 ? [at(0.36, 0.1), at(0.74, 0.25)] : [at(0.3, 0.07), at(0.62, 0.16), at(0.88, 0.28)]; bands = bands.map(b => layerAt(b, L)); for (let i = 1; i < bands.length; i++) if (bands[i] < bands[i - 1] + 4 * L) bands[i] = layerAt(bands[i - 1] + 4 * L, L); }
  if (design.style === 'steps') {
    // every plate has one colour, so a colour starts at the foot of a riser
    step = layerAt(clamp(top / 9, lay.D.id === 'standard' ? 1.0 : 0.72, 2.4), L); bands = bands.map(b => riser(b, step)).filter((b, i, a) => b > lv.low + L && (!i || b > a[i - 1] + L));
  }
  // tops below the snow are a part of their own, which the palettes of nature give another colour
  if (!city && design.style !== 'line') {
    roles = LAND[bands.length].slice(); const white = lv.low + (snowFrom(lay.lat ?? lay.center[1]) - lo) * lay.scale * ex, z = step ? riser(white, step) : layerAt(white, L);
    if (roles.at(-1) === 'peak' && z >= bands.at(-1) + 4 * L) { roles[roles.length - 1] = 'bare'; if (lv.low + top >= z + 4 * L && zs.filter(v => v >= z).length > zs.length * 0.0004) { bands.push(z); roles.push('peak'); } }
  }
  // the plate around a country has the colour of the frame, up to its first layer
  const rise = !isLoose(design) ? 0 : step || layerAt(clamp(lay.innerW * 0.011, 1.2, 3), L); if (rise) { bands = [layerAt(lv.low, L) + (step ? 2 : 1) * L, ...bands.map(b => b + rise)]; roles = ['frame', ...roles]; }
  return { lo, hi, ex, bands, roles, step, top: lv.low + rise + top, rise };
}
/** seen: from surface.js, if there is anything better than the map tiles; whole: what all tiles of a picture have in common, see survey() in whole.js */
export function ground(design, lay, area, seen = null, whole = null) {
  const lv = levels(lay), city = design.style === 'city', T = lay.tile, g = city ? Math.max(0.9, lay.innerW / 260) : Math.max(lay.D.rough ? lay.innerW / 300 : lay.D.grid, lay.D.parts ? lay.innerW / 700 : 0), flat = !area.dem;
  if (flat) { const [x0, y0, x1, y1] = lay.box, nx = 8, ny = 8, s = Math.max(x1 - x0, y1 - y0) / 5, h = new Float32Array(nx * ny); return { surveyed: false, G: { x0: (x0 + x1) / 2 - 3.5 * s + 0.0137, y0: (y0 + y1) / 2 - 3.5 * s + 0.0091, nx, ny, g: s, h }, Z: new Float32Array(h.length).fill(lv.low), lo: 0, hi: 0, ex: 1, bands: [], roles: ['ground'], flat, top: lv.low, lv }; }
  const G = relief(design, lay, area.dem, (T ? wider(lay, padOf(design)) : lay).box, g, T?.at), own = !T && seen?.base ? surveyed(G, lay, seen) : null, land = isLoose(design) ? area.land?.land || [] : null, on = land && !whole ? mark(G, land) : null; if (own) G.h = own;
  return standing(design, lay, G, whole || drawnAs(design, lay, [heightsIn(G, lay.inner, 0, 0, on)], [slope(G, lay.inner, lay.scale, 0, 0, on)]), whole && T.at, { surveyed: !!own, land, shore: !land && area.land && area.land.land !== area.land.own ? area.land.land : null });
}
/** The ground that a grid of heights becomes. drawn: from drawnAs(); at: where the map lies in a picture of several tiles, which has its folds already; gr.land: the outline of the land in mm, when only that is shown; gr.shore: the coast of a country, when its sea is shown as well; gr.sea: what of it is water after all, for the first look. */
export function standing(design, lay, G, drawn, at = null, gr = {}) {
  const { lo, hi, ex, bands, roles, step, top, rise = 0 } = drawn, lv = levels(lay); if (design.style === 'facets') G.h = at ? folded(G, G.h, drawn.folds.pts.map(p => [p[0] - at[0], p[1] - at[1], p[2]]), drawn.folds.tris) : facets(G, G.h, lay.inner, foldsOf(lay));
  let Z = new Float32Array(G.h.length); const cap = lv.low + Math.max(hi - lo, 0.01) * lay.scale * ex + (at ? 2.5 : 0.4);      // all tiles together were measured on a coarser grid, which knows the tops a little less high
  for (let i = 0; i < Z.length; i++) Z[i] = clamp(lv.low + (G.h[i] - lo) * lay.scale * ex, lv.low, cap);
  if (gr.land) { const f = landOn(G, gr.land, bankOf(lay)), wet = gr.sea ? mark(G, gr.sea) : null; for (let i = 0; i < Z.length; i++) { if (wet?.[i]) f[i] = 0; Z[i] = lv.low + f[i] * (rise + Z[i] - lv.low); } gr.edge = f; }
  if (step) { gr.H = Z; gr.step = step; Z = stacked(G, gr.H, lv.low, step, true); }
  return Object.assign(gr, { G, Z, lo, hi, ex, bands, roles, rise, flat: false, top, lv });
}
/** The size of the folds of paper mountains. */
export const foldsOf = lay => Math.max(3.4, lay.innerW / 34);
/** The steps of the land, for every number of changes between them. */
const LAND = [['low'], ['low', 'high'], ['low', 'mid', 'peak'], ['low', 'mid', 'high', 'peak']];


// ------------------------------------------------------------------ shapes on the ground
export const WOOD = p => p.class === 'wood' || p.subclass === 'forest' || p.subclass === 'wood';
export const natural = { water: p => p.class !== 'swimming_pool' && p.brunnel !== 'tunnel', waterway: p => p.brunnel !== 'tunnel' && ['river', 'canal', 'stream'].includes(p.class), landcover: p => WOOD(p) || p.class === 'ice', transportation: () => false };
/** What a design needs of the map tiles. */
export function wanted(design) {
  const city = design.style === 'city', show = { ...design.show, roads: design.show.roads ?? city }; return { show, want: { ...natural, ...(city ? cityFeatures(show) : {}), ...(show.roads && !city ? { transportation: p => ['motorway', 'trunk', 'primary', 'secondary'].includes(p.class) && p.brunnel !== 'tunnel' } : {}) } };
}

/**
 * What lies on the ground of a close map, precisely: streets, lawns and water from readGround() in osm.js instead of the map tiles. None of them overlap.
 * Paths and squares keep the colour of the ground, so they cut the lawns; walk is only for the resin map, where they lie a little lower.
 */
function closeUp(out, g, { K, D, clip, show }) {
  const fine = D.parts ? 0.18 : D.patch, S = rs => clip(K.section(rs || [])), clean = (c, wide = fine, area = D.parts ? 0.12 : fine * fine * 3) => tidy(K, c, D.parts ? 0.08 : D.gap, wide, { area, hole: area, simple: 0.01 }), less = (a, b) => a.isEmpty() || b.isEmpty() ? a : a.subtract(b), sum = l => l.reduce((a, b) => a.isEmpty() ? b : b.isEmpty() ? a : a.add(b));
  const steps = S(g.steps.map(s => s.ring)), rail = less(show.roads ? S(g.rail) : S([]), steps), road = less(show.roads ? S(g.road) : S([]), sum([steps, rail])), over = sum([steps, rail, road]), walk = less(S(g.walk), over), dry = sum([over, walk, S(g.bridge)]);
  // a strip of bare ground between a lawn and its road that is too narrow to be printed belongs to the lawn
  const reach = (c, to) => { if (c.isEmpty() || to.isEmpty()) return c; const all = c.add(to); return all.offset(fine / 2, 'Miter', 2).offset(-fine / 2, 'Miter', 2).add(all); };
  const wet = show.water ? clean(less(sum([S(g.pool), S(g.water), S(out.water)]), dry)) : S([]), green = show.forest !== false ? clean(less(reach(S(g.green), sum([over, wet])), sum([dry, wet]))) : S([]);
  Object.assign(out, { steps: rings(steps), rail: rings(clean(rail, fine * 0.8)), road: rings(clean(road)), mainRoad: [], walk: rings(clean(walk, 0.1)), water: rings(wet), lakes: rings(wet), green: rings(green), deck: [], bridge: [], span: [] });
}
/** Cleaned regions as rings in mm: water, stream, forest, ice, road ... and the route. close: from readGround(), for maps of a few houses */
export const regions = (design, lay, area, K, close = null) => lay.tile ? ended(K, lay, shapes(design, wider(lay), area, K, close)) : shapes(design, lay, area, K, close);
/** The shapes of a tile were worked out beyond its seams; here they end where it ends. Of what is left of a shape at a seam, crumbs that no nozzle could print go. wide: the shapes as they were */
function ended(K, lay, wide) {
  const thin = lay.D.patch * 0.4, out = { ...wide, wide }, cut = (rs, window) => {
    if (!rs?.length || rs.every(r => r.every(p => within(lay.inner, p[0], p[1])))) return rs; const c = K.section(rs).intersect(window), all = c.isEmpty() ? [] : c.decompose();
    return all.flatMap(q => { const l = rings(q); return l.some(r => r.some(p => !within(lay.inner, p[0], p[1], 0.03))) && q.offset(-thin / 2, 'Miter', 2).isEmpty() ? [] : l; });
  };
  return K.sync(() => { const window = K.section([lay.inner]); for (const k of ['water', 'stream', 'forest', 'ice', 'road', 'mainRoad', 'rail', 'green', 'walk', 'steps', 'deck', 'bridge', 'span']) if (wide[k]) out[k] = cut(wide[k], window); out.route = cut(wide.route, window.offset(-0.02, 'Miter', 2)); return out; });
}
function shapes(design, lay, area, K, close = null) {
  const D = lay.D, city = design.style === 'city', { show, want } = wanted(design), S = lay.innerW;
  const { rough = 0 } = D, tidy = tidier(rough), vast = !!design.border && lay.innerW / lay.scale > 2e5, F = collect(area.tiles, lay.placement, lay.box, want, rough || 0.03, { building: D.wall * 0.18, transportation: 0.05, landcover: rough || D.patch * (vast ? 0.45 : 0.1) });
  return K.sync(() => {
    const window = K.section([lay.inner]), out = {}, land = isLoose(design) ? window.intersect(K.section(area.land?.land || []).offset(-bankOf(lay) / 2 - D.gap, 'Round', 2, 12)) : null, clip = c => c.intersect(land || window);      // around the land there is only the plate
    const area2 = D.patch * D.patch;
    const water = F.areas.filter(f => f.layer === 'water'), ice = F.areas.filter(f => f.p.class === 'ice'), wood = F.areas.filter(f => f.layer === 'landcover' && WOOD(f.p)).map(f => vast ? { ...f, rings: f.rings.filter(r => Math.abs(ringArea(r)) > area2 * 0.25) } : f);      // a whole country has thousands of woods that no nozzle can print
    let wet = K.section([]);
    if (show.water && design.style !== 'line') {
      wet = tidy(K, clip(K.section(water.flatMap(f => f.rings))), D.gap, D.patch * 0.8, { area: area2 * 2.5, hole: area2 * 1.5 });
      // rivers too narrow to show as an area are drawn as a line of printable width
      const rivers = joined(F.lines.filter(f => f.layer === 'waterway' && f.p.class !== 'stream').map(f => f.line)).filter(l => len(l) > S * 0.03 || nearEdge(l, lay.inner));
      const brooks = F.lines.filter(f => f.layer === 'waterway' && f.p.class === 'stream').map(f => f.line), told = lay.tile?.after.length ? brooks.map(l => shownBy(lay, l)) : [], due = new Set(brooks.filter((_, i) => told[i]).flatMap(l => l.map(spotOf)));
      out.brooks = show.streams ? pickStreams(joined(brooks.filter((_, i) => told[i] !== false)), S, D, due) : []; const calm = l => city || rough ? l : steady(l, D.stream * 0.6), streams = out.brooks.map(l => rough ? l : smooth(calm(l), 0.25));
      const line = K.section([...pen(rivers.map(calm), city ? Math.max(D.line * 0.9, 0.7) : D.stream * 1.45), ...pen(streams, D.stream)]);
      if (city) wet = tidy(K, wet.add(clip(line)), D.gap, D.patch * 0.8, { area: area2 * 8, hole: area2 * 1.5 });
      else out.stream = rings(tidy(K, clip(line).subtract(wet.offset(0.01, 'Round', 2, 8)), D.gap, D.stream * 0.7, { area: area2 * 2, hole: area2 }));
    }
    out.water = rings(wet); out.lakes = water.filter(f => f.p.class !== 'river').flatMap(f => f.rings); if (land) out.lakes = rings(K.section(out.lakes).intersect(land));
    if (!city && design.style !== 'line') {
      if (show.forest) out.forest = rings(tidy(K, clip(K.section(wood.flatMap(f => f.rings))), D.gap * 1.5, D.patch * 1.2, { area: area2 * 7, hole: area2 * 5, simple: vast ? 0.05 : 0.02 }));
      if (ice.length) out.ice = rings(tidy(K, clip(K.section(ice.flatMap(f => f.rings))), D.gap * 1.5, D.patch * 1.2, { area: area2 * 7, hole: area2 * 5 }));
      if (show.roads) out.road = rings(tidy(K, clip(K.section(pen(joined(F.lines.filter(f => f.layer === 'transportation').map(f => f.line)), D.stream))), D.gap, D.stream * 0.7, { area: area2 * 4 }));
    }
    if (city) cityRegions(out, F, { K, lay, D, clip, wet, show, design }); if (city && close) closeUp(out, close, { K, D, clip, show });
    const w = D.line * design.routeWidth, lines = lay.route.map(l => rough ? simplify(l, rough) : smooth(simplify(city ? l : steady(l, w * 0.7), city ? 0.12 : 0.05), w * 0.22));
    out.routeLines = lines; out.routeWidth = w;
    if (lines.length) {
      let r = K.section(pen(lines, w)); r = tidy(K, r, Math.max(D.gap, w * 0.5), 0, { area: 0.1, hole: Math.max(0.35, w * w * 0.9), simple: 0.012 });      // the way there and the way back close by are one line, without slivers of ground between them
      out.route = rings(r.intersect(K.section([lay.inner]).offset(-0.02, 'Miter', 2)));
    } else out.route = [];
    // the border of a country is such a line, too; next to a run it is thinner and leaves some air to it
    const edge = frontiers(K, design, lay, area); if (edge) {
      out.border = edge.rings; out.borderWidth = edge.width; if (!lines.length) { out.route = edge.rings; out.routeWidth = edge.width; } else { out.run = out.route; const run = K.section(out.run); out.border = rings(K.section(edge.rings).subtract(run.offset(D.gap * 2, 'Round', 2, 12))); out.route = [...out.run, ...out.border]; }
    }
    return out;
  });
}
export const rings = cs => cs.isEmpty() ? [] : cs.toPolygons();
const len = l => { let d = 0; for (let i = 1; i < l.length; i++) d += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); return d; };
const nearEdge = (l, poly) => l.some(p => !within(poly, p[0], p[1], 1));

/** Long streams first, until the map would get busy. due: points of those that a neighbouring tile shows already. */
export function pickStreams(lines, S, D, due) {
  const min = S * (D.id === 'standard' ? 0.07 : 0.045), must = l => due.size > 0 && l.some(p => due.has(spotOf(p))), all = lines.map(l => [must(l) ? 1e6 : len(l), l]).filter(e => e[0] > min).sort((a, b) => b[0] - a[0]), out = []; let sum = 0; const most = S * (D.id === 'standard' ? 9 : 15);
  for (const [d, l] of all) { if (sum > most && d < 1e6) break; sum += len(l); out.push(l); } return out;
}
const spotOf = p => Math.round(p[0] * 50) + ',' + Math.round(p[1] * 50);
/** Whether the neighbours that are there already show a stream: false when it lies on the map of one of them and is not drawn there, null when it lies on none. So no stream ends at a seam. */
function shownBy(lay, l) {
  for (const n of lay.tile.after) { const dx = lay.tile.at[0] - n.at[0], dy = lay.tile.at[1] - n.at[1], in_ = l.filter(p => within(n.inner, p[0] + dx, p[1] + dy)); if (!in_.length) continue; n.spots ||= new Set(n.brooks.flatMap(b => b.map(spotOf))); return in_.some(p => n.spots.has(spotOf([p[0] + dx, p[1] + dy]))); } return null;
}
/** Takes the trembling out of a line: wiggles that are smaller than its own width only make its edges ragged. r: how far it looks to both sides, in mm. */
export function steady(l, r) {
  const all = len(l); if (l.length < 4 || all < r * 4) return l; const n = Math.min(60000, Math.ceil(all / (r / 3))), P = [l[0]]; let i = 1, on = 0; for (let k = 1; k < n; k++) { const at = all * k / n; let d; while ((d = Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1])) + on < at && i < l.length - 1) { on += d; i++; } const t = d ? Math.min(1, (at - on) / d) : 0; P.push([l[i - 1][0] + (l[i][0] - l[i - 1][0]) * t, l[i - 1][1] + (l[i][1] - l[i - 1][1]) * t]); } P.push(l.at(-1));
  let Q = P; for (let t = 0; t < 2; t++) { const X = [0], Y = [0]; for (const [x, y] of Q) { X.push(X.at(-1) + x); Y.push(Y.at(-1) + y); } Q = Q.map((_, k) => { const q = Math.min(3, k, Q.length - 1 - k), m = 2 * q + 1; return [(X[k + q + 1] - X[k - q]) / m, (Y[k + q + 1] - Y[k - q]) / m]; }); } return Q;
}
/** Rounds the corners of a line a little, so a pen can follow it. */
export function smooth(l, r) {
  if (l.length < 3 || r <= 0) return l; const out = [l[0]];
  for (let i = 1; i < l.length - 1; i++) {
    const a = l[i - 1], b = l[i], c = l[i + 1], u = Math.hypot(a[0] - b[0], a[1] - b[1]), v = Math.hypot(c[0] - b[0], c[1] - b[1]), d = Math.min(r * 2, u / 2, v / 2); if (d < 0.02) { out.push(b); continue; }
    const p = [b[0] + (a[0] - b[0]) * d / u, b[1] + (a[1] - b[1]) * d / u], q = [b[0] + (c[0] - b[0]) * d / v, b[1] + (c[1] - b[1]) * d / v];
    out.push(p); for (const t of [0.33, 0.67]) out.push([(1 - t) ** 2 * p[0] + 2 * t * (1 - t) * b[0] + t * t * q[0], (1 - t) ** 2 * p[1] + 2 * t * (1 - t) * b[1] + t * t * q[1]]); out.push(q);
  }
  out.push(l.at(-1)); return out;
}

const BANK = 14;      // mm: as far as this around a building on level ground the slope of the land may give way
/** Lakes are flat; the ground around the shapes is adjusted before the surface is built. level: outlines ([rings, ...]) of buildings that stand on level ground; whole: what all tiles of a picture have in common. */
export function settle(design, lay, gr, reg, level = [], whole = null) {
  const { G, Z } = gr; gr.border = reg.border; if (gr.flat) return;
  // the largest first: an island is no part of its lake or sea, and may have a lake of its own
  const id = new Uint16Array(G.nx * G.ny), size = r => Math.abs(ringArea(r)), all = (reg.lakes || []).filter(r => size(r) > 1.5).sort((a, b) => size(b) - size(a)).slice(0, 60000), list = []; let n = 0;
  // at a seam the ground stays as the next tile has it
  const S = lay.tile ? lay.inner : null, seam = i => { if (!S) return 1; const x = G.x0 + i % G.nx * G.g, y = G.y0 + Math.floor(i / G.nx) * G.g; let d = 1e9; S.forEach((a, m) => { const b = S[(m + 1) % S.length], ux = b[0] - a[0], uy = b[1] - a[1], f = clamp(((x - a[0]) * ux + (y - a[1]) * uy) / (ux * ux + uy * uy || 1), 0, 1); d = Math.min(d, Math.hypot(x - a[0] - ux * f, y - a[1] - uy * f)); }); return clamp(d / 4 - 0.25, 0, 1); };
  for (const rs of level) { const at = rs.map(r => r.map(p => [(p[0] - G.x0) / G.g + 0.5, (p[1] - G.y0) / G.g + 0.5])), k = new Uint8Array(id.length), on = []; fill(k, G.nx, G.ny, at); for (const r of at) for (const [x, y] of r) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const i = Math.floor(x - 0.5) + a, j = Math.floor(y - 0.5) + b; if (i >= 0 && j >= 0 && i < G.nx && j < G.ny) k[j * G.nx + i] = 1; } const H = gr.H || Z; for (let i = 0; i < k.length; i++) if (k[i]) on.push(i); if (!on.length) continue; const hs = on.map(i => H[i]).sort((p, q) => p - q), h = gr.H ? plateOf(hs[hs.length >> 1], gr.lv.low, gr.step) + gr.step / 2 : hs[hs.length >> 1]; for (const i of on) H[i] = h;
    // the ground around it comes to that level softly, not as a cliff along the cells
    const far = distance2(G.nx, G.ny, i => k[i] === 1), most = (BANK / G.g) ** 2;
    const by = new Float32Array(k.length); for (let i = 0; i < k.length; i++) { if (k[i] || !(far[i] < most)) continue; const e = H[i] - h, t = Math.sqrt(far[i]) * G.g / clamp(3 * Math.abs(e), 1.2, BANK); if (t < 1) H[i] -= e * (by[i] = (1 - t * t * (3 - 2 * t)) * seam(i)); }
    const even = blur(H, G.nx, G.ny, 2 / G.g); for (let i = 0; i < k.length; i++) if (by[i]) H[i] += (even[i] - H[i]) * Math.min(1, 3 * by[i]); }
  // a lake that lies on several tiles gets its level from the common ground, else each of them would find its own
  const over = i => { const r = list[i - 1]; if (!whole || !r || r.every(p => within(lay.inner, p[0], p[1]))) return null; const h = whole.lake(r.map(p => [p[0] + lay.tile.at[0], p[1] + lay.tile.at[1]])); return h === null ? null : (gr.rise || 0) + Math.max(gr.lv.low, gr.lv.low + (h - gr.lo) * lay.scale * gr.ex); };
  if (design.style === 'city' && !gr.H) { list.push(...all.filter(r => ringArea(r) > 0)); gr.wet = waters(G, Z, all, over, seam); return; }
  for (const r of all) { const lake = ringArea(r) > 0; if (lake) { list.push(r); n++; } fill(id, G.nx, G.ny, [r.map(p => [(p[0] - G.x0) / G.g + 0.5, (p[1] - G.y0) / G.g + 0.5])], lake ? n : 0); }
  if (gr.H) {      // stacked plates: a lake lies in the middle of its plate, so no edge runs through it
    const { H, lv: { low }, step } = gr, hs = Array.from({ length: n + 1 }, () => []); for (let i = 0; i < id.length; i++) if (id[i]) hs[id[i]].push(H[i]);
    const m = hs.map((a, i) => { if (!a.length) return 0; a.sort((p, q) => p - q); return plateOf(over(i) ?? a[Math.floor(a.length * 0.3)], low, step) + step / 2; }); for (let i = 0; i < id.length; i++) if (id[i] && Math.abs(H[i] - m[id[i]]) < 3 + step) H[i] = m[id[i]];
    if (n || whole) gr.H = blur(H, G.nx, G.ny, 0.9); gr.Z = stacked(G, gr.H, low, step, true); return;
  }
  if (n) { const hs = Array.from({ length: n + 1 }, () => []); for (let i = 0; i < id.length; i++) if (id[i]) hs[id[i]].push(Z[i]); const m = hs.map((a, i) => { if (!a.length) return 0; a.sort((p, q) => p - q); return over(i) ?? a[Math.floor(a.length * 0.3)]; }); for (let i = 0; i < id.length; i++) if (id[i] && Math.abs(Z[i] - m[id[i]]) < 3) Z[i] = m[id[i]]; }
  gr.wet = id; bed(design, gr, reg);
}
/** The route gets a bed in the slope, like a path: level from side to side and without bumps along the way, so that no rock pokes through the line. Where it passes twice, the beds melt into each other. was: the ground before the names got their shelves, which must not cut the way. */
export function bed(design, gr, reg, was = gr.Z) {
  const { G, Z, wet: keep } = gr, { routeLines: lines, routeWidth: wide } = reg; if (design.style !== 'relief' || !reg.route?.length || gr.flat || G.g >= 1) return gr;
  const flat = wide / 2 + G.g * 0.7, R = flat + Math.max(1.1, G.g * 2), n = G.nx * G.ny, W = new Float64Array(n), S = new Float64Array(n), near = new Float32Array(n).fill(1e9), ds = Math.min(0.4, G.g * 0.8);
  for (const l of lines || []) {
    const P = []; for (let k = 1; k < l.length; k++) { const [ax, ay] = l[k - 1], [bx, by] = l[k], len = Math.hypot(bx - ax, by - ay), m = Math.max(1, Math.ceil(len / ds)); for (let i = k > 1 ? 1 : 0; i <= m; i++) P.push([ax + (bx - ax) * i / m, ay + (by - ay) * i / m]); }
    if (P.length < 2) continue; let h = Float64Array.from(P, p => heightAt(G, was, p[0], p[1])); const r = Math.max(1, Math.round(Math.max(0.8, wide * 0.8) / ds));
    for (let t = 0; t < 2; t++) { const sum = new Float64Array(h.length + 1); for (let i = 0; i < h.length; i++) sum[i + 1] = sum[i] + h[i]; h = h.map((_, i) => { const q = Math.min(r, i, h.length - 1 - i); return (sum[i + q + 1] - sum[i - q]) / (2 * q + 1); }); }
    P.forEach(([x, y], k) => {
      const i0 = Math.max(0, Math.ceil((x - R - G.x0) / G.g)), i1 = Math.min(G.nx - 1, Math.floor((x + R - G.x0) / G.g)), j0 = Math.max(0, Math.ceil((y - R - G.y0) / G.g)), j1 = Math.min(G.ny - 1, Math.floor((y + R - G.y0) / G.g));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d2 = (G.x0 + i * G.g - x) ** 2 + (G.y0 + j * G.g - y) ** 2; if (d2 > R * R) continue; const o = j * G.nx + i, w = 1 / (d2 + 0.02) ** 2; W[o] += w; S[o] += w * h[k]; if (d2 < near[o]) near[o] = d2; }
    });
  }
  for (let o = 0; o < n; o++) if (W[o] && !keep?.[o]) { const t = clamp((R - Math.sqrt(near[o])) / (R - flat), 0, 1); Z[o] += (S[o] / W[o] - Z[o]) * t * t * (3 - 2 * t); } return gr;
}

// ------------------------------------------------------------------ colour of every spot of the ground
/** data: the part of every square; own: how much of the square it really has (1 to 255, 0 = nobody knows), so that the edges can be drawn where they are and not in steps, see edges() in normals.js. */
export function paint(design, lay, gr, reg, most = 1800, line = undefined) {
  const [x0, y0, x1, y1] = lay.box, T = lay.tile, px = Math.max((T ? T.like[2] - T.like[0] : x1 - x0) / most, 0.06), [ox, oy] = [x0, y0].map((v, i) => T ? Math.floor((v + T.at[i]) / px - 1) * px - T.at[i] : v - px), W = Math.ceil((T ? x1 - ox : x1 - x0) / px) + (T ? 1 : 2), H = Math.ceil((T ? y1 - oy : y1 - y0) / px) + (T ? 1 : 2), rows = H, d = new Uint8Array(W * H), own = new Uint8Array(W * H), { G, Z, roles } = gr;
  const to = r => r.map(p => [(p[0] - ox) / px, (p[1] - oy) / px]), mark = (i, c, v) => { if (c >= 0.5) { d[i] = v; own[i] = 255 * c; } else own[i] = Math.min(own[i] || 255, 255 * (1 - c)); }, put = (rs, v) => { if (rs?.length) cover(W, H, rs.map(to), (i, c) => mark(i, c, v), (a, b) => { d.fill(v, a, b); own.fill(255, a, b); }); };
  const ids = roles.map(r => ID[r]), band = z => { let k = 0; while (k < gr.bands.length && z >= gr.bands[k]) k++; return k; };
  if (roles.length === 1) { d.fill(ids[0]); own.fill(255); }
  else if (gr.H) { const { H, step, lv: { low } } = gr, nx = G.nx; for (let y = 0; y < rows; y++) { const v = clamp((oy + (y + 0.5) * px - G.y0) / G.g, 0, G.ny - 1.001), j = v | 0, b = v - j; for (let x = 0; x < W; x++) { const u = clamp((ox + (x + 0.5) * px - G.x0) / G.g, 0, nx - 1.001), i = u | 0, a = u - i, o = j * nx + i, p = H[o], q = H[o + 1], r = H[o + nx], s = H[o + nx + 1], h = (a >= b ? p + (q - p) * a + (s - q) * b : p + (s - r) * a + (r - p) * b) + Math.hypot(q - p, r - p) / G.g * 1.6 * px; d[y * W + x] = ids[band(plateOf(h, low, step) + 0.01)]; } } }
  else for (let y = 0; y < H; y++) { const my = oy + (y + 0.5) * px, v = clamp((my - G.y0) / G.g, 0, G.ny - 1.001), j = v | 0, fv = v - j; for (let x = 0; x < W; x++) { const u = clamp((ox + (x + 0.5) * px - G.x0) / G.g, 0, G.nx - 1.001), i = u | 0, fu = u - i, o = j * G.nx + i; d[y * W + x] = ids[band((Z[o] * (1 - fu) + Z[o + 1] * fu) * (1 - fv) + (Z[o + G.nx] * (1 - fu) + Z[o + G.nx + 1] * fu) * fv)]; } }
  put(reg.ice, ID.peak);
  if (reg.forest?.length) {
    const m = new Uint8Array(W * H); cover(W, H, reg.forest.map(to), (i, c) => { m[i] = 1 + 254 * c; }, (a, b) => m.fill(255, a, b)); const hist = gr.bands.map(() => 0); let all = 0;
    const zAt = i => heightAt(G, Z, ox + (i % W + 0.5) * px, oy + ((i / W | 0) + 0.5) * px);
    for (let i = 0; i < m.length; i += 37) if (m[i] > 127) { const z = zAt(i); all++; gr.bands.forEach((b, k) => { if (z >= b) hist[k]++; }); }
    let split = Infinity, best = 0.2; hist.forEach((h, k) => { const f = Math.min(h, all - h) / Math.max(1, all) * 2; if (f > best) { best = f; split = gr.bands[k]; } });
    if (line !== undefined) split = line; gr.forestSplit = split; for (let i = 0; i < m.length; i++) if (m[i]) mark(i, m[i] / 255, m[i] > 127 && split < Infinity && zAt(i) >= split ? ID.forest2 : ID.forest);
  }
  for (const [k, v] of [['green', ID.green], ['road', ID.road], ['rail', ID.flat], ['stream', ID.stream], ['water', ID.water], ['deck', ID.ground], ['track', ID.flat], ['bridge', ID.road]]) put(reg[k], v);
  return { W, H, px, x0: ox, y0: oy, data: d, own };
}

// ------------------------------------------------------------------ meshes for the view
/** The plates of the stacked style, the lowest first: [{z, all, in: a little smaller, core: without its edge}]. Call it inside K.sync. */
export function plates(K, gr, window = null) {
  const { G, H, step, lv: { low } } = gr, out = [{ z: low, all: window }]; let top = -1e9; for (const h of H) if (h > top) top = h;
  for (let k = 1; low + k * step <= top; k++) { let all = K.section(contours(G, H, low + k * step - 1e-6)); if (window) all = all.intersect(window); if (all.isEmpty()) break; out.push({ z: low + k * step, all, in: all.offset(-0.04, 'Miter', 2), core: all.offset(-0.8, 'Round', 2, 16) }); } return out;
}
/** A region lying on the plates: it climbs every edge upright. foot(z): where it starts below a plate at z; up: how far it stands above it (null = far above everything). */
export function onPlates(K, list, cs, foot, up, far = 400) {
  const out = [], put = (c, a, z) => { if (!c.isEmpty()) out.push(c.extrude((up === null ? far : z + up) - a).translate([0, 0, a])); };
  for (let k = 0; k < list.length; k++) { const p = list[k], on = p.all ? cs.intersect(p.all) : cs; if (on.isEmpty()) break; put(list[k + 1] ? on.subtract(list[k + 1].in) : on, foot(p.z), p.z); if (k) put(on.subtract(p.core), foot(list[k - 1].z), p.z); }
  return K.Manifold.union(out);
}
/** A region standing on the ground: top at ground + up, sides down to ground - down. */
export function drape(K, gr, rs, up, down, step = 0.8) {
  const { G, Z } = gr;
  if (gr.H) return K.sync(() => K.mesh(onPlates(K, plates(K, gr), K.section(rs), z => z - down, up)));
  return K.sync(() => {
    let m = K.section(rs).extrude(1); if (!gr.flat) m = m.refineToLength(step);
    m = m.warpBatch((v, n) => { for (let i = 0; i < n; i++) { const o = i * 3; v[o + 2] = heightAt(G, Z, v[o], v[o + 1]) + (v[o + 2] > 0.5 ? up : -down); } });
    return K.mesh(m);
  });
}
/** Vertical wall under a closed loop of points: from low(i) up to high(i), split by the land bands. */
export function skirt(tin, from, bands, roles) {
  const out = roles.map(() => ({ pos: [], tri: [] })), { loop, x, y, z } = tin, cuts = [from, ...bands, 1e9];
  for (let k = 0; k < roles.length; k++) {
    const lo = cuts[k], hi = cuts[k + 1], o = out[k];
    for (let i = 0; i < loop.length; i++) {
      const a = loop[i], b = loop[(i + 1) % loop.length], za = Math.min(z[a], hi), zb = Math.min(z[b], hi); if (za <= lo && zb <= lo) continue;
      const n = o.pos.length / 3; o.pos.push(x[a], y[a], lo, x[b], y[b], lo, x[b], y[b], Math.max(lo, zb), x[a], y[a], Math.max(lo, za)); o.tri.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
  }
  return out.map((o, k) => ({ role: roles[k], pos: Float32Array.from(o.pos), tri: Uint32Array.from(o.tri) })).filter(o => o.tri.length);
}
/** The bank of lakes and rivers: a low wall along the shore. */
export function banks(gr, rs, drop) {
  const pos = [], tri = [], { G, Z } = gr;
  for (const r of rs) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[j], b = r[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.8));
    for (let k = 0; k < n; k++) { const p = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n], q = [a[0] + (b[0] - a[0]) * (k + 1) / n, a[1] + (b[1] - a[1]) * (k + 1) / n], zp = heightAt(G, Z, ...p), zq = heightAt(G, Z, ...q), o = pos.length / 3; pos.push(...p, zp - drop, ...q, zq - drop, ...q, zq, ...p, zp); tri.push(o, o + 2, o + 1, o, o + 3, o + 2); }
  }
  return { pos: Float32Array.from(pos), tri: Uint32Array.from(tri) };
}

/** Share of the picture each colour takes. */
export function shares(pt) { const n = new Float64Array(ROLE_IDS.length + 1); for (let i = 0; i < pt.data.length; i += 7) n[pt.data[i]]++; const all = n.reduce((a, b) => a + b, 0) || 1, out = {}; ROLE_IDS.forEach((r, i) => { if (n[i + 1]) out[r] = n[i + 1] / all; }); return out; }
export { heightAt, plateOf, cut, terraced, contours, blur, layout, within };
