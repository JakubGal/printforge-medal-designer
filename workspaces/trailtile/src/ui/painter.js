// The part "Painting" of the settings: a print that somebody paints by hand afterwards. Twelve ways to do it, as pictures of this very map, quickly or in detail, on a print in
// one colour or in several; the paints, the steps and the hours, and the way to the own brush. The painting itself is made in the worker (core/atelier.js) and drawn by brush.js.
import { el, icon, narrow, Tap } from './dom.js';
import { tx, num, filament } from './lang.js';
import { BELOW, PAINTED, LEVELS, hintFor, isTown, onOne, paintAs, paintedFor, painted } from '../core/handmade.js';
import { PAINTS, PAINT_IDS, RANGE } from '../core/paints.js';
import { ownWork, workText as timeOf } from '../core/effort.js';
import { DETAIL, colorsOf, filamentName, rollOf } from '../core/design.js';
import { isLoose } from '../core/border.js';
import { there, free } from './looks.js';
import { money } from './parts.js';
import { hide, secret } from './hidden.js';

document.head.append(el('link', { rel: 'stylesheet', href: new URL('./painter.css', import.meta.url).href }));
const W = 164, H = 123, FILL = 1.14, KEEP = 72, LAME = 4000;      // the small pictures, and how much of them the map fills; how many are kept; a computer that needs so many ms for one of them only shows the ready ones

/** How long somebody paints. */
export const workText = h => timeOf(h, { tx, number: v => num(v, 1) });
/** The way a map is painted, in one word for the list of all settings. */
export const paintWord = d => d.paint.kind ? tx(PAINTED[d.paint.kind].label) : painted(d) ? tx('your own strokes') : tx('not painted');
/** What a kind of painting looks like, as a sentence. */
export const hintOf = (k, d) => { const t = tx(hintFor(k, d)); return t[0].toUpperCase() + t.slice(1) + '.'; };
/** A step of the painting, as people read it. */
export const stepName = s => { const [, what, n] = /^(height|band) (\d+)$/.exec(s) || [], t = !n ? tx(s) : what === 'band' ? tx('band {n}', { n }) : tx('height {n}', { n }); return t[0].toUpperCase() + t.slice(1); };
/** A picture that was made beforehand, of a mountain or of a town, until there is one of this map. */
const ready = (d, id) => new URL(`../../assets/paint/${isTown(d) ? 'town' : 'land'}-${id}.webp`, import.meta.url).href;

/** Everything about painting, for the settings. */
export function paintPart(p) {
  const { c, app } = p, { store } = app, on = d => !!d.paint.kind, only = (box, test = on) => { c.follow(d => { box.hidden = !test(d); }); return box; };
  const says = el('p.hint'), kinds = kindsBox(p); c.follow(d => { says.textContent = on(d) ? hintOf(d.paint.kind, d) : tx('{Tap} a picture, and your map is painted in this way.', { Tap }); });
  const play = c.button(tx('Watch it being painted'), () => app.watchPainting(), 'play', 'quiet watch'), off = c.button(tx('Without paint'), () => store.change(d => paintAs(d, '')), 'close', 'quiet');
  return [el('p.hint', tx('It is printed first, then painted by hand with a brush and acrylic paint. The strokes you see on your map are the ones that get painted.')), kinds, says, only(el('div.btns', play, off)), only(levels(p)), only(beneath(p)), ownBox(p), only(pots(p), painted),
    secret && el('p.hint', tx('Visitors do not see this part, it is switched on in this browser only. When you hide it, the open map loses its paint; a map in the basket keeps it for the next time.'), ' ', el('button.link', { type: 'button', onclick: hide }, tx('Hide it here too')))];
}

