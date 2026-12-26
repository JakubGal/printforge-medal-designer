// The slicer behind the view "As printed": known shapes have to give the right layers, lines, widths and colours (offline).
// What there is to see from above is worked out a second time from the solids, with tools of its own, and compared spot by spot.   node test/slices.mjs
import { check, end } from './check.mjs';
import { kernel } from '../src/core/kernel.js';
import { platform } from '../src/core/platform-node.js';
import { fitLine, loadFont, place, ringsOf } from '../src/core/text.js';
import { arrange } from '../src/core/pieces.js';
import { slicer, levels, spacing, WALL, INNER, TOP, GAP } from '../src/core/slices.js';
import { pack, SPAN } from '../src/core/strands.js';

const K = await kernel(platform.readAsset), T0 = performance.now(), mm = v => v.toFixed(3), near = (a, b, d = 0.006) => Math.abs(a - b) <= d, rest = (v, m) => Math.abs(v - Math.round(v / m) * m), kinds = { [WALL]: 'outer wall', [INNER]: 'inner wall', [TOP]: 'top', [GAP]: 'gap' };
/** Seeded, so that every run looks at the same spots. */
const rng = seed => () => { seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// ------------------------------------------------------------------ making
const solid = (slot, make) => ({ slot, ...K.sync(() => K.mesh(make())) }), cube = (x0, y0, z0, x1, y1, z1) => K.Manifold.cube([x1 - x0, y1 - y0, z1 - z0]).translate([x0, y0, z0]), box = (slot, ...b) => solid(slot, () => cube(...b));
/** Cuts parts into lines. Gives the upper edges of the layers and a list of lines: their layer l, kind, colour, corners p: [x, y, width]. */
function print(parts, nozzle = 0.4, layer = nozzle < 0.3 ? 0.12 : 0.2) {
  let top = 0; for (const { pos } of parts) for (let i = 2; i < pos.length; i += 3) top = Math.max(top, pos[i]); const z = levels(top, layer), raw = slicer(K, parts, z, { nozzle, layer, floor: 0 })();
  return { parts, z, raw, layer, w: nozzle < 0.3 ? 0.22 : 0.42, lines: Array.from(raw.layer, (l, i) => ({ l, kind: raw.kind[i], colour: raw.colour[i], p: Array.from({ length: raw.from[i + 1] - raw.from[i] }, (_, k) => { const j = raw.from[i] + k; return [raw.x[j], raw.y[j], raw.w[j]]; }) })) };
}
const long = p => { let s = 0; for (let i = 1; i < p.length; i++) s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return s; }, range = (ls, k) => { const v = ls.flatMap(q => q.p.map(c => c[k])); return [Math.min(...v), Math.max(...v)]; };

// ------------------------------------------------------------------ measuring
/** Edges [x0, y0, x1, y1], sorted into rows of 1 mm, so that only those near a place have to be looked at. */
const sorted = rings => { const rows = new Map(); for (const g of rings) g.forEach((p, i) => { const q = g[(i + 1) % g.length], e = [p[0], p[1], q[0], q[1]]; for (let r = Math.floor(Math.min(p[1], q[1])); r <= Math.floor(Math.max(p[1], q[1])); r++) if (rows.has(r)) rows.get(r).push(e); else rows.set(r, [e]); }); return rows; };
/** The outlines of every colour in every layer as the geometry library cuts them; where parts overlap, the later one has the place. */
function truth({ parts, z }) {
  return K.sync(() => { const all = parts.map(p => K.solid(p.pos, p.tri)); return Array.from(z, (v, l) => { const at = (v + (l ? z[l - 1] : 0)) / 2, cuts = all.map(m => m.slice(at)), by = new Map(); cuts.forEach((c, i) => { const { slot } = parts[i]; for (let j = i + 1; j < cuts.length; j++) if (parts[j].slot !== slot) c = c.subtract(cuts[j]); by.set(slot, by.has(slot) ? by.get(slot).add(c) : c); }); return [...by].map(([colour, c]) => ({ colour, rows: sorted(c.toPolygons()) })).filter(q => q.rows.size); }); });
}
const holds = (rows, x, y) => { let n = 0; for (const [ax, ay, bx, by] of rows.get(Math.floor(y)) || []) if ((ay > y) !== (by > y) && x < ax + (y - ay) / (by - ay) * (bx - ax)) n += by > ay ? 1 : -1; return n !== 0; };
const off = (x, y, ax, ay, bx, by) => { const ux = bx - ax, uy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy || 1))); return Math.hypot(ax + ux * t - x, ay + uy * t - y); }, room = (rows, x, y, max) => { let d = max; for (let r = Math.floor(y - max); r <= Math.floor(y + max); r++) for (const [ax, ay, bx, by] of rows.get(r) || []) if (Math.min(ax, bx) - d < x && Math.max(ax, bx) + d > x) d = Math.min(d, off(x, y, ax, ay, bx, by)); return d; };
/** Looks straight down at many spots: the topmost line there has to be in the layer, and of the colour, that the solids have there. Spots right at an edge do not count, corners of a line are round. */
function above(name, P, { n = 3000, least = 0.995, edge = 0.1 } = {}) {
  const T = truth(P), [x0, x1] = range(P.lines, 0), [y0, y1] = range(P.lines, 1), dice = rng(7), cell = 1, C = Math.ceil((x1 - x0) / cell) + 1, grid = new Map(); let seen = 0, same = 0, bare = 0, colour = 0; const wrong = [];
  P.lines.forEach(q => { for (let i = 1; i < q.p.length; i++) { const [ax, ay, aw] = q.p[i - 1], [bx, by, bw] = q.p[i], s = [ax, ay, bx, by, aw, bw, q.l, q.colour], m = 0.3; for (let c = Math.floor((Math.min(ax, bx) - m - x0) / cell); c <= Math.floor((Math.max(ax, bx) + m - x0) / cell); c++) for (let r = Math.floor((Math.min(ay, by) - m - y0) / cell); r <= Math.floor((Math.max(ay, by) + m - y0) / cell); r++) { if (off(x0 + (c + 0.5) * cell, y0 + (r + 0.5) * cell, ax, ay, bx, by) > 1.05) continue; const k = r * C + c; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(s); } } });
  for (let i = 0; i < n; i++) {
    const x = x0 + dice() * (x1 - x0), y = y0 + dice() * (y1 - y0); let l = T.length - 1, own; for (; l >= 0; l--) if ((own = T[l].find(q => holds(q.rows, x, y)))) break; if (l < 0 || T[l].some(q => room(q.rows, x, y, edge) < edge) || T[l + 1]?.some(q => room(q.rows, x, y, edge) < edge)) continue;
    let best = null; for (const s of grid.get(Math.floor((y - y0) / cell) * C + Math.floor((x - x0) / cell)) || []) if ((!best || s[6] > best[6]) && off(x, y, ...s) <= Math.max(s[4], s[5]) / 2 + 0.004) best = s; seen++; if (!best) { bare++; wrong.push([x, y, l]); } else if (best[6] === l && best[7] === own.colour) same++; else { if (best[6] === l) colour++; wrong.push([x, y, l, best[6]]); }
  }
  return check(`${name}: from above every spot has the layer and the colour of the solid`, seen > n * 0.1 && same / seen >= least, `${(same / seen * 100).toFixed(2)} % of ${seen} spots, ${bare} bare, ${colour} in another colour${same < seen ? `, the first at ${wrong[0].map(v => +v.toFixed(2))}` : ''}`);
}
/** No line may stand out of its own colour by more than a hair: the middle of a line keeps half its width from the outline. */
function within(name, P, hair = 0.03) { const T = truth(P); let most = 0, n = 0, at = ''; for (const q of P.lines) { const o = T[q.l].find(t => t.colour === q.colour)?.rows || new Map(); for (let i = 1; i < q.p.length; i++) { const [ax, ay, aw] = q.p[i - 1], [bx, by, bw] = q.p[i], m = Math.ceil(Math.hypot(bx - ax, by - ay) / 1.5); for (let k = 0; k <= m; k++) { const t = k / m, x = ax + (bx - ax) * t, y = ay + (by - ay) * t, w = aw + (bw - aw) * t, d = (holds(o, x, y) ? -room(o, x, y, 0.5) : room(o, x, y, 0.5)) + w / 2; n++; if (d > most) { most = d; at = `${kinds[q.kind]}, layer ${q.l}, ${mm(x)} ${mm(y)}, ${mm(w)} wide`; } } } } return check(`${name}: nothing stands out by more than a hair`, most <= hair, `${mm(most)} mm at most (${at}), ${n} places`); }

