# Pruebas de la vista nueva de Imprenta

Necesitan dos servidores: la rama en 8765 (`public/`) y main en 8766 (otra copia de `public/`), más `puppeteer-core` y `@sparticuz/chromium`.
Usan el modo de ejemplo de la app (`demo.html`), nunca la cuenta de un negocio.

- `cmpreal.mjs`: 931 cotizaciones (artículos y todos los servicios con cada opción) dan lo mismo en main y en la rama: total, unitario, costo, material, consumo y textos.
- `compat.mjs`: lo que guarda la vista nueva se abre en la vista de antes y en main, y no se pierde al guardar desde ahí.
- `rb.mjs ANCHO ALTO [prefijo de capturas]`: recorre cotizar y catálogo; marca errores, desbordes y textos rotos.
- `rv.mjs`: permisos de Ventas, borrador, sin nube y reintento, abrir desde Pedidos y bloqueo encima.
