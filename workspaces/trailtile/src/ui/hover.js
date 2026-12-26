// What lies under the pointer, and a quiet light on it. The light is laid over the finished picture, so nothing has to be drawn anew for it, and the picture stays as fine as it is.
import * as T from '../../vendor/three.js';
import { ROLE_IDS } from '../core/design.js';
import { FULL, target } from './light.js';

const u = value => ({ value }), keep = v => Math.max(0, Math.min(1, v)), calm = matchMedia('(prefers-reduced-motion: reduce)');
const WET = ['water', 'stream'], GREEN = ['forest', 'forest2', 'green'], LINED = ['name', 'text', 'route'], IN = 130, OUT = 190, FLASH = 1100;      // LINED: what gets a line around it, and not only a little more light
/** uHow: light on the thing itself, on the line around it, and how wide that is in pixels. A dark breath outside the line keeps it visible on white. */
const HALO = `precision highp float; uniform sampler2D uMask; uniform vec3 uHow, uLine; in vec2 vUv; out vec4 ink;
void main() {
  vec2 px = 1.0 / vec2(textureSize(uMask, 0)); float m = texture(uMask, vUv).r, near = m, far = m; if (uHow.y > 0.0) for (int i = 0; i < 12; i++) { float a = float(i) * 0.5235988; vec2 d = vec2(cos(a), sin(a)) * px * uHow.z; near = max(near, texture(uMask, vUv + d).r); far = max(far, texture(uMask, vUv + d * 2.1).r); }
  float in1 = m * uHow.x, line = (near - m) * uHow.y; ink = vec4(vec3(in1) + pow(uLine, vec3(1.0 / 2.2)) * line, in1 + line + (far - near) * uHow.y * 0.45);
}`;

