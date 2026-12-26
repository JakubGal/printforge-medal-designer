// The settings beside the 3D view, in five tabs: Route, Look, Frame, Names, Print.
import { el, icon, debounce, toast, Tap } from './dom.js';
import { tx, said, rich, num, number, kind, filament, lang, far } from './lang.js';
import { Controls } from './controls.js';
import { paletteArt, styleArt, shapeArt, sizeArt, letters, profileArt } from './art.js';
import { STYLES, SHAPES, SIZES, FRAMES, FONTS, PALETTES, ROLES, DETAIL, FILAMENTS, GLUED, RESIN_PRINTERS, detailOf, filamentName, colorsOf, glued, hasScale, LEAST_WIDTH } from '../core/design.js';
import { FLAGS } from '../core/flags.js';
import { findRun } from './findrun.js';
import { placesGroup, howMuch } from './places.js';
import { setMark, step, next } from './marks.js';
import { fmtTime, fmtDate, kmText, unpackRoute, trimEnds, lineLength } from '../core/route.js';
import { searchPlace, lookUp, countryAt } from '../core/data.js';
import { distM } from '../core/geo.js';
import { outline } from '../core/layout.js';
import { plates } from '../core/estimate.js';
import { CONFIG } from '../../config.js';

/** The name of a detail level. */
const level = id => id === 'resin' ? tx('Resin print') : tx('{detail} detail', { detail: tx(DETAIL[id].label) });
/** One spot of the map in two levels of detail, with a line between them that can be moved. */
function split(app) {
  const pic = () => el('img', { alt: '', draggable: false }), a = pic(), b = pic(), A = el('b'), B = el('b'), text = el('p'), ask = el('button.btn', { type: 'button', onclick: () => app.compare() }, icon('close_up', 20), el('span', tx('Compare both on this map')));
  const to = v => { v = Math.max(3, Math.min(97, v)); box.style.setProperty('--at', v + '%'); if (+i.value !== v) i.value = v; }, i = el('input', { type: 'range', min: 3, max: 97, value: 50, 'aria-label': tx('Move the line between the two pictures'), oninput: () => to(+i.value) }), move = e => { const r = box.getBoundingClientRect(); to((e.clientX - r.left) / r.width * 100); };
  const box = el('div.split', { onpointerdown: e => { if (box.classList.contains('ready')) { box.setPointerCapture(e.pointerId); move(e); } }, onpointermove: e => { if (box.hasPointerCapture(e.pointerId)) move(e); } }, a, b, el('i'), A, B, i, text, ask), hint = el('p.hint', tx('One spot of your map, 4 cm wide in the print. Move the line.')), all = el('div.compare', box, hint);
  const show = () => { const s = app.state.both, ok = !!s?.shots; box.classList.toggle('ready', ok); hint.hidden = !ok; all.hidden = !!s?.failed; ask.hidden = !!s; text.textContent = s && !ok ? tx('Taking a close look at both') : ''; if (!ok) return; const [p, q] = Object.keys(DETAIL).filter(k => s.shots[k]); if (a.src === s.shots[p]) return; [[a, A, p], [b, B, q]].forEach(([img, name, k]) => { img.src = s.shots[k]; img.alt = tx('{what}, close up', { what: level(k) }); name.textContent = tx(DETAIL[k].label); }); }; show(); return { all, show };
}

