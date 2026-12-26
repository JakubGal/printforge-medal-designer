// Directions for the corners of a mesh, so that round things look round, flat things flat, and edges stay sharp.

/** Corners that lie on the same spot become one: for walls that are made of single pieces. Gives for every corner the first one at its place. */
function same(pos, n) {
  let size = 1; while (size < n * 2) size <<= 1; const table = new Int32Array(size).fill(-1), at = new Int32Array(n), r = v => Math.round(v * 2000);
  for (let i = 0; i < n; i++) {
    const x = r(pos[i * 3]), y = r(pos[i * 3 + 1]), z = r(pos[i * 3 + 2]); let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & (size - 1);
    for (;;) { const j = table[h]; if (j < 0) { table[h] = i; at[i] = i; break; } if (r(pos[j * 3]) === x && r(pos[j * 3 + 1]) === y && r(pos[j * 3 + 2]) === z) { at[i] = j; break; } h = (h + 1) & (size - 1); }
  } return at;
}
/** The angle whose cosine is x, exact to a hundredth of a degree: much quicker than Math.acos over millions of corners. */
const angle = x => { const a = x < 0 ? -x : x, y = a >= 1 ? 0 : Math.sqrt(1 - a) * (1.5707288 + a * (-0.2121144 + a * (0.074261 - 0.0187293 * a))); return x < 0 ? 3.1415927 - y : y; };

/**
 * {pos, tri} -> {pos, nor, tri}. Faces that meet at less than `crease` degrees share a soft direction, at a sharper edge every side gets a corner of its own.
 * nor: four small whole numbers for each corner, the direction and `deep` (0 to 127, how far the corner lies back in a wall). fine: 16 bits instead of 8, for wide soft ground.
 */
export function soften({ pos, tri, deep = null }, crease = 35, fine = false) {
  const n = pos.length / 3, m = tri.length, t = m / 3, cos = Math.cos(crease * Math.PI / 180), one = fine ? 32767 : 127, Kind = fine ? Int16Array : Int8Array, at = n > t * 1.1 ? same(pos, n) : null, F = new Float32Array(m), W = new Float32Array(m), first = new Int32Array(n + 1), list = new Int32Array(m);
  for (let i = 0; i < m; i += 3) {
    const a = tri[i] * 3, b = tri[i + 1] * 3, c = tri[i + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2], wx = vx - ux, wy = vy - uy, wz = vz - uz;
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.sqrt(x * x + y * y + z * z), u = Math.sqrt(ux * ux + uy * uy + uz * uz), v = Math.sqrt(vx * vx + vy * vy + vz * vz), w = Math.sqrt(wx * wx + wy * wy + wz * wz);
    if (l > 1e-12) { F[i] = x / l; F[i + 1] = y / l; F[i + 2] = z / l; const p = angle((ux * vx + uy * vy + uz * vz) / (u * v || 1)), q = angle(-(ux * wx + uy * wy + uz * wz) / (u * w || 1)); W[i] = p; W[i + 1] = q; W[i + 2] = Math.max(0, 3.1415927 - p - q); }
  }
  const own = i => at ? at[tri[i]] : tri[i]; for (let i = 0; i < m; i++) first[own(i) + 1]++; for (let i = 0; i < n; i++) first[i + 1] += first[i]; const fill = first.slice(0, n); for (let i = 0; i < m; i++) list[fill[own(i)]++] = i;
  const out = new Uint32Array(m), from = new Int32Array(m), N = new Kind(m * 4); let k = 0;
  for (let v = 0; v < n; v++) {
    const a = first[v], b = first[v + 1], start = k; for (let i = a; i < b; i++) {
      const c = list[i], f = c - c % 3, fx = F[f], fy = F[f + 1], fz = F[f + 2]; let x = 0, y = 0, z = 0;
      for (let j = a; j < b; j++) { const e = list[j], g = e - e % 3; if (F[g] * fx + F[g + 1] * fy + F[g + 2] * fz >= cos) { x += F[g] * W[e]; y += F[g + 1] * W[e]; z += F[g + 2] * W[e]; } }
      let l = Math.sqrt(x * x + y * y + z * z); if (l < 1e-9) { x = fx; y = fy; z = fz; l = Math.sqrt(x * x + y * y + z * z) || 1; if (!x && !y && !z) z = 1; }
      const p = Math.round(x / l * one), q = Math.round(y / l * one), r = Math.round(z / l * one), d = deep ? Math.round(deep[tri[c]] * one) : 0; let o = start; while (o < k && (N[o * 4] !== p || N[o * 4 + 1] !== q || N[o * 4 + 2] !== r || N[o * 4 + 3] !== d)) o++;
      if (o === k) { from[k] = tri[c]; N[k * 4] = p; N[k * 4 + 1] = q; N[k * 4 + 2] = r; N[k * 4 + 3] = d; k++; } out[c] = o;
    }
  }
  const P = new Float32Array(k * 3); for (let i = 0; i < k; i++) { const s = from[i] * 3; P[i * 3] = pos[s]; P[i * 3 + 1] = pos[s + 1]; P[i * 3 + 2] = pos[s + 2]; } return { pos: P, nor: N.slice(0, k * 4), tri: out };
}

