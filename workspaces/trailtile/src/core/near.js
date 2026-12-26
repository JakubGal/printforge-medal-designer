// The city close up for a nozzle: every house on its own with its roof, walls and roofs in two colours, and what lies on the ground around it.
// Wider maps are made of whole blocks instead, see city.js.
import { sawn, beyond, left } from './resin.js';
import { rings } from './scene.js';
import { joinMeshes, buildingScale, rise, flatRoofs } from './city.js';
import { heightAt } from './terrain.js';
import { sized, holds } from './stand.js';
import * as osm from './osm.js';
import { loadSurface, measure } from './surface.js';
import { yard } from './yard.js';
import { NOZZLE } from './houses.js';
import { fill } from './raster.js';

/** The smallest things worth printing on a house, in mm: for a nozzle a window needs room for a line on both sides. */
export const LEAST = NOZZLE;
/** How raise() in resin.js has to build for a nozzle: from below the ground up, with the roof cut off for its own colour. */
export const forNozzle = (K, D, lv, roles = ['wall', 'roof']) => { const layer = D.layer, skin = Math.max(2, Math.round(0.36 / layer)) * layer; return { least: LEAST[D.id], floor: lo => lo - lv.skin - lv.water - 0.3, cut: { K, skin, layer, roles: () => roles } }; };

/** Heights from the air or from the land survey for this map, or null where nobody publishes them. */
export const askHeights = (lay, { signal, known } = {}) => loadSurface(lay.placement.world(lay.box), { step: Math.min(4, Math.max(0.5, 0.3 / lay.scale)), signal, known, limit: 9000 });
/** A slim tower that nobody has drawn, see crown.js, gets as thick as a printer needs it, but no more than half as thick again. */
function stout(list, lay) {
  const least = lay.D.id === 'resin' ? 0.7 : 3.6 * NOZZLE[lay.D.id].rib; for (const b of list) if (b.made && !b.stout) { const w = Math.sqrt(b.area), k = Math.min(1.5, least / w); if (k <= 1) continue; const r = b.rings[0], x = r.reduce((v, p) => v + p[0], 0) / r.length, y = r.reduce((v, p) => v + p[1], 0) / r.length; b.rings = [r.map(p => [x + (p[0] - x) * k, y + (p[1] - y) * k])]; b.area *= k * k; b.stout = true; }
}
/** Gives the houses of a map their measured heights and roofs. A house that is high in front and low behind becomes two. detail.measured: {n, credit} when it worked. */
export function measured(detail, seen, lay) {
  stout(detail.buildings, lay); if (!seen || !detail.real) return detail; const r = measure(detail.buildings, seen, { toLngLat: (x, y) => lay.placement.toLonLat(x, y), groundAt: null, flat: flatRoofs(lay.center) }); if (!r?.n) return detail; stout(detail.buildings, lay);
  const high = new Map(); for (const b of detail.buildings) if (b.measured) { const k = b.of ?? b.id; high.set(k, Math.max(high.get(k) || 0, b.h)); } for (const p of detail.places || []) if (high.has(p.id)) p.h = high.get(p.id);
  detail.measured = { n: r.n, source: r.source, credit: r.credit }; return detail;
}
/** What lies on the ground of a close map, asked for once per answer. */
let lastGround = {}; export const groundOf = (raw, lay) => { if (lastGround.raw !== raw || lastGround.box !== lay.box) lastGround = { raw, box: lay.box, v: osm.readGround?.(raw, lay, { least: lay.D.parts ? 0.12 : lay.D.patch * 0.9 }) || null }; return lastGround.v; };
/** How much of a spot is covered by houses, and how high they stand there above the ground: (box) -> {share, high, lost}. lost: how much of the buildings people know would go, 1 for a whole one that everybody knows. */
export function builtUp(design, lay, gr, list, places = []) {
  const sc = { s: lay.scale, ...buildingScale(list, lay, design) }, tops = list.map(b => rise(b.h, b.area, sc, b.part) + heightAt(gr.G, gr.Z, ...b.rings[0][0])), px = Math.max(0.35, lay.innerW / 500), [x0, y0, x1, y1] = lay.box, W = Math.ceil((x1 - x0) / px) + 1, H = Math.ceil((y1 - y0) / px) + 1, id = new Int32Array(W * H); list.forEach((b, i) => fill(id, W, H, b.rings.map(r => r.map(p => [(p[0] - x0) / px, (p[1] - y0) / px])), i + 1));
  const known = places.filter(p => p.fame > 0.12 && p.ring?.length).map(p => { const f = p.ring.flat(), q = [Math.min(...f.map(v => v[0])), Math.min(...f.map(v => v[1])), Math.max(...f.map(v => v[0])), Math.max(...f.map(v => v[1]))], in9 = []; for (let j = 0; j < 9; j++) for (let i = 0; i < 9; i++) { const x = q[0] + (q[2] - q[0]) * (i + 0.5) / 9, y = q[1] + (q[3] - q[1]) * (j + 0.5) / 9; if (holds(p.ring, x, y)) in9.push([x, y]); } return { fame: Math.min(1, p.fame), at: in9 }; }).filter(p => p.at.length);
  return ([a, b, c, d]) => { let n = 0, on = 0, high = 0, lost = 0; for (const p of known) { let k = 0; for (const [x, y] of p.at) if (x > a && x < c && y > b && y < d) k++; lost += p.fame * k / p.at.length; } for (let j = Math.max(0, Math.floor((b - y0) / px)); j <= Math.min(H - 1, (d - y0) / px); j++) for (let i = Math.max(0, Math.floor((a - x0) / px)); i <= Math.min(W - 1, (c - x0) / px); i++) { n++; const k = id[j * W + i]; if (k) { on++; high = Math.max(high, tops[k - 1]); } } return { share: n ? on / n : 0, high, lost }; };
}

