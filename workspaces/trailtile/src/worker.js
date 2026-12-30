// Runs the engine off the main thread. One job at a time; a newer design replaces a waiting one.
import { kernel } from './core/kernel.js';
import { decodeImage } from './core/images.js';
import { lean } from './core/data.js';
import { Whole, joined } from './core/whole.js';
import { hold } from './core/tiles.js';
import { ROLE_IDS, clean, colorsOf, onOne, painted } from './core/design.js';
import { colourPlan, usedRoles } from './core/picture.js';
import { estimate, savings, tileOf } from './core/estimate.js';
import { makeFile } from './core/files.js';
import { pieces } from './core/pieces.js';
import { heightsAlong, guessStyle } from './core/guess.js';
import { unpackRoute } from './core/route.js';
import { findInMap } from './core/find.js';
import { makeCrew } from './crew.js';
import { speaker } from './lang/words.js';
import { CREASE, edges, shore, soft } from './ui/normals.js';
import { CONFIG } from '../config.js';

const readAsset = async path => { const r = await fetch(new URL('../' + path, import.meta.url)); if (!r.ok) throw new Error('A file of this site is missing: ' + path); return new Uint8Array(await r.arrayBuffer()); };
let K = null, builder = null, running = null, sent = new Map(), town, laid, last = null, artist = null;

async function start(paintSize, few = false) { if (!builder) { if (few) lean(); K = await kernel(readAsset); builder = new Whole({ K, readAsset, decodeImage, fine: true, paintSize, few, crew: makeCrew(async () => K) }); } return builder; }

// meshes get the directions of their corners here, so that the page stays free; what is made for the page alone moves over without a copy
let made = [];
const round = (m, crease = CREASE.plain) => { const q = soft(m, crease); made.push(q.pos.buffer, q.nor.buffer, q.tri.buffer); return q; }, all = (l, crease) => l.map(m => round(m, crease)), lined = p => { p.edges = edges(p); delete p.own; made.push(p.data.buffer, p.edges.buffer); return p; };
const WATER = ROLE_IDS.indexOf('water') + 1, ground = v => ({ tin: v.tin, paint: lined(shore(v.paint, WATER)), walls: all(v.walls), banks: v.banks && round(v.banks), waterDrop: v.waterDrop, share: v.share, grid: { ...v.gr.G, h: undefined, Z: v.gr.Z }, top: v.gr.top, ex: v.gr.ex, bands: v.gr.bands, lo: v.gr.lo, hi: v.gr.hi });
/** Moves the parts of a tile, which were just made for the page, to their place in the picture. */
function placed(v, [x, y]) {
  const shift = p => { for (let i = 0; i < p.length; i += 3) { p[i] += x; p[i + 1] += y; } }, go = q => { if (!q || typeof q !== 'object' || ArrayBuffer.isView(q)) return; if (q.pos) shift(q.pos); else for (const k of Array.isArray(q) ? q.keys() : ['meshes', 'body', 'parts', 'walls', 'banks']) go(q[k]); }; go(v);
  if (v?.tin) { const t = v.tin; v.tin = { ...t, x: t.x.map(p => p + x), y: t.y.map(p => p + y) }; made.push(v.tin.x.buffer, v.tin.y.buffer); } return v;
}
const view = {
  // one picture of the colours and one of the heights for all tiles that are there: with. all: a first look at several of them at once, see overview.js
  land: (v, t) => {
    if (!t) return ground(v); const s = t.sheet(builder.env.few ? 2048 : 4094), here = { ...s, with: t.with }; made.push(s.grid.Z.buffer); if (!v.all) { const g = ground({ ...v, paint: s.paint }); return { ...g, ...here, paint: g.paint }; }
    return { ...here, paint: lined(shore(s.paint, WATER)), waterDrop: v.all[0].land.waterDrop, all: v.all.map(({ id, at, land: { tin, walls } }) => placed({ id, tin, walls: all(walls), banks: null }, at)) };
  },
  blocks: v => all(v, CREASE.houses),
  buildings: v => v && { meshes: all(v.meshes, CREASE.houses), scale: v.scale, count: v.count, top: v.top, windows: v.windows, near: v.near },
  // z and low: the highest and the lowest line of its letters, without the mark on the summit, which stands far above them
  names: v => ({ items: v.items.map(({ parts, ...i }) => { const l = parts.filter(p => !p.stay && (p.onSign || p.ink)), t = (l.length ? l : parts).map(p => p.to); return { ...i, z: Math.max(...t), low: Math.min(...t) }; }), meshes: v.meshes.map(l => all(l)), list: v.list, suggested: v.suggested, count: v.count, short: v.short }),
  route: v => v && round(v),
  frame: v => ({ meshes: all(v.meshes), texts: v.texts, warnings: v.warnings, better: v.better, missing: v.missing, other: v.other }),
  back: v => ({ meshes: all(v.meshes), tooLong: v.tooLong, missing: v.missing, credit: !!v.credit }),
  // letters and signs are drawn from the names, so they can be dragged
  resin: v => v && { body: v.body.filter(m => m.kind !== 'letters').map(m => round(m, CREASE[m.kind])), parts: v.parts.filter(p => p.sign === undefined).map(({ role, n, pos, tri, floor, top }) => round({ role, n, pos, tri, floor, top })), houses: v.houses, windows: v.windows, trees: v.trees, real: v.real, floor: v.floor, high: v.high, ml: v.ml },
};

