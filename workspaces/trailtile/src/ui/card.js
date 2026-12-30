// The card of one building: what it is and what can be done with it. It stands beside the building in the 3D view, on phones it covers the settings.
import { el, icon, toast, undoable, narrow, touch } from './dom.js';
import { tx, said, num } from './lang.js';
import { Controls } from './controls.js';
import { looks, setMark, mark, markOf, named, showName, around, beside, MOST } from './marks.js';
import { DETAIL, colorsOf, roofIsEnough } from '../core/design.js';
import { keepOwn, ownName, typeOf, BIGGEST } from '../core/own.js';

const $ = id => document.getElementById(id), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const WHAT = {
  house: tx('House'), flats: tx('Block of flats'), office: tx('Building'), hall: tx('Hall'), shed: tx('Small building'), garage: tx('Garage'), glass: tx('Greenhouse'), canopy: tx('Roof without walls'), chimney: tx('Chimney'), church: tx('Church'), castle: tx('Castle'), palace: tx('Palace'),
  tower: tx('Tower'), gate: tx('Town gate'), bridge: tx('Bridge'), hut: tx('Mountain hut'), townhall: tx('Town hall'), theatre: tx('Theatre'), museum: tx('Museum'), monastery: tx('Monastery'), monument: tx('Monument'), ruins: tx('Ruins'), station: tx('Station'), stadium: tx('Stadium'), other: tx('Building'),
};
/** What a building is, in one or two words, and what people call it. */
export const whatIs = p => p.ruin ? p.kind === 'castle' ? tx('Castle ruins') : WHAT.ruins : WHAT[p.kind] || WHAT.other;
export const called = p => p.name || p.address || whatIs(p);
/** Why it is not on the map. */
const WHY = { 'no room beside its neighbours': tx('There is no room for it beside the others.'), 'outside this map': tx('It lies outside this map.'), 'no outline': tx('The map data does not show its shape.') };
export const whyNot = p => p.no ? WHY[p.no] || said(p.no) : '';
/** The same for somebody who marked it: its middle may lie beside the map. */
export const lost = (app, p, l) => whyNot(p) || (l.on === 'mark' && !l.hide && app.state.layout && (app.state.layout.tiles || [app.state.layout]).every(t => beside(app.toMm(...p.at), t.box)) ? tx('Its middle lies outside this map, so it cannot stand out here.') : '');
export const highOf = (p, miles) => !p.h ? '' : miles ? tx('about {n} ft high', { n: num(Math.round(p.h * 3.28084)) }) : tx('about {n} m high', { n: num(Math.round(p.h)) });
export const times = v => `${num(v, 1)}\u00d7`;
/** Addresses come from other websites, so only ordinary ones become links. */
const web = u => /^https?:\/\/[^\s]+$/.test(u || '') ? u : '';

export class Card {
  constructor(app) {
    this.app = app; this.turn = 0; this.place = null; this.box = el('section', { id: 'card', tabIndex: -1, hidden: true });
    app.store.on(() => { if (this.place || this.around_) this.c.sync(); });
    addEventListener('keydown', e => { if (e.key !== 'Escape' || this.box.hidden || document.querySelector('dialog[open], #picker')) return; e.preventDefault(); if (this.sub) this.fill(); else this.close(true); });
    new ResizeObserver(() => this.inside()).observe(this.box); new ResizeObserver(() => this.put()).observe($('stage'));
  }

