// Ready maps: the runs, hikes, walks, long trails and buildings that people of a country love most, finished to the last detail. Only the name, the time and the date are missing.
// Every country has assets/ready/<land>.json with what stands on the cards, <land>-maps.json with the designs, and a folder with the pictures. They are loaded when somebody comes near.
import { el, svg, icon, toast } from './dom.js';
import { tx, lang, num, number } from './lang.js';
import { cost } from '../core/estimate.js';
import { kmText } from '../core/route.js';
import { drawFlag, FLAG_INK } from '../core/flags.js';
import { LANDS } from './lands.js';
import { whereFrom, chooseLand, chosenLand, matching } from './country.js';
import { money, runValues, WRITE } from './parts.js';
import { findRun } from './findrun.js';
import { CONFIG } from '../../config.js';

/** The name of every country and the heading of its maps. */
const SAY = { sk: [tx('Slovakia'), tx('Loved in Slovakia')], cz: [tx('Czechia'), tx('Loved in Czechia')], pl: [tx('Poland'), tx('Loved in Poland')], hu: [tx('Hungary'), tx('Loved in Hungary')], at: [tx('Austria'), tx('Loved in Austria')], de: [tx('Germany'), tx('Loved in Germany')], world: [tx('Whole world'), tx('Famous around the world')] };
const KINDS = [['race', tx('Runs')], ['hike', tx('Hikes')], ['walk', tx('Easy walks')], ['long', tx('Long trails')], ['building', tx('Buildings#ready')]];
const FIRST = 12, own = lang === 'sk' ? 1 : 0, home = CONFIG.site && new URL('assets/ready/', CONFIG.site.replace(/\/?$/, '/')).href; let from = new URL('../../assets/ready/', import.meta.url).href;
/** A list of ready maps. The copy of the page that comes with the Claude server has none, so it gets them, and their pictures, from the public site. */
async function grab(f) { const r = await fetch(from + f).catch(() => null); if (r?.ok) return r.json(); if (!home || from === home) throw new Error(f); const q = await fetch(home + f); if (!q.ok) throw new Error(f); from = home; return q.json(); }
const files = new Map(), load = f => { if (!files.has(f)) { const p = grab(f); files.set(f, p); p.catch(() => files.delete(f)); } return files.get(f); };
/** The maps of a country as the cards show them, the best known first: {id, kind, title, name, place, note, km, up, hours, grams, colours, land}. */
export const listed = async land => (await load(`${land}.json`)).map(([id, kind, title, names, places, notes, km, up, hours, grams, colours]) => ({ id, kind, title, name: names[own] || names[0], place: places[own] || places[0], note: notes[own] || notes[0], km, up, hours, grams, colours, land }));
export const landOf = id => LANDS[id.split('-')[0]] ? id.split('-')[0] : 'world';
/** One ready map with its design: {...card, code}. Null when there is none of this name (any more); without a connection it throws. */
export async function readyMap(id) { const land = landOf(id), [l, maps] = await Promise.all([listed(land), load(`${land}-maps.json`)]), t = l.find(q => q.id === id); return t && maps[id] ? { ...t, code: maps[id] } : null; }
export const priceOf = t => cost(t, CONFIG);
/** What stands under the name of a map: 21 km, 1 350 m up. */
export const far = t => t.km ? [`${number(kmText(t.km))} km`, t.up >= 30 && `\u2191\u202f${num(t.up)} m`].filter(Boolean).join('  \u00b7  ') : '';
export const pictureOf = t => `${from}${t.land}/${t.id}.webp`;

const flag = code => { if (code === 'world') return icon('globe', 20); const { w, layers } = drawFlag(code.toUpperCase(), 14, 1.1); return svg('svg', { class: 'flag', viewBox: `0 0 ${w} 14`, width: w * 1.25, height: 17.5, 'aria-hidden': 'true' }, svg('g', { transform: 'matrix(1 0 0 -1 0 14)' }, layers.map(([ink, rings]) => svg('path', { d: rings.map(r => 'M' + r.map(p => p.map(v => +v.toFixed(2)).join(' ')).join('L') + 'Z').join(''), fill: FLAG_INK[ink], 'fill-rule': 'evenodd' })))); };

const card = (app, t) => el('a.ready-card', { href: `#ready=${t.id}`, title: t.note, onpointerenter: () => { load(`${t.land}-maps.json`).catch(() => {}); }, onclick: e => { if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return; e.preventDefault(); app.openReady(t.id); } },
  el('img', { src: pictureOf(t), alt: '', width: 480, height: 360, loading: 'lazy', decoding: 'async' }), el('b', t.name), el('span.where', t.place), el('span.data', el('span', far(t) || tx('3D model')), el('b', money(priceOf(t)))));

