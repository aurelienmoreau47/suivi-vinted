// Réseau d'abord (pour recevoir les mises à jour), copie gardée en secours (pour marcher sans réseau chez Noz).
// Changer CACHE à chaque nouvelle version publiée.
const CACHE = 'suivi-vinted-12';
const FICHIERS = ['./', 'index.html', 'app.js', 'manifest.webmanifest', 'icone.svg', 'icone-180.png', 'icone-192.png', 'icone-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FICHIERS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // l'envoi au Sheet ne passe jamais par le cache
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { // no-cache : vérifie toujours auprès du site (GitHub garde les fichiers 10 minutes sinon)
    if (r.ok) { const copie = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copie)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
});
