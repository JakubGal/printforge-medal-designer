// One short line where a chosen colour can hardly be told from what it touches, with a button that says what it changes. Nothing changes by itself.
import { el } from './dom.js';
import { tx } from './lang.js';
import { clashes } from '../core/clash.js';
import { dye } from '../core/design.js';

/** The parts of the map as they stand in a sentence, and as what a button changes: other languages have two forms for some of them. */
const name = part => tx({ water: 'the water', wood: 'the woods', ground: 'the ground', road: 'the streets', roof: 'the roofs', house: 'the houses', resin: 'the resin' }[part]);
const it = (part, border) => tx({ route: border ? 'the border#change' : 'the route#change', names: 'the names#change', label: 'the letters#change', water: 'the water#change', wood: 'the woods#change', road: 'the streets#change', roof: 'the roofs#change', house: 'the houses#change' }[part]);
const says = (q, border) => q.what === 'route' ? border ? tx('The border and {what} look almost the same.', { what: name(q.on) }) : tx('The route and {what} look almost the same.', { what: name(q.on) }) : q.what === 'names' ? tx('In this colour the names can hardly be read on the ground.') : tx('In this colour the letters can hardly be read on the frame.');
const does = ({ part, how }, border) => { const what = it(part, border); return how === 'paler' ? tx('Make {what} paler', { what }) : how === 'darker' ? tx('Make {what} darker', { what }) : tx('Give {what} another colour', { what }); };

/** The line for the first clash that `about` wants to hear of, empty while there is none. c: the controls it stands with; look() after news of the engine. */
export function clashNote(app, c, about = () => true) {
  const line = el('span'), dot = el('i'), word = el('span'), btn = el('button.link', { type: 'button', onclick: () => { const { fix } = now; app.store.change(d => { for (const r of fix.roles) dye(d, r, fix.color); }); } }, dot, word), box = el('div.warn.calm.clash', { hidden: true, role: 'status' }, line, btn); let now = null, was = '';
  box.look = () => {
    now = clashes(app.store.d, app.state.used).find(about) || null; const key = JSON.stringify(now); if (key === was) return; was = key; box.hidden = !now; if (!now) return;
    const border = !app.store.d.route && !!app.store.d.border; line.textContent = says(now, border); btn.hidden = !now.fix; if (now.fix) { word.textContent = does(now.fix, border); dot.style.background = now.fix.color; }
  };
  c.follow(box.look); return box;
}
