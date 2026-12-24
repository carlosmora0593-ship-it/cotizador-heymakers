// SQL 94 · Planes Maker y Pro Multisucursal: migración, módulos, códigos y tope de timbres.
// Correr: node tests/planes-maker-pro.mjs   (PGLITE=ruta/a/pglite/dist/index.js para otra copia de PGlite)
import fs from 'node:fs';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
const {PGlite}=await import(process.env.PGLITE||'../tmp/stripe/qa/package/dist/index.js');const db=new PGlite();
const schema=fs.readFileSync('tests/lab-operacion-sql.mjs','utf8').match(/await db.exec\(`([\s\S]*?)`\);/)[1];await db.exec(schema);
await db.exec(`alter table cuentas add column producto text default 'taller';alter table cuentas add column productos text[] default array['taller','restaurant','tiendita'];
alter table cuentas add column estado text default 'activa';alter table cuentas add column plan text default 'pro';alter table cuentas add column vence timestamptz default now()+interval '1 month';
alter table cuentas add column es_prueba boolean default false;alter table cuentas add column codigo text;alter table cuentas add column ciclo text;alter table cuentas add column forma_pago text;alter table cuentas add column cobro_fallido timestamptz;
alter table membresias add column creado timestamptz default now();alter table cuentas add column if not exists creado timestamptz default now();alter table cuentas add column alta_completa boolean not null default true;alter table auth.users add column email text;
alter table lab_bitacora add column antes jsonb;alter table lab_bitacora add column cuenta_id uuid;alter table lab_bitacora add column correo text;
create table documentos(cuenta_id uuid,coleccion text,doc_id text,cuerpo jsonb,total numeric,fecha timestamptz,actualizado timestamptz,primary key(cuenta_id,coleccion,doc_id));
create table codigos(codigo text primary key,curso text,plan text not null default 'maker' check (plan in ('basico','maker','pro')),dias int default 15,usos int default 0,usos_max int default 0,activo boolean default true,vence timestamptz);
create table plan_timbres(plan text primary key,incluye int not null default 0,sobre numeric(10,2) not null default 2);
insert into plan_timbres values('ninguno',0,0),('basico',0,0),('prueba',20,2),('maker',100,2),('pro',300,2);
create table pagos_pendientes(id bigserial primary key,cuenta_id uuid,plan text,ciclo text,monto numeric,referencia text,forma text,estado text,aplicado timestamptz,aplicado_por uuid);
create table rest_personal_accesos(id uuid default gen_random_uuid(),cuenta_id uuid,activo boolean default true,persona_id text,correo text,estado text,enviada timestamptz,aceptada timestamptz);
create function rest_personal_admin(uuid) returns boolean language sql as $$select true$$;
create function protege_suscripcion() returns trigger language plpgsql as $$begin
 if coalesce(current_setting('makers.cambio_autorizado',true),'')='si' then return new;end if;
 if current_user='authenticated' then new.plan:=old.plan;end if;return new;end$$;
create trigger protege before update on cuentas for each row execute function protege_suscripcion();`);
for(const f of ['26-lab-publicidad-facturas.sql','27-facturapi-pruebas.sql','28-facturacion-ventas-prueba.sql','51-lab-productos-y-anunciantes.sql',
  '52-cfdi-cancelacion-refacturacion.sql','53_lab_facturar_ficha.sql'])await db.exec(fs.readFileSync('sql/'+f,'utf8'));
const query=async(s,p=[]) => (await db.query(s,p)).rows,one=async(s,p=[]) => (await query(s,p))[0];
async function as(id,fn){await query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.exec('set role authenticated');try{return await fn();}finally{await db.exec('reset role');}}

