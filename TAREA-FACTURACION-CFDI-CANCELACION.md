# Facturación CFDI 4.0 · timbrado, cancelación con acuse y refacturación

## ESTADO — Fase 2 lista para probar en Sandbox (11 dic 2026). NO publicada ni desplegada.

Carlos aprobó la maqueta (`tmp/maqueta.html`) y la Fase 2. Decisiones de Carlos: **sólo Administrador y Ventas** facturan, cancelan y refacturan (Diseño y Producción no lo ven); sólo Facturapi, los otros 4 PAC «próximamente»; modo Test por defecto.

Hecho en el código (todo local):
- `sql/52-cfdi-cancelacion-refacturacion.sql` (repetible, sin borrados): reemplaza `fiscal_pos_contexto`, `fiscal_pos_reserva` y `fiscal_pos_resultado`; agrega `fiscal_pos_refactura_reserva`, `fiscal_pos_cancela_reserva`, `fiscal_pos_cancela_resultado`, `fiscal_pos_proveedor`, tabla `fiscal_pos_cancelaciones` y políticas de Storage para acuses.
- `supabase/functions/_shared/pac.ts` (interfaz `PacAdapter`, adaptador Facturapi, lista de PAC) y `facturacion-ventas/index.ts` con las acciones `cancelar`, `consultar_cancelacion`, `refacturar`, `enviar` y `archivo` con `acuse_pdf|acuse_xml`.
- `public/facturacion-pos.js` (componente compartido de Imprenta, Restaurant y Store): botones y paneles de enviar, WhatsApp, cancelar, acuses, refacturar e historial.
- Imprenta (`index.html` y `taller.html`): botón «Facturar / Gestionar CFDI» sólo para admin/ventas. Sello `20261211-1530` en `version.json` (build y cotizador), `window.BUILD` y `var mio`.
- Pruebas: `tests/cfdi-cancelacion.mjs` (SQL + función con Facturapi simulado), `tests/cfdi-cancelacion-ui.mjs`, `tests/cfdi-roles-imprenta.mjs`; las existentes `tests/fiscal-ventas.mjs` y `tests/fiscal-ventas-ui.mjs` siguen pasando.

SQL 52 ya aparece en Lab → Base de datos (sello Lab `20261211-1730`, sin publicar). Para probar en Sandbox falta: correr el SQL 52 desde el Lab y desplegar `facturacion-ventas` (`verify_jwt=true`). Después, una venta real de prueba con la llave Test: timbrar, cancelar (02/03), esperar/consultar, refacturar. **Aún no verificado contra Facturapi real:** el comportamiento de la relación 04 y de la cancelación pendiente en modo Test (las rutas y parámetros sí están confirmados en su OpenAPI).

Notas: motivo 04 pide el UUID de la factura global (Facturapi exige `substitution` en 01 y 04). El motivo 01 sólo sale de Refacturar. Cancelar y consultar siguen disponibles con la cuenta vencida; emitir y refacturar no. WhatsApp no puede adjuntar archivos con un enlace: en teléfono se abre la hoja de compartir con el PDF y el XML; en computadora se abre WhatsApp con el mensaje y se descargan los archivos.

---

## Fase 1 (referencia)


Estado al 11 dic 2026: **Fase 1 = arquitectura, contrato de endpoints, esquema de datos y maqueta.** No se tocó `index.html`, `taller.html` ni ninguna función desplegada. No hay SQL instalado. Falta que Carlos apruebe la maqueta (AGENTS.md, regla 9).

Maqueta: `tmp/facturacion-cfdi/maqueta.html` (se abre con doble clic; sin red; modo día y oscuro). SQL: `sql/52-cfdi-cancelacion-refacturacion.sql`.

## Punto de partida (ya aceptado; se conserva)

Esto **no se construye desde cero**. Ya existe, de `TAREA-FACTURACION-VENTAS-POS.md`:

