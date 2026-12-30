// Faz o app abrir sem internet. Ao publicar mudanças, aumente VERSION.
const VERSION = 'msv-app-5';
const VENDOR = 'msv-vendor-1';
const SHELL = ['./', 'app.js', 'juiz.js', 'leitor.js', 'pose.js', 'store.js', 'style.css', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-180.png',
  'fonts/barlow-condensed-latin-600-normal.woff2', 'fonts/barlow-condensed-latin-700-normal.woff2'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION)
    .then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  // Outros apps no mesmo endereço também usam este armazenamento: só apaga versões deste.
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => /^msv-/.test(k) && k !== VERSION && k !== VENDOR).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (u.pathname.includes('/vendor/')) {
    e.respondWith(caches.open(VENDOR).then(async (c) => {
      const hit = await c.match(e.request);
      if (hit) return hit;
      const res = await fetch(e.request);
      if (res.ok) e.waitUntil(c.put(e.request, res.clone()).catch(() => {}));
      return res;
    }));
    return;
  }
  e.respondWith(caches.open(VERSION).then(async (c) =>
    (await c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })) ?? fetch(e.request)));
});
