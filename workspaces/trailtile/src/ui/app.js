// Ties the page together: the design, the engine in its worker, the 3D view and the settings.
import { el, icon, copy, save, toast, debounce, narrow, touch, Tap } from './dom.js';
import { tx, said, num, filament, lang, comma, chosen, other, speak, LANGS } from './lang.js';
import { Store, lastDesign, amendLast, linkTo } from './store.js';
import { Engine } from './engine.js';
import { Viewer } from './viewer.js';
import { Panel, colourPicker, hoursText, money } from './panels.js';
import { Card } from './card.js';
import { around } from './marks.js';
import { startPage, aboutPage, claudeBox, printedBox, logo, whole } from './pages.js';
import { blank, clean, pack, unpack, colorsOf, filaments, choiceKey, ROLE_IDS, DETAIL, SHAPES } from '../core/design.js';
import { guideBox, hasGuide, partOf } from './guide.js';
import { findRun, found } from './findrun.js';
import { packRoute, unpackRoute, lineLength } from '../core/route.js';
import { runsFrom } from '../core/open.js';
import { fromRuns, titleIdeas } from '../core/begin.js';
import { busiest } from '../core/spot.js';
import { fileName } from '../core/files.js';
import { Placement, distM } from '../core/geo.js';
import { isBuilding, spanOf } from '../core/data.js';
import { within } from '../core/terrain.js';
import { EXAMPLES } from './examples.js';
import { CONFIG } from '../../config.js';

const $ = id => document.getElementById(id), store = new Store(), state = { layout: null, land: null, frame: null, names: null, used: null, busy: false, looking: false, prices: new Map(), last: null, auto: false };
const app = window.trailtile = { store, state, config: CONFIG }, small = navigator.deviceMemory <= 4 || matchMedia('(pointer: coarse)').matches;      // phones get fewer windows on their houses, because they have less memory
let viewer, engine, panel, map, card, held = null, demo = true;

// ------------------------------------------------------------------ colours and prices
app.plan = () => state.used && filaments(colorsOf(store.d), state.used, store.d.maxColors || 99);
function recolour() { const p = app.plan(), c = colorsOf(store.d); viewer.setColors(Object.fromEntries(ROLE_IDS.map(r => [r, p ? p.colorOf(r) : c[r]]))); }
const priceKey = d => JSON.stringify([d.route?.lines, d.trim, d.area, d.zoom, d.turn, d.shape, d.size, d.style, d.height, d.show, d.routeWidth, d.palette, d.colors, d.maxColors, d.frame.style, d.resin, choiceKey(d)]);
app.estimate = k => (state.prices.get(priceKey(store.d)) || state.last)?.[k];
function keepPrices(m) {
  const k = priceKey(store.d), old = state.prices.get(k) || {}, now = {}; for (const q of Object.keys(DETAIL)) now[q] = q === store.d.detail ? { ...m.estimate[q], exact: true } : old[q]?.exact ? old[q] : m.estimate[q];
  state.prices.set(k, now); if (state.prices.size > 40) state.prices.delete(state.prices.keys().next().value); state.last = now;
}

// ------------------------------------------------------------------ building
const quality = () => Math.min(2200, Math.max(1100, Math.round(Math.max(innerWidth, 900) * Math.min(devicePixelRatio || 1, 2) * 0.9)));
app.small = small; app.tryAgain = () => tryAgain();
/** state.placed: the list of buildings (state.places) belongs to the map on the screen. A map without its single houses may be there long before them. */
const build = debounce(() => { state.busy = true; state.placed = false; engine.build(store.d, state.paint ||= quality(), small, state.again); state.again = false; wait(); }, 90), tryAgain = () => { state.again = true; build.now(); };
let slow; function wait() { clearTimeout(slow); slow = setTimeout(() => { if (state.busy) $('progress').hidden = false; }, 350); }
function progress(text, v) { const p = $('progress'); p.querySelector('span').textContent = text || tx('Almost ready'); p.querySelector('i').style.transform = `scaleX(${Math.max(0.03, Math.min(1, v || 0))})`; }
const calm = () => { state.busy = false; state.placed = true; clearTimeout(slow); $('progress').hidden = true; };

