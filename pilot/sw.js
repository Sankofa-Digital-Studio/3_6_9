// Only cache the reviewed static practice shell. Never intercept API or account traffic.
const prefix = '369-quadratics-';
const version = prefix + 'dev1';
const files = ['quadratic-equations.html','quadratics.mjs','assessment-evidence.mjs',
  'manifest.webmanifest','icon-192.png','icon-512.png'].map(name => new URL(name, self.registration.scope).href);
self.addEventListener('install', event => event.waitUntil(
  caches.open(version).then(cache => cache.addAll(files.map(url => new Request(url, {cache:'reload'}))))
));
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const key of await caches.keys()) {
    if (key.startsWith(prefix) && key !== version) await caches.delete(key);
  }
  await self.clients.claim();
})()));
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || !files.includes(req.url)) return;
  event.respondWith(caches.open(version).then(async cache => (await cache.match(req)) || fetch(req)));
});
