// The basket on this device: what is in it, how that is kept between visits, and the two buttons that lead to it. The page itself stands in basketpage.js.
//   basketButton(app)          the button for the bar, with the number of prints; it keeps itself up to date
//   putButton(app)             the yellow button of the editor: "Put in the basket", "Save the change" or "In the basket"
//   basketPage(app, link)      opens the page of the basket; link: what stood behind #basket=
//   basket.add(app)            puts the open map in, also while it is still being built: its picture and its price follow by themselves
//   basket.list(), .get(id), .count(), .on(fn), .state(app), .change(id, { n, name, design }), .copy(id), .drop(id) gives a function that puts it back
// The list is a short text in localStorage, with a second copy in the database of the browser for the case that localStorage is full or blocked. Pictures
// are only in the database. Where nothing can be kept, everything works until the page is closed, and basket.kept is false.
import { el, icon, toast } from './dom.js';
import { tx } from './lang.js';
import { EXAMPLES } from './examples.js';
import { lastDesign } from './store.js';
import { unpack } from '../core/design.js';
import { freeze, hash, newId, piece, designOf, textOf, keyFor, factsOf, times, tidy, sum, KINDS } from '../core/basket.js';
import { painted } from '../core/handmade.js';
import { CONFIG } from '../../config.js';

const KEY = 'trailtile.basket', TIE = 'trailtile.piece', DRAFTS = 8, DAY = 864e5;
/** Prices belong to a price list. When that changes, they are worked out again; so is that of a map which is painted now and was not before, or the other way round (hidden.js). */
const LIST = hash(JSON.stringify([CONFIG.price, CONFIG.currency]));
export const rateOf = d => LIST + (d && painted(d) ? '+' : '');
export const nap = ms => new Promise(ok => setTimeout(ok, ms));

// ------------------------------------------------------------------ the database of the browser
let base = null;
const open = () => base ||= new Promise((ok, bad) => {
  const r = indexedDB.open('trailtile-basket', 1); r.onupgradeneeded = () => { for (const s of ['pics', 'meta']) r.result.createObjectStore(s); }; r.onerror = () => bad(r.error);
  r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); base = null; }; r.result.onclose = () => { base = null; }; ok(r.result); };
}).catch(e => { base = null; throw e; });
/** One step in the database. A connection that the browser has cut, which phones do with pages in the background, is opened again once. */
async function ask(table, mode, step, again = true) {
  try { const t = (await open()).transaction(table, mode), r = step(t.objectStore(table)); return await new Promise((ok, bad) => { t.oncomplete = () => ok(r?.result); t.onabort = t.onerror = () => bad(t.error || r?.error || new Error('database')); }); }
  catch (e) { if (!again || !/InvalidState|UnknownError/.test(e?.name)) throw e; base = null; return ask(table, mode, step, false); }
}

// ------------------------------------------------------------------ the list
let now = { rev: 0, list: [], drafts: [], wall: null }, kept = true; const subs = new Set(), tell = () => { for (const f of [...subs]) f(); };
const stored = () => { try { return localStorage.getItem(KEY); } catch { return null; } }, talk = 'BroadcastChannel' in globalThis ? new BroadcastChannel(KEY) : null;
/** Takes over what is stored, when it is newer than what this page knows. */
function take(t) {
  if (typeof t !== 'string') return false; let x; try { x = JSON.parse(t); } catch { return false; } if (!Array.isArray(x?.list) || !(x.rev > now.rev)) return false; const pieces = l => (Array.isArray(l) ? l : []).map(piece).filter(Boolean);
  now = { rev: x.rev, list: pieces(x.list), drafts: pieces(x.drafts), wall: x.wall && typeof x.wall === 'object' ? x.wall : null }; return true;
}
function save() {
  const t = JSON.stringify({ v: 1, ...now }); let here = true; try { localStorage.setItem(KEY, t); } catch { here = false; } talk?.postMessage(t);
  ask('meta', 'readwrite', s => s.put(t, 'basket')).then(() => true, () => here).then(ok => { if (ok !== kept) { kept = ok; tell(); } });
}
const look = () => { if (take(stored())) tell(); };
/** Every change begins with what is stored now, so two open tabs never undo each other's work. */
function edit(change) { take(stored()); const b = { list: [...now.list], drafts: [...now.drafts], wall: now.wall }; if (change(b) === false) return false; now = { ...b, rev: now.rev + 1 }; save(); tell(); return true; }
take(stored()); addEventListener('storage', look); addEventListener('pageshow', look); document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); }); if (talk) talk.onmessage = e => { if (take(e.data)) tell(); };
/** The second copy is asked once at the start. */
export const ready = ask('meta', 'readonly', s => s.get('basket')).then(t => { if (take(t)) tell(); }, () => {});

