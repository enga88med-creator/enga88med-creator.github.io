/* offline shell — streams are never cached */
var CACHE = 'quran-radio-v15';
var ASSETS = [
  './', './index.html', './styles.css', './app.js', './stations.js', './ayat.js',
  './manifest.webmanifest', './icon.svg', './icons/icon-192.png', './icons/icon-512.png',
  './fonts/amiri-400.woff2', './fonts/amiri-700.woff2', './fonts/cairo-400.woff2'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    var old = keys.filter(function (k) { return k !== CACHE; });
    return Promise.all(old.map(function (k) { return caches.delete(k); })).then(function () {
      return self.clients.claim().then(function () {
        if (!old.length) return; /* first install: nothing stale to refresh */
        /* a new version replaced an old one: reload open pages so the update is visible at once */
        return self.clients.matchAll({ type: 'window' }).then(function (cs) {
          cs.forEach(function (c) { try { if (c.navigate) c.navigate(c.url); } catch (err) {} });
        });
      });
    });
  }));
});

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  var u;
  try { u = new URL(e.request.url); } catch (err) { return; }
  if (u.origin !== self.location.origin) return; /* streams and fonts elsewhere: pass through */

  /* pages: always try the network first so a new version shows up immediately */
  if (e.request.mode === 'navigate' || (e.request.headers.get('accept') || '').indexOf('text/html') > -1) {
    e.respondWith(
      fetch(e.request).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put('./index.html', copy); });
        return res;
      }).catch(function () { return caches.match('./index.html'); })
    );
    return;
  }

  /* assets: cache first, refresh in the background */
  e.respondWith(
    caches.match(e.request).then(function (hit) {
      var network = fetch(e.request).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
        return res;
      }).catch(function () { return hit; });
      return hit || network;
    })
  );
});