// ------------------------------------------------------------------ the kinds, as pictures of this map
function kindsBox({ c, app }) {
  const { store, state } = app, tiles = Object.keys(PAINTED).map(id => ({ id, art: el('span.look-pic') })), kept = new Map(); let near = false, going = false, lame = false, made = 0, timer, gone, row = '', town = null, box = null; const by = {};
  const soon = ms => { clearTimeout(timer); timer = setTimeout(work, ms); };
  box = c.choice(tx('Ways to paint it'), { kind: 'looks.paints', options: tiles.map(({ id, art }) => ({ id, label: tx(PAINTED[id].label), find: [PAINTED[id].hint, PAINTED[id].town].filter(Boolean).map(t => tx(t)).join(' '), art })), get: d => { arrange(d); return d.paint.kind; }, set: (d, v) => paintAs(d, v) }); for (const q of box.items) by[q.o.id] = q.e; arrange(store.d);
  function arrange(d) { if (isTown(d) !== town) { town = isTown(d); for (const t of tiles) if (!t.key) t.art.replaceChildren(el('img', { src: ready(d, t.id), alt: '', loading: 'lazy', decoding: 'async' })); } const l = paintedFor(d); if (box && l.join() !== row) { row = l.join(); box.append(...l.map(id => by[id])); for (const id of l) by[id].title = hintOf(id, d); } soon(250); }
  /** What a picture shows: this map, painted as this kind is meant. That of the chosen one also has what somebody has changed. */
  const want = (d, id) => { const q = { ...d, paint: { ...d.paint, own: [], from: null } }; if (d.paint.kind !== id) paintAs(q, id); return q; };
  const keyOf = q => JSON.stringify([app.viewer.shapes, q.paint.kind, q.paint.level, q.paint.base, q.paint.print, q.paint.swap, onOne(q) ? 0 : colorsOf(q)]), show = (t, pic, key) => { t.key = key; t.art.replaceChildren(pic); }, seen = t => { const a = t.art.getBoundingClientRect(); return a.width && a.right > -40 && a.left < innerWidth + 40 && a.bottom > -80 && a.top < innerHeight + 80; };
  /** One picture after the other, and only while the page has nothing better to do. */
  async function work() {
    if (going || !near || lame) return; if (!there(app)) return soon(500); const d = store.d, list = tiles.map(t => { const q = want(d, t.id); return { t, q, key: keyOf(q) }; }).filter(o => o.t.key !== o.key); for (const o of list) if (kept.has(o.key)) show(o.t, kept.get(o.key), o.key);
    const todo = list.filter(o => o.t.key !== o.key && seen(o.t)), next = todo.find(o => o.t.id === d.paint.kind) || todo[0]; if (!next) return; if (!free(app, 350)) return soon(250); going = true; const t0 = performance.now();
    try {
      const { plan } = await app.engine.ask('paint', { design: next.q }); state.prices.counted(next.q, plan.hand); const pic = await app.viewer.painted(plan, colorsOf(next.q), W, H, { fill: FILL, go: () => near && store.d === d && free(app, 100) });
      if (pic) { kept.set(next.key, pic); if (kept.size > KEEP) kept.delete(kept.keys().next().value); show(next.t, pic, next.key); if (made++ > 1 && performance.now() - t0 > LAME) lame = true; app.panel?.fresh(); }
    } catch (e) { if (e.name !== 'AbortError') { console.error(e); lame = true; } } finally { going = false; } soon(60);
  }
  new IntersectionObserver(l => { near = l.at(-1).isIntersecting; clearTimeout(gone); if (near) soon(120); else gone = setTimeout(() => { if (!near && !going) app.viewer?.small.rest(); }, 20000); }, { rootMargin: '200px' }).observe(box); box.addEventListener('scroll', () => soon(200), { passive: true }); narrow.addEventListener('change', () => soon(300)); return box;
}

