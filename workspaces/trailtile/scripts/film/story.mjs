// What the films show, in which order, and every word in them: big words on the picture, the voice, the parts for the player on the site.
// Times are in beats: the music has 120 beats a minute, so a beat is half a second or 15 pictures, and every cut falls on one.
// A film is a list of cuts out of the shots in shots.mjs. New words, another hook or another order need no new filming, only `film.mjs cut`.
export const FPS = 30, BEAT = 15;
/** The address that every film ends with. A slash is where it may go on in the next line. */
export const SITE = 'jakubgal.github.io/printforge-medal-designer';

// ------------------------------------------------------------------ the films: [shot, from which beat of it, how many beats, how many times faster]
// The shot "tile" is one take of 8 beats: every film begins in its middle and ends with its first half, so the end runs into the beginning.
const LONG = [['tile', 4, 4], ['file', 0, 4], ['draw', 0, 3], ['rise', 0, 5], ['looks', 0, 3], ['city', 0, 5], ['tour', 0, 4], ['one', 0, 4], ['resin', 0, 4], ['glue', 0, 4], ['layers', 0, 8], ['done', 0, 4], ['get', 0, 4], ['tile', 0, 4]];
const SHORT = [['tile', 4, 3], ['rise', 0, 4], ['looks', 0, 3], ['one', 0, 2, 2], ['layers', 0, 4, 2], ['tile', 0, 4]];
export const FILMS = {
  reel30: { form: 'tall', cuts: LONG, words: 'long', langs: ['en', 'sk', 'cs'], site: 'guide-tall' },
  reel10: { form: 'tall', cuts: SHORT, words: 'short', langs: ['en', 'sk', 'cs'], loop: true },
  wide30: { form: 'wide', cuts: LONG, words: 'long', langs: ['en', 'sk'], site: 'guide-wide' },
  teaser: { form: 'wide', cuts: [['rise', 1, 4, 1, 1], ['looks', 0, 4, 1, 0.8], ['layers', 0, 4, 2, 1]], langs: ['en', 'sk'], site: 'teaser', small: [480, 360] },      // the small silent picture on the start page; the last number says which part of the wide picture it shows, 0 = left, 1 = right
};

