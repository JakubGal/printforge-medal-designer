// How long a print takes, how much filament it needs and what it costs, before anything is sliced.
// The numbers were fitted to real slices of finished prints (see test/README.md).
import { DETAIL, SIZES, rgb } from './design.js';
import { usedRoles, colourPlan } from './picture.js';
import { stacked } from './terrain.js';

/** Which filaments each layer needs, from the heights where the colours of a design lie. */
function layersOf(design, b, plan, L) {
  const { land, lv, lay, names, frame, city } = b, top = Math.max(land.gr.top + lv.route, ...frame.prisms.map(p => p.to), ...(city?.prisms || []).map(p => p.to), ...names.items.flatMap(i => i.parts.map(p => p.to))), n = Math.ceil(top / L) + 1, sets = Array.from({ length: n }, () => new Set());
  const mark = (role, a, c) => { const s = plan.at[role]?.slot; if (!s) return; for (let i = Math.max(0, Math.floor(a / L + 0.5)); i < Math.min(n, Math.ceil(c / L - 0.5 + 0.02)); i++) sets[i].add(s); };
  for (const p of frame.prisms) mark(p.role, p.plate ? 0 : lv.rim, p.to); for (const p of city?.prisms || []) mark(p.role, Math.max(lv.low - 0.8, p.from), p.to); for (const i of names.items) for (const p of i.parts) mark(p.role, Math.max(lv.rim, p.from), p.to);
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

/** What has to be printed: volume, walls of buildings, layers, colour changes and the filament they flush. */
function measure(design, b, detail) {
  const D = DETAIL[detail], L = D.layer, plan = colourPlan(design, b), sets = layersOf(design, b, plan, L), { lay, lv, land, city } = b, { G } = land.gr, Z = land.gr.H ? stacked(G, land.gr.H, land.gr.lv.low, land.gr.step) : land.gr.Z;
  // like the slicer: a layer starts with the colour the last one ended with, and the next colour is the one that flushes least
  const hues = plan.groups.map(g => g.color), cost = hues.map(p => hues.map(q => flush(p, q, T[detail].base))); let changes = 0, waste = 0, last = 0; for (const s of sets) { if (!s.size) continue; const left = new Set(s); if (last) left.delete(last); else { last = Math.min(...s); left.delete(last); } while (left.size) { let next = 0, least = Infinity; for (const q of left) if (cost[last - 1][q - 1] < least) { least = cost[last - 1][q - 1]; next = q; } changes++; waste += least; last = next; left.delete(next); } }
  const areaOf = p => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return Math.abs(a / 2); };
  const outer = lay.style === 'none' ? 0 : areaOf(lay.outer), inner = areaOf(lay.inner); let sum = 0, n = 0, slope = 0;
  for (let j = 1; j < G.ny - 1; j++) for (let i = 1; i < G.nx - 1; i++) { const o = j * G.nx + i; sum += Z[o]; n++; slope += Math.hypot(1, (Z[o + 1] - Z[o - 1]) / 2 / G.g, (Z[o + G.nx] - Z[o - G.nx]) / 2 / G.g); }
  const mean = sum / n, skin = slope / n, rim = lay.style === 'none' ? 0 : lv.rim, floor = 0.8, roof = 1.0, solid = Math.max(0, outer - inner) * Math.min(rim, floor + roof) + inner * (floor + skin * roof), hollow = Math.max(0, outer - inner) * Math.max(0, rim - floor - roof) + inner * Math.max(0, mean - floor - roof);
  let built = 0, edge = 0; for (const p of city?.prisms || []) { const h = p.to - Math.max(p.from, lv.low); for (const r of p.rings) { let a = 0, per = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; per += Math.hypot(r[i][0] - r[j][0], r[i][1] - r[j][1]); } built += a / 2 * h; edge += per * h; } }
  return { solid: solid + Math.max(0, built) * 0.9, hollow, edge, changes, waste, colours: plan.groups.length, layers: sets.length, height: sets.length * L };
}
// Fitted to twelve sliced prints (Bambu Lab A2L with a 0.4 mm nozzle, H2S with 0.2 mm, 10 % infill), see test/README.md: hours and grams are met within about 5 %.
// Hours per cm³ (solid parts, the hollow inside, flushed filament), per 1000 mm² of building walls and per colour change; fill and tower: grams per hollow cm³ and per change;
// base: what the nozzle flushes at least, in mm³. A 0.2 mm nozzle pushes about 2 mm³ a second, which is why fine detail takes so long.
const T = {
  standard: { base: 92, solid: 0.0301, hollow: 0.0028, edge: 0.107, change: 0.0186, flush: 0.02, fill: 0.079, tower: 0.037 },
  fine: { base: 145, solid: 0.139, hollow: 0.012, edge: 0.2525, change: 0.0314, flush: 0.139, fill: 0.05, tower: 0.049 },
};
function price(m, config, detail) {
  const c = config.price[detail], k = T[detail], solid = m.solid / 1000, hollow = m.hollow / 1000, waste = m.waste / 1000;
  const grams = solid * 1.24 + hollow * k.fill + waste * 1.2 + m.changes * k.tower, hours = 0.12 + solid * k.solid + hollow * k.hollow + m.edge / 1000 * k.edge + m.changes * k.change + waste * k.flush;
  return { ...m, detail, hours, grams, price: Math.max(c.atLeast, Math.ceil(c.base + grams * c.perGram + hours * c.perHour + m.colours * c.perColour)) };
}