// ------------------------------------------------------------------ quick or in detail
function levels(p) {
  const { c, app } = p, { store, state } = app, cards = {}; let asked = '', timer;
  const WHAT = { quick: [tx('A few fast strokes on the peaks, the heights and the route. Enough for most runs.'), tx('One coat on every roof and wall, and some strokes on the streets and parks.')], fine: [tx('Fine strokes everywhere, for a piece that people look at from close up.'), tx('Every window, the edges of the roofs, trees and shadows, with the finest brush.')] };
  const box = el('div.details', { role: 'radiogroup', 'aria-label': tx('How much detail') }, Object.keys(LEVELS).map(id => { const i = el('input', { type: 'radio', name: 'paint-level', value: id, onchange: () => store.change(d => { d.paint.level = id; }) }), cost = el('b.cost.tally'), what = el('span'), facts = el('small.tally'); cards[id] = { i, cost, what, facts }; return el('label.detail', i, el('span.top', el('b', tx(LEVELS[id].label)), cost), what, facts); }));
  const show = () => { const d = store.d; if (!d.paint.kind) return; for (const id in cards) { const q = cards[id], h = state.prices.paint({ ...d, paint: { ...d.paint, level: id } }); q.i.checked = d.paint.level === id; q.what.textContent = WHAT[id][isTown(d) ? 1 : 0]; q.cost.textContent = '+ ' + money(h.price); q.facts.textContent = tx('about {time} of painting', { time: workText(h.hours) }); } clearTimeout(timer); timer = setTimeout(count, 500); };
  /** What the other level takes is counted on the side, once the map is there. */
  async function count() {
    const d = store.d; if (!d.paint.kind) return; const o = { ...d, paint: { ...d.paint, own: [], from: null, level: d.paint.level === 'fine' ? 'quick' : 'fine' } }, k = state.prices.handKey(o); if (state.prices.hands.has(k) || asked === k) return; if (!free(app, 200)) { clearTimeout(timer); timer = setTimeout(count, 400); return; }
    asked = k; try { const { plan } = await app.engine.ask('paint', { design: o, brief: true }); state.prices.counted(o, plan.hand); app.panel?.fresh(); } catch (e) { asked = ''; if (e.name !== 'AbortError') console.error(e); }
  }
  c.follow(show); p.when(show); return c.group(tx('How much detail'), box);
}

// ------------------------------------------------------------------ what is printed below
/** The print below the paint, where it has one colour: [which of its colours, a role that has it, its name, whether a resin printer makes it]. used: the parts that are on this map, once it is known. */
export function printRows(d, used) {
  const cast = !!DETAIL[d.detail].resin, bare = d.frame.style === 'none' && !isLoose(d), there = (...l) => !used || l.some(r => used[r]);
  return [cast && ['base', 'resin', tx('Map'), true], !(cast && bare) && ['base', 'frame', cast ? tx('Frame') : bare ? tx('Map') : tx('Map and frame')], there('names', 'label') && ['text', 'names', tx(BELOW.text)], there('accent') && ['line', 'accent', tx(BELOW.line)]].filter(Boolean);
}
function beneath(p) {
  const { c, app } = p, { store } = app, list = el('div.colours'), says = el('p.hint'); let was = '';
  const base = c.choice(tx('What is printed below'), { options: [{ id: 'one', label: tx('One colour') }, { id: 'own', label: tx('The colours of my map') }], get: d => d.paint.base, set: (d, v) => { d.paint.base = v; } });
  const show = d => {
    if (!d.paint.kind) return; const { on } = PAINTED[d.paint.kind], one = onOne(d); base.hidden = on.length < 2; says.hidden = false; says.textContent = one ? on.length < 2 ? tx('This kind of painting covers the whole map, so one colour is enough below.') : tx('Quick to print, and the paint does the rest.') : on.length < 2 ? tx('This kind of painting stays on the colours of your map and gives them light and shadow.') : tx('The printed colours stay in sight, and the paint gives them light and shadow.');
    const C = colorsOf(d), rows = one ? printRows(d, app.state.used).map(([, r, name, cast]) => [name, r, C[r], cast ? tx('Resin') : '']) : [], key = JSON.stringify(rows); list.hidden = !one; if (key === was) return; was = key;
    list.replaceChildren(...rows.map(([name, r, hex, cast]) => { const b = el('button.colour', { type: 'button', onclick: () => app.pickColour([r], b) }, el('i', { style: { background: hex } }), el('span', el('b', name), el('small', [cast, filament(filamentName(hex)), !cast && rollOf(hex)].filter(Boolean).join(' \u00b7 ')))); return b; }));
  };
  c.follow(show); p.when(() => show(store.d)); return c.group(tx('What is printed below'), base, says, list);
}

