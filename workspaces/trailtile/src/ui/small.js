// Small pictures of the map on the screen. thumb: the same map in other colours, for a row of palettes. above: the piece from straight above, for pieces on a wall.
// The map is drawn once per camera: which part is seen where, and how much light comes back from black, dark and white plastic there. Any palette can then be put together from that without drawing the map again.
import * as T from '../../vendor/three.js';
import { ROLE_IDS } from '../core/design.js';
import { FILM, FULL, settled, target } from './light.js';
import { Easel } from './brush.js';

const BYTE = T.UnsignedByteType, HALF = 1016, MID = 0.22, GREY = 0.35, u = value => ({ value }), WIDE = 4096;
/** uWay: 0 a palette in daylight, 1 only its colours, 2 only the light. Every pixel is the mean of SS x SS spots. */
const MIX = `precision highp float; precision highp int; uniform sampler2D uIds, uNone, uSome, uFull; uniform vec3 uInks[${ROLE_IDS.length + 1}]; uniform ivec2 uAt; uniform int uN, uWay; uniform float uCut; uniform sampler2D uBare, uBare2; uniform int uHand; out vec4 ink; ${FILM}
void main() {
  ivec2 p = (ivec2(gl_FragCoord.xy) - uAt) * uN; vec3 sum = vec3(0.0); float n = 0.0, all = float(uN * uN);
  for (int i = 0; i < 16; i++) { if (i >= uN * uN) break; ivec2 q = p + ivec2(i % uN, i / uN); vec4 k = texelFetch(uIds, q, 0); int id = k.a > 0.9 ? int(k.r * 255.0 + 0.5) : 0; if (id == 0 && uCut > 0.5) continue;
    vec3 b = uInks[id]; n += 1.0; if (uHand > 0) { vec3 o = texelFetch(uBare, q, 0).rgb; o *= o; if (uHand > 1) { vec3 e = texelFetch(uBare2, q, 0).rgb; b = b * clamp(e * e - o, 0.0, 1.0) + o; } else b = o; } if (uWay == 1) { sum += b; continue; } vec3 full = texelFetch(uFull, q, 0).rgb; if (uWay == 2) { sum += min(vec3(dot(full, vec3(0.2126, 0.7152, 0.0722))) / ${GREY}, vec3(1.0)); continue; }
    vec3 none = texelFetch(uNone, q, 0).rgb, some = texelFetch(uSome, q, 0).rgb; const float m = ${MID}; sum += film(max(none * (b - m) * (b - 1.0) / m + some * b * (b - 1.0) / (m * (m - 1.0)) + full * b * (b - m) / (1.0 - m), vec3(0.0))); }
  ink = n > 0.0 ? vec4(code(sum / n), n / all) : vec4(0.0);
}`;

