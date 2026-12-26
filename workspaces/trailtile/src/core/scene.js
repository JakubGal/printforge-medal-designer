// Builds everything that is seen: the ground, water, forests, streets, the route. The result is used by the 3D view,
// by the picture maker and, together with print.js, for the print file.
import { layout, isClose } from './layout.js';
import { loadHeights, loadMap, mapZoom } from './data.js';
import { joined, collect, pen, tidy, sieve } from './features.js';
import { sample, heightAt, cut, contours, within, plateOf, stacked, terraced, facets } from './terrain.js';
import { fill, blur } from './raster.js';
import { ROLE_IDS } from './design.js';
import { cityFeatures, cityRegions } from './city.js';
import { simplify, ringArea } from './geo.js';

export const ID = Object.fromEntries(ROLE_IDS.map((r, i) => [r, i + 1]));
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const layerAt = (z, L) => Math.round(z / L) * L;

/** Heights of the print, in mm above the table. */
export function levels(lay) {
  const S = lay.size, rim = lay.style === 'none' ? 0 : S >= 150 ? 4 : S >= 100 ? 3.2 : 2.6, L = lay.F.layer, bare = lay.back === 'nail' ? 4.8 : lay.back === 'magnets' ? 3.4 : S >= 150 ? 2.4 : 1.8;
  // A resin map lies `sink` deep in its frame, which stays thick enough for a nail or magnets below it (`thick`). No pocket of a coloured part goes deeper than `dig`.
  if (lay.D.parts) {
    const own = { text: layerAt(S >= 150 ? 0.8 : 0.6, L), skin: 0.8, route: 0.6, names: 0.5, water: 0.4 }; if (rim) return { ...own, rim: 4, sink: 0.8, thick: 3.2, low: 5.6, dig: 4 };
    const dig = { nail: 4.4, magnets: 3 }[lay.back] || 0.9; return { ...own, rim: 0, sink: 0, low: dig + (dig < 1 ? 1.7 : 1.3), dig };
  }
  return { rim: layerAt(rim, L), low: layerAt(lay.style === 'none' ? bare : rim + 0.8, L), text: layerAt(S >= 150 ? 0.8 : 0.6, L), skin: 0.8, route: layerAt(0.7, L), names: layerAt(0.8, L), water: layerAt(0.45, L) };
}

// ------------------------------------------------------------------ the ground
export async function loadArea(design, env, lay, on = () => {}, signal) {
  const [x0, y0, x1, y1] = lay.box, m = 2.5, box = lay.placement.worldBox(x0 - m, y0 - m, x1 + m, y1 + m), lat = lay.center[1], city = design.style === 'city';
  const plain = design.style === 'line', z = mapZoom(box, city ? { across: 11 } : { across: 6.8 });
  let a = 0, b = 0; const tick = () => on(0.75 * a + 0.25 * b);
  const [dem, tiles] = await Promise.all([
    plain ? null : loadHeights(box, lat, lay.D.grid / lay.scale * 0.9, env.decodeImage, { fine: env.fine, signal, onProgress: v => { a = v; tick(); } }),
    loadMap(box, z, { signal, onProgress: v => { b = v; tick(); } }),
  ]);
  return { dem, tiles, zoom: z };
}

/** Average slope of the ground at natural height, seen at the size of the piece (0.5 in the High Tatras). */
function slope(G, lay) {
  const st = Math.max(1, Math.round(1.5 / G.g)); let s = 0, n = 0;
  for (let j = 0; j + st < G.ny; j += st) for (let i = 0; i + st < G.nx; i += st) if (within(lay.inner, G.x0 + i * G.g, G.y0 + j * G.g)) { const k = j * G.nx + i; s += Math.hypot(G.h[k + st] - G.h[k], G.h[k + st * G.nx] - G.h[k]); n++; }
  return Math.max(1e-6, s / Math.max(1, n) / (st * G.g) * lay.scale);
}

