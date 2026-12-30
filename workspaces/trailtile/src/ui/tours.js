// The walks: how every example was made, one walk for each kind of map, and a short look around. tour.js shows them. This file is loaded when somebody asks for the first one.
import { el, icon, save, toast, touch, Tap, narrow } from './dom.js';
import { tx, num, far as long } from './lang.js';
import { Walk, nap } from './tour.js';
import { FITS } from './guide.js';
import { EXAMPLES } from './examples.js';
import { changes, take, rest, allOf, read, sameLand, sameRun, placeOf, gpxOf, RUNS } from './made.js';
import { findRun } from './findrun.js';
import { source } from './sources.js';
import { level, likeText } from './parts.js';
import { textCard } from './quick.js';
import { basket } from './basket.js';
import { mine as printer } from './myprinter.js';
import { STYLES, SHAPES, FRAMES, FONTS, setDetail, sizesOf, blank, clean, unpack, palette } from '../core/design.js';
import { partOf } from '../core/border.js';
import { arrangements, arrange, timesWider } from '../core/tiles.js';
import { wear, looksFor, lookOf, kindOf, KINDS } from '../core/looks.js';
import { layout } from '../core/layout.js';
import { FLAGS } from '../core/flags.js';
import { distM } from '../core/geo.js';
import { unpackRoute } from '../core/route.js';
import { countryAt, widthFor } from '../core/data.js';
import { fit } from '../core/printers.js';
import { PAINTED, LEVELS, addStroke, paintAs } from '../core/handmade.js';

const $ = s => document.querySelector(s), all = s => [...document.querySelectorAll(s)], label = s => $(s)?.closest('label'), field = s => $(s)?.closest('.field') || label(s) || $(s), same = (a, b) => JSON.stringify(a) === JSON.stringify(b), get = (v, ...a) => typeof v === 'function' ? v(...a) : v;
const cm = mm => `${num(mm / 10, 1)} cm`, list = l => l.join(', '), wide = d => (d.area?.width || layout(d).width) * timesWider(d);
const link = (ico, text, onclick) => el('button.link.walk-link', { type: 'button', onclick }, icon(ico, 19), el('span', text));

// ------------------------------------------------------------------ whose map it is
/** What the walk before this one has left in the editor: its own map, and the one of the person that it has put aside. */
let left = null;
/** The open map, when it belongs to the person: a walk that opens another one brings it back. */
function grab({ store, state, panel }) {
  const d = store.d; if (store.quiet || !d.route && !d.area) return null; if (left?.said === JSON.stringify(d)) return left.mine;
  return { d, past: [...store.past], future: [...store.future], part: narrow.matches ? panel?.box.dataset.open : panel?.part, state: { auto: state.auto, kind: state.kind, focus: state.focus, fileTitle: state.fileTitle } };
}
function giveBack(app, w) {
  const m = w.mine, { store } = app; app.open(m.d, m.part || undefined); Object.assign(app.state, m.state); store.past = m.past; store.future = m.future; app.show(); left = null;
  for (const p of basket.drafts()) if (!w.drafts.has(p.id) && (w.here || !w.own || same(clean(unpack(p.d)), m.d))) basket.forget(p.id);      // the map of the walk was only for looking, and the one of the person is open again
}
/** Whether the map that is open now is the one of the walk, and nobody else's. */
const ours = w => w.opened && !w.own && !w.kept && !w.here;

/** Whether this map shows the same run or the same land as the one that the walk is about. */
const fits = (d, own) => !!own && (own.route?.date && d.route?.date ? sameRun(d.route, own.route) : !!own.style && sameLand(d, own));
/**
 * What all walks have in common. tour: { id, title, steps, sample: the map that the walk brings along (of a run its date and its time are enough), goal: the design that comes out at the end, first: the one that it begins with,
 * here: whether it goes on with the map that is open, start: the map that is opened when there is none, place: it begins with a place and not with a run, flag: it wants to know the country }.
 */
const walkOf = tour => ({
  ...tour,
  begin(app, w) {
    w.mine = grab(app); w.drafts = new Set(basket.drafts().map(p => p.id)); w.list = []; w.here = !!w.mine && !!get(tour.here, app); if (w.here) { w.opened = w.own = true; w.d = app.store.d; if (tour.flag) whose(app, w); } else if (tour.start) { w.giving = true; app.open(tour.start); }
    if (tour.goal) w.list = changes(tour.first, tour.goal, MOST);      // until the map is open this is only a guess
  },
  heard(app, w, d, why) {
    if (why === 'open' && (!w.opened || w.giving)) { w.own = !w.giving && !fits(d, tour.sample); if (!w.opened && !w.own) exact(app, tour.goal?.route); w.opened = true; w.giving = w.other = false; } else if (w.opened && /^(open|undo|redo)$/.test(why)) w.other = !sameLand(d, w.d);
    if (w.opened && !w.other) { w.d = app.store.d; if (tour.flag && w.land === undefined) whose(app, w); if (tour.goal && w.step?.early) w.list = w.own ? looksOf(changes(w.d, tour.goal, 9)) : changes(w.d, tour.goal, MOST); }      // the way is settled as soon as somebody goes on from the first picture
    if (ours(w) && !w.other) setTimeout(() => clearTimeout(app.store.timer));      // the page remembers the last map of the person for the next visit, not the one of a walk
  },
  elsewhere: (app, w) => w.other ? tx('Another map is open now.') : '',
  again(app, w) { if (!w.other) return; w.other = false; w.giving = true; app.open(w.d); },
  end(app, w, how) {
    const free = ours(w) && !w.other; if (how === 'keep' || how === 'end') { w.kept = true; if (w.opened && !w.other) app.store.save(); } left = free && !w.kept ? { said: JSON.stringify(app.store.d), mine: w.mine } : null;
    if (how === 'back') giveBack(app, w); if (how === 'own') tour.place ? askPlace() : findRun(app); if ((how === 'left' || how === 'end') && w.mine && free) toast(tx('Your own map is safe.'), { action: tx('Back to my map'), onaction: () => giveBack(app, w), ms: 15000 });
  },
});
const climbOf = app => app.store.d.route?.climb;
/** The country where the map lies, for its flag. */
async function whose(app, w) { w.land = ''; const at = app.store.d.area?.center || unpackRoute(app.store.d.route)[0]?.[0], c = at && await countryAt(at).catch(() => ''); if (FLAGS[c]) w.land = c; }
/** The file of an example holds the route a little less exactly than the example does. So the line is put right before anybody sees it. */
function exact(app, r) { if (r && !same(app.store.d.route, r)) queueMicrotask(() => app.store.amend(d => { d.route = r; })); }
/** Opens the map of a walk. A new map takes over what somebody changed by hand on the one before, but this one shall not. */
async function open(app, w, f) {
  const { born, d } = app.store, was = born.get(d); born.delete(d); w.giving = true; try { await f(); } finally { if (was) born.set(d, was); if (!w.opened) w.giving = false; }
}

