// The building blocks of the settings: sliders, choices, switches, text fields. Each one reads its value from the
// design whenever the design changes, so typing never loses the cursor.
import { el, icon } from './dom.js';
import { tx } from './lang.js';

let n = 0; const uid = p => `${p}-${++n}`;

export class Controls {
  constructor(store) { this.store = store; this.syncs = []; }
  sync() { for (const f of this.syncs) f(this.store.d); }
  /** Runs now and after every change. */
  follow(fn) { this.syncs.push(fn); fn(this.store.d); return fn; }

  group(title, ...kids) { return el('section.group', title && el('h3', title), ...kids); }
  /** Settings most people never need. */
  more(title, ...kids) { return el('details.more', el('summary', title, icon('chevron', 18)), el('div.more-in', ...kids)); }

  slider(label, { get, set, min, max, step = 1, show = v => v, key = label, hint, reset, isReset = (d, v) => v === reset }) {
    const id = uid('s'), out = el('output', { for: id }), i = el('input', { type: 'range', id, min, max, step, oninput: () => this.store.change(d => set(d, +i.value), key) });
    const back = reset === undefined ? null : el('button.mini', { type: 'button', onclick: () => this.store.change(d => set(d, reset), key) }, tx('Reset'));
    this.follow(d => { const v = get(d); if (+i.value !== v) i.value = v; i.style.setProperty('--at', `${(Math.max(min, Math.min(max, v)) - min) / (max - min) * 100}%`); out.textContent = show(v, d); i.setAttribute('aria-valuetext', show(v, d)); if (back) back.hidden = isReset(d, v); });
    return el('div.field', el('div.row', el('label', { for: id }, label), back, out), i, hint && el('p.hint', hint));
  }
  switch(label, { get, set, hint, when }) {
    const i = el('input', { type: 'checkbox', role: 'switch', onchange: () => this.store.change(d => set(d, i.checked)) }), box = el('label.switch', el('span', label, hint && el('small', hint)), i);
    this.follow(d => { i.checked = !!get(d); if (when) box.hidden = !when(d); }); return box;
  }
  /** One of several. options: [{id, label, hint, art}] */
  choice(label, { options, get, set, kind = 'chips', hide, columns }) {
    const name = uid('c'), items = options.map(o => { const i = el('input', { type: 'radio', name, value: o.id, onchange: () => this.store.change(d => set(d, o.id)) }); return { o, i, e: el('label.opt', { title: o.title || '' }, i, o.art && el('span.art', o.art), el('span.t', el('b', o.label), o.hint && el('small', o.hint))) }; });
    const box = el('div.choice.' + kind, { role: 'radiogroup', 'aria-label': label, style: columns ? { '--n': columns } : undefined }, items.map(q => q.e));
    this.follow(d => { const v = String(get(d)); for (const q of items) { q.i.checked = String(q.o.id) === v; q.e.hidden = !!hide?.(q.o, d); } }); return box;
  }
  text(label, { get, set, placeholder = '', max = 60, key = label, hint, id = uid('t'), hideLabel }) {
    const i = el('input', { type: 'text', id, placeholder, maxLength: max, autocomplete: 'off', spellcheck: false, oninput: () => this.store.change(d => set(d, i.value), key) });
    this.follow(d => { const v = get(d) ?? ''; if (i.value !== v && !(document.activeElement === i && i.value.trim() === v.trim())) i.value = v; });
    return el('div.field', el('label', { for: id, class: hideLabel ? 'sr' : '' }, label), i, hint && el('p.hint', hint));
  }
  /** A text of several lines. */
  note(label, { get, set, placeholder = '', max = 160, rows = 3, key = label, hint, id = uid('t') }) {
    const i = el('textarea', { id, placeholder, maxLength: max, rows, oninput: () => this.store.change(d => set(d, i.value), key) });
    this.follow(d => { const v = get(d) ?? ''; if (i.value !== v && document.activeElement !== i) i.value = v; });
    return el('div.field', el('label', { for: id }, label), i, hint && el('p.hint', hint));
  }
  /** One of many. options: [[value, label], ...] */
  select(label, { options, get, set }) {
    const id = uid('o'), i = el('select', { id, onchange: () => this.store.change(d => set(d, i.value)) }, options.map(([v, t]) => el('option', { value: v }, t)));
    this.follow(d => { i.value = String(get(d)); }); return el('div.field', el('label', { for: id }, label), el('div.pick', i, icon('chevron', 18)));
  }
  button(label, onclick, ico, cls = '') { return el('button.btn', { type: 'button', onclick, class: cls }, ico && icon(ico, 20), el('span', label)); }
}
