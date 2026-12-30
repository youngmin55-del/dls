// 네트워크 우선, 끊기면 저장본
const C = 'dls-v4.3.1';
const FILES = ['./', 'index.html', 'js/rules.js', 'js/calc.js', 'js/lawdata.js', 'js/export.js', 'js/hwpx-base.js', 'js/report.js', 'js/company.js', 'js/diagram.js', 'js/kbc.js', 'js/parcels.js', 'js/sitegeo.js', 'js/landinfo.js', 'js/uses.js', 'js/bldreg.js', 'js/kbclaw.js', 'js/site3d.js', 'js/outsource.js', 'js/folder.js', 'js/change.js', 'js/devel.js', 'js/layout.js', 'js/hyeonhwang.js', 'js/sync.js', 'js/app.js', 'icons/dls-ci-white-256.png', 'manifest.webmanifest', 'icons/icon-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('dls-') && n !== C).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const copy = r.clone(); caches.open(C).then(c => c.put(e.request, copy)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./'))));
});
