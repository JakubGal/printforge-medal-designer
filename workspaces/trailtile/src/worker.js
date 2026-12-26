// Runs the engine off the main thread. One job at a time; a newer design replaces a waiting one.
import { kernel } from './core/kernel.js';
import { decodeImage } from './core/images.js';
import { Builder } from './core/builder.js';
import { clean } from './core/design.js';
import { colourPlan, usedRoles } from './core/picture.js';
import { estimate, savings } from './core/estimate.js';
import { makeFile } from './core/files.js';
import { pieces } from './core/pieces.js';
import { heightsAlong, guessStyle } from './core/guess.js';
import { unpackRoute } from './core/route.js';
import { findInMap } from './core/find.js';
import { makeCrew } from './crew.js';
import { speaker } from './lang/words.js';
import { CONFIG } from '../config.js';

const readAsset = async path => { const r = await fetch(new URL('../' + path, import.meta.url)); if (!r.ok) throw new Error('A file of this site is missing: ' + path); return new Uint8Array(await r.arrayBuffer()); };
let K = null, builder = null, running = null, sent = new Map();

async function start(paintSize, few = false) { if (!builder) { K = await kernel(readAsset); builder = new Builder({ K, readAsset, decodeImage, fine: true, paintSize, few, crew: makeCrew(async () => K) }); } return builder; }

const view = {
  land: v => ({ tin: v.tin, paint: v.paint, walls: v.walls, banks: v.banks, waterDrop: v.waterDrop, share: v.share, grid: { ...v.gr.G, h: undefined, Z: v.gr.Z }, top: v.gr.top, ex: v.gr.ex, bands: v.gr.bands, lo: v.gr.lo, hi: v.gr.hi }),
  buildings: v => v && { meshes: v.meshes, scale: v.scale, count: v.count, top: v.top, windows: v.windows, near: v.near },
  names: v => ({ items: v.items.map(({ parts, ...i }) => ({ ...i, z: Math.max(...parts.map(p => p.to)) })), meshes: v.meshes, list: v.list, suggested: v.suggested }),
  frame: v => ({ meshes: v.meshes, texts: v.texts, warnings: v.warnings, better: v.better }),
  back: v => ({ meshes: v.meshes, tooLong: v.tooLong }),
  // letters and signs are drawn from the names, so they can be dragged
  resin: v => v && { body: v.body.filter(m => m.kind !== 'letters'), parts: v.parts.filter(p => p.sign === undefined).map(({ role, n, pos, tri, floor, top }) => ({ role, n, pos, tri, floor, top })), houses: v.houses, windows: v.windows, trees: v.trees, real: v.real, floor: v.floor, high: v.high, ml: v.ml },
};

async function build({ id, design, paintSize, few, again }) {
  const b = await start(paintSize, few), d = clean(design), stop = new AbortController(); running = { id, stop };
  const emit = (name, v) => { if (stop.signal.aborted) return; if (name === 'blocks') { sent.delete('buildings'); postMessage({ id, part: name, value: v }); return; } if (sent.get(name) === v && v !== undefined) return; sent.set(name, v); postMessage({ id, part: name, value: (view[name] || (q => q))(v) }); };
  const ready = (r, later = false) => { const plan = colourPlan(d, r); postMessage({ id, done: true, later, used: usedRoles(r), estimate: Object.fromEntries(['standard', 'fine', 'resin'].map(k => [k, estimate(d, r, CONFIG, k)])), savings: savings(d, r, CONFIG), colours: plan.groups.length, credits: r.credits, measured: r.measured, real: r.real }); };
  ready(await b.build(d, { emit, again, signal: stop.signal, first: r => ready(r, true), progress: (text, f) => postMessage({ id, progress: text, value: f }) }));      // later: the map is there, real 3D models are still on their way
}

const buffers = (v, out = new Set()) => { if (ArrayBuffer.isView(v)) out.add(v.buffer); else if (v && typeof v === 'object') for (const q of Object.values(v)) buffers(q, out); return out; };
/** The same map in the other level of detail, for the two pictures side by side. Built on its own and then forgotten. */
async function other({ id, design, paintSize }) {
  await start(paintSize); const d = clean(design), stop = new AbortController(), parts = {}; running = { id, stop, extra: true };
  const one = new Builder({ ...builder.env, paintSize }); one.real = builder.real; const r = await one.build(d, { signal: stop.signal, emit: (n, v) => { if (n !== 'blocks') parts[n] = (view[n] || (q => q))(v); } });
  postMessage({ id, parts, estimate: estimate(d, r, CONFIG, d.detail) }, [...buffers(parts)]);
}

/** words: the language of the page, for the names of the parts in the file. */
async function make({ id, design, what, title, words = 'en' }) {
  const voice = speaker(words === 'en' ? null : await import(`./lang/${words}.js`)), b = await start(1800), d = clean(design), r = await b.build(d, { progress: (t, f) => postMessage({ id, progress: t, value: f * 0.4 }) });
  const file = await makeFile(K, title ? { ...d, title } : d, r, what, (t2, f) => postMessage({ id, progress: t2, value: 0.4 + f * 0.55 }), voice); postMessage({ id, file }, [file.buffer]);
}

/** The solids of the print file, for the view "As printed". */
async function solid({ id, design }) {
  const b = await start(1800), d = clean(design), r = await b.build(d, { progress: (t, f) => postMessage({ id, progress: t, value: f * 0.4 }) }), print = pieces(K, d, r, (t, f) => postMessage({ id, progress: t, value: 0.4 + f * 0.6 }));
  postMessage({ id, print }, [...buffers(print)]);
}

/** Heights of a new route, and the style that suits it. */
async function look({ id, design }) {
  const env = { decodeImage, fine: true }, d = clean(design), lines = unpackRoute(d.route), need = lines.length && (!d.route.ele || d.route.climb == null);
  const heights = need ? heightsAlong(lines, env) : null, [h, style] = await Promise.all([heights?.catch(() => null), guessStyle(d, env, undefined, heights).catch(() => null)]); postMessage({ id, style, climb: h?.climb ?? null, ele: h?.ele ?? null });
}

const queue = []; let working = false;
async function next() {
  if (working) return; working = true;
  while (queue.length) {
    const job = queue.shift();
    try { await ({ make, other, pieces: solid }[job.type] || build)(job); }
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
  if (m.type === 'forget') { sent = new Map(); return; }
  if (m.type === 'find') { const at = n => builder?.memo.get(n)?.v; postMessage({ id: m.id, found: at('area') ? findInMap(m.q, at('layout'), at('area').tiles, { lang: m.lang, own: m.words }) : [] }); return; }
  if (m.type === 'look') { look(m).catch(err => postMessage({ id: m.id, error: say(err) })); return; }
  if (m.type === 'pick' || m.type === 'models') { (async () => postMessage({ id: m.id, ...(builder ? await builder[m.type](m) : { place: null, found: [], more: [] }) }))().catch(err => postMessage({ id: m.id, error: say(err) })); return; }
  if (m.type === 'build' || running?.extra) running?.stop.abort();
  if (m.type === 'build') for (let i = queue.length - 1; i >= 0; i--) if (!/make|pieces/.test(queue[i].type)) { const [q] = queue.splice(i, 1); if (q.type === 'other') postMessage({ id: q.id, stopped: true }); }
  queue.push(m); next();
};
