// The city style. Buildings become a stack of clean height steps: gaps too narrow for the nozzle are closed, walls too
// thin are left out, small houses get hipped roofs. Every step lies inside the one below, so nothing needs supports.
import { pen, tidy, sieve, joined } from './features.js';
import { heightAt, within, contours } from './terrain.js';
import { fill, cover, blur } from './raster.js';
import { ringArea, simplify } from './geo.js';

const GREEN = new Set(['grass', 'wood', 'forest', 'park', 'garden', 'meadow', 'recreation_ground', 'village_green', 'golf_course', 'cemetery', 'allotments', 'orchard', 'vineyard', 'scrub', 'heath']);
const ROAD_M = { motorway: 24, trunk: 19, primary: 16, secondary: 13, tertiary: 11, busway: 9, raceway: 12, minor: 7.5, service: 4.5, pedestrian: 7, track: 3.5, path: 2.6 };
const MAIN = ['motorway', 'trunk', 'primary', 'secondary'];
export const cityFeatures = show => ({
  building: p => !!show.buildings && !p.hide_3d,
  transportation: p => p.brunnel !== 'tunnel' && p.class !== 'ferry' && p.class !== 'transit',
  landuse: p => ['cemetery', 'pitch', 'stadium', 'playground', 'track', 'zoo', 'theme_park', 'golf_course'].includes(p.class),
  landcover: p => GREEN.has(p.class) || GREEN.has(p.subclass) || p.class === 'ice',
});

/** Streets, rails, parks, bridges; adds them to `out` and cuts the bridges out of the water. */
export function cityRegions(out, F, { K, lay, D, clip, wet, show, design }) {
  const s = lay.scale, mw = D.patch, A = mw * mw, byClass = new Map();
  for (const f of F.lines) if (f.layer === 'transportation') { const c = f.p.class === 'rail' ? (f.p.service ? null : 'rail') : f.p.subclass === 'pedestrian' ? 'pedestrian' : f.p.class; if (!c) continue; if (!byClass.has(c)) byClass.set(c, []); byClass.get(c).push(f); }
  const width = c => Math.max(mw, (ROAD_M[c] || 6) * s * 1.05), fits = c => (ROAD_M[c] || 0) * s >= mw * (MAIN.includes(c) ? 0.12 : c === 'path' || c === 'track' ? 0.95 : 0.42);
  const chains = new Map(), chain = c => { if (!chains.has(c)) chains.set(c, joined((byClass.get(c) || []).map(f => f.line), 0.02)); return chains.get(c); }, strokesOf = (cs, grow = 0, only) => cs.flatMap(c => pen(only ? (byClass.get(c) || []).filter(only).map(f => f.line) : chain(c), width(c) + grow));
  const roads = Object.keys(ROAD_M).filter(c => byClass.has(c) && fits(c));
  const green = F.areas.filter(f => (f.layer === 'landcover' && f.p.class !== 'ice') || f.layer === 'landuse');
  if (show.forest !== false) out.green = rings(tidy(K, clip(K.section(green.flatMap(f => f.rings).filter(r => Math.abs(ringArea(r)) > A * 0.15))), D.gap, mw, { area: A * 5, hole: A * 3 }));
  if (show.roads) {
    out.road = rings(tidy(K, clip(K.section(strokesOf(roads))), D.gap * 1.2, 0, { area: A * 6, hole: A * 1.2 }));
    out.mainRoad = rings(clip(K.section(strokesOf(MAIN.filter(c => byClass.has(c)), -0.1))));
    if (byClass.has('rail')) out.rail = rings(tidy(K, clip(K.section(pen(byClass.get('rail').map(f => f.line), Math.max(mw * 0.9, 3.2 * s)))), D.gap, 0, { area: A * 6 }));
  }
  // bridges carry the ground colour (and their street) over the water
  const isBridge = f => f.p.brunnel === 'bridge', br = [...byClass.keys()].filter(c => c !== 'rail' || show.roads), deck = clip(K.section(br.flatMap(c => pen(byClass.get(c).filter(isBridge).map(f => f.line), Math.max(c === 'path' ? mw : mw * 1.3, width(c) + 0.2)))));
  const span = deck.intersect(wet.offset(0.4, 'Round', 2, 10));
  if (!span.isEmpty()) { out.deck = rings(span); out.bridge = show.roads ? rings(span.intersect(K.section(strokesOf(roads, 0, isBridge)))) : []; out.water = rings(sieve(K, wet.subtract(span), A * 2)); out.span = out.deck; }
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
  const s = lay.scale, hs = list.map(b => [b.h, b.area]).sort((a, b) => a[0] - b[0]); let sum = 0; const all = hs.reduce((t, h) => t + h[1], 0); let mid = 10;
  for (const [h, a] of hs) { sum += a; if (sum >= all * 0.5) { mid = h; break; } }
  const D = lay.D, e = Math.max(1, Math.min(4.5, Math.max(7 * D.layer, lay.innerW * 0.0076) / (mid * s))) * design.height, soft = lay.innerW * 0.06;
  return { e, mid, soft };
}

