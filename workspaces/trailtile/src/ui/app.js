// Ties the page together: the design, the engine in its worker, the 3D view and the settings.
import './hidden.js';      // before everything that opens a design
import { mine as printer } from './myprinter.js';
import { HIGHEST, fit, lower, tooHigh } from '../core/printers.js';
import { el, icon, copy, save, toast, debounce, narrow, touch, Tap } from './dom.js';
import { tx, said, num, filament, lang, comma, chosen, other, speak, LANGS } from './lang.js';
import { Store, lastDesign, amendLast, linkTo } from './store.js';
import { Engine } from './engine.js';
import { finished } from './finished.js';
import { Prices } from './prices.js';
import { Viewer } from './viewer.js';
import { Panel } from './panels.js';
import { PARTS, hoursText, money } from './parts.js';
import { colourPicker } from './picker.js';
import { Card } from './card.js';
import { nameCard, textCard } from './quick.js';
import { basketButton, basketPage } from './basket.js';
import { plusSigns, togetherText } from './tiles.js';
import { around } from './marks.js';
import { claudeBox, printedBox, logo, whole } from './pages.js';
import { shareBox } from './share.js';
import { startPage, aboutPage } from './start.js';
import { blank, clean, pack, unpack, colorsOf, codeOf, filaments, ROLE_IDS, DETAIL, SHAPES } from '../core/design.js';
import { guideBox, startWalk, howMade, newcomer } from './guide.js';
import { findRun, found, readRuns, arrivals } from './findrun.js';
import { packRoute, unpackRoute, lineLength, dates } from '../core/route.js';
import { fromRuns, titleIdeas } from '../core/begin.js';
import { airy, borderFor, firstDesign, framed, kindOf, onLand, under } from '../core/looks.js';
import { busiest } from '../core/spot.js';
import { fileName } from '../core/files.js';
import { Placement, distM } from '../core/geo.js';
import { onOne, ownStrokes, painted } from '../core/handmade.js';
import { handText, paintText } from '../core/basket.js';
import { isBuilding, spanOf, atDoor } from '../core/data.js';
import { inPicture } from '../core/tiles.js';
import { layout } from '../core/layout.js';
import { touches } from '../core/border.js';
import { EXAMPLES } from './examples.js';
import { readyMap, pictureOf, landOf } from './ready.js';
import { CONFIG } from '../../config.js';

const $ = id => document.getElementById(id), store = new Store(), state = { layout: null, land: null, frame: null, names: null, used: null, busy: false, looking: false, prices: new Prices(CONFIG), auto: false };
const app = window.trailtile = { store, state, config: CONFIG }, small = navigator.deviceMemory <= 4 || matchMedia('(pointer: coarse)').matches;      // phones get fewer windows on their houses, because they have less memory
let viewer, engine, panel, map, card, demo = true;

// ------------------------------------------------------------------ colours and prices
app.plan = () => state.used && filaments(colorsOf(store.d), state.used, store.d.maxColors || 99);
/** Lays the painting over the map. A new kind comes about layer by layer. */
const coatOf = q => [q.kind, q.level, q.base].join();
function coat() { const on = app.brush?.on, v = on || painted(store.d) ? state.painting : null, k = v && coatOf(v); if (v) recolour(); viewer.setting = viewer.setPaint(v, v ? ownStrokes(store.d, placement()) : [], { slowly: !!v?.kind && !on && k !== state.coat }); state.coat = k; panel?.fresh(); if (on) app.brush.ready(); }
/** The own brush, which is loaded when somebody takes it. laid(): the map is painted like this now. */
app.takeBrush = async () => { try { app.brush ||= new (await import('./handbrush.js')).HandBrush(app); } catch (e) { console.error(e); toast(tx('This did not work. Please try again.'), { bad: true }); return; } return app.brush.open(); };
app.laid = plan => { state.painting = plan; coat(); }; app.placement = () => placement();
/** Whether two designs differ only in the strokes of the own brush: then the map stays as it is. */
const unlined = ({ paint: { own, from, ...p }, ...q }) => JSON.stringify([q, p]); let lined = '';
function recolour() { const p = app.plan(), c = colorsOf(store.d); viewer.setColors(Object.fromEntries(ROLE_IDS.map(r => [r, p ? p.colorOf(r) : c[r]]))); }
app.estimate = k => state.prices.of(store.d, k);
/** The painting from its first stroke to the last one, or only its first steps. */
/** The plan for painting, as a page to print. */
app.paintPlan = () => import('./paintplan.js').then(m => m.openPlan(app)).catch(e => { console.error(e); toast(tx('This view could not be opened. Reload the page and try again.'), { bad: true }); });
app.watchPainting = () => { if (state.painting) { app.watched = (app.watched || 0) + 1; if (viewer.below) viewer.view('start'); viewer.setPaint(state.painting, ownStrokes(store.d, placement()), { slowly: true }); } };
app.paintUpTo = n => { const v = state.painting; if (!v) return; const last = v.hand.layers.length, at = n >= last ? undefined : n ? v.hand.layers[n - 1].at + 1 : 0; viewer.setPaint(v, at === undefined ? ownStrokes(store.d, placement()) : [], { upto: at }); };
/** Whether prices, hours and filaments are those of the finished map. Until then everything of the class "tally" is grey, see foot() in panels.js. */
app.counted = () => state.prices.sure(store.d);

// ------------------------------------------------------------------ building
const quality = () => Math.min(2200, Math.max(1100, Math.round(Math.max(innerWidth, 900) * Math.min(devicePixelRatio || 1, 2) * 0.9)));
app.small = small; app.tryAgain = () => tryAgain();
/** state.placed: the list of buildings (state.places) belongs to the map on the screen. A map without its single houses may be there long before them. state.there: the map on the screen is that of this design, even when something is still on its way. */
const build = debounce(() => { if (state.failed) { state.failed = ''; tooLong(); } state.busy = true; state.placed = state.there = false; if (viewer.waiting(store.d)) engine.forget(); state.prices.ask(store.d); engine.build(store.d, state.paint ||= quality(), small, state.again, !!app.brush?.on); state.again = false; wait(); }, 90), tryAgain = () => { state.again = true; build.now(); };
let slow; function wait() { clearTimeout(slow); slow = setTimeout(() => { if (state.busy) $('progress').hidden = false; }, 350); }
function progress(text, v) { const p = $('progress'); p.querySelector('span').textContent = text || tx('Almost ready'); p.querySelector('i').style.transform = `scaleX(${Math.max(0.03, Math.min(1, v || 0))})`; }
const calm = () => { state.busy = false; state.placed = true; clearTimeout(slow); $('progress').hidden = true; };