/**
 * What the page throws away by itself as soon as new land is there (see setLand in ui/viewer.js and part in ui/change.js) has to be sent again, also when it is the same as before. Otherwise it is missing when somebody
 * takes a change back while its map is still being made: the houses, when the land became a town or is none any more, and of several tiles what does not lie in the new picture yet. all: a first look at these tiles at once.
 */
function cleared({ share, all }, t) {
  const L = sent.get('layout'), other = town !== (town = !share.low && !share.mid), moved = laid !== (laid = JSON.stringify([L.turn, L.scale, L.center, L.box, L.levels.low]));
  for (const k of [...sent.keys()]) { const [name, of] = k.split(' '); if (name === 'buildings' && other || all && /^(names|places)$/.test(k) || of && (all ? all.some(q => q.id === of) : !t.with.includes(of) || name === 'resin' && of === t.id || /^(route|buildings)$/.test(name) && moved)) sent.delete(k); }
}

/** Paints maps. It is only there once somebody asks for it. */
const painter = async () => new (await import('./core/atelier.js')).Atelier();
/** What a painting depends on, apart from the map itself. */
const kindOf = d => JSON.stringify([d.paint.kind, d.paint.level, d.paint.swap, d.paint.base, d.routeWidth, onOne(d) ? 0 : colorsOf(d)]);
const loose = p => [...new Set([p.ground.data, p.heads, p.pts, p.walls?.list, ...p.layers.flatMap(l => [l.want, l.fill?.pos, l.fill?.tint, l.fill?.way])].filter(Boolean).map(q => q.buffer))];

