// Coloured parts for a map that is printed in resin, in one colour: the run, rivers and parks come from a filament printer, are
// dropped into pockets of the map from above and glued. A part has upright sides and a flat floor, so it prints without supports;
// its pocket is the same outline, a little wider on every side.
import { ringArea } from './geo.js';
import { pen as stroke } from './features.js';
import { setLine, ringsOf, place } from './text.js';

/** An outline moved by d. Its corners get round, never more than 0.004 mm off a true circle. */
const grow = (c, d) => c.isEmpty() || !d ? c : c.offset(d, 'Round', 2, Math.max(8, Math.ceil(35 * Math.sqrt(Math.abs(d)))));
const rings = c => c.isEmpty() ? [] : c.toPolygons(), pieces = c => c.isEmpty() ? [] : c.decompose();
/** An outline made smaller by d. The library leaves specks behind here and there; grown again they would turn into discs, so they are simplified away. */
const shrink = (c, d) => grow(c, -d).simplify(0.002);
/** What a round pen of width w can draw inside an outline: narrower bits disappear, sharp points get blunt. */
const open = (c, w) => grow(shrink(c, w / 2), w / 2);
const sound = rs => (Array.isArray(rs) ? rs : []).filter(r => r?.length > 2 && Array.from(r).every(p => Math.abs(p?.[0]) < 1e4 && Math.abs(p[1]) < 1e4)), num = (v, d) => Number.isFinite(v) ? v : d;
const boxOf = rs => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const r of rs) for (const [x, y] of r) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; } return [a, b, c, d]; };
/** Growing and shrinking leaves barbs here and there, a few hundredths of a millimetre long and almost without width: corners where the outline turns back. */
const smooth = rs => rs.map(r => { const q = r.slice(); for (let i = 0; i < q.length && q.length > 3;) { const a = q[(i + q.length - 1) % q.length], b = q[i], c = q[(i + 1) % q.length], ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1]; if (ux * vx + uy * vy < 0 && Math.abs(ux * vy - uy * vx) < 0.002) { q.splice(i, 1); i = Math.max(0, i - 1); } else i++; } return q; });
/** A bar across a line from (x, y) in the direction (nx, ny), from a to b along it and h wide to both sides. */
const bar = (x, y, nx, ny, a, b, h) => [[h, a], [h, b], [-h, b], [-h, a]].map(([u, v]) => [x + ny * u + nx * v, y - nx * u + ny * v]);
/** A test whether points lie inside outlines, quick for many points. */
function within(rs) {
  const [x0, y0, x1, y1] = boxOf(rs), n = Math.max(1, Math.min(5000, Math.ceil((y1 - y0) / 0.5))), row = y => Math.max(0, Math.min(n - 1, Math.floor((y - y0) / (y1 - y0) * n))), rows = Array.from({ length: n }, () => []);
  for (const r of rs) for (let i = 0, j = r.length - 1; i < r.length; j = i++) for (let k = row(Math.min(r[i][1], r[j][1])), e = row(Math.max(r[i][1], r[j][1])); k <= e; k++) rows[k].push(r[i], r[j]);
  return (x, y) => { if (!(x > x0 && x < x1 && y > y0 && y < y1)) return false; let on = false; const v = rows[row(y)]; for (let i = 0; i < v.length; i += 2) { const p = v[i], q = v[i + 1]; if ((p[1] > y) !== (q[1] > y) && x < (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]) + p[0]) on = !on; } return on; };
}

