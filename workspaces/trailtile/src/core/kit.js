// The files of a resin map, all in one ZIP: the map for a resin printer, cut into pieces that fit its plate, and the frame,
// the signs and the coloured parts for an ordinary printer. A plan shows where every part goes.
import { DETAIL, GLUED, RESIN_PRINTERS, ROLES } from './design.js';
import { painted, paintNote } from './handmade.js';
import { join, toStl, to3mf } from './print.js';
import { onBed, fitTest, TRY } from './inlays.js';
import { cutBack } from './back.js';
import { colourPlan } from './picture.js';
import { tiles, busiest } from './estimate.js';
import { lying } from './printers.js';
import { bounds } from './layout.js';
import { modelCredits } from './files.js';
import { zipSync, strToU8 } from '../../vendor/fflate.js';

/** The seam between two pieces of the map, in mm. */
const SEAM = 0.06;

/** Where to cut: near the even places, but where the fewest houses are in the way. spans: [from, to] of every house in this direction; most: the room on the plate. */
export function cutLines(n, lo, hi, most, spans) {
  const out = [lo]; for (let k = 1; k < n; k++) {
    const even = lo + (hi - lo) * k / n, slack = Math.max(0, Math.min(8, (most - (hi - lo) / n) / 2)); let best = even, least = Infinity;
    for (let d = 0; d <= slack; d += 0.2) for (const s of d ? [d, -d] : [0]) { const at = even + s; let c = d * 0.4; for (const [a, b] of spans) if (a < at && b > at) c++; if (c < least) { least = c; best = at; } } out.push(best);
  } out.push(hi); return out;
}

/** Which closed shell every corner of a mesh belongs to, and the box around each: {of, n, box: Float32Array of x0, y0, x1, y1}. */
export function shellsOf({ pos, tri }) {
  const n = pos.length / 3, up = new Int32Array(n); for (let i = 0; i < n; i++) up[i] = i; const top = i => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
  for (let i = 0; i < tri.length; i += 3) { const a = top(tri[i]), b = top(tri[i + 1]); if (a !== b) up[b] = a; const c = top(tri[i + 2]), d = top(a); if (c !== d) up[c] = d; }
  const of = new Int32Array(n), id = new Map(); for (let i = 0; i < n; i++) { const t = top(i); let k = id.get(t); if (k === undefined) id.set(t, k = id.size); of[i] = k; }
  const box = new Float32Array(id.size * 4); for (let k = 0; k < id.size; k++) { box[k * 4] = box[k * 4 + 1] = Infinity; box[k * 4 + 2] = box[k * 4 + 3] = -Infinity; }
  for (let i = 0; i < n; i++) { const k = of[i] * 4, x = pos[i * 3], y = pos[i * 3 + 1]; if (x < box[k]) box[k] = x; if (y < box[k + 1]) box[k + 1] = y; if (x > box[k + 2]) box[k + 2] = x; if (y > box[k + 3]) box[k + 3] = y; } return { of, n: id.size, box };
}
/** The triangles of a mesh for which `want` says yes, as a mesh of their own. */
function pick({ pos, tri }, want) {
  const at = new Int32Array(pos.length / 3).fill(-1), t = [], p = []; for (let i = 0; i < tri.length; i += 3) if (want(tri[i])) for (let k = 0; k < 3; k++) { const v = tri[i + k]; if (at[v] < 0) { at[v] = p.length / 3; p.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); } t.push(at[v]); }
  return { pos: Float32Array.from(p), tri: Uint32Array.from(t) };
}

