// The building blocks of the settings: sliders, choices, switches, text fields. Each one reads its value from the
// design whenever the design changes, so typing never loses the cursor.
import { el, icon, toast } from './dom.js';
import { tx } from './lang.js';

let n = 0; const uid = p => `${p}-${++n}`;
/** A button that goes on while it is held down. */
function hold(b, fn) {
  let t, ran = false; const stop = () => clearTimeout(t), again = () => { ran = true; fn(); t = setTimeout(again, 90); };
  b.addEventListener('pointerdown', e => { if (e.button) return; stop(); ran = false; t = setTimeout(again, 420); }); for (const k of ['pointerup', 'pointercancel', 'pointerleave', 'blur']) b.addEventListener(k, stop); b.addEventListener('contextmenu', e => e.preventDefault()); b.addEventListener('click', () => { if (ran) ran = false; else fn(); }); return b;
}

export class Controls {
  constructor(store) { this.store = store; this.syncs = []; }
  sync() { for (const f of this.syncs) f(this.store.d); }
  /** Runs now and after every change. */
  follow(fn) { this.syncs.push(fn); fn(this.store.d); return fn; }

  group(title, ...kids) { return el('section.group', title && el('h4', title), ...kids); }
  /** Settings that few people need. The closed line says what is inside, so nobody has to open it to find out. */
  more(title, what, ...kids) { return el('details.more', el('summary', el('span', el('b', title), el('small', what)), icon('chevron', 18)), el('div.more-in', ...kids)); }