const shut = () => document.getElementById('picker')?.hidePopover(), leave = () => { shut(); noSights(); card.close(); viewer.clear(); engine.forget(); state.prices.forget(); state.told = state.places = state.guess = state.credits = state.measured = state.real = state.casts = null; };
/** What is told about the houses of a resin map: the numbers of all its tiles, once all of them are there. */
function altogether(v, tile) { state.casts = v && tile ? { ...state.casts, [tile]: v } : null; if (!state.casts) return v; const l = state.layout.tiles.flatMap(t => state.casts[t.id] || []), all = k => l.length < state.layout.tiles.length ? 0 : l.reduce((s, q) => s + (q[k] || 0), 0); return { ...v, houses: all('houses'), windows: all('windows') }; }
/** One part of the map is ready. tile: which one of several tiles it belongs to. How it takes the place of the old one is the matter of the view, see change.js. */
function part(name, v, now = true, tile = undefined) {
  if (name === 'paint') { state.painting = v; if (v?.kind && state.prices.asked) state.prices.counted(state.prices.asked, v.hand); coat(); return; }
  if (name === 'layout') { state.layout = v; viewer.setLayout(v); panel?.c.sync(); return; }
  if (name === 'frame') { state.frame = v; panel?.fresh(); tooLong(); viewer.setFrame(v); return; }
  if (name === 'back') { state.back = v; panel?.fresh(); viewer.setBack(v); return; }
  if (name === 'land') { state.land = v; viewer.facets = ['facets', 'steps'].includes(store.d.style); recolour(); viewer.setLand(v, tile); return; }
  if (name === 'route') viewer.setRoute(v, tile); if (name === 'buildings') viewer.setCity(v, tile); if (name === 'blocks') viewer.addCity(v, tile);
  if (name === 'resin') { state.resin = altogether(v, tile); viewer.setResin(v, tile); panel?.fresh(); }
  if (name === 'names') { state.names = v; viewer.setNames(v); if (now) nameIt(); panel?.fresh(); }
  if (name === 'places') { state.places = v; state.placed ||= now; if (now) card.renew(v.list); panel?.fresh(); if (now && v.near) firstPick(); if (now && state.guess) { if (v.near) wholeHouse(); else state.guess = null; } }
}
/** A text that was just changed must be in sight: the far side of the frame often hides behind the mountains, so the view goes up for a moment. */
function reveal() {
  const now = { shape: state.layout.shape, texts: state.frame.texts }, was = state.told; state.told = now; if (was?.shape !== now.shape || !document.activeElement?.closest('#part-text, #card') || document.body.dataset.screen !== 'edit') return;
  const fresh = now.texts.filter(t => !was.texts.some(o => o.slot === t.slot && o.text === t.text)); if (fresh.length && !fresh.some(t => viewer.seen(t))) { viewer.view('top', 900); viewer.raised = true; }
}
function done(m) { state.there = true; viewer.complete(m.later); viewer.whole(!!state.layout?.resin); apart(); reveal(); if (!m.later) calm(); state.credits = m.credits || []; state.measured = m.measured || null; state.real = m.real; state.coarse = !!m.coarse; nameIt(); state.used = m.used; if (!m.later) state.savings = { key: JSON.stringify(store.d), list: m.savings }; if (state.both && state.both.key !== sameKey()) state.both = null; state.prices.take(m); if (!m.later) tooLong(); recolour(); panel?.fresh(); $('poster')?.remove(); app.ready = true; try { sessionStorage.removeItem('trailtile.opening'); } catch { /* it stays */ } if (!m.later) { card.ready(); if (document.body.dataset.screen === 'edit') hint(); } }
/** What went wrong stays on the map until it works, with the button that tries again. */
function failed(e) { calm(); viewer.waiting(null); card.ready(); $('poster')?.remove(); state.failed = e.message; tooLong(); if (document.body.dataset.screen !== 'edit' || document.querySelector('dialog[open]')) toast(e.message, { bad: true, action: tx('Try again'), onaction: tryAgain }); }

// ------------------------------------------------------------------ Standard and Fine side by side
const sameKey = () => { const { detail, ...d } = store.d; return JSON.stringify(d); };
/** Takes a picture of one spot of this map in two levels of detail, when somebody asks for it. */
app.compare = async () => {
  const key = sameKey(), d = store.d; if (document.body.dataset.screen !== 'edit' || !app.ready || state.both?.key === key && !state.both.failed) return; if (state.busy || state.looking) { await settled(); return app.compare(); }
  const o = d.detail === 'fine' ? 'standard' : 'fine', whole = viewer.apart, put = (v = {}) => { state.both = { key, ...v }; panel.fresh(); }; put();
  try {
    const m = await engine.ask('other', { design: { ...d, detail: o }, paintSize: state.paint, one: true }); if (sameKey() !== key || state.busy) { if (state.both?.key === key) state.both = null; return; }
    const p = spot(), [lon, lat] = placement().toLonLat(p[0], p[1]), q = placement(m.parts.layout).toMm(lon, lat), z = groundAt(p), near = 50;
    if (whole) { viewer.lift = null; viewer.spread(0); } const pics = { [d.detail]: await viewer.spot([...p, z], near, 760, 420), [o]: await viewer.spot([...q, z], near, 760, 420, m.parts) }; for (const k in state.shots || {}) URL.revokeObjectURL(state.shots[k]); state.shots = Object.fromEntries(Object.entries(pics).map(([k, b]) => [k, URL.createObjectURL(b)])); if (whole) viewer.spread(whole);
    if (!state.layout.tiles) state.prices.add(d, o, m.estimate); put({ shots: state.shots });
  } catch (e) { if (state.both?.key === key) state.both = null; if (e.name !== 'AbortError') { console.error(e); put({ failed: true }); } }
};
const spot = (w, h, worth) => busiest(state.layout, state.land.paint, store.d.route ? unpackRoute(store.d.route).flat().map(p => placement().toMm(p[0], p[1])) : [], w, h, worth);
/** The place where most is to be seen, w times h mm, rather in the middle of the map and not where a name stands in front: [x, y, z]. */
app.busiest = (w, h) => {
  const [x0, y0, x1, y1] = state.layout.box, names = (state.names?.items || []).filter(i => i.on), over = (a, b, c, d) => Math.max(0, Math.min(b, d) - Math.max(a, c));
  const p = spot(w, h, ([x, y]) => (1 - 0.6 * Math.hypot((x - (x0 + x1) / 2) / (x1 - x0), (y - (y0 + y1) / 2) / (y1 - y0)) * 2) * Math.max(0.1, 1 - 4 * names.reduce((s, i) => s + over(x - w / 2, x + w / 2, i.x, i.x + i.w) * over(y - h * 0.8, y + h / 2, i.y, i.y + i.h), 0) / w / h)); return [...p, groundAt(p)];
};

// ------------------------------------------------------------------ names for the frame
app.titleIdeas = () => demo ? [] : titleIdeas(store.d, state.names?.list || [], state.fileTitle || '').filter(t => t.toLowerCase() !== store.d.title.toLowerCase()).slice(0, 4);
/** Leads from a text on the frame to the field that changes it. */
const fieldOf = t => edit('text', store.d.frame.text[t.slot] !== undefined ? 'side-' + t.slot : { title: 'title-field', subtitle: 'second-field', flag: 'flag-field', runs: () => document.querySelectorAll('#runs .run')[t.row || 0] || $('runs') }[t.slot] || 'numbers');
/**
 * Says on the map itself when a text was cut or a number is missing while the part about the text is out of sight; there it is explained in its own place, together with numbers that are only written shorter.
 * And when the servers with the single houses did not answer, so that nobody takes the plain blocks for the finished piece.
 */