const full = () => { if (now.list.length < KINDS) return false; toast(tx('The basket holds {n} maps at most.', { n: KINDS }), { bad: true }); return true; }, at = (b, id) => b.list.findIndex(p => p.id === id);

export const basket = {
  list: () => now.list, get: id => now.list.find(p => p.id === id), count: () => sum(now.list).n, on(fn) { subs.add(fn); return () => subs.delete(fn); }, get kept() { return kept; }, state,
  /** Maps that somebody began and left without putting them in. */
  drafts: () => now.drafts, forget: id => edit(b => { const n = b.drafts.length; b.drafts = b.drafts.filter(p => p.id !== id); return b.drafts.length < n; }), redraft: (p, i) => edit(b => { b.drafts.splice(i, 0, p); }),
  /** The map of the last visit, until another one is opened: { d, piece: the piece that it is another version of }. null: it is kept already, or it is an example that nobody has changed. */
  left() { const d = first, t = d && said(d); return !d || !real(d) || example(d) || [...now.list, ...now.drafts].some(p => textOf(p) === t) ? null : { d, piece: basket.get(belongs(d).piece) }; },
  /** How the pieces hang on the wall: { room, at: { id: place } } */
  get wall() { return now.wall; }, hang: wall => edit(b => { b.wall = wall; }),
  add,
  /** Puts pieces to the front, as many as there is room for, and says how many that were. */
  put(list) { let n = 0; edit(b => { n = Math.min(list.length, KINDS - b.list.length); if (n < 1) return false; b.list.unshift(...list.slice(0, n)); }); return Math.max(0, n); },
  /** what: { n: how many prints, name: '' for the title of the map, design, facts } */
  change: (id, what) => edit(b => { const i = at(b, id); if (i < 0) return false; const p = b.list[i], d = what.design ? freeze(what.design) : p.d, same = d === p.d; b.list[i] = { ...p, d, n: 'n' in what ? times(what.n) : p.n, name: 'name' in what ? tidy(what.name) : p.name, facts: 'facts' in what ? factsOf(what.facts) : same ? p.facts : null, changed: same ? p.changed : Date.now() }; }),
  /** A second version of the same map, to be changed on its own. */
  copy(id) { if (full()) return null; const p = this.get(id), c = p && { ...p, id: newId(), n: 1, at: Date.now() }; if (c) edit(b => { b.list.splice(at(b, id) + 1, 0, c); }); return c; },
  drop(id) { let gone, i; edit(b => { i = at(b, id); if (i < 0) return false; [gone] = b.list.splice(i, 1); }); return () => !!gone && edit(b => { if (at(b, id) >= 0) return false; b.list.splice(Math.min(i, b.list.length), 0, gone); }); },
};

