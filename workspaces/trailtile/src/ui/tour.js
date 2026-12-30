// Walks through the real page. A ring shows the control that is meant, a small card beside it says what to do, and the person does it, or lets a hand do it.
// The walks themselves stand in tours.js: { id, steps, begin(app, walk), end(app, walk, how) }. Everything in a step is optional except its title and its words:
//   at           the control: a selector, an element, a list of them, or a function (app, walk) that gives one. Without it, or with null, the card stands alone
//   open         async (app, walk): opens what has to be open. It runs again when somebody went elsewhere and wants to go on
//   box          the window in which this step happens (a selector). Every other window is closed
//   title, words texts, or functions that give them; words may be a list with elements in it
//   show         (app, walk): keeps these words up to date, several times a second
//   was, done    was(app, walk): how things are at first. done(app, walk, was): true once it is done, 'other' when somebody chose something else, which is fine too
//   stay         true: nobody is led on by itself once it is done. free: "Next" is there from the beginning
//   act, doit    async (app, hand, walk): does it with the real controls; doit: other words for "Do it for me"
//   after        async (app, walk, state): small things that belong to the step, once it is 'done' or somebody chose something 'other'
//   field        a text field (a selector, or a function that gives one) that gets the cursor
//   when         (app, walk): whether this step exists at all. likely: it is counted already while the first step is open
//   early        it is about finding a map: once there is one, the walk goes on at once
//   floor        "Back" does not lead before this step, and never before the first one that was shown
//   foot         it is about the price and the yellow button below the settings, which phones leave out otherwise
//   buttons      (app, walk) => [[text, function, look], ...] in place of "Next"
import { el, svg, icon, narrow, touch } from './dom.js';
import { tx } from './lang.js';
import { dress } from './guide.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)'), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), get = (v, ...a) => typeof v === 'function' ? v(...a) : v, now = () => performance.now();
export const nap = ms => new Promise(ok => setTimeout(ok, ms));
/** Whether the page has nothing to do right now. */
export const quiet = app => !app.state.busy && !app.state.looking && !document.body.hasAttribute('data-wait');
/** Waits until the page has been at rest for a moment. */
export async function settled(app, most = 20000, go = () => true) { for (let t0 = now(), n = 0; n < 4 && now() - t0 < most && go(); n = quiet(app) ? n + 1 : 0) await nap(90); }

// ------------------------------------------------------------------ what can be seen
const seen = e => !!e?.isConnected && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden', known = new WeakMap();
/** Everything around an element that can scroll it out of sight, the nearest first. */
function holders(e) { const k = known.get(e); if (k && now() - k.t < 400) return k.l; const l = []; for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (/auto|scroll|hidden|clip/.test(getComputedStyle(p).overflowY)) l.push(p); known.set(e, { t: now(), l }); return l; }
/** The part of these elements that can be seen on the screen: [left, top, right, bottom], or null. On phones the name of an open part of the settings lies over its first 50 pixels. */
function sight(list) {
  let u = null; for (const e of list) {
    const q = e.getBoundingClientRect(); let b = [Math.max(0, q.left), Math.max(0, q.top), Math.min(innerWidth, q.right), Math.min(innerHeight, q.bottom)];
    for (const h of holders(e)) { const a = h.getBoundingClientRect(), lid = narrow.matches && h.classList.contains('pages') && !e.closest('header') ? 50 : 0; b = [Math.max(b[0], a.left), Math.max(b[1], a.top + lid), Math.min(b[2], a.right), Math.min(b[3], a.bottom)]; }
    if (b[2] - b[0] < 6 || b[3] - b[1] < Math.min(18, q.height / 2)) continue; u = u ? [Math.min(u[0], b[0]), Math.min(u[1], b[1]), Math.max(u[2], b[2]), Math.max(u[3], b[3])] : b;
  } return u;
}
const inside = ([x, y], P) => { let on = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [a, b] = P[i], [c, d] = P[j]; if (b > y !== d > y && x < (c - a) * (y - b) / (d - b) + a) on = !on; } return on; };
const reach = 'a[href], button:not(:disabled):not([tabindex="-1"]), input:not(:disabled):not([type=file]), select, textarea, summary, canvas', stops = list => list.flatMap(b => [...(b.matches(reach) ? [b] : []), ...b.querySelectorAll(reach)]).filter(seen);

