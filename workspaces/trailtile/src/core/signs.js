// Where the names stand on the map and what carries them. The map is laid out in small squares that are added up once, so that four numbers tell
// how much of a box is covered by houses, water, the run ...: that way thousands of spots are compared for every name.
import { setLine, stack, minCap, printable, ringsOf, place } from './text.js';
import { heightAt, plateOf, within } from './terrain.js';
import { contrast, glued, signOf, ROLE_IDS } from './design.js';
import { buildingScale, rise } from './city.js';
import { joined } from './features.js';
import { fill, distance2 } from './raster.js';
import { isClose } from './layout.js';

const ID = Object.fromEntries(ROLE_IDS.map((r, i) => [r, i + 1])), LEAN = 0.17;      // how much the names of water lean, as on paper maps
const TURN = 0.36, CALM = 0.3, STEP = 1.1;      // how far a name may turn along a slope (radians); up to where its letters stand on the bare ground, and how deep a shelf for them may be dug into it (both in letter heights)
export const SIGN = 1;         // how deep a sign that is glued into a resin map stands in its pocket
/** How many names a map gets by itself: the few that matter. A resin city and a map of a few houses get none, so nothing stands in front of what they are made for. tags: how many buildings that stand out carry their name, which takes some of the room. */
export const suggested = (design, lay, tags = 0) => {
  const S = lay.innerW, fine = lay.D.id !== 'standard', city = design.style === 'city', less = n => tags ? Math.max(Math.min(n, city ? 0 : 3), n - tags) : n; if (city && (lay.D.parts || isClose(design, lay))) return 0;
  if (city) return less(S < 70 ? 0 : S < 95 ? 1 : S < (fine ? 125 : 165) ? 2 : S < (fine ? 160 : 235) ? 3 : S < (fine ? 205 : 290) ? 4 : 5);
  const more = design.border ? 1.5 : 1; return less(Math.round(Math.max(0, Math.min((fine ? 8 : 6) * more, (S - (fine ? 40 : 45)) / (fine ? 28 : 42) * more)) * (design.style === 'line' ? 0.6 : 1)));      // a country has more towns that everybody knows
};

/** The spot nearest to (x, y) where a box of w x h lies wholly on the map: every edge of the map pushes it inwards. Null when the map is too small for it. */
export function keepIn(ring, x, y, w, h, pad = 1.3) {
  for (let k = 0; k < 40; k++) {
    let far = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [ax, ay] = ring[j], [bx, by] = ring[i], l = Math.hypot(bx - ax, by - ay); if (l < 1e-6) continue;
      const nx = (ay - by) / l, ny = (bx - ax) / l, d = (x - ax) * nx + (y - ay) * ny + Math.min(0, nx * w) + Math.min(0, ny * h) - pad;      // d < 0: the corner next to this edge hangs over it
      if (d < 0) { x -= nx * d; y -= ny * d; far = Math.max(far, -d); }
    }
    if (far < 0.02) return [x, y];
  }
  return null;
}

// ------------------------------------------------------------------ the chart
const lo = (v, n) => v <= 0 ? 0 : v >= n ? n : v | 0, hi = (v, n) => v <= 0 ? 0 : v >= n ? n : Math.ceil(v);
/** The map in small squares. */
function grid(lay, cell) {
  const [x0, y0, x1, y1] = lay.box, W = Math.ceil((x1 - x0) / cell), H = Math.ceil((y1 - y0) / cell), V = W + 1, to = r => r.map(p => [(p[0] - x0) / cell, (p[1] - y0) / cell]);
  const span = (a, b, c, d) => [lo((a - x0) / cell, W), lo((b - y0) / cell, H), hi((c - x0) / cell, W), hi((d - y0) / cell, H)];
  return {
    W, H, cell, n: W * H, x: i => x0 + (i % W + 0.5) * cell, y: i => y0 + ((i / W | 0) + 0.5) * cell, span,
    at: (x, y) => { const i = Math.floor((x - x0) / cell), j = Math.floor((y - y0) / cell); return i < 0 || j < 0 || i >= W || j >= H ? -1 : j * W + i; },
    mask: (rings, m = new Uint8Array(W * H), v = 1) => { if (rings?.length) fill(m, W, H, rings.map(to), v); return m; },
    /** Adds a layer up. The answer tells which share of a box it covers. */
    sum(m) {
      const s = new Float64Array(V * (H + 1)); for (let y = 0, q = 0; y < H; y++) for (let x = 0, r = 0, o = (y + 1) * V + 1; x < W; x++, q++, o++) { r += m[q]; s[o] = s[o - V] + r; }
      return (a, b, c, d) => { const i = lo((a - x0) / cell, W), j = lo((b - y0) / cell, H), k = hi((c - x0) / cell, W), l = hi((d - y0) / cell, H), n = (k - i) * (l - j); return n > 0 ? (s[l * V + k] - s[j * V + k] - s[l * V + i] + s[j * V + i]) / n : 0; };
    },
  };
}
const charts = new WeakMap(), NONE = [], ALL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
/** Everything about a map that does not change with its names. Kept as long as the ground is the same one. */
function chart(design, lay, gr, houses, paint, places, deck, list) {
  const was = charts.get(gr); if (was && (was.houses === houses || !was.houses.length && !houses.length) && was.paint === paint && was.places === places && was.list === list) return was.v;
  const S = lay.innerW, city = design.style === 'city', C = grid(lay, Math.max(0.4, S / (lay.D.rough ? 200 : 420))), { W, H, n } = C, cell = C.cell, clear = lay.D.line * design.routeWidth / 2 + (lay.D.id === 'standard' ? 0.7 : 0.5);
  const ground = gr.H ? (x, y) => plateOf(heightAt(gr.G, gr.H, x, y), gr.lv.low, gr.step) : (x, y) => heightAt(gr.G, gr.Z, x, y), z = new Float32Array(n), inside = C.mask([lay.inner]), off = new Uint8Array(n), run = new Uint8Array(n); for (let i = 0; i < n; i++) { z[i] = ground(C.x(i), C.y(i)); off[i] = inside[i] ? 0 : 1; }
  for (const l of lay.route) for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i], k = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / cell) || 1; for (let q = 0; q <= k; q++) { const x = a[0] + (b[0] - a[0]) * q / k, y = a[1] + (b[1] - a[1]) * q / k, [i0, j0, i1, j1] = C.span(x - clear, y - clear, x + clear, y + clear); for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) run[j * W + i] = 1; } }
  // names keep off the border, and none hangs over the edge of the land
  const stamp = (rs, m, r) => { for (const l of rs || []) for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const a = l[j], b = l[i], k = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / cell) || 1; for (let q = 0; q < k; q++) { const x = a[0] + (b[0] - a[0]) * q / k, y = a[1] + (b[1] - a[1]) * q / k, [i0, j0, i1, j1] = C.span(x - r, y - r, x + r, y + r); for (let v = j0; v < j1; v++) for (let u = i0; u < i1; u++) m[v * W + u] = 1; } } };
  stamp(gr.border, run, 0.4); stamp(gr.land, off, 0.3); stamp(gr.shore, off, 0.2);
  const role = new Uint8Array(n); if (paint) for (let i = 0; i < n; i++) role[i] = paint.data[Math.max(0, Math.min(paint.H - 1, (C.y(i) - paint.y0) / paint.px | 0)) * paint.W + Math.max(0, Math.min(paint.W - 1, (C.x(i) - paint.x0) / paint.px | 0))];
  // the houses: how much of a square they cover and how high they stand there
  const built = new Float32Array(n), top = new Float32Array(n), of = new Int32Array(n), sc = houses.length ? { s: lay.scale, ...buildingScale(houses, lay, design) } : null;
  houses.forEach((b, k) => {
    const up = rise(b.h, b.area, sc, b.part), r = b.rings[0]; if (b.area < 1.5 * cell * cell) { const i = C.at(r[0][0], r[0][1]); if (i >= 0) { built[i] = Math.min(1, built[i] + b.area / (cell * cell)); top[i] = Math.max(top[i], up); of[i] ||= k + 1; } return; }
    C.mask(b.rings, of, k + 1);
  });
  for (let i = 0; i < n; i++) if (of[i] && !built[i]) { const b = houses[of[i] - 1]; built[i] = 1; top[i] = rise(b.h, b.area, sc, b.part); }
  // buildings people know: nothing may stand on them, whether they carry a name or not
  const worth = new Float32Array(n); for (const p of places) if (p.fame > 0.12 && p.ring?.length) { const m = C.mask(p.ring), v = Math.min(1, p.fame); for (let i = 0; i < n; i++) if (m[i] && v > worth[i]) worth[i] = v; }
  if (city) for (const c of list) if (c.kind === 'sight' && c.fame > 0.3 && c.sub !== 'square') { const i = C.at(...c.at), k = i < 0 ? 0 : of[i], v = c.fame * 0.8, r = c.sub === 'castle' && c.fame > 0.5 ? 45 * lay.scale : 0.8; if (k) for (let j = 0; j < n; j++) if (of[j] === k && worth[j] < v) worth[j] = v; const [i0, j0, i1, j1] = C.span(c.at[0] - r, c.at[1] - r, c.at[0] + r, c.at[1] + r); for (let q = j0; q < j1; q++) for (let p = i0; p < i1; p++) if (worth[q * W + p] < v) worth[q * W + p] = v; }
  if (deck?.length) { const m = C.mask(deck); for (let i = 0; i < n; i++) if (m[i]) worth[i] = Math.max(worth[i], 0.5); }
  // the mountains: how steep the ground is, and what cannot be seen from the lower edge of the piece because something higher stands before it
  let rough = null, hid = null; if (!gr.flat) {
    rough = new Float32Array(n); hid = new Uint8Array(n); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; rough[i] = Math.hypot(z[y * W + Math.min(W - 1, x + 1)] - z[y * W + Math.max(0, x - 1)], z[Math.min(H - 1, y + 1) * W + x] - z[Math.max(0, y - 1) * W + x]) / (2 * cell); }
    // what hides behind higher ground for somebody who looks from the front, and for the first view of the page, a little from the left
    for (const lean of [0, 0.25]) for (let x0 = -Math.ceil(H * lean); x0 < W; x0++) { let sky = -1e9; for (let y = 0; y < H; y++) { const x = Math.round(x0 + y * lean); if (x < 0 || x >= W) continue; const i = y * W + x, h = z[i] + y * cell * 0.85; if (sky > h + 0.8) hid[i] = 1; else if (inside[i]) sky = Math.max(sky, h); } }
  }
  const wide = (m, r) => { const d = distance2(W, H, i => !m[i]), core = distance2(W, H, i => d[i] > r * r); return m.map((v, i) => v && core[i] <= (r + 1) * (r + 1) ? 1 : 0); };      // without everything narrower than 2 r
  const has = (...r) => { const m = new Uint8Array(n), l = r.map(k => ID[k]); for (let i = 0; i < n; i++) if (l.includes(role[i])) m[i] = 1; return m; };
  const wet = has('water'), dry = gr.shore && C.mask(gr.shore); if (dry) for (let i = 0; i < n; i++) if (!dry[i]) wet[i] = 0;      // as on every map the towns on the coast have their names in the sea
  const v = { ...C, ground, z, run, role, top, of, wet, off: C.sum(off), route: C.sum(run), built: C.sum(built), full: built, worth: C.sum(worth), water: C.sum(wet), green: C.sum(has('green')), woods: C.sum(has('forest', 'forest2', 'green')), road: C.sum(has('road', 'flat')), rough: rough && C.sum(rough), mean: C.sum(z), hid: hid && C.sum(hid), known: worth, deep: null, lake: city ? () => 0 : C.sum(wide(wet, 0.9 / cell)) };
  charts.set(gr, { houses, paint, places, list, v }); return v;
}

