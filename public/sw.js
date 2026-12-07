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

self.addEventListener('push', (event) => {
  let data;
  try { data = event.data?.json(); } catch { data = null; }
  const path = typeof data?.path === 'string' && /^#\/[a-z]+(?:\/[0-9a-f-]{36})?$/.test(data.path) ? data.path : '#/notifications';
  event.waitUntil(self.registration.showNotification('APEX', {
    body: typeof data?.body === 'string' ? data.body.slice(0, 180) : 'Open APEX to review an update.',
    tag: typeof data?.tag === 'string' ? data.tag.slice(0, 80) : 'apex',
    icon: new URL('icon-192.png', self.registration.scope).href,
    data: { path },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const path = event.notification.data?.path;
  const url = new URL(self.registration.scope);
  if (typeof path === 'string' && /^#\/[a-z]+(?:\/[0-9a-f-]{36})?$/.test(path)) url.hash = path;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const existing = windows.find((window) => window.url.startsWith(self.registration.scope));
    if (existing) {
      const navigated = await existing.navigate(url.href);
      if (navigated) return navigated.focus();
    }
    return self.clients.openWindow(url.href);
  })());
});