// ------------------------------------------------------------------ the big words
// In Slovak and Czech the films say "ty", like people do on Instagram; the site itself says "vy".
// Three hooks for every film; the first one is in it, `film.mjs cut reel30-en --hook 2` takes the second. A slash is a new line. The voice says the same, or what stands behind the |.
export const HOOKS = {
  long: {
    en: ['Hang your run/on the wall', 'Stop screenshotting/your runs', 'Your run,/3D printed'],
    sk: ['Zaves si beh/na stenu', 'Beh si zaslúži/viac než snímku', 'Tvoj beh,/vytlačený v 3D'],
    cs: ['Pověs si běh/na zeď', 'Běh si zaslouží/víc než screenshot', 'Tvůj běh,/vytištěný ve 3D'],
  },
  short: {
    en: ['Don’t post your run./Print it.|Don’t post it. Print it.', 'Your run./On your wall.', 'From Strava/to your wall'],
    sk: ['Beh nezdieľaj./Vytlač si ho.|Nezdieľaj, vytlač!', 'Tvoj beh./Na tvojej stene.', 'Zo Stravy/na stenu'],
    cs: ['Běh nesdílej./Vytiskni si ho.|Nesdílej, vytiskni!', 'Tvůj běh./Na tvé zdi.', 'Ze Stravy/na zeď'],
  },
};
/** The words over a shot: [from beat, to beat, words] with the beats of the shot, and 'long' or 'short' behind them when they belong only to the films of 30 or 10 seconds. */
const RISE = { en: 'And the/mountains rise', sk: 'A hory/vyrastú', cs: 'A hory/vyrostou' };
export const WORDS = {
  file: [[0, 2, { en: 'Strava?/Garmin?', sk: 'Strava?/Garmin?', cs: 'Strava?/Garmin?' }], [2, 4, { en: 'It shows you/where to tap', sk: 'Ukáže ti,/kam ťuknúť', cs: 'Ukáže ti,/kam klepnout' }]],
  draw: [[0, 3, { en: 'Or draw/the route', sk: 'Alebo trasu/nakresli', cs: 'Nebo trasu/nakresli' }]],
  rise: [[1, 5, RISE, 'long'], [0, 2, { en: 'Your run from Strava/or Garmin', sk: 'Tvoj beh zo Stravy/alebo z Garminu', cs: 'Tvůj běh ze Stravy/nebo z Garminu' }, 'short'], [2, 4, RISE, 'short']],
  looks: [[0, 4, { en: 'New look,/one tap', sk: 'Iný vzhľad/jedným ťuknutím', cs: 'Jiný vzhled/jedním klepnutím' }]],
  city: [[0, 5, { en: 'Mark any/building', sk: 'Označ/ktorúkoľvek budovu', cs: 'Označ/kteroukoli budovu' }]],
  tour: [[0, 4, { en: 'Make landmarks/bigger', sk: 'Zväčši/pamiatky', cs: 'Zvětši/památky' }]],
  one: [[0, 4, { en: 'Or print/just one', sk: 'Alebo vytlač/len jednu', cs: 'Nebo vytiskni/jen jednu' }, 'long'], [0, 4, { en: 'Even one/building', sk: 'Aj jedna/budova', cs: 'I jedna/budova' }, 'short']],
  resin: [[0, 4, { en: 'Resin shows/the windows', sk: 'Zo živice/aj s oknami', cs: 'Z pryskyřice/i s okny' }]],
  glue: [[0, 4, { en: 'Colours click/into place', sk: 'Farebné diely/zapadnú', cs: 'Barevné díly/zapadnou' }]],
  layers: [[0, 8, { en: 'Layer/by layer', sk: 'Vrstva/po vrstve', cs: 'Vrstva/po vrstvě' }]],
  done: [[0, 4, { en: 'Every line,/before you print', sk: 'Každá čiara/ešte pred tlačou', cs: 'Každá čára/ještě před tiskem' }]],
  get: [[0, 4, { en: 'Print it/at home', sk: 'Vytlač si to/doma', cs: 'Vytiskni si to/doma' }]],
};
/** Over the address at the end. */
export const END = {
  long: { en: 'Free. In your browser./No account.', sk: 'Zadarmo. V prehliadači./Bez účtu.', cs: 'Zdarma. V prohlížeči./Bez účtu.' },
  short: { en: 'Free,/in your browser', sk: 'Zadarmo,/v prehliadači', cs: 'Zdarma,/v prohlížeči' },
};

