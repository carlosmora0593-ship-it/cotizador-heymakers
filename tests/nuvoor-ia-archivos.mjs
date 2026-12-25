/* SQL 83 y función: archivos por plática y mockup con logo. Postgres real en memoria (PGlite).
   Correr:  PGLITE_MODULE=/ruta/a/pglite/dist/index.js node --experimental-strip-types --no-warnings tests/nuvoor-ia-archivos.mjs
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
for (const f of ['75-nexus-producto.sql', '76-nuvoor-ia-canales.sql', '77-nuvoor-ia-numeros.sql', '78-nuvoor-ia-equipo.sql', '79-nuvoor-ia-horarios.sql', '81-nuvoor-ia-personalidad.sql', '82-nuvoor-ia-embudo.sql']) await db.exec(lee(f));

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



const sql83 = lee('83-nuvoor-ia-archivos.sql'); await db.exec(sql83); await db.exec(sql83);
const foto = JSON.stringify({ tipo: 'whatsapp', canal: '100200300400', contacto: '5214430000001', nombre: 'Laura', telefono: '+5214430000001',
  id_meta: 'wamid.f1', clase: 'imagen', texto: 'mi logo', media: { id: '987654321', mime: 'image/png' }, eco: false });
await como('servicio'); await rpc('select public.nexus_ia_recibe($1::jsonb)', [foto]);
await recibe(2, '5214430000001', 'gracias');
await db.exec('reset role');
const pl = (await platica('5214430000001')).id;
const msgFoto = (await uno("select id from nexus_mensajes where id_meta = 'wamid.f1'")).id;
const msgTexto = (await uno("select id from nexus_mensajes where id_meta = 'wamid.p2'")).id;

await t('la plática lista sus archivos y el equipo puede pedir uno', async () => {
  await como(jorge);
  const a = await rpc('select public.nexus_ia_archivos($1)', [pl]);
  assert.equal(a.archivos.length, 1); assert.equal(a.archivos[0].clase, 'imagen'); assert.equal(a.archivos[0].guardado, false);
  const d = await rpc('select public.nexus_ia_archivo_de($1)', [msgFoto]);
  assert.equal(d.red, 'whatsapp'); assert.equal(d.media.id, '987654321'); assert.equal(d.negocio_id, neg);
  await falla('select public.nexus_ia_archivo_de($1)', [msgTexto], /no tiene archivo/);
});

await t('sólo la función guarda la ruta, y sólo con una ruta de la carpeta del negocio', async () => {
  await como(jorge); await falla("select public.nexus_ia_guarda_ruta($1,'x','image/png')", [msgFoto], /permission denied/);
  await como('servicio');
  await falla("select public.nexus_ia_guarda_ruta($1,'../otro/archivo.png','image/png')", [msgFoto], /Ruta no válida/);
  await rpc("select public.nexus_ia_guarda_ruta($1,$2,'image/png')", [msgFoto, neg + '/archivos/' + msgFoto + '.png']);
  await como(jorge);
  const a = await rpc('select public.nexus_ia_archivos($1)', [pl]); assert.equal(a.archivos[0].guardado, true);
});

await t('quien no está en el negocio no ve los archivos', async () => {
  await db.exec('reset role'); const intruso = await id('intruso@otro.invalid');
  await como(intruso);
  await falla('select public.nexus_ia_archivos($1)', [pl], /No tienes acceso/);
  await falla('select public.nexus_ia_archivo_de($1)', [msgFoto], /No tienes acceso/);
});

await t('la función sólo baja archivos de Meta y reconoce el tipo', async () => {
  assert.ok(F.ligaDeMeta('https://lookaside.fbsbx.com/whatsapp_business/attachments/?mid=1'));
  assert.ok(F.ligaDeMeta('https://scontent.xx.fbcdn.net/v/t1/abc.jpg'));
  assert.ok(!F.ligaDeMeta('http://scontent.xx.fbcdn.net/a.jpg'));
  assert.ok(!F.ligaDeMeta('https://fbcdn.net.ejemplo.invalid/a.jpg'));
  assert.ok(!F.ligaDeMeta('https://169.254.169.254/latest'));
  assert.equal(F.extDe('image/jpeg'), 'jpg'); assert.equal(F.extDe('application/pdf; charset=x'), 'pdf'); assert.equal(F.extDe('raro/tipo'), 'bin');
});

await t('el mockup se manda como imagen y sólo se acepta un PNG', async () => {
  const png = 'data:image/png;base64,' + Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]).toString('base64');
  assert.equal(F.pngDeDataURL(png).byteLength, 11);
  assert.throws(() => F.pngDeDataURL('data:image/jpeg;base64,AAAA'), /PNG/);
  assert.throws(() => F.pngDeDataURL('data:image/png;base64,' + Buffer.from('hola').toString('base64')), /PNG/);
  const w = F.armaEnvio('whatsapp', '100200300400', '5214430000001', { texto: 'Tu mockup', imagen: { url: 'https://x.supabase.co/a.png' } }, 'v23.0', true);
  assert.equal(w.body.type, 'image'); assert.equal(w.body.image.link, 'https://x.supabase.co/a.png'); assert.equal(w.body.image.caption, 'Tu mockup');
  const m = F.armaEnvio('messenger', '1', '2', { imagen: { url: 'https://x.supabase.co/a.png' } }, 'v23.0');
  assert.equal(m.body.message.attachment.type, 'image');
  assert.throws(() => F.armaEnvio('whatsapp', '1', '2', { imagen: { url: 'http://x/a.png' } }, 'v23.0'), /liga/);
});

console.log(`\n${ok} pruebas OK`);
