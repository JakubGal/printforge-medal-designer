// What a new map is about, before anything is built: quick facts from a map tile or a few, the heights of a route, and whether it runs through a city or through nature.
import { layout } from './layout.js';
import { loadHeights, loadMap, mapZoom } from './data.js';
import { lonToX, latToY, xToLon, yToLat, metresPerWorld, distM, ringArea } from './geo.js';
import { collect } from './features.js';
import { climbOf, unpackRoute } from './route.js';
import { decodeImage } from './images.js';
import { nameOf, plain } from './find.js';

// ------------------------------------------------------------------ quick facts
const N = 96, Z = 13, LIVED = /^(residential|commercial|retail|industrial|neighbourhood|quarter|suburb|university|college|school|hospital|railway|garages|bus_station)$/, HOMES = /^(city|town|village|hamlet|suburb|quarter|neighbourhood|isolated_dwelling|borough)$/;
/** Which cells of an N x N grid over a tile lie inside these areas. dots: also the cell of every outline, so that small things count. */
function cells(features, E, dots = false) {
  const out = new Uint8Array(N * N), k = N / E;
  for (const f of features) {
    const cuts = Array.from({ length: N }, () => []);
    for (const r of f.parts) {
      if (dots && r.length) { const x = r[0][0] * k | 0, y = r[0][1] * k | 0; if (x >= 0 && y >= 0 && x < N && y < N) out[y * N + x] = 1; }
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const ax = r[j][0] * k, ay = r[j][1] * k, bx = r[i][0] * k, by = r[i][1] * k; if (ay === by) continue; const hi = Math.min(N - 1, Math.ceil(Math.max(ay, by) - 0.5) - 1); for (let q = Math.max(0, Math.ceil(Math.min(ay, by) - 0.5)); q <= hi; q++) cuts[q].push(ax + (q + 0.5 - ay) / (by - ay) * (bx - ax)); }
    }
    cuts.forEach((c, q) => { c.sort((a, b) => a - b); for (let i = 0; i + 1 < c.length; i += 2) { const hi = Math.min(N - 1, Math.ceil(c[i + 1] - 0.5) - 1); for (let x = Math.max(0, Math.ceil(c[i] - 0.5)); x <= hi; x++) out[q * N + x] = 1; } });
  }
  return out;
}
/** One tile as grids: houses, land where people live, water; and what is written on it. */
function readGrid({ z, x, y, layers: L }) {
  const E = l => L[l]?.extent || 4096, pick = (l, f = () => true) => (L[l]?.features || []).filter(q => q.type === 3 && f(q.props)), houses = cells(pick('building'), E('building'), true), lived = cells(pick('landuse', p => LIVED.test(p.class)), E('landuse')), water = cells(pick('water'), E('water')), labels = [], n = 2 ** z;
  for (const [layer, kind] of [['place', 'place'], ['mountain_peak', 'peak'], ['water_name', 'lake']]) for (const f of L[layer]?.features || []) if (f.type === 1 && f.props.name) { const [u, v] = f.parts[0][0]; labels.push({ kind, p: f.props, at: [xToLon((x + u / E(layer)) / n), yToLat((y + v / E(layer)) / n)] }); }
  return { z, x, y, houses, lived, water, labels, metres: metresPerWorld(yToLat((y + 0.5) / n)) / n };
}
const known = p => { let n = 0; for (const k in p) if (k.startsWith('name:')) n++; return Math.min(1, n / 34); };
const grids = async (list, z, signal) => Promise.all(list.map(async ([x, y]) => { const n = 2 ** z, [t] = await loadMap([(x + 0.5) / n, (y + 0.5) / n, (x + 0.5) / n, (y + 0.5) / n], z, { signal }); return readGrid(t); }));
/** The cell of a tile that a spot lies in: [column, row], also outside of the tile. */
const cellOf = (g, [lon, lat]) => { const n = 2 ** g.z; return [Math.floor((lonToX(lon) * n - g.x) * N), Math.floor((latToY(lat) * n - g.y) * N)]; };
/** How much of the ground within r metres of a cell is marked, as far as this tile knows it. */
const share = (g, marks, [cx, cy], r) => { const k = r / g.metres * N, a = Math.ceil(k); let n = 0, all = 0; for (let y = Math.max(0, cy - a); y <= Math.min(N - 1, cy + a); y++) for (let x = Math.max(0, cx - a); x <= Math.min(N - 1, cx + a); x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= k * k) { all++; if (marks[y * N + x]) n++; } return all ? n / all : 0; };

