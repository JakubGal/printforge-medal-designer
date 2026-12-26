// The 3D view. Shows the piece as it comes off the printer, down to the single layers.
import * as T from '../../vendor/three.js';
import { ROLE_IDS } from '../core/design.js';
import { tx } from './lang.js';
import { within } from '../core/terrain.js';
import { peaks } from '../core/geo.js';

const WATER = ROLE_IDS.indexOf('water') + 1, still = matchMedia('(prefers-reduced-motion: reduce)');

/** The building in the spotlight: uSpot holds the distance to its outline, uSpotPx how many mm a pixel shows there. The line is a few pixels wide from near and far, with a dark edge that keeps it visible on every colour. uSpotFor: 1 on the ground and on houses, 2 on marked buildings, 0 on names and frames, which may stand above the spot. uSpotFlat: only the ground, for a bridge with houses on it. */
const SPOT = `if (uSpotOn * uSpotFor > 0.0 && uSpotFlat * uBuilt < 1.0) { vec2 sq = (vAt.xy - uSpotAt.xy) / uSpotAt.zw; if (min(sq.x, sq.y) > 0.0 && max(sq.x, sq.y) < 1.0) {
          float level = uSpotFor > 1.5 ? 0.0 : smoothstep(0.3, 0.6, abs(normalize(cross(dFdx(vAt), dFdy(vAt))).z));      // the line lies on the ground and on the roofs of a block of houses, but does not run up walls, and a marked building has its own colour
          float sd = (texture2D(uSpot, sq).r - 0.5) * 2.0 * uSpotReach / uSpotPx, line = level * (1.0 - smoothstep(0.9, 1.5, abs(sd - 2.3))), edge = level * (1.0 - smoothstep(0.5, 1.2, abs(sd - 4.4))), inner = 1.0 - smoothstep(0.0, 0.8, sd - 3.0 * (1.0 - level)), halo = sd > 0.0 ? 0.3 * level * exp(-sd / 5.0) : 0.0;
          diffuseColor.rgb = mix(mix(diffuseColor.rgb, uSpotInk, max(inner * uSpotLit, halo)), vec3(0.02), edge * 0.55); diffuseColor.rgb = mix(diffuseColor.rgb, uSpotInk, line); totalEmissiveRadiance += uSpotInk * (line * 0.42 + inner * uSpotLit * 0.3); } }`;
/** Below this agreement between the soft and the true direction of a face, an edge of the resin stays sharp. */
const CREASE = { ground: '0.9', trees: '0.45' };
const MARK = ROLE_IDS.indexOf('mark') + 1;
/** Adds print layers, the colour map of the ground and picking to a standard material. resin: 'ground', 'houses', 'trees' or 'letters' of a resin map, which has no visible layers. */
function plastic(mat, U, { land = 0, role = 0, resin = '', built = resin === 'houses' } = {}) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U); s.uniforms.uRole = { value: role }; s.uniforms.uBuilt = { value: built ? 128 : 0 }; s.uniforms.uSpotFor = { value: role === MARK || resin === 'stand' ? 2 : land || built || resin === 'ground' ? 1 : 0 }; const dark = resin === 'houses'; if (resin) s.uniforms.uLines = { value: 0 };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; uniform float uRise; uniform float uFloor; uniform float uDrop;' + (dark ? ' attribute float deep; varying float vDeep;' : ''))
      .replace('#include <begin_vertex>', `${dark ? 'vDeep = deep; ' : ''}vec3 transformed = vec3(position); vAt = (modelMatrix * vec4(position, 1.0)).xyz; ${land === 2 ? 'transformed.z -= uDrop; vAt.z -= uDrop;' : ''} transformed.z = uFloor + (transformed.z - uFloor) * (transformed.z > uFloor ? uRise : 1.0);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vAt; uniform float uLayer; uniform float uLines; uniform float uRole; uniform float uBuilt; uniform float uPick; uniform float uHot; uniform float uGlow;${dark ? ' varying float vDeep;' : ''}
      uniform sampler2D uSpot; uniform vec4 uSpotAt; uniform float uSpotOn; uniform float uSpotFlat; uniform float uSpotFor; uniform float uSpotLit; uniform float uSpotPx; uniform float uSpotReach; uniform vec3 uSpotInk;
      ${land ? `uniform sampler2D uPaint; uniform sampler2D uInk; uniform vec3 uPal[${ROLE_IDS.length + 1}]; uniform vec4 uMap; uniform ivec2 uSize;
      int spot(ivec2 i) { return int(texelFetch(uPaint, clamp(i, ivec2(0), uSize - 1), 0).r * 255.0 + 0.5); }
      vec4 bell(float f) { float g = 1.0 - f; return vec4(g * g * g, 3.0 * f * f * f - 6.0 * f * f + 4.0, 3.0 * g * g * g - 6.0 * g * g + 4.0, f * f * f) / 6.0; }
      // The map is stored as small squares. Close up, each spot takes the colour that wins around it, which gives smooth outlines.
      vec3 inkAt(vec2 pq, float reach, out int here) {
        vec2 q = pq - 0.5, b = floor(q), f = q - b; ivec2 o = ivec2(b); int n = spot(o); here = n; vec3 ink = uPal[n];
        if (n != spot(o + ivec2(1, 0)) || n != spot(o + ivec2(0, 1)) || n != spot(o + ivec2(1, 1))) {
        vec4 wx = bell(f.x), wy = bell(f.y); int id[16]; float w[16]; for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) { id[j * 4 + i] = spot(o + ivec2(i - 1, j - 1)); w[j * 4 + i] = wx[i] * wy[j]; }
        float most = 0.0, next = 0.0; int a = n, c = n;
        for (int i = 0; i < 16; i++) { bool seen = false; float s = 0.0; for (int j = 0; j < 16; j++) if (id[j] == id[i]) { if (j < i) { seen = true; break; } s += w[j]; } if (seen) continue; if (s > most) { next = most; c = a; most = s; a = id[i]; } else if (s > next) { next = s; c = id[i]; } }
        here = a; ink = mix(uPal[c], uPal[a], clamp(0.5 + (most - next) / 1.33 / max(reach, 1e-4), 0.0, 1.0)); }
        return ink;
      }` : ''}`)
      .replace('#include <color_fragment>', land ? `
        vec2 pq = (vAt.xy - uMap.xy) / uMap.z, dx = dFdx(pq), dy = dFdy(pq); float reach = sqrt(max(dot(dx, dx), dot(dy, dy))); int here; vec3 ink = inkAt(pq, reach, here); if ((here == ${WATER}) != ${land === 2}) discard;
        ${land === 2 ? `ink = uPal[${WATER}];` : 'vec2 sz = vec2(uSize); ink = mix(ink, textureGrad(uInk, pq / sz, dx / sz, dy / sz).rgb, smoothstep(0.8, 1.5, reach));'}
        diffuseColor.rgb = ink; if (float(here) == uHot) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), 0.5 * uGlow); ${SPOT}` : `#include <color_fragment>\n ${dark ? 'diffuseColor.rgb *= 1.0 - 0.55 * vDeep;' : ''} if (uRole == uHot) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), 0.5 * uGlow); ${SPOT}`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>${CREASE[resin] ? `\n { vec3 fn = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); if (dot(normal, fn) < ${CREASE[resin]}) normal = fn; }` : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 nw = normalize((vec4(normal, 0.0) * viewMatrix).xyz); float lh = vAt.z / uLayer, dh = fwidth(lh), k = (1.0 - smoothstep(0.24, 0.62, dh)) * uLines, m = length(nw.xy);
          if (m > 0.012) { if (k > 0.001) {
            float f = fract(lh), r = m / (m + abs(nw.z)), sf = smoothstep(1.0 - r - dh, 1.0 - r + dh, f), t = clamp((f - 1.0 + r) / max(r, 0.02), 0.0, 1.0);
            vec3 side = normalize(vec3(nw.xy / m, (t - 0.45) * 1.35)); nw = normalize(mix(nw, normalize(mix(vec3(0.0, 0.0, 1.0), side, sf)), k * mix(0.28, 0.8, smoothstep(0.05, 0.35, m)))); } }
          else { float u = (vAt.x + vAt.y) * 0.7071 / (uLayer * 2.1), kl = (1.0 - smoothstep(0.2, 0.55, fwidth(u))) * uLines; nw = normalize(nw + vec3(0.7071, 0.7071, 0.0) * (fract(u) - 0.5) * 0.17 * kl); }
          normal = normalize((viewMatrix * vec4(nw, 0.0)).xyz); }`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>\n if (uPick > 0.5) { float zq = clamp(vAt.z, 0.0, 127.99); gl_FragColor = vec4(${land ? 'float(here)' : 'uRole'} / 255.0, (floor(zq) + uBuilt) / 255.0, fract(zq), 1.0); }`);      // the part, its height, and whether it is a house: see peek()
  };
  mat.customProgramCacheKey = () => 'print' + land + resin; return mat;
}
const geometry = (m, normals) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(m.pos, 3)); g.setIndex(new T.BufferAttribute(m.tri, 1)); if (normals) g.computeVertexNormals(); return g; };