export class Hover {
  constructor(v) { this.v = v; this.now = this.next = null; this.f = 0; this.key = ''; }
  /**
   * What lies under the pointer, in one word: { what, id, role, at: [x, y, z] in mm, item }. what: 'name' (id: which), 'text' (id: its place on the frame, or 'flag'), 'route', 'building', 'water', 'green', 'ground', 'frame', 'side' (the cut edge of the ground), 'back', or '' beside the piece. role: the part it belongs to. item: the name or text itself.
   * It is what a click there would open: a thin route also counts when the pointer is only near to it.
   */
  under(e) {
    const { v } = this, no = { what: '', id: null, role: null, at: null, item: null }; if (!v.lay) return no; if (v.cam.position.z < 0) return v.peek(e, 0).px[3] ? { ...no, what: 'back', role: 'frame' } : no;
    const n = v.nameAt(e); if (n) return { what: 'name', id: n.it.id, role: 'names', at: [...n.p, n.it.z], item: n.it }; const t = v.textAt(e); if (t) return { what: 'text', id: t.slot, role: t.slot === 'flag' ? 'flag' : 'label', at: [t.x, t.y, v.lay.levels.rim], item: t };
    const h = v.hitAt(e); if (!h) return no; const { role, group } = h; return { what: h.house ? 'building' : role === 'route' ? 'route' : group === 'frame' || group === 'back' ? 'frame' : group === 'side' ? 'side' : group === 'names' ? 'name' : WET.includes(role) ? 'water' : GREEN.includes(role) ? 'green' : 'ground', id: role, role, at: h.at, item: null, dir: h.dir };
  }
  /** Lights up what the pointer rests on; null: nothing any more. */
  set(q) { const k = q && !['', 'ground', 'building', 'side', 'back'].includes(q.what) ? q.what + ' ' + q.id : ''; if (k === (this.next ? this.next.k : '') || this.now?.flash) return; this.next = k ? { ...q, k, roles: q.what === 'water' ? WET : q.what === 'green' ? GREEN : q.what === 'text' ? null : [q.role] } : null; }
  /** Lights a part up for a moment, so that people see what they are about to change. */
  flash(roles) { this.next = null; this.now = roles?.length ? { k: 'flash', roles, flash: performance.now() } : null; this.f = this.now ? 1 : 0; this.key = ''; this.fresh = true; }
  off() { if (this.now?.flash) return; this.next = null; if (this.now) { this.now = null; this.f = 0; this.fresh = true; } }
  /** Moves the light on. True when the picture has to be shown again. */
  step(t) {
    const dt = Math.min(50, t - (this.t || t)), was = this.f; this.t = t; if (this.now?.flash) { const f = keep((t - this.now.flash) / FLASH); this.f = 1 - f * f; if (f >= 1) { this.now = null; this.f = 0; } }
    else if (this.now !== this.next && (!this.now || this.now.k !== this.next?.k)) { this.f = calm.matches ? 0 : keep(this.f - dt / (this.next ? 80 : OUT)); if (!this.f || !this.now) { this.now = this.next; this.f = 0; this.key = ''; } } else if (this.now) this.f = calm.matches ? 1 : keep(this.f + dt / IN);
    if (this.f !== was) this.fresh = true; return this.fresh;
  }
  /** The mask of the thing: white where it can be seen. */
  trace() {
    const { v, now } = this, { light, U, cam, size: [w, h] } = v, k = [now.k, now.roles, w, h, v.shapes, cam.matrixWorld.elements.map(q => q.toFixed(4)), cam.projectionMatrix.elements.map(q => q.toFixed(5))].join(); if (k === this.key) return; this.key = k;
    if (!this.mask || this.mask.width !== w || this.mask.height !== h) { this.mask?.dispose(); this.mask = target(w, h, T.UnsignedByteType, { format: T.RedFormat, samples: 4, depthBuffer: true, minFilter: T.LinearFilter, magFilter: T.LinearFilter }); }
    const it = now.item, a = (it?.deg || 0) * Math.PI / 180, want = U.uWant.value; for (let i = 0; i < want.length; i++) want[i] = !now.roles || now.roles.includes(ROLE_IDS[i - 1]) ? 1 : 0; if (now.what === 'text') want[ROLE_IDS.indexOf('frame') + 1] = 0; U.uAsk.value.set(1, now.what === 'text' || now.what === 'frame' ? 5 : now.what === 'name' ? 3 : 0);
    if (now.what === 'name' && it) { U.uWantAt.value.set(it.x + it.w / 2, it.y + it.h / 2, 1, 0); U.uWantBox.value.set(it.w / 2 + 0.8, it.h / 2 + 0.8, 0, 0); for (let i = 1; i < want.length; i++) want[i] = 1; } else if (now.what === 'text' && it.arc) { U.uWantAt.value.set(0, 0, Math.cos(a), Math.sin(a)); U.uWantBox.value.set(it.w / 2 + 1, it.h, Math.hypot(it.x, it.y), Math.sign(it.y)); } else if (now.what === 'text') { U.uWantAt.value.set(it.x, it.y, Math.cos(a), Math.sin(a)); U.uWantBox.value.set(it.w / 2 + 1, it.h / 2 + 1.5, 0, 0); } else U.uWantBox.value.set(0, 0, 0, 0);
    light.clear(this.mask); light.draw('pick', cam, this.mask); U.uAsk.value.set(0, 0);
  }
  /** Lays the light over what is on the screen. */
  draw() {
    this.fresh = false; const { v, now } = this; if (!now || !this.f || !v.size[0]) return; this.trace(); const m = this.halo ||= new T.ShaderMaterial({ glslVersion: '300 es', uniforms: { uMask: u(null), uHow: u(new T.Vector3()), uLine: v.U.uSpotInk }, vertexShader: FULL, fragmentShader: HALO, depthTest: false, depthWrite: false, blending: 5, blendEquation: 100, blendSrc: 201, blendDst: 205, blendSrcAlpha: 201, blendDstAlpha: 205, transparent: true });
    const f = this.f * this.f * (3 - 2 * this.f), line = LINED.includes(now.what); m.uniforms.uMask.value = this.mask.texture; m.uniforms.uHow.value.set((now.flash ? 0.45 : line ? 0.16 : 0.1) * f, (now.flash ? 0.5 : line ? 0.95 : 0) * f, 1.4); v.light.pass(m, null); m.uniforms.uMask.value = null;
  }
  free() { this.mask?.dispose(); this.halo?.dispose(); this.mask = this.halo = null; this.key = ''; }
}
