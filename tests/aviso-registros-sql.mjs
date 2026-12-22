/* SQL 74: aviso por cada negocio nuevo. Corre contra Postgres real en memoria (PGlite).
   pg_net no existe en PGlite: se reemplaza por una función net.http_post que sólo anota la llamada. */
import fs from 'node:fs';import assert from 'node:assert/strict';
const {PGlite}=await import(process.env.PGLITE_MODULE||'../tmp/stripe/qa/package/dist/index.js');
const db=new PGlite();
await db.exec(`create role anon; create role authenticated; create role service_role;
create schema auth; create schema net;
create table auth.users(id uuid primary key default gen_random_uuid(), email text, created_at timestamptz default now(), raw_user_meta_data jsonb default '{}', raw_app_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table net.llamadas(id serial, url text, body jsonb);
create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint language plpgsql as $$begin if current_setting('qa.falla_red',true)='si' then raise exception 'sin red'; end if; insert into net.llamadas(url,body) values(url,body); return 1; end$$;
grant usage on schema auth, public to anon, authenticated, service_role;
grant execute on all functions in schema auth to anon, authenticated, service_role;
create table cuentas(id uuid primary key default gen_random_uuid(), nombre text not null default 'Mi taller', plan text not null default 'prueba', estado text default 'activa', vence timestamptz default now()+interval '15 days', producto text, productos text[], es_prueba boolean not null default false, alta_completa boolean default false, creada timestamptz not null default now());
create table perfiles(id uuid primary key, cuenta_id uuid, nombre text, correo text, rol text);
create table membresias(usuario_id uuid, cuenta_id uuid, rol text, creado timestamptz default now(), primary key(usuario_id,cuenta_id));
create table cuentas_registro(cuenta_id uuid primary key, responsable text, telefono text, ciudad text, estado text, giro text);
create table staff(id uuid primary key);
create function es_staff() returns boolean language sql stable security definer as $$select exists(select 1 from staff where id=auth.uid())$$;
grant select on all tables in schema public to authenticated;`);
const sql=fs.readFileSync(new URL('../sql/74-aviso-de-registros.sql',import.meta.url),'utf8').replace('create extension if not exists pg_net;','');
await db.exec(sql);await db.exec(sql); // se puede correr dos veces
const uno=async(q,p)=>(await db.query(q,p)).rows[0];
const como=async(id)=>db.exec(id?`set request.jwt.claim.sub='${id}'`:`reset request.jwt.claim.sub`);

// 1. Alta con correo: el negocio, su dueño y el aviso nacen juntos.
const ana=(await uno(`insert into auth.users(email,raw_user_meta_data) values('ana@ejemplo.mx','{"codigo":"hm-2xjyhf"}') returning id`)).id;
await db.exec('begin');
const neg=(await uno(`insert into cuentas(nombre,producto,productos,es_prueba) values('Estampados Ana','taller',array['taller'],true) returning id`)).id;
await db.query(`insert into perfiles values($1,$2,'Ana López','ana@ejemplo.mx','admin')`,[ana,neg]);
await db.query(`insert into membresias(usuario_id,cuenta_id,rol) values($1,$2,'admin')`,[ana,neg]);
await db.exec('commit');
let a=await uno(`select * from avisos_altas where cuenta_id=$1`,[neg]);
assert.equal(a.estado,'pendiente');assert.equal(a.por_lab,false);
assert.equal((await uno(`select count(*)::int n from net.llamadas`)).n,1,'llama a la función al nacer el negocio');
assert.match((await uno(`select url from net.llamadas`)).url,/\/functions\/v1\/aviso-alta$/);

// 2. La función toma el aviso con todos los datos, una sola vez.
let t=(await uno(`select avisos_altas_toma(10) j`)).j;
assert.equal(t.length,1);const d=t[0];
assert.equal(d.negocio,'Estampados Ana');assert.deepEqual(d.sistemas,['taller']);assert.equal(d.es_prueba,true);
assert.equal(d.correo,'ana@ejemplo.mx');assert.equal(d.nombre,'Ana López');assert.equal(d.proveedor,'email');
assert.equal(d.codigo,'HM-2XJYHF');assert.equal(d.usuario_nuevo,true);assert.equal(d.otros_negocios,0);
assert.equal(JSON.stringify(d).includes('telefono'),false,'sin teléfono');
assert.equal((await uno(`select avisos_altas_toma(10) j`)).j.length,0,'no sale dos veces');
await db.query(`select avisos_altas_marca($1,true,null)`,[d.aviso]);
assert.equal((await uno(`select estado from avisos_altas where id=$1`,[d.aviso])).estado,'enviado');

