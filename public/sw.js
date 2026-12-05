const shell = 'apex-shell-v1';
self.addEventListener('install', (event) => {
  const url = new URL('offline.html', self.registration.scope);
  event.waitUntil(caches.open(shell).then((cache) => cache.add(url)));
});
self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate' || !event.request.url.startsWith(self.registration.scope)) return;
  event.respondWith(fetch(event.request).catch(async () => {
    const fallback = await caches.match(new URL('offline.html', self.registration.scope));
    return fallback || new Response('APEX is offline.', { status: 503 });
  }));
});