/** The tile that a spot lies in. */
const tileAt = ([lon, lat], z = Z) => [Math.floor(lonToX(lon) * 2 ** z), Math.floor(latToY(lat) * 2 ** z)];
const people = g => g.lived.map((v, i) => v || g.houses[i]);
/**
 * Quick facts about a spot, from one small map tile, or two when the heart of a place lies in another one than the middle of its district:
 * {homes: 0..1 how much of the ground within 1.2 km people live on, houses: the same within 600 m for the houses alone, water,
 * label: the town, peak or lake of that name, or the town that lies there: {name, sub, rank, ele, at, same}, heart: [lon, lat] the middle of the place, labels: all of them, the nearest first}
 */
export async function factsAt(at, { name = '', settled = false, lang = '', maker = '', signal } = {}) {
  let [g] = await grids([tileAt(at)], Z, signal), lived = people(g); const n = 2 ** Z, want = plain(name), called = l => !!want && Object.keys(l.p).some(k => /^name/.test(k) && plain(l.p[k]) === want), homes = l => l.kind === 'place' && HOMES.test(l.sub);
  const labels = g.labels.map(l => ({ name: nameOf(l.p, lang, maker), kind: l.kind, sub: l.p.class, rank: +l.p.rank || 99, ele: +l.p.ele || null, fame: known(l.p), at: l.at, far: distM(at, l.at), same: called(l), p: l.p })).sort((a, b) => a.far - b.far);
  const label = labels.find(l => l.same && l.far < 12000 && (!settled || homes(l))) || (settled || !want ? labels.find(l => homes(l) && l.far < 2500 && (settled || share(g, lived, cellOf(g, at), 400) > 0.3)) : null) || null;
  let heart = settled && label ? label.at : at; const t = tileAt(heart); if (t[0] !== g.x || t[1] !== g.y) { [g] = await grids([t], Z, signal); lived = people(g); }
  if (settled) {      // some towns carry their name beside the houses, and some have no name there at all
    const here = share(g, lived, cellOf(g, heart), 450) + share(g, g.houses, cellOf(g, heart), 450) * 2; let best = null;
    for (let y = 6; y < N; y += 6) for (let x = 6; x < N; x += 6) { const spot = [xToLon((g.x + (x + 0.5) / N) / n), yToLat((g.y + (y + 0.5) / N) / n)], far = distM(heart, spot); if (far > 2500) continue; const v = share(g, lived, [x, y], 450) + share(g, g.houses, [x, y], 450) * 2 - far / 9000; if (!best || v > best.v) best = { v, spot }; }
    if (best && here < 0.12 && best.v > 0.35) heart = best.spot;
  }
  const c = cellOf(g, heart); return { homes: share(g, lived, c, 1200), houses: share(g, g.houses, c, 600), water: share(g, g.water, c, 1200), label, heart, labels };
}
/** How much of a whole window people live on, and how much of it is water, from up to four map tiles: {homes, water, labels}. Up to 7 km wide these are the tiles around its middle that know the houses, for a wider one smaller maps. */
export async function factsOver(center, width, { lang = '', maker = '', signal } = {}) {
  const w = width / metresPerWorld(center[1]), z = width < 7000 ? Z : Math.max(5, Math.min(Z - 1, Math.floor(-Math.log2(w)))), n = 2 ** z, x = lonToX(center[0]), y = latToY(center[1]), r = Math.min(w / 2, 0.5 / n), list = []; for (let i = Math.floor((x - r) * n); i <= Math.floor((x + r) * n); i++) for (let j = Math.floor((y - r) * n); j <= Math.floor((y + r) * n); j++) list.push([i, j]);
  const G = await grids(list, z, signal); let all = 0, homes = 0, wet = 0;
  for (const g of G) { const lived = people(g); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (Math.hypot((g.x + (i + 0.5) / N) / n - x, (g.y + (j + 0.5) / N) / n - y) < w / 2) { all++; if (lived[j * N + i]) homes++; if (g.water[j * N + i]) wet++; } }
  return { homes: homes / Math.max(1, all), water: wet / Math.max(1, all), heart: center, label: null, labels: G.flatMap(g => g.labels).map(l => ({ name: nameOf(l.p, lang, maker), kind: l.kind, sub: l.p.class, rank: +l.p.rank || 99, ele: +l.p.ele || null, fame: known(l.p), at: l.at, far: distM(center, l.at) })).sort((a, b) => a.far - b.far) };
}

