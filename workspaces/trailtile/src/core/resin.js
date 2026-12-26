// The map for a resin printer: all of it in one colour, down to the single windows, with pockets into which the coloured parts
// from an ordinary printer are glued. The 3D view and the files use exactly the same solids.
import { inlays, cutter } from './inlays.js';
import { house, tree, family, roofOf, roofUp } from './houses.js';
import { roomy } from './trees.js';
import { finned } from './teeth.js';
import { loadDetail, readDetail, housesFit } from './osm.js';
import { yard } from './yard.js';
import { heightAt, between, within } from './terrain.js';
import { plates as cutPlates, onPlates, rings } from './scene.js';
import { buildingScale, rise, joinTiny } from './city.js';
import { fill, cover } from './raster.js';
import { ringArea } from './geo.js';
import { bounds } from './layout.js';
import { glued } from './design.js';
import { join, joinMarked, volume } from './print.js';
import { holes as holesOf } from './back.js';
import { sawHeight } from './stand.js';

const TOP = 400, STREET = 0.12, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
/** The same "random" number for the same place, so a map never changes by itself. */
const luck = (i, j, k) => { const v = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };
/** Below this scale (mm per metre) houses are too small for more than their outline. */
const NEAR = 0.025;
/** The narrowest and the smallest coloured part worth printing with each nozzle. */
const PART = { standard: { slim: 0.85, small: 4, deep: 1 }, fine: { slim: 0.45, small: 2, deep: 0.9 } };

/** What one colour needs to be read is put on the ground itself: crowns on the woods, streams as furrows. It costs no triangles. */
export function roughen(design, lay, gr, reg) {
  const { G, Z } = gr; if (gr.flat || gr.H || design.style === 'city') return;
  const share = rs => { const a = new Float32Array(Z.length); for (const r of rs || []) { const k = ringArea(r) > 0 ? 1 : -1; cover(G.nx, G.ny, [r.map(p => [(p[0] - G.x0) / G.g + 0.5, (p[1] - G.y0) / G.g + 0.5])], (i, v) => { a[i] += k * v; }); } return a; };
  if (reg.forest?.length && !glued(design).includes('green')) {
    gr.bare = Z.slice(); const wood = share(reg.forest), p = Math.max(0.8, G.g * 3.2), add = new Float32Array(Z.length);
    for (let j = 0; j * p < G.ny * G.g; j++) for (let i = 0; i * p < G.nx * G.g; i++) {
      const x = (i + 0.5 + (luck(i, j, 1) - 0.5) * 0.7) * p / G.g, y = (j + 0.5 + (luck(i, j, 2) - 0.5) * 0.7) * p / G.g, r = p * (0.58 + 0.2 * luck(i, j, 3)) / G.g, h = p * (0.34 + 0.2 * luck(i, j, 4)), u = Math.round(x), v = Math.round(y);
      if (u < 0 || v < 0 || u >= G.nx || v >= G.ny || wood[v * G.nx + u] < 0.5) continue;
      for (let b = Math.max(0, Math.ceil(y - r)); b <= Math.min(G.ny - 1, y + r); b++) for (let a = Math.max(0, Math.ceil(x - r)); a <= Math.min(G.nx - 1, x + r); a++) { const d = ((a - x) ** 2 + (b - y) ** 2) / (r * r), o = b * G.nx + a; if (d < 1 && wood[o] > 0.2) add[o] = Math.max(add[o], h * Math.sqrt(1 - d)); }
    }
    for (let o = 0; o < Z.length; o++) Z[o] += add[o];
  }
  for (const [rs, by] of [[reg.stream, -0.26], [reg.road, 0.12]]) if (rs?.length) { const a = share(rs); for (let o = 0; o < Z.length; o++) if (a[o] > 0.02) Z[o] += by * Math.min(1, a[o] * 1.5); }
}

/** An outline of the map tiles as a record like those of osm.js. */
const plain = (b, i, s) => { const open = r => { const q = r.slice(); if (q.length > 3 && Math.hypot(q[0][0] - q.at(-1)[0], q[0][1] - q.at(-1)[1]) < 1e-4) q.pop(); return q; }; return { id: 't' + i, part: false, rings: b.rings.map((r, k) => { const q = open(r); return (ringArea(q) > 0) === !k ? q : q.reverse(); }), area: b.area, h: Math.max(2.5, b.h), min: 0, levels: 0, roof: { shape: b.flat || b.area / (s * s) > 1100 ? 'flat' : '', h: 0, dir: null, along: null }, kind: 'other', known: false }; };