// ------------------------------------------------------------------ the hand
/** Does a step with the real controls, slowly enough to be followed. */
class Hand {
  constructor(walk) { this.walk = walk; this.e = el('div.walk-hand', { hidden: true, class: touch ? 'finger' : '' }, touch ? el('i') : svg('svg', { viewBox: '0 0 24 24', width: 34, height: 34, 'aria-hidden': 'true' }, svg('path', { d: 'M5 2.500v16.500l4.300-4 2.700 6.300 3-1.300-2.700-6.100h6L5 2.500Z' }))); }
  put(x, y) { this.e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; }
  /** Leads to a control: opens what hides it, scrolls to it and points at it. where: at which part of it, from 0 to 1. */
  async to(t, where = [0.5, 0.5]) {
    const e = typeof t === 'string' ? document.querySelector(t) : t; if (!e) throw new Error(`walk: ${t}`); const face = e.matches('[type=radio], [type=checkbox]') ? e.closest('label') || e : e;
    if (this.walk.unfold([face])) await nap(80); this.walk.bring([face]); await this.walk.rest(face); if (calm.matches) return e;
    const r = face.getBoundingClientRect(); await this.spot(r.left + r.width * where[0], r.top + r.height * where[1]); return e;
  }
  /** Points at a spot of the screen. At first it comes out of the card. */
  async spot(x, y) {
    if (calm.matches) return; if (this.e.hidden) { const b = this.walk.card.getBoundingClientRect(); this.e.hidden = false; this.e.classList.add('jump'); this.put(b.left + Math.min(60, b.width / 3), b.bottom - 28); this.e.getBoundingClientRect(); this.e.classList.remove('jump'); }
    this.put(x, y); await nap(520);
  }
  async tap() { if (calm.matches) return; this.e.classList.add('down'); await nap(180); this.e.classList.remove('down'); }
  async press(t, where) { const e = await this.to(t, where); await this.tap(); e.click(); await nap(calm.matches ? 0 : 140); return e; }
  /** Writes into a text field, letter by letter. On phones the field only hears that it is its turn, because the keyboard would hide half of the page. */
  async type(t, text) {
    const e = await this.to(t, [0.3, 0.55]); await this.tap(); if (touch) e.dispatchEvent(new FocusEvent('focus')); else e.focus({ preventScroll: true }); const n = Math.max(1, Math.ceil(text.length / 22)), put = s => { e.value = s; e.dispatchEvent(new Event('input', { bubbles: true })); };
    if (!calm.matches) for (let i = n; i < text.length; i += n) { put(text.slice(0, i)); await nap(60); } put(text); e.dispatchEvent(new Event('change', { bubbles: true })); await nap(80); return e;
  }
  /** Moves a slider to a value. */
  async slide(t, to) {
    const e = await this.to(t, [0.5, 0.5]), from = +e.value, r = e.getBoundingClientRect(), at = v => r.left + 9 + (r.width - 18) * (v - e.min) / (e.max - e.min), put = v => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }; if (calm.matches) { put(to); return e; }
    this.put(at(from), r.top + r.height / 2); await nap(320); this.e.classList.add('down', 'jump'); for (let t0 = now(), f = 0; f < 1;) { f = Math.min(1, (now() - t0) / 800); const v = from + (to - from) * f * f * (3 - 2 * f); put(v); this.put(at(v), r.top + r.height / 2); await nap(30); } put(to); this.e.classList.remove('down', 'jump'); return e;
  }
  /** Chooses one line of a list. */
  async choose(t, v) { const e = await this.to(t, [0.8, 0.5]); await this.tap(); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); await nap(80); return e; }
  hide() { this.e.hidden = true; this.e.classList.remove('down', 'jump'); }
}