// ------------------------------------------------------------------ the names on it
/**
 * Places the names. Returns [{id, text, x, y, w, h, parts, plate ...}] in mm, see builder.js.
 * The names a map gets by itself are placed first and as if nobody had touched them; only then what somebody switched off goes, and what was moved or added finds its place. So one change never moves another name.
 * When somebody wanted more names than there are, `short` of the answer says why: 'room' or 'list', because the map knows no more places.
 * feet: the boxes of buildings that stand out, which no name may cover, high: how tall they are; places: the buildings with their outlines and how well they are known; deck: the bridges.
 */
export function placeNames(design, lay, gr, list, font, houses = [], paint = null, inks = [], { feet = NONE, high = NONE, places = NONE, deck = null } = {}) {
  const N = design.names, D = lay.D, S = lay.innerW, city = design.style === 'city', kind = signOf(design, D), signs = !!D.parts && glued(design).includes('names'), least = (signs ? lay.F : D).text, layer = v => Math.round(v / D.layer) * D.layer;
  const free = !city && kind === 'plain', title = design.title.trim().toLowerCase(), upper = N.caps ?? true, gone = new Set((N.hide || []).map(h => h.toLowerCase())), out = [], C = chart(design, lay, gr, houses, paint, places, deck, list), near = D.id === 'standard' ? 1.2 : 0.8, mk = D.id === 'standard' ? 2.4 : 1.5, up = gr.lv.names;
  const bit = r => inks[ID[r] - 1] ?? 7, carry = city ? 'ground' : 'low', inkOn = r => bit(r) & 1 ? 'names' : bit(r) & 2 ? 'frame' : '';
  // where a town leaves the ground free and in one colour, the letters need no base
  const bare = (a, b, r, u) => kind === 'low' && N.sign === null && city && !C.built(a, b, r, u) && !faint[0](a, b, r, u) && ((p, w) => Math.max(p, w, 1 - p - w - C.road(a, b, r, u)) > 0.88)(C.green(a, b, r, u), C.water(a, b, r, u));
  // which part of a text could not be read on the colours below it: in its own colour, and in the colour of the frame
  const faint = [1, 2, 4].map(b => { const bad = ROLE_IDS.map(r => bit(r) & b ? 0 : 1); if (!paint || !bad.includes(1)) return () => 0; const m = new Uint8Array(C.n); for (let i = 0; i < C.n; i++) m[i] = C.role[i] && bad[C.role[i] - 1] ? 1 : 0; return C.sum(m); });
  const alike = free && !!design.border && faint[0](...lay.box) > 0.05;      // on the map of a country all names look the same: when some of them need the thin outline, all have it
  // in a resin map letters are part of the map itself, so none can stand where a coloured part drops in
  const sunk = D.parts && !signs ? glued(design) : [], pit = sunk.length && paint ? C.sum(C.role.map((r, i) => sunk.includes('water') && r === ID.water || sunk.includes('green') && [ID.forest, ID.forest2, ID.green].includes(r) || sunk.includes('route') && C.run[i] ? 1 : 0)) : null;
  const span = (a, b, c, d) => { let l = 1e9, h = -1e9; const [i0, j0, i1, j1] = C.span(a, b, c, d); for (let j = j0; j < Math.max(j1, j0 + 1); j++) for (let i = i0; i < Math.max(i1, i0 + 1); i++) { const v = C.z[Math.min(C.n - 1, j * C.W + i)]; if (v < l) l = v; if (v > h) h = v; } return [l, h]; };
  // a text is only as readable as its worst part: the mean of all its columns, and more for the worst n side by side
  const judge = (v, n, w) => { let m = 0; for (let i = n - 1; i < v.length; i++) { let s = 0; for (let k = 0; k < n; k++) s += v[i - k]; m = Math.max(m, s); } return v.reduce((s, q) => s + q, 0) / v.length + m / n * w; };
  // how uneasy level letters would look on a slope, in letter heights: the ground that falls away under a letter turns it into a tower, and neighbours at different heights dance
  const steep = (x, y, w, h, cap, rows) => { if (gr.flat) return 0; const n = Math.max(3, Math.round(w / cap / 0.8)), s = new Array(n).fill(0); for (let r = 0; r < rows; r++) { const y0 = r ? y + h - cap : y; let last = null; for (let i = 0; i < n; i++) { let l = 1e9, t = -1e9; for (const u of [0.1, 0.5, 0.9]) for (const v of [0, 0.5, 1]) { const z = C.ground(x + w * (i + u) / n, y0 + cap * v); if (z < l) l = z; if (z > t) t = z; } s[i] = Math.max(s[i], ((t - l) + (last === null ? 0 : Math.abs(t - last))) / cap / 1.5); last = t; } } return judge(s, 2, 0.45); };
  // how much of a text would hide behind a mountain when the piece is seen from its lower edge
  const behind = (x, y, w, h) => { if (!C.hid) return 0; const v = []; for (let i = 0; i < 9; i++) v.push(C.hid(x + w * i / 9, y + h * 0.2, x + w * (i + 1) / 9, y + h * 0.5)); return judge(v, 2, 0.5); };
  // how high the houses right in front of a sign rise over it, for somebody who sits before the piece
  const fence = b => { if (!houses.length) return 0; const [i0, , i1] = C.span(...b), j1 = C.span(...b)[1], v = []; for (let i = i0; i < i1; i++) { let t = 0; for (let j = j1 - 1, d = 0; j >= 0 && d < 7; j--, d += C.cell) t = Math.max(t, C.top[j * C.W + i] - d * 0.85); v.push(t); } v.sort((p, q) => p - q); return v[Math.floor(v.length * 0.8)] || 0; };
  const veiled = b => feet.reduce((m, q, i) => { const r = (high[i] || 0) * 0.84; return b[3] <= q[3] || b[1] >= q[3] + r ? m : Math.max(m, Math.max(0, Math.min(b[2], q[2] + r * 0.25) - Math.max(b[0], q[0])) / (b[2] - b[0]) * Math.min(1, (q[3] + r - b[1]) / (b[3] - b[1]))); }, 0);
  let rivals = [], pins = []; const placed = new Set(); const boxes = feet.map(b => b.slice()), hit = (a, b, c, d) => boxes.some(q => a < q[2] && c > q[0] && b < q[3] && d > q[1]), tight = (a, b, c, d) => boxes.some(q => a < q[2] && c > q[0] && b < q[3] + (q[4] || 0) && d > q[1]), held = (id, a, b, c, d) => pins.some(q => q[4] !== id && a < q[2] && c > q[0] && b < q[3] && d > q[1]);

  /** A line of letters with the middle of each one, counted from the middle of the line. */
  const rowOf = l => ({ cap: l.cap, width: l.width, hi: l.top - l.cap / 2, lo: l.bottom - l.cap / 2, letters: l.letters.map(q => { const ys = q.rings.flatMap(r => r.map(p => p[1] - l.cap / 2)); return { m: q.x + q.w / 2 - l.width / 2, w: q.w, hi: Math.max(l.cap / 2, ...ys), lo: Math.min(-l.cap / 2, ...ys), rings: q.rings.map(r => r.map(p => [p[0] - q.x - q.w / 2, p[1] - l.cap / 2])) }; }) });
  /** Lines below each other: how far down each one stands, and from where to where its shelf goes, counted from the middle of the first line. */
  const below = (l, cap) => { const edge = Math.max(cap * 0.3, 0.7), o = l.map(q => ({ ...q, down: 0 })); for (let i = 1; i < o.length; i++) o[i].down = o[i - 1].down + Math.max((o[i - 1].cap + o[i].cap) / 2 + Math.max(cap * 0.46, least * 1.6), o[i].hi - o[i - 1].lo + least * 1.5); return o.map((q, i) => ({ ...q, v1: i ? (q.hi - q.down + o[i - 1].lo - o[i - 1].down) / 2 : q.hi + edge, v0: i < o.length - 1 ? (q.lo - q.down + o[i + 1].hi - o[i + 1].down) / 2 : q.lo - q.down - edge, m: q.width / 2 + Math.max(cap * 0.42, 0.9) })); };
  /** How high a peak is, in the units of the map. */
  const highText = c => String(Math.round(c.ele * (design.units === 'mi' ? 3.28084 : 1)));
  /** What a name says, how big, on what, and in which forms: on one line or on two. */
  const word = c => {
    const s = printable(font, (upper ? c.name.toLocaleUpperCase() : c.name) + (!free && N.heights && c.ele && c.kind === 'peak' ? ' ' + highText(c) : '')); if (!s.trim()) return null;
    const small = Math.max(minCap(font, s, least), minCap(font, /\d/.test(s) ? ALL + '0123456789' : ALL, least)), cap = Math.max(small, S * (c.stand === 'tour' ? 0.0115 : c.kind === 'peak' && free ? 0.0145 : 0.0125) * N.size, D.parts && !signs && city ? 2.4 : 0, N.size > 1 ? small * N.size : 0), words = s.split(' '), water = c.kind === 'lake' && kind === 'plain', plate = kind === 'low' || kind === 'slim', px = plate ? cap * 0.5 : 0, py = plate ? cap * 0.4 : 0;
    const tail = !free && c.kind === 'peak' && c.ele && N.heights && words.length > 1 ? words.length - 1 : 0, long = n => Math.max(words.slice(0, n).join(' ').length, words.slice(n).join(' ').length), half = words.length > 1 && s.length > (tail ? 19 : 10) ? words.slice(1).map((_, i) => i + 1).reduce((a, b) => long(b) < long(a) ? b : a) : 0;
    const forms = [...new Set([0, tail, half, ...(N.move[c.id]?.[2] ? [Math.min(N.move[c.id][2], words.length - 1)] : [])])].map(n => ({ cut: n, base: (free ? Math.max(0, s.length - 16) * 0.05 : 0) + (!n ? 0 : n === tail ? 0.22 : tail ? 0.6 : 0.3), l: slant(stack((n ? [words.slice(0, n), words.slice(n)] : [words]).map(q => setLine(font, q.join(' '), cap, least, cap * 0.03)), least), water ? LEAN : 0) }));
    // on relief the height of a peak is a line of its own, a little smaller
    if (free) { const low = Math.max(cap * 0.82, minCap(font, '0123456789', least)), ele = N.heights && c.ele && c.kind === 'peak' && low < cap * 1.1 ? rowOf(setLine(font, highText(c), low, least, low * 0.06)) : null; for (const f of forms) { const l = (f.cut ? [words.slice(0, f.cut), words.slice(f.cut)] : [words]).map(q => rowOf(slant(setLine(font, q.join(' '), cap, least, cap * 0.05), water ? LEAN : 0))); f.rows = below(l, cap); f.more = ele && !f.cut ? below([...l, ele], cap) : null; } }
    return { s, cap, px, py, plate, water, forms };
  };
  const tops = new Map(), spot = c => { if (c.kind !== 'peak' || city || gr.flat) return c.at; let p = tops.get(c); if (!p) { const [x, y] = c.at; let best = height(c.at) + 0.05; p = c.at; for (let r = C.cell; r <= 2; r += C.cell) for (let i = 0; i < 16; i++) { const q = [x + r * Math.cos(i * Math.PI / 8), y + r * Math.sin(i * Math.PI / 8)], z = height(q) - r * 0.1; if (z > best && within(lay.inner, q[0], q[1], 1)) { best = z; p = q; } } tops.set(c, p); } return p; };
  const feetOf = new Map();
  /** What the place itself takes on the map: its box, and for a lake, a park or a square its whole area. */
  const footOf = c => {
    const [x, y] = spot(c), dot = m => [x - m, y - m, x + m, y + m], mark = marked(c), had = feetOf.get(c); if (had) return had; let box = dot(mark ? mk * 0.62 : 0.3), area = null;
    if (c.stand && c.r) box = [x - c.r.rx, y - c.r.ry, x + c.r.rx, y + c.r.ry]; else if (c.ring) { const m = C.mask([c.ring]); area = C.sum(m); const xs = c.ring.map(p => p[0]), ys = c.ring.map(p => p[1]); box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; } else if (c.kind === 'lake' && !c.lines) box = dot(D.stream);
    else if (city && c.kind === 'sight') { const i = C.at(x, y), h = i >= 0 && C.of[i] ? houses[C.of[i] - 1] : null; if (h) { const xs = h.rings[0].map(p => p[0]), ys = h.rings[0].map(p => p[1]), b = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; if (Math.max(b[2] - b[0], b[3] - b[1]) < S * 0.12) box = [Math.min(b[0], x - 0.3), Math.min(b[1], y - 0.3), Math.max(b[2], x + 0.3), Math.max(b[3], y + 0.3)]; } }
    const f = { box, area }; feetOf.set(c, f); return f;
  };
  /** A sign or a mark stands at a place only where there is something to mark: peaks, huts, sights in the open, own places. */
  function marked(c) { return c.kind === 'peak' ? 'peak' : c.kind === 'saddle' || c.kind === 'sight' && (!city || !C.full[Math.max(0, C.at(...c.at))]) || c.kind === 'own' && c.dot || c.kind === 'place' && !city ? 'dot' : ''; }

  /** The straight way from a sign to its place, or null if houses, the run or another name are in between. own: the boxes of the name itself. */
  function lead(b, box, own = NONE) { const e = way(b, box), m = Math.ceil(e.far / C.cell), rest = boxes.filter(q => !own.includes(q)); for (let k = 0; k < m; k++) { const x = e.from[0] + (e.to[0] - e.from[0]) * k / m, y = e.from[1] + (e.to[1] - e.from[1]) * k / m, i = C.at(x, y); if (i < 0 || C.run[i] || C.full[i] > 0.15 && k < m - 1 || rest.some(q => x > q[0] - 0.8 && x < q[2] + 0.8 && y > q[1] - 0.8 && y < q[3] + 0.8)) return null; } return e; }
  /** The thin line from a name in a town to a place that is not right beside it, or null. */
  function tie(c, t, b, own) { const F = footOf(c); return city && !D.parts && !c.lines && !F.area && way(b, F.box).far > t.cap * 1.3 ? lead(b, F.box, own) : null; }

  /** What a spot costs, or Infinity. x, y: the lower left corner of the letters. rough: only what four numbers tell. */
  const price = (c, t, form, F, x, y, { rough = false, free = false } = {}) => {
    const { l } = form, w = l.width, h = l.height, a = x - t.px, b = y - t.py, r = x + w + t.px, u = y + h + t.py, [fa, fb, fc, fd] = F.box, air = Math.max(1.2, t.cap * 0.55);
    if (a - 1 < lay.box[0] || b - 1 < lay.box[1] || r + 1 > lay.box[2] || u + 1 > lay.box[3] || C.off(a - 1, b - 1, r + 1, u + 1) > 0 || pit && pit(a - 0.3, b - 0.3, r + 0.3, u + 0.3) > 0) return Infinity; const on = C.route(a, b, r, u); if (on > 0 && !free || held(c.id, a, b, r, u)) return Infinity; if (hit(a - 1.2, b - air, r + 1.2, u + air)) return Infinity;
    // how far from its place, and on which side of it
    let cost = form.base + on * 4; const own = F.area ? F.area(a, b, r, u) : 0, gx = Math.max(fa - r, a - fc, 0), gy = Math.max(fb - u, b - fd, 0), away = Math.hypot(gx, gy);
    if (own > 0.985) cost += Math.hypot((a + r - fa - fc) / 2 / Math.max(4, fc - fa), (b + u - fb - fd) / 2 / Math.max(4, fd - fb)) * 0.3 - 0.05;
    else if (F.area && away < near) cost += 0.45 + (own > 0.02 ? 0.25 : 0); else if (away < near * 0.95) return Infinity;
    else { const mx = (fa + fc) / 2, my = (fb + fd) / 2; cost += Math.max(0, away - t.cap * 0.7) / S * (F.area ? 14 : city ? 3.5 : 9) + (F.area ? 0.35 : 0); if (gx > 0 && gy > 0) cost += 0.3; else if (gy > 0) { const o = Math.abs((a + r) / 2 - mx) / ((r - a) / 2); cost += (u < my ? 0 : 0.12) + 0.25 * o * o; } else { const o = Math.abs((b + u) / 2 - my) / ((u - b) / 2 + (fd - fb) / 2); cost += (a > mx ? 0.12 : 0.18) + 0.2 * o * o; } }
    if (away > near && !F.area) { const e = way([a, b, r, u], F.box), m = Math.ceil(e.far / C.cell); for (let k = 1; k < m; k++) { const i = C.at(e.from[0] + (e.to[0] - e.from[0]) * k / m, e.from[1] + (e.to[1] - e.from[1]) * k / m); if (i >= 0 && C.run[i]) { cost += 0.55; break; } } }
    for (const [ox, oy, id] of rivals) if (id !== c.id) { const d = Math.hypot(Math.max(a - ox, ox - r, 0), Math.max(b - oy, oy - u, 0)); if (d < 0.6) cost += 0.7; else if (d < away + 0.6) cost += 0.4; }
    if (c.lines) { let d = 1e9; for (const [sx, sy] of c.spots) d = Math.min(d, Math.hypot(Math.max(a - sx, sx - r, 0), Math.max(b - sy, sy - u, 0))); cost += d / S * 6; }
    const area = (r - a) * (u - b), known = C.worth(a - 0.4, b - 0.4, r + 0.4, u + 0.4); if (known) cost += 0.5 + known * area * 0.25;
    if (city) {
      const full = C.built(a, b, r, u), wet = C.water(a, b, r, u), park = C.green(a, b, r, u); cost += full * 3.4 + C.road(a, b, r, u) * 0.25 + (c.kind === 'lake' ? 0 : 1.6 * wet * (1 - wet) + wet * 0.1) + park * (1 - park) * 0.4 + Math.max(0, (r - a) / S - 0.32) * 2.4; if (rough) return cost + (C.rough ? C.rough(a, b, r, u) * t.cap * 0.25 : 0);
      const [l0, h0] = span(a, b, r, u), open = bare(a, b, r, u); form.tall = open ? steep(x, y, w, h, t.cap, form.cut ? 2 : 1) : 0; if (away > t.cap * 1.3 && !F.area && !c.lines) cost += lead([a, b, r, u], F.box) ? 0.1 : 0.3 + away / S * 4; cost += (open ? form.tall * 0.5 : Math.max(0, h0 - l0 - 0.3) * 0.3 + 0.08) + Math.min(1.5, fence([a, b, r, u])) * 0.22 + veiled([a, b, r, u]) * 1.3; return cost;
    }
    const f = t.plate || D.parts ? [0, 0, 0] : faint.map(q => q(x, y, x + w, y + h)), swap = f[0] > 0.3 && f[1] < f[0] * 0.5, weak = f[swap ? 1 : 0]; cost += weak > 0.1 ? 0.5 + weak * 0.3 : swap ? 0.35 + f[1] * 1.8 : f[0] * 1.8 + f[2] * 0.5; if (boxes.some(q => a < q[2] + 1 && r > q[0] - 1 && b < q[3] + t.cap * 1.3 && u > q[1] - t.cap * 1.3)) cost += 0.45;
    if (rough) return cost + (C.rough ? C.rough(a, b, r, u) * t.cap * 0.35 + C.hid(x, y + h * 0.2, x + w, y + h * 0.5) * 1.5 : 0) + (t.plate ? 0.2 : 0);
    form.blur = behind(x, y, w, h); form.tall = 0; const [l0, h0] = span(a, b, r, u); return cost + form.blur * 1.5 + Math.max(0, h0 - l0 - 1) * 0.16 + veiled([a, b, r, u]) * 1.3;
  };
  /** The best spot for a name: first a quick look at all of them, then a close one at the best. far: how far from its place it may stand. */
  const seek = (c, t, far, o = {}) => {
    const F = footOf(c), st = Math.max(0.9, C.cell * 1.6); let best = null;
    for (const form of t.forms) {
      const w = form.l.width, h = form.l.height, W = w + 2 * t.px, H = h + 2 * t.py, [fa, fb, fc, fd] = F.box, mx = (fa + fc) / 2, my = (fb + fd) / 2, all = [], add = (x, y) => { const v = price(c, t, form, F, x, y, { ...o, rough: true }); if (v < 9) all.push([v, x, y]); };
      const g = near + 0.02; for (const [x, y] of [[mx - w / 2, fb - g - t.py - h], [mx - w / 2, fd + g + t.py], [fc + g + t.px, my - h / 2], [fa - g - t.px - w, my - h / 2], [mx - w / 2, my - h / 2]]) add(x, y);
      for (let y = fb - far - H + t.py; y <= fd + far + t.py; y += st) for (let x = fa - far - W + t.px; x <= fc + far + t.px; x += st) add(x, y);
      all.sort((p, q) => p[0] - q[0]); const tried = [], look = (x, y) => { const cost = price(c, t, form, F, x, y, o); if (!best || cost < best.cost - 1e-6) best = { cost, x, y, form, blur: form.blur || 0, tall: form.tall || 0 }; };
      for (const [v, x, y] of all) { if (tried.length > 45 || best && v > best.cost) break; if (tried.some(q => Math.abs(q[0] - x) < t.cap * 1.3 && Math.abs(q[1] - y) < t.cap * 0.9)) continue; tried.push([x, y]); look(x, y); }
      if (best?.form === form) for (const s of [t.cap * 0.7, t.cap * 0.35, t.cap * 0.18]) { const { x, y } = best; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) look(x + i * s, y + j * s); }
    }
    return best && best.cost < 1e8 ? best : null;
  };
  /** The colour of the ground at a height. */
  const land = gr.roles || ['ground'], landAt = z => { let k = 0; while (k < (gr.bands || []).length && z >= gr.bands[k]) k++; return land[Math.min(k, land.length - 1)]; };
  /** Points on a line that starts in the middle at (x, y) in direction th and turns by k for every mm: m along it, v across it. */
  const along = (x, y, th, k) => { const s0 = Math.sin(th), o0 = Math.cos(th), e = Math.abs(k) < 1e-5; return (m, v) => { const f = th + k * m, s = e ? s0 : Math.sin(f), o = e ? o0 : Math.cos(f); return [(e ? x + m * o0 : x + (s - s0) / k) - v * s, (e ? y + m * s0 : y - (o - o0) / k) + v * o, f]; }; };
  const height = p => { const i = C.at(p[0], p[1]); return i < 0 ? NaN : C.z[i]; };
  /** How big a mountain is on the map: how many mm² hang together with its top above a height. A name must not take the whole of it. */
  const hills = new Map(), massif = (c, h) => {
    let m = hills.get(c); if (!m) { const s = C.at(...spot(c)), top = C.z[s], q = [[s]], seen = new Uint8Array(C.n), area = []; let n = 0; seen[s] = 1; for (let k = 0; k < 80 && n < 12000; k++) { const l = q[k] || []; for (let p = 0; p < l.length; p++) { const i = l[p], x = i % C.W; n++; for (const j of [x ? i - 1 : -1, x < C.W - 1 ? i + 1 : -1, i - C.W, i + C.W]) if (j >= 0 && j < C.n && !seen[j]) { seen[j] = 1; const o = Math.max(k, Math.ceil((top - C.z[j]) * 2)); (q[o] ||= []).push(j); } } area.push(n * C.cell * C.cell); } hills.set(c, m = { top, area }); }
    const k = Math.ceil((m.top - h) * 2); return k < 0 ? 0 : m.area[k] ?? 1e6;
  };
  /**
   * What it costs to write a name along such a line, or null. Letters read as one word only when they stand on one level: on calm ground a line stands on the highest spot
   * below it, on a slope the ground gets a small level shelf for it: half of that is dug away above, half filled up below.
   */
  const lie = (c, t, rows, F, x, y, th, k, { want = null, cross = false, quick = false } = {}) => {
    const [fa, fb, fc, fd] = F.box, set = [], P = along(x, y, th, k); let a = 1e9, b = 1e9, r = -1e9, u = -1e9, away = 1e9, tall = 0, wall = 0;
    for (const row of rows) {
      const at = [], h = row.cap / 2, low = []; let top = -1e9, sum = 0, worst = 0;
      for (const q of row.letters) {
        const p = P(q.m, -row.down), g = Math.max(h, q.w / 2 * Math.abs(Math.cos(p[2]))) * 0.92; if (p[0] - g - 1 < lay.box[0] || p[1] - h - 1 < lay.box[1] || p[0] + g + 1 > lay.box[2] || p[1] + h + 1 > lay.box[3]) return null;
        let l = 1e9; if (!gr.flat) for (const v of [-h, 0, h]) { const z = height(P(q.m, v - row.down)); if (z < l) l = z; if (z > top) top = z; } low.push(l); at.push([...p, q]);
        a = Math.min(a, p[0] - g); b = Math.min(b, p[1] - h); r = Math.max(r, p[0] + g); u = Math.max(u, p[1] + h); away = Math.min(away, Math.hypot(Math.max(fa - p[0] - g, p[0] - g - fc, 0), Math.max(fb - p[1] - q.hi, p[1] + q.lo - fd, 0)));
      }
      if (gr.flat) { set.push({ row, at }); continue; } for (const l of low) { sum += top - l; worst = Math.max(worst, top - l); } tall = Math.max(tall, (sum / low.length + worst * 0.35) / t.cap);
      const n = Math.max(3, Math.round(row.m * 2 / (quick ? t.cap : t.cap * 0.5))), all = []; let l = 1e9, m = -1e9; for (let i = 0; i <= n; i++) for (const v of [row.v0, (row.v0 + row.v1) / 2, row.v1]) { const z = height(P(row.m * (2 * i / n - 1), v)); if (!(z > -1e9)) return null; if (z < l) l = z; if (z > m) m = z; all.push(z); }
      const z = gr.H ? plateOf((l + m + gr.step) / 2, gr.lv.low, gr.step) : layer((l + m) / 2); sum = 0; for (const q of all) sum += Math.abs(q - z); wall = Math.max(wall, (sum / all.length + (m - l) * 0.18) / t.cap); set.push({ row, at, z });
    }
    const own = F.area && !want ? F.area(a, b, r, u) : 0, inside = own > 0.985, shelf = tall > CALM && gr.lv.low < gr.top; if (own > 0.02 && !inside || !F.area && away < near && !want || shelf && wall > STEP && !cross) return null; if (gr.flat && ![[a, b], [r, b], [r, u], [a, u]].every(p => within(lay.inner, p[0], p[1], 1.1))) return null; let cost = (shelf ? 0.25 + wall * 0.9 + Math.max(0, wall - 0.75) * 1.4 + (rows.length > 1 && rows[1].cap === rows[0].cap ? 0.5 : 0) : tall * 1.5) + 0.22 * (th / 0.26) ** 2 + 0.14 * (k * rows[0].width / 0.35) ** 2;
    if (want) cost += Math.hypot((a + r) / 2 - want[0], (b + u) / 2 - want[1]) / S * 45;
    else if (inside) cost += Math.hypot((a + r - fa - fc) / 2 / Math.max(4, fc - fa), (b + u - fb - fd) / 2 / Math.max(4, fd - fb)) * 0.3 - 0.1;
    else {
      const mx = (fa + fc) / 2, my = (fb + fd) / 2, gx = Math.max(fa - r, a - fc, 0), gy = Math.max(fb - u, b - fd, 0); const drop = c.kind === 'peak' && !gr.flat && gx <= 0 && u < my ? Math.max(0, height(spot(c)) - (set[0].z ?? height([x, y]))) / Math.max(1, away) : 0; cost += Math.max(0, away - t.cap * 0.5) / S * (F.area ? 18 : 22 * (1 - Math.min(0.65, drop * 0.45)));      // a name at the foot of a steep mountain still belongs to it
      if (gy > 0 && gx <= 0) cost += (u < my ? 0 : 0.14) + 0.2 * (Math.abs((a + r) / 2 - mx) / ((r - a) / 2)) ** 2; else cost += (a > mx ? 0.12 : 0.18) + (gy > 0 ? 0.12 : 0.15 * (Math.abs((b + u) / 2 - my) / ((u - b) / 2 + (fd - fb) / 2 + 0.1)) ** 2);
      if (c.lines) { let d = 1e9; for (const [sx, sy] of c.spots) d = Math.min(d, Math.hypot(Math.max(a - sx, sx - r, 0), Math.max(b - sy, sy - u, 0))); cost += d / S * 6; }
    }
    const e = { cost, tall, wall, shelf, x, y, th, k, set, box: [a, b, r, u], away: inside ? 0 : away }; if (quick) return e; const air = Math.max(1.1, t.cap * 0.4), more = shelf ? t.cap * 0.3 : 0, dim = [0, 0, 0]; let wet = 0, cut = 0, blur = 0, count = 0;
    for (const { row, at, z } of set) for (const [px, py, , q] of at) {
      const h = row.cap / 2 + more, g = Math.max(row.cap, q.w) / 2 + more, bx = [px - g, py - h, px + g, py + h]; if (C.off(bx[0] - 1.2, bx[1] - 1.2, bx[2] + 1.2, bx[3] + 1.2) > 0 || pit && pit(...bx) > 0 || !inside && !cross && C.lake(...bx) > 0) return null; const on = C.route(...bx); if (held(c.id, ...bx)) return null; if (on > 0) { if (!cross) return null; cost += on; } if (hit(bx[0] - 1.1, Math.min(bx[1] - air, py + q.lo - 0.6), bx[2] + 1.1, Math.max(bx[3] + air, py + q.hi + 0.6))) return null;
      const w = C.water(...bx); wet += w; if (w > 0.03) cut++; const own = shelf ? 1 - C.woods(...bx) : 0, on2 = own ? bit(landAt(z)) : 0; dim[0] += own ? own * (on2 & 1 ? 0 : 1) + (1 - own) * faint[0](...bx) : faint[0](...bx); dim[1] += own ? own * (on2 & 2 ? 0 : 1) + (1 - own) * faint[1](...bx) : faint[1](...bx); dim[2] += own ? own * (on2 & 4 ? 0 : 1) + (1 - own) * faint[2](...bx) : faint[2](...bx); if (C.hid) blur += C.hid(px - g, py - h * 0.6, px + g, py) > 0.3 ? 1 : 0; count++;
      if (!want) for (const [x0, y0, x1, y1, id, lake] of rivals) if (id !== c.id) { const d = Math.hypot(Math.max(bx[0] - x1, x0 - bx[2], 0), Math.max(bx[1] - y1, y0 - bx[3], 0)); if (d < near * 0.7 && !lake) return null; if (d < away * 0.8 && (lake || placed.has(id))) e.wrong = true; }
    }
    const dull = dim[0] / count, swap = dull > 0.3 && dim[1] < dim[0] * 0.5; e.blur = blur / count; e.cost = cost + (inside ? 0 : wet / count * 1.2 + cut / count * 0.9) + (swap ? 0.3 + dim[1] / count * 1.2 : dull * 1.4 + dim[2] / count * 0.45) + e.blur * 2.4 + (e.wrong ? 0.45 : 0) + veiled(e.box) * 1.3; if (shelf && c.kind === 'peak' && !want) { let m = 0; for (const q of set) m += q.row.m * 2 * (q.row.v1 - q.row.v0); e.cost += Math.min(1.5, Math.max(0, m / Math.max(1, massif(c, set.at(-1).z)) - 0.3) * 1.5); }
    if (!want && away > near) { const w = way(e.box, F.box), m = Math.ceil(w.far / C.cell); for (let q = 1; q < m; q++) { const i = C.at(w.from[0] + (w.to[0] - w.from[0]) * q / m, w.from[1] + (w.to[1] - w.from[1]) * q / m); if (i >= 0 && C.run[i]) { e.cost += 0.5; break; } } } return e;
  };
  /** The best place for a name on relief: the directions come from the contour lines around each spot, then the best spots are looked at closely. far: how far from its place; want: where somebody put it. */
  const wander = (c, t, far, o = {}) => {
    const F = footOf(c), { want } = o, [fa, fb, fc, fd] = F.box, h = t.cap / 2, slope = (x, y) => { const q = t.cap * 0.9, gx = (C.mean(x, y - h, x + q, y + h) - C.mean(x - q, y - h, x, y + h)) / q, gy = (C.mean(x - h, y, x + h, y + q) - C.mean(x - h, y - q, x + h, y)) / q; return Math.hypot(gx, gy) < 0.05 ? 0 : Math.max(-1.2, Math.min(1.2, gy < 0 ? Math.atan2(gx, -gy) : Math.atan2(-gx, gy))); }, clip = (v, m) => Math.max(-m, Math.min(m, v)); let best = null;
    for (const form of t.forms) {
      const { rows } = form, W = Math.max(...rows.map(q => q.width)), deep = rows.at(-1).down, st = Math.max(0.9, t.cap * 0.3), all = [], [x0, y0, x1, y1] = want ? [want[0] - S * 0.05, want[1] - S * 0.05, want[0] + S * 0.05, want[1] + S * 0.05 + deep / 2] : [fa - far - W / 2, fb - far - h, fc + far + W / 2, fd + far + h + deep];
      const tryOut = (x, y, th, k, quick, l = rows) => { th = clip(th, TURN); k = clip(k, 0.5 / W); if (Math.abs(th) + Math.abs(k) * W / 2 > 0.5) k = Math.sign(k) * Math.max(0, 0.5 - Math.abs(th)) * 2 / W; const e = lie(c, t, l, F, x, y, th, k, { ...o, quick }); if (e) { e.form = form; e.cost += form.base; } return e; };
      // first a glance at how steep each spot is and how far away, then the best of them closer
      for (let y = y0; y <= y1; y += st) for (let x = x0; x <= x1; x += st) { const i = C.at(x, y); if (i < 0 || C.run[i]) continue; const bx = [x - W / 2, y - h - deep, x + W / 2, y + h], q = W * 0.12, core = [bx[0] + q, bx[1], bx[2] - q, bx[3]], own = F.area ? F.area(...core) : 0; if (!want && (own > 0 && own < 0.98 || !own && C.lake(...core) > 0 || !F.area && core[0] < fc && core[2] > fa && core[1] < fd && core[3] > fb) || C.off(...core) > 0 || !o.cross && (C.route(...core) > 0 || hit(...core))) continue; const off = Math.hypot(Math.max(fa - bx[2], bx[0] - fc, 0), Math.max(fb - bx[3], bx[1] - fd, 0)); all.push([(C.rough ? C.rough(...bx) : 0) + (want ? Math.hypot(x - want[0], y - want[1]) / S * 20 : off / S * 9) + (C.hid?.(...bx) || 0) * 2, x, y]); }
      all.sort((p, q) => p[0] - q[0]); const good = []; for (const [, x, y] of all.slice(0, o.most || 180)) {
        let one = null; if (gr.flat) one = tryOut(x, y, 0, 0, true); else { const f = slope(x, y), q = W * 0.33, l = slope(x - q * Math.cos(f), y - q * Math.sin(f)), r = slope(x + q * Math.cos(f), y + q * Math.sin(f)); for (const [th, k] of [[0, 0], [f * 0.5, 0], [f, 0], [(l + r + f) / 3, (r - l) / (2 * q)]]) { const e = tryOut(x, y, th, k, true); if (e && (!one || e.cost < one.cost)) one = e; } }
        if (one) good.push(one);
      }
      good.sort((p, q) => p.cost - q.cost); const tried = []; let n = 0; for (const e of good) {
        if (n > 24 || best && e.cost > best.cost) break; if (tried.some(q => Math.abs(q[0] - e.x) < t.cap * 0.9 && Math.abs(q[1] - e.y) < t.cap * 0.6)) continue; let now = tryOut(e.x, e.y, e.th, e.k); tried.push([e.x, e.y]); n++; if (!now) continue;
        if (!best || now.cost < best.cost + 0.4) for (const s of [1, 0.5, 0.25]) for (const [i, j, d, m] of [[1, 0, 0, 0], [-1, 0, 0, 0], [0, 1, 0, 0], [0, -1, 0, 0], [0, 0, 1, 0], [0, 0, -1, 0], [0, 0, 0, 1], [0, 0, 0, -1]]) { if (gr.flat && (d || m)) continue; const v = tryOut(now.x + i * s * t.cap * 0.5, now.y + j * s * t.cap * 0.4, now.th + d * s * 0.09, now.k + m * s * 0.18 / W); if (v && v.cost < now.cost - 1e-6) now = v; }
        // the height below the name, where there is room for it on a level of its own
        if (form.more) { const v = tryOut(now.x, now.y, now.th, now.k, false, form.more); if (v && v.cost < now.cost + 0.35) now = { ...v, ele: true, cost: v.cost - 0.12 }; }
        if (!best || now.cost < best.cost) best = now;
      }
    }
    return best;
  };
  /** The free spot nearest to where somebody wants a name: whole on the map, not over another name, and not over the run, its ends or the mark of another place if there is room beside them. */
  const settle = (c, t, form, x, y) => {
    const w = form.l.width, h = form.l.height, W = w + 2 * t.px, H = h + 2 * t.py, up = Math.max(0, form.l.top - h - t.py), down = Math.max(0, -form.l.bottom - t.py);      // accents and tails stand out
    for (const [i0, j0, cross, any] of [[1.2, Math.max(1.2, t.cap * 0.5)], [0.3, 0.3], [0.3, 0.3, true], [0.3, 0.3, true, true]]) for (let r = 0; r < S * (cross ? 0.3 : 0.12); r += t.cap * 0.4) for (let i = 0, n = r ? 16 : 1; i < n; i++) {
      const q = keepIn(lay.inner, x - t.px + r * Math.cos(i / n * 2 * Math.PI), y - t.py + r * Math.sin(i / n * 2 * Math.PI), W, H); if (!q) return null; if (!tight(q[0] - i0, q[1] - j0 - down, q[0] + W + i0, q[1] + H + j0 + up) && !(pit?.(q[0], q[1], q[0] + W, q[1] + H) > 0) && (cross || !C.route(q[0], q[1], q[0] + W, q[1] + H)) && (any || !held(c.id, q[0], q[1], q[0] + W, q[1] + H))) return { x: q[0] + t.px, y: q[1] + t.py, form, cost: 0, blur: 0, tall: 0 };
    }
    return null;
  };

  // 1. what the map gets by itself
  // Always in the same order and on the same spots, whatever number somebody wants: a smaller one only stops earlier, so one name less is the last one, and no other moves.
  const main = suggested(design, lay) + 3, some = list.filter(c => !c.stand && !c.lines && (marked(c) || free && c.ring)); rivals = [...some.filter(c => c.own && within(lay.inner, ...c.at)), ...some.filter(c => !c.own).slice(0, free ? main : 16)].map(c => { const [x, y] = spot(c), m = mk * 0.5; return marked(c) ? [x - m, y - m, x + m, y + m, c.id, false] : [...footOf(c).box, c.id, true]; }); const strict = N.count !== null, shared = strict && !!lay.tile, by = suggested(design, lay, list.filter(c => c.stand).length), quota = N.count ?? by, left = list.filter(c => !c.own), set = new Map(), touched = c => c.id in N.on || gone.has(c.name.toLowerCase()); let n = 0, tries = 0, self = shared ? null : 0; const seen = {}, late = [], given = [], most = free ? by * 4 + 6 : 1e9, floor = city ? 0.4 : Math.max(0.2, (left.filter(c => !c.stand && !c.out).map(c => c.score).sort((a, b) => b - a)[2] || 0) * 0.75);      // by itself a map gets rather fewer names than unimportant ones
  const crowd = c => (design.border ? [...set.values()].map(e => e.b || [...e.c.at, ...e.c.at]) : boxes).reduce((s, q) => { const d = Math.hypot((q[0] + q[2]) / 2 - c.at[0], ((q[1] + q[3]) / 2 - c.at[1]) * 1.6) / S; return s + (d < 0.2 ? (0.2 - d) * (city ? 2 : 4) : 0); }, 0), again = c => c.kind === 'peak' && !city ? Math.max(0, ...[...set.values()].filter(e => e.c.kind === 'peak' && (e.c.ele || 0) >= (c.ele || 0)).map(e => 2.2 * (1 - Math.hypot(e.c.at[0] - c.at[0], e.c.at[1] - c.at[1]) / S / 0.075))) : city && c.sub ? (seen[c.sub] || 0) * (c.sub === 'river' ? 0.6 : c.sub === 'square' || c.sub === 'attraction' || c.sub === 'castle' ? 0.2 : 0.35) : 0;
  const take = (c, t, s) => { const b = s.box || [s.x - t.px, s.y - t.py, s.x + s.form.l.width + t.px, s.y + s.form.l.height + t.py], e = { c, t, s, b, own: s.set ? s.set.flatMap(q => q.at.map(([x, y, , l]) => { const g = Math.max(q.row.cap, l.w) / 2; return [x - g, y + l.lo, x + g, y + l.hi]; })) : [[...b, Math.max(0, s.form.l.top - s.form.l.height - t.py)]] }; if (marked(c) && !s.flow) { const [x, y] = spot(c), m = mk * 0.6; e.own.push([x - m, y - m, x + m, y + m]); } const l = !s.set && !s.flow && tie(c, t, b, e.own), m = l ? Math.ceil(l.far) : 0; for (let k = 1; k < m; k++) { const x = l.from[0] + (l.to[0] - l.from[0]) * k / m, y = l.from[1] + (l.to[1] - l.from[1]) * k / m; e.own.push([x - 0.4, y - 0.4, x + 0.4, y + 0.4]); } boxes.push(...e.own); set.set(c.id, e); placed.add(c.id); return e; };
  // the mark of a place must not lie below the letters of another
  const under = c => { if (!marked(c)) return false; const [x, y] = spot(c), m = mk * (free ? 0.8 : 0.5); return hit(x - m, y - m, x + m, y + m); };
  // A name that was left out, moved or ticked does not count. One of several tiles is given places instead, see shares() in whole.js: there such a name keeps its place, or the other tiles would change too.
  const count = c => { if (c.stand || strict && !shared && touched(c) || shared && self !== null && n >= quota) return; given.push(c); n++; };
  // Where a name finds its spot follows from the names that stand already. It is kept for the next time, so that another number of names is there at once.
  const about = JSON.stringify([N.size, N.heights, design.units, N.caps, N.sign, N.plates, title, design.style, design.show, design.resin, inks, feet, high]); if (C.kept?.about !== about) C.kept = { about, spots: new Map() }; const kept = C.kept.spots;
  const find = (c, round, look) => { const k = [round, c.id, N.move[c.id]?.[2] || 0, ...placed].join(); if (!kept.has(k)) { const t = word(c); kept.set(k, { t, s: t && look(t) }); } return kept.get(k); };
  while (left.length) {
    let bi = 0, bs = -1e9; for (let i = 0; i < left.length; i++) { const c = left[i], v = c.stand ? 1e6 - i : c.score - crowd(c) - again(c); if (v > bs) { bs = v; bi = i; } }
    const c = left.splice(bi, 1)[0], same = c.name.trim().toLowerCase() === title, all = n >= by || tries > most || bs < floor; if (self === null && !c.stand && all) self = n;      // all: by itself the map has no more names; a tile goes on that far to know how many it would have
    if (!c.stand && !N.on[c.id] && (strict ? self !== null && n >= quota : all) || c.kind !== 'peak' && same || c.kind === 'saddle' && !c.onRoute && !c.stand || c.out && !N.on[c.id]) continue;
    if (!c.stand) tries++; if (under(c)) continue; const far = c.kind === 'peak' && !same && tries * 2 <= main;
    const { t, s } = find(c, far, t => flow(c, t, null) || (free ? (q => far && (!q || q.cost > 1.3) && wander(c, t, S * 0.12, { most: 400 }) || q)(wander(c, t, S * 0.08)) : seek(c, t, city ? S * 0.12 : S * 0.055)) || c.stand && (free ? wander(c, t, S * 0.3) : seek(c, t, S * 0.3))); if (!t) continue;
    // nobody misses a name that cannot be read or that takes the place of houses; tall letters can be read, they only look for calmer ground
    if (!s || !c.stand && (free ? s.blur > 0.25 || s.cost > 1.5 + Math.max(0, c.score - 1.5) * 0.25 + (tries < 2 && !same ? 0.35 : 0) + (!design.border ? 0 : c.best ? 1.6 : 0.5) : s.blur > 1 || s.cost > (city ? 1.05 : 3) + Math.max(0, c.score - 1.5) * (city ? 0.35 : 0.7))) { if (c.kind === 'peak' && same) set.set(c.id, { c, t, s: null, own: [] }); late.push(c); continue; }      // the peak that the map is named after keeps at least its mark
    take(c, t, s); if (c.sub) seen[c.sub] = (seen[c.sub] || 0) + 1; count(c);
  }
  // Somebody wants more names than there are good spots for: the most important of the others, a little further away or less calm, as long as they can be read.
  if (n < quota && strict) for (const c of late.sort((a, b) => b.score - a.score)) {
    if (n >= quota) break; if (under(c)) continue; const { t, s } = find(c, 2, t => free ? wander(c, t, S * 0.16, { most: 300 }) : seek(c, t, S * 0.2)); if (!s || s.blur > (free ? 0.25 : 1) || s.cost > (free ? 3.2 : city ? 2.6 : 5)) continue; take(c, t, s); count(c);
  }
  if (shared) for (const c of given.slice(quota)) if (!N.on[c.id]) { for (const b of set.get(c.id).own) boxes.splice(boxes.indexOf(b), 1); set.delete(c.id); placed.delete(c.id); }
  const mine = given.slice(0, quota); out.auto = mine.filter(c => !touched(c)).length; out.self = self ?? n; out.places = given.map(touched); out.empty = mine.filter(c => N.on[c.id] === false || gone.has(c.name.toLowerCase())).map(c => c.id); if (strict && n < quota) out.short = list.some(c => !c.stand && !touched(c) && !set.get(c.id)?.s) ? 'room' : 'list';
  // 2. what somebody moved, wanted or added
  const wanted = [...list.filter(c => c.own && within(lay.inner, ...c.at)), ...Object.keys(N.on).filter(id => N.on[id]).map(id => list.find(c => c.id === id)).filter(c => c && !c.own)], around = (p, m, id) => [p[0] - m, p[1] - m, p[0] + m, p[1] + m, id];
  pins = [...wanted.filter(marked).map(c => around(spot(c), mk * 0.6, c.id)), ...(lay.route.length ? [lay.route[0][0], lay.route.at(-1).at(-1)] : []).map(p => around(p, D.line * design.routeWidth * 0.6 + 0.2))];
  for (const c of new Set([...[...set.values()].filter(e => N.move[e.c.id]).map(e => e.c), ...wanted])) {
    const was = set.get(c.id), move = N.move[c.id]; if (was?.s && !move) continue; const t = was?.t || word(c); if (!t) continue; if (was) { for (const b of was.own) boxes.splice(boxes.indexOf(b), 1); set.delete(c.id); } let s = null;
    if (move) { const x = c.at[0] + move[0] / 100 * S, y = c.at[1] + move[1] / 100 * S, cut = move[2] || 0, form = t.forms.find(f => f.cut === cut) || t.forms[0]; s = flow(c, t, [x, y]) || free && (one => wander(c, one, 0, { want: [x, y] }) || wander(c, one, 0, { want: [x, y], cross: true }))({ ...t, forms: [form] }) || settle(c, t, form, x - form.l.width / 2, y - form.l.height / 2); if (s) s.moved = true; }
    s ||= flow(c, t, null) || (free ? wander(c, t, S * 0.12) || wander(c, t, S * 0.3, { cross: true }) : seek(c, t, S * 0.14) || seek(c, t, S * 0.3, { free: true })); if (!s) for (const form of t.forms) { s = settle(c, t, form, c.at[0] - form.l.width / 2, c.at[1] - form.l.height / 2 - t.cap * 1.6); if (s) { s.squeezed = true; s.cost = 9; break; } }
    if (s) take(c, t, s);
  }
  const shown = [...set.values()].filter(({ c }) => N.on[c.id] !== false && !gone.has(c.name.toLowerCase())), dug = levelled(shown.flatMap(e => [...(e.s?.shelf ? shelfOf(e.s) : []), ...spotOf(e.c)])), soil = (x, y) => dug(x, y, C.ground(x, y));
  for (const { c, t, s, b } of shown) out.push(shape(c, t, s, b));
  return out;

  /** The letters of a river follow the middle of its water, where that is wide enough. want: near which spot. */
  function flow(c, t, want) {
    if (!c.lines || !paint || D.parts || kind === 'slim' || kind === 'number') return null; const ink = inkOn('water'); if (!ink) return null;
    C.deep ||= (d => { const v = new Float32Array(C.n); for (let i = 0; i < C.n; i++) v[i] = Math.sqrt(d[i]) * C.cell; return v; })(distance2(C.W, C.H, i => !C.wet[i])); const deep = (x, y) => { const i = C.at(x, y); return i < 0 ? 0 : C.deep[i]; };
    let best = null; for (const P of middle(c.lines, deep, t.cap).flatMap(l => [l, l.slice().reverse()])) for (const big of [1.35, 1.15, 1]) for (const track of [0.9, 0.55, 0.28, 0.1]) {
      const cap = t.cap * big, L = slant(setLine(font, t.s, cap, least, cap * track), LEAN), least2 = cap / 2 + 0.35, st = 0.6, m = Math.round(L.width / st); if (m > P.length - 2 || best && best.big > big && best.cost < 0.6 && !want) continue;
      for (let i = 0; i + m < P.length; i += 2) {
        if (turned(P[i], P[i + m])) continue; const mid = P[i + (m >> 1)], off = want ? Math.hypot(mid[0] - want[0], mid[1] - want[1]) / S : 0; if (want && off > 0.09) continue; let cost = (1.35 - big) * 0.5 + (0.9 - track) * 0.3 + (want ? off * 40 : Math.hypot(mid[0] - lay.mid[0], mid[1] - lay.mid[1]) / S * 0.5); if (best && cost >= best.cost) continue;
        const spots = []; let last = null; for (const q of L.letters) {
          const k = i + (q.x + q.w / 2) / st, h = Math.max(1, Math.round(q.w / 2 / st) + 1), at = v => { const u = Math.max(0, Math.min(P.length - 1.001, v)), e = u | 0, f = u - e; return [P[e][0] + (P[e + 1][0] - P[e][0]) * f, P[e][1] + (P[e + 1][1] - P[e][1]) * f]; }, p = at(k), a = at(k - h), z = at(k + h), deg = Math.atan2(z[1] - a[1], z[0] - a[0]) * 180 / Math.PI, j = C.at(...p);
          if (j < 0 || deep(...p) < least2 || deep(...a) < least2 * 0.8 || deep(...z) < least2 * 0.8 || C.run[j] || !within(lay.inner, p[0], p[1], cap)) { cost = Infinity; break; }
          if (last !== null) { const turn = Math.abs(((deg - last + 540) % 360) - 180); if (turn > 16) { cost = Infinity; break; } cost += turn * 0.012; } last = deg; spots.push([q, p, deg]);
        }
        if (cost === Infinity || best && cost >= best.cost) continue; const letters = spots.map(([q, p, deg]) => ({ ...q, rings: place(q.rings.map(r => r.map(v => [v[0] - q.x - q.w / 2, v[1] - cap / 2])), p[0], p[1], deg) })), box = boxOf(letters.flatMap(q => q.rings)); if (hit(box[0] - 1, box[1] - 1, box[2] + 1, box[3] + 1)) continue;
        best = { flow: letters, box, cost, big, cap, ink, blur: 0, tall: 0, form: t.forms[0], x: box[0], y: box[1] };
      }
    }
    return best;
  }

  /** The lowest and the highest ground below letters. */
  function groundOf(rings) { let l = 1e9, h = -1e9; for (const r of rings) for (const p of r) { const z = soil(p[0], p[1]); if (z < l) l = z; if (z > h) h = z; } return [l, h]; }
  /** The shelves of a name, one for each line: the middle of each one, how wide and at what height. */
  function shelfOf(s) { const P = along(s.x, s.y, s.th, s.k); return s.set.map(({ row, z }) => { const r = (row.v1 - row.v0) / 2, v = (row.v0 + row.v1) / 2, m = Math.max(0.1, row.m - r), n = Math.abs(s.k) < 1e-5 ? 1 : 8; return { line: Array.from({ length: n + 1 }, (_, i) => P(m * (2 * i / n - 1), v).slice(0, 2)), r, z }; }); }
  /** The level spot below a mark on steep ground. */
  function spotOf(c) { if (city || gr.flat || !marked(c) || design.show.markers === false) return []; const [x, y] = spot(c), z = [-1, 0, 1].flatMap(i => [-1, 0, 1].map(j => C.ground(x + i * mk * 0.45, y + j * mk * 0.45))), h = Math.max(...z), l = Math.min(...z); return h - l < 0.5 ? [] : [{ mark: true, line: [[x, y], [x, y]], r: mk * 0.72, z: gr.H ? plateOf(h, gr.lv.low, gr.step) : layer(l + (h - l) * 0.6) }]; }
  /** The small mark of a place: a triangle for a peak, a dot for the others, in the colour that can be read there. */
  function markOf(c, ink) {
    const mark = marked(c), [ax, ay] = spot(c); if (!mark || design.show.markers === false || pit?.(ax - mk * 0.65, ay - mk * 0.5, ax + mk * 0.65, ay + mk * 0.7) > 0) return [];
    const g = groundOf([-1, 0, 1].map(i => [-1, 0, 1].map(j => [ax + i * mk * 0.4, ay + j * mk * 0.4]))), i = C.at(ax, ay), k = i >= 0 && C.role[i] ? inks[C.role[i] - 1] ?? 7 : 7, own = k & (ink === 'names' ? 1 : 2) || !k ? ink : ink === 'names' ? 'frame' : 'names';
    return [{ role: own, ink: true, stay: true, rings: [(mark === 'peak' ? tri(mk) : dot(mk * 0.42)).map(p => [p[0] + ax, p[1] + ay])], from: g[0] - 0.6, to: layer(g[1] + up) }];
  }
  /** The finished name: its letters, what carries them, and what joins them to their place. */
  function shape(c, t, s, b) {
    if (!s) { const m = mk * 0.62; return { id: c.id, kind: c.kind, text: c.name, name: c.name, x: c.at[0] - m, y: c.at[1] - m, w: 2 * m, h: 2 * m, cap: 0, at: c.at, on: true, shelf: spotOf(c), parts: markOf(c, 'names'), moved: false, squeezed: false, cost: 0, tall: 0, score: c.score, cut: 0 }; }
    const { form } = s, l = form.l, box = s.box, w = box ? box[2] - box[0] : l.width, h = box ? box[3] - box[1] : l.height, item = { id: c.id, kind: c.kind, text: t.s + (s.ele ? ' ' + highText(c) : ''), name: c.name, x: box ? box[0] : s.x, y: box ? box[1] : s.y, w, h, cap: s.cap || t.cap, at: c.at, on: true, parts: [], moved: !!s.moved, squeezed: !!s.squeezed, cost: s.cost, tall: s.tall, score: c.score, cut: form.cut };
    const lines = s.flow ? [{ rings: s.flow.flatMap(q => q.rings) }] : s.set?.map(q => ({ row: q.row, z: s.shelf ? q.z : null, rings: q.at.flatMap(([x, y, f, l]) => place(l.rings, x, y, f * 180 / Math.PI)) })) || [];
    item.shelf = [...(s.shelf ? shelfOf(s) : []), ...spotOf(c)];
    if (s.flow) { item.along = true; const [l0, h0] = groundOf(lines[0].rings); item.parts.push({ role: s.ink, ink: true, rings: lines[0].rings, from: l0 - 0.6, to: layer(h0 + up) }); return item; }
    const put = q => q.map(p => [p[0] + s.x, p[1] + s.y]), F = footOf(c), mark = marked(c), f = t.plate || D.parts ? [0, 0] : faint.map(q => q(item.x, item.y, item.x + w, item.y + h)), swap = f[0] > 0.3 && f[1] < f[0] * 0.5, ring = f[swap ? 1 : 0] > 0.1 || alike; let ink = swap && !ring ? 'frame' : 'names';
    const [l0, h0] = span(...b), calm = t.plate && bare(...b), far = way(b, F.box), line = tie(c, t, b, set.get(c.id)?.own), tip = line ? null : far;
    if (t.plate && !calm) {
      const own = kind === 'low' ? inkOn(carry) : '', raised = Math.max(0, Math.min(S * 0.03, fence(b) - (t.py + 0.3) * 0.85 - 0.2)), top = layer(h0 + (kind === 'low' ? 0.5 : 0.7) + raised), r = pointed(b, Math.min(1.4, (b[3] - b[1]) / 4), F.area || c.lines && far.far > t.cap * 2 ? null : tip, t.cap, q => { const [x0, y0, x1, y1] = boxOf([q]); return !C.route(x0, y0, x1, y1) && ![...set.values()].some(e => e.c !== c && e.own.some(o => x0 < o[2] + 0.6 && x1 > o[0] - 0.6 && y0 < o[3] + 0.6 && y1 > o[1] - 0.6)); }); item.plate = r;
      item.parts.push({ role: own ? carry : 'frame', rings: [r], from: l0 - (D.parts ? SIGN : 0.5), to: top }, { role: own || 'label', rings: ringsOf(l).map(put), from: top - 0.4, to: top + layer(0.6), onSign: top }); ink = own || 'names';
    } else {
      // a word that runs from dark to light ground gets a thin outline, a little lower than the letters
      const under = Math.round(Math.min(up / 2, 0.4) / D.layer) * D.layer, halo = ring ? { ink: true, halo: true } : null;
      // in a town on a slope every letter stands on the ground by itself: all on one level they would stand on stilts. On relief the ground is levelled for them, see dig
      const hill = city && !gr.flat && h0 - l0 >= Math.max(1, t.cap * 0.4), rows = l.letters.filter(q => q.rings.length).map(q => ({ rings: q.rings.map(put) }));
      for (const { rings, z } of s.set ? lines : hill ? rows : [{ rings: rows.flatMap(q => q.rings) }]) { const [p, q] = groundOf(rings), to = layer((z ?? q) + up); item.parts.push({ role: ink, ink: true, rings, from: p - 0.6, to }); if (halo) item.parts.push({ ...halo, rings, from: p - 0.6, to: to - under }); }
    }
    // a thin line joins a name to a place farther away. It lies on the ground, in level pieces
    if (line) {
      const round = t.plate && !calm ? Math.min(1.4, (b[3] - b[1]) / 4) : 0, [x1, y1] = mark ? c.at : line.to, sx = Math.max(b[0] + round, Math.min(b[2] - round, x1)), sy = Math.max(b[1] + round, Math.min(b[3] - round, y1)), deep = Math.hypot(x1 - sx, y1 - sy), dx = (x1 - sx) / deep, dy = (y1 - sy) / deep, x0 = sx + dx * round, y0 = sy + dy * round, long = deep - round, wide = D.text / 2, own = inkOn(ROLE_IDS[(C.role[Math.max(0, C.at((x0 + x1) / 2, (y0 + y1) / 2))] || 1) - 1]) || 'names', a0 = t.plate && !calm ? 0.02 : t.cap * 0.25, a1 = long - (mark ? mk * 0.42 + 0.02 : 0.25), n = Math.max(1, Math.ceil((a1 - a0) / 2.4));
      for (let i = 0; i < n; i++) { const p = a0 + (a1 - a0) * i / n + (i ? 0.02 : 0), q = a0 + (a1 - a0) * (i + 1) / n, at = (l, s) => [x0 + dx * l - dy * s * wide, y0 + dy * l + dx * s * wide], r = [at(p, -1), at(q, -1), at(q, 1), at(p, 1)], [lo2, hi2] = span(...boxOf([r])); item.parts.push({ role: own, ink: true, stay: true, rings: [r], from: lo2 - 0.6, to: layer(hi2 + Math.min(up, 0.5)) }); }
    }
    item.parts.push(...markOf(c, ink));
    return item;
  }
}