/** The edges of outlines, the shape on their left, sorted into squares of half a millimetre so that neighbours are found fast. */
function edges(rs) {
  const C = 0.5, E = [], cells = new Map(), cell = v => Math.floor(v / C), key = (i, j) => (i + 5e4) * 1e5 + j + 5e4;
  rs.forEach((r, k) => {
    const from = E.length; let s = 0;
    r.forEach(([x, y], v) => {
      const [p, q] = r[(v + 1) % r.length], l = Math.hypot(p - x, q - y); if (l < 1e-9) return; const n = E.length, j0 = cell(Math.min(y, q)), j1 = cell(Math.max(y, q)), at = t => x + (p - x) * Math.max(0, Math.min(1, (t - y) / (q - y))); E.push({ x, y, ux: (p - x) / l, uy: (q - y) / l, l, s, k, all: 0, before: null }); s += l;
      for (let j = j0; j <= j1; j++) { const a = j1 > j0 ? at(j * C) : x, b = j1 > j0 ? at((j + 1) * C) : p; for (let i = cell(Math.min(a, b)), e = cell(Math.max(a, b)); i <= e; i++) { const o = key(i, j), c = cells.get(o); if (c) c.push(n); else cells.set(o, [n]); } }
    });
    for (let i = from; i < E.length; i++) { E[i].all = s; E[i].before = E[i > from ? i - 1 : E.length - 1]; }
  });
  return {
    E,
    around(x0, y0, x1, y1, see) { for (let i = cell(x0 - 0.01), a = cell(x1 + 0.01); i <= a; i++) for (let j = cell(y0 - 0.01), b = cell(y1 + 0.01); j <= b; j++) { const c = cells.get(key(i, j)); if (c) for (const id of c) see(E[id]); } },
    /** How long the way along the outline is from place s on edge e to place t on edge f. */
    way(e, s, f, t) { if (e.k !== f.k) return Infinity; const w = Math.abs(e.s + s - f.s - t); return Math.min(w, e.all - w); },
  };
}

/**
 * Finds where resin is thinner than `wall`: between two pockets, two bends of the same one, or a pocket and the edge of the map. A ray goes
 * straight in from every bit of the outline and hit(x, y, nx, ny, h, t) gets its start, its direction, half the width it stands for and the
 * thickness. Every corner is thin at its tip; that counts only for spikes, where the way around the tip is long.
 */
function thin(rs, wall, hit) {
  const { E, around, way } = edges(rs);
  for (const e of E) {
    const nx = -e.uy, ny = e.ux, m = Math.ceil(e.l / 0.12), h = e.l / m / 2;
    for (let q = 0; q < m; q++) {
      const s = (q * 2 + 1) * h, x = e.x + e.ux * s, y = e.y + e.uy * s, X = x + nx * wall, Y = y + ny * wall; let t = wall, w = null, at = 0;
      around(Math.min(x, X), Math.min(y, Y), Math.max(x, X), Math.max(y, Y), f => { const cr = nx * f.uy - ny * f.ux; if (cr < 1e-9 || f === e) return; const dx = f.x - x, dy = f.y - y, d = (dx * f.uy - dy * f.ux) / cr, b = (dx * ny - dy * nx) / cr; if (d > -1e-9 && d < t && b > -1e-9 && b < f.l + 1e-9) { t = Math.max(0, d); w = f; at = b; } });
      if (w && way(e, s, w, at) > 2.5 * t + 0.02) hit(x, y, nx, ny, h, t);
    }
  }
}

/** Two round ends that only just touch hang together by a thread: there the outline has a notch, and straight through the shape the other side is closer than `max`. Returns bars that cut such threads. */
function threads(rs, max, apart) {
  const { E, around, way } = edges(rs), out = [];
  for (const e of E) {
    const b = e.before, turn = b.ux * e.uy - b.uy * e.ux; if (turn > 0 || (turn > -0.2 && b.ux * e.ux + b.uy * e.uy > 0)) continue; const found = [], seen = new Set();
    around(e.x - max, e.y - max, e.x + max, e.y + max, f => { if (seen.has(f)) return; seen.add(f); const s = Math.max(0, Math.min(f.l, (e.x - f.x) * f.ux + (e.y - f.y) * f.uy)), nx = f.x + f.ux * s - e.x, ny = f.y + f.uy * s - e.y, t = Math.hypot(nx, ny); if (t < max && way(e, 0, f, s) > 2.5 * t + 0.02) found.push({ nx, ny, t }); });
    // the closest place that is reached without leaving the shape on the way
    const to = found.sort((p, q) => p.t - q.t).find(({ nx, ny, t }) => { if (t < 1e-5) return true; if (b.ux * ny - b.uy * nx <= 0 && e.ux * ny - e.uy * nx <= 0) return false; for (const f of seen) { const cr = nx * f.uy - ny * f.ux; if (Math.abs(cr) < 1e-12) continue; const dx = f.x - e.x, dy = f.y - e.y, u = (dx * f.uy - dy * f.ux) / cr, v = (dx * ny - dy * nx) / cr; if (u > 0.01 && u < 0.99 && v > 0 && v < f.l) return false; } return true; });
    if (!to) continue; let { nx, ny, t } = to; if (t < 1e-5) { nx = -b.uy - e.uy; ny = b.ux + e.ux; } const l = Math.hypot(nx, ny) || 1; out.push({ k: e.k, r: bar(e.x, e.y, nx / l, ny / l, -0.05, t + 0.05, apart / 2) });
  }
  return out;
}

