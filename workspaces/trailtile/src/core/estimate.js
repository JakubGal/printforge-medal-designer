// How long a print takes, how much filament it needs and what it costs, before anything is sliced.
// The numbers were fitted to real slices of finished prints (see test/README.md).
import { DETAIL, SHAPES, RESIN_PRINTERS, sizesOf, colorsOf, glued, rgb } from './design.js';
import { CLOSE, layout } from './layout.js';
import { stepsOf } from './tiles.js';
import { usedRoles, colourPlan } from './picture.js';
import { heightAt, stacked, within } from './terrain.js';
import { volume } from './print.js';
import { ID, alone } from './scene.js';
import { PRINTERS, lie, towerOf } from './printers.js';

/** Which filaments each layer needs, from the heights where the colours of a design lie. */
function layersOf(design, b, plan, L) {
  const { land, lv, lay, names, frame, city } = b, top = Math.max(land.gr.top + lv.route, ...frame.prisms.map(p => p.to), ...(city?.prisms || []).map(p => p.to), ...(city?.solids || []).map(p => p.to), ...names.items.flatMap(i => i.parts.map(p => p.to))), n = Math.ceil(top / L) + 1, sets = Array.from({ length: n }, () => new Set());
  const mark = (role, a, c) => { const s = plan.at[role]?.slot; if (!s) return; for (let i = Math.max(0, Math.floor(a / L + 0.5)); i < Math.min(n, Math.ceil(c / L - 0.5 + 0.02)); i++) sets[i].add(s); };
  for (const p of frame.prisms) mark(p.role, p.plate ? 0 : lv.rim, p.to); for (const p of [...(city?.prisms || []), ...(city?.solids || []).filter(p => !p.tri)]) mark(p.role, Math.max(lv.low - 0.8, p.from), p.to);
  // a solid can have parts at many heights, like the roofs of a castle: only the layers that one of its triangles reaches
  for (const p of city?.solids || []) if (p.tri) { const { pos, tri } = p, go = new Int32Array(n + 2); for (let i = 0; i < tri.length; i += 3) { const a = pos[tri[i] * 3 + 2], b = pos[tri[i + 1] * 3 + 2], c = pos[tri[i + 2] * 3 + 2], lo = Math.max(lv.low - 0.8, Math.min(a, b, c)), hi = Math.max(a, b, c); if (hi <= lo) continue; const k = Math.max(0, Math.min(n, Math.floor(lo / L + 0.5))), e = Math.max(k, Math.min(n, Math.ceil(hi / L - 0.5 + 0.02))); go[k]++; go[e]--; } for (let i = 0, on = 0; i < n; i++) { on += go[i]; if (on > 0) mark(p.role, i * L, i * L + L); } } for (const i of names.items) for (const p of i.parts) mark(p.role, Math.max(lv.rim, p.from), p.to);
  // what lies on the ground: for each colour, the heights where it is met, 0.8 mm deep; on slopes and steps every layer in between
  const P = land.paint, { G, Z } = land.gr, kinds = Object.keys(b.ID), own = new Set(land.roles), H = n + 4, seen = new Uint32Array((kinds.length + 1) * H);
  for (let j = 0; j < G.ny - 1; j++) for (let i = 0; i < G.nx - 1; i++) {
    const u = Math.floor((G.x0 + (i + 0.5) * G.g - P.x0) / P.px), v = Math.floor((G.y0 + (j + 0.5) * G.g - P.y0) / P.px); if (u < 0 || v < 0 || u >= P.W || v >= P.H) continue; const r = P.data[v * P.W + u]; if (!r) continue;
    const o = j * G.nx + i, p = Z[o], q = Z[o + 1], s = Z[o + G.nx], w = Z[o + G.nx + 1], hi = Math.min(H - 1, Math.floor(Math.max(p, q, s, w) / L)); for (let k = Math.max(0, Math.floor(Math.min(p, q, s, w) / L)); k <= hi; k++) seen[r * H + k]++;
  }
  kinds.forEach((role, r) => { if (own.has(role)) return; const deep = role === 'water' ? lv.water : 0; for (let k = 0; k < H; k++) if (seen[(r + 1) * H + k] > 3) mark(role, k * L - 0.8 - deep, k * L + 0.05 - deep); });
  const from = lay.style === 'none' ? 0 : lv.rim, bands = [from, ...land.gr.bands, land.gr.top]; land.roles.forEach((r, i) => mark(r, bands[i], bands[i + 1] ?? land.gr.top));
  if (land.reg.routeLines?.length) { let lo = 1e9, hi = -1e9; for (const l of land.reg.routeLines) for (const p of l) { const i = Math.round((p[0] - G.x0) / G.g), j = Math.round((p[1] - G.y0) / G.g); if (i < 0 || j < 0 || i >= G.nx || j >= G.ny) continue; const z = Z[j * G.nx + i]; lo = Math.min(lo, z); hi = Math.max(hi, z); } if (hi > lo - 1) mark('route', lo - 0.8, hi + lv.route); }
  return sets;
}

