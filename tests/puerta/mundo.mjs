/* La puerta de verdad contra un Postgres de verdad: la pantalla, los SQL 170 y 171 y la función puerta-invitar (con sus llamadas simuladas).
   Lo único fingido es el correo y Supabase Auth. Sin internet y sin datos de nadie. */
import fs from 'node:fs';process.env.PIN_DB||='puerta_pantalla';
const mod=await import('../restaurant/local.mjs');export const {q,x,rpc,psql,DB,uid,dI,dR,I,R,local,TAM}=mod;
for(const f of ['100-pin-unico','120-permisos-por-puesto','131-restaurant-ajustes-protegidos',...(process.env.SIN_PUERTA?[]:['170-puerta-unica','171-puerta-equipo'])])psql(DB,['-f',`sql/${f}.sql`]);
x("alter table auth.users enable trigger user;insert into ajustes_publicos(clave,valor) values('altas','{\"abiertas\":true}') on conflict(clave) do update set valor=excluded.valor;update auth.users set email_confirmed_at=now()");
const s=v=>"'"+String(v??'').replace(/'/g,"''")+"'",por=c=>q(`select id,email,raw_user_meta_data m,raw_app_meta_data a,email_confirmed_at c from auth.users where lower(email)=lower(${s(c)})`)[0],us=u=>u&&{id:u.id,email:u.email,user_metadata:u.m||{},app_metadata:{provider:'email',...(u.a||{})},identities:[{}]};
export const CLAVES={},CORREOS=[],M={confirmar:true,google:false,sinRed:false};
/* ---- Supabase Auth, en chico ---- */
export const AUTH={
  signUp:b=>{const y=por(b.email);if(y)return {data:{user:{...us(y),identities:[]},session:null}};const id=uid();try{x(`insert into auth.users(id,email,raw_user_meta_data,raw_app_meta_data${M.confirmar?'':',email_confirmed_at'}) values('${id}',${s(b.email)},${s(JSON.stringify(b.data))},'{"provider":"email"}'${M.confirmar?'':',now()'})`);}catch(e){return {error:{code:'unexpected_failure',message:'Database error saving new user'}};}CLAVES[b.email]=b.password;const u=us(por(b.email));return {data:{user:u,session:M.confirmar?null:{access_token:id,user:u}}};},
  otp:b=>{const y=por(b.email);if(b.token!=='123456'||!y)return {error:{message:'no'}};x(`update auth.users set email_confirmed_at=coalesce(email_confirmed_at,now()) where id='${y.id}'`);return {data:{session:{access_token:y.id,user:us(y)}}};},
  clave:b=>{const y=por(b.email);return y&&CLAVES[b.email]===b.password?(y.c?{data:{session:{access_token:y.id,user:us(y)}}}:{error:{message:'Email not confirmed'}}):{error:{message:'Invalid login credentials'}};},
  pon:b=>{CLAVES[q(`select email from auth.users where id=${s(b.quien)}`)[0].email]=b.password;return {data:{}};},manda:()=>({data:{}})
};
/* ---- la función de las invitaciones, tal cual se publica ---- */
globalThis.Deno={env:{get:k=>({SUPABASE_URL:'https://qa.test',SUPABASE_SERVICE_ROLE_KEY:'servicio',RESTAURANT_EMAIL_KEY:'k',RESTAURANT_EMAIL_FROM:'nuvoor@qa.test',SITIO_URL:'https://app.qa.test'})[k]},serve(){}};
const {handle}=await import('../../supabase/functions/puerta-invitar/index.ts');
const J=(o,st=200)=>new Response(JSON.stringify(o),{status:st}),fuera=globalThis.fetch;
globalThis.fetch=async(u,o={})=>{u=String(u);const b=o.body?JSON.parse(o.body):{},t=(o.headers?.Authorization||'').slice(7);
  if(u==='https://qa.test/auth/v1/user'){const y=q(`select id from auth.users where id::text=${s(t)}`)[0];return y?J({id:y.id}):J({},401);}
  if(u.endsWith('/rpc/puerta_invita')){try{return J(rpc(t,'puerta_invita',b));}catch(e){return J({message:/ERROR:\s+(?:\w{5}: )?(.*)/.exec(String(e.stderr||e))?.[1]},400);}}
  if(u.endsWith('/rpc/rest_personal_auth_buscar')){const y=por(b.p_correo);return J(y?{id:y.id,requierePassword:!CLAVES[y.email]}:{});}
  if(u.endsWith('/rpc/puerta_invitacion_enviada')){x(`select puerta_invitacion_enviada(${s(b.p_id)})`);return J(true);}
  if(u.endsWith('/generate_link')){let y=por(b.email);if(b.type==='invite'){if(y)return J({},422);x(`insert into auth.users(id,email,raw_user_meta_data,raw_app_meta_data,invited_at) values('${uid()}',${s(b.email)},${s(JSON.stringify(b.data))},'{"provider":"email"}',now())`);y=por(b.email);}return J({action_link:'https://qa.test/auth/v1/verify?token=t&redirect_to='+encodeURIComponent(b.redirect_to),email_otp:'123456',id:y.id});}
  if(u==='https://api.resend.com/emails'){CORREOS.push(b);return J({id:'1'});}return fuera(u,o);};
const src=fs.readFileSync('tests/restaurant/local.mjs','utf8'),i0=src.indexOf('const CLIENTE=`')+14,BASEC=(0,eval)(src.slice(i0,src.indexOf('`;',i0)+1)).replace("'x-quien':U||''","'x-quien':window.__USR||''");
export const EXTRA=`;(()=>{const S=()=>{try{return JSON.parse(localStorage.qa_ses||'null');}catch(e){return null;}},G=s=>{if(s){localStorage.qa_ses=JSON.stringify(s);window.__USR=s.user.id;}else{localStorage.removeItem('qa_ses');window.__USR='';}},a=async(f,b)=>{const r=await fetch('/qa-auth/'+f,{method:'POST',body:JSON.stringify(b||{})}).then(x=>x.json());if(r.data&&r.data.session)G(r.data.session);return {data:r.data||{},error:r.error||null};};const o=window.supabase.createClient;
window.supabase.createClient=(...z)=>{const c=o(...z);Object.assign(c.auth,{getSession:async()=>({data:{session:S()},error:null}),getUser:async()=>({data:{user:(S()||{}).user||null},error:null}),signOut:async()=>{G(null);return {error:null};},signUp:b=>a('signUp',{email:b.email,password:b.password,data:b.options.data}),verifyOtp:b=>a('otp',b),signInWithPassword:b=>a('clave',b),signInWithOtp:b=>a('manda',b),updateUser:b=>a('pon',{...b,quien:window.__USR}),signInWithOAuth:async b=>{window.__google=b;return {error:null};}});return c;};})();`;
export const CLIENTE=BASEC+EXTRA;
export const mundo=await local({args:process.env.CHROME_ARGS?process.env.CHROME_ARGS.split('|'):[]});
export async function abre(t='c',{oscuro=false,ruta='/puerta/index.html',sesion=null,ctx=null,zona='America/Mexico_City'}={}){
  const {nav,url,errores}=mundo;if(!ctx){ctx=await nav.newContext({viewport:{width:TAM[t][0],height:TAM[t][1]},deviceScaleFactor:TAM[t][2],timezoneId:zona,locale:'es-MX',hasTouch:t!=='l'});
  await ctx.route('**/*',async r=>{const u=new URL(r.request().url());if(/^(data|blob):/.test(u.protocol))return r.continue();if(M.sinRed&&u.origin===url&&/^\/(rpc|tabla|qa-auth)/.test(u.pathname))return r.abort();
    if(u.origin===url&&u.pathname.startsWith('/qa-auth/'))return r.fulfill({contentType:'application/json',body:JSON.stringify(AUTH[u.pathname.slice(9)](JSON.parse(r.request().postData()||'{}')))});
    if(u.origin===url)return u.pathname.endsWith('/')?r.continue({url:u.origin+u.pathname+'index.html'+u.search}):r.continue();if(/supabase-js/.test(u.href))return r.fulfill({contentType:'text/javascript',body:BASEC+EXTRA});
    if(u.pathname==='/auth/v1/settings')return r.fulfill({headers:{'access-control-allow-origin':'*'},contentType:'application/json',body:JSON.stringify({external:{google:M.google}})});
    if(u.pathname==='/functions/v1/puerta-invitar'){const H={'access-control-allow-origin':'*','access-control-allow-headers':'*'};if(r.request().method()==='OPTIONS')return r.fulfill({status:200,headers:H});const z=await handle(new Request('https://qa.test/f',{method:'POST',headers:{authorization:r.request().headers().authorization||''},body:r.request().postData()}));return r.fulfill({status:z.status,headers:H,contentType:'application/json',body:await z.text()});}
    return r.abort();});
  await ctx.addInitScript(([s,o])=>{try{if(s&&!localStorage.qa_ya){localStorage.qa_ses=JSON.stringify(s);}localStorage.qa_ya='1';window.__USR=(JSON.parse(localStorage.qa_ses||'null')||{user:{}}).user.id||'';if(o){localStorage.nuvoor_puerta_tema='oscuro';localStorage.nuvoor_restaurant_tema='dark';}}catch(e){}},[sesion,oscuro]);}
  const p=await ctx.newPage();p.setDefaultTimeout(9000);p.t=t;p.ctx=ctx;p.on('pageerror',e=>errores.push(p.url().slice(url.length)+': '+e.message));await p.goto(url+ruta);if(/puerta/.test(ruta))await p.waitForFunction(()=>!/\/puerta\//.test(location.pathname)||typeof S!=='undefined'&&S.parte!=='espera');return p;
}
export const sesionDe=c=>{const u=us(por(c));return {access_token:u.id,user:u};};
/* contesta el alta hasta «Revisa y abre» */
export async function llena(p,o={}){const d={pais:'MX',idi:0,sis:'restaurant',giro:'taqueria',correo:'ana@ejemplo.test',nombre:'Barbacoa La Loma',ver:async()=>{},hasta:'',...o},cl=async s=>{await p.click(s);await p.waitForTimeout(50);},en=()=>p.evaluate(()=>S.parte==='alta'?paso():S.parte);
  if(await en()==='portada'){await d.ver('portada');await cl('[data-a=empieza]');}
  for(let i=0;i<20;i++){const k=await en();if(k===d.hasta)return;await d.ver(k);
    if(k==='idioma'){await cl('#op-idi-'+d.idi);await cl('#bSi');}else if(k==='pais'){await cl('#op-pais-'+d.pais);await p.waitForTimeout(250);await d.ver('pais-confirma');await cl('#bSi');}
    else if(k==='edad'){await p.selectOption('#fMes','6');await p.selectOption('#fAno',String(d.ano||1988));await cl('#bSig');await cl('#bSi');}
    else if(k==='legal'){for(const b of await p.$$('[id^=bd-]')){const id=(await b.getAttribute('id')).slice(3);await cl('#bd-'+id);await p.waitForSelector('#hoja .leg-x');await cl('#hoja .hoja-p .btn');await p.check('#ck-'+id);}await cl('#bSig');}
    else if(k==='cuenta'){if(await p.$('.cta-ok')){await cl('#bSig');continue;}await cl('#v-correo');await p.fill('#fMail',d.correo);await p.fill('#fPw','ejemplo-123');await cl('#bSig');if(M.confirmar){await p.waitForSelector('#fConf');await d.ver('confirma');await p.fill('#fConf','123456');await cl('#bConf');}await p.waitForFunction(()=>S.a.cta);if(await en()==='invitado')return;await cl('#bSig');}
    else if(k==='quien'){const X=await p.evaluate(c=>PAISES[c].d[0],d.pais);await p.fill('#fPer','Ana López');await p.fill('#fTel','4431234567890'.slice(0,X));await cl('#bSig');}
    else if(k==='lugar'){const X=await p.evaluate(c=>({e:PAISES[c].cpe,c:PAISES[c].cp!==0,d:PAISES[c].cd,r:c==='MX'?'Michoacán':c==='CA'?'ON':PAISES[c].R[2]}),d.pais);await p.fill('#fN',d.nombre);await p.fill('#fCa','Calle 5 de Mayo 20');if(X.c)await p.fill('#fCp',X.e);await p.fill('#fC',X.d);await p.selectOption('#fR',X.r);await cl('#bSig');}
    else if(k==='que'){await cl('#op-sis-'+d.sis);if(await en()==='que')await cl('#bSig');}
    else if(k==='giro'){await cl('#op-giro-'+d.giro);await cl('#bSig');}else if(k==='tipo'){for(const z of [0,1]){await (await p.$$('.op[data-a=tipo]'))[z].click();await p.waitForTimeout(50);}await cl('#bSig');}
    else if(k==='sirve'){await (await p.$$('.op[data-a=sirve]'))[0].click();await cl('#bSig');}else return;}
}