/**
 * Cuts a piece that is too tall or too long to print well. Straight cuts in twelve directions are tried, a millimetre apart: the best one leaves
 * few pieces and goes through little material, so a line gets cut straight across. P: points of its top (x, y, z).
 */
function divide(K, cs, P, high, long, apart, top) {
  const rs = cs.toPolygons(), need = b => Math.max(1, Math.ceil((b[5] - b[2]) / high)) * Math.max(1, Math.ceil((b[3] - b[0]) / long)) * Math.max(1, Math.ceil((b[4] - b[1]) / long)), none = () => [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity, 0]; let best = null;
  const join = (a, b) => { const q = a.slice(); for (let k = 0; k < 3; k++) { if (b[k] < q[k]) q[k] = b[k]; if (b[k + 3] > q[k + 3]) q[k + 3] = b[k + 3]; } q[6] += b[6]; return q; };
  for (let a = 0; a < 12; a++) {
    const c = Math.cos(a * Math.PI / 12), s = Math.sin(a * Math.PI / 12); let u0 = Infinity, u1 = -Infinity; for (let i = 0; i < P.length; i += 3) { const u = P[i] * c + P[i + 1] * s; if (u < u0) u0 = u; if (u > u1) u1 = u; }
    const n = Math.max(2, Math.min(400, Math.ceil(u1 - u0))), st = (u1 - u0) / n, bins = Array.from({ length: n }, none), cross = bins.map(() => []); if (!(st > 0)) continue;
    for (let i = 0; i < P.length; i += 3) { const b = bins[Math.min(n - 1, Math.floor((P[i] * c + P[i + 1] * s - u0) / st))]; for (let k = 0; k < 3; k++) { if (P[i + k] < b[k]) b[k] = P[i + k]; if (P[i + k] > b[k + 3]) b[k + 3] = P[i + k]; } b[6]++; }
    for (const r of rs) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const p = (r[j][0] * c + r[j][1] * s - u0) / st, q = (r[i][0] * c + r[i][1] * s - u0) / st, v = r[j][1] * c - r[j][0] * s, w = r[i][1] * c - r[i][0] * s; for (let k = Math.max(1, Math.ceil(Math.min(p, q))); k < Math.max(p, q) && k < n; k++) cross[k].push(v + (w - v) * (k - p) / (q - p)); }
    const behind = bins.slice(); for (let k = n - 2; k >= 0; k--) behind[k] = join(bins[k], behind[k + 1]); let before = none();
    for (let k = 1; k < n; k++) {
      before = join(before, bins[k - 1]); const v = cross[k].sort((p, q) => p - q); if (v.length < 2 || v.length % 2 || !before[6] || !behind[k][6]) continue; let l = 0; for (let i = 0; i < v.length; i += 2) l += v[i + 1] - v[i] + 0.5;
      const cost = (need(before) + need(behind[k])) * 1000 + l * (1 + Math.abs(before[6] / P.length * 3 - 0.5)); if (!best || cost < best.cost) best = { cost, c, s, u: u0 + k * st, v };
    }
  }
  if (!best) return [cs]; const { c, s, u, v } = best; let knives = []; for (let i = 0; i < v.length; i += 2) knives.push(bar(u * c - v[i] * s, u * s + v[i] * c, -s, c, -0.3, v[i + 1] - v[i] + 0.3, apart / 2));
  const cut = ks => pieces(cs.subtract(K.section(ks))), fits = q => { const b = none(); for (const r of rings(q)) for (const [x, y] of r) { const p = [x, y, top(x, y)]; for (let k = 0; k < 3; k++) { if (p[k] < b[k]) b[k] = p[k]; if (p[k] > b[k + 3]) b[k + 3] = p[k]; } } return need(b) === 1; };
  // a straight line may cross the run several times; cuts that are not needed are left out again
  let out = cut(knives); if (knives.length > 1 && out.every(fits)) for (const k of knives.slice()) { const less = knives.filter(q => q !== k), t = cut(less); if (t.length > 1 && t.every(fits)) { knives = less; out = t; } }
  return out;
}