/** mm³ of filament that Bambu Studio flushes to get from one colour to the next: little to a darker colour, much from dark to light. */
export function flush(from, to, base) {
  const [A, B] = [rgb(from).map(v => v / 255), rgb(to).map(v => v / 255)], light = c => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11, top = c => Math.max(...c);
  const tone = c => { const hi = top(c), d = hi - Math.min(...c); if (d < 1e-6) return [0, 0]; const h = (hi === c[0] ? ((c[1] - c[2]) / d + 6) % 6 : hi === c[1] ? (c[2] - c[0]) / d + 2 : (c[0] - c[1]) / d + 4) * Math.PI / 3; return [Math.cos(h) * d, Math.sin(h) * d]; };
  const p = tone(A), q = tone(B), l = light(B) - light(A); let hue = Math.min(1.2, Math.hypot(p[0] - q[0], p[1] - q[1])), bright; if (l >= 0) bright = l ** 0.7 * 560; else { bright = -l * 80; hue = Math.min(0.67 * top(B) + 0.33 * top(A), hue); }
  hue *= 230; return Math.max(60, Math.sqrt(hue * hue + bright * bright + hue * bright)) + base;
}

const areaOf = p => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return Math.abs(a / 2); };
/** What has to be printed: volume, walls of buildings, layers, colour changes and the filament they flush. */
function measure(design, b, detail) {
  if (!b.lay.tile) return count(design, b, detail);
  // the numbers of a tile are asked for again and again while the others are being built: they are kept as long as it stays the same
  const { plan, own } = coloursOf(design, b), key = JSON.stringify([detail, !!b.plain, own.map(r => [r, plan.at[r]?.color])]), of = [b.city, b.names, b.frame, b.lay], m = kept.get(b.land)?.get(key); if (m && m.of.every((v, i) => v === of[i])) return m.v;
  const v = { ...count(design, b, detail), colours: new Set(own.map(r => plan.at[r]?.slot)).size }; if (!kept.has(b.land)) kept.set(b.land, new Map()); kept.get(b.land).set(key, { of, v }); return v;
}
const kept = new WeakMap(), coloursOf = (design, b) => ({ plan: colourPlan(design, b), own: Object.keys(b.used ? usedRoles({ ...b, used: null }) : usedRoles(b)).sort() });
/** The points of the grid of heights that belong to this map: the grid of a tile goes on beyond its seams. */
const spanOf = (G, lay) => { if (!lay.tile) return [1, 1, G.nx - 1, G.ny - 1]; const [a, b, c, d] = lay.box; return [Math.max(1, Math.ceil((a - G.x0) / G.g)), Math.max(1, Math.ceil((b - G.y0) / G.g)), Math.min(G.nx - 1, Math.floor((c - G.x0) / G.g) + 1), Math.min(G.ny - 1, Math.floor((d - G.y0) / G.g) + 1)]; };
function count(design, b, detail) {
  const D = DETAIL[detail], L = D.layer, plan = colourPlan(design, b), sets = layersOf(design, b, plan, L), { lay, lv, land, city } = b, { G } = land.gr, Z = land.gr.H ? stacked(G, land.gr.H, land.gr.lv.low, land.gr.step) : land.gr.Z;
  // like the slicer: a layer starts with the colour the last one ended with, and the next colour is the one that flushes least
  const hues = plan.groups.map(g => g.color), cost = hues.map(p => hues.map(q => flush(p, q, T[detail].base))); let changes = 0, waste = 0, last = 0; for (const s of sets) { if (!s.size) continue; const left = new Set(s); if (last) left.delete(last); else { last = Math.min(...s); left.delete(last); } while (left.size) { let next = 0, least = Infinity; for (const q of left) if (cost[last - 1][q - 1] < least) { least = cost[last - 1][q - 1]; next = q; } changes++; waste += least; last = next; left.delete(next); } }

  const outer = lay.style === 'none' ? 0 : areaOf(lay.outer), inner = areaOf(lay.inner), [i0, j0, i1, j1] = spanOf(G, lay); let sum = 0, n = 0, slope = 0;
  for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const o = j * G.nx + i; sum += Z[o]; n++; slope += Math.hypot(1, (Z[o + 1] - Z[o - 1]) / 2 / G.g, (Z[o + G.nx] - Z[o - G.nx]) / 2 / G.g); }
  const mean = sum / n, skin = slope / n, rim = lay.style === 'none' ? 0 : lv.rim, floor = 0.8, roof = 1.0, solid = Math.max(0, outer - inner) * Math.min(rim, floor + roof) + inner * (floor + skin * roof), hollow = Math.max(0, outer - inner) * Math.max(0, rim - floor - roof) + inner * Math.max(0, mean - floor - roof);
  const floors = new Set(land.roles.map(r => plan.at[r]?.slot)), walls = p => floors.has(plan.at[p.role]?.slot) ? SAME : 1; let built = 0, edge = 0; for (const p of city?.prisms || []) { const h = p.to - Math.max(p.from, lv.low), own = walls(p); for (const r of p.rings) { let a = 0, per = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; per += Math.hypot(r[i][0] - r[j][0], r[i][1] - r[j][1]); } built += a / 2 * h; edge += per * h * own; } }
  // Single houses: small ones are printed solid, line beside line, just like the blocks above. Big ones are only walls and a roof, and a printer is much faster on their long straight walls.
  let vol = 0, side = 0, faces = 0; for (const p of city?.solids || []) { vol += p.vol * Math.min(1, (p.to - lv.low) / Math.max(0.01, p.to - p.from)); side += p.side; faces += p.side * walls(p); } const own = Math.min(vol * 0.9, side * T[detail].wall), inside = Math.max(0, vol * 0.9 - own); if (side) edge += faces * Math.min(1, Math.max(0, 1.585 / (4 * vol / side) - 0.177));
  return { solid: solid + Math.max(0, built) * 0.9 + own, hollow: hollow + inside, edge, changes, waste: city?.near ? waste * CLOSER : waste, colours: plan.groups.length, most: Math.max(1, ...sets.map(s => s.size)), layers: sets.length, height: sets.length * L, low: lv.low, town: design.style === 'city', near: !!city?.near, scale: lay.scale };
}
// Fitted to sliced prints (Bambu Lab A2L with a 0.4 mm nozzle, H2S with 0.2 mm, 10 % infill), see test/README.md: hours and grams are met within about 5 %.
// Hours per cm³ (solid parts, the hollow inside, flushed filament), per 1000 mm² of building walls and per colour change; fill and tower: grams per hollow cm³ and per change;
// base: what the nozzle flushes at least, in mm³. A 0.2 mm nozzle pushes about 2 mm³ a second, which is why fine detail takes so long. wall: what a big house needs for its walls, as if they were so many mm thick.
const T = {
  standard: { wall: 0.44, base: 92, solid: 0.0301, hollow: 0.0028, edge: 0.107, change: 0.0186, flush: 0.02, fill: 0.079, tower: 0.037 },
  fine: { wall: 0.12, base: 145, solid: 0.139, hollow: 0.012, edge: 0.2525, change: 0.0314, flush: 0.139, fill: 0.05, tower: 0.049 },
};
/** Close up, large houses are mostly walls: more time for what they are made of, and less for a colour change, which only one or two places in a layer need. */
const NEAR = { ...T.standard, solid: 0.049, hollow: 0.0025, change: 0.015 };
/** A piece that is too large for the A2L goes to the H2S. The same file, sliced for both: a colour change takes 40 s longer there, and 0.12 g more. */
const large = k => ({ ...k, change: k.change + 0.0111, tower: 0.155 }), A2L = PRINTERS.find(p => /A2L/.test(p[2]));
const onH2S = (shape, size, detail, most = 6) => detail === 'standard' && size > 220 && !lie(shape, size, A2L, towerOf(most, detail));
/** Houses in the colour of the ground need no second wall around them in every layer: so much of the time for their walls is left. */
const SAME = 0.56;
/** Close up, with walls, roofs and gardens in the same layers, the slicer flushes a little more. */
const CLOSER = 1.1;
/** What a town needs more once it is large enough for real houses with their roofs, gardens and paths. */
const JUMP = { changes: 1.75, waste: 1.95, hollow: 1.1 };
/** What a map costs of which the hours, the grams and the number of colours are known. */
export const cost = (e, config, detail = 'fine') => { const c = config.price[detail]; return Math.max(c.atLeast, Math.ceil(c.base + e.grams * c.perGram + e.hours * c.perHour + e.colours * c.perColour)); };
function price(m, config, detail) {
  const own = detail === 'standard' && m.near ? NEAR : T[detail], k = m.large ? large(own) : own, solid = m.solid / 1000, hollow = m.hollow / 1000, waste = m.waste / 1000;
  const grams = solid * 1.24 + hollow * k.fill + waste * 1.2 + m.changes * k.tower, hours = 0.12 + solid * k.solid + hollow * k.hollow + m.edge / 1000 * k.edge + m.changes * k.change + waste * k.flush;
  return { ...m, detail, hours, grams, price: cost({ hours, grams, colours: m.colours }, config, detail) };
}