// ------------------------------------------------------------------ the walk
const WAYS = ['pointerdown', 'pointerup', 'pointercancel', 'wheel', 'touchmove'], BARS = '.room-tools, .room-top > *, .shot-tools > *, .shot-top > *';
export class Walk {
  constructor(app, tour) {
    Object.assign(this, { app, tour, steps: tour.steps, i: -1, floor: 0, run: 0, side: '', state: '', touched: 0, moved: 0, aimed: 0, loud: 0, looked: 0, asked: 0, lost: 0, elsewhere: '', tower: [], from: document.activeElement, before: app.walk }); this.hand = new Hand(this);
    this.veil = el('div.walk-veil', { hidden: true }); this.ring = el('div.walk-ring', { hidden: true }); this.no = el('span.walk-no'); this.title = el('h2', { id: 'walk-title' }); this.text = el('div.walk-words', { id: 'walk-words' }); this.foot = el('div.walk-foot'); this.tip = el('i.walk-tip');
    this.card = el('section.walk-card.walk-early', { role: 'dialog', tabIndex: -1, 'aria-labelledby': 'walk-title', 'aria-describedby': 'walk-words' }, el('header', this.no, this.title, el('button.icon', { type: 'button', title: tx('End the walk'), 'aria-label': tx('End the walk'), onclick: () => this.stop('left') }, icon('close', 20))), this.text, this.foot, this.tip);
    this.news = el('p.sr', { 'aria-live': 'polite' }); this.guard = el('div.walk-guard', { hidden: true }); this.card.addEventListener('pointermove', () => { this.aimed = now(); });
    this.box = el('div', { id: 'walk', popover: 'manual' }, this.veil, this.ring, this.card, this.news, this.guard, this.hand.e); this.typed(!!this.from?.matches?.(':focus-visible:not(input)'));
  }
  async start(i = 0) {
    const { app } = this; await app.walk?.stop('next'); app.walk = this; await dress(); document.body.dataset.walk = this.tour.id; this.began = now(); this.off = app.store.on((d, why) => { this.touched = now(); this.tour.heard?.(app, this, d, why); });
    addEventListener('keydown', this.keys); addEventListener('input', this.wrote, true); for (const k of WAYS) addEventListener(k, this.press, { capture: true, passive: true }); await this.tour.begin?.(app, this); this.tick(); await this.go(i); return this;
  }
  press = e => {
    const mine = this.card.contains(e.target); if (e.type === 'wheel' || e.type === 'touchmove') { if (!mine) this.moved = now(); return; }
    this.down = e.type === 'pointerdown'; this.touched = now(); if (!this.down) return; this.typed(false); if (!mine && !this.find().some(f => f.contains(e.target))) this.moved = now();      // whoever goes somewhere else is not led back at once
  };
  wrote = e => { if (this.find().some(f => f.contains(e.target))) this.typing = { e: e.target, t: now() }; };
  /** The card shows which of its buttons is chosen only to people who use the keyboard. */
  typed(yes) { this.box.toggleAttribute('data-keys', yes); }

  // ---------------------------------------------------------------- from step to step
  exists(s) { return s.shown || !s.gone && (!s.when || s.likely && !this.i || !!s.when(this.app, this)); }
  /** Goes to a step. way 1: forward, and what is done already is left out; -1: back. */
  async go(i, way = 1) {
    const { app, steps } = this; let s, was; for (;; i += way) { if (i < this.floor) return; s = steps[i]; if (!s) break; if (s.when && !s.when(app, this)) continue; was = s.was?.(app, this); if (way < 0 || s.done?.(app, this, was) !== true) break; s.gone = !this.step; }      // what is done before the first step does not count, what is done later keeps its number
    if (!s) { this.stop('end'); return; } if (s.floor || !this.step) this.floor = i; s.shown = true; const run = ++this.run;
    Object.assign(this, { i, step: s, way, was, state: '', okAt: 0, lost: 0, sought: 0, aside: false, stuck: false, side: '', opening: true, acting: false, did: false, penned: 0 }); document.body.toggleAttribute('data-walk-foot', !!s.foot); this.hand.hide(); this.write(); await this.show(run);
  }
  next = async () => { const s = this.step, { i, run } = this; if (this.leaving) return; this.leaving = true; try { const d = s.done?.(this.app, this, this.was); if (d) await s.after?.(this.app, this, d === true ? 'done' : 'other'); } finally { this.leaving = false; } if (run === this.run) await this.go(i + 1); };
  back = () => this.go(this.i - 1, -1);
  /** Goes on without a press. */
  onward() { this.shield(); this.next(); }
  /** Somebody may be about to press a button of the card just when it leaves, so for a moment nothing can be hit where it stood. under: the card itself still can. */
  shield(under = false) { const r = this.card.getBoundingClientRect(), g = this.guard; g.style.cssText = `left: ${r.left}px; top: ${r.top}px; width: ${r.width}px; height: ${r.height}px`; g.classList.toggle('walk-under', under); g.hidden = false; clearTimeout(this.shut); this.shut = setTimeout(() => { g.hidden = true; }, under ? 450 : 700); }
  /** Opens what the step needs, and leads there. */
  async show(run = this.run) {
    const { app, step: s } = this; this.opening = true; if (this.aside) { this.aside = false; this.write(); }
    if (s.box !== 'any') { const own = s.box && document.querySelector(s.box); if (!own) await app.see?.('three'); for (const d of document.querySelectorAll('dialog[open]')) if (d !== own) if (d === app.map?.box) app.map.close(); else d.close(); }
    await s.open?.(app, this); if (this.unfold()) await nap(80); for (let t0 = now(); run === this.run && now() - t0 < (quiet(app) ? 6000 : 25000) && (this.aims() && !this.find().length || document.getElementById('panel').inert);) await nap(80);
    if (run !== this.run) return; this.bring(); await nap(calm.matches ? 0 : 60); const [to] = this.find(); if (to) await this.rest(to); if (run !== this.run) return; this.opening = false; this.lost = 0; if (!s.show) this.tell(); this.focus(); if (this.eager === run) this.doIt();
  }
  /** Lets the hand do the step. */
  doIt = async () => {
    const { app, step: s, run } = this; if (this.opening) { this.eager = run; return; } if (this.acting) return; this.acting = true; this.buttons();
    try { await s.act(app, this.hand, this); } catch (e) { console.warn(e); } if (run !== this.run) return; this.hand.hide(); this.acting = false; this.did = true; this.lost = 0; this.touched = now(); if (!s.done) this.next(); else this.buttons();
  };
  /** Waits until the map is finished, because only then it knows its houses. Meanwhile the button says why nothing happens. */
  async ready(most = 30000) { const { run } = this, b = this.foot.querySelector('.walk-do span'), t = b?.textContent; if (b && !quiet(this.app)) b.textContent = tx('Waiting for the map'); await settled(this.app, most, () => run === this.run); if (b) b.textContent = t; }
  stop = async how => {
    if (this.over) return; this.over = true; this.run++; this.off?.(); removeEventListener('keydown', this.keys); removeEventListener('input', this.wrote, true); for (const k of WAYS) removeEventListener(k, this.press, true);
    const had = this.card.contains(document.activeElement); this.box.remove(); for (const k of ['data-walk', 'data-walk-foot']) document.body.removeAttribute(k); document.body.style.removeProperty('--walk'); if (this.app.walk === this) this.app.walk = null; const to = this.find()[0]; if (had) (stops(to ? [to] : [])[0] || [this.from, this.app.viewer?.el].find(seen))?.focus({ preventScroll: true }); await this.tour.end?.(this.app, this, how);
  };

