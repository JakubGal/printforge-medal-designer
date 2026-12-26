// Outlines of the print, where the map sits in it, and how the route is fitted into the map window.
import { SHAPES, detailOf } from './design.js';
import { Placement, metresPerWorld, lonToX, latToY, yToLat, xToLon, encodeLine } from './geo.js';
import { unpackRoute, trimEnds, factText } from './route.js';
import { LETTERS } from './letters.js';
import { flagWidth } from './flags.js';

const ring = (n, f) => Array.from({ length: n }, (_, i) => f(i / n * 2 * Math.PI));
export const hexagon = R => ring(6, a => [R * Math.cos(a), R * Math.sin(a)]);
export const disc = (R, n = Math.max(48, Math.min(240, Math.round(R * 2.2)))) => ring(n, a => [R * Math.cos(a), R * Math.sin(a)]);
export function rect(x0, y0, x1, y1, r = 0) {
  if (r <= 0) return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const out = [], q = 10;
  for (const [cx, cy, a0] of [[x1 - r, y0 + r, -90], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, 90], [x0 + r, y0 + r, 180]]) for (let i = 0; i <= q; i++) { const a = (a0 + 90 * i / q) * Math.PI / 180; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return out;
}
/** Moves every side of a convex outline inwards by d. */
export function inset(poly, d) {
  const n = poly.length, L = poly.map((p, i) => { const q = poly[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = -(q[1] - p[1]) / l, ny = (q[0] - p[0]) / l; return [nx, ny, nx * p[0] + ny * p[1] + d]; });
  return L.map((b, i) => { const a = L[(i + n - 1) % n], det = a[0] * b[1] - a[1] * b[0]; return Math.abs(det) < 1e-9 ? [poly[i][0] + b[0] * d, poly[i][1] + b[1] * d] : [(a[2] * b[1] - a[1] * b[2]) / det, (a[0] * b[2] - a[2] * b[0]) / det]; });
}
export const bounds = p => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, y] of p) { if (x < a) a = x; if (y < b) b = y; if (x > c) c = x; if (y > d) d = y; } return [a, b, c, d]; };

const table = Object.fromEntries(Object.entries(LETTERS).map(([id, [chars, wide, need]]) => { const l = [...chars]; return [id, new Map(l.map((c, i) => [c, [wide[i] / 100, need[i] / 100]]))]; }));
/** How much room a text needs in the letters of the frame: `cap` is the lowest height at which it still prints, in mm; `w` how wide it is, `up` how far accents stand out above and `down` what hangs below the line, all three for every mm of height. */
function measure(design, D, text) {
  const L = table[design.frame.font] || table.clear, s = (text || '').trim().toLocaleUpperCase(), plain = s.normalize('NFD').replace(/\p{M}/gu, ''), low = ['clear', 'sign'].includes(design.frame.font) ? /[JQÇŞĘ]/ : /[QÇŞĘ]/; let w = 0, need = 0;
  for (const c of plain) { const q = L.get(c) || L.get('M'); w += q[0]; need = Math.max(need, q[1]); }
  return { cap: need * D.text, w, up: plain.length < s.normalize('NFD').length ? 0.4 : 0, down: low.test(s) ? 0.27 : 0 };
}
/** The runs that say something, the height of their letters, and how many of them fit side by side in w mm. */
function runsOf(design, D) {
  const all = design.frame.runs.filter(r => r.some(Boolean)).map(r => measure(design, D, r.filter(Boolean).join(' '))), c = Math.max(0, ...all.map(q => q.cap)), w = Math.max(0, ...all.map(q => q.w));
  return { n: all.length, c, across: free => Math.max(1, Math.floor((free + c * 1.3) / (c * (w + 1.3)))), high: rows => rows * c + (rows - 1) * Math.max(D.text * 1.6, c * 0.42) };
}
/** Every way to go on with a name on a second line. */
const splits = s => s.split(/(?<=[\s-])(?=[^\s-])/).map((_, i, l) => [l.slice(0, i).join('').trim(), l.slice(i).join('')]).slice(1);
/**
 * How wide the frame of a hexagon is. It gets wider when that gives a long name its second line, so it need not be cut, or puts several runs
 * on one side, all of them or at least two rows.
 */
