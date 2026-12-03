// Naikkan nomor V tiap kali lu rilis versi baru
const V = 'catatan-v4';
const FILES = ['./', 'index.html', 'manifest.json', 'css/style.css', 'js/app.js', 'js/db.js',
  'js/parser.js', 'js/ai.js', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(FILES)));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))));
  self.clients.claim();
});
// Cache dulu, update diam-diam di belakang. Request POST (ke AI) tidak disentuh.
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  e.respondWith(caches.match(r, { ignoreSearch: true }).then(hit => {
    const net = fetch(r).then(res => {
      if (res.ok || res.type === 'opaque') caches.open(V).then(c => c.put(r, res.clone()));
      return res;
    }).catch(() => hit);
    return hit || net;
  }));
});