export class Viewer {
  constructor(box, on = {}) {
    this.box = box; this.on = on; this.U = { uLayer: { value: 0.2 }, uLines: { value: 1 }, uRise: { value: 1 }, uFloor: { value: 4 }, uDrop: { value: 0 }, uPick: { value: 0 }, uHot: { value: -1 }, uGlow: { value: 0 }, uPaint: { value: null }, uInk: { value: null }, uPal: { value: Array.from({ length: ROLE_IDS.length + 1 }, () => new T.Color('#888')) }, uMap: { value: new T.Vector4(0, 0, 1, 0) }, uSize: { value: new T.Vector2(1, 1) }, uSpot: { value: null }, uSpotAt: { value: new T.Vector4(0, 0, 1, 1) }, uSpotOn: { value: 0 }, uSpotFlat: { value: 0 }, uSpotLit: { value: 0 }, uSpotPx: { value: 1 }, uSpotReach: { value: 1 }, uSpotInk: { value: new T.Color('#ffcb05') } };
    const r = this.r = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: false }); r.outputColorSpace = T.SRGBColorSpace; r.toneMapping = T.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.shadowMap.autoUpdate = false; box.append(r.domElement);
    const el = this.el = r.domElement; el.tabIndex = 0; el.setAttribute('role', 'img'); el.setAttribute('aria-label', tx('3D view of your map. Drag to turn it, pinch or scroll to zoom.'));
    this.scene = new T.Scene(); const cam = this.cam = new T.PerspectiveCamera(26, 1, 5, 6000); cam.up.set(0, 0, 1); cam.position.set(-120, -420, 420);
    this.scene.add(new T.HemisphereLight('#ffffff', '#a9a8a4', 1.12)); const sun = this.sun = new T.DirectionalLight('#fffaf0', 2.15); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 2.2; this.scene.add(sun, sun.target);
    const fill = new T.DirectionalLight('#e6efff', 0.35); fill.position.set(300, -400, 260); this.scene.add(fill);
    this.under = new T.DirectionalLight('#ffffff', 0); this.under.position.set(-260, 340, -420); this.scene.add(this.under); // for the back, which no other light reaches
    const pm = new T.PMREMGenerator(r); this.scene.environment = pm.fromScene(new T.RoomEnvironment(), 0.05).texture; this.scene.environmentIntensity = 0.22;
    this.table = new T.Mesh(new T.PlaneGeometry(4000, 4000), new T.ShadowMaterial({ opacity: 0.2 })); this.table.receiveShadow = true; this.table.position.z = -0.05; this.scene.add(this.table);
    const c = this.ctl = new T.OrbitControls(cam, el); c.enableDamping = true; c.dampingFactor = 0.09; c.maxPolarAngle = 1.5; c.minDistance = 25; c.zoomToCursor = true; c.addEventListener('change', () => this.draw());
    c.addEventListener('start', () => { this.spin = false; this.hold(); this.on.touch?.(); });
    this.g = {}; for (const k of ['land', 'route', 'names', 'city', 'frame', 'back', 'resin']) this.scene.add(this.g[k] = new T.Group()); this.apart = 0;
    this.mats = new Map(); this.nameGroups = new Map(); this.items = []; this.texts = []; this.lay = null; this.spin = false; this.dirty = true; this.size = [0, 0];
    new ResizeObserver(() => this.resize()).observe(box); this.resize(); this.pointer(); const loop = t => { requestAnimationFrame(loop); this.tick(t); }; requestAnimationFrame(loop);
    el.addEventListener('webglcontextlost', e => { e.preventDefault(); on.lost?.(); });
  }
  resize() { const w = Math.max(1, this.box.clientWidth), h = Math.max(1, this.box.clientHeight); this.r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); this.r.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.size = [w, h]; this.margin = this.on.margin?.(w, h); if (this.lay && !this.moved) { const up = this.raised; this.view(up ? 'top' : 'start', 0); this.raised = up; } this.draw(); }
  /** `moved`: the person turned the piece. `raised`: the page looks from above for a moment, to show a text that the ground hides. */
  get moved() { return this.byHand; } set moved(v) { this.byHand = v; this.raised = false; }
  draw() { this.dirty = true; }
  /** The hand wins over a moving camera (only the turn to the back runs to its end). */
  hold() { if (this.anim && !this.anim.end) this.anim = null; }
  tick(t) {
    const dt = Math.min(0.05, (t - (this.t || t)) / 1000); this.t = t;
    if (this.anim) { const a = this.anim, f = Math.min(1, (t - a.t0) / a.ms), e = 1 - (1 - f) ** 3; a.step(e); this.dirty = true; if (f >= 1) { this.anim = null; a.end?.(); } }
    if (this.rise) { const f = Math.min(1, (t - this.rise) / 1100), e = 1 - (1 - f) ** 4; this.U.uRise.value = 0.02 + 0.98 * e; this.sun.shadow.intensity = 0; this.dirty = true; if (f >= 1) { this.rise = 0; this.shadow = true; this.fade = t; } }
    else if (this.fade) { const f = Math.min(1, (t - this.fade) / 300); this.sun.shadow.intensity = f; this.dirty = true; if (f >= 1) this.fade = 0; }
    if (this.lift) { const f = Math.min(1, (t - this.lift.t0) / this.lift.ms); this.spread(this.lift.from + (this.lift.to - this.lift.from) * f * f * (3 - 2 * f)); if (f >= 1) this.lift = null; }
    if (this.glow) { const f = Math.min(1, (t - this.glow) / 1100); this.U.uGlow.value = 1 - f * f; this.dirty = true; if (f >= 1) { this.glow = 0; this.U.uHot.value = -1; } }
    if (this.spin && !this.drag) { const p = this.cam.position.clone().sub(this.ctl.target); p.applyAxisAngle(this.cam.up, dt * 0.11); this.cam.position.copy(p.add(this.ctl.target)); this.dirty = true; }
    if (this.flash) { const f = Math.min(1, (t - this.flash) / 1000); this.U.uSpotLit.value = this.warm + 0.6 * (1 - f) ** 2; this.dirty = true; if (f >= 1) this.flash = 0; }
    this.ctl.update(); if (!this.dirty || document.hidden) return; this.dirty = false; this.under.intensity = this.cam.position.z < 0 ? 1.9 : 0; if (this.lit) this.aim();
    if (this.shadow && !this.rise) { this.r.shadowMap.needsUpdate = true; this.shadow = false; }
    this.r.render(this.scene, this.cam);
  }
  /** The plastic of one part. `shade` below 1 is for the floor of cut-in letters: darker, or lighter on dark plastic, so they can be read. */
  material(role, shade = 1, hole = false, built = false) {
    const k = (shade === 1 ? role : role + shade) + (built ? ' built' : ''); if (!this.mats.has(k)) { const m = plastic(new T.MeshStandardMaterial({ roughness: 0.62, metalness: 0, flatShading: true }), this.U, { role: ROLE_IDS.indexOf(role) + 1, built }); m.userData = { role, shade, hole }; this.mats.set(k, m); this.tint(m); }
    return this.mats.get(k);
  }
  /** What a resin printer makes: no layers to be seen, soft ground, crisp houses with darker windows. */
  cast(kind) { const k = 'resin ' + kind; if (!this.mats.has(k)) { const m = plastic(new T.MeshStandardMaterial({ roughness: 0.5, metalness: 0, flatShading: !CREASE[kind] }), this.U, { role: ROLE_IDS.indexOf('resin') + 1, resin: kind, built: kind === 'houses' || kind === 'stand' }); m.userData = { role: 'resin', shade: 1 }; this.mats.set(k, m); this.tint(m); } return this.mats.get(k); }
  tint(m) { const { role, shade, hole } = m.userData, c = m.color.set(this.colors?.[role] || '#888888'); if (shade !== 1) { if (!hole && c.r + c.g + c.b < 0.42) c.lerp(new T.Color('#ffffff'), (1 - shade) * 0.55); else c.multiplyScalar(shade * shade); } }
  fill(k, meshes) { const g = this.g[k]; for (const c of [...g.children]) { c.traverse(o => o.geometry?.dispose()); g.remove(c); } for (const m of meshes) g.add(m); this.shadow = true; this.draw(); }
  mesh(m, role, built = role === 'mark') { const o = new T.Mesh(geometry(m), role === 'resin' ? this.cast(built ? 'stand' : 'letters') : this.material(role, m.shade, m.hole, built)); o.castShadow = o.receiveShadow = true; return o; }

  /** Another map is coming: the old one leaves at once, so nobody takes it for the new one. */
  clear() { for (const k in this.g) this.fill(k, []); this.nameGroups.clear(); this.items = []; this.lay = this.land = null; this.key = ''; this.shown = this.moved = false; this.rise = this.fade = this.apart = 0; this.anim = this.lift = null; this.whole(false); this.spotlight(null); }
  setLayout(v) {
    const was = this.lay, key = JSON.stringify([v.shape, v.full.map(Math.round)]); this.lay = v; this.U.uLayer.value = v.layer; this.U.uFloor.value = v.levels.rim || 0.01; if (this.key !== key) { this.key = key; this.moved = false; this.view('start', was ? 500 : 0); this.lights(); }
  }
  lights() { const [x0, y0, x1, y1] = this.lay.full, r = Math.hypot(x1 - x0, y1 - y0) / 2 + 20, s = this.sun; s.position.set(-0.62 * r * 3, 0.55 * r * 3, 0.86 * r * 3); const c = s.shadow.camera; c.left = c.bottom = -r; c.right = c.top = r; c.near = r; c.far = r * 6; c.updateProjectionMatrix(); s.shadow.normalBias = r / 420; s.shadow.bias = -0.0004; this.ctl.maxDistance = r * 14; this.shadow = true; }
  /** A resin map is first shown as its bare ground, then as what comes out of the printer: true once that is there. */
  whole(on) { on = on && !!this.g.resin.children.length; for (const k of ['land', 'route', 'city']) this.g[k].visible = !on; this.g.resin.visible = on; const base = this.g.back.children[0]; if (base) base.visible = !on || !!this.lay?.levels.rim; this.spread(on ? this.apart : 0); }      // without a frame, the map brings its own back
  setResin(v) {
    const list = []; if (v) {
      for (const m of v.body) { const g = geometry(m, !!CREASE[m.kind]); if (m.deep) g.setAttribute('deep', new T.BufferAttribute(m.deep, 1)); const o = new T.Mesh(g, this.cast(m.kind)); o.castShadow = o.receiveShadow = true; list.push(o); }
      const own = new T.Group(); own.userData.up = 13; for (const p of v.parts) own.add(this.mesh(p, p.role)); list.push(own);
    } this.fill('resin', list); this.whole(!!v);
  }
  /** Takes a resin map apart, or puts it together again: the map comes out of its frame, and the coloured parts out of the map. */
  open(on = this.apart < 0.5, ms = 900) { if (still.matches) ms = 1; this.lift = { t0: performance.now(), ms, from: this.apart, to: on ? 1 : 0 }; if (!this.moved) { const now = this.apart; this.apart = on ? 1 : 0; this.view('start', ms); this.apart = now; } this.draw(); return on; }
  spread(v) {
    if (this.g.resin.visible) this.apart = v; const base = this.lay?.levels.rim ? 11 : 0; for (const o of this.g.resin.children) o.position.z = v * (base + (o.userData.up || 0)); for (const o of this.nameGroups.values()) o.position.z = v * (base + (o.userData.up || 0)); this.shadow = true; this.draw();
  }
  setLand(v) {
    this.whole(false); this.land = v; const { tin, paint } = v, pos = new Float32Array(tin.n * 3); for (let i = 0; i < tin.n; i++) { pos[i * 3] = tin.x[i]; pos[i * 3 + 1] = tin.y[i]; pos[i * 3 + 2] = tin.z[i]; }
    this.U.uPaint.value?.dispose(); const tx = new T.DataTexture(paint.data, paint.W, paint.H, T.RedFormat, T.UnsignedByteType); tx.unpackAlignment = 1; tx.minFilter = tx.magFilter = T.NearestFilter; tx.needsUpdate = true; this.U.uPaint.value = tx; this.U.uMap.value.set(paint.x0, paint.y0, paint.px, 0); this.U.uSize.value = new T.Vector2(paint.W, paint.H); this.U.uDrop.value = v.waterDrop; this.printInk();
    const geo = geometry({ pos, tri: tin.tri }, !this.facets), make = land => plastic(new T.MeshStandardMaterial({ roughness: land === 2 ? 0.34 : 0.7, flatShading: !!this.facets }), this.U, { land }), top = new T.Mesh(geo, make(1)); top.castShadow = top.receiveShadow = true; const list = [top];
    if (v.banks) { const w = new T.Mesh(geo, make(2)); w.receiveShadow = true; const b = this.mesh(v.banks, v.walls[0].role); b.castShadow = false; b.material = this.material(v.walls[0].role); list.push(w, b); }
    for (const m of v.walls) list.push(this.mesh(m, m.role)); this.fill('land', list);
    if (!this.shown) { if (!this.moved && this.lay) this.view('start', this.spin ? 0 : 700); this.shown = true; if (!still.matches) { this.rise = performance.now(); this.U.uRise.value = 0.02; } }
  }
  setRoute(m) { this.fill('route', m ? [this.mesh(m, 'route')] : []); }
  setCity(v) { this.fill('city', v ? v.meshes.map(m => this.mesh(m, m.role, true)) : []); this.growing = false; this.room(v?.meshes); }
  /** Steps back when towers would stand out of the picture, unless somebody already turned the piece. */
  room(meshes = []) { const was = this.tall || 0; this.tops = this.lay && meshes.length ? peaks(meshes, this.lay.full, (this.lay.levels.rim || 5) + 8) : []; this.tall = Math.max(0, ...this.tops.map(p => p[2])); if (Math.abs(this.tall - was) > 5 && this.shown && !this.moved && !this.raised && !this.below && !this.spin) this.view('start', 600); }
  /** Some more blocks of a city that is still being built. */
  addCity(meshes) { if (!this.growing) { this.fill('city', []); this.growing = true; } for (const m of meshes) this.g.city.add(this.mesh(m, m.role, true)); this.shadow = true; this.draw(); }
  setBack(v) { this.fill('back', v.meshes.map(m => this.mesh(m, m.role))); }
  setFrame(v) { this.texts = v.texts; this.fill('frame', v.meshes.map(m => this.mesh(m, m.role))); }
  setNames(v) { this.items = v.items; this.nameGroups.clear(); const signs = this.lay?.resin?.glue.includes('names'); this.fill('names', v.items.map((it, i) => { const g = new T.Group(); g.userData.up = it.plate && signs ? 22 : 0; v.meshes[i].forEach((m, k) => { const o = this.mesh(m, m.role); o.userData.mark = it.at && k === v.meshes[i].length - 1 && v.meshes[i].length > 1 && m.pos.length < 1300 && !it.plate; g.add(o); }); this.nameGroups.set(it.id, g); return g; })); if (this.apart) this.spread(this.apart); }
  setColors(colors) { this.colors = colors; ROLE_IDS.forEach((r, i) => { this.U.uPal.value[i + 1].set(colors[r]); }); for (const m of this.mats.values()) this.tint(m); this.printInk(); this.draw(); }
  /** The coloured map as a picture with smaller copies, so far away views stay calm. */
  printInk() {
    const [W, H] = [this.U.uSize.value.x, this.U.uSize.value.y]; if (!this.U.uPaint.value || W < 2) return; let q = this.inkjet;
    if (!q) { const m = new T.ShaderMaterial({ uniforms: { uPaint: this.U.uPaint, uPal: this.U.uPal }, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: `uniform sampler2D uPaint; uniform vec3 uPal[${ROLE_IDS.length + 1}]; void main() { gl_FragColor = vec4(uPal[int(texelFetch(uPaint, ivec2(gl_FragCoord.xy), 0).r * 255.0 + 0.5)], 1.0); }`, depthTest: false, depthWrite: false }); q = this.inkjet = { scene: new T.Scene(), cam: new T.OrthographicCamera(-1, 1, 1, -1, 0, 1) }; const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), m); mesh.frustumCulled = false; q.scene.add(mesh); }
    if (!q.target || q.target.width !== W || q.target.height !== H) { q.target?.dispose(); q.target = new T.WebGLRenderTarget(W, H, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, anisotropy: Math.min(8, this.r.capabilities.getMaxAnisotropy()), colorSpace: T.SRGBColorSpace, depthBuffer: false }); }
    const auto = this.r.shadowMap.needsUpdate; this.r.shadowMap.needsUpdate = false; this.r.setRenderTarget(q.target); this.r.render(q.scene, q.cam); this.r.setRenderTarget(null); this.r.shadowMap.needsUpdate = auto; this.U.uInk.value = q.target.texture;
  }
  /** Lights a part up for a moment, so people see what they are about to change. */
  highlight(role) { if (role) { this.U.uHot.value = ROLE_IDS.indexOf(role) + 1; this.glow = performance.now(); } else { this.U.uHot.value = -1; this.glow = 0; } this.draw(); }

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

  /** Moves the camera: 'start', 'top', 'side', 'back', or a close look at a point. */
  view(name, ms = 600, at, near) {
    if (!this.lay) return; this.raised = false; const [x0, y0, x1, y1] = this.lay.full, w = x1 - x0, h = y1 - y0, mid = new T.Vector3((x0 + x1) / 2, (y0 + y1) / 2, 3), tall = this.cam.aspect < 1, tilt = { start: tall ? 58 : 50, top: 89.9, side: 14, close: 42, back: -70 }[name] * Math.PI / 180, az = { start: -14, top: 0, side: -18, close: -24, back: 180 }[name] * Math.PI / 180, turn = this.below || name === 'back'; this.below = name === 'back'; this.ctl.maxPolarAngle = turn ? Math.PI - 0.03 : 1.5;
    const close = name === 'close', dir = new T.Vector3(Math.sin(az) * Math.cos(tilt), -Math.cos(az) * Math.cos(tilt), Math.sin(tilt)), goal = close && at ? new T.Vector3(at[0], at[1], at[2] ?? 6) : mid, f = Math.tan(this.cam.fov * Math.PI / 360); let dist = close ? near || Math.max(70, Math.max(w, h) * 0.42) : Math.max(w, h) * 2.4;
    if (!close) {
      // outline corners as the camera sees them, moved and scaled into the free part of the stage
      const turning = this.spin && name === 'start', r = Math.hypot(w, h) / 2 * (this.lay.shape === 'hexagon' ? 0.87 : this.lay.shape === 'circle' ? 0.71 : 1), P = turning ? Array.from({ length: 24 }, (_, i) => [mid.x + r * Math.cos(i * Math.PI / 12), mid.y + r * Math.sin(i * Math.PI / 12)]) : this.lay.outer, top = (this.land?.top || 14) + this.apart * 34, [W, H] = this.size, m = this.margin || { t: 0, r: 0, b: 0, l: 0 }, fx = 1 - (m.l + m.r) / W, fy = 1 - (m.t + m.b) / H, ox = (m.l - m.r) / W, oy = (m.b - m.t) / H, right = new T.Vector3(Math.cos(az), Math.sin(az), 0), up = new T.Vector3().crossVectors(dir, right);
      const all = P.flatMap(p => [0, turning ? 6 : name === 'back' ? 3 : top * 0.7].map(z => [p[0], p[1], z])); if (name !== 'back') for (const [x, y, z] of this.tops || []) { const R = Math.hypot(x - mid.x, y - mid.y); all.push(...(turning ? Array.from({ length: 12 }, (_, i) => [mid.x + R * Math.cos(i * Math.PI / 6), mid.y + R * Math.sin(i * Math.PI / 6), z]) : [[x, y, z + this.apart * 24]])); }
      for (let k = 0; k < 7; k++) {
        const eye = goal.clone().addScaledVector(dir, dist); let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const p of all) { const q = new T.Vector3(...p).sub(eye), d = -q.dot(dir), x = q.dot(right) / d / f / this.cam.aspect, y = q.dot(up) / d / f; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        const s = Math.max((x1 - x0) / 2 / (fx * 0.93), (y1 - y0) / 2 / (fy * 0.93)), cx = (x0 + x1) / 2 - ox, cy = (y0 + y1) / 2 - oy; goal.addScaledVector(right, cx * f * this.cam.aspect * dist).addScaledVector(up, cy * f * dist); dist *= s;
      }
    }
    const pos = goal.clone().addScaledVector(dir, dist); this.cam.near = Math.max(1, dist * 0.02); this.cam.far = dist * 12 + 2000; this.cam.updateProjectionMatrix();
    if (!ms || still.matches) { this.anim = null; this.ctl.target.copy(goal); this.cam.position.copy(pos); if (!this.below) this.ctl.maxPolarAngle = 1.5; this.draw(); return; }
    const a = this.ctl.target.clone(), b = this.cam.position.clone(); this.spin = false;
    if (turn) { // around the piece and under it, or back up again
      const from = b.clone().sub(a), to = pos.clone().sub(goal), r0 = from.length(), r1 = to.length(), t0 = Math.asin(from.z / r0), t1 = Math.asin(to.z / r1), z0 = Math.atan2(from.y, from.x); let dz = Math.atan2(to.y, to.x) - z0; dz = ((dz % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
      this.anim = { t0: performance.now(), ms: Math.max(ms, 900), end: () => { if (!this.below) this.ctl.maxPolarAngle = 1.5; }, step: e => { const t = t0 + (t1 - t0) * e, z = z0 + dz * e, r = r0 + (r1 - r0) * e; this.ctl.target.lerpVectors(a, goal, e); this.cam.position.set(Math.cos(z) * Math.cos(t), Math.sin(z) * Math.cos(t), Math.sin(t)).multiplyScalar(r).add(this.ctl.target); } }; return;
    }
    this.anim = { t0: performance.now(), ms, step: e => { this.ctl.target.lerpVectors(a, goal, e); this.cam.position.lerpVectors(b, pos, e); } };
  }

  // ---------------------------------------------------------------- pointing at things
  ray(e) { const b = this.el.getBoundingClientRect(), r = new T.Raycaster(); r.setFromCamera(new T.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), this.cam); return r.ray; }
  onPlane(ray, z) { const t = (z - ray.origin.z) / ray.direction.z; return t > 0 ? [ray.origin.x + ray.direction.x * t, ray.origin.y + ray.direction.y * t] : null; }
  heightAt(x, y) { const G = this.land.grid, u = (x - G.x0) / G.g, v = (y - G.y0) / G.g; if (u < 0 || v < 0 || u >= G.nx - 1 || v >= G.ny - 1) return -1; const i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * G.nx + i; return (G.Z[o] * (1 - a) + G.Z[o + 1] * a) * (1 - b) + (G.Z[o + G.nx] * (1 - a) + G.Z[o + G.nx + 1] * a) * b; }
  /** Where a ray meets the ground, in mm. */
  ground(ray) {
    if (!this.land?.grid) return null; const top = this.land.top + 1, d = ray.direction, o = ray.origin; let t = d.z < 0 ? Math.max(0, (top - o.z) / d.z) : 0; const end = d.z < 0 ? -o.z / d.z : 5000; for (; t < end; t += 0.5) { const x = o.x + d.x * t, y = o.y + d.y * t, z = this.heightAt(x, y); if (z > 0 && o.z + d.z * t <= z) return [x, y, z]; } return null;
  }
  /** Whether a text of the frame can be seen from here, or the ground stands before it. */
  seen(t) {
    if (!this.land?.grid) return true; this.cam.updateMatrixWorld(); const z = this.lay.levels.rim + 0.6, top = this.land.top + 1, a = t.deg * Math.PI / 180, r = Math.hypot(t.x, t.y), side = Math.sign(t.y);
    const free = k => {
      const b = k * t.w, [x, y] = t.arc ? [r * Math.sin(b / r), side * r * Math.cos(b / r)] : [t.x + b * Math.cos(a), t.y + b * Math.sin(a)], p = new T.Vector3(x, y, z).project(this.cam); if (Math.abs(p.x) > 1 || Math.abs(p.y) > 1) return false;
      const o = this.cam.position, d = [o.x - x, o.y - y, o.z - z], n = Math.hypot(...d); if (d[2] <= 0) return false; // from the text towards the eye, until nothing of the ground can be higher
      for (let q = 1; q < n && z + d[2] * q / n < top; q++) { const px = x + d[0] * q / n, py = y + d[1] * q / n; if (within(this.lay.inner, px, py) && this.heightAt(px, py) > z + d[2] * q / n) return false; } return true;
    };
    return [-0.4, -0.2, 0, 0.2, 0.4].filter(free).length > 3;
  }
  nameAt(e, grow = 1) { if (this.cam.position.z < 0 || this.apart) return null; const ray = this.ray(e); let best = null; for (const it of this.items) { const p = this.onPlane(ray, it.z); if (!p) continue; if (p[0] > it.x - grow && p[0] < it.x + it.w + grow && p[1] > it.y - grow && p[1] < it.y + it.h + grow) best = { it, p }; } return best; }
  textAt(e) { if (this.cam.position.z < 0) return null; const p = this.lay && this.onPlane(this.ray(e), this.lay.levels.rim + 0.6); if (!p) return null; return this.texts.find(t => { if (t.arc) { const r = Math.hypot(...p); return Math.abs(r - Math.abs(t.y)) < t.h && (t.y < 0 ? p[1] < -r * 0.2 : p[1] > -r * 0.1); } const a = -t.deg * Math.PI / 180, x = p[0] - t.x, y = p[1] - t.y; return Math.abs(x * Math.cos(a) - y * Math.sin(a)) < t.w / 2 + 1.5 && Math.abs(x * Math.sin(a) + y * Math.cos(a)) < t.h / 2 + 2; }) || null; }
  /** The spot under the pointer and up to `far` pixels around it, drawn into a small picture of its own with numbers instead of colours: part, height, house or not. */
  peek(e, far) {
    const b = this.el.getBoundingClientRect(), pr = this.r.getPixelRatio(), n = far * 2 + 1, px = new Uint8Array(n * n * 4), { cam, table, U } = this, X = Math.floor((e.clientX - b.left) * pr) - far, Y = Math.floor((e.clientY - b.top) * pr) - far, was = [cam.aspect, table.visible, this.r.shadowMap.needsUpdate]; this.eyes ||= new Map();
    if (!this.eyes.has(n)) { const t = new T.WebGLRenderTarget(n, n, { minFilter: T.NearestFilter, magFilter: T.NearestFilter, colorSpace: T.SRGBColorSpace, internalFormat: 'RGBA8' }); t.isXRRenderTarget = true; this.eyes.set(n, t); }      // so it is drawn with the same programs as the screen, none has to be made for it
    const t = this.eyes.get(n); cam.setViewOffset(this.el.width, this.el.height, X, Y, n, n); table.visible = false; U.uPick.value = 1; this.r.shadowMap.needsUpdate = false; this.r.setRenderTarget(t); this.r.render(this.scene, cam); this.r.readRenderTargetPixels(t, 0, 0, n, n, px); this.r.setRenderTarget(null);
    U.uPick.value = 0; cam.clearViewOffset(); [cam.aspect, table.visible, this.r.shadowMap.needsUpdate] = was; cam.updateProjectionMatrix(); return { n, px, ray: (x, y) => this.ray({ clientX: b.left + (X + x + 0.5) / pr, clientY: b.top + (Y + n - 0.5 - y) / pr }) };
  }
  /** The part of the map under the pointer: {role, house, at: [x, y, z] in mm, dir: where the look goes from there}, or null. */
  hitAt(e, far = Math.round((e.pointerType === 'touch' ? 12 : 7) * this.r.getPixelRatio())) {
    const { n, px, ray } = this.peek(e, far), o = (x, y) => (y * n + x) * 4, at = (x, y) => px[o(x, y) + 3] > 250 ? px[o(x, y)] : 0, house = (x, y) => px[o(x, y) + 1] > 127, votes = new Map(), near = Math.min(4, far);
    // the thin route wins when it is near, but a building right under the pointer lets it win only from close by
    const thin = ROLE_IDS.indexOf('route') + 1, reach = this.on.pickPlace && at(far, far) && house(far, far) ? far * 0.45 : far; let best = 0; for (let y = 0; y < n - 1 && !best; y++) for (let x = 0; x < n - 1; x++) if (at(x, y) === thin && at(x + 1, y) === thin && at(x, y + 1) === thin && at(x + 1, y + 1) === thin && Math.hypot(x - far, y - far) <= reach) { best = thin; break; }
    if (!best) { for (let y = -near; y <= near; y++) for (let x = -near; x <= near; x++) { const v = at(far + x, far + y); if (v) votes.set(v, (votes.get(v) || 0) + (x || y ? 1 : 14)); } best = [...votes].filter(v => v[1] > 2 || !near).sort((p, q) => q[1] - p[1])[0]?.[0]; } if (!best || !ROLE_IDS[best - 1]) return null;
    let spot = null, d = 1e9; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const q = Math.hypot(x - far, y - far); if (q < d && at(x, y) === best) { d = q; spot = [x, y]; } }
    const r = ray(...spot), z = (px[o(...spot) + 1] & 127) + px[o(...spot) + 2] / 255, p = this.onPlane(r, z), l = Math.hypot(r.direction.x, r.direction.y) || 1, on = house(...spot); if (!p) return { role: ROLE_IDS[best - 1], house: false, at: null };
    return { role: ROLE_IDS[best - 1], house: on, dir: [r.direction.x / l, r.direction.y / l], at: on ? [p[0] + r.direction.x / l * 0.05, p[1] + r.direction.y / l * 0.05, z] : [...p, z] };      // a hair behind the wall, so the spot lies in the house
  }
  /** Only the name of that part. */
  roleAt(e) { return this.hitAt(e)?.role || null; }
  /** Whether a building lies under the mouse is looked up a few times a second, more rarely where that takes long. */
  sniff(e) {
    this.nose = e; if (this.sniffing) return; this.sniffing = setTimeout(() => {
      this.sniffing = 0; const t0 = performance.now(), on = !this.drag && !this.anim && !this.on.place && !!this.nose && !!this.hitAt(this.nose, 1)?.house; this.pause = Math.min(700, Math.max(70, (performance.now() - t0) * 8)); if (on !== !!this.over) { this.over = on; if (!this.drag && this.nose) this.el.style.cursor = on ? 'pointer' : ''; }
    }, this.pause || 70);
  }

  /** Lets go of a name in the hand: it stands where it was, and the map can be turned again. */
  release() { const d = this.drag; if (!d) return; this.drag = null; this.ctl.enabled = this.ctl.enableRotate = true; this.el.style.cursor = ''; for (const o of d.group.children) if (!o.userData.mark) o.position.set(0, 0, 0); this.shadow = true; this.draw(); }
  pointer() {
    const el = this.el; let down = null;
    el.addEventListener('pointerdown', e => {
      if (e.button) return; if (!e.isPrimary) { down = null; this.moved = true; this.release(); return; }      // a second finger wants to zoom, whatever the first one lies on
      const touch = e.pointerType === 'touch', n = this.on.place ? null : this.nameAt(e, touch ? 3 : 1); down = { x: e.clientX, y: e.clientY, t: performance.now() };
      if (n && this.on.moveName) { if (touch) this.ctl.enableRotate = false; else { this.ctl.enabled = false; e.stopImmediatePropagation(); } el.setPointerCapture(e.pointerId); this.drag = { ...n, dx: 0, dy: 0, group: this.nameGroups.get(n.it.id) }; el.style.cursor = 'grabbing'; }
    }, true);
    el.addEventListener('pointermove', e => {
      if (this.drag) { const p = this.onPlane(this.ray(e), this.drag.it.z); if (p) { const d = this.drag; d.dx = p[0] - d.p[0]; d.dy = p[1] - d.p[1]; for (const o of d.group.children) if (!o.userData.mark) o.position.set(d.dx, d.dy, 0.4); this.shadow = true; this.draw(); } return; }
      if (e.pointerType === 'touch' || e.buttons) { this.moved = true; return; } const n = this.on.place ? null : this.nameAt(e), t = n || this.on.place ? null : this.textAt(e), houses = !n && !t && !this.on.place && this.on.canPick?.(); if (houses) this.sniff(e); else { this.nose = null; this.over = false; }
      el.style.cursor = n ? 'grab' : t ? 'text' : this.on.place ? 'crosshair' : this.over ? 'pointer' : ''; el.title = n ? tx('Drag to move this name') : t ? t.slot === 'flag' ? tx('Click to change the flag') : tx('Click to change this text') : '';
    });
    el.addEventListener('pointerleave', () => { this.nose = null; this.over = false; });
    const up = e => {
      if (this.drag) { const d = this.drag; this.drag = null; this.ctl.enabled = this.ctl.enableRotate = true; el.style.cursor = ''; if (Math.hypot(d.dx, d.dy) > 0.4) this.on.moveName(d.it, d.dx, d.dy); else this.on.pickName?.(d.it); down = null; return; }
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6 || performance.now() - down.t > 600) { if (down) this.moved = true; down = null; return; } down = null;
      if (this.cam.position.z < 0) return this.on.pickBack?.(); if (this.on.place) { const p = this.ground(this.ray(e)); if (p) this.on.place(p); return; } const t = this.textAt(e); if (t) return this.on.pickText?.(t); const h = this.hitAt(e); if (h && !(this.on.canPick?.() && this.on.pickPlace?.(h, e))) this.on.pickRole?.(h.role, e);
    };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', () => { this.release(); down = null; });
    el.addEventListener('wheel', () => { this.moved = true; this.spin = false; }, { passive: true });
    el.addEventListener('keydown', e => { const k = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, -0.08], ArrowDown: [0, 0.08], '+': [0, 0, 0.88], '=': [0, 0, 0.88], '-': [0, 0, 1.14] }[e.key]; if (!k) return; e.preventDefault(); this.hold(); const s = new T.Spherical(), q = new T.Quaternion().setFromUnitVectors(this.cam.up, new T.Vector3(0, 1, 0)), v = this.cam.position.clone().sub(this.ctl.target).applyQuaternion(q); s.setFromVector3(v); s.theta += k[0]; s.phi = Math.max(0.02, Math.min(1.5, s.phi + k[1])); s.radius *= k[2] || 1; v.setFromSpherical(s).applyQuaternion(q.invert()); this.cam.position.copy(this.ctl.target).add(v); this.moved = true; this.draw(); });
  }
  /** A picture of one spot, also of a model that is not on the screen: its parts are put in for one drawing and taken out again. */
  spot(at, near, w, h, parts, type = 'image/webp') {
    if (!parts) return this.picture(w, h, 'close', type, at, near);
    const U = this.U, own = ['g', 'items', 'texts', 'nameGroups', 'land', 'lay', 'shown', 'growing', 'inkjet', 'rise', 'fade', 'apart', 'lift'], seen = Object.values(this.g).map(g => g.visible), was = own.map(k => this[k]), vals = ['uLayer', 'uFloor', 'uDrop', 'uPaint', 'uInk', 'uRise', 'uSize'].map(k => [U[k], U[k].value]), map = U.uMap.value.clone(), light = this.sun.shadow.intensity;
    for (const k in this.g) this.g[k].visible = false; this.g = Object.fromEntries(Object.keys(was[0]).map(k => { const g = new T.Group(); this.scene.add(g); return [k, g]; })); this.nameGroups = new Map(); this.inkjet = null; this.shown = true; this.rise = this.fade = this.apart = 0; this.lift = null; U.uRise.value = 1; U.uPaint.value = null; this.sun.shadow.intensity = 1;
    this.lay = parts.layout; U.uLayer.value = parts.layout.layer; U.uFloor.value = parts.layout.levels.rim || 0.01; this.setLand(parts.land); this.setRoute(parts.route); this.setNames(parts.names); this.setCity(parts.buildings); this.setFrame(parts.frame); this.setBack(parts.back); if (parts.resin) this.setResin(parts.resin);
    const made = this.picture(w, h, 'close', type, at, near); // drawn at once; only packing the file takes longer
    for (const g of Object.values(this.g)) { g.traverse(o => o.geometry?.dispose()); this.scene.remove(g); } this.inkjet?.target.dispose(); U.uPaint.value?.dispose();
    own.forEach((k, i) => { this[k] = was[i]; }); for (const [u, v] of vals) u.value = v; U.uMap.value.copy(map); Object.values(this.g).forEach((g, i) => { g.visible = seen[i]; }); this.sun.shadow.intensity = light; this.printInk(); this.shadow = true; this.draw(); return made;
  }
  /** A picture of the piece without the page around it. */
  async picture(w, h, view = 'start', type = 'image/png', at, near) {
    if (this.rise || this.fade) { this.rise = this.fade = 0; this.U.uRise.value = this.sun.shadow.intensity = 1; this.shadow = true; } if (this.glow) { this.glow = 0; this.U.uHot.value = -1; } const lit = this.lit; this.lit = null; this.U.uSpotOn.value = 0;      // no half risen mountains in the picture, and no light on a building
    const keep = [this.cam.position.clone(), this.ctl.target.clone(), this.cam.aspect, this.moved, this.size, this.margin, this.spin], pr = this.r.getPixelRatio(); this.anim = null; this.size = [w, h]; this.margin = null; this.spin = false; this.r.setPixelRatio(1); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); if (view) this.view(view, 0, at, near); this.cam.updateMatrixWorld(); if (this.shadow) this.r.shadowMap.needsUpdate = true;
    this.cam.lookAt(this.ctl.target); this.r.render(this.scene, this.cam); const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#eceeed'; g.fillRect(0, 0, w, h); g.drawImage(this.r.domElement, 0, 0); this.cam.position.copy(keep[0]); this.ctl.target.copy(keep[1]); this.cam.aspect = keep[2]; this.moved = keep[3]; this.size = keep[4]; this.margin = keep[5]; this.spin = keep[6]; this.r.setPixelRatio(pr); this.r.setSize(...this.size); this.cam.updateProjectionMatrix(); this.lit = lit; this.U.uSpotOn.value = lit ? 1 : 0; this.draw(); return new Promise(res => c.toBlob(res, type, 0.9));
  }
}
