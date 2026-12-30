// A small photo studio for a sliced print: every line is a rounded bead of plastic, and light and shadow add up from many slightly shifted
// pictures, as if the shutter stayed open. src/ui/printed.js opens it; the shaders are in shaders.js.
import * as T from '../../vendor/three.js';
import { ADD, AROUND, BACKDROP, BODY, CLOTH, DEPTH, DEPTH_CUT, DEVELOP, DOTS, FILL, FLAT, FULL, OPEN, PLAIN, PLASTIC, RESIN, SKIN } from './shaders.js';
import { LINES, spacing } from '../core/slices.js';
import { Easel, NOWALL } from './brush.js';

const UINT = 1014, FLOAT = 1015, HALF = 1016, RGBAI = 1033, DEPTHS = 1026, FRONT = 0, BACK = 1, BOTH = 2, rad = Math.PI / 180, SKIES = 8;
const lin = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return new T.Vector3(...c); };
const halton = (i, b) => { let f = 1, r = 0; for (; i > 0; i = Math.floor(i / b)) { f /= b; r += f * (i % b); } return r; }, v3 = (...a) => new T.Vector3(...a), m4 = () => new T.Matrix4();

// ------------------------------------------------------------------ the skin of a line, coarser from further away: side, angle on the shoulder, which end
const shape = (p, I) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(p), 3)); g.setIndex(new T.BufferAttribute(new Uint16Array(I), 1)); g.isInstancedBufferGeometry = true; g.instanceCount = 1; return g; };
function body(angles) { const p = [], I = [], P = angles.length * 2; for (let e = 0; e < 2; e++) { for (const a of angles) p.push(-1, a, e); for (const a of [...angles].reverse()) p.push(1, a, e); } for (let i = 0; i < P - 1; i++) I.push(i, i + P, i + 1, i + 1, i + P, i + P + 1); return shape(p, I); }
function disc(angles, k) { const p = [], I = [], P = angles.length + 1; for (let i = 0; i <= k; i++) { for (const a of angles) p.push(i / k, a, 1); p.push(i / k, Math.PI / 2, 0); } for (let i = 0; i < k; i++) for (let j = 0; j < P - 1; j++) { const a = i * P + j; I.push(a, a + P, a + 1, a + 1, a + P, a + P + 1); } return shape(p, I); }
const FINE = [-75, -40, -5, 25, 50, 72, 90].map(a => a * rad), ROUGH = [-60, 0, 45, 90].map(a => a * rad), SIMPLE = [-35, 90].map(a => a * rad);
/** From this size of a pixel (mm) on, lines are drawn coarser, and in the end without their round ends. */
const FAR = [0.05, 0.12, 0.17];

