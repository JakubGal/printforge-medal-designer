// The page of the basket: every piece with a large picture, what they cost together, and the ways from here: order them, print them, hang them on a wall.
// It is a window over the whole screen with #basket as its address, so "back" leads to where somebody came from. A link with #basket=... shows the basket of somebody else.
import { el, svg, icon, copy, toast, toasts } from './dom.js';
import { tx, said, num, filament, lang, comma, other, speak, LANGS } from './lang.js';
import { money, level, hoursText, FREE } from './parts.js';
import { EXAMPLES } from './examples.js';
import { lastDesign } from './store.js';
import { basket, openPiece, pictures, current, follow, making, glimpse, sweep, nap, rateOf } from './basket.js';
import { addressFor } from './hidden.js';
import { redraw } from './basketshots.js';
import { designOf, textOf, keyFor, titleOf, sizeText, sizeOf, backText, backLines, piecesText, timeText, handText, paintText, readyText, dayText, sum, sketch, linksOf, unpackBasket, piece, newId, freeze, MOST } from '../core/basket.js';
import { SHAPES, DETAIL, colorsOf, filamentNames } from '../core/design.js';
import { painted } from '../core/handmade.js';
import { workText } from '../core/effort.js';
import { CONFIG } from '../../config.js';

/** What the texts of src/core/basket.js need to know about the language of the page. */
export const words = { tx, said, filament, money, number: v => num(v, 2), day: iso => dayText(iso, lang) };
/** The address of this site without the part after #, for links. */
const path = () => location.pathname + location.search, BEHIND = 'trailtile.behind', open = () => /^#basket\b/.test(location.hash);
const line = (l, close) => 'M' + l.map(p => `${p[0].toFixed(1)} ${(-p[1]).toFixed(1)}`).join('L') + (close ? 'Z' : '');
let clips = 0;
/** A drawing of a piece that has no picture yet: its outline and its route in their colours. */
export function drawing(d) { const s = sketch(d), [x0, y0, x1, y1] = s.full, c = s.colors, id = 'bk-map-' + ++clips, inner = s.tiles.map(t => line(t.inner, true)).join(''); return svg('svg', { viewBox: `${x0} ${-y1} ${x1 - x0} ${y1 - y0}`, class: 'bk-drawing', 'aria-hidden': 'true' }, svg('clipPath', { id }, svg('path', { d: inner })), svg('path', { d: s.tiles.map(t => line(t.outer, true)).join(''), fill: c.frame }), svg('path', { d: inner, fill: c.land }), svg('g', { 'clip-path': `url(#${id})` }, s.route.map(l => svg('path', { d: line(l), fill: 'none', stroke: c.route, 'stroke-width': s.line, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' })))); }
const about = v => tx('about {price}', { price: money(v) }), ticks = new WeakMap();
/** The button itself says that the copy is there: a message at the edge of a phone was not seen. */
export function copiedBy(b) {
  const was = ticks.get(b) || { sign: b.firstChild, text: b.lastChild.textContent }; clearTimeout(was.wait); ticks.set(b, was); b.style.minWidth = b.getBoundingClientRect().width + 'px'; b.firstChild.replaceWith(icon('check', 20)); b.lastChild.textContent = tx('Copied');
  was.wait = setTimeout(() => { ticks.delete(b); b.firstChild.replaceWith(was.sign); b.lastChild.textContent = was.text; }, 2600);
}
/** How far the open map is, as the bar in the editor says. */
const far = app => { const p = document.getElementById('progress'), v = /[\d.]+/.exec(p?.querySelector('i')?.style.transform || ''); return app.state.busy && p && !p.hidden ? [p.querySelector('span').textContent, +v?.[0]] : ['', app.state.busy ? 0 : 1]; };

let page = null, bad = '';
export function openPage(app, link = '', fresh = '') {
  let guest = null; if (link) try { guest = unpackBasket(link); if (!guest.length) throw new SyntaxError('basket'); } catch { if (bad !== link) toast(tx('This link is incomplete, so the basket could not be opened.'), { bad: true }); bad = link; setTimeout(() => { bad = ''; }, 500); if (!page && open()) history.replaceState(null, '', path()); return page?.box || null; }
  if (!open()) history.pushState({ ...history.state, basket: true }, '', '#basket'); if (page && page.link === link) { page.render(); page.point(fresh); return page.box; } page?.shut(); page = new Page(app, link, guest); page.point(fresh); return page.box;
}
/** A window with a step of its own in the history: it is gone when that step is. */
export const away = box => { const gone = new Promise(ok => { addEventListener('popstate', ok, { once: true }); setTimeout(ok, 250); }); box.close(); return gone; };
/** The basket makes room for the editor, because a new map is on its way. */
export async function leaveBasket() { if (page?.room && !page.room.closed) await away(page.room); page?.go(() => {}); }
addEventListener('popstate', () => { if (!page || open()) return; const { app, last } = page; page.shut(); if (last && history.state?.edit && !inMap()) app.open(last); });
addEventListener('online', () => { if (page?.failed.size) { page.failed.clear(); page.redo(); } });
const inMap = () => document.body.dataset.screen === 'edit';
/** The map that was open before the page was loaded anew or changed its language: "Back to the map" opens it again. */
function before() { if (inMap()) return null; let was = history.state?.edit; try { was ||= sessionStorage.getItem(BEHIND); } catch { /* nothing is known about it */ } return was ? lastDesign() : null; }

class Page {
  constructor(app, link, guest) {
    this.app = app; this.link = link; this.guest = guest; this.cards = new Map(); this.urls = new Map(); this.failed = new Map(); this.alive = true; this.last = before(); const b = (ico, text, f, cls = 'btn') => el('button.' + cls, { type: 'button', onclick: f }, icon(ico, 20), el('span', text)), fromMap = inMap() || !!this.last;
    this.count = el('span.bk-count'); this.list = el('ul.bk-list', !guest && el('li.bk-more', el('button', { type: 'button', onclick: () => this.start() }, icon('plus', 22), el('span', tx('Make another map'))))); this.strip = el('div.bk-strip', { onclick: () => this.toWall() }); this.rest = el('section.bk-rest', { hidden: true }); this.none = el('section.bk-none', { hidden: true }); this.tries = el('section.bk-tries', { hidden: true }); this.many = el('span'); this.total = el('b'); this.missing = el('p.hint', { hidden: true }); this.kept = el('p.hint.bk-kept');
    this.wall = el('section.bk-wall', { 'aria-label': tx('All pieces together') }, this.strip, b('sofa', tx('Show them on the wall'), () => this.toWall())); this.short = el('div.bk-short', el('p', el('span'), el('b')), el('div.go-on', el('button.sign', { type: 'button', onclick: () => guest ? this.take() : this.order() }, guest ? tx('Keep them') : tx('Order')), !guest && el('button.link', { type: 'button', onclick: () => this.start() }, tx('or add another map'))));
    const sumUp = el('div.bk-sum', { role: 'status' }, this.many, this.total, this.plus = el('span.bk-plus', tx('without delivery')), this.hours = el('span.bk-hours')), ready = readyText(CONFIG.readyInDays, words);
    this.says = { order: el('p'), print: el('h3') }; this.free = el('p.hint', { hidden: true }, FREE); const way = guest ? el('div.bk-way', el('button.sign', { type: 'button', onclick: () => this.take() }, icon('basket', 21), el('span', tx('Put them in my basket'))), el('p', tx('Then you can change them and order them.'))) : el('div.bk-way', el('button.sign', { type: 'button', onclick: () => this.order() }, tx('Order')), this.says.order, !ready && el('p', tx('In the order you can say by which day you need it.')), this.free);
    this.side = el('aside.bk-side', { 'aria-label': tx('Total and order') }, sumUp, this.missing, ready && el('p', ready), way, el('div.bk-way', this.says.print, b('download', tx('Get the files, free'), () => this.files()), el('p', tx('For your own 3D printer, or for a friend who has one: a file for every piece, and a sheet with its colours and settings.'))), el('div.bk-way', el('h3', guest ? tx('Share these maps') : tx('Share the basket')), el('p', guest ? tx('The link opens these maps on any device.') : tx('The link opens this basket on another device, for you or for somebody else.')),
      el('div.bk-share', this.taker = b('copy', tx('Copy the link'), () => this.copyLink()), navigator.share && b('out', tx('Send it'), () => this.send())), this.byHand = el('input', { type: 'text', readOnly: true, hidden: true, 'aria-label': tx('The link'), onfocus: () => this.byHand.select() }), this.told = el('p.hint', { role: 'status', hidden: true }), this.kept));
    this.taker.lastChild.setAttribute('aria-live', 'polite');
    this.back = el('button.btn.bk-back', { type: 'button', onclick: () => this.leave() }, icon('left', 20), el('span', fromMap ? tx('Back to the map') : tx('Start page')));
    this.box = el('dialog.bk', { 'aria-labelledby': 'bk-title', oncancel: e => { if (e.target !== this.box) return; e.preventDefault(); this.leave(); }, onclose: e => { if (e.target === this.box) this.shut(); } }, el('header.bk-bar', this.back, el('div.bk-title', el('h2', { id: 'bk-title', tabIndex: -1 }, guest ? tx('Maps for you') : tx('Your basket')), this.count), el('button.lang', { type: 'button', lang: other, title: LANGS[other], 'aria-label': LANGS[other], onclick: () => this.speak() }, el('abbr', other.toUpperCase()))),
      this.scroll = el('div.bk-scroll', el('div.bk-in', el('div.bk-main', guest && el('p.bk-from', tx('Somebody has sent you these maps. You can turn them in 3D, print them, or put them in your own basket.')), this.wall, this.list, this.none, this.rest, this.tries), this.side)), this.short);
    document.body.append(this.box); this.box.showModal(); app.viewer.away = true; toasts(); this.box.querySelector('#bk-title').focus({ preventScroll: true }); this.off = basket.on(() => this.render()); this.render();
    this.sizes = new ResizeObserver(() => { this.side.style.top = Math.min(24, this.scroll.clientHeight - this.side.offsetHeight - 24) + 'px'; }); this.sizes.observe(this.side); this.sizes.observe(this.scroll);      // where it is higher than the window, it stops when its end can be seen
  }
  pieces() { return this.guest || basket.list(); }
  /** The address of a kept picture for an <img>. */
  url(blob) { let u = this.urls.get(blob); if (!u) this.urls.set(blob, u = URL.createObjectURL(blob)); return u; }

  // ---------------------------------------------------------------- what is on the page
  render() {
    if (!this.alive) return; const list = this.pieces(), s = sum(list), now = new Set(list.map(p => p.id)), n = list.length; for (const [id, c] of this.cards) if (!now.has(id)) { c.box.remove(); this.cards.delete(id); }
    list.forEach((p, i) => { let c = this.cards.get(p.id); if (!c) this.cards.set(p.id, c = new Card(this, p)); c.set(p); if (this.list.children[i] !== c.box) this.list.insertBefore(c.box, this.list.children[i] || null); });
    const waits = list.some(p => !p.facts && designOf(p) && !this.failed.has(keyFor(p))), all = piecesText(s.n, words); this.box.dataset.n = n === 0 ? 'none' : n === 1 ? 'one' : 'many'; this.list.hidden = this.side.hidden = this.short.hidden = !n; this.wall.hidden = n < 2; this.none.hidden = this.tries.hidden = n > 0;
    this.count.textContent = n ? all : ''; this.many.textContent = this.short.querySelector('span').textContent = all; const cost = s.open === n ? waits ? tx('Working out the price') : tx('No price yet') : waits ? tx('{price} so far', { price: money(s.price) }) : about(s.price); this.total.textContent = this.short.querySelector('b').textContent = cost; this.total.classList.toggle('bk-open', s.open === n); this.plus.hidden = s.open === n; this.missing.hidden = !s.open || s.open === n; this.missing.textContent = waits ? tx('Some prices are still being worked out.') : tx('Some pieces have no price yet.');
    this.hours.replaceChildren(...s.open ? [] : [timeText(s.hours, words), handText(s.hand, words)].filter(Boolean).flatMap((t, i) => i ? [el('br'), t] : [t])); if (n && !s.open) this.short.querySelector('span').textContent = tx('{pieces}, {hours} to print', { pieces: all, hours: hoursText(s.hours) });
    const paint = list.some(p => painted(designOf(p) || {})); this.says.order.textContent = paint ? s.n === 1 ? tx('Somebody prints it and paints it for you. You send the order, and the maker answers with the final price, the delivery, how to pay and when it can be ready. Nothing is paid here.') : tx('Somebody prints and paints them for you. You send the order, and the maker answers with the final price, the delivery, how to pay and when they can be ready. Nothing is paid here.') : s.n === 1 ? tx('Somebody prints it for you. You send the order, and the maker answers with the final price, the delivery, how to pay and when it can be ready. Nothing is paid here.') : tx('Somebody prints them for you. You send the order, and the maker answers with the final price, the delivery, how to pay and when they can be ready. Nothing is paid here.'); this.says.print.textContent = this.guest ? tx('Print them') : s.n === 1 ? tx('Or print it yourself') : tx('Or print them yourself');
    this.free.hidden = !list.some(p => designOf(p)?.route); this.kept.hidden = !!this.guest; this.kept.textContent = basket.kept ? tx('Your basket is kept in this browser, on this device.') : tx('This browser keeps nothing, so the basket is gone when you close the page. Copy the link first.'); this.kept.classList.toggle('warn', !basket.kept);
    if (!n && !this.none.childElementCount) this.empty(); if (!this.guest) this.others(); if (n > 1) this.hang(list); this.work();
  }
  /** The pieces side by side, as big as they really are beside each other. */
  hang(list) {
    const sign = list.map(p => p.id + keyFor(p) + !!this.shown?.get(keyFor(p))).join(); if (sign === this.sign) return; this.sign = sign; const all = list.filter(designOf), high = Math.max(...all.map(p => sizeOf(designOf(p))[1])), wide = all.reduce((a, p) => a + sizeOf(designOf(p))[0], 0);
    this.strip.style.setProperty('--wide', (wide / high).toFixed(3)); this.strip.style.setProperty('--gaps', all.length - 1); this.strip.classList.toggle('bk-rows', all.length > 10); this.strip.style.setProperty('--row', all.length > 36 ? '40px' : '66px');
    this.strip.replaceChildren(...all.map(p => { const [w, h] = sizeOf(designOf(p)); return el('span', { style: { '--h': (h / high).toFixed(3), 'aspect-ratio': `${w} / ${h}` } }, this.art(p)); }));
  }
  /** A small picture of a piece from the front, or a drawing until there is one. */
  art(p) { const pic = this.shown?.get(keyFor(p)); return pic ? el('img', { src: this.url(pic), alt: '' }) : drawing(designOf(p)); }
  start() { this.go(() => { this.app.home(); }, null); }
  empty() {
    this.none.replaceChildren(icon('basket', 54), el('h3', tx('Your basket is empty')), el('p', tx('Make a map and put it in here. Then order it, print it yourself, or see several of them together on a wall.')), el('button.sign', { type: 'button', onclick: () => this.start() }, tx('Make a map')));
    this.tries.replaceChildren(el('h3', tx('Or start from one of these')), el('div', EXAMPLES.slice(0, 4).map(e => el('button', { type: 'button', onclick: () => this.go(() => this.app.example(e.id)) }, el('img', { src: `assets/examples/${e.id}${comma ? '-comma' : ''}.webp`, alt: '', width: 320, height: 240, loading: 'lazy' }), el('b', tx(e.title))))));
  }
  /** Maps that are not in the basket: the open one, and those that somebody left before they were put in. */
  others() {
    const { app } = this, s = basket.state(app), left = s.what === 'none' && basket.left(), open = s.what === 'new' || s.what === 'changed' ? { d: app.store.d, piece: s.piece } : left, t = open && JSON.stringify(open.d), drafts = basket.drafts().filter(p => designOf(p) && textOf(p) !== t), sign = [open && t + open.piece?.id, ...drafts.map(p => p.id)].join(); this.rest.hidden = !open && !drafts.length; if (sign === this.restSign) return; this.restSign = sign;
    const put = () => { let id = open.piece?.id; if (!left) id = basket.add(app)?.id; else if (id) basket.change(id, { design: left.d }); else { const p = piece({ d: freeze(left.d), at: Date.now() }); id = basket.put([p]) && p.id; } this.point(id); };
    const row = (p, text, put, ...more) => { const d = designOf(p), name = titleOf(p, words); return el('li', el('div.bk-small', { onclick: more[0] }, drawing(d)), el('div', el('b', name), el('span', text)), el('div.btns', el('button.btn', { type: 'button', 'aria-label': `${put[0]}: ${name}`, onclick: put[1] }, icon('basket', 19), el('span', put[0])), el('button.btn', { type: 'button', 'aria-label': `${tx('Open')}: ${name}`, onclick: more[0] }, el('span', tx('Open'))), more[1] && el('button.icon', { type: 'button', title: tx('Delete'), 'aria-label': `${tx('Delete')}: ${name}`, onclick: more[1] }, icon('trash', 19)))); };
    const day = v => new Date(v).toLocaleDateString(lang === 'en' ? 'en-GB' : lang, { day: 'numeric', month: 'long' }), from = p => { const own = basket.get(p.of); return own ? tx('A changed version of {name}', { name: titleOf(own, words) }) : tx('Last open on {day}', { day: day(p.at) }); };
    this.rest.replaceChildren(el('h3', tx('Not in the basket yet')), el('ul', open && row(piece({ d: freeze(open.d), id: 'open' }), open.piece ? tx('You have changed {name}', { name: titleOf(open.piece, words) }) : left ? tx('The map that you had open last') : tx('The map that you have open'), [open.piece ? tx('Save the change') : tx('Put in the basket'), put], () => this.go(() => left ? app.open(left.d) : app.edit())),
      drafts.map(p => row(p, from(p), [tx('Put in the basket'), () => { const q = { ...p, id: newId(), of: undefined, at: Date.now() }; if (basket.put([q])) { basket.forget(p.id); this.point(q.id); } }], () => this.go(() => openPiece(app, p)), () => { const i = basket.drafts().findIndex(q => q.id === p.id); basket.forget(p.id); toast(tx('{name} is deleted.', { name: titleOf(p, words) }), { action: tx('Undo'), onaction: () => basket.redraft(p, i) }); }))));
  }
  /** Shows where a piece is that has just been put in. */
  point(id) { const c = id && this.cards.get(id); if (!c) return; c.box.classList.remove('fresh'); void c.box.offsetWidth; c.box.classList.add('fresh'); const { top } = c.box.getBoundingClientRect(); if (top < 0 || top > innerHeight - 340) c.box.scrollIntoView({ block: 'center' }); }

  // ---------------------------------------------------------------- pictures and prices that are still missing
  /** One after another: a map has to be built again for its picture. The pieces that somebody sees come first. asked: the basket has changed since it was looked through. */
  async work() {
    this.asked = true; if (this.working) return; this.working = true; const { app } = this;
    try {
      while (this.alive && this.asked) {
        this.asked = false; const list = this.pieces().filter(p => designOf(p) && !this.failed.has(keyFor(p))), need = []; for (const p of list) { const v = await current(keyFor(p)), rate = rateOf(designOf(p)), known = v?.facts?.rate === rate; if (known && (p.facts?.rate !== rate || this.guest && p.facts.price !== v.facts.price)) this.know(p, v.facts); else if (!v || !(known || p.facts?.rate === rate)) need.push(p); } if (!need.length) continue; this.asked = true;
        const p = need.find(q => making(q.id)) || need.find(q => this.cards.get(q.id)?.seen()) || need[0], card = () => this.cards.get(p.id); if (this.busy) { await nap(400); continue; }
        if (making(p.id)) { const done = follow(app, p.id).then(() => true); do card()?.say(...far(app)); while (this.alive && await Promise.race([done, nap(200)]) !== true); if (basket.get(p.id)?.facts && await current(keyFor(p))) { card()?.paint(); continue; } } if (app.state.busy || app.state.looking) { card()?.say(); await nap(250); continue; }
        try { await redraw(app, p, (t, v) => card()?.say(t, v)); this.know(p, (await pictures(keyFor(p))).facts); for (const c of this.cards.values()) if (c.key === keyFor(p)) c.paint(); this.render(); }
        catch (e) { if (e.name === 'AbortError') { await nap(400); continue; } console.error(e); this.failed.set(keyFor(p), e.message); for (const c of this.cards.values()) if (c.key === keyFor(p)) c.paint(); this.render(); }
      }
    } finally { this.working = false; }
  }
  /** What the design of a piece costs is the same for all pieces that have it. */
  know(p, facts) { if (!this.guest) { if (basket.get(p.id)?.d === p.d) basket.change(p.id, { facts }); return; } this.guest = this.guest.map(q => q.id === p.id ? { ...q, facts } : q); this.render(); }
  again(key) { this.failed.delete(key); this.redo(); }
  redo() { for (const c of this.cards.values()) c.paint(); this.render(); }

  // ---------------------------------------------------------------- the ways from here
  /** keys: it was removed with the keyboard, so the next key can put it back, and Tab goes on with the list. */
  remove(p, keys) {
    const list = [...this.cards.keys()], i = list.indexOf(p.id), back = basket.drop(p.id); toast(tx('{name} is out of the basket.', { name: titleOf(p, words) }), { action: tx('Put it back#basket'), onaction: () => { back(); this.point(p.id); if (keys) this.cards.get(p.id)?.name.focus(); } });
    const next = this.cards.get(list[i + 1] || list[i - 1]), on = () => (next ? next.name : this.box.querySelector('#bk-title')).focus(), undo = keys && toasts().querySelector('.toast:last-child button'); if (undo) { undo.addEventListener('keydown', e => { if (e.key === 'Tab') { e.preventDefault(); on(); } }); undo.focus(); } else on();
  }
  /** The link that opens all of them on another device. */
  address() { return this.guest ? addressFor(this.guest.some(p => painted(designOf(p) || {}))) + '#basket=' + this.link : linksOf(addressFor, basket.list()).all; }
  async copyLink() {
    const u = this.address(), ok = await copy(u); this.byHand.hidden = this.told.hidden = ok; if (!ok) { this.byHand.value = u; this.byHand.focus(); this.told.textContent = tx('It could not be copied by itself. The text is selected: press Ctrl+C or choose Copy.'); return; } copiedBy(this.taker);
  }
  async send() { try { await navigator.share({ title: tx('Maps for you'), url: this.address() }); } catch (e) { if (e.name !== 'AbortError') toast(tx('That did not work. Copy the link instead.')); } }
  /** What came in a link goes into the own basket. A map that is there already gets at least as many pieces as the link says, and its name when it had none. */
  take() {
    const have = new Map(basket.list().map(p => [textOf(p), p])), own = p => have.get(textOf(p)), add = this.guest.filter(p => !own(p)), more = this.guest.filter(p => own(p) && (p.n > own(p).n || p.name && !own(p).name)), n = add.length ? basket.put(add.map(p => ({ ...p, id: newId(), at: Date.now() }))) : 0; if (add.length && !n) { toast(tx('The basket is full.'), { bad: true }); return; }
    for (const p of more) { const q = own(p); basket.change(q.id, { n: Math.max(q.n, p.n), ...p.name && !q.name && { name: p.name } }); } const { app } = this; history.replaceState(history.state, '', path() + '#basket'); this.shut(); openPage(app); toast(n || more.length ? tx('They are in your basket now.') : tx('They were in your basket already.')); }
  order() { return this.way('orderBox'); }
  files() { return this.way('filesBox'); }
  async way(name) { if (this.opening) return; this.opening = true; try { const m = await import('./basketorder.js'); if (this.alive) await m[name](this); } catch (e) { console.error(e); toast(tx('This view could not be opened. Reload the page and try again.'), { bad: true }); } finally { this.opening = false; } }
  /** All pieces on the wall of a room. How they hang there is kept with the basket; one that is taken off the wall gets a new place the next time. */
  async toWall() {
    if (this.hanging) return; this.hanging = true;
    try {
      const { openRoom } = await import('./room.js'), was = this.guest ? null : basket.wall, came = new Set(), room = await openRoom(this.app, { room: was?.room, pieces: this.pieces().filter(designOf).map(p => ({ id: p.id, name: titleOf(p, words), at: was?.at?.[p.id], baked: async () => { const b = await this.baked(p); came.add(p.id); return b; } })), onplace: list => {
        if (this.guest) return; const at = Object.fromEntries(Object.entries(basket.wall?.at || {}).filter(([id]) => basket.get(id) && !came.has(id))); for (const q of list) at[q.id] = q.at; basket.hang({ room: room.name, at });
      } }); this.room = room;
    } catch (e) { console.error(e); toast(tx('This view could not be opened. Reload the page and try again.'), { bad: true }); } finally { this.hanging = false; }
  }
  /** What a room needs of a piece. It comes with its pictures, so it may take a while. */
  async baked(p) { for (const key = keyFor(p); this.alive; await nap(250)) { const v = await current(key); if (v?.baked) return v.baked; if (v || this.failed.has(key)) break; } throw new Error('no picture'); }
  edit(p) { if (designOf(p)) this.go(() => { if (this.guest) this.app.open(designOf(p)); else openPiece(this.app, p); }); }

  // ---------------------------------------------------------------- opening and leaving
  /** To another view of the site. "Back" leads to the basket again. */
  go(f, state = { edit: true }) { history.pushState(state, '', path()); this.shut(); f(); }
  /** Back to where somebody came from. After a link or a change of the language there is nothing to go back to. */
  leave() {
    try { sessionStorage.removeItem(BEHIND); } catch { /* nothing was open */ } if (history.state?.basket) { history.back(); return; }
    const { app, last } = this, map = last && !inMap(); history.replaceState(map || inMap() ? { edit: true } : null, '', path()); this.shut(); if (map) app.open(last);
  }
  speak() { try { if (inMap() || this.last) sessionStorage.setItem(BEHIND, 'edit'); } catch { /* the start page opens instead */ } speak(other, '#basket' + (this.link && '=' + this.link)); }
  shut() { if (!this.alive) return; this.alive = this.app.viewer.away = false; if (page === this) page = null; this.off(); for (const d of this.box.querySelectorAll('dialog[open]')) d.close(); if (this.box.open) this.box.close(); this.box.remove(); for (const u of this.urls.values()) URL.revokeObjectURL(u); sweep().catch(() => {}); }
}

// ------------------------------------------------------------------ one piece
class Card {
  constructor(page, p) {
    this.page = page; this.id = p.id; this.key = null; const own = !page.guest, act = (text, f, cls = '') => el('button.link', { type: 'button', class: cls, onclick: f }, text);
    this.pic = el('div.bk-pic', { onclick: () => page.edit(this.p) }); this.wait = el('div.bk-wait', { hidden: true }); this.name = el('h3', { tabIndex: -1 }); this.pen = el('button.icon', { type: 'button', title: tx('Rename'), onclick: () => this.rename() }, icon('edit', 18)); this.head = el('div.bk-name', this.name, own && this.pen);
    this.about = el('p'); this.note = el('p.bk-note', { hidden: true }); this.dots = el('p.bk-dots'); this.cost = el('div.bk-cost'); this.n = el('input', { type: 'text', inputMode: 'numeric', autocomplete: 'off', maxLength: 4, onfocus: () => this.n.select(), onchange: () => this.many(this.n.value), onkeydown: e => { const by = { ArrowUp: 1, ArrowDown: -1 }[e.key]; if (by) { e.preventDefault(); this.many(Math.max(1, this.p.n + by)); } } });
    this.less = el('button', { type: 'button', onclick: () => this.many(this.p.n - 1) }, icon('minus', 18)); this.more = el('button', { type: 'button', onclick: () => this.many(this.p.n + 1) }, icon('plus', 18)); this.fixed = el('b.bk-fixed'); this.edit = act(own ? tx('Edit') : tx('Open in 3D'), () => page.edit(this.p), 'first');
    this.acts = [this.edit, own && act(tx('Copy#piece'), () => { const c = basket.copy(this.id); if (c) { page.point(c.id); toast(tx('This is a copy. Change it, and the first one stays as it is.')); } }), own && act(tx('Remove'), e => page.remove(this.p, !e.detail))].filter(Boolean);
    this.box = el('li.bk-card', el('div.bk-show', this.pic, this.wait), el('div.bk-body', this.head, el('div.bk-about', this.about, this.dots), this.note, el('button.btn.bk-hang', { type: 'button', onclick: () => page.toWall() }, icon('sofa', 20), el('span', tx('See it on a wall'))), el('div.bk-buy', own ? el('div.bk-n', this.less, this.n, this.more) : this.fixed, this.cost), el('div.bk-acts', this.acts)));
  }
  /** Whether somebody can see it now. */
  seen() { const r = this.box.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }
  set(p) {
    const old = this.p; if (old === p) return; this.p = p; const d = designOf(p), name = titleOf(p, words), f = p.facts; this.name.textContent = name; for (const [b, t] of [[this.pen, tx('Rename {name}', { name })], [this.n, tx('How many of {name}', { name })], [this.less, tx('One less of {name}', { name })], [this.more, tx('One more of {name}', { name })], ...this.acts.map(b => [b, `${b.textContent}: ${name}`])]) b.setAttribute('aria-label', t);
    if (document.activeElement !== this.n) this.n.value = p.n; this.less.disabled = p.n < 2; this.more.disabled = p.n >= MOST; this.fixed.textContent = piecesText(p.n, words);
    if (d) { const resin = DETAIL[d.detail].resin; this.about.replaceChildren(`${sizeText(d, words, false)}, ${tx(SHAPES[d.shape].label).toLowerCase()}`, el('br'), tx('Quality: {what}', { what: level(d.detail) }), el('br'), ...painted(d) ? [paintText(d, words), el('br')] : [], tx('Back: {what}', { what: backText(d, words).toLowerCase() })); const note = backLines(d); this.note.hidden = !note.length; this.note.textContent = tx('Text on the back: {text}', { text: note.join('\n') }); const c = f?.colours || [], names = filamentNames(c).map(filament); this.dots.hidden = !c.length; this.dots.replaceChildren(el('span.sr', tx('Colours: {list}', { list: [...resin ? [tx('Resin')] : [], ...names].join(', ') })), ...(resin ? [[colorsOf(d).resin, tx('Resin')]] : []).concat(c.map((v, i) => [v, names[i]])).map(([v, t]) => el('i', { title: t, style: { background: v } }))); }
    else { this.about.textContent = tx('This map cannot be read any more. You can only remove it.'); this.edit.hidden = true; } this.price(); if (this.key !== keyFor(p)) { this.key = keyFor(p); this.paint(); }
  }
  price() { const { p } = this, f = p.facts; this.cost.replaceChildren(...f ? [el('b', about(f.price * p.n)), p.n > 1 && el('span.bk-each', tx('{price} each', { price: money(f.price) })), el('span', f.hand ? tx('{hours} to print, {time} to paint', { hours: hoursText(f.hours * p.n), time: workText(f.hand * p.n, words) }) : tx('{hours} to print', { hours: hoursText(f.hours * p.n) }))].filter(Boolean) : [el('span', designOf(p) && !this.page.failed.has(keyFor(p)) ? tx('Working out the price') : tx('No price yet'))]); }
  /** The picture, or a drawing until there is one. */
  async paint() {
    const { key, page } = this, d = designOf(this.p), kept = await pictures(key), early = !kept?.big && d ? await glimpse(key) : null, v = early ? { big: early } : kept; if (this.key !== key || !page.alive) return; this.early = !!early; this.price(); if (v?.big) { this.wait.hidden = true; if (v.front) (page.shown ||= new Map()).set(key, v.front); this.pic.className = 'bk-pic'; this.pic.style.setProperty('--pic', `url("${page.url(v.big)}")`); this.pic.replaceChildren(el('img', { src: page.url(v.big), alt: '', decoding: 'async', draggable: false })); if (page.pieces().length > 1) page.hang(page.pieces()); }
    else if (d) { this.pic.className = 'bk-pic bare'; this.pic.replaceChildren(drawing(d)); } else this.wait.hidden = true;
    const why = page.failed.get(key); if (!v?.big && why) { this.wait.hidden = false; this.wait.className = 'bk-wait bad'; this.wait.replaceChildren(el('span', why), el('button.link', { type: 'button', onclick: () => { this.name.focus({ preventScroll: true }); page.again(key); } }, tx('Try again'))); } else if (this.wait.classList.contains('bad')) this.say();
  }
  /** How far the picture is. part: from 0 to 1 */
  say(text, part) { if (this.early) { this.wait.hidden = true; return; } this.wait.hidden = false; this.wait.className = 'bk-wait'; if (!this.wait.querySelector('i')) this.wait.replaceChildren(el('span'), el('div', el('i'))); this.wait.querySelector('span').textContent = text || tx('Drawing the picture'); this.wait.querySelector('i').style.transform = `scaleX(${Math.max(0.03, Math.min(1, part || 0))})`; }
  many(v) {
    const t = String(v).trim(), n = /^\d+$/.test(t) ? +t : NaN; if (n === 0) { this.page.remove(this.p, true); return; } if (n > MOST) toast(tx('At most {n} pieces of one map.', { n: MOST })); if (n >= 1) basket.change(this.id, { n: Math.min(MOST, n) }); this.n.value = this.p.n;
  }
  rename() {
    const i = el('input', { type: 'text', value: titleOf(this.p, words), maxLength: 60, 'aria-label': tx('Name in the basket'), enterKeyHint: 'done' }), hint = el('p.hint', tx('Only the name in the basket changes, not the text on the frame.')); let over = false;
    const done = keep => { if (over) return; over = true; const v = i.value.trim(), own = titleOf({ ...this.p, name: '' }, words), near = document.activeElement === i; this.head.replaceChildren(this.name, this.pen); hint.remove(); if (keep) basket.change(this.id, { name: v === own ? '' : v }); if (near) this.pen.focus({ preventScroll: true }); };
    i.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); done(e.key === 'Enter'); } }); i.addEventListener('blur', () => done(true)); this.head.replaceChildren(i); this.head.after(hint); i.focus(); i.select();
  }
}
