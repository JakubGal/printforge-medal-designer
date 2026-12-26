// What a place looks like in nature, as far as its colours depend on the climate: from which height on there is snow, and where the land is a desert.

/** From how many metres on the tops are white, because snow lies there for a good part of the year. The height at which it never melts comes down from the tropics towards the poles. Where there are winters this is two thirds of it, in the tropics not much less than all of it. */
export const snowFrom = lat => { const a = Math.abs(lat); return (0.65 + 0.25 * Math.max(0, Math.min(1, (28 - a) / 10))) * Math.max(0, 5200 - Math.max(0, a - 20) * 95); };

/** The deserts of the world, roughly: [west, south, east, north]. */
const DESERTS = [
  [-117.4, 35, -109, 37.5], [-116.3, 31, -109, 35], [-112.7, 37.3, -107.9, 39.3], [-106.9, 26, -102, 31.5], [-115.3, 24, -110.5, 31.2],      // North America
  [-71.6, -29, -67.2, -18.4], [-78, -15.2, -74.6, -12.4], [-75, -17.9, -71, -15.2], [-69, -31, -66.7, -28], [-66.6, -27, -65.2, -22.5],      // South America
  [-17.2, 16, 33.6, 27.6], [-12.9, 27.6, 33.6, 30.2], [-6.4, 30.2, 10, 31.5], [-2.5, 31.5, 10, 33.3], [10, 30.2, 25, 31.8], [25, 30.2, 33.6, 30.9], [32.4, 27.5, 35, 30.8], [33.5, 16, 38, 22], [40, 10.8, 43.5, 14.6], [43.5, 5, 51.5, 12], [35.4, 2.2, 38, 5],      // the Sahara and the Horn of Africa
  [11.6, -29, 17.2, -14.8], [15, -30.5, 21.8, -22.4], [-14.7, 28, -13.3, 29.4], [-23.2, 14.9, -22.6, 16.9],      // Namib and Kalahari, Lanzarote and Fuerteventura, Cape Verde
  [34.3, 29.4, 35.55, 31.45], [42.6, 12.5, 60, 18], [39, 18, 60, 22], [33.5, 22, 60, 27.5], [34.9, 27.5, 60, 31.6], [36.4, 31.5, 47, 35], [50.8, 25.5, 63, 35.2], [60.4, 24.6, 73.5, 31.4],      // Negev, Arabia, Iran, Thar
  [52.4, 37.9, 66.4, 46], [78.6, 43, 79.8, 43.8], [76.3, 36.9, 96, 41.4], [87.5, 42.2, 96, 43.5], [96, 39.2, 111, 45], [97, 38.8, 104, 41],      // Karakum, Taklamakan, Gobi
  [113.4, -29.2, 142, -20], [117.5, -31, 142, -29.2], [136, -32.7, 142, -31], [123, -32.4, 133.5, -31], [125.4, -20, 129.6, -16.2],      // Australia
];
/** Whether a place lies in a desert, where red rock and sand are true to nature and green meadows are not. */
export const arid = ([lon, lat]) => DESERTS.some(([w, s, e, n]) => lon >= w && lon <= e && lat >= s && lat <= n);
