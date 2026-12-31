// Writes llms.txt, the guide that any Claude (or another assistant) reads to make maps with links:  node scripts/llms.mjs [address of the site]
// With --check it writes nothing and only says whether the file is up to date.
import { readFile, writeFile } from 'node:fs/promises';
import { wordsNow } from '../src/core/words.js';
import { offered } from '../src/core/handmade.js';
import { CONFIG } from '../config.js';

offered.painting = !!CONFIG.painting; const WORDS = wordsNow(), hand = t => offered.painting ? t : '';      // hand: what is only said where painting by hand is offered
const args = process.argv.slice(2), online = args.find(a => !a.startsWith('--')) || CONFIG.site, site = (online || 'http://localhost:8321/').replace(/\/?$/, '/'), link = o => `${site}#${Object.entries(o).map(([k, v]) => `${k}=${encodeURIComponent(v).replace(/%7C/g, '|').replace(/%2C/g, ',').replace(/%3A/g, ':')}`).join('&')}`;
const row = ([k, w]) => `- \`${k}\`${w.list ? ' (several, separated by |)' : ''}: ${w.say}${w.of && !w.of.every(o => w.say.includes(o)) ? ` One of: ${w.of.join(', ')}.` : ''}`, pick = (...ks) => ks.map(k => row([k, WORDS[k]])).join('\n');
const used = [['via', 'way', 'trail', 'near', 'line', 'place', 'width', 'border', 'neighbours'], ['title', 'subtitle', 'km', 'climb', 'time', 'date', 'until', 'runs', 'frame', 'font', 'caps', 'facts', 'units', 'format', 'flag'], ['style', 'palette', 'colors', 'filaments', 'height', 'turn'], ['shape', 'size', 'tiles', 'detail', 'gap', 'printer', 'back', 'message'], ['names', 'count', 'hide', 'signs', 'lang'], ['trim'], ['mark', 'tourist'], offered.painting ? ['paint', 'paint_detail', 'paint_base'] : []], left = Object.keys(WORDS).filter(k => !used.flat().includes(k)); if (left.length) throw new Error(`llms.mjs does not mention: ${left.join(', ')}`);

