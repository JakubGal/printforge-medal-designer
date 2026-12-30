# Zdoláno

[English](README.md) | [Otvoriť Zdoláno](https://jakubgal.github.io/printforge-medal-designer/workspaces/trailtile/) | jedno zo štúdií [PrintForge](../../README.md)

Webová stránka, ktorá z behu, túry, mesta, jednej budovy alebo ľubovoľného miesta vytvorí 3D mapu pre 3D tlačiareň. Napíšte miesto, nahrajte beh alebo nakreslite trasu. Prvá mapa je hotová za pár sekúnd. Zmeňte jej vzhľad, farby, texty a veľkosť, pozrite si ju doma na stene a potom si ju objednajte alebo si stiahnite súbor na tlač.

![Úprava mapy s behom cez Prahu](docs/editor-sk.jpg)

| | | | |
| --- | --- | --- | --- |
| ![Rysy, hory](assets/examples/tatry-comma.webp) | ![Praha, mesto s budovami](assets/examples/praha-comma.webp) | ![Tre Cime, plagát](assets/examples/trecime-comma.webp) | ![Manhattan, čierna a zlatá](assets/examples/manhattan-comma.webp) |
| ![Český Krumlov, mapa pamiatok](assets/examples/krumlov-comma.webp) | ![Yr Wyddfa, drevené vrstvy](assets/examples/snowdon-comma.webp) | ![Praha, Staré Město pre živicovú tlačiareň](assets/examples/oldtown-comma.webp) | ![Dóm svätej Alžbety v Košiciach, jedna budova zblízka](assets/examples/dom-comma.webp) |

Je to statická stránka: nepotrebuje program na serveri, databázu, účet ani kľúč. Všetko vypočíta prehliadač návštevníka. Súbor s nahraným behom sa nikam neposiela. Mapové služby vidia iba to, ktorá oblasť sa načítava, a pri nakreslenej trase aj jej body.

## Čo stránka dokáže

- **Trasa:** nahrajte beh (GPX, FIT, TCX, KML, KMZ, GeoJSON alebo ZIP s takým súborom), nakreslite trasu po skutočných cestách, vyberte značenú trasu alebo ukážte miesto bez trasy. Vzdialenosť, prevýšenie, čas a dátum sú zo súboru a dajú sa prepísať, napríklad na oficiálnych 42,195 km maratónu. Čo trvalo viac dní, má prvý a posledný deň, napríklad 3. – 8. 8. 2026; záznam z viacerých dní alebo samostatný súbor za každý deň ich doplní sám. Štart a cieľ sa dajú skryť, na mape aj v každom odkaze na ňu.
- **Hotové mapy:** okolo 500 dokončených máp známych behov, túr, ľahkých výletov, diaľkových trás a stavieb na Slovensku, v Česku, Poľsku, Maďarsku, Rakúsku, Nemecku a vo svete. Úvodná stránka ukáže najprv tie z krajiny návštevníka, na polohu sa nepýta, a ostatné krajiny sú na jedno kliknutie. Otvorte si jednu, dopíšte meno, čas a dátum a môžete ju objednať. Namiesto nakreslenej čiary sa dá vložiť aj vlastný záznam toho istého behu.
- **Nemáte súbor?** Vyberte svoju aplikáciu alebo hodinky. Stránka otvorí správne miesto na ich webe a ukáže, kam kliknúť. Pozná ich 21, napríklad Strava, Garmin Connect, Polar, Suunto, COROS, Apple Watch a Samsung Health. Prihlasujete sa priamo u nich, táto stránka vaše heslo nikdy nevidí.
- **Vzhľad:** 16 hotových vzhľadov a 28 paliet, ktoré vidíte priamo na svojej mape, päť spôsobov, ako nakresliť krajinu (hory, mesto, vrstvy, origami, iba čiara), a každá farba aj samostatne. Všetky sú skutočné filamenty, 32 cievok PLA od Bambu Lab, a všade, kde je zoznam farieb, pre vás aj pre toho, kto tlačí, má každá názov a číslo svojej cievky. V prírodných farbách sú vrcholy biele iba tam, kde býva sneh, a púšť začína v červených skalách a piesku.
- **Ručne maľované:** výtlačok je iba základ, v jednej farbe alebo vo farbách mapy, a zvyšok dokončí skutočný štetec. Stránka vymaľuje vašu mapu sama, ťah po ťahu, dvanástimi spôsobmi, od prvého snehu po starý atlas. Pre beh stačí rýchla maľba: pár ťahov na vrcholoch, výškach a trase. Podrobná je pre mestá: každá strecha a každé okno. Alebo vezmite štetec a maľujte po mape sami. Viac [nižšie](#ručne-maľované).

  ![Český Krumlov ako obrázok z rozprávkovej knihy](assets/home/painted-krumlov.webp)
- **Budovy:** kliknite na ktorúkoľvek budovu alebo si ju nájdite podľa názvu či adresy a dajte jej vlastnú farbu a názov, zväčšite ju alebo ju vynechajte. Mapa pamiatok to pri známych stavbách urobí sama. Mapa môže ukázať aj jediný dom, najmenej 10 metrov na šírku; domy majú vtedy strechy, okná a komíny a okolo nich sú stromy, schody a múry.
- **Známe stavby tak, ako naozaj vyzerajú:** ak niekto vytvoril voľný 3D model budovy, stránka ho nájde sama, postaví ho na jej pôdorys a pripraví na tlač. Veľké kostoly a hrady v Bratislave a Prahe a ďalšie hrady na západnom Slovensku sú z oficiálnych 3D skenov a domy na Slovensku a v Česku majú zmerané výšky. Všetky ostatné budovy vznikajú z mapy: majú skutočný pôdorys a, ak ich mapa pozná, aj skutočnú výšku a strechu. Okná nepozná ani sken, ani mapa, preto sú dokreslené tam, kde okná zvyčajne bývajú.
- **Štáty, regióny a národné parky:** stránka pozná ich obrys. Z rovného podkladu sa dvíha len samotné územie, alebo je hranica vystúpená čiara a okolo nej vidno aj susedov. Názvy dostanú najprv jeho vlastné mestá a vrchy. Zmestia sa aj najväčšie krajiny, na jeden diel alebo na viac dielov.
- **Názvy:** stránka ponúkne vrchy, mestá, chaty a jazerá. Každý názov môžete vypnúť, posunúť alebo premenovať a pridať vlastné.
- **Rám:** hexagón, kruh, štvorec alebo plagát s názvom, druhým riadkom, údajmi o behu, všetkými ročníkmi preteku, ktorý ste bežali viackrát, a s vlajkou. Vlajok je 60 a znaky na nich sú zjednodušené tak, aby sa dali vytlačiť. Ak sú farby vlajky podobné farbám mapy, použije ich filamenty, inak má vlastné.
- **Viac dielov:** jeden obraz môže mať až 19 šesťuholníkov alebo 25 štvorcov či plagátov. Každý diel sa tlačí samostatne a cesty, rieky aj hory pokračujú z jedného na druhý.
- **U vás doma:** mapa na stene v obývačke, v predsieni alebo na jednej veľkej stene, alebo na stole, v skutočnej veľkosti, cez deň aj večer, s ľubovoľnou farbou steny alebo na fotke vašej vlastnej steny. Jedným kliknutím k nej zavesíte aj mapy z košíka. Všetko potiahnite na svoje miesto, veľkosť otvorenej mapy zmeňte priamo tam a obrázok si uložte.
- **Košík:** odložte si viac máp, zaveste ich spolu na jednu stenu, potom ich objednajte, stiahnite si všetky súbory na tlač naraz alebo pošlite košík ako odkaz. Košík zostáva v prehliadači návštevníka.
- **Tlač:** od 50 mm až po podložku tlačiarne Bambu Lab H2S (šesťuholník 340 mm), štandardné, jemné alebo živicové detaily, otvor na klinec, magnety alebo stojan na stôl, osobné venovanie na zadnej strane, cena a čas tlače. Potom si stiahnete 3MF so všetkými farbami, súbory STL alebo obrázok.
- **Vaša tlačiareň:** vyberte svoju tlačiareň, jej trysky a filamenty, ktoré máte. Stránka povie, či sa mapa zmestí, jedným kliknutím ju prispôsobí a to isté urobí s každou novou mapou.
- **Hotový výtlačok:** prehliadač mapu rozkrája na vrstvy a ukáže ju ako fotku hotového výtlačku, s každou vrstvou a čiarou. Posúvačom vidíte, ako rastie, a obrázok sa dá uložiť.

  ![Mapa dómu ako hotový výtlačok](docs/printed.jpg)
- **Návod:** „Ako to funguje“ vás prevedie priamo stránkou, krok za krokom: beh v meste, ultra v horách, jedna budova, rodné mesto ako darček, ručne maľovaná mapa, viac dielov. „Ako vznikla“ ukáže to isté pri každej ukážke. Každý krok urobíte sami, alebo ho za vás urobí stránka.
- **Jazyky:** slovenčina a angličtina. Prepínač je v hornej lište.

## Spustenie na vlastnom počítači

S celým PrintForge: v hlavnom priečinku spustite `pnpm run dev` a otvorte <http://127.0.0.1:4173/workspaces/trailtile/>.

Samotné Zdoláno potrebuje iba [Node.js](https://nodejs.org) 20 alebo novší, nič sa neinštaluje ani nezostavuje: v tomto priečinku spustite `node scripts/serve.mjs` a otvorte <http://localhost:8321/>.

Pri takomto spustení netreba behy nahrávať. Na úvodnej stránke kliknite na **Strava**, **Garmin** alebo **Iné**: kým je postup na obrazovke, malý server sleduje priečinok Stiahnuté súbory a každý nový súbor s behom otvorí priamo na stránke. Vypnete to príkazom `node scripts/serve.mjs --no-downloads`. Stránka na internete do tohto priečinka vidieť nesmie; tam súbor vyberte alebo ho na stránku potiahnite.

## Ako sa dostane na internet

Každý `push` do vetvy `main` zverejní PrintForge a s ním aj Zdoláno na adrese <https://jakubgal.github.io/printforge-medal-designer/workspaces/trailtile/>. Skript `sync-static.mjs` v hlavnom priečinku skopíruje stránku, `assets`, `src` a `vendor` do priečinka `public` a zabalí dva súbory pre Claude. Testy, skripty a dokumenty zostávajú tu.

Túto adresu obsahujú `config.js`, `llms.txt` a súbory pre Claude. Ak sa stránka presťahuje, napríklad na vlastnú doménu, spustite v tomto priečinku tieto dva príkazy a zmeny uložte do repozitára:

```
node scripts/address.mjs https://www.example.com/workspaces/trailtile/
node scripts/llms.mjs
```

## Ceny a objednávky

Všetko, čo možno budete chcieť zmeniť, je v súbore [`config.js`](config.js).

- **Ceny sú iba príklady.** Pred prijímaním objednávok si nastavte vlastné. Cena sa skladá zo základnej sumy, gramov filamentu, hodín tlače a počtu farieb. Štandardné, jemné aj živicové detaily majú vlastné sadzby. Ručné maľovanie sa pripočíta navyše, za hodinu práce a sumou za farby (`hand`).
- **Objednávky:** ak vyplníte `orderEmail`, návštevníci uvidia tlačidlo „Objednať e-mailom“. Otvorí im poštu s údajmi o mape a s odkazom, ktorý otvorí presne ich mapu. Adresa je potom verejná. Kým je políčko prázdne, návštevníci si môžu súbory stiahnuť alebo skopírovať odkaz.
- Stránka neprijíma platby.

## Štandardné, jemné a živicové detaily

| | Štandardné | Jemné | Živica |
| --- | --- | --- | --- |
| Tlačiareň | tryska 0,4 mm | tryska 0,2 mm | živicová (SLA) tlačiareň a na farebné diely tryska |
| Vrstvy | 0,2 mm | 0,12 mm | 0,05 mm |
| Najtenšia čiara písma | 0,8 mm | 0,42 mm | 0,3 mm |
| Hodia sa na | hory, veľké mapy | mestá, malé mapy | historické centrá, jednotlivé budovy |
| Rysy, 250 mm, 7 farieb | 14 h, 320 g | 78 h, 490 g | |
| Praha, 250 mm, 6 farieb | 9 h, 170 g | 42 h, 220 g | |
| Praha, Staré Město, 200 mm | | | 11 h na oboch tlačiarňach, 56 ml živice, 77 g filamentu |
| Dóm svätej Alžbety v Košiciach, šírka 120 m, jedna farba | 200 mm: 4 h, 110 g | 160 mm: 7 h, 50 g | 120 mm: 3 h, 43 ml, 24 g |

3D pohľad ukazuje to, čo zvolená tlačiareň dokáže vytlačiť. Menšie veci sú rozšírené alebo vynechané, takže náhľad a výtlačok sa zhodujú. Časť **Kvalita** ukáže to isté miesto vo všetkých úrovniach vedľa seba.

**Živicová mapa vzniká na dvoch tlačiarňach.** Samotná mapa sa vytlačí jednou farbou na živicovej tlačiarni, so strechami, vežami a jednotlivými oknami. Trasa, voda, parky a označené budovy sa vytlačia na bežnej tlačiarni, každé vo svojej farbe, vložia sa do priehlbní v mape a prilepia. Okolo každého dielu je medzera 0,15 mm, v časti **Kvalita** sa dá zmeniť. V ZIP-e je aj malá skúška, ktorá ukáže, čo potrebujú vaše dve tlačiarne, a plán, kam ktorý diel patrí. Mapa väčšia ako platňa živicovej tlačiarne sa rozdelí na časti.

**Zblízka stoja farby čas.** Steny a strechy sú vtedy vedľa seba takmer v každej vrstve, takže tlačiareň vymieňa filament aj niekoľko stoviek ráz. Stránka ponúkne vytlačiť oboje jednou farbou, čo trvá menej ako polovicu času. Z rovnakého dôvodu má budova, ktorú označíte, zafarbenú iba strechu; celú budovu si môžete vybrať hneď vedľa.

Časy sú odhady pre tlačiarne Bambu Lab (A2L pre štandardné, H2S pre jemné detaily a pre najväčšie kusy) s výplňou 10 %. V 34 porovnaniach s programom Bambu Studio sa líšili najviac o 8 %, väčšinou do 5 %, pozri [`test/README.md`](test/README.md) (po anglicky). Iné tlačiarne potrebujú iný čas.

## Ručne maľované

Maľba vzniká presne pre mapu, ktorá je otvorená: program nájde hrebene, priehlbiny, lesy, strechy a steny a kladie jeden ťah za druhým tak, ako by to robil človek, od prvej riedkej vrstvy po posledné svetlo. Každý ťah má farbu, ktorá sa dá kúpiť, štetec, ktorý existuje, a šírku, ktorú ruka zvládne, a ostáva na tom, k čomu patrí.

- **Základ** sa pri väčšine z dvanástich spôsobov tlačí jednou farbou, čo je rýchlejšie a často lacnejšie než tlač vo viacerých farbách. Päť z nich sa dá použiť aj na mapu v jej vlastných farbách a „Svetlo a tieň“ je na ňu vždy.
- **Postup maľovania** je pre toho, kto drží štetec. Sú v ňom farby, štetce a všetko ostatné, čo treba, ako výtlačok pripraviť a ako mapa vyzerá po každom kroku. Dá sa vytlačiť a má aj mapu zhora ako predlohu.
- **Vlastný štetec** má štetec, pero, bodky, výplň pre celé strechy, steny alebo lúky a nástroj, ktorý nechá miesto bez farby. Ťahy sú súčasťou mapy, takže sú v jej odkaze, v košíku aj v postupe.
- **Hodiny a ceny sú odhad.** Čas maľovania sa počíta z dĺžky ťahov, počtu okien a výmen štetca, s rýchlosťami v súbore [`src/core/effort.js`](src/core/effort.js). Skôr než začnete prijímať objednávky, vymaľujte jednu mapu, pozrite sa na hodiny a opravte ich.
- **Farieb** je 38, z radu Vallejo Model Color, aj s číslami. Názvy a čísla sú od výrobcu. Farby na obrazovke nie sú zmerané: každá je zmiešaná z farieb filamentov na stránke podľa názvu farby, takže skutočná farba vyzerá trochu inak. Poslúžia aj farby iného výrobcu; zoznam je v súbore [`src/core/paints.js`](src/core/paints.js) a po kliknutí na farbu v editore si vyberiete inú.

Čo robí ktorý spôsob, je v súbore [`src/core/kinds.js`](src/core/kinds.js), pri každom pár riadkov.

## Použitie s Claude

GitHub Pages iba vydáva súbory, preto na ňom nemôže bežať server MCP. Ten je súčasťou tohto priečinka a beží na počítači toho, kto ho používa. Sú tri možnosti. Text na skopírovanie ukáže tlačidlo **Použiť Claude** na stránke.

| Kde | Ako |
| --- | --- |
| Ľubovoľný chat s Claude, ktorý vie otvárať webové stránky | „Prečítaj si `https://jakubgal.github.io/printforge-medal-designer/workspaces/trailtile/llms.txt` a vytvor mi 3D mapu: …“ Claude odpovie odkazom, ktorý otvorí hotovú mapu. |
| Claude Code | `claude mcp add --scope user zdolano -- npx -y https://jakubgal.github.io/printforge-medal-designer/workspaces/trailtile/mcp/trailtile.tgz` alebo z vlastnej kópie tohto priečinka `claude mcp add --scope user zdolano -- node "CELA/CESTA/K/mcp/server.mjs"` |
| Claude Desktop | Stiahnite si zo stránky rozšírenie (`mcp/trailtile.mcpb`), otvorte ho a zvoľte **Install**. |

So serverom vie Claude čítať súbory s behmi, hľadať miesta a značené trasy, vytvoriť a meniť mapu, pozrieť si jej obrázky a uložiť súbor na tlač. Server potrebuje iba Node.js. Návod pre Claude ([`llms.txt`](llms.txt)) je po anglicky, písať mu však môžete po slovensky.

## Ak výtlačky predávate

Mapy vznikajú z otvorených dát a ich autori žiadajú, aby boli uvedení. OpenStreetMap chce mať [uvedený zdroj na obale, na mieste predaja a podľa možnosti aj na výrobku](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines). Stránka ho vyryje na spodnú stranu, ak je na nej miesto, čo pri malých mapách neplatí vždy. Tento riadok priložte k zásielke a uveďte na stránke výrobku:

> Map by OpenMapTiles, data from OpenStreetMap (openstreetmap.org/copyright) and Overture Maps Foundation, heights from Mapterhorn (mapterhorn.com/attribution).

Ak je budova zo skutočného 3D modelu alebo skenu, jeho autor, licencia a adresa sú pri úprave mapy v časti **Pamiatky** a priamo v súboroch na tlač. Nechajte ich pri výtlačku. Stránka použije len modely, ktorých licencia dovoľuje úpravy aj predaj výtlačkov (CC0, CC BY, CC BY-SA). Výtlačok s modelom CC BY-SA treba šíriť pod rovnakou licenciou.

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
| Obrys štátu, regiónu alebo národného parku | [Nominatim](https://nominatim.org), pre každé územie jedna otázka | mapa bez hranice |
| Krajina, v ktorej mapa leží, kvôli návrhu vlajky | [Nominatim](https://nominatim.org), dostane iba zaokrúhlenú polohu | vyberte vlajku zo zoznamu |
| Krajina návštevníka, aby najprv videl jej hotové mapy | [OpenFreeMap](https://openfreemap.org), v odpovedi uvádza, z ktorej krajiny prišla otázka | hodiny a jazyky prehliadača |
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

- V slovenčine majú nové mapy na ráme vzdialenosť s čiarkou a dátum v tvare 5. 4. 2026. V časti **Texty** sa to dá zmeniť. Mapa z odkazu zostane taká, akú ju autor vytvoril.
- Ak má vrch dva miestne názvy, napríklad na hranici s Poľskom, nová mapa použije slovenský, prípadne český. Iný jazyk názvov vyberiete v časti **Názvy**.
- Po slovensky sú aj názvy častí v súbore 3MF, súbory STL a návod, ktorý je pri nich.
- Vyhľadávanie pozná približne 900 slovenských názvov, ktoré mapové služby nepoznajú alebo ich ponúkajú až na ďalších miestach, napríklad Viedeň, Krakov alebo Benátky.
- Po anglicky zostáva návod pre Claude, server MCP a malý riadok o zdroji máp na zadnej strane výtlačku.

Všetky slovenské texty sú v súbore [`src/lang/sk.js`](src/lang/sk.js): vľavo anglický text, vpravo slovenský. Ak vám nejaké slovo nesedí, prepíšte ho tam. Keď pribudne nový anglický text, `node test/lang.mjs` ukáže, čo treba preložiť.

## Hotové mapy

Sú v priečinku `assets/ready`: pre každú krajinu zoznam s textami na kartách (`sk.json`), zoznam s návrhmi (`sk-maps.json`) a priečinok s obrázkami. Návrh je ten istý text, ktorý je v odkaze na mapu za `#d=`. Stačí teda mapu dokončiť v editore, skopírovať jej odkaz a tento text vložiť do zoznamu. Poradie v zozname je aj poradím na stránke. Krajiny a počty máp sú v súbore [`src/ui/lands.js`](src/ui/lands.js) a `node test/ready.mjs` povie, či niečo nechýba.

Odkaz zakončený na `#popular=cz` otvorí mapy jednej krajiny, `#ready=sk-rysy` otvorí jednu mapu.

Turistické trasy sú z OpenStreetMap. Trate pretekov idú ulicu po ulici podľa toho, čo zverejnili organizátori, preto sa môžu v niektorom rohu líšiť, a trať sa môže z roka na rok zmeniť. Názvy pretekov patria ich organizátorom a niektoré značené trasy sú ochrannými známkami. Hotová mapa sa preto volá podľa mesta a trasy, napríklad „Berlín, 42,2 km“, a kto tam bežal, napíše si na svoj kus, čo chce. Ak sa taký názov medzi mapy predsa dostane, nájde ho `node test/ready.mjs`. Skôr než začnete predávať mapy s názvom pretekov, opýtajte sa organizátora.

Aj podoba stavby môže niekomu patriť, napríklad architektovi až do 70 rokov po jeho smrti. Sedem takých stavieb preto medzi hotovými mapami nie je. Skôr než stavbu vytlačíte pre niekoho iného, overte si to.

## Prehliadky priamo na stránke

**Ako to funguje** na úvodnej stránke aj pri úprave mapy ponúka prehliadky na skutočnej stránke: rámik ukáže, o čo ide, malá karta povie, na čo to je, a vy to stlačíte sami alebo to necháte na stránku. **Ako vznikla** pod každou ukážkou urobí to isté pre danú mapu, od behu alebo miesta až po hotový kus. Odkaz zakončený na `#guide` otvorí okno s ponukou, `#guide=ultra` spustí jednu z prehliadok a `#guide=tatry` ukáže, ako vznikla táto ukážka.

Prehliadky sú v súbore [`src/ui/tours.js`](src/ui/tours.js). S ukážkami nie je žiadna práca: stránka porovná prvú mapu behu alebo miesta s hotovým návrhom a z každého rozdielu urobí jeden krok, takže aj nová ukážka má hneď svoju prehliadku. Nahrané behy na vyskúšanie sú v priečinku `assets/runs`, obrázky do okna v priečinku `assets/walks`. Po zmene v editore `node test/tour.mjs` povie, či prehliadka neukazuje na niečo, čo už neexistuje.

## Čo je kde

| Priečinok | Obsah |
| --- | --- |
| `index.html`, `style.css`, `config.js` | stránka, jej vzhľad a nastavenia |
| `src/core` | program, ktorý vytvára modely; používa ho stránka aj server pre Claude |
| `src/ui` | úprava mapy, mapa a 3D pohľad |
| `src/lang` | slovenské texty a slovenské názvy miest |
| `mcp` | server pre Claude a dva súbory, ktoré z neho vznikajú: rozšírenie a balík pre `npx` |
| `assets`, `vendor` | písma, obrázky príkladov, hotové mapy, nahrané behy na vyskúšanie a knižnice iných autorov |
| `scripts` | miestny server, skripty, ktoré vytvárajú `llms.txt`, súbory pre Claude, písma a zoznam slovenských názvov |
| `test` | testy a súbory s behmi na skúšku |

Priečinky, príkazy a uložené nastavenia si zámerne nechávajú pracovný názov `trailtile`: závisia od neho uložené mapy, zdieľané odkazy aj pripojenie k programu Claude.

Po zmene spustite v tomto priečinku `npm test` (asi päť minút, potrebuje internet). Ak ste menili `config.js` alebo slová pre Claude, spustite aj `node scripts/llms.mjs`. Ak na to zabudnete, upozornia vás testy PrintForge. Súbory pre Claude sa balia nanovo pri každom zostavení PrintForge. Pre samotné Zdoláno ich tu vytvorí `npm run build`.

Stránka bola vyskúšaná v prehliadačoch Chrome a Firefox vo Windows, aj vo veľkosti telefónu. V Safari a na skutočných telefónoch s iOS a Androidom ešte skúšaná nebola.

## Licencia

Pre kód v tomto priečinku zatiaľ nie je zvolená licencia. Ostatní si ho teda môžu pozrieť, ale nie použiť. Ak im to chcete dovoliť, pridajte súbor `LICENSE`; GitHub ponúka tie najbežnejšie. Časti od iných autorov majú vlastné licencie, uvedené v súbore [`vendor/README.md`](vendor/README.md).
