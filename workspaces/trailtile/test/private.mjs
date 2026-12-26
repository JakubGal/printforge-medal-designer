// What must not get out: a hidden start and finish, an address that a route was drawn from, the name that somebody gave to a house. No internet.  node test/private.mjs
import { check, end } from './check.mjs';
import { trimEnds, packRoute, unpackRoute, lineLength, clockAt, statsOf } from '../src/core/route.js';
import { blank, clean, pack, unpack } from '../src/core/design.js';
import { layout, forOthers } from '../src/core/layout.js';
import { distM } from '../src/core/geo.js';
import { choose } from '../src/core/stand.js';
import { tellPlaces } from '../src/core/near.js';

const DEG = 111195, HOME = [17.0987, 48.1512], WORK = [17.0231, 48.2011];
/** From p so many metres in a direction. */
const go = (p, m, deg) => [p[0] + m * Math.sin(deg * Math.PI / 180) / (DEG * Math.cos(p[1] * Math.PI / 180)), p[1] + m * Math.cos(deg * Math.PI / 180) / DEG], way = (p, ...legs) => { const out = [p]; for (const [m, deg] of legs) for (let k = 0, n = Math.max(1, Math.round(m / 9)); k < n; k++) out.push(go(out.at(-1), m / n, deg)); return out; };
/** The shortest distance between a point and these lines, also between their corners. */
const near = (lines, [lon, lat]) => { const c = Math.cos(lat * Math.PI / 180) * DEG, at = p => [(p[0] - lon) * c, (p[1] - lat) * DEG]; let d = Infinity; for (const l of lines) for (let i = 1; i < l.length; i++) { const [a, b] = at(l[i - 1]), [u, v] = at(l[i]), x = u - a, y = v - b, t = Math.max(0, Math.min(1, -(a * x + b * y) / (x * x + y * y || 1))); d = Math.min(d, Math.hypot(a + x * t, b + y * t)); } return d; };

// ------------------------------------------------------------------ the start and the finish
const out = way(HOME, [2600, 20], [900, 110], [2600, 200], [880, 290]), lap = way(go(HOME, 18, 90), [420, 0], [260, 90], [420, 180], [260, 270]), RUNS = {
  'there and back': [out],
  'with a pause at the gate': [way(HOME, [41, 0]), way(go(HOME, 44, 0), [6, 40]), way(go(HOME, 52, 5), [30, 60]), way(go(HOME, 80, 30), [2900, 30], [300, 120], [2900, 210]), way(go(HOME, 39, 100), [36, 280])],
  'laps around the block': [Array.from({ length: 7 }, () => lap).flat()],
  'from home to work': [way(HOME, [3000, 340], [4000, 300]).concat([WORK])],
  'on two days from the same door': [out, way(go(HOME, 6, 200), [2200, 250], [500, 340], [2200, 70], [480, 160])],
};
for (const [name, lines] of Object.entries(RUNS)) {
  const doors = [lines[0][0], lines.at(-1).at(-1)], bad = [], left = [];
  for (const m of [50, 200, 500, 1500, 5000]) {
    const l = trimEnds(lines, m), gap = Math.min(...doors.map(p => near(l, p))); if (gap < m) bad.push(`${m} m: only ${gap.toFixed(1)} m away`);
    const lost = lines.flat().find(p => doors.every(q => distM(p, q) > m * 1.53) && near(l, p) > 0.5); if (lost) bad.push(`${m} m: a point ${Math.round(distM(lost, doors[0]))} m away is missing`); if (l.some(q => q.length < 2)) bad.push('a line without a length'); left.push(`${m} m leaves ${(l.reduce((s, q) => s + lineLength(q), 0) / 1000).toFixed(1)} km`);
  }
  check(`${name}: nothing is shown near the doors, and nothing else is missing`, !bad.length, bad.join('; ') || left.join(', '));
}
const ends = trimEnds(RUNS['laps around the block'].concat([out]), 200).flatMap(l => [l[0], l.at(-1)]).map(p => distM(p, HOME)), far = Math.max(...ends) - Math.min(...ends); check('the ends of the line do not lie on a circle around the door', ends.length >= 6 && far > 20, `${Math.round(Math.min(...ends))} to ${Math.round(Math.max(...ends))} m away`);
check('without that setting the line stays as it is', trimEnds([out], 0)[0] === out && trimEnds([], 500).length === 0);

