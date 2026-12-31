// Notifications (Web Push), in the service worker Workbox generates: it loads
// this file (vite.config.js `importScripts`). The server sends { title, body,
// url, tag }; a tap opens the app at `url`, or brings it forward and goes there.

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }
  // Every push has to show something: Safari stops a site's pushes after silent ones.
  event.waitUntil(
    self.registration.showNotification(data.title || 'Terminator', {
      body: data.body || '',
      tag: data.tag || undefined,
      icon: '/pwa-192x192.png',
      badge: '/pwa-64x64.png',
      data: { url: data.url || '/' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const path = event.notification.data?.url || '/';
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const open = windows.find((w) => 'focus' in w);
      if (open) {
        open.postMessage({ type: 'open', path }); // the app goes there itself (lib/push.js)
        await open.focus().catch(() => {}); // allowed from a real tap
        return;
      }
      await self.clients.openWindow(path);
    })(),
  );
});
