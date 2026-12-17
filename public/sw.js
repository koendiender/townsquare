/* Service worker: lets the Town Square be installed as an app and start
 * without a connection. The page itself is always fetched fresh when online;
 * the fingerprinted build files are cached once they have been loaded. */
const CACHE = "townsquare-v1";
const SHELL = ["./", "static/manifest.json", "static/apple-icon.png"];

self.addEventListener("install", event => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then(cache => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches
      .keys()
      .then(keys =>
        Promise.all(
          keys.filter(key => key !== CACHE).map(key => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const { request } = event;
  const url = new URL(request.url);
  // only this site's own GET requests; live data is never cached
  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    /\/(sessions|rtc-config|metrics)$/.test(url.pathname)
  ) {
    return;
  }
  // the page: network first, so a new version is picked up right away
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then(response => {
          const copy = response.clone();
          caches.open(CACHE).then(cache => cache.put("./", copy));
          return response;
        })
        .catch(() => caches.match("./"))
    );
    return;
  }
  // build files and images: cache first
  if (/\/(js|css|img|fonts|media|static)\//.test(url.pathname)) {
    event.respondWith(
      caches.match(request).then(
        cached =>
          cached ||
          fetch(request).then(response => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(CACHE).then(cache => cache.put(request, copy));
            }
            return response;
          })
      )
    );
  }
});
