/* NurseLyt offline shell. Every release must have a new RELEASE and refreshed integrity hashes. */
const RELEASE = "2.0.2";
const PREFIX = "boardready:" + new URL(self.registration.scope).pathname + ":";
const ASSETS = {
  "./index.html": "sha256-xm9R9O2f3WIb5rUtOBfYdbDmz6x5FJgeMtatgedECjI=",
  "./css/styles.css": "sha256-Oe+kqHN2fgAYeOCm5hKzTcMfNZe9OsNKfOykTBXIs54=",
  "./data/content.js": "sha256-Ep7NGilRY6AJYsqRBkao8ukqGrKXQhaq4fFXBCdSqEk=",
  "./data/topics.js": "sha256-xB3nmqSuoHNMvPKBOPqhpuv0aWEnSzzgwmtEH4wMrYY=",
  "./js/search.js": "sha256-hq2duzhatl+t2cZ5BZEagQ2zw8zTe8sJ4PHl7vubIbM=",
  "./js/storage.js": "sha256-XpcADjCpQe6tt2q/X0qXU3FRxMMO/O4XfBnz9IWGbPk=",
  "./js/boot.js": "sha256-3JPQY5sknnCmXAC/OhRfdv3/gJGx0mSm/CpCR+re5D8=",
  "./js/app.js": "sha256-kvFwAKglHXirPW9XEnUhUvjVDb4fEFlFu9pJ+DfXAaI=",
  "./js/pwa.js": "sha256-8l04FTYm7jUWrtWHnnwVT8Z23LZfHXAFpt+mXv+tdac=",
  "./manifest.webmanifest": "sha256-wb+ZyIopczQMoUMKnxNUloxLUyJSAFoOzGGPDJKE8WM=",
  "./assets/icons/icon-192.png": "sha256-l797cdqevTiSYyoXiyhFPG+79P2qX+GCm/72/MVqcEY=",
  "./assets/icons/icon-512.png": "sha256-XjsYa5BnU+GgzOy0oJ45nRdz/1gf8InVGa2UXpbLUG8=",
  "./assets/icons/apple-touch-icon.png": "sha256-kpG+K31ht295/Qg8M8NXhg5LmarzYx8s2svbMAJRnYg=",
  "./assets/icons/maskable-512.png": "sha256-XjsYa5BnU+GgzOy0oJ45nRdz/1gf8InVGa2UXpbLUG8="
};
const REVISION = "b028412d5ef8ddbd";
const CACHE = PREFIX + RELEASE + ":" + REVISION;
const SCOPE = new URL(self.registration.scope);
const INDEX = new URL("./index.html", SCOPE);
const INTEGRITY = new Map(
  Object.entries(ASSETS).map(([path, hash]) => [
    new URL(path, SCOPE).href,
    hash,
  ]),
);
const URLS = [...INTEGRITY.keys()];
function verifiedRequest(url) {
  return new Request(url, { cache: "reload", integrity: INTEGRITY.get(url) });
}
self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      try {
        await cache.addAll(URLS.map(verifiedRequest));
      } catch (error) {
        await caches.delete(CACHE);
        throw error;
      }
    })(),
  );
});
// Do not skipWaiting: active study sessions keep the original app version.
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith(PREFIX) && name !== CACHE)
          await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const isEntry =
    req.mode === "navigate" &&
    (url.pathname === SCOPE.pathname || url.pathname === INDEX.pathname);
  if (!isEntry && !INTEGRITY.has(url.href)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE),
        key = isEntry ? INDEX.href : url.href,
        hit = await cache.match(key);
      if (hit) return hit;
      const response = await fetch(verifiedRequest(key));
      if (!response.ok) throw Error("Required release file unavailable");
      try {
        await cache.put(key, response.clone());
      } catch (error) {
        console.warn("NurseLyt could not cache the repaired asset.", error);
      }
      return response;
    })(),
  );
});
self.addEventListener("message", (event) => {
  if (!event.data || event.data.type !== "CHECK_OFFLINE" || !event.ports[0])
    return;
  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(CACHE);
        const keys = await cache.keys();
        const cached = new Set(keys.map((request) => request.url));
        event.ports[0].postMessage({
          ready: URLS.every((url) => cached.has(url)),
          release: RELEASE,
        });
      } catch (e) {
        event.ports[0].postMessage({ ready: false, release: RELEASE });
      }
    })(),
  );
});
