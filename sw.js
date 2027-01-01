/* Thermo Academy offline shell and stale-while-revalidate cache. */
const CACHE_NAME = "thermo-academy-shell-v3";
const APP_ROOT = new URL(".", self.registration.scope).pathname;
const APP_URL = new URL(APP_ROOT, self.location.origin).href;
const SHELL_URLS = [APP_URL, APP_URL + "index.html", APP_URL + "manifest.webmanifest"];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(SHELL_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || !url.pathname.startsWith(APP_ROOT)) return;

  const cachePromise = caches.open(CACHE_NAME);

  if (request.mode === "navigate") {
    const networkResponse = fetch(request).then(response => {
      if (response && response.ok) {
        return cachePromise.then(cache => cache.put(request, response.clone())).then(() => response);
      }
      return response;
    }).catch(() => cachePromise.then(async cache =>
      (await cache.match(request)) || (await cache.match(APP_URL)) || (await cache.match(APP_URL + "index.html"))
    ));
    event.respondWith(networkResponse);
    return;
  }

  const cachedResponse = cachePromise.then(cache => cache.match(request));
  const networkUpdate = fetch(request).then(response => {
    if (response && response.ok) {
      return cachePromise.then(cache => cache.put(request, response.clone())).then(() => response);
    }
    return response;
  }).catch(() => null);

  event.waitUntil(networkUpdate.then(() => undefined));
  event.respondWith(cachedResponse.then(cached => cached || networkUpdate.then(response => response || Response.error())));
});
