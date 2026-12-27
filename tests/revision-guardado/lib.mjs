// utilidades: arma base, usuarios y navegador
import {execFileSync,spawn} from 'node:child_process';import fs from 'node:fs';import {randomUUID as uid} from 'node:crypto';
import path from 'node:path';import os from 'node:os';const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');export {uid};
const env=process.env,PGH=env.PGHOST||'/var/run/postgresql',PGP=env.PGPORT||'5432',SBJS=env.SUPABASE_UMD;
export const L=v=>v===null||v===undefined?'null':"'"+(typeof v==='object'?JSON.stringify(v):String(v)).replace(/'/g,"''")+"'";
export const DIR=import.meta.dirname,TMP=fs.mkdtempSync(path.join(os.tmpdir(),'guardado-'));
const espera=ms=>new Promise(r=>setTimeout(r,ms));export {espera};
export async function monta({db,port,pub=path.resolve(DIR,'../../public'),maxRows=1000,tpl=process.env.TPL||'lab_base'}){
 const psql=(d,input)=>execFileSync('psql',['-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-d',d],{input,encoding:'utf8',env,maxBuffer:1e9,stdio:['pipe','pipe','pipe']});
 psql('postgres',`drop database if exists ${db} with (force);`);psql('postgres',`create database ${db} template ${tpl};`);
 const x=s=>psql(db,s),q=s=>JSON.parse(psql(db,`select coalesce(json_agg(t),'[]') from (${s}) t;`));
 const users=[],uf=`${TMP}/users-${db}.json`;
 const usuario=(email,nombre='')=>{const u={id:uid(),email,nombre};x(`alter table auth.users disable trigger user;insert into auth.users(id,email) values('${u.id}','${email}');`);users.push(u);fs.writeFileSync(uf,JSON.stringify(users));return u;};
 const cuenta=(nombre,producto,plan='maker')=>{const id=uid();x(`insert into cuentas(id,nombre,plan,estado,vence,producto,productos,alta_completa) values('${id}',${L(nombre)},'${plan}','activa',now()+interval '1 year','${producto}','{${producto}}',true);`);return id;};
 const socio=(u,c,rol='admin')=>x(`insert into membresias(usuario_id,cuenta_id,rol) values('${u.id}','${c}','${rol}');insert into perfiles(id,cuenta_id,nombre,correo,rol,cuenta_activa) values('${u.id}','${c}',${L(u.nombre)},'${u.email}','${rol}','${c}') on conflict(id) do update set cuenta_activa=excluded.cuenta_activa;`);
 const doc=(c,col,id,b,extra={})=>x(`insert into documentos(cuenta_id,coleccion,doc_id,cuerpo,fecha,total) values('${c}','${col}','${id}',${L(b)},${L(extra.fecha)},${L(extra.total)}) on conflict(cuenta_id,coleccion,doc_id) do update set cuerpo=excluded.cuerpo;`);
 const pr=port+1000,cf=`${TMP}/pr-${db}.conf`;
 fs.writeFileSync(cf,`db-uri="postgres://authenticator@/${db}?host=${PGH}&port=${PGP}"\ndb-schemas="public"\ndb-anon-role="anon"\njwt-secret="secreto-de-prueba-de-treinta-y-dos-letras!!"\nserver-port=${pr}\ndb-max-rows=${maxRows}\n`);
 const P=spawn(env.POSTGREST||'postgrest',[cf],{stdio:['ignore','ignore',fs.openSync(`${TMP}/pr-${db}.log`,'w')]}),V=spawn('node',[`${DIR}/srv.mjs`,port,pub,pr],{env:{...process.env,USERS:uf},cwd:DIR,stdio:['ignore','ignore','inherit']});
 const base=`http://127.0.0.1:${port}`;for(let i=0;i<60;i++){try{const r=await fetch(base+'/rest/v1/tips?limit=1');if(r.status<500)break;}catch{}await espera(150);}
 const modo=m=>fetch(base+'/_modo',{method:'POST',body:JSON.stringify(m||{})}),log=()=>fetch(base+'/_log').then(r=>r.json());
 const {ses}=await import(`${DIR}/ses.mjs`);
 const rpc=async(u,f,args={})=>{const r=await fetch(base+'/rest/v1/rpc/'+f,{method:'POST',headers:{'content-type':'application/json',...(u?{authorization:'Bearer '+ses(u).access_token}:{})},body:JSON.stringify(args)});const t=await r.text();let j;try{j=JSON.parse(t);}catch{j=t;}return {status:r.status,data:j};};
 const rest=async(u,m,p,body,h={})=>{const r=await fetch(base+'/rest/v1/'+p,{method:m,headers:{'content-type':'application/json',prefer:'return=representation',...(u?{authorization:'Bearer '+ses(u).access_token}:{}),...h},body:body?JSON.stringify(body):undefined});const t=await r.text();let j;try{j=JSON.parse(t);}catch{j=t;}return {status:r.status,data:j};};
 let nav;
 /* un «aparato»: contexto de navegador propio, con la sesión ya iniciada */
 const aparato=async(u,{ancho=1280,alto=860,movil=false,init='',ls={}}={})=>{
  nav||=await chromium.launch({executablePath:env.CHROME||undefined,args:['--no-sandbox','--disable-gpu'],headless:true});
  const c=await nav.newContext({viewport:{width:ancho,height:alto},isMobile:movil,hasTouch:movil,serviceWorkers:'block',locale:'es-MX',timezoneId:'America/Mexico_City'});
  await c.route(/cdn\.jsdelivr\.net.*supabase/,r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync(SBJS,'utf8')}));
  await c.route(/^https?:\/\/(?!127\.0\.0\.1)/,r=>/supabase/.test(r.request().url())?r.fallback():r.abort());
  await c.addInitScript(({s,ls,init})=>{try{if(!localStorage.__sembrado){localStorage.__sembrado='1';if(s)localStorage.setItem('sb-127-auth-token',JSON.stringify(s));for(const k in ls)localStorage.setItem(k,ls[k]);localStorage.setItem('cotizador_tour','1');}}catch(e){}if(init)(0,eval)(init);},{s:u?ses(u):null,ls,init});
  const p=await c.newPage();p.setDefaultTimeout(6000);p.errs=[];p.on('pageerror',e=>p.errs.push(String(e).slice(0,200)));p.on('dialog',d=>d.accept());
  return {c,p,cierra:()=>c.close()};
 };
 const fin=async()=>{try{await nav?.close();}catch{}P.kill();V.kill();};
 const paginas=()=>nav?nav.contexts().flatMap(c=>c.pages()):[];
 return {paginas,x,q,usuario,cuenta,socio,doc,base,modo,log,rpc,rest,aparato,fin,db};
}
