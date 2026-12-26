// The first look at a picture of several tiles: the ground of all of them within seconds, with rough heights and painted shapes, so that nobody looks at empty places while one tile after the other is built, see whole.js. For one map alone there is sketch.js.
import { loadMap, mapZoom } from './data.js';
import { collect, pen } from './features.js';
import { MAIN, ROAD_M } from './city.js';
import { ribbons } from './blocks.js';
import { bounds } from './layout.js';
import { fill } from './raster.js';
import { hasBorder, hasOthers, isEdged, isLoose, ringsOn, seaIn } from './border.js';
import { others } from './frontiers.js';
import { cut, terraced } from './terrain.js';
import { ID, WOOD, ground, levels, paint, shares, skirt, standing, wanted } from './scene.js';

const move = (ring, [x, y]) => ring.map(p => [p[0] + x, p[1] + y]), MOST = 1400;      // dots: how wide the painted picture is at most
/** All the land of the picture, in mm. */
export const allOf = list => bounds(list.flatMap(t => move(t.lay.inner, t.at)));
/** The map tiles for it, coarser than those that one tile needs for itself. */
export async function loadPlan(list, signal) { const [a, b, c, e] = allOf(list), box = list[0].lay.placement.worldBox(a - 2, b - 2, c + 2, e + 2); return loadMap(box, mapZoom(box, { across: 5 }), { signal }); }

/** What lies on the ground, straight from the map tiles, as rings in mm of the picture. Nothing is cleaned or united, for a moment it is good enough. */
function shapes(d, lay, tiles, box, px) {
  const { show, want } = wanted(d), city = d.style === 'city', { D, scale: s } = lay, F = collect(tiles, lay.placement, box, want, px * 0.4), out = {}, areas = is => F.areas.filter(is).flatMap(f => f.rings), lines = is => F.lines.filter(is).map(f => f.line), river = f => f.layer === 'waterway' && f.p.class !== 'stream', road = f => f.layer === 'transportation';
  if (show.water) { out.water = areas(f => f.layer === 'water'); const l = pen(lines(river), city ? Math.max(D.line * 0.9, 0.7) : D.stream * 1.45); if (city) out.water.push(...l); else out.stream = l; }
  if (city) {
    if (show.forest !== false) out.green = areas(f => f.layer === 'landuse' || f.layer === 'landcover' && f.p.class !== 'ice');
    if (show.roads) { out.road = Object.keys(ROAD_M).filter(c => ROAD_M[c] * s >= D.patch * (MAIN.includes(c) ? 0.12 : 0.42)).flatMap(c => ribbons(lines(f => road(f) && f.p.class === c), Math.max(D.patch, ROAD_M[c] * s * 1.05))); out.rail = ribbons(lines(f => road(f) && f.p.class === 'rail' && !f.p.service), Math.max(D.patch * 0.9, 3.2 * s)); }
    out.houses = areas(f => f.layer === 'building');
  } else { if (show.forest) out.forest = areas(f => f.layer === 'landcover' && WOOD(f.p)); out.ice = areas(f => f.p.class === 'ice'); if (show.roads) out.road = pen(lines(road), D.stream); }
  return out;
}
/** Some columns and rows of a grid. */
const piece = (A, W, i, j, w, h) => { const out = new A.constructor(w * h); for (let y = 0; y < h; y++) out.set(A.subarray((j + y) * W + i, (j + y) * W + i + w), y * w); return out; };
/** Every k-th point of a grid, and its last ones. */
function thinned(G, k) { if (k < 2) return { ...G, h: G.h.slice() }; const nx = Math.ceil((G.nx - 1) / k) + 1, ny = Math.ceil((G.ny - 1) / k) + 1, h = new Float32Array(nx * ny); for (let j = 0, o = 0; j < ny; j++) for (let i = 0; i < nx; i++, o++) h[o] = G.h[Math.min(G.ny - 1, j * k) * G.nx + Math.min(G.nx - 1, i * k)]; return { x0: G.x0, y0: G.y0, nx, ny, g: G.g * k, h }; }

