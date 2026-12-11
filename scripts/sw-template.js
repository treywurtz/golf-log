// Fairway Folio offline mode (made by scripts/make-offline.js — edit the template, not dist/sw.js).
// - The whole website is kept on the phone, so the app opens with no signal.
// - Opening the app tries the internet first for the newest version, but gives up after 3 seconds
//   (spotty signal on a course) and uses the copy on the phone instead.
// - Talking to Supabase (rounds, friends, photos) isn't touched here; the app already saves rounds
//   on the phone and sends them when there's signal.
const VERSION = '__VERSION__';
const CACHE = 'golflog-' + VERSION;
const FILES = [/*__FILES__*/];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('golflog-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('slow')), ms);
    promise.then((r) => { clearTimeout(t); resolve(r); }, (err) => { clearTimeout(t); reject(err); });
  });
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Supabase, maps, fonts from elsewhere: not ours

  // Opening a page: internet first (newest version), the phone's copy if it's slow or offline.
  if (req.mode === 'navigate') {
    const page = FILES.includes(url.pathname) ? url.pathname : '/index.html';
    e.respondWith(
      withTimeout(fetch(req), 3000)
        .then((res) => (res.ok ? res : caches.match(page).then((hit) => hit || res)))
        .catch(() => caches.match(page).then((hit) => hit || caches.match('/index.html'))),
    );
    return;
  }

  // App files (scripts, fonts, icons): the phone's copy first; their names change when they change.
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
      }
      return res;
    })),
  );
});