- SQL 28: `fiscal_pos_emisores`, `fiscal_pos_facturas`, bucket privado `facturas-ventas`, funciones `fiscal_pos_contexto / _reserva / _resultado / _emisor_asigna`, RLS por rol en **esa** cuenta.
- Edge Function `facturacion-ventas` (`verify_jwt=true`): acciones `estado`, `emitir`, `reintentar`, `archivo`, `asignar_emisor`. Idempotencia por documento, reserva con turno de 5 min, huellas SHA-256 de PDF/XML.
- `_shared/fiscal-ventas.ts`: validación de receptor y armado del CFDI de ingreso.
- `public/facturacion-pos.js` y los botones de cada POS. El emisor vive en Ajustes (corrección de Carlos). **No se agrega una sección paralela de facturas.**
- Todo es **ambiente de prueba**: `ambiente='test'` está forzado por CHECK y el servidor rechaza llaves Live. Esta fase no lo cambia. Activar Live es decisión aparte de Carlos.
- La modalidad de «registrar UUID de un comprobante externo» sigue existiendo y se distingue en pantalla de una factura emitida por la conexión.

## Lo que pide la solicitud y cómo se mapea

| Paso de la tarjeta | Ya existe | Se agrega |
|---|---|---|
| 1 Datos fiscales | Receptor y lectura de constancia en cada POS (`leeConstancia`) | Validación en cliente del RFC/CP/régimen/uso antes de llamar; el servidor sigue siendo quien decide |
| 2 Timbrado | `emitir`, UUID, PDF/XML, `archivo` | Envío por correo (acción `enviar`) y enlace de WhatsApp armado en el cliente |
| 3 Cancelación | nada | `cancelar`, `consultar_cancelacion`, acuse PDF/XML en `archivo` |
| 4 Refacturación | nada | `refacturar` (saga de 4 pasos, ver abajo) |

## Multi-PAC: lo honesto

El código actual sólo habla con **Facturapi**. Ajustes ya deja elegir Facturama, SW sapien, Finkok o Prodigia, pero eso hoy sólo es una nota para saber a dónde subir sellos.

Propuesta: una interfaz `PacAdapter` en `supabase/functions/_shared/pac/`:

```
emitir(solicitud)            → {proveedor_id, uuid, total, livemode}
descargar(id, 'pdf'|'xml')   → bytes
cancelar(id, motivo, uuidSustituto?) → {estado: 'cancelada'|'pendiente'|'rechazada', ...}
estadoCancelacion(id)        → mismo shape
descargarAcuse(id, 'pdf'|'xml') → bytes
enviarCorreo(id, correo)     → ok
```

- Fase 2 implementa **sólo `facturapi.ts`**, reutilizando lo que ya funciona.
- Los otros cuatro quedan como «próximamente» en la pantalla y en `PAC_SITIO`; ninguno se promete hasta tener su adaptador y una prueba real. Cada uno requiere su propia cuenta de pruebas de Carlos.
- Los sellos `.cer/.key` nunca pasan por Nuvoor: se suben en el portal del PAC. Las llaves del PAC viven sólo en secretos de Supabase (patrón `FACTURAPI_POS_PRUEBA_<SUFIJO>` ya instalado).

## Endpoints (acciones nuevas de `facturacion-ventas`)

Todas exigen sesión y membresía en la cuenta, igual que hoy. Ninguna recibe llaves ni sellos.

| Acción | Entrada | Efecto | Permiso propuesto |
|---|---|---|---|
| `emitir` (existe) | cuenta, sistema, documento, receptor | Timbra CFDI de ingreso | admin, ventas; suscripción activa |
| `enviar` | factura, correo | Pide al PAC mandar XML+PDF al correo | admin, ventas |
| `cancelar` | factura, motivo `01-04`, `uuid_sustituto` sólo con `01` | Cancela en el PAC. Resultado `cancelada` o `pendiente` (el cliente debe aceptar) | **sólo admin** |
| `consultar_cancelacion` | factura | Pregunta al PAC; si ya `cancelada`, baja y guarda el acuse | admin, ventas |
| `archivo` (extiende) | factura, `format: pdf\|xml\|acuse_pdf\|acuse_xml` | URL firmada de 60 s | admin, ventas; permitido con cuenta vencida |
| `refacturar` | factura origen, cambios al receptor | Saga de 4 pasos | **sólo admin** |

Reglas del servidor, aunque la pantalla las repita:

