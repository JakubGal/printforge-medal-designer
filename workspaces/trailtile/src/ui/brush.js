// Draws the strokes of a painting (core/strokes.js) as a picture of the map from above: what colour lies where, and how thick. The 3D views lay it over the plastic.
import * as T from '../../vendor/three.js';
import { Sheet, smooth } from '../core/strokes.js';
import { PAINT_IDS, inks } from '../core/paints.js';
import { ROLE_IDS } from '../core/palettes.js';
import { ROOF, areaAt, houseAt, partAt } from '../core/stencil.js';
import { INK, ROW, TREE } from '../core/walls.js';

const u = value => ({ value }), HEAD = Sheet.HEAD, OVER = { blending: 5, blendEquation: 100, blendSrc: 201, blendDst: 205, blendSrcAlpha: 201, blendDstAlpha: 205, transparent: true, depthTest: false, depthWrite: false };
const TOP = `precision highp float; precision highp int; precision highp sampler2D;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p) { return noise(p) * 0.52 + noise(p * 2.13 + 7.3) * 0.26 + noise(p * 4.37 + 3.1) * 0.14 + noise(p * 8.9 + 1.7) * 0.08; }`;
/** uLand: r how high the ground is (mm), g how far it stands out from what lies close by, b the same for a wider surrounding, a how steep it is. */
const LAND = `uniform sampler2D uLand; uniform vec4 uLandAt; uniform float uStair; vec4 land(vec2 p) { return texture(uLand, (p - uLandAt.xy) * uLandAt.zw); }
/** What a nearly dry brush catches on: ridges, and the edge of every layer of the print. */
float raised(vec2 p) { vec4 l = land(p); float s = fract(l.r / uStair - 0.5) * uStair / max(l.a, 0.02); return clamp(l.g * 0.22 + l.b * 0.13, -0.6, 0.6) + 0.22 * exp(-s * s / 0.05) * smoothstep(0.02, 0.1, l.a) * (1.0 - smoothstep(0.5, 1.2, l.a)); }`;
/** Strokes keep to the parts they are meant for, as well as a hand can: uParts has the number of a part for every small square, uOn says which are painted, uSlip how many mm the brush slips over a line. */
const KEEP = `uniform sampler2D uParts; uniform vec4 uPartsAt; uniform float uOn[32], uSlip; float keep(vec2 p) {
  if (uOn[31] > 0.5) return 1.0; p += (vec2(noise(p * 1.9 + 3.0), noise(p * 1.9 + 47.0)) + vec2(noise(p * 0.6 + 9.0), noise(p * 0.6 + 71.0)) - 1.0) * uSlip; vec2 q = (p - uPartsAt.xy) * uPartsAt.z - 0.5, i = floor(q), f = q - i; float m = 0.0;
  for (int k = 0; k < 4; k++) { ivec2 e = ivec2(k & 1, k >> 1); int r = int(texelFetch(uParts, clamp(ivec2(i) + e, ivec2(0), textureSize(uParts, 0) - 1), 0).r * 255.0 + 0.5); m += uOn[min(r, 30)] * (e.x > 0 ? f.x : 1.0 - f.x) * (e.y > 0 ? f.y : 1.0 - f.y); } return smoothstep(0.25, 0.75, m); }`;
