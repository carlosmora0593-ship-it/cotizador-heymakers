/* SQL 79: horarios, quién contestó y medidor de WhatsApp. Postgres real en memoria (PGlite).
   Correr:  PGLITE_MODULE=/ruta/a/pglite/dist/index.js node tests/nuvoor-ia-horarios-sql.mjs
   Correos y nombres inventados (dominio .invalid). */
import fs from 'node:fs'; import assert from 'node:assert/strict';
const { PGlite } = await import(process.env.PGLITE_MODULE || '../tmp/stripe/qa/package/dist/index.js');
const db = new PGlite();
await db.exec(`create role anon; create role authenticated; create role service_role;
create schema auth;
create table auth.users(id uuid primary key default gen_random_uuid(), email text);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth, public to anon, authenticated, service_role;
grant execute on all functions in schema auth to anon, authenticated, service_role;
create table staff(id uuid primary key, rol text);
create function es_staff() returns boolean language sql stable security definer as $$select exists(select 1 from staff where id=auth.uid())$$;
create function es_super() returns boolean language sql stable security definer as $$select exists(select 1 from staff where id=auth.uid() and rol='dueno')$$;`);
const lee = (f) => fs.readFileSync(new URL('../sql/' + f, import.meta.url), 'utf8');
for (const f of ['75-nexus-producto.sql', '76-nuvoor-ia-canales.sql', '77-nuvoor-ia-numeros.sql', '78-nuvoor-ia-equipo.sql']) await db.exec(lee(f));
const sql79 = lee('79-nuvoor-ia-horarios.sql');
await db.exec(sql79); await db.exec(sql79); // se puede correr dos veces

const uno = async (q, p) => (await db.query(q, p)).rows[0];
const como = async (id) => { await db.exec('reset role'); await db.exec('reset request.jwt.claim.sub');
  if (id === 'servicio') await db.exec('set role service_role');
  else if (id) { await db.exec(`set request.jwt.claim.sub='${id}'`); await db.exec('set role authenticated'); } };
const falla = async (q, p, re) => { await assert.rejects(db.query(q, p), re); };
const rpc = async (q, p) => Object.values(await uno(q, p))[0];
let ok = 0; const t = async (n, f) => { await f(); ok++; console.log('OK   ', n); };

const id = async (email) => (await uno('insert into auth.users(email) values($1) returning id', [email])).id;
const carlos = await id('dueno@nuvoor.invalid'), ana = await id('ana@expos.invalid'), jorge = await id('jorge@expos.invalid'), intruso = await id('intruso@otro.invalid');
await db.query("insert into staff values($1,'dueno')", [carlos]);
await como(carlos); await rpc("select public.nexus_lab_acceso_agrega('ana@expos.invalid','')");
await como(ana);
const neg = (await rpc("select public.nexus_crea_negocio('Expos Lumen','expos','Ana')")).id;
await rpc("select public.nexus_ia_invita($1,'jorge@expos.invalid','Jorge','equipo')", [neg]);
await rpc('select public.nexus_guarda_pieza($1,null,$2,$3,$4,$5,$6)', [neg, 'producto', 'Stand 3x3', 'Mampara', 18000, 'stand']);
await db.exec('reset role');
const canal = (await uno("insert into nexus_canales(negocio_id, red, cuenta, nombre, estado) values($1,'whatsapp','100200300400','Número de prueba','activo') returning id", [neg])).id;

const abierto = Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((d) => [String(d), { de: '00:00', a: '23:59' }]));
const msg = (n, extra = {}) => JSON.stringify(Object.assign({ tipo: 'whatsapp', canal: '100200300400', contacto: '5214430000001', nombre: 'Laura Prueba',
  telefono: '+5214430000001', id_meta: 'wamid.h' + n, clase: 'texto', texto: '¿Cuánto cuesta el stand?', media: {}, eco: false }, extra));
const recibe = async (n, extra) => { await como('servicio'); return rpc('select public.nexus_ia_recibe($1::jsonb)', [msg(n, extra)]); };

await t('sin horario todo sigue como antes: la IA contesta de inmediato', async () => {
  const r = await recibe(1);
  assert.equal(r.contestar, true); assert.equal(r.motivo_ia, ''); assert.equal(r.solo_base, false);
  assert.equal(r.base.length, 1); assert.equal(r.texto, '¿Cuánto cuesta el stand?');
});