function tooLong() {
  const stuck = document.body.dataset.screen === 'edit' && (state.gone ? [tx('The 3D view was stopped by the browser.'), tx('Reload the page'), () => location.reload()] : state.failed && [state.failed, tx('Try again'), tryAgain]);
  if (stuck) { const n = $('notice'); n.hidden = false; n.dataset.kind = 'plain'; n.replaceChildren(el('span', stuck[0]), el('button', { type: 'button', onclick: stuck[2] }, stuck[1])); return; }
  const e = document.body.dataset.screen === 'edit' && !state.busy && app.estimate(store.d.detail), high = e?.exact && tooHigh(store.d, e);
  if (high) { const n = $('notice'); n.hidden = false; n.dataset.kind = ''; n.replaceChildren(el('span', tx('This map would be {a} cm high. Printers manage {b} cm at most.', { a: Math.ceil(high / 10), b: (DETAIL[store.d.detail].resin ? HIGHEST.resin : HIGHEST.nozzle) / 10 })), el('button', { type: 'button', onclick: () => store.change(d => { lower(d, high); }) }, tx('Show more around it'))); return; }
  const l = (state.frame?.warnings || []).filter(q => !q.short), edits = document.body.dataset.screen === 'edit', w = edits && !panel?.near('text') && !['slim', 'none'].includes(store.d.frame.style) ? l.find(q => q.slot === 'title') || l[0] : null, n = $('notice'), plain = edits && (state.real === false || state.real === 'partly' || state.coarse) && !state.busy; n.hidden = !w && !plain; n.dataset.kind = plain ? 'plain' : '';
  if (plain) n.replaceChildren(el('span', state.real === 'partly' ? tx('Trees, stairs and lawns are missing, because the map server is busy.') : state.real === false ? tx('The detailed houses did not load. These are plain blocks for now.') : tx('The exact heights did not load. The ground is a little coarser for now.')), el('button', { type: 'button', onclick: () => { n.hidden = true; tryAgain(); } }, tx('Try again')));
  else if (w) n.replaceChildren(el('span', w.slot === 'title' ? tx('The name is too long for this frame.') : w.slot === 'runs' ? tx('Not all runs fit on this frame.') : w.slot === 'facts' ? tx('Not every number fits on this frame.') : tx('A text is too long for this frame.')), el('button', { type: 'button', onclick: () => fieldOf(w) }, tx('Change')));
}
/** The first good name is filled in, so the frame is never empty. */
function nameIt() { if (!state.auto || store.d.title) return; const t = app.titleIdeas()[0]; if (!t) return; state.auto = false; store.amend(d => { d.title ||= t; }); }

// ------------------------------------------------------------------ opening things
/** The parts by the names of the five tabs that older links and the films know. */
const OLD = { look: 'style', frame: 'text', print: 'detail', size: 'shape' };
/** Opens the settings: at their beginning, or at one part and one field in it. */
function edit(part, field) {
  const anew = document.body.dataset.screen !== 'edit';
  if (anew) { document.body.dataset.screen = 'edit'; scrollTo(0, 0); if (history.state?.edit !== true) history.pushState({ edit: true }, '', location.pathname + location.search); viewer.spin = false; viewer.stage({ room: true }); viewer.resize(); viewer.on.moveName = moveName; }
  if (!panel) { panel = app.panel = new Panel(app, $('panel')); $('panel').addEventListener('focusin', e => { const back = e.target.id === 'message-field'; if (back !== !!viewer.below) { viewer.moved = back; viewer.view(back ? 'back' : 'start', 900); } }); }
  if (part) panel.show(OLD[part] || part, field || (part === 'size' ? 'size' : undefined)); else if (anew) panel.top(); bar();
}
app.edit = app.show = edit; app.partName = id => PARTS.find(p => p[0] === id)?.[1] || ''; app.home = () => { if (document.body.hasAttribute('data-wait')) halt(); card.close(); document.body.dataset.screen = 'start'; if (!demo) start.again(); viewer.on.moveName = null; viewer.moved = false; scrollTo(0, 0); bar(); };