/** The ground as the land survey measured it, in place of the coarser one of the map tiles, for a map of a few houses. The two count from slightly different seas. */
function surveyed(G, lay, seen) {
  const h = new Float32Array(G.h.length), off = []; for (let j = 0, q = 0; j < G.ny; j++) for (let i = 0; i < G.nx; i++, q++) { const v = h[q] = seen.ground(...lay.placement.toLonLat(G.x0 + i * G.g, G.y0 + j * G.g)); if (v === v) off.push(G.h[q] - v); }
  if (off.length < h.length * 0.5) return null; off.sort((a, b) => a - b); const d = off[off.length >> 1]; for (let q = 0; q < h.length; q++) if (h[q] !== h[q]) h[q] = G.h[q] - d; return blur(h, G.nx, G.ny, 0.5 / G.g);
}
/** seen: from surface.js, if there is anything better than the map tiles */
export function ground(design, lay, area, seen = null) {
  const lv = levels(lay), L = lay.D.layer, city = design.style === 'city', g = city ? Math.max(0.9, lay.innerW / 260) : Math.max(lay.D.grid, lay.D.parts ? lay.innerW / 700 : 0), [x0, y0, x1, y1] = lay.box, flat = !area.dem;
  let G;
  if (flat) { const nx = 8, ny = 8, s = Math.max(x1 - x0, y1 - y0) / 5; G = { x0: (x0 + x1) / 2 - 3.5 * s + 0.0137, y0: (y0 + y1) / 2 - 3.5 * s + 0.0091, nx, ny, g: s, h: new Float32Array(nx * ny) }; }
  else G = sample(area.dem, lay.placement, lay.box, g, city ? 1.5 / g : design.style === 'steps' ? 1.7 / g : design.style === 'facets' ? 0.8 / g : lay.D.parts ? 0.35 : lay.D.id === 'fine' ? 0.45 : 0.6);
  const own = !flat && seen?.base ? surveyed(G, lay, seen) : null; if (own) G.h = own;
  // ridges and valleys a little crisper than in nature: small shapes get lost at this scale otherwise
  if (!flat && !city && design.style === 'relief') { const s = blur(G.h, G.nx, G.ny, 1.3 / G.g); for (let i = 0; i < s.length; i++) G.h[i] += 0.55 * (G.h[i] - s[i]); }
  // the range of heights inside the window
  const inside = []; const st = Math.max(1, Math.round(1.2 / G.g));
  for (let j = 0; j < G.ny; j += st) for (let i = 0; i < G.nx; i += st) if (within(lay.inner, G.x0 + i * G.g, G.y0 + j * G.g)) inside.push(G.h[j * G.nx + i]);
  inside.sort((p, q) => p - q); const q = f => inside[Math.min(inside.length - 1, Math.floor(f * inside.length))] ?? 0, lo = q(0.002), hi = q(0.9995), range = Math.max(hi - lo, 0.01);
  const nat = range * lay.scale, aim = lay.innerW * (city ? 0.022 : 0.066), auto = isClose(design, lay) ? 1 : city ? clamp(aim / nat, 0.5, 2.2) : clamp(aim / nat, 1, Math.min(8, Math.max(1, 0.55 / slope(G, lay)))); // hills never get steeper than real high mountains: a wide region of small ones would turn into spikes
  let ex = auto * design.height; if (city) ex = clamp(auto * Math.sqrt(design.height), 0.3, 4); ex = Math.min(ex, lay.innerW * 0.24 / nat);
  if (design.style === 'facets') G.h = facets(G, G.h, lay.inner, Math.max(3.4, lay.innerW / 34));
  let Z = new Float32Array(G.h.length), cap = lv.low + range * lay.scale * ex + 0.4;
  for (let i = 0; i < Z.length; i++) Z[i] = flat ? lv.low : clamp(lv.low + (G.h[i] - lo) * lay.scale * ex, lv.low, cap);
  // land colours change at whole layers, so a whole layer never needs two land colours
  const zs = flat ? [lv.low] : inside.map(h => lv.low + Math.max(0, h - lo) * lay.scale * ex), at = f => zs[Math.min(zs.length - 1, Math.floor(f * zs.length))], top = zs.at(-1) - lv.low;
  let bands = []; const gr = { surveyed: !!own };
  if (!flat && !city) { bands = top < 2.2 ? [at(0.5)] : top < 4.5 ? [at(0.36), at(0.74)] : [at(0.3), at(0.62), at(0.88)]; bands = bands.map(b => layerAt(b, L)); for (let i = 1; i < bands.length; i++) if (bands[i] < bands[i - 1] + 4 * L) bands[i] = layerAt(bands[i - 1] + 4 * L, L); }
  if (design.style === 'steps' && !flat) {
    // every plate has one colour, so a colour starts at the foot of a riser
    const step = layerAt(clamp(top / 9, lay.D.id === 'standard' ? 1.0 : 0.72, 2.4), L); gr.H = Z; gr.step = step; Z = stacked(G, gr.H, lv.low, step, true); bands = bands.map(b => layerAt(lv.low + Math.round((b - lv.low) / step) * step - step, L) + 2 * L).filter((b, i, a) => b > lv.low + L && (!i || b > a[i - 1] + L));
  }
  return Object.assign(gr, { G, Z, lo, hi, ex, bands, flat, top: lv.low + top, lv });
}
const LAND = { 0: ['low'], 1: ['low', 'high'], 2: ['low', 'mid', 'peak'], 3: ['low', 'mid', 'high', 'peak'] };
export const landRoles = (design, bands) => design.style === 'city' || design.style === 'line' ? ['ground'] : LAND[bands.length];


