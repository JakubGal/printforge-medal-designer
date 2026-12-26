// The underside of the piece: what holds it on the wall, a personal message, and the credit for the map data.
// Everything is cut into the flat base, so it costs no filament, no extra colour and no support.
import { printable, minCap, setLine, ringsOf } from './text.js';
import { inset } from './layout.js';

/** What OpenMapTiles and OpenStreetMap ask for on printed maps, from the widest to the narrowest. The short ones are for pieces without room for both names. */
const CREDIT = [['MAP BY OPENMAPTILES, DATA FROM OPENSTREETMAP', 'OPENSTREETMAP.ORG/COPYRIGHT'], ['MAP BY OPENMAPTILES', 'DATA FROM OPENSTREETMAP', 'OPENSTREETMAP.ORG/COPYRIGHT'], ['MAP BY OPENMAPTILES', 'DATA FROM', 'OPENSTREETMAP.ORG', '/COPYRIGHT'], ['OPENMAPTILES', 'OPENSTREETMAP.ORG', '/COPYRIGHT']];
const SHORT = [['MAP DATA FROM', 'OPENSTREETMAP.ORG/COPYRIGHT'], ['MAP DATA FROM', 'OPENSTREETMAP.ORG', '/COPYRIGHT'], ['OPENSTREETMAP.ORG', '/COPYRIGHT']];

const nail = lay => { const w = lay.full[2] - lay.full[0]; return { W: Math.min(34, w * 0.2), y: lay.box[3] - Math.max(9, w * 0.05) - 12 }; };
/** Under the map on small pieces, where the frame is too thin for them; else close to the edge, which holds better. */
const magnets = lay => { const q = lay.size >= 100 ? lay.full : lay.box, a = (q[2] - q[0]) / 2 - 11, h = (q[3] - q[1]) / 2 - 11, my = (q[1] + q[3]) / 2, k = lay.shape === 'hexagon' || lay.shape === 'circle' ? 0.62 : 1; return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => [sx * a * k, my + sy * h * (k === 1 ? 1 : 0.78)]); };

/** Room for text: half the free width between two heights, seen from the middle. */
function room(lay, lv) {
  const cx = (lay.full[0] + lay.full[2]) / 2, M = 5, [x0, y0, x1, y1] = lay.full, P = ['hexagon', 'circle'].includes(lay.shape) ? inset(lay.outer, M) : [[x0 + M, y0 + M], [x1 - M, y0 + M], [x1 - M, y1 - M], [x0 + M, y1 - M]], taken = []; let hi = y1 - M;
  if (lay.back === 'nail' && (lv.thick || lv.low) >= 3.2) { const { W, y } = nail(lay); hi = y - 14; } else if (lay.back === 'magnets') for (const [x, y] of magnets(lay)) taken.push([x - 8.5, y - 7.5, x + 8.5, y + 7.5]);
  const at = y => { let a = Infinity; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; if ((p[1] > y) === (q[1] > y)) continue; a = Math.min(a, Math.abs(p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]) - cx)); } return a === Infinity ? 0 : a; };
  return { cx, lo: y0 + M + 0.01, hi: hi - 0.01, wide: (y0, y1) => { let w = Math.min(at(y0), at(y1)); for (const [a, b, c, d] of taken) if (b < y1 && d > y0) w = a < cx && c > cx ? 0 : Math.min(w, a > cx ? a - cx : cx - c); return Math.max(0, w); } };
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

