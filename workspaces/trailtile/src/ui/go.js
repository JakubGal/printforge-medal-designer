// go.html#strava leads to the list of runs on Strava, go.html#mapy-sk to a list in Slovak, go.html#strava-123456-sk to the file of one run. It leads nowhere but to the addresses in addresses.js.
// A page that leads to a file stays where it is while the phone saves the file, so then it says how to get back.
import { LISTS, listOf, stravaFile } from './addresses.js';
import { CONFIG } from '../../config.js';

const [id, ...more] = location.hash.slice(1).split('-'), is = re => re.test(navigator.userAgent), run = id === 'strava' && more.find(t => /^\d{4,}$/.test(t)), sk = more.includes('sk'), iphone = is(/iPhone|iPad|iPod/);
if (run) await wait().catch(() => {});      // before the browser leaves, because some stop loading then
location.replace(run ? stravaFile(run, is(/Android/i)) : Object.hasOwn(LISTS, id) ? listOf(id, { lang: sk ? 'sk' : 'en', iphone }) : '../../');

async function wait() {
  const { speaker } = await import('../lang/words.js'), { tx } = speaker(sk ? await import('../lang/sk.js') : null), put = (tag, text, more) => document.body.appendChild(Object.assign(document.createElement(tag), { textContent: text }, more)); document.documentElement.lang = sk ? 'sk' : 'en'; document.body.className = 'going';
  for (const href of ['../../vendor/fonts/fonts.css', '../../style.css', 'findrun.css']) await new Promise(ok => { const l = Object.assign(document.createElement('link'), { rel: 'stylesheet', href, onload: ok, onerror: ok }); document.head.append(l); });
  put('h1', tx('Your run is on its way')); put('p', iphone ? tx('Your iPhone asks whether you want to download the file. Say yes, then go back.') : tx('Your phone is saving the file. When it says so, go back.'));
  put('button', tx('Back to {name}', { name: CONFIG.name }), { className: 'sign', type: 'button', onclick: () => { close(); setTimeout(() => location.replace('../../#find=strava'), 400); } });      // where a page may not close itself
}