/** A new outline waits for its land, so the old map does not stand in the new frame for a moment. */
function settle() { if (!held) return; viewer.setLayout(held.layout); viewer.setFrame(held.frame || state.frame); viewer.setBack(held.back || state.back); held = null; }
const leave = () => { card.close(); viewer.clear(); engine.forget(); held = null; state.last = state.told = state.places = state.guess = state.credits = state.measured = state.real = null; };
function part(name, v, now = true) {
  if (name === 'layout') { state.layout = v; if (viewer.lay) held = { layout: v }; else viewer.setLayout(v); panel?.c.sync(); return; }
  if (name === 'frame') { state.frame = v; panel?.warnings?.(); tooLong(); if (held) held.frame = v; else viewer.setFrame(v); return; }
  if (name === 'back') { state.back = v; panel?.warnings?.(); if (held) held.back = v; else viewer.setBack(v); return; }
  if (name === 'land') {
    state.land = v; viewer.facets = ['facets', 'steps'].includes(store.d.style); if (held) { settle(); viewer.setRoute(null); viewer.setNames({ items: [], meshes: [] }); viewer.setCity(null); } recolour(); viewer.setLand(v); return;
  }
  settle();
  if (name === 'route') viewer.setRoute(v); if (name === 'buildings') viewer.setCity(v); if (name === 'blocks') viewer.addCity(v); if (name === 'resin') { state.resin = v; viewer.setResin(v); panel?.resin?.(); }
  if (name === 'names') { state.names = v; viewer.setNames(v); if (now) nameIt(); panel?.fresh(); }
  if (name === 'places') { state.places = v; state.placed ||= now; if (now) card.renew(v.list); panel?.places?.(); if (now && v.near) firstPick(); if (now && state.guess) { if (v.near) wholeHouse(); else state.guess = null; } }
}
/** A text that was just changed must be in sight: the far side of the frame often hides behind the mountains, so the view goes up for a moment. */
function reveal() {
  const now = { shape: state.layout.shape, texts: state.frame.texts }, was = state.told; state.told = now; if (was?.shape !== now.shape || panel?.tab !== 'frame' || document.body.dataset.screen !== 'edit') return;
  const fresh = now.texts.filter(t => !was.texts.some(o => o.slot === t.slot && o.text === t.text)); if (fresh.length && !fresh.some(t => viewer.seen(t))) { viewer.view('top', 900); viewer.raised = true; }
}
function done(m) { settle(); viewer.whole(!!state.layout?.resin); apart(); reveal(); if (!m.later) calm(); state.credits = m.credits || []; state.measured = m.measured || null; state.real = m.real; if (!m.later) tooLong(); nameIt(); state.used = m.used; state.savings = { key: JSON.stringify(store.d), list: m.savings }; keepPrices(m); recolour(); panel?.fresh(); $('poster')?.remove(); app.ready = true; compare(); if (!m.later) card.ready(); }
function failed(e) { calm(); card.ready(); $('poster')?.remove(); toast(e.message, { bad: true, action: tx('Try again'), onaction: tryAgain }); }

// ------------------------------------------------------------------ Standard and Fine side by side
const sameKey = () => { const { detail, ...d } = store.d; return JSON.stringify(d); };
/** Takes a picture of one spot of this map in two levels of detail. It runs by itself while the Print tab is open; phones wait for a tap. */
const compare = debounce(async asked => {
  const key = sameKey(), d = store.d; if (panel?.tab !== 'print' || document.body.dataset.screen !== 'edit' || state.busy || state.looking || !app.ready || state.both?.key === key) return;
  if (small && asked !== true) { state.both = null; panel.both?.(); return; } const o = d.detail === 'fine' ? 'standard' : 'fine', whole = viewer.apart, put = (v = {}) => { state.both = { key, ...v }; panel.both?.(); }; put();
  try {
    const m = await engine.ask('other', { design: { ...d, detail: o }, paintSize: state.paint }); if (sameKey() !== key || state.busy) { if (state.both?.key === key) state.both = null; return; }
    const p = spot(), [lon, lat] = placement().toLonLat(p[0], p[1]), q = placement(m.parts.layout).toMm(lon, lat), z = groundAt(p), near = 50;
    if (whole) { viewer.lift = null; viewer.spread(0); } const pics = { [d.detail]: await viewer.spot([...p, z], near, 760, 420), [o]: await viewer.spot([...q, z], near, 760, 420, m.parts) }; for (const k in state.shots || {}) URL.revokeObjectURL(state.shots[k]); state.shots = Object.fromEntries(Object.entries(pics).map(([k, b]) => [k, URL.createObjectURL(b)])); if (whole) viewer.spread(whole);
    const e = state.prices.get(priceKey(d)); if (e) e[o] = { ...m.estimate, exact: true }; put({ shots: state.shots }); panel.prints?.(); panel.foot();
  } catch (e) { if (state.both?.key === key) state.both = null; if (e.name !== 'AbortError') { console.error(e); put({ failed: true }); } }
}, 500);
app.compare = () => compare.now(true);
const spot = (w, h) => busiest(state.layout, state.land.paint, store.d.route ? unpackRoute(store.d.route).flat().map(p => placement().toMm(p[0], p[1])) : [], w, h);

