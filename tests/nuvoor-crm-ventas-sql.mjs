/* SQL 95: Nuvoor CRM · anuncios, mensajes programados y reparto automático. Postgres real en memoria (PGlite).
   Correr:  PGLITE_MODULE=/ruta/a/pglite/dist/index.js node tests/nuvoor-crm-ventas-sql.mjs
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
for (const f of ['75-nexus-producto.sql', '76-nuvoor-ia-canales.sql', '77-nuvoor-ia-numeros.sql', '78-nuvoor-ia-equipo.sql', '79-nuvoor-ia-horarios.sql',
  '81-nuvoor-ia-personalidad.sql', '82-nuvoor-ia-embudo.sql', '84-nuvoor-ia-pedidos.sql']) await db.exec(lee(f));
const sql95 = lee('95-nuvoor-crm-ventas.sql');
await db.exec(sql95); await db.exec(sql95);   // se puede correr dos veces

const uno = async (q, p) => (await db.query(q, p)).rows[0];
const como = async (id) => { await db.exec('reset role'); await db.exec('reset request.jwt.claim.sub');
  if (id === 'servicio') await db.exec('set role service_role');
  else if (id) { await db.exec(`set request.jwt.claim.sub='${id}'`); await db.exec('set role authenticated'); } };
const falla = async (q, p, re) => { await assert.rejects(db.query(q, p), re); };
const rpc = async (q, p) => Object.values(await uno(q, p))[0];
let ok = 0; const t = async (n, f) => { await f(); ok++; console.log('OK   ', n); };

const id = async (email) => (await uno('insert into auth.users(email) values($1) returning id', [email])).id;
const carlos = await id('dueno@nuvoor.invalid'), ana = await id('ana@expos.invalid'), jorge = await id('jorge@expos.invalid'),
      luis = await id('luis@expos.invalid'), intruso = await id('intruso@otro.invalid');
await db.query("insert into staff values($1,'dueno')", [carlos]);
await como(carlos); await rpc("select public.nexus_lab_acceso_agrega('ana@expos.invalid','')");
await como(ana);
const neg = (await rpc("select public.nexus_crea_negocio('Expos Lumen','expos','Ana')")).id;
await rpc("select public.nexus_ia_invita($1,'jorge@expos.invalid','Jorge','equipo')", [neg]);
await rpc("select public.nexus_ia_invita($1,'luis@expos.invalid','Luis','equipo')", [neg]);
await db.exec('reset role');
await uno("insert into nexus_canales(negocio_id, red, cuenta, nombre, estado) values($1,'whatsapp','100200300400','Número de prueba','activo') returning id", [neg]);
await uno("insert into nexus_canales(negocio_id, red, cuenta, nombre, estado) values($1,'messenger','900800700','Página','activo') returning id", [neg]);
let n = 0;
const recibe = async (contacto, texto = 'Hola', tipo = 'whatsapp', telefono) => { await como('servicio');
  const canal = tipo === 'whatsapp' ? '100200300400' : '900800700';
  return rpc('select public.nexus_ia_recibe($1::jsonb)', [JSON.stringify({ tipo, canal, contacto, nombre: 'Cliente ' + contacto,
    telefono: telefono ?? (tipo === 'whatsapp' ? '+' + contacto : ''), id_meta: 'wamid.x' + (++n), clase: 'texto', texto, media: {}, eco: false })]); };
const platica = async (contacto) => { await db.exec('reset role'); return uno('select * from nexus_platicas where contacto = $1', [contacto]); };

await t('el anuncio se guarda sólo una vez y el ranking cuenta prospectos, ventas y lo vendido', async () => {
  await recibe('5214430000001'); await recibe('5214430000002'); await recibe('5214430000003'); await recibe('5214430000004');
  await como('servicio');
  const g = (c, a) => rpc("select public.nexus_ia_guarda_anuncio('whatsapp','100200300400',$1,$2::jsonb)", [c, JSON.stringify(a)]);
  assert.equal((await g('5214430000001', { id: '120201', titulo: 'Stands para expo', red: 'facebook' })).ok, true);
  assert.equal((await g('5214430000001', { id: '999999', titulo: 'Otro', red: 'instagram' })).ok, false);   // ya tenía anuncio
  await g('5214430000002', { id: '120201', titulo: 'Stands para expo', red: 'facebook' });
  await g('5214430000003', { id: '330303', titulo: 'Reel de mamparas', red: 'instagram' });
  assert.equal((await g('5214430000004', { id: 'mal id con espacios' })).ok, false);
  // Una venta: la 2 ganó con valor; la 3 tiene una cotización pagada.
  await db.exec('reset role');
  await db.query("update nexus_platicas set etapa = 'ganado', valor = 15000 where contacto = '5214430000002'");
  const p3 = (await platica('5214430000003')).id;
  await db.query("insert into nexus_cotizaciones(negocio_id, platica_id, folio, partidas, subtotal, iva, total, pagada_el) values($1,$2,'COT-1','[]',100,16,8000,now())", [neg, p3]);
  await como(ana);
  const r = await rpc("select public.nexus_ia_anuncios($1, null, 'todas')", [neg]);
  const fb = r.filas.find((f) => f.anuncio === '120201'), ig = r.filas.find((f) => f.anuncio === '330303'), sin = r.filas.find((f) => f.anuncio === null);
  assert.deepEqual([fb.prospectos, fb.ventas, Number(fb.vendido), fb.red, fb.titulo], [2, 1, 15000, 'facebook', 'Stands para expo']);
  assert.deepEqual([ig.prospectos, ig.ventas, Number(ig.vendido)], [1, 1, 8000]);
  assert.equal(sin.prospectos, 1);
  const soloIg = await rpc("select public.nexus_ia_anuncios($1, null, 'instagram')", [neg]);
  assert.equal(soloIg.filas.length, 1);
  await como(intruso);
  await falla("select public.nexus_ia_anuncios($1, null, 'todas')", [neg], /No estás en ese negocio/);
  await falla("select public.nexus_ia_guarda_anuncio('whatsapp','100200300400','5214430000004','{}'::jsonb)", [], /permission denied/);
});

await t('el mensaje programado sale una sola vez, a su hora, y no sale si lo cancelaron', async () => {
  const p1 = (await platica('5214430000001')).id;
  await como(ana);
  const a = await rpc("select public.nexus_ia_programa($1,'Hola, te escribo como quedamos', now() + interval '2 hours')", [p1]);
  const b = await rpc("select public.nexus_ia_programa($1,'Este lo voy a cancelar', now() + interval '3 hours')", [p1]);
  await como('servicio');
  assert.equal((await rpc('select public.nexus_ia_programados_toma(null)')).length, 0);   // todavía no toca
  await como(ana);
  assert.equal((await rpc('select public.nexus_ia_programado_cancela($1)', [b.id])).ok, true);
  await falla('select public.nexus_ia_programado_cancela($1)', [b.id], /ya salió o ya no estaba programado/);
  // Llega la hora de los dos.
  await db.exec('reset role');
  await db.query("update nexus_programados set cuando = now() - interval '1 minute'");
  await como('servicio');
  const lote = await rpc('select public.nexus_ia_programados_toma(null)');
  assert.equal(lote.length, 1); assert.equal(lote[0].programado, a.id); assert.equal(lote[0].texto, 'Hola, te escribo como quedamos');
  assert.equal((await rpc('select public.nexus_ia_programados_toma(null)')).length, 0);   // no sale dos veces
  await rpc("select public.nexus_ia_programado_listo($1,'')", [a.id]);
  await rpc("select public.nexus_ia_programado_listo($1,'otra vez')", [a.id]);           // ya no cambia
  await db.exec('reset role');
  const est = (await db.query('select id, estado from nexus_programados order by creado')).rows;
  assert.deepEqual(est.map((x) => x.estado), ['enviado', 'cancelado']);
  assert.equal((await uno("select count(*)::int c from nexus_mensajes where platica_id = $1 and de = 'persona'", [p1])).c, 1);
});

await t('no se programa ni se manda texto libre pasadas las 24 horas del último mensaje del cliente', async () => {
  const p2 = (await platica('5214430000002')).id;
  await como(ana);
  await falla("select public.nexus_ia_programa($1,'Hola', now() + interval '25 hours')", [p2], /24 horas/);
  await falla("select public.nexus_ia_programa($1,'Hola', now() - interval '1 hour')", [p2], /todavía no pase/);
  await falla("select public.nexus_ia_programa($1,'   ', now() + interval '1 hour')", [p2], /Escribe el mensaje/);
  const x = await rpc("select public.nexus_ia_programa($1,'Sale dentro de la ventana', now() + interval '23 hours')", [p2]);
  // Pasa el tiempo y el cliente no volvió a escribir: al tocar la hora ya no hay ventana.
  await db.exec('reset role');
  await db.query("update nexus_platicas set ultimo_cliente = now() - interval '25 hours' where id = $1", [p2]);
  await db.query("update nexus_programados set cuando = now() - interval '1 minute' where id = $1", [x.id]);
  await como('servicio');
  assert.equal((await rpc('select public.nexus_ia_programados_toma(null)')).length, 0);
  await db.exec('reset role');
  assert.equal((await uno('select estado from nexus_programados where id = $1', [x.id])).estado, 'vencido');
  await como(intruso);
  await falla("select public.nexus_ia_programa($1,'Hola', now() + interval '1 hour')", [p2], /No tienes acceso/);
  await falla('select public.nexus_ia_programados_toma(null)', [], /permission denied/);
  await falla('select * from public.nexus_programados', [], /permission denied/);
});

await t('reparto por turnos sólo entre quien trabaja hoy y recibe chats; el mismo cliente vuelve con quien lo atendía', async () => {
  await como(jorge);
  await falla("select public.nexus_ia_guarda_reparto($1, true, 'turnos')", [neg], /Sólo el dueño/);
  await como(ana);
  await rpc("select public.nexus_ia_guarda_reparto($1, true, 'turnos')", [neg]);
  await rpc('select public.nexus_ia_recibe_chats($1,$2,false)', [neg, luis]);            // Luis no recibe chats
  await recibe('5214430000011'); await recibe('5214430000012'); await recibe('5214430000013');
  const a1 = (await platica('5214430000011')).asignada_a, a2 = (await platica('5214430000012')).asignada_a, a3 = (await platica('5214430000013')).asignada_a;
  assert.deepEqual([a1, a2, a3], [ana, jorge, ana]);
  // Jorge no trabaja hoy: todo va con Ana.
  await como(jorge); await rpc('select public.nexus_ia_trabajo_hoy($1,false)', [neg]);
  await recibe('5214430000014');
  assert.equal((await platica('5214430000014')).asignada_a, ana);
  await como(jorge); await rpc('select public.nexus_ia_trabajo_hoy($1,true)', [neg]);
  // El cliente de la 12 escribe por Messenger con el mismo teléfono: vuelve con Jorge.
  await recibe('7700001', 'Hola de nuevo', 'messenger', '+5214430000012');
  assert.equal((await platica('7700001')).asignada_a, jorge);
  const r = await (async () => { await como(ana); return rpc('select public.nexus_ia_reparto($1)', [neg]); })();
  assert.equal(r.auto, true); assert.equal(r.personas.find((p) => p.usuario === luis).recibe, false);
});

await t('al que tiene menos; fuera de horario espera y se reparte al abrir', async () => {
  await como(ana);
  await rpc("select public.nexus_ia_guarda_reparto($1, true, 'menos')", [neg]);
  await recibe('5214430000021');
  assert.equal((await platica('5214430000021')).asignada_a, jorge);   // Jorge tiene menos abiertas
  // Horario cerrado todo el día: la plática espera.
  await db.exec('reset role');
  await db.query(`update nexus_negocios set horario_activo = true, horario = '{"1":{"de":"00:00","a":"00:01"},"2":{"de":"00:00","a":"00:01"},"3":{"de":"00:00","a":"00:01"},"4":{"de":"00:00","a":"00:01"},"5":{"de":"00:00","a":"00:01"},"6":{"de":"00:00","a":"00:01"},"7":{"de":"00:00","a":"00:01"}}' where id = $1`, [neg]);
  await recibe('5214430000022');
  let p = await platica('5214430000022'); assert.equal(p.asignada_a, null); assert.equal(p.reparto_pendiente, true);
  await como('servicio'); assert.equal(await rpc('select public.nexus_ia_reparte_pendientes(null)'), 0);
  await db.exec('reset role');
  await db.query("update nexus_negocios set horario_activo = false where id = $1", [neg]);
  await como('servicio'); assert.equal(await rpc('select public.nexus_ia_reparte_pendientes(null)'), 1);
  p = await platica('5214430000022'); assert.notEqual(p.asignada_a, null); assert.equal(p.reparto_pendiente, false);
  // Apagado: ya no se reparte.
  await como(ana); await rpc("select public.nexus_ia_guarda_reparto($1, false, 'menos')", [neg]);
  await recibe('5214430000023');
  assert.equal((await platica('5214430000023')).asignada_a, null);
});

console.log(`SQL 95 Nuvoor CRM ventas (${ok} pruebas): OK`);
