// The first look at a new map. What takes its time is that everything has to be fit for a printer: shapes without slivers, streams that a nozzle can draw, names that have room, roofs that close.
// The true shape of the land, its water, woods, streets and houses are known seconds before that. Here they are drawn the way the map gives them, so that a new map can rise at once; what the engine makes then takes their place, part by part.
// Only for the eye: nothing of it ever gets into a file, a number or a price.
import { ringArea, simplify } from './geo.js';
import { buildingScale, cityFeatures, MAIN, rise, ROAD_M } from './city.js';
import { collect, joined, pen } from './features.js';
import { drape, ground, ID, natural, paint, pickStreams, rings, shares, skirt, smooth, steady } from './scene.js';
import { cut, heightAt, terraced, within } from './terrain.js';
import { fill } from './raster.js';
import { boxed } from './town.js';
import { frontiers } from './frontiers.js';

/** A line on a map of W x H squares, r squares to both sides of it and round at its ends. */
export function stroke(mask, W, H, line, r, v) {
  for (let k = 1; k < line.length; k++) {
    let [ax, ay] = line[k - 1], [bx, by] = line[k]; if (ay > by) [ax, ay, bx, by] = [bx, by, ax, ay]; const dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1e-9, nx = dy / l * r, ny = -dx / l * r, lean = dy > 1e-9 ? dx / dy : 0;
    for (let y = Math.max(0, Math.ceil(ay - r - 0.5)), end = Math.min(H - 1, Math.floor(by + r - 0.5)); y <= end; y++) {
      const q = y + 0.5; let lo = 1e9, hi = -1e9; const put = x => { if (x < lo) lo = x; if (x > hi) hi = x; }, a = r * r - (q - ay) ** 2, b = r * r - (q - by) ** 2;
      if (a > 0) { const w = Math.sqrt(a); put(ax - w); put(ax + w); } if (b > 0) { const w = Math.sqrt(b); put(bx - w); put(bx + w); } if (lean || dy > 1e-9) for (const s of [1, -1]) if (q >= ay + ny * s && q <= by + ny * s) put(ax + nx * s + (q - ay - ny * s) * lean);
      const x0 = Math.max(0, Math.ceil(lo - 0.5)), x1 = Math.min(W, Math.ceil(hi - 0.5)); if (x1 > x0) mask.fill(v, y * W + x0, y * W + x1);
    }
  }
}

// ------------------------------------------------------------------ houses
const more = (a, n) => { const b = new a.constructor(n); b.set(a); return b; }, bag = (role, n = 6000) => ({ role, n: 0, m: 0, pos: new Float32Array(n * 3), nor: new Int8Array(n * 4), tri: new Uint32Array(n * 3) });
/** A flat face with its direction: its corners [x, y, z] one after the other around it, and the triangles between them, if it is not simply round. */
function face(b, P, nx, ny, nz, tris = null) {
  const k = P.length, t = tris ? tris.length : (k - 2) * 3, o = b.n; if ((o + k) * 3 > b.pos.length) { const n = (o + k) * 2; b.pos = more(b.pos, n * 3); b.nor = more(b.nor, n * 4); } if (b.m + t > b.tri.length) b.tri = more(b.tri, (b.m + t) * 2);
  for (let i = 0; i < k; i++) { const q = (o + i) * 3, w = (o + i) * 4; b.pos[q] = P[i][0]; b.pos[q + 1] = P[i][1]; b.pos[q + 2] = P[i][2]; b.nor[w] = nx * 127; b.nor[w + 1] = ny * 127; b.nor[w + 2] = nz * 127; }
  if (tris) for (let i = 0; i < t; i++) b.tri[b.m + i] = o + tris[i]; else for (let i = 0; i < k - 2; i++) { b.tri[b.m + i * 3] = o; b.tri[b.m + i * 3 + 1] = o + i + 1; b.tri[b.m + i * 3 + 2] = o + i + 2; } b.n += k; b.m += t;
}
const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
/** The triangles of an outline without holes: corners are cut off one by one. What crosses itself stays open there. */
function ears(P) {
  const n = P.length, out = [], next = P.map((_, i) => (i + 1) % n), prev = P.map((_, i) => (i + n - 1) % n), free = (a, b, c) => { for (let k = next[c]; k !== a; k = next[k]) if (side(P[a], P[b], P[k]) >= 0 && side(P[b], P[c], P[k]) >= 0 && side(P[c], P[a], P[k]) >= 0) return false; return true; };
  let left = n, i = 0, idle = 0; while (left > 2 && idle <= left) { const a = prev[i], c = next[i]; if (side(P[a], P[i], P[c]) > 0 && free(a, i, c)) { out.push(a, i, c); next[a] = c; prev[c] = a; left--; idle = 0; } else idle++; i = c; } return out;
}
/** What of an outline lies in a convex window. */
function clipped(r, w) { for (let i = 0; i < w.length && r.length; i++) { const a = w[i], b = w[(i + 1) % w.length], out = []; r.forEach((p, k) => { const q = r[(k + 1) % r.length], u = side(a, b, p), v = side(a, b, q); if (u >= 0) out.push(p); if (u >= 0 !== v >= 0) { const t = u / (u - v); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } }); r = out; } return r; }
/**
 * Every house as a box with a roof, as high as it will be: {meshes}. A house that is about as simple as a rectangle gets a ridge, the others a level top. busy(x, y): where none may stand, because the route runs there.
 */