// ------------------------------------------------------------------ shapes on the ground
const WOOD = p => p.class === 'wood' || p.subclass === 'forest' || p.subclass === 'wood';
const natural = { water: p => p.class !== 'swimming_pool' && p.brunnel !== 'tunnel', waterway: p => p.brunnel !== 'tunnel' && ['river', 'canal', 'stream'].includes(p.class), landcover: p => WOOD(p) || p.class === 'ice', transportation: () => false };

/**
 * What lies on the ground of a close map, precisely: streets, lawns and water from readGround() in osm.js instead of the map tiles. None of them overlap.
 * Paths and squares keep the colour of the ground, so they cut the lawns; walk is only for the resin map, where they lie a little lower.
 */
function closeUp(out, g, { K, D, clip, show }) {
  const fine = D.parts ? 0.18 : D.patch, S = rs => clip(K.section(rs || [])), clean = (c, wide = fine, area = D.parts ? 0.12 : fine * fine * 3) => tidy(K, c, D.parts ? 0.08 : D.gap, wide, { area, hole: area, simple: 0.01 }), less = (a, b) => a.isEmpty() || b.isEmpty() ? a : a.subtract(b), sum = l => l.reduce((a, b) => a.isEmpty() ? b : b.isEmpty() ? a : a.add(b));
  const steps = S(g.steps.map(s => s.ring)), rail = less(show.roads ? S(g.rail) : S([]), steps), road = less(show.roads ? S(g.road) : S([]), sum([steps, rail])), over = sum([steps, rail, road]), walk = less(S(g.walk), over), dry = sum([over, walk, S(g.bridge)]);
  const wet = show.water ? clean(less(sum([S(g.pool), S(g.water), S(out.water)]), dry)) : S([]), green = show.forest !== false ? clean(less(S(g.green), sum([dry, wet]))) : S([]);
  Object.assign(out, { steps: rings(steps), rail: rings(clean(rail, fine * 0.8)), road: rings(clean(road)), mainRoad: [], walk: rings(clean(walk, 0.1)), water: rings(wet), lakes: rings(wet), green: rings(green), deck: [], bridge: [], span: [] });
}
/** Cleaned regions as rings in mm: water, stream, forest, ice, road ... and the route. close: from readGround(), for maps of a few houses */
export function regions(design, lay, area, K, close = null) {
  const D = lay.D, city = design.style === 'city', show = { ...design.show, roads: design.show.roads ?? city }, S = lay.innerW;
  const want = { ...natural, ...(city ? cityFeatures(show) : {}), ...(show.roads && !city ? { transportation: p => ['motorway', 'trunk', 'primary', 'secondary'].includes(p.class) && p.brunnel !== 'tunnel' } : {}) };
  const F = collect(area.tiles, lay.placement, lay.box, want, 0.03, { building: D.wall * 0.18, transportation: 0.05, landcover: D.patch * 0.1 }), mmPerKm = lay.scale * 1000;
  return K.sync(() => {
    const window = K.section([lay.inner]), out = {}, clip = c => c.intersect(window);
    const area2 = D.patch * D.patch;
    const water = F.areas.filter(f => f.layer === 'water'), ice = F.areas.filter(f => f.p.class === 'ice'), wood = F.areas.filter(f => f.layer === 'landcover' && WOOD(f.p));
    let wet = K.section([]);
    if (show.water && design.style !== 'line') {
      wet = tidy(K, clip(K.section(water.flatMap(f => f.rings))), D.gap, D.patch * 0.8, { area: area2 * 2.5, hole: area2 * 1.5 });
      // rivers too narrow to show as an area are drawn as a line of printable width
      const rivers = joined(F.lines.filter(f => f.layer === 'waterway' && f.p.class !== 'stream').map(f => f.line)).filter(l => len(l) > S * 0.03 || nearEdge(l, lay.inner));
      const streams = show.streams ? pickStreams(joined(F.lines.filter(f => f.layer === 'waterway' && f.p.class === 'stream').map(f => f.line)), S, mmPerKm, D) : [];
      const line = K.section([...pen(rivers, city ? Math.max(D.line * 0.9, 0.7) : D.stream * 1.45), ...pen(streams, D.stream)]);
      if (city) wet = tidy(K, wet.add(clip(line)), D.gap, D.patch * 0.8, { area: area2 * 8, hole: area2 * 1.5 });
      else out.stream = rings(tidy(K, clip(line).subtract(wet.offset(0.01, 'Round', 2, 8)), D.gap, D.stream * 0.7, { area: area2 * 2, hole: area2 }));
    }
    out.water = rings(wet); out.lakes = water.filter(f => f.p.class !== 'river').map(f => f.rings.filter(r => r.outer !== false)).flat();
    if (!city && design.style !== 'line') {
      if (show.forest) out.forest = rings(tidy(K, clip(K.section(wood.flatMap(f => f.rings))), D.gap * 1.5, D.patch * 1.2, { area: area2 * 7, hole: area2 * 5 }));
      if (ice.length) out.ice = rings(tidy(K, clip(K.section(ice.flatMap(f => f.rings))), D.gap * 1.5, D.patch * 1.2, { area: area2 * 7, hole: area2 * 5 }));
      if (show.roads) out.road = rings(tidy(K, clip(K.section(pen(joined(F.lines.filter(f => f.layer === 'transportation').map(f => f.line)), D.stream))), D.gap, D.stream * 0.7, { area: area2 * 4 }));
    }
    if (city) cityRegions(out, F, { K, lay, D, clip, wet, show, design }); if (city && close) closeUp(out, close, { K, D, clip, show });
    const w = D.line * design.routeWidth, lines = lay.route.map(l => smooth(simplify(l, 0.12), w * 0.22));
    out.routeLines = lines; out.routeWidth = w;
    if (lines.length) {
      let r = K.section(pen(lines, w)); r = tidy(K, r, D.gap, 0, { area: 0.1, hole: Math.max(0.35, w * w * 0.35), simple: 0.012 });
      out.route = rings(r.intersect(K.section([lay.inner]).offset(-0.02, 'Miter', 2)));
    } else out.route = [];
    return out;
  });
}
export const rings = cs => cs.isEmpty() ? [] : cs.toPolygons();
const len = l => { let d = 0; for (let i = 1; i < l.length; i++) d += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); return d; };
const nearEdge = (l, poly) => l.some(p => !within(poly, p[0], p[1], 1));

