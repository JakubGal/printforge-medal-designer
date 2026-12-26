// A map that is still being made, as a piece for the wall: its frame and every part that is finished already, the rest like paper with the route drawn on it.
//   paper(d)                          from the design alone, at once; the same kind of thing that taken() in bake.js gives
//   await half(viewer, d, { px })     with everything that the 3D view has by now, or null when it still shows another piece
import { colorsOf } from '../core/design.js';
import { layoutsOf } from '../core/tiles.js';
import { cutOut } from './bake.js';
import { el } from './dom.js';
import { brief } from './grow.js';

/** Paper with a breath of the colours to come: the mean of the grounds, mostly white. */
const tone = (C, style) => { const L = (['city', 'line'].includes(style) ? ['ground', 'ground', 'road', 'roof'] : ['low', 'mid', 'high', 'peak']).map(r => parseInt((C[r] || '#888888').slice(1), 16)); return `rgb(${[16, 8, 0].map(s => Math.round(L.reduce((t, c) => t + (c >> s & 255), 0) / L.length * 0.22 + 246 * 0.78)).join()})`; };
/** Draws all tiles without their maps: { a: the same as viewer.above() gives, L: their layout }. */
function sheet(d, px) {
  const list = layoutsOf(d), L = brief(list), tiles = L.tiles || [L], box = L.full, [x0, y0, x1, y1] = box, k = px / Math.max(x1 - x0, y1 - y0), w = Math.round((x1 - x0) * k), h = Math.round((y1 - y0) * k), C = colorsOf(d), make = () => { const c = el('canvas', { width: w, height: h }); return [c, c.getContext('2d', { willReadFrequently: true })]; };
  const [colours, g] = make(), [, m] = make(), { rim } = L.levels, low = Math.max(L.levels.low, rim + 0.4), ring = (x, P) => { P.forEach((p, i) => x[i ? 'lineTo' : 'moveTo']((p[0] - x0) * k, (y1 - p[1]) * k)); x.closePath(); }, fill = (x, key, ink) => { x.fillStyle = ink; x.beginPath(); for (const t of tiles) ring(x, t[key]); x.fill(); };
  fill(g, 'outer', C.frame); fill(g, 'inner', tone(C, d.style)); if (L.tiles) { g.strokeStyle = 'rgba(22, 24, 26, .16)'; g.lineWidth = 0.9 * k; g.beginPath(); for (const t of tiles) ring(g, t.inner); g.stroke(); } fill(m, 'outer', '#f00'); fill(m, 'inner', '#ff0');
  if (d.route?.lines?.length) { g.save(); g.beginPath(); for (const t of tiles) ring(g, t.inner); g.clip(); g.strokeStyle = C.route; g.lineWidth = Math.max(1, d.routeWidth || 1.6) * k; g.lineJoin = g.lineCap = 'round'; for (const l of list[0].lay.route) { g.beginPath(); for (const [x, y] of l) g.lineTo((x - x0) * k, (y1 - y) * k); g.stroke(); } g.restore(); }
  const D = m.getImageData(0, 0, w, h).data, heights = new Float32Array(w * h); for (let i = 0; i < heights.length; i++) heights[i] = D[i * 4 + 3] < 128 ? -1 : D[i * 4 + 1] > 128 ? low : rim || low; return { a: { w, h, box, colours, heights, top: low, outer: L.outer }, L, fill };
}
export const paper = (d, px = 640) => { const { a, L } = sheet(d, px); return cutOut(a, L); };
const alike = (a, b) => a.shape === b.shape && (a.tiles?.length || 1) === (b.tiles?.length || 1) && a.full.every((v, i) => Math.abs(v - b.full[i]) < 0.6);
export async function half(viewer, d, { px = 900 } = {}) {
  const v = viewer.lay, { a, L, fill } = sheet(d, px), n = a.heights.length; if (!v || !alike(v, L)) return null; const empty = !viewer.land, now = await viewer.above({ px, lit: false }); if (now.w !== a.w || now.h !== a.h) return null;
  let off = 0; for (let i = 0; i < n; i++) if (now.heights[i] >= 0 !== a.heights[i] >= 0) off++; if (off > n * 0.015) return null;      // for a moment the frame of the design before can still stand there
  const g = now.colours.getContext('2d'); if (empty) { g.globalCompositeOperation = 'destination-out'; fill(g, 'inner', '#000'); } a.colours.getContext('2d').drawImage(now.colours, 0, 0);      // where the view has nothing yet its picture is clear, and the paper stays
  const D = g.getImageData(0, 0, a.w, a.h).data; for (let i = 0; i < n; i++) if (D[i * 4 + 3] > 128 && now.heights[i] >= 0) { a.heights[i] = now.heights[i]; if (a.heights[i] > a.top) a.top = a.heights[i]; } return cutOut(a, v);
}
