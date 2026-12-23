/* SQL 84: forma de pago, pedidos, saldo y factura. Postgres real en memoria (PGlite).
   Correr:  PGLITE_MODULE=/ruta/a/pglite/dist/index.js node tests/nuvoor-ia-pedidos.mjs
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
for (const f of ['75-nexus-producto.sql', '76-nuvoor-ia-canales.sql', '77-nuvoor-ia-numeros.sql', '78-nuvoor-ia-equipo.sql', '79-nuvoor-ia-horarios.sql', '81-nuvoor-ia-personalidad.sql', '82-nuvoor-ia-embudo.sql', '83-nuvoor-ia-archivos.sql']) await db.exec(lee(f));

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



const sql84 = lee('84-nuvoor-ia-pedidos.sql'); await db.exec(sql84); await db.exec(sql84);
await recibe(1, '5214430000001', '¿Me cotizas 1000 volantes?'); await db.exec('reset role');
const pl = (await platica('5214430000001')).id;
const cot = (await uno("insert into nexus_cotizaciones(negocio_id, platica_id, folio, cliente, partidas, subtotal, iva, total) values($1,$2,'COT-0001','Cliente Prueba','[{\"titulo\":\"Volantes\",\"cantidad\":1000}]',1000,160,1160) returning id", [neg, pl])).id;
const cot2 = (await uno("insert into nexus_cotizaciones(negocio_id, platica_id, folio, partidas, subtotal, iva, total) values($1,$2,'COT-0002','[]',500,80,580) returning id", [neg, pl])).id;

await t('sólo el dueño guarda la forma de pago y la liga es https', async () => {
  await como(jorge); await falla("select public.nexus_ia_guarda_cobro($1,'https://pago.example.com/x','')", [neg], /Sólo el dueño/);
  await como(ana);
  await falla("select public.nexus_ia_guarda_cobro($1,'http://pago.example.com/x','')", [neg], /https/);
  await falla("select public.nexus_ia_guarda_cobro($1,'javascript:alert(1)','')", [neg], /https/);
  await rpc("select public.nexus_ia_guarda_cobro($1,'https://pago.example.com/expos','Transferencia a nombre de Expos Lumen')", [neg]);
  await como(jorge); const c = await rpc('select public.nexus_ia_cobro($1)', [neg]);
  assert.equal(c.liga, 'https://pago.example.com/expos');
});

await t('un anticipo crea el pedido OP-0001 con saldo y el cliente pasa a Ganado', async () => {
  await como(jorge);
  await falla('select public.nexus_ia_marca_pagada($1,0)', [cot], /cuánto pagó/);
  await falla('select public.nexus_ia_marca_pagada($1,5000)', [cot], /mayor que la cotización/);
  const r = await rpc('select public.nexus_ia_marca_pagada($1,580)', [cot]);
  assert.equal(r.folio, 'OP-0001'); assert.equal(Number(r.saldo), 580); assert.equal(r.nuevo, true);
  const p = await platica('5214430000001'); assert.equal(p.etapa, 'ganado');
  // Otro pago a la misma cotización no crea otro pedido.
  await como(jorge); const r2 = await rpc('select public.nexus_ia_marca_pagada($1,580)', [cot]);
  assert.equal(r2.folio, 'OP-0001'); assert.equal(Number(r2.saldo), 0); assert.equal(r2.nuevo, false);
  await falla('select public.nexus_ia_marca_pagada($1,1)', [cot], /se pasa del total/);
  const r3 = await rpc('select public.nexus_ia_marca_pagada($1,580)', [cot2]); assert.equal(r3.folio, 'OP-0002');
});

await t('el tablero de pedidos lleva saldo, factura y estado', async () => {
  await como(jorge);
  let b = await rpc('select public.nexus_ia_pedidos($1)', [neg]);
  assert.equal(b.pedidos.length, 2); assert.equal(Number(b.resumen.saldo), 0); assert.equal(Number(b.resumen.en_taller), 2);
  const op1 = b.pedidos.find((x) => x.folio === 'OP-0001');
  assert.equal(op1.cotizacion, 'COT-0001'); assert.equal(op1.red, 'whatsapp');
  await rpc('select public.nexus_ia_pedido_cambia($1,$2,$3,$4,$5)', [op1.id, 'en_produccion', true, null, null]);
  await falla('select public.nexus_ia_pedido_cambia($1,$2,null,null,null)', [op1.id, 'volando'], /no existe/);
  b = await rpc('select public.nexus_ia_pedidos($1)', [neg]);
  assert.equal(Number(b.resumen.por_facturar), 1); assert.equal(b.pedidos.find((x) => x.folio === 'OP-0001').estado, 'en_produccion');
  await rpc('select public.nexus_ia_pedido_cambia($1,null,null,true,null)', [op1.id]);
  b = await rpc('select public.nexus_ia_pedidos($1)', [neg]); assert.equal(Number(b.resumen.por_facturar), 0);
  // Facturada sin pedir factura no queda marcada.
  const op2 = b.pedidos.find((x) => x.folio === 'OP-0002');
  await rpc('select public.nexus_ia_pedido_cambia($1,null,null,true,null)', [op2.id]);
  b = await rpc('select public.nexus_ia_pedidos($1)', [neg]); assert.equal(b.pedidos.find((x) => x.folio === 'OP-0002').facturada, false);
});

await t('nadie de fuera ve ni cambia pedidos, y la tabla no se lee directo', async () => {
  await db.exec('reset role'); const intruso = await id('intruso@otro.invalid');
  const op = (await uno("select id from nexus_pedidos where folio = 'OP-0001'")).id;
  await como(intruso);
  await falla('select public.nexus_ia_pedidos($1)', [neg], /No tienes acceso/);
  await falla("select public.nexus_ia_pedido_cambia($1,'entregado',null,null,null)", [op], /No tienes acceso/);
  await falla('select public.nexus_ia_marca_pagada($1,10)', [cot2], /No tienes acceso/);
  await como(jorge); await falla('select * from nexus_pedidos', [], /permission denied/);
});

console.log(`\n${ok} pruebas OK`);
