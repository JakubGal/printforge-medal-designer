// Whole resin maps: the map itself, the coloured parts that are glued in, and the files for both printers.  node test/resin.mjs [mountains | town | bare | single]
import { check, end } from './check.mjs';
import { kernel } from '../src/core/kernel.js';
import { platform } from '../src/core/platform-node.js';
import { Builder } from '../src/core/builder.js';
import { blank, clean, unpack, RESIN_PRINTERS } from '../src/core/design.js';
import { makeFile, fileName } from '../src/core/files.js';
import { mapPieces, shellsOf } from '../src/core/kit.js';
import { estimate } from '../src/core/estimate.js';
import { speaker } from '../src/lang/words.js';
import { EXAMPLES } from '../src/ui/examples.js';
import { unzipSync, strFromU8 } from '../vendor/fflate.js';
import { CONFIG } from '../config.js';

const only = process.argv[2], K = await kernel(platform.readAsset), example = id => unpack(EXAMPLES.find(e => e.id === id).design);
/** Every edge is used once in each direction, and the volume is positive. */
function closed({ pos, tri }) {
  const n = pos.length / 3, m = new Map(); let v = 0; for (let i = 0; i < tri.length; i += 3) { const [a, b, c] = [tri[i], tri[i + 1], tri[i + 2]]; for (const [p, q] of [[a, b], [b, c], [c, a]]) { const k = p < q ? p * n + q : q * n + p; m.set(k, (m.get(k) || 0) + (p < q ? 1 : -1)); }
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = [a, b, c].flatMap(t => [pos[t * 3], pos[t * 3 + 1], pos[t * 3 + 2]]); v += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx); }
  let open = 0; for (const x of m.values()) if (x) open++; return { open, ml: v / 6000 };
}
/** The solids of a mesh whose boxes touch a rectangle, one by one. */
function near(m, [x0, y0, x1, y1], S = m.S ||= shellsOf(m)) {
  const want = new Set(); for (let k = 0; k < S.n; k++) if (S.box[k * 4] < x1 && S.box[k * 4 + 2] > x0 && S.box[k * 4 + 1] < y1 && S.box[k * 4 + 3] > y0) want.add(k); if (!want.size) return [];
  const by = new Map(); for (let i = 0; i < m.tri.length; i += 3) { const k = S.of[m.tri[i]]; if (want.has(k)) { if (!by.has(k)) by.set(k, []); by.get(k).push(m.tri[i], m.tri[i + 1], m.tri[i + 2]); } }
  return [...by.values()].map(t => { const at = new Map(), p = []; const q = t.map(v => { let w = at.get(v); if (w === undefined) { at.set(v, w = p.length / 3); p.push(m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]); } return w; }); return K.solid(Float32Array.from(p), Uint32Array.from(q)); });
}

