// Where pieces hang in a room: only numbers, no window and no picture, so that it can be tried without a browser (test/placing.mjs).
// A piece is { o: { shape, size: [w, h], outer: [[x, y], ...], parts }, x, y, turn, stands, lies }. All lengths are mm on the wall: x to the right from the middle of the room, y up from the floor.
/** The rooms. home: the middle of the place where pieces hang, low: their lowest edge; free: what is left of the wall for arranging; sill: what stands below them and shall stay in the picture for the size (sofa, table), alone: the same for one small piece; mid: the middle of the first, wide view; stands: a single piece up to this height begins on the table.
    sofa: how wide the sofa below them is, for the word about the size; front: what stands in front of the wall as one sees it from the eye of the room, [x0, y0, x1, y1]: nothing hangs behind it by itself, only the tips of the branches may reach over a large piece.
    `top` is the desk once more, seen from a little above, for a piece that lies on it; bed: from where to where on the table it may lie (from the wall), holds: how large it may be.
    `own` is the photo of the visitor (ownwall.js), its numbers come from there. `hero` is the picture of the start page: only picture() uses it, wide and tall are its two cuts. */
export const WALLS = {
  living: { home: [20, 0], low: 1010, free: [-1080, 1010, 1180, 2320], sill: 825, mid: 1290, sofa: 2160, moods: ['day', 'evening'] },
  hallway: { home: [30, 0], low: 1000, free: [-1180, 1000, 1640, 2300], sill: 730, mid: 620, moods: ['day', 'evening'], front: [[-960, 800, -480, 1740], [410, 800, 765, 1335], [1030, 0, 1310, 1210], [-1190, 1030, -1090, 1130]] },
  runner: { home: [250, 0], low: 1000, free: [-950, 850, 1500, 2480], sill: 400, alone: 560, mid: 860, moods: ['day', 'evening'] },
  desk: { home: [40, 0], low: 1090, free: [-240, 1090, 800, 1930], sill: 700, mid: 960, moods: ['day', 'evening'], stands: 245 },
  top: { hidden: true, home: [0, 512], low: 760, free: [-240, 900, 640, 1500], mid: 700, moods: ['day', 'evening'], bed: [40, 590], at: 352, holds: 500 },
  own: {},
  hero: { hidden: true, home: [668, 1500], low: 1000, free: [200, 1000, 1150, 2100], sill: 700, mid: 1365, moods: ['day'], wide: { x: 140, y: 1365, wide: 2400 }, tall: { x: 668, y: 1335, wide: 1000, home: [668, 1402] } },
};
const keep = (v, a, b) => Math.max(a, Math.min(b, v));
export const LAID = -16;      // a little turned, as one puts something on a desk
/** How far a piece reaches around its middle, turned as it hangs: [x0, y0, x1, y1]. */
export const box = p => { const a = p.turn * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), X = p.o.outer.map(([x, y]) => x * c - y * s), Y = p.o.outer.map(([x, y]) => x * s + y * c); return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)]; };
/** Six-sided pieces of one size that hang the same way fit side to side. */
export const six = p => p.o.shape === 'hexagon' && !p.o.parts, twins = (a, b) => six(a) && six(b) && Math.abs(a.o.size[0] - b.o.size[0]) < 1.5 && Math.abs(((a.turn - b.turn) % 60 + 60) % 60) < 0.5;

