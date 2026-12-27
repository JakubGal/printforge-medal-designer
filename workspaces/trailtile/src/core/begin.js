// The beginning of a map: what recorded runs become, and which names would suit the frame. Used by the page and by the MCP server.
import { packRoute, profile, statsOf, lineLength, fmtTime, fmtDate, dates } from './route.js';
import { distM } from './geo.js';

const DULL = /^\d*\s*((doc|early|morning|lunch|afternoon|evening|night|trail|long|easy|tempo|recovery|outdoor|run|running|jog|jogging|walk|walking|hike|hiking|activity|workout|track|route|untitled|unnamed|course|my|new|export(ed)?|google|garmin|strava|coros|suunto|polar|zepp|wahoo|fitbit|huawei|samsung|health|runkeeper|runtastic|komoot|beh|behanie|běh|ran(n[ýáé]|ní)|(do|po)poludňajš(í|ia|ie)|(do|od)polední|obedn[ýáé]|večern[ýáéí]|nočn[ýáé]|noční|dlh[ýáé]|môj|moj[ae]|nov[ýáé]|po|v|teréne|prechádzka|chôdza|turistika|túra|výlet|aktivita|tréning|trasa|trať|záznam)\s*)+\d*$/iu;
const bare = s => s.normalize('NFD').replace(/\p{M}/gu, ''), PLAIN = new RegExp(bare(DULL.source), 'iu');      // the same without accents, as they get lost in file names
// the day, with or without the time, as apps and people write it into a name: 2026-05-17 9.41am, 20260517T094112Z, 5/17/26 9:41 am, 17. 5. 2026
const DAY = /(?<!\d)(?:(?:19|20)\d{12}|(?:(?:19|20)\d\d[-.]?(?:0\d|1[0-2])[-.]?[0-3]\d|\d{1,2}[./] ?\d{1,2}[./] ?(?:20)?\d\d)(?:[T\s-]+\d{1,2}[-.:h]?\d\d(?:[-.:]?\d\d)?(?:\.\d+)?Z?(?:\s*[ap]m)?)?)(?!\d)/gi, MOMENT = /(?:19|20)\d\d[-.]?(?:0\d|1[0-2])[-.]?[0-3]\d[T\s-]*[0-2]?\d[-.:h]?[0-5]\d/i;
/** A name that is worth printing, or '' ("Morning Run", "Ranný beh", "20240517_081402.gpx"). The day is left out, because the frame has it anyway. */
export const nice = n => {
  const file = /\.(gpx|fit|tcx|kml|geojson|json)$/i.test(n || ''); n = (n || '').replace(/\.(gpx|fit|tcx|kml|geojson|json)$/i, '').replace(/[_]+/g, ' '); if (file) n = n.replace(/\s*(\(\d{1,2}\)|[-\u2013] ?(copy|k[oó]pia|kopie))$/i, ''); if (file && MOMENT.test(n)) return '';      // named by an app, which may put the name of the runner there too
  n = n.replace(DAY, ' ').replace(/\s+/g, ' ').replace(/^[\s,.-]+|[\s,-]+$/g, '').replace(/\s+(trail )?(running|run|hiking|walking)$/i, '').replace(/\s+(Beh|Běh|Turistika|Chôdza)$/, '').trim(); return !n || DULL.test(n.replace(/-/g, ' ')) || PLAIN.test(bare(n.replace(/-/g, ' '))) || /^[\d\s:.-]+$/.test(n) || n.length > 48 ? '' : n;
};

