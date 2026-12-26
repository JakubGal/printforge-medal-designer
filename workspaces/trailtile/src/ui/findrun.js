// "Find my run": opens the website of a running app beside this one, shows where to click there, and takes the file at the end.
import { el, svg, icon, touch } from './dom.js';
import { tx, lang } from './lang.js';
import { LISTS, listOf, stravaRun, stravaFile } from './addresses.js';
import { SOURCES, source } from './sources.js';
import { hold } from './where.js';
import { qr } from '../core/qr.js';
import { CONFIG } from '../../config.js';

const WIDE = 408;      // the width of this window on a computer; the same number stands in style.css
let box = null, side = null;      // this window, and the other website: {id, win}

// ------------------------------------------------------------------ the other website
/** On a computer the website opens in a window beside this one, so that the steps stay in sight. Where there is no room for that, and for everybody who asks for a tab, the link does what links do. */
function beside(e, id) {
  if (touch || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  if (side?.id === id && !side.win.closed) { e.preventDefault(); side.win.focus(); return; }      // it is only hidden behind this one
  const s = screen, L = s.availLeft ?? 0, T = s.availTop ?? 0, from = Math.max(L, screenX) + WIDE + 12, room = L + s.availWidth - from, before = screenX - L; if (Math.max(room, before) < 780) return;
  const w = Math.min(1500, room >= 780 ? room : before), win = window.open(listOf(id, { lang }), 'trailtile-runs', `popup,width=${w - 16},height=${s.availHeight - 70},left=${room >= 780 ? from : screenX - w},top=${T}`); if (!win) return;      // refused: then the link opens a tab
  e.preventDefault(); side = { id, win }; win.focus();
}
/** The run is here: the other website is not needed any more. */
export function found() { try { side?.win.close(); } catch { /* it was closed already */ } side = null; box?.close(); }

const site = id => new URL(LISTS[id]).hostname.replace(/^www\./, '');
const go = s => el('a.sign.go', { href: touch ? `src/ui/go.html#${s.id}-${lang}` : listOf(s.id, { lang }), target: '_blank', rel: 'noopener', onclick: e => beside(e, s.id) }, el('span', tx('Open {site}', { site: site(s.id) })), icon('out', 20));

// ------------------------------------------------------------------ the steps
const hint = t => t && el('p.hint', t), step = (title, ...more) => el('li', el('b', title), more), shown = ([text, picture, more]) => step(text, picture?.(), hint(more));
const btn = (text, ico, f) => el('button.btn', { type: 'button', onclick: f }, icon(ico, 20), el('span', text));
const drawIt = app => btn(tx('Draw a route'), 'draw', () => { box.close(); app.openMap('draw', { fresh: document.body.dataset.screen !== 'edit' }); });

/** The run files in the folder where browsers put them. */
async function bring(app) {
  if (touch || !window.showOpenFilePicker) { app.chooseFile(); return; }
  try { const all = await showOpenFilePicker({ id: 'run', startIn: 'downloads', multiple: true, types: [{ description: tx('Runs'), accept: { 'application/octet-stream': ['.gpx', '.fit', '.tcx', '.kml', '.kmz', '.geojson', '.zip', '.gz'] } }] }); app.openFiles(await Promise.all(all.map(f => f.getFile()))); }
  catch (e) { if (e.name !== 'AbortError') app.chooseFile(); }
}
const last = (app, s) => step(touch ? tx('Save the file, then come back here') : tx('Bring the file here'), el('div.bring', el('button.sign', { type: 'button', onclick: () => bring(app) }, tx('Choose the file')), !touch && el('small', tx('or drop it here'))), hint(s.end || touch && s.place));

/** From the address of a run on Strava straight to its file. */
function paste() {
  const note = el('small', { role: 'status' }), get = el('a.sign.go', { role: 'link', target: '_blank', rel: 'noopener' }, el('span', tx('Get the file')), icon('download', 20)), input = el('input', { type: 'text', id: 'strava-address', inputMode: 'url', autocomplete: 'off', autocapitalize: 'off', spellcheck: false, placeholder: 'strava.com/activities/\u2026', 'aria-label': tx('Address of your run on Strava'), oninput: e => check(e.inputType !== 'insertText'), onchange: () => check(true) });
  const check = say => { const t = input.value.trim(), n = stravaRun(t); if (n) { get.href = touch ? `src/ui/go.html#strava-${n}` : stravaFile(n); get.removeAttribute('aria-disabled'); } else { get.removeAttribute('href'); get.setAttribute('aria-disabled', 'true'); } if (n || !t || say) note.textContent = n || !t ? '' : /app\.link/.test(t) ? tx('This link comes from the app. Copy the one from the website.') : tx('This is not the address of a run on Strava.'); };
  const fill = async () => { try { input.value = await navigator.clipboard.readText(); check(true); } catch { input.focus(); } };      // where a page may not read what was copied, people paste it by hand
  check(); return el('div.paste', el('div', input, el('button.btn', { type: 'button', onclick: fill }, tx('Paste'))), note, get);
}

/** Files that only an app on the phone saves: the phone can open these steps by itself. */
function elsewhere(s) {
  const home = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname), base = home ? CONFIG.site : location.origin + location.pathname.replace(/index\.html$/, ''), q = base && qr(`${base}?lang=${lang}#find=${s.id}`), say = tx('Only the app on your phone saves files.');
  if (!q) return el('p', say, ' ', tx('So begin there.')); const n = q.length + 8, code = svg('svg', { viewBox: `-4 -4 ${n} ${n}`, 'aria-hidden': 'true', 'shape-rendering': 'crispEdges' }, svg('path', { d: q.flatMap((row, y) => row.map((on, x) => on ? `M${x} ${y}h1v1h-1z` : '')).join('') }));
  return el('div.scan', code, el('p', say, ' ', tx('Point its camera here and these steps open there.')));
}

