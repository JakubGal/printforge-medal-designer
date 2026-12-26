// "Bring your run": opens the website of a running app beside this one, shows where to click there, and takes the run at the end, by itself wherever a browser allows that.
import { el, svg, icon, toast, touch } from './dom.js';
import { tx, said, lang } from './lang.js';
import { LISTS, listOf, stravaRun, stravaFile } from './addresses.js';
import { SOURCES, source } from './sources.js';
import { hold, saved } from './where.js';
import { android, iphone, chromium, installed, installable, install, note, choose, watch, listen } from './bring.js';
import { allRuns } from '../core/open.js';
import { qr } from '../core/qr.js';
import { CONFIG } from '../../config.js';

const WIDE = 408;      // the width of this window on a computer; the same number stands in style.css
let box = null, side = null;      // this window, and the other website: {id, win}
let stop = null, alone = false;      // what ends the waiting, and whether a run has come without a click here

// ------------------------------------------------------------------ the other website
/** On a computer the website opens in a window beside this one, so that the steps stay in sight. Where there is no room for that, and for everybody who asks for a tab, the link does what links do. True when the window is there. */
function beside(e, id) {
  if (touch || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  if (side?.id === id && !side.win.closed) { e.preventDefault(); side.win.focus(); return true; }      // it is only hidden behind this one
  const s = screen, L = s.availLeft ?? 0, T = s.availTop ?? 0, from = Math.max(L, screenX) + WIDE + 12, room = L + s.availWidth - from, before = screenX - L; if (Math.max(room, before) < 780) return;
  const w = Math.min(1500, room >= 780 ? room : before), win = window.open(listOf(id, { lang }), 'trailtile-runs', `popup,width=${w - 16},height=${s.availHeight - 70},left=${room >= 780 ? from : screenX - w},top=${T}`); if (!win) return;      // refused: then the link opens a tab
  e.preventDefault(); side = { id, win }; win.focus(); return true;
}
/** The run is here: the other website is not needed any more. */
export function found() { try { side?.win.close(); } catch { /* it was closed already */ } side = null; stop?.(); stop = null; const by = box && !alone && box.dataset.app; box?.close(); if (by) offer(source(by)); }

// ------------------------------------------------------------------ files
/** The runs in these files, each only once, with a word about everything that is no run. which: asks about a zip file with many runs. */
export async function readRuns(app, files, which) {
  const { runs, wrong, twice } = await allRuns(files.slice(0, 20), which), [[name, why] = []] = wrong, indoor = /no GPS track/.test(why), help = document.querySelector('dialog.finder') ? {} : indoor ? { action: tx('Draw a route'), onaction: () => app.openMap('draw', { fresh: document.body.dataset.screen !== 'edit' }) } : { action: tx('Help'), onaction: () => findRun(app) };      // behind an open window nothing can be clicked
  if (wrong.length) toast(wrong.length > 1 ? tx('{n} of {m} files hold no run: {names}', { n: wrong.length, m: files.length, names: wrong.map(q => q[0]).join(', ') }) : files.length > 1 ? `${name}: ${said(why)}` : said(why), { bad: true, ...help });
  if (twice.length && runs.length) toast(twice.length > 1 ? tx('{n} files hold a run that is here already. Every run counts once.', { n: twice.length }) : tx('{name} is the same run once more. It counts once.', { name: twice[0] }));
  if (files.length > 20) toast(tx('Only the first 20 files were read.')); return runs;
}
/** Called once at the start. It listens for runs from outside (files that the browser opens with the installed app, or that a phone shares with it) and lets the window for files begin in the downloads folder. */
export function arrivals(app) {
  const plain = app.chooseFile; app.chooseFile = () => choose(plain, app.openFiles);
  const tabs = listen(files => { if (!files.length) { toast(tx('The file did not arrive. Save it on your phone and choose it here.'), { bad: true }); return; } alone = true; app.openFiles(files).finally(() => { alone = false; }); });
  if (tabs) tabs.onmessage = () => { alone = true; found(); alone = false; };      // the run opened in another window
  (window.requestIdleCallback || setTimeout)(dress);
}
let dressed = false; const dress = () => { if (dressed) return; dressed = true; document.head.append(el('link', { rel: 'stylesheet', href: new URL('findrun.css', import.meta.url).href })); };

// ------------------------------------------------------------------ the steps
const site = id => new URL(LISTS[id]).hostname.replace(/^www\./, ''), hint = t => t && el('p.hint', t), step = (title, ...more) => el('li', el('b', title), more), shown = ([text, picture, more]) => step(text, picture?.(), hint(more));
const btn = (text, ico, f) => el('button.btn', { type: 'button', onclick: f }, icon(ico, 20), el('span', text));
const drawIt = app => btn(tx('Draw a route'), 'draw', () => { box.close(); app.openMap('draw', { fresh: document.body.dataset.screen !== 'edit' }); });

/** One yellow button at a time: the next thing to do here. What is behind somebody gets a tick, and who comes back from the other website only has to press Enter. */
function order(...acts) {
  const turn = n => acts.forEach((b, i) => b.classList.toggle('later', i !== n)); turn(0);
  return after => {
    const next = acts[acts.indexOf(after) + 1]; if (!next) return; turn(acts.indexOf(next)); for (let li = after.closest('li'); li; li = li.previousElementSibling) li.classList.add('done');
    addEventListener('focus', () => next.focus({ preventScroll: true }), { once: true }); if (touch) next.closest('li').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
}
const go = (s, then) => el('a.sign.go', { href: touch ? `src/ui/go.html#${s.id}-${lang}` : listOf(s.id, { lang }), target: '_blank', rel: 'noopener', onclick: e => { beside(e, s.id); then?.(); } }, el('span', tx('Open {site}', { site: site(s.id) })), icon('out', 20));

/** A sheet of paper on its way to the map. */
const trip = () => svg('svg', { viewBox: '0 0 320 46', class: 'trip', 'aria-hidden': 'true' }, svg('path', { d: 'M34 24C80 4 112 42 158 24S230 8 266 22', class: 'way' }), svg('path', { d: 'M317 23 306 42H284L273 23 284 4H306Z', class: 'end' }), svg('path', { d: 'M277 17H313L316 23 313 29H277L274 23Z', class: 'band' }), svg('g', { class: 'sheet' }, svg('path', { d: 'M4 5H19L27 13V41H4Z' }), svg('path', { d: 'M9 31c4-9 7 3 12-8', class: 'line' })));
/** The last step: the place where the run arrives. Either it comes by itself, or one large button takes it. phone: the file comes out of an app, which asks where it should go. */
function catcher(app, s, phone) {
  const by = touch && phone ? iphone ? tx('In the list that opens, choose \u201cSave to Files\u201d. Then choose files here, not photos, and there the newest one.') : installed ? tx('When the app asks where the file should go, choose {name}. Then the run opens here at once.', { name: CONFIG.name }) : s.place || tx('If the app asks where the file should go, take a place that you find again, such as Downloads or Drive. The newest file comes first.')
    : touch ? iphone ? tx('Your iPhone keeps it in the app Files, in the folder Downloads. Choose files, not photos, and there the newest one.') : tx('Your phone keeps it in the folder Downloads. The newest file comes first.') : `${s?.file ? tx('It is the newest one in your downloads folder, for example {name}.', { name: s.file }) : tx('It is the newest one in your downloads folder.')} ${chromium ? tx('You can also drag it here from the list of downloads at the top right.') : ''}`;
  const title = el('b'), pick = () => app.chooseFile(), take = el('button.sign', { type: 'button', onclick: pick }, tx('Choose the file')), li = el('li.catch', { 'aria-live': 'polite' }, title,
    el('div.self', trip(), el('p', tx('As soon as the file is saved, it opens here by itself.')), el('button.link', { type: 'button', onclick: pick }, tx('Choose it myself'))),
    el('div.hand', el('div.bring', take, !touch && el('small', tx('or drop it here'))), hint([s?.end, by].filter(Boolean).join(' '))));
  const show = self => { li.classList.toggle('waits', self); title.textContent = self ? tx('Your run opens here') : !s ? tx('Do you have the file already?') : touch ? tx('Save the file, then come back here') : tx('Bring the file here'); };
  show(!!s && !touch && !s.late && note('opens') === '1'); stop?.(); stop = s?.late ? null : watch(() => show(!!s), async file => { alone = true; try { await app.openFiles([file]); } finally { alone = false; } });
  return { li, take };
}

/** From the link of a run on Strava straight to its file: one press where the browser lets a page read what was copied, else the field appears. */
function byLink(then, look = '') {
  let ready = ''; const word = el('span', tx('Paste the link and get the file')), say = el('small', { role: 'status' }), field = el('input', { type: 'text', id: 'strava-address', hidden: true, inputMode: 'url', autocomplete: 'off', autocapitalize: 'off', spellcheck: false, placeholder: 'strava.com/activities/\u2026', 'aria-label': tx('Link of your run on Strava'), oninput: () => { say.textContent = ''; }, onkeydown: e => { if (e.key === 'Enter') act.click(); } });
  const fetchIt = n => { const win = window.open(touch ? `src/ui/go.html#strava-${n}-${lang}` : stravaFile(n), '_blank'); ready = win ? '' : n; if (win) { say.textContent = ''; then(); } else { word.textContent = tx('Get the file'); say.textContent = tx('That is your run. Press once more to get its file.'); } };      // some phones open a page only right after a press
  const act = el('button.sign', { class: look, type: 'button', onclick: async () => {
    if (ready) { fetchIt(ready); return; } let t = field.value; if (field.hidden) try { t = await navigator.clipboard.readText(); } catch { t = ''; }
    const n = stravaRun(t); if (n) { fetchIt(n); return; }
    field.hidden = false; word.textContent = tx('Get the file'); say.textContent = /app\.link/.test(t) ? tx('This link comes from the app. Copy the one from the website.') : t.trim() ? tx('What you have copied is not the link of a run on Strava.') : tx('Paste the link into the field first.'); field.focus();
  } }, word); return { act, box: el('div.paste', field, act, say) };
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
    strava && (touch ? tip(tx('Without copying'), [desktop, ' ', tx('Then open your run and tap the three dots and \u201cExport GPX\u201d.')]) : tip(tx('You have the link of your run'), '', byLink(() => {}, 'later').box)), s.tip && tip(...s.tip()),
    s.synced && tip(tx('The menu is not there'), tx('Does the app send your runs to Strava? Then Strava has the file too.'), btn(tx('Steps for Strava'), 'route', () => findRun(app, 'strava'))),
    tip(tx('There is no file'), tx('Draw your route. The line follows real paths.'), drawIt(app)), canSet(s) && tip(tx('Without the last step'), android ? tx('Your app can send the run straight here.') : tx('Your browser can open every new run here by itself.'), btn(tx('Show me how'), 'plug', () => shorter()))));
}

