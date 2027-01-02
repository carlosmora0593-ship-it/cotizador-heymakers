# Restaurant 2027: el estilo del demo dentro de la app real

Carlos, 26 dic 2026: «Sí, prográmala», sobre el demo de Restaurant con el estilo institucional. Se programa por etapas en la rama
`restaurant-2027` (encima de `pin-unico`). **No está publicada.** Publicar, correr SQL o activar funciones espera otro sí suyo.
Se conserva la forma de trabajar y lo guardado: cuentas, mesas, cortes, menús y permisos. Lo que suma dinero no se toca.

| Etapa | Qué trae | SQL |
| --- | --- | --- |
| 1 | Pantalla de bloqueo con el PIN único; los PIN en Personal | 100 |
| 2 | Estilo institucional en toda la app: barra, menú, tipografía, colores, día y noche | ninguno |
| 3 | Mesas, comanda, cobro y caja | ninguno |
| 4 | Cocina: impresora o pantalla táctil por estación, y reimprimir | 111, sólo si hay que guardar algo nuevo |
| 5 | Menú, ventas, personal, costos, eventos y ajustes | ninguno |
| Cierre | Deja de mandar el formato viejo del PIN, cuando todo esté publicado | 110 |

## Etapa 1, hecha

- `public/restaurante/index.html`, bloque `PIN-UNICO`: conecta la pantalla común. Sin el SQL 100 se queda la de antes, completa.
- `public/restaurante/candado.css`.
- Prueba: `tests/restaurant/etapa-1.mjs turno|equipo|orillas` (16), con la app real contra un Postgres con todos los SQL.
- Falta: cámara, tableta y celular de verdad, y el Supabase real.

## Etapa 2, hecha (sin SQL)

- `public/restaurante/estilo-2027.css`: el estilo de la guía visual sobre toda la app. Vive en una capa (`@layer r27`) declarada antes que la de la letra: le gana a las hojas anteriores sin tocarlas. Quitar su `<link>` regresa el aspecto de antes.
- `public/restaurante/estilo-2027.js`: en laptop y tableta acostada el menú queda fijo a la izquierda (236 px), con el logo, «Nueva venta», quién está, el candado y Día/Noche. En tableta parada y celular sigue guardado. Sólo cambia de lugar botones que ya existían.
- `public/letra/barlow-condensed-800-italic.woff2`: la letra de los títulos, servida por la app (licencia OFL al lado).
- Inicio dice cuántas cosas hay por atender. Los avisos salen arriba y ya no tapan renglones. Personal: «Agregar persona» y «Guardar cambios» dejaron de encimarse, y el texto del checador ya dice que desde el celular se checa con el código.
- `personal-panel.js` esconde esos dos botones a quien no es gerencia aunque estén en la barra de arriba.
- Prueba: `tests/restaurant/etapa-2.mjs c|k|tp|ta|l dia|noche [carpeta]` (8): recorre todas las pantallas y mide desbordes, contraste de 4.5, letra de 11.5 px o más, sombras, degradados y movimientos.
- Falta: verla en un celular, una tableta y una laptop de verdad.

## Etapa 3, hecha (sin SQL)

- `public/restaurante/servicio-2027.css`: mesas, comanda, cobro y recibo. En tableta el croquis usa todo el ancho y lo de llevar va en una tira arriba.
- `public/restaurante/dibujos-platillos.js`: 40 dibujos de platillos. Escoge por el nombre; el ícono guardado no se cambia y una foto propia manda.
- **Nueva comanda** abre una sola ventana: para llevar, apps de reparto o mesa libre.
- **Comanda**: la carta completa por categorías; las categorías y «para quién es» siguen a la vista al bajar. Un botón principal a la vez: mandar a cocina y después cobrar. Quien no cobra «pide la cuenta» y caja ve la mesa por cobrar en cualquier aparato (`pidioCuenta` en `rest_comandas`).
- **Cobro**: una cuenta (con varios pagos), partes iguales o por comensal. Lo que alguien da de más es su cambio y no paga lo de otro. La propina se redondea al centavo.
- **Folios**: sin nube siguen al más alto del día y no a cuántos hay; con folios de letras ya no vuelven a empezar cada día.
- Lo que suma dinero no se tocó: `sumaComanda`, `importeLinea`, `ivaLinea`, `porComensal`, `guardaCobroConTurno`, el corte y la caja son iguales a los publicados.
- Prueba: `tests/restaurant/etapa-3.mjs cobro|partes|folios|mesero` (11).
- Conocido y no tocado: si dos aparatos abren a la vez, por primera vez, un negocio vacío, los dos siembran las mesas de muestra y salen dobles.
- Falta: tableta, celular e impresora de verdad.