// ------------------------------------------------------------------ layers
{
  const same = (a, b) => a.length === b.length && b.every((v, i) => near(a[i], v, 1e-4)); check('layers of 0.2 mm', same(levels(1, 0.2), [0.2, 0.4, 0.6, 0.8, 1])); check('the fine nozzle starts with 0.1 mm, then 0.12 mm', same(levels(0.58, 0.12), [0.1, 0.22, 0.34, 0.46, 0.58]));
  check('a layer is printed when the solid reaches its middle', levels(1.09, 0.2).length === 5 && levels(1.11, 0.2).length === 6); check('a glued part starts at the floor of its pocket', same(levels(3.4, 0.2, { floor: 3 }), [3.2, 3.4]));
}

// ------------------------------------------------------------------ a box, with both nozzles
for (const nozzle of [0.4, 0.2]) {
  const P = print([box(1, -10, -6, 0, 10, 6, nozzle < 0.3 ? 0.94 : 2)], nozzle), name = `box, ${nozzle} mm nozzle`, N = P.z.length, by = k => P.lines.filter(q => q.kind === k), walls = by(WALL), tops = by(TOP), s = spacing(P.w, P.layer), last = tops.filter(q => q.l === N - 1);
  check(`${name}: one outer wall in every layer, in one piece`, walls.length === N && walls.every((q, i) => q.l === i), `${walls.length} walls in ${N} layers`); const [x0, x1] = range(walls, 0), [y0, y1] = range(walls, 1);
  check(`${name}: it runs half a line inside the outline`, near(x0, P.w / 2 - 10) && near(x1, 10 - P.w / 2) && near(y0, P.w / 2 - 6) && near(y1, 6 - P.w / 2) && walls.every(q => q.p.every(c => near(c[2], P.w))), `${mm(x0)} to ${mm(x1)}, ${mm(P.w)} wide`);
  const around = 2 * (20 - P.w) + 2 * (12 - P.w), seam = walls.map(q => around - long(q.p)); check(`${name}: closed but for a fine seam`, seam.every(v => v > 0.02 && v < 0.1), `${mm(Math.max(...seam))} mm of ${mm(around)}`);
  check(`${name}: filled lines and the other walls only in the last layer`, tops.length === last.length && last.length > 40 && by(INNER).length === (nozzle < 0.3 ? 3 : 1) && by(INNER).every(q => q.l === N - 1), `${last.length} lines in ${by(INNER).length + 1} walls`); const turn = N & 1 ? 1 : -1, across = last.map(({ p: [a, b] }) => ((a[1] - turn * a[0]) * Math.SQRT1_2)).sort((a, b) => a - b), step = across.slice(1).map((v, i) => v - across[i]).filter(v => v > 0.01);
  check(`${name}: they run at 45 degrees and lie side by side`, last.every(({ p: [a, b] }) => near((b[1] - a[1]) / (b[0] - a[0]), turn, 1e-3)) && step.every(v => near(v, s)), `${mm(Math.min(...step))} to ${mm(Math.max(...step))} mm apart, ${mm(s)} is right`);
  above(name, P); within(name, P);
}

