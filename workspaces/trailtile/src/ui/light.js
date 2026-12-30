// Soft daylight for the 3D view. One large lamp and the sky shine on the piece from fixed directions, so light and shadow stay in their places while it turns.
// While it turns, a picture is drawn in one go: tops take their light from a map of all that can be seen from above, walls look around at the heights nearby.
// As soon as it rests, many slightly moved pictures are added up until shadows and edges are soft and smooth. Then nothing is drawn any more, and the computer stays quiet.
import { COAT, NOWALL } from './brush.js';
import * as T from '../../vendor/three.js';
import { ROLE_IDS } from '../core/design.js';

const UINT = 1014, FLOAT = 1015, HALF = 1016, DEPTHS = 1026, LEQUAL = 515, FRONT = 0, BOTH = 2, WATER = ROLE_IDS.indexOf('water') + 1, PI = Math.PI;
const v3 = (...a) => new T.Vector3(...a), u = value => ({ value }), keep = (v, a, b) => Math.max(a, Math.min(b, v));
/** Numbers between 0 and 1 that fill a line evenly, however many are taken. */
export const halton = (i, b) => { let f = 1, r = 0; for (; i > 0; i = Math.floor(i / b)) { f /= b; r += f * (i % b); } return r; };
export const target = (w, h, type, more) => new T.WebGLRenderTarget(w, h, { type, format: T.RGBAFormat, minFilter: T.NearestFilter, magFilter: T.NearestFilter, generateMipmaps: false, depthBuffer: false, ...more });
/** A picture that keeps how far things are from a lamp. soft: it answers with "seen" or "hidden" and mixes the answers of neighbours. */
export function depthMap(n, soft = false) {
  const d = Object.assign(new T.Texture(), { isDepthTexture: true, format: DEPTHS, type: soft ? UINT : FLOAT, minFilter: soft ? T.LinearFilter : T.NearestFilter, magFilter: soft ? T.LinearFilter : T.NearestFilter, flipY: false, generateMipmaps: false, compareFunction: soft ? LEQUAL : null }); d.image = { width: n, height: n, depth: 1 }; return target(n, n, T.UnsignedByteType, { format: T.RedFormat, depthBuffer: true, depthTexture: d });
}
/** Waits until the graphics card has caught up; the page stays free in the meantime. */
export const settled = gl => new Promise(ok => { const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); const look = () => { if (!f || gl.isContextLost() || gl.clientWaitSync(f, 0, 0) !== gl.TIMEOUT_EXPIRED) { gl.deleteSync(f); ok(); } else setTimeout(look, 1); }; setTimeout(look); });

// ------------------------------------------------------------------ the light
/** key: where the lamp stands (x to the right, y to the back, z up), size: how large it is, share: how much of the light on a level face comes from it, tint: its colour against the sky, fall: how much stronger it is on its own side of the piece than in the middle. */
export const LOOK = { key: [-0.82, -0.26, 0.74], size: 0.18, share: 0.56, fall: 0.1, tint: [1.035, 1, 0.94], sky: [0.62, 0.42, 0.55, 0.3] };
/** How bright the sky is in a direction: lighter above, a large window on the side of the lamp, some light from where the photographer stands. */
const heaven = (d, W, [low, up, side, front]) => low + up * d[2] + side * Math.max(0, d[0] * W[0] + d[1] * W[1]) ** 2 + front * Math.max(0, -d[1]) * (1 - d[2]);
/** A colour by its lightness (0 to 100), its strength and its hue in degrees, as people see them. Gives light, not screen numbers. */
export function tone(L, C, h) {
  const a = C * Math.cos(h * PI / 180), b = C * Math.sin(h * PI / 180), y = (L + 16) / 116, f = t => t > 6 / 29 ? t ** 3 : 3 * (6 / 29) ** 2 * (t - 4 / 29), X = 0.95047 * f(y + a / 500), Y = f(y), Z = 1.08883 * f(y - b / 200); return new T.Color().setRGB(...[3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.204 * Y + 1.057 * Z].map(v => keep(v, 0, 1)));
}
/** How light a colour looks, 0 to 100. */
export const lightness = c => { const Y = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; return Y > 0.008856 ? 116 * Math.cbrt(Y) - 16 : 903.3 * Y; };
const waves = ([x, y, z]) => [1, x, y, z, x * y, y * z, 3 * z * z - 1, x * z, x * x - y * y];
/** Nine numbers that say how much of the sky falls on a face, for every way it can look. */
function dome(sky) {
  const D = [], N = [], A = Array.from({ length: 9 }, () => new Array(10).fill(0)); for (let i = 0; i < 12; i++) for (let k = 0; k < 36; k++) { const z = (i + 0.5) / 12, a = (k + 0.5) / 18 * PI, r = Math.sqrt(1 - z * z), d = [r * Math.cos(a), r * Math.sin(a), z]; D.push([...d, sky(d)]); }
  const falls = n => D.reduce((s, d) => s + Math.max(0, n[0] * d[0] + n[1] * d[1] + n[2] * d[2]) * d[3], 0) * 2 * PI / D.length;
  for (let i = 0; i < 260; i++) { const z = 1 - i / 200, a = i * 2.39996323, r = Math.sqrt(Math.max(0, 1 - z * z)); N.push([r * Math.cos(a), r * Math.sin(a), z]); }
  for (const n of N) { const b = waves(n), e = falls(n); for (let i = 0; i < 9; i++) { for (let k = 0; k < 9; k++) A[i][k] += b[i] * b[k]; A[i][9] += b[i] * e; } }
  for (let i = 0; i < 9; i++) { let p = i; for (let k = i + 1; k < 9; k++) if (Math.abs(A[k][i]) > Math.abs(A[p][i])) p = k; [A[i], A[p]] = [A[p], A[i]]; for (let k = 0; k < 9; k++) if (k !== i) { const f = A[k][i] / A[i][i]; for (let j = i; j < 10; j++) A[k][j] -= f * A[i][j]; } }
  const c = A.map((r, i) => r[9] / r[i]), top = falls([0, 0, 1]); c[0] += top - waves([0, 0, 1]).reduce((s, b, i) => s + b * c[i], 0); return { c, top };
}

