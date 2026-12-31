// Painting by hand is hidden from visitors, as long as `painting` in config.js is false. In one browser it is switched on at the end of the address of the page:
//   ?painting=on    from now on
//   ?painting=off   hides it again
//   ?painting=once  until the tab is closed. Links to painted maps have it, so that whoever gets one sees the paint.
// app.js loads this before everything else: where painting is hidden, a map that somebody painted opens as the plain print, see cleanPaint().
import { CONFIG } from '../../config.js';
import { offered } from '../core/handmade.js';

const KEY = 'trailtile.painting', url = new URL(location.href), asked = /^(on|off|once)$/.exec(url.searchParams.get('painting'))?.[0];
const kept = where => { try { return globalThis[where].getItem(KEY); } catch { return null; } };
if (asked) {
  try { if (asked === 'once') sessionStorage.setItem(KEY, 'on'); else { sessionStorage.removeItem(KEY); localStorage.setItem(KEY, asked); } url.searchParams.delete('painting'); history.replaceState(history.state, '', url); }
  catch { /* nothing can be kept here, so it stays in the address */ }
}
const said = asked || kept('sessionStorage') || kept('localStorage');
/** Whether this page offers painting by hand. */
export const painting = offered.painting = said ? said !== 'off' : !!CONFIG.painting;
/** Whether somebody switched it on for this browser only, so that other visitors do not see it. */
export const secret = painting && !CONFIG.painting && (asked === 'on' || kept('localStorage') === 'on');
/** Hides it again. The page is loaded anew, and the map that is open becomes the plain print. */
export function hide() {
  for (const s of ['sessionStorage', 'localStorage']) try { globalThis[s].removeItem(KEY); } catch { /* then it only stands in the address */ }
  const u = new URL(location.href); u.searchParams.delete('painting'); history.replaceState(history.state, '', u); location.reload();
}
/** The address of this page for a link that others open. withPaint: somebody paints a map in it. */
export const addressFor = withPaint => location.origin + location.pathname + (withPaint && !CONFIG.painting ? '?painting=once' : '');
