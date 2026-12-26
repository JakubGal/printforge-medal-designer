// Several tiles side by side as one large picture. The design only keeps the steps from the first tile to the others; every tile is a print of its own.
// Hexagons share sides: a step [1, 0] goes up to the right, [0, 1] straight up. Squares and posters lie in rows and columns.
import { SHAPES, SMALLEST, LARGEST, LEAST_WIDTH, MOST_WIDTH, MOST_TILES, REACH, DETAIL } from './design.js';
import { hexagon, disc, rect, inset, bounds, outline, layout, isBlock, TRAY } from './layout.js';
import { Placement, encodeLine, lonIn, metresPerWorld } from './geo.js';
import { ringsOf, ringsOn } from './border.js';
import { fill, distance2 } from './raster.js';
import { within } from './terrain.js';
import { factText } from './route.js';

export const mostTiles = shape => MOST_TILES[shape] || 1;

/** The step to the neighbour at every side, in the order of the sides of the outline. */
const HEX = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]], GRID = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const isHex = shape => shape === 'hexagon' || shape === 'circle', key = s => s[0] + ',' + s[1];
export const sidesOf = shape => isHex(shape) ? HEX : GRID;
/** The middle of a tile in mm, seen from the middle of the first one. */
const spot = (shape, w, [a, b]) => isHex(shape) ? [w * 0.75 * a, w * Math.sqrt(3) / 2 * (b + a / 2)] : [w * a, w * SHAPES[shape].ratio * b];
/** The corners of a tile around its middle. */
const corners = (shape, w) => { const h = w * SHAPES[shape].ratio; return shape === 'hexagon' ? hexagon(w / 2) : shape === 'circle' ? disc(w / 2) : rect(-w / 2, -h / 2, w / 2, h / 2); };
const moved = (poly, [x, y]) => poly.map(p => [p[0] + x, p[1] + y]);
/** The steps that count: circles do not touch along a side, so there is only one. */
export const stepsOf = d => d.shape === 'circle' || !d.tiles?.length ? [[0, 0]] : d.tiles;

/**
 * The tiles of a design in the order in which they are built: [{id, step, name, at, outline, first, near}]. at: its middle and outline: its corners, both in mm in the
 * common picture; name: the letter is the column from the left, the number counts from the top; near: the ids of its neighbours.
 */
export function tilesOf(d) {
  const list = stepsOf(d), base = corners(d.shape, d.size), on = new Set(list.map(key)), at = list.map(s => spot(d.shape, d.size, s)), left = Math.min(...list.map(s => s[0])), top = Math.max(...at.map(p => p[1])), high = d.size * SHAPES[d.shape].ratio;
  return list.map((step, i) => ({ id: key(step), step, name: String.fromCharCode(65 + step[0] - left) + (Math.floor((top - at[i][1]) / high + 0.01) + 1), at: at[i], outline: moved(base, at[i]), first: !i, near: around(d.shape, step).map(key).filter(k => on.has(k)) }));
}
const around = (shape, s) => sidesOf(shape).map(q => [s[0] + q[0], s[1] + q[1]]);

/** The places where one more tile could go: [{id, step, at, outline, plus}]. plus: a good spot for a + sign beside the picture. */
export function freeSides(d) {
  const list = stepsOf(d), out = new Map(); if (list.length >= mostTiles(d.shape)) return []; const on = new Set(list.map(key)), base = corners(d.shape, d.size);
  for (const s of list) for (const step of around(d.shape, s)) { const id = key(step); if (on.has(id) || step.some(v => Math.abs(v) > REACH)) continue; if (!out.has(id)) out.set(id, { id, step, at: spot(d.shape, d.size, step), by: [] }); out.get(id).by.push(spot(d.shape, d.size, s)); }
  // beyond the middle of the sides that touch the picture, not in the middle of the free place: that would be far away
  return [...out.values()].map(({ by, ...t }) => { const m = [0, 1].map(k => by.reduce((n, p) => n + p[k], 0) / by.length); return { ...t, outline: moved(base, t.at), plus: [0, 1].map(k => t.at[k] + (m[k] - t.at[k]) * 0.3) }; });
}
/** Why there is no room for one more, or ''. */
export const whyNoMore = d => d.shape === 'circle' ? 'Circles do not touch along a side, so a circle stays on its own.' : stepsOf(d).length < mostTiles(d.shape) ? '' : isHex(d.shape) ? '19 tiles are the most. Each one is a print of its own, and your browser builds them all.' : '25 tiles are the most. Each one is a print of its own, and your browser builds them all.';

