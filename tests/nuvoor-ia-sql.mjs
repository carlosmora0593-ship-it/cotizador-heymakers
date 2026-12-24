/* SQL 76: Nuvoor IA con canales de Meta, pláticas, filtro de prospectos y cotizaciones. Postgres real en memoria (PGlite).
   Correr:  PGLITE_MODULE=/ruta/a/pglite/dist/index.js node tests/nuvoor-ia-sql.mjs
   Correos, números y nombres inventados (dominio .invalid). */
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
await db.exec(lee('75-nexus-producto.sql'));
const sql76 = lee('76-nuvoor-ia-canales.sql');
await db.exec(sql76); await db.exec(sql76); // se puede correr dos veces

const uno = async (q, p) => (await db.query(q, p)).rows[0];
const como = async (id) => { await db.exec('reset role'); await db.exec('reset request.jwt.claim.sub');
  if (id === 'servicio') await db.exec('set role service_role');
  else if (id) { await db.exec(`set request.jwt.claim.sub='${id}'`); await db.exec('set role authenticated'); } };
const falla = async (q, p, re) => { await assert.rejects(db.query(q, p), re); };
const rpc = async (q, p) => Object.values(await uno(q, p))[0];
let ok = 0; const t = async (n, f) => { await f(); ok++; console.log('OK   ', n); };

const id = async (email) => (await uno('insert into auth.users(email) values($1) returning id', [email])).id;
const carlos = await id('dueno@nuvoor.invalid'), ana = await id('ana@expos.invalid'), beto = await id('beto@otro.invalid'), eva = await id('eva@expos.invalid');
await db.query("insert into staff values($1,'dueno')", [carlos]);
await como(carlos);
await rpc("select public.nexus_lab_acceso_agrega('ana@expos.invalid','')");
await rpc("select public.nexus_lab_acceso_agrega('beto@otro.invalid','')");
await rpc("select public.nexus_lab_acceso_agrega('eva@expos.invalid','')");
await como(ana);
const neg = (await rpc("select public.nexus_crea_negocio('Expos Lumen','expos','Ana')")).id;
const pieza = async (tipo, titulo, detalle, precio, claves) => (await rpc('select public.nexus_guarda_pieza($1,null,$2,$3,$4,$5,$6)', [neg, tipo, titulo, detalle, precio, claves])).id;
const stand = await pieza('producto', 'Stand 3x3', 'Mampara y antepecho', 18000, 'stand chico');
const gafete = await pieza('servicio', 'Gafete adicional', '', 250, 'gafete');
const patro = await pieza('paquete', 'Patrocinio', 'Lo ve ventas', null, 'patrocinio');
await pieza('saludo', 'Saludo', '¡Hola! Vendemos stands desde $18,000 + IVA.', null, '¿Qué tamaño?|¿Para qué expo?');
await como(beto);
const negBeto = (await rpc("select public.nexus_crea_negocio('Otra cosa','','Beto')")).id;
// Eva es del equipo de Ana (no dueña).
await db.exec('reset role'); await db.query("insert into nexus_miembros(negocio_id, usuario_id, rol) values($1,$2,'equipo')", [neg, eva]);

const msg = (n, extra = {}) => JSON.stringify(Object.assign({ tipo: 'whatsapp', canal: '100200300400', contacto: '5214430000001', nombre: 'Laura Prueba',
  telefono: '+5214430000001', id_meta: 'wamid.' + n, clase: 'texto', texto: 'Hola, quiero más información', media: {}, instante: 1766350000 + n, eco: false }, extra));

await t('nadie de la app lee las tablas ni llama las funciones de la función nuvoor-ia', async () => {
  await como(ana);
  await falla('select * from public.nexus_canal_llaves', [], /permission denied/);
  await falla('select * from public.nexus_mensajes', [], /permission denied/);
  await falla('select public.nexus_ia_recibe($1::jsonb)', [msg(1)], /permission denied/);
  await falla("select public.nexus_ia_llave(gen_random_uuid())", [], /permission denied/);
  await falla("select public.nexus_ia_registra_canal($1,$2,'whatsapp','100200300400','',null,'x',false)", [neg, ana], /permission denied/);
});

