const CACHE = "jahesh-public-v6";
const SHELL = ["./connect.html", "./manifest.webmanifest", "./icon-32.png",
  "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png"];
const BYPASS = ["/api/", "/web/", "/library/", "/reservations/", "/notifications", "/reminders"];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE)
    .then(cache => Promise.allSettled(SHELL.map(asset => cache.add(asset))))
    .then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});

self.addEventListener("message", event => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (BYPASS.some(part => url.pathname.includes(part))) return;
  if (url.pathname.endsWith("/live")) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => caches.match("./connect.html")));
    return;
  }
  event.respondWith(fetch(request).then(response => {
    if (response && response.ok && response.type === "basic") {
      const copy = response.clone();
      caches.open(CACHE).then(cache => cache.put(request, copy)).catch(() => {});
    }
    return response;
  }).catch(() => caches.match(request)));
});
