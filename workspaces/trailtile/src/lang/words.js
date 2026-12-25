// Finds the words of another language for the English texts of the site. The page, the worker and the tests use it.
// `book` is a file such as sk.js, or null for English. It holds
//   WORDS  {English text: text}. {name} stands for a value. A list of three is for 1, for 2 to 4 and for every other number `n`.
//          "Get it#step" is the English text "Get it" with another meaning than the plain one.
//   SAID   {sentence that the engine has already finished, with {...} where its values stand: sentence}
//   KINDS  {word of the map data, such as "bus stop": word}
//   COMMA  true where people write 26,3 instead of 26.3
//   tidy   last touches for a finished text, such as spaces where a line must not break
const fill = (t, v) => v ? t.replace(/\{(\w+)\}/g, (all, k) => v[k] ?? all) : t;
const pick = (t, n) => Array.isArray(t) ? t[n === 1 ? 0 : n > 1 && n < 5 ? 1 : 2] : t;
const plain = t => t.replace(/#\w+$/, '');
const patterns = said => Object.entries(said).map(([k, v]) => [new RegExp(`^${k.split(/\{\w+\}/).map(p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(.+?)')}$`, 's'), [...k.matchAll(/\{(\w+)\}/g)].map(m => m[1]), v]);

export function speaker(book) {
  if (!book) return { tx: (t, v) => fill(plain(t), v), said: t => t, kind: t => t, filament: t => t, number: t => String(t) };
  const { WORDS, SAID, KINDS, COMMA, tidy = t => t } = book, forms = patterns(SAID), number = t => COMMA ? String(t).replace('.', ',') : String(t);
  /** The words for an English text. A text without a translation stays English, and the console says so. */
  const tx = (t, v) => { if (Object.hasOwn(WORDS, t)) return tidy(fill(pick(WORDS[t], v?.n), v)); console.warn(`No translation for: ${t}`); return fill(plain(t), v); };
  /** The same for a finished sentence of the engine, such as an error message. */
  const said = t => {
    if (!t) return t; if (Object.hasOwn(WORDS, t)) return tx(t);
    for (const [re, names, to] of forms) { const m = re.exec(t); if (m) { const v = Object.fromEntries(names.map((n, i) => [n, /^\d+\.\d+$/.test(m[i + 1]) ? number(m[i + 1]) : m[i + 1]])); return tidy(fill(pick(to, +v.n), v)); } } return t;
  };
  /** The map data has hundreds of kinds of places. One without a word of its own is just a place. */
  const kind = t => t && (KINDS[t.replace(/_/g, ' ')] || KINDS.place);
  /** "Dark ocean blue 2" is put together by the engine (see filamentNames), so its parts are translated one by one. */
  const filament = t => { const [, name, n = ''] = /^(.*?)( \d+)?$/.exec(t || ''), m = /^(Light|Dark) (.)(.*)$/.exec(name); if (!name) return ''; if (Object.hasOwn(WORDS, name) || !m) return tx(name) + n; const c = tx(m[2].toUpperCase() + m[3]); return tx(`${m[1]} {colour}`, { colour: c[0].toLowerCase() + c.slice(1) }) + n; };
  return { tx, said, kind, filament, number };
}
