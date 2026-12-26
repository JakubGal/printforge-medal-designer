// Which run? The list of a ZIP file that holds many of them, the newest first. Only the rows in sight are read, because there can be thousands.
import { el, svg, icon } from './dom.js';
import { tx, num, lang } from './lang.js';
import { fmtTime } from '../core/route.js';

const say = o => { const f = new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : lang, { timeZone: 'UTC', ...o }); return iso => f.format(new Date(`${iso}T12:00Z`)); }, day = say({ weekday: 'short', day: 'numeric', month: 'short' }), full = say({ weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }), month = say({ month: 'long', year: 'numeric' });
const clock = t => ({ date: t.slice(0, 10), time: t.slice(11) });

/** Shows the runs (runsFrom in core/open.js says what an entry is) and gives back the chosen ones, or null when the window was closed. miles: for people who measure in them. */
export const pickRun = (list, { miles = false } = {}) => new Promise(done => {
  const far = km => miles ? `${num(km / 1.609344, 1)} mi` : `${num(km, 1)} km`, rows = new Map(), sight = new Set(), marked = new Set(); let several = false, busy = 0, answer = null;
  const close = v => { answer = v; box.close(); }, count = () => { const n = marked.size; ok.disabled = !n; ok.textContent = n < 2 ? tx('Open this run') : tx('Open {n} runs', { n }); };
  const choose = q => { if (!several) { close([q]); return; } const on = !marked.has(q); if (on) marked.add(q); else marked.delete(q); rows.get(q).setAttribute('aria-pressed', on); count(); };
  const when = (q, d = q) => d.date ? `${(q.date ? day : full)(d.date).replace(/ /g, '\u00a0')}${d.time ? `, ${d.time.replace(/^0/, '')}` : ''}` : q.name;      // under the name of a month, the year is known

  const row = q => {
    const b = el('button', { type: 'button', onclick: () => choose(q) }, el('span.shape'), el('span.what', el('b', when(q)), el('small', '\u2026')), el('span.far')); rows.set(q, b); b.run = q; return el('li', b);
  };
  /** What the file itself says, written into its row. */
  const show = (q, r) => {
    const b = rows.get(q), own = !q.date && r.start ? clock(r.start) : q, name = r.title || (own.date && own !== q ? q.name : ''); b.querySelector('b').textContent = when(q, own); b.querySelector('small').textContent = [r.seconds && fmtTime(r.seconds), name].filter(Boolean).join(' \u00b7 ') || tx('no time in this file');
    b.querySelector('.far').textContent = far(r.km); b.querySelector('.shape').replaceChildren(svg('svg', { viewBox: '-4 -4 48 48', 'aria-hidden': 'true' }, svg('path', { d: r.shape })));
  };
  const read = async () => {
    if (busy > 1) return; const q = [...sight].find(v => !v.seen); if (!q) return; q.seen = true; busy++;
    try { show(q, await q.look()); } catch { const b = rows.get(q); b.disabled = true; b.querySelector('small').textContent = tx('no route in this file'); marked.delete(q); count(); }
    busy--; setTimeout(read);      // a breath for the page between two files
  };

  const groups = []; for (const q of list) { const k = q.date.slice(0, 7); if (groups.at(-1)?.k !== k) groups.push({ k, of: [] }); groups.at(-1).of.push(q); }
  const parts = groups.map(g => el('section', g.k && el('h3', month(`${g.k}-15`)), el('ul', g.of.map(row)))), years = [...new Set(groups.map(g => g.k.slice(0, 4)).filter(Boolean))], ok = el('button.sign', { type: 'button', hidden: true, onclick: () => close(list.filter(q => marked.has(q))) });
  const more = el('button.btn', { type: 'button', 'aria-pressed': 'false', onclick: () => { several = !several; marked.clear(); for (const b of rows.values()) if (several) b.setAttribute('aria-pressed', 'false'); else b.removeAttribute('aria-pressed'); box.classList.toggle('several', several); more.setAttribute('aria-pressed', several); ok.hidden = !several; count(); } }, tx('Choose several'));
  const body = el('div.runs-body', parts), box = el('dialog.box.runs-box', { 'aria-label': tx('Which run?'), onclose: () => { eye.disconnect(); sight.clear(); box.remove(); done(answer); }, onclick: e => { if (e.target === box) box.close(); } },
    el('header', el('h2', { tabIndex: -1 }, tx('Which run?')), el('small', tx('{n} runs, the newest first', { n: list.length })), el('button.icon', { type: 'button', 'aria-label': tx('Close'), onclick: () => box.close() }, icon('close')),
      years.length > 1 && list.length > 30 && el('nav', { 'aria-label': tx('Years') }, years.map(y => el('button', { type: 'button', onclick: () => parts[groups.findIndex(g => g.k.startsWith(y))].scrollIntoView() }, y)))), body, el('footer', more, ok));
  const eye = new IntersectionObserver(l => { for (const e of l) { const q = e.target.run; if (e.isIntersecting) sight.add(q); else sight.delete(q); } read(); read(); }, { root: body, rootMargin: '120px 0px' });
  document.body.append(box); box.showModal(); box.querySelector('h2').focus(); count(); for (const b of rows.values()) eye.observe(b);
});