/** The texts on the underside: {rings, depth, lines, cap, credit, tooLong}. `small` is the narrow font for the credit. */
export function backText(design, lay, lv, font, small) {
  const w = lay.F.id === 'fine' ? 0.55 : 0.85, depth = Math.round((lay.F.id === 'fine' ? 0.36 : 0.4) / lay.F.layer) * lay.F.layer, R = room(lay, lv), width = lay.full[2] - lay.full[0];
  // The credit stands as low as it can; the message gets the best place and wins when there is no room for both.
  const seats = list => { const out = []; for (const lines of list) { const cap = Math.max(...lines.map(s => minCap(small, s, w))); for (let y = R.lo; y < R.lo + (R.hi - R.lo) * 0.45; y += 1) { const b = block(small, lines, cap, w, y, R); if (b) { out.push({ ...b, lines, step: cap * 2.1 }); break; } } } const lowest = out.slice().sort((a, b) => a.top - b.top)[0] || null; return { lowest, fair: out.filter(c => c.top <= lowest.top + c.step) }; };
  const typed = printable(font, design.message.replace(/\s*\n\s*/g, ' ')).trim(), forced = design.message.split('\n').map(s => printable(font, s).trim()).filter(Boolean), words = typed.split(/\s+/).filter(Boolean);
  const head = R.hi;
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
  return { rings: [...(credit?.rings || []), ...(best?.rings || [])], depth, lines: best?.lines || [], cap: best?.cap || 0, credit: credit?.lines || null, tooLong: words.length > 0 && !best };
}

/** Cuts all of that out of the base plate: a slot for a nail head or pockets for round magnets, and the texts. */
export const cutBack = (K, lay, lv, plate, text) => { const h = holes(K, lay, lv, text); return h ? plate.subtract(h) : plate; };
/** Everything that is cut out of the back, as one solid, or null. */
export function holes(K, lay, lv, text) {
  const thick = lv.thick || lv.low, cut = [];
  if (lay.back === 'nail' && thick >= 3.2) {
    const lip = thick >= 4.4 ? 1.6 : 1.1, head = thick >= 4.4 ? 2.2 : 1.5, { W, y } = nail(lay), box = (a, b, c, d, z, h) => K.Manifold.cube([c - a, d - b, h]).translate([a, b, z]);
    // the head goes in below, the shaft slides up behind the lip; the nail may sit anywhere along the slot
    cut.push(box(-W / 2, y - 9, W / 2, y, -1, lip + head + 1), box(-W / 2 - 1, y - 9, W / 2 + 1, y + 8, lip, head), box(-W / 2, y - 1, W / 2, y + 3.4, -1, lip + 1.5));
  } else if (lay.back === 'magnets') {
    const d = Math.min(2.2, thick - 0.8); if (d > 0.9) for (const [x, y] of magnets(lay)) cut.push(K.Manifold.cylinder(d + 1, 5.1, 5.1, 48).translate([x, y, -1]));
  }
  if (text?.rings.length) cut.push(K.section(text.rings).extrude(text.depth + 1).translate([0, 0, -1]));
  if (lv.sink) cut.push(K.section([lay.hole]).extrude(lv.sink + 1).translate([0, 0, lv.rim - lv.sink]));      // the tray that a resin map lies in
  return cut.length ? K.Manifold.union(cut) : null;
}

/** The base as it is seen from below: the plate with everything cut out, the floor of the letters, and the dark inside of the holes. */
export function backMeshes(K, lay, lv, text, role) {
  return K.sync(() => {
    const bare = lay.style === 'none', top = bare ? Math.max(1, lv.low - lv.water - 0.4) : lv.rim, S = K.section([lay.outer]), out = [{ role, ...K.mesh(cutBack(K, lay, lv, S.extrude(top), text)) }];
    if (text.rings.length) out.push({ role, shade: 0.74, ...K.mesh(K.section(text.rings).extrude(0.02).translate([0, 0, text.depth - 0.02])) });
    const hole = []; if (lay.back === 'nail' && (lv.thick || lv.low) >= 3.2) { const { W, y } = nail(lay); hole.push([[-W / 2, y - 9], [W / 2, y - 9], [W / 2, y + 3.4], [-W / 2, y + 3.4]]); } else if (lay.back === 'magnets') for (const [x, y] of magnets(lay)) hole.push(Array.from({ length: 48 }, (_, i) => [x + 5.1 * Math.cos(i * Math.PI / 24), y + 5.1 * Math.sin(i * Math.PI / 24)]));
    if (hole.length) out.push({ role, shade: 0.5, hole: true, ...K.mesh(K.section(hole).extrude(0.02).translate([0, 0, 1])) });
    return out;
  });
}