const text = `# ${CONFIG.name}

> A website that turns a run, a hike, a city, a single building or any place into a 3D map for a 3D printer, with a frame that carries the name, distance, climb, time and date. You can make a finished map with nothing but a link.

If a person asks you for a 3D map, write a link like the ones below and give it to them. It opens the map in 3D in their browser, where they can turn it, change everything by hand and download the print file. You need no account, no key and no tool.

## How to write a link

\`${site}#\` followed by \`word=value\` pairs, joined with \`&\`. Several values are separated by \`|\`. Write special letters as they are or percent-encoded; always encode \`&\` as %26, \`#\` as %23, \`%\` as %25 and spaces as %20. Start with exactly one of \`via\`, \`trail\`, \`line\` or \`place\`. Everything else is optional and has good defaults.

- A hike there and back: ${link({ via: 'Štrbské Pleso|Rysy', way: 'return', title: 'Rysy', palette: 'meadow' })}
- A loop on a poster: ${link({ via: 'Rifugio Auronzo|Rifugio Lavaredo|Rifugio Locatelli|Malga Langalm', way: 'loop', near: 'Tre Cime di Lavaredo', title: 'Tre Cime', shape: 'poster', palette: 'riso' })}
- A marathon, with the official distance and the runner's time: ${link({ via: 'Brandenburger Tor|Alexanderplatz|Potsdamer Platz|Brandenburger Tor', near: 'Berlin', title: 'Berlin', km: '42.2', time: '3:58:12', date: '2026-09-27', style: 'city', detail: 'fine' })}
- A hike of several days, with the first and the last one: ${link({ via: 'Štrbské Pleso|Popradské pleso|Sliezsky dom|Zamkovského chata', title: 'Tatranská magistrála', date: '2026-08-03', until: '2026-08-05', palette: 'meadow' })}
- A city without a route: ${link({ place: 'Staroměstské náměstí, Praha', width: '2.2', title: 'Praha', style: 'city', detail: 'fine', palette: 'oldtown' })}
- An old town for a resin printer, with single windows: ${link({ place: 'Staroměstské náměstí, Praha', width: '1.1', title: 'Praha', style: 'city', detail: 'resin', size: '160' })}
- A country, whose land rises out of a flat plate: ${link({ place: 'Slovensko' })}
- One building close up, with a little of what stands around it: ${link({ place: 'Dóm svätej Alžbety, Košice', width: '0.12', title: 'Dóm svätej Alžbety', subtitle: 'Košice', style: 'city', detail: 'fine', shape: 'circle', size: '160' })}
- A tourist map, with the sights bigger than they are and their names: ${link({ place: 'Staroměstské náměstí, Praha', width: '2', title: 'Praha', style: 'city', detail: 'fine', tourist: '1.6' })}
- A mountain range as one large picture of seven hexagons that are printed one by one: ${link({ place: 'Gerlachovský štít', width: '20', title: 'Vysoké Tatry', tiles: 'flower7', size: '150' })}
- A city run with one building in its own colour: ${link({ via: 'Brandenburger Tor|Reichstag|Siegessäule', near: 'Berlin', title: 'Berlin', style: 'city', detail: 'fine', mark: 'Brandenburger Tor x2' })}
${hand(`- A summit that is printed in one dark colour and then painted by hand, with white peaks: ${link({ via: 'Štrbské Pleso|Rysy', way: 'return', title: 'Rysy', paint: 'snow' })}
- An old town, painted by hand in detail, every house in another colour: ${link({ place: 'Český Krumlov', width: '1.6', title: 'Český Krumlov', style: 'city', paint: 'story', paint_detail: 'fine' })}
`)}
## Ready maps

About 500 famous runs, hikes, walks, long trails and buildings are finished already, most of them in Slovakia, Czechia, Poland, Hungary, Austria and Germany. \`${site}#ready=ID\` opens one of them; the person only writes the name, the time and the date. All IDs with their names are in ${site}assets/ready/names.json. \`${site}#popular=sk\` shows the maps of a country: sk, cz, pl, hu, at, de or world. Look there first when somebody asks for a well-known race or summit, because its course is already the right one.

## What makes a good map

- Use local spellings and add the region or \`near\` when a name is common. If you know the coordinates, "lat,lon" is safest.
- Two to six places in \`via\` are usually enough; the line between them follows real paths. Add places where the route would otherwise take another way.
- A short title looks best. One with up to about 16 letters stands on one line of a 200 mm hexagon, a longer one gets smaller or takes two lines. It is never cut. \`frame=plate\` gives long titles and a second line more room.
- Mountains: \`style=relief\` with \`detail=standard\`. Cities: \`style=city\` with \`detail=fine\` and 1.5 to 4 km across, so houses stay visible. For a resin (SLA) printer: \`style=city\` with \`detail=resin\` and 1 to 2 km across, so that windows show.
- A country, a region or a national park: \`place\` alone is enough, the width, the border and the names of its towns come by themselves. With \`border=line\` the land around it is there as well, and the borders of the neighbouring countries.
- One building: \`place\` with its name and town, \`style=city\`, \`detail=fine\` or \`resin\`, and a \`width\` of about twice the building. The roofs, towers, trees and stairs around it come by themselves, and for many famous buildings a real 3D model.
${hand(`- For a present or a special race: \`paint\` has the print painted by hand afterwards. That costs the hours of a person, and every piece is a little different. The person can also take a brush on the page and paint on the map.
`)}- You can't see the result from a link, so tell the person what you chose and offer to change it. To change it, write the link again with other values.

## Words

### What the map shows
${pick(...used[0])}

### The frame
${pick(...used[1])}

### Look
${pick(...used[2])}

${hand(`### Painted by hand
${pick(...used[7])}

`)}### Piece
${pick(...used[3])}

### Buildings that stand out
${pick(...used[6])}

### Names on the map
${pick(...used[4])}

### Privacy
${pick(...used[5])}

## If the person has a recorded run

A link can't carry their file. They can drop the GPX, FIT or TCX file onto ${site} themselves; it is read in their browser and not sent anywhere. With Claude Code or Claude Desktop you can read the file yourself, see below.

## If you can use a browser

Open ${site} and run this on the page. Both functions wait until the map is ready and return a short text with its size, price, print time and colours. \`trailtile.link()\` returns a link that keeps every detail, also what the person changed by hand.

    await trailtile.make({ via: ['Štrbské Pleso', 'Rysy'], way: 'return', palette: 'meadow' })
    await trailtile.change({ title: 'Rysy 2026', hide: ['Satan'], size: 250 })
    trailtile.link()

## If you run on the person's computer (Claude Code, Claude Desktop)

An MCP server makes maps from words or from run files, shows you pictures of them and saves files for the printer. It runs on the person's computer and needs Node.js 20 or newer.

- Claude Code: \`claude mcp add --scope user zdolano -- ${online ? `npx -y ${site}mcp/trailtile.tgz` : 'node path/to/trailtile/mcp/server.mjs'}\`
- Claude Desktop: download ${site}mcp/trailtile.mcpb and open it.
`;
const file = new URL('../llms.txt', import.meta.url);
if (args.includes('--check')) { const same = (await readFile(file, 'utf8')).replace(/\r\n/g, '\n') === text; console.log(same ? 'llms.txt is up to date.' : 'llms.txt is old. Run: node scripts/llms.mjs'); process.exit(same ? 0 : 1); }
await writeFile(file, text); console.log(`llms.txt: ${text.length} characters`);
