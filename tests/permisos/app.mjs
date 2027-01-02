/* La app de verdad (index.html y cuenta.js) contra un Postgres de verdad con todos los SQL, entrando como cada puesto.
   No toca la base real: la librería de Supabase se cambia por una que habla con el Postgres de prueba.
   Correr desde la raíz del repo: PGHOST=… PGPORT=… PGUSER=postgres node tests/permisos/correr.mjs (puppeteer-core y @sparticuz/chromium). */
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import {spawn} from 'node:child_process';
import chromium from '@sparticuz/chromium';import puppeteer from 'puppeteer-core';
import {q,x,DB,L,I,vend,dI,uid} from '../pin-unico/negocios.mjs';
export {q,x,I,vend,dI,uid};
export const V2=uid(),TAL=uid(),DIS=uid();
export const zz=ms=>new Promise(r=>setTimeout(r,ms)),bien=[],mal=[];
/* espera a que la base tenga algo, hasta 10 segundos */
export const hasta=async (f,ms=10000)=>{for(let i=0;i<ms/200;i++){try{if(f())return true;}catch{}await zz(200);}return false;};
export const T=(n,c,v)=>{(c?bien:mal).push(n);console.log((c?'✓ ':'✗ ')+n+(c?'':' → '+JSON.stringify(v)?.slice(0,600)));};
/* ---------- los datos ---------- */
x(`alter table auth.users disable trigger user;`+[V2,TAL,DIS].map((u,i)=>`insert into auth.users(id,email) values('${u}','p${i}@ejemplo.test');`).join('')+
 `insert into perfiles(id,cuenta_id,nombre,correo,rol) values('${dI}','${I}','Dueña Demo','d@ejemplo.test','admin'),('${vend}','${I}','Rosa Ventas','v@ejemplo.test','ventas'),('${V2}','${I}','Beto Ventas','v2@ejemplo.test','ventas'),('${TAL}','${I}','Tito Taller','t@ejemplo.test','produccion'),('${DIS}','${I}','Dani Diseño','s@ejemplo.test','diseno') on conflict(id) do update set nombre=excluded.nombre,rol=excluded.rol,cuenta_id=excluded.cuenta_id;
  insert into membresias(usuario_id,cuenta_id,rol) values('${V2}','${I}','ventas'),('${TAL}','${I}','produccion'),('${DIS}','${I}','diseno') on conflict do nothing;
  update perfiles set cuenta_activa='${I}' where cuenta_id='${I}';`);
const FX=JSON.parse(fs.readFileSync('public/demo-imprenta.js','utf8').match(/var FX=(\{.*\});?\s*$/m)[1].replace(/;$/,''));
export const HOY=q(`select (now() at time zone 'America/Mexico_City')::date::text d`)[0].d;
for(const d of FX.docs){if(['ventas','caja'].includes(d.coleccion))continue;const k=d.cuerpo.cot;if(k&&!k.op){k.articuloId='tz';(k.items||[]).forEach(i=>{i.articuloId='tz';i.tallas=[];});k.tallas=[];}
 x(`insert into documentos(cuenta_id,coleccion,doc_id,cuerpo,fecha) values('${I}',${L(d.coleccion)},${L(d.doc_id)},${L(d.cuerpo)},${L(d.cuerpo.fecha||null)}) on conflict do nothing;`);}