/** Cuts closed meshes along straight lines: [[mesh, ...] for every piece], row by row from the top left. Shells that no line crosses are only sorted. */
export function cutUp(K, meshes, xs, ys) {
  const C = xs.length - 1, R = ys.length - 1, out = Array.from({ length: C * R }, () => []), h = SEAM / 2; if (C * R === 1) { out[0].push(...meshes); return out; }
  const place = (l, a, b) => { let i = 0; while (i < l.length - 2 && a >= l[i + 1] + h) i++; return b <= (i < l.length - 2 ? l[i + 1] - h : Infinity) ? i : -1; };
  for (const m of meshes) {
    const { of, n, box } = shellsOf(m), cell = new Int32Array(n); for (let k = 0; k < n; k++) { const i = place(xs, box[k * 4], box[k * 4 + 2]), j = place(ys, box[k * 4 + 1], box[k * 4 + 3]); cell[k] = i < 0 || j < 0 ? -1 : (R - 1 - j) * C + i; }
    for (let q = 0; q < C * R; q++) { const e = pick(m, v => cell[of[v]] === q); if (e.tri.length) out[q].push(e); }
    const split = []; for (let k = 0; k < n; k++) if (cell[k] < 0) split.push(k); if (!split.length) continue; const mine = new Map(split.map(k => [k, []])); for (let i = 0; i < m.tri.length; i += 3) mine.get(of[m.tri[i]])?.push(i);
    for (const [k, list] of mine) {
      const at = new Map(), p = [], t = []; for (const i of list) for (let q = 0; q < 3; q++) { const v = m.tri[i + q]; let w = at.get(v); if (w === undefined) { at.set(v, w = p.length / 3); p.push(m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]); } t.push(w); }
      K.sync(() => {
        const s = K.solid(Float32Array.from(p), Uint32Array.from(t)); for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) {
          if (box[k * 4] > xs[i + 1] || box[k * 4 + 2] < xs[i] || box[k * 4 + 1] > ys[j + 1] || box[k * 4 + 3] < ys[j]) continue; let q = s;
          if (i) q = q.trimByPlane([1, 0, 0], xs[i] + h); if (i < C - 1) q = q.trimByPlane([-1, 0, 0], -(xs[i + 1] - h)); if (j) q = q.trimByPlane([0, 1, 0], ys[j] + h); if (j < R - 1) q = q.trimByPlane([0, -1, 0], -(ys[j + 1] - h)); if (!q.isEmpty() && q.volume() > 0.003) out[(R - 1 - j) * C + i].push(K.mesh(q));
        }
      });
    }
  } return out;
}

/** Turns, shifts and lowers a mesh so that it lies in the middle of its plate, on z = 0. */
function lay(m, from, turn) { const p = m.pos, q = new Float32Array(p.length); for (let i = 0; i < p.length; i += 3) { q[i] = turn ? -p[i + 1] : p[i]; q[i + 1] = turn ? p[i] : p[i + 1]; q[i + 2] = Math.max(0, p[i + 2] - from); } let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (let i = 0; i < q.length; i += 3) { a = Math.min(a, q[i]); c = Math.max(c, q[i]); b = Math.min(b, q[i + 1]); d = Math.max(d, q[i + 1]); } for (let i = 0; i < q.length; i += 3) { q[i] -= (a + c) / 2; q[i + 1] -= (b + d) / 2; } return { pos: q, tri: m.tri, size: [c - a, d - b] }; }

/** The pieces of the resin map: [{name: 'A1', at: [column, row], pos, tri, size: [w, h]}], ready for the printer, and the lines they were cut along. The pieces of a tile have other names than the tiles: a1. */
export function mapPieces(K, design, b) {
  const plate = RESIN_PRINTERS[design.resin.printer]?.plate, [x0, y0, x1, y1] = b.lay.box, [C, R] = tiles(x1 - x0, y1 - y0, plate), houses = b.resin.body.find(m => m.kind === 'houses'), spans = [[], []];
  if (houses && C * R > 1) { const { n, box } = shellsOf(houses); for (let k = 0; k < n; k++) { spans[0].push([box[k * 4], box[k * 4 + 2]]); spans[1].push([box[k * 4 + 1], box[k * 4 + 3]]); } }
  const [w, h] = plate || [Infinity, Infinity], turn = !!plate && ((x1 - x0) / C > w || (y1 - y0) / R > h), xs = cutLines(C, x0, x1, turn ? h : w, spans[0]), ys = cutLines(R, y0, y1, turn ? w : h, spans[1]);
  return { xs, ys, list: cutUp(K, b.resin.body, xs, ys).map((l, i) => ({ name: String.fromCharCode((b.lay.tile ? 97 : 65) + Math.floor(i / C)) + (i % C + 1), at: [i % C, Math.floor(i / C)], ...lay(join(l), b.resin.from, turn) })).filter(p => p.tri.length) };
}

