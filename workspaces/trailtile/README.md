# Zdoláno

[Slovensky](README.sk.md) | [Open Zdoláno](https://jakubgal.github.io/printforge-medal-designer/workspaces/trailtile/) | one of the studios of [PrintForge](../../README.md)

A website that turns a run, a hike, a city, a single building or any place into a 3D map for a 3D printer. Type a place, upload a run or draw a route. The first map is ready in seconds; change its look, colours, text and size, see it on a wall at home, then order it or download the print file.

![The editor with a run through Prague](docs/editor.jpg)

| | | | |
| --- | --- | --- | --- |
| ![Rysy, mountains](assets/examples/tatry.webp) | ![Prague, city with buildings](assets/examples/praha.webp) | ![Tre Cime, poster](assets/examples/trecime.webp) | ![Manhattan, black and gold](assets/examples/manhattan.webp) |
| ![Český Krumlov, tourist map](assets/examples/krumlov.webp) | ![Yr Wyddfa, wooden layers](assets/examples/snowdon.webp) | ![Prague, Old Town for a resin printer](assets/examples/oldtown.webp) | ![St Elisabeth's in Košice, one building close up](assets/examples/dom.webp) |

It is a static website: no server program, no database, no account, no key. The visitor's browser does all the work. The file of an uploaded run is never sent anywhere; the map services only see which area is loaded and, for a drawn route, the points along it.

## What it can do

- **Route:** upload a run (GPX, FIT, TCX, KML, KMZ, GeoJSON, or a zip with such a file), draw a route that follows paths, pick a marked trail, or show a place without a route. Distance, climb, time and date come from the file and can be typed over, for example with the official 42.195 km of a marathon. What took several days gets a first and a last day, like 3–8 AUG 2026; a recording that goes on for days, or one file for every day, brings both along. The start and finish can be hidden, on the map and in every link to it.
- **Ready maps:** about 500 finished maps of well-known runs, hikes, easy walks, long trails and buildings in Slovakia, Czechia, Poland, Hungary, Austria, Germany and around the world. The start page shows those of the visitor's own country first, without asking for a position, and every other country is one click away. Open one, write your name, time and date, and it is ready to order. Your own recording of the same run can take the place of the drawn line.
- **No file yet?** Choose your app or watch, and the site opens the right page there and shows where to click. It knows 21 of them, among them Strava, Garmin Connect, Polar, Suunto, COROS, Apple Watch and Samsung Health. You sign in on their own pages; this site never sees your password.
- **Look:** 16 ready looks and 28 palettes, shown on your own map, five ways to draw the land (mountains, city, layers, facets, just the line), and every colour on its own. All of them are real filaments, 32 spools of PLA by Bambu Lab, and wherever colours are listed, for you or for whoever prints, each has the name and number of its spool. In natural colours the tops are white only where there is snow, and a desert begins in red rock and sand.
- **Painted by hand:** the print is only the base, in one colour or in those of the map, and a real brush does the rest. The site paints your map by itself, stroke by stroke, in twelve ways, from first snow to an old atlas. Quick is enough for a run: a few strokes on the peaks, the heights and the route. Detailed is for towns: every roof and every window. Or take the brush and paint on the map yourself. More about it [below](#painted-by-hand).

  ![Český Krumlov, painted like a picture in a storybook](assets/home/painted-krumlov.webp)
- **Buildings:** click any building, or find it by its name or address, to give it its own colour and name, make it bigger or leave it out. A tourist map does this by itself for the buildings people know. A map can be as small as one house, down to 10 metres across; then the houses get their roofs, windows and chimneys, and trees, stairs and walls stand around them.
- **Famous buildings as they really look:** if somebody has made a free 3D model of a building, the site finds it by itself, sets it on its outline and makes it printable. The big churches and castles of Bratislava and Prague and more castles in western Slovakia come from official 3D scans, and houses in Slovakia and Czechia have measured heights. All other buildings are made from the map: real outlines and, where the map knows them, real heights and roofs. Neither the scans nor the map know the windows, so these are drawn where windows usually are.
- **Countries, regions and national parks:** the site knows their outline. Only the land itself rises out of a flat base, or its border is a raised line with the neighbours and their borders around it. The names go to its own towns and peaks first. The largest countries fit too, on one tile or on several.
- **Names:** peaks, towns, huts and lakes are suggested. Each name can be switched off, moved or renamed, and new ones added.
- **Frame:** hexagon, circle, square or poster, with a title, a second line, the numbers of the run, every year of a race that was run more than once, and a flag. There are 60 flags, with coats of arms simplified so that they print. A flag uses the filaments of the map where the colours are alike, and its own where they are not.
- **Several tiles:** one picture can run over up to 19 hexagons, or 25 squares or posters. Every tile is a print of its own, and roads, rivers and mountains run on from one to the next.
- **At home:** the map on the wall of a living room, a hallway or one big wall, or on a desk, in its real size, by day or in the evening, with any colour of the wall, or in a photo of your own wall. One press hangs the maps of the basket beside it. Drag everything to its place, change the size of the open map there and save the picture.
- **Basket:** keep several maps, hang them on one wall together, then order them, get all print files at once or send the basket as a link. It is kept in the browser of the visitor.
- **Print:** 50 mm up to the plate of a Bambu Lab H2S (a hexagon of 340 mm), standard, fine or resin detail, nail slot, magnets or desk stand, a personal message on the back, price and print time, then a 3MF with all colours, STL files or a picture.
- **Your own printer:** choose your printer, its nozzles and the filaments you have. The site says whether the map fits, makes it fit with one click, and does the same for every new map.
- **As printed:** the browser slices the map and shows it like a photo of the finished print, with every layer and line. A slider builds it up layer by layer, and the picture can be saved.

  ![A map of a cathedral as a finished print](docs/printed.jpg)
- **Guide:** "How it works" leads through the real page, one small step after the other: a run in the city, an ultra in the mountains, one building, a home town as a present, a map painted by hand, several tiles. "How it was made" does the same for every example. You do each step yourself or let the page do it.
- **Languages:** English and Slovak, with a switch in the top bar.

## Start it on your computer

With all of PrintForge: run `pnpm run dev` in the main folder and open <http://127.0.0.1:4173/workspaces/trailtile/>.

Zdoláno alone needs only [Node.js](https://nodejs.org) 20 or newer, nothing to install or build: run `node scripts/serve.mjs` in this folder and open <http://localhost:8321/>.

Started like this, a run needs no upload. Click **Strava**, **Garmin** or **Another app** on the start page: while the steps are on the screen, the small server looks into your downloads folder and opens every new run file on the page. `node scripts/serve.mjs --no-downloads` turns that off. On the internet, a website may not look into that folder; there, choose the file or drop it onto the page.

## How it gets online

Every push to `main` publishes PrintForge, and Zdoláno with it, at <https://jakubgal.github.io/printforge-medal-designer/workspaces/trailtile/>. `sync-static.mjs` in the main folder copies the page, `assets`, `src` and `vendor` into `public` and packs the two files for Claude. Tests, scripts and documents stay here.

`config.js`, `llms.txt` and the files for Claude contain this address. If the site moves, for example to a domain of its own, run these two commands in this folder and commit the result:

```
node scripts/address.mjs https://www.example.com/workspaces/trailtile/
node scripts/llms.mjs
```

## Prices and orders

Everything you may want to change is in [`config.js`](config.js).

- **Prices are example numbers.** Set your own before you take orders. A price is made of a base amount, grams of filament, hours of printing and the number of colours, with separate rates for standard, fine and resin detail. Painting by hand comes on top of that, by the hour and with an amount for the paint (`hand`).
- **Orders:** fill in `orderEmail` and visitors get an "Order by email" button. It opens their mail program with the details of the map and a link that opens exactly this map for you. The address is public then. While it is empty, visitors can download the files or copy the link.
- The site takes no payments.

## Standard, fine and resin detail

| | Standard | Fine | Resin |
| --- | --- | --- | --- |
| Printer | 0.4 mm nozzle | 0.2 mm nozzle | resin (SLA) printer, and a nozzle for the coloured parts |
| Layers | 0.2 mm | 0.12 mm | 0.05 mm |
| Thinnest line in a text | 0.8 mm | 0.42 mm | 0.3 mm |
| Good for | mountains, large pieces | cities, small pieces | old towns, single buildings |
| Rysy, 250 mm, 7 colours | 14 h, 320 g | 78 h, 490 g | |
| Prague, 250 mm, 6 colours | 9 h, 170 g | 42 h, 220 g | |
| Prague, Old Town, 200 mm | | | 11 h on both printers, 56 ml of resin, 77 g of filament |
| St Elisabeth's in Košice, 120 m across, one colour | 200 mm: 4 h, 110 g | 160 mm: 7 h, 50 g | 120 mm: 3 h, 43 ml, 24 g |

The 3D view shows what the chosen printer can print. Smaller things are made wide enough or left out, so the preview and the print match. **Quality** shows the same spot in all of them, side by side.

**Resin maps come from two printers.** The map itself is printed in one colour on a resin printer, with roofs, towers and single windows. The route, the water, the parks and marked buildings come from an ordinary printer, each in its own filament; they drop into pockets of the map and are glued there. There is 0.15 mm of room around every part, which you can change under **Quality**. The ZIP also holds a small fit test for your two printers and a plan that shows where every part goes. A map that is bigger than the plate of the resin printer is cut into pieces.

**Close up, colour costs time.** Walls and roofs then stand side by side in nearly every layer, so the printer changes the filament hundreds of times. The site offers to print both in one colour, which takes less than half the time. For the same reason a building that you mark gets its colour only on the roof; the whole building is a choice beside it.

Times are estimates for Bambu Lab printers (A2L for standard, H2S for fine and for the largest pieces) with 10 % infill. In 34 comparisons with Bambu Studio they were within 8 %, mostly within 5 %; see [`test/README.md`](test/README.md). Other printers take a different time.

## Painted by hand

The painting is made for the very map that is open: the program looks where the ridges, the hollows, the woods, the roofs and the walls are, and lays one stroke after the other as a person would, from the first thin wash to the last highlight. Every stroke has a paint that can be bought, a brush that exists and a width that a hand can hold, and it stays on what it belongs to.

- **The base** is printed in one colour for most of the twelve ways, which is quicker and often cheaper than a print in many colours. Five of them can also go on a map in its own colours, and "Light and shadow" always does.
- **The painting plan** is for whoever holds the brush. It lists the paints, the brushes and what else is needed, says how to prepare the print, and shows the map after each step. It can be printed, with the map from above as a guide.
- **The own brush** has a brush, a pen, dabs, a fill for whole roofs, walls or meadows, and a tool that keeps a place free of paint. The strokes are part of the map, so they are in its link, in the basket and in the plan.
- **Hours and prices are estimates.** How long somebody paints is worked out from the length of the strokes, the number of windows and the changes of the brush, with speeds that are in [`src/core/effort.js`](src/core/effort.js). Paint one map, look at the clock and correct them, before you take orders.
- **The paints** are 38 of the range Vallejo Model Color, with their numbers. Names and numbers are those of the maker. The colours on the screen are not measured: each is a mix of the filament colours of the site, chosen by the name of the paint, so the real paint looks a little different. Paints of another maker do as well; the list is in [`src/core/paints.js`](src/core/paints.js), and a click on a paint in the editor takes another one.

What each way does is in [`src/core/kinds.js`](src/core/kinds.js), a few lines for each.

## Use it with Claude

GitHub Pages only hands out files, so it can't run an MCP server. The MCP server is part of this folder instead and runs on the computer of the person who uses it. There are three ways; **Use with Claude** on the site shows the right text to copy.

| Where | How |
| --- | --- |
| Any Claude chat that can open web pages | "Read `https://jakubgal.github.io/printforge-medal-designer/workspaces/trailtile/llms.txt` and make me a 3D map of …" Claude answers with a link that opens the finished map. |
| Claude Code | `claude mcp add --scope user zdolano -- npx -y https://jakubgal.github.io/printforge-medal-designer/workspaces/trailtile/mcp/trailtile.tgz`, or, from a copy of this folder, `claude mcp add --scope user zdolano -- node "FULL/PATH/TO/mcp/server.mjs"` |
| Claude Desktop | Download the extension from the site (`mcp/trailtile.mcpb`), open it and choose **Install**. |

With the server, Claude can read a run file, find places and marked trails, make and change a map, have it painted by hand, look at pictures of it and save the print file. Its pictures show the print without the paint; the link shows both. The server needs only Node.js.

Assistants that work inside a browser can call `await trailtile.make({ via: ['Štrbské Pleso', 'Rysy'], way: 'return' })` on the page. The words are listed in [`llms.txt`](llms.txt).

## If you sell prints

The maps are made from open data, and its owners ask to be named. OpenStreetMap wants [the credit on the packaging, where the item is sold and, if possible, on the item](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines). The site cuts it into the underside when there is room, which small pieces don't always have. Put this line into the parcel and on your product page:

> Map by OpenMapTiles, data from OpenStreetMap (openstreetmap.org/copyright) and Overture Maps Foundation, heights from Mapterhorn (mapterhorn.com/attribution).

If a building comes from a real 3D model or a scan, its author, licence and address stand under **Landmarks** in the editor and inside the print files. Keep them with the print. Only models are used whose licence allows changes and selling prints (CC0, CC BY, CC BY-SA). A print with a CC BY-SA model has to be passed on under the same licence.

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
| The outline of a country, a region or a national park | [Nominatim](https://nominatim.org), asked once for each | the map without its border |
| Which country a map lies in, to suggest its flag | [Nominatim](https://nominatim.org), asked with a rounded position | pick the flag from the list |
| Which country a visitor is in, to show its ready maps first | [OpenFreeMap](https://openfreemap.org), whose answer names the country it was called from | the clock and the languages of the browser |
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

- In Slovak, new maps write the distance with a comma and the date as 5. 4. 2026 on the frame. **Text** has a setting for it. A map from a link stays the way its author made it.
- Where a mountain has two local names, as on the border with Poland, a new map gets the Slovak one, or else the Czech one. **Names** offers other languages.
- The names of the parts in the 3MF, the STL files and the note that comes with them are in the language of the page.
- The search knows about 900 Slovak names of places that the map services don't know or list too low, such as Viedeň for Vienna. `node scripts/places.mjs sk` writes this list from OpenStreetMap.
- The guide for Claude, the MCP server and the small credit line on the back of a print are in English only.

All Slovak texts are in [`src/lang/sk.js`](src/lang/sk.js): the English text on the left, the Slovak one on the right. `node test/lang.mjs` shows every text that has no translation yet. For another language, copy that file, for example to `de.js`, translate the right side and add the language to `LANGS` in [`src/ui/lang.js`](src/ui/lang.js). The switch in the bar goes back and forth between two languages, so a third one also needs a small menu there.

## The ready maps

They are in `assets/ready`: for every country a list with what stands on the cards (`sk.json`), a list with the designs (`sk-maps.json`) and a folder with the pictures. A design is the same text that stands behind `#d=` in a link to a map. So finish a map in the editor, copy its link and put that text into the list. The order of the list is the order on the page. [`src/ui/lands.js`](src/ui/lands.js) holds the countries and the number of maps in each, and `node test/ready.mjs` says whether something is missing.

A link that ends in `#popular=cz` opens the maps of a country, `#ready=sk-rysy` opens one map.

Trails come from OpenStreetMap. Courses of races follow what the organisers have published, street by street, so a corner can be off, and a course can change from year to year. The names of races belong to their organisers, and some marked trails are trade marks. So a ready map is named after its town and its way, such as "Berlin, 42.2 km", and whoever ran there writes on the own piece what they like. `node test/ready.mjs` finds such a name when one slips in. Before you sell maps with the name of a race, ask the organiser.

The shape of a building can belong to somebody too, for example to its architect until 70 years after their death. Seven such buildings are not among the ready maps. Look at a building before you print it for somebody else.

## The guided walks

**How it works**, on the start page and in the editor, offers walks through the real page: a ring shows the control, a small card says what it is for, and you press it yourself or let the page do it. **How it was made** below every example does the same for that map, from the run or the place to the finished piece. A link that ends in `#guide` opens the window, `#guide=ultra` starts one of its walks, and `#guide=tatry` shows how that example was made.

The walks are in [`src/ui/tours.js`](src/ui/tours.js). The examples need no work: the page compares the first map of their run or place with the finished design and turns every difference into a step, so a new example has its walk at once. The recorded runs that people can try are in `assets/runs`, the pictures of the window in `assets/walks`. After a change in the editor, `node test/tour.mjs` says whether a walk points at something that is gone.

## What is where

| Folder | What it holds |
| --- | --- |
| `index.html`, `style.css`, `config.js` | the page, its look and its settings |
| `src/core` | the engine that makes the models; the website and the Claude server share it |
| `src/ui` | the editor, the map and the 3D view |
| `src/lang` | the Slovak texts and the Slovak names of places |
| `mcp` | the server for Claude and the two files made from it: the extension and the package for `npx` |
| `assets`, `vendor` | letters, example pictures, the ready maps, recorded runs to try, and libraries made by others |
| `scripts` | local server, the scripts that build `llms.txt`, the files for Claude, the letter files and the list of Slovak names |
| `test` | tests and example run files |

The folders, the commands and the stored settings keep the working name `trailtile` on purpose: maps that people have saved, links they have shared and the connection to Claude depend on it.

After a change, run `npm test` in this folder (about five minutes, needs the internet). If `config.js` or the words for Claude changed, also run `node scripts/llms.mjs`; PrintForge's own tests tell you when it was forgotten. The two files for Claude are packed fresh whenever PrintForge is built. `npm run build` makes them here, for Zdoláno alone.

The page was tried in Chrome and Firefox on Windows, also in the size of a phone. Safari, iPhones and Android phones have not been tried on real devices yet.

## Licence

No licence is chosen yet for the code in this folder, so others may look at it but not reuse it. If you want to allow that, add a `LICENSE` file; GitHub offers the common ones. Parts made by others keep their own licences, listed in [`vendor/README.md`](vendor/README.md).
