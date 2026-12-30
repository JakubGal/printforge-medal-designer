// Country flags for the frame, drawn from simple shapes that a printer can make.
// Every drawing gets the height of the flag and the smallest patch the nozzle prints well (m), both in mm: what would be
// smaller is made bigger or left out. Thin edges may be 0.8 m wide, which is one line of the nozzle. Coats of arms are simplified.

// ------------------------------------------------------------------ shapes, all counter-clockwise, (0, 0) = bottom left
const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const dot = (x, y, r, n = 56) => Array.from({ length: n }, (_, i) => { const a = i / n * 2 * Math.PI; return [x + r * Math.cos(a), y + r * Math.sin(a)]; });
const star = (x, y, r, { n = 5, inner = 0.382, turn = 90 } = {}) => Array.from({ length: n * 2 }, (_, i) => { const a = (turn + i * 180 / n) * Math.PI / 180, q = i % 2 ? r * inner : r; return [x + q * Math.cos(a), y + q * Math.sin(a)]; });
/** A star, or a round dot where the points of the star would be too thin to print. */
const spark = (x, y, r, m, o) => r >= m * 1.45 ? star(x, y, r, o) : dot(x, y, Math.max(r * 0.68, m * 0.5), 24);
/** A strip along the line from p to q, from a to b on its left side. */
const strip = (p, q, a, b) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = [-(q[1] - p[1]) / l, (q[0] - p[0]) / l], at = (s, d) => [s[0] + n[0] * d, s[1] + n[1] * d]; return [at(p, a), at(q, a), at(q, b), at(p, b)]; };
const line = (p, q, t) => strip(p, q, -t / 2, t / 2);
const ccw = r => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return a < 0 ? r.slice().reverse() : r; };
/** A shield with a flat top at y1 and its point at y0. */
const shield = (cx, y0, y1, w, side = 0.42) => {
  const h = y1 - y0, p = [w / 2, side * h], c = [0.49 * w, 0.06 * h], right = Array.from({ length: 21 }, (_, i) => { const t = i / 20; return [(1 - t) ** 2 * p[0] + 2 * (1 - t) * t * c[0], (1 - t) ** 2 * p[1] + 2 * (1 - t) * t * c[1]]; });
  return ccw([[-w / 2, h], [w / 2, h], ...right, ...right.slice(0, -1).reverse().map(q => [-q[0], q[1]])].map(q => [cx + q[0], y0 + q[1]]));
};
const cross = (cx, cy, w, h, t) => [box(0, cy - t / 2, w, cy + t / 2), box(cx - t / 2, 0, cx + t / 2, h)];
const plus = (x, y, r, t) => [box(x - r, y - t / 2, x + r, y + t / 2), box(x - t / 2, y - r, x + t / 2, y + r)];

// ------------------------------------------------------------------ families of flags. A layer is [colour, rings, clip]; later layers lie on top
const shares = parts => { const all = parts.reduce((a, b) => a + b, 0); let s = 0; return parts.map(p => [s / all, (s += p) / all]); };
/** Stripes from the top down. */
const rows = (W, cols, parts = cols.map(() => 1)) => h => ({ w: W * h, layers: shares(parts).map(([a, b], i) => [cols[i], [box(0, h - b * h, W * h, h - a * h)]]) });
/** Stripes from the pole to the right. */
const poles = (W, cols, parts = cols.map(() => 1)) => h => ({ w: W * h, layers: shares(parts).map(([a, b], i) => [cols[i], [box(a * W * h, 0, b * W * h, h)]]) });
const nordic = (W, cx, field, bar, t, core, u) => (h, m) => {
  const w = W * h; if (!core) return { w, layers: [[field, [box(0, 0, w, h)]], [bar, cross(cx * h, h / 2, w, h, Math.max(t * h, m))]] };
  const inner = Math.max(u * h, m), edge = Math.max((t - u) / 2 * h, m * 0.8); return { w, layers: [[field, [box(0, 0, w, h)]], [bar, cross(cx * h, h / 2, w, h, inner + 2 * edge)], [core, cross(cx * h, h / 2, w, h, inner)]] };
};
/** The Union Jack in a rectangle; the red diagonals are left out where they would be too thin. */
const jack = (x, y, w, h, m) => {
  const u = h / 30, c = [x + w / 2, y + h / 2], far = [[0, 0], [1, 0], [1, 1], [0, 1]].map(k => [c[0] + (k[0] - 0.5) * w * 1.3, c[1] + (k[1] - 0.5) * h * 1.3]), thin = Math.max(u, m * 0.8), red = Math.max(2 * u, m * 0.9), wide = Math.max(3 * u, m * 1.1), full = thin + red + wide <= h * 0.27, half = Math.max(3 * u, m * 0.5);
  const george = Math.max(6 * u, m), rim = Math.max(2 * u, m * 0.8), plain = t => [box(x, c[1] - t / 2, x + w, c[1] + t / 2), box(c[0] - t / 2, y, c[0] + t / 2, y + h)];
  return [['blue', [box(x, y, x + w, y + h)]], ['white', far.map(p => full ? strip(c, p, -wide, red + thin) : strip(c, p, -half, half))], ...(full ? [['red', far.map(p => strip(c, p, 0, red))]] : []), ['white', plain(george + 2 * rim)], ['red', plain(george)]];
};

