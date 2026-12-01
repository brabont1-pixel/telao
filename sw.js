// Telão — service worker (deixa o app instalável e abrindo rápido)
const CACHE = 'telao-v641';
const SHELL = ['/', '/index.html', '/style.css', '/app.js', '/rtc.js', '/icons.js', '/camfx.js', '/emoji.js', '/config.js', '/manifest.webmanifest',
               '/icons/icon-192.png', '/icons/icon-512.png', '/icons/icon.svg', '/icons/favicon.svg'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Rede primeiro (sempre a versão mais nova); cache só se estiver offline
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if(e.request.method !== 'GET' || url.origin !== location.origin || url.pathname === '/version.json' || url.pathname.startsWith('/api/')) return;
  e.respondWith(
    fetch(e.request).then(res => {
      if(res.ok){ const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request).then(r => r || caches.match('/index.html')))
  );
});
// v6.40: avisos com o Telão fechado (push)
self.addEventListener('push', e => {
  let d = {};
  try{ d = e.data ? e.data.json() : {}; }catch(x){ d = { body: e.data ? e.data.text() : '' }; }
  const url = typeof d.url === 'string' && /^\/#(canal|call)=[0-9a-z-]{2,40}$/.test(d.url) ? d.url : '/';
  e.waitUntil(self.registration.showNotification(String(d.title || 'Telão').slice(0, 100), {
    body: String(d.body || '').slice(0, 200),
    icon: typeof d.icon === 'string' && /^https:\/\//.test(d.icon) ? d.icon : '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: String(d.tag || 'telao'), renotify: true,
    requireInteraction: !!d.ring,
    vibrate: d.ring ? [300, 150, 300, 150, 300] : [120, 60, 120],
    data: { url },
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const w = list.find(c => new URL(c.url).origin === location.origin);
    if(w){ w.postMessage({ t: 'telao-open', url }); return w.focus(); }
    return self.clients.openWindow(url);
  }));
});