/** What helps when a step does not fit, closed at first. phone: the steps are in an app. */
function trouble(app, s, phone) {
  const tip = (title, text, act) => el('li', el('b', title), text && el('p', text), act), strava = s.id === 'strava', desktop = tx('Turn on the desktop site in the menu of your browser.');
  return el('details.more', el('summary', tx('Not working?'), icon('chevron')), el('ul.tips',
    touch && !phone && tip(tx('The app opens instead'), tx('Hold the yellow button and choose \u201cOpen in new tab\u201d.')), touch && !phone && !strava && tip(tx('A button is missing'), desktop),
    strava && (touch ? tip(tx('Without copying'), [desktop, ' ', tx('Then open your run and tap the three dots and \u201cExport GPX\u201d.')]) : tip(tx('You have the address of your run'), '', paste())), s.tip && tip(...s.tip()),
    s.synced && tip(tx('The menu is not there'), tx('Does the app send your runs to Strava? Then Strava has the file too.'), btn(tx('Steps for Strava'), 'route', () => findRun(app, 'strava'))),
    tip(tx('There is no file'), tx('Draw your route. The line follows real paths.'), drawIt(app))));
}

function guide(app, s) {
  if (s.ways) return s.ways.map(([title, text, act]) => el('section.way', el('h3', title), el('p', text), act === 'draw' ? drawIt(app) : act === 'site' && go(s)));
  const phone = !!s.app && (touch || !s.web), first = !phone && step(s.list ? tx('Log in and open your runs') : tx('Log in'), go(s), hint(s.first));
  const steps = touch && s.id === 'strava' ? [first, step(tx('Hold the name of your run and copy its link'), hold(tx('Copy link')), hint(tx('Or open the run and copy the address of the page.'))), step(tx('Paste it here'), paste()), last(app, s)]
    : [first, (phone ? s.app : s.web).map(shown), phone && !touch && step(tx('Send the file to this computer'), hint([s.send || tx('By email, for example.'), s.place].filter(Boolean).join(' '))), last(app, s)];
  return [s.intro && el('p', s.intro), phone && !touch && elsewhere(s), el('ol.steps', steps), trouble(app, s, phone)];
}

// ------------------------------------------------------------------ the list
const short = s => s.watch || s.name, pick = (app, s) => el('button.btn', { type: 'button', 'data-id': s.id, onclick: () => findRun(app, s.id) }, short(s));
const all = app => [el('p', tx('Does your watch send its runs to Strava? Then Strava is the quickest way.')), [[tx('Apps'), s => !s.watch], [tx('Watches'), s => s.watch]].map(([title, mine]) => el('section', el('h3', title), el('ul.apps', SOURCES.filter(mine).map(s => el('li', pick(app, s)))))),
  el('section', el('h3', tx('Another app')), el('p', tx('Look for \u201cExport\u201d or \u201cShare\u201d beside your run.'), ' ', tx('GPX, FIT, TCX, KML and GeoJSON files work, zipped or not.')), btn(tx('Choose the file'), 'upload', () => bring(app))), el('p.hint', tx('The names belong to their owners. This website has no connection with them.'))];
/** The same names in a row, for a page that has more to say than this. */
export const appNames = app => el('ul.names-row', SOURCES.map(s => el('li', el('button', { type: 'button', onclick: () => findRun(app, s.id) }, short(s)))));

// ------------------------------------------------------------------ the window
/** Opens the steps for one app, or the list of all apps. A click that is passed on opens the website at once, where it fits beside this window. */
export function findRun(app, id, click) {
  const s = source(id), from = box?.dataset.app; if (!box) {
    box = el('dialog.finder', { onclose: () => { box.remove(); box = null; if (/^#find/.test(location.hash)) history.replaceState(history.state, '', location.pathname + location.search); }, onclick: e => { if (e.target === box && !(side && !side.win.closed)) box.close(); } });      // beside another window, a click on this one only brings it to the front
    document.body.append(box); box.showModal();
  }
  const title = s ? tx('Your run from {name}', { name: short(s) }) : tx('Where is your run?'), head = el('h2', { tabIndex: -1 }, title); box.setAttribute('aria-label', title); box.dataset.app = s?.id || '';
  box.replaceChildren(el('div.finder-in', el('header', s && el('button.icon', { type: 'button', title: tx('Other apps'), 'aria-label': tx('Other apps'), onclick: () => findRun(app) }, icon('left')), head, el('button.icon', { type: 'button', 'aria-label': tx('Close'), onclick: () => box.close() }, icon('close'))), s ? guide(app, s) : all(app)));
  box.scrollTop = 0; ((!s && from && box.querySelector(`[data-id="${from}"]`)) || head).focus(); history.replaceState(history.state, '', `#find${s ? `=${s.id}` : ''}`); if (s && click) beside(click, s.id);
}