/** Height of a building in mm. Towers are held back, and nothing gets so slender that it would snap off. */
export const rise = (h, area, { s, e, soft }) => { const v = h * s * e, t = v <= soft ? v : soft + (v - soft) * 0.5; return Math.min(t, 2.6 + 9 * Math.sqrt(area)); };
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
function joinTiny(list, lay, D) {
  const limit = 2.6 * D.wall * D.wall, tiny = b => b.area < limit; let n = 0; for (const b of list) if (tiny(b)) n++; if (n < 9000) return list;
  const px = D.gap / 2, W = Math.ceil((lay.box[2] - lay.box[0]) / px) + 8, H = Math.ceil((lay.box[3] - lay.box[1]) / px) + 8, ox = lay.box[0] - 4 * px, oy = lay.box[1] - 4 * px, all = new Float32Array(W * H), few = new Float32Array(W * H), high = new Float32Array(W * H), out = [];
  for (const b of list) { const t = tiny(b), r = b.rings[0].map(p => [(p[0] - ox) / px, (p[1] - oy) / px]); cover(W, H, r, t ? (i, v) => { all[i] = Math.min(1, all[i] + v); few[i] = Math.min(1, few[i] + v); high[i] += v * b.h; } : (i, v) => { all[i] = Math.min(1, all[i] + v); }); if (!t) out.push(b); }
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

/** Splits the city into bins of neighbouring blocks: {ctx, bins: [{list, cuts, box}]}. Name plates come in later, see cityBin. */
export function cityPlan(design, lay, gr, reg, K) {
  const D = lay.D, raw = reg.buildings || [], sc = buildingScale(raw, lay, design), list = joinTiny(raw, lay, D), ctx = { D: { id: D.id, layer: D.layer, wall: D.wall, gap: D.gap }, inner: lay.inner, s: lay.scale, G: { x0: gr.G.x0, y0: gr.G.y0, nx: gr.G.nx, ny: gr.G.ny, g: gr.G.g }, Z: gr.Z, floor: gr.lv.low - 0.8, roofs: design.show.roofs !== false, e: sc.e, soft: sc.soft };
  if (!list.length) return { ctx, bins: [], count: 0 };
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
      if (n <= GROUP || gs.length === 1) { bins.push({ list: gs.flatMap(g => g.list.map(b => ({ rings: b.rings, h: b.h, area: b.area, hit: b.hit, flat: b.flat }))), box, cuts: mine && !mine.isEmpty() ? rings(mine) : [] }); return; }
      const k = box[2] - box[0] > box[3] - box[1] ? 0 : 1; gs.sort((p, q) => p.box[k] + p.box[k + 2] - q.box[k] - q.box[k + 2]); let s = 0, i = 0; while (i < gs.length - 1 && (s += gs[i].list.length) < n / 2) i++; i = Math.max(1, Math.min(gs.length - 1, i)); split(gs.slice(0, i), mine); split(gs.slice(i), mine);
    };
    split([...groups.values()], cutRings.length ? K.section(cutRings) : null);
  });
  return { ctx, bins, count: raw.length };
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

