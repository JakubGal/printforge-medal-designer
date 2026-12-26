# Trailtile

[Slovensky](README.sk.md) | [Open Trailtile](https://jakubgal.github.io/printforge-medal-designer/workspaces/trailtile/) | one of the studios of [PrintForge](../../README.md)

A website that turns a run, a hike, a city, a single building or any place into a 3D map for a 3D printer. Upload a run or draw a route, choose the style, the colours and the frame, turn it around in 3D, then download the print file.

![The editor with a run through Prague](docs/editor.jpg)

| | | | |
| --- | --- | --- | --- |
| ![Rysy, mountains](assets/examples/tatry.webp) | ![Prague, city with buildings](assets/examples/praha.webp) | ![Tre Cime, poster](assets/examples/trecime.webp) | ![Manhattan, city by night](assets/examples/manhattan.webp) |
| ![Grand Canyon, desert colours](assets/examples/canyon.webp) | ![Yr Wyddfa, stacked layers](assets/examples/snowdon.webp) | ![Prague, Old Town for a resin printer](assets/examples/oldtown.webp) | ![St Elisabeth's in Košice, one building close up](assets/examples/dom.webp) |

It is a static website: no server program, no database, no account, no key. The visitor's browser does all the work. The file of an uploaded run is never sent anywhere; the map services only see which area is loaded and, for a drawn route, the points along it.

## What it can do

- **Route:** upload a run (GPX, FIT, TCX, KML, KMZ, GeoJSON, or a zip with such a file), draw a route that follows paths, pick a marked trail, or show a place without a route. Distance, climb, time and date come from the file and can be typed over, for example with the official 42.195 km of a marathon. The start and finish can be hidden, on the map and in every link to it.
- **No file yet?** Choose your app or watch, and the site opens the right page there and shows where to click. It knows 21 of them, among them Strava, Garmin Connect, Polar, Suunto, COROS, Apple Watch and Samsung Health. You sign in on their own pages; this site never sees your password.
- **Look:** five styles (mountains, city, layers, facets, just the line), 16 palettes, and every colour on its own.
- **Buildings:** click any building to give it its own colour and name, make it bigger or leave it out. A tourist map does this by itself for the buildings people know. A map can be as small as one house, down to 10 metres across; then the houses get their roofs, windows and chimneys, and trees, stairs and walls stand around them.
- **Famous buildings as they really look:** if somebody has made a free 3D model of a building, the site finds it by itself, sets it on its outline and makes it printable. The big churches and castles of Bratislava and Prague and more castles in western Slovakia come from official 3D scans, and houses in Slovakia and Czechia have measured heights. All other buildings are made from the map: real outlines and, where the map knows them, real heights and roofs. Neither the scans nor the map know the windows, so these are drawn where windows usually are.
- **Names:** peaks, towns, huts and lakes are suggested. Each name can be switched off, moved or renamed, and new ones added.
- **Frame:** hexagon, circle, square or poster, with a title, a second line, the numbers of the run, every year of a race that was run more than once, and a flag. There are 60 flags, with coats of arms simplified so that they print. A flag uses the filaments of the map where the colours are alike, and its own where they are not.
- **Print:** 60 to 340 mm, standard, fine or resin detail, nail slot, magnets or desk stand, a personal message on the back, price and print time, then a 3MF with all colours, STL files or a picture.
- **As printed:** the browser slices the map and shows it like a photo of the finished print, with every layer and line. A slider builds it up layer by layer, and the picture can be saved.

  ![A map of a cathedral as a finished print](docs/printed.jpg)
- **Guide:** a video of 30 seconds on the start page shows all of this, from the run to the print file.
- **Languages:** English and Slovak, with a switch in the top bar.

## Start it on your computer

With all of PrintForge: run `pnpm run dev` in the main folder and open <http://127.0.0.1:4173/workspaces/trailtile/>.

Trailtile alone needs only [Node.js](https://nodejs.org) 20 or newer, nothing to install or build: run `node scripts/serve.mjs` in this folder and open <http://localhost:8321/>.

## How it gets online

Every push to `main` publishes PrintForge, and Trailtile with it, at <https://jakubgal.github.io/printforge-medal-designer/workspaces/trailtile/>. `sync-static.mjs` in the main folder copies the page, `assets`, `src` and `vendor` into `public` and packs the two files for Claude. Tests, scripts and documents stay here.

`config.js`, `llms.txt` and the files for Claude contain this address. If the site moves, for example to a domain of its own, run these two commands in this folder and commit the result:

```
node scripts/address.mjs https://www.example.com/workspaces/trailtile/
node scripts/llms.mjs
```

## Prices and orders

Everything you may want to change is in [`config.js`](config.js).

- **Prices are example numbers.** Set your own before you take orders. A price is made of a base amount, grams of filament, hours of printing and the number of colours, with separate rates for standard, fine and resin detail.
- **Orders:** fill in `orderEmail` and visitors get an "Order by email" button. It opens their mail program with the details of the map and a link that opens exactly this map for you. The address is public then. While it is empty, visitors can download the files or copy the link.
- The site takes no payments.

## Standard, fine and resin detail

| | Standard | Fine | Resin |
| --- | --- | --- | --- |
| Printer | 0.4 mm nozzle | 0.2 mm nozzle | resin (SLA) printer, and a nozzle for the coloured parts |
| Layers | 0.2 mm | 0.12 mm | 0.05 mm |
| Thinnest line in a text | 0.8 mm | 0.42 mm | 0.3 mm |
| Good for | mountains, large pieces | cities, small pieces | old towns, single buildings |
| Rysy, 250 mm, 10 colours | 19 h, 380 g | 102 h, 630 g | |
| Prague, 250 mm, 8 colours | 13 h, 190 g | 57 h, 270 g | |
| Prague, Old Town, 200 mm | | | 4 h, 55 ml of resin, 76 g of filament |
| St Elisabeth's in Košice, 120 m across | 200 mm: 13 h, 280 g | 160 mm: 51 h, 310 g | 120 mm: 3 h, 53 ml, 30 g |

The 3D view shows what the chosen printer can print. Smaller things are made wide enough or left out, so the preview and the print match. The **Print** tab shows the same spot in all of them, side by side.

**Resin maps come from two printers.** The map itself is printed in one colour on a resin printer, with roofs, towers and single windows. The route, the water, the parks and marked buildings come from an ordinary printer, each in its own filament; they drop into pockets of the map and are glued there. There is 0.15 mm of room around every part, which the **Print** tab can change. The ZIP also holds a small fit test for your two printers and a plan that shows where every part goes. A map that is bigger than the plate of the resin printer is cut into pieces.

**Close up, colour costs time.** Walls and roofs then stand side by side in nearly every layer, so the printer changes the filament hundreds of times. The site offers to print both in one colour, which takes less than half the time.

Times are estimates for Bambu Lab printers (A2L for standard, H2S for fine) with 10 % infill. In 26 comparisons with Bambu Studio they were within about 5 %; see [`test/README.md`](test/README.md). Other printers take a different time.

## Use it with Claude

GitHub Pages only hands out files, so it can't run an MCP server. The MCP server is part of this folder instead and runs on the computer of the person who uses it. There are three ways; **Use with Claude** on the site shows the right text to copy.

| Where | How |
| --- | --- |
| Any Claude chat that can open web pages | "Read `https://jakubgal.github.io/printforge-medal-designer/workspaces/trailtile/llms.txt` and make me a 3D map of …" Claude answers with a link that opens the finished map. |
| Claude Code | `claude mcp add --scope user trailtile -- npx -y https://jakubgal.github.io/printforge-medal-designer/workspaces/trailtile/mcp/trailtile.tgz`, or, from a copy of this folder, `claude mcp add --scope user trailtile -- node "FULL/PATH/TO/mcp/server.mjs"` |
| Claude Desktop | Download the extension from the site (`mcp/trailtile.mcpb`), open it and choose **Install**. |

With the server, Claude can read a run file, find places and marked trails, make and change a map, look at pictures of it and save the print file. The server needs only Node.js.

Assistants that work inside a browser can call `await trailtile.make({ via: ['Štrbské Pleso', 'Rysy'], way: 'return' })` on the page. The words are listed in [`llms.txt`](llms.txt).

## If you sell prints

The maps are made from open data, and its owners ask to be named. OpenStreetMap wants [the credit on the packaging, where the item is sold and, if possible, on the item](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines). The site cuts it into the underside when there is room, which small pieces don't always have. Put this line into the parcel and on your product page:

> Map by OpenMapTiles, data from OpenStreetMap (openstreetmap.org/copyright), heights from Mapterhorn (mapterhorn.com/attribution).

If a building comes from a real 3D model or a scan, its author, licence and address stand beside the map on the **Look** tab and inside the print files. Keep them with the print. Only models are used whose licence allows changes and selling prints (CC0, CC BY, CC BY-SA). A print with a CC BY-SA model has to be passed on under the same licence.

Measured heights, roofs and scans are open data too, all under CC BY 4.0. The site cuts them to the map, smooths them and turns them into shapes that can be printed:

- Slovakia, heights of buildings: [3D stavby ZBGIS](https://www.skgeodesy.sk/geoportal/inspire/udaje-stiahnutie/), © GKÚ Bratislava, ÚGKK SR, 2026
- Slovakia, roofs and ground: [DMP 1.0 and DMR 5.0](https://www.skgeodesy.sk/geoportal/zbgis/lls/poskytovanie/), © ÚGKK SR, 2023, as height tiles by [Freemap Slovakia](https://www.freemap.sk)
- Bratislava and fourteen Slovak castles and monuments: [airborne laser scans](https://www.skgeodesy.sk/geoportal/zbgis/lls/poskytovanie/) of 2025 and 2018, © ÚGKK SR
- Czechia: [DMP OK and DMR 5G](https://www.cuzk.gov.cz/Predpisy/Podminky-poskytovani-prostor-dat-a-sitovych-sluzeb/Podminky-poskytovani-prostorovych-dat-CUZK.aspx), © ČÚZK, 2025
- Prague: [Fotorealistický 3D model Prahy 2023](https://geoportalpraha.cz/data-a-sluzby/otevrena-data), datový podklad © IPR Praha

## Services the site depends on

All of them are free and need no key. They are run by volunteers or small companies, so keep to normal use. If you expect many visitors, read their rules or host your own copies.

| For | Service | If it is down |
| --- | --- | --- |
| Map: streets, buildings, water, forests, names | [OpenFreeMap](https://openfreemap.org) | no new maps |
| Single houses with their parts, roofs and names, trees, and the ground of close maps | [Overpass by Private.coffee](https://overpass.private.coffee), then [ovp.dresel.systems](https://ovp.dresel.systems) | [Overture Maps](https://overturemaps.org): the same houses without trees, lawns and steps |
| Heights | [Mapterhorn](https://mapterhorn.com) | [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/) |
| Search | [Photon](https://photon.komoot.io) | [Nominatim](https://nominatim.org), for complete names |
| Which country a map lies in, to suggest its flag | [Nominatim](https://nominatim.org), asked with a rounded position | pick the flag from the list |
| Routes along paths | [Valhalla](https://valhalla.openstreetmap.de) | [BRouter](https://brouter.de), then [OSRM](https://project-osrm.org) |
| Marked trails | [Waymarked Trails](https://hiking.waymarkedtrails.org) | draw the route by hand |
| Real 3D models of famous buildings | [3D Model Repository](https://3dmr.eu), [Objaverse](https://huggingface.co/datasets/allenai/objaverse) on Hugging Face, [Wikimedia Commons](https://commons.wikimedia.org) | the building is made from the map |
| Links to more models of a building | [Sketchfab](https://sketchfab.com), where downloads need an account | no links |
| Measured heights, roofs and ground of close maps in Slovakia | [the land survey office ÚGKK SR](https://www.skgeodesy.sk), partly through [Freemap Slovakia](https://www.freemap.sk) | heights from the map |
| The same in Czechia | [the land survey office ČÚZK](https://www.cuzk.gov.cz) and, in Prague, [the city's 3D model](https://geoportalpraha.cz) | heights from the map |

The houses are data from OpenStreetMap (ODbL), also those of Overture Maps. Overture adds houses and heights that Microsoft found on aerial pictures (ODbL) and, in some countries, houses from Esri, Google and others (CC BY 4.0, [the whole list](https://docs.overturemaps.org/attribution/)). A map more than 3 km wide asks Overture first, to spare the two small servers.

These servers see which area is loaded. Private.coffee keeps [a shortened address for up to two days](https://overpass.private.coffee/), ovp.dresel.systems keeps the address and the question for 14 days. Both allow commercial use, and Private.coffee asks such projects to consider a donation. Freemap Slovakia asks bigger projects [to get in touch before they use its tiles](https://wiki.openstreetmap.org/wiki/Freemap_Slovakia).

## Languages

The page opens in Slovak when Slovak or Czech is chosen in the PrintForge gallery or, if nothing was chosen there, set in the browser. Otherwise it opens in English. The switch in the top bar changes it, and the browser remembers the choice. A link with `?lang=sk` or `?lang=en` always opens in that language.

- In Slovak, new maps write the distance with a comma and the date as 5. 4. 2026 on the frame. The **Frame** tab has a setting for it. A map from a link stays the way its author made it.
- Where a mountain has two local names, as on the border with Poland, a new map gets the Slovak one, or else the Czech one. The **Names** tab offers other languages.
- The names of the parts in the 3MF, the STL files and the note that comes with them are in the language of the page.
- The search knows about 900 Slovak names of places that the map services don't know or list too low, such as Viedeň for Vienna. `node scripts/places.mjs sk` writes this list from OpenStreetMap.
- The guide for Claude, the MCP server and the small credit line on the back of a print are in English only.

All Slovak texts are in [`src/lang/sk.js`](src/lang/sk.js): the English text on the left, the Slovak one on the right. `node test/lang.mjs` shows every text that has no translation yet. For another language, copy that file, for example to `de.js`, translate the right side and add the language to `LANGS` in [`src/ui/lang.js`](src/ui/lang.js). The switch in the bar goes back and forth between two languages, so a third one also needs a small menu there.

## The video guide

**How it works** on the start page and in the editor opens a film of 30 seconds with sound, from the run to the print file. There is one in each language, and phones get an upright version. It works without sound too: the words are in the picture, and the window also shows them as text. In the editor, the button with the triangle starts it at the part about the open tab. A link that ends in `#guide` opens it directly. The files are in `assets/guide`; visitors load them only when they start the video.

A script films the real app and makes the music, so after a change you can film it again. You need Chrome, [ffmpeg](https://ffmpeg.org) and Python with numpy and scipy.

```
node scripts/film/film.mjs draft wide30-en
node scripts/film/film.mjs all wide30-en --again
node scripts/film/film.mjs page
```

`draft` only takes a quick look and writes a sheet with two small pictures for every second into the folder `reels` next to this one. `all` films and cuts, which takes about a quarter of an hour; without `--again` it only films what is missing. `page` tells the site about the new films. There are four:

| Film | What it is for | Languages |
|---|---|---|
| `wide30` | the guide on computers | `-en`, `-sk` |
| `reel30` | the guide on phones, and a reel for Instagram | `-en`, `-sk`, `-cs` |
| `reel10` | a reel of 10 seconds whose end runs into its beginning | `-en`, `-sk`, `-cs` |
| `teaser` | the small silent picture on the start page | `-en`, `-sk` |

The upright films and a cover picture for each are also in the folder `reels`. `--no-voice` leaves the voice out, `--hook 2` starts with other words. The order of the films and all their words are in [`scripts/film/story.mjs`](scripts/film/story.mjs); after a change there, `film.mjs cut reel30-en` is enough. What happens in each shot is in [`scripts/film/shots.mjs`](scripts/film/shots.mjs). To remove the guide, write `export const GUIDE = null;` into `src/ui/guide-data.js`.

## What is where

| Folder | What it holds |
| --- | --- |
| `index.html`, `style.css`, `config.js` | the page, its look and its settings |
| `src/core` | the engine that makes the models; the website and the Claude server share it |
| `src/ui` | the editor, the map and the 3D view |
| `src/lang` | the Slovak texts and the Slovak names of places |
| `mcp` | the server for Claude and the two files made from it: the extension and the package for `npx` |
| `assets`, `vendor` | letters, example pictures, the video guide, and libraries made by others |
| `scripts` | local server, the scripts that build `llms.txt`, the files for Claude, the letter files and the list of Slovak names, and `film`, which films the video guide |
| `test` | tests and example run files |

After a change, run `npm test` in this folder (about five minutes, needs the internet). If `config.js` or the words for Claude changed, also run `node scripts/llms.mjs`; PrintForge's own tests tell you when it was forgotten. The two files for Claude are packed fresh whenever PrintForge is built. `npm run build` makes them here, for Trailtile alone.

## Licence

No licence is chosen yet for the code in this folder, so others may look at it but not reuse it. If you want to allow that, add a `LICENSE` file; GitHub offers the common ones. Parts made by others keep their own licences, listed in [`vendor/README.md`](vendor/README.md).
