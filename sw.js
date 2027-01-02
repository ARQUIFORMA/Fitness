// Solo cachea los ficheros públicos de la app. Las respuestas de /api/ (privadas) nunca.
const CACHE = 'fitness-7bd88afade';
// El detector de postura pesa unos 15 MB: se guarda aparte al usarlo por primera vez y no se vuelve a bajar.
const VENDOR = 'fitness-pose-0.5';
const SHELL = ['./', 'index.html', 'css/app.css', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
  'js/theme.js', 'js/main.js', 'js/api.js', 'js/store.js', 'js/sync.js', 'js/logic.js', 'js/ui.js', 'js/data.js', 'js/plans.js', 'js/marks.js', 'js/goals.js', 'js/science.js', 'js/figure.js', 'js/guides.js', 'js/technique.js', 'js/pose.js',
  'js/views/login.js', 'js/views/home.js', 'js/views/train.js', 'js/views/workout.js', 'js/views/player.js', 'js/views/run.js',
  'js/views/food.js', 'js/views/progress.js', 'js/views/hyrox.js', 'js/views/body.js', 'js/views/profile.js', 'js/views/mark.js', 'js/views/checklist.js', 'js/views/guide.js', 'js/views/bodyfat.js', 'js/schedule.js', 'js/views/calendar.js',
  'js/adapt.js', 'js/assess.js', 'js/plyo.js', 'js/views/assess.js', 'js/views/pain.js', 'js/stats.js', 'js/views/totals.js', 'js/backup.js', 'js/views/install.js', 'js/views/reps.js',
  'js/adjust.js', 'js/views/adjust.js', 'js/views/places.js', 'js/views/goal.js', 'js/update.js', 'js/version.js', 'js/warmup.js', 'js/views/warm.js', 'js/levels.js', 'js/views/meta.js', 'js/howto.js', 'js/poses.js', 'js/views/howto.js', 'js/views/plan.js', 'js/daily.js', 'js/views/daily.js'];
const PATHS = new Set(SHELL.map((p) => new URL(p, location.href).pathname));

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((p) => new Request(p, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== VENDOR).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Red primero (con 3 s de margen para el wifi malo del gimnasio) y caché como respaldo.
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.startsWith(new URL('vendor/pose-0.5/', location.href).pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(VENDOR);
      const saved = await cache.match(url.pathname);
      if (saved) return saved;
      const response = await fetch(event.request);
      if (response.ok) await cache.put(url.pathname, response.clone()).catch(() => {}); // sin sitio: se usa sin guardar
      return response;
    })());
    return;
  }
  if (!PATHS.has(url.pathname)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(event.request, { cache: 'no-cache', signal: AbortSignal.timeout(3000) });
      if (!response.ok) throw new Error(String(response.status));
      await cache.put(url.pathname, response.clone());
      return response;
    } catch {
      return (await cache.match(url.pathname)) ?? Response.error();
    }
  })());
});