/** The map as somebody who reads this language would make it: its numbers, and which of two local names a place on a border gets. */
const mine = d => ({ ...d, comma, names: { ...d.names, maker: lang === 'en' ? '' : lang } });
/** A new map. The whole first design is decided before anything is drawn: the right land, style, colours, frame and names; what: see firstDesign(). What somebody changed by hand on the map before stays, and the message on the back while the editor is open; an example that was only looked at leaves nothing behind. */
let starting = null; const hold = v => { $('panel').inert = v; document.body.toggleAttribute('data-wait', v); };
/** A new map that is still being decided gives way to another one. */
const halt = () => { starting?.abort(); starting = null; if (!document.body.hasAttribute('data-wait')) return; hold(false); state.looking = false; $('progress').hidden = true; };
const plate = p => { const b = blank(); viewer.bare({ ...b, detail: 'fine', title: p?.name || '-', subtitle: '-', frame: { ...b.frame, facts: ['coords'] }, area: { center: p ? [p.lon, p.lat] : [15, 50], width: 4000 } }); };      // what will surely be there, while the rest is still being decided
async function begin(what) {
  starting?.abort(); const job = starting = new AbortController(), was = demo, like = was ? null : store.d, set = { ...(!like || like.comma === store.first.comma) && { comma }, message: like && document.body.dataset.screen === 'edit' ? like.message : '' };
  if (like?.detail === 'resin' && state.kind === 'building' && !(what.place && isBuilding(what.place))) set.detail = 'fine';      // a castle in resin does not make the next town grey
  shut(); edit(); if (!like && !viewer.land) plate(what.place); panel.top(); hold(true); state.looking = true; $('progress').hidden = false; progress(tx('Looking at the land'), 0.08);
  const r = await firstDesign(what, { like, was: state.plain || store.first, set, maker: lang === 'en' ? '' : lang, signal: job.signal }).catch(e => { if (!job.signal.aborted) { hold(state.looking = false); throw e; } }); if (job !== starting) return null; hold(state.looking = false); const own = printer(); if (own.always) { fit(r.design, own); fit(r.plain, own); }
  demo = false; store.quiet = false; state.auto = !r.design.title; state.kind = r.kind; state.plain = r.plain; state.second = r.second; state.used = null; leave(); noted(null); store.open(r.design, !was); lookAt({ style: !r.sure });
  r.late?.then(o => { const { area, border } = store.d; if (o && job === starting && !border && area?.width === r.design.area?.width && area.center.join() === r.design.area.center.join()) store.amend(d => { Object.assign(d, framed(d, o)); }); });      // the outline of a country that came late
  return r;
}
/** Heights and a fitting style for a new route, measured in the background. */
async function lookAt({ style = true } = {}) {
  const way = store.d.route; if (!style && !(way && (way.climb == null || !way.ele))) return; state.looking = true; const lines = JSON.stringify([way?.lines, store.d.area]); panel?.c.sync();
  try { const r = await engine.ask('look', { design: store.d, style }); if (JSON.stringify([store.d.route?.lines, store.d.area]) !== lines) return; state.looking = false; store.amend(d => { if (d.route) { d.route.climb ??= r.climb; d.route.ele ??= r.ele; } if (style && r.style && ['relief', 'city'].includes(d.style)) d.style = r.style; }); } catch { /* the map works without */ } finally { state.looking = false; panel?.c.sync(); }
}
const picker = el('input', { type: 'file', id: 'run-file', multiple: true, hidden: true, 'aria-label': tx('Run file'), onchange: () => { const f = [...picker.files]; picker.value = ''; if (f.length) openFiles(f); } }); document.body.append(picker); app.chooseFile = () => picker.click();
const which = async list => (await import('./pickrun.js')).pickRun(list, { miles: store.d.units === 'mi' });      // only for a ZIP file with many runs
/** Whether a route is meant for the open map, which shows a place and has none yet: then the map keeps its look and its words, and only gets the route. */
const joins = route => !demo && document.body.dataset.screen === 'edit' && onLand(store.d, route), lay = (d, route, area = null) => { d.route = route; d.area = area; d.zoom = area ? 1 : airy(layout({ ...d, zoom: 1 }).width); d.names.move = {}; };
/** The middle of a route, to tell whether two of them run on the same land. */
const middle = r => { const l = unpackRoute(r).flat(), xs = l.map(p => p[0]), ys = l.map(p => p[1]); return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]; };
/** What lies over the editor goes, so that a new map can be seen. */
async function front() { await app.see('three'); if (document.querySelector('dialog.bk')) await (await import('./basketpage.js')).leaveBasket(); for (const d of [...document.querySelectorAll('dialog[open]')].reverse()) d.close(); }
async function openFiles(files) {
  const runs = await readRuns(app, files, which); if (!runs.length) return; found(); await front();
  const r = fromRuns(runs, demo ? comma : store.d.comma); const t = !demo && app.readyOf(), old = store.d.route, same = t && old && distM(middle(old), middle(r.route)) < Math.max(3000, (state.layout?.width || 9000) * 0.6); if (same) { store.change(d => { lay(d, { ...r.route, ...Math.abs(r.route.km / old.km - 1) < 0.06 && { km: old.km }, ...!r.route.date && dates(old.date, old.until) }); d.frame.runs = r.runs; }); edit(); lookAt({ style: false }); toast(tx('Your recording is on the map now.')); } else if (joins(r.route)) { store.change(d => { lay(d, r.route); d.frame.runs = r.runs; }); edit(); lookAt(); } else { state.fileTitle = r.title; if (!await begin({ route: r.route, title: r.title, runs: r.runs })) return; }
  if (r.runs.length) toast(tx('The same route {n} times: the frame lists every run.', { n: r.runs.length }), { action: tx('Change'), onaction: () => edit('text', 'runs') });
}
app.openFiles = openFiles; arrivals(app); app.measure = () => lookAt({ style: false });
app.openMap = async (mode, o) => { if (!map) { const { MapBox } = await import('./map.js'); map = app.map = new MapBox(app); } map.open(mode, o); };
/** A place that somebody searched for becomes a map at once: one building up close, a town with its houses, a mountain with the land around it. */
app.begin = p => { if (isBuilding(p) || p.size) return app.building(p); state.fileTitle = p.name; state.focus = null; return begin({ place: p }); };
/** Shows one thing that the editor can do, on the example that shows it best. */
app.tryOut = async (id, part) => { app.example(id); if (!['home', 'printed'].includes(part)) { edit(part); return; } await settled(); if (document.body.dataset.screen === 'edit') app.see(part); };
/** A map of one building: p is what the search found, or a building whose size is known, {name, lon, lat, size, h}. */
app.building = async p => {
  const b = p.box, at = b ? [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2] : [p.lon, p.lat], one = { at, size: p.size || spanOf(p) || 40, h: p.h }; state.fileTitle = p.title || p.name;
  if (!await begin({ place: { ...p, ...one, lon: at[0], lat: at[1] }, width: around(one).only })) return; state.focus = one; state.guess = p.size ? null : { id: p.id, point: !b, door: atDoor(p), area: JSON.stringify(store.d.area) };
};
/** The search does not know how high a building is, and an address is only a point to it. Once the map is there, the building itself decides how much it shows. */
async function wholeHouse() {
  const { id, point, door, area } = state.guess; state.guess = null; const [x, y] = app.toMm(...store.d.area.center), { place: q } = await engine.ask('pick', { x, y }).catch(() => ({})), a = store.d.area; if (!q || !a || q.id !== id && !point || distM(q.at, a.center) > q.size) return; state.focus = q;
  const w = around(q).only; if (JSON.stringify(a) === area && (Math.abs(w / a.width - 1) > 0.12 || distM(q.at, a.center) > w * 0.08)) store.amend(d => { d.area = { center: q.at, width: w }; });
  // an address is one house among others: what stands beside it says which one it is, and what can be done with it
  const free = () => state.focus === q && !demo && !app.walk && card.box.hidden && document.body.dataset.screen === 'edit' && !document.querySelector('dialog[open], #panel[data-open]:not([data-open=""])'); if (!door || !await finished(app, () => !free())) return;
  const [a1, b1] = app.toMm(...q.at), { place: p } = await engine.ask('pick', { x: a1, y: b1 }).catch(() => ({})); if (p?.id === q.id && free()) card.meet(p);
}
app.fromMap = async ({ lines, changed, anew = false, area, turn, place, name = '' }) => {
  const spotOf = d => d.area || layout(d), old = demo ? null : spotOf(store.d);
  const one = area && area.width < 2500 && place && isBuilding(place) && distM(area.center, [place.lon, place.lat]) < area.width / 2;      // somebody looked for a building, and it is on this map
  const km = Math.round(lines.reduce((s, l) => s + lineLength(l), 0) / 10) / 100, route = lines.length ? packRoute(lines, { km, climb: null, seconds: null, date: null, ele: null }) : null; if (!route && !area) return;
  const joined = changed && !anew && joins(route), isNew = (demo || changed) && !joined && (demo || anew || (!store.d.route && !!route)); if ((demo || changed) && !joined) state.fileTitle = route ? name.length <= 28 ? name : '' : place?.name || '';
  // the outline of a country comes along when somebody has looked for it, and goes when the map shows another place; so do the words on the frame that nobody has written by hand
  const line = !isNew && area && place ? await borderFor(place, area, store.d, { wait: 1500 }).catch(() => null) : null, from = store.d.area?.center || state.layout?.center, other = !isNew && area && place && from && distM(from, area.center) > area.width / 2, was = store.first, land = d => { if (line) Object.assign(d, framed(d, { border: line, ...area })); else if (d.border && (area && place || !touches(d.border, d.area || layout(d)))) d.border = null; if (other && d.title === was.title) d.title = place.name; if (other && d.subtitle && d.subtitle === was.subtitle) d.subtitle = under(place, { kind: kindOf(d) }); };
  if (isNew) { if (!await begin({ route, area, turn, place: route ? null : place, name })) return; }
  else if (changed) store.change(d => { if (route && d.route) Object.assign(route, { seconds: d.route.seconds }, dates(d.route.date, d.route.until)); if (joined) lay(d, route, area); else { d.route = route; d.area = area; d.names.move = {}; if (!area) { d.area = null; d.zoom = 1; } } if (one) d.style = 'city'; if (turn !== null) d.turn = turn; land(d); });
  else store.change(d => { if (area) { d.area = area; d.turn = turn; if (one) d.style = 'city'; land(d); } });
  if (one) state.focus = { at: [place.lon, place.lat], size: spanOf(place) || 40 }; if (isNew) return; edit();
  // only other land asks for another way of drawing it, and only when nobody has chosen one by hand
  const now = spotOf(store.d), far = distM(old.center, now.center) > old.width / 2 || Math.abs(Math.log(now.width / old.width)) > Math.log(2); lookAt({ style: !one && !joined && far && store.d.style === store.first.style });
};
app.open = (d, part, ready = null) => { halt(); const was = demo; demo = false; state.auto = false; state.kind = kindOf(d); state.plain = null; state.second = ''; state.fileTitle = ''; state.used = null; leave(); $('poster')?.remove(); if (ready) $('over').before(el('img.poster', { id: 'poster', src: pictureOf(ready), alt: '' })); store.quiet = false; store.open(d, !was); if (ready) readies.set(store.first, ready); noted(ready); edit(part); panel.sync(); if (!part) panel.top(); };
/** The ready map that the open one began as, with what its card says, or null. It stays one when somebody changes its texts, its colours or puts in the own recording. */
const readies = new WeakMap(), noted = t => { try { if (t) sessionStorage.setItem('trailtile.ready', t.id); else sessionStorage.removeItem('trailtile.ready'); } catch { /* only until the page is loaded anew */ } }; app.readyOf = () => readies.get(store.first) || null;
/** Opens a ready map: its picture is there at once, and the 3D map takes its place as soon as it is built. */
app.openReady = async id => { let t = null, no = false; try { t = await readyMap(id); } catch { no = true; } if (no) { toast(tx('This ready map did not load. Check your connection and try again.'), { bad: true }); return false; } if (!t) { app.home(); app.popular(landOf(id)); toast(tx('This ready map is no longer offered. Here are the others.')); return false; } app.open(mine(unpack(t.code)), narrow.matches ? 'ready' : undefined, t); return true; };
app.example = (id, f) => { const e = EXAMPLES.find(q => q.id === id), d = e && mine(unpack(e.design)); if (e) { f?.(d); app.open(d); } return !!e; }; app.hung = code => app.open(mine(unpack(code)));

