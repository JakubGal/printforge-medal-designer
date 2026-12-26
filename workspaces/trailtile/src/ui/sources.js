// The running apps and watches that a run can come from, and where each of them saves it as a file. The window "Bring your run" (findrun.js) shows these steps.
//   watch  the name in the list of watches; without it, the name stands in the list of apps
//   web    steps on the website; the button above them opens the right page there (addresses.js). list: the runs are on that page
//   app    steps in the app on the phone. Where there are both, a computer shows `web` and a phone shows `app`
//   ways   for an app that saves no file at all: what works instead, [title, text, what the button does]
//   intro  a sentence before the steps      first   a hint for the first step      end   a hint where the file is chosen
//   place  where the phone keeps the file   send    how it gets to a computer, where an email will not do
//   file   what the file is called          late    it comes days later, so nobody waits for it here
//   tip    one more line for the part "Not working?", [title, text]
//   synced the app can send its runs to Strava, which saves files too
// A step is [text, drawing, hint]. The words in quotes are the ones that the apps themselves use in English. Checked in December 2026, mostly with the help pages of the apps;
// what only some versions have is not promised but said in a hint.
import { tx, rich, lang } from './lang.js';
import { el, Tap } from './dom.js';
import { runs, rows, month, menu, dates, phone, account, own } from './where.js';

const open = [tx('{Tap} the name of your run', { Tap }), runs], day = [tx('{Tap} your run in the calendar', { Tap }), month], sk = lang === 'sk';
const store = (id, name) => el('a', { href: `https://apps.apple.com/app/id${id}`, target: '_blank', rel: 'noopener' }, name);