- `motivo=01` exige `uuid_sustituto` que **ya exista timbrado en el mismo emisor**. Por eso la pantalla de cancelar bloquea el 01 y lo manda a Refacturar.
- No se codifican plazos ni umbrales de aceptación del SAT en Nuvoor: se pregunta al PAC y se muestra lo que responde.
- Cancelar y consultar acuses **no exigen suscripción activa** (corregir un error fiscal no debe bloquearse por un pago vencido); emitir sí. Decisión pendiente de Carlos.
- Una factura con cancelación `pendiente` sigue contando como **vigente** hasta confirmarse.

## Refacturación en 1 clic: saga idempotente

Cada paso se guarda antes de pasar al siguiente, y reintentar desde cualquier punto no duplica nada (misma `external_id`/idempotency key que ya usa `emitir`).

1. Reservar nueva fila `fiscal_pos_facturas` con `reemplaza_id = original`, `relacion='04'` y la solicitud clonada del original con los cambios del receptor. Timbrar con `related_documents: [{relationship:'04', documents:[uuid_anterior]}]`.
2. Descargar y guardar XML/PDF de la nueva (huellas SHA-256).
3. **Sólo con la nueva ya timbrada y archivada**, cancelar la anterior con motivo `01` y `uuid_sustituto = uuid de la nueva`.
4. Consultar la cancelación; si `cancelada`, guardar el acuse. Si `pendiente`, queda «esperando al cliente» y la nueva ya es la factura vigente del documento.

Si falla el paso 3, no se pierde nada: hay dos CFDI vigentes, la pantalla lo dice claro y ofrece «Reintentar cancelación». Nunca se cancela primero.

Fuera de alcance: complementos de pago (PPD), notas de crédito, factura global, receptores extranjeros. Se señalan en la pantalla cuando aplican.

## Esquema de datos (resumen del borrador SQL)

`fiscal_pos_facturas` hoy tiene `unique(cuenta, sistema, documento, ambiente)`: **sólo cabe un CFDI por venta**, y la refacturación necesita al menos dos. Cambios:

- Sustituir ese unique por un índice único parcial: **un solo CFDI no cancelado por documento**.
- `estado` ampliado con `cancelacion_pendiente` y `cancelada`.
- Columnas: `reemplaza_id`, `relacion`, `cancelada_en`.
- Tabla nueva `fiscal_pos_cancelaciones`: motivo, uuid sustituto, estado del PAC, referencias y SHA-256 de acuse PDF/XML, quién pidió y cuándo. Lectura por RLS (admin/ventas); escritura sólo servidor.
- Los acuses van al mismo bucket privado `facturas-ventas`, ruta `<cuenta>/<factura>/test/acuse.*`; se amplía la política de lectura.
- **Funciones de SQL 28 que se deben ajustar en Fase 2** (hoy asumen una sola fila): `fiscal_pos_contexto` y `fiscal_pos_reserva` deben filtrar `estado <> 'cancelada'` y ordenar por `creado desc`; `fiscal_pos_resultado` acepta datos de acuse. El borrador **no** las reescribe todavía para no mezclar cambios sin revisar.

## Riesgos y cosas que verificar contra el proveedor real (Fase 2, en prueba)

- Nombres exactos de los endpoints y parámetros de cancelación/acuse de Facturapi (motivo, sustitución, recibo de cancelación). Se confirman en su documentación y con una factura de prueba antes de escribir el adaptador. No se da por probado nada de esto hasta verlo responder.
- Comportamiento de «pendiente de aceptación» y de rechazo del cliente.
- Que el CFDI de prueba admita relación `04` con otro CFDI de prueba.
- Esto no es asesoría fiscal; las reglas de cuándo se puede cancelar las decide el SAT y el PAC.

## Decisiones que necesito de Carlos

1. ¿Está bien el diseño de las tarjetas? (maqueta)
2. ¿Cancelar y refacturar sólo para **admin**, y que cancelar siga funcionando con cuenta vencida?
3. ¿Empezamos sólo con Facturapi y dejamos los otros 4 PAC como «próximamente»?
4. ¿El correo lo manda el PAC (con su botón y su confirmación) o se deja sólo WhatsApp/descarga por ahora? Nada se envía solo.

## Fase 2 (después de aprobar)

SQL 52 (Carlos lo corre desde el Lab), adaptador Facturapi, acciones nuevas, ajuste de las 3 funciones SQL, integración en `facturacion-pos.js` y los POS (Imprenta en `index.html` **y** `taller.html`), pruebas contra Facturapi en modo test, sello de versión y revisión de Claude.