// ------------------------------------------------------------------ the beginning
const home = () => { if (document.body.dataset.screen === 'edit') $('.logo').click(); }, askPlace = () => { home(); const q = $('.hello .search input'); scrollTo({ top: 0, behavior: 'smooth' }); q?.focus(); }, opened = (app, w) => !!w.opened;
/** The file of a run, as its app would have saved it: a real recording out of RUNS, or the run of an example. */
const fileOf = async (run, name) => new File([run.file ? await (await fetch(new URL('../../assets/runs/' + run.file, import.meta.url))).blob() : gpxOf(run)], name, { type: 'application/gpx+xml' });
/** Three steps from the start page to a run: its app, the website of that app, the file. from: the app that shows the way; run: the one that is used by everybody without a file. */
function bringRun(from, run, title, says) {
  const s = source(from), site = s.watch || s.name, name = s.file || 'Morning_Run.gpx', window_ = 'dialog.finder', first = () => $(`.plate a[href*="${from}"]`) || $('.plate button'), here = () => !!$(window_)?.dataset.app, finder = app => { if (!here()) findRun(app, from); };
  return [
    { title, words: () => [says, tx('Where is yours? {Tap} the app.', { Tap })], at: '.plate', open: home, box: 'any', early: true, done: (app, w) => w.opened || here(), doit: () => tx('Take {name}', { name: site }), act: async (app, hand) => { await hand.to(first()); await hand.tap(); findRun(app, from); await nap(400); } },
    { title: tx('Get the file#step'), words: () => [touch ? tx('The pictures show where to tap in your app or on its website.') : tx('The yellow button opens the website in a window beside this one. The pictures show where to click there.'), tx('The file is here already, or you have no run? Go on, there is one to try.')], at: () => { const l = all(`${window_} ol.steps > li:not(.catch)`); return l.length ? l : `${window_} .finder-in`; }, box: window_, early: true, free: true, open: finder, done: opened },
    { title: tx('Bring it here'), words: app => [$(`${window_} li.catch.waits`) ? tx('As soon as the file is saved, it opens here.') : $(`${window_} li.catch`) && tx('Choose the file that you have saved.'), run.file ? tx('To try it, take our run. It is a real one, recorded with a watch.') : tx('To try it, take the run of this example.'), $(`${window_} li.catch.waits`) && link('upload', tx('Choose it myself'), () => app.chooseFile()), link('download', tx('Save it as a file'), async () => save(await fileOf(run, name), name))], at: () => $(`${window_} li.catch`) || `${window_} .finder-in`, box: window_, early: true, open: finder, done: opened, doit: tx('Take our run'), act: async (app, hand, w) => { const f = await fileOf(run, name); const to = all(`${window_} li.catch :is(.sign, .link)`).find(b => b.offsetParent); if (to) { await hand.to(to); await hand.tap(); } await open(app, w, () => app.openFiles([f])); } },
  ];
}
/** The search on the start page. p: the place as the search would find it. */
const search = (p, title, words) => ({
  title, words, at: '.hello .search', field: '.hello .search input', open: home, early: true, done: opened, gap: 8,
  act: async (app, hand, w) => { const q = await hand.type('.hello .search input', p.name); await nap(500); await open(app, w, () => { q.value = ''; q.dispatchEvent(new Event('input')); return app.begin(p); }); },
});
/** The first look at the new map. */
const look = (title, words) => ({ title, when: (app, w) => !w.here, words: () => [words, touch ? tx('Turn it with one finger, come closer with two.') : tx('Drag to turn it, scroll to come closer.')], at: '#stage', floor: true, early: true, free: true, open: app => { app.edit(); if (narrow.matches) app.panel.close(); } });

