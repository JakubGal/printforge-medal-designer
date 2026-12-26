// What a map costs and how long it prints, also while it is still being made. A number that grows with every tile, or when the houses
// come, only confuses: until the whole map is counted the page shows in grey what is likely, and that stays the same.
import { DETAIL, choiceKey } from '../core/design.js';
import { likely } from '../core/estimate.js';

export class Prices {
  constructor(config) { this.config = config; this.all = new Map(); this.asked = this.last = null; }
  /** Everything that a price depends on, but for the level of detail. */
  key(d) { return JSON.stringify([d.route?.lines, d.trim, d.area, d.zoom, d.turn, d.shape, d.size, d.style, d.height, d.show, d.routeWidth, d.palette, d.colors, d.maxColors, d.only, d.frame.style, d.resin, choiceKey(d), d.tiles, d.join, d.keys]); }
  /** {hours, price, grams ...} of a design in one level of detail: what was counted, else what is likely after the map that was counted last. undefined when there is nothing to go by. */
  of(d, k) { return this.all.get(this.key(d))?.[k] || (this.last ? likely(this.last.e[k], this.last.d, d, this.config) : undefined); }
  /** Whether the numbers of this design are those of the finished map. */
  sure(d) { return !!this.all.get(this.key(d))?.[d.detail]?.exact; }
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
