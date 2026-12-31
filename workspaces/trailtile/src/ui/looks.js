// The ready looks at the top of the settings, and small pictures for looks and palettes that show the map of this person, not some map.
// Nobody waits for them: at first a drawing in the right colours stands there, then the map on the screen in these colours, and when nothing else is to do, the map as it really comes out, one look after the other.
import * as T from '../../vendor/three.js';
import { el, svg, icon, narrow } from './dom.js';
import { tx, filament } from './lang.js';
import { paletteArt } from './art.js';
import { Viewer } from './viewer.js';
import { LOOKS, looksFor, lookOf, wear, rewear, kindOf, another, KINDS } from '../core/looks.js';
import { blank, colorsOf, filaments, filamentNames, PALETTES, GROUPS, ROLE_IDS } from '../core/design.js';
import { palette, oneColour } from '../core/palettes.js';
import { PAINTED, isTown, onOne, paintAs, paintedFor } from '../core/handmade.js';
import { timesWider } from '../core/tiles.js';
import { painting } from './hidden.js';

document.head.append(el('link', { rel: 'stylesheet', href: new URL('./looks.css', import.meta.url).href }));
/** Other words that lead to the black, white and grey colours in the search. */
const GREYS = id => id === 'grey' ? ' ' + tx('monochrome, gray, no colours') : '';
const FEW = 6, REST = 1200, KEEP = 60, LONG = 15000;      // looks to see at once; how many ms the hand rests before a map is built on the side; pictures that are kept; a computer that needs so many ms for one is left in peace for a minute

// ------------------------------------------------------------------ drawings
const box = (x0, y0, x1, y1) => `M${x0} ${y0}H${x1}V${y1}H${x0}Z`, disc = (r, y = 45) => `M60 ${y - r}a${r} ${r} 0 1 1 0 ${2 * r}a${r} ${r} 0 1 1 0-${2 * r}Z`, hexa = r => { const h = r * 0.866; return `M${60 - r} 45L${60 - r / 2} ${45 - h}H${60 + r / 2}L${60 + r} 45L${60 + r / 2} ${45 + h}H${60 - r / 2}Z`; };
/** The outline of a piece and of the land in it. */
const OUT = { hexagon: [hexa(46), hexa(37)], circle: [disc(41), disc(33)], square: [box(20, 5, 100, 85), box(24, 9, 96, 68)], poster: [box(29, 2, 91, 88), box(33, 6, 87, 60)] };
const p = (d, fill, more) => svg('path', { d, fill, ...more }), way = (d, stroke, w) => p(d, 'none', { stroke, 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }); let n = 0;
const land = c => [p('M0 0H120V90H0Z', c.low), p('M0 48 24 36 44 46 66 32 96 46 120 38V0H0Z', c.mid), p('M10 34 34 24 50 31 70 18 98 34 120 26V0H10Z', c.high), p('M24 22 40 13 52 20 68 9 90 24 104 16V0H24Z', c.peak), p('M10 58 30 50 46 56 42 72 24 82 8 74Z', c.forest), p('M78 50 98 44 112 60 88 66Z', c.forest2), p('M64 64c7-5 15-1 15 4s-9 8-16 5-4-6 1-9Z', c.water), way('M70 64c-3-8 4-10 1-19', c.stream, 1.8)];
/** A few streets with houses: the light walls look out below the roofs. */
const town = c => { const out = [p('M0 0H120V90H0Z', c.ground), way('M0 74C30 60 44 84 70 66S100 40 120 44', c.water, 7), p('M70 8h17v13H70Z', c.green), p('M22 60h16v12H22Z', c.green)]; for (const d of ['M0 27H120M0 52H78M44 0V60M66 0V62M92 0V48', 'M20 0V90']) out.push(way(d, c.road, 2.6)); for (let y = 0; y < 5; y++) for (let x = 0; x < 9; x++) { const k = (x * 7 + y * 5) % 4, X = 8 + x * 12.2, Y = 8 + y * 12.6; if (k === 3 || Y > 60 - X * 0.12 || X > 66 && X < 88 && Y < 22) continue; const w = 7 + k, h = 6 + (k + y) % 3; out.push(p(box(X, Y, X + w, Y + h + 2.4), c.wall), p(box(X, Y, X + w, Y + h), k === 1 ? c.flat : c.roof)); } return out; };
/** Darker, so that a piece of one single colour shows something as well. */
const shade = (hex, f) => '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * f).toString(16).padStart(2, '0')).join('');
/** A look as a drawing: its shape and its colours, with houses or with mountains, and a line for a run. */
function lookArt(l, built, run) {
  let c = palette(l.set.palette).colors; if (oneColour(c)) { const [a, b, e] = [0.96, 0.91, 0.84].map(f => shade(c.frame, f)); c = { ...c, ground: a, road: c.frame, roof: b, flat: b, wall: e, green: b, low: b, mid: a, peak: a, forest: e, forest2: e, water: e, stream: e, route: shade(c.frame, 0.76), accent: e }; }
  const [a, b] = OUT[l.set.shape || 'hexagon'], id = 'la' + ++n; return svg('svg', { viewBox: '0 0 120 90', 'aria-hidden': 'true' }, svg('clipPath', { id }, svg('path', { d: b })), p(a, c.frame), svg('g', { 'clip-path': `url(#${id})` }, built ? town(c) : land(c), run && way('M46 84c-5-10 12-10 8-21s-12-10-3-18 14-4 18-13 2-10 10-17', c.route, 3.4)), p(b, 'none', { stroke: c.accent, 'stroke-width': 1.6 }), ['square', 'poster'].includes(l.set.shape) && way(l.set.shape === 'poster' ? 'M38 69H66M38 78H82' : 'M40 77H80', c.label, 4));
}