/** The whole picture: {w, h, box, n} in mm. */
export function wholeOf(d) { const l = tilesOf(d), box = bounds(l.flatMap(t => t.outline)); return { w: box[2] - box[0], h: box[3] - box[1], box, n: l.length }; }
/** How many times more land the whole picture shows from its left to its right edge than one tile: `area.width` and the width of a layout belong to one tile. */
export function timesWider(d) { if (stepsOf(d).length < 2) return 1; const { innerW } = outline(d); return (wholeOf(d).w - d.size + innerW) / innerW; }
/** Whether a point in mm lies on the map of any tile, at least `gap` from its edge. L: what the engine tells about the layout. */
export const inPicture = (L, x, y, gap = 0) => (L.tiles || [L]).some(t => within(t.inner, x, y, gap));

/** The smallest tile with room for printed bow ties, which hold the tiles together in pockets in the back. */
export const keysFrom = d => d.join === 'each' && d.frame.style !== 'none' ? 150 : 100;
export const keysFit = d => stepsOf(d).length > 1 && !DETAIL[d.detail].resin && d.size >= keysFrom(d);

// ------------------------------------------------------------------ the shape of every tile
/** Every tile ends so many mm before the line that it shares with a neighbour: a print is never quite straight, and two of them have to come close. */
export const SEAM = 0.15;
/** Which sides of a tile touch no other one. */
const freeOf = (d, step, on) => around(d.shape, step).map(s => !on.has(key(s)));
/** The row of tiles at the bottom of squares and posters: only they have the caption with the text. */
const lowest = list => Math.min(...list.map(t => t.step[1]));

/** A tile of a picture around its own middle: {outer, inner}. o: the outline of a single one, free: its sides without a neighbour, foot: how deep the frame is at the bottom; corner(i): whether there is a tile beyond the corner after side i. */
function cutOut(o, free, one, foot, corner) {
  const frame = i => free[i] || !one, gap = free.map(f => f ? 0 : SEAM);
  if (o.shape === 'hexagon') { const P = hexagon(o.size / 2); return { outer: inset(P, gap), inner: inset(P, gap.map((g, i) => frame(i) ? Math.max(g, o.border) : g)) }; }
  const w = o.size / 2, h = w * SHAPES[o.shape].ratio, m = o.margin, deep = gap.map((g, i) => frame(i) ? Math.max(g, i ? m : foot) : g), r = o.style === 'none' ? o.size * 0.02 : o.size * 0.035, box = b => [-w + b[3], -h + b[0], w - b[1], h - b[2]];
  // Where two neighbours leave a gap between them, the frame goes across the corner: so its line runs on from one of them to the other.
  const cut = i => one && !free[i] && !free[(i + 1) % 4] && !corner(i) && m > 2 * SEAM ? m - 2 * SEAM : 0;
  return { outer: panel(box(gap), i => free[i] && free[(i + 1) % 4] ? r : 0), inner: panel(box(deep), i => frame(i) && frame((i + 1) % 4) ? Math.max(0, r - m * 0.6) : 0, cut) };
}
/** A rectangle whose corners are round, cut off or neither, each for itself: bottom right, top right, top left, bottom left. */
function panel([x0, y0, x1, y1], round, cut = () => 0) {
  return [[x1, y0, -1, 1], [x1, y1, -1, -1], [x0, y1, 1, -1], [x0, y0, 1, 1]].flatMap(([x, y, a, b], i) => {
    const r = round(i), c = cut(i), odd = i % 2; if (c) return odd ? [[x, y + b * c], [x + a * c, y]] : [[x + a * c, y], [x, y + b * c]]; if (!r) return [[x, y]];
    return Array.from({ length: 11 }, (_, k) => { const t = (i * 90 - 90 + k * 9) * Math.PI / 180; return [x + a * r + r * Math.cos(t), y + b * r + r * Math.sin(t)]; });
  });
}