/** {hours, grams, colours, changes, price, height ...} for one detail level of a built design. */
export const estimate = (design, b, config, detail = design.detail) => price(measure(design, b, detail), config, detail);

/** Changes that make a print clearly quicker and cheaper, the mildest first: [{set, colours or size, hours, price}] */
export function savings(design, b, config) {
  const now = estimate(design, b, config), out = [], less = e => e.price <= now.price * 0.93 && now.price - e.price >= 3; if (now.hours < 8) return out; let last = now;
  for (const n of [8, 6, 5, 4]) if (n < now.colours) { const e = estimate({ ...design, maxColors: n }, b, config); if (less(e) && e.price < last.price * 0.95) { out.push({ set: { maxColors: n }, colours: e.colours, hours: e.hours, price: e.price }); last = e; } }
  const s = SIZES.map(q => q.mm).filter(mm => mm < design.size && mm >= design.size * 0.6).at(-1);
  if (s) { const k = s / design.size, m = measure(design, b, design.detail), e = price({ ...m, solid: m.solid * k * k, hollow: m.hollow * k ** 3, edge: m.edge * k * k, changes: Math.round(m.changes * k), waste: m.waste * k }, config, design.detail); if (less(e)) out.push({ set: { size: s }, size: s, hours: e.hours, price: e.price }); }
  return out;
}
const PLATES = [[180, 180, 'Bambu Lab A1 mini'], [220, 220, 'Creality Ender-3'], [250, 210, 'Prusa MK4S'], [256, 256, 'Bambu Lab A1, P1 and X1'], [330, 320, 'Bambu Lab A2L, H2S and H2D'], [360, 360, 'Prusa XL']];
/** Which printers are big enough. With several colours, the slicer also needs room for a small tower. */
export function plates(w, h, colours, corners = true) {
  const t = colours > 1 ? corners ? 24 : 42 : 2, ok = PLATES.filter(([W, H]) => (w + 2 <= W && h + t <= H) || (w + t <= W && h + 2 <= H) || (h + 2 <= W && w + t <= H)); if (!ok.length) return 'Too big for one print plate of a home printer.';
  return ok.length === PLATES.length ? 'Fits every common home printer.' : `Needs a print plate like the ${ok.slice(0, 2).map(p => p[2]).join(', or the ')}${ok.length > 2 ? ', or bigger' : ''}.`;
}
export { usedRoles };
