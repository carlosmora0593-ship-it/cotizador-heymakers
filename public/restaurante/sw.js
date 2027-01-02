// Sello Restaurant: 20270102-0840
const CACHE_NAME = "nuvoor-restaurant-v103-ajolote";
const MEDIOS_CACHE = "nuvoor-restaurant-medios-v1";
const APP_SCOPE = new URL(self.registration.scope);
const APP_ASSETS = [
  new URL("red-local.js?v=20261128-0930", APP_SCOPE).href,
  new URL("red-local.css?v=20261128-0930", APP_SCOPE).href,
  new URL("pantalla-cocina.js?v=20261227-0600", APP_SCOPE).href,
  new URL("pantalla-cocina.css?v=20261227-0600", APP_SCOPE).href,
  new URL("../personal/semana.js?v=20261212-1400", APP_SCOPE).href,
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
  new URL("../personal/semana-ui.js?v=20261212-1400", APP_SCOPE).href,
  new URL("../personal/actividades.js?v=20261125-1552", APP_SCOPE).href,
  new URL("personal-jornada.js?v=20261125-1552", APP_SCOPE).href,
  new URL("../caja-concilia.css", APP_SCOPE).href,
  APP_SCOPE.href,
  new URL("index.html", APP_SCOPE).href,
  new URL("manifest.webmanifest", APP_SCOPE).href,
  new URL("tema-nuvoor.css?v=20261119-1428", APP_SCOPE).href,
  new URL("limpio.css?v=20261130-2000", APP_SCOPE).href,
  new URL("estilo-2027.css?v=20261229-2159", APP_SCOPE).href,
  new URL("estilo-2027.js?v=20261227-0230", APP_SCOPE).href,
  new URL("servicio-2027.css?v=20261227-0230", APP_SCOPE).href,
  new URL("cocina-2027.css?v=20261227-0600", APP_SCOPE).href,
  new URL("administracion-2027.css?v=20261227-0900", APP_SCOPE).href,
  new URL("compras-2027.css?v=20261229-2159", APP_SCOPE).href,
  new URL("inventario-2027.css?v=20261229-2159", APP_SCOPE).href,
  new URL("inventario-datos.js?v=20270101-2100", APP_SCOPE).href,
  new URL("inventario.js?v=20270101-2100", APP_SCOPE).href,
  new URL("dibujos-tanda.js?v=20270101-2235", APP_SCOPE).href,
  new URL("dibujos-opciones.js?v=20270101-2235", APP_SCOPE).href,
  new URL("preguntas-2027.css?v=20270101-2235", APP_SCOPE).href,
  new URL("rendimiento-datos.js?v=20270101-2100", APP_SCOPE).href,
  new URL("rendimiento.js?v=20270101-2100", APP_SCOPE).href,
  new URL("rendimiento.css?v=20270101-2100", APP_SCOPE).href,
  new URL("compras.js?v=20270101-2100", APP_SCOPE).href,
  new URL("compras-datos.js?v=20261229-2159", APP_SCOPE).href,
  new URL("dibujos-insumos.js?v=20270101-2100", APP_SCOPE).href,
  new URL("../costos/motor.js?v=20270101-1851", APP_SCOPE).href,
  new URL("../costos/dibujos.js?v=20270101-1851", APP_SCOPE).href,
  new URL("../costos/guia.js?v=20270101-1851", APP_SCOPE).href,
  new URL("../costos/costos.css?v=20270101-1851", APP_SCOPE).href,
  new URL("factura-en-linea.js?v=20261228-2030", APP_SCOPE).href,
  new URL("factura-en-linea.css?v=20261228-2030", APP_SCOPE).href,
  new URL("../vendor/qrcode-generator-1.4.4.js", APP_SCOPE).href,
  new URL("dibujos-platillos.js?v=20261227-0230", APP_SCOPE).href,
  new URL("candado.css?v=20261226-1700", APP_SCOPE).href,
  new URL("../personal/pin-unico.js?v=20261226-1800", APP_SCOPE).href,
  new URL("../personal/pin-unico.css?v=20261226-1700", APP_SCOPE).href,
  new URL("../letra/barlow-condensed-800-italic.woff2", APP_SCOPE).href,
  new URL("../nuvoor-telefono.css?v=20261205-2200", APP_SCOPE).href,
  new URL("../nuvoor-telefono.js?v=20261205-2200", APP_SCOPE).href,
  new URL("catalogo-alimentos.js?v=1", APP_SCOPE).href,
  new URL("personal-api.js?v=1", APP_SCOPE).href,
  new URL("personal-api.js?v=20261228-2030", APP_SCOPE).href,
  new URL("personal-admin.js?v=1", APP_SCOPE).href,
  new URL("personal-panel.js?v=20261227-0900", APP_SCOPE).href,
  new URL("personal-panel.css?v=20261116-1726", APP_SCOPE).href,
  new URL("personal-semana.js", APP_SCOPE).href,
  new URL("personal-semana-ui.js", APP_SCOPE).href,
  new URL("personal-fase1.css", APP_SCOPE).href,
  new URL("personal-jornada.js", APP_SCOPE).href,
  new URL("actividades.js", APP_SCOPE).href,
  new URL("actividades.css", APP_SCOPE).href,
  new URL("puerta-imprenta.css", APP_SCOPE).href,
  new URL("../bloqueo.css?v=20261104-1712", APP_SCOPE).href,
  new URL("../bloqueo-pin.css?v=20261121-2100", APP_SCOPE).href,
  new URL("../bloqueo.js?v=20261104-1712", APP_SCOPE).href,
  new URL("../marca/n-64.png", APP_SCOPE).href,
  new URL("../marca/n-192.png", APP_SCOPE).href,
  new URL("../marca/palabra-96.png", APP_SCOPE).href,
  new URL("../config.js", APP_SCOPE).href,
  new URL("../facturacion-pos.js?v=20261228-2030", APP_SCOPE).href,
  new URL("icons/icon-192.png", APP_SCOPE).href,
  new URL("icons/icon-512.png", APP_SCOPE).href,
  new URL("icons/icon-180.png", APP_SCOPE).href
];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => (key.startsWith("makers-restaurant-") || key.startsWith("nuvoor-restaurant-")) && key !== CACHE_NAME && key !== MEDIOS_CACHE).map(key => caches.delete(key))
  )).then(() => self.clients.claim()));
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if(url.protocol === "https:" && /^[a-z0-9]+\.supabase\.co$/.test(url.hostname) &&
      url.pathname.startsWith("/storage/v1/object/public/restaurant-medios/")) {
    event.respondWith(caches.open(MEDIOS_CACHE).then(async cache => {
      const cached = await cache.match(request);
      if(cached) return cached;
      const response = await fetch(new Request(request,{mode:"cors",credentials:"omit"}));
      if(response.ok) await cache.put(request,response.clone());
      return response;
    }));
    return;
  }
  const configPath = new URL("../config.js", APP_SCOPE).pathname;
  const fiscalPath = new URL("../facturacion-pos.js", APP_SCOPE).pathname;
  const compartido = APP_ASSETS.some(ref=>new URL(ref).pathname===url.pathname);
  if (url.origin !== APP_SCOPE.origin || (!url.pathname.startsWith(APP_SCOPE.pathname) && !compartido)) return;

  // La liga de una invitación puede traer un código privado. No se guarda
  // su dirección ni la respuesta de acceso en el caché del dispositivo.
  if (["personal.html","jornada.html"].some(p=>url.pathname === new URL(p, APP_SCOPE).pathname)) {
    event.respondWith(fetch(new Request(request,{cache:"no-store"})).catch(()=>new Response(
      '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><p>Conéctate a internet para confirmar tu acceso a Nuvoor.</p>',
      {status:503,headers:{"Content-Type":"text/html;charset=utf-8","Cache-Control":"no-store"}}
    )));
    return;
  }
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).then(response => {
      if (response.ok) caches.open(CACHE_NAME).then(cache => cache.put(request, response.clone()));
      return response;
    }).catch(async () => {
      return await caches.match(request, { ignoreSearch: true }) ||
        await caches.match(APP_SCOPE.href) ||
        await caches.match(new URL("index.html", APP_SCOPE).href);
    }));
    return;
  }

  event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => {
    if (response.ok) caches.open(CACHE_NAME).then(cache => cache.put(request, response.clone()));
    return response;
  })));
});