  // ---------------------------------------------------------------- which building
  /** Somebody pointed at a building: hit is {role, at: [x, y, z]} of the 3D view. False when this map has no single buildings. */
  pick(hit, e) {
    const { app } = this, { state } = app; if (!hit.at || !state.places && !state.busy || !hit.house && !this.bridge(hit.at)) return false; const turn = ++this.turn, colour = () => { this.close(); app.pickColour([hit.role], { x: e.clientX, y: e.clientY }); };
    const slow = setTimeout(() => { if (turn === this.turn) this.wait(hit); }, state.placed && !state.places.near ? 90 : 400);      // a wide map asks for the building on the internet
    const ask = late => this.at_(hit, late).then(p => { clearTimeout(slow); if (turn !== this.turn) return; if (p) this.show(p, hit); else if (late) this.close(); else colour(); }, err => { clearTimeout(slow); if (turn !== this.turn) return; this.close(); if (!late && err.name !== 'AbortError') toast(err.message, { bad: true }); });
    if (state.placed) ask(); else this.held = () => { if (turn === this.turn && state.places) ask(true); else { clearTimeout(slow); if (turn === this.turn) this.close(); } };      // the houses of this map are still on their way: the answer comes with them
    return true;
  }
  /** The building at a spot of the map. Eaves and cornices stand out over its outline, so it may begin a little behind the spot. late: the spot is from the time when plain blocks stood there, and the real house may stand beside it. */
  async at_({ at: [x, y], dir, house }, late) {
    const at = async (a, b) => (await this.app.engine.ask('pick', { x: a, y: b })).place, p = await at(x, y); if (p || !house || !this.app.state.places?.near) return p;
    if (dir) for (const r of [0.4, 0.8, 1.4, 2.2, 3.2]) { const q = await at(x + r * dir[0], y + r * dir[1]); if (q) return q; }
    if (late) for (const r of [1.2, 2.5]) for (let i = 0; i < 8; i++) { const q = await at(x + r * Math.cos(i * Math.PI / 4), y + r * Math.sin(i * Math.PI / 4)); if (q) return q; } return null;
  }
  /** Somebody who pointed at a building before the engine knew the buildings gets the answer now. */
  serve() { const f = this.held; this.held = null; f?.(); }
  /** A bridge lies flat on the ground, so its place tells whether one is meant. */
  bridge([x, y]) { const { places, layout } = this.app.state; return !!places && places.list.some(q => q.kind === 'bridge' && Math.hypot(q.x - x, q.y - y) < q.size * layout.scale * 0.55); }
  /** Shows a place that the engine has told about: the view goes there first. */
  open(p, back) {
    const { app } = this, turn = ++this.turn, { viewer } = app; if (!app.state.placed) { const [x, y] = app.toMm(...p.at); p = { ...p, x, y, big: 1 }; } const mm = p.size * app.state.layout.scale * (p.big || 1), z = app.groundAt([p.x, p.y]), r = Math.max(1, mm * 0.55); this.back = back; viewer.moved = true; viewer.view('close', 700, [p.x, p.y, z], clamp(mm * 6, 45, 160));
    this.show({ ...p, ring: Array.from({ length: 24 }, (_, i) => [p.x + r * Math.cos(i * Math.PI / 12), p.y + r * Math.sin(i * Math.PI / 12)]) }, { at: [p.x, p.y, z], role: '' }); this.box.classList.toggle('late', !!viewer.anim); setTimeout(() => { this.box.classList.remove('late'); if (turn === this.turn) this.put(); }, viewer.anim ? 720 : 0); if (back) this.box.focus({ preventScroll: true });
    this.rough = true; if (app.state.placed) this.refine();
  }
  /** The building that somebody has searched for: what can be done with it stands beside it, and the whole piece stays in sight. p: as the engine tells about it. */
  meet(p) { this.turn++; this.show(p, { at: [p.x, p.y, this.app.groundAt([p.x, p.y])], role: '' }); }
  /** Gets the real outline and the address of a building from the list, on a wide map from the internet. */
  async refine() {
    const p = this.place, { turn } = this, a = await this.app.engine.ask('pick', { x: p.x, y: p.y }).catch(() => ({})); if (turn !== this.turn || a.place?.id !== p.id) return;
    this.rough = false; Object.assign(p, a.place); this.trace(); this.light(); this.facts(); this.news?.(); this.c.sync(); this.put();
  }
  /** The outline as the building stands in the world, without what the map did to it: a grown one has moved a little. */
  trace() { const { app, place: p } = this, c = app.toMm(...p.at), f = p.big || 1; this.ll = p.ring.map(v => app.toLonLat(c[0] + (v[0] - p.x) / f, c[1] + (v[1] - p.y) / f)); }
  wait(hit) {
    this.place = this.around_ = null; this.at = hit.at; const r = 1.4; this.app.viewer.spotlight(Array.from({ length: 20 }, (_, i) => [hit.at[0] + r * Math.cos(i * Math.PI / 10), hit.at[1] + r * Math.sin(i * Math.PI / 10)]), false);
    this.box.setAttribute('aria-label', tx('Building')); this.box.replaceChildren(this.head(tx('Which building is it?')), el('div.wait', { role: 'status' }, el('span', tx('Looking it up in OpenStreetMap')), el('div', el('i')))); this.appear();
  }
  show(p, hit) {
    this.around_ = null; if (this.place?.id !== p.id) this.models_ = null; this.place = p; this.rough = false; this.at = hit.at; this.role = hit.role; this.trace();
    this.light(); this.fill(); this.appear();
  }
  /** The line around the building. One that is marked keeps its own colour. */
  light(flash = true) { this.app.viewer.spotlight(this.place.ring, flash, looks(this.app.store.d, this.place).color ? 0 : undefined, this.place.kind === 'bridge'); }
  appear() { const was = this.box.hidden; this.box.hidden = false; this.put(); this.box.scrollTop = 0; if (was) this.word = document.body.dataset.drop; document.body.dataset.drop = this.around_ ? this.word : tx('Drop a 3D model of this building here'); $('hint').hidden = true; }
  /** A card for something else than a building, such as a name or a text on the frame. at: where it is in mm, ring: its outline, body: what stands in the card, c: its controls. */
  thing({ at, ring, title, small, body, c }) {
    this.turn++; const { viewer } = this.app; viewer.spotlight(null); this.place = this.sub = this.news = null; this.at = at; this.around_ = ring || [at]; this.c = c; this.box.setAttribute('aria-label', title); this.box.replaceChildren(this.head(title, small), el('div.card-in', ...body)); this.appear();
  }
  close(back) {
    this.turn++; this.around_ = null; if (this.box.hidden) return; this.box.hidden = true; this.place = this.sub = null; this.app.viewer.spotlight(null); document.body.dataset.drop = this.word || document.body.dataset.drop; if (!back) return; const to = this.back?.isConnected ? this.back : this.app.viewer.el; this.back = null; to.focus({ preventScroll: true });
  }
  /** The engine has built the map again: the building may be bigger, stand elsewhere, or be gone. */
  renew(list) {
    this.serve(); const p = this.place, { app } = this; if (!p) return; const q = list.find(q => q.id === p.id); if (!q && !app.inMap(...p.at)) { this.close(); return; }
    const c = app.toMm(...p.at), f = q?.big || 1, o = q ? [q.x, q.y] : c; Object.assign(p, q ? { ...q, name: q.name || p.name } : { on: '', big: 1, model: null, no: '' }); p.ring = this.ll.map(l => { const v = app.toMm(...l); return [o[0] + (v[0] - c[0]) * f, o[1] + (v[1] - c[1]) * f]; });
    this.light(false); this.news?.(); this.c.sync(); if (this.rough) this.refine();
  }