// ------------------------------------------------------------------ names for the frame
app.titleIdeas = () => demo ? [] : titleIdeas(store.d, state.names?.list || [], state.fileTitle || '').filter(t => t.toLowerCase() !== store.d.title.toLowerCase()).slice(0, 4);
/** Leads from a text on the frame to the field that changes it. */
const fieldOf = t => edit('frame', store.d.frame.text[t.slot] !== undefined ? 'side-' + t.slot : { title: 'title-field', subtitle: 'second-field', flag: 'flag-field', runs: () => document.querySelectorAll('#runs .run')[t.row || 0] || $('runs') }[t.slot] || 'numbers');
/**
 * Says on the map itself when a text was cut or a number is missing while another tab is open; the Frame tab explains it in its own place, together with numbers that are only written shorter.
 * And when the servers with the single houses did not answer, so that nobody takes the plain blocks for the finished piece.
 */
function tooLong() {
  const l = (state.frame?.warnings || []).filter(q => !q.short), edits = document.body.dataset.screen === 'edit', w = edits && panel?.tab !== 'frame' && store.d.frame.style === 'text' ? l.find(q => q.slot === 'title') || l[0] : null, n = $('notice'), plain = edits && (state.real === false || state.real === 'partly') && !state.busy; n.hidden = !w && !plain; n.dataset.kind = plain ? 'plain' : '';
  if (plain) n.replaceChildren(el('span', state.real ? tx('Trees, stairs and lawns are missing, because the map server is busy.') : tx('The detailed houses did not load. These are plain blocks for now.')), el('button', { type: 'button', onclick: () => { n.hidden = true; tryAgain(); } }, tx('Try again')));
  else if (w) n.replaceChildren(el('span', w.slot === 'title' ? tx('The name is too long for this frame.') : w.slot === 'runs' ? tx('Not all runs fit on this frame.') : w.slot === 'facts' ? tx('Not every number fits on this frame.') : tx('A text is too long for this frame.')), el('button', { type: 'button', onclick: () => fieldOf(w) }, tx('Change')));
}
/** The first good name is filled in, so the frame is never empty. */
function nameIt() { if (!state.auto || store.d.title) return; const t = app.titleIdeas()[0]; if (!t) return; state.auto = false; store.amend(d => { d.title ||= t; }); }

// ------------------------------------------------------------------ opening things
/** Opens the settings, at one field if it is named. */
function edit(tab, field) {
  if (document.body.dataset.screen !== 'edit') { document.body.dataset.screen = 'edit'; scrollTo(0, 0); if (history.state?.edit !== true) history.pushState({ edit: true }, '', location.pathname + location.search); viewer.spin = false; viewer.on.moveName = moveName; hint(); }
  if (!panel) { panel = new Panel(app, $('panel')); app.panel = panel; $('panel').addEventListener('focusin', e => { const back = !!e.target.closest('[data-back]'); if (back !== !!viewer.below) { viewer.moved = back; viewer.view(back ? 'back' : 'start', 900); } }); } panel.show(tab || panel.tab || 'route'); bar();
  if (field) setTimeout(() => { const f = typeof field === 'string' ? $(field) : field(); if (!f) return; const more = f.closest('details'); if (more) more.open = true; const i = f.matches('input, select, textarea') ? f : f.querySelector('input'); f.scrollIntoView({ block: 'center' }); i?.focus({ preventScroll: true }); if (i?.type === 'text') i.select(); }, 30);
}
app.edit = edit; app.home = () => { card.close(); document.body.dataset.screen = 'start'; if (!demo) start.again(); viewer.spin = !matchMedia('(prefers-reduced-motion: reduce)').matches; viewer.on.moveName = null; viewer.moved = false; viewer.resize(); scrollTo(0, 0); bar(); };      // the whole piece again, also after a close look