/** In how many columns and rows a map of w x h mm is cut for the plate of a resin printer, as few pieces as possible. */
export function tiles(w, h, plate) {
  if (!plate) return [1, 1]; const [W, H] = plate.map(v => v - 0.5); let best = null, least = Infinity;
  for (let c = 1; c < 12; c++) for (let r = 1; r < 12; r++) { const a = w / c, b = h / r, cost = c * r * 1000 + (c - 1) * h + (r - 1) * w; if (((a <= W && b <= H) || (a <= H && b <= W)) && cost < least) { best = [c, r]; least = cost; } } return best;
}
/** How many pieces of a x b mm lie on one plate side by side. */
const onPlate = (a, b, plate) => plate ? Math.max(1, Math.floor(plate[0] / a) * Math.floor(plate[1] / b), Math.floor(plate[0] / b) * Math.floor(plate[1] / a)) : 1;
/** Seconds that a common resin printer needs for a layer, however much is on it: light, lift and lower. Then the first layers, which get much more light. */
const LAYER = 8.5, FIRST = 200;

/** How high the ground is on average inside the outline of the map, in mm. */
function meanOf({ gr }, { inner }) {
  if (means.has(gr)) return means.get(gr); const { G, Z } = gr, e = Math.max(1, Math.floor(Math.sqrt(G.nx * G.ny / 1.5e5))); let sum = 0, n = 0;
  for (let j = 0; j < G.ny; j += e) for (let i = 0; i < G.nx; i += e) if (within(inner, G.x0 + i * G.g, G.y0 + j * G.g)) { sum += Z[j * G.nx + i]; n++; } const v = n ? sum / n : gr.lv.low; means.set(gr, v); return v;
}
const means = new WeakMap();
/**
 * A resin map comes from two printers: the map from a resin printer, the frame and the coloured parts from a nozzle.
 * When the design is shown in another detail, there is no finished resin map to be measured, so its volume is worked out from the ground.
 */
