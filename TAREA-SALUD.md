# Nuvoor Health & Fitness (antes «Nuvoor Salud»)

Pedido de Carlos (26 dic 2026, «Sí, en una rama»): programar Health & Fitness de verdad,
con la demo como referencia (artefacto privado de Claude). Rama `health-fitness`, sacada de
`main` con la fase 1 (SQL 73) encima. **Nada se publica ni se corre en Supabase sin otro sí
de Carlos.**

## Etapas
1. **Base** (lista): acceso con las cuentas y negocios de Nuvoor, bloqueo con PIN,
   equipo y áreas, pacientes, agenda y Hoy.
2. **Consulta y expediente por área** (lista): nutrición, dental, psicología y medicina; fisioterapia,
   optometría y podología con una consulta sencilla (valoración y plan) por ahora.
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

## Qué hay en la etapa 2
- `sql/97-health-fitness-expediente.sql` (también en Lab, señal `nuvoor_health_expediente_disponible`). Requiere el 96.
  - Cada nota es de un área. La ve el profesional de esa área y el dueño, **menos psicología**:
    psicología sólo la ven los psicólogos, y una nota privada sólo quien la escribió.
    Recepción y coaches no ven el expediente.
  - Sólo el profesional del área escribe, con el consentimiento registrado y el paciente en esa área.
  - Una nota no se edita ni se borra: se corrige con otra nota ligada. Tampoco se borran la bitácora,
    las alergias ni los archivos, ni borrando al paciente o al negocio.
  - Alergias (`salud_alergias`): a medicamentos, alimentos u otras. Se retiran con motivo; queda quién y cuándo.
  - La receta no se guarda si lleva un medicamento al que el paciente es alérgico (penicilinas, sulfas,
    antiinflamatorios), también escrito a mano. Lo revisa la base al guardar.
  - Qué reconoce la receta: penicilinas, cefalosporinas, sulfas, macrólidos, quinolonas, tetraciclinas,
    antiinflamatorios (AINE) y metamizol, por nombre genérico y algunos comerciales (Augmentin, Bactrim,
    Keflex, Advil, Flanax, Voltaren, Neo-Melubrina…). Una alergia fuera de esas familias sólo se detecta si
    el medicamento lleva ese nombre. **No reconoce** otros nombres comerciales (por ejemplo Dalacin C para
    clindamicina) ni reacciones cruzadas fuera de penicilina y cefalosporina, que sólo avisan sin bloquear.
    La pantalla lo dice en la receta. La lista está en `js/alergias.js` y en `salud_grupos_de` (SQL 97);
    `tests/health-alergias.mjs` revisa que las dos reconozcan lo mismo.
  - Archivos (`salud_archivos` + espacio privado `salud-expedientes` en Supabase Storage): PDF o fotos de
    hasta 10 MB; se abren con un enlace que vence a los 5 minutos y queda en la bitácora.
  - La bitácora dice quién abrió, escribió, imprimió o abrió un archivo, y de qué área.
  - `salud_profesionales.cedula`: la cédula que va impresa en la receta.
- `public/salud/js/expediente.js`: alergias, pestañas por área, resumen (peso con gráfica; odontograma
  y plan; escalas PHQ-9 y GAD-7; signos y diagnósticos), notas con correcciones, archivos, quién lo abrió,
  y la consulta paso a paso de cada área (la receta avisa y bloquea alergias; imprimir receta).

## Checar turno desde la pantalla de bloqueo (pedido de Carlos, 26 dic)
- `sql/98-health-fitness-turno.sql` (también en Lab, señal `nuvoor_health_turno_disponible`). Requiere el 97 y los de
  Personal (39, 61, 64). **No es otro checador**: las checadas van a `rest_personal_checadas`, con la bitácora sellada
  del 64 (no se borran ni se cambian), y entrada, comida y salida se deciden con `nuvoor_qr_situacion` del 61.
  La persona es su usuario de Nuvoor y checa con su PIN de Health (mismos 5 intentos). Origen `pantalla-bloqueo`.
  Sin foto: cada quien entra en su propia sesión con su correo.
- Pantalla (misma pieza que Restaurant): hora grande, franja «Checa tu entrada», PIN y «Checar entrada» como acción
  principal; «Buen turno» y «Entrar a Nuvoor» sin repetir el PIN. Se puede entrar sin checar; adentro, Hoy lo recuerda.
  En turno: «Ya estás en turno», el PIN abre, y abajo Salir a comer y Checar salida. El dueño, en pantallas anchas, ve
  el equipo de hoy (con más de 8 personas, sólo el resumen y quién falta) y en Ajustes › Equipo quién entró.
- Pruebas: `tests/health-turno-sql.sql` (dentro de `tests/health-sql.sh`, 137 revisiones en total) y
  `tests/health-turno-ui.mjs` (20).
- **En pausa (26 dic, 11:00 UTC).** Carlos cambió la idea: cada empleado con un PIN único e irrepetible en el negocio,
  que sólo con ponerlo una vez lo identifica y lo deja entrar y salir; en la tableta del trabajo con foto y sin QR; el
  QR sólo para checar desde el celular. Restaurant hace la nueva versión; aquí se espera a que él la apruebe.
  Cómo quedó el 98 y qué tendría que cambiar:
  - Hoy el PIN **no identifica** a nadie: se revisa contra la persona que ya inició sesión (`auth.uid()`). Cada PIN
    tiene su propia sal, así que **dos personas pueden tener el mismo PIN** y la base no lo impide.
  - Para un PIN que identifique a la persona en una tableta compartida haría falta: un hash con una clave del negocio
    (no una sal por persona) para poder buscar por PIN, un índice único `(cuenta_id, hash)`, avisar «ese PIN ya lo usa
    alguien» sin decir quién, y que la tableta tenga su propia sesión de checador.
  - Riesgo que hay que cuidar: con 4 números y 30 empleados, adivinar *algún* PIN es mucho más fácil que adivinar uno
    en particular. Conviene PIN de 6 números para checar, límite de intentos por tableta (no por persona) y la foto.
  - Lo que sí se queda: las checadas en `rest_personal_checadas`, la bitácora sellada del 64 y las reglas del 61.
  - La pantalla de esta rama (62c5e42) y la de la demo (sin actualizar) se rehacen con la versión que apruebe.

## Cómo se entra
Cada persona entra con su propio correo (la invita el dueño desde Ajustes › Equipo, con la
función `invitar-usuario` que ya existe) y desbloquea con su PIN. Los permisos los decide la
base con el usuario que entró; el PIN sólo protege la pantalla abierta.

## Pruebas
- SQL, en un Postgres local (no en Supabase): `PGHOST=… PGPORT=… PGUSER=postgres tests/health-sql.sh`
  (120 revisiones: etapa 1 más expediente por área, psicología privada, alergias, receta, archivos,
  nada se borra y aislamiento entre negocios).
- Capa de datos: `node tests/health-nube.mjs`.
- Pantalla: `(cd public && python3 -m http.server 8790) & node tests/health-ui.mjs http://127.0.0.1:8790/salud/`
  (necesita puppeteer-core y Chromium; 26 revisiones en celular y laptop) y
  `node tests/health-expediente-ui.mjs http://127.0.0.1:8790/salud/` (53 revisiones del expediente).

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