/** The map as somebody who reads this language would make it: its numbers, and which of two local names a place on a border gets. */
const mine = d => ({ ...d, comma, names: { ...d.names, maker: lang === 'en' ? '' : lang } });
/** A new map: keeps the look, forgets what belonged to the old route. Begun on the start page, it also forgets the message on the back, which was for somebody. */
function fresh(change) {
  const from = demo ? mine(blank()) : store.d, b = blank(), d = { ...structuredClone(from), title: '', subtitle: '', route: null, trim: 0, area: null, zoom: 1, turn: 0, names: { ...b.names, plates: from.names.plates, lang: from.names.lang, maker: from.names.maker }, marks: [], tour: { ...from.tour, off: [] }, frame: { ...from.frame, text: {}, runs: [], flag: '' }, message: document.body.dataset.screen === 'edit' ? from.message : '' };
  const was = demo; change(d); demo = false; store.quiet = false; state.auto = !d.title; state.used = null; leave(); store.open(d, !was); return d;
}
/** Heights and a fitting style for a new route, measured in the background. */
async function lookAt({ style = true } = {}) {
  state.looking = true; const lines = JSON.stringify([store.d.route?.lines, store.d.area]); panel?.c.sync();
  try { const r = await engine.ask('look', { design: store.d }); if (JSON.stringify([store.d.route?.lines, store.d.area]) !== lines) return; state.looking = false; store.amend(d => { if (d.route) { d.route.climb ??= r.climb; d.route.ele ??= r.ele; } if (style && r.style && ['relief', 'city'].includes(d.style)) d.style = r.style; }); } catch { /* the map works without */ } finally { state.looking = false; panel?.c.sync(); }
}
const picker = el('input', { type: 'file', id: 'run-file', multiple: true, hidden: true, 'aria-label': tx('Run file'), onchange: () => { const f = [...picker.files]; picker.value = ''; if (f.length) openFiles(f); } }); document.body.append(picker); app.chooseFile = () => picker.click();
const which = async list => (await import('./pickrun.js')).pickRun(list, { miles: store.d.units === 'mi' });      // only for a ZIP file with many runs
async function openFiles(files) {
  const runs = []; for (const f of files.slice(0, 20)) { try { runs.push(...await runsFrom(f, which)); } catch (e) { const why = said(e.message); toast(files.length > 1 ? `${f.name}: ${why}` : why, { bad: true, ...!document.querySelector('dialog.finder') && { action: tx('Help'), onaction: () => findRun(app) } }); } } if (!runs.length) return; found();
  const r = fromRuns(runs, demo ? comma : store.d.comma); state.fileTitle = r.title; fresh(d => { d.route = r.route; d.title = r.title; d.frame.runs = r.runs; }); edit('route'); lookAt();
  if (r.runs.length) toast(tx('The same route {n} times: the frame lists every run.', { n: r.runs.length }), { action: tx('Change'), onaction: () => { edit('frame'); document.getElementById('runs').scrollIntoView({ block: 'center' }); } });
}
app.openFiles = openFiles; app.measure = () => lookAt({ style: false });
app.openMap = async (mode, o) => { if (!map) { const { MapBox } = await import('./map.js'); map = app.map = new MapBox(app); } map.open(mode, o); };
/** A map of one building: p is what the search found, or a building whose size is known, {name, lon, lat, size, h}. */
app.building = p => {
  const b = p.box, at = b ? [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2] : [p.lon, p.lat], one = { at, size: p.size || spanOf(p) || 40, h: p.h }; state.fileTitle = p.title || p.name;
  fresh(d => { d.style = 'city'; d.title = p.title || p.name; d.area = { center: at.map(v => +v.toFixed(6)), width: around(one).only }; }); state.focus = one; state.guess = p.size ? null : { id: p.id, point: !b }; edit('route');
};
/** The search does not know how high a building is, and an address is only a point to it. Once the map is there, the building itself decides how much it shows. */
async function wholeHouse() {
  const { id, point } = state.guess; state.guess = null; const [x, y] = app.toMm(...store.d.area.center), { place: q } = await engine.ask('pick', { x, y }).catch(() => ({})), a = store.d.area; if (!q || !a || q.id !== id && !point || distM(q.at, a.center) > q.size) return; state.focus = q;
  const w = around(q).only; if (Math.abs(w / a.width - 1) > 0.12 || distM(q.at, a.center) > w * 0.08) store.amend(d => { d.area = { center: q.at, width: w }; });
}
app.fromMap = ({ lines, changed, anew = false, area, turn, place, name = '' }) => {
  const one = area && area.width < 2500 && place && isBuilding(place) && distM(area.center, [place.lon, place.lat]) < area.width / 2;      // somebody looked for a building, and it is on this map
  const km = Math.round(lines.reduce((s, l) => s + lineLength(l), 0) / 10) / 100, route = lines.length ? packRoute(lines, { km, climb: null, seconds: null, date: null, ele: null }) : null; if (!route && !area) return;
  const begin = demo || anew || (!store.d.route && !!route); if (demo || changed) { if (!route) state.fileTitle = place?.name || ''; else state.fileTitle = name.length <= 28 ? name : ''; const put = d => { if (route && !begin && d.route) { route.seconds = d.route.seconds; route.date = d.route.date; } d.route = route; d.area = area; if (one) d.style = 'city'; if (turn !== null) d.turn = turn; }; if (begin) fresh(d => { put(d); if (!route && place) d.title = place.name; }); else { store.change(d => { put(d); d.names.move = {}; if (!area) { d.area = null; d.zoom = 1; } }); } }
  else store.change(d => { if (area) { d.area = area; d.turn = turn; if (one) d.style = 'city'; } });
  if (one) state.focus = { at: [place.lon, place.lat], size: spanOf(place) || 40 }; edit('route'); lookAt({ style: !one });
};
app.open = (d, tab) => { const was = demo; demo = false; state.auto = false; state.fileTitle = ''; state.used = null; leave(); store.quiet = false; store.open(d, !was); edit(tab); };
app.example = id => { const e = EXAMPLES.find(q => q.id === id); if (e) app.open(mine(unpack(e.design)), 'look'); return !!e; };

