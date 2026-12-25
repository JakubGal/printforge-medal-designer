// Talks to the worker that builds the map. The worker speaks English; what it says reaches the page in the language of the page.
import { tx, said, lang } from './lang.js';

export class Engine {
  constructor(on) {
    this.on = on; this.id = 0; this.jobs = new Map(); this.busy = false; this.start();
  }
  start() {
    this.w = new Worker(new URL('../worker.js', import.meta.url), { type: 'module' });
    this.w.onmessage = e => this.got(e.data);
    this.w.onerror = e => { e.preventDefault?.(); this.busy = false; for (const j of this.jobs.values()) j.fail(new Error(tx('The map engine could not start.'))); this.jobs.clear(); this.on.error?.(new Error(e.message || tx('The map engine could not start.'))); };
  }
  got(m) {
    const j = this.jobs.get(m.id);
    if (j) { if (m.progress !== undefined) j.progress?.(said(m.progress), m.value); else { this.jobs.delete(m.id); if (m.error) j.fail(new Error(said(m.error))); else if (m.stopped) j.fail(Object.assign(new Error('stopped'), { name: 'AbortError' })); else j.ok(m); } return; }
    // The worker sends every finished part once, so parts count even when a newer design is already waiting.
    if (m.part) { this.on.part(m.part, m.value, m.id === this.id); return; } if (m.id !== this.id) return;
    if (m.progress !== undefined) this.on.progress?.(said(m.progress), m.value); else if (m.done) { this.busy = false; this.on.done(m); } else if (m.error) { this.busy = false; this.on.error(new Error(said(m.error))); }
  }
  /** The page has thrown its parts away, so the worker sends all of them again, also those that stay the same. */
  forget() { this.w.postMessage({ type: 'forget' }); }
  build(design, paintSize) { this.busy = true; this.w.postMessage({ type: 'build', id: ++this.id, design, paintSize }); }
  ask(type, data, progress) { const id = 'j' + ++this.n; return new Promise((ok, fail) => { this.jobs.set(id, { ok, fail, progress }); this.w.postMessage({ type, id, words: lang, ...data }); }); }
  n = 0;
}