/** Whether single houses are big enough on this map to be worth asking for, and not too many for the servers. */
export const wantsHouses = (design, lay) => design.style === 'city' && !!design.show.buildings && lay.scale >= NEAR && housesFit(lay.placement.world(lay.box));
/** Floors, roofs, towers and parts of all buildings on the map from OpenStreetMap, as they come, or null. */
export const askHouses = (lay, { signal, known, on = () => {} } = {}) => loadDetail(lay.placement.world(lay.box), { signal, known, onProgress: on });
/** The buildings and trees of a city, from that answer where there is one, else the plain outlines of the map. */
export function cityDetail(design, lay, reg, raw) {
  if (!design.show.buildings) return { buildings: [], trees: [], places: [], real: false };
  const simple = l => joinTiny(l, lay, lay.D).map((b, i) => plain(b, i, lay.scale));
  if (raw) {
    const r = readDetail(raw, lay); if (r.buildings.length >= (reg.buildings?.length || 0) * 0.4) {
      if (lay.D.rough) { const [a, b, c, d] = bounds(r.buildings.map(q => q.rings[0][0])); r.buildings.push(...simple((reg.buildings || []).filter(({ rings: [[[x, y]]] }) => x < a || y < b || x > c || y > d))); }      // the answer may be one for a smaller box, see `known` in osm.js
      return { places: [], ...r, real: true };
    }
  }
  return { buildings: simple(reg.buildings || []), trees: [], places: [], real: false };
}

/**
 * Raises every building once. Cutting them at the pockets comes later (see resinBody), so moving a name does not build the whole city again.
 * few: for phones, which have less memory. Returns {list: [{mesh, i, role}], who: which building stands on each spot, at: spot of a point, ...}
 * For a nozzle (near.js) and for buildings that stand out (stand.js) also: least: the smallest things worth printing, sc: the height scale, level: its own ground,
 * floor: where the walls start (z in mm, or worked out from the lowest ground), cut: {K, roles(record) -> [wall, roof], skin} to get walls and roofs apart.
 */
