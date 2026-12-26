// Buildings that stand out: those that somebody picked, and on a tourist map the landmarks. They can be bigger than they really are,
// have a colour and a name of their own, and be made from a real 3D model. The map, the resin body, the print file and the names take them from here.
import * as osm from './osm.js';
import { heightAt, within } from './terrain.js';
import { crosses } from './tiles.js';
import { rings } from './scene.js';
import { rect, bounds } from './layout.js';
import { Placement, ringArea } from './geo.js';
import { volume } from './print.js';

/** How wide a picked building is at least, in mm, so that it can be printed and seen. */
const SEEN = { standard: 3.2, fine: 2.2, resin: 1.6 };
const TOP = 400, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
/** Whether a point lies inside rings, holes left out. */
export const holds = (rs, x, y) => { let on = false; for (const r of rs) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const p = r[i], q = r[j]; if (p[1] > y !== q[1] > y && x < (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]) + p[0]) on = !on; } return on; };
/** The same for the outlines of a place, which has no holes but may consist of several that overlap. */
const stands = (rs, x, y) => rs.some(r => holds([r], x, y));
const house = b => b.of ?? b.id;
/** A place that is known by longitude and latitude, put on the piece. */
const onMap = (p, lay) => { const [x, y] = lay.placement.toMm(...p.at); return { ...p, x, y, ring: (p.ringLL || []).map(r => r.map(q => lay.placement.toMm(...q))) }; };
/** The shapes of one building drawn with k mm per metre around the point (x, y) of the piece. */
const drawn = (raw, p, turn, k, x, y) => { const r = 900 * k; return osm.readDetail(raw, { scale: k, placement: new Placement(p.at, k, turn, [x, y]), box: [x - r, y - r, x + r, y + r] }).buildings.filter(b => p.kin.has(house(b))); };

/**
 * Castles of which there is a good scan of the whole hill, while the map has only a dot for them, or only their single houses: they become places of their own, and what stands inside belongs to them.
 * places: gets the new ones and is given back; houses: of a close map, to know which ones the scan replaces
 */
export async function castles(lay, places, houses = []) {
  const [x0, y0, x1, y1] = lay.box; let { LANDMARKS } = await import('./landmarks.js'); LANDMARKS = LANDMARKS.filter(l => l.whole && l.area);
  for (const l of LANDMARKS) {
    const [px, py] = lay.placement.toMm(...l.at), r = 700 * lay.scale; if (px < x0 - r || py < y0 - r || px > x1 + r || py > y1 + r) continue; const area = ringArea(l.area) < 0 ? l.area.slice().reverse() : l.area, ring = area.map(p => lay.placement.toMm(...p)), b = bounds(ring), x = (b[0] + b[2]) / 2, y = (b[1] + b[3]) / 2, size = Math.max(b[2] - b[0], b[3] - b[1]) / lay.scale;
    if (places.some(p => p.wikidata === l.wikidata && !p.spot && p.size > size * 0.6)) continue; const old = places.find(p => p.wikidata === l.wikidata), mid = b => { let u = 0, v = 0; for (const p of b.rings[0]) { u += p[0]; v += p[1]; } return [u / b.rings[0].length, v / b.rings[0].length]; }, own = houses.filter(b => holds([ring], ...mid(b))), id = old?.id || l.wikidata; if (old) places.splice(places.indexOf(old), 1);
    for (const p of places) if (!p.within && holds([ring], p.x, p.y)) p.within = id;
    places.push({ names: {}, kind: 'castle', wikipedia: '', model: '', year: '', address: '', within: '', ...old, spot: false, id, name: old?.name || l.name, wikidata: l.wikidata, fame: Math.max(0.6, old?.fame || 0), at: lay.placement.toLonLat(x, y), x, y, ring: [ring], ringLL: [area], ...(l.ruin ? { ruin: true } : {}), h: Math.max(15, ...own.map(b => b.h)), size, whole: true, inside: [...new Set(own.map(house))] });
  } return places;
}
/** Whether a place stands on a seam between two tiles. There it keeps its real size and place, so that both show their part of the same building; which ones stand out must not depend on the tile. */
const onSeam = (p, lay) => !!lay.tile && crosses(lay, p.ring);
/** The numbers of everything that belongs to a place. */
const kinOf = (places, id) => { const ids = osm.family(places, id); for (const p of places) if (p.inside && ids.has(p.id)) for (const q of p.inside) ids.add(q); return ids; };

