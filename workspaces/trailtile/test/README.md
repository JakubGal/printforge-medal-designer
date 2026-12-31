# Tests

`npm test` runs everything, three tests at a time, in about five minutes. Only `print.mjs`, `resin.mjs`, `painting.mjs`, `again.mjs`, `words.mjs`, `mcp.mjs`, `first.mjs`, `names.mjs` and `seams.mjs` need the internet, for the map data.

| File | What it checks |
| --- | --- |
| `offline.mjs` | run files (GPX, FIT, TCX, KML, KMZ, GeoJSON, zip), the examples, contrast of all palettes, letters that print, frames (1,440 of them, on which no number may be cut, and 1,080 small ones on which every text needs its own place), all flags in both qualities, line breaks, the back, names that stay apart. `node test/offline.mjs files`, `numbers` or `flags` runs only that part |
| `palettes.mjs` | every palette: the route wins everywhere, also for people who do not tell red from green, houses stand out from their ground, text can be read, few filaments are enough, and old links still find their colours |
| `border.mjs` | the outline of a country, a region or a national park, without the internet: one question for it, what a link keeps, islands, holes and 180 degrees, that every arrangement of tiles shows the whole land, and the borders of the neighbours, which end on its line |
| `days.mjs` | what takes several days: from – to in both ways of writing, the two fields for it, links, recordings that go on for days or come as one file for each, and 1,920 frames on which both days have to be read. The two fields themselves need a hand on a real keyboard: type 28 July and then 3 August in Chrome, and the cursor has to stay in the second field up to the year |
| `private.mjs` | a hidden start and finish: how near the line still comes, in every kind of run, and that they are in no link; also dates, and the names of ordinary houses |
| `finished.mjs` | a picture for a wall or a room waits for the finished map: after a change, after two changes, when the page itself adds something, and it gives up when a map cannot be made |
| `placing.mjs` | where pieces hang in a room: honeycombs without a gap, blocks by kind, nothing on top of another piece, over the edge of the wall or behind a vase, and what a dragged piece snaps to |
| `prices.mjs` | while a map is being made its price and hours do not grow with every tile, and of several tiles each one lies on the plate of one's own printer |
| `sizes.mjs` | the largest pieces lie on the plate of a Bambu Lab H2S beside the colour tower, and on which printers the others fit |
| `tiles.mjs` | several tiles as one picture: they touch, come and go without moving the land, the frame goes on at the seams |
| `seams.mjs` | real pictures of several tiles: the tiles fit at their seams, every one is a closed solid that ends at its edge, nothing is cut that has to stay whole, and the bow ties that join them. `node test/seams.mjs squares` runs one part |
| `names.mjs` | names on real maps: none covers the run, another name or a known building, and switching one off, moving it or adding one leaves the others in their places |
| `spools.mjs` | a map made only of the filaments that somebody has, and a map that is made to fit somebody's printer |
| `basket.mjs` | the basket: it survives every kind of rubbish in the browser's memory, its links and orders keep a hidden start hidden, and an email never gets too long. `basketpage.js` measures its page in a browser |
| `ready.mjs` | the ready maps of every country: at least 50 runs, hikes and walks and 10 buildings, each with its texts in both languages, a picture, a sensible price and a design that opens, and which country a visitor gets when the server, the clock or nothing at all answers |
| `tour.mjs` | the walks through the page: every example is made step by step, and everything a walk points at still exists |
| `lang.mjs` | the Slovak version: no text is missing, left over or there twice, every value stays in its sentence, and the search finds places by their Slovak names |
| `first.mjs` | the first picture of a new map: a town with its houses and not its district, a peak with its valleys, a whole island, a run in a city or in the hills; that a slow server never holds it up; white tops only where there is snow, and which places are a desert; and that a ready look never touches what somebody typed |
| `finder.mjs` | "Bring your run": the steps for every app, and the files that people really get there: zipped, huge, damaged, or with many runs in one |
| `bring.mjs` | how a run comes into the page by itself, without the internet: the downloads folder that `scripts/serve.mjs` watches while a page waits, the installed app and the browser's list of files it may open, a run that a phone shares, files that are no run, and the same run twice |
| `picks.mjs` | picking buildings: marks, the tourist map, maps of a single building, own 3D models, and a word for every kind of building and for every reason why one is missing |
| `detail.mjs` | the data of single houses: what the building servers and Overture Maps answer, heights, roofs and names, and what happens when a server is busy or silent |
| `houses.mjs` | thousands of houses with all kinds of roofs in every size: closed solids, windows, frames, gables and battlements |
| `yard.mjs` | what stands on the ground of a close map, without the internet: stairs rise the right way, walls, hedges, fences, 25 kinds of things, trees; everything closed, flat below, without overhangs, inside the map and never in a house or on the route |
| `models.mjs` | real 3D models: every file format, holes that get closed, models that are fitted to the outline on the map, and whose licence allows it |
| `surface.mjs` | measured heights, without the internet: the file formats of the land survey offices, houses that get their true height and roof, a church out of laser points as a closed solid with straight walls and without the crane above it, and what happens when a server is busy, silent or answers nonsense |
| `inlays.mjs` | the coloured parts that are glued into a resin map: room all around, nothing too thin, nothing that touches |
| `resin.mjs` | builds real maps for a resin printer and checks the body, the pockets and the parts |
| `hidden.mjs` | the hidden setting: as long as painting by hand is switched off, no design, basket, link, word or tool knows it, and one browser can switch it on |
| `painting.mjs` | painting a print by hand: what a design remembers of it, own strokes that stay on their place in the world, hours and prices, and all twelve kinds in both levels on a map of mountains, a town, a map in layers, one that shows only the line, and a country: strokes that a hand can paint, real paints, a name for every step in both languages, always the same painting |
| `again.mjs` | a map that is changed step by step is the same as one built from the beginning |
| `print.mjs` | builds real maps and checks the print files: closed solids, no real overlaps, flat on the plate, land colours that change only between two layers, every colour in the 3MF and STL files |
| `slices.mjs` | the slicer behind the view "As printed", without the internet: known shapes give the right layers, line widths, filled tops and colours, no line stands out of its solid, and from above every spot has the layer and the colour of the solid |
| `madeup.mjs` | maps of made-up land, without the internet: the sea stays level and the page says so when the exact heights do not answer, and they come later by themselves; bridges carry the ground over the water; the two feet hold every piece behind their lip; and what is changed in the same visit comes out like a new map |
| `words.mjs` | maps made from words, every link in `llms.txt`, the messages for mistakes, and when a place becomes a city map |
| `mcp.mjs` | talks to the MCP server the way Claude does; `node test/mcp.mjs FOLDER` keeps the pictures |