export async function raise(design, lay, gr, detail, { few = false, on = () => {}, pause = async () => {}, blocks = () => {}, least = null, sc = null, level = null, floor: start = null, cut = null } = {}) {
  const { G, Z } = gr, s = lay.scale, ground = level || ((x, y) => heightAt(G, Z, x, y)), all = detail.buildings.flatMap(b => finned(b, s, q => roofOf(q, { s }), (q, shape) => roofUp(q, shape, s))), [x0, y0, x1, y1] = lay.box; sc ||= { s, ...buildingScale(all, lay, design) }; const from = f => start === null ? f.lo - 0.3 : typeof start === 'function' ? start(f.lo) : start;
  const px = Math.max(few ? 0.08 : 0.045, lay.innerW / (few ? 1400 : 2600)), W = Math.ceil((x1 - x0) / px) + 2, H = Math.ceil((y1 - y0) / px) + 2, who = new Int32Array(W * H), to = r => r.map(p => [(p[0] - x0) / px, (p[1] - y0) / px]), at = (x, y) => { const i = Math.floor((x - x0) / px), j = Math.floor((y - y0) / px); return i < 0 || j < 0 || i >= W || j >= H ? -1 : j * W + i; };
  const foot = all.map(b => { let lo = 1e9, sum = 0; for (const p of b.rings[0]) { const z = ground(p[0], p[1]); lo = Math.min(lo, z); sum += z; } return { lo, mid: sum / b.rings[0].length, up: rise(b.h, b.area, sc, sc.near && b.part) }; });
  // on a slope the ground may reach over the eaves of a low house: then it is lifted out of it, and what is hardly a metre high lies under the ground
  if (sc.near) all.forEach((b, i) => { if (b.min >= 2 || b.kind === 'chimney') return; const f = foot[i], wall = f.mid + f.up - rise(b.roof?.h || 0, b.area, sc, b.part), hi = Math.max(...b.rings[0].map(p => ground(p[0], p[1]))) + 0.4 * s * sc.e; if (hi <= wall) return; if (b.h < 1.6 && !b.ruin) f.gone = true; else f.up += Math.min(hi - wall, f.up); });
  const tops = foot.map(f => f.mid + f.up);
  const order = all.map((_, i) => i).filter(i => !foot[i].gone).sort((a, b) => tops[a] - tops[b]); for (const i of order) fill(who, W, H, all[i].rings.map(to), i + 1);
  // a part that starts high up, like the crown of a tower, covers no wall below it: there counts what stands on the ground
  const sole = all.map((b, i) => b.min >= 2 ? foot[i].mid + b.min * foot[i].up / Math.max(0.1, b.h) : -1e9), low = sole.some(z => z > -1e9) ? new Int32Array(W * H) : null; if (low) for (const i of order) if (!(all[i].min >= 2)) fill(low, W, H, all[i].rings.map(to), i + 1);
  const open = i => (x, y, z) => { const o = at(x, y); if (o < 0 || !within(lay.inner, x, y)) return false; let w = who[o]; if (w && w !== i + 1 && z < sole[w - 1]) w = low[o]; return !w || w === i + 1 || z > tops[w - 1]; };
  // more windows than a computer (or an eye) can take in: then fewer and slightly bigger ones
  const M = { window: 0.12, pier: 0.12, deep: 0.1, rib: 0.15, tip: 0.2, ...least }, floor = 3.1 * s * sc.e, enough = least ? M.window * 2.2 : 0.2, most = few ? 25000 : 90000; let guess = 0; if (floor >= enough) for (const b of all) { let per = 0; for (const r of b.rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) per += Math.hypot(r[i][0] - r[j][0], r[i][1] - r[j][1]); guess += per / Math.max(M.window + M.pier + 0.02, 3 * s) * Math.max(1, (b.h - b.min) / 3.1) * 0.55; }
  const k = Math.max(1, Math.sqrt(guess / most)), min = { ...M, window: M.window * k, pier: M.pier * k }, list = []; let windows = 0, solid = 0, count = 0, fresh = []; const put = (mesh, i, role, base) => { list.push({ mesh, i, role, base }); fresh.push({ role: role || 'resin', mesh }); }, show = () => { if (fresh.length) blocks([...new Set(fresh.map(q => q.role))].map(role => ({ role, ...join(fresh.filter(q => q.role === role).map(q => q.mesh)) }))); fresh = []; };
  // a low flat thing in a castle or below a palace is a terrace or a yard of stone, and so is the platform of a tower there
  const main = new Map(); for (const b of all) if (b.fort) main.set(b.of, Math.max(main.get(b.of) || 0, b.h)); const paved = b => !!b.fort && (b.kind === 'tower' || b.min > 2 || b.h <= 8 && (b.fort === 'castle' || main.get(b.of) > 2 * b.h)) && roofOf(b, { s }) === 'flat';
  family(all); const rich = all.length < (few ? 130 : 320), over = new Float32Array(all.length);      // frames, cornices and tiles, where they are big enough to be printed; over: how far a roof reaches beyond the walls
  for (let i = 0; i < all.length; i++) {
    const b = all[i], f = foot[i]; if (f.gone || b.area < (least ? M.rib * M.rib * 1.2 : 0.03)) continue; const base = from(f);
    const roles = cut && (b.ruin || paved(b) ? cut.roles(b).slice(0, 1) : cut.roles(b)), apart = roles?.length > 1, m = house(b, { s, close: rich, ...(apart && rich ? { K: cut.K, split: s >= 3 * M.rib ? 'quick' : 'flat' } : {}), e: f.up / (Math.max(0.1, b.h) * s), ground, floor: base, windows: floor >= enough, min, open: open(i) });
    if (!m) continue; count++; windows += m.windows || 0; solid += b.area * f.up; const mesh = { pos: m.pos, tri: m.tri, deep: m.deep }; let high = -1e9; if (s > 0.12) over[i] = reach([m], boxOf(b.rings[0]));
    // close up the gables and everything of stone keep the colour of the wall, and at every size the wall round a flat roof does
    if (m.split) { for (const q of m.split.wall) put(q, i, roles[0], base); for (const q of m.split.roof) put(q, i, m.roof === 'flat' ? 'flat' : roles[1], null); } else { if (apart) for (let q = 2; q < m.pos.length; q += 3) if (m.pos[q] > high) high = m.pos[q];
    if (!apart || m.eaves >= high - 0.01) put(mesh, i, roles?.[0], base); else {      // battlements belong to the wall
      // the wall ends where the roof begins: a level cut, so that a printer changes the colour between two layers
      const top = f.mid + f.up, plain = m.roof === 'flat', eaves = plain ? Math.min(top, m.eaves ?? top) - cut.skin : m.eaves ?? top - (b.roof.h || Math.min(4, b.h * 0.35)) * f.up / Math.max(0.1, b.h), z = Math.floor(Math.max(f.mid + 0.3, Math.min(top - cut.skin * 0.5, eaves)) / cut.layer + 0.02) * cut.layer;      // never above the eaves, or a low roof gets a rim in the colour of the wall
      cut.K.sync(() => { const [hi, lo] = cut.K.solid(m.pos, m.tri, m.deep).splitByPlane([0, 0, 1], z); if (!lo.isEmpty()) put(cut.K.marked(lo), i, roles[0], base); if (!hi.isEmpty()) put(cut.K.marked(hi), i, plain ? 'flat' : roles[1], null); });
    } }
    if (count % 60 === 0) { on(i / all.length); await pause(); } if (fresh.length >= 400) show();
  }
  show(); return { list, all, who, tops, over, px, W, H, to, at, few, box: lay.box, windows, solid, floor, e: sc.e, count };
}

