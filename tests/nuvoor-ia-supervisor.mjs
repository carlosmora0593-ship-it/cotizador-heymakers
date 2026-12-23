/* SQL 85: supervisor. Postgres real en memoria (PGlite).
   Correr:  PGLITE_MODULE=/ruta/a/pglite/dist/index.js node tests/nuvoor-ia-supervisor.mjs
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
for (const f of ['75-nexus-producto.sql', '76-nuvoor-ia-canales.sql', '77-nuvoor-ia-numeros.sql', '78-nuvoor-ia-equipo.sql', '79-nuvoor-ia-horarios.sql', '81-nuvoor-ia-personalidad.sql', '82-nuvoor-ia-embudo.sql', '83-nuvoor-ia-archivos.sql', '84-nuvoor-ia-pedidos.sql']) await db.exec(lee(f));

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




const sql85 = lee('85-nuvoor-ia-supervisor.sql'); await db.exec(sql85); await db.exec(sql85);
await recibe(1, '5214430000001', '¿Cuánto cuesta el stand?'); await recibe(2, '5214430000002', '¿Tienen estacionamiento?'); await recibe(3, '5214430000003', '¿Hay descuento?');
await db.exec('reset role');
const pl = async (c) => (await platica(c)).id;
const sale = async (c, de, texto, estado = 'enviado', media = {}, necesita = false, motivo = '') => { await como('servicio');
  await rpc("select public.nexus_ia_guarda_salida($1,$2,$3,$4,'','',$5::jsonb,'texto',$6,$7)", [await (async () => { await db.exec('reset role'); const x = await pl(c); await como('servicio'); return x; })(), de, texto, estado, JSON.stringify(media), necesita, motivo]); };

await t('lo que sale, lo que detiene el revisor, lo que pasa a persona y lo que falla queda en la bitácora', async () => {
  await sale('5214430000001', 'ia', 'El stand de 3x3 cuesta $18,000 + IVA.');
  await sale('5214430000001', 'ia', 'Cotización COT-0001', 'enviado', { cotizacion: 'c1', folio: 'COT-0001' });
  await sale('5214430000002', 'ia', '', 'retenido', {}, true, 'No está en tu base y la IA todavía no está conectada');
  await sale('5214430000003', 'ia', 'Te hago 20% de descuento', 'retenido', { propuesta: true }, true, 'La IA dio un precio que no está en tu base ($14,400)');
  await sale('5214430000001', 'filtro', 'Hola', 'fallo');
  await como(ana);
  const s = await rpc('select public.nexus_ia_supervisor($1,1)', [neg]); if (process.env.VER) console.log(JSON.stringify(s.cuentas), JSON.stringify(s.eventos.map(e=>[e.tipo,e.detalle])));
  assert.equal(s.cuentas.salio, 2); assert.equal(s.cuentas.cotizo, 1); assert.equal(s.cuentas.detenida, 1); assert.equal(s.cuentas.falla, 2);
  assert.equal(s.cuentas.platicas, 3);
  assert.equal(s.eventos[0].tipo, 'falla'); assert.ok(s.eventos.some((e) => e.tipo === 'detenida' && /precio/.test(e.detalle)));
  assert.equal(s.sin_base.length, 1); assert.equal(s.sin_base[0].pregunta, '¿Tienen estacionamiento?');
});

await t('una persona que toma la plática no suma eventos; sólo el dueño ve el supervisor', async () => {
  await como(ana); await rpc('select public.nexus_ia_toma($1,true)', [await (async () => { await db.exec('reset role'); const x = await pl('5214430000003'); await como(ana); return x; })()]);
  const s = await rpc('select public.nexus_ia_supervisor($1,7)', [neg]); assert.equal(s.cuentas.total, 5); assert.equal(s.dias, 7);
  await como(jorge); await falla('select public.nexus_ia_supervisor($1,1)', [neg], /Sólo el dueño/);
  await falla('select * from nexus_bitacora', [], /permission denied/);
});

console.log(`\n${ok} pruebas OK`);
