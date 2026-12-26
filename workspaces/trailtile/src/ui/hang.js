// Hangs pieces into the photograph of a room, as if they had been there when it was taken.
//   const S = new Hang(canvas); await S.enter(await photo('living', 'day'));     a room of assets/rooms; ownPhoto() in ownwall.js gives the same kind of thing for a picture of the visitor
//   const p = S.put(await opened(baked), { x: 0, y: 1500, turn: 0 });            mm on the wall: x from the middle of the room, y above the floor. { stands: true } or { lies: true }: on the table of the room. A third value, new Model(viewer), draws a lying piece with its real walls
//   S.paint('#8f9b80'); S.look({ x, y, wide }); S.draw(); await S.rest();        the colour of the wall; what the picture shows; waits until all light is worked out
// How it works: the photograph shows the room with a white wall. Beside it lie a mask of the wall, the light on the bare wall, how much of the light in the room comes back from the wall, and the lamps:
// 128 points in the room which together shine on the wall like everything one sees from there. For every piece the graphics card adds up what each of these points gives to each spot of the piece and of the wall
// around it, with the shadows of its mountains and houses. That is the "light picture" of the piece. It only changes when the piece hangs somewhere else, so moving about in the picture costs nothing.
import * as T from '../../vendor/three.js';
import { relief, colourMap } from './bake.js';

const UP = 16, keep = (v, a, b) => Math.max(a, Math.min(b, v)), high = p => { const u = p.up || 0; return u * u * (3 - 2 * u); };      // UP: how many mm a piece comes off the wall in the hand of the visitor, half of that off the table
const LEAN = 12 * Math.PI / 180, HALF = 1016, RG = 1030, MANY = 8, PW = 0.8, lum = c => c[0] * 0.25 + c[1] * 0.6 + c[2] * 0.15, V3 = (x, y, z) => new T.Vector3(x, y, z);
export const few = () => (navigator.deviceMemory || 8) <= 4 || /Android|iPhone|iPad/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));

// ---------------------------------------------------------------- the small programs of the graphics card
const LIGHT = `
  vec3 lin(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
  vec3 raw(vec3 c) { c = lin(c); float q = max(c.r, max(c.g, c.b)); if (q <= 0.72) return c; q = min(q, 0.985); return c * ((0.0784 / (1.0 - q) + 0.44) / q); }      // undoes the shoulder of the curve in which the photograph is kept
  uniform vec3 uLow; uniform vec3 uSpan;      // the light on the bare wall is kept as its logarithm: 8 bits are then as fine beside a lamp as in the dark. Without a span (the wall of the visitor) it is kept like the photograph
  vec3 glow(sampler2D t, vec2 uv) { vec3 c = texture(t, vec2(clamp(uv.x, 0.002, 0.998) * 0.5, clamp(uv.y, 0.002, 0.998))).rgb; return uSpan.x > 0.0 ? exp2(uLow + uSpan * c) : raw(c); }
  vec3 ends(vec3 c) { float p = max(c.r, max(c.g, c.b)); if (p <= 2.2 || uSpan.x <= 0.0) return c; float f = 2.2 * pow(p / 2.2, 2.857); return mix(vec3(1.0), c / p, 1.1867 / (0.15 * (f - 1.0 + 0.0784 / (f - 0.44)) + 1.0)) * 2.2; }      // close to a lamp the photograph ends at 2.2 and gets paler (squeeze in scripts/rooms/pack.py)
  vec3 bare(sampler2D t, vec2 uv) { return ends(glow(t, uv)); }
  vec2 share(sampler2D t, vec2 uv) { return texture(t, vec2(0.5 + clamp(uv.x, 0.002, 0.998) * 0.5, clamp(uv.y, 0.002, 0.998))).rg; }`;
const HEIGHT = `
  uniform sampler2D uH; uniform vec2 uHalf; uniform vec2 uStep; uniform float uUp;      // uUp: a piece that was made larger is also higher
  vec2 cell(vec2 p) { return vec2(p.x / (2.0 * uHalf.x) + 0.5, 0.5 - p.y / (2.0 * uHalf.y)); }
  vec2 spot(vec2 p) { return texture(uH, clamp(cell(p), vec2(0.0), vec2(1.0))).rg * vec2(uUp, 1.0); }
  float in_(vec2 p) { vec2 q = abs(p) - uHalf; return max(q.x, q.y) > 0.0 ? 0.0 : texture(uH, cell(p)).g; }
  float hat(vec2 p) { vec2 q = abs(p) - uHalf; if (max(q.x, q.y) > 0.0) return 0.0; vec2 s = texture(uH, cell(p)).rg; return s.r * uUp * smoothstep(0.25, 0.75, s.g); }
  vec3 slope(vec2 p) { vec2 e = uStep; return normalize(vec3((spot(p - vec2(e.x, 0.0)).r - spot(p + vec2(e.x, 0.0)).r) / (2.0 * e.x), (spot(p - vec2(0.0, e.y)).r - spot(p + vec2(0.0, e.y)).r) / (2.0 * e.y), 1.0)); }`;
/** How bright white paint is at a place: on the wall it is in the picture of the light, a piece that stands on a table brings its own number. */
const PLACE = 'vec3 place(sampler2D t, vec2 uv, vec3 back, vec4 own) { vec2 s = share(t, uv); return own.a > 0.5 ? own.rgb * (1.0 - s.g * back) : bare(t, uv) * (1.0 - s.r * back); }';
/** Adds up some lamps: left the light on every spot and, in alpha, what the bare wall gets there; right what shines in the plastic. */
const GATHER = steps => `precision highp float; precision highp sampler2D;
  in vec2 vUv; layout(location = 0) out vec4 a; layout(location = 1) out vec4 b; uniform vec2 uWide; uniform float uTop; uniform float uWall; uniform vec4 uL[${MANY}]; uniform vec3 uI[${MANY}]; uniform float uTurn; uniform vec3 uEye; ${HEIGHT}
  float dice(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float free(vec3 p, vec3 l, float j) {
    if (l.z < 0.015) return 0.0; float far = (uTop - p.z) / l.z, v = 1.0; if (far <= 0.0) return 1.0;
    for (int i = 0; i < ${steps}; i++) { float s = (float(i) + j) / float(${steps}); s = s * (0.25 + 0.75 * s); vec3 q = p + l * (far * s); v = min(v, 1.0 - smoothstep(0.0, 0.6, hat(q.xy) - q.z)); if (v <= 0.0) break; }
    return v;
  }
  void main() {
    vec2 p = (vUv * 2.0 - 1.0) * uWide; bool on = in_(p) > 0.5; a = b = vec4(0.0); if (!on && uWall < 0.5) return; float h = on ? spot(p).r : 0.0; vec3 n = on ? slope(p) : vec3(0.0, 0.0, 1.0), w = vec3(p, h) + n * 0.3, e = normalize(uEye - w); w.z += 0.05;
    for (int i = 0; i < ${MANY}; i++) {
      float r1 = dice(gl_FragCoord.xy + float(i) * 17.0 + uTurn * 5.588), r2 = fract(r1 * 7.31 + float(i) * 0.618 + uTurn * 0.754), r3 = fract(r2 * 5.17 + 0.37), u = r2 * 6.2832; vec3 at = uL[i].xyz + vec3(cos(u) * sqrt(r1), sin(u) * sqrt(r1), r3 * 2.0 - 1.0) * uL[i].w * 1.1; at.z = max(at.z, uTop + 20.0);
      vec3 mid = vec3(uL[i].xy, max(uL[i].z, uTop + 20.0)), l = mid - w, g = mid - vec3(p, 0.0); float d = dot(l, l), dg = dot(g, g); l /= sqrt(d); a.a += dot(uI[i], vec3(0.25, 0.6, 0.15)) * g.z / sqrt(dg) / dg; float c = dot(n, l); if (c <= 0.0) continue; float f = free(w, normalize(at - w), r3); if (f <= 0.0) continue; vec3 s = uI[i] * (f / d); a.rgb += s * c;
      vec3 m = normalize(l + e); float nh = max(dot(n, m), 0.0), k = nh * nh * (0.09 - 1.0) + 1.0, D = 0.09 / (3.14159 * k * k), F = 0.04 + 0.96 * pow(1.0 - max(dot(m, e), 0.0), 5.0); b.rgb += s * (D * F * 3.14159 * c / (4.0 * max(max(c, dot(n, e)), 0.2)));
    }
  }`;
/** Makes one calm picture of it: how the light on every spot compares with the light on the bare wall there. */
const SETTLE = `precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 o; uniform sampler2D uA; uniform sampler2D uB; uniform vec3 uTone; uniform vec2 uWide; ${HEIGHT}
  void main() {
    ivec2 c = ivec2(gl_FragCoord.xy), top = textureSize(uA, 0) - 1; vec2 mm = 2.0 * uWide / vec2(top + 1), p = (vUv * 2.0 - 1.0) * uWide; float in0 = in_(p), h0 = spot(p).r, all = 0.0; vec4 s = vec4(0.0);
    for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { vec2 q = p + vec2(x, y) * mm; float in1 = in_(q); if ((in1 > 0.5) != (in0 > 0.5)) continue; float w = exp(-float(x * x + y * y) / 2.6) * (in0 > 0.5 ? exp(-abs(spot(q).r - h0) * 3.0) : 1.0); ivec2 k = clamp(c + ivec2(x, y), ivec2(0), top); vec4 a = texelFetch(uA, k, 0); float g = max(a.a, 1e-9); s += w * vec4(a.rgb / (g * uTone), dot(texelFetch(uB, k, 0).rgb, vec3(0.25, 0.6, 0.15)) / g); all += w; }
    o = all > 0.0 ? s / all : vec4(1.0, 1.0, 1.0, 0.0);
  }`;
