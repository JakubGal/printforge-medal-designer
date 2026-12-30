// Several tiles side by side as one large picture: the plan with its + signs in the settings, and the same signs beside the piece in the 3D view.
import { el, svg, icon, undoable, Tap } from './dom.js';
import { tx, num, number, filament } from './lang.js';
import { dialog, paintStep } from './pages.js';
import { sizeText, hoursText, money } from './parts.js';
import { stepsOf, tilesOf, freeSides, whyNoMore, addTile, dropTile, arrangements, arrange, setShape, wholeOf, keysFit, keysFrom } from '../core/tiles.js';
import { onLargest } from '../core/printers.js';
import { mine, checks, onMine } from './myprinter.js';
import { DETAIL } from '../core/design.js';

const ring = o => 'M' + o.map(p => `${p[0].toFixed(1)} ${(-p[1]).toFixed(1)}`).join('L') + 'Z', cm = v => num(Math.round(v / 10));
const reach = list => { const P = list.flatMap(t => t.outline); return [Math.min(...P.map(p => p[0])), Math.min(...P.map(p => p[1])), Math.max(...P.map(p => p[0])), Math.max(...P.map(p => p[1]))]; };
const frame = ([x0, y0, x1, y1], gap) => `${x0 - gap} ${-y1 - gap} ${x1 - x0 + 2 * gap} ${y1 - y0 + 2 * gap}`;
/** The same design with its first tile alone. */
export const oneTile = d => stepsOf(d).length > 1 ? { ...d, tiles: [[0, 0]] } : d;
/** How many tiles the picture has, and how large it is altogether: 3 tiles, 58 × 51 cm. */
export const togetherText = d => { const w = wholeOf(d); return w.n < 2 ? tx('one tile') : tx('{n} tiles, {w} × {h} cm', { n: w.n, w: cm(w.w), h: cm(w.h) }); };

/** A small drawing of tiles for the ready arrangements. */
export function planArt(d, steps) { const l = tilesOf({ ...d, tiles: steps }), b = reach(l), s = Math.max(b[2] - b[0], (b[3] - b[1]) * 1.5); return svg('svg', { viewBox: frame(b, s * 0.04), 'aria-hidden': 'true' }, l.map(t => svg('path', { d: ring(t.outline), fill: 'currentColor', stroke: '#fff', 'stroke-width': s * 0.035, 'stroke-linejoin': 'round' }))); }

/** One ready arrangement as a card: its drawing, its name, how large it is and about what it costs. q: the design it leads to. */
export function planCard(app, d, a, q, press) {
  const w = wholeOf(q), cost = el('small.tally'), e = el('button.opt', { type: 'button', onclick: press }, el('span.art', planArt(d, a.steps)), el('span.t', el('b', tx(a.label)), el('small', tx('{w} × {h} cm', { w: cm(w.w), h: cm(w.h) })), cost));
  e.cost = () => { const v = app.state.prices.of(q, q.detail); cost.textContent = v ? tx('about {price}', { price: money(v.price) }) : ' '; }; e.cost(); return e;
}

const add = (app, t) => app.store.change(d => { addTile(d, t.step); });
function drop(app, t) { app.store.change(d => { dropTile(d, t.step); }); undoable(app.store, tx('Tile {name} is gone.', { name: t.name })); }

