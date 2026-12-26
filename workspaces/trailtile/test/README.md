# Tests

`npm test` runs everything, three tests at a time, in about five minutes. Only `print.mjs`, `resin.mjs`, `words.mjs` and `mcp.mjs` need the internet, for the map data.

| File | What it checks |
| --- | --- |
| `offline.mjs` | run files (GPX, FIT, TCX, KML, KMZ, GeoJSON, zip), the examples, contrast of all palettes, letters that print, frames (1,440 of them, on which no number may be cut), all flags in both qualities, line breaks, the back, names that stay apart, the files of the video guide. `node test/offline.mjs files`, `numbers` or `flags` runs only that part |
| `private.mjs` | a hidden start and finish: how near the line still comes, in every kind of run, and that they are in no link; also dates, and the names of ordinary houses |
| `lang.mjs` | the Slovak version: no text is missing or left over, every value stays in its sentence, and the search finds places by their Slovak names |
| `finder.mjs` | "Find my run": the steps for every app, and the files that people really get there: zipped, huge, damaged, or with many runs in one |
| `picks.mjs` | picking buildings: marks, the tourist map, maps of a single building, own 3D models, and a word for every kind of building and for every reason why one is missing |
| `detail.mjs` | the data of single houses: what the building servers and Overture Maps answer, heights, roofs and names, and what happens when a server is busy or silent |
| `houses.mjs` | thousands of houses with all kinds of roofs in every size: closed solids, windows, frames, gables and battlements |
| `yard.mjs` | what stands on the ground of a close map, without the internet: stairs rise the right way, walls, hedges, fences, 25 kinds of things, trees; everything closed, flat below, without overhangs, inside the map and never in a house or on the route |
| `models.mjs` | real 3D models: every file format, holes that get closed, models that are fitted to the outline on the map, and whose licence allows it |
| `surface.mjs` | measured heights, without the internet: the file formats of the land survey offices, houses that get their true height and roof, a church out of laser points as a closed solid with straight walls and without the crane above it, and what happens when a server is busy, silent or answers nonsense |
| `inlays.mjs` | the coloured parts that are glued into a resin map: room all around, nothing too thin, nothing that touches |
| `resin.mjs` | builds real maps for a resin printer and checks the body, the pockets and the parts |
| `print.mjs` | builds real maps and checks the print files: closed solids, no real overlaps, flat on the plate, land colours that change only between two layers, every colour in the 3MF and STL files |
| `slices.mjs` | the slicer behind the view "As printed", without the internet: known shapes give the right layers, line widths, filled tops and colours, no line stands out of its solid, and from above every spot has the layer and the colour of the solid |
| `words.mjs` | maps made from words, every link in `llms.txt`, the messages for mistakes, and when a place becomes a city map |
| `mcp.mjs` | talks to the MCP server the way Claude does; `node test/mcp.mjs FOLDER` keeps the pictures |

`files/` holds made-up runs on public paths and small pieces of real map data: `osm-*` © OpenStreetMap contributors (ODbL), `osm-overture.pmtiles` also Overture Maps Foundation, `lepcc-monuments.bin` © ÚGKK SR (Letecké laserové skenovanie, CC BY 4.0), `lerc-petrov.bin` © ČÚZK (DMP OK, CC BY 4.0).

## How exact are the times and weights?

The estimate in `src/core/estimate.js` was fitted to finished slices from Bambu Studio: standard detail for a Bambu Lab A2L with a 0.4 mm nozzle and 0.2 mm layers, fine detail for an H2S with a 0.2 mm nozzle and 0.12 mm layers, always with 10 % infill. Rows marked "not in the fit" were sliced afterwards, as a check.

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
| Košice cathedral, 120 m close up, circle 160, standard | 9.5 h, 198 g | 0 %, +1 % |
| Košice cathedral, 100 m close up, circle 200, standard | 14.5 h, 311 g | −1 %, +1 % |
| Košice cathedral, 120 m close up, circle 160, fine | 49.9 h, 309 g | +2 %, +1 % |
| The same cathedral with its roofs in the colour of the walls, fine | 20.3 h, 123 g | −4 %, +2 % |
| Košice, old town, 420 m close up, square 120, fine | 22.8 h, 129 g | +3 %, −3 % |
| Košice, one street, 90 m close up, square 120, fine | 27.8 h, 172 g | 0 %, +2 % |
| Eiffel Tower, 420 m close up, circle 160, fine | 30.0 h, 163 g | −2 %, 0 % |
| Bratislava Castle, 260 m close up, square 160, fine | 61.4 h, 361 g | −1 %, +2 % |
| Spiš Castle, 480 m close up, square 160, standard (not in the fit) | 12.6 h, 238 g | +4 %, +4 % |
| St Martin's in Bratislava, 150 m close up, circle 120, fine (not in the fit) | 46.2 h, 280 g | +5 %, +4 % |

Another printer, other speeds or more infill change these numbers. To fit them to your own printer, slice a few maps and adjust the table `T` in `estimate.js`.