/** How sharp an edge has to be to stay an edge, in degrees, for the parts of a map. */
export const CREASE = { land: 62, facets: 3, steps: 40, houses: 24, plain: 38, ground: 40, trees: 50 };
/** Every mesh of a part of the map with its directions. Called in the worker, so that the page stays free. */
export const soft = (m, crease = CREASE.plain, fine = false) => { if (m.nor) return m; const { deep, ...rest } = m; return { ...rest, ...soften(m, crease, fine) }; };
/** The coloured map without the single squares that are left over between water and what grows beside it. No printer could make them, and close up they look like teeth. A copy: the engine keeps its own. */
export function shore(paint, water) {
  const { data, W, H } = paint, out = data.slice(), own = paint.own?.slice(), D = [1, -1, W, -W]; for (let y = 1; y < H - 1; y++) for (let i = y * W + 1, end = i + W - 2; i < end; i++) { const v = data[i]; if (v === water) continue; for (let k = 0; k < 4; k++) if (data[i + D[k]] === water) { const q = data[i - D[k]]; if (q !== water && q !== v) { out[i] = q; if (own?.[i]) own[i] = own[i + D[k]] < 250 ? 255 : 128 + own[i] / 2; break; } } } return { ...paint, data: out, own };
}
/**
 * The map is made of small squares, so a straight road that runs a little aslant is a flight of long steps, and close up those show as waves. The length of the steps tells where the line really runs: from the middle of one step to the middle of the next.
 * Where paint() in scene.js knows how much of a square its part really has, nothing has to be guessed.
 * Gives every square its part and, in a second byte, the part that reaches into it (5 bits) and how far (3 bits, 7 is half of the square). Corners and everything that is not a step of one square stay as they are.
 */
export function edges({ data: D, W, H, own }, most = 24) {
  const part = new Float32Array(D.length), out = new Uint8Array(D.length * 2); for (let i = 0; i < D.length; i++) out[i * 2] = D[i];
  /** One end of a run of n borders between p and q: k is the first square after it, way leads back into the run. A step up or down of just one square tells that the line comes in half a square higher or lower there. */
  const end = (k, way, n, C, p, q) => {
    const u = D[k], v = D[k + C], up = u === q && v === q && D[k - C] === p; if (!up && !(u === p && v === p && D[k + 2 * C] === q)) return; const m = Math.min(n / 2, most), by = up ? q : p;
    for (let t = 0, i = k + way + (up ? 0 : C); t < m; t++, i += way) { const b = Math.min(t + 1, m), s = 0.5 * (b - t - (b * b - t * t) / (2 * m)); if (s > part[i]) { part[i] = s; out[i * 2 + 1] = by | Math.round(s * 14) << 5; } }
  };
  const along = (A, C, nA, nC) => {
    for (let c = 1; c < nC - 2; c++) for (let a = 1, i = c * C + A; a < nA - 1;) {
      const p = D[i], q = D[i + C]; if (p === q) { a++; i += A; continue; } let n = 1, j = i + A; while (a + n < nA - 1 && D[j] === p && D[j + C] === q) { n++; j += A; }
      end(i - A, A, n, C, p, q); end(j, -A, n, C, p, q); a += n; i = j;
    }
  };
  if (!own || own.includes(0)) { along(1, W, W, H); along(W, 1, H, W); } if (!own) return out;
  // the rest of a square belongs to the part that most of its neighbours have
  const beside = [1, -1, W, -W, W + 1, W - 1, 1 - W, -1 - W], many = new Uint8Array(32);
  for (let y = 1; y < H - 1; y++) for (let i = y * W + 1, e = i + W - 2; i < e; i++) {
    const o = own[i]; if (!o) continue; if (o > 245) { out[i * 2 + 1] = 0; continue; } const far = Math.min(7, Math.round((255 - o) / 255 * 14));
    let by = 0; many.fill(0); for (let k = 0; k < 8; k++) { const q = D[i + beside[k]]; if (q !== D[i] && (many[q] += k < 4 ? 2 : 1) > (by ? many[by] : 0)) by = q; } out[i * 2 + 1] = by ? by | far << 5 : 0;
  }
  return out;
}
