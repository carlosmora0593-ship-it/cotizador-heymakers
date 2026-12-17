/* SQL 66: pantalla de entrada (número de empleado + PIN + foto) encima de 61 y 64.
   Corre contra Postgres real en memoria (PGlite). */
import fs from 'node:fs';import assert from 'node:assert/strict';import {randomUUID,createHash} from 'node:crypto';
const {PGlite}=await import(process.env.PGLITE_MODULE||'../tmp/stripe/qa/package/dist/index.js');
const db=new PGlite();
await db.exec(`create role anon;create role authenticated;create role service_role;
create schema auth;create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;
create table staff(id uuid primary key,nombre text,rol text);
create table cuentas(id uuid primary key,nombre text,producto text,plan text not null default 'pro',estado text not null default 'activa',vence timestamptz);
create table membresias(usuario_id uuid,cuenta_id uuid,rol text);
create function rol_en(uuid) returns text language sql security definer as $$select rol from membresias where usuario_id=auth.uid() and cuenta_id=$1$$;
create table documentos(cuenta_id uuid,coleccion text,doc_id text,cuerpo jsonb,actualizado timestamptz,primary key(cuenta_id,coleccion,doc_id));
create table rest_personal_checadas(id uuid primary key default gen_random_uuid(),cuenta_id uuid not null references cuentas(id) on delete cascade,persona text not null,instante timestamptz not null default clock_timestamp(),tipo text not null check(tipo in ('entrada','salida')),foto text not null default '',anulada_por uuid,origen text not null,corregida_por uuid,solicitud uuid unique);
create table rest_personal_perfiles(cuenta_id uuid references cuentas(id) on delete cascade,persona text not null,horas numeric not null default 48,pago jsonb not null default '{}',horario jsonb not null default '{}',primary key(cuenta_id,persona));
create table rest_personal_disputas(id uuid primary key default gen_random_uuid(),cuenta_id uuid not null references cuentas(id) on delete cascade,checada_id uuid not null unique references rest_personal_checadas(id) on delete cascade,persona text not null,estado text not null default 'abierta');
create table rest_personal_terminales(cuenta_id uuid references cuentas(id) on delete cascade,token_hash text not null,usuario uuid not null,activo boolean not null default true,nombre text not null,primary key(cuenta_id,token_hash));
create table nuvoor_imprenta_pines(cuenta_id uuid not null references cuentas(id) on delete cascade,persona text not null,hash text not null,formato_legado boolean not null default false,primary key(cuenta_id,persona));
create function nuvoor_personal_rol_perfil(p_cuenta uuid,p jsonb) returns text language sql stable as $$select case when p->>'rol'='gerente' then 'gerente' else 'mesero' end$$;
create function nuvoor_personal_sesion(p_cuenta uuid,p_aparato text) returns jsonb language plpgsql stable security definer as $$
begin raise exception 'Confirma tu PIN para continuar.' using errcode='42501';end $$;`);
const sql61=fs.readFileSync('sql/61-personal-checkin-qr.sql','utf8'),sql64=fs.readFileSync('sql/64-checador-seguro.sql','utf8'),sql66=fs.readFileSync('sql/66-pantalla-de-entrada.sql','utf8');
await db.exec(sql61);await db.exec(sql64);await db.exec(sql66);await db.exec(sql66);   /* se puede repetir */
const one=async(s,p=[])=>(await db.query(s,p)).rows[0];
const dueno=randomUUID(),mesero=randomUUID(),ajeno=randomUUID(),cuenta=randomUUID(),otra=randomUUID();
for(const id of [dueno,mesero,ajeno])await db.query('insert into auth.users values($1)',[id]);
await db.query("insert into cuentas(id,nombre,producto) values($1,'Taller QA','taller'),($2,'Otro QA','taller')",[cuenta,otra]);
await db.query("insert into membresias values($1,$2,'admin'),($3,$2,'mesero'),($4,$5,'admin')",[dueno,cuenta,mesero,ajeno,otra]);
const SAL='sal-qa',hash=p=>createHash('sha256').update(SAL+p).digest('hex');
await db.query("insert into documentos values($1,'rest_config','config_general',$2)",[cuenta,{pinSalt:SAL}]);
const persona=(id,nombre,extra={})=>db.query("insert into documentos values($1,'rest_equipo',$2,$3)",[cuenta,id,{id,nombre,eventoId:'',...extra}]);
await persona('p-zoe','Zoe',{pin_hash:hash('1111')});          /* Tiendita/Restaurante: PIN en el equipo */
await persona('p-ana','Ana');                                     /* Imprenta: PIN en su tabla */
await db.query('insert into nuvoor_imprenta_pines values($1,$2,$3)',[cuenta,'p-ana',hash('2222')]);
await persona('p-gera','Gera',{rol:'gerente',pin_hash:hash('9999')});
await persona('p-baja','Baja',{activo:false,pin_hash:hash('3333')});
const TERM='t'.repeat(40),TERM2='u'.repeat(40);
await db.query("insert into rest_personal_terminales values($1,$2,$3,true,'Entrada'),($1,$4,$3,false,'Vieja')",[cuenta,createHash('sha256').update(TERM).digest('hex'),dueno,createHash('sha256').update(TERM2).digest('hex')]);
async function as(id,fn){
  await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.headers','',false)",[id||'']);
  await db.exec('set role authenticated');try{return await fn();}finally{await db.exec('reset role');}
}
const rpc=async(f,args)=>(await one(`select ${f}(${args.map((_,i)=>'$'+(i+1)).join(',')}) r`,args)).r;
const FOTO='data:image/jpeg;base64,/9j/4AAQ';
const checa=(numero,pin,{accion=null,foto=FOTO,term=TERM,quien=dueno}={})=>as(quien,()=>rpc('nuvoor_entrada_checar',[cuenta,term,numero,pin,foto,accion]));
const atrasa=async(min=1)=>{await db.exec('alter table rest_personal_checadas disable trigger nuvoor_checadas_guarda_64');await db.query(`update rest_personal_checadas set instante=instante-interval '${min} minute'`);await db.exec('alter table rest_personal_checadas enable trigger nuvoor_checadas_guarda_64');};
const limpia=()=>db.exec('delete from nuvoor_entrada_fallos');
const rechaza=async(p,re)=>{await assert.rejects(p,e=>re.test(e.message));};

