// The 3D view: the piece in soft daylight. The light itself is made in light.js, this file keeps the parts of the map, the camera and the pointer.
import * as T from '../../vendor/three.js';
import { ROLE_IDS } from '../core/design.js';
import { FILAMENTS } from '../core/palettes.js';
import { tx } from './lang.js';
import { peaks } from '../core/geo.js';
import { inPicture } from '../core/tiles.js';
import { Light, PLACE, SURFACE, lightness, settled, target, tone } from './light.js';
import { Easel, NOWALL } from './brush.js';
import { CREASE, soft } from './normals.js';
import { Growth, along } from './grow.js';
import { Steer } from './steer.js';
import { Small } from './small.js';
import { Hover } from './hover.js';
import { Change, back, forth, heightOn, same } from './change.js';

const still = matchMedia('(prefers-reduced-motion: reduce)'), MARK = ROLE_IDS.indexOf('mark') + 1, GROUPS = ['land', 'route', 'names', 'city', 'frame', 'back', 'resin', 'bed'], ENDS = ['land', 'side', 'route', 'city', 'resin'], OPEN = ['side', 'city', 'resin'], HANDY = ['land', 'route', 'city', 'resin'], SIDE = GROUPS.length + 1, KINDS = { silk: 1, wood: 2, marble: 3 }, MADE = new Map(FILAMENTS.map(f => [f[1], f[2]])), NEW = ['land', 'names', 'city', 'frame'], PLASTER = Object.fromEntries(ROLE_IDS.map(r => [r, '#ebe5da'])), mix = (a, b, f) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - f) + parseInt(b.slice(i, i + 2), 16) * f).toString(16).padStart(2, '0')).join(''), RIM = { frame: 0.4, names: 0.22, route: 0.28, city: 0.1, resin: 0.1, side: 0.25, bed: 0 }, u = value => ({ value }), ease = f => f * f * (3 - 2 * f);
const few = () => (navigator.deviceMemory || 8) <= 4 || /Android|iPhone|iPad/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));
/** crease: from which angle on an edge stays sharp; null: the ground, which gets its light from the map of heights. */
const geometry = (m, crease) => { const s = crease === null ? m : soft(m, crease), g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(s.pos, 3)); if (s.nor) g.setAttribute('aNor', new T.BufferAttribute(s.nor, 4, true)); g.setIndex(new T.BufferAttribute(s.tri, 1)); return g; };
/** How the ground leans, as a picture: smooth between the points of the map of heights, so that no triangle shows. */
function slopes({ nx, ny, g, Z }) {
  const out = new Uint16Array(nx * ny * 2), F = new Float32Array(1), I = new Uint32Array(F.buffer), half = v => { F[0] = v; const x = I[0], e = (x >> 23 & 255) - 112; return (x >> 16 & 32768) | (e <= 0 ? 0 : e > 30 ? 31743 : e << 10 | x >> 13 & 1023); }, at = (i, j) => Z[Math.max(0, Math.min(ny - 1, j)) * nx + Math.max(0, Math.min(nx - 1, i))];
  for (let j = 0, o = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = at(i - 1, j - 1), b = at(i, j - 1), c = at(i + 1, j - 1), d = at(i - 1, j), e = at(i + 1, j), f = at(i - 1, j + 1), h = at(i, j + 1), k = at(i + 1, j + 1); out[o++] = half((c + 2 * e + k - a - 2 * d - f) / 8 / g); out[o++] = half((f + 2 * h + k - a - 2 * b - c) / 8 / g); }
  const t = new T.DataTexture(out, nx, ny, 1030, 1016); t.minFilter = t.magFilter = T.LinearFilter; t.unpackAlignment = 2; t.needsUpdate = true; return t;
}

/** Tells the graphics card how far this part has come up. */
function rising(r, scene, cam, geo, mat) { const { uGrow: g, uSink: s } = mat.uniforms, a = this.came ?? 1, b = this.sink || 0; if (g && (g.value !== a || s.value !== b)) { g.value = a; s.value = b; mat.uniformsNeedUpdate = true; } }

