/* SQL 64: checador seguro (celular de cada persona, red del local, por revisar, foto de testigo, bitácora sellada, acuse semanal).
   Corre contra Postgres real en memoria (PGlite), encima del SQL 61. */
import fs from 'node:fs';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
const {PGlite}=await import(process.env.PGLITE_MODULE||'../tmp/stripe/qa/package/dist/index.js');
const db=new PGlite();
await db.exec(`create role anon;create role authenticated;create role service_role;
create schema auth;create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;
create table staff(id uuid primary key,nombre text,rol text);
create table cuentas(id uuid primary key,nombre text,producto text);
create table membresias(usuario_id uuid,cuenta_id uuid,rol text);
create function rol_en(uuid) returns text language sql security definer as $$select rol from membresias where usuario_id=auth.uid() and cuenta_id=$1$$;
create table documentos(cuenta_id uuid,coleccion text,doc_id text,cuerpo jsonb);
create table rest_personal_checadas(id uuid primary key default gen_random_uuid(),cuenta_id uuid not null references cuentas(id) on delete cascade,persona text not null,instante timestamptz not null default clock_timestamp(),tipo text not null check(tipo in ('entrada','salida')),foto text not null default '',anulada_por uuid,origen text not null,corregida_por uuid,solicitud uuid unique);
create table rest_personal_perfiles(cuenta_id uuid references cuentas(id) on delete cascade,persona text not null,horas numeric not null default 48,pago jsonb not null default '{}',horario jsonb not null default '{}',primary key(cuenta_id,persona));
create table rest_personal_disputas(id uuid primary key default gen_random_uuid(),cuenta_id uuid not null references cuentas(id) on delete cascade,checada_id uuid not null unique references rest_personal_checadas(id) on delete cascade,persona text not null,estado text not null default 'abierta');
create table accesos(usuario uuid primary key,cuenta uuid,persona text,nombre text);
create function nuvoor_personal_sesion(p_cuenta uuid,p_aparato text) returns jsonb language plpgsql stable security definer as $$
declare a accesos%rowtype;begin select * into a from accesos where usuario=auth.uid() and cuenta=p_cuenta;
 if a.usuario is null then raise exception 'Confirma tu PIN para continuar.' using errcode='42501';end if;
 return jsonb_build_object('persona',a.persona,'nombre',a.nombre,'cuenta',p_cuenta);end $$;`);
const sql61=fs.readFileSync('sql/61-personal-checkin-qr.sql','utf8'),sql64=fs.readFileSync('sql/64-checador-seguro.sql','utf8');
await db.exec(sql61);await db.exec(sql64);await db.exec(sql64);await db.exec(sql61);await db.exec(sql64);   /* se puede correr más de una vez, y en ese orden */
const one=async(s,p=[])=>(await db.query(s,p)).rows[0];
const dueno=randomUUID(),ana=randomUUID(),beto=randomUUID(),cuenta=randomUUID(),otra=randomUUID(),ajeno=randomUUID();
for(const id of [dueno,ana,beto,ajeno])await db.query('insert into auth.users values($1)',[id]);
await db.query("insert into cuentas values($1,'Taller QA','taller'),($2,'Otro QA','taller')",[cuenta,otra]);
await db.query("insert into membresias values($1,$2,'admin'),($3,$2,'mesero'),($4,$2,'mesero'),($5,$6,'admin')",[dueno,cuenta,ana,beto,ajeno,otra]);
await db.query("insert into accesos values($1,$2,'p-ana','Ana'),($3,$2,'p-beto','Beto')",[ana,cuenta,beto]);
await db.query("insert into documentos values($1,'rest_equipo','p-ana','{\"id\":\"p-ana\",\"nombre\":\"Ana\"}'),($1,'rest_equipo','p-beto','{\"id\":\"p-beto\",\"nombre\":\"Beto\"}')",[cuenta]);
let ip='189.1.1.1';   /* la red por la que «llega» cada petición */
async function as(id,fn,red=ip){
  await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.headers',$2,false)",[id||'',red?JSON.stringify({'x-forwarded-for':red+', 10.0.0.1'}):'']);
  await db.exec('set role authenticated');try{return await fn();}finally{await db.exec('reset role');}
}
const rpc=async(f,args)=>(await one(`select ${f}(${args.map((_,i)=>'$'+(i+1)).join(',')}) r`,args)).r;
const LAT=19.7008,LNG=-101.1844;
const cerca={lat:LAT+0.0002,lng:LNG,precision:12},lejos={lat:LAT+0.002,lng:LNG,precision:12};
const SELFIE='data:image/jpeg;base64,/9j/4AAQ';
const LOCAL='189.1.1.1',CASA='201.9.9.9';
await as(dueno,async()=>{await rpc('nuvoor_qr_config_guardar',[cuenta,{lat:String(LAT),lng:String(LNG)}]);await rpc('nuvoor_qr_config_guardar',[cuenta,{activo:true}]);});
const emite=()=>as(dueno,()=>rpc('nuvoor_qr_emitir',[cuenta,'principal']),LOCAL);
const canjea=(token,{accion='entrada',geo=cerca,selfie=null,usuario=ana,aparato='cel-ana',red=LOCAL}={})=>as(usuario,()=>rpc('nuvoor_qr_canjear',[cuenta,aparato,token,accion,geo?JSON.stringify(geo):null,selfie]),red);
/* para simular que pasó el tiempo (las checadas ya no se pueden mover: se apaga el candado sólo en la prueba) */
const atrasa=async(min=1)=>{await db.exec('alter table rest_personal_checadas disable trigger nuvoor_checadas_guarda_64');await db.query(`update rest_personal_checadas set instante=instante-interval '${min} minute'`);await db.exec('alter table rest_personal_checadas enable trigger nuvoor_checadas_guarda_64');};

