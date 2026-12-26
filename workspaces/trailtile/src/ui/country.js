// Which country somebody visits the page from, to show the maps that people there like most. Nobody is asked for a position, and no other service is needed for it:
// the server that sends the map tiles also says from which country it was called. While it does not answer, the clock and the languages of the browser are a good guess.
import { plain } from '../core/find.js';
import { LANDS } from './lands.js';

const KEY = 'trailtile.land', ASK = 'https://tiles.openfreemap.org/cdn-cgi/trace';
/** The list for a country code; every country without a list of its own gets the one of the whole world. */
export const listOf = code => { const c = String(code || '').toLowerCase(); return LANDS[c] ? c : 'world'; };
const ZONES = { 'Europe/Bratislava': 'sk', 'Europe/Prague': 'cz', 'Europe/Warsaw': 'pl', 'Europe/Budapest': 'hu', 'Europe/Vienna': 'at', 'Europe/Berlin': 'de', 'Europe/Busingen': 'de' }, TONGUES = { sk: 'sk', cs: 'cz', pl: 'pl', hu: 'hu' };
/** What the browser itself knows. Windows has one clock for Bratislava, Prague and Budapest, so between them the languages decide. */
export function guessLand() {
  let zone = ''; try { zone = ZONES[Intl.DateTimeFormat().resolvedOptions().timeZone] || ''; } catch { /* no clock, only languages */ }
  const spoken = (navigator.languages || [navigator.language || '']).map(l => /-(AT|DE)$/i.exec(l)?.[1].toLowerCase() || TONGUES[l.slice(0, 2).toLowerCase()]).filter(Boolean);
  if (['sk', 'cz', 'hu'].includes(zone)) return listOf(spoken.find(l => ['sk', 'cz', 'hu'].includes(l)) || zone); return listOf(zone || spoken[0]);
}
/** The country that somebody chose by hand, '' for none. */
export const chosenLand = () => { try { const l = localStorage.getItem(KEY); return l && LANDS[l] ? l : ''; } catch { return ''; } };
export const chooseLand = l => { try { localStorage.setItem(KEY, l); } catch { /* only for this visit */ } };
/** The list to show first: chosen by hand, else where the visitor is, else the guess. It never takes longer than `wait` ms. */
export async function whereFrom(wait = 1500) {
  const own = chosenLand(); if (own) return own;
  try { const r = await fetch(ASK, { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(wait) }), code = /^loc=([A-Z]{2})$/m.exec(await r.text())?.[1]; if (code && !/^(XX|T1)$/.test(code)) return listOf(code); } catch { /* the guess has to do */ }
  return guessLand();
}

/** The ready maps that fit what somebody types, the best first: {id, names}. list: assets/ready/names.json. A map of the own country goes before one from abroad that fits a little better. */
export function matching(list, q, here = '') {
  const t = plain(q), words = t.split(' '), fits = s => s.some(n => n.startsWith(t)) ? 0 : s.some(n => (' ' + n).includes(' ' + t)) ? 1 : words.every(w => s.some(n => (' ' + n).includes(' ' + w))) ? 2 : 9; if (t.length < 3) return [];
  return list.map(([id, ...names]) => ({ id, names, hit: fits(names.map(plain)) })).filter(o => o.hit < 9).sort((a, b) => a.hit - b.hit + 1.5 * (b.id.startsWith(here + '-') - a.id.startsWith(here + '-')));
}
