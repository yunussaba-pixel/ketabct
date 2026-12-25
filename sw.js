const CACHE = "jahesh-public-v15";
const SHELL = ["./connect.html", "./guide.html", "./qr.html", "./manifest.webmanifest", "./icon-32.png",
  "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png"];
const BYPASS = ["/api/", "/web/", "/library/", "/reservations/", "/notifications", "/reminders"];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE)
    .then(cache => Promise.allSettled(SHELL.map(asset => cache.add(asset))))
    .then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    try {
      if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
    } catch {}
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("message", event => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("push", event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = {}; }
  const title = typeof data.title === "string" && data.title ? data.title : "اعلان تازه در جهش";
  const body = typeof data.body === "string" && data.body
    ? data.body : "اعلان تازه‌ای در حساب شما ثبت شد. برای دیدن جزئیات، برنامه را باز کنید.";
  const url = typeof data.url === "string" && data.url.startsWith("./") ? data.url : "./connect.html";
  event.waitUntil(self.registration.showNotification(title, {
    body, icon: "./icon-192.png", badge: "./icon-32.png", dir: "rtl", lang: "fa",
    tag: "jahesh-generic-notice", renotify: false, data: { url }
  }));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || "./connect.html";
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
    for (const client of list) {
      if ("focus" in client) return client.focus();
    }
    return self.clients.openWindow(target);
  }));
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (BYPASS.some(part => url.pathname.includes(part))) return;
  if (url.pathname.endsWith("/live")) return;

  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const preloaded = await event.preloadResponse;
        if (preloaded) return preloaded;
      } catch {}
      try { return await fetch(request); }
      catch { return (await caches.match("./connect.html")) || Response.error(); }
    })());
    return;
  }

  /* دارایی‌های نسخه‌دار (?v=): پاسخ کش‌شده فوری + تازه‌سازی در پس‌زمینه */
  event.respondWith((async () => {
    const cached = await caches.match(request);
    const network = fetch(request).then(response => {
      if (response && response.ok && response.type === "basic") {
        const copy = response.clone();
        caches.open(CACHE).then(cache => cache.put(request, copy)).catch(() => {});
      }
      return response;
    });
    if (cached) {
      network.catch(() => {});
      return cached;
    }
    try { return await network; }
    catch { return Response.error(); }
  })());
});