// ------------------------------------------------------------------ pictures
const album = new Map();
/** The look of the 3D view. Whoever changes it so much that kept pictures look old counts it up: then all of them are taken again, one after another. */
export const LOOK = 2;
/** What was photographed of a design, or null: { at, look, big: the picture for its card, front: the piece from the front, cut out along its edge, size: its width and height in mm, baked: what a room needs to show it (bake.js), null when that failed, facts: its price and colours, for other pieces with the same design }. */
export async function pictures(key) { if (album.has(key)) return album.get(key); const v = await ask('pics', 'readonly', s => s.get(key)).catch(() => null); if (v && !album.has(key)) album.set(key, v); return album.get(key) || null; }
/** The same, but only when it was taken in the look of today. */
export const current = async key => { const v = await pictures(key); return v?.look === LOOK ? v : null; };
/** Keeps them. When there is no room left, the pictures of maps that are not in the basket go first; without any room they stay until the page is closed. */
export async function keepPictures(key, v) {
  album.set(key, v); if (album.size > 120) album.delete(album.keys().next().value); const write = () => ask('pics', 'readwrite', s => s.put(v, key));
  try { await write(); } catch { try { await sweep(0); await write(); } catch { /* they can be taken again */ } }
}
/** Throws away the pictures of maps that are neither in the basket nor begun. Those of the last days stay, for undo and for links that somebody opens again. */
export async function sweep(days = 3) {
  const used = new Set([...now.list, ...now.drafts].map(keyFor)), old = Date.now() - days * DAY;
  await ask('pics', 'readwrite', s => { const r = s.openCursor(); r.onsuccess = () => { const c = r.result; if (!c) return; if (!used.has(c.key) && !(c.value?.at > old)) c.delete(); c.continue(); }; return null; });
}

// ------------------------------------------------------------------ the open map
/** tie: what the open map belongs to: { piece: id of the piece that it was opened from, draft: id of the draft that it continues }. first: the map of the last visit, until another one takes its place. */
let home = null, tie = {}, coming = null, first = null; const said = d => JSON.stringify(d), real = d => !!(d?.route || d?.area), alike = d => said({ ...d, comma: false, names: { ...d.names, maker: '' } }), spot = d => said([d.route?.lines, d.area]);      // alike: a change of the language only writes the numbers in another way
const EASY = new Set(), example = d => { if (!EASY.size) for (const e of EXAMPLES) EASY.add(alike(unpack(e.design))); return EASY.has(alike(d)); };
/** This is remembered for the tab, so it still counts after a reload or a change of the language. */
function bind(t, d) { tie = t; try { if (t.piece || t.draft) sessionStorage.setItem(TIE, said({ ...t, map: hash(alike(d)) })); else sessionStorage.removeItem(TIE); } catch { /* then a reload forgets it */ } }
function belongs(d) {
  try { const t = JSON.parse(sessionStorage.getItem(TIE)); if (t?.map === hash(alike(d))) return { piece: t.piece, draft: t.draft }; } catch { /* nothing is remembered */ }
  const t = said(d), p = now.list.find(q => textOf(q) === t), f = now.drafts.find(q => textOf(q) === t); return { piece: p?.id || f?.of, draft: f?.id };
}
/** What the open map is to the basket: { what: 'none' (no map is open), 'new', 'in' (it is in there just like this) or 'changed' (another version of `piece` is in there), piece }. */
function state(app) {
  watch(app); const d = app.store.d; if (app.store.quiet || !real(d)) return { what: 'none' };
  const t = said(d), own = basket.get(tie.piece), same = own && textOf(own) === t ? own : now.list.find(p => textOf(p) === t); return same ? { what: 'in', piece: same } : own ? { what: 'changed', piece: own } : { what: 'new' };
}
/** Follows the open map. One that is left before it was put in is kept as a draft, and what the page finds out by itself (heights, a first title) also reaches its piece. */
export function watch(app) {
  if (home) return; home = app; first = lastDesign(); let last = app.store.d; const ties = new WeakMap(), again = d => { const t = ties.get(app.store.first), b = belongs(d); return t ? { piece: t.piece ?? b.piece, draft: b.draft ?? t.draft } : b; };      // ties: what each map belonged to, for the way back with "Undo"
  app.store.on((d, why) => {
    const { past, future } = app.store, own = basket.get(tie.piece); let left = why === 'open' ? past.at(-1) || first : why === 'undo' ? future.at(-1) : why === 'redo' ? past.at(-1) : null; if (why !== 'open' && left && spot(left) === spot(d)) left = null;
    if (why === 'open' || left) { const old = tie; first = null; bind(coming || (left && why !== 'open' ? again(d) : belongs(d)), d); coming = null; if (left && said(left) !== said(d)) ready.then(() => keep(left, old)); }
    else if (!app.store.quiet) { if (why === 'amend' && own && textOf(own) === said(last)) basket.change(own.id, { design: d }); bind(tie, d); }
    ties.set(app.store.first, tie); last = d; tell();
  });
  addEventListener('pagehide', () => { const l = lastDesign(), d = app.store.d, { what } = state(app); if ((what === 'new' || what === 'changed') && (!l || said(l) !== said(d))) { const id = keep(d, tie); if (id) bind({ ...tie, draft: id }, d); } });      // another tab has written its own map over this one
}
/** Keeps a map that was left, and gives the id of its draft. Only its last state stays, and nothing of an example that nobody has changed. */
function keep(d, old = {}) {
  const t = said(d), done = !real(d) || example(d) || now.list.some(p => textOf(p) === t), again = !done && now.drafts.find(p => textOf(p) === t); if (again) return again.id; if (done) { if (old.draft) basket.forget(old.draft); return null; }
  const p = piece({ d: freeze(d), at: Date.now(), of: old.piece }); edit(b => { b.drafts = [p, ...b.drafts.filter(q => q.id !== old.draft)].slice(0, DRAFTS); }); return p.id;
}