// ------------------------------------------------------------------ working in the 3D view
function hint(text, cancel) {
  if (text === undefined) { if (!state.hinted) { state.hinted = true; const city = store.d.style === 'city'; tip(touch ? city ? tx('Tap a building to change it.') : tx('Tap any part to recolour it.') : city ? tx('Drag to turn, scroll to zoom. Click a building or a part to change it.') : tx('Drag to turn, scroll to zoom. Click any part to change its colour.')); } return; }
  const h = $('hint'); h.dataset.kind = text ? 'ask' : ''; h.hidden = !text; h.replaceChildren(el('span', text || ''), cancel ? el('button', { type: 'button', onclick: cancel }, tx('Cancel')) : '');
}
/** A line that goes away by itself. */
let tips; function tip(text) { const h = $('hint'); h.dataset.kind = 'tip'; h.hidden = false; h.replaceChildren(el('span', text)); clearTimeout(tips); tips = setTimeout(() => { if (h.dataset.kind === 'tip') h.hidden = true; }, 9000); }
/** Said once, on the first map with single buildings. */
function firstPick() { const KEY = 'trailtile.picked', h = $('hint'); if (document.body.dataset.screen !== 'edit' || !card.box.hidden || !h.hidden && h.dataset.kind === 'ask') return; try { if (localStorage.getItem(KEY)) return; localStorage.setItem(KEY, '1'); } catch { if (state.picked) return; state.picked = true; } tip(tx('{Tap} a building to mark it.', { Tap })); }
const placement = (L = state.layout) => { const b = L.box; return new Placement(L.center, L.scale, store.d.turn, [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]); };
app.inMap = (lon, lat) => { if (!state.layout) return false; const p = placement().toMm(lon, lat); return within(state.layout.inner, p[0], p[1], 1); }; app.toMm = (lon, lat) => placement().toMm(lon, lat); app.toLonLat = (x, y) => placement().toLonLat(x, y);
/** The building that this map is about, with its size and height in metres: the one that somebody chose, else the best known one in the middle, or null. */
app.focus = () => {
  const a = store.d.area, f = state.focus, L = state.layout; if (!a || a.width > 6000) return null; if (f && distM(f.at, a.center) < Math.max(30, f.size / 2)) return f; if (!L || !state.places) return null;
  const [x, y] = app.toMm(...a.center), in_ = state.places.list.filter(p => p.kind !== 'bridge' && Math.hypot(p.x - x, p.y - y) < p.size * L.scale * 0.4); return in_.sort((p, q) => q.fame - p.fame)[0] || null;
};
app.placeText = (text, then) => { const stop = () => { viewer.on.place = null; hint(''); }; viewer.view('top'); hint(tx('{Tap} where \u201c{text}\u201d belongs.', { Tap, text }), stop); viewer.on.place = p => { stop(); then(...placement().toLonLat(p[0], p[1])); }; $('stage').scrollIntoView({ block: 'nearest' }); };
function moveName(it, dx, dy) { const L = state.layout, W = L.box[2] - L.box[0], r = v => Math.round(v * 100) / 100; store.change(d => { d.names.move[it.id] = [r((it.x + it.w / 2 + dx - it.at[0]) / W * 100), r((it.y + it.h / 2 + dy - it.at[1]) / W * 100), ...(it.cut ? [it.cut] : [])]; if (!/^(own|mark):/.test(it.id) && !d.names.on[it.id]) { d.names.on[it.id] = true; const auto = state.names.items.filter(i => !d.names.on[i.id] && !/^(own|mark):/.test(i.id)).length; d.names.count = auto; } }); }
app.pickColour = (roles, anchor) => { const g = app.plan()?.groups.find(q => q.roles.includes(roles[0])); viewer.highlight(roles[0]); colourPicker(app, g ? g.roles : roles, anchor, roles.length === 1 ? roles : null); };
app.tabShown = id => { card?.close(); tooLong(); if (id === 'print') compare(); if (id !== 'frame' && (viewer?.below || viewer?.raised)) viewer.view('start', 900); if (id !== 'names' && viewer?.on.place) { viewer.on.place = null; hint(''); } };