// ------------------------------------------------------------------ single changes
const slider = (part, n) => all(`#part-${part} .field.slide`)[n], range = e => e?.querySelector('input[type=range]');
/** One of several to choose from. */
const choose = (path, name, sel) => e => ({ path, name, value: list([].concat(sel(e)[1])), at: () => label(sel(e)[0]) || $(sel(e)[0]), ok: d => same(read(d, path), read(e, path)), act: h => h.press(sel(e)[0]) });
const write = (path, name, id) => e => ({ path, name, words: true, value: read(e, path), field: '#' + id, at: () => field('#' + id), ok: d => read(d, path).trim() === read(e, path).trim(), act: h => h.type('#' + id, read(e, path)) });
const slide = (path, name, value, find, to, near) => e => ({ path, name, value: value(e), at: () => find(e), ok: d => near(d, e), act: async (h, app) => { await h.slide(range(find(e)), to(e, app.store.d)); } });
/** Everything that has no control of its own here: the hand shows where it stands. */
const put = (path, name, value, at, ok) => e => ({ path, name, value: value(e), at, ok: d => ok ? ok(d, e) : same(read(d, path), read(e, path)), act: async (h, app) => { await h.to(at()); await h.tap(); app.store.change(d => take(d, e, [path])); } });
const far = d => long(wide(d), d.units === 'mi'), across = d => tx('{far} across', { far: far(d) });
/** How a person changes one value of a design: { name, value: in words, at: its control, ok(design): whether it is done, act(hand, app) }. Everything in here is asked for with the design that shall come out. */
const DO = {
  style: choose('style', tx('Style'), e => [`#part-style input[value="${e.style}"]`, tx(STYLES[e.style].label)]),
  height: slide('height', tx('Height'), e => `${Math.round(e.height * 100)}\u202f%`, () => $('#height'), e => e.height, (d, e) => Math.abs(d.height - e.height) < 0.06),
  palette: e => { const m = choose('palette', tx('Colours'), () => [`#part-colours .tiles input[value="${e.palette}"]`, tx(palette(e.palette).label)])(e), box = () => m.at()?.closest('details'); return { ...m, at: () => box()?.open === false ? all('#part-colours .pals-chips, #part-colours .pals-of[open]') : m.at(), ready: async () => { const b = box(); if (b?.open === false) { b.open = true; await nap(80); } } }; },      // one group of them is open at a time, and whoever opens another one may look there in peace
  colors: e => ({ path: 'colors', name: tx('Single colours'), value: list(Object.keys(e.colors).map(r => tx(partOf(e, r)))), at: () => $('#part-colours .colours'), ok: d => Object.keys(e.colors).some(r => d.colors[r]), act: async (h, app) => { for (const r in e.colors) { const b = all('#part-colours .colour').find(b => b.title.split(', ').includes(tx(partOf(e, r)))); if (b) { await h.to(b); await h.tap(); } app.store.change(d => { d.colors[r] = e.colors[r]; }); } } }),
  shape: choose('shape', tx('Shape'), e => [`#part-shape input[value="${e.shape}"]`, tx(SHAPES[e.shape].label)]),
  size: e => sizesOf(e.shape).some(s => s.mm === e.size) ? choose('size', tx('Size'), () => [`#size .sizes input[value="${e.size}"]`, `${tx(sizesOf(e.shape).find(s => s.mm === e.size).label)}, ${cm(e.size)}`])(e) : slide('size', tx('Size'), () => cm(e.size), () => all('#size .field.slide').at(-1), () => e.size, d => Math.abs(d.size - e.size) < 3)(e),
  'frame.style': choose('frame.style', tx('Frame'), e => [`#part-shape input[value="${e.frame.style}"]`, tx(FRAMES[e.frame.style].label)]),
  tiles: e => { const l = arrangements(e), i = l.findIndex(a => a.on), it = () => $(`#part-tiles .plans .opt:nth-child(${i + 1})`) || $('#part-tiles .plans'); return { path: 'tiles', name: tx('Tiles'), value: i < 0 ? num(e.tiles.length) : tx(l[i].label), at: it, ok: d => d.tiles.length === e.tiles.length, act: async (h, app) => { if (i < 0) { await h.to(it()); app.store.change(d => { d.tiles = e.tiles; }); } else await h.press(it()); } }; },
  title: write('title', tx('Name on the frame'), 'title-field'), subtitle: write('subtitle', tx('Second line'), 'second-field'),
  'frame.flag': e => ({ path: 'frame.flag', name: tx('Flag'), value: e.frame.flag ? tx(FLAGS[e.frame.flag][0]) : tx('No flag'), at: () => field('#flag-field'), ok: d => d.frame.flag === e.frame.flag, act: h => h.choose('#flag-field', e.frame.flag) }),
  'frame.font': choose('frame.font', tx('Letters'), e => [`#letters input[value="${e.frame.font}"]`, tx(FONTS[e.frame.font])]),
  'frame.runs': put('frame.runs', tx('Every run'), e => list(e.frame.runs.map(r => r[0]).filter(Boolean)), () => $('#runs')), 'frame.text': put('frame.text', tx('Your own words'), e => list(Object.values(e.frame.text).filter(Boolean)), () => $('#part-text details:last-of-type summary')), 'frame.facts': e => ({ path: 'frame.facts', name: tx('Numbers'), value: list(chips().filter(c => e.frame.facts.includes(c.id)).map(c => c.name)) || tx('none#numbers'), at: () => chips().find(c => c.on !== e.frame.facts.includes(c.id))?.e || $('#numbers'), ok: () => chips().every(c => c.on === e.frame.facts.includes(c.id)), act: async h => { for (const c of chips()) if (c.on !== e.frame.facts.includes(c.id)) await h.press(c.e.querySelector('input')); } }),
  area: e => { const near = slider('area', 0)?.hidden; return slide('area', near ? tx('Land around the route') : tx('Width of the map'), near ? across : far, () => slider('area', slider('area', 0)?.hidden ? 1 : 0), (e, d) => d.area ? Math.log(wide(e) / 1000) : -Math.log2(layout({ ...d, zoom: 1 }).width / wide(e)), (d, e) => Math.abs(Math.log(wide(d) / wide(e))) < 0.06)(e); },
  zoom: slide('zoom', tx('Land around the route'), across, () => slider('area', 1), e => -Math.log2(e.zoom), (d, e) => Math.abs(Math.log2(d.zoom / e.zoom)) < 0.08), turn: slide('turn', tx('Turn'), e => `${e.turn}\u00b0`, () => slider('area', 2), e => e.turn, (d, e) => Math.abs(d.turn - e.turn) < 5),
  'names.own': e => ({ path: 'names.own', name: tx('Your own names'), value: list(e.names.own.map(n => n.text)), field: '#add-name', at: () => { const hit = $('#part-names .found button:not(.own):not(.off)'); return hit ? [$('#add-name'), hit] : $('#add-name')?.closest('.group'); }, ok: d => e.names.own.some(n => d.names.own.some(m => m.text === n.text)), act: async (h, app) => { const n = e.names.own[0], q = await h.type('#add-name', n.text); await nap(500); const b = $('#part-names .found button:not(.own)') || $('#part-names .found button'); if (b) { await h.to(b); await h.tap(); } app.store.change(d => { d.names.own = structuredClone(e.names.own); }); q.value = ''; q.dispatchEvent(new Event('input')); } }),
  'names.hide': e => ({ path: 'names.hide', name: tx('Leave out'), value: list(e.names.hide), at: () => e.names.hide.map(rowOf).find(Boolean) || $('#part-names .name-list'), ok: d => e.names.hide.some(n => d.names.hide.includes(n)) || e.names.hide.some(n => d.names.on[idOf(n)] === false), act: async (h, app) => { for (const n of e.names.hide) { const r = rowOf(n); if (r) await h.press(r.querySelector('input'), [0.1, 0.5]); } app.store.change(d => take(d, e, ['names.hide'])); } }),
  'names.count': e => { const s = slide('names.count', tx('How many names'), e => num(e.names.count), () => slider('names', 0), (e, d) => e.names.count + Object.entries(d.names.on).filter(([id, on]) => on && !id.startsWith('mark:')).length + d.names.own.length, (d, e) => d.names.count === e.names.count)(e); return { ...s, act: async (h, app) => { await s.act(h, app); if (!s.ok(app.store.d)) app.store.change(d => take(d, e, ['names.count'])); } }; },      // the slider counts the ticked names too, and one of them may have no room
  'names.size': slide('names.size', tx('Size of the names'), e => `${Math.round(e.names.size * 100)}\u202f%`, () => slider('names', 1), e => e.names.size, (d, e) => Math.abs(d.names.size - e.names.size) < 0.05),
  tour: e => ({ path: 'tour', name: tx('Tourist map'), value: e.tour.on ? tx('on') : tx('off'), at: () => label('#tour-field'), ok: d => d.tour.on === e.tour.on, act: h => h.press('#tour-field', [0.94, 0.5]) }), marks: e => ({ ...put('marks', tx('Marked buildings'), e => list(e.marks.map(m => m.name).filter(Boolean)), () => card('.marks') || $('#stage'), (d, e) => e.marks.every(m => d.marks.some(q => distM(q.at, m.at) < 5)))(e),
    act: async (h, app) => { await app.walk.ready(); for (const m of e.marks) { const [x, y] = app.toMm(...m.at), q = (await app.engine.ask('pick', { x, y }).catch(() => ({}))).place; if (!q) continue; await tapHouse(app, h, q); if (card('.marker')) await h.press(card('.marker')); await nap(600); app.card.close(); } app.store.change(d => take(d, e, ['marks'])); } }),
  'route.climb': e => ({ path: 'route.climb', name: tx('Climb'), value: `${num(e.route.climb)} m`, field: '#climb-field', at: () => field('#climb-field'), ok: d => d.route?.climb === e.route.climb, act: h => h.type('#climb-field', String(e.route.climb)) }),
  trim: e => ({ path: 'trim', name: tx('Hide where I live'), value: e.trim ? `${num(e.trim)} m` : tx('off'), at: () => label('#trim-field'), ok: d => e.trim ? d.trim > 0 : !d.trim, act: h => h.press('#trim-field', [0.94, 0.5]) }),
  'paint.kind': e => ({ path: 'paint.kind', name: tx('Painting'), value: e.paint.kind ? tx(PAINTED[e.paint.kind].label) : tx('not painted'), at: () => label(`#part-paint input[value="${e.paint.kind}"]`) || $('#part-paint .paints'), ok: d => d.paint.kind === e.paint.kind, act: async (h, app) => { if (e.paint.kind) await h.press(`#part-paint input[value="${e.paint.kind}"]`); else app.store.change(d => paintAs(d, '')); } }),
  'paint.level': choose('paint.level', tx('How much detail'), e => [`#part-paint input[value="${e.paint.level}"]`, tx(LEVELS[e.paint.level].label)]),
  'paint.own': e => ({ path: 'paint.own', name: tx('Your own strokes'), value: num(e.paint.own.length), at: () => $('#part-paint .take-brush'), ok: d => d.paint.own.length === e.paint.own.length, act: async (h, app) => { await h.to('#part-paint .take-brush'); app.store.change(d => take(d, e, ['paint.own', 'paint.from'])); } }),
  detail: choose('detail', tx('Quality'), e => [`#part-detail input[value="${e.detail}"]`, level(e.detail)]), message: write('message', tx('A personal message'), 'message-field'), back: choose('back', tx('How it stays up'), e => [`#part-back input[value="${e.back}"]`, { nail: tx('Nail slot'), magnets: tx('Magnet holes'), stand: tx('Desk stand'), plain: tx('Nothing') }[e.back]]),
};
/** The numbers that this frame can show: { id, name, on, e: its button }. */
const chips = () => all('#numbers .opt').map((e, i) => ({ id: ['km', 'climb', 'time', 'pace', 'date', 'coords'][i], name: e.textContent.trim(), on: e.querySelector('input').checked, e })).filter(c => !c.e.hidden);
const rowOf = name => all('#part-names .name').find(r => r.querySelector('b')?.textContent === name), idOf = name => window.trailtile.state.names?.list.find(r => r.name === name)?.id;