/** On a wide map only the landmarks and the picked buildings are asked for, with their full shape: {places, raw, silent: nobody answered, so something is missing}. tiles: one question for all of them, lay is the first one; each takes its answer with forTile(). known: nobody is asked, the last answers will do. */
export async function askWide(design, lay, { signal, tiles = null, known = false } = {}) {
  const box = tiles ? bounds(tiles.flatMap(t => t.lay.inner.map(p => [p[0] + t.at[0], p[1] + t.at[1]]))) : lay.box, land = lay.placement.world(box), sights = design.tour.on && osm.sightsFit(land) ? await osm.loadSights(land, { signal, known, ...(tiles ? { most: Math.min(200, 60 + 20 * tiles.length) } : {}) }) : [], places = await castles(tiles ? { ...lay, box } : lay, (sights || []).map(p => onMap(p, lay))), first = (tiles ? tiles.flatMap(t => choose(design, t.lay, forTile({ places }, t.lay).places)) : choose(design, lay, places)).filter(q => q.on === 'tour');
  const want = [...new Map([...design.marks, ...first].map(p => [p.id, { id: p.id, at: p.at }])).values()], raw = want.length ? await osm.loadBuildings(want, { signal, known }) : null, silent = !sights || want.length > 0 && !raw; if (!raw) return { places, raw: null, silent };
  const world = new Placement(lay.center, 1), near = osm.readDetail(raw, { scale: 1, placement: world, box: [-1e6, -1e6, 1e6, 1e6] }), found = [...near.places];
  for (const m of design.marks) if (!found.some(q => q.id === m.id)) { const p = osm.placeAt(near, ...world.toMm(...m.at)); if (p && !found.some(q => q.id === p.id)) found.push(p); }
  for (const p of found) { const i = places.findIndex(q => q.id === p.id), q = onMap(p, lay); if (i < 0) places.push(q); else places[i] = { ...q, ...places[i], ring: q.ring, ringLL: q.ringLL, x: q.x, y: q.y, at: q.at, h: q.h, size: q.size, within: places[i].within || q.within }; } return { places, raw, silent };
}

/** The same answer for one of the tiles. */
export const forTile = (v, lay) => v && { ...v, places: v.places.map(p => onMap(p, lay)) };

/** The place that a pick means: by its number, else by its position, because numbers change now and then. An ordinary house is not among the places, but the houses of a close map know it. */
const placeOf = (m, lay, places, detail) => { const [x, y] = lay.placement.toMm(...m.at); return places.find(q => q.id === m.id) || places.find(q => stands(q.ring, x, y)) || (detail?.real && osm.placeAt(detail, x, y)) || null; };
/**
 * Which buildings stand out: [{...place, on: 'mark' | 'tour', wish: times bigger, color, label, model}], the picked ones first, then the most famous.
 * and kin: the numbers of everything that belongs to it, like a cathedral in its castle.
 * places: from osm.js, with x, y and ring in mm; detail: the houses of a close map
 */
export function choose(design, lay, places, detail = null) {
  const S = lay.innerW, out = [], used = new Set(), [x0, y0, x1, y1] = lay.box, at = p => lay.tile ? within(lay.inner, p.x, p.y) || onSeam(p, lay) : p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1;
  for (const m of design.marks) { const p = placeOf(m, lay, places, detail); if (!p || used.has(p.id)) continue; used.add(p.id); if (m.hide || !at(p)) continue; const t = design.tour, as = m.tour && t.on && p.fame > 0.12 && p.kind !== 'bridge' && !t.off.includes(p.id);      // as: nobody has said anything about its colour, so it looks like the other landmarks
    out.push({ ...p, mark: m.id, on: 'mark', known: p.name || '', name: m.name || p.name || p.address || '', wish: as && m.big <= 1 ? t.big : m.big, color: m.color || !!as && t.color, roof: !!m.roof && m.color, label: (m.label || !!as && t.names) && !!(m.name || p.name), model: m.model }); }
  if (design.tour.on) {
    // of a castle and the cathedral in it only one gets bigger, the one more people know
    const most = Math.round(clamp(S / 20, 3, 14)), few = (lay.D?.parts || lay.D)?.id === 'standard' ? Math.round(clamp(S / 42, 2, 14)) : most, off = new Set(design.tour.off), kin = (p, q) => osm.family(places, q.id).has(p.id) || osm.family(places, p.id).has(q.id), taken = (p, seam) => used.has(p.id) || (seam ? places.some(q => q !== p && q.fame > p.fame && !off.has(q.id) && !q.spot && kin(p, q)) : out.some(q => kin(p, q))); let n = 0, named = 0;      // few: the signs of a nozzle of 0.4 mm are big, so only the best known get one
    for (const p of places.slice().sort((a, b) => b.fame - a.fame)) { if (!(p.fame > 0.12)) break; if (off.has(p.id) || !at(p) || !lay.tile && !within(lay.inner, p.x, p.y) || p.kind === 'bridge' || p.spot) continue; const seam = onSeam(p, lay); if (seam ? p.fame < 0.3 : n >= most) continue; if (taken(p, seam)) continue; used.add(p.id); if (!seam) n++; const label = design.tour.names && !!p.name && (seam || named < few); if (label && !seam) named++; out.push({ ...p, on: 'tour', wish: design.tour.big, color: design.tour.color, label, model: '' }); }
  }
  return whole(out, places);
}
/** Gives every one of them what stands in it, without what stands out by itself. */
const whole = (list, places) => list.map(q => { const kin = kinOf(places, q.id); for (const o of list) if (o !== q && kin.has(o.id)) for (const id of kinOf(places, o.id)) kin.delete(id); return { ...q, kin, ring: kin.size > 1 && !q.whole ? [q, ...places.filter(p => p.id !== q.id && kin.has(p.id))].flatMap(p => p.ring) : q.ring }; });
/** The places that somebody left out of the map. */
export const hidden = (design, lay, places, detail = null) => whole(design.marks.filter(m => m.hide).map(m => placeOf(m, lay, places, detail)).filter(Boolean), places);
/** Outlines of the map without those that lie on one of these places. */
export const without = (list, places) => !places.length ? list : list.filter(b => { const r = b.rings[0]; let x = 0, y = 0; for (const p of r) { x += p[0] / r.length; y += p[1] / r.length; } return !places.some(q => { let n = 0; for (const p of r) if (stands(q.ring, p[0] + (x - p[0]) * 0.12, p[1] + (y - p[1]) * 0.12)) n++; return n > r.length * 0.6; }); });