const SETS = {
  mountains: { ...example('tatry'), detail: 'resin', size: 120 },
  town: clean({ ...example('praha'), detail: 'resin', size: 120, area: { center: [14.4195, 50.0868], width: 900 }, resin: { ...blank().resin, printer: 'mars' } }),
  single: { ...blank(), style: 'city', shape: 'square', size: 150, detail: 'resin', title: 'Košice', area: { center: [21.2583, 48.7203], width: 130 }, marks: [{ id: 'w22895889', at: [21.25815, 48.72028], name: 'Dóm svätej Alžbety' }, { id: 'w25720529', at: [21.25814, 48.72066], big: 1.2, color: false }, { id: 'w48941806', at: [21.25901, 48.72054], name: 'Hlavná 37' }] },
  bare: { ...example('snowdon'), detail: 'resin', size: 100, frame: { ...example('snowdon').frame, style: 'none' }, back: 'nail', message: 'For Dad\n2026', resin: { ...blank().resin, gap: 0.2 } },
};
for (const [name, q] of Object.entries(SETS)) {
  if (only && only !== name) continue; const d = clean(q), t = performance.now(), b = await new Builder({ K, ...platform, paintSize: 900 }).build(d), R = b.resin, gap = d.resin.gap, took = ((performance.now() - t) / 1000).toFixed(1);
  const body = R.body.map(m => ({ kind: m.kind, ...closed(m) })), open = body.filter(m => m.open || !(m.ml > 0)); check(`${name}: the map is made of closed solids`, body.length > 0 && !open.length, `${body.map(m => `${m.kind} ${m.ml.toFixed(1)} ml`).join(', ')}, built in ${took} s`);
  const parts = R.parts.filter(p => closed(p).open || !(closed(p).ml > 0)); check(`${name}: so is every coloured part`, R.parts.length > 0 && !parts.length, `${R.parts.length} parts`); const main = name === 'single' ? 'mark' : 'route'; check(`${name}: the ${main} is one of them`, R.parts.some(p => p.role === main));
  const low = Math.min(...R.body.map(m => { let z = Infinity; for (let i = 2; i < m.pos.length; i += 3) z = Math.min(z, m.pos[i]); return z; })); check(`${name}: it stands flat on the plate`, Math.abs(low - R.from) < 0.02, `${low.toFixed(3)} mm, ${R.from}`);

  // the room of `gap` around every part is empty from its floor up to the sky, so it drops in and comes out again
  K.sync(() => {
    let worst = 0, who = ''; for (const p of R.parts) { if (!p.rings) continue; const [x0, y0, x1, y1] = p.box, room = K.section(p.rings).offset(gap - 0.03, 'Round', 2, 24).extrude(80).translate([0, 0, p.floor + 0.02]); for (const m of R.body) for (const s of near(m, [x0 - gap, y0 - gap, x1 + gap, y1 + gap])) { const v = room.intersect(s).volume(); if (v > worst) { worst = v; who = `${p.role} ${p.n} in ${m.kind}`; } } }
    check(`${name}: nothing stands in the room around a part`, worst < 0.02, `${worst.toFixed(4)} mm³ ${who}`);
    // a marked house has eaves that are wider than its pocket: on its way down it must not touch the houses beside it either
    const tall = R.parts.filter(p => p.role === 'mark'); if (!tall.length) return; let rub = 0; for (const p of tall) { const m = K.solid(p.pos, p.tri), [x0, y0, x1, y1] = p.box; for (const up of [0.02, 4, 10]) for (const o of R.body) for (const s of near(o, [x0 - 1, y0 - 1, x1 + 1, y1 + 1])) rub = Math.max(rub, m.translate([0, 0, up]).intersect(s).volume()); }
    check(`${name}: marked buildings slide down past their neighbours`, rub < 0.02, `${tall.length} buildings, ${rub.toFixed(4)} mm³`);
  });

  // cut for the printer: closed pieces that fit its plate and make up the whole map
  const P = mapPieces(K, d, b), plate = RESIN_PRINTERS[d.resin.printer].plate, vol = P.list.map(closed), whole = body.reduce((s, m) => s + m.ml, 0), sum = vol.reduce((s, m) => s + m.ml, 0);
  check(`${name}: ${P.list.length} pieces fit the plate`, P.list.every(p => p.size[0] <= plate[0] && p.size[1] <= plate[1]), P.list.map(p => p.size.map(v => v.toFixed(0)).join(' x ')).join(', ')); check(`${name}: the pieces are closed and complete`, vol.every(v => !v.open) && Math.abs(sum / whole - 1) < 0.02, `${sum.toFixed(1)} of ${whole.toFixed(1)} ml`);
  if (name === 'town') check('town: real houses with windows', R.real && R.houses > 300 && R.windows > 5000, `${R.houses} houses, ${R.windows} windows, ${R.trees} trees`);

  // the ZIP
  for (const [lang, voice] of [['English', speaker(null)], ['Slovak', speaker(await import('../src/lang/sk.js'))]]) {
    if (lang === 'Slovak' && name !== 'bare') continue; const files = unzipSync(await makeFile(K, d, b, '3mf', () => {}, voice)), names = Object.keys(files), stl = names.filter(n => n.endsWith('.stl')), note = strFromU8(files[names.find(n => n.endsWith('.txt'))]);
    check(`${name}: the ZIP is complete (${lang})`, fileName(d, '3mf').endsWith('-resin.zip') && stl.length === P.list.length + 1 && names.filter(n => n.endsWith('.3mf')).length >= (name === 'bare' ? 2 : 3) && names.some(n => n.endsWith('.svg')) && !/undefined|NaN|\{\w+\}|\n\s*\r?\n\s*\r?\n/.test(note), names.map(n => n.split('/').pop()).join(', '));
  }
  const e = estimate(d, b, CONFIG, 'resin'); check(`${name}: estimate`, e.price >= CONFIG.price.resin.atLeast && e.hours > 0.5 && e.hours < 60 && Math.abs(e.ml - whole) < whole * 0.1, `${e.hours.toFixed(1)} h, ${e.ml.toFixed(0)} ml, ${CONFIG.currency}${e.price}`);
}
end();