/** The whole piece from the front again, where a step has gone close to a house or somebody has looked at the back. */
function front(app) { const { viewer: v, walk: w } = app; app.card.close(); app.planned?.close(); if (app.brush?.on) app.brush.close(); if (!v.below && !w?.close) return; if (w) w.close = false; v.moved = false; v.view('start', 700); }
/** Leads to a part of the settings, without moving when it is there already. */
function toPart(app, id) { if (document.body.dataset.screen !== 'edit') app.edit(); const p = app.panel; front(app); if (narrow.matches ? p.box.dataset.open !== id : p.part !== id || !p.near(id)) app.show(id); }
/**
 * One step in the settings, made of one or more changes. id: the part; what(app, walk): null when there is nothing to do, else { title, says, goal: the design that comes out, do: the paths that somebody changes by hand,
 * any: true when every other choice is as good, small: words for what comes along by itself, and: the paths that get the values of the goal once the step is done, also: those of them that come along even when somebody chose something else }.
 */
function part(id, what, more = {}) {
  let now = null, moves = [], ticks = null; const state = (m, d, was) => m.ok(d) ? 2 : same(read(d, m.path), read(was, m.path)) || m.words && !read(d, m.path).trim() ? 0 : now.any ? 2 : 1;      // whoever empties a field is about to write something
  /** What the list says about a change: what is proposed, or what somebody chose instead. */
  const told = (m, d, was) => { if (state(m, d, was) && !m.ok(d) && !now.as?.[m.path]) try { return String(DO[m.path](d).value || m.value); } catch { /* the proposal stays */ } return String(m.value); };
  return {
    when: (app, w) => !!what(app, w), was: (app, w) => { now = what(app, w); moves = now.do.map(p => ({ ...DO[p](now.goal), ...now.as?.[p] })); return app.store.d; }, open: async app => { toPart(app, id); for (const m of moves) await m.ready?.(); }, title: () => now.title,
    words: () => [now.says, ticks = el('ul.walk-list', moves.map(m => el('li', icon('check', 15), el('span', m.name, ': ', el('b', String(m.value)))))), now.small && el('small', now.small)], show: (app, w) => moves.forEach((m, i) => { const li = ticks?.children[i]; if (!li) return; li.classList.toggle('ok', !!state(m, app.store.d, w.was)); const b = li.querySelector('b'), t = told(m, app.store.d, w.was); if (b.textContent !== t) b.textContent = t; }),
    at: (app, w) => { const l = moves, d = app.store.d; return (l.find(m => !state(m, d, w.was)) || l.find(m => m === l.last) || l.at(-1))?.at() || $(`#part-${id} header`); }, field: (app, w) => moves.find(m => !state(m, app.store.d, w.was))?.field,
    done: (app, w, was) => { const l = moves.map(m => state(m, app.store.d, was)); return l.every(v => v === 2) || (l.every(Boolean) ? 'other' : false); },
    act: async (app, hand, w) => { for (const m of moves) if (state(m, app.store.d, w.was) !== 2) { await m.act(hand, app); await nap(350); } }, after: (app, w, how) => { const l = how === 'done' ? now.and : now.also; if (l?.length) app.store.change(d => take(d, now.goal, l), app.store.key); }, ...more,
  };
}