// ------------------------------------------------------------------ pictures of the map itself
let hand = 0; for (const k of ['pointerdown', 'pointermove', 'wheel', 'keydown']) addEventListener(k, e => { if (k !== 'pointermove' || e.buttons) hand = performance.now(); }, { capture: true, passive: true });
/** Whether the map of this design is on the screen, so that it can be shown in other colours. Real 3D models may still be on their way. */
export const there = ({ ready, viewer, state }) => ready && viewer.land && state.there && !state.looking && !document.hidden && document.body.dataset.screen === 'edit' && !document.body.dataset.plan;
/** Whether the page has nothing better to do: a map on the side never holds up a map, a price or a turn of the 3D view. */
export const free = (app, rest = 0) => there(app) && !app.state.busy && !app.engine.busy && !app.engine.jobs.size && performance.now() - hand > rest;
/** The map on the screen in other colours. The picture stays as it is when the map changes. */
const recoloured = async (v, colors, w, h, how) => { const c = v.thumb(colors, w, h, how); await c.ready; v.small.live.delete(c); return c; };
/** A second view that nobody sees. With the big one the light on the map would blink at every small picture. */
let studio = null; const dark = () => studio ||= new Viewer(el('div'), { few: true });
/** Builds a map on the side and gives a picture of it for every plan of colours. */
async function built(app, design, plans, w, h) {
  dark(); const m = await app.engine.ask('other', { design, paintSize: 720, rough: design.size / 800 }), v = dark(), k = Math.min(2, devicePixelRatio || 1), inks = c => { const f = filaments(c, m.used, design.maxColors || 99); return Object.fromEntries(ROLE_IDS.map(r => [r, f.colorOf(r)])); };
  v.setColors(inks(plans[0])); v.facets = ['facets', 'steps'].includes(design.style); return Promise.all(v.lend(m.parts, () => { const cam = new T.PerspectiveCamera(v.cam.fov, w / h, 1, 6000), q = v.place('start', { size: [w, h], margin: null, spin: false, fill: 0.97 }); cam.up.set(0, 0, 1); cam.position.copy(q.pos); cam.lookAt(q.goal); v.lens(cam, q.dist); return plans.map(c => { v.setColors(inks(c)); return v.shoot(Math.round(w * k), Math.round(h * k), { camera: cam, n: 12 }); }); }));
}
/** What a small picture of a look shows of a design: neither its quality nor its back can be seen in it, and nobody paints it. */
const seen = d => { const b = blank(); return { ...d, detail: 'standard', tiles: b.tiles, join: b.join, keys: b.keys, back: 'plain', message: '', resin: b.resin, paint: b.paint }; }, place = d => JSON.stringify([d.route?.lines, d.area, d.zoom, d.turn]), form = d => JSON.stringify({ ...seen(d), palette: '', colors: {} });
/** What makes one small picture look different from another at first sight, and what the engine can use again for the next one: the outline, the frame and how the land is drawn. */
const cast = d => JSON.stringify([d.shape, d.size, d.frame.style, d.style, d.show, d.height]);