/** What becomes of the ground around shelves: (x, y, z) => its new height. Next to a shelf the ground rises and falls no steeper than BANK. */
const BANK = 2.4; function levelled(shelves) {
  const all = shelves.map(q => { const [a, b, c, d] = boxOf([q.line]), e = q.r + 5; return { ...q, box: [a - e, b - e, c + e, d + e] }; }).sort((a, b) => !!b.mark - !!a.mark);      // a mark stands on its own level spot, whatever is dug beside it
  return (x, y, z) => {
    let best = 5, on = null; for (const q of all) { const [a, b, c, d] = q.box; if (x < a || y < b || x > c || y > d) continue; let m = 1e9; for (let i = 1; i < q.line.length; i++) { const [px, py] = q.line[i - 1], [qx, qy] = q.line[i], u = qx - px, v = qy - py, k = Math.max(0, Math.min(1, ((x - px) * u + (y - py) * v) / (u * u + v * v || 1))); m = Math.min(m, Math.hypot(x - px - u * k, y - py - v * k)); } m = Math.max(0, m - q.r); if (m < best) { best = m; on = q; } }
    return on ? Math.max(on.z - best * BANK, Math.min(on.z + best * BANK, z)) : z;
  };
}
/** The ground with the shelves that names on slopes stand on. seam(x, y): how far it is to a neighbouring tile of a picture; there the ground stays as it is, so that both meet in the same height. No shelf reaches beyond the edge of the land, where only that is shown. */
export function dig(gr, shelves, seam = null) {
  const { G, H, step } = gr, near = f => !seam ? f : (x, y, z) => { const m = Math.max(0, seam(x, y) - 0.2) * BANK; return Math.max(z - m, Math.min(z + m, f(x, y, z))); }, f = near(levelled(shelves)), Z = gr.Z.slice(), h = H?.slice(), up = shelves.map(q => ({ ...q, z: q.z + (step || 0) / 2 })), f2 = H && near(levelled(up)), { low } = gr.lv, ends = (o, z) => gr.edge ? low + gr.edge[o] * (z - low) : z; for (const q of shelves) { const [a, b, c, d] = boxOf([q.line]), e = q.r + 5; for (let j = Math.max(0, Math.floor((b - e - G.y0) / G.g)); j < Math.min(G.ny, (d + e - G.y0) / G.g); j++) for (let i = Math.max(0, Math.floor((a - e - G.x0) / G.g)); i < Math.min(G.nx, (c + e - G.x0) / G.g); i++) { const o = j * G.nx + i, x = G.x0 + i * G.g, y = G.y0 + j * G.g; Z[o] = ends(o, f(x, y, gr.Z[o])); if (h) h[o] = ends(o, f2(x, y, H[o])); } }
  return { ...gr, Z, ...(h ? { H: h } : {}), was: gr };
}

