// Coordinates. "World" is normalised Web Mercator (0..1, y down), the grid all map tiles use.
// The model is an affine map of it, so map data, elevations and the route always line up.

const EARTH = 40075016.686;
const RAD = Math.PI / 180;

export const lonToX = lon => (lon + 180) / 360;
export const latToY = lat => {
  const s = Math.sin(Math.max(-85.05, Math.min(85.05, lat)) * RAD);
  return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
};
export const xToLon = x => x * 360 - 180;
/** The same longitude between -180° and 180°. */
export const lonIn = lon => Math.abs(lon) > 180 ? lon - 360 * Math.round(lon / 360) : lon;
/** The same lines, but one across 180° goes on with 181°, so that no step in it is a way around the world. */
export const onward = lines => { let was = null; return lines.map(l => l.map(p => { const lon = was === null ? lonIn(p[0]) : p[0] - 360 * Math.round((p[0] - was) / 360); was = lon; return lon === p[0] ? p : [lon, ...p.slice(1)]; })); };
export const yToLat = y => Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) / RAD;

/** Metres between two [lon, lat] points. */
export function distM(a, b) {
  const dLat = (b[1] - a[1]) * RAD, dLon = (b[0] - a[0]) * RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.sin(dLon / 2) ** 2;
  return 12742000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Metres covered by one world unit at a latitude. */
export const metresPerWorld = lat => EARTH * Math.cos(lat * RAD);

/** Places the map on the model: centre, scale (mm per metre) and a turn in degrees (clockwise map rotation). */
export class Placement {
  constructor(center, mmPerM, turn = 0, origin = [0, 0]) {
    this.center = center; this.mmPerM = mmPerM; this.turn = turn; [this.ox, this.oy] = origin;
    this.wx = lonToX(center[0]); this.wy = latToY(center[1]);
    this.k = metresPerWorld(center[1]) * mmPerM;             // mm per world unit
    this.c = Math.cos(-turn * RAD); this.s = Math.sin(-turn * RAD);
  }
  worldToMm(wx, wy) {
    const x = (wx - this.wx) * this.k, y = -(wy - this.wy) * this.k;
    return [x * this.c - y * this.s + this.ox, x * this.s + y * this.c + this.oy];
  }
  mmToWorld(x, y) {
    x -= this.ox; y -= this.oy;
    const u = x * this.c + y * this.s, v = -x * this.s + y * this.c;
    return [this.wx + u / this.k, this.wy - v / this.k];
  }
  /** A place beyond 180° is just as near as one before it. */
  toMm(lon, lat) { const x = lonToX(lon); return this.worldToMm(x - Math.round(x - this.wx), latToY(lat)); }
  toLonLat(x, y) { const w = this.mmToWorld(x, y); return [lonIn(xToLon(w[0])), yToLat(w[1])]; }
  /** The same box as {south, west, north, east}. Across 180° one of the two sides lies beyond it. */
  world(box) { const [a, b, c, d] = this.worldBox(...box); return { south: yToLat(d), west: xToLon(a), north: yToLat(b), east: xToLon(c) }; }
  /** World bounding box of a box in mm (all four corners, because the map may be turned). */
  worldBox(x0, y0, x1, y1) {
    const p = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(q => this.mmToWorld(...q));
    return [Math.min(...p.map(q => q[0])), Math.min(...p.map(q => q[1])), Math.max(...p.map(q => q[0])), Math.max(...p.map(q => q[1]))];
  }
}

/** The outer hull of points. */
export const hull = pts => { const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = l => { const h = []; for (const q of l) { while (h.length > 1 && (h.at(-1)[0] - h.at(-2)[0]) * (q[1] - h.at(-2)[1]) - (h.at(-1)[1] - h.at(-2)[1]) * (q[0] - h.at(-2)[0]) <= 0) h.pop(); h.push(q); } h.pop(); return h; }; return [...half(p), ...half(p.reverse())]; };
/** Douglas-Peucker on [x, y, ...] points, in the points' own units. */
export function simplify(pts, tol) {
  const n = pts.length;
  if (n < 3) return pts.slice();
  const keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1;
  const stack = [[0, n - 1]], t2 = tol * tol;
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = pts[a], dx = pts[b][0] - ax, dy = pts[b][1] - ay, l2 = dx * dx + dy * dy;
    let best = -1, bi = -1;
    for (let i = a + 1; i < b; i++) {
      const px = pts[i][0] - ax, py = pts[i][1] - ay;
      const u = l2 ? Math.max(0, Math.min(1, (px * dx + py * dy) / l2)) : 0;
      const ex = px - u * dx, ey = py - u * dy, d = ex * ex + ey * ey;
      if (d > best) { best = d; bi = i; }
    }
    if (best > t2) { keep[bi] = 1; stack.push([a, bi], [bi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

export const ringArea = r => {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1];
  return a / 2;
};

/** The highest points of some meshes, one for every square of the map: what a camera has to leave room for. */
export function peaks(meshes, [x0, y0, x1, y1], low, n = 14) {
  const top = new Map(), kx = n / (x1 - x0), ky = n / (y1 - y0); for (const { pos } of meshes) for (let i = 2; i < pos.length; i += 3) if (pos[i] > low) { const k = Math.floor((pos[i - 2] - x0) * kx) + 99 * Math.floor((pos[i - 1] - y0) * ky), t = top.get(k); if (!t || t[2] < pos[i]) top.set(k, [pos[i - 2], pos[i - 1], pos[i]]); }
  return [...top.values()];
}
/** Google encoded polyline, 5 decimals (about 1 m). */
export function encodeLine(pts) {
  let out = '', la = 0, lo = 0;
  const put = v => { v = v < 0 ? ~(v << 1) : v << 1; while (v >= 32) { out += String.fromCharCode((32 | (v & 31)) + 63); v >>= 5; } out += String.fromCharCode(v + 63); };
  for (const [lon, lat] of pts) { const a = Math.round(lat * 1e5), o = Math.round(lon * 1e5); put(a - la); put(o - lo); la = a; lo = o; }
  return out;
}
export function decodeLine(s, unit = 1e5) {
  const out = []; let i = 0, la = 0, lo = 0;
  const get = () => { let r = 0, sh = 0, b; do { b = s.charCodeAt(i++) - 63; r |= (b & 31) << sh; sh += 5; } while (b >= 32 && i < s.length); return r & 1 ? ~(r >> 1) : r >> 1; };
  while (i < s.length) { la += get(); lo += get(); out.push([lo / unit, la / unit]); }
  return out;
}
