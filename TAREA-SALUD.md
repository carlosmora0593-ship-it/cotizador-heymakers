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
3. **Menús, alimentos con su fuente, alergias y PDF** (lista en la rama).
4. **Cobros, recibos, clases y membresías, y Nuvoor CRM con la agenda** (lista en la rama, salvo la
   factura: ver abajo).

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

## Qué hay en la etapa 3
- `sql/99-health-fitness-menus.sql` (también en Lab, señal `nuvoor_health_menus_disponible`). Requiere el 97; no
  necesita otro.
  - Alimentos propios del consultorio con su fuente (etiqueta, tabla de composición o medición propia, y el detalle).
    No se borran, y un alérgeno marcado no se quita.
  - `salud_alimentos_base`: los alérgenos de las dos bases que trae la app (618 alimentos de la Base Nuvoor y de USDA
    SR28 con algún alérgeno). Se genera con `node tools/salud-alergenos-seed.mjs`. Así la base no depende de lo que
    mande la pantalla.
  - Platillos (ingredientes en gramos, preparación) y menús (plantillas o del paciente; de 1 a 7 días, 5 tiempos).
    Los menús son de nutrición: los ve el nutriólogo y el dueño, los escribe el nutriólogo. No se borran; se archivan.
  - **Un menú de un paciente no se guarda si algo choca con sus alergias a alimentos**, y `salud_menu_revisa` lo
    revisa otra vez antes de cada PDF contra las alergias de ese momento (si después le registran una alergia, el PDF
    no sale y dice qué choca). Cada guardado y cada PDF quedan en la bitácora.
  - Qué reconoce: 8 grupos (gluten, lácteos, huevo, pescado, mariscos, cacahuate, nueces, soya) por la base de
    alimentos, por lo que marcó quien dio de alta el alimento y por el nombre (por ejemplo «pan», «queso», «camarón»,
    sin contar «harina de maíz», «nuez moscada» ni «leche de almendra» como lácteo). Una alergia fuera de esos grupos
    (ajonjolí, fresa…) sólo se reconoce si el nombre del alimento o de un ingrediente la contiene. La pantalla y el
    PDF lo dicen. No reemplaza revisar etiquetas.
- Pantalla: tarjeta «Menús» en la nutrición del paciente; editor con sus alergias arriba, días o mismo menú toda la
  semana, kcal y macros contra la meta, gramos con su medida casera, buscador de la Base Nuvoor, USDA (nombre
  traducido) y alimentos del consultorio, cada uno con su fuente y sus alérgenos; lo que choca sale tachado y no se
  puede elegir. De una plantilla se quita lo que choca y se avisa qué. Alta de alimentos y platillos.
- PDF (jsPDF, licencia MIT en `public/salud/lib/`): portada, recuadro de alergias, menú por tiempos en medidas y
  gramos, recetas de los platillos, lista del súper de la semana en gramos y de dónde salen los datos. Se descarga;
  mandarlo por WhatsApp o correo queda para la etapa 4 (sin datos clínicos fuera del consultorio).
- La alergia a un alimento ahora se registra por grupo (o «otro alimento» por su nombre).
- Pruebas: `tests/health-menus-sql.sql` (dentro de `tests/health-sql.sh`), `tests/health-menus-alergias.mjs`
  (44,208 casos: para cada alimento de las dos bases y 11 alergias, la pantalla y la base deciden igual; platillos;
  y la base bloquea al guardar) y `tests/health-menus-ui.mjs` (41 revisiones, con capturas y el PDF). Lo que dice la preparación de un platillo también se revisa contra las alergias, y la pantalla avisa si nombra algo que no está en los ingredientes.