/** The outline that a rubber band around all corners of some meshes would take. */
function band(meshes) {
  const by = new Map(); for (const { pos: p } of meshes) for (let i = 0; i < p.length; i += 3) { const k = Math.round(p[i] * 2), o = by.get(k); if (!o) by.set(k, [p[i], p[i + 1], p[i], p[i + 1]]); else { if (p[i + 1] < o[1]) { o[0] = p[i]; o[1] = p[i + 1]; } if (p[i + 1] > o[3]) { o[2] = p[i]; o[3] = p[i + 1]; } } }
  const P = [...by.values()].flatMap(o => [[o[0], o[1]], [o[2], o[3]]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]), turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = l => { const h = []; for (const p of l) { while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
  return half(P).concat(half(P.reverse()));
}
const target = (w, h, type, more) => new T.WebGLRenderTarget(w, h, { type, format: T.RGBAFormat, minFilter: T.NearestFilter, magFilter: T.NearestFilter, generateMipmaps: false, depthBuffer: false, ...more });
/** A picture that keeps how far things are from a lamp. */
function depthMap(n) {
  const d = Object.assign(new T.Texture(), { isDepthTexture: true, format: DEPTHS, type: FLOAT, minFilter: T.NearestFilter, magFilter: T.NearestFilter, flipY: false, generateMipmaps: false, compareFunction: null }); d.image = { width: n, height: n, depth: 1 }; return target(n, n, T.UnsignedByteType, { format: T.RedFormat, depthBuffer: true, depthTexture: d });
}
/** Waits until the graphics card has caught up; the page stays free in the meantime. */
export const settled = gl => new Promise(ok => { const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); const look = () => { if (!f || gl.isContextLost() || gl.clientWaitSync(f, 0, 0) !== gl.TIMEOUT_EXPIRED) { gl.deleteSync(f); ok(); } else setTimeout(look, 1); }; setTimeout(look); });

export class Studio {
  /** few: a small device, with less memory. */
  constructor(canvas, { few = false } = {}) {
    const r = this.r = new T.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: true }); r.autoClear = false; r.sortObjects = false; r.outputColorSpace = T.SRGBColorSpace; r.toneMapping = T.NoToneMapping; r.setPixelRatio(1);
    this.few = few; const gl = this.gl = r.getContext(); this.sums = gl.getExtension('EXT_color_buffer_float') && gl.getExtension('EXT_float_blend') ? FLOAT : HALF; this.dummy = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.dummy.matrixAutoUpdate = false;
    const u = value => ({ value }), many = f => Array.from({ length: SKIES }, f);
    this.U = { uPts: u(null), uVP: u(m4()), uShoulder: u(0.42), uEye: u(v3()), uKey: u(v3()), uKeyC: u(v3()), uKeyM: u(m4()), uKeyMap: u(null), uSky: u(many(() => v3())), uSkyC: u(many(() => v3())), uSkyM: u(many(m4)), uSkyMap: u(null), uPart: u(many(() => new T.Vector4(1, 1, 0, 0))), uTexel: u(new T.Vector2()), uBounce: u(v3()), uLamp: u(900), uInk: u(Array.from({ length: 32 }, () => v3())), uCast: u(v3()), uRough: u(0.36), uGloss: u(1),
      uSink: u(0), uBack: u(0), uUp: u(0), uFrom: u(new T.Vector4()), uCut: u(1e6), uLayer: u(0.2), uFirst: u(0.2), uStair: u(0.05), uSide: u(0.38), uSteps: u(1), uMask: u(null), uHigh: u(null), uHighAt: u(new T.Vector4()), uHighZ: u(new T.Vector2()), uShell: u(new T.Vector2(3, 5)), uPaper: u(v3()), uWalls: u(0.8), uGrid: u(5.4), uNow: u(0), uRangeKey: u(1), uTable: u(lin('#cfccc6')), uWall: u(v3()), uBackM: u(m4()), uBrush: u(null), uBrushBody: u(null), uBrushAt: u(new T.Vector4(0, 0, 1, 1)), uBrushOn: u(0), uWallMap: u(NOWALL()), uWallTab: u(null), uWallAt: u(new T.Vector4()), uMine: u(new T.Vector2()) };
    this.kind = 2; this.made = new Map(); this.fills = new Map(); const n = few ? 2048 : 4096; this.maps = { key: depthMap(n), sky: depthMap(n / 2), all: depthMap(few ? 1536 : 3072), high: depthMap(2048) }; this.shapes = { body: [body(FINE), body(ROUGH), body(SIMPLE)], dots: [disc(FINE, 8), disc(ROUGH, 6), disc(SIMPLE, 4)] };
    const scene = () => Object.assign(new T.Scene(), { matrixWorldAutoUpdate: false }); this.view = scene(); this.shade = scene(); this.behind = scene(); this.flat = scene(); this.wall = this.put(new T.PlaneGeometry(2, 2), this.view); this.table = this.put(new T.PlaneGeometry(6000, 6000), this.view); this.open = this.put(new T.PlaneGeometry(1, 1), this.view); this.quad = this.put(new T.PlaneGeometry(2, 2), this.flat); this.beads = []; this.skins = [];
    const full = (f, uniforms, more) => new T.ShaderMaterial({ glslVersion: '300 es', uniforms, vertexShader: FULL, fragmentShader: f, depthTest: false, depthWrite: false, ...more });
    this.add = full(ADD, { uTex: u(null) }, { blending: 5, blendEquation: 100, blendSrc: 201, blendDst: 201, blendSrcAlpha: 201, blendDstAlpha: 201, transparent: true }); this.develop = full(DEVELOP, { uTex: u(null), uQuick: u(null), uGain: u(v3()), uQuickGain: u(v3()), uMix: u(0), uVignette: u(0.12), uGrain: u(0.012), uAspect: u(1) });
    this.look = { key: [-0.72, 0.42, 0.52], keySize: 0.22, keyPower: [3.55, 3.4, 3.2], sky: 0.42, gain: 1, bounce: [0.5, 0.48, 0.45], wall: 0.8 }; this.layer = 0;
  }
  put(g, scene) { const o = new T.Mesh(g); o.frustumCulled = false; o.matrixAutoUpdate = false; scene.add(o); return o; }
  /** A material: vertex and fragment shader, and for how many directions of the sky at once. */
  mat(name, v, f, lamps, more = {}) { const k = `${name} ${lamps} ${this.kind} ${this.sheet ? 1 : 0}`; if (!this.made.has(k)) this.made.set(k, new T.ShaderMaterial({ glslVersion: '300 es', uniforms: this.U, vertexShader: v, fragmentShader: f, side: BOTH, ...more, defines: { CAST: 0, LAMPS: lamps, KIND: this.kind, PAINT: this.sheet ? 1 : 0, ...more.defines } })); return this.made.get(k); }

  // ---------------------------------------------------------------- what is on the table
  /** The solids of a print, as arrange() in src/core/pieces.js gives them. They can be drawn at once, with the lines of the layers painted on. */
  load(p) {
    this.empty(); this.p = p; const U = this.U, [w, h] = p.size, kind = LINES[p.nozzle] || LINES[0.4], fine = p.nozzle < 0.3; p.colours.forEach((c, i) => U.uInk.value[i % 32].copy(lin(c))); if (p.resin) U.uCast.value.copy(lin(p.resin)); this.box = [-w / 2, -h / 2, w, h]; this.outer = band([...p.skins, ...p.cast]);
    U.uLayer.value = p.step; U.uFirst.value = p.resin ? p.step : p.levels[0]; U.uStair.value = p.layer; U.uSide.value = spacing(kind.w, p.step); U.uWalls.value = U.uSide.value * kind.loops; U.uShell.value.set(fine ? 5 : 3, fine ? 7 : 5); U.uGrid.value = fine ? 2.9 : 5.4; this.sink = fine ? 0.07 : 0.12;
    for (const [list, cast] of [[p.skins, false], [p.cast, true]]) for (const m of list) {
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(m.pos, 3)); g.setAttribute('aNor', new T.BufferAttribute(m.nor, 4, true)); g.setIndex(new T.BufferAttribute(m.tri, 1)); if (cast && /ground|trees/.test(m.kind)) for (let i = 3; i < m.nor.length; i += 4) m.nor[i] = 1;      // soft shapes; houses have sharp edges
      this.skins.push({ cast, view: this.put(g, this.view), shade: this.put(g, this.shade), out: this.put(g, this.behind), into: this.put(g, this.behind), fill: this.put(this.quad.geometry, this.behind) }); const o = this.skins[this.skins.length - 1], id = cast ? 255 : m.nor[3] + 1, count = { colorWrite: false, depthTest: false, depthWrite: false, stencilWrite: true };
      // solids are counted, not sorted by depth, because they touch and overlap: behind a cut one more way out than in means that the cut goes through this solid; as in the slicer, the later one wins
      o.out.material = this.mat('way out', SKIN, DEPTH_CUT, 1, { ...count, side: BACK, stencilZPass: 34055 }); o.into.material = this.mat('way in', SKIN, DEPTH_CUT, 1, { ...count, side: FRONT, stencilZPass: 34056 }); if (!this.fills.has(id)) this.fills.set(id, new T.ShaderMaterial({ glslVersion: '300 es', uniforms: { uId: { value: id } }, vertexShader: FULL, fragmentShader: FILL, depthTest: false, depthWrite: false, stencilWrite: true, stencilFunc: 517, stencilRef: 0, stencilZPass: 0 })); o.fill.material = this.fills.get(id);
    }
    this.layer = p.levels.length; this.open.matrixWorld.makeScale(w + 2, h + 2, 1); U.uHighAt.value.set(-w / 2 - 1, -h / 2 - 1, 1 / (w + 2), 1 / (h + 2)); this.above(); this.lit = null;
  }
  /** The lines of the print, as pack() in src/core/strands.js gives them. */
  lines(S) {
    const tex = new T.DataTexture(S.data, S.width, S.height, RGBAI, UINT); tex.internalFormat = 'RGBA32UI'; tex.minFilter = tex.magFilter = T.NearestFilter; tex.generateMipmaps = false; tex.unpackAlignment = 4; tex.needsUpdate = true; this.U.uPts.value = tex;
    for (const c of S.squares) for (const what of ['body', 'dots']) { const upto = what === 'body' ? c.upto : c.also; if (!upto[upto.length - 1]) continue; const one = { c, what, upto }; for (const k of ['view', 'shade']) { const o = one[k] = this.put(this.shapes[what][0], this[k]), e = o.matrixWorld.elements; e[12] = c[what]; e[13] = c.at[0]; e[14] = c.at[1]; o.onBeforeRender = (r, s, cam, g) => { g.instanceCount = upto[this.layer]; }; } this.beads.push(one); }
    this.lit = null;
  }
  /** Paints the finished print. plan: what Atelier.paint() made of it, own: the strokes of somebody's own brush, upto: only so many layers of the painting, 0: none. */
  dress(plan, own = [], upto) {
    const { U, p } = this; if (!plan || upto === 0) { U.uBrushOn.value = 0; return; } const { r } = this; if (!this.easel) { this.easel = new Easel(r, this.few ? 2048 : 4096); r.compile(this.easel.programs(), this.dummy); }
    const s = this.sheet = this.easel.paint(plan, own, upto); this.easel.clip(p.signs, p.inner, p.paint.mine); U.uBrushOn.value = 1; U.uBrush.value = s.colour; U.uBrushBody.value = s.body; U.uBrushAt.value.copy(s.at); U.uMine.value.set(...p.paint.mine); const w = this.easel.walls; U.uWallMap.value = w?.map || NOWALL(); U.uWallTab.value = w?.tab || null; if (w) U.uWallAt.value.copy(w.at); else U.uWallAt.value.set(0, 0, 0, 0);
  }
  empty() { this.U.uPts.value?.dispose(); this.U.uPts.value = null; for (const o of this.beads) for (const k of ['view', 'shade']) this[k].remove(o[k]); for (const o of this.skins) { o.view.geometry.dispose(); this.view.remove(o.view); this.shade.remove(o.shade); this.behind.remove(o.out, o.into, o.fill); } this.beads = []; this.skins = []; this.p = null; this.U.uBrushOn.value = 0; }
  free() { this.empty(); this.easel?.free(); this.first?.dispose(); this.mask?.dispose(); for (const t of Object.values(this.maps)) { t.depthTexture.dispose(); t.dispose(); } for (const m of [...this.made.values(), ...this.fills.values()]) m.dispose(); this.r.dispose(); this.r.forceContextLoss(); }
  get layers() { return this.p?.levels.length || 0; } get growing() { return this.layer < this.layers; }
  /** How high the print is now, and at which height its topmost layer was cut. */
  get high() { return this.layer ? this.p.levels[Math.min(this.layer, this.layers) - 1] : 0.01; } get mid() { return this.layer > 1 ? (this.high + this.p.levels[this.layer - 2]) / 2 : this.high / 2; }

  // ---------------------------------------------------------------- the camera
  /** Where the camera stands: az and tilt in degrees, the point it looks at, and how far away it is. Without a distance the whole piece fits into the picture. */
  camera({ az = -14, tilt = 48, at = null, dist = 0, fov = 24, fill = 0.9, aperture, focus = 0 } = {}, aspect = 1.5) {
    const f = Math.tan(fov * rad / 2), a = az * rad, t = Math.min(89.9, tilt) * rad, dir = v3(Math.sin(a) * Math.cos(t), -Math.cos(a) * Math.cos(t), Math.sin(t)), right = v3(Math.cos(a), Math.sin(a), 0), up = v3().crossVectors(dir, right), goal = v3(...(at || [0, 0, this.p.top * 0.3]));
    if (!dist) { dist = 600; for (let k = 0; k < 9; k++) { const eye = goal.clone().addScaledVector(dir, dist); let a0 = 9, a1 = -9, b0 = 9, b1 = -9; for (const p of this.outer) for (const z of [0, this.p.top * 0.6]) { const q = v3(p[0], p[1], z).sub(eye), d = -q.dot(dir), x = q.dot(right) / d / f / aspect, y = q.dot(up) / d / f; a0 = Math.min(a0, x); a1 = Math.max(a1, x); b0 = Math.min(b0, y); b1 = Math.max(b1, y); } goal.addScaledVector(right, (a0 + a1) / 2 * f * aspect * dist).addScaledVector(up, (b0 + b1) / 2 * f * dist); dist *= Math.max(a1 - a0, b1 - b0) / 2 / fill; } }
    return this.seenFrom(goal.clone().addScaledVector(dir, dist), goal, f, aspect, aperture, focus);
  }
  /** The same from an eye and the point it looks at; f: half the height of the picture at a distance of 1. */
  seenFrom(eye, goal, f, aspect, aperture, focus = 0) { const dir = eye.clone().sub(goal), dist = dir.length(); dir.divideScalar(dist); const right = v3(-dir.y, dir.x, 0); if (right.lengthSq() < 1e-8) right.set(1, 0, 0); right.normalize(); return { eye, goal, dir, right, up: v3().crossVectors(dir, right), dist, f, aspect, aperture: aperture ?? Math.min(1.2, dist * 0.007), focus: focus || dist }; }
  /** The matrix of the camera, moved a little on its lens and by a part of a pixel. */
  matrix(C, lens = [0, 0], jitter = [0, 0], w = 1, h = 1) {
    const n = Math.max(0.5, C.dist * 0.05), F = C.dist * 6 + 3000, eye = C.eye.clone().addScaledVector(C.right, lens[0]).addScaledVector(C.up, lens[1]), k = n * C.f, sx = -lens[0] * n / C.focus, sy = -lens[1] * n / C.focus, jx = jitter[0] * 2 * k * C.aspect / w, jy = jitter[1] * 2 * k / h, l = -k * C.aspect + sx + jx, r = k * C.aspect + sx + jx, b = -k + sy + jy, t = k + sy + jy;
    const P = m4().set(2 * n / (r - l), 0, (r + l) / (r - l), 0, 0, 2 * n / (t - b), (t + b) / (t - b), 0, 0, 0, -(F + n) / (F - n), -2 * F * n / (F - n), 0, 0, -1, 0), R = C.right, Q = C.up, D = C.dir, V = m4().set(R.x, R.y, R.z, -R.dot(eye), Q.x, Q.y, Q.z, -Q.dot(eye), D.x, D.y, D.z, -D.dot(eye), 0, 0, 0, 1); return { m: P.multiply(V), eye };
  }
  /** What a camera can see of the piece, as points around it: the light only has to be sharp there. Without a camera: the whole piece. */
  region(C) {
    const [x0, y0, w, h] = this.box, z1 = this.high, B = [x0 - 1, y0 - 1, x0 + w + 1, y0 + h + 1]; let [a, b, c, d] = B; if (C) {
      a = b = 1e9; c = d = -1e9; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const q = C.dir.clone().negate().addScaledVector(C.right, u * C.f * C.aspect * 1.04).addScaledVector(C.up, v * C.f * 1.04); for (const z of [0, z1]) { const t = q.z < -0.02 ? (z - C.eye.z) / q.z : 1e5, x = C.eye.x + q.x * t, y = C.eye.y + q.y * t; a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, y); d = Math.max(d, y); } }
      a = Math.max(a, B[0]); b = Math.max(b, B[1]); c = Math.min(c, B[2]); d = Math.min(d, B[3]); if (c <= a || d <= b) [a, b, c, d] = B;
    } const P = []; for (const x of [a, c]) for (const y of [b, d]) for (const z of [0, z1]) P.push(v3(x, y, z)); return P;
  }
  /** The point of the piece under a spot of the picture (x and y from -1 to 1), or null beside it. */
  probe(C, x = 0, y = 0) {
    const e = C.eye, d = C.dir.clone().negate().addScaledVector(C.right, x * C.f * C.aspect).addScaledVector(C.up, y * C.f), top = this.high, cut = this.growing ? (top - e.z) / d.z : -1; let best = Infinity, deep = 0; if (!this.p) return null;
    for (const { pos: p, tri } of [...this.p.skins, ...this.p.cast]) for (let i = 0; i < tri.length; i += 3) {
      const a = tri[i] * 3, b = tri[i + 1] * 3, c = tri[i + 2] * 3, ax = p[a] - e.x, ay = p[a + 1] - e.y, az = p[a + 2] - e.z, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, k = nx * d.x + ny * d.y + nz * d.z; if (!k) continue; const qx = ay * d.z - az * d.y, qy = az * d.x - ax * d.z, qz = ax * d.y - ay * d.x, s = (vx * qx + vy * qy + vz * qz) / k, t = -(ux * qx + uy * qy + uz * qz) / k; if (s < 0 || t < 0 || s + t > 1) continue;
      const far = (nx * ax + ny * ay + nz * az) / k; if (far <= 0) continue; if (cut > 0 && far < cut) deep += k < 0 ? 1 : -1; else if (far < best) best = far;
    }
    if (cut > 0 && deep > 0) best = cut; return best < Infinity ? e.clone().addScaledVector(d, best) : null;      // inside a solid where the print ends for now: its open top
  }
  /** How far away what lies in the middle of the picture is: the lens is set to it. */
  sharp(C) { const q = this.probe(C) || this.probe(C, 0, -0.25); return q ? Math.max(1, C.eye.clone().sub(q).dot(C.dir)) : C.dist; }
  /** How finely the lines are shaped: by the size of a pixel where they lie. */
  detail(C, h) { const e = v3(); for (const o of this.beads) { const b = o.c.box; e.set((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, b[5]); const px = Math.max(1, e.distanceTo(C.eye) - 17) * C.f * 2 / h, d = px < FAR[0] ? 0 : px < FAR[1] ? 1 : 2; o.view.geometry = this.shapes[o.what][d]; o.shade.geometry = this.shapes[o.what][Math.max(1, d)]; o.off = o.what === 'dots' && px > FAR[2]; } }
  /** Hides the squares of lines that a view cannot show. */
  cull(m, which, lines) { const e = m.elements; for (const o of this.beads) { if (!lines || o.off || !o.upto[this.layer]) { o[which].visible = false; continue; } const b = o.c.box; let l = 0, r = 0, t = 0, u = 0, n = 0; for (let i = 0; i < 8; i++) { const x = b[i & 1 ? 3 : 0], y = b[i & 2 ? 4 : 1], z = b[i & 4 ? 5 : 2], X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13], w = e[3] * x + e[7] * y + e[11] * z + e[15]; if (X < -w) l++; if (X > w) r++; if (Y < -w) t++; if (Y > w) u++; if (w <= 0) n++; } o[which].visible = !(l === 8 || r === 8 || t === 8 || u === 8 || n === 8); } }

  // ---------------------------------------------------------------- light
  /** The matrix of a lamp in direction l that sees the points P; j: a shift by a part of a pixel, n: the pixels of its map. */
  sun(l, P, n, j = [0.5, 0.5]) {
    const x = v3(-l.y, l.x, 0); if (x.lengthSq() < 1e-8) x.set(1, 0, 0); x.normalize(); const y = v3().crossVectors(l, x); let a = 1e9, b = 1e9, c = -1e9, d = -1e9, e = 1e9, f = -1e9; for (const p of P) { const u = p.dot(x), v = p.dot(y), w = p.dot(l); a = Math.min(a, u); c = Math.max(c, u); b = Math.min(b, v); d = Math.max(d, v); e = Math.min(e, w); f = Math.max(f, w); }
    const [x0, y0, w, h] = this.box; for (const X of [x0, x0 + w]) for (const Y of [y0, y0 + h]) f = Math.max(f, X * l.x + Y * l.y + this.high * l.z); e -= 2; f += 2; const s = Math.max(c - a, d - b) * 1.01, tx = s / n, mx = (a + c) / 2 + (j[0] - 0.5) * tx, my = (b + d) / 2 + (j[1] - 0.5) * tx;      // everything between the lamp and what is seen throws a shadow
    return { m: m4().set(2 * x.x / s, 2 * x.y / s, 2 * x.z / s, -2 * mx / s, 2 * y.x / s, 2 * y.y / s, 2 * y.z / s, -2 * my / s, -2 * l.x / (f - e), -2 * l.y / (f - e), -2 * l.z / (f - e), (f + e) / (f - e), 0, 0, 0, 1), texel: tx, range: f - e };
  }
  /** The lamp and the direction of the sky for picture i, with their strengths: picture after picture they spread evenly over the lamp and the whole sky. */
  lamps(i) {
    const { look } = this, K = v3(...look.key).normalize(), kx = v3(-K.y, K.x, 0).normalize(), ky = v3().crossVectors(K, kx), L = K.clone().addScaledVector(kx, (halton(i + 1, 5) - 0.5) * 2 * look.keySize * 1.25).addScaledVector(ky, (halton(i + 1, 7) - 0.5) * 2 * look.keySize).normalize(); return [[L, look.keyPower], this.heaven(halton(i + 1, 2), halton(i + 1, 3))];
  }
  heaven(s, turn) { const ph = turn * 2 * Math.PI, ct = Math.sqrt(1 - s * 0.985), st = Math.sqrt(1 - ct * ct), l = v3(st * Math.cos(ph), st * Math.sin(ph), ct); return [l, this.sky(l).map(e => e * Math.PI * this.look.sky / Math.max(0.2, ct))]; }
  /** How bright the room is in a direction: a light ceiling, a window at the back, a darker side where the photographer stands. */
  sky(d) { const up = 0.55 + 0.45 * d.z, back = Math.max(0, d.y * 0.75 - d.x * 0.45 + 0.1), front = Math.max(0, -d.y), v = up * (1 - 0.45 * front) + 0.9 * back * back; return [v * 0.97, v * 0.99, v * 1.03]; }
  /** Draws what throws shadows into a depth map; part: only into this ninth of it, side: only the far sides of the solids, so that they never darken the lines that lie on them. */
  shadows(t, m, lines, part = -1, side = BACK) {
    const { r, U } = this, cut = this.growing, beads = lines && this.beads.length > 0; U.uVP.value.copy(m); U.uCut.value = this.mid; U.uSink.value = beads ? this.sink : 0; U.uBack.value = U.uUp.value = 0; this.cull(m, 'shade', beads); for (const o of this.beads) o.shade.material = this.mat(o.what + ' depth', o.what === 'body' ? BODY : DOTS, DEPTH, 1, { colorWrite: false });
    for (const o of this.skins) { const s = o.cast ? BOTH : side; o.shade.material = this.mat(`skin depth ${s} ${cut}`, SKIN, cut ? DEPTH_CUT : DEPTH, 1, { colorWrite: false, side: s, defines: { CAST: o.cast ? 1 : 0 } }); }
    if (part >= 0) { const n = t.width / 3; t.viewport.set(part % 3 * n, Math.floor(part / 3) * n, n, n); t.scissor.copy(t.viewport); t.scissorTest = true; } r.setRenderTarget(t); r.clear(); r.render(this.shade, this.dummy);
  }
  /** Sets the lamps for the next picture. */
  lamp(k, [l, e], S, share = 1) { const U = this.U; if (k < 0) { U.uKey.value.copy(l); U.uKeyC.value.set(...e); U.uKeyM.value.copy(S.m); U.uTexel.value.x = S.texel; U.uRangeKey.value = S.range; } else { U.uSky.value[k].copy(l); U.uSkyC.value[k].set(...e).multiplyScalar(share); U.uSkyM.value[k].copy(S.m); U.uTexel.value.y = S.texel; } }
  /** The backdrop in the light of one picture; e: what white paper sends back in it. */
  back(e) { this.U.uWall.value.copy(this.U.uTable.value).multiply(v3(...e)).multiplyScalar(this.look.wall); }
  /** What a level white sheet of paper would send back: with that, white is white and all colours look like on the page. */
  static paper(sum, list, share = 1) { for (const [l, c] of list) for (let k = 0; k < 3; k++) sum[k] += c[k] * l.z / Math.PI * share; return sum; }

  /** The finished print from above, for the open top of a growing one. */
  above() { const l = this.layer, [x0, y0, w, h] = this.box, z = this.p.top + 1, d = z + 1; this.layer = this.layers; this.shadows(this.maps.high, m4().set(2 / (w + 2), 0, 0, -1 - 2 * (x0 - 1) / (w + 2), 0, 2 / (h + 2), 0, -1 - 2 * (y0 - 1) / (h + 2), 0, 0, -2 / d, 2 * z / d - 1, 0, 0, 0, 1), false, -1, FRONT); this.layer = l; this.U.uHighZ.value.set(z, d); }
  /** The picture itself, when all lamps are set. n: how many directions of the sky at once, lines: with every single line. */
  shoot(cam, n, lines, w, h, to) {
    const { r, U } = this, beads = lines && this.beads.length > 0; U.uEye.value.copy(cam.eye); U.uVP.value.copy(cam.m); U.uBackM.value.copy(cam.m).invert(); U.uFrom.value.set(cam.eye.x, cam.eye.y, cam.eye.z, 1); U.uBounce.value.set(...this.look.bounce); U.uCut.value = 1e6; this.open.visible = false; this.cull(cam.m, 'view', beads);
    if (this.growing) {      // first find out which colours lie open, then draw the open top as a plane of its own
      const l = this.layer, z = this.high - (this.p.resin ? 0 : 0.12 * this.p.step); if (this.mask?.width !== w || this.mask.height !== h) { this.mask?.dispose(); this.mask = target(w, h, T.UnsignedByteType, { depthBuffer: true, stencilBuffer: true }); }
      U.uCut.value = z; U.uUp.value = z - this.mid; U.uSink.value = U.uBack.value = 0;
      r.setRenderTarget(this.mask); r.setClearColor(0, 1); r.clear(); if (l) r.render(this.behind, this.dummy); U.uMask.value = this.mask.texture; U.uHigh.value = this.maps.high.depthTexture; U.uNow.value = this.p.resin ? Math.round(z / this.p.step) : l; this.open.visible = l > 0; this.open.matrixWorld.elements[14] = z; this.open.material = this.mat('open', FLAT, OPEN, n); U.uUp.value = 0; U.uCut.value = l ? this.mid : -1;
    }
    U.uSink.value = beads ? this.sink : 0; U.uBack.value = beads ? 0.15 : 0; U.uSteps.value = beads ? 0 : 1; for (const o of this.beads) if (o.view.visible) o.view.material = this.mat(o.what, o.what === 'body' ? BODY : DOTS, PLASTIC, n); for (const o of this.skins) o.view.material = o.cast ? this.mat('resin', SKIN, RESIN, n, { defines: { CAST: 1 } }) : this.mat('plain', SKIN, PLAIN, n, { side: FRONT }); this.table.material = this.mat('cloth', FLAT, CLOTH, n); this.wall.material = this.mat('wall', AROUND, BACKDROP, n, { depthTest: false, depthWrite: false });
    r.setRenderTarget(to); r.setClearColor(0x000000, 1); r.clear(); r.render(this.view, this.dummy); U.uMask.value = U.uHigh.value = null;
  }

  // ---------------------------------------------------------------- pictures
  /** One picture in one go, for a camera that moves. Its shadows stay the same until the print grows. */
  quick(C, w, h, lines = true) {
    const { U, maps } = this, list = Array.from({ length: SKIES }, (_, i) => this.heaven(halton(i + 1, 2), halton(i + 1, 3))), key = [v3(...this.look.key).normalize(), this.look.keyPower]; this.detail(C, h);
    if (this.lit !== this.layer) { const P = this.region(); this.all = list.map((q, i) => { const S = this.sun(q[0], P, maps.all.width / 3); this.shadows(maps.all, S.m, false, i); return S; }); this.keyS = this.sun(key[0], P, maps.key.width); this.shadows(maps.key, this.keyS.m, lines); this.lit = this.layer; }
    list.forEach((q, i) => { this.lamp(i, q, this.all[i], 1 / SKIES); U.uPart.value[i].set(1 / 3, 1 / 3, i % 3 / 3, Math.floor(i / 3) / 3); }); this.lamp(-1, key, this.keyS); const e = this.paper = Studio.paper(Studio.paper([0, 0, 0], [key]), list, 1 / SKIES); U.uPaper.value.set(...e); this.back(e);
    if (this.first?.width !== w || this.first.height !== h) { this.first?.dispose(); this.first = target(w, h, HALF, { depthBuffer: true, samples: this.few ? 2 : 4, minFilter: T.LinearFilter, magFilter: T.LinearFilter }); } U.uKeyMap.value = maps.key.depthTexture; U.uSkyMap.value = maps.all.depthTexture; this.shoot(this.matrix(C), SKIES, lines, w, h, this.first); U.uKeyMap.value = U.uSkyMap.value = null;
  }
  /** Puts a picture on the screen (to = null) or into a target. still: a Still, mix: how much of the quick picture is still seen. */
  show(still, mix, w, h, to = null) {
    const D = this.develop.uniforms, g = this.look.gain, e = this.paper; if (still?.n) { D.uTex.value = still.sum.texture; const s = still.paper; D.uGain.value.set(still.n / s[0], still.n / s[1], still.n / s[2]).multiplyScalar(g); } else mix = 1; if (mix > 0) { D.uQuick.value = this.first.texture; D.uQuickGain.value.set(g / e[0], g / e[1], g / e[2]); }
    D.uMix.value = mix; D.uAspect.value = w / h; if (!to) this.r.setSize(w, h, false); this.pass(this.develop, to); D.uTex.value = D.uQuick.value = null;
  }
  pass(m, to) { this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.flat, this.dummy); }
  /** A finished picture as a canvas. view: see camera(), or a camera; samples: how many pictures are added up; layer: how much of the print is there; on(part): how far it is. */
  async picture(w, h, { view = {}, samples = 128, layer = this.layer, on } = {}) {
    const s = new Still(this, view.eye ? view : this.camera(view, w / h), w, h, layer); try { for (let i = 0; i < samples; i++) { s.add(); if (i % 4 === 3 || i === samples - 1) { await settled(this.gl); on?.((i + 1) / samples); if (this.gl.isContextLost()) throw new Error('lost'); } }
      const out = target(w, h, T.UnsignedByteType); this.show(s, 0, w, h, out); const px = new Uint8Array(w * h * 4); this.r.readRenderTargetPixels(out, 0, 0, w, h, px); this.r.setRenderTarget(null); out.dispose(); const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), img = new ImageData(w, h); for (let y = 0; y < h; y++) img.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); c.getContext('2d').putImageData(img, 0, 0); return c;
    } finally { s.free(); }
  }
}