function textBand(design, D, border) {
  if (!['hexagon', 'circle'].includes(design.shape)) return border;
  const S = design.size, name = design.frame.text.title ?? design.title, line = design.frame.line ? Math.max(D.id === 'fine' ? 0.5 : 0.85, S * 0.0042) : 0, F = factText(design), say = [name, design.subtitle, ...Object.values(design.frame.text), ...design.frame.facts.map(k => F[k])].filter(Boolean).map(s => measure(design, D, s));
  border = Math.max(border, Math.min(S * 0.17, Math.max(0, ...say.map(q => q.cap * (1 + q.up + q.down))) + 2.3 + line)); if (design.shape === 'circle') return border;
  const most = border * 1.55, side = b => (S * 0.433 - b + line + 1.1) * 1.1547 - 3.6, t = measure(design, D, name), runs = runsOf(design, D); let best = border, least = Infinity;
  if (t.w * t.cap > side(border) - 1.4) for (const l of splits(name)) {
    const [p, q] = l.map(s => measure(design, D, s)), c = Math.max(p.cap, q.cap), b = 2 * c + Math.max(D.text * 1.6, (q.up + p.down) * c + 0.5, 0.3 * c) + (p.up + q.down) * c * 0.75 + 2.5 + line;
    if (b < least && b <= border * 1.85 && p.w * c * 1.01 < side(b) && q.w * c * 1.01 < side(b) + c * 1.5) least = b;
  }
  if (least < Infinity) best = Math.max(best, least);
  if (runs.n > 1) for (let rows = 2; ; rows++) { const b = Math.max(best, runs.high(rows) + 2.3 + line); if (b > Math.max(most, best)) break; best = b; if (rows * runs.across(side(b) - 0.4) >= runs.n) break; } return best;
}

/** How high the caption of a square is: the name, a second line, and the numbers or the runs, each with some air around it. */
function captionOf(design, D, W, line, edge) {
  const S = design.size, runs = runsOf(design, D), own = design.frame.text.left, air = Math.max(D.text * 2, S * 0.017), F = factText(design), facts = design.frame.facts.map(k => F[k]).filter(Boolean), t = measure(design, D, design.frame.text.title ?? design.title), all = measure(design, D, own ?? facts.join('   ')), small = Math.max(all.cap, S * 0.034);
  const lower = own !== undefined ? own.trim() ? small : 0 : runs.n ? runs.high(Math.ceil(runs.n / runs.across(W))) * 1.1 : !facts.length ? 0 : measure(design, D, facts.join('  ')).w * all.cap > W ? all.cap * 2 + Math.max(D.text * 1.8, all.cap * 0.36) : small;
  const far = own === undefined && runs.n && ['km', 'climb'].filter(k => design.frame.facts.includes(k) && F[k]).map(k => F[k]).join(' '), two = measure(design, D, design.subtitle.trim() || far || ''), sub = two.w ? Math.max(two.cap, S * 0.032) * 1.1 : 0;
  const flag = design.frame.flag ? flagWidth(design.frame.flag, 1) + 0.55 : 0; if (flag) { t.w += flag; t.cap ||= D.text * 6; }      // it stands before the name, as high as its letters
  const big = !t.w ? 0 : Math.max(t.cap, Math.min(W / t.w, Math.max(S * 0.058, small * 1.35))), name = t.w * t.cap > W ? t.cap * (2.42 + t.up + t.down) : big * (1 + t.up + t.down);
  return Math.min(S * 0.38, Math.max(S * 0.14, lower + sub + name + air * [lower, sub, name].filter(Boolean).length + (lower || sub ? Math.max(0, big * 0.44 - air) : 0) + line + Math.max(2, S * 0.018) + edge));
}

/** The print seen from above, in mm around its middle. */
export function outline(design) {
  const S = design.size, D = detailOf(design).parts || detailOf(design), style = design.frame.style, R = S / 2;      // the frame always comes from a nozzle
  const textBorder = textBand(design, D, Math.max(6.4 * D.text / 0.8 + 4.4, Math.min(24, S * 0.067))), slim = Math.max(2.4, Math.min(7, S * 0.022));
  const b = style === 'none' ? 0 : style === 'slim' ? slim : textBorder, o = { shape: design.shape, size: S, border: b, style };
  if (design.shape === 'hexagon') { o.outer = hexagon(R); o.inner = hexagon(R - b / (Math.sqrt(3) / 2)); }
  else if (design.shape === 'circle') { o.outer = disc(R); o.inner = disc(R - b); }
  else {
    const H = S * SHAPES[design.shape].ratio, r = style === 'none' ? S * 0.02 : S * 0.035;
    const m = style === 'text' ? Math.max(slim * 1.15, S * 0.04) : b;
    const caption = style !== 'text' ? b : design.shape === 'poster' ? H - (S - 2 * m) - m : captionOf(design, D, S - 2 * m - Math.max(2, S * 0.016), Math.max(0.85, S * 0.0042), m * 0.9);
    o.outer = rect(-R, -H / 2, R, H / 2, r); o.margin = m; o.caption = caption; o.border = m;
    const bottom = design.shape === 'poster' && style !== 'text' ? b : caption;
    o.inner = rect(-R + m, -H / 2 + bottom, R - m, H / 2 - m, Math.max(0, r - m * 0.6));
  }
  o.box = bounds(o.inner); o.full = bounds(o.outer); o.mid = [(o.box[0] + o.box[2]) / 2, (o.box[1] + o.box[3]) / 2]; o.innerW = o.box[2] - o.box[0];
  return o;
}