// ------------------------------------------------------------------ working in the 3D view
function hint(text, cancel) {
  if (text === undefined) { if (!state.hinted) { state.hinted = true; tip(touch ? tx('Tap anything on the map to change it.') : tx('Drag to turn, scroll to zoom. Click anything on the map to change it.'), newcomer(app)); } return; }
  const h = $('hint'); h.dataset.kind = text ? 'ask' : ''; h.hidden = !text; h.replaceChildren(el('span', text || ''), cancel ? el('button', { type: 'button', onclick: cancel }, tx('Cancel')) : '');
}
/** A line that goes away by itself. */
let tips; function tip(text, more = '') { const h = $('hint'); h.dataset.kind = 'tip'; h.hidden = false; h.replaceChildren(el('span', text), more); clearTimeout(tips); tips = setTimeout(() => { if (h.dataset.kind === 'tip') h.hidden = true; }, more ? 25000 : 9000); }
/** Said once, on the first map with single buildings. */
function firstPick() { const KEY = 'trailtile.picked', h = $('hint'); if (document.body.dataset.screen !== 'edit' || !card.box.hidden || !h.hidden && h.dataset.kind === 'ask') return; try { if (localStorage.getItem(KEY)) return; localStorage.setItem(KEY, '1'); } catch { if (state.picked) return; state.picked = true; } tip(tx('{Tap} a building to mark it.', { Tap })); }
const placement = (L = state.layout) => { const b = L.box; return new Placement(L.center, L.scale, store.d.turn, [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]); };
app.inMap = (lon, lat) => { if (!state.layout) return false; const p = placement().toMm(lon, lat); return inPicture(state.layout, p[0], p[1], 1); }; app.toMm = (lon, lat) => placement().toMm(lon, lat); app.toLonLat = (x, y) => placement().toLonLat(x, y);
/** The building that this map is about, with its size and height in metres: the one that somebody chose, else the best known one in the middle, or null. */
app.focus = () => {
  const a = store.d.area, f = state.focus, L = state.layout; if (!a || a.width > 6000) return null; if (f && distM(f.at, a.center) < Math.max(30, f.size / 2)) return f; if (!L || !state.places) return null;
  const [x, y] = app.toMm(...a.center), in_ = state.places.list.filter(p => p.kind !== 'bridge' && Math.hypot(p.x - x, p.y - y) < p.size * L.scale * 0.4); return in_.sort((p, q) => q.fame - p.fame)[0] || null;
};
app.placeText = (text, then) => { const stop = () => { viewer.on.place = null; hint(''); }; if (viewer.below) viewer.view('start'); hint(tx('{Tap} where \u201c{text}\u201d belongs.', { Tap, text }), stop); viewer.on.place = p => { stop(); then(...placement().toLonLat(p[0], p[1])); }; $('stage').scrollIntoView({ block: 'nearest' }); };
function moveName(it, dx, dy) { const L = state.layout, W = L.box[2] - L.box[0], r = v => Math.round(v * 100) / 100; store.change(d => { d.names.move[it.id] = [r((it.x + it.w / 2 + dx - it.at[0]) / W * 100), r((it.y + it.h / 2 + dy - it.at[1]) / W * 100), ...(it.cut ? [it.cut] : [])]; if (!/^(own|mark):/.test(it.id) && !d.names.on[it.id]) { d.names.on[it.id] = true; const auto = state.names.items.filter(i => i.cap && !d.names.on[i.id] && !/^(own|mark):/.test(i.id)).length; d.names.count = auto; } }); }
app.pickColour = (roles, anchor) => { const g = app.plan()?.groups.find(q => q.roles.includes(roles[0])); viewer.highlight(roles[0]); colourPicker(app, g ? g.roles : roles, anchor, roles.length === 1 ? roles : null); };
app.partShown = id => { shut(); card?.close(); setTimeout(tooLong, 60); if (id !== 'back' && viewer?.below || id !== 'text' && viewer?.raised) viewer.view('start', 900); if (id !== 'names' && viewer?.on.place) { viewer.on.place = null; hint(''); } };

// ------------------------------------------------------------------ the basket and the piece at home
app.openBasket = () => basketPage(app);
app.atHome = async () => (await import('./room.js')).openRoom(app, {});