/* una taza sin talla ni color, para vender en mostrador */
x(`update documentos set cuerpo=jsonb_set(cuerpo,'{cat,articulos}',(cuerpo->'cat'->'articulos')||'[{"id":"tz","nombre":"Taza blanca 11 oz","cat":"Tazas","costo":22,"precio":90,"existencia":40}]'::jsonb) where cuenta_id='${I}' and doc_id='catalogo';`);
x(`update documentos set cuerpo=jsonb_set(cuerpo,'{equipo}',${L([{id:dI,nombre:'Dueña Demo',rol:'admin',activo:true},{id:vend,nombre:'Rosa Ventas',rol:'ventas',activo:true},{id:V2,nombre:'Beto Ventas',rol:'ventas',activo:true},{id:TAL,nombre:'Tito Taller',rol:'produccion',activo:true},{id:DIS,nombre:'Dani Diseño',rol:'diseno',activo:true}])}::jsonb) where cuenta_id='${I}' and doc_id='equipo';`);
export const doc=(col,id)=>(q(`select cuerpo from documentos where cuenta_id='${I}' and coleccion=${L(col)} and doc_id=${L(id)}`)[0]||{}).cuerpo;
export const docs=col=>q(`select doc_id,cuerpo from documentos where cuenta_id='${I}' and coleccion=${L(col)} order by doc_id`);
/* ---------- el servidor: la app y la base ---------- */
const id=s=>{if(!/^[a-z_][a-z0-9_]*$/i.test(s))throw Error('nombre '+s);return '"'+s+'"';};
const val=v=>v===null||v===undefined?'null':typeof v==='object'?L(v)+'::jsonb':typeof v==='number'||typeof v==='boolean'?String(v):L(v);
function arma(o){
  if(o.rpc)return `select coalesce(json_agg(t.v),'[]') from (select to_jsonb(public.${id(o.rpc)}(${Object.entries(o.args||{}).map(([k,v])=>id(k)+'=>'+(v!==null&&typeof v==='object'?L(v)+'::jsonb':v===null||v===undefined?'null':L(String(v)))).join(',')})) v) t;`;
  const w=(o.f||[]).map(([op,c,v])=>op==='in'?`${id(c)} in (${v.map(val).join(',')||'null'})`:v===null?`${id(c)} is ${op==='neq'?'not ':''}null`:`${id(c)} ${({eq:'=',neq:'<>',gte:'>=',lte:'<=',gt:'>',lt:'<'})[op]} ${val(v)}`).join(' and '),W=w?' where '+w:'';
  const cols=o.sel&&o.sel!=='*'?o.sel.split(',').map(c=>id(c.trim())).join(','):'*';
  if(o.op==='select')return `select coalesce(json_agg(t),'[]') from (select ${cols} from public.${id(o.t)}${W}${o.ord?' order by '+id(o.ord[0])+(o.ord[1]?'':' desc')+' nulls last':''}${o.lim?' limit '+(+o.lim):''}) t;`;
  let s;const R=o.sel?` returning ${cols}`:' returning 1';
  if(o.op==='delete')s=`delete from public.${id(o.t)}${W}${R}`;
  else if(o.op==='update')s=`update public.${id(o.t)} set ${Object.entries(o.pay).map(([k,v])=>id(k)+'='+val(v)).join(',')}${W}${R}`;
  else{const l=[].concat(o.pay),k=Object.keys(l[0]);s=`insert into public.${id(o.t)}(${k.map(id).join(',')}) values ${l.map(r=>'('+k.map(c=>val(r[c])).join(',')+')').join(',')}`+(o.op==='upsert'?` on conflict (${o.con.split(',').map(id).join(',')}) do update set ${k.map(c=>id(c)+'=excluded.'+id(c)).join(',')}`:'')+(o.sel?R:'');}
  return o.op==='select'||o.sel||o.op!=='insert'&&o.op!=='upsert'?`with t as (${s}) select coalesce(json_agg(t),'[]') from t;`:s+";\nselect '[]';";
}
const corre=(quien,o,otp)=>new Promise(res=>{
  let sql;try{sql=arma(o);}catch(e){return res({data:null,error:{code:'X',message:e.message}});}
  const p=spawn('psql',['-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-v','VERBOSITY=verbose','-d',DB]);let a='',b='';p.stdout.on('data',d=>a+=d);p.stderr.on('data',d=>b+=d);
  p.on('close',c=>{if(c){const m=b.match(/ERROR:\s+(\w{5}): (.*)/)||[];return res({data:null,error:{code:/^42883$/.test(m[1])?'PGRST202':m[1]||'X',message:m[2]||b.slice(0,200)}});}
    let d;try{d=JSON.parse(a.split('===\n')[1]||'[]');}catch(e){return res({data:null,error:{code:'X',message:'json '+a.slice(0,200)}});}res({data:o.rpc?d[0]:d,error:null});});
  p.stdin.end(`select set_config('request.jwt.claim.sub',${L(quien)},false),set_config('request.jwt.claims',${L({sub:quien,role:'authenticated',...(otp?{amr:[{method:'otp',timestamp:Math.floor(Date.now()/1000)}]}:{})})},false);set role authenticated;\n\\echo ===\n${sql}`);
});
export const pedidos=[],archivos=new Map();
const TIPO={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css',json:'application/json',png:'image/png',svg:'image/svg+xml',webp:'image/webp',woff2:'font/woff2',jpg:'image/jpeg'};
const RAIZ=process.env.DE||'public';/* DE=otra carpeta public, para reproducir en la versión publicada */
const srv=http.createServer((rq,rs)=>{
  if(rq.url==='/__base'){let b='';rq.on('data',d=>b+=d);rq.on('end',async()=>{const o=JSON.parse(b),r=await corre(rq.headers['x-quien'],o,rq.headers['x-otp']);pedidos.push({quien:rq.headers['x-quien'],o,error:r.error});rs.setHeader('content-type','application/json');rs.end(JSON.stringify(r));});return;}
  /* el almacén de archivos: cada quien sube a la carpeta de su negocio y se baja con su liga */
  if(rq.url.startsWith('/__arch?')){const p=decodeURIComponent(rq.url.slice(8));if(rq.method==='POST'){const B=[];rq.on('data',d=>B.push(d));rq.on('end',()=>{archivos.set(p,{b:Buffer.concat(B),t:rq.headers['x-tipo']||'',quien:rq.headers['x-quien']});rs.end('ok')});return;}const a=archivos.get(p);if(!a){rs.statusCode=404;return rs.end();}rs.setHeader('content-type',a.t||'application/octet-stream');return rs.end(a.b);}
  if(rq.url.startsWith('/__lista?')){const c=decodeURIComponent(rq.url.slice(9));rs.setHeader('content-type','application/json');return rs.end(JSON.stringify([...archivos].filter(([k])=>k.startsWith(c+'/')).map(([k,v])=>({name:k.slice(c.length+1),metadata:{size:v.b.length}}))));}
  const f=path.join(RAIZ,decodeURIComponent(rq.url.split('?')[0]));if(!f.startsWith(RAIZ)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){rs.statusCode=404;return rs.end();}
  rs.setHeader('content-type',TIPO[f.split('.').pop()]||'application/octet-stream');rs.end(fs.readFileSync(f));
});await new Promise(r=>srv.listen(0,'127.0.0.1',r));
export const U='http://127.0.0.1:'+srv.address().port;
/* ---------- la librería de Supabase, con lo que usa la app ---------- */
const LIB=quien=>`(function(){const Q=${JSON.stringify(quien)};
const manda=async o=>{if(!navigator.onLine)return {data:null,error:{message:'TypeError: Failed to fetch'}};try{const r=await fetch('/__base',{method:'POST',headers:{'x-quien':Q,...(window.__otp?{'x-otp':'1'}:{})},body:JSON.stringify(o)});return await r.json();}catch(e){return {data:null,error:{message:'TypeError: Failed to fetch'}};}};
const de=t=>{const o={t,op:'select',f:[],sel:'*'};let uno=0;const a={select(s){o.sel=s||'*';return a;},order(c,x){o.ord=[c,!(x&&x.ascending===false)];return a;},limit(n){o.lim=n;return a;},single(){uno=1;return a;},maybeSingle(){uno=2;return a;},
 insert(p){o.op='insert';o.pay=p;o.sel='';return a;},upsert(p,c){o.op='upsert';o.pay=p;o.con=(c&&c.onConflict)||'id';o.sel='';return a;},update(p){o.op='update';o.pay=p;o.sel='';return a;},delete(){o.op='delete';o.sel='';return a;},
 then(si,no){return manda(o).then(r=>uno&&!r.error?{data:(r.data||[])[0]||null,error:null}:r).then(si,no);}};
 for(const k of ['eq','neq','gte','lte','gt','lt'])a[k]=(c,v)=>{o.f.push([k,c,v]);return a;};a.is=(c,v)=>{o.f.push(['eq',c,v]);return a;};a.in=(c,v)=>{o.f.push(['in',c,v]);return a;};return a;};
const ses={user:{id:Q,email:'x@ejemplo.test',user_metadata:{}},access_token:'t'},canal={on(){return canal;},subscribe(){return canal;},unsubscribe(){}};
window.supabase={createClient:()=>({from:de,rpc:(f,a)=>{const p=manda({rpc:f,args:a||{}});p.maybeSingle=p.single=()=>p;return p;},
 auth:{getSession:async()=>({data:{session:ses}}),getUser:async()=>({data:{user:ses.user}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signOut:async()=>({}),signInWithOtp:async()=>({error:null}),verifyOtp:async o=>{if(o.token!==(window.__codigo||'12345678'))return {error:{message:'invalid'}};window.__otp=1;return {error:null,data:{session:ses}};}},
 storage:{from:()=>({upload:async(p,f)=>{try{await fetch('/__arch?'+encodeURIComponent(p),{method:'POST',headers:{'x-quien':Q,'x-tipo':(f&&f.type)||''},body:f});return {data:{path:p},error:null}}catch(e){return {data:null,error:{message:'TypeError: Failed to fetch'}}}},createSignedUrl:async p=>({data:{signedUrl:location.origin+'/__arch?'+encodeURIComponent(p)},error:null}),createSignedUrls:async l=>({data:l.map(p=>({path:p,signedUrl:location.origin+'/__arch?'+encodeURIComponent(p)})),error:null}),list:async(c,o)=>({data:o&&o.offset?[]:await (await fetch('/__lista?'+encodeURIComponent(c))).json(),error:null}),remove:async()=>({error:null}),download:async()=>({data:null,error:{message:'sin archivo'}})})},
 functions:{invoke:async()=>({data:null,error:{message:'sin función'}})},channel:()=>canal,removeChannel(){}})};})();`;
export async function entra(quien,{W=1366,H=900,pag=process.env.PAG||'index.html',perfil=null,camara=false}={}){
  const b=await puppeteer.launch({args:camara?[...chromium.args,'--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']:chromium.args,executablePath:await chromium.executablePath(),headless:true,userDataDir:perfil||undefined});
  const p=await b.newPage();await p.setViewport({width:W,height:H,deviceScaleFactor:W<700?2:1,isMobile:W<700,hasTouch:W<1100});await p.emulateTimezone('America/Mexico_City');
  const er=[];p.on('pageerror',e=>er.push(e.message));
  await p.setRequestInterception(true);
  p.on('request',r=>{const u=r.url();if(u.includes('supabase-js'))return r.respond({contentType:'text/javascript',body:LIB(quien)});u.startsWith(U)||/^(data|blob):/.test(u)?r.continue():r.abort();});
  await p.evaluateOnNewDocument(()=>{localStorage.setItem('cotizador_tour','1');});
  const abre=async()=>{await p.goto(U+'/'+pag,{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>window.__cargaLista===true||window.__cargaIncompleta,{timeout:40000}).catch(()=>{});await zz(1200);
    await p.evaluate(()=>{window.__av=[];const t0=toast;toast=t=>{__av.push(t);t0(t);};window.nConfirma=async()=>true;});};
  await abre();
  const cd=await p.createCDPSession();await cd.send('Network.enable');
  return {b,p,er,abre,e:(f,...a)=>p.evaluate(f,...a),red:si=>cd.send('Network.emulateNetworkConditions',{offline:!si,latency:0,downloadThroughput:-1,uploadThroughput:-1}),
    espera:async(f,...a)=>{for(let i=0;i<60;i++){if(await p.evaluate(f,...a).catch(()=>0))return true;await zz(250);}return false;}};
}
export const fin=()=>{srv.close();console.log(bien.length+' bien, '+mal.length+' mal');process.exit(mal.length?1:0);};
