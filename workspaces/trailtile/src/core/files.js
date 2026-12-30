// Finished files for the printer. Used by the page and by the MCP server.
import { DETAIL, spoolOf } from './design.js';
import { painted, paintNote } from './handmade.js';
import { solids, to3mf, toStlZip, stand, volume } from './print.js';
import { busiest, tileOf } from './estimate.js';
import { tilesOf } from './tiles.js';
import { lying } from './printers.js';
import { speaker } from '../lang/words.js';

export const slug = s => (s || 'map').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40).replace(/-$/, '') || 'map';
/** The name of a file. tile: the id of the only tile that is in it. Several tiles together are a ZIP. */
export function fileName(d, what, tile) {
  const D = DETAIL[d.detail], list = tilesOf(d), one = list.length > 1 && list.find(t => t.id === tile), many = list.length > 1 && !one, base = [slug(d.title), one ? one.name.toLowerCase() : many ? `${list.length}-tiles` : '', `${d.size}mm`].filter(Boolean).join('-');
  if (what === 'stand') return `${slug(d.title)}-stand.3mf`; if (what === 'png') return `${base}.png`; if (D.resin) return `${base}-resin.zip`; return `${base}-${D.nozzle}${what === 'stl' ? '-stl.zip' : many ? '-3mf.zip' : '.3mf'}`;
}

/** Who made the real 3D models in the map and who measured its houses, one line each. */
export const modelCredits = (r, tx) => [...(r.credits?.length ? [tx('Real 3D models in this map, changed for the print:'), ...r.credits.map(c => '  ' + c)] : []), ...(r.measured?.credit ? [tx('Measured heights of the houses, changed for the print:'), '  ' + r.measured.credit] : [])];
const note = (d, r, plan, { tx, number }) => [d.title || tx('Map'), '', tx('One STL per colour. Load all of them together as ONE object with several parts, so they stay aligned.'), '', tx('Nozzle: {n} mm', { n: number(r.lay.D.nozzle) }), tx('Layer height: {n} mm', { n: number(r.lay.D.layer) }), tx('No supports are needed.'), '', tx('Colours:'), ...plan.groups.map(g => `  ${g.slot}  ${g.name}  ${g.color}  ${spoolOf(g.color)}`.trimEnd()), '', ...painted(d) ? [paintNote(d, tx), ''] : [],
  tx('Map by OpenMapTiles, data from OpenStreetMap (openstreetmap.org/copyright) and Overture Maps Foundation, heights from Mapterhorn (mapterhorn.com/attribution).'), ...modelCredits(r, tx), tx('If you sell the print, put this line on the packaging and on the product page.'), ''].join('\r\n');
/**
 * The same for every detail level: a resin map and a picture of several tiles come as one ZIP with all their files.
 * o.tile: the id of the only tile that is wanted; o.grams: an empty object that gets the grams of every filament, see weigh; o.put: gets the ZIP of several tiles in pieces, so that it never has to be in the memory as a whole, and nothing is returned.
 */
export async function makeFile(K, d, r, what, on = () => {}, words = speaker(null), o = {}) {
  if (what === 'stand') return printFile(K, d, r, what, on, words); if (r.tiles && !o.tile) return (await import('./tilekit.js')).tileKit(K, d, r, what, on, words, o.put, o.grams);
  const q = tileOf(d, r, o.tile), title = [d.title || words.tx('Map'), q.name].filter(Boolean).join(' '); return r.resin ? (await import('./kit.js')).resinKit(K, q.d, q.b, on, words, title) : printFile(K, q.d, q.b, what, on, words, title, o.grams);
}
/** Adds up what the parts of every filament weigh, {number of the filament: grams}: the skin is printed solid, what lies deeper only as infill. */
function weigh(parts, grams) {
  for (const { pos: p, tri: t, slot } of parts) {
    let area = 0; for (let i = 0; i < t.length; i += 3) { const [a, b, c] = [t[i] * 3, t[i + 1] * 3, t[i + 2] * 3], u = [0, 1, 2].map(k => p[b + k] - p[a + k]), v = [0, 1, 2].map(k => p[c + k] - p[a + k]); area += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2; }
    const all = Math.max(0, volume({ pos: p, tri: t })), solid = Math.min(all, area * 0.9); grams[slot] = (grams[slot] || 0) + (solid + (all - solid) * 0.1) * 0.00124;
  }
}
/** The closed solids of a print, {parts, plan}, with names in the language of the file. */
export function named(K, d, r, on, { tx, filament }) { const s = solids(d, r, K, on); return { parts: s.parts.map(p => ({ ...p, name: tx(p.name), filament: filament(p.filament) })), plan: { ...s.plan, groups: s.plan.groups.map(g => ({ ...g, name: filament(g.name) })) } }; }
/** what: '3mf' (all colours in one file), 'stl' (a zip with one STL per colour) or 'stand' (the feet). d: design, r: what the builder made of it, words: the language of the names in the file. */
export function printFile(K, d, r, what, on = () => {}, words = speaker(null), title = d.title || words.tx('Map'), grams = null) {
  const { tx } = words, { layer } = r.lay.D;
  if (what === 'stand') { const m = stand(K, d, r); return to3mf([{ ...m, name: tx('Stand'), color: '#2e3038', filament: '' }], { groups: [{ color: '#2e3038', name: tx('Any'), slot: 1 }] }, { title: tx('Stand'), layer }); }
  const { parts, plan } = named(K, d, r, on, words); if (grams) weigh(parts, grams);
  on('Writing the file', 1); return what === 'stl' ? toStlZip(parts, plan, note({ ...d, title }, r, plan, words), tx('READ ME')) : to3mf(parts, plan, { title, layer, ...lying(d.shape, d.size, busiest(d, r), d.detail), credits: [...r.credits || [], r.measured?.credit].filter(Boolean) });
}
