/* SQL 63: alta segura. Nadie recibe la prueba sin aviso de privacidad y datos mínimos, y el negocio
   no guarda nada hasta terminar su registro. Corre contra Postgres real en memoria (PGlite). */
import fs from 'node:fs';import assert from 'node:assert/strict';
const {PGlite}=await import(process.env.PGLITE_MODULE||'../tmp/stripe/qa/package/dist/index.js');
const db=new PGlite();
/* Doble mínimo de Supabase y de las tablas que el SQL 63 toca. */
await db.exec(`create role anon; create role authenticated;
create schema auth;
create table auth.users(id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb, invited_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function auth.role() returns text language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claim.role',true),''),'service_role')$$;
grant usage on schema auth, public to anon, authenticated;
grant execute on all functions in schema auth to anon, authenticated;
create table cuentas(id uuid primary key default gen_random_uuid(), nombre text not null default 'Mi taller', plan text not null default 'prueba', estado text not null default 'activa', vence timestamptz default now()+interval '15 days', ciclo text, mp_preapproval_id text, producto text, productos text[], es_prueba boolean not null default false, codigo text, creada timestamptz not null default now());
create table perfiles(id uuid primary key references auth.users(id), cuenta_id uuid, cuenta_activa uuid, nombre text, correo text, rol text);
create table membresias(usuario_id uuid, cuenta_id uuid, rol text, creado timestamptz default now());
create table documentos(cuenta_id uuid, coleccion text, doc_id text, cuerpo jsonb, actualizado timestamptz);
create table codigos(codigo text primary key, activo boolean default true, vence timestamptz, usos int default 0, usos_max int default 0, curso text, plan text, dias int);
create table ajustes_publicos(clave text primary key, valor jsonb);
insert into ajustes_publicos values ('altas','{"abiertas":false}');
create table staff(id uuid primary key);
create table plan_timbres(plan text primary key, incluye int, sobre numeric);
insert into plan_timbres values ('prueba',20,2),('maker',100,2);
create function es_staff() returns boolean language sql stable security definer as $$select exists(select 1 from staff where id=auth.uid())$$;
create function rol_en(c uuid) returns text language sql stable security definer as $$select rol from membresias where usuario_id=auth.uid() and cuenta_id=c limit 1$$;
create function es_miembro(c uuid) returns boolean language sql stable security definer as $$select rol_en(c) is not null$$;
create function mi_cuenta() returns uuid language sql stable security definer as $$select cuenta_activa from perfiles where id=auth.uid()$$;
create function altas_abiertas() returns boolean language sql stable security definer as $$select coalesce((select (valor->>'abiertas')::boolean from ajustes_publicos where clave='altas'),false)$$;
create function revisa_codigo(p_codigo text) returns jsonb language plpgsql stable security definer as $$declare c record;begin select * into c from codigos where codigo=upper(btrim(p_codigo)); if not found or not c.activo then return jsonb_build_object('ok',false);end if; return jsonb_build_object('ok',true,'plan',c.plan,'dias',c.dias);end$$;
create function al_crear_usuario() returns trigger language plpgsql security definer as $$begin insert into cuentas(nombre) values('vieja'); return new; end$$;
create trigger crear_cuenta_al_registrarse after insert on auth.users for each row execute function al_crear_usuario();
-- protege_suscripcion de SQL 19
create function protege_suscripcion() returns trigger language plpgsql as $$begin if coalesce(current_setting('makers.cambio_autorizado',true),'')='si' then return new; end if; if auth.role()='authenticated' then new.plan:=old.plan;new.estado:=old.estado;new.vence:=old.vence;new.producto:=old.producto; end if; return new; end$$;
create trigger no_tocar_suscripcion before update on cuentas for each row execute function protege_suscripcion();
alter table cuentas enable row level security;
create policy cuentas_ver on cuentas for select using (es_miembro(id));
create policy cuentas_editar on cuentas for update using (es_miembro(id)) with check (es_miembro(id));
alter table documentos enable row level security;
create policy doc_todo on documentos for all using (rol_en(cuenta_id)='admin') with check (rol_en(cuenta_id)='admin');
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select on ajustes_publicos to anon;
`);
const viejo='00000000-0000-0000-0000-000000000001';
await db.query("insert into cuentas(id,nombre,plan,estado) values($1,'Vieja','pro','activa')",[viejo]); /* existía antes del 63 */
const sql=fs.readFileSync('sql/63-alta-segura.sql','utf8');
await db.exec(sql);await db.exec(sql);   /* se puede correr dos veces */
const one=async(s,p=[])=>(await db.query(s,p)).rows[0];
const alta=(id,meta)=>db.query('insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)',[id,id.slice(-2)+'@x.mx',JSON.stringify(meta)]);
const uid=n=>'00000000-0000-0000-0000-0000000000'+n;
async function as(id,fn){await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claim.role','authenticated',false)",[id]);await db.exec('set role authenticated');try{return await fn();}finally{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.role','',false)");}}
const AV='2026-12-15';

