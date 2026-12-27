# Factura en línea de Restaurant: pasos para publicarla

Rama `restaurant-factura-en-linea` (sale de `restaurant-2027`, con sus cinco etapas). Nada de esto está publicado.
Nace apagada: aunque se publique, ningún ticket cambia hasta que cada negocio la prenda en Ventas → Facturas en línea → Ajustes.

## Orden

1. **Restaurant nuevo primero, o junto con ésta.** La rama trae todo `restaurant-2027`: publicar una publica las dos. Necesita también sus SQL (110 y 131).
2. **SQL 140** en Lab → Base de datos. Se puede repetir; sólo agrega tablas y funciones nuevas.
3. **Llevar la rama a `main`.** Al llegar, Netlify publica las páginas y la acción `funciones.yml` pone sola la función `factura-en-linea`. Revisar que en Supabase quede con «Verify JWT» apagado (la usa gente sin cuenta).
4. **Probar un ticket en modo prueba** en una cuenta propia con la conexión de prueba de Facturapi: prender, cobrar, escanear con un teléfono y bajar el PDF. Comparar el total del PDF con el ticket.
5. **Imprimir uno en la impresora térmica** y escanearlo.
6. **Facturación real, aparte.** Con la conexión de prueba las facturas no valen. Para que valgan: plan de Facturapi, secreto `FACTURACION_REAL` y los sellos de cada negocio.

Si algo falla: apagarla en Ajustes. Los tickets dejan de llevar código y la caja sigue facturando.

## Para el contador (de cada negocio)

- Cada cuánto hace la factura global. El código se cierra antes, para no facturar dos veces la misma venta. Lo de fábrica es mensual.
- Con global mensual, una cuenta del último día del mes sólo se factura en línea ese día. Después, el cliente la pide y el restaurante decide.
- La propina no entra en la factura.
- Cuenta con cargo por servicio: no se factura en línea ni en caja hasta definir cómo va.

## Para el abogado

- El aviso de privacidad no menciona a los comensales. La página guarda RFC, nombre, código postal, régimen, uso y, si lo dan, correo.

## Qué cambió en la caja

Sólo cuentas que antes no se podían facturar: los platillos en $0 ya no van como concepto y los centavos de redondeo se reparten entre renglones. Las demás salen igual. `facturacion-ventas` no se tocó: Imprenta y Store quedan igual.

## Pendiente que ya existía

- El número interno con el que la caja de Restaurant manda la factura mide unas 107 letras; Facturapi documenta 100 como máximo. Puede rechazarla. Falta confirmarlo con la conexión de prueba.
- Si se corta la conexión justo al timbrar en caja, «Reintentar» puede quedarse sin encontrar la factura que sí salió.
- Si el SAT rechaza los datos en caja, «Reintentar» repite los mismos datos.
- La caja no factura cuentas pagadas de dos formas; en línea sí, con la forma que cubrió más.

## Pruebas

`node tests/factura-en-linea/funcion.mjs doble|codigos|dinero|estados|roles|vivo|caja` · `pagina.mjs camino|estados|cortes` · `restaurant.mjs ticket|ventas|roles|centavos`. Postgres de verdad y timbrador simulado; nada sale a internet.