  // ---------------------------------------------------------------- where the card stands
  /** Beside the building, on small screens over the settings. */
  put() {
    if (this.box.hidden) return; const { viewer } = this.app, stage = $('stage'), W = stage.clientWidth, sheet = narrow.matches || W < 620 || innerHeight <= 500, home = sheet ? $('panel') : $('over'); if (this.box.parentNode !== home) home.append(this.box); this.box.classList.toggle('sheet', sheet);
    if (sheet) { this.box.style.left = this.box.style.top = ''; return; } const w = this.box.offsetWidth, h = this.box.offsetHeight, z = this.at[2], P = (this.place?.ring || this.around_ || [this.at]).flatMap(p => [viewer.screen([p[0], p[1], z]), viewer.screen([p[0], p[1], Math.max(1, z - 4)])]), X = P.map(p => p[0]), Y = P.map(p => p[1]), a = Math.min(...X), b = Math.max(...X);
    const x = b + 26 + w < W - 12 ? b + 26 : a - 26 - w > 12 ? a - 26 - w : W - w - 14; this.box.style.left = Math.round(x) + 'px'; this.box.style.top = Math.round((Math.min(...Y) + Math.max(...Y)) / 2 - h * 0.38) + 'px'; this.inside();
  }
  inside() { if (this.box.hidden || this.box.classList.contains('sheet')) return; const H = $('stage').clientHeight, h = this.box.offsetHeight, x = this.box.offsetLeft, y = this.box.offsetTop, to = Math.max(74, Math.min(H - h - (x < 280 ? 80 : 14), y)); if (to !== y) this.box.style.top = to + 'px'; }