const TABS = [['route', tx('Route')], ['look', tx('Look')], ['frame', tx('Frame')], ['names', tx('Names')], ['print', tx('Print')]];
const KM = 1.609344;
/** A number the way people write it: 42.2, 42,195, 1 523 m. Whether "1,523" means thousands is decided by the number it should be `like`. */
export const parseNumber = (s, like) => { const t = s.toLowerCase().replace(/[\s'\u2019]/g, '').replace(/(km|mi|miles|m|ft)$/, '').replace(/[.,](?=.*[.,])/g, ''); if (!t) return null; if (!/^\d+([.,]\d+)?$/.test(t)) return undefined; const v = +t.replace(',', '.'), k = +t.replace(/[.,]/, ''); return /^\d{1,3}[.,]\d{3}$/.test(t) && Math.abs(Math.log(k / like)) < Math.abs(Math.log(v / like)) ? k : v; };
/** Races with a fixed length: a watch rarely measures it exactly. */
const RACES = [[5, 4.9, 5.2, ''], [10, 9.8, 10.4, ''], [21.1, 20.8, 21.9, tx(', half marathon')], [42.195, 41.6, 43.6, tx(', marathon')]];
export const parseTime = s => { const t = s.trim().toLowerCase(); if (!t) return null; let m = /^(\d+)\s*h\s*(\d{1,2})?\s*(?:m|min)?\s*(?:(\d{1,2})\s*s?)?$/.exec(t); if (m) return +m[1] * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0); m = /^(?:(\d+)[:.])?(\d{1,2})[:.](\d{2})$/.exec(t); return m ? (+m[1] || 0) * 3600 + +m[2] * 60 + +m[3] : undefined; };
export const hoursText = h => h < 1 ? tx('under 1 h') : `${Math.round(h)} h`;
export const money = v => tx('{currency}{amount}', { currency: CONFIG.currency, amount: num(v) });
const KIND = { peak: 'peak', saddle: 'pass', place: 'place', lake: 'water', sight: 'sight', park: 'park', own: 'yours' }, SUB = { quarter: 'district', suburb: 'district', neighbourhood: 'district', hamlet: 'hamlet', isolated_dwelling: 'hamlet', place_of_worship: 'church', town_hall: 'town hall', theme_park: 'theme park', attraction: 'sight' };
const LANGS = [['', tx('As on local maps')], ['en', 'English'], ['cs', '\u010ce\u0161tina'], ['da', 'Dansk'], ['de', 'Deutsch'], ['es', 'Espa\u00f1ol'], ['fr', 'Fran\u00e7ais'], ['hr', 'Hrvatski'], ['it', 'Italiano'], ['hu', 'Magyar'], ['nl', 'Nederlands'], ['no', 'Norsk'], ['pl', 'Polski'], ['pt', 'Portugu\u00eas'], ['ro', 'Rom\u00e2n\u0103'], ['sk', 'Sloven\u010dina'], ['sl', 'Sloven\u0161\u010dina'], ['fi', 'Suomi'], ['sv', 'Svenska'], ['tr', 'T\u00fcrk\u00e7e']];

export class Panel {
  constructor(app, box) {
    this.app = app; this.c = new Controls(app.store); this.pages = {}; this.tab = '';
    this.tabs = TABS.map(([id, label]) => el('button', { type: 'button', role: 'tab', id: 'tab-' + id, 'aria-controls': 'page-' + id, onclick: () => this.show(id) }, icon(id, 23), el('span', label)));
    const list = el('div.tabs', { role: 'tablist', 'aria-label': tx('Settings'), onkeydown: e => { const i = this.tabs.indexOf(document.activeElement), k = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (i < 0 || !k) return; const j = (i + k + TABS.length) % TABS.length; this.tabs[j].focus(); this.show(TABS[j][0]); } }, this.tabs);
    this.body = el('div.pages'); this.price = el('div.price'); this.go = el('button.sign', { type: 'button', onclick: () => this.tab === 'print' ? app.download('3mf') : this.show('print') }, el('span', tx('Get it')));
    box.append(list, this.body, el('div.foot', this.price, this.go));
  }
  show(id) {
    if (!this.pages[id]) { const p = this.pages[id] = el('div.page', { role: 'tabpanel', id: 'page-' + id, 'aria-labelledby': 'tab-' + id }, this[id]()); this.body.append(p); this.fresh(); }
    for (const [k, p] of Object.entries(this.pages)) p.hidden = k !== id; this.tabs.forEach((t, i) => { const on = TABS[i][0] === id; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; }); if (this.tab !== id) this.body.scrollTop = 0; this.tab = id; if (id === 'frame') this.country();
    this.go.firstChild.textContent = id === 'print' ? tx('Download') : tx('Get it'); this.app.tabShown?.(id);
  }
  /** Called after every change of the design. */
  sync() { this.c.sync(); this.foot(); }
  /** Called when the engine has news. */
  fresh() { this.colours?.(); this.places?.(); this.nameList?.(); this.prints?.(); this.ideas?.(); this.country?.(); this.warnings?.(); this.c.sync(); this.foot(); }
  foot() {
    const { store, state } = this.app, d = store.d, e = this.app.estimate(d.detail);
    this.price.replaceChildren(...(e ? [el('b', tx('about {price}', { price: money(e.price) })), el('span', tx('{size} mm, {hours} to print', { size: d.size, hours: hoursText(e.hours) }))] : [el('b', `${d.size} mm`), el('span', state.busy ? tx('Working out the price') : level(d.detail))]));
  }

  // ---------------------------------------------------------------- Route
  route() {
    const { c, app } = this, { store, state } = app, card = el('div.route-card'), change = store.change.bind(store); let seen;
    const field = (label, i) => { const cap = el('span', label); return { cap, i, e: el('label', cap, i) }; }, put = (i, v) => { if (document.activeElement !== i) i.value = v; }, bad = say => { toast(say, { bad: true }); document.activeElement?.blur?.(); c.sync(); };
    const measured = r => Math.round(unpackRoute(r).reduce((s, l) => s + lineLength(l), 0) / 10) / 100, setKm = v => change(d => { if (d.route) d.route.km = v || measured(d.route); });
    const km = field(tx('Distance'), el('input', { type: 'text', id: 'km-field', inputMode: 'decimal', maxLength: 12, onchange: () => { const { route: r, units } = store.d, k = units === 'mi' ? KM : 1, v = parseNumber(km.i.value, (r?.km || 10) / k); if (v === undefined || v > 40000) bad(tx('Write the distance like 42.2.')); else setKm(v && (k > 1 ? Math.round(v * k * 100) / 100 : Math.round(v * 1e4) / 1e4)); } }));
    const up = field(tx('Climb'), el('input', { type: 'text', id: 'climb-field', inputMode: 'numeric', maxLength: 12, onchange: () => { const { route: r, units } = store.d, k = units === 'mi' ? 3.28084 : 1, v = parseNumber(up.i.value, (r?.climb || 1000) * k); if (v === undefined || v > 600000) bad(tx('Write the climb like 850.')); else { change(d => { if (d.route) d.route.climb = v === null ? null : Math.round(v / k * 100) / 100; }); if (v === null) app.measure(); } } }));
    const race = el('div.ideas', { hidden: true });
    const time = el('input', { type: 'text', id: 'time-field', inputMode: 'text', placeholder: 'h:mm:ss', maxLength: 12, onchange: () => { const v = parseTime(time.value); if (v === undefined) { toast(tx('Write the time like 4:05:30.'), { bad: true }); time.value = store.d.route?.seconds ? fmtTime(store.d.route.seconds) : ''; return; } change(d => { if (d.route) d.route.seconds = v; }); } });
    const date = el('input', { type: 'date', id: 'date-field', min: '1900-01-01', max: '2100-01-01', onchange: () => change(d => { if (d.route) d.route.date = date.value || null; }) });
    c.follow(d => {
      const r = d.route, key = r && JSON.stringify([r.lines, r.ele?.length]), mi = d.units === 'mi';
      if (r) {
        put(time, r.seconds ? fmtTime(r.seconds) : ''); put(date, r.date || ''); km.cap.textContent = mi ? tx('Distance in miles') : tx('Distance in km'); up.cap.textContent = mi ? tx('Climb in feet') : tx('Climb in metres'); up.i.placeholder = state.looking ? tx('measuring') : tx('unknown');
        const say = v => mi ? num(v / KM, 1) : number(kmText(v)); put(km.i, r.km == null ? '' : say(r.km)); put(up.i, r.climb == null ? '' : num(mi ? r.climb * 3.28084 : r.climb));
        const q = RACES.find(q => r.km > q[1] && r.km < q[2] && say(q[0]) !== say(r.km)); race.hidden = !q; if (q) race.replaceChildren(el('span', tx('Suggestion')), el('button', { type: 'button', onclick: () => setKm(q[0]) }, `${say(q[0])} ${mi ? 'mi' : 'km'}${q[3]}`));
      }
      if (key === seen) return; seen = key;
      card.replaceChildren(...(r ? [r.ele?.length > 8 ? profileArt(r.ele) : el('div.profile'), el('div.facts', km.e, up.e, el('label', el('span', tx('Time')), time), el('label', el('span', tx('Date')), date)), race,
        el('div.btns', c.button(tx('Edit on the map'), () => app.openMap('draw'), 'draw'), c.button(tx('Other file'), () => app.chooseFile(), 'upload'))] : [el('p', tx('This map has no route yet.')), el('div.btns', c.button(tx('Upload a run'), () => app.chooseFile(), 'upload'), c.button(tx('Find my run'), () => findRun(app), 'search'), c.button(tx('Draw a route'), () => app.openMap('draw'), 'draw'))]));
    });
    const wide = el('div'); let mode;
    c.follow(d => {
      const m = d.area ? 'area' : 'fit'; if (m === mode) return; mode = m; const mark = c.syncs.length;
      const part = m === 'fit' ? c.slider(tx('Surroundings'), { min: -0.3, max: 2.3, step: 0.02, get: q => -Math.log2(q.zoom), set: (q, v) => { q.zoom = 2 ** -v; }, show: (v, q) => state.layout ? tx('{far} across', { far: far(state.layout.width, q.units === 'mi') }) : '', key: 'zoom', reset: 0 })
        : c.slider(tx('Width of the map'), { min: Math.log(LEAST_WIDTH / 1000), max: Math.log(400), step: 0.02, get: q => Math.log((q.area?.width || 1000) / 1000), set: (q, v) => { if (q.area) q.area.width = step(Math.exp(v) * 1000); }, show: (v, q) => tx('{far} across#width', { far: far(Math.exp(v) * 1000, q.units === 'mi') }), key: 'zoom' });
      if (m === 'area') part.querySelector('input').addEventListener('keydown', e => { const way = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (!way || e.ctrlKey || e.metaKey || e.altKey) return; e.preventDefault(); change(q => { if (q.area) q.area.width = next(q.area.width, way); }, 'zoom'); });
      c.syncs.splice(mark); wide.replaceChildren(part); this.wideSync = d2 => part.querySelector('input') && refresh(part, d2, m, state);
    });
    c.follow(d => this.wideSync?.(d)); const much = howMuch(() => app.focus(), () => store.d.area.width, w => change(d => { d.area.width = w; })); c.follow(() => much.show());
    const refit = c.button(tx('Fit the route again'), () => change(d => { d.area = null; d.zoom = 1; d.turn = 0; }), 'whole'); c.follow(d => { refit.hidden = !(d.route && d.area); });
    const ends = c.slider(tx('Hide the start and finish'), { min: 0, max: 1500, step: 50, get: d => d.trim, set: (d, v) => { d.trim = v; }, show: v => v ? `${num(v)} m` : tx('off'), key: 'trim', hint: tx('Leaves out the line this close to the start and finish, so nobody sees where someone lives, not even in a link you share.') }), nothing = el('p.hint', { role: 'status' }), thick = c.slider(tx('Line thickness'), { min: 0.6, max: 2.2, step: 0.1, get: d => d.routeWidth, set: (d, v) => { d.routeWidth = v; }, show: v => `${num(detailOf(store.d).line * v, 1)} mm`, key: 'rw', reset: 1 }), line = c.group(tx('The line'), thick, ends, nothing);
    c.follow(d => { line.hidden = !d.route; nothing.textContent = d.route && d.trim && !trimEnds(unpackRoute(d.route), d.trim).length ? tx('The whole line is that close, so nothing of it is left.') : ''; nothing.hidden = !nothing.textContent; });
    const land = c.group(tx('What the map shows'), wide, much.box, c.slider(tx('Turn'), { min: -180, max: 180, step: 1, get: d => d.turn, set: (d, v) => { d.turn = Math.abs(v) < 3 ? 0 : v; }, show: v => v ? `${v}\u00b0` : tx('north up'), key: 'turn', reset: 0 }), el('div.btns', c.button(tx('Choose the area on the map'), () => app.openMap('area'), 'map'), refit)), run = c.group('', card), box = el('div', run, land); c.follow(d => { box.append(d.route ? land : run); });      // without a route, the land comes first
    return [box, line];
  }

  // ---------------------------------------------------------------- Look
  look() {
    const { c, app } = this, { store, state } = app;
    const styles = c.choice(tx('Style'), { kind: 'cards', options: Object.entries(STYLES).map(([id, s]) => ({ id, label: tx(s.label), hint: tx(s.hint), art: styleArt[id]() })), get: d => d.style, set: (d, v) => { d.style = v; } });
    const pal = c.choice(tx('Colours'), { kind: 'tiles', options: PALETTES.map(p => ({ id: p.id, label: tx(p.label), art: paletteArt(p.colors) })), get: d => Object.keys(d.colors).length ? '' : d.palette, set: (d, v) => { d.palette = v; d.colors = {}; } });
    const list = el('div.colours'); let was = '';
    this.colours = () => {
      const plan = app.plan(); if (!plan) { list.replaceChildren(el('p.hint', tx('The colours appear here once the map is ready.'))); return; }
      const all = DETAIL[store.d.detail].resin ? [{ color: colorsOf(store.d).resin, roles: ['resin'], name: '' }, ...plan.groups] : plan.groups, key = JSON.stringify(all.map(g => [g.color, g.roles])); if (key === was) return; was = key;
      list.replaceChildren(...all.map(g => { const b = el('button.colour', { type: 'button', onclick: () => app.pickColour(g.roles, b), onmouseenter: () => app.viewer.highlight(g.roles[0]), onmouseleave: () => app.viewer.highlight(null) }, el('i', { style: { background: g.color } }), el('span', el('b', g.name ? filament(g.name) : tx('Resin')), el('small', g.name ? g.roles.map(r => tx(ROLES[r])).join(', ') : tx('The map itself'))), icon('edit', 18)); return b; }));
    };
    c.follow(() => this.colours());
    const max = c.choice(tx('Number of filaments'), { options: [{ id: 0, label: tx('No limit') }, { id: 8, label: '8' }, { id: 6, label: '6' }, { id: 4, label: '4' }, { id: 3, label: '3' }, { id: 2, label: '2' }], get: d => d.maxColors, set: (d, v) => { d.maxColors = +v; } });
    const high = c.slider(tx('Height'), { min: 0.3, max: 2.5, step: 0.05, get: d => d.height, set: (d, v) => { d.height = v; }, show: v => `${Math.round(v * 100)}\u202f%`, key: 'height', reset: 1 }); c.follow(d => { high.hidden = d.style === 'line'; });
    const S = (label, k, o = {}) => c.switch(label, { get: o.get || (d => d.show[k]), set: (d, v) => { d.show[k] = v; }, when: o.when });
    const places = placesGroup(c, app); this.places = places.show;
    return [c.group(tx('Style'), styles), places.box, c.group(tx('Colours'), pal, el('h4', tx('How many filaments may it use?')), max, el('p.hint', tx('With a limit, colours that look alike are joined.')), el('h4', tx('The filaments')), el('p.hint', tx('{Tap} a colour here, or any part of the 3D map, to change it.', { Tap })), list),      // the list changes its length, so nothing to click stands right below it
      c.group(tx('What to show'), high, S(tx('Forests and parks'), 'forest', { when: d => d.style !== 'line' }), S(tx('Lakes and rivers'), 'water', { when: d => d.style !== 'line' }), S(tx('Streams'), 'streams', { when: d => !['line', 'city'].includes(d.style) && d.show.water }), S(tx('Main roads'), 'roads', { get: d => d.show.roads ?? d.style === 'city', when: d => d.style !== 'line' }), S(tx('Buildings'), 'buildings', { when: d => d.style === 'city' }))];
  }

  // ---------------------------------------------------------------- Frame
  frame() {
    const { c, app } = this, { store, state } = app, F = d => d.frame, T = (k, label) => c.text(label, { get: d => F(d).text[k], set: (d, v) => { if (v) d.frame.text[k] = v; else delete d.frame.text[k]; }, placeholder: tx('Automatic'), key: 'side-' + k, id: 'side-' + k });
    const shape = c.choice(tx('Shape'), { kind: 'cards.small', columns: 4, options: Object.entries(SHAPES).map(([id, s]) => ({ id, label: tx(s.label), art: shapeArt(id) })), get: d => d.shape, set: (d, v) => { d.shape = v; } });
    const style = c.choice(tx('Frame'), { options: Object.entries(FRAMES).map(([id, s]) => ({ id, label: tx(s.label), title: tx(s.hint) })), get: d => F(d).style, set: (d, v) => { d.frame.style = v; } });
    const title = c.text(tx('Name on the frame'), { get: d => d.title, set: (d, v) => { d.title = v; }, placeholder: tx('Name of the run'), key: 'title', id: 'title-field' }), sub = c.text(tx('Second line'), { get: d => d.subtitle, set: (d, v) => { d.subtitle = v; }, placeholder: tx('For example a name, or first marathon'), max: 80, key: 'subtitle', id: 'second-field' });
    const flag = c.select(tx('Flag'), { options: [['', tx('No flag')], ...Object.entries(FLAGS).map(([k, v]) => [k, tx(v[0])]).sort((a, b) => a[1].localeCompare(b[1], lang))], get: d => F(d).flag, set: (d, v) => { d.frame.flag = v; } }), here = el('div.ideas', { hidden: true }); flag.querySelector('select').id = 'flag-field'; flag.querySelector('label').htmlFor = 'flag-field';
    let asked = ''; this.country = async () => {                 // the flag of the country where the map is, as an idea
      const d = store.d, at = state.layout?.center, k = at?.map(v => v.toFixed(1)).join(); here.hidden = !!F(d).flag || !here.childElementCount || k !== asked; if (this.tab !== 'frame' || !at || F(d).flag || F(d).style !== 'text' || k === asked) return; asked = k; here.replaceChildren();
      const code = await countryAt(at).catch(() => ''); if (asked !== k) return; if (FLAGS[code]) here.replaceChildren(el('span', tx('Suggestion')), el('button', { type: 'button', onclick: () => store.change(q => { q.frame.flag = code; }) }, tx(FLAGS[code][0]))); here.hidden = !here.childElementCount || !!F(store.d).flag; }; c.follow(() => { this.country(); });
    const ideas = el('div.ideas'); this.ideas = () => { const l = app.titleIdeas(); ideas.replaceChildren(...(l.length ? [el('span', tx('Suggestions')), ...l.map(t => el('button', { type: 'button', onclick: () => store.change(d => { d.title = t; }) }, t))] : [])); ideas.hidden = !l.length; }; c.follow(() => this.ideas());
    const facts = el('div.choice.chips', { role: 'group', 'aria-label': tx('Numbers on the frame') }, [['km', tx('Distance')], ['climb', tx('Climb')], ['time', tx('Time')], ['pace', tx('Pace')], ['date', tx('Date')]].map(([id, label]) => { const i = el('input', { type: 'checkbox', onchange: () => store.change(d => { const s = new Set(d.frame.facts); if (i.checked) s.add(id); else s.delete(id); d.frame.facts = ['km', 'climb', 'pace', 'time', 'date'].filter(k => s.has(k)); }) }); const box = el('label.opt', i, el('span.t', el('b', label))); c.follow(d => { i.checked = F(d).facts.includes(id); i.disabled = ['time', 'pace', 'date'].includes(id) && F(d).runs.some(r => r.some(Boolean)); box.title = i.disabled ? tx('Every run in the list below has its own') : ''; }); return box; }));
    const values = el('button.link', { type: 'button', onclick: () => app.edit('route', 'km-field') }, tx('Change the values')); c.follow(d => { values.hidden = !d.route; });
    const units = c.choice(tx('Units'), { options: [{ id: 'km', label: tx('Kilometres') }, { id: 'mi', label: tx('Miles') }], get: d => d.units, set: (d, v) => { d.units = v; } });
    const written = c.choice(tx('Numbers and dates'), { options: [false, true].map(v => ({ id: v, label: [kmText(26.3, v), fmtDate('2026-04-05', v)].join('  \u00b7  ') })), get: d => d.comma, set: (d, v) => { d.comma = v; } });
    const fontArt = Object.keys(FONTS).map(id => { const s = el('span'); letters(id, 'Trail 42').then(a => s.replaceChildren(a)).catch(() => {}); return [id, s]; }), font = c.choice(tx('Letters'), { kind: 'cards.fonts', columns: 2, options: fontArt.map(([id, art]) => ({ id, label: tx(FONTS[id]), art })), get: d => F(d).font, set: (d, v) => { d.frame.font = v; } });
    const rows = el('div.runs'); let shown;
    c.follow(d => {
      const n = F(d).runs.length; if (n !== shown) { shown = n; rows.replaceChildren(...F(d).runs.map((_, i) => { const f = (k, ph) => el('input', { type: 'text', maxLength: 24, spellcheck: false, placeholder: ph, 'aria-label': tx('{what} of run {n}', { what: ph, n: i + 1 }), oninput: e => store.change(q => { q.frame.runs[i][k] = e.target.value; }, 'run' + i + k) }); return el('div.run', f(0, tx('Year or date')), f(1, tx('Time')), el('button.icon', { type: 'button', title: tx('Remove this run'), 'aria-label': tx('Remove run {n}', { n: i + 1 }), onclick: () => store.change(q => { q.frame.runs.splice(i, 1); }) }, icon('trash', 20))); })); }
      [...rows.children].forEach((r, i) => [...r.querySelectorAll('input')].forEach((inp, k) => { const v = F(d).runs[i]?.[k] ?? ''; if (inp.value !== v && document.activeElement !== inp) inp.value = v; }));
    });
    const add = c.button(tx('Add a run'), () => { store.change(d => { const r = d.route; if (!d.frame.runs.length && r?.seconds) d.frame.runs.push([r.date ? r.date.slice(0, 4) : '', fmtTime(r.seconds)]); d.frame.runs.push(['', '']); }); rows.lastChild?.querySelector('input')?.focus(); }, 'plus');
    const hold = el('p.hint'), long = el('div.warn', { hidden: true }, el('p', tx('This message does not fit on the back. Use fewer words, a bigger size or fine detail.'))), warn = el('div.warn', { hidden: true }); this.warnings = () => { long.hidden = !app.state.back?.tooLong; const w = app.state.frame?.warnings || [], better = app.state.frame?.better; warn.hidden = !w.length;
      const say = (l, k = 'text') => l.map(q => tx('\u201c{text}\u201d', { text: q[k].replace(/\u2003/g, ' ') })).reduce((s, t, i, a) => s + (i < a.length - 1 ? ', ' : tx(' and ')) + t), cut = w.filter(q => q.slot !== 'runs' && q.slot !== 'facts'), out = w.filter(q => q.slot === 'facts' && !q.short), short = w.filter(q => q.short), runs = w.some(q => q.slot === 'runs');
      warn.classList.toggle('calm', short.length === w.length); warn.replaceChildren(el('p', [cut.length > 1 ? tx('{texts} are too long for this size and were cut.', { texts: say(cut) }) : cut.length && tx('{texts} is too long for this size and was cut.', { texts: say(cut) }), out.length && tx('There is no room for {texts}.', { texts: say(out) }), short.length && tx('Written shorter to fit: {texts}.', { texts: say(short, 'short') }), runs && tx('Not all runs fit.'), better?.font ? '' : cut.length ? tx('Use fewer letters, fine detail or a bigger size.') : tx('Fine detail or a bigger size has more room.')].filter(Boolean).join(' ')),
        ...(better ? [el('button.link', { type: 'button', onclick: () => store.change(d => { if (better.font) d.frame.font = better.font; else d.size = better.size; }) }, better.font ? tx('Use the letters \u201c{font}\u201d, there it all fits', { font: tx(FONTS[better.font]) }) : tx('Make it {size} mm, there it all fits', { size: better.size }))] : [])); };
    const numbers = c.group(tx('Numbers'), facts, values, el('h4', tx('Distances in')), units, el('h4', tx('Written as')), written); facts.id = 'numbers';
    const again = c.group(tx('Ran it more than once?'), el('p.hint', tx('List every year with its time. They all go on this one frame.')), rows, add); again.id = 'runs';
    const text = el('div', c.group(tx('Text'), title, ideas, sub, flag, here, warn), numbers, c.group(tx('Letters'), font), again,
      c.more(tx('More about the frame'), c.switch(tx('Coloured line around the map'), { get: d => F(d).line, set: (d, v) => { d.frame.line = v; } }), c.switch(tx('Scale bar'), { get: d => hasScale(d), set: (d, v) => { d.frame.scale = v; }, when: d => d.shape === 'hexagon' }), c.switch(tx('Height profile'), { get: d => F(d).profile, set: (d, v) => { d.frame.profile = v; }, when: d => d.shape === 'poster' }), el('h4', tx('Your own words on the sides')), (() => { const all = { left: T('left', tx('Lower left')), right: T('right', tx('Lower right')), upperLeft: T('upperLeft', tx('Upper left')), upperRight: T('upperRight', tx('Upper right')), top: T('top', tx('Around the top')) }, box = el('div', Object.values(all)); c.follow(d => { for (const k in all) all[k].hidden = !({ hexagon: ['left', 'right', 'upperLeft', 'upperRight'], circle: ['top'], square: ['left'], poster: ['left'] })[d.shape].includes(k); all.left.firstChild.textContent = d.shape === 'hexagon' ? tx('Lower left') : tx('Line below the name'); }); return box; })()));
    const back = c.group(tx('The back'), c.note(tx('A personal message'), { get: d => d.message, set: (d, v) => { d.message = v; }, placeholder: tx('For Dad, with love. Christmas 2026'), key: 'message', id: 'message-field' }), long,
      el('h4', tx('How it stays up')), c.choice(tx('How it stays up'), { options: [{ id: 'nail', label: tx('Nail slot') }, { id: 'magnets', label: tx('Magnet holes'), title: tx('Four holes for 10 x 2 mm magnets') }, { id: 'stand', label: tx('Desk stand') }, { id: 'plain', label: tx('Nothing') }], get: d => d.back, set: (d, v) => { d.back = v; } }), hold); back.dataset.back = '';
    c.follow(d => { text.hidden = F(d).style !== 'text'; hold.textContent = { nail: tx('A hidden slot in the back. One nail or screw in the wall holds it flat.'), magnets: tx('Four holes for round magnets, 10 mm wide and 2 mm thick.'), stand: tx('Two small feet, printed on their own, hold it upright.'), plain: tx('A flat back, for glue or adhesive strips.') }[d.back]; }); return [c.group(tx('Shape'), shape), c.group(tx('Frame'), style), text, back];
  }

  // ---------------------------------------------------------------- Names
  names() {
    const { c, app } = this, { store, state } = app, N = d => d.names, list = el('div.name-list'); let all = false, editing = null, was = '';
    const auto = () => (state.names?.items || []).filter(i => !N(store.d).on[i.id] && !/^(own|mark):/.test(i.id)).length, stands = r => r.id.startsWith('mark:') && state.places?.list.find(p => 'mark:' + p.id === r.id);
    this.nameList = (force) => {
      const s = state.names; if (!s) { list.replaceChildren(el('p.hint', tx('Suggestions appear here once the map is ready.'))); return; }
      const has = r => r.on || !!r.no, rows = s.list.slice().sort((a, b) => has(b) - has(a)), key = JSON.stringify([rows.map(r => [r.id, r.name, r.on, r.no]), all]); if ((key === was && !force) || (editing && !force)) return; was = key;
      const show = rows.slice(0, all ? 99 : Math.max(14, rows.filter(has).length + 4));
      list.replaceChildren(...show.map(r => {
        const i = el('input', { type: 'checkbox', checked: has(r), 'aria-label': tx('Show {name}', { name: r.name }), onchange: () => { const on = i.checked, item = state.names.items.find(q => q.id === r.id), forced = N(store.d).on[r.id], n = auto(); store.change(d => { if (on) { d.names.on[r.id] = true; d.names.hide = (d.names.hide || []).filter(h => h.toLowerCase() !== r.name.toLowerCase()); } else { d.names.on[r.id] = false; delete d.names.move[r.id]; if (item && !forced && !r.stand) d.names.count = Math.max(0, n - 1); } }); } });
        const edit = () => { editing = r.id; const f = el('input', { type: 'text', value: r.name, maxLength: 60, spellcheck: false, 'aria-label': tx('Name') }), done = keep => { if (editing !== r.id) return; editing = null; const v = f.value.trim(); if (keep && v !== r.name) store.change(d => { const o = d.names.own.find(q => 'own:' + q.id === r.id), b = stands(r); if (o) { if (v) o.text = v; } else if (b) setMark(d, b, { name: v }); else if (v) d.names.text[r.id] = v; else delete d.names.text[r.id]; }); this.nameList(true); }; f.onblur = () => done(true); f.onkeydown = e => { if (e.key === 'Enter') done(true); if (e.key === 'Escape') { e.stopPropagation(); done(false); } }; row.replaceChildren(f); f.focus(); f.select(); };
        const row = el('div.name', el('label', i, el('span', el('b', r.name), el('small', r.no ? said(r.no) : r.stand ? r.stand === 'mark' ? tx('marked building') : tx('landmark') : r.kind === 'peak' && r.ele ? `${num(Math.round(r.ele))} m` : kind(r.sub ? SUB[r.sub] || r.sub : KIND[r.kind])))), r.id.startsWith('own:') ? el('button.icon', { type: 'button', title: tx('Delete'), 'aria-label': tx('Delete {name}', { name: r.name }), onclick: () => store.change(d => { d.names.own = d.names.own.filter(q => 'own:' + q.id !== r.id); }) }, icon('trash', 19)) : null, el('button.icon', { type: 'button', title: tx('Rename'), 'aria-label': tx('Rename {name}', { name: r.name }), onclick: edit }, icon('edit', 19))); return row;
      }), rows.length > show.length ? el('button.link', { type: 'button', onclick: () => { all = true; this.nameList(true); } }, tx('Show all {n} names', { n: rows.length })) : '', rows.length ? '' : el('p.hint', tx('There are no names in this area. Add your own above.')));
    };
    c.follow(() => this.nameList());
    // add: a place found by its name, or any words put on the map with a click
    const q = el('input', { type: 'text', id: 'add-name', placeholder: tx('Town, hut, your own words'), maxLength: 60, autocomplete: 'off', spellcheck: false, oninput: () => look(), onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); found.querySelector('button')?.click(); } } }), found = el('div.found'); let ask;
    const put = (text, lon, lat) => { store.change(d => { d.names.own.push({ id: Math.random().toString(36).slice(2, 8), text, lon, lat, kind: 'dot' }); }); q.value = ''; found.replaceChildren(); };
    const own = t => el('button', { type: 'button', onclick: () => app.placeText(t, (lon, lat) => put(t, lon, lat)) }, icon('target', 19), el('span', el('b', tx('Put \u201c{t}\u201d on the map', { t })), el('small', tx('then {tap} the spot in the 3D view', { tap: Tap.toLowerCase() }))));
    const look = debounce(async () => {
      const t = q.value.trim(); ask?.abort(); if (!t) { found.replaceChildren(); return; } found.replaceChildren(own(t)); if (t.length < 2 || !state.layout) return; const { signal } = ask = new AbortController(), near = state.layout.center;
      const row = p => { const inside = app.inMap(p.lon, p.lat); return el('button', { type: 'button', class: inside ? '' : 'off', onclick: () => inside ? put(p.name, p.lon, p.lat) : toast(tx('{name} lies outside this map. Show more surroundings in the Route tab first.', { name: p.name })) }, icon('names', 19), el('span', el('b', p.name), el('small', inside ? p.detail || kind(p.kind || 'place') : `${p.detail ? p.detail + ', ' : ''}${tx('outside this map')}`))); };
      // first what this map already contains, then the search on the internet
      const here = await app.engine.ask('find', { q: t, lang: store.d.names.lang }).then(r => r.found, () => []); if (signal.aborted) return;
      const show = (more, last = '') => { const all = [...here, ...more.filter(p => !here.some(h => distM([h.lon, h.lat], [p.lon, p.lat]) < 300)).slice(0, here.length ? 3 : 5)], on = all.filter(p => app.inMap(p.lon, p.lat)); found.replaceChildren(...on.map(row), last, own(t), ...on.length ? [] : all.slice(0, 2).map(row)); };      // places elsewhere only tell why they cannot be added
      const deeper = note => el('button', { type: 'button', onclick: async e => { e.currentTarget.querySelector('small').textContent = tx('searching'); const r = await lookUp(t, { near, limit: 5, signal, lang, all: true }).catch(() => null); if (!signal.aborted) show(r || [], r?.length ? '' : deeper(r ? tx('nothing found, try another spelling') : tx('the search does not answer right now'))); } }, icon('search', 19), el('span', el('b', tx('Search for \u201c{t}\u201d', { t })), el('small', note)));
      show([], t.length > 2 ? deeper(tx('in OpenStreetMap')) : ''); if (t.length < 3) return; try { const r = await searchPlace(t, { near, limit: 5, signal, lang, slow: o => o.length && show(o, deeper(tx('in OpenStreetMap'))) }); if (!signal.aborted && r.length) show(r, r.some(p => app.inMap(p.lon, p.lat)) ? '' : deeper(tx('in OpenStreetMap'))); } catch { /* the button above still works */ }
    }, 260);
    const fixed = d => Object.entries(N(d).on).filter(([id, on]) => on && !id.startsWith('mark:')).length + N(d).own.length;      // names somebody ticked, moved or added always stay; the slider shows them and the automatic ones together
    const count = c.slider(tx('How many names'), { min: 0, max: 30, step: 1, get: d => (N(d).count ?? state.names?.suggested ?? 6) + fixed(d), set: (d, v) => { d.names.count = v === null ? null : Math.max(0, v - fixed(d)); }, show: (v, d) => N(d).count === null ? tx('automatic') : v, key: 'count', reset: null, isReset: d => N(d).count === null });
    const few = el('p.hint', tx('Signs cover the houses behind them, so a resin city starts without names. Add the ones that matter.')); c.follow(d => { few.hidden = !(DETAIL[d.detail].resin && d.style === 'city'); });
    return [c.group(tx('Names on the map'), few, el('p.hint', tx('Drag a name in the 3D view to move it.')), count, c.slider(tx('Size of the letters'), { min: 0.7, max: 2, step: 0.05, get: d => N(d).size, set: (d, v) => { d.names.size = v; }, show: v => `${Math.round(v * 100)}\u202f%`, key: 'nsize', reset: 1 })),
      c.group(tx('Add a name'), el('label.sr', { for: 'add-name' }, tx('Add a name')), q, found), c.group(tx('Suggestions'), list, c.button(tx('Put all names back in place'), () => store.change(d => { d.names.move = {}; }), 'undo', 'quiet')),
      c.group(tx('Options'), c.switch(tx('Heights of the peaks'), { get: d => N(d).heights, set: (d, v) => { d.names.heights = v; } }), c.switch(tx('Marks for peaks and places'), { get: d => d.show.markers, set: (d, v) => { d.show.markers = v; } }), c.switch(tx('Names on small signs'), { get: d => N(d).plates || d.style === 'city', set: (d, v) => { d.names.plates = v; }, when: d => d.style !== 'city', hint: tx('Easier to read on busy ground') }), c.select(tx('Language of the names'), { options: LANGS, get: d => N(d).lang, set: (d, v) => { d.names.lang = v; d.names.text = {}; } }))];
  }

  // ---------------------------------------------------------------- Print
  print() {
    const { c, app } = this, { store, state } = app, sizes = el('div'), fit = el('p.hint'), detail = {}, need = el('div.need'), cheaper = el('div.savings', { hidden: true });
    let shape; c.follow(d => { if (shape === d.shape) return; shape = d.shape; const mark = c.syncs.length, box = c.choice(tx('Size'), { kind: 'cards.sizes', columns: 3, options: SIZES.map(s => ({ id: s.mm, label: tx(s.label), hint: `${s.mm} mm`, art: sizeArt(shape, s.mm) })), get: q => q.size, set: (q, v) => { q.size = +v; } }); this.sizeSync = c.syncs.splice(mark); sizes.replaceChildren(box); }); c.follow(d => this.sizeSync?.forEach(f => f(d)));
    const any = c.slider(tx('Exact width'), { min: 60, max: 340, step: 1, get: d => d.size, set: (d, v) => { d.size = v; }, show: (v, d) => { const o = outline(d), [x0, y0, x1, y1] = o.full; return `${Math.round(x1 - x0)} \u00d7 ${Math.round(y1 - y0)} mm`; }, key: 'size' });
    const cards = el('div.details', { role: 'radiogroup', 'aria-label': tx('Detail') }, Object.values(DETAIL).map(D => { const i = el('input', { type: 'radio', name: 'detail', value: D.id, onchange: () => store.change(d => { d.detail = D.id; }) }), money_ = el('b.cost'), facts = el('small'); detail[D.id] = { i, cost: money_, facts }; return el('label.detail', i, el('span.top', el('b', level(D.id)), money_), el('span', D.resin ? tx('Printed on a resin (SLA) printer, in one colour and as fine as it gets: roofs, towers, single windows. The route, the water and other colours are small parts from an ordinary printer that you glue in. Best for old towns.') : D.id === 'fine' ? tx('Printed with a 0.2 mm nozzle. Small houses, narrow streets and thin streams stay visible, and names can be half as big. Best for cities and for small pieces.') : tx('Printed with a 0.4 mm nozzle, the one most printers have. Bold shapes, much quicker and cheaper. Best for mountains and for big pieces.')), facts); }));
    this.prints = () => {
      const d = store.d; for (const k in detail) { const e = app.estimate(k), q = detail[k]; q.i.checked = d.detail === k; q.cost.textContent = e ? tx('about {price}', { price: money(e.price) }) : ''; const v = e && { hours: hoursText(e.hours), g: num(e.grams), n: e.colours, ml: num(e.ml || 0) }; q.facts.textContent = !e ? '' : k === 'resin' ? tx('{hours} to print, {ml} ml of resin, {g} g of filament', v) : e.colours > 1 ? tx('{hours} to print, {g} g, {n} colours', v) : tx('{hours} to print, {g} g, {n} colour', v); }
      const o = outline(d), w = o.full[2] - o.full[0], h = o.full[3] - o.full[1], plan = app.plan(); fit.textContent = said(plates(w, h, plan?.groups.length || 1, ['hexagon', 'circle'].includes(d.shape)));
      const s = state.savings?.key === JSON.stringify(d) ? state.savings.list : state.savings && state.busy ? null : []; if (s) { cheaper.hidden = !s.length; cheaper.replaceChildren(el('h4', tx('Make it quicker and cheaper')), ...s.map(o => el('button', { type: 'button', onclick: () => { const was = structuredClone(store.d); store.change(q => { Object.assign(q, o.set); }); toast(o.size ? tx('Now {size} mm wide.', { size: o.size }) : o.roofs ? tx('Roofs and walls have one colour now.') : tx('Now with {n} filaments.', { n: o.colours }), { action: tx('Undo'), onaction: () => store.change(q => { for (const k in o.set) q[k] = was[k]; }) }); } }, el('b', o.size ? tx('{a} mm instead of {b}', { a: o.size, b: d.size }) : o.roofs ? tx('Roofs in the colour of the walls') : tx('{n} filaments instead of {m}', { n: o.colours, m: plan?.groups.length })), el('span', tx('about {price}, {hours}', { price: money(o.price), hours: hoursText(o.hours) }))))); }
      need.replaceChildren(...(DETAIL[d.detail].resin ? [el('span', el('i', { style: { background: colorsOf(d).resin } }), tx('Resin'))] : []), ...(plan ? plan.groups.map(g => el('span', el('i', { style: { background: g.color } }), filament(g.name))) : []));
    };
    c.follow(() => this.prints());
    const both = split(app), cast = this.cast(); this.both = both.show;
    const gift = el('div.gift', icon('gift', 26), el('div', el('b'), el('span')), c.button(tx('Write it'), () => { app.edit('frame'); setTimeout(() => document.getElementById('message-field').focus(), 30); }, 'edit')); c.follow(d => { const m = d.message.trim(); gift.querySelector('b').textContent = m ? tx('On the back') : tx('Is it a present?'); gift.querySelector('div span').textContent = m ? tx('\u201c{text}\u201d', { text: m.replace(/\s*\n\s*/g, ' ') }) : tx('Add a personal message. It is cut into the back and costs nothing.'); gift.querySelector('.btn span').textContent = m ? tx('Change') : tx('Write it'); });
    const link = el('div.btns', c.button(tx('Copy the link'), () => app.copyLink(), 'link'), CONFIG.orderEmail && c.button(tx('Order by email'), () => app.order(), 'mail'));
    const zip = el('div.stack', el('div.btns', c.button(tx('All files (ZIP)'), () => app.download('3mf'), 'download'), c.button(tx('Picture'), () => app.download('png'), 'camera'), (() => { const b = c.button(tx('Desk stand'), () => app.download('stand'), 'download'); c.follow(d => { b.hidden = d.back !== 'stand'; }); return b; })()), el('p.hint', tx('Inside: the map for the resin printer (STL), the frame and the coloured parts (3MF), a small fit test, a plan of the parts and a guide for putting it together.')));
    const flat = el('div.stack'), needs = el('h4'); c.follow(d => { const on = !!DETAIL[d.detail].resin; needs.textContent = on ? tx('Resin and filaments') : tx('Filaments'); zip.hidden = cast.hidden = !on; flat.hidden = on; });
    return [c.group(tx('Size'), sizes, any, fit), c.group(tx('Detail'), both.all, cards, el('p.hint', tx('Price and time are estimates. The 3D view shows the detail you choose.')), cheaper), cast, gift,
      c.group(tx('Have it printed'), el('p', CONFIG.orderEmail ? tx('Send the order by email, or send the link to anyone with a 3D printer.') : tx('Send the link to a friend with a 3D printer or to a printing service. It opens exactly this map.')), link),
      c.group(tx('Print it yourself'), zip, (flat.append(el('div.btns', c.button(tx('3MF with all colours'), () => app.download('3mf'), 'download'), c.button(tx('STL, one per colour'), () => app.download('stl'), 'download'), c.button(tx('Picture'), () => app.download('png'), 'camera'), (() => { const b = c.button(tx('Desk stand'), () => app.download('stand'), 'download'); c.follow(d => { b.hidden = d.back !== 'stand'; }); return b; })()), el('p.hint', tx('The 3MF opens in Bambu Studio, OrcaSlicer and PrusaSlicer. No supports needed.'))), flat), needs, need)];
  }

  /** What only a resin map has: the parts that are glued in, the room around them, and the two printers. */
  cast() {
    const { c, app } = this, { state } = app, R = d => d.resin, seen = el('p.hint'), cut = el('p.hint'), when = { route: d => !!d.route, water: d => d.show.water && d.style !== 'line', green: d => d.show.forest && d.style !== 'line', names: () => true };
    this.resin = () => {
      const d = app.store.d, r = state.resin, e = app.estimate('resin'), L = state.layout; cut.textContent = !e?.pieces ? '' : e.pieces > 1 ? tx('The map is cut into {n} pieces that fit this plate. You glue them together in the frame.', { n: e.pieces }) : tx('The map fits this plate in one piece.');
      seen.hidden = !r || !L || d.style !== 'city' || !r.houses; if (seen.hidden) return;      // a floor has to be 0.2 mm high before windows fit into it
      seen.textContent = r.windows ? tx('{h} houses with {n} windows. The outlines, floors and many roofs come from OpenStreetMap; the windows are set floor by floor and are not copies of the real ones.', { h: num(r.houses), n: num(r.windows) }) : tx('The houses are too small for windows here. They appear when the map shows at most {far}.', { far: far(Math.max(0.1, L.width / 1000 * (r.floor / 0.2)), d.units === 'mi') });
    };
    c.follow(() => this.resin());
    return c.group(tx('Resin map'), seen, app.small && el('p.hint', tx('A phone leaves out some of the windows to save memory. For the finest file, open the link of this map on a computer.')), el('h4', tx('Glued in, in their own colour')), ...Object.entries(GLUED).map(([k, label]) => c.switch(tx(label), { get: d => glued(d).includes(k), set: (d, v) => { R(d).glue[k] = v; }, when: when[k] })),
      c.slider(tx('Room around the parts'), { min: 0.05, max: 0.4, step: 0.01, get: d => R(d).gap, set: (d, v) => { R(d).gap = v; }, show: v => `${num(v, 2)} mm`, key: 'gap', reset: 0.15, hint: tx('On every side. More room drops in easily, less room sits tighter. The fit test in the download shows what your printers need.') }),
      el('h4', tx('Nozzle for the frame and the parts')), c.choice(tx('Nozzle for the frame and the parts'), { options: ['standard', 'fine'].map(id => ({ id, label: `${num(DETAIL[id].nozzle, 1)} mm` })), get: d => R(d).nozzle, set: (d, v) => { R(d).nozzle = v; } }),
      c.select(tx('Resin printer'), { options: Object.entries(RESIN_PRINTERS).map(([id, p]) => [id, p.plate ? `${tx(p.label)} (${p.plate.join(' \u00d7 ')} mm)` : tx(p.label)]), get: d => R(d).printer, set: (d, v) => { R(d).printer = v; } }), cut);
  }
}