/**
 * The coloured parts that a resin map would get, worked out from the same map in colours: { mm3: their volume, sunk: that of their pockets, roles }. Every part has upright sides and a flat floor,
 * so on a slope it is a wedge, far thicker than on level ground. Only the largest ones of a kind are made, see PART in resin.js.
 */
function inserts(design, { lay, land, lv, city, names }) {
  const { paint: pt, gr } = land, parts = glued(design), town = design.style === 'city', C = 0.8, DEEP = 0.95, HALF = 12, high = (x, y) => heightAt(gr.G, gr.Z, x, y), out = { mm3: 0, sunk: 0, roles: [] }, add = (role, v, in_ = true) => { if (!v) return; out.mm3 += v; if (in_) out.sunk += v; if (!out.roles.includes(role)) out.roles.push(role); };
  if (parts.includes('route')) for (const l of lay.route) { let long = 0, sum = 0, low = 1e9; for (let i = 1; i < l.length; i++) { const s = Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]), z = high(...l[i]); long += s; sum += z * s; low = Math.min(low, z); } if (long) add('route', long * DETAIL.resin.line * design.routeWidth * (Math.min(HALF, sum / long - low) + lv.route + 0.8)); }
  if (parts.includes('names')) for (const m of names.meshes.flat()) add('names', Math.abs(volume(m)), false); for (const p of city?.solids || city?.prisms || []) if (p.role === 'mark') add('mark', p.vol ?? 0, false);
  const kinds = [parts.includes('water') && ['water', [ID.water], 14], parts.includes('green') && (town ? ['green', [ID.green], 36] : ['forest', [ID.forest, ID.forest2], 36])].filter(Boolean); if (!pt?.data || !kinds.length) return out;
  const [x0, y0, x1, y1] = lay.box, W = Math.ceil((x1 - x0) / C), H = Math.ceil((y1 - y0) / C), kind = new Uint8Array(W * H), of = new Uint8Array(256); kinds.forEach(([, ids], k) => { for (const i of ids) of[i] = k + 1; });
  for (let j = 0, o = 0; j < H; j++) for (let i = 0; i < W; i++, o++) { const x = x0 + (i + 0.5) * C, y = y0 + (j + 0.5) * C, u = Math.floor((x - pt.x0) / pt.px), v = Math.floor((y - pt.y0) / pt.px); if (u >= 0 && v >= 0 && u < pt.W && v < pt.H && of[pt.data[v * pt.W + u]] && within(lay.inner, x, y)) kind[o] = of[pt.data[v * pt.W + u]]; }
  const found = kinds.map(() => []), todo = []; for (let s = 0; s < kind.length; s++) {
    const k = kind[s]; if (!k) continue; let n = 0, sum = 0, low = 1e9; kind[s] = 0; todo.push(s);
    while (todo.length) { const o = todo.pop(), i = o % W, j = (o - i) / W, z = high(x0 + (i + 0.5) * C, y0 + (j + 0.5) * C); n++; sum += z; if (z < low) low = z; for (const q of [i ? o - 1 : -1, i < W - 1 ? o + 1 : -1, o - W, o + W]) if (q >= 0 && q < kind.length && kind[q] === k) { kind[q] = 0; todo.push(q); } }
    if (n * C * C >= 2) found[k - 1].push([n, sum / n - low]);
  }
  kinds.forEach(([role, , most], k) => { for (const [n, up] of found[k].sort((a, b) => b[0] - a[0]).slice(0, most)) add(role, n * C * C * (Math.min(HALF, up) + DEEP)); }); return out;
}
function resinCost(design, b, config) {
  const { lay, lv, land, frame, city, resin } = b, nozzle = DETAIL[resin || DETAIL[design.detail].resin ? design.resin.nozzle : 'fine'], k = T[nozzle.id], c = config.price.resin, q = config.price[nozzle.id], [x0, y0, x1, y1] = lay.box, w = x1 - x0, h = y1 - y0, inner = areaOf(lay.inner), plate = RESIN_PRINTERS[design.resin.printer]?.plate, under = lay.style === 'none' ? alone(design.back).low : 2.4, colors = colorsOf(design); let ml, high, solid = 0, roles = [];
  if (resin) { ml = resin.ml; high = resin.high - resin.from; for (const p of resin.parts) solid += volume(p); }
  else {
    const parts = glued(design), more = inserts(design, b); roles = more.roles; solid += more.mm3; let built = 0, top = land.gr.top; for (const p of city?.prisms || []) { if (p.role === 'mark') continue; if (p.role === 'wall') for (const r of p.rings) { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; built += a / 2 * (p.to - Math.max(p.from, lv.low)); } top = Math.max(top, p.to); }
    for (const p of city?.solids || []) if (p.role !== 'mark' && !parts.includes(p.role)) { built += p.vol * Math.min(1, Math.max(0, p.to - lv.low) / Math.max(0.01, p.to - p.from)); top = Math.max(top, p.to); }      // single houses and landmarks; what is marked comes from the nozzle
    const deep = Math.max(0.6, meanOf(land, lay) - lv.low + under); ml = (Math.max(inner * Math.min(deep, 0.8), inner * deep - more.sunk * 1.06) + Math.max(0, built)) / 1000; high = top - lv.low + under;
  }
  const [C, R] = tiles(w, h, plate), pieces = C * R, prints = Math.ceil(pieces / onPlate(w / C, h / R, plate)), slow = prints * (high / DETAIL.resin.layer * LAYER + FIRST) / 3600;
  const outer = lay.style === 'none' ? 0 : areaOf(lay.outer), hole = lay.style === 'none' ? 0 : areaOf(lay.hole || lay.inner), plan = resin ? colourPlan(design, b).groups.length : new Set([...frame.meshes.map(m => m.role), ...roles].map(r => colors[r] || r)).size, labels = new Set(frame.meshes.map(m => m.role)).size; for (const m of frame.meshes) solid += Math.abs(volume(m));
  solid = (solid + outer * 1.8) / 1000; const hollow = (outer * 1.4 + (outer - hole) * 0.8) / 1000, changes = labels ? labels * Math.ceil(lv.text / nozzle.layer) : 0, waste = changes * k.base * 1.8 / 1000;
  const grams = solid * 1.24 + hollow * k.fill + waste * 1.2 + changes * k.tower, own = 0.12 + solid * k.solid + hollow * k.hollow + changes * k.change + waste * k.flush + 0.1 * glued(design).length;
  return { detail: 'resin', ml, high, pieces, prints, resinHours: slow, partHours: own, hours: slow + own, grams, colours: plan, most: labels + 1, changes, price: Math.max(c.atLeast, Math.ceil(c.base + ml * c.perMl + slow * c.perHour + grams * q.perGram + own * q.perHour + plan * q.perColour)) };
}
const roundOf = rings => rings.reduce((s, r) => s + r.reduce((l, p, i) => { const q = r[(i + 1) % r.length]; return l + Math.hypot(p[0] - q[0], p[1] - q[1]); }, 0), 0);
/** A resin map as an ordinary print: its names in their own colours, and every house as a block with a roof. Close up, a house has its whole roof, and its walls are counted like those of single houses. */
const plainly = (b, detail) => {
  if (!b.resin) return b; const s = b.lay.scale * (b.homes?.e || 1), near = b.lay.scale >= CLOSE[detail], prisms = [], solids = [];
  b.homes?.all.forEach((h, i) => {
    const to = b.homes.tops[i], at = Math.max(b.lv.low, to - h.h * s), flat = h.roof.shape === 'flat', cap = near && !flat ? Math.min((to - at) * 0.7, (h.roof.h || Math.min(4, h.h * 0.35)) * s) : 0.4, two = [{ role: 'wall', rings: h.rings, from: at - 0.3, to: to - cap }, { role: flat ? 'flat' : 'roof', rings: h.rings, from: to - cap, to }]; if (!near) { prisms.push(...two); return; }
    const round = roundOf(h.rings); two.forEach((p, k) => { const m = k && !flat ? 0.45 : 1; solids.push({ role: p.role, from: p.from, to: p.to, vol: h.area * (p.to - p.from) * m, side: round * (p.to - p.from) * m }); });
  });
  return { ...b, plain: true, resin: null, names: { ...b.names, meshes: b.names.items.map(i => i.parts) }, city: b.homes && { near, prisms, solids } };
};