/* --- números: sólo el dueño, se asignan solos por nombre, la baja no aparece --- */
await rechaza(as(mesero,()=>rpc('nuvoor_entrada_numeros',[cuenta])),/cuenta del negocio/);
await rechaza(as(ajeno,()=>rpc('nuvoor_entrada_numeros',[cuenta])),/cuenta del negocio/);
let lista=await as(dueno,()=>rpc('nuvoor_entrada_numeros',[cuenta]));
assert.deepEqual(lista.map(x=>[x.nombre,x.numero,x.tienePin]),[['Ana',1,true],['Gera',2,true],['Zoe',3,true]]);
assert.ok(!JSON.stringify(lista).includes(hash('1111')),'no regresa el PIN');
/* una persona nueva toma el primer número libre; los demás no cambian */
await persona('p-beto','Beto');
lista=await as(dueno,()=>rpc('nuvoor_entrada_numeros',[cuenta]));
assert.deepEqual(lista.map(x=>[x.nombre,x.numero]),[['Ana',1],['Gera',2],['Zoe',3],['Beto',4]]);
/* cambiar número */
let r=await as(dueno,()=>rpc('nuvoor_entrada_cambiar_numero',[cuenta,'p-zoe',1]));assert.equal(r.ok,false);assert.match(r.error,/otra persona/);
r=await as(dueno,()=>rpc('nuvoor_entrada_cambiar_numero',[cuenta,'p-zoe',12]));assert.equal(r.ok,true);
r=await as(dueno,()=>rpc('nuvoor_entrada_cambiar_numero',[cuenta,'p-zoe',0]));assert.equal(r.ok,false);
await rechaza(as(mesero,()=>rpc('nuvoor_entrada_cambiar_numero',[cuenta,'p-zoe',13])),/cuenta del negocio/);

/* --- quién puede registrar --- */
await rechaza(checa(12,'1111',{quien:mesero}),/cuenta del negocio/);
await rechaza(checa(12,'1111',{term:TERM2}),/no está autorizado/);          /* checador apagado */
await rechaza(checa(12,'1111',{term:'corto'}),/no está autorizado/);
r=await checa(12,'1111',{foto:''});assert.equal(r.codigo,'foto');
r=await checa(12,'1111',{foto:'data:image/png;base64,AAAA'});assert.equal(r.codigo,'foto');
assert.equal((await one('select count(*)::int n from rest_personal_checadas')).n,0);

/* --- entrada con PIN en el equipo (Zoe) y con PIN de Imprenta (Ana) --- */
r=await checa(12,'1111');assert.equal(r.ok,true);assert.equal(r.nombre,'Zoe');assert.equal(r.accion,'entrada');
let c=await one("select * from rest_personal_checadas where persona='p-zoe'");
assert.equal(c.tipo,'entrada');assert.equal(c.momento,'entrada');assert.equal(c.origen,'terminal');assert.equal(c.foto,FOTO);
r=await checa(1,'2222');assert.equal(r.ok,true);assert.equal(r.nombre,'Ana');
/* doble toque: no se duplica */
r=await checa(1,'2222',{accion:'salida'});assert.equal(r.codigo,'reciente');

