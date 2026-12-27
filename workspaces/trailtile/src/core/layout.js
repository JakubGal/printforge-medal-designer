// Outlines of the print, where the map sits in it, and how the route is fitted into the map window.
import { SHAPES, detailOf } from './design.js';
import { Placement, metresPerWorld, lonToX, latToY, yToLat, xToLon, lonIn, encodeLine } from './geo.js';
import { unpackRoute, trimEnds } from './route.js';
import { SECOND, CLOSEST, balance, splits, measure, worded, wordsOf, secondOf, runsOf, blockHigh, posterHigh } from './lettering.js';
import { flagWidth } from './flags.js';
import { stepsOf, fitAll } from './tiles.js';

const ring = (n, f) => Array.from({ length: n }, (_, i) => f(i / n * 2 * Math.PI));
export const hexagon = R => ring(6, a => [R * Math.cos(a), R * Math.sin(a)]);
export const disc = (R, n = Math.max(48, Math.min(240, Math.round(R * 2.2)))) => ring(n, a => [R * Math.cos(a), R * Math.sin(a)]);
export function rect(x0, y0, x1, y1, r = 0) {
  if (r <= 0) return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const out = [], q = 10;
  for (const [cx, cy, a0] of [[x1 - r, y0 + r, -90], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, 90], [x0 + r, y0 + r, 180]]) for (let i = 0; i <= q; i++) { const a = (a0 + 90 * i / q) * Math.PI / 180; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return out;
}
/** Moves every side of a convex outline inwards by d, or each by its own distance when d is a list. */
export function inset(poly, d) {
  const by = Array.isArray(d) ? i => d[i] : () => d, n = poly.length, L = poly.map((p, i) => { const q = poly[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = -(q[1] - p[1]) / l, ny = (q[0] - p[0]) / l; return [nx, ny, nx * p[0] + ny * p[1] + by(i)]; });
  return L.map((b, i) => { const a = L[(i + n - 1) % n], det = a[0] * b[1] - a[1] * b[0]; return Math.abs(det) < 1e-9 ? [poly[i][0] + b[0] * by(i), poly[i][1] + b[1] * by(i)] : [(a[2] * b[1] - a[1] * b[2]) / det, (a[0] * b[2] - a[2] * b[0]) / det]; });
}
export const bounds = p => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, y] of p) { if (x < a) a = x; if (y < b) b = y; if (x > c) c = x; if (y > d) d = y; } return [a, b, c, d]; };

/** The coloured lines around the map, measured from its edge outwards: {at: [[from, to]], all: how much room they take}. On a wide frame they keep away from the map a little. */
export function linesOf(design, D) {
  const { line, style } = design.frame, S = design.size, w = Math.max(D.id === 'fine' ? 0.5 : 0.85, S * 0.0042), a = style === 'mat' ? Math.max(D.text * 2.5, S * 0.012) : 0, b = a + w; if (!line || style === 'none') return { at: [], all: 0 };
  if (line !== 'double') return { at: [[a, b]], all: b }; const c = b + Math.max(D.text, w * 1.3), e = c + Math.max(D.text, w * 0.5); return { at: [[a, b], [c, e]], all: e };
}
/**
 * How wide the frame of a hexagon or a circle is when the texts stand on its sides: [at the sides, at the bottom]. It is slimmer without numbers, and wider when that puts several runs
 * on one side, all of them or at least two rows. A long name gets a second line and more room at the bottom.
 */