/** {hours, grams, colours, most: in the busiest layer, changes, price, height ...} for one detail level of a built design. */
export const estimate = (design, b, config, detail = design.detail) => b.tiles ? together(design, b, t => one(ofTile(design, t), { ...t.b, used: b.used }, config, detail)) : one(design, b, config, detail);
const one = (design, b, config, detail) => detail === 'resin' ? resinCost(design, b, config) : counted(design, measure(b.resin ? { ...design, detail } : design, plainly(b, detail), detail), config, detail);
const counted = (design, m, config, detail, size = design.size) => price({ ...m, large: onH2S(design.shape, size, detail, m.most) }, config, detail);

/** The design of a tile with the colours of this one, which can be other ones than those it was built with. */
const ofTile = (design, t) => ({ ...t.design, colors: design.colors, maxColors: design.maxColors, only: design.only, resin: design.resin });
/** One tile of a picture as a piece of its own, {d, b, name}; all tiles have the same colours with the same numbers. id: its id or its name; without one, or when there is no such tile, the first. */
export const tileOf = (design, b, id) => { if (!b.tiles) return { d: design, b, name: '' }; const t = b.tiles.find(q => q.id === id || q.name === String(id).toUpperCase()) || b.tiles[0]; return { d: ofTile(design, t), b: { ...t.b, used: b.used }, name: t.name, at: t.at }; };
/** Every tile is a print of its own: hours, grams and prices are sums, and `tiles` says them for each one: [{id, name, hours, grams, price, colours}]. Tiles that are still being built count like the ones that are there. */
function together(design, b, f) {
  const all = b.tiles.map(f), k = (all.length + (b.missing || 0)) / all.length, sum = {}; for (const q of ['hours', 'grams', 'price', 'changes', 'waste', 'solid', 'hollow', 'edge', 'ml', 'pieces', 'prints', 'resinHours', 'partHours']) if (all[0][q] !== undefined) { sum[q] = all.reduce((s, e) => s + e[q], 0) * k; if (['price', 'pieces', 'prints', 'changes'].includes(q)) sum[q] = Math.round(sum[q]); }
  return { ...all[0], ...sum, high: Math.max(...all.map(e => e.high || 0)), height: Math.max(...all.map(e => e.height || 0)), layers: Math.max(...all.map(e => e.layers || 0)), most: Math.max(...all.map(e => e.most)), colours: Math.max(...all.map(e => e.colours), Object.keys(b.used).length ? colourPlan(ofTile(design, b), b).groups.length : 0), missing: b.missing || 0, tiles: all.map((e, i) => ({ id: b.tiles[i].id, name: b.tiles[i].name, hours: e.hours, grams: e.grams, price: e.price, colours: e.colours })) };
}

