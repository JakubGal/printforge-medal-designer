// Colours: the parts of a map that can have one, the palettes, the filaments, and how much two colours look alike.
import { FLAG_ROLES } from './flags.js';

export const ROLES = {
  low: 'Low ground', mid: 'Middle ground', high: 'High ground', peak: 'Mountain tops', bare: 'Tops without snow',
  forest: 'Forest', forest2: 'High forest', water: 'Rivers and lakes', stream: 'Streams',
  ground: 'Ground', road: 'Main roads', wall: 'Buildings', roof: 'House roofs', flat: 'Flat roofs', green: 'Parks and woods',
  route: 'Route', names: 'Names', frame: 'Frame', label: 'Frame text', accent: 'Frame line', ...FLAG_ROLES, resin: 'Resin', mark: 'Marked buildings',
};
export const ROLE_IDS = Object.keys(ROLES);

/** Common PLA filaments to choose from: name, colour on the screen (a real spool always looks a little different), and what it is made of when it is not plain. */
export const FILAMENTS = [
  ['White', '#ffffff'], ['Ivory', '#f4f0e6'], ['Bone', '#cbc6b8'], ['Light grey', '#d1d3d5'], ['Ash grey', '#9b9ea0'], ['Steel grey', '#606565'], ['Blue grey', '#5b6579'], ['Dark grey', '#454a50'], ['Charcoal', '#2e3038'], ['Black', '#17181a'],
  ['Beige', '#f3e3d8'], ['Sand', '#e8dbb7'], ['Khaki', '#c9ba93'], ['Latte', '#d3b7a7'], ['Caramel', '#ae835b'], ['Terracotta', '#b15533'], ['Rust', '#8b4a23'], ['Brown', '#643f30'], ['Chocolate', '#3f2a20'],
  ['Red', '#e63328'], ['Dark red', '#a82a32'], ['Coral', '#f2664b'], ['Orange', '#ff6a13'], ['Mandarin', '#f99963'], ['Peach', '#f3b99e'], ['Ochre', '#c98935'], ['Sunflower', '#f7c331'], ['Lemon', '#f7e04a'],
  ['Lime', '#b9d14a'], ['Apple green', '#b7d097'], ['Grass green', '#5fb36b'], ['Emerald', '#058c6d'], ['Olive', '#82803f'], ['Moss', '#68724d'], ['Pine green', '#40604d'], ['Dark green', '#24402f'], ['Sage', '#93a68a'], ['Mint', '#9fd8c4'],
  ['Turquoise', '#1f9aa8'], ['Petrol', '#2f6170'], ['Ice blue', '#a3d8e1'], ['Pale blue', '#bdd5ea'], ['Dusty blue', '#86a3b8'], ['Light blue', '#7db1dc'], ['Sky blue', '#53cdf3'], ['Blue', '#258dfc'], ['Ocean blue', '#2b6ea6'], ['Royal blue', '#1f4a85'], ['Navy', '#10305c'],
  ['Lilac', '#ae96d4'], ['Purple', '#5e43b7'], ['Violet', '#5b3f78'], ['Aubergine', '#33244c'], ['Plum', '#6a2650'], ['Raspberry', '#9a4f66'], ['Old rose', '#cb8c9b'], ['Pink', '#ebb9c9'], ['Hot pink', '#ff3d7f'],
  ['Gold', '#c8a14b', 'silk'], ['Antique gold', '#a87b1f', 'silk'], ['Copper', '#c98256', 'silk'], ['Silver', '#a6a9aa', 'silk'], ['Bronze', '#847d48', 'silk'],
  ['Birch wood', '#dcc8a0', 'wood'], ['Oak wood', '#c09a66', 'wood'], ['Cherry wood', '#9a5f3f', 'wood'], ['Walnut wood', '#5a4030', 'wood'], ['Marble', '#e3e0da', 'marble'],
];
const F = Object.fromEntries(FILAMENTS);

/*
 * Every palette follows one idea. The land and the town have a few related hues in clear steps of lightness, houses always stand out from their ground, and one accent belongs to the route and
 * the line around the map alone. The frame has the darkest or the lightest of the other colours, and the names have it too. So most palettes need four to six filaments, and all of them are
 * ones that can be bought. test/palettes.mjs holds them to it, also for eyes that do not tell red from green.
 */