// ------------------------------------------------------------------ flags with a drawing of their own
const LEAF = [[-90, 2030], [-45, 1167], [-80, 1090], [-156, 1069], [-1015, 1220], [-899, 900], [-919, 827], [-1860, 65], [-1648, -34], [-1614, -113], [-1800, -685], [-1258, -570], [-1185, -608], [-1080, -855], [-657, -401], [-546, -458], [-750, -1510], [-423, -1321], [-332, -1348], [0, -2000]];
const DRAW = {
  CZ: h => ({ w: 1.5 * h, layers: [['white', [box(0, h / 2, 1.5 * h, h)]], ['red', [box(0, 0, 1.5 * h, h / 2)]], ['blue', [[[0, 0], [0.75 * h, h / 2], [0, h]]]]] }),
  /** The double cross on three hills needs about 9 mm with a 0.4 mm nozzle; a smaller flag keeps the shield and the hills. */
  SK: (h, m) => {
    const w = 1.5 * h, sh = 0.76 * h, sw = 0.8 * sh, cx = 0.34 * w, y0 = (h - sh) / 2, y1 = y0 + sh, d = Math.max(m * 1.06, 0.06 * h), iy0 = y0 + d * 1.32, iy1 = y1 - d, iw = sw - 2 * d, ih = iy1 - iy0, inner = shield(cx, iy0, iy1, iw), out = rows(1.5, ['white', 'blue', 'red'])(h);
    const e = m * 1.06, need = { top: e, stub: m * 0.5, bar: e, gap: e, low: e, air: e, hill: e * 1.1 }, sum = o => Object.values(o).reduce((a, b) => a + b, 0), wish = { top: 0.09 * ih, stub: 0.075 * ih, bar: 0.115 * ih, gap: 0.115 * ih, low: 0.125 * ih, air: 0.12 * ih, hill: 0.36 * ih }, fits = sum(need) <= ih, use = {}; let hill = 0.36 * ih;
    if (fits) { for (const k in need) use[k] = Math.max(need[k], wish[k]); const more = sum(use) - ih; if (more > 0) { const room = sum(use) - sum(need); for (const k in use) use[k] -= (use[k] - need[k]) * more / room; } hill = use.hill; }
    out.layers.push(['white', [shield(cx, y0, y1, sw)]], ['red', [inner]]);
    if (fits) { const post = Math.max(e, 0.17 * iw), low = Math.max(post + m, Math.min(0.76 * iw, iw - 2 * e)), up = Math.max(post + m * 0.7, low * 0.68), a = iy1 - use.top, b = a - use.stub, c = b - use.bar, f = c - use.gap, g = f - use.low; out.layers.push(['white', [box(cx - post / 2, iy0, cx + post / 2, a), box(cx - up / 2, c, cx + up / 2, b), box(cx - low / 2, g, cx + low / 2, f)], inner]); }
    const r = iw * 0.25, q = iw * 0.21, k = iy0 + hill * 0.74 - q; out.layers.push(['blue', [dot(cx, iy0 + hill - r, r), dot(cx - 0.39 * iw, k, q), dot(cx + 0.39 * iw, k, q), box(cx - iw, iy0 - h, cx + iw, k + q * 0.45)], inner]); return out;
  },
  HR: (h, m) => {
    const w = 2 * h, s = Math.max(m * 1.06, 0.125 * h), edge = Math.max(m * 1.06, 0.06 * h), out = rows(2, ['red', 'white', 'blue'])(h), x = w / 2 - 2.5 * s, y = h / 2 - 2.55 * s, form = g => ccw([[x - g, y + 5 * s + g], [x + 5 * s + g, y + 5 * s + g], ...Array.from({ length: 25 }, (_, i) => { const a = -i / 24 * Math.PI; return [w / 2 + (2.5 * s + g) * Math.cos(a), y + 1.7 * s + (1.7 * s + g) * Math.sin(a)]; })]), whites = [];
    for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) if ((r + c) % 2) whites.push(box(x + c * s + 0.01, y + (4 - r) * s + 0.01, x + (c + 1) * s - 0.01, y + (5 - r) * s - 0.01));
    out.layers.push(['white', [form(edge)]], ['red', [form(0)]], ['white', whites, form(0)]); return out;
  },
  SI: (h, m) => {
    const w = 2 * h, sh = Math.max(0.52 * h, m * 5.6), sw = sh * 0.81, cx = w / 4, y1 = Math.min(0.93 * h, h - m), y0 = y1 - sh, d = Math.max(m * 0.8, 0.045 * h), inner = shield(cx, y0 + d * 1.32, y1 - d, sw - 2 * d), iw = sw - 2 * d, a = y0 + d * 1.32, ih = y1 - d - a, out = rows(2, ['white', 'blue', 'red'])(h);
    out.layers.push(['red', [shield(cx, y0, y1, sw)]], ['blue', [inner]], ['white', [ccw([[cx - iw, a - h], [cx - iw, a + ih * 0.2], [cx - iw * 0.27, a + ih * 0.42], [cx - iw * 0.16, a + ih * 0.36], [cx, a + ih * 0.62], [cx + iw * 0.16, a + ih * 0.36], [cx + iw * 0.27, a + ih * 0.42], [cx + iw, a + ih * 0.2], [cx + iw, a - h]])], inner]);
    if (iw >= m * 5) out.layers.push(['yellow', [[-0.25, 0.86], [0.25, 0.86], [0, 0.745]].map(q => dot(cx + q[0] * iw, a + q[1] * ih, m * 0.48, 20))]); return out;
  },
  GB: (h, m) => ({ w: 5 / 3 * h, layers: jack(0, 0, 5 / 3 * h, h, m) }),
  'GB-ENG': (h, m) => ({ w: 5 / 3 * h, layers: [['white', [box(0, 0, 5 / 3 * h, h)]], ['red', cross(5 / 6 * h, h / 2, 5 / 3 * h, h, Math.max(h / 5, m))]] }),
  'GB-SCT': (h, m) => { const w = 5 / 3 * h, t = Math.max(h / 5, m); return { w, layers: [['blue', [box(0, 0, w, h)]], ['white', [line([-w * 0.2, -h * 0.2], [w * 1.2, h * 1.2], t), line([-w * 0.2, h * 1.2], [w * 1.2, -h * 0.2], t)]]] }; },
  CH: h => ({ w: h, layers: [['red', [box(0, 0, h, h)]], ['white', plus(h / 2, h / 2, h * 10 / 32, h * 6 / 32)]] }),
  GR: (h, m) => { const n = h / 9 >= m * 0.98 ? 9 : 5, s = h / n, k = (n + 1) / 2, w = 1.5 * h, out = rows(1.5, Array.from({ length: n }, (_, i) => i % 2 ? 'white' : 'blue'))(h); out.layers.push(['blue', [box(0, h - k * s, k * s, h)]], ['white', [box(0, h - (k + 1) / 2 * s, k * s, h - (k - 1) / 2 * s), box((k - 1) / 2 * s, h - k * s, (k + 1) / 2 * s, h)]]); return { ...out, w }; },
  GE: (h, m) => { const w = 1.5 * h, t = h / 5, r = Math.max(h * 0.095, m * 1.3), a = Math.max(h * 0.055, m); return { w, layers: [['white', [box(0, 0, w, h)]], ['red', [...cross(w / 2, h / 2, w, h, t), ...[[0.2167, 0.2], [0.7833, 0.2], [0.2167, 0.8], [0.7833, 0.8]].flatMap(q => plus(q[0] * w, q[1] * h, r, a))]]] }; },
  PT: (h, m) => {
    const w = 1.5 * h, cx = 0.4 * w, cy = h / 2, r = 0.27 * h, sw = 0.26 * h, y1 = cy + 0.15 * h, y0 = cy - 0.185 * h, d = Math.max(m * 0.9, 0.042 * h), out = poles(1.5, ['green', 'red'], [2, 3])(h); out.layers.push(['yellow', [dot(cx, cy, r)]], ['red', [shield(cx, y0, y1, sw)]]);
    if (sw - 2 * d >= m) out.layers.push(['white', [shield(cx, y0 + d * 1.3, y1 - d, sw - 2 * d)]]); if (sw - 2 * d >= 3 * m) out.layers.push(['blue', [dot(cx, cy + 0.01 * h, Math.max(m * 0.5, 0.04 * h), 24)]]); return out;
  },
  AD: (h, m) => { const w = 10 / 7 * h, sw = 0.33 * h, sh = 0.42 * h, d = m * 0.8, cx = w / 2, y0 = h / 2 - sh / 2, y1 = y0 + sh, out = poles(10 / 7, ['blue', 'yellow', 'red'], [8, 9, 8])(h), inner = shield(cx, y0 + d * 1.32, y1 - d, sw - 2 * d), y = y0 + sh * 0.52; out.layers.push(['red', [shield(cx, y0, y1, sw)]]); if (sw - 2 * d >= m * 1.8) out.layers.push(['yellow', [inner]], ['red', [box(cx - sw / 2, y, cx + 0.01, y1), box(cx - 0.01, y0, cx + sw / 2, y)], inner]); return out; },
  LI: (h, m) => { const w = 5 / 3 * h, x = 0.42 * h, y = 0.62 * h, r = Math.max(0.062 * h, m * 0.55), t = Math.max(0.07 * h, m), out = rows(5 / 3, ['blue', 'red'])(h); out.layers.push(['yellow', [box(x - r * 3, y, x + r * 3, y + t + r), dot(x - r * 2, y + t + r, r, 28), dot(x, y + t + r * 1.3, r, 28), dot(x + r * 2, y + t + r, r, 28), box(x - Math.max(r * 0.5, m / 2), y + t, x + Math.max(r * 0.5, m / 2), y + t + r * 3.2)]]); return { ...out, w }; },
  BA: (h, m) => ({ w: 2 * h, layers: [['blue', [box(0, 0, 2 * h, h)]], ['yellow', [[[0.5325 * h, h], [1.5325 * h, 0], [1.5325 * h, h]]]], ['white', Array.from({ length: 9 }, (_, k) => k).filter(k => 0.177 * h >= m * 1.8 || k % 2).map(k => spark((0.305 + 0.125 * k) * h, (1 - 0.125 * k) * h, 0.066 * h, m))]] }),
  TR: (h, m) => ({ w: 1.5 * h, layers: [['red', [box(0, 0, 1.5 * h, h)]], ['white', [dot(h / 2, h / 2, h / 4)]], ['red', [dot(0.5625 * h, h / 2, h / 5)]], ['white', [spark(0.83 * h, h / 2, 0.135 * h, m, { turn: 180 })]]] }),
  EU: (h, m) => ({ w: 1.5 * h, layers: [['blue', [box(0, 0, 1.5 * h, h)]], ['yellow', Array.from({ length: 12 }, (_, k) => { const a = k * Math.PI / 6; return h / 18 >= m * 1.45 ? star(0.75 * h + h / 3 * Math.cos(a), h / 2 + h / 3 * Math.sin(a), h / 18) : dot(0.75 * h + h / 3 * Math.cos(a), h / 2 + h / 3 * Math.sin(a), Math.max(h * 0.038, m * 0.42), 20); })]] }),
  US: (h, m) => {
    const w = 1.9 * h, n = [13, 11, 9, 7, 5].find(k => h / k >= m * 0.98) || 5, s = h / n, k = (n + 1) / 2, cw = 0.76 * h, ch = k * s, out = rows(1.9, Array.from({ length: n }, (_, i) => i % 2 ? 'white' : 'red'))(h); out.layers.push(['blue', [box(0, h - ch, cw, h)]]);
    const dx = cw / 12, dy = ch / 10, r = Math.max(0.0245 * h, m * 0.5), dots = [];
    if (Math.min(Math.hypot(dx, dy) - r, dy) - r >= m * 0.8) { for (let j = 0; j < 9; j++) for (let i = 0; i < 6 - j % 2; i++) dots.push(dot(dx * (1 + 2 * i + j % 2), h - dy * (1 + j), r, 16)); }
    else { const z = m * 1.04, g = m * 0.8, nx = Math.max(2, Math.min(6, Math.floor((cw - g) / (z + g)))), ny = Math.max(2, Math.min(5, Math.floor((ch - g) / (z + g)))), gx = (cw - nx * z) / (nx + 1), gy = (ch - ny * z) / (ny + 1); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) dots.push(dot(gx + z / 2 + i * (z + gx), h - gy - z / 2 - j * (z + gy), z / 2, 20)); }
    out.layers.push(['white', dots]); return { ...out, w };
  },
  CA: (h, m) => { const k = h / 4800, half = LEAF.map(p => [p[0] * k, h / 2 - p[1] * k]), cx = h, out = poles(2, ['red', 'white', 'red'], [1, 2, 1])(h); out.layers.push(['red', [ccw([...half, ...half.slice(0, -1).reverse().map(p => [-p[0], p[1]])].map(p => [cx + p[0], p[1]])), box(cx - m * 0.52, half[0][1], cx + m * 0.52, h / 2)]]); return out; },
  BR: (h, m) => {
    const w = 10 / 7 * h, u = h / 14, cx = w / 2, cy = h / 2, r = Math.min(3.5 * u, 4.46 * u - m * 0.7), disc = dot(cx, cy, r), t = Math.max(0.55 * u, m), at = [cx - 2 * u, cy - 7 * u], arc = R => Array.from({ length: 25 }, (_, i) => { const a = (125 - i * 100 / 24) * Math.PI / 180; return [at[0] + R * Math.cos(a), at[1] + R * Math.sin(a)]; });
    return { w, layers: [['green', [box(0, 0, w, h)]], ['yellow', [[[1.7 * u, cy], [cx, 1.7 * u], [w - 1.7 * u, cy], [cx, h - 1.7 * u]]]], ['blue', [disc]], ['white', [ccw([...arc(8.25 * u + t / 2), ...arc(8.25 * u - t / 2).reverse()])], disc]] };
  },
  AR: (h, m) => { const out = rows(1.6, ['sky', 'white', 'sky'])(h), r = Math.min(0.112 * h, h / 6 - m * 0.75); if (r >= m * 0.5) out.layers.push(['yellow', [dot(0.8 * h, h / 2, r)]]); return out; },
  CL: (h, m) => { const out = rows(1.5, ['white', 'red'])(h); out.layers.push(['blue', [box(0, h / 2, h / 2, h)]], ['white', [spark(h / 4, 0.745 * h, 0.14 * h, m)]]); return out; },
  JP: h => ({ w: 1.5 * h, layers: [['white', [box(0, 0, 1.5 * h, h)]], ['red', [dot(0.75 * h, h / 2, 0.3 * h, 72)]]] }),
  CN: (h, m) => { const u = h / 20, small = (x, y) => spark(x * u, Math.min(y * u, h - m * 1.25), u * 1.1, m, { turn: Math.atan2(15 - y, 5 - x) * 180 / Math.PI }); return { w: 1.5 * h, layers: [['red', [box(0, 0, 1.5 * h, h)]], ['yellow', [star(5 * u, 15 * u, 3 * u), small(10, 18), small(12.2, 16), small(12.2, 13), small(10, 11)]]] }; },
  IN: (h, m) => { const out = rows(1.5, ['orange', 'white', 'green'])(h), r = Math.min(0.15 * h, h / 6 - m * 0.75), t = Math.max(0.022 * h, m * 0.8), c = [0.75 * h, h / 2]; out.layers.push(['blue', [dot(...c, r)]]); if (r - t >= m * 0.6) out.layers.push(['white', [dot(...c, r - t, 40)]]); if (r - t >= m * 1.3) out.layers.push(['blue', [dot(...c, m * 0.48, 20)]]); return out; },
  VN: h => ({ w: 1.5 * h, layers: [['red', [box(0, 0, 1.5 * h, h)]], ['yellow', [star(0.75 * h, h / 2, 0.3 * h)]]] }),
  MA: (h, m) => { const c = [0.75 * h, 0.49 * h], r = 0.27 * h, t = Math.max(0.05 * h, m * 0.9), p = Array.from({ length: 5 }, (_, i) => { const a = (90 + i * 72) * Math.PI / 180; return [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]; }), open = 0.309 * r - t / 2 >= m * 0.45; return { w: 1.5 * h, layers: [['red', [box(0, 0, 1.5 * h, h)]], ['green', open ? p.map((q, i) => line(q, p[(i + 2) % 5], t)) : [star(...c, r)]]] }; },
  KE: (h, m) => {
    const w = 1.5 * h, thin = Math.max(h * 0.05, m * 0.9), side = (h - 2 * thin) * 0.3, out = rows(1.5, ['black', 'white', 'red', 'white', 'green'], [side, thin, h - 2 * thin - 2 * side, thin, side])(h), cx = w / 2, cy = h / 2, leaf = (a, b) => Array.from({ length: 48 }, (_, i) => { const t = i / 48 * 2 * Math.PI; return [cx + a * Math.cos(t) * (1 - 0.22 * Math.sin(t) ** 2), cy + b * Math.sin(t)]; }), a = Math.max(0.17 * h, m * 2.7), b = 0.36 * h;
    out.layers.push(['white', [line([cx - 0.3 * h, cy - 0.4 * h], [cx + 0.3 * h, cy + 0.4 * h], thin), line([cx - 0.3 * h, cy + 0.4 * h], [cx + 0.3 * h, cy - 0.4 * h], thin)]], ['black', [leaf(a, b)]], ['red', [box(cx - a + m * 1.1, cy - b, cx + a - m * 1.1, cy + b)], leaf(a, b)], ['white', [dot(cx, cy, m * 0.62, 24)]]); return out;
  },
  ET: h => { const out = rows(2, ['green', 'yellow', 'red'])(h); out.layers.push(['blue', [dot(h, h / 2, 0.32 * h, 64)]], ['yellow', [star(h, h / 2, 0.25 * h)]]); return out; },
  ZA: (h, m) => {
    const w = 1.5 * h, c = [w / 2, h / 2], e = Math.max(h / 15, m * 0.8), g = Math.max(h / 5, m), t = g + 2 * e, L = [-w / 2, -h / 2], U = [-w / 2, h * 1.5], y = q => [line(L, c, q), line(U, c, q), line(c, [w * 1.1, h / 2], q), dot(c[0], c[1], q / 2, 40)], tri = [[0, 0], c, [0, h]], in_ = Math.hypot(1, h / w) * (t / 2) * 1, dx = in_ * w / h;
    return { w, layers: [['red', [box(0, h / 2, w, h)]], ['blue', [box(0, 0, w, h / 2)]], ['white', y(t)], ['yellow', [tri]], ['black', [[[0, dx * h / w], [c[0] - dx, c[1]], [0, h - dx * h / w]]]], ['green', y(g)]] };
  },
  AU: (h, m) => { const f = 1.5 * h, y = h / 2, S = [[0, -h / 3], [-h / 4, h / 16], [0, h / 3], [2 * h / 9, 31 * h / 240]]; return { w: 2 * h, layers: [...jack(0, h / 2, h, h / 2, m), ['blue', [box(h, 0, 2 * h, h), box(0, 0, h, h / 2)]], ['white', [spark(h / 2, h / 4, 0.15 * h, m, { n: 7, inner: 0.445 }), ...S.map(p => spark(f + p[0], y + p[1], h / 14, m, { n: 7, inner: 0.445 })), dot(f + h / 10, y - h / 24, Math.max(h / 34, m * 0.54), 20)]]] }; },
  NZ: (h, m) => { const f = 1.5 * h, S = [[0, 0.8, 0.062], [-0.2, 0.57, 0.056], [0.18, 0.61, 0.05], [0, 0.22, 0.068]], rim = Math.max(m * 0.8, 0.02 * h); return { w: 2 * h, layers: [...jack(0, h / 2, h, h / 2, m), ['blue', [box(h, 0, 2 * h, h), box(0, 0, h, h / 2)]], ['white', S.map(p => dot(f + p[0] * h, p[1] * h, Math.max(p[2] * h * 0.68, m * 0.5) + rim, 28))], ['red', S.map(p => spark(f + p[0] * h, p[1] * h, p[2] * h, m))]] }; },
};

