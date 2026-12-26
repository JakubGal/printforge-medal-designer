// The underside of the piece: what holds it on the wall, a personal message, and the credit for the map data.
// Everything is cut into the flat base, so it costs no filament, no extra colour and no support.
import { printable, missing, minCap, setLine, ringsOf } from './text.js';
import { inset, bounds } from './layout.js';
import { seamsOf } from './tiles.js';

/** What OpenMapTiles and OpenStreetMap ask for on printed maps, from the widest to the narrowest. The short ones are for pieces without room for both names. */
const CREDIT = [['MAP BY OPENMAPTILES, DATA FROM OPENSTREETMAP', 'OPENSTREETMAP.ORG/COPYRIGHT'], ['MAP BY OPENMAPTILES', 'DATA FROM OPENSTREETMAP', 'OPENSTREETMAP.ORG/COPYRIGHT'], ['MAP BY OPENMAPTILES', 'DATA FROM', 'OPENSTREETMAP.ORG', '/COPYRIGHT'], ['OPENMAPTILES', 'OPENSTREETMAP.ORG', '/COPYRIGHT']];
const SHORT = [['MAP DATA FROM', 'OPENSTREETMAP.ORG/COPYRIGHT'], ['MAP DATA FROM', 'OPENSTREETMAP.ORG', '/COPYRIGHT'], ['OPENSTREETMAP.ORG', '/COPYRIGHT']];