// ------------------------------------------------------------------ steps, slopes, narrow places
{
  const P = print([solid(1, () => K.Manifold.union(Array.from({ length: 6 }, (_, i) => cube(0, 0, 0, 24 - i * 3, 12, 0.4 + i * 0.4))))]), dirs = Array.from(P.z, (_, l) => new Set(P.lines.filter(q => q.kind === TOP && q.l === l).map(({ p: [a, b] }) => Math.sign((b[1] - a[1]) * (b[0] - a[0])))));
  check('stairs: a wide step has filled lines, a layer under the next one only its wall', dirs.every((d, l) => d.size === (l & 1 ? 1 : 0)), dirs.map(d => d.size).join('')); above('stairs', P); within('stairs', P);
}
for (const [nozzle, run] of [[0.4, 1.6], [0.4, 0.5], [0.2, 0.5], [0.2, 0.2]]) {
  const h = nozzle < 0.3 ? 0.12 : 0.2, high = h * 15, W = run * 15 + 4, P = print([solid(1, () => cube(0, 0, 0, W, 14, 3 + high).trimByPlane([-h / run, 0, -1].map(v => v / Math.hypot(h / run, 1)), -(3 + high) / Math.hypot(h / run, 1)))], nozzle), name = `slope with steps of ${run} mm, ${nozzle} mm nozzle`;
  above(name, P, { edge: Math.min(0.1, run / 5), least: 0.99 }); within(name, P);
}
{
  // what is left between two walls gets one line as wide as the gap; a rib that is thinner than a line is not printed at all
  const ribs = [0.3, 0.5, 0.7, 0.9, 1.3], P = print([solid(1, () => K.Manifold.union([cube(0, 0, 0, 30, 14, 1), ...ribs.map((w, i) => cube(3 + i * 5, 2, 0.8, 3 + i * 5 + w, 12, 2))]))]), of = (w, i, l) => P.lines.filter(q => q.l === l && q.p.every(c => Math.abs(c[0] - 3 - i * 5 - w / 2) < w / 2)), say = l => ribs.map((w, i) => `${w}: ${of(w, i, l).map(q => `${kinds[q.kind]} ${mm(q.p[0][2])}`).join(' + ') || 'nothing'}`).join(', ');
  check('thin ribs: one wall around, below the top nothing else', ribs.every((w, i) => { const q = of(w, i, 7); return i ? q.length === 1 && q[0].kind === WALL && near(q[0].p[0][2], 0.42) : !q.length; }), say(7));
  check('thin ribs: a gap in the top is closed by a line of its own width', ribs.every((w, i) => { const g = of(w, i, 9).filter(q => q.kind === GAP); return i < 3 ? !g.length : g.length === 1 && near(g[0].p[0][2], w - 0.42 * 2 + (0.42 - spacing(0.42, 0.2)), 0.05) && g[0].p.every(c => near(c[0], 3 + i * 5 + w / 2, 0.02)); }), say(9)); above('thin ribs', P, { least: 0.99 }); within('thin ribs', P);
}

