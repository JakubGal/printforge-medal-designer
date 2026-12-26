// What needs no internet: run files, links, palettes, texts.  node test/offline.mjs, or only one part of it: node test/offline.mjs files | numbers | flags
import { readFile, stat } from 'node:fs/promises';
import { check, throws, end } from './check.mjs';
import { runsIn, statsOf, fmtTime, packRoute, unpackRoute, lineLength, factText } from '../src/core/route.js';
import { fromRuns, nice } from '../src/core/begin.js';
import { blank, clean, pack, unpack, colorsOf, contrast, looks, filamentNames, filaments, PALETTES, DETAIL, FONTS } from '../src/core/design.js';
import { FLAGS, FLAG_ROLES, flagCode, flagPrisms } from '../src/core/flags.js';
import { loadFont, setLine, stack, minCap, gapOf, printable } from '../src/core/text.js';
import { readAsset } from '../src/core/platform-node.js';
import { layout } from '../src/core/layout.js';
import { wantsHouses } from '../src/core/resin.js';
import { buildFrame } from '../src/core/frame.js';
import { levels, within } from '../src/core/scene.js';
import { placeNames } from '../src/core/names.js';
import { backText, cutBack } from '../src/core/back.js';
import { kernel } from '../src/core/kernel.js';
import { flush } from '../src/core/estimate.js';
import { once, sorted } from '../src/core/data.js';
import { EXAMPLES } from '../src/ui/examples.js';

const only = process.argv[2], part = name => !only || only === name;
const read = async n => { const b = await readFile(new URL(`files/${n}`, import.meta.url)); return runsIn(n, b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); }, enc = s => new TextEncoder().encode(s).buffer;
for (const n of ['run.gpx', 'run.tcx', 'run.kml', 'run.geojson', 'run.fit', 'run.fit.gz', 'run.zip', 'run.kmz']) { const [r] = await read(n), s = statsOf(r.lines); check(`reads ${n}`, Math.abs(s.km - 13.64) < 0.15 && Math.abs(s.climb - 964) < 30, `${s.km} km, ${s.climb} m, ${s.seconds ? fmtTime(s.seconds) : 'no time'}`); }
throws('explains a wrong file', () => runsIn('photo.jpg', enc('\u00ff\u00d8\u00ff nothing')), /not supported/); throws('explains an indoor run', () => runsIn('a.gpx', enc('<gpx><trk><name>x</name></trk></gpx>')), /no GPS track/);

const a = await read('run.gpx'), b = await read('run-2025.gpx'), two = fromRuns([...a, ...b]); check('the same race twice is one map with two times', two.runs.length === 2 && two.runs[0][0] === '2025' && two.runs[1][0] === '2026' && Math.abs(two.route.km - 13.64) < 0.2, JSON.stringify(two.runs));
const half = a.map(r => ({ ...r, lines: r.lines.map(l => l.slice(0, l.length >> 1)) })), both = fromRuns([...a, ...half]); check('different runs are joined', !both.runs.length && both.route.lines.length === 2 && both.route.km > 18, `${both.route.km} km`);
check('dull names are left out', ['Morning Run', 'activity_123.fit', '20240517_081402.gpx', 'Afternoon Trail Run'].every(n => nice(n) === '') && nice('Beh Kriv\u00e1\u0148 33') === 'Beh Kriv\u00e1\u0148 33');

const d = clean({ ...blank(), route: two.route, title: 'Snowdon', frame: { ...blank().frame, runs: two.runs } }), back = unpack(pack(d)); check('a link keeps the whole design', JSON.stringify(back) === JSON.stringify(clean(back)) && back.title === 'Snowdon' && back.frame.runs.length === 2, `${pack(d).length} characters`);
const l0 = lineLength(a[0].lines[0]), l1 = lineLength(unpackRoute(d.route)[0]); check('the route in a link stays exact', Math.abs(l0 - l1) / l0 < 0.02, `${(l0 / 1000).toFixed(2)} km, ${(l1 / 1000).toFixed(2)} km`);
check('rubbish in a link does no harm', (() => { const r = clean({ size: 'x', shape: 9, palette: '<b>', names: { own: 'no' }, frame: null, route: { lines: 5 } }); return r.size >= 60 && r.shape === 'hexagon' && Array.isArray(r.names.own); })());
const town = (width, more) => { const q = clean({ ...blank(), style: 'city', detail: 'resin', size: 300, area: { center: [21.2583, 48.7202], width }, ...more }); return wantsHouses(q, layout(q)); }; check('single houses are asked for where they can be seen, and only for as much land as the servers give', town(300) && town(4000) && !town(7000) && !town(300, { style: 'relief' }) && !town(300, { show: { ...blank().show, buildings: false } }));
for (const e of EXAMPLES) check(`example ${e.id}`, (unpack(e.design).route?.lines.length > 0 || unpack(e.design).area?.width > 0) && !!unpack(e.design).title);

