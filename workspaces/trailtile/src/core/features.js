// From map tiles to clean shapes in mm: everything that is too thin to print is widened, merged or left out here,
// so the preview and the print file show the same thing.
import { ringArea, simplify } from './geo.js';

/** Tile units -> mm (map tiles and the model differ only by a shift, a scale and a turn). */
function affine(place, z, x, y, extent) {
  const n = 2 ** z, o = place.worldToMm(x / n, y / n), e = place.worldToMm((x + 1) / n, y / n), s = place.worldToMm(x / n, (y + 1) / n);
  const ax = (e[0] - o[0]) / extent, ay = (e[1] - o[1]) / extent, bx = (s[0] - o[0]) / extent, by = (s[1] - o[1]) / extent;
  return p => [o[0] + p[0] * ax + p[1] * bx, o[1] + p[0] * ay + p[1] * by];
}
const inBox = (r, b) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const p of r) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; } return x1 > b[0] && x0 < b[2] && y1 > b[1] && y0 < b[3]; };

/** All features of the layers wanted, in mm: {areas: [{layer, p, rings}], lines: [{layer, p, line}], points: [{layer, p, at}]}. */
export function collect(tiles, place, box, wanted, tol = 0.03, coarse = {}) {
  const areas = [], lines = [], points = [], seen = new Set(), pad = [box[0] - 2, box[1] - 2, box[2] + 2, box[3] + 2];
  for (const t of tiles) for (const layer in t.layers) {
    const want = wanted[layer]; if (!want) continue;
    const L = t.layers[layer], to = affine(place, t.z, t.x, t.y, L.extent);
    for (const f of L.features) {
      if (!want(f.props, f.type)) continue;
      if (f.type === 1) { for (const part of f.parts) { const at = to(part[0]), key = layer + (f.props.name || '') + Math.round(at[0] * 3) + ',' + Math.round(at[1] * 3); if (part[0][0] < 0 || part[0][1] < 0 || part[0][0] > L.extent || part[0][1] > L.extent || seen.has(key)) continue; seen.add(key); points.push({ layer, p: f.props, at }); } }
      else if (f.type === 2) { for (const part of f.parts) { const line = simplify(part.map(to), tol); if (line.length > 1 && inBox(line, pad)) lines.push({ layer, p: f.props, line }); } }
      else {
        const rings = []; let keep = true;
        for (const part of f.parts) {
          const outer = ringArea(part) > 0; let r = part.map(to); if (!outer && !keep) continue;
          if (outer) keep = inBox(r, pad); if (!keep) continue;
          r = simplify(r.length > 3 && r[0][0] === r.at(-1)[0] && r[0][1] === r.at(-1)[1] ? r : r.concat([r[0]]), coarse[layer] || tol); r.pop(); if (r.length < 3) continue; r.reverse(); r.outer = outer; rings.push(r);
        }
        if (rings.length) areas.push({ layer, p: f.props, rings });
      }
    }
  }
  return { areas, lines, points };
}

/**
 * Lines drawn with a round pen, as many small overlapping pieces that are united afterwards: a quad per straight bit,
 * a wedge in gentle bends, a disc in sharp bends and at the ends.
 */