/** The place for a run in the whole picture: as large as it fits, away from the frame. points: metres, y up. Returns {scale: mm per metre, center: the land in the middle of the picture, mid: that middle in mm}. */
export function fitAll(points, d, o, margin) {
  const key1 = JSON.stringify([points.length, points[0], points[points.length >> 1], points.at(-1), d.shape, d.size, o.border, o.caption, d.tiles, d.frame.style]); if (fits.has(key1)) return fits.get(key1);
  const list = tilesOf(d), on = new Set(list.map(t => t.id)), low = lowest(list), planes = list.map(t => {
    const free = freeOf(d, t.step, on), P = isHex(d.shape) ? hexagon(d.size / 2) : rect(-d.size / 2, -d.size / 2 * SHAPES[d.shape].ratio, d.size / 2, d.size / 2 * SHAPES[d.shape].ratio);
    return inset(moved(P, t.at), free.map((f, i) => f ? margin + (o.shape === 'hexagon' ? o.border : !i && t.step[1] === low ? o.caption : o.margin) : -0.1)).map((p, i, Q) => { const q = Q[(i + 1) % Q.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, a = (q[1] - p[1]) / l, b = -(q[0] - p[0]) / l; return [a, b, a * p[0] + b * p[1]]; });
  });
  const [x0, y0, x1, y1] = bounds(points), qx = (x0 + x1) / 2, qy = (y0 + y1) / 2, step = Math.max(x1 - x0, y1 - y0, 1) / 150, P = [];
  for (let i = 0; i < points.length; i++) { const p = points[i], q = points[Math.min(points.length - 1, i + 1)], n = Math.min(200, Math.floor(Math.hypot(q[0] - p[0], q[1] - p[1]) / step)); if (!P.length || i === points.length - 1 || Math.hypot(p[0] - qx - P.at(-1)[0], p[1] - qy - P.at(-1)[1]) > step * 0.6) P.push([p[0] - qx, p[1] - qy]); for (let k = 1; k < n; k++) P.push([p[0] + (q[0] - p[0]) * k / n - qx, p[1] + (q[1] - p[1]) * k / n - qy]); }
  P.sort((a, b) => Math.hypot(...b) - Math.hypot(...a));      // what is far out fails first
  const ok = (cx, cy, s) => P.every(p => { const x = cx + p[0] * s, y = cy + p[1] * s; return planes.some(E => E.every(e => e[0] * x + e[1] * y <= e[2])); });
  const B = wholeOf(d).box, mid = [(B[0] + B[2]) / 2, (B[1] + B[3]) / 2], start = Math.min(B[2] - B[0], B[3] - B[1]) / Math.max(x1 - x0, y1 - y0, 1) / 40; let best = [mid[0], mid[1], start / 4];
  const at = (x, y) => { let a = best[2] * 1.004; if (!ok(x, y, a)) return; let b = a * 2; while (ok(x, y, b) && b < start * 400) { a = b; b *= 2; } for (let k = 0; k < 9; k++) { const m = (a + b) / 2; if (ok(x, y, m)) a = m; else b = m; } best = [x, y, a]; };
  let u = Math.max(B[2] - B[0], B[3] - B[1]) / 14; const near = []; for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) near.push([mid[0] + i * u, mid[1] + j * u, Math.hypot(i, j)]); near.sort((a, b) => a[2] - b[2]); for (const [x, y] of near) at(x, y);      // from the middle outwards: of several good places the one in the middle wins
  for (let k = 0; k < 4; k++) { u /= 2; const [x, y] = best; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) at(x + i * u, y + j * u); }
  const f = { scale: best[2], center: [qx + (mid[0] - best[0]) / best[2], qy + (mid[1] - best[1]) / best[2]], mid }; fits.set(key1, f); if (fits.size > 8) fits.delete(fits.keys().next().value); return f;
}
const fits = new Map();

/**
 * Where a country lies best on the tiles of a design, as a Placement. On one piece and on squares it fits into the frame. Several hexagons leave gaps at their corners, and a country that kept out of all of them would be small.
 * So there it is tried in many sizes and places: it stays whole, even when it gets a little smaller by that, keeps some air to the edges, and rather lies in the middle of the picture.
 */
function landIn(d) {
  const all = outlined(d), P = layout(all).placement; if (stepsOf(d).length < 2 || !isHex(d.shape)) return P; const maps = layoutsOf(all).map(t => moved(t.lay.inner, t.at)), id = JSON.stringify([d.border, d.turn, maps.flat(2).map(v => Math.round(v * 10))]); let best = places.get(id);
  if (!best) {
    const rings = ringsOn(d.border, P), B = bounds(maps.flat()), R = bounds(rings.flat()), G = Math.max(B[2] - B[0], B[3] - B[1]) / 150, W = Math.ceil((B[2] - B[0]) / G) + 2, H = Math.ceil((B[3] - B[1]) / G) + 2, on = new Uint8Array(W * H);
    fill(on, W, H, maps.map(r => r.map(p => [(p[0] - B[0]) / G + 1, (p[1] - B[1]) / G + 1]))); const far = distance2(W, H, i => !on[i]), air = d.size * 0.05 / G, bad = Float32Array.from(far, (v, i) => on[i] ? 0.2 * Math.max(0, 1 - Math.sqrt(v) / air) : 2);
    const n = 55, g = Math.max(R[2] - R[0], R[3] - R[1]) / n, own = new Uint8Array(n * n), land = []; fill(own, n, n, rings.map(r => r.map(p => [(p[0] - R[0]) / g, (p[1] - R[1]) / g]))); for (let i = 0; i < own.length; i++) if (own[i]) land.push([(i % n + 0.5) * g + R[0], (Math.floor(i / n) + 0.5) * g + R[1]]);
    for (let k = Math.sqrt(on.reduce((s, v) => s + v, 0) * G * G / (land.length * g * g)); k > 0.98; k *= 0.97) {
      const p = land.map(q => [Math.floor((q[0] * k - B[0]) / G + 1), Math.floor((q[1] * k - B[1]) / G + 1)]), mid = [0, 1].map(i => Math.round((B[i] + B[i + 2] - (R[i] + R[i + 2]) * k) / 2 / G)); let here = null;
      const look = (x, y) => { let s = Math.hypot(x - mid[0], y - mid[1]) * G / d.size * 0.025 * p.length; for (const [a, b] of p) { if (here && s >= here[0]) return; const u = a + x, v = b + y; s += u < 0 || v < 0 || u >= W || v >= H ? 2 : bad[v * W + u]; } if (!here || s < here[0]) here = [s, x, y]; };
      for (let y = -H >> 1; y <= H / 2; y += 4) for (let x = -W >> 1; x <= W / 2; x += 4) look(mid[0] + x, mid[1] + y); for (const u of [2, 1]) { const [, a, b] = here; for (let y = -u; y <= u; y += u) for (let x = -u; x <= u; x += u) look(a + x, b + y); }
      const v = here[0] / p.length * 16 - Math.log(k); if (!best || v < best.v) best = { v, k, at: [here[1] * G, here[2] * G] }; else if (-Math.log(k) > best.v) break;
    }
    places.set(id, best ||= { k: 1, at: [0, 0] }); if (places.size > 12) places.delete(places.keys().next().value);
  }
  return new Placement(P.center, P.mmPerM * best.k, P.turn, [P.ox * best.k + best.at[0], P.oy * best.k + best.at[1]]);
}
const places = new Map(), outlined = d => ({ ...d, route: { lines: ringsOf(d.border).map(encodeLine) }, area: null, zoom: 1 });