function guide(app, s, click) {
  if (s.ways) return s.ways.map(([title, text, act]) => el('section.way', el('h3', title), el('p', text), act === 'draw' ? drawIt(app) : act === 'site' && go(s)));
  const phone = !!s.app && (touch || !s.web), copied = touch && s.id === 'strava', end = catcher(app, s, phone); let next = () => {}; const open = !phone && go(s, () => next(open)), link = copied && byLink(() => next(link.act));
  next = order(...[open, link?.act, end.take].filter(Boolean)); const first = !phone && step(s.list ? tx('Log in and open your runs') : tx('Log in'), open, hint(s.first));
  const steps = copied ? [first, step(tx('Hold the name of your run and copy its link'), hold(android ? tx('Copy link address') : tx('Copy link')), hint(tx('Or open the run and copy the address of the page.'))), step(tx('Come back here'), link.box), end.li]
    : [first, (phone ? s.app : s.web).map(shown), phone && !touch && step(tx('Send the file to this computer'), hint([s.send || tx('By email, for example.'), s.place].filter(Boolean).join(' '))), end.li];
  const list = el('ol.steps', steps); if (click && open && beside(click, s.id)) next(open);
  return [s.intro && el('p', s.intro), phone && !touch && elsewhere(s), list, trouble(app, s, phone)];
}

