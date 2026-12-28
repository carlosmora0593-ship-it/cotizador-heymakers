Pruebas de la etapa 3 de la Imprenta nueva (Hoy, Dinero y Clientes), con datos de ejemplo.

Sirve `public` en un puerto (`python3 -m http.server 8765`) y corre `PTO=8765 node <prueba>.mjs [ancho alto]`. Usa puppeteer-core y @sparticuz/chromium.

- `din1`: abre todas las pantallas y revisa que nada se desborde ni falte un dato.
- `din2`: caja, turnos, cobros, meta, comisiones, clientes y Hoy, tocando los botones, y qué queda guardado.
- `din3`: 511 cuentas de la vista nueva contra las pantallas de siempre.
- `din4`: costo por hora de cada equipo contra `desgloseMaq`.
- `din5`: abre sola en Hoy y cambia con cada persona.
- `din6`: los diez reportes de Excel.

Los puestos con su propio acceso se prueban con `tests/permisos/vista.mjs` (PARTE=3).