function houses(d, lay, gr, list, busy) {
  const { D, scale: s, inner } = lay, sc = buildingScale(list, lay, d), roofs = d.show.roofs !== false, up = Math.min(sc.e, 1.35), slim = 1.4 * D.wall, least = 1.25 * slim * slim, floor = gr.lv.low - 0.8, wall = bag('wall', 60000), hat = bag('roof', 20000), flat = bag('flat', 4000), at = (x, y) => heightAt(gr.G, gr.Z, x, y);
  for (const b of list) {
    const real = b.area / s / s, r0 = b.rings[0]; if (b.area < least && (real < 34 || b.area < 0.3 * least)) continue; let on = 0; for (const p of r0) if (within(inner, p[0], p[1])) on++; if (!on || busy && r0.some((p, i) => { const q = r0[(i + 1) % r0.length]; return busy(p[0], p[1]) || busy((p[0] + q[0]) / 2, (p[1] + q[1]) / 2); })) continue;
    let land = 0; for (const p of r0) land += at(p[0], p[1]) / r0.length; const pitch = roofs && real > 14 && b.h <= 26 && real < 2500, h = Math.max(3, b.h), z = land + rise(pitch ? h - Math.max(1.4, Math.min(5, 0.34 * h)) : h, b.area, { s, ...sc }), whole = on === r0.length, q = whole && b.rings.length === 1 && r0.length < 9 ? boxed(r0) : null;
    if (q && q.full > 0.72) {
      const f = Math.sqrt(q.full), w = Math.max(slim, q.w * f) / 2, l = Math.max(w, q.l * f / 2), { x, y, ux, uy } = q, c = (a, b, z) => [x + ux * l * a - uy * w * b, y + uy * l * a + ux * w * b, z], top = pitch ? Math.min(w * 0.78 * up, 6.5 * s * up) : 0, k = Math.hypot(w, top), n = w / k, m = top / k;
      for (const e of [1, -1]) { face(wall, [c(-e, -e, floor), c(e, -e, floor), c(e, -e, z), c(-e, -e, z)], uy * e, -ux * e, 0); face(wall, top ? [c(e, -e, floor), c(e, e, floor), c(e, e, z), c(e, 0, z + top), c(e, -e, z)] : [c(e, -e, floor), c(e, e, floor), c(e, e, z), c(e, -e, z)], ux * e, uy * e, 0); if (top) face(hat, [c(-e, -e, z), c(e, -e, z), c(e, 0, z + top), c(-e, 0, z + top)], uy * e * m, -ux * e * m, n); }
      if (!top) face(flat, [c(-1, -1, z), c(1, -1, z), c(1, 1, z), c(-1, 1, z)], 0, 0, 1); continue;
    }
    const top = z + (pitch ? Math.min(3.2 * s * up, 0.9) : 0), all = (whole ? b.rings : [clipped(r0, inner)]).map(r => simplify(r.concat([r[0]]), 0.17 * D.wall).slice(0, -1)).filter(r => r.length > 2); if (!all.length || all[0].length > 160) continue;
    for (const r of all) r.forEach((a, i) => { const b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > 1e-4) face(wall, [[...a, floor], [...b, floor], [...b, top], [...a, top]], (b[1] - a[1]) / l, (a[0] - b[0]) / l, 0); });
    const lid = all.length > 1 ? bridged(all) : all[0], tris = ears(lid); face(pitch ? hat : flat, lid.map(p => [p[0], p[1], top]), 0, 0, 1, tris);
  }
  return { meshes: [wall, hat, flat].filter(b => b.m).map(({ role, pos, nor, tri, n, m }) => ({ role, pos: pos.slice(0, n * 3), nor: nor.slice(0, n * 4), tri: tri.slice(0, m) })) };
}
/** An outline and its yards as one line: each yard is joined to it at the corner that is nearest. */
function bridged([r, ...yards]) {
  for (const h of yards) { let near = Infinity, i = 0, j = 0; r.forEach((p, a) => h.forEach((q, b) => { const e = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2; if (e < near) { near = e; i = a; j = b; } })); r = [...r.slice(0, i + 1), ...h.slice(j), ...h.slice(0, j + 1), ...r.slice(i)]; } return r;
}