/* --- la pantalla guarda la huella de su red, nunca la dirección --- */
let t=await emite();assert.equal(t.testigo,true);
const tk=await one('select red_hash from nuvoor_qr_tokens where nonce=$1',[t.nonce]);
assert.match(tk.red_hash,/^[0-9a-f]{64}$/);assert.ok(!JSON.stringify(await db.query('select * from nuvoor_qr_tokens')).includes(LOCAL),'no se guarda la IP');

/* 1) misma red + GPS dentro: pasa limpio y liga el celular */
let r=await canjea(t.token);assert.equal(r.ok,true);assert.equal(r.origen,'qr-gps');assert.equal(r.revision,null);assert.equal(r.celular,'activo');assert.deepEqual(r.motivos,[]);
assert.equal((await one("select count(*)::int n from nuvoor_personal_celulares where persona='p-ana' and estado='activo'")).n,1);
assert.ok(!('foto_testigo' in r.registro));

/* 2) sin GPS pero en el wifi del local: pasa por la red */
await atrasa();t=await emite();r=await canjea(t.token,{accion:'salida',geo:null});assert.equal(r.ok,true);assert.equal(r.origen,'qr-red');assert.equal(r.revision,null);

/* 3) GPS dentro aunque sea otra red (datos del celular): pasa */
await atrasa();t=await emite();r=await canjea(t.token,{red:CASA});assert.equal(r.ok,true);assert.equal(r.origen,'qr-gps');

/* 4) lejos y en otra red: se rechaza y no se gasta el código */
await atrasa();t=await emite();r=await canjea(t.token,{accion:'salida',geo:lejos,red:CASA});assert.equal(r.codigo,'lejos');
assert.equal((await one('select usado_en from nuvoor_qr_tokens where nonce=$1',[t.nonce])).usado_en,null);

/* 5) GPS lejos pero en el wifi del local: cuenta, por revisar */
r=await canjea(t.token,{accion:'salida',geo:lejos,red:LOCAL});assert.equal(r.ok,true);assert.equal(r.origen,'qr-red');assert.equal(r.revision,'pendiente');assert.deepEqual(r.motivos,['gps_lejos']);

/* 6) sin GPS y otra red: pide selfie; con selfie, cuenta por revisar (ya no pasa sola) */
await atrasa();t=await emite();r=await canjea(t.token,{geo:null,red:CASA});assert.equal(r.codigo,'sin_ubicacion');assert.equal(r.necesitaSelfie,true);
r=await canjea(t.token,{geo:null,red:CASA,selfie:SELFIE});assert.equal(r.ok,true);assert.equal(r.origen,'qr-selfie');assert.equal(r.revision,'pendiente');assert.deepEqual(r.motivos,['sin_gps','otra_red']);
const conSelfie=r.registro.id;
/* sin red en la petición (encabezados vacíos) cuenta como otra red */
await atrasa();t=await emite();await as(dueno,()=>rpc('nuvoor_qr_config_guardar',[cuenta,{selfie:false}]));
r=await canjea(t.token,{accion:'salida',geo:{...cerca,precision:900},red:null});assert.equal(r.ok,true);assert.equal(r.origen,'qr-revisar');assert.deepEqual(r.motivos,['gps_impreciso','otra_red']);
await as(dueno,()=>rpc('nuvoor_qr_config_guardar',[cuenta,{selfie:true}]));

