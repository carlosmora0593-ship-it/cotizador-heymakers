/* Arma, en un Postgres de verdad, tres negocios como están HOY (con sus PIN ya guardados), antes del SQL 100. Lo usan las dos pruebas del PIN único. */
import assert from 'node:assert/strict';import fs from 'node:fs';import {execFileSync} from 'node:child_process';import {randomUUID as uid,createHash} from 'node:crypto';
export const DB=process.env.PIN_DB||'pin_unico_prueba',BASE='pin_unico_base';
export const psql=(db,args,input)=>execFileSync('psql',['-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-d',db,...args],{input,encoding:'utf8',stdio:['pipe','pipe','pipe'],maxBuffer:1e8});
export const sha=t=>createHash('sha256').update(t).digest('hex'),L=v=>v===null||v===undefined?'null':"'"+(typeof v==='object'?JSON.stringify(v):String(v)).replace(/'/g,"''")+"'";
const hay=n=>psql('postgres',['-c',`select 1 from pg_database where datname='${n}'`]).trim()==='1';
if(!hay(BASE)){
  try{psql('postgres',[],'create role anon nologin;create role authenticated nologin;create role service_role nologin bypassrls;');}catch{}
  psql('postgres',['-c',`create database ${BASE}`]);psql(BASE,['-f','tests/pin-unico/supabase-de-prueba.sql']);
  for(const f of fs.readdirSync('sql').filter(f=>/^\d+.*\.sql$/.test(f)&&parseInt(f)<100&&!/^(11|73|74|94|96|97|99)-/.test(f)/* 74 pide pg_net; 73, 94, 96, 97 y 99 esperan a publicarse */).sort((a,b)=>parseInt(a)-parseInt(b)||a.localeCompare(b)))psql(BASE,['-f','sql/'+f]);
}
psql('postgres',['-c',`drop database if exists ${DB} with (force)`]);psql('postgres',['-c',`create database ${DB} template ${BASE}`]);
export const q=s=>{const o=psql(DB,['-c',`select coalesce(json_agg(t),'[]') from (${s}) t`]).trim();return JSON.parse(o);},x=s=>psql(DB,[],s);
/* llama a una función como lo hace el navegador: con la sesión de alguien y el rol authenticated */
export const rpc=(quien,f,args={},extra={})=>{
  const claims={sub:quien,role:'authenticated',...extra};
  const o=psql(DB,[],`select set_config('request.jwt.claim.sub',${L(quien)},false),set_config('request.jwt.claims',${L(claims)},false);set role authenticated;\n\\echo ===\nselect to_jsonb(public.${f}(${Object.entries(args).map(([k,v])=>k+'=>'+L(v)).join(',')}));`);
  return JSON.parse(o.split('===\n')[1].trim());
};
export const falla=(fn,re)=>{let e;try{fn();}catch(z){e=String(z.stderr||z);}assert.ok(e,'debía rechazarse');assert.match(e,re);};

/* ===== los negocios como están HOY, antes del SQL 100 ===== */
export const dR=uid(),dS=uid(),dI=uid(),ana=uid(),ajeno=uid(),vend=uid(),R=uid(),S=uid(),I=uid(),SAL='sal-r',SALS='sal-s',FOTO='data:image/jpeg;base64,/9j/4AAQ';
x('alter table auth.users disable trigger user;'+[dR,dS,dI,ana,ajeno,vend].map((u,i)=>`insert into auth.users(id,email) values('${u}','u${i}@ejemplo.test');`).join('')+
 `insert into cuentas(id,nombre,plan,estado,vence,producto,productos,alta_completa) values('${R}','Fonda QA','maker','activa',now()+interval '1 year','restaurant','{restaurant}',true),('${S}','Tienda QA','maker','activa',now()+interval '1 year','tiendita','{tiendita}',true),('${I}','Taller QA','pro','activa',now()+interval '1 year','taller','{taller}',true);
 insert into membresias(usuario_id,cuenta_id,rol) values('${dR}','${R}','admin'),('${dS}','${S}','admin'),('${dI}','${I}','admin'),('${vend}','${I}','ventas');`);
export const doc=(c,col,id,b)=>x(`insert into documentos(cuenta_id,coleccion,doc_id,cuerpo) values('${c}','${col}','${id}',${L(b)}) on conflict(cuenta_id,coleccion,doc_id) do update set cuerpo=excluded.cuerpo;`);
export const per=(c,sal,id,nombre,rol,pin,ex={})=>doc(c,'rest_equipo','persona_'+id,{id,nombre,rol,activo:true,eventoId:'',pin_hash:pin?sha(sal+pin):'',...ex});
doc(R,'rest_config','config_general',{pinSalt:SAL});doc(S,'rest_config','config_general',{pinSalt:SALS});doc(I,'rest_config','config_general',{pinSalt:'sal-i'});
per(R,SAL,'r-dueno','Carmen Ríos','gerente','4826');per(R,SAL,'r-ana','Ana Solís','mesero','1357');per(R,SAL,'r-beto','Beto Lara','mesero','7788');per(R,SAL,'r-caro','Caro Peña','cocina','7788');
per(R,SAL,'r-dani','Dani Mora','cajero','90210');per(R,SAL,'r-eli','Eli Paz','mesero','');per(R,SAL,'r-baja','Fer Baja','mesero','2468',{activo:false});
per(S,SALS,'s-dueno','Sol Gil','gerente','5050',{fuente42:'personal'});per(S,SALS,'s-luz','Luz Vera','cajero','6161',{fuente42:'personal'});
doc(I,'config','equipo',{equipo:[{id:'i-dueno',nombre:'Memo Ruiz',rol:'admin',activo:true,pin:'3141'},{id:'i-pepe',nombre:'Pepe Sanz',rol:'produccion',activo:true,pin:'taller7'},{id:'i-rosa',nombre:'Rosa Díaz',rol:'ventas',activo:true,pin:'3141'}]});
export const TR='r'.repeat(40),TI='i'.repeat(40),AP='tableta-1',CEL='cel-ana';
x(`insert into rest_personal_terminales values('${R}','${sha(TR)}','${dR}',true,'Tableta'),('${I}','${sha(TI)}','${dI}',true,'Tableta');
insert into rest_personal_accesos(cuenta_id,persona_id,usuario_id,correo,activo,estado,solicitud,creada_por,aceptada) values('${R}','r-ana','${ana}','ana@ejemplo.test',true,'activo','${uid()}','${dR}',now());`);
export {uid};
