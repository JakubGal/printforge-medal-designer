// The city style. Buildings become a stack of clean height steps: gaps too narrow for the nozzle are closed, walls too
// thin are left out, small houses get hipped roofs. Every step lies inside the one below, so nothing needs supports.
import { tidier, sieve, joined } from './features.js';
import { heightAt, within, contours } from './terrain.js';
import { fill, cover, blur } from './raster.js';
import { ringArea, simplify } from './geo.js';
import { isClose } from './layout.js';
import { wider, crosses } from './tiles.js';
import { blocks, isWide, merged, ribbons } from './blocks.js';
import { kinds, rise, townBin } from './town.js';
import { tile } from './houses.js';
export { rise };

const GREEN = new Set(['grass', 'wood', 'forest', 'park', 'garden', 'meadow', 'recreation_ground', 'village_green', 'golf_course', 'cemetery', 'allotments', 'orchard', 'vineyard', 'scrub', 'heath']);
export const ROAD_M = { motorway: 24, trunk: 19, primary: 16, secondary: 13, tertiary: 11, busway: 9, raceway: 12, minor: 7.5, service: 4.5, pedestrian: 7, track: 3.5, path: 2.6 };
export const MAIN = ['motorway', 'trunk', 'primary', 'secondary'];
export const cityFeatures = show => ({
  building: p => !!show.buildings && !p.hide_3d,
  transportation: p => p.brunnel !== 'tunnel' && p.class !== 'ferry' && p.class !== 'transit',
  landuse: p => ['cemetery', 'pitch', 'stadium', 'playground', 'track', 'zoo', 'theme_park', 'golf_course'].includes(p.class),
  landcover: p => GREEN.has(p.class) || GREEN.has(p.subclass) || p.class === 'ice',
  poi: p => !!show.buildings && ['place_of_worship', 'castle', 'town_hall'].includes(p.class),
});

/** Streets, rails, parks, bridges; adds them to `out` and cuts the bridges out of the water. */
export function cityRegions(out, F, { K, lay, D, clip, wet, show, design }) {
  const s = lay.scale, mw = D.patch, A = mw * mw, byClass = new Map(), tidy = tidier(D.rough);
  for (const f of F.lines) if (f.layer === 'transportation') { const c = f.p.class === 'rail' ? (f.p.service ? null : 'rail') : f.p.subclass === 'pedestrian' ? 'pedestrian' : f.p.class; if (!c) continue; if (!byClass.has(c)) byClass.set(c, []); byClass.get(c).push(f); }
  const width = c => Math.max(mw, (ROAD_M[c] || 6) * s * 1.05), fits = c => (ROAD_M[c] || 0) * s >= mw * (MAIN.includes(c) ? 0.12 : c === 'path' || c === 'track' ? 0.95 : 0.42);
  const chains = new Map(), chain = c => { if (!chains.has(c)) chains.set(c, joined((byClass.get(c) || []).map(f => f.line), 0.02)); return chains.get(c); }, strokesOf = (cs, grow = 0, only) => cs.flatMap(c => ribbons(only ? (byClass.get(c) || []).filter(only).map(f => f.line) : chain(c), width(c) + grow));
  const roads = Object.keys(ROAD_M).filter(c => byClass.has(c) && fits(c));
  const green = F.areas.filter(f => (f.layer === 'landcover' && f.p.class !== 'ice') || f.layer === 'landuse');
  if (show.forest !== false) {
    const rs = green.flatMap(f => f.rings).filter(r => Math.abs(ringArea(r)) > A * 0.15), many = lay.tile || !D.rough && rs.reduce((n, r) => n + r.length, 0) > 8000, small = { area: A * 5, hole: A * 3 };
    out.green = rings(many ? clip(K.section(merged(lay, rs, D.gap, mw, small))) : tidy(K, clip(K.section(rs)), D.gap, mw, small));
  }
  if (show.roads) {
    out.road = rings(tidy(K, clip(K.section(strokesOf(roads))), D.gap * 1.2, 0, { area: A * 6, hole: A * 1.2 }));
    out.mainRoad = rings(clip(K.section(strokesOf(MAIN.filter(c => byClass.has(c)), -0.1))));
    if (byClass.has('rail')) out.rail = rings(tidy(K, clip(K.section(ribbons(joined(byClass.get('rail').map(f => f.line), 0.02), Math.max(mw * 0.9, 3.2 * s)))), D.gap, 0, { area: A * 6 }));
  }
  // bridges carry the ground colour (and their street) over the water
  const isBridge = f => f.p.brunnel === 'bridge', br = [...byClass.keys()].filter(c => c !== 'rail' || show.roads), deck = clip(K.section(br.flatMap(c => ribbons(byClass.get(c).filter(isBridge).map(f => f.line), Math.max(c === 'path' ? mw : mw * 1.3, width(c) + 0.2)))));
  const span = deck.intersect(wet.offset(0.4, 'Round', 2, 10));
  if (!span.isEmpty()) { out.deck = rings(span); out.bridge = show.roads ? rings(span.intersect(K.section(strokesOf(roads, 0, isBridge)))) : []; out.water = rings(sieve(K, wet.subtract(span), A * 2)); out.span = out.deck; if (out.rail) out.track = rings(span.intersect(K.section(out.rail))); }
  if (isWide(lay)) out.lanes = Object.keys(ROAD_M).filter(c => byClass.has(c) && !['service', 'track', 'path', 'raceway'].includes(c)).map(c => ({ lines: chain(c), width: fits(c) ? width(c) : D.gap * 1.35 }));
  if (out.rail && out.deck) out.bridge = [...(out.bridge || [])];
  out.buildings = polygonsOf(F.areas.filter(f => f.layer === 'building'));
  out.landmarks = F.points;
}
const rings = cs => cs.isEmpty() ? [] : cs.toPolygons();

