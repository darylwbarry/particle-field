// Offline cache for field use.
const C = 'pf-1.8.3';
const FILES = ['./', 'index.html', 'app.js', 'core.js', 'guide.js', 'worker.js', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'reference_cards.pdf', 'reference_cards.png', 'demo/card_real_thumb.jpg', 'demo/tray_synthetic_thumb.jpg', 'demo/coin_synthetic_thumb.jpg'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { if (e.request.method !== 'GET') return; e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(res => { const cp = res.clone(); caches.open(C).then(c => c.put(e.request, cp)); return res; }))); });