export function tilesPart(p) {
  const { c, app } = p, { store } = app; let how = 'finer';
  const plan = el('div.plan'), whole = el('p.whole-size'), plates = el('p.hint'), why = el('p.hint'), tap = el('p.hint', tx('{Tap} a + to add a tile there, or a tile to take it away.', { Tap })), ready = el('div.choice.cards.pics.plans', { role: 'group', 'aria-label': tx('Ready arrangements'), style: { '--n': 3 } });
  const nowOn = d => arrangements(d).find(a => a.on)?.id; c.follow(d => { if (store.mind.has(d)) how = store.mind.get(d); else store.mind.set(d, how); });
  /** The present arrangement changes over too, as long as it is one of the ready ones. */
  const land = c.choice(tx('What the tiles show'), { options: [{ id: 'finer', label: tx('The same map, larger') }, { id: 'more', label: tx('More land around it') }], get: () => how, set: (d, v) => { const was = how, id = nowOn(d); how = v; if (was === v || !id || id === 'one') return; arrange(d, 'one', was); arrange(d, id, v); } });
  const what = el('div.stack', el('h4', tx('What the tiles show')), land);
  const show = d => {
    const list = tilesOf(d), free = freeSides(d), b = reach([...list, ...free]), s = Math.max(b[2] - b[0], b[3] - b[1]), one = d.shape === 'circle', press = (e, fn) => { if (e.type === 'keydown' && !['Enter', ' '].includes(e.key)) return; e.preventDefault(); fn(); };
    plan.hidden = ready.hidden = tap.hidden = one; what.hidden = one || !nowOn(d) || nowOn(d) === 'one'; const btn = (label, fn, ...kids) => { const g = svg('g', { role: 'button', tabindex: 0, 'aria-label': label }, svg('title', {}, label), ...kids); g.addEventListener('click', e => press(e, fn)); g.addEventListener('keydown', e => press(e, fn)); return g; };
    const mid = o => [o.reduce((t, q) => t + q[0], 0) / o.length, -o.reduce((t, q) => t + q[1], 0) / o.length], k = s * 0.03;
    if (!one) plan.replaceChildren(svg('svg', { viewBox: frame(b, s * 0.015), style: `--w:${(s * 0.006).toFixed(2)}px` },
      free.map(t => { const [x, y] = mid(t.outline); return btn(tx('Add a tile here'), () => add(app, t), svg('path', { class: 'free', d: ring(t.outline) }), svg('path', { class: 'plus', d: `M${x - k} ${y}H${x + k}M${x} ${y - k}V${y + k}` })); }),
      list.map(t => { const [x, y] = mid(t.outline), many = list.length > 1, g = many ? btn(tx('Take tile {name} away', { name: t.name }), () => drop(app, t)) : svg('g', { class: 'only' }); g.append(svg('path', { class: 'tile', d: ring(t.outline) }), svg('text', { x, y: y + s * 0.016, 'font-size': s * 0.05 }, t.name)); if (many) g.append(svg('path', { class: 'off', d: `M${x - k} ${y - k}L${x + k} ${y + k}M${x + k} ${y - k}L${x - k} ${y + k}` })); return g; })));
    const lay = (q, a) => { if (!a.on) arrange(q, a.id, a.id === 'one' && list.length < 2 ? 'more' : how); return q; }; ready.replaceChildren(...arrangements(d).map(a => { const b = planCard(app, d, a, lay(structuredClone(d), a), () => store.change(q => { lay(q, a); })); b.setAttribute('aria-pressed', String(!!a.on)); return b; }));
    const w = wholeOf(d), no = whyNoMore(d); whole.replaceChildren(...(w.n > 1 ? [el('b', tx('{w} × {h} cm', { w: cm(w.w), h: cm(w.h) })), ' ', tx('altogether, {n} tiles of {size}', { n: w.n, size: sizeText(oneTile(d)) })] : [])); whole.hidden = w.n < 2;
    why.hidden = !no; why.replaceChildren(no ? tx(no) : '', ...(one ? [' ', el('button.link', { type: 'button', onclick: () => store.change(q => { setShape(q, 'hexagon'); }) }, tx('Change to hexagons'))] : []));
  };
  /** What comes out of the printer: how many plates, how long each one takes, and whether a tile lies there beside its colour tower. */
  const printed = () => {
    const d = store.d, n = tilesOf(d).length; plates.hidden = n < 2; if (n < 2) return; const e = app.estimate(d.detail), resin = DETAIL[d.detail].resin, own = mine(), q = own.plate ? checks(app, own)[0] : onLargest(d, e), h = (e?.tiles || []).map(t => t.hours), [a, b] = [Math.min(...h), Math.max(...h)].map(hoursText);
    plates.replaceChildren(resin ? tx('Every tile is made on its own: the map on the resin printer, its frame and coloured parts on the other one.') : own ? tx('On your printer these are {n} plates: every tile is one print of its own.', { n }) : tx('On a Bambu Lab H2S these are {n} plates: every tile is one print of its own.', { n }), ...(h.length < 2 || resin ? [] : [' ', el('span.tally', a === b ? tx('Each takes {a}.', { a }) : tx('Each takes {a} to {b}.', { a, b }))]),
      ...(q.fits || q.ok ? [] : own ? [' ', el('b', q.says), ' ', el('button.link', { type: 'button', onclick: () => store.change(q.do) }, q.fix)] : [' ', el('b', tx('A tile of {size} mm does not fit there with so many colours, because their colour tower needs room beside it.', { size: d.size })), ' ', el('button.link', { type: 'button', onclick: () => store.change(o => { o.size = q.size; }) }, tx('Make the tiles {size} mm wide', { size: q.size }))]));
  }; p.when(printed); c.follow(printed); onMine(printed); p.when(() => { for (const b of ready.children) b.cost(); });
  let was = ''; c.follow(d => { const key = JSON.stringify([d.tiles, d.shape, d.size, d.frame.style, d.detail, how]); if (key === was) return; was = key; const on = plan.contains(document.activeElement); show(d); if (on) plan.querySelector('[tabindex]')?.focus({ preventScroll: true }); });
  const rim = c.choice(tx('Frame of the picture'), { kind: 'cards.pics', columns: 2, options: [['one', tx('One frame around everything')], ['each', tx('A frame on every tile')]].map(([id, label]) => ({ id, label, art: rimArt(id) })), get: d => d.join, set: (d, v) => { d.join = v; } });
  const keys = c.switch(tx('Bow ties that join the tiles'), { get: d => d.keys && keysFit(d), set: (d, v) => { d.keys = v; }, hint: tx('Small printed keys pressed into the back. No glue, no screws.'), find: tx('join, connect, glue') });
  const small = el('p.hint'), more = el('div.stack', el('h4', tx('Frame of the picture')), rim, keys, small, el('p.hint', tx('If a tile falls down and breaks, you print only that one again.'))); c.follow(d => { const many = tilesOf(d).length > 1, fit = keysFit(d); more.hidden = !many; keys.hidden = !!DETAIL[d.detail].resin; keys.querySelector('input').disabled = !fit; small.hidden = fit || keys.hidden; small.textContent = tx('Bow ties need tiles of at least {n} mm.', { n: keysFrom(d) }); });
  return [el('p.hint', tx('Put tiles side by side for one large picture. Each is printed on its own, so it can be much bigger than a printer.')), ready, what, plan, whole, plates, tap, why, more];
}
let styled = null; const dress = () => styled ||= document.head.append(el('link', { rel: 'stylesheet', href: new URL('./tiles.css', import.meta.url).href })) || true;
/** A small plan from which somebody takes one tile: {box, show(id)}. role: 'radio' where one of them is always chosen, else 'button'. */
export function pickTile(d, role, label, take, now) {
  dress(); const list = tilesOf(d), b = reach(list), s = Math.max(b[2] - b[0], (b[3] - b[1]) * 1.3), G = list.map(t => { const g = svg('g', { role, tabindex: 0, 'aria-label': label(t) }, svg('title', {}, label(t)), svg('path', { d: ring(t.outline) }), svg('text', { x: t.at[0], y: -t.at[1] + d.size * 0.085, 'font-size': d.size * 0.24 }, t.name)), go = e => { if (e.type === 'keydown' && !['Enter', ' '].includes(e.key)) return; e.preventDefault(); take(t); }; g.addEventListener('click', go); g.addEventListener('keydown', go); return g; });
  const box = svg('svg', { class: 'tile-pick', viewBox: frame(b, s * 0.015), style: `--w:${(s * 0.012).toFixed(2)}px`, role: role === 'radio' ? 'radiogroup' : 'group', 'aria-label': tx('Tiles') }, G), show = id => { if (role === 'radio') G.forEach((g, i) => g.setAttribute('aria-checked', String(list[i].id === id))); }; show(now); return { box, show };
}
/** For the part with the files: what the ZIP of several tiles holds, and the file of a single one. */
export function tileFiles(p) {
  const { c, app } = p, box = el('div.stack', { hidden: true }), plan = el('div'), what = el('p.hint'); let was = '';
  c.follow(d => {
    const n = tilesOf(d).length, resin = !!DETAIL[d.detail].resin; box.hidden = n < 2; if (n < 2) return; what.textContent = resin ? tx('The ZIP has a folder for every tile and a page that shows how they lie and how they are joined.') : d.keys && keysFit(d) ? tx('The ZIP has one file for every tile, the bow ties, and a page that shows how they lie and how they are joined.') : tx('The ZIP has one file for every tile and a page that shows how they lie and where the nails go.');
    const key = JSON.stringify([d.tiles, d.shape]); if (key !== was) { was = key; plan.replaceChildren(pickTile(d, 'button', t => tx('Only tile {name}', { name: t.name }), t => app.download('3mf', t.id)).box); }
  }); box.append(what, el('p', tx('{Tap} a tile to save only this one:', { Tap })), plan); return box;
}
/** After the download of several tiles: from the ZIP to the picture on the wall. */
export function joinBox(app, d, plan) {
  const D = DETAIL[d.detail], F = D.parts ? DETAIL[d.resin.nozzle] : D, g = plan?.groups || [], keys = d.keys && keysFit(d), step = (a, ...b) => el('li', el('b', a), el('span', ...b));
  dialog(tx('Your files are ready'), el('ol.steps', step(tx('Unpack the ZIP'), D.resin ? tx('Every tile has a folder of its own, named like in the plan: A1, A2 and so on.') : tx('Every tile is one file, named like in the plan: A1, A2 and so on.')),
    step(tx('Print one tile after the other'), D.resin ? tx('First try the fit with the small print in the ZIP. The guide in every folder says the rest.') : [tx('All tiles use the same filaments with the same numbers. Nozzle {n} mm, layers {l} mm, lying flat, without supports.', { n: number(F.nozzle), l: number(F.layer) }), ' ', el('span.need', g.map(q => el('span', el('i', { style: { background: q.color } }), `${q.slot} ${filament(q.name)}`)))]),
    paintStep(app, d),
    step(keys ? tx('Press in the bow ties') : tx('Hang them edge to edge'), tx('Open the page "{name}" in the ZIP. It shows how the tiles lie and where everything goes.', { name: tx('How to put it together') }))));
}
/** Two tiles with one frame around both, or with a frame each. */
function rimArt(id) {
  const box = (x, y, w, h, fill) => svg('rect', { x, y, width: w, height: h, fill }), G = '#dfe3e5', F = '#3a4146';
  return svg('svg', { viewBox: '0 0 72 40' }, box(4, 4, 31.5, 32, F), box(36.5, 4, 31.5, 32, F), ...(id === 'one' ? [box(8, 8, 27.5, 24, G), box(36.5, 8, 27.5, 24, G)] : [box(8, 8, 23.5, 24, G), box(40.5, 8, 23.5, 24, G)]), svg('path', { d: 'M12 26c9 0 9-12 18-11s14 9 28-3', fill: 'none', stroke: '#d8232a', 'stroke-width': 2.6, 'stroke-linecap': 'round' }));
}

