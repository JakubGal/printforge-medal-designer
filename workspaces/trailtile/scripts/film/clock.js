// Runs in the film stage and in the app inside it, before any other script. Time only moves when the camera says so, so
// every picture shows exactly the next moment, however long it takes to draw.
(() => {
  if (window.__clock) return;
  let boss = window; try { if (window.top.__clock) boss = window.top; } catch { /* another site */ }
  const real = { now: performance.now.bind(performance), frame: requestAnimationFrame.bind(window), later: setTimeout.bind(window) };
  window.__later = real.later;      // for work that has to go on while the time stands still, see S.photo in stage.html
  if (boss !== window) window.__clock = boss.__clock;
  else {
    const C = window.__clock = { now: 0, id: 1, frames: new Map(), timers: new Map(), seen: new WeakMap(), pages: [], errors: [], real };
    const run = (f, ...a) => { try { f(...a); } catch (e) { C.errors.push(String(e?.stack || e)); } };
    /** Moves the time on by so many milliseconds: first the timers that are due, then one drawing step. */
    C.step = ms => {
      C.now += ms;
      for (const [id, t] of [...C.timers].filter(q => q[1].at <= C.now).sort((a, b) => a[1].at - b[1].at)) { if (!C.timers.has(id)) continue; if (t.every) t.at = C.now + t.every; else C.timers.delete(id); run(t.f, ...t.a); }
      const now = [...C.frames.values()]; C.frames.clear(); for (const f of now) run(f, C.now);
      C.pages = C.pages.filter(w => { try { return !!w.document.defaultView; } catch { return false; } }); let busy = 0;
      for (const w of C.pages) for (const a of w.document.getAnimations()) {
        let t = C.seen.get(a); if (t === undefined) { if (a.playState === 'finished') continue; a.pause(); C.seen.set(a, t = C.now); }
        const end = a.effect?.getComputedTiming().endTime ?? 0, at = C.now - t; busy++; if (at >= end) { try { a.finish(); } catch { a.cancel(); } } else a.currentTime = at;
      }
      return busy;
    };
  }
  const C = window.__clock; C.pages.push(window);
  performance.now = () => C.now;
  window.requestAnimationFrame = f => { C.frames.set(++C.id, f); return C.id; };
  window.cancelAnimationFrame = id => { C.frames.delete(id); };
  const timer = every => (f, ms = 0, ...a) => { if (typeof f !== 'function') return 0; ms = Math.max(1, +ms || 0); C.timers.set(++C.id, { at: C.now + ms, every: every ? ms : 0, f, a }); return C.id; };
  window.setTimeout = timer(false); window.setInterval = timer(true);
  window.clearTimeout = window.clearInterval = id => { C.timers.delete(id); };
  const limit = AbortSignal.timeout.bind(AbortSignal); AbortSignal.timeout = ms => limit(ms * 10);      // a slow service must not spoil a take
  // nobody leaves the stage: links to other websites and new windows do nothing, and what was "copied" is the address of a run that does not exist
  window.open = () => ({ closed: false, focus() {}, close() { this.closed = true; } }); addEventListener('click', e => { if (e.target.closest?.('a[target=_blank]')) e.preventDefault(); }, true);
  Object.defineProperty(navigator, 'clipboard', { value: { readText: async () => 'https://www.strava.com/activities/99999999999', writeText: async () => {} } });
})();
