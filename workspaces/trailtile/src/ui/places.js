// "Buildings that stand out" in the settings: the tourist map, and the list of everything that somebody marked or could mark.
import { el, icon, Tap } from './dom.js';
import { tx, num } from './lang.js';
import { rows, tick, around } from './marks.js';
import { whatIs, lost, called, highOf, times } from './card.js';
import { anyChosen } from '../core/design.js';

let n = 0;
/** Three widths around one building. which(): {size, h} of it in metres, null when the map is not about a building; now(): the width of the map; to(width): shows that much. Returns {box, show}. */
export function howMuch(which, now, to) {
  const name = 'much-' + ++n, all = [['only', tx('Only the building')], ['street', tx('Its street')], ['quarter', tx('The whole quarter')]].map(([id, t]) => { const i = el('input', { type: 'radio', name, onchange: () => to(around(which())[id]) }); return { id, i, e: el('label.opt', i, el('span.t', el('b', t))) }; });
  const box = el('div.choice.chips.much', { role: 'radiogroup', 'aria-label': tx('How much is around it') }, all.map(o => o.e)); return { box, show: () => { const b = which(); box.hidden = !b; if (b) for (const o of all) o.i.checked = Math.abs(now() / around(b)[o.id] - 1) < 0.05; } };
}
/** A credit line, with its address as a link. */
const credit = t => el('p.hint', String(t).split(/(https?:\/\/[^\s)]+)/).map((s, i) => i % 2 ? el('a', { href: s, target: '_blank', rel: 'noopener' }, s.replace(/^https?:\/\/(www\.)?([^/]+).*/, '$2')) : s));

/** The group for the settings. Returns {box, show}: show() is called when the engine has news. */
export function placesGroup(c, app) {
  const { store, state } = app, list = el('div.name-list.places'), hint = el('p.hint'), again = el('button.link', { type: 'button', hidden: true, onclick: () => app.tryAgain() }, tx('Try again')); let all = false, was = '';
  const tour = c.switch(tx('Tourist map'), { get: d => d.tour.on, set: (d, v) => { d.tour.on = v; }, hint: tx('Landmarks stand bigger than they are') });
  const more = el('div.stack', c.slider(tx('How much bigger'), { min: 1.2, max: 3, step: 0.1, get: d => d.tour.big, set: (d, v) => { d.tour.big = Math.round(v * 10) / 10; }, show: times, key: 'tour-big', reset: 1.6 }), c.switch(tx('Write their names'), { get: d => d.tour.names, set: (d, v) => { d.tour.names = v; } }), c.switch(tx('Give them a colour'), { get: d => d.tour.color, set: (d, v) => { d.tour.color = v; } }));
  c.follow(d => { more.hidden = !d.tour.on; }); const real = c.switch(tx('Real 3D models'), { get: d => d.show.models, set: (d, v) => { d.show.models = v; }, hint: tx('Used by themselves where a free model of a landmark exists') }), credits = el('div.credits'), measured = el('div.credits.measured'); let told = '', high = '';
  const about = r => { const p = r.p; if (r.hide) return tx('left out'); const no = r.up && lost(app, p, r); if (no) return no; return [r.name || p.address ? p.kind && whatIs(p) : highOf(p, store.d.units === 'mi'), r.up && p.big > 1.05 && tx('{n} bigger', { n: times(p.big) }), p.model && !p.model.own && tx('real 3D model')].filter(Boolean).join(', '); };
  const show = () => {
    const d = store.d, v = state.places, l = rows(d, v?.list || []), near = v?.near || d.style === 'city', top = l.filter(r => r.on === 'mark' || r.up).length, n = all ? l.length : Math.min(l.length, Math.max(top, 5) + (top ? 2 : 0));
    const silent = !!v?.silent && !state.busy; again.hidden = !silent; hint.hidden = !v; hint.textContent = silent ? tx('The map server does not answer right now, so some of these buildings may be missing.') : near ? tx('{Tap} any building in the 3D view to mark it, name it, make it bigger or leave it out.', { Tap }) : l.length ? '' : d.tour.on ? state.busy ? tx('Looking for castles, churches and huts') : tx('There are no landmarks in this area.') : tx('Castles, churches and huts appear here when the tourist map is on.'); hint.hidden ||= !hint.textContent;
    const lines = state.credits || [], use = v?.near || anyChosen(d); real.hidden = !use; credits.hidden = !use || !lines.length; if (told !== String(lines)) { told = String(lines); credits.replaceChildren(...lines.map(credit)); }      // only big buildings can be made from a model
    const m = state.measured, k = m ? JSON.stringify([m, lines]) : ''; measured.hidden = !m; if (high !== k) { high = k; measured.replaceChildren(...(m ? [el('p', m.n ? tx('Heights of {n} houses are measured', { n: m.n < 1000 ? m.n : num(m.n) }) : tx('The height of the ground is measured')), m.credit && !lines.includes(m.credit) && credit(m.credit)].filter(Boolean) : [])); }
    const key = JSON.stringify([l.slice(0, n).map(r => [r.p.id, r.name, r.up, r.hide, about(r)]), l.length]); if (key === was) return; was = key;
    list.replaceChildren(...l.slice(0, n).map(r => {
      const p = { ...r.p, name: r.name }, name = called(p), i = el('input', { type: 'checkbox', checked: r.up, 'aria-label': tx('{name} stands out', { name }), onchange: () => { const on = i.checked; store.change(q => { tick(q, r.p, on); }); was = ''; show(); } }), go = r.p.x !== undefined && el('button.icon', { type: 'button', title: tx('Show it and change it'), 'aria-label': tx('Show {name}', { name }), onclick: () => app.card.open(r.p, go) }, icon('right', 20));
      return el('div.name', el('label', i, el('span', el('b', name), el('small', about(r)))), go);
    }), l.length > n ? el('button.link', { type: 'button', onclick: () => { all = true; show(); } }, tx('Show all {n}', { n: num(l.length) })) : '');
  };
  c.follow(show); return { box: c.group(tx('Buildings that stand out'), tour, more, hint, again, list, real, credits, measured), show };
}