/** The houses of a close map, cut where the route, a name plate, a building that stands out or the edge of the map is, and what else stands on the ground: ground from groundOf, trees from readDetail. */
export function nearCity(K, { lay, lv, land, names, stands, without, ground, trees }, homes) {
  const D = lay.D, reg = land.reg, list = left(homes, without), { G, Z } = land.gr;
  return K.sync(() => {
    const plates = names.items.filter(i => i.plate).map(i => i.plate), feet = stands.flatMap(q => q.foot);
    // a little inside the edge, so that no two walls lie in one plane
    const own = [...(reg.route?.length ? [K.section(reg.route).offset(D.id === 'fine' ? 0.2 : 0.3, 'Round', 2, 12)] : []), ...(plates.length ? [K.section(plates)] : []), ...(feet.length ? [K.section(feet).offset(0.02, 'Miter', 2)] : [])], cut = K.CrossSection.union([beyond(K, lay, homes, K.section([lay.inner]).offset(-0.01, 'Miter', 2)), ...own]);
    const solids = sawn(K, { ...homes, list }, cut, lay).meshes.map(({ deep, i, ...m }) => sized(m)), floor = K.CrossSection.nonZero(list.flatMap(o => homes.all[o.i].rings)).subtract(cut);
    const things = !ground ? [] : yard(K, ground, { s: lay.scale, e: homes.e, level: (x, y) => heightAt(G, Z, x, y), trees: trees || [], homes: list.map(o => homes.all[o.i]), least: { ...LEAST[D.id], layer: D.layer }, inside: rings(K.section([lay.inner]).offset(-0.02, 'Miter', 2)), free: [...own.flatMap(c => rings(c)), ...stands.flatMap(q => q.clear || [])], floor: forNozzle(K, D, lv).floor }).map(sized), all = [...solids, ...standSolids(stands), ...things], under = [...rings(floor), ...feet, ...things.flatMap(m => m.foot)];
    return { prisms: [], solids: all, meshes: joinMeshes([all]), under, top: Math.max(0, ...all.map(s => s.to)), scale: homes.e, count: new Set(list.map(o => homes.all[o.i].of ?? homes.all[o.i].id)).size + stands.length, windows: homes.windows, bins: 0, near: true };
  });
}

/** What the page has to know about the places of the map, see 'places' in builder.js: the picked ones, then the most famous, 60 at most. */
export function tellPlaces({ near, places, all, stands, silent = false }) {
  const said = new Map(all.map(q => [q.id, q])), up = new Map(stands.map(q => [q.id, q])), one = p => { const q = said.get(p.id), s = up.get(p.id); return { id: p.id, name: p.name || '', known: p.known ?? p.name ?? '', address: p.address || '', kind: p.kind, ...(p.ruin ? { ruin: true } : {}), fame: p.fame || 0, at: p.at, x: s ? p.x + s.dx : p.x, y: s ? p.y + s.dy : p.y, h: p.h, size: p.size, on: q?.on || '', big: s?.f || 1, model: s?.found || null, no: q && !s ? q.no || '' : '' }; };
  return { near, silent, list: [...all, ...places.filter(p => !said.has(p.id)).sort((a, b) => b.fame - a.fame)].slice(0, Math.max(60, all.length)).map(one) };
}
/** What stands at a point of the piece, or null: {id, name, kind, at, x, y, h, size, ring, address, levels, year, on, big, model}. A wide map has only blocks, so there the map service is asked; when it is silent, that is an error. */
export async function pickAt(known, lay, x, y) {
  const up = known.stands.find(q => holds(q.foot, x, y)), tell = (p, ring) => ({ ...tellPlaces({ ...known, places: [], all: known.all.some(q => q.id === p.id) ? known.all.filter(q => q.id === p.id) : [p] }).list[0], name: p.name || '', ring, address: p.address || '', levels: p.levels || 0, year: p.year || '', wikidata: p.wikidata || '' });
  if (up) return tell(up, up.foot[0]); if (known.near || known.detail?.real) { const p = osm.placeAt(known.detail, x, y); return p ? tell(p, p.ring[0]) : null; }
  const p = await osm.buildingAt(...lay.placement.toLonLat(x, y), { reach: Math.min(40, Math.max(3, 0.6 / lay.scale)), sure: true }); if (!p) return null; const [px, py] = lay.placement.toMm(...p.at), ring = (p.ringLL?.[0] || []).map(q => lay.placement.toMm(...q)); return tell({ ...p, x: px, y: py }, ring);
}
/** The solids of the buildings that stand out, for the view, the file and the estimate. */
export const standSolids = stands => stands.flatMap(q => q.meshes || []);