// ------------------------------------------------------------------ the whole map
/** {gr: the ground, the same that the engine goes on with, land, route, city: the parts for the view}. area: from loadArea(); most: how many squares wide the painted map is at most. */
export function sketch(d, lay, area, K, most) {
  const { D, scale: s, inner } = lay, S = lay.innerW, city = d.style === 'city', drawn = d.style !== 'line', show = { ...d.show, roads: d.show.roads ?? city }, gr = ground(d, lay, area), { lv } = gr;
  const want = { ...natural, ...(city ? { ...cityFeatures(show), poi: () => false } : show.roads ? { transportation: p => MAIN.includes(p.class) && p.brunnel !== 'tunnel' } : {}) }, F = collect(area.tiles, lay.placement, lay.box, want, 0.03, { building: D.wall * 0.18, transportation: 0.05, landcover: D.patch * 0.1 });
  const areas = f => F.areas.filter(f).flatMap(a => a.rings), lines = f => F.lines.filter(f).map(a => a.line), ice = f => f.p.class === 'ice', pt = paint(d, lay, gr, !drawn ? {} : city ? { green: show.forest === false ? [] : areas(f => f.layer === 'landuse' || f.layer === 'landcover' && !ice(f)) } : { ice: areas(ice), forest: show.forest ? areas(f => f.layer === 'landcover' && !ice(f)) : [] }, most);
  const { W, H, px } = pt, to = p => [(p[0] - pt.x0) / px, (p[1] - pt.y0) / px], draw = (list, wide, v, mask = pt.data) => { for (const l of list) stroke(mask, W, H, l.map(to), wide / 2 / px, v); };
  if (show.water && drawn) {
    const calm = l => smooth(city ? l : steady(l, D.stream * 0.6), 0.25), brooks = show.streams ? pickStreams(joined(lines(f => f.layer === 'waterway' && f.p.class === 'stream')), S, D, new Set()).map(calm) : [], rivers = joined(lines(f => f.layer === 'waterway' && f.p.class !== 'stream')).map(calm), v = city ? ID.water : ID.stream;
    draw(brooks, D.stream, v); draw(rivers, city ? Math.max(D.line * 0.9, 0.7) : D.stream * 1.45, v); fill(pt.data, W, H, areas(f => f.layer === 'water').map(r => r.map(to)), ID.water);
  }
  if (show.roads && drawn) {
    const least = D.patch, on = f => f.layer === 'transportation'; if (!city) draw(lines(on), D.stream, ID.road); else {
      const kind = f => f.p.class === 'rail' ? '' : f.p.subclass === 'pedestrian' ? 'pedestrian' : f.p.class, over = f => on(f) && f.p.brunnel === 'bridge'; for (const c in { ...ROAD_M, '': 0 }) draw(lines(f => over(f) && kind(f) === c), Math.max(c === 'path' ? least : least * 1.3, (ROAD_M[c] || 6) * s * 1.05 + 0.2), ID.ground); for (const c in ROAD_M) if (ROAD_M[c] * s >= least * (MAIN.includes(c) ? 0.12 : c === 'path' || c === 'track' ? 0.95 : 0.42)) draw(lines(f => on(f) && kind(f) === c), Math.max(least, ROAD_M[c] * s * 1.05), ID.road);
      draw(lines(f => on(f) && f.p.class === 'rail' && !f.p.service), Math.max(least * 0.9, 3.2 * s), ID.flat);
    }
  }
  const wide = D.line * d.routeWidth, way = lay.route.map(l => smooth(simplify(city ? l : steady(l, wide * 0.7), city ? 0.12 : 0.05), wide * 0.22)), route = way.length ? K.sync(() => { const c = K.section(pen(way, wide)).simplify(0.012).intersect(K.section([inner]).offset(-0.02, 'Miter', 2)); return c.isEmpty() ? null : drape(K, gr, rings(c), lv.route, 0.5); }) : d.border ? K.sync(() => { const e = frontiers(K, d, lay, area); return e?.rings.length ? drape(K, gr, e.rings, lv.route, 0.5) : null; }) : null;
  let town = null; if (city && show.buildings) {
    const list = []; for (const f of F.areas) if (f.layer === 'building') { let b = null; for (const r of f.rings) { const a = Math.abs(ringArea(r)); if (r.outer !== false || !b) list.push(b = { rings: [r], h: f.p.render_height ?? 6, area: a }); else { b.rings.push(r); b.area -= a; } } }
    let taken = null; if (way.length) { taken = new Uint8Array(W * H); draw(way, wide + 0.5, 1, taken); } town = list.length ? houses(d, lay, gr, list, taken && ((x, y) => { const [i, j] = to([x, y]).map(Math.floor); return i >= 0 && j >= 0 && i < W && j < H && taken[j * W + i] === 1; })) : null;
  }
  if (gr.land) { const on = new Uint8Array(W * H); fill(on, W, H, gr.land.map(r => r.map(to))); for (let i = 0; i < on.length; i++) if (!on[i]) pt.data[i] = ID.frame; }
  const none = { pos: new Float32Array(0), tri: new Uint32Array(0) }, tin = gr.H ? terraced(cut(gr.G, gr.H, inner), lv.low, gr.step) : cut(gr.G, gr.Z, inner);
  return { gr, route, city: town, land: { gr, reg: {}, tin, paint: pt, roles: gr.roles, walls: skirt(tin, lay.style === 'none' ? 0 : lv.rim - 0.4, gr.bands, gr.roles), banks: none, share: shares(pt), waterDrop: 0 } };      // the water lies as high as its shore, so it needs no banks yet
}
