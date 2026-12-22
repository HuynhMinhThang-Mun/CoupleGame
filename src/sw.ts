/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core';
import { cleanupOutdatedCaches, precacheAndRoute, createHandlerBoundToURL } from 'workbox-precaching';
import { registerRoute, NavigationRoute } from 'workbox-routing';
import { CacheFirst } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};

clientsClaim();
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

// SPA offline fallback — always serve cached index.html for navigation requests
// except Supabase API routes.
try {
  const navHandler = createHandlerBoundToURL('index.html');
  registerRoute(
    new NavigationRoute(navHandler, {
      denylist: [/^\/api\//, /supabase\.co/],
    })
  );
} catch {
  // Handled gracefully during dev/test environments
}

// Cache static images/icons with CacheFirst
registerRoute(
  ({ request }) => request.destination === 'image',
  new CacheFirst({
    cacheName: 'tg-images-v1',
    plugins: [new ExpirationPlugin({ maxEntries: 60, maxAgeSeconds: 30 * 24 * 3600 })],
  })
);

// Allow user-triggered safe version update without losing offline queue or session
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// Web Push notification handler (Android PWA + iOS Home Screen PWA)
self.addEventListener('push', (event) => {
  if (!event.data) return;
  let data: { title?: string; body?: string; url?: string; tag?: string } = {};
  try {
    data = event.data.json();
  } catch {
    data = { title: 'Together Garden', body: event.data.text() };
  }

  const title = data.title ?? 'Together Garden 💕';
  const options: NotificationOptions = {
    body: data.body ?? 'Có hoạt động mới trong khu vườn của hai đứa!',
    icon: './icons/icon-192.png',
    badge: './icons/icon-192.png',
    tag: data.tag ?? 'together-garden',
    data: { url: data.url ?? './' },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data as { url?: string })?.url ?? './';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) return client.focus();
      }
      return self.clients.openWindow(targetUrl);
    })
  );
});
