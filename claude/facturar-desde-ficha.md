# Facturar desde la ficha del negocio (Nuvoor Lab) · V2

Estado: **lista en la rama `feat/lab-facturar-v2`, encima de `main` en `fa824f7`.** Falta que Carlos corra el SQL 53 en Supabase y luego haga el merge del PR (o corra `PUBLICAR-LAB-FACTURAR-V2.bat`).

## Qué hace

En **Negocios y cuentas → abrir negocio → Plan y pagos**:

- Botón **Facturar** junto a **Dar de baja**, en el bloque Suscripción.
- Bloque **Pagos y facturas** con cada pago del negocio y su estado: por facturar, timbrando, factura (con PDF y XML), mes cerrado (va en la global) o pago real (la facturación real todavía no está prendida).
- El diálogo arma la factura con el concepto de **Productos y servicios** (SQL 51), la promoción como descuento, los datos fiscales de la ficha (o capturados ahí y guardados en la ficha) y la forma de pago. También factura un cobro que no pasó por Stripe.
- La factura queda en la cola que ya atiende la Edge Function `facturacion-suscripcion`. **Esa función no se modificó.**

**Sólo modo prueba.** La base rechaza pagos reales, pagos en otra moneda, meses cerrados, público en general y a quien no tiene permiso de facturación.

## Archivos

| Archivo | Cambio |
|---|---|
| `sql/53_lab_facturar_ficha.sql` | Nuevo. Antes era `tmp/lab-facturar/sql/52-lab-facturar-desde-ficha.sql`; se renumeró porque el 52 ya es la cancelación y refacturación de CFDI. |
| `public/lab-facturar.js` | Nuevo. Botón, bloque y diálogo. |
| `public/lab-facturar.css` | Nuevo. Modo día con la paleta de facturación (fondo `#f8fafc`, tarjetas `#ffffff` con borde `#e2e8f0`, radio 12 a 14 px, texto `#0f172a` y `#64748b`, botón `#0f172a`, acentos `#2563eb` y `#10b981`); modo oscuro con los colores del Lab. |
| `public/lab.js` | Puente `window.__labFacturar` (pagos, solicita, procesar, archivo). |
| `public/lab.html` | Carga el CSS y JS, llama a `NuvoorLabFacturar.inserta` en la pestaña Plan y pagos, agrega `window.__labFichaFiscal`, registra el 53 en Base de datos y sube el sello. |
| `public/version.json` | `build` y `lab` a `20261211-2000`. Imprenta y Restaurant no cambian. |
| `tests/lab-facturar-ficha.mjs` | Nuevo. Corre 26, 27, 28, 51, 52, 53, 53 y 52 otra vez, y prueba permisos, rechazos y la cola. |
| `PUBLICAR-LAB-FACTURAR-V2.bat` | Nuevo. Publica sólo si todo coincide con lo probado. |

`tmp/lab-facturar/` y `PUBLICAR-LAB-FACTURAR.bat` (el V1) no están en esta rama; quedan sólo en `respaldo-lab-facturar`.

## SQL 53 y el SQL 52

No chocan. El 52 sólo toca `fiscal_pos_*` y políticas de `storage.objects`. El 53 toca:

- Columnas nuevas (con `if not exists`): `pagos_suscripcion.origen`, `forma_pago`, `registro`; `facturas_suscripcion.receptor`, `concepto_clave`, `forma_pago`, `manual`.
- Funciones nuevas: `nuvoor_mes_mx`, `facturacion_concepto_de_plan`, `lab_cuenta_pagos`, `lab_factura_manual`, `nuvoor_lab_facturar_disponible`.
- `facturapi_anota` (del SQL 27): misma firma y mismo comportamiento; sólo cambia la nota cuando la factura es manual.

Requiere los SQL 26, 27 y 51. Se puede correr más de una vez.

## Cómo se publica

1. Carlos corre el SQL 53 en Supabase (Lab → Base de datos → 53, o el archivo).
2. Merge del PR hacia `main`, o doble clic en `PUBLICAR-LAB-FACTURAR-V2.bat`.

El `.bat` revisa que `main` siga en `BASE` (`fa824f7`), que la rama tenga un solo commit encima, que la carpeta `public/` sea idéntica a `ARBOL` y que el SQL 53 sea el probado. Si algo cambió, no sube nada. Si la rama no está en GitHub, la toma de `lab-facturar-v2.bundle` en la misma carpeta. Al terminar marca ✅ en `HISTORIAL-CODEX/INDICE.md` (carpeta local, no sube al repo).

## Pruebas hechas

- `node tests/lab-facturar-ficha.mjs`, `tests/facturapi.mjs`, `tests/cfdi-cancelacion.mjs` y `tests/lab-operacion-sql.mjs`: pasan.
- Todos los `<script>` de `lab.html` se leen sin errores y el SQL embebido es idéntico a `sql/53_lab_facturar_ficha.sql`.
- **Falta** probar la pantalla en un navegador con la cuenta real de Carlos, en modo prueba, después de correr el SQL 53.

## Siguiente

- Facturación real: llave Live de Facturapi y OK de Carlos. Es otro paso; nada aquí la prende.
