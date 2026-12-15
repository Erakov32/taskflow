const CACHE_NAME = 'taskflow-pro-v5';
const APP_SHELL = [
  './',
  './index.html',
  './css/style.css',
  './js/config.js',
  './js/icons.js',
  './js/storage.js',
  './js/notifications.js',
  './js/native-bridge.js',
  './js/app.js',
  './manifest.json',
  './vendor/tailwindcss.js',
  './vendor/supabase-js@2.js',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.hostname.includes('supabase.co')) return;
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response && response.status === 200) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() => caches.match(event.request))
    );
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const taskId = event.notification.data?.taskId || '';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsArr) => {
      for (const client of clientsArr) {
        if ('focus' in client) {
          client.focus();
          if (taskId) client.postMessage({ type: 'OPEN_TASK', taskId });
          return;
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow('./index.html');
    })
  );
});

self.addEventListener('push', (event) => {
  if (!event.data) return;
  let payload = { title: 'TaskFlow Pro', body: 'Напоминание о задаче' };
  try { payload = event.data.json(); } catch { payload.body = event.data.text(); }
  event.waitUntil(
    self.registration.showNotification(payload.title || 'TaskFlow Pro', {
      body: payload.body || '',
      icon: './icons/icon-192.png',
      badge: './icons/icon-192.png',
      vibrate: [160, 80, 160],
      tag: payload.data?.taskId ? `task-${payload.data.taskId}` : 'tf-push',
      renotify: true,
      data: payload.data || {}
    })
  );
});
