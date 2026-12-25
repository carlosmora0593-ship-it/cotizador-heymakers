/* SQL 86 y función: WhatsApp con el mismo número (registro v5, coexistencia). Postgres real en memoria (PGlite).
   Correr:  PGLITE_MODULE=/ruta/a/pglite/dist/index.js node --experimental-strip-types --no-warnings tests/nuvoor-ia-whatsapp-v5.mjs
   Correos y nombres inventados (dominio .invalid). */
import fs from 'node:fs'; import assert from 'node:assert/strict';
const F = await import('../supabase/functions/nuvoor-ia/index.ts');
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
for (const f of ['75-nexus-producto.sql', '76-nuvoor-ia-canales.sql', '77-nuvoor-ia-numeros.sql', '78-nuvoor-ia-equipo.sql', '79-nuvoor-ia-horarios.sql', '81-nuvoor-ia-personalidad.sql', '82-nuvoor-ia-embudo.sql', '83-nuvoor-ia-archivos.sql', '84-nuvoor-ia-pedidos.sql', '85-nuvoor-ia-supervisor.sql']) await db.exec(lee(f));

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





const sql86 = lee('86-nuvoor-ia-whatsapp-v5.sql'); await db.exec(sql86); await db.exec(sql86);
const meta = { display_phone_number: '15550783881', phone_number_id: '100200300400' };

await t('el registro v5 da la cuenta en messaging_account_ids y marca la coexistencia', async () => {
  assert.deepEqual({ ...F.datosRegistro({ messaging_account_ids: ['55', '66'], phone_number_id: '77', coexistencia: true }) }, { cuenta: '55', numero: '77', coexistencia: true });
  assert.deepEqual({ ...F.datosRegistro({ waba_id: '11', phone_number_id: '22' }) }, { cuenta: '11', numero: '22', coexistencia: false });
  assert.equal(F.datosRegistro({ messaging_account_ids: ['x'], phone_number_id: 'y' }).cuenta, '');
});

await t('lo que el negocio contesta desde su celular llega como eco', async () => {
  const ev = F.leeWebhook({ object: 'whatsapp_business_account', entry: [{ changes: [{ field: 'smb_message_echoes', value: { metadata: meta,
    message_echoes: [{ from: '15550783881', to: '5214430000009', id: 'wamid.eco1', timestamp: '1700255121', type: 'text', text: { body: 'Sí, mañana te lo tengo' } }] } }] }] });
  assert.equal(ev.length, 1); assert.equal(ev[0].eco, true); assert.equal(ev[0].contacto, '5214430000009'); assert.equal(ev[0].texto, 'Sí, mañana te lo tengo');
});

await t('el historial se lee por pláticas y se guarda sin hacer contestar a la IA', async () => {
  const ev = F.leeWebhook({ object: 'whatsapp_business_account', entry: [{ changes: [{ field: 'history', value: { metadata: meta, history: [{ metadata: { phase: 0, chunk_order: 1, progress: 55 },
    threads: [{ id: '5214430000008', messages: [
      { from: '5214430000008', id: 'wamid.h1', timestamp: '1739230900', type: 'text', text: { body: '¿Cuánto por 500 volantes?' } },
      { from: '15550783881', id: 'wamid.h2', timestamp: '1739230955', type: 'text', text: { body: 'Te salen en $650' } }] }] }] } }] }] });
  assert.equal(ev.length, 2); assert.equal(ev[0].kind, 'historial'); assert.equal(ev[0].de, 'cliente'); assert.equal(ev[1].de, 'persona');
  await como('servicio');
  const r = await rpc('select public.nexus_ia_importa($1::jsonb)', [JSON.stringify(ev.map(({ kind, ...p }) => p))]);
  assert.equal(r.guardados, 2);
  assert.equal((await rpc('select public.nexus_ia_importa($1::jsonb)', [JSON.stringify(ev.map(({ kind, ...p }) => p))])).guardados, 0);   // no se repite
  await db.exec('reset role');
  const p = await platica('5214430000008');
  assert.equal(p.no_leidos, 0); assert.equal(p.ultimo_cliente, null); assert.equal(p.ultimo_texto, 'Te salen en $650');
  const ms = (await db.query('select de, estado, creado from nexus_mensajes where platica_id = $1 order by creado', [p.id])).rows;
  assert.deepEqual(ms.map((m) => m.de), ['cliente', 'persona']); assert.equal(new Date(ms[0].creado).getUTCFullYear(), 2025);
  assert.equal(Number((await uno('select count(*) as n from nexus_bitacora')).n), 0);   // el supervisor no lo cuenta como acción de la IA
});

await t('sólo la función importa historial', async () => {
  await como(jorge); await falla("select public.nexus_ia_importa('[]'::jsonb)", [], /permission denied/);
  await como('servicio'); await falla(`select public.nexus_ia_importa('{"a":1}'::jsonb)`, [], /no es una lista/);
});

console.log(`\n${ok} pruebas OK`);
