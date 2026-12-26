// Where pieces hang in a room (src/ui/placing.js): honeycombs without a gap, blocks by kind, nothing on top of another piece or behind a vase, and what a dragged piece snaps to.  node test/placing.mjs
import { check, end } from './check.mjs';
import { arrange, beside, between, box, clear, occupied, plan, snap, twins, WALLS } from '../src/ui/placing.js';

const ring = (n, r, turn = 0) => Array.from({ length: n }, (_, i) => { const a = (turn + 360 / n * i) * Math.PI / 180; return [Math.cos(a) * r, Math.sin(a) * r]; });
const hexagon = s => ({ shape: 'hexagon', size: [s, s * Math.sqrt(3) / 2], outer: ring(6, s / 2) }), circle = s => ({ shape: 'circle', size: [s, s], outer: ring(48, s / 2) }), sheet = (w, h) => ({ shape: 'rect', size: [w, h], outer: [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]] });
const flower = s => ({ ...hexagon(s), parts: Array(7) }), many = (...kinds) => kinds.flatMap(([o, n]) => Array.from({ length: n }, () => ({ o, turn: 0 }))), hung = (list, at) => list.map((p, i) => ({ ...p, ...at[i] })), pairs = L => L.flatMap((p, i) => L.slice(i + 1).map(q => [p, q])), near = (a, b, e = 0.01) => Math.abs(a - b) < e;
const rooms = Object.entries(WALLS).filter(([k, r]) => r.free && !r.bed && k !== 'hero');

