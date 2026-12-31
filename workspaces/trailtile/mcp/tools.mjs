// The tools that Claude gets: make, change, look at and save maps, find places and trails. server.mjs offers them over MCP.
import { readFile, writeFile, mkdir, readdir, stat, unlink } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG } from '../config.js';
import { serve, MAPS } from '../scripts/serve.mjs';
import { kernel } from '../src/core/kernel.js';
import { platform, encodeJpeg, encodePng } from '../src/core/platform-node.js';
import { Whole, joined } from '../src/core/whole.js';
import { hold, tilesOf, wholeOf } from '../src/core/tiles.js';
import { within } from '../src/core/terrain.js';
import { clean, pack, unpack, spoolOf, DETAIL, SHAPES, STYLES } from '../src/core/design.js';
import { wordsNow, designFrom, findPlaces } from '../src/core/words.js';
import { runsIn, fmtTime, lineLength, unpackRoute } from '../src/core/route.js';
import { fromRuns, titleIdeas } from '../src/core/begin.js';
import { FLAGS } from '../src/core/flags.js';
import { heightsAlong, guessStyle } from '../src/core/guess.js';
import { lookUp, findTrails, trailsIn, trailInfo, pool } from '../src/core/data.js';
import { estimate, savings, printersFor } from '../src/core/estimate.js';
import { colourPlan, picture } from '../src/core/picture.js';
import { offered, painted, paintedText } from '../src/core/handmade.js';
import { handPrice, likelyHours, ownHours, workText } from '../src/core/effort.js';
import { heightAt } from '../src/core/scene.js';
import { busiest } from '../src/core/spot.js';
import { findInMap } from '../src/core/find.js';
import { fileName, makeFile, slug } from '../src/core/files.js';

offered.painting = !!CONFIG.painting;

