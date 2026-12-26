// The outline of a country, a region or a national park: how it gets from the place search into a design, and from there onto the map as one raised line.
// In a design it is a list of rings, written like the lines of a run but in larger steps, `per` of them for one degree. Land lies to the left of the line: outer rings run counterclockwise, the ones around a hole clockwise.
import { encodeLine, decodeLine, hull, simplify, ringArea, lonIn, lonToX, latToY, yToLat, metresPerWorld } from './geo.js';
import { fill } from './raster.js';
import { sieve } from './features.js';
import { colorsOf } from './design.js';
import { ROLES, looks, oneColour } from './palettes.js';

/** So many points are enough for a wall map, and few enough for a link. */
const MOST = 600;
const boxOf = r => { let a = 9, b = 9, c = -9, d = -9; for (const [x, y] of r) { if (x < a) a = x; if (y < b) b = y; if (x > c) c = x; if (y > d) d = y; } return [a, b, c, d]; }, room = b => (b[2] - b[0]) * (b[3] - b[1]), around = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];

/**
 * What a design keeps of an area in GeoJSON: {lines, per, as} for design.border, or null. Parts on the other side of the world are left out, such as Alaska, Svalbard or French Guiana: a map that showed them
 * all would show the country itself very small.
 */
export function borderFrom(geo) {
  const all = (geo?.type === 'Polygon' ? [geo.coordinates] : geo?.type === 'MultiPolygon' ? geo.coordinates : []).filter(p => p[0]?.length > 3).map(p => {
    const rings = p.map(r => r.map(q => [lonToX(q[0]), 1 - latToY(q[1])])), box = boxOf(rings[0]); return { rings, box, area: Math.abs(ringArea(rings[0])) * metresPerWorld(yToLat(1 - (box[1] + box[3]) / 2)) ** 2 };
  }).sort((a, b) => b.area - a.area); if (!all.length || !(all[0].area > 0)) return null;
  const main = all[0], own = []; let box = main.box;
  for (const q of all) {
    const turn = Math.round((q.box[0] + q.box[2] - main.box[0] - main.box[2]) / 2), b = [q.box[0] - turn, q.box[1], q.box[2] - turn, q.box[3]], both = around(box, b), more = room(both) / room(box) - 1, part = q.area / main.area; if (more > part * 8 || more > 0.6 && part < 0.4) continue;      // beyond 180 degrees a country goes on
    box = both; for (const [i, r] of q.rings.entries()) { const l = turn ? r.map(p => [p[0] - turn, p[1]]) : r.slice(); if (ringArea(l) > 0 === i > 0) l.reverse(); own.push(l); }
  }
  // as exact as the largest print can show it, and coarser when that takes too many points; what is smaller than a millimetre is a crumb
  const across = Math.max(box[2] - box[0], box[3] - box[1]), least = (across / 150) ** 2, big = own.filter((r, i) => !i || Math.abs(ringArea(r)) > least); let out; for (let step = across / 1700; ; step *= 1.25) { out = big.map(r => simplify(r, step)).filter(r => r.length > 3); if (out.reduce((n, r) => n + r.length, 0) <= MOST) break; }
  const per = Math.min(1e5, Math.ceil(24 / across)); return { lines: written(out, per), per, as: 'line' };      // a step is about a fiftieth of a millimetre
}
/** Rings of world coordinates, y up, as the lines of a design. */
const written = (rings, per) => rings.map(r => encodeLine(r.map(([x, y]) => [(x * 360 - 180) * per / 1e5, yToLat(1 - y) * per / 1e5])));

/** The rings of a design's border as [lon, lat], each of them in one piece also across 180 degrees. */
export const ringsOf = border => (border?.lines || []).map(s => { let was = null; return decodeLine(s, border.per).map(p => { const lon = was === null ? p[0] : p[0] - 360 * Math.round((p[0] - was) / 360); was = lon; return [lon, p[1]]; }); }).filter(r => r.length > 3);
/** Whether a piece of land, {center, width in metres}, shows anything of an outline. */
export function touches(border, { center: [lon, lat], width }) {
  const y = width / 111320 / 2, x = y / Math.cos(lat * Math.PI / 180), R = ringsOf(border).map(r => r.map(p => [lonIn(p[0] - lon), p[1] - lat])), l = R.flat(); if (!l.length || ![0, 1].every(i => l.some(p => p[i] > -[x, y][i]) && l.some(p => p[i] < [x, y][i]))) return false;
  if (l.some(p => Math.abs(p[0]) < x && Math.abs(p[1]) < y)) return true; const on = (u, v) => R.reduce((s, r) => { let c = false; for (let k = 0, m = r.length - 1; k < r.length; m = k++) { const [a, b] = r[k], [e, f] = r[m]; if (b > v !== f > v && u < (e - a) * (v - b) / (f - b) + a) c = !c; } return s !== c; }, false);
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (on(x * i / 3.5, y * j / 3.5)) return true; return false;      // the sea beside an island lies in its box too
}
/** The same on the map, in mm. */
export function ringsOn(border, placement) {
  return ringsOf(border).map(r => { const X = r.map(p => lonToX(p[0])), turn = Math.round((Math.min(...X) + Math.max(...X)) / 2 - placement.wx); const l = r.map((p, i) => placement.worldToMm(X[i] - turn, latToY(p[1]))); l.pop(); return l; });
}