/**
 * Quick facts about a route, from up to four map tiles: {streets: 0..1 how much of it runs between houses, water, labels: names around it, those on the route with near: true}.
 * A long route is judged by smaller maps, which do not know single houses but still know where people live.
 */
export async function factsAlong(lines, { lang = '', maker = '', signal } = {}) {
  const pts = []; for (const l of lines) for (let i = 1; i < l.length; i++) { const d = distM(l[i - 1], l[i]), k = Math.max(1, Math.round(d / 60)); for (let q = 0; q < k; q++) pts.push([l[i - 1][0] + (l[i][0] - l[i - 1][0]) * q / k, l[i - 1][1] + (l[i][1] - l[i - 1][1]) * q / k]); } if (!pts.length) return { streets: 0, water: 0, labels: [] };
  let z = Z, top = []; for (; z > 6; z--) { const n = 2 ** z, all = new Map(); for (const p of pts) { const k = Math.floor(lonToX(p[0]) * n) + '/' + Math.floor(latToY(p[1]) * n); all.set(k, (all.get(k) || 0) + 1); } top = [...all].sort((a, b) => b[1] - a[1]).slice(0, 4); if (top.reduce((s, t) => s + t[1], 0) > pts.length * 0.6) break; if (z === Z) z--; }
  const G = await grids(top.map(t => t[0].split('/').map(Number)), z, signal), at = new Map(G.map(g => [g.x + '/' + g.y, g])), n = 2 ** z; let seen = 0, in1 = 0, wet = 0;
  for (const p of pts) { const g = at.get(Math.floor(lonToX(p[0]) * n) + '/' + Math.floor(latToY(p[1]) * n)); if (!g) continue; const c = cellOf(g, p); seen++; if (g.lived[c[1] * N + c[0]] || share(g, g.houses, c, 70) > 0) in1++; if (share(g, g.water, c, 160) > 0) wet++; }
  const few = pts.filter((_, i) => i % Math.max(1, Math.round(pts.length / 400)) === 0), labels = [], had = new Set(); for (const g of G) for (const l of g.labels) { const name = nameOf(l.p, lang, maker), key = l.kind + name; if (had.has(key)) continue; had.add(key); let far = Infinity; for (const p of few) far = Math.min(far, distM(p, l.at)); labels.push({ name, kind: l.kind, sub: l.p.class, rank: +l.p.rank || 99, ele: +l.p.ele || null, fame: known(l.p), at: l.at, far, near: far < 250 }); }
  return { streets: in1 / Math.max(1, seen), water: wet / Math.max(1, seen), labels, whole: seen > pts.length * 0.99 };
}