// ------------------------------------------------------------------ results
app.link = () => linkTo(store.d);
app.copyLink = async () => { toast(await copy(app.link()) ? tx('Link copied. It opens exactly this map.') : tx('The link could not be copied.')); };
app.share = () => shareBox(app); app.claude = () => claudeBox(app);
/** tile: the id of the only tile that is wanted. */
app.download = async (what, tile) => {
  const d = store.d; if (!state.layout) return;
  if (what === 'png') { save(await viewer.picture(2400, 1800), fileName(d, 'png')); return; } if (app.making) return; app.making = true;
  const show = (t, v) => { $('progress').hidden = false; progress(t, v); }; show(tx('Preparing the file'), 0.02);
  try { const r = await engine.ask('make', { design: d, what, tile, title: d.title || tx('Map') }, show); const name = fileName(d, what, tile); save(new Blob([r.file], { type: name.endsWith('.zip') ? 'application/zip' : 'model/3mf' }), name); if (what === '3mf') printedBox(app, { d, tile, raw: r.grams, plan: filaments(colorsOf(d), r.used, d.maxColors || 99) }); }
  catch (e) { toast(e.message, { bad: true }); } app.making = false; if (!state.busy) $('progress').hidden = true;
};
app.summary = (link = true) => { const d = store.d, e = app.estimate(d.detail), p = app.plan(); return [tx('Map: {title}', { title: (d.title || tx('untitled')) + (d.subtitle ? ', ' + d.subtitle : '') }), state.layout?.tiles ? tx('Size: {size}, {shape}', { size: togetherText(d), shape: tx(SHAPES[d.shape].label).toLowerCase() }) : tx('Size: {size} mm, {shape}', { size: d.size, shape: tx(SHAPES[d.shape].label).toLowerCase() }), DETAIL[d.detail].resin ? tx('Detail: resin, with coloured parts from a {n} mm nozzle', { n: num(DETAIL[d.resin.nozzle].nozzle, 1) }) : tx('Detail: {detail} ({n} mm nozzle)', { detail: tx(DETAIL[d.detail].label), n: num(DETAIL[d.detail].nozzle, 1) }), e && tx('Estimate: about {price}, {hours}, {g} g', { price: money(e.price), hours: hoursText(e.hours), g: num(e.grams) }), painted(d) && paintText(d, { tx }), e?.paint && handText(e.paint.hours, { tx, number: v => num(v, 1) }), p && ((list, one) => one ? tx('Printed in: {list}', { list }) : tx('Colours: {list}', { list }))(p.groups.map(g => filament(g.name) + (codeOf(g.color) && ` (${codeOf(g.color)})`)).join(', '), onOne(d)), ...(link ? ['', app.link()] : [])].filter(v => v || v === '').join('\n'); };
app.order = async () => { const all = app.summary(), subject = tx('{site} order: {title}', { site: CONFIG.name, title: store.d.title || tx('map') }); let body = all; if (encodeURIComponent(all).length > 1700) { await copy(all); body = tx('I would like to order this map. (Please paste here: the order was copied for you.)') + '\n\n'; toast(tx('The order is copied. Paste it into the email.')); } location.href = `mailto:${CONFIG.orderEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`; };

// ------------------------------------------------------------------ the page around it
let shownBar = '', steps = [];
/** The bar is only made anew when the screen changes. Otherwise a button would be gone between press and release, and with it the focus of the keyboard. */
function bar() {
  const e = document.body.dataset.screen === 'edit', same = shownBar === String(e); shownBar = String(e); if (same) { if (e) steps.forEach((q, i) => { q.disabled = ![store.past, store.future][i].length; }); return; }
  steps = []; const b = (i, t, f, off, text = '') => el('button', { type: 'button', class: text, title: t, 'aria-label': t, disabled: off, onclick: f }, icon(i), text && el('span', t));
  const up = whole && !e && tx('All studios on {site}', { site: whole.name }), away = () => { app.home(); if (history.state?.edit) history.pushState(null, '', location.pathname + location.search); };
  $('bar').replaceChildren(el('div.brand', up && el('a.whole', { href: whole.href, title: up, 'aria-label': up }, el('i', whole.name[0]), el('b', whole.name)), el('button.logo', { type: 'button', onclick: away, 'aria-label': tx('{name}, start page', { name: CONFIG.name }) }, logo(), el('b', CONFIG.name)), e && el('button.newmap', { type: 'button', title: tx('New map'), 'aria-label': tx('New map'), onclick: () => { away(); document.querySelector('.hello .search input')?.focus({ preventScroll: true }); } }, icon('plus', 20), el('span', tx('New map')))), el('nav', ...e ? steps = [b('undo', tx('Undo'), () => store.undo(), !store.past.length), b('redo', tx('Redo'), () => store.redo(), !store.future.length)] : [], b('play', tx('How it works'), () => guideBox(app, e ? panel?.part : ''), false, 'withtext always'), e && b('link', tx('Share'), () => app.share(), false, 'withtext'), !e && b('plug', tx('Use with Claude'), () => claudeBox(app), false, 'withtext claude'), basketButton(app),
    el('button.lang', { type: 'button', lang: other, title: LANGS[other], 'aria-label': LANGS[other], onclick: () => speak(other, e ? `#d=${pack(store.d)}&tab=${panel.part}` : '') }, el('abbr', other.toUpperCase()))));
}
app.mine = mine; app.howMade = e => howMade(app, e); app.lead = id => startWalk(app, id); const start = startPage(app, EXAMPLES); app.last = lastDesign; if (chosen) amendLast(mine); $('start').append(start.box); $('about').append(aboutPage(app));
/** Three ways to see the piece: the 3D view, a photo of the finished print, and in a room. The same buttons stand in all three, so one click leads from each to the others. */
app.ways = now => el('div.ways', { role: 'group', 'aria-label': tx('Ways to see it') }, [['three', 'cube', tx('3D view'), ''], ['printed', 'camera', tx('As printed'), tx('See your map as a photo of the finished print')], ['home', 'sofa', tx('At home'), tx('See your map on a wall, a shelf or a desk')]].map(([id, i, t, more]) => el('button', { type: 'button', id: now === 'three' ? 'way-' + id : null, 'aria-pressed': String(id === now), title: more, onclick: () => app.see(id) }, icon(i, 20), el('span', t))));
let scene = null, coming = false;
app.see = async id => { if (coming) return; coming = true; try { await see(id); } finally { coming = false; } };
const see = async id => {
  const old = scene; if ((old?.id || 'three') === id) return; scene = null; if (old) { const gone = new Promise(ok => { addEventListener('popstate', ok, { once: true }); setTimeout(ok, 250); }); old.box.close(); await gone; } if (id === 'three') return;      // a window that closes takes its step out of the history first
  try { const box = await (id === 'printed' ? import('./printed.js').then(m => m.openPrinted(app)) : app.atHome()); scene = { id, box }; box.box?.addEventListener('close', () => { if (scene?.box === box) scene = null; }); }
  catch (e) { console.error(e); toast(tx('This view could not be opened. Reload the page and try again.'), { bad: true }); }
};
$('over').append(el('div', { id: 'progress', role: 'status', hidden: true }, el('span', tx('Loading the map')), el('div', el('i'))), el('div', { id: 'hint', hidden: true }), el('div', { id: 'sights', role: 'status', hidden: true }), el('div', { id: 'notice', role: 'status', hidden: true }), el('button.sign', { type: 'button', id: 'write-back', hidden: true, onclick: () => edit('back', 'message-field') }, tx('Write a message here')), el('div.dock', app.ways('three'), el('div.views', { role: 'group', 'aria-label': tx('View') }, [['whole', tx('Whole piece'), 'start', tx('Whole#view')], ['above', tx('From above'), 'top', tx('Above#view')], ['side', tx('From the side'), 'side', tx('Side#view')], ['close_up', tx('Close-up'), 'close', tx('Close#view')], ['flip', tx('The back'), 'back', tx('Behind')]].map(([i, t, v, short]) => el('button', { type: 'button', title: t, 'aria-label': t, 'data-view': v, onclick: () => { if (v === 'close') { closeUp(); return; } noSights(); const to = v === 'back' && viewer.below ? 'start' : v; viewer.moved = to !== 'start'; viewer.view(to, 700); } }, icon(i), el('small', short))), el('button', { type: 'button', id: 'apart', hidden: true, title: tx('Take it apart'), 'aria-label': tx('Take it apart'), onclick: () => app.takeApart() }, icon('apart'), el('small', tx('Parts#view'))))));
/** Whoever looks at the empty back sees at once that words can stand there. */
const backSign = () => { $('write-back').hidden = !(viewer?.below && document.body.dataset.screen === 'edit' && !store.d.message.trim() && document.activeElement?.id !== 'message-field'); };
document.addEventListener('focusin', () => backSign());
/** "Close" goes to the best known place of the map first; pressed again, or with the arrows beside its name, to the next one. Without names it shows where most is to be seen. */
const FIRST = { sight: 0, stand: 0, peak: 0 }, sights = () => (state.names?.items || []).filter(i => i.at && inPicture(state.layout, i.at[0], i.at[1], 2)).sort((a, b) => (FIRST[a.kind] ?? 1) - (FIRST[b.kind] ?? 1) || (b.score || 0) - (a.score || 0));
let sight = -1;
function closeUp(step = 1) {
  if (!state.land) return; const l = sights(), all = viewer.lay.full, wide = Math.max(all[2] - all[0], all[3] - all[1]); if (!l.length && kindOf(store.d) === 'building') { const m = [(all[0] + all[2]) / 2, (all[1] + all[3]) / 2]; l.push({ name: store.d.title || tx('The building'), at: m, near: wide * 1.05, part: 0.42 }); const t = (viewer.tops || []).slice().sort((a, b) => b[2] - a[2])[0]; if (t) l.push({ name: tx('The highest tower'), at: t, near: wide * 0.55, part: 0.8 }); } const n = l.length; if (sight >= n) sight = -1; sight = n ? (sight + step + n) % n : -1; const p = n ? l[sight].at : spot(70, 45), b = (i, t, by) => el('button.icon', { type: 'button', title: t, 'aria-label': t, onclick: () => closeUp(by) }, icon(i, 20)), e = $('sights');
  const z = groundAt(p), q = n ? l[sight] : {}; viewer.moved = true; viewer.view('close', 900, [p[0], p[1], q.part ? z + Math.max(0, Math.max(0, ...(viewer.tops || []).map(t => t[2])) - z) * q.part : z], q.near); $('hint').hidden = true; e.hidden = !n; if (n) e.replaceChildren(...[n > 1 && b('left', tx('The place before'), -1), el('b', l[sight].name), n > 1 && b('right', tx('The next place'), 1)].filter(Boolean));
}
const noSights = () => { sight = -1; const e = $('sights'); if (e) e.hidden = true; };
/** A resin map can be taken apart, to see what gets glued in where. */
function apart() { const on = !!state.layout?.resin && !!state.resin, b = $('apart'), t = viewer.apart > 0.5 ? tx('Put it together') : tx('Take it apart'); b.hidden = !on; b.title = t; b.setAttribute('aria-label', t); b.setAttribute('aria-pressed', viewer.apart > 0.5); if (!on) viewer.apart = 0; }
app.takeApart = on => { const v = viewer.open(on); setTimeout(apart, 950); return v; };
const groundAt = app.groundAt = p => viewer.ground({ origin: { x: p[0], y: p[1], z: 900 }, direction: { x: 0, y: 0, z: -1 } })?.[2] ?? 6;