/** The way from a box to another one: {from: the point on its edge, to, far}. */
function way(b, f) {
  const mid = (a, c, p, q) => { const l = Math.max(a, p), h = Math.min(c, q); return l < h ? [(l + h) / 2, (l + h) / 2] : a > q ? [a, q] : [c, p]; }, [x, u] = mid(b[0], b[2], f[0], f[2]), [y, v] = mid(b[1], b[3], f[1], f[3]); return { from: [x, y], to: [u, v], far: Math.hypot(u - x, v - y) };
}
/** A sign with round corners and, where its place is known, a small tip that points there. clear(ring): whether the tip may stand there. */
function pointed(b, r, tip, cap, clear) {
  const ring = rounded(b, r), wide = Math.min(cap * 0.9, (b[2] - b[0]) * 0.4), high = Math.min(cap * 0.9, (b[3] - b[1]) - 2 * r - 0.1); if (!tip || tip.far < 0.5) return ring; const [x0, y0, x1, y1] = b, [tx, ty] = tip.to, dx = Math.max(x0 - tx, tx - x1, 0), dy = Math.max(y0 - ty, ty - y1, 0), side = dy >= dx ? ty > y1 ? 1 : 3 : tx > x1 ? 0 : 2, clamp = (v, a, c) => Math.max(a, Math.min(c, v));
  const len = Math.min(Math.max(dx, dy) - 0.25, cap * 0.8); if (len < 0.35) return ring;
  if (side % 2) { const y = side === 1 ? y1 : y0, m = clamp(tx, x0 + r + wide / 2, x1 - r - wide / 2), ex = clamp(tx, m - wide * 0.6, m + wide * 0.6), top = [ex, y + (side === 1 ? len : -len)]; if (!clear([[m + wide / 2, y], top, [m - wide / 2, y]])) return ring; return side === 1 ? [...ring.slice(0, 14), [m + wide / 2, y], top, [m - wide / 2, y], ...ring.slice(14)] : [...ring, [m - wide / 2, y], top, [m + wide / 2, y]]; }
  if (high < 0.5) return ring; const x = side === 0 ? x1 : x0, m = clamp(ty, y0 + r + high / 2, y1 - r - high / 2), top = [x + (side === 0 ? len : -len), clamp(ty, m - high * 0.6, m + high * 0.6)]; if (!clear([[x, m + high / 2], top, [x, m - high / 2]])) return ring; return side === 0 ? [...ring.slice(0, 7), [x, m - high / 2], top, [x, m + high / 2], ...ring.slice(7)] : [...ring.slice(0, 21), [x, m + high / 2], top, [x, m - high / 2], ...ring.slice(21)];
}