/** The price and the colours of the open map, once it is built. */
const facts = app => { const e = app.estimate(app.store.d.detail), p = app.plan(); return e?.exact && e.paint?.sure !== false && p ? { ...e, hand: e.paint?.hours, colours: p.groups.map(g => g.color), rate: rateOf(app.store.d) } : null; };
const waiting = new Map();
/** Whether the map of this piece is being built right now. */
export const making = id => waiting.has(id);
/** As soon as the 3D view shows this piece, it is photographed and gets its price. When somebody goes on to another map before that, the page of the basket does it later. */
export function follow(app, id) {
  if (waiting.has(id)) return waiting.get(id); const go = async () => {
    for (let p, calm = 0; (p = basket.get(id)) && textOf(p) === said(app.store.d); await nap(120)) {
      calm = app.state.busy || app.state.looking ? 0 : calm + 1; if (app.state.savings?.key !== textOf(p)) { if (calm > 15) return; continue; } if (calm < 2) continue;      // nothing is being built, and still the view shows another map: this one could not be made
      const key = keyFor(p), f = facts(app); if (f && said(factsOf(f)) !== said(p.facts)) basket.change(id, { facts: f }); if (!await current(key)) { const { snap } = await import('./basketshots.js'), same = () => app.state.savings?.key === textOf(p) && textOf(p) === said(app.store.d); if (!same()) continue; const v = await snap(app); if (!same()) continue; await keepPictures(key, { ...v, facts: f && factsOf(f) }); } return;
    }
  };
  const p = go().catch(e => console.error(e)).finally(() => { waiting.delete(id); tell(); }); waiting.set(id, p); return p;
}

/** A first small picture of a piece, taken in the moment it is put in: the good ones need some seconds. */
export const glimpse = key => glimpses.get(key);
const glimpses = new Map();
function peek({ viewer: v, state: s }, key) { if (glimpses.has(key) || !v?.land || v.apart || s.busy || s.looking || !s.there) return; glimpses.set(key, v.shoot(720, 540, { now: true, n: 6 }).then(c => new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.86))).catch(() => null)); if (glimpses.size > 8) glimpses.delete(glimpses.keys().next().value); }