const AMBIENT = `uniform vec3 uSH[9]; vec3 sky(vec3 n) { return max(uSH[0] + uSH[1] * n.y + uSH[2] * n.z + uSH[3] * n.x + uSH[4] * n.x * n.y + uSH[5] * n.y * n.z + uSH[6] * (3.0 * n.z * n.z - 1.0) + uSH[7] * n.x * n.z + uSH[8] * (n.x * n.x - n.y * n.y), vec3(0.0)); }`;
/** What an eye does in a dim room or before a dark wall, and a camera does not: it looks a little longer at the piece, sees more in its dark colours, and gets used to the colour of the lamp. uEase: how much the dark colours gain, all light, how much of the lamp's colour goes, how much of the difference between a lamp and the blue window. */
const EASE = 'uniform vec4 uEase; float lum(vec3 c) { return dot(c, vec3(0.25, 0.6, 0.15)); } vec3 ease(vec3 c) { return c * pow(0.6 / max(lum(c), 0.075), uEase.x); } vec3 lit(vec3 w) { return mix(w, vec3(lum(w)), uEase.z) * uEase.y; } vec3 calm(vec3 g) { return mix(g, vec3(lum(g)), uEase.w); }';
/** The piece itself. Its colours, times the light of the wall at this place, times its light picture. */
const FACE = `precision highp float; precision highp sampler2D; in vec2 vAt; in vec2 vWall; out vec4 o; uniform sampler2D uMap; uniform sampler2D uGlow; uniform sampler2D uLightPic; uniform vec2 uWide; uniform vec3 uBack; uniform float uGain; uniform float uSoft; uniform float uFine; uniform float uShow; uniform vec4 uOwn; ${LIGHT} ${PLACE} ${HEIGHT} ${AMBIENT} ${EASE}
  void main() {
    if (uShow <= 0.0) discard;
    vec2 uv = cell(vAt); vec4 g = texture(uGlow, vAt / uWide * 0.5 + 0.5); vec3 base = ease(texture(uMap, uv, uFine).rgb), near = textureLod(uMap, uv, 5.0).rgb, all = calm(sky(slope(vAt))); float v = clamp(dot(g.rgb, vec3(0.25, 0.6, 0.15)) / max(dot(all, vec3(0.25, 0.6, 0.15)), 1e-3), 0.0, 1.0);
    vec3 w = lit(place(uLightPic, vWall, uBack, uOwn) * uGain); g.rgb = mix(calm(g.rgb), vec3(1.0), uSoft);
    float far = max(0.55, length(dFdx(vAt)) * 0.9); vec2 rim = vec2(in_(vAt - vec2(far, 0.0)) - in_(vAt + vec2(far, 0.0)), in_(vAt - vec2(0.0, far)) - in_(vAt + vec2(0.0, far))); float cut = clamp(length(rim) * 1.4, 0.0, 1.0) * 0.55 / far;      // the edge of a print is a little round: towards the light it shines, on the other side it is dark
    float to = dot(rim / max(length(rim), 1e-3), normalize(vec2(uSH[3].g, uSH[1].g) + 1e-4)); g.rgb *= 1.0 - cut * clamp(0.5 - to, 0.0, 0.7); g.a += cut * max(to + 0.1, 0.0) * 0.26 * (1.0 - lum(base)); o = vec4(w / ${PW} * (base * (g.rgb + all * (1.0 - v) * near * 0.8 * (1.0 - uSoft)) + g.a), 1.0) * uShow;
  }`;
const SIDE = `precision highp float; precision highp sampler2D; in vec3 vN; in vec3 vCol; in float vUp; in vec2 vWall; out vec4 o; uniform sampler2D uLightPic; uniform vec3 uBack; uniform vec3 uPaint; uniform float uGain; uniform float uWall; uniform float uShow; uniform vec4 uOwn; ${LIGHT} ${PLACE} ${AMBIENT} ${EASE}
  void main() { if (uShow <= 0.0) discard; vec3 w = lit(place(uLightPic, vWall, uBack, uOwn) * uGain); float deep = mix(1.0, smoothstep(-0.35, 1.0, vUp), uWall); o = vec4(w / ${PW} * ease(vCol) * (calm(sky(normalize(vN))) * deep + uPaint * 0.42 * uWall * (0.4 + 0.6 * deep)) + w * 0.012, 1.0) * uShow; }`;
/** The shadow of a piece on the table and of its feet on a flat place: on the table itself or on the wall behind it. */
const CAST = steps => `precision highp float; precision highp sampler2D; in vec2 vUv; layout(location = 0) out vec4 a; layout(location = 1) out vec4 b; uniform vec3 uO; uniform vec3 uX; uniform vec3 uY; uniform vec3 uN; uniform mat4 uInv; uniform vec4 uL[${MANY}]; uniform vec3 uI[${MANY}]; uniform float uTurn; uniform float uTop; uniform vec3 uFeet[4]; ${HEIGHT}
  float dice(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  bool hits(vec3 p, vec3 d, vec3 lo, vec3 hi) { vec3 u = (lo - p) / d, v = (hi - p) / d, m = min(u, v), n = max(u, v); return max(max(m.x, m.y), max(m.z, 0.0)) < min(min(n.x, n.y), min(n.z, 1.0)); }
  void main() {
    vec3 p = uO + vUv.x * uX + vUv.y * uY + uN * 0.4, q = (uInv * vec4(p, 1.0)).xyz; a = b = vec4(0.0);
    for (int i = 0; i < ${MANY}; i++) {
      float r1 = dice(gl_FragCoord.xy + float(i) * 17.0 + uTurn * 5.588), r2 = fract(r1 * 7.31 + float(i) * 0.618 + uTurn * 0.754), r3 = fract(r2 * 5.17 + 0.37), t = r2 * 6.2832; vec3 at = uL[i].xyz + vec3(cos(t) * sqrt(r1), sin(t) * sqrt(r1), r3 * 2.0 - 1.0) * uL[i].w * 1.1, l = at - p, mid = uL[i].xyz - p; float d = dot(mid, mid), c = dot(uN, mid) / sqrt(d); if (c <= 0.0) continue; vec3 e = uI[i] * c / d; b.rgb += e;
      vec3 m = (uInv * vec4(at, 1.0)).xyz - q; float u = -q.z / m.z, v = (uTop - q.z) / m.z, lo = clamp(min(u, v), 0.0, 1.0), hi = clamp(max(u, v), 0.0, 1.0); bool shut = hits(p, l, uFeet[0], uFeet[1]) || hits(p, l, uFeet[2], uFeet[3]); if (!shut && hi > lo) for (int j = 0; j < ${steps}; j++) { vec3 k = q + m * mix(lo, hi, (float(j) + r3) / float(${steps})); if (k.z < hat(k.xy)) { shut = true; break; } } if (!shut) a.rgb += e;
    }
  }`;
const EVEN = `precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 o; uniform sampler2D uA; uniform sampler2D uB; void main() { ivec2 c = ivec2(gl_FragCoord.xy), top = textureSize(uA, 0) - 1; vec3 s = vec3(0.0), t = s; for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { ivec2 k = clamp(c + ivec2(x, y), ivec2(0), top); float w = exp(-float(x * x + y * y) / 3.0); s += w * texelFetch(uA, k, 0).rgb; t += w * texelFetch(uB, k, 0).rgb; } o = vec4(s / max(t, vec3(1e-9)), 1.0); }`;
/** Everything together: room, wall in its colour, shadows, pieces, and then the curve of the film. */
const JOIN = `precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 o; uniform sampler2D uPhoto; uniform sampler2D uMask; uniform sampler2D uLightPic; uniform sampler2D uShade; uniform sampler2D uPiece; uniform sampler2D uNear; uniform float uStands; uniform vec4 uView; uniform vec4 uFrame; uniform vec4 uWhole; uniform vec3 uPaint; uniform vec3 uBack; uniform vec3 uBackThings; uniform float uGrain; uniform float uTouch; uniform float uSharp; uniform float uPlain; uniform float uExpo; uniform sampler2D uPhoto2; uniform sampler2D uMask2; uniform vec4 uPart; uniform float uMore; ${LIGHT}
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  float wall(vec2 p, float fine, vec2 gx, vec2 gy) { float m = textureGrad(uMask, p, gx, gy).r; if (fine < 0.01) return m; vec2 k = 1.0 / (uPart.zw - uPart.xy); return mix(m, textureGrad(uMask2, (p - uPart.xy) * k, gx * k, gy * k).r, fine); }
  vec3 thing(vec2 p, float fine, vec2 gx, vec2 gy) { vec3 c = raw(textureGrad(uPhoto, p, gx, gy).rgb); if (fine < 0.01) return c; vec2 k = 1.0 / (uPart.zw - uPart.xy); return mix(c, raw(textureGrad(uPhoto2, (p - uPart.xy) * k, gx * k, gy * k).rgb), fine); }
  void main() {
    vec2 uv = vec2(mix(uView.x, uView.z, vUv.x), mix(uView.w, uView.y, vUv.y)), gx = dFdx(uv) * exp2(uSharp), gy = dFdy(uv) * exp2(uSharp); vec3 P = raw(texture(uPhoto, uv, uSharp).rgb), c; vec4 piece = texture(uPiece, vUv); vec3 dark = texture(uShade, vUv).rgb; vec2 two = texture(uMask, uv, uSharp).rg;
    vec2 at2 = (uv - uPart.xy) / (uPart.zw - uPart.xy), in2 = smoothstep(vec2(0.0), vec2(0.03), min(at2, 1.0 - at2)); float fine = uMore * in2.x * in2.y; at2 = clamp(at2, 0.0, 1.0); P = mix(P, raw(texture(uPhoto2, at2, uSharp).rgb), fine); two = mix(two, texture(uMask2, at2, uSharp).rg, fine);      // the part near the pieces, taken from nearer
    if (uPlain > 0.5) { vec2 off = abs(uv - 0.5); c = max(off.x, off.y) > 0.5 ? vec3(0.694, 0.661, 0.610) : P * dark * (1.0 - piece.a); c += piece.rgb; }      // a photo of the visitor, and paper around it
    else {
      vec2 mm = mix(uFrame.xw, uFrame.zy, uv), at = (mm - uWhole.xy) / uWhole.zw; float M = two.r; vec3 G = glow(uLightPic, at), B = ends(G); vec2 s = share(uLightPic, at); vec3 F = clamp(P - M * B, vec3(0.0), P) * clamp((1.0 - M) * 40.0, 0.0, 1.0); float hot = smoothstep(0.7, 1.3, max(B.r, max(B.g, B.b)));
      if (hot > 0.0) {      // beside a lamp one step of 8 bits of the bright wall is more than all the light of a thing before it: at its edge the thing gets the colour that it has a little further inside
        vec2 d = max((abs(gx) + abs(gy)) * 1.2, mix(1.2 / vec2(textureSize(uPhoto, 0)), (uPart.zw - uPart.xy) * 1.2 / vec2(textureSize(uPhoto2, 0)), fine)), n = vec2(wall(uv - vec2(d.x, 0.0), fine, gx, gy) - wall(uv + vec2(d.x, 0.0), fine, gx, gy), wall(uv - vec2(0.0, d.y), fine, gx, gy) - wall(uv + vec2(0.0, d.y), fine, gx, gy)); float far = length(n);
        if (far > 0.02) { vec2 q = uv + n / far * d * 2.0; F = mix(F, thing(q, fine, gx, gy) * (1.0 - M), hot * smoothstep(0.25, 0.03, wall(q, fine, gx, gy))); }
      }
      vec3 wall = mix(P - F, B, smoothstep(0.97, 1.0, textureLod(uMask, uv, 5.0).r)); wall = mix(wall, M * G, smoothstep(0.85, 1.2, max(G.r, max(G.g, G.b))) * smoothstep(0.55, 0.3, max(uPaint.r, max(uPaint.g, uPaint.b))));      // far from all things the wall comes from the calm picture of its light, which has no traces of packing; in the glow of a lamp also beside them, because there a dark paint would show the steps of 8 bits and where the photograph ends
      float rough = (soft(mm / 1.7) + 0.6 * soft(mm / 0.8 + 7.0) - soft((mm - vec2(-0.5, 0.35)) / 1.7) - 0.6 * soft((mm - vec2(-0.5, 0.35)) / 0.8 + 7.0)) * 0.05 * uTouch;      // paint from a roller, seen close up
      c = F * (1.0 - s.g * uBackThings) * mix(vec3(1.0), dark, two.g * uStands) + wall * (uPaint / ${PW}) * (1.0 - s.r * uBack) * (1.0 + rough) * dark * (1.0 - piece.a) + M * piece.rgb;
    }
    if (uStands > 0.5) { vec4 n = texture(uNear, vUv); c = c * (1.0 - n.a) + n.rgb; }
    c *= uExpo; float p = max(c.r, max(c.g, c.b)); if (p > 0.72) { float q = 1.0 - 0.0784 / (p - 0.44); c *= q / p; c = mix(c, vec3(q), (1.0 - uPlain) * (1.0 - 1.0 / (0.15 * (p - q) + 1.0))); }
    c = mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0031308)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); c += (1.0 - uPlain) * 0.2 * (c - c * c) * (2.0 * c - 1.0); c += (hash(gl_FragCoord.xy) + hash(gl_FragCoord.xy + 91.7) - 1.0) * uGrain * (1.0 - uPlain * 0.7); o = vec4(c, 1.0);
  }`;
