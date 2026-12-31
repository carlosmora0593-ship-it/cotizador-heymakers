Los servicios de impresión, de cotizar a liberar, con datos de ejemplo.

Sirve `public` en un puerto y corre `PTO=8765 node <prueba>.mjs [ancho alto prefijo]` (necesita puppeteer-core y @sparticuz/chromium).

- `sv1`: el recorrido completo tocando los botones; con prefijo deja capturas en `im/`. `NOCHE=1` en modo noche.
- `sv2`: los 27 servicios: medida, análisis, acomodo y PDF, y que el precio no cambie.
- `sv3`: pedidos de antes en cada estatus, copias, varios conceptos, cancelar, reemplazar, archivo borroso y repetir.
- `sv4`: PDF en rollo, en hoja, girado y en espejo; carpeta y foto de teléfono (`JSZIP=ruta de jszip.min.js`).
- `sv5`: servicios propios, editar la cotización y cambiar de servicio.
- Con cada puesto contra la base: `tests/permisos/servicios.mjs`.
- `ar1`, `ar2`, `ar3`: los archivos del cliente (PDF, Illustrator, SVG, CDR, bordado, el tope, sin espacio) y el original en playeras y en su pliego. `EJ=carpeta` con los ejemplos que hace `ejemplos.py carpeta` (necesita reportlab, pypdf, numpy y Pillow).

- `precio-material.mjs`: casos calculados a mano del cobro por ancho de material, comparados con la versión publicada (la de antes en el puerto 8766).
- `precio-material-pantalla.mjs`: el botón dentro de la cotización; una cotización guardada antes conserva su precio.
- `cliente-nuevo.mjs`: agregar un cliente sin salir de la cotización.
- `cancelar-pedido.mjs`: cancelar con motivo y PIN de quien autoriza, material, dinero, listas y papeles con el sello (`SOLO=390|834|1366`, `FO=` carpeta de capturas).
- `cancelar-factura.mjs`: del pedido a cancelar su factura, con un timbrado de mentira (`TAM=390x844`).
- `identifica.mjs`: la imagen o el dibujo de cada trabajo en Hoy, Pedidos, Taller, Diseño y el pedido: servicios propios, varios conceptos, pedidos de antes, CDR y enlaces vencidos (`NOCHE=1`, `CARGA=1`).
- `devolucion.mjs`: regresar lo que pagó al cancelar o después: cuánto, cómo, caja, corte, comisión y papeles (`SOLO=`, `FO=`, `NOCHE=1`). `devolucion-papeles.mjs`: deja en `FO=` el Excel de ventas y caja y los PDF.
- Contra la base: `tests/permisos/devolucion-sql.mjs` y `tests/permisos/devolucion.mjs` (`SIN=1` sin el SQL 124).