`files/` holds made-up runs on public paths and small pieces of real map data: `osm-*` © OpenStreetMap contributors (ODbL), `outline-iceland.json` too, `osm-overture.pmtiles` also Overture Maps Foundation, `lepcc-monuments.bin` © ÚGKK SR (Letecké laserové skenovanie, CC BY 4.0), `lerc-petrov.bin` © ČÚZK (DMP OK, CC BY 4.0).

## How exact are the times and weights?

The estimate in `src/core/estimate.js` was fitted to finished slices from Bambu Studio: standard detail for a Bambu Lab A2L with a 0.4 mm nozzle and 0.2 mm layers, fine detail for an H2S with a 0.2 mm nozzle and 0.12 mm layers, always with 10 % infill. A standard piece that is too large for the A2L is counted for the H2S, which needs 40 seconds more for every colour change: the same file, sliced for both, took 13.8 and 18.3 hours. Rows marked "not in the fit" were sliced afterwards, as a check.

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
| Rysy with 7 colours, hexagon 250, standard (not in the fit) | 13.8 h, 302 g | +4 %, +5 % |
| Rysy with 7 colours, the largest hexagon, 339 mm, standard, on the H2S (not in the fit) | 26.1 h, 532 g | +6 %, +8 % |
| Rysy with 2 colours, hexagon 250, standard (not in the fit) | 9.0 h, 211 g | −8 %, +2 % |
| Prague with 2 colours, hexagon 250, standard | 5.4 h, 132 g | 0 %, +1 % |
| Prague with 2 colours, hexagon 120, fine (not in the fit) | 6.7 h, 40 g | +6 %, +12 % |
| Košice cathedral in one colour, 120 m close up, hexagon 200, standard | 4.2 h, 106 g | 0 %, 0 % |
| Košice cathedral, 120 m close up, circle 160, standard | 9.5 h, 198 g | +1 %, +1 % |
| Košice cathedral, 100 m close up, circle 200, standard | 14.5 h, 311 g | +1 %, +1 % |
| Košice cathedral, 120 m close up, circle 160, fine | 49.9 h, 309 g | +2 %, +1 % |
| The same cathedral with its roofs in the colour of the walls, fine | 20.3 h, 123 g | −4 %, +2 % |
| Košice, old town, 420 m close up, square 120, fine | 22.8 h, 129 g | +3 %, −3 % |
| Košice, one street, 90 m close up, square 120, fine | 27.8 h, 172 g | 0 %, +2 % |
| Eiffel Tower, 420 m close up, circle 160, fine | 30.0 h, 163 g | −2 %, 0 % |
| Bratislava Castle, 260 m close up, square 160, fine | 61.4 h, 361 g | −1 %, +2 % |
| Spiš Castle, 480 m close up, square 160, standard (not in the fit) | 12.6 h, 238 g | −3 %, 0 % |
| St Martin's in Bratislava, 150 m close up, circle 120, fine (not in the fit) | 46.2 h, 280 g | +5 %, +4 % |
| Košice, one large house, 40 m close up, circle 100, standard (not in the fit) | 4.1 h, 94 g | +4 %, −3 % |
| Košice cathedral, 130 m close up, square 150, standard (not in the fit) | 10.3 h, 213 g | −1 %, +3 % |

Another printer, other speeds or more infill change these numbers. To fit them to your own printer, slice a few maps and adjust the table `T` in `estimate.js`.