/** Letters that lean to the right. */
const slant = (l, k) => k ? { ...l, letters: l.letters.map(q => ({ ...q, rings: q.rings.map(r => r.map(p => [p[0] + (p[1] - l.cap / 2) * k, p[1]])) })) } : l;
/** Whether a name from here to there would stand on its head: names read from left to right, and upwards where they stand upright. */
const turned = (p, q) => { const a = Math.atan2(q[1] - p[1], q[0] - p[0]) * 180 / Math.PI; return a > 105 || a <= -75; };
/** The middle of a river: its lines joined, moved to where the water is widest and smoothed. One point every 0.6 mm. */
function middle(lines, deep, cap) {
  const st = 0.6, out = [], even = l => { const r = [l[0]]; let need = st; for (let i = 1; i < l.length; i++) { let [ax, ay] = l[i - 1]; const [bx, by] = l[i]; let d = Math.hypot(bx - ax, by - ay); while (d >= need) { const f = need / d; ax += (bx - ax) * f; ay += (by - ay) * f; r.push([ax, ay]); d -= need; need = st; } need -= d; } return r; };
  const smooth = (l, n) => { const s = [[0, 0]]; for (const p of l) { const q = s.at(-1); s.push([q[0] + p[0], q[1] + p[1]]); } return l.map((_, i) => { const k = Math.min(n, i, l.length - 1 - i), a = s[i - k], b = s[i + k + 1]; return [(b[0] - a[0]) / (2 * k + 1), (b[1] - a[1]) / (2 * k + 1)]; }); };
  for (const l of joined(lines, 0.1)) {
    let p = even(l); if (p.length < 12) continue; const n = Math.max(3, Math.round(cap * 1.1 / st));
    for (let k = 0; k < 2; k++) p = smooth(p.map((q, i) => { const a = p[Math.max(0, i - 4)], b = p[Math.min(p.length - 1, i + 4)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / d, ny = (b[0] - a[0]) / d; let best = deep(...q), at = 0; for (let o = -8; o <= 8; o += 0.5) { const v = deep(q[0] + nx * o, q[1] + ny * o) - Math.abs(o) * 0.04; if (v > best + 1e-6) { best = v; at = o; } } return [q[0] + nx * at, q[1] + ny * at]; }), n);
    out.push(smooth(p, n));
  }
  return out;
}

/** The colour of the frame that stands out most from letters of this colour. */
export const rim = (colors, ink) => ['frame', 'label'].sort((a, b) => contrast(colors[b], colors[ink]) - contrast(colors[a], colors[ink]))[0];
/** Turns the outline parts of names into rings around all letters, in the colour that stands out most from the letters. */
export function outlines(K, items, lay, colors) {
  const wide = lay.D.id === 'fine' ? 0.45 : 0.8; for (const i of items) {
    if (!i.parts.some(p => p.halo)) continue; K.sync(() => {
      const ink = i.parts.filter(p => !p.halo), all = K.section(ink.flatMap(p => p.rings)), inside = K.section([lay.inner]);
      const other = rim(colors, ink[0].role);
      for (const p of i.parts) if (p.halo) { const c = K.section(p.rings).offset(wide, 'Round', 2, 20).subtract(all).intersect(inside).simplify(0.003); p.rings = c.toPolygons(); p.role = other; }
    }); i.parts = i.parts.filter(p => p.rings.length);
  }
}
const boxOf = rings => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const r of rings) for (const [x, y] of r) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return [x0, y0, x1, y1]; };
const tri = s => [[-s * 0.62, -s * 0.42], [s * 0.62, -s * 0.42], [0, s * 0.66]];
const dot = r => Array.from({ length: 20 }, (_, i) => [r * Math.cos(i / 20 * 2 * Math.PI), r * Math.sin(i / 20 * 2 * Math.PI)]);
export function rounded([x0, y0, x1, y1], r) { const out = []; for (const [cx, cy, a] of [[x1 - r, y0 + r, -90], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, 90], [x0 + r, y0 + r, 180]]) for (let i = 0; i <= 6; i++) { const t = (a + 15 * i) * Math.PI / 180; out.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]); } return out; }
