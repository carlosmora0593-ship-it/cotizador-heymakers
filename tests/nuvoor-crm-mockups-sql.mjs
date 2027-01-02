/* SQL 180: Nuvoor CRM · mockups con foto real y link para aprobar. Postgres real en memoria (PGlite).
   Correr:  PGLITE_MODULE=/ruta/a/pglite/dist/index.js node tests/nuvoor-crm-mockups-sql.mjs
   Correos y nombres inventados (dominio .invalid). */
import fs from 'node:fs'; import assert from 'node:assert/strict'; import crypto from 'node:crypto';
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
  '81-nuvoor-ia-personalidad.sql', '82-nuvoor-ia-embudo.sql', '83-nuvoor-ia-archivos.sql', '84-nuvoor-ia-pedidos.sql', '95-nuvoor-crm-ventas.sql']) await db.exec(lee(f));
const sql180 = lee('180-nuvoor-crm-mockups.sql');
await db.exec(sql180); await db.exec(sql180);   // se puede correr dos veces

const uno = async (q, p) => (await db.query(q, p)).rows[0];
const como = async (id) => { await db.exec('reset role'); await db.exec('reset request.jwt.claim.sub');
  if (id === 'servicio') await db.exec('set role service_role'); else if (id === 'anon') await db.exec('set role anon');
  else if (id) { await db.exec(`set request.jwt.claim.sub='${id}'`); await db.exec('set role authenticated'); } };
const falla = async (q, p, re) => { await assert.rejects(db.query(q, p), re); };
const rpc = async (q, p) => Object.values(await uno(q, p))[0];
let ok = 0; const t = async (n, f) => { await f(); ok++; console.log('OK   ', n); };
const id = async (email) => (await uno('insert into auth.users(email) values($1) returning id', [email])).id;
const carlos = await id('dueno@nuvoor.invalid'), ana = await id('ana@taller.invalid'), jorge = await id('jorge@taller.invalid'), otra = await id('otra@otro.invalid');
await db.query("insert into staff values($1,'dueno')", [carlos]);
await como(carlos); await rpc("select public.nexus_lab_acceso_agrega('ana@taller.invalid','')"); await rpc("select public.nexus_lab_acceso_agrega('otra@otro.invalid','')");
await como(ana); const neg = (await rpc("select public.nexus_crea_negocio('Taller Lumen','imprenta','Ana')")).id;
await rpc("select public.nexus_ia_invita($1,'jorge@taller.invalid','Jorge','equipo')", [neg]);
await como(otra); const neg2 = (await rpc("select public.nexus_crea_negocio('Otro Taller','imprenta','Otra')")).id;
await db.exec('reset role');
await uno("insert into nexus_canales(negocio_id, red, cuenta, nombre, estado) values($1,'whatsapp','100200300400','Número','activo') returning id", [neg]);
await db.query("delete from nexus_base where negocio_id = $1", [neg]);
const pla = (await uno("insert into nexus_base(negocio_id,tipo,titulo,precio,claves) values($1,'producto','Playera negra estampada',220,'playera negra') returning id", [neg])).id;
const serv = (await uno("insert into nexus_base(negocio_id,tipo,titulo,precio) values($1,'servicio','Estampado en tu prenda',95) returning id", [neg])).id;
const ajena = (await uno("insert into nexus_base(negocio_id,tipo,titulo,precio) values($1,'producto','Ajena',10) returning id", [neg2])).id;
let n = 0;
const recibe = async (contacto, clase = 'texto', texto = 'Hola', media = {}) => { await como('servicio');
  return rpc('select public.nexus_ia_recibe($1::jsonb)', [JSON.stringify({ tipo: 'whatsapp', canal: '100200300400', contacto, nombre: 'Laura', telefono: '+' + contacto, id_meta: 'wamid.k' + (++n), clase, texto, media, eco: false })]); };
const plat = async (c) => { await db.exec('reset role'); return uno('select * from nexus_platicas where contacto=$1', [c]); };
const ruta = (ext = 'jpg') => neg + '/mockups/' + crypto.randomUUID() + '.' + ext;
const C1 = '5214430000001';

