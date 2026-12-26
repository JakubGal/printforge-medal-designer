// How the hand moves the camera. The wheel pulls it softly towards the pointer. It never goes down between the houses or into a hill,
// and the further away it is, the more the piece stays in the middle, so that zooming out always leads back to the whole piece.
import * as T from '../../vendor/three.js';

const keep = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = f => f * f * (3 - 2 * f), N = 30, FREE = 4;      // N: cells of the coarse map of heights, FREE: how many mm of air the camera keeps under it

export class Steer {
  constructor(v) {
    this.v = v; this.pull = null; this.far = false; this.key = ''; const { el, ctl } = v; el.removeEventListener('wheel', ctl._onMouseWheel); this.turn = e => this.wheel(e); this.scroll(false);
  }
  /** page: the wheel, and a finger that moves up or down, scroll the page instead of the piece. */
  scroll(page) { const { el } = this.v; this.page = page; this.pull = null; el.style.touchAction = page ? 'pan-y' : 'none'; if (page) el.removeEventListener('wheel', this.turn); else el.addEventListener('wheel', this.turn, { passive: false }); }
  wheel(e) { e.preventDefault(); const { v } = this, d = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1) * (e.ctrlKey ? 7 : 1); if (!v.lay || !d) return; v.moved = true; v.spin = false; v.hold(); v.hover.off(); v.on.touch?.(); this.pull = { left: keep((this.pull?.left || 0) + d * 0.0016, -1.5, 1.5), x: e.clientX, y: e.clientY }; }
  /** The view of the whole piece in this window, worked out again when the piece or the window has changed. */
  get base() {
    const { v } = this, L = v.lay, k = [L.full, L.shape, v.size, Object.values(v.margin || {}), v.land?.top, v.tall, v.apart].join(); if (k !== this.key) { this.key = k; this.at = v.place('start', { spin: false }); this.R = Math.hypot(L.full[2] - L.full[0], L.full[3] - L.full[1]) / 2; v.ctl.minDistance = keep(this.R * 0.32, 26, 42); v.ctl.maxDistance = this.at.dist * 1.5; } return this.at;
  }
  /** Before the controls work out the camera. */
  before(dt) {
    const { v, pull: q } = this; if (!v.lay || !v.size[0]) return; void this.base; if (!q) return; const { cam, ctl } = v, step = Math.abs(q.left) < 0.004 ? q.left : q.left * (1 - Math.exp(-dt * 15)), p = cam.position, g = ctl.target, a = p.distanceTo(g), b = keep(a * Math.exp(step), ctl.minDistance, ctl.maxDistance); q.left -= step; if (!q.left || Math.abs(b - a) < 1e-3) this.pull = null;
    const look = g.clone().sub(p).normalize(); p.addScaledVector(v.ray({ clientX: q.x, clientY: q.y }).direction, a - b); g.copy(p).addScaledVector(look, b); v.draw();
  }
  /** After that: brings the camera back to where people can find their way, softly. */
  after(dt) {
    const { v } = this, { lay: L, cam, ctl } = v; if (!L || !v.size[0] || v.anim || v.below || !v.byHand || cam.position.z < 0) return; const { goal, dist } = this.base, p = cam.position, g = ctl.target, d = p.distanceTo(g), f = 1 - Math.exp(-dt * 16), free = this.R * (0.2 + 0.85 * ease(keep((1 - d / dist) / 0.5))), x = g.x - goal.x, y = g.y - goal.y, l = Math.hypot(x, y); let on = false;
    if (l > free + 0.05) { const s = (1 - free / l) * f; g.x -= x * s; p.x -= x * s; g.y -= y * s; p.y -= y * s; on = true; } const z = keep(g.z, Math.min(0, goal.z), v.light.high) - g.z; if (Math.abs(z) > 0.05) { g.z += z * f; p.z += z * f; on = true; }
    const low = p.z < v.light.high + FREE ? this.roofs(p.x, p.y) + FREE : 0; if (p.z < low - 0.05) { p.z += (low - p.z) * f; on = true; }
    if (on) { cam.lookAt(g); v.draw(); } if (!(Math.abs(d / (this.lens || 1e9) - 1) < 0.25)) { this.lens = d; v.lens(cam, d); }
  }
  /** How high houses and hills stand around a point: a coarse map, made when the camera comes down to them for the first time. */
  roofs(x, y) {
    const { v } = this, [x0, y0, x1, y1] = v.lay.full, kx = N / (x1 - x0), ky = N / (y1 - y0), G = v.land?.grid; if (!G) return 0;
    if (this.of !== G || this.count !== v.g.city.children.length) {
      this.of = G; this.count = v.g.city.children.length; const H = new Float32Array(N * N), put = (a, b, z) => { const i = Math.floor((a - x0) * kx), j = Math.floor((b - y0) * ky); if (i >= 0 && j >= 0 && i < N && j < N && z > H[j * N + i]) H[j * N + i] = z; };
      for (let j = 0; j < G.ny; j += 2) for (let i = 0; i < G.nx; i += 2) put(G.x0 + i * G.g, G.y0 + j * G.g, G.Z[j * G.nx + i]); for (const o of v.g.city.children) { const P = o.geometry.attributes.position.array; for (let i = 0; i < P.length; i += 3) put(P[i], P[i + 1], P[i + 2]); }
      this.H = H.map((_, k) => { const i = k % N, j = (k - i) / N; let z = 0; for (let b = Math.max(0, j - 1); b <= Math.min(N - 1, j + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(N - 1, i + 1); a++) z = Math.max(z, H[b * N + a]); return z; });
    }
    const at = (i, j) => i < 0 || j < 0 || i >= N || j >= N ? 0 : this.H[j * N + i], u = (x - x0) * kx - 0.5, w = (y - y0) * ky - 0.5, i = Math.floor(u), j = Math.floor(w), a = u - i, b = w - j; return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  }
  /** Tells the page when the piece is no longer to be seen as a whole, or has become small, so that it can offer the way back. */
  tell(now) {
    const { v } = this, { lay: L, size: [W, H], margin: m } = v; if (!L || !W || now === undefined && v.anim) return; let on = now; if (on === undefined) {
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, behind = false; const q = new T.Vector3(), M = v.cam.matrixWorldInverse; for (const p of L.outer) for (const z of [0, L.levels.rim || 5]) { q.set(p[0], p[1], z).applyMatrix4(M); if (q.z > -1) { behind = true; break; } q.applyMatrix4(v.cam.projectionMatrix); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
      on = behind || x0 < -1.06 || x1 > 1.06 || y0 < -1.06 || y1 > 1.06 || Math.max((x1 - x0) / 2 / (1 - ((m?.l || 0) + (m?.r || 0)) / W), (y1 - y0) / 2 / (1 - ((m?.t || 0) + (m?.b || 0)) / H)) < 0.6;
    } if (on !== this.far) { this.far = on; v.on.away?.(on); }
  }
}
