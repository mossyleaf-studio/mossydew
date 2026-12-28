const STATIC_CACHE = 'mossydew-static-v2';
const SHELL_CACHE = 'mossydew-shell-v2';

let clearing = Promise.resolve();

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((key) => ![STATIC_CACHE, SHELL_CACHE].includes(key)).map((key) => caches.delete(key))))
            .then(() => self.clients.claim()),
    );
});

async function cacheFirst(request) {
    const cache = await caches.open(STATIC_CACHE);
    const cached = await cache.match(request);
    if (cached) return cached;
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
}

async function networkFirst(request) {
    await clearing;
    const cache = await caches.open(SHELL_CACHE);
    try {
        const response = await fetch(request);
        if (response.ok && !response.redirected) cache.put(request, response.clone());
        return response;
    } catch (error) {
        return (await cache.match(request)) ?? (await cache.match('/')) ?? Response.error();
    }
}

self.addEventListener('fetch', (event) => {
    const { request } = event;
    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;

    const signingOut = request.method === 'POST' && url.pathname === '/logout';
    if (signingOut || (request.mode === 'navigate' && url.pathname.startsWith('/login'))) {
        clearing = caches.delete(SHELL_CACHE);
        event.waitUntil(clearing);
        return;
    }
    if (request.method !== 'GET') return;

    if (/^\/build(-e2e)?\/assets\//.test(url.pathname) || url.pathname.startsWith('/icons/')) {
        event.respondWith(cacheFirst(request));
    } else if (request.mode === 'navigate') {
        event.respondWith(networkFirst(request));
    }
});
