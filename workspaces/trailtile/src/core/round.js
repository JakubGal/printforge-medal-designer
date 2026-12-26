// Round things. The map draws a round tower with 8 to 30 corners, and a printer would print every single one of them. Here the runs of corners that lie on a circle, or on
// another smooth curve, are found in an outline, and the walls between them get back the bow that they have in truth.

const RAD = Math.PI / 180, far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), worst = (P, c) => P.reduce((m, p) => Math.max(m, Math.abs(Math.hypot(p[0] - c.x, p[1] - c.y) - c.r)), 0);

/** The circle that lies nearest to all points. */
function circle(P) {
  const n = P.length, mx = P.reduce((v, p) => v + p[0], 0) / n, my = P.reduce((v, p) => v + p[1], 0) / n; let uu = 0, vv = 0, uv = 0, ur = 0, vr = 0;
  for (const p of P) { const u = p[0] - mx, v = p[1] - my, q = u * u + v * v; uu += u * u; vv += v * v; uv += u * v; ur += u * q; vr += v * q; }
  const det = uu * vv - uv * uv; if (!(det > 1e-12)) return null; const a = (ur * vv - vr * uv) / (2 * det), b = (vr * uu - ur * uv) / (2 * det), c = { x: mx + a, y: my + b, r: Math.sqrt(a * a + b * b + (uu + vv) / n) }; return { ...c, off: worst(P, c) };
}
/** The same for a run that has to keep its two ends, because straight walls go on there. */
function through(P) {
  const a = P[0], b = P.at(-1), l = far(a, b); if (l < 1e-6) return null; const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l; let qh = 0, hh = 0;
  for (const p of P.slice(1, -1)) { const u = p[0] - mx, v = p[1] - my, h = u * nx + v * ny; qh += (u * u + v * v - l * l / 4) * h; hh += h * h; } if (!(hh > 1e-12)) return null;
  const t = qh / (2 * hh), c = { x: mx + nx * t, y: my + ny * t, r: Math.hypot(l / 2, t) }; return { ...c, off: worst(P, c) };
}

/**
 * An outline with its round walls: rings of [x, y] in, rings of [x, y, bow] out. bow belongs to the wall from this corner to the next one: { x, y, r, a, da }, the circle on which the
 * wall lies, the angle of this corner and how far it is round to the next one (less than 0: clockwise); straight walls have none. Corners may move a little onto their circle, and
 * walls shorter than `least` become fewer and longer ones, else no window would fit. s: mm per metre; round: the map says that it is round, so that eight corners are enough;
 * holy: a church, whose choir may well have three to seven straight walls.
 */
