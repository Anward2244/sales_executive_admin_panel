// Service Worker for Web Push (W3C VAPID / FCM Web) notifications
self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// Handle incoming Web Push messages from backend
self.addEventListener('push', (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      payload = {
        title: 'Whatnot Admin Alert',
        message: event.data.text()
      };
    }
  }

  const notificationData = payload.data && typeof payload.data === 'object' ? payload.data : {};
  const title = payload.title || notificationData.title || 'Whatnot Admin Alert';
  const body =
    payload.message ||
    payload.body ||
    notificationData.message ||
    notificationData.body ||
    'You have a new update in Whatnot Admin Panel.';
  const targetUrl =
    payload.url ||
    notificationData.url ||
    payload.clickAction ||
    notificationData.clickAction ||
    '/notifications';

  const options = {
    body,
    icon: payload.icon || notificationData.icon || '/favicon.svg',
    badge: payload.badge || notificationData.badge || '/favicon.svg',
    tag: payload.tag || notificationData.tag || `whatnot-push-${Date.now()}`,
    renotify: true,
    requireInteraction: Boolean(payload.requireInteraction),
    data: {
      ...notificationData,
      url: targetUrl
    }
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

// Handle notification clicks: focus existing tab or open target URL
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const rawUrl = event.notification?.data?.url || '/';
  const targetUrl = new URL(rawUrl, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (let i = 0; i < clientList.length; i++) {
        const client = clientList[i];
        if (client.url.startsWith(self.location.origin)) {
          if ('navigate' in client && client.url !== targetUrl) {
            return client.navigate(targetUrl).then((navigated) => (navigated || client).focus());
          }
          return client.focus();
        }
      }
      return self.clients.openWindow(targetUrl);
    })
  );
});