function textBand(design, D, line) {
  const S = design.size, f = design.frame, min = D.text, w = wordsOf(design, min), m = s => measure(f.font, s, min), high = q => q.cap * (1 + q.up + q.down), own = Object.entries(f.text).filter(([k, t]) => k !== 'title' && t.trim()).map(([, t]) => worded(f, t, w.big * CLOSEST, min)), named = w.titles.length > 0;
  let border = w.sub || w.on.length || w.runs.length || own.length || f.flag ? Math.max(min * 8 + 4.4, Math.min(24, S * 0.067)) : named ? Math.max(min * 6 + 3.2, Math.min(20, S * 0.056)) : Math.max(min * 5, Math.min(14, S * 0.036));
  border = Math.max(border, Math.min(S * 0.17, Math.max(w.low, ...[w.sub, ...own].map(t => high(m(t))), named ? Math.min(...w.titles.map(t => high(m(t)))) : 0) + 2.3 + line)); const arc = design.shape === 'circle', most = border * 1.62, side = b => (S * 0.433 - b + line + 1.1) * 1.1547 - 3.6, runs = runsOf(w, f, min), alone = !w.on.length && !runs.n && !own.length; let foot = 0;
  // several runs: enough rows for one side of the frame; when they are too many even for all the free sides, the rows stand closer together
  if (runs.n > 1 && arc) {      // around a circle they stand on one line as long as that is not too long, then on two
    const one = runs.wide(runs.n) + (w.sub ? m(w.sub).w * w.low + w.low * 1.3 : 0), high = w.sub ? Math.max(w.low, secondOf(w, w.big)[1]) : w.low, b = high + w.low + Math.max(min * 1.6, w.low * 0.42) + 3.2 + line; if (b < most && one * Math.max(1, w.big * SECOND * 0.8 / w.low) > (S / 2 - border * 0.55) * 3.7) border = Math.max(border, Math.min(b + w.low * 0.3, most));
  } else if (runs.n > 1) { let rows = 1; const grow = (air, on) => { for (let n = rows + 1; ; n++) { const b = Math.max(border, runs.high(n) + air + line); if (b > Math.max(most, border)) return; border = b; rows = n; if (n * runs.across(side(b) - 0.4) * on >= runs.n) return; } }, on = w.sub || f.flag ? 2 : 3; grow(airOf(w.low), 1); if (rows * runs.across(side(border) - 0.4) * on < runs.n) grow(3.4, on); }
  // on one line: accents need room, too, and a name is never smaller than the numbers beside it
  const ones = w.titles.map(t => { const q = m(t), wide = b => (arc ? S : side(b)) / q.w, c = Math.min(wide(border), w.big, Math.max(w.big * 0.75, w.low * 1.06)), b = Math.max(border, Math.min(S * (c > w.big * 0.75 ? 0.105 : 0.085), c * (1 + q.up + q.down) / 0.9 + 2.2 + line)); return { c: Math.min(w.big, wide(b)), b, ok: wide(b) >= q.cap }; }), one = Math.max(0, ...ones.map(o => o.ok ? o.c : 0)), whole = ones.find(o => o.ok);
  if (whole) border = whole.b; if (arc) return [border, 0];
  let nice = one * 1.2; if (named && one < w.big * 0.7) for (const t of w.titles) for (const l of splits(t)) {
    const [p, q] = l.map(m), low = Math.max(p.cap, q.cap), high = c => 2 * c + Math.max(min * 1.6, (q.up + p.down) * c + 0.5, 0.42 * c) + (p.up + q.down) * c * 0.75 + 2.2 + Math.max(1.6, c * 0.4) + line, first = b => alone ? S - (S * 0.433 - b + line) * 1.1547 - 9 : side(b); let c = Math.max(low, w.big * 0.84), least = low * 0.6; const fits = c => c * 1.01 <= Math.min(first(high(c)) / p.w, (side(high(c)) + c * 1.5) / q.w);
    if (!fits(c)) { for (let i = 0; i < 12; i++) { const m = (least + c) / 2; if (fits(m)) least = m; else c = m; } c = least; } const b = high(c), v = c * balance(l[0], p.w, q.w) * (c < low * 0.99 ? 0.3 : 1); if (v > nice && b < S * 0.2) { nice = v; foot = b; }
  }
  return [border, foot > border ? foot : 0];
}

