/* Nuvoor · Modo Demo de Recorrido Completo (sandbox).
   Sólo se carga con ?demo=1 (o dentro de una pestaña que ya lo activó). Sustituye a Supabase por un
   cliente falso que vive en memoria del navegador: no hay llamadas de red a Supabase ni a Facturapi.
   Todo lo que guarda va con el prefijo "nvdemo:" para NO mezclarse con datos reales del mismo navegador. */
(function(){
'use strict';
if(window.NuvoorDemo)return;
/* Exclusivo del super administrador: sólo arranca si el permiso lo puso el botón «Presentar demo» del Lab
   (que sólo ve quien la base confirma como dueño). Sin permiso, la página sigue como siempre. */
let permiso=0;try{permiso=Number(sessionStorage.getItem('nuvoor_demo_ok'))||0;}catch(e){}
if(!permiso||Date.now()-permiso>8*36e5){
  try{sessionStorage.removeItem('nuvoor_demo');sessionStorage.removeItem('nuvoor_demo_ok');}catch(e){}
  window.__nuvoorDemoBloqueada=true;return;
}
try{sessionStorage.setItem('nuvoor_demo','1');}catch(e){}

/* ---------- Dónde estamos ---------- */
const cs=document.currentScript;
const BASE=cs&&cs.src?cs.src.replace(/[^\/]*$/,''):location.origin+'/';
const V='20261212-2245';
const enDemoHtml=/\/demo\.html$/.test(location.pathname);

/* ---------- Almacenamiento aislado (prefijo) ---------- */
const NS='nvdemo:',base=window.localStorage;
const llaves=()=>{const r=[];for(let i=0;i<base.length;i++){const k=base.key(i);if(k&&k.indexOf(NS)===0)r.push(k.slice(NS.length));}return r;};
const hooks=[];
const api={
  getItem:k=>base.getItem(NS+k),
  setItem:(k,v)=>{base.setItem(NS+k,String(v));hooks.forEach(h=>{try{h(k,String(v));}catch(e){}});},
  removeItem:k=>base.removeItem(NS+k),
  clear:()=>llaves().forEach(k=>base.removeItem(NS+k)),
  key:i=>{const l=llaves();return i<l.length?l[i]:null;}
};
const prox=new Proxy(api,{
  get(t,p){if(p==='length')return llaves().length;if(p in t)return t[p];if(typeof p!=='string')return undefined;const v=base.getItem(NS+p);return v===null?undefined:v;},
  set(t,p,v){t.setItem(p,v);return true;},
  deleteProperty(t,p){t.removeItem(p);return true;},
  ownKeys(){return llaves();},
  has(t,p){return p in t||(typeof p==='string'&&base.getItem(NS+p)!==null);},
  getOwnPropertyDescriptor(t,p){if(typeof p==='string'&&base.getItem(NS+p)!==null)return{value:base.getItem(NS+p),enumerable:true,configurable:true,writable:true};return undefined;}
});
try{Object.defineProperty(window,'localStorage',{get:()=>prox,configurable:true});}catch(e){}

/* En pantallas anchas la demo muestra el menú lateral fijo (Imprenta y Store); en celular queda el cajón ☰. */
try{if(window.innerWidth>=1000&&base.getItem(NS+'nuvoor_menu')===null)base.setItem(NS+'nuvoor_menu','fijo');}catch(e){}
const S={
  get(k,d){try{const v=base.getItem(NS+'__d_'+k);return v?JSON.parse(v):d;}catch(e){return d;}},
  set(k,v){try{base.setItem(NS+'__d_'+k,JSON.stringify(v));}catch(e){}}
};
const uuid=()=>(crypto.randomUUID?crypto.randomUUID():'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.random()*16|0;return(c==='x'?r:(r&3|8)).toString(16);}));
const ahora=()=>new Date().toISOString();
const dias=n=>new Date(Date.now()+n*864e5).toISOString();

/* ---------- Giros, negocios y gente de ejemplo ---------- */
const GIROS={
  taller:{clave:'taller',nombre:'Imprenta',ruta:'index.html',negocio:'Imprenta Morelia Express'},
  restaurant:{clave:'restaurant',nombre:'Restaurant',ruta:'restaurante/',negocio:'Asadero La Calzada'},
  tiendita:{clave:'tiendita',nombre:'Store',ruta:'tiendita/',negocio:'Abarrotes Don Chuy'}
};
const EMPLEADOS={
  taller:[['Ana Martínez','admin'],['Luis Hernández','ventas'],['Marisol Torres','diseno'],['Jorge Ramírez','produccion']],
  restaurant:[['Ana Martínez','gerente'],['Luis Hernández','cajero'],['Marisol Torres','mesero'],['Jorge Ramírez','cocina']],
  tiendita:[['Ana Martínez','admin'],['Luis Hernández','ventas'],['Marisol Torres','ventas'],['Jorge Ramírez','ventas']]
};
const idCuenta=g=>'demo-'+g+'-0001';
const USER_ID='00000000-0000-4000-8000-00000000d3m0';

function rolCuenta(cfg,g){
  if(cfg.rol==='dueno')return 'admin';
  if(g==='taller')return cfg.rol==='cocina'?'produccion':'ventas';
  if(g==='tiendita')return 'ventas';
  return 'admin';   /* Restaurant: el rol operativo lo decide quién va primero en el equipo */
}
function sembrar(cfg){
  /* Restaurant: el equipo vive en el navegador; quien va primero es quien “está en la tablet”. */
  const g='restaurant',base_=['makersrest_v1_c_'+idCuenta(g)];
  const quien=cfg.rol==='dueno'?'gerente':cfg.rol==='cocina'?'cocina':'mesero';
  const eq=EMPLEADOS[g].map((x,i)=>({id:'demo-u'+(i+1),nombre:x[0]+(i===0?' (Dueña)':''),rol:x[1],pin:'',activo:true}));
  eq.sort((a,b)=>(b.rol===quien)-(a.rol===quien));
  S.set('seedEquipo',eq);
  base.setItem(NS+base_[0]+'_equipo',JSON.stringify(eq));
  base.setItem(NS+base_[0]+'_usuario',eq[0].id);   /* entra directo como esa persona, sin pantalla de PIN */
  /* Store: nombre del negocio y logo vacío; los productos de ejemplo los trae la propia app. */
  const kStore='makers-tiendita-v1:'+idCuenta('tiendita');
  if(!base.getItem(NS+kStore))try{
    const filas=[["Coca-Cola 600 ml","7501055300029","Bebidas",18,12,18,"pza","🥤"],["Agua natural 1 L","7501055310882","Bebidas",14,8,20,"pza","💧"],["Leche entera 1 L","7501055900053","Lácteos",29.5,21,10,"pza","🥛"],["Huevo blanco 1 kg","7501071300196","Abarrotes",48,37,8,"kg","🥚"],["Tortilla de maíz","7500000001001","Abarrotes",25,17,15,"kg","🌮"],["Arroz 1 kg","7501000111205","Abarrotes",32,24,10,"pza","🍚"],["Frijol 1 kg","7501000111304","Abarrotes",39,29,10,"pza","🫘"],["Aceite vegetal 1 L","7501005104548","Abarrotes",48,36,7,"pza","🫗"],["Papas clásicas 45 g","7501011111080","Botanas",19,12,15,"pza","🥔"],["Galletas María","7501000150109","Botanas",18,11,14,"paquete","🍪"],["Pan de caja","7501000115807","Panadería",48,34,7,"paquete","🍞"],["Papel higiénico 4 rollos","7501026004403","Higiene",38,27,6,"paquete","🧻"]];
    /* Con IVA y unidad SAT ya confirmados, para que cualquier ticket se pueda facturar en la demo. */
    const products=filas.map((x,i)=>({id:'demo-'+(i+1),name:x[0],code:x[1],category:x[2],price:x[3],cost:x[4],stock:x[5],min:Math.max(3,Math.floor(x[5]/3)),unit:x[6],emoji:x[7],kind:'producto',ivaFiscal:'16',satCode:'01010101',satUnit:x[6]==='kg'?'KGM':'H87',updatedAt:new Date().toISOString()}));
    base.setItem(NS+kStore,JSON.stringify({products,settings:{businessName:cfg.negocios.tiendita.nombre,businessType:'abarrotes'}}));
  }catch(e){}
}

/* ---------- Estado de la demo ---------- */
let CFG=S.get('cfg',null);
function guardaCfg(){S.set('cfg',CFG);window.dispatchEvent(new CustomEvent('nvdemo'));}
function hito(k){if(!CFG||CFG.hitos[k])return;CFG.hitos[k]=ahora();guardaCfg();}
function crear(o){
  const giro=GIROS[o.giro]?o.giro:'restaurant';
  const negocios={};
  Object.keys(GIROS).forEach(g=>{negocios[g]={id:idCuenta(g),nombre:g===giro&&o.negocio?o.negocio:GIROS[g].negocio};});
  CFG={giro,rol:'dueno',checkin:false,sesion:true,
    usuario:{id:USER_ID,email:o.correo||'dueno@demo.nuvoor.mx',nombre:o.nombre||'Ana Martínez'},
    negocios,hitos:{cuenta:ahora()},emisor:null,creado:ahora()};
  sembrar(CFG);guardaCfg();return CFG;
}
function reiniciar(){
  const prev=CFG;llaves().forEach(k=>base.removeItem(NS+k));
  CFG=null;
  if(prev){crear({giro:prev.giro,nombre:prev.usuario.nombre,correo:prev.usuario.email,negocio:prev.negocios[prev.giro].nombre});}
  return CFG;
}
function urlGiro(g,extra){
  const u=new URL(BASE+GIROS[g].ruta,location.href);u.searchParams.set('demo','1');u.searchParams.set('cuenta',idCuenta(g));
  if(extra)Object.keys(extra).forEach(k=>u.searchParams.set(k,extra[k]));return u.href;
}
function ir(g){CFG.giro=g;guardaCfg();location.href=urlGiro(g);}
function fijaRol(r){CFG.rol=r;CFG.checkin=r==='dueno'||r==='cocina';sembrar(CFG);guardaCfg();location.href=urlGiro(CFG.giro);}

/* ---------- Filas de las “tablas” ---------- */
const MAPA_PLAN={plan:'pro',estado:'activa'};
function filaCuenta(g){
  const n=CFG.negocios[g];
  return Object.assign({id:n.id,nombre:n.nombre,producto:g,productos:[g],vence:dias(30),creado:CFG.creado,multiempresa:false,sucursales:1},MAPA_PLAN);
}
function tabla(nombre){
  if(!CFG)return null;
  const U=CFG.usuario;
  switch(nombre){
    case 'mis_empresas':return Object.keys(GIROS).map(g=>Object.assign(filaCuenta(g),{rol:rolCuenta(CFG,g),activa:g===CFG.giro}));
    case 'cuentas':return Object.keys(GIROS).map(filaCuenta);
    case 'perfiles':return [{id:U.id,cuenta_id:CFG.negocios[CFG.giro].id,cuenta_activa:CFG.negocios[CFG.giro].id,nombre:U.nombre,correo:U.email,rol:rolCuenta(CFG,CFG.giro)}];
    case 'membresias':return Object.keys(GIROS).map(g=>({usuario_id:U.id,cuenta_id:CFG.negocios[g].id,rol:rolCuenta(CFG,g)}));
    case 'mi_equipo':return EMPLEADOS[CFG.giro].map((x,i)=>({id:i===0?U.id:'demo-u'+(i+1),nombre:x[0],correo:x[0].split(' ')[0].toLowerCase()+'@demo.nuvoor.mx',rol:x[1],creado:CFG.creado}));
    default:return null;
  }
}
const DB=()=>S.get('db',{});
const guardaDB=d=>S.set('db',d);

/* ---------- Constructor de consultas (imita a PostgREST) ---------- */
function cmp(a,b){return String(a)===String(b);}
function consulta(nombre){
  const q={op:'select',f:[],ord:null,lim:null,uno:null,pay:null,opt:null,ret:false};
  const filtra=fila=>q.f.every(([t,c,v])=>{
    const x=fila[c];
    switch(t){case 'eq':return cmp(x,v);case 'neq':return !cmp(x,v);case 'in':return v.map(String).includes(String(x));
      case 'is':return v===null?(x==null):cmp(x,v);case 'gt':return x>v;case 'gte':return x>=v;case 'lt':return x<v;case 'lte':return x<=v;
      case 'like':case 'ilike':return new RegExp('^'+String(v).replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/%/g,'.*')+'$','i').test(String(x==null?'':x));
      default:return true;}});
  const b={
    select(){if(q.op!=='select')q.ret=true;return b;},
    insert(p){q.op='insert';q.pay=p;return b;},
    update(p){q.op='update';q.pay=p;return b;},
    upsert(p,o){q.op='upsert';q.pay=p;q.opt=o||{};return b;},
    delete(){q.op='delete';return b;},
    order(c,o){q.ord=[c,!o||o.ascending!==false];return b;},
    limit(n){q.lim=n;return b;},range(a,z){q.lim=z-a+1;return b;},
    single(){q.uno='single';return b;},maybeSingle(){q.uno='maybe';return b;},
    or(){return b;},not(){return b;},match(o){Object.keys(o).forEach(k=>q.f.push(['eq',k,o[k]]));return b;},
    then(ok,mal){return Promise.resolve(corre()).then(ok,mal);},catch(f){return Promise.resolve(corre()).catch(f);}
  };
  ['eq','neq','in','is','gt','gte','lt','lte','like','ilike'].forEach(t=>{b[t]=(c,v)=>{q.f.push([t,c,v]);return b;};});
  function corre(){
    const virtual=tabla(nombre);let datos=DB(),filas=virtual||datos[nombre]||[],out=[];
    if(q.op==='select'||(virtual&&q.op!=='select')){out=filas.filter(filtra);}
    else if(q.op==='insert'){
      const lista=[].concat(q.pay);lista.forEach(r=>{const n=Object.assign({id:r.id||uuid(),actualizado:ahora(),creado:ahora()},r);filas.push(n);out.push(n);});datos[nombre]=filas;guardaDB(datos);vigila(nombre,out);
    }else if(q.op==='upsert'){
      const claves=String(q.opt.onConflict||'id').split(',').map(s=>s.trim());
      [].concat(q.pay).forEach(r=>{
        const prev=filas.find(x=>claves.every(c=>cmp(x[c],r[c])));
        if(prev){Object.assign(prev,r,{actualizado:ahora()});out.push(prev);}
        else{const n=Object.assign({id:r.id||uuid(),actualizado:ahora(),creado:ahora()},r);filas.push(n);out.push(n);}
      });datos[nombre]=filas;guardaDB(datos);vigila(nombre,out);
    }else if(q.op==='update'){
      filas.filter(filtra).forEach(x=>{Object.assign(x,q.pay,{actualizado:ahora()});out.push(x);});datos[nombre]=filas;guardaDB(datos);vigila(nombre,out);
    }else if(q.op==='delete'){
      out=filas.filter(filtra);datos[nombre]=filas.filter(x=>!out.includes(x));guardaDB(datos);
    }
    if(q.ord){const [c,asc]=q.ord;out=out.slice().sort((x,y)=>(x[c]>y[c]?1:x[c]<y[c]?-1:0)*(asc?1:-1));}
    if(q.lim!=null)out=out.slice(0,q.lim);
    out=out.map(x=>Object.assign({},x));
    if(q.uno==='single'){return out.length===1?{data:out[0],error:null}:{data:null,error:{code:'PGRST116',message:'JSON object requested, multiple (or no) rows returned'}};}
    if(q.uno==='maybe')return {data:out[0]||null,error:null};
    return {data:out,error:null,count:out.length};
  }
  return b;
}
/* Una venta cobrada en Imprenta queda en `documentos` (colección ventas). */
function vigila(tabla_,filas){
  if(tabla_==='documentos'&&filas.some(f=>f.coleccion==='ventas'))hito('venta');
}
/* Restaurant y Store guardan sus ventas en el navegador: se detectan al escribirlas. */
hooks.push((k,v)=>{
  if(!CFG||CFG.hitos.venta)return;
  try{
    if(/^makers-tiendita-v1:/.test(k)){const x=JSON.parse(v);if(x&&Array.isArray(x.sales)&&x.sales.length)hito('venta');}
    /* Restaurant: una cuenta cobrada es una comanda con estado «cerrada» que no se canceló. */
    else if(/^makersrest_v1_c_.*_comandas$/.test(k)){const x=JSON.parse(v);if(Array.isArray(x)&&x.some(t=>t&&t.estado==='cerrada'&&!t.cancelada))hito('venta');}
  }catch(e){}
});

/* ---------- Funciones (rpc) ---------- */
const ok=d=>({data:d,error:null});
const noExiste=n=>({data:null,error:{code:'PGRST202',message:'Could not find the function public.'+n+' in the schema cache'}});
function ficha(){
  const e=CFG&&CFG.emisor;const n=CFG&&CFG.negocios[CFG.giro];
  return window.__demoCfdi?window.__demoCfdi.ficha(CFG,n):{conectado:!!e,puede_editar:true};
}
const RPC={
  mi_cuenta:()=>ok(CFG.negocios[CFG.giro].id),
  mi_rol:()=>ok(rolCuenta(CFG,CFG.giro)),
  es_staff:()=>ok(false),
  cambiar_empresa:a=>{const g=Object.keys(GIROS).find(x=>idCuenta(x)===a.destino);if(g){CFG.giro=g;guardaCfg();}return ok(null);},
  nuvoor_negocios_disponible:()=>ok(true),
  altas_abiertas:()=>ok(false),
  stripe_confirmado:()=>ok(true),
  anuncio_registra:()=>ok(null),anuncio_marca:()=>ok(null),
  fiscal_emisor_ficha:()=>ok(ficha()),
  timbres_estado:()=>ok({incluye:50,restantes:50-((CFG&&CFG.timbrados)||0),saldo:0}),
  mis_timbres:()=>ok({incluye:50,restantes:50-((CFG&&CFG.timbrados)||0),saldo:0}),
  nuvoor_qr_estado:()=>ok({ok:false})   /* el check-in lo muestra la barra de demo, con su propio QR */
};
async function rpc(nombre,args){
  if(!CFG)return noExiste(nombre);
  const f=RPC[nombre];if(!f)return noExiste(nombre);
  try{return f(args||{});}catch(e){return {data:null,error:{message:String(e&&e.message||e)}};}
}

/* ---------- Almacenamiento (Storage) en memoria ---------- */
const ARCH={};
function storage(bucket){
  return {
    upload:async(ruta,archivo)=>{ARCH[bucket+'/'+ruta]=archivo;return ok({path:ruta});},
    download:async ruta=>{const a=ARCH[bucket+'/'+ruta];return a?ok(a instanceof Blob?a:new Blob([a])):{data:null,error:{message:'No encontrado'}};},
    createSignedUrl:async ruta=>{const a=ARCH[bucket+'/'+ruta];return ok({signedUrl:a instanceof Blob?URL.createObjectURL(a):'about:blank'});},
    createSignedUrls:async rutas=>ok(rutas.map(r=>({path:r,signedUrl:ARCH[bucket+'/'+r] instanceof Blob?URL.createObjectURL(ARCH[bucket+'/'+r]):'about:blank',error:null}))),
    getPublicUrl:ruta=>({data:{publicUrl:ARCH[bucket+'/'+ruta] instanceof Blob?URL.createObjectURL(ARCH[bucket+'/'+ruta]):'about:blank'}}),
    remove:async rutas=>{(rutas||[]).forEach(r=>delete ARCH[bucket+'/'+r]);return ok([]);},
    list:async()=>ok([]),move:async()=>ok(null),copy:async()=>ok(null)
  };
}

/* ---------- Auth ---------- */
const sesion=()=>CFG&&CFG.sesion?{access_token:'demo.sandbox.token',refresh_token:'demo',token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,
  user:{id:CFG.usuario.id,email:CFG.usuario.email,aud:'authenticated',role:'authenticated',user_metadata:{nombre:CFG.usuario.nombre},app_metadata:{}}}:null;
const oyentes=[];
function cliente(){
  const c={
    auth:{
      getSession:async()=>ok({session:sesion()}),
      getUser:async()=>ok({user:sesion()&&sesion().user}),
      refreshSession:async()=>ok({session:sesion(),user:sesion()&&sesion().user}),
      onAuthStateChange(cb){oyentes.push(cb);setTimeout(()=>{try{cb(sesion()?'SIGNED_IN':'SIGNED_OUT',sesion());}catch(e){}},0);return {data:{subscription:{unsubscribe(){const i=oyentes.indexOf(cb);if(i>=0)oyentes.splice(i,1);}}}};},
      signInWithPassword:async()=>{if(!CFG)return {data:{session:null,user:null},error:{message:'Primero crea la cuenta demo.'}};CFG.sesion=true;guardaCfg();return ok({session:sesion(),user:sesion().user});},
      signUp:async()=>({data:{session:null,user:null},error:{message:'En la demo las cuentas se crean en demo.html'}}),
      signOut:async()=>{if(CFG){CFG.sesion=false;guardaCfg();}oyentes.slice().forEach(cb=>{try{cb('SIGNED_OUT',null);}catch(e){}});return {error:null};},
      resetPasswordForEmail:async()=>ok({}),updateUser:async()=>ok({user:sesion()&&sesion().user}),
      setSession:async()=>ok({session:sesion()}),verifyOtp:async()=>ok({session:sesion()})
    },
    from:t=>consulta(t),
    rpc:(n,a)=>{const p=rpc(n,a);p.catch=p.catch.bind(p);return p;},
    storage:{from:storage},
    functions:{invoke:async(n,o)=>{const r=await borde(n,o&&o.body);return r.error?{data:null,error:{message:r.error}}:ok(r.datos);}},
    channel(){const ch={on(){return ch;},subscribe(cb){if(cb)setTimeout(()=>cb('SUBSCRIBED'),0);return ch;},unsubscribe(){return Promise.resolve('ok');},send(){return Promise.resolve('ok');}};return ch;},
    removeChannel:async()=>'ok',removeAllChannels:async()=>[],getChannels:()=>[]
  };
  return c;
}
const fake={createClient:()=>cliente(),__demo:true};
try{Object.defineProperty(window,'supabase',{get:()=>fake,set:()=>{},configurable:true});}catch(e){window.supabase=fake;}

/* ---------- Funciones de borde (Edge Functions) ---------- */
async function borde(nombre,cuerpo){
  if(!CFG)return {status:401,error:'Primero crea la cuenta demo.'};
  if(!window.__demoCfdi)return {status:503,error:'No disponible en la demo.'};
  if(nombre==='configurar-emisor-cfdi')return window.__demoCfdi.emisor(CFG,cuerpo,{guarda:guardaCfg,hito});
  if(nombre==='facturacion-ventas')return window.__demoCfdi.ventas(CFG,cuerpo,{guarda:guardaCfg,hito});
  return {status:404,error:'Esta función no existe en la demo.'};
}
async function leeCuerpo(init){
  const b=init&&init.body;if(!b)return {};
  if(typeof FormData!=='undefined'&&b instanceof FormData)return b;
  try{return JSON.parse(b);}catch(e){return {};}
}
const json=(o,status)=>new Response(JSON.stringify(o),{status:status||200,headers:{'Content-Type':'application/json'}});
const fetchReal=window.fetch.bind(window);
window.fetch=async function(entrada,init){
  const url=typeof entrada==='string'?entrada:(entrada&&entrada.url)||String(entrada);
  let u;try{u=new URL(url,location.href);}catch(e){return fetchReal(entrada,init);}
  const esSB=/supabase\.(co|in)$/.test(u.hostname)||(window.CONFIG&&window.CONFIG.SUPABASE_URL&&u.origin===String(window.CONFIG.SUPABASE_URL).replace(/\/+$/,''));
  if(!esSB)return fetchReal(entrada,init);
  const m=u.pathname.match(/^\/functions\/v1\/([^\/?]+)/);
  if(m){
    const r=await borde(m[1],await leeCuerpo(init));
    return r.error?json({error:r.error},r.status||400):json(r.datos);
  }
  if(/^\/storage\/v1\/object\/sign\//.test(u.pathname)){
    const ext=(u.pathname.match(/\.(pdf|xml)$/i)||[])[1]||'pdf';
    const bl=window.__demoCfdi?await window.__demoCfdi.archivo(CFG,u.pathname,ext):new Blob(['demo']);
    return new Response(bl,{status:200});
  }
  if(/^\/auth\/v1\/settings/.test(u.pathname))return json({external:{email:true},disable_signup:true});
  return json({});
};
/* El PIN obligatorio del dueño (personal/pin-dueno.js) se salta en la demo: taparía todo el recorrido. */
(function(){let real;try{Object.defineProperty(window,'NuvoorPinDueno',{configurable:true,get:()=>real,set:v=>{real=v&&typeof v==='object'?Object.assign({},v,{montar:()=>({})}):v;}});}catch(e){}})();
/* Sin service workers: no se cachea nada de la demo en el navegador. */
try{if(window.ServiceWorkerContainer)ServiceWorkerContainer.prototype.register=function(){return Promise.resolve({scope:location.href,update(){},unregister(){return Promise.resolve(true);},addEventListener(){}});};}catch(e){}

/* ---------- Fuera de sesión → pantalla de registro demo ---------- */
if(!enDemoHtml&&!(CFG&&CFG.sesion)){
  try{location.replace(BASE+'demo.html');}catch(e){}
}

window.NuvoorDemo={
  base:BASE,giros:GIROS,idCuenta,
  cfg:()=>CFG,crear,reiniciar,hito,ir,fijaRol,urlGiro,guarda:guardaCfg,
  empleados:g=>EMPLEADOS[g||(CFG&&CFG.giro)||'restaurant'],
  storage:S,
  salir(){try{sessionStorage.removeItem('nuvoor_demo');sessionStorage.removeItem('nuvoor_demo_ok');}catch(e){}location.href=BASE+'lab.html';}
};

/* ---------- Carga de las otras piezas (en orden, antes de que corra la página) ---------- */
try{
  /* pdf-lib se carga aquí (sin huella SRI) para que la constancia y la factura PDF salgan aun sin internet. */
  document.write('<script src="'+BASE+'vendor/pdf-lib-1.17.1.min.js"><\/script><script src="'+BASE+'demo-cfdi.js?v='+V+'"><\/script>');
  if(!enDemoHtml)document.write('<link rel="stylesheet" href="'+BASE+'demo-barra.css?v='+V+'"><script src="'+BASE+'demo-barra.js?v='+V+'" defer><\/script>');
}catch(e){}
})();