const P = (id, group, label, about, land, town, ink, more) => {
  const [low, mid, high, peak, forest, forest2, water] = land.split(', '), [ground, road, wall, roof, flat, green] = town.split(', '), [route, names, frame, text, line = route] = ink.split(', ');
  const roles = { low, mid, high, peak, bare: more?.snow ? high : peak, forest, forest2, water, stream: water, route, names, frame, label: text, accent: line, ground, road, wall, roof, flat, green }; return { id, group, label, about, colors: Object.fromEntries(Object.entries(roles).map(([k, n]) => [k, F[n]])), ...more };
};
const one = (id, label, about, n) => P(id, 'one', label, about, Array(7).fill(n).join(', '), Array(6).fill(n).join(', '), Array(4).fill(n).join(', '));
export const GROUPS = { nature: 'Natural', town: 'Colourful', light: 'Light and calm', grey: 'Black, white, grey', dark: 'Dark', one: 'One material' };
/** land: low, middle, high ground, tops, forest, high forest, water. town: ground, roads, walls, roofs, flat roofs, parks. ink: route, names, frame, text on the frame, and the line around the map when it is not the route's colour. snow: the tops are white because of the snow, so where none lies they look like high ground. old: only for maps that have it already. */
export const PALETTES = [
  P('meadow', 'nature', 'Alpine meadow', 'greens, sand and white tops, brown roofs, dark green frame, orange route', 'Sage, Khaki, Sand, White, Pine green, Pine green, Ocean blue', 'Sand, White, White, Rust, Rust, Sage', 'Orange, Pine green, Pine green, White', { snow: true }),
  P('forest', 'nature', 'Deep forest', 'dark greens, cream houses, turquoise water, orange route', 'Pine green, Sage, Sand, Ivory, Dark green, Dark green, Turquoise', 'Pine green, Sage, Ivory, Sand, Sand, Dark green', 'Orange, Dark green, Dark green, Ivory', { snow: true }),
  P('hiking', 'nature', 'Hiking map', 'like a printed hiking map: white and light green, dark grey houses, blue water, red route', 'Ivory, Ivory, Light grey, White, Apple green, Apple green, Light blue', 'Ivory, Light grey, Light grey, Dark grey, Dark grey, Apple green', 'Red, Dark grey, White, Dark grey', { snow: true }),
  P('wall', 'nature', 'Granite', 'dark grey rock, dark woods, white tops, light grey houses, red route', 'Charcoal, Dark grey, Ash grey, White, Dark green, Dark green, Ocean blue', 'Charcoal, Dark grey, White, Ash grey, Ash grey, Dark green', 'Red, White, Charcoal, White'),
  P('autumn', 'nature', 'Autumn', 'woods in terracotta and ochre, cream land, deep blue water, plum route and frame', 'Ochre, Sand, Ivory, Ivory, Terracotta, Ochre, Ocean blue', 'Sand, Ivory, Ivory, Terracotta, Terracotta, Ochre', 'Plum, Plum, Plum, Ivory'),
  P('desert', 'nature', 'Red desert', 'red rock on pale sand, olive woods, turquoise water, navy route', 'Sand, Mandarin, Terracotta, Rust, Olive, Olive, Turquoise', 'Sand, Ivory, Mandarin, Terracotta, Terracotta, Olive', 'Navy, Chocolate, Chocolate, Sand, Mandarin'),
  P('oldtown', 'town', 'Old town', 'terracotta roofs, cream walls, sand, light blue water, navy frame and route', 'Sage, Sand, Sand, Ivory, Pine green, Pine green, Light blue', 'Sand, Ivory, Ivory, Terracotta, Terracotta, Sage', 'Navy, Navy, Navy, Ivory', { snow: true }),
  P('woodcut', 'town', 'Japanese woodcut', 'blue roofs on sand, petrol woods, navy water and frame, red route', 'Sage, Sand, Ivory, Ivory, Petrol, Petrol, Navy', 'Sand, Ivory, Ivory, Royal blue, Royal blue, Sage', 'Red, Navy, Navy, Ivory'),
  P('glacier', 'town', 'Blue porcelain', 'blue roofs on white like painted tiles, mountains of ice, navy frame, orange route', 'Ocean blue, Light blue, Pale blue, White, Ocean blue, Ocean blue, Navy', 'White, Pale blue, White, Ocean blue, Light blue, Pale blue', 'Orange, Navy, Navy, White'),
  P('riso', 'town', 'Print shop', 'yellow, teal and royal blue like a printed poster, hot pink route', 'Ivory, Sunflower, Ivory, White, Turquoise, Turquoise, Royal blue', 'Ivory, White, Ivory, Sunflower, Sunflower, Turquoise', 'Hot pink, Royal blue, Royal blue, Ivory'),
  P('copper', 'town', 'Navy and copper', 'copper roofs and mountain tops on navy, white route', 'Navy, Royal blue, Royal blue, Copper, Navy, Navy, Black', 'Navy, Royal blue, Royal blue, Copper, Copper, Royal blue', 'White, White, Navy, Copper, Copper'),
  P('sorbet', 'town', 'Candy', 'peach, pink and mint, coral roofs, purple route, for a child\'s room', 'Peach, Ivory, Pink, White, Mint, Mint, Light blue', 'Ivory, White, White, Coral, Pink, Mint', 'Purple, Purple, White, Purple'),
  P('nordic', 'light', 'Nordic', 'white, light grey and sage, blue grey roofs and water, birch frame, terracotta route', 'Light grey, Light grey, White, White, Sage, Sage, Dusty blue', 'Light grey, White, White, Dusty blue, Dusty blue, Sage', 'Terracotta, Charcoal, Birch wood, Charcoal'),
  P('rose', 'light', 'Rose', 'old rose, pink and white, sage woods, plum route', 'Old rose, Pink, White, White, Sage, Sage, Ice blue', 'Beige, White, White, Old rose, Old rose, Sage', 'Plum, Plum, White, Plum'),
  P('pearl', 'light', 'White and gold', 'white and cream, antique gold route and letters', 'Bone, Ivory, White, White, Bone, Bone, Light grey', 'Bone, White, White, White, White, Ivory', 'Antique gold, Antique gold, White, Antique gold'),
  P('white', 'light', 'White and red', 'white and pale grey, red route and letters', 'Light grey, White, White, White, Light grey, Light grey, Ash grey', 'Light grey, White, White, White, White, Bone', 'Red, Red, White, Red'),
  P('ink', 'grey', 'Ink on paper', 'black houses and woods on white, grey water, red route', 'White, White, White, White, Black, Black, Ash grey', 'White, Light grey, Black, Black, Black, Light grey', 'Red, Black, Black, White'),
  P('mono', 'grey', 'Black and white', 'only white, greys and black, also the route', 'Light grey, White, White, White, Ash grey, Ash grey, Dark grey', 'Ash grey, Light grey, White, White, White, Steel grey', 'Black, Black, White, Black'),
  P('night', 'dark', 'City lights', 'black, houses in warm white like a town at night from a plane, orange route', 'Black, Charcoal, Steel grey, Steel grey, Dark green, Dark green, Navy', 'Black, Charcoal, Sand, Sand, Sand, Dark green', 'Orange, Sand, Black, Sand'),
  P('petrol', 'dark', 'Petrol and orange', 'white houses on petrol blue, dusty blue roads, navy water, charcoal woods and frame, orange route', 'Petrol, Petrol, Dusty blue, White, Charcoal, Charcoal, Navy', 'Petrol, Dusty blue, White, Light grey, Light grey, Charcoal', 'Orange, White, Charcoal, White', { snow: true }),
  P('dusk', 'dark', 'Dusk', 'aubergine and violet, pink houses and mountain tops, yellow route', 'Aubergine, Violet, Old rose, Pink, Aubergine, Aubergine, Royal blue', 'Aubergine, Violet, Old rose, Pink, Old rose, Violet', 'Lemon, Lemon, Aubergine, Pink'),
  P('gold', 'dark', 'Black and gold', 'black and dark grey, gold route and letters', 'Black, Black, Charcoal, Dark grey, Black, Black, Black', 'Black, Charcoal, Dark grey, Steel grey, Dark grey, Black', 'Gold, Gold, Black, Gold'),
  P('wood', 'one', 'Wood', 'walnut, cherry, oak and birch, turquoise water like resin, white route', 'Cherry wood, Oak wood, Birch wood, Birch wood, Walnut wood, Walnut wood, Turquoise', 'Oak wood, Birch wood, Birch wood, Cherry wood, Cherry wood, Walnut wood', 'White, Walnut wood, Walnut wood, Birch wood'),
  one('plaster', 'Plaster', 'everything in one warm white, like the model of an architect', 'Ivory'), one('sandstone', 'Sandstone', 'everything in one sand colour', 'Sand'), one('clay', 'Fired clay', 'everything in one terracotta', 'Terracotta'), one('slate', 'Slate', 'everything in one blue grey', 'Blue grey'), one('basalt', 'Basalt', 'everything in black', 'Black'),
  P('snow', 'light', 'Fresh snow', 'white and greys, dusty blue water, red route', 'Light grey, White, White, White, Ash grey, Ash grey, Dusty blue', 'White, Light grey, White, Ash grey, Light grey, Light grey', 'Red, Charcoal, White, Charcoal', { old: true }),
  P('grey', 'grey', 'Grey and orange', 'white houses on grey, dark grey water and woods, black frame, orange route', 'Ash grey, Light grey, White, White, Steel grey, Steel grey, Dark grey', 'Ash grey, Light grey, White, White, White, Steel grey', 'Orange, Black, Black, White', { old: true }),
  P('blueprint', 'dark', 'Blueprint', 'blues with white lines', 'Navy, Royal blue, Ocean blue, Light blue, Navy, Navy, Black', 'Navy, Royal blue, Ocean blue, Light blue, Ocean blue, Royal blue', 'White, White, Navy, White', { old: true }),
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

