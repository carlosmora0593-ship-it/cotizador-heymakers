/* SQL 75: Nexus como producto aparte, privado. Corre contra Postgres real en memoria (PGlite).
   Correr:  PGLITE_MODULE=/ruta/a/pglite/dist/index.js node tests/nexus-producto-sql.mjs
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
const sql = fs.readFileSync(new URL('../sql/75-nexus-producto.sql', import.meta.url), 'utf8');
await db.exec(sql); await db.exec(sql); // se puede correr dos veces

const uno = async (q, p) => (await db.query(q, p)).rows[0];
const como = async (id) => { await db.exec('reset role'); if (id) { await db.exec(`set request.jwt.claim.sub='${id}'`); await db.exec('set role authenticated'); } else await db.exec('reset request.jwt.claim.sub'); };
const falla = async (q, p, re) => { await assert.rejects(db.query(q, p), re); };
const rpc = async (q, p) => Object.values(await uno(q, p))[0];

const id = async (email) => (await uno('insert into auth.users(email) values($1) returning id', [email])).id;
const carlos = await id('dueno@nuvoor.invalid'), staffer = await id('equipo@nuvoor.invalid');
const ana = await id('Ana@Negocio.invalid'), beto = await id('beto@otro.invalid');
await db.query("insert into staff values($1,'dueno'),($2,'soporte')", [carlos, staffer]);

// 1. Sin estar en la lista no entra (aunque tenga sesión).
await como(ana);
assert.equal((await rpc('select public.nexus_mis_negocios()')).acceso, false);
await falla("select public.nexus_crea_negocio('Expos Lumen','expos')", [], /privado/);
// Las tablas no se leen directo.
await falla('select * from public.nexus_negocios', [], /permission denied/);
await falla('select * from public.nexus_acceso', [], /permission denied/);

// 2. El staff entra siempre; sólo el dueño de Nuvoor cambia la lista.
await como(staffer);
assert.equal((await rpc('select public.nexus_mis_negocios()')).acceso, true);
assert.equal((await rpc('select public.nexus_lab_acceso_lista()')).puede_cambiar, false);
await falla("select public.nexus_lab_acceso_agrega('ana@negocio.invalid','')", [], /dueño de Nuvoor/);
await como(carlos);
await falla("select public.nexus_lab_acceso_agrega('no es correo','')", [], /correo válido/);
await rpc("select public.nexus_lab_acceso_agrega('  ANA@negocio.invalid ','prueba de expos')");
const lista = await rpc('select public.nexus_lab_acceso_lista()');
assert.equal(lista.correos.length, 1); assert.equal(lista.correos[0].correo, 'ana@negocio.invalid'); assert.equal(lista.correos[0].tiene_cuenta, true);
await como(ana);
await falla('select public.nexus_lab_acceso_lista()', [], /equipo de Nuvoor/);

// 3. Ana entra (el correo se compara sin importar mayúsculas), crea su negocio y queda como dueña.
assert.equal((await rpc('select public.nexus_mis_negocios()')).acceso, true);
await falla("select public.nexus_crea_negocio('  ','expos')", [], /nombre del negocio/);
const neg = (await rpc("select public.nexus_crea_negocio('Expos Lumen','Organizador de expos','Ana')")).id;
const mis = await rpc('select public.nexus_mis_negocios()');
assert.equal(mis.negocios.length, 1); assert.equal(mis.negocios[0].rol, 'dueno'); assert.equal(mis.negocios[0].plan, 'pro');

// 4. Piezas de la base.
const p1 = (await rpc("select public.nexus_guarda_pieza($1,null,'producto','Stand 3x3','Mampara, contacto, mesa y 2 sillas',18000,'stand 3x3 chico')", [neg])).id;
await rpc("select public.nexus_guarda_pieza($1,null,'respuesta','¿Dónde me estaciono?','Hay estacionamiento en la puerta 2.',null,'estacionamiento estacionar coche')", [neg]);
await falla("select public.nexus_guarda_pieza($1,null,'nada','x','',null,'')", [neg], /tipo de pieza/);
await falla("select public.nexus_guarda_pieza($1,null,'producto','x','',-1,'')", [neg], /negativo/);
await rpc("select public.nexus_guarda_pieza($1,$2,'producto','Stand 3x3','Mampara, antepecho, contacto, mesa y 2 sillas',18500,'stand 3x3')", [neg, p1]);
let base = await rpc('select public.nexus_base_de($1)', [neg]);
assert.equal(base.length, 2); assert.equal(Number(base.find((b) => b.id === p1).precio), 18500);
const uso = await rpc('select public.nexus_uso_de($1)', [neg]);
assert.equal(uso.platicas, 0); assert.equal(uso.plan, 'pro');

// 5. Otra persona con acceso no ve ni cambia el negocio de Ana.
await como(carlos); await rpc("select public.nexus_lab_acceso_agrega('beto@otro.invalid','')");
await como(beto);
await falla('select public.nexus_base_de($1)', [neg], /No tienes acceso/);
await falla("select public.nexus_guarda_pieza($1,null,'producto','Robo','',1,'')", [neg], /Sólo el dueño/);
await falla('select public.nexus_borra_pieza($1)', [p1], /Sólo el dueño/);

// 6. Alguien del equipo ve la base pero no la cambia ni ve el plan.
await db.exec('reset role');
await db.query("insert into nexus_miembros(negocio_id,usuario_id,rol,nombre) values($1,$2,'equipo','Beto')", [neg, beto]);
await como(beto);
assert.equal((await rpc('select public.nexus_base_de($1)', [neg])).length, 2);
await falla("select public.nexus_guarda_pieza($1,null,'producto','Otro','',1,'')", [neg], /Sólo el dueño/);
await falla('select public.nexus_uso_de($1)', [neg], /Sólo el dueño ve el plan/);

// 7. Si Carlos quita a Ana de la lista, deja de entrar aunque tenga negocio.
await como(carlos); await rpc("select public.nexus_lab_acceso_quita('ana@negocio.invalid')");
await como(ana);
assert.equal((await rpc('select public.nexus_mis_negocios()')).acceso, false);
await falla('select public.nexus_base_de($1)', [neg], /No tienes acceso/);

// 8. Tope de 5 negocios por persona.
await como(staffer);
for (let i = 0; i < 5; i++) await rpc("select public.nexus_crea_negocio($1,'')", ['Prueba ' + i]);
await falla("select public.nexus_crea_negocio('Sexto','')", [], /hasta 5/);

// 9. El dueño borra una pieza.
await como(carlos); await rpc("select public.nexus_lab_acceso_agrega('ana@negocio.invalid','')");
await como(ana); await rpc('select public.nexus_borra_pieza($1)', [p1]);
base = await rpc('select public.nexus_base_de($1)', [neg]); assert.equal(base.length, 1);

assert.equal(await rpc('select public.nuvoor_nexus_producto_disponible()'), true);
console.log('SQL 75 Nexus producto privado: lista de acceso, negocios, base, equipo, uso y permisos: OK');
