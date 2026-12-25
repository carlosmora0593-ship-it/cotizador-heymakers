/* SQL 78: Ajustes de Nuvoor IA, usuarios y permisos. Postgres real en memoria (PGlite).
   Correr:  PGLITE_MODULE=/ruta/a/pglite/dist/index.js node tests/nuvoor-ia-equipo-sql.mjs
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
await db.exec(lee('75-nexus-producto.sql'));
await db.exec(lee('76-nuvoor-ia-canales.sql'));
await db.exec(lee('77-nuvoor-ia-numeros.sql'));
const sql78 = lee('78-nuvoor-ia-equipo.sql');
await db.exec(sql78); await db.exec(sql78); // se puede correr dos veces

const uno = async (q, p) => (await db.query(q, p)).rows[0];
const como = async (id) => { await db.exec('reset role'); await db.exec('reset request.jwt.claim.sub');
  if (id) { await db.exec(`set request.jwt.claim.sub='${id}'`); await db.exec('set role authenticated'); } };
const falla = async (q, p, re) => { await assert.rejects(db.query(q, p), re); };
const rpc = async (q, p) => Object.values(await uno(q, p))[0];
let ok = 0; const t = async (n, f) => { await f(); ok++; console.log('OK   ', n); };

const id = async (email) => (await uno('insert into auth.users(email) values($1) returning id', [email])).id;
const carlos = await id('dueno@nuvoor.invalid'), ana = await id('ana@expos.invalid'), eva = await id('eva@expos.invalid'), intruso = await id('intruso@otro.invalid');
await db.query("insert into staff values($1,'dueno')", [carlos]);
await como(carlos); await rpc("select public.nexus_lab_acceso_agrega('ana@expos.invalid','')");
await como(ana);
const neg = (await rpc("select public.nexus_crea_negocio('Expos Lumen','expos','Ana')")).id;

await t('el dueño ve a su equipo; nadie más lo puede ver ni tocar', async () => {
  await como(ana);
  const e = await rpc('select public.nexus_ia_equipo($1)', [neg]);
  assert.equal(e.miembros.length, 1); assert.equal(e.miembros[0].correo, 'ana@expos.invalid'); assert.equal(e.miembros[0].soy_yo, true);
  await como(intruso);
  await falla('select public.nexus_ia_equipo($1)', [neg], /Sólo el dueño/);
  await falla("select public.nexus_ia_invita($1,'yo@otro.invalid','','dueno')", [neg], /Sólo el dueño/);
  await falla('select * from public.nexus_invitaciones', [], /permission denied/);
});

await t('invitar a quien ya tiene cuenta lo agrega; quien no, entra solo al iniciar sesión', async () => {
  await como(ana);
  assert.equal((await rpc("select public.nexus_ia_invita($1,' Eva@Expos.invalid ','Eva','equipo')", [neg])).estado, 'agregado');
  await falla("select public.nexus_ia_invita($1,'eva@expos.invalid','','equipo')", [neg], /ya está en tu equipo/);
  await falla("select public.nexus_ia_invita($1,'no es correo','','equipo')", [neg], /correo válido/);
  assert.equal((await rpc("select public.nexus_ia_invita($1,'luis@expos.invalid','Luis','equipo')", [neg])).estado, 'invitado');
  const e = await rpc('select public.nexus_ia_equipo($1)', [neg]);
  assert.equal(e.miembros.length, 2); assert.equal(e.invitaciones.length, 1); assert.equal(e.invitaciones[0].correo, 'luis@expos.invalid');
  // Eva no está en Lab → Nexus privado, pero entra porque la invitó el dueño.
  await como(eva);
  assert.equal(await rpc('select public.nexus_puedo_entrar()'), true);
  const mis = await rpc('select public.nexus_mis_negocios()');
  assert.equal(mis.negocios[0].rol, 'equipo');
  await falla('select public.nexus_ia_equipo($1)', [neg], /Sólo el dueño/);
  // Luis abre su cuenta después: al entrar se acepta la invitación.
  await db.exec('reset role'); const luis = await id('luis@expos.invalid');
  await como(luis);
  assert.equal(await rpc('select public.nexus_puedo_entrar()'), false);
  assert.equal((await rpc('select public.nexus_ia_acepta_invitaciones()')).aceptadas, 1);
  assert.equal(await rpc('select public.nexus_puedo_entrar()'), true);
  assert.equal((await rpc('select public.nexus_mis_negocios()')).negocios[0].nombre, 'Expos Lumen');
  await como(intruso);
  assert.equal(await rpc('select public.nexus_puedo_entrar()'), false);
  assert.equal((await rpc('select public.nexus_ia_acepta_invitaciones()')).aceptadas, 0);
});

await t('cambiar rol y quitar: el negocio nunca se queda sin dueño', async () => {
  await como(ana);
  await falla('select public.nexus_ia_cambia_rol($1,$2,$3)', [neg, ana, 'equipo'], /al menos un dueño/);
  await falla('select public.nexus_ia_quita_miembro($1,$2)', [neg, ana], /al menos un dueño/);
  await rpc('select public.nexus_ia_cambia_rol($1,$2,$3)', [neg, eva, 'dueno']);
  await como(eva);
  assert.equal((await rpc('select public.nexus_ia_equipo($1)', [neg])).miembros.length, 3);
  await rpc('select public.nexus_ia_cambia_rol($1,$2,$3)', [neg, ana, 'equipo']);
  await como(ana);
  await falla('select public.nexus_ia_equipo($1)', [neg], /Sólo el dueño/);
  await como(eva);
  await rpc('select public.nexus_ia_quita_miembro($1,$2)', [neg, ana]);
  await como(ana);
  // Ana sigue en Lab → Nexus privado, pero ya no ve ese negocio.
  assert.equal((await rpc('select public.nexus_mis_negocios()')).negocios.length, 0);
});

await t('invitación cancelada y mi nombre', async () => {
  await como(eva);
  await rpc("select public.nexus_ia_invita($1,'sol@expos.invalid','Sol','equipo')", [neg]);
  const inv = (await rpc('select public.nexus_ia_equipo($1)', [neg])).invitaciones[0];
  await como(intruso); await falla('select public.nexus_ia_cancela_invitacion($1)', [inv.id], /no existe/);
  await como(eva); await rpc('select public.nexus_ia_cancela_invitacion($1)', [inv.id]);
  assert.equal((await rpc('select public.nexus_ia_equipo($1)', [neg])).invitaciones.length, 0);
  await rpc("select public.nexus_ia_mi_nombre($1,'Eva Ruiz')", [neg]);
  assert.equal((await rpc('select public.nexus_ia_equipo($1)', [neg])).miembros.find((m) => m.soy_yo).nombre, 'Eva Ruiz');
  await como(intruso); await falla("select public.nexus_ia_mi_nombre($1,'x')", [neg], /No estás/);
});

await t('asignar pláticas: cualquiera del equipo; se cuentan por persona y se sueltan al quitar a alguien', async () => {
  await db.exec('reset role');
  const canal = (await uno("insert into nexus_canales(negocio_id, red, cuenta, nombre, estado) values($1,'whatsapp','100200300400','Prueba','activo') returning id", [neg])).id;
  const pl = (await uno("insert into nexus_platicas(negocio_id, canal_id, contacto) values($1,$2,'5214430000001') returning id", [neg, canal])).id;
  const luis = (await uno("select id from auth.users where email='luis@expos.invalid'")).id;
  await como(luis);
  const per = await rpc('select public.nexus_ia_personas($1)', [neg]);
  assert.ok(per.personas.length >= 2); assert.equal(JSON.stringify(per).includes('@'), false, 'el equipo no ve correos');
  await rpc('select public.nexus_ia_asigna($1,$2)', [pl, luis]);
  assert.equal((await rpc('select public.nexus_ia_personas($1)', [neg])).asignadas[pl], luis);
  await falla('select public.nexus_ia_asigna($1,$2)', [pl, intruso], /no está en tu equipo/);
  await como(intruso); await falla('select public.nexus_ia_asigna($1,null)', [pl], /no existe/);
  await como(eva);
  assert.equal((await rpc('select public.nexus_ia_equipo($1)', [neg])).miembros.find((m) => m.correo === 'luis@expos.invalid').platicas, 1);
  await rpc('select public.nexus_ia_quita_miembro($1,$2)', [neg, luis]);
  assert.equal((await rpc('select public.nexus_ia_personas($1)', [neg])).asignadas[pl], undefined);
});

await t('el SQL 78 está igual en Lab → Base de datos y con su señal', async () => {
  const lab = fs.readFileSync(new URL('../public/lab.html', import.meta.url), 'utf8');
  const tag = lab.match(/<script data-sql78>window\.__MIGRACIONES\.push\(([\s\S]*?)\);<\/script>/);
  assert.ok(tag, 'falta el SQL 78 en lab.html');
  const m = Function('return (' + tag[1] + ')')();
  assert.equal(m.sql, sql78);
  assert.match(lab, /"78-nuvoor-ia-equipo\.sql":\s*"nuvoor_ia_equipo_disponible"/);
});

console.log(`\nSQL 78 Nuvoor IA usuarios (${ok} pruebas): OK`);