// ------------------------------------------------------------------ how an example was made
const MOST = 5, LOOKS = { style: ['style', 'height'], colours: ['palette', 'colors'], shape: ['shape', 'size', 'frame.style'], text: ['frame.font'], detail: ['detail'] };
/** For somebody who has brought an own run: only how the example looks, not where it lies and what it is called. */
const looksOf = l => l.map(s => ({ id: s.id, lead: s.lead.filter(p => LOOKS[s.id]?.includes(p)), small: [] })).filter(s => s.lead.length).slice(0, MOST);
const FORM = { hexagon: () => tx('Hexagons fit together without a gap, if you want more of them one day.'), circle: () => tx('A circle has no corners, and the words follow its edge.'), square: () => tx('A square shows more land than a hexagon of the same width.'), poster: () => tx('A poster has room for words and for the heights along the way.') };
const WAYS = [tx('Choose a way to paint it'), tx('It is printed first and then painted by hand. The pictures show this very map.')];
/** What a step is about, and why somebody would do it. from: the design before it, e: the one that comes out. */
const ABOUT = {
  area: (l, from, e) => l[0] === 'turn' ? [tx('Turn the map#step'), tx('North does not have to be at the top. Turned a little, this map fills its frame better.')] : wide(e) < wide(from) ? [tx('Come closer'), tx('The closer you are, the bigger houses and hills become.')] : [tx('Show more land'), tx('With more land around it, everybody sees where it lies.')],
  style: (l, from, e) => l[0] === 'height' ? [tx('Change the heights'), tx('Steeper or flatter: the 3D view shows it at once.')] : [tx('Choose how the land is drawn'), `${tx(STYLES[e.style].hint)}.`],
  colours: () => [tx('Choose the colours'), tx('Try as many as you like. The map changes at once.')],
  shape: (l, from, e) => [l.includes('shape') ? tx('Choose the shape') : l.includes('size') ? tx('Choose the size') : tx('Choose the frame'), l.includes('shape') ? FORM[e.shape]() : l.includes('size') ? tx('It gets {cm} wide, {like}.', { cm: cm(e.size), like: likeText(e.size) }) : `${tx(FRAMES[e.frame.style].hint)}.`],
  tiles: () => [tx('Make one picture of several tiles'), tx('Each tile is printed on its own. Together they are much bigger than any printer.')],
  text: (l, from, e) => [tx('Write on the frame'), e.route?.seconds ? tx('Distance, time and date come from the file. The words are yours.') : tx('The words on the frame are yours.')],
  names: l => [tx('Choose the names'), l[0] === 'names.own' ? tx('Type a name and choose the place. It finds its spot on the map by itself.') : l[0] === 'names.hide' ? tx('Take the tick away from every name that you do not need.') : tx('Fewer names leave more room for the map.')],
  places: l => l[0] === 'marks' ? [tx('Mark a building'), tx('{Tap} it in the 3D view. \u201cMark it\u201d gives it its own colour and writes its name.', { Tap })] : [tx('Let the landmarks stand out'), tx('Castles, churches and towers grow and get their names, as on a tourist map.')],
  route: () => [tx('Hide where you live'), tx('The line leaves out its first and last metres, also in a link that you share.')],
  detail: (l, from, e) => [tx('Choose the quality'), { standard: tx('Mountains need no tiny details. The simple print is enough for them, and it costs much less.'), fine: tx('Small houses and narrow streets stay sharp.'), resin: tx('A resin printer shows single windows and roof tiles, all in one colour.') }[e.detail]],
  paint: l => l[0] === 'paint.own' ? [tx('Paint on it yourself'), tx('With a brush, a pen, or whole roofs with one click. Every stroke belongs to the map.')] : WAYS,
  back: l => l[0] === 'message' ? [tx('Write something on the back'), tx('A few words that only the owner of the map will find.')] : [tx('Choose how it stays up'), tx('Everything for it is part of the print.')],
};
/** Names for the small things that come along. */
const SMALL = {
  zoom: (a, b) => b.zoom > a.zoom ? tx('a little closer') : tx('a little more land'), area: (a, b) => !a.area || !b.area || a.area.width === b.area.width ? tx('the piece of land') : b.area.width < a.area.width ? tx('a little closer') : tx('a little more land'), border: () => tx('the border of the land'), turn: () => tx('a small turn'), show: () => tx('what the map shows'), routeWidth: () => tx('the thickness of the line'), height: () => tx('the heights'), maxColors: (a, b) => b.maxColors && (!a.maxColors || b.maxColors < a.maxColors) ? tx('fewer filaments') : tx('more filaments'), only: (a, b) => b.only.length ? tx('only the filaments you have') : tx('more filaments'), 'frame.line': () => tx('the line around the map'), 'frame.scale': () => tx('the scale bar'), 'frame.profile': () => tx('the height profile'), 'frame.caps': (a, b) => b.frame.caps === false ? tx('small letters too') : tx('capital letters'), 'frame.size': (a, b) => b.frame.size < a.frame.size ? tx('smaller letters') : tx('bigger letters'),
  'paint.kind': () => tx('the painting'), 'paint.own': () => tx('strokes of an own brush'), 'paint.level': () => tx('how finely it is painted'), 'paint.base': () => tx('what is printed below the paint'), 'paint.print': () => tx('what is printed below the paint'), 'paint.swap': () => tx('other paints'), 'paint.from': () => '',
  units: (a, b) => b.units === 'mi' ? tx('miles') : tx('kilometres'), resin: () => tx('what is glued in'), 'names.count': (a, b) => a.names.count === null || b.names.count === null ? '' : b.names.count > a.names.count ? tx('more names') : tx('fewer names'), detail: (a, b) => tx('the quality \u201c{name}\u201d', { name: level(b.detail) }), names: () => tx('the names'), 'names.on': (a, b) => { const l = Object.keys(b.names.on).filter(k => b.names.on[k] && !/^(own|mark):/.test(k)); return l.length === 1 ? tx('the name \u201c{name}\u201d', { name: l[0].replace(/^\w+:/, '') }) : tx('the names'); }, marks: (a, b) => b.marks.length === 1 && b.marks[0].name ? tx('the marked building \u201c{name}\u201d', { name: b.marks[0].name }) : tx('the marked buildings'), join: () => tx('one frame around everything'), keys: () => tx('the keys that join the tiles'),
};
const smallOf = (paths, a, b) => [...new Set(paths.map(p => { const f = SMALL[p] || SMALL[p.split('.')[0]]; return f ? f(a, b) : DO[p]?.(b).name; }).filter(Boolean))];

/** A piece of the way from the first design to the example: the group with this id. */
const change = (id, goal) => part(id, (app, w) => {
  const d = w.d || app.store.d, plan = w.list.find(c => c.id === id), wrong = id === 'text' && w.opened && !w.own && d.title && d.title.trim() !== goal.title && !plan?.lead.includes('title'), c = wrong ? { lead: ['title', ...plan?.lead || []], small: plan?.small || [] } : plan; if (!c) return null;      // the page finds a name by itself after a while, and it may be another one
  const lead = c.lead.filter(p => DO[p]).slice(0, 4), [title, says] = ABOUT[id](lead, d, goal), extra = [...c.lead.filter(p => !lead.includes(p)), ...c.small], small = smallOf(extra, d, goal);
  return { title, says, goal, do: lead, small: small.length && tx('This comes along by itself: {list}.', { list: list(small) }), and: w.own ? lead : [...allOf(id), ...extra].filter(p => p !== 'route'), also: w.own ? [] : extra.filter(p => p !== 'route') };
});
const mineOf = app => e => clean(app.mine(unpack(e.design)));
/** Which app shows the way in which example: together they cover the usual ones. */
const FROM = { tatry: 'garmin', praha: 'strava', trecime: 'komoot', manhattan: 'apple', snowdon: 'suunto', oldtown: 'coros' };

