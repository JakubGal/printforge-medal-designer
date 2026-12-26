// Finished files for the printer. Used by the page and by the MCP server.
import { DETAIL } from './design.js';
import { solids, to3mf, toStlZip, stand } from './print.js';
import { speaker } from '../lang/words.js';

export const slug = s => (s || 'map').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40).replace(/-$/, '') || 'map';
export const fileName = (d, what) => DETAIL[d.detail].resin && (what === '3mf' || what === 'stl') ? `${slug(d.title)}-${d.size}mm-resin.zip` : ({ '3mf': `${slug(d.title)}-${d.size}mm-${DETAIL[d.detail].nozzle}.3mf`, stl: `${slug(d.title)}-${d.size}mm-${DETAIL[d.detail].nozzle}-stl.zip`, stand: `${slug(d.title)}-stand.3mf`, png: `${slug(d.title)}-${d.size}mm.png` })[what];

/** Who made the real 3D models in the map and who measured its houses, one line each. */
export const modelCredits = (r, tx) => [...(r.credits?.length ? [tx('Real 3D models in this map, changed for the print:'), ...r.credits.map(c => '  ' + c)] : []), ...(r.measured?.credit ? [tx('Measured heights of the houses, changed for the print:'), '  ' + r.measured.credit] : [])];
const note = (d, r, plan, { tx, number }) => [d.title || tx('Map'), '', tx('One STL per colour. Load all of them together as ONE object with several parts, so they stay aligned.'), '', tx('Nozzle: {n} mm', { n: number(r.lay.D.nozzle) }), tx('Layer height: {n} mm', { n: number(r.lay.D.layer) }), tx('No supports are needed.'), '', tx('Colours:'), ...plan.groups.map(g => `  ${g.slot}  ${g.name}  ${g.color}`), '',
  tx('Map by OpenMapTiles, data from OpenStreetMap (openstreetmap.org/copyright), heights from Mapterhorn (mapterhorn.com/attribution).'), ...modelCredits(r, tx), tx('If you sell the print, put this line on the packaging and on the product page.'), ''].join('\r\n');
/** The same for every detail level: a resin map comes as one ZIP with all its files. */
export const makeFile = async (K, d, r, what, on = () => {}, words = speaker(null)) => r.resin && what !== 'stand' ? (await import('./kit.js')).resinKit(K, d, r, on, words) : printFile(K, d, r, what, on, words);
/** what: '3mf' (all colours in one file), 'stl' (a zip with one STL per colour) or 'stand' (the feet). d: design, r: what the builder made of it, words: the language of the names in the file. */
export function printFile(K, d, r, what, on = () => {}, words = speaker(null)) {
  const { tx, filament } = words, { layer } = r.lay.D;
  if (what === 'stand') { const m = stand(K, d, r.lay, r.lv); return to3mf([{ ...m, name: tx('Stand'), color: '#2e3038', filament: '' }], { groups: [{ color: '#2e3038', name: tx('Any'), slot: 1 }] }, { title: tx('Stand'), layer }); }
  const s = solids(d, r, K, on), parts = s.parts.map(p => ({ ...p, name: tx(p.name), filament: filament(p.filament) })), plan = { ...s.plan, groups: s.plan.groups.map(g => ({ ...g, name: filament(g.name) })) };
  on('Writing the file', 1); return what === 'stl' ? toStlZip(parts, plan, note(d, r, plan, words), tx('READ ME')) : to3mf(parts, plan, { title: d.title || tx('Map'), layer, credits: [...r.credits || [], r.measured?.credit].filter(Boolean) });
}
