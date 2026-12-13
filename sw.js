/* Mon espace — service worker (hors ligne) */
const CACHE = "mon-espace-v15";
const ASSETS = ["./", "./index.html", "./style.css", "./app.js", "./firebase-config.js",
  "./manifest.json", "./icon-192.png", "./icon-512.png",
  "https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.css"];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.allSettled(ASSETS.map((a) => c.add(a))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* met en cache la réponse (clone) sans faire échouer la requête */
function stash(req, res) {
  const copy = res.clone();
  caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
  return res;
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || !req.url.startsWith("http")) return;

  const url = new URL(req.url);
  const isPage =
    req.mode === "navigate" ||
    url.pathname === "/" ||
    url.pathname.endsWith(".html") ||
    url.pathname.endsWith(".json");

  if (isPage) {
    /* Pages / manifest : réseau d'abord (pour récupérer les mises à jour),
       puis cache, puis index.html hors ligne. */
    e.respondWith(
      fetch(req)
        .then((res) => stash(req, res))
        .catch(() =>
          caches.match(req).then((hit) => hit || caches.match("./index.html"))
        )
    );
  } else {
    /* Assets (JS, images, polices…) : cache d'abord, puis réseau + mise en cache. */
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req)
            .then((res) => stash(req, res))
            .catch(() => caches.match("./index.html"))
      )
    );
  }
});
