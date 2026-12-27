// The small cards for a click on a name of the map or on a text of the frame: what people want to change stands right there, the rest is one click away.
import { el, icon } from './dom.js';
import { tx, said } from './lang.js';
import { Controls } from './controls.js';
import { isBlock, isSplit } from '../core/layout.js';
import { factText } from '../core/route.js';
import { WRITE, rename, tickName, aboutName, runValues } from './parts.js';

const row = (ico, text, onclick) => el('button', { type: 'button', onclick }, icon(ico, 21), el('span', el('b', text)), icon('right', 18));
/** The corners of a text that lies turned on the frame. */
const corners = t => { const a = t.deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), w = t.w / 2, h = t.h / 2 + 1; return [[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => [t.x + x * c - y * s, t.y + x * s + y * c]); };

/** A name on the map. it: as the 3D view knows it. The name of a marked building has the card of its building. */
export function nameCard(app, it) {
  const { store, state, card } = app, b = it.id.startsWith('mark:') && state.places?.list.find(q => 'mark:' + q.id === it.id); if (b?.x !== undefined && b) { card.open(b); return; }
  const c = new Controls(store), r = state.names?.list.find(q => q.id === it.id) || { id: it.id, name: it.name }, own = it.id.startsWith('own:'), moved = () => !!store.d.names.move[it.id]; let was = r.name;
  const field = el('input', { type: 'text', value: r.name, maxLength: 60, autocomplete: 'off', spellcheck: false, 'aria-label': tx('Name on the map'), oninput: () => { const v = field.value.trim() || (own ? r.name : ''); rename(app, it.id, was, v, 'rename-' + it.id); was = v; } });      // an own name that is emptied gets back what it was
  const back = el('button', { type: 'button', onclick: () => { store.change(d => { delete d.names.move[it.id]; }); back.hidden = true; } }, icon('undo', 21), el('span', el('b', tx('Back to its place')))); back.hidden = !moved();
  card.thing({
    at: [it.x + it.w / 2, it.y + it.h / 2, it.z], ring: [[it.x, it.y], [it.x + it.w, it.y], [it.x + it.w, it.y + it.h], [it.x, it.y + it.h]], title: r.name, small: r.no ? said(r.no) : aboutName(r, store.d.units === 'mi'), c,
    body: [field, el('p.hint', tx('Drag the name in the 3D view to move it.')), c.slider(tx('Size of all names'), { min: 0.7, max: 2, step: 0.05, nudge: 0.1, get: d => d.names.size, set: (d, v) => { d.names.size = v; }, show: v => `${Math.round(v * 100)}\u202f%`, key: 'nsize', reset: 1 }),
      el('div.rows', back, el('button', { type: 'button', onclick: () => { card.close(true); if (own) store.change(d => { d.names.own = d.names.own.filter(q => 'own:' + q.id !== it.id); }); else tickName(app, r, false); } }, icon(own ? 'trash' : 'hide', 21), el('span', el('b', own ? tx('Delete this name') : tx('Leave this name out')))), row('drop', tx('Colour of the names'), () => app.pickColour(['names'], card.box)), row('names', tx('All names'), () => app.show('names')))],
  }); return field;
}

/** A text on the frame. t: as the 3D view knows it. */
export function textCard(app, t) {
  const { store, card } = app, c = new Controls(store), own = store.d.frame.text[t.slot] !== undefined, slot = { left: isSplit(store.d) ? tx('Line below the map') : isBlock(store.d) || store.d.shape === 'poster' ? tx('Line below the name') : tx('Lower left'), right: tx('Lower right'), upperLeft: tx('Upper left'), upperRight: tx('Upper right'), top: tx('Around the top') }[t.slot], values = el('button.link', { type: 'button', onclick: () => app.show('route', 'km-field') }, tx('Change the values'));
  if (t.slot === 'runs') { app.show('text', () => document.querySelectorAll('#runs .run')[t.row || 0] || document.getElementById('runs')); return null; }
  // the numbers that stand on this side can be changed right here, and so can one that is switched on now
  const d = store.d, words = d.route && !own ? factText(d) : {}, low = t.text.toLowerCase(), here = d.frame.facts.filter(k => words[k] && (low.includes(words[k].toLowerCase()) || k === 'date' && low.includes(d.route.date.slice(0, 4)))), change = here.length ? runValues({ c, app }, 'card-', q => q.frame.facts.filter(k => here.includes(k) || !d.frame.facts.includes(k))) : values;
  const [title, ...body] = t.slot === 'title' || t.slot === 'subtitle' ? [tx('Text on the frame'), WRITE.title(c), WRITE.subtitle(c)] : t.slot === 'flag' ? [tx('Flag'), WRITE.flag(c)] : [slot || tx('Numbers on the frame'), !own && WRITE.facts(c, app), d.route && !own && change, slot && WRITE.side(c, t.slot, own ? slot : tx('Or your own words here'))];
  card.thing({ at: [t.x, t.y, app.state.layout.levels.rim + 1], ring: corners(t), title, c, body: [...body.filter(Boolean), el('div.rows', row('text', tx('Letters'), () => app.show('text', 'letters')), row('drop', tx('Colour of the text'), () => app.pickColour(['label'], card.box)), row('frame', tx('Everything about the text'), () => app.show('text')))] });
  return card.box.querySelector(t.slot === 'subtitle' ? '.field:nth-of-type(2) input' : '.card-in input, .card-in select');
}
