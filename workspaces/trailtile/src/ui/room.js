// "At home": finished pieces in true size on the wall of a room, in the light of that room.
//   const r = await openRoom(app, { pieces, room, paint, mood, onplace })     opens the window; r.box is the dialog (it fires "close"), r.close() closes it, r.ready waits for the first finished picture
//     pieces    [{ id, name, baked, at: { x, y, turn, stands } }]   baked: what bake() gives, or a function that brings it (or o: what taken() gives). Without a list: the map that is open in the editor, and beside it, when the visitor wants that, the other maps of the basket.
//               A piece whose function takes long is hung when it comes, one whose function throws is left out. A piece without `at` gets a free spot beside the others.
//     room      'living', 'desk', 'hallway', 'runner'; paint: '#rrggbb', without it the wall suits the pieces; mood: 'day' or 'evening'. What the visitor chose last is remembered.
//     onplace   is called with [{ id, at }] when something was moved, turned, added or removed; r.name is the room
//   const canvas = await picture(app, { room, mood, paint, w, h, view, pieces })     the finished photograph without any window
import { el, icon, narrow, save, svg, toast } from './dom.js';
import { num, tx } from './lang.js';
import { slug } from '../core/files.js';
import { kindOf } from '../core/looks.js';
import { CONFIG } from '../../config.js';
import { colorsOf, sizesOf } from '../core/design.js';
import { hex, looks } from '../core/palettes.js';
import { mostTiles, wholeOf } from '../core/tiles.js';
import { likely } from '../core/estimate.js';
import { designOf, freeze, keyFor, textOf, titleOf } from '../core/basket.js';
import { opened, packed, taken } from './bake.js';
import { basket, current, LOOK } from './basket.js';
import { redraw } from './basketshots.js';
import { finished, isWhole, progress } from './finished.js';
import { Hang, few, nearer, photo, sized, wallOf } from './hang.js';
import { Model } from './model.js';
import { money } from './parts.js';
import { half, paper } from './paper.js';
import { beside, box, clear, occupied, plan, same, six, snap, twins, WALLS } from './placing.js';
import { db, OwnWall } from './ownwall.js';

/** The rooms one can choose, in the order of their buttons. Their numbers are in placing.js. */
const NAMES = { living: () => tx('Living room'), hallway: () => tx('Hallway'), runner: () => tx('Big wall'), desk: () => tx('Desk#room'), top: () => tx('Desk#room'), own: () => tx('My own wall') }, OPEN = Object.keys(WALLS).filter(k => !WALLS[k].hidden);
export const PAINTS = [['#ffffff', () => tx('White')], ['#ece3d3', () => tx('Cream#wall')], ['#cdbfa9', () => tx('Sand#wall')], ['#98a48c', () => tx('Sage')], ['#5d6a50', () => tx('Forest#wall')], ['#93a8b7', () => tx('Dusty blue')], ['#30465c', () => tx('Night blue')], ['#b9755a', () => tx('Terracotta')], ['#3b3e41', () => tx('Graphite')]];
/** The first colour of the wall, until somebody chooses one: white, unless a piece would be lost on it. Then a calm darker one that differs enough from all of them. edges: the colours of the pieces at their edge. */
const SUIT = ['#ffffff', '#98a48c', '#93a8b7', '#b9755a', '#cdbfa9'], apart = (c, edges) => Math.min(...edges.map(e => looks(c, e)));
export const suits = edges => !edges.length ? SUIT[0] : SUIT.find(c => apart(c, edges) > 0.16) || SUIT.reduce((a, b) => apart(b, edges) > apart(a, edges) ? b : a);
const edgeOf = o => hex([16, 8, 0].map(k => o.edge.reduce((s, c) => s + (c >> k & 255), 0) / o.edge.length));
const LITTLE = 300;      // mm: narrower than this a piece is small on a wall
let advised = false;      // the word about the size above a sofa is said once in a visit
const KEY = 'trailtile.room', calm = matchMedia('(prefers-reduced-motion: reduce)'), keep = (v, a, b) => Math.max(a, Math.min(b, v)), ease = f => f * f * (3 - 2 * f), cm = v => num(v / 10, v < 1000 && Math.abs(v / 10 - Math.round(v / 10)) > 0.05 ? 1 : 0), round_ = v => v < 100 ? cm(v) : num(Math.round((v + 0.05) / 10));      // round_: as everywhere on the site, so that the room and the panel say the same (0.05: 624.98 is 62.5 cm and becomes 63 there, too)
const stored = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }, store = v => { try { localStorage.setItem(KEY, JSON.stringify({ ...stored(), ...v })); } catch { /* then it is asked again next time */ } };
let styled = null; const dress = () => styled ||= new Promise(ok => document.head.append(el('link', { rel: 'stylesheet', href: new URL('./room.css', import.meta.url).href, onload: ok, onerror: ok })));
const tall = () => innerHeight > innerWidth * 1.1;
/** The map that is open, as a piece for the wall, as soon as the 3D view shows the whole of it. */
const mine = async (app, stop, meanwhile) => { if (!await finished(app, stop, { meanwhile })) throw new Error('this map is not there'); const d = app.store.d; return { id: 'open', d, name: named(d), o: await taken(app.viewer, { px: (few() ? 768 : 1280) * (app.viewer.lay.tiles?.length > 1 ? 1.6 : 1), lit: false }) }; }, named = d => d.title || tx('Your map');
/** The finished picture of just this map from an earlier time, or null: the last one that hung here is kept, and those of the basket are. */
const lately = async d => { try { const v = await db('readonly', s => s.get('open')), b = v?.look === LOOK && v.key === JSON.stringify(d) ? v.baked : (await current(keyFor({ d: freeze(d) })))?.baked; return b ? await opened(b) : null; } catch { return null; } };
const keepIt = async (d, o) => { try { const baked = await packed(o); await db('readwrite', s => s.put({ key: JSON.stringify(d), look: LOOK, baked }, 'open')); } catch { /* then it is built again */ } };
/** With towers or peaks this high a piece lies on the desk, like the model of an architect: from the front nobody would recognise it. steep: a model rather than a map, it begins there and never stands on feet. */
const over = (p, at) => { const b = box(p); return [at.x + b[0], at.y + b[1], at.x + b[2], at.y + b[3]]; };      // what a piece covers on the wall: [x0, y0, x1, y1]
/** A stand-in for a map whose picture is still coming, as large as the real one. */
const dummy = (id, d) => { const { w, h, n } = wholeOf(d); return { id, turn: 0, o: { shape: d.shape, size: [w, h], parts: n > 1 ? { length: n } : undefined, outer: [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]] } }; };
const LOFTY = 30, lofty = o => o.top - (o.rim || 0) > LOFTY, steep = o => lofty(o) && o.top - (o.rim || 0) > 0.2 * Math.min(...o.size), house = app => kindOf(app.store.d) === 'building', model = app => house(app) || isWhole(app) && app.viewer.light.high - (app.viewer.lay.levels?.rim || 0) > LOFTY;
let queue = Promise.resolve();      // maps of the basket without a picture are made one after another
const nap = ms => new Promise(ok => setTimeout(ok, ms)), spotOf = ({ x, y, z, turn, stands, lies }) => ({ x, y, z, turn, stands: !!stands, lies: !!lies });
// ---------------------------------------------------------------- the window
export async function openRoom(app, how = {}) {
  if (!how.pieces && !app.viewer?.lay && !app.state.busy) { toast(tx('Make or open a map first. Then you can see it in a room.')); return { box: null, close() {}, ready: Promise.resolve() }; }
  const r = new Room(app, how); (window.trailtile ||= {}).room = r; r.open(); return r;
}