// the number of a stage, as people write it: Day 2, 2. deň, Etappe 3, Stage 1 of 5
const PART = 'day|stage|part|leg|section|etapa|de[nň]|[cč]as[tť]|tag|etappe|teil|dzie[nń]|odcinek|nap|szakasz|jour|[eé]tape|giorno|tappa|d[ií]a', STAGE = new RegExp(`(?<!\\p{L})(?:(?:${PART})[\\s.:#č-]*\\d+|\\d+\\s*[.:-]?\\s*(?:${PART}))(?!\\p{L}|\\d)(?:\\s*(?:/|of|z|zo|ze|von)\\s*\\d+)?`, 'giu'), trim = s => s.replace(/\s+/g, ' ').replace(/^[\s,.:;|\u2013\u2014/(#-]+|[\s,.:;|\u2013\u2014/(#-]+$/g, '');
/** What several recordings that make one way are called: "Magistr\u00e1la, day 1" and "Magistr\u00e1la, day 2" are "Magistr\u00e1la", "Stage 1" and "Stage 2" have no name. Names without numbers of stages leave the first one. */
function together(names) {
  const l = names.filter(Boolean); if (l.length < 2) return l[0] || ''; const cut = l.map(n => trim(n.replace(STAGE, ' \u2013 '))), core = cut.map(n => trim(n.replace(/\d+$/, ''))); if (core.every(n => n === core[0])) return core[0];
  if (cut.every((n, i) => n === trim(l[i]))) return l[0]; const first = cut.map(n => n.split(/\s*[:;|\u2013\u2014]\s*|\s-\s/)[0]); return first.every(n => n === first[0]) ? first[0] : '';
}

const long = lines => lines.reduce((s, l) => s + lineLength(l), 0);
const even = (lines, n) => { const l = lines.flat(), d = [0], out = []; for (let i = 1; i < l.length; i++) d.push(d[i - 1] + distM(l[i - 1], l[i])); for (let k = 0, j = 0; k < n; k++) { const t = d.at(-1) * k / (n - 1); while (j < l.length - 2 && d[j + 1] < t) j++; out.push(l[j]); } return out; };
/** The same race in another year: about as long, and along the same paths. */
export function sameRoute(a, b) {
  const x = long(a), y = long(b); if (Math.abs(x - y) > 0.12 * Math.max(x, y)) return false; const q = even(b, 400), off = even(a, 40).map(p => Math.min(...q.map(r => distM(p, r)))).sort((m, n) => m - n); return off[Math.floor(off.length * 0.8)] < Math.max(150, x * 0.006);
}

/**
 * One map out of one or more recorded runs ([{name, file, lines}]): {route, title, runs}.
 * The same race run again becomes one line with every year in `runs`; different runs, such as the days of a hike, are joined to one long route, from the first day to the last. comma: see fmtDate.
 */
export function fromRuns(runs, comma = false) {
  const start = r => r.lines[0]?.find(p => p[3])?.[3] ?? 0, all = runs.map(r => ({ ...r, ...statsOf(r.lines) })).sort((a, b) => start(a) - start(b)), names = all.map(r => nice(r.name) || nice(r.file)), title = names.find(Boolean) || '', last = all.at(-1);
  const pack = (lines, r) => packRoute(lines, { km: r.km, climb: r.climb, seconds: r.seconds, ...dates(r.date, r.until), ele: profile(lines) });
  if (all.length > 1 && all.slice(0, -1).every(r => sameRoute(r.lines, last.lines))) {
    const year = r => (r.date || '').slice(0, 4), once = new Set(all.map(year)).size === all.length; return { route: pack(last.lines, last), title, runs: all.map(r => [once ? year(r) : fmtDate(r.date, comma, r.until), r.seconds ? fmtTime(r.seconds) : '']) };
  }
  const lines = all.flatMap(r => r.lines), sum = k => all.every(r => r[k] != null) ? all.reduce((s, r) => s + r[k], 0) : null; return { route: pack(lines, { km: Math.round(sum('km') * 100) / 100, climb: sum('climb'), seconds: sum('seconds'), date: all[0].date, until: all.map(r => r.until || r.date || '').sort().at(-1) }), title: together(names), runs: [] };
}

/** Names that would suit the frame, the best first. list: what the map contains (from the builder); own: a name the run already has. */
export function titleIdeas(d, list, own = '') {
  const out = [], add = n => { if (n && !out.some(q => q.toLowerCase() === n.toLowerCase())) out.push(n); }, room = d.size * { hexagon: 0.085, circle: 0.2, square: 0.16, poster: 0.16 }[d.shape] * (d.detail === 'fine' ? 1.9 : 1);
  // a long name may take two lines
  const short = n => { const w = n.split(' '); return n.length <= room || (d.shape !== 'circle' && w.some((_, i) => i && Math.max(w.slice(0, i).join(' ').length, w.slice(i).join(' ').length) <= room)); }, fits = short(own);
  const ok = list.filter(c => short(c.name) && !c.own), near = (...k) => ok.filter(c => c.near && k.includes(c.kind)); if (fits) add(own);
  // what the run passed: its highest peak, a lake, a town, the best known of them first (Zermatt before a nameless hill above it); then what else is known around
  if (d.route) {
    const top = near('peak').sort((a, b) => (b.ele || 0) - (a.ele || 0))[0], worth = c => (c.kind === 'peak' ? 1 + (c === top ? 0.5 : 0) + 1.6 * c.fame : c.kind === 'lake' ? 0.6 + 1.2 * c.fame : 0.55 + 1.3 * c.fame + (c.sub === 'city' ? 0.3 : c.sub === 'town' ? 0.2 : 0));
    for (const c of [top, near('peak').sort((a, b) => b.fame - a.fame)[0], near('lake')[0], near('place').sort((a, b) => worth(b) - worth(a))[0]].filter(Boolean).sort((a, b) => worth(b) - worth(a)).slice(0, 3)) add(c.name); if (!out.length) add(near('sight')[0]?.name);
  }
  add(ok.find(c => c.sub === 'city' || c.sub === 'town')?.name); add(ok.find(c => c.kind === 'peak')?.name); add(ok.find(c => c.kind === 'place')?.name); if (!fits) add(own); return out;
}
