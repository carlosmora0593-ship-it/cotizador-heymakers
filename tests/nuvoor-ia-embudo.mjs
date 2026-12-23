/* SQL 82: embudo con dinero y ficha del cliente. Postgres real en memoria (PGlite).
   Correr:  PGLITE_MODULE=/ruta/a/pglite/dist/index.js node tests/nuvoor-ia-embudo.mjs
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
for (const f of ['75-nexus-producto.sql', '76-nuvoor-ia-canales.sql', '77-nuvoor-ia-numeros.sql', '78-nuvoor-ia-equipo.sql', '79-nuvoor-ia-horarios.sql', '81-nuvoor-ia-personalidad.sql']) await db.exec(lee(f));

const uno = async (q, p) => (await db.query(q, p)).rows[0];
const como = async (id) => { await db.exec('reset role'); await db.exec('reset request.jwt.claim.sub');
  if (id === 'servicio') await db.exec('set role service_role');
  else if (id) { await db.exec(`set request.jwt.claim.sub='${id}'`); await db.exec('set role authenticated'); } };
const falla = async (q, p, re) => { await assert.rejects(db.query(q, p), re); };
const rpc = async (q, p) => Object.values(await uno(q, p))[0];
let ok = 0; const t = async (n, f) => { await f(); ok++; console.log('OK   ', n); };

const id = async (email) => (await uno('insert into auth.users(email) values($1) returning id', [email])).id;
const carlos = await id('dueno@nuvoor.invalid'), ana = await id('ana@expos.invalid'), jorge = await id('jorge@expos.invalid');
await db.query("insert into staff values($1,'dueno')", [carlos]);
await como(carlos); await rpc("select public.nexus_lab_acceso_agrega('ana@expos.invalid','')");
await como(ana);
const neg = (await rpc("select public.nexus_crea_negocio('Expos Lumen','expos','Ana')")).id;
await rpc("select public.nexus_ia_invita($1,'jorge@expos.invalid','Jorge','equipo')", [neg]);
await db.exec('reset role');
await uno("insert into nexus_canales(negocio_id, red, cuenta, nombre, estado) values($1,'whatsapp','100200300400','Número de prueba','activo') returning id", [neg]);
const msg = (n, contacto, texto) => JSON.stringify({ tipo: 'whatsapp', canal: '100200300400', contacto, nombre: 'Cliente Prueba',
  telefono: '+' + contacto, id_meta: 'wamid.p' + n, clase: 'texto', texto, media: {}, eco: false });
const recibe = async (n, contacto, texto = 'Hola?') => { await como('servicio'); return rpc('select public.nexus_ia_recibe($1::jsonb)', [msg(n, contacto, texto)]); };
const platica = async (contacto) => { await db.exec('reset role'); return uno('select * from nexus_platicas where contacto = $1', [contacto]); };


await recibe(1, '5214430000001', '¿Cuánto cuestan 1000 volantes?'); await recibe(2, '5214430000002', 'Hola'); await recibe(3, '5214430000003', 'Busco lonas');
await db.exec('reset role');
const plId = async (c) => (await platica(c)).id;
await db.query("update nexus_platicas set etiqueta = 'cliente' where contacto = '5214430000003'");
const sql82 = lee('82-nuvoor-ia-embudo.sql'); await db.exec(sql82); await db.exec(sql82);
const cotiza = async (c, folio, total) => { await db.exec('reset role');
  await db.query("insert into nexus_cotizaciones(negocio_id, platica_id, folio, partidas, subtotal, iva, total) values($1,$2,$3,'[]',$4,0,$4)", [neg, await plId(c), folio, total]); };

await t('al correr el 82 lo que ya era cliente queda en Ganado y lo demás en Nuevo', async () => {
  assert.equal((await platica('5214430000003')).etapa, 'ganado');
  assert.equal((await platica('5214430000001')).etapa, 'nuevo');
});

await t('al mandar una cotización la plática pasa sola a Cotizado y la columna suma el dinero', async () => {
  await cotiza('5214430000001', 'COT-0001', 1200); await cotiza('5214430000001', 'COT-0002', 1800);
  assert.equal((await platica('5214430000001')).etapa, 'cotizado');
  await como(jorge);
  const e = await rpc("select public.nexus_ia_embudo($1,'todas')", [neg]);
  const col = (k) => e.columnas.find((c) => c.etapa === k);
  assert.deepEqual(e.columnas.map((c) => c.etapa), ['nuevo', 'cotizado', 'negociacion', 'ganado', 'perdido']);
  assert.equal(col('cotizado').cuenta, 1); assert.equal(Number(col('cotizado').total), 1800);   // la última cotización, no la suma
  assert.equal(col('cotizado').platicas[0].folio, 'COT-0002');
  assert.equal(Number(e.resumen.abierto), 1800); assert.equal(Number(e.resumen.cotizaciones_mes), 2); assert.equal(Number(e.resumen.cotizado_mes), 3000);
  assert.equal(e.etapas.negociacion, 'Negociación');
});

await t('cualquiera del equipo mueve la tarjeta; una etapa inventada no entra', async () => {
  await como(jorge);
  await rpc("select public.nexus_ia_mueve_etapa($1,'negociacion')", [await plId('5214430000001')]);
  await falla("select public.nexus_ia_mueve_etapa($1,'casi')", [await plId('5214430000001')], /no existe/);
  await rpc("select public.nexus_ia_mueve_etapa($1,'ganado')", [await plId('5214430000002')]);
  const p = await platica('5214430000002'); assert.equal(p.etapa, 'ganado'); assert.equal(p.etiqueta, 'cliente'); assert.ok(p.etapa_cambio);
  await como(jorge); const e = await rpc("select public.nexus_ia_embudo($1,'todas')", [neg]);
  assert.equal(Number(e.resumen.ganados_mes), 1);
});

await t('la ficha guarda correo, empresa, notas y un valor que manda sobre la cotización', async () => {
  await como(jorge); const id = await plId('5214430000001');
  await falla("select public.nexus_ia_guarda_ficha($1,'Laura','no-es-correo','','',null)", [id], /correo válido/);
  await falla("select public.nexus_ia_guarda_ficha($1,'Laura','','','',-5)", [id], /valor/);
  await rpc("select public.nexus_ia_guarda_ficha($1,'Laura Prueba','Laura@Example.com','Papelería Sol','Quiere factura',5000)", [id]);
  const f = await rpc('select public.nexus_ia_ficha($1)', [id]);
  assert.equal(f.correo, 'laura@example.com'); assert.equal(f.empresa, 'Papelería Sol'); assert.equal(Number(f.valor), 5000);
  assert.equal(f.cotizaciones.length, 2); assert.equal(Number(f.cotizado), 3000); assert.equal(f.etapa, 'negociacion');
  const e = await rpc("select public.nexus_ia_embudo($1,'todas')", [neg]);
  assert.equal(Number(e.columnas.find((c) => c.etapa === 'negociacion').total), 5000);
});

await t('sólo el dueño renombra etapas, con nombres cortos', async () => {
  await como(jorge); await falla(`select public.nexus_ia_guarda_etapas($1,'{"nuevo":"Prospecto"}'::jsonb)`, [neg], /Sólo el dueño/);
  await como(ana);
  await falla(`select public.nexus_ia_guarda_etapas($1,'{"otro":"X"}'::jsonb)`, [neg], /no existe/);
  await falla(`select public.nexus_ia_guarda_etapas($1,'{"nuevo":""}'::jsonb)`, [neg], /1 a 24/);
  const r = await rpc(`select public.nexus_ia_guarda_etapas($1,'{"nuevo":"Prospecto","negociacion":"En pláticas"}'::jsonb)`, [neg]);
  assert.equal(r.etapas.nuevo, 'Prospecto'); assert.equal(r.etapas.ganado, 'Ganado');
});

await t('quien no está en el negocio no ve el embudo ni la ficha', async () => {
  await db.exec('reset role'); const intruso = await id('intruso@otro.invalid'); const pl = await plId('5214430000001');
  await como(intruso);
  await falla("select public.nexus_ia_embudo($1,'todas')", [neg], /No tienes acceso/);
  await falla('select public.nexus_ia_ficha($1)', [pl], /No tienes acceso/);
  await falla("select public.nexus_ia_mueve_etapa($1,'perdido')", [pl], /No tienes acceso/);
});

console.log(`\n${ok} pruebas OK`);