/** Which texts a tile of the picture carries: {title, top, left, right, upperLeft, upperRight, profile, message} -> the id of a tile. */
function textsOf(d, list, on) {
  const free = Object.fromEntries(list.map(t => [t.id, freeOf(d, t.step, on)])), all = d.join === 'each', least = (l, f) => l.reduce((a, b) => f(b) < f(a) - 1e-6 ? b : a), B = bounds(list.flatMap(t => t.outline)), mx = (B[0] + B[2]) / 2, w = d.size * 0.75, h = d.size * SHAPES[d.shape].ratio;
  if (isHex(d.shape)) {
    const side = (k, f) => least(list.filter(t => all || free[t.id][k]), f), title = side(4, t => (t.at[1] - B[1]) / h + Math.abs(t.at[0] - mx) / w), by = k => side(k, t => t === title ? -1 : Math.hypot(t.at[0] - title.at[0], t.at[1] - title.at[1])), top = all ? title : side(1, t => (B[3] - t.at[1]) / h + Math.abs(t.at[0] - mx) / w);
    const f = d.frame, facts = factText(d), busy = (keys, own, runs) => own !== undefined ? !!own : runs || [...keys, 'coords'].some(k => f.facts.includes(k) && facts[k]);      // the scale bar takes a side near the reader that has no text
    const near = k => side(k, t => t === top ? -1 : Math.hypot(t.at[0] - top.at[0], t.at[1] - top.at[1])); return { title: title.id, top: top.id, left: by(3).id, right: by(5).id, upperLeft: near(2).id, upperRight: near(0).id, scale: busy(['time', 'date'], f.text.right, f.runs.length) ? busy(['km', 'climb', 'pace'], f.text.left) ? top.id : by(3).id : by(5).id, profile: title.id, message: title.id, free };
  }
  const low = lowest(list), row = list.filter(t => t.step[1] === low).sort((a, b) => a.step[0] - b.step[0]), n = row.length, poster = d.shape === 'poster', a = row[poster ? 0 : (n - 1) >> 1], b = row[poster ? n - 1 : n >> 1];
  return { title: a.id, top: a.id, left: b.id, right: b.id, upperLeft: a.id, upperRight: b.id, profile: (poster ? n > 2 ? row[n >> 1] : b : a).id, message: a.id, free };
}
const SLOTS = ['upperRight', 'top', 'upperLeft', 'left', 'title', 'right'];
/** The design of one tile: the same map, but only the texts that stand on it. */
function partOf(d, t, say) {
  const f = d.frame, here = k => say[k] === t.id, text = { ...f.text }, hex = isHex(d.shape);
  if (!here('title')) text.title = ''; if (!here('left')) text.left = ''; if (hex) { if (!here('right')) text.right = ''; for (const k of ['upperLeft', 'upperRight']) if (text[k] !== undefined && !here(k)) text[k] = ''; }
  const runs = here(hex ? 'right' : 'left') ? f.runs : [];
  return { ...d, title: here('title') ? d.title : '', subtitle: here('top') ? d.subtitle : '', message: here('message') ? d.message : '', back: d.back === 'stand' ? 'plain' : d.back, frame: { ...f, text, runs, flag: here('top') ? f.flag : '', scale: here(hex ? 'scale' : 'top') ? f.scale : false, profile: f.profile && here('profile') } };
}

