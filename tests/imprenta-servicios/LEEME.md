Los servicios de impresión, de cotizar a liberar, con datos de ejemplo.

Sirve `public` en un puerto y corre `PTO=8765 node <prueba>.mjs [ancho alto prefijo]` (necesita puppeteer-core y @sparticuz/chromium).

- `sv1`: el recorrido completo tocando los botones; con prefijo deja capturas en `im/`. `NOCHE=1` en modo noche.
- `sv2`: los 27 servicios: medida, análisis, acomodo y PDF, y que el precio no cambie.
- `sv3`: pedidos de antes en cada estatus, copias, varios conceptos, cancelar, reemplazar, archivo borroso y repetir.
- `sv4`: PDF en rollo, en hoja, girado y en espejo; carpeta y foto de teléfono (`JSZIP=ruta de jszip.min.js`).
- `sv5`: servicios propios, editar la cotización y cambiar de servicio.
- Con cada puesto contra la base: `tests/permisos/servicios.mjs`.