## PIN único y checar turno (pedido de Carlos, 26 dic)
Carlos, 26 dic 11:00 UTC: «cada empleado debe tener un pin único e irrepetible… solo poniendo el pin pueden entrar y
salir… para checar con el teléfono debemos escanear código qr… en una tableta del trabajo debe ser con foto sin
necesidad del qr… poniendo una sola vez el pin». Health usa el PIN único común (SQL 100, rama `pin-unico`), no uno propio.
- `sql/103-health-fitness-pin-unico.sql` (también en Lab, señal `nuvoor_health_pin_disponible`). Requiere el 100, el 96
  y el 99. Sólo enchufa a Health en las funciones comunes, sin redefinir ninguna del 100:
  - Equipo para el PIN: cada persona de Health con usuario y membresía. Dueño = gerencia, recepción = caja, los demás = equipo.
  - Cada quien entra con su propio correo, también el dueño (modo «propio»). Gerencia es el dueño con su sesión.
  - Horario de hoy desde `salud_horarios` (primera entrada y última salida), o «descansa».
  - El checador de recepción se registra con la función común `nuvoor_pin_terminal` (sólo el dueño). Ahí cualquiera del
    equipo pone su PIN y checa con foto, pero no abre la cuenta de quien dejó la sesión abierta.
  - Desde el celular sólo se checa con el código que muestra el checador (lo exige la base del 100), dentro del radio del local.
  - `salud_turno` (Hoy), `salud_turnos_hoy` (el dueño ve quién ya checó) y `salud_checadores` (la lista en Ajustes).
  - `salud_yo` y `salud_miembros` dicen si la persona ya tiene PIN (`nuvoor_pines`).
  - Retira el PIN propio de antes: `salud_pines`, `salud_pin_*`, `salud_checar` y la señal del 98, si existen.
- **El 98 se retiró** de la rama y del Lab, igual que `salud_pines` del 96. Nunca llegó a main; si alguna vez se corrió
  desde Lab, el 103 quita sus piezas y quien tenía PIN ahí lo crea otra vez al entrar.
- Pantalla: la pieza común `public/personal/pin-unico.js` (con `checkin.js` para el código). Health pone el nombre del
  consultorio, el puesto de cada quien y su sesión; sigue el bloqueo por minutos de Ajustes. Crear o cambiar mi PIN sigue
  en Health (para cambiarlo pide el actual). Ajustes › PIN y checador: registrar este aparato como checador y el panel
  común del código (ubicación, radio y revisión de checadas). En Hoy, el dueño ve el equipo de hoy.
- Pruebas: `node tests/health-pin-sql.mjs` (18 casos, con todos los SQL del 01 al 99 más 100 a 103 y los negocios de
  Restaurant, Store e Imprenta, que no cambian) y `tests/health-pin-ui.mjs` (39, celular, tableta y laptop, de día y de noche).
  También pasa la prueba completa del PIN único con el 103 puesto (35 de 35).
- La revisión de checadas ya muestra el nombre del equipo de Health, y los textos comunes dicen «en Ajustes, PIN y checador»
  (pin-unico 04a4883, opción `lugar`).
- Antes de publicar, pendiente con el precio y el plan (lo decide Carlos): la regla `cuentas_productos_validos` del SQL 18 sólo acepta taller, restaurant y tiendita en `productos`, así que una cuenta de Health queda con `productos = {taller}`. Es pieza compartida y define qué producto abre cada cuenta: no se toca en esta rama.
- Antes de publicar: la rama `crm-funciones` (Nuvoor CRM, commit 3fc2e94) ya llama a `salud_crm_servicios`, `salud_crm_libres` y `salud_crm_agenda`. Se publican juntas, o primero `health-fitness`. No cambies la firma ni las respuestas de esas tres funciones sin avisar al hilo de Nuvoor CRM.
- Antes de publicar: primero la rama `pin-unico` (SQL 100), después Health (103).

## Qué hay en la etapa 4
- `sql/101-health-fitness-cobros.sql` (también en Lab, señal `nuvoor_health_cobros_disponible`). Requiere el 96.
  - **Cobros** con folio propio de cada consultorio (sin huecos: se toma con candado). Se registra cómo pagó:
    efectivo (con cambio), tarjeta de la terminal o transferencia. **Nuvoor no cobra tarjetas aquí** y la base no
    acepta un número de tarjeta en la referencia. Precio con IVA incluido; cada concepto dice 16 %, 0 o exento.
  - Un cobro **no se cambia ni se borra**: se cancela con motivo, y queda quién y cuándo. El dueño cancela
    cualquiera; quien lo hizo, sólo el mismo día.
  - Quién ve: el dueño y recepción, todo y el corte del día; un profesional o coach, lo que cobró y lo de sus citas.
  - **Recibo** (`salud_recibo`) y su PDF: negocio, folio, fecha, a quién, quién atendió, conceptos, total y forma
    de pago. Nada del expediente. Dice que no es factura.
  - **Clases** con horario semanal, coach (alguien que da clases) y cupo. **Reservas** por fecha: la base no deja
    pasar el cupo aunque dos reserven al mismo tiempo (probado con dos sesiones a la vez). Asistencia el día de la clase.
  - **Membresías**: los planes los pone el consultorio (precio, días, clases). Al venderla se copian precio, días y
    clases; si después cambia el plan, lo vendido no cambia. Sólo el dueño la cancela, con motivo.
