// The language of the page. Every text in src/ui is written in English inside tx(); a Slovak visitor gets the words of src/lang/sk.js.
// For another language, write a file like sk.js and add a line to LANGS.
import { speaker } from '../lang/words.js';
import { CONFIG } from '../../config.js';

export const LANGS = { en: 'English', sk: 'Slovensky' };
const KEY = 'trailtile.lang', url = new URL(location.href), asked = url.searchParams.get('lang'), kept = k => { try { return k && localStorage.getItem(k); } catch { return null; } };
const best = first => [first, kept(KEY), kept(CONFIG.partOf?.lang), ...(navigator.languages || [])].map(l => String(l).slice(0, 2).toLowerCase()).map(l => l === 'cs' ? 'sk' : l).find(l => Object.hasOwn(LANGS, l)) || 'en';
/** First what was chosen here (or with ?lang=sk in a link), then on the website that this one is a part of, then what the browser asks for. Slovak is closer to Czech readers than English. */
export const lang = best(asked);
/** Somebody has just asked for this language. */
export const chosen = Object.hasOwn(LANGS, asked || '');
if (chosen) { try { localStorage.setItem(KEY, asked); url.searchParams.delete('lang'); history.replaceState(history.state, '', url); } catch { /* nothing can be kept here, so the language stays in the address */ } }

const book = lang === 'en' ? null : await import(`../lang/${lang}.js`);
export const { tx, said, kind, filament, number } = speaker(book);
/** 1 523.5 in English, 1 523,5 in Slovak. */
export const num = (v, n = 0) => number(v.toLocaleString('en-US', { maximumFractionDigits: n, minimumFractionDigits: 0 }).replace(/,/g, '\u202f'));
/** A distance on the land: 62 m, 340 m, 1.2 km, 34 km, or 200 ft, 1.5 mi. */
export const far = (m, mi) => { const v = m / (mi ? 1609.344 : 1000), s = m * (mi ? 3.28084 : 1); return v < (mi ? 0.2 : 0.995) ? `${num(Math.round(s < 200 ? s : s / 10) * (s < 200 ? 1 : 10))} ${mi ? 'ft' : 'm'}` : `${num(v, v < 10 ? 1 : 0)} ${mi ? 'mi' : 'km'}`; };
/** Whether a new map writes 26,3 KM and 5. 4. 2026 on its frame. */
export const comma = !!book?.COMMA;
/** A text with links or bold words in it: rich('Heights: {a}', { a: link }) */
export const rich = (t, v) => tx(t).split(/\{(\w+)\}/).map((p, i) => i % 2 ? v[p] : p);

/** The language that the switch in the bar offers. A third language would need a menu there. */
export const other = Object.keys(LANGS).find(l => l !== lang);
/** Opens the page again in another language. `then` says what should be open there, such as "#d=...&tab=frame". */
export const speak = (to, then = '') => location.replace(`${location.pathname}?lang=${to}${then}`);
addEventListener('pageshow', e => { if (e.persisted && (kept(KEY) || kept(CONFIG.partOf?.lang)) && best() !== lang) location.reload(); });      // the browser's Back button may bring a page that was left in the other language

// the few texts that stand in index.html and style.css
document.body.dataset.drop = tx('Drop your run here');
if (book) {
  document.documentElement.lang = lang; document.title = tx(document.title); const about = document.querySelector('meta[name=description]'); about.content = tx(about.content);
  const skip = document.querySelector('.skip'); skip.textContent = tx(skip.textContent); for (const e of document.querySelectorAll('[aria-label]')) e.setAttribute('aria-label', tx(e.getAttribute('aria-label')));
}