export function rounded(ring, { s = 1, least = 0, round = false, holy = false } = {}) {
  // points that somebody has put onto a line between two others, a hair beside it and close to one of them, would break a curve in two
  const plain = ring; for (let i = 0; i < ring.length && ring.length > 7;) { const n = ring.length, a = ring[(i + n - 1) % n], p = ring[i], b = ring[(i + 1) % n], u = far(a, p), v = far(p, b), l = far(a, b) || 1, d = ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l; if (Math.abs(d) < 0.035 * s && Math.min(u, v) < 0.45 * Math.max(u, v) && Math.max(u, v) < 6 * s) { ring = ring.filter((_, k) => k !== i); i = Math.max(0, i - 1); } else i++; }
  const n = ring.length; if (n < 5) return plain; const at = i => ring[((i % n) + n) % n], len = ring.map((p, i) => far(p, at(i + 1))), L = i => len[((i % n) + n) % n];
  const turns = ring.map((p, i) => { const a = at(i - 1), b = at(i + 1), ux = p[0] - a[0], uy = p[1] - a[1], vx = b[0] - p[0], vy = b[1] - p[1]; return Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy); }), T = i => turns[((i % n) + n) % n];
  const close = (a, b, k) => Math.max(a, b) < k * Math.min(a, b), on = i => { const t = Math.abs(T(i)); return t > 1.5 * RAD && t < (round ? 62 : 47) * RAD && close(L(i - 1), L(i), 2.7); }, bend = i => 2 * T(i) / (L(i - 1) + L(i)), goes = i => on(i) && on(i + 1) && T(i) * T(i + 1) > 0 && close(Math.abs(bend(i)), Math.abs(bend(i + 1)), 2.7);
  const fits = c => c && c.off < Math.min(0.06 * c.r, Math.max(0.2 * s, 0.012 * c.r)), out = [], runs = []; let start = -1, done = -Infinity; for (let i = 0; i < n && start < 0; i++) if (!goes(i)) start = i + 1;
  if (start < 0) {
    // round all the way
    const c = circle(ring), most = Math.max(...turns.map(Math.abs)); if (n < (round ? 6 : 9) || (n < 12 && most > (round ? 62 : 50) * RAD)) return plain;
    if (fits(c)) runs.push({ c, i: 0, m: n, loop: true }); else if (most < 32 * RAD) runs.push({ i: 0, m: n, loop: true }); start = 0;
  } else for (let i = start; i < start + n;) {
    if (!on(i)) { i++; continue; } let j = i; while (j < start + n - 1 && goes(j)) j++;
    // corners i to j are smooth: the longest part of them that lies on a circle, from the corner before it to the one after it. What is left out at the ends are straight walls
    let best = null; for (let less = 0; less <= Math.min(j - i, 9) && !best; less++) for (let p = 0; p <= less && !best; p++) {
      const a = i - 1 + p, b = j + 1 - less + p, m = b - a; if (m < 3 || a < done || (runs.length && b > runs[0].i + n)) continue; const P = Array.from({ length: m + 1 }, (_, k) => at(a + k)), c = through(P); if (!fits(c)) continue;
      const t = P.slice(1, -1).map((_, k) => Math.abs(T(a + 1 + k))), mean = t.reduce((v, x) => v + x, 0) / t.length, most = Math.max(...t), all = mean * m, half = [a, b].every(k => { const v = T(k) * Math.sign(T(i)) / mean; return v > 0.2 && v < 0.8; }), even = most < 1.3 * mean && P.slice(1).every((_, k) => close(L(a + k), L(a), 1.25));
      if (most > (round ? 62 : holy ? half && !(m % 2) ? 41 : 25.5 : 41) * RAD || all < 20 * RAD || !(m > 3 || (all > 70 * RAD && half && even))) continue; best = { c, i: a, m };
    }
    // no circle, but still a curve that changes slowly, like an oval: every wall takes the bow of its own two corners
    if (!best && j - i > 3) { const t = Array.from({ length: j - i + 1 }, (_, k) => Math.abs(T(i + k))); if (Math.max(...t) < 25 * RAD && t.reduce((v, x) => v + x, 0) > 45 * RAD) best = { i, m: j - i }; }
    if (best) { runs.push(best); done = best.i + best.m; } i = best?.c && done < j ? done : j + 1;
  }
  if (!runs.length) return plain; const arc = (c, a, b, way) => { const p = Math.atan2(a[1] - c.y, a[0] - c.x), q = Math.atan2(b[1] - c.y, b[0] - c.x); let da = q - p; if (way > 0) while (da <= 1e-9) da += 2 * Math.PI; else while (da >= -1e-9) da -= 2 * Math.PI; return { x: c.x, y: c.y, r: c.r, a: p, da }; };
  const from = new Map(runs.map(r => [((r.i % n) + n) % n, r])), first = runs[0].i; for (let i = first; i < first + n;) {
    const r = from.get(((i % n) + n) % n); if (!r) { out.push(at(i).slice(0, 2)); i++; continue; } const way = Math.sign(T(r.i + 1)); let P = Array.from({ length: r.m + 1 }, (_, k) => at(r.i + k).slice(0, 2)), bows;
    if (r.c) {
      const { c } = r; P = P.map((p, k) => { if (!r.loop && (!k || k === r.m)) return p; const l = far(p, [c.x, c.y]); return [c.x + (p[0] - c.x) * c.r / l, c.y + (p[1] - c.y) * c.r / l]; }); const all = r.loop ? way * 2 * Math.PI : arc(c, P[0], P[r.m], way).da, mean = Math.abs(all) * c.r / r.m;
      if (least && mean < least) { const m = Math.max(Math.ceil(Math.abs(all) / (46 * RAD)), Math.floor(Math.abs(all) * c.r / least)), a = Math.atan2(P[0][1] - c.y, P[0][0] - c.x); if (m < r.m) P = Array.from({ length: m + 1 }, (_, k) => !k ? P[0] : k === m ? P[r.m] : [c.x + Math.cos(a + all * k / m) * c.r, c.y + Math.sin(a + all * k / m) * c.r]); }
      bows = P.slice(1).map((p, k) => arc(c, P[k], p, way));
    } else bows = P.slice(1).map((p, k) => { const l = far(P[k], p), q = Math.max(0.51 * l, 2 / Math.abs(bend(r.i + k) + bend(r.i + k + 1))), h = Math.sqrt(q * q - l * l / 4) * way, c = { x: (P[k][0] + p[0]) / 2 - (p[1] - P[k][1]) / l * h, y: (P[k][1] + p[1]) / 2 + (p[0] - P[k][0]) / l * h, r: q }; return arc(c, P[k], p, way); });
    bows.forEach((b, k) => out.push([...P[k], b])); i += r.m;
  }
  return out;
}

