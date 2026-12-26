// The largest pieces really lie on the plate of a Bambu Lab H2S beside the colour tower, and every size a person types stays inside the limits.  node test/sizes.mjs
import { check, end } from './check.mjs';
import { unzipSync, strFromU8 } from '../vendor/fflate.js';
import { blank, clean, pack, unpack, SHAPES, SMALLEST, LARGEST, sizesOf } from '../src/core/design.js';
import { PRINTERS, lie, lying, towerOf, widest, printers, printersFor, tooHigh, highOn, lower } from '../src/core/printers.js';
import { outline } from '../src/core/layout.js';
import { to3mf } from '../src/core/print.js';
import { fileName } from '../src/core/files.js';

const H2S = PRINTERS.at(-1), six = towerOf(6), shapes = Object.keys(SHAPES);
check('the biggest plate is that of the H2S', H2S[0] === 340 && H2S[1] === 320);
for (const s of shapes) {
  const most = widest(s, H2S, six), alone = widest(s, H2S, 0); check(`${s}: ${LARGEST[s]} mm fits beside a tower for six colours, and hardly more would`, most >= LARGEST[s] && most - LARGEST[s] <= 6, `${most} with the tower, ${alone} without`);
  const list = sizesOf(s).map(q => q.mm); check(`${s}: the sizes rise up to the largest one`, list.every((v, i) => !i || v > list[i - 1] * 1.05) && list.at(-1) === LARGEST[s] && sizesOf(s).at(-1).label === 'Largest', list.join(' '));
}
// where the print file puts a piece: its outline is turned and moved by what stands in the file, then measured against the plate and the tower
const wall = p => { const n = p.length, pos = new Float32Array(n * 6), tri = []; p.forEach(([x, y], i) => { pos.set([x, y, 0], i * 3); pos.set([x, y, 4], (n + i) * 3); }); for (let i = 1; i < n - 1; i++) tri.push(0, i + 1, i, n, n + i, n + i + 1); for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri.push(i, j, n + j, i, n + j, n + i); } return { name: 'Frame', slot: 1, filament: 'White', pos, tri: Uint32Array.from(tri) }; };
const clear = (P, x, y, t) => { let d = 1e9; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; for (let k = 0; k <= 60; k++) { const p = [a[0] + (b[0] - a[0]) * k / 60, a[1] + (b[1] - a[1]) * k / 60]; d = Math.min(d, Math.hypot(Math.max(x - p[0], 0, p[0] - x - t), Math.max(y - p[1], 0, p[1] - y - t))); } } return d; };
for (const [s, mm, most] of [...shapes.map(s => [s, LARGEST[s], 6]), ['hexagon', 300, 8], ['square', 240, 8], ['poster', 200, 4], ['hexagon', 200, 6], ['circle', 160, 10], ['hexagon', 340, 10]]) {
  const o = outline(clean({ ...blank(), shape: s, size: mm })), l = lying(s, mm, most), t = towerOf(most), xml = strFromU8(unzipSync(to3mf([wall(o.outer)], { groups: [{ name: 'White', color: '#ffffff', slot: 1 }] }, l))['3D/3dmodel.model']), m = /transform="([^"]+)"/.exec(xml)[1].split(' ').map(Number), v = [...xml.matchAll(/<vertex x="([^"]+)" y="([^"]+)" z="0"/g)].map(q => [+q[1], +q[2]]).map(([x, y]) => [x * m[0] + y * m[3] + m[9], x * m[1] + y * m[4] + m[10]]), X = v.map(p => p[0]), Y = v.map(p => p[1]), [W, H] = l.plate;
  const room = Math.min(Math.min(...X), Math.min(...Y), W - Math.max(...X), H - Math.max(...Y)), air = l.tower ? clear(v, l.tower[0] - t / 2, l.tower[1] - t / 2, t) : Infinity, fits = !!lie(s, mm, H2S, t);
  check(`${s} ${mm} mm, ${most} colours: lies on ${l.plate[2]}${l.turn ? `, turned by ${l.turn}\u00b0` : ''}`, room >= 0.9 && (fits ? air >= 1.9 : !l.tower), `${room.toFixed(1)} mm to the edge, ${l.tower ? `${air.toFixed(1)} mm to a tower of ${t.toFixed(0)} mm` : 'no room for the tower'}`);
}
const size = (shape, size) => clean({ ...blank(), shape, size }).size; check('a typed size stays, one beyond the limits becomes the limit', shapes.every(s => size(s, 137) === 137 && size(s, 999) === LARGEST[s] && size(s, 3) === SMALLEST && size(s, 'big') === 200));
check('a link with a square of 340 mm still opens', unpack(pack({ ...blank(), shape: 'square', size: 340 })).size === LARGEST.square); check('the size stands in the name of the file', fileName(clean({ ...blank(), title: 'Rysy', size: 340 }), '3mf') === 'rysy-340mm-0.4.3mf');
const say = [['hexagon', 120, 6], ['hexagon', 200, 6], ['square', 240, 5], ['poster', 246, 6], ['hexagon', 340, 10], ['circle', 170, 1]].map(a => printers(...a)); check('which printers a piece fits on, in one sentence', say.join('|') === 'Fits every common home printer.|Fits printers like the Creality Ender-3 or the Prusa MK4S, and bigger ones.|Fits printers like the Bambu Lab A2L and H2D or the Bambu Lab H2S, and bigger ones.|Fits the Bambu Lab H2S and bigger printers.|Fits the Bambu Lab H2S, but not with so many colours: their colour tower needs room beside the piece. Choose 324 mm or fewer colours.|Fits every common home printer.', say.join(' | '));
// a map of a few metres in the middle of a church rises higher than any printer reaches
const near = (detail, width, size = 340) => clean({ ...blank(), size, detail, area: { center: [21.25815, 48.72028], width } }), as = high => ({ height: high, high });
check('what is higher than the H2S or the resin printer reaches is noticed', tooHigh(near('standard', 10), as(340)) === 0 && tooHigh(near('fine', 10), as(340.2)) === 340.2 && tooHigh(near('resin', 10), as(250)) === 0 && tooHigh(near('resin', 10), as(251)) === 251 && tooHigh(near('standard', 10), null) === 0);
check('and what is higher than somebody\u2019s own printer reaches', highOn([340, 320]) === 340 && highOn([256, 256]) === 256 && highOn([250, 210]) === 210 && tooHigh(near('standard', 10), as(300), highOn([256, 256])) === 300 && tooHigh(near('standard', 10), as(200), highOn([256, 256])) === 0);
const lowered = lower(near('standard', 10), 608); check('more land around it makes it low enough', lowered.area.width === 20 && lowered.size === 340 && 608 * 10 / lowered.area.width < 340, `${lowered.area.width} m`);
check('and a sentence says so', printersFor(near('standard', 10), as(608)) === 'Too high for every printer: 61 cm. Show more land around it.' && /^Fits/.test(printersFor(near('standard', 10, 120), as(100))));
end();