try { viewer = app.viewer = new Viewer($('view'), { touch: () => { if ($('hint').dataset.kind === 'tip') $('hint').hidden = true; }, pickName: it => { if (document.body.dataset.screen === 'edit') nameCard(app, it); }, pickBack: () => { edit('back', 'message-field'); }, turned: () => backSign(), pickText: t => { if (document.body.dataset.screen === 'edit') textCard(app, t)?.focus({ preventScroll: true }); else fieldOf(t); }, canPick: () => document.body.dataset.screen === 'edit' && !!(state.places || state.busy), pickPlace: (hit, e) => card.pick(hit, e), pickRole: (r, e) => { card.close(); if (document.body.dataset.screen === 'edit') setTimeout(() => app.pickColour([r], { x: e.clientX, y: e.clientY }), 20); }, margin: (w, h) => document.body.dataset.screen === 'edit' ? document.body.dataset.hand ? { t: w > 600 ? 70 : 56, r: 0, b: ($('brushbar')?.offsetHeight || 130) + 66, l: 0 } : { t: w > 600 ? 66 : 46, r: w > 600 ? 0 : 50, b: (w > 600 ? 74 : 52) + (!state.hinted || !$('hint').hidden && $('hint').dataset.kind === 'tip' ? 48 : 0), l: 0 } : { t: w > 600 ? 40 : 50, r: 10, b: 14, l: 0 }, lost: on => { state.gone = on; tooLong(); } }); }
catch (e) { console.error(e); $('view').replaceChildren(el('p.nogl', tx('Your browser cannot show 3D here. Turn on hardware acceleration or try another browser.'))); throw e; }
engine = app.engine = new Engine({ part, progress, done, error: failed }); card = app.card = new Card(app); plusSigns(app);
/** Which part of the settings a value belongs to: said after "Undo", so that nobody has to look for what has changed. */
const PLACE = { title: 'text', subtitle: 'text', paint: 'paint', frame: 'text', units: 'text', route: 'route', trim: 'route', routeWidth: 'route', area: 'area', zoom: 'area', turn: 'area', border: 'area', shape: 'shape', size: 'shape', style: 'style', height: 'style', show: 'style', detail: 'detail', resin: 'detail', tiles: 'tiles', join: 'tiles', keys: 'tiles', palette: 'colours', colors: 'colours', maxColors: 'colours', only: 'colours', names: 'names', marks: 'places', tour: 'places', back: 'back', message: 'back' };
const turned = (d, why) => { const was = why === 'undo' ? store.future.at(-1) : store.past.at(-1); if (!was || document.body.dataset.screen !== 'edit') return; const what = [...new Set(Object.keys(PLACE).filter(k => JSON.stringify(d[k]) !== JSON.stringify(was[k])).map(k => PLACE[k]))].map(id => PARTS.find(p => p[0] === id)?.[1]).filter(Boolean), list = what.length > 3 ? tx('several settings') : what.join(', '); if (list) toast(why === 'undo' ? tx('Taken back: {what}', { what: list }) : tx('Done again: {what}', { what: list }), { ms: 2200 }); };
/** What the page knows about a map beside its design: what kind of land it is, and words for its frame. It comes back when "Undo" leads to the map before. */
const known = new WeakMap(), ABOUT = ['kind', 'plain', 'second', 'fileTitle', 'auto', 'focus']; let mapNow = null;
function about(why) { const { first } = store, back = why === 'undo' || why === 'redo'; if (back && first !== mapNow && known.has(first)) Object.assign(state, known.get(first)); else known.set(first, Object.fromEntries(ABOUT.map(k => [k, state[k]]))); mapNow = first; }
store.on((d, why) => { about(why); if (state.coat && state.coat !== coatOf(d.paint)) { viewer.strip(); state.coat = ''; } recolour(); panel?.sync(); bar(); backSign(); if (why === 'undo' || why === 'redo') turned(d, why); const k = unlined(d), same = k === lined && why !== 'open' && (state.painting || !painted(d)); lined = k; if (same) { if (state.savings && !state.busy) state.savings.key = JSON.stringify(d); if (!/^stroke/.test(why)) coat(); return; } if (why === 'open' || why === 'undo' || why === 'redo') build.now(); else build(); });

