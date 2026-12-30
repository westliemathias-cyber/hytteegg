// Lagrer appen på telefonen så den virker uten dekning på hytta.
// Øk versjonen når filer endres, både her og VERSION i app.js.
const CACHE = 'hytteegg-17';
const FILES = ['./', 'index.html', 'style.css', 'plan.js', 'quotes.js', 'samples.js', 'sound.js', 'app.js', 'manifest.webmanifest',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  ...['trond', 'tone', 'marie', 'mathias', 'christian', 'kristine'].map((name) => `birds/${name}.png`)];

self.addEventListener('install', (e) => {
  // «reload» henter alltid ferske filer. Ellers kan nettleseren gi oss gamle den har spart på i opptil 10 minutter.
  const fresh = FILES.map((file) => new Request(file, { cache: 'reload' }));
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(fresh)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('hytteegg-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.location.origin)) return;
  e.respondWith(caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: true })).then((hit) => hit || fetch(e.request)));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((all) => (all[0] ? all[0].focus() : self.clients.openWindow('./'))));
});