const RIBBON = `precision highp float; uniform vec4 uBox; in vec2 aRun; in vec4 aHead, aLoad, aInk, aMore; out vec2 vRun, vAt; flat out vec4 vHead, vLoad, vInk; flat out vec4 vMore;
void main() { vRun = aRun; vHead = aHead; vLoad = aLoad; vInk = aInk; vMore = aMore; vAt = position.xy; gl_Position = vec4((position.xy - uBox.xy) * uBox.zw * 2.0 - 1.0, 0.0, 1.0); }`;
/** One stroke. vRun: mm along it, and -1 to 1 across; vHead: length, width, seed, kind; vLoad: how full the brush is, how dry, how much it covers, how much it catches on what stands out; vMore: lightness, wetness, metal, how thick the paint stands. */
const STROKE = `${TOP}\n${LAND}\n${KEEP} uniform float uPx; in vec2 vRun, vAt; flat in vec4 vHead, vLoad, vInk; flat in vec4 vMore; layout(location = 0) out vec4 ink; layout(location = 1) out vec4 body;
void main() {
  float L = vHead.x, W = vHead.y, id = vHead.z, s = vRun.x, t = vRun.y * W * 0.5, side = W * 0.5 - abs(t); int kind = int(vHead.w + 0.5); vec3 c = vInk.rgb; float a, thick, hair = 0.5;
  if (kind == 1) {      // a pen or a very fine brush: an even line that trembles a little
    float r = W * 0.5 * (0.86 + 0.28 * noise(vec2(s * 0.8 + id * 57.0, id * 91.0))), end = min(s, L - s), d = length(vec2(max(0.0, W * 0.5 - end), t + (noise(vec2(s * 0.35 + id * 31.0, 3.0)) - 0.5) * W * 0.25)); a = smoothstep(r + uPx * 0.7, r - uPx * 0.7, d) * vLoad.z; hair = noise(vec2(s * 1.3, t * 6.0) + id * 40.0); a *= mix(1.0, smoothstep(0.25, 0.6, hair + 0.35), vLoad.y); thick = 0.5 * a;
  } else if (kind == 2) {      // a dab: the brush only touches
    vec2 q = vec2((s - L * 0.5) / (L * 0.5), vRun.y); float r = length(q), g = atan(q.y, q.x), e = 0.80 + 0.22 * noise(vec2(cos(g), sin(g)) * 1.7 + id * 63.0); hair = fbm(vAt * 3.1 + id * 77.0); a = smoothstep(e, e - 0.10 - 2.0 * uPx / W, r + (hair - 0.5) * 0.25 * vLoad.y) * mix(1.0, smoothstep(vLoad.y * 0.75 - 0.12, vLoad.y * 0.75 + 0.08, hair + raised(vAt) * vLoad.w), step(0.01, vLoad.y)) * vLoad.z; thick = a * (0.55 + 0.45 * smoothstep(0.9, 0.2, r)); c *= 0.94 + 0.14 * smoothstep(0.7, -0.6, q.y + q.x * 0.4);
  } else {
    float n1 = noise(vec2(s * 0.09 + id * 17.3, t * 3.6 + id * 91.7)), n2 = noise(vec2(s * 0.30 + id * 5.1, t * 8.5 - id * 33.1)), n3 = noise(vec2(s * 1.5, t * 15.0 + id * 7.0)); hair = n1 * 0.48 + n2 * 0.34 + n3 * 0.18;      // bristles leave long streaks
    float run = smoothstep(0.15, 1.0, s / L), end = min(s - n1 * W * 0.45, (L - s) - n2 * W * (0.45 + 1.1 * vLoad.y)), need = vLoad.y * 0.86 + run * (1.0 - vLoad.x) * 0.75 + run * vLoad.y * 0.18 + (1.0 - smoothstep(0.0, 0.26 * W, side)) * (0.16 + 0.26 * vLoad.y) - raised(vAt) * vLoad.w * smoothstep(0.0, 0.35, vLoad.y + 0.1);
    float soft = kind == 3 ? 0.35 : 0.085; a = smoothstep(need - soft, need + soft, hair + 0.02) * smoothstep(0.0, 0.10 * W + uPx, end) * smoothstep(0.0, uPx * 1.5 + (kind == 3 ? W * 0.3 : 0.0), side - n2 * 0.07 * W) * vLoad.z;
    thick = a * (0.25 + 0.75 * hair) * (1.0 - 0.4 * run) * (1.0 + 0.6 * exp(-side * side / (0.012 * W * W + 0.004))); c *= 0.90 + 0.20 * hair;
  }
  float k = keep(vAt); a *= k; thick *= k; c *= 1.0 + vMore.x; ink = vec4(clamp(c, 0.0, 1.0) * a, a); body = vec4(clamp(thick * mix(0.55, 1.0, vMore.w), 0.0, 1.0), vMore.z * a, vMore.y * a, a);
}`;
/** Thin paint with a lot of water: it runs into hollows and leaves a darker line where it dried last. uWant: where it goes, from 0 to 1. */
const WASH = `${TOP}\n${LAND}\n${KEEP} uniform sampler2D uWant; uniform vec4 uBox; uniform vec3 uInk, uInk2; uniform vec4 uHow, uHow2; uniform float uPx, uSeed, uMetal; in vec2 vUv; layout(location = 0) out vec4 ink; layout(location = 1) out vec4 body;
void main() {      // uHow: cover, dark rim, how much it runs into hollows, grain; uHow2: how ragged, how soft its rim is, blooms, how much the second paint mixes in
  vec2 p = uBox.xy + vUv / uBox.zw; vec4 l = land(p); float big = fbm(p * 0.045 + uSeed), mid = fbm(p * 0.21 + uSeed * 3.0), tiny = fbm(p * 1.1 + uSeed * 5.0), m = texture(uWant, (p - uLandAt.xy) * uLandAt.zw).r + ((big - 0.5) * 0.5 + (mid - 0.5) * 0.45 + (tiny - 0.5) * 0.12) * uHow2.x, slope = max(length(vec2(dFdx(m), dFdy(m))) / uPx, 0.004);
  float inside = (m - 0.5) / slope, on = smoothstep(-uHow2.y, uHow2.y, inside), rim = exp(-pow(max(inside, 0.0) / 0.55, 1.2)) * uHow.y, hollow = clamp(-l.g * 0.17 - l.b * 0.16, -0.35, 0.75) * uHow.z, bloom = (smoothstep(0.46, 0.5, big) - smoothstep(0.5, 0.60, big)) * uHow2.z;
  float a = on * clamp(uHow.x * (0.70 + 0.55 * (mid - 0.3) + hollow) + rim + bloom * 0.25 + (noise(p * 7.0) - 0.5) * uHow.w * (0.5 + hollow), 0.0, 0.97) * keep(p); vec3 c = mix(uInk, uInk2, clamp(uHow2.w * (big * 2.2 - 0.6), 0.0, 1.0)); ink = vec4(c * a, a); body = vec4(0.04 * a, uMetal * a, 0.0, a);
}`;
/** The first coat of a roof or a tree: its own colour, brushed along the slope. aWay: down the slope, aTint: colour, and a number for its house whose rest says how much the paint covers. */
const COVER = `precision highp float; uniform vec4 uBox; in vec4 aTint; in vec2 aWay; out vec2 vAt; flat out vec4 vTint; flat out vec2 vWay; void main() { vAt = position.xy; vTint = aTint; vWay = aWay; gl_Position = vec4((position.xy - uBox.xy) * uBox.zw * 2.0 - 1.0, -position.z / 400.0, 1.0); }`;
const COAT1 = `${TOP} uniform float uCover, uDry, uMetal; in vec2 vAt; flat in vec4 vTint; flat in vec2 vWay; layout(location = 0) out vec4 ink; layout(location = 1) out vec4 body;
void main() { vec2 d = dot(vWay, vWay) > 0.01 ? normalize(vWay) : vec2(0.8, 0.6), e = vec2(-d.y, d.x); float s = dot(vAt, d), t = dot(vAt, e), id = floor(vTint.a) * 0.01, hair = noise(vec2(s * 0.5 + id * 91.0, t * 3.4)) * 0.55 + noise(vec2(s * 1.3, t * 8.0 + id * 37.0)) * 0.45, k = min(1.0, fract(vTint.a) * 1.02), a = uCover * k * smoothstep(uDry * 0.8 - 0.15, uDry * 0.8 + 0.15, hair + 0.02); ink = vec4(vTint.rgb * (0.86 + 0.28 * hair) * a, a); body = vec4(a * (0.25 + 0.3 * hair), uMetal * a, 0.0, a); }`;
const BARE = 'precision highp float; layout(location = 0) out vec4 ink; layout(location = 1) out vec4 body; void main() { ink = body = vec4(0.0, 0.0, 0.0, 1.0); }';
/** Beside the map: no paint, and a mark that dress() in shaders.js reads. */
const BESIDE = 'precision highp float; layout(location = 0) out vec4 ink; layout(location = 1) out vec4 body; void main() { ink = vec4(0.0); body = vec4(0.0, 0.0, 1.0, 0.0); }';
/** The same wherever the map has no part: strokes end at its edge. */
const EDGE = 'precision highp float; uniform sampler2D uParts; uniform vec4 uPartsAt, uBox; in vec2 vUv; layout(location = 0) out vec4 ink; layout(location = 1) out vec4 body; void main() { ivec2 z = textureSize(uParts, 0), t = ivec2(floor((uBox.xy + vUv / uBox.zw - uPartsAt.xy) * uPartsAt.z)); if (t.x >= 0 && t.y >= 0 && t.x < z.x && t.y < z.y && texelFetch(uParts, t, 0).r > 0.0) discard; ink = vec4(0.0); body = vec4(0.0, 0.0, 1.0, 0.0); }';
const FULL = 'precision highp float; out vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/** Paint on the plastic, for the programs that show the piece. From above it is a picture (its colour; how thick it is, how much of it is metal, how wet it dried). Walls have a list instead: uWallMap says which wall stands where, uWallTab where it begins, its colour and its windows. */
export const COAT = `uniform sampler2D uBrush, uBrushBody, uWallTab; uniform highp usampler2D uWallMap; uniform vec4 uBrushAt, uWallAt; uniform float uBrushOn;
float pick1(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float soft1(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(pick1(i), pick1(i + vec2(1.0, 0.0)), f.x), mix(pick1(i + vec2(0.0, 1.0)), pick1(i + vec2(1.0, 1.0)), f.x), f.y); }
/** Whether the map has come to its end before p. */
bool off(vec2 p) { vec2 q = (p - uBrushAt.xy) * uBrushAt.zw; return min(min(q.x, q.y), min(1.0 - q.x, 1.0 - q.y)) < 0.0 || textureLod(uBrushBody, q, 0.0).b > 0.5 && textureLod(uBrush, q, 0.0).a < 0.05; }
void coat(vec2 p, inout vec3 base, inout vec3 n, inout float rough, inout vec3 shine) {
  vec2 q = (p - uBrushAt.xy) * uBrushAt.zw, e = max(1.0 / vec2(textureSize(uBrushBody, 0)), fwidth(q) * 0.6); vec4 c = texture(uBrush, q), b = texture(uBrushBody, q); float a = c.a * uBrushOn; if (a <= 0.002) return;
  vec2 h = vec2(texture(uBrushBody, q + vec2(e.x, 0.0)).r - texture(uBrushBody, q - vec2(e.x, 0.0)).r, texture(uBrushBody, q + vec2(0.0, e.y)).r - texture(uBrushBody, q - vec2(0.0, e.y)).r) * uBrushAt.zw / (2.0 * e) * 0.085 * uBrushOn;
  base = base * (1.0 - a) + c.rgb * uBrushOn; n = normalize(n - vec3(h * n.z, 0.0)); float metal = min(1.0, b.g / max(c.a, 0.01)), wet = min(1.0, b.b / max(c.a, 0.01)); rough = mix(rough, mix(0.62, 0.34, max(metal, wet)), a); shine = mix(shine, mix(vec3(0.55 + 0.9 * wet), 2.6 * c.rgb / max(c.a, 0.01) / max(dot(c.rgb, vec3(0.2126, 0.7152, 0.0722)) / max(c.a, 0.01), 0.05), metal), a);
}
vec4 wall1(int id, int k) { return texelFetch(uWallTab, ivec2((id & 255) * 11 + k, id >> 8), 0); }
/** The number of the wall at p that looks towards m, or -1. Every square of the map knows up to four walls; the one that fits best counts. */
int wallAt(vec3 p, vec2 m) {
  ivec2 z = textureSize(uWallMap, 0), t = ivec2(floor((p.xy - uWallAt.xy) * uWallAt.z)); if (t.x < 0 || t.y < 0 || t.x >= z.x || t.y >= z.y) return -1; uvec4 c = texelFetch(uWallMap, t, 0); int best = -1; float far = 0.4;
  for (int k = 0; k < 4; k++) { int id = int(c[k]) - 1; if (id < 0) break; vec4 A = wall1(id, 0), B = wall1(id, 1); vec2 e = vec2(A.w, -A.z), q = p.xy - A.xy; float same = dot(e, m), d = dot(q, e), u = dot(q, A.zw); if (same < 0.7 || u < -0.15 || u > B.x + 0.15 || p.z < wall1(id, 10).x - 0.1 || p.z > B.w + 0.1) continue; float s = max(max(d - 0.02, -d - wall1(id, 3).y), 0.0) + (1.0 - same) * 0.25; if (s < far) { far = s; best = id; } } return best; }
/** Small parts that look elsewhere, like the sides of a ledge, have the colour of the wall beside them. */
int beside(vec3 p) { ivec2 z = textureSize(uWallMap, 0), t = ivec2(floor((p.xy - uWallAt.xy) * uWallAt.z)); if (t.x < 0 || t.y < 0 || t.x >= z.x || t.y >= z.y) return -1; uvec4 c = texelFetch(uWallMap, t, 0); for (int k = 0; k < 4; k++) { int id = int(c[k]) - 1; if (id < 0) break; vec4 M = wall1(id, 10); if (M.w < 1.5 && wall1(id, 9).w < 0.5 && p.z > M.x - 0.1 && p.z < wall1(id, 1).w + 0.1) return id; } return -1; }
/** Whether p lies in a window of a wall: what looks up there is its sill, and no roof. */
bool sill(vec3 p) { ivec2 z = textureSize(uWallMap, 0), t = ivec2(floor((p.xy - uWallAt.xy) * uWallAt.z)); if (uWallAt.z <= 0.0 || t.x < 0 || t.y < 0 || t.x >= z.x || t.y >= z.y) return false; uvec4 c = texelFetch(uWallMap, t, 0); for (int k = 0; k < 4; k++) { int id = int(c[k]) - 1; if (id < 0) break; vec4 M = wall1(id, 10); if (M.z <= 0.0) continue; vec4 A = wall1(id, 0), B = wall1(id, 1); vec2 q = p.xy - A.xy; float d = dot(q, vec2(A.w, -A.z)), u = dot(q, A.zw); if (d < 0.01 && d > -M.z && u > 0.0 && u < B.x && p.z > M.x + 0.05 && p.z < B.w - 0.1) return true; } return false; }
void paintWall(int id, vec3 p, inout vec3 base, inout float rough, inout vec3 shine) {
  vec4 A = wall1(id, 0), B = wall1(id, 1), C = wall1(id, 2), D = wall1(id, 3), E = wall1(id, 4), F = wall1(id, 5), G = wall1(id, 6), I = wall1(id, 7), J = wall1(id, 8), K = wall1(id, 9), M = wall1(id, 10);
  float u = dot(p.xy - A.xy, A.zw), z = p.z - B.y, high = max(B.z - B.y, 0.05), px = max(fwidth(u), fwidth(p.z)), fine = 1.0 - smoothstep(0.08, 0.3, px), hair = mix(0.5, soft1(vec2(u * 5.0 + D.x * 91.0, p.z * 0.9)) * 0.5 + soft1(vec2(u * 11.0 + D.x * 37.0, p.z * 2.2)) * 0.5, fine), side = min(min(u, B.x - u), B.w - p.z), a = C.a * uBrushOn;
  a *= mix(1.0, smoothstep(0.0, 0.10, side + (hair - 0.35) * 0.2), fine * step(M.w, 0.5) * smoothstep(0.7, 1.5, B.x));      // a round wall is made of many narrow ones, and nobody lifts the brush between them
  vec3 c = C.rgb * (0.88 + 0.24 * hair) * mix(1.0 - D.w, 1.0, smoothstep(0.0, 0.45, z / high + (hair - 0.5) * 0.2)); float glossy = D.z; if (M.w > 1.5) c = mix(c, I.rgb, step(pick1(vec2(D.x * 57.0, floor((p.z - M.x) / M.y + 0.3))), G.a));
  if (E.x > 0.5) {      // windows that somebody dabs on a plain wall
    vec2 g = vec2((u - F.x) / E.z, (z - F.y) / E.w), i = floor(g); if (i.x >= 0.0 && i.y >= 0.0 && i.x < E.x && i.y < E.y) { vec2 o = (g - i - 0.5) * E.zw + (vec2(pick1(i + D.x * 57.0), pick1(i + D.x * 91.0 + 7.0)) - 0.5) * 0.12 * F.zw, r = abs(o) - F.zw * 0.5 * (0.9 + 0.2 * pick1(i + 3.0)); r += (soft1(o * 9.0 + i * 5.0) - 0.5) * 0.10 * fine; float d = max(r.x, r.y), on = 1.0 - smoothstep(-0.5 * px - 0.02, 0.5 * px + 0.02, d), lit = step(pick1(i + D.x * 13.0 + 1.0), G.a); vec3 w = mix(G.rgb, I.rgb, lit); if (I.a > 0.0) { float o1 = 1.0 - smoothstep(-0.5 * px, 0.5 * px + 0.02, d - I.a); c = mix(c, K.rgb, o1); a = max(a, o1 * uBrushOn); } c = mix(c, w, on); a = max(a, on * uBrushOn); glossy = mix(glossy, 0.8, on); }
  }
  if (J.a > 0.0) { float l = 1.0 - smoothstep(J.a - 0.5 * px, J.a + 0.5 * px + 0.02, side + (hair - 0.5) * 0.10 * fine); c = mix(c, J.rgb, l * (1.0 - smoothstep(0.35, 0.9, px))); a = max(a, l * uBrushOn * (1.0 - smoothstep(0.35, 0.9, px))); }
  base = mix(base, c, a); rough = mix(rough, mix(0.64, 0.3, glossy), a); shine = mix(shine, vec3(0.5 + 1.1 * glossy), a);
}
/** False where no wall stands. */
bool coatWall(vec3 p, vec2 to, inout vec3 base, inout float rough, inout vec3 shine) {
  int id = wallAt(p, normalize(to + vec2(1e-5, 0.0))); bool on = id >= 0; if (on) paintWall(id, p, base, rough, shine); else { id = beside(p); on = id >= 0; if (on) { vec4 C = wall1(id, 2); float a = C.a * uBrushOn; base = mix(base, C.rgb * 0.92, a); rough = mix(rough, 0.64, a); shine = mix(shine, vec3(0.5), a); } } return on;
}`;
let none = null;
/** A map without any wall. A program that reads whole numbers from a picture draws nothing at all when no such picture is there. */
export const NOWALL = () => { if (!none) { none = new T.DataTexture(new Uint16Array(4), 1, 1, 1033, 1012); none.internalFormat = 'RGBA16UI'; none.minFilter = none.magFilter = T.NearestFilter; none.needsUpdate = true; } return none; };
/** The two pictures of the walls that COAT reads. w: { map: see wallMap(), list: see wallList() } in core/walls.js. */
function wallPictures({ map: { W, V, px, x0, y0, data }, list }) {
  const map = new T.DataTexture(data, W, V, 1033, 1012), tab = new T.DataTexture(list, 256 * 11, list.length / (256 * 11 * 4), T.RGBAFormat, 1015); map.internalFormat = 'RGBA16UI'; for (const t of [map, tab]) { t.minFilter = t.magFilter = T.NearestFilter; t.needsUpdate = true; } return { map, tab, at: new T.Vector4(x0, y0, 1 / px, 0) };
}

