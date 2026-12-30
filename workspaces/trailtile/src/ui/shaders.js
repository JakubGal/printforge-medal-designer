// The small programs for the graphics card behind the view "As printed": rounded lines of plastic, resin, the table, and the way from light to a photo.
import { SPAN } from '../core/strands.js';
import { COAT } from './brush.js';

const HEAD = 'precision highp float; precision highp int; precision highp usampler2D; precision highp sampler2D;';

// ------------------------------------------------------------------ shapes
/** A corner of a line, as pack() in src/core/strands.js wrote it. The cross-section is flat in the middle with rounded shoulders; phi goes from the side up to the top. */
const BEAD = `${HEAD}
uniform usampler2D uPts; uniform mat4 uVP; uniform float uShoulder;
flat out int vInk; flat out float vRnd; out vec3 vAt; out vec2 vLat; out vec3 vArc; flat out vec2 vDir;
vec2 spot(uint v) { return modelMatrix[3].yz + vec2(float(v & 65535u), float(v >> 16)) / 65535.0 * ${SPAN.toFixed(1)}; }
uvec4 pull(int i) { return texelFetch(uPts, ivec2(i & 4095, i >> 12), 0); }`;
export const BODY = `${BEAD}
void main() {
  int i = int(modelMatrix[3][0]) + gl_InstanceID; uvec4 a = pull(i); if ((a.z >> 24 & 1u) == 0u) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  uvec4 b = pull(i + 1); vec2 A = spot(a.x), B = spot(b.x), d = B - A; d /= max(length(d), 1e-5); vec2 s = vec2(-d.y, d.x); bool end = position.z > 0.5; uvec4 q = end ? b : a;
  float w = float((end && (b.z >> 24 & 1u) == 0u ? a.y : q.y) & 255u) / 200.0, h = float(a.z >> 16 & 255u) / 200.0, m = (float(q.y >> 8 & 255u) - 128.0) / 300.0, k = uShoulder * h, z = float(a.z & 65535u) / 500.0; vRnd = float(a.y >> 24) / 255.0; w *= 0.985 + 0.03 * vRnd;
  float x = position.x * (w * 0.5 - k + k * cos(position.y)), y = 0.5 * h * sin(position.y); vec2 p = (end ? B : A) + s * x + d * (end ? -x * m : x * m);
  vAt = vec3(p, z - 0.5 * h + y); vLat = normalize(s + d * (end ? -m : m)); vArc = vec3(position.x, position.y, x / (w * 0.5)); vInk = int(a.y >> 16 & 255u); vDir = d; gl_Position = uVP * vec4(vAt, 1.0);
}`;
/** Round ends of lines and the outside of sharp corners: a slice of a disc with the same cross-section. */
export const DOTS = `${BEAD}
void main() {
  uvec4 a = pull(int(modelMatrix[3][0]) + gl_InstanceID); float w = float(a.y & 255u) / 200.0, h = float(a.z >> 16 & 255u) / 200.0, k = uShoulder * h, z = float(a.z & 65535u) / 500.0, t = float(a.w & 65535u) / 65535.0 * 6.2831853 + position.x * float(a.w >> 16) / 65535.0 * 3.14159265; vRnd = float(a.y >> 24) / 255.0; w *= 0.985 + 0.03 * vRnd;
  vec2 e = vec2(cos(t), sin(t)); float x = position.z * (w * 0.5 - k + k * cos(position.y)), y = 0.5 * h * sin(position.y); vAt = vec3(spot(a.x) + e * x, z - 0.5 * h + y); vLat = e; vArc = vec3(1.0, position.y, position.z); vInk = int(a.y >> 16 & 255u); vDir = vec2(-e.y, e.x); gl_Position = uVP * vec4(vAt, 1.0);
}`;
/** The solids themselves. Under the lines they are a little smaller and further away, so that they only show in grooves between lines; resin (CAST) stays as it is, because its thin ledges would turn inside out. uFrom: the eye (w = 1) or a direction (w = 0). */
export const SKIN = `${HEAD}
uniform mat4 uVP; uniform float uSink, uBack, uUp; uniform vec4 uFrom; in vec4 aNor; out vec3 vAt; out vec3 vN; flat out int vInk;
void main() {
#if CAST
  float uSink = 0.0, uBack = 0.0;
#endif
  vN = normalize(aNor.xyz); vAt = position - vN * uSink; vAt.z += uUp; vInk = int(aNor.w * 127.0 + 0.5); vec3 far = uFrom.w > 0.5 ? normalize(vAt - uFrom.xyz) : uFrom.xyz; gl_Position = uVP * vec4(vAt + far * uBack, 1.0); }`;
