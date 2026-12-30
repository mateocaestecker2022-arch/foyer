// Ouvre l'appli sans réseau. Réseau d'abord : une mise à jour publiée arrive tout de suite.
self.window = self; importScripts('config.js'); // config.js écrit dans window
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

// ── Rappels de l'agenda ──
self.addEventListener('push', e => {
  const { titre, texte, lien, fini } = e.data.json();
  // Bouton affiché sur Android ; l'iPhone l'ignore, toucher la notification y ouvre le jour concerné.
  const actions = fini ? [{ action: 'fini', title: fini.evenements.length > 1 ? 'Tout terminé' : 'Terminé' }] : [];
  e.waitUntil(self.registration.showNotification(titre, { body: texte, icon: 'icons/192.png', badge: 'icons/badge.png', lang: 'fr', actions, data: { lien, fini } }));
});
async function terminer({ lien, fini }) {
  try {
    const { endpoint, keys } = (await self.registration.pushManager.getSubscription()).toJSON();
    const { url, cle } = self.FOYER;
    const r = await fetch(`${url}/rest/v1/rpc/foyer_terminer_rappel`, { method: 'POST', headers: { apikey: cle, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_endpoint: endpoint, p_auth: keys.auth, p_evenements: fini.evenements, p_jour: fini.jour }) });
    if (!r.ok) throw new Error(r.status);
  } catch {
    await self.registration.showNotification('« Terminé » n\'a pas été enregistré', { body: 'Touche ici pour le cocher dans Foyer.', icon: 'icons/192.png', badge: 'icons/badge.png', lang: 'fr', data: { lien } });
  }
}
self.addEventListener('notificationclick', e => {
  e.notification.close();
  if (e.action === 'fini') return e.waitUntil(terminer(e.notification.data));
  const adresse = new URL(e.notification.data?.lien || './', self.registration.scope).href;
  e.waitUntil((async () => {
    const [ouverte] = await self.clients.matchAll({ type: 'window' });
    if (ouverte) try { await ouverte.navigate(adresse); return await ouverte.focus(); } catch { /* page non contrôlée : en ouvrir une */ }
    return self.clients.openWindow(adresse);
  })());
});