async function build({ id, design, paintSize, few, again, hand }) {
  side = null; const b = await start(paintSize, few), d = clean(design), stop = new AbortController(); running = { id, stop };
  const emit = (name, v, t) => {
    if (stop.signal.aborted) return; const own = t && !v?.all ? ' ' + t.id : '', k = name + own; if (name === 'blocks') sent.delete('buildings' + own); else { if (sent.get(k) === v && v !== undefined) return; sent.set(k, v); }
    if (name === 'layout') for (const q of [...sent.keys()]) if (!own && / /.test(q) !== !!v.tiles && !/^(layout|frame|back|names|places)$/.test(q)) sent.delete(q);      // from one piece to several, or back: the page has thrown the others away
    made = []; const value = (view[name] || (q => q))(v, t); if (name === 'land') cleared(value, t); if (t) placed(value, t.at); postMessage({ id, part: name, value, tile: t?.id }, [...new Set(made)]); made = [];
  };
  const ready = (r, later = false) => { const plan = colourPlan(d, r); postMessage({ id, done: true, later, rough: !!r.late, used: usedRoles(r), estimate: Object.fromEntries(['standard', 'fine', 'resin'].map(k => [k, estimate(d, r, CONFIG, k)])), savings: savings(d, r, CONFIG), colours: plan.groups.length, credits: r.credits, measured: r.measured, real: r.real, coarse: r.coarse }); };
  // the painting comes last. Is it the same as before, on the same map, it is not sent again
  const brush = async r => {
    if (stop.signal.aborted) return; last = { r, few }; if (!painted(d) && !hand) { if (sent.get('paint')) { sent.delete('paint'); postMessage({ id, part: 'paint', value: null }); } return; }
    const key = kindOf(d), was = sent.get('paint'), P = artist ||= await painter(), see = P.see(r, few); if (was?.key === key && was.see === see && (was.own || !hand && !d.paint.own.length)) return; const own = hand || d.paint.own.length > 0, p = P.paint(d, r, { few, own }); sent.set('paint', { key, see, own }); postMessage({ id, part: 'paint', value: p }, loose(p));
  };
  const r = await b.build(d, { emit, again, sketch: true, signal: stop.signal, first: r => ready(r, true), progress: (text, f, q) => postMessage({ id, progress: text, value: f, ...q }) });      // later: the map is there, real 3D models are still on their way
  await brush(r); ready(r);
}

const buffers = (v, out = new Set()) => { if (ArrayBuffer.isView(v)) out.add(v.buffer); else if (v && typeof v === 'object') for (const q of Object.values(v)) buffers(q, out); return out; };
let side = null, idle;      // the builder of very small pictures: what two looks have in common is made once. It goes when nobody has needed it for a while
/** The same map in the other level of detail, for the two pictures side by side. Built on its own and then forgotten. rough: see the env of a Builder. */
async function other({ id, design, paintSize, one = false, rough = 0 }) {
  await start(paintSize); clearTimeout(idle); made = []; const d = clean(design), stop = new AbortController(), parts = {}; running = { id, stop, extra: true }; if (one && d.tiles.length > 1) { hold(d); d.tiles = [[0, 0]]; }
  const own = rough && side?.env.rough === rough ? side : new Whole({ ...builder.env, paintSize, rough }); own.real = builder.real; if (rough) side = own; const put = (n, v) => { if (n !== 'blocks') parts[n] = (view[n] || (q => q))(v); }, r = await own.build(d, { signal: stop.signal, progress: (t, f) => postMessage({ id, progress: t, value: f }), emit: (n, v, t) => { if (!t) put(n, v); } });
  if (r.tiles) { const j = joined(r); for (const [n, k] of [['land', 'land'], ['route', 'route'], ['buildings', 'city'], ['resin', 'resin']]) put(n, j[k]); }      // drawn like a single piece
  if (painted(d) && !rough) parts.paint = (await painter()).paint(d, r, { few: true });
  postMessage({ id, parts, used: usedRoles(r), estimate: rough ? null : estimate(d, r, CONFIG, d.detail) }, [...(rough ? new Set(made) : buffers(parts))]); made = []; if (rough) idle = setTimeout(() => { side = null; }, 20000);
}

/** words: the language of the page, for the names of the parts in the file. */
async function make({ id, design, what, title, tile, words = 'en' }) {
  const voice = { ...speaker(words === 'en' ? null : await import(`./lang/${words}.js`)), lang: words }, b = await start(1800), d = clean(design), r = await b.build(d, { progress: (t, f, q) => postMessage({ id, progress: t, value: f * 0.4, ...q }) });
  // the ZIP of several tiles goes over to the page piece by piece
  const put = u => { const v = u.byteLength < u.buffer.byteLength ? u.slice() : u; postMessage({ id, chunk: v }, [v.buffer]); }, grams = {}, file = await makeFile(K, title ? { ...d, title } : d, r, what, (t2, f, q) => postMessage({ id, progress: t2, value: 0.4 + f * 0.55, ...q }), voice, { tile, put, grams }); postMessage({ id, file, grams, used: usedRoles(r) }, file ? [file.buffer] : []);
}

