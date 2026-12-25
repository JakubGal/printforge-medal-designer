// Builds single groups of city blocks for the engine, side by side with other helpers.
import { kernel } from './core/kernel.js';
import { cityBin, prismMeshes } from './core/city.js';

const readAsset = async path => { const r = await fetch(new URL('../' + path, import.meta.url)); if (!r.ok) throw new Error('A file of this site is missing: ' + path); return new Uint8Array(await r.arrayBuffer()); };
let K = null, ctx = null;
onmessage = async ({ data: m }) => {
  if (m.ctx) ctx = m.ctx; if (!m.bin) return;
  try { K ||= await kernel(readAsset); const prisms = cityBin(K, ctx, m.bin, m.free), meshes = prismMeshes(K, prisms); postMessage({ n: m.n, prisms, meshes }, meshes.flatMap(q => [q.pos.buffer, q.tri.buffer])); }
  catch (e) { postMessage({ n: m.n, error: String(e?.message || e) }); }
};
