// Rien n'est mis en cache : le jeu a toujours besoin du serveur. Sert à l'installation et aux notifications.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(list => {
    const url = new URL(e.notification.data || './', self.registration.scope).href;
    return list[0] ? list[0].focus().then(c => c.navigate(url)) : self.clients.openWindow(url);
  }));
});