// ------------------------------------------------------------------ the list
/** Every flag by its country code: [name, drawing]. */
export const FLAGS = {
  AD: ['Andorra', DRAW.AD], AR: ['Argentina', DRAW.AR], AU: ['Australia', DRAW.AU], AT: ['Austria', rows(1.5, ['red', 'white', 'red'])], BE: ['Belgium', poles(15 / 13, ['black', 'yellow', 'red'])], BA: ['Bosnia and Herzegovina', DRAW.BA], BR: ['Brazil', DRAW.BR], BG: ['Bulgaria', rows(5 / 3, ['white', 'green', 'red'])],
  CA: ['Canada', DRAW.CA], CL: ['Chile', DRAW.CL], CN: ['China', DRAW.CN], CO: ['Colombia', rows(1.5, ['yellow', 'blue', 'red'], [2, 1, 1])], CR: ['Costa Rica', rows(5 / 3, ['blue', 'white', 'red', 'white', 'blue'], [1, 1, 2, 1, 1])], HR: ['Croatia', DRAW.HR], CZ: ['Czechia', DRAW.CZ], DK: ['Denmark', nordic(37 / 28, 0.5, 'red', 'white', 4 / 28)],
  'GB-ENG': ['England', DRAW['GB-ENG']], EE: ['Estonia', rows(11 / 7, ['blue', 'black', 'white'])], ET: ['Ethiopia', DRAW.ET], EU: ['Europe', DRAW.EU], FI: ['Finland', nordic(18 / 11, 6.5 / 11, 'white', 'blue', 3 / 11)], FR: ['France', poles(1.5, ['blue', 'white', 'red'])], GE: ['Georgia', DRAW.GE], DE: ['Germany', rows(5 / 3, ['black', 'red', 'yellow'])], GR: ['Greece', DRAW.GR],
  HU: ['Hungary', rows(1.5, ['red', 'white', 'green'])], IS: ['Iceland', nordic(25 / 18, 0.5, 'blue', 'white', 4 / 18, 'red', 2 / 18)], IN: ['India', DRAW.IN], ID: ['Indonesia', rows(1.5, ['red', 'white'])], IE: ['Ireland', poles(2, ['green', 'white', 'orange'])], IT: ['Italy', poles(1.5, ['green', 'white', 'red'])], JP: ['Japan', DRAW.JP], KE: ['Kenya', DRAW.KE],
  LV: ['Latvia', rows(2, ['maroon', 'white', 'maroon'], [2, 1, 2])], LI: ['Liechtenstein', DRAW.LI], LT: ['Lithuania', rows(5 / 3, ['yellow', 'green', 'red'])], LU: ['Luxembourg', rows(5 / 3, ['red', 'white', 'sky'])], MC: ['Monaco', rows(5 / 4, ['red', 'white'])], MA: ['Morocco', DRAW.MA], NL: ['Netherlands', rows(1.5, ['red', 'white', 'blue'])], NZ: ['New Zealand', DRAW.NZ], NO: ['Norway', nordic(22 / 16, 0.5, 'red', 'white', 4 / 16, 'blue', 2 / 16)],
  PE: ['Peru', poles(1.5, ['red', 'white', 'red'])], PL: ['Poland', rows(1.6, ['white', 'red'])], PT: ['Portugal', DRAW.PT], RO: ['Romania', poles(1.5, ['blue', 'yellow', 'red'])], 'GB-SCT': ['Scotland', DRAW['GB-SCT']], RS: ['Serbia', rows(1.5, ['red', 'blue', 'white'])], SK: ['Slovakia', DRAW.SK], SI: ['Slovenia', DRAW.SI], ZA: ['South Africa', DRAW.ZA], ES: ['Spain', rows(1.5, ['red', 'yellow', 'red'], [1, 2, 1])], SE: ['Sweden', nordic(1.6, 0.6, 'blue', 'yellow', 0.2)], CH: ['Switzerland', DRAW.CH],
  TH: ['Thailand', rows(1.5, ['red', 'white', 'blue', 'white', 'red'], [1, 1, 2, 1, 1])], TR: ['T\u00fcrkiye', DRAW.TR], UA: ['Ukraine', rows(1.5, ['blue', 'yellow'])], GB: ['United Kingdom', DRAW.GB], US: ['United States', DRAW.US], VN: ['Vietnam', DRAW.VN],
};
const OTHER = { 'czech republic': 'CZ', holland: 'NL', 'great britain': 'GB', britain: 'GB', uk: 'GB', usa: 'US', america: 'US', turkey: 'TR', bosnia: 'BA', 'european union': 'EU' };
/** The code of a flag from a code or the name of a country, or ''. */
export function flagCode(s) {
  const t = String(s || '').trim(), up = t.toUpperCase().replace('_', '-'), low = t.toLowerCase(); if (Object.hasOwn(FLAGS, up)) return up;
  return OTHER[low] || Object.keys(FLAGS).find(k => FLAGS[k][0].toLowerCase() === low) || '';
}
/** {w, layers: [[colour, rings, clip]]} of a flag that is h mm high; m: the smallest patch the nozzle prints well. */
export const drawFlag = (code, h, m) => FLAGS[code][1](h, m);
export const flagWidth = (code, h) => drawFlag(code, h, 0.4).w;

