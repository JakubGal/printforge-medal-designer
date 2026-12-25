// Shares the blocks of a city among several helpers. Without helpers (old browsers) the engine does the work itself.
import { cityBin, prismMeshes } from './core/city.js';

export function makeCrew(getKernel) {
  let team = null, usable = typeof Worker === 'function';
  const size = Math.max(1, Math.min((navigator.deviceMemory || 8) <= 4 ? 3 : 6, (navigator.hardwareConcurrency || 4) - 2));
  const alone = async (ctx, jobs, one, signal) => { const K = await getKernel(); for (const j of jobs) { if (signal?.aborted) return; const prisms = cityBin(K, ctx, j.bin, j.free); one(j, { prisms, meshes: prismMeshes(K, prisms) }); await new Promise(r => setTimeout(r)); } };
  return async (ctx, jobs, one, signal) => {
    if (!usable || size < 2) return alone(ctx, jobs, one, signal);
    const todo = jobs.slice().sort((a, b) => b.bin.list.length - a.bin.list.length), left = [];
    try {
      team ||= Array.from({ length: size }, () => new Worker(new URL('./helper.js', import.meta.url), { type: 'module' }));
      await Promise.all(team.map(w => new Promise((ok, bad) => {
        let now = null; const next = () => { if (signal?.aborted) return ok(); now = todo.shift(); if (!now) return ok(); w.postMessage({ n: now.i, bin: now.bin, free: now.free }); };
        w.onmessage = ({ data: m }) => { if (m.error) left.push(now); else one(now, { prisms: m.prisms, meshes: m.meshes }); next(); }; w.onerror = e => { e.preventDefault?.(); if (now) todo.push(now); bad(new Error('helper')); };
        w.postMessage({ ctx }); next();
      })));
    } catch { usable = false; for (const w of team || []) w.terminate(); team = null; left.push(...todo.splice(0)); }
    if (left.length) await alone(ctx, left, one, signal);
  };
}