/** The picture of a model (model.js): the light on it, compared with a level white sheet, as the 3D view writes it for a screen. Here it becomes light again and gets the brightness of its place on the table. */
const SHOT = `precision highp float; precision highp sampler2D; in vec2 vUv; in vec3 vFall; in vec2 vWall; out vec4 o; uniform sampler2D uShot; uniform sampler2D uLightPic; uniform vec3 uBack; uniform float uGain; uniform float uShow; uniform float uIn; uniform vec4 uOwn; ${LIGHT} ${PLACE} ${EASE}
  void main() {
    vec4 t = texture(uShot, vUv, -0.5); if (t.a < 0.002) discard; vec3 c = lin(clamp(t.rgb / t.a, 0.0, 1.0)); float q = max(c.r, max(c.g, c.b)); if (q > 0.7) c *= (0.7 + 0.8 * (1.0 - pow(max(0.0, (1.0 - q) / 0.3), 0.375))) / q;
    vec4 m = textureLod(uShot, vUv, 5.0); c *= pow(0.6 / max(lum(lin(clamp(m.rgb / max(m.a, 0.05), 0.0, 1.0))), 0.075), uEase.x);      // the eye gets used to the whole part, so its shadows stay
    o = vec4(lit(place(uLightPic, vWall, uBack, uOwn) * uGain) * vFall / ${PW} * c, 1.0) * (t.a * uShow * uIn);
  }`;
const QUAD = 'out vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const POSE = 'uniform mat4 uClip; uniform mat4 uPose; uniform mat4 uSpot; vec2 onWall(vec3 p) { vec4 q = uSpot * vec4(p.xy, 0.0, 1.0); return q.xy / q.w; }';
const PLUS = { blending: 5, blendSrc: 201, blendDst: 201, blendSrcAlpha: 201, blendDstAlpha: 201, transparent: true }, TIMES = { blending: 5, blendSrc: 200, blendDst: 202, transparent: true, side: 2 }, OVER = { blending: 5, blendSrc: 201, blendDst: 205, blendSrcAlpha: 201, blendDstAlpha: 205, transparent: true, side: 2 };
const program = (vs, fs, uniforms, more = {}) => new T.ShaderMaterial({ glslVersion: '300 es', vertexShader: vs, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, ...more });
const half = v => { if (v <= 0) return 0; let e = Math.floor(Math.log2(v)); if (e < -14) return Math.round(v * 16777216); if (e > 15) return 31743; let m = Math.round((v / 2 ** e - 1) * 1024); if (m === 1024) { m = 0; e++; } return (e + 15) << 10 | m; };

// ---------------------------------------------------------------- photographs
const FOLDER = new URL('../../assets/rooms/', import.meta.url), kept = new Map();
const picture = async f => { const r = await fetch(new URL(f, FOLDER)); if (!r.ok) throw new Error(f); return createImageBitmap(await r.blob(), { colorSpaceConversion: 'none' }); };
const once = (k, go) => { let p = kept.get(k); if (p) kept.delete(k); else { p = go(); p.catch(() => kept.delete(k)); } kept.set(k, p); while (kept.size > (few() ? 2 : 5)) kept.delete(kept.keys().next().value); return p; };
/** One room in one mood: { name, mood, photo, mask, light, eye: { m, at }, frame, lamps, ...the numbers of the room }. small: the narrow picture for phones. */
export function photo(name, mood = 'day', small = false) {
  return once([name, mood, small].join(), async () => {
    const s = small ? '-s' : '', [info, p, m, l] = await Promise.all([fetch(new URL(name + '.json', FOLDER)).then(r => { if (!r.ok) throw new Error(name); return r.json(); }), picture(`${name}-${mood}${s}.webp`), picture(`${name}-mask${s}.webp`), picture(`${name}-${mood}-light.webp`)]), whole = info.frame, frame = small ? info.small : info.big || whole, [ex, D, ey] = [info.eye[0], -info.eye[1], info.eye[2]], w = frame[2] - frame[0], h = frame[3] - frame[1];
    return { ...info, name, mood, small, photo: p, mask: m, light: l, frame, whole, near: (small && info.near_s) || info.near, aspect: p.width / p.height, wide: w, eye: { at: [ex, ey, D], m: [[1 / w, 0, (frame[0] - ex) / D / w, -frame[0] / w], [0, -1 / h, -(frame[3] - ey) / D / h, frame[3] / h], [0, 0, -1 / D, 1]] }, lamps: info[mood].lights, lamps2: info[mood].table, back: info[mood].back, low: info[mood].low, span: info[mood].span };
  });
}
/** The part of a room near the pieces, taken from nearer. */
export const nearer = r => once([r.name, r.mood, r.small, 'near'].join(), async () => { const s = r.small && r.near_s ? '-s' : '', [p, m] = await Promise.all([picture(`${r.name}-${r.mood}-near${s}.webp`), picture(`${r.name}-mask-near${s}.webp`)]); return { photo: p, mask: m, frame: r.near }; });