// ------------------------------------------------------------------ letters, colours that overlap
{
  const text = fitLine(await loadFont('sign', platform.readAsset), 'KOŠICE ↑ 2026', { maxW: 80, maxCap: 8, minW: 0.9 }), rings = place(ringsOf(text), 3, 3), P = print([box(1, -45, -3, 0, 50, 14, 2), solid(2, () => K.section(rings).extrude(1.2).translate([0, 0, 1.6])), box(3, 40, -3, 1.2, 50, 14, 2)]);
  const top = P.lines.filter(q => q.colour === 2); check('letters: they start in the plate and end at their height', Math.min(...top.map(q => q.l)) === 8 && Math.max(...top.map(q => q.l)) === 13 && P.z.length === 14, `layers ${Math.min(...top.map(q => q.l)) + 1} to ${P.z.length}`);
  check('letters: one wall around filled lines on top', [WALL, TOP].every(k => top.some(q => q.kind === k && q.l === 13)) && !top.some(q => q.kind === TOP && q.l < 13)); check('a colour that lies in another one takes its place', !P.lines.some(q => q.colour === 1 && q.l > 5 && q.p.some(c => c[0] > 40.2)) && P.lines.some(q => q.colour === 3 && q.l === 9 && q.kind === TOP));
  above('letters', P, { n: 6000, least: 0.99 }); within('letters', P);
}

// ------------------------------------------------------------------ hills with a wood, a town, how long it takes
/** A closed block with hills on top: n x n squares. */
function hills(size, n, high) {
  const m = n + 1, pos = new Float32Array(m * m * 6), tri = [], at = (i, j) => j * m + i, low = m * m; for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const x = (i / n - 0.5) * size, y = (j / n - 0.5) * size; pos.set([x, y, high(x, y)], at(i, j) * 3); pos.set([x, y, 0], (at(i, j) + low) * 3); }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1); tri.push(a, b, c, a, c, d, a + low, c + low, b + low, a + low, d + low, c + low); }
  for (let i = 0; i < n; i++) for (const [a, b] of [[at(i, 0), at(i + 1, 0)], [at(n, i), at(n, i + 1)], [at(n - i, n), at(n - i - 1, n)], [at(0, n - i), at(0, n - i - 1)]]) tri.push(a, a + low, b + low, a, b + low, b); return { pos, tri: Uint32Array.from(tri) };
}
const land = (x, y) => 6 + 3.5 * Math.sin(x / 9) * Math.cos(y / 11) + 1.2 * Math.sin(x / 3.1 + y / 4.3); let big = null;
{
  const field = hills(100, 160, land), wood = K.sync(() => { const h = hills(100, 160, (x, y) => land(x, y) + 0.4); return K.mesh(K.solid(h.pos, h.tri).intersect(K.Manifold.cylinder(40, 30, 30, 90))); }), t = performance.now(); big = print([{ slot: 1, ...field }, { slot: 2, ...wood }]); const s = (performance.now() - t) / 1000;
  check('hills of 100 mm are cut quickly', s < 8, `${s.toFixed(1)} s, ${big.z.length} layers, ${big.raw.x.length} corners`); above('hills with a wood', big, { n: 4000, least: 0.99 }); within('hills with a wood', big, 0.06);
}
{
  const dice = rng(3), homes = Array.from({ length: 130 }, (_, i) => { const x = i % 13 * 4 - 26, y = Math.floor(i / 13) * 5 - 25, a = 1.6 + dice() * 1.8, b = 2 + dice() * 2, h = 2 + dice() * 5; return [x, y, a, b, h, dice() < 0.5]; });
  const walls = solid(2, () => K.Manifold.union(homes.map(([x, y, a, b, h]) => cube(x, y, 0.6, x + a, y + b, h)))), roofs = solid(3, () => K.Manifold.union(homes.map(([x, y, a, b, h, flat]) => flat ? cube(x, y, h - 0.24, x + a, y + b, h + 0.24) : K.Manifold.hull([[x, y, h], [x + a, y, h], [x + a, y + b, h], [x, y + b, h], [x + a / 2, y, h + a * 0.45], [x + a / 2, y + b, h + a * 0.45]])))), P = print([box(1, -28, -27, 0, 28, 27, 0.7), walls, roofs], 0.2);
  above('a town with the fine nozzle', P, { n: 5000, edge: 0.06, least: 0.99 }); within('a town with the fine nozzle', P);
}