// 3. «Agregar un negocio» de alguien que ya tenía cuenta: aviso con otros_negocios = 1.
await como(ana);
const neg2=(await uno(`insert into cuentas(nombre,producto) values('Ana Café','restaurant') returning id`)).id;
await db.query(`insert into membresias(usuario_id,cuenta_id,rol) values($1,$2,'admin')`,[ana,neg2]);
await como(null);
t=(await uno(`select avisos_altas_toma(10) j`)).j;
assert.equal(t[0].otros_negocios,1);assert.equal(t[0].usuario_nuevo,false);assert.deepEqual(t[0].sistemas,['restaurant']);
await db.query(`select avisos_altas_marca($1,false,'Resend dijo que no')`,[t[0].aviso]);
assert.equal((await uno(`select estado from avisos_altas where id=$1`,[t[0].aviso])).estado,'error');
// El error se reintenta solo en la siguiente vuelta.
assert.equal((await uno(`select avisos_altas_toma(10) j`)).j.length,1);

// 4. Si la llamada falla, el registro NO se detiene.
await db.exec(`set qa.falla_red='si'`);
const neg3=(await uno(`insert into cuentas(nombre,producto) values('Sin red','tiendita') returning id`)).id;
await db.exec(`reset qa.falla_red`);
assert.ok(neg3,'el negocio nació aunque la red falló');
assert.equal((await uno(`select estado from avisos_altas where cuenta_id=$1`,[neg3])).estado,'pendiente');

// 5. Apagado: no llama, pero sí apunta.
await db.exec(`update avisos_altas_ajustes set activo=false`);
const antes=(await uno(`select count(*)::int n from net.llamadas`)).n;
await uno(`insert into cuentas(nombre) values('Apagado') returning id`);
assert.equal((await uno(`select count(*)::int n from net.llamadas`)).n,antes);
await db.exec(`update avisos_altas_ajustes set activo=true`);

// 6. El Lab: sólo el equipo ve la lista y marca vistos.
const yo=(await uno(`insert into auth.users(email) values('equipo@ejemplo.mx') returning id`)).id;
await db.query(`insert into staff values($1)`,[yo]);
await como(ana);
await assert.rejects(db.query(`select lab_altas_lista(50)`),/equipo de Nuvoor/);
await assert.rejects(db.query(`select lab_altas_visto()`),/equipo de Nuvoor/);
await como(yo);
let l=(await uno(`select lab_altas_lista(50) j`)).j;
assert.equal(l.filas.length,4);assert.equal(l.sin_ver,4);assert.equal(l.activo,true);
assert.equal(l.filas[0].negocio,'Apagado','el más reciente arriba');
assert.equal(l.filas.find(f=>f.negocio==='Estampados Ana').estado_aviso,'enviado');
assert.equal((await uno(`select lab_altas_visto() n`)).n,4);
assert.equal((await uno(`select lab_altas_lista(50) j`)).j.sin_ver,0);
const r=(await uno(`select lab_altas_reintenta() n`)).n;assert.ok(r>=1);
// Un negocio creado desde el Lab queda marcado.
const neg5=(await uno(`insert into cuentas(nombre) values('Desde el Lab') returning id`)).id;
assert.equal((await uno(`select por_lab from avisos_altas where cuenta_id=$1`,[neg5])).por_lab,true);
await como(null);

// 7. Nadie fuera del servidor puede tomar ni marcar avisos ni escribir la tabla.
for(const f of ['avisos_altas_toma(integer)','avisos_altas_marca(bigint,boolean,text)','avisos_altas_datos(uuid)','avisos_altas_despierta()']){
  assert.equal((await uno(`select has_function_privilege('authenticated','public.${f}','execute') p`)).p,false,f);
  assert.equal((await uno(`select has_function_privilege('anon','public.${f}','execute') p`)).p,false,f);
}
assert.equal((await uno(`select has_table_privilege('authenticated','public.avisos_altas','insert') p`)).p,false);
assert.equal((await uno(`select has_table_privilege('authenticated','public.avisos_altas_ajustes','select') p`)).p,false);
assert.equal((await uno(`select nuvoor_aviso_altas_disponible() p`)).p,true);
console.log('SQL 74 aviso de registros: alta, agregar negocio, sin red, apagado, Lab y permisos: OK');
