// v4: зөвхөн хуудас (navigate) офлайн нөөц ба hash-тай /_next/static файлыг кэшлэнэ.
// Зураг, API, RSC (?_rsc) зэрэг бусад хүсэлтэд огт оролцохгүй — v3 бүх GET-ийг
// DYNAMIC_CACHE-д хадгалж, баннер/зураг шинэчлэгдсэний дараа хард сэргээлт (SW-г
// тойрдог) хийх хүртэл хуучин эсвэл хоосон харагдах асуудал үүсгэж байв.
const STATIC_CACHE = 'eseller-static-v4';
const PAGE_CACHE = 'eseller-pages-v4';
const STATIC_ASSETS = ['/offline', '/manifest.json'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(STATIC_CACHE).then((c) => c.addAll(STATIC_ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== STATIC_CACHE && k !== PAGE_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Hash-тай (өөрчлөгддөггүй) build файлууд: кэш эхэлж.
  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(
      caches.match(request).then((cached) => cached || fetch(request).then((res) => {
        if (res.ok) { const clone = res.clone(); caches.open(STATIC_CACHE).then((c) => c.put(request, clone)); }
        return res;
      }))
    );
    return;
  }

  // Хуудас: үргэлж сүлжээнээс; зөвхөн офлайн үед сүүлийн хуулбар эсвэл /offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok) { const clone = res.clone(); caches.open(PAGE_CACHE).then((c) => c.put(request, clone)); }
          return res;
        })
        .catch(() => caches.match(request).then((cached) => cached || caches.match('/offline')))
    );
  }
  // Бусад бүх хүсэлт (зураг, API, RSC, видео) — хөтөч шууд сүлжээнээс авна.
});

self.addEventListener('push', (event) => {
  const data = event.data?.json() || {};
  event.waitUntil(self.registration.showNotification(data.title || 'Eseller.mn', {
    body: data.body || '', icon: '/icons/icon-192x192.png', badge: '/icons/icon-72x72.png',
    data: { url: data.url || '/' }, vibrate: [200, 100, 200], requireInteraction: data.important || false,
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification.data?.url || '/';
  event.waitUntil(clients.matchAll({ type: 'window' }).then((list) => { for (const c of list) { if (c.url === url && 'focus' in c) return c.focus(); } if (clients.openWindow) return clients.openWindow(url); }));
});
