// The own brush: somebody paints on the map with the mouse, a finger or a pen. A bar below the map has the tools and the paints, a ring on the map shows how wide the brush is.
// Every stroke becomes a part of the design (core/handmade.js), so it can be undone, saved and shared, and it is in the painting plan.
import { el, svg, icon, narrow, touch as finger, toast } from './dom.js';
import { tx } from './lang.js';
import { PAINTS, PAINT_IDS } from '../core/paints.js';
import { LETTER, partAt } from '../core/stencil.js';
import { addStroke, ownStrokes } from '../core/handmade.js';

document.head.append(el('link', { rel: 'stylesheet', href: new URL('./handbrush.css', import.meta.url).href }));
/** The tools: name, picture, narrowest and widest in mm, how wide it begins. */
const TOOLS = { brush: ['Brush', 'brush', 0.6, 9, 2.6], pen: ['Pen', 'draw', 0.2, 1.4, 0.4], dab: ['Dab', 'dab', 0.4, 6, 1.6], fill: ['Fill', 'bucket'], off: ['Leave free', 'eraser', 0.6, 12, 3] }, FEW = ['white', 'red', 'yellow', 'deep_green', 'sky', 'dark_blue', 'black'];
const LONG = 420, now = () => performance.now(), KEY = 'trailtile.brush';

export class HandBrush {
  constructor(app) { this.app = app; this.tool = 'brush'; this.paint = ''; this.wide = Object.fromEntries(Object.entries(TOOLS).map(([k, t]) => [k, t[4]])); this.free = false; this.known = new Set(); this.make(); }
  get v() { return this.app.viewer; }
  make() {
    const { store } = this.app, tools = Object.entries(TOOLS).map(([k, [name, pic]]) => el('button', { type: 'button', 'data-k': k, onclick: () => this.take(k) }, icon(pic, 24), el('small', tx(name)))), more = (name, pic, press) => el('button.icon', { type: 'button', title: tx(name), 'aria-label': tx(name), onclick: press }, icon(pic, 22));
    this.size = el('input', { type: 'range', min: 0, max: 100, step: 1, 'aria-label': tx('Width of the brush'), oninput: () => { const [, , a, b] = TOOLS[this.tool]; this.wide[this.tool] = a * (b / a) ** (this.size.value / 100); this.show(); } }); this.dot = el('i'); this.name = el('span.paint-name'); this.pots = el('div.pots', { role: 'group', 'aria-label': tx('Paints') });
    this.back = more('Undo', 'undo', () => store.undo()); this.forth = more('Redo', 'redo', () => store.redo()); this.lines = el('input', { type: 'checkbox', checked: true, onchange: () => { this.free = !this.lines.checked; } });
    this.says = el('p.brush-says'); this.ring = el('div.ring', { hidden: true }); this.box = el('div', { id: 'brushbar', role: 'toolbar', 'aria-label': tx('Own brush') }, this.says, el('div.brush-tools', tools), el('label.brush-size', el('span.tip', this.dot), this.size), el('label.brush-lines', this.lines, el('span', tx('Stay inside the lines'))), el('div.brush-back', this.back, this.forth), this.pots, this.name, el('button.sign', { type: 'button', onclick: () => this.close() }, tx('Done'))); this.tools = tools;
  }
  /** The paints: first those of this painting, then all others. They keep their places as long as somebody paints. */
  fillPots() { const { state, store } = this.app, S = store.d.paint.swap, q = `${store.d.paint.kind} ${JSON.stringify(S)} ${!!state.painting}`; if (q === this.kind) return; this.kind = q; const first = [...new Set([...(state.painting?.paints || []).map(id => S[id] || id), ...store.d.paint.own.map(s => s.p)])], list = [...(first.length > 3 ? first : [...new Set([...first, ...FEW])])], key = list.join(); if (key === this.key) return; this.key = key; if (!this.paint) this.paint = list.find(k => k === 'red') || list[0]; this.pots.replaceChildren(...[...list, ...PAINT_IDS.filter(k => !list.includes(k))].map((k, i) => el('button', { type: 'button', 'data-c': k, title: PAINTS[k].slice(0, 2).join(', '), 'aria-label': PAINTS[k][0], class: (PAINTS[k][3] ? 'metal' : '') + (i === list.length - 1 ? ' last' : ''), style: { background: PAINTS[k][2] }, onclick: () => { this.paint = k; if (this.tool === 'off') this.take('brush'); else this.show(); } }))); }
  take(k) { this.tool = k; this.show(); }
  show() {
    const { store } = this.app, [, , a, b] = TOOLS[this.tool], w = this.wide[this.tool], P = PAINTS[this.paint]; for (const t of this.tools) t.setAttribute('aria-pressed', String(t.dataset.k === this.tool)); for (const p of this.pots.children) p.setAttribute('aria-pressed', String(p.dataset.c === this.paint && this.tool !== 'off')); this.size.disabled = !a; if (a) this.size.value = Math.log(w / a) / Math.log(b / a) * 100; this.size.style.setProperty('--at', this.size.value + '%');
    const d = a ? Math.max(3, Math.min(26, w * 3.2)) : 0; Object.assign(this.dot.style, { width: d + 'px', height: d + 'px', background: this.tool === 'off' ? 'none' : P?.[2] || '#000', boxShadow: this.tool === 'off' ? 'inset 0 0 0 2px currentColor' : '' }); this.name.textContent = this.tool === 'off' ? tx('No paint goes there') : P ? P.slice(0, 2).join(', ') : ''; this.back.disabled = !store.past.length || store.past.length <= this.began; this.forth.disabled = !store.future.length;
    this.says.hidden = this.known.has(this.tool === 'fill'); this.says.textContent = this.tool === 'fill' ? finger ? tx('Tap a roof, a wall, a meadow or the water. Two fingers turn the map.') : tx('Click a roof, a wall, a meadow or the water. The right button turns the map.') : finger ? tx('Paint with one finger. Two fingers turn and zoom the map.') : tx('Paint with the left button. The right one turns the map, the wheel zooms.'); this.circle();
  }