// ------------------------------------------------------------------ heights and style
/** How hilly a line is, from one or two small tiles: {steep: metres climbed per km, rise: metres from its lowest to its highest spot}. */
export async function steepness(lines, signal) { const h = await heightsAlong(lines, { decodeImage, fine: false }, signal, 60), km = lines.reduce((s, l) => { for (let i = 1; i < l.length; i++) s += distM(l[i - 1], l[i]); return s; }, 0) / 1000; return { steep: h.climb / Math.max(0.5, km), rise: Math.max(...h.ele) - Math.min(...h.ele) }; }
/** Heights along lines from the terrain: {climb, ele: 160 even steps}. least: metres between two heights that are good enough. */
export async function heightsAlong(lines, env, signal, least = 8) {
  const all = lines.flat(); if (all.length < 2) return { climb: null, ele: null };
  const xs = all.map(p => lonToX(p[0])), ys = all.map(p => latToY(p[1])), pad = 2e-6, lat = all[all.length >> 1][1]; let total = 0; for (const l of lines) for (let i = 1; i < l.length; i++) total += distM(l[i - 1], l[i]);
  const dem = await loadHeights([Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad], lat, Math.max(least, total / 4000), env.decodeImage, { fine: env.fine, signal });
  const at = (lon, la) => { const [u, v] = dem.px(lonToX(lon), latToY(la)), x = Math.max(0, Math.min(dem.W - 1.001, u)), y = Math.max(0, Math.min(dem.H - 1.001, v)), i = x | 0, j = y | 0, a = x - i, b = y - j, o = j * dem.W + i; return (dem.data[o] * (1 - a) + dem.data[o + 1] * a) * (1 - b) + (dem.data[o + dem.W] * (1 - a) + dem.data[o + dem.W + 1] * a) * b; };
  const step = Math.max(10, total / 6000), es = [];
  for (const l of lines) { let left = 0; for (let i = 1; i < l.length; i++) { const d = distM(l[i - 1], l[i]); for (; left < d; left += step) { const t = left / d; es.push(at(l[i - 1][0] + (l[i][0] - l[i - 1][0]) * t, l[i - 1][1] + (l[i][1] - l[i - 1][1]) * t)); } left -= d; } es.push(at(...l.at(-1))); }
  // a path never jumps like the terrain model beside it does, so the line is smoothed before counting
  const w = Math.max(1, Math.round(45 / step)), soft = es.map((_, i) => { let s = 0, n = 0; for (let k = Math.max(0, i - w); k <= Math.min(es.length - 1, i + w); k++) { s += es[k]; n++; } return s / n; });
  return { climb: climbOf(soft), ele: Array.from({ length: 160 }, (_, i) => Math.round(soft[Math.min(soft.length - 1, Math.round(i / 159 * (soft.length - 1)))])) };
}

/** 'city' when most of the route (or of the area) is between buildings, the print would really show them, and it is no mountain route past villages. heights: a promise of heightsAlong for routes without heights. */
export async function guessStyle(design, env, signal, heights = null, tell = () => {}) {
  const lay = layout({ ...design, style: 'city' }), [x0, y0, x1, y1] = lay.box, box = lay.placement.worldBox(x0, y0, x1, y1); if (lay.width > 16000) return 'relief';
  const z = Math.max(13, mapZoom(box, { across: 9 })), tiles = await loadMap(box, z, { signal }), F = collect(tiles, lay.placement, lay.box, { building: () => true }, 0.05, {}), g = Math.max(1.2, 90 * lay.scale), W = Math.ceil((x1 - x0) / g) + 1, built = new Set(), least = (lay.D.text * 1.6) ** 2; let roofs = 0, large = 0;
  for (const f of F.areas) if (f.layer === 'building') for (const r of f.rings) if (r.length) { built.add(Math.floor((r[0][1] - y0) / g) * W + Math.floor((r[0][0] - x0) / g)); const a = Math.abs(ringArea(r)) * (r.outer ? 1 : -1); roofs += a; if (Math.abs(a) > least) large += a; }
  const cell = p => { const i = Math.floor((p[0] - x0) / g), j = Math.floor((p[1] - y0) / g); return built.has(j * W + i); }; let n = 0, hit = 0;
  if (lay.route.length) for (const l of lay.route) for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i], k = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / g)); for (let q = 0; q < k; q++) { n++; if (cell([a[0] + (b[0] - a[0]) * q / k, a[1] + (b[1] - a[1]) * q / k])) hit++; } }
  else for (let y = y0; y < y1; y += g) for (let x = x0; x < x1; x += g) { n++; if (cell([x, y])) hit++; }
  const share = hit / Math.max(1, n), cover = built.size / (W * Math.ceil((y1 - y0) / g)), town = lay.route.length ? share > 0.42 || (cover > 0.6 && share > 0.25) : share > 0.3;
  const km = design.route?.km || 0, climb = town && km ? design.route.climb ?? (await heights?.catch(() => null))?.climb ?? 0 : 0; const all = (x1 - x0) * (y1 - y0), seen = roofs / all > 0.085 || large / all > 0.02; tell({ share, cover, steep: climb / (km || 1), roofs: roofs / all, large: large / all });   // houses cover a third of Prague, but a thirtieth of a small town with its hills
  return town && seen && (!km || cover > 0.5 || climb < km * 35) ? 'city' : 'relief';
}
export { unpackRoute, metresPerWorld };