/**
 * What is built: [{id, name, at, design, lay}], a layout for every tile around its own middle, and the design with the texts that stand on it. A single tile is built from the design as it is.
 * All tiles have the land, the scale and the measures (innerW, border) of the first one, so whatever crosses a seam goes on as it was.
 */
export function layoutsOf(d) {
  const L = layout(d), list = tilesOf(d); if (list.length < 2) return [{ ...list[0], design: d, lay: L }];
  const on = new Set(list.map(t => t.id)), say = textsOf(d, list, on), one = d.join !== 'each', low = lowest(list), parts = list.map(t => partOf(d, t, say)), foot = isBlock(d) && !isHex(d.shape) ? Math.max(...parts.map((p, i) => list[i].step[1] === low ? outline(p).caption : 0)) : L.caption ?? L.border;
  return list.map((t, i) => {
    const free = say.free[t.id], { outer, inner } = cutOut(L, free, one, t.step[1] === low ? foot : L.margin, k => on.has(key(DIAGONAL[k].map((v, q) => v + t.step[q])))), lay = { ...L, outer, inner, back: parts[i].back };
    if (L.hole) { lay.hole = inner; lay.inner = inset(inner, TRAY); }      // the resin map of every tile lies in a tray of its own
    lay.box = bounds(lay.inner); lay.full = bounds(outer); lay.mid = [(lay.box[0] + lay.box[2]) / 2, (lay.box[1] + lay.box[3]) / 2]; lay.placement = new Placement(L.center, L.scale, d.turn, [L.mid[0] - t.at[0], L.mid[1] - t.at[1]]);
    lay.lat = L.center[1]; lay.center = lay.placement.toLonLat(...lay.mid); lay.route = L.lines.map(l => l.map(p => lay.placement.toMm(p[0], p[1])));
    lay.tile = { id: t.id, name: t.name, at: t.at, free, one, slots: SLOTS.filter((s, k) => !one || free[k]), like: L.box, form: L.inner, cell: corners(d.shape, d.size), keys: d.keys && keysFit(d), after: [] }; return { ...t, design: parts[i], lay };
  }).map((t, i, all) => { const near = all.filter(o => o !== t && apartBy(t, o) < 2 * PAD); t.lay.tile.beside = near.map(o => o.id); t.lay.tile.round = near.map(o => moved(o.lay.inner, [o.at[0] - t.at[0], o.at[1] - t.at[1]])); return t; });
}
/** How far the boxes of two tiles are from each other. */
const apartBy = (a, b) => { const p = a.lay.full, q = b.lay.full, x = b.at[0] - a.at[0], y = b.at[1] - a.at[1]; return Math.max(p[0] - q[2] - x, q[0] + x - p[2], p[1] - q[3] - y, q[1] + y - p[3]); };
/** Which edges of the map of a tile lie at a seam. */
export const seamsOf = (lay, a = lay.inner) => a.map((p, i) => { const q = a[(i + 1) % a.length], S = lay.outer; return S.some((u, k) => { const v = S[(k + 1) % S.length], l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1; return [p, q].every(r => Math.abs((v[0] - u[0]) * (r[1] - u[1]) - (v[1] - u[1]) * (r[0] - u[0])) / l < SEAM + TRAY); }); });
/** How far a point of a tile is from the nearest seam: (x, y) => mm, 0 beyond it. */
export function toSeam(lay) { const P = lay.inner, L = seamsOf(lay).flatMap((on, i) => { if (!on) return []; const a = P[i], b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = -(b[1] - a[1]) / l, y = (b[0] - a[0]) / l; return [[x, y, x * a[0] + y * a[1]]]; }); return (x, y) => L.reduce((m, e) => Math.min(m, Math.max(0, e[0] * x + e[1] * y - e[2])), Infinity); }
/** The same tile with a map that goes on for `far` mm beyond every seam. What crosses a seam is worked out there as well, on both sides in the same way, and only then cut where each tile ends. */
export function wider(lay, far = PAD) { const open = lay.tile.open ||= seamsOf(lay); if (!open.includes(true)) return lay; const kept = lay.tile.wide ||= new Map(); if (!kept.has(far)) { const inner = inset(lay.inner, open.map(s => s ? -far : 0)); kept.set(far, { ...lay, inner, box: bounds(inner) }); } return kept.get(far); }
const PAD = 8;
/** Whether a shape lies on this tile and on one of its neighbours. */
export const crosses = (lay, rings) => rings.some(r => r.some(p => within(lay.inner, p[0], p[1]))) && lay.tile.round.some(w => rings.some(r => r.some(p => within(w, p[0], p[1]))));
/** The place beyond the corner after a side of a square: bottom right, top right, top left, bottom left. */
const DIAGONAL = [[1, -1], [1, 1], [-1, 1], [-1, -1]];
/** The thin line of the frame, w wide and `from` mm away from the map, along the sides that have a frame: rings to be filled. a: the edge of the map. It ends at the seams and goes on at the neighbour. */
export function lineAlong(lay, edge, w, from = 0) {
  const n = edge.length, seam = seamsOf(lay, edge), out = [], [a, b] = [from, from + w].map(v => v ? inset(edge, seam.map(s => s ? 0 : -v)) : edge);
  if (!seam.includes(true)) return [b, a.slice().reverse()];
  for (let i = 0; i < n; i++) if (!seam[i] && seam[(i + n - 1) % n]) { const run = [i]; while (!seam[(run.at(-1) + 1) % n]) run.push((run.at(-1) + 1) % n); const k = [...run, (run.at(-1) + 1) % n]; out.push([...k.map(j => b[j]), ...k.reverse().map(j => a[j])]); } return out;
}