/** Puts the open map in, and gives its piece. One that is in there already stays as it is; one that was opened from the basket and changed takes the place of its old version, unless `anew` says that it becomes a piece of its own. */
function add(app, anew = false) {
  const s = state(app), d = app.store.d; if (s.what === 'none') return null; let id = s.piece?.id;
  if (s.what === 'changed' && !anew) basket.change(id, { design: d }); else if (s.what !== 'in') { if (full()) return null; const p = piece({ d: freeze(d), at: Date.now() }); id = p.id; basket.put([p]); }
  if (tie.draft) basket.forget(tie.draft); bind({ piece: id }, d); peek(app, keyFor(basket.get(id))); follow(app, id); tell(); return basket.get(id);
}
/** Opens a piece or a draft in the editor. What was open before is kept. */
export function openPiece(app, p, part) {
  const s = state(app), d = designOf(p), own = basket.get(p.id) || basket.get(p.of); if (!d) return; const to = { piece: own?.id, draft: own === p ? undefined : p.id };
  if (s.what !== 'none' && said(app.store.d) === textOf(p)) { bind(to, d); app.edit(part); tell(); } else { coming = to; app.open(d, part); coming = null; } if (own === p) follow(app, p.id);
}

// ------------------------------------------------------------------ the page and the two buttons
let styled = null;
/** Loads the look of everything that belongs to the basket. */
export const dress = () => styled ||= new Promise(ok => document.head.append(el('link', { rel: 'stylesheet', href: new URL('./basket.css', import.meta.url).href, onload: ok, onerror: ok })));
/** fresh: the piece that has just been put in, so the page can show where it is. */
export async function basketPage(app, link = '', fresh = '') {
  watch(app); try { const [m] = await Promise.all([import('./basketpage.js'), dress(), Promise.race([ready, nap(900)])]); return m.openPage(app, link, fresh); } catch (e) { console.error(e); toast(tx('The basket could not be opened. Reload the page and try again.'), { bad: true }); }
}

let button = null;
/** There is one for the whole page: whoever asks again gets the same one. */
export function basketButton(app) {
  if (button) return button; dress(); watch(app); const n = el('i'), many = n => n === 1 ? tx('Basket, 1 piece') : tx('Basket, {n} pieces', { n }); button = el('button.withtext.basket', { type: 'button', onclick: () => basketPage(app) }, icon('basket'), el('span', tx('Basket')), n); let was = null;
  const show = () => { const c = basket.count(), t = c ? many(c) : tx('Basket, empty'); if (c === was) return; n.textContent = c > 99 ? '99+' : c; n.hidden = !c; button.title = t; button.setAttribute('aria-label', t); if (was !== null && c > was) { n.classList.remove('up'); void n.offsetWidth; n.classList.add('up'); } was = c; }; basket.on(show); show(); return button;
}
/** For the editor. A click puts the map in and opens the basket. A map that was opened from the basket and changed can be saved, or become a piece of its own. */
export function putButton(app) {
  dress(); watch(app); const go = anew => { const p = add(app, anew); if (p) basketPage(app, '', p.id); }, main = el('button.sign', { type: 'button', onclick: () => go(false) }), other = el('button.link', { type: 'button', onclick: () => go(true) }, tx('or add it as another piece')), box = el('div.bk-put', main, other); let was = '';
  const show = () => { const { what } = state(app); if (what === was) return; was = what; main.disabled = what === 'none'; other.hidden = what !== 'changed'; box.classList.toggle('either', what === 'changed'); main.replaceChildren(icon(what === 'in' ? 'check' : 'basket', 21), el('span', what === 'in' ? tx('In the basket') : what === 'changed' ? tx('Save the change') : tx('Put in the basket'))); }; basket.on(show); show(); return box;
}
