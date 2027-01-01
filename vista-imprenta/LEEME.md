# Vista nueva de Imprenta

La demo que Carlos aprobó el 26 dic 2026, montada en la app real por etapas. Rama `imprenta-nueva`; en línea desde el 28 dic 2026.

- Se abre encima del cotizador, en su propia página (`public/imprenta/index.html` dentro de un marco). No tiene datos ni cuentas propias:
  `public/imprenta/puente.js` (se carga en `index.html` y `taller.html`) le presta las variables y funciones del cotizador.
- `public/imprenta/vista.js` y `vista.css` se arman con `sh vista-imprenta/arma.sh` desde `partes/`. No se editan a mano.
- `nucleo.js` son las reglas del pedido; `precios.js` las listas y precios fijos; `servicios.js` los servicios propios; `dibujos.js` y `arte.js` los dibujos.
- `LISTAS` en `partes/1-base.js` dice qué secciones hay. Desde el 29 dic 2026 nadie llega a la pantalla de antes: no hay botones que la abran y el telón (`#nvTelon`) la tapa mientras entra la vista.
- Lo que todavía es una pieza del cotizador (conexión con el SAT, Personal, solicitudes de Nexus) se abre aquí mismo con `NuvoorVista.presta(selector, {t, s, cierra})`, en `public/imprenta/prestado.js`: mueve la pieza a una hoja con el aspecto de la vista y la regresa a su lugar al volver. Las ventanas (facturar, plan, importar, pre-press) se abren encima.
- `NuvoorVista.usaClasica(true)` existe sólo para las pruebas.

## Dónde se guarda lo nuevo (sin SQL)

- Catálogo: `cat.listas` (Maquila, Preferencial y las que se creen), `cat.histPrecios`, y en `cat.svcCat` los servicios propios (`propia`), los quitados (`off`) y los borrados con historia (`del`).
- Cliente: `lista` y `pactos` (precios fijos suyos).
- Cotización: `px` y `cong` (los precios con que se cotizó), `pf` (precio puesto a mano), `preciosLog`.
- Los leen `calc`, `svCalc` y `svCalcRigido` en las dos páginas. Sin esos campos dan exactamente lo de antes (`tests/imprenta-nueva/cmpreal.mjs`).

## Los servicios de impresión pasan por Diseño (29 dic 2026, sin SQL)

- `public/imprenta/arte-servicio.js` (`NuvoorArteSvc`, en la vista `N.AS`): medida de cada servicio, análisis del archivo, acomodo, marcas y PDF. `partes/4b-preprensa.js` es su pantalla.
- El arte vive en `apps` del concepto con `sv` (`f` pieza o frente, `v` vuelta), no en `svc`: es lo que el SQL 120 deja cambiar a Diseño. `no` = no lleva diseño (copias, de fábrica). `pp` = su pre prensa.
- `art.px` son los pixeles de como llegó y `art.orig` el archivo sin achicar: de ahí sale el PDF.
- Pedidos de antes: mientras estén Pendientes o En diseño se les ofrece al vuelo, sin escribir. Los que ya están en producción no cambian.
- `appsDelPedido` (index y taller) ya incluye el arte de los servicios: de ahí lo toman estado, visor, carpeta y Excel.
- Pruebas: `tests/imprenta-servicios` y `tests/permisos/servicios.mjs`.

## Corregido de paso

- `folioPorFecha` contaba cuántas había: si se borraba una cotización del día, la siguiente repetía folio y encimaba otra. Ahora sigue del más alto.
- Pre-Press (`4d-mesa.js`, `4e-acomodo.js`): una sola pantalla con menú corto. Cada herramienta abre su ventana (`PQ.v`; con asistente, `PQ.w`). Para agregar una: su ficha en `HERR`, su contenido en `VENT` y su lugar en `menuDe`.
