const BASE = "/quranenc";
const PAGES = 'qe-pages-1', FILES = 'qe-files-1';
const LIMIT = { [PAGES]: 150, [FILES]: 120 };
const offline = (l) => BASE + '/' + l + '/offline/';
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(FILES).then((c) => c.addAll(["en","ur","ar"].map(offline))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  // Only this site's caches: the address is shared with other projects.
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('qe-') && k !== PAGES && k !== FILES).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
const keep = async (name, req, res) => {
  if (!res.ok || res.redirected) return;
  const c = await caches.open(name);
  await c.put(req, res);
  const keys = (await c.keys()).filter((k) => !k.url.endsWith('/offline/'));
  for (const k of keys.slice(0, Math.max(0, keys.length - LIMIT[name]))) await c.delete(k);
};
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || !url.pathname.startsWith(BASE + '/')) return;
  const path = url.pathname.slice(BASE.length);
  if (path.startsWith('/pagefind/')) return;
  if (path.startsWith('/_astro/')) { // the name changes with the content
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => { e.waitUntil(keep(FILES, req, res.clone())); return res; })));
    return;
  }
  const page = req.mode === 'navigate';
  if (!page && !/\.(json|png|webmanifest)$/.test(path)) return;
  e.respondWith(fetch(req).then((res) => { e.waitUntil(keep(page ? PAGES : FILES, page ? url.origin + url.pathname : req, res.clone())); return res; })
    .catch(async (err) => {
      const hit = await caches.match(page ? url.origin + url.pathname : req);
      if (hit) return hit;
      if (page) return (await caches.match(offline(path.split('/')[1]))) || (await caches.match(offline('en')));
      throw err;
    }));
});