// ------------------------------------------------------------------ the strip
/** The ready looks for this map, the best first. */
export function looksBox(panel) {
  const { c, app } = panel, { store, state, viewer } = app, tiles = LOOKS.map(l => ({ l, id: l.id, art: el('span.look-pic') })), by = Object.fromEntries(tiles.map(t => [t.id, t])), W = 164, H = 123, kept = new Map(), failed = new Set();
  let all = false, worn = '', shown = [], row = '', of = '', changed = 0, timer, going = false, tired = 0, map = null, last = '', size = null;      // size: what the last look made of it, see rewear()
  const soon = ms => { clearTimeout(timer); timer = setTimeout(work, ms); }, width = d => (d.area?.width || 1) * timesWider(d), kind = d => { const f = store.first, k = width(d) / width(f); return state.kind && !d.route === !f.route && k > 0.4 && k < 2.5 ? state.kind : kindOf(d); };      // the page knows an island from a mountain, the design alone does not
  function arrange(d) {
    const k = kind(d), l = looksFor(k).map(q => q.id); worn = onOne(d) ? '' : lookOf(d, k); const at = l.indexOf(worn); if (!all && at >= FEW) l.splice(FEW - 1, 0, ...l.splice(at, 1)); shown = all || narrow.matches ? l : l.slice(0, FEW);
    if (map && another(map, d)) { of = ''; for (const t of tiles) t.key = t.place = ''; } map = d; const what = `${!!KINDS[k].built} ${!!d.route}`; if (what !== of) { of = what; for (const t of tiles) if (!t.place) t.art.replaceChildren(lookArt(t.l, KINDS[k].built, d.route)); }
    if (choice && l.join() !== row) { row = l.join(); choice.append(...l.map(id => by[id].e)); } more.hidden = narrow.matches || l.length <= FEW; more.textContent = all ? tx('Show fewer looks') : tx('All {n} looks', { n: l.length }); says.textContent = worn ? tx(by[worn].l.hint) + '.' : tx('Each one changes colours, letters and frame at once. What you wrote stays, and so does a shape you chose.'); changed = performance.now(); soon(300); return worn;
  }
  const more = el('button.link', { type: 'button', onclick: () => { all = !all; c.sync(); } }), says = el('p.hint'); let choice = null;
  choice = c.choice(tx('Ready looks'), { kind: 'looks', options: tiles.map(t => ({ id: t.id, label: tx(t.l.label), title: tx(t.l.hint), find: tx(t.l.hint), art: t.art })), get: arrange, set: (d, v) => { const r = rewear(d, by[v].l, kind(d), size); size = r.kept; Object.assign(d, r.design); if (onOne(d)) paintAs(d, ''); }, hide: o => !shown.includes(o.id) });
  for (const q of choice.items) by[q.o.id].e = q.e; const eye = new IntersectionObserver(l => { for (const e of l) by[e.target.dataset.look].near = e.isIntersecting; soon(60); }); for (const t of tiles) { t.art.dataset.look = t.id; eye.observe(t.art); } narrow.addEventListener('change', () => c.sync()); arrange(store.d);

  const show = (t, pic, key, at) => { t.key = key; t.place = at; t.art.replaceChildren(pic, ...(t.l.set.tour && !key ? [el('span.look-sign', icon('tower', 20))] : [])); }, keep = (key, pic) => { kept.set(key, pic); if (kept.size > KEEP) kept.delete(kept.keys().next().value); };
  /** One small step: the pictures that cost nothing, then at most one map on the side. */
  async function work() {
    const list = tiles.filter(t => t.near && shown.includes(t.id)); if (going || !list.length) return; if (performance.now() - changed < 250) return soon(250);
    const d = store.d, k = kind(d), whole = !state.busy, at = place(d) + (whole ? '' : '~'), grey = d.detail === 'resin', here = grey ? '' : form(d), quick = [], slow = new Map(), todo = [];      // the grey resin on the screen says nothing about a look in colour
    for (const t of list) { const want = seen(wear(d, t.l, k)), key = JSON.stringify(want); if (t.key === key) continue; const pic = kept.get(key); if (pic) show(t, pic, key, at); else todo.push({ t, key, f: form(want), cast: cast(want), want, colors: colorsOf(want) }); }
    if (!todo.length) return; if (!there(app)) return soon(150); going = true;      // whole: nothing is on its way any more
    try {
      for (const q of todo) if (q.f === here && whole) quick.push(q); else { if (q.t.place !== at && !grey) quick.push({ ...q, key: '' }); if (q.f !== here && !q.t.l.set.tour && performance.now() > tired && !failed.has(at + q.f)) (slow.get(q.f) || slow.set(q.f, []).get(q.f)).push(q); }      // the landmarks of a tourist map come from a slow server: nobody asks it for a small picture
      if (quick.length) { const pics = await Promise.all(quick.map(q => recoloured(viewer, q.colors, W, H))); if (store.d !== d) return; quick.forEach((q, i) => { show(q.t, pics[i], q.key, at); if (q.key) keep(q.key, pics[i]); }); }
      // first those with another outline than the map on the screen, and one after the other those that share it; new letters alone can wait
      const mine = cast(seen(d)), turn = ([q]) => (q.cast === mine ? 2 : 0) + (q.cast === last ? 0 : 1), next = [...slow.values()].sort((a, b) => turn(a) - turn(b))[0]; if (!next && whole) return performance.now() < tired ? soon(LONG * 4) : undefined; if (!next || !free(app, REST)) return soon(300);
      const t0 = performance.now(); try { const pics = await built(app, next[0].want, next.map(q => q.colors), W, H); if (performance.now() - t0 > LONG) tired = performance.now() + 60000; last = next[0].cast; next.forEach((q, i) => { keep(q.key, pics[i]); if (store.d === d) show(q.t, pics[i], q.key, at); }); } catch (e) { if (e.name !== 'AbortError') { failed.add(at + next[0].f); console.error(e); } } soon(80);
    } finally { going = false; if (store.d !== d) soon(300); }
  }
  panel.when(() => soon(120)); return c.group(tx('Ready looks'), choice, says, more, painting && byHand(panel));
}