// ------------------------------------------------------------------ colours
/** The colours of flags: how they are called on a print, which of our filaments they are, and what counts as the same colour in a palette: tone in degrees, strength and lightness (OKLab). */
const TINTS = {
  flagWhite: ['White of the flag', '#f2f2ec', null, 0, 0.032, 0.925, 1.01], flagBlack: ['Black of the flag', '#222323', null, 0, 0.035, 0, 0.32],
  flagRed: ['Red of the flag', '#c13634', [14, 38], 0.15, 1, 0.45, 0.68], flagMaroon: ['Dark red of the flag', '#c13634', [10, 32], 0.11, 0.19, 0.3, 0.52], flagOrange: ['Orange of the flag', '#f57339', [40, 62], 0.15, 1, 0.62, 0.78],
  flagYellow: ['Yellow of the flag', '#ffc01d', [78, 104], 0.125, 1, 0.78, 0.95], flagGreen: ['Green of the flag', '#337f53', [138, 172], 0.095, 1, 0.42, 0.68], flagBlue: ['Blue of the flag', '#194595', [236, 272], 0.095, 1, 0.28, 0.68], flagSky: ['Light blue of the flag', '#7cc3e5', [215, 255], 0.07, 0.15, 0.68, 0.86],
};
/** The ink of every colour of a flag, for a small flag on the page. */
export const FLAG_INK = Object.fromEntries(Object.entries(TINTS).map(([k, v]) => [k[4].toLowerCase() + k.slice(5), v[1]]));
export const FLAG_ROLES = Object.fromEntries(Object.entries(TINTS).map(([k, v]) => [k, v[0]]));
const roleOf = c => 'flag' + c[0].toUpperCase() + c.slice(1), memo = new Map();
/** The colours of flags in a palette: the palette's own filament where it has the right colour, else one of their own. */
export function flagColors(colors, lab) {
  const own = Object.entries(colors).filter(e => !(e[0] in TINTS)).map(e => e[1]), key = own.join(); let r = memo.get(key); if (r) return r; const all = [...new Set(own)].map(h => [h, lab(h)]); r = {};
  for (const [role, [, hex, tone, c0, c1, l0, l1]] of Object.entries(TINTS)) {
    const q = lab(hex); let best = [hex, 9];
    for (const [h, p] of all) { const c = Math.hypot(p[1], p[2]), a = (Math.atan2(p[2], p[1]) * 180 / Math.PI + 360) % 360; if (c < c0 || c > c1 || p[0] < l0 || p[0] > l1 || (tone && (a < tone[0] || a > tone[1]))) continue; const d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); if (d < best[1]) best = [h, d]; }
    r[role] = best[0];
  }
  if (memo.size > 60) memo.clear(); memo.set(key, r); return r;
}