/* 7) celular nuevo: cuenta, por revisar, y el celular espera aprobación */
await atrasa();t=await emite();r=await canjea(t.token,{aparato:'cel-ana-2'});assert.equal(r.ok,true);assert.equal(r.celular,'pendiente');assert.equal(r.revision,'pendiente');assert.deepEqual(r.motivos,['celular_nuevo']);
/* 8) el celular de Ana no sirve para Beto */
t=await emite();r=await canjea(t.token,{usuario:beto,aparato:'cel-ana'});assert.equal(r.ok,true);assert.equal(r.celular,'pendiente');assert.deepEqual(r.motivos,['celular_ajeno']);
/* Beto con su propio celular: el primero se liga solo */
await atrasa();t=await emite();r=await canjea(t.token,{usuario:beto,aparato:'cel-beto',accion:'salida'});assert.equal(r.ok,true);assert.equal(r.celular,'activo');assert.equal(r.revision,null);

/* --- foto de testigo: la pone la pantalla, una vez, en los 2 minutos siguientes --- */
await atrasa();t=await emite();r=await canjea(t.token,{accion:'salida'});assert.equal(r.ok,true,JSON.stringify(r));
await as(ana,()=>assert.rejects(rpc('nuvoor_qr_testigo',[cuenta,t.nonce,SELFIE]),/pantalla del negocio/));
await as(dueno,()=>assert.rejects(rpc('nuvoor_qr_testigo',[cuenta,t.nonce,'data:image/png;base64,AAAA']),/no es válida/));
assert.equal((await as(dueno,()=>rpc('nuvoor_qr_testigo',[cuenta,t.nonce,SELFIE]))).ok,true);
assert.equal((await as(dueno,()=>rpc('nuvoor_qr_testigo',[cuenta,t.nonce,SELFIE+'AA']))).ok,false,'no se reemplaza');
const conTestigo=r.registro.id;
assert.equal((await one('select foto_testigo from rest_personal_checadas where id=$1',[conTestigo])).foto_testigo,SELFIE);
let t2=await emite();assert.equal((await as(dueno,()=>rpc('nuvoor_qr_testigo',[cuenta,t2.nonce,SELFIE]))).codigo,'tarde','código sin usar');
await as(dueno,()=>rpc('nuvoor_seguro_config',[cuenta,{testigo:false}]));
assert.equal((await as(dueno,()=>rpc('nuvoor_qr_testigo',[cuenta,t.nonce,SELFIE]))).codigo,'apagado');
await as(dueno,()=>rpc('nuvoor_seguro_config',[cuenta,{testigo:true}]));