// ------------------------------------------------------------------ the maps on this computer
const money = v => `${CONFIG.currency}${v}`, hours = h => h < 1 ? 'under 1 h' : `${Math.round(h)} h`, num = (v, n = 0) => (+v).toLocaleString('en-US', { maximumFractionDigits: n });
async function keep(d, id) {
  await mkdir(MAPS, { recursive: true }); id ||= `${slug(d.title).slice(0, 24).replace(/-$/, '')}-${Math.random().toString(36).slice(2, 5)}`; await writeFile(join(MAPS, id + '.json'), JSON.stringify({ d: pack(d), title: d.title, saved: new Date().toISOString() }));
  const old = (await newest()).slice(300); for (const f of old) await unlink(join(MAPS, f + '.json')).catch(() => {}); return id;
}
const newest = async () => { const all = await readdir(MAPS).catch(() => []), t = await Promise.all(all.filter(f => /^[a-z0-9-]+\.json$/.test(f)).map(async f => [f.slice(0, -5), (await stat(join(MAPS, f)).catch(() => null))?.mtimeMs || 0])); return t.sort((a, b) => b[1] - a[1]).map(e => e[0]); };
/** A map by its id, by a link that was copied from the page, or the newest one. */
async function open(map) {
  let s = String(map || '').trim(); const m = /#d=([\w-]+)/.exec(s); try { if (m) return { d: unpack(m[1]), id: null }; if (s.length > 80) return { d: unpack(s), id: null }; } catch { throw new Error('This link is incomplete. Copy it again with the Share button.'); }
  s = s.replace(/^.*\/m\//, '').toLowerCase(); if (!s) { [s] = await newest(); if (!s) throw new Error('There is no map yet. Make one with make_map.'); }
  if (!/^[a-z0-9-]+$/.test(s) || !existsSync(join(MAPS, s + '.json'))) throw new Error(`There is no map "${map}" on this computer. Maps here: ${(await newest()).slice(0, 8).join(', ') || 'none'}.`);
  return { d: unpack(JSON.parse(await readFile(join(MAPS, s + '.json'), 'utf8')).d), id: s };
}
let own = null;
/** The address where a map can be opened. If the site does not run on this computer yet, it is started. */
async function address() {
  if (own) return own.url; const first = +(process.env.TRAILTILE_PORT || 8321);
  for (let p = first; p < first + 10; p++) {
    try { own = await serve(p); own.server.unref(); return own.url; } catch { /* the port is taken, perhaps by this very site */ }
    try { const r = await fetch(`http://localhost:${p}/trailtile.json`, { signal: AbortSignal.timeout(800) }); if (r.ok && (await r.json()).maps) return `http://localhost:${p}/`; } catch { /* something else runs there */ }
  }
  return '';
}

// ------------------------------------------------------------------ building
let K = null, builder = null, rest = 0;
const env = { ...platform, paintSize: 1500 };
async function build(d, on = () => {}, signal) { K ||= await kernel(platform.readAsset); builder ||= new Whole({ K, ...env }); clearTimeout(rest); const r = await builder.build(d, { progress: on, signal }); rest = setTimeout(() => { builder = null; }, 240000); rest.unref(); return r; }      // what was built needs much memory: it goes when nobody asks for a while
/** The tile on which a point of the picture lies, and the point in its own mm. A single piece is its own tile. */
const tileAt = (r, p) => { const t = r.tiles?.find(q => within(q.b.lay.inner, p[0] - q.at[0], p[1] - q.at[1])) || r.tiles?.[0]; return t ? { t, b: t.b, p: [p[0] - t.at[0], p[1] - t.at[1]] } : { b: r, p }; };
/** The spot with the most detail, near the route. */
const spot = r => { const t = r.tiles?.find(q => q.b.route) || r.tiles?.[0], b = t ? t.b : r, p = busiest(b.lay, b.land.paint, b.lay.route.flat()); return t ? [p[0] + t.at[0], p[1] + t.at[1]] : p; };

/** Fills in what a new route does not say itself: heights, a fitting style, a name. */
async function finish(d, { style, on, signal, own: name = '' }) {
  const lines = unpackRoute(d.route); on('Measuring the climb', 0.1);
  const heights = lines.length && !d.route.ele ? heightsAlong(lines, env, signal) : null, [h, s] = await Promise.all([heights?.catch(() => null), style ? guessStyle(d, env, signal, heights).catch(() => null) : null]);
  if (h) { d.route.climb ??= h.climb; d.route.ele = h.ele; } if (s) d.style = s; let r = await build(clean(d), (t, f) => on(t, 0.2 + f * 0.7), signal);
  if (!d.title) { d.title = titleIdeas(d, r.names.list.filter(c => !c.own), name)[0] || ''; if (d.title) r = await build(clean(d), () => {}, signal); } return { d: clean(d), r };
}
const eye = { whole: { az: -12, tilt: 58 }, top: { az: 0, tilt: 89.9 }, side: { az: -18, tilt: 16 }, close: { az: -24, tilt: 44 } };
function look(d, r, view = 'whole', at = null, w = 960, h = 720) {
  const o = { ...eye[view], w, h }; if (view === 'close') { const p = at || spot(r), q = tileAt(r, p), f = q.b.lay.full; o.at = [p[0], p[1], heightAt(q.b.land.gr.G, q.b.land.gr.Z, ...q.p)]; o.zoom = Math.hypot(f[2] - f[0], (f[3] - f[1]) * 0.9) / 2 * 0.84 / 27; }
  return picture(d, joined(r), o);
}
const image = p => ({ type: 'image', mimeType: 'image/jpeg', data: encodeJpeg(p.w, p.h, p.rgb, 86).toString('base64') });
export const text = t => ({ type: 'text', text: t });

/** What it takes to paint a map by hand: { hours, price, said }, or null when nobody does. */
const work = d => { if (!painted(d)) return null; const h = (d.paint.kind ? likelyHours(d) : 0) + ownHours(d), as = (s, v = {}) => s.replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m); return { hours: h, price: handPrice(h, CONFIG), said: `${paintedText(d, as)}, about ${workText(h, { tx: as, number: v => num(v, 1) })} of work` }; };
/** What the map is still without because a server did not answer, in a sentence for Claude; '' when it is complete. */
const missing = r => { const what = r.real === false ? 'The houses on this map are only plain blocks, because the map server did not answer.' : r.real === 'partly' ? 'Trees, stairs and lawns are missing on this map, because the map server was busy.' : r.silent ? 'Buildings that should stand out are missing on this map, because the map server did not answer.' : ''; return what && `${what} Tell the person, and try again in a few minutes: change_map with this map and nothing else builds it anew.`; };
async function report(d, r, id, notes = []) {
  const url = await address(), plan = colourPlan(d, r), a = Object.fromEntries(Object.keys(DETAIL).map(k => [k, estimate(d, r, CONFIG, k)])), Rs = (r.tiles || [{ b: r }]).map(t => t.b.resin).filter(Boolean), R = Rs.length ? { houses: 0, windows: 0, floor: Rs[0].floor, n: 0 } : null, [x0, y0, x1, y1] = r.lay.full, many = tilesOf(d), all = wholeOf(d), km = r.lay.width / 1000 * (r.tiles ? all.w / (x1 - x0) : 1), on = r.names.items.filter(i => i.cap).map(i => i.name), rest = r.names.list.filter(c => !c.on && !on.includes(c.name)).slice(0, 14).map(c => c.name), rt = d.route, mi = d.units === 'mi';
  for (const q of Rs) { R.houses += q.houses; R.windows += q.windows; R.n += q.parts.length; }
  const P = work(d), extra = P?.price || 0, cost = k => `${k} (${DETAIL[k].resin ? 'one colour, with coloured parts to glue in' : `${DETAIL[k].nozzle} mm nozzle`}) about ${money(a[k].price + extra)}, ${hours(a[k].hours)}, ${a[k].ml ? `${num(a[k].ml)} ml of resin and ` : ''}${num(a[k].grams)} g`, less = savings(d, r, CONFIG).map(s => `${s.size ? `size ${s.size}` : s.roofs ? `roofs in the colour of the walls (colors: "roof:${s.set.colors.roof}, flat:${s.set.colors.flat}")` : `${s.colours} filaments`}: about ${money(s.price + (s.size && P ? work({ ...d, size: s.size }).price : extra))}, ${hours(s.hours)}`), warn = r.frame.warnings.map(w => w.slot === 'runs' ? 'Not all runs fit on the frame.' : w.short ? `"${w.text}" is written shorter on the frame, as "${w.short}".` : w.slot === 'facts' ? `No room on the frame for "${w.text}".` : `"${w.text}" was too long for the frame and was cut.`).concat(r.frame.better ? [r.frame.better.font ? `With the font "${r.frame.better.font}" everything fits.` : `At ${r.frame.better.size} mm everything fits.`] : []);
  return [`Map id: ${id}`, url ? `Link that opens it in 3D: ${url}m/${id}` : '', `Title: ${d.title || '(none)'}${d.subtitle ? `, ${d.subtitle}` : ''}`,
    rt ? `Route: ${num(mi ? rt.km / 1.609344 : rt.km, 1)} ${mi ? 'mi' : 'km'}${rt.climb != null ? `, ${num(mi ? rt.climb * 3.28084 : rt.climb)} ${mi ? 'ft' : 'm'} climb` : ''}${rt.seconds ? `, ${fmtTime(rt.seconds)}` : ''}${rt.date ? `, ${rt.date}${rt.until ? ` to ${rt.until}` : ''}` : ''}` : '', d.frame.flag && r.frame.flag ? `Flag: ${FLAGS[d.frame.flag][0]}` : '', d.frame.runs.length ? `Runs on the frame: ${d.frame.runs.map(q => q.filter(Boolean).join(' ')).join(' | ')}` : '',
    `${r.tiles ? `Picture: ${many.length} tiles (${many.map(t => t.name).sort().join(', ')}) side by side, together ${Math.round(all.w)} x ${Math.round(all.h)} mm, each printed on its own as a` : 'Piece:'} ${SHAPES[d.shape].label.toLowerCase()}${r.tiles ? ' of' : ','} ${Math.round(x1 - x0)} x ${Math.round(y1 - y0)} mm, ${STYLES[d.style].label.toLowerCase()} style, palette ${d.palette}${Object.keys(d.colors).length ? ' with own colours' : ''}, ${d.detail} detail, map ${num(km, 1)} km across`,
    d.message ? `On the back: "${d.message.replace(/\n/g, ' / ')}"${r.back.tooLong ? ' (too long for this size, so it was left out)' : ''}` : '', `Names on the map: ${on.join(', ') || 'none'}${r.names.short === 'room' ? ' (more have no room at this size)' : ''}`, rest.length ? `More names nearby: ${rest.join(', ')}` : '', R ? `In resin: the map in ${a.resin.pieces > 1 ? `${a.resin.pieces} pieces` : 'one piece'}${R.houses ? `, ${num(R.houses)} houses with ${num(R.windows)} windows${R.windows ? '' : ' (too small for windows; show at most ' + num(km * R.floor / 0.2, 1) + ' km)'}` : ''}. ${R.n} coloured parts to glue in, with ${d.resin.gap} mm of room.` : '', `Filaments${R ? ' for the frame and the glued-in parts' : ''} (${plan.groups.length}): ${plan.groups.map(g => `${g.name} ${g.color}`).join(', ')}`, P ? `Painted by hand after printing: ${P.said}. The picture shows only the print; the link shows it painted, and there Painting > Painting plan has the paints and every step.` : '', `Price and print time (estimate${P ? ', painting included in the price' : ''}): ${Object.keys(a).map(cost).join('; ')}`, less.length ? `Quicker and cheaper: ${less.join('; ')}` : '', printersFor(d, a[d.detail]), ...warn, ...notes, missing(r)].filter(Boolean).join('\n');
}