await t('sólo el dueño guarda el horario y se revisan las horas', async () => {
  await como(jorge);
  await falla('select public.nexus_ia_guarda_horario($1,true,$2::jsonb,5)', [neg, JSON.stringify(abierto)], /Sólo el dueño/);
  assert.equal((await rpc('select public.nexus_ia_horario($1)', [neg])).activo, false);
  await como(intruso); await falla('select public.nexus_ia_horario($1)', [neg], /No estás/);
  await como(ana);
  await falla('select public.nexus_ia_guarda_horario($1,true,$2::jsonb,5)', [neg, JSON.stringify({ 1: { de: '18:00', a: '09:00' } })], /después de la de apertura/);
  await falla('select public.nexus_ia_guarda_horario($1,true,$2::jsonb,5)', [neg, JSON.stringify({ 8: { de: '09:00', a: '18:00' } })], /no es válido/);
  await falla('select public.nexus_ia_guarda_horario($1,true,$2::jsonb,5)', [neg, JSON.stringify({ 1: { de: '9', a: '18:00' } })], /09:00/);
  await falla("select public.nexus_ia_guarda_horario($1,true,'{}'::jsonb,5)", [neg], /al menos un día/);
  await falla('select public.nexus_ia_guarda_horario($1,true,$2::jsonb,0)', [neg, JSON.stringify(abierto)], /1 a 60/);
  const r = await rpc('select public.nexus_ia_guarda_horario($1,true,$2::jsonb,5)', [neg, JSON.stringify(abierto)]);
  assert.equal(r.modo, 'en_horario');
});

await t('en horario la IA espera 5 minutos; si nadie contesta entra sólo con la base', async () => {
  const r = await recibe(2);
  assert.equal(r.contestar, false); assert.equal(r.espera, true);
  await como(ana);
  const b = await rpc("select public.nexus_ia_bandeja($1,'todas')", [neg]);
  assert.equal(b.horario.modo, 'en_horario'); assert.equal(b.horario.espera, 5); assert.ok(b.platicas[0].espera_hasta);
  const min = (new Date(b.platicas[0].espera_hasta) - Date.now()) / 60000;
  assert.ok(min > 4 && min <= 5.1, 'espera de 5 minutos: ' + min);
  // Otro mensaje del cliente no alarga la espera.
  const antes = b.platicas[0].espera_hasta; await recibe(3, { texto: '¿Hay de 6x3?' });
  await como(ana); assert.equal((await rpc("select public.nexus_ia_bandeja($1,'todas')", [neg])).platicas[0].espera_hasta, antes);
  // Todavía no vence: no regresa nada.
  await como('servicio'); assert.equal((await rpc('select public.nexus_ia_vencidas(null)')).length, 0);
  await db.exec('reset role'); await db.exec("update nexus_platicas set ia_espera_hasta = now() - interval '1 second'");
  await como('servicio');
  const v = await rpc('select public.nexus_ia_vencidas(null)');
  assert.equal(v.length, 1); assert.equal(v[0].motivo_ia, 'sin_respuesta'); assert.equal(v[0].solo_base, true);
  assert.equal(v[0].texto, '¿Hay de 6x3?', 'contesta al último mensaje');
  assert.equal((await rpc('select public.nexus_ia_vencidas(null)')).length, 0, 'se toma una sola vez');
  // Nadie de la app la puede llamar.
  await como(ana); await falla('select public.nexus_ia_vencidas(null)', [], /permission denied/);
});

await t('si alguien contesta, la IA deja de esperar, la plática queda con esa persona y lleva su nombre', async () => {
  await recibe(4, { texto: 'Hola otra vez' });
  await como(jorge);
  const pl = (await rpc("select public.nexus_ia_bandeja($1,'todas')", [neg])).platicas[0].id;
  await rpc("select public.nexus_ia_mi_nombre($1,'Jorge Ruiz')", [neg]);
  const p = await rpc("select public.nexus_ia_prepara_envio($1,'¡Hola Laura! Ya te atiendo','')", [pl]);
  assert.ok(p.mensaje_id);
  await db.exec('reset role');
  const fila = await uno('select ia_espera_hasta, asignada_a, ia_activa from nexus_platicas where id=$1', [pl]);
  assert.equal(fila.ia_espera_hasta, null); assert.equal(fila.asignada_a, jorge); assert.equal(fila.ia_activa, true, 'con horario la IA no se apaga');
  assert.equal((await uno('select autor_nombre from nexus_mensajes where id=$1', [p.mensaje_id])).autor_nombre, 'Jorge Ruiz');
  // Si después contesta Ana, la plática sigue con Jorge (ya la atendía).
  await como(ana); await rpc("select public.nexus_ia_prepara_envio($1,'Te paso los precios','')", [pl]);
  await db.exec('reset role'); assert.equal((await uno('select asignada_a from nexus_platicas where id=$1', [pl])).asignada_a, jorge);
  // Una respuesta vencida ya no entra si la persona contestó después del cliente.
  await db.exec("update nexus_platicas set ia_espera_hasta = now() - interval '1 second'");
  await como('servicio'); assert.equal((await rpc('select public.nexus_ia_vencidas(null)')).length, 0);
});

