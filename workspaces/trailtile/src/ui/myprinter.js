// What somebody has at home: the printer, its nozzles and the filaments. It is said once, right where it is needed, and kept in this browser. Then every map can be made to fit.
import { el, icon, toast, undoable, Tap } from './dom.js';
import { tx, num, filament } from './lang.js';
import { Controls } from './controls.js';
import { DETAIL, FILAMENTS, filamentName, looks, spoolOf } from '../core/design.js';
import { BY_NAME, nozzleOf, tooWide, tooHigh, highOn, lower, fit } from '../core/printers.js';
import { stepsOf } from '../core/tiles.js';

const KEY = 'trailtile.mine', isHex = h => /^#[0-9a-f]{6}$/.test(h), heard = new Set();
// The list had other colours until the end of 2026. Who chose some of them then finds the nearest real spool chosen now; a colour that somebody mixed stays.
const WAS = new Set('ffffff f4f0e6 cbc6b8 d1d3d5 9b9ea0 606565 5b6579 454a50 2e3038 17181a f3e3d8 e8dbb7 c9ba93 d3b7a7 ae835b b15533 8b4a23 643f30 3f2a20 e63328 a82a32 f2664b ff6a13 f99963 f3b99e c98935 f7c331 f7e04a b9d14a b7d097 5fb36b 058c6d 82803f 68724d 40604d 24402f 93a68a 9fd8c4 1f9aa8 2f6170 a3d8e1 bdd5ea 86a3b8 7db1dc 53cdf3 258dfc 2b6ea6 1f4a85 10305c ae96d4 5e43b7 5b3f78 33244c 6a2650 9a4f66 cb8c9b ebb9c9 ff3d7f c8a14b a87b1f c98256 a6a9aa 847d48 dcc8a0 c09a66 9a5f3f 5a4030 e3e0da'.split(' '));
const now = h => WAS.has(h.slice(1)) ? FILAMENTS.map(f => [looks(f[1], h), f[1]]).sort((a, b) => a[0] - b[0])[0][1] : h;
/**
 * printer: its name, '' for another one, null when nobody said it; plate: [width, depth] in mm, or null; nozzles: of 'standard' and 'fine'; many: filaments at once, 0 = any number;
 * colors: the filaments, as hex; use: maps are made of nothing else; always: every new map is made to fit.
 */
export function mine() {
  let q = null; try { q = JSON.parse(localStorage.getItem(KEY)); } catch { /* a private window remembers nothing */ } if (!q || typeof q !== 'object') q = {};
  const side = v => Math.round(Math.max(80, Math.min(1200, +v || 256))), known = BY_NAME.find(p => p[0] === q.printer), other = !known && (q.printer === '' || Array.isArray(q.plate));
  return { printer: known ? known[0] : other ? '' : null, plate: known ? known.slice(1) : other ? [side(q.plate?.[0]), side(q.plate?.[1])] : null, nozzles: ['standard', 'fine'].filter(n => q.nozzles?.includes(n)).concat(q.nozzles?.length ? [] : ['standard']), many: [0, 1, 4, 8, 16].includes(q.many) ? q.many : 4, colors: [...new Set((Array.isArray(q.colors) ? q.colors : []).filter(isHex).map(now))].slice(0, 40), use: q.use !== false, always: q.always !== false };
}
const keep = m => { try { localStorage.setItem(KEY, JSON.stringify(m)); } catch { /* it is only for this map then */ } heard.forEach(f => f()); };
/** Calls f when somebody has said which printer or which filaments it is. */
export const onMine = f => { heard.add(f); };
const mm = id => num(DETAIL[id].nozzle, 1);

/** What another nozzle does to the map. */
const COARSER = tx('Small details get coarser, and it prints faster.'), FINER = tx('Small details get finer, and it prints longer.');