/** The air above and below several rows of runs together, for figures c mm high. */
export const airOf = c => Math.max(3.4, c * 1.15);
const isRound = shape => shape === 'hexagon' || shape === 'circle';
/** Frames whose texts stand in one block under the map. On a square and on a poster the usual frame is one already; hexagons that touch each other have the same frame all around. */
export const isBlock = design => { const { shape, frame: { style } } = design; return isRound(shape) ? (style === 'mat' || style === 'plate') && stepsOf(design).length < 2 : style === 'mat' || shape === 'square' && (style === 'plate' || style === 'text'); };
/** A route on its own, on one square or one poster: its name stands above the map and the numbers below it. */
export const isSplit = d => d.style === 'line' && !isRound(d.shape) && stepsOf(d).length < 2 && !['slim', 'none'].includes(d.frame.style);
/** The frame of such a map in its two parts: [what stands above the map, what stands below it]. The upper one is the same on a square and on a poster. */
export const halves = d => { const { title, ...rest } = d.frame.text; return [{ ...d, shape: 'square', frame: { ...d.frame, facts: [], runs: [], text: title === undefined ? {} : { title } } }, { ...d, title: '', subtitle: '', frame: { ...d.frame, flag: '', text: rest } }]; };
/** Such a block: how high the name would like to be, and how wide a line may be that stands so high above the lower edge of the print. b: how wide the frame is at the sides; min: the thinnest line that prints. */
export function placeOf(design, b, min) {
  const { shape, size: S } = design, w = wordsOf(design, min, 1), big = Math.max(w.low / CLOSEST, w.sized(S * (design.frame.style === 'mat' ? 0.036 : shape === 'square' ? 0.054 : 0.046))), side = 2 * Math.max(4, S * 0.034);
  return { big, room: shape === 'hexagon' ? y => S / 2 + y * 1.1547 - side * 1.1547 : shape === 'circle' ? y => 2 * Math.sqrt(Math.max(0, Math.min(y, S / 2) * (S - Math.min(y, S / 2)))) - side : () => S - 2 * b - Math.max(2, S * 0.016) };
}
/** A convex outline without what lies below y. */
function above(poly, y) { const out = []; poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length]; if (p[1] >= y) out.push(p); if ((p[1] >= y) !== (q[1] >= y)) { const t = (y - p[1]) / (q[1] - p[1]); out.push([p[0] + (q[0] - p[0]) * t, y]); } }); return out.filter((p, i) => { const q = out[(i + 1) % out.length], o = out[(i + out.length - 1) % out.length]; return p[1] === y || q[1] !== y && o[1] !== y || Math.min(Math.hypot(p[0] - q[0], p[1] - q[1]), Math.hypot(p[0] - o[0], p[1] - o[1])) > 0.5; }); }

