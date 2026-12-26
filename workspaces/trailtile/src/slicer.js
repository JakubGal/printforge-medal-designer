// Cuts a print into lines off the main thread, for the view "As printed". Several of these work side by side: src/ui/printed.js hands out
// ranges of layers, and in the end one of them gets all lines ready for the graphics card.
import { kernel } from './core/kernel.js';
import { slicer } from './core/slices.js';
import { pack } from './core/strands.js';

const readAsset = async path => { const r = await fetch(new URL('../' + path, import.meta.url)); if (!r.ok) throw new Error('A file of this site is missing: ' + path); return new Uint8Array(await r.arrayBuffer()); };
let sets = [];
onmessage = async ({ data: m }) => {
  try {
    if (m.sets) { sets = m.sets; await kernel(readAsset); postMessage({ ready: true }); }
    else if (m.pack) { sets = []; const packed = pack(m.pack, m.levels); postMessage({ packed }, [packed.data.buffer]); }
    else { const s = sets[m.set]; s.cut ||= slicer(await kernel(readAsset), s.parts, s.z, s.o); const lines = s.cut(m.from, m.to); postMessage({ lines }, Object.values(lines).map(a => a.buffer)); }
  } catch (e) { console.error(e); postMessage({ error: e.message || 'Something went wrong.' }); }
};