/**
 * Turns coloured regions into parts and pockets. All in mm; call it inside K.sync.
 * wants, the most important first: [{role, rings, up: how far the top stands above the ground, slim: narrowest part worth printing, small: smallest one (mm²), deep: least thickness, ground: its own one, for things with a level top}]
 * o: {gap: clearance on every side, under: room for glue, ground: (x, y) => mm, lowest: deepest z of a pocket, inside: rings of the map, keep: rings no pocket may touch, wall: thinnest wall of resin, grid: how finely tops follow the ground, flat, tall, long: biggest piece}
 * Returns {parts: [{role, n, rings, floor, top, area, box, pos, tri}], pockets: [{rings, floor}], left: {role: rings that stay in the resin}, trouble: [what failed, normally nothing]}
 */
export function inlays(K, wants, o) {
  o = o || {}; const gap = Math.max(0, num(o.gap, 0.15)), under = num(o.under, 0.1), wall = num(o.wall, 0.35), grid = Math.max(0.1, num(o.grid, 0.8)), lowest = num(o.lowest, -Infinity), tall = num(o.tall, 25), long = num(o.long, 230), e = 0.02;
  // pieces of one colour stay this far apart, or they would stick together on the printer; never exactly two gaps, or their pockets would only just touch
  const apart = Math.max(gap, Math.abs(gap - 0.15) < 0.01 ? 0.28 : 0.3), parts = [], pockets = [], left = {}, trouble = [], safely = (what, fn, other) => { try { return fn(); } catch (err) { trouble.push(`${what}: ${err?.message || err}`); return other; } };
  return K.sync(() => {
    const S = rs => K.section(sound(rs)), sum = cs => cs.length ? K.CrossSection.union(cs) : S([]), less = (a, b) => a.isEmpty() || b.isEmpty() ? a : a.subtract(b);
    const list = (Array.isArray(wants) ? wants : []).filter(w => w && typeof w === 'object').map(w => ({ ...w, up: num(w.up, 0), slim: num(w.slim, 0.8), small: num(w.small, 3), deep: num(w.deep, 1), pen: Math.max(0.05, num(w.slim, 0.8) - 0.02) })), window = sound(o.inside).length ? S(o.inside) : null;
    const height = w => { const f = w.ground || o.ground; return (x, y) => { let z = 0; if (f) try { z = f(x, y); } catch { z = NaN; } return (z > -1e6 && z < 1e6 ? z : num(lowest, 0)) + w.up; }; };
    // only houses near something coloured matter
    const houses = sound(o.keep), coloured = houses.length ? S(list.flatMap(w => sound(w.rings))) : S([]), keep = coloured.isEmpty() ? coloured : K.CrossSection.nonZero(houses).intersect(coloured.simplify(0.1).offset(1.5, 'Round', 2, 8));

    /** Pieces of one colour keep their distance; the bigger one keeps its place. E: where the middle of the pen can go. */
    const spread = (E, pen) => {
      const all = pieces(E); if (all.length < 2) return all; const alone = [], groups = pieces(E.simplify(0.02).offset(((pen + apart) / 2 + 0.03) * 1.09, 'Round', 2, 8)).map(g => ({ has: within(rings(g)), l: [] }));
      for (const q of all) { const [x, y] = q.toPolygons()[0][0], g = groups.find(g => g.has(x, y)); (g ? g.l : alone).push(q); }
      return alone.concat(...groups.map(({ l }) => { if (l.length < 2) return l; l.sort((a, b) => b.area() - a.area()); return [l[0], ...spread(sum(l.slice(1)).subtract(grow(l[0], pen + apart)), pen)]; }));
    };
    /** The pieces of a region that a nozzle can draw. */
    const drawn = (c, pen) => {
      const draw = c => spread(shrink(c, pen / 2), pen).map(q => grow(q, pen / 2)); let p = draw(c);
      for (let i = 0; i < 3 && p.length; i++) { const of = [], cuts = threads(p.flatMap((q, n) => { const rs = rings(q); of.push(...rs.map(() => n)); return rs; }), pen - 0.02, apart); if (!cuts.length) break; const hit = new Set(cuts.map(q => of[q.k])); p = p.filter((q, n) => !hit.has(n)).concat(draw(sum(p.filter((q, n) => hit.has(n))).subtract(K.section(cuts.map(q => q.r))))); }
      return p.map(q => K.section(smooth(rings(q.simplify(0.004))))).filter(q => !q.isEmpty());
    };
    /** The solid of one piece: upright from a flat floor to a top that follows the ground. P: points of the top. */
    const raise = (cs, w) => K.sync(() => {
      const z = height(w), P = []; let floor = 0, top = -Infinity, m = cs.extrude(0.1); if (!o.flat) m = m.refineToLength(grid);
      m = m.warpBatch((v, n) => { let lo = Infinity; for (let i = 0; i < n * 3; i += 3) if (v[i + 2] > 0.05) { const h = z(v[i], v[i + 1]); if (h < lo) lo = h; if (h > top) top = h; P.push(v[i], v[i + 1], h); v[i + 2] = h; } else v[i + 2] = NaN; floor = Math.max(lo - w.deep, lowest + under); for (let i = 2; i < n * 3; i += 3) v[i] = v[i] === v[i] ? Math.max(v[i], floor + 0.3) : floor; });
      const s = m.simplify(0.004), g = K.mesh(s.isEmpty() ? m : s); for (let i = 2; i < g.pos.length; i += 3) if (g.pos[i] < floor + 0.1) g.pos[i] = floor; return { floor, top: Math.max(top, floor + 0.3), P, ...g };
    });
    const build = (cs, w, depth = 0) => {
      const rs = cs.toPolygons(), box = boxOf(rs), { P, ...m } = raise(cs, w); if (!m.tri.length) return []; const big = m.top - m.floor > tall || box[2] - box[0] > long || box[3] - box[1] > long, cut = big && depth < 12 ? divide(K, cs, P, Math.max(1, tall - w.deep), long, apart, height(w)) : [];
      // the ends of a cut line stay almost square, but no splinter may stay at a slanting cut
      return cut.length < 2 ? [{ role: w.role, cs, rings: rs, area: cs.area(), box, ...m }] : cut.flatMap(c => pieces(open(grow(open(c, w.pen), 0.17).intersect(c), 0.3)).flatMap(q => build(q, w, depth + 1)));
    };

    // 1. who gets which spot, from the most important down. hard: houses and pockets; used: also what more important things leave in the resin
    let hard = grow(keep, gap + 0.05), used = hard; const stay = new Map();
    for (const w of list) {
      if (!stay.has(w.role)) stay.set(w.role, []); const mine = [], c = safely(w.role, () => { const c = S(w.rings).simplify(0.005); return less(window && !c.isEmpty() ? c.intersect(window) : c, used); }, null); if (!c || c.isEmpty()) continue;
      safely(w.role, () => {
        // small holes are filled, but not where a pocket or a house is
        const all = rings(c), holes = all.filter(r => { const a = ringArea(r); return a < 0 && a > -1; }); let full = c;
        if (holes.length) { const taken = hard.isEmpty() ? [] : rings(S(holes.map(r => r.slice().reverse())).intersect(hard)).map(r => boxOf([r])), fill = new Set(holes.filter(r => { const b = boxOf([r]); return !taken.some(t => t[0] < b[2] && t[2] > b[0] && t[1] < b[3] && t[3] > b[1]); })); if (fill.size) full = S(all.filter(r => !fill.has(r))); }
        for (const q of drawn(full, w.pen)) if (q.area() >= w.small) mine.push(...safely(w.role, () => build(q, w).filter(q => q.area >= Math.min(w.small, 1)).map(q => ({ ...q, pocket: grow(q.cs, gap).simplify(0.002) })), []));
      });
      parts.push(...mine); const body = sum(mine.map(q => q.cs)), rest = less(c, grow(body, 0.02)); stay.get(w.role).push(rest); hard = sum([hard, ...mine.map(q => q.pocket)]); used = safely(w.role, () => sum([used, hard, grow(open(rest, wall), gap)]), hard);
    }

    // 2. the pockets; where the resin between two of them would be too thin to print, it goes, down to the higher floor
    const floors = new Map(), add = (z, c) => { if (c.isEmpty()) return; if (floors.has(z)) floors.get(z).push(c); else floors.set(z, [c]); }, near = grow(keep, 0.05);
    const pits = parts.map(q => { const z = q.floor - under; add(z, q.pocket); return { z, has: within(rings(q.pocket)) }; }), floorAt = (x, y) => { let z = Infinity; for (const p of pits) if (p.z < z && p.has(x, y)) z = p.z; return z < Infinity ? z : -Infinity; };
    if (parts.length) safely('walls', () => {
      const b = boxOf(parts.flatMap(q => q.rings)), whole = window || S([[[b[0] - 5, b[1] - 5], [b[2] + 5, b[1] - 5], [b[2] + 5, b[3] + 5], [b[0] - 5, b[3] + 5]]]), body = whole.subtract(sum(parts.map(q => q.pocket))), hits = [], slab = bs => grow(grow(K.section(bs), 0.1), -0.1);
      thin(rings(body), wall, (x, y, nx, ny, h, t) => { const z = Math.max(floorAt(x - nx * e, y - ny * e), floorAt(x + nx * (t + e), y + ny * (t + e))); if (z > -Infinity) hits.push({ x: x + nx * t / 2, y: y + ny * t / 2, z, r: bar(x, y, nx, ny, -e, t + e, h + e) }); });
      // the strips reach a little into the pockets on both sides, so that no skin is left between them
      const cut = hits.length ? less(slab(hits.map(q => q.r)).intersect(grow(whole, e)), near) : S([]), lost = [cut]; let rest = less(body, cut);
      // what stays next to them gets a round end instead of splinters
      if (!cut.isEmpty()) { const by = rest.intersect(grow(cut, wall * 3)), touch = within(rings(grow(cut, 0.01))), tips = pieces(less(less(by, grow(open(by, wall), 0.002)), near)).filter(c => rings(c).some(r => r.some(p => touch(p[0], p[1])))); lost.push(...tips); rest = less(rest, sum(tips)); }
      // crumbs that stand all alone would break off; and a cut may leave a barb without width at an end
      const crumbs = pieces(rest).filter(c => c.area() < 0.3 && (near.isEmpty() || c.intersect(near).isEmpty())); lost.push(...crumbs); rest = K.section(smooth(rings(less(rest, sum(crumbs))))); hits.sort((p, q) => p.x - q.x);
      for (const c of pieces(less(grow(sum(lost), e), rest))) {
        const rs = rings(c), [x0, y0, x1, y1] = boxOf(rs), has = within(rs), by = new Map(); let lo = 0, hi = hits.length; while (lo < hi) { const m = (lo + hi) >> 1; if (hits[m].x < x0) lo = m + 1; else hi = m; }
        for (let i = lo; i < hits.length && hits[i].x <= x1; i++) { const q = hits[i]; if (q.y >= y0 && q.y <= y1 && has(q.x, q.y)) { if (by.has(q.z)) by.get(q.z).push(q.r); else by.set(q.z, [q.r]); } }
        let z = Math.max(-Infinity, ...by.keys()); if (!by.size) for (const r of rs) for (let i = 0, j = r.length - 1; i < r.length; j = i++) z = Math.max(z, floorAt((r[i][0] + r[j][0]) / 2, (r[i][1] + r[j][1]) / 2));
        if (z > -Infinity) { add(z, c.simplify(0.002)); for (const [l, bs] of by) if (l < z) add(l, slab(bs).intersect(c)); }
      }
    });
    // no more changes to the outlines from here on: two pockets that touch would part again by a hair
    for (const [floor, cs] of floors) for (const c of pieces(cs.length > 1 ? sum(cs) : cs[0])) pockets.push({ rings: c.toPolygons(), floor });

    // 3. what stays in the resin, and the numbers of the parts from left to right
    const gone = sum([...floors.values()].flat()); for (const [role, cs] of stay) left[role] = rings(less(sum(cs), gone)).filter(r => Math.abs(ringArea(r)) > 0.05);
    const count = new Map(), mid = q => q.box[0] + q.box[2]; for (const q of parts.slice().sort((a, b) => mid(a) - mid(b) || b.box[3] - a.box[3])) { q.n = (count.get(q.role) || 0) + 1; count.set(q.role, q.n); }
    return { parts: parts.map(({ role, n, rings, floor, top, area, box, pos, tri }) => ({ role, n, rings, floor, top, area, box, pos, tri })), pockets, left, trouble };
  });
}