class Room {
  constructor(app, how) {
    const last = stored(), one = how.pieces?.length === 1 && how.pieces[0].at; Object.assign(this, { app, how, pieces: [], due: [], sizes: !!last.sizes, marks: [], own: new OwnWall(this), along: false, house: !how.pieces && house(app), tower: !how.pieces && model(app), laid: one ? !!one.lies : undefined }); this.name = OPEN.find(k => k === how.room) || OPEN.find(k => k === (this.house ? last.model || 'desk' : last.room)) || (how.pieces?.length > 7 ? 'runner' : 'living'); this.mood = how.mood || last.mood || 'day';
    this.along = !!last[this.house ? 'modelAlong' : 'along'] && this.others().length > 0;      // a building begins alone on the desk, until somebody wants the others beside one
    const own = [how.paint, last.wall].find(c => /^#[0-9a-f]{6}$/i.test(c)); this.chose = !!own; this.paint = own || (how.pieces ? '#ffffff' : suits([app.store.d, ...(this.along ? this.others().map(designOf) : [])].map(d => colorsOf(d).frame)));      // a colour chosen by hand stays, also for the next piece
    this.ready = new Promise((ok, bad) => { this.fine = ok; this.bad = bad; }); this.ready.catch(() => {});
  }
  /** The photograph that belongs to the room: the desk has a second one from above, for a piece that lies on it. laid: what the visitor wants, tower: what suits the piece. */
  get scenery() { return this.name === 'desk' && this.single && (this.laid ?? this.tower) ? 'top' : this.name; }
  get room() { return this.name === 'own' && this.own.some ? this.own.numbers : WALLS[this.scenery]; }
  /** The same numbers for arranging pieces. A phone never shows the whole width of a wall: pieces that would be cut off by the edge of the picture get one more row there. And on the desk a piece lies further away from the tools at the bottom. */
  get wall() { const r = this.room; return !this.W || this.S.room.plain ? r : { ...r, most: this.limits()[1] * 0.94, at: r.at && narrow.matches ? r.at - 90 : r.at }; }
  /** Whether only one piece belongs here: then it may stand or lie on the desk. */
  get single() { return this.how.pieces ? this.how.pieces.length === 1 : !this.along; }
  /** The map that is open in the editor: it follows the size and the editor, all others are pictures. */
  get live() { return this.how.pieces ? undefined : this.pieces.find(p => p.id === 'open'); }
  /** The maps of the basket that can hang beside the open one: neither this map once more nor the version of it that is still in the basket. */
  others() { if (this.how.pieces) return []; const { d } = this.app.store, t = JSON.stringify(d), own = basket.state(this.app).piece?.id; return basket.list().filter(p => designOf(p) && p.id !== own && textOf(p) !== t); }


  open() {
    dress(); const b = (i, t, f, more = {}) => el('button', { type: 'button', title: t, 'aria-label': t, onclick: f, ...more }, icon(i));
    this.canvas = el('canvas', { 'aria-hidden': 'true' }); this.over = svg('svg', { class: 'room-lines', 'aria-hidden': 'true' }); this.hands = el('div.room-pieces'); this.knob = this.turner(); this.stage = el('div.room-stage', { tabIndex: 0, role: 'group', 'aria-label': tx('Photo of the room. Drag to look around, scroll or pinch to come closer.') }, this.canvas, this.over, this.hands, this.knob);
    this.info = el('p'); this.busy = el('div.room-busy', { role: 'status' }, this.room.bed ? tx('Putting it on the desk') : tx('Hanging it on the wall')); this.tip = el('div.room-tip', { role: 'status', hidden: true });
    this.rooms = el('div.room-rooms', { role: 'radiogroup', 'aria-label': tx('Room') }, OPEN.map(k => el('button', { type: 'button', role: 'radio', 'data-room': k, 'aria-checked': String(k === this.name), onclick: () => k === 'own' && !this.own.some ? this.own.ask() : this.go({ room: k }) }, k === 'own' ? el('canvas', { width: 192, height: 120, 'aria-hidden': 'true' }) : el('img', { src: new URL(`../../assets/rooms/${k}-tiny.webp`, import.meta.url).href, alt: '', width: 96, height: 64, loading: 'lazy' }), k === 'own' ? icon('camera', 28) : '', el('span', NAMES[k]()))));
    this.paints = el('div.room-paints', { role: 'radiogroup', 'aria-label': tx('Colour of the wall') }, PAINTS.map(([c, t]) => el('button', { type: 'button', role: 'radio', title: t(), 'aria-label': t(), 'data-paint': c, 'aria-checked': String(c === this.paint), style: { '--c': c }, onclick: () => this.brush(c) })), el('label.room-own', { title: tx('Another colour') }, el('span.sr', tx('Another colour')), el('input', { type: 'color', value: this.paint, oninput: e => this.brush(e.target.value) })));
    this.moods = el('div.room-moods', { role: 'group', 'aria-label': tx('Light') }, [['day', tx('Day'), sun], ['evening', tx('Evening'), moon]].map(([k, t, i]) => el('button', { type: 'button', 'data-mood': k, 'aria-pressed': String(k === this.mood), onclick: () => this.go({ mood: k }) }, i(), el('span', t))));
    this.tidy = b('hexa', tx('Arrange nicely'), () => this.arrange(), { hidden: true }); this.view = b('whole', tx('Whole room'), () => { clearTimeout(this.glide); if (this.far) this.come(700); else this.whole(); }); this.measure = b('ruler', tx('Show the sizes'), () => { this.sizes = !this.sizes; store({ sizes: this.sizes }); this.measure.setAttribute('aria-pressed', String(this.sizes)); this.mark(); }, { 'aria-pressed': String(this.sizes) }); this.shoot = el('button.sign', { type: 'button', onclick: () => this.keepPicture() }, el('span', tx('Save picture')));
    this.wallTools = el('div.room-wall', this.paints, this.moods); this.with = this.how.pieces ? null : el('button.room-with', { type: 'button', inert: true, onclick: () => this.company(!this.along) }, icon('basket', 20), el('span'), el('i')); this.tools = el('div.room-tools', this.rooms, this.with ? el('div.room-mine', this.sizer(), this.with) : '', this.wallTools, el('div.room-more', this.view, this.tidy, this.measure), this.shoot);
    this.offer = el('div.room-offer', { role: 'status', hidden: true });
    this.one = el('div.room-one', { role: 'toolbar', 'aria-label': tx('This piece'), hidden: true });
    this.box = el('dialog.room', { 'aria-label': tx('At home'), oncancel: e => { e.preventDefault(); if (this.own.sheet) this.own.shut(); else if (this.own.on) this.own.measure(false); else this.close(); }, onclose: () => this.close() }, this.stage, el('div.room-top', el('div.room-title', el('h2', tx('At home')), this.info), this.how.pieces ? '' : this.app.ways?.('home'), el('button.icon.solid', { type: 'button', title: tx('Close'), 'aria-label': tx('Close'), onclick: () => this.close() }, icon('close'))), this.one, this.busy, this.tip, this.offer, this.tools);
    for (const t of ['dragenter', 'dragover', 'dragleave', 'drop', 'paste']) this.box.addEventListener(t, e => this.own.dropped(e)); this.tools.inert = true; if (this.with) { this.count(); this.offBasket = basket.on(() => this.count()); }
    const { viewer } = this.app; this.beneath = !viewer?.away; if (this.beneath && viewer) viewer.away = true; document.body.append(this.box); this.box.showModal(); this.stage.focus({ preventScroll: true }); history.pushState({ ...history.state, room: true }, ''); this.left = () => { if (!history.state?.room) this.close(); }; addEventListener('popstate', this.left);      // "back" on a phone leaves this view, not the page
    this.start().then(() => this.fine(this), e => { this.bad(e); if (this.closed) return; console.error(e); toast(tx('This view could not be opened. Reload the page and try again.'), { bad: true }); this.close(); });
  }
  /** The tools beside the rooms: colours and time of day, or what belongs to the photo of the visitor. */
  dressOwn() { this.wallTools.replaceChildren(...(this.name === 'own' && this.own.some ? this.own.tools() : [this.paints, this.moods])); this.wallTools.classList.toggle('photo', this.name === 'own'); this.fit(); }
  /** The photo of the visitor as the small picture of its button. */
  thumb() { const c = this.rooms.querySelector('canvas'), x = c.getContext('2d'), p = this.own.pic; c.parentElement.classList.toggle('some', !!p); x.clearRect(0, 0, 192, 120); if (p) { const k = Math.max(192 / p.width, 120 / p.height); x.drawImage(p, 96 - p.width * k / 2, 60 - p.height * k / 2, p.width * k, p.height * k); } }
  /** A room as Hang wants it. */
  scene(name = this.scenery) { return name === 'own' ? Promise.resolve(this.own.cast()) : photo(name, this.mood, this.small()); }
  close() {
    if (this.closed) return; this.closed = true; if (this.beneath && this.app.viewer) { this.app.viewer.away = false; this.app.viewer.draw(); } this.off?.(); this.offBasket?.(); cancelAnimationFrame(this.loop); clearTimeout(this.glide); this.watch?.disconnect(); this.S?.free(); this.box.close(); this.box.remove(); removeEventListener('popstate', this.left); if (history.state?.room) history.back(); if (window.trailtile?.room === this) delete window.trailtile.room;
    const { mm, was, app } = this; if (mm && mm !== was && app.store.change(d => { d.size = mm; }, 'size')) toast(((w = wholeOf(app.store.d)) => w.n > 1 ? tx('Your map is now {w} × {h} cm.', { w: round_(w.w), h: round_(w.h) }) : tx('Your map is now {size} cm wide.', { size: cm(mm) }))(), { action: tx('Undo'), onaction: () => app.store.change(d => { d.size = was; }, 'size') });
  }
  /** Closes the room and opens a part of the settings. */
  leave(...part) { const go = () => setTimeout(() => this.app.show?.(...part), 0); if (history.state?.room) addEventListener('popstate', go, { once: true }); else go(); this.close(); }
  /** The size of the map that is open, in the steps people know. The piece on the wall grows at once; the map itself follows when this window closes. */
  sizer() {
    const b = (i, t, way) => el('button', { type: 'button', title: t, 'aria-label': t, onclick: () => this.grow(way) }, icon(i)); this.gauge(); this.less = b('minus', tx('Smaller'), -1); this.plus = b('plus', tx('Larger'), 1);
    this.width = el('output', { 'aria-live': 'polite' }); this.showSize(); return el('div.room-size', { role: 'group', 'aria-label': tx('Size') }, this.less, this.width, this.plus);
  }
  gauge() { const { d } = this.app.store; this.steps = sizesOf(d.shape).map(s => s.mm); this.mm = this.was = d.size; this.form = d.shape; }
  /** The size of the whole picture and about what it costs. After the largest single print come several tiles, and after those more of them: a quiet link leads there. */
  showSize() {
    const { mm, was, steps } = this, { store: { d } } = this.app, all = wholeOf({ ...d, size: mm }), e = this.app.estimate?.(d.detail), q = e && likely(e, { ...d, size: was }, { ...d, size: mm }, CONFIG), a = `${all.n > 1 ? round_(all.w) : cm(mm)} cm`, b = q ? tx('about {price}', { price: money(q.price) }) : ''; if (this.width.dataset.now === a + b) return; this.width.dataset.now = a + b;
    this.width.replaceChildren(el('b', a), b ? el('small.tally', b) : ''); this.less.setAttribute('aria-disabled', String(mm <= steps[0])); this.plus.setAttribute('aria-disabled', String(mm >= steps.at(-1)));
  }
  larger() {
    if (this.closed || !this.offer) return; const { store: { d }, show } = this.app, most = this.steps?.at(-1), many = d.tiles?.length > 1, tiles = () => this.leave('tiles'); if (this.mm !== this.was || !this.room.sofa) this.advice = false;
    if (this.mm >= most && show && this.name !== 'own' && (!many || d.tiles.length < mostTiles(d.shape))) this.propose(many ? tx('One tile can be at most {size} cm wide. More tiles make a larger picture.', { size: cm(most) }) : tx('{size} cm is the largest single piece that fits into the printer.', { size: cm(most) }), [many ? tx('Add more tiles') : tx('Make it from several tiles'), tiles]);
    else if (this.advice) this.propose(tx('Above a sofa a map 40 to 60 cm wide looks best.'), [tx('Make it larger'), () => this.grow(1, this.steps.find(v => wholeOf({ ...d, size: v }).w >= 400) || most)], [many ? tx('Add more tiles') : tx('Several tiles'), tiles]); else this.propose('');
  }
  /** A line above the tools with one or two presses; without words it goes away. */
  propose(words, ...ways) {
    const o = this.offer; if (o.dataset.now === words) return; o.dataset.now = words; if (words) o.replaceChildren(el('span', words), ...ways.map(([t, f]) => el('button', { type: 'button', onclick: f }, t))); o.classList.toggle('two', ways.length > 1); o.hidden = !words; this.fit(); if (words && !this.move && this.pieces.some(p => p.seen?.[3] > this.gap()[3])) this.come(450);
  }
  /** Above a sofa a small piece looks lost, and who is looking for a present cannot know that. Only as long as the size is the one the page has chosen: whoever has changed it once, here or in the editor, knows what they do. */
  advise() {
    const { app: { store: { d, first }, show } } = this; if (first.size !== d.size || (first.tiles?.length || 1) !== (d.tiles?.length || 1)) store({ sized: true });
    if (advised || !show || this.how.pieces || !this.single || !this.room.sofa || this.mm !== this.was || stored().sized || wholeOf(d).w >= this.room.sofa / 4) return; this.advice = advised = true; setTimeout(() => { if (!this.advice || this.closed) return; this.advice = false; this.larger(); }, 30000);
  }
  grow(way, mm = way > 0 ? this.steps.find(v => v > this.mm) : this.steps.filter(v => v < this.mm).at(-1)) {
    const p = this.live; store({ sized: true }); if (!mm) { if (way > 0) { this.tip.hidden = true; this.larger(); if (!calm.matches) this.offer.animate([{ scale: 1 }, { scale: 1.05 }, { scale: 1 }], 300); } return; } if (!p) return; const to = this.base * mm / this.was, k = to / p.o.size[0], by = v => v * k; this.mm = mm; this.tip.hidden = true; clearTimeout(this.glide); this.path = null; this.showSize(); this.larger();
    if (this.room.bed && to * p.o.size[1] / p.o.size[0] > this.room.holds) { this.S.grow(p, k, true); this.lay(p, 'wall'); return; }
    const list = this.pieces.map(q => q === p ? { ...spotOf(p), id: p.id, o: { ...p.o, size: p.o.size.map(by), outer: p.o.outer.map(q => q.map(by)) } } : q), big = list[this.pieces.indexOf(p)], stay = p.lies || this.touched && !this.tidied && !occupied(big, list.filter(q => q !== big)), w = p.o.size[0];      // what somebody has put there by hand stays, as long as nothing overlaps
    const out = ({ seen: s }, g = this.gap()) => s[0] < g[0] || s[1] < g[1] || s[2] > g[2] || s[3] > g[3], watched = this.pieces.some(q => out(q)) ? [p] : [...this.pieces];
    this.settle(stay ? list.map(spotOf) : this.places(this.tidied ? this.kind : 'auto', list), () => { this.mark(); this.say(); if (watched.some(q => out(q))) this.come(450); }, f => this.S.grow(p, (w + (to - w) * f) / p.o.size[0], f === 1));
  }
  small() { return few() && tall(); }
  async start() {
    const own = !this.how.pieces, open = p => p.id === 'open', had = await this.own.load(); if (this.name === 'own' && !had) this.name = 'living'; if (this.name !== 'own' && !this.room.moods.includes(this.mood)) this.mood = this.room.moods[0]; if (this.closed) return; const first = this.scene(); this.thumb(); this.checks(); if (own) this.off = this.app.store.on(() => this.changed());
    const list = this.how.pieces || [{ id: 'open' }, ...(this.along ? this.others() : [])], g = this.gather(list, async p => !own ? { ...p, o: p.o || await opened(typeof p.baked === 'function' ? await p.baked() : p.baked) } : open(p) ? this.present() : this.guest(p)), main = () => own ? g.late.some(open) : g.late.length > 0;      // nothing hangs before the open map does
    const S = this.S = new Hang(this.canvas, { calm: calm.matches }); this.canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); if (this.closed) return; toast(tx('The 3D view was stopped by the browser. Reload the page.'), { bad: true }); this.close(); });
    S.enter(await first); if (this.closed) return; this.tools.inert = false; S.paint(this.paint); this.dressOwn(); this.watch = new ResizeObserver(() => this.fit()); this.watch.observe(this.stage); this.fit(); this.pointer(); if (own) { this.due = list.map(p => dummy(p.id, open(p) ? this.app.store.d : designOf(p))); this.places(); } const ahead = this.covers(); this.whole(0, ahead); const at_once = ahead.length > 0 && (calm.matches || narrow.matches || ahead.length === 1 && ahead[0][2] - ahead[0][0] < LITTLE); if (at_once) this.near(0, ahead); this.box.classList.add('on'); this.tick = this.tick.bind(this); this.loop = requestAnimationFrame(this.tick); S.onswap = p => this.swapped(p);
    for (const end = performance.now() + 500; g.left && !(own && g.lost.some(open)) && (!main() || performance.now() < end);) await g.wait(main() ? end - performance.now() : 0); const some = main(), first_ = g.late.splice(0); if (this.closed) return; if (this.single && some) await this.suit(first_[0]); if (this.closed) return; if (!some) { if (!own || !document.querySelector('#toasts .toast')) toast(tx('These maps could not be drawn. Check your connection and try again.'), { bad: true }); this.close(); return; }      // what is there at once hangs together, the rest follows. When the open map cannot be made, the page itself has said why
    first_.sort((p, q) => list.findIndex(r => r.id === p.id) - list.findIndex(r => r.id === q.id)); if (own) { this.free_ = true; this.places(); for (const p of first_) this.arrive(p); } else { const placed = first_.filter(p => p.at).sort((p, q) => q.o.size[0] * q.o.size[1] - p.o.size[0] * p.o.size[1]), rest = first_.filter(p => !p.at); this.free_ = !placed.length; for (const p of placed) if (this.fits(p)) this.add(p, p.at); else rest.push(p); if (this.free_) { const at = this.plan(rest.map(p => ({ o: p.o, turn: 0 }))); rest.forEach((p, i) => this.add(p, at[i])); } else for (const p of rest) this.join(p); }
    this.quiet(); this.match(); this.say(); if (own) { const [p] = this.pieces, [{ d, whole }] = first_; this.with.inert = false; if (whole) this.keep_(d, whole); else this.build(p); } if (at_once || calm.matches || narrow.matches) this.come(0); else if (this.pieces.length === 1 && !g.left && this.pieces[0].o.size[0] < LITTLE) this.come(900); else this.glide = setTimeout(() => this.come(1700), 1000); this.hint();      // first the whole room, then the piece; one small piece would get lost in the whole room, and on a phone there is no room for that: there it begins with the piece
    this.follow(g);
  }
  /** Waits for pieces. late: what has come and does not hang yet, left: how many are on their way, lost: what could not be drawn. */
  gather(list, bring) {
    const g = this.coming = { late: [], lost: [], left: list.length, from: performance.now(), wait: ms => new Promise(ok => { g.more = ok; if (ms) setTimeout(ok, ms); }) }, here = () => !this.closed && g === this.coming;
    for (const q of list) bring(q).then(p => g.late.push(p), e => { g.lost.push(q); if (!here()) return; console.warn(e); this.due = this.due.filter(d => d.id !== q.id); }).finally(() => { g.left--; g.more?.(); }); setTimeout(() => { if (here() && this.pieces.length) this.quiet(); }, 500); return g;
  }

  // ---------------------------------------------------------------- the maps of the basket beside the open one
  /** The button for them, with their number. Without any there is no button. */
  count() { const n = this.others().length, b = this.with; b.hidden = !n && !this.along; b.setAttribute('aria-pressed', String(this.along)); b.children[1].textContent = n === 1 ? tx('With the basket#one') : tx('With the basket'); b.lastChild.textContent = n; this.tools.classList.toggle('pair', !b.hidden); this.fit(); }
  /** Hangs all of them, in a good order with the open map, which makes room at once. Or takes them away, and the open map goes back to where it was. */
  async company(on) {
    this.choose(null); clearTimeout(this.glide); this.sure(); const p = this.live || this.add(this.missed, this.plan([this.missed])[0]), here = this.touched && { ...spotOf(p), on: this.scenery }, was = this.alone; this.tower ||= lofty(p.o); this.tidied = this.touched = false; let g = this.coming = null;
    if (on) { const list = this.others(); this.alone = here; this.free_ = this.along = true; this.due = list.map(q => dummy(q.id, designOf(q))); g = this.gather(list, q => this.guest(q)); }
    else { this.due = []; for (const q of this.pieces.filter(q => q !== p)) this.part(q); this.alone = null; }
    const other = await this.mix(on), back = !on && was?.on === this.scenery; if (this.closed || this.along !== on || g !== this.coming) return; if (back) this.touched = true;
    if (!other) { this.settle(back ? [was] : this.places()); if (this.far) this.whole(); else this.come(700); } else if (back) { this.S.place(p, was); this.S.relight(p); this.come(0); } this.match(); this.say(); this.quiet(); if (g) this.follow(g);
  }
  /** Whether they belong to this wall. Several pieces hang above the desk, a single one may lie on it: that is another photograph. True when it had to be changed. */
  async mix(on) { this.along = on; store({ [this.house ? 'modelAlong' : 'along']: on }); this.count(); this.advice = false; this.larger(); const other = this.scenery !== this.S.room.name; if (other) await this.go({ anew: true }); return other; }
  /** One of them as a piece for the wall. Its picture is mostly there. If not, it is made as soon as the open map is finished, and kept for the basket. */
  async guest(p) {
    const { app } = this, key = keyFor(p), stop = () => this.closed || !this.along; let v = await current(key), done;
    if (!v?.baked) try { const before = queue; queue = new Promise(ok => { done = ok; }); await before; for (let tries = 0; !v?.baked && tries < 2 && !stop(); v = await current(key)) { if (app.state.busy || app.state.looking) { await nap(300); continue; } try { await redraw(app, p); tries++; } catch (e) { if (e.name !== 'AbortError') throw e; await nap(400); } } } finally { done(); }
    if (!v?.baked) throw new Error('no picture'); return { id: p.id, name: titleOf(p, { tx }), o: await opened(v.baked) };
  }

  // ---------------------------------------------------------------- the open map, from its first sketch to the finished piece
  /** Now that the piece is there, one sees what it is: with high towers it lies on the desk, whatever stood in the picture until now. */
  async suit(p) {
    const was = this.scenery; this.tower ||= lofty(p.o); if (this.how.pieces && steep(p.o)) { this.house = true; if (!this.how.room && !p.at) this.name = stored().model || 'desk'; } if (this.room.bed && p.o.size[1] > this.room.holds) this.laid = false; if (this.scenery === was) return;
    const s = await this.scene(); if (this.closed || s.name !== this.scenery) return; this.sharp = null; this.dissolve(); this.S.enter(s); this.S.paint(this.paint); this.checks(); this.dressOwn(); this.whole(0);
  }
  /** The open map, finished, in the size that was chosen here meanwhile. */
  async fresh(stop, meanwhile) { const m = await mine(this.app, stop, meanwhile); return { ...m, whole: m.o, o: this.cut(m.o) }; }
  cut(o) { this.base = o.size[0]; return this.mm === this.was ? o : sized(o, this.mm / this.was); }
  /** The open map as it can hang here at once: finished, or as it was the last time (only towers on the desk look better when they are real), or paper in its frame. */
  async present() {
    const { d } = this.app.store, stop = () => this.closed; if (isWhole(this.app)) return this.fresh(stop); const old = await lately(d); this.early = old ? 'old' : 'paper'; try { return { id: 'open', name: named(d), o: this.cut(old || paper(d)) }; } catch { this.early = ''; this.making(true); return this.fresh(stop); }      // nobody knows yet what it will show
  }
  /** Follows the open map until it is finished. Every part that is there earlier already takes its place on the paper: nobody has to look at an empty wall. */
  async build(p) {
    const { app, early } = this, turn = this.round = (this.round || 0) + 1, stop = () => this.closed || turn !== this.round || !this.pieces.includes(p), slow = early === 'old' && !(p.lies && lofty(p.o)) ? 0 : setTimeout(() => { if (!stop()) this.making(true); }, early ? 0 : 400), few_ = few(); let seen = -1, next = early ? 0 : performance.now() + 1500, m;
    const part = async () => {
      const { viewer: v, store: { d } } = app, t = performance.now(); if (early === 'old' || seen === v.shapes || t < next || this.S.pieces.some(q => q.heir === p)) return; const now = v.shapes, o = await half(v, d, { px: few_ ? 700 : 1000 }); next = performance.now() + (!o ? 200 : few_ ? 2500 : 1000); if (!o || stop()) return; seen = now; if (!p.lies || !lofty(o)) this.S.swap(p, this.cut(o), null);
    };
    while (!m) try { m = await this.fresh(stop, part); } catch (e) { if (stop()) break; console.warn(e); clearTimeout(slow); this.making(false); this.shoot.disabled = true; while (!stop() && !app.state.busy && !app.state.looking && !isWhole(app)) await nap(300); if (!stop()) this.making(true); }      // it could not be made. The page has said why and offers to try again
    clearTimeout(slow); if (stop()) return; this.early = ''; this.making(false); p.name = m.name; this.S.swap(p, m.o, this.solid()); this.keep_(m.d, m.whole); if (this.name === 'desk' && this.single && this.laid === undefined && !this.touched && !this.tower && lofty(m.o)) { this.tower = true; this.go({ anew: true }); }
  }
  /** Keeps the finished map for the next time, when nothing moves any more. */
  keep_(d, o) { clearTimeout(this.saving); this.saving = setTimeout(() => { if (!this.closed) keepIt(d, o); }, 2500); }
  solid() { return this.model ||= new Model(this.app.viewer, () => finished(this.app, () => this.closed)); }
  /** The map has changed while it hangs here: the page itself still finds out the heights of a run or the name of a place. */
  changed() { const { d } = this.app.store, p = this.pieces.find(q => q.id === 'open'); if (d.size !== this.was || d.shape !== this.form) this.gauge(); if (!p) return; this.early = ''; this.build(p); }
  /** The sign at the top goes away, unless something else is still on its way. */
  quiet() { const g = this.coming; if (this.waits) this.far_(); else this.note(g && (g.left || g.late.length) && performance.now() - g.from > 450 ? tx('More pieces are coming') : ''); }
  /** The sign at the top: a few words, and how far something is. */
  note(words, part) { const b = this.busy, now = words + (part ?? ''); if (b.dataset.now === now && b.hidden === !words) return; b.dataset.now = now; b.hidden = !words; if (b.firstChild?.textContent !== words) b.replaceChildren(el('span', words), el('i')); b.classList.toggle('far', part !== undefined); b.lastChild.style.setProperty('--part', part ?? 0); }
  /** A model on the desk needs a moment for its first picture, a slow computer some seconds. Then the sign says so, and nobody looks at an empty desk and wonders. */
  bare(t) {
    const b = this.busy, words = tx('Putting it on the desk'); if (!b.hidden) this.signed = t; if (!this.S.pieces.some(p => !p.heir && p.model && p.feet?.on === 'lies' && !p.shot)) { if (this.empty) { this.empty = 0; if (b.dataset.now === words) this.quiet(); } return; }
    this.empty ||= t; if (b.hidden && (t - this.empty > 400 || t - this.signed < 250)) this.note(words);
  }
  /** While the map is being made the sign says how far it is, in the words of the editor. */
  making(on) { this.waits = on; this.shoot.disabled = on; this.last = null; this.quiet(); }
  far_() { const p = this.last = progress() || this.last; this.note(p?.words || tx('Your map is being made'), p ? Math.max(0.03, p.part) : undefined); }
  /** The new picture of the open map hangs. It may have been resized here while its light was worked out. */
  swapped() { this.sure(); this.match(); this.mark(); this.say(); }
  /** The open map in the size that was chosen here, also when it is still growing. */
  sure() { const p = this.live, to = p && this.base * this.mm / this.was; if (to && Math.abs(p.o.size[0] / to - 1) > 0.001) this.S.grow(p, to / p.o.size[0], true); }
  /** Hangs the pieces that were not ready in the beginning. */
  async follow(g) {
    const here = () => !this.closed && g === this.coming, nearer_ = () => { if (!this.far && !this.box.classList.contains('dragging')) this.come(calm.matches ? 0 : 700); };
    while (here() && (g.left || g.late.length)) { if (!g.late.length) { await g.wait(0); continue; } const all = g.late.splice(0).map(p => this.arrive(p)).every(Boolean); this.match(); this.say(); this.quiet(); if (!all || this.S.room.plain) nearer_(); }
    if (!here()) return; this.coming = null; this.quiet(); this.told(); if (this.how.pieces || !g.lost.length) return;
    toast(tx('This could not be drawn: {names}. Check your connection and try again.', { names: g.lost.map(p => titleOf(p, { tx })).join(', ') }), { bad: true }); if (this.pieces.length < 2) this.company(false); else if (!this.touched) { this.settle(this.places()); nearer_(); }
  }
  /** Hangs a piece that has come at the place that was kept free for it. When something else is there now: where there is room, and then it says false. */
  arrive(p) {
    const i = this.due.findIndex(q => q.id === p.id), at = i < 0 ? p.at : this.due.splice(i, 1)[0].at; if (!at || !this.fits({ ...p, at })) { this.join(p); return false; }
    const q = this.add(p, at); if (this.move) q.hidden = this.veiled = true; return i >= 0;
  }
  /** Whether the place where a piece hung the last time is still free: it may have grown since then, or one of the others. */
  fits(p) { return !occupied({ o: p.o, turn: 0, ...p.at }, this.pieces); }
  /** Hangs one more piece: in a free spot beside the others, or, where nobody has arranged anything yet or no room is left, in a new order of all. Then the others make room first, and only then it is seen. */
  join(p) {
    this.sure(); const spot = this.free_ && !this.touched ? null : this.beside(p.o); if (spot) { this.add(p, spot); return; }
    const q = this.add(p, { turn: this.pieces.find(r => twins(r, { o: p.o, turn: r.turn }))?.turn || 0, x: this.room.home[0], y: this.room.free[3] - p.o.size[1] / 2 }), at = this.places(), i = this.pieces.indexOf(q); this.S.place(q, at[i]); q.hidden = this.veiled = this.pieces.length > 1; this.settle(at);
  }
  beside(o) { return beside(this.room, this.pieces.filter(q => !q.stands), o); }
  /** Lets all pieces glide to new places. more: what else happens on the way. */
  settle(at, then, more) {
    const list = [...this.pieces]; list.forEach((p, i) => { p.goal = at[i]; if (!!p.stands !== !!at[i].stands) this.S.place(p, { stands: !!at[i].stands, x: p.x, y: p.y }); }); const from = list.map(p => [p.x, p.y]);
    this.move = this.run(calm.matches ? 1 : 420, f => { more?.(f); list.forEach((p, i) => { if (this.pieces.includes(p)) this.S.place(p, p.lies ? this.within(p, p.x, p.z) : { x: from[i][0] + (at[i].x - from[i][0]) * f, y: from[i][1] + (at[i].y - from[i][1]) * f }); }); }, () => { for (const p of this.pieces) { p.goal = null; this.S.relight(p); } this.told(); then?.(); });
  }
  /** Takes a piece out of the picture: it fades away. */
  part(p) { this.S.leave(p); p.hand.remove(); this.pieces.splice(this.pieces.indexOf(p), 1); if (this.chosen === p) this.choose(null); this.tidy.hidden = this.pieces.length < 2; }
  add(p, at) { const q = this.S.put(p.o, { turn: 0, ...at }, p.id === 'open' && !this.how.pieces && !this.early ? this.solid() : null); Object.assign(q, { id: p.id, name: p.name }); q.hand = el('button', { type: 'button', 'data-id': p.id }); this.hands.append(q.hand); this.pieces.push(q); this.hold(q); this.tidy.hidden = this.pieces.length < 2; this.mark(); return q; }
  say() { const p = this.pieces; this.info.textContent = p.length === 1 ? `${p[0].name}, ${this.dims(p[0])}` : tx('{n} pieces', { n: p.length }); }
  dims(p) { const [a, b, c] = [...p.o.size, p.o.top].map(round_); return p.lies && lofty(p.o) ? tx('{a} × {b} × {c} cm', { a, b, c }) : tx('{a} × {b} cm', { a, b }); }
  told() { this.how.onplace?.(this.pieces.map(p => ({ id: p.id, at: { x: Math.round(p.x), y: Math.round(p.y), turn: p.turn, stands: !!p.stands, ...(p.lies && { lies: true, z: Math.round(p.z) }) } }))); }

  // ---------------------------------------------------------------- room, colour, light
  async go({ room = this.name, mood = this.mood, paint = this.paint, anew = false, way = 'auto' }) {
    const before = this.scenery, light = this.mood; if (room !== 'own') { this.own.measure(false); if (!WALLS[room].moods.includes(mood)) mood = WALLS[room].moods[0]; } Object.assign(this, { name: room, mood, paint }); const other = anew || this.scenery !== before || mood !== light; store({ [this.house ? 'model' : 'room']: room, mood }); this.wash = null; this.checks(); this.larger();
    if (!this.S) return; if (!other) return this.S.paint(paint); const turn = this.turn = (this.turn || 0) + 1, wait = setTimeout(() => this.note(tx('Loading the room')), 300), was = this.S.room.name;
    try {
      const p = await this.scene(); if (this.closed || turn !== this.turn) return; this.sharp = null; this.dissolve(); this.S.enter(p); this.S.paint(this.paint); this.dressOwn();
      if (was !== p.name || anew) { const at = this.pieces.length ? this.places(way) : [], desk = [was, p.name].every(n => n === 'desk' || n === 'top'); this.pieces.forEach((q, i) => this.S.place(q, at[i])); this.whole(0); clearTimeout(this.glide); if (desk || calm.matches || narrow.matches) this.come(0); else this.glide = setTimeout(() => this.come(1500), 700); this.say(); this.told(); } if (this.chosen) this.choose(this.chosen); this.mark();
    } catch (e) { console.error(e); toast(tx('This room could not be loaded. Check your connection and try again.'), { bad: true }); } finally { clearTimeout(wait); if (turn === this.turn) this.quiet(); }
  }
  /** What was seen until now fades away over the new picture. */
  dissolve() {
    const c = this.canvas; if (calm.matches || !c.width || !this.W) return; const k = Math.min(1, 1400 / Math.max(c.width, c.height)), old = el('canvas.room-old', { width: Math.round(c.width * k), height: Math.round(c.height * k), 'aria-hidden': 'true' }); this.S.draw(); old.getContext('2d').drawImage(c, 0, 0, old.width, old.height); this.stage.querySelector('.room-old')?.remove(); c.after(old); requestAnimationFrame(() => requestAnimationFrame(() => old.classList.add('gone'))); setTimeout(() => old.remove(), 700);
  }
  /** The visitor chooses the colour of the wall. */
  brush(paint) { this.chose = true; store({ wall: paint }); this.go({ paint }); }
  /** Until then it follows the pieces. */
  match() {
    if (this.chose || !this.pieces.length) return; const c = suits(this.pieces.map(p => edgeOf(p.o))); if (c === this.paint) return; this.paint = c; this.checks(); if (calm.matches) { this.S.paint(c); return; }
    const from = this.S.wall3, to = wallOf(c); this.wash = this.run(600, f => this.S.paint(c, from.map((v, i) => v + (to[i] - v) * f)), () => this.S.paint(this.paint));
  }
  checks() {
    for (const b of this.rooms.children) { const on = b.dataset.room === this.name, L = this.rooms; b.setAttribute('aria-checked', String(on)); if (on && L.scrollWidth > L.clientWidth) L.scrollLeft = b.offsetLeft - L.offsetLeft - (L.clientWidth - b.offsetWidth) / 2; } for (const b of this.moods.children) b.setAttribute('aria-pressed', String(b.dataset.mood === this.mood)); for (const b of this.paints.querySelectorAll('[data-paint]')) b.setAttribute('aria-checked', String(b.dataset.paint === this.paint)); this.paints.querySelector('input').value = this.paint;
  }
  /** Good places for pieces in this room: [{ x, y, turn, stands, lies }]. The open map comes into the middle of the others. */
  plan(list, how = 'auto') {
    const i = this.how.pieces || list.length < 3 ? -1 : list.findIndex(p => p.id === 'open'), order = list.map((_, k) => k); if (i >= 0) order.splice(list.length >> 1, 0, ...order.splice(i, 1));
    const p = plan(this.wall, order.map(k => list[k]), how, this.tower), at = []; if (p.how) this.kind = p.how; order.forEach((k, j) => { at[k] = p.at[j]; }); return at;
  }
  /** The same for all pieces that hang here, and for those that are still coming: their places are kept free. */
  places(how, list = this.pieces) { const at = this.plan([...list, ...this.due], how); this.due.forEach((q, i) => { q.at = at[list.length + i]; }); return at.slice(0, list.length); }
  /** The next way to arrange them: honeycomb, a row, a grid. */
  arrange() {
    const [p] = this.pieces, ways = [...(this.pieces.every(q => twins(p, q)) ? ['comb'] : this.pieces.some(q => !same(p, q)) ? ['kinds'] : []), 'row', 'grid'], now = this.tidied ? ways[(ways.indexOf(this.kind) + 1) % ways.length] : 'auto', at = this.places(now); this.tidied = true; this.settle(at, () => this.come(600));
  }

  // ---------------------------------------------------------------- looking around
  /** The window has another size or the tools another height. A phone that was turned gets its picture cut anew. */
  fit() { if (!this.S || this.closed) return; const on = narrow.matches ? this.tools : this.box; if (this.offer.parentElement !== on) on.append(this.offer); const w = this.stage.clientWidth, h = this.stage.clientHeight; if (!w || !h) return; this.S.resize(w, h, Math.min(devicePixelRatio || 1, 2)); const other = this.W && Math.abs(Math.log(w / h * this.H / this.W)) > 0.4; this.W = w; this.H = h; this.box.style.setProperty('--tools', this.tools.offsetHeight + 'px'); this.look(this.S.view); if (other && !this.path) { if (this.far) this.whole(0); else this.come(0); } }
  /** How much of the photograph fits at most, and the smallest part one may look at. A photo of the visitor may be seen as a whole, with paper around it. */
  limits() { const { room, sight: f } = this.S, w = f[2] - f[0], h = f[3] - f[1], g = this.gap(), small = (this.W < 700 ? 190 : 320) / (room.unit || 1); return [small, room.plain ? Math.max(w * this.W / (g[2] - g[0]), h * this.W / (g[3] - g[1]), small * 1.5) : Math.min(w, h * this.W / this.H)]; }
  look(v) {
    const f = this.S.sight, { W, H } = this, [a, b] = this.limits(), wide = keep(v.wide, a, b), u = wide / W, g = this.S.room.plain ? this.gap() : [0, 0, W, H], hold = (p, lo, hi) => lo > hi ? (lo + hi) / 2 : keep(p, lo, hi);
    this.S.look({ wide, x: hold(v.x, f[0] + (W / 2 - g[0]) * u, f[2] - (g[2] - W / 2) * u), y: hold(v.y, f[1] + (g[3] - H / 2) * u, f[3] - (H / 2 - g[1]) * u) }); this.mark(); if (this.S.soft) this.sharpen();
  }
  /** Near by, the photograph of the whole room is soft: then the part around the pieces comes in a finer picture. */
  async sharpen() { const r = this.S.room; if (this.sharp === r || navigator.connection?.saveData) return; this.sharp = r; try { const d = await nearer(r); if (!this.closed && this.S.room === r) this.S.detail(d); } catch (e) { console.warn(e); } }
  /** The whole room, as much of it as the window holds: what stands on the floor, and the pieces, however high they hang. */
  whole(ms = 700, B = this.covers()) {
    const { room } = this.S, f = this.S.sight, most = this.limits()[1], cover = Math.min(f[2] - f[0], (f[3] - f[1]) * this.W / this.H), own = room.plain, wide = !own ? cover : narrow.matches || this.own.on ? most : room.aspect > 1.2 ? cover : Math.max(cover, most * 0.8); this.far = true; this.tight = null;
    this.fly(own ? { wide, x: (f[0] + f[2]) / 2, y: f[1] + (f[3] - f[1]) * 0.54 - (this.H / 2 - (this.gap()[1] + this.gap()[3]) / 2) * wide / this.W } : { wide, x: this.room.home[0], y: Math.max(this.room.mid, ...B.map(b => b[3] + wide * (0.03 + (this.gap()[1] - this.H / 2) / this.W))) }, ms); this.where();
  }
  /** Where a piece is seen, in the numbers of the view: [x0, y0, x1, y1]. While it glides, where it is going to hang. */
  area(p) { const to = this.move && !this.S.room.plain && p.goal; if (to && !to.stands && !to.lies) return over(p, to); const v = this.S.view, o = this.S.outline(p), X = o.map(q => v.x + (q[0] - 0.5) * v.wide), Y = o.map(q => v.y - (q[1] - 0.5) * v.wide * this.H / this.W); return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)]; }
  come(ms) { if (this.name === 'own') this.approach(ms); else this.near(ms); }
  /** All of them, also those that are going to hang on this wall as soon as their pictures are there. */
  covers() { return [...this.pieces.map(p => this.area(p)), ...this.due.filter(q => q.at && !q.at.stands && !q.at.lies && !this.S.room.plain).map(q => over(q, q.at))]; }
  /** Comes closer: the pieces take a good part of the picture, and what stands below them stays in it. One small piece takes about a sixth of its width, on a phone a quarter, so that one sees the map, the room around it and how small it is on such a wall. */
  near(ms = 900, B = this.covers()) {
    if (!B.length) return; const x0 = Math.min(...B.map(b => b[0])), x1 = Math.max(...B.map(b => b[2])), y0 = Math.min(...B.map(b => b[1])), y1 = Math.max(...B.map(b => b[3])), w = x1 - x0, h = y1 - y0, { W, H } = this, slim = narrow.matches, flat = H < 500, g = this.gap(), down = H - g[3], free = (g[3] - g[1]) / H;      // flat: a phone held sideways, there is no room for what stands below
    const bed = this.room.bed, foot = bed || flat ? y0 - h * (flat ? 0.12 : 0.25) : Math.min(y0 - h * 0.2, (B.length === 1 && w < LITTLE && this.room.alone || this.room.sill) - (slim ? 165 : 0)), top = y1 + h * (flat ? 0.12 : bed ? 0.25 : 0.22), good = Math.max(h * (bed ? 2.25 : 3), (top - foot) / free, w * (slim ? 1.5 : 1.7) * H / W, bed || flat || this.pieces[0]?.stands || B.length > 1 && !slim ? 0 : (slim ? Math.min(w * 3.6, 900) : Math.min(w * 6, 1250)) * H / W), high = bed && slim ? Math.max(w * 1.05 * H / W, Math.min(good, (y0 - this.S.sight[1]) * H / down)) : good, rest = high * free - (top - foot); this.far = false; this.tight = null; this.fly({ wide: high * W / H, x: (x0 + x1) / 2, y: foot - rest * 0.45 - high * down / H + high / 2 }, ms); this.where();      // the photo of the desk ends just below the piece: on a phone one has to come nearer, or the piece would be behind the tools
  }
  /** For a photo of the visitor: comes nearer until the pieces can be made out, but not so near that the photo gets soft. */
  approach(ms = 1200) {
    const B = this.pieces.map(p => this.area(p)); if (!B.length) return; const x0 = Math.min(...B.map(b => b[0])), x1 = Math.max(...B.map(b => b[2])), y0 = Math.min(...B.map(b => b[1])), y1 = Math.max(...B.map(b => b[3])), g = this.gap(), [a, b] = this.limits(), f = this.S.sight, k = this.W / (g[2] - g[0]), l = this.W / (g[3] - g[1]), wide = keep(Math.max((x1 - x0) * k * 3, (y1 - y0) * l * 3, this.W / 1.7, 0.78 * Math.min((f[2] - f[0]) * k, (f[3] - f[1]) * l)), a, b); this.far = false; this.fly({ wide, x: (x0 + x1) / 2, y: (y0 + y1) / 2 - (this.H / 2 - (g[1] + g[3]) / 2) * wide / this.W }, ms); this.where();
  }
  /** The button that leads from the piece back to the whole room, and the other way round. */
  where() { const f = this.far, t = f ? tx('Closer to the piece') : tx('Whole room'); this.view.replaceChildren(icon(f ? 'close_up' : 'whole')); this.view.title = t; this.view.setAttribute('aria-label', t); }
  fly(v, ms = 700) { const f = this.S.view, from = { ...f }; if (!ms || calm.matches) { this.path = null; return this.look(v); } this.path = this.run(ms, e => this.look({ wide: from.wide * (v.wide / from.wide) ** e, x: from.x + (v.x - from.x) * e, y: from.y + (v.y - from.y) * e })); }
  run(ms, f, end) { const t0 = performance.now(); return t => { const k = keep((t - t0) / ms, 0, 1); f(ease(k)); if (k >= 1) { end?.(); return true; } return false; }; }
  tick(t) { if (this.closed) return; this.loop = requestAnimationFrame(this.tick); if (this.mm && !(t - this.asked < 1000)) { this.asked = t; this.showSize(); } if (this.waits && !(t - this.heard < 200)) { this.heard = t; this.far_(); } if (this.wash?.(t)) this.wash = null; if (this.path?.(t)) this.path = null; if (this.move?.(t)) { this.move = null; this.mark(); } else if (this.move) this.mark(); else if (this.veiled) { this.veiled = false; for (const p of this.pieces) p.hidden = false; } this.bare(t); const lifted = this.pieces.some(p => (p.up || 0) !== (p.to || 0)); this.S.tick(Math.min(100, t - (this.then || t))); if (lifted) this.mark(); this.then = t; }
  /** The place in the photograph under the pointer, in parts of it. */
  spot(e) { const r = this.stage.getBoundingClientRect(), b = this.S.box; return [b[0] + (e.clientX - r.left) / r.width * (b[2] - b[0]), b[1] + (e.clientY - r.top) / r.height * (b[3] - b[1])]; }
  /** mm on the wall under the pointer. */
  under(e) { return this.S.toWall(...this.spot(e)); }
  zoom(k, e) { clearTimeout(this.glide); const v = this.S.view, [a, b] = this.limits(), wide = keep(v.wide * k, a, b), f = wide / v.wide, g = this.S.sight, q = e && this.spot(e), [x, y] = q ? [g[0] + q[0] * (g[2] - g[0]), g[3] - q[1] * (g[3] - g[1])] : [v.x, v.y]; this.path = null; this.tight = null; this.look({ wide, x: x + (v.x - x) * f, y: y + (v.y - y) * f }); const far = wide > b * 0.8; if (far !== this.far) { this.far = far; this.where(); } }
  /** One finger on the wall moves the picture, one on a piece moves the piece, two always come closer or go back, wherever they stand. */
  pointer() {
    const s = this.stage, on = this.fingers = new Map(); let pinch = null, wall = null;
    s.addEventListener('pointerdown', e => { if (e.button) return; if (e.isPrimary) on.clear(); on.set(e.pointerId, [e.clientX, e.clientY]); this.path = null; clearTimeout(this.glide); pinch = null; if (on.size > 1) this.letGo?.(); }, true);
    s.addEventListener('pointerdown', e => { if (e.button || e.target.closest('.room-pieces button, .room-knob')) return; s.setPointerCapture(e.pointerId); if (on.size === 1) { wall = e.pointerId; this.choose(null); } });
    s.addEventListener('pointermove', e => {
      const was = on.get(e.pointerId); if (!was) return; on.set(e.pointerId, [e.clientX, e.clientY]); const mm = this.S.view.wide / this.W; if (on.size === 1) { if (wall === e.pointerId) this.look({ ...this.S.view, x: this.S.view.x - (e.clientX - was[0]) * mm, y: this.S.view.y + (e.clientY - was[1]) * mm }); return; }
      const [a, b] = [...on.values()], d = Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])), m = { clientX: (a[0] + b[0]) / 2, clientY: (a[1] + b[1]) / 2 }; if (pinch) { const k = this.S.view.wide / this.W; this.look({ ...this.S.view, x: this.S.view.x - (m.clientX - pinch.m.clientX) * k, y: this.S.view.y + (m.clientY - pinch.m.clientY) * k }); this.zoom(pinch.d / d, m); } pinch = { d, m };
    });
    for (const t of ['pointerup', 'pointercancel']) s.addEventListener(t, e => { if (!on.delete(e.pointerId)) return; pinch = null; if (!on.size) { wall = null; this.back(); } });
    s.addEventListener('wheel', e => { e.preventDefault(); this.zoom(Math.exp(keep(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * 0.0015), e); this.back(450); }, { passive: false }); s.addEventListener('dblclick', e => { if (!e.target.closest('.room-pieces button, .room-knob')) this.view.click(); });
    s.addEventListener('keydown', e => { if (e.target !== s) return; const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key], v = this.S.view; if (k) { e.preventDefault(); this.fly({ wide: v.wide, x: v.x + k[0] * v.wide * 0.1, y: v.y + k[1] * v.wide * 0.1 }, 160); } else if (e.key === '+' || e.key === '=') this.zoom(0.85); else if (e.key === '-') this.zoom(1.18); });
  }
  /** A single piece never gets lost: when less than two thirds of it are left between the bars, the picture glides until it is back in the free middle. */
  back(wait = 0) {
    clearTimeout(this.lost); this.lost = setTimeout(() => {
      if (this.closed || this.pieces.length !== 1 || this.path || this.move || this.fingers.size) return; const q = this.pieces[0].seen; if (!q) return; const free = this.gap(), v = this.S.view, mm = v.wide / this.W; let part = 1; const go = [0, 1].map(i => {
        const a = q[i], b = q[i + 2], c = free[i], d = free[i + 2], need = Math.min(b - a, d - c); part *= Math.max(0, Math.min(b, d) - Math.max(a, c)) / need; return b - a <= d - c ? (a + b - c - d) / 2 : a > c ? a - c : b < d ? b - d : 0;
      }); if (part < 0.667) this.fly({ wide: v.wide, x: v.x + go[0] * mm, y: v.y - go[1] * mm }, 420);
    }, wait);
  }
  /** The part of the picture that no bar covers: [x0, y0, x1, y1]. */
  gap() { const s = narrow.matches, flat = this.H < 500; return [10, s || flat ? 70 : 84, this.W - 10, this.H - this.tools.offsetHeight - (s ? this.room.bed ? 62 : 5 : flat ? 12 : this.H < 800 ? 20 : 32)]; }

  // ---------------------------------------------------------------- the pieces under the hand
  hold(p) {
    const h = p.hand, lift = to => this.S.lift(p, to); let from = null, last = 0, over = false; h.addEventListener('pointerenter', e => { over = e.pointerType === 'mouse'; if (over && !from && !this.fingers.size) lift(0.4); }); h.addEventListener('pointerleave', () => { over = false; if (!from) lift(0); });      // a piece that can be taken comes a little towards the mouse, and further when it is taken
    h.addEventListener('pointerdown', e => {
      if (e.button || this.fingers.size > 1) return; e.preventDefault(); const had = this.chosen === p; h.focus({ preventScroll: true }); h.setPointerCapture(e.pointerId); const [x, y] = this.under(e), [X, Y] = p.lies ? [p.x, p.z] : this.S.behind(p.x, p.y, p.z), [a, b] = p.lies ? this.S.ground(x, y) : [x, y]; from = { x: X - a, y: Y - b, at: [e.clientX, e.clientY], was: spotOf(p), had, moved: false }; lift(0.6);
      this.letGo = () => { lift(0); if (from?.moved) { this.S.place(p, from.was); this.S.relight(p); this.box.classList.remove('dragging'); this.marks = []; this.mark(); } from = null; };      // a second finger: it was not meant to be moved
    });
    h.addEventListener('pointermove', e => { if (!from) return; if (!from.moved && Math.hypot(e.clientX - from.at[0], e.clientY - from.at[1]) < 5) return; if (!from.moved) { from.moved = this.touched = true; lift(1); this.choose(p); this.box.classList.add('dragging'); this.hint(true); } const [x, y] = this.under(e); if (p.lies) { const [a, b] = this.S.ground(x, y); this.S.place(p, this.within(p, from.x + a, from.y + b)); this.mark(); } else this.shift(p, from.x + x, from.y + y, !e.altKey); });
    const done = e => {
      if (!from) return; const { moved, had } = from, up = e.type === 'pointerup'; from = null; lift(over ? 0.4 : 0); this.box.classList.remove('dragging'); this.marks = []; if (moved) { this.S.relight(p); this.told(); this.tidied = false; } else if (up && e.timeStamp - last < 380) { last = 0; this.closer(p); } else if (up) { last = e.timeStamp; this.choose(had ? null : p); } this.mark();
    }; h.addEventListener('pointerup', done); h.addEventListener('pointercancel', done);
    h.addEventListener('focus', () => { if (h.matches(':focus-visible')) this.choose(p); });
    h.addEventListener('keydown', e => {
      const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (k) { e.preventDefault(); e.stopPropagation(); lift(1); clearTimeout(p.held); p.held = setTimeout(() => lift(0), 450); const s = e.shiftKey ? 100 : e.altKey ? 1 : 10; if (p.lies) { this.S.place(p, this.within(p, p.x + k[0] * s, p.z - k[1] * s)); this.mark(); } else if (p.stands && k[1] > 0) this.lay(p, 'wall'); else { const [x, y] = this.S.behind(p.x + k[0] * s, p.y + k[1] * s, p.z); this.shift(p, x, y, false); } this.S.relight(p); this.tidied = false; this.touched = true; clearTimeout(this.soon); this.soon = setTimeout(() => this.told(), 400); }
      else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); this.remove(p); } else if (e.key === 't' || e.key === 'T') this.spin(p); else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.choose(this.chosen === p ? null : p); }
    });
  }
  /** Quite near to one piece, and from there back to the first view. */
  closer(p) { clearTimeout(this.glide); if (this.tight === p) { this.come(700); return; } this.choose(p); const b = this.area(p), g = this.gap(), wide_ = Math.max(this.limits()[0], (b[2] - b[0]) / 0.86 * this.W / (g[2] - g[0]), (b[3] - b[1]) / 0.86 * this.W / (g[3] - g[1])), u = wide_ / this.W; this.far = false; this.fly({ wide: wide_, x: (b[0] + b[2]) / 2 + (this.W / 2 - (g[0] + g[2]) / 2) * u, y: (b[1] + b[3]) / 2 - (this.H / 2 - (g[1] + g[3]) / 2) * u }); this.tight = p; this.where(); }
  /** Moves a piece; it stays on the wall. In a room with a table it stands on it as soon as it comes low enough, and hangs again when it is lifted. x, y: where its middle is seen on the wall. */
  shift(p, x, y, snapping) {
    const R = this.S.room, t = R.table, f = R.wall || R.whole, w = p.o.size[0]; this.marks = [];
    if (t) { const [X] = this.S.before(x, y, t.z), top = this.S.behind(0, t.y + p.o.size[1] / 2, t.z)[1], [a, b] = t.free, stands = y < top + (p.stands ? 110 : 20) && X > a - 60 && X < b + 60; if (stands) { this.S.place(p, { stands, x: w < b - a ? keep(X, a + w / 2, b - w / 2) : (a + b) / 2 }); if (p === this.chosen) this.choose(p); else this.mark(); return; } if (p.stands) { this.S.place(p, { stands, x, y }); if (p === this.chosen) this.choose(p); } }
    const b = box(p); if (snapping) { const s = snap(p, x, y, this.pieces.filter(q => q !== p && !q.stands), 9 * this.S.view.wide / this.W * (R.unit || 1), this.room); ({ x, y } = s); this.marks = s.lines; } if (R.plain) { const [u, v] = this.S.toPhoto(x, y), [X, Y] = this.S.toWall(keep(u, 0.01, 0.99), keep(v, 0.01, 0.99)); this.S.place(p, { x: X, y: Y }); } else this.S.place(p, { x: keep(x, f[0] - b[0], f[2] - b[2]), y: keep(y, f[1] - b[1], f[3] - b[3]) }); this.mark();
  }
  /** A lying piece stays on the free part of the table. x, z: its middle, z from the wall. */
  within(p, x, z) { const b = box(p), [x0, x1] = this.S.room.table.free, [z0, z1] = this.room.bed, mid = (lo, v, hi) => lo > hi ? (lo + hi) / 2 : keep(v, lo, hi); return { x: mid(x0 - b[0], x, x1 - b[2]), z: mid(z0 + b[3], z, z1 + b[1]) }; }
  /** Puts a piece on the table, where there is room beside the others ('stands'), hangs it above ('wall') or lays it flat ('lies'): then the desk is seen from above. */
  lay(p, way) {
    this.tidied = false; this.touched = true; if ((way === 'lies') !== !!this.room.bed) { this.laid = way === 'lies'; this.go({ anew: true, way: way === 'wall' ? 'row' : way === 'stands' ? way : 'auto' }); return; }
    if (way === 'stands') { const [a, b] = this.S.room.table.free, w = p.o.size[0], on = this.pieces.filter(q => q !== p && q.stands), fits = x => on.every(q => Math.abs(q.x - x) > (q.o.size[0] + w) / 2 + 12), m = (a + b) / 2; let x = 0; for (let d = 0; d < (b - a - w) / 2; d += 10) { const c = [m - d, m + d].find(fits); if (c !== undefined) { x = c; break; } } this.S.place(p, { stands: true, x }); }
    else { const at = this.plan([{ o: p.o, turn: 0 }], 'row')[0], f = this.room.free, [w, h] = p.o.size.map(v => v / 2), x = keep(p.x, f[0] + w, f[2] - w); this.S.place(p, { ...at, x: clear(this.room, x, at.y, w, h) ? x : at.x }); } this.S.relight(p); this.choose(p); this.told(); this.near(calm.matches ? 0 : 600);
  }
  /** Which way a piece can hang: six-sided ones stand on a side or on a corner, all others in quarters. One that lies can be turned as one likes. */
  spin(p) { if (p.stands || p.o.parts && !p.lies) return; p.turn = (p.turn + (p.lies || six(p) ? 30 : 90)) % 360; this.S.place(p, p.lies ? this.within(p, p.x, p.z) : {}); this.tidied = false; this.touched = true; this.mark(); this.told(); }
  /** The handle on the ring around a lying piece: with it, the piece is turned as on a small turntable. */
  turner() {
    const k = el('button.room-knob', { type: 'button', hidden: true, title: tx('Turn it'), 'aria-label': tx('Turn it') }, round()); let from = null, turn = 0; const angle = e => { const p = this.chosen, [x, z] = this.S.ground(...this.under(e)); return Math.atan2(p.z - z, x - p.x) * 180 / Math.PI; }, end = () => { if (from === null) return; from = null; this.box.classList.remove('turning'); this.S.whirl(this.chosen, null); this.mark(); this.told(); };
    k.addEventListener('pointerdown', e => { if (e.button || !this.chosen?.lies) return; e.preventDefault(); e.stopPropagation(); k.focus({ preventScroll: true }); k.setPointerCapture(e.pointerId); from = angle(e) - this.chosen.turn; this.box.classList.add('turning'); this.letGo = end; });
    k.addEventListener('pointermove', e => { if (from === null) return; const p = this.chosen; turn = ((angle(e) - from) % 360 + 540) % 360 - 180; const near = Math.round(turn / 30) * 30; if (Math.abs(turn - near) < 3) turn = near; this.S.whirl(p, Math.round(turn * 2) / 2); this.S.place(p, this.within(p, p.x, p.z)); this.mark(); });
    for (const t of ['pointerup', 'pointercancel']) k.addEventListener(t, end); k.addEventListener('keydown', e => { const s = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5 }[e.key], p = this.chosen; if (!s || !p?.lies) return; e.preventDefault(); e.stopPropagation(); this.S.place(p, { turn: p.turn + s }); this.S.place(p, this.within(p, p.x, p.z)); this.mark(); clearTimeout(this.soon); this.soon = setTimeout(() => this.told(), 400); }); return k;
  }
  /** The ring that a lying piece turns in, and where its handle sits: at the front right as long as nobody turns it. */
  ring(p, kids, P, o) {
    const S = this.S, r = Math.max(...p.o.outer.map(q => Math.hypot(...q))) + 24, y = S.room.table.y, at = a => { const t = a * Math.PI / 180, [u, v] = S.toPhoto(p.x + r * Math.cos(t), y, p.z - r * Math.sin(t)), b = S.box; return P([(u - b[0]) / (b[2] - b[0]), (v - b[1]) / (b[3] - b[1])]); }; if (!this.box.classList.contains('turning')) p.grip = -52 - p.turn;
    const d = 'M' + Array.from({ length: 73 }, (_, i) => at(i * 5).map(v => v.toFixed(1)).join(' ')).join('L'), [x, z] = at(p.grip + p.turn); kids.push(svg('clipPath', { id: 'room-behind' }, svg('path', { d: `M-9 -9H${this.W + 9}V${this.H + 9}H-9ZM${o.map(q => q.map(v => v.toFixed(1)).join(' ')).join('L')}Z`, 'clip-rule': 'evenodd' })), svg('g', { 'clip-path': 'url(#room-behind)' }, svg('path', { d, class: 'halo' }), svg('path', { d, class: 'orbit' }))); this.knob.style.transform = `translate(${(x - 22).toFixed(1)}px, ${(z - 22).toFixed(1)}px)`;
  }
  remove(p) {
    const at = spotOf(p), guest = !this.how.pieces && p.id !== 'open'; this.part(p); if (guest && this.pieces.length < 2 && !this.coming) this.mix(false); if (p.id === 'open') this.missed = p; this.say(); this.told(); this.stage.focus({ preventScroll: true });      // the last map of the basket is taken off by hand: that is the same as the button
    toast(tx('{name} is off the wall.', { name: p.name }), { action: tx('Undo'), onaction: async () => { if (guest && !this.along) await this.mix(true); if (this.closed || this.pieces.some(q => q.id === p.id)) return; if (this.fits({ ...p, at })) this.add(p, at); else this.join(p); this.say(); this.told(); } });
  }
  choose(p) {
    this.chosen = p; if (p) {
      const b = (i, t, f) => el('button', { type: 'button', title: t, 'aria-label': t, onclick: f }, typeof i === 'string' ? icon(i) : i()), table_ = this.S.room.table, up = !p.stands && !p.lies;
      this.one.replaceChildren(...[b('close_up', tx('Close-up'), () => this.closer(p)), !p.lies && (p.o.shape === 'circle' || p.o.parts || p.stands) ? '' : b(round, tx('Turn it'), () => this.spin(p)), table_ && !up ? b(nail, tx('Hang it on the wall'), () => this.lay(p, 'wall')) : '', table_ && !p.stands && !this.house ? b(table, this.name === 'hallway' ? tx('Stand it on the sideboard') : tx('Stand it on the desk'), () => this.lay(p, 'stands')) : '', this.name === 'desk' && !p.lies && this.single && p.o.size[1] <= WALLS.top.holds ? b(flat, tx('Lay it on the desk'), () => this.lay(p, 'lies')) : '', this.pieces.length > 1 && p !== this.live ? b('trash', tx('Take it off the wall'), () => this.remove(p)) : ''].filter(Boolean));
    } this.mark();
  }

  // ---------------------------------------------------------------- lines, sizes and names over the picture
  mark() {
    const S = this.S; if (!S?.box || !this.W) return; const W = this.W, H = this.H, kids = [], P = q => [q[0] * W, q[1] * H], wall = (x, y) => { const [u, v] = S.toPhoto(x, y), b = S.box; return P([(u - b[0]) / (b[2] - b[0]), (v - b[1]) / (b[3] - b[1])]); }; this.over.setAttribute('viewBox', `0 0 ${W} ${H}`);
    for (const p of this.pieces) {
      const o = S.outline(p).map(P), x0 = Math.min(...o.map(q => q[0])) - 4, y0 = Math.min(...o.map(q => q[1])) - 4, x1 = Math.max(...o.map(q => q[0])) + 4, y1 = Math.max(...o.map(q => q[1])) + 4, h = p.hand; h.style.cssText = `left:${x0.toFixed(1)}px;top:${y0.toFixed(1)}px;width:${(x1 - x0).toFixed(1)}px;height:${(y1 - y0).toFixed(1)}px;clip-path:polygon(${thin(o).map(q => `${((q[0] - x0 - 4) * 1.02 + 4).toFixed(1)}px ${((q[1] - y0 - 4) * 1.02 + 4).toFixed(1)}px`).join()})`;
      h.setAttribute('aria-label', p.lies ? tx('{name}, {size}, lies on the desk. Arrow keys move it, T turns it.', { name: p.name, size: this.dims(p) }) : p.stands ? (this.name === 'hallway' ? tx('{name}, {size}, stands on the sideboard. The arrow keys left and right move it, the arrow up hangs it on the wall.', { name: p.name, size: this.dims(p) }) : tx('{name}, {size}, stands on the desk. The arrow keys left and right move it, the arrow up hangs it on the wall.', { name: p.name, size: this.dims(p) })) : S.room.plain ? tx('{name}, {size}. Arrow keys move it, T turns it, Delete takes it off the wall.', { name: p.name, size: this.dims(p) }) : tx('{name}, {size}, its middle {h} cm above the floor. Arrow keys move it, T turns it, Delete takes it off the wall.', { name: p.name, size: this.dims(p), h: cm(Math.round(p.y / 10) * 10) })); h.setAttribute('aria-pressed', String(this.chosen === p)); p.seen = [x0 + 4, y0 + 4, x1 - 4, y1 - 4];
      if (this.chosen === p && p.lies) this.ring(p, kids, P, o); else if (this.chosen === p) { const d = 'M' + o.map(q => q.map(v => v.toFixed(1)).join(' ')).join('L') + 'Z'; kids.push(svg('path', { d, class: 'under' }), svg('path', { d, class: 'ring' })); }
    }
    for (const [x, y] of this.marks) { const a = x !== null ? wall(x, S.room.frame[3]) : wall(S.room.frame[0], y), b = x !== null ? wall(x, S.room.frame[1]) : wall(S.room.frame[2], y); kids.push(svg('path', { d: `M${a.join(' ')}L${b.join(' ')}`, class: 'guide' })); }
    if (this.sizes) for (const p of this.pieces) {
      if (p.lies) { this.ruled(kids, p, P); continue; } const b = box(p), few_ = this.pieces.length > 4, [a, c] = p.stands ? [[p.seen[0], p.seen[3]], [p.seen[2], p.seen[1]]] : [wall(p.x + b[0], p.y + b[1]), wall(p.x + b[2], p.y + b[3])], y = a[1] + 16, x = c[0] + 16, t = (X, Y, s, more = {}) => svg('text', { x: X, y: Y, ...more }, document.createTextNode(s)), line = d => [svg('path', { d, class: 'halo' }), svg('path', { d, class: 'size' })];
      if (few_) kids.push(t((a[0] + c[0]) / 2, a[1] - 6, this.dims(p), { class: 'mid' })); else kids.push(...line(`M${a[0]} ${y}H${c[0]}M${a[0]} ${y - 5}v10M${c[0]} ${y - 5}v10`), t((a[0] + c[0]) / 2, y + 19, `${cm(b[2] - b[0])} cm`), ...line(`M${x} ${a[1]}V${c[1]}M${x - 5} ${a[1]}h10M${x - 5} ${c[1]}h10`), t(x + 10, (a[1] + c[1]) / 2 + 5, `${cm(b[3] - b[1])} cm`, { class: 'left' }));
    }
    if (this.own.on) this.own.mark(kids, ([u, v]) => P([(u - S.box[0]) / (S.box[2] - S.box[0]), (v - S.box[1]) / (S.box[3] - S.box[1])]));
    this.over.replaceChildren(...kids); const p = this.chosen; this.knob.hidden = !p?.lies || this.box.classList.contains('dragging'); this.one.hidden = !p || this.box.classList.contains('dragging') || this.box.classList.contains('turning'); if (p && !this.one.hidden) { const w = this.one.offsetWidth || 150, up = p.seen[1] - 62, y = up > 76 ? up : Math.min(p.seen[3] + 14 + (this.sizes ? 34 : 0), H - this.tools.offsetHeight - 80); this.one.style.transform = `translate(${keep((p.seen[0] + p.seen[2]) / 2 - w / 2, 10, W - w - 10).toFixed(0)}px, ${y.toFixed(0)}px)`; }
  }
  /** The sizes of a piece on the table: along two of its sides, those that are nearer to the eye, and how high it is. */
  ruled(kids, p, P) {
    const { S } = this, [w, h] = p.o.size, at = (x, y, z = 0) => P(S.seen(p, x, y, z)), g = 13, t = 5, c = at(0, 0), a = p.turn * Math.PI / 180, front = Math.cos(a) >= 0 ? -1 : 1, right = Math.cos(a) >= 0 ? 1 : -1, f = v => v.toFixed(1), y = front * (h / 2 + g), x = right * (w / 2 + g);
    const put = (L, s) => { const d = L.map(([m, n]) => `M${m.map(f).join(' ')}L${n.map(f).join(' ')}`).join(''), mid = L[0][0].map((v, i) => (v + L[0][1][i]) / 2), u = [mid[0] - c[0], mid[1] - c[1]], l = Math.hypot(...u) || 1, side = Math.abs(u[0]) > Math.abs(u[1]) * 1.2; kids.push(svg('path', { d, class: 'halo' }), svg('path', { d, class: 'size' }), svg('text', { x: mid[0] + (side ? Math.sign(u[0]) * 12 : u[0] / l * 24), y: mid[1] + (side ? 5 : 5 + u[1] / l * 18), class: side ? u[0] > 0 ? 'left' : 'right' : 'mid' }, document.createTextNode(`${cm(s)} cm`))); };
    put([[at(-w / 2, y), at(w / 2, y)], [at(-w / 2, y - t), at(-w / 2, y + t)], [at(w / 2, y - t), at(w / 2, y + t)]], w); put([[at(x, -h / 2), at(x, h / 2)], [at(x - t, -h / 2), at(x + t, -h / 2)], [at(x - t, h / 2), at(x + t, h / 2)]], h);
    if (!lofty(p.o)) return; const z = p.o.top, e = p.o.outer.reduce((m, q) => at(...q)[0] < at(...m)[0] ? q : m), k = 1 + g / Math.hypot(...e), [i, j] = [e[0] * k, e[1] * k], dx = Math.cos(a) * t, dy = -Math.sin(a) * t; put([[at(i, j), at(i, j, z)], [at(i - dx, j - dy), at(i + dx, j + dy)], [at(i - dx, j - dy, z), at(i + dx, j + dy, z)]], z);
  }
  /** A word of help the first times. */
  hint(gone) {
    if (gone) { this.tip.hidden = true; store({ hints: 3 }); return; } const n = stored().hints || 0, word = n < 3 && !this.own.on && this.H > 500; if (word) { store({ hints: n + 1 }); const bed = this.room.bed; this.tip.textContent = matchMedia('(pointer: coarse)').matches ? bed ? tx('Drag the piece over the desk. Pinch to come closer.') : tx('Drag the piece along the wall. Pinch to come closer.') : bed ? tx('Drag the piece over the desk. Scroll to come closer.') : tx('Drag the piece along the wall. Scroll to come closer.'); setTimeout(() => { if (!this.closed && !this.touched && !this.own.on) this.tip.hidden = false; }, 2600); setTimeout(() => { this.tip.hidden = true; }, 8000); }
    setTimeout(() => { if (this.closed) return; this.advise(); this.larger(); }, word ? 8400 : calm.matches ? 800 : 3600);
  }

  async keepPicture() {
    if (this.shoot.disabled) return; this.shoot.disabled = true; this.note(tx('Taking the picture'));
    try { const own = this.S.room.plain && this.S.sight, a = own ? this.S.room.aspect : this.W / this.H, L = own ? Math.max(own[2], own[3]) : this.S.few ? 2000 : 2880, w = Math.round(a > 1 ? L : L * a), h = Math.round(a > 1 ? L / a : L); save(await this.S.picture(w, h, own ? { x: own[2] / 2, y: own[3] / 2, wide: own[2] } : undefined), `${slug(this.pieces.length === 1 ? this.pieces[0].name : tx('my wall'))}-${slug(NAMES[this.scenery]())}.jpg`); }
    catch (e) { console.error(e); toast(tx('The picture could not be made. Try it again.'), { bad: true }); } finally { this.shoot.disabled = !!this.waits; this.quiet(); }
  }
}
const thin = o => o.length > 80 ? o.filter((_, i) => i % Math.ceil(o.length / 64) === 0) : o, line = (...d) => svg('svg', { viewBox: '0 0 24 24', width: 20, height: 20, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, d.map(q => svg('path', { d: q })));
const sun = () => line('M12 16.200a4.200 4.200 0 1 0 0-8.400 4.200 4.200 0 0 0 0 8.400ZM12 2.800v2M12 19.200v2M2.800 12h2M19.200 12h2M5.500 5.500l1.400 1.400M17.100 17.100l1.400 1.400M5.500 18.500l1.400-1.400M17.100 6.900l1.400-1.400'), moon = () => line('M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10Z'), table = () => line('M2.500 15h19M5 15v6M19 15v6', 'M12 3.500l4.500 2.600v5.200L12 13.900l-4.500-2.600V6.100L12 3.500Z'), nail = () => line('M12 3v3.500M12 6.500L7.500 9.500M12 6.500l4.500 3', 'M12 9l5 2.900v5.700L12 20.500l-5-2.900v-5.700L12 9Z'), round = () => line('M5.600 17.400A8.500 8.500 0 1 1 18.400 17.400M18.700 12.900l-.300 4.500-4.400-.600M5.300 12.900l.300 4.500 4.400-.600'), flat = () => line('M2.500 16h19M5 16v5M19 16v5', 'M6.500 12.500h11l1.500-2.500-1.500-2.500h-11L5 10l1.500 2.500ZM10 7.500V4h4v3.500');

/** The finished photograph as a Blob, without any window. view: { x, y, wide } in mm; pieces: as in openRoom(), without them the open map hangs in the best place. */
export async function picture(app, { room = 'living', mood = 'day', paint, w = 2400, h = 1350, view, pieces, type = 'image/jpeg', q = 0.93 } = {}) {
  const S = new Hang(el('canvas'), { still: true }); try { S.resize(w, h); const list = pieces || [await mine(app)], got = await Promise.all(list.map(async p => ({ ...p, o: p.o || await opened(p.baked) }))), high = got.length === 1 && lofty(got[0].o), where = room === 'desk' && (got[0]?.at ? got[0].at.lies : high) ? 'top' : room; S.enter(await photo(where, mood)); S.paint(paint || suits(got.map(p => edgeOf(p.o)))); const r = WALLS[where], cut = r.hidden && (w > h * 1.3 ? r.wide : r.tall), { at } = plan({ ...r, home: cut?.home || r.home }, got.map(p => ({ o: p.o, turn: p.at?.turn || 0 })), 'auto', high); got.forEach((p, i) => S.put(p.o, p.at || at[i], pieces ? null : new Model(app.viewer, () => finished(app)))); const v = fit(S, view || cut || (r.bed ? { x: 0, y: r.home[1] + 30, wide: 1050 } : { x: r.home[0], y: Math.max(r.mid, ...S.pieces.map(p => p.y + box(p)[3] + 180 - 1325 * h / w)), wide: 2650 }), w / h); if (S.room.near && w / v.wide > S.room.photo.width / S.room.wide) S.detail(await nearer(S.room)); return await S.picture(w, h, v, type, q); } finally { S.free(); }
}
/** The nearest view that the photograph really has. */
const fit = (S, v, a) => { const f = S.room.frame, wide = Math.min(v.wide, f[2] - f[0], (f[3] - f[1]) * a), high = wide / a; return { wide, x: keep(v.x, f[0] + wide / 2, f[2] - wide / 2), y: keep(v.y, f[1] + high / 2, f[3] - high / 2) }; };
