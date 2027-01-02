/* Las funciones del servidor con las llaves de siempre y con las nuevas (sb_secret_…), contra un Supabase de mentira que se porta
   como dice su documentación: una llave nueva en «Authorization» se rechaza; sólo vale en «apikey». */
import assert from 'node:assert/strict';
import {llaveServidor,llavePublica,fetch as pide} from '../supabase/functions/_shared/llaves.ts';
let n=0;const bien=(t)=>{n++;console.log('OK   ',t);};
const lee=o=>k=>o[k],VIEJA='eyJ.vieja.srv',ANON='eyJ.vieja.anon',NUEVA='sb_secret_deMentira',PUB='sb_publishable_deMentira';
const base={SUPABASE_URL:'https://sb.example.test',SUPABASE_SERVICE_ROLE_KEY:VIEJA,SUPABASE_ANON_KEY:ANON},
 nuevas={...base,SUPABASE_SECRET_KEYS:JSON.stringify({default:NUEVA}),SUPABASE_PUBLISHABLE_KEYS:JSON.stringify({default:PUB})};
const calla=f=>{const e=console.error;let m=0;console.error=()=>{m++;};try{return [f(),m];}finally{console.error=e;}};

assert.equal(llaveServidor(lee(nuevas)),VIEJA);assert.equal(llavePublica(lee(nuevas)),ANON);bien('apagado: aunque ya existan las nuevas, siguen las de siempre');
assert.equal(llaveServidor(lee({...nuevas,NUVOOR_LLAVES_NUEVAS:' Activada '})),NUEVA);assert.equal(llavePublica(lee({...nuevas,NUVOOR_LLAVES_NUEVAS:'activada'})),PUB);bien('encendido: usa las nuevas');
for(const roto of [undefined,'','no es json','{}','{"default":""}','{"default":"eyJ.otra"}','{"otra":"sb_secret_x"}'])assert.deepEqual(calla(()=>llaveServidor(lee({...base,SUPABASE_SECRET_KEYS:roto,NUVOOR_LLAVES_NUEVAS:'activada'}))),[VIEJA,1]);
bien('encendido sin llave nueva: sigue con la de siempre y lo deja escrito');
assert.equal(llaveServidor(lee({SUPABASE_SERVICE_KEY:'otra'})),'otra');assert.equal(llaveServidor(lee({})),'');bien('sin nada configurado no inventa llaves');