## Etapa 4, hecha (sin SQL)

- `public/restaurante/cocina-2027.css` y el bloque COCINA de `index.html`; `pantalla-cocina.js/.css` rehechos con el estilo nuevo.
- **Cómo llegan los pedidos**: pantalla táctil, impresora o las dos, para cocina y barra por separado. Lo cambia gerencia y vale para todos los equipos. Se guarda en `rest_config/config_general` como `cocina:{llega:{cocina,barra},barra:[categorías]}`, sólo cuando alguien elige; mientras tanto todo sigue como hoy.
- Con «Pantalla táctil» no se imprime lo de esa área, tampoco con la tableta de Android apagada. Con «Impresora» sale en papel, no cuenta en «Por hacer» y el mesero de la mesa toca «Ya se sirvió». Si no consta una impresora para ese platillo, se queda en la pantalla.
- **Reimprimir** desde la tarjeta o desde el botón de arriba: todo, lo último o lo que se elija. Es una copia marcada: no vuelve a mandar nada ni toca el reclamo de la impresión original. Se hace en el equipo que tiene la impresora; los demás dicen en cuál está.
- Las tarjetas van de la que más ha esperado a la que menos, en columnas sin huecos. La pantalla grande separa En cocina y Listo; en el celular son dos pestañas. Ahora también la abre quien es de cocina.
- `reservaFolioNube` pone el folio también en la copia nueva de la cuenta si la nube la cambió mientras tanto.
- Prueba: `tests/restaurant/etapa-4.mjs llega|reimprime|equipo|tele|fondo` (18). La impresora es de mentira.
- Falta: impresora, tableta y tele de verdad. La nota «reimpreso 8:40» sólo se ve en el equipo que reimprimió.

## Etapa 5: ventas, costos, menú, personal, eventos y ajustes (27 dic 2026, hecha, sin SQL)
- Todo vive en el bloque «ADMINISTRACION 2027» de `index.html` y en `administracion-2027.css`. Acomoda lo que ya había en pestañas; las cuentas de dinero son las de siempre.
- **Ventas:** Tablero, Resumen, Artículos, Tickets, Facturas, Cancelaciones y Cortes. El tablero sale de las cuentas cobradas, sin propinas. La comparación con el año pasado sólo sale si hay ventas desde enero de ese año.
- **Meta:** `P.metaVentas[año] = {total, modo, meses}`, se comparte en `rest_config/config_general`. Sólo se guarda cuando gerencia la pone.
- **Hoy:** «Vendido hoy» ya no cuenta las propinas, para que diga lo mismo que Ventas.
- **Costos:** la lista va del que menos deja al que más. Sin receta usa el costo de Menú. El margen se saca del precio con IVA, igual que antes.
- **Cocina:** `P.cocina.tiempos = {ambar, rojo}`; antes esos minutos no se compartían ni tenían dónde cambiarse.
- **Al abrir:** baja el historial de mil en mil hasta el final y ya no espera a que suba lo pendiente.
- **Arreglo importante:** `guardaYa()` ahora marca que hay algo por subir. Sin eso, con mala señal, lo mandado a cocina regresaba a «sin mandar» y la cuenta cancelada se volvía a abrir. El mismo arreglo para la app en línea está en la rama `restaurant-envios`.
- Pruebas: `etapa-5.mjs ventas|costos|menu|personal|ajustes|abre|vista`, `envio.mjs manda|cancela|corrige`.