for (const [n, turn] of [[3, 0], [7, 0], [9, 0], [9, 30], [15, 0]]) {
  const list = many([hexagon(200), n]).map(p => ({ ...p, turn })), a = arrange(list), L = hung(list, a.at.map(([x, y]) => ({ x, y }))), h = 200 * Math.sqrt(3) / 2, gaps = pairs(L).map(([p, q]) => Math.hypot(p.x - q.x, p.y - q.y));
  check(`${n} hexagons${turn ? ' on their corners' : ''} form a honeycomb`, a.how === 'comb' && gaps.every(d => d > h - 0.01) && L.every(p => L.some(q => q !== p && near(Math.hypot(p.x - q.x, p.y - q.y), h))), `${Math.round(a.size[0])} × ${Math.round(a.size[1])} mm`);
}
const sets = { 'one hexagon of 200 mm': many([hexagon(200), 1]), 'one of 340 mm': many([hexagon(340), 1]), 'a poster of 500 × 700 mm': many([sheet(500, 700), 1]), 'seven tiles in one picture': many([flower(850), 1]), 'three circles': many([circle(180), 3]), 'five pieces of three kinds': many([hexagon(200), 3], [sheet(250, 340), 1], [circle(160), 1]), 'fifteen pieces of four kinds': many([hexagon(200), 8], [sheet(250, 340), 3], [circle(180), 3], [flower(520), 1]) };
for (const [name, r] of rooms) {
  const bad = []; for (const [what, list] of Object.entries(sets)) for (const how of ['auto', 'row', 'grid']) {
    const L = hung(list, plan(r, list, how, true).at), B = L.map(p => { const b = box(p); return [b[0] + p.x, b[1] + p.y, b[2] + p.x, b[3] + p.y]; }), f = [0, 1, 2, 3].map(i => Math[i < 2 ? 'min' : 'max'](...B.map(b => b[i]))), fits = f[2] - f[0] <= r.free[2] - r.free[0] && f[3] - f[1] <= r.free[3] - r.free[1];
    if (pairs(L).some(([p, q]) => !twins(p, q) && between(p, q) < 39)) bad.push(`${what}, ${how}: too close`); if (fits && (f[0] < r.free[0] - 1 || f[2] > r.free[2] + 1 || f[1] < r.free[1] - 1 || f[3] > r.free[3] + 1)) bad.push(`${what}, ${how}: over the edge`);
    if (r.front && list.length === 1 && !clear(r, L[0].x, L[0].y, ...list[0].o.size.map(v => v / 2))) bad.push(`${what}, ${how}: behind something`);
  } check(`${name}: nothing overlaps, hangs over the edge or behind something`, !bad.length, bad.slice(0, 3).join('; '));
}
{ const r = WALLS.living, list = many([hexagon(200), 4], [sheet(250, 340), 2]), a = plan(r, list), L = hung(list, a.at), mid = k => L.slice(...k).reduce((t, p) => t + p.x, 0) / (k[1] - k[0]); check('pieces of one kind hang together', a.how === 'kinds' && Math.abs(mid([0, 4]) - mid([4, 6])) > 250); }
{ const r = WALLS.living, L = [{ o: hexagon(200), ...plan(r, many([hexagon(200), 1])).at[0] }]; for (let i = 0; i < 8; i++) { const o = hexagon(200), at = beside(r, L, o); L.push({ o, ...at }); } check('one hexagon after the other finds its side', L.every(p => Number.isFinite(p.x)) && pairs(L).every(([p, q]) => !occupied(p, [q])) && L.every(p => L.some(q => q !== p && near(Math.hypot(p.x - q.x, p.y - q.y), 200 * Math.sqrt(3) / 2)))); }
{ const r = WALLS.living, L = [{ o: hexagon(200), ...plan(r, many([hexagon(200), 1])).at[0] }], o = sheet(250, 340), at = beside(r, L, o), gap = between(L[0], { o, ...at }); check('something else hangs beside it with a gap', gap >= 44 && gap <= 95, `${Math.round(gap)} mm`); check('where another piece hangs there is no room', occupied({ o, turn: 0, x: L[0].x + 60, y: L[0].y }, L) && !occupied({ o, ...at }, L)); }
{ const r = WALLS.desk, o = sheet(700, 800), L = [{ o, ...plan(r, many([o, 1])).at[0] }]; check('a full wall says so', beside(r, L, sheet(500, 700)) === null); }
{ const o = hexagon(200), h = 200 * Math.sqrt(3) / 2, q = { o, x: 0, y: 1500, turn: 0 }, p = { o, x: 400, y: 1500, turn: 0 }, s = snap(p, 0, 1500 + h + 11, [q], 9, WALLS.living); check('a hexagon near another one jumps to its side', near(s.x, 0) && near(s.y, 1500 + h)); }
{ const o = sheet(200, 200), on = [{ o, x: 0, y: 1500, turn: 0 }, { o, x: 260, y: 1500, turn: 0 }], s = snap({ o, turn: 0 }, 524, 1505, on, 9, WALLS.living); check('a third one gets the same gap and height as the two others', near(s.x, 520) && near(s.y, 1500), `${s.x}, ${s.y}`); }
{ const [p] = plan(WALLS.desk, many([hexagon(160), 1])).at, [q] = plan(WALLS.desk, many([hexagon(160), 1]), 'auto', true).at; check('a small piece begins on its stand on the desk, a model with towers does not', p.stands && !q.stands); }
{ const [p] = plan(WALLS.top, many([hexagon(160), 1])).at; check('on the desk from above it lies', p.lies && p.z > 0); }
{ const list = [{ o: hexagon(340), turn: 0 }, { o: hexagon(250), turn: 0 }, { o: sheet(200, 280), turn: 0 }], wide = most => { const L = hung(list, plan({ ...WALLS.desk, most }, list).at), B = L.map(p => box(p).map((v, i) => v + (i & 1 ? p.y : p.x))); return { w: Math.max(...B.map(b => b[2])) - Math.min(...B.map(b => b[0])), apart: pairs(L).every(([p, q]) => between(p, q) > 39) }; }, all = wide(), phone = wide(816); check('where a phone shows less of the wall, they hang in one more row', all.w > 816 && phone.w <= 816 && phone.apart, `${Math.round(all.w)} and ${Math.round(phone.w)} mm`); }
end();