/** Long streams first, until the map would get busy. */
function pickStreams(lines, S, mmPerKm, D) {
  const min = S * (D.id === 'standard' ? 0.07 : 0.045), all = lines.map(l => [len(l), l]).filter(e => e[0] > min).sort((a, b) => b[0] - a[0]), out = []; let sum = 0; const most = S * (D.id === 'standard' ? 9 : 15);
  for (const [d, l] of all) { if (sum > most) break; sum += d; out.push(smooth(l, 0.25)); } return out;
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

/** Lakes are flat; the ground around the shapes is adjusted before the surface is built. level: outlines ([rings, ...]) of buildings that stand on level ground. */
export function settle(design, lay, gr, reg, level = []) {
  const { G, Z } = gr; if (gr.flat) return;
  const id = new Uint16Array(G.nx * G.ny), list = (reg.lakes || []).filter(r => Math.abs(ringArea(r)) > 1.5); let n = 0;
  for (const rs of level) { const at = rs.map(r => r.map(p => [(p[0] - G.x0) / G.g + 0.5, (p[1] - G.y0) / G.g + 0.5])), k = new Uint8Array(id.length), on = []; fill(k, G.nx, G.ny, at); for (const r of at) for (const [x, y] of r) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const i = Math.floor(x - 0.5) + a, j = Math.floor(y - 0.5) + b; if (i >= 0 && j >= 0 && i < G.nx && j < G.ny) k[j * G.nx + i] = 1; } const H = gr.H || Z; for (let i = 0; i < k.length; i++) if (k[i]) on.push(i); if (!on.length) continue; const hs = on.map(i => H[i]).sort((p, q) => p - q), h = gr.H ? plateOf(hs[hs.length >> 1], gr.lv.low, gr.step) + gr.step / 2 : hs[hs.length >> 1]; for (const i of on) H[i] = h; }
  for (const r of list) { if (++n > 60000) break; fill(id, G.nx, G.ny, [r.map(p => [(p[0] - G.x0) / G.g + 0.5, (p[1] - G.y0) / G.g + 0.5])], n); }
  if (gr.H) {      // stacked plates: a lake lies in the middle of its plate, so no edge runs through it
    const { H, lv: { low }, step } = gr, hs = Array.from({ length: n + 1 }, () => []); for (let i = 0; i < id.length; i++) if (id[i]) hs[id[i]].push(H[i]);
    const m = hs.map(a => { if (!a.length) return 0; a.sort((p, q) => p - q); return plateOf(a[Math.floor(a.length * 0.3)], low, step) + step / 2; }); for (let i = 0; i < id.length; i++) if (id[i] && Math.abs(H[i] - m[id[i]]) < 3 + step) H[i] = m[id[i]];
    if (n) gr.H = blur(H, G.nx, G.ny, 0.9); gr.Z = stacked(G, gr.H, low, step, true); return;
  }
  if (n) { const hs = Array.from({ length: n + 1 }, () => []); for (let i = 0; i < id.length; i++) if (id[i]) hs[id[i]].push(Z[i]); const m = hs.map(a => { if (!a.length) return 0; a.sort((p, q) => p - q); return a[Math.floor(a.length * 0.3)]; }); for (let i = 0; i < id.length; i++) if (id[i] && Math.abs(Z[i] - m[id[i]]) < 3) Z[i] = m[id[i]]; }
}