/** The print seen from above, in mm around its middle. border: how wide the frame is at the sides; caption: how high it is at the bottom, where that is more; head: how high it is at the top, where a name stands there. */
export function outline(design) {
  const { shape, size: S } = design, D = detailOf(design).parts || detailOf(design), several = stepsOf(design).length > 1, round = isRound(shape), style = several && round && design.frame.style === 'plate' ? 'text' : design.frame.style;      // the frame always comes from a nozzle
  const R = S / 2, line = linesOf(design, D).all, slim = Math.max(2.4, line * 2, Math.min(7, S * 0.022)), under = isBlock(design), o = { shape, size: S, style }; let b = style === 'none' ? 0 : style === 'slim' ? slim : style === 'mat' ? Math.max(line + slim, S * 0.085) : Math.max(slim * 1.15, S * 0.04), deep = 0;
  if (round && style === 'plate') b = Math.max(slim * 1.15, line + 1.6, S * 0.028); if (round && !under && (style === 'text' || style === 'mat')) { const [side, foot] = textBand(design, D, line); b = Math.max(style === 'mat' ? b : 0, side); deep = foot; }
  if (under) { const { room, big } = placeOf(design, b, D.text); deep = Math.max(b, S * (style === 'mat' ? 0.1 : style === 'text' ? 0.1 : 0.12), Math.min(S * 0.42, line + blockHigh(design, D.text, room, big, design.frame.flag ? flagWidth(design.frame.flag, 1) : 0))); }
  if (several && round) { b = Math.max(b, deep); deep = 0; }      // tiles that touch have the same frame all around
  o.border = b; if (round && deep > b) o.caption = deep;
  if (shape === 'hexagon') { o.outer = hexagon(R); o.inner = deep > b ? inset(o.outer, [b, b, b, b, deep, b]) : hexagon(R - b / (Math.sqrt(3) / 2)); }
  else if (shape === 'circle') { o.outer = disc(R); o.inner = deep > b ? above(disc(R - b), deep - R) : disc(R - b); }
  else {
    const H = S * SHAPES[shape].ratio, r = style === 'none' ? S * 0.02 : S * 0.035; o.margin = b; o.caption = under ? deep : style === 'text' || style === 'plate' ? Math.max(H - S + b, Math.min(H * 0.44, line + b * 1.05 + posterHigh(design, D.text, S - 2 * b - Math.max(2, S * 0.016), design.frame.flag ? flagWidth(design.frame.flag, 1) : 0))) : b;
    if (isSplit(design)) {
      const [up, low] = halves(design), high = q => { const { room, big } = placeOf(q, b, D.text); return blockHigh(q, D.text, room, big, q.frame.flag ? flagWidth(q.frame.flag, 1) : 0); }, W = S - 2 * b, rise = shape === 'poster' && style === 'text' && design.frame.profile && design.route?.ele?.length > 8;
      o.head = Math.max(b, Math.min(H * 0.3, line + high(up))); const foot = isBlock(low) ? high(low) : posterHigh(low, D.text, W - Math.max(2, S * 0.016), 0), need = foot ? line + foot + (isBlock(low) ? 0 : b * 1.05) : b; o.caption = Math.max(b, Math.min(H * 0.42, rise ? Math.max(need + S * 0.14, H - W - o.head) : need));
    }
    o.outer = rect(-R, -H / 2, R, H / 2, r); o.inner = rect(-R + b, -H / 2 + o.caption, R - b, H / 2 - (o.head || b), Math.max(0, r - b * 0.6));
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
/**
 * Outline + map placement + the route in mm. F: what the printer of the frame can do.
 * Of several tiles it is the first one as if it were alone; only a run is fitted into the whole picture. layoutsOf() in tiles.js gives a layout for every tile.
 */
export function layout(design) {
  const o = outline(design), D = detailOf(design), full = unpackRoute(design.route), lines = trimEnds(full, design.trim), pts = (lines.length ? lines : full).flat(), several = stepsOf(design).length > 1;      // a run that is hidden as a whole still says where the map lies
  let center, scale; const turn = design.turn;
  if (design.area) { center = design.area.center; scale = o.innerW / design.area.width; }
  else if (pts.length) {
    const xs = pts.map(p => lonToX(p[0])), ys = pts.map(p => latToY(p[1])), mx = (Math.min(...xs) + Math.max(...xs)) / 2, my = (Math.min(...ys) + Math.max(...ys)) / 2, lat = yToLat(my), m = metresPerWorld(lat), c = Math.cos(-turn * Math.PI / 180), s = Math.sin(-turn * Math.PI / 180);
    const q = pts.map((_, i) => { const x = (xs[i] - mx) * m, y = -(ys[i] - my) * m; return [x * c - y * s, x * s + y * c]; });
    const least = Math.max(3.2, o.innerW * 0.045), f = several ? fitAll(q, design, o, least) : fit(q, o.inner, o.mid, least), k = Math.min(f.scale * design.zoom, o.innerW / 100), at = f.mid || o.mid;
    const [x, y] = f.center.map((v, i) => v + (o.mid[i] - at[i]) / k), u = x * c + y * s, v = -x * s + y * c; center = [lonIn(xToLon(mx + u / m)), yToLat(my - v / m)]; scale = several ? k * m / metresPerWorld(center[1]) : k;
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
