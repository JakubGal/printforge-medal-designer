// A field that finds places, with its list: on the map, and where somebody looks for a single building.
import { el, icon, debounce } from './dom.js';
import { tx, kind, lang } from './lang.js';
import { searchPlace, lookUp, named, theOne, WIDE } from '../core/data.js';

/** extra(text): a promise of more things to offer above the places, {name, detail, pick}; near(): where to look first, [lon, lat] or null; first(place): such places go to the top; pick(place): somebody chose one; sorry: said when nothing answers. Returns {box, q, hits, stop}. */
export function searchField({ placeholder, label, near = () => null, first = () => false, pick, sorry, extra }) {
  let ask, listed = ''; const hits = el('div.hits'), look = debounce(() => search(), 260);
  const q = el('input', { type: 'search', placeholder, 'aria-label': label, autocomplete: 'off', spellcheck: false, oninput: () => look(), onkeydown: e => { if (e.key !== 'Enter') return; e.preventDefault(); const top = hits.querySelector('button:not(.extra)'); if (top && listed === q.value.trim()) top.click(); else search(true); } });
  /** While typing, only the quick search is asked. Enter, or the button that comes when it does not know the name, asks the second one too, and goes straight to the only place with that name, or to the only one that was found. */
  async function search(all = false) {
    const t = q.value.trim(); ask?.abort(); if (t.length < 2) { hits.replaceChildren(); return; } ask = new AbortController(); const { signal } = ask;
    const more = () => el('button', { type: 'button', onclick: () => search(true) }, el('b', tx('Search for \u201c{t}\u201d', { t })), el('small', tx('in OpenStreetMap')));
    let ready = [], again = () => hits.replaceChildren(...ready); extra?.(t).then(l => { if (!l.length || signal.aborted || q.value.trim() !== t) return; ready = l.map(o => el('button.extra', { type: 'button', onclick: () => o.pick() }, icon('star', 20), el('span', el('b', o.name), el('small', o.detail)))); again(); }).catch(() => {});
    const show = (r, ...last) => { if (q.value.trim() !== t) return; listed = t; again = () => show(r, ...last); const twin = p => r.some(o => o !== p && o.name === p.name && o.detail === p.detail); hits.replaceChildren(...ready, ...r.slice().sort((a, b) => first(b) - first(a)).map(p => el('button', { type: 'button', onclick: () => pick(p) }, el('b', p.name), el('small', WIDE.test(p.kind) || twin(p) ? [kind(p.kind), p.detail].filter(Boolean).join(', ') : p.detail || kind(p.kind) || ''))), ...last); };
    try { const o = { near: near(), limit: 6, signal, lang }; if (all) hits.replaceChildren(el('p', tx('Searching'))); const r = await (all ? lookUp(t, { ...o, all }) : searchPlace(t, { ...o, slow: own => show(own, more()) })), one = all && !signal.aborted && q.value.trim() === t ? theOne(t, r) : null; if (one) { hits.replaceChildren(); pick(one); return; } show(r, ...(all ? r.length ? [] : [el('p', tx('Nothing found. Try another spelling.'))] : named(t, r, true) && !r.every(p => p.local) ? [] : [more()])); }
    catch (e) { if (e.name !== 'AbortError' && q.value.trim() === t) listed = t, hits.replaceChildren(all ? el('p', sorry) : more()); }
  }
  return { box: el('div.search', icon('search', 20), q, hits), q, hits, stop: () => { look.stop(); ask?.abort(); hits.replaceChildren(); } };
}