for (const p of PALETTES) { const c = colorsOf({ palette: p.id, colors: {} }), far = Math.min(...['low', 'mid', 'high', 'peak', 'forest', 'forest2', 'ground', 'road', 'green', 'water'].map(r => looks(c.route, c[r]))); const all = [...new Set(Object.values(c))], called = filamentNames(all); check(`palette ${p.id}: every filament has its own name`, new Set(called).size === all.length, all.length + ' colours'); check(`palette ${p.id}`, contrast(c.label, c.frame) >= 4 && far >= 0.12 && !!p.about, `text on the frame ${contrast(c.label, c.frame).toFixed(1)}, route on the ground ${far.toFixed(2)}`); }
const word = '\u0160TRBSK\u00c9 PLESO 1085'; for (const id of Object.keys(FONTS)) for (const k of Object.keys(DETAIL)) { const f = await loadFont(id, readAsset), w = DETAIL[k].text, cap = minCap(f, word, w), l = setLine(f, word, cap, w); let gap = 9; for (let i = 1; i < l.letters.length; i++) gap = Math.min(gap, gapOf(l.letters[i - 1].rings, l.letters[i].rings)); check(`font ${id}, ${k}: gaps between letters`, gap >= w - 0.03, `${gap.toFixed(2)} mm, letters ${cap.toFixed(1)} mm high`); }
// a ring above a letter (ů, å) has a hole that prints, and a wall around it; two lines never touch
for (const id of Object.keys(FONTS)) for (const k of Object.keys(DETAIL)) {
  const f = await loadFont(id, readAsset), w = DETAIL[k].text, u = setLine(f, '\u016e', minCap(f, 'KARL\u016eV', w), w).letters[0].rings, size = r => Math.max(...r.map(p => p[0])) - Math.min(...r.map(p => p[0])), top = r => Math.max(...r.map(p => p[1])), ring = u.filter(r => top(r) > Math.max(...u.map(top)) - w * 3.2).sort((a, b) => size(b) - size(a));
  const wall = (size(ring[0]) - size(ring[1] || ring[0])) / 2, two = [['L\u2019ALPE \u00c7Q', 'P\u0158\u00cdBOR \u0174\u00c5']].map(q => q.map(s => setLine(f, s, minCap(f, s, w), w)))[0], b = stack(two, w), n = two[0].letters.length, gap = gapOf(b.letters.slice(0, n).flatMap(l => l.rings), b.letters.slice(n).flatMap(l => l.rings));
  check(`font ${id}, ${k}: ring accents and two lines`, ring.length === 2 && wall >= w * 0.97 && size(ring[1]) >= w * 0.8 && gap >= w * 0.97, `wall ${wall.toFixed(2)}, hole ${size(ring[1] || [[0, 0]]).toFixed(2)}, lines ${gap.toFixed(2)} mm apart`);
}

check('a non-breaking space prints as a space', printable(await loadFont('clear', readAsset), 'S\u00a0Annou\u202fa\u2009Tomom   7') === 'S Annou a Tomom\u20037');

