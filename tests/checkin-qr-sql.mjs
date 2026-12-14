/* SQL 61: check-in con QR (firma HMAC, 25 s, un solo uso, geocerca, selfie, home office, racha). Corre contra Postgres real en memoria (PGlite). */
import fs from 'node:fs';import assert from 'node:assert/strict';import {randomUUID,createHmac} from 'node:crypto';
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
-- Doble del servidor real: la persona es la que dice la tabla de accesos de la prueba.
create table accesos(usuario uuid primary key,cuenta uuid,persona text,nombre text);
create function nuvoor_personal_sesion(p_cuenta uuid,p_aparato text) returns jsonb language plpgsql stable security definer as $$
declare a accesos%rowtype;begin select * into a from accesos where usuario=auth.uid() and cuenta=p_cuenta;
 if a.usuario is null then raise exception 'Confirma tu PIN para continuar.' using errcode='42501';end if;
 return jsonb_build_object('persona',a.persona,'nombre',a.nombre,'cuenta',p_cuenta);end $$;`);
const sql=fs.readFileSync('sql/61-personal-checkin-qr.sql','utf8');
await db.exec(sql);await db.exec(sql);   /* se puede correr dos veces */
const one=async(s,p=[])=>(await db.query(s,p)).rows[0];
const dueno=randomUUID(),ana=randomUUID(),beto=randomUUID(),cuenta=randomUUID(),otra=randomUUID(),ajeno=randomUUID();
for(const id of [dueno,ana,beto,ajeno])await db.query('insert into auth.users values($1)',[id]);
await db.query("insert into cuentas values($1,'Taller QA','taller'),($2,'Otro QA','taller')",[cuenta,otra]);
await db.query("insert into membresias values($1,$2,'admin'),($3,$2,'mesero'),($4,$2,'mesero'),($5,$6,'admin')",[dueno,cuenta,ana,beto,ajeno,otra]);
await db.query("insert into accesos values($1,$2,'p-ana','Ana'),($3,$2,'p-beto','Beto')",[ana,cuenta,beto]);
await db.query("insert into documentos values($1,'rest_equipo','p-ana','{\"id\":\"p-ana\",\"nombre\":\"Ana\"}')",[cuenta]);
async function as(id,fn){await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id||'']);await db.exec('set role authenticated');try{return await fn();}finally{await db.exec('reset role');}}
const rpc=async(f,args)=>(await one(`select ${f}(${args.map((_,i)=>'$'+(i+1)).join(',')}) r`,args)).r;
const LAT=19.7008,LNG=-101.1844;
const cerca={lat:LAT+0.0002,lng:LNG,precision:12};            /* ~22 m */
const lejos={lat:LAT+0.002,lng:LNG,precision:12};             /* ~220 m */
const emite=()=>as(dueno,()=>rpc('nuvoor_qr_emitir',[cuenta,'principal']));

/* --- apagado por defecto: nadie se bloquea --- */
await as(ana,async()=>{const e=await rpc('nuvoor_qr_estado',[cuenta,'a1']);assert.equal(e.activo,false);assert.equal(e.requiere,false);});
await as(dueno,()=>assert.rejects(rpc('nuvoor_qr_emitir',[cuenta,'principal']),/no está activo/));
/* --- sólo el dueño configura --- */
await as(ana,()=>assert.rejects(rpc('nuvoor_qr_config_guardar',[cuenta,{activo:true}]),/administración/));
await as(ajeno,()=>assert.rejects(rpc('nuvoor_qr_config_leer',[cuenta]),/administración/));
await as(dueno,async()=>{
  await assert.rejects(rpc('nuvoor_qr_config_guardar',[cuenta,{activo:true}]),/fija la ubicación/);
  await assert.rejects(rpc('nuvoor_qr_config_guardar',[cuenta,{lat:'abc',lng:'1'}]),/ubicación no es válida/);
  await assert.rejects(rpc('nuvoor_qr_config_guardar',[cuenta,{radio:'5'}]),/radio/);
  let c=await rpc('nuvoor_qr_config_guardar',[cuenta,{lat:String(LAT),lng:String(LNG)}]);assert.equal(c.ubicado,true);assert.equal(c.radio,60);assert.equal(c.activo,false);
  c=await rpc('nuvoor_qr_config_guardar',[cuenta,{activo:true}]);assert.equal(c.activo,true);
});
/* --- le toca escanear --- */
await as(ana,async()=>{const e=await rpc('nuvoor_qr_estado',[cuenta,'a1']);assert.equal(e.activo,true);assert.equal(e.requiere,true);assert.deepEqual(e.opciones,['entrada']);assert.equal(e.racha,0);});
await as(dueno,async()=>{const e=await rpc('nuvoor_qr_estado',[cuenta,'x']);assert.equal(e.dueno,true);assert.equal(e.requiere,false);});
await as(ajeno,async()=>{const e=await rpc('nuvoor_qr_estado',[cuenta,'x']);assert.equal(e.sinSesion,true);assert.equal(e.requiere,false);});
/* --- el token: forma y firma (se recalcula la firma desde fuera con el secreto) --- */
let t=await emite();assert.match(t.token,/^NQ1\.[0-9a-f-]{36}\.principal\.\d{10}\.[0-9a-f]{32}\.[0-9a-f]{32}$/);assert.equal(t.vigenciaSeg,20);
const secreto=(await one('select secreto from nuvoor_qr_config where cuenta_id=$1',[cuenta])).secreto;
const partes=t.token.split('.');
assert.equal(partes[5],createHmac('sha256',Buffer.from(secreto)).update(partes.slice(1,5).join('.')).digest('hex').slice(0,32),'HMAC-SHA256 estándar');
const canjea=(token,accion='entrada',geo=cerca,selfie=null,usuario=ana)=>as(usuario,()=>rpc('nuvoor_qr_canjear',[cuenta,'a1',token,accion,geo?JSON.stringify(geo):null,selfie]));
/* basura, firma mala, negocio ajeno */
assert.equal((await canjea('hola')).codigo,'invalido');
assert.equal((await canjea(t.token.slice(0,-1)+(t.token.endsWith('0')?'1':'0'))).codigo,'invalido','firma alterada');
assert.equal((await canjea(t.token.replace(cuenta,otra))).codigo,'otro_negocio');
/* lejos del local: no se gasta el código */
let r=await canjea(t.token,'entrada',lejos);assert.equal(r.codigo,'lejos');assert.match(r.error,/m del negocio/);
/* sin GPS ni selfie: pide selfie */
r=await canjea(t.token,'entrada',null);assert.equal(r.codigo,'sin_ubicacion');assert.equal(r.necesitaSelfie,true);
/* GPS poco preciso */
r=await canjea(t.token,'entrada',{...cerca,precision:500});assert.equal(r.codigo,'impreciso');
/* acción que no corresponde */
r=await canjea(t.token,'salida');assert.equal(r.codigo,'accion');
/* bien: entrada con GPS */
r=await canjea(t.token);assert.equal(r.ok,true);assert.equal(r.nombre,'Ana');assert.equal(r.origen,'qr-gps');assert.equal(r.racha,1);assert.equal(r.requiere,false);assert.deepEqual(r.opciones,['comida_salida','salida']);
/* un solo uso: el mismo código con otra persona */
r=await canjea(t.token,'entrada',cerca,null,beto);assert.equal(r.codigo,'usado');
/* la pantalla se entera para cambiar el código */
await as(dueno,async()=>{const s=await rpc('nuvoor_qr_token_estado',[cuenta,t.nonce]);assert.equal(s.usado,true);assert.equal(s.nombre,'Ana');});
/* Beto con un código nuevo y selfie (sin GPS) */
t=await emite();
r=await canjea(t.token,'entrada',null,'data:image/jpeg;base64,/9j/4AAQ',beto);assert.equal(r.ok,true);assert.equal(r.origen,'qr-selfie');
const ch=(await db.query("select persona,tipo,momento,origen,length(foto) f from rest_personal_checadas order by instante")).rows;
assert.deepEqual(ch.map(x=>[x.persona,x.tipo,x.momento,x.origen]),[['p-ana','entrada','entrada','qr-gps'],['p-beto','entrada','entrada','qr-selfie']]);assert.ok(ch[1].f>0&&ch[0].f===0);
/* selfie apagada por el dueño: ya no se acepta sin GPS */
await as(dueno,()=>rpc('nuvoor_qr_config_guardar',[cuenta,{selfie:false}]));
await db.query("update rest_personal_checadas set instante=instante-interval '1 minute'");
t=await emite();r=await canjea(t.token,'comida_salida',null,'data:image/jpeg;base64,/9j/4AAQ');assert.equal(r.codigo,'sin_ubicacion');assert.equal(r.necesitaSelfie,false);
await as(dueno,()=>rpc('nuvoor_qr_config_guardar',[cuenta,{selfie:true}]));
/* comida: sale (tipo salida) y regresa (tipo entrada), la prenómina la descuenta sola */
r=await canjea(t.token,'comida_salida');assert.equal(r.ok,true);
await db.query("update rest_personal_checadas set instante=instante-interval '1 minute'");
await as(ana,async()=>{const e=await rpc('nuvoor_qr_estado',[cuenta,'a1']);assert.equal(e.requiere,false);assert.deepEqual(e.opciones,['comida_regreso']);});
t=await emite();r=await canjea(t.token,'comida_regreso');assert.equal(r.ok,true);
await db.query("update rest_personal_checadas set instante=instante-interval '1 minute'");
t=await emite();r=await canjea(t.token,'salida');assert.equal(r.ok,true);
const ana2=(await db.query("select tipo,momento from rest_personal_checadas where persona='p-ana' order by instante")).rows.map(x=>x.tipo+':'+x.momento);
assert.deepEqual(ana2,['entrada:entrada','salida:comida_salida','entrada:comida_regreso','salida:salida']);
/* ya terminó su día: no se le vuelve a pedir escanear, y la entrada de nuevo está permitida */
await as(ana,async()=>{const e=await rpc('nuvoor_qr_estado',[cuenta,'a1']);assert.equal(e.requiere,false);assert.deepEqual(e.opciones,['entrada']);});
/* vencimiento: un código de hace 40 s es una foto vieja */
await db.query("update rest_personal_checadas set instante=instante-interval '1 minute'");
t=await emite();await db.query("update nuvoor_qr_tokens set emitido=emitido-interval '40 seconds' where nonce=$1",[t.nonce]);
r=await canjea(t.token,'entrada',cerca,null,ana);assert.equal(r.codigo,'invalido','si se mueve la hora del token, la firma de fecha ya no coincide');
/* un código con la hora firmada de hace 60 s (firmado a mano con el secreto) es una foto vieja */
const firma=(msg)=>createHmac('sha256',Buffer.from(secreto)).update(msg).digest('hex').slice(0,32);
const nonceViejo=randomUUID().replace(/-/g,''),tsViejo=Math.floor(Date.now()/1000)-60;
await db.query("insert into nuvoor_qr_tokens(nonce,cuenta_id,emitido) values($1,$2,to_timestamp($3))",[nonceViejo,cuenta,tsViejo]);
const viejo='NQ1.'+[cuenta,'principal',tsViejo,nonceViejo].join('.');
r=await canjea(viejo+'.'+firma([cuenta,'principal',tsViejo,nonceViejo].join('.')));
assert.equal(r.codigo,'expirado');assert.equal(r.error,'Código QR expirado. Escanea el código en vivo desde la pantalla del negocio.');
/* home office: no tiene que escanear */
await as(beto,async()=>{assert.equal((await rpc('nuvoor_qr_estado',[cuenta,'a1'])).requiere,false);});
await db.query("delete from rest_personal_checadas where persona='p-beto'");
await as(beto,async()=>{assert.equal((await rpc('nuvoor_qr_estado',[cuenta,'a1'])).requiere,true);});
await as(dueno,()=>rpc('nuvoor_qr_home_office',[cuenta,'p-beto',true]));
await as(beto,async()=>{const e=await rpc('nuvoor_qr_estado',[cuenta,'a1']);assert.equal(e.requiere,false);assert.equal(e.homeOffice,true);});
await as(beto,()=>assert.rejects(rpc('nuvoor_qr_home_office',[cuenta,'p-beto',false]),/administración/));
await as(dueno,async()=>{assert.deepEqual((await rpc('nuvoor_qr_config_leer',[cuenta])).remotos,['p-beto']);});
/* el dueño no escanea; el personal no puede emitir ni ver el secreto */
t=await emite();r=await as(dueno,()=>rpc('nuvoor_qr_canjear',[cuenta,'x',t.token,'entrada',JSON.stringify(cerca),null]));assert.equal(r.codigo,'dueno');
await as(ana,()=>assert.rejects(rpc('nuvoor_qr_emitir',[cuenta,'principal']),/administración/));
await as(ana,()=>assert.rejects(db.query('select secreto from nuvoor_qr_config'),/permission denied/));
await as(ana,()=>assert.rejects(db.query('select * from nuvoor_qr_tokens'),/permission denied/));
await as(ana,()=>assert.rejects(db.query("select nuvoor_qr_hmac('\\x00'::bytea,'\\x00'::bytea)"),/permission denied/));
/* racha: días seguidos con entrada */
const dias=[0,1,2,3].map(d=>d);
await db.query("delete from rest_personal_checadas where persona='p-ana'");
for(const d of dias)await db.query("insert into rest_personal_checadas(cuenta_id,persona,tipo,origen,instante) values($1,'p-ana','entrada','terminal',now()-($2||' days')::interval-interval '1 minute')",[cuenta,String(d)]);
await db.query("insert into rest_personal_checadas(cuenta_id,persona,tipo,origen,instante) values($1,'p-ana','entrada','terminal',now()-interval '6 days')",[cuenta]);   /* hueco: no cuenta */
await as(ana,async()=>{const e=await rpc('nuvoor_qr_estado',[cuenta,'a1']);assert.ok(e.racha>=3&&e.racha<=4,'racha '+e.racha);});
console.log('SQL 61: firma, 25 s, un solo uso, geocerca, selfie, comida, home office y permisos: OK');