/** Half as wide as a convex outline is at a height y, seen from the middle cx. */
const half = (P, cx, y) => { let a = Infinity; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; if ((p[1] > y) === (q[1] > y)) continue; a = Math.min(a, Math.abs(p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]) - cx)); } return a === Infinity ? 0 : a; };
/** The tiles of a picture all hang alike, so the slot and the magnets of each of them lie where those of a single piece would. outer: its box, map: the outline of its map, box: the box of that. */
const single = lay => lay.tile ? { outer: bounds(lay.tile.cell), map: lay.tile.form, box: lay.tile.like } : { outer: lay.full, map: lay.inner, box: lay.box };
/** The bow tie that joins two tiles, pressed into a pocket in the back of both, in mm: half its width at the seam and at its end, how long each half is, how thick it is and how deep the pocket: a roof without support sags. air: all around it. */
export const TIE = { neck: 5, end: 9, long: 13, thick: 2, deep: 3, air: 0.1 };
/** A side of a tile: its length, its direction, the way into the tile and its middle. */
const sideOf = (P, k) => { const a = P[k], b = P[(k + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; return { l, u, v: [-u[1], u[0]], m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; };
/** Where bow ties can go in every side, in mm from its middle. taken(x, y): whether the slot or a magnet is there. Both sides of a seam get the same places: they are free in either tile. */
function seats(P, taken) {
  const n = P.length, free = (k, s) => { const { u, v, m } = sideOf(P, k); for (let i = -9; i <= 9; i += 3) for (let j = 0; j <= 15; j += 3) if (taken(m[0] + u[0] * (s + i) + v[0] * j, m[1] + u[1] * (s + i) + v[1] * j)) return false; return true; }, both = (k, s) => free(k, s) && free((k + n / 2) % n, -s);
  return P.map((_, k) => {
    const { l } = sideOf(P, k), out = [], far = l / 2 - (n === 6 ? 19 : 24), first = Math.min(l * 0.3, far), seek = (list, way) => { const s = list.find(s => both(k, s * way)); if (s !== undefined) out.push(s * way); return s !== undefined; };
    const steps = (a, b, d) => Array.from({ length: Math.max(0, Math.floor((b - a) / d + 1e-6) + 1) }, (_, i) => a + i * d), wide = [...steps(12, first, 2).reverse(), ...steps(first, far, 2)];
    if (first < 12 || ![1, -1].map(way => seek(wide, way)).includes(true)) { const way = k < n / 2 ? 1 : -1; seek(steps(0, Math.max(0, far), 2), way) || seek(steps(0, Math.max(0, far), 2), -way); } return out;
  });
}
const overSlot = ({ y, low, up, W }) => (a, b) => Math.abs(a) < W / 2 + 3 && b > y - low - 2 && b < y + up + 2, overMagnet = l => (a, b) => l.some(q => Math.hypot(q[0] - a, q[1] - b) < 7.5);
/** The first of these places that leaves room for a bow tie in every side, as far as this is a tile with bow ties; else the first one. */
const clear = (lay, list, over) => lay.tile?.keys && list.find(q => seats(lay.tile.cell, over(q)).every(s => s.length)) || list[0];

/** The slot for a nail: the head goes in between y - low and y, the shaft slides up to y + up. All of it stays under the map, because the frame of a small piece is so thin that the slot would be a hole in it. It goes down a little where a bow tie needs its place. */
const nail = lay => {
  const { outer, map, box: [x0, y0, x1, y1] } = single(lay), w = outer[2] - outer[0], k = Math.min(1, (y1 - y0 - 1.2) / 17), low = 9 * k, up = 8 * k, least = y0 + low + 0.6, top = Math.max(y1 - Math.max(9, w * 0.05) - 12, least), at = y => ({ y, low, up, W: Math.max(6, Math.min(34, w * 0.2, ...[y - low, y + up].map(v => half(map, (x0 + x1) / 2, v) * 2 - 3))) });
  return clear(lay, Array.from({ length: Math.min(31, Math.floor(top - least) + 1) }, (_, i) => at(top - i)), overSlot);
};
/** Where the pockets for magnets are: four of them, under the map on small pieces, where the frame is too thin for them, else close to the edge, which holds better, and nearer to the middle where a bow tie needs their place. On the smallest pieces there is only room for two beside each other, or for one. */
export function magnets(lay) {
  const { outer, map, box } = single(lay), little = lay.size < 100, q = little ? box : outer, mx = (q[0] + q[2]) / 2, my = (q[1] + q[3]) / 2, round = lay.shape === 'hexagon' || lay.shape === 'circle', a = ((q[2] - q[0]) / 2 - 11) * (round ? 0.62 : 1), h = ((q[3] - q[1]) / 2 - 11) * (round ? 0.78 : 1), least = 5.8;
  const fits = l => !little || l.every(([x, y]) => Array.from({ length: 12 }, (_, i) => [x + 5.4 * Math.cos(i * Math.PI / 6), y + 5.4 * Math.sin(i * Math.PI / 6)]).every(p => p[1] > q[1] && p[1] < q[3] && Math.abs(p[0] - mx) < half(map, mx, p[1])));
  const four = f => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => [mx + sx * a * f, my + sy * h * f]), sets = [1, 0.95, 0.9, 0.85, 0.8, 0.75, 0.7, 0.65, 0.6, 0.55, 0.5].filter(f => a * f >= least && h * f >= least).map(four).filter(fits); if (a >= least && h >= least && fits(four(1))) return clear(lay, sets, overMagnet);
  for (let x = Math.max(a, least); x >= least; x -= 0.5) { const two = [[mx - x, my], [mx + x, my]]; if (fits(two)) return two; } return [[mx, my]];
}

/** Where the nail of a piece sits in the end, x is 0. */
export const nailAt = lay => { const { y, up } = nail(lay); return { y: y + up * 0.425 - 1.4 }; };

/** The places of the bow ties of a tile: [{x, y, u: along the seam, v: into the tile}]. They keep clear of the nail slot and the magnets. */
export function ties(lay) {
  const T = lay.tile; if (!T?.keys) return []; const on = seats(T.cell, lay.back === 'nail' ? overSlot(nail(lay)) : lay.back === 'magnets' ? overMagnet(magnets(lay)) : () => false);
  return on.flatMap((l, k) => { if (T.free[k]) return []; const { u, v, m } = sideOf(T.cell, k); return l.map(s => ({ x: m[0] + u[0] * s, y: m[1] + u[1] * s, u, v })); });
}
/** The outline of a bow tie, or of its half in one tile, from a little beyond the seam, `air` wider all around. */
export const tieRing = (t, air = 0, half = false) => { const { neck, end, long } = TIE, a = neck + air, b = end + air, c = long + air; return (half ? [[-a, -1], [a, -1], [a, 0], [b, c], [-b, c], [-a, 0]] : [[-b, -c], [b, -c], [a, 0], [b, c], [-b, c], [-a, 0]]).map(([p, q]) => [t.x + t.u[0] * p + t.v[0] * q, t.y + t.u[1] * p + t.v[1] * q]); };

/** Room for text: half the free width between two heights, seen from the middle. */
function room(lay, lv) {
  const cx = (lay.full[0] + lay.full[2]) / 2, M = 5, [x0, y0, x1, y1] = lay.full, T = lay.tile, P = T ? inset(T.cell, T.free.map(f => f || !T.keys ? M : TIE.long + 4)) : ['hexagon', 'circle'].includes(lay.shape) ? inset(lay.outer, M) : [[x0 + M, y0 + M], [x1 - M, y0 + M], [x1 - M, y1 - M], [x0 + M, y1 - M]], [, foot, , top] = T ? bounds(P) : [0, y0 + M, 0, y1 - M], taken = []; let hi = top;
  if (lay.back === 'nail' && (lv.thick || lv.low) >= 3.2) { const { y, low } = nail(lay); hi = y - low - 5; } else if (lay.back === 'magnets') for (const [x, y] of magnets(lay)) taken.push([x - 8.5, y - 7.5, x + 8.5, y + 7.5]);
  return { cx, lo: foot + 0.01, hi: hi - 0.01, wide: (y0, y1) => { let w = Math.min(half(P, cx, y0), half(P, cx, y1)); for (const [a, b, c, d] of taken) if (b < y1 && d > y0) w = a < cx && c > cx ? 0 : Math.min(w, a > cx ? a - cx : cx - c); return Math.max(0, w); } };
}
/** Sets lines around the middle, the last one with its foot at y0. Null when a line is too long for its place. */
function block(font, lines, cap, minW, y0, R) {
  const step = cap * 1.62, out = []; for (let i = 0; i < lines.length; i++) { const l = setLine(font, lines[i], cap, minW), y = y0 + (lines.length - 1 - i) * step; if (l.width / 2 > R.wide(y + l.bottom, y + Math.max(cap, l.top))) return null; out.push({ l, y }); }
  return { top: y0 + (lines.length - 1) * step + cap, rings: out.flatMap(({ l, y }) => ringsOf(l).map(r => r.map(p => [R.cx + l.width / 2 - p[0], y + p[1]]).reverse())) }; // mirrored, because it is read from below
}
/** Splits words into n lines as even as possible. */
function split(words, n) {
  if (n > words.length) return null; const N = words.length, sum = [0]; for (const w of words) sum.push(sum.at(-1) + w.length + 1);
  const best = Array.from({ length: n + 1 }, () => Array(N + 1).fill(Infinity)), from = best.map(r => r.slice()); best[0][0] = 0;
  for (let k = 1; k <= n; k++) for (let e = k; e <= N; e++) for (let s = k - 1; s < e; s++) { const c = best[k - 1][s] + (sum[e] - sum[s] - 1) ** 2; if (c < best[k][e]) { best[k][e] = c; from[k][e] = s; } }
  const out = []; for (let k = n, e = N; k; k--) { const s = from[k][e]; out.unshift(words.slice(s, e).join(' ')); e = s; } return out;
}

/** The texts on the underside: {rings, depth, lines, cap, credit, tooLong}. `small` is the narrow font for the credit. A tile also has its name there, where the plan of the picture says it: A1 */
export function backText(design, lay, lv, font, small) {
  const w = lay.F.id === 'fine' ? 0.55 : 0.85, depth = Math.round((lay.F.id === 'fine' ? 0.36 : 0.4) / lay.F.layer) * lay.F.layer, R = room(lay, lv), width = lay.full[2] - lay.full[0];
  // The credit stands as low as it can; the message gets the best place and wins when there is no room for both.
  const seats = list => { const out = []; for (const lines of list) { const cap = Math.max(...lines.map(s => minCap(small, s, w))); for (let y = R.lo; y < R.lo + (R.hi - R.lo) * 0.45; y += 1) { const b = block(small, lines, cap, w, y, R); if (b) { out.push({ ...b, lines, step: cap * 2.1 }); break; } } } const lowest = out.slice().sort((a, b) => a.top - b.top)[0] || null; return { lowest, fair: out.filter(c => c.top <= lowest.top + c.step) }; };
  const typed = printable(font, design.message.replace(/\s*\n\s*/g, ' ')).trim(), forced = design.message.split('\n').map(s => printable(font, s).trim()).filter(Boolean), words = typed.split(/\s+/).filter(Boolean);
  const tag = lay.tile && [Math.min(14, width * 0.06), 7, 5].map(cap => ({ cap, b: block(small, [lay.tile.name], cap, w, R.hi - cap, R) })).find(q => q.b), head = R.hi - (tag ? tag.cap * 1.7 : 0);
  const write = foot => {
    const low = minCap(font, typed, w), high = Math.max(low, Math.min(15, width * 0.062)), tries = forced.length > 1 ? [forced] : []; let best = null; for (let n = 1; n <= Math.min(7, words.length); n++) tries.push(split(words, n));
    for (const [i, lines] of tries.entries()) {
      for (let cap = high; ; cap = Math.max(low, cap * 0.95)) { const tall = (lines.length - 1) * cap * 1.62 + cap; if (best && cap <= best.cap * 1.04) break; if (tall <= head - foot) { const b = block(font, lines, cap, w, foot + (head - foot - tall) * 0.52, R); if (b) { best = { ...b, cap, lines }; break; } } if (cap <= low) break; }
      if (i === 0 && forced.length > 1 && best) break; // the person's own line breaks
    } return best;
  };
  let credit = null, best = null; for (const { lowest, fair } of [seats(CREDIT), seats(SHORT)]) {
    if (!lowest) continue; if (!words.length) { credit = fair[0]; break; } const m = write(lowest.top + 8); if (!m) continue;
    best = m; credit = lowest; for (const c of fair) { const q = write(c.top + 8); if (q && q.cap >= m.cap * 0.93) { best = q; credit = c; break; } } break;
  }
  if (words.length && !best) { best = write(R.lo); if (!best) credit = seats(CREDIT).lowest || seats(SHORT).lowest; }
  return { rings: [...(credit?.rings || []), ...(best?.rings || []), ...(tag ? tag.b.rings : [])], depth, lines: best?.lines || [], cap: best?.cap || 0, credit: credit?.lines || null, tooLong: words.length > 0 && !best, missing: missing(font, design.message) };
}

/** How far the first layers at a seam step back, in mm. */
const FOOT = 0.3;
/** Cuts all of that out of the base plate: a slot for a nail head or pockets for round magnets, and the texts. */
export const cutBack = (K, lay, lv, plate, text) => { const h = holes(K, lay, lv, text); return h ? plate.subtract(h) : plate; };
/** Everything that is cut out of the back, as one solid, or null. */
export function holes(K, lay, lv, text) {
  const thick = lv.thick || lv.low, cut = [];
  if (lay.back === 'nail' && thick >= 3.2) {
    const lip = thick >= 4.4 ? 1.6 : 1.1, head = thick >= 4.4 ? 2.2 : 1.5, { W, y, low, up } = nail(lay), box = (a, b, c, d, z, h) => K.Manifold.cube([c - a, d - b, h]).translate([a, b, z]);
    // the head goes in below, the shaft slides up behind the lip; the nail may sit anywhere along the slot
    cut.push(box(-W / 2, y - low, W / 2, y, -1, lip + head + 1), box(-W / 2 - 1, y - low, W / 2 + 1, y + up, lip, head), box(-W / 2, y - 1, W / 2, y + up * 0.425, -1, lip + 1.5));
  } else if (lay.back === 'magnets') {
    const d = Math.min(2.2, thick - 0.8); if (d > 0.9) for (const [x, y] of magnets(lay)) cut.push(K.Manifold.cylinder(d + 1, 5.1, 5.1, 48).translate([x, y, -1]));
  }
  for (const t of ties(lay)) { const c = K.section([tieRing(t, TIE.air, true)]); cut.push(c.extrude(TIE.deep + 1).translate([0, 0, -1]), c.offset(0.3, 'Miter', 2).extrude(1.4).translate([0, 0, -1])); }      // a little wider at the bottom, where the first layer of a print spreads
  // the first layers of a print spread a little: along a seam they step back, so that two tiles touch where they are seen
  if (lay.tile) { const P = lay.outer, l = seamsOf(lay, P).flatMap((on, i) => { if (!on) return []; const a = P[i], b = P[(i + 1) % P.length], k = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = -(b[1] - a[1]) / k, y = (b[0] - a[0]) / k; return [[[a[0] - x, a[1] - y], [b[0] - x, b[1] - y], [b[0] + x * FOOT, b[1] + y * FOOT], [a[0] + x * FOOT, a[1] + y * FOOT]]]; }); if (l.length) cut.push(K.section(l).extrude(1.4).translate([0, 0, -1])); }
  if (text?.rings.length) cut.push(K.section(text.rings).extrude(text.depth + 1).translate([0, 0, -1]));
  if (lv.sink) cut.push(K.section([lay.hole]).extrude(lv.sink + 1).translate([0, 0, lv.rim - lv.sink]));      // the tray that a resin map lies in
  return cut.length ? K.Manifold.union(cut) : null;
}

/** The base as it is seen from below: the plate with everything cut out, the floor of the letters, and the dark inside of the holes. */
export function backMeshes(K, lay, lv, text, role) {
  return K.sync(() => {
    const bare = lay.style === 'none', top = bare ? Math.max(1, lv.low - lv.water - 0.4) : lv.rim, S = K.section([lay.outer]), out = [{ role, ...K.mesh(cutBack(K, lay, lv, S.extrude(top), text)) }];
    if (text.rings.length) out.push({ role, shade: 0.74, ...K.mesh(K.section(text.rings).extrude(0.02).translate([0, 0, text.depth - 0.02])) });
    const hole = []; if (lay.back === 'nail' && (lv.thick || lv.low) >= 3.2) { const { W, y, low, up } = nail(lay); hole.push([[-W / 2, y - low], [W / 2, y - low], [W / 2, y + up * 0.425], [-W / 2, y + up * 0.425]]); } else if (lay.back === 'magnets') for (const [x, y] of magnets(lay)) hole.push(Array.from({ length: 48 }, (_, i) => [x + 5.1 * Math.cos(i * Math.PI / 24), y + 5.1 * Math.sin(i * Math.PI / 24)])); const own = ties(lay); if (own.length) hole.push(...K.section(own.map(t => tieRing(t, 0, true))).intersect(S).toPolygons());
    if (hole.length) out.push({ role, shade: 0.5, hole: true, ...K.mesh(K.section(hole).extrude(0.02).translate([0, 0, 1])) });
    return out;
  });
}