// ---- Cuentas de antes ----
const owner=randomUUID(),staff=randomUUID(),otro=randomUUID();
await query('insert into auth.users values($1),($2),($3)',[owner,staff,otro]);await query("insert into staff values($1,'Lab QA','dueno')",[staff]);
const ids={};
for(const [k,prod,plan] of [['tb','taller','basico'],['tm','taller','maker'],['tp','taller','pro'],['rb','restaurant','basico'],['rm','restaurant','maker'],
  ['re','restaurant','multiempresa'],['sb','tiendita','basico'],['sm','tiendita','maker'],['pr','taller','prueba'],['ni','taller','ninguno']]){
 ids[k]=randomUUID();await query('insert into cuentas(id,nombre,producto,plan) values($1,$2,$3,$4)',[ids[k],'QA '+k,prod,plan]);
 await query("insert into membresias(usuario_id,cuenta_id,rol) values($1,$2,'admin')",[owner,ids[k]]);
}
await query("insert into codigos(codigo,curso,plan) values('HM-AAAAAA','Curso QA','basico'),('HM-BBBBBB','Curso QA','pro')");

const sql54=fs.readFileSync('sql/94-planes-maker-pro.sql','utf8');
await db.exec(sql54);
const plan=async k=>(await one('select plan from cuentas where id=$1',[ids[k]])).plan;
const esperado={tb:'maker',tm:'maker',tp:'pro',rb:'maker',rm:'pro',re:'pro',sb:'maker',sm:'pro',pr:'prueba',ni:'ninguno'};
for(const [k,v] of Object.entries(esperado))assert.equal(await plan(k),v,'migración '+k);
assert.equal((await one('select count(*)::int n from planes_v2_cambios')).n,6);

// Correrlo otra vez no vuelve a mover a nadie, ni a un Restaurant Maker nuevo.
const nuevoRest=randomUUID();await query("insert into cuentas(id,nombre,producto,plan) values($1,'Rest nuevo','restaurant','maker')",[nuevoRest]);
await db.exec(sql54);await db.exec(sql54);
assert.equal((await one('select plan from cuentas where id=$1',[nuevoRest])).plan,'maker');
assert.equal((await one('select count(*)::int n from planes_v2_cambios')).n,6);
assert.equal((await one('select nuvoor_planes_v2_disponible() a')).a,true);

// ---- Maker abre todos los módulos ----
await query("create trigger limite before insert or update on documentos for each row execute function limite_del_plan()");
for(const col of ['ventas','caja','compras','proveedores','inventario','clientes','cotizaciones','checador','prenomina','vales','herramienta'])
 await query("insert into documentos(cuenta_id,coleccion,doc_id,cuerpo) values($1,$2,'x','{}')",[ids.tm,col]);
await assert.rejects(query("insert into documentos(cuenta_id,coleccion,doc_id,cuerpo) values($1,'ventas','x','{}')",[ids.ni]),/SIN_PLAN/);
await query("update cuentas set vence=now()-interval '1 day' where id=$1",[ids.tb]);
await assert.rejects(query("insert into documentos(cuenta_id,coleccion,doc_id,cuerpo) values($1,'ventas','x','{}')",[ids.tb]),/SUSCRIPCION_VENCIDA/);
await query("update cuentas set vence=now()+interval '1 month' where id=$1",[ids.tb]);

// ---- Códigos: todo es Maker ----
assert.deepEqual((await query('select distinct plan from codigos')).map(r=>r.plan),['maker']);
await query("insert into codigos(codigo,curso,plan) values('HM-CCCCCC','Viejo','basico')");
assert.equal((await one("select plan from codigos where codigo='HM-CCCCCC'")).plan,'maker');
const nc=await as(staff,()=>one("select nuevo_codigo('Curso',10,15,'basico',30) r"));assert.equal(nc.r.plan,'maker');
await as(otro,async()=>{await assert.rejects(query("select nuevo_codigo('Curso',10,15,'maker',30)"));});

// ---- Lab: cambio de plan con nombres viejos ----
let r=await as(staff,()=>one("select staff_cambia_plan($1,'basico') r",[ids.pr]));assert.equal(r.r.plan,'maker');
r=await as(staff,()=>one("select staff_cambia_plan($1,'multiempresa') r",[ids.pr]));assert.equal(r.r.plan,'pro');
r=await as(staff,()=>one("select staff_cambia_plan($1,'oro') r",[ids.pr]));assert.equal(r.r.ok,false);
await as(staff,()=>one("select staff_cambia_plan($1,'prueba') r",[ids.pr]));