/**
 * The buildings of one bin as prisms: [{role, rings, from, to}]. `free` are rings kept clear (name plates).
 * Blocks that do not touch are worked on together, each from its highest roof down, so it takes few rounds.
 */
export function cityBin(K, ctx, bin, free = []) {
  const { D, G, Z, s, floor, roofs, e, soft } = ctx, L = D.layer, STEP = Math.max(2, Math.round(0.38 / L)), H = STEP * L, minA = D.wall * D.wall, big = minA * 1.6, mm = (h, area) => rise(h, area, { s, e, soft });
  const seg = ['Miter', 2], shut = (c, g) => c.offset(g / 2, ...seg).offset(-g / 2, ...seg), open = (c, w) => c.offset(-w / 2, ...seg).offset(w / 2, ...seg), keep = free.map(r => boxOf(r)), list = bin.list, isHit = b => b.hit || (keep.length && (q => keep.some(k => q[0] < k[2] && q[2] > k[0] && q[1] < k[3] && q[3] > k[1]))(boxOf(b.rings[0])));
  const hits = list.map(isHit);
  return K.sync(() => {
    let area = null; if (hits.some(Boolean)) { area = K.section([ctx.inner]).offset(-0.01, 'Miter', 2); const cuts = [...(bin.cuts.length ? [K.section(bin.cuts)] : []), ...free.map(f => K.section(f))]; if (cuts.length) area = area.subtract(K.CrossSection.union(cuts)); } const inside = c => area ? c.intersect(area) : c;
    // blocks: buildings that touch once narrow gaps are closed
    const blocks = rings(shut(K.section(list.flatMap(b => b.rings)), D.gap)).filter(r => ringArea(r) > 0).sort((p, q) => ringArea(q) - ringArea(p));
    const px = D.gap / 2, W = Math.ceil((bin.box[2] - bin.box[0]) / px) + 12, HH = Math.ceil((bin.box[3] - bin.box[1]) / px) + 12, ox = bin.box[0] - 6 * px, oy = bin.box[1] - 6 * px, id = new Uint16Array(W * HH), n = Math.min(blocks.length, 65535);
    for (let i = 0; i < n; i++) fill(id, W, HH, [blocks[i].map(p => [(p[0] - ox) / px, (p[1] - oy) / px])], i + 1);
    const look = (x, y) => { const i = Math.floor((x - ox) / px), j = Math.floor((y - oy) / px); if (i < 1 || j < 1 || i >= W - 1 || j >= HH - 1) return 0; const o = j * W + i; return id[o] || id[o + 1] || id[o - 1] || id[o + W] || id[o - W] || 0; };
    const blockOf = r => { const votes = new Map(); let best = 0, m = 0; const st = Math.max(1, r.length / 9 | 0); for (let i = 0; i < r.length; i += st) { const q = r[(i + 1) % r.length], v = look((r[i][0] + q[0]) / 2, (r[i][1] + q[1]) / 2) || look(r[i][0], r[i][1]); if (!v) continue; const k = (votes.get(v) || 0) + 1; votes.set(v, k); if (k > m) { m = k; best = v; } } return best; };
    const per = new Map(), houses = new Map(), alone = new Map(), steps = new Map(), at = list.map(b => blockOf(b.rings[0])); for (const v of at) alone.set(v, (alone.get(v) || 0) + 1);
    for (let q = 0; q < list.length; q++) {
      const b = list[q], r = b.rings[0], v = at[q]; if (!v) continue; let zg = 0, m = 0; const st = Math.max(1, r.length >> 3); for (let i = 0; i < r.length; i += st) { zg += heightAt(G, Z, r[i][0], r[i][1]); m++; }
      zg /= m; const real = b.area / (s * s), k = Math.max(Math.ceil((zg + 2 * L) / H), Math.round((zg + mm(Math.max(2.5, b.h), b.area)) / H)), house = roofs && !b.flat && real > 20 && real < 1100 && b.h < 24 && b.rings.length === 1;
      if (house) { if (!houses.has(k)) houses.set(k, []); houses.get(k).push(r); }
      // a house on its own needs no clean-up beyond being wide enough
      if (alone.get(v) === 1 && b.rings.length === 1 && r.length <= 12 && !hits[q]) { const t = shrink(r, D.wall * 0.48); if (t === false) continue; if (t) { if (b.area >= big) { if (!steps.has(k)) steps.set(k, []); steps.get(k).push(r); } continue; } }
      if (!per.has(v)) per.set(v, new Map()); const l = per.get(v); if (!l.has(k)) l.set(k, []); l.get(k).push(...b.rings);
    }
    const order = new Map([...per].map(([v, l]) => [v, [...l.keys()].sort((p, q) => q - p)])), rounds = Math.max(0, ...[...order.values()].map(l => l.length)); let acc = K.section([]);
    for (let r = 0; r < rounds; r++) {
      const add = []; for (const [v, ks] of order) if (ks.length > r) add.push(...per.get(v).get(ks[r]));
      if (r) acc = K.section(rings(acc).filter(q => (order.get(blockOf(q))?.length || 0) > r));
      const R = inside(shut(acc.add(inside(K.section(add))), D.gap)), T = sieve(K, open(R.subtract(acc), D.wall * 0.96).simplify(0.02), big, Math.max(0.1, D.gap * D.gap * 1.6));
      for (const q of rings(T)) { const v = blockOf(q), k = order.get(v)?.[r]; if (k === undefined) continue; if (!steps.has(k)) steps.set(k, []); steps.get(k).push(q); }
      if (r < rounds - 1) acc = acc.add(T);
    }
    const prisms = [], tr = Math.max(0.12, L / (Math.tan(40 * Math.PI / 180) * Math.max(1, e))), skin = Math.max(2, Math.round(0.36 / L)) * L, o = D.wall * 0.42;
    for (const [k, rs] of [...steps].sort((p, q) => p[0] - q[0])) {
      const T = K.section(rs), top = k * H, hs = houses.has(k) ? sieve(K, open(T.intersect(K.section(houses.get(k)).offset(D.gap * 0.6, ...seg)), D.wall * 0.9), big, 0.05) : K.section([]), rest = hs.isEmpty() ? T : T.subtract(hs);
      if (!rest.isEmpty()) prisms.push({ role: 'wall', rings: rings(rest), from: floor, to: top - skin }, { role: 'flat', rings: rings(rest), from: top - skin, to: top });
      if (hs.isEmpty()) continue;
      prisms.push({ role: 'wall', rings: rings(hs), from: floor, to: top - L }, { role: 'roof', rings: rings(hs), from: top - L, to: top });
      // most houses are simple outlines, and those are shrunk here directly; the rest goes to the geometry library
      let hard = rings(hs), easy = []; hard = hard.filter(q => { if (q.length > 12 || ringArea(q) < 0) return true; easy.push(q); return false; }); if (hard.some(q => ringArea(q) < 0)) { hard = rings(hs); easy = []; }
      for (let j = 1; j <= 14; j++) {
        const out = [], again = []; easy = easy.filter(q => { const test = shrink(q, j * tr + o); if (test === null) { again.push(q); return false; } if (!test) return false; const s2 = shrink(q, j * tr); if (s2 && ringArea(s2) > minA) out.push(s2); return true; }); hard.push(...again);
        if (hard.length) { const I = sieve(K, K.section(hard).offset(-(j * tr + o), ...seg).offset(o, ...seg), minA, 0.02); if (I.isEmpty()) hard = []; else out.push(...rings(I)); }
        if (!out.length) break; prisms.push({ role: 'roof', rings: out, from: top + (j - 1) * L, to: top + j * L });
      }
    }
    return prisms;
  });
}
/** Puts the bins together again: prisms of the same colour and height become one. */
export function joinBins(parts) {
  const by = new Map(); for (const list of parts) for (const p of list) { const k = `${p.role}|${p.from.toFixed(3)}|${p.to.toFixed(3)}`, o = by.get(k); if (o) for (const r of p.rings) o.rings.push(r); else by.set(k, { ...p, rings: p.rings.slice() }); }
  const prisms = [...by.values()].sort((a, b) => a.to - b.to); return { prisms, top: Math.max(0, ...prisms.map(p => p.to)) };
}
/** Several meshes of the same colours as one mesh per colour. */
export function joinMeshes(sets) {
  const by = new Map(); for (const set of sets) for (const m of set) { if (!by.has(m.role)) by.set(m.role, []); by.get(m.role).push(m); }
  return [...by].map(([role, ms]) => { let a = 0, b = 0; for (const m of ms) { a += m.pos.length; b += m.tri.length; } const pos = new Float32Array(a), tri = new Uint32Array(b); let i = 0, j = 0; for (const m of ms) { pos.set(m.pos, i); const o = i / 3; for (let q = 0; q < m.tri.length; q++) tri[j + q] = m.tri[q] + o; i += m.pos.length; j += m.tri.length; } return { role, pos, tri }; });
}

