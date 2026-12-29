const CACHE_NAME = '24-cache-v7';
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
    './life-moments.html',
    './settings.html',
    './login.html',
    './profile.html',
    './admin.html',
    './style.css',
    './script.js',
    './settings.js',
    './admin.js',
    './theme-manager.js',
    './storage-service.js',
    './supabase-config.js',
    './supabase-client.js',
    './auth.js',
    './tools.js',
    './utils.js',
    './manifest.json',
    './icons/icon-192.svg',
    './icons/icon-512.svg',
    './icons/upi-qr.png'
];

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => {
                return cache.addAll(urlsToCache);
            })
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', event => {
    const cacheAllowlist = [CACHE_NAME];
    event.waitUntil(
        caches.keys().then(cacheNames => {
            return Promise.all(
                cacheNames.map(cacheName => {
                    if (cacheAllowlist.indexOf(cacheName) === -1) {
                        return caches.delete(cacheName);
                    }
                })
            );
        }).then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', event => {
    const reqUrl = event.request.url || '';
    // Always bypass cache for Supabase API & Auth requests and non-GET requests
    if (
        event.request.method !== 'GET' ||
        reqUrl.includes('.supabase.co') ||
        reqUrl.includes('cdn.jsdelivr.net')
    ) {
        return;
    }

    event.respondWith(
        caches.match(event.request)
            .then(response => {
                return response || fetch(event.request);
            })
    );
});
