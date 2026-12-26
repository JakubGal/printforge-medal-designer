// The ways a run file comes into the page, besides being dropped on it: the window for files, the downloads folder of the own computer,
// the installed app that the browser opens files with, and an app on the phone that shares them.
import { tx } from './lang.js';
import { looksLikeRun } from '../core/open.js';

const root = new URL('../../', import.meta.url), agent = navigator.userAgent || '', home = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
export const android = /Android/i.test(agent), iphone = /iPhone|iPad|iPod/.test(agent) || /Macintosh/.test(agent) && navigator.maxTouchPoints > 1;
/** Chrome, Edge and their relatives show the list of downloads in the window that saved the file, and it can be dragged out of there. */
export const chromium = !iphone && /Chrome\//.test(agent);
/** Whether this window is the installed app. */
export const installed = matchMedia('(display-mode: standalone)').matches;
/** A small note that the browser keeps for the next visit. */
export const note = (k, v) => { try { if (v !== undefined) localStorage.setItem('trailtile.' + k, v); return localStorage.getItem('trailtile.' + k); } catch { return null; } };

/** The window for files. Where the browser lets a page say so, it opens in the downloads folder and shows only run files. plain(): the ordinary one. An Android phone sorts files by a type that it only guesses, so there all of them stay in sight. */
export async function choose(plain, came) {
  let all; try { all = await showOpenFilePicker({ startIn: 'downloads', multiple: true, ...!android && { types: [{ description: tx('Runs'), accept: { 'application/octet-stream': ['.gpx', '.fit', '.tcx', '.kml', '.kmz', '.geojson', '.zip', '.gz'] } }] } }); }
  catch (e) { if (e.name !== 'AbortError') plain(); return; } came(await Promise.all(all.map(f => f.getFile())));
}

/**
 * On the own computer the small server (scripts/serve.mjs) looks into the downloads folder for as long as somebody waits here. ready(): it has begun.
 * came(file): a new run, never a zip file about something else. Gives back what ends it.
 */
export function watch(ready, came) {
  if (!home || !window.EventSource) return () => {};
  const line = new EventSource(new URL(`new-runs?${Math.random().toString(36).slice(2)}`, root));
  line.onmessage = async e => {
    const { id, name } = JSON.parse(e.data); if (!id) { ready(); return; }
    const r = await fetch(new URL(`new-runs/${id}`, root)).catch(() => null), file = r?.ok && new File([await r.blob()], name); if (file && await looksLikeRun(file)) came(file);
  };
  return () => line.close();
}

let ask = null;      // the question of the browser whether to install this page, kept until somebody wants it
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; });
/** Whether the installed app would take runs by itself here, and is not installed yet. */
export const installable = () => !!ask;
/** Asks, and tells whether the answer was yes. */
export async function install() { const q = ask; ask = null; await q?.prompt(); return (await q?.userChoice)?.outcome === 'accepted'; }

const SHARE = new URL('src/share/', root), BOX = 'trailtile-shared';
/** What the worker in src/share/ has laid aside. */
async function shared() {
  const box = await caches.open(BOX), all = await Promise.all((await box.keys()).map(async k => { const r = await box.match(k); return new File([await r.blob()], decodeURIComponent(r.headers.get('X-Name'))); })); await caches.delete(BOX); return all;
}
/** Begins to listen for files from outside. came(files): they are here; it gets an empty list when a phone wanted to share something and nothing arrived. */
export function listen(came) {
  const manifest = document.querySelector('link[rel=manifest]'), worker = navigator.serviceWorker, tabs = window.BroadcastChannel && new BroadcastChannel('trailtile-run');
  window.launchQueue?.setConsumer(async q => { if (!q.files?.length) return; note('opens', '1'); tabs?.postMessage('here'); came(await Promise.all(q.files.map(f => f.getFile()))); });
  if (location.hash === '#shared') { history.replaceState(null, '', location.pathname + location.search); shared().then(came, () => came([])); }
  if (worker && manifest && (installed || android)) worker.register(new URL('sw.js', SHARE)).catch(() => {}); else if (worker && !manifest) worker.getRegistration(SHARE).then(r => r?.unregister()).catch(() => {});
  return tabs;
}
