// Fast open: pages wait at most 1.5 seconds for the network, then show the saved copy
// (the newer version still downloads in the background for next time).
// Images are saved once and reused. Only complete downloads are ever saved.
const CACHE_NAME = 'the-app-hub-v202612010123';
const CORE_ASSETS = ["./", "./index.html", "./manifest.json", "./icons/icon-192.png", "./icons/icon-512.png", "./apps/y2k.html", "./apps/shazam.html", "./apps/whitegold.html", "./apps/sugar.html"];
const WAIT_MS = 1500;
self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => Promise.all(CORE_ASSETS.map((u) => cache.add(new Request(u, {cache:'reload'})).catch(() => {})))));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
function save(req, res) {
  if (res && res.ok && res.status === 200) { const copy = res.clone(); return caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {}); }
  return Promise.resolve();
}
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const path = url.pathname;
  if (/\/img\/|\/icons\//.test(path)) {
    // images: saved copy first, network only the first time
    event.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((res) => { event.waitUntil(save(req, res)); return res; })));
    return;
  }
  const isPage = req.mode === 'navigate' || /\.html$|\/$/.test(path);
  if (!isPage) return; // PDFs, video, etc. go straight to the network
  const net = fetch(req, { cache: 'no-cache' }).then((res) => { event.waitUntil(save(req, res)); return res; });
  event.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => {
    if (!hit) return net.catch(() => caches.match('./index.html'));
    const slow = new Promise((resolve) => setTimeout(() => resolve(hit), WAIT_MS));
    return Promise.race([net.catch(() => hit), slow]);
  }));
});