  // ---------------------------------------------------------------- what it says
  head(title, small, back) { return el('header', back && el('button.icon', { type: 'button', title: tx('Back'), 'aria-label': tx('Back'), onclick: back }, icon('left')), el('div', el('h3', title), small && (small.nodeType ? small : el('small', small))), el('button.icon', { type: 'button', title: tx('Close'), 'aria-label': tx('Close'), onclick: () => this.close(true) }, icon('close', 20))); }
  /** Changes the design; `key` joins quick changes to one step for undo. */
  change(fn, key) { let ok = true; this.app.store.change(d => { ok = fn(d) !== false; }, key); if (!ok) toast(tx('A map can have {n} marked buildings. Take one back first.', { n: MOST }), { bad: true }); }
  fill() {
    const { app } = this, { store } = app, p = this.place, c = this.c = new Controls(store), bridge = p.kind === 'bridge', L = d => looks(d, p), put = (what, key) => this.change(d => setMark(d, p, what), key), high = d => roofIsEnough(d, p, (app.state.layout?.scale || 0) * L(d).big), seen = d => d.style === 'city' && !DETAIL[d.detail].resin && (p.h || 0) * (app.state.layout?.scale || 0) * L(d).big > 2, name = called(p), mi = store.d.units === 'mi'; this.sub = null; this.box.setAttribute('aria-label', name);
    const known = el('small'), title = el('span'), own = () => L(store.d).name; this.facts = () => { title.textContent = own() || name; known.textContent = [own() || p.address ? whatIs(p) : '', own() && p.address, highOf(p, mi), p.year && tx('from the year {n}', { n: p.year })].filter(Boolean).join(', '); }; this.facts();
    // marked in colour
    const dot = el('i'), word = el('span'), main = el('button.marker', { type: 'button', onclick: () => this.change(d => mark(d, p, undefined, high(d))) }, dot, word), ink = el('button.link', { type: 'button', onclick: () => app.pickColour(['mark'], ink) }, tx('Another colour'));
    c.follow(d => { const on = L(d).color; main.setAttribute('aria-pressed', on); word.textContent = on ? tx('Marked') : tx('Mark it'); dot.style.background = colorsOf(d).mark; ink.hidden = !on; });
    const part = !bridge && c.choice(tx('What gets the colour'), { options: [{ id: 'roof', label: tx('Only the roof') }, { id: 'all', label: tx('The whole building') }], get: d => L(d).roof ? 'roof' : 'all', set: (d, v) => { setMark(d, p, { roof: v === 'roof' }); } }); if (part) c.follow(d => { part.hidden = !L(d).color || !seen(d) && !L(d).roof; });      // a second colour through every layer of a house costs a lot
    // its name
    const field = el('input', { type: 'text', maxLength: 60, autocomplete: 'off', spellcheck: false, 'aria-label': tx('Name on the map'), placeholder: p.name || tx('For example: Our house'), oninput: () => put({ name: field.value.trim() }, 'mark-name') }), show = el('input', { type: 'checkbox', role: 'switch', id: 'show-name-field', onchange: () => { const on = show.checked; this.change(d => showName(d, p, on)); if (on && !field.value) field.focus(); } });
    c.follow(d => { const m = markOf(d, p), v = m ? m.name : p.name || '', on = named(d, p); show.checked = on; field.hidden = !on; if (field.value.trim() !== v && !(document.activeElement === field && !v)) field.value = v; });
    // its size, and what the map made of it
    const size = c.choice(tx('How big'), { options: [...new Set([1, 1.5, 2, 3, L(store.d).big])].sort((a, b) => a - b).map(v => ({ id: v, label: times(v) })), get: d => L(d).big, set: (d, v) => { setMark(d, p, { big: +v }); } }), note = el('p.hint', { hidden: true });
    const now = el('small'), from = el('a.icon', { target: '_blank', rel: 'noopener', title: tx('Where it comes from'), 'aria-label': tx('Where it comes from'), hidden: true }, icon('out', 19)), look = el('div.model', this.row('cube', tx('3D model'), now, () => this.models(), 'right'), from), only = this.row('whole', bridge ? tx('Only this bridge') : tx('Only this building'), el('small', tx('It fills the map, with a little around it')), () => this.only());
    this.news = () => { const l = L(store.d); note.textContent = lost(app, p, l) || (p.on && p.big > l.big + 0.06 ? tx('It stands {n} times bigger than real here, so that it can be seen.', { n: num(p.big, 1) }) : p.on && p.big < l.big - 0.06 ? p.big < 1.06 ? tx('There is no room to make it bigger here.') : tx('There is room for {n} here.', { n: times(p.big) }) : ''); note.hidden = !note.textContent; };
    c.follow(d => { this.news(); this.tell(now, L(d).model, from); only.hidden = !!d.area && d.area.width < around(p).only * 1.25; });
    const body = el('div.card-in', !bridge && el('div.marks', main, ink), part, el('label.switch', el('span', tx('Show its name')), show), field, !bridge && el('h4', tx('How big')), !bridge && size, note, el('div.rows', only, !bridge && look, !bridge && this.row('hide', tx('Leave it out'), null, () => put({ hide: true })), this.role && this.role !== 'mark' && this.row('look', this.role === 'resin' ? tx('Colour of the resin') : bridge ? tx('Colour of this surface') : tx('Colour of all buildings'), null, () => app.pickColour([this.role], this.box))));
    const gone = el('div.card-in', el('p', tx('This building is left out of the map.')), el('button.btn', { type: 'button', onclick: () => put({ hide: false }) }, icon('undo', 20), el('span', tx('Put it back')))); c.follow(d => { const h = L(d).hide; body.hidden = h; gone.hidden = !h; });
    c.follow(() => this.facts()); this.box.replaceChildren(this.head(title, known), body, gone);
  }
  row(ico, text, small, onclick, more) { return el('button', { type: 'button', onclick }, icon(ico, 21), el('span', el('b', text), small), more && icon(more, 18)); }
  /** Writes down which model stands there now, and where it comes from. */
  async tell(to, key, from) {
    const { state } = this.app, m = this.place?.model, page = web(m?.page); if (from) { from.hidden = !page || !!m.own; if (page) from.href = page; }
    if (!key.startsWith('own:')) { const what = m && [!m.scan && m.title, m.author, m.licence].filter(Boolean).join(', '); to.textContent = !m ? tx('From map data') : m.scan ? tx('Measured from the air: {what}. Close up, its windows are drawn.', { what }) : tx('Real 3D model: {what}', { what }); return; }
    to.textContent = tx('Your own file'); const n = await ownName(key.slice(4)); to.textContent = !n ? tx('Your file is not on this device') : state.busy || !this.place?.on || this.place.model?.own ? n : tx('{file} could not be used here', { file: n });
  }
  /** The engine has finished. */
  ready() { this.serve(); if (this.place) this.c.sync(); }

