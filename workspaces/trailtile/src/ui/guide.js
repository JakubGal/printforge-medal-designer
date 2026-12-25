// The video guide: a card on the start page, and a window with the film, its parts to jump to, and the same steps in words.
import { el, icon } from './dom.js';
import { tx, lang } from './lang.js';
import { GUIDE as FILMS } from './guide-data.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)'), upright = matchMedia('(max-width: 700px) and (orientation: portrait)');
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`, length = s => { const n = Math.round(s / 30) / 2; return s < 100 ? tx('{s} seconds', { s: Math.round(s / 10) * 10 }) : tx('{m} minutes', { n, m: String(n).replace('.5', '\u00bd') }); };
/** The films are made in every language of the page. */
const GUIDE = FILMS && (FILMS[lang] || FILMS.en);
export const hasGuide = !!GUIDE;
/** The part of the film about a tab of the settings. */
export const partOf = tab => ({ route: 'route', look: 'style', frame: 'frame', names: 'names', print: 'print' })[tab];
const film = (f, o) => { const v = el('video', { muted: true, playsInline: true, width: f.width, height: f.height, poster: f.poster, ...o }, f.files.map(([src, type]) => el('source', { src, type }))); v.muted = true; return v; };

/** The card on the start page. Its picture moves by itself, except for people who want no motion or who save data. */
export function guideCard() {
  if (!GUIDE) return null; const v = film(GUIDE.teaser, { loop: true, preload: 'none', tabIndex: -1, 'aria-hidden': 'true' }), go = on => { if (on && !calm.matches && !navigator.connection?.saveData) v.play().catch(() => {}); else v.pause(); };
  const card = el('button.guide-card', { type: 'button', onclick: () => guideBox() }, el('span.pic', v, el('i', icon('play', 24))), el('span.t', el('b', tx('How it works')), el('small', tx('Video, {length}', { length: length(GUIDE[upright.matches ? 'tall' : 'wide'].seconds) }))));
  new IntersectionObserver(e => go(e.at(-1).isIntersecting)).observe(card); calm.addEventListener('change', () => go(true)); return card;
}

/** The film in a window, from the beginning or from one part. */
export function guideBox(part) {
  if (!GUIDE || document.querySelector('dialog.guide')) return; const f = GUIDE[upright.matches ? 'tall' : 'wide'], v = film(f, { controls: true, preload: 'auto', 'aria-label': tx('Video guide. It has no sound; the steps are written below.') });
  const jump = id => { const to = f.at[id] ?? 0, set = () => { v.currentTime = to + 0.05; v.play().catch(() => {}); }; if (v.readyState) set(); else v.addEventListener('loadedmetadata', set, { once: true }); };
  const rows = GUIDE.parts.map(p => { const b = el('button', { type: 'button', onclick: () => jump(p.id) }, el('time', clock(f.at[p.id])), el('span', p.title)); return [p, b]; }), list = el('ol', rows.map(([, b]) => el('li', b)));
  let now = 0; const mark = () => { const t = v.currentTime + 0.1; now = 0; rows.forEach(([p], i) => { if (f.at[p.id] <= t) now = i; }); rows.forEach(([, b], i) => { if (i !== now) b.removeAttribute('aria-current'); else if (!b.hasAttribute('aria-current')) { b.setAttribute('aria-current', 'true'); const L = list.getBoundingClientRect(), R = b.getBoundingClientRect(); if (list.scrollHeight > list.clientHeight + 4 || list.scrollWidth > list.clientWidth + 4) list.scrollBy({ top: R.top - L.top - (L.height - R.height) / 2, left: R.left - L.left - (L.width - R.width) / 2, behavior: calm.matches ? 'auto' : 'smooth' }); } }); };
  const trouble = el('p.hint', { hidden: true }, tx('The video could not be loaded. The steps are written below.')); v.querySelector('source:last-child').addEventListener('error', () => { trouble.hidden = false; }); v.addEventListener('timeupdate', mark); v.addEventListener('seeking', mark);
  const words = el('details', el('summary', tx('The same in words'), icon('chevron', 18)), GUIDE.parts.filter(p => f.lines[p.id].length).map(p => [el('h3', p.title), el('p', f.lines[p.id].join(' '))]));
  const d = el('dialog.guide', { 'aria-label': tx('How it works'), onclose: () => { upright.removeEventListener('change', turn); document.removeEventListener('fullscreenchange', turn); v.pause(); v.replaceChildren(); v.removeAttribute('src'); v.load(); d.remove(); }, onclick: e => { if (e.target === d) d.close(); } }, el('div.guide-in', el('div.film', v), el('div.guide-side', el('header', el('h2', tx('How it works')), el('button.icon', { type: 'button', 'aria-label': tx('Close'), onclick: () => d.close() }, icon('close'))), trouble, list, words)));
  // a phone that is turned gets the other film, from the same part on; a film that fills the screen goes on, although the page has changed its shape
  const tall = upright.matches, turn = () => setTimeout(() => { if (!d.open || upright.matches === tall || document.fullscreenElement || v.webkitDisplayingFullscreen) return; const { id } = GUIDE.parts[now]; d.addEventListener('close', () => guideBox(id), { once: true }); d.close(); }, 250);
  upright.addEventListener('change', turn); document.addEventListener('fullscreenchange', turn); v.addEventListener('webkitendfullscreen', turn);
  d.classList.toggle('tall', tall); document.body.append(d); d.showModal(); v.focus({ preventScroll: true }); mark(); jump(part); return d;
}
