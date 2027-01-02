# Precios de Imprenta contra la cuenta a mano (1 ene 2027)

Con la demo servida en un puerto local (`PTO`, 8765 si no se dice) y `puppeteer-core` más `@sparticuz/chromium`. Antes: `mkdir -p /tmp/auditoria/pap`.

- `mano.mjs`: la cuenta a mano de un servicio. Sólo lee los precios del catálogo; no usa ninguna función de la app.
- `servicios.mjs`: 5,033 combinaciones de servicios contra `mano.mjs`.
- `articulos.mjs`: 4,920 combinaciones de artículos, con su propia cuenta.
- `ajustes.mjs`: cambia 35 ajustes uno por uno; la cotización nueva los usa y lo guardado no se mueve. `ORI=lista` para precio de lista.
- `guardado-de-antes.mjs`: lo mismo con lo guardado antes de que existiera la foto de ajustes.
- `papeles.mjs`: PDF, nota, corte y Excel de los mismos pedidos, antes y después de cambiar ajustes.

El guardado con dos aparatos, sin internet y con cada puesto está en `tests/permisos/guardado.mjs` y `tests/permisos/visto.mjs`.