  /**
   * A slider with a button at each end. by(value, way): the next value for the buttons and the arrow keys, else `nudge` is added.
   * read(text): what somebody typed as a value, undefined when it makes no sense; then the number can be typed. beyond(value): what to do with a number above max; without it the slider goes to its end. min, max: numbers, or functions of the design.
   */
  slider(label, { get, set, min: least, max: most, step = 1, nudge = step, by, show = v => v, read, beyond, key = label, hint, find, reset, isReset = (d, v) => v === reset }) {
    const { store } = this, id = uid('s'), put = v => store.change(d => set(d, v), key), clamp = v => Math.max(min, Math.min(max, v)), of = (m, d) => typeof m === 'function' ? m(d) : m;
    let min = of(least, store.d), max = of(most, store.d), touch = null; const i = el('input', { type: 'range', id, min, max, step, oninput: () => { if (touch && !touch.ok) return; put(+i.value); } });
    // On a phone a finger that scrolls the settings often starts on a slider. Nothing changes until it moves sideways, or taps.
    i.addEventListener('pointerdown', e => { touch = e.pointerType === 'mouse' ? null : { v: +i.value, x: e.clientX, y: e.clientY, ok: false }; }); i.addEventListener('pointermove', e => { if (!touch || touch.ok) return; const dx = Math.abs(e.clientX - touch.x), dy = Math.abs(e.clientY - touch.y); if (dx > 7 && dx > dy * 1.4) { touch.ok = true; put(+i.value); } });
    i.addEventListener('pointerup', () => { if (touch && !touch.ok) put(+i.value); touch = null; }); i.addEventListener('pointercancel', () => { if (touch && !touch.ok) i.value = touch.v; touch = null; });
    const go = way => { const v = get(store.d) ?? min; put(clamp(by ? by(v, way) : +(Math.round((v + way * nudge) / nudge) * nudge).toFixed(4))); }, side = (ico, way, text) => hold(el('button.nudge', { type: 'button', tabIndex: -1, 'aria-label': `${label}: ${text}`, title: text }, icon(ico, 18)), () => go(way)), less = side('minus', -1, tx('Less')), plus = side('plus', 1, tx('More#amount'));
    i.addEventListener('keydown', e => { const way = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (!way || e.ctrlKey || e.metaKey || e.altKey) return; e.preventDefault(); go(way); });
    let soon; const out = read ? el('input.val', { type: 'text', inputMode: 'decimal', autocomplete: 'off', spellcheck: false, maxLength: 14, 'aria-label': `${label}, ${tx('type a number')}`, onfocus: () => out.select(), oninput: () => { clearTimeout(soon); soon = setTimeout(() => { const v = read(out.value, store.d); if (Number.isFinite(v) && v >= min && v <= max) put(v); else if (v > max) beyond?.(v); }, 900); }, onkeydown: e => { if (e.key === 'Enter') out.blur(); }, onchange: () => { clearTimeout(soon); const v = read(out.value, store.d); if (v === undefined || !Number.isFinite(v)) toast(tx('Please type a number.'), { bad: true }); else if (beyond && v > max + 1e-9) beyond(v); else { if (v < min - 1e-9 || v > max + 1e-9) toast(tx('Possible: {a} to {b}', { a: show(min, store.d), b: show(max, store.d) })); put(clamp(v)); } setTimeout(() => this.sync()); } }) : el('output', { for: id });
    const back = reset === undefined ? null : el('button.mini', { type: 'button', onclick: () => store.change(d => set(d, reset), key) }, tx('Reset'));
    this.follow(d => { if (max !== of(most, d)) i.max = max = of(most, d); if (min !== of(least, d)) i.min = min = of(least, d); const v = get(d), t = String(show(v, d)); if (+i.value !== v && !(touch && !touch.ok)) i.value = v; i.style.setProperty('--at', `${(clamp(v) - min) / (max - min) * 100}%`); if (!read) out.textContent = t; else if (document.activeElement !== out) { out.value = t; out.size = Math.max(4, t.length); } i.setAttribute('aria-valuetext', t); less.disabled = v <= min + 1e-9; plus.disabled = v >= max - 1e-9; if (back) back.hidden = isReset(d, v); });
    return el('div.field.slide', { 'data-find': find }, el('div.row', el('label', { for: id }, label), back, out), el('div.rail', less, i, plus), hint && el('p.hint', hint));
  }
  /** id: for a switch that a guided walk points at. */
  switch(label, { get, set, hint, when, find, id }) {
    const i = el('input', { type: 'checkbox', role: 'switch', id, onchange: () => this.store.change(d => set(d, i.checked)) }), box = el('label.switch', { 'data-find': find }, el('span', el('b', label), hint && el('small', hint)), i);
    this.follow(d => { i.checked = !!get(d); if (when) box.hidden = !when(d); }); return box;
  }
  /** One of several. options: [{id, label, hint, art, find: other words for the search}] */
  choice(label, { options, get, set, kind = 'chips', hide, columns, find }) {
    const name = uid('c'), items = options.map(o => { const i = el('input', { type: 'radio', name, value: o.id, onchange: () => this.store.change(d => set(d, o.id)) }); return { o, i, e: el('label.opt', { title: o.title || '', 'data-find': o.find }, i, o.art && el('span.art', o.art), el('span.t', el('b', o.label), o.hint && el('small', o.hint))) }; });
    const box = el('div.choice.' + kind, { role: 'radiogroup', 'aria-label': label, 'data-find': find, style: columns ? { '--n': columns } : undefined }, items.map(q => q.e)); box.items = items;
    this.follow(d => { const v = String(get(d)); for (const q of items) { q.i.checked = String(q.o.id) === v; q.e.hidden = !!hide?.(q.o, d); } }); return box;
  }
  text(label, { get, set, placeholder = '', max = 60, key = label, hint, id = uid('t'), hideLabel, find, fresh }) {
    // fresh: the text comes from the page itself, so the first press marks it and typing replaces it
    const i = el('input', { type: 'text', id, onfocus: () => { if (fresh?.()) setTimeout(() => i.select()); }, placeholder, maxLength: max, autocomplete: 'off', spellcheck: false, oninput: () => this.store.change(d => set(d, i.value), key) });
    this.follow(d => { const v = get(d) ?? ''; if (i.value !== v && !(document.activeElement === i && i.value.trim() === v.trim())) i.value = v; });
    return el('div.field', { 'data-find': find }, el('label', { for: id, class: hideLabel ? 'sr' : '' }, label), i, hint && el('p.hint', hint));
  }
  /** A text of several lines. */
  note(label, { get, set, placeholder = '', max = 160, rows = 3, key = label, hint, id = uid('t'), find }) {
    const i = el('textarea', { id, placeholder, maxLength: max, rows, oninput: () => this.store.change(d => set(d, i.value), key) });
    this.follow(d => { const v = get(d) ?? ''; if (i.value !== v && document.activeElement !== i) i.value = v; });
    return el('div.field', { 'data-find': find }, el('label', { for: id }, label), i, hint && el('p.hint', hint));
  }
  /** One of many. options: [[value, label], ...] */
  select(label, { options, get, set, id = uid('o'), find }) {
    const i = el('select', { id, onchange: () => this.store.change(d => set(d, i.value)) }, options.map(([v, t]) => el('option', { value: v }, t)));
    this.follow(d => { i.value = String(get(d)); }); return el('div.field', { 'data-find': find }, el('label', { for: id }, label), el('div.pick', i, icon('chevron', 18)));
  }
  /** What takes a while, such as making a file, shows on the button itself until it is done. Pressing again meanwhile does nothing. */
  button(label, press, ico, cls = '') {
    const b = el('button.btn', { type: 'button', class: cls, onclick: async e => { if (b.hasAttribute('aria-busy')) return; const r = press(e); if (!r?.then) return; b.setAttribute('aria-busy', 'true'); try { await r; } finally { b.removeAttribute('aria-busy'); } } }, ico && icon(ico, 20), el('span', label)); return b;
  }
}