/** A map of regions on the raster of the houses, with a quick answer to "is any of it inside this box?" */
function spots(homes, rs) {
  const { W, H, to, px } = homes, [x0, y0] = homes.box, on = new Uint8Array(W * H), sum = new Uint32Array((W + 1) * (H + 1)); fill(on, W, H, rs.map(to));
  for (let y = 0; y < H; y++) { let r = 0; for (let x = 0; x < W; x++) { r += on[y * W + x]; sum[(y + 1) * (W + 1) + x + 1] = sum[y * (W + 1) + x + 1] + r; } }
  return { on, any: ([a, b, c, d], more = 1) => { const i = clamp(Math.floor((a - x0) / px) - more, 0, W), j = clamp(Math.floor((b - y0) / px) - more, 0, H), k = clamp(Math.ceil((c - x0) / px) + more, 0, W), l = clamp(Math.ceil((d - y0) / px) + more, 0, H); return sum[l * (W + 1) + k] - sum[j * (W + 1) + k] - sum[l * (W + 1) + i] + sum[j * (W + 1) + i] > 0; } };
}
const boxOf = r => { const q = [1e9, 1e9, -1e9, -1e9]; for (const [x, y] of r) { if (x < q[0]) q[0] = x; if (y < q[1]) q[1] = y; if (x > q[2]) q[2] = x; if (y > q[3]) q[3] = y; } return q; };
/** How far meshes reach beyond a box, in mm: the eaves and cornices of a house beyond its outline. */
const reach = (meshes, [a, b, c, d]) => { let m = 0; for (const { pos: p } of meshes) for (let i = 0; i < p.length; i += 3) m = Math.max(m, a - p[i], p[i] - c, b - p[i + 1], p[i + 1] - d); return m; };
/** The shadow of a building that stands out when the sun is right above it: its outline with all eaves, as rings. sole: only of what is lower than z, like buttresses and steps. */
const shadow = (K, q, z = null) => { const m = join(q.meshes); let s = K.solid(m.pos, m.tri); if (z !== null) s = s.trimByPlane([0, 0, -1], -z); return s.isEmpty() ? q.foot : rings(K.CrossSection.union(K.section(q.foot), s.project()).simplify(0.01)); };
const shade = (K, q) => q.shade ||= shadow(K, q), sole = (K, q, ground) => q.sole ||= shadow(K, q, q.foot.flat().reduce((z, p) => Math.max(z, ground(p[0], p[1])), q.floor) + 0.5);
const square = ([a, b, c, d], m = 0) => [[a - m, b - m], [c + m, b - m], [c + m, d + m], [a - m, d + m]];