/** The circle of a ring whose corners, eight or more, all lie on it with even steps: { x, y, r, n }, else null. */
export function hub(ring) {
  const n = ring?.length || 0; if (n < 8) return null; const c = circle(ring), len = ring.map((p, i) => far(p, ring[(i + 1) % n])); return c && c.off < 0.04 * c.r && Math.max(...len) < 1.5 * Math.min(...len) ? { x: c.x, y: c.y, r: c.r, n } : null;
}

/** The same outline the other way round, its bows as well. */
export const turned = r => r.map((_, i) => { const n = r.length, p = r[n - 1 - i], b = r[(2 * n - 2 - i) % n][2]; return b ? [p[0], p[1], { ...b, a: b.a + b.da, da: -b.da }] : [p[0], p[1]]; });
/** Bows that no longer reach from their corner to the next one go away. */
export const sure = r => { r.forEach((p, i) => { const b = p[2], q = r[(i + 1) % r.length]; if (b && (far(p, [b.x + Math.cos(b.a) * b.r, b.y + Math.sin(b.a) * b.r]) > 1e-3 || far(q, [b.x + Math.cos(b.a + b.da) * b.r, b.y + Math.sin(b.a + b.da) * b.r]) > 1e-3)) p.length = 2; }); return r; };
/** The outline somewhere else, or smaller. */
export const moved = (r, dx, dy, k = 1) => r.map(([x, y, b]) => b ? [x * k + dx, y * k + dy, { ...b, x: b.x * k + dx, y: b.y * k + dy, r: b.r * k }] : [x * k + dx, y * k + dy]);
/** The points on a bow between its two corners, k steps in all. */
export const along = (b, k) => Array.from({ length: k - 1 }, (_, i) => { const t = b.a + b.da * (i + 1) / k; return [b.x + Math.cos(t) * b.r, b.y + Math.sin(t) * b.r]; });
/** Into how many steps a bow is cut: about seven degrees each, but none shorter than `seg`. */
export const steps = (b, seg) => Math.max(1, Math.ceil(Math.abs(b.da) / Math.max(7 * RAD, Math.min(16 * RAD, seg / b.r)) - 0.25));

/** Cuts a flat polygon into triangles, the best-shaped corner first: a list of point numbers, three by three, or null. P: number -> [u, v], the polygon counter-clockwise. */
function ears(ids, P) {
  const l = ids.slice(), out = [], cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), size = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
  while (l.length > 3) {
    let best = 1e-7, k = -1; for (let i = 0; i < l.length; i++) {
      const a = P(l[(i + l.length - 1) % l.length]), b = P(l[i]), c = P(l[(i + 1) % l.length]), A = cross(a, b, c), v = A / Math.max(size(a, b), size(b, c), size(c, a)); if (!(v > best)) continue;
      let free = true; for (let j = 2; j < l.length - 1 && free; j++) { const p = P(l[(i + j) % l.length]); free = !(cross(a, b, p) > -1e-9 && cross(b, c, p) > -1e-9 && cross(c, a, p) > -1e-9); } if (free) { best = v; k = i; }
    }
    if (k < 0) return null; out.push(l[(k + l.length - 1) % l.length], l[k], l[(k + 1) % l.length]); l.splice(k, 1);
  }
  const [a, b, c] = l.map(P); if (!(cross(a, b, c) > 0)) return null; out.push(...l); return out;
}

/**
 * Moves everything that was made for a straight wall out onto its bow. pos: [x, y, z, ...], deep: a number for every point, tri: triangles, all of them lists that may grow; list: the
 * walls, each { bow, k, inner, outer }: into how many steps it is cut, and how far to both sides of the wall what belongs to it reaches. Triangles are cut along the steps of the
 * curve, always both sides of an edge alike, so what was closed stays closed; a flat face is cut as a whole, however many triangles it has. set(p, q, wall, step): the number of a
 * point that is there already; still: points that do not move, number -> its place on the straight wall.
 */