// ------------------------------------------------------------------ small programs for the graphics card
const HEAD = 'precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;';
export const FULL = `${HEAD} out vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
/** Slow dunes for the time while a map is made. */
const WAVE = `uniform float uTime; uniform vec4 uWaves; float wave(vec2 p) { p = (p - uPlace.xy) / uPlace.z * uWaves.w; float t = uTime; return sin(p.x * 1.15 + t * 0.55 + 1.4 * sin(p.y * 0.85 - t * 0.31)) * 0.5 + sin(p.y * 1.6 - t * 0.42 + 1.2 * sin(p.x * 1.1 + t * 0.23)) * 0.34 + sin((p.x + p.y) * 2.7 + t * 0.5) * 0.16; }`;
/** LAND: 1 ground, 2 water (the same surface, a little lower), 3 the low walls between them, which have the colour of the ground beside them, 0 everything else. MOVE: the piece may still be growing out of its plate, from the middle outwards; vAt is where a point is right now, so light and shadow follow; vOwn: where it lies on the map of its own ground, which may lie in another outline for a moment (change.js). uHold: 1 for what stands there from the beginning. uGrow: how far a part has come up, uSink: how deep below its place it starts. */
export const PLACE = `${HEAD} uniform float uDrop, uFloor; in vec4 aNor; out vec3 vAt; out vec3 vN; out float vDeep;
#if MOVE
uniform float uRise, uHold, uGrow, uSink; uniform vec4 uPlace; out float vLow, vRise; float swell(float f, float d) { f = 1.0 - clamp(f * 1.8 - d * 0.8, 0.0, 1.0); return 1.0 - f * f * f; }
#if WAVES
${WAVE}
#endif
#endif
#if ROUTE
in float aLong; out float vLong;
#endif
#if LAND
out vec2 vOwn;
#endif
#if HAND
out vec3 vMine, vMineN;
#endif
void main() {
  vec4 w = vec4(position, 1.0);
#if LAND
  vOwn = position.xy;
#endif
#if HAND
  vMine = position; vMineN = aNor.xyz;
#endif
#if LAND == 2
  w.z -= uDrop;
#endif
  w = modelMatrix * w; vN = mat3(modelMatrix) * aNor.xyz; vDeep = max(aNor.w, 0.0);
#if ROUTE
  vLong = aLong;
#endif
#if MOVE
  float rise = CAST == 1 && WAVES > 0 && uRise > 0.0 ? uRise + 0.4 : uRise;      // where shadows are drawn anew only now and then, the sinking dunes would lie in their own old shadow
  vec2 o = (w.xy - uPlace.xy) / uPlace.z; float d = clamp(length(o) + 0.05 * sin(o.x * 9.0 + 1.0) * sin(o.y * 7.0) + 0.03 * sin(o.x * 17.0 - o.y * 13.0), 0.0, 1.0), r = max(swell(rise, d), uHold);      // not quite a circle
#if WAVES
  float level = w.z; if (w.z > uFloor + 0.01 && (CAST == 0 || uRise > 0.0)) w.z += uWaves.x * (0.6 + 0.4 * wave(w.xy)) - (uWaves.x * 1.4 + uWaves.y + 1.6) * r;
#else
  if (w.z > uFloor) w.z = uFloor + (w.z - uFloor) * r;
  if (uSink > 0.0) w.z -= uSink * (1.0 - swell(uGrow, d));
#endif
  vLow = w.z; vRise = r;
#endif
  vAt = w.xyz;
#if MOVE && WAVES
  if (uRise <= 0.0) vAt.z = level;      // the light on slow dunes is that of a level field
#endif
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
/** What is still below the table is not there yet. CUT: raw houses that are not cut at the edge of the piece yet, and an old map in a new outline, are cut here; uFence: whether, the radius of a round piece, how many straight sides another one has; how many tiles there are, with uYards: how far out the sides of each of them are. */
const LOW = '#if CUT\n  if (uFence.x > 0.5 && fence(vAt.xy).z < -0.02) discard;\n#endif\n#if MOVE\n  if (vLow < -0.01) discard;\n#endif\n#if ROUTE && MOVE\n  if (vLong > uDrawn) discard;\n#endif', LOWIN = `#if CUT
uniform vec4 uPlace, uFence; uniform vec3 uFences[8], uYards[50];
/** The way out of the piece and how far it is; of several tiles the one in which the point lies deepest. */
vec3 fence(vec2 p) { vec2 q = p - uPlace.xy; float l = max(length(q), 1e-3); vec3 o = vec3(q / l, uFence.y - l); if (uFence.w > 0.5) {
    vec3 s = vec3(dot(uFences[0].xy, p), dot(uFences[1].xy, p), dot(uFences[2].xy, p)), r = vec3(dot(uFences[3].xy, p), dot(uFences[4].xy, p), dot(uFences[5].xy, p)); o.z = -1e4;
    for (int t = 0; t < 25; t++) if (float(t) < uFence.w) { vec3 a = uYards[t * 2] - s, b = uYards[t * 2 + 1] - r; float d = min(min(min(a.x, a.y), a.z), min(min(b.x, b.y), b.z)); if (d > o.z) o = vec3(d == a.x ? uFences[0].xy : d == a.y ? uFences[1].xy : d == a.z ? uFences[2].xy : d == b.x ? uFences[3].xy : d == b.y ? uFences[4].xy : uFences[5].xy, d); }
  } else if (uFence.z > 0.5) { o.z = 1e4; for (int i = 0; i < 8; i++) if (float(i) < uFence.z) { float d = uFences[i].z - dot(uFences[i].xy, p); if (d < o.z) o = vec3(uFences[i].xy, d); } } return o; }
#endif
` + '#if MOVE\nin float vLow, vRise;\n#endif\n#if ROUTE\nin float vLong; uniform float uDrawn;\n#endif';
/** The coloured map of the ground: small squares with the number of a part, and what reaches into them from beside, see edges() in normals.js. */
const MAP = `in vec2 vOwn; uniform sampler2D uPaint; uniform vec4 uMap; uniform ivec2 uSize;
int spot(ivec2 i) { return int(texelFetch(uPaint, clamp(i, ivec2(0), uSize - 1), 0).r * 255.0 + 0.5); }
vec2 onMap(vec2 p) { return (p - uMap.xy) / uMap.z; }`;
const DRY = `#if LAND == 1 || LAND == 2\n  if ((spot(ivec2(floor(onMap(vOwn)))) == ${WATER}) != (LAND == 2)) discard;\n#endif`;
const DEPTH = `${HEAD} in vec3 vAt;\n${LOWIN}\n#if LAND\n${MAP}\n#endif\nvoid main() {\n${LOW}\n${DRY}\n}`;
/** Where the ground leans to, from the smooth map of heights and not from its triangles. Close up, where one step of that map is many pixels wide, it is drawn even smoother, or its squares would show. uLean: how it is turned, and how much steeper it is than it was made. */
const SLOPE = 'uniform sampler2D uSlope; uniform vec4 uSlopeAt; uniform vec2 uLean; vec3 lean(vec2 p) { vec2 e = (p - uSlopeAt.xy) * uSlopeAt.zw, z = vec2(textureSize(uSlope, 0)), q = e * z - 0.5, w = fwidth(q), s = -texture(uSlope, e).rg; float near = smoothstep(0.5, 0.2, max(w.x, w.y)); if (near > 0.0) { vec2 i = floor(q), f = q - i, g = 1.0 - f, a = g * g * g / 6.0, d = f * f * f / 6.0, b = (3.0 * f * f * f - 6.0 * f * f + 4.0) / 6.0, l = a + b, r = 1.0 - l, m = (i + b / l - 0.5) / z, n = (i + d / r + 1.5) / z; s = mix(s, -(l.y * (l.x * textureLod(uSlope, m, 0.0).rg + r.x * textureLod(uSlope, vec2(n.x, m.y), 0.0).rg) + r.y * (l.x * textureLod(uSlope, vec2(m.x, n.y), 0.0).rg + r.x * textureLod(uSlope, n, 0.0).rg)), near); } return normalize(vec3(uLean.x * s.x - uLean.y * s.y, uLean.y * s.x + uLean.x * s.y, 1.0)); }';
/** The piece from above: which way its top looks, and how high it is. With uSeen, a way and a distance to measure along: what a camera sees, which way each face looks, how far away it is, and 1 + how round its edges are. */
const ABOVE = `${HEAD} in vec3 vAt; in vec3 vN; out vec4 ink; uniform vec4 uSeen; uniform vec3 uEye; uniform float uRim;\n${LOWIN}\n#if LAND\n${MAP}\n${SLOPE}\n#endif\nvoid main() {\n${LOW}\n${DRY}
#if LAND && SLOPES
  vec3 n = LAND == 2 ? vec3(0.0, 0.0, 1.0) : lean(vOwn); n = normalize(vec3(n.xy * vRise, n.z));
#else
  vec3 n = normalize(vN); if (n.z < 0.0 && dot(uSeen, uSeen) < 0.5) n = -n;
#endif
  if (dot(uSeen.xyz, uSeen.xyz) > 0.5) { if (dot(n, uEye - vAt) < 0.0) n = -n; n /= abs(n.x) + abs(n.y) + abs(n.z); ink = vec4(n.z >= 0.0 ? n.xy : (1.0 - abs(n.yx)) * vec2(n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0), dot(uSeen, vec4(vAt, 1.0)), 1.0 + uRim); return; }
  ink = vec4(n.xy, vAt.z, 1.0); }`;
/** Turns the faces softly into each other near their outer edges, as if these were a little round: every spot takes the mean direction of what lies around it. Where nothing goes on behind an edge, it turns away to the side. Inner corners stay, and so does what is thinner than the rounding. Without this, an edge catches no light, and that is what makes a drawing out of a thing. */
const BEND = `${HEAD} uniform sampler2D uFace; uniform vec4 uLens; uniform float uFar, uPx, uStep; uniform vec3 uRight, uOver, uInto; out vec4 ink;
vec3 open(vec2 e) { vec3 n = vec3(e, 1.0 - abs(e.x) - abs(e.y)); float t = max(-n.z, 0.0); n.xy += vec2(n.x >= 0.0 ? -t : t, n.y >= 0.0 ? -t : t); return normalize(n); }
vec3 at(vec2 c, float t) { vec2 e = (c + 0.5) / vec2(textureSize(uFace, 0)) * 2.0 - 1.0; return (uRight * ((e.x + uLens.z) / uLens.x) + uOver * ((e.y + uLens.w) / uLens.y) + uInto) * t; }
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy * uStep), top = textureSize(uFace, 0) - 1; vec4 f = texelFetch(uFace, c, 0); float t = f.z + uFar, px = uPx / t, r = (f.w - 1.0) * px; ink = vec4(0.0); if (r < 0.35) return;
  r = clamp(r, 1.0, 8.0); float wide = r / px * 1.3 + 0.05, own = 0.0; vec3 n = open(f.xy), p = at(vec2(c), t), sum = n;
  for (int i = 0; i < 16; i++) {
    float a = float(i) * 2.399963; vec2 o = vec2(cos(a), sin(a)) * sqrt((float(i) + 0.7) / 16.0) * r; ivec2 q = c + ivec2(round(o)); vec4 g = texelFetch(uFace, clamp(q, ivec2(0), top), 0); vec3 away = normalize(uRight * o.x + uOver * o.y);
    if (g.w < 0.5) { sum += away; continue; } float s = g.z + uFar; vec3 m = open(g.xy), d = at(vec2(q), s) - p; float up = dot(d, n), turn = dot(m, n); if (min(abs(up), abs(dot(d, m))) < wide && dot(d, d) < wide * wide * 40.0) { own += step(0.98, turn); sum += up > wide * 0.08 && turn < 0.98 ? n : m; } else sum += s > t ? away : n;
  } ink = vec4(normalize(mix(n, normalize(sum), smoothstep(3.0, 6.5, own))), f.z);
}`;
/** How far away things are, in 1/16 mm in two bytes. */
const AFAR = `${HEAD} uniform sampler2D uFace; uniform float uFar; in vec2 vUv; out vec4 ink; void main() { vec4 f = texelFetch(uFace, ivec2(vUv * vec2(textureSize(uFace, 0))), 0); float q = f.w < 0.5 ? 0.0 : floor(clamp(f.z + uFar, 0.0, 4095.0) * 16.0); ink = vec4(floor(q / 256.0) / 255.0, mod(q, 256.0) / 255.0, 0.0, 1.0); }`;
const SEEN = `float seen(sampler2DShadow map, mat4 m, float texel, vec3 p, vec3 n, vec3 l) {
  vec3 c = (m * vec4(p + n * texel * 1.3 + l * texel * 0.9, 1.0)).xyz * 0.5 + 0.5; if (min(c.x, c.y) < 0.0 || max(c.x, c.y) > 1.0) return 1.0; return textureGrad(map, vec3(c.xy, min(c.z, 0.99995)), vec2(0.0), vec2(0.0));
}`;      // textureGrad, because on Windows the other ways of asking make every pixel go through both sides of an "if"
/** Adds one direction of the lamp or of the sky to the map of light: r, a: lamp seen, of how many times; g, b: sky seen, of how much there is. */
const GATHER = `${HEAD} uniform sampler2D uTop; uniform vec4 uTopAt, uFloorAt; uniform sampler2DShadow uKeyMap; uniform mat4 uKeyM; uniform vec3 uKey; uniform float uKeyTexel, uFlat, uWeight; in vec2 vUv; out vec4 ink; ${SEEN}
void main() {
  vec3 p, n = vec3(0.0, 0.0, 1.0); if (uFlat > 0.5) p = vec3(uFloorAt.xy + vUv * uFloorAt.zw, 0.0); else { vec4 t = texelFetch(uTop, ivec2(gl_FragCoord.xy), 0); p = vec3(uTopAt.xy + vUv / uTopAt.zw, t.z); n = vec3(t.xy, sqrt(max(0.0, 1.0 - dot(t.xy, t.xy)))); }
  float s = max(dot(n, uKey), 0.0), k = uWeight > 0.0 && s <= 0.0 ? 0.0 : seen(uKeyMap, uKeyM, uKeyTexel, p, n, uKey); ink = uWeight > 0.0 ? vec4(0.0, s * uWeight * k, s * uWeight, 0.0) : vec4(k, 0.0, 0.0, 1.0);
}`;
/** From light to the colours of a screen. Colours stay as they are up to a bright grey; above that there is room for the drawing in white. */
export const FILM = `vec3 film(vec3 c) { float p = max(c.r, max(c.g, c.b)); if (p > 0.7) { float q = 1.0 - 0.3 * pow(max(0.0, 1.0 - (p - 0.7) / 0.8), 2.6667); c = mix(c * (q / p), vec3(q), smoothstep(1.0, 2.2, p) * 0.5); } return c; }
vec3 code(vec3 c) { return mix(12.92 * c, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
float grain(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }`;
/** uAll: one colour for everything, and then plain light instead of the colours of a screen, for pictures that are put together later (small.js). Its last number: 1 this light, also with the gloss of paint, 2 no light but the colours that lie there, 3 the same, with paint on plastic of this one colour. */
/** Light on plastic. STILL: one spot of the lamp and one direction of the sky, for one of many pictures; otherwise all at once. */
const LIGHT = `
uniform vec4 uFall; uniform vec3 uEye, uKey, uKeyC, uEnv[9], uMid, uTable, uMean; uniform mat4 uKeyM; uniform sampler2DShadow uKeyMap; uniform float uKeyTexel, uBelow, uPlate; uniform sampler2D uTop; uniform vec4 uTopAt; ${SEEN}
#if STILL
uniform vec3 uSky, uSkyC; uniform mat4 uSkyM; uniform sampler2DShadow uSkyMap; uniform float uSkyTexel;
#else
uniform sampler2D uLit, uFloorLit; uniform vec4 uFloorAt; uniform float uLitOn, uKeySoft;
const vec2 DISC[8] = vec2[8](vec2(-0.33, 0.11), vec2(0.35, 0.30), vec2(0.07, -0.42), vec2(-0.12, 0.62), vec2(-0.72, -0.31), vec2(0.78, -0.17), vec2(0.43, -0.80), vec2(-0.58, 0.72));
float part(float z, float c, float s) { float q = 1.0 / (1.0 + s * s); return z * q * 0.5 + c * (0.785398 - 0.5 * atan(s) - 0.5 * s * q); }
/** How much of the sky a place sees, from the heights around it. */
float around(vec3 p, vec3 n) {
  vec3 o = p + n * 0.15; float sum = 0.0, all = 0.0, fine = log2(uTopAt.z * float(textureSize(uTop, 0).x) * 0.4);
  for (int i = 0; i < WAYS; i++) {
    float a = (float(i) + 0.5) * 6.2831853 / float(WAYS); vec2 d = vec2(cos(a), sin(a)); float c = dot(n.xy, d); if (n.z <= 0.05 && c <= 0.05) continue; float low = c < 0.0 ? -c / max(n.z, 0.05) : 0.0, s = low, r = 0.55;
    for (int k = 0; k < STEPS; k++) { s = max(s, (textureLod(uTop, (o.xy + d * r - uTopAt.xy) * uTopAt.zw, max(0.0, log2(r) + fine)).z - o.z) / r); r *= FURTHER; }
    sum += part(max(n.z, 0.0), c, s); all += part(max(n.z, 0.0), c, low);
  } return sum / max(all, 1e-3);
}
float lamp(vec3 p, vec3 n) { vec3 c = (uKeyM * vec4(p + n * (uKeyTexel * 1.4 + 0.12) + uKey * uKeyTexel, 1.0)).xyz * 0.5 + 0.5; if (min(c.x, c.y) < 0.0 || max(c.x, c.y) > 1.0) return 1.0; float s = 0.0; for (int i = 0; i < 8; i++) s += textureGrad(uKeyMap, vec3(c.xy + DISC[i] * uKeySoft, min(c.z, 0.99995)), vec2(0.0), vec2(0.0)); return s * 0.125; }
vec2 share(vec4 m) { return vec2(m.r / max(m.a, 1.0), m.g / max(m.b, 1e-3)); }
vec2 light(vec3 p, vec3 n) {
#if POOR
  return vec2(lamp(p, n), 0.65 + 0.35 * max(n.z, 0.0));
#else
  vec2 q = (p.xy - uTopAt.xy) * uTopAt.zw; float on = uLitOn * smoothstep(0.35, 0.15, textureLod(uTop, q, 0.0).z - p.z) * smoothstep(0.12, 0.3, n.z); vec2 a = vec2(1.0); if (on > 0.0) a = share(textureLod(uLit, q, 0.0)); if (on < 1.0) a = mix(vec2(lamp(p, n), around(p, n)), a, on); return a;
#endif
}
#endif
vec3 env(vec3 n) { return max(uEnv[0] + uEnv[1] * n.x + uEnv[2] * n.y + uEnv[3] * n.z + uEnv[4] * (n.x * n.y) + uEnv[5] * (n.y * n.z) + uEnv[6] * (3.0 * n.z * n.z - 1.0) + uEnv[7] * (n.x * n.z) + uEnv[8] * (n.x * n.x - n.y * n.y), vec3(0.0)); }
/** The gloss of the lamp and of the sky on a face, without the colour of the plastic. */
vec3 gleam(vec3 n, vec3 v, float rough) {
  float nl = max(dot(n, uKey), 0.0), nv = max(dot(n, v), 0.02); vec3 h = normalize(v + uKey); float nh = max(dot(n, h), 0.0), vh = max(dot(v, h), 0.0), a = min(rough * rough + 0.07, 1.0), a2 = a * a, d = nh * nh * (a2 - 1.0) + 1.0, k = a * 0.5;
  float D = a2 / (3.14159265 * d * d), G = 0.25 / ((nl * (1.0 - k) + k) * (nv * (1.0 - k) + k)), F = 0.04 + 0.96 * pow(1.0 - vh, 5.0); return uKeyC * (3.14159265 * D * G * F * nl);
}
/** What a place sees when it looks down to q: the bright table outside, the piece itself inside. */
vec3 ground(vec2 q, float blur) {
#if POOR
  return uMean * 0.5;
#else
  return mix(uTable * 0.85, uMean * 0.5, smoothstep(0.05, 0.95, textureLod(uTop, (q - uTopAt.xy) * uTopAt.zw, blur).w));
#endif
}
vec3 mirror(vec3 p, vec3 n, vec3 v, float rough) {
  float nv = max(dot(n, v), 0.02); vec3 r = reflect(-v, n), o = env(normalize(r + vec3(0.0, 0.0, 0.15))); if (r.z < 0.3) o = mix(ground(p.xy + r.xy * min(max(p.z - uPlate * 0.6, 0.4) / max(-r.z, 0.3), 20.0), 6.3), o, smoothstep(-0.5, 0.3, r.z)); return o * (0.04 + (1.0 - rough) * 0.5 * pow(1.0 - nv, 5.0));
}
/** at: how much of the lamp and of the sky gets here. The gloss of a level face in the middle of the piece is taken off again, so that a level face shows exactly the colour of the filament. Dark plastic gets its shape from the gloss alone, so there it is stronger. */
vec3 daylight(vec3 base, vec3 p, vec3 n, vec3 v, float rough, vec3 gloss) {
  gloss *= mix(2.6, 1.0, smoothstep(0.0, 0.14, dot(base, vec3(0.2126, 0.7152, 0.0722)))); vec3 up = vec3(0.0, 0.0, 1.0), o, even = env(normalize(reflect(-uMid, up) + vec3(0.0, 0.0, 0.15))) * (0.04 + (1.0 - rough) * 0.5 * pow(1.0 - max(uMid.z, 0.02), 5.0));
  if (uBelow > 0.5) { n.z = -n.z; v.z = -v.z; float l = max(dot(n, uKey), 0.0); o = base * (uKeyC * l + env(n)) + gloss * (gleam(n, v, rough) - gleam(up, uMid, rough) + env(reflect(-v, n)) * 0.05 - env(reflect(-uMid, up)) * 0.05); }      // the piece is held up and turned over: the light turns with it
  else {
  float fall = 1.0 + dot(p.xy - uFall.xy, uFall.zw); vec3 back = n.z < 0.97 ? ground(p.xy + n.xy * max(p.z, 1.0), 5.0) * (0.36 - 0.36 * n.z) : vec3(0.0);      // light that comes back from below
#if STILL
  float nl = max(dot(n, uKey), 0.0), ns = max(dot(n, uSky), 0.0), a = nl > 0.0 ? seen(uKeyMap, uKeyM, uKeyTexel, p, n, uKey) : 0.0, b = ns > 0.0 ? seen(uSkyMap, uSkyM, uSkyTexel, p, n, uSky) : 0.0, c = ns > 0.0 ? b / (0.5 + 0.5 * max(n.z, 0.0)) : 0.0;
  o = base * (uKeyC * nl * a * fall + uSkyC * ns * mix(base * 0.55, vec3(1.0), b) + back * c);
#else
  float nl = dot(n, uKey); nl = nl > LAMP ? nl : nl > -LAMP ? (nl + LAMP) * (nl + LAMP) / (4.0 * LAMP) : 0.0; vec2 s = light(p, n); float a = s.x, c = s.y;
  o = base * (uKeyC * nl * a * fall + env(n) * mix(base * 0.55, vec3(1.0), c) + back * c);
#endif
  vec3 g = gloss * ((gleam(n, v, rough) - gleam(up, uMid, rough)) * a + (mirror(p, n, v, rough) - even) * c); o = max(o + g, o * 0.6); } return o;
}`;
/** The building in the spotlight: uSpot holds the distance to its outline, uSpotPx how many mm a pixel shows there. The line is a few pixels wide from near and far, with a dark edge that keeps it visible on every colour. uSpotFor: 1 on the ground and on houses, 2 on marked buildings, 0 on names and frames, which may stand above the spot. uSpotFlat: only the ground, for a bridge with houses on it. */
const SPOT = `if (uSpotOn * uSpotFor > 0.0 && uSpotFlat * uBuilt < 1.0) { vec2 sq = (vAt.xy - uSpotAt.xy) / uSpotAt.zw; if (min(sq.x, sq.y) > 0.0 && max(sq.x, sq.y) < 1.0) {
    float level = uSpotFor > 1.5 ? 0.0 : smoothstep(0.3, 0.6, abs(n.z));      // the line lies on the ground and on the roofs of a block of houses, but does not run up walls, and a marked building has its own colour
    float sd = (textureLod(uSpot, sq, 0.0).r - 0.5) * 2.0 * uSpotReach / uSpotPx, line = level * (1.0 - smoothstep(0.9, 1.5, abs(sd - 2.3))), edge = level * (1.0 - smoothstep(0.5, 1.2, abs(sd - 4.4))), inner = 1.0 - smoothstep(0.0, 0.8, sd - 3.0 * (1.0 - level)), halo = sd > 0.0 ? 0.3 * level * exp(-sd / 5.0) : 0.0;
    base = mix(mix(base, uSpotInk, max(inner * uSpotLit, halo)), vec3(0.02), edge * 0.55); base = mix(base, uSpotInk, line); glow += uSpotInk * (line * 0.3 + inner * uSpotLit * 0.25); } }`;
/** What a filament is made of. kind: 2 wood with its fibres, 3 marble with its flecks (1, silk, is only a matter of gloss). fine: how many mm a pixel shows; what is smaller than that is left out. The mean colour stays the same. */
const STUFF = `uniform float uKind[${ROLE_IDS.length + 1}];
float dice(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float cloud(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(dice(i), dice(i + vec2(1.0, 0.0)), f.x), mix(dice(i + vec2(0.0, 1.0)), dice(i + vec2(1.0, 1.0)), f.x), f.y) - 0.5; }
float stuff(float kind, vec3 p, vec3 n) {
  vec2 q = abs(n.z) > 0.5 ? mat2(0.94, 0.34, -0.34, 0.94) * p.xy : vec2(p.y * n.x - p.x * n.y, p.z * 1.3); vec2 a = fwidth(p.xy); float fine = max(max(a.x, a.y), fwidth(p.z)), o;
  if (kind < 2.5) { float bend = cloud(q * 0.06) * 6.0; o = 1.0 + 0.2 * cloud(vec2(q.x * 0.05, q.y * 0.75 + bend)) * (1.0 - smoothstep(0.5, 1.4, fine)) + 0.24 * cloud(vec2(q.x * 0.16 + 9.0, q.y * 2.6 + bend * 2.0)) * (1.0 - smoothstep(0.14, 0.4, fine)) + 0.16 * cloud(vec2(q.x * 0.9, q.y * 8.0)) * (1.0 - smoothstep(0.05, 0.13, fine)); }
  else { float spots = 0.0, soft = max(fine * 0.7, 0.03); for (int k = 0; k < 2; k++) { vec2 c = q * (k == 0 ? 0.62 : 1.3) + float(k) * 17.0, i = floor(c), r = vec2(dice(i), dice(i + 31.0)); float s = k == 0 ? 0.62 : 1.3, size = (0.1 + 0.2 * dice(i + 57.0)) / (k == 0 ? 1.0 : 1.7); spots += (1.0 - smoothstep(size - soft, size + soft, length((c - i - 0.25 - 0.5 * r) / s * vec2(1.0, 1.5)))) * step(0.45, dice(i + 77.0)); }
  o = 1.02 - 0.42 * min(spots, 1.0) * (1.0 - smoothstep(0.35, 0.8, fine)); } return o;
}`;
export const SURFACE = `${HEAD} ${LIGHT} ${FILM} ${STUFF}
#if HAND
${COAT} in vec3 vMine, vMineN;
#endif
#if STILL
uniform sampler2D uBent; uniform mat4 uBentM; uniform vec2 uBentAt;
#endif
uniform vec3 uInkOf; uniform vec4 uAll; uniform float uRole, uBuilt, uRough, uGloss; uniform sampler2D uSpot; uniform vec4 uSpotAt; uniform float uSpotOn, uSpotFlat, uSpotFor, uSpotLit, uSpotPx, uSpotReach; uniform vec3 uSpotInk; in vec3 vAt; in vec3 vN; in float vDeep; out vec4 ink;
${LOWIN}
#if LAND
${MAP} ${SLOPE} uniform sampler2D uInk; uniform vec3 uPal[${ROLE_IDS.length + 1}];
vec4 bell(float f) { float g = 1.0 - f; return vec4(g * g * g, 3.0 * f * f * f - 6.0 * f * f + 4.0, 3.0 * g * g * g - 6.0 * g * g + 4.0, f * f * f) / 6.0; }
// Close up, each spot takes the colour that wins around it, which gives smooth outlines. wet: how much of the surroundings is water.
vec3 inkAt(vec2 pq, float reach, out int here, out float wet) {
  const int W = ${WATER}; vec2 q = pq - 0.5, b = floor(q), f = q - b; ivec2 o = ivec2(b); ivec4 c = ivec4(spot(o), spot(o + ivec2(1, 0)), spot(o + ivec2(0, 1)), spot(o + ivec2(1, 1))); here = c.x; wet = 0.0; vec3 ink = uPal[c.x]; if (c.x == W || c.y != c.x || c.z != c.x || c.w != c.x) {
  vec4 wx = bell(f.x), wy = bell(f.y), s = vec4(0.0); int dry = c.x; float least = 0.0; for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) { ivec2 t = ivec2(texelFetch(uPaint, clamp(o + ivec2(i - 1, j - 1), ivec2(0), uSize - 1), 0).rg * 255.0 + 0.5); float w = wx[i] * wy[j], in2 = float(t.y >> 5) / 14.0; int by = t.y & 31; s += w * mix(vec4(equal(ivec4(t.x), c)), vec4(equal(ivec4(by), c)), in2); wet += w * mix(float(t.x == W), float(by == W), in2); if (t.x != W && w > least) { least = w; dry = t.x; } }
  s *= vec4(notEqual(c, ivec4(W))); int a = c.x, e = c.x; float most = s.x, next = 0.0; if (s.y > most) { most = s.y; a = c.y; } if (s.z > most) { most = s.z; a = c.z; } if (s.w > most) { most = s.w; a = c.w; } if (most <= 0.0) a = dry;
  e = a; if (c.x != a) { next = s.x; e = c.x; } if (c.y != a && s.y > next) { next = s.y; e = c.y; } if (c.z != a && s.z > next) { next = s.z; e = c.z; } if (c.w != a && s.w > next) { next = s.w; e = c.w; }
  here = a; ink = mix(uPal[e], uPal[a], next > 0.0 ? clamp(0.5 + (most - next) / 1.33 / max(reach, 1e-4), 0.0, 1.0) : 1.0); }
  return ink;
}
#endif
void main() {
${LOW}
  vec3 v = normalize(uEye - vAt), n = normalize(vN), base = uInkOf, glow = vec3(0.0); float rough = uRough, gloss = uGloss;
#if LAND
  vec2 pq = onMap(vOwn), dx = dFdx(pq), dy = dFdy(pq); float reach = sqrt(max(dot(dx, dx), dot(dy, dy))); int here;
#if LAND == 2
  ivec2 at = ivec2(floor(pq)); here = ${WATER}; if (spot(at) != here && spot(at + ivec2(3, 0)) != here && spot(at - ivec2(3, 0)) != here && spot(at + ivec2(0, 3)) != here && spot(at - ivec2(0, 3)) != here) discard;      // it goes on a little way under the banks, so that no gap shows
  base = uPal[${WATER}]; n = vec3(0.0, 0.0, 1.0);
#else
  float wet; base = inkAt(pq, reach, here, wet); if (LAND == 1 && wet > 0.9) discard;
  vec2 sz = vec2(uSize); base = mix(base, textureGrad(uInk, pq / sz, dx / sz, dy / sz).rgb, smoothstep(0.8, 1.5, reach));
#if SLOPES
  n = lean(vOwn);
#if MOVE
  n = normalize(vec3(n.xy * vRise, n.z));
#endif
#endif
#endif
  base = uAll.a > 2.5 ? uAll.rgb : uAll.a > 1.5 ? base : mix(base, uAll.rgb, uAll.a);
#else
  if (!gl_FrontFacing) {
    n = -n;
#if CUT
    if (uFence.x > 0.5) n = vec3(fence(vAt.xy).xy, 0.0);      // where a house is cut open, its inside looks like the cut
#endif
  }
  base = (uAll.a > 2.5 ? uAll.rgb : uAll.a > 1.5 ? base : mix(base, uAll.rgb, uAll.a)) * (1.0 - 0.45 * vDeep);
#endif
  vec3 shine = vec3(gloss);
#if LAND
  float kind = uKind[here];
#else
  float kind = uKind[int(uRole + 0.5)];
#endif
  if (kind > 0.5 && uAll.a < 0.5) { if (kind < 1.5) { rough = 0.33; shine *= 2.4 * mix(vec3(1.0), base / max(dot(base, vec3(0.2126, 0.7152, 0.0722)), 0.03), 0.75); } else { base *= stuff(kind, vAt, n); rough = 0.68; shine *= kind < 2.5 ? 0.6 : 0.9; } }
#if HAND
  if (uBrushOn > 0.0) { vec3 under = base;
#if LAND
    vec3 m = normalize(vN); vec2 to = m.z < 0.5 ? normalize(m.xy + vec2(1e-5, 0.0)) : vec2(0.0); if (m.z >= 0.5 || !off(vOwn + to * 0.9)) coat(vOwn - to * 0.1, base, n, rough, shine);      // the side of a step has the colour of the step, and that of a raised line the colour of the line; the cut edge of the map stays as it was printed
#else
    float up = normalize(vMineN).z; vec2 top = up < 0.5 ? vMine.xy - normalize(vMineN.xy + vec2(1e-5, 0.0)) * 0.15 : vMine.xy; if (uWallAt.z <= 0.0 || up > 0.3 && !sill(vMine)) coat(top, base, n, rough, shine); else if (up > -0.3 && !coatWall(vMine, vMineN.xy, base, rough, shine) && !off(vMine.xy * 9.0 - top * 8.0)) coat(top, base, n, rough, shine);
#endif
    if (uAll.a > 0.5 && uAll.a < 1.5) base = under;
  }
#endif
  ${SPOT}
#if STILL && (LAND == 0 || LAND == 3)
  vec4 q4 = uBentM * vec4(vAt, 1.0); float slack = 0.08 + 1.5 * fwidth(q4.w); if (uBentAt.x > 0.5) { vec2 a = (q4.xy / q4.w * 0.5 + 0.5) * vec2(textureSize(uBent, 0)) - 0.5, f = fract(a); ivec2 o = ivec2(floor(a)); vec4 s = vec4(0.0); for (int k = 0; k < 4; k++) { ivec2 e = ivec2(k & 1, k >> 1); vec4 b = texelFetch(uBent, o + e, 0); if (dot(b.xyz, n) > 0.45 && abs(q4.w - uBentAt.y - b.w) < slack) s += vec4(b.xyz, 1.0) * (e.x > 0 ? f.x : 1.0 - f.x) * (e.y > 0 ? f.y : 1.0 - f.y); } n = normalize(s.xyz + n * (1.0 - s.w)); }
#endif
  vec3 c = daylight(base, vAt, n, v, rough, shine) + glow;
#if STILL
  ink = vec4(c, 1.0);
#else
  ink = vec4(uAll.a > 1.5 ? sqrt(base) : uAll.a > 0.5 ? c : code(film(c)), 1.0);      // 2: only the colour that lies there, without light
#endif
}`;
/** The dunes, and the route on them. */
export const DUNES = `${HEAD} ${LIGHT} ${FILM} uniform vec3 uInkOf, uInk2; uniform vec4 uPlace, uDune; in vec3 vAt; in vec3 vN; in float vDeep; out vec4 ink; ${WAVE}\n${LOWIN}
void main() {
${LOW}
  vec3 v = normalize(uEye - vAt), n = normalize(vN), base = uInkOf; float h = wave(vAt.xy), e = uPlace.z * 0.004;
  if (n.z > 0.5) { n = normalize(vec3(vec2(h - wave(vAt.xy + vec2(e, 0.0)), h - wave(vAt.xy + vec2(0.0, e))) / e * uWaves.x * 0.4 * uDune.x, 1.0));
#if !ROUTE
    base = mix(uInkOf, uInk2, smoothstep(-0.7, 0.9, h)) * mix(1.0 - uDune.y, 1.0, smoothstep(-0.9, 0.3, h));
    float q = (h * 0.5 + 0.5) * uDune.w, w = max(fwidth(q), 1e-4), line = 1.0 - smoothstep(0.6, 1.4, abs(fract(q) - 0.5) / w); base *= 1.0 - uDune.z * line;
#endif
  }
  vec3 c = daylight(base, vAt, n, v, 0.5, vec3(1.0));
#if STILL
  ink = vec4(c, 1.0);
#else
  ink = vec4(code(film(c)), 1.0);
#endif
}`;
/** What lies under the pointer, as numbers: the part, its height, whether it is a house, and which group it belongs to. uAsk: 1 draws a mask of one thing instead: the parts in uWant of group uAsk.y (0: any), inside a box (its middle and turn, half its width and height) or on a bow (its radius and side). */
const PICK = `${HEAD} uniform float uRole, uBuilt, uGroup, uWant[${ROLE_IDS.length + 1}]; uniform vec2 uAsk; uniform vec4 uWantAt, uWantBox; in vec3 vAt; out vec4 ink;\n${LOWIN}\n#if LAND\n${MAP}\n#endif
void main() {\n${LOW}\n float id = uRole;
#if LAND
  int here = spot(ivec2(floor(onMap(vOwn)))); if (LAND != 3 && (here == ${WATER}) != (LAND == 2)) discard; id = float(here);
#endif
  if (uAsk.x > 0.5) {
    vec2 q = mat2(uWantAt.z, -uWantAt.w, uWantAt.w, uWantAt.z) * (vAt.xy - uWantAt.xy); bool on = uWant[int(id + 0.5)] > 0.5 && (uAsk.y < 0.5 || abs(uGroup - uAsk.y) < 0.5); if (on && uWantBox.z > 0.0) on = abs(length(q) - uWantBox.z) < uWantBox.y && abs(atan(q.x, q.y * uWantBox.w)) * uWantBox.z < uWantBox.x; else if (on && uWantBox.x > 0.0) on = abs(q.x) < uWantBox.x && abs(q.y) < uWantBox.y;
    ink = vec4(on ? 1.0 : 0.0); return;
  }
  float z = clamp(vAt.z, 0.0, 127.99); ink = vec4(id / 255.0, (floor(z) + uBuilt) / 255.0, fract(z), 1.0 - uGroup / 255.0); }`;
/** A calm studio: a table that bends up into a wall without an edge, lit most around the piece. uRoom: 0 leaves everything out but the shadow of the piece, so that the page shows through, -1 leaves out the shadow too. */
const AROUND = `${HEAD} uniform mat4 uBackM; uniform vec3 uEye; out vec3 vTo; void main() { vec4 q = uBackM * vec4(position.xy, 1.0, 1.0); vTo = q.xyz / q.w - uEye; gl_Position = vec4(position.xy, 1.0, 1.0); }`;
const BACKDROP = `${HEAD} ${LIGHT} ${FILM} uniform vec3 uWall, uUp; uniform vec4 uPlace, uAll; uniform float uRoom; in vec3 vTo; out vec4 ink;
void main() {
  vec3 d = normalize(vTo), p = uEye + d * (d.z < -1e-3 ? -uEye.z / d.z : 1e5), n = vec3(0.0, 0.0, 1.0); vec2 q = (p.xy - uPlace.xy) / uPlace.z; float far = length(q), e = 1.0; bool table = d.z < -1e-3 && uBelow < 0.5;
  if (table && far < 5.0) {
#if STILL
    e = dot((uKeyC * max(uKey.z, 0.0) * seen(uKeyMap, uKeyM, uKeyTexel, vec3(p.xy, 0.0), n, uKey) + uSkyC * uSky.z * seen(uSkyMap, uSkyM, uSkyTexel, vec3(p.xy, 0.0), n, uSky)), vec3(0.2126, 0.7152, 0.0722));
#else
    vec2 a = (p.xy - uFloorAt.xy) / uFloorAt.zw, s = vec2(1.0); if (min(a.x, a.y) > 0.0 && max(a.x, a.y) < 1.0) { s = share(textureLod(uFloorLit, a, 0.0)); if (uLitOn < 1.0) s = mix(vec2(lamp(vec3(p.xy, 0.0), n), POOR == 1 ? 1.0 : around(vec3(p.xy, 0.0), n)), s, uLitOn); } e = dot(uKeyC * uKey.z * s.x + uUp * s.y, vec3(0.2126, 0.7152, 0.0722));
#endif
  }
#if STILL
  else e = dot(uKeyC * uKey.z + uSkyC * uSky.z, vec3(0.2126, 0.7152, 0.0722));
#endif
#if !POOR
  if (table) { vec2 a = (p.xy - uTopAt.xy) * uTopAt.zw; if (min(a.x, a.y) > 0.0 && max(a.x, a.y) < 1.0) e *= 1.0 - 0.34 * smoothstep(0.0, 0.7, textureLod(uTop, a, 5.0).w); }      // where the piece touches the table
#endif
  float pool = 1.0 + 0.075 * dot(q, normalize(uKey.xy)) / (1.0 + 0.4 * far) - 0.17 * smoothstep(1.2, 5.5, far), rise = smoothstep(-0.16, 0.06, d.z); vec3 c = mix(mix(uTable, uAll.rgb, uAll.a) * pool, mix(uWall, uAll.rgb, uAll.a) * (1.0 - 0.18 * smoothstep(0.0, 0.7, d.z)), uBelow > 0.5 ? 0.6 : rise) * e;
#if STILL
  ink = uRoom > 0.5 ? vec4(c, 1.0) : vec4(0.0, 0.0, 0.0, uRoom < -0.5 ? 0.0 : 1.0 - e);
#else
  ink = uRoom > 0.5 ? vec4(uAll.a > 0.5 ? c : code(film(c)) + (grain(gl_FragCoord.xy) - 0.5) / 255.0, 1.0) : vec4(0.0, 0.0, 0.0, uRoom < -0.5 ? 0.0 : clamp(1.0 - code(vec3(e)).r, 0.0, 1.0) * 0.8);
#endif
}`;
const ADD = `${HEAD} uniform sampler2D uTex; in vec2 vUv; out vec4 ink; void main() { vec4 c = texture(uTex, vUv); ink = vec4(min(c.rgb, vec3(20.0)), c.a); }`;
/** The pictures that were added up, on the screen. uPaper: what a level white sheet sent back in them. */
const SHOW = `${HEAD} ${FILM} uniform sampler2D uTex; uniform vec3 uGain; uniform float uCount, uRoom; in vec2 vUv; out vec4 ink;
void main() {
  vec4 s = texture(uTex, vUv); vec3 c = s.rgb * uGain; float a = clamp(s.a / uCount, 0.0, 1.0); if (uRoom > 0.5) { ink = vec4(clamp(code(film(c)) + (grain(gl_FragCoord.xy) - 0.5) / 255.0, 0.0, 1.0), 1.0); return; }
  float solid = uRoom < -0.5 || max(c.r, max(c.g, c.b)) > 1e-5 ? a : 0.0, shade = clamp(1.0 - code(vec3(1.0 - a)).r, 0.0, 1.0) * 0.8; ink = solid > 0.0 ? vec4(code(film(c / a)) * a, a) : vec4(0.0, 0.0, 0.0, shade);
}`;

/** A picture laid over the screen; blendAlpha says how strong. */
const VEIL = { glslVersion: '300 es', vertexShader: FULL, fragmentShader: ADD, depthTest: false, depthWrite: false, blending: 5, blendEquation: 100, blendSrc: 213, blendDst: 214, blendSrcAlpha: 213, blendDstAlpha: 214, blendAlpha: 1, transparent: true };
const full = (f, uniforms, more) => new T.ShaderMaterial({ glslVersion: '300 es', uniforms, vertexShader: FULL, fragmentShader: f, depthTest: false, depthWrite: false, blending: 0, ...more }), PLUS = { blending: 5, blendEquation: 100, blendSrc: 201, blendDst: 201, blendSrcAlpha: 201, blendDstAlpha: 201, transparent: true };

// ------------------------------------------------------------------ the studio
export class Light {
  /** r: the renderer, scene: what stands in the light, few: a small device with less memory. */
  constructor(r, scene, { few = false } = {}) {
    Object.assign(this, { r, scene, few, stale: true, n: 0, still: null, high: 20, box: [-80, -80, 160, 160] }); const gl = this.gl = r.getContext(), rich = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'); this.rich = !!rich; this.sums = gl.getExtension('EXT_color_buffer_float') && gl.getExtension('EXT_float_blend') ? FLOAT : HALF;
    const n = this.fine = few ? 1024 : 2048; this.key = depthMap(few ? 1536 : 2048, true); this.sky = depthMap(few ? 1024 : 2048, true); this.lamp = depthMap(few ? 1024 : 2048, true);      // the shadow of the lamp for pictures in one go, and one map each for the sky and the lamp of a single picture of many
    this.top = target(n, n, rich ? HALF : T.UnsignedByteType, { depthBuffer: true, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter });
    const soft = { minFilter: T.LinearFilter, magFilter: T.LinearFilter }; if (rich) { this.lit = target(n, n, HALF, soft); this.floor = target(few ? 256 : 512, few ? 256 : 512, HALF, soft); } this.goal = few ? [16, 40, 40] : [24, 64, 96];      // directions of the lamp and of the sky for the map of light, and pictures for a still
    this.plan = []; for (let a = 0, b = 0; a + b < this.goal[0] + this.goal[1];) this.plan.push(a * this.goal[1] < b * this.goal[0] ? [a++, true] : [b++, false]);
    const m4 = () => new T.Matrix4(); this.U = { uAll: u(new T.Vector4(0, 0, 0, 0)), uKind: u(new Float32Array(ROLE_IDS.length + 1)), uDrop: u(0), uRise: u(1), uDrawn: u(2), uTime: u(0), uWaves: u(new T.Vector4(2, 1, 5, 4.6)), uDune: u(new T.Vector4(2.6, 0.12, 0.2, 9)), uFence: u(new T.Vector4(0, 100, 0, 0)), uLean: u(new T.Vector2(1, 0)), uFences: u(Array.from({ length: 8 }, () => v3())), uYards: u(Array.from({ length: 50 }, () => v3())), uSeen: u(new T.Vector4(0, 0, 0, 0)), uBent: u(null), uBentM: u(m4()), uBentAt: u(new T.Vector2()), uFloor: u(4), uPaint: u(null), uInk: u(null), uPal: u(Array.from({ length: ROLE_IDS.length + 1 }, () => new T.Color('#888'))), uMap: u(new T.Vector4(0, 0, 1, 0)), uSize: u(new T.Vector2(1, 1)), uSlope: u(null), uSlopeAt: u(new T.Vector4(0, 0, 1, 1)),
      uEye: u(v3()), uKey: u(v3(0, 0, 1)), uKeyC: u(v3()), uEnv: u(Array.from({ length: 9 }, () => v3())), uUp: u(v3()), uMean: u(new T.Color('#777')), uPlate: u(4), uFall: u(new T.Vector4(0, 0, 0, 0)), uMid: u(v3(0, 0, 1)), uKeyM: u(m4()), uKeyMap: u(this.key.depthTexture), uKeyTexel: u(0.1), uKeySoft: u(0.002), uBelow: u(0), uSky: u(v3(0, 0, 1)), uSkyC: u(v3()), uSkyM: u(m4()), uSkyMap: u(this.sky.depthTexture), uSkyTexel: u(0.1),
      uTop: u(this.top.texture), uLit: u(this.lit?.texture || null), uFloorLit: u(this.floor?.texture || null), uTopAt: u(new T.Vector4(0, 0, 1, 1)), uFloorAt: u(new T.Vector4(0, 0, 1, 1)), uLitOn: u(0), uWant: u(new Float32Array(ROLE_IDS.length + 1)), uAsk: u(new T.Vector2()), uWantAt: u(new T.Vector4()), uWantBox: u(new T.Vector4(0, 0, 0, 0)), uSpot: u(null), uSpotAt: u(new T.Vector4(0, 0, 1, 1)), uSpotOn: u(0), uSpotFlat: u(0), uSpotLit: u(0), uSpotPx: u(1), uSpotReach: u(1), uSpotInk: u(new T.Color('#ffcb05')), uBrush: u(null), uBrushBody: u(null), uBrushAt: u(new T.Vector4(0, 0, 1, 1)), uBrushOn: u(0), uWallMap: u(NOWALL()), uWallTab: u(null), uWallAt: u(new T.Vector4(0, 0, 0, 0)),
      uTable: u(new T.Color('#dcd8d0')), uWall: u(new T.Color('#e4e1db')), uPlace: u(new T.Vector4(0, 0, 100, 0)), uRoom: u(1), uBackM: u(m4()) };
    this.dark = Object.assign(new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), { matrixAutoUpdate: false, matrixWorldAutoUpdate: false }); this.flat = Object.assign(new T.Scene(), { matrixWorldAutoUpdate: false }); this.quad = new T.Mesh(new T.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.flat.add(this.quad); this.made = new Map();
    this.gather = full(GATHER, { uTop: this.U.uTop, uTopAt: this.U.uTopAt, uFloorAt: this.U.uFloorAt, uKeyMap: u(null), uKeyM: u(m4()), uKey: u(v3()), uKeyTexel: u(0.1), uFlat: u(0), uWeight: u(0) }, PLUS); this.add = full(ADD, { uTex: u(null) }, PLUS); this.over = new T.ShaderMaterial({ ...VEIL, uniforms: { uTex: u(null) } }); const face = u(null), far = u(0); this.bend = full(BEND, { uFace: face, uFar: far, uLens: u(new T.Vector4()), uPx: u(1), uStep: u(1), uRight: u(v3()), uOver: u(v3()), uInto: u(v3()) }); this.afar = full(AFAR, { uFace: face, uFar: far }); this.tiny = target(48, 32, T.UnsignedByteType);
    this.show = full(SHOW, { uTex: u(null), uGain: u(v3()), uCount: u(1), uRoom: this.U.uRoom }, { blending: 5, blendEquation: 100, blendSrc: 213, blendDst: 214, blendSrcAlpha: 213, blendDstAlpha: 214, blendAlpha: 1, transparent: true });
    this.wall = new T.Mesh(this.quad.geometry, null); this.wall.frustumCulled = false; this.wall.renderOrder = 9; this.wall.sets = this.set('wall', AROUND, BACKDROP, {}, { depthWrite: false }); this.scene.add(this.wall); this.tune();
  }
  /** Takes over a look, see LOOK. */
  tune(look = {}) {
    const L = this.look = { ...LOOK, ...this.look, ...look }, U = this.U, K = this.K = v3(...L.key).normalize(), W = [K.x, K.y].map(v => v / Math.hypot(K.x, K.y)), sky = d => heaven(d, W, L.sky), { c, top } = dome(sky), up = L.tint.map(t => 1 - L.share * t);
    this.kx = v3(-K.y, K.x, 0).normalize(); this.ky = v3().crossVectors(K, this.kx); U.uKey.value.copy(K); U.uKeyC.value.set(...L.tint.map(t => t * L.share / K.z)); U.uUp.value.set(...up); c.forEach((v, i) => U.uEnv.value[i].set(...up.map(e => e * v / top))); this.bright = d => up.map(e => e * sky(d) / top); this.change();
  }
  /** The programs of one kind of thing: for a picture in one go, for one of many, for shadows, from above, and for the pointer. */
  set(name, vertex, fragment, uniforms = {}, more = {}, defines = {}) {
    const all = { ...this.U, uRim: u(0), uHold: u(0), uGrow: u(1), uSink: u(0), ...uniforms }, LAMP = (this.look?.size || LOOK.size).toFixed(3), mat = (f, d, m) => new T.ShaderMaterial({ glslVersion: '300 es', uniforms: all, vertexShader: vertex, fragmentShader: f, blending: 0, side: FRONT, ...more, ...m, defines: { HAND: 0, LAND: 0, SLOPES: 0, WAVES: 0, ROUTE: 0, CUT: 0, MOVE: 0, CAST: 0, STILL: 0, LAMP, WAYS: this.few ? 6 : 8, STEPS: this.few ? 4 : 6, FURTHER: this.few ? '3.3' : '2.3', POOR: this.rich ? 0 : 1, ...defines, ...d } });
    const s = { all, quick: mat(fragment, { MOVE: 1 }), still: mat(fragment, { STILL: 1 }) }; if (vertex === PLACE) { s.depth = mat(DEPTH, { MOVE: 1, CAST: 1 }, { colorWrite: false, side: BOTH }); s.above = mat(ABOVE, { MOVE: 1, CAST: 1 }, { side: BOTH }); s.pick = mat(PICK, { MOVE: 1 }); } return s;
  }
  /** Has these programs made ahead of time. The graphics driver does it beside everything else, so nothing stops later when a part appears. */
  warm(sets) {
    const { r } = this, box = new T.Scene(), bare = new T.BufferGeometry(); bare.setAttribute('position', new T.BufferAttribute(new Float32Array(9), 3)); for (const which of ['quick', 'above', 'depth', 'still', 'pick']) { box.clear(); for (const s of sets) if (s[which]) box.add(new T.Mesh(bare, s[which])); if (this.wall.sets[which]) box.add(new T.Mesh(this.quad.geometry, this.wall.sets[which])); r.setRenderTarget(which === 'quick' ? null : this.key); r.compile(box, this.dark); }
    box.clear(); for (const m of [this.gather, this.add, this.show, this.bend, this.afar]) box.add(new T.Mesh(this.quad.geometry, m)); r.compile(box, this.dark); r.setRenderTarget(null);
  }
  /** Draws the scene with one of the programs that every thing has. */
  draw(which, cam, to) { const { r, scene } = this, off = []; scene.traverseVisible(o => { if (!o.sets) return; if (o.sets[which]) o.material = o.sets[which]; else off.push(o); }); for (const o of off) o.visible = false; r.setRenderTarget(to); r.render(scene, cam); for (const o of off) o.visible = true; }      // what has no program for this stays out: the wall throws no shadow
  pass(m, to) { this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.flat, this.dark); }

  // ---------------------------------------------------------------- where the light comes from
  /** full: [x0, y0, x1, y1] of the piece in mm, high: its highest point. */
  size([x0, y0, x1, y1], high) { const U = this.U, r = Math.hypot(x1 - x0, y1 - y0) / 2, a = [x0 - 8, y0 - 8, x1 - x0 + 16, y1 - y0 + 16], m = 0.55 * r + high * 1.5; this.box = [x0, y0, x1 - x0, y1 - y0]; this.high = high; U.uTopAt.value.set(a[0], a[1], 1 / a[2], 1 / a[3]); U.uFloorAt.value.set(x0 - m, y0 - m, x1 - x0 + 2 * m, y1 - y0 + 2 * m); U.uPlace.value.set((x0 + x1) / 2, (y0 + y1) / 2, r, 0); const { K, look } = this, l = Math.hypot(K.x, K.y) * r / look.fall; U.uFall.value.set((x0 + x1) / 2, (y0 + y1) / 2, K.x / l, K.y / l); this.change(); }
  /** Something was moved, added or taken away: shadows have to be made anew. */
  change() { this.stale = true; this.stop(); }
  stop() { if (this.still) this.still.n = 0; }
  /** Lays a picture over the screen; a: how strong. */
  lay(tex, a = 1) { const m = this.over; m.uniforms.uTex.value = tex; m.blendAlpha = a; this.pass(m, null); m.uniforms.uTex.value = null; }
  /** The matrix of a lamp in direction l that sees the points P, sharp down to a part j of a pixel. Everything between the lamp and what is seen throws a shadow. */
  sun(l, P, n, j = [0.5, 0.5]) {
    const x = v3(-l.y, l.x, 0); if (x.lengthSq() < 1e-8) x.set(1, 0, 0); x.normalize(); const y = v3().crossVectors(l, x); let a = 1e9, b = 1e9, c = -1e9, d = -1e9, e = 1e9, f = -1e9; for (const p of P) { const q = p.dot(x), s = p.dot(y), w = p.dot(l); a = Math.min(a, q); c = Math.max(c, q); b = Math.min(b, s); d = Math.max(d, s); e = Math.min(e, w); f = Math.max(f, w); }
    const [x0, y0, w, h] = this.box; for (const X of [x0, x0 + w]) for (const Y of [y0, y0 + h]) f = Math.max(f, X * l.x + Y * l.y + this.high * l.z); e -= 3; f += 3; const s = Math.max(c - a, d - b) * 1.02, tx = s / n, mx = (a + c) / 2 + (j[0] - 0.5) * tx, my = (b + d) / 2 + (j[1] - 0.5) * tx;
    return { m: new T.Matrix4().set(2 * x.x / s, 2 * x.y / s, 2 * x.z / s, -2 * mx / s, 2 * y.x / s, 2 * y.y / s, 2 * y.z / s, -2 * my / s, -2 * l.x / (f - e), -2 * l.y / (f - e), -2 * l.z / (f - e), (f + e) / (f - e), 0, 0, 0, 1), texel: tx, wide: s };
  }
  corners([x0, y0, x1, y1] = [this.box[0], this.box[1], this.box[0] + this.box[2], this.box[1] + this.box[3]]) { const P = []; for (const x of [x0 - 0.5, x1 + 0.5]) for (const y of [y0 - 0.5, y1 + 0.5]) for (const z of [0, this.high]) P.push(v3(x, y, z)); return P; }
  /** What a camera can see of the piece and the table around it: the light only has to be sharp there. */
  region(cam) {
    if (cam.isOrthographicCamera) return this.corners();
    const [x0, y0, w, h] = this.box, m = this.high * 1.2 + 6, B = [x0 - m, y0 - m, x0 + w + m, y0 + h + m]; let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [q, s] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const t = v3(q * 1.04, s * 1.04, 0.5).unproject(cam).sub(cam.position); for (const z of [0, this.high]) { const k = t.z < -0.02 * t.length() ? (z - cam.position.z) / t.z : 1e4, x = cam.position.x + t.x * k, y = cam.position.y + t.y * k; a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, y); d = Math.max(d, y); } }
    a = Math.max(a, B[0]); b = Math.max(b, B[1]); c = Math.min(c, B[2]); d = Math.min(d, B[3]); return c <= a || d <= b ? this.corners() : this.corners([a, b, c, d]);
  }
  /** Spot i on the lamp: spread evenly over a large window. */
  lampAt(i) { const s = this.look.size; return this.K.clone().addScaledVector(this.kx, (halton(i + 1, 5) - 0.5) * 2.2 * s).addScaledVector(this.ky, (halton(i + 1, 7) - 0.5) * 1.8 * s).normalize(); }
  /** Direction i of the sky and how much light it stands for. */
  skyAt(i) { const z = Math.sqrt(0.25 + 2 * halton(i + 1, 2)) - 0.5, a = 2 * PI * halton(i + 1, 3), r = Math.sqrt(Math.max(0, 1 - z * z)), d = [r * Math.cos(a), r * Math.sin(a), z]; return [v3(...d), this.bright(d).map(e => e * 2 * PI / (0.5 + z))]; }
  shadow(map, l, P, j) { const S = this.sun(l, P, map.width, j); this.dark.projectionMatrix.copy(S.m); this.dark.projectionMatrixInverse.copy(S.m).invert(); this.clear(map, 0, 1); this.draw('depth', this.dark, map); return S; }
  clear(to, a = 0, depth = 1) { const { r } = this; r.setRenderTarget(to); r.setClearColor(0x000000, a); r.clear(true, !!depth, false); }

  // ---------------------------------------------------------------- the map of light
  /** Shadow of the lamp and heights from above, for the shapes as they are right now. */
  cast() {
    const U = this.U, S = this.shadow(this.key, this.K, this.corners()); U.uKeyM.value.copy(S.m); U.uKeyTexel.value = S.texel; U.uKeySoft.value = 0.5 / S.wide; this.keyS = S;
    const a = U.uTopAt.value, z = this.high + 4, d = z + 1; this.dark.projectionMatrix.set(2 * a.z, 0, 0, -1 - 2 * a.x * a.z, 0, 2 * a.w, 0, -1 - 2 * a.y * a.w, 0, 0, -2 / d, 2 * z / d - 1, 0, 0, 0, 1); this.dark.projectionMatrixInverse.copy(this.dark.projectionMatrix).invert(); this.clear(this.top); if (this.rich) this.draw('above', this.dark, this.top);
    this.n = 0; U.uLitOn.value = 0; this.stale = false;
  }
  /** The same after something changed for good: the map of light starts anew too. */
  prepare() { this.cast(); if (this.rich) { this.clear(this.lit, 0, 0); this.clear(this.floor, 0, 0); } }
  get gathered() { return !this.rich || this.n >= this.plan.length; }
  /** One more direction of the lamp or of the sky for the map of light. */
  more() {
    const [i, lamp] = this.plan[this.n++], G = this.gather.uniforms, [l, e] = lamp ? [this.lampAt(i)] : this.skyAt(i), S = this.shadow(this.sky, l, this.corners(), [halton(this.n, 11), halton(this.n, 13)]);
    G.uKeyMap.value = this.sky.depthTexture; G.uKeyM.value.copy(S.m); G.uKey.value.copy(l); G.uKeyTexel.value = S.texel; G.uWeight.value = e ? e[1] : 0; G.uFlat.value = 0; this.pass(this.gather, this.lit); G.uFlat.value = 1; this.pass(this.gather, this.floor); G.uKeyMap.value = null;
    const f = keep((this.n - this.plan.length * 0.34) / this.plan.length / 0.4, 0, 1); this.U.uLitOn.value = f * f * (3 - 2 * f);
  }

  // ---------------------------------------------------------------- pictures
  aim(cam) { const U = this.U; cam.updateMatrixWorld(); U.uEye.value.copy(cam.position); U.uBelow.value = cam.position.z < 0 ? 1 : 0; const [x0, y0, w, h] = this.box; U.uMid.value.copy(cam.position).sub(v3(x0 + w / 2, y0 + h / 2, 4)).normalize(); if (U.uBelow.value) U.uMid.value.z *= -1; U.uBackM.value.copy(cam.projectionMatrix).multiply(cam.matrixWorldInverse).invert(); }
  /** A picture in one go, on the screen or into a target. */
  quick(cam, to = null) { if (this.stale) this.prepare(); this.aim(cam); this.clear(to); this.draw('quick', cam, to); }
  /** Looks at everything the still of this camera shows: which way the faces look, turned softly at the edges, and how far away things are. The lens gets sharp on what stands at `lens.at`, and opens only so far that nothing gets softer than a pixel or two. */
  survey(cam, S, lens) {
    S.round = !cam.isOrthographicCamera; if (!S.round) return; const U = this.U, B = this.bend.uniforms, E = cam.projectionMatrix.elements, V = cam.matrixWorldInverse.elements, m = cam.matrixWorld.elements, [x0, y0, w, h] = this.box, mid = lens?.at || v3(x0 + w / 2, y0 + h / 2, 4), px = E[5] * S.h / 2, far = B.uFar.value = -(V[2] * mid.x + V[6] * mid.y + V[10] * mid.z + V[14]);
    U.uSeen.value.set(-V[2], -V[6], -V[10], -V[14] - far); this.aim(cam); this.clear(S.one); this.draw('above', cam, S.one); U.uSeen.value.set(0, 0, 0, 0); S.M = (S.M || new T.Matrix4()).multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); S.far = far;
    B.uFace.value = S.one.texture; B.uLens.value.set(E[0], E[5], E[8], E[9]); B.uPx.value = px; B.uStep.value = S.w / S.bent.width; B.uRight.value.set(m[0], m[1], m[2]); B.uOver.value.set(m[4], m[5], m[6]); B.uInto.value.set(-m[8], -m[9], -m[10]); this.pass(this.bend, S.bent);
    if (lens) S.open = null; if (lens?.f > 0) {
      const { width: W, height: H } = this.tiny, d = new Uint8Array(W * H * 4), p = mid.clone().project(cam), all = [], here = []; this.pass(this.afar, this.tiny); this.r.readRenderTargetPixels(this.tiny, 0, 0, W, H, d);
      for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) { const t = (d[i] * 256 + d[i + 1]) / 16; if (!t) continue; all.push(t); if (Math.abs((x + 0.5) / W * 2 - 1 - p.x) < 0.24 && Math.abs((y + 0.5) / H * 2 - 1 - p.y) < 0.24) here.push(t); }
      if (here.length > 8) { all.sort((a, b) => a - b); here.sort((a, b) => a - b); const F = here[here.length >> 1], a = all[all.length * 0.02 | 0], b = all[all.length * 0.98 | 0], most = (t, k) => k * S.h / px / Math.max(1e-6, Math.abs(1 / t - 1 / F)); S.open = [Math.min(lens.f * F, most(a, 0.0019), most(b, 0.0024)), F]; }
    }
    B.uFace.value = null;
  }
  /** Adds one more picture to the still of this camera; w and h in pixels. lens: { f: how wide it may open, as a part of the distance, at: what it looks at }: every picture looks through another spot of the lens, so what is nearer or further away gets a little soft, like in a photograph of something small. */
  rest(cam, w, h, S = this.still ||= {}, lens = null) {
    if (this.stale) this.prepare(); if (S.w !== w || S.h !== h) { for (const t of [S.one, S.sum, S.bent]) t?.dispose(); const big = w * h > 3e6, k = big ? 2 : 1; Object.assign(S, { w, h, n: 0, one: target(w, h, HALF, { depthBuffer: true }), sum: target(w, h, big ? HALF : this.sums), bent: target(Math.ceil(w / k), Math.ceil(h / k), HALF) }); }
    const U = this.U, i = S.n++, E = cam.projectionMatrix.elements, o = cam.isOrthographicCamera ? 12 : 8, x = ((i * 0.7548776662 + 0.5) % 1 * 2 - 1) / w, y = ((i * 0.569840291 + 0.5) % 1 * 2 - 1) / h; if (!i) { cam.updateMatrixWorld(); S.open = null; this.clear(S.sum, 0, 0); S.paper = [0, 0, 0]; S.P = this.region(cam); }
    // the faces are looked at again now and then, from the slightly moved camera, so that slanted edges get no steps
    if (i % 6 === 0) { E[o] += x; E[o + 1] += y; this.survey(cam, S, i ? null : lens); E[o] -= x; E[o + 1] -= y; } const open = S.open;
    U.uBentAt.value.set(S.round ? 1 : 0, S.far || 0); if (S.round) { U.uBent.value = S.bent.texture; U.uBentM.value.copy(S.M); } const l = this.lampAt(i), [d, e] = this.skyAt(i), j = [halton(i + 1, 11), halton(i + 1, 13)], A = this.shadow(this.lamp, l, S.P, j), B = this.shadow(this.sky, d, S.P, j), was = [U.uKeyM.value.clone(), U.uKeyTexel.value];
    U.uKey.value.copy(l); U.uKeyMap.value = this.lamp.depthTexture; U.uKeyM.value.copy(A.m); U.uKeyTexel.value = A.texel; U.uSky.value.copy(d); U.uSkyC.value.set(...e); U.uSkyM.value.copy(B.m); U.uSkyTexel.value = B.texel; e.forEach((v, k) => { S.paper[k] += v * d.z + U.uKeyC.value.getComponent(k) * l.z; });
    const at = cam.position.clone(), a = i * 0.6180339887 % 1 * 2 * PI, b = open && o === 8 ? open[0] * Math.sqrt((i * 0.4142135624 + 0.5) % 1) : 0, lx = b * Math.cos(a), ly = b * Math.sin(a), sx = b ? E[0] * lx / open[1] : 0, sy = b ? E[5] * ly / open[1] : 0; if (b) { const m = cam.matrixWorld.elements; cam.position.set(at.x + m[0] * lx + m[4] * ly, at.y + m[1] * lx + m[5] * ly, at.z + m[2] * lx + m[6] * ly); }
    E[o] += x - sx; E[o + 1] += y - sy; this.aim(cam); this.clear(S.one); this.draw('still', cam, S.one); E[o] -= x - sx; E[o + 1] -= y - sy; if (b) { cam.position.copy(at); cam.updateMatrixWorld(); } this.add.uniforms.uTex.value = S.one.texture; this.pass(this.add, S.sum); this.add.uniforms.uTex.value = null;
    U.uKey.value.copy(this.K); U.uKeyMap.value = this.key.depthTexture; U.uKeyM.value.copy(was[0]); U.uKeyTexel.value = was[1]; U.uBent.value = null; return S.n;
  }
  /** Shows a still. mix: 1 covers what was drawn before. */
  see(mix = 1, to = null, S = this.still) { const D = this.show.uniforms; D.uTex.value = S.sum.texture; D.uGain.value.set(...S.paper.map(v => 1 / v)); D.uCount.value = S.n; this.show.blendAlpha = mix; this.pass(this.show, to); D.uTex.value = null; }
  drop(S = this.still) { for (const k of ['one', 'sum', 'bent']) S?.[k]?.dispose(); if (S === this.still) this.still = null; }
  free() { this.drop(); for (const t of [this.key, this.sky, this.lamp]) { t.depthTexture.dispose(); t.dispose(); } for (const t of [this.top, this.lit, this.floor, this.tiny]) t?.dispose(); }
}