/** One entry per building outline: {rings, h, area}. */
function polygonsOf(features) {
  const out = [];
  for (const f of features) {
    const h = f.p.render_height ?? 6; let cur = null;
    for (const r of f.rings) { if (r.outer !== false || !cur) { cur = { rings: [r], h, area: Math.abs(ringArea(r)) }; out.push(cur); } else { cur.rings.push(r); cur.area -= Math.abs(ringArea(r)); } }
  }
  return out;
}

/** How tall buildings are drawn: small towns get taller houses, very tall towers are held back a little. */
export function buildingScale(list, lay, design) {
  if (lay.tile?.tall) return lay.tile.tall;      // the same on all tiles of a picture
  const s = lay.scale, hs = list.map(b => [b.h, b.area]).sort((a, b) => a[0] - b[0]); let sum = 0; const all = hs.reduce((t, h) => t + h[1], 0); let mid = 10;
  for (const [h, a] of hs) { sum += a; if (sum >= all * 0.5) { mid = h; break; } }
  const D = lay.D, near = isClose(design, lay), e = Math.max(1, Math.min(3.2, Math.max(5 * D.layer, lay.innerW * 0.0042) / (mid * s))) * design.height, soft = lay.innerW * (near ? 0.55 : 0.06);
  return { e, mid, soft, near };
}

/** How high the houses around a spot are: most of them stay below this. */
export function roofsAround(list, scale, [x0, y0, x1, y1]) {
  const hs = []; let all = 0; for (const b of list) { const p = b.rings[0][0]; if (p[0] < x0 || p[0] > x1 || p[1] < y0 || p[1] > y1) continue; const a = Math.min(3, b.area); hs.push([rise(b.h, b.area, scale), a]); all += a; }
  hs.sort((a, b) => a[0] - b[0]); let sum = 0; for (const [h, a] of hs) { sum += a; if (sum >= all * 0.88) return h; } return 0;
}

/** Buildings that stand close together must be worked on together; groups that do not touch can be done one by one. */
const GROUP = 260;
const boxOf = r => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of r) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; } return [x0, y0, x1, y1]; };

/**
 * In a map of a whole big city most houses are far smaller than anything a nozzle can print. Those are drawn as mapmakers
 * do it: joined to blocks along the streets, each block as high as its houses are on average. Bigger buildings stay exact.
 */