/** The ground of the tiles in `want`, made like that of builder.js, for the eye only. drawn: from survey() in whole.js, null for a flat map; tiles: from loadPlan(), empty when they did not come in time. */
export function overview(d, list, drawn, tiles, want = list) {
  const { lay } = list[0], box = allOf(list), lv = levels(lay), px = Math.max(box[2] - box[0], box[3] - box[1]) / MOST, all = { ...lay, box, inner: null, tile: undefined }, reg = d.style === 'line' ? {} : shapes(d, lay, tiles, box, px);
  const own = hasBorder(d) ? ringsOn(d.border, lay.placement) : null, sea = own && seaIn(collect(tiles, lay.placement, box, { water: p => p.class === 'ocean' }, px * 0.4));
  const gr = drawn ? standing(d, lay, thinned(drawn.G, Math.ceil(Math.sqrt(drawn.G.nx * drawn.G.ny / 260000))), drawn, [0, 0], isLoose(d) ? { land: own, sea } : {}) : ground(d, all, { dem: null }), pt = paint(d, all, gr, reg, (box[2] - box[0]) / px), put = (rs, v) => fill(pt.data, pt.W, pt.H, rs.map(r => r.map(p => [(p[0] - pt.x0) / pt.px, (p[1] - pt.y0) / pt.px])), v);
  if (own) { const line = own.map(r => [...r, r[0]]); if (isLoose(d)) { const on = new Uint8Array(pt.data.length), at = rs => rs.map(r => r.map(p => [(p[0] - pt.x0) / pt.px, (p[1] - pt.y0) / pt.px])); fill(on, pt.W, pt.H, at(own)); fill(on, pt.W, pt.H, at(sea), 0); if (isEdged(d)) put(pen(line, lay.D.line * 1.6), ID.route); for (let i = 0; i < on.length; i++) if (!on[i]) pt.data[i] = ID.frame; } else { put(pen(line, lay.D.line * d.routeWidth), ID.route); if (d.show.water && d.style !== 'line') put(sea, ID.water); } }
  if (hasOthers(d)) { const o = others(d, { ...all, D: { ...lay.D, rough: px * 0.4 } }, tiles, own || []); put(pen(o.lines, o.wide), ID.route); }
  if (reg.houses) put(reg.houses, ID.roof); put(pen(lay.route, lay.D.line * d.routeWidth * 1.3), ID.route);
  return want.map(({ lay, at }) => {
    const { G } = gr, B = move([lay.box.slice(0, 2), lay.box.slice(2)], at), range = (o, g, n, a, b) => { const i = Math.max(0, Math.floor((a - o) / g) - 1); return [i, Math.min(n - 1, Math.ceil((b - o) / g) + 1) - i + 1]; }, [i, nx] = range(G.x0, G.g, G.nx, B[0][0], B[1][0]), [j, ny] = range(G.y0, G.g, G.ny, B[0][1], B[1][1]), own = { ...gr, G: { ...G, x0: G.x0 + i * G.g - at[0], y0: G.y0 + j * G.g - at[1], nx, ny, h: undefined }, Z: piece(gr.Z, G.nx, i, j, nx, ny), ...(gr.H ? { H: piece(gr.H, G.nx, i, j, nx, ny) } : {}) };
    const [u, W] = range(pt.x0, pt.px, pt.W, B[0][0], B[1][0]), [v, H] = range(pt.y0, pt.px, pt.H, B[0][1], B[1][1]), P = { W, H, px: pt.px, x0: pt.x0 + u * pt.px - at[0], y0: pt.y0 + v * pt.px - at[1], data: piece(pt.data, pt.W, u, v, W, H) };
    const tin = own.H ? terraced(cut(own.G, own.H, lay.inner), lv.low, own.step) : cut(own.G, own.Z, lay.inner); return { rough: true, gr: own, reg: { route: [], brooks: [] }, tin, paint: P, roles: gr.roles, walls: skirt(tin, lay.style === 'none' ? 0 : lv.rim - 0.4, gr.bands, gr.roles), banks: null, share: shares(P), waterDrop: lv.water };
  });
}
