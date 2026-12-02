// The Umpire Counter's own service worker: it lets that one page open with
// no network (the site owner, 2 Dec 2026: "offline support"). Registered only
// by /tools/umpire-counter, for that path alone, so no other page is ever
// controlled by it and every other page loads exactly as before.
//
// What it keeps (one cache, tt-umpire-v1): the page itself and the script,
// style and font files it needs, which are the ones the page's own HTML
// names and the ones the page says it loaded (a "keep" message). The page
// is always asked of the network first, so a deploy shows at once; only
// when the network does not answer is the kept copy used. Nothing a person
// typed or tapped is in the cache: the count lives in the page's own
// storage.
//
// It is also everything the site's Web Push worker is (sw.js, brought in
// below), because a browser gives a page one worker: with this one in
// charge of the Umpire Counter, a notification must still show for someone
// who has that page open, and turning notifications on from it must work.

importScripts("/sw.js");

const CACHE = "tt-umpire-v1";
const PAGE = "/tools/umpire-counter";
const KEEP_MAX = 300;

const sameOrigin = (url) => url.origin === self.location.origin;
/** Files that never change under their name: Next's hashed build files and the site's own icons. */
const isAsset = (url) => sameOrigin(url) && (url.pathname.startsWith("/_next/static/") || /^\/(icon-|apple-icon|badge-|favicon)/.test(url.pathname));
const pageHref = () => new URL(PAGE, self.location.origin).href;
/** One name for a file whatever follows a "?" (a build id a host may add): the path is what changes when the file does. */
const keyOf = (url) => url.origin + url.pathname;

/**
 * The build files a page's HTML names, in a tag or in the data Next writes into the page. That data is written in
 * pieces and a name can be cut in two, so only whole file names are taken, and one of these that is not there is
 * no failure: what the page says it loaded is what it needs.
 */
function filesIn(html) {
  const found = html.match(/static\/(?:chunks|css|media)\/[A-Za-z0-9_\-./%~@[\]()]+/g) || [];
  return found.filter((p) => /[.](?:js|css|woff2?|ttf|otf)$/.test(p)).map((p) => new URL("/_next/" + p, self.location.origin));
}

self.addEventListener("message", (event) => {
  const d = event.data;
  if (!d || d.type !== "tt-umpire-keep" || !Array.isArray(d.urls)) return;
  const said = d.urls
    .filter((u) => typeof u === "string" && u.length < 600)
    .map((u) => {
      try {
        return new URL(u, self.location.origin);
      } catch {
        return null;
      }
    })
    .filter((u) => u && isAsset(u));
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const page = pageHref();
      // The page as it is now. Offline right now: the copy already kept stays, and so does everything with it.
      let html = null;
      try {
        const res = await fetch(page, { credentials: "same-origin" });
        if (res.ok) {
          html = await res.clone().text();
          await cache.put(page, res);
        }
      } catch {
        html = null;
      }
      if (html === null) return;
      // Each file once, under its path; what the page says it loaded comes first, asked for exactly as the page did.
      const wanted = new Map();
      for (const u of said) if (wanted.size < KEEP_MAX && !wanted.has(keyOf(u))) wanted.set(keyOf(u), { href: u.href, needed: true });
      for (const u of filesIn(html)) if (wanted.size < KEEP_MAX && !wanted.has(keyOf(u))) wanted.set(keyOf(u), { href: u.href, needed: false });
      let missed = 0;
      await Promise.all(
        [...wanted].map(async ([key, file]) => {
          try {
            if (await cache.match(key)) return;
            const res = await fetch(file.href, { credentials: "same-origin" });
            if (res.ok) await cache.put(key, res);
            else if (file.needed) missed++;
          } catch {
            if (file.needed) missed++;
          }
        }),
      );
      // Files of an earlier build that this page no longer needs go.
      for (const req of await cache.keys()) if (req.url !== page && !wanted.has(req.url)) await cache.delete(req);
      // The page is told only when everything it loaded is kept, so it never says "opens with no network" too soon.
      if (said.length > 0 && missed === 0 && event.source) event.source.postMessage({ type: "tt-umpire-kept", files: wanted.size });
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }
  if (!sameOrigin(url)) return;

  // The page itself: the network first, the kept copy when it does not answer.
  if (req.mode === "navigate" && url.pathname === PAGE) {
    event.respondWith(
      (async () => {
        try {
          return await fetch(req);
        } catch (e) {
          const kept = await caches.match(pageHref());
          if (kept) return kept;
          throw e;
        }
      })(),
    );
    return;
  }

  // A build file: the kept copy when there is one (its name changes when it does), else the network.
  if (isAsset(url)) {
    event.respondWith(
      (async () => {
        const kept = await caches.match(keyOf(url));
        if (kept) return kept;
        return fetch(req);
      })(),
    );
  }
  // Everything else is left to the browser, exactly as with no worker.
});