/** One solid that cuts all pockets out of the resin body, from each floor up to far above everything. */
export const cutter = (K, pockets, top = 400) => K.Manifold.union(pockets.map(p => K.section(p.rings).extrude(top - p.floor).translate([0, 0, p.floor])));

/** Parts as they lie on the printer: each on z = 0, but still in its place on the map, so it is easy to see where it belongs. */
export function onBed(parts) {
  let a = 0, b = 0; for (const p of parts) { a += p.pos.length; b += p.tri.length; } const pos = new Float32Array(a), tri = new Uint32Array(b); let i = 0, j = 0;
  for (const p of parts) { const o = i / 3, z = Math.fround(p.floor); for (let k = 0; k < p.tri.length; k++) tri[j++] = p.tri[k] + o; for (let k = 0; k < p.pos.length; k += 3) { pos[i++] = p.pos[k]; pos[i++] = p.pos[k + 1]; pos[i++] = p.pos[k + 2] - z; } }
  return { pos, tri };
}

/** The gaps that the fit test offers. */
export const TRY = [0.05, 0.1, 0.15, 0.2, 0.3];
/**
 * A small print that shows which clearance suits the two printers: a resin block with one pocket for every gap, its number engraved beside it, and a strip for
 * the filament printer to try in one after the other. The strip is a line that crosses itself, like a run. It looks the same from all sides and stands out of
 * the block, so that it goes in either way round and comes out again. Both lie on z = 0. -> {block: {pos, tri}, strip: {pos, tri}, size: [x, y, z]}
 */
