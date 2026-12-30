// What a map costs and how long it prints, also while it is still being made. A number that grows with every tile, or when the houses
// come, only confuses: until the whole map is counted the page shows in grey what is likely, and that stays the same.
import { DETAIL, choiceKey } from '../core/design.js';
import { likely } from '../core/estimate.js';
import { painted } from '../core/handmade.js';
import { groundOf, handPrice, largerHours, likelyHours, ownHours } from '../core/effort.js';

export class Prices {
  constructor(config) { this.config = config; this.all = new Map(); this.hands = new Map(); this.kin = new Map(); this.asked = this.last = null; }
  /** Everything that a price depends on, but for the level of detail. */
  key(d) { return JSON.stringify([d.route?.lines, d.trim, d.area, d.zoom, d.turn, d.shape, d.size, d.style, d.height, d.show, d.routeWidth, d.palette, d.colors, d.maxColors, d.only, d.frame.style, d.resin, choiceKey(d), d.tiles, d.join, d.keys, ...d.paint.kind && d.paint.base === 'one' ? [d.paint.kind, d.paint.print] : []]); }
  /** Everything that the work of painting depends on. */
  handKey(d) { const p = d.paint; return JSON.stringify([p.kind, p.level, p.base, d.route?.lines, d.trim, d.area, d.zoom, d.turn, d.shape, d.size, d.style, d.height, d.show, d.routeWidth, d.frame.style, d.names, d.marks, d.tour, d.tiles]); }
  /** The same painting of the same place, however large it is. */
  kinKey(d) { const p = d.paint; return JSON.stringify([p.kind, p.level, p.base, d.route?.lines, d.trim, d.area, d.zoom, d.style]); }
  /** {hours, price, grams ...} of a design in one level of detail: what was counted, else what is likely after the map that was counted last. undefined when there is nothing to go by. Where somebody paints the print, `paint` says what that takes, and the price has both. */
  of(d, k) { return this.whole(d, this.bare(d, k)); }
  bare(d, k) { return this.all.get(this.key(d))?.[k] || (this.last ? likely(this.last.e[k], this.last.d, d, this.config) : undefined); }
  whole(d, e) { const p = e && this.paint(d); return p ? { ...e, price: e.price + p.price, paint: p } : e; }
  /** The same map, wider or smaller. */
  sized(d, k, size) { const q = { ...d, size }, e = this.bare(d, k); return e && this.whole(q, likely(e, d, q, this.config)); }
  /** What it takes to paint a design: { hours: of work, dries: hours of waiting, price, sure: whether its strokes have been counted }, or null when nobody paints. */
  paint(d) {
    if (!painted(d)) return null; const { kind } = d.paint, h = kind && this.hands.get(this.handKey(d)), o = kind && !h && this.kin.get(this.kinKey(d)), hours = (!kind ? 0 : h ? h.hours : o ? largerHours(o.hours, groundOf(d) / o.ground) : likelyHours(d)) + ownHours(d); return { hours, dries: h?.dries || 0, price: handPrice(hours, this.config), sure: !!h || !d.paint.kind };
  }
  /** The strokes of a painting have been counted. hand: see core/effort.js. */
  counted(d, hand) { for (const [m, k, v] of [[this.hands, this.handKey(d), hand], [this.kin, this.kinKey(d), { hours: hand.hours, ground: groundOf(d) }]]) { m.delete(k); m.set(k, v); if (m.size > 200) m.delete(m.keys().next().value); } }
  /** Whether the numbers of this design are those of the finished map. */
  sure(d) { return !!this.all.get(this.key(d))?.[d.detail]?.exact && this.paint(d)?.sure !== false; }
  /** This design is built now. What is counted belongs to it, also when somebody has changed something meanwhile. */
  ask(d) { this.asked = d; }
  /** The engine has counted. later: more is still to come, such as other tiles; rough: the single houses are missing, so the number would be far too low. */
  take({ estimate, later, rough }) {
    const d = this.asked; if (!d) return; if (later) { if (!this.last && !rough) this.last = { e: estimate, d }; return; }
    const key = this.key(d), old = this.all.get(key) || {}, e = {}; for (const k of Object.keys(DETAIL)) e[k] = k === d.detail ? { ...estimate[k], exact: true } : old[k]?.exact ? old[k] : estimate[k];
    this.all.set(key, e); if (this.all.size > 40) this.all.delete(this.all.keys().next().value); this.last = { e, d };
  }
  /** Another level of detail of the same map was built on the side. */
  add(d, k, e) { const all = this.all.get(this.key(d)); if (all) all[k] = { ...e, exact: true }; }
  /** Another map: the last one says nothing about it. */
  forget() { this.last = null; }
}
