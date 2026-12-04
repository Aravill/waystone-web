// Waystone service worker: shows push notifications and opens the right page on a tap.
// No caching, no offline pages.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
    let d = {};
    try { d = event.data ? event.data.json() : {}; } catch (e) { d = {}; }
    event.waitUntil(self.registration.showNotification(d.title || 'Waystone', {
        body: d.body || '',
        tag: d.tag || undefined,
        data: { url: d.url || '/' },
        icon: '/static/img/icon-192.png',
        badge: '/static/img/badge-96.png',
    }));
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const url = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href;
    event.waitUntil((async () => {
        const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        const mine = windows.find((c) => new URL(c.url).origin === self.location.origin);
        if (mine) {
            try {
                await mine.focus();
                if (mine.navigate) {
                    await mine.navigate(url);
                    return;
                }
            } catch (e) { /* fall through to a new window */ }
        }
        await self.clients.openWindow(url);
    })());
});
