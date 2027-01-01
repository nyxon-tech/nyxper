// The page for when there is no network: always the newest when there is one. The models are kept by worker.js.
const KEEP = "nyxper-page";
const FILES = ["./", "page.css", "page.js", "scene.js", "menu.js", "captions.js", "worker.js", "nyxper.js", "shelf.js", "nyxper.wasm", "replay.json", "icon.svg", "nyxon.svg", "nyxon.woff2", "vazirmatn.woff2", "weights.webp"];

oninstall = (e) => e.waitUntil(caches.open(KEEP).then((c) => Promise.allSettled(FILES.map((f) => c.add(f)))));
onfetch = (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || /^\/(words|speech)\//.test(u.pathname)) return;
  e.respondWith(
    fetch(e.request).then(
      async (r) => {
        if (r.status === 200) await caches.open(KEEP).then((c) => c.put(e.request, r.clone())).catch(() => {});
        return r;
      },
      async () => (await caches.match(e.request, { ignoreSearch: true })) ?? Response.error(),
    ),
  );
};