/** Six-sided pieces side by side: the n cells around the middle that lie closest, rather wide than high. s: from corner to corner. */
export function comb(n, s, turn = 0) {
  const h = s * Math.sqrt(3) / 2, flat = Math.round(((turn % 60) + 60) % 60) !== 30, cells = []; for (let a = -9; a <= 9; a++) for (let b = -9; b <= 9; b++) cells.push(flat ? [a * s * 0.75, (b + (a & 1 ? 0.5 : 0)) * h] : [(a + (b & 1 ? 0.5 : 0)) * h, b * s * 0.75]);
  let best = null; for (const m of [[0, 0], flat ? [0, h / 2] : [h / 2, 0], flat ? [s * 0.375, h / 4] : [h / 4, s * 0.375], flat ? [s * 0.75, 0] : [0, s * 0.75], flat ? [s * 0.25, 0] : [0, s * 0.25]]) {
    const L = cells.map(([x, y]) => [x - m[0], y - m[1]]).sort((p, q) => Math.hypot(p[0] * 0.72, p[1]) - Math.hypot(q[0] * 0.72, q[1]) || q[1] - p[1] || p[0] - q[0]).slice(0, n), x0 = Math.min(...L.map(p => p[0])), x1 = Math.max(...L.map(p => p[0])), y0 = Math.min(...L.map(p => p[1])), y1 = Math.max(...L.map(p => p[1])), mx = (x0 + x1) / 2, my = (y0 + y1) / 2, cost = L.reduce((t, p) => t + Math.hypot(p[0] * 0.72, p[1]), 0) / n + Math.abs(L.reduce((t, p) => t + p[0] - mx, 0)) / n * 0.6 + Math.abs(L.reduce((t, p) => t + p[1] - my, 0)) / n * 0.35;
    if (!best || cost < best.cost - 0.01) best = { cost, L: L.map(p => [p[0] - mx, p[1] - my]) };
  } return best.L.sort((p, q) => q[1] - p[1] || p[0] - q[0]);
}
/** Whether two pieces are of one kind: the same shape in the same size, hung the same way. */
export const same = (p, q) => p.o.shape === q.o.shape && (p.o.parts?.length || 1) === (q.o.parts?.length || 1) && p.o.size.every((v, i) => Math.abs(v - q.o.size[i]) < 1.5) && ((p.turn || 0) - (q.turn || 0)) % 360 === 0;
/** Pieces of one kind form a block, and the blocks hang beside each other, the largest in the middle; in two or three rows when there are many. */
function kinds(list, free) {
  const groups = []; list.forEach((p, i) => { const g = groups.find(q => same(list[q[0]], p)); if (g) g.push(i); else groups.push([i]); }); const blocks = groups.map(g => ({ g, ...arrange(g.map(i => list[i]), 'auto', [free[0] * (groups.length > 1 ? 0.6 : 1), free[1]]) })).sort((a, b) => b.size[0] * b.size[1] - a.size[0] * a.size[1]), gap = Math.max(50, Math.min(90, Math.max(...blocks.map(b => b.size[0])) * 0.22)); let best = null;
  for (let n = 1; n <= Math.min(3, blocks.length); n++) {
    const rows = Array.from({ length: n }, () => ({ w: -gap, h: 0, L: [] })); for (const b of blocks) { const r = rows.reduce((m, q) => q.w < m.w ? q : m); r.L[r.L.length % 2 ? 'push' : 'unshift'](b); r.w += b.size[0] + gap; r.h = Math.max(r.h, b.size[1]); }
    const w = Math.max(...rows.map(r => r.w)), h = rows.reduce((t, r) => t + r.h, gap * (n - 1)), cost = Math.max(1, w / free[0], h / free[1]) * 6 + Math.abs(Math.log(w / h / (free[2] || 2.4))); if (!best || cost < best.cost) best = { cost, rows: rows.sort((a, b) => a.h - b.h), h };
  }
  const at = []; let y = best.h / 2; for (const r of best.rows) { let x = -r.w / 2; for (const b of r.L) { b.g.forEach((i, k) => { at[i] = [x + b.size[0] / 2 + b.at[k][0], y - r.h / 2 + b.at[k][1]]; }); x += b.size[0] + gap; } y -= r.h + gap; } return at;
}
/** Places for all pieces: { how, at: [[x, y], ...], size: [w, h] } around 0/0. how: 'auto', 'kinds', 'comb', 'row', 'grid'. free: how wide and how high the place for them is, and how much wider than high they look best together. */
export function arrange(list, how = 'auto', free = [2200, 1200]) {
  const n = list.length, B = list.map(box), W = B.map(b => b[2] - b[0]), H = B.map(b => b[3] - b[1]), alike = n > 1 && list.every(p => twins(p, list[0])), gap = Math.max(40, Math.min(90, Math.max(...W) * 0.22)); if (how === 'auto') how = alike && n > 2 ? 'comb' : list.some(p => !same(p, list[0])) ? 'kinds' : n <= 4 ? 'row' : 'grid'; if (how === 'comb' && !alike) how = 'kinds'; let at;
  if (how === 'comb') at = comb(n, list[0].o.size[0], list[0].turn); else if (how === 'kinds') at = kinds(list, free);
  else {
    const rows = []; if (how === 'row') { let r = [], w = 0; const per = Math.ceil(n / Math.max(1, Math.ceil((W.reduce((a, b) => a + b, 0) + gap * (n - 1)) / free[0]))); list.forEach((p, i) => { if (r.length && r.length >= per) { rows.push(r); r = []; w = 0; } r.push(i); w += W[i] + gap; }); rows.push(r); }
    else { const c = keep(Math.ceil(Math.sqrt(n * 1.7 * (H.reduce((a, b) => a + b, 0) / W.reduce((a, b) => a + b, 0)))), 1, Math.max(1, Math.floor((free[0] + gap) / (Math.max(...W) + gap)))); for (let i = 0; i < n; i += c) rows.push(list.map((_, j) => j).slice(i, i + c)); }
    const high = rows.map(r => Math.max(...r.map(i => H[i]))), cell = how === 'grid' ? Math.max(...W) + gap : 0; let y = (high.reduce((a, b) => a + b, 0) + gap * (rows.length - 1)) / 2; at = []; rows.forEach((r, k) => { y -= high[k] / 2; let x = -(cell ? cell * r.length - gap : r.reduce((t, i) => t + W[i], 0) + gap * (r.length - 1)) / 2; for (const i of r) { const w = cell ? cell - gap : W[i]; at[i] = [x + w / 2 - (B[i][0] + B[i][2]) / 2, y - (B[i][1] + B[i][3]) / 2]; x += w + gap; } y -= high[k] / 2 + gap; });
  }
  const X0 = Math.min(...at.map((p, i) => p[0] + B[i][0])), X1 = Math.max(...at.map((p, i) => p[0] + B[i][2])), Y0 = Math.min(...at.map((p, i) => p[1] + B[i][1])), Y1 = Math.max(...at.map((p, i) => p[1] + B[i][3])); return { how, at: at.map(p => [p[0] - (X0 + X1) / 2, p[1] - (Y0 + Y1) / 2]), size: [X1 - X0, Y1 - Y0] };
}
/** The outline of a piece on the wall, and how much wall is left between two of them: 0 when they touch or overlap. */
const ringOf = p => { const a = (p.turn || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return p.o.outer.map(([x, y]) => [p.x + x * c - y * s, p.y + x * s + y * c]); };
export function between(p, q) {
  const A = ringOf(p), B = ringOf(q), holds = (P, [x, y]) => P.reduce((on, a, i) => { const b = P[(i + 1) % P.length]; return a[1] > y !== b[1] > y && x < a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) ? !on : on; }, false), far = (P, [x, y]) => P.reduce((m, a, i) => { const b = P[(i + 1) % P.length], u = b[0] - a[0], v = b[1] - a[1], t = keep(((x - a[0]) * u + (y - a[1]) * v) / (u * u + v * v || 1), 0, 1); return Math.min(m, Math.hypot(a[0] + u * t - x, a[1] + v * t - y)); }, Infinity);
  if (A.some(a => holds(B, a)) || B.some(b => holds(A, b))) return 0; return Math.min(...A.map(a => far(B, a)), ...B.map(b => far(A, b)));
}
/** Whether a piece has no room at its place, because another one hangs there or has grown. Six-sided ones may touch along a side. */
export const occupied = (p, on) => on.some(q => !!p.stands !== !!q.stands || p.lies || q.lies ? false : p.stands ? Math.abs(p.x - q.x) < (p.o.size[0] + q.o.size[0]) / 2 + 4 : twins(p, q) ? Math.hypot(p.x - q.x, p.y - q.y) < p.o.size[0] * 0.85 : between(p, q) < 12);
/** Where a piece jumps to while it is dragged: { x, y, lines }. near: how close it must be, in mm. */
export function snap(p, x, y, others, near, room) {
  const twin = others.filter(q => twins(p, q)), h = p.o.size[0] * Math.sqrt(3) / 2; let best = null;
  for (const q of twin) for (let i = 0; i < 6; i++) { const a = (30 + 60 * i + q.turn) * Math.PI / 180, X = q.x + Math.cos(a) * h, Y = q.y + Math.sin(a) * h, d = Math.hypot(X - x, Y - y); if (d < near * 1.8 && (!best || d < best.d) && !others.some(o => Math.hypot(o.x - X, o.y - Y) < h * 0.8)) best = { x: X, y: Y, d, lines: [] }; } if (best) return best;
  const b = box(p), X = [], Y = [], add = (L, v, line, first = 0) => L.push({ v, line, first }); add(X, room.home[0], [room.home[0], null], 0.2); add(Y, room.home[1], null, 0.5);
  for (const q of others) {
    const c = box(q), far = Math.hypot(q.x - x, q.y - y); if (far > 1500) continue; add(X, q.x, [q.x, null], 0.1); add(Y, q.y, [null, q.y], 0.1); add(X, q.x + c[0] - b[0], [q.x + c[0], null], 0.3); add(X, q.x + c[2] - b[2], [q.x + c[2], null], 0.3); add(Y, q.y + c[1] - b[1], [null, q.y + c[1]], 0.3); add(Y, q.y + c[3] - b[3], [null, q.y + c[3]], 0.3);
    for (const r of others) if (r !== q) { const e = box(r), gx = q.x + c[0] - r.x - e[2], gy = q.y + c[1] - r.y - e[3]; if (gx > 5 && gx < 500) { add(X, q.x + c[2] + gx - b[0], null, 0.2); add(X, r.x + e[0] - gx - b[2], null, 0.2); } if (gy > 5 && gy < 500) { add(Y, q.y + c[3] + gy - b[1], null, 0.2); add(Y, r.y + e[1] - gy - b[3], null, 0.2); } }      // the same gap as between two others
  }
  const pick = (L, v) => L.map(k => ({ ...k, d: Math.abs(k.v - v) + k.first })).filter(k => k.d < near).sort((a, c) => a.d - c.d)[0], gx = pick(X, x), gy = pick(Y, y); return { x: gx ? gx.v : x, y: gy ? gy.v : y, lines: [gx?.line, gy?.line].filter(Boolean) };
}