export class Small {
  constructor(v) { this.v = v; this.live = new Map(); this.seen = -1; this.busy = false; }
  /** The one program of its own, made while nobody waits for it. */
  warm() { const { r, light } = this.v, s = new T.Scene(); s.add(new T.Mesh(light.quad.geometry, this.mix)); r.compile(s, light.dark); }
  get mix() { return this.mixer ||= new T.ShaderMaterial({ glslVersion: '300 es', uniforms: { uIds: u(null), uNone: u(null), uSome: u(null), uFull: u(null), uInks: u(Array.from({ length: ROLE_IDS.length + 1 }, () => new T.Color())), uAt: u(new T.Vector2()), uN: u(2), uWay: u(0), uCut: u(0), uBare: u(null), uBare2: u(null), uHand: u(0) }, vertexShader: FULL, fragmentShader: MIX, depthTest: false, depthWrite: false, blending: 0 }); }
  /** Draws with the finished piece as it was printed, without paint and without a light on a part or a building. cut: nothing around the piece. */
  quietly(cut, f) { const { U, r } = this.v, set = { uRoom: cut ? -1 : 1, uSpotOn: 0, uRise: 1, uDrawn: 2, uBrushOn: 0 }, was = Object.keys(set).map(k => [U[k], U[k].value]); for (const k in set) U[k].value = set[k]; try { return f(); } finally { for (const [q, w] of was) q.value = w; U.uAll.value.set(0, 0, 0, 0); r.setRenderTarget(null); } }
  /** The parts and the light of the piece as this camera sees them. levels: how light the plastic is for each picture of the light. hand: also the colours that somebody painted on it, 'free': the paint alone, for a print of any colour, and with its gloss. */
  parts(cam, W, H, levels, hand = false) {
    const { light, U } = this.v, ids = target(W, H, BYTE, { depthBuffer: true }), lit = levels.map(() => target(W, H, light.rich ? HALF : BYTE, { depthBuffer: true })); cam.updateMatrixWorld(); light.clear(ids); light.draw('pick', cam, ids); const free = hand === 'free', make = () => target(W, H, BYTE, { depthBuffer: true }); if (free) U.uBrushOn.value = 1; levels.forEach((l, i) => { U.uAll.value.set(l, l, l, 1); light.quick(cam, lit[i]); }); const bare = hand ? make() : null, bare2 = free ? make() : null; if (bare) { U.uAll.value.set(0, 0, 0, free ? 3 : 2); U.uBrushOn.value = 1; light.quick(cam, bare); if (free) { U.uAll.value.set(1, 1, 1, 3); light.quick(cam, bare2); } U.uBrushOn.value = 0; } return { ids, lit, bare, bare2, drop() { ids.dispose(); bare?.dispose(); bare2?.dispose(); for (const t of lit) t.dispose(); } };
  }
  /** Puts one palette together, into a part of a picture. */
  put(P, to, x, y, w, h, { n = 2, way = 0, cut = false, inks }) {
    const m = this.mix, q = m.uniforms; if (inks) inks.forEach((c, i) => q.uInks.value[i].copy(c)); q.uIds.value = P.ids.texture; q.uNone.value = P.lit[0]?.texture; q.uSome.value = P.lit[1]?.texture || q.uNone.value; q.uFull.value = P.lit.at(-1)?.texture; q.uAt.value.set(x, y); q.uN.value = n; q.uWay.value = way; q.uCut.value = cut ? 1 : 0; q.uBare.value = P.bare?.texture || null; q.uBare2.value = P.bare2?.texture || q.uBare.value; q.uHand.value = P.bare2 ? 2 : P.bare && way === 1 ? 1 : 0; to.viewport.set(x, y, w, h); this.v.light.pass(m, to); q.uIds.value = q.uNone.value = q.uSome.value = q.uFull.value = q.uBare.value = q.uBare2.value = null;
  }
  inks(colors, table) { const own = this.v.colors || {}; return [table, ...ROLE_IDS.map(r => new T.Color(colors[r] || own[r] || '#888888'))]; }
  /** Fetches a whole picture at once, which is much quicker than many small ones, and gives a function that cuts pieces out of it. */
  read(t) { const { width: N, height: M } = t, px = new Uint8Array(N * M * 4); this.v.r.readRenderTargetPixels(t, 0, 0, N, M, px); return (x = 0, y = 0, w = N, h = M) => { const img = new ImageData(w, h); for (let j = 0; j < h; j++) { const o = ((y + h - 1 - j) * N + x) * 4; img.data.set(px.subarray(o, o + w * 4), j * w * 4); } return img; }; }