/** The solids of the print file, for the view "As printed". */
async function solid({ id, design, tile }) {
  const b = await start(1800), d = clean(design), r = await b.build(d, { progress: (t, f, q) => postMessage({ id, progress: t, value: f * 0.4, ...q }) }), q = tileOf(d, r, tile), print = pieces(K, q.d, q.b, (t, f) => postMessage({ id, progress: t, value: 0.4 + f * 0.6 })), at = q.at || [0, 0], plan = painted(d) ? (artist ||= await painter()).paint(d, r, { few: last?.few }) : null;
  if (plan) print.paint = { plan, mine: [print.mid[0] + at[0], print.mid[1] + at[1]] }; const move = [...buffers({ ...print, paint: null })]; postMessage({ id, print }, plan ? [...move, ...loose(plan)] : move);
}

/** Heights of a new route, and the style that suits it. */
async function look({ id, design, style: wanted = true }) {
  const env = { decodeImage, fine: true }, d = clean(design), lines = unpackRoute(d.route), need = lines.length && (!d.route.ele || d.route.climb == null);
  const heights = need ? heightsAlong(lines, env) : null, [h, style] = await Promise.all([heights?.catch(() => null), wanted ? guessStyle(d, env, undefined, heights).catch(() => null) : null]); postMessage({ id, style, climb: h?.climb ?? null, ele: h?.ele ?? null });
}

/** The map on the screen with another painting. brief: only how long that takes and which paints. */
async function paint({ id, design, brief, hand }) { if (!last) throw Object.assign(new Error('stopped'), { name: 'AbortError' }); const p = (artist ||= await painter()).paint(clean(design), last.r, { few: last.few, brief, own: hand }); postMessage({ id, plan: p }, brief ? [] : loose(p)); }

const queue = []; let working = false;
async function next() {
  if (working) return; working = true;
  while (queue.length) {
    const job = queue.shift();
    try { await ({ make, other, paint, pieces: solid }[job.type] || build)(job); }
    catch (e) { if (e.name !== 'AbortError') { console.error(e); sent = new Map(); postMessage({ id: job.id, error: say(e), broken: broken(e) }); } else postMessage({ id: job.id, stopped: true }); }
    running = null;
  }
  working = false;
}
/** Whether the geometry library is of no use any more after this. */
const broken = e => e instanceof WebAssembly.RuntimeError || e instanceof RangeError || /out of memory|allocat|^Aborted\(/i.test(e.message);
const say = e => /fetch|network|timed out|TimeoutError|answered \d/i.test(e.name + ' ' + e.message) ? 'The map data could not be loaded. Check your connection and try again.' : broken(e) ? 'This map needs more memory than is free here. Close other tabs, or make the piece smaller or less detailed.' : e.message || 'Something went wrong.';
onmessage = e => {
  const m = e.data;
  if (m.type === 'forget') { running?.stop.abort(); sent = new Map(); if (builder?.one) builder.one.sketched = ''; return; }
  if (m.type === 'find') { Promise.resolve(builder ? builder.find((lay, tiles) => findInMap(m.q, lay, tiles, { lang: m.lang, own: m.words })) : []).then(found => postMessage({ id: m.id, found }), () => postMessage({ id: m.id, found: [] })); return; }
  if (m.type === 'look') { look(m).catch(err => postMessage({ id: m.id, error: say(err) })); return; }
  if (m.type === 'pick' || m.type === 'models') { (async () => postMessage({ id: m.id, ...(builder ? await builder[m.type](m) : { place: null, found: [], more: [] }) }))().catch(err => postMessage({ id: m.id, error: say(err) })); return; }
  if (m.type === 'build' || running?.extra) running?.stop.abort();
  if (m.type === 'build') for (let i = queue.length - 1; i >= 0; i--) if (!/make|pieces/.test(queue[i].type)) { const [q] = queue.splice(i, 1); if (/other|paint/.test(q.type)) postMessage({ id: q.id, stopped: true }); }
  queue.push(m); next();
};
