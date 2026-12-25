# Trailtile

[English](README.md) | [Otvoriť Trailtile](https://jakubgal.github.io/printforge-medal-designer/workspaces/trailtile/) | jedno zo štúdií [PrintForge](../../README.md)

Webová stránka, ktorá z behu, túry, mesta alebo ľubovoľného miesta vytvorí 3D mapu pre 3D tlačiareň. Nahrajte beh alebo nakreslite trasu, vyberte štýl, farby a rám, prezrite si mapu v 3D zo všetkých strán a stiahnite si súbor na tlač.

![Úprava mapy s behom cez Prahu](docs/editor-sk.jpg)

| | | |
| --- | --- | --- |
| ![Rysy, hory](assets/examples/tatry-comma.webp) | ![Praha, mesto s budovami](assets/examples/praha-comma.webp) | ![Tre Cime, plagát](assets/examples/trecime-comma.webp) |
| ![Manhattan, nočné mesto](assets/examples/manhattan-comma.webp) | ![Grand Canyon, farby púšte](assets/examples/canyon-comma.webp) | ![Yr Wyddfa, vrstvy na sebe](assets/examples/snowdon-comma.webp) |

Je to statická stránka: nepotrebuje program na serveri, databázu, účet ani kľúč. Všetko vypočíta prehliadač návštevníka. Súbor s nahraným behom sa nikam neposiela. Mapové služby vidia iba to, ktorá oblasť sa načítava, a pri nakreslenej trase aj jej body.

## Čo stránka dokáže

- **Trasa:** nahrajte beh (GPX, FIT, TCX, KML, KMZ, GeoJSON alebo ZIP s takým súborom), nakreslite trasu po skutočných cestách, vyberte značenú trasu alebo ukážte miesto bez trasy. Vzdialenosť, prevýšenie, čas a dátum sú zo súboru a dajú sa prepísať, napríklad na oficiálnych 42,195 km maratónu.
- **Vzhľad:** päť štýlov (hory, mesto, vrstvy, origami, iba čiara), 16 sád farieb a každá farba aj samostatne.
- **Názvy:** stránka ponúkne vrchy, mestá, chaty a jazerá. Každý názov môžete vypnúť, posunúť alebo premenovať a pridať vlastné.
- **Rám:** hexagón, kruh, štvorec alebo plagát s názvom, druhým riadkom, údajmi o behu, všetkými ročníkmi preteku, ktorý ste bežali viackrát, a s vlajkou. Vlajok je 60 a znaky na nich sú zjednodušené tak, aby sa dali vytlačiť. Ak sú farby vlajky podobné farbám mapy, použije ich filamenty, inak má vlastné.
- **Tlač:** 60 až 340 mm, štandardné alebo jemné detaily, otvor na klinec, magnety alebo stojan na stôl, osobné venovanie na zadnej strane, cena a čas tlače. Potom si stiahnete 3MF so všetkými farbami, súbory STL alebo obrázok.
- **Návod:** video na úvodnej stránke ukáže celý postup od nahrania behu po súbor na tlač.
- **Jazyky:** slovenčina a angličtina. Prepínač je v hornej lište.

## Spustenie na vlastnom počítači

S celým PrintForge: v hlavnom priečinku spustite `pnpm run dev` a otvorte <http://127.0.0.1:4173/workspaces/trailtile/>.

Samotný Trailtile potrebuje iba [Node.js](https://nodejs.org) 20 alebo novší, nič sa neinštaluje ani nezostavuje: v tomto priečinku spustite `node scripts/serve.mjs` a otvorte <http://localhost:8321/>.

## Ako sa dostane na internet

Každý `push` do vetvy `main` zverejní PrintForge a s ním aj Trailtile na adrese <https://jakubgal.github.io/printforge-medal-designer/workspaces/trailtile/>. Skript `sync-static.mjs` v hlavnom priečinku skopíruje stránku, `assets`, `src` a `vendor` do priečinka `public` a zabalí dva súbory pre Claude. Testy, skripty a dokumenty zostávajú tu.

Túto adresu obsahujú `config.js`, `llms.txt` a súbory pre Claude. Ak sa stránka presťahuje, napríklad na vlastnú doménu, spustite v tomto priečinku tieto dva príkazy a zmeny uložte do repozitára:

```
node scripts/address.mjs https://www.example.com/workspaces/trailtile/
node scripts/llms.mjs
```

## Ceny a objednávky

Všetko, čo možno budete chcieť zmeniť, je v súbore [`config.js`](config.js).

- **Ceny sú iba príklady.** Pred prijímaním objednávok si nastavte vlastné. Cena sa skladá zo základnej sumy, gramov filamentu, hodín tlače a počtu farieb. Štandardné a jemné detaily majú vlastné sadzby.
- **Objednávky:** ak vyplníte `orderEmail`, návštevníci uvidia tlačidlo „Objednať e-mailom“. Otvorí im poštu s údajmi o mape a s odkazom, ktorý otvorí presne ich mapu. Adresa je potom verejná. Kým je políčko prázdne, návštevníci si môžu súbory stiahnuť alebo skopírovať odkaz.
- Stránka neprijíma platby.

## Štandardné a jemné detaily

| | Štandardné | Jemné |
| --- | --- | --- |
| Tryska | 0,4 mm | 0,2 mm |
| Vrstvy | 0,2 mm | 0,12 mm |
| Najtenšia čiara písma | 0,8 mm | 0,42 mm |
| Hodia sa na | hory, veľké mapy | mestá, malé mapy |
| Rysy, 250 mm, 10 farieb | 19 h, 380 g | 104 h, 640 g |
| Praha, 250 mm, 8 farieb | 13 h, 190 g | 57 h, 270 g |

3D pohľad ukazuje to, čo zvolená tryska dokáže vytlačiť. Menšie veci sú rozšírené alebo vynechané, takže náhľad a výtlačok sa zhodujú. Karta **Tlač** ukáže to isté miesto v oboch úrovniach vedľa seba.

Časy sú odhady pre tlačiarne Bambu Lab (A2L pre štandardné, H2S pre jemné detaily) s výplňou 10 %. V 16 porovnaniach s programom Bambu Studio sa líšili asi o 5 %, pozri [`test/README.md`](test/README.md) (po anglicky). Iné tlačiarne potrebujú iný čas.

## Použitie s Claude

GitHub Pages iba vydáva súbory, preto na ňom nemôže bežať server MCP. Ten je súčasťou tohto priečinka a beží na počítači toho, kto ho používa. Sú tri možnosti. Text na skopírovanie ukáže tlačidlo **Použiť Claude** na stránke.

| Kde | Ako |
| --- | --- |
| Ľubovoľný chat s Claude, ktorý vie otvárať webové stránky | „Prečítaj si `https://jakubgal.github.io/printforge-medal-designer/workspaces/trailtile/llms.txt` a vytvor mi 3D mapu: …“ Claude odpovie odkazom, ktorý otvorí hotovú mapu. |
| Claude Code | `claude mcp add --scope user trailtile -- npx -y https://jakubgal.github.io/printforge-medal-designer/workspaces/trailtile/mcp/trailtile.tgz` alebo z vlastnej kópie tohto priečinka `claude mcp add --scope user trailtile -- node "CELA/CESTA/K/mcp/server.mjs"` |
| Claude Desktop | Stiahnite si zo stránky rozšírenie (`mcp/trailtile.mcpb`), otvorte ho a zvoľte **Install**. |

So serverom vie Claude čítať súbory s behmi, hľadať miesta a značené trasy, vytvoriť a meniť mapu, pozrieť si jej obrázky a uložiť súbor na tlač. Server potrebuje iba Node.js. Návod pre Claude ([`llms.txt`](llms.txt)) je po anglicky, písať mu však môžete po slovensky.

## Ak výtlačky predávate

Mapy vznikajú z otvorených dát a ich autori žiadajú, aby boli uvedení. OpenStreetMap chce mať [uvedený zdroj na obale, na mieste predaja a podľa možnosti aj na výrobku](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines). Stránka ho vyryje na spodnú stranu, ak je na nej miesto, čo pri malých mapách neplatí vždy. Tento riadok priložte k zásielke a uveďte na stránke výrobku:

> Map by OpenMapTiles, data from OpenStreetMap (openstreetmap.org/copyright), heights from Mapterhorn (mapterhorn.com/attribution).

## Služby, ktoré stránka používa

Všetky sú zadarmo a nepotrebujú kľúč. Prevádzkujú ich dobrovoľníci alebo malé firmy, preto ich používajte s mierou. Ak čakáte veľa návštevníkov, prečítajte si ich pravidlá alebo si spustite vlastné kópie.

| Na čo | Služba | Ak nefunguje |
| --- | --- | --- |
| Mapa: ulice, budovy, voda, lesy, názvy | [OpenFreeMap](https://openfreemap.org) | nové mapy sa nedajú vytvoriť |
| Výšky | [Mapterhorn](https://mapterhorn.com) | [Terrain Tiles na AWS](https://registry.opendata.aws/terrain-tiles/) |
| Vyhľadávanie | [Photon](https://photon.komoot.io) | [Nominatim](https://nominatim.org), iba celé názvy |
| Krajina, v ktorej mapa leží, kvôli návrhu vlajky | [Nominatim](https://nominatim.org), dostane iba zaokrúhlenú polohu | vyberte vlajku zo zoznamu |
| Trasy po cestách | [Valhalla](https://valhalla.openstreetmap.de) | [BRouter](https://brouter.de), potom [OSRM](https://project-osrm.org) |
| Značené trasy | [Waymarked Trails](https://hiking.waymarkedtrails.org) | nakreslite trasu ručne |

## Jazyky

Stránka sa otvorí po slovensky, ak je v galérii PrintForge zvolená slovenčina alebo čeština, alebo ak tam nie je zvolené nič a na jeden z týchto jazykov je nastavený prehliadač. Inak sa otvorí po anglicky. Prepínač v hornej lište to zmení a prehliadač si voľbu zapamätá. Odkaz s `?lang=sk` alebo `?lang=en` otvorí stránku vždy v danom jazyku.

- V slovenčine majú nové mapy na ráme vzdialenosť s čiarkou a dátum v tvare 5. 4. 2026. Na karte **Rám** sa to dá zmeniť. Mapa z odkazu zostane taká, akú ju autor vytvoril.
- Ak má vrch dva miestne názvy, napríklad na hranici s Poľskom, nová mapa použije slovenský, prípadne český. Iný jazyk názvov vyberiete na karte **Názvy**.
- Po slovensky sú aj názvy častí v súbore 3MF, súbory STL a návod, ktorý je pri nich.
- Vyhľadávanie pozná približne 900 slovenských názvov, ktoré mapové služby nepoznajú alebo ich ponúkajú až na ďalších miestach, napríklad Viedeň, Krakov alebo Benátky.
- Po anglicky zostáva návod pre Claude, server MCP a malý riadok o zdroji máp na zadnej strane výtlačku.

Všetky slovenské texty sú v súbore [`src/lang/sk.js`](src/lang/sk.js): vľavo anglický text, vpravo slovenský. Ak vám nejaké slovo nesedí, prepíšte ho tam. Keď pribudne nový anglický text, `node test/lang.mjs` ukáže, čo treba preložiť.

## Videonávod

Tlačidlo **Ako to funguje** na úvodnej stránke otvorí video s celým postupom, od nahrania behu po súbor na tlač. Trvá asi tri minúty a existuje v oboch jazykoch. Telefóny dostanú verziu na výšku. Video nemá zvuk: slová sú v obraze a okno ich ukáže aj ako text. Pri úprave mapy ho tlačidlo s trojuholníkom spustí od časti o otvorenej karte. Odkaz zakončený na `#guide` ho otvorí priamo. Súbory sú v priečinku `assets/guide` (spolu 42 MB) a načítajú sa, až keď si návštevník video spustí.

Skript nakrúca skutočnú stránku, preto sa po zmene dá video vyrobiť znova. Potrebujete Chrome a [ffmpeg](https://ffmpeg.org).

```
node scripts/film/film.mjs draft wide-sk
node scripts/film/film.mjs parts wide-sk
node scripts/film/film.mjs join wide-sk
```

Potom spustite to isté s `tall-sk` pre telefóny a nakoniec `node scripts/film/film.mjs page`. Anglické verzie sa volajú `wide` a `tall`. Príkaz `draft` trvá niekoľko minút a do priečinka `film` vedľa tohto priečinka uloží obrázok ku každej vete, aby ste si ich mohli najprv pozrieť. Nakrúcanie trvá asi dvadsať minút na jednu verziu. Ak chcete nakrútiť znova iba niektoré časti, pridajte ich názvy, napríklad `parts wide-sk frame,print`, a potom spustite `join`. Dej je v súbore [`scripts/film/story.mjs`](scripts/film/story.mjs), slovenské vety v [`scripts/film/story-sk.mjs`](scripts/film/story-sk.mjs). Ak návod nechcete, napíšte do súboru `src/ui/guide-data.js` `export const GUIDE = null;`.

## Čo je kde

| Priečinok | Obsah |
| --- | --- |
| `index.html`, `style.css`, `config.js` | stránka, jej vzhľad a nastavenia |
| `src/core` | program, ktorý vytvára modely; používa ho stránka aj server pre Claude |
| `src/ui` | úprava mapy, mapa a 3D pohľad |
| `src/lang` | slovenské texty a slovenské názvy miest |
| `mcp` | server pre Claude a dva súbory, ktoré z neho vznikajú: rozšírenie a balík pre `npx` |
| `assets`, `vendor` | písma, obrázky príkladov, videonávod a knižnice iných autorov |
| `scripts` | miestny server, skripty, ktoré vytvárajú `llms.txt`, súbory pre Claude, písma a zoznam slovenských názvov, a `film`, ktorý nakrúca videonávod |
| `test` | testy a súbory s behmi na skúšku |

Po zmene spustite v tomto priečinku `npm test` (asi minútu, potrebuje internet). Ak ste menili `config.js` alebo slová pre Claude, spustite aj `node scripts/llms.mjs`. Ak na to zabudnete, upozornia vás testy PrintForge. Súbory pre Claude sa balia nanovo pri každom zostavení PrintForge. Pre samotný Trailtile ich tu vytvorí `npm run build`.

## Licencia

Pre kód v tomto priečinku zatiaľ nie je zvolená licencia. Ostatní si ho teda môžu pozrieť, ale nie použiť. Ak im to chcete dovoliť, pridajte súbor `LICENSE`; GitHub ponúka tie najbežnejšie. Časti od iných autorov majú vlastné licencie, uvedené v súbore [`vendor/README.md`](vendor/README.md).