/** How big a landmark should be on a tourist map, in mm: most of them about alike, a castle bigger than a chapel. */
const aim = (S, size) => S * (0.017 + 0.013 * clamp(size / 90, 0, 1.5));
/**
 * Finds room for them: grown ones step aside from the route and from each other, and shrink again when there is no room.
 * Every entry gets f (times bigger), dx and dy (mm), and foot: its outline on the map after that; full: all of its outline, for one that stands on a seam. Those without room get `no`, the reason.
 */
export function arrange(K, lay, list, reg) {
  const S = lay.innerW, seen = SEEN[lay.D.id], done = [];
  return K.sync(() => {
    const window = K.section([lay.inner]), room = window.offset(-0.9, 'Miter', 2), line = reg.route?.length ? K.section(reg.route) : null;
    for (const q of lay.tile ? [...list].sort((a, b) => onSeam(b, lay) - onSeam(a, lay)) : list) {
      const seam = onSeam(q, lay), base = K.CrossSection.nonZero(q.ring.map(r => r.map(p => [p[0] - q.x, p[1] - q.y]))); if (base.isEmpty()) { q.no = 'no outline'; continue; }
      const b = base.bounds(), size = Math.max(b.max[0] - b.min[0], b.max[1] - b.min[1]), most = Math.max(1, S * 0.22 / size), want = Math.min(most, Math.max(q.wish, seen / size, q.on === 'tour' ? aim(S, size / lay.scale) * q.wish / Math.max(size, (q.h || 0) * lay.scale * 0.8) : 0));      // a tower is known by its height, not by its foot
      const reach = size * want * 1.6, near = line ? line.intersect(K.section([rect(q.x - reach, q.y - reach, q.x + reach, q.y + reach)])).offset(0.35, 'Round', 2, 12) : null, others = done.filter(o => Math.hypot(o.x + o.dx - q.x, o.y + o.dy - q.y) < reach + o.wide * o.f).map(o => o.cs.offset(0.8, 'Miter', 2));
      const put = (f, dx, dy) => base.scale([f, f]).translate([q.x + dx, q.y + dy]), bad = c => { const a = c.area(); return (a - c.intersect(room).area()) + (near ? c.intersect(near).area() : 0) + others.reduce((s, o) => s + c.intersect(o).area(), 0) * 2 > a * 0.004; };
      const spot = f => { for (let r = 0, far = Math.min(size * f * 0.75, Math.max(3, S * 0.035)); r <= far; r += Math.max(0.4, far / 5)) for (let i = 0, n = r ? 16 : 1; i < n; i++) { const a = (i * 7 % 16) / 16 * 2 * Math.PI, c = put(f, r * Math.cos(a), r * Math.sin(a)); if (!bad(c)) return { f, dx: r * Math.cos(a), dy: r * Math.sin(a), c }; } return null; };
      // a neighbour that grew may cover the place where it really stands: then it steps aside in its real size
      const grown = done.filter(o => o.f > 1.02 || o.dx || o.dy), over = c => grown.reduce((s, o) => s + c.intersect(o.cs).area(), 0) / c.area();
      let best = null; if (!seam) for (let f = want; f > 1.02 && !best; f = f > 1.3 ? f * 0.86 : 1) best = spot(f); best ||= { f: 1, dx: 0, dy: 0, c: put(1, 0, 0) }; if (!seam && best.f === 1 && over(best.c) > 0.02) best = spot(1) || best;
      if (!seam && (over(best.c) > 0.1 || others.some(o => best.c.intersect(o).area() > best.c.area() * 0.3))) { q.no = 'no room beside its neighbours'; continue; }
      const cs = best.c.intersect(window); if (cs.isEmpty()) { q.no = 'outside this map'; continue; } done.push({ ...q, wide: size, f: best.f, dx: best.dx, dy: best.dy, cs, foot: rings(cs.simplify(0.004)), ...(seam ? { full: rings(best.c.simplify(0.004)) } : {}), box: bounds(rings(cs).flat()) });
    }
    return done.map(({ cs, ...q }) => q);
  });
}
/** Big landmarks that nobody picked: on a close map they too can be made from a real 3D model, the best known ones first. */
export function biggest(lay, places, taken) {
  const [x0, y0, x1, y1] = lay.box, least = lay.D.parts ? 8 : 12, out = [], used = new Set(taken);
  for (const p of places.filter(p => p.fame > 0.3 && p.kind !== 'bridge' && p.size * lay.scale >= least && (p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1 || onSeam(p, lay))).sort((a, b) => onSeam(b, lay) - onSeam(a, lay) || !!b.whole - !!a.whole || b.fame - a.fame)) {
    if (out.length >= 5) break; const kin = p.whole ? kinOf(places, p.id) : new Set([p.id]); if (used.has(p.id) || p.whole && [...kin].some(id => used.has(id))) continue; for (const id of kin) used.add(id);
    out.push({ ...p, on: '', wish: 1, color: false, label: false, model: '', kin });
  } return out;
}
/** The smallest thing in metres that the print can show of one of them, in steps of one half: a scan is drawn for it. */
export const grain = (q, lay) => 2 ** (Math.round(Math.log2(lay.D.wall / lay.scale / (q.f || 1)) * 2) / 2);
/** Whether one that stands out is big enough on the piece for a real 3D model. A model that somebody chose is always used. */
export const showsModel = (q, lay) => q.model !== 'none' && (!!q.model || q.size * lay.scale * (q.f || 1) >= (lay.D.parts ? 4 : 7));
/** Where a scan from the air shows more than walls and a roof made from the map. An ordinary house comes out cleaner without it. */
const SCANNED = /church|castle|tower|monument|ruins/;
/** Loads one: the chosen file, else the best that is found, else the piece of a city that was scanned from the air. {pos, tri (metres, on the ground, around the middle of the outline), credit, key, ...} or null. */
export async function askModel(q) {
  const M = await import('./models.js'), sizes = { h: q.h, dir: null, kind: q.kind, at: q.at }, metres = (([lon, lat]) => { const w = new Placement([lon, lat], 1); return q.ringLL.map(r => r.map(p => w.toMm(...p))); })(q.at); let found = null, raw = null;
  if (q.model?.startsWith('own:')) { const f = await (await import('./own.js')).readOwn(q.model.slice(4)); raw = f && await M.readModel(f.bytes, f.name); found = f && { key: q.model, title: f.name, own: true }; }
  else { found = q.model ? { key: q.model } : await M.findModel(q); raw = found && await M.loadModel(q.model || found); if (raw?.found) found = raw.found; }
  let fit = raw && M.fitModel(raw, metres, sizes), scan = null; if (!fit && !q.model && SCANNED.test(q.kind)) { const S = await import('./surface.js'); scan = await S.cityMesh?.(q.ringLL, { h: q.h, parts: q.parts || 0, outlines: q.outlines || [], drawn: q.drawn || [], fine: q.fine || 0 }); fit = scan && M.fitModel(scan, metres, sizes); found = scan; }
  // a model made from photographs is crumpled like paper: its walls and roofs are ironed flat, only statues stay as they are
  if (fit && !scan && !found.own && q.kind !== 'monument') { const I = await import('./iron.js'); if (I.crumpled(fit) > 0.4) fit = { ...fit, ...I.ironed(fit, { fine: q.fine || 0.2 }), ironed: true }; }
  // where the ground of a scan lies, so that it can be set on the ground of the map: the hill under a castle is no plain
  const mid = scan?.soil && bounds(metres.flat()), soil = mid && scan.soil.map(p => [p[0] + (mid[0] + mid[2]) / 2, p[1] + (mid[1] + mid[3]) / 2, p[2]]);
  return fit && { ...fit, clean: !!scan?.clean, soil: soil || fit.soil, found: { key: found.key, title: found.title || q.name, author: found.author || '', licence: found.licence || '', page: found.page || '', credit: raw?.credit || scan?.credit || '', own: !!found.own, scan: !!scan, hill: !!raw?.area } };
}