/** How one of the examples was made, step by step, from the run or the place to the finished map. */
export function made(app, e) {
  // first: what the page will make of the run or the place, as far as that can be known. A small town begins with about 1400 m.
  const goal = mineOf(app)(e), p = placeOf(goal), title = tx(e.title), kind = kindOf(goal), first = wear(clean({ ...blank(), detail: 'fine', frame: { ...blank().frame, facts: [...blank().frame.facts, 'coords'] }, route: goal.route, area: p && { ...goal.area, width: p.size ? widthFor(p, blank()) : 1400 }, style: KINDS[kind].built ? 'city' : 'relief', title: goal.title, comma: goal.comma }), looksFor(kind)[0], kind), own = printer(); if (own?.always) fit(first, own);
  return walkOf({
    id: 'made-' + e.id, title: tx('How \u201c{title}\u201d was made', { title }), goal, first, sample: goal, place: !!p,
    steps: [
      ...p ? [search(p, tx('It begins with a place'), () => [tx('Write \u201c{name}\u201d and press \u201cShow\u201d, or choose it in the list.', { name: p.name })])] : bringRun(FROM[e.id] || 'strava', goal, tx('It begins with a run'), tx('A watch or a phone has recorded it.')).filter((s, i) => i !== 1),
      look(tx('This comes by itself'), p ? tx('The land, the houses, the colours and the name are there at once.') : tx('The land, the line, the names and the numbers are there at once.')),
      ...['area', 'style', 'colours', 'shape', 'tiles', 'text', 'names', 'places', 'route', 'detail', 'paint', 'back'].map(id => change(id, goal)),
      { title: (app, w) => alike(app, goal) ? tx('That is \u201c{title}\u201d', { title }) : tx('That is your map'), words: (app, w) => [w.own ? tx('Your run in the look of the example. Change anything you like.') : alike(app, goal) ? tx('The map from the start page. It is yours now: change anything you like.') : tx('Change anything you like.'), others(app)], box: 'any', open: app => { flat(app); if (!app.walk.own && rest(app.store.d, goal).length === rest(app.store.d, goal, true).length) app.store.amend(d => take(d, goal, rest(d, goal, true))); }, buttons: last },
    ],
  });
}
/** Whether somebody who looks at it finds no difference. */
const alike = (app, goal) => !rest(app.store.d, goal).filter(p => !rest(app.store.d, goal, true).includes(p)).length;
/** What can come after a walk. */
const last = (app, w) => [
  w.own ? [tx('Finish'), () => w.stop('keep'), 'sign'] : [tx('Keep this map'), () => w.stop('keep'), 'sign'], !w.own && [w.tour.place ? tx('Now with my own place') : tx('Now with my own run'), () => w.stop('own'), 'btn'], w.mine && !w.here && [tx('Back to my map'), () => w.stop('back'), 'btn'], w.here && !same(app.store.d, w.mine.d) && [tx('Put my map back as it was'), () => w.stop('back'), 'btn'],
].filter(Boolean);

// ------------------------------------------------------------------ walks for different kinds of maps
/** The open map with a change: what a step proposes. */
const as = (app, f) => { const d = structuredClone(app.store.d); f(d); return clean(d); }, always = { when: () => true };
/** A step in the settings that proposes something, but everything else that somebody chooses there is as good. f: what it changes in the open map. */
const pick = (id, title, says, paths, f, more) => part(id, app => ({ title, says, do: paths, any: true, goal: as(app, f) }), { ...always, ...more });
/** The ready looks: one press, and everything fits together. id: the one that the hand takes, or else: when the map wears it already. */
const looks = (id, other) => { const worn = app => lookOf(app.store.d, app.state.kind); return { title: tx('Choose a look'), words: [tx('It changes the colours, the shape and the letters at once. Try a few.')], at: '#part-style .looks', open: app => toPart(app, 'style'), was: worn, stay: true, done: (app, w, was) => worn(app) !== was, act: (app, hand) => hand.press(`#part-style .looks input[value="${worn(app) === id ? other : id}"]`) }; };
/** Another way to see the map: as the finished print, or at home. */
const WINDOWS = { printed: 'dialog.shot', home: 'dialog.room' };
const view = (id, title, says, there) => ({ title, words: () => [$(WINDOWS[id]) ? there : says], at: () => $(WINDOWS[id]) ? null : '#way-' + id, box: WINDOWS[id], stay: true, open: flat, done: () => !!$(WINDOWS[id]), act: async (app, hand) => { await hand.press('#way-' + id); for (let i = 0; i < 60 && !$(WINDOWS[id]); i++) await nap(100); } });
/** The 3D view as large as it gets, and nothing open in front of it. */
function flat(app) { app.edit(); front(app); if (narrow.matches) app.panel.close(); }
const others = app => el('div.walk-more', link('camera', tx('See it as a print'), () => app.see('printed')), link('sofa', tx('See it at home'), () => app.see('home')));
const end = (title, says) => ({ title, words: app => [says, others(app)], at: '#panel .foot .go-on', foot: true, open: flat, was: app => basket.state(app).what, done: (app, w, was) => was !== 'in' && basket.state(app).what === 'in', buttons: last }), READY = [tx('Put it in the basket'), tx('From there you send the order. Or you print it yourself: the files for your printer are free.')];
/** Where a spot of the piece is on the screen. at: in mm from its middle. */
const onScreen = (app, at) => { const b = app.viewer.el.getBoundingClientRect(), [x, y] = app.viewer.screen(at); return [b.left + x, b.top + y]; };
/** A building near the middle of the map, as the engine knows it. */
async function houseNear(app, r0 = 6) { for (let i = 0; i < 40; i++) { const r = r0 + i * 0.9, a = i * 2.4, q = (await app.engine.ask('pick', { x: r * Math.cos(a), y: r * Math.sin(a) }).catch(() => ({}))).place; if (q && !q.on) return q; } return null; }
/** The small window of a building, as somebody opens it with a click on the house. */
const card = s => $(`#card:not([hidden]) ${s}`), tapHouse = async (app, hand, q) => { await hand.spot(...onScreen(app, [q.x, q.y, app.groundAt([q.x, q.y])])); await hand.tap(); app.walk.close = true; app.card.open(q); for (let i = 0; i < 40 && !card('.marker'); i++) await nap(100); await nap(700); };

/** The hand takes the brush and draws a small wave where there is most to see. */
async function ownStroke(app, hand, w) {
  if (!app.brush?.on) await hand.press('#part-paint .take-brush'); await w.ready(); for (let i = 0; i < 100 && ($('#brushbar.waits') || !app.state.painting?.stencil); i++) await nap(100); if (!app.brush?.on) return;
  const [x, y] = app.busiest(12, 5), P = Array.from({ length: 25 }, (_, i) => [x - 6 + i / 2, y + Math.sin(i / 3) * 1.4]), at = p => onScreen(app, [...p, app.groundAt(p)]); await hand.spot(...at(P[0])); await hand.tap(); await hand.spot(...at(P.at(-1))); app.store.change(d => { addStroke(d, app.placement(), { p: app.brush.paint || 'red', w: 1.6, k: 'brush', P }); }, 'stroke');
}