// ---------------------------------------------------------------- the picture
export class Hang {
  constructor(canvas, { still = false, calm = false } = {}) {
    this.few = few(); this.still = still; this.calm = calm;      // calm: nothing fades in
    this.canvas = canvas; const r = this.r = new T.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: still }); r.outputColorSpace = T.SRGBColorSpace; r.toneMapping = T.NoToneMapping; r.autoClear = false; r.info.autoReset = true; if (!r.extensions.has('EXT_color_buffer_float') && !r.extensions.has('EXT_color_buffer_half_float')) throw new Error('no float pictures');
    this.pieces = []; this.jobs = []; this.dpr = 1; this.view = { x: 0, y: 1500, wide: 3000 }; this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.plain = new T.Mesh(new T.PlaneGeometry(2, 2)); this.plain.frustumCulled = false; this.flat = new T.Scene(); this.flat.add(this.plain); this.scene = new T.Scene(); this.wallScene = new T.Scene(); this.nearScene = new T.Scene(); this.wall3 = [PW, PW, PW]; this.clip = new T.Matrix4(); this.spot = new T.Matrix4();
    const u = v => ({ value: v }); this.U = { uClip: u(this.clip), uSpot: u(this.spot), uLightPic: u(null), uBack: u(V3(0, 0, 0)), uPaint: u(V3(PW, PW, PW)), uGain: u(1), uLow: u(V3(0, 0, 0)), uSpan: u(V3(0, 0, 0)), uEase: u(new T.Vector4(0, 1, 0, 0)), uFine: u(still ? -0.9 : -0.3) };
    this.join = program(QUAD, JOIN, { ...this.U, uPhoto: u(null), uMask: u(null), uShade: u(null), uPiece: u(null), uNear: u(null), uStands: u(0), uView: u(new T.Vector4()), uFrame: u(new T.Vector4()), uWhole: u(new T.Vector4()), uBackThings: u(V3(0, 0, 0)), uGrain: u(0.012), uTouch: u(1), uSharp: u(-0.4), uPlain: u(0), uExpo: u(1), uPhoto2: u(null), uMask2: u(null), uPart: u(new T.Vector4(2, 2, 3, 3)), uMore: u(0) });
    this.steps = still ? 56 : this.few ? 18 : 28; this.rounds = still ? 4 : 1;      // a finished picture has time: longer rays and every lamp four times
     this.gather = program(QUAD, GATHER(this.steps), { uH: u(null), uHalf: u(null), uStep: u(null), uUp: u(1), uWide: u(null), uTop: u(1), uWall: u(1), uL: u(Array.from({ length: MANY }, () => new T.Vector4())), uI: u(Array.from({ length: MANY }, () => V3(0, 0, 0))), uTurn: u(0), uEye: u(V3(0, 0, 1000)) }, PLUS);
    this.cast = program(QUAD, CAST(7), { uH: u(null), uHalf: u(null), uStep: u(null), uUp: u(1), uO: u(V3(0, 0, 0)), uX: u(V3(0, 0, 0)), uY: u(V3(0, 0, 0)), uN: u(V3(0, 0, 0)), uInv: u(new T.Matrix4()), uL: this.gather.uniforms.uL, uI: this.gather.uniforms.uI, uTurn: u(0), uTop: u(1), uFeet: u([0, 1, 2, 3].map(() => V3(0, 0, 0))) }, PLUS); this.castFlat = program(QUAD, CAST(still ? 40 : this.few ? 14 : 24), this.cast.uniforms, PLUS); this.even = program(QUAD, EVEN, { uA: u(null), uB: u(null) });
    this.settle = program(QUAD, SETTLE, { uH: u(null), uHalf: u(null), uStep: u(null), uUp: u(1), uWide: u(null), uA: u(null), uB: u(null), uTone: u(V3(1, 1, 1)) });
  }
  Pose = T.Matrix4;
  target(w, h, more = {}) { return new T.WebGLRenderTarget(w, h, { type: HALF, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false, generateMipmaps: false, ...more }); }
  pass(m, t) { this.plain.material = m; this.r.setRenderTarget(t); this.r.render(this.flat, this.cam); }
  texture(bitmap, smooth = true) { const t = new T.Texture(bitmap); t.flipY = false; t.generateMipmaps = smooth; t.minFilter = smooth ? T.LinearMipmapLinearFilter : T.LinearFilter; t.magFilter = T.LinearFilter; t.anisotropy = 1; t.needsUpdate = true; return t; }

  /** Steps into a room. Pieces that hang already stay where they are and get the light of the new room. */
  enter(room) {
    const J = this.join.uniforms; this.detail(null); for (const k of ['uPhoto', 'uMask']) J[k].value?.dispose(); this.U.uLightPic.value?.dispose(); this.room = room; J.uPhoto.value = this.texture(room.photo); J.uMask.value = room.mask ? this.texture(room.mask) : null; this.U.uLightPic.value = this.texture(room.light, false); J.uFrame.value.set(...room.frame); J.uPlain.value = room.plain ? 1 : 0; this.U.uGain.value = room.gain ?? 1; this.U.uLow.value.set(...(room.low || [0, 0, 0])); this.U.uSpan.value.set(...(room.span || [0, 0, 0]));
    const f = room.whole || room.frame; this.wallUv = [f[2] - f[0], f[3] - f[1], f[0], f[3]]; J.uWhole.value.set(f[0], f[3], f[2] - f[0], f[1] - f[3]);      // the picture of the light covers more than a cut photograph
    this.paint(this.colour || '#ffffff'); for (const p of this.pieces) { p.lit = null; this.place(p); } this.look(); return this;
  }
  /** Lays the finer picture of a part of the room over the photograph: what nearer() gives, or null. */
  detail(d) {
    const J = this.join.uniforms; if (this.fine) { J.uPhoto2.value.dispose(); J.uMask2.value.dispose(); } this.fine = d; J.uMore.value = 0; J.uPhoto2.value = J.uPhoto.value; J.uMask2.value = J.uMask.value; J.uPart.value.set(2, 2, 3, 3); this.dirty = true; if (!d) return;
    const [a, b, c, e] = this.room.frame, w = c - a, h = e - b; J.uPhoto2.value = this.texture(d.photo); J.uMask2.value = this.texture(d.mask); J.uPart.value.set((d.frame[0] - a) / w, (e - d.frame[3]) / h, (d.frame[2] - a) / w, (e - d.frame[1]) / h);
  }
  /** Whether the photograph is too soft for what the picture shows now. */
  get soft() { return this.room.near && !this.fine && this.canvas.width / this.view.wide > this.room.photo.width / this.room.wide * 1.12; }
  /** The colour of the wall. '#ffffff' leaves the white paint of the photograph. as: how much light it gives back right now, while one colour goes over into another. */
  paint(hex, as) {
    this.colour = hex; const own = this.room?.plain, p = own ? this.room.tint : as || wallOf(hex), k = this.room?.back || 0, f = p.map(v => 1 - v * (1 - PW * k) / (PW * (1 - v * k))); this.wall3 = p; this.U.uPaint.value.set(...p); this.U.uBack.value.set(...f); this.join.uniforms.uBackThings.value.set(...f);
    const night = own ? this.room.dim : this.room?.mood === 'evening' ? 1 : 0, above = this.room?.table?.tone ? 0.25 : 1, dim = own ? 0 : 1 - Math.min(1, lum(p) / PW); this.U.uEase.value.set(0.1 + 0.2 * night + 0.09 * dim, 1 + above * (0.42 * night + 0.12 * dim), own ? 0.3 * night : 0.5, 0.2 + 0.4 * night); this.join.uniforms.uExpo.value = 1 + above * 0.28 * dim; this.dirty = true;      // on a table under its lamp there is light enough
  }
  /** What the picture shows: its middle and its width, in mm on the wall. */
  look(v = {}) { Object.assign(this.view, v); this.aim(); this.dirty = true; if (!this.still) this.closer(); }
  /** The part of the photograph that is seen: [u0, v0, u1, v1]. */
  crop(v = this.view, W = this.canvas.width, H = this.canvas.height) { const f = this.sight, u = (v.x - f[0]) / (f[2] - f[0]), w = (f[3] - v.y) / (f[3] - f[1]), s = v.wide / (f[2] - f[0]), t = s * H / W * this.room.aspect; return [u - s / 2, w - t / 2, u + s / 2, w + t / 2]; }
  /** The photograph in the numbers of `view`. In our rooms these are mm on the wall. A photo of the visitor has its own, dots of the photo, because its scale can change and it can be taken from the side. */
  get sight() { return this.room.look || this.room.frame; }
  /** The same photo with another scale or tilt: every piece stays where it is seen and changes its size. done: also work out the light again. */
  regauge(more, done) { const at = this.pieces.map(p => this.toPhoto(p.x, p.y)); Object.assign(this.room, more); this.aim(); this.pieces.forEach((p, i) => { const [x, y] = this.toWall(...at[i]), lit = p.lit; p.lit = { x, y, turn: p.turn, on: p.feet?.on || '' }; this.place(p, { x, y }); p.lit = lit; if (done) this.relight(p); }); }
  toPhoto(x, y, z = 0) { const m = this.room.eye.m, q = m.map(r => r[0] * x + r[1] * y + r[2] * z + r[3]); return [q[0] / q[2], q[1] / q[2], q[2]]; }
  /** mm on the wall under a spot of the photograph. z: how far before the wall. */
  toWall(u, v, z = 0) { const m = this.room.eye.m, a = [0, 1].map(i => m[0][i] - u * m[2][i]), b = [0, 1].map(i => m[1][i] - v * m[2][i]), c = -(m[0][2] - u * m[2][2]) * z - (m[0][3] - u * m[2][3]), d = -(m[1][2] - v * m[2][2]) * z - (m[1][3] - v * m[2][3]), k = a[0] * b[1] - a[1] * b[0]; return [(c * b[1] - a[1] * d) / k, (a[0] * d - c * b[0]) / k]; }
  aim() {
    if (!this.room) return; const c = this.box = this.crop(), m = this.room.eye.m, su = 2 / (c[2] - c[0]), sv = 2 / (c[3] - c[1]), mu = (c[0] + c[2]) / 2, mv = (c[1] + c[3]) / 2, n = 0.3, f = 3, a = (f + n) / (f - n), b = 2 * f * n / (f - n), e = m[2]; this.clip.set(...[0, 1, 2, 3].map(i => (m[0][i] - mu * e[i]) * su), ...[0, 1, 2, 3].map(i => -(m[1][i] - mv * e[i]) * sv), ...[0, 1, 2, 3].map(i => a * e[i] - (i === 3 ? b : 0)), ...e);
    const [w, h, x, y] = this.wallUv; if (this.room.flatLight) this.spot.set(...m[0], ...m[1], 0, 0, 0, 0, ...m[2]); else this.spot.set(1 / w, 0, 0, -x / w, 0, -1 / h, 0, y / h, 0, 0, 0, 0, 0, 0, 0, 1); this.join.uniforms.uView.value.set(...c);
  }

  // ---------------------------------------------------------------- pieces
  /** Hangs a piece. o: what opened() gives. */
  put(o, at = {}, model = null) {
    const long = Math.max(...o.size), { top, side } = relief(o, this.still ? 420 : this.few ? 150 : 230), u = v => ({ value: v }), n = o.w * o.h, d = new Uint16Array(n * 2), far = this.margin(o), pose = new T.Matrix4(); const z = fillOut(o); for (let i = 0; i < n; i++) { d[i * 2] = half(z[i]); d[i * 2 + 1] = o.z[i] >= 0 ? 15360 : 0; }
    const H = new T.DataTexture(d, o.w, o.h, RG, HALF); H.minFilter = H.magFilter = T.LinearFilter; H.generateMipmaps = false; H.needsUpdate = true; const own = { uH: u(H), uHalf: u(new T.Vector2(o.size[0] / 2, o.size[1] / 2)), uStep: u(new T.Vector2(o.size[0] / o.w, o.size[1] / o.h)), uUp: u(1), uWide: u(new T.Vector2(o.size[0] / 2 + far, o.size[1] / 2 + far)), uPose: u(pose), uMap: u(colourMap(o)), uGlow: u(null), uSH: u(Array.from({ length: 9 }, () => V3(0, 0, 0))), uWall: u(1), uSoft: u(1), uShow: u(this.still || this.calm ? 1 : 0), uOwn: u(new T.Vector4()), uLift: u(0), uDrop: u(new T.Vector2()), uThere: u(0) };
    const S = { ...this.U, ...own }, face = new T.Mesh(top, program(`${POSE} out vec2 vAt; out vec2 vWall; void main() { vAt = position.xy; vec4 w = uPose * vec4(position, 1.0); vWall = onWall(w.xyz); gl_Position = uClip * w; }`, FACE, S, { depthTest: true, depthWrite: true })), edge = new T.Mesh(side, program(`${POSE} in vec3 color; uniform float uRim; out vec3 vN; out vec3 vCol; out float vUp; out vec2 vWall; void main() { vN = normal; vCol = color; vUp = position.z / uRim; vec4 w = uPose * vec4(position, 1.0); vWall = onWall(w.xyz); gl_Position = uClip * w; }`, SIDE, { ...S, uRim: u(Math.max(o.rim, 1)) }, { depthTest: true, depthWrite: true }));
    // the shadow on the wall. Right beside the outline the light picture already mixes with the bright top of the piece, so it is read a little further out there
    const patch = new T.Mesh(new T.PlaneGeometry(2, 2), program(`${POSE} uniform vec2 uWide; out vec2 vAt; void main() { vAt = position.xy; gl_Position = uClip * (uPose * vec4(position.xy * uWide, 0.0, 1.0)); }`, `precision highp float; precision highp sampler2D; in vec2 vAt; out vec4 o; uniform sampler2D uGlow; uniform vec2 uWide; uniform float uSoft; uniform float uLift; uniform float uThere; uniform vec2 uDrop; ${HEIGHT} void main() { float e = max(abs(vAt.x), abs(vAt.y)); vec2 p = vAt * uWide, q = uStep * 1.3, d = vec2(in_(p + vec2(q.x, 0.0)) - in_(p - vec2(q.x, 0.0)), in_(p + vec2(0.0, q.y)) - in_(p - vec2(0.0, q.y))); if (dot(d, d) > 1e-4) p -= normalize(d) * 1.4; vec3 g = min(texture(uGlow, p / uWide * 0.5 + 0.5).rgb, vec3(1.0)); float in1 = 1.0 - smoothstep(0.82, 1.0, e), s = 0.0; if (uLift > 0.0) for (int i = 0; i < 32; i++) { float a = float(i) * 2.39996; s += in_(vAt * uWide - uDrop + sqrt((float(i) + 0.5) / 32.0) * (4.0 + 24.0 * uLift) * vec2(cos(a), sin(a))) / 32.0; } o = vec4(mix(vec3(1.0), mix(vec3(1.0), g, in1 * (1.0 - uSoft) * (1.0 - 0.4 * uLift)) * (1.0 - 0.46 * uLift * s * in1), uThere), 1.0); }`, S, TIMES));      // uLift: a piece in the hand of the visitor hangs a little off the wall, and its shadow gets wide and soft
    for (const m of [face, edge, patch]) m.frustumCulled = false; this.scene.add(face, edge); this.wallScene.add(patch); const p = { o, long, own, S, face, edge, patch, pose, model, x: 0, y: 1500, z: 0, turn: 0, ...at, glow: null }; this.pieces.push(p); this.place(p); return p;
  }
  margin(o) { return Math.min(120, Math.max(45, o.top * 4.5)); }
  /** Moves a piece. Its light is worked out again when the hand lets go (relight). at.stands: on the table of the room instead of on the wall; at.lies: flat on the table, z from the wall, turned as one likes. */
  place(p, at = {}) {
    Object.assign(p, at); const on = this.pose(p), t = this.room?.table; if (on !== (p.feet?.on || '')) this.rise(p, on); if (on) { p.feet.at.makeTranslation(p.x, t.y + UP / 2 * high(p), t.z); for (const c of p.feet.casts) if (c.put) c.mesh.material.uniforms.uO.value.set(c.put.o[0] + p.x - c.from[0], c.put.o[1], c.put.o[2] + (on === 'lies' ? p.z - c.from[1] : 0)); }      // the shadow goes along
    this.dirty = true; if (p.whirls) return p; if (!p.lit || p.lit.turn !== p.turn || p.lit.on !== on || Math.hypot(p.lit.x - p.x, p.lit.y - p.y) > 400) this.relight(p); return p;
  }
  /** Takes a piece a little off its place (1), or puts it back (0), as a hand does that is about to move it. */
  lift(p, to) { if ((p.to || 0) === to) return; p.to = to; p.up ||= 0; if (this.calm) { p.up = to; this.raise(p); } }
  raise(p) { const u = high(p), s = p.own.uSH.value, l = Math.hypot(s[3].y, s[1].y) || 1; this.pose(p); if (p.feet) p.feet.at.makeTranslation(p.x, this.room.table.y + UP / 2 * u, this.room.table.z); p.own.uLift.value = u; p.own.uDrop.value.set(-s[3].y / l * 26 * u, -s[1].y / l * 26 * u - 6 * u); this.dirty = true; }
  /** Works out how a piece hangs, stands or lies; gives '' for the wall, 'stands' or 'lies'. */
  pose(p) {
    const u = high(p), k = 1 + 0.028 * u, t = (p.stands || p.lies) && this.room?.table; if (!t) { p.pose.makeRotationZ(p.turn * Math.PI / 180).scale(V3(k, k, 1)).setPosition(p.x, p.y, UP * u); p.z = 0; return ''; }
    if (p.lies) { p.y = t.y; p.z = p.z || t.z; p.pose.makeRotationX(-Math.PI / 2).multiply(new T.Matrix4().makeRotationZ(p.turn * Math.PI / 180)).setPosition(p.x, p.y + UP / 2 * u, p.z); return 'lies'; }
    const low = -Math.min(...p.o.outer.map(q => q[1])); p.turn = 0; p.z = t.z; p.y = t.y + (p.o.shape === 'circle' ? 1.5 : 5.6) + low * Math.cos(LEAN); p.pose.makeRotationX(-LEAN).setPosition(p.x, p.y + UP / 2 * u, t.z - low * Math.sin(LEAN)); return 'stands';
  }
  /** Something new in the place of a piece, which stays the same piece for whoever holds it. The old picture is seen until the light on the new one is worked out. */
  swap(p, o, model = p.model) { for (const q of this.pieces.filter(q => q.heir === p)) this.take(q); const q = this.put(o, spotOf(p), model); q.heir = p; q.own.uShow.value = 0; }
  inherit(q) { const p = q.heir, at = { ...spotOf(p), up: p.up, to: p.to }, old = { ...p }; q.heir = null; q.own.uShow.value = 1; q.own.uSoft.value = 0; if (q.shot) { q.shot.show.value = 1; this.clean(q); } Object.assign(p, q); Object.assign(q, old, { round: 0 }); this.take(q); this.place(p, at); if (p.shot || p.lit.x !== p.x || p.lit.y !== p.y) this.relight(p); this.onswap?.(p); }
  /** Takes a piece from the wall to the table, with its two printed feet when it stands there, or back. on: what pose() gives. */
  rise(p, on) {
    p.own.uWall.value = on ? 0 : 1; p.patch.visible = !on; (on ? this.nearScene : this.scene).add(p.face, p.edge); for (const m of [p.feet?.mesh, ...(p.feet?.casts || []).map(c => (c.t?.dispose(), c.mesh))]) if (m) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } if (on !== 'lies') this.fold(p); p.face.visible = p.edge.visible = !(p.model && on === 'lies'); p.feet = null; if (!on) return; const stands = on === 'stands';
    const at = new T.Matrix4(), [w, hh] = p.o.size, { boxes, g } = feetOf(w * (p.o.shape === 'circle' ? 0.2 : 0.28), hh, p.o.rim), u = v => ({ value: v }), mesh = new T.Mesh(g, program(`${POSE} in vec3 color; out vec3 vN; out vec3 vCol; out float vUp; out vec2 vWall; void main() { vN = normal; vCol = color; vUp = 1.0; vec4 w = uPose * vec4(position, 1.0); vWall = onWall(w.xyz); gl_Position = uClip * w; }`, SIDE, { ...p.S, uPose: u(at) }, { depthTest: true, depthWrite: true })), cast = () => { const m = new T.Mesh(new T.PlaneGeometry(1, 1), program('uniform mat4 uClip; uniform vec3 uO; uniform vec3 uX; uniform vec3 uY; out vec2 vAt; void main() { vAt = position.xy + 0.5; gl_Position = uClip * vec4(uO + vAt.x * uX + vAt.y * uY, 1.0); }', 'precision highp float; in vec2 vAt; out vec4 o; uniform sampler2D uT; uniform float uSoft; uniform float uFree; uniform float uLift; uniform float uThere; void main() { vec2 e = smoothstep(vec2(0.0), vec2(0.16), min(vAt, 1.0 - vAt)); vec3 s = texture(uT, vAt).rgb; if (uLift > 0.0) { s = vec3(0.0); for (int i = 0; i < 28; i++) { float a = float(i) * 2.39996; s += texture(uT, vAt + sqrt((float(i) + 0.5) / 28.0) * 0.024 * uLift * vec2(cos(a), sin(a))).rgb / 28.0; } s = mix(s, vec3(1.0), 0.25 * uLift); } o = vec4(mix(vec3(1.0), s, e.x * mix(1.0, e.y, max(uFree, step(0.5, vAt.y))) * (1.0 - uSoft) * uThere), 1.0); }', { uClip: this.U.uClip, uThere: p.own.uThere, uFree: u(stands ? 0 : 1), uT: u(null), uSoft: p.own.uSoft, uLift: p.own.uLift, uO: u(V3(0, 0, 0)), uX: u(V3(0, 0, 0)), uY: u(V3(0, 0, 0)) }, TIMES)); m.frustumCulled = m.visible = false; this.wallScene.add(m); return { mesh: m, n: V3(0, 0, 0), t: null }; };
    mesh.frustumCulled = false; if (stands) this.nearScene.add(mesh); p.feet = { on, at, mesh, boxes: stands ? boxes : null, casts: stands ? [cast(), cast()] : [cast()] };
  }
  /** The same piece k times as large. Its light picture grows with it, until relight() makes a new one. done: this is the last step. */
  grow(p, k, done) { p.o = sized(p.o, k); p.long *= k; for (const m of [p.face, p.edge]) m.geometry.scale(k, k, k); p.edge.material.uniforms.uRim.value *= k; for (const n of ['uHalf', 'uStep', 'uWide']) p.own[n].value.multiplyScalar(k); p.own.uUp.value *= k; for (const q of [p.shot, ...(p.old || [])]) if (q) q.big.value = p.o.size[0] / q.size;
    for (const c of p.feet?.casts || []) if (c.put) { const { put, from: [x, z] } = c, lies = p.feet.on === 'lies'; put.o[0] = x + (put.o[0] - x) * k; put.x[0] *= k; put.y[1] *= k; if (lies) { put.o[2] = z + (put.o[2] - z) * k; put.y[2] *= k; } this.cover(c); }      // the shadow grows and shrinks with its piece: under a smaller one the old shadow would look out like a black rim
    if (done && p.feet?.on === 'stands') { const was = p.feet.casts.map(c => { const { put, from, t } = c; c.t = null; return { put, from, t }; }); this.rise(p, ''); this.pose(p); this.rise(p, 'stands'); p.feet.casts.forEach((c, i) => { Object.assign(c, was[i]); if (c.t) this.cover(c); }); } this.place(p); if (done) this.relight(p);
  }
  /** Lets a piece fade away; then it is taken out. */
  leave(p) { if (this.calm || this.still) this.take(p); else p.gone = true; }
  take(p) { this.pieces = this.pieces.filter(q => q !== p); this.jobs = this.jobs.filter(j => j.p !== p); if (p.feet) this.rise(p, ''); this.fold(p); for (const m of [p.face, p.edge, p.patch]) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } p.own.uH.value.dispose(); p.own.uMap.value.dispose(); p.glow?.dispose(); this.dirty = true; }
  size(p) { const n = this.pieces.length, want = this.still ? (n > 12 ? 768 : 1280) : this.few ? (n > 6 ? 320 : n > 2 ? 448 : 640) : n > 12 ? 448 : n > 5 ? 640 : 1024, w = p.own.uWide.value, k = want / Math.max(w.x, w.y); return [Math.round(w.x * k), Math.round(w.y * k)]; }
  /** Works the light of a piece out again; until then it keeps the old one, if that was made for the wall as well: the picture of a piece on the table is black around it. */
  relight(p) {
    if (!this.room) return; const { up } = p; if (up) { p.up = 0; this.pose(p); }      // always the light at its place on the wall, not that in the hand
    this.jobs = this.jobs.filter(j => j.p !== p); p.lit = { x: p.x, y: p.y, turn: p.turn, on: p.feet?.on || '' }; const back = new T.Matrix4().copy(p.pose).invert(), all = p.feet ? this.room.lamps2 : this.room.lamps, lamps = all.map(([x, y, z, r, g, b, s]) => ({ at: V3(x, y, z).applyMatrix4(back), c: [r, g, b], s })), tone = [0, 0, 0], sh = Array.from({ length: 9 }, () => [0, 0, 0]);
    for (const { at, c } of lamps) {      // what a slope gets that nothing stands in front of, as a smooth ball of light
      const d = Math.max(at.length(), 1), [x, y, z] = [at.x / d, at.y / d, at.z / d], k = [0.282095 * 0.282095 * 3.141593, 0.488603 ** 2 * 2.094395 * y, 0.488603 ** 2 * 2.094395 * z, 0.488603 ** 2 * 2.094395 * x, 1.092548 ** 2 * 0.785398 * x * y, 1.092548 ** 2 * 0.785398 * y * z, 0.315392 ** 2 * 0.785398 * (3 * z * z - 1), 1.092548 ** 2 * 0.785398 * x * z, 0.546274 ** 2 * 0.785398 * (x * x - y * y)];
      for (let i = 0; i < 3; i++) { const e = c[i] / (d * d); tone[i] += e * Math.max(z, 0); for (let j = 0; j < 9; j++) sh[j][i] += e * k[j]; }
    }
    const l = lum(tone) || 1, modelled = p.model && p.feet?.on === 'lies'; if (!modelled && (!p.glow || p.stood && !p.feet)) { p.ready = false; p.own.uSoft.value = 1; } p.own.uOwn.value.set(...tone.map(v => v * 1e6 * PW / Math.PI), p.feet ? 1 : 0); if (modelled) this.develop(p); p.own.uSH.value.forEach((v, j) => v.set(...sh[j].map((e, i) => e / Math.max(tone[i], l * 1e-3)))); this.jobs.push({ p, modelled, lamps: modelled ? [] : Array(this.rounds).fill(lamps).flat(), tone: tone.map(v => Math.max(v / l, 1e-3)), i: 0, eye: V3(...this.room.eye.at).applyMatrix4(back), back, casts: p.feet ? this.shadows(p) : [], all: Array(this.rounds).fill(all).flat() }); if (up) { p.up = up; this.pose(p); } this.dirty = true;
  }
  /** The two places that get the shadow of a standing piece: a part of the table and of the wall behind it. */
  shadows(p) {
    const t = this.room.table, from = [p.x, p.z]; if (p.feet.on === 'lies') {      // the towers of a model throw long shadows
      const X = p.o.outer.map(q => V3(q[0], q[1], 0).applyMatrix4(p.pose)), m = 40 + Math.min(260, p.o.top * 1.9), x0 = Math.min(...X.map(v => v.x)) - m, x1 = Math.max(...X.map(v => v.x)) + m, z0 = Math.max(0, Math.min(...X.map(v => v.z)) - m), z1 = Math.min(t.deep, Math.max(...X.map(v => v.z)) + m), k = (this.still ? 900 : this.few ? 300 : 600) / (x1 - x0); p.feet.casts[0].put = { o: [x0, t.y, z1], x: [x1 - x0, 0, 0], y: [0, 0, z0 - z1], n: [0, 1, 0], size: [Math.round((x1 - x0) * k), Math.round((z1 - z0) * k)] }; p.feet.casts[0].from = from; return [...p.feet.casts];
    }
    const [w, h] = p.o.size, m = 170, x0 = p.x - w / 2 - m, wide = w + 2 * m, z1 = Math.min(t.deep, t.z + 190), up = h + 190; p.feet.casts[0].put = { o: [x0, t.y, z1], x: [wide, 0, 0], y: [0, 0, -z1], n: [0, 1, 0], size: [320, Math.round(320 * z1 / wide)] }; p.feet.casts[1].put = { o: [x0, t.y, 0], x: [wide, 0, 0], y: [0, up, 0], n: [0, 0, 1], size: [256, Math.round(256 * up / wide)] }; for (const c of p.feet.casts) c.from = from; return [...p.feet.casts];
  }
  shadow(j, c) {
    const C = this.cast.uniforms, { p } = j, [w, h] = c.put.size, sum = this.target(w, h, { count: 2, minFilter: T.NearestFilter, magFilter: T.NearestFilter }); this.r.setRenderTarget(sum); this.r.setClearColor(0, 0); this.r.clear(true, false, false); for (const k of ['uH', 'uHalf', 'uStep', 'uUp']) C[k].value = p.own[k].value; C.uO.value.set(...c.put.o); C.uX.value.set(...c.put.x); C.uY.value.set(...c.put.y); C.uN.value.set(...c.put.n); C.uInv.value.copy(j.back); C.uTop.value = p.o.top + 0.2; const lies = !p.feet.boxes, by = lies ? this.castFlat : this.cast; C.uFeet.value.forEach((v, i) => { const b = p.feet.boxes?.[i]; if (b) v.set(b[0] + p.x, b[1] + this.room.table.y, b[2] + this.room.table.z); else v.set(0, -1e5 + i % 2, 0); });
    for (let i = 0; i < j.all.length; i += MANY) { for (let k = 0; k < MANY; k++) { const q = j.all[i + k]; if (q) { C.uL.value[k].set(q[0], q[1], q[2], q[6]); C.uI.value[k].set(q[3], q[4], q[5]).multiplyScalar(1e6); } else { C.uI.value[k].set(0, 0, 0); C.uL.value[k].set(0, 1e5, 1e5, 0); } } C.uTurn.value = i; this.pass(by, sum); }
    const t = this.target(w, h); this.even.uniforms.uA.value = sum.textures[0]; this.even.uniforms.uB.value = sum.textures[1]; this.pass(this.even, t); sum.dispose(); c.t?.dispose(); c.t = t; this.cover(c); this.dirty = true;
  }
  /** Spreads a finished shadow over its place. */
  cover(c) { const M = c.mesh.material.uniforms; c.mesh.visible = !!c.t; M.uT.value = c.t?.texture || null; for (const [k, v] of [['uO', 'o'], ['uX', 'x'], ['uY', 'y']]) M[k].value.set(...c.put[v]); }
  /** Does a part of the work that waits; gives true while there is more. ms: how long it may take. */
  work(ms = 9) {
    const j = this.jobs[0]; if (!j) return false; if (j.modelled) { if (j.casts.length) this.shadow(j, j.casts.shift()); else { const { p } = j; this.jobs.shift(); p.ready = true; if (p.heir) p.making.then(() => { if (p.heir && this.pieces.includes(p)) this.inherit(p); }); } return true; }
    const t0 = performance.now(), { p } = j, [w, h] = this.size(p), G = this.gather.uniforms; if (!this.sum || this.sum.width !== w || this.sum.height !== h) { this.sum?.dispose(); this.sum = this.target(w, h, { count: 2, minFilter: T.NearestFilter, magFilter: T.NearestFilter }); j.i = 0; }
    if (this.sumOf !== j) { j.i = 0; this.sumOf = j; } if (!j.i) { this.r.setRenderTarget(this.sum); this.r.setClearColor(0, 0); this.r.clear(true, false, false); } for (const k of ['uH', 'uHalf', 'uStep', 'uUp', 'uWide', 'uWall']) G[k].value = p.own[k].value; G.uTop.value = p.o.top + 0.2; G.uEye.value.copy(j.eye); let n = 0;
    if (j.i < j.lamps.length) do { for (let k = 0; k < MANY; k++) { const q = j.lamps[j.i + k]; if (q) { G.uL.value[k].set(q.at.x, q.at.y, q.at.z, q.s); G.uI.value[k].set(...q.c).multiplyScalar(1e6); } else { G.uI.value[k].set(0, 0, 0); G.uL.value[k].set(0, 0, 1e5, 0); } } G.uTurn.value = j.i; this.pass(this.gather, this.sum); j.i += MANY; n++; } while (j.i < j.lamps.length && n < (this.batch || 1) && performance.now() - t0 < ms);
    if (j.i >= j.lamps.length && j.casts.length) { this.shadow(j, j.casts.shift()); return true; }
    if (j.i >= j.lamps.length) { const s = this.settle.uniforms, old = p.glow; for (const k of ['uH', 'uHalf', 'uStep', 'uUp', 'uWide']) s[k].value = p.own[k].value; s.uA.value = this.sum.textures[0]; s.uB.value = this.sum.textures[1]; s.uTone.value.set(...j.tone); p.glow = this.target(w, h); this.pass(this.settle, p.glow); p.own.uGlow.value = p.glow.texture; p.own.uSoft.value = old && p.ready ? 0 : 1; p.stood = !!p.feet; p.ready = true; old?.dispose(); this.jobs.shift(); this.dirty = true; if (p.heir) this.inherit(p); }
    return true;
  }

  // ---------------------------------------------------------------- a model on the table
  /** What makes the outline of a lying piece in the picture: its edge, and the top of whatever stands on it. */
  crown(o) {
    if (o.crown) return o.crown; const n = 24, top = new Map(), low = o.rim || 4; for (let y = 0; o.z && y < o.h; y++) for (let x = 0; x < o.w; x++) { const z = o.z[y * o.w + x]; if (z < low + 2) continue; const k = Math.floor(y / o.h * n) * n + Math.floor(x / o.w * n), was = top.get(k); if (!was || z > was[2]) top.set(k, [((x + 0.5) / o.w - 0.5) * o.size[0], (0.5 - (y + 0.5) / o.h) * o.size[1], z]); }
    return o.crown = [...o.outer.flatMap(([x, y]) => [[x, y, 0], [x, y, low]]), ...top.values()];
  }
  /** The part of the wall that lies behind a piece on the table: [x0, y0, x1, y1]. */
  reach(p) { const P = this.crown(p.o).map(q => { const v = V3(...q).applyMatrix4(p.pose); return this.behind(v.x, v.y, v.z); }), X = P.map(q => q[0]), Y = P.map(q => q[1]); return [Math.min(...X) - 5, Math.min(...Y) - 5, Math.max(...X) + 5, Math.max(...Y) + 5]; }
  /** Lets the 3D view draw a model for this place: quickly first, then with all its soft shadows. fine: how many dots a mm of the wall needs at least, n: how many shadows are added up. */
  develop(p, fine = 0, n = this.still ? 96 : this.few ? 24 : 48) {
    const round = p.round = (p.round || 0) + 1, stop = () => this.freed || round !== p.round || !this.pieces.includes(p); return p.making = (async () => {
      const { model } = p, { how, w, h } = this.frameOf(p, fine); for (const k of p.shot || this.still ? [n] : [6, n]) { const c = await model.take(how, { w, h, n: k, stop }); if (stop()) return; if (c) this.lay(p, c, how); }
    })().catch(e => { if (stop()) return; console.error(e); this.fold(p); p.model = null; p.face.visible = p.edge.visible = true; this.relight(p); });      // then the picture of its heights has to do
  }
  /** What model.take() has to know for the place where a piece lies now, and how large the picture gets. */
  frameOf(p, fine = 0, part = 1) {
    const rect = this.reach(p), wide = rect[2] - rect[0], high = rect[3] - rect[1], W = this.canvas.width, most = this.still ? 2400 : this.few ? 900 : 1700, ppm = part * Math.min(most / Math.max(wide, high), Math.max(W / this.view.wide, fine, W * (W < 1000 ? 0.85 : 0.5) / wide)); return { w: Math.round(wide * ppm), h: Math.round(high * ppm), how: { eye: this.room.eye.at, rect, at: [p.x, p.y, p.z], turn: p.turn, lamps: this.room.lamps2, table: this.room.table.tone, calm: this.U.uEase.value.w, size: p.o.size[0], ppm } };
  }
  /** While a piece is turned by hand: small quick pictures, one after the other, and its shadow. turn: degrees, null when the hand lets go. */
  async whirl(p, turn) {
    if (turn === null) { p.whirls = false; this.relight(p); return; } this.place(Object.assign(p, { whirls: true }), { turn }); if (!p.model) { if (!p.busy) { p.busy = true; setTimeout(() => { p.busy = false; if (p.whirls) this.relight(p); }, 120); } return; } if (p.busy) { p.again = true; return; }
    p.busy = true; const round = p.round = (p.round || 0) + 1, stop = () => this.freed || round !== p.round || !this.pieces.includes(p); try { do { p.again = false; const { how, w, h } = this.frameOf(p, 0, this.few ? 0.5 : 0.7), c = await p.model.take(how, { w, h, n: this.few ? 2 : 4, now: true, stop }); if (stop()) break; if (c) { this.lay(p, c, how, true); this.shade_(p); } await new Promise(ok => requestAnimationFrame(ok)); } while (p.again && p.whirls); } finally { p.busy = false; }
  }
  /** The shadow of a lying piece, at once. */
  shade_(p) { const all = this.room.lamps2, back = new T.Matrix4().copy(p.pose).invert(); for (const c of this.shadows(p)) this.shadow({ p, back, all }, c); }
  /** Lays a picture of a model at its place in the room. It stands upright at the middle of the piece, so it still looks right when the piece is moved a little. */
  lay(p, canvas, how, now = this.still || this.calm) {
    const [ex, ey, D] = this.room.eye.at, k = (D - how.at[2]) / D, box = how.rect.map((v, i) => i % 2 ? ey + (v - ey) * k - how.at[1] : ex + (v - ex) * k - how.at[0]), u = v => ({ value: v }), g = new T.PlaneGeometry(1, 1, 10, 10), at = g.attributes.position, fall = new Float32Array(at.count * 3), level = (x, z) => { const s = [0, 0, 0]; for (const l of how.lamps) { const a = l[0] - x, b = l[1] - how.at[1], c = l[2] - z, d = a * a + b * b + c * c, e = Math.max(b, 0) / d / Math.sqrt(d); for (let i = 0; i < 3; i++) s[i] += l[i + 3] * e; } return s; }, mid = level(how.at[0], how.at[2]), r = Math.max(...p.o.size) / 2;
    for (let i = 0; i < at.count; i++) {      // near a lamp one side of the piece gets more light than the other
      const X = how.rect[0] + (at.getX(i) + 0.5) * (how.rect[2] - how.rect[0]), Y = how.rect[1] + (at.getY(i) + 0.5) * (how.rect[3] - how.rect[1]), f = Y < ey - 1 ? Math.min((how.at[1] - ey) / (Y - ey), 1) : 1; let x = ex + (X - ex) * f - how.at[0], z = D - D * f - how.at[2]; const far = Math.hypot(x, z); if (far > r) { x *= r / far; z *= r / far; } level(how.at[0] + x, how.at[2] + z).forEach((v, j) => { fall[i * 3 + j] = v / mid[j]; });
    }
    g.setAttribute('fall', new T.BufferAttribute(fall, 3)); const t = new T.Texture(canvas); t.premultiplyAlpha = true; t.flipY = false; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.needsUpdate = true;
    const big = u(p.o.size[0] / how.size), show = u(now ? 1 : 0), m = new T.Mesh(g, program(`${POSE} in vec3 fall; uniform vec4 uBox; uniform float uBig; out vec2 vUv; out vec3 vFall; out vec2 vWall; void main() { vec2 a = position.xy + 0.5; vUv = vec2(a.x, 1.0 - a.y); vFall = fall; vWall = onWall(uPose[3].xyz); gl_Position = uClip * vec4(uPose[3].xyz + vec3(mix(uBox.xy, uBox.zw, a) * uBig, 0.0), 1.0); }`, SHOT, { ...p.S, uShot: u(t), uBox: u(new T.Vector4(...box)), uBig: big, uIn: show }, OVER)); m.frustumCulled = false; m.renderOrder = 5 + (p.shot ? p.shot.mesh.renderOrder - 4 : 0) % 1000;
    p.old = [...(p.old || []), ...(p.shot ? [p.shot] : [])]; p.shot = { mesh: m, t, big, show, ppm: how.ppm, size: how.size }; this.nearScene.add(m); this.dirty = true; if (show.value === 1) this.clean(p);
  }
  /** Takes away the pictures that lie under the last one. */
  clean(p) { for (const { mesh, t } of p.old || []) { mesh.removeFromParent(); mesh.geometry.dispose(); mesh.material.dispose(); t.dispose(); } p.old = []; }
  fold(p) { p.round = (p.round || 0) + 1; if (p.shot) p.old = [...(p.old || []), p.shot]; p.shot = null; this.clean(p); }
  /** When one comes closer, a model needs a finer picture. */
  closer() { const want = this.canvas.width / this.view.wide; clearTimeout(this.later); if (this.pieces.some(p => p.shot && want > p.shot.ppm * 1.25 && p.shot.ppm * Math.max(...p.o.size) < (this.few ? 700 : 1300))) this.later = setTimeout(() => { for (const p of this.pieces) if (p.shot && !this.freed) this.develop(p); }, 350); }

  // ---------------------------------------------------------------- drawing
  /** How much of a piece can be seen, from 0 to 1. Its shadow is never stronger than that: a model on the table needs a while for its first picture, and a shadow without its piece is a black hole. */
  there(p) { return p.own.uShow.value * (p.face.visible ? 1 : 1 - [...(p.old || []), ...(p.shot ? [p.shot] : [])].reduce((k, s) => k * (1 - s.show.value), 1)); }
  resize(W, H, dpr = 1) { this.dpr = dpr; W = Math.max(2, Math.round(W * dpr)); H = Math.max(2, Math.round(H * dpr)); if (this.canvas.width === W && this.canvas.height === H && this.shade) return; this.r.setPixelRatio(1); this.r.setSize(W, H, false); this.frames(W, H); this.aim(); this.dirty = true; }
  frames(W, H) { this.shade?.dispose(); this.front?.dispose(); this.near?.dispose(); this.near = null; this.shade = this.target(W, H); this.front = this.target(W, H, { depthBuffer: true, samples: 4 }); }
  draw() {
    if (!this.room || !this.shade) return; const r = this.r, J = this.join.uniforms; this.dirty = false; for (const p of this.pieces) p.own.uThere.value = this.there(p); r.setRenderTarget(this.shade); r.setClearColor(0xffffff, 1); r.clear(); r.render(this.wallScene, this.cam); r.setRenderTarget(this.front); r.setClearColor(0, 0); r.clear(); r.render(this.scene, this.cam); J.uShade.value = this.shade.texture; J.uPiece.value = this.front.texture; const up = this.pieces.some(p => p.feet); J.uStands.value = up ? 1 : 0;
    if (up) { this.near ||= this.target(this.front.width, this.front.height, { depthBuffer: true, samples: 4 }); r.setRenderTarget(this.near); r.setClearColor(0, 0); r.clear(); r.render(this.nearScene, this.cam); J.uNear.value = this.near.texture; } else J.uNear.value = this.front.texture;
    const mm = this.view.wide / this.canvas.width; J.uTouch.value = Math.max(0, Math.min(1, (1.5 - mm) / 1.1)); this.pass(this.join, null);
  }
  /** One step for the loop of the page: some light, some fading, and a new picture when something has changed. */
  tick(ms = 16) { const busy = this.work(), more = this.join.uniforms.uMore; if (this.fine && more.value < 1) { more.value = Math.min(1, more.value + ms / 300); this.dirty = true; } for (const p of this.pieces) { const { uSoft, uShow } = p.own; if (p.gone) { uShow.value = Math.max(0, uShow.value - ms / 240); this.dirty = true; if (!uShow.value) this.take(p); continue; } if (p.up !== undefined && p.up !== p.to) { p.up += keep(p.to - p.up, -ms / 170, ms / 130); this.raise(p); } if (p.hidden) continue; if (uShow.value < 1 && !p.heir) { uShow.value = Math.min(1, uShow.value + ms / 320); this.dirty = true; } if (uSoft.value > 0 && p.ready) { uSoft.value = Math.max(0, uSoft.value - ms / 260); this.dirty = true; } if (p.shot && p.shot.show.value < 1) { p.shot.show.value = Math.min(1, p.shot.show.value + ms / 180); this.dirty = true; if (p.shot.show.value === 1) this.clean(p); } } if (this.dirty) this.draw(); return busy || this.dirty; }
  /** Waits until all light is worked out. */
  async rest() { do { while (this.jobs.length) { this.work(30); await new Promise(ok => setTimeout(ok, 0)); } await Promise.all(this.pieces.map(p => p.making)); } while (this.jobs.length); for (const p of this.pieces) { p.own.uSoft.value = 0; p.own.uShow.value = 1; if (p.shot) { p.shot.show.value = 1; this.clean(p); } } if (this.fine) this.join.uniforms.uMore.value = 1; this.draw(); }
  /** A finished picture of this view. */
  async picture(w, h, view, type = 'image/jpeg', q = 0.93) {
    await this.rest(); for (const p of this.pieces) if (p.shot && !this.still) this.develop(p, w / (view || this.view).wide, this.few ? 40 : 96); await this.rest(); const c = this.canvas, was = [c.width, c.height, { ...this.view }], n = Math.max(w, h) * 2 <= Math.min(8192, this.r.capabilities.maxTextureSize) && !this.few ? 2 : 1; try { this.r.setSize(w, h, false); this.frames(w * n, h * n); if (view) Object.assign(this.view, view); this.aim(); this.draw(); return await new Promise((ok, bad) => c.toBlob(b => b ? ok(b) : bad(new Error('picture')), type, q)); }
    finally { this.r.setSize(was[0], was[1], false); this.frames(was[0], was[1]); Object.assign(this.view, was[2]); this.aim(); this.draw(); }
  }
  /** A spot at the distance z before the wall, and where the eye sees it on the wall; and the way back. */
  behind(x, y, z) { const [a, b, D] = this.room.eye.at, k = D / (D - z); return [a + (x - a) * k, b + (y - b) * k]; }
  /** The spot of the table that is seen there: [x, z]. */
  ground(x, y) { const [a, b, D] = this.room.eye.at, k = (b - this.room.table.y) / Math.max(40, b - y); return [a + (x - a) * k, D - D * k]; }
  before(x, y, z) { const [a, b, D] = this.room.eye.at, k = (D - z) / D; return [a + (x - a) * k, b + (y - b) * k]; }
  /** Where a spot of a piece lies in the picture, in parts of its width and height. */
  seen(p, x, y, z = 0) { const v = V3(x, y, z).applyMatrix4(p.pose), [u, w] = this.toPhoto(v.x, v.y, v.z), b = this.box; return [(u - b[0]) / (b[2] - b[0]), (w - b[1]) / (b[3] - b[1])]; }
  outline(p) { if (p.lies && this.room.table) return hull(this.crown(p.o).map(q => this.seen(p, ...q))); return p.o.outer.map(([x, y]) => this.seen(p, x, y, p.o.rim || p.o.top * 0.3)); }
  free() { this.freed = true; clearTimeout(this.later); this.detail(null); for (const p of [...this.pieces]) this.take(p); this.sum?.dispose(); this.shade?.dispose(); this.front?.dispose(); for (const k of ['uPhoto', 'uMask', 'uLightPic']) this.join.uniforms[k].value?.dispose(); this.near?.dispose(); for (const m of [this.join, this.gather, this.settle, this.cast, this.castFlat, this.even]) m.dispose(); this.r.dispose(); this.r.forceContextLoss?.(); }
}
/** How much light a colour of the wall gives back: [r, g, b]. White is the white of real paint. */
export const wallOf = hex => { const c = new T.Color(hex); return hex.toLowerCase() === '#ffffff' ? [PW, PW, PW] : [c.r, c.g, c.b]; };
/** What opened() gives, for the same piece k times as large. */
export const sized = (o, k) => ({ ...o, size: o.size.map(v => v * k), outer: o.outer.map(q => q.map(v => v * k)), ...(o.parts && { parts: o.parts.map(P => P.map(q => q.map(v => v * k))) }), top: o.top * k, rim: o.rim * k, z: o.z.map(v => v < 0 ? v : v * k), crown: null });
const spotOf = ({ x, y, z, turn, stands, lies }) => ({ x, y, z, turn, stands, lies });
/** The line around some points. */
function hull(P) { P = [...P].sort((a, b) => a[0] - b[0] || a[1] - b[1]); const half = L => { const o = []; for (const p of L) { while (o.length > 1 && (o.at(-1)[0] - o.at(-2)[0]) * (p[1] - o.at(-2)[1]) - (o.at(-1)[1] - o.at(-2)[1]) * (p[0] - o.at(-2)[0]) <= 0) o.pop(); o.push(p); } o.pop(); return o; }; return [...half(P), ...half(P.reverse())]; }
/** Heights that run on beyond the outline, so that no edge of the picture looks like a slope. */
function fillOut(o) {
  const { w, h } = o, z = Float32Array.from(o.z), on = new Uint8Array(z.length); for (let i = 0; i < z.length; i++) on[i] = z[i] >= 0 ? 1 : 0; for (let t = 0; t < 3; t++) { const put = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (on[i]) continue; let s = 0, k = 0; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y ? i - w : -1, y < h - 1 ? i + w : -1]) if (j >= 0 && on[j]) { s += z[j]; k++; } if (k) put.push(i, s / k); } for (let i = 0; i < put.length; i += 2) { z[put[i]] = put[i + 1]; on[put[i]] = 1; } } for (let i = 0; i < z.length; i++) if (!on[i]) z[i] = 0; return z;
}
/** The two feet of the desk stand, as src/core/print.js makes them, seen from the room: x along the edge of the piece, y up from the table, z towards the viewer from the lower edge of the piece. */
function feetOf(x, high, rim) {
  const t = (rim || 4) + 1.7, h = Math.min(46, Math.max(22, high * 0.24)), base = Math.max(34, h * 0.9), wall = 3.2, c = Math.cos(LEAN), s = Math.sin(LEAN), L = ([u, v]) => [u * c + v * s, -u * s + v * c], parts = [[[-wall - 1, 0], [base, 0], [base, wall], [-wall - 1, wall]], [[t, 0], [t + wall, 0], [t + wall, h], [t, h]].map(L), [[-wall, 0], [0, 0], [0, wall + 5], [-wall, wall + 5]].map(L), [[0, 0], [t + wall + 8, 0], [t + wall + 2, wall + 14], [t, wall + 3], [0, wall + 3]]], pos = [], nor = [], col = [], tri = [], ink = new T.Color('#2e3038');
  for (const at of [-x, x]) for (const P of parts) {
    const n = P.length, put = (u, v, e, m) => { pos.push(at + e * 7, v, -u); nor.push(...m); col.push(ink.r, ink.g, ink.b); return pos.length / 3 - 1; }; for (const e of [-1, 1]) { const k = P.map(q => put(q[0], q[1], e, [e, 0, 0])); for (let i = 1; i < n - 1; i++) tri.push(...(e < 0 ? [k[0], k[i], k[i + 1]] : [k[0], k[i + 1], k[i]])); }
    for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, m = [0, -(b[0] - a[0]) / l, -(b[1] - a[1]) / l], q = [put(a[0], a[1], -1, m), put(b[0], b[1], -1, m), put(b[0], b[1], 1, m), put(a[0], a[1], 1, m)]; tri.push(q[0], q[1], q[2], q[0], q[2], q[3]); }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(nor), 3)); g.setAttribute('color', new T.BufferAttribute(new Float32Array(col), 3)); g.setIndex(new T.BufferAttribute(new Uint32Array(tri), 1)); return { g, boxes: [[-x - 7, 0, -base], [-x + 7, wall, wall + 1], [x - 7, 0, -base], [x + 7, wall, wall + 1]] };
}
