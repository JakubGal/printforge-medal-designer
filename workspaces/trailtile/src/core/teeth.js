// Calm outlines. Buttresses: the map draws them as teeth of the outline, and a roof over such an outline gets a little gable on every one of them. Here the teeth come off, so that the roof is a plain one again, and stand beside the wall as what they are.
import { ringArea, simplify } from './geo.js';

const RAD = Math.PI / 180, far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), way = (a, b) => { const l = far(a, b) || 1e-9; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }, turn = (u, v) => u[0] * v[1] - u[1] * v[0], along = (u, v) => u[0] * v[0] + u[1] * v[1];
const straight = (u, v) => along(u, v) > 0.94;
/** Where the line through a in the direction u meets the one through b in the direction v, or null. */
const meet = (a, u, b, v) => { const d = turn(u, v); if (Math.abs(d) < 0.15) return null; const t = turn([b[0] - a[0], b[1] - a[1]], v) / d; return [a[0] + u[0] * t, a[1] + u[1] * t]; };

/** An outline with only the corners that count: what moves a wall by less than t goes, and so do short steps between walls that run on in the same way. Null when nothing is left. */
export function plain(r, t) {
  if (r.length > 4) { const most = k => { let d = -1, j = 0; r.forEach((p, i) => { const q = far(p, r[k]); if (q > d) { d = q; j = i; } }); return j; }, a = most(0), b = most(a), i = Math.min(a, b), j = Math.max(a, b); r = [...simplify(r.slice(i, j + 1), t).slice(0, -1), ...simplify([...r.slice(j), ...r.slice(0, i + 1)], t).slice(0, -1)]; } else r = r.slice();
  for (let k = 0, left = 4 * r.length; k < r.length && r.length > 3 && left-- > 0;) {
    const n = r.length, p = r[(k + n - 1) % n], q = r[k], s = r[(k + 1) % n], v = r[(k + 2) % n], a = far(p, q), b = far(q, s), c = far(s, v), dot = ((q[0] - p[0]) * (s[0] - q[0]) + (q[1] - p[1]) * (s[1] - q[1])) / (a * b || 1);
    if (b < 1e-4 || dot < -0.98 || dot > 0 && Math.abs((q[0] - p[0]) * (s[1] - p[1]) - (q[1] - p[1]) * (s[0] - p[0])) < 0.35 * t * far(p, s)) { r.splice(k, 1); k = Math.max(0, k - 2); continue; }
    // a short wall: the corners at its ends become one, where the walls beside it meet or in its middle
    if (b < 1.9 * t) {
      const ux = (q[0] - p[0]) / a, uy = (q[1] - p[1]) / a, vx = (v[0] - s[0]) / c, vy = (v[1] - s[1]) / c, det = ux * vy - uy * vx; let x = [(q[0] + s[0]) / 2, (q[1] + s[1]) / 2]; if (Math.abs(det) > 0.5) { const m = ((s[0] - q[0]) * vy - (s[1] - q[1]) * vx) / det, y = [q[0] + ux * m, q[1] + uy * m]; if (far(y, x) < 2.5 * t) x = y; }
      r[k] = x; r.splice((k + 1) % n, 1); k = Math.max(0, Math.min(k, r.length - 1) - 2); continue;
    }
    k++;
  }
  return r.length > 2 && Math.abs(ringArea(r)) > 1e-4 ? r : null;
}

