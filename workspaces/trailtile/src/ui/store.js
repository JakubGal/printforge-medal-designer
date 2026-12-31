// The design being edited: changes, undo, saving between visits and links.
import { blank, clean, pack, unpack } from '../core/design.js';
import { forOthers } from '../core/layout.js';
import { painted } from '../core/handmade.js';
import { addressFor } from './hidden.js';

const KEY = 'trailtile.last';
export class Store {
  constructor() { this.d = blank(); this.past = []; this.future = []; this.subs = new Set(); this.key = ''; this.t = 0; this.born = new WeakMap(); this.mind = new WeakMap(); }      // mind: what the page remembers about one step beside the design, so that it comes back with "Undo"
  /** This map as it was when it was made or opened: whatever is different now, somebody changed by hand. */
  get first() { return this.born.get(this.d) || this.d; }
  on(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
  tell(why) { for (const f of this.subs) f(this.d, why); }
  /** change(d => { d.size = 120; }, 'size'): quick changes with the same key count as one step for undo. */
  change(fn, key = '') {
    const n = structuredClone(this.d); fn(n); const c = clean(n), a = JSON.stringify(this.d); if (JSON.stringify(c) === a) return false;
    const now = performance.now(); if (!(key && key === this.key && now - this.t < 1200)) { this.past.push(this.d); if (this.past.length > 100) this.past.shift(); } this.key = key; this.t = now; this.future = []; this.born.set(c, this.first); this.d = c; this.tell(key); this.save(); return true;
  }
  /** What the page finds out by itself, such as heights or a first title: no step for undo, and added to the earlier steps of the same map too. */
  amend(fn) {
    const map = d => JSON.stringify([d.route?.lines, d.area]), mine = map(this.d), put = d => { if (map(d) !== mine) return d; const n = structuredClone(d); fn(n); const c = clean(n); this.born.set(c, this.born.get(d) || d); if (this.mind.has(d)) this.mind.set(c, this.mind.get(d)); return c; }, was = JSON.stringify(this.d);
    this.past = this.past.map(put); this.future = this.future.map(put); this.d = put(this.d); if (JSON.stringify(this.d) === was) return false; this.tell('amend'); this.save(); return true;
  }
  /** Replaces everything (another map); undo still works. */
  open(design, keep = true) { if (keep) this.past.push(this.d); else this.past = []; this.future = []; this.key = ''; this.d = clean(design); this.tell('open'); this.save(); }
  undo() { if (!this.past.length) return; this.future.push(this.d); this.d = this.past.pop(); this.key = ''; this.tell('undo'); this.save(); }
  redo() { if (!this.future.length) return; this.past.push(this.d); this.d = this.future.pop(); this.key = ''; this.tell('redo'); this.save(); }
  save() { if (this.quiet) return; clearTimeout(this.timer); this.timer = setTimeout(() => { try { localStorage.setItem(KEY, pack(this.d)); } catch { /* private window: nothing is kept */ } }, 400); }
}
export function lastDesign() { try { const s = localStorage.getItem(KEY); return s ? unpack(s) : null; } catch { return null; } }
/** Changes the design that is kept from the last visit. */
export function amendLast(change) { const d = lastDesign(); if (d) try { localStorage.setItem(KEY, pack(change(d))); } catch { /* it stays as it is */ } }
/** A link that opens this map, for sharing and for orders. */
export const linkTo = d => `${addressFor(painted(d))}#d=${pack(forOthers(d))}`;
