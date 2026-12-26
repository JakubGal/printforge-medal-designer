// Houses from Overture Maps, the second source of osm.js: for when no OpenStreetMap server answers, and for wide maps. It is one big file with the map tiles of
// the whole world (PMTiles) on a plain file server, and a map reads only the few small pieces of it that it needs: the head, a page of the directory, its tiles.
// Most of the buildings come from OpenStreetMap and keep their numbers. Some, and many heights, were seen by computers on pictures from the air.
// Corners are only exact to about 0.4 m, and there are no trees, no streets, no addresses and no links to Wikidata.
import { readTile } from './mvt.js';
import { lonToX, latToY, xToLon, yToLat, ringArea } from './geo.js';

/** The list of releases, and the file of one. A release is only kept for two months, so the newest one has to be looked up. */
const LIST = 'https://stac.overturemaps.org/catalog.json', FILE = release => `https://tiles.overturemaps.org/${release}/buildings.pmtiles`;
/** More tiles than this are no map of single houses. And so many of the last ones are remembered. */
const MOST = 48, KEPT = 16;

/** Runs six jobs at a time. */
async function few(list, job) { let i = 0; await Promise.all(Array.from({ length: 6 }, async () => { while (i < list.length) await job(list[i++]); })); }
const fail = v => { throw Object.assign(new Error(v), { final: v < 500 }); };
/** A piece of a file, never the whole one: it has 180 GB. */
async function part(url, at, n, signal) {
  for (let again = false; ; again = true) try {
    const r = await fetch(url, { headers: { Range: `bytes=${at}-${at + n - 1}` }, signal: AbortSignal.any([AbortSignal.timeout(20000), ...(signal ? [signal] : [])]) });
    if (r.status !== 206) { r.body?.cancel().catch(() => {}); fail(r.status); } return new Uint8Array(await r.arrayBuffer());
  } catch (e) { if (again || e.final || signal?.aborted) throw e; }
}
const unzip = async b => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
/** A page of the directory: numbers of tiles, how many in a row are the same (0: this is not a tile but another page), sizes and places in the file. */
function page(b) {
  let p = 0; const next = () => { let v = 0, m = 1, c; do { c = b[p++]; v += (c & 127) * m; m *= 128; } while (c & 128); return v; }, n = next(), col = () => new Float64Array(n).map(next), id = col(), run = col(), size = col(), at = col();
  for (let i = 0; i < n; i++) { if (i) id[i] += id[i - 1]; at[i] = at[i] || !i ? at[i] - 1 : at[i - 1] + size[i - 1]; } return { id, run, size, at };
}
/** The number of a tile: first come all the wider zooms, then a curve that keeps neighbours together (Hilbert). */
function numberOf(z, x, y) {
  let d = (4 ** z - 1) / 3; for (let s = 2 ** z / 2; s >= 1; s /= 2) { const right = x & s ? 1 : 0, low = y & s ? 1 : 0; d += s * s * (3 * right ^ low); x &= s - 1; y &= s - 1; if (!low) { if (right) { x = s - 1 - x; y = s - 1 - y; } [x, y] = [y, x]; } } return d;
}