/** Turns strokes into ribbons that follow their points. inks: [r, g, b, metal] in light for every paint. */
export function ribbons(sheet, from, count, inks) {
  const { heads: H, pts: P } = sheet; let n = 0, q = 0; for (let i = from; i < from + count; i++) { n += H[i * HEAD + 1]; q += H[i * HEAD + 1] - 1; }
  const pos = new Float32Array(n * 6), run = new Float32Array(n * 4), head = new Float32Array(n * 8), load = new Float32Array(n * 8), ink = new Float32Array(n * 8), more = new Float32Array(n * 8), tri = new Uint32Array(q * 6); let v = 0, o = 0;
  for (let i = from; i < from + count; i++) {
    const h = i * HEAD, a = H[h], m = H[h + 1], len = H[h + 2], w = H[h + 3], A = inks[H[h + 5]] || inks[0], B = inks[H[h + 6]] || A, f = H[h + 7], base = v; let s = 0;
    for (let k = 0; k < m; k++) {
      const x = P[(a + k) * 3], y = P[(a + k) * 3 + 1], p = P[(a + k) * 3 + 2], k0 = Math.max(0, k - 1), k1 = Math.min(m - 1, k + 1); let dx = P[(a + k1) * 3] - P[(a + k0) * 3], dy = P[(a + k1) * 3 + 1] - P[(a + k0) * 3 + 1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; if (k) s += Math.hypot(x - P[(a + k - 1) * 3], y - P[(a + k - 1) * 3 + 1]);
      for (const e of [-1, 1]) { pos[v * 3] = x - dy * e * w * 0.5 * p; pos[v * 3 + 1] = y + dx * e * w * 0.5 * p; run[v * 2] = s; run[v * 2 + 1] = e; head.set([len, w, H[h + 11], H[h + 4]], v * 4); load.set([H[h + 8], H[h + 9], H[h + 10], H[h + 13]], v * 4); ink.set([A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, A[2] + (B[2] - A[2]) * f, 1], v * 4); more.set([H[h + 12], H[h + 14], (A[3] || 0) + ((B[3] || 0) - (A[3] || 0)) * f, H[h + 15]], v * 4); v++; }
      if (k) { const b = base + k * 2; tri.set([b - 2, b - 1, b, b - 1, b + 1, b], o); o += 6; }
    }
  }
  const g = new T.BufferGeometry(); for (const [k, a, c] of [['position', pos, 3], ['aRun', run, 2], ['aHead', head, 4], ['aLoad', load, 4], ['aInk', ink, 4], ['aMore', more, 4]]) g.setAttribute(k, new T.BufferAttribute(a, c)); g.setIndex(new T.BufferAttribute(tri, 1)); return g;
}

const ERASE = { ...OVER, blendSrc: 200, blendSrcAlpha: 200 }, SAME = 'precision highp float; uniform sampler2D uA, uB; in vec2 vUv; layout(location = 0) out vec4 a; layout(location = 1) out vec4 b; void main() { a = texture(uA, vUv); b = texture(uB, vUv); }';
const material = (uniforms, vertexShader, fragmentShader, more) => new T.ShaderMaterial({ glslVersion: '300 es', uniforms, vertexShader, fragmentShader, ...OVER, ...more });
const strokeOf = (q, erase) => material(q, RIBBON, STROKE, { side: 2, ...(erase ? ERASE : {}) }), washOf = q => material(q, FULL, WASH), coverOf = q => material(q, COVER, COAT1, { side: 2, depthTest: true, depthWrite: true }), bareOf = q => material(q, COVER, BARE, { side: 2, ...ERASE }), besideOf = q => material(q, COVER, BESIDE, { side: 2, blending: 0, transparent: false }), edgeOf = q => material(q, FULL, EDGE, { blending: 0, transparent: false });
/** A stroke that may go anywhere. */
const ALL = (slip = 0) => { const a = new Float32Array(32); a[31] = 1; return { uOn: u(a), uSlip: u(slip) }; };
/** How the own brush draws, by its tool. */
const HOW = { brush: { kind: 'bristle', dry: 0.10, load: 0.96, relief: 0.3 }, pen: { kind: 'pen', dry: 0.03, relief: 0 }, dab: { kind: 'dab', dry: 0.10, relief: 0.1 }, off: { kind: 'pen', relief: 0 } }, WET = ['water', 'stream'].map(k => ROLE_IDS.indexOf(k) + 1);
/** Where the brush touches the map when somebody dabs along a line: one dab beside the other. */
const rowOf = ({ P, w }) => { const at = [P[0]], step = w * 0.96; let d = 0; for (let i = 1; i < P.length; i++) { const [a, b] = [P[i - 1], P[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let t = step - d; t <= l; t += step) at.push([a[0] + (b[0] - a[0]) * t / l, a[1] + (b[1] - a[1]) * t / l]); d = (d + l) % step; } return at; };
const PAINT_AT = Object.fromEntries(PAINT_IDS.map((k, i) => [k, i])), seedOf = P => { const v = Math.sin(P[0][0] * 12.9898 + P[0][1] * 78.233) * 43758.5453; return v - Math.floor(v); };

/** Holds the picture of the paint for one renderer. */
export class Easel {
  /** most: pixels along the longer side of the picture. */
  constructor(r, most = 3072) { this.r = r; this.most = Math.min(most, r.capabilities.maxTextureSize); this.scene = new T.Scene(); this.cam = Object.assign(new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), { matrixAutoUpdate: false }); this.inks = inks(); }
  pictures(W, H, mips) { const t = new T.WebGLRenderTarget(W, H, { count: 2, type: T.UnsignedByteType, format: T.RGBAFormat, depthBuffer: mips, generateMipmaps: mips, minFilter: mips ? T.LinearMipmapLinearFilter : T.NearestFilter, magFilter: mips ? T.LinearFilter : T.NearestFilter, anisotropy: mips ? Math.min(8, this.r.capabilities.getMaxAnisotropy()) : 1 }); t.textures[0].colorSpace = T.SRGBColorSpace; return t; }
  /** Lays an empty sheet over a map. plan is what Atelier.paint() made of it, own: the strokes of somebody's own brush, see ownStrokes(), upto: only so many layers, slow: somebody watches how it comes about. Gives what a view needs for COAT: { colour, body, at, px, walls }; next() paints it. */
  begin(plan, own = [], upto = plan.layers.length, slow = false) {
    this.end(); const [x0, y0, x1, y1] = plan.box, w = x1 - x0, h = y1 - y0, px = Math.max(w, h) / this.most, W = Math.max(4, Math.round(w / px)), H = Math.max(4, Math.round(h / px)), old = this.to, { ground: G, parts } = plan;
    if (!old || old.width !== W || old.height !== H) { this.hold(false); old?.dispose(); this.to = this.pictures(W, H, true); }
    if (this.of !== G.data) { this.land?.dispose(); this.of = G.data; const t = this.land = new T.DataTexture(G.data, G.nx, G.ny, T.RGBAFormat, 1016); t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true; }
    if (this.on !== parts.data) { this.map?.dispose(); this.on = parts.data; const t = this.map = new T.DataTexture(parts.data, parts.W, parts.H, T.RedFormat, T.UnsignedByteType); t.unpackAlignment = 1; t.minFilter = t.magFilter = T.NearestFilter; t.needsUpdate = true; }
    const at = new T.Vector4(x0, y0, 1 / w, 1 / h); this.all = { uBox: u(at), uPx: u(px), uLand: u(this.land), uLandAt: u(new T.Vector4(G.x0 - G.g / 2, G.y0 - G.g / 2, 1 / (G.nx * G.g), 1 / (G.ny * G.g))), uStair: u(plan.stair || 0.2), uParts: u(this.map), uPartsAt: u(new T.Vector4(parts.x0, parts.y0, 1 / parts.px, 0)) };
    const Q = plan.stencil || null; if (this.sten !== Q) { this.stenMap?.dispose(); this.stenMap = null; this.sten = Q; if (Q) { const t = this.stenMap = new T.DataTexture(Q.data, Q.W, Q.H, T.RedFormat, T.UnsignedByteType); t.unpackAlignment = 1; t.minFilter = t.magFilter = T.NearestFilter; t.needsUpdate = true; } }
    this.scene.clear(); this.draw(this.to, true); this.sides(plan, this.sidesAt(plan, slow ? 0 : upto)); this.ground = { nx: G.nx, ny: G.ny, g: G.g, x0: G.x0, y0: G.y0 }; this.job = { plan, own, upto, i: 0, slow, tops: plan.layers.findIndex(l => l.fill) };
    return this.sheet = { colour: this.to.textures[0], body: this.to.textures[1], at, px, walls: this.walls };
  }
  /** What is still bare on the sides of houses and trees after so many layers: 3 everything, 2 all but the trees, 1 the windows, 0 nothing. */
  sidesAt({ layers }, n) { const t = layers.findIndex(l => l.fill), a = layers.findIndex(l => l.walls), b = layers.findIndex((l, i) => l.walls && i > a); return n <= t || t < 0 && (a < 0 || n <= a) ? 3 : a < 0 || n <= a ? 2 : b > 0 && n <= b ? 1 : 0; }
  /** Makes the pictures of the walls. Where their paint has not come yet they show the print, and not what was painted above them. */
  sides(plan, bare) { const w = this.walls, Q = plan.stencil, l = plan.walls; this.still = bare; if (w?.tab) { w.map.dispose(); w.tab.dispose(); } this.walls = !l ? null : Q || bare === 1 || bare === 2 ? wallPictures({ map: l.map, list: this.bared(l.list, bare) }) : bare ? { map: NOWALL(), tab: null, at: new T.Vector4(-1e6, -1e6, 1, 0) } : wallPictures(l); if (this.sheet) this.sheet.walls = this.walls; }
  /** Roofs and trees stay as they are printed until their own coat comes, whatever was painted on the ground below them. */
  bareTops({ fill }) { const g = new T.BufferGeometry(), m = bareOf({ uBox: this.all.uBox }), o = new T.Mesh(g, m); g.setAttribute('position', new T.BufferAttribute(fill.pos, 3)); o.frustumCulled = false; this.scene.clear(); this.scene.add(o); this.draw(this.to, false); g.dispose(); m.dispose(); }
  /** For a view that shows the print in one piece: takes the paint off where signs stand (their triangles), and marks what lies outside of the map (its outline, with no corner that points inwards). at: how far both are moved. */
  clip(signs, edge, [dx, dy]) {
    const { x, y, z, w } = this.all.uBox.value, uBox = u(new T.Vector4(x - dx, y - dy, z, w)), put = (pos, of) => { if (!pos.length) return; const g = new T.BufferGeometry(), m = of({ uBox }), o = new T.Mesh(g, m); g.setAttribute('position', new T.BufferAttribute(pos, 3)); o.frustumCulled = false; this.scene.clear(); this.scene.add(o); this.draw(this.to, false); g.dispose(); m.dispose(); };
    const n = edge.length, cx = edge.reduce((s, p) => s + p[0], 0) / n, cy = edge.reduce((s, p) => s + p[1], 0) / n, far = p => [cx + (p[0] - cx) * 9, cy + (p[1] - cy) * 9, 0]; put(signs, bareOf); put(Float32Array.from(edge.flatMap((p, i) => { const a = [...p, 0], b = [...edge[(i + 1) % n], 0], c = far(p), d = far(b); return [a, b, c, b, d, c].flat(); })), besideOf);
  }
  /** Marks what lies beside the map, and takes off the paint that went over its edge. */
  edge() { const { uParts, uPartsAt, uBox } = this.all, g = new T.PlaneGeometry(2, 2), m = edgeOf({ uParts, uPartsAt, uBox }), o = new T.Mesh(g, m); o.frustumCulled = false; this.scene.clear(); this.scene.add(o); this.draw(this.to, false); g.dispose(); m.dispose(); }
  /** Paints the next layer. False: all of them are there. */
  next() {
    const j = this.job; if (!j) return false; const { plan, own, upto } = j, junk = [], put = (g, m, i) => { const o = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = i; this.scene.add(o); junk.push(g, m); }; this.scene.clear(); let any = false;
    while (j.i < Math.min(upto, plan.layers.length) && !any) any = this.layer(plan, j.i++, put, junk); const done = !any; if (done) { this.job = null; if (own.length) { this.strokes(own, put); any = true; } }
    if (any) this.draw(this.to, false); if (done) this.edge(); for (const q of junk) q.dispose(); if (any && !done && j.i <= j.tops && (j.slow || j.i >= upto)) this.bareTops(plan.layers[j.tops]); if (j.slow) { const k = this.sidesAt(plan, Math.min(j.i, upto)); if (k !== this.still) this.sides(plan, k); } if (done && this.base) this.copy(this.to, this.base); return !done;
  }
  end() { this.job = null; }
  paint(plan, own, upto) { const s = this.begin(plan, own, upto); while (this.next()) ; return s; }
  layer(plan, i, put, junk) {
    const l = plan.layers[i], { all } = this, { ground: G, inks } = plan, of = () => { const q = ALL(l.slip ?? 0.18); if (l.on) { q.uOn.value[31] = 0; for (const k of l.on) q.uOn.value[ROLE_IDS.indexOf(k) + 1] = 1; } return q; };
    if (l.fill) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(l.fill.pos, 3)); g.setAttribute('aTint', new T.BufferAttribute(l.fill.tint, 4)); g.setAttribute('aWay', new T.BufferAttribute(l.fill.way, 2)); put(g, coverOf({ ...all, uCover: u(l.cover ?? 1), uDry: u(l.dry ?? 0), uMetal: u(0) }), i); return true; }
    if (l.want) {
      const t = new T.DataTexture(l.want, G.nx, G.ny, T.RedFormat, T.UnsignedByteType); t.unpackAlignment = 1; t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true; junk.push(t); const A = inks[l.paint], B = inks[l.other ?? l.paint];
      put(new T.PlaneGeometry(2, 2), washOf({ ...all, ...of(), uWant: u(t), uInk: u(new T.Vector3(...A)), uInk2: u(new T.Vector3(...B)), uHow: u(new T.Vector4(l.cover ?? 0.5, l.rim ?? 0.2, l.pool ?? 0.6, l.grain ?? 0.15)), uHow2: u(new T.Vector4(l.rag ?? 0.5, l.soft ?? 0.2, l.bloom ?? 0.3, l.blend ?? 0)), uSeed: u(i * 7.31 + 1.7), uMetal: u(0) }), i); if (!l.count) return true;
    }
    if (!l.count) return false; put(ribbons(plan, l.from, l.count, inks), strokeOf({ ...all, ...of() }, l.erase), i + 0.5); return true;
  }
  /** What has to be made ready by the graphics driver before the first stroke. */
  programs() { const g = new T.PlaneGeometry(2, 2), s = new T.Scene(); for (const m of [strokeOf({}), washOf({}), coverOf({}), bareOf({}), edgeOf({})]) s.add(new T.Mesh(g, m)); return s; }
  /** The walls of a list of its own, so that somebody can paint them. bare: see sidesAt(). */
  bared(list, bare) { const l = list.slice(); if (bare) for (let i = 0; i < l.length; i += ROW) { if (bare === 2 && l[i + TREE]) continue; l[i + 16] = 0; if (bare > 1) l[i + 35] = 0; if (bare > 1 || l[i + ROW - 1] === 2) l[i + INK + 3] = 0; } return l; }
  /** What a stroke keeps to, a number of the stencil or 1 for water and 2 for the rest of the ground; 0: it goes everywhere. */
  lines(s) { const v = this.sten && !s.f ? partAt(this.sten, ...s.P[0]) : 0; return v >= ROOF ? v : v && WET.includes(v) ? 1 : v ? 2 : 0; }
  within(k) { if (!k) return ALL(); const a = new Float32Array(32), q = this.sten; if (k >= ROOF) a[k] = 1; else for (let i = 1; i < ROOF; i++) a[i] = WET.includes(i) === (k === 1) ? 1 : 0; return { uOn: u(a), uSlip: u(0.05), uParts: u(this.stenMap), uPartsAt: u(new T.Vector4(q.x0, q.y0, 1 / q.px, 0)) }; }
  /** Strokes of the own brush, one after the other; what takes paint away works on all that lies there before it. */
  strokes(own, put) {
    let S = null, off = false, keep = 0, n = 0; const end = () => { if (S?.count) put(ribbons(S, 0, S.count, this.inks), strokeOf({ ...this.all, ...this.within(keep) }, off), n++); S = null; };
    for (const s of own) { if (!s.P.length) continue; if (s.k === 'fill' || s.k === 'walls') { end(); if (s.k === 'fill') this.fill(s, put, n++); else this.wallsOf(s); continue; } const how = HOW[s.k], to = this.lines(s); if (!how) continue; if (S && (off !== (s.k === 'off') || to !== keep)) end(); off = s.k === 'off'; keep = to; S ||= new Sheet(); const ink = { paint: PAINT_AT[s.p] ?? 0, w: s.w }; if (s.k === 'dab' || s.P.length < 2) for (const [x, y] of rowOf(s)) { const h = seedOf([[x, y]]), a = s.k === 'dab' ? 0.86 + 0.24 * h : 1, r = s.w * 0.4 * a, t = (h * 7.7 % 1 - 0.5) * 1.6, c = Math.cos(t) * r, e = Math.sin(t) * r; S.stroke([[x - c, y - e], [x, y + 0.01], [x + c, y + e]], { ...(off ? how : HOW.dab), ...ink, w: s.w * a, seed: h }); } else S.stroke(smooth(s.P, Math.max(0.3, s.w * 0.25), 2), { ...how, ...ink, seed: seedOf(s.P) }); } end();
  }
  /** Paint for a whole roof, or for everything of one part that hangs together. */
  fill({ p, P: [[x, y]] }, put, i) {
    const q = this.sten, I = this.inks[PAINT_AT[p] ?? 0], v = q ? partAt(q, x, y) : 0; if (!v) return;
    if (v === ROOF) {
      const h = houseAt(q, x, y), { pos, house, way } = q.roofs, A = [], W = [], C = []; if (h < 0) return; for (let t = 0; t < house.length; t++) if (house[t] === h) for (let k = 0; k < 3; k++) { A.push(pos[t * 9 + k * 3], pos[t * 9 + k * 3 + 1], pos[t * 9 + k * 3 + 2]); W.push(way[t * 2], way[t * 2 + 1]); C.push(I[0], I[1], I[2], h % 90 + 0.985); }
      const g = new T.BufferGeometry(); for (const [k, a, n] of [['position', A, 3], ['aWay', W, 2], ['aTint', C, 4]]) g.setAttribute(k, new T.BufferAttribute(Float32Array.from(a), n)); put(g, coverOf({ ...this.all, uCover: u(1), uDry: u(0), uMetal: u(I[3] || 0) }), i); return;
    }
    const a = areaAt(q, x, y), { nx, ny, g, x0, y0 } = this.ground, D = new Uint8Array(nx * ny), r = Math.max(1, Math.ceil(q.px / g)); if (!a) return; const [i0, j0, i1, j1] = a.box;
    for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) if (a.mask[j * q.W + k]) { const cx = Math.round((q.x0 + (k + 0.5) * q.px - x0) / g), cy = Math.round((q.y0 + (j + 0.5) * q.px - y0) / g); for (let f = -r; f <= r; f++) for (let e = -r; e <= r; e++) { const X = cx + e, Y = cy + f; if (X >= 0 && Y >= 0 && X < nx && Y < ny) D[Y * nx + X] = 255; } }
    const t = new T.DataTexture(D, nx, ny, T.RedFormat, T.UnsignedByteType), only = this.within(v), c = new T.Vector3(I[0], I[1], I[2]); only.uOn.value.fill(0); only.uOn.value[v] = 1; t.unpackAlignment = 1; t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true; const m = washOf({ ...this.all, ...only, uWant: u(t), uInk: u(c), uInk2: u(c), uHow: u(new T.Vector4(0.97, 0, 0.12, 0.06)), uHow2: u(new T.Vector4(0, 0.1, 0, 0)), uSeed: u(seedOf([[x, y]]) * 9), uMetal: u(I[3] || 0) }); m.addEventListener('dispose', () => t.dispose()); put(new T.PlaneGeometry(2, 2), m, i);
  }
  /** Paint for all walls of a house. Windows that are painted stay. f: these walls are left bare. */
  wallsOf({ p, f, P: [[x, y]] }) {
    const q = this.sten, w = this.walls, h = q?.walls && w ? houseAt(q, x, y) : -1; if (h < 0) return; const l = w.tab.image.data, I = this.inks[PAINT_AT[p] ?? 0]; q.walls.forEach((o, i) => { if (o !== h) return; const a = i * ROW; if (f) { l[a + INK + 3] = l[a + 16] = l[a + 35] = 0; return; } l.set([I[0], I[1], I[2], 1], a + INK); }); w.tab.needsUpdate = true;
  }
  draw(to, clear) { const { r, scene } = this, auto = r.autoClear; r.autoClear = false; r.setRenderTarget(to); if (clear) { r.setClearColor(0x000000, 0); r.clear(true, true, false); } r.render(scene, this.cam); r.setRenderTarget(null); r.autoClear = auto; scene.clear(); }
  copy(from, to) { const m = new T.ShaderMaterial({ glslVersion: '300 es', uniforms: { uA: u(from.textures[0]), uB: u(from.textures[1]) }, vertexShader: FULL, fragmentShader: SAME, blending: 0, depthTest: false, depthWrite: false }), g = new T.PlaneGeometry(2, 2), o = new T.Mesh(g, m); o.frustumCulled = false; this.scene.clear(); this.scene.add(o); this.draw(to, false); g.dispose(); m.dispose(); }
  /** Somebody holds the brush: the picture without the stroke that is just being drawn is kept beside. off: the brush is put away. */
  hold(on = true) { if (on === !!this.base || !this.to) return; if (on) { while (this.next()) ; this.base = this.pictures(this.to.width, this.to.height, false); this.copy(this.to, this.base); } else { this.base.dispose(); this.base = null; this.was = null; } }
  /** Shows a stroke while it grows. P in mm. done: it stays. */
  live(s, done = false) {
    if (!this.base || !this.all) return; if (s.k === 'fill' || s.k === 'walls') { this.touch(s); return; } const { r } = this, [x0, y0, kx, ky] = this.all.uBox.value.toArray(), W = this.to.width, H = this.to.height, pad = s.w + 1, X = s.P.map(p => p[0]), Y = s.P.map(p => p[1]), now = [Math.min(...X) - pad, Math.min(...Y) - pad, Math.max(...X) + pad, Math.max(...Y) + pad], was = this.was, b = was ? [Math.min(now[0], was[0]), Math.min(now[1], was[1]), Math.max(now[2], was[2]), Math.max(now[3], was[3])] : now, cut = [Math.max(0, Math.floor((b[0] - x0) * kx * W)), Math.max(0, Math.floor((b[1] - y0) * ky * H)), Math.min(W, Math.ceil((b[2] - x0) * kx * W)), Math.min(H, Math.ceil((b[3] - y0) * ky * H))]; if (cut[2] <= cut[0] || cut[3] <= cut[1]) return;
    const here = to => { to.scissor.set(cut[0], cut[1], cut[2] - cut[0], cut[3] - cut[1]); to.scissorTest = true; }; here(this.to); this.copy(this.base, this.to); const junk = []; this.strokes([s], (g, m, i) => { const o = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = i; this.scene.add(o); junk.push(g, m); }); this.draw(this.to, false); for (const j of junk) j.dispose(); this.was = now;
    if (done) { here(this.base); this.copy(this.to, this.base); this.base.scissorTest = false; this.was = null; } this.to.scissorTest = false; this.to.scissor.set(0, 0, W, H);
  }
  /** One touch that fills something, on what lies there already. */
  touch(s) { const junk = []; this.scene.clear(); this.strokes([s], (g, m, i) => { const o = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = i; this.scene.add(o); junk.push(g, m); }); if (junk.length) { this.draw(this.to, false); if (this.base) this.copy(this.to, this.base); } for (const j of junk) j.dispose(); }
  /** The stroke that is just being drawn is not wanted after all. */
  drop() { const b = this.was; if (!b || !this.base) return; this.was = null; this.copy(this.base, this.to); }
  free() { this.end(); this.hold(false); for (const t of [this.to, this.land, this.map, this.walls?.tab && this.walls.map, this.walls?.tab, this.stenMap]) t?.dispose(); this.to = this.land = this.map = this.walls = this.of = this.on = this.sheet = this.sten = this.stenMap = null; }
}