// ------------------------------------------------------------------ a link for others
const same = (a, b) => distM(a.center, b.center) < 3 && Math.abs(a.width / b.width - 1) < 0.002 && a.route.length === b.route.length;
for (const [name, lines] of Object.entries(RUNS)) {
  const d = clean({ ...blank(), title: 'Run', trim: 200, route: packRoute(lines, { km: 6.98, climb: 120, seconds: 2400, date: '2026-07-04' }), names: { ...blank().names, like: ['Hlavn\u00e1 5', 'Dev\u00edn', '48.15120, 17.09870'] } }), full = unpackRoute(d.route), e = unpack(pack(forOthers(d))), l = unpackRoute(e.route), doors = [full[0][0], full.at(-1).at(-1)];
  check(`a link, ${name}: the hidden parts are not in it`, e.trim === 0 && l.length > 0 && doors.every(p => near(l, p) > 199) && !d.route.lines.some(s => e.route.lines.includes(s)), `${Math.round(Math.min(...doors.map(p => near(l, p))))} m away`);
  check(`a link, ${name}: it opens the same map`, same(layout(d), layout(e)) && e.route.km === 6.98 && e.route.date === '2026-07-04'); check(`a link, ${name}: no address either`, e.names.like.join() === 'Dev\u00edn');
}
const plain = clean({ ...blank(), route: packRoute([out]), names: { ...blank().names, like: ['Hlavn\u00e1 5'] } }); check('when nothing is hidden, a link carries all of it', forOthers(plain) === plain);
const short = clean({ ...blank(), trim: 1500, route: packRoute([lap], { km: 1.4 }) }), L = layout(short), s = unpack(pack(forOthers(short))); check('a run that is hidden as a whole leaves the map where it was', !L.lines.length && distM(L.center, HOME) < 1500 && L.width < 5000, `${Math.round(distM(L.center, HOME))} m away, ${Math.round(L.width)} m wide`); check('... also in a link, which has no line at all', s.route === null && same(L, layout(s)));

// ------------------------------------------------------------------ the day of a run
const day = (ms, lon) => clockAt(ms, lon).slice(0, 10); check('a run on another side of the world has the date of that place', day(Date.UTC(2026, 6, 4, 23, 30), 139.7) === '2026-07-05' && day(Date.UTC(2026, 6, 5, 3, 30), -118.2) === '2026-07-04' && statsOf([[[139.7, 35.6, 10, Date.UTC(2026, 6, 4, 23, 30)], [139.71, 35.6, 10, Date.UTC(2026, 6, 4, 23, 40)]]]).date === '2026-07-05');
const zone = process.env.TZ; process.env.TZ = 'Europe/Bratislava'; if (new Date(Date.UTC(2026, 6, 4)).getTimezoneOffset() === -120) check('a run after midnight at home has the date of that day', clockAt(Date.UTC(2026, 6, 4, 22, 30), 17.1) === '2026-07-05T00:30' && clockAt(Date.UTC(2026, 0, 4, 22, 30), 17.1) === '2026-01-04T23:30'); if (zone === undefined) delete process.env.TZ; else process.env.TZ = zone;

// ------------------------------------------------------------------ the name of a house
const box = [[-3, -3], [3, -3], [3, 3], [-3, 3]], lay = { innerW: 100, box: [-50, -50, 50, 50], placement: { toMm: () => [0, 0] } }, church = { id: 'w1', at: HOME, x: 0, y: 0, ring: [box], name: 'Kostol sv. Martina', kind: 'church', fame: 0.5, h: 20, size: 30 }, d = clean({ ...blank(), marks: [{ id: 'w1', at: HOME, name: 'Where we married' }] });
const [up] = choose(d, lay, [church]), [told] = tellPlaces({ near: false, places: [church], all: [up], stands: [] }).list; check('the page knows the public name of a marked building beside the own one', told.name === 'Where we married' && told.known === church.name);
const [house] = choose(d, lay, [{ ...church, name: '' }]); check('... and that a house has none', tellPlaces({ near: false, places: [], all: [house], stands: [] }).list[0].known === '');
end();
