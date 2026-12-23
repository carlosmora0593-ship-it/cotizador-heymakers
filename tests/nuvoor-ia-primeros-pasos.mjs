/* SQL 87: primeros pasos. Postgres real en memoria (PGlite).
   Correr:  PGLITE_MODULE=/ruta/a/pglite/dist/index.js node tests/nuvoor-ia-primeros-pasos.mjs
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
for (const f of ['75-nexus-producto.sql', '76-nuvoor-ia-canales.sql', '77-nuvoor-ia-numeros.sql', '78-nuvoor-ia-equipo.sql', '79-nuvoor-ia-horarios.sql', '81-nuvoor-ia-personalidad.sql', '82-nuvoor-ia-embudo.sql', '83-nuvoor-ia-archivos.sql', '84-nuvoor-ia-pedidos.sql', '85-nuvoor-ia-supervisor.sql', '86-nuvoor-ia-whatsapp-v5.sql']) await db.exec(lee(f));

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






const sql87 = lee('87-nuvoor-ia-primeros-pasos.sql'); await db.exec(sql87); await db.exec(sql87);

await t('los primeros pasos dicen qué falta y se llenan con lo que hace el dueño', async () => {
  await como(ana);
  let p = await rpc('select public.nexus_ia_primeros_pasos($1)', [neg]);
  assert.equal(p.canal, true); assert.equal(p.equipo, true); assert.equal(p.base, false); assert.equal(p.personalidad, false); assert.equal(p.cobro, false);
  for (const [t2, pr] of [['Stand 3x3', 18000], ['Gafete', 250], ['¿Hay estacionamiento?', null]]) await rpc('select public.nexus_guarda_pieza($1,null,$2,$3,$4,$5,$6)', [neg, pr == null ? 'respuesta' : 'producto', t2, 'detalle', pr, '']);
  await rpc(`select public.nexus_ia_guarda_personalidad($1,'{"estilo":"formal"}'::jsonb)`, [neg]);
  await rpc("select public.nexus_ia_guarda_cobro($1,'https://pago.example.com/x','')", [neg]);
  p = await rpc('select public.nexus_ia_primeros_pasos($1)', [neg]);
  assert.equal(p.base, true); assert.equal(p.precios, true); assert.equal(p.personalidad, true); assert.equal(p.cobro, true); assert.equal(p.horario, false);
  await como(jorge); await falla('select public.nexus_ia_primeros_pasos($1)', [neg], /Sólo el dueño/);
});

console.log(`\n${ok} pruebas OK`);
