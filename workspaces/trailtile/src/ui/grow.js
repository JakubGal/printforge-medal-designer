// The first seconds of a map. Its plate stands there at once, slow dunes in the colours of the ground move on it, and the route draws itself.
// Then the land rises out of them from the middle, houses come up, and the names last. All of it is only for the eye: light and pictures always use the finished piece.
import * as T from '../../vendor/three.js';
import { layoutsOf, together } from '../core/tiles.js';
import { levels } from '../core/scene.js';
import { DUNES, PLACE, lightness } from './light.js';

const still = matchMedia('(prefers-reduced-motion: reduce)'), u = value => ({ value }), keep = v => Math.max(0, Math.min(1, v)), soft = f => f * f * (3 - 2 * f);
const LAND = 1300, DRAW = 1900, UP = 800, LONG = 45000;      // ms: how long the land rises, the route draws itself and a part comes up, and after how long the dunes come to rest although nothing arrived
/** What a new map needs to know of its layout, the same as the engine sends. */
export const brief = list => ({ ...together(list), levels: levels(list[0].lay), resin: list[0].lay.D.parts ? { glue: [] } : null });
export const geometry = (pos, nor, tri, more = {}) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('aNor', new T.BufferAttribute(new Int8Array(nor.map(v => Math.round(v * 127))), 4, true)); for (const k in more) g.setAttribute(k, new T.BufferAttribute(new Float32Array(more[k]), 1)); g.setIndex(tri); return g; };
/** Walls around an outline, from z0 up to z1. */
function walls(P, z0, z1, pos, nor, tri) { P.forEach((a, i) => { const b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [(b[1] - a[1]) / l, (a[0] - b[0]) / l, 0, 0], k = pos.length / 3; pos.push(...a, z0, ...b, z0, ...b, z1, ...a, z1); nor.push(...n, ...n, ...n, ...n); tri.push(k, k + 1, k + 2, k, k + 2, k + 3); }); }
/** A plain plate with this outline. */
export function plate(P, z) { const pos = [], nor = [], tri = []; for (const q of P) { pos.push(...q, z); nor.push(0, 0, 1, 0); } for (let i = 2; i < P.length; i++) tri.push(0, i - 1, i); walls(P, 0, z, pos, nor, tri); return geometry(pos, nor, tri); }
/** The surface inside the frame in rings around the middle, fine enough for dunes, with a wall at its edge. */
function field(P, mid, z0, z1) {
  const E = P.flatMap((a, i) => { const b = P[(i + 1) % P.length], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2.5)); return Array.from({ length: n }, (_, k) => [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); }), n = E.length, R = 36, pos = [...mid, z1], nor = [0, 0, 1, 0], tri = [];
  for (let r = 1; r <= R; r++) for (const p of E) { pos.push(mid[0] + (p[0] - mid[0]) * r / R, mid[1] + (p[1] - mid[1]) * r / R, z1); nor.push(0, 0, 1, 0); }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri.push(0, 1 + i, 1 + j); for (let r = 1; r < R; r++) { const a = 1 + (r - 1) * n, b = a + n; tri.push(a + i, b + i, b + j, a + i, b + j, a + j); } }
  walls(E, z0, z1, pos, nor, tri); return geometry(pos, nor, tri);
}
/** The part of a line inside a convex outline that is pulled in by d. */
function inside(line, P, d) {
  const out = []; let run = []; const L = P.map((a, i) => { const b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = -(b[1] - a[1]) / l, y = (b[0] - a[0]) / l; return [x, y, x * a[0] + y * a[1] + d]; }), end = () => { if (run.length > 1) out.push(run); run = []; };
  for (let i = 1; i < line.length; i++) { const a = line[i - 1], b = line[i]; let s = 0, e = 1; for (const [x, y, c] of L) { const p = x * a[0] + y * a[1] - c, q = x * b[0] + y * b[1] - c; if (p < 0 && q < 0) { s = 2; break; } if (p < 0) s = Math.max(s, p / (p - q)); else if (q < 0) e = Math.min(e, p / (p - q)); } if (s >= e) { end(); continue; } const at = f => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; if (!run.length || s > 0) { end(); run.push(at(s)); } run.push(at(e)); if (e < 1) end(); }
  end(); return out;
}
/** The same for several outlines side by side: the pieces in the order in which the line runs through them. */
function through(line, all, d) { const at = p => { let k = 0, m = 1e9; line.forEach((q, i) => { const e = Math.hypot(q[0] - p[0], q[1] - p[1]); if (e < m) { m = e; k = i; } }); return k; }; return all.length < 2 ? inside(line, all[0], d) : all.flatMap(P => inside(line, P, d)).map(l => [at(l[l.length >> 1]), l]).sort((a, b) => a[0] - b[0]).map(q => q[1]); }
/** Evenly spaced points along a line, so that it bends with the dunes. */
function even(l, step) { const out = [l[0]]; let rest = step; for (let i = 1; i < l.length; i++) { let [x, y] = l[i - 1]; const [X, Y] = l[i]; let d = Math.hypot(X - x, Y - y); while (d >= rest) { x += (X - x) * rest / d; y += (Y - y) * rest / d; d -= rest; rest = step; out.push([x, y]); } rest -= d; } const e = l[l.length - 1], q = out[out.length - 1]; if (Math.hypot(e[0] - q[0], e[1] - q[1]) > step * 0.3) out.push(e); return out; }
/** The route as a band with a top and two sides, w wide and h high. aLong: how far along the route a corner is, 0 to 1. */
function band(lines, w, h, z) {
  const pos = [], nor = [], tri = [], long = [], all = lines.reduce((s, l) => s + l.length, 0) || 1; let done = 0;
  for (const l of lines) {
    const n = l.length, k = pos.length / 3; l.forEach((p, i) => { const a = l[Math.max(0, i - 1)], b = l[Math.min(n - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = -(b[1] - a[1]) / d, y = (b[0] - a[0]) / d, f = (done + i) / all; for (const [s, up, m] of [[1, 1, 0], [-1, 1, 0], [1, 1, 1], [1, 0, 1], [-1, 1, 1], [-1, 0, 1]]) { pos.push(p[0] + x * s * w / 2, p[1] + y * s * w / 2, z + up * h); nor.push(m ? x * s : 0, m ? y * s : 0, m ? 0 : 1, 0); long.push(f); } });
    for (let i = 0; i < n - 1; i++) { const a = k + i * 6, b = a + 6; tri.push(a + 1, b + 1, b, a + 1, b, a, a + 2, b + 2, b + 3, a + 2, b + 3, a + 3, a + 5, b + 5, b + 4, a + 5, b + 4, a + 4); } done += n;
  } return geometry(pos, nor, tri, { aLong: long });
}
/** How far along the route every corner of its solid is, 0 to 1. */
export function along(pos, lines) {
  const P = lines.flat(), n = P.length, C = 4, cells = new Map(), key = (x, y) => (x + 4096) * 8192 + y + 4096, out = new Float32Array(pos.length / 3); P.forEach((p, i) => { const k = key(Math.floor(p[0] / C), Math.floor(p[1] / C)); (cells.get(k) || cells.set(k, []).get(k)).push(i); });
  for (let v = 0; v < out.length; v++) { const x = pos[v * 3], y = pos[v * 3 + 1], cx = Math.floor(x / C), cy = Math.floor(y / C); let best = 1e9, at = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const q of cells.get(key(cx + i, cy + j)) || []) { const d = Math.hypot(P[q][0] - x, P[q][1] - y); if (d < best - 0.3) { best = d; at = q; } } out[v] = at / (n || 1); } return out;
}

export class Growth {
  constructor(v) {
    this.v = v; this.parts = []; this.up = new Set(); const own = group => ({ uInkOf: u(new T.Color()), uInk2: u(new T.Color()), uGroup: u(group), uRole: u(0), uBuilt: u(0) });
    this.ground = v.light.set('dunes', PLACE, DUNES, own(1), {}, { WAVES: 1 }); this.line = v.light.set('band', PLACE, DUNES, own(2), {}, { WAVES: 2, ROUTE: 1 }); this.sets = [this.ground, this.line]; this.reset();
  }
  reset() { this.end(); this.up.clear(); this.key = ''; this.t0 = this.land = this.drawn = 0; this.lines = null; const U = this.v.U; U.uRise.value = 1; U.uDrawn.value = 2; }
  /** Shows the plate of a design that is not built yet, and says so: a frame that was there is gone. The same outline once more changes nothing; without a design the dunes come to rest. */
  wait(d) {
    const { v } = this, U = v.U; if (!d) { this.calm ||= performance.now(); return; } let list; try { list = layoutsOf(d); } catch { return; } const { lay } = list[0], L = brief(list), T = L.tiles || [L], key = JSON.stringify([L.outer, L.scale, L.center, d.style, d.route?.lines, d.routeWidth]); if (key === this.key) return; this.key = key; this.end();
    const F = L.levels.rim, bed = Math.max(L.levels.low - F, 0.6), S = Math.max(L.full[2] - L.full[0], L.full[3] - L.full[1]), high = Math.max(0.9, Math.min(3.4, S * 0.013)), z = (F || 0.01) + bed; this.style = d.style; this.calm = 0; v.setLayout(L);
    v.fill('frame', []); v.fill('back', F ? T.map(t => v.put(plate(t.outer, F), v.skin('frame', 'back'))) : []); U.uWaves.value.set(high, bed, z, 4.6);
    for (const t of T) this.parts.push(v.put(field(t.inner, [(t.box[0] + t.box[2]) / 2, (t.box[1] + t.box[3]) / 2], F, z), { ...this.ground, still: null })); this.lines = lay.route.flatMap(l => through(l, T.map(t => t.inner), L.tiles ? 0 : d.routeWidth * 0.5 || 0.8)).map(l => even(l, Math.max(0.8, S * 0.006))).filter(l => l.length > 1);
    if (this.lines.length) this.parts.push(v.put(band(this.lines, Math.max(1, d.routeWidth || 1.6), L.levels.route || 0.8, z), { ...this.line, still: null })); this.tint();
    for (const p of this.parts) v.scene.add(p); const now = performance.now(); this.t0 = now; U.uRise.value = 0; U.uDrawn.value = 0; this.drawn = now + 350; this.land = 0; if (still.matches) { U.uTime.value = 7; U.uDrawn.value = 2; this.drawn = 0; } v.shadow = true; v.draw(); return true;
  }
  /** The dunes are like plaster that is not painted yet, with a breath of the colours to come, and far enough from the colour of the route. pale: this colour, also for a field in a new outline that is still empty. */
  tint() {
    const c = this.v.colors; if (!c) return; const city = ['city', 'line'].includes(this.style), white = new T.Color('#ffffff'), a = new T.Color(0, 0, 0), l = city ? ['ground', 'ground', 'road', 'roof'] : ['low', 'mid', 'high', 'peak'], line = new T.Color(c.route || '#e63328'), q = new T.Color(); for (const r of l) a.add(q.set(c[r] || '#888888').multiplyScalar(1 / l.length));
    const own = a.clone(), far = lightness(line); a.lerp(white, 0.78); if (this.lines?.length && Math.abs(lightness(a) - far) < 30) { a.copy(own).lerp(white, 0.12); const L = lightness(a); if (Math.abs(L - far) < 34) a.multiplyScalar(((far - 34 + 16) / (L + 16)) ** 3); }
    (this.pale ||= new T.Color()).copy(a); this.ground.all.uInkOf.value.copy(a); this.ground.all.uInk2.value.copy(a).lerp(white, 0.25); this.line.all.uInkOf.value.copy(line); this.line.all.uInk2.value.copy(line);
  }
  get waiting() { return this.parts.length > 0 && !this.land; }
  /** Whether shapes move that throw a shadow. The slow dunes do not count. */
  get moving() { return !still.matches && (this.up.size > 0 || this.land > 0 && this.v.U.uRise.value < 1 || !!this.drawn); }
  /** The land is there, but not yet all the way up. */
  get rising() { return !still.matches && this.land > 0 && this.v.U.uRise.value < 1; }
  /** The land is there: it starts to rise. */
  rise() { const now = performance.now(), U = this.v.U; this.land = now; if (still.matches) { U.uRise.value = 1; U.uDrawn.value = 2; this.end(); return; } U.uRise.value = 0; if (!this.parts.length) { this.drawn = now + 500; U.uDrawn.value = 0; } this.v.draw(); }
  /** A part comes up out of the ground: after `wait` ms, counted from the moment when the land began to rise, or from now. as: another part, which it replaces while that is still on its way. */
  lift(o, { wait = 0, ms = UP, sink, from = this.land || performance.now(), as = null } = {}) {
    if (still.matches) return o; if (as) { for (const k of ['sink', 'came', 'born', 'ms', 'visible']) o[k] = as[k]; this.up.add(o); return o; } if (sink === undefined) { const b = o.geometry; if (!b.boundingBox) b.computeBoundingBox(); sink = b.boundingBox.max.z - b.boundingBox.min.z + 1; } o.sink = sink; o.came = 0; o.born = Math.max(performance.now(), from + wait); o.ms = ms; if (o.born > performance.now() + 30) o.visible = false; this.up.add(o); return o;
  }
  /** Parts that belong together, like walls and their roofs, come up as one. */
  raise(list, how) { let lo = 1e9, hi = -1e9; for (const { geometry: g } of list) { if (!g.boundingBox) g.computeBoundingBox(); lo = Math.min(lo, g.boundingBox.min.z); hi = Math.max(hi, g.boundingBox.max.z); } for (const o of list) this.lift(o, { ...how, sink: hi - lo + 1 }); }
  /** Moves everything on. True as long as something moves. */
  step(t) {
    const { v } = this, U = v.U; let on = false; if (this.waiting && !still.matches) { const f = this.calm ? keep((t - this.calm) / 2500) : keep((t - this.t0 - LONG) / 4000); if (f < 1) { this.time = (this.time || 0) + Math.min(50, t - (this.last || t)) / 1000 * (1 - soft(f)); U.uTime.value = this.time; on = true; } } this.last = t;
    if (this.drawn) { const f = keep((t - this.drawn) / DRAW); U.uDrawn.value = f >= 1 ? 2 : 0.5 * f + 0.5 * soft(f); if (f >= 1) this.drawn = 0; on = true; }
    if (this.land && U.uRise.value < 1) { const f = keep((t - this.land) / LAND); U.uRise.value = f; if (this.parts.length) { this.time += Math.min(50, t - (this.was || t)) / 1000; U.uTime.value = this.time; } on = true; if (f >= 1) this.end(); } this.was = t;
    for (const o of this.up) { const f = keep((t - o.born) / o.ms); if (t >= o.born && !o.visible) { o.visible = true; v.shadow = true; } o.came = f; if (f >= 1) { this.up.delete(o); o.sink = 0; } on = true; } return on;
  }
  /** Everything stands where it belongs at once. */
  finish() { const U = this.v.U; for (const o of this.up) { o.came = 1; o.sink = 0; o.visible = true; } if (this.up.size || U.uRise.value < 1 && this.land) this.v.shadow = true; this.up.clear(); if (this.land) { U.uRise.value = 1; this.end(); } if (this.drawn) { U.uDrawn.value = 2; this.drawn = 0; } }
  /** Takes the dunes away. */
  end() { for (const p of this.parts) { p.geometry.dispose(); this.v.scene.remove(p); } this.parts = []; }
}