## Falta
- Probar con impresora, tableta y teléfono de verdad.
- Publicar (otro sí de Carlos). Después, el SQL 110 para quitar el formato viejo del PIN.

## Orden para publicar
1. `restaurant-envios` va encima de `revision-restaurant` (9b554e4, SQL 131). Esta rama ya trae los dos arreglos.
2. Sin conexión, el tablero de Ventas avisa que sólo tiene las últimas cuentas: el aparato guarda las 200 últimas y el año completo está en la nube.

## Compras: proveedores, pedidos, recibir y pagar (29 dic 2026, publicado con el sello 20261229-2050)
- Pestaña **Compras**: Qué falta, Pedidos, Por pagar, Proveedores e Insumos. La lógica está en `compras-datos.js`, la pantalla en `compras.js`, los dibujos en `dibujos-insumos.js`, el estilo en `compras-2027.css` y la conexión con caja, recetas y nube en el bloque «COMPRAS 2027» de `index.html`.
- **Camino:** se marca lo que falta → un pedido por proveedor con folio OC → gerencia autoriza lo que pide cocina o caja → se manda por WhatsApp o correo desde el teléfono de quien pide → se apunta lo que llegó → se paga. Un pedido cancelado conserva su folio y su motivo.
- **Recibir** actualiza el precio del insumo, el costo de las recetas que lo llevan (por nombre igual) y Compras del día en Costos. Avisa qué platillos dejan menos.
- **Pagar** con efectivo de la caja abierta apunta la salida en el turno; las otras formas no tocan la caja.
- **Datos:** colección `abasto_v1` de `documentos` (los XML en `abasto_xml_v1`). No empieza con `rest_` a propósito: las versiones anteriores de la app borran lo `rest_` que no conocen. Cada documento lleva `rev`; si dos equipos cambian lo mismo se juntan, y si los dos apuntan la misma entrega cuenta una vez.
- Recetas, compras a mano y gastos fijos vivían en un solo aparato: ahora se comparten por ahí mismo.
- **Quién ve qué:** gerencia todo; caja y cocina marcan, piden y reciben sin ver precios; mesero nada.
- **SQL 111** sólo hace falta para el personal que entra con su propio correo. En Lab, ya se puede correr.
- Prueba: `tests/restaurant/compras.mjs flujo|dos|costos|personal|orillas|vista [l|ta|tp|c|k] [dia|noche]`.
- **Al llegar esta versión** (`compras.mjs llega`): lo que cada equipo ya tenía se junta. Si dos equipos tenían otra receta del mismo platillo u otros gastos fijos, manda lo de la nube y lo de ese equipo se guarda aparte hasta que gerencia escoge en Costos. `_abasto_visto` guarda lo último que estuvo igual, para no regresar lo que cambió otro equipo.
- Falta: probarlo en equipos de verdad. El inventario no baja solo con cada venta. Costos sigue comparando contra el precio con IVA.

## Inventario (rama `restaurant-inventario`, 30 dic 2026)

Pedido por Carlos: «La 1 y la 2» (1: inventario que baja solo; 2: pedido sugerido). Publicado con su sí («Sí, publica los dos»), sello 20261229-2159. Para regresar: 988e042.

