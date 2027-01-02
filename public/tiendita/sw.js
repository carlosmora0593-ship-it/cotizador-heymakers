const CACHE_NAME = "nuvoor-store-v42-ajolote";
const APP_SCOPE = new URL(self.registration.scope);
const APP_ASSETS = [
  new URL("../personal/panel.css?v=20261125-1552", APP_SCOPE).href,
  new URL("../personal/guias.css?v=20261212-1400", APP_SCOPE).href,
  new URL("../personal/pin-dueno.js?v=20261228-2110", APP_SCOPE).href,
  new URL("../personal/disputas.js?v=20261212-1400", APP_SCOPE).href,
  new URL("../personal/checkin.js?v=20261226-2020", APP_SCOPE).href,
  new URL("../personal/guias.js?v=20261212-1400", APP_SCOPE).href,
  new URL("../ajustes-bento.js?v=20270101-2145", APP_SCOPE).href,
  new URL("../herramientas.js?v=20270101-2145", APP_SCOPE).href,
  new URL("../tutorial.js?v=20270102-0840", APP_SCOPE).href,
  new URL("../ajolote.js?v=20270102-0840", APP_SCOPE).href,
  new URL("../img/marca/star.png", APP_SCOPE).href,
  new URL("../personal/semana.js?v=20261212-1400", APP_SCOPE).href,
  new URL("../personal/semana-ui.js?v=20261212-1400", APP_SCOPE).href,
  new URL("../personal/actividades.js?v=20261125-1552", APP_SCOPE).href,
  new URL("../personal/admin.js?v=20261125-1552", APP_SCOPE).href,
  new URL("../personal/panel.js?v=20261216-2312", APP_SCOPE).href,
  new URL("../restaurante/personal-panel.css", APP_SCOPE).href,
  new URL("../restaurante/personal-fase1.css", APP_SCOPE).href,
  new URL("../restaurante/actividades.css", APP_SCOPE).href,
  new URL("../caja-concilia.js", APP_SCOPE).href,
  new URL("../caja-concilia.css", APP_SCOPE).href,
  new URL("../menu-cajon.css?v=20261127-1900", APP_SCOPE).href,
  new URL("../menu-cajon.js?v=20261127-1900", APP_SCOPE).href,
  new URL("../nuvoor-telefono.css?v=20261205-2200", APP_SCOPE).href,
  new URL("../nuvoor-telefono.js?v=20261205-2200", APP_SCOPE).href,
  new URL("nube-store.js?v=20270101-1851", APP_SCOPE).href,
  new URL("../costos/motor.js?v=20270101-1851", APP_SCOPE).href,
  new URL("../costos/dibujos.js?v=20270101-1851", APP_SCOPE).href,
  new URL("../costos/guia.js?v=20270101-1851", APP_SCOPE).href,
  new URL("../costos/costos.css?v=20270101-1851", APP_SCOPE).href,
  new URL("../letra/barlow-condensed-800-italic.woff2", APP_SCOPE).href,
  new URL("dibujos-store.js?v=20270101-1851", APP_SCOPE).href,
  new URL("costos-store.js?v=20270101-2145", APP_SCOPE).href,
  new URL("costos-store.css?v=20270101-1851", APP_SCOPE).href,
  APP_SCOPE.href,
  new URL("index.html", APP_SCOPE).href,
  new URL("manifest.webmanifest", APP_SCOPE).href,
  new URL("icons/tiendita.svg", APP_SCOPE).href,
  new URL("../config.js", APP_SCOPE).href,
  new URL("../facturacion-pos.js?v=20261228-2030", APP_SCOPE).href,
  new URL("bloqueo-store.css?v=20261121-2100", APP_SCOPE).href,
  new URL("../bloqueo-pin.css?v=20261121-2100", APP_SCOPE).href,
  new URL("../bloqueo.css?v=20261104-1712", APP_SCOPE).href,
  new URL("../bloqueo.js?v=20261104-1712", APP_SCOPE).href
];
/* La pantalla de bloqueo es la misma en todo Nuvoor: sus archivos viven fuera de /tiendita/ y también se guardan para que funcione sin internet. */
const COMPARTIDOS = ["../caja-concilia.js", "../caja-concilia.css", "../bloqueo.css", "../bloqueo-pin.css", "../bloqueo.js"].map(r => new URL(r, APP_SCOPE).pathname);
const CONFIG_URL = new URL("../config.js", APP_SCOPE).pathname;

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => (key.startsWith("makers-tiendita-") || key.startsWith("nuvoor-store-")) && key !== CACHE_NAME).map(key => caches.delete(key))
  )).then(() => self.clients.claim()));
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  /* La librería de la cuenta viene de fuera: sin ella, al abrir sin internet Store no reconocía el negocio. Se usa la guardada y se renueva por detrás. */
  if (url.hostname === "cdn.jsdelivr.net" && url.pathname.includes("/@supabase/supabase-js")) {
    event.respondWith(caches.open(CACHE_NAME).then(async cache => {
      const guardada = await cache.match(url.href), nueva = fetch(new Request(url.href, {mode:"cors", credentials:"omit"})).then(async r => { if (r.ok) await cache.put(url.href, r.clone()); return r; });
      if (!guardada) return nueva;
      event.waitUntil(nueva.catch(() => {}));
      return guardada;
    }));
    return;
  }
  if (url.origin !== APP_SCOPE.origin) return;
  const inApp = url.pathname.startsWith(APP_SCOPE.pathname);
  const personal = APP_ASSETS.some(asset => new URL(asset).pathname === url.pathname);
  if (!inApp && !personal && url.pathname !== CONFIG_URL && url.pathname !== new URL("../facturacion-pos.js", APP_SCOPE).pathname && !COMPARTIDOS.includes(url.pathname)) return;

  if (request.mode === "navigate") {
    event.respondWith(fetch(request).then(response => {
      if (response.ok) caches.open(CACHE_NAME).then(cache => cache.put(request, response.clone()));
      return response;
    }).catch(async () => await caches.match(request, {ignoreSearch:true}) || await caches.match(APP_SCOPE.href) || await caches.match(new URL("index.html", APP_SCOPE).href)));
    return;
  }

  event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => {
    if (response.ok) caches.open(CACHE_NAME).then(cache => cache.put(request, response.clone()));
    return response;
  })));
});
