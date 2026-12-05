// Naikkan nomor V tiap kali lu rilis versi baru
const V = 'catatan-v6';
const FILES = ['./', 'index.html', 'manifest.json', 'css/style.css', 'js/app.js', 'js/db.js',
  'js/parser.js', 'js/ai.js', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', e => {
  // cache: 'reload' = abaikan cache browser, ambil file terbaru dari server
  e.waitUntil(caches.open(V).then(c => Promise.all(FILES.map(f => fetch(f, { cache: 'reload' }).then(r => c.put(f, r))))));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  if (new URL(r.url).origin === location.origin) {
    // file aplikasi: online ambil yang terbaru, offline pakai cache
    e.respondWith(fetch(r, { cache: 'no-cache' }).then(res => {
      if (res.ok) caches.open(V).then(c => c.put(r, res.clone()));
      return res;
    }).catch(() => caches.match(r, { ignoreSearch: true })));
    return;
  }
  // font dan lainnya: cache dulu
  e.respondWith(caches.match(r).then(hit => hit || fetch(r).then(res => {
    if (res.ok || res.type === 'opaque') caches.open(V).then(c => c.put(r, res.clone()));
    return res;
  })));
});
