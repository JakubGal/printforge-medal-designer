// Does anything on the page of the basket lie over a text, stick out of its box or get cut off? Only a browser knows, so this is not part of all.mjs: start scripts/serve.mjs, open the site
// with an empty basket and type into the console of the browser:  await (await import('/test/basketpage.js')).sizes()
// It puts maps into the basket, looks at them in windows of all usual sizes and takes them out again. An empty list of faults is good.
import { basket, rateOf } from '../src/ui/basket.js';
import { piece, freeze, packBasket } from '../src/core/basket.js';
import { unpack } from '../src/core/design.js';
import { EXAMPLES } from '../src/ui/examples.js';

const WINDOWS = [[1280, 720], [1366, 768], [1440, 900], [1920, 1080], [1024, 768], [1181, 800], [861, 700], [768, 1024], [390, 844], [360, 640], [320, 568]], NEAR = 1.5, nap = ms => new Promise(ok => setTimeout(ok, ms));
const crosses = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > NEAR && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > NEAR;
const within = (a, b) => a.left > b.left - NEAR && a.right < b.right + NEAR && a.top > b.top - NEAR && a.bottom < b.bottom + NEAR;
const shows = e => e.getClientRects().length > 0 && !e.closest('.sr');
/** The lines of a text. A line counts as high as its letters: the rows of a heading may touch. */
const lines = n => { const r = n.ownerDocument.createRange(); r.selectNodeContents(n); return [...r.getClientRects()].filter(b => b.width > 1).map(b => ({ left: b.left, right: b.right, top: b.top + b.height * 0.22, bottom: b.bottom - b.height * 0.22 })); };
/** Every text and every control in a box: {what, of: its element, boxes()} */
function parts(root) {
  const out = [], walk = root.ownerDocument.createTreeWalker(root, 4); for (let n; (n = walk.nextNode());) if (n.data.trim() && shows(n.parentElement) && !n.parentElement.closest('svg')) { const t = n; out.push({ what: t.data.trim().slice(0, 32), of: t.parentElement, boxes: () => lines(t) }); }
  for (const e of root.querySelectorAll('button, input, a, .bk-dots i')) if (shows(e)) out.push({ what: (e.getAttribute('aria-label') || e.title || e.textContent).slice(0, 32), of: e, boxes: () => [e.getBoundingClientRect()] }); return out;
}
/** What is wrong on the open page of the basket, one sentence for each fault. */
export function faults(doc = document) {
  const box = doc.querySelector('dialog.bk'), scroll = box.querySelector('.bk-scroll'), out = new Set(), all = s => [...box.querySelectorAll(s)].filter(shows), rect = e => e.getBoundingClientRect(), name = e => e.className.split(' ')[0] + (e.querySelector('h3') ? ' ' + e.querySelector('h3').textContent.slice(0, 18) : '');
  if (doc.documentElement.scrollWidth > doc.defaultView.innerWidth || scroll.scrollWidth > scroll.clientWidth) out.add('the page is wider than the window'); if (!all('.bk-card').length) out.add('there is no card');
  const blocks = all('.bk-card, .bk-side, .bk-more, .bk-wall, .bk-rest'); blocks.forEach((a, i) => { for (const b of blocks.slice(i + 1)) if (crosses(rect(a), rect(b))) out.add(`${name(a)} lies over ${name(b)}`); });
  for (const root of [...blocks, ...all('.bk-bar, .bk-short')]) {
    const list = parts(root), place = root.querySelector('.bk-show'); if (place) for (const e of root.querySelectorAll('.bk-pic, .bk-pic > *')) if (!within(rect(e), rect(place))) out.add(`${name(root)}: the picture is larger than its place`); const img = root.querySelector('.bk-pic img'); if (img?.naturalWidth && doc.defaultView.getComputedStyle(img).objectFit === 'cover' && Math.abs(img.clientWidth / img.clientHeight / (img.naturalWidth / img.naturalHeight) - 1) > 0.02) out.add(`${name(root)}: the picture is cut`);
    const seen = list.map(p => ({ ...p, now: p.boxes(), body: p.of.closest('.bk-body') })); seen.forEach((a, i) => {
      for (const b of a.now) { if (a.body && crosses(b, rect(place))) out.add(`${name(root)}: the picture lies over "${a.what}"`); if (!within(b, rect(root)) && !a.of.closest('.bk-strip')) out.add(`${name(root)}: "${a.what}" sticks out`); }
      for (const o of seen.slice(i + 1)) if (!a.of.contains(o.of) && !o.of.contains(a.of) && !a.of.closest('.bk-wait') === !o.of.closest('.bk-wait') && a.now.some(x => o.now.some(y => crosses(x, y)))) out.add(`${name(root)}: "${a.what}" lies over "${o.what}"`);
    });
    // and what the eye sees there: a text whose left end belongs to something else is covered, whatever covers it
    const area = root.closest('.bk-scroll') ? rect(scroll) : rect(box); for (const p of list) { if (root.closest('.bk-scroll')) p.of.scrollIntoView({ block: 'center', behavior: 'instant' }); for (const b of p.boxes()) for (const x of [b.left + 2, (b.left + b.right) / 2, b.right - 2]) { const y = (b.top + b.bottom) / 2; if (y < area.top || y > area.bottom) continue; const hit = doc.elementFromPoint(x, y); if (!hit || !p.of.contains(hit) && !hit.contains(p.of)) out.add(`${name(root)}: "${p.what}" is covered by ${hit ? hit.className || hit.localName : 'nothing'}`); } }
  }
  for (const e of all('*')) if (!e.closest('.bk-strip, .bk-show, svg') && e !== scroll && doc.defaultView.getComputedStyle(e).overflowX !== 'visible' && e.scrollWidth > e.clientWidth + 1) out.add(`"${String(e.textContent || e.value || e.className || e.localName).slice(0, 32)}" is cut off`);
  scroll.scrollTop = 0; return [...out];
}

