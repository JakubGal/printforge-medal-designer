// Takes the files that another app on the phone shares with the installed Trailtile, and does nothing else: it lays them aside and opens the page, which picks them up (src/ui/bring.js).
// It stands in a folder of its own, so no browser ever asks it for a page or a program of this site, and it cannot bring back an old version of them.
// The way out: take the line with the manifest out of index.html. Then the page removes this worker at the next visit.
const BOX = 'trailtile-shared';
addEventListener('install', () => skipWaiting());
addEventListener('fetch', e => { if (e.request.method === 'POST') e.respondWith(take(e.request)); });

async function take(request) {
  try {
    const files = (await request.formData()).getAll('run').filter(f => f.name); await caches.delete(BOX); const box = await caches.open(BOX);
    await Promise.all(files.slice(0, 20).map((f, i) => box.put(new URL(String(i), location), new Response(f, { headers: { 'X-Name': encodeURIComponent(f.name) } }))));
  } catch { /* the page finds nothing and says so */ }
  return Response.redirect(new URL('../../#shared', location), 303);
}