export class Viewer {
  constructor(box, on = {}) {
    this.box = box; this.on = on; this.few = on.few ?? few(); const r = this.r = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: false }); r.autoClear = false; r.outputColorSpace = 'srgb-linear'; r.toneMapping = T.NoToneMapping; box.append(r.domElement);      // the programs write the colours of a screen themselves; so the same ones serve the screen and all other pictures
    const el = this.el = r.domElement; el.tabIndex = 0; el.setAttribute('role', 'img'); el.setAttribute('aria-label', tx('3D view of your map. Drag to turn it, pinch or scroll to zoom.'));
    this.scene = new T.Scene(); const cam = this.cam = new T.PerspectiveCamera(26, 1, 5, 6000); cam.up.set(0, 0, 1); cam.position.set(-120, -420, 420); this.light = new Light(r, this.scene, { few: this.few }); this.U = this.light.U; this.pace = 1; this.beat = 17; this.stills = this.light.goal[2]; this.shift = [0, 0];
    const c = this.ctl = new T.OrbitControls(cam, el); c.enableDamping = true; c.dampingFactor = 0.09; c.maxPolarAngle = 1.5; c.zoomToCursor = true; c.addEventListener('change', () => this.draw());
    c.addEventListener('start', () => { this.spin = false; this.tapped = true; this.hold(); this.on.touch?.(); });
    this.g = {}; for (const k of GROUPS) this.scene.add(this.g[k] = new T.Group()); this.apart = 0; this.first = new Set(NEW); this.young = new Set(); this.fences = [0, 1].map(() => ({ uFence: u(new T.Vector4(0, 100, 0, 0)), uFences: u(Array.from({ length: 8 }, () => new T.Vector3())) }));
    this.skins = new Map(); this.nameGroups = new Map(); this.items = []; this.texts = []; this.lay = null; this.spin = false; this.dirty = true; this.size = [0, 0]; this.grow = new Growth(this); this.steer = new Steer(this); this.small = new Small(this); this.hover = new Hover(this); this.change = new Change(this); this.shapes = 0;
    new ResizeObserver(() => this.resize()).observe(box); this.resize(); this.pointer(); setTimeout(() => this.light.warm([this.skin('frame', 'frame'), this.skin('low', 'land', { land: 1 }), this.skin('water', 'land', { land: 2 }), this.skin('low', 'land', { land: 3 }), this.skin('route', 'route'), this.skin('roof', 'city', { built: true }), ...this.grow.sets]), 60); setTimeout(() => this.small.warm(), 900); const loop = t => { requestAnimationFrame(loop); this.tick(t); }; requestAnimationFrame(loop);
    el.addEventListener('webglcontextlost', e => { e.preventDefault(); on.lost?.(true); }); el.addEventListener('webglcontextrestored', () => { this.shadow = true; this.draw(); on.lost?.(false); });
  }
  resize() { const w = this.box.clientWidth, h = this.box.clientHeight; if (!w || !h) { this.size = [0, 0]; return; } this.r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); this.r.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); if (w !== this.size[0] || h !== this.size[1]) this.brisk(); this.size = [w, h]; this.tapped = false; this.slide(); if (this.lay && !this.moved) { const up = this.raised; if (this.anim?.first) this.enter(this.anim.t0); else this.view(up ? 'top' : 'start', 0); this.raised = up; } this.draw(); }
  /** Where buttons and panels lie over the picture, the lens is moved, not the camera: the piece stands in the free part and still turns around its own middle. */
  slide(to = this.centre()) { const { cam, size: [w, h] } = this, [x, y] = this.shift = to; if (!w) return; if (x || y) cam.setViewOffset(w, h, x, y, w, h); else cam.clearViewOffset(); }
  centre() { const m = this.margin = this.on.margin?.(...this.size); return m ? [(m.r - m.l) / 2, (m.b - m.t) / 2] : [0, 0]; }
  /** Is there more room because a hint went away, the piece grows into it, as long as nobody has touched it. */
  fit(t) { if (t - (this.looked || 0) < 500) return; this.looked = t; if (this.moved || this.tapped || this.anim || this.spin || this.raised || this.below || this.away || !this.shown || !this.lay || !this.size[0]) return; const a = this.margin, m = this.on.margin?.(...this.size); if (a && m && m.t + m.b < a.t + a.b - 8) this.view('start', 1100); }
  /** `moved`: the person turned the piece. `raised`: the page looks from above for a moment, to show a text that the ground hides. */
  get moved() { return this.byHand; } set moved(v) { this.byHand = v; this.raised = false; }
  draw() { this.dirty = true; }
  /** The hand wins over a moving camera (only the turn to the back runs to its end). */
  hold() { if (this.anim && !this.anim.end) this.anim = null; }
  /** t: when the browser began this picture. After a wait that can be before a movement was started, so no movement may count backwards. */
  tick(t) {
    const gap = t - (this.t || t), dt = Math.min(0.05, gap / 1000), light = this.light; this.t = t; this.work(gap);
    if (this.anim) { const a = this.anim, f = Math.max(0, Math.min(1, (t - a.t0) / a.ms)), e = 1 - (1 - (a.soft ? 0.55 * ease(f) + 0.45 * f : f)) ** (a.soft ? 2.4 : 3); a.step(e); this.dirty = true; if (f >= 1) { this.anim = null; a.end?.(); } }
    if (this.dye) this.soak(t); if (this.grow.step(t)) this.dirty = true; if (this.later) { const l = this.later; this.later = null; for (const q of l) this.setCity(...q); } const moving = this.grow.moving; if (moving) { this.shadow = false; this.beats = (this.beats || 0) + 1; if (this.pace > 2 || !this.moves || this.beats % 3 === 0) light.cast(); } else if (this.moves) this.shadow = true; this.moves = moving;      // light and shadow follow what grows, a little less often on slow computers
    if (this.lift) { const f = Math.max(0, Math.min(1, (t - this.lift.t0) / this.lift.ms)); this.spread(this.lift.from + (this.lift.to - this.lift.from) * f * f * (3 - 2 * f)); if (f >= 1) this.lift = null; }
    if (this.spin && !this.drag) { const p = this.cam.position.clone().sub(this.ctl.target); p.applyAxisAngle(this.cam.up, dt * 0.11); this.cam.position.copy(p.add(this.ctl.target)); this.dirty = true; }
    if (this.flash) { const f = Math.max(0, Math.min(1, (t - this.flash) / 1000)); this.U.uSpotLit.value = this.warm + 0.6 * (1 - f) ** 2; this.dirty = true; if (f >= 1) this.flash = 0; }
    this.fit(t); this.steer.before(dt); this.ctl.update(); this.steer.after(dt); if (!document.hidden) this.small.step(); if (document.hidden || this.away || !this.size[0]) return;      // away: a page over the whole screen hides the view
    if (this.easel?.job && t - (this.stroke || 0) > 60 && !this.grow.moving) { this.stroke = t; this.easel.next(); if (this.easel.sheet?.walls !== this.walls) this.wear(this.easel.sheet); light.stop(); this.dirty = true; }
    if (this.shadow) { this.shadow = false; light.change(); this.dirty = true; } if (light.stale && t - (this.made || 0) < (this.growing ? 180 : 0)) light.stale = false, this.shadow = true;      // blocks of a city arrive quickly one after the other
    if (light.stale) this.made = t; const [w, h] = [this.el.width, this.el.height], S = light.still, all = light.goal[2];
    if (this.dirty) { this.dirty = false; this.since = t; light.stop(); if (this.lit) this.aim(); this.glance(); this.plain = light.gathered && !moving && !this.lift && !this.growing && !this.change.veil; this.hover.step(t); this.hover.draw(); this.change.show(); this.on.drawn?.(); this.steer.tell(); this.busy = moving; if (!light.gathered && !this.lift && !moving) { for (let i = 0; i < this.pace && !light.gathered; i++) light.more(); this.busy = true; } return; }
    if (!light.gathered) { for (let i = 0; i < Math.round(this.pace * 2) && !light.gathered; i++) light.more(); light.stop(); this.glance(); this.hover.step(t); this.hover.draw(); this.busy = true; return; }      // the light gets softer while nothing moves
    const lit = this.hover.step(t), done = (S?.n || 0) >= all; if (!light.rich || this.grow.waiting || t - this.since < 100 || done) { if (lit) { if (done) { light.clear(null); light.see(1); } else this.glance(); this.hover.draw(); } return; } const n = Math.max(1, Math.round(this.pace)); const lens = this.focus(this.cam); for (let i = 0; i < n && (light.still?.n || 0) < all; i++) light.rest(this.cam, w, h, undefined, lens);
    const f = ease(Math.max(0, Math.min(1, (light.still.n - all / 12) / (all / 4)))); if (f < 1) this.glance(); else light.clear(null); light.see(f); this.hover.draw(); this.busy = true;      // the finished picture appears without a jump
  }
  /** How much can be done between two pictures of the screen, so that the page stays quick on slow computers too. */
  work(gap) { if (this.plain) { this.plain = false; this.pulse(gap); } if (!this.busy) return; this.busy = false; if (gap > 4 && gap < 60) this.beat = Math.min(this.beat * 1.002, Math.max(6, gap)); this.pace = gap < this.beat * 1.35 ? Math.min(this.few ? 2 : 4, this.pace + 0.12) : gap > this.beat * 1.8 ? Math.max(1, this.pace * 0.7) : this.pace; }
  /** The picture while something moves. */
  glance() {
    const { light, sharp: k, el } = this; if (k === 1) { light.quick(this.cam); return; } const w = Math.round(el.width * k), h = Math.round(el.height * k); let to = this.low; if (to?.width !== w || to.height !== h) { to?.dispose(); to = this.low = target(w, h, T.UnsignedByteType, { samples: 4, depthBuffer: true, minFilter: T.LinearFilter, magFilter: T.LinearFilter }); } light.quick(this.cam, to); light.lay(to.texture);
  }
  /** Turning the piece has to be quick. Where it is not, the picture gets fewer points while it moves, and the still after it, which has them all, is made of fewer pictures. If that does not help, something else is slow, and the picture stays as sharp as it was. */
  pulse(gap) {
    const q = this.speed; if (gap > 400 || q.all.push(gap) < 14) return; const mid = q.all.sort((a, b) => a - b)[7]; q.all = []; if (q.was) { const helps = mid < q.was * 0.87; q.was = 0; if (!helps) { q.done = true; this.points(q.from); return; } }
    q.slow = mid > 30 ? q.slow + 1 : 0; if (q.slow > 1 && this.sharp > 0.5 && !q.done) { q.slow = 0; q.from = this.sharp; q.was = mid; q.calm = 0; this.points(this.sharp * 0.7); } else if (this.sharp < 1 && mid < 20 && ++q.calm >= q.wait) { q.wait *= 2; this.points(1); }      // perhaps the computer was only busy with something else: it is tried again, more and more rarely
  }
  points(k) { this.sharp = k; this.light.goal[2] = k < 1 ? Math.min(48, this.stills) : this.stills; }
  brisk() { this.speed = { all: [], was: 0, slow: 0, calm: 0, wait: 8, done: false }; this.points(1); this.low?.dispose(); this.low = null; }
  /** The plastic of one part. shade: below 1 for the floor of cut-in letters: darker, or lighter on dark plastic, so they can be read. cast: 'ground', 'houses', 'trees', 'letters' or 'stand' of a resin map. */
  skin(role, group, { shade = 1, hole = false, built = false, land = 0, cast = '', raw = 0 } = {}) {
    const k = [role, group, shade, built, land, cast, land && !!this.facets, raw].join(' '); if (this.skins.has(k)) return this.skins.get(k); const id = ROLE_IDS.indexOf(role) + 1, water = land === 2;
    const s = this.light.set(k, PLACE, SURFACE, { uInkOf: u(new T.Color()), uRole: u(id), uBuilt: u(built ? 128 : 0), uGroup: u(GROUPS.indexOf(group) + 1 || SIDE), uSpotFor: u(id === MARK || cast === 'stand' ? 2 : land || built || cast === 'ground' ? 1 : 0), uRough: u(water ? 0.3 : cast ? 0.42 : 0.5), uGloss: u(water ? 1.5 : 1), uRim: u(land === 3 ? 0.15 : land ? 0 : RIM[group === 'frame' || group === 'back' ? role : group] ?? 0.26), uHold: u(['frame', 'back', 'resin'].includes(group) ? 1 : 0), ...(raw ? this.fences[raw - 1] : {}) }, OPEN.includes(group) ? { side: 2 } : {}, { LAND: land, CUT: ENDS.includes(group) ? 1 : 0, SLOPES: land && land < 3 && !this.facets ? 1 : 0, ROUTE: group === 'route' ? 1 : 0, HAND: this.hand && HANDY.includes(group) ? 1 : 0 });
    s.handy = HANDY.includes(group); s.role = role; s.shade = shade; s.hole = hole; this.skins.set(k, s); this.tint(s); return s;
  }
  tint(s) { const c = s.all.uInkOf.value.set(this.colors?.[s.role] || '#888888'); if (s.role === 'bed') { if (this.grow.pale) c.copy(this.grow.pale); return; } if (s.shade !== 1) { if (!s.hole && c.r + c.g + c.b < 0.42) c.lerp(new T.Color('#ffffff'), (1 - s.shade) * 0.55); else c.multiplyScalar(s.shade * s.shade); } }
  put(geo, sets) { const o = new T.Mesh(geo, sets.quick); o.sets = sets; o.onBeforeRender = rising; return o; }
  /** Of a picture of several tiles only the parts of one of them are replaced, and what still lies there from another picture. */
  fill(k, meshes, tile) { const g = this.g[k], old = !this.lent && this.change?.fresh(k); for (const c of [...g.children]) if (old || tile === undefined || c.userData.tile === undefined || c.userData.tile === tile) this.toss(g, c); for (const m of meshes) { m.userData.tile = tile; g.add(m); } if (!this.lent) { this.shapes++; this.hover?.off(); } this.shadow = true; this.draw(); }
  toss(g, c) { c.traverse(o => { o.geometry?.dispose(); this.grow.up.delete(o); }); g.remove(c); }
  /** Only these tiles stay. */
  only(ids) { let n = 0; for (const k of ['land', 'route', 'city', 'resin']) for (const c of [...this.g[k].children]) if (!ids.includes(c.userData.tile)) { this.toss(this.g[k], c); n++; } if (!n) return; this.later = this.later?.filter(q => ids.includes(q[1])); for (const k in this.crests || {}) if (!ids.includes(k.split(' ')[1] || undefined)) delete this.crests[k]; if (!this.lent) { this.shapes++; this.hover?.off(); } this.shadow = true; this.draw(); }
  mesh(m, role, group, built = role === 'mark', raw = 0) { return this.put(geometry(m, group === 'city' ? role === 'green' ? CREASE.trees : CREASE.houses : CREASE.plain), this.skin(role, group, { shade: m.shade, hole: m.hole, built, raw, cast: role === 'resin' ? built ? 'stand' : 'letters' : '' })); }

  /** Something to look at while a map is made: its plate, slow dunes in its colours, and the route that draws itself. The map then grows out of it. A map that is there already takes on the new outline at once, see change.js. waiting(null): nothing comes any more, the dunes come to rest. True: what was there is gone, so all of it has to be sent again. */
  waiting(d) { if (d && this.land) return this.change.wait(d); if (!d) this.change.flush(); const was = this.lay, gone = this.grow.wait(d); if (d && !was && this.lay && !still.matches) this.enter(); return gone; }
  /** Somebody has just chosen a place, and its style and colours are still being found out. Its plate is there at once, in plaster; clear() leaves it alone, and with the first real colours it goes on like any other. */
  bare(d) { if (this.land || this.grow.waiting) return; this.plaster = true; this.setColors(PLASTER); this.waiting(d); }
  /** The engine has sent every part of the map. */
  complete(later) { this.change.complete(later); }
  /** The piece comes a little closer while it appears. */
  enter(t0 = performance.now()) { const { goal, pos } = this.place('start'), far = pos.clone().sub(goal).applyAxisAngle(this.cam.up, -0.22).multiplyScalar(1.16).add(goal); this.ctl.target.copy(goal); this.cam.position.copy(far); this.anim = { first: true, t0, ms: 1700, step: e => { this.cam.position.lerpVectors(far, pos, e); } }; }
  /** Another map is coming: the old one leaves at once, so nobody takes it for the new one. */
  clear() { if (this.plaster) return; this.grow.reset(); this.first = new Set(NEW); this.young.clear(); this.later = this.crests = null; this.tops = []; this.tall = 0; this.growing = false; for (const k in this.g) this.fill(k, []); this.change.reset(); this.nameGroups.clear(); this.items = []; this.lay = this.land = null; this.key = ''; this.shown = this.moved = false; this.apart = 0; this.anim = this.lift = null; this.whole(false); this.spotlight(null); }
  setLayout(v) {
    const was = this.lay, key = JSON.stringify([v.shape, v.full.map(Math.round)]), other = !!this.land && !this.lent && !same(was, v); if (other) this.change.begin(); this.lay = v; this.U.uFloor.value = v.levels.rim || 0.01; this.U.uPlate.value = v.levels.rim || 2.5; if (other) this.change.arrange(); if (this.key !== key) { this.key = key; this.moved = false; this.view('start', was ? 500 : 0); } this.reach();
  }
  /** How large the piece is and how high it goes, for the light. */
  reach() { if (!this.lay) return; let top = Math.max(this.lay.levels.rim || 0, this.land?.top || 0, 8) + 3; const old = !this.lent && this.change.moved; if (old?.land) top = Math.max(this.lay.levels.rim || 0, this.land.top * old.land.h + old.land.z, 8) + 3; for (const k of ['city', 'names', 'route', 'resin']) { const g = this.g[k]; g.traverse(o => { if (!o.geometry) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); top = Math.max(top, (o.geometry.boundingBox.max.z + o.position.z + (o.parent === g ? 0 : o.parent.position.z)) * g.scale.z + g.position.z); }); } if (this.light.high !== top + 1 || this.sized !== this.lay) { this.sized = this.lay; this.light.size(this.lay.full, top + 1); } this.shadow = true; }
  /** A resin map is first shown as its bare ground, then as what comes out of the printer: true once that is there. */
  whole(on) {
    const cast = new Set(on ? this.g.resin.children.map(o => o.userData.tile) : []); on = cast.size >= (cast.has(undefined) ? 1 : this.lay?.tiles?.length || 1); for (const k of ['land', 'route', 'city']) { this.g[k].visible = !on; for (const o of this.g[k].children) if (o.userData.tile !== undefined) o.visible = !cast.has(o.userData.tile); }
    on = this.g.resin.visible = cast.size > 0; const base = this.g.back.children[0]; if (base) base.visible = !on || !!this.lay?.levels.rim; this.spread(on ? this.apart : 0);      // without a frame, the map brings its own back
  }
  setResin(v, tile) {
    if (this.change.hold('resin', v, tile)) return; if (v) this.change.fade(); const list = []; if (v) {
      for (const m of v.body) list.push(this.put(geometry(m, CREASE[m.kind] || CREASE.plain), this.skin('resin', 'resin', { cast: m.kind, built: m.kind === 'houses' })));
      const own = new T.Group(); own.userData.up = 13; for (const p of v.parts) own.add(this.mesh(p, p.role, 'resin')); list.push(own);
    } this.fill('resin', list, tile); this.whole(!!v || tile !== undefined); this.reach(); this.room(v?.body.filter(m => m.kind === 'houses'), 'resin', tile);
  }
  /** Takes a resin map apart, or puts it together again: the map comes out of its frame, and the coloured parts out of the map. */
  open(on = this.apart < 0.5, ms = 900) { if (still.matches) ms = 1; this.lift = { t0: performance.now(), ms, from: this.apart, to: on ? 1 : 0 }; if (!this.moved) { const now = this.apart; this.apart = on ? 1 : 0; this.view('start', ms); this.apart = now; } this.draw(); return on; }
  spread(v) {
    if (this.g.resin.visible) this.apart = v; const base = this.lay?.levels.rim ? 11 : 0; for (const o of this.g.resin.children) o.position.z = v * (base + (o.userData.up || 0)); for (const o of this.nameGroups.values()) o.position.z = v * (base + (o.userData.up || 0)); this.shadow = true; this.draw();
  }
  /** The land was a town, or it was not: then its houses do not belong there any more. */
  get town() { const s = this.land?.share; return !!s && !s.low && !s.mid; }
  /** Of several tiles v.paint and v.grid are one picture of all that are there, v.with. v.all: a first look at these tiles, painted and with rough heights, before each of them is made. */
  setLand(v, tile) {
    if (this.change.hold('land', v, tile)) return; const own = v.all || [{ ...v, id: tile }], many = !!v.all || tile !== undefined, old = !this.lent && this.land, town = this.town, has = new Set(this.g.land.children.map(o => o.userData.tile)), raw = this.growing; if (old && this.paint && !same(this.paint.lay, this.lay)) this.strip(); if (old) { if (!this.grow.rising) this.change.fade(); for (const q of own) this.change.stand(v, q.id); }      // while it still rises, nobody sees that another one goes on
    if (many) { this.only(v.with); this.change.part(v.all); for (const { id } of own) { this.fill('resin', [], id); if (!has.has(id) || v.all && !this.housesOf(id).length) this.young.add(id); } } else this.whole(false); this.land = v;
    if (old && (town !== this.town || raw && !many)) { this.growing = false; this.later = null; this.first.add('city'); this.fill('city', []); this.room([]); } else if (many && own.some(q => q.id === raw)) { this.growing = false; this.fill('city', [], raw); }      // houses of a map that nobody waits for any more
    const { paint } = v, U = this.U, G = v.grid;
    U.uPaint.value?.dispose(); const p = U.uPaint.value = new T.DataTexture(paint.edges, paint.W, paint.H, 1030, T.UnsignedByteType); p.unpackAlignment = 1; p.minFilter = p.magFilter = T.NearestFilter; p.needsUpdate = true; U.uMap.value.set(paint.x0, paint.y0, paint.px, 0); U.uSize.value = new T.Vector2(paint.W, paint.H); U.uDrop.value = v.waterDrop; this.printInk();
    U.uSlope.value?.dispose(); U.uSlope.value = slopes(G); U.uSlopeAt.value.set(G.x0 - G.g / 2, G.y0 - G.g / 2, 1 / (G.nx * G.g), 1 / (G.ny * G.g));
    for (const { id, tin, banks, walls } of own) {
      const pos = new Float32Array(tin.n * 3), m = { pos, tri: tin.tri }; for (let i = 0; i < tin.n; i++) { pos[i * 3] = tin.x[i]; pos[i * 3 + 1] = tin.y[i]; pos[i * 3 + 2] = tin.z[i]; }
      const geo = geometry(m, this.facets ? CREASE.facets : null), list = [this.put(geo, this.skin('low', 'land', { land: 1 }))]; if (banks || v.all) list.push(this.put(geo, this.skin('water', 'land', { land: 2 }))); if (banks) list.push(this.put(geometry(banks, CREASE.plain), this.skin('low', 'land', { land: 3 })));
      for (const m of walls) list.push(this.mesh(m, m.role, 'side')); this.fill('land', list, id); if (many && !has.has(id) && this.shown) for (const o of list) this.grow.lift(o, { from: performance.now() });
    }
    if (!this.lent) this.change.beds(); if (many) this.whole(true); this.reach();
    if (!this.shown) { if (!this.moved && this.lay && !this.lent) this.view('start', this.spin ? 0 : 1300); this.shown = true; if (this.first.delete('land')) this.grow.rise(); }
  }
  setRoute(m, tile) { if (this.change.hold('route', m, tile)) return; const o = m && this.mesh(m, 'route', 'route'), { lines, drawn } = this.grow; if (o && drawn && lines?.length && !this.lent) o.geometry.setAttribute('aLong', new T.BufferAttribute(along(o.geometry.attributes.position.array, lines), 1)); this.fill('route', o ? [o] : [], tile); const land = o && this.g.land.children.find(q => q.userData.tile === tile && this.grow.up.has(q)); if (land) this.grow.lift(o, { from: land.born, sink: land.sink }); }
  /** Houses of this tile that are there, or of the only piece. */
  housesOf(tile) { return this.g.city.children.filter(o => o.userData.tile === tile); }
  setCity(v, tile) {
    if (this.change.hold('city', v, tile)) return; const own = tile ?? true, here = this.growing === own, coming = () => tile === undefined ? this.grow.up.size : this.housesOf(tile).some(o => this.grow.up.has(o)); this.later = this.later?.filter(q => q[1] !== tile); if (v && here && coming()) { (this.later ||= []).push([v, tile]); return; }      // the blocks that are still coming up do so to the end
    const up = v && !here && (this.first.has('city') || this.young.has(tile)), wait = this.first.has('city') ? 500 : 250, was = !here && this.housesOf(tile).find(o => this.grow.up.has(o)); if (v || this.growing) this.first.delete('city'); if (!here && !was && this.housesOf(tile).length) this.change.fade(); this.fill('city', v ? v.meshes.map(m => this.mesh(m, m.role, 'city', true)) : [], tile);
    if (up) this.grow.raise(this.housesOf(tile), { wait, ms: 900 }); else if (was) for (const o of this.housesOf(tile)) this.grow.lift(o, { as: was }); if (here) this.growing = false; this.young.delete(tile); if (!this.lent) { this.change.past.delete(tile); this.change.cut(); } this.reach(); this.room(v?.meshes, 'city', tile);
  }
  /** Steps back when towers would stand out of the picture, unless somebody already turned the piece. */
  room(meshes = [], of = 'city', tile = '') { const was = this.tall || 0, box = this.lay?.tiles?.find(t => t.id === tile)?.full || this.lay?.full; (this.crests ||= {})[of + ' ' + tile] = this.lay && meshes.length ? peaks(meshes, box, (this.lay.levels.rim || 5) + 8) : []; this.crown(); if (Math.abs(this.tall - was) > 5 && this.shown && !this.moved && !this.raised && !this.below && !this.spin) this.view('start', 600); }
  /** The highest points of the houses, where they stand right now. */
  crown() { const all = this.crests || {}, get = k => Object.keys(all).filter(q => q.startsWith(k)).flatMap(q => all[q]), k = get('resin').length ? 'resin' : 'city', m = !this.lent && this.change.moved[k]; this.tops = get(k).map(p => m ? forth(m, p) : p).filter(p => !m || inPicture(this.lay, p[0], p[1])); this.tall = Math.max(0, ...this.tops.map(p => p[2])); }
  /** The sides of the piece, for houses that are not cut there yet and for an old map in a new outline. P: only this outline, U: where to write it. Several tiles have the same kind of sides, and uYards says how far out each of them is. */
  fence(P = null, U = this.U) {
    const T = P ? null : this.lay.tiles, Q = P || (T ? T[0] : this.lay).inner, X = Q.map(p => p[0]), Y = Q.map(p => p[1]), S = Math.max(Math.max(...X) - Math.min(...X), Math.max(...Y) - Math.min(...Y)), { x, y } = this.U.uPlace.value, L = Q.map((a, i) => { const b = Q[(i + 1) % Q.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [(b[1] - a[1]) / l, (a[0] - b[0]) / l]; return [...n, n[0] * a[0] + n[1] * a[1], l]; }).filter(q => q[3] > S * 0.12).slice(0, 8);
    L.forEach((q, i) => U.uFences.value[i].set(q[0], q[1], q[2])); T?.forEach((t, k) => { for (const h of [0, 1]) U.uYards.value[k * 2 + h].set(...[0, 1, 2].map(i => L[h * 3 + i]).map(q => q ? Math.max(...t.inner.map(p => p[0] * q[0] + p[1] * q[1])) : 1e4)); });
    U.uFence.value.set(1, T ? 0 : Math.min(...Q.map(p => Math.hypot(p[0] - x, p[1] - y))), L.length > 2 ? L.length : 0, T ? T.length : 0);
  }
  /** Some more blocks of a city that is still being built. Houses that stand there already stay until all of the new ones can take their place. */
  addCity(meshes, tile) {
    const own = tile ?? true; if (this.change.hold('blocks', null, tile) || this.growing !== own && this.housesOf(tile).length) return;
    if (this.growing !== own) { this.fill('city', [], tile); this.growing = own; if (tile === undefined) this.fence(); else { this.turn = this.turn === 1 ? 2 : 1; this.fence(this.lay.tiles.find(t => t.id === tile)?.inner, this.fences[this.turn - 1]); } }      // the tile before may still show such houses: two fences take turns
    const first = this.first.has('city'), list = meshes.map(m => this.mesh(m, m.role, 'city', true, tile === undefined ? 0 : this.turn)); for (const o of list) { o.userData.tile = tile; this.g.city.add(o); } if (first || this.young.has(tile)) this.grow.raise(list, { wait: first ? 500 : 250, ms: 700 }); this.reach(); this.draw();
  }
  setBack(v) { if (!this.lent) this.change.kept.back = { v, lay: this.lay }; this.fill('back', v.meshes.map(m => this.mesh(m, m.role, 'back'))); }
  setFrame(v) { this.texts = v.texts; const { change } = this, plain = !this.lent && change.plain, up = this.first.delete('frame') && !this.shown || plain, rim = this.lay?.levels.rim || 0; if (!this.lent) { change.kept.frame = { v, lay: this.lay }; change.plain = false; } this.fill('frame', v.meshes.map(m => this.mesh(m, m.role, 'frame'))); if (up) v.meshes.forEach((m, i) => { const o = this.g.frame.children[i]; if (m.role !== 'frame' && !(m.shade < 1)) { o.geometry.computeBoundingBox(); this.grow.lift(o, { wait: plain ? 0 : 200, ms: plain ? 520 : 900, from: performance.now(), sink: Math.max(0.1, o.geometry.boundingBox.max.z - rim + 0.05) }); } }); }
  setNames(v) {
    if (this.change.hold('names', v)) return; this.items = v.items; const had = new Map([...this.nameGroups].map(([id, g]) => [id, g.children.find(o => this.grow.up.has(o))])); this.nameGroups.clear(); const signs = this.lay?.resin?.glue.includes('names');
    this.fill('names', v.items.map((it, i) => { const g = new T.Group(); g.userData.up = it.plate && signs ? 22 : 0; for (const m of v.meshes[i]) { const o = this.mesh(m, m.role, 'names'); o.userData.mark = !!m.stay; g.add(o); } this.nameGroups.set(it.id, g); return g; }));
    if (v.items.length && this.first.delete('names')) [...this.nameGroups.values()].forEach((g, i) => { for (const o of g.children) this.grow.lift(o, { wait: 1150 + Math.min(600, i * 60), ms: 650 }); });
    else for (const i of v.items) if (had.get(i.id) || this.young.has(i.tile) && !had.has(i.id)) { const was = had.get(i.id); for (const o of this.nameGroups.get(i.id).children) { this.grow.lift(o, { wait: 500, ms: 650, from: performance.now() }); if (was) o.born = was.born; } }      // the names of one more tile come up, those that are still on their way go on
    this.reach(); if (this.apart) this.spread(this.apart);
  }
  /** Where the piece lies. room: true for a calm studio around it, false to let the page show through (only its shadow is drawn). table and wall: colours for the studio; without them they follow the piece: a dark one lies on something lighter, a white one on something deeper and warmer. */
  stage({ room, table, wall } = {}) { if (room !== undefined) this.U.uRoom.value = room ? 1 : 0; if (table !== undefined) this.own = table && { table, wall: wall || table }; this.mood(); this.draw(); }
  mood() {
    const { colors, U } = this; if (!colors) return; const { table, wall, mean } = this.studio(colors); U.uMean.value.copy(mean); U.uTable.value.set(this.own ? this.own.table : table); U.uWall.value.set(this.own ? this.own.wall : wall); if (this.dye) this.dye.to = [U.uTable.value.clone(), U.uWall.value.clone()]; if (!this.lent) this.on.stage?.(this.tones());
  }
  /** What surrounds a piece in these colours best, and their mean. */
  studio(colors) {
    const c = new T.Color(), parts = Object.entries(this.land?.share || { mid: 1 }), all = [['frame', 0.45], ...parts.map(([r, w]) => [r, w * 0.55]), ...(this.g.city.children.length ? [['roof', 0.2], ['wall', 0.12]] : [])]; let sum = 0, n = 0; const mean = new T.Color(0, 0, 0); for (const [r, w] of all) if (colors[r]) { sum += w * lightness(c.set(colors[r])); n += w; mean.add(c.multiplyScalar(w)); } mean.multiplyScalar(1 / (n || 1));
    const f = ease(Math.max(0, Math.min(1, ((n ? sum / n : 50) - 52) / 36))); return { table: tone(89.5 - 14 * f, 4 + 6 * f, 84), wall: tone(91 - 12 * f, 3 + 5 * f, 84), mean };
  }
  /** The colours of the studio for the page around the view: [on the table near the piece, far away]. */
  tones() { const t = this.U.uTable.value, w = this.U.uWall.value; return [t, t.clone().multiplyScalar(0.86).lerp(w, 0.2)].map(c => '#' + c.getHexString()); }
  /** colors: the colour of every part. kinds: what they are made of, 'silk', 'wood' or 'marble'; without it the list of filaments tells. */
  setColors(colors, kinds = {}) {
    const { uTable: { value: a }, uWall: { value: b }, uKind } = this.U, was = [a.clone(), b.clone()]; ROLE_IDS.forEach((r, i) => { uKind.value[i + 1] = KINDS[kinds[r] ?? MADE.get(colors[r]?.toLowerCase())] || 0; }); this.colors = colors; if (colors !== PLASTER) { this.mood(); if (this.plaster && !still.matches) this.dye = { was, to: [a.clone(), b.clone()] }; this.plaster = false; } if (this.dye) this.soak(); else this.ink();
  }

  // ---------------------------------------------------------------- paint
  /** Whether paint lies on the plastic that is shown right now. */
  get worn() { return this.U.uBrushOn.value > 0; }
  /**
   * Has the map painted by hand. plan: what Atelier.paint() in core/atelier.js made, null: nobody paints. own: strokes of somebody's own brush, see ownStrokes().
   * upto: only its first layers. slowly: one layer after the other, so that one sees how it comes about.
   */
  setPaint(plan, own = [], { upto, slowly = false } = {}) {
    const q = this.paint = plan ? { plan, own, lay: this.lay } : null; if (!q) { if (this.worn) { this.change.fade(); this.wear(null); this.easel?.free(); } return Promise.resolve(); }
    return this.prime().then(() => { if (this.paint !== q) return; const E = this.easel; if (slowly && !still.matches && !this.away) { this.wear(E.begin(plan, own, upto, true)); return; } this.change.fade(); this.wear(E.paint(plan, own, upto)); });
  }
  /** All of the paint at once: a picture must not show a map that is half painted. */
  dry() { const E = this.easel; if (!this.paint || !E?.job) return; while (E.next()) ; if (E.sheet.walls !== this.walls) this.wear(E.sheet); }
  /** The bare print again: another painting is on its way, or this one belongs to another map. */
  strip() { if (!this.paint) return; this.paint = null; this.easel?.end(); this.change.fade(); this.U.uBrushOn.value = 0; this.light.stop(); this.draw(); }
  /** The programs that show paint are made beside everything else, and only once somebody paints. */
  async prime() {
    const { r, light } = this, list = [...this.skins.values()].filter(s => s.handy && !s.primed); if (!list.length) return this.priming; for (const s of list) s.primed = true;
    const bare = new T.BufferGeometry(), to = target(4, 4, T.UnsignedByteType, { count: 2 }), all = [], twins = [], make = (box, at) => { r.setRenderTarget(at); all.push(r.compileAsync(box, light.dark)); r.setRenderTarget(null); }; bare.setAttribute('position', new T.BufferAttribute(new Float32Array(9), 3));
    for (const which of ['quick', 'still']) { const box = new T.Scene(); for (const s of list) { const m = s[which], t = new T.ShaderMaterial({ glslVersion: m.glslVersion, uniforms: m.uniforms, vertexShader: m.vertexShader, fragmentShader: m.fragmentShader, blending: m.blending, side: m.side, defines: { ...m.defines, HAND: 1 } }); twins.push(t); box.add(new T.Mesh(bare, t)); } make(box, which === 'quick' ? null : light.key); }
    if (!this.easel) make((this.easel = new Easel(r, this.few ? 2048 : 3072)).programs(), to); const was = this.priming; await (this.priming = Promise.race([Promise.all([was, ...all]), new Promise(ok => setTimeout(ok, 9000))]).catch(e => { console.error(e); })); to.dispose(); setTimeout(() => { for (const t of twins) t.dispose(); }, 4000);
  }
  /** Which programs are used: with paint, or the quicker ones without. */
  hands(on) { this.hand = on; for (const s of this.skins.values()) if (s.handy) for (const m of [s.quick, s.still]) if (m.defines.HAND !== on) { m.defines.HAND = on; m.needsUpdate = true; } }
  /** p: what an Easel gives, or null. */
  wear(p) {
    this.walls = p?.walls; const U = this.U, on = p || this.always ? 1 : 0; if (on !== (this.hand || 0)) this.hands(on); U.uBrushOn.value = p ? 1 : 0; U.uBrush.value = p?.colour || null; U.uBrushBody.value = p?.body || null; U.uWallMap.value = p?.walls?.map || NOWALL(); U.uWallTab.value = p?.walls?.tab || null; if (p) U.uBrushAt.value.copy(p.at); if (p?.walls) U.uWallAt.value.copy(p.walls.at); else U.uWallAt.value.set(0, 0, 0, 0); this.light.stop(); this.draw();
  }
  /** Draws what `f` draws with other paint than what lies on the map, and gives back what f gives. From then on the programs with paint stay in use, because changing them back and forth takes longer. */
  dressed(p, f) {
    const U = this.U, was = ['uBrushOn', 'uBrush', 'uBrushBody', 'uWallMap', 'uWallTab'].map(k => [U[k], U[k].value]), at = [U.uBrushAt, U.uWallAt].map(q => [q, q.value.clone()]); this.always = true; if (!this.hand) this.hands(1);
    U.uBrush.value = p.colour; U.uBrushBody.value = p.body; U.uBrushAt.value.copy(p.at); U.uWallMap.value = p.walls?.map || NOWALL(); U.uWallTab.value = p.walls?.tab || null; if (p.walls) U.uWallAt.value.copy(p.walls.at); else U.uWallAt.value.set(0, 0, 0, 0); try { return f(); } finally { for (const [q, w] of was) q.value = w; for (const [q, w] of at) q.value.copy(w); }
  }
  ink() { ROLE_IDS.forEach((r, i) => this.U.uPal.value[i + 1].set(this.colors[r])); this.grow.tint(); for (const s of this.skins.values()) this.tint(s); this.printInk(); this.draw(); }
  /** A plate in plaster takes its colours on, and so does what surrounds it. */
  soak(t) { const q = this.dye, real = this.colors, f = t ? Math.min(1, (t - (q.t0 ||= t)) / 450) : 0, e = ease(f); if (f < 1) this.colors = Object.fromEntries(ROLE_IDS.map(r => [r, mix(PLASTER[r], real[r], e)])); else this.dye = null; this.ink(); this.colors = real; [this.U.uTable, this.U.uWall].forEach((u, i) => u.value.copy(q.was[i]).lerp(q.to[i], e)); }
  /** The coloured map as a picture with smaller copies, so far away views stay calm. */
  printInk() {
    const [W, H] = [this.U.uSize.value.x, this.U.uSize.value.y]; if (!this.U.uPaint.value || W < 2) return; let q = this.inkjet;
    if (!q) { const m = new T.ShaderMaterial({ uniforms: { uPaint: this.U.uPaint, uPal: this.U.uPal }, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: `uniform sampler2D uPaint; uniform vec3 uPal[${ROLE_IDS.length + 1}]; void main() { gl_FragColor = vec4(uPal[int(texelFetch(uPaint, ivec2(gl_FragCoord.xy), 0).r * 255.0 + 0.5)], 1.0); }`, depthTest: false, depthWrite: false }); q = this.inkjet = { scene: new T.Scene(), cam: new T.OrthographicCamera(-1, 1, 1, -1, 0, 1) }; const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), m); mesh.frustumCulled = false; q.scene.add(mesh); }
    if (!q.target || q.target.width !== W || q.target.height !== H) { q.target?.dispose(); q.target = new T.WebGLRenderTarget(W, H, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, anisotropy: Math.min(8, this.r.capabilities.getMaxAnisotropy()), colorSpace: T.SRGBColorSpace, depthBuffer: false }); }
    this.r.setRenderTarget(q.target); this.r.render(q.scene, q.cam); this.r.setRenderTarget(null); this.U.uInk.value = q.target.texture;
  }
  /** Lights a part up for a moment, so people see what they are about to change. */
  highlight(role) { this.hover.flash(role ? [role].flat() : null); }
  /** What lies under the pointer, in one word, see hover.js. */
  under(e) { return this.hover.under(e); }

  /** Lights one building up: a line around it, and for a moment the building itself. rings: its outline in mm, one or several of them; nothing takes the light away. warm: how much light the building keeps. flat: it lies on the ground, like a bridge. */
  spotlight(rings, flash = true, warm = 0.13, flat = false) {
    const U = this.U; U.uSpotFlat.value = flat ? 1 : 0; this.lit = rings?.length ? typeof rings[0][0] === 'number' ? [rings] : rings : null; U.uSpotOn.value = this.lit ? 1 : 0; this.draw(); if (!this.lit) { this.flash = 0; return; }
    this.warm = U.uSpotLit.value = warm; this.flash = flash && !still.matches ? performance.now() : 0; this.aim(true);
  }
  /** Keeps the line equally wide on the screen. Its picture is drawn again when the camera has come much closer or has gone much further away. */
  aim(anew = false) {
    const U = this.U, X = this.lit.flatMap(r => r.map(p => p[0])), Y = this.lit.flatMap(r => r.map(p => p[1])), box = [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)], px = this.pixel([(box[0] + box[2]) / 2, (box[1] + box[3]) / 2, this.lay?.levels.rim || 5]), was = U.uSpotReach.value / 20;
    if (anew || px > was * 2.5 || px < was / 3.5) {
      const reach = px * 20, [x0, y0, x1, y1] = [box[0] - reach, box[1] - reach, box[2] + reach, box[3] + reach], n = X.length > 220 ? 128 : 224, data = new Uint8Array(n * n), side = this.lit.flatMap(r => r.map((a, i) => { const b = r[(i + 1) % r.length], dx = b[0] - a[0], dy = b[1] - a[1]; return [a[0], a[1], dx, dy, dx * dx + dy * dy || 1, b[1]]; }));
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const x = x0 + (x1 - x0) * (i + 0.5) / n, y = y0 + (y1 - y0) * (j + 0.5) / n; let best = 1e9, on = false;
        for (const [ax, ay, dx, dy, l, by] of side) { const u = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l)), ex = x - ax - u * dx, ey = y - ay - u * dy, d = ex * ex + ey * ey; if (d < best) best = d; if (ay > y !== by > y && x < ax + dx * (y - ay) / dy) on = !on; }
        data[j * n + i] = Math.round(255 * Math.max(0, Math.min(1, 0.5 + Math.sqrt(best) * (on ? -0.5 : 0.5) / reach)));
      }
      U.uSpot.value?.dispose(); const tx = U.uSpot.value = new T.DataTexture(data, n, n, T.RedFormat, T.UnsignedByteType); tx.unpackAlignment = 1; tx.minFilter = tx.magFilter = T.LinearFilter; tx.needsUpdate = true; U.uSpotAt.value.set(x0, y0, x1 - x0, y1 - y0); U.uSpotReach.value = reach;
    } U.uSpotPx.value = px;
  }
  /** How many mm one pixel of the screen shows at this point. */
  pixel(p) { return 2 * Math.tan(this.cam.fov * Math.PI / 360) * this.cam.position.distanceTo(new T.Vector3(...p)) / this.size[1]; }
  /** Where a point of the map stands on the screen, in pixels from the upper left corner of the view. */
  screen(p) { this.cam.updateMatrixWorld(); const q = new T.Vector3(...p).project(this.cam); return [(q.x + 1) / 2 * this.size[0], (1 - q.y) / 2 * this.size[1]]; }

  /** Points beside the piece, in mm, that have to be in the picture as well: a sign with a plus stands on each. */
  leave(points = null) { const key = JSON.stringify(points); if (key === JSON.stringify(this.beside ?? null)) return; this.beside = points; if (this.lay && !this.moved && !this.below && this.shown) this.view('start', 500); }
  /** Where the camera has to stand for a view: 'start', 'top', 'side', 'back', or 'close' at a point. The piece fills the free part of the picture. */
  place(name, { at, near, size = this.size[0] ? this.size : [1200, 800], margin = this.margin, spin = this.spin, fill = 0.93 } = {}) {
    const [x0, y0, x1, y1] = this.lay.full, [W, H] = size, aspect = W / H, w = x1 - x0, h = y1 - y0, mid = new T.Vector3((x0 + x1) / 2, (y0 + y1) / 2, 3), tilt = { start: aspect < 1 ? 58 : 50, top: 89.9, side: 14, close: 42, back: -70 }[name] * Math.PI / 180, az = { start: -14, top: 0, side: -18, close: -24, back: 180 }[name] * Math.PI / 180;
    const close = name === 'close', dir = new T.Vector3(Math.sin(az) * Math.cos(tilt), -Math.cos(az) * Math.cos(tilt), Math.sin(tilt)), goal = close && at ? new T.Vector3(at[0], at[1], at[2] ?? 6) : mid, f = Math.tan(this.cam.fov * Math.PI / 360); let dist = close ? near || Math.max(70, Math.max(w, h) * 0.42) : Math.max(w, h) * 2.4;
    if (!close) {
      // outline corners as the camera sees them, moved and scaled into the free part of the stage
      const turning = spin && name === 'start', r = Math.hypot(w, h) / 2 * (this.lay.tiles ? 1 : this.lay.shape === 'hexagon' ? 0.87 : this.lay.shape === 'circle' ? 0.71 : 1), P = turning ? Array.from({ length: 24 }, (_, i) => [mid.x + r * Math.cos(i * Math.PI / 12), mid.y + r * Math.sin(i * Math.PI / 12)]) : [...this.lay.outer, ...this.beside || []], top = (this.land?.top || 14) + this.apart * 34, m = margin || { t: 0, r: 0, b: 0, l: 0 }, e = margin && this.beside?.length ? 32 : 0, fx = 1 - (m.l + m.r + e) / W, fy = 1 - (m.t + m.b + e) / H, right = new T.Vector3(Math.cos(az), Math.sin(az), 0), up = new T.Vector3().crossVectors(dir, right);
      const all = P.flatMap(p => [0, turning ? 6 : name === 'back' ? 3 : top * 0.7].map(z => [p[0], p[1], z])); if (name !== 'back') for (const [x, y, z] of this.tops || []) { const R = Math.hypot(x - mid.x, y - mid.y); all.push(...(turning ? Array.from({ length: 12 }, (_, i) => [mid.x + R * Math.cos(i * Math.PI / 6), mid.y + R * Math.sin(i * Math.PI / 6), z]) : [[x, y, z + this.apart * 24]])); }
      for (let k = 0; k < 7; k++) {
        const eye = goal.clone().addScaledVector(dir, dist); let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const p of all) { const q = new T.Vector3(...p).sub(eye), d = -q.dot(dir), x = q.dot(right) / d / f / aspect, y = q.dot(up) / d / f; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        const s = Math.max((x1 - x0) / 2 / (fx * fill), (y1 - y0) / 2 / (fy * fill)), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; goal.addScaledVector(right, cx * f * aspect * dist).addScaledVector(up, cy * f * dist); dist *= s;
      }
    } return { goal, pos: goal.clone().addScaledVector(dir, dist), dist };
  }
  /** How the lens looks at the piece. The whole piece is sharp from front to back; close up, what is nearer or further away than the middle of the picture goes a little soft, like in a photograph of something small. */
  focus(cam, at = this.ctl.target, whole = this.lay && this.steer.base.dist) { return !whole || cam.isOrthographicCamera || cam.position.z < 0 ? null : { f: 0.0045 * ease(Math.max(0, Math.min(1, (0.85 - cam.position.distanceTo(at) / whole) / 0.6))), at }; }
  lens(cam, dist) { cam.near = Math.max(1, dist * 0.02); cam.far = dist * 12 + 2000; cam.updateProjectionMatrix(); }
  /** Moves the camera to one of these views. */
  view(name, ms = 600, at, near) {
    if (!this.lay) return; this.raised = false; const turn = this.below || name === 'back', s0 = this.shift, s1 = this.centre(), { goal, pos, dist } = this.place(name, { at, near }); this.below = name === 'back'; this.on.turned?.(); this.ctl.maxPolarAngle = turn ? Math.PI - 0.03 : 1.5; this.lens(this.cam, dist);
    if (!ms || still.matches) { this.anim = null; this.slide(s1); this.ctl.target.copy(goal); this.cam.position.copy(pos); if (!this.below) this.ctl.maxPolarAngle = 1.5; this.draw(); return; }
    // around the piece, never through it; to the back and from there the hand cannot stop it half way
    const a = this.ctl.target.clone(), from = this.cam.position.clone().sub(a), to = pos.clone().sub(goal), r0 = from.length(), r1 = to.length(), t0 = Math.asin(from.z / r0), t1 = Math.asin(to.z / r1), z0 = Math.atan2(from.y, from.x); let dz = Math.atan2(to.y, to.x) - z0; dz = ((dz % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI; this.spin = false; this.steer.pull = null;
    this.anim = { soft: true, t0: performance.now(), ms: turn ? Math.max(ms, 900) : ms * (1 + 0.5 * Math.abs(dz) / Math.PI), end: turn ? () => { if (!this.below) this.ctl.maxPolarAngle = 1.5; } : null, step: e => { const t = t0 + (t1 - t0) * e, z = z0 + dz * e; if (s0[0] !== s1[0] || s0[1] !== s1[1]) this.slide([s0[0] + (s1[0] - s0[0]) * e, s0[1] + (s1[1] - s0[1]) * e]); this.ctl.target.lerpVectors(a, goal, e); this.cam.position.set(Math.cos(z) * Math.cos(t), Math.sin(z) * Math.cos(t), Math.sin(t)).multiplyScalar(r0 * (r1 / r0) ** e).add(this.ctl.target); } };
  }
  /** Back to the whole piece. on.away(true) tells the page when somebody might want it, on.away(false) when the whole piece is in the picture again. */
  home(ms = 700) { this.moved = false; this.view('start', ms); this.steer.tell(false); }
  /** The wheel, and a finger that moves up or down, scroll the page instead of the piece: for a page on which the piece is only one of many things. */
  letScroll(on = true) { this.steer.scroll(on); }

  // ---------------------------------------------------------------- pointing at things
  ray(e) { const b = this.el.getBoundingClientRect(), r = new T.Raycaster(); r.setFromCamera(new T.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), this.cam); return r.ray; }
  onPlane(ray, z) { const t = (z - ray.origin.z) / ray.direction.z; return t > 0 ? [ray.origin.x + ray.direction.x * t, ray.origin.y + ray.direction.y * t] : null; }
  heightAt(x, y) { const m = this.change.moved.land; if (!m) return heightOn(this.land.grid, x, y); const z = heightOn(this.land.grid, ...back(m, x, y)); return z < 0 ? -1 : z * m.h + m.z; }
  /** Where a ray meets the ground, in mm. */
  ground(ray) {
    if (!this.land?.grid) return null; const top = this.land.top + 1, d = ray.direction, o = ray.origin; let t = d.z < 0 ? Math.max(0, (top - o.z) / d.z) : 0; const end = d.z < 0 ? -o.z / d.z : 5000; for (; t < end; t += 0.5) { const x = o.x + d.x * t, y = o.y + d.y * t, z = this.heightAt(x, y); if (z > 0 && o.z + d.z * t <= z) return [x, y, z]; } return null;
  }
  /** Whether a text of the frame can be seen from here, or the ground stands before it. */
  seen(t) {
    if (!this.land?.grid) return true; this.cam.updateMatrixWorld(); const z = this.lay.levels.rim + 0.6, top = this.land.top + 1, a = t.deg * Math.PI / 180, r = Math.hypot(t.x, t.y);
    const free = k => {
      const b = k * t.w, [x, y] = t.arc ? [t.x * Math.cos(b / r) + t.y * Math.sin(b / r), t.y * Math.cos(b / r) - t.x * Math.sin(b / r)] : [t.x + b * Math.cos(a), t.y + b * Math.sin(a)], p = new T.Vector3(x, y, z).project(this.cam); if (Math.abs(p.x) > 1 || Math.abs(p.y) > 1) return false;
      const o = this.cam.position, d = [o.x - x, o.y - y, o.z - z], n = Math.hypot(...d); if (d[2] <= 0) return false; // from the text towards the eye, until nothing of the ground can be higher
      for (let q = 1; q < n && z + d[2] * q / n < top; q++) { const px = x + d[0] * q / n, py = y + d[1] * q / n; if (inPicture(this.lay, px, py) && this.heightAt(px, py) > z + d[2] * q / n) return false; } return true;
    };
    return [-0.4, -0.2, 0, 0.2, 0.4].filter(free).length > 3;
  }
  /** The name under the pointer, the nearest one: its lines may stand on several levels. p: where the pointer meets the highest of them. */
  nameAt(e, grow = 1) {
    if (this.cam.position.z < 0 || this.apart || this.change.moved.names) return null; const ray = this.ray(e), n = 4; let best = null, far = Infinity;
    for (const it of this.items) for (let k = 0; k <= n; k++) { const p = this.onPlane(ray, it.z - (it.z - (it.low ?? it.z)) * k / n); if (!p || p[0] < it.x - grow || p[0] > it.x + it.w + grow || p[1] < it.y - grow || p[1] > it.y + it.h + grow) continue; const d = Math.hypot(p[0] - ray.origin.x, p[1] - ray.origin.y); if (d < far) { far = d; best = { it, p: this.onPlane(ray, it.z) }; } break; } return best;
  }
  textAt(e) { if (this.cam.position.z < 0) return null; const p = this.lay && this.onPlane(this.ray(e), this.lay.levels.rim + 0.6); if (!p) return null; return this.texts.find(t => { if (t.arc) { const r = Math.hypot(...p), R = Math.hypot(t.x, t.y); return Math.abs(r - R) < t.h && Math.acos(Math.max(-1, Math.min(1, (p[0] * t.x + p[1] * t.y) / (r * R)))) * R < t.w / 2 + 2; } const a = -t.deg * Math.PI / 180, x = p[0] - t.x, y = p[1] - t.y; return Math.abs(x * Math.cos(a) - y * Math.sin(a)) < t.w / 2 + 1.5 && Math.abs(x * Math.sin(a) + y * Math.cos(a)) < t.h / 2 + 2; }) || null; }
  /** The spot under the pointer and up to `far` pixels around it, drawn into a small picture of its own with numbers instead of colours: part, height, house or not, group. */
  peek(e, far) {
    const b = this.el.getBoundingClientRect(), pr = this.r.getPixelRatio(), n = far * 2 + 1, px = new Uint8Array(n * n * 4), { cam, light, r } = this, X = Math.floor((e.clientX - b.left) * pr) - far, Y = Math.floor((e.clientY - b.top) * pr) - far, was = cam.aspect; this.eyes ||= new Map(); if (!this.eyes.has(n)) this.eyes.set(n, target(n, n, T.UnsignedByteType, { depthBuffer: true }));
    const t = this.eyes.get(n); cam.setViewOffset(this.el.width, this.el.height, X + this.shift[0] * pr, Y + this.shift[1] * pr, n, n); light.clear(t); light.draw('pick', cam, t); r.readRenderTargetPixels(t, 0, 0, n, n, px); r.setRenderTarget(null); cam.aspect = was; this.slide(this.shift); cam.updateProjectionMatrix(); return { n, px, ray: (x, y) => this.ray({ clientX: b.left + (X + x + 0.5) / pr, clientY: b.top + (Y + n - 0.5 - y) / pr }) };
  }
  /** For a hand that paints: the whole view with numbers instead of colours, as it is now. Gives a function: event of a pointer → { p: [x, y, z] in mm, role, wall: whether it is upright } or null where no paint can go. */
  scan() {
    const { r, light, cam } = this, [w, h] = this.size, k = Math.min(1, 1100 / Math.max(w, h)), W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k)), b = this.el.getBoundingClientRect(); let t = this.sheet; if (!t || t.width !== W || t.height !== H) { t?.dispose(); t = this.sheet = target(W, H, T.UnsignedByteType, { depthBuffer: true }); }
    const px = new Uint8Array(W * H * 4); cam.updateMatrixWorld(); light.clear(t); light.draw('pick', cam, t); r.readRenderTargetPixels(t, 0, 0, W, H, px); r.setRenderTarget(null);
    const at = (X, Y) => { const i = Math.floor((X - b.left) / b.width * W), j = H - 1 - Math.floor((Y - b.top) / b.height * H); if (i < 0 || j < 0 || i >= W || j >= H) return null; const o = (j * W + i) * 4; if (px[o + 3] <= 240 || !px[o] || !HANDY.includes(['side', ...GROUPS][(255 - px[o + 3]) % SIDE])) return null; const p = this.onPlane(this.ray({ clientX: X, clientY: Y }), (px[o + 1] & 127) + px[o + 2] / 255); return p && { p: [...p, (px[o + 1] & 127) + px[o + 2] / 255], role: ROLE_IDS[px[o] - 1], n: px[o] }; };
    return e => { const c = at(e.clientX, e.clientY); if (!c) return null; const d = 1.5 / k, side = s => at(e.clientX + s * d, e.clientY), up = s => at(e.clientX, e.clientY + s * d), a = side(1) || side(-1), f = up(1) || up(-1); if (a && f) { const u = a.p.map((v, i) => v - c.p[i]), v = f.p.map((q, i) => q - c.p[i]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; c.wall = ['wall', 'roof', 'mark'].includes(c.role) && Math.abs(n[2]) < 0.4 * Math.hypot(...n); } return c; };
  }
  /** How many pixels of the page a mm takes at a place. */
  scaleAt(p) { const v = new T.Vector3(...p).applyMatrix4(this.cam.matrixWorldInverse); return this.size[1] / (2 * Math.tan(this.cam.fov * Math.PI / 360) * Math.max(1, -v.z)); }
  /** Somebody takes a brush, { down, move, up, out }, or puts it away (null). With it the left button and one finger paint; the right button and two fingers turn the piece. */
  handOver(brush) { const c = this.ctl; this.brush = brush; this.hover.off(); this.nose = null; this.over = false; this.release(); this.el.title = ''; this.el.style.cursor = brush ? 'none' : ''; c.mouseButtons.LEFT = brush ? -1 : 0; c.mouseButtons.RIGHT = brush ? 0 : 2; c.touches.ONE = brush ? -1 : 0; c.touches.TWO = brush ? 3 : 2; if (!brush) { this.sheet?.dispose(); this.sheet = null; } }
  /** The part of the map under the pointer: {role, house, group: which of the groups it stands in, at: [x, y, z] in mm, dir: where the look goes from there}, or null. */
  hitAt(e, far = Math.round((e.pointerType === 'touch' ? 12 : 7) * this.r.getPixelRatio())) {
    const { n, px, ray } = this.peek(e, far), o = (x, y) => (y * n + x) * 4, at = (x, y) => px[o(x, y) + 3] > 240 ? px[o(x, y)] : 0, house = (x, y) => px[o(x, y) + 1] > 127, group = (x, y) => ['side', ...GROUPS][(255 - px[o(x, y) + 3]) % SIDE], votes = new Map(), near = Math.min(4, far);
    // the thin route wins when it is near, but a building right under the pointer lets it win only from close by
    const thin = ROLE_IDS.indexOf('route') + 1, reach = this.on.pickPlace && at(far, far) && house(far, far) ? far * 0.45 : far; let best = 0; for (let y = 0; y < n - 1 && !best; y++) for (let x = 0; x < n - 1; x++) if (at(x, y) === thin && at(x + 1, y) === thin && at(x, y + 1) === thin && at(x + 1, y + 1) === thin && Math.hypot(x - far, y - far) <= reach) { best = thin; break; }
    if (!best) { for (let y = -near; y <= near; y++) for (let x = -near; x <= near; x++) { const v = at(far + x, far + y); if (v) votes.set(v, (votes.get(v) || 0) + (x || y ? 1 : 14)); } best = [...votes].filter(v => v[1] > 2 || !near).sort((p, q) => q[1] - p[1])[0]?.[0]; } if (!best || !ROLE_IDS[best - 1]) return null;
    let spot = null, d = 1e9; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const q = Math.hypot(x - far, y - far); if (q < d && at(x, y) === best) { d = q; spot = [x, y]; } }
    const r = ray(...spot), z = (px[o(...spot) + 1] & 127) + px[o(...spot) + 2] / 255, p = this.onPlane(r, z), l = Math.hypot(r.direction.x, r.direction.y) || 1, on = house(...spot); if (!p) return { role: ROLE_IDS[best - 1], house: false, group: group(...spot), at: null };
    return { role: ROLE_IDS[best - 1], house: on, group: group(...spot), dir: [r.direction.x / l, r.direction.y / l], at: on ? [p[0] + r.direction.x / l * 0.05, p[1] + r.direction.y / l * 0.05, z] : [...p, z] };      // a hair behind the wall, so the spot lies in the house
  }
  /** Only the name of that part. */
  roleAt(e) { return this.hitAt(e)?.role || null; }
  /** What lies under the mouse is looked up a few times a second, more rarely where that takes long. It gets a quiet light where a click opens something; on.hover(thing, event) tells the page too. */
  sniff(e) {
    this.nose = e; if (this.sniffing) return; this.sniffing = setTimeout(() => {
      this.sniffing = 0; if (this.drag || this.anim || this.on.place || !this.nose) return this.hover.set(null); const t0 = performance.now(), q = this.under(this.nose); this.pause = Math.min(700, Math.max(60, (performance.now() - t0) * 8)); this.hover.set(q); this.on.hover?.(q, this.nose);
      const over = q.what && !['name', 'text'].includes(q.what); if (over !== !!this.over) { this.over = over; if (!this.drag) this.el.style.cursor = over ? 'pointer' : ''; }
    }, this.pause || 60);
  }

  /** Lets go of a name in the hand: it stands where it was, and the map can be turned again. */
  release() { const d = this.drag; if (!d) return; this.drag = null; this.ctl.enabled = this.ctl.enableRotate = true; this.el.style.cursor = ''; for (const o of d.group.children) if (!o.userData.mark) o.position.set(0, 0, 0); this.shadow = true; this.draw(); }
  pointer() {
    const el = this.el; let down = null;
    el.addEventListener('pointerdown', e => {
      if (this.brush) { this.brush.down(e); return; } this.hover.off(); if (e.button) return; if (!e.isPrimary) { down = null; this.moved = true; this.release(); return; }      // a second finger wants to zoom, whatever the first one lies on
      const touch = e.pointerType === 'touch', n = this.on.place ? null : this.nameAt(e, touch ? 3 : 1); down = { x: e.clientX, y: e.clientY, t: performance.now() };
      if (n && this.on.moveName) { if (touch) this.ctl.enableRotate = false; else { this.ctl.enabled = false; e.stopImmediatePropagation(); } el.setPointerCapture(e.pointerId); this.drag = { ...n, dx: 0, dy: 0, group: this.nameGroups.get(n.it.id) }; el.style.cursor = 'grabbing'; }
    }, true);
    el.addEventListener('pointermove', e => {
      if (this.brush) { this.brush.move(e); return; } if (this.drag) { const p = this.onPlane(this.ray(e), this.drag.it.z); if (p) { const d = this.drag; d.dx = p[0] - d.p[0]; d.dy = p[1] - d.p[1]; for (const o of d.group.children) if (!o.userData.mark) o.position.set(d.dx, d.dy, 0.4); this.shadow = true; this.draw(); } return; }
      if (e.pointerType === 'touch' || e.buttons) { this.moved = true; return; } const n = this.on.place ? null : this.nameAt(e), t = n || this.on.place ? null : this.textAt(e); if (!this.on.place && this.on.canPick?.()) this.sniff(e); else { this.nose = null; this.over = false; this.hover.set(null); }
      el.style.cursor = n ? 'grab' : t ? 'text' : this.on.place ? 'crosshair' : this.over ? 'pointer' : ''; el.title = n ? tx('Drag to move this name') : t ? t.slot === 'flag' ? tx('Click to change the flag') : tx('Click to change this text') : '';
    });
    el.addEventListener('pointerleave', e => { if (this.brush) { this.brush.out(e); return; } this.nose = null; this.over = false; this.hover.set(null); this.on.hover?.(null); });
    const up = e => {
      if (this.brush) { this.brush.up(e); return; } if (this.drag) { const d = this.drag; this.drag = null; this.ctl.enabled = this.ctl.enableRotate = true; el.style.cursor = ''; if (Math.hypot(d.dx, d.dy) > 0.4) this.on.moveName(d.it, d.dx, d.dy); else this.on.pickName?.(d.it); down = null; return; }
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6 || performance.now() - down.t > 600) { if (down) this.moved = true; down = null; return; } down = null;
      if (this.cam.position.z < 0) return this.on.pickBack?.(); if (this.on.place) { const p = this.ground(this.ray(e)); if (p) this.on.place(p); return; } const t = this.textAt(e); if (t) return this.on.pickText?.(t); const h = this.hitAt(e); if (h && !(this.on.canPick?.() && this.on.pickPlace?.(h, e))) this.on.pickRole?.(h.role, e);
    };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', e => { if (this.brush) this.brush.up(e, true); this.release(); down = null; });
    el.addEventListener('keydown', e => { const k = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, -0.08], ArrowDown: [0, 0.08], '+': [0, 0, 0.88], '=': [0, 0, 0.88], '-': [0, 0, 1.14] }[e.key]; if (!k) return; e.preventDefault(); this.hold(); const s = new T.Spherical(), q = new T.Quaternion().setFromUnitVectors(this.cam.up, new T.Vector3(0, 1, 0)), v = this.cam.position.clone().sub(this.ctl.target).applyQuaternion(q); s.setFromVector3(v); s.theta += k[0]; const under = s.phi > Math.PI / 2 ? Math.PI - 1.52 : 0; s.phi = Math.max(under + 0.02, Math.min(under + 1.5, s.phi + k[1])); s.radius *= k[2] || 1; v.setFromSpherical(s).applyQuaternion(q.invert()); this.cam.position.copy(this.ctl.target).add(v); this.moved = true; this.draw(); });
  }
  /** A picture of one spot, also of a model that is not on the screen. */
  spot(at, near, w, h, parts, type = 'image/webp') { const draw = () => this.picture(w, h, 'close', type, at, near); return parts ? this.lend(parts, draw) : draw(); }
  /** Puts in the parts of a model that is not on the screen, for what `draw` draws at once, and takes them out again. */
  lend(parts, draw) {
    const U = this.U, own = ['g', 'items', 'texts', 'nameGroups', 'land', 'lay', 'shown', 'growing', 'inkjet', 'first', 'later', 'apart', 'lift', 'crests', 'tops', 'tall', 'key', 'byHand', 'raised', 'anim', 'lent', 'young', 'paint'], seen = Object.values(this.g).map(g => g.visible), was = own.map(k => this[k]), vals = ['uFloor', 'uPlate', 'uDrop', 'uPaint', 'uInk', 'uRise', 'uDrawn', 'uSize', 'uSlope', 'uFence', 'uLean', 'uBrushOn', 'uBrush', 'uBrushBody', 'uWallMap', 'uWallTab'].map(k => [U[k], U[k].value]), hand = !!this.hand, coat = [U.uBrushAt, U.uWallAt].map(q => q.value.clone()), map = U.uMap.value.clone(), at = U.uSlopeAt.value.clone(); U.uFence.value = new T.Vector4(0, 100, 0, 0); U.uLean.value = new T.Vector2(1, 0);
    for (const k in this.g) this.g[k].visible = false; this.g = Object.fromEntries(Object.keys(was[0]).map(k => { const g = new T.Group(); this.scene.add(g); return [k, g]; })); this.nameGroups = new Map(); this.inkjet = null; this.shown = this.byHand = this.lent = true; this.first = new Set(); this.young = new Set(); this.apart = 0; this.growing = false; this.lift = this.later = this.crests = null; U.uRise.value = 1; U.uDrawn.value = 2; U.uPaint.value = U.uSlope.value = null;
    try { this.lay = parts.layout; U.uFloor.value = parts.layout.levels.rim || 0.01; U.uPlate.value = parts.layout.levels.rim || 2.5; this.setLand(parts.land); this.setRoute(parts.route); this.setNames(parts.names); this.setCity(parts.buildings); this.setFrame(parts.frame); this.setBack(parts.back); if (parts.resin) this.setResin(parts.resin); this.reach(); this.mood(); this.wear(parts.paint ? (this.spare ||= new Easel(this.r, 2048)).paint(parts.paint, parts.own) : null); return draw(); }      // drawn at once; only packing the file takes longer
    finally {
      for (const g of Object.values(this.g)) { g.traverse(o => o.geometry?.dispose()); this.scene.remove(g); } this.inkjet?.target.dispose(); U.uPaint.value?.dispose(); U.uSlope.value?.dispose();
      own.forEach((k, i) => { this[k] = was[i]; }); for (const [q, v] of vals) q.value = v; U.uMap.value.copy(map); U.uSlopeAt.value.copy(at); U.uBrushAt.value.copy(coat[0]); U.uWallAt.value.copy(coat[1]); if (hand !== !!this.hand) this.hands(hand ? 1 : 0); this.spare?.free(); Object.values(this.g).forEach((g, i) => { g.visible = seen[i]; }); this.printInk(); this.sized = null; this.reach(); this.mood(); this.draw();
    }
  }
  /** The present map in other colours, see small.js. */
  thumb(colors, w, h, how) { return this.small.thumb(colors, w, h, how); }
  /** The present map as somebody would paint it, see small.js. */
  painted(plan, colors, w, h, how) { return this.small.painted(plan, colors, w, h, how); }
  /** The piece from straight above, colours, light and heights apart, see small.js. */
  above(how) { return this.small.above(how); }
  /** A picture of the piece without the page around it, as a file. */
  async picture(w, h, view = 'start', type = 'image/png', at, near) { const c = await this.shoot(w, h, { view, at, near }); return new Promise(ok => c.toBlob(ok, type, 0.92)); }
  /** The piece straight from the front, as if from far away: a mm is as long at its top as at its foot. Its longer side gets px pixels; around it the picture is clear. */
  front(px = 1000) { const [x0, y0, x1, y1] = this.lay.full, k = px / Math.max(x1 - x0, y1 - y0), cam = new T.OrthographicCamera((x0 - x1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, (y0 - y1) / 2, 1, 3000); cam.position.set((x0 + x1) / 2, (y0 + y1) / 2, 1500); return this.shoot(Math.round((x1 - x0) * k), Math.round((y1 - y0) * k), { camera: cam, cut: true }); }
  /** The same as a canvas. n: how many pictures are added up. now: all in one go, without letting the page breathe. The view on the screen stays as it is. */
  async shoot(w, h, { view = 'start', at, near, now = this.lent, n = this.few ? now ? 12 : 24 : now ? 32 : 64, camera, cut = false } = {}) {
    if (!this.lent) { await this.setting; this.dry(); } const { light, U, r } = this, cam = camera || new T.PerspectiveCamera(this.cam.fov, w / h, 1, 6000), S = {}, out = target(w, h, T.UnsignedByteType, light.rich ? {} : { samples: 4, depthBuffer: true }), set = { uRoom: cut ? -1 : 1, uSpotOn: 0, uRise: 1, uDrawn: 2 }; if (!this.lent) this.grow.finish(); if (this.shadow) { this.shadow = false; light.change(); } if (!camera) cam.up.set(0, 0, 1); let lens = null;
    if (camera) ; else if (view) { const q = this.place(view, { at, near, size: [w, h], margin: null, spin: false }); cam.position.copy(q.pos); cam.lookAt(q.goal); this.lens(cam, q.dist); lens = this.focus(cam, q.goal, this.place('start', { size: [w, h], margin: null, spin: false }).dist); } else { cam.position.copy(this.cam.position); cam.quaternion.copy(this.cam.quaternion); this.lens(cam, cam.position.distanceTo(this.ctl.target)); lens = this.focus(cam); } cam.updateMatrixWorld();
    const step = f => { const was = Object.keys(set).map(k => [U[k], U[k].value]); for (const k in set) U[k].value = set[k]; try { f(); } finally { for (const [q, v] of was) q.value = v; r.setRenderTarget(null); } };      // no light on a building, and no half risen mountains
    try {
      if (light.rich) for (let i = 0; i < n;) { step(() => { for (let k = 0; k < (now ? n : 4) && i < n; k++, i++) light.rest(cam, w, h, S, lens); }); if (!now) { await settled(light.gl); if (light.gl.isContextLost()) throw new Error('lost'); } } step(() => light.rich ? light.see(1, out, S) : light.quick(cam, out));
      const px = new Uint8Array(w * h * 4), c = Object.assign(document.createElement('canvas'), { width: w, height: h }), img = new ImageData(w, h); r.readRenderTargetPixels(out, 0, 0, w, h, px); for (let y = 0; y < h; y++) img.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); if (cut) for (let i = 0, d = img.data; i < d.length; i += 4) if (d[i + 3] && d[i + 3] < 255) for (let k = 0; k < 3; k++) d[i + k] = Math.min(255, d[i + k] * 255 / d[i + 3]); c.getContext('2d').putImageData(img, 0, 0); return c;
    } finally { light.drop(S); out.dispose(); }
  }
}