/** What fits and what does not: [{ok, says, fix: words on the button, do: d => change}], the plate first. Of several tiles every one is a print of its own, so the width of one of them counts. */
export function checks(app, m) {
  const d = app.store.d, e = app.estimate(d.detail), plan = app.plan(), out = [], n = nozzleOf(d), most = Math.min(e?.most ?? 6, plan?.groups.length ?? 99), w = tooWide(d, m.plate, most), cm = v => num(v / 10, 1), many = stepsOf(d).length > 1;
  out.push(w ? { says: many ? tx('A tile is too wide for this plate: {a} cm. The widest is {b} cm.', { a: cm(d.size), b: cm(w) }) : tx('Too wide for this plate: {a} cm. The widest is {b} cm.', { a: cm(d.size), b: cm(w) }), fix: tx('Make it fit'), do: q => { q.size = w; } } : { ok: true, says: many ? tx('Every tile is {a} cm wide and lies on this plate.', { a: cm(d.size) }) : tx('{a} cm lies on this plate.', { a: cm(d.size) }) });
  const top = highOn(m.plate), high = DETAIL[d.detail].resin || !e?.exact ? 0 : tooHigh(d, e, top); if (high) out.push({ says: tx('Too high for this printer: {a} cm. It surely manages {b} cm.', { a: cm(high), b: cm(top) }), fix: tx('Show more around it'), do: q => { lower(q, high, top); } });
  out.push(m.nozzles.includes(n) ? { ok: true, says: tx('Made for a {n} mm nozzle.', { n: mm(n) }) } : { says: tx('Made for a {n} mm nozzle, and you have {m} mm.', { n: mm(n), m: mm(m.nozzles[0]) }) + ' ' + (m.nozzles[0] === 'fine' ? FINER : COARSER), fix: tx('Change it'), do: q => { if (DETAIL[q.detail].resin) q.resin.nozzle = m.nozzles[0]; else q.detail = m.nozzles[0]; } });
  if (!plan) return out; const one = plan.groups.length, own = m.use && m.colors.length > 1 && m.many !== 1, strange = own ? plan.groups.filter(g => !m.colors.includes(g.color)) : [];
  if (own) out.push(strange.length ? { says: tx('You do not have {list}.', { list: strange.map(g => filament(g.name)).join(', ') }), fix: tx('Use only mine'), do: q => { q.only = [...m.colors]; } } : { ok: true, says: tx('Only filaments that you have.') });
  if (m.many && one > m.many) out.push({ says: m.many === 1 ? tx('{n} filaments, and your printer takes one.', { n: one }) : tx('{n} filaments, and your printer takes {m} at once.', { n: one, m: m.many }), fix: m.many === 1 ? tx('Make it in one colour') : tx('Take only {n}', { n: m.many }), do: q => { if (m.many === 1) fit(q, { ...m, nozzles: [nozzleOf(q)], plate: [9999, 9999] }); else q.maxColors = m.many; } });
  return out;
}
/** Beside the sizes: does this width lie on the plate? null when nobody said which printer it is. */
export function fitsHere(app) { const m = mine(); if (!m.plate) return null; const q = checks(app, m)[0]; return q.ok ? [tx('Fits your printer.')] : [q.says + ' ', el('button.link', { type: 'button', onclick: () => app.store.change(q.do) }, q.fix)]; }

/** In the part about printing: which printer is it, and does this map fit? Everything is kept at once. */
export function printerLines(p) {
  const { c, app } = p, q = { d: mine(), change(f) { f(q.d); keep(q.d); } }, k = new Controls(q);
  const which = k.select(tx('My printer'), { id: 'printer-field', find: tx('nozzle, plate, spools, does it fit'), options: [['-', tx('Which one do you have?')], ...BY_NAME.map(([name, w, h]) => [name, `${name} (${w} \u00d7 ${h})`]), ['', tx('Another one')]], get: d => d.printer ?? '-', set: (d, v) => { d.printer = v === '-' ? null : v; const l = BY_NAME.find(l => l[0] === v); d.plate = l ? l.slice(1) : v === '-' ? null : d.plate || [256, 256]; } });
  const side = (label, i) => { const f = el('input', { type: 'text', inputMode: 'numeric', maxLength: 5, onchange: () => { const v = Math.round(+f.value.replace(',', '.')); if (v >= 80 && v <= 1200) q.change(d => { d.plate[i] = v; }); else { toast(tx('Possible: {a} to {b}', { a: '80 mm', b: '1200 mm' })); k.sync(); } } }); k.follow(d => { if (d.plate && document.activeElement !== f) f.value = d.plate[i]; }); return el('label', el('span', label), f); };
  const plate = el('div.facts', side(tx('Plate width, mm'), 0), side(tx('Plate depth, mm'), 1));
  const nozzles = el('div.choice.chips', { role: 'group', 'aria-label': tx('Nozzles') }, ['standard', 'fine'].map(id => { const i = el('input', { type: 'checkbox', onchange: () => q.change(d => { d.nozzles = ['standard', 'fine'].filter(n => n === id ? i.checked : d.nozzles.includes(n)); if (!d.nozzles.length) d.nozzles = [id]; }) }); k.follow(d => { i.checked = d.nozzles.includes(id); }); return el('label.opt', i, el('span.t', el('b', `${mm(id)} mm`))); }));
  const many = k.choice(tx('Filaments at once'), { options: [[1, '1'], [4, '4'], [8, '8'], [16, '16'], [0, '16+']].map(([id, label]) => ({ id, label })), get: d => d.many, set: (d, v) => { d.many = +v; } }), always = k.switch(tx('Also for every new map'), { get: d => d.always, set: (d, v) => { d.always = v; } });
  const lines = el('ul.fits.tally', { 'aria-live': 'polite' }), all = el('button.sign', { type: 'button', onclick: () => make(app, mine()) }, tx('Make this map fit')), mineToo = el('button.link', { type: 'button', onclick: () => { open = true; heard.forEach(f => f()); app.show('colours', 'own-filaments'); } }, tx('Choose the filaments you have')), rest = el('div.stack', plate, el('div.sides', el('div.stack', el('b', tx('Nozzles')), nozzles), el('div.stack', el('b', tx('Filaments at once')), many)), lines, all, mineToo, always);
  let was = ''; const show = () => {
    const m = q.d, l = m.plate ? checks(app, m) : []; rest.hidden = !m.plate; plate.hidden = m.printer !== ''; const key = JSON.stringify([l, m.colors.length]); if (key === was) return; was = key;
    all.hidden = l.every(v => v.ok); mineToo.hidden = m.colors.length > 1; lines.replaceChildren(...l.map(v => el('li', { class: v.ok ? 'ok' : '' }, icon(v.ok ? 'check' : 'warn', 18), el('span', v.says), v.fix && l.filter(o => !o.ok).length > 1 && el('button.link', { type: 'button', onclick: () => app.store.change(v.do) }, v.fix))));
  }; c.follow(show); p.when(show); heard.add(() => { q.d = mine(); k.sync(); show(); }); return el('div.my-printer', which, rest);
}
/** Changes the map that is open, and says what became of it. */
function make(app, m) {
  const e = app.estimate(app.store.d.detail), was = nozzleOf(app.store.d); app.store.change(d => { fit(d, m, e?.most ?? 6); }); const d = app.store.d, n = nozzleOf(d), more = n === was ? '' : ' ' + (n === 'fine' ? FINER : COARSER);
  undoable(app.store, (stepsOf(d).length > 1 ? tx('Now it fits: every tile {cm} cm wide, for a {n} mm nozzle.', { cm: num(d.size / 10, 1), n: mm(n) }) : tx('Now it fits: {cm} cm wide, for a {n} mm nozzle.', { cm: num(d.size / 10, 1), n: mm(n) })) + more);
}