/** An outline (counter-clockwise) without its teeth: { ring, teeth: [[a, b, c, d]] }, a and d at the wall, b and c outside. wide, deep: the biggest tooth, in the units of the ring. */
export function untooth(ring, wide, deep) {
  let r = ring.slice(); const teeth = [], least = wide * 0.08;
  for (let round = 0; round < 3; round++) {
    let found = false;
    for (let i = 0; i < r.length && r.length > 6; i++) {
      const n = r.length, at = k => r[(i + k + n) % n], [p, a, b, c, d, q] = [-1, 0, 1, 2, 3, 4].map(at), pa = way(p, a), ab = way(a, b), bc = way(b, c), cd = way(c, d), dq = way(d, q), front = far(b, c); if (front > wide || front < least || turn(ab, bc) < 0.5 || turn(bc, cd) < 0.5 || along(ab, cd) > -0.8) continue;
      const la = far(a, b), ld = far(c, d), ra = turn(pa, ab) < -0.3 && la < deep, rd = turn(cd, dq) < -0.3 && ld < deep; let put = null, tooth = null;
      if (ra && rd) {      // between two pieces of wall, or on a corner of the house
        if (along(pa, dq) > 0.97) put = [a, d]; else { const x = meet(a, pa, d, dq); put = x && far(x, a) < wide * 1.6 && far(x, d) < wide * 1.6 ? [x] : [a, d]; } tooth = put.length < 2 ? [a, b, c, d, put[0]] : [a, b, c, d];
      } else if (rd && straight(pa, ab)) { const x = meet(d, dq, a, pa); if (x && far(x, a) < wide * 1.4 && far(x, d) < wide * 1.4) { put = [x]; tooth = [x, b, c, d]; } }      // flush with the wall before it, or with the one behind it
      else if (ra && straight(cd, dq)) { const x = meet(a, pa, d, dq); if (x && far(x, d) < wide * 1.4 && far(x, a) < wide * 1.4) { put = [x]; tooth = [a, b, c, x]; } }
      else if (rd && la > ld * 1.6) { const x = meet(d, dq, b, ab); if (x && far(x, d) < wide * 1.4) { put = [a, x]; tooth = [x, b, c, d]; } }
      else if (ra && ld > la * 1.6) { const x = meet(a, pa, c, cd); if (x && far(x, a) < wide * 1.4) { put = [x, d]; tooth = [a, b, c, x]; } }
      if (!put || (tooth[0] && Math.max(la < deep ? la : 0, ld < deep ? ld : 0) < least)) continue; const next = r.slice(); for (let k = 0; k < 4; k++) next[(i + k) % n] = null; next[i % n] = put[0]; if (put[1]) next[(i + 1) % n] = put[1]; r = next.filter(Boolean); teeth.push({ ring: tooth, out: along(ab, cd) < 0 ? way([(a[0] + d[0]) / 2, (a[1] + d[1]) / 2], [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2]) : ab, deep: Math.min(la, ld) }); found = true; i = Math.max(-1, i - 2);
    }
    if (!found) break;
  }
  // corners that lie on a straight wall now
  for (let i = 0; i < r.length && r.length > 4; i++) { const n = r.length, a = r[(i + n - 1) % n], b = r[i], c = r[(i + 1) % n], l = far(a, c); if (Math.abs(turn(way(a, c), [b[0] - a[0], b[1] - a[1]])) < wide * 0.06 && along([b[0] - a[0], b[1] - a[1]], way(a, c)) > 0 && far(a, b) < l && far(b, c) < l) { r.splice(i, 1); i = Math.max(-1, i - 2); } }
  return { ring: r, teeth };
}

/**
 * A church, a castle or a hall with buttresses becomes the house without them and one record for each buttress (fin: true, of: the house), lower than the eaves and with a top that slopes away from the wall. Others come back as they are.
 * s: mm per metre; roofOf(b) and high(b, shape) say what roof it gets when the map does not know.
 */
export function finned(b, s, roofOf, high) {
  const stone = /church|castle/.test(b.kind), n = b.rings[0].length; if (n < 10 || b.fin || b.min > 0 || b.ruin || !(stone || b.kind === 'hall' || b.kind === 'other') || b.area < 60 * s * s) return [b];
  const { ring: r, teeth } = untooth(b.rings[0], (stone ? 2.8 : 1.8) * s, (stone ? 4.6 : 2) * s), ring = plain(r, 0.45 * s) || r; if (teeth.length < (stone ? 2 : 5) || ring.length < 3 || ringArea(ring) < 0.6 * ringArea(b.rings[0])) return [b];
  const core = { ...b, rings: [ring, ...b.rings.slice(1)], area: b.area - ringArea(b.rings[0]) + ringArea(ring), finned: true }, shape = b.roof?.shape || roofOf(core), up = b.roof?.h > 0 ? b.roof.h : high(core, shape), eaves = b.h - (shape === 'flat' ? 0 : up); core.roof = { ...b.roof, shape, h: up }; if (eaves < 3) return [b];
  return [core, ...teeth.map((t, i) => {
    // a little of it stands in the wall
    const [ox, oy] = t.out.map(v => -0.45 * s * v), [a, x, c, d] = t.ring, foot = t.ring.length > 4 ? [a, x, c, d, t.ring[4]] : [[a[0] + ox, a[1] + oy], a, x, c, d, [d[0] + ox, d[1] + oy]], l = t.deep / s, h = +Math.max(2, eaves * 0.94 - 0.4).toFixed(2);
    return { ...b, id: `${b.id}/${i}`, of: b.of ?? b.id, part: true, fin: true, rings: [foot], area: Math.abs(ringArea(foot)), h, min: 0, levels: 0, name: '', roof: { shape: 'skillion', h: +Math.min(h * 0.35, 0.5 + l * 1.3).toFixed(2), dir: Math.atan2(t.out[1], t.out[0]) / RAD, along: null } };
  }).filter(f => f.area > 0.15 * s * s)];
}
