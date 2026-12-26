// What happens between two versions of a map. A new outline is there at once: the old map lies in it, at the right place and in the right size, until the new ground is made.
// What is replaced fades over. And a resin map and a map in colours never show half of each other: the old picture stays until the other one is complete.
import * as T from '../../vendor/three.js';
import { alike, inPicture, layoutsOf, lies, sameLand as same } from '../core/tiles.js';
import { brief, geometry, plate } from './grow.js';
import { target } from './light.js';

const MAP = ['land', 'route', 'city', 'names', 'resin'], SET = { land: 'setLand', route: 'setRoute', names: 'setNames', city: 'setCity', resin: 'setResin' }, FADE = 360, calm = matchMedia('(prefers-reduced-motion: reduce)');
const maps = L => (L.tiles || [L]).flatMap(t => t.inner).flat();
export { same };
/** The same plate: outline, frame and height. */
const outline = (a, b) => a.shape === b.shape && a.levels.rim === b.levels.rim && alike(a.full, b.full) && alike(maps(a), maps(b));
/** How a map made for layout a lies in layout b: turned and scaled by the complex number c + si (k: its size), then moved by x, y; h and z: the same for heights. Mountains grow with the piece, houses in their true proportions with the scale. */
function between(a, b, land) {
  const p = lies(a), q = lies(b), w = (a.box[2] - a.box[0]) / 3, m = [(a.box[0] + a.box[2]) / 2, (a.box[1] + a.box[3]) / 2], A = q.toMm(...p.toLonLat(...m)), B = q.toMm(...p.toLonLat(m[0] + w, m[1])), c = (B[0] - A[0]) / w, s = (B[1] - A[1]) / w, k = Math.hypot(c, s), W = a.box[2] - a.box[0], V = b.box[2] - b.box[0], real = land?.hi > land?.lo ? (land.hi - land.lo) * a.scale : 0, up = (nat, w) => Math.max(1, Math.min(8, w * 0.066 / nat)), h = land?.ex === 1 ? k : real && k < V / W && !land.town ? k * up(real * k, V) / up(real, W) : V / W;
  return { c, s, k, h, x: A[0] - c * m[0] + s * m[1], y: A[1] - s * m[0] - c * m[1], z: b.levels.low - a.levels.low * h };
}
export const forth = (m, [x, y, z = 0]) => [m.c * x - m.s * y + m.x, m.s * x + m.c * y + m.y, z * m.h + m.z];
export const back = (m, x, y) => { x -= m.x; y -= m.y; const q = m.k * m.k; return [(m.c * x + m.s * y) / q, (m.c * y - m.s * x) / q]; };
/** The height of a ground at a point of its own, -1 beside it. */
export function heightOn(G, x, y) { const u = (x - G.x0) / G.g, v = (y - G.y0) / G.g; if (!(u >= 0 && v >= 0 && u < G.nx - 1 && v < G.ny - 1)) return -1; const i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * G.nx + i; return (G.Z[o] * (1 - a) + G.Z[o + 1] * a) * (1 - b) + (G.Z[o + G.nx] * (1 - a) + G.Z[o + G.nx + 1] * a) * b; }
/** A map that did not move, although the outline is another one: there are more tiles now, or fewer. */
const rests = m => Math.abs(m.c - 1) + Math.abs(m.s) + Math.abs(m.h - 1) < 1e-3 && Math.hypot(m.x, m.y) < 0.05 && Math.abs(m.z) < 0.02;
/** How much of the new outline the old map can fill, 0 to 1; of several tiles the one that it fills best. */
function covered(a, b) {
  const m = between(a, b); return Math.max(...(b.tiles || [b]).map(t => { const [x0, y0, x1, y1] = t.box; let n = 0, on = 0; for (let j = 0; j < 12; j++) for (let i = 0; i < 12; i++) { const x = x0 + (x1 - x0) * (i + 0.5) / 12, y = y0 + (y1 - y0) * (j + 0.5) / 12; if (!inPicture({ inner: t.inner }, x, y)) continue; n++; if (inPicture(a, ...back(m, x, y))) on++; } return on / (n || 1); }));
}