/* --- el dueño revisa --- */
let rv=await as(dueno,()=>rpc('nuvoor_seguro_revisar',[cuenta]));
assert.equal(rv.checadas.length,5);assert.equal(rv.celulares.length,2);
assert.deepEqual(rv.celulares.map(k=>k.motivo).sort(),['celular_ajeno','celular_nuevo']);
assert.ok(rv.checadas.find(c=>c.id===conSelfie).foto);assert.equal(rv.checadas[0].nombre!=null,true);
let cf=await as(dueno,()=>rpc('nuvoor_seguro_config',[cuenta,null]));assert.equal(cf.pendientes,7);assert.equal(cf.redLocal,true);assert.equal(cf.celularUnico,true);
await as(ana,()=>assert.rejects(rpc('nuvoor_seguro_revisar',[cuenta]),/administración/));
await as(ajeno,()=>assert.rejects(rpc('nuvoor_seguro_fotos',[cuenta,conSelfie]),/administración/));
const fotos=await as(dueno,()=>rpc('nuvoor_seguro_fotos',[cuenta,conSelfie]));assert.equal(fotos.selfie,SELFIE);
await as(dueno,()=>assert.rejects(rpc('nuvoor_seguro_resolver',[cuenta,conSelfie,'anular','']),/por qué/));
await as(dueno,()=>rpc('nuvoor_seguro_resolver',[cuenta,conSelfie,'anular','No estaba en el local']));
await as(dueno,()=>assert.rejects(rpc('nuvoor_seguro_resolver',[cuenta,conSelfie,'aprobar',null]),/ya estaba anulada/));
const pend=rv.checadas.filter(c=>c.id!==conSelfie);
for(const c of pend)await as(dueno,()=>rpc('nuvoor_seguro_resolver',[cuenta,c.id,'aprobar',null]));
const anul=await one('select anulada_por,revision,revision_nota from rest_personal_checadas where id=$1',[conSelfie]);
assert.equal(anul.anulada_por,dueno);assert.equal(anul.revision,'anulada');assert.equal(anul.revision_nota,'No estaba en el local');
/* aprobar el celular nuevo de Ana revoca el anterior; rechazar el de Beto lo revoca */
const kAna=rv.celulares.find(k=>k.motivo==='celular_nuevo'),kBeto=rv.celulares.find(k=>k.motivo==='celular_ajeno');
await as(dueno,()=>rpc('nuvoor_seguro_celular',[cuenta,kAna.id,'aprobar']));
await as(dueno,()=>rpc('nuvoor_seguro_celular',[cuenta,kBeto.id,'rechazar']));
await as(dueno,()=>assert.rejects(rpc('nuvoor_seguro_celular',[cuenta,kBeto.id,'aprobar']),/ya no está pendiente/));
const cels=(await db.query("select persona,estado from nuvoor_personal_celulares where cuenta_id=$1 order by creado",[cuenta])).rows.map(x=>x.persona+':'+x.estado);
assert.deepEqual(cels.sort(),['p-ana:activo','p-ana:revocado','p-beto:activo','p-beto:revocado']);
await atrasa();t=await emite();r=await canjea(t.token,{aparato:'cel-ana',accion:'entrada'});assert.equal(r.celular,'pendiente','el celular viejo ya no está ligado');
rv=await as(dueno,()=>rpc('nuvoor_seguro_revisar',[cuenta]));assert.equal(rv.checadas.length,1);
/* celular único apagado: no se revisa el aparato */
await as(dueno,()=>rpc('nuvoor_seguro_config',[cuenta,{celularUnico:false}]));
await atrasa();t=await emite();r=await canjea(t.token,{aparato:'cel-prestado',accion:'salida'});assert.equal(r.revision,null);assert.equal(r.celular,'activo');
await as(dueno,()=>rpc('nuvoor_seguro_config',[cuenta,{celularUnico:true}]));
/* red del local apagada: sin GPS ya no basta el wifi */
await as(dueno,()=>rpc('nuvoor_seguro_config',[cuenta,{redLocal:false}]));
await atrasa();t=await emite();r=await canjea(t.token,{aparato:'cel-ana-2',accion:'entrada',geo:null});assert.equal(r.codigo,'sin_ubicacion');
await as(dueno,()=>rpc('nuvoor_seguro_config',[cuenta,{redLocal:true}]));
await as(ana,()=>assert.rejects(rpc('nuvoor_seguro_config',[cuenta,{testigo:false}]),/administración/));

/* --- las checadas no se borran ni se mueven, ni siquiera con acceso directo a la base --- */
await assert.rejects(db.query('delete from rest_personal_checadas where id=$1',[conTestigo]),/no se borran/);
await assert.rejects(db.query("update rest_personal_checadas set instante=instante-interval '1 hour' where id=$1",[conTestigo]),/no se cambian/);
await assert.rejects(db.query("update rest_personal_checadas set persona='p-beto' where id=$1",[conTestigo]),/no se cambian/);
await db.query("update rest_personal_checadas set foto='' where id=$1",[conTestigo]);   /* lo de siempre (fotos al Storage) sigue funcionando */
await as(ana,()=>assert.rejects(db.query('select * from nuvoor_personal_bitacora'),/permission denied/));