await t('nace apagado: sin encenderlo no hay contexto y nada cambia', async () => {
  await recibe(C1, 'imagen', '', { id: '1', mime: 'image/png' });
  assert.equal(await rpc('select public.nexus_mockup_contexto($1)', [(await plat(C1)).id]), null);
});
let prenda;
await t('sólo el dueño configura; el equipo ve las fotos sin costos y otro negocio no ve nada', async () => {
  await como(jorge);
  await falla('select public.nexus_mockup_guarda_ajustes($1,$2)', [neg, { activo: true }], /Sólo el dueño/);
  await falla('select public.nexus_mockup_guarda_prenda($1,null,$2)', [neg, { nombre: 'X' }], /Sólo el dueño/);
  await como(ana);
  await rpc('select public.nexus_mockup_guarda_ajustes($1,$2)', [neg, { activo: true, propia_id: serv }]);
  prenda = (await rpc('select public.nexus_mockup_guarda_prenda($1,null,$2)', [neg, { nombre: 'Playera negra', base_id: pla, ancho_cm: 54, zona: 'pecho', tecnica: 'dtf', costo_prenda: 62, costo_cm2: 0.06, costo_mano: 18 }])).id;
  const c = await rpc('select public.nexus_mockup_config($1)', [neg]);
  assert.equal(c.activo, true); assert.equal(c.prendas[0].costo_prenda, 62); assert.equal(c.propia_id, serv); assert.equal(c.uso.todos, undefined);
  await como(jorge); const j = await rpc('select public.nexus_mockup_config($1)', [neg]);
  assert.equal('costo_prenda' in j.prendas[0], false);
  await como(otra); await falla('select public.nexus_mockup_config($1)', [neg], /No tienes acceso/);
  await falla('select public.nexus_mockup_quita_prenda($1)', [prenda], /Sólo el dueño/);
  await falla('select public.nexus_mockup_prenda_mia($1)', [prenda], /No tienes acceso/);
  await como(ana); await rpc('select public.nexus_mockup_guarda_ajustes($1,$2)', [neg, { propia_id: ajena }]);
  assert.equal((await rpc('select public.nexus_mockup_config($1)', [neg])).propia_id, null);   // pieza de otro negocio: no se liga
  await rpc('select public.nexus_mockup_guarda_ajustes($1,$2)', [neg, { propia_id: serv }]);
});
await t('la foto del negocio se guarda sólo con la llave de servicio y en su carpeta', async () => {
  await como(ana); await falla('select public.nexus_mockup_prenda_foto($1,$2,1000)', [prenda, ruta()], /permission denied/);
  await como('servicio'); await falla('select public.nexus_mockup_prenda_foto($1,$2,1000)', [prenda, neg2 + '/mockups/' + crypto.randomUUID() + '.jpg'], /Ruta no válida/);
  await rpc('select public.nexus_mockup_prenda_foto($1,$2,250000)', [prenda, ruta()]);
});
let m;
await t('el contexto trae la foto sin atender, las prendas con foto y lo que ya dijo el cliente', async () => {
  await recibe(C1, 'texto', 'quiero este logo en una playera negra');
  const c = await rpc('select public.nexus_mockup_contexto($1)', [(await plat(C1)).id]);
  assert.equal(c.mensajes.length, 2); assert.equal(c.prendas[0].nombre, 'Playera negra'); assert.match(c.antes, /playera negra/); assert.equal(c.mockup, null);
});
await t('arma el mockup: precio del catálogo, link al azar y archivo viejo a la basura', async () => {
  const p = (await plat(C1)).id; await como('servicio');
  const d1 = ruta('png'), d2 = ruta('png'), r1 = ruta();
  m = await rpc('select public.nexus_mockup_guarda(null,$1,$2)', [p, { diseno_ruta: d1, bytes: 200000 }]);
  assert.ok(m.token.length >= 40 && /^[A-Za-z0-9_=-]+$/.test(m.token));
  await rpc('select public.nexus_mockup_guarda($1,null,$2)', [m.id, { diseno_ruta: d2, prenda_id: prenda, resultado_ruta: r1, acomodo: { cx: .5, cy: .4, w: .3, giro: 0 }, estado: 'listo', bytes: 500000 }]);
  const x = await rpc('select public.nexus_mockup_trabajo($1)', [m.id]);
  assert.equal(x.precio, 220); assert.equal(x.ancho_cm, 54); assert.equal(x.version, 1); assert.equal(x.tecnica, 'dtf');
  await db.exec('reset role'); const b = (await db.query('select ruta from nexus_mockup_basura')).rows.map((z) => z.ruta); assert.deepEqual(b, [d1]);
  await como('servicio'); await falla('select public.nexus_mockup_guarda($1,null,$2)', [m.id, { diseno_ruta: neg2 + '/mockups/' + crypto.randomUUID() + '.png' }], /Ruta no válida/);
  await falla('select public.nexus_mockup_guarda($1,null,$2)', [m.id, { diseno_ruta: '../x.png' }], /Ruta no válida/);
});
await t('mover de «pendiente» a «diseño» no tira el archivo', async () => {
  const p = (await plat(C1)).id, r = ruta('png'); await como('servicio');
  const k = await rpc('select public.nexus_mockup_guarda(null,$1,$2)', [p, { pendiente_ruta: r, paso: 'que_es' }]);
  await rpc('select public.nexus_mockup_guarda($1,null,$2)', [k.id, { pendiente_ruta: '', diseno_ruta: r, paso: 'prenda' }]);
  await db.exec('reset role'); assert.equal((await uno('select count(*)::int c from nexus_mockup_basura where ruta=$1', [r])).c, 0);
  await db.query('delete from nexus_mockups where id=$1', [k.id]); assert.equal((await uno('select count(*)::int c from nexus_mockup_basura where ruta=$1', [r])).c, 1);
});
await t('el link: con la clave se ve y se acomoda; sin ella, vencido o de otro, no', async () => {
  const q = 'select public.nexus_mockup_por_token($1)';
  await como('anon'); await falla(q, [m.token], /permission denied/); await como(ana); await falla(q, [m.token], /permission denied/);
  await como('servicio'); const v = await rpc(q, [m.token]); assert.equal(v.id, m.id);
  assert.equal(await rpc(q, [m.token.slice(0, -2) + 'xx']), null); assert.equal(await rpc(q, ["' or 1=1 --"]), null);
  const a = await rpc('select public.nexus_mockup_acomoda($1,$2)', [m.token, { acomodo: { cx: .6, cy: .5, w: .2, giro: 4 }, cantidad: 24 }]);
  assert.equal(a.cantidad, 24); assert.equal(a.acomodo.cx, .6);
  await falla('select public.nexus_mockup_acomoda($1,$2)', [m.token, { acomodo: { x: 'a'.repeat(3000) } }], /no válidos/);
  await db.exec('reset role'); await db.query("update nexus_mockups set cambios = 60 where id=$1", [m.id]); await como('servicio');
  await falla('select public.nexus_mockup_acomoda($1,$2)', [m.token, { acomodo: {} }], /muchas veces/);
  await db.exec('reset role'); await db.query("update nexus_mockups set cambios = 0, vence = now() - interval '1 minute' where id=$1", [m.id]); await como('servicio');
  assert.equal(await rpc(q, [m.token]), null); await falla('select public.nexus_mockup_acomoda($1,$2)', [m.token, { acomodo: {} }], /venció/);
  await db.exec('reset role'); await db.query("update nexus_mockups set vence = now() + interval '7 days' where id=$1", [m.id]);
});
await t('aprobar es una sola vez y después ya no se mueve', async () => {
  await como('servicio'); const a = await rpc("select public.nexus_mockup_aprueba($1,'link',30)", [m.id]);
  assert.equal(a.estado, 'aprobado'); assert.equal(a.cantidad, 30); assert.equal(a.ya, false);
  const b = await rpc("select public.nexus_mockup_aprueba($1,'link',99)", [m.id]); assert.equal(b.ya, true); assert.equal(b.cantidad, 30);
  await falla('select public.nexus_mockup_acomoda($1,$2)', [m.token, { acomodo: {} }], /ya está aprobado/);
});
await t('la Bandeja ve el mockup sin la clave del link ni las rutas; otro negocio no', async () => {
  const p = (await plat(C1)).id; await como(jorge); const l = (await rpc('select public.nexus_mockups_de($1)', [p])).mockups;
  const mio = l.find((x) => x.id === m.id); assert.equal(mio.estado, 'aprobado'); for (const k of ['token', 'diseno_ruta', 'prenda_ruta', 'resultado_ruta', 'foto_ruta']) assert.equal(k in mio, false, k);
  await como(otra); await falla('select public.nexus_mockups_de($1)', [p], /acceso/); await falla('select public.nexus_mockup_mio($1)', [m.id], /acceso/);
});
await t('en horario no se hace esperar a quien ya está armando su mockup', async () => {
  const C = '5214430000002'; await db.exec('reset role');
  await db.query(`update nexus_negocios set horario_activo = true, espera_ia = 5 where id = $1`, [neg]);
  await db.exec(`create or replace function public.nexus_ia_modo(p_negocio uuid) returns text language sql stable as $$ select 'en_horario' $$`);
  const r = await recibe(C, 'imagen', '', { id: '9', mime: 'image/jpeg' }); assert.equal(r.espera, true);
  const sigue = () => rpc("select public.nexus_mockup_sigue('whatsapp','100200300400',$1)", [C]);
  assert.equal(await sigue(), null);                                              // todavía no hay mockup: espera como siempre
  await como(ana); await rpc('select public.nexus_mockup_guarda_ajustes($1,$2)', [neg, { al_momento: true }]); await como('servicio');
  assert.equal((await sigue()).solo_mockup, true);                                // el dueño lo pidió al momento
  await como(ana); await rpc('select public.nexus_mockup_guarda_ajustes($1,$2)', [neg, { al_momento: false }]);
  const p = (await plat(C)).id; await como('servicio'); await rpc('select public.nexus_mockup_guarda(null,$1,$2)', [p, { diseno_ruta: ruta('png'), paso: 'prenda' }]);
  const s = await sigue(); assert.equal(s.contestar, true); assert.equal(s.platica_id, p);
  assert.equal(await rpc('select public.nexus_mockup_toma($1)', [p]), true); assert.equal(await rpc('select public.nexus_mockup_toma($1)', [p]), false);
  await rpc('select public.nexus_mockup_suelta($1,true)', [p]); assert.equal((await plat(C)).ia_espera_hasta, null);
});
await t('no se pasa del espacio del negocio', async () => {
  const p = (await plat(C1)).id; await como('servicio');
  await falla('select public.nexus_mockup_guarda(null,$1,$2)', [p, { diseno_ruta: ruta('png'), bytes: 160 * 1048576 }], /espacio/);
});
await t('se borra solo: sin aprobar al vencer, aprobado a los 60 días; lo borrado ya no abre', async () => {
  await db.exec('reset role'); await db.exec('delete from nexus_mockup_basura');
  const p = (await plat(C1)).id; await como('servicio');
  const v = await rpc('select public.nexus_mockup_guarda(null,$1,$2)', [p, { diseno_ruta: ruta('png'), resultado_ruta: ruta(), estado: 'listo', bytes: 400000 }]);
  const msj = await rpc("select public.nexus_ia_guarda_salida($1,'ia','Así queda','enviado','wamid.z1','',$2,'imagen',false,'')", [p, { mockup: v.id, ruta: v.resultado_ruta }]);
  assert.deepEqual(await rpc('select public.nexus_mockup_basura_toma()'), []);
  await db.exec('reset role'); await db.query("update nexus_mockups set vence = now() - interval '1 minute' where id=$1", [v.id]); await como('servicio');
  const r = await rpc('select public.nexus_mockup_basura_toma()'); assert.equal(r.length, 2);
  await db.exec('reset role'); const f = await uno('select * from nexus_mockups where id=$1', [v.id]); assert.equal(f.estado, 'cerrado'); assert.equal(f.diseno_ruta, ''); assert.equal(f.bytes, 0);
  const g = await uno('select media from nexus_mensajes where id=$1', [msj.mensaje_id]); assert.equal(g.media.ruta, undefined); assert.equal(g.media.borrado, true);
  await como('servicio'); await rpc('select public.nexus_mockup_basura_lista($1)', [JSON.stringify(r)]); assert.deepEqual(await rpc('select public.nexus_mockup_basura_toma()'), []);
  await db.exec('reset role'); await db.query("update nexus_mockups set aprobado_el = now() - interval '61 days' where id=$1", [m.id]); await como('servicio');
  assert.equal((await rpc('select public.nexus_mockup_basura_toma()')).length, 2); assert.equal(await rpc('select public.nexus_mockup_por_token($1)', [m.token]), null);
});
await t('quitar la foto o el negocio manda sus archivos a borrar', async () => {
  await como(ana); await rpc('select public.nexus_mockup_quita_prenda($1)', [prenda]); await db.exec('reset role');
  assert.ok((await uno('select count(*)::int c from nexus_mockup_basura')).c >= 1);
  await db.exec('delete from nexus_mockup_basura'); await db.query('delete from nexus_negocios where id=$1', [neg]);
  assert.ok((await uno('select count(*)::int c from nexus_mockup_basura')).c >= 1);
});
await t('nadie lee las tablas directo', async () => { await como(ana); for (const x of ['nexus_mockups', 'nexus_mockup_prendas', 'nexus_mockup_ajustes', 'nexus_mockup_basura']) await falla('select * from public.' + x, [], /permission denied/); });
console.log('\n' + ok + ' pruebas bien');