for (const t of ['dragover', 'dragenter']) addEventListener(t, e => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); document.body.classList.add('drop'); } });
addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('drop'); }); addEventListener('drop', e => { e.preventDefault(); document.body.classList.remove('drop'); const f = [...(e.dataTransfer?.files || [])]; if (f.length && !card.takes(f)) openFiles(f); });
addEventListener('keydown', e => { if (!(e.ctrlKey || e.metaKey) || document.activeElement?.matches('textarea, input:not([type=checkbox], [type=radio], [type=range], [type=file], [type=color])')) return; const k = e.key.toLowerCase(); if (document.querySelector('dialog[open]')) { if (map?.box.open && k === 'z' && !e.shiftKey) { e.preventDefault(); map.undo(); } return; }      // the map behind a window stays as it is
  if (k === 'z' && !e.shiftKey) { e.preventDefault(); store.undo(); } else if (k === 'y' || k === 'z') { e.preventDefault(); store.redo(); } });
/** What lies over the page without a step of its own in the history: a window, a list of colours or a card. The room, the photo and the basket have one. */
const onTop = () => { if (document.querySelector('dialog.room[open], dialog.shot[open], dialog.bk[open]')) return null; const p = document.getElementById('picker'), d = [...document.querySelectorAll('dialog[open]')].at(-1); return p?.matches(':popover-open') ? () => p.hidePopover() : d ? () => map?.box === d ? map.close() : d.close() : card && !card.box.hidden ? () => card.close(true) : null; };
let forth = 0;      // "Back" closes what lies on top, and then the page goes forward again to where it was
addEventListener('popstate', () => {
  if (forth) { clearTimeout(forth); forth = 0; if (/^#find/.test(location.hash)) history.replaceState(history.state, '', location.pathname + location.search); return; }
  const top = !location.hash && onTop(); if (top) { forth = setTimeout(() => { forth = 0; }, 600); history.forward(); top(); return; }
  if (location.hash.length > 3) { fromLink(); return; } const on = document.body.dataset.screen === 'edit', s = history.state; if (on && !s?.edit) app.home(); else if (s?.edit && !demo) { if (!on) edit(s.part); else if (narrow.matches) { if (s.part) panel.show(s.part); else panel.close(); } } });
addEventListener('hashchange', () => fromLink());

/** A new map from words (the ones in llms.txt), for links and for assistants in a browser: await trailtile.make({ via: ['Štrbské Pleso', 'Rysy'], way: 'return' }) */
app.make = words => told(words, null);
/** Changes the map that is open: await trailtile.change({ palette: 'night', title: 'Rysy' }) */
app.change = words => { if (document.body.dataset.screen !== 'edit') throw new Error('No map is open. Use trailtile.make first.'); return told(words, structuredClone(store.d)); };
async function told(words, base) {
  edit(); $('progress').hidden = false; const on = (t, v) => { $('progress').hidden = false; progress(t, v); }; halt(); const job = starting = new AbortController(); let there = false; on(tx('Looking up the places'), 0.1); if (!base) hold(true);
  try {
    const { designFrom } = await import('../core/words.js'), r = await designFrom(words, { on: (t, v) => on(said(t), v), base, speak: lang }), auto = !r.design.title; if (job !== starting) return ''; hold(false); if (!base) r.design = { ...mine(r.design), ...words.format && { comma: r.design.comma } }; there = true; app.open(r.design, base ? panel.part : undefined); state.auto = auto; if (!base) lookAt({ style: r.guess });
    const [a, b] = [r.places[0], r.places.at(-1)]; if (!base && a) toast(a === b ? tx('Map around {a}', { a: a.name }) : a.name === b.name || words.way === 'loop' ? tx('Loop from {a}', { a: a.name }) : words.way === 'return' ? tx('Route from {a} to {b} and back', { a: a.name, b: b.name }) : tx('Route from {a} to {b}', { a: a.name, b: b.name })); for (const n of r.notes) if (!/^(Route|Map around)/.test(n)) toast(said(n.replace(/^Trail: /, '')));
    await settled(); return [...r.notes.map(said), app.summary(false), tx('Names on the map: {names}', { names: (state.names?.items || []).filter(i => i.cap).map(i => i.name).join(', ') || tx('none') })].join('\n');
  } catch (e) { if (!there && job !== starting) return ''; hold(false); $('progress').hidden = true; if (demo) app.home(); throw e; }      // no map was open before: back to the start page
}
/** Waits until nothing is being built any more. */
const settled = () => new Promise(ok => { const t0 = performance.now(), f = () => performance.now() - t0 > 600 && !state.busy && !state.looking || performance.now() - t0 > 90000 ? ok() : setTimeout(f, 100); f(); });

/** #d=... a complete design (with &tab=... after a change of the language: then its numbers and double names follow the language too); #via=Place|Place&title=... a map described in words; #example=... */
async function fromLink() {
  const h = location.hash.slice(1); if (!h) return false; if (/^guide\b/.test(h)) { history.replaceState(history.state, '', location.pathname + location.search); if (h.length > 6) startWalk(app, h.slice(6)); else guideBox(app); return false; } if (/^find\b/.test(h)) { findRun(app, h.slice(5)); return false; } if (/^basket\b/.test(h)) { basketPage(app, h.slice(7)); return false; } if (/^popular\b/.test(h)) { history.replaceState(history.state, '', location.pathname + location.search); app.home(); app.popular(h.slice(8)); return false; } const q = new URLSearchParams(h), no = () => { if (document.body.dataset.screen !== 'edit') history.replaceState(null, ''); return false; }; history.replaceState({ edit: true }, '', location.pathname + location.search);
  if (q.get('d')) { try { const d = unpack(q.get('d')), tab = q.get('tab') in OLD || app.partName(q.get('tab')) ? q.get('tab') : ''; app.open(tab ? mine(d) : d, tab); return true; } catch { toast(tx('This link is incomplete, so the map could not be opened.'), { bad: true }); return no(); } }
  if (q.get('example')) return app.example(q.get('example')) || no(); if (q.get('ready')) return await app.openReady(q.get('ready')) || no();
  if (['via', 'place', 'trail', 'line'].some(k => q.has(k))) { try { await app.make(Object.fromEntries(q)); return true; } catch (e) { toast(said(e.message), { bad: true }); app.home(); return no(); } }
  return no();
}
bar();
/** Somebody loads the page anew while a map is open: it is still open afterwards. Not when it never got ready the last time, so that nobody is caught in a map that breaks the page. */
function goOn() {
  if (location.hash || !history.state?.edit) return false; const d = lastDesign(); let stuck = true; try { stuck = !!sessionStorage.getItem('trailtile.opening'); sessionStorage.setItem('trailtile.opening', '1'); } catch { /* no such store: the start page */ }
  if (!d || stuck) { history.replaceState(null, ''); try { sessionStorage.removeItem('trailtile.opening'); } catch { /* it stays */ } return false; } let id = ''; try { id = sessionStorage.getItem('trailtile.ready') || ''; } catch { /* nothing is kept */ } app.open(d, narrow.matches ? undefined : history.state.part); if (id) readyMap(id).then(t => { if (!t || app.readyOf()) return; readies.set(store.first, t); noted(t); panel.sync(); }).catch(() => {}); return true;
}
(async () => {
  if (!await fromLink() && !goOn() && demo) store.quiet = true;
})();
void clean;