/** Whether nothing stands in front of this part of the wall. w, h: half its size. */
export const clear = (room, x, y, w, h) => !(room.front || []).some(q => x - w < q[2] + 20 && x + w > q[0] - 20 && y - h < q[3] + 20 && y + h > q[1] - 20);
/** Good places for pieces in a room: { how, at: [{ x, y, turn, stands, lies }] }. how: as in arrange(), or 'stands': a single one on the table. tower: it never begins on its feet. room.most: how wide they may hang together when a picture cannot show the whole wall; that is a phone, and there they are seen larger when they hang closer to a square. */
export function plan(room, list, how = 'auto', tower = false) {
  const f = room.free, slim = room.most < f[2] - f[0]; if (room.bed) return { at: list.map(p => ({ x: 0, y: 0, z: room.at, stands: false, lies: true, turn: p.lies ? p.turn : LAID })) }; list = list.map(p => p.lies ? { ...p, turn: 0 } : p); if (room.stands && list.length === 1 && (how === 'stands' || how === 'auto' && !tower && list[0].o.size[1] <= room.stands)) return { at: [{ x: 0, y: room.home[1], turn: 0, stands: true, lies: false }] };
  let a, x, y; for (const like of slim ? [1.4, 2.4] : [2.4]) {
    a = arrange(list, how === 'auto' && list.length === 1 ? 'row' : how, [slim ? room.most : f[2] - f[0], f[3] - f[1], like]); const [w, h] = a.size.map(v => v / 2); x = w * 2 > f[2] - f[0] ? (f[0] + f[2]) / 2 : keep(room.home[0], f[0] + w, f[2] - w); y = Math.min(Math.max(room.home[1], room.low + h), Math.max(room.low, f[3] - h));
    if (clear(room, x, y, w, h)) break; let best = Infinity; const at = [x, y]; for (let v = at[1]; v <= f[3] - h; v += 20) for (let u = f[0] + w; u <= f[2] - w; u += 20) { const cost = Math.abs(u - at[0]) + (v - at[1]) * 1.2; if (cost < best && clear(room, u, v, w, h)) { best = cost; x = u; y = v; } } if (best < Infinity) break;
  }
  return { how: a.how, at: a.at.map((p, i) => ({ turn: list[i].turn || 0, lies: false, x: x + p[0], y: y + p[1], stands: false })) };
}
/** A free spot for one more piece beside those that hang (on): { x, y, turn }, or null when there is no room. */
export function beside(room, on, o) {
  const f = room.free, twin = on.find(q => twins(q, { o, turn: q.turn })), me = { o, turn: twin?.turn || 0 }, b = box(me), all = []; if (!on.length) return { ...plan(room, [{ o, turn: 0 }], 'row').at[0], turn: 0 };
  for (const q of on) { const c = box(q), gap = keep(Math.max(c[2] - c[0], b[2] - b[0]) * 0.18, 45, 90); if (twin && twins(q, me)) { const h = o.size[0] * Math.sqrt(3) / 2; for (let i = 0; i < 6; i++) { const a = (30 + 60 * i + q.turn) * Math.PI / 180; all.push([q.x + Math.cos(a) * h, q.y + Math.sin(a) * h]); } } else for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) all.push([dx ? q.x + dx * ((dx > 0 ? c[2] - b[0] : b[2] - c[0]) + gap) : q.x, dy ? q.y + dy * ((dy > 0 ? c[3] - b[1] : b[3] - c[1]) + gap) : q.y]); }
  const apart = (x, y, q) => { if (twins(q, me)) return Math.hypot(q.x - x, q.y - y) > o.size[0] * 0.85; const c = box(q); return x + b[0] > q.x + c[2] + 15 || x + b[2] < q.x + c[0] - 15 || y + b[1] > q.y + c[3] + 15 || y + b[3] < q.y + c[1] - 15; }, mx = on.reduce((t, q) => t + q.x, 0) / on.length, my = on.reduce((t, q) => t + q.y, 0) / on.length;
  const best = all.filter(([x, y]) => x + b[0] > f[0] - 60 && x + b[2] < f[2] + 60 && y + b[1] > f[1] - 60 && y + b[3] < f[3] + 60 && clear(room, x + (b[0] + b[2]) / 2, y + (b[1] + b[3]) / 2, (b[2] - b[0]) / 2, (b[3] - b[1]) / 2) && on.every(q => apart(x, y, q))).sort((p, q) => Math.hypot(p[0] - mx, (p[1] - my) * 1.3) - Math.hypot(q[0] - mx, (q[1] - my) * 1.3))[0]; return best ? { x: best[0], y: best[1], turn: me.turn } : null;
}