/** The frame with its text and flag: one closed mesh for each colour. */
function frameParts(K, design, b, plan) {
  const { lay: L, lv, frame, back } = b, by = new Map(); if (L.style === 'none') return []; return K.sync(() => {
    const add = (role, m) => { const s = plan.at[role]; if (!by.has(s.slot)) by.set(s.slot, { s, l: [], roles: new Set() }); const g = by.get(s.slot); g.l.push(K.mesh(m)); g.roles.add(role); }, prism = (rs, a, c) => K.section(rs).extrude(c - a).translate([0, 0, a]);
    for (const p of frame.prisms) add(p.role, p.plate ? cutBack(K, { ...L, back: design.back }, lv, prism(p.rings, 0, p.to), back) : prism(p.rings, lv.rim, p.to));
    return [...by.values()].sort((p, q) => p.s.slot - q.s.slot).map(({ s, l, roles }) => { const e = join(l); for (let i = 2; i < e.pos.length; i += 3) if (Math.abs(e.pos[i]) < 0.02) e.pos[i] = 0; return { role: [...roles][0], color: s.color, filament: s.name, ...e }; });
  });
}
/** A 3MF with only the colours that its own parts need. */
const file = (parts, title, layer, { tx, filament }, lie) => { const seen = []; for (const p of parts) if (!seen.some(g => g.color === p.color)) seen.push({ color: p.color, name: filament(p.filament), slot: seen.length + 1 }); return to3mf(parts.map(p => ({ ...p, name: p.name || tx(ROLES[p.role]), filament: filament(p.filament), slot: seen.find(g => g.color === p.color).slot })), { groups: seen }, { title, layer, ...lie }); };

/** The plan of the parts as a drawing (SVG): every coloured part with its number, and the lines along which the map is cut. */
function planOf(b, plan, pieces, title) {
  const L = b.lay, [x0, y0, x1, y1] = L.full, k = 4, W = x1 - x0 + 8, H = y1 - y0 + 8, X = x => ((x - x0 + 4) * k).toFixed(1), Y = y => ((y1 - y + 4) * k).toFixed(1), path = rs => rs.map(r => 'M' + r.map(p => `${X(p[0])} ${Y(p[1])}`).join('L') + 'Z').join(''), esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'), light = c => parseInt(c.slice(1, 3), 16) * 0.3 + parseInt(c.slice(3, 5), 16) * 0.59 + parseInt(c.slice(5, 7), 16) * 0.11 > 140;
  const text = (x, y, s, t, fill) => `<text x="${X(x)}" y="${Y(y)}" font-size="${(s * k).toFixed(1)}" text-anchor="middle" dominant-baseline="central" fill="${fill}" stroke="${fill === '#111' ? '#fff' : '#111'}" stroke-width="${(s * k * 0.14).toFixed(1)}" paint-order="stroke">${esc(t)}</text>`, out = [];
  out.push(`<path d="${path([L.outer])}" fill="#e9ebec" stroke="#888"/>`, `<path d="${path([L.inner])}" fill="#cfd3d6" stroke="#888"/>`); for (const p of b.resin.parts) if (p.rings) out.push(`<path d="${path(p.rings)}" fill="${plan.at[p.role]?.color || '#888'}" fill-rule="evenodd" stroke="#222" stroke-width="0.6"/>`);
  for (const i of b.names.items) if (i.plate && b.resin.parts.some(p => p.sign === i.id)) { const [a, c, d, e] = bounds(i.plate); out.push(`<path d="${path([i.plate])}" fill="${plan.at.frame?.color || '#333'}" stroke="#222"/>`, text((a + d) / 2, (c + e) / 2, Math.min(4, (d - a) / Math.max(4, i.name.length) * 1.4), i.name.replace(/\n/g, ' '), '#fff')); }
  for (const p of b.resin.parts) if (p.rings) { const [a, c, d, e] = p.box, r = p.rings[0], small = p.area < 9; let at = [(a + d) / 2, (c + e) / 2]; if (p.role === 'route') at = r[Math.floor(r.length / 4)]; else if (small) at[0] = d + 1.6; out.push(text(at[0], at[1], small ? 2.4 : 3, p.n, small || light(plan.at[p.role]?.color || '#888888') ? '#111' : '#fff')); }      // the number of a small part stands beside it
  const dash = 'stroke="#111" stroke-width="2" stroke-dasharray="8 6"'; for (const x of pieces.xs.slice(1, -1)) out.push(`<line x1="${X(x)}" x2="${X(x)}" y1="${Y(L.box[1])}" y2="${Y(L.box[3])}" ${dash}/>`); for (const y of pieces.ys.slice(1, -1)) out.push(`<line y1="${Y(y)}" y2="${Y(y)}" x1="${X(L.box[0])}" x2="${X(L.box[2])}" ${dash}/>`);
  if (pieces.list.length > 1) for (const p of pieces.list) { const [c, r] = p.at, R = pieces.ys.length - 1; out.push(text((pieces.xs[c] + pieces.xs[c + 1]) / 2, (pieces.ys[R - 1 - r] + pieces.ys[R - r]) / 2, 8, p.name, '#111')); }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${(W * k).toFixed(0)} ${(H * k).toFixed(0)}" font-family="sans-serif" font-weight="700"><title>${esc(title)}</title>${out.join('\n')}</svg>`;
}