// ------------------------------------------------------------------ results
app.link = () => linkTo(store.d);
app.copyLink = async () => { const u = app.link(); if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title: store.d.title || CONFIG.name, url: u }); return; } catch (e) { if (e.name === 'AbortError') return; } } toast(await copy(u) ? tx('Link copied. It opens exactly this map.') : tx('The link could not be copied.')); };
app.download = async what => {
  const d = store.d; if (!state.layout) return;
  if (what === 'png') { save(await viewer.picture(2400, 1800), fileName(d, 'png')); return; } if (app.making) return; app.making = true;
  const show = (t, v) => { $('progress').hidden = false; progress(t, v); }; show(tx('Preparing the file'), 0.02);
  try { const r = await engine.ask('make', { design: d, what, title: d.title || tx('Map') }, show); const name = fileName(d, what); save(new Blob([r.file], { type: name.endsWith('.zip') ? 'application/zip' : 'model/3mf' }), name); if (what === '3mf') printedBox(app); }
  catch (e) { toast(e.message, { bad: true }); } app.making = false; if (!state.busy) $('progress').hidden = true;
};
app.summary = (link = true) => { const d = store.d, e = app.estimate(d.detail), p = app.plan(); return [tx('Map: {title}', { title: (d.title || tx('untitled')) + (d.subtitle ? ', ' + d.subtitle : '') }), tx('Size: {size} mm, {shape}', { size: d.size, shape: tx(SHAPES[d.shape].label).toLowerCase() }), DETAIL[d.detail].resin ? tx('Detail: resin, with coloured parts from a {n} mm nozzle', { n: num(DETAIL[d.resin.nozzle].nozzle, 1) }) : tx('Detail: {detail} ({n} mm nozzle)', { detail: tx(DETAIL[d.detail].label), n: num(DETAIL[d.detail].nozzle, 1) }), e && tx('Estimate: about {price}, {hours}, {g} g', { price: money(e.price), hours: hoursText(e.hours), g: num(e.grams) }), p && tx('Colours: {list}', { list: p.groups.map(g => filament(g.name)).join(', ') }), ...(link ? ['', app.link()] : [])].filter(v => v !== undefined && v !== null).join('\n'); };
app.order = async () => { const all = app.summary(), subject = tx('{site} order: {title}', { site: CONFIG.name, title: store.d.title || tx('map') }); let body = all; if (encodeURIComponent(all).length > 1700) { await copy(all); body = tx('I would like to order this map. (Please paste here: the order was copied for you.)') + '\n\n'; toast(tx('The order is copied. Paste it into the email.')); } location.href = `mailto:${CONFIG.orderEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`; };