/** Long names on a tourist map, the way people say them: "Schronisko PTTK Morskie Oko" is known as Morskie Oko, "Katedr\u00e1la svat\u00e9ho V\u00edta, V\u00e1clava a Vojt\u011bcha" as Katedr\u00e1la sv. V\u00edta. */
const saint = n => n.length > 17 ? n.replace(/ (sv(\u00e4t|at)(\u00e9ho|\u00e9mu|ej|\u00e9)) (?=\p{Lu})/gu, ' sv. ').replace(/ (\u015bwi\u0119t(ego|ej)) (?=\p{Lu})/gu, ' \u015bw. ').replace(/(^| )Sankt (?=\p{Lu})/gu, '$1St. ') : n;
const short = q => q.on === 'tour' && q.name.length > 17 ? saint(q.name.replace(/(?<=.{8}),.*$/u, '')).replace(/^([Ss]chronisko( [Gg]\u00f3rskie| [Tt]urystyczne)?( PTTK)?( (im\.|w|na|nad|przy))?|[Hh]orsk(\u00fd|\u00e1) (hotel|chata|bouda)|[Cc]hata|[Rr]ifugio|[Rr]efuge( de| du)?|[Bb]erggasthof) (?=\p{Lu})/u, '') : q.name;
/** What the names have to know about them. */
export const labels = (list, lay) => list.filter(q => q.label && q.name && (!q.full || within(lay.inner, q.x, q.y, -0.5))).map((q, i) => { const [a, b, c, d] = q.box, at = [(a + c) / 2, (b + d) / 2], ll = lay.placement.toLonLat(...at); return { id: 'mark:' + q.id, kind: 'mark', name: short(q), at, lon: ll[0], lat: ll[1], score: 60 - i, fame: q.fame || 0, stand: q.on, r: { rx: (c - a) / 2, ry: (d - b) / 2 } }; });