/** About what the same print costs k times as wide, from its estimate, without building it again. Several tiles count like so many average ones. A town changes at the scale from which its houses are drawn one by one. grown: how many times larger its land is shown; the same as k, unless there are more or fewer tiles or another piece of land. tall: how many times higher the hills and houses of a tile get on top of that. */
export const resized = (e, k, config, grown = k, tall = 1) => {
  const n = (e.tiles?.length || 1) + (e.missing || 0), c = config.price.resin; if (e.detail === 'resin') return { ...e, hours: e.hours * k * k, ml: e.ml * k * k, grams: e.grams * k * k, price: Math.max(c.atLeast * n, Math.ceil(c.base * n + (e.price - c.base * n) * k * k)) };
  const near = closeUp(e, grown), j = q => (near === !!e.near ? 1 : near ? JUMP[q] : 1 / JUMP[q]) * tall ** (q === 'hollow' ? e.town ? 0.6 : 1.05 : e.town ? 0.3 : 0.8);
  const p = price({ ...e, solid: e.solid / n * k * k, hollow: e.hollow / n * k ** 3 * j('hollow'), edge: e.edge / n * k * k, changes: Math.round(e.changes / n * k * j('changes')), waste: e.waste / n * k * j('waste') }, config, e.detail); return { ...e, hours: p.hours * n, grams: p.grams * n, price: p.price * n };
};

