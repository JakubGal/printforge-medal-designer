// Choosing the colour of one part of the map. The same small window has what else can be done with that part, so a click on the map leads to everything about it.
import { el, icon } from './dom.js';
import { tx, rich, num, filament } from './lang.js';
import { Controls } from './controls.js';
import { clashNote } from './clash.js';
import { FILAMENTS, below, colorsOf, detailOf, dye, filamentName, spoolOf } from '../core/design.js';
import { isLoose, partOf } from '../core/border.js';

const show = (c, label, k, get = d => d.show[k]) => c.switch(label, { get, set: (d, v) => { d.show[k] = v; } });
const high = c => c.slider(tx('Height of mountains and houses'), { min: 0.3, max: 2.5, step: 0.05, nudge: 0.1, get: d => d.height, set: (d, v) => { d.height = v; }, show: v => `${Math.round(v * 100)}\u202f%`, key: 'height', reset: 1 });
/** For each colour: more settings, and the parts of the settings where the rest stands. */
const LAND = { more: (c, d) => d.style === 'line' ? [] : [high(c)], to: ['area', 'style'] }, HOUSES = { more: c => [high(c)], to: ['style', 'places'] };
const ABOUT = {
  low: LAND, mid: LAND, high: LAND, peak: LAND, bare: LAND, ground: { to: ['area', 'style'] }, wall: HOUSES, roof: HOUSES, flat: HOUSES,
  forest: { more: c => [show(c, tx('Show forests and parks'), 'forest')] }, forest2: { more: c => [show(c, tx('Show forests and parks'), 'forest')] }, green: { more: c => [show(c, tx('Show forests and parks'), 'forest')] },
  water: { more: c => [show(c, tx('Show lakes and rivers'), 'water')] }, stream: { more: c => [show(c, tx('Show streams'), 'streams')] }, road: { more: c => [show(c, tx('Show main roads'), 'roads', d => d.show.roads ?? d.style === 'city')] },
  route: { more: c => [c.slider(tx('Line thickness'), { min: 0.6, max: 2.2, step: 0.1, get: d => d.routeWidth, set: (d, v) => { d.routeWidth = v; }, show: (v, d) => `${num(detailOf(d).line * v, 1)} mm`, key: 'rw', reset: 1 })], to: d => [d.border && !d.route ? 'area' : 'route'] },
  frame: { to: d => [...isLoose(d) ? ['area'] : [], 'shape', 'text'] }, accent: { more: c => [c.switch(tx('Coloured line around the map'), { get: d => d.frame.line, set: (d, v) => { d.frame.line = v; } })], to: ['shape'] }, label: { to: ['text'] },
  names: { more: c => [c.slider(tx('Size of the names'), { min: 0.7, max: 2, step: 0.05, nudge: 0.1, get: d => d.names.size, set: (d, v) => { d.names.size = v; }, show: v => `${Math.round(v * 100)}\u202f%`, key: 'nsize', reset: 1 })], to: ['names'] }, mark: { to: ['places'] }, resin: { to: ['detail'] },
};