export function joinTiny(list, lay, D) {
  const limit = 2.6 * D.wall * D.wall, tiny = b => b.area < limit; let n = 0; for (const b of list) if (tiny(b)) n++; if (n < 9000) return list;
  const px = D.gap / 2, W = Math.ceil((lay.box[2] - lay.box[0]) / px) + 8, H = Math.ceil((lay.box[3] - lay.box[1]) / px) + 8, ox = lay.box[0] - 4 * px, oy = lay.box[1] - 4 * px, all = new Float32Array(W * H), few = new Float32Array(W * H), high = new Float32Array(W * H), out = [];
  for (const b of list) { const t = tiny(b), r = b.rings[0].map(p => [(p[0] - ox) / px, (p[1] - oy) / px]); cover(W, H, [r], t ? (i, v) => { all[i] = Math.min(1, all[i] + v); few[i] = Math.min(1, few[i] + v); high[i] += v * b.h; } : (i, v) => { all[i] = Math.min(1, all[i] + v); }); if (!t) out.push(b); }
  // where houses stand loosely, the rows along the streets still show: the limit follows how dense the area is
  const dense = blur(all, W, H, 0.65 / px), near = blur(few, W, H, D.gap * 0.74 / px), mask = new Uint8Array(W * H); for (let i = 0; i < near.length; i++) { near[i] -= Math.max(0.17, Math.min(0.5, dense[i] * 0.97)); if (near[i] >= 0) mask[i] = 1; }
  const id = pieces(mask, W, H), sum = new Map(); for (let i = 0; i < id.length; i++) if (id[i] && few[i] > 0) { const s = sum.get(id[i]) || [0, 0]; s[0] += high[i]; s[1] += few[i]; sum.set(id[i], s); }
  const G = { x0: ox + px / 2, y0: oy + px / 2, nx: W, ny: H, g: px }, by = new Map();
  for (const r0 of contours(G, near, 0)) {
    let v = 0; for (let i = 0; i < r0.length && !v; i += Math.max(1, r0.length >> 3)) { const a = r0[i], b = r0[(i + 1) % r0.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; for (const d of [0.6, 1.1]) { const x = Math.floor(((a[0] + b[0]) / 2 - (b[1] - a[1]) / l * px * d - ox) / px), y = Math.floor(((a[1] + b[1]) / 2 + (b[0] - a[0]) / l * px * d - oy) / px); if (x >= 0 && y >= 0 && x < W && y < H && (v = id[y * W + x])) break; } }
    if (!v) continue; const r = simplify(r0.concat([r0[0]]), D.wall * 0.11); r.pop(); const a = r.length > 2 ? ringArea(r) : 0; if (a > 0 ? a < 1.6 * D.wall * D.wall : a > -D.gap * D.gap) continue; if (!by.has(v)) by.set(v, []); by.get(v).push(r);
  }
  for (const [v, rs] of by) { const s = sum.get(v); if (!s) continue; rs.sort((p, q) => ringArea(q) - ringArea(p)); if (ringArea(rs[0]) > 0) out.push({ rings: rs, h: s[0] / s[1], area: rs.reduce((q, r) => q + ringArea(r), 0), flat: true }); }
  return out;
}

/** Which way west is on the piece. */
const westOf = lay => { const [lon, lat] = lay.center, a = lay.placement.toMm(lon, lat), b = lay.placement.toMm(lon - 0.001, lat), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
/** Where houses have flat roofs: 2 = nearly all of them (around the south of the Mediterranean and in the Gulf), 1 = those in towns (the Americas), 0 = elsewhere. */
export const flatRoofs = ([lon, lat]) => lat > 8 && lat < 37.2 && lon > -20 && lon < 60 ? 2 : lon > -170 && lon < -30 ? 1 : 0;

const middle = b => { const q = boxOf(b.rings[0]); return [(q[0] + q[2]) / 2, (q[1] + q[3]) / 2]; }, away = (b, dx, dy) => ({ ...b, rings: b.rings.map(r => r.map(p => [p[0] + dx, p[1] + dy])) });
/** Houses near a seam are the same on both sides: what the neighbour that was built first made of them counts. */
function agreed(list, lay, wide) {
  const T = lay.tile; for (const n of T.after) { if (!n.near) continue; const dx = n.at[0] - T.at[0], dy = n.at[1] - T.at[1], theirs = b => { const [x, y] = middle(b); return within(n.near.wide, x - dx, y - dy); }; list = list.filter(b => !theirs(b)); for (const b of n.near.houses) { const o = away(b, dx, dy), [x, y] = middle(o); if (within(wide.inner, x, y, -2)) list.push(o); } } return list;
}
/** Marks what stands on a seam, with its ground and, for a block, its height as the first tile has them. Gives what the neighbours that come later have to know. */
function seamed(known, list, lay, wide, { G, Z }) {
  const T = lay.tile, cuts = [], ground = b => { const r = b.rings[0], st = Math.max(1, r.length >> 3); let z = 0, n = 0; for (let i = 0; i < r.length; i += st) { z += heightAt(G, Z, r[i][0], r[i][1]); n++; } return z / n; };
  for (const b of list) {
    if (!crosses(lay, [b.rings[0]])) continue; b.seam = true; cuts.push(b); if (b.kind === 'block') for (const n of T.after) {
      const dx = T.at[0] - n.at[0], dy = T.at[1] - n.at[1]; let best = null, most = 0; for (const o of n.near?.blocks || []) { let v = 0; for (const [x, y] of b.rings[0]) if (within(n.near.wide, x + dx, y + dy) && holds(o.rings[0], x + dx, y + dy)) v++; for (const [x, y] of o.rings[0]) if (within(wide.inner, x - dx, y - dy) && holds(b.rings[0], x - dx, y - dy)) v++; if (v > most) { most = v; best = o; } }
      if (best) { b.h = best.h; b.land = best.land; b.area = best.area; break; }
    } b.land ??= ground(b);
  }
  return { wide: wide.inner, houses: known.filter(b => { const [x, y] = middle(b); return within(wide.inner, x, y) && T.round.some(w => within(w, x, y, -10)); }), blocks: cuts.filter(b => b.kind === 'block') };
}
const holds = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
/** Whether nothing of a box lies in a convex window. */
const beside = ([a, b, c, d], w) => w.some((p, i) => { const q = w[(i + 1) % w.length], nx = p[1] - q[1], ny = q[0] - p[0]; return (nx > 0 ? c - p[0] : a - p[0]) * nx + (ny > 0 ? d - p[1] : b - p[1]) * ny < 0; });

/** Splits the city into bins of neighbouring blocks: {ctx, bins: [{list, cuts, box}]}. Name plates come in later, see cityBin. A tile is worked out beyond its seams, near: what its neighbours have to know. */
export function cityPlan(design, lay0, gr, reg, K) {
  const T = lay0.tile, lay = T ? wider(lay0) : lay0; if (T) reg = { ...reg.wide, buildings: reg.buildings };
  const D = lay.D, raw = reg.buildings || [], sc = buildingScale(raw, lay, design); let known = kinds(raw.map(b => ({ ...b })), reg.landmarks || [], { s: lay.scale, slim: 1.4 * D.wall, west: westOf(lay), flat: flatRoofs(lay.center) }); if (T) known = agreed(known, lay0, lay);
  const list = isWide(lay) ? blocks(K, known, { lanes: reg.lanes || [], keep: [...(reg.water || []), ...(reg.rail || [])], lay }) : known, told = T ? seamed(known, list, lay0, lay, gr) : null, ctx = { ...(T ? { end: lay0.inner } : {}), D: { id: D.id, layer: D.layer, wall: D.wall, gap: D.gap }, inner: lay.inner, s: lay.scale, G: { x0: gr.G.x0, y0: gr.G.y0, nx: gr.G.nx, ny: gr.G.ny, g: gr.G.g }, Z: gr.Z, floor: gr.lv.low - 0.8, roofs: design.show.roofs !== false, e: sc.e, soft: sc.soft };
  if (!list.length) return { ctx, bins: [], count: 0, near: told };
  const px = Math.max(D.gap / 2, lay.innerW / 2200), pad = 6, W = Math.ceil((lay.box[2] - lay.box[0]) / px) + 2 * pad, H = Math.ceil((lay.box[3] - lay.box[1]) / px) + 2 * pad, ox = lay.box[0] - pad * px, oy = lay.box[1] - pad * px, to = p => [(p[0] - ox) / px, (p[1] - oy) / px];
  // the streets and the route that buildings have to keep clear of
  const clear = D.id === 'fine' ? 0.2 : 0.3, cutRings = K.sync(() => { const cuts = []; if (reg.route?.length) cuts.push(K.section(reg.route).offset(clear, 'Round', 2, 12)); if (reg.mainRoad?.length) cuts.push(K.section(reg.mainRoad)); return cuts.length ? rings(K.CrossSection.union(cuts).simplify(0.01)) : []; });
  const busy = new Uint8Array(W * H); if (cutRings.length) fill(busy, W, H, cutRings.map(r => r.map(to))); const near = widen(busy, W, H, 2);
  const mask = new Uint8Array(W * H), out = []; for (const b of list) { b.box = boxOf(b.rings[0]); if (b.box[2] < lay.box[0] || b.box[0] > lay.box[2] || b.box[3] < lay.box[1] || b.box[1] > lay.box[3]) continue; out.push(b); fill(mask, W, H, b.rings.map(r => r.map(to))); }
  const label = pieces(mask, W, H), groups = new Map();
  for (const b of out) {
    b.hit = b.rings[0].some(p => !within(lay.inner, p[0], p[1], 0.05)); if (!b.hit && cutRings.length) { const [x0, y0, x1, y1] = b.box, i1 = Math.min(W - 1, (x1 - ox) / px | 0), j1 = Math.min(H - 1, (y1 - oy) / px | 0); for (let j = Math.max(0, (y0 - oy) / px | 0); j <= j1 && !b.hit; j++) for (let i = Math.max(0, (x0 - ox) / px | 0); i <= i1; i++) if (near[j * W + i]) { b.hit = true; break; } }
    let id = 0; for (const p of b.rings[0]) { const i = Math.floor((p[0] - ox) / px), j = Math.floor((p[1] - oy) / px); if (i >= 0 && j >= 0 && i < W && j < H && (id = label[j * W + i])) break; } if (!id) id = -1 - groups.size;
    let g = groups.get(id); if (!g) groups.set(id, g = { list: [], box: [1e9, 1e9, -1e9, -1e9] }); g.list.push(b); g.box = [Math.min(g.box[0], b.box[0]), Math.min(g.box[1], b.box[1]), Math.max(g.box[2], b.box[2]), Math.max(g.box[3], b.box[3])];
  }
  const bins = []; K.sync(() => {
    const split = (gs, cs) => {
      const n = gs.reduce((v, g) => v + g.list.length, 0), box = gs.reduce((v, g) => [Math.min(v[0], g.box[0]), Math.min(v[1], g.box[1]), Math.max(v[2], g.box[2]), Math.max(v[3], g.box[3])], [1e9, 1e9, -1e9, -1e9]), hit = gs.some(g => g.list.some(b => b.hit));
      const mine = cs && hit ? cs.intersect(K.section([[[box[0] - 1, box[1] - 1], [box[2] + 1, box[1] - 1], [box[2] + 1, box[3] + 1], [box[0] - 1, box[3] + 1]]])) : null;
      if (n <= GROUP || gs.length === 1) { bins.push({ list: gs.flatMap(g => g.list.map(b => ({ rings: b.rings, h: b.h, area: b.area, hit: b.hit, flat: b.flat, kind: b.kind, roof: b.roof, ...(b.seam ? { seam: true, land: b.land } : {}) }))), box, cuts: mine && !mine.isEmpty() ? rings(mine) : [] }); return; }
      const k = box[2] - box[0] > box[3] - box[1] ? 0 : 1; gs.sort((p, q) => p.box[k] + p.box[k + 2] - q.box[k] - q.box[k + 2]); let s = 0, i = 0; while (i < gs.length - 1 && (s += gs[i].list.length) < n / 2) i++; i = Math.max(1, Math.min(gs.length - 1, i)); split(gs.slice(0, i), mine); split(gs.slice(i), mine);
    };
    split([...groups.values()], cutRings.length ? K.section(cutRings) : null);
  });
  return T ? { ctx, bins: bins.filter(b => !beside(b.box, lay0.inner)), count: raw.filter(b => within(lay0.inner, ...middle(b))).length, near: told } : { ctx, bins, count: raw.length };
}

/**
 * The houses of a town for a very small picture: {meshes, top}. Boxes with a level top, the smallest ones as wide as in print, and only what is seen from outside. free: rings that they keep clear of, streets: rings on which none of them stands.
 * The library is slow with so many of them, so it only gets those with yards or many corners and those that touch the edge of the map or something that has to stay clear.
 */
export function boxes(K, design, lay, gr, list, free, streets) {
  const s = lay.scale, sc = { s, ...buildingScale(list, lay, design) }, least = 1.4 * lay.D.wall, floor = gr.lv.low - 0.8, lid = 0.36, out = {}, hard = new Map(), px = 0.4, [x0, y0, x1, y1] = lay.box, W = Math.ceil((x1 - x0) / px) + 4, H = Math.ceil((y1 - y0) / px) + 4, to = p => [(p[0] - x0) / px + 2, (p[1] - y0) / px + 2], busy = new Uint8Array(W * H).fill(1), way = new Uint8Array(W * H); let high = 0;
  fill(busy, W, H, [lay.inner.map(to)], 0); fill(busy, W, H, free.map(r => r.map(to))); fill(way, W, H, streets.map(r => r.map(to))); const near = widen(busy, W, H, 1), on = (mask, p) => { const [x, y] = to(p); return mask[Math.max(0, Math.min(H - 1, y | 0)) * W + Math.max(0, Math.min(W - 1, x | 0))]; };
  const of = role => out[role] ||= { pos: [], tri: [] }, sides = (q, r, a, b) => { for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const n = q.pos.length / 3, [x, y] = r[j], [u, v] = r[i]; q.pos.push(x, y, a, u, v, a, u, v, b, x, y, b); q.tri.push(n, n + 1, n + 2, n, n + 2, n + 3); } };
  for (const b of list) {
    const [x, y] = middle(b); if (!(b.area > least * least / 50) || on(way, [x, y])) continue; const tall = design.show.roofs !== false && !b.flat && b.area > 14 * s * s, role = tall ? 'roof' : 'flat', f = least / Math.sqrt(b.area), rs = f > 1 ? [b.rings[0].map(p => [x + (p[0] - x) * f, y + (p[1] - y) * f])] : b.rings, z = heightAt(gr.G, gr.Z, x, y) + rise(b.h * (tall ? 0.88 : 1), b.area, sc), step = z > 10 ? 2 : 0.5, top = Math.max(lid, Math.round(z / step) * step), k = role + top, r = rs[0]; high = Math.max(high, top);
    if (rs.length > 1 || r.length > 16 || r.some(p => on(near, p))) { if (!hard.has(k)) hard.set(k, { top, role, rings: [] }); hard.get(k).rings.push(...rs); continue; }
    const m = of(role), o = m.pos.length / 3; try { for (const i of tile([r.map((p, i) => [p[0], p[1], o + i])])) m.tri.push(i); } catch { continue; } for (const p of r) m.pos.push(p[0], p[1], top); sides(m, r, top - lid, top); sides(of('wall'), r, floor, top - lid);      // what has no area is no house
  }
  K.sync(() => { const room = K.section([lay.inner]).subtract(K.section(free)); for (const { top, role, rings: l } of hard.values()) { const c = K.section(l).intersect(room); if (c.isEmpty()) continue; for (const r of rings(c)) sides(of('wall'), r, floor, top - lid); const m = of(role), o = m.pos.length / 3, g = K.mesh(c.extrude(lid).translate([0, 0, top - lid])); for (const v of g.pos) m.pos.push(v); for (const i of g.tri) m.tri.push(o + i); } });
  return { top: high, meshes: Object.entries(out).map(([role, m]) => ({ role, pos: new Float32Array(m.pos), tri: new Uint32Array(m.tri) })) };
}

/** Marks grown by r pixels in every direction. */
function widen(m, W, H, r) {
  const a = new Uint8Array(W * H), b = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) { const o = y * W; let last = -1e9; for (let x = 0; x < W; x++) { if (m[o + x]) last = x; if (x - last <= r) a[o + x] = 1; } last = 1e9; for (let x = W - 1; x >= 0; x--) { if (m[o + x]) last = x; if (last - x <= r) a[o + x] = 1; } }
  const down = new Int32Array(W).fill(-1e9), up = new Int32Array(W).fill(1e9); for (let y = 0; y < H; y++) { const o = y * W; for (let x = 0; x < W; x++) { if (a[o + x]) down[x] = y; if (y - down[x] <= r) b[o + x] = 1; } } for (let y = H - 1; y >= 0; y--) { const o = y * W; for (let x = 0; x < W; x++) { if (a[o + x]) up[x] = y; if (up[x] - y <= r) b[o + x] = 1; } } return b;
}
/** Numbers the connected pieces of a mask, row by row. */
function pieces(m, W, H) {
  const id = new Int32Array(W * H), up = [0], root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let y = 0; y < H; y++) { const o = y * W; for (let x = 0; x < W; x++) { if (!m[o + x]) continue; const s = x; while (x < W && m[o + x]) x++; let k = 0; if (y) for (let i = Math.max(0, s - 1); i <= Math.min(W - 1, x); i++) { const v = id[o - W + i]; if (!v) continue; const r = root(v); if (!k) k = r; else if (r !== k) { up[Math.max(r, k)] = Math.min(r, k); k = Math.min(r, k); } } if (!k) { k = up.length; up.push(k); } id.fill(k, o + s, o + x); } }
  for (let i = 0; i < id.length; i++) if (id[i]) id[i] = root(id[i]); return id;
}

