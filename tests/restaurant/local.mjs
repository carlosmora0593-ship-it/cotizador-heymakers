/* Abre la app REAL de Restaurant contra un Postgres de verdad con todos los SQL del proyecto (01 al 93) y los que se pidan después.
   En lugar de supabase-js del CDN entra un cliente chico que habla con ese Postgres con el rol y la sesión de quien entra: valen las
   políticas y las funciones de verdad. Sin internet, sin datos de nadie. Uso: ver restaurant-*.mjs */
import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import {execFile} from 'node:child_process';
export * from '../pin-unico/negocios.mjs';
import {DB,psql,x,R,dR} from '../pin-unico/negocios.mjs';
const L=v=>v===null||v===undefined?'null':"'"+(typeof v==='object'?JSON.stringify(v):String(v)).replace(/'/g,"''")+"'",ID=s=>{const j=/^cuerpo->>(\w+)$/.exec(s);if(j)return `cuerpo->>'${j[1]}'`;if(!/^[a-z_][a-z0-9_]*$/.test(s))throw Error('nombre '+s);return s;};
const corre=(quien,sql)=>new Promise(ok=>{const claims={sub:quien||'',role:'authenticated',email:'dueno@ejemplo.test'};const p=execFile('psql',['-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-v','VERBOSITY=verbose','-d',DB],{maxBuffer:1e8},(e,o,err)=>{
  if(e){const m=/ERROR:\s+(\w{5}): (.*)/.exec(err)||[];const h=/HINT:\s+(.*)/.exec(err);return ok({data:null,error:{code:m[1]==='42883'?'PGRST202':m[1]||'XX000',message:m[2]||err,hint:h?h[1]:null}});}
  const t=o.slice(o.indexOf('===\n')+4).trim();ok({data:t?JSON.parse(t):null,error:null});});
  p.stdin.end(`select set_config('request.jwt.claim.sub',${L(quien)},false),set_config('request.jwt.claims',${L(claims)},false);set role authenticated;\n\\echo ===\n${sql}`);});
function sqlDe(q){
  const w=(q.f||[]).map(([op,c,v])=>op==='in'?`${ID(c)}::text in (${v.map(L).join(',')||'null'})`:op==='is'?`${ID(c)} is ${v===null?'null':v?'true':'false'}`:op==='or'?'true':`(${ID(c)}) ${({eq:'=',neq:'<>',gt:'>',gte:'>=',lt:'<',lte:'<=',like:'like',ilike:'ilike'})[op]} ${L(v)}`).join(' and ')||'true';
  const cols=!q.s||q.s==='*'?'*':q.s.split(',').map(c=>ID(c.trim())).join(','),T='public.'+ID(q.t);
  const sel=b=>`select coalesce(json_agg(t),'[]') from (${b}) t;`;
  if(q.op==='select')return sel(`select ${cols} from ${T} where ${w}${(q.o||[]).length?' order by '+q.o.map(([c,a])=>ID(c)+(a?'':' desc')).join(','):''}${q.l?' limit '+Math.min(+q.l,+process.env.FILAS_MAX||1e9):''}${q.desde?' offset '+(+q.desde):''}`);
  if(q.op==='delete')return `with d as (delete from ${T} where ${w} returning ${cols}) ${sel('select * from d')}`;
  if(q.op==='update')return `with d as (update ${T} set ${Object.entries(q.b).map(([k,v])=>`${ID(k)}=(jsonb_populate_record(null::${T},${L({[k]:v})})).${ID(k)}`).join(',')} where ${w} returning ${cols}) ${sel('select * from d')}`;
  const K=[...new Set(q.b.flatMap(r=>Object.keys(r)))].map(ID),conf=q.op==='upsert'?` on conflict (${q.c.split(',').map(c=>ID(c.trim())).join(',')}) do update set ${K.map(k=>`${k}=excluded.${k}`).join(',')}`:'';
  return `with d as (insert into ${T}(${K.join(',')}) select ${K.map(k=>'r.'+k).join(',')} from jsonb_populate_recordset(null::${T},${L(q.b)}) r${conf} returning ${cols}) ${sel('select * from d')}`;
}
const CLIENTE=`(()=>{const U=window.__USR,ses=U?{access_token:'local',user:{id:U,email:'dueno@ejemplo.test',user_metadata:{}}}:null;
const va=(r,b)=>fetch(r,{method:'POST',headers:{'x-quien':U||''},body:JSON.stringify(b)}).then(x=>x.json());
class Q{constructor(t){this.q={t,op:'select',f:[],o:[]};}select(s){this.q.s=s||'*';this.pide=1;return this;}insert(b){this.q.op='insert';this.q.b=[].concat(b);return this;}upsert(b,o){this.q.op='upsert';this.q.b=[].concat(b);this.q.c=(o&&o.onConflict)||'id';return this;}update(b){this.q.op='update';this.q.b=b;return this;}delete(){this.q.op='delete';return this;}
order(c,o){this.q.o.push([c,!o||o.ascending!==false]);return this;}limit(n){this.q.l=n;return this;}range(a,b){this.q.desde=a;this.q.l=b-a+1;return this;}abortSignal(){return this;}single(){this.uno=2;return this;}maybeSingle(){this.uno=1;return this;}
then(ok,no){return va('/tabla',this.q).then(r=>{if(r.error)return r;if(this.uno)r.data=r.data&&r.data[0]||null;else if(this.q.op!=='select'&&!this.pide)r.data=null;return r;}).then(ok,no);}}
['eq','neq','gt','gte','lt','lte','like','ilike','is','in'].forEach(k=>{Q.prototype[k]=function(c,v){this.q.f.push([k,c,v]);return this;};});
const canal=()=>{const c={on:()=>c,subscribe:f=>{f&&setTimeout(()=>f('SUBSCRIBED'),0);return c;},unsubscribe:()=>{},send:()=>{},track:()=>{}};return c;};
window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:ses},error:null}),getUser:async()=>({data:{user:ses&&ses.user},error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signOut:async()=>({error:null}),signInWithOtp:async()=>({error:null}),verifyOtp:async o=>o.token==='12345678'?{error:null}:{error:{message:'no'}},refreshSession:async()=>({data:{session:ses},error:null})},
from:t=>new Q(t),rpc:(f,a)=>va('/rpc/'+f,a||{}),channel:canal,removeChannel:()=>{},storage:{from:()=>({upload:async()=>({data:{},error:null}),remove:async()=>({error:null}),download:async()=>({data:null,error:{message:'sin fotos'}}),createSignedUrl:async()=>({data:null,error:{message:'sin fotos'}}),createSignedUrls:async()=>({data:[],error:null})})},functions:{invoke:async()=>({data:null,error:{message:'sin funciones'}})}})};})();`;
const TIPO={'.js':'text/javascript','.css':'text/css','.png':'image/png','.html':'text/html; charset=utf-8','.webmanifest':'application/json','.svg':'image/svg+xml'};
export const TAM={c:[390,844,2],k:[320,560,2],tp:[820,1180,1],ta:[1180,820,1],l:[1366,860,1]};
export async function local({pub='public',usuario=dR,cuenta=R,args=[],ruta='restaurante',tema='nuvoor_restaurant_tema'}={}){
  const srv=http.createServer((r,s)=>{const u=decodeURIComponent(new URL(r.url,'http://x').pathname);
    if(r.method==='POST'){let b='';r.on('data',d=>b+=d);r.on('end',async()=>{const q=r.headers['x-quien']||'';let o;try{const d=JSON.parse(b||'{}');o=await corre(q,u==='/tabla'?sqlDe(d):`select to_jsonb(public.${ID(u.slice(5))}(${Object.entries(d).filter(([,v])=>v!==undefined).map(([k,v])=>ID(k)+'=>'+(/_impresion$/.test(u)&&Array.isArray(v)?`array[${v.map(L).join(',')}]::text[]`:L(v))).join(',')}));`);}catch(e){o={data:null,error:{message:String(e.message)}};}s.setHeader('content-type','application/json');s.end(JSON.stringify(o));});return;}
    const f=path.join(pub,path.normalize(u));if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){s.statusCode=404;return s.end();}s.setHeader('content-type',TIPO[path.extname(f)]||'application/octet-stream');s.end(fs.readFileSync(f));}).listen(0,'127.0.0.1');
  await new Promise(k=>srv.once('listening',k));const url='http://127.0.0.1:'+srv.address().port;
  const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'../../tmp/categorias/playwright/package/index.mjs');
  const nav=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--no-sandbox',...args],...(process.env.CHROME?{executablePath:process.env.CHROME}:{})});const errores=[];
  async function abre(t='l',{oscuro=false,quien=usuario,antes,storage}={}){
    const ctx=await nav.newContext({viewport:{width:TAM[t][0],height:TAM[t][1]},deviceScaleFactor:TAM[t][2],timezoneId:'America/Mexico_City',locale:'es-MX',hasTouch:t!=='l',permissions:['camera'],...(storage?{storageState:storage}:{})});
    await ctx.route('**/*',r=>{const h=new URL(r.request().url());if(/^(data|blob):/.test(h.protocol)||h.origin===url)return r.continue();if(/supabase-js/.test(h.href))return r.fulfill({contentType:'text/javascript',body:CLIENTE});return r.abort();});
    await ctx.addInitScript(([q,o,k])=>{window.__USR=q;try{localStorage.setItem(k,o?'dark':'day');}catch(e){}},[quien,oscuro,tema]);if(antes)await ctx.addInitScript(antes);
    const p=await ctx.newPage();p.setDefaultTimeout(9000);p.t=t+(oscuro?'-noche':'');p.on('pageerror',e=>errores.push(p.t+': '+e.message));
    await p.goto(url+'/'+ruta+'/index.html?cuenta='+cuenta);return p;
  }
  return {abre,url,errores,nav,pon:d=>{pub=d;},cierra:async()=>{await nav.close();srv.close();}};
}
/* lo que está dentro de la app no es global: se llega a ello con los botones o con esto, sólo en las pruebas */
export const sqlDespues=L=>L.forEach(f=>psql(DB,['-f','sql/'+f]));
