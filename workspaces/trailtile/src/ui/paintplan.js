// The painting plan: what somebody needs at the table to paint a printed map by hand. The print below, paints, brushes, every step with a picture of the map after it, and the map from above in its real size.
// It is a page of its own over the editor, made for paper, and on a phone it can stand beside the brushes.
import { el, icon, toast } from './dom.js';
import { tx, num, filament } from './lang.js';
import { CONFIG } from '../../config.js';
import { PAINTED, LEVELS, isTown, onOne, ownStrokes, painted } from '../core/handmade.js';
import { PAINTS, PAINT_IDS, RANGE } from '../core/paints.js';
import { ownWork } from '../core/effort.js';
import { colorsOf, filamentName, filaments, rollOf } from '../core/design.js';
import { HOW, hintOf, printRows, sizeOfStep, stepName, swatch, workText } from './painter.js';
import { sizeText } from './parts.js';

document.head.append(el('link', { rel: 'stylesheet', href: new URL('./paintplan.css', import.meta.url).href }));
const FIRST = [560, 420, 1], STEP = [560, 336, 0.97], SHEET = [186, 250];      // the first picture and that of a step: width and height in pixels, and how much of it the map fills; what a sheet of A4 has room for, in mm
/** What is done with a fine brush is shown from close by. */
const small = (d, s) => d.paint.level === 'fine' && (['roof', 'wall', 'pen', 'dab'].includes(s.hand) || s.size > 0 && s.size < 2);
const nap = ms => new Promise(ok => setTimeout(ok, ms));

/** How each kind of step is done. It is told where it comes for the first time. */
const TIPS = {
  dry: () => tx('Take very little paint and wipe the brush on paper until it hardly leaves any. Then move it quickly over the edges: only what stands out takes the colour.'),
  cover: () => tx('Paint the whole area. Two thin coats look better than a thick one.'),
  stroke: () => tx('Single strokes, as in the picture. Between them the paint below may stay in sight.'),
  pen: () => tx('Thin the paint a little, like ink, and pull the brush towards you.'),
  line: () => tx('Rest your hand on the table and paint the raised line from one end to the other.'),
  dab: () => tx('Only touch the map with the tip of the brush.'),
  wash: () => tx('Mix one part of paint with about three parts of water and let it run into the hollows.'),
  roof: () => tx('Roof by roof. The picture shows which colours stand next to each other.'),
  wall: () => tx('From the roof down, with little paint on the brush, so that nothing runs into the streets.'),
};
/** What the tools of the own brush are for the hand. */
const OWN_HAND = { brush: 'stroke', pen: 'pen', dab: 'dab', fill: 'cover', walls: 'wall' };
/** The brushes for these steps. */
function brushes(l) {
  const out = new Set(), big = Math.max(0, ...l.filter(s => ['dry', 'cover', 'stroke'].includes(s.hand)).map(s => s.size)); if (l.some(s => s.hand === 'wash')) out.add(tx('Soft brush, about 8 mm wide, for thin paint')); if (big > 3) out.add(tx('Flat brush, about {n} mm wide', { n: num(Math.min(12, Math.round(big))) }));
  if (l.some(s => ['roof', 'wall'].includes(s.hand) || ['dry', 'cover', 'stroke'].includes(s.hand) && s.size <= 3)) out.add(tx('Small flat brush, 2 or 3 mm wide')); if (l.some(s => s.hand === 'line' || s.hand === 'dab' && s.size > 1)) out.add(tx('Round brush, size 1 or 2')); if (l.some(s => s.hand === 'pen' || s.hand === 'dab' && s.size <= 1)) out.add(tx('Finest brush, size 5/0 or 10/0, for lines and windows')); return [...out];
}
const pot = (q, more) => el('li', swatch(q), el('span', el('b', q[0]), el('small', [q[1], more].filter(Boolean).join(' \u00b7 ')))), spool = (hex, name, cast) => el('li', el('i', { style: { background: hex } }), el('span', el('b', name || filament(filamentName(hex))), el('small', [cast && tx('Resin'), name && filament(filamentName(hex)), !cast && rollOf(hex)].filter(Boolean).join(' \u00b7 '))));