/** Largest scale at which points (metres, y up) fit a convex window; returns {scale mm/m, center in metres}. */
export function fit(points, inner, mid, margin) {
  let poly = inner.map(p => [p[0] - mid[0], p[1] - mid[1]]);
  if (poly.length > 40) { const st = poly.length / 36; poly = Array.from({ length: 36 }, (_, i) => poly[Math.floor(i * st)]); }
  const E = poly.map((p, i) => { const q = poly[(i + 1) % poly.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]; return { n, a: n[0] * p[0] + n[1] * p[1] - margin, h: Math.max(...points.map(t => n[0] * t[0] + n[1] * t[1])) }; });
  let best = null; const all = [];
  for (let i = 0; i < E.length; i++) for (let j = i + 1; j < E.length; j++) for (let k = j + 1; k < E.length; k++) {
    const A = [E[i], E[j], E[k]].map(e => [e.n[0], e.n[1], e.a, e.h]);
    const det3 = (a, b, c) => a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
    const col = c => A.map(r => r.map((v, q) => q === c ? r[3] : v)), d = det3(...A); if (Math.abs(d) < 1e-9) continue;
    const u = det3(...col(2)) / d; if (!(u > 1e-9) || (best && u > best.u * (1 + 1e-6))) continue;
    const x = det3(...col(0)) / d, y = det3(...col(1)) / d;
    if (E.every(e => e.h - e.n[0] * x - e.n[1] * y <= e.a * u * (1 + 1e-7) + 1e-6)) { all.push({ u, x, y }); if (!best || u < best.u) best = { u, x, y }; }
  }
  // a tall route in a wide window fits anywhere from side to side: take the middle
  if (best) { const b = bounds(all.filter(e => e.u <= best.u * (1 + 1e-5)).map(e => [e.x, e.y])); best = { u: best.u, x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2 }; }
  if (!best) { const b = bounds(points); best = { u: Math.max(b[2] - b[0], b[3] - b[1], 1) / (2 * Math.min(...E.map(e => e.a))), x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2 }; }
  return { scale: 1 / best.u, center: [best.x, best.y] };
}

/** From this scale on (mm per metre) a city is built close up: every house on its own, in true proportions. Below it a nozzle can only print whole blocks. */
export const CLOSE = { standard: 0.24, fine: 0.16, resin: 0.16 };
export const isClose = (design, lay) => design.style === 'city' && lay.scale >= CLOSE[lay.D.id];
/** The air between a resin map and the frame around it, in mm. */
export const TRAY = 0.2;
/** Outline + map placement + the route in mm. F: what the printer of the frame can do. */
export function layout(design) {
  const o = outline(design), D = detailOf(design), full = unpackRoute(design.route), lines = trimEnds(full, design.trim), pts = (lines.length ? lines : full).flat();      // a run that is hidden as a whole still says where the map lies
  let center, scale; const turn = design.turn;
  if (design.area) { center = design.area.center; scale = o.innerW / design.area.width; }
  else if (pts.length) {
    const xs = pts.map(p => lonToX(p[0])), ys = pts.map(p => latToY(p[1])), mx = (Math.min(...xs) + Math.max(...xs)) / 2, my = (Math.min(...ys) + Math.max(...ys)) / 2, lat = yToLat(my), m = metresPerWorld(lat), c = Math.cos(-turn * Math.PI / 180), s = Math.sin(-turn * Math.PI / 180);
    const q = pts.map((_, i) => { const x = (xs[i] - mx) * m, y = -(ys[i] - my) * m; return [x * c - y * s, x * s + y * c]; });
    const f = fit(q, o.inner, o.mid, Math.max(3.2, o.innerW * 0.045)), k = Math.min(f.scale * design.zoom, o.innerW / 100);
    const [x, y] = f.center, u = x * c + y * s, v = -x * s + y * c; center = [xToLon(mx + u / m), yToLat(my - v / m)]; scale = k;
  } else { center = [7.7, 46.0]; scale = o.innerW / 20000; }
  if (D.parts && o.style !== 'none') { o.hole = o.inner; o.inner = inset(o.inner, TRAY); o.box = bounds(o.inner); }      // a resin map is a piece of its own that lies in the frame, so it needs a little air
  const placement = new Placement(center, scale, turn, o.mid);
  return { ...o, D, F: D.parts || D, back: design.back, center, scale, placement, width: o.innerW / scale, route: lines.map(l => l.map(p => placement.toMm(p[0], p[1]))), lines };
}
/** The design as it goes into a link for others: the same map, but what is hidden around the start and the finish is not in it any more, nor an address that the route was drawn from. */
export function forOthers(d) {
  if (!d.trim || !d.route) return d; const L = layout(d), e = { ...d, trim: 0, names: { ...d.names, like: d.names.like.filter(n => !/\d/.test(n)) } };
  return L.lines.length ? { ...e, route: { ...d.route, lines: L.lines.map(encodeLine) } } : { ...e, route: null, area: d.area || { center: L.center, width: L.width } };
}