let open = false;      // the switch is on, but fewer than two filaments are chosen
/** In the part about colours: the switch, and under it the filaments. The map follows every press. */
export function ownSwitch(p) {
  const { c, app } = p, { store } = app, have = () => store.d.only.length > 1 ? store.d.only : mine().colors, use = l => store.change(d => { d.only = l.length > 1 ? [...l] : []; });
  const i = el('input', { type: 'checkbox', role: 'switch', onchange: () => { open = i.checked; keep({ ...mine(), use: open }); use(open ? mine().colors : []); show(); } });
  /** The list that is kept changes too, unless this map came with the filaments of somebody else. */
  const change = (next, more) => { const m = mine().colors, own = m.length < 2 || String([...m].sort()) === String([...have()].sort()); open = true; if (own) keep({ ...mine(), colors: next, ...more }); use(next); show(); };
  const flip = h => { const l = have(); change(l.includes(h) ? l.filter(v => v !== h) : [...l, h].slice(0, 40), { use: true }); };
  const grid = el('div.filaments.many', FILAMENTS.map(([n, h]) => el('button', { type: 'button', title: `${filament(n)}, ${spoolOf(h)}`, 'aria-label': filament(n), 'data-c': h, style: { background: h }, onclick: () => flip(h) }))), list = el('p.hint', { role: 'status' });
  const other = el('input', { type: 'color', value: '#7a5cff', 'aria-label': tx('Another colour') }), box = el('div.stack', list, grid, el('div.own', other, el('button.link', { type: 'button', onclick: () => flip(other.value.toLowerCase()) }, tx('Add this colour'))));
  let was = ''; const show = () => {
    const l = have(), on = store.d.only.length > 1 || open && l.length < 2, key = JSON.stringify([on, l]); if (key === was) return; was = key; i.checked = on; box.hidden = !on; for (const b of grid.children) b.setAttribute('aria-pressed', l.includes(b.dataset.c));
    list.replaceChildren(...l.length ? [el('span', `${l.length}: ${l.map(h => filament(filamentName(h))).join(', ')}${l.length < 2 ? '. ' + tx('Choose at least one more.') : ''} `), el('button.link', { type: 'button', onclick: () => change([]) }, tx('Clear#choice'))] : [tx('{Tap} the filaments that you have. The map changes at once.', { Tap })]);
  }; c.follow(show); heard.add(show);
  return el('div.stack', { id: 'own-filaments', 'data-find': tx('my filaments, spools, own colours') }, el('label.switch', el('span', el('b', tx('Only the filaments I have'))), i), box);
}