class Plan {
  constructor(app) { this.app = app; this.d = structuredClone(app.store.d); }
  open() {
    const { d, app } = this; this.word = el('span', { role: 'status' }); this.press = el('button.sign', { type: 'button', disabled: true, onclick: () => print() }, el('span', tx('Print this plan'))); this.page = el('article');
    this.box = el('div', { id: 'plan', role: 'dialog', 'aria-modal': 'true', 'aria-label': tx('Painting plan'), tabIndex: -1 }, el('div.pp-bar', el('b', tx('Painting plan')), this.word, this.press, el('button.icon.solid', { type: 'button', title: tx('Close'), 'aria-label': tx('Close'), onclick: () => this.close() }, icon('close'))), this.page);
    this.rest = [...document.body.children].filter(e => !e.inert && e.id !== 'walk' && !['SCRIPT', 'STYLE', 'LINK'].includes(e.tagName)); for (const e of this.rest) e.inert = true; document.body.append(this.box); document.body.dataset.plan = 'on'; this.title = document.title; document.title = `${d.title || CONFIG.name} \u2013 ${tx('Painting plan')}`; this.box.focus({ preventScroll: true });
    this.far = app.viewer.away; app.viewer.away = true; history.pushState({ ...history.state, plan: true }, ''); this.left = () => { if (!history.state?.plan) this.close(); }; addEventListener('popstate', this.left); addEventListener('keydown', this.keys = e => { if (e.key === 'Escape') { e.preventDefault(); this.close(); } }); this.work().catch(e => { if (this.closed) return; console.error(e); toast(tx('This did not work. Please try again.'), { bad: true }); this.close(); });
  }
  close() { if (this.closed) return; this.closed = true; removeEventListener('popstate', this.left); removeEventListener('keydown', this.keys); for (const e of this.rest) e.inert = false; delete document.body.dataset.plan; document.title = this.title; this.box.remove(); this.app.viewer.away = this.far; if (!this.app.brush?.on) this.app.viewer.small.rest(); if (history.state?.plan) history.back(); if (window.trailtile?.planned === this) delete window.trailtile.planned; }

  async work() {
    const { app, d } = this, { state } = app, t0 = performance.now(); this.say(tx('The map is still being made.'));
    while (state.busy || state.looking || !state.there || d.paint.kind && state.painting?.kind !== d.paint.kind) { if (state.failed || performance.now() - t0 > 90000) throw new Error('no map'); await nap(120); if (this.closed) return; }
    const v = state.painting, own = d.paint.own.length ? ownStrokes(d, app.placement()) : []; this.write(v, own); const all = [...this.page.querySelectorAll('[data-at]')], C = colorsOf(d), near = { view: 'close', at: app.busiest(52, 30), near: 76 }; let n = 0;
    for (const e of all) {
      this.say(tx('{n} of {m} pictures are ready', { n, m: all.length + 1 })); const at = +e.dataset.at, [w, h, fill] = n ? STEP : FIRST, c = await app.viewer.painted(v || await this.empty(), C, w, h, { fill, ...'near' in e.dataset ? near : {}, upto: at < 0 ? undefined : at, own: at < 0 ? own : [], go: () => !this.closed }); if (this.closed) return; if (!c) throw new Error('no picture');
      c.setAttribute('role', 'img'); c.setAttribute('aria-label', e.getAttribute('aria-label')); e.replaceChildren(c); n++;
    }
    this.say(tx('{n} of {m} pictures are ready', { n, m: all.length + 1 })); await app.viewer.setting; await this.above(); if (this.closed) return; this.say(''); this.press.disabled = false;
  }
  /** Nobody has painted yet, and the page has no plan with the ground for the own strokes. */
  async empty() { return this.none ||= (await this.app.engine.ask('paint', { design: this.d, hand: true })).plan; }
  say(t) { this.word.textContent = t; }