await t('cada quien marca si trabaja hoy; si nadie trabaja, la IA contesta de inmediato', async () => {
  await como(jorge);
  await falla('select public.nexus_ia_trabajo_hoy($1,false,$2)', [neg, ana], /Sólo el dueño/);
  await rpc('select public.nexus_ia_trabajo_hoy($1,false,null)', [neg]);
  assert.equal((await rpc("select public.nexus_ia_bandeja($1,'todas')", [neg])).horario.trabajo_hoy, false);
  await como(ana);
  assert.equal((await rpc('select public.nexus_ia_trabajo_hoy($1,false,null)', [neg])).modo, 'nadie_hoy');
  const h = await rpc('select public.nexus_ia_horario($1)', [neg]);
  assert.equal(h.personas.every((x) => x.trabaja_hoy === false), true);
  const r = await recibe(5, { contacto: '5214430000002', nombre: 'Otro Cliente' });
  assert.equal(r.contestar, true); assert.equal(r.motivo_ia, 'nadie_hoy'); assert.equal(r.solo_base, false);
  await como(ana); await rpc('select public.nexus_ia_trabajo_hoy($1,true,$2)', [neg, jorge]);
  assert.equal((await rpc('select public.nexus_ia_horario($1)', [neg])).modo, 'en_horario');
});

await t('fuera de horario la IA contesta y dice por qué; el motivo se ve en la burbuja', async () => {
  await como(ana);
  // Abierto sólo un minuto a medianoche: casi siempre está cerrado.
  const cerrado = Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((d) => [String(d), { de: '00:00', a: '00:01' }]));
  await rpc('select public.nexus_ia_guarda_horario($1,true,$2::jsonb,10)', [neg, JSON.stringify(cerrado)]);
  const r = await recibe(6, { contacto: '5214430000003', nombre: 'Noche' });
  assert.equal(r.contestar, true); assert.equal(r.motivo_ia, 'fuera_horario');
  await como('servicio');
  const s = await rpc("select public.nexus_ia_guarda_salida($1,'base','El stand cuesta $18,000 + IVA.','enviado','wamid.s6','')", [r.platica_id]);
  assert.equal((await rpc("select public.nexus_ia_motivo($1,'fuera_horario')", [s.mensaje_id])).ok, true);
  assert.equal((await rpc("select public.nexus_ia_motivo($1,'cualquier cosa')", [s.mensaje_id])).ok, false);
  await como(ana);
  const hilo = await rpc('select public.nexus_ia_mensajes($1)', [r.platica_id]);
  assert.equal(hilo.mensajes.at(-1).motivo_ia, 'fuera_horario');
  // Apagar el horario quita las esperas.
  await db.exec('reset role'); await db.exec("update nexus_platicas set ia_espera_hasta = now() + interval '3 minutes'");
  await como(ana); await rpc("select public.nexus_ia_guarda_horario($1,false,'{}'::jsonb,5)", [neg]);
  await db.exec('reset role'); assert.equal((await uno('select count(*)::int n from nexus_platicas where ia_espera_hasta is not null')).n, 0);
});

await t('resumen por colaborador y medidor de WhatsApp: sólo el dueño', async () => {
  await como(jorge);
  await falla('select public.nexus_ia_resumen($1,30)', [neg], /Sólo el dueño/);
  await falla('select public.nexus_ia_medidor($1)', [neg], /Sólo el dueño/);
  await db.exec('reset role');
  await db.exec("update nexus_mensajes set estado = 'enviado' where estado = 'pendiente'");
  await como(ana);
  const r = await rpc('select public.nexus_ia_resumen($1,30)', [neg]);
  const j = r.filas.find((f) => f.nombre === 'Jorge Ruiz'); const ia = r.filas.find((f) => f.es_ia);
  assert.equal(j.platicas, 1); assert.equal(j.mensajes, 1); assert.ok(j.respuesta_min >= 0);
  assert.equal(ia.nombre, 'Nuvoor IA'); assert.equal(ia.mensajes, 1);
  assert.equal(r.filas.at(-1).es_ia, true, 'la IA va al final');
  const m = await rpc('select public.nexus_ia_medidor($1)', [neg]);
  assert.equal(m.gratis, 1000); assert.equal(m.numeros.length, 1);
  assert.equal(m.numeros[0].enviadas, 3); assert.equal(m.numeros[0].por_equipo, 2); assert.equal(m.numeros[0].por_ia, 1);
  assert.equal(JSON.stringify(m).includes('@'), false);
});

await t('el SQL 79 está igual en Lab → Base de datos y con su señal', async () => {
  const lab = fs.readFileSync(new URL('../public/lab.html', import.meta.url), 'utf8');
  const tag = lab.match(/<script data-sql79>window\.__MIGRACIONES\.push\(([\s\S]*?)\);<\/script>/);
  assert.ok(tag, 'falta el SQL 79 en lab.html');
  const m = Function('return (' + tag[1] + ')')();
  assert.equal(m.sql, sql79);
  assert.match(lab, /"79-nuvoor-ia-horarios\.sql":\s*"nuvoor_ia_horarios_disponible"/);
});

console.log(`\nSQL 79 Nuvoor IA horarios (${ok} pruebas): OK`);
