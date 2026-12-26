# Nuvoor Health & Fitness (antes «Nuvoor Salud»)

Pedido de Carlos (26 dic 2026, «Sí, en una rama»): programar Health & Fitness de verdad,
con la demo como referencia (artefacto privado de Claude). Rama `health-fitness`, sacada de
`main` con la fase 1 (SQL 73) encima. **Nada se publica ni se corre en Supabase sin otro sí
de Carlos.**

## Etapas
1. **Base** (esta entrega): acceso con las cuentas y negocios de Nuvoor, bloqueo con PIN,
   equipo y áreas, pacientes, agenda y Hoy.
2. Consulta y expediente por área: nutrición, dental, psicología y medicina; las áreas base después.
3. Menús, alimentos con su fuente, alergias y PDF.
4. Cobros, recibos, clases y membresías, y Nuvoor CRM con la agenda. La factura va por el
   camino que ya existe, en pruebas.

## Qué hay en la etapa 1
- `sql/96-health-fitness-base.sql` (también en Lab → Base de datos, con su señal
  `nuvoor_health_base_disponible`). Requiere el 73, que también quedó en el Lab.
  - Ajustes del consultorio (`salud_negocio`): consultas, clases o las dos; áreas; minutos para bloquear.
  - Equipo por área: `area`, `cargo` (profesional, recepción, coach), da consultas, da clases.
    Sólo un profesional cuenta para el expediente. Al ligar un usuario, tiene que ser del mismo negocio.
  - Servicios por área: la base rechaza agendar un servicio con alguien de otra área.
  - Áreas por paciente (`salud_paciente_areas`).
  - PIN personal: sal + hash en `salud_pines`, que nadie lee; 5 fallos = 5 minutos de espera;
    rechaza PIN obvios; el dueño puede quitar un PIN olvidado.
  - Un paciente con expediente no se borra: se archiva.
  - `salud_yo()`: papel, áreas, si ve expedientes y si tiene PIN.
- `public/salud/`: la app nueva con el estilo institucional de la guía visual.
  - `js/nube.js`: única capa que habla con Supabase. Todo va filtrado por consultorio.
  - `js/app.js`: Hoy (citas por hora y pendientes), Agenda (columnas por profesional, cita nueva
    con horarios libres de la base, mover, estados), Pacientes (áreas, consentimiento, citas),
    Ajustes (negocio, equipo, servicios, horarios, mi PIN), bloqueo con PIN y primer uso.
  - `js/demo.js`: datos inventados para `?demo=1` (pruebas y capturas). Sólo en memoria.
  - Nada clínico se guarda en el navegador: sólo el tema y la hora del último desbloqueo.
- `acceso.js` y `acceso.html` ya dicen «Nuvoor Health & Fitness».

## Cómo se entra
Cada persona entra con su propio correo (la invita el dueño desde Ajustes › Equipo, con la
función `invitar-usuario` que ya existe) y desbloquea con su PIN. Los permisos los decide la
base con el usuario que entró; el PIN sólo protege la pantalla abierta.

## Pruebas
- SQL, en un Postgres local (no en Supabase): `PGHOST=… PGPORT=… PGUSER=postgres tests/health-sql.sh`
  (73 revisiones: áreas, citas por área, recepción, coach, PIN, archivar, aislamiento entre negocios).
- Capa de datos: `node tests/health-nube.mjs`.
- Pantalla: `(cd public && python3 -m http.server 8790) & node tests/health-ui.mjs http://127.0.0.1:8790/salud/`
  (necesita puppeteer-core y Chromium; 26 revisiones en celular y laptop).

## Lo que decide Carlos
- Precio y plan de Health & Fitness, y cuántas personas caben por plan (la función de invitar usa
  los topes de los planes que ya existen).
- Si el alta pública ofrece Health & Fitness (hoy sólo «Agregar un negocio»).

## Lo legal que conviene ver con un abogado antes de abrirlo
No es asesoría legal y no afirma que el sistema cumpla con ninguna norma.
1. Aviso de privacidad para datos personales sensibles (salud) del consultorio y de Nuvoor
   como encargado, y el consentimiento expreso por escrito que pide la ley de datos personales.
2. Consentimiento informado por área (odontología, psicología, medicina) y cómo se firma
   (papel, firma electrónica): la app sólo registra fecha y medio.
3. Expediente clínico: qué exige la NOM-004-SSA3-2012 (contenido, conservación, correcciones
   sin borrar) y si la bitácora de acceso es suficiente.
4. Recetas de medicina general: datos obligatorios del médico (cédula) y qué se puede imprimir.
5. Contrato entre Nuvoor y cada consultorio: quién es responsable de los datos, dónde se
   guardan (Supabase) y qué pasa al cancelar la cuenta.
6. Mensajes por WhatsApp o correo al paciente (recordatorios, menús): qué consentimiento hace falta.
