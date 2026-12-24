/* Service Worker der Elternseite: zeigt nur Mitteilungen an und öffnet beim Antippen die Seite des Teams. Speichert nichts zwischen. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch (x) {}
  e.waitUntil(self.registration.showNotification(d.titel || 'FC Frauenfeld', {body: d.text || '', icon: '../app-192.png', badge: '../favicon.png', tag: d.ref || undefined, renotify: !!d.ref, data: {team: d.team || ''}}));
});
self.addEventListener('notificationclick', e => {
  e.notification.close(); const t = e.notification.data && e.notification.data.team, url = self.registration.scope + (t ? '?t=' + encodeURIComponent(t) : '');
  e.waitUntil(self.clients.matchAll({type: 'window', includeUncontrolled: true}).then(l => { const c = l.find(x => x.url.split('#')[0] === url); return c ? c.focus() : self.clients.openWindow(url); }));
});
