/* captcha.js con una página, una librería de Supabase y un Turnstile de mentira. No usa red ni claves reales. */
import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const FUENTE=fs.readFileSync('public/captcha.js','utf8');let n=0;const bien=t=>{n++;console.log('OK   ',t);};
assert.match(FUENTE,/const CLAVE_SITIO="[^"]*";/);
function mundo({clave='0xPRUEBA',script='bien',turnstile='solo',exige=true}={}){
  const pedidos=[],cuerpo=[],scripts=[];let usados=new Set(),serie=0,abiertos=0,maxAbiertos=0,oye={};
  const nodo=t=>({t,style:{},hijos:[],setAttribute(){},append(...x){this.hijos.push(...x);},remove(){const i=cuerpo.indexOf(this);if(i>=0)cuerpo.splice(i,1);}});
  const window={};
  const ts={render(c,o){abiertos++;maxAbiertos=Math.max(maxAbiertos,abiertos);
    if(turnstile==='falla')setTimeout(()=>o['error-callback']('x'),1);
    else if(turnstile==='clic')setTimeout(()=>{o['before-interactive-callback']();m.visible=cuerpo[0].style.display;setTimeout(()=>{o['after-interactive-callback']();o.callback('tok'+(++serie));},5);},1);
    else setTimeout(()=>o.callback('tok'+(++serie)),1);m.opciones=o;return 'w'+abiertos;},remove(){abiertos--;}};
  const document={head:{appendChild(s){scripts.push(s.src);setTimeout(()=>{if(script==='bien'){window.turnstile=ts;s.onload();}else s.onerror();},1);}},body:{appendChild(d){cuerpo.push(d);}},
    createElement:nodo,addEventListener(e,f){oye[e]=f;}};
  /* Supabase con la casilla CAPTCHA prendida: rechaza sin comprobación o con una ya usada. */
  const revisa=(quien,k,o)=>{pedidos.push({quien,k,o});if(exige&&(!k||usados.has(k)))return {data:{user:null,session:null},error:{code:'captcha_failed',message:'captcha protection: request disallowed (no captcha_token found)'}};usados.add(k);return {data:{ok:1},error:null};};
  const lib={};const auth=()=>({signInWithPassword:async d=>revisa('entrar',d.options?.captchaToken,d),signUp:async d=>revisa('alta',d.options?.captchaToken,d),signInWithOtp:async d=>revisa('codigo',d.options?.captchaToken,d),resend:async d=>revisa('reenvia',d.options?.captchaToken,d),
    resetPasswordForEmail:async(c,o)=>revisa('olvide',o?.captchaToken,{c,o}),getSession:async()=>({data:{session:1}}),verifyOtp:async()=>({data:{session:1},error:null}),signInWithOAuth:async()=>({error:null})});
  Object.defineProperty(lib,'createClient',{enumerable:true,get:()=>()=>({auth:auth(),from:()=>1})});Object.defineProperty(lib,'otra',{enumerable:true,get:()=>7});   /* como la trae de verdad: de sólo lectura */
  window.supabase=lib;const m={window,pedidos,cuerpo,scripts,oye,lib,max:()=>maxAbiertos};
  vm.runInNewContext(FUENTE.replace('CLAVE_SITIO=""','CLAVE_SITIO='+JSON.stringify(clave)),{window,document,setTimeout,clearTimeout,Promise,Error,String,Object});
  return m;
}
{const m=mundo({clave:''});assert.equal(m.window.supabase,m.lib);assert.equal(m.scripts.length,0);assert.deepEqual(Object.keys(m.oye),[]);bien('apagado: no toca la librería, no baja nada y no escucha nada');}
{const m=mundo(),c=m.window.supabase.createClient('u','k');assert.equal(m.window.supabase.otra,7);assert.equal(m.scripts.length,0);assert.ok((await c.auth.getSession()).data.session);assert.ok((await c.auth.verifyOtp({})).data.session);assert.equal(m.scripts.length,0);bien('encendido: abrir con la sesión guardada no pide nada');
 const d={email:'a@ejemplo.test',password:'x',options:{data:{nombre:'A'}}};
 assert.equal((await c.auth.signInWithPassword({email:'a',password:'b'})).error,null);assert.equal((await c.auth.signUp(d)).error,null);assert.equal(m.pedidos[1].o.options.data.nombre,'A');assert.equal(d.options.captchaToken,undefined);
 assert.equal((await c.auth.signInWithOtp({email:'a',options:{shouldCreateUser:false}})).error,null);assert.equal(m.pedidos[2].o.options.shouldCreateUser,false);assert.equal((await c.auth.resend({type:'signup',email:'a'})).error,null);
 assert.equal((await c.auth.resetPasswordForEmail('a',{redirectTo:'r'})).error,null);assert.equal(m.pedidos[4].o.o.redirectTo,'r');
 assert.equal(new Set(m.pedidos.map(x=>x.k)).size,5);assert.equal(m.scripts.length,1);assert.equal(m.cuerpo.length,0);bien('entrar, crear cuenta, código, reenvío y olvidé: cada uno con su comprobación nueva y sin perder sus datos');}
{const m=mundo(),c=m.window.supabase.createClient();const r=await Promise.all([1,2,3].map(()=>c.auth.signInWithPassword({email:'a',password:'b'})));assert.ok(r.every(x=>!x.error));assert.equal(m.max(),1);bien('tres toques seguidos: una comprobación a la vez');}
{const m=mundo({turnstile:'clic'}),c=m.window.supabase.createClient();assert.equal((await c.auth.signInWithPassword({email:'a',password:'b'})).error,null);assert.equal(m.visible,'block');assert.equal(m.cuerpo.length,0);bien('si duda, enseña el aviso y lo quita al terminar');}
for(const mal of [{script:'mal'},{turnstile:'falla'}]){
 const a=mundo({...mal,exige:false}).window.supabase.createClient();assert.equal((await a.auth.signInWithPassword({email:'a',password:'b'})).error,null);
 const b=mundo(mal).window.supabase.createClient(),r=await b.auth.signInWithPassword({email:'a',password:'b'});assert.match(r.error.message,/No pudimos comprobar que eres una persona/);}
bien('sin red o con Turnstile caído: si Supabase no la exige se entra igual; si la exige, lo dice en español');
/* Toda página que deja entrar la trae justo después de la librería, que va fija en la misma versión. */
const paginas=[];(function anda(d){for(const f of fs.readdirSync(d,{withFileTypes:true})){const p=d+'/'+f.name;if(f.isDirectory())anda(p);else if(f.name.endsWith('.html'))paginas.push(p);}})('public');
const LIB='@supabase/supabase-js@2.45.0/dist/umd/supabase.js"></script>',SIN=new Set(['public/restaurante/jornada.html','public/tiendita/nueva.html']);let con=0;
for(const p of paginas){const s=fs.readFileSync(p,'utf8');if(!/<script[^>]+supabase-js/.test(s)||SIN.has(p))continue;con++;assert.ok(s.includes(LIB),p+' sin versión fija');assert.match(s.slice(s.indexOf(LIB)+LIB.length),/^<script (defer )?src="(\.\.\/)?captcha\.js\?v=/,p);}
assert.equal(con,9);assert.doesNotMatch(fs.readFileSync('public/restaurante/jornada.html','utf8'),/signIn|signUp/);bien('las 9 páginas que dejan entrar la cargan en su lugar');
console.log('Captcha: '+n+' comprobaciones bien');process.exit(0);
