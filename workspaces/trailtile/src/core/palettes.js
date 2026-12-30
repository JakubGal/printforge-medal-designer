// Colours: the parts of a map that can have one, the palettes, the filaments, and how much two colours look alike.
import { FLAG_ROLES } from './flags.js';

export const ROLES = {
  low: 'Low ground', mid: 'Middle ground', high: 'High ground', peak: 'Mountain tops', bare: 'Tops without snow',
  forest: 'Forest', forest2: 'High forest', water: 'Rivers and lakes', stream: 'Streams',
  ground: 'Ground', road: 'Main roads', wall: 'Buildings', roof: 'House roofs', flat: 'Flat roofs', green: 'Parks and woods',
  route: 'Route', names: 'Names', frame: 'Frame', label: 'Frame text', accent: 'Frame line', ...FLAG_ROLES, resin: 'Resin', mark: 'Marked buildings',
};
export const ROLE_IDS = Object.keys(ROLES);

/**
 * The filaments to choose from: name, colour on the screen, 'silk' when it shines, and the spool: its name in the shop of Bambu Lab and its number. These are the spools that the maker has, and there are no others, so whatever
 * somebody puts together here can be printed. The colour is a mean of the maker's colour code and of printed samples, because a print never looks like the code.
 */
export const FILAMENTS = [
  ['Ivory white', '#f2f2ec', '', 'PLA Matte Ivory White', 11100], ['Light grey', '#c9c9ca', '', 'PLA Basic Light Gray', 10104], ['Ash grey', '#92979b', '', 'PLA Matte Ash Gray', 11102], ['Dark grey', '#5d5e5f', '', 'PLA Basic Dark Gray', 10105], ['Blue grey', '#627384', '', 'PLA Basic Blue Gray', 10602], ['Charcoal', '#222323', '', 'PLA Matte Charcoal', 11101],
  ['Desert tan', '#ccc099', '', 'PLA Matte Desert Tan', 11401], ['Ochre', '#d9a556', '', 'PLA Basic Gold', 10401], ['Brown', '#9b5846', '', 'PLA Basic Brown', 10800], ['Cocoa brown', '#765c4a', '', 'PLA Basic Cocoa Brown', 10802], ['Dark chocolate', '#5a4a41', '', 'PLA Matte Dark Chocolate', 11802],
  ['Sunflower', '#ffc01d', '', 'PLA Basic Sunflower Yellow', 10402], ['Mandarin', '#fb945b', '', 'PLA Matte Mandarin Orange', 11300], ['Orange', '#f57339', '', 'PLA Basic Orange', 10300], ['Red', '#c13634', '', 'PLA Basic Red', 10200], ['Hot pink', '#f66989', '', 'PLA Basic Hot Pink', 10204], ['Milky pink', '#f0cfd2', '', 'PLA Pure Milky Pink', 17200], ['Plum', '#99315d', '', 'PLA Matte Plum', 11204],
  ['Apple green', '#c6de8b', '', 'PLA Matte Apple Green', 11502], ['Dark green', '#666d4d', '', 'PLA Matte Dark Green', 11501], ['Mistletoe green', '#337f53', '', 'PLA Basic Mistletoe Green', 10502], ['Turquoise', '#3dc7d1', '', 'PLA Basic Turquoise', 10605],
  ['Ice blue', '#a0d7e1', '', 'PLA Matte Ice Blue', 11601], ['Sky blue', '#7cc3e5', '', 'PLA Matte Sky Blue', 11603], ['Marine blue', '#1f7db2', '', 'PLA Matte Marine Blue', 11600], ['Blue', '#194595', '', 'PLA Basic Blue', 10601], ['Dark blue', '#2e4363', '', 'PLA Matte Dark Blue', 11602], ['Lilac', '#9c8dc8', '', 'PLA Matte Lilac Purple', 11700], ['Purple', '#6661b4', '', 'PLA Basic Purple', 10700], ['Indigo', '#523f65', '', 'PLA Basic Indigo Purple', 10701],
  ['Gold', '#eab84d', 'silk', 'PLA Silk+ Gold', 13405], ['Rose gold', '#bb8c85', 'silk', 'PLA Silk+ Rose Gold', 13206],
];
const F = Object.fromEntries(FILAMENTS), SPOOLS = new Map(FILAMENTS.map(f => [f[1], f]));
/** The spool with exactly this colour, as it is called in the shop, and its number; '' for a colour that somebody mixed. */
export const spoolOf = h => { const f = SPOOLS.get(h.toLowerCase()); return f ? `${f[3]} ${f[4]}` : ''; }, codeOf = h => SPOOLS.get(h.toLowerCase())?.[4] || '';
/** The same without the name of the colour, for beside that name: "PLA Matte 11101". */
export const rollOf = h => { const f = SPOOLS.get(h.toLowerCase()); return f ? `${f[3].split(' ').slice(0, 2).join(' ')} ${f[4]}` : ''; };