/** An outline moved inwards by d; false when nothing is left of it, null when it would fall apart into pieces. */
function shrink(r, d) {
  const n = r.length, out = new Array(n); let flips = 0, convex = true;
  for (let i = 0; i < n; i++) {
    const a = r[(i + n - 1) % n], b = r[i], c = r[(i + 1) % n]; let ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1]; const lu = Math.hypot(ux, uy) || 1e-9, lv = Math.hypot(vx, vy) || 1e-9; ux /= lu; uy /= lu; vx /= lv; vy /= lv;
    const cr = ux * vy - uy * vx, dt = ux * vx + uy * vy; if (cr < -1e-6) convex = false; if (dt < -0.85) return null; const k = d / (1 + dt); out[i] = [b[0] - (uy + vy) * k, b[1] + (ux + vx) * k];
  }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; if ((out[j][0] - out[i][0]) * (r[j][0] - r[i][0]) + (out[j][1] - out[i][1]) * (r[j][1] - r[i][1]) <= 0) flips++; }
  if (!flips) return convex || clear(out) ? out : null; return n <= 4 && convex ? false : null;
}
/** No edge of a small outline crosses another. */
function clear(r) { const n = r.length, side = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]); for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) { if (!i && j === n - 1) continue; const a = r[i], b = r[(i + 1) % n], c = r[j], d = r[(j + 1) % n]; if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return false; } return true; }

