(()=>{"use strict";
const P={
  taller:{name:"Nuvoor Imprenta",example:"https://nuvoor.mx/#imprenta",icon:"✂",sub:"Cotiza y organiza producción",href:"./taller.html"},
  restaurant:{name:"Nuvoor Restaurant",example:"https://nuvoor.mx/#restaurant",icon:"♨",sub:"Mesas, comandas y caja",href:"./restaurante/"},
  tiendita:{name:"Nuvoor Store",example:"https://nuvoor.mx/#store",icon:"▤",sub:"Mostrador, caja e inventario",href:"./tiendita/"}
};
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],params=new URLSearchParams(location.search),validos=Object.keys(P);
const android=!!window.MakersPrinter||params.get("app")==="android";
const sellosPos={taller:"cotizador",restaurant:"restaurant",tiendita:"store"};
let aperturaEnCurso=0;

async function consultaVersionesAndroid(){
  if(!android||navigator.onLine===false)return null;
  const control=new AbortController();
  const limite=setTimeout(()=>control.abort(),1000);
  try{
    const respuesta=await fetch("./version.json",{cache:"no-store",credentials:"omit",mode:"same-origin",signal:control.signal});
    return respuesta.ok?await respuesta.json():null;
  }catch(_){return null;}
  finally{clearTimeout(limite);}
}

function versionDelSistema(versiones,producto){
  const sello=versiones?.[sellosPos[producto]]||versiones?.build;
  return typeof sello==="string"&&/^\d{8}-\d{4}$/.test(sello)?sello:"";
}

function fechaVersion(sello){
  return sello.replace(/^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})$/,"$3/$2/$1 $4:$5");
}

async function muestraVersionesAndroid(){
  const estado=$("#androidVersiones");
  if(!android||!estado)return;
  estado.hidden=false;
  estado.textContent="Consultando versiones web…";
  const versiones=await consultaVersionesAndroid();
  const sistemas=new Set(negocios.flatMap(n=>n.productos));
  const disponibles=Object.keys(P).filter(k=>sistemas.has(k)&&versionDelSistema(versiones,k))
    .map(k=>P[k].name.replace("Nuvoor ","")+" "+fechaVersion(versionDelSistema(versiones,k)));
  estado.textContent=disponibles.length
    ?"Versión web disponible · "+disponibles.join(" · ")
    :"No se pudo consultar la versión web. Puedes abrir tu negocio.";
}
/* Las altas las abre o cierra Lab (altas_abiertas() en la base). Si la base
   todavía no tiene esa función, se quedan cerradas como antes. */
let ALTAS_ABIERTAS=false;
/* Con las altas cerradas, un código de invitación vigente (los de Lab › Códigos)
   abre el formulario de cuenta nueva sólo para quien lo trae. El código se
   canjea en cuanto hay sesión: así entra con su plan sin pagar. */
let invitacion=null;const LS_INVITA="nuvoor_invitacion_pendiente";
/* 15 dic 2026 · Alta segura (SQL 63). Crear cuenta exige el aviso de privacidad
   vigente y, antes de abrir un sistema, los datos mínimos del negocio. Esto sólo
   guía a la persona: la base vuelve a revisar todo y no guarda nada sin registro. */