/** What is printed below the paint, when somebody paints on a print in one colour. */
/** A click on a colour or on the 3D view: the filaments that people really buy, and any colour. only: the parts that are ticked at first. */
export function colourPicker(app, roles, anchor, only) {
  const { store } = app, tie = below(store.d, (only || roles)[0]); if (tie) only = roles = [roles[0]]; let pop = document.getElementById('picker'); pop?.remove(); const first = (only || roles)[0], on = new Set(only || roles), now = colorsOf(store.d)[first], c = new Controls(store), about = tie ? { to: tie === 'base' ? ['paint'] : tie === 'line' ? ['paint', 'shape'] : ['paint', 'text'] } : ABOUT[first] || {};
  const set = (hex, key = '') => { app.viewer.highlight(null); store.change(d => { for (const r of on) dye(d, r, hex); }, key); };
  const home = store.d.only.length > 1 ? store.d.only.map(h => [filamentName(h), h]) : null, grid = el('div.filaments', (home || FILAMENTS).map(([n, h]) => el('button', { type: 'button', title: [tx(n), spoolOf(h)].filter(Boolean).join(', '), 'aria-label': tx(n), 'data-c': h, style: { background: h }, onclick: () => set(h) }))), name = el('span'), own = el('input', { type: 'color', value: now, 'aria-label': tx('Your own colour'), oninput: () => set(own.value, 'own-colour') });
  const odd = el('p.hint.odd', { hidden: true }, tx('No filament has exactly this colour.'), ' ', el('button.link', { type: 'button', onclick: () => set(FILAMENTS.find(f => f[0] === filamentName(own.value))[1]) }, tx('Take the closest one')));      // somebody may mix any colour, but only a real spool can be printed
  const mark = h => { for (const b of grid.children) b.setAttribute('aria-pressed', b.dataset.c === h.toLowerCase()); name.textContent = [filament(filamentName(h)), spoolOf(h)].filter(Boolean).join(', '); own.value = h; odd.hidden = !!home || roles[0] === 'resin' || !!spoolOf(h); }, note = clashNote(app, c, q => q.roles.some(r => on.has(r))); c.follow(d => mark(colorsOf(d)[on.has(first) ? first : [...on][0] || first]));
  const more = about.more?.(c, store.d) || [], to = (typeof about.to === 'function' ? about.to(store.d) : about.to || []).map(id => el('button.link', { type: 'button', onclick: () => { pop.hidePopover(); app.show(id); } }, app.partName(id))), off = store.on(() => c.sync());
  pop = el('div', { id: 'picker', popover: 'auto', role: 'dialog', 'aria-label': tx('Choose a colour') }, el('div.row', el('b', tie ? tx(BELOW[tie]) : tx(partOf(store.d, first))), el('button.icon', { type: 'button', 'aria-label': tx('Close'), onclick: () => pop.hidePopover() }, icon('close', 20))),
    roles.length > 1 && el('div.parts', el('small', tx('These parts have one colour now. Tick what should change.')), roles.map(r => { const i = el('input', { type: 'checkbox', checked: on.has(r), onchange: () => { if (i.checked) on.add(r); else on.delete(r); note.look(); } }); return el('label', i, tx(partOf(store.d, r))); })), grid, home ? el('div.own', el('span', el('b', tx('Your own filaments'))), el('button.link', { type: 'button', onclick: () => { store.change(d => { d.only = []; }); colourPicker(app, roles, anchor, [...on]); } }, tx('Show all'))) : el('label.own', own, el('span', el('b', tx('Your own colour')), roles[0] !== 'resin' && el('small', rich('closest filament: {name}', { name })))), odd, note,
    el('button.link', { type: 'button', onclick: () => { store.change(d => { for (const r of on) dye(d, r); }); pop.hidePopover(); } }, tie ? tx('Back to the usual colour') : tx('Back to the palette')), more.length > 0 && el('div.stack.about-it', ...more), to.length > 0 && el('div.lead-on', el('span', tx('More settings')), ...to));
  document.body.append(pop); pop.addEventListener('toggle', e => { if (e.newState === 'closed') { off(); pop.remove(); app.viewer.highlight(null); } }); pop.showPopover();
  const w = pop.offsetWidth, h = Math.min(innerHeight - 20, pop.offsetHeight + (note.hidden ? 106 : 0)), W = innerWidth, H = innerHeight; if (W < 700) { pop.classList.add('sheet'); return; } // It stands over the settings, so the map stays in view while the colours change.
  const box = document.getElementById('panel').getBoundingClientRect(), r = anchor instanceof Element ? anchor.getBoundingClientRect() : null, y = !r ? box.top + 74 : r.bottom + h + 16 < H ? r.bottom + 6 : r.top - h - 6; pop.style.left = Math.min(W - w - 10, box.left + (box.width - w) / 2) + 'px'; pop.style.top = Math.max(10, Math.min(H - h - 10, y)) + 'px';
}