// ------------------------------------------------------------------ for the print
/**
 * A flag as prisms, one for each colour: they meet without gaps or overlaps, and whatever is thinner than one line of the nozzle
 * goes to the colour beside it. f: {code, x, y (its middle), h, deg}
 */
export function flagPrisms(K, f, m, from, to) {
  return K.sync(() => {
    const { w, layers } = drawFlag(f.code, f.h, m), S = r => K.section(r), all = S([box(0, 0, w, f.h)]), own = new Map(); let used = null;
    for (const [c, rings, clip] of layers.slice().reverse()) { let s = S(rings).intersect(clip ? S([clip]).intersect(all) : all); if (used) s = s.subtract(used); used = used ? used.add(s) : s; own.set(c, own.has(c) ? own.get(c).add(s) : s); }
    const r = m * 0.32;
    for (let turn = 0; turn < 2; turn++) for (const c of [...own.keys()]) {
      const s = own.get(c); if (s.isEmpty()) continue; const thin = s.subtract(s.offset(-r, 'Miter', 2).offset(r + 0.004, 'Miter', 2));
      for (const bit of thin.isEmpty() ? [] : thin.decompose()) {
        if (bit.area() < 0.004) continue; const near = bit.offset(0.03, 'Miter', 2); let best = null, most = 0; for (const [k, o] of own) if (k !== c) { const a = near.intersect(o).area(); if (a > most) { most = a; best = k; } }
        if (best) { own.set(c, own.get(c).subtract(bit)); own.set(best, own.get(best).add(bit)); }
      }
    }
    const q = f.deg * Math.PI / 180, cos = Math.cos(q), sin = Math.sin(q), put = p => { const x = p[0] - w / 2, y = p[1] - f.h / 2; return [f.x + x * cos - y * sin, f.y + x * sin + y * cos]; };
    return [...own].filter(e => e[1].area() > 0.05).map(([c, s]) => ({ role: roleOf(c), rings: s.simplify(0.006).toPolygons().map(p => p.map(put)), from, to }));
  });
}