const AVISO={version:"2026-12-15",url:"./aviso-de-privacidad.html"};
const ESTADOS_MX=["Aguascalientes","Baja California","Baja California Sur","Campeche","Chiapas","Chihuahua","Ciudad de México","Coahuila","Colima","Durango","Estado de México","Guanajuato","Guerrero","Hidalgo","Jalisco","Michoacán","Morelos","Nayarit","Nuevo León","Oaxaca","Puebla","Querétaro","Quintana Roo","San Luis Potosí","Sinaloa","Sonora","Tabasco","Tamaulipas","Tlaxcala","Veracruz","Yucatán","Zacatecas"];
let completarDestino=null,completarPideAviso=false;
const nombrePlan=p=>p==="pro"||p==="multiempresa"?"Pro":"Maker";
const textoAlta=()=>invitacion?"Crear cuenta · "+invitacion.dias+" días gratis":"Crear cuenta";
let sb=null,sesion=null,negocios=[],cuenta=null,productos=[],modo="entrar",requested=[],negociosDisponible=false,skipAutoOpenOnce=false,accessMode="login",accessTransition=0,firstAccessReveal=true,launchTimer=null;
function esc(s){return String(s||"").replace(/[&<>\"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));}
function lista(xs){return [...new Set((Array.isArray(xs)?xs:[]).filter(x=>validos.includes(x)))];}
/* 1 dic 2026 · A quien acaba de crear su cuenta no se le dice «Hola de nuevo». */
function recienCreada(){try{const c=sessionStorage.getItem("nuvoor_recien_creada");return !!c&&c===String(sesion&&sesion.user&&sesion.user.email||"").toLowerCase();}catch(_){return false;}}
function panelCopy(screen){const title=$("#panelTitle"),sub=$("#panelSubtitle");if(!title||!sub)return;if(screen==="signup"){title.textContent="Bienvenido a Nuvoor";sub.textContent=invitacion?invitacion.dias+" días gratis con tu código, sin tarjeta.":"15 días gratis, sin tarjeta.";}else if(screen==="business"&&(($("#completePanel")&&!$("#completePanel").hidden)||($("#googlePanel")&&!$("#googlePanel").hidden))){title.textContent="Un paso más";sub.textContent="Cuéntanos de tu negocio y abrimos tu prueba.";}else if(screen==="business"){title.textContent=recienCreada()?"Tu cuenta está lista":"Hola de nuevo";sub.textContent=sesion&&sesion.user&&sesion.user.email||"Elige con qué negocio quieres trabajar.";}else{title.textContent="¡Qué gusto verte!";sub.textContent="Entra y sigue vendiendo.";}}
function cambiaVista(screen,inicial=false){
  const card=$("#accessCard");if(!card)return;const serial=++accessTransition,reduced=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches,entrada=inicial||firstAccessReveal;firstAccessReveal=false;accessMode=screen;
  card.dataset.formReady="false";card.classList.add("is-entering");
  const destino=()=>{if(serial!==accessTransition)return;panelCopy(screen);card.dataset.screen=screen;card.dataset.phase="travel";setTimeout(()=>{if(serial!==accessTransition)return;card.dataset.formReady="true";card.dataset.phase="steady";card.classList.remove("is-entering");},reduced?0:entrada?650:150);};
  if(entrada){card.dataset.screen="cover";card.dataset.phase="initial";setTimeout(destino,reduced?0:Math.max(350,1500-(window.performance?performance.now():0)));} /* 19 dic 2026 · la pantalla de arranque con el logo se ve al menos 1.5 s desde que abre la página */
  else{card.dataset.phase="cover";card.dataset.screen="cover";setTimeout(destino,reduced?0:450);}
}
function show(id){
  ["#authPanel","#accountPanel","#completePanel","#googlePanel","#loadingPanel"].forEach(s=>{const el=$(s);if(el)el.hidden=s!==id;});
  if(id==="#loadingPanel")window.NuvoorCargaAcceso?.inicia();
  else window.NuvoorCargaAcceso?.termina();
  if(id==="#authPanel")cambiaVista(accessMode,firstAccessReveal);
  else if(id==="#accountPanel"||id==="#completePanel"||id==="#googlePanel")cambiaVista("business",firstAccessReveal);
}
function fallaInicio(texto){
  if(window.NuvoorCargaAcceso){
    show("#loadingPanel");
    window.NuvoorCargaAcceso.fallo(texto);
  }else{
    show("#authPanel");
    message(texto,"error");
  }
}
async function consultaConLimite(consulta,ms){
  let timer;
  try{
    return await Promise.race([consulta,new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(new Error("La consulta de acceso tardó demasiado.")),ms);
    })]);
  }finally{clearTimeout(timer);}
}
function message(t,k=""){const n=$("#msg");n.textContent=t;n.className="msg"+(k?" "+k:"");}
function detalleError(e){const code=String(e&&e.code||"").trim(),msg=String(e&&e.message||"").trim().replace(/[\r\n\t]+/g," ").slice(0,240);return [code,msg].filter(Boolean).join(" · ")||"La base no devolvió más detalles.";}
function limpiaSesionLocal(){try{const project=new URL(CONFIG.SUPABASE_URL).hostname.split(".")[0];localStorage.removeItem("sb-"+project+"-auth-token");}catch(_){}}
function setMode(k){const quiereAlta=k==="alta",alta=quiereAlta&&(ALTAS_ABIERTAS||!!invitacion),altaCerrada=quiereAlta&&!alta;modo=alta?"alta":"entrar";accessMode=quiereAlta?"signup":"login";$$('[data-mode]').forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.mode===k)));$("#signupFields").hidden=!alta;$("#personName").required=alta;$("#businessName").required=alta;$("#password").autocomplete=alta?"new-password":"current-password";$("#authTitle").textContent=quiereAlta?"Crea una cuenta":"Entra a Nuvoor";$("#authSub").textContent=quiereAlta?"Elige tu sistema y abre tu espacio de trabajo.":"Accede a los productos de tu cuenta.";$("#submit").textContent=alta?textoAlta():"Iniciar sesión";const ia=$("#inviteActive");if(ia){ia.hidden=!(alta&&invitacion);if(invitacion)ia.textContent="Código "+invitacion.codigo+": plan "+nombrePlan(invitacion.plan)+" gratis por "+invitacion.dias+" días. Sin tarjeta. No incluye facturas: se activan al pagar la suscripción.";}$("#authForm").hidden=altaCerrada;$("#closedSignup").hidden=!altaCerrada;$("#authSwitch").hidden=altaCerrada;const switchButton=$("#authSwitch [data-mode]");if(switchButton){switchButton.dataset.mode=alta?"entrar":"alta";switchButton.innerHTML=alta?'Iniciar sesión <span aria-hidden="true">→</span>':'Crea una cuenta <span aria-hidden="true">→</span>';$("#authSwitch").querySelector("span").textContent=alta?"¿Ya tienes cuenta?":"¿Primera vez aquí?";}message("");if(alta)seleccionInicial();if(!$("#authPanel").hidden&&$("#accessCard").dataset.formReady==="true")cambiaVista(accessMode,false);}
function seleccionInicial(){const pick=params.get("producto"),defaults=pick&&P[pick]?[pick]:["taller"];$$('input[name="producto"]').forEach(x=>x.checked=defaults.includes(x.value));actualizaSeleccion();}
function actualizaSeleccion(){requested=$$('input[name="producto"]:checked').map(x=>x.value).slice(0,1);}
function productosDe(row,detail){return lista(row&&row.productos).length?lista(row.productos):lista([row&&row.producto,detail&&detail.producto]).length?lista([row&&row.producto,detail&&detail.producto]):lista(detail&&detail.productos);}
async function leerEmpresas(){
  const errores=[];let rows=[];
  try{const r=await sb.from("mis_empresas").select("*");if(r.error)errores.push(r.error);else rows=r.data||[];}catch(e){errores.push(e);}
  // Los perfiles de Restaurant tienen permisos propios; nunca se convierten
  // en miembros administradores para aparecer en el selector de negocios.
  try{let r=await sb.rpc("nuvoor_personal_mis_negocios");if(/PGRST202|42883/.test(r.error?.code||""))r=await sb.rpc("rest_personal_mis_negocios");if(!r.error&&Array.isArray(r.data))for(const p of r.data){const old=rows.find(n=>n.id===p.cuenta);if(old&&(old.rol==="admin"||(p.producto||"restaurant")!=="restaurant"))continue;if(old)rows=rows.filter(n=>n.id!==p.cuenta);rows.push({id:p.cuenta,nombre:p.negocio,producto:p.producto||"restaurant",productos:[p.producto||"restaurant"],rol:p.rol,plan:p.plan,estado:p.estado,vence:p.vence,personal:true,activa:rows.length===0});}}catch(_){}
  try{const r=await sb.rpc("nuvoor_negocios_disponible");negociosDisponible=!r.error&&r.data===true;}catch(_){negociosDisponible=false;}
  let perfil=null;
  try{const r=await sb.from("perfiles").select("cuenta_id,cuenta_activa").eq("id",sesion.user.id).maybeSingle();if(r.error)errores.push(r.error);else perfil=r.data||null;}catch(e){errores.push(e);}
  if(!rows.length){
    let id=null;try{const r=await sb.rpc("mi_cuenta");if(r.error)errores.push(r.error);else id=Array.isArray(r.data)?r.data[0]:r.data;}catch(e){errores.push(e);}
    id=id||perfil&& (perfil.cuenta_activa||perfil.cuenta_id);
    if(id)rows=[{id,activa:true}];
    if(!rows.length){try{const r=await sb.from("membresias").select("cuenta_id,rol").eq("usuario_id",sesion.user.id);if(r.error)errores.push(r.error);else rows=(r.data||[]).map(x=>({id:x.cuenta_id,rol:x.rol,activa:x.cuenta_id===(perfil&&perfil.cuenta_activa)}));}catch(e){errores.push(e);}}
  }
  const salida=[];
  for(const row of rows){
    if(!row||!row.id)continue;
    let detail=null;
    if(!row.personal)try{const r=await sb.from("cuentas").select("*").eq("id",row.id).maybeSingle();if(!r.error)detail=r.data||null;else errores.push(r.error);}catch(e){errores.push(e);}
    if(!row.personal&&!detail&&!row.producto&&!lista(row.productos).length)continue;
    const productList=productosDe(row,detail);
    salida.push(Object.assign({},detail||{},row,{id:row.id,nombre:(detail&&detail.nombre)||row.nombre||"Mi negocio",producto:(detail&&detail.producto)||row.producto||productList[0]||"",productos:productList,activa:!!row.activa,rol:row.rol||""}));
  }
  negocios=salida;
  if(!negocios.length){const cause=errores.find(Boolean),e=new Error("No pudimos abrir la cuenta de este negocio.");e.code=cause&&cause.code||"CUENTA_NO_ENCONTRADA";e.detail=detalleError(cause);throw e;}
  return negocios;
}
function urlProducto(k,id,sello){
  const url=new URL(P[k].href,location.href);
  if(k!=="taller"&&id)url.searchParams.set("cuenta",id);
  if(android)url.searchParams.set("app","android");
  if(sello)url.searchParams.set("v",sello);
  return url.href;
}
function animarApertura(k,n){
  const apertura=++aperturaEnCurso,consulta=consultaVersionesAndroid().then(v=>versionDelSistema(v,k));
  const entrar=async()=>{
    const sello=await consulta;
    if(apertura===aperturaEnCurso)location.replace(urlProducto(k,n.id,sello));
  };
  clearTimeout(launchTimer);
  const overlay=$("#launchOverlay");
  if(!overlay){entrar();return;}
  $("#launchTitle").textContent="Abriendo "+P[k].name;
  $("#launchBusiness").textContent=n.nombre||"Mi negocio";
  const version=$("#launchVersion");
  if(android&&version){
    version.hidden=false;
    version.textContent="Consultando versión web…";
    consulta.then(sello=>{
      if(apertura===aperturaEnCurso)version.textContent=sello
        ?"Versión web disponible · "+fechaVersion(sello)
        :"Versión web sin confirmar";
    });
  }
  overlay.hidden=false;
  overlay.setAttribute("aria-hidden","false");
  overlay.classList.remove("active");
  requestAnimationFrame(()=>overlay.classList.add("active"));
  const reduced=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  launchTimer=setTimeout(entrar,reduced?400:2500);
}
async function abreNegocio(k,n){
  if(!P[k]||!n)return;
  if(n.alta_completa===false&&!n.personal){muestraCompletar(k,n);return;}
  if(n.personal&&k!=="restaurant"){location.assign("restaurante/jornada.html?cuenta="+encodeURIComponent(n.id));return;}
  if(k==="taller"&&!n.activa){
    const {error}=await sb.rpc("cambiar_empresa",{destino:n.id});
    if(error){const note=$("#businessNotice");note.hidden=false;note.textContent="No se pudo abrir Nuvoor Imprenta: "+detalleError(error)+". Revisa que sql/19-negocios-por-correo.sql esté aplicado.";return;}
  }
  animarApertura(k,n);
}
function vigencia(n){return n&&n.plan&&n.plan!=="ninguno"&&n.estado==="activa"&&(n.vence===null||new Date(n.vence)>new Date());}
function badgeProductos(n){return n.productos.length?n.productos.map(k=>P[k].name.replace("Nuvoor ","")).join(" · "):"Sistema por identificar";}
function renderNegocio(n,productoSolicitado){
  const products=productoSolicitado&&n.productos.includes(productoSolicitado)?[productoSolicitado]:n.productos,supported=products.length>0;
  const buttons=supported?products.map(k=>'<button class="businessOpen" type="button" data-open-product="'+k+'" data-business="'+esc(n.id)+'">Abrir '+esc(P[k].name.replace("Nuvoor ",""))+' →</button>').join(""):'<small class="businessMissing">Nuvoor no pudo identificar este negocio. Pide apoyo para revisar su acceso.</small>';
  const rolVisible=n.rol==="dueno"?"dueño":n.rol||"miembro";
  return '<article class="businessCard"><div class="businessHead"><span class="businessIcon" aria-hidden="true">'+(supported?products.map(k=>P[k].icon).join(" "):"•")+'</span><div><strong>'+esc(n.nombre)+'</strong><small>'+esc(badgeProductos(n))+' · '+esc(rolVisible)+'</small></div></div><div class="businessActions">'+buttons+(supported&&!n.personal?'<button class="businessLicense" type="button" data-license-business="'+esc(n.id)+'">Ver licencias</button>':"")+'</div></article>';
}
let pagoPollStarted=false, pagoSeleccionado=null;
function pintaCuenta(){
  const preventDirect=skipAutoOpenOnce||(android&&params.get("version")==="1");skipAutoOpenOnce=false;
  show("#accountPanel");$("#accountTitle").textContent=negocios.length>1?"Tus negocios":(negocios[0].nombre||"Tu cuenta Nuvoor");$("#accountEmail").textContent=sesion.user.email||"";
  const requestedProduct=params.get("producto"),targetId=params.get("cuenta");
  if(params.has("completar")){const n=negocios.find(x=>x.id===targetId)||negocios.find(x=>x.alta_completa===false&&!x.personal);if(n&&n.alta_completa===false&&!n.personal){muestraCompletar(n.productos.includes(requestedProduct)?requestedProduct:n.productos[0],n);return;}}
  const matching=negocios.flatMap(n=>n.productos.filter(k=>(!requestedProduct||k===requestedProduct)&&(!targetId||n.id===targetId)).map(k=>({n,k})));
  if(!preventDirect&&requestedProduct&&P[requestedProduct]&&matching.length===1&&matching[0].n.plan!=="ninguno"&&!params.has("gestion")&&!params.has("planes")&&!params.has("pago")){abreNegocio(matching[0].k,matching[0].n);return;}
  const singleLegacy=negocios.length===1&&negocios[0].productos.length===1;
  if(!preventDirect&&singleLegacy&&negocios[0].plan!=="ninguno"&&!requestedProduct&&!params.has("gestion")&&!params.has("planes")&&!params.has("pago")){abreNegocio(negocios[0].productos[0],negocios[0]);return;}
  muestraVersionesAndroid();
  const active=(targetId&&negocios.find(n=>n.id===targetId))||negocios.find(n=>n.activa)||negocios[0],days=Math.max(0,Math.ceil((new Date(active.vence)-new Date())/86400000));
  const prueba=active.plan==="prueba"||active.es_prueba;
  $("#accountStatus").innerHTML=vigencia(active)?'<strong>'+(prueba?"Prueba gratis activa":"Licencia activa")+'</strong>'+(prueba&&active.vence?"Te quedan "+days+" día(s), sin tarjeta.":"El negocio seleccionado conserva su licencia."):'<strong>Activa una licencia para seguir</strong>Tu información se conserva.';
  $("#redeemPanel").hidden=!active.activa||active.personal||active.rol!=="admin"||!["ninguno","prueba"].includes(active.plan);
  const pane=$("#productOptions"),businessesView=requestedProduct&&P[requestedProduct]?negocios.filter(n=>(!targetId||n.id===targetId)&&(!n.productos.length||n.productos.includes(requestedProduct))):negocios;
  pane.innerHTML='<p class="sub">'+(requestedProduct&&P[requestedProduct]?"Elige un negocio de "+P[requestedProduct].name+".":negocios.length>1?"Elige con qué negocio quieres trabajar.":negocios[0].productos.length>1?"Esta cuenta antigua conserva varios POS. Elige uno para continuar.":"Abre el sistema de tu negocio.")+'</p><div class="businessGrid">'+businessesView.map(n=>renderNegocio(n,requestedProduct&&P[requestedProduct]?requestedProduct:"")).join("")+'</div><p id="businessNotice" class="notice" hidden></p><div class="addBusinessRow"><button class="plain addBusinessButton" id="showAddBusiness" type="button">＋ Agregar un negocio</button></div>';
  $("#addBusinessPanel").hidden=true;
  $("#showAddBusiness").hidden=negocios.every(n=>n.personal);
  pane.querySelectorAll("[data-open-product]").forEach(b=>b.addEventListener("click",()=>{const n=negocios.find(x=>x.id===b.dataset.business);abreNegocio(b.dataset.openProduct,n);}));
  pane.querySelectorAll("[data-license-business]").forEach(b=>b.addEventListener("click",()=>{cuenta=negocios.find(x=>x.id===b.dataset.licenseBusiness);productos=cuenta?cuenta.productos:[];pintaLicencias();$("#licensePanel").scrollIntoView({behavior:"smooth",block:"start"});}));
  $("#showAddBusiness").addEventListener("click",()=>{$("#addBusinessPanel").hidden=!$("#addBusinessPanel").hidden;});
  if(requestedProduct&&P[requestedProduct]&&!matching.length){const note=$("#businessNotice");note.hidden=false;note.textContent="No tienes un negocio de "+P[requestedProduct].name+" todavía. Agrégalo aquí; cada sistema tendrá su propia cuenta.";}
  if(!negociosDisponible){const note=$("#businessNotice");note.hidden=false;note.textContent="Para crear nuevos negocios y abrir Restaurant o Store separados, falta ejecutar sql/19-negocios-por-correo.sql desde el Lab → Base de datos.";}
  if(params.get("pago")==="ok"){
    $("#accountStatus").innerHTML='<strong>Pago recibido</strong>Estamos esperando la confirmación de Stripe. Tu negocio sigue seleccionado.';
    if(!pagoPollStarted){pagoPollStarted=true;setTimeout(confirmarPagoAcceso,0);}
  }else if(params.get("pago")==="timbres"){
    $("#accountStatus").innerHTML='<strong>Pago de timbres recibido</strong>Los timbres se suman en cuanto Stripe confirma el pago, normalmente en unos segundos.';
  }else if(params.get("pago")==="cancelado"){
    $("#accountStatus").innerHTML='<strong>Pago no completado</strong>No se hizo ningún cambio en tu licencia. Puedes intentarlo de nuevo cuando quieras.';
  }
  if(params.has("planes")||params.has("gestion")||params.has("pago")){
    cuenta=(targetId&&negocios.find(n=>n.id===targetId))||(matching[0]&&matching[0].n)||active;
    productos=cuenta.productos||[];pintaLicencias();
  }
}
function puedeContratar(){return !!cuenta&&["admin","dueno","owner"].includes(String(cuenta.rol||"").toLowerCase());}
/* Planes 2026: los mismos dos en Imprenta, Restaurant y Store. Las claves
   viejas (basico, multiempresa) se leen como Maker y Pro. */
