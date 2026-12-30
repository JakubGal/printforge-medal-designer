// Talks to the worker that builds the map. The worker speaks English; what it says reaches the page in the language of the page.
import { tx, said, lang } from './lang.js';

/** What the worker is doing; of several tiles also with which one. */
const told = m => m.of && m.progress ? tx('Tile {i} of {n}: {what}', { i: m.tile, n: m.of, what: said(m.progress) }) : said(m.progress);

export class Engine {
  constructor(on) {
    this.on = on; this.id = 0; this.jobs = new Map(); this.busy = false; this.start();
  }
  start() {
    this.dead = false; this.w = new Worker(new URL('../worker.js', import.meta.url), { type: 'module' });
    this.w.onmessage = e => this.got(e.data);
    this.w.onerror = e => { e.preventDefault?.(); this.busy = false; this.dead = true; for (const j of this.jobs.values()) j.fail(new Error(tx('The map engine could not start.'))); this.jobs.clear(); this.on.error?.(new Error(e.message || tx('The map engine could not start.'))); };
  }
  /** A worker that could not be loaded never answers, so the next question goes to a new one. */
  post(m) { if (this.dead) { this.w.terminate(); this.start(); } this.w.postMessage(m); }
  got(m) { try { this.take(m); } finally { if (m.broken) this.renew(m.id); } }
  /** After a crash, mostly because the memory is full, a new worker starts. It gets the last map, unless that was the one it could not make. */
  renew(id) { this.w.terminate(); for (const j of this.jobs.values()) j.fail(Object.assign(new Error('stopped'), { name: 'AbortError' })); this.jobs.clear(); this.start(); this.busy = !!this.last && id !== this.id; if (this.busy) this.w.postMessage(this.last); }
  take(m) {
    const j = this.jobs.get(m.id);
    if (j) { if (m.chunk) { (j.chunks ||= []).push(new Blob([m.chunk])); return; } if (m.progress !== undefined) j.progress?.(told(m), m.value); else { this.jobs.delete(m.id); if (j.chunks) m.file = new Blob(j.chunks); if (m.error) j.fail(new Error(said(m.error))); else if (m.stopped) j.fail(Object.assign(new Error('stopped'), { name: 'AbortError' })); else j.ok(m); } return; }
    if (m.id <= this.past) return;
    // The worker sends every finished part once, so parts count even when a newer design is already waiting.
    if (m.part) { this.on.part(m.part, m.value, m.id === this.id, m.tile); return; } if (m.id !== this.id) return;
    if (m.progress !== undefined) this.on.progress?.(told(m), m.value); else if (m.done) { this.busy = !!m.later; this.on.done(m); } else if (m.error) { this.busy = false; this.on.error(new Error(said(m.error))); }
  }
  /** The page has thrown its parts away, so the worker sends all of them again, also those that stay the same. What still comes of the map before would stand in the wrong one. */
  forget() { this.past = this.id; this.post({ type: 'forget' }); }
  /** again: "Try again" was pressed, so servers that did not answer are asked once more. hand: somebody holds the own brush, so its stencil is needed too. */
  build(design, paintSize, few, again = false, hand = false) { this.busy = true; this.last = { type: 'build', id: ++this.id, design, paintSize, few, again, hand }; this.post(this.last); }
  ask(type, data, progress) { const id = 'j' + ++this.n; return new Promise((ok, fail) => { this.jobs.set(id, { ok, fail, progress }); this.post({ words: lang, ...data, type, id }); }); }
  n = 0; past = 0;
}