/** A photo that takes its time: every picture that is added has the camera on another spot of its lens, another spot of the big lamp and another direction of the sky. */
export class Still {
  constructor(studio, C, w, h, layer = studio.layer) { Object.assign(this, { s: studio, C, w, h, layer, n: 0, paper: [0, 0, 0] }); this.one = target(w, h, HALF, { depthBuffer: true }); this.sum = target(w, h, studio.sums); const r = studio.r; r.setRenderTarget(this.sum); r.setClearColor(0, 0); r.clear(); }
  add() {
    const { s, C, w, h } = this, { U, maps } = s, i = this.n++, was = s.layer; s.layer = this.layer; s.lit = null; s.detail(C, h); const R = Math.sqrt((i * 0.61803398875 + 0.5) % 1) * C.aperture, A = i * 2.39996323, [key, sky] = s.lamps(i), P = this.P ||= s.region(C), j = [(i * 0.7548776662 + 0.5) % 1, (i * 0.569840291 + 0.5) % 1];
    [[-1, key, maps.key], [0, sky, maps.sky]].forEach(([k, q, map]) => { const S = s.sun(q[0], P, map.width, j); s.lamp(k, q, S); s.shadows(map, S.m, true); }); U.uPart.value[0].set(1, 1, 0, 0); Studio.paper(this.paper, [key, sky]); s.back(Studio.paper([0, 0, 0], [key, sky])); U.uPaper.value.set(...this.paper.map(v => v / this.n)); U.uKeyMap.value = maps.key.depthTexture; U.uSkyMap.value = maps.sky.depthTexture;
    s.shoot(s.matrix(C, [R * Math.cos(A), R * Math.sin(A)], [j[0] - 0.5, j[1] - 0.5], w, h), 1, true, w, h, this.one); U.uKeyMap.value = U.uSkyMap.value = null; s.add.uniforms.uTex.value = this.one.texture; s.pass(s.add, this.sum); s.add.uniforms.uTex.value = null; s.layer = was;
  }
  free() { this.one.dispose(); this.sum.dispose(); }
}