export const DEPTH = `${HEAD} void main() {}`;
/** The same for the solids while the print is growing: nothing above the layer that is printed now. */
export const DEPTH_CUT = `${HEAD} uniform float uCut; in vec3 vAt; void main() { if (vAt.z > uCut) discard; }`;
/** One number for the whole picture: which colour lies open where the print is cut. */
export const FILL = `${HEAD} uniform float uId; out vec4 ink; void main() { ink = vec4(uId / 255.0, 0.0, 0.0, 1.0); }`;
export const FLAT = `${HEAD} uniform mat4 uVP; out vec3 vAt; void main() { vAt = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = uVP * vec4(vAt, 1.0); }`;
export const FULL = `${HEAD} out vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// ------------------------------------------------------------------ light
/** One lamp with a sharp shadow and LAMPS directions of the sky. A still adds up many pictures with one of each; a quick picture takes eight directions at once. */
const LIGHT = `
uniform vec3 uEye, uKey, uKeyC, uBounce, uSky[LAMPS], uSkyC[LAMPS]; uniform vec4 uPart[LAMPS]; uniform float uLamp; uniform vec2 uTexel; uniform mat4 uKeyM, uSkyM[LAMPS]; uniform sampler2D uKeyMap, uSkyMap;
float hash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float noise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
/** How much of a lamp gets to a place, and through how much matter it had to go (as a part of the whole depth of the shadow map). */
float seen(sampler2D map, mat4 m, vec4 part, vec3 p, vec3 n, vec3 l, float texel, out float thick) {
  vec3 c = (m * vec4(p + n * texel * 1.1 + l * texel * 0.8, 1.0)).xyz; thick = 0.0; if (any(greaterThan(abs(c), vec3(1.0)))) return 1.0; c = c * 0.5 + 0.5; c.xy = c.xy * part.xy + part.zw;
#if LAMPS > 1
  vec2 s = vec2(textureSize(map, 0)), q = c.xy * s - 0.5, f = fract(q); ivec2 i = ivec2(floor(q)); vec4 d = vec4(texelFetch(map, i, 0).r, texelFetch(map, i + ivec2(1, 0), 0).r, texelFetch(map, i + ivec2(0, 1), 0).r, texelFetch(map, i + ivec2(1, 1), 0).r); thick = max(0.0, c.z - d.x); d = step(vec4(c.z), d); return mix(mix(d.x, d.y, f.x), mix(d.z, d.w, f.x), f.y);
#else
  float d = textureLod(map, c.xy, 0.0).r; thick = max(0.0, c.z - d); return c.z <= d ? 1.0 : 0.0;
#endif
}
/** One light on plastic: a soft part in the colour of the plastic and a gloss, which has a colour only on metal paint. */
vec3 plastic(vec3 base, float rough, vec3 gloss, vec3 n, vec3 v, vec3 l) {
  float nl = dot(n, l); if (nl <= 0.0) return vec3(0.0); vec3 h = normalize(v + l); float nv = max(dot(n, v), 1e-3), nh = max(dot(n, h), 0.0), vh = max(dot(v, h), 0.0), a = rough * rough, a2 = a * a, d = nh * nh * (a2 - 1.0) + 1.0;
  float D = a2 / (3.14159265 * d * d), k = a * 0.5, G = 1.0 / ((nl * (1.0 - k) + k) * (nv * (1.0 - k) + k)) * 0.25, F = 0.04 + 0.96 * pow(1.0 - vh, 5.0); return (base * 0.318309886 * (1.0 - F) + gloss * D * G * F) * nl;
}
vec3 lights(vec3 base, float rough, vec3 gloss, vec3 p, vec3 n, vec3 v, vec3 at) {      // at: where the lamp finds this place, p: where shadows fall on it
  float t; vec3 lamp = uKey * uLamp - at, o; float d2 = dot(lamp, lamp); o = plastic(base, rough, gloss, n, v, lamp / sqrt(d2)) * uKeyC * seen(uKeyMap, uKeyM, vec4(1.0, 1.0, 0.0, 0.0), p, n, uKey, uTexel.x, t) * uLamp * uLamp / d2;
  for (int i = 0; i < LAMPS; i++) { float s = seen(uSkyMap, uSkyM[i], uPart[i], p, n, uSky[i], uTexel.y, t); o += plastic(base, rough, gloss, n, v, uSky[i]) * uSkyC[i] * mix(base * 0.55, vec3(1.0), s); }      // where the sky is hidden, light still comes back from the plastic nearby
  return o + base * uBounce * (0.5 - 0.5 * n.z);
}
vec3 lights(vec3 base, float rough, float gloss, vec3 p, vec3 n, vec3 v, vec3 at) { return lights(base, rough, vec3(gloss), p, n, v, at); }
vec3 lights(vec3 base, float rough, float gloss, vec3 p, vec3 n, vec3 v) { return lights(base, rough, vec3(gloss), p, n, v, p); }`;
/** What somebody painted on the print. uMine: where the middle of the table lies on the map. */
const PAINT = `
#if PAINT
${COAT} uniform vec2 uMine; uniform float uSink;
/** The paint on one spot. to: where its side looks to, up: how far it looks upwards (1: straight up), bead: it is a line, and not a solid. */
void dress(vec3 at, vec2 to, float up, bool bead, inout vec3 base, inout vec3 n, inout float rough, inout vec3 shine) {
  if (uBrushOn <= 0.0 || up < -0.35) return; vec3 p = at + vec3(uMine, 0.0); vec2 m = normalize(to + vec2(1e-5, 0.0)), in1 = (p.xy - uBrushAt.xy) * uBrushAt.zw; if (min(in1.x, in1.y) < 0.0 || max(in1.x, in1.y) > 1.0) return;
  if (uWallAt.z > 0.0 && up > 0.3 && !bead && sill(p)) { coatWall(p, m, base, rough, shine); return; }
  if (uWallAt.z > 0.0 && (bead || up <= 0.3)) {      // the upper side of a line in a wall belongs to the wall, but a roof that ends beside a wall does not
    int id = wallAt(p, m); if (id < 0 && up <= 0.3) id = beside(p); if (id >= 0) { vec4 A = wall1(id, 0); float d = dot(p.xy - A.xy, vec2(A.w, -A.z)); if (up <= 0.3 || p.z < wall1(id, 1).w - 0.3 && d < 0.01 && d > -0.5) { coatWall(p, m, base, rough, shine); return; } }
  }
  if (up < 0.7) { if (off(p.xy + m * 0.2)) return; p.xy -= m * 0.1; }      // the edge of the map stays as it was printed; the side of a step has the colour of the step
  coat(p.xy, base, n, rough, shine);
}
#endif
`;
export const PLASTIC = `${HEAD} ${LIGHT} ${PAINT}
uniform vec3 uInk[32]; uniform float uShoulder, uRough, uGloss;
flat in int vInk; flat in float vRnd; in vec3 vAt; in vec2 vLat; in vec3 vArc; flat in vec2 vDir; out vec4 ink;
void main() {
  vec3 v = normalize(uEye - vAt), t = vec3(vDir, 0.0); float c = cos(vArc.y), s = sin(vArc.y); vec2 e = normalize(vec2(c / uShoulder, s * 2.0));
  float crown = vArc.z * 0.09, wave = (noise(vAt * vec3(1.7, 1.7, 9.0) + vRnd * 57.0) - 0.5) * 0.10; vec3 n = normalize(vec3(normalize(vLat) * (sign(vArc.x) * e.x + crown + wave * s + (fract(vRnd * 37.7) - 0.5) * 0.07 * s), e.y)); n = normalize(n + t * (noise(vAt * vec3(5.0, 5.0, 11.0) + vRnd * 91.0) - 0.5) * 0.10);
  vec3 base = uInk[vInk] * (0.965 + 0.07 * vRnd) * (0.985 + 0.03 * hash(vec3(floor(vAt.z * 25.0), 3.0, 7.0))), gloss = vec3(uGloss); float rough = uRough;
#if PAINT
  dress(vAt, normalize(vLat) * (vArc.x < 0.0 ? -1.0 : 1.0), s * s * s, true, base, n, rough, gloss);
#endif
  ink = vec4(lights(base, rough, gloss, vAt, n, v, vAt), 1.0);
}`;

/** Which way the filled lines of a layer run, and how a surface made of lines side by side leans across them. */
const LINES = `
uniform vec3 uInk[32]; uniform float uRough, uGloss, uLayer, uFirst, uSide;
float rank(float z) { return (z - uFirst) / uLayer + 1.0; }      // 0 at the plate, 1 at the top of the first layer
vec2 across(float layer) { return mod(layer, 2.0) < 0.5 ? vec2(-0.70710678, 0.70710678) : vec2(0.70710678, 0.70710678); }
float lean(float x) { float q = fract(x) * 2.0 - 1.0; return q * q * q * 0.75; }`;
/** The print from further away: the solids with the steps and lines of their layers, without a line of its own for each. */
export const PLAIN = `${HEAD} ${LIGHT} ${LINES} ${PAINT}
uniform float uCut, uSteps; in vec3 vAt; in vec3 vN; flat in int vInk; out vec4 ink;
void main() {
  if (vAt.z > uCut) discard; vec3 v = normalize(uEye - vAt), g = normalize(cross(dFdx(vAt), dFdy(vAt))); if (dot(g, v) < 0.0) g = -g; vec3 n = g, base = uInk[vInk]; float dim = 1.0, rough = uRough;
  if (uSteps > 0.5) {
    float r = rank(vAt.z), m = length(g.xy), slope = m / max(g.z, 1e-3), px = length(fwidth(vAt)) * 0.6; vec2 down = m > 1e-4 ? g.xy / m : vec2(0.0);
    float step1 = r - 0.5, k = floor(step1), q = step1 - k, tread = uLayer / max(slope, 1e-3), near = q * tread, foot = (1.0 - q) * tread, up = smoothstep(1.1, 2.6, slope), fine = 1.0 - smoothstep(0.25, 0.8, px / uLayer);
    float x = fract(r) * 2.0 - 1.0; vec3 wall = normalize(vec3(down * 1.0, x * x * x * 1.6));      // a steep wall: every layer a round line
    float edge = 1.0 - smoothstep(0.0, uLayer * 0.55, near), clear = 1.0 - smoothstep(0.35, 1.1, px / tread); vec2 a = across(k); float l = (1.0 - smoothstep(0.2, 0.7, px / uSide));
    vec3 flat1 = normalize(vec3(a * lean(dot(vAt.xy, a) / uSide) * l, 1.0)), gentle = normalize(mix(flat1, vec3(down, 0.45), edge * step(0.004, m))); dim = 1.0 - 0.38 * exp(-foot / (uLayer * 0.6)) * clear * (1.0 - up) * step(0.004, m);
    n = normalize(mix(mix(g, gentle, m < 0.004 ? 1.0 : clear), mix(g, wall, fine), up)); rough = mix(0.66, uRough, m < 0.004 ? 1.0 : mix(clear, fine, up)); base *= 0.985 + 0.03 * hash(vec3(k, 3.0, 7.0));
  }
  vec3 gloss = vec3(uGloss);
#if PAINT
  dress(vAt + normalize(vN) * uSink, g.xy, g.z, false, base, n, rough, gloss);
#endif
  ink = vec4(lights(base, rough, gloss, vAt, n, v, vAt) * dim, 1.0);
}`;
/** The open top of a growing print: walls along the outline, closed layers above the floor and below a top, and between them the thin grid that fills it. uHigh: the finished print from above. */
export const OPEN = `${HEAD} ${LIGHT} ${LINES}
uniform sampler2D uMask, uHigh; uniform vec4 uHighAt; uniform vec2 uHighZ, uShell; uniform vec3 uPaper, uCast; uniform float uCut, uWalls, uGrid, uNow; in vec3 vAt; out vec4 ink;
float high(vec2 p) { return uHighZ.x - textureLod(uHigh, (p - uHighAt.xy) * uHighAt.zw, 0.0).r * uHighZ.y; }
void main() {
  int who = int(texelFetch(uMask, ivec2(gl_FragCoord.xy), 0).r * 255.0 + 0.5); if (who == 0) discard; vec3 v = normalize(uEye - vAt), n = vec3(0.0, 0.0, 1.0); if (who == 255) { ink = vec4(lights(uCast, 0.42, 0.9, vAt, n, v), 1.0); return; } vec3 base = uInk[who - 1]; vec2 p = vAt.xy, a = across(uNow - 1.0), b = vec2(-a.y, a.x);
  float d = 9.0, open = 0.0; for (int i = 0; i < 8; i++) { float t = float(i) * 0.7853982; vec2 e = vec2(cos(t), sin(t)); if (high(p + e * 2.0) < uCut) { open += 1.0; d = 2.0; } if (high(p + e * uWalls) < uCut) d = uWalls; }
  if (d < 9.0) for (int i = 0; i < 16; i++) { float t = float(i) * 0.3926991; vec2 e = vec2(cos(t), sin(t)); for (float r = 0.06; r < min(d, uWalls + 0.1); r += 0.08) if (high(p + e * r) < uCut) { d = r; break; } }
  bool closed = uNow <= uShell.x || high(p) - uCut < uShell.y * uLayer || open > 4.5; float side = 1.0 - smoothstep(0.25, 0.8, length(fwidth(p)) * 0.7 / uSide);
  if (d < uWalls) { n.xy = vec2(0.0); base *= 1.0 - 0.35 * side * smoothstep(0.28, 0.5, abs(fract(d / uSide) - 0.5)); }
  else if (closed) n = normalize(vec3(a * lean(dot(p, a) / uSide) * side, 1.0));
  else {      // look down into the cells, as far as the next wall of the grid or the closed layers at the bottom
    float u = dot(p, a) / uGrid, w = dot(p, b) / uGrid, half1 = uSide * 0.55 / uGrid, du = fract(u), dw = fract(w); if (min(min(du, 1.0 - du), min(dw, 1.0 - dw)) > half1) {
      vec3 r = -v; float ru = dot(r.xy, a) / uGrid, rw = dot(r.xy, b) / uGrid, t1 = ((ru > 0.0 ? 1.0 - half1 : half1) - du) / (abs(ru) < 1e-5 ? 1e-5 : ru), t2 = ((rw > 0.0 ? 1.0 - half1 : half1) - dw) / (abs(rw) < 1e-5 ? 1e-5 : rw), t3 = (uShell.x * uLayer - vAt.z) / min(r.z, -1e-3), t = min(min(t1, t2), t3);
      float deep = -r.z * t, layer = fract(rank(vAt.z + r.z * t)); ink = vec4(base * uPaper * (0.10 + 0.55 * exp(-deep / 2.2)) * (t < t3 ? 0.8 + 0.2 * sin(layer * 6.2831853) * side : 0.95), 1.0); return;
    }
  }
  ink = vec4(lights(base, uRough, uGloss, vAt, n, v), 1.0);
}`;
/** Resin: satin, without lines, but with the fine stairs of its layers; light comes a little way through it. */
export const RESIN = `${HEAD} ${LIGHT} ${PAINT}
uniform vec3 uCast, uPaper; uniform float uCut, uStair, uRangeKey; in vec3 vAt; in vec3 vN; flat in int vInk; out vec4 ink;
void main() {
  if (vAt.z > uCut) discard; vec3 v = normalize(uEye - vAt), f = normalize(cross(dFdx(vAt), dFdy(vAt))), g = normalize(vN); if (!gl_FrontFacing) { ink = vec4(uCast * uPaper * 0.45, 1.0); return; } if (dot(f, v) < 0.0) f = -f; if (vInk == 0 || dot(f, g) < 0.86) g = f;
  float m = length(g.xy), slope = m / max(g.z, 1e-3), tread = uStair / max(slope, 1e-3), px = length(fwidth(vAt)) * 0.6, q = fract(vAt.z / uStair); vec3 n = g;
  if (m > 0.003) { float clear = 1.0 - smoothstep(0.25, 0.9, px / max(tread, uStair)), up = smoothstep(1.0, 3.0, slope), x = q * 2.0 - 1.0; vec2 down = g.xy / m; vec3 gentle = normalize(vec3(down * (1.0 - smoothstep(0.0, uStair * 0.8, q * tread)) * 0.9, 1.0)), wall = normalize(vec3(down, g.z / max(m, 1e-3) + x * x * x * 0.35)); n = normalize(mix(g, mix(gentle, wall, up), clear * 0.85)); }
  n = normalize(n + (vec3(noise(vAt * 9.0), noise(vAt * 9.0 + 40.0), noise(vAt * 9.0 + 80.0)) - 0.5) * 0.035); float t, rough = 0.42; vec3 base = uCast, gloss = vec3(0.9), lamp = normalize(uKey * uLamp - vAt);
#if PAINT
  dress(vAt, g.xy, g.z, false, base, n, rough, gloss);
#endif
  vec3 o = lights(base, rough, gloss, vAt, n, v, vAt);
  // light that has gone through a thin edge comes out softer and a little warmer
  seen(uKeyMap, uKeyM, vec4(1.0, 1.0, 0.0, 0.0), vAt, -n * 0.5, uKey, uTexel.x, t); o += base * base * vec3(1.0, 0.97, 0.92) * uKeyC * 0.318309886 * (0.55 * exp(-t * uRangeKey / 0.7) * max(0.0, 0.45 - dot(n, lamp)) * 0.8); ink = vec4(o, 1.0);
}`;

// ------------------------------------------------------------------ what it lies on
/** The backdrop of a photo studio: far behind the piece the table bends up into a wall without an edge, so that no view ends in nothing. to: where the eye looks. */
const WALL = `uniform vec3 uTable, uWall; const float POOL = 600.0;      // from this far on (in mm) the light of the lamp does not fall off any more
vec3 wall(vec3 to) {
  vec2 d = to.xy / max(length(to.xy), 1e-4); vec3 foot = lights(uTable * 0.945, 0.85, 0.35, vec3(d * 9000.0, 0.0), vec3(0.0, 0.0, 1.0), normalize(vec3(-to.xy, max(-to.z, 0.0))), vec3(d * POOL, 0.0));
  return mix(foot, uWall * (1.0 - 0.3 * smoothstep(0.1, 0.6, to.z)), smoothstep(0.0, 0.3, to.z));
}`;
export const AROUND = `${HEAD} uniform mat4 uBackM; uniform vec3 uEye; out vec3 vTo; void main() { vec4 q = uBackM * vec4(position.xy, 1.0, 1.0); vTo = q.xyz / q.w - uEye; gl_Position = vec4(position.xy, 1.0, 1.0); }`;
export const BACKDROP = `${HEAD} ${LIGHT} ${WALL} in vec3 vTo; out vec4 ink; void main() { ink = vec4(wall(normalize(vTo)), 1.0); }`;
export const CLOTH = `${HEAD} ${LIGHT} ${WALL} in vec3 vAt; out vec4 ink;      // KIND: 1 wood, 2 linen, 3 stone, 0 plain
float fbm(vec2 p) { return noise(vec3(p, 0.5)) * 0.5 + noise(vec3(p * 2.1 + 7.0, 3.5)) * 0.27 + noise(vec3(p * 4.3 + 3.0, 6.5)) * 0.15 + noise(vec3(p * 8.7, 9.5)) * 0.08; }
vec3 wood(vec2 p, out float bump, out float gloss) {
  p = mat2(0.966, 0.259, -0.259, 0.966) * p; float board = floor(p.y / 118.0), off = hash(vec3(board, 3.0, 1.0)); vec2 q = vec2(p.x + off * 900.0, p.y - board * 118.0); float y = q.y + (fbm(vec2(q.x * 0.006, q.y * 0.03 + off * 50.0)) - 0.5) * 60.0;
  float ring = y * 0.13 + off * 40.0 + (fbm(vec2(q.x * 0.012, q.y * 0.07)) - 0.5) * 2.2, w = fract(ring), dark = smoothstep(0.0, 0.75, w) * (1.0 - smoothstep(0.86, 1.0, w)), fine = noise(vec3(q.x * 0.05, q.y * 3.2, off * 9.0)), pore = smoothstep(0.66, 0.86, noise(vec3(q.x * 0.11, q.y * 5.5, 4.0 + off))) * (0.35 + 0.65 * dark), blot = fbm(q * 0.012 + off * 9.0);
  vec3 c = mix(vec3(0.60, 0.425, 0.26), vec3(0.46, 0.295, 0.165), dark * 0.62 + (fine - 0.5) * 0.45); c *= 0.86 + 0.3 * blot; c *= 0.93 + 0.14 * off; c = mix(c, c * vec3(0.55, 0.47, 0.42), pore * 0.6); float gap = smoothstep(0.55, 0.15, min(q.y, 118.0 - q.y)); c *= 1.0 - 0.75 * gap; bump = pore * 0.6 + gap * 2.0; gloss = 0.8 - pore * 0.5; return c; }
