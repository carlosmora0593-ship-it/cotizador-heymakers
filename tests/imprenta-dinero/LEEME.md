Pruebas de las etapas 3 y 4 de la Imprenta nueva, con datos de ejemplo.

Sirve `public` en un puerto (`python3 -m http.server 8765`) y corre `PTO=8765 node <prueba>.mjs [ancho alto]`. Usa puppeteer-core y @sparticuz/chromium.

- `din1`: abre todas las pantallas y revisa que nada se desborde ni falte un dato.
- `din2`: caja, turnos, cobros, meta, comisiones, clientes y Hoy, tocando los botones, y qué queda guardado.
- `din3`: 511 cuentas de la vista nueva contra las pantallas de siempre.
- `din4`: costo por hora de cada equipo contra `desgloseMaq`.
- `din5`: abre sola en Hoy y cambia con cada persona.
- `din6`: los diez reportes de Excel.
- `din7-vender`: mostrador, contra el ticket de siempre.
- `din8-materiales`: inventario, compras, proveedores, vales y herramienta.
- `din9-equipo`: asistencia, nómina, expedientes y permisos.
- `din10-catalogo`: artículos, técnicas, materiales, tamaños, volumen, consumibles y parámetros.
- `din11-ajustes`: ajustes, folios, facturación, plan, archivo, ayuda, buscador y recorrido.

Los puestos con su propio acceso se prueban con `tests/permisos/vista.mjs` (PARTE=3).

El bloqueo y el checador con un solo PIN: `tests/permisos/candado.mjs` (entrar, checar, deshacer, sin internet, cambiar y quitar), `candado2.mjs` (Ajustes y Equipo; `SIN=1` sin el SQL 100), `candado3.mjs` (que la pantalla sí se bloquee; `DE=` otra carpeta para compararla) y `candado4.mjs` (de corrido, como el dueño).