// ------------------------------------------------------------------ the list
const short = s => s.watch || s.name, pick = (app, s) => el('button.btn', { type: 'button', 'data-id': s.id, onclick: () => findRun(app, s.id) }, short(s));
function all(app) {
  const end = catcher(app); end.take.classList.add('later'); return [...[[tx('Apps'), s => !s.watch], [tx('Watches'), s => s.watch]].map(([title, mine]) => el('section', el('h3', title), el('ul.apps', SOURCES.filter(mine).map(s => el('li', pick(app, s)))))),
    el('p', tx('Does your watch send its runs to Strava? Then Strava is the quickest way.')), el('p', tx('Another app? Look for \u201cExport\u201d or \u201cShare\u201d beside your run.'), ' ', tx('GPX, FIT, TCX, KML and GeoJSON files work, zipped or not.')), el('p.hint', tx('The names belong to their owners. This website has no connection with them.')), el('ul.have', end.li)];
}
/** The same names in a row, for a page that has more to say than this. */
export const appNames = app => el('ul.names-row', SOURCES.map(s => el('li', el('button', { type: 'button', onclick: () => findRun(app, s.id) }, short(s)))));

// ------------------------------------------------------------------ the window
/** Opens the steps for one app, or the list of all apps. A click that is passed on opens the website at once, where it fits beside this window. */
export function findRun(app, id, click) {
  dress(); const s = source(id), from = box?.dataset.app; if (!box) {
    box = el('dialog.finder', { onclose: () => { stop?.(); stop = null; box.remove(); box = null; if (/^#find/.test(location.hash)) history.replaceState(history.state, '', location.pathname + location.search); }, onclick: e => { if (e.target === box && !(side && !side.win.closed)) box.close(); } });      // beside another window, a click on this one only brings it to the front
    document.body.append(box); box.showModal();
  }
  const title = s ? tx('Your run from {name}', { name: short(s) }) : tx('Bring your run'), head = el('h2', { tabIndex: -1 }, title); box.setAttribute('aria-label', title); box.dataset.app = s?.id || '';
  box.replaceChildren(el('div.finder-in', el('header', s && el('button.icon', { type: 'button', title: tx('Other apps'), 'aria-label': tx('Other apps'), onclick: () => findRun(app) }, icon('left')), head, el('button.icon', { type: 'button', 'aria-label': tx('Close'), onclick: () => box.close() }, icon('close'))), s ? guide(app, s, click) : all(app)));
  box.scrollTop = 0; ((!s && from && box.querySelector(`[data-id="${from}"]`)) || head).focus(); history.replaceState(history.state, '', `#find${s ? `=${s.id}` : ''}`);
}

// ------------------------------------------------------------------ next time without the last step
/** Whether runs from s could come in by themselves here once this website is installed. A phone does that only for a run that an app sends. */
const canSet = s => note('opens') !== '1' && (installable() && (!touch || android && !!s.app) || installed && !touch && !!window.launchQueue);
/** Says so once, after a run that somebody had to choose by hand, and never again. */
function offer(s) { if (!canSet(s) || note('offer')) return; note('offer', '1'); setTimeout(() => toast(tx('Next time the run can open here by itself.'), { action: tx('Show me how'), onaction: () => shorter(), ms: 15000 }), 4000); }
/** How the browser learns to open run files here. */
function shorter() {
  box?.close(); const name = CONFIG.name, put = el('button.sign', { type: 'button', onclick: async () => { if (await install()) first.classList.add('done'); } }, tx('Install')), first = el('li', { class: installed ? 'done' : '' }, el('b', tx('Install {name}', { name })), el('span', tx('It gets a window and an icon of its own and opens run files (GPX, FIT and TCX).')), !installed && put);
  const steps = android ? [first, step(tx('Send the run from your app'), el('span', tx('When the app asks where the file should go, choose {name}.', { name })))]
    : [first, step(tx('Export a run as always'), el('span', tx('Click the file in the list of downloads with the right mouse button and choose \u201cAlways open files of this type\u201d.')), saved(tx('Always open files of this type'))), step(tx('Allow it once'), el('span', tx('The browser asks whether {name} may open the file. Tick the box, so that it does not ask again.', { name })))];
  const d = el('dialog.box.shorter', { 'aria-label': tx('Runs that open by themselves'), onclose: () => d.remove(), onclick: e => { if (e.target === d) d.close(); } }, el('div.box-in', el('header', el('h2', { tabIndex: -1, autofocus: true }, tx('Runs that open by themselves')), el('button.icon', { type: 'button', 'aria-label': tx('Close'), onclick: () => d.close() }, icon('close'))), el('p', android ? tx('Then your running app sends the run straight here.') : tx('Then the click on \u201cExport\u201d in your running app is the last one.')), el('ol.steps', steps), el('p.hint', tx('To undo it, remove the app like any other.')))); document.body.append(d); d.showModal();
}
