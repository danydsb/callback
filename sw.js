self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => { // réseau d'abord, copie locale hors ligne
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const c = r.clone(); caches.open('callback').then((k) => k.put(e.request, c)); } return r; }).catch(() => caches.match(e.request)));
});
self.addEventListener('push', (e) => { const n = e.data.json(); e.waitUntil(self.registration.showNotification(n.title, { body: n.body, icon: 'icons/icon-192.png', data: n.id })); });
self.addEventListener('notificationclick', (e) => { e.notification.close(); e.waitUntil((async () => { const url = './' + (e.notification.data ? '#s-' + e.notification.data : ''); const w = (await clients.matchAll({ type: 'window' }))[0]; if (w) { await w.navigate(url).catch(() => {}); return w.focus(); } return clients.openWindow(url); })()); });