/** The outline around the whole picture. Where tiles stand apart, it goes around all of them like a rubber band. */
function rim(list) {
  const id = p => p.map(v => Math.round(v * 20 + 0.137)).join(), sides = new Map(), from = new Map(), size = r => Math.abs(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)), all = list.flatMap(t => t.outline); let best = [], most = 0;
  for (const { outline: o } of list) o.forEach((a, i) => { const b = o[(i + 1) % o.length]; if (!sides.delete(id(b) + ' ' + id(a))) sides.set(id(a) + ' ' + id(b), [a, b]); });
  for (const e of sides.values()) { const k = id(e[0]); (from.get(k) || from.set(k, []).get(k)).push(e); }
  for (const l of from.values()) while (l.length) { const r = []; for (let e = l.pop(); e; e = from.get(id(e[1]))?.pop()) r.push(e[0]); if (size(r) > most) { most = size(r); best = r; } }
  const holds = ([x, y]) => best.reduce((on, p, i) => { const q = best[(i + 1) % best.length]; return p[1] > y !== q[1] > y && x < p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]) ? !on : on; }, false); if (list.every(t => holds(t.at))) return best;
  const p = all.slice().sort((u, v) => u[0] - v[0] || u[1] - v[1]), half = l => { const h = []; for (const q of l) { while (h.length > 1 && (h.at(-1)[0] - h.at(-2)[0]) * (q[1] - h.at(-2)[1]) <= (h.at(-1)[1] - h.at(-2)[1]) * (q[0] - h.at(-2)[0])) h.pop(); h.push(q); } return h.slice(0, -1); }; return [...half(p), ...half(p.reverse())];
}
/**
 * What the page has to know about where things are. Of a single piece as always; of several tiles box and inner are those of the first one, outer and full of the whole picture, and there is
 * tiles: [{id, name, at, step, outer, inner, box, full}], all in mm of the picture. list: from layoutsOf().
 */
export function together(list) {
  const { lay: L, design: d } = list[0], base = { center: L.placement.center, scale: L.scale, turn: d.turn, width: L.width, layer: L.F.layer, shape: L.shape }; if (list.length < 2) return { outer: L.outer, inner: L.inner, box: L.box, full: L.full, ...base };
  const tiles = list.map(({ id, name, at, step, lay: l }) => { const box = q => [q[0] + at[0], q[1] + at[1], q[2] + at[0], q[3] + at[1]]; return { id, name, at, step, outer: moved(l.outer, at), inner: moved(l.inner, at), box: box(l.box), full: box(l.full) }; });
  return { outer: rim(tilesOf(d)), inner: tiles[0].inner, box: L.tile.like, full: bounds(tiles.flatMap(t => t.outer)), ...base, tiles };
}

/** Outlines or places that differ so little that nobody sees it, in mm. */
export const alike = (p, q) => p.length === q.length && p.every((x, i) => Math.abs(x - q[i]) < 0.6);
/** Where the land lies in what together() says. */
export const lies = L => new Placement(L.center, L.scale, L.turn || 0, [(L.box[0] + L.box[2]) / 2, (L.box[1] + L.box[3]) / 2]);
/** The same land in the same outline. */
export function sameLand(a, b) {
  const maps = L => (L.tiles || [L]).flatMap(t => t.inner).flat(); return a === b || !!a && !!b && a.shape === b.shape && (a.turn || 0) === (b.turn || 0) && Math.abs(a.scale / b.scale - 1) < 0.002 && alike(a.full, b.full) && alike(maps(a), maps(b)) && alike(lies(a).toMm(...a.center), lies(b).toMm(...a.center));
}

