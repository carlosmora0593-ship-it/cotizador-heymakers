# Factura en línea de Restaurant: pasos para publicarla

Rama `restaurant-factura-en-linea` (sale de `restaurant-2027`, con sus cinco etapas, y ya trae los tres arreglos de `publica-tres-arreglos`). Carlos dijo que sí a publicarla el 28 dic 2026; sale después de esos tres arreglos y de los SQL 100, 131 y 140. Sello `20261228-0015`.
Nace apagada: aunque se publique, ningún ticket cambia hasta que cada negocio la prenda en Ventas → Facturas en línea → Ajustes.

## Orden

1. **Restaurant nuevo primero, o junto con ésta.** La rama trae todo `restaurant-2027`: publicar una publica las dos.
2. **Antes de publicar, en Lab → Base de datos y en este orden: SQL 100, 131 y 140.** Los tres se pueden repetir, y con las pantallas de hoy no cambia nada a la vista.
   - 100: PIN único. Sin él, el Restaurant nuevo se queda con la pantalla de bloqueo de antes.
   - 131: los ajustes de fábrica no enciman los del negocio.
   - 140: factura en línea, y que la caja pueda corregir lo que el SAT no aceptó.
3. **Llevar la rama a `main`.** Al llegar, Netlify publica las páginas y la acción `funciones.yml` pone sola dos funciones: `factura-en-linea` y `facturacion-ventas` (la de la caja de Restaurant, Imprenta y Store, con los arreglos de abajo). Revisar que en Supabase `factura-en-linea` quede con «Verify JWT» apagado, porque la usa gente sin cuenta, y `facturacion-ventas` con él prendido.
4. **Probar un ticket en modo prueba** en una cuenta propia con la conexión de prueba de Facturapi: prender, cobrar, escanear con un teléfono y bajar el PDF. Comparar el total del PDF con el ticket. Facturar otro desde la caja.
5. **Imprimir uno en la impresora térmica** y escanearlo.
6. **Facturación real, aparte.** Con la conexión de prueba las facturas no valen. Para que valgan: plan de Facturapi, secreto `FACTURACION_REAL` y los sellos de cada negocio.
7. **SQL 110, mucho después y todavía no existe.** Quita el formato viejo del PIN. Se escribe y se corre cuando las pantallas nuevas de todos los productos estén publicadas y sus aparatos actualizados. Antes de eso dejaría fuera a los aparatos que no se han actualizado.

Si algo falla: apagarla en Ajustes. Los tickets dejan de llevar código y la caja sigue facturando.

## Para el contador (de cada negocio)

- Cada cuánto hace la factura global. El código se cierra antes, para no facturar dos veces la misma venta. Lo de fábrica es mensual.
- Con global mensual, una cuenta del último día del mes sólo se factura en línea ese día. Después, el cliente la pide y el restaurante decide.
- La propina no entra en la factura.
- Cuenta con cargo por servicio: no se factura en línea ni en caja hasta definir cómo va.

## Para el abogado

- El aviso de privacidad no menciona a los comensales. La página guarda RFC, nombre, código postal, régimen, uso y, si lo dan, correo.

## Qué cambió en la caja

`facturacion-ventas` la comparten Restaurant, Imprenta y Store. Una factura que sale a la primera manda exactamente lo mismo que antes; en Restaurant sólo cambia el número interno.

- **Número interno.** Facturapi acepta 100 letras como máximo y el de Restaurant medía 107. Ahora, si no cabe, va uno corto que sale del largo. Las que ya se timbraron con el largo se siguen encontrando (por su identificador, o por el RFC del cliente comparando el número completo) y no se timbran otra vez. Los de Imprenta y Store ya cabían: no cambian.
- **Reintentar con la conexión cortada.** Antes de volver a timbrar pregunta si la factura ya salió. Si no se puede saber, no timbra.
- **Datos que el SAT no acepta.** Dice qué dato está mal y deja corregirlo en la misma ventana. Antes la solicitud quedaba fija. También al refacturar: la anterior sigue vigente. Necesita el SQL 140; sin él se queda como hoy.
- **Restaurant:** los platillos en $0 ya no van como concepto y los centavos de redondeo se reparten entre renglones. Esas cuentas antes no se podían facturar.

## Pendiente

- La caja no factura cuentas pagadas de dos formas; en línea sí, con la forma que cubrió más.
- Con el timbrador de verdad falta confirmar todo lo anterior: aquí se probó con uno simulado según su documentación (27 dic 2026).

## Pruebas

`node tests/factura-en-linea/funcion.mjs doble|codigos|dinero|estados|roles|vivo|caja|reintenta` · `pagina.mjs camino|estados|cortes` · `restaurant.mjs ticket|ventas|roles|centavos|caja` · `caja-otros.mjs`. Postgres de verdad y timbrador simulado; nada sale a internet.