  // ---------------------------------------------------------------- taking it and putting it away
  async open() {
    if (this.on) return; const { app, v } = this, { state, store } = app; this.on = true; this.kind = ''; app.card?.close(); document.getElementById('picker')?.hidePopover?.(); if (narrow.matches) app.panel?.close(); if (v.below) v.view('start'); if (v.apart) app.takeApart(false); this.began = store.past.length; document.body.dataset.hand = 'on'; document.getElementById('stage').append(this.box, this.ring); v.resize(); this.box.classList.add('waits'); this.fillPots(); this.show();
    try { while (state.busy || state.looking || !state.there) { await new Promise(r => setTimeout(r, 100)); if (!this.on) return; } if (!state.painting?.stencil) { const { plan } = await app.engine.ask('paint', { design: store.d, hand: true }); if (!this.on) return; app.laid(plan); } await v.priming; await this.ready(); }
    catch (e) { if (!this.on) return; if (e.name !== 'AbortError') { console.error(e); toast(tx('This did not work. Please try again.'), { bad: true }); this.close(); return; } this.on = false; return this.open(); }
    this.box.classList.remove('waits'); v.handOver(this); this.off = store.on(() => { this.fillPots(); this.show(); }); addEventListener('keydown', this.keys = e => this.key_(e)); if (!v.moved) v.view('start', 600);
  }
  /** The painting that lies on the map now is the ground for the next strokes. */
  async ready() { const { v } = this; await v.setting; while (v.easel?.job) v.easel.next(); v.easel?.hold(true); this.at = null; this.fillPots(); this.show(); }
  close() { if (!this.on) return; const { v, app } = this; this.stop(); this.on = false; this.off?.(); this.off = null; removeEventListener('keydown', this.keys); v.handOver(null); v.easel?.hold(false); this.box.remove(); this.ring.remove(); delete document.body.dataset.hand; app.laid(app.state.painting); if (!v.moved) v.view('start', 600); app.show('paint'); }
  key_(e) { if (e.target.matches?.('textarea, input:not([type=range], [type=checkbox])') || document.querySelector('dialog[open]')) return; if (e.key === 'Escape') { e.preventDefault(); if (this.stroke) { this.stop(); return; } this.close(); } else if (e.key === '[' || e.key === ']') { this.size.value = +this.size.value + (e.key === ']' ? 6 : -6); this.size.oninput(); } }