let canal;
await t('registrar canal: sólo el dueño; número de prueba sólo el equipo de Nuvoor; un canal no se repite entre negocios', async () => {
  await como('servicio');
  await falla("select public.nexus_ia_registra_canal($1,$2,'whatsapp','100200300400','Expos',null,'',false)", [neg, eva], /Sólo el dueño/);
  await falla("select public.nexus_ia_registra_canal($1,$2,'whatsapp','100200300400','Expos',null,'',true)", [neg, ana], /equipo de Nuvoor/);
  await falla("select public.nexus_ia_registra_canal($1,$2,'whatsapp','12ab','Expos',null,'',false)", [neg, ana], /canal válido/);
  canal = (await rpc("select public.nexus_ia_registra_canal($1,$2,'whatsapp','100200300400','+52 443 000 0000','{\"waba\":\"9\"}','cifrado-de-prueba-1234567890',false)", [neg, ana])).id;
  assert.equal(await rpc('select public.nexus_ia_llave($1)', [canal]), 'cifrado-de-prueba-1234567890');
  await falla("select public.nexus_ia_registra_canal($1,$2,'whatsapp','100200300400','',null,'',false)", [negBeto, beto], /otro negocio/);
  await como(ana);
  const c = await rpc('select public.nexus_ia_canales($1)', [neg]);
  assert.equal(c.canales.length, 1); assert.equal(c.canales[0].con_llave, true); assert.equal(c.canales[0].cifrado, undefined);
  assert.equal(JSON.stringify(c).includes('cifrado-de-prueba'), false);
  await como(eva); await falla('select public.nexus_ia_canales($1)', [neg], /Sólo el dueño/);
});

let plat;
await t('llega «quiero más información»: se guarda, no se repite y la IA puede contestar', async () => {
  await como('servicio');
  await assert.equal((await rpc('select public.nexus_ia_recibe($1::jsonb)', [msg(1, { canal: '999' })])).motivo, 'canal_desconocido');
  const r = await rpc('select public.nexus_ia_recibe($1::jsonb)', [msg(1)]);
  assert.equal(r.contestar, true); assert.equal(r.red, 'whatsapp'); assert.equal(r.cuenta, '100200300400'); assert.equal(r.contacto, '5214430000001');
  assert.equal(r.base.length, 4); assert.equal(r.etiqueta, 'nueva'); assert.equal(r.historial.length, 1);
  plat = r.platica_id;
  assert.equal((await rpc('select public.nexus_ia_recibe($1::jsonb)', [msg(1)])).repetido, true);
  // El filtro contesta con el saludo: no cuenta y la plática queda como «sólo info».
  await rpc("select public.nexus_ia_guarda_salida($1,'filtro','¡Hola!','enviado','wamid.s1','')", [plat]);
  await como(ana);
  const u = await rpc('select public.nexus_uso_de($1)', [neg]);
  assert.equal(u.filtro, 1); assert.equal(u.platicas, 0);
  const b = await rpc("select public.nexus_ia_bandeja($1,'solo_info')", [neg]);
  assert.equal(b.platicas.length, 1); assert.equal(b.platicas[0].etiqueta, 'solo_info'); assert.equal(b.platicas[0].no_leidos, 1);
});