/* 1-4: sin cuentas abiertas ni código, sin aviso, aviso viejo o sin nombre: no hay cuenta */
await assert.rejects(alta(uid('a1'),{nombre:'Ana Ruiz',negocio:'Imprenta A',aviso_privacidad:AV}),/ALTAS_CERRADAS/);
await db.exec(`update ajustes_publicos set valor='{"abiertas":true}'`);
await assert.rejects(alta(uid('b0'),{nombre:'Beto',negocio:'Imprenta B'}),/FALTA_AVISO_PRIVACIDAD/);
await assert.rejects(alta(uid('b0'),{nombre:'Beto L',negocio:'Imprenta B',aviso_privacidad:'2025-01-01'}),/FALTA_AVISO_PRIVACIDAD/);
await assert.rejects(alta(uid('b0'),{negocio:'Imprenta B',aviso_privacidad:AV}),/FALTAN_DATOS/);

/* 5: alta correcta → prueba de 15 días, registro pendiente y constancia del aviso */
await alta(uid('b1'),{nombre:'Beto López',negocio:'Imprenta B',aviso_privacidad:AV,producto:'taller'});
const b=await one("select c.*,(select count(*)::int from aceptaciones_legales a where a.cuenta_id=c.id) acept from cuentas c join membresias m on m.cuenta_id=c.id where m.usuario_id=$1",[uid('b1')]);
assert.equal(b.plan,'prueba');assert.equal(b.alta_completa,false);assert.equal(b.acept,1);
assert.ok(new Date(b.vence)>Date.now()+14*864e5);

/* 6: con cuentas cerradas, un código válido sí deja entrar */
await db.exec(`update ajustes_publicos set valor='{"abiertas":false}';insert into codigos(codigo,plan,dias) values('HM-CURSO','maker',30)`);
await alta(uid('c1'),{nombre:'Caro Díaz',negocio:'Taller C',aviso_privacidad:AV,codigo:'hm-curso'});
assert.equal((await one('select count(*)::int n from membresias where usuario_id=$1',[uid('c1')])).n,1);

/* 7: la persona que invita el dueño no abre negocio propio ni falla */
await alta(uid('d1'),{nombre:'Dani',invitado:true});
assert.equal((await one('select count(*)::int n from membresias where usuario_id=$1',[uid('d1')])).n,0);

