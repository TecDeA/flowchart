/* =====================================================================
   FlowStudio — Service Worker (PWA)
   Ubicación: /flowchart/sw.js   |   Alcance (scope): /flowchart/

   AISLAMIENTO RESPECTO AL PORTAL (https://tecdea.github.io/)
   ---------------------------------------------------------------------
   - Este SW solo intercepta peticiones GET cuyo origen sea el mismo
     Y cuya ruta esté DENTRO de su propio scope (/flowchart/), más una
     lista cerrada de CDNs usados por la app (Tailwind y Google Fonts).
   - Cualquier otra petición se ignora por completo (no se llama a
     respondWith), por lo que el resto del sitio no se ve afectado.
   - Todas las cachés llevan el prefijo "flowstudio-" y la limpieza en
     'activate' solo borra cachés con ese prefijo: nunca toca las
     cachés del SW del portal de nivel superior.
   - El registro se hace con ruta relativa ("sw.js") y scope "./",
     de modo que el navegador limita automáticamente su control a la
     carpeta /flowchart/ (un SW solo puede tener como máximo el scope
     del directorio donde reside el archivo).
   ===================================================================== */

const VERSION = '1.0.0';
const APP_CACHE  = `flowstudio-app-${VERSION}`;   // shell de la aplicación
const CDN_CACHE  = `flowstudio-cdn-${VERSION}`;   // Tailwind CDN + Google Fonts
const CACHE_PREFIX = 'flowstudio-';

// Ruta del scope calculada en tiempo de ejecución (funciona en
// tecdea.github.io/flowchart/, localhost, etc.)
const SCOPE_PATH = new URL(self.registration.scope).pathname;

// Recursos propios de la app que se guardan al instalar
const APP_ASSETS = [
    './',
    './index.html',
    './manifest.json',
    './img/favicon.ico',
    './img/icon-192.png',
    './img/icon-512.png',
    './img/icon-maskable-192.png',
    './img/icon-maskable-512.png'
];

// CDNs de terceros permitidos (lista cerrada)
const CDN_HOSTS = new Set([
    'cdn.tailwindcss.com',
    'fonts.googleapis.com',
    'fonts.gstatic.com'
]);

/* ---------------------------- INSTALACIÓN ---------------------------- */
self.addEventListener('install', (event) => {
    event.waitUntil(
        (async () => {
            const cache = await caches.open(APP_CACHE);
            // addAll falla entero si un recurso falla; se cachea uno a uno
            // para que un icono ausente no rompa la instalación.
            await Promise.allSettled(
                APP_ASSETS.map((url) =>
                    cache.add(new Request(url, { cache: 'reload' }))
                        .catch(() => console.warn('[FlowStudio SW] No se pudo cachear:', url))
                )
            );
            // Fuerza la activación de esta versión del SW
            await self.skipWaiting();
        })()
    );
});

/* ---------------------------- ACTIVACIÓN ----------------------------- */
self.addEventListener('activate', (event) => {
    event.waitUntil(
        (async () => {
            // Borra SOLO cachés de FlowStudio de versiones anteriores.
            // Las cachés del portal raíz (u otras apps) quedan intactas.
            const names = await caches.keys();
            await Promise.all(
                names
                    .filter((n) => n.startsWith(CACHE_PREFIX) && n !== APP_CACHE && n !== CDN_CACHE)
                    .map((n) => caches.delete(n))
            );
            // clients.claim() solo afecta a clientes dentro de /flowchart/
            await self.clients.claim();
        })()
    );
});

/* ------------------------------ FETCH -------------------------------- */
self.addEventListener('fetch', (event) => {
    const req = event.request;

    // Solo GET; el resto va directo a la red.
    if (req.method !== 'GET') return;

    let url;
    try {
        url = new URL(req.url);
    } catch {
        return;
    }

    // 1) Mismo origen: solo se gestiona lo que está DENTRO del scope
    //    /flowchart/. Todo lo demás (portal raíz u otras carpetas) se
    //    ignora y el SW no interfiere.
    const sameOrigin = url.origin === self.location.origin;
    const inScope = sameOrigin && (
        url.pathname === SCOPE_PATH || url.pathname.startsWith(
            SCOPE_PATH.endsWith('/') ? SCOPE_PATH : SCOPE_PATH + '/'
        )
    );

    // 2) CDNs permitidos para esta app (Tailwind, Google Fonts)
    const isAllowedCdn = CDN_HOSTS.has(url.hostname);

    if (!inScope && !isAllowedCdn) return; // fuera de nuestro ámbito: no intervenir

    // Navegaciones: caché primero + actualización en segundo plano
    if (req.mode === 'navigate') {
        event.respondWith(handleNavigation(req));
        return;
    }

    // CDNs: stale-while-revalidate (rápido y se mantiene al día)
    if (isAllowedCdn) {
        event.respondWith(staleWhileRevalidate(req, CDN_CACHE));
        return;
    }

    // Resto de recursos propios: caché primero
    event.respondWith(cacheFirst(req, APP_CACHE));
});

/* --------------------------- ESTRATEGIAS ------------------------------ */

async function handleNavigation(req) {
    const cache = await caches.open(APP_CACHE);
    const cached =
        (await cache.match('./index.html')) ||
        (await cache.match('./')) ||
        (await cache.match(req));

    // Actualiza el shell en segundo plano para la próxima visita
    const networkUpdate = fetch(req)
        .then((res) => {
            if (res && res.ok) cache.put('./index.html', res.clone());
            return res;
        })
        .catch(() => null);

    if (cached) {
        // Devuelve lo cacheado; la red sigue en segundo plano
        networkUpdate.catch(() => null);
        return cached;
    }
    const res = await networkUpdate;
    if (res) return res;

    return new Response(
        '<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8">' +
        '<meta name="viewport" content="width=device-width, initial-scale=1.0">' +
        '<title>Sin conexión — FlowStudio</title></head>' +
        '<body style="font-family:system-ui,sans-serif;background:#0f172a;color:#e2e8f0;' +
        'display:flex;align-items:center;justify-content:center;height:100vh;margin:0;">' +
        '<div style="text-align:center;"><h1>Sin conexión</h1>' +
        '<p>FlowStudio no está disponible ahora mismo. Vuelve a intentarlo cuando recuperes la conexión.</p></div>' +
        '</body></html>',
        { status: 503, statusText: 'Offline', headers: { 'Content-Type': 'text/html; charset=utf-8' } }
    );
}

async function cacheFirst(req, cacheName) {
    const cached = await caches.match(req);
    if (cached) return cached;

    try {
        const res = await fetch(req);
        if (res && (res.ok || res.type === 'opaque')) {
            const cache = await caches.open(cacheName);
            cache.put(req, res.clone());
        }
        return res;
    } catch {
        return new Response('', { status: 504, statusText: 'Gateway Timeout (offline)' });
    }
}

async function staleWhileRevalidate(req, cacheName) {
    const cache = await caches.open(cacheName);
    const cached = await cache.match(req);

    const network = fetch(req)
        .then((res) => {
            if (res && (res.ok || res.type === 'opaque')) {
                cache.put(req, res.clone());
            }
            return res;
        })
        .catch(() => null);

    return cached || (await network) ||
        new Response('', { status: 504, statusText: 'Gateway Timeout (offline)' });
}
