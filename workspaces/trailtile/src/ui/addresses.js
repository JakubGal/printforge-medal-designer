// Where the running apps keep the list of runs, or the button that saves them, on their websites. Each of them asks for its login first.
// Used by the window "Bring your run" and by go.html, so this file must stay free of everything else.
export const LISTS = {
  strava: 'https://www.strava.com/athlete/training',
  garmin: 'https://connect.garmin.com/app/activities',
  polar: 'https://flow.polar.com/diary',
  coros: 'https://t.coros.com/admin/views/activities',
  runkeeper: 'https://runkeeper.com/exportData',
  mapmyrun: 'https://www.mapmyrun.com/dashboard',
  komoot: 'https://www.komoot.com/signin',
  mapy: 'https://mapy.com/en/turisticka?moje-mapy&cat=aktivity',
  alltrails: 'https://www.alltrails.com/login',
  sportstracker: 'https://www.sports-tracker.com/diary/workout-list',
  decathlon: 'https://www.decathloncoach.com/en/portal',
  adidas: 'https://www.runtastic.com/legacy-login',
  nike: 'https://www.nike.com/member/settings/privacy',
};

/** The address for one visitor. iPhones hand the list of Garmin Connect to its app, which saves no files, so there the way goes over the login, which the app leaves alone. (Read from Garmin's own list of links; not tried on a real iPhone.) */
export const listOf = (id, { lang = 'en', iphone = false } = {}) => iphone && id === 'garmin' ? `https://connect.garmin.com/signin/?service=${encodeURIComponent(LISTS.garmin)}` : (LISTS[id] || '').replace('mapy.com/en/', `mapy.com/${lang}/`);

/** The address of a run on Strava, in whatever was pasted: its number, or nothing. */
export const stravaRun = text => (/strava\.com\/+(?:[a-z]{2}(?:-[a-z]{2})?\/)?activities\/(\d{4,})/i.exec(text) || /^\s*(\d{6,})\s*$/.exec(text))?.[1] || '';
/** The GPX file of that run. Android would hand the plain address to the Strava app, which has no such file; the second slash keeps it in the browser. */
export const stravaFile = (n, android = false) => `https://www.strava.com/${android ? '/' : ''}activities/${n}/export_gpx`;