// the video guide in every language: its files are there and small, the page knows how long they are, and the parts follow one another
if (part('files')) {
  const { GUIDE } = await import('../src/ui/guide-data.js'), at = p => new URL(`../${p}`, import.meta.url), bad = [], sizes = {}, long = [];
  for (const [lang, G] of Object.entries(GUIDE || {})) {
    for (const [k, most] of [['wide', 14e6], ['tall', 14e6], ['teaser', 6e5]]) for (const f of [G[k].poster, ...G[k].files.map(q => q[0])]) { const n = sizes[f] = await stat(at(f)).then(q => q.size, () => 0); if (!n) bad.push(`${f} is missing`); else if (n > (f.endsWith('.webp') ? 2e5 : most)) bad.push(`${f} is too big`); }
    for (const k of ['wide', 'tall']) {
      const b = await readFile(at(G[k].files[0][0])), i = b.indexOf('mvhd') + 4, s = b.readUInt32BE(i + 16) / b.readUInt32BE(i + 12), t = G.parts.map(p => G[k].at[p.id]);
      if (Math.abs(s - G[k].seconds) > 0.2) bad.push(`${lang}, ${k} lasts ${s} s`); if (t[0] !== 0 || t.some((v, j) => !(v < s - 1) || (j && !(v > t[j - 1] + 1)))) bad.push(`${lang}, ${k}: parts at ${t}`);
    }
    for (const p of G.parts) if (!p.title || (!['start', 'end'].includes(p.id) && ['wide', 'tall'].some(k => !G[k].lines[p.id]?.length))) bad.push(`${lang}: ${p.id} has no words`);
    if (G.parts.map(p => p.id).join() !== GUIDE.en?.parts.map(p => p.id).join()) bad.push(`${lang} has other parts than English`); long.push(`${lang} ${G.wide.seconds} and ${G.tall.seconds} s`);
  }
  check('the video guide is complete', !bad.length, bad.length ? bad.join('; ') : GUIDE ? `${GUIDE.en.parts.length} parts, ${long.join(', ')}, ${(Object.values(sizes).reduce((a, b) => a + b, 0) / 1e6).toFixed(1)} MB` : 'no guide here');
}

// names on the map that somebody wants: whole on the map at every size, never one over the other, and gone when their place is not on the map
if (part('files')) {
  const font = await loadFont('clear', readAsset), base = unpack(EXAMPLES[0].design), bad = []; let n = 0;
  for (const plates of [false, true]) for (const shape of ['hexagon', 'circle', 'square', 'poster']) for (const size of [80, 120, 200, 300]) for (const detail of Object.keys(DETAIL)) {
    const e = clean({ ...base, shape, size, detail, names: { ...base.names, plates, on: { a: true, b: true, c: true, d: true, e: true }, move: { a: [60, 10], b: [-70, -5], c: [3, 90], e: [0, 28] } } }), lay = layout(e), [x0, y0, x1, y1] = lay.box, S = lay.innerW, g = S / 12, G = { x0, y0, g, nx: 14, ny: Math.ceil((y1 - y0) / g) + 2 }, gr = { G, Z: new Float32Array(G.nx * G.ny), lv: levels(lay), flat: true, step: 1 };
    const list = [['a', 'Jazierka l\u00e1sky', 0.2, -0.2], ['b', 'Lunch stop', 0.1, 0.1], ['c', 'Popradsk\u00e9 pleso', -0.2, 0], ['d', 'Rysy', 0, 0.2], ['e', 'Kon\u010dist\u00e1', 0, -0.1]].map(([id, name, x, y], i) => ({ id, kind: 'peak', name, at: [(x0 + x1) / 2 + x * S, (y0 + y1) / 2 + y * S], score: 5 - i })); list.push({ id: 'own:far', kind: 'own', own: true, dot: true, name: 'Far away', at: [x1 + 900, 0], score: 99 });
    const items = placeNames(e, lay, gr, list, font), at = `${shape} ${size} ${detail}${plates ? ' with signs' : ''}`; n += items.length; if (items.length < (size < 120 ? 2 : 4)) bad.push(`only ${items.length} on ${at}`);
    for (const i of items) { if (i.id === 'own:far') bad.push(`a far place on ${at}`); if (![[i.x, i.y], [i.x + i.w, i.y], [i.x + i.w, i.y + i.h], [i.x, i.y + i.h]].every(p => within(lay.inner, p[0], p[1], 1))) bad.push(`${i.text} hangs over on ${at}`); if (items.some(q => q !== i && i.x < q.x + q.w && i.x + i.w > q.x && i.y < q.y + q.h && i.y + i.h > q.y)) bad.push(`${i.text} covers another on ${at}`); if (size > 150 && items.some(q => q !== i && i.x < q.x + q.w && i.x + i.w > q.x && i.y < q.y + q.h + 1 && i.y + i.h + 1 > q.y)) bad.push(`${i.text} is too close to another on ${at}`); }
  }
  check('names on the map stay whole and apart', !bad.length, bad.length ? bad.slice(0, 4).join('; ') : `${n} names`);
}