  // ---------------------------------------------------------------- the card
  write() {
    const { step: s } = this, all = this.steps.filter(q => q === s || this.exists(q)), n = all.indexOf(s) + 1; this.no.textContent = `${n}/${all.length}`; this.no.setAttribute('aria-label', tx('Step {a} of {b}', { a: n, b: all.length })); this.said = ''; this.tell(); this.buttons();
  }
  /** The words of the step, whenever they are others than before: some of them depend on what is open. */
  tell() {
    const { app, step: s } = this, t = get(s.title, app, this), words = [get(s.words, app, this)].flat().filter(Boolean), say = [t, ...words.map(w => typeof w === 'string' ? w : w.textContent)].join('. '); if (say === this.said) return;
    this.said = this.news.textContent = say; this.title.textContent = t; this.text.replaceChildren(...words.map(w => typeof w === 'string' ? el('p', w) : w));
  }
  buttons() {
    const { app, step: s, state } = this, b = (t, f, look = '', ico) => el('button', { type: 'button', class: look, onclick: f }, ico, el('span', t)), had = this.foot.contains(document.activeElement); this.card.dataset.state = this.aside ? 'aside' : state; this.card.classList.toggle('acting', !!this.acting);
    if (this.aside) { const t = tx('The walk waits for you'), w = this.elsewhere || tx('Look around as long as you like.'); this.title.textContent = t; this.text.replaceChildren(el('p', w)); this.news.textContent = `${t}. ${w}`; this.foot.replaceChildren(b(tx('Go on with the walk'), () => this.again(), 'sign')); return; }
    const own = s.buttons?.(app, this), free = s.free || !s.act && !s.done, last = !this.steps.slice(this.i + 1).some(q => this.exists(q));
    this.foot.replaceChildren(...own ? own.map(([t, f, look]) => b(t, f, look)) : [
      state === 'done' ? el('span.walk-ok', icon('check', 20), el('span', tx('Done'))) : state === 'other' ? el('span.walk-ok', icon('check', 20), el('span', tx('That works too'))) : s.act ? Object.assign(b(get(s.doit) || tx('Do it for me'), this.doIt, 'btn walk-do', finger()), { disabled: !!this.acting }) : '',
      el('span.walk-gap'), this.i > this.floor ? el('button.icon', { type: 'button', title: tx('One step back'), 'aria-label': tx('One step back'), onclick: this.back }, icon('left', 20)) : '',
      b(last ? tx('Finish') : free || state ? tx('Next') : tx('Skip'), this.next, free || state ? 'sign walk-next' : 'link walk-next')].filter(Boolean)); if (had) this.focus();
  }
  /** Goes on after somebody went elsewhere. */
  async again() { await this.tour.again?.(this.app, this); this.write(); await this.show(); }
  /** The cursor goes into the field that is meant, else to the main button of the card. On phones it stays away from fields, because the keyboard would hide everything. */
  focus() { const s = this.step; if (!s) return; const sel = get(s.field, this.app, this), f = !touch && !this.aside && !this.state && sel && document.querySelector(sel); if (f) { f.focus({ preventScroll: true }); f.select?.(); return; } (this.foot.querySelector('.walk-do:not(:disabled), .sign, .walk-next') || this.card).focus({ preventScroll: true }); }
  keys = e => {
    const { card } = this, on = card.contains(e.target); if (e.defaultPrevented) return; if (e.key === 'Tab') this.typed(true);
    if (e.key === 'Escape') { if (!on && document.querySelector('dialog:modal, #picker, #card:not([hidden])')) return; e.preventDefault(); e.stopPropagation(); this.stop('left'); return; }
    // The Tab key leads from the card to the control that is meant, and with Shift back again. Everything else on the page can be reached as always.
    if (e.key !== 'Tab' || this.aside) return; const mine = stops([card]), theirs = stops(this.find()), i = mine.indexOf(e.target), to = on && !e.shiftKey && i === mine.length - 1 ? theirs[0] : !on && e.shiftKey && e.target === theirs[0] ? mine.at(-1) : null; if (to) { e.preventDefault(); to.focus(); }
  };