// ------------------------------------------------------------------ the own brush
function ownBox({ c, app }) {
  const { store } = app, n = el('p.hint'), gone = c.button(tx('Remove my strokes'), () => store.change(d => { d.paint.own = []; d.paint.from = null; }), 'trash', 'quiet'); c.follow(d => { const k = d.paint.own.length; gone.hidden = !k; n.textContent = k ? k === 1 ? tx('There is 1 stroke of yours on the map.') : tx('There are {n} strokes of yours on the map.', { n: k }) : tx('Draw on the map with a brush, a pen or whole roofs. Your strokes are painted exactly there.'); });
  return c.group(tx('Paint on it yourself'), n, el('div.btns', c.button(tx('Take a brush'), () => app.takeBrush(), 'brush', 'take-brush'), gone));
}

// ------------------------------------------------------------------ paints and steps
/** With which brush a step is painted, and how. */
export const HOW = { dry: tx('nearly dry flat brush'), cover: tx('flat brush, no gaps'), stroke: tx('flat brush, single strokes'), pen: tx('fine lines'), line: tx('round brush'), dab: tx('tip of the brush'), wash: tx('soft brush, thinned with water'), roof: tx('small flat brush'), wall: tx('small flat brush') };
export const potOf = (d, id) => PAINTS[d.paint.swap[id] || id], swatch = (q, cls = '') => el('i', { class: q[3] ? 'metal ' + cls : cls, style: { background: q[2] } });
/** How wide the brush of a step is. Thin paint runs, so there it says nothing. */
export const sizeOfStep = s => s.size && s.hand !== 'wash' ? tx('{n} mm', { n: num(s.size, 1) }) : '';
const fewOf = l => el('span.dots', l.slice(0, 7).map(k => swatch(PAINTS[PAINT_IDS[k]])));
function pots(p) {
  const { c, app } = p, { store, state } = app, list = el('div.colours'), steps = el('ol.strokes'), short = el('span.dots'), line = el('small'), at = el('input', { type: 'range', min: 0, 'aria-label': tx('How far it is painted'), oninput: () => app.paintUpTo(+at.value) }), far = el('output'), slide = el('div.field.slide', el('div.row', el('label', tx('How far it is painted')), far), el('div.rail.plain', at)), other = el('span', tx('{Tap} a paint to take another one.', { Tap })); let was = null, own = '';
  const box = el('details.more', el('summary', el('span', el('b', tx('Paints and steps')), line, short), icon('chevron', 18)), el('div.more-in', el('p.hint', tx('Acrylic paints of the range {range}. Their colours on the screen are only approximate.', { range: RANGE }), ' ', other), list, slide, steps, el('div.btns', c.button(tx('Painting plan'), () => app.paintPlan(), 'print', 'plan-of-it'))));
  const show = () => {
    const d = store.d, v = state.painting, there = v && v.kind === d.paint.kind; if (!there) { line.textContent = tx('They stand here once the map is ready.'); if (was) { was = null; short.replaceChildren(); list.replaceChildren(); steps.replaceChildren(); } return; } const l = v.hand.layers; const mine = ownWork(d), key = mine.map(q => q.paint + q.count).join(); if (was === v && key === own) return; was = v; own = key; const used = [...new Set([...v.paints.map(id => d.paint.swap[id] || id), ...mine.map(q => q.paint)])];
    slide.hidden = other.hidden = !l.length; line.textContent = l.length ? tx('{n} paints, {m} steps', { n: used.length, m: l.length + (mine.length ? 1 : 0) }) : used.length === 1 ? tx('1 paint') : tx('{n} paints', { n: used.length }); short.replaceChildren(...used.map(id => swatch(PAINTS[id]))); list.replaceChildren(...v.paints.map(id => { const q = potOf(d, id), b = el('button.colour', { type: 'button', onclick: () => paintPicker(app, id, b) }, swatch(q), el('span', el('b', q[0]), el('small', q[1]))); return b; }), ...used.filter(id => !v.paints.some(k => (d.paint.swap[k] || k) === id)).map(id => el('div.colour', swatch(PAINTS[id]), el('span', el('b', PAINTS[id][0]), el('small', PAINTS[id][1])))));
    at.max = l.length; at.value = l.length; far.textContent = tx('finished'); at.style.setProperty('--at', '100%'); steps.replaceChildren(...l.map(s => el('li', el('span', el('b', stepName(s.name)), el('small', [HOW[s.hand], sizeOfStep(s), tx('{n} min', { n: s.minutes })].filter(Boolean).join(', '))), fewOf(s.paints))), ...mine.length ? [el('li', el('span', el('b', tx('Your own strokes')), el('small', tx('{n} min', { n: mine.reduce((a, q) => a + q.minutes, 0) }))), fewOf(mine.map(q => PAINT_IDS.indexOf(q.paint))))] : []);
  };
  at.addEventListener('input', () => { const n = +at.value, m = +at.max; at.style.setProperty('--at', `${n / (m || 1) * 100}%`); far.textContent = n >= m ? tx('finished') : n ? stepName(was.hand.layers[n - 1].name) : tx('only printed'); [...steps.children].forEach((e, i) => e.classList.toggle('to-come', i >= n)); });
  c.follow(show); p.when(show); return box;
}
/** Another paint in the place of one of them: the whole range, as small pots. */
function paintPicker(app, id, anchor) {
  const { store } = app; document.getElementById('picker')?.remove(); const now = () => store.d.paint.swap[id] || id, name = el('span'), grid = el('div.filaments.range', PAINT_IDS.map(k => el('button', { type: 'button', title: PAINTS[k].slice(0, 2).join(', '), 'aria-label': PAINTS[k][0], 'data-c': k, class: PAINTS[k][3] ? 'metal' : '', style: { background: PAINTS[k][2] }, onclick: () => { store.change(d => { if (k === id) delete d.paint.swap[id]; else d.paint.swap[id] = k; }); mark(); } }))), mark = () => { for (const b of grid.children) b.setAttribute('aria-pressed', b.dataset.c === now()); name.textContent = PAINTS[now()].slice(0, 2).join(', '); };
  const pop = el('div', { id: 'picker', popover: 'auto', role: 'dialog', 'aria-label': tx('Choose a paint') }, el('div.row', el('b', tx('Instead of {paint}', { paint: PAINTS[id][0] })), el('button.icon', { type: 'button', 'aria-label': tx('Close'), onclick: () => pop.hidePopover() }, icon('close', 20))), grid, el('p.hint', name), el('button.link', { type: 'button', onclick: () => { store.change(d => { delete d.paint.swap[id]; }); pop.hidePopover(); } }, tx('Back to the usual paint')));
  mark(); document.body.append(pop); pop.addEventListener('toggle', e => { if (e.newState === 'closed') pop.remove(); }); pop.showPopover(); if (innerWidth < 700) { pop.classList.add('sheet'); return; }
  const box = document.getElementById('panel').getBoundingClientRect(), r = anchor.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight, y = r.bottom + h + 16 < innerHeight ? r.bottom + 6 : r.top - h - 6; pop.style.left = Math.min(innerWidth - w - 10, box.left + (box.width - w) / 2) + 'px'; pop.style.top = Math.max(10, y) + 'px';
}
