# Vista nueva de Imprenta

La demo que Carlos aprobó el 26 dic 2026, montada en la app real por etapas. **Rama `imprenta-nueva`, sin publicar.**

- Se abre encima del cotizador, en su propia página (`public/imprenta/index.html` dentro de un marco). No tiene datos ni cuentas propias:
  `public/imprenta/puente.js` (se carga en `index.html` y `taller.html`) le presta las variables y funciones del cotizador.
- `public/imprenta/vista.js` y `vista.css` se arman con `sh vista-imprenta/arma.sh` desde `partes/`. No se editan a mano.
- `nucleo.js` son las reglas del pedido; `precios.js` las listas y precios fijos; `servicios.js` los servicios propios; `dibujos.js` y `arte.js` los dibujos.
- `LISTAS` en `partes/1-base.js` dice qué secciones hay. Desde el 29 dic 2026 nadie llega a la pantalla de antes: no hay botones que la abran y el telón (`#nvTelon`) la tapa mientras entra la vista.
- Lo que todavía es una pieza del cotizador (conexión con el SAT, Personal, solicitudes de Nexus) se abre aquí mismo con `NuvoorVista.presta(selector, {t, s, cierra})`, en `public/imprenta/prestado.js`: mueve la pieza a una hoja con el aspecto de la vista y la regresa a su lugar al volver. Las ventanas (facturar, plan, importar, pre-press) se abren encima.
- `NuvoorVista.usaClasica(true)` existe sólo para las pruebas.
- Un aparato se puede quedar con la vista de antes: `NuvoorVista.usaClasica(true)`.

## Dónde se guarda lo nuevo (sin SQL)

- Catálogo: `cat.listas` (Maquila, Preferencial y las que se creen), `cat.histPrecios`, y en `cat.svcCat` los servicios propios (`propia`), los quitados (`off`) y los borrados con historia (`del`).
- Cliente: `lista` y `pactos` (precios fijos suyos).
- Cotización: `px` y `cong` (los precios con que se cotizó), `pf` (precio puesto a mano), `preciosLog`.
- Los leen `calc`, `svCalc` y `svCalcRigido` en las dos páginas. Sin esos campos dan exactamente lo de antes (`tests/imprenta-nueva/cmpreal.mjs`).

## Corregido de paso

- `folioPorFecha` contaba cuántas había: si se borraba una cotización del día, la siguiente repetía folio y encimaba otra. Ahora sigue del más alto.
