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

// Cache 2.5D game assets (sprites & pet sprite sheets) on first use for fast offline play
// Phaser loader uses fetch/XHR so we match pathname rather than request.destination alone.
registerRoute(
  ({ url, sameOrigin }) => sameOrigin && /\/game-assets\//.test(url.pathname),
  new CacheFirst({
    cacheName: 'tg-game-assets-v25d',
    plugins: [new ExpirationPlugin({ maxEntries: 180, maxAgeSeconds: 60 * 24 * 3600 })],
  })
);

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

interface PushPayloadData {
  title?: string;
  body?: string;
  url?: string;
  tag?: string;
  notification_id?: string;
  kind?: string;
  route?: string;
  metadata?: Record<string, unknown>;
  timestamp?: number;
}

function toSafeSameOriginUrl(rawUrl: string | undefined): string {
  const fallback = './';
  if (!rawUrl || typeof rawUrl !== 'string') return fallback;
  const trimmed = rawUrl.trim();
  if (!trimmed || /^(javascript|data|vbscript):/i.test(trimmed)) return fallback;
  try {
    const resolved = new URL(trimmed, self.location.origin + '/');
    if (resolved.origin !== self.location.origin) return fallback;
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return fallback;
    return `${resolved.pathname}${resolved.search}${resolved.hash}`;
  } catch {
    return fallback;
  }
}

// Web Push notification handler (Android PWA + iOS Home Screen PWA 16.4+)
// IMPORTANT: Always display a visible notification on iOS Safari to prevent push revocation.
self.addEventListener('push', (event) => {
  let data: PushPayloadData = {};
  if (event.data) {
    try {
      data = event.data.json() as PushPayloadData;
    } catch {
      data = { title: 'Together Garden 💕', body: event.data.text() };
    }
  }

  const title = (data.title ?? 'Together Garden 💕').slice(0, 80);
  const safeUrl = toSafeSameOriginUrl(data.url);
  const tag = (data.tag ?? (data.kind ? `${data.kind}` : 'together-garden')).slice(0, 80);

  const options: NotificationOptions & { renotify?: boolean; timestamp?: number } = {
    body: (data.body ?? 'Có hoạt động mới trong khu vườn của hai đứa!').slice(0, 180),
    icon: './icons/icon-192.png',
    badge: './icons/icon-192.png',
    tag,
    renotify: Boolean(data.notification_id || data.kind === 'message_sent'),
    timestamp: typeof data.timestamp === 'number' ? data.timestamp : Date.now(),
    data: {
      url: safeUrl,
      notification_id: data.notification_id,
      kind: data.kind,
      route: data.route,
      metadata: data.metadata ?? {},
    },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const payload = (event.notification.data ?? {}) as {
    url?: string;
    notification_id?: string;
    kind?: string;
    route?: string;
    metadata?: Record<string, unknown>;
  };
  const safePath = toSafeSameOriginUrl(payload.url);
  const absoluteTarget = new URL(safePath, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (clients) => {
      for (const client of clients) {
        try {
          if (new URL(client.url).origin === self.location.origin) {
            client.postMessage({
              type: 'NOTIFICATION_NAVIGATE',
              payload: {
                url: safePath,
                notification_id: payload.notification_id,
                kind: payload.kind,
                route: payload.route,
                metadata: payload.metadata ?? {},
              },
            });
            if ('focus' in client) return await client.focus();
            return;
          }
        } catch {
          // Ignore malformed client URLs
        }
      }
      return self.clients.openWindow(absoluteTarget);
    })
  );
});
