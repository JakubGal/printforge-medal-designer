// Trees as they stand on a printed map: a short stem and a soft round crown, or the skirts of a fir. Nothing leans out by more than 46 degrees, so they print without supports.

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, LEAN = 0.95;      // mm up for every mm outwards

/** Whether a side leans out too far to be printed. */
const leans = (a, b, c) => { const x = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), y = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), z = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); return z < 0 && z * z * (1 + LEAN * LEAN) > x * x + y * y + z * z; };

/**
 * The outlines of a tree from the ground up, each with the same number of corners [x, y, z], seen from the foot of its stem; the first one lies at z = 0.
 *   r, h: half of the width and the height in mm; stem: half of the thinnest stem that holds; needle: a fir; rnd() -> 0 to 1, always the same numbers for the same tree; fine: the smallest side worth having, mm;
 *   most: how many triangles a big one may have
 */
export function treeRows({ r, h, stem, needle = false, rnd, fine = 0.35, most = 540 }) {
  let n = clamp(Math.round(Math.min(2 * Math.PI * r / fine, 12.5 * r ** 0.36)), 8, 20); while (n > 8 && n * n * 1.35 > most) n--; if (n < 11) most = Math.min(most, 14 * n);
  const turn = rnd() * 6.283, a = Math.min(Math.max(stem, (needle ? 0.13 : 0.17) * r), 0.8 * r), rows = [], c = Math.cos(Math.PI / n), flat = LEAN * 1.01;
  /** One outline, turned by half a corner against the one below it, so that the sides between them are even triangles. far, up: how far out and how much higher each corner is. */
  const ring = (z, far, up = () => 0) => { const k = rows.length; rows.push(Array.from({ length: n }, (_, j) => { const t = turn + (j - k / 2) * 2 * Math.PI / n, l = far(t); return [Math.cos(t) * l, Math.sin(t) * l, z + up(t)]; })); }, even = q => () => q;
  if (needle) {
    // skirts, each a little smaller than the one below it, as many as find room between them; small firs are plain cones
    const z0 = Math.min(0.1 * h, 0.8 * r), high = h - z0, flare = n > 11 ? Math.min(0.1 * r, 0.4 * z0) : 0, wide = u => r * (1 - u) ** 0.9 + 0.05 * r, foot = u => z0 + high * u ** 0.94, edge = (w, was) => (w - was * c) * flat; let tiers = n > 13 ? 5 : n > 9 ? 2 : 1;
    while (tiers > 1 && foot(1 / tiers) - z0 - edge(wide(0), a) < 1.1 * (wide(0) - 0.72 * wide(1 / tiers))) tiers--;
    ring(0, even(a * 1.1)); ring(z0 - flare, even(a)); if (flare) ring(z0 + flare * 0.4, even(a + 0.5 * flare));
    for (let i = 0; i < tiers; i++) { const u = i / tiers, w = wide(u), was = i ? w * 0.72 : a; if (i) ring(foot(u), even(was)); ring(foot(u) + edge(w, was), even(w)); }
    ring(h, even(Math.max(Math.min(0.1 * r, a * 0.7), Math.min(0.5 * stem, 0.45 * r)))); return rows;
  }
  // an egg on a cone that is as flat as the printer can take. line: its outline from the stem to the top, way: how far along it every point is, a bend counts as well
  const cone = 1.05 * LEAN, tilt = dn => Math.min(Math.atan2(dn, cone * r), Math.acos(a / r)), need = dn => { const f = tilt(dn); return dn * Math.sin(f) + cone * Math.max(0, r * Math.cos(f) - a); }, cap = 0.85 * r; let z0 = clamp(0.2 * h, 0.3 * r, 0.9 * r), dn = 0.8 * r;
  if (h - z0 < need(dn) + cap) z0 = Math.max(0.2 * r, h - need(dn) - cap); while (dn > 0.1 * r && h - z0 < need(dn) + cap) dn -= 0.05 * r; dn += 0.22 * Math.max(0, h - z0 - need(dn) - cap);
  const mid = z0 + need(dn), up = h - mid, f0 = tilt(dn), line = [...(n > 11 ? [[a, z0 - Math.min(0.12 * r, 0.4 * z0)]] : []), [a, z0]]; for (let i = 0; i <= 36; i++) { const f = i < 12 ? -f0 * (1 - i / 12) : (i - 12) / 24 * Math.PI / 2; line.push([r * Math.cos(f), mid + (i < 12 ? dn : up) * Math.sin(f)]); }
  const lie = i => Math.atan2(line[i][1] - line[i - 1][1], line[i][0] - line[i - 1][0]), way = [0]; for (let i = 1; i < line.length; i++) way.push(way[i - 1] + 0.6 * Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]) + (i > 1 ? 0.55 * r * Math.abs(lie(i) - lie(i - 1)) : 0));
  const all = way.at(-1), at = s => { let i = 1; while (i < line.length - 1 && way[i] < s * all) i++; const t = (s * all - way[i - 1]) / (way[i] - way[i - 1] || 1); return [line[i - 1][0] + (line[i][0] - line[i - 1][0]) * t, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * t]; };
  // soft swellings, three around its middle and three further up between them
  const p1 = rnd() * 6.283, p2 = rnd() * 6.283, p3 = p1 + 2.6 + rnd(), big = n > 11 ? 0.065 * r : 0, hill = (s, m, w) => Math.exp(-(((s - m) / w) ** 2)), swell = (t, s) => big * Math.min(1, 4.5 * (1 - s)) * (Math.cos(3 * t + p1) * hill(s, 0.52, 0.17) + Math.cos(3 * t + p3) * 0.8 * hill(s, 0.8, 0.13) + 0.6 * Math.cos(2 * t + p2) * hill(s, 0.62, 0.25));
  const steps = clamp(Math.round(all / (2 * Math.PI * r / n) / 0.95), 5, Math.floor(most / 2 / n) - 1); ring(0, even(a * 1.1)); let was = a * 1.1, low = 0;
  for (let i = 0; i < steps; i++) {
    const s = i / (steps - 1) * way.at(-4) / all, [x0, z] = at(s), [u, v] = at(Math.min(1, s + 0.02)), l = Math.hypot(u - x0, v - z) || 1, nx = (v - z) / l, nz = -(u - x0) / l, x = Math.min(x0, was * c + (z - low) / flat); was = x; low = z;
    ring(z, t => Math.max(x + nx * swell(t, s), 0.05 * r), t => nz * swell(t, s));
  }
  // where a swelling leans out too far it is drawn in
  for (let k = 1; k < rows.length; k++) { const was = rows[k - 1], row = rows[k]; for (let left = 40, some = 1; some && left--;) { some = 0; for (let j = 0; j < n; j++) { const p = was[j], q = was[(j + 1) % n], x = row[(j + 1) % n], y = row[j]; if (leans(p, q, x)) { x[0] *= 0.985; x[1] *= 0.985; some = 1; } if (leans(p, x, y)) { x[0] *= 0.99; x[1] *= 0.99; y[0] *= 0.99; y[1] *= 0.99; some = 1; } } } }
  return rows;
}

