// Colours that somebody chose and that can hardly be told from what they touch: the route from the land, names from the ground, letters from the frame. For each one there is one way out.
import { DETAIL, FILAMENTS, colorsOf, contrast, inResin, lab, looks, onOne, oneColour, palette } from './design.js';

/** What the route runs over, by the names that people have for it. */
const PARTS = { water: ['water', 'stream'], wood: ['forest', 'forest2', 'green'], ground: ['ground', 'low', 'mid', 'high', 'peak', 'bare'], road: ['road'], roof: ['roof', 'flat'], house: ['wall'], resin: ['resin'] };
const ALIKE = 0.155, APART = 0.156, SEEN = 0.065, TINY = 0.004;      // OKLab: a line is lost, a line wins, two parts of the land are still told apart; and the share of the picture that nobody notices
const PLAIN = FILAMENTS.filter(f => !f[2]).map(f => f[1]), tone = h => { const [l, a, b] = lab(h); return { l, c: Math.hypot(a, b), h: Math.atan2(b, a) }; };
/** How far apart two tones are, 0 to 3.14: blue and turquoise are near, blue and red far, and only grey goes with grey. */
const turn = (p, q) => { const t = Math.abs(p.h - q.h); return p.c < 0.03 || q.c < 0.03 ? p.c < 0.03 && q.c < 0.03 ? 0 : 9 : Math.min(t, 2 * Math.PI - t); };
/** The closest filament of the same tone that is clearly paler or darker and passes the test, else the colour of the palette, else any: {color, how, cost}. up: how gladly the land takes a paler one, the less the better, 0 for lines and letters; own: the colour of the palette. */
function closest(now, own, passes, up = 0, have = PLAIN) {
  const n = tone(now), l = have.filter(h => h !== now && passes(h)).map(h => { const q = tone(h), by = q.l - n.l, far = turn(n, q), near = far < 0.45 && Math.abs(by) >= 0.07 && Math.abs(by) < 0.42 && (n.c < 0.03 || q.c > n.c * 0.6 || up && by > 0); return { color: h, how: !near ? 'other' : by > 0 ? 'paler' : 'darker', cost: near ? looks(h, now) * (by > 0 && up || 1) + far * 0.3 + (by > 0 ? 2 * Math.max(0, q.c - n.c) : 0) : 1 + looks(h, now) }; }).sort((a, b) => a.cost - b.cost)[0];
  return l?.how === 'other' && own !== now && passes(own) ? { ...l, color: own } : l;
}

/**
 * What can hardly be told apart in this design: [{what: 'route' | 'names' | 'label', on: a key of PARTS or 'frame', roles: the parts it is about, fix: {part, roles, color, how: 'paler' | 'darker' | 'other'} or undefined}].
 * used: {role: share of the picture} of the finished map. Only colours chosen by hand count: a palette is right as it is, and in a piece of one colour everything is meant to look the same.
 */
export function clashes(d, used) {
  const c = colorsOf(d); if (!used || oneColour(c)) return [];
  if (onOne(d)) { if (!used.label || contrast(c.label, c.frame) >= 2.6) return []; const q = closest(c.label, c.label, h => contrast(h, c.frame) >= 3.7, 0, d.only?.length > 1 ? d.only : PLAIN); return [{ what: 'label', on: 'frame', roles: ['label', 'names', 'frame'], fix: q && { part: 'label', roles: ['label'], color: q.color, how: q.how } }]; }      // a print in one colour, for somebody who paints: only its letters have to be read
  const own = palette(d.palette).colors, hand = r => r in d.colors, resin = !!DETAIL[d.detail].resin, cast = resin ? inResin(d) : [], have = d.only?.length > 1 ? d.only : PLAIN, out = [];
  if (used.route && !cast.includes('route')) {
    const all = Object.values(PARTS).flat().filter(r => r === 'resin' ? resin : used[r] > TINY && !cast.includes(r)), far = r => looks(c.route, c[r]), lost = all.filter(r => (hand('route') || hand(r)) && far(r) < ALIKE);
    if (lost.length) {
      const worst = Math.min(...lost.map(far)), first = lost.filter(r => far(r) < worst + 0.02).sort((a, b) => (used[b] || 1) - (used[a] || 1))[0], on = Object.keys(PARTS).find(k => PARTS[k].includes(first)), rest = all.filter(r => c[r] !== c[first]), ways = [];
      const line = closest(c.route, own.route, h => all.every(r => looks(h, c[r]) >= APART), 0, have); if (line) ways.push({ part: 'route', roles: ['route'], ...line, cost: line.cost + (hand('route') ? 0.3 : 0) });
      // One part of the land can move out of the way, water and woods rather to a paler colour and roofs to a darker one. The ground keeps its steps, and a line that is lost in several places has to change itself.
      if (lost.every(r => c[r] === c[first] && PARTS[on].includes(r)) && !['ground', 'resin'].includes(on)) { const q = closest(c[first], own[first], h => looks(h, c.route) >= APART && rest.every(r => looks(h, c[r]) >= Math.min(SEEN, looks(c[first], c[r]))), on === 'water' || on === 'wood' ? 0.5 : 1.5, have); if (q) ways.push({ part: on, roles: PARTS[on].filter(r => c[r] === c[first]), ...q, cost: q.cost + (hand(first) ? 0.3 : 0) }); }
      const { cost, ...fix } = ways.sort((a, b) => a.cost - b.cost)[0] || {}; out.push({ what: 'route', on, roles: ['route', ...PARTS[on]], fix: fix.color && fix });
    }
  }
  const change = (part, on, roles, passes) => { const q = closest(c[part], own[part], passes, 0, have); out.push({ what: part, on, roles: [part, ...roles], fix: q && { part, roles: [part], color: q.color, how: q.how } }); };
  if (used.label && hand('label') && contrast(c.label, c.frame) < 2.6) change('label', 'frame', ['frame'], h => contrast(h, c.frame) >= 3.7);
  // the engine helps such names with an outline or a sign, so the chosen colour is hardly seen; in a town all of them stand on the ground, in the mountains on whatever is there
  if (used.names && hand('names') && !resin) { const land = d.style === 'city' ? ['ground'] : ['low', 'mid', 'high', 'peak', 'bare', 'forest', 'forest2'], sum = l => l.reduce((n, r) => n + (used[r] || 0), 0), dim = h => sum(land.filter(r => contrast(h, c[r]) < 2.15)) / (sum(land) || 1); if (dim(c.names) > 0.5) change('names', 'ground', [...PARTS.ground, ...PARTS.wood], h => dim(h) < 0.35); }
  return out;
}