/* --- con entrada abierta hay dos opciones: pide elegir sin registrar --- */
await atrasa(240);
r=await checa(12,'1111');assert.equal(r.ok,false);assert.equal(r.codigo,'elegir');assert.deepEqual(r.elegir,['comida_salida','salida']);assert.equal(r.nombre,'Zoe');
r=await checa(12,'1111',{accion:'entrada'});assert.equal(r.codigo,'accion');
r=await checa(12,'1111',{accion:'comida_salida'});assert.equal(r.ok,true);assert.equal(r.accion,'comida_salida');
await atrasa(40);
r=await checa(12,'1111');assert.equal(r.ok,true);assert.equal(r.accion,'comida_regreso');   /* sólo hay una opción: la toma sola */
c=await one("select tipo,momento from rest_personal_checadas where persona='p-zoe' order by instante desc limit 1");assert.deepEqual([c.tipo,c.momento],['entrada','comida_regreso']);
await atrasa(200);
r=await checa(12,'1111',{accion:'salida'});assert.equal(r.ok,true);
c=await one("select tipo,momento from rest_personal_checadas where persona='p-zoe' order by instante desc limit 1");assert.deepEqual([c.tipo,c.momento],['salida','salida']);

/* --- errores: mismo mensaje si el número no existe o el PIN no es; la baja no checa --- */
await atrasa(5);
const a=await checa(55,'1111'),b=await checa(1,'1111');assert.equal(a.error,b.error);assert.equal(a.error,'Número o PIN incorrecto.');
await limpia();
await as(dueno,()=>rpc('nuvoor_entrada_numeros',[cuenta]));
r=await checa(1,'12');assert.equal(r.codigo,'pin');
await limpia();

/* --- 3 PIN equivocados en un número lo detienen, aunque luego pongan el bueno --- */
for(const p of ['0000','0001','0002'])assert.equal((await checa(1,p)).codigo,'pin');
r=await checa(1,'2222');assert.equal(r.codigo,'espera');assert.ok(r.espera>0&&r.espera<=300);
r=await checa(12,'1111',{accion:'entrada'});assert.equal(r.ok,true);                   /* otro número sí puede */
await limpia();await atrasa(1);
/* un acierto borra los fallos de ese número */
await checa(1,'0000');await checa(1,'0001');assert.equal((await checa(1,'2222',{accion:'salida'})).ok,true);
assert.equal((await one("select count(*)::int n from nuvoor_entrada_fallos where clave='numero:1'")).n,0);
await limpia();
/* 15 fallos en el aparato (probando números distintos) detienen todo el aparato */
for(let i=100;i<115;i++)await checa(i,'0000');
r=await checa(12,'1111');assert.equal(r.codigo,'espera');
await limpia();

/* --- plan vencido --- */
await db.query("update cuentas set vence=now()-interval '1 day' where id=$1",[cuenta]);
await rechaza(checa(12,'1111'),/plan no está vigente/);
await db.query("update cuentas set vence=null where id=$1",[cuenta]);

/* --- salir: PIN de gerencia --- */
r=await as(dueno,()=>rpc('nuvoor_entrada_salir',[cuenta,'1111']));assert.equal(r.ok,false);   /* Zoe no es gerente */
r=await as(dueno,()=>rpc('nuvoor_entrada_salir',[cuenta,'9999']));assert.equal(r.ok,true);
await rechaza(as(mesero,()=>rpc('nuvoor_entrada_salir',[cuenta,'9999'])),/cuenta del negocio/);
for(let i=0;i<5;i++)await as(dueno,()=>rpc('nuvoor_entrada_salir',[cuenta,'0000']));
r=await as(dueno,()=>rpc('nuvoor_entrada_salir',[cuenta,'9999']));assert.equal(r.ok,false);assert.ok(r.espera>0);
await limpia();
/* sin ningún PIN en el negocio sale sin pedirlo */
await db.query("insert into documentos values($1,'rest_config','config_general',$2)",[otra,{pinSalt:SAL}]);
r=await as(ajeno,()=>rpc('nuvoor_entrada_salir',[otra,'']));assert.equal(r.ok,true);assert.equal(r.sinPin,true);

/* --- las tablas nuevas no se leen ni escriben desde la app --- */
await rechaza(as(dueno,()=>db.query('select * from nuvoor_personal_numeros')),/permission denied/);
await rechaza(as(dueno,()=>db.query('select * from nuvoor_entrada_fallos')),/permission denied/);
await rechaza(as(dueno,()=>db.query("select nuvoor66_pin_ok($1,'p-zoe','1111')",[cuenta])),/permission denied/);
assert.equal(await as(dueno,()=>rpc('nuvoor_entrada_disponible',[])),true);

/* --- la bitácora del SQL 64 recibe las checadas de la pantalla --- */
const bit=await one("select count(*)::int n from nuvoor_personal_bitacora b join rest_personal_checadas c on c.id=b.checada_id where c.origen='terminal' and b.evento='alta'");
assert.equal(bit.n,(await one("select count(*)::int n from rest_personal_checadas where origen='terminal'")).n,'la bitácora guarda cada alta');
console.log('pantalla-entrada-sql: ok');