/*
 * Every palette follows one idea. The land and the town have a few related hues in clear steps of lightness, houses always stand out from their ground, and one accent belongs to the route and
 * the line around the map alone. The frame has the darkest or the lightest of the other colours, and the names have it too. So most palettes need four to six filaments, and all of them are
 * spools from the list above. test/palettes.mjs holds them to it, also for eyes that do not tell red from green.
 */
const P = (id, group, label, about, land, town, ink, more) => {
  const [low, mid, high, peak, forest, forest2, water] = land.split(', '), [ground, road, wall, roof, flat, green] = town.split(', '), [route, names, frame, text, line = route] = ink.split(', ');
  const roles = { low, mid, high, peak, bare: more?.snow ? high : peak, forest, forest2, water, stream: water, route, names, frame, label: text, accent: line, ground, road, wall, roof, flat, green }; return { id, group, label, about, colors: Object.fromEntries(Object.entries(roles).map(([k, n]) => [k, F[n]])), ...more };
};
const one = (id, label, about, n) => P(id, 'one', label, about, Array(7).fill(n).join(', '), Array(6).fill(n).join(', '), Array(4).fill(n).join(', '));
export const GROUPS = { nature: 'Natural', town: 'Colourful', light: 'Light and calm', grey: 'Black, white, grey', dark: 'Dark', one: 'One material' };
/** land: low, middle, high ground, tops, forest, high forest, water. town: ground, roads, walls, roofs, flat roofs, parks. ink: route, names, frame, text on the frame, and the line around the map when it is not the route's colour. snow: the tops are white because of the snow, so where none lies they look like high ground. old: only for maps that have it already. */
export const PALETTES = [
  P('meadow', 'nature', 'Alpine meadow', 'light green valleys, sand, grey rock and white tops, brown roofs, dark green woods and frame, orange route', 'Apple green, Desert tan, Ash grey, Ivory white, Dark green, Dark green, Marine blue', 'Desert tan, Ivory white, Ivory white, Brown, Brown, Apple green', 'Orange, Dark green, Dark green, Ivory white', { snow: true }),
  P('forest', 'nature', 'Deep forest', 'olive green and black woods, sand and white heights, turquoise water, orange route', 'Dark green, Dark green, Desert tan, Ivory white, Charcoal, Dark green, Turquoise', 'Desert tan, Ivory white, Ivory white, Charcoal, Charcoal, Dark green', 'Orange, Ivory white, Charcoal, Ivory white', { snow: true }),
  P('hiking', 'nature', 'Hiking map', 'like a printed hiking map: white and light green, black houses, blue water, red route', 'Ivory white, Ivory white, Light grey, Ivory white, Apple green, Apple green, Sky blue', 'Ivory white, Light grey, Light grey, Charcoal, Charcoal, Apple green', 'Red, Charcoal, Ivory white, Charcoal', { snow: true }),
  P('wall', 'nature', 'Granite', 'dark grey rock, dark woods, white tops, light grey houses, red route', 'Charcoal, Dark grey, Ash grey, Ivory white, Dark green, Dark green, Marine blue', 'Charcoal, Dark grey, Ivory white, Ash grey, Ash grey, Dark green', 'Red, Ivory white, Charcoal, Ivory white'),
  P('autumn', 'nature', 'Autumn', 'woods in orange and ochre, sand and white land, blue water, dark brown frame, plum route', 'Ochre, Desert tan, Ivory white, Ivory white, Mandarin, Ochre, Marine blue', 'Desert tan, Ivory white, Ivory white, Mandarin, Mandarin, Ochre', 'Plum, Plum, Dark chocolate, Ivory white, Plum'),
  P('desert', 'nature', 'Red desert', 'red rock on pale sand, olive woods, turquoise water, navy route', 'Desert tan, Mandarin, Brown, Brown, Dark green, Dark green, Turquoise', 'Desert tan, Ivory white, Mandarin, Brown, Brown, Dark green', 'Dark blue, Dark chocolate, Dark chocolate, Desert tan, Mandarin'),
  P('wood', 'nature', 'Wood tones', 'dark brown, brown, sand and white like walnut, oak and birch, turquoise water like resin, orange route', 'Dark chocolate, Cocoa brown, Desert tan, Ivory white, Dark chocolate, Dark chocolate, Turquoise', 'Cocoa brown, Desert tan, Desert tan, Desert tan, Desert tan, Dark chocolate', 'Orange, Dark chocolate, Dark chocolate, Desert tan'),
  P('oldtown', 'town', 'Old town', 'brick roofs, white walls, sand, dark green parks, light blue water, navy frame and route', 'Desert tan, Desert tan, Light grey, Ivory white, Dark green, Dark green, Sky blue', 'Desert tan, Ivory white, Ivory white, Brown, Brown, Dark green', 'Dark blue, Dark blue, Dark blue, Ivory white', { snow: true }),
  P('woodcut', 'town', 'Japanese woodcut', 'blue roofs on sand, navy water and frame, red route', 'Desert tan, Ivory white, Ivory white, Ivory white, Blue grey, Blue grey, Dark blue', 'Desert tan, Ivory white, Ivory white, Blue, Blue, Blue grey', 'Red, Dark blue, Dark blue, Ivory white'),
  P('glacier', 'town', 'Blue porcelain', 'blue roofs on white like painted tiles, mountains of ice, navy frame, orange route', 'Marine blue, Sky blue, Ice blue, Ivory white, Marine blue, Marine blue, Dark blue', 'Ivory white, Ice blue, Ivory white, Marine blue, Sky blue, Ice blue', 'Orange, Dark blue, Dark blue, Ivory white'),
  P('riso', 'town', 'Print shop', 'yellow, turquoise and blue like a printed poster, hot pink route', 'Ivory white, Sunflower, Ivory white, Ivory white, Turquoise, Turquoise, Blue', 'Ivory white, Light grey, Ivory white, Sunflower, Sunflower, Turquoise', 'Hot pink, Blue, Blue, Ivory white'),
  P('copper', 'town', 'Navy and rose gold', 'rose gold roofs and mountain tops on navy, blue grey roads, white route', 'Dark blue, Dark blue, Blue grey, Rose gold, Dark blue, Blue grey, Charcoal', 'Dark blue, Blue grey, Blue grey, Rose gold, Rose gold, Charcoal', 'Ivory white, Ivory white, Dark blue, Rose gold, Rose gold'),
  P('sorbet', 'town', 'Candy', 'pink, light green and light blue, hot pink roofs, purple route, for a child\'s room', 'Milky pink, Ivory white, Milky pink, Ivory white, Apple green, Apple green, Sky blue', 'Milky pink, Ivory white, Ivory white, Hot pink, Hot pink, Apple green', 'Purple, Purple, Ivory white, Purple'),
  P('nordic', 'light', 'Nordic', 'white, light grey and forest green, blue grey roofs and water, sand frame, orange route', 'Light grey, Light grey, Ivory white, Ivory white, Dark green, Dark green, Blue grey', 'Light grey, Ivory white, Ivory white, Blue grey, Blue grey, Dark green', 'Orange, Ivory white, Desert tan, Charcoal'),
  P('rose', 'light', 'Rose', 'milky pink and white, rose gold woods and roofs, plum route', 'Milky pink, Ivory white, Ivory white, Ivory white, Rose gold, Rose gold, Ice blue', 'Ivory white, Milky pink, Ivory white, Rose gold, Rose gold, Milky pink', 'Plum, Plum, Ivory white, Plum'),
  P('pearl', 'light', 'White and gold', 'white and sand, golden roofs and summits, dark brown route and letters', 'Desert tan, Ivory white, Ivory white, Gold, Desert tan, Desert tan, Light grey', 'Ivory white, Light grey, Ivory white, Gold, Gold, Desert tan', 'Dark chocolate, Dark chocolate, Ivory white, Dark chocolate, Gold'),
  P('white', 'light', 'White and red', 'white and pale grey, red route and letters', 'Light grey, Ivory white, Ivory white, Ivory white, Light grey, Light grey, Ash grey', 'Light grey, Ivory white, Ivory white, Ivory white, Ivory white, Light grey', 'Red, Red, Ivory white, Red'),
  P('ink', 'grey', 'Ink on paper', 'black houses and woods on white, grey water, red route', 'Ivory white, Ivory white, Ivory white, Ivory white, Charcoal, Charcoal, Ash grey', 'Ivory white, Light grey, Charcoal, Charcoal, Charcoal, Light grey', 'Red, Charcoal, Charcoal, Ivory white'),
  P('mono', 'grey', 'Black and white', 'only white, greys and black, also the route', 'Light grey, Ivory white, Ivory white, Ivory white, Ash grey, Ash grey, Dark grey', 'Ash grey, Light grey, Ivory white, Ivory white, Ivory white, Dark grey', 'Charcoal, Charcoal, Ivory white, Charcoal'),
  P('night', 'dark', 'City lights', 'black, bright yellow houses like a town at night from a plane, hot pink route', 'Charcoal, Charcoal, Dark grey, Dark grey, Charcoal, Dark grey, Dark blue', 'Charcoal, Dark grey, Sunflower, Sunflower, Sunflower, Charcoal', 'Hot pink, Sunflower, Charcoal, Sunflower'),
  P('petrol', 'dark', 'Blue grey and orange', 'white houses on blue grey, grey roads, navy water, charcoal woods and frame, orange route', 'Blue grey, Blue grey, Ash grey, Ivory white, Charcoal, Charcoal, Dark blue', 'Blue grey, Ash grey, Ivory white, Light grey, Light grey, Charcoal', 'Orange, Ivory white, Charcoal, Ivory white', { snow: true }),
  P('dusk', 'dark', 'Dusk', 'indigo, purple and lilac, pink houses and mountain tops, yellow route', 'Indigo, Purple, Lilac, Milky pink, Indigo, Purple, Blue', 'Indigo, Purple, Lilac, Milky pink, Lilac, Purple', 'Sunflower, Sunflower, Indigo, Milky pink'),
  P('gold', 'dark', 'Black and gold', 'black and greys, gold route and letters', 'Charcoal, Charcoal, Dark grey, Ash grey, Charcoal, Dark grey, Charcoal', 'Charcoal, Dark grey, Dark grey, Ash grey, Dark grey, Charcoal', 'Gold, Gold, Charcoal, Gold'),
  one('plaster', 'Plaster', 'everything in one white, like the model of an architect', 'Ivory white'), one('sandstone', 'Sandstone', 'everything in one sand colour', 'Desert tan'), one('clay', 'Fired clay', 'everything in one brick brown', 'Brown'), one('slate', 'Slate', 'everything in one blue grey', 'Blue grey'), one('basalt', 'Basalt', 'everything in black', 'Charcoal'),
  P('snow', 'light', 'Fresh snow', 'white and greys, blue grey water, red route', 'Light grey, Ivory white, Ivory white, Ivory white, Ash grey, Ash grey, Blue grey', 'Ivory white, Light grey, Ivory white, Ash grey, Ash grey, Light grey', 'Red, Charcoal, Ivory white, Charcoal', { old: true }),
  P('grey', 'grey', 'Grey and orange', 'white houses on grey, dark grey water and woods, black frame, orange route', 'Ash grey, Light grey, Ivory white, Ivory white, Dark grey, Dark grey, Charcoal', 'Ash grey, Light grey, Ivory white, Ivory white, Ivory white, Dark grey', 'Orange, Charcoal, Charcoal, Ivory white', { old: true }),
  P('blueprint', 'dark', 'Blueprint', 'blues with white lines', 'Dark blue, Blue, Marine blue, Sky blue, Dark blue, Dark blue, Charcoal', 'Dark blue, Blue, Marine blue, Sky blue, Marine blue, Blue', 'Ivory white, Ivory white, Dark blue, Ivory white', { old: true }),
];
export const palette = id => PALETTES.find(p => p.id === id) || PALETTES.find(p => p.id === 'wall');
/** Whether everything has one colour, so that nothing on the piece is told apart by its colour. */
export const oneColour = colors => ['low', 'forest', 'water', 'ground', 'wall', 'roof', 'route', 'names', 'label'].every(r => colors[r] === colors.frame);