  write(v, own) {
    const { app, d } = this, h = app.state.prices.paint(d), l = v?.kind ? v.hand.layers : [], mine = ownWork(d), kind = d.paint.kind, C = colorsOf(d), one = onOne(d), told = new Set(), many = own.length;
    const used = [...new Set([...(v?.paints || []).map(id => d.paint.swap[id] || id), ...mine.map(q => q.paint)])], facts = [kind ? `${tx(PAINTED[kind].label)}, ${tx(LEVELS[d.paint.level].label).toLowerCase()}` : tx('Your own strokes'), sizeText(d)].join(' \u00b7 '), time = h.dries > 0.1 ? tx('About {time} of painting, and {dry} for the layers to dry in between.', { time: workText(h.hours), dry: workText(h.dries) }) : tx('About {time} of painting.', { time: workText(h.hours) });
    const picture = (at, label, near) => { const e = el('div.pp-pic', { 'data-at': at, 'aria-label': label }); if (near) e.dataset.near = ''; return e; }, all = own.length ? [...l, { own: true, name: tx('Your own strokes'), paints: mine.map(q => PAINT_IDS.indexOf(q.paint)), minutes: mine.reduce((s, q) => s + q.minutes, 0) }] : l;
    const below = one ? printRows(d, app.state.used).map(([, r, name, cast]) => spool(C[r], name, cast)) : filaments(C, app.state.used || {}, d.maxColors || 99).groups.map(q => spool(q.color));
    this.page.replaceChildren(
      el('header', el('div', el('small', CONFIG.name), el('h1', d.title || tx('Your map')), el('p', facts), el('p', time), kind && el('p.soft', hintOf(kind, d))), picture(-1, tx('The finished map'))),
      el('section', el('h2', tx('What you need')), el('div.pp-need', el('div', el('h3', tx('The print')), el('ul', below)), el('div', el('h3', tx('Paints')), el('ul.two', used.map(id => pot(PAINTS[id]))), el('p.soft', tx('Acrylic paints of the range {range}. Paints of another maker in similar colours do as well.', { range: RANGE }))), el('div', el('h3', tx('Brushes')), el('ul.plain', brushes([...l, ...d.paint.own.filter(q => q.p).map(q => ({ hand: OWN_HAND[q.k], size: q.w || 2 }))]).map(t => el('li', t))), el('h3', tx('And also')), el('ul.plain', el('li', tx('Clear matt primer and clear matt varnish')), el('li', tx('Water, kitchen paper, masking tape')), el('li', tx('A plate to mix the paints on')))))),
      el('section.keep', el('h2', tx('Before you paint')), el('ol.pp-first', el('li', tx('Wipe the print with a damp cloth and let it dry.')), el('li', tx('Stick masking tape over the frame and its letters. They stay as they are printed.')), el('li', tx('Spray a thin coat of clear matt primer over the map, so that the paint holds. Try it on a spare piece first.')))),
      el('section', el('h2', tx('Step by step')), el('ol.pp-steps', all.map((s, i) => { const tip = !s.own && !told.has(s.hand) && TIPS[s.hand]; told.add(s.hand); return el('li', picture(s.own ? -1 : s.at + 1, tx('The map after step {n}', { n: i + 1 }), !s.own && small(d, s)), el('div', el('h3', el('i', i + 1), s.own ? s.name : stepName(s.name)), el('p.soft', [s.own ? many === 1 ? tx('1 stroke') : tx('{n} strokes', { n: many }) : HOW[s.hand], !s.own && sizeOfStep(s), tx('{n} min', { n: s.minutes })].filter(Boolean).join(' \u00b7 ')), el('ul.pp-pots', s.paints.slice(0, 8).map(p => { const q = PAINTS[PAINT_IDS[p]]; return el('li', swatch(q), el('span', q[0], ' ', el('small', q[1]))); })), tip && el('p.tip', tip()))); }))),
      el('section.keep', el('h2', tx('When everything is painted')), el('p', tx('Let it dry for a day, take the tape off and spray two thin coats of clear matt varnish over the map. It keeps the paint from being rubbed off.'))),
      el('section.pp-above', el('h2', tx('The map from above')), el('p.soft'), el('div.pp-big')));
    if (isTown(d) && d.paint.level === 'fine') this.page.querySelector('.pp-first').append(el('li', tx('A magnifying lamp helps with the windows.')));
  }
  /** The painted map from straight above. When it fits on the sheet, it has its real size there. */
  async above() {
    const { viewer: v } = this.app, [x0, y0, x1, y1] = v.lay.full, w = x1 - x0, h = y1 - y0, k = Math.min(1, SHEET[0] / w, SHEET[1] / h), c = await v.front(Math.min(2200, Math.round(Math.max(w, h) * k * 8))), box = this.page.querySelector('.pp-above'); if (this.closed) return; Object.assign(c.style, { width: `${w * k}mm`, aspectRatio: `${w} / ${h}` }); c.setAttribute('role', 'img'); c.setAttribute('aria-label', tx('The map from above'));
    box.querySelector('.soft').textContent = k === 1 ? tx('In its real size, when it is printed at 100 %.') : tx('Smaller than it is: 1 cm on this sheet is {n} cm on the map, when it is printed at 100 %.', { n: num(1 / k, 1) }); box.querySelector('.pp-big').replaceChildren(c);
  }
}
/** Opens the plan for the design of the page. */
export function openPlan(app) { if (!painted(app.store.d)) return null; const p = new Plan(app); (window.trailtile ||= {}).planned = p; p.open(); return p; }
