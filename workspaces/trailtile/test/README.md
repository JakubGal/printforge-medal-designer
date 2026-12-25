# Tests

`npm test` runs everything, three tests at a time, in about a minute. All but `offline.mjs` and `lang.mjs` need the internet for the map data.

| File | What it checks |
| --- | --- |
| `offline.mjs` | run files (GPX, FIT, TCX, KML, KMZ, GeoJSON, zip), the examples, contrast of all palettes, letters that print, frames (1,440 of them, on which no number may be cut), all flags in both qualities, line breaks, the back, names that stay apart, the files of the video guide. `node test/offline.mjs files`, `numbers` or `flags` runs only that part |
| `lang.mjs` | the Slovak version: no text is missing or left over, every value stays in its sentence, and the search finds places by their Slovak names |
| `print.mjs` | builds four real maps and checks the print files: closed solids, no real overlaps, flat on the plate, land colours that change only between two layers, every colour in the 3MF and STL files |
| `words.mjs` | maps made from words, every link in `llms.txt`, the messages for mistakes, and when a place becomes a city map |
| `mcp.mjs` | talks to the MCP server the way Claude does; `node test/mcp.mjs FOLDER` keeps the pictures |

`files/` holds made-up runs on public paths.

## How exact are the times and weights?

The estimate in `src/core/estimate.js` was fitted to finished slices from Bambu Studio: standard detail for a Bambu Lab A2L with a 0.4 mm nozzle and 0.2 mm layers, fine detail for an H2S with a 0.2 mm nozzle and 0.12 mm layers, always with 10 % infill. The last four rows were not used for the fit.

| Print | Slicer | Estimate |
| --- | --- | --- |
| Rysy, mountains, hexagon 250, standard | 17.9 h, 368 g | +1 % time, +1 % weight |
| Prague, city, hexagon 250, standard | 12.8 h, 187 g | +3 %, +1 % |
| Snowdon, layers, circle 200, standard | 11.4 h, 245 g | +1 %, 0 % |
| Snowdon, mountains, circle 200, standard | 12.4 h, 252 g | −2 %, 0 % |
| Snowdon, mountains, circle 160 with a message, standard | 9.6 h, 188 g | −2 %, 0 % |
| Snowdon, mountains, hexagon 120, standard | 4.6 h, 93 g | +4 %, −1 % |
| Prague, city, hexagon 160, standard | 6.3 h, 92 g | −5 %, −1 % |
| Snowdon, just the line, poster 200, standard | 3.8 h, 139 g | 0 %, −1 % |
| Rysy, mountains, hexagon 250, fine | 104.9 h, 645 g | −1 %, −1 % |
| Prague, city, hexagon 250, fine | 57.8 h, 281 g | +1 %, −3 % |
| Snowdon, layers, circle 200, fine | 55.4 h, 350 g | +3 %, +3 % |
| Prague, city, hexagon 120, fine | 21.2 h, 104 g | −3 %, 0 % |
| Tre Cime, mountains, poster 200, standard (not in the fit) | 15.6 h, 357 g | −1 %, +2 % |
| Snowdon, mountains, hexagon 120, fine (not in the fit) | 30.6 h, 187 g | +1 %, +1 % |
| Rysy with other names, hexagon 250, standard (not in the fit) | 18.4 h, 375 g | +2 %, +2 % |
| Tre Cime with a flag, poster 200, standard (not in the fit) | 15.9 h, 363 g | −1 %, +1 % |

Another printer, other speeds or more infill change these numbers. To fit them to your own printer, slice a few maps and adjust the table `T` in `estimate.js`.
