// Acrylic paints in small bottles that can be bought one by one, all of one range. Their names and numbers are those of the maker.
// Nobody has measured their colours here: on the screen each is a mix of the filaments of this site, chosen by the name of the paint and by what it is needed for.
import { FILAMENTS, hex, rgb } from './palettes.js';

export const RANGE = 'Vallejo Model Color';
const OWN = new Map([...FILAMENTS.map(f => [f[0], f[1]]), ['white', '#ffffff'], ['black', '#000000']]);
/** So many parts of each: mix('Brown', 2, 'Orange', 1). */
const mix = (...l) => { const s = [0, 0, 0]; let n = 0; for (let i = 0; i < l.length; i += 2) { const c = rgb(OWN.get(l[i])), k = l[i + 1] ?? 1; c.forEach((v, j) => { s[j] += v * k; }); n += k; } return hex(s.map(v => v / n)); };
/** Name, number, colour on a screen (about), metal. */
export const PAINTS = {
  white: ['White', '70.951', mix('white', 1, 'Ivory white', 1)], ivory: ['Ivory', '70.918', mix('Ivory white', 3, 'Desert tan', 1)], sand: ['Pale Sand', '70.837', mix('Desert tan', 2, 'Ivory white', 1)], ochre: ['Yellow Ochre', '70.913', mix('Ochre', 1)],
  sky_grey: ['Sky Grey', '70.989', mix('Ash grey', 1, 'Light grey', 1)], sea_grey: ['Dark Sea Grey', '70.991', mix('Dark grey', 2, 'Ash grey', 1)], german_grey: ['German Grey', '70.995', mix('Charcoal', 2, 'Dark grey', 1)], black: ['Black', '70.950', mix('Charcoal', 2, 'black', 1)],
  grey_blue: ['Grey Blue', '70.943', mix('Blue grey', 2, 'Marine blue', 1)], blue_grey: ['Dark Blue Grey', '70.904', mix('Blue grey', 1, 'Ash grey', 1)], umber: ['Burnt Umber', '70.941', mix('Dark chocolate', 2, 'Brown', 1, 'black', 1)], tan: ['Tan Earth', '70.874', mix('Cocoa brown', 2, 'Desert tan', 1)],
  brick: ['Red Leather', '70.818', mix('Brown', 1)], terracotta: ['Orange Brown', '70.981', mix('Brown', 2, 'Orange', 1)], dark_brick: ['Cavalry Brown', '70.982', mix('Brown', 2, 'Dark chocolate', 1)],
  red: ['Dark Vermilion', '70.947', mix('Red', 1)], orange: ['Bright Orange', '70.851', mix('Orange', 2, 'Red', 1)], light_orange: ['Light Orange', '70.911', mix('Orange', 1)], yellow: ['Golden Yellow', '70.948', mix('Sunflower', 2, 'Orange', 1)], deep_yellow: ['Deep Yellow', '70.915', mix('Sunflower', 1)], ice_yellow: ['Ice Yellow', '70.858', mix('Sunflower', 1, 'Ivory white', 1)],
  rose: ['Old Rose', '70.944', mix('Rose gold', 1, 'Hot pink', 1)], pink: ['Pink', '70.958', mix('Hot pink', 1, 'Plum', 1)], magenta: ['Magenta', '70.945', mix('Plum', 1)], purple: ['Blue Violet', '70.811', mix('Purple', 1, 'Indigo', 1)], royal_purple: ['Royal Purple', '70.810', mix('Indigo', 1, 'Plum', 1, 'black', 1)],
  dark_blue: ['Dark Blue', '70.930', mix('Dark blue', 2, 'Blue', 1, 'black', 1)], royal_blue: ['Royal Blue', '70.809', mix('Blue', 1)], sky: ['Deep Sky Blue', '70.844', mix('Marine blue', 1, 'Sky blue', 1)], light_sky: ['Sky Blue', '70.961', mix('Sky blue', 1)], turquoise: ['Light Turquoise', '70.840', mix('Marine blue', 1, 'Turquoise', 1)],
  deep_green: ['Deep Green', '70.970', mix('Mistletoe green', 1, 'Charcoal', 1)], olive: ['Olive Green', '70.967', mix('Dark green', 1)], lime: ['Lime Green', '70.827', mix('Apple green', 1, 'Dark green', 1)], light_green: ['Light Green', '70.942', mix('Mistletoe green', 1)],
  gold: ['Gold', '70.996', mix('Gold', 2, 'Brown', 1), 1], copper: ['Copper', '70.999', mix('Brown', 1, 'Orange', 1), 1], silver: ['Silver', '70.997', mix('Light grey', 2, 'Ash grey', 1), 1],
};
export const PAINT_IDS = Object.keys(PAINTS);
/** The paint without metal that looks most like a colour, [r, g, b] from 0 to 255. */
export function closest(rgb) { const lab = c => { const [r, g, b] = c.map(lin), q = [0.4122 * r + 0.5363 * g + 0.0515 * b, 0.2119 * r + 0.6807 * g + 0.1074 * b, 0.0883 * r + 0.2817 * g + 0.6300 * b].map(Math.cbrt); return [0.2105 * q[0] + 0.7936 * q[1] - 0.0041 * q[2], 1.978 * q[0] - 2.4286 * q[1] + 0.4506 * q[2], 0.0259 * q[0] + 0.7828 * q[1] - 0.8087 * q[2]]; }, want = lab(rgb); let best = 'white', far = 9; for (const k of PAINT_IDS) { const [, , h, metal] = PAINTS[k]; if (metal) continue; const p = lab([1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))), d = Math.hypot(p[0] - want[0], (p[1] - want[1]) * 1.4, (p[2] - want[2]) * 1.4); if (d < far) { far = d; best = k; } } return best; }
const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
/** The paints as light, for the brush: [r, g, b, metal]. */
export const inks = () => PAINT_IDS.map(k => { const [, , h, m = 0] = PAINTS[k]; return [1, 3, 5].map(i => lin(parseInt(h.slice(i, i + 2), 16))).concat(m); });