// ------------------------------------------------------------------ the tools
const kind = w => ({ ...(w.list ? { type: 'array', items: { type: 'string' } } : w.number ? { type: 'number' } : w.of ? { type: 'string', enum: w.of } : { type: 'string' }), description: w.say }), PROPS = Object.fromEntries(Object.entries(wordsNow()).map(([k, w]) => [k, kind(w)]));
const MAP = { map: { type: 'string', description: 'Id of the map from make_map, or a link the person copied with the Share button. Left out: the newest map.' } }, shape = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false }), home = p => resolve(String(p).replace(/^file:\/\/\/?/, m => process.platform === 'win32' ? '' : '/').replace(/^~(?=[\\/]|$)/, homedir()).replace(/^"(.*)"$/, '$1'));
const list = v => Array.isArray(v) ? v : v ? [v] : [];

export const TOOLS = {
  make_map: {
    title: 'Make a 3D map', note: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    say: 'Makes a new 3D-printable map. Give exactly one of: run_file (a recorded run on this computer), via (a route through places), trail (a marked hiking trail), line, or place (a map without a route). Everything else is optional and has good defaults. Returns a picture, a link that opens the map in 3D, the names on it, and price and print time.',
    input: shape({ run_file: { type: 'array', items: { type: 'string' }, description: 'Full paths of recorded runs on this computer: GPX, FIT, TCX, KML, GeoJSON or a zip. Several files of the same race become one map that lists every year. The files are read here and not sent anywhere.' }, ...PROPS }),
    async run({ run_file, ...q }, { on, signal }) {
      let start = null, name = ''; const files = list(run_file).map(home), ways = ['via', 'trail', 'line', 'place'].filter(k => q[k]?.length);
      if (files.length) { const runs = []; for (const f of files) { const b = await readFile(f).catch(() => { throw new Error(`The file ${f} could not be opened. Give the full path.`); }); try { runs.push(...runsIn(basename(f), b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))); } catch (e) { throw new Error(`${basename(f)}: ${e.message}`); } } const r = fromRuns(runs, q.format === 'comma'); name = r.title; start = { route: r.route, runs: r.runs, title: name.length < 22 ? name : '' }; }
      else if (!ways.length) throw new Error('Say what the map should show: run_file, via, trail, line or place.');
      const w = await designFrom(q, { start, signal, on: (t, f) => on(t, f * 0.2) }), { d, r } = await finish(w.design, { style: w.guess, own: name, signal, on: (t, f) => on(t, 0.2 + f * 0.7) }), id = await keep(d); on('Taking a picture', 0.95);
      return [text(await report(d, r, id, w.notes)), image(look(d, r))];
    },
  },
  change_map: {
    title: 'Change a map', note: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    say: 'Changes a map that exists. Give only what should be different; everything else stays, also what the person changed by hand if you pass the link they copied. An empty text or list takes something away again.', input: shape({ ...MAP, ...PROPS }),
    async run({ map, ...q }, { on, signal }) {
      const o = await open(map), w = await designFrom(q, { base: o.d, signal, on: (t, f) => on(t, f * 0.2) }), { d, r } = await finish(w.design, { style: false, signal, on: (t, f) => on(t, 0.2 + f * 0.7) }), id = await keep(d, o.id); on('Taking a picture', 0.95);
      return [text(await report(d, r, id, w.notes)), image(look(d, r))];
    },
  },
  show_map: {
    title: 'Look at a map', note: { readOnlyHint: true, openWorldHint: true }, say: 'Returns a picture of a map from another side. close shows about 5 cm of the print, compare shows the same spot in two levels of detail so the person can choose the nozzle.',
    input: shape({ ...MAP, view: { type: 'string', enum: ['whole', 'top', 'side', 'close', 'compare'], description: 'Default: whole' }, at: { type: 'string', description: 'For close and compare: a name on the map or "lat,lon". Left out: the spot with the most detail.' } }),
    async run({ map, view = 'whole', at }, { on, signal }) {
      const { d } = await open(map), r = await build(d, (t, f) => on(t, f * 0.6), signal); let p = null;
      if (at) { const c = /^\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*$/.exec(at), hit = c ? { lat: +c[1], lon: +c[2] } : r.names.list.find(n => n.name.toLowerCase() === at.trim().toLowerCase()) || (await builder.find((lay, tiles) => findInMap(at, lay, tiles)))[0]; const l = hit && (hit.lon !== undefined ? hit : r.names.items.find(n => n.id === hit.id)); p = l?.at || (l?.lon !== undefined ? r.lay.placement.toMm(l.lon, l.lat) : null); if (!p) throw new Error(`"${at}" is not on this map.`); }
      if (view !== 'compare') { on('Taking a picture', 0.8); return [image(look(d, r, at ? 'close' : view, p)), ...missing(r) ? [text(missing(r))] : []]; }
      const o = clean({ ...d, detail: d.detail === 'fine' ? 'standard' : 'fine' }), q = p || spot(r), ll = r.lay.placement.toLonLat(q[0], q[1]), first = look(d, r, 'close', q, 760, 520); on('Building the other detail level', 0.65);
      if (r.tiles && tileAt(r, q).t === r.tiles[0]) { hold(o); o.tiles = [[0, 0]]; }      // of several tiles the one with the spot is enough
      const s = await new Whole({ K, ...env }).build(o, { signal }), second = look(o, s, 'close', s.lay.placement.toMm(...ll), 760, 520), e = { [d.detail]: estimate(d, r, CONFIG, d.detail), [o.detail]: r.tiles ? estimate(d, r, CONFIG, o.detail) : estimate(o, s, CONFIG, o.detail) }, pic = { [d.detail]: first, [o.detail]: second };
      return Object.keys(DETAIL).filter(k => pic[k]).flatMap(k => [text(`${DETAIL[k].label} detail, ${DETAIL[k].resin ? 'one colour with glued-in parts' : `${DETAIL[k].nozzle} mm nozzle`}: about ${money(e[k].price + (work(d)?.price || 0))}, ${hours(e[k].hours)}, ${num(e[k].grams)} g`), image(pic[k])]);
    },
  },
  save_map: {
    title: 'Save a file', note: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }, say: 'Saves a map as a file on this computer: 3mf (all colours in one file, for Bambu Studio, OrcaSlicer or PrusaSlicer), stl (a zip with one STL per colour), png (a large picture) or stand (the feet for a desk). A map with resin detail is always one zip with everything: the map for the resin printer, the frame, the coloured parts, a fit test, a plan and a guide. A map of several tiles is a zip with a file for each of them, a guide and a plan. An existing file is never overwritten.',
    input: shape({ ...MAP, as: { type: 'string', enum: ['3mf', 'stl', 'png', 'stand'], description: 'Default: 3mf' }, folder: { type: 'string', description: 'Folder for the file. Left out: the folder Claude works in, or Downloads.' } }),
    async run({ map, as = '3mf', folder }, { on, signal }) {
      const { d } = await open(map); if (as === 'stand' && tilesOf(d).length > 1) throw new Error('A picture of several tiles hangs on a wall. Only a single piece has feet for a desk.'); const r = await build(d, (t, f) => on(t, f * 0.4), signal), set = process.env.TRAILTILE_FOLDER, cwd = process.cwd(), dirs = folder ? [home(folder)] : [set && !set.includes('${') ? home(set) : '', /system32|program files|^[\\/]$/i.test(cwd) || cwd.startsWith(fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '')) ? '' : cwd, join(homedir(), 'Downloads'), homedir()].filter(Boolean);
      const data = as === 'png' ? (() => { const p = look(d, r, 'whole', null, 1600, 1200); return encodePng(p.w, p.h, p.rgb); })() : await makeFile(K, d, r, as, (t, f) => on(t, 0.4 + f * 0.55)), full = fileName(d, as), dot = full.lastIndexOf('.'); let path = '', err;
      for (const dir of dirs) { try { if (folder) await mkdir(dir, { recursive: true }); for (let n = 1; n < 100; n++) { path = join(dir, n > 1 ? `${full.slice(0, dot)}-${n}${full.slice(dot)}` : full); try { await writeFile(path, data, { flag: 'wx' }); err = null; break; } catch (e) { if (e.code !== 'EEXIST') throw e; } } break; } catch (e) { err = e; } } if (err) throw new Error(`The file could not be saved: ${err.message}`);
      const plan = colourPlan(d, r), D = DETAIL[d.detail], F = r.lay.F, inside = r.tiles ? `\nInside: a folder with ${D.resin || as === 'stl' ? 'the files of every tile' : `one print file for every tile (${tilesOf(d).map(t => `Tile ${t.name}.3mf`).sort().join(', ')})`}, ${d.keys && !D.resin ? 'the bow ties that hold the tiles together at the back, ' : ''}a guide with a plan of how the tiles lie, and a paper plan for the wall. Every tile is one print.` : ''; if (D.resin && (as === '3mf' || as === 'stl')) return [text(`Saved: ${path} (${num(data.length / 1e6, 1)} MB)${inside}\n${r.tiles ? 'For every tile' : 'Inside'}: the map for the resin printer (STL; print it lying flat, without supports, 0.05 mm layers, anti-aliasing on), the frame and the coloured parts (3MF; ${F.nozzle} mm nozzle, ${F.layer} mm layers), a small fit test to print first, a plan of the parts and a READ ME with every step. Room around the parts: ${d.resin.gap} mm.${missing(r) && '\n' + missing(r)}`)];
      return [text([`Saved: ${path} (${num(data.length / 1e6, 1)} MB)${as === '3mf' || as === 'stl' ? inside : ''}`, as === '3mf' || as === 'stl' ? `Print it lying flat, without supports, with a ${D.nozzle} mm nozzle and ${D.layer} mm layers.` : '', as === '3mf' ? `Filament slots: ${plan.groups.map(g => `${g.slot} ${g.name} ${g.color}${spoolOf(g.color) && ` (Bambu Lab ${spoolOf(g.color)})`}`).join(', ')}. If Bambu Studio says it will load only the geometry, click OK; the colours are kept. Move the small colour tower to a free corner.` : '', as === 'stl' ? `Load all parts${r.tiles ? ' of a tile' : ''} together as one object.` : '', as === 'stand' ? '' : missing(r)].filter(Boolean).join('\n'))];
    },
  },
  find_places: {
    title: 'Find a place', note: { readOnlyHint: true, openWorldHint: true }, say: 'Finds places by name and returns their positions. Use it when a name is common or was not found; the positions "lat,lon" work everywhere a place is asked for.',
    input: shape({ name: { type: 'string', description: 'Name of the place, best with its region or country' }, near: { type: 'string', description: 'A place in the same area' } }, ['name']),
    async run({ name, near }, { signal }) { const c = near ? (await findPlaces([near], { signal }))[0] : null, r = await lookUp(name, { near: c && [c.lon, c.lat], limit: 8, signal }); return [text(r.length ? r.map(p => `${p.name}, ${p.detail} (${p.kind}): ${p.lat.toFixed(5)},${p.lon.toFixed(5)}`).join('\n') : `Nothing was found for "${name}". Try the local spelling, or add the region.`)]; },
  },
  find_trails: {
    title: 'Find marked trails', note: { readOnlyHint: true, openWorldHint: true }, say: 'Finds marked hiking trails by name, or all of them near a place, with their length. Use the id or the name as trail in make_map.',
    input: shape({ name: { type: 'string', description: 'Name of the trail' }, near: { type: 'string', description: 'A place near the trail' } }),
    async run({ name, near }, { signal }) {
      if (!name && !near) throw new Error('Give a name or a place near the trail.'); let all;
      if (near) { const [c] = await findPlaces([near], { signal }), w = 0.09; all = await trailsIn([c.lon - w, c.lat - w * 0.7, c.lon + w, c.lat + w * 0.7], { limit: 40, signal }); if (name) { const n = name.toLowerCase(), hit = all.filter(t => t.name.toLowerCase().includes(n)); all = hit.length ? hit : all; } } else all = await findTrails(name, { limit: 12, signal });
      const r = await pool(all.slice(0, 12), 2, async t => { const i = await trailInfo(t.id, { signal }).catch(() => null); return { id: t.id, name: i?.name || t.name, km: i?.length ? i.length / 1000 : i?.lines?.reduce((s, l) => s + lineLength(l), 0) / 1000 || 0 }; }); return [text(r.length ? r.map(t => `${t.name}: id ${t.id}${t.km ? `, ${num(t.km, 1)} km` : ''}`).join('\n') : 'No marked trail was found. Describe the route with via instead.')];
    },
  },
};