export const SOURCES = [
  {
    id: 'strava', name: 'Strava', list: true, file: 'Morning_Run.gpx',
    web: [open, [tx('{Tap} the three dots on the left, then \u201cExport GPX\u201d', { Tap }), () => menu('left', 'dots', ['Export Original', 'Export GPX'])]],
  }, {
    id: 'nike', name: 'Nike Run Club',
    ways: [
      [tx('This run: draw it'), tx('Nike Run Club saves no files. Draw the route on the map, the line follows real paths. Then type in your time and the date.'), 'draw'],
      [tx('Old runs: ask Nike for your data'), tx('It comes by email within a week. If there are GPX or FIT files in it, they work here.'), 'site'],
      [tx('Your next runs: connect Strava'), tx('In the Nike app: your picture, \u201cSettings\u201d, \u201cPartners\u201d, \u201cStrava\u201d. From then on Strava has a file of every new run.')],
    ],
  }, {
    id: 'adidas', name: 'adidas Running', late: true,
    intro: tx('adidas Running saves only all of your runs together, and sends them by email.'),
    first: tx('This old website is being closed. If it does not open any more, draw your route instead.'),
    web: [[tx('{Tap} \u201cAccount & Data\u201d on the left, then \u201cExport Data\u201d', { Tap })], [tx('Wait for the email and download the ZIP file'), null, tx('It can take five days, sometimes longer.')]],
  }, {
    id: 'komoot', name: 'Komoot',
    web: [[tx('Open your profile, \u201cCompleted activities\u201d and your run')], [tx('{Tap} the three dots above the map, then \u201cDownload GPX file\u201d', { Tap }), () => menu('right', 'dots', [own('Download GPX file', 'GPX')]), tx('Komoot gives files only for regions that you have unlocked.')]],
    app: [[tx('In the {name} app, open your profile, \u201cCompleted activities\u201d and your run', { name: 'Komoot' })], [tx('Tap the three dots, then the GPX file'), () => phone('dots', [own('Download GPX file', 'GPX')]), tx('Komoot gives files only for regions that you have unlocked.')]],
  }, {
    id: 'mapy', name: 'Mapy.com', list: true,
    web: [[tx('{Tap} the three dots beside your run, then \u201cExport\u201d', { Tap }), () => rows([sk ? 'Exportova\u0165' : 'Export'])]],
    app: [[tx('In the {name} app, open \u201cMy Mapy\u201d, then \u201cActivities\u201d', { name: 'Mapy.com' })], [tx('Tap your run, then \u201cExport\u201d')]],
  }, {
    id: 'alltrails', name: 'AllTrails',
    web: [[tx('Open your profile at the top right, \u201cActivities\u201d and your run')], [tx('{Tap} the three dots above the title, then \u201cDownload route\u201d and \u201cGPX Track\u201d', { Tap }), () => menu('title', 'dots', ['Download route'])]],
  }, {
    id: 'runkeeper', name: 'Runkeeper',
    web: [[tx('Set both dates to the day of your run'), () => dates(sk ? '17. 5. 2026' : '17 May 2026', 'Export Data')], [tx('{Tap} \u201cExport Data\u201d, then \u201cDownload Now\u201d', { Tap })]],
    end: tx('The ZIP file can stay as it is.'),
  }, {
    id: 'mapmyrun', name: 'MapMyRun',
    web: [day, [tx('{Tap} the three dots on the right, then \u201cDownload as TCX\u201d', { Tap }), () => menu('right', 'dots', ['Download as TCX'])]],
  }, {
    id: 'sportstracker', name: 'Sports Tracker', list: true,
    web: [open, [tx('{Tap} \u201cEdit\u201d at the top right, then \u201cExport\u201d', { Tap }), () => menu('right', 'Edit', ['Export'])]],
  }, {
    id: 'decathlon', name: 'Decathlon Coach',
    web: [[tx('{Tap} your run in the list of sessions', { Tap }), runs], [tx('Open the menu beside its title and choose the export to GPX'), () => menu('title', 'dots', ['~GPX'])]],
  },

  {
    id: 'garmin', name: 'Garmin Connect', watch: 'Garmin', list: true, file: 'activity_12345678901.gpx',
    web: [open, [tx('{Tap} the gear at the top right, then \u201cExport to GPX\u201d', { Tap }), () => menu('right', 'gear', [own('Export File', 'ZIP'), own('Export to GPX', 'GPX')])]],
    tip: () => [tx('No file comes'), tx('A very long run may give no GPX. Then take \u201cExport File\u201d, it works here too.')],
  }, {
    id: 'apple', name: 'Apple Watch', watch: 'Apple Watch',
    app: [[tx('In the Health app, tap your picture at the top right')], [tx('Right at the bottom, tap \u201cExport All Health Data\u201d'), () => account('face', sk ? 'Exportova\u0165 v\u0161etky zdravotn\u00e9 d\u00e1ta' : 'Export All Health Data'), tx('It takes a few minutes. Then save the file.')]],
    send: tx('With AirDrop or iCloud Drive, for example. It is too big for an email.'),
    end: tx('The file holds all your health data, so give it to nobody and delete it afterwards. Only the routes are read here.'),
    tip: () => [tx('Only one run instead of everything'), rich('Some apps save a single run as a file, such as {a} or {b}.', { a: store(1202650514, 'HealthFit'), b: store(6743941036, 'WorkoutGPX') })],
  }, {
    id: 'samsung', name: 'Samsung Health', watch: 'Samsung', synced: true,
    app: [[tx('Open your run in the {name} app', { name: 'Samsung Health' })], [tx('Tap the three dots at the top right, then \u201cExport as GPX file\u201d'), () => phone('more', [own('Export as GPX file', 'GPX')]), tx('Some phones have lost this menu with the update of 2026.')]],
    place: tx('It is in the folder \u201cDownload\u201d, under \u201cSamsung Health\u201d.'),
  }, {
    id: 'polar', name: 'Polar Flow', watch: 'Polar', list: true,
    web: [day, [tx('{Tap} \u201cExport\u201d at the top right, then \u201cGPX\u201d', { Tap }), () => menu('right', 'Export', ['GPX', 'TCX'], 0)]],
  }, {
    id: 'coros', name: 'COROS', watch: 'COROS', list: true,
    web: [open, [tx('{Tap} the export sign at the top right, then \u201c.gpx\u201d', { Tap }), () => menu('right', 'share', ['.fit', '.gpx']), tx('Not \u201cExport Data\u201d above the list. That sends all your runs by email, days later.')]],
    app: [[tx('Open your run in the {name} app', { name: 'COROS' })], [tx('Tap the three dots at the top right, then \u201cExport\u201d and \u201cGPX\u201d'), () => phone('dots', ['Export'])]],
  }, {
    id: 'suunto', name: 'Suunto', watch: 'Suunto', synced: true,
    app: [[tx('Open your run in the {name} app', { name: 'Suunto' })], [tx('Tap the three dots at the top right, then \u201cExport GPX workout\u201d'), () => phone('dots', ['Export GPX route', 'Export GPX workout']), tx('Not \u201cExport GPX route\u201d, which has no times.')]],
  }, {
    id: 'fitbit', name: 'Google Health (Fitbit)', watch: 'Fitbit', synced: true,
    app: [[tx('In the {name} app, open \u201cFitness\u201d and your run', { name: 'Google Health' })], [tx('Tap the three dots, then \u201cExport\u201d'), () => phone('more', [own('Export', 'TCX')])]],
  }, {
    id: 'huawei', name: 'Huawei Health', watch: 'Huawei', synced: true,
    app: [[tx('In the {name} app, open \u201cExercise records\u201d and your run', { name: 'Huawei Health' })], [tx('Tap the route sign on the right, then \u201cExport route\u201d and GPX'), () => phone('route', [own('Export route', 'GPX')])]],
  }, {
    id: 'zepp', name: 'Zepp (Amazfit)', watch: 'Amazfit', synced: true,
    app: [[tx('In the {name} app, open \u201cWorkout history\u201d and your run', { name: 'Zepp' })], [tx('Tap the three dots at the top right, then \u201cExport route\u201d and \u201cGPX\u201d'), () => phone('dots', [own('Export route', 'GPX')]), tx('It may also be called \u201cExport track\u201d or \u201cExport data\u201d.')]],
  }, {
    id: 'xiaomi', name: 'Mi Fitness (Xiaomi)', watch: 'Xiaomi', synced: true,
    app: [[tx('In the {name} app, open \u201cWorkout\u201d, \u201cHistory\u201d and your run', { name: 'Mi Fitness' })], [tx('Tap the three dots at the top right, then \u201cExport\u201d'), () => phone('dots', [own('Export', 'TCX')])]],
  }, {
    id: 'wahoo', name: 'Wahoo', watch: 'Wahoo', synced: true,
    app: [[tx('In the {name} app, open \u201cHistory\u201d and your run', { name: 'Wahoo' })], [tx('Tap the three dots at the top right, \u201cShare activity\u201d and \u201cDownload .fit activity\u201d'), () => phone('dots', ['Share activity'])]],
  },
];
export const source = id => SOURCES.find(s => s.id === id);