/** Whether a point lies in an area. */
export const inRings = (rings, x, y) => { let on = false; for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) on = !on; return on; };

/**
 * Where such an area lies on dry land: {points: [[x, y]] to fit into a frame, in world units with y up, alone: whether there is only sea around it}. The borders of a state run far out in the sea, and there is nothing to see there.
 * tiles: small map tiles around it, see loadMap() in data.js. Without them it is the outline itself.
 */
export function shoreOf(border, tiles) {
  const rings = ringsOf(border).map(r => r.map(p => [lonToX(p[0]), latToY(p[1])])), line = { points: rings.flat().map(([x, y]) => [x, -y]), alone: false }; if (!tiles?.length) return line;
  const b = rings.map(boxOf).reduce(around), N = 220, k = N / Math.max(b[2] - b[0], b[3] - b[1]), W = Math.ceil((b[2] - b[0]) * k) + 1, H = Math.ceil((b[3] - b[1]) * k) + 1, own = new Uint8Array(W * H), dry = new Uint8Array(W * H).fill(1), to = r => r.map(([x, y]) => [(x - b[0]) * k, (y - b[1]) * k]); fill(own, W, H, rings.map(to));
  for (const t of tiles) { const L = t.layers.water, s = 2 ** -t.z; for (const f of L?.features || []) if (f.type === 3 && f.props.class === 'ocean') fill(dry, W, H, f.parts.map(r => to(r.map(([u, v]) => [(t.x + u / L.extent) * s, (t.y + v / L.extent) * s]))), 0); }
  const on = i => own[i] && dry[i], points = []; let all = 0, n = 0, other = 0;
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) { all += own[i]; if (dry[i] && !own[i]) other++; if (!on(i)) continue; n++; if (!x || !y || x === W - 1 || y === H - 1 || !on(i - 1) || !on(i + 1) || !on(i - W) || !on(i + W)) points.push([b[0] + (x + 0.5) / k, -(b[1] + (y + 0.5) / k)]); }
  return n === all || n < all * 0.004 ? line : { points, alone: other < n * 0.01 };
}

/**
 * The same outline without the sea far from its land, points: from shoreOf(). The borders of a state run 22 km out in the sea, but how it fits into a frame and lies best on several tiles is worked out from its outline.
 */
export function ashore(border, points) {
  const H = hull(points.map(([x, y]) => [x, y + 1])), [x0, y0, x1, y1] = boxOf(H), air = Math.max(x1 - x0, y1 - y0) * 0.015; let cut = false; if (H.length < 3) return border;      // the points stand on a grid of about a third of this
  const rings = ringsOf(border).map(r => {
    let l = r.slice(1).map(p => [lonToX(p[0]), 1 - latToY(p[1])]); for (const [i, [bx, by]] of H.entries()) {
      const [ax, ay] = H.at(i - 1), far = Math.hypot(bx - ax, by - ay) * air, side = p => (bx - ax) * (p[1] - ay) - (by - ay) * (p[0] - ax) + far, was = l; if (was.every(p => side(p) >= 0)) continue; cut = true;
      l = was.flatMap((p, k) => { const o = was.at(k - 1), a = side(o), b = side(p), t = a / (a - b), at = [o[0] + (p[0] - o[0]) * t, o[1] + (p[1] - o[1]) * t]; return a < 0 ? b < 0 ? [] : [at, p] : b < 0 ? [at] : [p]; });
    }
    return [...l, l[0]];
  }).filter(l => l.length > 3); return cut && rings.length ? { ...border, lines: written(rings, border.per) } : border;
}

/** Whether the map of a design has a border to show. A town is made of houses, there it would only be in the way. */
export const hasBorder = d => !!d.border && d.border.as !== 'none' && d.style !== 'city';
/** Whether only the land itself rises, out of a flat plate. A drawing of lines has no heights. */
export const isLoose = d => hasBorder(d) && d.border.as === 'land' && d.style !== 'line';
/** Whether there is land with other countries around it, whose borders can be shown. Around a land that stands alone there is only the plate. */
export const hasAround = d => typeof d.border?.near === 'boolean' && d.style !== 'city' && !isLoose(d);
/** Whether they are shown. */
export const hasOthers = d => hasAround(d) && d.border.near;
/** Whether the land also gets a line along its edge, because it has nearly the colour of the plate and could not be told from it. In a piece of one colour, and in resin, the light shows it. */
export const isEdged = d => { if (!isLoose(d) || d.detail === 'resin') return false; const c = colorsOf(d); return !oneColour(c) && looks(c.low, c.frame) < 0.13 && looks(c.route, c.frame) > 0.2; };
/** What a part of this map is called. Without a run the raised line is the border, and around a land that stands alone the frame goes on as its base. */
export const partOf = (d, role) => role === 'route' && !d.route && d.border ? 'Border' : role === 'frame' && isLoose(d) ? d.frame.style === 'none' ? 'Base' : 'Frame and base' : ROLES[role];
/** How wide the slope is between the plate and the land, in mm. */
export const bankOf = lay => Math.max(0.7, lay.D.grid * 2);

