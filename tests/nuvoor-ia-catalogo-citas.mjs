/* SQL 88: nombre del asistente, catálogo desde Excel, citas y calendario. Postgres real en memoria (PGlite).
   Correr:  PGLITE_MODULE=/ruta/a/pglite/dist/index.js node tests/nuvoor-ia-catalogo-citas.mjs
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
for (const f of ['75-nexus-producto.sql', '76-nuvoor-ia-canales.sql', '77-nuvoor-ia-numeros.sql', '78-nuvoor-ia-equipo.sql', '79-nuvoor-ia-horarios.sql', '81-nuvoor-ia-personalidad.sql', '82-nuvoor-ia-embudo.sql', '83-nuvoor-ia-archivos.sql', '84-nuvoor-ia-pedidos.sql', '85-nuvoor-ia-supervisor.sql', '86-nuvoor-ia-whatsapp-v5.sql', '87-nuvoor-ia-primeros-pasos.sql']) await db.exec(lee(f));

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






const sql88 = lee('88-nuvoor-ia-catalogo-citas.sql'); await db.exec(sql88); await db.exec(sql88);

await t('el asistente tiene el nombre que elige el dueño', async () => {
  await como(ana);
  const r = await rpc(`select public.nexus_ia_guarda_personalidad($1,'{"estilo":"propio","nombre":"  Sofi  ","ejemplos":"Holaaa"}'::jsonb)`, [neg]);
  assert.equal(r.personalidad.nombre, 'Sofi');
  await falla(`select public.nexus_ia_guarda_personalidad($1,$2::jsonb)`, [neg, JSON.stringify({ estilo: 'cercano', nombre: 'x'.repeat(41) })], /muy largo/);
  await como('servicio'); const s = await rpc('select public.nexus_ia_personalidad_servicio($1)', [neg]); assert.equal(s.nombre, 'Sofi');
});

await t('«Tomar de mis mensajes» trae sólo lo que mandó el dueño', async () => {
  await recibe(1, '5215511111111', 'Hola, ¿tienen stands?');
  const p = await platica('5215511111111');
  await db.exec('reset role');
  await db.query("insert into nexus_mensajes(platica_id, negocio_id, de, texto, autor, estado) values($1,$2,'persona','Holaaa, claro que sí tenemos stands',$3,'enviado'),($1,$2,'persona','Jorge contesta esto, no Ana',$4,'enviado'),($1,$2,'ia','Lo dijo la IA, no cuenta',null,'enviado')", [p.id, neg, ana, jorge]);
  await como(ana); const l = await rpc('select public.nexus_ia_mis_mensajes($1)', [neg]);
  assert.deepEqual(l, ['Holaaa, claro que sí tenemos stands']);
  await como(jorge); await falla('select public.nexus_ia_mis_mensajes($1)', [neg], /Sólo el dueño/);
});

await t('el catálogo se carga de una vez, se cruza por nombre y nunca guarda costos', async () => {
  await como(ana);
  await rpc("select public.nexus_guarda_pieza($1,null,'producto','Gafete PVC','',20,'')", [neg]);
  const r = await rpc('select public.nexus_ia_importa_base($1,$2::jsonb)', [neg, JSON.stringify([
    { titulo: 'gafete pvc', precio: 25, detalle: 'Categoría: Impresos.', costo: 8 },
    { titulo: 'Stand 3x3', precio: '18000', detalle: 'Incluye mampara', claves: 'Stands', categoria: 'Stands', costo: 9000, existencia: 4 },
    { titulo: 'Lona', precio: 'barata' }, { titulo: '   ' }])]);
  assert.deepEqual([r.nuevos, r.actualizados], [2, 1]);
  await db.exec('reset role');
  const b = (await db.query('select titulo, precio, detalle from nexus_base where negocio_id = $1 order by titulo', [neg])).rows;
  assert.equal(b.find((x) => x.titulo === 'Gafete PVC').precio, '25.00');
  assert.equal(b.find((x) => x.titulo === 'Lona').precio, null);
  assert.ok(!JSON.stringify(b).includes('9000'));
  await como(ana); const bd = await rpc('select public.nexus_base_de($1)', [neg]); const st = bd.find((x) => x.titulo === 'Stand 3x3');
  assert.equal(st.categoria, 'Stands');
  await rpc("select public.nexus_ia_pieza_categoria($1,'Mamparas')", [st.id]);
  await como(jorge); await falla("select public.nexus_ia_pieza_categoria($1,'x')", [st.id], /Sólo el dueño/);
  await db.exec('reset role');
  const cols = (await db.query("select column_name from information_schema.columns where table_name = 'nexus_base'")).rows.map((x) => x.column_name);
  assert.ok(!cols.includes('costo'));
  await como(jorge); await falla('select public.nexus_ia_importa_base($1,$2::jsonb)', [neg, '[{"titulo":"x"}]'], /Sólo el dueño/);
});

let libres;
await t('las citas ofrecen horarios libres y nunca se empalman', async () => {
  await como(ana);
  await falla('select public.nexus_ia_guarda_citas($1,true,25,0,$2)', [neg, ''], /cuánto dura/);
  await rpc("select public.nexus_ia_guarda_citas($1,true,60,0,'Visita al stand')", [neg]);
  const c = await rpc('select public.nexus_ia_citas($1,null,7)', [neg]);
  libres = c.libres; assert.ok(libres.length >= 3); assert.match(libres[0], /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  const p = await platica('5215511111111');
  await rpc("select public.nexus_ia_agenda($1,$2,$3,null,'Visita','','')", [neg, p.id, libres[0]]);
  await falla("select public.nexus_ia_agenda($1,null,$2,30,'','','Otra')", [neg, libres[0]], /Ya hay una cita/);
  const c2 = await rpc('select public.nexus_ia_citas($1,null,7)', [neg]);
  assert.ok(!c2.libres.includes(libres[0])); assert.equal(c2.citas.length, 1); assert.equal(c2.citas[0].cliente, 'Cliente Prueba');
  await como(jorge); const c3 = await rpc('select public.nexus_ia_citas($1,null,7)', [neg]); assert.equal(c3.citas.length, 1);
  await rpc("select public.nexus_ia_cita_estado($1,'confirmada')", [c3.citas[0].id]);
});

await t('la IA sólo agenda un horario que siga libre', async () => {
  const p = await platica('5215511111111');
  await como('servicio');
  const s = await rpc('select public.nexus_ia_citas_servicio($1)', [neg]); assert.equal(s.activo, true); assert.equal(s.minutos, 60);
  assert.equal((await rpc('select public.nexus_ia_agenda_ia($1,$2,$3)', [p.id, libres[0], 'Visita'])).ok, false);
  assert.equal((await rpc('select public.nexus_ia_agenda_ia($1,$2,$3)', [p.id, libres[1], 'Visita'])).ok, true);
  await como(ana); await falla('select public.nexus_ia_agenda_ia($1,$2,$3)', [p.id, libres[2], 'x'], /permission denied/);
});

await t('el calendario del negocio bloquea horarios y recibe las citas por una liga privada', async () => {
  await como(ana);
  await falla("select public.nexus_ia_guarda_calendario($1,'https://evil.example.com/cal.ics')", [neg], /formato iCal/);
  await rpc("select public.nexus_ia_guarda_calendario($1,'webcal://calendar.google.com/calendar/ical/abc%40group.calendar.google.com/private-xyz/basic.ics')", [neg]);
  const tok = (await rpc('select public.nexus_ia_liga_calendario($1)', [neg])).token; assert.ok(tok.length >= 32);
  let cf = await rpc('select public.nexus_ia_citas_config($1)', [neg]);
  assert.equal(cf.calendario, true); assert.equal(cf.cal_host, 'calendar.google.com'); assert.equal(cf.cal_token, tok); assert.ok(!JSON.stringify(cf).includes('private-xyz'));
  await como(jorge); cf = await rpc('select public.nexus_ia_citas_config($1)', [neg]); assert.equal(cf.cal_token, null);
  await falla("select public.nexus_ia_guarda_calendario($1,'')", [neg], /Sólo el dueño/);
  await como('servicio');
  assert.match((await rpc('select public.nexus_ia_cal_de($1)', [neg])).url, /^https:\/\/calendar\.google\.com/);
  // Lo ocupado en el calendario ya no se ofrece.
  const zona = 'America/Mexico_City', l = libres[2];
  await rpc(`select public.nexus_ia_guarda_ocupado($1, jsonb_build_array(jsonb_build_object('inicio', ($2::timestamp at time zone '${zona}'), 'fin', ($2::timestamp at time zone '${zona}') + interval '30 minutes')), '')`, [neg, l]);
  const s = await rpc('select public.nexus_ia_citas_servicio($1)', [neg]); assert.ok(!s.libres.includes(l));
  await como(ana); await falla("select public.nexus_ia_agenda($1,null,$2,30,'','','Otra')", [neg, l], /calendario ya tiene/);
  await como('servicio');
  const feed = await rpc('select public.nexus_ia_cal_feed($1)', [tok]); assert.equal(feed.citas.length, 2);
  assert.equal(await rpc('select public.nexus_ia_cal_feed($1)', ['x'.repeat(40)]), null);
  await como(ana); await rpc("select public.nexus_ia_guarda_calendario($1,'')", [neg]);
  await db.exec('reset role'); assert.equal((await uno('select count(*)::int n from nexus_cal_ocupado')).n, 0);
});

await t('SQL 89: apaga las ligas iCal y los primeros pasos saben si ya contestó lo de las citas', async () => {
  await como(ana); await rpc('select public.nexus_ia_liga_calendario($1)', [neg]);
  const sql89 = lee('89-nuvoor-ia-citas-sin-ligas.sql'); await db.exec('reset role'); await db.exec(sql89); await db.exec(sql89);
  assert.equal((await uno('select count(*)::int n from nexus_negocios where cal_token is not null or cal_url is not null')).n, 0);
  assert.equal((await uno("select count(*)::int n from pg_proc where proname in ('nexus_ia_cal_feed','nexus_ia_liga_calendario','nexus_ia_guarda_calendario','nexus_ia_cal_de')")).n, 0);
  await como(ana);
  const cf = await rpc('select public.nexus_ia_citas_config($1)', [neg]); assert.equal(cf.decidido, true); assert.ok(!('cal_token' in cf));
  assert.equal((await rpc('select public.nexus_ia_primeros_pasos($1)', [neg])).citas, true);
  await db.exec('reset role'); await db.query("update nexus_negocios set citas = '{}'::jsonb where id = $1", [neg]);
  await como(ana); assert.equal((await rpc('select public.nexus_ia_primeros_pasos($1)', [neg])).citas, false);
});

await t('SQL 90: el Lab ve los negocios de Nuvoor IA y sólo el dueño de Nuvoor cambia plan y tope', async () => {
  const sql90 = lee('90-nuvoor-ia-en-lab.sql'); await db.exec('reset role'); await db.exec(sql90); await db.exec(sql90);
  await como(ana); await falla('select public.nexus_lab_negocios()', [], /equipo de Nuvoor/);
  await falla("select public.nexus_lab_negocio_plan($1,'empresa',2000)", [neg], /dueño de Nuvoor/);
  await como(carlos);
  const r = await rpc('select public.nexus_lab_negocios()');
  assert.equal(r.puede_cambiar, true);
  const n = r.negocios.find((x) => x.id === neg);
  assert.equal(n.nombre, 'Expos Lumen'); assert.equal(n.dueno, 'ana@expos.invalid'); assert.equal(n.usuarios, 2);
  assert.deepEqual(n.redes, ['whatsapp']);
  await rpc("select public.nexus_lab_negocio_plan($1,'empresa',2000)", [neg]);
  await falla("select public.nexus_lab_negocio_plan($1,'gratis',null)", [neg], /Plan no válido/);
  await falla("select public.nexus_lab_negocio_plan($1,'pro',0)", [neg], /tope/);
  const m = (await rpc('select public.nexus_lab_negocios()')).negocios.find((x) => x.id === neg);
  assert.equal(m.plan, 'empresa'); assert.equal(m.tope, 2000);
  await rpc("select public.nexus_lab_negocio_plan($1,'pro',null)", [neg]);
  assert.equal((await rpc('select public.nexus_lab_negocios()')).negocios.find((x) => x.id === neg).tope, null);
});

await t('SQL 91: guarda nombre y foto del cliente de Messenger, sólo una vez cada 2 días, y el equipo ve la foto', async () => {
  const sql91 = lee('91-nuvoor-ia-fotos-perfil.sql'); await db.exec('reset role'); await db.exec(sql91); await db.exec(sql91);
  const cm = (await uno("insert into nexus_canales(negocio_id, red, cuenta, nombre, estado) values($1,'messenger','900800700','Página (ejemplo)','activo') returning id", [neg])).id;
  const pl = (await uno("insert into nexus_platicas(negocio_id, canal_id, contacto) values($1,$2,'5550001') returning id", [neg, cm])).id;
  await como('servicio');
  assert.equal(await rpc("select public.nexus_ia_perfil_falta('whatsapp','100200300400','5215511111111')"), null);
  const f = await rpc("select public.nexus_ia_perfil_falta('messenger','900800700','5550001')"); assert.equal(f.platica_id, pl);
  await rpc("select public.nexus_ia_guarda_perfil($1,'Sofía Prueba','https://foto.example.com/a.jpg')", [pl]);
  assert.equal(await rpc("select public.nexus_ia_perfil_falta('messenger','900800700','5550001')"), null);
  await db.exec('reset role'); assert.equal((await uno('select nombre from nexus_platicas where id=$1', [pl])).nombre, 'Sofía Prueba');
  await db.query("update nexus_platicas set foto_al = now() - interval '3 days' where id=$1", [pl]);
  await como('servicio'); await rpc("select public.nexus_ia_guarda_perfil($1,'Otro','javascript:alert(1)')", [pl]);
  await db.exec('reset role'); const r = await uno('select nombre, foto from nexus_platicas where id=$1', [pl]); assert.equal(r.nombre, 'Sofía Prueba'); assert.equal(r.foto, '');
  await db.query("update nexus_platicas set foto='https://foto.example.com/b.jpg' where id=$1", [pl]);
  await como(jorge); assert.equal((await rpc('select public.nexus_ia_fotos($1)', [neg]))[pl], 'https://foto.example.com/b.jpg');
  await como(carlos); await falla('select public.nexus_ia_fotos($1)', [neg], /acceso/);
});

await t('SQL 92: envíos por WhatsApp sólo con mensaje aprobado, sin los que se dieron de baja y con tope por día', async () => {
  const sql92 = lee('92-nuvoor-ia-envios.sql'); await db.exec('reset role'); await db.exec(sql92); await db.exec(sql92);
  await db.exec('reset role');
  const cw = (await uno("select id from nexus_canales where negocio_id=$1 and red='whatsapp' limit 1", [neg])).id;
  for (const [c, n, et] of [['5215522220001', 'Laura Prueba', 'cotizado'], ['5215522220002', 'Pedro Prueba', 'cotizado'], ['5215522220003', 'Marta Prueba', 'ganado'], ['5215522220004', 'Rosa Prueba', 'cotizado']])
    await db.query("insert into nexus_platicas(negocio_id, canal_id, contacto, nombre, etapa) values($1,$2,$3,$4,$5) on conflict do nothing", [neg, cw, c, n, et]);
  await como(jorge); await falla("select public.nexus_ia_guarda_plantilla($1,'Promo','Hola {{nombre}}')", [neg], /dueño/);
  await como(ana);
  await falla("select public.nexus_ia_guarda_plantilla($1,'Promo','Hola {{1}}')", [neg], /nombre/);
  const pl = await rpc("select public.nexus_ia_guarda_plantilla($1,'Promo de enero','Hola {{nombre}}, 15% menos en enero')", [neg]);
  assert.match(pl.nombre, /^promo_de_enero_\d{12}$/);
  const prep = await rpc('select public.nexus_ia_plantilla_prepara($1)', [pl.id]); assert.equal(prep.estado, 'borrador'); assert.equal(prep.idioma, 'es_MX');
  const fil = { etapas: ['cotizado'] };
  await falla('select public.nexus_ia_crea_envio($1,$2,$3,$4::jsonb)', [neg, 'x', pl.id, JSON.stringify(fil)], /aprobó/);
  await como('servicio'); await rpc("select public.nexus_ia_plantilla_estado($1,'aprobada','','123456')", [pl.id]);
  await como(ana); assert.equal((await rpc('select public.nexus_ia_audiencia($1,$2::jsonb)', [neg, JSON.stringify(fil)])).total >= 2, true);
  // Laura pide baja escribiendo «Baja»
  await db.exec('reset role');
  const laura = (await uno("select id from nexus_platicas where contacto='5215522220001'")).id;
  await db.query("insert into nexus_mensajes(platica_id, negocio_id, de, texto) values($1,$2,'cliente','¡Baja!')", [laura, neg]);
  assert.equal((await uno('select no_promos from nexus_platicas where id=$1', [laura])).no_promos, true);
  await como(ana);
  const a = await rpc('select public.nexus_ia_audiencia($1,$2::jsonb)', [neg, JSON.stringify(fil)]); assert.equal(a.bajas, 1);
  const env = await rpc('select public.nexus_ia_crea_envio($1,$2,$3,$4::jsonb)', [neg, 'Enero', pl.id, JSON.stringify(fil)]);
  assert.equal(env.total, a.total);
  await rpc('select public.nexus_ia_guarda_envios_dia($1,1)', [neg]);
  const tm = await rpc('select public.nexus_ia_envio_toma($1,40)', [env.id]);
  assert.equal(tm.lote.length, 1); assert.equal(tm.plantilla.usa_nombre, true); assert.equal(tm.plantilla.nombre, pl.nombre);
  await como('servicio'); await rpc("select public.nexus_ia_envio_resultado($1,$2,'wamid.envio1','', 'Hola Pedro, 15% menos en enero')", [env.id, tm.lote[0].platica_id]);
  await como(ana); assert.equal((await rpc('select public.nexus_ia_envio_toma($1,40)', [env.id])).lote.length, 0, 'tope del día');
  const lista = await rpc('select public.nexus_ia_envios($1)', [neg]);
  const e = lista.envios.find((x) => x.id === env.id); assert.equal(e.enviados, 1); assert.equal(lista.cupo, 0); assert.equal(lista.bajas, 1);
  await db.exec('reset role'); assert.equal((await uno("select autor_nombre from nexus_mensajes where id_meta='wamid.envio1'")).autor_nombre, 'Envío: Enero');
  await como('servicio'); await rpc("select public.nexus_ia_preferencia('100200300400','5215522220001','resume')");
  await db.exec('reset role'); assert.equal((await uno('select no_promos from nexus_platicas where id=$1', [laura])).no_promos, false);
  await como(ana); await rpc("select public.nexus_ia_envio_pausa($1,'cancelado')", [env.id]);
  assert.equal((await rpc('select public.nexus_ia_envios($1)', [neg])).envios.find((x) => x.id === env.id).estado, 'cancelado');
});

console.log(`\n${ok} pruebas OK`);