/** What every filament of a print weighs, {of: {number: grams}, flushed, all}. raw: what the parts of the file weigh, see files.js; tile: the id of the only tile that is meant. What is flushed at the changes of colour belongs to none of them. */
export function perColour(e, raw, tile) {
  const sum = Object.values(raw || {}).reduce((a, v) => a + v, 0), all = tile ? e?.tiles?.find(t => t.id === tile)?.grams : e?.grams; if (!sum || !all) return null;
  const lost = Math.min(0.9, (e.waste / 1000 * 1.2 + e.changes * (e.large ? large(T[e.detail]) : T[e.detail]).tower) / e.grams), of = {}; for (const k in raw) of[k] = raw[k] / sum * all * (1 - lost); return { of, flushed: all * lost, all };
}

/** Whether a town is shown so large that its houses are drawn one by one. */
const closeUp = (e, grown) => !!e.town && e.scale * grown >= CLOSE[e.detail];
/** How many mm of the picture one metre of the land is. The last ones are kept, because the page asks again and again. */
const scales = new Map(), scaleOf = d => { const k = JSON.stringify(d); if (!scales.has(k)) { if (scales.size > 7) scales.delete(scales.keys().next().value); scales.set(k, layout(d).scale); } return scales.get(k); };
/** How much of the square around it a shape covers. */
const covers = shape => SHAPES[shape].ratio * (shape === 'hexagon' ? 0.75 : shape === 'circle' ? Math.PI / 4 : 1);
/** How many times higher a tile gets when the same land is shown `more` times larger on several tiles. The ground under it stays as thick as it is. Measured in the High Tatras and in Prague, with 3 and 7 tiles. */
const higher = (e, k, more) => { if (!e.height || !e.low) return 1; const h = Math.max(1, (e.height - e.low) * k); return (e.low + h * more) / (e.low + h); };
/** What a changed design is likely to need until it is built, from the estimate e of the design `was`: as much as its tiles are more and larger. */
export function likely(e, was, d, config) {
  if (!e) return e; const n = stepsOf(was).length, N = stepsOf(d).length, k = d.size / was.size * Math.sqrt(covers(d.shape) / covers(was.shape)), m = N / n, larger = m === 1 && !e.town ? k : scaleOf(d) / scaleOf(was), grown = e.town ? larger : k, tall = m === 1 ? 1 : higher(e, k, larger / k), same = Math.abs(k - 1) < 1e-6 && (e.detail === 'resin' || !e.town || closeUp(e, grown) === !!e.near); if (m === 1 && same) return e;
  const q = same && Math.abs(tall - 1) < 0.02 ? e : resized({ ...e, large: onH2S(d.shape, d.size, e.detail, e.most) }, k, config, grown, tall), out = { ...q, exact: false, missing: 0, tiles: N > 1 ? Array.from({ length: N }, () => ({ hours: q.hours / n })) : undefined }; for (const f of ['hours', 'grams', 'price', 'ml', 'pieces', 'prints']) if (q[f] !== undefined) out[f] = q[f] * m; out.price = Math.round(out.price); return out;
}