/** What the border of a design encloses on its map, in mm: {own: all of it, land: without the open sea, abroad: the land beside it}, as rings without the necks that no nozzle can print, or null. sea: outlines of the open sea. */
export function enclosed(K, design, lay, sea) {
  if (!hasBorder(design)) return null; const all = ringsOn(design.border, lay.placement); if (!all.length) return null; const { rough = 0 } = lay.D, r = isLoose(design) ? 0.5 : widthOf(design, lay) * 0.45;
  return K.sync(() => {
    const soft = c => rough ? c.simplify(rough) : c.offset(r, 'Round', 2, 12).offset(-2 * r, 'Round', 2, 12).offset(r, 'Round', 2, 12).simplify(0.012), own = K.section(all), a = soft(own).toPolygons(); if (!sea.length) return { own: a, land: a };
    const wet = K.section(sea), dry = own.subtract(wet), [x0, y0, x1, y1] = lay.box, abroad = isLoose(design) ? null : K.section([[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]]).subtract(own).subtract(wet).offset(-0.25, 'Miter', 2);
    return { own: a, land: dry.isEmpty() ? [] : sieve(K, soft(dry), 2.5).toPolygons(), ...(abroad ? { abroad: abroad.isEmpty() ? [] : abroad.offset(0.25, 'Miter', 2).toPolygons() } : {}) };
  });
}
/** How wide the raised line of the border is. Next to a run it is thinner, so nobody takes one for the other. */
export const widthOf = (design, lay) => lay.D.line * design.routeWidth * (design.route ? 0.55 : 0.8);
/**
 * The raised line around the land, in mm: {rings, width}, or null. land: from enclosed(). Where the sea begins the colours show it already, so there it has no line, unless there is no water on the map: it runs where land
 * meets land. The border of a state lies 22 km out in the sea, which is next to its coast on the map of a large country. Call it inside K.sync.
 */
export function edgeOf(K, design, lay, land) {
  if (!land || !hasBorder(design) || isLoose(design) && !isEdged(design)) return null; const width = widthOf(design, lay), inner = K.section([lay.inner]).offset(-0.02, 'Miter', 2);
  if (isLoose(design)) { const a = K.section(land.land), from = bankOf(lay) / 2 + 0.1, line = a.offset(-from, 'Round', 2, 16).subtract(a.offset(-from - width, 'Round', 2, 16)).intersect(inner); return { rings: line.isEmpty() ? [] : sieve(K, line, width * width * 4, width * width).toPolygons(), width }; }
  const whole = design.style === 'line' || !design.show.water, a = K.section(whole ? land.land : land.own); if (a.isEmpty()) return null; let line = a.offset(width / 2, 'Round', 2, 16).subtract(a.offset(-width / 2, 'Round', 2, 16));
  if (!whole && land.land !== land.own) { if (!land.abroad.length) return { rings: [], width }; for (const side of [land.land, land.abroad]) line = line.intersect(K.section(side).offset(width / 2, 'Round', 2, 16)); } line = sieve(K, line.intersect(inner), width * width * 4, width * width);
  return { rings: line.isEmpty() ? [] : line.toPolygons(), width };
}
/** How much every point of a grid belongs to the land: 1 on it, 0 beside it, and in between on a slope of `wide` mm along its outline. */
export function landOn(G, land, wide) {
  const { x0, y0, nx, ny, g } = G, R = wide / 2, far = new Float32Array(nx * ny).fill(R * R), on = new Uint8Array(nx * ny); fill(on, nx, ny, land.map(r => r.map(p => [(p[0] - x0) / g + 0.5, (p[1] - y0) / g + 0.5])));
  for (const r of land) for (let k = 0, m = r.length - 1; k < r.length; m = k++) {
    const [ax, ay] = r[m], dx = r[k][0] - ax, dy = r[k][1] - ay, l = dx * dx + dy * dy || 1e-9, i0 = Math.max(0, Math.ceil((Math.min(ax, ax + dx) - R - x0) / g)), i1 = Math.min(nx - 1, Math.floor((Math.max(ax, ax + dx) + R - x0) / g)), j0 = Math.max(0, Math.ceil((Math.min(ay, ay + dy) - R - y0) / g)), j1 = Math.min(ny - 1, Math.floor((Math.max(ay, ay + dy) + R - y0) / g));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = x0 + i * g - ax, y = y0 + j * g - ay, t = Math.max(0, Math.min(1, (x * dx + y * dy) / l)), d = (x - dx * t) ** 2 + (y - dy * t) ** 2, o = j * nx + i; if (d < far[o]) far[o] = d; }
  }
  return Float32Array.from(far, (d, i) => 0.5 + (on[i] ? 0.5 : -0.5) * Math.sqrt(d) / R);
}
/** The open sea among the areas that collect() found. */
export const seaIn = F => F.areas.filter(f => f.layer === 'water' && f.p.class === 'ocean').flatMap(f => f.rings);