const PLANES_ACCESO=[
  {id:"maker",name:"Maker",monthly:199,annual:1990,promo:99,description:"1 sucursal · hasta 5 usuarios · 30 timbres CFDI al mes · todos los módulos"},
  {id:"pro",name:"Pro",monthly:499,annual:4990,promo:199,description:"1 sucursal · usuarios sin límite · 200 timbres CFDI al mes · sin anuncios externos"}
];
const planNuevo=p=>p==="basico"?"maker":p==="multiempresa"?"pro":p;
function etiquetaPlan(plan,producto){const k=planNuevo(plan);return (producto==="taller"?"imprenta":producto==="restaurant"?"restaurant":"store")+"_"+k+"_v2";}
function formatoPrecio(n){return "$"+Number(n||0).toLocaleString("es-MX");}
/* Complemento Multisucursal: por sucursal, más IVA; el cobro lo pone crear-pago. */
const SUCURSAL_ACCESO={maker:{mensual:149,anual:1490},pro:{mensual:298,anual:2980}};
function sucursalesAcceso(){
  let sel=$("#licenseSucursales");const ciclo=$("#licenseCycle");
  if(!sel&&ciclo){
    const lab=document.createElement("label");lab.className="licenseCycleLabel";lab.htmlFor="licenseSucursales";lab.textContent="Sucursales adicionales (Multisucursal)";
    sel=document.createElement("select");sel.id="licenseSucursales";
    sel.innerHTML=[0,1,2,3,4].map(n=>'<option value="'+n+'">'+(n?n+" más":"Ninguna")+'</option>').join("");
    ciclo.after(lab);lab.after(sel);sel.onchange=()=>pintaLicencias();
  }
  const n=Number(sel&&sel.value||0);return Number.isInteger(n)&&n>=0&&n<=4?n:0;
}
function textoSucursalesAcceso(id,ciclo,n){
  if(!n||!SUCURSAL_ACCESO[id])return "";const t=SUCURSAL_ACCESO[id][ciclo==="anual"?"anual":"mensual"]*n;
  return "Más "+n+(n===1?" sucursal":" sucursales")+": "+formatoPrecio(t)+" + IVA ("+conIva(t)+") al "+(ciclo==="anual"?"año":"mes")+".";
}
/* Planes 2026: precios MÁS IVA (16 %); conIva es el total que se cobra. */
function conIva(n){return "$"+(Math.round(Number(n||0)*116)/100).toLocaleString("es-MX",{minimumFractionDigits:2,maximumFractionDigits:2});}
function pintaLicencias(){
  if(cuenta?.personal){$("#licensePanel").hidden=true;return;}
  if(!cuenta){$("#licensePanel").hidden=true;return;}
  $("#licensePanel").hidden=false;
  const host=$("#licenseProducts"),notice=$("#paymentNotice"),cards=$("#licenseCards");
  if(productos.length>1){host.innerHTML='<span class="help">Cuenta anterior · '+esc(badgeProductos(cuenta))+'</span>';cards.innerHTML="";notice.hidden=false;notice.textContent="Esta cuenta antigua conserva varios POS. Para cambiar sus licencias, primero organiza cada sistema en su propia cuenta.";return;}
  const producto=productos[0]||cuenta.producto||"taller",esImprenta=producto==="taller",ciclo=$("#licenseCycle").value||"mensual";
  host.innerHTML='<span class="help">'+esc(P[producto].name)+' · '+esc(cuenta.nombre||"este negocio")+'</span>'+(cuenta.stripe_cliente&&puedeContratar()?'<button class="btn secondaryBtn" id="stripeManage" type="button">Administrar mi suscripción</button>':"");
  const planes=PLANES_ACCESO,actual=vigencia(cuenta)&&!cuenta.es_prueba?planNuevo(cuenta.plan):"";
  $("#licenseIntro").textContent="Los dos planes traen todos los módulos de "+P[producto].name+". Con Multisucursal sumas hasta 4 sucursales a cualquiera de los dos: $149 + IVA al mes por sucursal en Maker y $298 + IVA en Pro.";
  const admin=puedeContratar(),nSuc=sucursalesAcceso();
  cards.innerHTML=planes.map(x=>'<article class="licCard"><b>'+x.name+'</b>'+(nSuc?'<small><b>'+textoSucursalesAcceso(x.id,ciclo,nSuc)+'</b></small>':'')+'<strong>'+formatoPrecio(ciclo==="anual"?x.annual:x.monthly)+' <small>+ IVA / '+(ciclo==="anual"?"año":"mes")+' · '+conIva(ciclo==="anual"?x.annual:x.monthly)+' en total</small></strong><small>'+x.description+'</small><small>'+(ciclo==="mensual"?"Primera contratación con tarjeta: $"+x.promo+" + IVA ("+conIva(x.promo)+") al mes los primeros 3 meses; después $"+x.monthly+" + IVA ("+conIva(x.monthly)+"). OXXO no lleva promoción.":"Equivale a 10 meses. El pago anual no lleva promoción.")+'</small><button type="button" '+(admin&&actual!==x.id?'data-plan="'+x.id+'"':'disabled')+'>'+(actual===x.id?"Es tu plan actual":admin?"Contratar":"Pídele al dueño del negocio que contrate")+'</button></article>').join("");
  cards.querySelectorAll("[data-plan]").forEach(b=>b.addEventListener("click",()=>abrePagoAcceso(b.dataset.plan,producto,ciclo)));
  $("#licenseCycle").onchange=()=>pintaLicencias();
  const manage=$("#stripeManage");if(manage)manage.onclick=()=>administraStripeAcceso();
  if(cuenta.mp_preapproval_id){notice.hidden=false;notice.textContent="Hay una suscripción anterior de Mercado Pago. Antes de contratar otra, cancélala desde esa cuenta para evitar un doble cobro.";}
  else if(!admin){notice.hidden=false;notice.textContent="Pídele al dueño del negocio que contrate o administre el plan.";}
  else notice.hidden=true;
}
function abrePagoAcceso(plan,producto,ciclo){
  if(!puedeContratar()){const n=$("#paymentNotice");n.hidden=false;n.textContent="Pídele al dueño del negocio que contrate.";return;}
  const data={plan,producto,ciclo,cuenta:cuenta.id,sucursales:sucursalesAcceso()};pagoSeleccionado=data;
  const x=PLANES_ACCESO.find(p=>p.id===planNuevo(plan))||PLANES_ACCESO[0],mensual=ciclo==="mensual";
  $("#paymentTitle").textContent="Contratar "+P[producto].name+" · "+x.name;
  $("#paymentPrice").textContent=mensual?"$"+x.promo+" + IVA ("+conIva(x.promo)+") al mes los primeros 3 meses con tarjeta si es tu primera contratación; después "+formatoPrecio(x.monthly)+" + IVA ("+conIva(x.monthly)+") al mes.":formatoPrecio(x.annual)+" + IVA MXN / año ("+conIva(x.annual)+" en total).";
  if(data.sucursales)$("#paymentPrice").textContent+=" "+textoSucursalesAcceso(x.id,ciclo,data.sucursales);
  $("#paymentChoices").hidden=false;$("#paymentTransfer").hidden=true;$("#paymentModalNote").hidden=true;$("#paymentModalNote").textContent="";
  $("#paymentCodeOpen").hidden=false;$("#paymentCodeBox").hidden=true;$("#paymentCodeInput").value="";$("#paymentCodeResult").hidden=true;
  $("#paymentModal").hidden=false;$("#paymentModal").setAttribute("aria-hidden","false");
}
async function iniciarPagoAcceso(forma){
  if(!pagoSeleccionado||!cuenta||!puedeContratar())return;
  const note=$("#paymentModalNote"),buttons=$$("#paymentChoices button");buttons.forEach(b=>b.disabled=true);note.hidden=false;note.textContent="Preparando el pago…";
  if(forma==="oxxo"){
    const mensual=(PLANES_ACCESO.find(p=>p.id===planNuevo(pagoSeleccionado.plan))||PLANES_ACCESO[0]).monthly;
    $("#paymentPrice").textContent=conIva(mensual)+" MXN / mes con OXXO, IVA incluido. La promoción es sólo para tarjeta.";
  }else if(forma==="transferencia"){
    const anual=(PLANES_ACCESO.find(p=>p.id===planNuevo(pagoSeleccionado.plan))||PLANES_ACCESO[0]).annual;
    $("#paymentPrice").textContent=conIva(anual)+" MXN / año por transferencia, IVA incluido.";
  }
  try{
    const {data}=await sb.auth.getSession();if(!data.session)throw new Error("Tu sesión terminó. Vuelve a entrar.");
    const body={sucursales:pagoSeleccionado.sucursales||0,plan:pagoSeleccionado.plan,ciclo:forma==="transferencia"?"anual":forma==="oxxo"?"mensual":pagoSeleccionado.ciclo,forma,producto:pagoSeleccionado.producto,cuenta_id:pagoSeleccionado.cuenta,codigo:pagoSeleccionado.codigo||undefined,app:params.get("app")||""};
    const url=String(CONFIG.SUPABASE_URL).replace(/\/+$/,""),r=await fetch(url+"/functions/v1/crear-pago",{method:"POST",headers:{"Content-Type":"application/json","apikey":CONFIG.SUPABASE_ANON_KEY,"Authorization":"Bearer "+data.session.access_token},body:JSON.stringify(body)});
    const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||"No se pudo preparar el pago.");
    if(forma==="transferencia"){
      $("#paymentChoices").hidden=true;$("#paymentModalNote").textContent=d.aviso||"Haz la transferencia para activar el año de servicio.";
      $("#paymentBank").textContent=d.banco||"Los datos bancarios aparecerán aquí cuando estén configurados.";$("#paymentReference").textContent=d.referencia||"—";$("#paymentAmount").textContent="$"+Number(d.monto||0).toLocaleString("es-MX",{minimumFractionDigits:2,maximumFractionDigits:2})+" MXN, IVA incluido";$("#paymentTransfer").hidden=false;return;
    }
    if(!d.url)throw new Error("Stripe no devolvió el enlace de pago.");location.assign(d.url);
  }catch(e){note.textContent=e.message||"No se pudo iniciar el pago.";}
  finally{buttons.forEach(b=>b.disabled=false);}
}
/* El código lo revisa crear-pago en la base; aquí sólo se muestra su respuesta. El cobro real lo vuelve a revisar el servidor. */
const pesosCodigo=n=>"$"+Number(n||0).toLocaleString("es-MX",{minimumFractionDigits:Number(n)%1?2:0,maximumFractionDigits:2});
const escCodigo=t=>String(t==null?"":t).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
async function revisaCodigoAcceso(){
  if(!pagoSeleccionado||!cuenta)return;
  const txt=$("#paymentCodeInput"),res=$("#paymentCodeResult"),b=$("#paymentCodeApply");
  const codigo=String(txt.value||"").trim().toUpperCase();pagoSeleccionado.codigo="";
  if(!codigo){txt.focus();return;}
  b.disabled=true;b.textContent="Revisando…";res.hidden=true;
  try{
    const {data}=await sb.auth.getSession();if(!data.session)throw new Error("Tu sesión terminó. Vuelve a entrar.");
    const url=String(CONFIG.SUPABASE_URL).replace(/\/+$/,""),r=await fetch(url+"/functions/v1/crear-pago",{method:"POST",headers:{"Content-Type":"application/json","apikey":CONFIG.SUPABASE_ANON_KEY,"Authorization":"Bearer "+data.session.access_token},body:JSON.stringify({plan:pagoSeleccionado.plan,ciclo:pagoSeleccionado.ciclo,forma:"tarjeta",producto:pagoSeleccionado.producto,cuenta_id:pagoSeleccionado.cuenta,codigo,revisar_codigo:true})});
    const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||"No se pudo revisar el código.");
    res.hidden=false;
    if(!d.ok){res.className="paymentCodeResult bad";res.textContent=d.motivo||"Ese código no aplica.";return;}
    pagoSeleccionado.codigo=d.codigo;res.className="paymentCodeResult ok";
    const cuando=d.duracion==="meses"?" durante "+d.meses+" "+(d.ciclo==="anual"?"cobros":"meses"):d.duracion==="siempre"?" en cada cobro":" en el primer cobro";
    res.innerHTML="<b>"+escCodigo(d.codigo)+"</b> aplicado: pagas <b>"+pesosCodigo(d.total)+"</b> en lugar de <s>"+pesosCodigo(d.original)+"</s>"+cuando+". Stripe te muestra el descuento antes de pagar.";
  }catch(e){res.hidden=false;res.className="paymentCodeResult bad";res.textContent=e.message||"No se pudo revisar el código.";}
  finally{b.disabled=false;b.textContent="Aplicar";}
}
async function administraStripeAcceso(){
  try{const {data}=await sb.auth.getSession();if(!data.session)throw new Error("Tu sesión terminó. Vuelve a entrar.");
    const r=await fetch(String(CONFIG.SUPABASE_URL).replace(/\/+$/ ,"")+"/functions/v1/portal-suscripcion",{method:"POST",headers:{"Content-Type":"application/json","apikey":CONFIG.SUPABASE_ANON_KEY,"Authorization":"Bearer "+data.session.access_token},body:JSON.stringify({cuenta_id:cuenta.id,app:params.get("app")||""})});
    const d=await r.json().catch(()=>({}));if(!r.ok||!d.url)throw new Error(d.error||"No se pudo abrir la administración.");location.assign(d.url);
  }catch(e){const n=$("#paymentNotice");n.hidden=false;n.textContent=e.message||"No se pudo abrir la administración.";}
}
async function confirmarPagoAcceso(){
  const id=params.get("cuenta");
  for(let i=0;i<10;i++){
    await new Promise(r=>setTimeout(r,3000));
    try{await leerEmpresas();}catch(_){continue;}
    const actualizado=(id&&negocios.find(n=>n.id===id))||negocios.find(n=>n.activa)||negocios[0];if(!actualizado)continue;
    cuenta=actualizado;productos=actualizado.productos||[];
    const sesionPago=params.get("sesion");
    let confirmado=false;
    if(sesionPago){try{const r=await sb.rpc("stripe_confirmado",{p_cuenta:actualizado.id,p_sesion:sesionPago});confirmado=!r.error&&r.data===true;}catch(_){}}
    if(confirmado&&vigencia(actualizado)&&!['prueba','ninguno',''].includes(actualizado.plan||'')){
      $("#accountStatus").innerHTML='<strong>¡Listo! Tu plan quedó activo.</strong>El negocio ya puede seguir trabajando.';pintaLicencias();return;
    }
  }
  $("#accountStatus").innerHTML='<strong>Tu pago se está confirmando.</strong>En unos minutos se activa. No vuelvas a pagar mientras llega el aviso.';
}
function conectaPagoAcceso(){
  $("#paymentClose").addEventListener("click",()=>{$("#paymentModal").hidden=true;$("#paymentModal").setAttribute("aria-hidden","true");});
  $("#paymentModal").addEventListener("click",e=>{if(e.target===$("#paymentModal"))$("#paymentClose").click();});
  $("#paymentChoices").addEventListener("click",e=>{const b=e.target.closest("[data-paymethod]");if(b)iniciarPagoAcceso(b.dataset.paymethod);});
  $("#paymentCodeOpen").addEventListener("click",()=>{$("#paymentCodeBox").hidden=false;$("#paymentCodeOpen").hidden=true;$("#paymentCodeInput").focus();});
  $("#paymentCodeInput").addEventListener("input",()=>{if(pagoSeleccionado)pagoSeleccionado.codigo="";$("#paymentCodeResult").hidden=true;});
  $("#paymentCodeInput").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();revisaCodigoAcceso();}});
  $("#paymentCodeApply").addEventListener("click",revisaCodigoAcceso);
  $("#copyPaymentReference").addEventListener("click",async()=>{const ref=$("#paymentReference").textContent;try{await navigator.clipboard.writeText(ref);}catch(_){const t=document.createElement("textarea");t.value=ref;document.body.appendChild(t);t.select();document.execCommand("copy");t.remove();}$("#copyPaymentReference").textContent="Referencia copiada";});
}
conectaPagoAcceso();
async function agregaNegocio(e){e.preventDefault();const nombre=$("#newBusinessName").value.trim(),producto=$("#newBusinessProduct").value,b=$("#createBusiness");if(!nombre){$("#newBusinessMessage").textContent="Escribe el nombre del negocio.";return;}if(!negociosDisponible){$("#newBusinessMessage").textContent="Falta ejecutar sql/19-negocios-por-correo.sql desde el Lab → Base de datos.";return;}b.disabled=true;b.textContent="Creando…";$("#newBusinessMessage").textContent="";try{const r=await sb.rpc("crear_negocio",{nombre,producto});if(r.error)throw r.error;$("#newBusinessName").value="";await leerEmpresas();skipAutoOpenOnce=true;pintaCuenta();$("#addBusinessPanel").hidden=true;}catch(err){$("#newBusinessMessage").textContent=detalleError(err);}finally{b.disabled=false;b.textContent="Crear negocio";}}
async function revisaInvitacion(txt){
  const codigo=String(txt||"").trim().toUpperCase(),n=$("#inviteMsg");
  const di=(t,k="")=>{if(n){n.textContent=t;n.className="msg"+(k?" "+k:"");}};
  if(codigo.length<4){di("Escribe el código que te dieron.","error");return null;}
  di("Revisando…");
  try{const {data,error}=await sb.rpc("revisa_codigo",{p_codigo:codigo});if(error)throw error;
    if(data&&data.ok){invitacion={codigo,plan:data.plan,dias:data.dias};di("");return invitacion;}
    invitacion=null;di((data&&data.motivo)||"Ese código no sirve.","error");return null;
  }catch(e){di("No pude revisar el código. Revisa tu conexión e intenta otra vez.","error");return null;}
}
async function usaInvitacion(){const b=$("#inviteCheck");if(b)b.disabled=true;const ok=await revisaInvitacion($("#inviteCode").value);if(b)b.disabled=false;if(ok){setMode("alta");const p=$("#personName");if(p)p.focus();}}
const correoSesion=()=>String(sesion?.user?.email||"").trim().toLowerCase();
function leeInvitacionPendiente(){
  try{
    const saved=localStorage.getItem(LS_INVITA);
    if(!saved)return null;
    if(!saved.startsWith("{"))return {codigo:saved};
    return JSON.parse(saved);
  }catch(_){return null;}
}
function guardaInvitacionPendiente(codigo,email){
  try{localStorage.setItem(LS_INVITA,JSON.stringify({codigo,email:email.trim().toLowerCase()}));}catch(_){}
}
function mensajeCanje(texto,tipo=""){
  const n=$("#redeemMessage");n.textContent=texto;n.className="msg"+(tipo?" "+tipo:"");
}
async function intentaCanje(codigo){
  const seleccionado=negocios.find(n=>n.activa&&!n.personal);
  const solicitada=params.get("cuenta");
  if(!seleccionado||seleccionado.rol!=="admin"||(solicitada&&solicitada!==seleccionado.id)){
    throw Error("Abre primero el negocio donde quieres activar el código.");
  }
  const disponible=await sb.rpc("nuvoor_codigos_disponibles");
  if(disponible.error||disponible.data!==true)throw Error("La activación por código no está disponible en este momento. Conserva tu código e inténtalo de nuevo más tarde.");
  const {data,error}=await sb.rpc("canjear_codigo",{p_codigo:codigo});
  if(error)throw Error("No se pudo activar el acceso. Conserva tu código e inténtalo otra vez.");
  if(data?.ok!==true)throw Error(data?.motivo||"No se pudo activar este código.");
  await leerEmpresas();
  const activado=negocios.find(n=>n.id===data.cuenta&&n.plan===data.plan&&vigencia(n));
  if(!activado)throw Error("No pudimos comprobar la activación. Intenta de nuevo con el mismo código.");
  try{if(leeInvitacionPendiente()?.codigo===codigo)localStorage.removeItem(LS_INVITA);}catch(_){}
  return activado;
}
async function canjeManual(e){
  e.preventDefault();
  const b=$("#redeemSubmit"),codigo=$("#redeemCode").value.trim().toUpperCase();
  if(b.disabled)return;
  if(codigo.length<4){mensajeCanje("Escribe el código que te dieron.","error");return;}
  b.disabled=true;mensajeCanje("Activando tu acceso…");
  guardaInvitacionPendiente(codigo,correoSesion());
  try{
    const negocio=await intentaCanje(codigo);
    $("#redeemCode").value="";
    mensajeCanje("");
    skipAutoOpenOnce=true;
    pintaCuenta();
    $("#accountStatus").textContent="Código activado. Ya puedes abrir "+negocio.nombre+".";
  }catch(err){mensajeCanje(err.message,"error");}
  finally{b.disabled=false;}
}
async function entra(session){
  sesion=session;show("#loadingPanel");pasoAcceso("leer tus negocios");$("#redeemPanel").hidden=true;
  const pendiente=leeInvitacionPendiente(),coincide=pendiente?.email===correoSesion();
  const recibido=params.get("invitacion")||((coincide||!pendiente?.email)?pendiente?.codigo:"")||"";
  let errorCanje="";
  try{
    await leerEmpresas();
    if(coincide&&pendiente?.codigo&&!window.NuvoorCargaAcceso?.demorada()){
      try{await intentaCanje(pendiente.codigo);}
      catch(err){errorCanje=err.message;}
    }
    if(window.NuvoorCargaAcceso?.demorada()||(recibido&&(!coincide||errorCanje)))skipAutoOpenOnce=true;
    $("#accountErrorDetail").hidden=true;$("#accountErrorDetail").textContent="";
    pintaCuenta();
    $("#redeemCode").value=recibido.slice(0,64);
    mensajeCanje(errorCanje,errorCanje?"error":"");
  }catch(e){
    if(entroConGoogle()&&e&&e.code==="CUENTA_NO_ENCONTRADA"){await muestraAltaGoogle();return;}
    show("#accountPanel");$("#accountTitle").textContent="Tu acceso necesita revisión";
    $("#accountEmail").textContent=sesion.user.email||"";
    $("#accountStatus").textContent="Tu sesión está abierta, pero no encontramos un negocio disponible. Pide al equipo de Nuvoor que revise tu acceso.";
    $("#accountErrorDetail").hidden=true;$("#productOptions").innerHTML="";
  }
}
async function envia(e){e.preventDefault();const alta=modo==="alta",email=$("#email").value.trim(),password=$("#password").value;if(alta){actualizaSeleccion();if(!requested.length){message("Selecciona el POS que quieres probar.","error");return;}
    if($("#personName").value.trim().length<3){message("Escribe tu nombre completo.","error");$("#personName").focus();return;}
    if($("#businessName").value.trim().length<2){message("Escribe el nombre de tu negocio.","error");$("#businessName").focus();return;}
    const ok=$("#privacyAccept").checked;$(".privacyCheck").classList.toggle("falta",!ok);if(!ok){message("Para crear tu cuenta necesitas aceptar el Aviso de Privacidad.","error");$("#privacyAccept").focus();return;}}
  const b=$("#submit");b.disabled=true;b.textContent=alta?"Creando tu cuenta…":"Entrando…";message("");
  try{let data,error;if(alta&&invitacion&&!(await revisaInvitacion(invitacion.codigo))){message("Ese código ya no sirve. Pide uno nuevo a quien te invitó.","error");b.disabled=false;b.textContent=textoAlta();return;}if(alta){({data,error}=await sb.auth.signUp({email,password,options:{data:Object.assign({nombre:$("#personName").value.trim(),negocio:$("#businessName").value.trim(),producto:requested[0],productos:requested,aviso_privacidad:AVISO.version},invitacion?{codigo:invitacion.codigo}:{})}}));}else{({data,error}=await sb.auth.signInWithPassword({email,password}));}if(error)throw error;if(alta){try{sessionStorage.setItem("nuvoor_recien_creada",email.toLowerCase());}catch(_){}}if(alta&&invitacion)guardaInvitacionPendiente(invitacion.codigo,email);if(!data.session){message("Te mandamos un correo para confirmar tu cuenta. Después vuelve aquí e inicia sesión para abrir tu POS.","good");setMode("entrar");$("#email").value=email;$("#password").value="";b.disabled=false;b.textContent="Iniciar sesión";return;}await entra(data.session);}
  catch(e){const t=String(e&&(e.code||"")+" "+(e.message||"")||"");message(/signups? not allowed|signup_disabled/i.test(t)?"Las cuentas nuevas todavía están cerradas. Avísale a quien te dio el código.":/database error saving new user|unexpected_failure/i.test(t)?"No pudimos crear tu cuenta. Revisa que aceptaste el Aviso de Privacidad; si las cuentas nuevas están cerradas, necesitas un código de invitación.":(e.message||"No se pudo abrir la cuenta."),"error");b.disabled=false;b.textContent=alta?textoAlta():"Iniciar sesión";}}

