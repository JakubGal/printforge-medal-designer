// The video guide: a card on the start page, and a window with the film, its parts to jump to, and the same in words.
import { el, icon } from './dom.js';
import { tx, lang } from './lang.js';
import { GUIDE as FILMS } from './guide-data.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)'), upright = matchMedia('(max-width: 700px) and (orientation: portrait)'), phone = matchMedia('(max-width: 700px) and (orientation: portrait), (max-height: 500px)');
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const speaker = () => { const s = icon('play', 28); s.firstChild.setAttribute('d', 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4ZM15.5 9a4.2 4.2 0 0 1 0 6M18.2 6.3a8 8 0 0 1 0 11.4'); return s; };
/** The films are made in every language of the page. */
const GUIDE = FILMS && (FILMS[lang] || FILMS.en);
export const hasGuide = !!GUIDE;
/** The part of the film about a tab of the settings. */
export const partOf = tab => ({ route: 'file', look: 'look', frame: 'look', names: 'city', print: 'print' })[tab];
const shows = (v, f) => { v.width = f.width; v.height = f.height; v.poster = f.poster; v.replaceChildren(...f.files.map(([src, type]) => el('source', { src, type }))); return v; };

/** The card on the start page. Its picture moves by itself and is always silent; it stands still for people who want no motion or who save data. */
export function guideCard() {
  if (!GUIDE) return null; const v = shows(el('video', { muted: true, playsInline: true, loop: true, preload: 'none', tabIndex: -1, 'aria-hidden': 'true' }), GUIDE.teaser), go = on => { if (on && !calm.matches && !navigator.connection?.saveData) v.play().catch(() => {}); else v.pause(); };
  const s = Math.round(GUIDE[upright.matches ? 'tall' : 'wide'].seconds / 10) * 10, card = el('button.guide-card', { type: 'button', onclick: () => guideBox() }, el('span.pic', v, el('i', icon('play', 24))), el('span.t', el('b', tx('How it works')), el('small', tx('Video with sound, {length}', { length: tx('{s} seconds', { s }) }))));
  new IntersectionObserver(e => go(e.at(-1).isIntersecting)).observe(card); calm.addEventListener('change', () => go(true)); return card;
}

/** The big film. It is always the same element: so it keeps what the visitor chose for the sound, and an iPhone lets it play with sound again when the phone is turned. */
let big = null;
/** The film in a window, from the beginning or from one part. It plays at once, or stands still there. */
export function guideBox(part, still) {
  if (!GUIDE || document.querySelector('dialog.guide')) return; const f = GUIDE[upright.matches ? 'tall' : 'wide'], v = shows(big ||= el('video', { controls: true, playsInline: true, preload: 'auto', 'aria-label': tx('Video guide. The same is written below.') }), f); v.load();
  const gone = new AbortController(), on = (e, what, then, once) => e.addEventListener(what, then, { signal: gone.signal, once, passive: true });
  // a browser gives sound only after a click or a key: somebody who comes with the link #guide first sees the film without it, and this sign
  const ask = el('div.ask', { hidden: true }, el('button.sign', { type: 'button', onclick: () => { v.muted = false; v.volume ||= 1; const t = v.currentTime - from; if (t > 0 && t < 6) v.currentTime = from; play(); v.focus({ preventScroll: true }); } }, speaker(), el('span', tx('Sound on'))));
  const play = () => v.play().catch(e => { if (e.name !== 'NotAllowedError' || v.muted) return; v.muted = true; ask.hidden = false; ask.firstChild.focus({ preventScroll: true }); v.play().catch(() => {}); }); on(v, 'volumechange', () => { if (!v.muted && v.volume) ask.hidden = true; });
  let from = 0; const jump = (id, still) => { from = f.at[id] || 0; const set = () => { v.currentTime = from && from + 0.05; }; if (v.readyState) set(); else if (from) on(v, 'loadedmetadata', set, true); if (!still) play(); };
  // the list follows the film, but not under the hand of somebody who is just looking for a part in it
  let hand = 0; const rows = GUIDE.parts.map(p => { const b = el('button', { type: 'button', onclick: () => { hand = 0; jump(p.id); } }, el('time', clock(f.at[p.id])), el('span', p.title)); return [p, b]; }), list = el('ol', rows.map(([, b]) => el('li', b))); for (const e of ['pointerdown', 'wheel', 'keydown']) on(list, e, () => { hand = Date.now(); });
  let now = 0; const mark = () => { const t = v.currentTime + 0.1; now = 0; rows.forEach(([p], i) => { if (f.at[p.id] <= t) now = i; }); rows.forEach(([, b], i) => { if (i !== now) b.removeAttribute('aria-current'); else if (!b.hasAttribute('aria-current')) { b.setAttribute('aria-current', 'true'); if (Date.now() - hand < 6000) return; const L = list.getBoundingClientRect(), R = b.getBoundingClientRect(); if (list.scrollHeight > list.clientHeight + 4 || list.scrollWidth > list.clientWidth + 4) list.scrollBy({ top: R.top - L.top - (L.height - R.height) / 2, left: R.left - L.left - (L.width - R.width) / 2, behavior: calm.matches ? 'auto' : 'smooth' }); } }); }; on(v, 'timeupdate', mark); on(v, 'seeking', mark);
  const trouble = el('p.hint', { hidden: true }, tx('The video could not be loaded. The steps are written below.')); v.lastChild.addEventListener('error', () => { trouble.hidden = false; });
  const words = el('section', el('h3', tx('The same in words')), GUIDE.parts.filter(p => f.lines[p.id].length).map(p => el('p', f.lines[p.id].join(' '))));
  const d = el('dialog.guide', { 'aria-label': tx('How it works'), style: { '--shape': f.width / f.height }, onclose: () => { gone.abort(); v.pause(); if (!ask.hidden) v.muted = false; v.replaceChildren(); v.load(); d.remove(); }, onclick: e => { if (e.target === d) d.close(); } }, el('div.guide-in', el('div.film', v, ask), el('div.guide-side', el('header', el('h2', tx('How it works')), el('button.icon', { type: 'button', 'aria-label': tx('Close'), onclick: () => d.close() }, icon('close'))), trouble, list, words)));
  // a phone that is turned gets the other film, from the same part on (after the end from the beginning), and what stood still stands still; a film that fills the screen goes on, although the page has changed its shape
  const tall = upright.matches, turn = () => setTimeout(() => { if (!d.open || upright.matches === tall || document.fullscreenElement || v.webkitDisplayingFullscreen) return; const { id } = GUIDE.parts[v.ended ? 0 : now], still = v.paused; d.addEventListener('close', () => guideBox(id, still), { once: true }); d.close(); }, 250);
  on(upright, 'change', turn); on(document, 'fullscreenchange', turn); on(v, 'webkitendfullscreen', turn);
  const small = () => d.classList.toggle('phone', phone.matches); small(); on(phone, 'change', small);
  document.body.append(d); d.showModal(); v.focus({ preventScroll: true }); mark(); jump(part, still); return d;
}