- `sql/102-health-fitness-crm-agenda.sql` (también en Lab, señal `nuvoor_health_crm_agenda_disponible`). Requiere el
  96 y el 75. Pedido de Carlos (26 dic): «Sí, como opción».
  - **Apagada de inicio.** El dueño del consultorio la liga a un Nuvoor CRM del que también es dueño; queda apagada
    hasta que la enciende. Se apaga o se desliga al momento, y queda registro (no se borra la liga).
  - Lo que llama Nuvoor CRM (sólo con la llave de servicio, nunca el navegador): `salud_crm_servicios` (servicios
    marcados «en línea», precio, duración y con quién), `salud_crm_libres` (horas libres de 30 en 30, hasta 60 días) y
    `salud_crm_agenda` (crea la cita con nombre y teléfono; si la persona ya está por su teléfono, no la duplica).
    **Nunca leen expedientes, notas, alergias ni motivos.** Responden «ocupado» si dos piden la misma hora.
  - La cita queda con `agendada_por = 'ia'` y origen `nexus`; desde la app nadie la marca como de la IA ni lo cambia.
  - Bitácora de la IA (sin datos del paciente) que sólo ve el dueño.
  - **No toca las tablas de Nuvoor CRM** (`nexus_*`): sólo lee `nexus_negocios` y `nexus_miembros` para saber quién
    es dueño. La función de Nuvoor CRM ya llama a estas tres (rama `crm-funciones`, otro hilo, commit 3fc2e94,
    probada con un consultorio simulado). Cobrar junto o separado no está decidido; Google Calendar es otra tarea.
- Pantalla (`js/caja.js`): Cobros (corte del día, por cobrar, cobros con folio), hoja para cobrar desde la cita o
  libre, recibo y su PDF, cancelar con motivo; Clases (semana, cupo, reservar, asistencia, membresías activas);
  Ajustes › Membresías y Ajustes › IA de Nuvoor CRM (ligar, encender, desligar y lo que la IA ve y nunca ve).
- **Factura de un cobro: pendiente de un sí.** El camino que ya existe (`facturacion-ventas`, SQL 28, 52, 55 y 65)
  sólo acepta `taller`, `restaurant` y `tiendita`, y lee la venta de `documentos`. Para Health habría que cambiar
  piezas compartidas con Imprenta, Restaurant y Store: el `check` de `fiscal_pos_facturas.sistema`, las funciones
  `fiscal_pos_contexto` y `fiscal_pos_reserva` (lista de sistemas y de dónde leer el documento), y en la función
  `facturacion-ventas` y `_shared/fiscal-ventas.ts` la lista de sistemas y cómo leer un cobro de Health (claves SAT
  por concepto). No se tocó nada de eso.
- Pruebas: `tests/health-cobros-sql.sql` (61) y `tests/health-crm-sql.sql` (35) dentro de `tests/health-sql.sh`, y
  `tests/health-caja-ui.mjs` (81, en celular, tableta, laptop y noche, con recepción y una nutrióloga).

## Factura de un cobro (Carlos, 28 dic: «Sí, el mismo camino»)
Health factura por el mismo camino que Imprenta, Store y Restaurant: la función `facturacion-ventas`, el emisor del
negocio (Ajustes › Facturación, el mismo `emisor-cfdi.js`) y la tabla `fiscal_pos_facturas`. Sólo en modo pruebas:
nada se timbra de verdad sin la facturación real encendida (SQL 65 y el secreto `FACTURACION_REAL`).
- SQL 104 (después del 65, el 140 y el 101): `salud` como sistema de facturas; el cobro como documento (folio, total,
  forma de pago y conceptos con clave SAT y unidad), sin el nombre del paciente ni nada del expediente; la clave SAT de
  cada concepto se guarda aparte (`salud_cobros_fiscal`, porque el cobro no se cambia) y se recuerda por concepto
  (`salud_claves_sat`); sólo el dueño o recepción facturan; un cobro con factura vigente no se cancela hasta cancelar
  la factura. `fiscal_pos_contexto` y `fiscal_pos_reserva` son las del 65 con la rama de `salud`: si alguien vuelve a
  correr el 65, hay que volver a correr el 104.