// ------------------------------------------------------------------ colour of every spot of the ground
export function paint(design, lay, gr, reg, most = 1800) {
  const [x0, y0, x1, y1] = lay.box, px = Math.max((x1 - x0) / most, 0.06), W = Math.ceil((x1 - x0) / px) + 2, H = Math.ceil((y1 - y0) / px) + 2, rows = H, ox = x0 - px, oy = y0 - px, d = new Uint8Array(W * H), roles = landRoles(design, gr.bands), { G, Z } = gr;
  const to = r => r.map(p => [(p[0] - ox) / px, (p[1] - oy) / px]), put = (rs, v) => { if (rs?.length) fill(d, W, H, rs.map(to), v); };
  const ids = roles.map(r => ID[r]), band = z => { let k = 0; while (k < gr.bands.length && z >= gr.bands[k]) k++; return k; };
  if (roles.length === 1) d.fill(ids[0]);
  else if (gr.H) { const { H, step, lv: { low } } = gr, nx = G.nx; for (let y = 0; y < rows; y++) { const v = clamp((oy + (y + 0.5) * px - G.y0) / G.g, 0, G.ny - 1.001), j = v | 0, b = v - j; for (let x = 0; x < W; x++) { const u = clamp((ox + (x + 0.5) * px - G.x0) / G.g, 0, nx - 1.001), i = u | 0, a = u - i, o = j * nx + i, p = H[o], q = H[o + 1], r = H[o + nx], s = H[o + nx + 1], h = (a >= b ? p + (q - p) * a + (s - q) * b : p + (s - r) * a + (r - p) * b) + Math.hypot(q - p, r - p) / G.g * 1.6 * px; d[y * W + x] = ids[band(plateOf(h, low, step) + 0.01)]; } } }
  else for (let y = 0; y < H; y++) { const my = oy + (y + 0.5) * px, v = clamp((my - G.y0) / G.g, 0, G.ny - 1.001), j = v | 0, fv = v - j; for (let x = 0; x < W; x++) { const u = clamp((ox + (x + 0.5) * px - G.x0) / G.g, 0, G.nx - 1.001), i = u | 0, fu = u - i, o = j * G.nx + i; d[y * W + x] = ids[band((Z[o] * (1 - fu) + Z[o + 1] * fu) * (1 - fv) + (Z[o + G.nx] * (1 - fu) + Z[o + G.nx + 1] * fu) * fv)]; } }
  put(reg.ice, ID.peak);
  if (reg.forest?.length) {
    const m = new Uint8Array(W * H); fill(m, W, H, reg.forest.map(to), 1); const hist = gr.bands.map(() => 0); let all = 0;
    const zAt = i => heightAt(G, Z, ox + (i % W + 0.5) * px, oy + ((i / W | 0) + 0.5) * px);
    for (let i = 0; i < m.length; i += 37) if (m[i]) { const z = zAt(i); all++; gr.bands.forEach((b, k) => { if (z >= b) hist[k]++; }); }
    let split = Infinity, best = 0.2; hist.forEach((h, k) => { const f = Math.min(h, all - h) / Math.max(1, all) * 2; if (f > best) { best = f; split = gr.bands[k]; } });
    gr.forestSplit = split; for (let i = 0; i < m.length; i++) if (m[i]) d[i] = split < Infinity && zAt(i) >= split ? ID.forest2 : ID.forest;
  }
  for (const [k, v] of [['green', ID.green], ['road', ID.road], ['rail', ID.flat], ['stream', ID.stream], ['water', ID.water], ['bridge', ID.road], ['deck', ID.ground]]) put(reg[k], v);
  return { W, H, px, x0: ox, y0: oy, data: d };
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