await as(uid('b1'),async()=>{
  /* 8: incompleto no guarda nada del negocio; soporte sí */
  await assert.rejects(db.query("insert into documentos select cuenta_id,'cotizaciones','c1','{}' from membresias where usuario_id=auth.uid()"),/ALTA_INCOMPLETA/);
  await db.query("insert into documentos select cuenta_id,'soporte','s1','{}' from membresias where usuario_id=auth.uid()");
  /* 9: marcarse completo desde el navegador no sirve */
  await db.query('update cuentas set alta_completa=true where id=mi_cuenta()');
  assert.equal((await one('select alta_completa from cuentas where id=mi_cuenta()')).alta_completa,false);
  /* 10: las constancias sólo las escribe la base */
  await assert.rejects(db.query("insert into aceptaciones_legales(usuario_id,documento,version) values(auth.uid(),'aviso_privacidad','x')"),/permission denied/);
  await assert.rejects(db.query("insert into cuentas_registro(cuenta_id,responsable,telefono,ciudad,estado) values(mi_cuenta(),'a','1','b','c')"),/permission denied/);
  /* 11 */
  const e=(await one('select alta_estado() r')).r;
  assert.equal(e.pendiente,true);assert.equal(e.aviso_aceptado,true);assert.equal(e.admin,true);
  /* 12: datos malos */
  await assert.rejects(db.query(`select completar_alta(mi_cuenta(),'{"negocio":"Imprenta B","responsable":"Beto López","telefono":"123","ciudad":"Morelia","estado":"Michoacán"}')`));
  await assert.rejects(db.query(`select completar_alta(mi_cuenta(),'{"negocio":"Imprenta B","responsable":"Beto López","telefono":"4431234567","ciudad":"Morelia","estado":"Narnia"}')`));
  /* 13: datos buenos → completo, no alarga la prueba, ya guarda */
  const r=(await one(`select completar_alta(mi_cuenta(),'{"negocio":"Imprenta Beto","responsable":"Beto López","telefono":"+52 443 123 4567","ciudad":"Morelia","estado":"Michoacán","giro":"Serigrafía"}') r`)).r;
  assert.equal(r.ok,true);
  const c=await one('select * from cuentas where id=mi_cuenta()');
  assert.equal(c.nombre,'Imprenta Beto');assert.equal(c.alta_completa,true);assert.ok(c.alta_completada);
  assert.equal(+new Date(c.vence),+new Date(b.vence));
  await db.query("insert into documentos select cuenta_id,'cotizaciones','c2','{}' from membresias where usuario_id=auth.uid()");
});
assert.equal((await one('select telefono from cuentas_registro where cuenta_id=$1',[b.id])).telefono,'4431234567');

/* 14: nadie completa el registro de un negocio ajeno */
await alta(uid('e1'),{nombre:'Eva Mora',negocio:'Store E',aviso_privacidad:AV,codigo:'HM-CURSO'});
const caro=(await one('select cuenta_id from membresias where usuario_id=$1',[uid('c1')])).cuenta_id;
await as(uid('e1'),()=>assert.rejects(db.query(`select completar_alta($1,'{"negocio":"X","responsable":"Eva Mora","telefono":"4431234567","ciudad":"Morelia","estado":"Michoacán"}')`,[caro])));

/* 15: negocio extra nace pendiente; el aviso ya aceptado no se vuelve a pedir */
const extra=uid('f1');
await db.query("insert into cuentas(id,nombre,producto) values($1,'Restaurant Eva','restaurant')",[extra]);
await db.query("insert into membresias values($1,$2,'admin')",[uid('e1'),extra]);
await as(uid('e1'),async()=>{
  const e=(await one('select alta_estado($1) r',[extra])).r;
  assert.equal(e.pendiente,true);assert.equal(e.aviso_aceptado,true);
  assert.equal((await one(`select completar_alta($1,'{"negocio":"Restaurant Eva","responsable":"Eva Mora","telefono":"4431234567","ciudad":"Morelia","estado":"Michoacán"}') r`,[extra])).r.ok,true);
});

/* 16: las cuentas que ya existían siguen igual y la prueba ya no trae timbres */
assert.equal((await one('select alta_completa from cuentas where id=$1',[viejo])).alta_completa,true);
await db.query("insert into documentos values($1,'cotizaciones','v1','{}')",[viejo]);
assert.equal((await one("select incluye from plan_timbres where plan='prueba'")).incluye,0);
console.log('alta-segura-sql: ok');