  // ---------------------------------------------------------------- what it does
  /** The building fills the map, with a little of what stands around it. */
  only() {
    const { app } = this, { store, state, viewer } = app, p = this.place, name = p.name || p.address || '', own = store.d.title && store.d.title !== state.fileTitle; this.close(); if (name && !(own && store.d.route)) state.fileTitle = name;
    store.change(d => { d.area = { center: p.at, width: around(p).only }; d.zoom = 1; d.style = 'city'; d.names.move = {}; if (name && !own) d.title = name; }); state.focus = { at: p.at, size: p.size, h: p.h }; viewer.moved = false; viewer.view('start', 700);
    undoable(store, name ? tx('Now the map shows only this: {name}.', { name }) : tx('Now the map shows only this building.'));
  }
  /** Which 3D model stands on the map: found ones, the shape of the map data, or a file of one's own. */
  async models() {
    const { app } = this, { store } = app, p = this.place, turn = this.turn, L = d => looks(d, p), list = el('div.models', { role: 'radiogroup', 'aria-label': tx('3D model') }, el('p.hint', { role: 'status' }, tx('Looking for 3D models'))), more = el('div'), c = this.c = new Controls(store); this.sub = 'models'; this.news = null;
    const file = el('input', { type: 'file', accept: '.stl,.obj,.3mf,.glb', hidden: true, 'aria-label': tx('3D model'), onchange: () => { const f = file.files[0]; file.value = ''; if (f) this.own(f); } });
    this.box.replaceChildren(this.head(tx('3D model'), called(p), () => this.fill()), el('div.card-in', list, el('button.btn', { type: 'button', onclick: () => file.click() }, icon('upload', 20), el('span', tx('Use my own file'))), file, el('p.hint', touch ? tx('STL, OBJ, 3MF or GLB. The file stays on this phone or tablet, so a link to this map does not carry it.') : tx('STL, OBJ, 3MF or GLB. You can also drop the file here. It stays on this computer, so a link to this map does not carry it.')), more)); this.box.scrollTop = 0; this.put();
    // asked for with the name that the map data has: what somebody calls a house is nobody else's business
    const { id, known: name = '', kind, at, size, h, address, wikidata } = p, r = this.models_ || await app.engine.ask('models', { place: { id, name, kind, at, size, h, address, wikidata, ringLL: [this.ll] } }).catch(() => ({ found: [], more: [] })); if (turn !== this.turn || this.sub !== 'models') return; this.models_ = r; const found = r.found || [], items = [];
    const item = (id, title, small, pic, page) => { const i = el('input', { type: 'radio', name: 'model', value: id, onchange: () => this.change(d => { if (id !== 'none') d.show.models = true; return setMark(d, p, { model: id }); }) }), e = el('div.model', el('label', i, web(pic) && el('img', { src: pic, alt: '', width: 64, height: 64, loading: 'lazy', onerror: e => e.target.remove() }), el('span', el('b', title), el('small', small))), web(page) && el('a.icon', { href: page, target: '_blank', rel: 'noopener', title: tx('Where it comes from'), 'aria-label': tx('Where it comes from') }, icon('out', 19))); items.push({ id, i }); return e; };
    const mine = el('small'), own = item('own', tx('Your own file'), '', null), any = found.length > 0; own.querySelector('small').replaceWith(mine); items.pop();
    const plain = item(any ? 'none' : '', tx('From map data'), tx('Built from its outline, height and roof')), none = el('p', tx('No finished 3D model of this building was found, so it is built from the map data.'));
    list.replaceChildren(...(any ? [item('', tx('The best one'), tx('Chosen for you, also when a better one appears')), ...found.map(m => item(m.key, m.title, [m.author && tx('by {name}', { name: m.author }), m.licence].filter(Boolean).join(', '), m.picture, m.page))] : [none]), plain, own);
    c.follow(d => { const m = d.show.models ? L(d).model : any ? 'none' : '', o = m.startsWith('own:'); own.hidden = !o; plain.hidden = !any && !o; none.hidden = o; own.querySelector('input').checked = o; if (o) this.tell(mine, m); for (const q of items) q.i.checked = q.id === m || !any && !o; });
    const others = (r.more || []).filter(m => web(m.page)).slice(0, 6); if (others.length) more.replaceChildren(el('h4', tx('Also on other sites')), el('p.hint', tx('You may need a free account there. Download the model and drop the file here.')), ...others.map(m => el('a.away', { href: m.page, target: '_blank', rel: 'noopener' }, web(m.picture) && el('img', { src: m.picture, alt: '', width: 64, height: 64, loading: 'lazy', onerror: e => e.target.remove() }), el('span', el('b', m.title), el('small', [new URL(m.page).hostname.replace(/^www\./, ''), m.author && tx('by {name}', { name: m.author }), m.licence].filter(Boolean).join(', '))), icon('out', 18)))); this.put();
  }
  /** Files that were dropped on the page: true when they are meant for this card. */
  takes(files) {
    const f = files.find(f => /\.(stl|obj|3mf|glb|gltf|ply|fbx|dae|blend)$/i.test(f.name)); if (!f) return false;
    if (this.place) this.own(f); else toast(tx('Open the building that this model belongs to first, then drop the file again.')); return true;
  }
  async own(file) {
    const p = this.place, bad = t => toast(t, { bad: true }); if (file.size > BIGGEST) return bad(tx('This file is too big. A model can have {n} MB.', { n: BIGGEST / 1e6 })); let hash; const bytes = new Uint8Array(await file.arrayBuffer());
    if (!typeOf(bytes)) return bad(tx('This is no 3D model that can be used here. Save it as STL, OBJ, 3MF or GLB.')); try { hash = await keepOwn(bytes, file.name); } catch (e) { console.error(e); return bad(tx('This browser window cannot keep files. Try it in a normal window.')); }
    this.change(d => { d.show.models = true; return setMark(d, p, { model: 'own:' + hash }); }); toast(tx('{file} takes the place of this building.', { file: file.name }));
  }
}