/** The shapes of a building at its place on the piece. raw: the answer it came with, on a wide map; all: every building of a close map. */
const records = (q, design, lay, raw, all) => raw ? drawn(raw, q, design.turn, lay.scale * q.f, q.x + q.dx, q.y + q.dy) : (all || []).filter(b => q.kin.has(house(b))).map(b => { const at = p => [q.x + q.dx + (p[0] - q.x) * q.f, q.y + q.dy + (p[1] - q.y) * q.f]; return q.f === 1 && !q.dx && !q.dy ? b : { ...b, rings: b.rings.map(r => r.map(at)), lean: b.lean && at(b.lean), area: b.area * q.f * q.f }; });
/** Volume, walls and heights of a closed mesh, for the estimate. */
export const sized = m => { let from = 1e9, to = -1e9, side = 0; const { pos: p, tri } = m; for (let i = 2; i < p.length; i += 3) { if (p[i] < from) from = p[i]; if (p[i] > to) to = p[i]; } for (let i = 0; i < tri.length; i += 3) { const a = tri[i] * 3, b = tri[i + 1] * 3, c = tri[i + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz); if (Math.abs(nz) < l * 0.6) side += l / 2; } return { ...m, from, to, side, vol: volume(m) }; };

/**
 * Walls and roofs of a scanned building in two colours: [walls, roofs or null]. What slopes like a roof gets a skin of t mm, a spire is all roof. Level tops, battlements and terraces keep the colour of the walls.
 * line: the width of a printed line, level: (x, y) -> the ground of the map, mm: how many of them a metre has, hill: the scan shows rock and trees as well, clean: its faces are flat already, so small ones are roofs too
 */