- **Cuándo descuenta.** Al mandar a cocina, que es cuando el ingrediente se usa. Lo que nunca se mandó cuenta al cobrarse. Cancelado antes de prepararse regresa; ya preparado (preparando, listo, entregado) se queda como merma de cocina.
- **Por qué no se descuenta dos veces.** No hay un contador que se vaya restando: lo que queda se calcula de cero cada vez = último conteo + lo que llegó − lo que llevan los platillos vendidos − merma. Cada platillo es un solo documento, lo suba quien lo suba.
- **No toca la venta.** El código de mesas, comanda y caja no cambió. Si el inventario fallara, se sigue cobrando.
- **Archivos.** `inventario-datos.js` (la cuenta, sin pantalla), `inventario.js` (pantalla y hojas, dentro de Compras), `inventario-2027.css`, `sql/112-restaurant-inventario.sql` (la misma cuenta en la nube).
- **Datos** (todos en `abasto_v1`): `con_` conteo, `mer_` merma, `opc_` lo que quita o agrega una opción del menú, `base_` corte automático de hace una semana cuando el último conteo pasa de 45 días. `ver_` las recetas anteriores con su fecha (documento aparte, porque un equipo abierto con la versión pasada reescribe las recetas y borra lo que no conoce); y las recepciones `ts` y `trae`.
- **Unidades.** kg/g y L/ml se convierten; la unidad de compra usa lo que trae la caja; para lo demás se pregunta «1 pieza son…» (`equi` en el insumo). Lo que no se puede convertir no se inventa: se avisa.
- **Sin el SQL 112** la pantalla lo dice y todo lo demás funciona. Sin nube, la cuenta se hace en el aparato.
- **Pruebas.** `tests/restaurant/inventario-cuentas.mjs [n]` (SQL contra app con negocios al azar y 30,000 platillos) y `tests/restaurant/inventario.mjs flujo|dos|recetas|cocina|orillas|sin|vista|fotos` (`sin` va con `SIN112=1`).

### Pedido sugerido

- **La cuenta** (`sugiere` en `inventario-datos.js`): lo que se usa cada día desde hoy hasta la otra entrega del proveedor + 10% − lo que hay − lo que ya viene en otro pedido, redondeado a como se compra (cajas completas, medios kilos).
- **Lo de cada día** es el promedio de los últimos 4 de ese mismo día de la semana. Con 7 a 13 días de ventas es el promedio de todos. Con menos de 7 no se inventa: usa «lo que te gusta tener» y lo dice.
- **Sin contar** un insumo no se sugiere cantidad: se pide contarlo.
- **Se cambia todo antes de pedir**: cantidad, qué va, para cuántos días (`alcanza` en el proveedor) y si la semana viene tranquila (−20%) o fuerte (+30%). Al aceptar pasa a «Qué falta», de donde salen los pedidos como siempre.
- **Inicio** avisa un día antes de que entregue un proveedor con días fijos si falta pedirle.
- **Pruebas**: `sugerido-cuentas.mjs` y `inventario.mjs sugerido`.

### Equipos en versiones distintas y SQL sin correr

- `inventario.mjs mezcla` abre el mismo negocio con la versión anterior (`VIEJA=carpeta/public`) y la nueva a la vez. `inventario.mjs telefono` es el personal con su correo; con `SIN111=1` y `SIN112=1` prueba lo que pasa sin cada uno. `actualiza.mjs` actualiza en pleno servicio y regresa.
- Sin el 111: el personal no ve Compras en su propio teléfono; los equipos del negocio sí. Sin el 112: el inventario no baja ni hay pedido sugerido; el conteo que se haga en un equipo del negocio se guarda y cuenta al correrlo.

## Rendimiento: cuánto rinde lo que se cocina por tanda (1 ene 2027, publicado con el sello 20270101-2100)

Pedido por Carlos: «intégralo al restaurante, al nuevo restaurante, para poder utilizarlo en las tablets que ya tengo» y «que sea dependiendo de los platillos. Hay que buscar esa integración con los platillos del menú». Publicado con su sí («Publicar»).

