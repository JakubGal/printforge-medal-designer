// What happens in the film, part by part. `c` is the camera, c.tall is true in the film for phones.
// Every part begins where the one before ended, so each can be filmed on its own (see film.mjs).
// The words are written in English here. For a film in another language, `language` gives the words of the film (such as story-sk.mjs),
// the words of the page and the names of the filaments.
let W = t => t, P = t => t, SHADE = t => t; export const language = (words, page, shade) => { W = words; P = page; SHADE = shade; };
const F = (label, rest = 'input[type=range]') => `.field:has-text("${P(label)}") ${rest}`, card = t => `.opt:has-text("${P(t)}")`, tab = t => `#tab-${t}`, view = t => `.views button[title="${P(t)}"]`, sign = t => `.post-sign:has-text("${P(t)}")`;
const CITY = [19.0405, 47.4962], HILLS = [8.72, 61.5];

/** One choice after the other, with a short look at each. */
async function choose(c, list, look) { for (const t of list) { await c.press(card(t)); await c.stay(look); } }

export const PARTS = [
  { id: 'start', part: '', title: 'Start', async go(c) {
    await c.tell('', 'Your run as a 3D map. Here is how you make one.'); await c.stay(2.8);
  } },

  { id: 'upload', part: 'Upload', title: 'Upload a run', async go(c) {
    await c.tell('Upload', c.tall ? 'Upload the file from your watch or running app.' : 'Upload the file from your watch or running app: GPX, FIT or TCX.'); await c.stay(0.5); await c.click(sign('Upload a run'), { after: 0.1 });
    // the window of the system for choosing files cannot be filmed: the file flies into the app instead
    const [x, y] = await c.out(c.at), goal = await c.out(c.tall ? [c.w / 2, c.h * 0.24] : [430, 330]), html = `<svg width="24" height="28" viewBox="0 0 24 28"><path d="M3 1h12l7 7v17a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V3a2 2 0 0 1 2-2Z" fill="#ffcb05" stroke="#16181a" stroke-width="1.8" stroke-linejoin="round"/><path d="M6 20l4-6 3 3 4-7" fill="none" stroke="#d8232a" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Rysy.gpx<small>${W('26 km, from the watch')}</small></span>`;
    const X = c.tall ? 142 : x + 14, Y = c.tall ? y + 26 : y - 2; await c.over(0.3, f => c.set({ file: { html, x: X, y: Y + 12 * (1 - f), k: 0.7 + 0.3 * f, show: f } })); await c.stay(0.75, () => c.set({ file: { x: X, y: Y, k: 1 } }));
    await c.giveFile(); await c.app(`app.store.amend(q => { q.names.hide = ['Satan']; q.size = 250; })`); await c.tell(null, 'It is read in your browser and is not sent anywhere.');
    c.tween(0.55, f => c.set({ file: { x: X + (goal[0] - X) * f, y: Y + (goal[1] - Y) * f, k: 1 - 0.55 * f, show: 1 - f ** 4 } })); await c.stay(0.25); await c.ready(); await c.hide(); await c.stay(2.4); await c.read();
  } },

  { id: 'view', part: '3D view', title: 'Turn it in 3D', async go(c) {
    if (c.tall) {
      await c.tell('3D view', 'Turn it with one finger, zoom with two.'); const p = await c.clear([285, 150]); await c.drag([p, [p[0] - 105, p[1] + 10], [p[0] - 22, p[1] + 4]], { s: 1.7 }); await c.pinch([200, 135], 2.6, 1.1); await c.stay(0.7); await c.read();
      await c.tell(null, 'The buttons show it whole, close up or from the back.'); await c.click(view('The back'), { after: 1.3 }); await c.click(view('Whole piece'), { after: 0.8 }); await c.read(); return;
    }
    await c.tell('3D view', 'Drag to turn the map, scroll to come closer.'); const p = await c.clear([560, 420]); await c.drag([p, [p[0] - 215, p[1] - 60]], { s: 1.2 }); await c.wheel([452, 250], -800, 1.2); await c.stay(0.7); await c.read();
    await c.tell(null, 'The buttons show it from above, close up or from the back.'); await c.click(view('From above'), { after: 0.8 }); await c.click(view('The back'), { after: 1.2 }); await c.click(view('Whole piece'), { after: 0.7 }); await c.read();
  } },

  { id: 'route', part: 'Route', title: 'Route and area', async go(c) {
    await c.tell('Route', c.tall ? 'Distance, climb, time and date come from the file.' : 'Distance, climb, time and date come from the file. You can change them.'); if (!c.tall) await c.zoom(1.3, [1050, 230]); for (const f of ['km', 'climb', 'time', 'date']) await c.move(`#${f}-field`); await c.read(); if (!c.tall) await c.zoom(1);
    await c.tell(null, 'Show more of the surroundings, or less.'); await c.scroll(F('Surroundings'), 0.3, 0.5); await c.slide(F('Surroundings'), 1.1, { s: 0.9 }); await c.ready(); await c.stay(0.9); await c.read();
    await c.tell(null, 'Turn the map and make the line thicker.'); await c.slide(F('Turn'), 40, { s: 0.8 }); await c.ready(); await c.stay(0.6); await c.scroll(F('Line thickness'), 0.55, 0.5); await c.slide(F('Line thickness'), 2, { s: 0.6 }); await c.ready(); await c.stay(0.7); await c.read();
    await c.tell(null, 'Hide the start and finish, so nobody sees where you live.'); await c.scroll(F('Hide the start and finish'), 0.75, 0.4); await c.slide(F('Hide the start and finish'), 1000, { s: 0.7 }); await c.ready(); await c.stay(0.9); await c.read();
    await c.tell(null, 'Undo takes back every step.'); for (let i = 0; i < 4; i++) { await c.press(`#bar button[title="${P('Undo')}"]`); await c.stay(i === 3 ? 0.7 : 0.18); }
  } },

  { id: 'style', part: 'Style', title: 'Styles', async go(c) {
    await c.tell('Style', c.tall ? 'Mountains, stacked layers, folded facets or just the line.' : 'Choose a style: mountains, stacked layers, folded facets or just the line.'); await c.click(tab('look'), { after: 0.3 }); await choose(c, ['Layers', 'Facets', 'Just the line', 'Mountains'], 0.95); await c.read();
  } },

  { id: 'colours', part: 'Colours', title: 'Colours', async go(c) {
    await c.tell('Colours', 'Pick one of sixteen sets of colours.'); await c.scroll('.tiles', c.tall ? 0.1 : 0.5); await choose(c, c.tall ? ['Fresh snow', 'Night run', 'Red desert', 'Alpine meadow'] : ['Fresh snow', 'Night run', 'Red desert', 'Blueprint', 'Alpine meadow'], 0.6); await c.read();
    await c.tell(null, `Or ${c.tall ? 'tap' : 'click'} any part of the map and give it your own colour.`); await c.click(await c.part('frame', c.tall ? [200, 240] : [300, 520]), { after: 0.3 }); await c.click(`#picker .filaments button[title="${SHADE('Ocean blue')}"]`, { after: 0.7 }); await c.click(`#picker button[aria-label="${P('Close')}"]`, { after: 0.4 }); await c.read();
    await c.tell(null, 'Say how many filaments your printer can hold.'); const many = `.choice[aria-label="${P('Number of filaments')}"]`, n = t => `${many} ${card(t)}`; await c.scroll(many, 0.12); await c.press(n('4')); await c.stay(1); await c.press(n('No limit')); await c.stay(0.4); await c.read();
    await c.tell(null, c.tall ? 'Make the mountains higher. Switch things on or off.' : 'Make the mountains higher. Switch forests, lakes, streams and roads on or off.'); await c.scroll(F('Height'), 0.2); await c.slide(F('Height'), 1.6, { s: 0.7 }); await c.ready(); await c.stay(0.7); const w = `.switch:has-text("${P('Forests and parks')}") input`; await c.press(w); await c.stay(0.8); await c.press(w); await c.stay(0.4); await c.read();
  } },

  { id: 'frame', part: 'Frame', title: 'Shape, text, flag', async go(c) {
    await c.tell('Frame', 'Hexagon, circle, square or poster.'); await c.click(tab('frame'), { after: 0.3 }); await choose(c, ['Circle', 'Square', 'Poster', 'Hexagon'], 0.8);
    await c.tell(null, 'Type a name and a second line. Good names are suggested.'); await c.scroll('#title-field', 0.25); await c.click('#title-field', { after: 0.1 }); await c.app(`d.getElementById('title-field').select()`); await c.type(W('Rysy Run'), 14); await c.ready(); await c.stay(0.3); await c.click('#second-field', { after: 0.1 }); await c.type(W('With Anna'), 16); await c.ready(); await c.stay(0.7); await c.read();
    await c.tell(null, 'Add a flag, choose the numbers and the letters.'); await c.scroll('#flag-field', 0.3, 0.5); const flag = `.ideas:has-text("${P('Slovakia')}") button`; await c.until(`$$('${flag}')`); await c.press(flag); await c.stay(0.7); await c.scroll('#numbers', 0.3, 0.5); await c.press(`#numbers ${card('Climb')}`); await c.stay(0.5); await c.scroll('.cards.fonts', 0.5, 0.5); await choose(c, ['Slab', 'Signpost'], 0.65); await c.read();
  } },

  { id: 'years', part: 'Frame', title: 'Several years, message', async go(c) {
    const run = async (year, time) => { await c.click('#runs .btn', { after: 0.1 }); await c.type(year, 18); await c.click('#runs .run:last-child input:nth-of-type(2)', { after: 0.05 }); await c.type(time, 20); await c.ready(); };
    await c.tell('Frame', 'Ran it every year? One frame can list all your times.'); await c.scroll('#runs', 0.35); await run('2025', '5:58:41'); await run('2024', '6:20:05'); await c.stay(1.2); await c.read();
    await c.tell(null, c.tall ? 'Write a message on the back. Add magnets, a nail slot or a stand.' : 'Write a message on the back. Add a nail slot, magnets or a stand.'); await c.scroll('#message-field', 0.25); await c.click('#message-field', { after: 0.8 }); await c.type(W('For Anna.\nThree years, one summit!'), 21); await c.ready(); await c.stay(0.5); await c.scroll(card('Magnet holes'), 0.75, 0.4); await c.press(card('Magnet holes')); await c.stay(1.1); await c.read();
  } },

  { id: 'names', part: 'Names', title: 'Names on the map', async go(c) {
    await c.tell('Names', c.tall ? 'Choose how many names, or tick them one by one.' : 'Choose how many names you want, or tick them one by one.'); await c.click(tab('names'), { after: 0.5 }); await c.slide(F('How many names'), 10, { s: 0.7 }); await c.ready(); await c.stay(0.9); await c.scroll('.name-list', 0.12, 0.5); await c.press('.name:has-text("Klin") input'); await c.stay(0.7); await c.read();
    await c.tell(null, 'Drag a name to move it.'); const p = await c.name('Končistá'); await c.drag([p, [p[0] - (c.tall ? 8 : 18), p[1] + (c.tall ? 30 : 68)]], { s: 0.8, hold: 0.2 }); await c.ready(); await c.stay(0.6); await c.read();
    await c.tell(null, 'Add any place, or your own words.'); await c.scroll('#add-name', 0.15, 0.5); await c.click('#add-name', { after: 0.1 }); const own = W('Lunch stop'), put = `.found button:has-text("${P('Put \u201c{t}\u201d on the map', { t: own })}")`; await c.type(own, 16); await c.until(`$$('${put}')`); await c.stay(0.35); await c.click(put, { after: 0.75 }); await c.click(await c.clear(c.tall ? [250, 190] : [508, 474]), { after: 0 }); await c.ready(); if (!c.tall) await c.move([775, 580], { s: 0.6 }); await c.stay(1.2); await c.read();
  } },

  { id: 'print', part: 'Print', title: 'Size, price, detail', async go(c) {
    await c.tell('Print', c.tall ? 'From a magnet to a wall piece. You always see the price.' : 'From a fridge magnet to a wall piece. You always see the price and the time.'); await c.click(tab('print'), { after: 0.3 }); await choose(c, ['Desk', 'Wall', 'Large'], 0.85); await c.read();
    await c.tell(null, 'Compare both levels of detail on your own map.'); await c.scroll('.split', 0.12); if (c.tall) await c.press('.split .btn'); await c.until(`$$('.split.ready')`, { most: 60 }); await c.stay(0.2); const [l, m, r] = [await c.spot('.split', 0.22), await c.spot('.split', 0.5), await c.spot('.split', 0.8)]; if (!c.tall) await c.zoom(1.45, '.split', 0.8); await c.drag([m, l, r, m], { s: 2.4 }); await c.read(); if (!c.tall) await c.zoom(1);
    await c.tell(null, c.tall ? 'Fine detail shows the smallest things, but costs more.' : 'Fine detail shows the smallest things, but takes longer and costs more.'); const level = t => `.detail:has-text("${P('{detail} detail', { detail: P(t) })}")`; await c.scroll(level('Fine'), 0.6, 0.5); await c.press(level('Fine')); await c.stay(1.4); await c.press(level('Standard')); await c.stay(0.4); await c.read();
  } },

  { id: 'get', part: 'Get it', title: 'Download or send', async go(c) {
    await c.tell('Get it', 'Download the file for a 3D printer.'); await c.press('.foot .sign'); await c.until(`$$('dialog.box')`); await c.stay(2.2); await c.read(); await c.click('dialog.box header button', { after: 0.2 });
    await c.tell(null, 'Or send the link to someone who prints it for you.'); const link = `.btn:has-text("${P('Copy the link')}")`; await c.scroll(link, 0.4); await c.click(link, { after: 1.4 }); await c.read();
  } },

  { id: 'draw', part: 'Draw', title: 'Draw a route', async go(c) {
    const lines = '!app.map.legs.some(l => l.wait)';
    await c.cut('app.home()'); await c.tell('Draw', 'No file? Draw the route on a map.'); await c.stay(0.3); await c.press(sign('Draw a route')); await c.map(); await c.stay(0.7); await c.read();
    await c.tell(null, 'Search for any place.'); await c.click('#mapbox input[type=search]', { after: 0.1 }); await c.type(W('Budapest'), 15); await c.until(`$$('.hits button')`); await c.stay(0.4); await c.click('.hits button', { after: 0 }); await c.map(); await c.closer(c.tall ? [19.048, 47.4987] : CITY, c.tall ? 12.05 : 13.15, 1.2); await c.stay(0.2); await c.read();
    await c.tell(null, `${c.tall ? 'Tap' : 'Click'} along the way. The line follows real paths and streets.`); for (const p of [[19.0487, 47.5136], [19.0478, 47.4997], [19.0566, 47.4869], [19.0520, 47.4838], [19.0399, 47.5063]]) { await c.click(await c.ground(p), { after: 0.1 }); await c.until(lines); await c.stay(0.25); } await c.read();
    await c.tell(null, `Close the loop with one ${c.tall ? 'tap' : 'click'}, or go back the same way.`); await c.click(`.map-tools .btn:has-text("${P('Close the loop')}")`, { after: 0.1 }); await c.until(lines); await c.stay(0.8); await c.read(); await c.press('.map-side .sign');
    await c.tell(null, 'A city comes with its buildings, streets and parks.'); await c.hide(); await c.stay(1.6); if (c.tall) await c.pinch([190, 140], 2.4, 1.3); else await c.wheel([430, 330], -900, 1.4); await c.stay(1); await c.read();
  } },

  { id: 'trail', part: 'Trails', title: 'Take a marked trail', async go(c) {
    const go = `(app.map.map.jumpTo({ center: [${HILLS}], zoom: ${c.tall ? 10.7 : 11.6} }), 1)`;
    await c.cut('app.home()'); await c.app(`localStorage.setItem('trailtile.mapview', '{"c":[${HILLS}],"z":11.6}')`); await c.tell('Trails', 'In the mountains you can take a marked trail.'); await c.press(sign('Draw a route')); await c.until('app.map?.map'); await c.app(go); await c.map(); await c.stay(0.5);
    await c.press('.map-tools .link'); await c.until(`$$('.trails button')`); await c.until(`[...d.querySelectorAll('.trails small')].filter(e => /km/.test(e.textContent)).length > 3`, { most: 25 }); await c.stay(0.3); const row = '.trails button:has-text("Besseggen")'; await c.scroll(row, 0.3, 0.4, '.map-tools'); await c.move(row); if (!c.tall) { await c.until('!!app.map.peek'); await c.map(); await c.stay(0.7); } await c.click(null, { after: 0 }); await c.until('!!app.map.trail'); await c.map(); await c.stay(0.8); await c.press('.map-side .sign'); await c.hide(); await c.stay(1.9); await c.read();
  } },

  { id: 'place', part: 'Place', title: 'Any place, no route', async go(c) {
    await c.cut('app.home()'); await c.tell('Place', c.tall ? 'No route at all? Choose any place and turn it until it fits.' : 'No route at all? Choose any place, move it and turn it until it fits.'); await c.press(sign('Choose a place')); await c.map(); await c.stay(0.2); await c.click('#mapbox input[type=search]', { after: 0.1 }); await c.type('Matterhorn', 16); await c.until(`$$('.hits button')`); await c.stay(0.3); await c.click('.hits button', { after: 0 }); await c.map(); await c.stay(0.7);
    await c.slide('.map-tools input[type=range]', -50, { s: 1 }); await c.map(); await c.stay(0.3); await c.press('.map-side .sign'); await c.app(`app.store.change(q => { q.palette = 'glacier'; q.colors = {}; })`); await c.ready(); await c.hide(); await c.stay(1.9); await c.read();
  } },

  { id: 'claude', part: 'Claude', title: 'Ask Claude', async go(c) {
    await c.tell('Claude', 'Or tell Claude in one sentence what you want.'); const you = `<b>${W('You')}</b>`, words = W('Make me a 3D map of the Grand Canyon, from rim to rim, in desert colours.'), [x, y] = c.tall ? [30, 300] : [40, 345]; await c.hide(); await c.over(0.3, f => c.set({ bubble: { html: you, x, y: y + 14 * (1 - f), show: f }, fade: 0.5 * f }));
    for (let i = 2; i < words.length + 2; i += 2) { c.set({ bubble: { html: you + words.slice(0, i), x, y, show: 1 }, fade: 0.5 }); await c.frame(); } await c.stay(1.7); await c.app(`(app.example('canyon'), 1)`); await c.ready(); await c.over(0.35, f => c.set({ bubble: { x, y, show: 1 - f }, fade: 0.5 * (1 - f) })); await c.stay(2.2); await c.read();
  } },

  { id: 'end', part: '', title: 'Your turn', async go(c) { await c.cut('app.home()'); await c.tell('', 'Now it is your turn.', 'Map data \u00a9 OpenStreetMap contributors'); await c.stay(3); } },
];

/** The short looks of the small moving picture on the start page: part, from second, to second. Below zero: counted from the end of the part. */
export const TEASER = [['colours', 3.52, 5.6], ['frame', 1.55, 5.4], ['draw', -3.27, -0.17], ['colours', 1.2, 3.5]];