const kinds = id => app => !FITS[id] || FITS[id].includes(app.state.kind), example = id => app => mineOf(app)(EXAMPLES.find(e => e.id === id));
export const WALKS = {
  city: () => ({
    title: tx('A run in the city'), sample: { route: RUNS.town }, here: kinds('city'), flag: true, steps: [
      ...bringRun('strava', RUNS.town, tx('It begins with a run'), tx('A watch or a phone has recorded it.')),
      look(tx('This comes by itself'), tx('The streets, the houses, the line and your time are there at once.')),
      looks('lights', 'poster'),
      pick('places', tx('Let the landmarks stand out'), tx('Castles, churches and towers grow and get their names, as on a tourist map.'), ['tour'], d => { d.tour.on = true; }),
      part('text', (app, w) => ({ title: tx('Write on the frame'), says: tx('Distance, time and date come from the file. The words are yours.'), do: ['subtitle', ...w.land ? ['frame.flag'] : []], any: true, goal: as(app, d => { d.subtitle ||= tx('My first race'); d.frame.flag ||= w.land || ''; }) }), always),
      view('home', tx('See it on your wall'), tx('{Tap} \u201cAt home\u201d.', { Tap }), tx('You see it in its real size. Try another room or another place.')),
      end(...READY),
    ],
  }),
  ultra: () => ({
    title: tx('An ultra in the mountains'), sample: { route: RUNS.mountains }, here: kinds('ultra'), steps: [
      ...bringRun('garmin', RUNS.mountains, tx('It begins with a run'), tx('A watch or a phone has recorded it.')),
      look(tx('This comes by itself'), tx('The mountains, the lakes, their names and your time are there at once.')),
      pick('style', tx('Make the mountains higher'), tx('A long run covers a lot of land, so its mountains look flat. Steeper ones show every climb.'), ['height'], d => { d.height = 1.5; }),
      pick('route', tx('Put in the official climb'), tx('Every watch counts the climb a little differently. Take the number from the results of your race.'), ['route.climb'], d => { d.route.climb = Math.ceil(((d.route.climb || 900) + 1) / 50) * 50; }, { when: (app, w) => !w.own && (!w.opened || !!app.store.d.route) }),
      { title: tx('Put in the official climb'), words: [tx('Every watch counts the climb a little differently. If the results of your race give another number, write it here.')], at: () => field('#climb-field'), field: '#climb-field', open: app => toPart(app, 'route'), when: (app, w) => !!w.own && !!app.store.d.route, free: true, was: climbOf, done: (app, w, was) => climbOf(app) !== was },
      pick('route', tx('Hide where you live'), tx('If you started at home, the line can leave out its first and last metres. Then nobody sees the house, not even in a link.'), ['trim'], d => { d.trim = 300; }, { when: (app, w) => !w.opened || !!app.store.d.route }),
      pick('names', tx('Choose the names'), tx('Every peak has its name. Take more of them, or only those that you remember.'), ['names.count'], d => { d.names.count = 8; }),
      pick('shape', tx('Give it room'), tx('The bigger the map, the more you see of every valley. Several tiles together get even bigger.'), ['size'], d => { d.size = sizesOf(d.shape).at(-2).mm; }),
      end(...READY),
    ],
  }),
  building: app => {
    const p = { name: 'Bratislavsk\u00fd hrad', lon: 17.100106, lat: 48.142297, size: 92, h: 31 }, spread = app => app.store.d.area?.width;
    return {
      title: tx('One building'), place: true, sample: { style: 'city', area: { center: [p.lon, p.lat], width: 155 } }, here: kinds('building'), steps: [
        search(p, tx('Which building is it?'), () => [tx('A castle, a church or your own house: write its name or its address.'), tx('We take \u201c{name}\u201d.', { name: p.name })]),
        look(tx('This comes by itself'), tx('The building with its real height, its roof and everything around it.')),
        { title: tx('Where does it come from?'), words: () => [card('.model') ? tx('Many landmarks are made from a laser scan or a free 3D model. Here you see which one this is, and you can take another one or your own.') : tx('{Tap} the building.', { Tap })], at: () => card('.models') || card('.model') || '#stage', open: async app => { if (!card('.model')) flat(app); }, stay: true, free: true, done: () => !!card('.model'), act: async (app, hand, w) => { await w.ready(); const q = app.focus(); await tapHouse(app, hand, q?.x !== undefined ? q : (await app.engine.ask('pick', { x: 0, y: 0 }).catch(() => ({}))).place || await houseNear(app, 0)); } },
        { title: tx('How much stands around it?'), words: [tx('Only the building, its street or the whole quarter.')], at: '#part-area .much', open: app => toPart(app, 'area'), was: spread, when: (app, w) => !w.opened || !!app.focus(), free: true, done: (app, w, was) => spread(app) !== was, act: async (app, hand) => { await hand.press(all('#part-area .much input').find(i => !i.checked)); } },
        pick('detail', tx('Choose the quality'), tx('A resin printer shows single windows and roof tiles, all in one colour.'), ['detail'], d => { setDetail(d, 'resin'); }),
        pick('shape', tx('Choose the shape'), tx('A round base looks good from every side.'), ['shape', 'size'], d => { d.shape = 'circle'; d.size = 160; }),
        pick('back', tx('Put it on the desk'), tx('A building lies flat on a desk, so it needs no slot for a nail. Magnets hold it on a fridge.'), ['back'], d => { d.back = 'plain'; }),
        view('printed', tx('See it as a print'), tx('{Tap} \u201cAs printed\u201d.', { Tap }), tx('This is how it leaves the printer.')),
        end(...READY),
      ],
    };
  },
  town: () => {
    const p = { name: 'Bansk\u00e1 \u0160tiavnica', lon: 18.8929, lat: 48.4586, sort: 'place', kind: 'town' }, marked = app => app.store.d.marks.length;
    return {
      title: tx('A home town, as a present'), place: true, sample: { style: 'city', area: { center: [p.lon, p.lat], width: 1700 } }, here: kinds('town'), steps: [
        search(p, tx('Which town is it?'), () => [tx('Write its name and press \u201cShow\u201d, or choose it in the list.'), tx('We take \u201c{name}\u201d.', { name: p.name })]),
        look(tx('This comes by itself'), tx('Every street and every house of the town, with its hills and parks.')),
        pick('area', tx('Come closer'), tx('The closer you are, the bigger houses and hills become.'), ['area'], d => { if (d.area) d.area.width = Math.round(d.area.width * 0.6 / 100) * 100; else d.zoom *= 1.6; }),
        { title: tx('Mark the house'), words: () => [card('.marks') ? tx('\u201cMark it\u201d gives the house its own colour. Below you write its name.') : touch ? tx('Come closer with two fingers. Then tap the house where you live, or where you grew up.') : tx('Click the house where you live, or where you grew up.')], at: () => card('.marks') || '#stage', open: app => { if (!card('.marks')) flat(app); app.walk.close = true; }, was: marked, stay: true, done: (app, w, was) => marked(app) > was, act: async (app, hand, w) => { if (!card('.marks')) { await w.ready(); const q = await houseNear(app); if (!q) return; await tapHouse(app, hand, q); } await hand.press(card('.marker')); await nap(300); const sw = card('#show-name-field'); if (sw && !sw.checked) await hand.press(sw, [0.94, 0.5]); const f = card('.card-in > input[type=text]'); if (f) await hand.type(f, tx('Our house')); } },
        looks('tourist', 'plaster'),
        pick('text', tx('Write on the frame'), tx('The second line has room for a name, a date or a wish.'), ['subtitle'], d => { d.subtitle = tx('For Mum and Dad'); }, { open: app => { toPart(app, 'text'); app.walk.close = true; app.viewer.view('top', 700); } }),      // from above, because the second line stands behind the hills
        pick('back', tx('Write something on the back'), tx('A few words that only the owner of the map will find.'), ['message'], d => { d.message = tx('So that you never forget where home is'); }),
        view('home', tx('See it on the wall'), tx('{Tap} \u201cAt home\u201d.', { Tap }), tx('You see it in its real size. Try another room or another place.')),
        end(...READY),
      ],
    };
  },
  tiles: app => ({
    title: tx('One picture of several tiles'), start: example('tatry')(app), here: kinds('tiles'), steps: [
      { title: tx('Take hexagons or squares'), words: [tx('A round map stands alone. Hexagons and squares fit together without a gap.')], at: '#part-tiles button.link', open: app => toPart(app, 'tiles'), when: app => app.store.d.shape === 'circle', done: app => app.store.d.shape !== 'circle', act: (app, hand) => hand.press('#part-tiles button.link') },
      part('tiles', app => ({ title: tx('Choose an arrangement'), says: tx('Three in a row fit above a sofa, seven make a flower.'), do: ['tiles'], any: true, goal: as(app, d => { if (d.shape !== 'circle') arrange(d, 'row3', 'finer'); }) }), always),
      { title: tx('Larger, or more land?'), words: [tx('The same map can get larger, or the tiles show more land around it.')], at: () => $('#part-tiles input[value=more]')?.closest('.field, .choice, fieldset, .group') || '#part-tiles', open: app => toPart(app, 'tiles'), free: true, was: app => JSON.stringify([app.store.d.area, app.store.d.zoom]), done: (app, w, was) => JSON.stringify([app.store.d.area, app.store.d.zoom]) !== was, act: (app, hand) => hand.press(all('#part-tiles input[value=more], #part-tiles input[value=finer]').find(i => !i.checked)) },
      { title: tx('Add one more'), words: [tx('{Tap} a + and there is one more tile. {Tap} a tile in the plan to take it away.', { Tap })], at: '#part-tiles .plan', open: app => toPart(app, 'tiles'), free: true, was: app => app.store.d.tiles.length, done: (app, w, was) => app.store.d.tiles.length !== was, act: async (app, hand) => { const b = $('.pluses:not([hidden]) .plus-sign:not(.far)'); if (b && !narrow.matches) { await hand.press(b); return; } const g = $('#part-tiles .plan .free')?.closest('g'); if (!g) return; await hand.to(g); await hand.tap(); g.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); } },
      view('home', tx('See it on your wall'), tx('{Tap} \u201cAt home\u201d.', { Tap }), tx('You see it in its real size. Try another room or another place.')),
      end(...READY),
    ],
  }),
  paint: app => ({
    title: tx('Painted by hand'), start: example('tatry')(app), here: kinds('paint'), steps: [
      pick('paint', ...WAYS, ['paint.kind'], d => paintAs(d, d.paint.kind === 'snow' ? 'nature' : 'snow')),
      pick('paint', tx('Quickly or in detail?'), tx('A few fast strokes are enough for most runs. A town deserves every roof and every window.'), ['paint.level'], d => { d.paint.level = d.paint.level === 'fine' ? 'quick' : 'fine'; }, { free: true, likely: true, when: app => !!app.store.d.paint.kind }),
      { title: tx('Watch it being painted'), words: [tx('One layer after the other, as somebody does it with a real brush.')], at: '#part-paint .watch', open: app => toPart(app, 'paint'), likely: true, when: app => !!app.store.d.paint.kind, stay: true, free: true, was: app => app.watched || 0, done: (app, w, was) => (app.watched || 0) > was, act: (app, hand) => hand.press('#part-paint .watch') },
      { title: tx('Take the brush yourself'), words: () => [$('#brushbar') ? touch ? tx('Choose a paint and draw on the map with one finger.') : tx('Choose a paint and draw on the map.') : tx('With a brush, a pen, or whole roofs with one click. Every stroke belongs to the map.')], at: () => $('#brushbar') ? '#stage' : '#part-paint .take-brush', open: app => { if (!app.brush?.on) toPart(app, 'paint'); }, stay: true, free: true, was: app => app.store.d.paint.own.length, done: (app, w, was) => app.store.d.paint.own.length > was, act: ownStroke },
      { title: tx('The plan for painting'), words: () => [$('#plan') ? tx('Print it and lay it beside your map.') : tx('It names every paint and every brush, and shows the map after each step.')], at: () => $('#plan') ? null : '#part-paint .plan-of-it', open: app => { if (!$('#plan')) toPart(app, 'paint'); }, stay: true, free: true, done: () => !!$('#plan'), act: (app, hand) => hand.press('#part-paint .plan-of-it') },
      end(...READY),
    ],
  }),
  around: app => ({
    title: tx('A look around the editor'), start: example('tatry')(app), here: kinds('around'), steps: [
      { title: tx('Start with the map itself'), words: [tx('{Tap} a name, the line, a house or the frame. What you can change opens right there.', { Tap })], at: () => card('*') ? narrow.matches ? ['#card header', '#card .card-in > :first-child'] : '#card' : !narrow.matches && $('#picker:popover-open') || '#stage', floor: true, stay: true, free: true, open: flat, done: () => !!card('*') || !!$('#picker:popover-open'), act: async (app, hand) => { const t = app.viewer.texts.find(t => t.slot === 'title') || app.viewer.texts[0]; if (!t) { app.show('text'); return; } await hand.spot(...onScreen(app, [t.x, t.y, app.state.layout.levels.rim + 1])); await hand.tap(); textCard(app, t); await nap(600); } },
      { title: tx('All settings in one list'), words: [tx('Colours, words, size: everything that makes your map is in this list.')], at: 'nav.index', open: app => { app.card.close(); app.edit(); if (narrow.matches) app.panel.close(); }, stay: true, free: true, was: app => narrow.matches ? '' : app.panel.part, done: (app, w, was) => narrow.matches ? !!app.panel.box.dataset.open : app.panel.part !== was, act: (app, hand) => hand.press('nav.index [data-part=colours]') },
      { title: tx('Or look for it'), words: [tx('Write what you want to change, such as \u201cflag\u201d.')], at: () => [$('#panel .find'), $('#panel .hits:not([hidden])')].filter(Boolean), field: '#find-setting', open: app => { app.edit(); if (narrow.matches) app.panel.close(); }, stay: true, free: true, done: () => !!$('#panel .hits:not([hidden]) button'), act: (app, hand) => hand.type('#find-setting', tx('Flag').toLowerCase()) },
      { title: tx('Three ways to see it'), words: [tx('As a 3D model, as the finished print with all its layers, or at home on your wall.')], at: '.dock .ways', open: app => { app.panel.quit?.(); flat(app); }, free: true },
      { title: tx('When you like it'), words: [tx('Put it in the basket and send the order. Or save the files and print it yourself, that is free.')], at: '#panel .foot .go-on', foot: true, open: flat, buttons: last },
    ],
  }),
};
/** Starts a walk: the id of one of WALKS, or of an example. */
export async function walk(app, id) {
  const e = EXAMPLES.find(e => e.id === id), t = e ? made(app, e) : WALKS[id] && walkOf({ id, ...WALKS[id](app) }); if (!t) return null; for (const d of all('dialog.wishes[open]')) d.close(); return new Walk(app, t).start();
}