/** Everything for one resin map as a ZIP. d: design, b: what the builder made of it. words: the language of the names in the files. */
export const resinKit = (K, d, b, on, words, title) => zipSync(resinFiles(K, d, b, on, words, { title }));
/** The same as {name: [bytes, {level}]}, for a ZIP with several maps. test: whether the small print is in it that shows how much room the parts need. */
export function resinFiles(K, d, b, on, words, { title = d.title || words.tx('Map'), test: fit = true } = {}) {
  const { tx, number, filament } = words, plan = colourPlan(d, b), F = b.lay.F, safe = s => s.replace(/[\\/:*?"<>|]/g, '').trim(), files = {}, put = (name, data, level = 0) => { files[name] = [data, { level }]; }, s = b.resin, lie = lying(d.shape, d.size, busiest(d, b), d.resin.nozzle);
  on('Cutting the map for the resin printer', 0.1); const pieces = mapPieces(K, d, b), one = safe(tx('1 Map, for the resin printer')), two = safe(tx('2 Frame and coloured parts')), many = pieces.list.length > 1;
  pieces.list.forEach((p, i) => { on('Cutting the map for the resin printer', 0.15 + 0.4 * i / pieces.list.length); put(`${one}/${safe(many ? tx('Map, piece {name}', { name: p.name }) : tx('Map'))}.stl`, toStl([p]), 4); });
  on('Preparing the coloured parts', 0.6); const names = [], frame = frameParts(K, d, b, plan); if (frame.length) { put(`${two}/${safe(tx('Frame'))}.3mf`, file(frame, tx('Frame'), F.layer, words, lie)); names.push([tx('Frame'), frame.map(p => filament(p.filament)).join(', ')]); }
  const by = new Map(); for (const p of s.parts) if (p.sign === undefined) { const c = plan.at[p.role]; if (!by.has(c.color)) by.set(c.color, { c, l: [] }); by.get(c.color).l.push(p); }
  for (const { c, l } of by.values()) { const roles = [...new Set(l.map(p => p.role))].map(r => tx(ROLES[r])), name = roles.join(', '); put(`${two}/${safe(`${name} (${filament(c.name)})`)}.3mf`, file([{ role: l[0].role, name, color: c.color, filament: c.name, ...onBed(l) }], name, F.layer, words, lie)); names.push([name, `${filament(c.name)}, ${l.length === 1 ? tx('1 part') : tx('{n} parts', { n: l.length })}`]); }
  const signs = s.parts.filter(p => p.sign !== undefined); if (signs.length) {
    const foot = {}; for (const p of signs) foot[p.sign] = Math.min(foot[p.sign] ?? Infinity, p.floor); const l = new Map(); for (const p of signs) { const c = plan.at[p.role]; if (!l.has(c.color)) l.set(c.color, { c, role: p.role, m: [] }); l.get(c.color).m.push({ pos: p.pos.map((v, i) => i % 3 === 2 ? v - foot[p.sign] : v), tri: p.tri }); }
    put(`${two}/${safe(tx(GLUED.names))}.3mf`, file([...l.values()].map(({ c, role, m }) => ({ role, color: c.color, filament: c.name, ...join(m) })), tx(GLUED.names), F.layer, words, lie)); names.push([tx(GLUED.names), [...l.values()].map(q => filament(q.c.name)).join(', ')]);
  }
  const glued = names.length > 0, test = safe(tx('3 Try the fit first')), t = fit && glued && fitTest(K, { font: b.font }); if (t) { put(`${test}/${safe(tx('Block, for the resin printer'))}.stl`, toStl([t.block]), 4); put(`${test}/${safe(tx('Strip, for the filament printer'))}.3mf`, file([{ role: 'route', name: tx('Strip'), color: plan.at.route?.color || '#c13634', filament: plan.at.route?.name || '', ...t.strip }], tx('Strip'), F.layer, words)); }      // a model without a frame may have nothing to glue
  const where = tx('Where the parts go'); if (glued || many) put(`${safe(where)}.svg`, strToU8(planOf(b, plan, pieces, `${title}: ${where}`)), 6);
  const n = v => number(v), high = Math.max(1, Math.round(s.high - s.from)), text = [title, '', tx('THE MAP (resin printer)'), many ? tx('It is cut into {n} pieces, so that each fits a plate of {w} x {h} mm. The plan shows how they lie.', { n: pieces.list.length, w: RESIN_PRINTERS[d.resin.printer].plate[0], h: RESIN_PRINTERS[d.resin.printer].plate[1] }) : tx('It is one piece.'),
    tx('Layers of 0.05 mm, or 0.03 mm for the finest windows. Switch anti-aliasing on.'), tx('Print it lying flat on the plate, without supports. It is {h} mm high and needs about {ml} ml of resin.', { h: high, ml: Math.round(s.ml) }), s.ml > 150 ? tx('To save resin, let the slicer hollow it: walls of 3 mm and two drain holes in the back.') : null, painted(d) ? paintNote(d, tx) : tx('A thin wash of dark paint makes the small details stand out.'), '',
    ...(glued ? [tx('THE COLOURED PARTS (filament printer)'), tx('Nozzle: {n} mm', { n: n(F.nozzle) }), tx('Layer height: {n} mm', { n: n(F.layer) }), tx('No supports are needed.'), ...names.map(q => `  ${q[0]}: ${q[1]}`), '',
    tx('PUTTING IT TOGETHER'), tx('Print the small fit test first: the block in resin, the strip with the filament printer. The block has one pocket for each of these gaps: {list} mm. The tightest one that the strip drops into without force suits your printers. This map uses {gap} mm.', { list: TRY.map(n).join(' / '), gap: n(d.resin.gap) }), ...(frame.length ? [tx('Lay the map into the frame and fix it with a few drops of glue.')] : []), tx('Try all coloured parts dry. The plan shows which number goes where, and the parts lie on the print plate just as on the map.'), tx('Put a small drop of superglue into each pocket, then press the part in: first the route, then the water and the parks, then marked buildings and signs.'), ''] : []),
    s.real && s.houses ? tx('Houses: outlines, floors and roofs from OpenStreetMap. Where a roof is not recorded, a likely one was chosen; the windows are set floor by floor and are not copies of the real ones.') : null, tx('Map by OpenMapTiles, data from OpenStreetMap (openstreetmap.org/copyright) and Overture Maps Foundation, heights from Mapterhorn (mapterhorn.com/attribution).'), ...modelCredits(b, tx), tx('If you sell the print, put this line on the packaging and on the product page.'), ''].filter(v => v !== null).join('\r\n');
  put(`${safe(tx('READ ME'))}.txt`, strToU8('\ufeff' + text), 6); on('Writing the file', 0.95); return files;
}
export const layersIn = mm => Math.ceil(mm / DETAIL.resin.layer);
