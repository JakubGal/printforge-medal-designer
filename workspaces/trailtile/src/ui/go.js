// go.html#strava leads to the list of runs on Strava, go.html#mapy-sk to a list in Slovak, go.html#strava-123456 to the file of one run. It leads nowhere but to the addresses in addresses.js.
import { LISTS, listOf, stravaFile } from './addresses.js';

const [id, more = ''] = location.hash.slice(1).split('-'), is = re => re.test(navigator.userAgent);
location.replace(id === 'strava' && /^\d{4,}$/.test(more) ? stravaFile(more, is(/Android/i)) : Object.hasOwn(LISTS, id) ? listOf(id, { lang: more === 'sk' ? 'sk' : 'en', iphone: is(/iPhone|iPad|iPod/) }) : '../../');