export const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export const hex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
/** OKLab, so "how different do two colours look" is one distance. */
export function lab(h) {
  const [r, g, b] = rgb(h).map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
export const looks = (a, b) => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
/** The closest filament by name; its tone counts more than how light it is, so a pale blue is never called silver. */
const farFrom = (p, f) => { const q = lab(f[1]); return Math.hypot((p[0] - q[0]) * 0.8, (p[1] - q[1]) * 1.9, (p[2] - q[2]) * 1.9); };
export const filamentName = h => { const p = lab(h); return FILAMENTS.reduce((b, f) => { const d = farFrom(p, f); return d < b[1] ? [f[0], d] : b; }, ['', 9])[0]; };
/** Names for all colours of one piece. No name comes twice: the next closest filament is taken, or "Light" and "Dark" tell two apart. */
export function filamentNames(list) {
  const all = list.flatMap((h, i) => { const p = lab(h); return FILAMENTS.map(f => [farFrom(p, f), i, f[0]]); }).sort((a, b) => a[0] - b[0]), out = [], used = new Map();
  for (const [d, i, n] of all) if (!out[i] && !used.has(n) && d < 0.085) { out[i] = n; used.set(n, i); }
  list.forEach((h, i) => { if (out[i]) return; const n = filamentName(h), o = used.get(n), word = o === undefined ? '' : lab(h)[0] < lab(list[o])[0] ? 'Dark ' : 'Light '; let s = word ? word + n[0].toLowerCase() + n.slice(1) : n; while (out.includes(s)) s += ' 2'; out[i] = s; if (o === undefined) used.set(n, i); });
  return out;
}