  // ---------------------------------------------------------------- where things are
  /** Whether there is a control to point at. */
  aims() { return get(this.step?.at, this.app, this) != null; }
  /** What is meant right now, as far as it can be clicked. */
  find() { const at = get(this.step?.at, this.app, this), top = this.tower.at(-1); return [at].flat().map(e => typeof e === 'string' ? [...document.querySelectorAll(e)].find(seen) : e).filter(e => seen(e) && (!top || top.contains(e))); }
  /** The window on top. The walk has to live inside of it, because everything around an open window cannot be clicked. */
  layer() { const open = [...document.querySelectorAll('dialog:modal')]; this.tower = this.tower.filter(d => open.includes(d)); for (const d of open) if (!this.tower.includes(d)) this.tower.push(d); return this.tower.at(-1) || document.body; }
  /** Where the card begins when it lies at the bottom, as on phones. */
  strip() { return innerHeight - this.card.offsetHeight - 8 - (parseFloat(getComputedStyle(this.box).getPropertyValue('--safe-low')) || 0); }
  /** Opens everything that is folded over these elements, and says whether there was anything. */
  unfold(list = [get(this.step?.at, this.app, this)].flat()) { let n = 0; for (const e of list) for (let m = typeof e === 'string' ? document.querySelector(e) : e; (m = m?.parentElement?.closest('details'));) if (!m.open) { m.open = true; n++; } return !!n; }
  /** The window that can scroll an element, and between which heights of it the element should stand. */
  room(e) {
    const root = document.scrollingElement, box = holders(e).find(h => h.scrollHeight > h.clientHeight + 2) || root, a = box === root ? { top: document.getElementById('bar').getBoundingClientRect().bottom, bottom: innerHeight } : box.getBoundingClientRect(), low = narrow.matches ? this.strip() : innerHeight;
    return { box, a, top: Math.max(0, a.top) + (box.classList.contains('pages') && narrow.matches ? 60 : 12), end: Math.min(a.bottom, low) - 12 };
  }
  /** Scrolls until these elements can be seen: in the settings with the name of their part on top, elsewhere in the middle. When there is no room for all of them, the last one counts: it came last. */
  bring(list = this.find()) {
    const e = list[0]; if (!e) return; this.unfold([e]); { const { left, right, width } = e.getBoundingClientRect(); if (width < innerWidth && (left < 0 || right > innerWidth)) e.scrollIntoView({ block: 'nearest', inline: 'center' }); }
    const { box, a, top, end } = this.room(e), all = list.map(e => e.getBoundingClientRect()), u = { top: Math.min(...all.map(q => q.top)), bottom: Math.max(...all.map(q => q.bottom)) }, r = u.bottom - u.top > end - top ? all.at(-1) : u, tall = r.bottom - r.top;
    const part = box.classList.contains('pages') && !narrow.matches && e.closest('[id^="part-"]'), up = part && part.getBoundingClientRect().top - a.top; if (part && r.bottom - up <= end) { if (Math.abs(up) > 4) this.glide(box, up); return; }
    if (r.top >= top && r.bottom <= end) return; this.glide(box, tall > end - top ? r.top - top : (r.top + r.bottom - top - end) / 2);
  }
  /** Scrolls. The settings hold everything still that somebody looks at, whenever something above it grows; that would stop this way in the middle, so for a moment they let go, and look afterwards which part is in view. */
  glide(box, top) { const p = this.app.panel; if (box === p?.body) { p.going ||= p.part || 'style'; clearTimeout(p.gone); p.gone = setTimeout(() => { p.going = ''; p.spy(); }, 800); } box.scrollBy({ top, behavior: calm.matches ? 'instant' : 'smooth' }); }
  /** Whether a part of the control cannot be seen, although there is room for all of it. r: what can be seen. */
  cut(r) { const l = this.find(), q = l.map(e => e.getBoundingClientRect()), h = Math.max(...q.map(b => b.bottom)) - Math.min(...q.map(b => b.top)), { top, end } = this.room(l[0]); return r[3] - r[1] < h - 6 && h <= end - top; }
  /** Waits until an element does not move any more. */
  async rest(e) { for (let n = 0, was = '', t0 = now(); n < 3 && now() - t0 < 1300;) { await nap(40); const r = e.getBoundingClientRect(), k = `${Math.round(r.left)} ${Math.round(r.top)}`; n = k === was ? n + 1 : 0; was = k; } }
  /** The bars of the window on top, which need their place too. Some of them come only when a picture is ready. */
  bars() { return [...this.tower.at(-1)?.querySelectorAll(BARS) || []].filter(seen).map(e => { const q = e.getBoundingClientRect(); return [q.left - 8, q.top - 8, q.right + 8, q.bottom + 8]; }); }
  /** The outline of the piece in the 3D view, on the screen: its lower edge and the top of its land. */
  piece() {
    const v = this.app.viewer; if (document.body.dataset.screen !== 'edit' || !v?.lay || this.tower.length) return null; const b = v.el.getBoundingClientRect(), O = v.lay.outer; return [0, 16].map(z => O.map(q => { const [x, y] = v.screen([q[0], q[1], z]); return [x + b.left, y + b.top]; }));
  }
  tick = () => {
    if (this.over) return; requestAnimationFrame(this.tick); const t = now(), home = this.layer(); if (this.box.parentElement !== home || !this.box.matches(':popover-open')) { const had = this.card.contains(document.activeElement); home.append(this.box); this.box.showPopover(); this.painted = ''; if (had || document.activeElement === document.body) this.focus(); }
    const list = this.step ? this.find() : [], r = sight(list), other = list[0] !== this.aim; if (other || list.length > this.many) { this.aim = list[0]; if (other) this.stuck = false; if (list[0] && !this.opening && !this.aside) { if (!this.step.show) this.tell(); if (!this.acting) this.bring(list); } } this.many = list.length; this.paint(this.aside ? null : r, t); if (t - this.looked > 110) { this.looked = t; this.near = this.bars().join(); this.watch(r, t); }
  };
  /** Follows what the person does: goes on once the step is done, and waits aside while somebody is elsewhere. */
  watch(r, t) {
    const { app, step: s, typing: w } = this; if (!s || this.opening || this.leaving) return; if (!quiet(app)) this.loud = t;
    if (w && t - w.t > 1400) { this.typing = null; if (!this.acting && w.e === document.activeElement && w.e.matches('input[type=text]')) w.e.dispatchEvent(new Event('change', { bubbles: true })); }      // some fields listen only when somebody leaves them, and nobody says so
    const d = s.done?.(app, this, this.was), state = d === true ? 'done' : d && !this.acting && t - this.touched > 900 ? 'other' : ''; if (state !== this.state) { this.state = state; this.okAt = t; if (!this.aside) { if (!s.show) this.tell(); this.buttons(); } } if (!this.aside) s.show?.(app, this);
    // after a step back nobody is pushed forward again; and nobody who is writing: they press "Next", or leave the field and see what they wrote for a moment
    const writes = document.activeElement?.matches?.('input[type=text], input[type=search], textarea') && !this.card.contains(document.activeElement), wait = this.penned && !this.did ? 2400 : 500; if (writes) this.penned = t; if (state === 'done' && this.way > 0 && !s.stay && !this.acting && !this.down && (s.early || !(writes && !this.did) && t - Math.max(this.okAt, this.touched, this.did ? 0 : this.penned) > wait && t - this.aimed > 900 && (t - this.loud > 900 || t - this.okAt > 12000))) { this.onward(); return; }
    const far = get(this.tour.elsewhere, app, this) || ''; if (far !== this.elsewhere) { this.elsewhere = far; if (far) this.aside = true; if (this.aside) this.buttons(); } if (far) return;
    if (r && (this.high || state !== 'done' && this.cut(r)) && !this.acting && this.sought < 4 && t - this.moved > 2500 && t - this.asked > 700) { this.sought++; this.asked = t; this.bring(); }      // on phones the card belongs to the bottom, as long as the control can be scrolled away from there. And when something above it has grown, half of the control may have slipped below the edge
    if (r || this.acting || state === 'done' || !this.aims()) { this.lost = 0; if (this.aside) { this.aside = false; this.write(); } } else { this.lost ||= t; if (!this.aside && t - this.lost > 500 && this.sought < 4 && t - this.moved > 2500 && this.find().length) { this.sought++; this.lost = 0; this.bring(); } else if (t - this.lost > 900 && !this.aside) { this.aside = true; this.buttons(); } }      // the page may still have been on its way to somewhere else
  }