const luck = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };

/**
 * Trees that stand closer than their crowns are wide: some are left out, and crowns that would run into each other become smaller until they just touch, or a row of them looks like a caterpillar.
 * trees: [{ x, y, r }] in mm; least: the smallest radius; most: how many. Answer: those that stay, each with its radius, in an order without any pattern.
 */
export function roomy(trees, least, most = Infinity) {
  const size = 2 * trees.reduce((m, t) => Math.max(m, t.r), least), cells = new Map(), low = r => Math.max(least, 0.6 * r), kept = [], cell = t => [Math.floor(t.x / size), Math.floor(t.y / size)];
  const some = (t, see) => { const [i, j] = cell(t); for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) for (const q of cells.get(a * 65536 + b) || []) if (q !== t && see(q, Math.hypot(q.x - t.x, q.y - t.y))) return true; return false; };
  for (const { t } of trees.map(t => ({ t, v: luck(t.x, t.y) })).sort((a, b) => a.v - b.v)) {
    if (kept.length >= most) break; if (some(t, (q, d) => d < 0.96 * (low(t.r) + low(q.r)))) continue;
    const [i, j] = cell(t), k = i * 65536 + j; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(t); kept.push(t);
  }
  return kept.map(t => { let near = Infinity; some(t, (q, d) => { near = Math.min(near, d); }); return { ...t, r: Math.min(t.r, Math.max(low(t.r), 0.52 * near)) }; });
}