// ---- Transferencias y conceptos ----
for(const [k,v] of [['imprenta_maker_v2','maker'],['restaurant_pro_v2','pro'],['store_maker_v2','maker'],['restaurant_multi','pro'],['imprenta_basico','maker'],['rest_normal','maker'],['tienda_multi','pro'],['inventado',null]])
 assert.equal((await one('select plan_interno_de($1) p',[k])).p,v,k);
await query("insert into pagos_pendientes(cuenta_id,plan,ciclo,monto,referencia,forma,estado) values($1,'restaurant_pro_v2','anual',4990,'NV-QA','transferencia','esperando')",[ids.rb]);
await as(staff,()=>query('select aplica_pago(1)'));assert.equal(await plan('rb'),'pro');
for(const [p,prod,c] of [['imprenta_maker_v2','taller','imprenta_maker_v2_mes'],['restaurant_pro_v2','restaurant','restaurant_pro_v2_mes'],['store_maker_v2','tiendita','store_maker_v2_mes'],
  ['imprenta_maker','taller','imprenta_maker_mes'],['restaurant_multi','restaurant','multi_restaurant_mes'],['timbres_100','taller','timbres_100']])
 assert.equal((await one('select facturacion_concepto_de_plan($1,$2) c',[p,prod])).c,c,p);
assert.ok((await one("select count(*)::int n from lab_conceptos where clave like '%_v2%'")).n>=8);

// ---- Timbres: 30 en Maker, 200 en Pro compartidos, recargas ----
assert.deepEqual((await query("select plan,incluye from plan_timbres where plan in ('maker','pro') order by plan")).map(x=>[x.plan,x.incluye]),[['maker',30],['pro',200]]);
// Como el SQL 65: las facturas pueden ser de prueba ('test') o reales ('live'). Sólo las reales gastan timbres.
await db.exec("alter table fiscal_pos_facturas drop constraint if exists fiscal_pos_facturas_ambiente_check; alter table fiscal_pos_facturas add constraint fiscal_pos_facturas_ambiente_check check (ambiente in ('test','live'))");
const factura=(cuenta,doc,ambiente='live')=>query(`insert into fiscal_pos_facturas(cuenta_id,sistema,documento,organizacion,secreto_nombre,origen_firma,solicitud,total_centavos,ambiente)
 values($1,'taller',$2,'org_qa','FACTURAPI_POS_PRUEBA_QA','firma','{}',11600,$3) returning id`,[cuenta,doc,ambiente]);