export function bend(pos, deep, tri, list, { set = null, still = null } = {}) {
  const X = i => still?.get(i)?.[0] ?? pos[i * 3], Y = i => still?.get(i)?.[1] ?? pos[i * 3 + 1], Z = i => pos[i * 3 + 2], key = (a, b) => Math.min(a, b) * 4194304 + Math.max(a, b);
  const W = list.map(w => { const { bow: b, inner, outer } = w, h = Math.abs(b.da) / 2, d = b.r * Math.cos(h), out = b.da > 0, fade = Math.max(0.3, 4 * (b.r - d)), lo = Math.min(out ? inner : outer, 0.45 * d), hi = out ? outer : inner; return { w, b, h, mid: b.a + b.da / 2, d, lo, hi, lo2: lo + Math.min(fade, 0.5 * d), hi2: hi + fade }; });
  /** How far a point is beyond the wall, and how far beside its middle; null when it does not belong to it. */
  const place = (q, x, y, more = 1e-6) => { const ux = x - q.b.x, uy = y - q.b.y, l = Math.hypot(ux, uy); if (l < 1e-9) return null; let f = Math.atan2(uy, ux) - q.mid; f -= 2 * Math.PI * Math.round(f / 2 / Math.PI); if (Math.abs(f) > q.h + more) return null; const t = l - q.d / Math.cos(f); return t < -q.lo2 || t > q.hi2 ? null : { t, l, f }; };
  for (const q of W) {
    if (q.w.k < 2) continue; if (!set) { let hit = false; for (let i = 0; i < deep.length && !hit; i++) hit = !!place(q, X(i), Y(i), 1e-3); if (!hit) continue; }
    for (let j = 1; j < q.w.k; j++) {
      const f = q.b.a + q.b.da * j / q.w.k, cx = Math.cos(f), cy = Math.sin(f), sides = new Map(), S = i => { let v = sides.get(i); if (v === undefined) { v = cx * (Y(i) - q.b.y) - cy * (X(i) - q.b.x); if (Math.abs(v) < 2e-5) v = 0; sides.set(i, v); } return v; }, points = new Map();
      /** The point where an edge crosses the step, or -1 where that is too far away from the wall. */
      const cut = (a, b) => {
        const lo = Math.min(a, b), hi = Math.max(a, b), name = key(a, b); let v = points.get(name); if (v !== undefined) return v; v = set?.(lo, hi, q.w, j) ?? -1;
        if (v < 0) { const p = S(lo), k = p / (p - S(hi)), x = X(lo) + (X(hi) - X(lo)) * k, y = Y(lo) + (Y(hi) - Y(lo)) * k, u = (x - q.b.x) * cx + (y - q.b.y) * cy - q.d / Math.cos(f - q.mid); if (u >= -q.lo2 && u <= q.hi2) { v = deep.length; pos.push(x, y, Z(lo) + (Z(hi) - Z(lo)) * k); deep.push(Math.max(deep[lo], deep[hi])); } }
        points.set(name, v); return v;
      };
      // the triangles that the step crosses; those of one flat face go together
      const T = [], at = new Map(), inner = new Set(), up = [], root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
      for (let i = 0; i < tri.length; i += 3) {
        const c = [tri[i], tri[i + 1], tri[i + 2]], s = c.map(S); if ((s[0] >= 0 && s[1] >= 0 && s[2] >= 0) || (s[0] <= 0 && s[1] <= 0 && s[2] <= 0)) continue;
        const [a, b, d] = c, ux = X(b) - X(a), uy = Y(b) - Y(a), uz = Z(b) - Z(a), vx = X(d) - X(a), vy = Y(d) - Y(a), vz = Z(d) - Z(a), n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], l = Math.hypot(...n) || 1, me = T.length, o = { i, c, n: n.map(v => v / l), over: [0, 1, 2].filter(e => s[e] * s[(e + 1) % 3] < 0), on: c.find((_, e) => s[e] === 0) }; T.push(o); up.push(me);
        for (const e of o.over) { const k = key(c[e], c[(e + 1) % 3]), p = at.get(k); if (p === undefined) at.set(k, me); else if (T[p].n[0] * o.n[0] + T[p].n[1] * o.n[1] + T[p].n[2] * o.n[2] > 0.9999998) { inner.add(k); up[root(me)] = root(p); } }
      }
      if (!T.length) continue; const groups = new Map(), more = []; T.forEach((o, i) => { const r = root(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(o); }); const gone = o => { tri[o.i + 1] = tri[o.i + 2] = tri[o.i]; };
      const whole = g => {
        // round the face, with the two places where the step runs in and out: it falls into two parts
        const next = new Map(), ends = []; for (const { c } of g) for (let e = 0; e < 3; e++) next.set(c[e] * 4194304 + c[(e + 1) % 3], 1); const way = new Map(); for (const k of next.keys()) { const a = Math.floor(k / 4194304), b = k % 4194304; if (next.has(b * 4194304 + a)) continue; if (way.has(a)) return false; way.set(a, b); }
        for (const { c, over, on } of g) { for (const e of over) { const a = c[e], b = c[(e + 1) % 3]; if (inner.has(key(a, b))) continue; const v = cut(a, b); if (v < 0 || way.get(a) !== b) return false; ends.push(v); way.set(a, v); way.set(v, b); } if (over.length === 1) ends.push(on); }
        if (ends.length !== 2 || ends[0] === ends[1]) return false; const n = g[0].n, m = Math.abs(n[2]) > 0.6 ? 2 : Math.abs(n[0]) > Math.abs(n[1]) ? 0 : 1, sign = n[m] > 0 ? 1 : -1, P = i => m === 2 ? [X(i) * sign, Y(i)] : m === 0 ? [Y(i) * sign, Z(i)] : [Z(i) * sign, X(i)], out = []; let steps = 0;
        for (const [a, b] of [[0, 1], [1, 0]]) { const l = [ends[a]]; while (l.at(-1) !== ends[b]) { const v = way.get(l.at(-1)); if (v === undefined || ++steps > 4 * way.size) return false; l.push(v); } if (l.length < 3) return false; const e = ears(l, P); if (!e) return false; out.push(...e); }
        if (steps !== way.size) return false; for (const o of g) gone(o); for (const v of out) more.push(v); return true;
      };
      for (const g of groups.values()) {
        if (whole(g)) continue;
        for (const o of g) {
          const { c } = o, m = [0, 1, 2].map(e => o.over.includes(e) ? cut(c[e], c[(e + 1) % 3]) : -1), have = m.filter(v => v >= 0).length; if (!have) continue; gone(o); const put = (a, b, d) => { if (a !== b && b !== d && a !== d) more.push(a, b, d); };
          if (have === 1) { const e = m.findIndex(v => v >= 0); put(c[e], m[e], c[(e + 2) % 3]); put(m[e], c[(e + 1) % 3], c[(e + 2) % 3]); continue; }
          // the corner that stands alone on its side, then the rest of four corners, cut along its shorter way across
          const e = m.findIndex(v => v < 0), a = c[(e + 2) % 3], p = m[(e + 2) % 3], r = m[(e + 1) % 3], b = c[e], d = c[(e + 1) % 3], far2 = (u, v) => (X(u) - X(v)) ** 2 + (Y(u) - Y(v)) ** 2 + (Z(u) - Z(v)) ** 2; put(a, p, r); if (far2(p, d) < far2(b, r)) { put(p, b, d); put(p, d, r); } else { put(p, b, r); put(b, d, r); }
        }
      }
      if (more.length) { let o = 0; for (let i = 0; i < tri.length; i += 3) if (tri[i] !== tri[i + 1]) { tri[o++] = tri[i]; tri[o++] = tri[i + 1]; tri[o++] = tri[i + 2]; } tri.length = o; for (const v of more) tri.push(v); }
    }
  }
  // now every point moves: outwards by what the wall lacks there, further away less and less
  const used = set ? new Set(tri) : null; for (let i = 0; i < deep.length; i++) {
    if (still?.has(i) || (used && !used.has(i))) continue; const x = pos[i * 3], y = pos[i * 3 + 1]; let best = null, near = Infinity; for (const q of W) { const v = place(q, x, y); if (v && Math.abs(v.t) < near) { near = Math.abs(v.t); best = { q, ...v }; } } if (!best) continue;
    const { q, t, l, f } = best, k = t < -q.lo ? 1 - (-q.lo - t) / (q.lo2 - q.lo) : t > q.hi ? 1 - (t - q.hi) / (q.hi2 - q.hi) : 1, m = 1 + (q.b.r - q.d / Math.cos(f)) * Math.max(0, k) / l; pos[i * 3] = q.b.x + (x - q.b.x) * m; pos[i * 3 + 1] = q.b.y + (y - q.b.y) * m;
  }
}
