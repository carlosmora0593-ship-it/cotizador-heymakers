# Nuvoor Salud · fase 1 (nutrición)

Pedido de Carlos (21 dic 2026): un Nuvoor para consultorios de salud y bienestar.
Escogió empezar por nutrición. Dental y pilates van después.

## Qué hay en esta rama (sin publicar)
- `sql/73-nuvoor-salud.sql` (también en Lab → Base de datos):
  producto `salud`, agenda (profesionales, servicios, horarios, citas sin encimarse),
  pacientes (sólo contacto y consentimiento), expediente (`salud_notas`, no se edita ni se borra,
  correcciones aparte) y bitácora de quién abre cada expediente.
  Recepción (`ventas`) ve agenda y pacientes, nunca el expediente. Lo ven el dueño (`admin`)
  y los profesionales que tengan usuario ligado.
- `salud_horarios_libres()` da los horarios libres de un día; Nexus usará la misma función.
- `public/salud/index.html`: Agenda, Nueva cita, Pacientes, Expediente (mediciones con gráfica,
  plan de alimentación, notas, quién lo abrió) y Ajustes. `?demo=1` abre con datos de ejemplo.
- Entrada: «Agregar un negocio» ofrece Nuvoor Salud; `acceso.js` sabe abrir `./salud/`.

## Pruebas
- `psql -f tests/salud-sql-stub.sql -f sql/73-nuvoor-salud.sql -f sql/73-nuvoor-salud.sql -f tests/salud-sql.sql`
  en un Postgres local (no en Supabase).
- `node tests/salud-ui.mjs public/salud/index.html /tmp/salud-ui` (necesita jsdom).

## Falta (siguientes fases)
- Ligar usuario a un profesional desde Ajustes (hoy se hace en la base).
- Alta pública de Salud (al_crear_usuario y alta_con_google siguen con 3 productos).
- Planes y Stripe para Salud, cobro y factura desde la cita, recordatorios por WhatsApp,
  firma del consentimiento por WhatsApp, reserva en línea y conexión con Nexus.
- Plantilla del aviso de privacidad y del consentimiento revisada por el abogado.
