// Ouvre l'appli sans réseau. Réseau d'abord : une mise à jour publiée arrive tout de suite.
const CACHE = 'foyer-v1';
const FICHIERS = ['./', 'style.css', 'app.js', 'config.js', 'vendor/supabase.js', 'manifest.webmanifest', 'icons/192.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FICHIERS))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(l => Promise.all(l.filter(k => k.startsWith('foyer-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copie = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copie))); }
    return r;
  }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || Response.error()));
});
