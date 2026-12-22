/* Service Worker von FCF Staff: zeigt nur Mitteilungen an und öffnet beim Antippen die App. Speichert nichts zwischen, die App lädt immer frisch. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch (x) {}
  e.waitUntil(self.registration.showNotification(d.titel || 'FCF Staff', {body: d.text || '', icon: 'logo.png', badge: 'favicon.png', tag: d.ref || undefined, data: {url: d.url || './'}}));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const ziel = new URL(e.notification.data && e.notification.data.url || './', self.registration.scope), url = ziel.origin === self.location.origin ? ziel.href : self.registration.scope;
  e.waitUntil(self.clients.matchAll({type: 'window', includeUncontrolled: true}).then(l => { const c = l.find(x => x.url.startsWith(self.registration.scope)); return c ? c.focus().then(() => c.navigate(url)).catch(() => self.clients.openWindow(url)) : self.clients.openWindow(url); }));
});