let file = null; const tiles = new Map();
/** The newest file: its address, its zoom, and the first page of its directory. */
const newest = () => file ||= (async () => {
  const j = await (await fetch(LIST, { signal: AbortSignal.timeout(15000) })).json(), old = (j.links || []).map(l => /\/(\d{4}-\d\d-\d\d\.\d+)\//.exec(l.href)?.[1]).filter(Boolean).sort().reverse(); let error;
  for (const v of [...new Set([j.latest, ...old])].filter(Boolean).slice(0, 2)) try {
    const url = FILE(v), b = await part(url, 0, 16384), d = new DataView(b.buffer), n = at => Number(d.getBigUint64(at, true)); if (b[0] !== 80 || b[7] !== 3 || b[97] !== 2 || b[98] !== 2) fail(3);      // PMTiles 3, everything packed with gzip
    return { url, release: v, z: b[101], first: page(await unzip(b.subarray(n(8), n(8) + n(16)))), more: n(40), data: n(56), pages: new Map() };
  } catch (e) { error = e; }
  throw error || fail(1);
})().catch(e => { file = null; throw e; });
/** The houses of one tile, or an empty list where there are none. */
async function load(f, x, y, signal) {
  const id = numberOf(f.z, x, y); let p = f.first; for (let deep = 0; deep < 4; deep++) {
    let a = 0, b = p.id.length; while (a < b) { const m = a + b >> 1; if (p.id[m] <= id) a = m + 1; else b = m; } const i = a - 1; if (i < 0) return [];
    if (p.run[i]) { if (id >= p.id[i] + p.run[i]) return []; const l = readTile(await unzip(await part(f.url, f.data + p.at[i], p.size[i], signal)), ['building', 'building_part']); return Object.entries(l).flatMap(([layer, { extent, features }]) => features.filter(q => q.type === 3 && !q.props.is_underground).map(q => one(q, layer !== 'building', extent, x, y))); }
    const at = f.more + p.at[i]; if (!f.pages.has(at)) { f.pages.set(at, part(f.url, at, p.size[i]).then(unzip).then(page)); if (f.pages.size > 12) f.pages.delete(f.pages.keys().next().value); } p = await f.pages.get(at);
  }
  return [];
}

/** Words of OpenStreetMap for what Overture only knows roughly. */
const ROUGHLY = { education: 'school', medical: 'hospital', agricultural: 'barn', entertainment: 'commercial', military: 'yes' };
const TAGS = { min_height: 'min_height', num_floors: 'building:levels', num_floors_underground: 'building:levels:underground', min_floor: 'building:min_level', roof_shape: 'roof:shape', roof_height: 'roof:height', roof_direction: 'roof:direction', roof_orientation: 'roof:orientation', facade_material: 'building:material', level: 'layer' };
/** One house of a tile: its key, its number and tags as in OpenStreetMap, and its outlines [[outer, ...holes], ...] in steps of the whole world. edge: the tile has cut it off. */
function one({ props: p, parts }, isPart, extent, x, y) {
  const from = JSON.parse(p.sources || '[]'), osm = /^([wr])(\d+)/.exec(from.find(s => !s.property && s.dataset === 'OpenStreetMap')?.record_id || ''), tags = isPart ? { 'building:part': 'yes' } : { building: p.class || ROUGHLY[p.subtype] || p.subtype || 'yes' };
  for (const [k, to] of Object.entries(TAGS)) if (p[k] !== undefined && p[k] !== null) tags[to] = String(p[k]);
  if (p.height > 0 && !(p.num_floors > 0 && from.some(s => /height/.test(s.property) && s.dataset !== 'OpenStreetMap'))) tags.height = String(Math.round(p.height * 100) / 100);      // seen from the air a high house is often too low: there the floors know better
  if (p.names) { const n = JSON.parse(p.names); if (n.primary) tags.name = n.primary; for (const [k, v] of Object.entries(n.common || {})) tags['name:' + k] = v; }
  const first = Math.sign(ringArea(parts[0])), shapes = []; let edge = false, box = [Infinity, Infinity, -Infinity, -Infinity], lo = Infinity, hi = -Infinity; for (const r of parts) { for (const q of r) for (const v of q) { if (v < lo) lo = v; if (v > hi) hi = v; } const l = r.map(([u, v]) => [x * extent + u, y * extent + v]); if (Math.sign(ringArea(r)) === first) shapes.push([l]); else shapes.at(-1).push(l); for (const [u, v] of l) box = [Math.min(box[0], u), Math.min(box[1], v), Math.max(box[2], u), Math.max(box[3], v)]; }
  return { key: p.id + isPart, type: osm ? osm[1] === 'w' ? 'way' : 'relation' : 'overture', id: osm ? +osm[2] : p.id, tags, shapes, box, lo, hi, extent };
}

/** One house out of the pieces that several tiles have of it. join: union of shapes, `regions` of osm.js. */
function whole(list, join) {
  const free = list.find(q => q.lo > q.cut[0] && q.hi < q.cut[1]); if (free || list.length < 2) return (free || list[0]).shapes;
  const all = join(list.flatMap(q => q.shapes.map(s => [s[0]])), list.flatMap(q => q.shapes.flatMap(s => s.slice(1).map(r => [r]))), 0.01); if (!all) return list[0].shapes;
  // where a tile ends every wall got a new corner, rounded like all the others: those go again
  const real = new Set(list.flatMap(q => q.shapes.flat(2).filter(p => [0, 1].every(k => { const v = p[k] - q.tile[k] * q.extent; return v > q.cut[0] && v < q.cut[1]; })).map(String)));
  return all.map(s => s.map(r => { const n = r.length, l = r.filter((p, i) => { if (real.has(String(p))) return true; const a = r[(i + n - 1) % n], b = r[(i + 1) % n], d = Math.hypot(b[0] - a[0], b[1] - a[1]); return !d || Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / d > 1.2; }); return l.length > 2 ? l : r; }));
}

/**
 * All buildings that touch some boxes [south, west, north, east], in the form of a raw answer of osm.js: {elements, from: 'overture', release}, or null when that does not work.
 * A building that OpenStreetMap does not have gets the type 'overture', so its number begins with an o.
 */
export async function loadOverture(boxes, { join, signal, onProgress = () => {} }) {
  try {
    const f = await newest(), n = 2 ** f.z, wide = boxes.map(([s, w, n, e]) => [lonToX(w), latToY(n), lonToX(e), latToY(s)]), got = new Map(), want = new Map(), here = new Map();
    const need = (x, y) => { const k = `${f.release}/${x}/${y}`; if (!got.has(k)) want.set(k, [x, y]); }; for (const [a, b, c, d] of wide) for (let x = Math.floor(a * n); x <= Math.floor(c * n); x++) for (let y = Math.floor(b * n); y <= Math.floor(d * n); y++) { need(x, y); if (want.size > MOST) return null; }
    for (let round = 0; round < 3 && want.size; round++) {
      const list = [...want], all = got.size + list.length; want.clear();
      await few(list, async ([k, [x, y]]) => {
        let l = tiles.get(k); if (l) tiles.delete(k); else l = await load(f, x, y, signal); tiles.set(k, l); if (tiles.size > KEPT) tiles.delete(tiles.keys().next().value);
        // how far a tile goes on beyond its edge is seen from its own houses
        let lo = 0, hi = 0; for (const q of l) { lo = Math.min(lo, q.lo); hi = Math.max(hi, q.hi); } got.set(k, { l, tile: [x, y], cut: [lo < 0 ? lo : -Infinity, hi > (l[0]?.extent || 0) ? hi : Infinity] }); onProgress(Math.min(0.95, got.size / all));
      });
      here.clear(); for (const { l } of got.values()) for (const { key, box: [a, b, c, d], extent } of l) { const e = extent * n; if (wide.some(w => a / e <= w[2] && c / e >= w[0] && b / e <= w[3] && d / e >= w[1])) here.set(key, []); } for (const { l, tile, cut } of got.values()) for (const q of l) here.get(q.key)?.push({ ...q, tile, cut });
      // a house that leaves the tiles of the map goes on in the next one
      for (const l of here.values()) for (const { box: [a, b, c, d], extent: e, lo, hi, cut } of l) if (lo <= cut[0] || hi >= cut[1]) for (const [u, v] of [[a, b], [c, b], [a, d], [c, d]]) need(Math.floor(u / e), Math.floor(v / e));
    }
    const at = e => p => ({ lat: Math.round(yToLat(p[1] / e) * 1e7) / 1e7, lon: Math.round(xToLon(p[0] / e) * 1e7) / 1e7 }), elements = [];
    for (const l of here.values()) { const { type, id, tags, extent } = l[0], line = r => { const g = r.map(at(extent * n)); g.push(g[0]); return g; }, s = whole(l, join); if (s.length === 1 && s[0].length === 1) elements.push({ type, id, tags, geometry: line(s[0][0]) }); else elements.push({ type, id, tags, members: s.flatMap(([o, ...h]) => [{ type: 'way', role: 'outer', geometry: line(o) }, ...h.map(r => ({ type: 'way', role: 'inner', geometry: line(r) }))]) }); }
    return { elements, from: 'overture', release: f.release };
  } catch (e) { if (signal?.aborted) throw e; file = null; return null; }
}