// names and several runs on the frame: complete, inside the band and big enough to print
for (const [title, n, o, cut] of [['Ko\u0161ice Marathon', 0, { size: 200 }], ['Ko\u0161ice Marathon', 6, { size: 300 }], ['Medzin\u00e1rodn\u00fd marat\u00f3n mieru', 8, { size: 250 }], ['Tri\u010dkraj', 12, { size: 250 }], ['Berlin Marathon', 2, { size: 160 }], ['Ultra-Trail du Mont-Blanc', 1, { size: 200, detail: 'fine' }], ['Rysy', 12, { size: 200, detail: 'fine' }], ['\u017dilinsk\u00fd polmarat\u00f3n', 6, { size: 200, shape: 'circle' }], ['Berlin Marathon', 6, { size: 200, shape: 'square' }], ['Quer durch J\u00fclich', 3, { size: 160 }], ['Quer durch J\u00fclich', 0, { size: 200, shape: 'square', subtitle: 'With Anna and Tom' }], ['Tre Cime', 0, { size: 120, shape: 'square' }], ['Tre Cime', 0, { size: 120, shape: 'poster' }], ['Berlin Marathon', 6, { size: 200, shape: 'poster' }], ['Schwarzwaldmarathon', 9, { size: 120 }, true]]) {
  const e = clean({ ...d, ...o, title, frame: { ...d.frame, runs: Array.from({ length: n }, (_, i) => [String(2015 + i), `3:${10 + i}:0${i % 10}`]) } }), lay = layout(e), font = await loadFont(e.frame.font, readAsset), r = buildFrame(e, lay, font, levels(lay)), shown = r.texts.filter(q => q.slot === 'runs').length, band = p => { if (lay.shape === 'circle') return Math.hypot(...p); let m = 0; for (let k = 0; k < 6; k++) m = Math.max(m, p[0] * Math.cos((k + 0.5) * Math.PI / 3) + p[1] * Math.sin((k + 0.5) * Math.PI / 3)); return m; };
  const outer = lay.shape === 'circle' ? lay.size / 2 : lay.size / 2 * Math.sqrt(0.75), at = r.prisms.filter(q => q.role === 'label').flatMap(q => q.rings.flat()), box = [lay.full[0] + 0.5, lay.full[1] + 0.5, lay.full[2] - 0.5, lay.box[1] - lay.lineW], inside = ['hexagon', 'circle'].includes(lay.shape) ? at.every(p => band(p) < outer - 0.4 && band(p) > outer - lay.border + lay.lineW) : at.every(p => p[0] > box[0] && p[0] < box[2] && p[1] > box[1] && p[1] < box[3]);
  const low = r.texts.every(q => q.h >= minCap(font, q.text, lay.D.text) * 0.98), name = `frame, ${e.size} mm ${e.shape}, \u201c${title}\u201d, ${n} runs`; check(name, inside && low && (cut ? r.warnings.length > 0 : r.warnings.every(q => q.slot === 'facts' && lay.shape === 'circle') && (lay.shape === 'circle' || n < 2 || shown === n)), `${shown} runs shown, ${inside ? 'inside' : `OUTSIDE ${Math.min(...at.map(band)).toFixed(2)} to ${Math.max(...at.map(band)).toFixed(2)}, allowed ${(outer - lay.border + lay.lineW).toFixed(2)} to ${(outer - 0.4).toFixed(2)}`}, ${low ? 'printable' : 'TOO SMALL'}, ${JSON.stringify(r.warnings)}`);
}
// half a number is a wrong number: every one is printed whole, in a shorter way that is still true, or not at all, and then the page says so
if (part('numbers')) {
  const bad = [], hidden = [], F = Object.fromEntries(await Promise.all(Object.keys(FONTS).map(async k => [k, await loadFont(k, readAsset)]))), forms = t => { const m = /^(\d+) (\w+) (\d{4})$/.exec(t), c = /^(\d+)\. (\d+)\. (\d{4})$/.exec(t), k = /^(\d{2,}[.,]\d+) KM$/.exec(t); return [t, ...(m ? [`${m[1]}.${'JANFEBMARAPRMAYJUNJULAUGSEPOCTNOVDEC'.indexOf(m[2]) / 3 + 1}.${m[3]}`, m[3]] : c ? [c.slice(1).join('.'), c[3]] : []), ...(k ? [`${Math.round(k[1].replace(',', '.'))} KM`] : []), t.replace(/^(\u2191.*) M$/, '$1')]; }; let n = 0;
  for (const [km, climb, seconds, date, comma] of [[26.34, 1523, 20530, '2026-07-12'], [42.195, 12345, 86399, '2026-12-25'], [42.195, 12345, 86399, '2026-12-25', true]]) for (const font in F) for (const shape of ['hexagon', 'circle', 'square', 'poster']) for (const size of [80, 100, 130, 200]) for (const detail of Object.keys(DETAIL)) for (const [subtitle, flag, runs] of [['', '', []], ['For Dad, with love', 'SK', []], ['For Dad', '', [['2025', '5:50:01'], ['2026', '5:42:10']]]]) {
    const e = clean({ ...d, comma, shape, size, detail, title: 'Rysy', subtitle, route: { ...d.route, km, climb, seconds, date }, frame: { ...d.frame, font, flag, runs } }), lay = layout(e), r = buildFrame(e, lay, F[font], levels(lay)), at = `${font} ${shape} ${size} ${detail}${comma ? ' with commas' : ''}`, all = Object.entries(factText(e)).filter(([k]) => e.frame.facts.includes(k) && (!runs.length || k === 'km' || k === 'climb')).map(q => q[1]), words = [...all.flatMap(forms), ...runs.map(q => q.join(' '))].sort((a, b) => b.length - a.length); n++;
    let rest = r.texts.filter(t => !['title', 'flag'].includes(t.slot) && !t.small).map(t => ` ${t.text.replace(/\s+/g, ' ')} `).join('|').replace(subtitle.toUpperCase(), ''); const said = rest; for (const w of words) rest = rest.replaceAll(` ${w} `, '  '); if (/[A-Z\d]/.test(rest) || r.texts.some(t => t.small && t.slot !== 'title' && t.slot !== 'subtitle' && t.slot !== 'top')) bad.push(`${at}: ${r.texts.map(t => t.text).join(' / ')}`);
    const least = t => /^\d+\.? \w+\.? \d{4}$/.test(t) ? forms(t).slice(0, 2) : /KM$/.test(t) ? [t] : forms(t); for (const t of all) if (!least(t).some(w => said.includes(` ${w} `)) && !r.warnings.some(q => q.text === t)) hidden.push(`${at}: ${t}`);
  }
  check(`no number is ever cut (${n} frames)`, !bad.length, `${bad.length} bad: ${bad.slice(0, 3).join(' ; ')}`); check('every number without room is told', !hidden.length, `${hidden.length}: ${hidden.slice(0, 3).join(' ; ')}`);
}
for (const [title, size, want] of [['Lake District National Park', 200, 'LAKE DISTRICT / NATIONAL PARK'], ['Tour du Mont Blanc', 200, 'TOUR / DU MONT BLANC'], ['Medzin\u00e1rodn\u00fd marat\u00f3n mieru', 250, 'MEDZIN\u00c1RODN\u00dd / MARAT\u00d3N MIERU']]) {
  const e = clean({ ...d, title, size }), lay = layout(e), got = buildFrame(e, lay, await loadFont(e.frame.font, readAsset), levels(lay)).texts.filter(q => q.slot === 'title').map(q => q.text).join(' / '); check(`line break of \u201c${title}\u201d`, got === want, got);
}
{ const r = sorted('Isle of Skye', [{ name: 'Isle of Skye', kind: 'peak' }, { name: 'Skye', kind: 'island' }]), s = sorted('Rysy', [{ name: 'Rysy', kind: 'peak' }, { name: 'Rysy', kind: 'island' }]); check('an isle is an island, a peak stays a peak', r[0].name === 'Skye' && s[0].kind === 'peak', `${r[0].name}, ${s[0].kind}`); }
{ const at = (name, kind, lon, lat) => ({ name, detail: 'Hungary', kind, lon, lat }), r = once([at('Budapest', 'city', 19.04, 47.498), at('Budapest', 'administrative', 19.135, 47.481), at('Nagy-hegy', 'peak', 19, 47.5), at('Nagy-hegy', 'peak', 19.1, 47.6), at('Nagy-hegy', 'peak', 19.001, 47.5)]); check('a town is listed once, two peaks of one name stay two', r.length === 3 && r[0].kind === 'city', `${r.length} of 5`); }
const K = await kernel(readAsset), small = await loadFont('bib', readAsset); for (const [q, fits, credit] of [[{ size: 200, back: 'nail', message: 'For Dad, with love. Christmas 2026' }, true, true], [{ size: 250, back: 'magnets', shape: 'square', message: 'Two\nlines' }, true, true], [{ size: 160, back: 'stand', shape: 'circle', detail: 'fine', message: 'Mil\u00fd oci, nech ti to beh\u00e1' }, true, true], [{ size: 60, back: 'nail', message: 'Much too long for such a small piece of plastic, sorry' }, false, false], [{ size: 200, back: 'plain', message: '' }, true, true]]) {
  const e = clean({ ...d, ...q }), lay = { ...layout(e), back: e.back }, lv = levels(lay), t = backText(e, lay, lv, await loadFont(e.frame.font, readAsset), small), name = `back, ${q.size} mm ${e.shape}, ${e.back}`;
  check(`${name}: ${fits ? 'the message fits' : 'says that the message is too long'}`, t.tooLong !== fits && (!credit || t.credit) && (!q.message.includes('\n') || t.lines.length === 2), JSON.stringify(t.lines));
  const r = K.sync(() => { const plate = K.section([lay.outer]).extrude(4), text = t.rings.length ? K.section(t.rings) : null, cut = cutBack(K, lay, lv, plate, t), bare = cutBack(K, lay, lv, plate, null); return { ok: cut.status() === 'NoError', text: text ? text.area() * t.depth : 0, gone: bare.volume() - cut.volume(), out: text ? text.subtract(K.section([lay.outer]).offset(-3.5, 'Miter')).area() : 0 }; }); check(`${name}: clear of the holes and the edge`, r.ok && Math.abs(r.text - r.gone) < 0.02 * r.text + 0.01 && r.out < 0.01, `${r.gone.toFixed(0)} mm\u00b3 cut out`);
}
// country flags: every spot has one colour, nothing is thinner than a line of the nozzle, and the flag stands free on the frame
if (part('flags')) for (const k of Object.keys(DETAIL)) {
  const m = DETAIL[k].patch, bad = []; for (const code in FLAGS) for (const h of [6, 9, 13]) K.sync(() => {
    const parts = flagPrisms(K, { code, x: 0, y: 0, h, deg: 0 }, m, 0, 1).map(p => K.section(p.rings)), w = 2 * Math.max(...parts.map(s => s.bounds().max[0])), all = K.CrossSection.union(parts), sum = parts.reduce((n, s) => n + s.area(), 0), thin = parts.reduce((n, s) => n + s.subtract(s.offset(-m * 0.3, 'Miter', 2).offset(m * 0.3 + 0.01, 'Miter', 2)).area(), 0);
    if (Math.abs(sum / w / h - 1) > 0.004 || Math.abs(all.area() / w / h - 1) > 0.004) bad.push(`${code} ${h} mm: gaps`); if (thin > w * h * 0.004) bad.push(`${code} ${h} mm: thin parts`); if (parts.length < 2) bad.push(`${code} ${h} mm: one colour`); });
  check(`${Object.keys(FLAGS).length} flags, ${k}: whole, and big enough to print`, !bad.length, bad.slice(0, 4).join(', '));
}
if (part('flags')) {
  const bad = [], names = [['Rysy', ''], ['Rysy', 'My very first marathon'], ['Medzin\u00e1rodn\u00fd marat\u00f3n mieru', 'For Dad, with love'], ['', '']], corners = q => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const a = q.deg * Math.PI / 180, x = i * q.w / 2, y = j * q.h / 2; return [q.x + x * Math.cos(a) - y * Math.sin(a), q.y + x * Math.sin(a) + y * Math.cos(a)]; });
  for (const shape of ['hexagon', 'circle', 'square', 'poster']) for (const size of [80, 120, 200, 300]) for (const detail of Object.keys(DETAIL)) for (const [title, subtitle] of names) for (const flag of ['SK', 'NZ', 'CH']) {
    const e = clean({ ...d, shape, size, detail, title, subtitle, frame: { ...d.frame, runs: [], flag, scale: true } }), lay = layout(e), f = buildFrame(e, lay, await loadFont('clear', readAsset), levels(lay)), q = f.texts.find(t => t.slot === 'flag'), c = q && corners(q), at = `${flag} ${shape} ${size} ${detail} \u201c${title}\u201d`;
    if (!c || !f.flag) { bad.push(`${at}: missing`); continue; }
    K.sync(() => { const S = r => K.section(r), own = S([c]); if (own.subtract(S([lay.outer]).offset(-0.6, 'Miter', 2)).area() > 0.01) bad.push(`${at}: over the edge`); if (own.intersect(S([lay.inner])).area() > 0.01) bad.push(`${at}: on the map`); if (own.offset(0.7, 'Miter', 2).intersect(S(f.prisms.filter(p => p.role === 'label' || p.role === 'accent').flatMap(p => p.rings))).area() > 0.01) bad.push(`${at}: touches a text`); });
  }
  check('a flag stands free on every frame', !bad.length, bad.slice(0, 4).join(', '));
  const lost = []; for (const font in FONTS) { const F = await loadFont(font, readAsset); for (const size of [100, 120, 160, 200, 250, 300]) for (const detail of Object.keys(DETAIL)) for (const title of ['Rysy', 'Tour du Mont Blanc', 'Medzin\u00e1rodn\u00fd marat\u00f3n mieru']) for (const subtitle of ['First marathon', 'For Dad, with love', 'Happy birthday, Anna']) for (const runs of [[], [['2025', '5:50:01'], ['2026', '5:42:10']]]) {
    const [a, b] = ['', 'SK'].map(flag => { const e = clean({ ...d, shape: 'hexagon', size, detail, title, subtitle, frame: { ...d.frame, font, runs, flag } }), lay = layout(e); return buildFrame(e, lay, F, levels(lay)); }), cut = f => f.warnings.filter(w => w.slot !== 'facts').length; if (cut(b) > cut(a)) lost.push(`${font} ${size} ${detail} \u201c${title}\u201d, \u201c${subtitle}\u201d, ${runs.length} runs: ${b.texts.map(t => t.text).join(' / ')}`);
  } }
  check('a flag costs no words on a hexagon', !lost.length, `${lost.length}: ${lost.slice(0, 4).join('; ')}`);
  const with_ = (flag, palette) => { const e = clean({ ...d, palette, frame: { ...d.frame, flag } }), c = colorsOf(e), map = ['low', 'mid', 'high', 'peak', 'forest', 'forest2', 'water', 'stream', 'route', 'names', 'frame', 'label', 'accent'], n = u => filaments(c, Object.fromEntries(u.map(r => [r, 0.1]))).groups.length; return n([...map, 'flagWhite', 'flagRed', 'flagBlue']) - n(map); };
  check('the flag of Slovakia needs no extra filament on a trail wall', with_('SK', 'wall') === 0); check('the parts of a flag keep different colours', PALETTES.every(p => { const c = colorsOf({ palette: p.id, colors: {} }), v = Object.keys(FLAG_ROLES).map(r => c[r]); return new Set(v).size === v.length; }));
  check('flags are found by code and by name', flagCode('sk') === 'SK' && flagCode('Slovakia') === 'SK' && flagCode('USA') === 'US' && flagCode('Scotland') === 'GB-SCT' && flagCode('Atlantis') === '' && clean({ frame: { flag: 'XX' } }).frame.flag === '' && clean({ frame: { flag: 'SK' } }).frame.flag === 'SK');
}
for (const [p, q, base, v] of [['#1b2a21', '#f7f3e8', 92, 585], ['#94a583', '#3c8fa8', 92, 206], ['#f0f0f0', '#2e3038', 92, 152]]) check(`flushes from ${p} to ${q} like Bambu Studio`, Math.abs(flush(p, q, base) - v) < 6, `${flush(p, q, base).toFixed(0)} mm\u00b3, slicer ${v}`);
end();