// ------------------------------------------------------------------ the page around it
function bar() {
  const e = document.body.dataset.screen === 'edit', b = (i, t, f, off, text = '') => el('button', { type: 'button', class: text, title: t, 'aria-label': t, disabled: off, onclick: f }, icon(i), text && el('span', t));
  const up = whole && !e && tx('All studios on {site}', { site: whole.name });
  $('bar').replaceChildren(el('div.brand', up && el('a.whole', { href: whole.href, title: up, 'aria-label': up }, el('i', whole.name[0]), el('b', whole.name)), el('button.logo', { type: 'button', onclick: () => { app.home(); if (history.state?.edit) history.pushState(null, '', location.pathname + location.search); }, 'aria-label': tx('{name}, start page', { name: CONFIG.name }) }, logo(), el('b', CONFIG.name))), el('nav', e && b('undo', tx('Undo'), () => store.undo(), !store.past.length), e && b('redo', tx('Redo'), () => store.redo(), !store.future.length), e && b('link', tx('Share'), () => app.copyLink(), false, 'withtext'), b('plug', tx('Use with Claude'), () => claudeBox(app), false, 'withtext'), hasGuide && b('play', tx('How it works'), () => guideBox(e ? partOf(panel?.tab) : ''), false, e ? '' : 'withtext always'),
    el('button.lang', { type: 'button', lang: other, title: LANGS[other], 'aria-label': LANGS[other], onclick: () => speak(other, e ? `#d=${pack(store.d)}&tab=${panel.tab}` : '') }, el('span', LANGS[other]), el('abbr', other.toUpperCase()))));
}
const start = startPage(app, EXAMPLES); app.last = lastDesign; if (chosen) amendLast(mine); $('start').append(start.box); $('about').append(aboutPage(app));
$('over').append(el('div', { id: 'progress', role: 'status', hidden: true }, el('span', tx('Loading the map')), el('div', el('i'))), el('div', { id: 'hint', hidden: true }), el('div', { id: 'notice', role: 'status', hidden: true }), el('div.views', { role: 'group', 'aria-label': tx('View') }, [['whole', tx('Whole piece'), 'start'], ['above', tx('From above'), 'top'], ['side', tx('From the side'), 'side'], ['close_up', tx('Close-up'), 'close'], ['flip', tx('The back'), 'back']].map(([i, t, v]) => el('button', { type: 'button', title: t, 'aria-label': t, onclick: () => { const to = v === 'back' && viewer.below ? 'start' : v; viewer.moved = to !== 'start'; viewer.view(to, 700, to === 'close' ? closeUp() : undefined); } }, icon(i))), el('button', { type: 'button', id: 'apart', hidden: true, title: tx('Take it apart'), 'aria-label': tx('Take it apart'), onclick: () => app.takeApart() }, icon('apart')), el('button.photo', { type: 'button', id: 'photo', title: tx('See your map as a photo of the finished print'), onclick: () => import('./printed.js').then(m => m.openPrinted(app)).catch(() => toast(tx('This view could not be opened. Reload the page and try again.'), { bad: true })) }, icon('camera'), el('span', tx('As printed')))));
function closeUp() { if (!state.land) return [0, 0, 6]; const p = spot(70, 45); return [...p, groundAt(p)]; }
/** A resin map can be taken apart, to see what gets glued in where. */
function apart() { const on = !!state.layout?.resin && !!state.resin, b = $('apart'), t = viewer.apart > 0.5 ? tx('Put it together') : tx('Take it apart'); b.hidden = !on; b.title = t; b.setAttribute('aria-label', t); b.setAttribute('aria-pressed', viewer.apart > 0.5); if (!on) viewer.apart = 0; }
app.takeApart = on => { const v = viewer.open(on); setTimeout(apart, 950); return v; };
const groundAt = app.groundAt = p => viewer.ground({ origin: { x: p[0], y: p[1], z: 900 }, direction: { x: 0, y: 0, z: -1 } })?.[2] ?? 6;

try { viewer = app.viewer = new Viewer($('view'), { touch: () => { if ($('hint').dataset.kind === 'tip') $('hint').hidden = true; }, pickName: () => { edit('names'); }, pickBack: () => { edit('frame', 'message-field'); }, pickText: fieldOf, canPick: () => document.body.dataset.screen === 'edit' && !!(state.places || state.busy), pickPlace: (hit, e) => card.pick(hit, e), pickRole: (r, e) => { card.close(); if (document.body.dataset.screen === 'edit') setTimeout(() => app.pickColour([r], { x: e.clientX, y: e.clientY }), 20); }, margin: (w, h) => document.body.dataset.screen === 'edit' ? { t: w > 600 ? 66 : 44, r: 0, b: w > 600 ? 44 : 50, l: 0 } : !hasGuide || narrow.matches ? { t: w > 600 ? 40 : 50, r: 10, b: 14, l: 0 } : h < 420 ? { t: 46, r: 10, b: 50, l: 0 } : { t: 40, r: Math.min(90, w * 0.11), b: Math.min(h * 0.25, Math.max(60, 76 + (700 - w) * 0.6)), l: 0 }, lost: () => toast(tx('The 3D view was stopped by the browser. Reload the page.'), { bad: true }) }); }
catch (e) { console.error(e); $('view').replaceChildren(el('p.nogl', tx('Your browser cannot show 3D here. Turn on hardware acceleration or try another browser.'))); throw e; }
engine = app.engine = new Engine({ part, progress, done, error: failed }); card = app.card = new Card(app);
store.on((d, why) => { recolour(); panel?.sync(); bar(); if (why === 'open' || why === 'undo' || why === 'redo') build.now(); else build(); });