/** The + signs beside the piece in the 3D view, as long as the part about the tiles is open. */
export function plusSigns(app) {
  const { store, state, viewer } = app, box = el('div.pluses', { hidden: true }); document.getElementById('over').prepend(box); let list = [], key = '';
  const on = () => document.body.dataset.screen === 'edit' && app.panel?.part === 'tiles' && app.panel.near('tiles') && !viewer.below && state.layout && !document.querySelector('dialog[open]');
  const put = () => {
    const see = !!on(); if (box.hidden === see) box.hidden = !see; if (!see) { viewer.leave(); return; }
    const k = JSON.stringify([store.d.tiles, store.d.shape, store.d.size]); if (k !== key) { key = k; list = freeSides(store.d).map(t => ({ t, b: el('button.plus-sign', { type: 'button', title: tx('Add a tile here'), 'aria-label': tx('Add a tile here'), onclick: () => add(app, t) }, icon('plus', 20)) })); box.replaceChildren(...list.map(q => q.b)); } viewer.leave(list.map(q => q.t.plus));
    const [w, h] = viewer.size; for (const { t, b } of list) { const [x, y] = viewer.screen([t.plus[0], t.plus[1], 2]), far = x < 24 || y < 24 || x > w - 24 || y > h - 24; b.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; b.classList.toggle('far', far); }
  };
  setInterval(() => { if (!!on() === box.hidden) viewer.draw(); }, 300);      // the settings were scrolled there, or away
  viewer.on.drawn = put; return put;
}