const costs = (price, hours, n) => ({ facts: { price, hours, grams: 400, most: 5, rate: rateOf(), colours: ['#a7b89c', '#d5d7d8', '#dcc79a', '#ffffff', '#8aa6bd', '#33373b', '#b15533', '#e8dbb7', '#93a68a', '#10305c'].slice(0, n) } });
const map = (id, change = () => {}, more = {}) => { const d = unpack(EXAMPLES.find(e => e.id === id).design); change(d); return piece({ d: freeze(d), at: Date.now(), ...more }); };
/** What somebody could put in: a large round map with a long message, names without an end, many of one, a resin building, an ordinary one, and a picture of three tiles. Two of them have no price yet. */
export const maps = () => [
  map('snowdon', d => { d.size = 310; d.title = 'Oravská Lesná'; d.message = 'Milému bratovi k sedemdesiatke\nvšetko najlepšie a veľa zdravia\nželá celá rodina z dolného konca\nOravská Lesná 20. januára 2027'; }, costs(138, 75, 6)),
  map('praha', () => {}, { n: 99, name: 'Najkrajší výlet na Hviezdoslavovu vyhliadku s celou rodinou', ...costs(1293, 188, 10) }),
  map('dom', d => { d.detail = 'resin'; }, { name: 'Donaudampfschifffahrtsgesellschaftskapitänswitwenrentenamtshaus', n: 12 }),
  map('tatry', () => {}, costs(66, 1, 5)), map('manhattan', d => { d.message = 'For Dad'; }, { n: 2 }), map('krumlov', d => { d.tiles = [[0, 0], [-1, 1], [1, 0]]; }, costs(204, 89, 7)),
];
/** Looks at one, two and all six maps, one after the other, and at a basket that somebody has sent. pictures: wait until they are there. Gives back {looked: how many views, faults: [view: fault]}. */
export async function sizes({ windows = WINDOWS, langs = ['sk', 'en'], pictures = false } = {}) {
  if (basket.list().length) throw new Error('This fills the basket, so it has to be empty.');
  const m = maps(), sets = { one: [m[0]], 'an ordinary one': [m[3]], two: [m[0], m[1]], six: m, sent: [m[0]], 'two sent': [m[2], m[0]] }, out = [], tongue = localStorage.getItem('trailtile.lang'); let looked = 0;
  for (const lang of langs) for (const [title, list] of Object.entries(sets)) {
    const sent = title.endsWith('sent'), f = document.createElement('iframe'); if (!sent) basket.put(list); f.style.cssText = 'position: fixed; left: 0; top: 0; z-index: 9; border: 0; background: #fff'; f.width = 1366; f.height = 768; f.src = `/?lang=${lang}#basket${sent ? '=' + packBasket(list) : ''}`; document.body.append(f);
    try {
      const doc = () => f.contentDocument, cards = () => doc()?.querySelectorAll('.bk-card').length || 0; for (let i = 0; cards() < list.length && i < 200; i++) await nap(100); if (!pictures && f.contentWindow.trailtile) f.contentWindow.trailtile.state.busy = true; await doc().fonts.ready;
      if (pictures) for (let i = 0; doc().querySelectorAll('.bk-pic img').length < list.length && i < 1200; i++) await nap(250);
      for (const [w, h] of windows) {
        f.width = w; f.height = h; await nap(120); const view = `${lang}, ${title}, ${w} x ${h}`; looked++; out.push(...faults(doc()).map(t => `${view}: ${t}`));
        const pen = doc().querySelector('.bk-name .icon'); if (pen) { pen.click(); await nap(40); looked++; out.push(...faults(doc()).map(t => `${view}, new name: ${t}`)); const i = doc().querySelector('.bk-name input'); i?.dispatchEvent(new (f.contentWindow.KeyboardEvent)('keydown', { key: 'Escape', bubbles: true, cancelable: true })); }
      }
    } finally { f.remove(); if (!sent) for (const p of list) basket.drop(p.id); }
  }
  if (tongue) localStorage.setItem('trailtile.lang', tongue); else localStorage.removeItem('trailtile.lang'); return { looked, faults: out };
}
