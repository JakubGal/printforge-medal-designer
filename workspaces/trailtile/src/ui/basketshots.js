// Pictures of the pieces in the basket: one of the whole map for its card, one straight from the front, cut out along its edge, and what a room needs to hang it on its wall.
import { LOOK, rateOf, keepPictures } from './basket.js';
import { bake } from './bake.js';
import { colorsOf, filaments, ROLE_IDS } from '../core/design.js';
import { designOf, keyFor, factsOf } from '../core/basket.js';

const CARD = [1440, 1080], FRONT = 1000;
const pack = (c, type) => new Promise((ok, bad) => c.toBlob(b => b ? ok(b) : bad(new Error('picture')), type, 0.9));
/** The whole map as on the table, and the piece from the front, cut out along its edge. The picture is kept, so its shadows may take a moment longer: with half as many lights they showed steps on the wall. */
const card = async v => pack(await v.shoot(...CARD, { n: v.few ? v.lent ? 16 : 32 : 64 }), 'image/jpeg'), front = async v => pack(await v.front(FRONT), 'image/webp');
const lasting = v => bake(v, { px: v.few ? 768 : 1024 }).catch(e => { console.error(e); return null; });
/** All pictures of what stands in the viewer. A lent model is drawn before the first wait; for the map on the screen the page stays free in the meantime. */
async function shoot(v) {
  if (!v.lent) await v.setting; const { apart } = v, [x0, y0, x1, y1] = v.lay.full, lay = v.lay; if (apart) { v.lift = null; v.spread(0); }
  try { const [big, flat, baked] = await Promise.all([card(v), front(v), lasting(v)]); return { at: Date.now(), look: LOOK, big, front: flat, size: [x1 - x0, y1 - y0], baked }; } finally { if (apart && v.lay === lay) v.spread(apart); }
}
/** Takes the pictures of the map that is open. */
export const snap = app => shoot(app.viewer);

/** Builds the map of a piece that is not on the screen, takes its pictures and works out its price. All of that is kept together (pictures() in basket.js). on(text, part): how far it is. */
export async function redraw(app, p, on) {
  const d = designOf(p), v = app.viewer, m = await app.engine.ask('other', { design: d, paintSize: 1500 }, on), plan = filaments(colorsOf(d), m.used, d.maxColors || 99), was = [v.colors, v.facets];
  v.setColors(Object.fromEntries(ROLE_IDS.map(r => [r, plan.colorOf(r)]))); v.facets = ['facets', 'steps'].includes(d.style); let shot; try { shot = v.lend(m.parts, () => shoot(v)); } finally { v.facets = was[1]; if (was[0]) v.setColors(was[0]); }
  const { prices } = app.state, { hand } = m.parts.paint || {}; if (d.paint.kind && hand) prices.counted(d, hand); const e = prices.whole(d, m.estimate), facts = factsOf({ ...e, hand: e.paint?.hours, colours: plan.groups.map(g => g.color), rate: rateOf(d) }); await keepPictures(keyFor(p), { ...await shot, facts });
}