/** The houses of one bin, see townBin(). Those of a tile end where it ends: what crosses a seam is cut there, and what would be left as a thin sliver goes. */
export function cityBin(K, ctx, bin, free = []) {
  const all = townBin(K, ctx, bin, free), { end, D } = ctx, [a, b, c, d] = bin.box; if (!end || [[a, b], [c, b], [c, d], [a, d]].every(p => within(end, p[0], p[1], 0.1))) return all;
  return K.sync(() => {
    const window = K.section([end]).offset(-0.01, 'Miter', 2), rings = all.flatMap(p => p.rings || []); let room = window; if (!rings.length) return [];
    const thin = K.CrossSection.nonZero(rings).intersect(window).decompose().filter(q => q.offset(-D.wall * 0.3, 'Miter', 2).isEmpty()); if (thin.length) room = room.subtract(K.CrossSection.union(thin).offset(0.02, 'Miter', 2)); const box = room.extrude(400).translate([0, 0, -1]);
    return all.flatMap(p => { if (p.rings) { const q = K.section(p.rings).intersect(room); return q.isEmpty() ? [] : [{ ...p, rings: q.toPolygons() }]; } const m = K.solid(p.pos, p.tri).intersect(box); if (m.isEmpty()) return []; const g = K.mesh(m), z = m.boundingBox(); return [{ ...p, ...g, from: z.min[2], to: z.max[2] }]; });
  });
}
/** Puts the bins together again: prisms of the same colour and height become one; the roofs, which are meshes, become solids with their volume and the area of their steep sides, for the estimate. */
export function joinBins(parts) {
  const by = new Map(), solids = []; for (const list of parts) for (const p of list) { if (p.tri) { solids.push(weighed(p)); continue; } const k = `${p.role}|${p.from.toFixed(3)}|${p.to.toFixed(3)}`, o = by.get(k); if (o) for (const r of p.rings) o.rings.push(r); else by.set(k, { ...p, rings: p.rings.slice() }); }
  const prisms = [...by.values()].sort((a, b) => a.to - b.to); return { prisms, solids, top: Math.max(0, ...prisms.map(p => p.to), ...solids.map(p => p.to)) };
}
function weighed(m) { const { pos: p, tri } = m; let vol = 0, side = 0; for (let i = 0; i < tri.length; i += 3) { const a = tri[i] * 3, b = tri[i + 1] * 3, c = tri[i + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z); if (Math.abs(z) < l * 0.6) side += l / 2; vol += (z * (p[a + 2] + p[b + 2] + p[c + 2])) / 6; } return { ...m, vol, side }; }
/** Several meshes of the same colours as one mesh per colour. */
export function joinMeshes(sets) {
  const by = new Map(); for (const set of sets) for (const m of set) { if (!by.has(m.role)) by.set(m.role, []); by.get(m.role).push(m); }
  return [...by].map(([role, ms]) => { let a = 0, b = 0; for (const m of ms) { a += m.pos.length; b += m.tri.length; } const pos = new Float32Array(a), tri = new Uint32Array(b); let i = 0, j = 0; for (const m of ms) { pos.set(m.pos, i); const o = i / 3; for (let q = 0; q < m.tri.length; q++) tri[j + q] = m.tri[q] + o; i += m.pos.length; j += m.tri.length; } return { role, pos, tri }; });
}

/** One mesh per role from prisms. */
export function prismMeshes(K, prisms) { return joinMeshes([K.sync(() => prisms.map(p => p.tri ? { role: p.role, pos: p.pos, tri: p.tri } : ({ role: p.role, ...K.mesh(K.section(p.rings).extrude(p.to - p.from).translate([0, 0, p.from])) })))]); }