- **Dónde.** Pestaña «Rendimiento» dentro de Compras. El nombre es propuesta: se cambia en un solo lugar (`NOMBRE` en `rendimiento.js`).
- **Qué se pesa.** Lo que entra (todo junto, sin separar cortes), lo que sobra y el hueso, una vez cada uno. Lo vendido se cuenta solo con lo mandado a cocina o cobrado. Una prueba (una pieza cruda y cocida, o toda la olla) dice cuánto se encoge; sin ella la cuenta usa los gramos que calcula el negocio y lo dice.
- **La cuenta.** entra + lo de ayer = hueso + se encoge + sobra + se tira + se sirve. Lo que se vende por peso se resta exacto y lo demás se reparte entre los platillos al tanteo.
- **Nada viene fijo.** Cada preparación sale de los platillos del menú: propone las que reconoce (barbacoa, menudo, pastor, mariscos, elotes…), con sus gramos o los de la receta, también por opción (Menudo → Grande y Chico). En piezas o en kilos.
- **Archivos.** `rendimiento-datos.js` (las cuentas, sin pantalla), `rendimiento.js` y `rendimiento.css` (en su propia raíz, con los estilos de Costos), `dibujos-tanda.js`.
- **Datos** (en `abasto_v1`; las versiones anteriores los conservan sin tocarlos): `ren_` la preparación y sus platillos, `tan_` cada tanda con lo que entró y cómo cerró.
- **Inventario.** La carne baja una vez, al entrar a cocinarse, y la receta de esos platillos ya no la vuelve a bajar. En la nube lo hace el SQL 113 (`tandas:true` en la respuesta). Sin él, el inventario sigue bajando con la receta, como hoy, y todo lo demás funciona.
- **Costos.** «Usar en mis costos» pone en la receta de cada platillo lo que de verdad llevó, con el promedio de las últimas 5 tandas completas. No cambia precios del menú.
- **Quién ve qué.** El dinero sólo lo ve gerencia. Cocina y caja anotan sin ver costos, también desde su teléfono cuando esté el SQL 113.
- **Por confirmar con Carlos:** si el kilo se vende con o sin hueso (hoy: sin hueso; si es con hueso cambia la cuenta), quién pesa y cuánto se encoge su menudo.
- **Pruebas.** `rendimiento-cuentas.mjs [n]` (negocios inventados, sin usar fórmulas de la app), `rendimiento.mjs barbacoa|menudo|dos|cocina|orillas|personal|fotos` (`personal` también con `SIN113=1`) e `inventario-cuentas.mjs` (SQL contra app).
- **Para regresar:** da69617 con un sello nuevo. Lo anotado en Rendimiento se conserva. El SQL 113 se corre desde Lab después del 112 y puede quedarse aunque se regrese.

## Preguntas y opciones, una por una (2 ene 2027, rama `restaurant-preguntas`, SIN publicar)
- Carlos: «se abre una pregunta a la vez… se pone una palomita y se avanza a la siguiente» y «un menú más didáctico, bonito». Publicar espera su sí. Sin SQL.
- **Ventana** `#modalMods` de `index.html` (funciones `pq*`), estilo en `public/restaurante/preguntas-2027.css`. De una sola respuesta avanza al tocar; de varias, con «Seguir» o al llegar al máximo; lo opcional tiene «Seguir sin elegir»; lo obligatorio deja el botón en «Falta: …» y lleva ahí. Lo que se guarda en la cuenta (`mods`, `nota`, `cant`) es igual que antes: inventario, rendimiento, cocina y cobro no cambian.
- **Dibujos** `public/restaurante/dibujos-opciones.js`: salen del nombre de la opción, con las piezas de `dibujos-tanda.js` (ahora exporta `kit`). Si a una opción le falta dibujo, toda esa pregunta va con letra.
- **Menú cambiado en otro equipo**: sin avisos al instante, la consulta es cada 10 segundos. Ahora también se consulta al entrar a una cuenta (`vaA`): de hasta 10 s bajó a menos de 2 s en la prueba. En el mismo equipo siempre se ve de inmediato.
- **Tutorial**: el paso «Toma el pedido» explica la ventana mientras está abierta (`alt` en `tutorial.js`).
- Pruebas: `tests/restaurant/preguntas.mjs flujo|reglas|kilo|cambia|mismo|tutorial|mira|capturas`.
- Falta: tableta y celular de verdad. Para publicar: traer main, subir sellos (`version.json` build y restaurant, `sw.js` sello y CACHE_NAME, `?v=20270102-0000` de los archivos nuevos, `dibujos-tanda.js` y `tutorial.js`, también en Store), correr `actualiza.mjs`, push a main y comprobar en línea.
