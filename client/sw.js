'use strict';

// Keep installation lightweight. Large game modules are cached on first use,
// rather than downloading the entire game before the service worker activates.
<<<<<<< HEAD
const CACHE_NAME = 'school-battle-cache-v191';
=======
const CACHE_NAME = 'school-battle-cache-v188';
>>>>>>> 20a8c9a95dc74229f6b0ff26bb294f5e37a2823b
const SHELL_ASSETS = ['/manifest.json', '/css/style.css'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => Promise.all(SHELL_ASSETS.map(url =>
        cache.add(url).catch(error => console.warn('[SW] shell cache skip:', url, error?.message))
      )))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then(names => Promise.all(names.filter(name => name !== CACHE_NAME).map(name => caches.delete(name))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // APIs and Socket.IO must always use the live server.
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/socket.io/')) {
    event.respondWith(fetch(request));
    return;
  }

  // HTML can contain deployment-specific values, so prefer the network and
  // fall back to cache only when offline.
  if (request.mode === 'navigate' || /\.html$/i.test(url.pathname) || url.pathname === '/') {
    event.respondWith(
      fetch(request).then(response => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, copy)).catch(() => {});
        }
        return response;
      }).catch(() => caches.match(request).then(cached => cached || caches.match('/index.html') || Response.error()))
    );
    return;
  }

  // JS/CSS/images: return the cached asset immediately, then refresh it in the
  // background. This avoids a network round-trip on every screen/module visit.
  event.respondWith(
    caches.open(CACHE_NAME).then(async cache => {
      const cached = await cache.match(request);
      const update = fetch(request).then(response => {
        if (response.ok) cache.put(request, response.clone()).catch(() => {});
        return response;
      });
      if (cached) {
        event.waitUntil(update.catch(() => {}));
        return cached;
      }
      return update.catch(() => Response.error());
    })
  );
});

// ---- Web Push：サイトを閉じていても届く通知（勉強終了・緊急ステージ）。送り元は server/managers/PushManager.js ----
self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (e) { d = { body: event.data ? event.data.text() : '' }; }
  const options = {
    body: d.body || '',
    tag: d.tag || undefined,
    icon: '/images/icons/icon-192x192.png',
    badge: '/images/icons/icon-192x192.png',
    vibrate: [200, 100, 200],
    data: { url: d.url || '/' }
  };
  event.waitUntil(self.registration.showNotification(d.title || 'SchoolBattle', options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      for (const c of list) { if ('focus' in c) return c.focus(); }
      return self.clients.openWindow ? self.clients.openWindow(url) : undefined;
    })
  );
});