/* Supabase de mentira: el portero revisa apikey y Authorization de cada petición. */
const SESION='sesion-de-persona',USUARIO='11111111-1111-4111-8111-111111111111',CUENTA='22222222-2222-4222-8222-222222222222';
let vistas=[],viejasVivas=true;
const portero=h=>{
 const k=h.get('apikey')||'',a=(h.get('authorization')||'').replace(/^Bearer /,'');
 if(/^sb_(secret|publishable)_/.test(a))return 'llave nueva en Authorization';
 if(k!==NUEVA&&k!==PUB&&!(viejasVivas&&(k===VIEJA||k===ANON)))return 'apikey no vigente';
 if(a&&a!==SESION&&!(viejasVivas&&(a===VIEJA||a===ANON)))return 'token no vigente';
 return '';
};
const J=(s,d)=>new Response(s===204?null:JSON.stringify(d),{status:s});
globalThis.fetch=async(u,o={})=>{
 const url=new URL(u),h=new Headers(o.headers);vistas.push({host:url.host,ruta:url.pathname,apikey:h.get('apikey'),aut:h.get('authorization')});
 if(url.host!=='sb.example.test')return J(200,{id:'x'});
 const no=portero(h);if(no)return J(401,{message:no});
 if(url.pathname==='/auth/v1/user')return h.get('authorization')==='Bearer '+SESION?J(200,{id:USUARIO,email:'a@ejemplo.test'}):J(401,{});
 if(url.pathname.endsWith('/perfiles'))return J(200,[{cuenta_id:CUENTA,cuenta_activa:CUENTA,rol:'admin'}]);
 if(url.pathname.endsWith('/membresias'))return J(200,[{rol:'admin',cuenta_id:CUENTA}]);
 if(url.pathname.endsWith('/cuentas'))return J(200,[{id:CUENTA,producto:'taller',plan:'pro',estado:'activa',vence:new Date(Date.now()+864e5).toISOString()}]);
 if(url.pathname.endsWith('/staff'))return J(200,[]);
 if(url.pathname.endsWith('/rpc/avisos_altas_toma'))return J(200,[]);
 if(url.pathname.endsWith('/rpc/fiscal_pos_contexto'))return J(200,{emisor:null,factura:null,historial:[],ambiente:'test'});
 if(url.pathname.endsWith('/rpc/factura_linea_freno'))return J(200,0);
 if(url.pathname.endsWith('/rpc/factura_linea_contexto'))return J(200,{estado:'no_existe'});
 return J(200,{});
};
const pet=(cuerpo,sesion=SESION)=>new Request('https://fn.example.test/',{method:'POST',headers:{'content-type':'application/json',...(sesion?{authorization:'Bearer '+sesion}:{})},body:JSON.stringify(cuerpo)});
// Lo que se espera de cada función cuando la base sí le contesta. Con una llave mal puesta daría 401, 500 o 503.
const CASOS={
 'crear-pago':[{plan:'no-existe',ciclo:'mensual',cuenta_id:CUENTA},400],'portal-suscripcion':[{},409],'crear-suscripcion':[{plan:'nada'},400],
 'invitar-usuario':[{accion:'rol',rol:'ventas',usuario_id:USUARIO},200],'facturacion-suscripcion':[{accion:'x'},403],
 'facturacion-ventas':[{accion:'estado',cuenta:CUENTA,sistema:'taller',documento:'F-1'},200],'configurar-emisor-cfdi':[{accion:'nada',cuenta:CUENTA},400],
 'aviso-alta':[{},200],'factura-en-linea':[{accion:'buscar',codigo:'NO'},200]};
const corre=async(env,marca)=>{
 const r={};
 for(const [f,[cuerpo,espera]] of Object.entries(CASOS)){
  let fn;globalThis.Deno={env:{get:k=>env[k]},serve:x=>{fn=x;}};
  await import('../supabase/functions/'+f+'/index.ts?'+marca);
  const x=await fn(pet(cuerpo));r[f]=x.status;
  assert.equal(x.status,espera,f+' ('+marca+') contestó '+x.status+': '+(await x.clone().text()).slice(0,160));
 }
 return r;
};
await corre(base,'siempre');bien('con las llaves de siempre: '+Object.keys(CASOS).length+' funciones contestan como hoy');
vistas=[];await corre({...nuevas,NUVOOR_LLAVES_NUEVAS:'activada'},'nuevas');
const sb=vistas.filter(v=>v.host==='sb.example.test');assert.ok(sb.length>10);assert.ok(sb.every(v=>v.apikey===NUEVA),'todas van con la nueva');assert.ok(sb.every(v=>!/sb_/.test(v.aut||'')),'nunca en Authorization');
bien('con las nuevas: contestan igual, siempre en «apikey» y nunca en «Authorization» ('+sb.length+' llamadas)');
viejasVivas=false;await corre({...nuevas,NUVOOR_LLAVES_NUEVAS:'activada'},'retiradas');bien('con las de siempre ya desactivadas: nadie se queda sin servicio');

vistas=[];await pide('https://api.stripe.test/v1/x',{headers:{Authorization:'Bearer sk_test_x'}});await pide('https://sb.example.test/auth/v1/user',{headers:{apikey:NUEVA,authorization:'Bearer '+SESION}});
assert.equal(vistas[0].aut,'Bearer sk_test_x');assert.equal(vistas[1].aut,'Bearer '+SESION);bien('Stripe, Meta, Facturapi y la sesión de la persona pasan sin cambios');
console.log('Llaves de Supabase: '+n+' comprobaciones bien');process.exit(0);