/* ---------- Entrar y crear cuenta con Google (19 dic 2026, SQL 71) ----------
   El botón sólo aparece si la base ya tiene el SQL 71 y Supabase tiene Google encendido.
   No va dentro de la app Android: Google no deja entrar desde una vista web incrustada.
   Quien llega nuevo por Google queda sin negocio hasta que acepta el aviso y escribe sus datos
   aquí; la base (alta_con_google) vuelve a revisar todo, igual que el alta con correo. */
const LS_ALTA_GOOGLE="nuvoor_alta_google";let promesaAltas=null;
const entroConGoogle=()=>{const a=sesion&&sesion.user&&sesion.user.app_metadata||{};return !!a.provider&&a.provider!=="email";};
async function revisaGoogle(){
  const b=$("#googleSignIn");if(!b||android)return;
  try{
    const r=await consultaConLimite(sb.rpc("nuvoor_google_disponible"),2500);
    if(r.error||r.data!==true)return;
    const ajustes=await consultaConLimite(fetch(CONFIG.SUPABASE_URL.replace(/\/+$/,"")+"/auth/v1/settings",{headers:{apikey:CONFIG.SUPABASE_ANON_KEY},credentials:"omit"}).then(x=>x.ok?x.json():null),2500);
    if(ajustes&&ajustes.external&&ajustes.external.google===true)b.hidden=false;
  }catch(_){}
}
async function entraConGoogle(){
  const b=$("#googleSignIn");if(!b||b.disabled)return;
  if(modo==="alta"){
    const marcado=[...document.querySelectorAll('input[name="producto"]:checked')].map(x=>x.value)[0]||"";
    try{localStorage.setItem(LS_ALTA_GOOGLE,JSON.stringify({nombre:$("#personName").value.trim(),negocio:$("#businessName").value.trim(),producto:marcado,aviso:$("#privacyAccept").checked,codigo:invitacion?invitacion.codigo:""}));}catch(_){}
  }
  b.disabled=true;$("#googleSignInText").textContent="Abriendo Google…";message("");
  try{
    const vuelta=location.origin+location.pathname+location.search;
    const {error}=await sb.auth.signInWithOAuth({provider:"google",options:{redirectTo:vuelta,queryParams:{prompt:"select_account"}}});
    if(error)throw error;
  }catch(err){
    b.disabled=false;$("#googleSignInText").textContent="Continuar con Google";
    message("No pudimos abrir Google. Intenta de nuevo o entra con tu correo.","error");
  }
}
function errorDeGoogle(){
  const leer=t=>{try{return new URLSearchParams(String(t||"").replace(/^[#?]/,""));}catch(_){return new URLSearchParams();}};
  const h=leer(location.hash),q=leer(location.search);
  const desc=h.get("error_description")||q.get("error_description")||h.get("error")||q.get("error");
  if(!desc)return "";
  try{const limpia=new URL(location.href);["error","error_code","error_description"].forEach(k=>limpia.searchParams.delete(k));limpia.hash="";history.replaceState(null,"",limpia.pathname+limpia.search);}catch(_){}
  return /database error saving new user|unexpected_failure/i.test(desc)?"No pudimos crear tu cuenta con Google. Intenta otra vez o crea tu cuenta con tu correo.":"Google no terminó de abrir tu cuenta. Intenta de nuevo o entra con tu correo.";
}
async function muestraAltaGoogle(){
  try{if(promesaAltas)await promesaAltas;}catch(_){}
  let guardado=null;try{guardado=JSON.parse(localStorage.getItem(LS_ALTA_GOOGLE)||"null");}catch(_){}
  const meta=sesion&&sesion.user&&sesion.user.user_metadata||{};
  $("#googleEmail").textContent=sesion&&sesion.user&&sesion.user.email||"";
  if(!$("#googleNombre").value)$("#googleNombre").value=(guardado&&guardado.nombre)||String(meta.full_name||meta.name||"").trim();
  if(!$("#googleNegocio").value&&guardado&&guardado.negocio)$("#googleNegocio").value=guardado.negocio;
  const prod=(guardado&&guardado.producto)||params.get("producto");
  if(prod){const r=document.querySelector('input[name="googleProducto"][value="'+prod.replace(/[^a-z]/g,"")+'"]');if(r)r.checked=true;}
  const codigo=(guardado&&guardado.codigo)||params.get("invitacion")||leeInvitacionPendiente()?.codigo||"";
  if(codigo&&!$("#googleCode").value)$("#googleCode").value=String(codigo).toUpperCase().slice(0,64);
  $("#googleCodeRow").hidden=ALTAS_ABIERTAS&&!$("#googleCode").value;
  $("#googlePrivacy").checked=!!(guardado&&guardado.aviso);
  const m=$("#googleMsg");m.textContent="";m.className="msg";
  show("#googlePanel");
}
async function enviaAltaGoogle(e){
  e.preventDefault();
  const m=$("#googleMsg"),b=$("#googleSubmit"),di=(t,k)=>{m.textContent=t;m.className="msg"+(k?" "+k:"");};
  const d={nombre:$("#googleNombre").value.trim(),negocio:$("#googleNegocio").value.trim(),producto:(document.querySelector('input[name="googleProducto"]:checked')||{}).value||"taller",codigo:$("#googleCode").value.trim().toUpperCase()};
  if(d.nombre.length<3){di("Escribe tu nombre completo.","error");$("#googleNombre").focus();return;}
  if(d.negocio.length<2){di("Escribe el nombre de tu negocio.","error");$("#googleNegocio").focus();return;}
  if(!ALTAS_ABIERTAS&&!d.codigo){$("#googleCodeRow").hidden=false;di("Las cuentas nuevas abren con código de invitación. Escribe el tuyo.","error");$("#googleCode").focus();return;}
  const ok=$("#googlePrivacy").checked;$("#googlePrivacyRow").classList.toggle("falta",!ok);
  if(!ok){di("Para crear tu cuenta necesitas aceptar el Aviso de Privacidad.","error");return;}
  d.aviso_privacidad=AVISO.version;
  b.disabled=true;b.textContent="Creando tu negocio…";di("");
  try{
    const r=await sb.rpc("alta_con_google",{p_datos:d});
    if(r.error)throw r.error;
    try{localStorage.removeItem(LS_ALTA_GOOGLE);}catch(_){}
    if(d.codigo)guardaInvitacionPendiente(d.codigo,correoSesion());
    await entra(sesion);
  }catch(err){
    const t=String(err&&(err.message||err.hint)||"");
    di(/ALTAS_CERRADAS/.test(t)?"Las cuentas nuevas abren con código de invitación. Escribe el tuyo.":(t.replace(/^ALTA_\w+:?\s*/,"")||"No se pudo crear tu negocio. Revisa tu conexión e intenta de nuevo."),"error");
    if(/ALTAS_CERRADAS|código/i.test(t))$("#googleCodeRow").hidden=false;
  }finally{b.disabled=false;b.innerHTML='Crear mi negocio <span aria-hidden="true">→</span>';}
}
/* ---------- Terminar el registro del negocio (SQL 63) ---------- */
async function muestraCompletar(k,n){
  if(n.rol&&n.rol!=="admin"){
    const note=$("#businessNotice");
    if(note){note.hidden=false;note.textContent="Quien abrió "+(n.nombre||"este negocio")+" debe terminar su registro antes de que el equipo pueda entrar.";}
    return;
  }
  completarDestino={k,id:n.id};
  let est=null;
  try{const r=await sb.rpc("alta_estado",{p_cuenta:n.id});if(!r.error)est=r.data;}catch(_){}
  if(est&&est.pendiente===false){n.alta_completa=true;abreNegocio(k,n);return;}
  if(est&&est.aviso_version)AVISO.version=est.aviso_version;
  const sel=$("#completeState");
  if(sel.options.length<=1){const lista=Array.isArray(est&&est.estados)&&est.estados.length?est.estados:ESTADOS_MX;lista.forEach(x=>sel.add(new Option(x,x)));}
  $("#completeEmail").textContent=sesion&&sesion.user&&sesion.user.email||"";
  $("#completeBusiness").value=n.nombre&&n.nombre!=="Mi negocio"?n.nombre:"";
  if(!$("#completePerson").value)$("#completePerson").value=String(sesion&&sesion.user&&sesion.user.user_metadata&&(sesion.user.user_metadata.nombre||sesion.user.user_metadata.full_name||sesion.user.user_metadata.name)||"").trim();
  completarPideAviso=!(est&&est.aviso_aceptado);
  $("#completePrivacyRow").hidden=!completarPideAviso;$("#completePrivacy").checked=false;$("#completePrivacyRow").classList.remove("falta");
  $$("#completeForm [aria-invalid]").forEach(x=>x.removeAttribute("aria-invalid"));
  const m=$("#completeMsg");m.textContent="";m.className="msg";
  show("#completePanel");
}
function datosCompletar(){
  const v=id=>$(id).value.trim();
  let tel=v("#completePhone").replace(/\D/g,"");if(tel.length===12&&tel.startsWith("52"))tel=tel.slice(2);
  const d={negocio:v("#completeBusiness"),responsable:v("#completePerson"),telefono:tel,ciudad:v("#completeCity"),estado:$("#completeState").value,giro:v("#completeTrade")};
  const fallas=[];
  if(d.negocio.length<2)fallas.push(["#completeBusiness","Escribe el nombre del negocio."]);
  if(d.responsable.length<3)fallas.push(["#completePerson","Escribe el nombre de la persona responsable."]);
  if(!/^[1-9][0-9]{9}$/.test(d.telefono))fallas.push(["#completePhone","El teléfono debe tener 10 números."]);
  if(d.ciudad.length<2)fallas.push(["#completeCity","Escribe la ciudad del negocio."]);
  if(!d.estado)fallas.push(["#completeState","Elige el estado del negocio."]);
  return {d,fallas};
}
async function enviaCompletar(e){
  e.preventDefault();
  if(!completarDestino)return;
  const m=$("#completeMsg"),b=$("#completeSubmit"),{d,fallas}=datosCompletar();
  $$("#completeForm [aria-invalid]").forEach(x=>x.removeAttribute("aria-invalid"));
  if(fallas.length){fallas.forEach(([id])=>$(id).setAttribute("aria-invalid","true"));m.textContent=fallas[0][1];m.className="msg error";$(fallas[0][0]).focus();return;}
  if(completarPideAviso){const ok=$("#completePrivacy").checked;$("#completePrivacyRow").classList.toggle("falta",!ok);if(!ok){m.textContent="Para continuar necesitas aceptar el Aviso de Privacidad.";m.className="msg error";return;}d.aviso_privacidad=AVISO.version;}
  b.disabled=true;b.textContent="Guardando…";m.textContent="";m.className="msg";
  try{
    const r=await sb.rpc("completar_alta",{p_cuenta:completarDestino.id,p_datos:d});
    if(r.error)throw r.error;
    await leerEmpresas();
    const n=negocios.find(x=>x.id===completarDestino.id);
    if(!n||n.alta_completa===false)throw new Error("No pudimos confirmar el registro. Intenta de nuevo.");
    const k=n.productos.includes(completarDestino.k)?completarDestino.k:n.productos[0];
    completarDestino=null;abreNegocio(k,n);
  }catch(err){m.textContent=String(err&&err.message||"No se pudo guardar. Revisa tu conexión e intenta de nuevo.").replace(/^ALTA_\w+:?\s*/,"");m.className="msg error";}
  finally{b.disabled=false;b.innerHTML='Guardar y abrir mi prueba <span aria-hidden="true">→</span>';}
}
async function leeAvisoVigente(){
  try{const r=await consultaConLimite(sb.from("legal_versiones").select("version,url").eq("documento","aviso_privacidad").maybeSingle(),2500);
    if(!r.error&&r.data&&r.data.version){AVISO.version=r.data.version;}
  }catch(_){}
}
let correoCodigo="",ultimoEnvioCodigo=0,codigoOcupado=false;
function mensajeCodigo(texto,clase=""){
  const n=$("#emailCodeMessage");n.textContent=texto;n.className="msg"+(clase?" "+clase:"");
}
function pasoCodigo(correo=""){
  correoCodigo=correo;
  $("#codeEmail").readOnly=!!correo;
  $("#emailCodeField").hidden=!correo;
  $("#emailCode").disabled=!correo;
  $("#emailCode").required=!!correo;
  $("#emailCode").value="";
  $("#emailCodeResend").hidden=!correo;
  $("#emailCodeChange").hidden=!correo;
  $("#emailCodeSubmit").textContent=correo?"Verificar y entrar":"Enviar código";
}
function abreAccesoCodigo(){
  $("#codeEmail").value=$("#email").value;
  $("#password").value="";
  $("#authForm").hidden=true;
  $("#authSwitch").hidden=true;
  $("#closedSignup").hidden=true;
  $("#emailCodeForm").hidden=false;
  $("#authTitle").textContent="Entra con tu correo";
  $("#authSub").textContent="Te enviaremos un código para abrir tu cuenta.";
  pasoCodigo();mensajeCodigo("");
}
async function usaCodigo(e,reenviar=false){
  e.preventDefault();
  if(codigoOcupado)return;
  const verificar=!!correoCodigo&&!reenviar;
  const email=correoCodigo||$("#codeEmail").value.trim().toLowerCase();
  const token=$("#emailCode").value.trim();
  if(verificar&&!/^[0-9]{6}$/.test(token)){mensajeCodigo("Escribe los 6 dígitos del código.","error");return;}
  if(!verificar&&Date.now()-ultimoEnvioCodigo<60000){mensajeCodigo("Espera un minuto antes de pedir otro código.","error");return;}
  codigoOcupado=true;
  const botones=$$("#emailCodeForm button");
  botones.forEach(b=>b.disabled=true);
  mensajeCodigo(verificar?"Verificando…":"Enviando…");
  try{
    if(verificar){
      const {data,error}=await sb.auth.verifyOtp({email,token,type:"email"});
      if(error||!data?.session){mensajeCodigo("El código no coincide o venció. Revisa el correo o pide otro código.","error");return;}
      $("#emailCode").value="";
      await entra(data.session);
    }else{
      const destino=new URL("./acceso.html",location.href);
      for(const llave of ["producto","cuenta","app"]){const valor=params.get(llave);if(valor)destino.searchParams.set(llave,valor);}
      destino.searchParams.set("codigo","1");
      const {error}=await sb.auth.signInWithOtp({email,options:{shouldCreateUser:false,emailRedirectTo:destino.href}});
      if(error&&error.code!=="otp_disabled"&&error.code!=="signup_disabled")throw error;
      ultimoEnvioCodigo=Date.now();
      pasoCodigo(email);
      mensajeCodigo("Si ese correo ya tiene cuenta en Nuvoor, te llegará un código de 6 números (o un enlace). Si todavía no tienes cuenta, crea una con tu código de invitación.","good");
      $("#emailCode").focus();
    }
  }catch(error){
    mensajeCodigo(error?.status===429?"Espera un minuto y vuelve a intentar.":"No se pudo enviar el código. Revisa tu conexión e inténtalo de nuevo.","error");
  }finally{codigoOcupado=false;botones.forEach(b=>b.disabled=false);}
}
function conectaAccesoCodigo(){
  $("#useEmailCode").addEventListener("click",()=>{abreAccesoCodigo();$("#codeEmail").focus();});
  $("#emailCodeBack").addEventListener("click",()=>{
    $("#email").value=$("#codeEmail").value;
    pasoCodigo();mensajeCodigo("");$("#emailCodeForm").hidden=true;
    setMode("entrar");$("#email").focus();
  });
  $("#emailCodeChange").addEventListener("click",()=>{pasoCodigo();mensajeCodigo("");$("#codeEmail").focus();});
  /* El código de invitación (letras) va en «Crea una cuenta», no en el código de 6 números del correo (28 nov 2026). */
  const aInvitacion=$("#emailCodeToInvite");
  if(aInvitacion)aInvitacion.addEventListener("click",()=>{
    $("#email").value=$("#codeEmail").value;
    pasoCodigo();mensajeCodigo("");$("#emailCodeForm").hidden=true;
    setMode("alta");
    const ic=$("#inviteCode");if(ic&&!$("#closedSignup").hidden)ic.focus();else $("#personName")?.focus();
  });
  $("#emailCodeResend").addEventListener("click",e=>usaCodigo(e,true));
  $("#emailCodeForm").addEventListener("submit",usaCodigo);
}
const pasoAcceso=t=>{try{window.NuvoorCargaAcceso?.paso?.(t);}catch(_){}};
async function init(){
  show("#loadingPanel");
  pasoAcceso("cargar la conexión");
  if(!window.CONFIG||!window.supabase){
    fallaInicio("No se pudo cargar la conexión de Nuvoor. Revisa el internet y reintenta.");
    return;
  }
  sb=window.supabase.createClient(CONFIG.SUPABASE_URL,CONFIG.SUPABASE_ANON_KEY);
  conectaAccesoCodigo();
  $("#redeemForm").addEventListener("submit",canjeManual);
  const hint=$("#multiHint");
  if(hint)hint.textContent="Cada negocio es una cuenta independiente; sus datos no se mezclan.";
  $$('[data-mode]').forEach(b=>b.addEventListener("click",()=>setMode(b.dataset.mode)));
  $("#authForm").addEventListener("submit",envia);
  $("#completeForm").addEventListener("submit",enviaCompletar);
  $("#completeLogout").addEventListener("click",()=>$("#logout").click());
  $("#googleLogout").addEventListener("click",()=>$("#logout").click());
  $("#googleSignIn").addEventListener("click",entraConGoogle);
  $("#googleForm").addEventListener("submit",enviaAltaGoogle);
  $("#googlePrivacy").addEventListener("change",()=>$("#googlePrivacyRow").classList.remove("falta"));
  revisaGoogle();
  $("#privacyAccept").addEventListener("change",()=>$(".privacyCheck").classList.remove("falta"));
  $("#completePrivacy").addEventListener("change",()=>$("#completePrivacyRow").classList.remove("falta"));
  leeAvisoVigente();
  const bi=$("#inviteCheck");
  if(bi)bi.addEventListener("click",usaInvitacion);
  const ic=$("#inviteCode");
  if(ic)ic.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();usaInvitacion();}});
  $("#addBusinessForm").addEventListener("submit",agregaNegocio);
  $$('input[name="producto"]').forEach(x=>x.addEventListener("change",actualizaSeleccion));
  $("#logout").addEventListener("click",async()=>{
    try{await sb.auth.signOut();}catch(_){}
    finally{limpiaSesionLocal();location.replace("./acceso.html");}
  });

  const estadoAltas=consultaConLimite(sb.rpc("altas_abiertas"),2500)
    .then(r=>{ALTAS_ABIERTAS=!r.error&&r.data===true;})
    .catch(()=>{});
  promesaAltas=estadoAltas;
  pasoAcceso("revisar tu sesión");
  const {data,error}=await consultaConLimite(sb.auth.getSession(),6000);
  if(error){
    show("#authPanel");
    message("No pudimos revisar la sesión. Intenta iniciar sesión.","error");
    return;
  }
  if(data.session){await entra(data.session);return;}
  if(params.get("codigo")==="1")abreAccesoCodigo();
  const inv=params.get("invitacion");
  if(inv||params.get("alta")==="1")await estadoAltas;
  if(inv&&$("#inviteCode")){
    $("#inviteCode").value=inv.toUpperCase();
    setMode("alta");
    usaInvitacion();
  }else if(params.get("alta")==="1")setMode("alta");
  show("#authPanel");
  const fallaGoogle=errorDeGoogle();if(fallaGoogle)message(fallaGoogle,"error");
}
/* Si la portada se queda puesta sin estar cargando ni abriendo un sistema, muestra el panel que toca (28 nov 2026). */
(function vigilaPortada(){
  const card=$("#accessCard");if(!card)return;let tapada=0;
  setInterval(()=>{
    const overlay=$("#launchOverlay"),lanzando=overlay&&!overlay.hidden,carga=$("#loadingPanel"),enCarga=carga&&!carga.hidden;
    tapada=(!lanzando&&!enCarga&&card.dataset.formReady!=="true")?tapada+1:0;
    if(tapada<4)return;
    tapada=0;
    const destino=!$("#accountPanel").hidden?"business":(accessMode==="business"?"login":accessMode||"login");
    accessTransition++;panelCopy(destino);
    card.dataset.screen=destino;card.dataset.phase="steady";card.dataset.formReady="true";card.classList.remove("is-entering");
  },1000);
})();
init().catch(e=>{try{window.NuvoorCargaAcceso?.motivo?.(e&&e.message||e);}catch(_){}fallaInicio("No se pudo revisar tu sesión. Revisa la conexión y reintenta.");});
})();