// ------------------------------------------------------------------ in parts, and ready for the graphics card
{
  const { parts, z, raw } = big, make = slicer(K, parts, z, { nozzle: 0.4, layer: 0.2, floor: 0 }), a = make(0, 17), b = make(17, z.length), same = k => { const n = a[k].length; return n + b[k].length === raw[k].length && a[k].every((v, i) => v === raw[k][i]) && b[k].every((v, i) => v === raw[k][n + i]); };
  check('ranges of layers that are cut apart from each other give the same lines', ['x', 'y', 'w', 'layer', 'colour', 'kind'].every(same));
  const N = z.length, q = pack([{ lines: b, z, h: z.map(() => 0.2) }, { lines: a, z, h: z.map(() => 0.2) }], z), D = q.data, what = i => D[i * 4 + 2] >>> 24, X = (s, i) => s.at[0] + (D[i * 4] & 65535) / 65535 * SPAN, Y = (s, i) => s.at[1] + (D[i * 4] >>> 16) / 65535 * SPAN, up = i => (D[i * 4 + 2] & 65535) / 500; let len = 0, chain = true, order = true, inside = true, n = 0;
  for (const s of q.squares) for (const [from, upto, round] of [[s.body, s.upto, false], [s.dots, s.also, true]]) { n += upto[N]; for (let k = 0; k < N; k++) for (let i = from + upto[k]; i < from + upto[k + 1]; i++) { if (Math.abs(up(i) - z[k]) > 0.002) order = false; if ((what(i) === 2) !== round) chain = false; if (X(s, i) < s.box[0] - 0.01 || X(s, i) > s.box[3] + 0.01 || Y(s, i) < s.box[1] - 0.01 || Y(s, i) > s.box[4] + 0.01) inside = false; if (what(i) === 1) { if (i + 1 >= from + upto[k + 1]) chain = false; len += Math.hypot(X(s, i + 1) - X(s, i), Y(s, i + 1) - Y(s, i)); } } }
  const want = big.lines.reduce((s, l) => s + long(l.p) + (l.kind === TOP ? 2 * 0.31 * l.p[0][2] : 0), 0); check('ready for drawing: every line is there, piece by piece', n === q.n && chain && inside && near(len / want, 1, 0.002), `${(len / 1000).toFixed(2)} of ${(want / 1000).toFixed(2)} m in ${q.squares.length} squares, ${q.n} corners`); check('ready for drawing: sorted by layers, so that a print can stop anywhere', order);
}
{
  const p = arrange({ sets: [{ floor: 0, parts: [box(1, 100, 100, 0, 120, 110, 1)] }, { floor: 0.8, parts: [box(2, 104, 102, 0.8, 110, 108, 1.8)] }], cast: [{ kind: 'ground', ...box(0, 101, 101, 0, 119, 109, 2.5) }], colours: ['#2b2b2b', '#f7f5f0'], resin: '#b7bcc1', nozzle: 0.4, layer: 0.2 }), [, s] = p.sets, L = slicer(K, s.parts, s.z, s.o)();
  check('a resin map with glued parts: around the middle, in layers of 0.05 mm', near(p.size[0], 20) && near(p.size[1], 10) && near(p.skins[0].pos[0], -10) && p.levels.length === 50 && near(p.levels[49], 2.5, 1e-4) && p.layer === 0.05 && p.step === 0.2 && p.cast[0].kind === 'ground'); check('a glued part is sliced from the floor of its pocket', s.z.length === 5 && near(s.z[0], 1, 1e-4) && L.layer.length > 5 && L.colour.every(c => c === 2) && p.skins[1].nor[3] === 1, `${s.z.length} layers from ${s.o.floor} mm`);
}
console.log(((performance.now() - T0) / 1000).toFixed(1), 's'); end();
