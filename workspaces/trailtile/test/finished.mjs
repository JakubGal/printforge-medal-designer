// A picture of the open map (on the wall, in a room, in the basket) is only taken when the 3D view shows the whole of it: src/ui/finished.js, with an app that only pretends.  node test/finished.mjs
import { check, end } from './check.mjs';
import { finished, isWhole } from '../src/ui/finished.js';

const nap = ms => new Promise(ok => setTimeout(ok, ms)), quick = { beat: 5, patience: 12 };
/** Like the real page: a change is built after a short pause, takes a while, and only then the view shows it. shown: what the view shows at last. */
function page({ pause = 15, takes = 40, fails = false } = {}) {
  const app = { store: { d: { size: 200 } }, state: { busy: false, looking: false, savings: { key: '{"size":200}' } } }; let t;
  app.change = more => { app.store.d = { ...app.store.d, ...more }; clearTimeout(t); t = setTimeout(async () => { const d = app.store.d; app.state.busy = true; await nap(takes); if (app.store.d !== d) return; app.state.busy = false; if (!fails) { app.state.savings = { key: JSON.stringify(d) }; app.shown = d; app.after?.(); } }, pause); };
  return app;
}
{ const a = page(), t = performance.now(); check('a finished map is there at once', await finished(a) && performance.now() - t < 20); }
{ const a = page(); a.change({ size: 160 }); check('right after a change nothing is busy yet, and still the map is not whole', !a.state.busy && !isWhole(a)); check('it waits for the new map, not for the old one', await finished(a, undefined, quick) && a.shown?.size === 160 && isWhole(a)); }
{ const a = page(); a.change({ size: 160 }); setTimeout(() => a.change({ size: 180 }), 30); check('a second change while the first one is built: it waits for the last one', await finished(a, undefined, quick) && a.shown.size === 180); }
{ const a = page(); a.after = () => { a.after = null; a.change({ climb: 800 }); }; a.change({ size: 160 }); check('what the page itself finds out after building counts, too', await finished(a, undefined, quick) && a.shown.climb === 800); }
{ const a = page(); a.state.looking = true; setTimeout(() => { a.state.looking = false; a.change({ title: 'Rysy' }); }, 90); check('while a place is looked up it waits, longer than its patience', await finished(a, undefined, quick) && a.shown.title === 'Rysy'); }
{ const a = page({ fails: true }), t = performance.now(); a.change({ size: 160 }); check('a map that cannot be made gives false and does not keep anybody waiting', await finished(a, undefined, quick) === false && performance.now() - t < 1500); }
{ const a = page({ takes: 1e4 }); let gone = false; a.change({ size: 160 }); setTimeout(() => { gone = true; }, 40); const t = performance.now(); check('it stops when nobody waits any more', await finished(a, () => gone, quick) === false && performance.now() - t < 1000); }
end();
