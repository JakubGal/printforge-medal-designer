// Whether the 3D view shows the map that is open now, whole and finished. For everybody who takes a picture of it: half a map must never hang on a wall as if it were the whole one.
const nap = ms => new Promise(ok => setTimeout(ok, ms));
/** Nothing is looked up or built any more, and the map that was built last is the present design. "Not busy" alone says nothing: a change is only built after a short pause. */
export const isWhole = ({ state, store }) => !state.busy && !state.looking && state.savings?.key === JSON.stringify(store.d);
/** True as soon as it is so. False when this map could not be made (nothing is going on any more, and still the view shows another one), or when stop() says that nobody waits. meanwhile: called again and again until then. */
export async function finished(app, stop = () => false, { beat = 80, patience = 25, meanwhile } = {}) {
  for (let calm = 0; !stop(); await nap(beat)) { if (isWhole(app)) return true; calm = app.state.busy || app.state.looking ? 0 : calm + 1; if (calm > patience) return false; await meanwhile?.(); } return false;
}
/** How far the open map is, in the words of the editor: { words: 'Tile 3 of 7: Shaping the land', part: 0 to 1 }, or null while it says nothing. */
export const progress = () => { const p = document.getElementById('progress'), words = p && !p.hidden && p.querySelector('span')?.textContent; return words ? { words, part: Math.min(1, +(/scaleX\(([\d.]+)/.exec(p.querySelector('i')?.style.transform)?.[1] || 0)) } : null; };