export function fitTest(K, { font, gaps = TRY } = {}) {
  return K.sync(() => {
    const L = 24, A = 1.7, wide = 1.2, thick = 3, deep = 1.6, row = 2 * A + wide + 2, X = 10.6, W = X + L + 2.6, H = gaps.length * row + 1.4, wave = [1, -1].map(s => Array.from({ length: 97 }, (_, i) => [i / 96 * L, s * A * Math.sin(i / 32 * Math.PI)]));
    const strip = grow(K.section(stroke(wave, 0.2)), wide / 2 - 0.1).simplify(0.004), cuts = [];
    gaps.forEach((g, i) => { const y = H - 0.7 - row * (i + 0.5), cap = 2.6; cuts.push(grow(strip, g).translate([X, y]).extrude(thick).translate([0, 0, thick - deep])); if (font) { const t = setLine(font, g.toFixed(2), cap, 0.3); cuts.push(K.section(place(ringsOf(t), 1.6, y - cap / 2)).extrude(1).translate([0, 0, thick - 0.5])); } });
    const block = K.section([[[0, 0], [W, 0], [W, H], [0, H]]]).extrude(thick).subtract(K.Manifold.union(cuts)); return { block: K.mesh(block), strip: K.mesh(strip.translate([wide / 2, A + wide / 2]).extrude(deep + 2.4)), size: [W, H, thick] };
  });
}
