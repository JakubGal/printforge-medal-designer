# Trailtile

[English](README.md) | [Otvoriť Trailtile](https://jakubgal.github.io/printforge-medal-designer/workspaces/trailtile/) | jedno zo štúdií [PrintForge](../../README.md)

Webová stránka, ktorá z behu, túry, mesta, jednej budovy alebo ľubovoľného miesta vytvorí 3D mapu pre 3D tlačiareň. Nahrajte beh alebo nakreslite trasu, vyberte štýl, farby a rám, prezrite si mapu v 3D zo všetkých strán a stiahnite si súbor na tlač.

![Úprava mapy s behom cez Prahu](docs/editor-sk.jpg)

| | | | |
| --- | --- | --- | --- |
| ![Rysy, hory](assets/examples/tatry-comma.webp) | ![Praha, mesto s budovami](assets/examples/praha-comma.webp) | ![Tre Cime, plagát](assets/examples/trecime-comma.webp) | ![Manhattan, nočné mesto](assets/examples/manhattan-comma.webp) |
| ![Grand Canyon, farby púšte](assets/examples/canyon-comma.webp) | ![Yr Wyddfa, vrstvy na sebe](assets/examples/snowdon-comma.webp) | ![Praha, Staré Město pre živicovú tlačiareň](assets/examples/oldtown-comma.webp) | ![Dóm svätej Alžbety v Košiciach, jedna budova zblízka](assets/examples/dom-comma.webp) |

Je to statická stránka: nepotrebuje program na serveri, databázu, účet ani kľúč. Všetko vypočíta prehliadač návštevníka. Súbor s nahraným behom sa nikam neposiela. Mapové služby vidia iba to, ktorá oblasť sa načítava, a pri nakreslenej trase aj jej body.

## Čo stránka dokáže

- **Trasa:** nahrajte beh (GPX, FIT, TCX, KML, KMZ, GeoJSON alebo ZIP s takým súborom), nakreslite trasu po skutočných cestách, vyberte značenú trasu alebo ukážte miesto bez trasy. Vzdialenosť, prevýšenie, čas a dátum sú zo súboru a dajú sa prepísať, napríklad na oficiálnych 42,195 km maratónu. Štart a cieľ sa dajú skryť, na mape aj v každom odkaze na ňu.
- **Nemáte súbor?** Vyberte svoju aplikáciu alebo hodinky. Stránka otvorí správne miesto na ich webe a ukáže, kam kliknúť. Pozná ich 21, napríklad Strava, Garmin Connect, Polar, Suunto, COROS, Apple Watch a Samsung Health. Prihlasujete sa priamo u nich, táto stránka vaše heslo nikdy nevidí.
- **Vzhľad:** päť štýlov (hory, mesto, vrstvy, origami, iba čiara), 16 sád farieb a každá farba aj samostatne.
- **Budovy:** kliknite na ktorúkoľvek budovu a dajte jej vlastnú farbu a názov, zväčšite ju alebo ju vynechajte. Mapa pamiatok to pri známych stavbách urobí sama. Mapa môže ukázať aj jediný dom, najmenej 10 metrov na šírku; domy majú vtedy strechy, okná a komíny a okolo nich sú stromy, schody a múry.
- **Známe stavby tak, ako naozaj vyzerajú:** ak niekto vytvoril voľný 3D model budovy, stránka ho nájde sama, postaví ho na jej pôdorys a pripraví na tlač. Veľké kostoly a hrady v Bratislave a Prahe a ďalšie hrady na západnom Slovensku sú z oficiálnych 3D skenov a domy na Slovensku a v Česku majú zmerané výšky. Všetky ostatné budovy vznikajú z mapy: majú skutočný pôdorys a, ak ich mapa pozná, aj skutočnú výšku a strechu. Okná nepozná ani sken, ani mapa, preto sú dokreslené tam, kde okná zvyčajne bývajú.
- **Názvy:** stránka ponúkne vrchy, mestá, chaty a jazerá. Každý názov môžete vypnúť, posunúť alebo premenovať a pridať vlastné.
- **Rám:** hexagón, kruh, štvorec alebo plagát s názvom, druhým riadkom, údajmi o behu, všetkými ročníkmi preteku, ktorý ste bežali viackrát, a s vlajkou. Vlajok je 60 a znaky na nich sú zjednodušené tak, aby sa dali vytlačiť. Ak sú farby vlajky podobné farbám mapy, použije ich filamenty, inak má vlastné.
- **Tlač:** 60 až 340 mm, štandardné, jemné alebo živicové detaily, otvor na klinec, magnety alebo stojan na stôl, osobné venovanie na zadnej strane, cena a čas tlače. Potom si stiahnete 3MF so všetkými farbami, súbory STL alebo obrázok.
- **Hotový výtlačok:** prehliadač mapu rozkrája na vrstvy a ukáže ju ako fotku hotového výtlačku, s každou vrstvou a čiarou. Posúvačom vidíte, ako rastie, a obrázok sa dá uložiť.

  ![Mapa dómu ako hotový výtlačok](docs/printed.jpg)
- **Návod:** 30-sekundové video na úvodnej stránke ukáže celý postup od behu po súbor na tlač.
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

- **Ceny sú iba príklady.** Pred prijímaním objednávok si nastavte vlastné. Cena sa skladá zo základnej sumy, gramov filamentu, hodín tlače a počtu farieb. Štandardné, jemné aj živicové detaily majú vlastné sadzby.
- **Objednávky:** ak vyplníte `orderEmail`, návštevníci uvidia tlačidlo „Objednať e-mailom“. Otvorí im poštu s údajmi o mape a s odkazom, ktorý otvorí presne ich mapu. Adresa je potom verejná. Kým je políčko prázdne, návštevníci si môžu súbory stiahnuť alebo skopírovať odkaz.
- Stránka neprijíma platby.

## Štandardné, jemné a živicové detaily

| | Štandardné | Jemné | Živica |
| --- | --- | --- | --- |
| Tlačiareň | tryska 0,4 mm | tryska 0,2 mm | živicová (SLA) tlačiareň a na farebné diely tryska |
| Vrstvy | 0,2 mm | 0,12 mm | 0,05 mm |
| Najtenšia čiara písma | 0,8 mm | 0,42 mm | 0,3 mm |
| Hodia sa na | hory, veľké mapy | mestá, malé mapy | historické centrá, jednotlivé budovy |
| Rysy, 250 mm, 10 farieb | 19 h, 380 g | 102 h, 630 g | |
| Praha, 250 mm, 8 farieb | 13 h, 190 g | 57 h, 270 g | |
| Praha, Staré Město, 200 mm | | | 4 h, 55 ml živice, 76 g filamentu |
| Dóm svätej Alžbety v Košiciach, šírka 120 m | 200 mm: 13 h, 280 g | 160 mm: 51 h, 310 g | 120 mm: 3 h, 53 ml, 30 g |

3D pohľad ukazuje to, čo zvolená tlačiareň dokáže vytlačiť. Menšie veci sú rozšírené alebo vynechané, takže náhľad a výtlačok sa zhodujú. Karta **Tlač** ukáže to isté miesto vo všetkých úrovniach vedľa seba.

**Živicová mapa vzniká na dvoch tlačiarňach.** Samotná mapa sa vytlačí jednou farbou na živicovej tlačiarni, so strechami, vežami a jednotlivými oknami. Trasa, voda, parky a označené budovy sa vytlačia na bežnej tlačiarni, každé vo svojej farbe, vložia sa do priehlbní v mape a prilepia. Okolo každého dielu je medzera 0,15 mm, na karte **Tlač** sa dá zmeniť. V ZIP-e je aj malá skúška, ktorá ukáže, čo potrebujú vaše dve tlačiarne, a plán, kam ktorý diel patrí. Mapa väčšia ako platňa živicovej tlačiarne sa rozdelí na časti.

**Zblízka stoja farby čas.** Steny a strechy sú vtedy vedľa seba takmer v každej vrstve, takže tlačiareň vymieňa filament aj niekoľko stoviek ráz. Stránka ponúkne vytlačiť oboje jednou farbou, čo trvá menej ako polovicu času.

Časy sú odhady pre tlačiarne Bambu Lab (A2L pre štandardné, H2S pre jemné detaily) s výplňou 10 %. V 26 porovnaniach s programom Bambu Studio sa líšili asi o 5 %, pozri [`test/README.md`](test/README.md) (po anglicky). Iné tlačiarne potrebujú iný čas.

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

Ak je budova zo skutočného 3D modelu alebo skenu, jeho autor, licencia a adresa sú pri mape na karte **Vzhľad** a priamo v súboroch na tlač. Nechajte ich pri výtlačku. Stránka použije len modely, ktorých licencia dovoľuje úpravy aj predaj výtlačkov (CC0, CC BY, CC BY-SA). Výtlačok s modelom CC BY-SA treba šíriť pod rovnakou licenciou.

Aj namerané výšky, strechy a skeny sú otvorené dáta, všetky s licenciou CC BY 4.0. Stránka ich oreže na mapu, vyhladí a prevedie na tvary, ktoré sa dajú vytlačiť:

- Slovensko, výšky budov: [3D stavby ZBGIS](https://www.skgeodesy.sk/geoportal/inspire/udaje-stiahnutie/), © GKÚ Bratislava, ÚGKK SR, 2026
- Slovensko, strechy a terén: [DMP 1.0 a DMR 5.0](https://www.skgeodesy.sk/geoportal/zbgis/lls/poskytovanie/), © ÚGKK SR, 2023, výškové dlaždice [Freemap Slovakia](https://www.freemap.sk)
- Bratislava a štrnásť slovenských hradov a pamiatok: [letecké laserové skenovanie](https://www.skgeodesy.sk/geoportal/zbgis/lls/poskytovanie/) z rokov 2025 a 2018, © ÚGKK SR
- Česko: [DMP OK a DMR 5G](https://www.cuzk.gov.cz/Predpisy/Podminky-poskytovani-prostor-dat-a-sitovych-sluzeb/Podminky-poskytovani-prostorovych-dat-CUZK.aspx), © ČÚZK, 2025
- Praha: [Fotorealistický 3D model Prahy 2023](https://geoportalpraha.cz/data-a-sluzby/otevrena-data), datový podklad © IPR Praha

## Služby, ktoré stránka používa

Všetky sú zadarmo a nepotrebujú kľúč. Prevádzkujú ich dobrovoľníci alebo malé firmy, preto ich používajte s mierou. Ak čakáte veľa návštevníkov, prečítajte si ich pravidlá alebo si spustite vlastné kópie.

| Na čo | Služba | Ak nefunguje |
| --- | --- | --- |
| Mapa: ulice, budovy, voda, lesy, názvy | [OpenFreeMap](https://openfreemap.org) | nové mapy sa nedajú vytvoriť |
| Jednotlivé domy s časťami, strechami a názvami, stromy a na blízkych mapách aj zem okolo domov | [Overpass od Private.coffee](https://overpass.private.coffee), potom [ovp.dresel.systems](https://ovp.dresel.systems) | [Overture Maps](https://overturemaps.org): tie isté domy bez stromov, trávnikov a schodov |
| Výšky | [Mapterhorn](https://mapterhorn.com) | [Terrain Tiles na AWS](https://registry.opendata.aws/terrain-tiles/) |
| Vyhľadávanie | [Photon](https://photon.komoot.io) | [Nominatim](https://nominatim.org), iba celé názvy |
| Krajina, v ktorej mapa leží, kvôli návrhu vlajky | [Nominatim](https://nominatim.org), dostane iba zaokrúhlenú polohu | vyberte vlajku zo zoznamu |
| Trasy po cestách | [Valhalla](https://valhalla.openstreetmap.de) | [BRouter](https://brouter.de), potom [OSRM](https://project-osrm.org) |
| Značené trasy | [Waymarked Trails](https://hiking.waymarkedtrails.org) | nakreslite trasu ručne |
| Skutočné 3D modely známych budov | [3D Model Repository](https://3dmr.eu), [Objaverse](https://huggingface.co/datasets/allenai/objaverse) na Hugging Face, [Wikimedia Commons](https://commons.wikimedia.org) | budova vznikne z mapy |
| Odkazy na ďalšie modely budovy | [Sketchfab](https://sketchfab.com), na stiahnutie treba účet | bez odkazov |
| Zmerané výšky, strechy a terén blízkych máp na Slovensku | [ÚGKK SR](https://www.skgeodesy.sk), čiastočne cez [Freemap Slovakia](https://www.freemap.sk) | výšky z mapy |
| To isté v Česku | [ČÚZK](https://www.cuzk.gov.cz) a v Prahe [3D model mesta](https://geoportalpraha.cz) | výšky z mapy |

Domy sú z dát OpenStreetMap (ODbL), aj tie od Overture Maps. Overture k nim pridáva domy a výšky, ktoré Microsoft rozpoznal na leteckých snímkach (ODbL), a v niektorých krajinách domy od firiem Esri, Google a ďalších (CC BY 4.0, [celý zoznam](https://docs.overturemaps.org/attribution/)). Mapa širšia ako 3 km sa najprv pýta Overture, aby šetrila dva malé servery.

Tieto servery vidia, ktorá oblasť sa načítava. Private.coffee uchováva [skrátenú adresu najviac dva dni](https://overpass.private.coffee/), ovp.dresel.systems uchováva adresu aj otázku 14 dní. Oba dovoľujú aj komerčné použitie a Private.coffee takéto projekty prosí, aby zvážili príspevok. Freemap Slovakia prosí väčšie projekty, [aby sa mu pred použitím jeho dlaždíc ozvali](https://wiki.openstreetmap.org/wiki/Freemap_Slovakia).

## Jazyky

Stránka sa otvorí po slovensky, ak je v galérii PrintForge zvolená slovenčina alebo čeština, alebo ak tam nie je zvolené nič a na jeden z týchto jazykov je nastavený prehliadač. Inak sa otvorí po anglicky. Prepínač v hornej lište to zmení a prehliadač si voľbu zapamätá. Odkaz s `?lang=sk` alebo `?lang=en` otvorí stránku vždy v danom jazyku.

- V slovenčine majú nové mapy na ráme vzdialenosť s čiarkou a dátum v tvare 5. 4. 2026. Na karte **Rám** sa to dá zmeniť. Mapa z odkazu zostane taká, akú ju autor vytvoril.
- Ak má vrch dva miestne názvy, napríklad na hranici s Poľskom, nová mapa použije slovenský, prípadne český. Iný jazyk názvov vyberiete na karte **Názvy**.
- Po slovensky sú aj názvy častí v súbore 3MF, súbory STL a návod, ktorý je pri nich.
- Vyhľadávanie pozná približne 900 slovenských názvov, ktoré mapové služby nepoznajú alebo ich ponúkajú až na ďalších miestach, napríklad Viedeň, Krakov alebo Benátky.
- Po anglicky zostáva návod pre Claude, server MCP a malý riadok o zdroji máp na zadnej strane výtlačku.

Všetky slovenské texty sú v súbore [`src/lang/sk.js`](src/lang/sk.js): vľavo anglický text, vpravo slovenský. Ak vám nejaké slovo nesedí, prepíšte ho tam. Keď pribudne nový anglický text, `node test/lang.mjs` ukáže, čo treba preložiť.

## Videonávod

Tlačidlo **Ako to funguje** na úvodnej stránke a pri úprave mapy otvorí 30-sekundové video so zvukom, od behu po súbor na tlač. Je v oboch jazykoch a telefóny dostanú verziu na výšku. Dá sa pozerať aj bez zvuku: slová sú v obraze a okno ich ukáže aj ako text. Pri úprave mapy ho tlačidlo s trojuholníkom spustí od časti o otvorenej karte. Odkaz zakončený na `#guide` ho otvorí priamo. Súbory sú v priečinku `assets/guide` a načítajú sa, až keď si návštevník video spustí.

Skript nakrúca skutočnú stránku a sám skladá hudbu, preto sa po zmene dá video vyrobiť znova. Potrebujete Chrome, [ffmpeg](https://ffmpeg.org) a Python s knižnicami numpy a scipy.

```
node scripts/film/film.mjs draft wide30-sk
node scripts/film/film.mjs all wide30-sk --again
node scripts/film/film.mjs page
```

`draft` je rýchly náhľad: do priečinka `reels` vedľa tohto priečinka uloží hárok s dvoma malými obrázkami na každú sekundu. `all` video nakrúti a zostrihá, čo trvá asi štvrť hodiny; bez `--again` nakrúti iba to, čo chýba. `page` povie stránke o nových videách. Sú štyri:

| Video | Na čo je | Jazyky |
|---|---|---|
| `wide30` | návod na počítači | `-en`, `-sk` |
| `reel30` | návod na telefóne a video na Instagram | `-en`, `-sk`, `-cs` |
| `reel10` | 10-sekundové video, ktorého koniec nadväzuje na začiatok | `-en`, `-sk`, `-cs` |
| `teaser` | malý nemý obrázok na úvodnej stránke | `-en`, `-sk` |

Videá na výšku a obálka ku každému sú aj v priečinku `reels`. S `--no-voice` sú bez hlasu, s `--hook 2` sa začnú inými slovami. Poradie záberov a všetky slová sú v súbore [`scripts/film/story.mjs`](scripts/film/story.mjs); po zmene v ňom stačí `film.mjs cut reel30-sk`. Čo sa deje v jednotlivých záberoch, je v súbore [`scripts/film/shots.mjs`](scripts/film/shots.mjs). Ak návod nechcete, napíšte do súboru `src/ui/guide-data.js` `export const GUIDE = null;`.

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

Po zmene spustite v tomto priečinku `npm test` (asi päť minút, potrebuje internet). Ak ste menili `config.js` alebo slová pre Claude, spustite aj `node scripts/llms.mjs`. Ak na to zabudnete, upozornia vás testy PrintForge. Súbory pre Claude sa balia nanovo pri každom zostavení PrintForge. Pre samotný Trailtile ich tu vytvorí `npm run build`.

## Licencia

Pre kód v tomto priečinku zatiaľ nie je zvolená licencia. Ostatní si ho teda môžu pozrieť, ale nie použiť. Ak im to chcete dovoliť, pridajte súbor `LICENSE`; GitHub ponúka tie najbežnejšie. Časti od iných autorov majú vlastné licencie, uvedené v súbore [`vendor/README.md`](vendor/README.md).
