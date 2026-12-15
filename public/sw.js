// Service worker SORA : site rapide et utilisable même avec un réseau faible.
// Les données Supabase (commandes, stock, connexion) ne sont JAMAIS mises en cache.
const CACHE = 'sora-v8'
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './index.html']))) })
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()))
})
self.addEventListener('fetch', (e) => {
  const req = e.request
  const url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== location.origin) return // Supabase, polices, etc. : réseau direct
  if (req.mode === 'navigate') {
    // pages : réseau d'abord (toujours la dernière version), cache si hors ligne
    e.respondWith(fetch(req).then((r) => { const c = r.clone(); caches.open(CACHE).then((x) => x.put('./', c)); return r }).catch(() => caches.match('./')))
    return
  }
  // code et images : cache d'abord, puis réseau
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => {
    if (r.ok) { const c = r.clone(); caches.open(CACHE).then((x) => x.put(req, c)) }
    return r
  })))
})
