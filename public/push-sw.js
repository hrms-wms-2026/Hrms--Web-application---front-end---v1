/**
 * Shows a popup when a notification arrives while the app is closed, and opens the right page on a click.
 * It caches nothing and never touches page requests. The payload is WebPushPayload in the backend's
 * NotificationWebPushDeliveryHandler; the opened address is handled by open-notification.routes.ts.
 */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  const message = readMessage(event.data);
  const params = new URLSearchParams();
  for (const key of ['notificationId', 'eventKey', 'relatedEntityType', 'relatedEntityId']) {
    if (message[key]) params.set(key, message[key]);
  }
  // The browser requires a popup for every push, so an unreadable one still shows something.
  event.waitUntil(
    self.registration.showNotification(message.title || 'New notification', {
      body: message.body || '',
      icon: '/assets/brand/crownus-mark.png',
      tag: message.tag || 'notification',
      renotify: !message.silent,
      silent: Boolean(message.silent),
      data: { url: `/notifications/open?${params}` },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(open(event.notification.data.url));
});

function readMessage(data) {
  try {
    return data.json() || {};
  } catch {
    return {};
  }
}

async function open(url) {
  const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  // A signed-out tab has nobody listening; a new one asks for the sign-in and then goes to the page.
  const tab = tabs.find((client) => !new URL(client.url).pathname.startsWith('/auth/'));
  if (!tab) return self.clients.openWindow(url);
  await tab.focus();
  tab.postMessage({ type: 'open-notification', url });
}
