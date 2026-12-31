// What stands in the settings, one function for every part. The part and its words in the index are listed in PARTS; panels.js puts them on the page.
import { el, icon, debounce, toast, undoable, Tap } from './dom.js';
import { tx, said, num, number, kind, filament, lang, far } from './lang.js';
import { styleArt, shapeArt, frameArt, borderArt, sizeArt, letters, profileArt } from './art.js';
import { onOne, painted } from '../core/handmade.js';
import { STYLES, SHAPES, SMALLEST, LARGEST, sizesOf, FRAMES, FONTS, SIGNS, DETAIL, GLUED, RESIN_PRINTERS, setDetail, detailOf, colorsOf, spoolOf, rollOf, glued, hasScale, signOf, palette, LEAST_WIDTH, MOST_WIDTH } from '../core/design.js';
import { hasAround, hasOthers, partOf } from '../core/border.js';
import { FLAGS } from '../core/flags.js';
import { findRun } from './findrun.js';
import { placesGroup, howMuch } from './places.js';
import { setMark, step, next } from './marks.js';
import { fmtTime, parseTime, fmtDate, kmText, unpackRoute, trimEnds, lineLength, moveDay, dayAfter, daysOf } from '../core/route.js';
import { searchPlace, lookUp, countryAt } from '../core/data.js';
import { distM } from '../core/geo.js';
import { outline, isBlock, isSplit, layout } from '../core/layout.js';
import { small } from '../core/lettering.js';
import { magnets } from '../core/back.js';
import { printersFor } from '../core/estimate.js';
import { onLargest } from '../core/printers.js';
import { claudeBox } from './pages.js';
import { tilesPart, togetherText, oneTile, tileFiles, planArt, planCard } from './tiles.js';
import { setShape, stepsOf, timesWider, arrangements, arrange, wholeOf, wholeLand } from '../core/tiles.js';
import { mine, printerLines, ownSwitch, fitsHere, onMine } from './myprinter.js';
import { putButton } from './basket.js';
import { looksBox, palettesBox } from './looks.js';
import { readyRoom } from './ready.js';
import { paintPart, paintWord, workText } from './painter.js';
import { painting } from './hidden.js';
import { clashNote } from './clash.js';
import { CONFIG } from '../../config.js';

/** id, its word in the index, its sign, and other words somebody may look for. */
export const PARTS = [
  ['ready', tx('Your map'), 'star', tx('ready map, name, time, date, own recording')],      // only for a map that began as a ready one
  ['style', tx('Look'), 'look', tx('style, mountains, city, buildings, terrain, layers, height, steep, forest, water, roads')],
  ['paint', tx('Painting'), 'brush', tx('hand-painted, paint, brush, acrylic, watercolour, drawing, by hand, artist, strokes')],
  ['colours', tx('Colours'), 'drop', tx('palette, black, white, grey, gold, filament')],
  ['text', tx('Text'), 'text', tx('name, title, second line, flag, distance, time, date, letters, font, years')],
  ['shape', tx('Shape, size'), 'hexa', tx('hexagon, circle, square, poster, frame, border, big, small, width, centimetres')],
  ['tiles', tx('Several tiles'), 'tiles', tx('one big picture, wall, mosaic, larger than a printer, join')],
  ['area', tx('Map area'), 'map', tx('zoom, larger area, smaller, move, turn, rotate, north, country, region, borders, outline, neighbours')],
  ['route', tx('Route'), 'route', tx('run, file, GPX, line, thickness, hide home, privacy, start, finish, time, climb')],
  ['names', tx('Names'), 'names', tx('labels, towns, peaks, signs, add a name, language')],
  ['places', tx('Landmarks'), 'tower', tx('church, castle, tourist map, buildings, bigger, 3D model')],
  ['detail', tx('Quality'), 'fine', tx('detail, finest, resolution, nozzle, resin, one colour, price')],
  ['back', tx('Back side'), 'gift', tx('message, present, dedication, hang, nail, magnets, stand')],
  ['get', tx('Order, print'), 'basket', tx('order, buy, price, print, download, file, 3MF, STL, picture, link, share, Claude')],
].filter(([id]) => painting || id !== 'paint');