function roofed(K, all, t, line, level, mm, hill, clean) {
  const { pos: p, tri } = K.mesh(all), steep = [], walls = [], slopes = [], lean = new Map(), sides = new Map(), flat = c => c.isEmpty() ? [] : c.decompose(), pieces = [], tall = [];
  for (let i = 0; i < tri.length; i += 3) {
    const a = tri[i] * 3, b = tri[i + 1] * 3, c = tri[i + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz), at = () => [[p[a], p[a + 1]], [p[b], p[b + 1]], [p[c], p[c + 1]]];
    if (!(nz > l * 1e-7 && nz < l * 0.96)) continue; if (nz <= l * 0.42) { (nz > l * 0.08 ? steep : walls).push(at()); continue; }
    lean.set(i, { i, x: nx / l, y: ny / l, z: nz / l, a: nz / 2, u: (p[a] + p[b] + p[c]) / 3, v: (p[a + 1] + p[b + 1] + p[c + 1]) / 3, h: (p[a + 2] + p[b + 2] + p[c + 2]) / 3, at: at(), done: false });
    for (let k = 0; k < 3; k++) { const q = tri[i + k], r = tri[i + (k + 1) % 3], id = q < r ? q * 2097152 + r : r * 2097152 + q, o = sides.get(id); if (o) o.push(i); else sides.set(id, [i]); }
  }
  // a roof consists of planes high above the ground. Rock, treetops and heaps of stones slope as well, but never on one plane for long.
  const least = clean ? Math.max(25 * line * line, 4 * mm * mm) : Math.max(110 * line * line, (hill ? 24 : 14) * mm * mm); for (const seed of [...lean.values()].sort((a, b) => b.a - a.a)) {
    if (seed.done) continue; const patch = [seed]; let x = seed.x * seed.a, y = seed.y * seed.a, z = seed.z * seed.a, area = seed.a, u = seed.u * seed.a, v = seed.v * seed.a, h = seed.h * seed.a; seed.done = true;
    for (let n = 0; n < patch.length; n++) for (let k = 0; k < 3; k++) {
      const q = tri[patch[n].i + k], r = tri[patch[n].i + (k + 1) % 3]; for (const j of sides.get(q < r ? q * 2097152 + r : r * 2097152 + q) || []) {
        const o = lean.get(j); if (o.done) continue; const l = Math.hypot(x, y, z), away = ((o.u - u / area) * x + (o.v - v / area) * y + (o.h - h / area) * z) / l; if ((o.x * x + o.y * y + o.z * z) / l < 0.95 || Math.abs(away) > Math.max(0.2, 0.45 * mm)) continue;
        o.done = true; patch.push(o); x += o.x * o.a; y += o.y * o.a; z += o.z * o.a; u += o.u * o.a; v += o.v * o.a; h += o.h * o.a; area += o.a;
      }
    }
    if (area < least) { for (const o of patch) if (o !== seed) o.done = false; continue; } const low = patch.map(o => o.h - level(o.u, o.v)).sort((a, b) => a - b); if (low[Math.floor(low.length * 0.1)] < (hill ? 4.5 : 2.2) * mm) continue; for (const o of patch) slopes.push(o.at);
  }
  // a spire is steep all around, gets thinner to its very top, and nothing beside it is as high. A wall that leans a little is steep, too, but behind it stands the house.
  if (steep.length && !hill) for (const c of flat(K.CrossSection.nonZero(steep).offset(0.6, 'Miter', 2).offset(-0.6 - 2 * line, 'Miter', 2).offset(2 * line, 'Miter', 2))) {
    const foot = K.section(rings(c).filter(r => ringArea(r) > 0)), full = foot.area(), wide = Math.sqrt(full); if (wide < 7 * line) continue;
    const near = all.intersect(foot.offset(0.9, 'Miter', 2).extrude(2 * TOP).translate([0, 0, -TOP])); if (near.isEmpty()) continue; const top = near.boundingBox().max[2], beside = foot.offset(0.9, 'Miter', 2).subtract(foot.offset(0.2, 'Miter', 2)), room = beside.area();
    let z = top; while (z > top - 90 && near.slice(z - 0.4).intersect(foot).area() < full * 0.86) z -= 0.4; const high = top - z, [mx, my] = rings(foot)[0].reduce((s, q, i, r) => [s[0] + q[0] / r.length, s[1] + q[1] / r.length], [0, 0]); if (high < Math.max(2, wide * 0.8) || high > 85 || z - level(mx, my) < 5 * mm) continue;
    if (near.slice(z + high * 0.4).intersect(beside).area() > room * 0.06) continue; tall.push(foot.offset(0.2, 'Miter', 2)); pieces.push(near.intersect(foot.offset(0.9, 'Miter', 2).extrude(TOP).translate([0, 0, Math.ceil(z / t * 6) * t / 6])));
  }
  // dormers and chimneys belong to the roof around them, and no small spot gets a colour of its own. No skin on what is nearly upright: there it would be a film from the roof down to the ground.
  if (slopes.length) { let c = K.CrossSection.nonZero(slopes).offset(0.5, 'Miter', 2).offset(-0.5 - 2.5 * line, 'Miter', 2).offset(2.5 * line, 'Miter', 2).simplify(0.01); if (tall.length) c = c.subtract(K.CrossSection.union(tall)); let l = flat(c).filter(q => q.area() > 110 * line * line); const upright = steep.concat(walls); if (l.length && upright.length) l = flat(K.CrossSection.union(l).subtract(K.CrossSection.nonZero(upright).offset(0.05, 'Miter', 2))).filter(q => q.area() > 12 * line * line); if (l.length) pieces.push(all.subtract(all.translate([0, 0, -t])).intersect(K.CrossSection.union(l).extrude(2 * TOP).translate([0, 0, -TOP]))); }
  const parts = pieces.flatMap(m => m.isEmpty() ? [] : m.decompose()).filter(m => m.volume() > 60 * line ** 3); if (!parts.length) return [all, null]; const roof = parts.length > 1 ? K.Manifold.union(parts) : parts[0]; return [all.subtract(roof), roof];
}
/** The same for a model made from photographs whose folds are ironed. skin: its roofs, from iron.js, to(x, y, z): where its metres lie on the piece. */
function covered(K, all, t, line, skin, to) {
  const P = new Float32Array(skin.pos.length); for (let i = 0; i < P.length; i += 3) { P.set(to(skin.pos[i], skin.pos[i + 1], skin.pos[i + 2]), i); P[i + 2] += skin.under[i / 3] ? -t : 0.12; }
  const parts = all.intersect(K.solid(P, skin.tri)).decompose().filter(m => m.volume() > 60 * line ** 3); if (!parts.length) return [all, null]; const roof = parts.length > 1 ? K.Manifold.union(parts) : parts[0]; return [all.subtract(roof), roof];
}
/** How a scan has to be moved up and tilted so that its ground lies on the ground of the map, from places [x, y, how much is missing there]: {lift, lean(x, y)} in mm. A model made from photographs often leans by a degree or two. */
function rest(spots, leans) {
  const middle = l => l.sort((a, b) => a - b)[l.length >> 1], lift = middle(spots.map(p => p[2])); if (!leans || spots.length < 12) return { lift, lean: null };
  const cx = spots.reduce((s, p) => s + p[0], 0) / spots.length, cy = spots.reduce((s, p) => s + p[1], 0) / spots.length; let v = [lift, 0, 0];
  for (let k = 0; k < 15; k++) { // a wall or a roof among the places counts less from step to step
    const off = spots.map(([x, y, d]) => d - v[0] - v[1] * (x - cx) - v[2] * (y - cy)), wide = Math.max(0.1, 1.5 * middle(off.map(Math.abs))), A = [[0, 0, 0, 0], [0, 1e-6, 0, 0], [0, 0, 1e-6, 0]];
    spots.forEach(([x, y, d], i) => { const w = 1 / (1 + (off[i] / wide) ** 2) ** 2, r = [1, x - cx, y - cy, d]; for (let a = 0; a < 3; a++) for (let b = 0; b < 4; b++) A[a][b] += w * r[a] * r[b]; });
    for (let a = 0; a < 3; a++) { const p = A[a][a] || 1e-9; for (let b = a; b < 4; b++) A[a][b] /= p; for (let c = 0; c < 3; c++) if (c !== a) { const f = A[c][a]; for (let b = a; b < 4; b++) A[c][b] -= f * A[a][b]; } } v = A.map(r => r[3]);
  }
  return !v.every(Number.isFinite) || Math.hypot(v[1], v[2]) > 0.09 ? { lift, lean: null } : { lift: v[0], lean: (x, y) => v[1] * (x - cx) + v[2] * (y - cy) };
}
/** Where a solid rises above the ground of the map, as a region, or null: what is more than `least` mm high and near something that is three times as high. What else a scan brings along is the ground itself, and that the map draws in its own colours. */
function risen(K, all, level, least) {
  const low = above(K, all, level, least), high = low && above(K, all, level, least * 3); if (!high) return null; const c = low.intersect(high.offset(Math.max(0.6, least * 3), 'Miter', 2)); return c.isEmpty() ? null : c;
}
function above(K, all, level, least) {
  const { pos: p, tri } = K.mesh(all), n = p.length / 3, h = new Float32Array(n), out = []; for (let i = 0; i < n; i++) h[i] = p[i * 3 + 2] - level(p[i * 3], p[i * 3 + 1]) - least;
  for (let i = 0; i < tri.length; i += 3) {
    const v = [tri[i], tri[i + 1], tri[i + 2]]; if (!v.some(k => h[k] > 0)) continue; const l = []; let a = 0;
    v.forEach((q, k) => { const r = v[(k + 1) % 3]; if (h[q] > 0) l.push([p[q * 3], p[q * 3 + 1]]); if (h[q] > 0 !== h[r] > 0) { const t = h[q] / (h[q] - h[r]); l.push([p[q * 3] + (p[r * 3] - p[q * 3]) * t, p[q * 3 + 1] + (p[r * 3 + 1] - p[q * 3 + 1]) * t]); } });
    l.forEach((q, k) => { const r = l[(k + 1) % l.length]; a += q[0] * r[1] - q[1] * r[0]; }); if (a > 1e-6) out.push(l);
  }
  const c = !out.length ? null : K.CrossSection.nonZero(out).offset(0.25, 'Miter', 2).offset(-0.4, 'Miter', 2).offset(0.17, 'Miter', 2).simplify(0.01), l = !c || c.isEmpty() ? [] : c.decompose().filter(q => q.area() > least * 4); return l.length ? K.CrossSection.union(l) : null;
}
/** How high a saw has to be for these points: always higher than a house, which rises high on a map of a few metres. */
export const sawHeight = pos => { let m = TOP; for (let i = 2; i < pos.length; i += 3) if (pos[i] + 5 > m) m = pos[i] + 5; return m; };
/** A real 3D model at its place on the piece, in one colour; only a scan gets roofs of their own. */
async function placed(K, design, lay, q, { base, lo, e, roles, layer, least, cut, level }) {
  const M = await import('./models.js'), mm = lay.scale * q.f; let high = 1; for (let i = 2; i < q.real.pos.length; i += 3) if (q.real.pos[i] > high) high = q.real.pos[i];
  const t = -design.turn * Math.PI / 180, c = Math.cos(t), s = Math.sin(t), [ax, ay] = lay.placement.toMm(...q.at), x = ax + q.dx, y = ay + q.dy, window = [lay.inner];
  const up = Math.min(lay.scale * Math.max(q.f, e), 200 / high), off = (q.real.soil || []).map(p => [x + (p[0] * c - p[1] * s) * mm, y + (p[0] * s + p[1] * c) * mm, p[2] * up]).filter(p => holds(window, p[0], p[1])).map(p => [p[0], p[1], level(p[0], p[1]) - p[2]]), own = off.length > 4, least0 = roles[0] === 'resin' ? 0.15 : 0.3, feet = [], set = own && rest(off, !q.real.found.scan), lean = set && set.lean, slant = lean ? Math.max(...q.foot.flat().map(p => Math.abs(lean(p[0], p[1])))) + 0.2 : 0; if (own) lo = set.lift - (q.real.found.scan ? 0 : least0 * 0.8);      // a scan with its own ground lies a little deeper, so that the ground of the map covers it
  const list = await M.printable(K, q.real, { mm, up, thin: least?.rib ?? 0.15, floor: Math.min(-0.1, base - lo - slant) }), deep = !!lean || lo - 0.1 < base - 0.02; if (!list?.length) return null;
  // windows and doors for the flat walls of a scan; the ground of the map in metres, as the scan sees it
  const H = q.real.found.scan && !q.ruin && await import('./houses.js'), at = (a, b) => [x + (a * c - b * s) * mm, y + (a * s + b * c) * mm], ground = (a, b) => { const p = at(a, b); return (level(...p) - lo - (lean ? lean(...p) : 0)) / up; }, holes = H && H.openings(null, { mesh: q.real, kind: q.kind, s: mm, up, least, level: ground, id: q.id, year: q.year, style: q.style });
  const iron = q.real.ironed && roles[1] && own && q.kind !== 'ruins' && !q.ruin ? (await import('./iron.js')).roofs(q.real, { ground }) : null;
  const move = a => { const p = new Float32Array(a.length); for (let i = 0; i < p.length; i += 3) { p[i] = x + a[i] * c - a[i + 1] * s; p[i + 1] = y + a[i] * s + a[i + 1] * c; p[i + 2] = lo + a[i + 2] + (lean ? lean(p[i], p[i + 1]) : 0); } return p; };
  const meshes = K.sync(() => {
    const inside = K.section(window).offset(-0.01, 'Miter', 2), free = cut?.length ? inside.subtract(K.section(cut)) : inside, room = free.extrude(TOP).translate([0, 0, deep ? base : -1]);
    const gone = holes?.cut && K.solid(move(holes.cut.pos), holes.cut.tri, holes.cut.deep), f = holes?.add && H.fuse(K, holes.add), more = f && K.solid(move(f.pos), f.tri, f.deep).intersect(room);
    return list.flatMap(m => { const p = move(m.pos); let out = false; const k = K.solid(p, m.tri), b = k.boundingBox(); out = deep || !!cut?.length || b.min[0] < lay.box[0] + 1 || b.min[1] < lay.box[1] + 1 || b.max[0] > lay.box[2] - 1 || b.max[1] > lay.box[3] - 1 || lay.shape !== 'square'; let r = out ? k.intersect(room) : k; if (r.isEmpty()) return []; if (own) { const up = risen(K, r, level, least0); if (!up) return []; feet.push(...rings(up)); r = r.intersect(up.extrude(2 * TOP).translate([0, 0, -TOP])); if (r.isEmpty()) return []; } let [wall, roof] = !roles[1] || !own || q.kind === 'ruins' || q.ruin || q.real.ironed && !iron ? [r] : iron ? covered(K, r, Math.ceil(1 / layer) * layer, least.bar, iron, (a, b, z) => { const p = at(a, b); return [...p, lo + z * up + (lean ? lean(...p) : 0)]; }) : roofed(K, r, Math.ceil(1 / layer) * layer, least.bar, level, up, q.real.found.hill, q.real.clean); if (gone) [wall, roof] = H.fitted(K, wall, roof, gone, more); return [...(wall.isEmpty() ? [] : [{ ...(gone ? K.marked(wall) : K.mesh(wall)), role: roles[0], base }]), ...(roof ? [{ ...(gone ? K.marked(roof) : K.mesh(roof)), role: roles[1], base: null }] : [])]; });
  }).map(sized); if (!meshes.length) return null;
  // what it really covers, which is not always the outline of the map
  const foot = own ? feet : K.sync(() => { let u = K.section(q.foot); for (const m of meshes) u = u.add(K.solid(m.pos, m.tri).slice(Math.max(m.from + 0.05, deep ? base + 0.05 : lo + 0.1))); return rings(u.simplify(0.02)); });
  return { ...q, meshes, floor: base, lo, foot, box: bounds(foot.flat()), top: Math.max(...meshes.map(o => o.to)), found: q.real.found, clear: q.whole ? q.ring.map(r => r.map(p => [q.x + q.dx + (p[0] - q.x) * q.f, q.y + q.dy + (p[1] - q.y) * q.f])) : [] };
}
/**
 * Raises one of them as closed solids: {...q, meshes: [{role, pos, tri, base}], floor, top}, or null when nothing is known about its shape.
 * how: {raise: from resin.js, e: height factor of the map, floor: (lowest ground) -> where it starts, roles: [wall, roof] or one, least, skin, layer, few, raw, all, cut: rings that have to stay free}
 */