/** The raised houses without those that stand out or are left out. without: numbers of whole buildings. */
export const left = (homes, without) => !without?.length ? homes.list : (own => homes.list.filter(o => !own.has(homes.all[o.i].of ?? homes.all[o.i].id)))(new Set(without));
/** Everything beyond the edge of the map, as far out as any house reaches. */
export const beyond = (K, lay, homes, window) => { const [x0, y0, x1, y1] = lay.box; let m = 9; for (const b of homes.all) for (const [x, y] of b.rings[0]) m = Math.max(m, x0 - x + 9, y0 - y + 9, x - x1 + 9, y - y1 + 9); return K.section([square(lay.box, m)]).subtract(window); };
/** Houses that stand on a pocket or on the edge of the map are cut off there, as if with a saw. Many are done at once, square by square, which saves most of the time. */
export function sawn(K, homes, cut, lay) {
  const { W, H, px, list, all } = homes, [x0, y0, x1, y1] = lay.box, hole = spots(homes, rings(cut)), stay = [], jobs = new Map(), T = 9; let gone = 0;
  for (const { mesh, i, role, base } of list) {
    mesh.role = role; mesh.i = i; mesh.base = base; const far = homes.over?.[i] || 0, b = far > 0.05 ? boxOf(square(boxOf(all[i].rings[0]), far)) : boxOf(all[i].rings[0]), out = b[0] < x0 || b[1] < y0 || b[2] > x1 || b[3] > y1; if (!out && !hole.any(b)) { stay.push(mesh); continue; }
    // how much of its ground is gone, counted on a small raster of its own
    const g = Math.max(px, Math.max(b[2] - b[0], b[3] - b[1]) / 90), w = Math.ceil((b[2] - b[0]) / g) + 1, h = Math.ceil((b[3] - b[1]) / g) + 1, m = new Uint8Array(w * h); fill(m, w, h, all[i].rings.map(r => r.map(p => [(p[0] - b[0]) / g, (p[1] - b[1]) / g]))); let own = 0, lost = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x]) { own++; const u = Math.floor((b[0] + (x + 0.5) * g - x0) / px), v = Math.floor((b[1] + (y + 0.5) * g - y0) / px); if (u < 0 || v < 0 || u >= W || v >= H || hole.on[v * W + u]) lost++; }
    if (!lost && !out && !(far > 0.05 && K.section(all[i].rings).offset(far, 'Miter', 2).intersect(cut).area() > 0.004)) { stay.push(mesh); continue; } const left = (own - lost) / Math.max(1, own); if (left < 0.12 || left * all[i].area < 0.05) { gone++; continue; }
    const k = (role ? role + i : '') + (Math.max(b[2] - b[0], b[3] - b[1]) > T ? 'big' + i : Math.floor((b[0] + b[2]) / 2 / T) + ' ' + Math.floor((b[1] + b[3]) / 2 / T)); if (!jobs.has(k)) jobs.set(k, { box: b.slice(), list: [], role, i, base }); const j = jobs.get(k); j.list.push(mesh); for (const n of [0, 1]) { j.box[n] = Math.min(j.box[n], b[n]); j.box[n + 2] = Math.max(j.box[n + 2], b[n + 2]); }
  }
  for (const { box, list: l, ...own } of jobs.values()) {
    const near = cut.intersect(K.section([square(box, 0.3)])), all3 = joinMarked(l), m = K.solid(all3.pos, all3.tri, all3.deep).subtract(near.extrude(sawHeight(all3.pos)).translate([0, 0, -1]));
    for (const q of m.isEmpty() ? [] : m.decompose()) if (q.volume() > 0.004) stay.push({ ...K.marked(q), ...own }); else gone++;
  }
  return { meshes: stay, gone, hole };
}

/** The biggest pieces only: nobody wants to glue in a hundred crumbs. The rest stays in the resin. */
const worth = (cs, small, most) => { if (cs.isEmpty()) return small; const a = cs.decompose().map(c => c.area()).sort((p, q) => q - p); return a.length > most ? Math.max(small, a[most - 1]) : small; };

/**
 * The finished resin map: {body: [{role, kind, pos, tri}], parts: [{role, n, pos, tri, floor, top}], pockets, from, ...}. All shells of the body are closed; they overlap where they meet.
 * b: what the builder made so far; homes: from raise(), or null for a map without buildings
 */
