const CACHE_NAME = '24-cache-v10';
const urlsToCache = [
    './',
    './index.html',
    './about.html',
    './contact.html',
    './tools.html',
    './year-tracker.html',
    './countdown.html',
    './goal-reminder.html',
    './focus-mode.html',
    './dayquest.html',
    './dayquest.js',
    './settings.html',
    './login.html',
    './profile.html',
    './style.css',
    './script.js',
    './settings.js',
    './theme-manager.js',
    './supabase-config.js',
    './supabase-client.js',
    './auth.js',
    './tools.js',
    './utils.js',
    './manifest.json',
    './icons/icon-192.svg',
    './icons/icon-512.svg'
];

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(urlsToCache))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', event => {
    const cacheAllowlist = [CACHE_NAME];
    event.waitUntil(
        caches.keys().then(cacheNames => {
            return Promise.all(
                cacheNames.map(cacheName => {
                    if (!cacheAllowlist.includes(cacheName)) {
                        return caches.delete(cacheName);
                    }
                })
            );
        }).then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', event => {
    const reqUrl = event.request.url || '';

    // Always bypass cache for Supabase API/Auth, CDN SDK, and non-GET requests
    if (
        event.request.method !== 'GET' ||
        reqUrl.includes('.supabase.co') ||
        reqUrl.includes('cdn.jsdelivr.net')
    ) {
        return;
    }

    // Network-first with cache fallback for same-origin app shell files:
    // ensures theme/CSS/HTML updates arrive immediately online and still work 100% offline.
    event.respondWith(
        fetch(event.request)
            .then(networkResponse => {
                if (networkResponse && networkResponse.ok && reqUrl.startsWith(self.location.origin)) {
                    const copy = networkResponse.clone();
                    caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy));
                }
                return networkResponse;
            })
            .catch(() => caches.match(event.request))
    );
});
