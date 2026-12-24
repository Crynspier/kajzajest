const CACHE_NAME = "kajzajest-shell-v2";
const SHELL_ASSETS = [
  "/",
  "/manifest.json",
  "/favicon.svg",
  "/icons/icon-192.png",
];

// Never intercept crawler, verification, manifest, or API files as HTML fallbacks.
const NAVIGATE_FALLBACK_DENYLIST = [
  /^\/api\//,
  /^\/sitemap\.xml$/,
  /^\/robots\.txt$/,
  /^\/llms\.txt$/,
  /^\/\.well-known\//,
  /^\/google[^/]*\.html$/,
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
  );
  self.clients.claim();
});

// Network-first strategy: live queue & menu data should never be stale;
// falls back to cached shell only when offline for normal app routes.
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (NAVIGATE_FALLBACK_DENYLIST.some((pattern) => pattern.test(url.pathname))) {
    return;
  }

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok && response.type === "basic") {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone)).catch(() => {});
        }
        return response;
      })
      .catch(() =>
        caches.match(request).then((cached) => {
          if (cached) return cached;
          return request.mode === "navigate" ? caches.match("/") : Response.error();
        })
      )
  );
});