  // ---------------------------------------------------------------- the same map in other colours
  /** The present map in these colours, as a canvas; w and h in pixels of the page. It is empty at first and gets its picture as soon as the map is there; `canvas.ready` tells when. It also follows when the map changes, as long as it is on the page. view: 'start', 'top', 'side'. cut: nothing around the piece. into: a canvas from an earlier call, for other colours. */
  thumb(colors, w, h, { view = 'start', cut = false, into } = {}) {
    const k = Math.min(2, devicePixelRatio || 1), W = Math.round(w * k), H = Math.round(h * k), c = into || document.createElement('canvas'); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } const job = { c, colors, W, H, view, cut, fresh: true }; c.ready = new Promise(ok => { job.done = ok; }); this.live.set(c, job); return c;
  }
  /** Called with every beat of the view: draws what somebody waits for, once nothing moves any more and the light is soft. */
  step() {
    const { v } = this, { light } = v; if (!this.live.size || this.busy || !v.land || v.lent || v.growing || v.later || v.lift || v.grow.moving) return; if (v.shadow || light.stale || !light.gathered) { if (v.away || !v.size[0]) this.gather(3); return; }
    const anew = this.seen !== v.shapes, jobs = []; for (const j of this.live.values()) { if (!j.fresh && !anew) continue; if (!j.fresh && !j.c.isConnected) { this.live.delete(j.c); continue; } jobs.push(j); } this.seen = v.shapes; if (!jobs.length) return;
    const sets = new Map(); for (const j of jobs) { j.fresh = false; const k = [j.view, j.W, j.H].join(); (sets.get(k) || sets.set(k, []).get(k)).push(j); } this.busy = true; (async () => { for (const l of sets.values()) await this.sheet(l); })().catch(e => { if (!light.gl.isContextLost()) console.error(e); }).finally(() => { this.busy = false; });
  }
  /** Where the view itself is not to be seen, nothing else makes the light soft. */
  gather(n) { const { v } = this, { light } = v; if (v.shadow || light.stale) { v.shadow = false; light.prepare(); } for (let i = 0; i < n && !light.gathered; i++) light.more(); v.r.setRenderTarget(null); }
  async sheet(jobs) {
    const { v } = this, { view, W, H } = jobs[0], n = W * H > 60000 ? 2 : 3, key = [view, W, H, v.shapes, v.lay.full, v.apart].join(), cols = Math.min(jobs.length, Math.floor(WIDE / W)), rows = Math.ceil(jobs.length / cols), out = target(cols * W, rows * H, BYTE);
    try {
      if (this.kept?.key !== key) { this.kept?.drop(); const cam = new T.PerspectiveCamera(v.cam.fov, W / H, 1, 6000), q = v.place(view, { size: [W, H], margin: null, spin: false, fill: 0.97 }); cam.up.set(0, 0, 1); cam.position.copy(q.pos); cam.lookAt(q.goal); v.lens(cam, q.dist); this.kept = Object.assign(this.quietly(false, () => this.parts(cam, W * n, H * n, [0, MID, 1])), { key }); }
      jobs.forEach((j, i) => this.put(this.kept, out, i % cols * W, Math.floor(i / cols) * H, W, H, { n, cut: j.cut, inks: this.inks(j.colors, v.studio(j.colors).table) })); v.r.setRenderTarget(null); await settled(v.light.gl);
      if (!v.light.gl.isContextLost()) { const cut = this.read(out); jobs.forEach((j, i) => { if (j.c.width === W && j.c.height === H) j.c.getContext('2d').putImageData(cut(i % cols * W, Math.floor(i / cols) * H, W, H), 0, 0); }); }
    } finally { out.dispose(); for (const j of jobs) j.done(j.c); }
  }

  // ---------------------------------------------------------------- the same map, painted by hand
  /**
   * The present map as somebody would paint it, w and h in pixels of the page: a canvas, or null when nobody wants it any more. plan: what the worker made of it, colors: those of the print below.
   * It is made in small steps, so that the page never stands still; go() says before each of them whether somebody still wants it. view, at, near: where from, as in place() of viewer.js. upto: only the first steps of the painting.
   */
  painted(...what) { const one = (this.turn || Promise.resolve()).then(() => this.paint(...what)); this.turn = one.catch(() => {}); return one; }      // one after the other, because there is only one easel for them
  async paint(plan, colors, w, h, { view = 'start', at, near, fill = 0.97, go = () => true, own = [], upto } = {}) {
    const { v } = this, { light } = v, nap = () => new Promise(ok => { setTimeout(ok, 90); requestAnimationFrame(() => ok()); }), k = Math.min(2, devicePixelRatio || 1), W = Math.round(w * k), H = Math.round(h * k), n = W * H > 60000 ? 2 : 3; await v.prime(); if (!v.land || !go()) return null;
    const E = this.easel ||= new Easel(v.r, v.few ? 1024 : 1536), p = E.begin(plan, own, upto); do { await nap(); if (!v.land || !go()) { E.end(); return null; } } while (E.next()); if (v.shadow || light.stale || !light.gathered) this.gather(1e4); const out = target(W, H, BYTE);
    try {
      const cam = new T.PerspectiveCamera(v.cam.fov, W / H, 1, 6000), q = v.place(view, { at, near, size: [W, H], margin: null, spin: false, fill }); cam.up.set(0, 0, 1); cam.position.copy(q.pos); cam.lookAt(q.goal); v.lens(cam, q.dist); const P = v.dressed(p, () => this.quietly(false, () => this.parts(cam, W * n, H * n, [0, MID, 1], 'free'))); this.put(P, out, 0, 0, W, H, { n, inks: this.inks(colors, v.studio(colors).table) }); P.drop(); v.r.setRenderTarget(null); await settled(light.gl); if (light.gl.isContextLost()) return null;
      const c = Object.assign(document.createElement('canvas'), { width: W, height: H }); c.getContext('2d').putImageData(this.read(out)(), 0, 0); return c;
    } finally { out.dispose(); }
  }
  /** Nobody asks for painted pictures for now: what they needed is given back. */
  rest() { this.easel?.free(); this.easel = null; }

  // ---------------------------------------------------------------- from straight above
  /**
   * The piece from straight above: { w, h, box: [x0, y0, x1, y1] in mm, colours: a canvas with the pure colours of the plastic, clear outside, light: a canvas in grey (255: a level face in the open), heights: mm above the table, the first row is north, -1 outside, top, outer: the outline in mm }.
   * Everything is drawn before the first wait, so it also works inside lend(). lit: false leaves the light out, which is quicker while a map is still being built.
   */
  async above({ px = 1024, lit = true } = {}) {
    const { v } = this, { light, r, lay } = v, [x0, y0, x1, y1] = lay.full, k = px / Math.max(x1 - x0, y1 - y0), w = Math.round((x1 - x0) * k), h = Math.round((y1 - y0) * k), n = Math.max(w, h) * 2 <= Math.min(WIDE, r.capabilities.maxTextureSize) ? 2 : 1, cam = new T.OrthographicCamera((x0 - x1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, (y0 - y1) / 2, 1, 3000), one = target(w, h, BYTE, { depthBuffer: true }), a = target(w, h, BYTE), b = target(w, h, BYTE); cam.position.set((x0 + x1) / 2, (y0 + y1) / 2, 1500); cam.updateMatrixWorld();
    try {
      if (!v.lent) { v.grow.finish(); v.dry(); } const { worn } = v; this.quietly(true, () => { if (lit) this.gather(1e4); const P = this.parts(cam, w * n, h * n, lit ? [GREY] : [], worn); light.clear(one); light.draw('pick', cam, one); this.put(P, a, 0, 0, w, h, { n, way: 1, cut: true, inks: this.inks(v.colors || {}, new T.Color()) }); if (lit) this.put(P, b, 0, 0, w, h, { n, way: 2, cut: true }); P.drop(); }); const outer = lay.outer, box = lay.full.slice(); await settled(light.gl); if (light.gl.isContextLost()) throw new Error('lost');
      const [colours, shade] = [a, b].map(t => { const c = Object.assign(document.createElement('canvas'), { width: w, height: h }); c.getContext('2d').putImageData(this.read(t)(), 0, 0); return c; }), D = this.read(one)().data, heights = new Float32Array(w * h); let top = 0; for (let i = 0, o = 0; i < heights.length; i++, o += 4) { const z = D[o + 3] > 230 ? (D[o + 1] & 127) + D[o + 2] / 255 : -1; heights[i] = z; if (z > top) top = z; } return { w, h, box, colours, light: shade, heights, top, outer };
    } finally { one.dispose(); a.dispose(); b.dispose(); }
  }
  free() { this.rest(); this.kept?.drop(); this.kept = null; this.live.clear(); this.mixer?.dispose(); this.mixer = null; }
}
