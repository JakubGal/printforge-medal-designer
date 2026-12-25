// Written by scripts/film/film.mjs: the files of the video guide in every language, its parts with their times, and its words.
export const GUIDE = {
 "en": {
  "wide": {
   "width": 1728,
   "height": 1080,
   "seconds": 169.7,
   "poster": "assets/guide/guide-wide.webp",
   "files": [
    [
     "assets/guide/guide-wide.mp4",
     "video/mp4"
    ]
   ],
   "at": {
    "start": 0,
    "upload": 2.8,
    "view": 8.47,
    "route": 17.23,
    "style": 35,
    "colours": 42.2,
    "frame": 60.47,
    "years": 77.1,
    "names": 88.53,
    "print": 102.4,
    "get": 115.93,
    "draw": 123.13,
    "trail": 143.2,
    "place": 150.93,
    "claude": 160.3,
    "end": 166.07
   },
   "lines": {
    "start": [],
    "upload": [
     "Upload the file from your watch or running app: GPX, FIT or TCX.",
     "It is read in your browser and is not sent anywhere."
    ],
    "view": [
     "Drag to turn the map, scroll to come closer.",
     "The buttons show it from above, close up or from the back."
    ],
    "route": [
     "Distance, climb, time and date come from the file. You can change them.",
     "Show more of the surroundings, or less.",
     "Turn the map and make the line thicker.",
     "Hide the start and finish, so nobody sees where you live.",
     "Undo takes back every step."
    ],
    "style": [
     "Choose a style: mountains, stacked layers, folded facets or just the line."
    ],
    "colours": [
     "Pick one of sixteen sets of colours.",
     "Or click any part of the map and give it your own colour.",
     "Say how many filaments your printer can hold.",
     "Make the mountains higher. Switch forests, lakes, streams and roads on or off."
    ],
    "frame": [
     "Hexagon, circle, square or poster.",
     "Type a name and a second line. Good names are suggested.",
     "Add a flag, choose the numbers and the letters."
    ],
    "years": [
     "Ran it every year? One frame can list all your times.",
     "Write a message on the back. Add a nail slot, magnets or a stand."
    ],
    "names": [
     "Choose how many names you want, or tick them one by one.",
     "Drag a name to move it.",
     "Add any place, or your own words."
    ],
    "print": [
     "From a fridge magnet to a wall piece. You always see the price and the time.",
     "Compare both levels of detail on your own map.",
     "Fine detail shows the smallest things, but takes longer and costs more."
    ],
    "get": [
     "Download the file for a 3D printer.",
     "Or send the link to someone who prints it for you."
    ],
    "draw": [
     "No file? Draw the route on a map.",
     "Search for any place.",
     "Click along the way. The line follows real paths and streets.",
     "Close the loop with one click, or go back the same way.",
     "A city comes with its buildings, streets and parks."
    ],
    "trail": [
     "In the mountains you can take a marked trail."
    ],
    "place": [
     "No route at all? Choose any place, move it and turn it until it fits."
    ],
    "claude": [
     "Or tell Claude in one sentence what you want."
    ],
    "end": []
   }
  },
  "tall": {
   "width": 900,
   "height": 1750,
   "seconds": 163.5,
   "poster": "assets/guide/guide-tall.webp",
   "files": [
    [
     "assets/guide/guide-tall.mp4",
     "video/mp4"
    ]
   ],
   "at": {
    "start": 0,
    "upload": 2.8,
    "view": 8.27,
    "route": 16.47,
    "style": 32.9,
    "colours": 41.2,
    "frame": 58.37,
    "years": 74.5,
    "names": 86.23,
    "print": 99.27,
    "get": 112.8,
    "draw": 119.7,
    "trail": 138.97,
    "place": 145.23,
    "claude": 154.17,
    "end": 159.93
   },
   "lines": {
    "start": [],
    "upload": [
     "Upload the file from your watch or running app.",
     "It is read in your browser and is not sent anywhere."
    ],
    "view": [
     "Turn it with one finger, zoom with two.",
     "The buttons show it whole, close up or from the back."
    ],
    "route": [
     "Distance, climb, time and date come from the file.",
     "Show more of the surroundings, or less.",
     "Turn the map and make the line thicker.",
     "Hide the start and finish, so nobody sees where you live.",
     "Undo takes back every step."
    ],
    "style": [
     "Mountains, stacked layers, folded facets or just the line."
    ],
    "colours": [
     "Pick one of sixteen sets of colours.",
     "Or tap any part of the map and give it your own colour.",
     "Say how many filaments your printer can hold.",
     "Make the mountains higher. Switch things on or off."
    ],
    "frame": [
     "Hexagon, circle, square or poster.",
     "Type a name and a second line. Good names are suggested.",
     "Add a flag, choose the numbers and the letters."
    ],
    "years": [
     "Ran it every year? One frame can list all your times.",
     "Write a message on the back. Add magnets, a nail slot or a stand."
    ],
    "names": [
     "Choose how many names, or tick them one by one.",
     "Drag a name to move it.",
     "Add any place, or your own words."
    ],
    "print": [
     "From a magnet to a wall piece. You always see the price.",
     "Compare both levels of detail on your own map.",
     "Fine detail shows the smallest things, but costs more."
    ],
    "get": [
     "Download the file for a 3D printer.",
     "Or send the link to someone who prints it for you."
    ],
    "draw": [
     "No file? Draw the route on a map.",
     "Search for any place.",
     "Tap along the way. The line follows real paths and streets.",
     "Close the loop with one tap, or go back the same way.",
     "A city comes with its buildings, streets and parks."
    ],
    "trail": [
     "In the mountains you can take a marked trail."
    ],
    "place": [
     "No route at all? Choose any place and turn it until it fits."
    ],
    "claude": [
     "Or tell Claude in one sentence what you want."
    ],
    "end": []
   }
  },
  "teaser": {
   "width": 480,
   "height": 360,
   "poster": "assets/guide/teaser.webp",
   "files": [
    [
     "assets/guide/teaser.mp4",
     "video/mp4"
    ]
   ]
  },
  "parts": [
   {
    "id": "start",
    "title": "Start"
   },
   {
    "id": "upload",
    "title": "Upload a run"
   },
   {
    "id": "view",
    "title": "Turn it in 3D"
   },
   {
    "id": "route",
    "title": "Route and area"
   },
   {
    "id": "style",
    "title": "Styles"
   },
   {
    "id": "colours",
    "title": "Colours"
   },
   {
    "id": "frame",
    "title": "Shape, text, flag"
   },
   {
    "id": "years",
    "title": "Several years, message"
   },
   {
    "id": "names",
    "title": "Names on the map"
   },
   {
    "id": "print",
    "title": "Size, price, detail"
   },
   {
    "id": "get",
    "title": "Download or send"
   },
   {
    "id": "draw",
    "title": "Draw a route"
   },
   {
    "id": "trail",
    "title": "Take a marked trail"
   },
   {
    "id": "place",
    "title": "Any place, no route"
   },
   {
    "id": "claude",
    "title": "Ask Claude"
   },
   {
    "id": "end",
    "title": "Your turn"
   }
  ]
 },
 "sk": {
  "wide": {
   "width": 1728,
   "height": 1080,
   "seconds": 170.5,
   "poster": "assets/guide/guide-wide-sk.webp",
   "files": [
    [
     "assets/guide/guide-wide-sk.mp4",
     "video/mp4"
    ]
   ],
   "at": {
    "start": 0,
    "upload": 2.8,
    "view": 8.4,
    "route": 17.27,
    "style": 34.7,
    "colours": 41.93,
    "frame": 60.3,
    "years": 77.07,
    "names": 88.5,
    "print": 102.47,
    "get": 116.1,
    "draw": 123.3,
    "trail": 144.2,
    "place": 152.03,
    "claude": 161.17,
    "end": 166.9
   },
   "lines": {
    "start": [],
    "upload": [
     "Nahrajte súbor z hodiniek alebo bežeckej aplikácie: GPX, FIT alebo TCX.",
     "Číta sa vo vašom prehliadači a nikam sa neposiela."
    ],
    "view": [
     "Ťahaním mapu otáčate, kolieskom približujete.",
     "Tlačidlá ju ukážu zhora, zblízka alebo zozadu."
    ],
    "route": [
     "Vzdialenosť, prevýšenie, čas a dátum sú zo súboru. Môžete ich zmeniť.",
     "Ukážte viac alebo menej okolia.",
     "Otočte mapu a nastavte hrúbku čiary.",
     "Skryte štart a cieľ, aby nikto nevidel, kde bývate.",
     "Každý krok môžete vrátiť späť."
    ],
    "style": [
     "Vyberte si štýl: hory, vrstvy, origami alebo iba čiaru."
    ],
    "colours": [
     "Vyberte si zo šestnástich sád farieb.",
     "Alebo kliknite na niektorú časť mapy a dajte jej vlastnú farbu.",
     "Zadajte, koľko filamentov zvládne vaša tlačiareň.",
     "Zvýšte hory. Zapnite alebo vypnite lesy, jazerá, potoky a cesty."
    ],
    "frame": [
     "Hexagón, kruh, štvorec alebo plagát.",
     "Napíšte názov a druhý riadok. Vhodné názvy vám ponúkneme.",
     "Pridajte vlajku, vyberte údaje a písmo."
    ],
    "years": [
     "Bežíte túto trasu každý rok? Na jeden rám sa zmestia všetky časy.",
     "Na zadnú stranu napíšte venovanie. Pridajte otvor na klinec, magnety alebo stojan."
    ],
    "names": [
     "Zvoľte počet názvov alebo ich vyberte po jednom.",
     "Názov presuniete ťahaním.",
     "Pridajte ľubovoľné miesto alebo vlastný text."
    ],
    "print": [
     "Od magnetky na chladničku po obraz na stenu. Cenu aj čas tlače vidíte stále.",
     "Porovnajte obe úrovne detailov na vlastnej mape.",
     "Jemné detaily ukážu aj najmenšie veci, ale tlač trvá dlhšie a stojí viac."
    ],
    "get": [
     "Stiahnite si súbor pre 3D tlačiareň.",
     "Alebo pošlite odkaz niekomu, kto vám mapu vytlačí."
    ],
    "draw": [
     "Nemáte súbor? Nakreslite trasu na mape.",
     "Vyhľadajte ľubovoľné miesto.",
     "Klikajte po trase. Čiara vedie po skutočných cestách a uliciach.",
     "Okruh uzavriete jedným kliknutím. Alebo sa vráťte tou istou cestou.",
     "V meste nechýbajú budovy, ulice ani parky."
    ],
    "trail": [
     "V horách si môžete vybrať značenú trasu."
    ],
    "place": [
     "Bez trasy? Vyberte ľubovoľné miesto, mapu posuňte a otočte, ako sa vám páči."
    ],
    "claude": [
     "Alebo požiadajte Claude. Stačí jedna veta."
    ],
    "end": []
   }
  },
  "tall": {
   "width": 900,
   "height": 1750,
   "seconds": 164.4,
   "poster": "assets/guide/guide-tall-sk.webp",
   "files": [
    [
     "assets/guide/guide-tall-sk.mp4",
     "video/mp4"
    ]
   ],
   "at": {
    "start": 0,
    "upload": 2.8,
    "view": 8.2,
    "route": 16.1,
    "style": 32.27,
    "colours": 40.57,
    "frame": 58.1,
    "years": 74.37,
    "names": 86.07,
    "print": 99.23,
    "get": 112.77,
    "draw": 119.67,
    "trail": 139.83,
    "place": 146.1,
    "claude": 155.03,
    "end": 160.77
   },
   "lines": {
    "start": [],
    "upload": [
     "Nahrajte súbor z hodiniek alebo bežeckej aplikácie.",
     "Číta sa vo vašom prehliadači a nikam sa neposiela."
    ],
    "view": [
     "Jedným prstom mapu otáčate, dvoma približujete.",
     "Tlačidlá ju ukážu celú, zblízka alebo zozadu."
    ],
    "route": [
     "Vzdialenosť, prevýšenie, čas a dátum sú zo súboru.",
     "Ukážte viac alebo menej okolia.",
     "Otočte mapu a nastavte hrúbku čiary.",
     "Skryte štart a cieľ, aby nikto nevidel, kde bývate.",
     "Každý krok môžete vrátiť späť."
    ],
    "style": [
     "Hory, vrstvy, origami alebo iba čiara."
    ],
    "colours": [
     "Vyberte si zo šestnástich sád farieb.",
     "Alebo ťuknite na niektorú časť mapy a dajte jej vlastnú farbu.",
     "Zadajte, koľko filamentov zvládne vaša tlačiareň.",
     "Zvýšte hory. Zapnite alebo vypnite, čo chcete."
    ],
    "frame": [
     "Hexagón, kruh, štvorec alebo plagát.",
     "Napíšte názov a druhý riadok. Vhodné názvy vám ponúkneme.",
     "Pridajte vlajku, vyberte údaje a písmo."
    ],
    "years": [
     "Bežíte túto trasu každý rok? Na jeden rám sa zmestia všetky časy.",
     "Vzadu je miesto na venovanie, klinec, magnety či stojan."
    ],
    "names": [
     "Zvoľte počet názvov alebo ich vyberte po jednom.",
     "Názov presuniete ťahaním.",
     "Pridajte ľubovoľné miesto alebo vlastný text."
    ],
    "print": [
     "Od magnetky po obraz na stenu. Cenu vidíte stále.",
     "Porovnajte obe úrovne detailov na vlastnej mape.",
     "Jemné detaily ukážu aj najmenšie veci, ale stoja viac."
    ],
    "get": [
     "Stiahnite si súbor pre 3D tlačiareň.",
     "Alebo pošlite odkaz niekomu, kto vám mapu vytlačí."
    ],
    "draw": [
     "Nemáte súbor? Nakreslite trasu na mape.",
     "Vyhľadajte ľubovoľné miesto.",
     "Ťukajte po trase. Čiara vedie po skutočných cestách a uliciach.",
     "Okruh uzavriete jedným ťuknutím. Alebo sa vráťte tou istou cestou.",
     "V meste nechýbajú budovy, ulice ani parky."
    ],
    "trail": [
     "V horách si môžete vybrať značenú trasu."
    ],
    "place": [
     "Bez trasy? Vyberte ľubovoľné miesto a mapu otočte, ako sa vám páči."
    ],
    "claude": [
     "Alebo požiadajte Claude. Stačí jedna veta."
    ],
    "end": []
   }
  },
  "teaser": {
   "width": 480,
   "height": 360,
   "poster": "assets/guide/teaser-sk.webp",
   "files": [
    [
     "assets/guide/teaser-sk.mp4",
     "video/mp4"
    ]
   ]
  },
  "parts": [
   {
    "id": "start",
    "title": "Začiatok"
   },
   {
    "id": "upload",
    "title": "Nahrať beh"
   },
   {
    "id": "view",
    "title": "Otáčanie v 3D"
   },
   {
    "id": "route",
    "title": "Trasa a okolie"
   },
   {
    "id": "style",
    "title": "Štýly"
   },
   {
    "id": "colours",
    "title": "Farby"
   },
   {
    "id": "frame",
    "title": "Tvar, text, vlajka"
   },
   {
    "id": "years",
    "title": "Viac rokov, venovanie"
   },
   {
    "id": "names",
    "title": "Názvy na mape"
   },
   {
    "id": "print",
    "title": "Veľkosť, cena, detaily"
   },
   {
    "id": "get",
    "title": "Stiahnuť alebo poslať"
   },
   {
    "id": "draw",
    "title": "Nakresliť trasu"
   },
   {
    "id": "trail",
    "title": "Značená trasa"
   },
   {
    "id": "place",
    "title": "Miesto bez trasy"
   },
   {
    "id": "claude",
    "title": "Požiadať Claude"
   },
   {
    "id": "end",
    "title": "Ste na rade"
   }
  ]
 }
};