/** The part of the start page with the ready maps. */
export function readyShelf(app) {
  let land = '', kind = '', all = false, list = [], touched = false;
  const title = el('h2', { id: 'ready-title' }, tx('Ready maps')), lands = el('div.lands', { role: 'group', 'aria-label': tx('Country') }), kinds = el('div.kinds', { role: 'group', 'aria-label': tx('Kind of map') }), grid = el('div.ready-grid'), more = el('button.btn', { type: 'button', hidden: true, onclick: () => { all = true; draw(); } }), other = el('button.link', { type: 'button', onclick: () => app.toSearch?.() }, tx('Yours is not here? Type any place or put in your own run'));
  const box = el('section.shelf.ready', { id: 'ready', 'aria-labelledby': 'ready-title' }, el('div.ready-head', el('div', title, el('p', tx('Finished maps of famous runs, hikes and buildings. Open one, write your name and time, and it is ready to order.'))), lands), kinds, grid, el('p.ready-foot', more, other), el('p.hint.ready-free', tx('All maps here are independent products, not connected with or approved by any organiser or owner.')));
  const chip = (text, n, on, f) => el('button.chip', { type: 'button', 'aria-pressed': String(on), onclick: f }, text, n === undefined ? '' : el('small', num(n)));
  for (const l of Object.keys(LANDS)) lands.append(el('button.chip.land', { type: 'button', 'data-land': l, onclick: () => { touched = true; chooseLand(l); show(l); } }, flag(l), SAY[l][0]));
  function draw() {
    const l = kind ? list.filter(t => t.kind === kind) : list, some = all || l.length <= FIRST + 3 ? l : l.slice(0, FIRST);
    kinds.replaceChildren(chip(tx('All#maps'), list.length, !kind, () => { kind = ''; draw(); }), ...KINDS.filter(([k]) => list.some(t => t.kind === k)).map(([k, name]) => chip(name, list.filter(t => t.kind === k).length, kind === k, () => { kind = k; draw(); })));
    grid.replaceChildren(...some.map(t => card(app, t))); more.hidden = some.length === l.length; more.textContent = tx('Show all {n}', { n: num(l.length) });
  }
  async function show(l) {
    for (const b of lands.children) { const on = b.dataset.land === l; b.setAttribute('aria-pressed', String(on)); b.title = on && !touched && !chosenLand() ? tx('Shown first because you seem to be here') : ''; } const was = land; land = l; title.textContent = SAY[l][1];
    try { const got = await listed(l); if (land !== l) return; list = got; if (!list.some(t => t.kind === kind)) kind = ''; all = false; draw(); app.readyHere?.(l, list); }
    catch { if (land !== l) return; land = was; if (!list.length) grid.replaceChildren(el('p.hint', tx('The ready maps did not load. Check your connection and reload the page.'))); else toast(tx('The ready maps did not load. Check your connection and reload the page.'), { bad: true }); }
  }
  // the country is asked for once, before anything is drawn, so that nothing jumps; whoever has clicked meanwhile keeps the choice
  const start = whereFrom().then(l => { if (!touched) return show(l); });
  return { box, start, show: l => { touched = true; return show(LANDS[l] ? l : 'world'); }, land: () => land, kind: k => { kind = k; draw(); } };
}

// ------------------------------------------------------------------ found by name
/** Ready maps for what somebody types into the search, at most three: {id, name}. here: the country on the page. */
export const readyFor = async (q, here) => matching(await load('names.json').catch(() => []), q, here).slice(0, 3).map(o => ({ id: o.id, name: o.names[own] || o.names[0] }));

// ------------------------------------------------------------------ the first part of the settings of a ready map
// The name of a race belongs to its organiser, so a ready map is named after its town and its way. Whoever ran there writes on the own piece what they like.
const RACE = tx('This is an independent product, not connected with or approved by the organiser of any race. What stands on the frame is up to you: your race, your name, your time.');
/** All that is missing on a ready map, in one place: the name on the frame, whose it is, the time and the date, or the own recording. Everything else can be changed too, one click away. */
export function readyRoom(p) {
  const { c, app } = p, { store } = app, now = () => app.readyOf(), says = el('p.says'), right = el('p.hint', RACE), title = WRITE.title(c, 'ready-name');
  const who = c.text(tx('Your name'), { get: d => d.subtitle, set: (d, v) => { d.subtitle = v; }, placeholder: tx('Jane Newman'), max: 80, key: 'subtitle', id: 'ready-who' }), line = WRITE.subtitle(c, 'ready-line'), when = runValues(p, 'ready-', () => ['time', 'date']);
  const own = el('div.own-run', el('button.btn', { type: 'button', onclick: () => app.chooseFile() }, icon('upload', 20), el('span', tx('Put in my own recording'))), el('button.link', { type: 'button', onclick: () => findRun(app) }, tx('Where do I find it?')));
  const row = (ico, text, small, f) => el('button', { type: 'button', onclick: f }, icon(ico, 22), el('span', el('b', text), el('small', small)), icon('right', 18));
  const rows = el('div.rows', row('look', tx('Another look'), tx('wood, granite, gold, white'), () => app.show('style')), row('drop', tx('Other colours'), tx('ready palettes, or your own'), () => app.show('colours')), row('hexa', tx('Another size or shape'), tx('hexagon, circle, square, poster'), () => app.show('shape')), row('gift', tx('A message on the back'), tx('for a present'), () => app.show('back', 'message-field')));
  const years = el('button.link', { type: 'button', onclick: () => app.show('text', 'runs') }, tx('More than once? Every year fits on one map'));
  c.follow(d => { const t = now(); if (!t) return; says.textContent = [t.place, t.note].filter(Boolean).join(' \u00b7 '); right.hidden = t.kind !== 'race'; when.hidden = own.hidden = years.hidden = who.hidden = !d.route; line.hidden = !!d.route; });
  return [says, title, who, line, when, years, own, c.group(tx('Change whatever you like'), rows), right];
}