- Piezas compartidas que cambian (sólo agregan `salud`): `facturacion-ventas/index.ts` acepta el sistema,
  `_shared/fiscal-ventas.ts` lee el cobro, y `facturacion-pos.js` manda a los planes de Health. Restaurant, Store e
  Imprenta siguen igual (sus pruebas de factura pasan).
- Pantalla: Cobros › un cobro › Facturar. Se pone la clave SAT (8 números) y la unidad de cada concepto, el RFC,
  nombre, CP, régimen y uso (D01, D02 o G03) de quien la pide; la forma de pago es la del cobro, en una exhibición.
  PDF y XML como en los demás. La dueña cancela la factura (motivo 02 o 03) antes de cancelar el cobro.
- Lo que el contador confirma: qué clave SAT lleva cada servicio (la app no propone ninguna) y si las consultas van
  exentas. La factura al público en general (global) todavía no la hace Nuvoor.
- Pruebas: `tests/health-factura-sql.mjs` (11), `tests/health-factura-funcion.mjs` (6, con la función de verdad y el
  timbrador simulado, sin internet) y `tests/health-factura-ui.mjs` (27, celular, tableta y laptop de noche).

## Cómo se entra
Cada persona entra con su propio correo (la invita el dueño desde Ajustes › Equipo, con la
función `invitar-usuario` que ya existe) y desbloquea con su PIN. Los permisos los decide la
base con el usuario que entró; el PIN sólo protege la pantalla abierta.

## Pruebas
- SQL, en un Postgres local (no en Supabase): `PGHOST=… PGPORT=… PGUSER=postgres tests/health-sql.sh`
  (269 revisiones: etapa 1, expediente por área, psicología privada, alergias, receta, archivos, menús,
  cobros, clases, membresías, la IA de Nuvoor CRM, nada se borra y aislamiento entre negocios). Después, `node tests/health-menus-alergias.mjs` (44,208 casos)
  y `node tests/health-pin-sql.mjs` (18 del PIN único y el turno, con los demás productos).
- Capa de datos: `node tests/health-nube.mjs`.
- Pantalla: `(cd public && python3 -m http.server 8790) & node tests/health-ui.mjs http://127.0.0.1:8790/salud/`
  (necesita puppeteer-core y Chromium; 28 revisiones en celular y laptop) y
  `node tests/health-expediente-ui.mjs http://127.0.0.1:8790/salud/` (53 revisiones del expediente),
  `tests/health-pin-ui.mjs` (39 del PIN único), `tests/health-menus-ui.mjs` (41 de menús y PDF) y
  `tests/health-caja-ui.mjs` (85 de cobros, clases, membresías y la IA de Nuvoor CRM) y
  `tests/health-factura-ui.mjs` (27 de la factura de un cobro).

## Lo que decide Carlos
- Precio y plan de Health & Fitness, y cuántas personas caben por plan (la función de invitar usa
  los topes de los planes que ya existen).
- Si el alta pública ofrece Health & Fitness (hoy sólo «Agregar un negocio»).
- Publicar la factura de Health (con el resto de Health): ya está programada en la rama, en modo pruebas.
- Si Nuvoor CRM y Health se cobran juntos o separados.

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
7. Menús y alergias: el aviso de que la revisión reconoce 8 grupos y no reemplaza las etiquetas, y la
   responsabilidad del nutriólogo sobre lo que entrega. Datos de USDA SR28: dominio público, nombres traducidos.
8. Cobros y recibos: el recibo no es comprobante fiscal; qué servicios de salud van exentos de IVA lo confirma el
   contador de cada consultorio. Membresías: términos de cancelación y reembolso los pone cada consultorio.
9. La IA de Nuvoor CRM agendando: aviso a la persona de que la atiende una IA y de qué datos (nombre y teléfono)
   pasan al consultorio.