/** Keeps a slider that was made later in step with the design. */
function refresh(part, d, mode, state) {
  const i = part.querySelector('input'), o = part.querySelector('output'), b = part.querySelector('button'), v = mode === 'fit' ? -Math.log2(d.zoom) : Math.log((d.area?.width || 1000) / 1000); if (mode === 'fit' ? d.area : !d.area) return;
  if (mode === 'fit' ? Math.abs(+i.value - v) > 0.011 : step(Math.exp(+i.value) * 1000) !== d.area.width) i.value = v; const t = (Math.max(+i.min, Math.min(+i.max, v)) - i.min) / (i.max - i.min) * 100; i.style.setProperty('--at', t + '%'); o.textContent = mode === 'fit' ? (state.layout ? tx('{far} across', { far: far(state.layout.width, d.units === 'mi') }) : '') : tx('{far} across#width', { far: far(Math.exp(v) * 1000, d.units === 'mi') }); if (b) b.hidden = v === 0 || Object.is(v, -0);
}

/** Colour chooser for one or more parts. */
export function colourPicker(app, roles, anchor, only) {
  const { store } = app; let pop = document.getElementById('picker'); pop?.remove(); const on = new Set(only || roles), now = colorsOf(store.d)[(only || roles)[0]];
  const set = (hex, key = '') => { app.viewer.highlight(null); store.change(d => { for (const r of on) d.colors[r] = hex.toLowerCase(); }, key); mark(hex); };
  const grid = el('div.filaments', FILAMENTS.map(([n, h]) => el('button', { type: 'button', title: tx(n), 'aria-label': tx(n), 'data-c': h, style: { background: h }, onclick: () => set(h) }))), name = el('span'), own = el('input', { type: 'color', value: now, 'aria-label': tx('Your own colour'), oninput: () => set(own.value, 'own-colour') });
  const mark = h => { for (const b of grid.children) b.setAttribute('aria-pressed', b.dataset.c === h.toLowerCase()); name.textContent = filament(filamentName(h)); own.value = h; }; mark(now);
  pop = el('div', { id: 'picker', popover: 'auto', role: 'dialog', 'aria-label': tx('Choose a colour') }, el('div.row', el('b', roles.length === 1 ? tx(ROLES[roles[0]]) : tx('Colour of')), el('button.icon', { type: 'button', 'aria-label': tx('Close'), onclick: () => pop.hidePopover() }, icon('close', 20))),
    roles.length > 1 && el('div.parts', roles.map(r => { const i = el('input', { type: 'checkbox', checked: on.has(r), onchange: () => { if (i.checked) on.add(r); else on.delete(r); } }); return el('label', i, tx(ROLES[r])); })), grid, el('label.own', own, el('span', el('b', tx('Your own colour')), roles[0] !== 'resin' && el('small', rich('closest filament: {name}', { name })))), el('button.link', { type: 'button', onclick: () => { store.change(d => { for (const r of on) delete d.colors[r]; }); pop.hidePopover(); } }, tx('Back to the palette')));
  document.body.append(pop); pop.addEventListener('toggle', e => { if (e.newState === 'closed') { pop.remove(); app.viewer.highlight(null); } }); pop.showPopover();
  const w = pop.offsetWidth, h = pop.offsetHeight, W = innerWidth, H = innerHeight; if (W < 700) { pop.classList.add('sheet'); return; } // It stands over the settings, so the map stays in view while the colours change.
  const box = document.getElementById('panel').getBoundingClientRect(), r = anchor instanceof Element ? anchor.getBoundingClientRect() : null, y = !r ? box.top + 74 : r.bottom + h + 16 < H ? r.bottom + 6 : r.top - h - 6; pop.style.left = Math.min(W - w - 10, box.left + (box.width - w) / 2) + 'px'; pop.style.top = Math.max(10, Math.min(H - h - 10, y)) + 'px';
}
