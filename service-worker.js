// Instant open: pages show the saved copy right away, then the newest version downloads
// in the background. If it changed, the page is told so it can refresh.
// Images are saved once and reused. Only complete downloads are ever saved.
const CACHE_NAME = 'the-app-hub-v202612120001';
const CORE_ASSETS = ["./", "./index.html", "./manifest.json", "./icons/icon-192.png", "./icons/icon-512.png", "./apps/y2k.html", "./apps/shazam.html", "./apps/whitegold.html", "./apps/sugar.html"];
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
// Tell open pages a newer version was saved, so they can refresh. Sent again shortly after,
// and on request, because a page that is still loading can't hear it yet.
let changedAt = 0;
function send() { return self.clients.matchAll({ type: 'window' }).then((list) => list.forEach((c) => c.postMessage({ type: 'app-updated' }))); }
function tell() { changedAt = Date.now(); return send().then(() => new Promise((r) => setTimeout(r, 2000))).then(send); }
self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'hello' && changedAt && changedAt > (e.data.since || 0) && e.source) e.source.postMessage({ type: 'app-updated' });
});
// Download the page, save it, and report whether it changed from the saved copy.
function refresh(req, hit, clientId) {
  return fetch(req, { cache: 'no-cache' }).then((res) => {
    if (!res || !res.ok || res.status !== 200) return;
    if (!hit) return save(req, res);
    return Promise.all([res.clone().text(), hit.clone().text()]).then(([a, b]) => save(req, res).then(() => { if (a !== b) return tell(); }));
  }).catch(() => {});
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
  event.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => {
    if (!hit) return fetch(req, { cache: 'no-cache' }).then((res) => { event.waitUntil(save(req, res)); return res; }).catch(() => caches.match('./index.html'));
    event.waitUntil(refresh(req, hit.clone(), event.clientId || event.resultingClientId));
    return hit; // open instantly from the saved copy
  }));
});