const KM = 1.609344;
/** A number the way people write it: 42.2, 42,195, 1 523 m. Whether "1,523" means thousands is decided by the number it should be `like`. */
export const parseNumber = (s, like) => { const t = s.toLowerCase().replace(/[\s'\u2019\u202f]/g, '').replace(/(km|mi|miles|mm|cm|m|ft|\u00b0|%)$/, '').replace(/[.,](?=.*[.,])/g, ''); if (!t) return null; if (!/^-?\d+([.,]\d+)?$/.test(t)) return undefined; const v = +t.replace(',', '.'), k = +t.replace(/[.,]/, ''); return /^\d{1,3}[.,]\d{3}$/.test(t) && Math.abs(Math.log(k / like)) < Math.abs(Math.log(v / like)) ? k : v; };
/** Races with a fixed length: a watch rarely measures it exactly. */
const RACES = [[5, 4.9, 5.2, ''], [10, 9.8, 10.4, ''], [21.1, 20.8, 21.9, tx(', half marathon')], [42.195, 41.6, 43.6, tx(', marathon')]];
/** Whether nothing of a resin map comes from the filament printer: no frame, no coloured parts. */
const onlyResin = e => e?.detail === 'resin' && !Math.round(e.grams);
/** What a print takes: hours, material, colours. */
const needsText = e => { if (!e) return ''; const t = printText(e); return e.paint ? tx('{facts}, {time} to paint', { facts: t, time: workText(e.paint.hours) }) : t; };
const printText = e => { const v = { hours: hoursText(e.hours), g: num(e.grams), n: e.colours, ml: num(e.ml || 0) }; return e.detail === 'resin' ? onlyResin(e) ? tx('{hours} to print, {ml} ml of resin', v) : tx('{hours} to print, {ml} ml of resin, {g} g of filament', v) : e.colours > 1 ? tx('{hours} to print, {g} g, {n} colours', v) : tx('{hours} to print, {g} g, {n} colour', v); };
/** How long printing takes; what runs for more than two days is told in days. */
export const hoursText = h => h < 1 ? tx('under 1 h') : h > 48 ? tx('{n} days', { n: Math.round(h / 24) }) : `${Math.round(h)} h`;
export const money = v => tx('{currency}{amount}', { currency: CONFIG.currency, amount: num(v) });
/** A width that somebody typed, in metres: "2.5 km", "300 m", "1 mi", or a bare number in the unit that stands there now. */
export const parseFar = (s, now, mi) => { const t = s.trim().toLowerCase(), v = parseNumber(t, 10); if (v === undefined || v === null || v <= 0) return undefined; const u = /km$/.test(t) ? 1000 : /mi(les)?$/.test(t) ? 1609.344 : /ft$/.test(t) ? 0.3048 : /m$/.test(t) ? 1 : mi ? now < 1609.344 * 0.2 ? 0.3048 : 1609.344 : now < 995 ? 1 : 1000; return v * u; };
/** Stands beside the price of every map with a route: people write the name of a race on it, and no organiser has anything to do with that. */
export const FREE = tx('Independent product, not connected with or approved by the organiser of any race.');
/** How thick the line of a run is, or of a border. */
const lineThickness = (c, store) => c.slider(tx('Line thickness'), { min: 0.6, max: 2.2, step: 0.1, get: d => d.routeWidth, set: (d, v) => { d.routeWidth = v; }, show: v => `${num(detailOf(store.d).line * v, 1)} mm`, key: 'rw', reset: 1 });
/** The name of a detail level. */
export const level = id => ({ standard: tx('Simple'), fine: tx('Fine#quality'), resin: tx('Finest, one colour') })[id];
/** The outer size of a piece, the way people say it: 20 × 17 cm. */
/** How large the piece is, of several tiles how many and all of them together. */
export const sizeText = d => { if (oneTile(d) !== d) return togetherText(d); const [x0, y0, x1, y1] = outline(d).full, cm = v => num(v / 10, v % 10 && v < 100 ? 1 : 0); return `${cm(Math.round(x1 - x0))} \u00d7 ${cm(Math.round(y1 - y0))} cm`; };
/** What a size is like, for people who cannot picture centimetres. */
const LIKE = [[85, tx('like a coaster')], [125, tx('like a CD')], [170, tx('like an open hand')], [220, tx('like a dinner plate')], [265, tx('like a large pizza plate')], [999, tx('like a wall clock')]];
export const likeText = mm => LIKE.find(l => mm <= l[0])[1];
const KIND = { peak: 'peak', saddle: 'pass', place: 'place', lake: 'water', sight: 'sight', park: 'park', own: 'yours' }, SUB = { quarter: 'district', suburb: 'district', neighbourhood: 'district', hamlet: 'hamlet', isolated_dwelling: 'hamlet', place_of_worship: 'church', town_hall: 'town hall', theme_park: 'theme park', attraction: 'sight' };
const LANGS = [['', tx('As on local maps')], ['en', 'English'], ['cs', '\u010ce\u0161tina'], ['da', 'Dansk'], ['de', 'Deutsch'], ['es', 'Espa\u00f1ol'], ['fr', 'Fran\u00e7ais'], ['hr', 'Hrvatski'], ['it', 'Italiano'], ['hu', 'Magyar'], ['nl', 'Nederlands'], ['no', 'Norsk'], ['pl', 'Polski'], ['pt', 'Portugu\u00eas'], ['ro', 'Rom\u00e2n\u0103'], ['sk', 'Sloven\u010dina'], ['sl', 'Sloven\u0161\u010dina'], ['fi', 'Suomi'], ['sv', 'Svenska'], ['tr', 'T\u00fcrk\u00e7e']];

/** What stands beside the heading of every part: its present value. */
export const NOW = {
  ready: () => '',
  style: d => tx(STYLES[d.style].label), paint: d => paintWord(d), colours: d => onOne(d) ? tx('one, below the paint') : Object.keys(d.colors).length ? tx('your own') : tx(palette(d.palette).label), text: d => d.title || tx('no name yet'), shape: d => sizeText(oneTile(d)), tiles: d => togetherText(d),
  area: (d, s) => s.layout ? tx('{far} across', { far: far((d.area?.width || s.layout.width) * timesWider(d), d.units === 'mi') }) : '', route: d => d.route ? d.route.km ? `${num(d.units === 'mi' ? d.route.km / KM : d.route.km, 1)} ${d.units === 'mi' ? 'mi' : 'km'}` : tx('drawn') : tx('none'),
  names: (d, s) => s.names ? num(s.names.items.filter(i => i.cap).length) : '', places: d => d.tour.on ? tx('tourist map') : d.marks.length ? num(d.marks.length) : tx('as they are'), detail: d => level(d.detail), back: d => d.message.trim() ? tx('with a message') : { nail: tx('for a nail'), magnets: tx('magnets'), stand: tx('stand'), plain: tx('flat') }[d.back], get: () => '',
};

/** The fields for the texts on the frame. The settings and the small card of a text (quick.js) both use them; only the settings give them an id. */
export const WRITE = {
  title: (c, id) => c.text(tx('Name on the frame'), { get: d => d.title, set: (d, v) => { d.title = v; }, placeholder: tx('Name of the run'), key: 'title', id, fresh: () => c.store.d.title === c.store.first.title }),
  subtitle: (c, id) => c.text(tx('Second line'), { get: d => d.subtitle, set: (d, v) => { d.subtitle = v; }, placeholder: tx('For example a name, or first marathon'), max: 80, key: 'subtitle', id, fresh: () => c.store.d.subtitle === c.store.first.subtitle }),
  side: (c, k, label, id) => c.text(label, { get: d => d.frame.text[k], set: (d, v) => { if (v) d.frame.text[k] = v; else delete d.frame.text[k]; }, placeholder: tx('Automatic'), key: 'side-' + k, id }),
  flag: (c, id) => c.select(tx('Flag'), { id, options: [['', tx('No flag')], ...Object.entries(FLAGS).map(([k, v]) => [k, tx(v[0])]).sort((a, b) => a[1].localeCompare(b[1], lang))], get: d => d.frame.flag, set: (d, v) => { d.frame.flag = v; }, find: tx('country') }),
  facts: (c, app) => el('div.choice.chips', { role: 'group', 'aria-label': tx('Numbers on the frame') }, [['km', tx('Distance')], ['climb', tx('Climb')], ['time', tx('Time')], ['pace', tx('Pace')], ['date', tx('Date')], ['coords', tx('Latitude and longitude')]].map(([id, label]) => { const i = el('input', { type: 'checkbox', onchange: () => app.store.change(d => { const s = new Set(d.frame.facts); if (i.checked) s.add(id); else s.delete(id); d.frame.facts = ['km', 'climb', 'pace', 'time', 'date', 'coords'].filter(k => s.has(k)); }) }); const box = el('label.opt', i, el('span.t', el('b', label))); c.follow(d => { box.hidden = !d.route !== (id === 'coords'); i.checked = d.frame.facts.includes(id); i.disabled = ['time', 'pace', 'date'].includes(id) && d.frame.runs.some(r => r.some(Boolean)); box.title = i.disabled ? tx('Every run in the list below has its own') : ''; }); return box; })),
};
/** What a name on the map belongs to, in a word or two. */
export const aboutName = (r, miles) => r.stand ? r.stand === 'mark' ? tx('marked building') : tx('landmark') : r.kind === 'peak' && r.ele ? miles ? `${num(Math.round(r.ele * 3.28084))} ft` : `${num(Math.round(r.ele))} m` : r.kind ? kind(r.sub ? SUB[r.sub] || r.sub : KIND[r.kind]) : '';
/** Puts a name on the map or takes it off, without touching the others: how many names stand there by themselves changes with it. */
export function tickName(app, r, on) {
  const { store, state } = app, N = store.d.names, item = state.names.items.find(q => q.id === r.id), forced = N.on[r.id], n = state.names.items.filter(i => i.cap && !N.on[i.id] && !/^(own|mark):/.test(i.id)).length;
  store.change(d => { if (on) { d.names.on[r.id] = true; d.names.hide = (d.names.hide || []).filter(h => h.toLowerCase() !== r.name.toLowerCase()); } else { d.names.on[r.id] = false; delete d.names.move[r.id]; if (item && !forced && !r.stand) d.names.count = Math.max(0, n - 1); } });
}

// Every function gets the panel p: p.c makes the controls, p.app is the page, p.when(fn) is called when the engine has news. It returns the contents of its part.
export const MAKE = {
  ready: p => readyRoom(p),
  // ---------------------------------------------------------------- how the map is drawn
  style(p) {
    const { c } = p, S = (label, k, o = {}) => c.switch(label, { get: o.get || (d => d.show[k]), set: (d, v) => { d.show[k] = v; }, when: o.when, find: o.find });
    const styles = c.choice(tx('Style'), { kind: 'cards.pics.five', columns: 5, options: Object.entries(STYLES).map(([id, s]) => ({ id, label: tx(s.label), title: tx(s.hint), art: styleArt[id]() })), get: d => d.style, set: (d, v) => { d.style = v; if (v === 'line' && d.frame.style === 'plate') d.frame.style = 'text'; } }), says = el('p.hint'); c.follow(d => { says.textContent = tx(STYLES[d.style].hint) + '.'; });
    const high = c.slider(tx('Height of mountains and houses'), { min: 0.3, max: 2.5, step: 0.05, nudge: 0.1, get: d => d.height, set: (d, v) => { d.height = v; }, show: v => `${Math.round(v * 100)}\u202f%`, key: 'height', reset: 1, find: tx('steeper, flatter, higher') }); high.id = 'height'; c.follow(d => { high.hidden = d.style === 'line'; });
    const more = c.more(tx('What to show'), tx('forests, water, streams, roads, houses'), S(tx('Forests and parks'), 'forest', { when: d => d.style !== 'line' }), S(tx('Lakes and rivers'), 'water', { when: d => d.style !== 'line' }), S(tx('Streams'), 'streams', { when: d => !['line', 'city'].includes(d.style) && d.show.water }), S(tx('Main roads'), 'roads', { get: d => d.show.roads ?? d.style === 'city', when: d => d.style !== 'line', find: tx('streets') }), S(tx('Buildings'), 'buildings', { when: d => d.style === 'city' })); c.follow(d => { more.hidden = d.style === 'line'; });
    return [looksBox(p), styles, says, high, more];
  },

  // ---------------------------------------------------------------- painted by hand
  paint: p => paintPart(p),

  // ---------------------------------------------------------------- colours
  colours(p) {
    const { c, app } = p, { store } = app;
    const list = el('div.colours'); let was = '';
    const show = () => {
      const plan = app.plan(); if (!plan) { list.replaceChildren(el('p.hint', tx('The colours appear here once the map is ready.'))); was = ''; return; }
      const all = DETAIL[store.d.detail].resin ? [{ color: colorsOf(store.d).resin, roles: ['resin'], name: '' }, ...plan.groups] : plan.groups, key = JSON.stringify([all.map(g => [g.color, g.roles]), partOf(store.d, 'route'), partOf(store.d, 'frame')]); if (key === was) return; was = key;
      list.replaceChildren(...all.map(g => { const b = el('button.colour', { type: 'button', onclick: () => app.pickColour(g.roles, b), onmouseenter: () => app.viewer.highlight(g.roles[0]), onmouseleave: () => app.viewer.highlight(null) }, el('i', { style: { background: g.color } }), el('span', el('b', g.name ? g.roles.slice(0, 3).map(r => tx(partOf(store.d, r))).join(', ') + (g.roles.length > 3 ? ' \u2026' : '') : tx('The map itself')), el('small', g.name ? [filament(g.name), rollOf(g.color)].filter(Boolean).join(' \u00b7 ') : tx('Resin')))); b.title = [g.roles.map(r => tx(partOf(store.d, r))).join(', '), g.name && spoolOf(g.color)].filter(Boolean).join('\n'); return b; }));
    };
    c.follow(show); p.when(show); const note = clashNote(app, c); p.when(note.look);
    const max = c.choice(tx('Number of filaments'), { options: [{ id: 0, label: tx('No limit') }, { id: 8, label: '8' }, { id: 6, label: '6' }, { id: 4, label: '4' }, { id: 2, label: '2' }], get: d => d.maxColors, set: (d, v) => { d.maxColors = +v; } });
    const over = el('p.hint', tx('This map is printed in one colour and then painted by hand. Choose colours here, and it is printed in them instead.'), ' ', el('button.link', { type: 'button', onclick: () => p.show('paint') }, tx('To the painting'))); c.follow(d => { over.hidden = !onOne(d); });
    return [over, ...palettesBox(p), c.group(tx('The colours of your map'), el('p.hint', tx('{Tap} a colour here, or any part of the 3D map, to change it.', { Tap })), note, list), c.group(tx('Filaments'), ownSwitch(p), el('div.stack', el('b', tx('At most')), max), el('p.hint', tx('With a limit, colours that look alike are joined.')), el('p.hint', tx('All colours to choose from are real filaments: PLA by Bambu Lab.')))];
  },

  // ---------------------------------------------------------------- texts on the frame
  text(p) {
    const { c, app } = p, { store, state } = app, F = d => d.frame, T = (k, label) => WRITE.side(c, k, label, 'side-' + k), title = WRITE.title(c, 'title-field'), sub = WRITE.subtitle(c, 'second-field');
    const ideas = el('div.ideas'), think = () => { const l = app.titleIdeas(); ideas.replaceChildren(...(l.length ? [el('span', tx('Suggestions')), ...l.map(t => el('button', { type: 'button', onclick: () => store.change(d => { d.title = t; }) }, t))] : [])); ideas.hidden = !l.length; }; c.follow(think); p.when(think);
    const next = el('div.ideas', { hidden: true }); c.follow(d => { const s = state.second; next.hidden = !s || !!d.subtitle.trim(); if (!next.hidden) next.replaceChildren(el('span', tx('Suggestion')), el('button', { type: 'button', onclick: () => store.change(q => { q.subtitle = s; }) }, s)); });
    const flag = WRITE.flag(c, 'flag-field'), here = el('div.ideas', { hidden: true });
    let asked = ''; const country = async () => {                 // the flag of the country where the map is, as an idea
      const d = store.d, at = state.layout?.center, k = at?.map(v => v.toFixed(1)).join(); here.hidden = !!F(d).flag || !here.childElementCount || k !== asked; if (!p.near('text') || !at || F(d).flag || F(d).style === 'none' || k === asked) return; asked = k; here.replaceChildren();
      const code = await countryAt(at).catch(() => ''); if (asked !== k) return; if (FLAGS[code]) here.replaceChildren(el('span', tx('Suggestion')), el('button', { type: 'button', onclick: () => store.change(q => { q.frame.flag = code; }) }, tx(FLAGS[code][0]))); here.hidden = !here.childElementCount || !!F(store.d).flag;
    }; c.follow(() => { country(); }); p.when(country); p.country = country;
    const facts = WRITE.facts(c, app), values = runValues(p, 'text-', d => d.frame.facts.filter(k => !(['time', 'pace', 'date'].includes(k) && d.frame.runs.some(r => r.some(Boolean))))); const numbers = c.group(tx('Numbers'), facts, values); numbers.id = 'numbers'; c.follow(d => { values.hidden = !d.route; });
    const units = c.choice(tx('Units'), { options: [{ id: 'km', label: tx('Kilometres') }, { id: 'mi', label: tx('Miles') }], get: d => d.units, set: (d, v) => { d.units = v; } });
    const written = c.choice(tx('Numbers and dates'), { options: [false, true].map(v => ({ id: v, label: [kmText(26.3, v), fmtDate('2026-04-05', v)].join('  \u00b7  ') })), get: d => d.comma, set: (d, v) => { d.comma = v; } });
    const fontArt = Object.keys(FONTS).map(id => { const s = el('span'); letters(id, 'Trail 42').then(a => s.replaceChildren(a)).catch(() => {}); return [id, s]; }), font = c.choice(tx('Letters'), { kind: 'cards.fonts', columns: 3, options: fontArt.map(([id, art]) => ({ id, label: tx(FONTS[id]), art })), get: d => F(d).font, set: (d, v) => { d.frame.font = v; }, find: tx('font') }), cased = c.choice(tx('Capitals or small letters'), { options: [{ id: false, label: tx('As written') }, { id: true, label: tx('Capitals') }], get: d => !small(F(d)), set: (d, v) => { d.frame.caps = v; } }), big = c.slider(tx('Size of the letters'), { min: 0.5, max: 1.5, step: 0.05, nudge: 0.1, get: d => F(d).size, set: (d, v) => { d.frame.size = v; }, show: v => `${Math.round(v * 100)}\u202f%`, key: 'letters', reset: 1 }), lettering = c.group(tx('Letters'), font, cased, big); lettering.id = 'letters';
    // several runs
    const rows = el('div.runs'); let shown;
    c.follow(d => {
      const n = F(d).runs.length; if (n !== shown) { shown = n; rows.replaceChildren(...F(d).runs.map((_, i) => { const f = (k, ph) => el('input', { type: 'text', maxLength: 24, spellcheck: false, placeholder: ph, 'aria-label': tx('{what} of run {n}', { what: ph, n: i + 1 }), oninput: e => store.change(q => { q.frame.runs[i][k] = e.target.value; }, 'run' + i + k) }); return el('div.run', f(0, tx('Year or date')), f(1, tx('Time')), el('button.icon', { type: 'button', title: tx('Remove this run'), 'aria-label': tx('Remove run {n}', { n: i + 1 }), onclick: () => store.change(q => { q.frame.runs.splice(i, 1); }) }, icon('trash', 20))); })); }
      [...rows.children].forEach((r, i) => [...r.querySelectorAll('input')].forEach((inp, k) => { const v = F(d).runs[i]?.[k] ?? ''; if (inp.value !== v && document.activeElement !== inp) inp.value = v; }));
    });
    const add = c.button(tx('Add a run'), () => { store.change(d => { const r = d.route; if (!d.frame.runs.length && r?.seconds) d.frame.runs.push([r.date ? r.date.slice(0, 4) : '', fmtTime(r.seconds)]); d.frame.runs.push(['', '']); }); rows.lastChild?.querySelector('input')?.focus(); }, 'plus'); c.follow(d => { add.disabled = F(d).runs.length >= 12; add.title = add.disabled ? tx('There is room for {n} runs.', { n: 12 }) : ''; });
    const again = c.more(tx('Ran it more than once?'), tx('every year with its time on one frame'), el('p.hint', tx('List every year with its time. They all go on this one frame.')), rows, add); again.id = 'runs'; c.follow(d => { again.hidden = !d.route; if (F(d).runs.length) again.open = true; });
    // what does not fit
    const warn = el('div.warn', { hidden: true }), warns = () => {
      const w = state.frame?.warnings || [], better = state.frame?.better, lost = state.frame?.missing, other = !better?.font && state.frame?.other; warn.hidden = !w.length && !lost; const say = (l, k = 'text') => l.map(q => tx('\u201c{text}\u201d', { text: q[k].replace(/\u2003/g, ' ') })).reduce((s, t, i, a) => s + (i < a.length - 1 ? ', ' : tx(' and ')) + t), tiny = w.filter(q => q.slot !== 'runs' && q.slot !== 'facts' && !q.gone), out = w.filter(q => q.gone || q.slot === 'facts' && !q.short), short = w.filter(q => q.short), runs = w.some(q => q.slot === 'runs');
      warn.classList.toggle('calm', short.length === w.length && !lost); warn.replaceChildren(...(lost ? [el('p', tx('These letters cannot be printed: {letters}', { letters: [...lost].slice(0, 20).join(' ') }))] : []), ...(other ? [el('button.link', { type: 'button', onclick: () => store.change(d => { d.frame.font = other; }) }, tx('Use the letters \u201c{font}\u201d, they have them', { font: tx(FONTS[other]) }))] : []), ...(w.length ? [el('p', [tiny.length && tx('Too small to print at this size: {texts}.', { texts: say(tiny) }), out.length && tx('There is no room for {texts}.', { texts: say(out) }), short.length && tx('Written shorter to fit: {texts}.', { texts: say(short, 'short') }), runs && tx('Not all runs fit.'), better?.font ? '' : tiny.length ? tx('Use fewer letters, fine detail or a bigger size.') : tx('Fine detail or a bigger size has more room.')].filter(Boolean).join(' '))] : []),
        ...(better ? [el('button.link', { type: 'button', onclick: () => store.change(d => { if (better.font) d.frame.font = better.font; else d.size = better.size; }) }, better.font ? tx('Use the letters \u201c{font}\u201d, there it all fits', { font: tx(FONTS[better.font]) }) : tx('Make it {size} mm, there it all fits', { size: better.size }))] : []));
    }; p.when(warns);
    const sides = (() => { const all = { left: T('left', tx('Lower left')), right: T('right', tx('Lower right')), upperLeft: T('upperLeft', tx('Upper left')), upperRight: T('upperRight', tx('Upper right')), top: T('top', tx('Around the top')) }, box = el('div.stack', Object.values(all)); c.follow(d => { const one = isBlock(d) || d.shape === 'poster'; for (const k in all) all[k].hidden = !(one ? ['left'] : ['left', 'right', ...(d.shape === 'circle' ? ['top'] : ['upperLeft', 'upperRight'])]).includes(k); all.left.querySelector('label').textContent = one ? isSplit(d) ? tx('Line below the map') : tx('Line below the name') : tx('Lower left'); }); return box; })();
    const words = el('div.stack', el('div.stack', title, ideas), el('div.stack', sub, next), el('div.stack', flag, here), warn, numbers, lettering, again, c.more(tx('More about the text'), tx('your own words on the sides, miles, 5 APR or 5. 4.'), sides, el('h4', tx('Distances in')), units, el('h4', tx('Written as')), written));
    const none = el('div.stack', el('p', tx('This frame has no text.')), c.button(tx('Put text on the frame'), () => store.change(d => { d.frame.style = 'text'; }), 'text')); c.follow(d => { const on = !['none', 'slim'].includes(F(d).style); words.hidden = !on; none.hidden = on; });
    return [none, words];
  },

  // ---------------------------------------------------------------- shape, frame and size
  shape(p) {
    const { c } = p, F = d => d.frame, wide = d => !isBlock(d) && !['slim', 'none'].includes(F(d).style), size = c.group(tx('Size'), ...sizeGroup(p)); size.id = 'size'; c.follow(d => { size.firstChild.textContent = stepsOf(d).length > 1 ? tx('Size of one tile') : tx('Size'); });
    const shape = c.choice(tx('Shape'), { kind: 'cards.pics', columns: 4, options: Object.entries(SHAPES).map(([id, s]) => ({ id, label: tx(s.label), art: shapeArt(id) })), get: d => d.shape, set: (d, v) => { setShape(d, v); } });
    const style = c.choice(tx('Frame'), { kind: 'cards.pics.five', columns: 5, options: Object.entries(FRAMES).map(([id, s]) => ({ id, label: tx(s.label), title: tx(s.hint), art: frameArt(id) })), get: d => F(d).style, set: (d, v) => { d.frame.style = v; }, find: tx('border'), hide: (o, d) => o.id === 'plate' && d.style === 'line' });
    return [shape, size, c.group(tx('Frame'), style), el('div.stack', c.switch(tx('Coloured line around the map'), { get: d => F(d).line, set: (d, v) => { d.frame.line = v; }, when: d => F(d).style !== 'none' }), c.switch(tx('Double line'), { get: d => F(d).line === 'double', set: (d, v) => { d.frame.line = v ? 'double' : true; }, when: d => F(d).line && F(d).style !== 'none' }), c.switch(tx('Scale bar'), { get: d => hasScale(d), set: (d, v) => { d.frame.scale = v; }, when: d => d.shape === 'hexagon' && wide(d) }), c.switch(tx('Height profile'), { get: d => F(d).profile, set: (d, v) => { d.frame.profile = v; }, when: d => d.shape === 'poster' && !!d.route && wide(d) }))];
  },

  // ---------------------------------------------------------------- several tiles that make one picture
  tiles(p) { return tilesPart(p); },

  // ---------------------------------------------------------------- how much land
  area(p) {
    const { c, app } = p, { store, state } = app, change = store.change.bind(store), mi = d => d.units === 'mi', across = d => (d.area?.width || 1000) * timesWider(d), give = (d, w) => { if (d.area) d.area.width = Math.max(LEAST_WIDTH, +(w / timesWider(d)).toPrecision(7)); };      // all that is said is the land of the whole picture, also when it has several tiles
    let most = 4e5; const top = d => { if (d.border || across(d) > most) most = MOST_WIDTH; return Math.log(most / 1000); };      // once a whole country was open there is room for the next one; it never gets less while somebody slides
    const wide = c.slider(tx('Width of the map'), { min: Math.log(LEAST_WIDTH / 1000), max: top, step: 0.02, get: q => Math.log(across(q) / 1000), set: (q, v) => give(q, step(Math.exp(v) * 1000)), by: (v, way) => { let w = Math.exp(v) * 1000; for (let i = 0; i < 4; i++) w = next(w, way); return Math.log(w / 1000); }, show: (v, q) => tx('{far} across#width', { far: far(Math.exp(v) * 1000, mi(q)) }), read: (t, d) => { const m = parseFar(t.replace(/[^\d.,\s\p{L}-]/gu, '').replace(/^\D+/, ''), across(d), mi(d)); return m && Math.log(m / 1000); }, key: 'zoom', find: tx('zoom, larger, smaller') });
    const round = c.slider(tx('Land around the route'), { min: -0.3, max: 2.3, step: 0.02, nudge: 0.1, get: q => -Math.log2(q.zoom), set: (q, v) => { q.zoom = 2 ** -v; }, show: (v, q) => state.layout ? tx('{far} across', { far: far(state.layout.width * timesWider(q), mi(q)) }) : '', key: 'zoom', reset: 0, find: tx('zoom, larger, smaller') });
    c.follow(d => { wide.hidden = !d.area; round.hidden = !!d.area; }); p.when(() => c.sync());
    const much = howMuch(() => app.focus(), () => store.d.area ? across(store.d) : 0, w => change(d => give(d, w))); c.follow(() => much.show()); p.when(() => much.show());
    const refit = c.button(tx('Fit the route again'), () => change(d => { d.area = null; d.zoom = 1; d.turn = 0; }), 'whole'); c.follow(d => { refit.hidden = !(d.route && d.area); });
    // the outline of a country or a park: how it is shown
    const around = tx('neighbouring countries, neighbours, neighbors, around, borders, outline'), border = c.choice(tx('Border'), { kind: 'cards.pics', columns: 3, options: [['land', tx('Only the land')], ['line', tx('As a line')], ['none', tx('None#border')]].map(([id, label]) => ({ id, label, art: borderArt(id), find: id === 'line' ? around : '' })), get: d => d.border?.as === 'land' && d.style === 'line' ? 'line' : d.border?.as, set: (d, v) => { d.border.as = v; }, hide: (o, d) => o.id === 'land' && d.style === 'line' });
    const thick = lineThickness(c, store), ink = c.button(tx('Colour of the border'), () => app.pickColour(['route'], ink), 'drop'), near = c.switch(tx('Borders of the neighbours'), { get: d => !!d.border?.near, set: (d, v) => { d.border.near = v; }, when: hasAround, find: around }), more = el('p.hint', tx('The neighbours are there with \u201cAs a line\u201d or \u201cNone\u201d.'));
    const edge = c.group(tx('Border'), border, more, near, thick, ink); edge.id = 'border'; edge.dataset.find = tx('country, state, region, national park, borders, outline, only the land'); c.follow(d => { more.hidden = typeof d.border?.near !== 'boolean' || hasAround(d); edge.hidden = !d.border || d.style === 'city'; thick.hidden = ink.hidden = !!d.route || !hasOthers(d) && d.border?.as !== 'line' && !(d.style === 'line' && d.border?.as === 'land'); });
    const all = c.button(tx('Show the whole area again'), () => change(d => { d.area = wholeLand(d) || d.area; }), 'whole'); c.follow(d => { all.hidden = !!d.route || !wholeLand(d); });
    return [much.box, edge, wide, round, el('div.btns', c.button(tx('Move it on the map'), () => app.openMap('area'), 'map'), refit, all), c.slider(tx('Turn'), { min: -180, max: 180, step: 1, nudge: 15, get: d => d.turn, set: (d, v) => { d.turn = Math.abs(v) < 3 ? 0 : v; }, show: v => v ? `${v}\u00b0` : tx('north up'), read: t => /^[^\d]*$/.test(t) ? 0 : parseNumber(t, 45), key: 'turn', reset: 0, find: tx('rotate, north') })];
  },

  // ---------------------------------------------------------------- the run
  route(p) {
    const { c, app } = p, { store } = app, card = el('div.route-card'); let seen;
    const values = runValues(p);
    c.follow(d => {
      const r = d.route, key = r && JSON.stringify([r.lines, r.ele?.length]);
      if (key === seen) return; seen = key;
      card.replaceChildren(...(r ? [r.ele?.length > 8 ? profileArt(r.ele) : el('div.profile'), values,
        el('div.btns', c.button(tx('Edit on the map'), () => app.openMap('draw'), 'draw'), c.button(tx('Other file'), () => app.chooseFile(), 'upload'))] : [el('p', tx('This map has no route yet.')), el('div.btns', c.button(tx('Upload a run'), () => app.chooseFile(), 'upload'), c.button(tx('Bring your run'), () => findRun(app), 'search'), c.button(tx('Draw a route'), () => app.openMap('draw'), 'draw'))]));
    });
    const hide = c.switch(tx('Hide where I live'), { id: 'trim-field', get: d => d.trim > 0, set: (d, v) => { d.trim = v ? 300 : 0; }, hint: tx('Leaves out the start and the finish of the line, so nobody sees your street, not even in a link you share.'), find: tx('home, privacy, start, finish') }), ends = c.slider(tx('How much to hide'), { min: 50, max: 1500, step: 50, nudge: 50, get: d => Math.max(50, d.trim), set: (d, v) => { d.trim = v; }, show: v => `${num(v)} m`, read: t => parseNumber(t, 300), key: 'trim' }), nothing = el('p.hint', { role: 'status' }), thick = lineThickness(c, store);
    const ink = c.button(tx('Colour of the route'), () => app.pickColour(['route'], ink), 'drop'), lost = clashNote(app, c, q => q.what === 'route'), line = el('div.stack', hide, ends, nothing, thick, ink, lost); p.when(lost.look);
    c.follow(d => { line.hidden = !d.route; ends.hidden = !d.trim; nothing.textContent = d.route && d.trim && !trimEnds(unpackRoute(d.route), d.trim).length ? tx('The whole line is that close, so nothing of it is left.') : ''; nothing.hidden = !nothing.textContent; });
    return [card, line];
  },

  // ---------------------------------------------------------------- names on the map
  names(p) {
    const { c, app } = p, { store, state } = app, N = d => d.names, list = el('div.name-list'); let all = false, editing = null, was = '', order = new Map(), where = '';
    const show = force => {
      const s = state.names; if (!s) { list.replaceChildren(el('p.hint', tx('Suggestions appear here once the map is ready.'))); was = ''; return; }
      // The list keeps its order while names are switched on and off, so the next click meets the name it was meant for. Only another map sorts it again.
      const d = store.d, land = JSON.stringify([d.route?.lines, d.area, d.shape, d.zoom, N(d).lang]), has = r => r.on || !!r.no; if (land !== where) { where = land; order = new Map(); all = false; } if (!order.size) s.list.slice().sort((a, b) => has(b) - has(a)).forEach((r, i) => order.set(r.id, i)); else for (const r of s.list) if (!order.has(r.id)) order.set(r.id, r.id.startsWith('own:') || r.id.startsWith('mark:') ? -order.size : order.size);
      const rows = s.list.slice().sort((a, b) => order.get(a.id) - order.get(b.id)), key = JSON.stringify([rows.map(r => [r.id, r.name, r.on, r.no]), all, d.units]); if ((key === was && !force) || (editing && !force)) return; was = key;
      const last = rows.findLastIndex(has), seen = rows.slice(0, all ? 99 : Math.max(10, last + 3));
      list.replaceChildren(...seen.map(r => {
        const i = el('input', { type: 'checkbox', checked: has(r), 'aria-label': tx('Show {name}', { name: r.name }), onchange: () => tickName(app, r, i.checked) });
        const edit = () => { editing = r.id; const f = el('input', { type: 'text', value: r.name, maxLength: 60, spellcheck: false, 'aria-label': tx('Name') }), done = keep => { if (editing !== r.id) return; editing = null; if (keep) rename(app, r.id, r.name, f.value.trim()); show(true); }; f.onblur = () => done(true); f.onkeydown = e => { if (e.key === 'Enter') done(true); if (e.key === 'Escape') { e.stopPropagation(); done(false); } }; row.replaceChildren(f); f.focus(); f.select(); };
        const row = el('div.name', el('label', i, el('span', el('b', r.name), el('small', r.no ? said(r.no) : aboutName(r, store.d.units === 'mi')))), r.id.startsWith('own:') ? el('button.icon', { type: 'button', title: tx('Delete'), 'aria-label': tx('Delete {name}', { name: r.name }), onclick: () => store.change(d => { d.names.own = d.names.own.filter(q => 'own:' + q.id !== r.id); }) }, icon('trash', 19)) : null, el('button.icon', { type: 'button', title: tx('Rename'), 'aria-label': tx('Rename {name}', { name: r.name }), onclick: edit }, icon('edit', 19))); return row;
      }), rows.length > seen.length ? el('button.link', { type: 'button', onclick: () => { all = true; show(true); } }, tx('Show all {n} names', { n: rows.length })) : '', rows.length ? '' : el('p.hint', tx('There are no names in this area. Add your own above.')));
    };
    c.follow(() => show()); p.when(() => show());
    // add: a place found by its name, or any words put on the map with a click
    const q = el('input', { type: 'text', id: 'add-name', placeholder: tx('Town, hut, your own words'), maxLength: 60, autocomplete: 'off', spellcheck: false, oninput: () => look(), onkeydown: e => { if (e.key !== 'Enter') return; e.preventDefault(); const t = q.value.trim().toLowerCase(); if (t) (best?.t === t ? best.b : found.querySelector('.own'))?.click(); } }), found = el('div.found'); let ask, best = null;
    const put = (text, lon, lat) => { store.change(d => { d.names.own.push({ id: Math.random().toString(36).slice(2, 8), text, lon, lat, kind: 'dot' }); }); q.value = ''; found.replaceChildren(); };
    const own = t => el('button.own', { type: 'button', onclick: () => app.placeText(t, (lon, lat) => put(t, lon, lat)) }, icon('target', 19), el('span', el('b', tx('Put \u201c{t}\u201d on the map', { t })), el('small', tx('then {tap} the spot in the 3D view', { tap: Tap.toLowerCase() }))));
    const look = debounce(async () => {
      const t = q.value.trim(); ask?.abort(); best = null; if (!t) { found.replaceChildren(); return; } found.replaceChildren(own(t)); if (t.length < 2 || !state.layout) return; const { signal } = ask = new AbortController(), near = state.layout.center;
      const row = o => { const inside = app.inMap(o.lon, o.lat), b = el('button', { type: 'button', class: inside ? '' : 'off', onclick: () => inside ? put(o.name, o.lon, o.lat) : toast(tx('{name} lies outside this map. Show more land first, in the part \u201c{part}\u201d.', { name: o.name, part: tx('Map area') })) }, icon('names', 19), el('span', el('b', o.name), el('small', inside ? o.detail || kind(o.kind || 'place') : `${o.detail ? o.detail + ', ' : ''}${tx('outside this map')}`))); if (inside && !best && o.name.toLowerCase() === t.toLowerCase()) best = { t: t.toLowerCase(), b }; return b; };
      // first the words as they are, then what this map already contains, then the search on the internet
      const here = await app.engine.ask('find', { q: t, lang: store.d.names.lang }).then(r => r.found, () => []); if (signal.aborted) return;
      const show = (more, last = '') => { const all = [...here, ...more.filter(o => !here.some(h => distM([h.lon, h.lat], [o.lon, o.lat]) < 300)).slice(0, here.length ? 3 : 5)], on = all.filter(o => app.inMap(o.lon, o.lat)); best = null; found.replaceChildren(own(t), ...on.map(row), last, ...on.length ? [] : all.slice(0, 2).map(row)); };      // places elsewhere only tell why they cannot be added
      const deeper = note => el('button', { type: 'button', onclick: async e => { e.currentTarget.querySelector('small').textContent = tx('searching'); const r = await lookUp(t, { near, limit: 5, signal, lang, all: true }).catch(() => null); if (!signal.aborted) show(r || [], r?.length ? '' : deeper(r ? tx('nothing found, try another spelling') : tx('the search does not answer right now'))); } }, icon('search', 19), el('span', el('b', tx('Search for \u201c{t}\u201d', { t })), el('small', note)));
      show([], t.length > 2 ? deeper(tx('in OpenStreetMap')) : ''); if (t.length < 3) return; try { const r = await searchPlace(t, { near, limit: 5, signal, lang, slow: o => o.length && show(o, deeper(tx('in OpenStreetMap'))) }); if (!signal.aborted && r.length) show(r, r.some(o => app.inMap(o.lon, o.lat)) ? '' : deeper(tx('in OpenStreetMap'))); } catch { /* the button above still works */ }
    }, 260);
    // The slider shows how many names really stand on the map, and while the map is being made how many somebody asked for. Names that were ticked, moved or added stay when it goes down, as long as others can go.
    let asked = null; const here = () => state.names?.list.filter(r => r.on && !r.stand) || [], heard = () => { const s = state.names; if (s?.count === N(store.d).count) asked = null; }; p.when(heard);
    const want = (d, v) => { if (v === null) { asked = d.names.count = null; return; } const stay = here().filter(r => r.own || d.names.on[r.id]), own = stay.filter(r => r.own).length; asked = v = Math.max(v, own); d.names.count = Math.max(0, v - stay.length); for (const r of stay.filter(r => !r.own).slice(v - own)) { d.names.on[r.id] = false; delete d.names.move[r.id]; } };
    const count = c.slider(tx('How many names'), { min: 0, max: d => Math.max(30, 6 * stepsOf(d).length), step: 1, get: d => asked ?? (state.names ? here().length : (N(d).count ?? 6) + N(d).own.length), set: want, show: (v, d) => N(d).count === null ? tx('{n}, chosen for you', { n: v }) : v, key: 'count', reset: null, isReset: d => N(d).count === null });
    const room = el('p.hint', { hidden: true }), fits = () => { const s = state.names, n = here().length; room.hidden = !s?.short || s.count !== N(store.d).count; if (!room.hidden) room.textContent = s.short === 'list' ? tx('There are no more names in this area. You can add your own below.') : !n ? tx('No name has room here. A larger piece or smaller names make room for more.') : n === 1 ? tx('Only one name has room here. A larger piece or smaller names make room for more.') : tx('{n} names have room here. A larger piece or smaller names make room for more.', { n }); }; c.follow(fits); p.when(fits);
    const few = el('p.hint', tx('Signs cover the houses behind them, so a resin city starts without names. Add the ones that matter.')); c.follow(d => { few.hidden = !(DETAIL[d.detail].resin && d.style === 'city'); });
    return [few, el('p.hint', tx('Drag a name in the 3D view to move it. {Tap} it to change it.', { Tap })), count, room, c.slider(tx('Size of the names'), { min: 0.7, max: 2, step: 0.05, nudge: 0.1, get: d => N(d).size, set: (d, v) => { d.names.size = v; }, show: v => `${Math.round(v * 100)}\u202f%`, key: 'nsize', reset: 1 }),
      c.group(tx('Add a name to the map'), el('label.sr', { for: 'add-name' }, tx('Add a name to the map')), q, found), c.group(tx('Names on this map'), list, c.button(tx('Put all names back in place'), () => store.change(d => { d.names.move = {}; }), 'undo', 'quiet')),
      c.more(tx('More about names'), tx('heights of peaks, signs, language'), c.switch(tx('Heights of the peaks'), { get: d => N(d).heights, set: (d, v) => { d.names.heights = v; } }), c.switch(tx('Marks for peaks and places'), { get: d => d.show.markers, set: (d, v) => { d.show.markers = v; } }), c.group(tx('What carries the names'), c.choice(tx('What carries the names'), { options: Object.entries(SIGNS).map(([id, s]) => ({ id, label: tx(s.label), title: tx(s.hint) })), get: d => signOf(d, detailOf(d)), set: (d, v) => { d.names.sign = v; d.names.plates = false; } })), c.switch(tx('Names in capitals'), { get: d => N(d).caps !== false, set: (d, v) => { d.names.caps = v ? null : false; } }), c.select(tx('Language of the names'), { options: LANGS, get: d => N(d).lang, set: (d, v) => { d.names.lang = v; d.names.text = {}; } }))];
  },

  // ---------------------------------------------------------------- buildings that stand out
  places(p) { const g = placesGroup(p.c, p.app); p.when(g.show); return [g.box]; },

  // ---------------------------------------------------------------- how fine it is printed
  detail(p) {
    const { c, app } = p, { store } = app, detail = {}, both = split(app), cast = resinPart(p); p.when(both.show);
    const cards = el('div.details', { role: 'radiogroup', 'aria-label': tx('Quality') }, ['fine', 'standard', 'resin'].map(id => { const i = el('input', { type: 'radio', name: 'detail', value: id, onchange: () => store.change(d => { setDetail(d, id, mine().plate ? mine().nozzles : undefined); }) }), cost = el('b.cost.tally'), facts = el('small.tally'); detail[id] = { i, cost, facts }; return el('label.detail', i, el('span.top', el('b', level(id)), cost), el('span', { fine: tx('In colour, printed with a 0.2 mm nozzle: small houses, narrow streets and small letters stay sharp.'), standard: tx('In colour, printed with the common 0.4 mm nozzle. Bolder shapes, much quicker and cheaper. Good for mountains and for big pieces.'), resin: tx('From a resin (SLA) printer: single windows, towers and roof tiles, all in one colour. The route, the water and other coloured parts are printed on their own and glued in.') }[id]), facts); }));
    const show = () => { const d = store.d; for (const k in detail) { const e = app.estimate(k), q = detail[k]; q.i.checked = d.detail === k; q.cost.textContent = e ? tx('about {price}', { price: money(e.price) }) : ''; q.facts.textContent = needsText(e); } };
    c.follow(show); p.when(show); c.follow(d => { cast.hidden = !DETAIL[d.detail].resin; }); return [cards, both.all, cast];
  },

  // ---------------------------------------------------------------- the back
  back(p) {
    const { c, app } = p, hold = el('p.hint'), long = el('div.warn', { hidden: true }), source = el('p.hint'); p.when(() => { const { tooLong, missing, credit = true } = app.state.back || {}; source.textContent = credit ? tx('Small letters at the bottom name the source of the map. Its free licence asks for that.') : tx('There is no room on this back to name the source of the map. Its free licence asks for that, so name it beside the piece: map data from OpenStreetMap.'); long.hidden = !tooLong && !missing; long.replaceChildren(...[tooLong && tx('This message does not fit on the back. Use fewer words, a bigger size or fine detail.'), missing && tx('These letters cannot be printed: {letters}', { letters: [...missing].slice(0, 20).join(' ') })].filter(Boolean).map(t => el('p', t))); });
    c.follow(d => { hold.textContent = { nail: tx('A hidden slot in the back. One nail or screw in the wall holds it flat.'), magnets: d.back === 'magnets' ? { 4: tx('Four holes for round magnets, 10 mm wide and 2 mm thick.'), 2: tx('Two holes for round magnets, 10 mm wide and 2 mm thick.'), 1: tx('One hole for a round magnet, 10 mm wide and 2 mm thick.') }[magnets(layout(d)).length] : '', stand: tx('Two small feet, printed on their own, hold it upright.'), plain: tx('A flat back, for glue or adhesive strips.') }[d.back]; });
    const lines = el('p.hint', { hidden: true }, tx('There is room for {n} lines. The ones below are left out.', { n: 7 })), words = c.note(tx('A personal message'), { get: d => d.message, set: (d, v) => { d.message = v; }, placeholder: tx('For Dad, with love. Christmas 2026'), key: 'message', id: 'message-field', hint: tx('It is cut into the back and costs nothing.') }), box = words.querySelector('textarea'); box.addEventListener('input', () => { lines.hidden = box.value.split('\n').length < 8; });
    return [words, lines, long, source, c.group(tx('How it stays up'), c.choice(tx('How it stays up'), { options: [{ id: 'nail', label: tx('Nail slot') }, { id: 'magnets', label: tx('Magnet holes'), title: tx('Holes for 10 x 2 mm magnets') }, { id: 'stand', label: tx('Desk stand') }, { id: 'plain', label: tx('Nothing') }], get: d => d.back, set: (d, v) => { d.back = v; } }), hold)];
  },

  // ---------------------------------------------------------------- order it, print it, share it
  get(p) {
    const { c, app } = p, { store } = app, need = el('div.need.tally'), inside = el('p.hint'), cost = el('b.tally'), why = el('p.hint.tally'), resin = d => !!DETAIL[d.detail].resin, stand = () => { const b = c.button(tx('Desk stand'), () => app.download('stand'), 'download'); c.follow(d => { b.hidden = d.back !== 'stand'; }); return b; };
    const show = () => { const d = store.d, e = app.estimate(d.detail), plan = app.plan(); cost.textContent = e ? tx('about {price}', { price: money(e.price) }) : ''; inside.textContent = onlyResin(e) ? tx('Inside: the map for the resin printer (STL) and a guide.') : tx('Inside: the map for the resin printer (STL), the frame and the coloured parts (3MF), a small fit test, a plan of the parts and a guide for putting it together.'); why.hidden = !e; why.textContent = e ? tx('What makes the price: {facts}. A smaller piece, fewer colours or a simpler quality cost less.', { facts: needsText(e) }) : ''; need.replaceChildren(...(resin(d) ? [el('span', el('i', { style: { background: colorsOf(d).resin } }), tx('Resin'))] : []), ...(plan ? plan.groups.map(g => el('span', el('i', { style: { background: g.color } }), filament(g.name))) : [])); }; c.follow(show); p.when(show);
    const flat = el('div.stack', el('div.btns', c.button(tx('3MF with all colours'), () => app.download('3mf'), 'download'), c.button(tx('STL, one per colour'), () => app.download('stl'), 'download'), stand()), el('p.hint', tx('The 3MF opens in Bambu Studio, OrcaSlicer and PrusaSlicer. No supports needed.')));
    const zip = el('div.stack', el('div.btns', c.button(tx('All files (ZIP)'), () => app.download('3mf'), 'download'), stand()), inside), needs = el('h4'); c.follow(d => { zip.hidden = !resin(d); flat.hidden = resin(d); needs.textContent = resin(d) ? tx('Resin and filaments') : tx('Filaments'); });
    const several = tileFiles(p), free = el('p.hint', FREE); c.follow(d => { free.hidden = !d.route; }); const order = el('div.way-to', el('div.row', el('h4', tx('Have it printed')), cost), el('p', tx('Put it in the basket. From there you order it, alone or together with other maps, and see how they look on a wall.')), putButton(app), why, free);
    const self = el('div.way-to', el('div.row', el('h4', tx('Print it yourself')), el('b', tx('free'))), el('p', tx('For your own 3D printer, or for a friend who has one.')), printerLines(p), flat, zip, several, needs, need); self.id = 'files';
    const paint = el('div.stack', el('h4', tx('Then paint it')), el('p', tx('The painting plan has the paints, the brushes and every step with a picture.')), el('div.btns', c.button(tx('Painting plan'), () => app.paintPlan(), 'brush'))); c.follow(d => { paint.hidden = !painted(d); }); self.append(paint);
    const share = c.group(tx('Show it to someone'), el('div.btns', c.button(tx('Share the link'), () => app.share(), 'link'), c.button(tx('Save a picture'), () => app.download('png'), 'camera'), c.button(tx('Use with Claude'), () => claudeBox(app), 'plug')), el('p.hint', tx('The link opens exactly this map. Whoever gets it can print it or change it.')));
    return [order, self, share];
  },
};

/** The sizes as pictures beside a sheet of paper, any width in millimetres, and what makes the print cheaper. */
function sizeGroup(p) {
  const { c, app } = p, { store, state } = app, sizes = el('div'), fit = el('p.hint'), wide = el('div.stack.wide', { hidden: true }), cheaper = el('div.savings.tally', { hidden: true });
  let shape; c.follow(d => { if (shape === d.shape) return; shape = d.shape; const mark = c.syncs.length, box = c.choice(tx('Size'), { kind: 'cards.pics.sizes', columns: 3, options: sizesOf(shape).map(s => ({ id: s.mm, label: tx(s.label), hint: `${num(s.mm / 10, 1)} cm`, art: sizeArt(shape, s.mm) })), get: q => q.size > LARGEST[shape] - 8 ? LARGEST[shape] : q.size, set: (q, v) => { q.size = +v; if (+v === LARGEST[shape]) q.size = onLargest(q, app.estimate(q.detail)).size; } }), any = exact(LARGEST[shape]); box.append(el('button.opt', { type: 'button', onclick: () => p.show('tiles') }, el('span.art', planArt({ ...d, shape: shape === 'circle' ? 'hexagon' : shape }, shape === 'square' || shape === 'poster' ? [[0, 0], [1, 0], [0, 1], [1, 1]] : [[0, 0], [1, 0], [0, 1]])), el('span.t', el('b', tx('Larger still')), el('small', tx('several tiles'))))); p.sizeSync = c.syncs.splice(mark); sizes.replaceChildren(box, any); }); c.follow(d => p.sizeSync?.forEach(f => f(d)));
  /** Of several tiles together somebody wants to know, and to say, how wide the whole picture is. */
  function exact(most) {
    const k = d => stepsOf(d).length > 1 ? wholeOf({ ...d, size: 100 }).w / 100 : 1, e = c.slider(tx('Exact width'), { min: d => SMALLEST * k(d), max: d => most * k(d), step: 1, nudge: 5, get: d => Math.round(d.size * k(d)), set: (d, v) => { d.size = Math.max(SMALLEST, Math.min(most, Math.round(v / k(d)))); }, show: v => `${num(v / 10, 1)} cm`, read: inMm, beyond: wider, key: 'size' }), name = e.querySelector('label');
    c.follow(d => { name.textContent = stepsOf(d).length > 1 ? tx('Exact width of the whole picture') : tx('Exact width'); }); return e;
  }
  /** What somebody typed, in mm. The page speaks of cm, so a bare number means cm, unless no picture could be as large as that. */
  function inMm(t) { const v = parseNumber(t, 200); return v == null ? undefined : /mm\s*$/i.test(t) ? v : /[\d\s]m\s*$/i.test(t) ? v * 1000 : /cm\s*$/i.test(t) || v <= 140 ? v * 10 : v; }
  /** A width that no single tile can have: the ready arrangements that make it, each with its size and price. */
  function wider(mm) {
    const now = JSON.stringify([mm, store.d]); if (!wide.hidden && now === shownFor) return; shownFor = now;      // leaving the field to press one of these asks once more
    const d = structuredClone(store.d); if (d.shape === 'circle') setShape(d, 'hexagon'); const most = LARGEST[d.shape], all = arrangements(d).filter(a => a.id !== 'one').map(a => ({ a, k: wholeOf({ ...d, size: 100, tiles: a.steps }).w / 100 })), top = Math.max(...all.map(w => w.k)), fits = all.filter(w => mm / w.k <= most && mm / w.k >= 100), n = num(mm / 10, 0);
    const lay = (q, { a, k }) => { if (q.shape !== d.shape) setShape(q, d.shape); q.size = Math.round(Math.min(most, mm / k)); arrange(q, a.id, 'finer'); return q; }, list = (fits.length ? fits : all.filter(w => w.k === top)).slice(0, 3);
    wide.replaceChildren(el('p', fits.length ? tx('A picture {n} cm wide is made of several tiles. They are joined at the back:', { n }) : tx('For {n} cm start with this one and add more tiles with the + signs:', { n })), el('div.choice.cards.pics.plans', { role: 'group', 'aria-label': tx('Ready arrangements'), style: { '--n': 3 } }, list.map(w => planCard(app, d, w.a, lay(structuredClone(store.d), w), () => { store.change(q => { lay(q, w); }); undoable(store, togetherText(store.d)); }))));
    wide.hidden = false; setTimeout(() => wide.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 40);
  }
  let shownFor = ''; c.follow(d => { if (!wide.hidden && !shownFor.endsWith(JSON.stringify(d) + ']')) wide.hidden = true; });
  const show = () => {
    const d = store.d, plan = app.plan(), e = app.estimate(d.detail), most = onLargest(d, e); fit.replaceChildren(stepsOf(d).length > 1 ? tx('Each tile: {size}, {like}.', { size: sizeText(oneTile(d)), like: likeText(d.size) }) + ' ' : `${sizeText(oneTile(d))}, ${likeText(d.size)}. `, el('span.tally', onlyResin(e) ? '' : fitsHere(app) || (most.fits ? said(printersFor(d, e)) : [tx('With so many colours it is a little too wide for the largest printer, because their colour tower needs room beside it.'), ' ', el('button.link', { type: 'button', onclick: () => store.change(o => { o.size = most.size; }) }, tx('Make it {size} cm wide', { size: num(most.size / 10, 1) }))])));
    const s = state.savings?.key === JSON.stringify(d) ? state.savings.list : state.savings && state.busy ? null : []; if (s) { cheaper.hidden = !s.length; cheaper.replaceChildren(el('h4', tx('Make it cheaper')), ...s.map(o => el('button', { type: 'button', onclick: () => { const was = structuredClone(store.d); store.change(q => { Object.assign(q, o.set); }); toast(o.size ? tx('Now {size} cm wide.', { size: num(o.size / 10, 1) }) : o.roofs ? tx('Roofs and walls have one colour now.') : tx('Now with {n} filaments.', { n: o.colours }), { action: tx('Undo'), onaction: () => store.change(q => { for (const k in o.set) q[k] = was[k]; }) }); } }, el('b', o.size ? stepsOf(d).length > 1 ? tx('Tiles of {a} cm instead of {b}', { a: num(o.size / 10, 1), b: num(d.size / 10, 1) }) : tx('{a} cm instead of {b}', { a: num(o.size / 10, 1), b: num(d.size / 10, 1) }) : o.roofs ? tx('Roofs in the colour of the walls') : tx('{n} filaments instead of {m}', { n: o.colours, m: plan?.groups.length })), el('span', tx('about {price}', { price: money(state.prices.whole({ ...d, ...o.set }, o).price) }))))); }
  }; c.follow(show); p.when(show); onMine(show);
  return [el('p.hint', tx('The dashed line is a sheet of A4 paper.')), sizes, wide, fit, cheaper];
}

/** What the numbers of a run say: distance, climb, the date or the first and the last day, and the time as fields, and the length of a race that is nearly this long. pre: the beginning of their ids; only(d): which numbers are wanted, else all. */
export function runValues(p, pre = '', only = null) {
  const { c, app } = p, { store, state } = app, change = store.change.bind(store);
  const field = (label, i) => { const cap = el('span', label); return { cap, i, e: el('label', cap, i) }; }, put = (i, v) => { if (document.activeElement !== i) i.value = v; }, bad = say => { toast(say, { bad: true }); document.activeElement?.blur?.(); c.sync(); };
  const measured = r => Math.round(unpackRoute(r).reduce((s, l) => s + lineLength(l), 0) / 10) / 100, setKm = v => change(d => { if (d.route) d.route.km = v || measured(d.route); }, 'km');
  const km = field(tx('Distance'), el('input', { type: 'text', id: pre + 'km-field', inputMode: 'decimal', maxLength: 12, onchange: () => { const { route: r, units } = store.d, t = km.i.value, k = /mi(les)?\s*$/i.test(t) ? KM : /km\s*$/i.test(t) ? 1 : /[\d\s]m\s*$/i.test(t) ? 0.001 : units === 'mi' ? KM : 1, v = parseNumber(t, (r?.km || 10) / k), n = k > 1 ? 100 : 1e4; if (v === undefined || v < 0 || v * k > 40000) bad(tx('Write the distance like 42.2.')); else setKm(v && Math.round(v * k * n) / n); } }));      // whoever writes a unit means it, whatever the map counts in
  const up = field(tx('Climb'), el('input', { type: 'text', id: pre + 'climb-field', inputMode: 'numeric', maxLength: 12, onchange: () => { const { route: r, units } = store.d, t = up.i.value, k = /ft\s*$/i.test(t) ? 3.28084 : /[\d\s]m\s*$/i.test(t) ? 1 : units === 'mi' ? 3.28084 : 1, v = parseNumber(t, (r?.climb || 1000) * k); if (v === undefined || v < 0 || v > 600000) bad(tx('Write the climb like 850.')); else { change(d => { if (d.route) d.route.climb = v === null ? null : Math.round(v / k * 100) / 100; }, 'climb'); if (v === null) app.measure(); } } }));
  const race = el('div.ideas', { hidden: true });
  const time = el('input', { type: 'text', id: pre + 'time-field', inputMode: 'text', placeholder: 'h:mm:ss', maxLength: 12, onchange: () => { const v = parseTime(time.value, store.d.route?.km); if (v === undefined) { toast(tx('Write the time like 4:05:30.'), { bad: true }); time.value = store.d.route?.seconds ? fmtTime(store.d.route.seconds) : ''; return; } change(d => { if (d.route) d.route.seconds = v; }, 'time'); } });
  // The date, or from - to: the switch below it brings the second field. These numbers stand in several parts, and all of them know the same (span). on: what somebody chose with the switch; waits: a last day that the map
  // cannot have yet, because there is no first one or it is the same one; guess: the last day is only the day after the first one, nobody has chosen it; before: the last day that was there when the switch was turned
  // off; n: how often somebody else changed the days. was: both days before a field was touched.
  const span = app.span ||= { on: null, waits: '', guess: false, before: '' }; let was = null; const days = () => { const r = store.d.route; return { date: r?.date || '', until: r?.until || span.waits }; }, write = ({ date, until }) => { span.waits = until && !(date && until > date) ? until : ''; span.mine = true; if (!change(d => { if (d.route) Object.assign(d.route, { date, until }); }, 'date')) c.sync(); span.mine = false; };
  const dayField = (id, last) => {
    let rest = 0, next = null; const other = last ? 'date' : 'until', now = () => { clearTimeout(rest); const q = next; next = null; if (q && q.n === span.n) write(q); };
    const i = el('input', { type: 'date', id: pre + id, min: '1900-01-01', max: '2100-01-01', onkeydown: () => { i.typing = true; }, onfocus: () => { i.typing = false; was = days(); if (last && span.guess) was.until = ''; }, onblur: () => { if (i.value.startsWith('00')) set('20' + i.value.slice(2)); now(); i.typing = false; was = null; c.sync(); }, onchange: () => set() });      // a year of two figures is one of ours
    // While a year is being typed, it is always one from long ago. On the way from 28 July to 3 August the field says 3 July for a moment: the other day only gives way when the typing rests or the field is left.
    const set = (v = i.value) => { clearTimeout(rest); next = null; if (i.validity.badInput || v && (v < '1900' || v > i.max)) return; if (last) { span.on = true; span.guess = false; } next = { ...moveDay(was || days(), last, v), n: span.n }; if (i.typing && was?.[other] && next[other] !== was[other]) rest = setTimeout(now, 1200); else now(); }; return i;
  }, date = dayField('date-field', false), until = dayField('until-field', true);
  until.addEventListener('click', () => { const q = days(); if (!q.date || q.until || until.validity.badInput) return; until.value = dayAfter(q.date); span.guess = true; write({ ...q, until: until.value }); });      // its calendar opens in the right month
  // A date field that is written to while the browser moves the cursor, into it or on to the month, loses it. So this waits until the browser is done, and leaves a field alone in which somebody types.
  let due = 0, n = 0; const show = () => { due = 0; const two = days(), other = n !== span.n, least = two.date || date.min; n = span.n; for (const [i, v] of [[date, two.date], [until, two.until]]) if (!i.typing && (other || !i.validity.badInput && i.value !== v)) i.value = v; if (!until.typing && until.min !== least) until.min = least; }, later = () => { due ||= setTimeout(show); };
  const some = el('input', { type: 'checkbox', role: 'switch', id: pre + 'days-field', onchange: () => { const q = days(), on = span.on = some.checked; if (!on) span.before = span.guess ? '' : q.until; span.guess = on && !(span.before > q.date); write({ date: q.date, until: !on || !q.date ? '' : span.guess ? dayAfter(q.date) : span.before }); } }), count = el('small', { role: 'status' }), turn = el('label.switch', { 'data-find': tx('from, to, first day, last day') }, el('span', el('b', tx('Several days')), count), some);
  /** A marked trail that nobody walks in a day has both fields from the beginning. */
  const long = r => { const f = store.first.route, t = app.readyOf?.(); return !!f && !f.date && f.lines[0] === r.lines[0] && (t ? t.kind === 'long' : f.km >= 150); };
  // a value counts as soon as it is complete, not only when the field is left
  for (const [i, full] of [[time, /^\d{1,3}:[0-5]\d:[0-5]\d$/], [km.i, /^[1-9]\d{0,3}([.,]\d{1,3})?$/], [up.i, /^[1-9]\d{1,4}$/]]) i.addEventListener('input', debounce(() => { if (i.isConnected && full.test(i.value.trim())) i.dispatchEvent(new Event('change')); }, 800));
  const when = el('label', el('span', tx('Finish time')), time), day = el('label', el('span'), date), end = el('label', el('span', tx('To#day')), until), grid = el('div.facts', km.e, up.e, day, end, turn, when);
  c.follow(d => {
    const r = d.route, mi = d.units === 'mi', l = only?.(d); if (l) { km.e.hidden = !l.includes('km') && !l.includes('pace'); up.e.hidden = !l.includes('climb'); when.hidden = !l.includes('time') && !l.includes('pace'); day.hidden = !l.includes('date'); }
    const now = [store.first, r?.lines[0], r?.date, r?.until]; if (!span.seen || now.some((v, i) => v !== span.seen[i])) { if (!span.mine) Object.assign(span, { on: null, waits: '', guess: false, before: '', n: (span.n || 0) + 1 }); span.seen = now; }      // another map, a file, or a step back
    if (r) {
      const two = days(), on = !!two.until || (span.on ?? long(r)); some.checked = on; day.firstChild.textContent = on ? tx('From#day') : tx('Date'); end.hidden = !on || day.hidden; turn.hidden = day.hidden; if ((when.nextSibling === turn) === on) grid.insertBefore(when, on ? null : turn);      // the time stands beside a single date, and below two of them
      count.textContent = !on ? tx('from \u2013 to') : two.date && two.until ? span.waits ? tx('One day') : tx('{n} days', { n: daysOf(two) }) : two.date ? tx('Choose the last day') : two.until ? tx('Choose the first day') : tx('Choose the first and the last day');
      put(time, r.seconds ? fmtTime(r.seconds) : ''); if (day.hidden) date.typing = false; if (end.hidden) until.typing = false; later(); km.cap.textContent = mi ? tx('Distance in miles') : tx('Distance in km'); up.cap.textContent = mi ? tx('Climb in feet') : tx('Climb in metres'); up.i.placeholder = state.looking ? tx('measuring') : tx('unknown');
      const say = v => mi ? num(v / KM, 1) : number(kmText(v)); put(km.i, r.km == null ? '' : say(r.km)); put(up.i, r.climb == null ? '' : num(mi ? r.climb * 3.28084 : r.climb));
      const q = RACES.find(q => r.km > q[1] && r.km < q[2] && say(q[0]) !== say(r.km)); race.hidden = !q; if (l && km.e.hidden) race.hidden = true; if (q) race.replaceChildren(el('span', tx('Suggestion')), el('button', { type: 'button', onclick: () => setKm(q[0]) }, `${say(q[0])} ${mi ? 'mi' : 'km'}${q[3]}`));
    }
  });
  return el('div.run-values', grid, race);
}

/** Renames a name of the map, wherever it comes from. An empty one gets its first name back. */
export function rename(app, id, was, name, key) {
  if (name === was) return; const b = id.startsWith('mark:') && app.state.places?.list.find(q => 'mark:' + q.id === id);
  app.store.change(d => { const o = d.names.own.find(q => 'own:' + q.id === id); if (o) { if (name) o.text = name; } else if (b) setMark(d, b, { name }); else if (name) d.names.text[id] = name; else delete d.names.text[id]; }, key);
}

/** One spot of the map in two levels of detail, with a line between them that can be moved. */
function split(app) {
  const pic = () => el('img', { alt: '', draggable: false }), a = pic(), b = pic(), A = el('b'), B = el('b'), text = el('p'), ask = el('button.btn', { type: 'button', onclick: () => app.compare() }, icon('close_up', 20), el('span', tx('Compare Fine and Simple on this map')));
  const to = v => { v = Math.max(3, Math.min(97, v)); box.style.setProperty('--at', v + '%'); if (+i.value !== v) i.value = v; }, i = el('input', { type: 'range', min: 3, max: 97, value: 50, 'aria-label': tx('Move the line between the two pictures'), oninput: () => to(+i.value) }), move = e => { const r = box.getBoundingClientRect(); to((e.clientX - r.left) / r.width * 100); };
  const box = el('div.split', { onpointerdown: e => { if (box.classList.contains('ready')) { box.setPointerCapture(e.pointerId); move(e); } }, onpointermove: e => { if (box.hasPointerCapture(e.pointerId)) move(e); } }, a, b, el('i'), A, B, i, text), hint = el('p.hint', tx('One spot of your map, 4 cm wide in the print. Move the line.')), all = el('div.compare', ask, box, hint);
  const show = () => { const s = app.state.both, ok = !!s?.shots; box.classList.toggle('ready', ok); hint.hidden = !ok; box.hidden = !s || !!s.failed; ask.hidden = !!s && !s.failed; text.textContent = s && !ok ? tx('Taking a close look at both') : ''; if (!ok) return; const [p, q] = Object.keys(DETAIL).filter(k => s.shots[k]); if (a.src === s.shots[p]) return; [[a, A, p], [b, B, q]].forEach(([img, name, k]) => { img.src = s.shots[k]; img.alt = tx('{what}, close up', { what: level(k) }); name.textContent = level(k); }); }; show(); return { all, show };
}

/** What only a resin map has: the parts that are glued in, the room around them, and the two printers. */
function resinPart(p) {
  const { c, app } = p, { state } = app, R = d => d.resin, seen = el('p.hint.tally'), cut = el('p.hint.tally'), when = { route: d => !!d.route, water: d => d.show.water && d.style !== 'line', green: d => d.show.forest && d.style !== 'line', names: () => true };
  const show = () => {
    const d = app.store.d, r = state.resin, e = app.estimate('resin'), L = state.layout; const many = stepsOf(d).length, n = Math.round((e?.pieces || 0) / many); cut.textContent = !n ? '' : many > 1 ? n > 1 ? tx('Every tile is cut into {n} pieces that fit this plate. You glue them together in its frame.', { n }) : tx('Every tile fits this plate in one piece.') : n > 1 ? tx('The map is cut into {n} pieces that fit this plate. You glue them together in the frame.', { n }) : tx('The map fits this plate in one piece.');
    seen.hidden = !r || !L || d.style !== 'city' || !r.houses; if (seen.hidden) return;      // a floor has to be 0.2 mm high before windows fit into it
    seen.textContent = r.windows ? tx('{h} houses with {n} windows. The outlines, floors and many roofs come from OpenStreetMap; the windows are set floor by floor and are not copies of the real ones.', { h: num(r.houses), n: num(r.windows) }) : tx('The houses are too small for windows here. They appear when the map shows at most {far}.', { far: far(Math.max(0.1, L.width / 1000 * (r.floor / 0.2)), d.units === 'mi') });
  }; c.follow(show); p.when(show); p.resin = show;
  return el('div.stack', seen, app.small && el('p.hint', tx('A phone leaves out some of the windows to save memory. For the finest file, open the link of this map on a computer.')), c.group(tx('Glued in, in their own colour'), el('p.hint', tx('Switch everything off for a model in one single colour.')), ...Object.entries(GLUED).map(([k, label]) => c.switch(tx(label), { get: d => glued(d).includes(k), set: (d, v) => { R(d).glue[k] = v; }, when: when[k] }))),
    c.more(tx('For the printer'), tx('room around the parts, nozzle, resin printer'), c.slider(tx('Room around the parts'), { min: 0.05, max: 0.4, step: 0.01, get: d => R(d).gap, set: (d, v) => { R(d).gap = v; }, show: v => `${num(v, 2)} mm`, key: 'gap', reset: 0.15, hint: tx('On every side. More room drops in easily, less room sits tighter. The fit test in the download shows what your printers need.') }),
      el('h4', tx('Nozzle for the frame and the parts')), c.choice(tx('Nozzle for the frame and the parts'), { options: ['standard', 'fine'].map(id => ({ id, label: `${num(DETAIL[id].nozzle, 1)} mm` })), get: d => R(d).nozzle, set: (d, v) => { R(d).nozzle = v; } }),
      c.select(tx('Resin printer'), { options: Object.entries(RESIN_PRINTERS).map(([id, q]) => [id, q.plate ? `${tx(q.label)} (${q.plate.join(' \u00d7 ')} mm)` : tx(q.label)]), get: d => R(d).printer, set: (d, v) => { R(d).printer = v; } }), cut));
}