for(let i=0;i<30;i++)await factura(ids.tm,'M'+i);
let cupo=(await one('select timbres_cupo($1) c',[ids.tm])).c;assert.equal(cupo.usados,30);assert.equal(cupo.restantes,0);assert.equal(cupo.saldo,0);
await assert.rejects(factura(ids.tm,'M30'),/TIMBRES_AGOTADOS/);
assert.equal((await one("select count(*)::int n from fiscal_pos_facturas where cuenta_id=$1",[ids.tm])).n,30,'la factura rechazada no queda reservada');
// Una factura de prueba no gasta timbres aunque el cupo esté en cero.
await factura(ids.tm,'T-prueba','test');cupo=(await one('select timbres_cupo($1) c',[ids.tm])).c;assert.equal(cupo.usados,30,'la de prueba no cuenta');
// Paquete pagado: entra una vez aunque Stripe avise dos.
await query("select timbres_acredita($1,100,'timbres_100',15000,'checkout:cs_test_qa')",[ids.tm]);
await query("select timbres_acredita($1,100,'timbres_100',15000,'checkout:cs_test_qa')",[ids.tm]);
await assert.rejects(query("select timbres_acredita($1,5,'timbres_100',15000,'checkout:cs_test_qa')",[ids.tm]),/otro paquete/);
assert.equal((await one('select timbres_cupo($1) c',[ids.tm])).c.saldo,100);
await factura(ids.tm,'M30');cupo=(await one('select timbres_cupo($1) c',[ids.tm])).c;
assert.equal(cupo.saldo,99);assert.equal(cupo.extra_usados_mes,1);assert.equal(cupo.usados,30);
// Pro: otro negocio del mismo dueño ya no comparte timbres; sólo las sucursales ligadas.
const p2=randomUUID();await query("insert into cuentas(id,nombre,producto,plan) values($1,'Otro negocio','taller','pro')",[p2]);
await query("insert into membresias(usuario_id,cuenta_id,rol,creado) values($1,$2,'admin',now())",[owner,p2]);
for(let i=0;i<120;i++)await factura(ids.tp,'P'+i);
for(let i=0;i<80;i++)await factura(p2,'Q'+i);
cupo=(await one('select timbres_cupo($1) c',[p2])).c;assert.equal(cupo.sucursales,1);assert.equal(cupo.restantes,120,'negocio aparte, bolsa aparte');
// ---- Complemento Multisucursal: la principal paga 2 sucursales y cada una suma 30 a la bolsa ----
const autorizado=async(sql,p)=>{await query("select set_config('makers.cambio_autorizado','si',false)");try{return await query(sql,p);}finally{await query("select set_config('makers.cambio_autorizado','',false)");}};
await autorizado('update cuentas set sucursales_extra=2 where id=$1',[ids.tp]);
const s1=(await as(owner,()=>one("select crear_sucursal($1,'Centro') id",[ids.tp]))).id;
const s2=(await as(owner,()=>one("select crear_sucursal($1,null) id",[ids.tp]))).id;
await as(owner,async()=>{await assert.rejects(query("select crear_sucursal($1,'Tercera')",[ids.tp]),/SIN_SUCURSALES_LIBRES/,'tope pagado');});
await as(otro,async()=>{await assert.rejects(query("select crear_sucursal($1,'Ajena')",[ids.tp]),/administrador/);});
await as(owner,async()=>{await assert.rejects(query("select crear_sucursal($1,'Nieta')",[s1]),/principal/,'no hay sucursales de sucursales');});
let suc=await query('select id,plan,estado,principal_id,alta_completa from cuentas where principal_id=$1 order by creado',[ids.tp]);
assert.equal(suc.length,2);assert.ok(suc.every(x=>x.plan==='pro'&&x.estado==='activa'&&x.alta_completa===false),'nacen con el plan de la principal y piden su alta');
cupo=(await one('select timbres_cupo($1) c',[s1])).c;
assert.equal(cupo.incluye,260,'200 de Pro + 30 por cada sucursal pagada');assert.equal(cupo.usados,120,'bolsa compartida con la principal');assert.equal(cupo.sucursales,3);assert.equal(cupo.sucursales_pagadas,2);
for(let i=0;i<140;i++)await factura(i%2?s1:s2,'S'+i);
await assert.rejects(factura(s1,'S140'),/TIMBRES_AGOTADOS/,'la bolsa se acaba para todas');
// Siguen a la principal; las que sobran quedan vencidas.
await autorizado("update cuentas set vence=now()+interval '40 days' where id=$1",[ids.tp]);
const vp=(await one('select vence from cuentas where id=$1',[ids.tp])).vence;
assert.ok((await query('select vence from cuentas where principal_id=$1',[ids.tp])).every(x=>+new Date(x.vence)===+new Date(vp)),'mismo vencimiento');
await autorizado('update cuentas set sucursales_extra=1 where id=$1',[ids.tp]);
assert.deepEqual((await query('select estado from cuentas where principal_id=$1 order by creado',[ids.tp])).map(x=>x.estado),['activa','vencida']);
// Desde el navegador no se cambia la principal ni lo pagado.
await as(owner,async()=>{try{await query('update cuentas set principal_id=null,sucursales_extra=4 where id=$1',[s1]);}catch(_){}});
assert.equal((await one('select principal_id from cuentas where id=$1',[s1])).principal_id,ids.tp);
const se=(await as(owner,()=>one('select sucursales_estado($1) e',[s1]))).e;
assert.equal(se.es_principal,false);assert.equal(se.pagadas,1);assert.equal(se.usadas,2);assert.equal(se.puede_agregar,false);
await as(otro,async()=>{await assert.rejects(query('select sucursales_estado($1)',[s1]),/Sin permiso/);});
// Lab: desligar y volver a ligar respeta el tope.
await as(staff,()=>query('select lab_liga_sucursal($1,null)',[s2]));
assert.equal((await one('select principal_id from cuentas where id=$1',[s2])).principal_id,null);
await as(staff,async()=>{await assert.rejects(query('select lab_liga_sucursal($1,$2)',[s2,ids.tp]),/ya usa/);});
await as(staff,()=>query('select lab_sucursales_extra($1,2)',[ids.tp]));
await as(staff,()=>query('select lab_liga_sucursal($1,$2)',[s2,ids.tp]));
assert.equal((await as(staff,()=>one('select lab_sucursales($1) l',[ids.tp]))).l.sucursales.length,2);
await as(owner,async()=>{await assert.rejects(query('select lab_sucursales_extra($1,3)',[ids.tp]),/equipo de Nuvoor/);});
// Un mes que ya cerró no cuenta.
await query("update fiscal_pos_facturas set creado=creado-interval '40 days' where cuenta_id=any($1) and (documento like 'P%' or documento like 'S%')",[[ids.tp,s1,s2]]);
await factura(ids.tp,'P120');
// Paquetes a la venta (Productos y servicios, tipo timbres).
const paq=(await one('select timbres_paquetes() p')).p;assert.deepEqual(paq.map(x=>[x.clave,x.cantidad,x.precio_centavos,x.base_centavos,x.iva_aparte]),[['timbres_100',100,17400,15000,true],['timbres_500',500,69600,60000,true]],'paquetes 100 por $150 + IVA y 500 por $600 + IVA');
const conc=await query("select clave,precio_centavos,precio_incluye_iva from lab_conceptos where clave in ('imprenta_maker_v2_mes','store_pro_v2_mes','promocion_maker_v2','timbres_100','timbres_500') order by clave");
assert.ok(conc.length===5&&conc.every(c=>c.precio_incluye_iva===false),'planes, promoción y timbres más IVA');
// Lo ve el negocio, no un extraño.
const est=await as(owner,()=>one('select timbres_estado($1) e',[ids.tm]));assert.equal(est.e.saldo,99);assert.equal(est.e.paquetes.length,2);
await as(otro,async()=>{await assert.rejects(query('select timbres_estado($1)',[ids.tm]),/Sin permiso/);});
await as(otro,async()=>{await assert.rejects(query("select timbres_acredita($1,100,'x',1,'checkout:robo')",[ids.tm]));});
const mis=await as(owner,()=>one('select mis_timbres() m'));assert.ok('restantes' in mis.m);

// ---- Personal con PIN ----
assert.equal((await one("select nuvoor_personal_limite('restaurant','maker') n")).n,15);
assert.equal((await one("select nuvoor_personal_limite('restaurant','pro') n")).n,999);
assert.equal((await one("select nuvoor_personal_limite('taller','ninguno') n")).n,0);
assert.equal((await one('select rest_personal_listar($1) l',[ids.rm])).l.plan,'Pro');

// Convive con el 52 y el 53 vueltos a correr.
for(const f of ['52-cfdi-cancelacion-refacturacion.sql','53_lab_facturar_ficha.sql'])await db.exec(fs.readFileSync('sql/'+f,'utf8'));
// La principal paga 2 sucursales: su bolsa es 200 + 60 = 260.
await assert.rejects(factura(ids.tp,'P999').then(()=>Promise.all(Array.from({length:260},(_,i)=>factura(ids.tp,'Z'+i)))),/TIMBRES_AGOTADOS/);
console.log('SQL 94 · Maker y Pro con Multisucursal: migración única, Maker con todo, códigos Maker, 30/200 timbres con recargas, sucursales con tope, bolsa compartida y Lab: OK');