  // ---------------------------------------------------------------- the picture
  /** Draws the ring, the shade around it and the card. The ring glides to a new control; once there, it sticks to it. */
  paint(r, t) {
    const W = innerWidth, H = innerHeight, g = this.step?.gap ?? (this.aim?.id === 'stage' ? -5 : 6), q = r && [Math.max(3, r[0] - g), Math.max(3, r[1] - g), Math.min(W - 3, r[2] + g), Math.min(H - 3, r[3] + g)], k = this.stuck || calm.matches || !this.at ? 1 : 1 - Math.exp(-(t - (this.last || t)) / 80); this.last = t;
    this.at = q && (this.at || q).map((v, i) => Math.abs(q[i] - v) < 0.7 ? q[i] : v + (q[i] - v) * k); if (q && this.at.every((v, i) => v === q[i])) this.stuck = true;
    const a = this.at, key = `${a?.map(v => v.toFixed(1))} ${W} ${H} ${this.card.offsetWidth} ${this.card.offsetHeight} ${this.aside} ${this.tower.length} ${this.near} ${this.state} ${this.opening && 1 + (t - this.began > 1500)} ${document.body.dataset.screen}`; if (key === this.painted || !this.step) return; this.painted = key;
    this.ring.hidden = !a; this.veil.hidden = !a; this.ring.classList.toggle('walk-big', !!q && (q[2] - q[0]) * (q[3] - q[1]) > W * H * 0.3); if (!this.opening) this.place(q); else if (narrow.matches) this.place(null); else if (this.spot) this.put(clamp(this.spot[0], 12, W - this.card.offsetWidth - 12), clamp(this.spot[1], 8, H - this.card.offsetHeight - 8), 'free'); else if (t - this.began > 1500) this.place(q);      // while the page is on its way to the next control the card stays, so its buttons do not run away; the first time it waits until it knows its place
    if (a) {
      const round = (x0, y0, x1, y1, c) => `M${x0 + c} ${y0}H${x1 - c}Q${x1} ${y0} ${x1} ${y0 + c}V${y1 - c}Q${x1} ${y1} ${x1 - c} ${y1}H${x0 + c}Q${x0} ${y1} ${x0} ${y1 - c}V${y0 + c}Q${x0} ${y0} ${x0 + c} ${y0}Z`, stage = document.getElementById('stage'), s = !this.tower.length && document.body.dataset.screen === 'edit' && !this.find().some(e => stage.contains(e)) && stage.getBoundingClientRect();
      this.ring.style.cssText = `transform: translate(${a[0]}px, ${a[1]}px); width: ${a[2] - a[0]}px; height: ${a[3] - a[1]}px`; this.veil.style.clipPath = `path(evenodd, "M0 0H${W}V${H}H0Z${s ? `M${s.left} ${s.top}H${s.right}V${s.bottom}H${s.left}Z` : ''}${round(...a, Math.min(12, (a[2] - a[0]) / 2, (a[3] - a[1]) / 2))}")`;      // the piece stays in full light, so everybody sees what a change does
    }
  }
  put(x, y, side) { const { card, spot } = this; if (spot && Math.hypot(x - spot[0], y - spot[1]) > 60 && this.guard.hidden) this.shield(true); card.style.transition = spot ? '' : 'none'; card.classList.remove('walk-early'); this.spot = [x, y]; card.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`; this.side = side; card.dataset.side = side; }
  /** Puts the card where it hides neither the control nor the piece: beside the control, on phones in a strip at the bottom. */
  place(r) {
    const { card, tip } = this, W = innerWidth, H = innerHeight, w = card.offsetWidth, h = card.offsetHeight, on = (x, y, b) => b ? Math.max(0, Math.min(x + w, b[2]) - Math.max(x, b[0])) * Math.max(0, Math.min(y + h, b[3]) - Math.max(y, b[1])) : 0;
    if (narrow.matches) { const low = this.strip(), up = r ? r[1] - h - 12 : 0, over = r ? on(0, low, r) : 0; this.high = over > (r?.[2] - r?.[0]) * (r?.[3] - r?.[1]) * 0.15 && over > on(0, Math.max(8, up), r); document.body.style.setProperty('--walk', `${H - low}px`); this.put((W - w) / 2, this.high ? Math.max(8, up) : low, 'strip'); return; } this.high = false; document.body.style.removeProperty('--walk');
    const p = this.piece(), G = 20, mid = (a, b, n, max) => clamp((a + b - n) / 2, 12, Math.max(12, max - n - 12)), big = r && (r[2] - r[0]) * (r[3] - r[1]) > W * H * 0.3, S = document.getElementById('stage').getBoundingClientRect(), bars = this.bars(), low = bars.filter(b => b[1] > H / 2), room = this.tower.length ? [0, 60, W, Math.min(H, ...low.filter(b => b[0] < w + 28).map(b => b[1] + 8)) + 4] : S.width ? [S.left, S.top + 64, S.right, S.bottom - 76] : [0, 60, W, H];
    const foot = !this.tower.length && document.body.dataset.screen === 'edit' && W - S.right >= w + 24 && document.querySelector('#panel .foot')?.getBoundingClientRect().top, aside = foot ? [['free', W - w - 24, foot - h - 14]] : [];
    const spots = r && !big ? [['below', mid(r[0], r[2], w, W), r[3] + G], ['above', mid(r[0], r[2], w, W), r[1] - G - h], ['left', r[0] - G - w, mid(r[1], r[3], h, H)], ['right', r[2] + G, mid(r[1], r[3], h, H)]] : [...aside, ['free', room[0] + 20, room[3] - h - 12], ['free', room[0] + 20, room[1] + 12], ['free', room[2] - w - 20, room[3] - h - 12], ['free', room[2] - w - 20, room[1] + 12]];
    const hides = (x, y) => { if (!p) return 0; let n = 0; for (let i = 0; i < 80; i++) { const q = [x + (i % 10 + 0.5) * w / 10, y + (Math.floor(i / 10) + 0.5) * h / 8]; if (p.some(P => inside(q, P))) n++; } return n * w * h / 80; };
    const win = this.tower.at(-1)?.getBoundingClientRect(), own = win && win.width < W * 0.7 ? [win.left, win.top, win.right, win.bottom] : null, c = this.aim?.closest?.('#card')?.getBoundingClientRect(), small = c && [c.left, c.top, c.right, c.bottom], cost = ([side, x, y], i) => (x < 8 || y < 8 || x + w > W - 8 || y + h > H - 8 ? 1e7 : 0) + (big ? 0 : on(x, y, r) * 60) + hides(x, y) + on(x, y, own) + on(x, y, small) * 4 + bars.reduce((n, b) => n + on(x, y, b) * 8, 0) + i * 90 - (side === this.side ? w * h * 0.2 : 0), best = spots.map((s, i) => [cost(s, i), s]).sort((a, b) => a[0] - b[0])[0], [side, x, y] = best[1];
    if (best[0] >= 1e7 && r) { const x1 = clamp(r[0] - G - w, 12, W - w - 12), y1 = clamp(r[3] - h - 12, 12, H - h - 12); this.put(x1, y1, 'free'); return; } this.put(x, y, side);
    if (side === 'below' || side === 'above') tip.style.cssText = `left: ${clamp((r[0] + r[2]) / 2 - x, 22, w - 22)}px`; else if (side !== 'free') tip.style.cssText = `top: ${clamp((r[1] + r[3]) / 2 - y, 22, h - 22)}px`;
  }
}
const finger = () => svg('svg', { viewBox: '0 0 24 24', width: 20, height: 20, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, svg('path', { d: 'M9 11.500V5a1.600 1.600 0 0 1 3.200 0v5.500M12.200 10.500V9.400a1.500 1.500 0 0 1 3 0v1.600M15.200 11v-.6a1.500 1.500 0 0 1 3 0v4.600a6 6 0 0 1-6 6h-.7a5.500 5.500 0 0 1-4.300-2.100L4.400 15a1.600 1.600 0 0 1 2.400-2.100L9 15' }));