// ------------------------------------------------------------------ changing the picture
const digits = (v, n) => Number(v.toPrecision(n));
/** Writes down which land the first tile shows. From then on it stays there when other tiles come or go; without it a run is fitted into the whole picture. */
export function hold(d) { if (d.area) return; const L = layout(d); d.area = { center: L.center.map(v => Math.round(v * 1e7) / 1e7), width: digits(L.width, 7) }; d.zoom = 1; }
/** Moves the area so that it shows the land at another point of the picture, in mm from the middle of the first tile, `k` times as large. All heights, houses and names stay in step because one millimetre of the world map stays one. */
function shift(d, L, [x, y], k = 1) {
  const c = L.placement.toLonLat(x, y), w = L.width / k * metresPerWorld(c[1]) / metresPerWorld(L.center[1]);
  d.area = { center: c.map(v => Math.round(v * 1e7) / 1e7), width: digits(Math.max(LEAST_WIDTH, Math.min(MOST_WIDTH, w)), 7) }; d.zoom = 1;
}

/** Puts one more tile at a step. The first tile keeps its place on the map. */
export function addTile(d, step) {
  const k = key(step); if (stepsOf(d).length >= mostTiles(d.shape) || d.shape === 'circle' || d.tiles.some(s => key(s) === k) || step.some(v => !Number.isInteger(v) || Math.abs(v) > REACH)) return false;
  hold(d); d.tiles = [...d.tiles, [step[0], step[1]]]; return true;
}
/** Takes a tile away; the others keep their places on the map. The last one stays. */
export function dropTile(d, step) {
  const i = d.tiles.findIndex(s => key(s) === key(step)); if (i < 0 || stepsOf(d).length < 2) return false; hold(d);
  if (!i) { const L = layout(d), [a, b] = d.tiles[1], to = spot(d.shape, d.size, [a, b]); shift(d, L, [L.mid[0] + to[0], L.mid[1] + to[1]]); d.tiles = d.tiles.slice(1).map(s => [s[0] - a, s[1] - b]); }
  else d.tiles = d.tiles.filter((_, k) => k !== i); return true;
}

/** Ready arrangements. The first tile is the one that keeps its place when more land comes around it, and it is built first. */
const READY = {
  hexagon: { one: [[0, 0]], row2: [[0, 0], [1, 0]], row3: [[0, 0], [-1, 1], [1, 0]], flower3: [[0, 0], [1, 0], [0, 1]], flower7: [[0, 0], ...HEX] },
  square: { one: [[0, 0]], row2: [[0, 0], [1, 0]], row3: [[0, 0], [-1, 0], [1, 0]], grid2: [[0, 0], [1, 0], [0, 1], [1, 1]], grid3x2: [[0, 0], [-1, 0], [1, 0], [0, 1], [-1, 1], [1, 1]], grid3: [[0, 0], ...GRID, [-1, -1], [1, -1], [1, 1], [-1, 1]] },
};
const LABELS = { one: 'One tile', row2: '2 side by side', row3: '3 in a row', flower3: '3 as a triangle', flower7: '7 as a flower', grid2: '2 × 2', grid3x2: '3 × 2', grid3: '3 × 3' };
/** The names of all ready arrangements, for maps that are described in words. */
export const ARRANGEMENTS = Object.keys(LABELS);
/** What an arrangement becomes when hexagons turn into squares, and back. */
const TWIN = { hexagon: { row2: 'row2', row3: 'row3', grid2: 'flower3', grid3x2: 'flower7', grid3: 'flower7' }, square: { row2: 'row2', row3: 'row3', flower3: 'grid2', flower7: 'grid3x2' } };
const readyFor = shape => READY[isHex(shape) ? 'hexagon' : 'square'], same = steps => { const a = Math.min(...steps.map(s => s[0])), b = Math.min(...steps.map(s => s[1])); return steps.map(s => key([s[0] - a, s[1] - b])).sort().join(' '); };
/** The ready arrangements for the shape: [{id, label, steps, on}], on: the present one. A circle has none. */
export function arrangements(d) { if (d.shape === 'circle') return []; const now = same(stepsOf(d)); return Object.entries(readyFor(d.shape)).map(([id, steps]) => ({ id, label: LABELS[id], steps, on: same(steps) === now })); }

/** Whether the whole run lies on the picture. */
const holdsRun = d => { const l = layoutsOf(d); return l[0].lay.route.length > 0 && l[0].lay.route.flat().every(([x, y]) => l.some(({ lay, at }) => within(lay.inner, x + l[0].at[0] - at[0], y + l[0].at[1] - at[1], -0.5))); };
/** The middle of all windows together, in mm from the middle of the first tile. */
const middle = d => { const [x0, y0, x1, y1] = bounds(layoutsOf(d).flatMap(t => t.lay.tile ? moved(t.lay.inner, t.at) : t.lay.inner)); return [(x0 + x1) / 2, (y0 + y1) / 2]; };
/**
 * Lays the tiles in a ready arrangement, or at the steps that are given. how 'more': the scale stays and more land comes around the first tile; 'finer': the same land on more tiles, so everything on it gets larger.
 */
