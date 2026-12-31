// The way to the walks: the window behind "How it works", the button on every example, links such as #guide=ultra, and the offer for newcomers. The walks themselves (tours.js) are loaded when somebody starts one.
import { el, icon, toast } from './dom.js';
import { tx, comma } from './lang.js';
import { appNames } from './findrun.js';
import { painting } from './hidden.js';

let styled = null;
/** Loads the look of the walks and of their window. */
export const dress = () => styled ||= new Promise(ok => document.head.append(el('link', { rel: 'stylesheet', href: new URL('./tour.css', import.meta.url).href, onload: ok, onerror: ok })));
/** Which kinds of maps a walk goes on with when one of them is open. null: with any map. */
export const FITS = { city: ['cityrun'], ultra: ['ultra', 'trail'], building: ['building'], town: ['town', 'village', 'city'], paint: null, tiles: null, around: null };
/** What people come for: the walk, its name, what they get, and how many minutes it takes. */
const WISHES = [
  ['city', tx('A run in the city'), tx('From the file of your watch to a map with houses and landmarks'), 2],
  ['ultra', tx('An ultra in the mountains'), tx('Steep peaks, the official climb, and as big as you like'), 2],
  ['building', tx('One building'), tx('A castle, a church or your own house, to stand on a desk'), 2],
  ['town', tx('A home town, as a present'), tx('With the house marked and a message on the back'), 2],
  ['paint', tx('Painted by hand'), tx('Twelve ways to paint your map, or take the brush yourself'), 2],
  ['tiles', tx('One picture of several tiles'), tx('As wide as your sofa, joined at the back'), 1],
  ['around', tx('A look around the editor'), tx('The five things that everybody needs'), 1],
].filter(([id]) => painting || id !== 'paint');

/** Starts a walk: one of these, or the id of an example. Any other name leads to the window with all of them. */
export async function startWalk(app, id) {
  if (id === 'paint' && !painting) id = ''; try { const { walk } = await import('./tours.js'), w = await walk(app, id); if (!w) guideBox(app); return w; } catch (e) { console.error(e); toast(tx('This could not be opened. Reload the page and try again.'), { bad: true }); return null; }
}
/** The small button below the card of an example. */
export const howMade = (app, e) => el('button.link.how', { type: 'button', 'aria-label': tx('How \u201c{title}\u201d was made', { title: tx(e.title) }), onclick: () => startWalk(app, e.id) }, tx('How it was made'));

/** What would you like to make? part: the part of the settings that is open. */
export async function guideBox(app, part = '') {
  await dress(); if (document.querySelector('dialog.wishes')) return; app.walk?.stop('left'); const edit = document.body.dataset.screen === 'edit', fit = !edit ? '' : ['paint', 'tiles'].includes(part) ? part : Object.keys(FITS).find(k => FITS[k]?.includes(app.state.kind)), go = f => { d.close(); f(); };
  const card = ([id, title, says, min]) => el('button.wish', { type: 'button', onclick: () => go(() => startWalk(app, id)) }, el('span.wish-pic', el('img', { src: `assets/walks/${id}${comma ? '-comma' : ''}.webp`, alt: '', width: 480, height: 320, decoding: 'async' }), el('i', tx('{n} min', { n: min }))), el('b', title), el('small', edit && (id === fit || !FITS[id]) ? tx('With the map that is open') : says));
  const d = el('dialog.box.wishes', { 'aria-label': tx('What would you like to make?'), onclose: () => d.remove(), onclick: e => { if (e.target === d) d.close(); } }, el('div.box-in',
    el('header', el('h2', tx('What would you like to make?')), el('button.icon', { type: 'button', 'aria-label': tx('Close'), title: tx('Close'), onclick: () => d.close() }, icon('close'))),
    el('p', tx('Choose one and go through it step by step, in the app itself. You press the buttons, or let it be done for you.')),
    el('div.wish-list', [...WISHES].sort((a, b) => (b[0] === fit) - (a[0] === fit)).map(card)),
    el('section.wish-apps', { onclick: e => { if (e.target.closest('button')) d.close(); } }, el('h3', tx('Get my run out of my app')), appNames(app)),
    el('button.link', { type: 'button', onclick: () => go(() => { if (!edit) document.querySelector('.examples')?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }) }, tx('Or look around by yourself'))));
  document.body.append(d); d.showModal();
}

const SEEN = 'trailtile.shown';
/** The offer in the first hint of the editor, once for everybody. */
export function newcomer(app) {
  if (app.walk) return ''; try { if (localStorage.getItem(SEEN)) return ''; localStorage.setItem(SEEN, '1'); } catch { return ''; }
  return el('button', { type: 'button', onclick: () => startWalk(app, 'around') }, tx('Show me around'));
}