  // ---------------------------------------------------------------- painting
  /** What lies under a pointer. The view is read once, and again when it has been turned. */
  look(e) { const { v } = this, k = v.cam.matrixWorld.elements.join() + v.cam.projectionMatrix.elements[0] + v.shapes; if (!this.at || this.of !== k) { this.of = k; this.at = v.scan(); } return this.at(e); }
  down(e) {
    if (!e.isPrimary || e.button) { this.stop(); this.v.moved = this.many = true; return; } this.many = false; const h = this.look(e), S = this.app.state.painting?.stencil; if (!h || !S) return; const [x, y] = h.p, part = partAt(S, x, y); if (part === LETTER) { toast(tx('Names keep the colour they are printed in.')); return; }
    if (this.tool === 'fill') { const l = Math.hypot(...this.v.ray(e).direction.toArray().slice(0, 2)) || 1, d = this.v.ray(e).direction, to = h.wall ? [x + d.x / l * 0.08, y + d.y / l * 0.08] : [x, y]; this.put({ k: h.wall ? 'walls' : 'fill', p: this.paint, w: 1, P: [to] }); return; }
    if (this.tool === 'off' && h.wall) { const d = this.v.ray(e).direction, l = Math.hypot(d.x, d.y) || 1; this.put({ k: 'walls', p: this.paint, w: 1, f: 1, P: [[x + d.x / l * 0.08, y + d.y / l * 0.08]] }); return; }
    this.stroke = { k: this.tool, p: this.paint, w: Math.round(this.wide[this.tool] * 10) / 10, P: [[x, y]], ...this.free && { f: 1 } }; this.id = e.pointerId; try { this.v.el.setPointerCapture(e.pointerId); } catch { /* the pointer is gone already */ } this.grow();
  }
  move(e) {
    this.last = { clientX: e.clientX, clientY: e.clientY, pointerType: e.pointerType }; const s = this.stroke; if (!s || e.pointerId !== this.id) { if (!e.buttons && e.pointerType !== 'touch') this.circle(true); else this.ring.hidden = true; return; }
    const all = e.getCoalescedEvents?.(); for (const q of all?.length ? all : [e]) { const h = this.look(q); if (!h) continue; const [x, y] = h.p, [u, w] = s.P.at(-1), far = Math.hypot(x - u, y - w); if (far < Math.max(0.12, s.w * 0.08)) continue; s.P.push([x, y]); if (s.P.length > LONG) { const end = s.P.at(-1); this.up(e); this.stroke = { ...s, P: [end] }; return; } } this.circle(true); this.grow();
  }
  up(e, lost = false) { const s = this.stroke; if (!s) return; this.stroke = null; if (lost) { this.v.easel?.drop(); this.fresh(); return; } this.put(s); }
  out() { if (!this.stroke) this.ring.hidden = true; }
  /** The stroke in the hand is given up: a second finger wants to turn the map. */
  stop() { if (!this.stroke) return; this.stroke = null; this.v.easel?.drop(); this.fresh(); }
  /** Draws the stroke as far as it has come, once in every picture of the screen. */
  grow() { if (this.waits) return; this.waits = requestAnimationFrame(() => { this.waits = 0; if (!this.stroke) return; this.v.easel.live(this.stroke); this.fresh(); }); }
  fresh() { const { v } = this; v.light.stop(); v.draw(); }
  /** A finished stroke stays on the map and in the design. */
  put(s) {
    const { app, v } = this, P = s.P; let ok = false; app.store.change(d => { ok = addStroke(d, app.placement(), s); }, 'stroke ' + now()); if (!ok) { v.easel.drop(); toast(tx('There is no room for more strokes on this map.'), { bad: true }); return; }
    this.known.add(s.k === 'fill' || s.k === 'walls'); v.easel.live({ ...s, P }, true); if (v.paint) v.paint.own = ownStrokes(app.store.d, app.placement()); this.fresh();
  }
  /** The ring: as wide as the brush is at this place. */
  circle(moved) {
    const e = this.last; if (!e || !this.on || this.box.classList.contains('waits')) return; if (moved && this.soon) return; this.soon = requestAnimationFrame(() => { this.soon = 0; if (!this.on || !this.v.brush) return; const h = this.look(this.last), S = document.getElementById('stage').getBoundingClientRect(), g = this.tool === 'fill' ? 14 : h ? Math.max(5, this.wide[this.tool] * this.v.scaleAt(h.p)) : 0; this.ring.hidden = !h; this.v.el.style.cursor = h ? 'none' : ''; if (!h) return; const el_ = Math.abs(this.v.ray(this.last).direction.z), flat = this.tool === 'fill' ? 1 : Math.max(0.35, el_); Object.assign(this.ring.style, { width: g + 'px', height: g + 'px', transform: `translate(${this.last.clientX - S.left - g / 2}px, ${this.last.clientY - S.top - g / 2}px) scaleY(${flat})` }); this.ring.style.setProperty('--ink', this.tool === 'off' ? 'transparent' : PAINTS[this.paint][2]); });
  }
}