for (const t of ['dragover', 'dragenter']) addEventListener(t, e => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); document.body.classList.add('drop'); } });
addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('drop'); }); addEventListener('drop', e => { e.preventDefault(); document.body.classList.remove('drop'); const f = [...(e.dataTransfer?.files || [])]; if (f.length && !card.takes(f)) openFiles(f); });
addEventListener('keydown', e => { if (!(e.ctrlKey || e.metaKey) || document.activeElement?.matches('textarea, input:not([type=checkbox], [type=radio], [type=range], [type=file], [type=color])')) return; const k = e.key.toLowerCase(); if (k === 'z' && !e.shiftKey) { e.preventDefault(); store.undo(); } else if (k === 'y' || k === 'z') { e.preventDefault(); store.redo(); } });
addEventListener('popstate', () => { if (location.hash.length > 3) { fromLink(); return; } if (document.body.dataset.screen === 'edit' && !history.state?.edit) app.home(); else if (history.state?.edit && !demo) edit(); });
addEventListener('hashchange', () => fromLink());

/** A new map from words (the ones in llms.txt), for links and for assistants in a browser: await trailtile.make({ via: ['Štrbské Pleso', 'Rysy'], way: 'return' }) */
app.make = words => told(words, null);
/** Changes the map that is open: await trailtile.change({ palette: 'night', title: 'Rysy' }) */
app.change = words => { if (document.body.dataset.screen !== 'edit') throw new Error('No map is open. Use trailtile.make first.'); return told(words, structuredClone(store.d)); };
async function told(words, base) {
  edit(base ? undefined : 'route'); $('progress').hidden = false; const on = (t, v) => { $('progress').hidden = false; progress(t, v); }, wait = v => { $('panel').inert = v; document.body.toggleAttribute('data-wait', v); }; on(tx('Looking up the places'), 0.1); if (!base) wait(true);
  try {
    const { designFrom } = await import('../core/words.js'), r = await designFrom(words, { on: (t, v) => on(said(t), v), base, speak: lang }), auto = !r.design.title; wait(false); if (!base) r.design = { ...mine(r.design), ...words.format && { comma: r.design.comma } }; app.open(r.design, base ? undefined : 'look'); state.auto = auto; if (!base) lookAt({ style: r.guess });
    const [a, b] = [r.places[0], r.places.at(-1)]; if (!base && a) toast(a === b ? tx('Map around {a}', { a: a.name }) : a.name === b.name || words.way === 'loop' ? tx('Loop from {a}', { a: a.name }) : words.way === 'return' ? tx('Route from {a} to {b} and back', { a: a.name, b: b.name }) : tx('Route from {a} to {b}', { a: a.name, b: b.name })); for (const n of r.notes) if (!/^(Route|Map around)/.test(n)) toast(said(n.replace(/^Trail: /, '')));
    await settled(); return [...r.notes.map(said), app.summary(false), tx('Names on the map: {names}', { names: (state.names?.items || []).map(i => i.name).join(', ') || tx('none') })].join('\n');
  } catch (e) { wait(false); $('progress').hidden = true; if (demo) app.home(); throw e; }      // no map was open before: back to the start page
}
/** Waits until nothing is being built any more. */
const settled = () => new Promise(ok => { const t0 = performance.now(), f = () => performance.now() - t0 > 600 && !state.busy && !state.looking || performance.now() - t0 > 90000 ? ok() : setTimeout(f, 100); f(); });

/** #d=... a complete design (with &tab=... after a change of the language: then its numbers and double names follow the language too); #via=Place|Place&title=... a map described in words; #example=... */
async function fromLink() {
  const h = location.hash.slice(1); if (!h) return false; if (h === 'guide') { history.replaceState(history.state, '', location.pathname + location.search); guideBox(); return false; } if (/^find\b/.test(h)) { findRun(app, h.slice(5)); return false; } const q = new URLSearchParams(h), no = () => { if (document.body.dataset.screen !== 'edit') history.replaceState(null, ''); return false; }; history.replaceState({ edit: true }, '', location.pathname + location.search);
  if (q.get('d')) { try { const d = unpack(q.get('d')), tab = ['route', 'look', 'frame', 'names', 'print'].find(t => t === q.get('tab')); app.open(tab ? mine(d) : d, tab || 'look'); return true; } catch { toast(tx('This link is incomplete, so the map could not be opened.'), { bad: true }); return no(); } }
  if (q.get('example')) return app.example(q.get('example')) || no();
  if (['via', 'place', 'trail', 'line'].some(k => q.has(k))) { try { await app.make(Object.fromEntries(q)); return true; } catch (e) { toast(said(e.message), { bad: true }); app.home(); return no(); } }
  return no();
}
bar();
(async () => {
  if (!await fromLink()) { const e = EXAMPLES[0]; if (demo) { store.quiet = true; if (e) store.open(mine(unpack(e.design)), false); viewer.spin = !matchMedia('(prefers-reduced-motion: reduce)').matches; } }
})();
void clean;