await t('si vuelve a escribir ya es prospecto; la IA cuenta la plática una sola vez al mes', async () => {
  await como('servicio');
  const r = await rpc('select public.nexus_ia_recibe($1::jsonb)', [msg(2, { texto: '¿Cuánto cuesta el stand para 2 empresas?' })]);
  assert.equal(r.etiqueta, 'prospecto'); assert.equal(r.ya_contada, null);
  await rpc("select public.nexus_ia_guarda_salida($1,'ia','Stand 3x3 cuesta $18,000 + IVA.','enviado','wamid.s2','')", [plat]);
  await rpc('select public.nexus_ia_recibe($1::jsonb)', [msg(3, { texto: '¿Y un gafete?' })]);
  await rpc("select public.nexus_ia_guarda_salida($1,'base','Gafete adicional cuesta $250 + IVA.','enviado','wamid.s3','')", [plat]);
  await rpc("select public.nexus_ia_estado_envio('wamid.s3','leido','')");
  await rpc("select public.nexus_ia_estado_envio('wamid.s3','entregado','')"); // no regresa de leído a entregado
  await como(ana);
  assert.equal((await rpc('select public.nexus_uso_de($1)', [neg])).platicas, 1);
  const m = await rpc('select public.nexus_ia_mensajes($1)', [plat]);
  assert.deepEqual(m.mensajes.map((x) => x.de), ['cliente', 'filtro', 'cliente', 'ia', 'cliente', 'base']);
  assert.equal(m.mensajes[5].estado, 'leido');
  assert.equal((await rpc("select public.nexus_ia_bandeja($1,'todas')", [neg])).platicas[0].no_leidos, 0);
  assert.equal((await rpc("select public.nexus_ia_bandeja($1,'prospecto')", [neg])).cuentas.prospecto, 1);
});

await t('la IA no sabe: pasa a una persona; la persona contesta y la IA deja esa plática', async () => {
  await como('servicio');
  await rpc('select public.nexus_ia_recibe($1::jsonb)', [msg(4, { texto: '¿Me hacen factura a nombre de otra empresa?' })]);
  await rpc("select public.nexus_ia_guarda_salida($1,'ia','','retenido','','',null,'texto',true,'No está en la base')", [plat]);
  await como(eva); // alguien del equipo
  const b = await rpc("select public.nexus_ia_bandeja($1,'persona')", [neg]);
  assert.equal(b.platicas.length, 1); assert.equal(b.platicas[0].motivo, 'No está en la base');
  await como(beto); await falla("select public.nexus_ia_prepara_envio($1,'hola','Beto')", [plat], /No tienes acceso/);
  await como(eva);
  const e = await rpc("select public.nexus_ia_prepara_envio($1,'Sí, con tus datos fiscales','Eva')", [plat]);
  assert.equal(e.red, 'whatsapp'); assert.equal(e.contacto, '5214430000001');
  await como('servicio'); await rpc("select public.nexus_ia_resultado_envio($1,'wamid.p1','')", [e.mensaje_id]);
  const r = await rpc('select public.nexus_ia_recibe($1::jsonb)', [msg(5, { texto: 'Gracias' })]);
  assert.equal(r.contestar, false, 'la tomó una persona');
  await como(eva); await rpc('select public.nexus_ia_toma($1,true)', [plat]);
  await como('servicio');
  assert.equal((await rpc('select public.nexus_ia_recibe($1::jsonb)', [msg(6, { texto: 'Otra pregunta' })])).contestar, true);
  // Lo que el negocio contesta desde la app de Meta (eco) se guarda como persona y para a la IA.
  assert.equal((await rpc('select public.nexus_ia_recibe($1::jsonb)', [msg(7, { texto: 'Te marco', eco: true })])).contestar, false);
});

