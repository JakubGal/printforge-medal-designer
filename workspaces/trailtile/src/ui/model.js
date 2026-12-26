// The open map as the camera of a room sees it when it lies on a table like the model of an architect. A small lasting picture (bake.js) only knows heights; from the side one looks at walls, windows and
// battlements, so here the 3D view draws the real thing, with the lamps of the room instead of its own.
//   const m = new Model(viewer), c = await m.take({ eye, rect, at, turn, size, lamps, table }, { w, h, n })      a canvas: the light on the piece compared with a level white sheet beside it, clear around it
import * as T from '../../vendor/three.js';

const V3 = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), lum = c => c[0] * 0.25 + c[1] * 0.6 + c[2] * 0.15, frac = v => v - Math.floor(v);
/** The same order as in light.js. */
const waves = ([x, y, z]) => [1, x, y, z, x * y, y * z, 3 * z * z - 1, x * z, x * x - y * y], SHARE = [0.25, 0.5, 0.5, 0.5, 0.9375, 0.9375, 0.078125, 0.9375, 0.234375];

export class Model {
  /** until: resolves with true as soon as the 3D view shows the whole map. */
  constructor(viewer, until = async () => true) { this.v = viewer; this.until = until; this.turn = Promise.resolve(); }
  /** The middle of the piece in the numbers of the viewer, its size and its highest point. */
  get box() { const [a, b, c, d] = this.v.lay.full; return { x: (a + c) / 2, y: (b + d) / 2, w: c - a, h: d - b }; }
  /**
   * A camera of the room. eye: [x, y, z] in mm, x to the right, y up, z towards the viewer, the wall is at z = 0 and the camera looks straight at it; rect: [x0, y0, x1, y1] the part of the wall behind the picture;
   * at: where the middle of the back of the piece lies; turn: in degrees, against the clock from above; size: how wide the piece is there.
   */
  camera({ eye, rect, at, turn, size }) {
    const { x: mx, y: my, w } = this.box, k = size / w, a = turn * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), cam = new T.PerspectiveCamera(), dx = (eye[0] - at[0]) / k, dy = (at[2] - eye[2]) / k, D = eye[2] / k, near = D * 0.25, l = v => v / eye[2] * near;
    cam.position.set(mx + dx * c + dy * s, my - dx * s + dy * c, (eye[1] - at[1]) / k); cam.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(V3(c, -s, 0), V3(0, 0, 1), V3(-s, -c, 0)));
    cam.updateProjectionMatrix = () => {}; cam.projectionMatrix.makePerspective(l(rect[0] - eye[0]), l(rect[2] - eye[0]), l(rect[3] - eye[1]), l(rect[1] - eye[1]), near, D * 1.6); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); return cam;
  }
  /** The lamps of the room as the piece sees them, compared with the light on a level sheet: { key, sum: where most light comes from and how much, near: the rays from there, rest: all others, env: these as a smooth sky }. calm: how much of the difference between their colours goes. */
  light({ lamps, at, turn, calm = 0 }, high) {
    const plain = c => { const l = lum(c); return c.map(v => v + (l - v) * calm); }, a = turn * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), rays = lamps.map(([x, y, z, r, g, b, size]) => { const p = [x - at[0], at[2] - z, y - at[1] - high / 2], l = Math.hypot(...p), [u, v, w] = p.map(q => q / l), e = 1 / (l * l); return { d: V3(u * c + v * s, -u * s + v * c, w), e: [r * e, g * e, b * e], soft: Math.min(0.5, size / l) }; }).filter(q => q.d.z > 0.03);
    const level = [0, 0, 0], env = Array.from({ length: 9 }, () => [0, 0, 0]), top = rays.reduce((m, q) => lum(q.e) * q.d.z > lum(m.e) * m.d.z ? q : m); rays.forEach(q => q.e.forEach((v, i) => { level[i] += v * q.d.z; }));
    // the lamp: everything that comes from about there
    const near = rays.filter(q => q.d.dot(top.d) > 0.955), key = V3(), sum = [0, 0, 0]; for (const q of near) { key.addScaledVector(q.d, lum(q.e)); q.e.forEach((v, i) => { sum[i] += v; }); } key.normalize(); const rest = rays.filter(q => !near.includes(q));
    for (const q of rest) waves([q.d.x, q.d.y, q.d.z]).forEach((w, j) => q.e.forEach((v, i) => { env[j][i] += v * w * SHARE[j]; })); const list = L => { let t = 0; return L.map(q => ({ ...q, to: t += lum(q.e) * Math.max(q.d.z, 0.2) })); };
    return { key, sum: plain(sum.map((v, i) => v / level[i])), env: env.map(v => plain(v.map((e, i) => e / level[i]))), near: list(near), rest: list(rest), of: e => plain(e.map((v, i) => v / level[i])) };
  }
  /** Lets the lamps of the room shine in the 3D view while `work` goes on, and puts its own ones back. */
  async lend(how, work) {
    const { v } = this, { light, small, U } = v, high = light.high * how.size / this.box.w, L = this.light(how, high), look = { ...light.look }, table = U.uTable.value.clone(), was = small.busy, { apart } = v, pick = (l, r) => { const end = l.at(-1).to; return l.find(q => q.to >= r * end) || l.at(-1); }, chance = (l, q) => lum(q.e) * Math.max(q.d.z, 0.2) / l.at(-1).to;
    const wobble = (q, i) => { const r = Math.sqrt(frac(0.5 + i * 0.7548776662)) * q.soft * 1.1, a = frac(0.5 + i * 0.569840291) * 6.2831853, x = V3(-q.d.y, q.d.x, 0); if (x.lengthSq() < 1e-6) x.set(1, 0, 0); x.normalize(); const y = V3().crossVectors(q.d, x), d = q.d.clone().addScaledVector(x, r * Math.cos(a)).addScaledVector(y, r * Math.sin(a)).normalize(); if (d.z < 0.02) d.z = 0.02; return d; };
    try {
      small.busy = true; if (apart) { v.lift = null; v.spread(0); } light.tune({ key: L.key.toArray() }); U.uKeyC.value.set(...L.sum); L.env.forEach((e, i) => U.uEnv.value[i].set(...e)); if (how.table) U.uTable.value.setRGB(...how.table);
      light.lampAt = i => wobble(pick(L.near, frac(0.5 + i * 0.6180339887)), i); light.skyAt = i => { if (!L.rest.length) return [V3(0, 0, 1), [0, 0, 0]]; const q = pick(L.rest, frac(0.5 + i * 0.6180339887)), p = chance(L.rest, q); return [wobble(q, i + 0.5), L.of(q.e).map(e => e / p)]; };
      return await work(light);
    } finally { delete light.lampAt; delete light.skyAt; light.tune(look); U.uTable.value.copy(table); small.busy = was; if (apart) v.spread(apart); }
  }
  /** One picture after the other: every one borrows the lamps. n: how many shadows are added up, now: all in one go. stop: tells that nobody needs it any more; then it gives null. */
  take(how, { w, h, n = 48, now = false, stop = () => false }) { return this.turn = this.turn.catch(() => {}).then(async () => stop() || !await this.until() || stop() ? null : this.lend(how, () => this.v.shoot(w, h, { camera: this.camera(how), cut: true, n, now }))); }
}
