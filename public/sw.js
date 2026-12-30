/* Workspace PWA service worker — shell cache + offline fallback.
 *
 * Bump VERSION on every production deploy so installed clients activate
 * the new worker immediately (skipWaiting + clients.claim + reload).
 */
const VERSION = "pm-pwa-v3";
const CACHE = `workspace-shell-${VERSION}`;
const PRECACHE = [
  "/offline.html",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-192.png",
  "/icons/icon-maskable-512.png",
  "/logo.svg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) =>
        Promise.all(
          PRECACHE.map((url) =>
            cache.add(url).catch(() => undefined),
          ),
        ),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim())
      .then(() =>
        self.clients.matchAll({ type: "window" }).then((clients) => {
          for (const client of clients) {
            client.postMessage({ type: "WORKSPACE_SW_ACTIVATED", version: VERSION });
          }
        }),
      ),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING" || event.data?.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
  if (event.data?.type === "GET_VERSION") {
    event.source?.postMessage?.({ type: "WORKSPACE_SW_VERSION", version: VERSION });
  }
});

function isSensitive(url) {
  return (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/login") ||
    url.pathname.startsWith("/register") ||
    url.pathname.startsWith("/auth") ||
    url.pathname.startsWith("/pending-approval")
  );
}

/* Only content-hashed build files are safe to serve cache-first. Dev chunks keep the same
 * name across edits (e.g. /_next/static/chunks/app/page.js), so caching them pins stale code. */
const HASHED_FILE = /(?:^|[-.~_])[0-9a-f]{8,}(?=[-.~_])/;

function isImmutableAsset(url) {
  if (!url.pathname.startsWith("/_next/static/")) return false;
  const file = url.pathname.slice(url.pathname.lastIndexOf("/") + 1);
  return HASHED_FILE.test(file);
}

function isIconOrManifest(url) {
  return (
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/logo.svg" ||
    url.pathname === "/favicon.ico" ||
    url.pathname === "/icons/icon-192.png" ||
    url.pathname.endsWith(".webmanifest") ||
    url.pathname === "/manifest.webmanifest" ||
    url.pathname === "/manifest.webmanifest/" ||
    url.pathname.includes("manifest")
  );
}

const IS_LOCAL_DEV = ["localhost", "127.0.0.1", "[::1]"].includes(self.location.hostname);

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  if (IS_LOCAL_DEV) return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (isSensitive(url)) return;
  /* Always hit the network for the worker script itself (also Cache-Control: no-store). */
  if (url.pathname === "/sw.js") return;

  // Navigations: network-first, fall back to cache / offline page.
  if (request.mode === "navigate" || request.headers.get("accept")?.includes("text/html")) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() =>
          caches.match(request).then((cached) => cached || caches.match("/offline.html")),
        ),
    );
    return;
  }

  if (isImmutableAsset(url)) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          }),
      ),
    );
    return;
  }

  /* Icons + manifest: network-first so deploys replace the PWA mark quickly. */
  if (isIconOrManifest(url)) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => caches.match(request)),
    );
  }
});