export function resinBody(K, design, b, homes, detail, on = () => {}) {
  const { lay, lv, land, names } = b, { gr, reg, tin } = land, { G, Z } = gr, city = design.style === 'city', gap = design.resin.gap, from = lay.style === 'none' ? 0 : lv.rim - lv.sink, ground = (x, y) => heightAt(G, Z, x, y), glue = glued(design), F = PART[lay.F.id];
  return K.sync(() => {
    const S = rs => K.section(rs || []), none = S([]), window = S([lay.inner]), grow = (c, d) => c.isEmpty() ? c : c.offset(d, 'Round', 2, 16), less = (a, c) => a.isEmpty() || c.isEmpty() ? a : a.subtract(c), prism = (cs, a, c) => cs.extrude(c - a).translate([0, 0, a]);
    const stack = gr.H ? cutPlates(K, gr, window) : null;
    /** A region from `down` below the ground to `up` above it; down = null: from the very bottom, up = null: far above everything. */
    const sheet = (cs, down, up) => { if (cs.isEmpty()) return null; const foot = z => down === null ? from : Math.max(from, z - down); if (stack) return onPlates(K, stack, cs, foot, up, TOP); let m = cs.extrude(1); if (!gr.flat) m = m.refineToLength(city ? 1.2 : Math.max(0.35, G.g)); return m.warpBatch((v, n) => { for (let i = 0; i < n; i++) { const o = i * 3, z = ground(v[o], v[o + 1]); v[o + 2] = v[o + 2] > 0.5 ? (up === null ? TOP : z + up) : foot(z); } }); };

    // 1. the coloured parts, the most important first: signs, the run, water, parks
    on('Fitting the coloured parts', 0.1);
    const stands = b.stands || [], coloured = stands.filter(q => q.color), feet = S(stands.flatMap(q => q.foot)), signs = names.items.filter(i => i.plate), loose = glue.includes('names') ? signs : [], plates = S(signs.map(i => i.plate)), eaves = S(stands.flatMap(q => shade(K, q))), free = less(less(less(window, grow(plates, gap * 2 + 0.4)), grow(feet, gap * 2 + 0.4)), grow(eaves, gap + 0.12)), wood = city ? 'green' : 'forest', own = r => glue.includes(r === wood ? 'green' : r), run = reg.run || reg.route, line = S(own('route') ? reg.run && reg.border : reg.route);      // line: what of the route and of a country's border is raised in the resin itself
    const soft = [...(own('water') ? reg.water || [] : []), ...(city && own('green') ? reg.green || [] : [])], wet0 = homes && soft.length ? spots(homes, soft) : null, wide = wet0 ? homes.all.filter(h => h.area > 1.6 && wet0.any(boxOf(h.rings[0]), 8)).flatMap(h => h.rings) : [], big = wide.length ? K.CrossSection.nonZero(wide).offset(gap + Math.max(0.15, Math.min(0.8, homes.over.reduce((a, v) => Math.max(a, v), 0)) + 0.12), 'Miter', 2) : none;
    const want = [['route', run, lv.route], ['water', reg.water, -0.3, 14], [wood, city ? reg.green : reg.forest, 0, 36]].filter(w => own(w[0]) && w[1]?.length).map(([role, rs, up, most]) => {
      let c = S(rs).intersect(free); if (role !== 'route') c = less(less(c, big), S(reg.deck)); if (role === wood && reg.water?.length) c = less(c, S(reg.water)); if (role !== 'route') c = less(c, grow(line, 0.3)); return { role, rings: rings(c), up, ...F, ...(role === 'route' ? { slim: Math.min(F.slim, reg.routeWidth * 0.9), deep: lv.route + 0.8 } : {}), small: most ? worth(c.offset(-F.slim / 2, 'Miter', 2).offset(F.slim / 2, 'Miter', 2), F.small, most) : F.small };
    });
    const made = inlays(K, want, { gap, under: 0.1, ground: gr.bare ? (x, y) => heightAt(G, gr.bare, x, y) : ground, lowest: lv.dig, inside: [lay.inner], keep: [], wall: city ? 0.35 : 0.8, grid: city ? 0.8 : 0.6, flat: !!gr.flat });
    const pockets = made.pockets.concat(loose.map(i => ({ rings: rings(grow(S([i.plate]), gap)), floor: Math.max(lv.dig - 0.1, i.parts[0].from - 0.1) })), coloured.map(q => ({ rings: rings(grow(S(sole(K, q, ground)), gap)), floor: Math.max(lv.dig - 0.1, q.floor - 0.1) }))), holes = pockets.length ? K.CrossSection.union(pockets.map(p => S(p.rings))) : none;
    const parts = made.parts.concat(loose.flatMap(i => i.parts.filter(p => !p.ink).map(p => { const lo = p.onSign || Math.max(lv.dig, p.from); return { role: p.role, sign: i.id, floor: lo, top: p.to, ...K.mesh(prism(S(p.rings), lo, p.to)) }; }))); let last = Math.max(0, ...made.parts.map(p => p.n || 0));
    for (const q of coloured) { const m = join(q.meshes); parts.push({ role: 'mark', stand: q.id, n: ++last, floor: q.floor, top: q.top, rings: sole(K, q, ground), box: q.box, area: q.foot.reduce((s, r) => s + ringArea(r), 0), pos: m.pos, tri: m.tri }); }

    // 2. the ground with everything that has the colour of the resin
    on('Building the ground', 0.3);
    const wet = S(own('water') ? made.left.water : reg.water), out = [], shells = [], bore = lay.style === 'none' ? holesOf(K, { ...lay, back: design.back }, lv, b.back) : null, deepest = bore?.boundingBox().max[2] ?? -1; const add = m => { if (!m || m.isEmpty()) return; if (bore && m.boundingBox().min[2] < deepest) m = m.subtract(bore); if (!m.isEmpty()) shells.push(K.mesh(m)); };
    if (city) {
      // Streets, water and plots stand side by side, each from the bottom up to its own height, and a pocket is a lower block between them. Nothing has to be cut in three dimensions, which would take long.
      const rail = less(S(reg.rail), wet), street = less(less(S(reg.road), wet), rail), path = less(less(less(S(reg.walk), wet), rail), street), dry = less(window, holes); for (const [c, up] of [[less(less(less(less(window, wet), street), rail), path), 0], [grow(street, 0.03), -STREET], [grow(path, 0.02), -STREET / 2], [grow(rail, 0.02), -STREET / 2], [grow(wet, 0.03), -lv.water], [S(reg.deck), 0], [line, lv.route]]) add(sheet(c.intersect(dry).simplify(0.008), null, up)?.simplify(0.003));
      let lower = none; for (const p of pockets.slice().sort((a, c) => a.floor - c.floor)) { const c = less(S(p.rings), lower); if (c.isEmpty()) continue; lower = lower.isEmpty() ? c : lower.add(c); add(prism(c.add(less(grow(c, 0.04), holes)).intersect(window), from, p.floor)); }
    } else {
      const solids = []; if (stack) solids.push(K.Manifold.union(stack.map((p, k) => { const z = k ? stack[k - 1].z - 0.1 : from; return prism(p.all, z, p.z); }))); else { const g = between(tin, from, i => tin.z[i]); solids.push(K.solid(g.verts, g.tris)); }
      if (stack && reg.forest?.length && !own('forest')) solids.push(sheet(S(reg.forest).intersect(window), 0.3, 0.16)); if (!line.isEmpty()) solids.push(sheet(line, 0.5, lv.route)); let body = solids.length > 1 ? K.Manifold.union(solids.filter(Boolean)) : solids[0];
      // water is cut a little wider than the map, so that no two walls lie in one plane
      on('Cutting the pockets', 0.45); const cuts = [sheet(grow(wet, 0.05), lv.water, null), stack && reg.stream?.length ? sheet(grow(S(reg.stream), 0.03), 0.2, null) : null, pockets.length ? cutter(K, pockets, TOP) : null].filter(Boolean); if (cuts.length) body = body.subtract(cuts.length > 1 ? K.Manifold.union(cuts) : cuts[0]);
      const cap = gr.top + 3; if (body.boundingBox().max[2] > cap) body = body.trimByPlane([0, 0, -1], -cap); const q = body.simplify(0.006); add(q.isEmpty() ? body : q);
    }
    const base = join(shells); out.push({ role: 'resin', kind: 'ground', ...base });
    const letters = names.items.flatMap(i => (loose.includes(i) ? i.parts.filter(p => p.ink) : i.parts).map(p => [p, p.onSign || holes.isEmpty() ? S(p.rings) : less(S(p.rings), holes)]).filter(q => !q[1].isEmpty()).map(([p, c]) => K.mesh(prism(c, p.onSign ? p.onSign - 0.1 : Math.max(from + 0.4, p.from), p.to)))); if (letters.length) out.push({ role: 'resin', kind: 'letters', ...join(letters) });

    // 3. houses and trees keep clear of the pockets and end where the map ends
    let gone = 0, trees = 0; if (homes) {
      on('Setting the houses', 0.6); const { W, H, to, at, who, px } = homes, [x0, y0, x1, y1] = lay.box, clear = [grow(holes, 0.1), ...coloured.map(q => grow(S(shade(K, q)), gap)), grow(line, 0.1), ...(loose.length < signs.length ? [grow(plates, 0.1)] : []), S(stands.filter(q => !q.color).flatMap(q => q.foot))].filter(c => !c.isEmpty());
      const cut = K.CrossSection.union([...clear, beyond(K, lay, homes, window)]), s = sawn(K, { ...homes, list: left(homes, b.without) }, cut, lay), hole = s.hole.on; gone = s.gone; if (s.meshes.length) out.push({ role: 'resin', kind: 'houses', ...joinMarked(s.meshes) });
      on('Planting the trees', 0.85); const k = lay.scale, list = detail.trees.slice(), most = homes.few ? 2500 : 9000;
      if (design.show.forest !== false) { const park = S(own('green') ? made.left.green : reg.green), step = Math.max(0.42, 9 * k); if (!park.isEmpty()) { const lawn = new Uint8Array(W * H); fill(lawn, W, H, rings(park).map(to)); for (let j = 0; j * step < y1 - y0; j++) for (let i = 0; i * step < x1 - x0; i++) { const x = x0 + (i + 0.5 + (luck(i, j, 5) - 0.5) * 0.8) * step, y = y0 + (j + 0.5 + (luck(i, j, 6) - 0.5) * 0.8) * step, o = at(x, y); if (o >= 0 && lawn[o] && luck(i, j, 7) > 0.3) list.push({ x, y, h: 7 + 7 * luck(i, j, 8), r: 2.6 + 1.6 * luck(i, j, 9), needle: luck(i, j, 10) > 0.85 }); } } }
      /** Whether a crown would hang into a pocket or over the edge: a corner can reach into a big one between any few points on its rim. */
      const hangs = (x, y, r) => { if (x - r < x0 || y - r < y0 || x + r > x1 || y + r > y1) return true; if (!s.hole.any([x - r, y - r, x + r, y + r], 0)) return false; const [[u, v]] = to([[x, y]]), n = r / px; for (let j = Math.max(0, Math.floor(v - n)); j <= Math.min(H - 1, v + n); j++) for (let i = Math.max(0, Math.floor(u - n)); i <= Math.min(W - 1, u + n); i++) if (hole[j * W + i] && Math.hypot(i + 0.5 - u, j + 0.5 - v) < n) return true; return false; };
      const crowns = [], stand = []; for (const t of list) { const r = Math.max(0.16, t.r * k), o = at(t.x, t.y); if (o >= 0 && !who[o] && !hole[o] && !hangs(t.x, t.y, r * 1.05)) stand.push({ ...t, r }); }
      for (const t of roomy(stand, 0.16, most)) {
        const { r } = t;
        const m = tree({ ...t, r: r / k, h: Math.max(t.h, 0.3 / (k * homes.e)) }, { s: k, e: Math.min(1.3, homes.e), ground, floor: ground(t.x, t.y) - 0.2 }); if (m) crowns.push(m);
      }
      trees = crowns.length; if (trees) out.push({ role: 'resin', kind: 'trees', ...join(crowns) });
    }
    if (homes && b.yard) { const more = yard(K, b.yard, { s: lay.scale, e: homes.e, level: ground, homes: left(homes, b.without).map(o => homes.all[o.i]), least: { rib: 0.2, tip: 0.3, layer: lay.D.layer }, resin: true, inside: rings(window.offset(-0.02, 'Miter', 2)), free: [grow(holes, 0.1), grow(line, 0.1), ...(loose.length < signs.length ? [grow(plates, 0.1)] : []), S(stands.flatMap(q => [...q.foot, ...(q.clear || [])])), ...coloured.map(q => grow(S(shade(K, q)), gap))].flatMap(c => rings(c)), floor: lo => lo - 0.3 }); if (more.length) out.push({ role: 'resin', kind: 'yard', ...join(more) }); }
    const plainOnes = stands.filter(q => !q.color).flatMap(q => q.meshes); if (plainOnes.length) out.push({ role: 'resin', kind: 'houses', ...joinMarked(plainOnes) });
    on('Checking the solids', 0.95); let high = 0; for (const m of out) for (let i = 2; i < m.pos.length; i += 3) if (m.pos[i] > high) high = m.pos[i];
    return { body: out, parts, pockets, from, high, ml: out.reduce((s, m) => s + volume(m), 0) / 1000, houses: homes ? homes.count - gone + stands.length : stands.length, windows: homes?.windows || 0, trees, real: !!detail?.real, floor: homes?.floor || 0 };
  });
}