/** The way to the paintings: three of them, as they come out on a map like this. */
function byHand({ c, app }) {
  const b = el('button.by-hand', { type: 'button', onclick: () => app.panel.show('paint') }, el('span', icon('brush', 24), el('span', el('b', tx('Or painted by hand')), el('small', tx('{n} ways, from first snow to golden lines', { n: Object.keys(PAINTED).length }))))); let was = null;
  c.follow(d => { const t = isTown(d); if (t === was) return; was = t; for (const i of b.querySelectorAll('img')) i.remove(); b.prepend(...paintedFor(d).slice(0, 3).map(id => el('img', { src: new URL(`../../assets/paint/${t ? 'town' : 'land'}-${id}.webp`, import.meta.url).href, alt: '', loading: 'lazy', decoding: 'async' }))); }); return b;
}

// ------------------------------------------------------------------ the palettes
/** All palettes, one group at a time, so that nobody scrolls through all of them. They show the map on the screen as soon as it is there. */
export function palettesBox({ c, app, news }) {
  const own = d => Object.keys(d.colors).length > 0 || onOne(d), bare = d => { if (!onOne(d)) return; if (PAINTED[d.paint.kind].on.includes('own')) d.paint.base = 'own'; else paintAs(d, ''); }, W = 100, TALL = { hexagon: 88, circle: 100, square: 100, poster: 126 }, groups = {}, items = [], last = {}; let was = '', going = false, timer;
  const soon = ms => { clearTimeout(timer); timer = setTimeout(work, ms); }, open = id => { for (const g in groups) { groups[g].box.open = groups[g].chip.checked = g === id; } soon(0); };
  for (const [id, name] of Object.entries(GROUPS)) {
    const tiles = c.choice(tx(name), { kind: 'tiles.pals', find: GREYS(id), options: PALETTES.filter(q => q.group === id).map(q => { const what = filamentNames([...new Set(Object.values(q.colors))]).map(filament).join(', '); return { id: q.id, label: tx(q.label), title: what, find: what, art: paletteArt(q.colors) }; }), get: d => own(d) ? '' : d.palette, set: (d, v) => { d.palette = v; d.colors = {}; bare(d); }, hide: (o, d) => palette(o.id).old && (own(d) || d.palette !== o.id) });
    const box = el('details.pals-of', { ontoggle: () => { if (box.open) open(id); } }, el('summary', tx(name)), tiles), chip = el('input', { type: 'radio', name: 'pals', value: id, onchange: () => { open(id); if (palette(app.store.d.palette).group !== id) app.store.change(d => { Object.assign(d, structuredClone(last[id]) || { palette: PALETTES.find(q => q.group === id && !q.old).id, colors: {} }); bare(d); }); } }); groups[id] = { box, chip }; items.push(...tiles.items);      // the search opens a closed group by itself
  }
  const chips = el('div.choice.chips.pals-chips', { role: 'radiogroup', 'aria-label': tx('Kinds of colours') }, Object.keys(groups).map(g => el('label.opt', groups[g].chip, el('span.t', el('b', tx(GROUPS[g]))))));
  c.follow(d => { last[palette(d.palette).group] = { palette: d.palette, colors: d.colors }; const now = own(d) ? '' : d.palette; if (now === was) return; was = now; open(palette(d.palette).group); });
  async function work() {
    const now = app.viewer?.shapes, list = items.filter(q => q.shapes !== now && q.e.getClientRects().length); if (going || !list.length || !near) return; if (!there(app)) return soon(400); going = true;
    try { const pics = await Promise.all(list.map(q => recoloured(app.viewer, palette(q.o.id).colors, W, TALL[app.store.d.shape], { cut: true, view: 'top' }))); if (app.viewer.shapes === now) list.forEach((q, i) => { q.shapes = now; q.e.querySelector('.art').replaceChildren(pics[i]); }); } finally { going = false; } soon(200);
  }
  let near = false; new IntersectionObserver(l => { near = l.at(-1).isIntersecting; soon(60); }, { rootMargin: '300px' }).observe(chips); news.push(() => soon(200)); return [chips, ...Object.values(groups).map(g => g.box)];
}
