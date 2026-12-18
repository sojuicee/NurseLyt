/* NurseLyt offline shell. Every release must have a new RELEASE and refreshed integrity hashes. */
const RELEASE = "2.0.1";
const PREFIX = "boardready:" + new URL(self.registration.scope).pathname + ":";
// prettier-ignore
const ASSETS = {
  "./index.html": "sha256-zApoJG5r/EKb+MV4sAGjpE1QOzBEWm9rqIkmTMtmSDI=",
  "./css/styles.css": "sha256-VnwB/9Hudk6d72XrHxHfgYa2MFviRJLxu1mINj8HIks=",
  "./data/content.js": "sha256-Ep7NGilRY6AJYsqRBkao8ukqGrKXQhaq4fFXBCdSqEk=",
  "./data/topics.js": "sha256-xB3nmqSuoHNMvPKBOPqhpuv0aWEnSzzgwmtEH4wMrYY=",
  "./js/search.js": "sha256-YODtrSf2xXMSsrZq9k9uenkMClZI7MQawaD2HTHDI4k=",
  "./js/storage.js": "sha256-DIiOI1+prENXd2lyVDF+YIXOWBDDhMzLT9O3HwfsreY=",
  "./js/boot.js": "sha256-Owj4LeQXWdF6txMi+02dSlqbWgnfQhRMDts0oNPjA20=",
  "./js/app.js": "sha256-ZzU9hct4hrL0BPa/7LHO33jEOGf3cKT0gWpOEQrjcBw=",
  "./js/pwa.js": "sha256-g64tTX8fIqmjBKZDcigmBp+fa0jw4bo3J7c/e6YkqqA=",
  "./manifest.webmanifest": "sha256-wb+ZyIopczQMoUMKnxNUloxLUyJSAFoOzGGPDJKE8WM=",
  "./assets/icons/icon-192.png": "sha256-l797cdqevTiSYyoXiyhFPG+79P2qX+GCm/72/MVqcEY=",
  "./assets/icons/icon-512.png": "sha256-XjsYa5BnU+GgzOy0oJ45nRdz/1gf8InVGa2UXpbLUG8=",
  "./assets/icons/apple-touch-icon.png": "sha256-kpG+K31ht295/Qg8M8NXhg5LmarzYx8s2svbMAJRnYg=",
  "./assets/icons/maskable-512.png": "sha256-XjsYa5BnU+GgzOy0oJ45nRdz/1gf8InVGa2UXpbLUG8="
};
const REVISION = "ece946163c0449a0";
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