export class Change {
  constructor(v) { this.v = v; this.reset(); }
  /** born: for which layout a part was made, moved: how it lies in the present one, kept: the last real frame and back, later: parts that wait for the rest of their map, past: tiles in the rough whose houses are still the old ones. */
  reset() { this.born = {}; this.moved = {}; this.kept = {}; this.later = null; this.past = new Set(); this.full = this.plain = this.open = false; const U = this.v.U; U.uLean.value.set(1, 0); U.uFence.value.x = 0; for (const k of MAP) this.lay(k, null); }

  // ---------------------------------------------------------------- a new outline
  /** A design that is not built yet. Somewhere else entirely the first seconds start anew: true, the old map is gone. */
  wait(d) {
    const { v } = this; let L; try { L = brief(layoutsOf(d)); } catch { return; } const b = this.born.land; if (b && !same(v.lay, L) && covered(b, L) < 0.12) { const { kept } = this; v.clear(); v.waiting(d); for (const k of ['frame', 'back']) if (kept[k] && outline(kept[k].lay, L)) v[k === 'frame' ? 'setFrame' : 'setBack'](kept[k].v); return true; } v.setLayout(L);
  }
  /** Before the layout changes: what still grows stands, and the old picture is kept to fade out. */
  begin() { const { v } = this; this.fade(); v.grow.finish(); if (v.later) { const c = v.later; v.later = null; for (const q of c) v.setCity(...q); } }
  lay(k, m) { const g = this.v.g[k]; if (m) this.moved[k] = m; else delete this.moved[k]; g.position.set(m?.x || 0, m?.y || 0, m?.z || 0); g.rotation.z = m ? Math.atan2(m.s, m.c) : 0; g.scale.set(m?.k || 1, m?.k || 1, m?.h || 1); }
  /** Puts what there is of the old map into the present outline. */
  arrange() {
    const { v } = this, L = v.lay, T = L.tiles || [L], rim = L.levels.rim, was = v.land && { ...v.land, town: v.town }; for (const k of MAP) { const b = this.born[k]; this.lay(k, b && v.g[k].children.length && !same(b, L) ? between(b, L, was) : null); }
    for (const it of v.items) { const g = v.nameGroups.get(it.id), m = this.moved.names; if (g) g.visible = !m || [[0, 0], [1, 0], [1, 1], [0, 1]].every(([i, j]) => { const [x, y] = forth(m, [it.x + it.w * i, it.y + it.h * j]); return inPicture(L, x, y); }); }
    // the letters lie on the back, so there is a plain one until its own is made
    const f = this.kept.frame, b = this.kept.back, fits = f && outline(f.lay, L), bare = () => v.fill('back', rim ? T.map(t => v.put(plate(t.outer, rim), v.skin('frame', 'back'))) : []); if (!fits) { v.texts = []; v.fill('frame', []); bare(); this.plain = true; } else if (this.plain) { this.plain = false; v.setFrame(f.v); if (b && outline(b.lay, L)) v.setBack(b.v); else bare(); }
    const m = this.moved.land, up = Math.max(rim + 0.12, L.levels.low - 0.6); this.wall?.geometry.dispose(); if (this.wall) v.g.land.remove(this.wall); this.wall = null; v.U.uLean.value.set(1, 0); if (!m || rests(m)) this.rename(L); this.beds(true); if (m && rests(m)) v.only([undefined, ...T.map(t => t.id || '0,0')]);
    if (m) { v.U.uLean.value.set(m.c, m.s).multiplyScalar(m.h / m.k / m.k); this.wall = this.curtain(m, up); if (this.wall) v.g.land.add(this.wall); }
    this.cut(); v.crown(); v.shadow = true; v.draw();
  }
  /** One piece that gets a neighbour is the first of several tiles from now on, or the other way round. Its houses, names and route stay. */
  rename(L) {
    const { v } = this, [old, now] = L.tiles ? [undefined, '0,0'] : ['0,0', undefined], all = v.crests || {}; for (const k of MAP) for (const o of v.g[k].children) if (o.userData.tile === old) o.userData.tile = now; for (const i of v.items) if (i.tile === old) i.tile = now;
    if (v.growing === (old ?? true)) v.growing = now ?? true; for (const k of ['city ', 'resin ']) if (all[k + (old ?? '')]) { all[k + (now ?? '')] = all[k + (old ?? '')]; delete all[k + (old ?? '')]; }
  }
  /** A plain field where no map is yet, and under an old one in a new outline. anew: the outlines are others than before. */
  beds(anew = false) {
    const { v } = this, L = v.lay, up = Math.max(L.levels.rim + 0.12, L.levels.low - 0.6), on = new Set(v.g.land.children.map(o => o.userData.tile)), has = new Set(anew ? [] : v.g.bed.children.map(o => o.userData.tile)); if (anew) v.fill('bed', []);
    for (const t of L.tiles || [L]) { const want = !!this.moved.land || !!L.tiles && !on.has(t.id); if (want !== has.has(t.id)) v.fill('bed', want ? [v.put(plate(t.inner, up), v.skin('bed', 'bed'))] : [], t.id); }
  }
  /** Where the new outline cuts the old ground it gets a wall in its own colours, so that nobody looks into it. */
  curtain(m, up) {
    const { v } = this, G = v.land.grid, own = this.born.land, low = (up - m.z) / m.h, pos = [], nor = [], tri = []; let was = null;
    const step = p => { const q = back(m, ...p), z = inPicture(own, ...q) ? heightOn(G, ...q) : -1, at = z > low ? [...q, z] : null; if (at && was) { const l = Math.hypot(at[0] - was[0], at[1] - was[1]) || 1, n = [(at[1] - was[1]) / l, (was[0] - at[0]) / l, 0, 0], k = pos.length / 3; pos.push(was[0], was[1], low, at[0], at[1], low, ...at, ...was); nor.push(...n, ...n, ...n, ...n); tri.push(k, k + 1, k + 2, k, k + 2, k + 3); } was = at; };
    for (const { inner: P } of v.lay.tiles || [v.lay]) { was = null; P.forEach((a, i) => { const b = P[(i + 1) % P.length], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.4)); for (let j = 0; j < n; j++) step([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]); }); step(P[0]); } return tri.length ? v.put(geometry(pos, nor, tri), v.skin('low', 'land', { land: 3 })) : null;
  }
  /** This part was made anew and stands where it belongs. True: whatever else there is of its kind lies somewhere else and has to go. */
  fresh(k) { if (!MAP.includes(k)) return false; const m = this.moved[k]; this.born[k] = this.v.lay; if (k === 'land') this.wall = null; if (!m) return false; this.lay(k, null); if (k === 'land') this.v.U.uLean.value.set(1, 0); this.cut(); return !rests(m); }
  /** The first tile of another picture is there: what stands above the places that are still empty must not stay, unless it is where it was. Letters sink into a rough ground, so they go until theirs is made. */
  part(rough) {
    const { v } = this, raw = new Set(rough?.map(q => q.id)); for (const k of ['route', 'city', 'names']) { const m = this.moved[k]; if (!m || rests(m)) continue; if (k === 'names') { v.items = []; v.nameGroups.clear(); } v.fill(k, []); }
    v.items = v.items.filter(i => { if (raw.has(i.tile)) v.nameGroups.get(i.id).visible = false; return !raw.has(i.tile); }); for (const t of raw) this.past.add(t);
  }
  /** Everything old, and raw houses, end at the outline of the piece. */
  cut() { const { v } = this; if (v.lay && (v.growing === true || this.past.size || Object.keys(this.moved).length)) v.fence(); else v.U.uFence.value.x = 0; }
  /** Old houses, the line and the names go up or down with the new ground, until their own are made. No name sinks into it: its letters stay above the highest spot below them. */
  stand(land, tile) {
    const { v } = this, G = land.grid, [x0, y0, x1, y1] = (v.lay.tiles?.find(t => t.id === tile) || v.lay).box, by = (x, y) => { const a = v.heightAt(x, y), b = heightOn(G, x, y); return a < 0 || b < 0 ? 0 : b - a; }; let most = 0; for (let j = 1; j < 24; j++) for (let i = 1; i < 24; i++) most = Math.max(most, Math.abs(by(x0 + (x1 - x0) * i / 24, y0 + (y1 - y0) * j / 24))); if (most < 0.04) return;
    const shift = (o, m, d) => { const P = o.geometry.attributes.position, A = P.array, h = m?.h || 1; for (let i = 0; i < A.length; i += 3) A[i + 2] += (d ?? (m ? by(m.c * A[i] - m.s * A[i + 1] + m.x, m.s * A[i] + m.c * A[i + 1] + m.y) : by(A[i], A[i + 1]))) / h; P.needsUpdate = true; o.geometry.boundingBox = o.geometry.boundingSphere = null; };
    for (const k of ['city', 'route']) for (const o of v.g[k].children) if (o.userData.tile === tile) shift(o, this.moved[k]); const m = this.moved.names; for (const it of v.items) { if (it.tile !== tile) continue; const at = (u, w) => { const p = [it.x + it.w * u, it.y + it.h * w]; return m ? forth(m, p) : p; }, low = it.low ?? it.z, foot = m ? low * m.h + m.z : low, over = f => { let t = -1; for (const w of [0.3, 0.5, 0.7]) for (let i = 0; i <= 10; i++) t = Math.max(t, f(...at(i / 10, w))); return t < 0 ? 0 : Math.max(0, t + 0.35 - foot); }, d = Math.max(by(...at(0.5, 0.5)), over((x, y) => heightOn(G, x, y)) - over((x, y) => v.heightAt(x, y))); if (!d) continue; for (const o of v.nameGroups.get(it.id)?.children || []) shift(o, m, d); const up = d / (m?.h || 1); it.z += up; it.low += up; }
  }

  // ---------------------------------------------------------------- one map instead of another
  /** Resin or colours: the new land must not stand there bare while the old picture is complete. True: this part waits. Of several tiles each one waits for its own parts, the names for all of them. */
  hold(k, q, tile = '') {
    const { v, later } = this; if (v.lent || this.open) return false; if (q?.all) { for (const { id } of q.all) for (const n in SET) later?.delete(n + ' ' + id); later?.delete('names '); return false; } const id = k + ' ' + tile, all = (k === 'names' ? later && [...later.keys()].some(s => s.startsWith('land')) : later?.has('land ' + tile)) || k === 'land' && this.full && !!v.land && (!!v.lay.resin || v.g.resin.visible); if (!all) { later?.delete(id); return false; }
    if (k === 'blocks') return true; (this.later ||= new Map()).set(id, [k, q, tile || undefined]); if (k === 'resin' ? q : k === 'city' && !v.lay.resin) this.flush(); return true;
  }
  /** Shows what has waited. */
  flush() { const q = this.later; if (!q) return; this.later = null; this.fade(); this.open = true; try { for (const k in SET) for (const [n, part, tile] of q.values()) if (n === k) this.v[SET[k]](part, tile); } finally { this.open = false; } }
  /** The engine has sent everything; later: all of the first tile, or all but the real models. */
  complete(later) { this.flush(); this.full = true; if (!later && this.past.size) { this.past.clear(); this.cut(); } }

  // ---------------------------------------------------------------- fading
  /** Keeps what is on the screen right now; it fades into whatever is drawn next. */
  fade() {
    const { v, veil } = this, { light, el: { width: w, height: h } } = v; if (v.lent || calm.matches || !v.size[0] || v.away || document.hidden || !v.shown || veil && (!veil.t0 || performance.now() - veil.t0 < FADE * 0.6)) return;
    let to = veil?.to; if (!to || to.width !== w || to.height !== h) { to?.dispose(); to = target(w, h, T.UnsignedByteType, { samples: v.few ? 0 : 4, depthBuffer: true, minFilter: T.LinearFilter, magFilter: T.LinearFilter }); } if ((light.still?.n || 0) >= light.goal[2] && !v.dirty) light.see(1, to); else light.quick(v.cam, to); v.r.setRenderTarget(null); this.veil = { to, t0: 0 }; v.draw();
  }
  /** Lays the old picture over the new one, weaker and weaker. */
  show() {
    const q = this.veil; if (!q) return; const { v } = this, now = performance.now(), f = (now - (q.t0 ||= now)) / FADE; if (f >= 1 || q.to.width !== v.el.width || q.to.height !== v.el.height) { q.to.dispose(); this.veil = null; return; }
    v.light.lay(q.to.texture, 1 - f * f * (3 - 2 * f)); v.dirty = true;
  }
  free() { this.veil?.to.dispose(); this.veil = null; }
}
