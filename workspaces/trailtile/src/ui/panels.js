// The settings beside the 3D view. An index of all parts stands beside one long page with everything in it, so nothing is hidden behind a tab;
// a search finds a setting by its name, and the price with the way to the basket is always there. On phones the index fills the sheet and a part opens over it.
import { el, icon, narrow } from './dom.js';
import { tx } from './lang.js';
import { Controls } from './controls.js';
import { putButton } from './basket.js';
import { PARTS, MAKE, NOW, hoursText, money, sizeText, level } from './parts.js';
import { oneTile } from './tiles.js';
import { workText } from './painter.js';

const fold = s => (s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(), calm = matchMedia('(prefers-reduced-motion: reduce)');
/** What the search looks through inside a part, and how such a thing is called. */
const FOUND = '.field, .switch, .opt, .detail, .part-in h4, summary, .btn, .sign', nameIn = e => (e.matches('.field') ? e.querySelector('label') : e.matches('.opt, .switch, summary, .detail') ? e.querySelector('b') : e)?.textContent.trim() || '';

export class Panel {
  constructor(app, box) {
    this.app = app; this.box = box; this.c = new Controls(app.store); this.news = []; this.part = ''; this.rooms = {}; this.tabs = {}; this.values = [];
    this.body = el('div.pages', { onscroll: () => this.spy(), onpointerdown: e => { this.used = e.target.closest('button, label, input, select, textarea'); } }); this.rail = el('nav.index', { 'aria-label': tx('All settings') });
    for (const [id, label, ico] of PARTS) {
      const small = el('small'), here = el('span.now'); this.values.push([id, small, here]);
      this.tabs[id] = el('button', { type: 'button', 'data-part': id, onclick: () => this.show(id) }, icon(ico, 22), el('b', label), small);
      this.rooms[id] = el('section.part', { id: 'part-' + id, 'aria-labelledby': 'head-' + id }, el('header', el('button.icon.up', { type: 'button', 'aria-label': tx('All settings'), title: tx('All settings'), onclick: () => this.up() }, icon('left')), icon(ico, 24), el('h3', { id: 'head-' + id, tabIndex: -1 }, label), here), el('div.part-in', MAKE[id](this)));
      this.body.append(this.rooms[id]); this.rail.append(this.tabs[id]);
    }
    this.price = el('div.price.tally'); this.by = el('i.by', { hidden: true }); this.go = putButton(app);
    box.append(this.search(), this.rail, this.body, el('div.foot', this.price, el('div.go-on', this.go, el('button.link', { type: 'button', onclick: () => this.show('get', 'files') }, tx('or print it yourself, free'))))); box.dataset.open = ''; this.tidy(); this.fresh(); this.spy();
    narrow.addEventListener('change', () => { if (narrow.matches && this.sheet) { this.sheet = this.part; for (const k in this.rooms) this.rooms[k].classList.toggle('open', k === this.part); } box.dataset.open = narrow.matches ? this.sheet || '' : ''; if (!narrow.matches && this.part) this.rooms[this.part].scrollIntoView({ block: 'start' }); });
  }
  /** The first part is only there for a map that began as a ready one. */
  tidy() { const no = !this.app.readyOf(); this.rooms.ready.hidden = this.tabs.ready.hidden = no; if (no && this.part === 'ready') { if (this.sheet === 'ready') this.close(); this.part = ''; } }
  /** Runs when the engine has news, such as other names, prices or places. */
  when(fn) { this.news.push(fn); }
  /** Whether somebody can see this part now. */
  near(id) { const r = this.rooms[id]; if (!r || document.body.dataset.screen !== 'edit') return false; if (narrow.matches) return this.box.dataset.open === id; const a = r.getBoundingClientRect(), b = this.body.getBoundingClientRect(); return a.top < b.bottom - 60 && a.bottom > b.top + 60; }

  // ---------------------------------------------------------------- moving around
  /** Leads to a part, and to one thing in it: an id, an element, or a function that gives one. */
  show(id, field) {
    this.tidy(); if (!this.rooms[id] || this.rooms[id].hidden) id = this.rooms.ready.hidden ? 'style' : 'ready'; const room = this.rooms[id]; this.quit?.(); this.app.partShown?.(id);
    if (narrow.matches) { this.box.dataset.open = this.sheet = id; this.body.scrollTop = 0; if (history.state?.part !== id) history[history.state?.part ? 'replaceState' : 'pushState']({ edit: true, part: id }, ''); for (const k in this.rooms) this.rooms[k].classList.toggle('open', k === id); }
    this.mark(id); const f = typeof field === 'string' ? document.getElementById(field) : typeof field === 'function' ? field() : field;
    if (!f) { this.going = id; if (!narrow.matches) this.body.scrollTo({ top: room.offsetTop - this.body.offsetTop, behavior: calm.matches ? 'auto' : 'smooth' }); clearTimeout(this.gone); this.gone = setTimeout(() => { this.going = ''; }, 900); return; }
    for (let m = f.closest('details'); m; m = m.parentElement.closest('details')) m.open = true;
    setTimeout(() => { this.going = id; clearTimeout(this.gone); this.gone = setTimeout(() => { this.going = ''; }, 400); f.scrollIntoView({ block: f.offsetHeight > this.body.clientHeight * 0.7 ? 'start' : 'center' }); const box = f.closest('.field, .switch, .opt, .detail, .way-to, .group') || f; box.classList.remove('flash'); void box.offsetWidth; box.classList.add('flash'); setTimeout(() => box.classList.remove('flash'), 1800); const i = f.matches('input, select, textarea, button') ? f : f.querySelector('input, select, textarea, button'); i?.focus({ preventScroll: true }); if (i?.type === 'text') i.select(); }, 30);
  }
  /** The beginning of the settings, for a map that was just opened. */
  top() { this.body.scrollTop = 0; if (this.box.dataset.open) { this.close(); if (history.state?.part) history.replaceState({ edit: true }, ''); } this.box.scrollTop = 0; this.spy(); }
  /** On phones: back to the list of all settings. */
  up() { if (history.state?.part) history.back(); else this.close(); }
  close() { this.box.dataset.open = this.sheet = ''; this.app.partShown?.(''); const t = this.tabs[this.part]; t?.scrollIntoView({ block: 'nearest' }); }
  mark(id) { if (this.part === id) return; this.part = id; for (const k in this.tabs) { const on = k === id; if (on) this.tabs[k].setAttribute('aria-current', 'true'); else this.tabs[k].removeAttribute('aria-current'); } if (!narrow.matches) { const t = this.tabs[id], r = this.rail; if (t.offsetTop < r.scrollTop || t.offsetTop + t.offsetHeight > r.scrollTop + r.clientHeight) r.scrollTo({ top: t.offsetTop - r.clientHeight / 2 }); } }
  /** The index follows the page while somebody scrolls. */
  spy() { if (this.going || narrow.matches) return; const top = this.body.scrollTop + this.body.offsetTop + Math.min(140, this.body.clientHeight * 0.25); let now = ''; for (const [id] of PARTS) if (!this.rooms[id].hidden && (!now || this.rooms[id].offsetTop <= top)) now = id; this.mark(now); }

  // ---------------------------------------------------------------- finding a setting by its name
  search() {
    const hits = el('div.hits', { hidden: true }), q = el('input', { type: 'search', id: 'find-setting', placeholder: tx('Find: flag, height, magnets'), 'aria-label': tx('Find a setting'), autocomplete: 'off', spellcheck: false, maxLength: 40 }), box = el('div.find', icon('search', 20), q, hits); let list = [];
    this.quit = () => { q.value = ''; hits.hidden = true; hits.replaceChildren(); };
    const go = h => { this.quit(); this.show(h.id, h.e); }, look = () => {
      const words = fold(q.value).split(/[\s,]+/).filter(Boolean); if (!words.length) { hits.hidden = true; return; }
      const score = h => { let s = 0; for (const w of words) { const at = h.text.indexOf(w), start = at === 0 || (' ' + h.text).includes(' ' + w), v = at === 0 ? 0 : start ? 1 : (' ' + h.more).includes(' ' + w) ? 3 : at > 0 && w.length > 2 ? 4 : w.length > 2 && h.more.includes(w) ? 6 : 99; s += v; } return s + (h.e ? 0.5 : 0) + h.text.length / 200; };
      const best = list.map(h => [score(h), h]).filter(h => h[0] < 90).sort((a, b) => a[0] - b[0]).slice(0, 7).map(h => h[1]); hits.hidden = false;
      hits.replaceChildren(...(best.length ? best.map(h => el('button', { type: 'button', onclick: () => go(h) }, icon(h.ico, 20), el('span', el('b', h.label), el('small', h.where)))) : [el('p.hint', tx('There is no setting with this name. Everything there is stands in the list.'))])); hits.first = best[0];
    };
    q.addEventListener('focus', () => { document.getElementById('picker')?.hidePopover(); list = this.everything(); look(); }); q.addEventListener('input', look);
    box.addEventListener('keydown', e => { const all = [...hits.querySelectorAll('button')], i = all.indexOf(document.activeElement); if (e.key === 'Escape') { e.stopPropagation(); this.quit(); q.focus(); } else if (e.key === 'Enter' && e.target === q) { e.preventDefault(); if (hits.first) go(hits.first); } else if (['ArrowDown', 'ArrowUp'].includes(e.key) && all.length) { e.preventDefault(); const j = i + (e.key === 'ArrowDown' ? 1 : -1); (all[j] || q).focus(); } });
    box.addEventListener('focusout', e => { if (!box.contains(e.relatedTarget)) setTimeout(() => { if (!box.contains(document.activeElement)) hits.hidden = true; }, 160); }); return box;
  }
  /** All settings that this map has now, with the names people see and other words for them. */
  everything() {
    const out = []; for (const [id, label, ico, words] of PARTS) {
      if (this.rooms[id].hidden) continue;
      out.push({ id, ico, label, where: words, text: fold(label), more: fold(words) }); const seen = new Set([label]);
      for (const e of this.rooms[id].querySelectorAll(FOUND)) { if (e.closest('[hidden], .name-list, .found, .ideas, .no-find')) continue; const t = nameIn(e), of = e.matches('.opt') ? e.parentElement.getAttribute('aria-label') : ''; if (!t || seen.has(t) || t.length > 60 || /^[\d\s.,]+$/.test(t)) continue; seen.add(t); out.push({ id, ico, label: t, where: of && of !== label ? `${label}, ${of}` : label, text: fold(t), more: fold([e.dataset.find, e.parentElement.dataset.find, of].filter(Boolean).join(' ')), e }); }
    } return out;
  }

  // ---------------------------------------------------------------- what changes
  /** Called after every change of the design. */
  sync() { const { ready } = this.rooms, was = ready.hidden; this.tidy(); this.steady(() => { this.c.sync(); this.foot(); }); if (was !== ready.hidden) this.spy(); }
  /** Called when the engine has news. */
  fresh() { this.steady(() => { for (const f of this.news) f(); this.c.sync(); this.foot(); }); }
  /** What somebody looks at stays where it is, also when a part above it grows or shrinks: first the thing that is being used (a pressed button has no focus in Safari), else the first one in view. */
  steady(fn) {
    const { body } = this, room = this.rooms[this.part]; if (!room || this.going || !body.scrollTop) return fn(); const b = body.getBoundingClientRect(), in_ = r => r.height && r.bottom > b.top + 4 && r.top < b.bottom - 4, act = document.activeElement, seen = [];
    for (const e of [room.contains(this.used) && this.used, body.contains(act) && act, ...room.querySelectorAll('header, h4, .field, .switch, .opt, .detail, .btn, .name, .filaments')]) { if (!e) continue; const r = e.getBoundingClientRect(); if (in_(r)) seen.push([e, r.top]); if (seen.length > 7) break; }
    fn(); for (const [e, top] of seen) { if (!e.isConnected || !e.getClientRects().length) continue; const by = e.getBoundingClientRect().top - top; if (Math.abs(by) > 0.5) body.scrollTop += by; break; }
  }
  /** How much a change has made this map cheaper or dearer stands beside the price for a moment. */
  compare(d, price) {
    if (!this.app.counted()) return; const map = JSON.stringify([d.route?.lines, d.area?.center]), was = this.paid; this.paid = { map, price }; if (!was || was.map !== map || was.price === price) return;
    const less = price < was.price; this.by.textContent = (less ? '\u2212' : '+') + money(Math.abs(price - was.price)); this.by.classList.toggle('less', less); this.by.hidden = false; clearTimeout(this.shown); this.shown = setTimeout(() => { this.by.hidden = true; }, 7000);
  }
  foot() {
    const { store, state } = this.app, d = store.d, e = this.app.estimate(d.detail); document.body.toggleAttribute('data-counting', !this.app.counted()); for (const [id, a, b] of this.values) { const t = String(NOW[id](d, state) ?? ''); a.textContent = b.textContent = t; }
    if (e) this.compare(d, e.price); this.price.replaceChildren(...(e ? [el('b', tx('about {price}', { price: money(e.price) }), this.by), ...(oneTile(d) === d ? e.paint ? [el('span', sizeText(d)), el('span', tx('{hours} to print, {time} to paint', { hours: hoursText(e.hours), time: workText(e.paint.hours) }))] : [el('span', tx('{size}, {hours} to print', { size: sizeText(d), hours: hoursText(e.hours) }))] : [el('span', sizeText(d)), el('span', e.paint ? tx('{hours} to print, {time} to paint', { hours: hoursText(e.hours), time: workText(e.paint.hours) }) : tx('{hours} to print', { hours: hoursText(e.hours) }))])] : [el('b', sizeText(d)), el('span', state.busy ? tx('Working out the price') : level(d.detail))]));
  }
}