/** Changes that make a print clearly quicker and cheaper, the mildest first: [{set, colours, size or roofs, hours, price}] */
export function savings(design, b, config) {
  const parts = b.tiles ? b.tiles.map(t => t.b) : [b]; if (parts.some(p => p.resin)) return []; const now = estimate(design, b, config), out = [], less = e => e.price <= now.price * 0.93 && now.price - e.price >= 3; if (now.hours < 8) return out; let last = now;
  // Up close, walls and roofs stand side by side in nearly every layer, so the printer changes the colour hundreds of times.
  if (parts.some(p => p.city?.near && p.city.solids.some(q => q.role === 'roof'))) { const c = colorsOf(design), one = { ...design, colors: { ...design.colors, roof: c.wall, flat: c.wall } }, e = estimate(one, b, config); if (c.roof !== c.wall && less(e)) out.push({ set: { colors: one.colors }, roofs: true, colours: e.colours, hours: e.hours, price: e.price }); }
  for (const n of [8, 6, 5, 4]) if (n < now.colours) { const e = estimate({ ...design, maxColors: n }, b, config); if (less(e) && e.price < last.price * 0.95) { out.push({ set: { maxColors: n }, colours: e.colours, hours: e.hours, price: e.price }); last = e; } }
  const s = sizesOf(design.shape).map(q => q.mm).filter(mm => mm < design.size && mm >= design.size * 0.6).at(-1);
  if (s) { const k = s / design.size, small = (d, p) => { const m = measure(d, p, design.detail); return counted(d, { ...m, solid: m.solid * k * k, hollow: m.hollow * k ** 3, edge: m.edge * k * k, changes: Math.round(m.changes * k), waste: m.waste * k }, config, design.detail, s); }, e = b.tiles ? together(design, b, t => small(ofTile(design, t), { ...t.b, used: b.used })) : small(design, b); if (less(e)) out.push({ set: { size: s }, size: s, hours: e.hours, price: e.price }); }
  return out;
}
export { printers, printersFor } from './printers.js';
/** How many colours the busiest layer has: the more there are, the bigger the tower beside the piece. */
export const busiest = (design, b) => b.tiles ? Math.max(...b.tiles.map(t => busiest(ofTile(design, t), { ...t.b, used: b.used }))) : b.resin ? new Set(b.frame.meshes.map(m => m.role)).size + 1 : Math.max(1, ...layersOf(design, b, colourPlan(design, b), b.lay.D.layer).map(s => s.size));
export { usedRoles };