/* --- bitácora sellada --- */
let v=await as(dueno,()=>rpc('nuvoor_seguro_verificar',[cuenta]));assert.equal(v.ok,true);assert.ok(v.total>=14,'total '+v.total);
const bit=await as(dueno,()=>rpc('nuvoor_seguro_bitacora',[cuenta,null,5]));assert.equal(bit.length,5);assert.ok(bit[0].n>bit[1].n);assert.match(bit[0].sello,/^[0-9a-f]{64}$/);
const evs=(await db.query("select evento,count(*)::int n from nuvoor_personal_bitacora where cuenta_id=$1 group by 1 order by 1",[cuenta])).rows;
assert.deepEqual(evs.map(e=>e.evento),['alta','anulada','revisada']);
await as(ana,()=>assert.rejects(rpc('nuvoor_seguro_verificar',[cuenta]),/administración/));
await assert.rejects(db.query("update nuvoor_personal_bitacora set datos=datos||'{\"tipo\":\"salida\"}' where cuenta_id=$1",[cuenta]),/no se cambia/);
await assert.rejects(db.query("delete from nuvoor_personal_bitacora where cuenta_id=$1",[cuenta]),/no se cambia/);
/* si alguien con acceso total apaga el candado y cambia un renglón, la verificación lo detecta */
const medio=(await one("select n,datos from nuvoor_personal_bitacora where cuenta_id=$1 order by n offset 3 limit 1",[cuenta]));
await db.exec('alter table nuvoor_personal_bitacora disable trigger nuvoor_bitacora_guarda_64');
await db.query("update nuvoor_personal_bitacora set datos=jsonb_set(datos,'{persona}','\"p-otra\"') where n=$1",[medio.n]);
v=await as(dueno,()=>rpc('nuvoor_seguro_verificar',[cuenta]));assert.equal(v.ok,false);assert.equal(Number(v.rotaEn),Number(medio.n));
await db.query("update nuvoor_personal_bitacora set datos=$2 where n=$1",[medio.n,medio.datos]);
assert.equal((await as(dueno,()=>rpc('nuvoor_seguro_verificar',[cuenta]))).ok,true,'con el dato original vuelve a cuadrar');
/* y si borra un renglón, también */
await db.query("delete from nuvoor_personal_bitacora where n=$1",[medio.n]);
v=await as(dueno,()=>rpc('nuvoor_seguro_verificar',[cuenta]));assert.equal(v.ok,false);assert.ok(Number(v.rotaEn)>Number(medio.n));
await db.exec('alter table nuvoor_personal_bitacora enable trigger nuvoor_bitacora_guarda_64');
/* la otra cuenta tiene su propia cadena */
assert.equal((await as(ajeno,()=>rpc('nuvoor_seguro_verificar',[otra]))).total,0);

/* --- mi semana y acuse --- */
const sem=await as(ana,()=>rpc('nuvoor_seguro_mi_semana',[cuenta,'cel-ana-2',null]));
assert.equal(sem.nombre,'Ana');assert.ok(sem.checadas.length>=1);assert.equal(sem.acuse,null);
assert.equal(new Date(sem.semana+'T12:00:00Z').getUTCDay(),1,'empieza en lunes');
await as(ana,()=>assert.rejects(rpc('nuvoor_seguro_acuse',[cuenta,'cel-ana-2',sem.semana,'reclamada','']),/qué no cuadra/));
await as(ana,()=>assert.rejects(rpc('nuvoor_seguro_acuse',[cuenta,'cel-ana-2','2026-01-05','confirmada',null]),/8 semanas/));
let ac=await as(ana,()=>rpc('nuvoor_seguro_acuse',[cuenta,'cel-ana-2',sem.semana,'reclamada','El martes salí a las 6']));assert.equal(ac.ok,true);
await as(ana,()=>assert.rejects(rpc('nuvoor_seguro_acuse',[cuenta,'cel-ana-2',sem.semana,'confirmada',null]),/Ya lo registramos/));
const acRow=await one("select resumen,sello from nuvoor_personal_acuses where persona='p-ana'");assert.match(acRow.resumen,/^[0-9a-f]{64}$/);assert.match(acRow.sello,/^[0-9a-f]{64}$/);
rv=await as(dueno,()=>rpc('nuvoor_seguro_revisar',[cuenta]));assert.equal(rv.reclamos.length,1);assert.equal(rv.reclamos[0].nota,'El martes salí a las 6');
await as(dueno,()=>rpc('nuvoor_seguro_reclamo_atendido',[cuenta,rv.reclamos[0].id]));
assert.equal((await as(dueno,()=>rpc('nuvoor_seguro_revisar',[cuenta]))).reclamos.length,0);
assert.equal((await as(ana,()=>rpc('nuvoor_seguro_mi_semana',[cuenta,'cel-ana-2',sem.semana]))).acuse.atendido,true);
await as(ajeno,()=>assert.rejects(rpc('nuvoor_seguro_mi_semana',[cuenta,'x',null]),/PIN/));

/* --- fotos de más de 90 días se borran solas (salvo con revisión o disputa abierta) --- */
await db.query("update rest_personal_checadas set foto_testigo=$2,testigo_en=now()-interval '91 days' where id=$1",[conTestigo,SELFIE]);
await emite();
assert.equal((await one('select foto_testigo from rest_personal_checadas where id=$1',[conTestigo])).foto_testigo,'');

/* --- borrar el negocio completo sí se lleva sus checadas y su bitácora --- */
await db.query('delete from cuentas where id=$1',[cuenta]);
assert.equal((await one('select count(*)::int n from rest_personal_checadas')).n,0);
assert.equal((await one('select count(*)::int n from nuvoor_personal_bitacora')).n,0);
console.log('SQL 64: red del local, celular de cada persona, por revisar, testigo, bitácora sellada, acuse y permisos: OK');
