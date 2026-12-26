// "Share": the link to this map, a picture of it, and a code that opens it on a phone. Nothing is stored anywhere: the link itself holds the whole map.
import { el, svg, icon, copy, save, toast } from './dom.js';
import { tx } from './lang.js';
import { CONFIG } from '../../config.js';
import { fileName } from '../core/files.js';
import { qr } from '../core/qr.js';
import { dialog } from './pages.js';

const HOME = /^(localhost|127\.0\.0\.1|\[::1\])$/;

/** A square code for the camera of a phone, null when the address is too long for one. */
export function codeOf(address) {
  const q = qr(address); if (!q) return null; const n = q.length + 8;
  return svg('svg', { viewBox: `-4 -4 ${n} ${n}`, 'aria-hidden': 'true', 'shape-rendering': 'crispEdges' }, svg('path', { d: q.flatMap((row, y) => row.map((on, x) => on ? `M${x} ${y}h1v1h-1z` : '')).join('') }));
}

export async function shareBox(app) {
  const { store, viewer } = app, d = store.d, link = app.link(), name = d.title || tx('Map'), field = el('input', { type: 'text', readOnly: true, value: link, 'aria-label': tx('Link to this map'), onfocus: () => field.select() });
  const done = el('span', tx('Copy the link')), take = el('button.sign', { type: 'button', autofocus: true, onclick: async () => { const ok = await copy(link), say = on => { done.replaceChildren(...on ? [icon('check', 20), tx('Copied')] : [tx('Copy the link')]); take.classList.toggle('done', on); }; if (!ok) { toast(tx('The link could not be copied.'), { bad: true }); field.focus(); return; } take.style.minWidth = take.offsetWidth + 'px'; say(true); clearTimeout(wait); wait = setTimeout(say, 3000, false); } }, done); let wait;
  const pic = el('div.share-pic', { role: 'img', 'aria-label': tx('A picture of this map') }), row = (ico, title, text, onclick) => el('button', { type: 'button', onclick }, icon(ico, 22), el('span', el('b', title), el('small', text)));
  const send = navigator.share && row('out', tx('Send it'), tx('with an app on this device, such as messages or email'), async () => { try { await navigator.share({ title: name, text: tx('{title}, a 3D map', { title: name }), url: link }); } catch (e) { if (e.name !== 'AbortError') toast(tx('That did not work. Copy the link instead.')); } });
  const code = !HOME.test(location.hostname) && codeOf(link);
  const box = dialog(tx('Show it to someone'), el('div.share', pic, el('div.share-in', el('p', tx('The link opens exactly this map. Whoever gets it can turn it in 3D, change it or print it.')), el('div.share-link', field, take),
    d.trim > 0 && d.route && el('p.hint', tx('The start and finish that you hide are not in the link.')))), el('div.share-ways', send, row('camera', tx('Save a picture'), tx('the 3D view as it is now'), async () => save(await viewer.picture(2400, 1800), fileName(d, 'png'))),
    row('sofa', tx('A picture in a room'), tx('on a wall or a desk, to save there'), () => { box.close(); app.see('home'); }), row('plug', tx('Use with Claude'), tx('ask Claude to change this map'), () => { box.close(); app.claude(); })),
  code && el('div.scan', code, el('p', el('b', tx('Open it on your phone')), el('br'), tx('Point the camera of the phone here.'))), !CONFIG.site && HOME.test(location.hostname) && el('p.hint', tx('This page runs on your own computer, so the link works only here until the site is online.')));
  try { const k = 2, w = pic.clientWidth || 360, h = pic.clientHeight || 270, b = await viewer.picture(Math.round(w * k), Math.round(h * k), 'start', 'image/webp'), u = URL.createObjectURL(b); pic.style.backgroundImage = `url("${u}")`; box.addEventListener('close', () => URL.revokeObjectURL(u)); } catch { pic.remove(); }
}