export async function raiseOne(K, design, lay, gr, q, { raise, e, floor, roles, least, skin, layer, few, raw, all, cut }) {
  const m = 1.2, [a, b, c, d] = q.box, box = [a - m, b - m, c + m, d + m], sub = { ...lay, scale: lay.scale * q.f, box, inner: rect(...box), innerW: box[2] - box[0] }, whole = q.full || q.foot, [e0, e1, e2, e3] = q.full ? bounds(q.full.flat()) : q.box; let lo = 1e9;
  for (let y = e1, st = Math.max(0.4, Math.min(e2 - e0, e3 - e1) / 12); y <= e3; y += st) for (let x = e0; x <= e2; x += st) if (holds(whole, x, y)) lo = Math.min(lo, heightAt(gr.G, gr.Z, x, y)); for (const r of whole) for (const p of r) lo = Math.min(lo, heightAt(gr.G, gr.Z, p[0], p[1]));
  const base = floor(lo); if (q.real) { const made = await placed(K, design, lay, q, { base, lo, e, roles, layer, least, cut, level: (x, y) => heightAt(gr.G, gr.Z, x, y) }); if (made) return made; }
  // on a tourist map a thin tower that had to grow does not grow as much in height, or it would stand above everything
  const shapes = records(q, design, lay, raw, all), tall = Math.max(1, ...shapes.map(b => b.h)) * sub.scale, up = Math.max(1, e / q.f), h = await raise(design, sub, gr, { buildings: shapes, trees: [] }, { few, least, sc: { s: sub.scale, e: q.on === 'tour' ? Math.min(up, Math.max(0.45, lay.innerW * 0.062 / tall)) : up, soft: 1e9, near: true }, floor: base, cut: { K, skin, layer, roles: () => roles } }); let list = h.list.map(o => ({ ...o.mesh, role: o.role, base: o.base }));
  if (!list.length) return null;
  // the route and the edge of the map cut it off, as if with a saw
  const far = list.reduce((q, { pos: p }) => { for (let i = 0; i < p.length; i += 3) { q[0] = Math.min(q[0], p[i]); q[1] = Math.min(q[1], p[i + 1]); q[2] = Math.max(q[2], p[i]); q[3] = Math.max(q[3], p[i + 1]); } return q; }, box.slice());
  list = K.sync(() => { const room = K.section([lay.inner]).offset(-0.01, 'Miter', 2), away = K.section([rect(far[0] - 1, far[1] - 1, far[2] + 1, far[3] + 1)]).subtract(cut?.length ? room.subtract(K.section(cut)) : room); return away.isEmpty() ? list : list.flatMap(o => { const s = K.solid(o.pos, o.tri, o.deep || new Uint8Array(o.pos.length / 3)).subtract(away.extrude(sawHeight(o.pos)).translate([0, 0, -1])); return s.isEmpty() ? [] : [{ ...K.marked(s), role: o.role, base: o.base }]; }); });
  const meshes = list.map(sized); return meshes.length ? { ...q, meshes, floor: base, lo, top: Math.max(...meshes.map(o => o.to)) } : null;
}
