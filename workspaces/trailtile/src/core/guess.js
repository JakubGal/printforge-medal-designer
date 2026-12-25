// What a new route is like: its heights, and whether it runs through a city or through nature.
import { layout } from './layout.js';
import { loadHeights, loadMap, mapZoom } from './data.js';
import { lonToX, latToY, metresPerWorld, distM, ringArea } from './geo.js';
import { collect } from './features.js';
import { climbOf, unpackRoute } from './route.js';

/** Heights along lines from the terrain: {climb, ele: 160 even steps}. */
export async function heightsAlong(lines, env, signal) {
  const all = lines.flat(); if (all.length < 2) return { climb: null, ele: null };
  const xs = all.map(p => lonToX(p[0])), ys = all.map(p => latToY(p[1])), pad = 2e-6, lat = all[all.length >> 1][1]; let total = 0; for (const l of lines) for (let i = 1; i < l.length; i++) total += distM(l[i - 1], l[i]);
  const dem = await loadHeights([Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad], lat, Math.max(8, total / 4000), env.decodeImage, { fine: env.fine, signal });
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
