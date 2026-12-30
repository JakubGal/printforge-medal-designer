// What goes to the printers, as closed solids that can be sliced and drawn: for the view "As printed".
import { DETAIL } from './design.js';
import { solids } from './print.js';
import { colourPlan } from './picture.js';
import { cutBack } from './back.js';
import { levels } from './slices.js';

/** Soft directions for the corners of a mesh, four small whole numbers for each: the direction, and which colour it has. */
export function skin({ pos, tri }, ink) {
  const n = new Float32Array(pos.length), out = new Int8Array(pos.length / 3 * 4); for (let i = 0; i < tri.length; i += 3) {
    const a = tri[i] * 3, b = tri[i + 1] * 3, c = tri[i + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    n[a] += x; n[a + 1] += y; n[a + 2] += z; n[b] += x; n[b + 1] += y; n[b + 2] += z; n[c] += x; n[c + 1] += y; n[c + 2] += z;
  }
  for (let i = 0, o = 0; i < n.length; i += 3, o += 4) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; out[o] = Math.round(n[i] / l * 127); out[o + 1] = Math.round(n[i + 1] / l * 127); out[o + 2] = Math.round(n[i + 2] / l * 127); out[o + 3] = ink; } return out;
}

/** The frame of a resin map, which an ordinary printer makes: closed meshes with their slot. */
const frameOf = (K, d, b, plan) => b.lay.style === 'none' ? [] : K.sync(() => b.frame.prisms.map(p => { const prism = (a, c) => K.section(p.rings).extrude(c - a).translate([0, 0, a]); return { slot: plan.at[p.role].slot, ...K.mesh(p.plate ? cutBack(K, { ...b.lay, back: d.back }, b.lv, prism(0, p.to), b.back) : prism(b.lv.rim, p.to)) }; }));

/** The solids of a design. K: the geometry library, d: the design, b: what the builder made of it. For what comes out see arrange(). */
export function pieces(K, d, b, on = () => {}) {
  const flat = l => l.flatMap(q => Array.isArray(q) ? q : [q]), signs = b.resin ? b.resin.parts.filter(p => p.sign !== undefined) : flat(b.names?.meshes || []), inner = b.lay.inner;
  if (!b.resin) { const { parts, plan } = solids(d, b, K, on), { nozzle, layer } = b.lay.D; return arrange({ sets: [{ parts, floor: 0 }], signs, inner, colours: plan.groups.map(g => g.color), nozzle, layer }); }
  // every glued part was printed on its own, so its first layer lies on the floor of its pocket; a sign is one print of two colours
  on('Preparing the coloured parts', 0.6); const plan = colourPlan(d, b), { nozzle, layer } = b.lay.F, frame = frameOf(K, d, b, plan), foot = {}, by = new Map([[0, frame]]); for (const p of b.resin.parts) if (p.sign !== undefined) foot[p.sign] = Math.min(foot[p.sign] ?? Infinity, p.floor);
  for (const p of b.resin.parts) { const floor = Math.round((p.sign !== undefined ? foot[p.sign] : p.floor) * 1000) / 1000; if (!by.has(floor)) by.set(floor, []); by.get(floor).push({ slot: plan.at[p.role].slot, pos: p.pos, tri: p.tri }); }
  return arrange({ sets: [...by].filter(q => q[1].length).map(([floor, parts]) => ({ floor, parts })), cast: b.resin.body, signs, inner, colours: plan.groups.map(g => g.color), resin: plan.colorOf('resin'), nozzle, layer });
}

/**
 * Copies everything around the middle of the piece and adds what slicing and drawing need. sets: [{floor, parts: [{pos, tri, slot}]}], what is printed in lines, each set on a plate of its
 * own height; cast: [{pos, tri, kind}], what comes out of the resin printer. Gives
 *   sets: [{parts, z, o}] for slicer() in slices.js, skins: [{pos, tri, nor}] the same solids to be drawn (nor: see skin), cast: [{pos, tri, nor, kind}],
 *   mid: which point of the map lies in the middle now, signs: the triangles of all names and inner: the outline of the map, where nobody paints and up to where,
 *   levels: the upper edges of all layers of the piece, layer: their height, step: the layers of what is printed in lines, colours, resin (its colour), size, top, nozzle
 */
export function arrange({ sets, cast = [], signs = [], inner = [], colours, resin = null, nozzle, layer }) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, top = 0; const list = sets.flatMap(s => s.parts); for (const { pos: p } of [...list, ...cast]) for (let i = 0; i < p.length; i += 3) { if (p[i] < x0) x0 = p[i]; if (p[i] > x1) x1 = p[i]; if (p[i + 1] < y0) y0 = p[i + 1]; if (p[i + 1] > y1) y1 = p[i + 1]; if (p[i + 2] > top) top = p[i + 2]; }
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, own = m => { const p = m.pos.slice(); for (let i = 0; i < p.length; i += 3) { p[i] -= mx; p[i + 1] -= my; } return { pos: p, tri: m.tri.slice() }; }, skins = [];
  const out = sets.map(({ parts, floor }) => { let high = 0; const mine = parts.slice().sort((p, q) => p.slot - q.slot).map(p => { const m = own(p); for (let i = 2; i < m.pos.length; i += 3) if (m.pos[i] > high) high = m.pos[i]; skins.push({ ...m, nor: skin(m, p.slot - 1) }); return { slot: p.slot, ...m }; }); return { parts: mine, z: levels(high, layer, { floor }), o: { nozzle, layer, floor } }; });
  const n = signs.reduce((s, m) => s + m.tri.length, 0), over = new Float32Array(n * 3); let o = 0; for (const { pos: p, tri } of signs) for (const i of tri) { over[o++] = p[i * 3] - mx; over[o++] = p[i * 3 + 1] - my; over[o++] = p[i * 3 + 2]; }
  return { mid: [mx, my], signs: over, inner: inner.map(([x, y]) => [x - mx, y - my]), sets: out, skins, cast: cast.map(c => { const m = own(c); return { kind: c.kind, ...m, nor: skin(m, 0) }; }), levels: levels(top, resin ? DETAIL.resin.layer : layer), colours, resin, size: [x1 - x0, y1 - y0], top, nozzle, step: layer, layer: resin ? DETAIL.resin.layer : layer };
}