await t('cotización: precios de la base, IVA, folio y etiqueta «cotizado»', async () => {
  await como(eva);
  await falla('select public.nexus_ia_cotiza($1,$2::jsonb)', [plat, JSON.stringify([{ id: patro, cantidad: 1 }])], /no tiene precio/);
  await falla('select public.nexus_ia_cotiza($1,$2::jsonb)', [plat, JSON.stringify([{ id: stand, cantidad: 0 }])], /cantidades/);
  await falla('select public.nexus_ia_cotiza($1,$2::jsonb)', [plat, '[]'], /al menos un producto/);
  const c = await rpc('select public.nexus_ia_cotiza($1,$2::jsonb,$3)', [plat, JSON.stringify([{ id: stand, cantidad: 2, precio: 1 }, { id: gafete, cantidad: 4 }]), 'Vigente 15 días']);
  assert.equal(c.folio, 'COT-0001'); assert.equal(Number(c.subtotal), 37000); assert.equal(Number(c.iva), 5920); assert.equal(Number(c.total), 42920);
  assert.equal(Number(c.partidas[0].precio), 18000, 'el precio lo pone la base, no la pantalla');
  await como('servicio');
  const c2 = await rpc('select public.nexus_ia_cotiza_servicio($1,$2::jsonb)', [plat, JSON.stringify([{ id: gafete, cantidad: 1 }])]);
  assert.equal(c2.folio, 'COT-0002');
  await como(ana);
  const m = await rpc('select public.nexus_ia_mensajes($1)', [plat]);
  assert.equal(m.platica.etiqueta, 'cotizado'); assert.equal(m.cotizaciones.length, 2);
  assert.equal((await rpc('select public.nexus_ia_cotizacion($1)', [c.id])).negocio.nombre, 'Expos Lumen');
  await como(beto); await falla('select public.nexus_ia_cotizacion($1)', [c.id], /No tienes acceso/);
});

await t('la IA sólo propone si el dueño lo pide; canal pausado o quitado', async () => {
  await como(eva); await falla('select public.nexus_ia_ajusta($1,false)', [neg], /Sólo el dueño/);
  await como(ana); await rpc('select public.nexus_ia_ajusta($1,false)', [neg]);
  await como('servicio');
  const r = await rpc('select public.nexus_ia_recibe($1::jsonb)', [msg(8, { contacto: '5214430000009', texto: 'Hola' })]);
  assert.equal(r.contestar, false); assert.equal(r.propone, true);
  await como(ana); await rpc("select public.nexus_ia_canal_estado($1,'pausado')", [canal]);
  await como('servicio'); assert.equal((await rpc('select public.nexus_ia_recibe($1::jsonb)', [msg(9)])).motivo, 'canal_pausado');
  await como(eva); await falla("select public.nexus_ia_canal_estado($1,'quitar')", [canal], /Sólo el dueño/);
  await como(ana); await rpc("select public.nexus_ia_canal_estado($1,'quitar')", [canal]);
  await db.exec('reset role');
  assert.equal(Number((await uno('select count(*) n from nexus_canal_llaves')).n), 0);
  assert.equal(Number((await uno('select count(*) n from nexus_platicas')).n), 0);
});

await t('SQL 77: sólo la función recuerda el número que funcionó; se puede correr dos veces', async () => {
  await db.exec('reset role');
  const s77 = lee('77-nuvoor-ia-numeros.sql'); await db.exec(s77); await db.exec(s77);
  await como('servicio');
  const r = await rpc('select public.nexus_ia_recibe($1::jsonb)', [msg(30, { canal: '100200300401', contacto: '5491123456789' })]);
  await db.exec('reset role');
  const canal2 = (await uno("insert into nexus_canales(negocio_id, red, cuenta) values($1,'whatsapp','100200300401') returning id", [neg])).id;
  await como('servicio');
  const r2 = await rpc('select public.nexus_ia_recibe($1::jsonb)', [msg(31, { canal: '100200300401', contacto: '5491123456789' })]);
  assert.equal(r.motivo, 'canal_desconocido'); assert.ok(r2.platica_id);
  await rpc("select public.nexus_ia_recuerda_envio($1, 'no es numero')", [r2.platica_id]);
  assert.equal(await rpc('select public.nexus_ia_envio_a($1)', [r2.platica_id]), null);
  await rpc("select public.nexus_ia_recuerda_envio($1, '541123456789')", [r2.platica_id]);
  assert.equal(await rpc('select public.nexus_ia_envio_a($1)', [r2.platica_id]), '541123456789');
  await como(ana);
  await falla('select public.nexus_ia_envio_a($1)', [r2.platica_id], /permission denied/);
  await falla("select public.nexus_ia_recuerda_envio($1, '1')", [r2.platica_id], /permission denied/);
  assert.equal(canal2.length, 36);
});

console.log(`\nSQL 76 y 77 Nuvoor IA (${ok} pruebas): OK`);
