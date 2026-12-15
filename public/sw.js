/* PISO caches only this explicit, public offline shell. Never cache account HTML,
   RSC payloads, authentication, API responses, exports, or financial mutations. */
const CACHE = "piso-public-v1";
const OFFLINE = "/offline.html";
const PUBLIC_FILES = [OFFLINE, "/icons/piso-192.png", "/icons/piso-512.png", "/icons/piso-maskable-512.png", "/icons/apple-touch-icon.png"];

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    for (const path of PUBLIC_FILES) {
      const response = await fetch(new Request(path, { cache: "reload", credentials: "omit" }));
      if (!response.ok || response.redirected) throw new Error("Offline shell unavailable");
      await cache.put(path, response);
    }
    // Do not replace an active worker while a financial form might be open.
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith("piso-public-") && name !== CACHE).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        // The browser HTTP cache must not supply an old account document either.
        return await fetch(new Request(request, { cache: "no-store" }));
      } catch {
        const cache = await caches.open(CACHE);
        return await cache.match(OFFLINE) || new Response("PISO is offline. Reconnect to access your account. Nothing is queued.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
      }
    })());
  } else if (!url.search && PUBLIC_FILES.includes(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      return await cache.match(url.pathname) || fetch(request);
    })());
  }
  // Other requests use the network normally. No runtime cache or background sync.
});