export function arrange(d, id, how = 'more') {
  const steps = Array.isArray(id) ? id : readyFor(d.shape)[id]; if (!steps || d.shape === 'circle') return false; const next = steps.map(s => s.slice());
  if (how !== 'finer') { hold(d); d.tiles = next; return true; }
  if (!d.area) { d.tiles = next; return true; }      // a run is fitted into the whole picture anyway
  // the land in the middle of the picture stays there, and all tiles together show about as much of it as before
  const L = layout(d), was = middle(d), now = middle({ ...d, tiles: next }), way = d.route || (d.border && { lines: ringsOf(d.border).map(encodeLine) }), run = way && holdsRun({ ...d, route: way }); let k = Math.sqrt(next.length / stepsOf(d).length);
  const show = at => { shift(d, L, at.map((v, i) => v + (L.mid[i] - now[i]) / k), k); d.tiles = next; }; if (!run) { show(was); return true; }
  // a run or a country that was all there stays all there: with as much air around it as before, and as far from the middle as it fits
  const [A, B] = [d.tiles, next].map(tiles => d.route ? layout({ ...d, tiles, area: null, zoom: 1 }).placement : landIn({ ...d, tiles })), a = L.placement.worldToMm(...A.mmToWorld(...was)), b = L.placement.worldToMm(...B.mmToWorld(...now)), off = f => b.map((v, i) => v + (was[i] - a[i]) * f); k = B.k / (d.route ? A.k : Math.max(A.k, L.placement.k));      // the borders in the sea may lie nearer to the frame than what fits
  const all = () => holdsRun({ ...d, route: way }); show(off(1)); if (!all()) { let lo = 0, hi = 1; for (let i = 0; i < 7; i++) { const f = (lo + hi) / 2; show(off(f)); if (all()) lo = f; else hi = f; } show(off(lo)); } return true;
}
/** Another shape for all tiles: they move to the places that fit it, and the size stays within its limit. A piece that hangs alone keeps the length of its longest side. */
export function setShape(d, shape) {
  if (!SHAPES[shape] || d.shape === shape) return false; const lies = d.border && !d.route && d.area && stepsOf(d).length < 2 ? snug(d) : null;
  if (isHex(d.shape) !== isHex(shape) && d.tiles.length > 1) {
    const to = isHex(shape) ? 'hexagon' : 'square', from = isHex(d.shape) ? 'hexagon' : 'square', id = Object.keys(READY[from]).find(q => same(READY[from][q]) === same(d.tiles)), twin = TWIN[to][id];
    d.tiles = twin ? READY[to][twin].map(s => s.slice()) : nearest(d.tiles, from, to);
  }
  const long = q => Math.max(1, SHAPES[q].ratio), was = d.shape; d.shape = shape; if (d.tiles.length < 2) d.size = Math.round(d.size * long(was) / long(shape) / 5) * 5; d.size = Math.max(SMALLEST, Math.min(LARGEST[shape], d.size)); if (shape !== 'circle') d.tiles = d.tiles.slice(0, mostTiles(shape));
  if (lies) { const to = snug(d), [x, y] = d.area.center, [a, b] = [to, lies].map(q => q.center); d.area = { center: [lonIn(x + a[0] - b[0]), y + a[1] - b[1]], width: digits(Math.max(LEAST_WIDTH, Math.min(MOST_WIDTH, d.area.width * to.width / lies.width)), 7) }; }      // a country fills the new shape as well as the old one
  return true;
}
/** The area that shows all of a country where it fits best. */
const snug = d => { const L = layout(outlined(d)), P = landIn(d), c = P.toLonLat(...L.mid); return { center: c.map(v => Math.round(v * 1e7) / 1e7), width: digits(Math.max(LEAST_WIDTH, Math.min(MOST_WIDTH, L.innerW / P.k * metresPerWorld(c[1]))), 7) }; };
/** The area of a design that shows all of its country again, or null while the map shows about that much. */
export function wholeLand(d) {
  if (!d.border || !d.area) return null; const L = snug(d), { center: [x, y], width } = d.area, far = Math.hypot((lonIn(x - L.center[0])) * Math.cos(y * Math.PI / 180), y - L.center[1]) * 111320;
  return width > L.width * 0.6 && width < L.width * 1.6 && far < L.width * 0.3 ? null : L;
}
/** The same picture on places of another kind: every tile goes to the free place nearest to its old one, and touches one that is there already. */
function nearest(steps, from, to) {
  const out = [[0, 0]], on = new Set(['0,0']), u = shape => isHex(shape) ? 1.2408 : 1;      // both kinds of tile with an area of 1
  for (const s of steps.slice(1)) {
    const [x, y] = spot(from, u(from), s); let best = null;
    for (const p of out) for (const q of around(to, p)) { if (on.has(key(q)) || q.some(v => Math.abs(v) > REACH)) continue; const [a, b] = spot(to, u(to), q), e = Math.hypot(a - x, b - y); if (!best || e < best[0] - 1e-9) best = [e, q]; }
    if (!best) break; out.push(best[1]); on.add(key(best[1]));
  }
  return out;
}