export function pen(lines, width, out = []) {
  const r = width / 2, n = Math.max(8, Math.min(18, Math.round(8 + r * 6))), ci = Array.from({ length: n }, (_, i) => [r * Math.cos(i / n * 2 * Math.PI), r * Math.sin(i / n * 2 * Math.PI)]);
  const disc = (x, y) => out.push(ci.map(c => [x + c[0], y + c[1]]));
  for (const l of lines) {
    let px = 0, py = 0, had = false; const m = l.length, loop = m > 3 && Math.abs(l[0][0] - l[m - 1][0]) + Math.abs(l[0][1] - l[m - 1][1]) < 1e-6; disc(...l[0]); if (!loop) disc(...l[m - 1]);
    for (let i = 1; i < m; i++) {
      const [u, v] = l[i - 1], [x, y] = l[i], d = Math.hypot(x - u, y - v); if (d < 1e-6) continue;
      const nx = -(y - v) / d * r, ny = (x - u) / d * r; out.push([[u - nx, v - ny], [x - nx, y - ny], [x + nx, y + ny], [u + nx, v + ny]]);
      if (had) { const dot = (px * nx + py * ny) / (r * r), cr = px * ny - py * nx; if (dot < 0.86) disc(u, v); else if (cr > 1e-9) out.push([[u, v], [u - px, v - py], [u - nx, v - ny]]); else if (cr < -1e-9) out.push([[u, v], [u + nx, v + ny], [u + px, v + py]]); }
      px = nx; py = ny; had = true;
    }
  }
  return out;
}
export const strokes = (K, groups) => K.section(groups.flatMap(([lines, w]) => pen(lines, w)));

/** Drops pieces and holes smaller than the given areas (mm²). */
export function sieve(K, cs, piece, hole = piece) {
  const rings = cs.toPolygons(), keep = rings.filter(r => { const a = ringArea(r); return a > 0 ? a >= piece : -a >= hole; });
  return keep.length === rings.length ? cs : K.section(keep);
}
/** Opening after closing: gaps under `gap` are filled, parts thinner than `wall` disappear. */
export function tidy(K, cs, gap, wall, { area = wall * wall * 2, hole = area, join = 'Round', simple = 0.02 } = {}) {
  if (cs.isEmpty()) return cs;
  const o = (c, d) => c.offset(d, join, 2, join === 'Round' ? (Math.abs(d) < 0.2 ? 8 : 12) : 0);
  let c = cs.simplify(simple); if (gap > 0) c = o(o(c, gap / 2), -gap / 2).simplify(simple); if (wall > 0) c = o(o(c, -wall / 2), wall / 2);
  return sieve(K, c.simplify(simple), area, hole);
}

/** How the shapes of a map are tidied up: in a very small picture nobody sees narrow gaps and thin parts, and closing them takes most of the time. rough: how many mm a shape may be off there. */
export const tidier = rough => rough ? (K, cs, gap, wall, { area = wall * wall * 2, hole = area } = {}) => cs.isEmpty() ? cs : sieve(K, cs.simplify(rough), area, hole) : tidy;

/** Pieces thinner than `wall` are not lost but widened to it. */
export function widen(K, cs, gap, wall, opts) { const seg = 12, core = cs.offset(-wall / 2, 'Round', 2, seg).offset(wall / 2, 'Round', 2, seg), thin = sieve(K, cs.subtract(core.offset(0.02, 'Round', 2, seg)), wall * wall * 0.3); return thin.isEmpty() ? tidy(K, cs, gap, wall, opts) : tidy(K, cs.add(thin.offset(wall * 0.35, 'Round', 2, seg)), gap, wall, opts); }

/** Chains line pieces whose ends meet. */
export function joined(lines, tol = 0.06) {
  const key = p => Math.round(p[0] / tol) + ',' + Math.round(p[1] / tol), ends = new Map(), used = new Uint8Array(lines.length), add = (p, i) => { const k = key(p); ends.has(k) ? ends.get(k).push(i) : ends.set(k, [i]); };
  lines.forEach((l, i) => { add(l[0], i); add(l.at(-1), i); });
  const next = (p, i) => (ends.get(key(p)) || []).filter(j => j !== i && !used[j]), out = [];
  for (let i = 0; i < lines.length; i++) {
    if (used[i]) continue; used[i] = 1; let l = lines[i].slice();
    for (const side of [0, 1]) for (;;) { const p = l.at(-1), c = next(p, i); if (!c.length) { if (!side) l.reverse(); break; } const j = c[0]; used[j] = 1; const m = lines[j]; l = l.concat(key(m[0]) === key(p) ? m.slice(1) : m.slice(0, -1).reverse()); }
    out.push(l);
  }
  return out;
}