/** Threads over and under each other; far: from where they are too fine to be seen. */
vec3 linen(vec2 p, float far, out float bump) {
  p *= 1.75; p += (vec2(noise(vec3(p * 0.23, 1.0)), noise(vec3(p * 0.23, 2.0))) - 0.5) * 0.7; vec2 c = floor(p), f = fract(p) - 0.5; bool over = mod(c.x + c.y, 2.0) < 0.5; float t = over ? f.y : f.x, u = over ? f.x : f.y, id = over ? c.y : c.x, h = (1.0 - 3.2 * t * t) * (1.0 - 1.1 * u * u);
  float v = hash(vec3(id, over ? 1.0 : 2.0, 5.0)), fl = noise(vec3(over ? p * vec2(2.0, 14.0) : p * vec2(14.0, 2.0), 3.0)); bump = h * (1.0 - far); return uTable * mix((0.72 + 0.34 * h) * (0.90 + 0.2 * v) * (0.93 + 0.14 * fl), 0.945, far); }
void main() {
  vec3 v = normalize(uEye - vAt), n = vec3(0.0, 0.0, 1.0), c = uTable; float gloss = 0.5, rough = 0.75, b = 0.0, px = length(fwidth(vAt.xy)) * 0.7; vec2 p = vAt.xy;
#if KIND == 1
  c = wood(p, b, gloss); float bx, by, g; wood(p + vec2(0.12, 0.0), bx, g); wood(p + vec2(0.0, 0.12), by, g); n = normalize(vec3((bx - b) * 0.3, (by - b) * 0.3, 1.0)); rough = 0.46;
#elif KIND == 2
  float far = smoothstep(0.30, 0.62, px * 1.75), bx, by; c = linen(p, far, b); linen(p + vec2(0.05, 0.0), far, bx); linen(p + vec2(0.0, 0.05), far, by); n = normalize(vec3((b - bx) * 0.9, (b - by) * 0.9, 1.0)); rough = 0.85; gloss = 0.35;
#elif KIND == 3
  float s = fbm(p * 0.03) * 0.6 + fbm(p * 0.35 + 9.0) * 0.4, k = smoothstep(0.78, 0.86, noise(vec3(p * 0.9, 1.0))) * smoothstep(0.5, 0.8, noise(vec3(p * 0.11, 8.0))); c = uTable * (0.84 + 0.32 * s) * (1.0 - 0.5 * k); n = normalize(vec3((noise(vec3(p * 2.3, 1.0)) - 0.5) * 0.12 + (noise(vec3(p * 0.4, 1.0)) - 0.5) * 0.05, (noise(vec3(p * 2.3, 2.0)) - 0.5) * 0.12 + (noise(vec3(p * 0.4, 2.0)) - 0.5) * 0.05, 1.0)); rough = 0.62;
#else
  float g = noise(vec3(p * 1.3, 0.0)) * 0.5 + noise(vec3(p * 4.1, 5.0)) * 0.3 + noise(vec3(p * 13.0, 9.0)) * 0.2 - 0.5; n = normalize(vec3((noise(vec3(p * 3.3, 1.0)) - 0.5) * 0.05, (noise(vec3(p * 3.3, 2.0)) - 0.5) * 0.05, 1.0)); c *= 1.0 + 0.05 * g;
#endif
  float r = length(p); ink = vec4(mix(lights(c, rough, gloss, vAt, n, v, vAt * min(1.0, POOL / max(r, 1.0))), wall(-v), smoothstep(POOL * 1.2, 2800.0, r)), 1.0);
}`;

// ------------------------------------------------------------------ the camera
export const ADD = `${HEAD} uniform sampler2D uTex; in vec2 vUv; out vec4 ink; void main() { ink = vec4(min(texture(uTex, vUv).rgb, vec3(40.0)), 1.0); }`;
/** From light to the colours of a screen, like a camera: soft highlights, a little darker towards the corners, a trace of grain. uMix: how much of the quick picture is still seen. */
export const DEVELOP = `${HEAD} uniform sampler2D uTex, uQuick; uniform vec3 uGain, uQuickGain; uniform float uMix, uVignette, uGrain, uAspect; in vec2 vUv; out vec4 ink;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 film(vec3 c) { float p = max(c.r, max(c.g, c.b)); if (p < 0.74) return c; float d = 0.26, q = 1.0 - d * d / (p + d - 0.74); c *= q / p; return mix(c, vec3(q), 1.0 - 1.0 / (0.12 * (p - q) + 1.0)); }
void main() {
  vec3 c = vec3(0.0); if (uMix < 1.0) { vec4 s = texture(uTex, vUv); c = s.rgb / max(s.a, 1.0) * uGain; } if (uMix > 0.0) c = mix(c, texture(uQuick, vUv).rgb * uQuickGain, uMix);
  vec2 r = (vUv - 0.5) * vec2(uAspect, 1.0) / max(uAspect, 1.0) * 2.0; c = film(c * (1.0 - uVignette * dot(r, r)));
  c = mix(12.92 * c, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); c += (hash(gl_FragCoord.xy) + hash(gl_FragCoord.xy + 71.0) - 1.0) * uGrain; ink = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;