/** A prism, or with `top` (a small grid of heights) a piece whose upper side follows the ground. */
export function upright(K, p, from = p.from) {
  const s = K.section(p.rings), q = p.top; if (!q) return s.extrude(p.to - from).translate([0, 0, from]);
  const at = (x, y) => { const u = Math.max(0, Math.min(q.nx - 1.001, (x - q.x) / q.step)), v = Math.max(0, Math.min(q.ny - 1.001, (y - q.y) / q.step)), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * q.nx + i; return (q.z[o] * (1 - a) + q.z[o + 1] * a) * (1 - b) + (q.z[o + q.nx] * (1 - a) + q.z[o + q.nx + 1] * a) * b; };
  // a thin sheet in small triangles first, so the letters bend with the ground inside their strokes too and no ridge comes through
  const thin = 0.01; return s.extrude(thin).refineToLength(0.7).warpBatch((v, n) => { for (let i = 0; i < n; i++) { const o = i * 3; v[o + 2] = from + (Math.max(from + 0.2, at(v[o], v[o + 1])) - from) * v[o + 2] / thin; } }).simplify(0.015);
}

/** One mesh per role from prisms. */
export function prismMeshes(K, prisms) { return joinMeshes([K.sync(() => prisms.map(p => ({ role: p.role, ...K.mesh(upright(K, p)) })))]); }