// ------------------------------------------------------------------ the voice: [id, the shot it belongs to, seconds after it begins, how long it may take, words]
// A line may run on into the next shot. The first one says the hook. With `--no-voice` the films have music, sounds and the big words only.
export const VOICE = {
  long: [
    ['hook', 'tile', 0.1, 1.9],
    ['file', 'file', 0.1, 3.4, { en: 'Take it from Strava, Garmin or any app, or just draw it.', sk: 'Stačí Strava či Garmin. Alebo trasu nakresli.', cs: 'Stačí Strava či Garmin. Nebo trasu nakresli.' }],
    ['rise', 'rise', 0.75, 1.6, { en: 'Watch the mountains rise.', sk: 'A hory vyrastú.', cs: 'A hory vyrostou.' }],
    ['looks', 'looks', 0.1, 1.8, { en: 'New colours in one tap.', sk: 'Nové farby jedným ťuknutím.', cs: 'Nové barvy jedním klepnutím.' }],
    ['city', 'city', 0.5, 1.95, { en: 'In a city, mark any building,', sk: 'V meste označ budovu,', cs: 'Ve městě označ budovu,' }],
    ['tour', 'tour', 0.1, 1.9, { en: 'make the landmarks bigger,', sk: 'zväčši pamiatky', cs: 'zvětši památky' }],
    ['one', 'one', 0.1, 1.9, { en: 'or print just one.', sk: 'alebo vytlač len jednu.', cs: 'nebo vytiskni jen jednu.' }],
    ['resin', 'resin', 0.1, 1.9, { en: 'In resin you even get the windows,', sk: 'Zo živice aj s oknami,', cs: 'Z pryskyřice i s okny,' }],
    ['glue', 'glue', 0.1, 2, { en: 'and the colours click into place.', sk: 'farebné diely do nej zapadnú.', cs: 'barevné díly do ní zapadnou.' }],
    ['layers', 'layers', 0.2, 3.6, { en: 'This is how it prints, layer by layer.', sk: 'Takto sa to vytlačí, vrstva po vrstve.', cs: 'Takhle se to vytiskne, vrstva po vrstvě.' }],
    ['get', 'get', 0.1, 1.95, { en: 'Free download, print it at home.', sk: 'Stiahni zadarmo, vytlač doma.', cs: 'Stáhni zdarma, vytiskni doma.' }],
    ['end', 'end', 0.1, 1.75, { en: 'Try it with your last run.', sk: 'Skús to s posledným behom.', cs: 'Zkus to s posledním během.' }],
  ],
  short: [
    ['hook', 'tile', 0.1, 1.9],
    ['rise', 'rise', 0.6, 1.4, { en: 'From Strava or Garmin.', sk: 'Zo Stravy či z Garminu.', cs: 'Ze Stravy či z Garminu.' }],
    ['looks', 'looks', 0.05, 1.5, { en: 'Any style, any colour,', sk: 'Každý štýl a farba,', cs: 'Každý styl a barva,' }],
    ['one', 'one', 0.1, 1.05, { en: 'even one building.', sk: 'aj jedna budova.', cs: 'i jedna budova.' }],
    ['layers', 'layers', 0.2, 1.75, { en: 'Layer by layer.', sk: 'Vrstva po vrstve.', cs: 'Vrstva po vrstvě.' }],
    ['end', 'end', 0.1, 1.75, { en: 'Free, in your browser.', sk: 'Zadarmo, v prehliadači.', cs: 'Zdarma, v prohlížeči.' }],
  ],
};

// ------------------------------------------------------------------ the parts of the film for the player on the site
/** [id, the shot it begins with, beats after that, its name]; what it says are the lines of the voice in it, also when nobody speaks them. */
export const PARTS = [
  ['start', 'tile', 0, { en: 'Your run on the wall', sk: 'Beh na stene' }],
  ['file', 'file', 0, { en: 'Get the file of your run', sk: 'Súbor s behom' }],
  ['look', 'rise', 0, { en: 'Mountains, styles, colours', sk: 'Hory, štýly, farby' }],
  ['city', 'city', 0, { en: 'Buildings and landmarks', sk: 'Budovy a pamiatky' }],
  ['resin', 'resin', 0, { en: 'Resin with windows', sk: 'Živica s oknami' }],
  ['print', 'layers', 0, { en: 'Layer by layer', sk: 'Vrstva po vrstve' }],
  ['get', 'get', 0, { en: 'Download, free', sk: 'Stiahnuť zadarmo' }],
];

/** The words on the drawing of the other website, in the shot "file". They are read for half a second. */
export const SITE_WORDS = {
  en: { url: 'strava.com', runs: ['Evening Run', 'Morning Run', 'Long Run', 'Easy Run', 'Hill Repeats', 'Morning Run'], menu: 'Export GPX', copy: 'Copy link' },
  sk: { url: 'strava.com', runs: ['Večerný beh', 'Ranný beh', 'Dlhý beh', 'Ľahký beh', 'Kopce', 'Ranný beh'], menu: 'Export GPX', copy: 'Kopírovať odkaz' },
};
