// The borders between countries on the map of one of them: thin lines out of the map tiles, which meet the raised line around the country itself.
import { edgeOf, hasOthers, widthOf } from './border.js';
import { joined, pen, sieve, tidier } from './features.js';
import { simplify, ringArea } from './geo.js';
import { steady, smooth } from './scene.js';

/** The pieces of a line in a square from 0 to n. A map tile holds a little more than its own land; without that the lines of two tiles meet end to end. */
function inside(l, n) {
  const out = []; let on = null;
  for (let i = 1; i < l.length; i++) {
    const [x, y] = l[i - 1], dx = l[i][0] - x, dy = l[i][1] - y; let a = 0, b = 1; for (const [d, r] of [[-dx, x], [dx, n - x], [-dy, y], [dy, n - y]]) if (d < 0) a = Math.max(a, r / d); else if (d > 0) b = Math.min(b, r / d); else if (r < 0) b = -1;
    if (a >= b) { on = null; continue; } if (!on || a > 0) out.push(on = [[x + dx * a, y + dy * a]]); on.push([x + dx * b, y + dy * b]); if (b < 1) on = null;
  }
  return out;
}
/** Lines whose ends meet become one, also where the ends lie a hundredth of a mm apart. */
const chained = lines => { const by = d => l => l.map(p => [p[0] + d, p[1] + d]); return joined(joined(lines).map(by(0.03))).map(by(-0.03)); };
/** Points that lie d mm apart at most. */
const dense = (l, d) => l.flatMap((p, i) => { if (!i) return [p]; const [x, y] = l[i - 1], n = Math.ceil(Math.hypot(p[0] - x, p[1] - y) / d); return Array.from({ length: n }, (_, k) => [x + (p[0] - x) * (k + 1) / n, y + (p[1] - y) * (k + 1) / n]); });
/** What lies nearest to a point on some rings: (x, y) => [x, y, how far away]. */
function nearest(rings) {
  const S = Float64Array.from(rings.flatMap(r => r.flatMap((p, i) => { const [x, y] = r.at(i - 1); return [x, y, p[0] - x, p[1] - y]; })));
  return (x, y) => { let d = Infinity, u = 0, v = 0; for (let i = 0; i < S.length; i += 4) { const a = x - S[i], b = y - S[i + 1], p = S[i + 2], q = S[i + 3], t = Math.max(0, Math.min(1, (a * p + b * q) / (p * p + q * q || 1))), e = (a - p * t) ** 2 + (b - q * t) ** 2; if (e < d) { d = e; u = S[i] + p * t; v = S[i + 1] + q * t; } } return [u, v, Math.sqrt(d)]; };
}

/**
 * The borders between countries as lines in mm, {lines, wide}. Beside the border of the country itself, which is drawn already, there are none, and those that come from farther away end on it.
 * tiles: from loadMap(); own: rings of the outline that is drawn, none when it is not.
 */
export function others(design, lay, tiles, own = []) {
  const { placement: P, D, box, scale } = lay, { rough = 0 } = D, width = widthOf(design, lay), wide = Math.max(D.wall, width * 0.5), room = 3, here = (x, y) => x > box[0] - room && y > box[1] - room && x < box[2] + room && y < box[3] + room, plain = [], claims = {};
  for (const t of tiles) {
    const L = t.layers.boundary, s = 2 ** -t.z; for (const f of L?.features || []) {
      const { admin_level: level, maritime, claimed_by: by } = f.props; if (f.type !== 2 || level !== 2 || maritime) continue;
      for (const part of f.parts) for (const q of inside(part, L.extent)) {
        const l = q.map(([u, v]) => P.worldToMm((t.x + u / L.extent) * s, (t.y + v / L.extent) * s)), X = l.map(p => p[0]), Y = l.map(p => p[1]);
        if (Math.max(...X) > box[0] - room && Math.max(...Y) > box[1] - room && Math.min(...X) < box[2] + room && Math.min(...Y) < box[3] + room) (by ? claims[by] ||= [] : plain).push(l);
      }
    }
  }
  // some neighbours see their border in different places: then the line of one of them is enough
  const long = k => claims[k].reduce((s, l) => s + l.length, 0), said = []; for (const k of Object.keys(claims).sort((a, b) => long(b) - long(a))) { const to = nearest(said.map(l => [...l, ...l.slice(1, -1).reverse()])), more = claims[k].filter(l => !(to(...l[l.length >> 1])[2] < 25000 * scale)); plain.push(...more); said.push(...more); }
  const to = own.length ? nearest(own) : null, air = width / 2 + wide / 2 + 0.8, lines = [];
  for (const c of chained(plain)) {
    if (Math.hypot(c[0][0] - c.at(-1)[0], c[0][1] - c.at(-1)[1]) < 0.1 && Math.abs(ringArea(c)) < 6) continue;      // a tiny country inside another one would only be a blot
    const l = dense(c, 0.4), far = l.map(p => !here(...p) ? -1 : to ? to(...p)[2] : Infinity);
    for (let i = 0, from = -1; i <= l.length; i++) {
      if (far[i] > air) { if (from < 0) from = i; continue; } if (from < 0) continue; const q = l.slice(from, i), most = Math.max(...far.slice(from, i));
      if (most > air + 1.2) { if (far[from - 1] >= 0) q.unshift(to(...q[0]).slice(0, 2)); if (far[i] >= 0) q.push(to(...q.at(-1)).slice(0, 2)); lines.push(rough ? simplify(q, rough) : smooth(simplify(steady(q, wide * 0.7), 0.05), wide * 0.22)); } from = -1;
    }
  }
  return { lines, wide };
}

/** The raised lines of all borders on a map, in mm: {rings, width}, or null: the one of the country itself, see edgeOf(), and with it those of its neighbours. Call it inside K.sync. */
export function frontiers(K, design, lay, area) {
  const edge = edgeOf(K, design, lay, area.land); if (!hasOthers(design)) return edge; const { D } = lay, { lines, wide } = others(design, lay, area.tiles, edge ? area.land.own : []); if (!lines.length) return edge;
  const thin = sieve(K, K.section(pen(lines, wide)), wide * 4).intersect(K.section([lay.inner]).offset(-0.02, 'Miter', 2)), all = tidier(D.rough)(K, edge ? thin.add(K.section(edge.rings)) : thin, D.gap, 0, { area: wide * wide * 3, hole: 0.6 });
  return { rings: all.isEmpty() ? [] : all.toPolygons(), width: edge?.width || wide };
}
