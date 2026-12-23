/* Service Worker von «Fussball für Alle»: zeigt nur Mitteilungen an und öffnet beim Antippen die Seite. Speichert nichts zwischen. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch (x) {}
  e.waitUntil(self.registration.showNotification(d.titel || 'Fussball für Alle', {body: d.text || '', icon: '../app-192.png', badge: '../favicon.png', tag: d.ref || undefined}));
});
self.addEventListener('notificationclick', e => {
  e.notification.close(); const url = self.registration.scope;
  e.waitUntil(self.clients.matchAll({type: 'window', includeUncontrolled: true}).then(l => { const c = l.find(x => x.url.startsWith(url)); return c ? c.focus() : self.clients.openWindow(url); }));
});
