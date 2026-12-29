/* Factura en línea · el lado del restaurante (SQL 140 y función factura-en-linea).
   Tres cosas: el código que va en el ticket, el QR en pantalla y en papel, y la tarjeta «Facturas en línea» de Ventas.
   Sin el SQL 140 no aparece nada y todo sigue como antes. No cambia cómo factura la caja. */
(()=>{"use strict";
const LETRAS="23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
/* la última letra comprueba las otras once: la misma cuenta que hace el servidor (_shared/factura-linea.ts) */
function control(once){let s=0;for(const l of once){s=(s<<1)^LETRAS.indexOf(l);if(s&32)s^=37;}s<<=1;if(s&32)s^=37;return LETRAS[s];}
/* 55 bits al azar del aparato: no se adivina ni se cuenta uno tras otro. Sin generador seguro no hay código (se factura en caja). */
function codigo(){try{let c="";for(const b of crypto.getRandomValues(new Uint8Array(11)))c+=LETRAS[b&31];return c+control(c);}catch(_){return "";}}
const bonito=c=>(String(c||"").match(/.{1,4}/g)||[]).join("-");
const PAGINA="app.nuvoor.mx/factura",base=()=>/(^|\.)nuvoor\.mx$/.test(location.hostname)||!/^https?:$/.test(location.protocol)?"https://"+PAGINA+"/":location.origin+"/factura/";
const enlace=c=>base()+"#"+c;
let O=null,F=null,L=null,cargando=false,falla="",tab="facturas",ocupado="",abierta="",qr=null,vista=null,visto=0;
const clave=()=>O.LS+"_factura_linea_v1";
const lee=()=>{try{const x=JSON.parse(localStorage.getItem(clave()));return x&&x.cuenta===O.cuenta()?x.f:null;}catch(_){return null;}};
const guarda=f=>{F=f;try{localStorage.setItem(clave(),JSON.stringify({cuenta:O.cuenta(),f}));}catch(_){/* sin memoria: se vuelve a pedir al abrir */}};

/* ---- hasta cuándo: la misma regla que factura_linea_limite en la base ---- */
const iso=d=>d.toISOString().slice(0,10),mas=(f,n)=>iso(new Date(Date.parse(f+"T12:00:00Z")+n*864e5)),finMes=f=>{const d=new Date(f+"T12:00:00Z");return iso(new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0,12)));};
function limite(f,plazo,cierre){const an=f.slice(0,4)+"-12-31",a={dia:f,3:mas(f,3),7:mas(f,7),mes:finMes(f),anio:an}[plazo]||an,b={dia:f,sem:mas(f,(7-new Date(f+"T12:00:00Z").getUTCDay())%7),mes:finMes(f)}[cierre]||an;return [a,b,an].sort()[0];}
const MESES=["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
const dia=f=>{const m=/^(\d{4})-(\d\d)-(\d\d)/.exec(f||"");return m?Number(m[3])+" de "+MESES[m[2]-1]:"";};

/* ---- el código en el ticket ---- */
/* Lo que lleva una cuenta cobrada, o null si no se puede facturar en línea. «pide»: sólo cuando el cliente lo pide. */
function deCuenta(c,forzado){
  const f=F||(O&&lee());if(!f||!f.activa||!c||c.estado!=="cerrada"||c.cancelada||c.appId||!c.cfdi||!c.cfdi.codigo)return null;
  if(c.factura&&(c.factura.folioFiscal||c.factura.requiere))return null;
  if(!(O.num(c.total)-O.num(c.propina)>0))return null;
  if(f.imprime==="pide"&&!forzado)return null;
  const fecha=c.analiticaVenta&&c.analiticaVenta.fecha||c.fecha,hasta=limite(fecha,f.plazo,f.cierre);
  if(hasta<O.hoy())return null;
  return {codigo:bonito(c.cfdi.codigo),url:enlace(c.cfdi.codigo),pagina:PAGINA,hasta:dia(hasta),prueba:!!f.prueba};
}
const sePide=c=>{const f=F||(O&&lee());return !!(f&&f.activa&&f.imprime==="pide"&&deCuenta(c,true));};
const cargaQr=()=>qr||(qr=new Promise((ok,no)=>{if(window.qrcode)return ok(window.qrcode);const s=document.createElement("script");s.src="../vendor/qrcode-generator-1.4.4.js";s.onload=()=>ok(window.qrcode);s.onerror=()=>{qr=null;no(Error("No se pudo preparar el código"));};document.head.append(s);}));
const modulos=t=>{const q=window.qrcode(0,"M");q.addData(t);q.make();return q;};
function svg(t,clase){if(!window.qrcode)return "";const q=modulos(t),n=q.getModuleCount();let p="";for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(q.isDark(y,x)){let w=1;while(x+w<n&&q.isDark(y,x+w))w++;p+="M"+x+" "+y+"h"+w+"v1h-"+w+"z";x+=w-1;}return '<svg class="'+(clase||"")+'" viewBox="-3 -3 '+(n+6)+" "+(n+6)+'" shape-rendering="crispEdges" role="img" aria-label="Código para facturar"><path d="M-3-3h'+(n+6)+"v"+(n+6)+"h-"+(n+6)+'z" fill="#fff"/><path d="'+p+'" fill="#000"/></svg>';}
/* en papel de computadora o por el sistema */
function html(m){const e=O.esc;return '<hr><div class="c b">¿Necesitas factura?</div><div class="c" style="line-height:0;margin:5px auto;width:34mm">'+svg(m.url)+'</div><div class="c">Escanea el código o entra a</div><div class="c b">'+e(m.pagina)+'</div><div class="c b" style="font-family:Consolas,Menlo,monospace;letter-spacing:.04em">'+e(m.codigo)+'</div>'+(m.hasta?'<div class="c">En línea hasta el '+e(m.hasta)+"</div>":"")+(m.prueba?'<div class="c">Prueba, sin validez fiscal</div>':"");}
/* renglones para la impresora Bluetooth: el código va siempre en letras; el QR va después, como imagen */
function renglones(m,fila,centro){fila("RULE");fila("SUBTITLE","¿Necesitas factura?");centro("Entra a "+m.pagina);fila("EMPHASIS",m.codigo,{align:"center"});if(m.hasta)centro("En línea hasta el "+m.hasta);if(m.prueba)centro("Prueba, sin validez fiscal");}
async function png(m,mm){await cargaQr();const W=mm===58?384:576,q=modulos(m.url),n=q.getModuleCount(),k=Math.max(4,Math.floor(W*.58/(n+6))),lado=(n+6)*k,c=document.createElement("canvas");c.width=W;c.height=lado;const x=c.getContext("2d");x.fillStyle="#fff";x.fillRect(0,0,W,lado);x.fillStyle="#000";const x0=Math.floor((W-n*k)/2),y0=3*k;for(let r=0;r<n;r++)for(let s=0;s<n;s++)if(q.isDark(r,s))x.fillRect(x0+s*k,y0+r*k,k,k);return c.toDataURL("image/png").split(",")[1];}
/* para enseñarlo desde la pantalla de la caja, sin gastar papel */
async function muestra(c){const m=deCuenta(c,true);if(!m){O.toast("Esta cuenta no se puede facturar en línea.");return;}try{await cargaQr();}catch(e){O.toast(e.message);return;}
  hoja("Código para facturar",'<div class="flnQr">'+svg(m.url,"flnSvg")+'<b class="flnCod">'+m.codigo+"</b><p>Tu cliente lo escanea con la cámara de su teléfono, o entra a <b>"+m.pagina+"</b>.</p>"+(m.hasta?"<p>Puede hacerla hasta el <b>"+m.hasta+"</b>.</p>":"")+(m.prueba?'<p class="flnOjo">Modo prueba: su factura no tendrá validez fiscal.</p>':"")+"</div>",[...(O.imprime(c)?[["imprime","Imprimir con código",""]]:[]),["cierra","Listo","primary"]]);vista=c;}

/* ---- hablar con la base y con la función ---- */
async function rpc(n,a){const sb=O.sb();if(!sb)throw Error("Conéctate para ver esto.");/* quien entra con su propia cuenta de trabajo usa otra puerta para lo demás; esta función ya revisa quién es */
  const {data,error}=await (sb.personal&&sb.personal.raw||sb).rpc(n,a);if(error){const e=Error(error.message||"No se pudo consultar");e.code=error.code;throw e;}return data;}
async function refresca(){if(!O||!O.sb()||!navigator.onLine||!O.cuenta())return;const cta=O.cuenta();try{const f=await rpc("factura_linea_ficha",{p_cuenta:cta});if(cta!==O.cuenta())return;guarda(f);falla="";if(f.activa)cargaQr().catch(()=>{});}catch(e){if(/PGRST202|42883/.test(e.code||"")||/find the function|does not exist/i.test(e.message)){guarda(null);}else if(e.code==="42501")guarda(null);}pinta();}
async function trae(){if(cargando||!F||!F.ve)return;cargando=true;falla="";pinta();try{L=await rpc("factura_linea_lista",{p_cuenta:O.cuenta()});guarda(L.ficha);}catch(e){falla=navigator.onLine?e.message:"Sin conexión. Se actualiza cuando regrese el internet.";}cargando=false;pinta();}
async function servidor(accion,d){const sb=O.sb(),{data}=await sb.auth.getSession();if(!data||!data.session)throw Error("Vuelve a iniciar sesión.");const url=String(CONFIG.SUPABASE_URL||"").replace(/\/+$/,"");let r;
  try{r=await fetch(url+"/functions/v1/factura-en-linea",{method:"POST",headers:{Authorization:"Bearer "+data.session.access_token,apikey:CONFIG.SUPABASE_ANON_KEY,"Content-Type":"application/json"},body:JSON.stringify({accion,cuenta:O.cuenta(),...d}),signal:AbortSignal.timeout(100000)});}catch(_){throw Error("Se cortó la conexión. Actualiza la lista antes de volver a intentar: si ya salió, aquí aparece.");}
  const j=await r.json().catch(()=>({}));if(!r.ok)throw Error(j.error||"No se pudo completar.");return j;}

/* ---- la tarjeta de Ventas ---- */
const $=(s,d)=>(d||document).querySelector(s);
const PLAZOS=[["dia","El mismo día"],["3","3 días"],["7","7 días"],["mes","Fin de mes"],["anio","Fin de año"]],CIERRES=[["dia","Diario"],["sem","Semanal"],["mes","Mensual"],["no","No la hago"]],IMPR=[["siempre","En todos los tickets"],["pide","Sólo si lo piden"]];
const FALTA={sellos:"Primero conecta tus sellos en Ajustes → Facturación.",sellos_vencidos:"Tus sellos ya vencieron. Renuévalos en Ajustes → Facturación.",plan:"Tus clientes pueden facturar cuando tu suscripción esté activa.",prueba:"Tu cuenta gratis no incluye facturas. Actívala con tu suscripción."};
const MOTIVO={vencida:"Pasó el plazo",global:"Ya estaba en tu factura global",anio:"Es de otro año",restaurante:"No se pudo en línea",falla:"El timbrador no la aceptó"};
const CAMPO={rfc:"el RFC",razon:"el nombre",cp:"el código postal",regimen:"el régimen",uso:"el uso"};
const REG={601:"General de Ley Personas Morales",603:"Personas morales sin fines de lucro",605:"Sueldos y salarios",606:"Arrendamiento",607:"Enajenación de bienes",608:"Demás ingresos",610:"Residentes en el extranjero",611:"Dividendos",612:"Actividades empresariales y profesionales",614:"Intereses",615:"Premios",616:"Sin obligaciones fiscales",620:"Cooperativas de producción",621:"Incorporación fiscal",622:"Agrícolas, ganaderas y pesqueras",623:"Grupos de sociedades",624:"Coordinados",625:"Plataformas tecnológicas",626:"RESICO"},USO={G01:"Mercancías",G02:"Devoluciones y descuentos",G03:"Gastos en general",S01:"Sin efectos fiscales",CP01:"Pagos"};
const conNombre=(c,m)=>m[c]?c+" · "+m[c]:c;
/* lo que contesta el timbrador, en palabras de todos los días */
const llano=t=>/proveedor/i.test(t)?(/preparando/i.test(t)?"El timbrador la está preparando.":"El timbrador no contestó. Intenta otra vez en unos minutos."):t;
const cuando=t=>{const d=new Date(t);return isNaN(d)?"":new Intl.DateTimeFormat("es-MX",{timeZone:"America/Mexico_City",day:"numeric",month:"short",hour:"numeric",minute:"2-digit"}).format(d);};
const btn=(a,x,t,c,off)=>'<button type="button" class="btn '+(c||"")+'" data-fl="'+a+'"'+(x?' data-x="'+O.esc(x)+'"':"")+(off?" disabled":"")+">"+t+"</button>";
const vacio=(t,s)=>'<div class="flnVacio"><b>'+t+"</b><span>"+s+"</span></div>";
const estado=f=>["timbrada"].includes(f.estado)?["Timbrada","v"]:f.estado==="cancelada"?["Cancelada","r"]:f.estado==="cancelacion_pendiente"?["Por cancelar","a"]:f.trabajando?["Timbrando","i"]:["En proceso","a"];
function pintaFacturas(){
  const e=O.esc,k=L&&L.mes||{},fs=L&&L.facturas||[],q=(tab==="facturas"&&$("#flnBusca")?$("#flnBusca").value:"").toLowerCase().trim(),v=q?fs.filter(f=>[f.razon,f.rfc,f.folio,f.mesa].join(" ").toLowerCase().includes(q)):fs,enL=O.num(k.en_linea),tot=O.num(k.facturas);
  return '<div class="flnK"><div><small>Últimos 30 días</small><b>'+tot+(tot===1?" factura":" facturas")+"</b><small>"+O.mx(k.importe)+"</small></div><div><small>Sin pasar por caja</small><b>"+(tot?Math.round(enL/tot*100)+"%":"Aún ninguna")+"</b><small>"+(tot?enL+" de "+tot:"Tus clientes las hacen solos")+"</small></div></div>"+
   '<input id="flnBusca" type="search" placeholder="Nombre, RFC o folio" aria-label="Buscar factura" value="'+e(q)+'">'+
   (v.length?'<ul class="flnL">'+v.slice(0,60).map(f=>{const [t,c]=estado(f);return '<li><div class="flnT"><b>'+e(f.razon||"")+"</b><small>"+e([O.folio(f.folio),f.mesa,f.en_linea?"En línea":"En caja"].filter(Boolean).join(" · "))+"</small>"+(f.error&&!["timbrada","cancelada"].includes(f.estado)&&!f.trabajando?'<small class="flnOjo">'+e(llano(f.error))+"</small>":"")+'</div><div class="flnD"><b>'+O.mx(f.total)+'</b><span class="flnE '+c+'">'+t+"</span><small>"+cuando(f.creado)+"</small></div>"+(f.en_linea&&f.codigo&&!["timbrada","cancelada","cancelacion_pendiente"].includes(f.estado)&&!f.trabajando?btn("reintenta",f.codigo,ocupado===f.codigo?"Consultando…":"Reintentar","sm",!!ocupado):"")+"</li>";}).join("")+"</ul>":vacio(q?"Nada con esa búsqueda":"Todavía no hay facturas",q?"Prueba con otro nombre, RFC o folio.":"Aquí aparecen las que hagan tus clientes y las de caja."));
}
function pintaAtender(){const e=O.esc,s=L&&L.solicitudes||[];return s.length?'<ul class="flnL">'+s.map(x=>'<li><div class="flnT"><b>'+e(x.receptor.razon)+"</b><small>"+e(MOTIVO[x.motivo]||"")+" · "+e(O.folio(x.folio))+'</small></div><div class="flnD"><b>'+O.mx(x.total)+"</b><small>"+cuando(x.creado)+"</small></div>"+btn("ver",x.id,"Ver","sm")+"</li>").join("")+"</ul>":vacio("Nadie está esperando","Aquí llegan las que tus clientes no pueden hacer solos.");}
function pintaAjustes(){const f=F,op=(n,A,v)=>'<div class="flnOp" role="group">'+A.map(([k,t])=>'<button type="button" class="btn sm" data-fl="pon" data-n="'+n+'" data-x="'+k+'" aria-pressed="'+(k===v)+'"'+(f.puede_editar&&!ocupado?"":" disabled")+">"+t+"</button>").join("")+"</div>",h=O.hoy();
  return (f.falta?'<p class="flnAv">'+FALTA[f.falta]+"</p>":f.prueba?'<p class="flnAv"><b>Tus facturas están en modo prueba.</b> No tienen validez fiscal: úsalo para ver cómo queda, no con clientes de verdad.</p>':"")+
   '<label class="flnSw"><input type="checkbox" data-flc="activa"'+(f.activa?" checked":"")+(f.puede_editar&&!ocupado&&(f.activa||!f.falta)?"":" disabled")+"><span><b>Que mis clientes facturen solos</b><small>"+(f.activa?"Prendido. El código sale en el ticket.":"Apagado. Facturas en caja, como siempre.")+"</small></span></label>"+
   '<div class="flnG"><h3>En qué tickets sale el código</h3>'+op("imprime",IMPR,f.imprime)+'</div><div class="flnG"><h3>Cuántos días tienen</h3><p>Después de eso, te la piden a ti.</p>'+op("plazo",PLAZOS,f.plazo)+'</div><div class="flnG"><h3>Cada cuándo haces tu factura global</h3><p>Es la de público en general. El código se cierra antes, para no facturar dos veces lo mismo. Si no sabes, pregúntale a tu contador.</p>'+op("cierre",CIERRES,f.cierre)+"</div>"+
   '<p class="flnEj">Una cuenta de hoy se puede facturar en línea hasta el <b>'+dia(limite(h,f.plazo,f.cierre))+"</b>."+(f.puede_editar?"":" Sólo el dueño o administrador cambia estos ajustes.")+"</p>";}
function pinta(){
  const host=O&&O.host();if(!host)return;const f=F;host.hidden=!(f&&f.ve);if(host.hidden){host.innerHTML="";return;}
  const foco=document.activeElement&&document.activeElement.id==="flnBusca",n=O.num(L?L.solicitudes.length:f.por_atender);
  const cuerpo=tab==="ajustes"?pintaAjustes():!L?(falla?"":'<p class="flnCarga">Cargando…</p>'):tab==="atender"?pintaAtender():pintaFacturas();
  host.innerHTML='<header><h2>Facturas en línea</h2><span class="hint">'+(f.activa?(f.prueba?"modo prueba":"prendido"):"apagado")+'</span></header><div class="body fln"><div class="flnTabs" role="tablist">'+[["facturas","Facturas",0],["atender","Por atender",n],["ajustes","Ajustes",0]].map(([k,t,c])=>'<button type="button" role="tab" data-fl="tab" data-x="'+k+'" aria-selected="'+(k===tab)+'">'+t+(c?" <i>"+c+"</i>":"")+"</button>").join("")+"</div>"+(falla?'<p class="flnAv">'+O.esc(falla)+" "+btn("otra","","Actualizar","sm")+"</p>":"")+cuerpo+"</div>";
  if(foco){const i=$("#flnBusca");if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length);}}
}
/* ---- hojas ---- */
function hoja(t,cuerpo,botones){let m=$("#modalLinea");if(!m){m=document.createElement("div");m.className="modal";m.id="modalLinea";m.setAttribute("role","dialog");m.setAttribute("aria-modal","true");m.setAttribute("aria-labelledby","flnTit");document.body.append(m);m.addEventListener("keydown",e=>{if(e.key==="Escape")cierra();});}
  m.innerHTML='<div class="card flnHoja"><header><h2 id="flnTit">'+O.esc(t)+'</h2></header><div class="body">'+cuerpo+'</div><div class="flnPie">'+botones.map(([a,x,c])=>btn(a,"",x,c)).join("")+"</div></div>";m.hidden=false;const b=$(".flnPie .btn:last-child",m);if(b)b.focus();}
const cierra=()=>{const m=$("#modalLinea");if(m)m.hidden=true;abierta="";};
function ver(id,nota){const s=(L&&L.solicitudes||[]).find(x=>x.id===id);if(!s)return cierra();abierta=id;const e=O.esc,r=s.receptor,d=(a,b)=>"<div><dt>"+a+"</dt><dd>"+e(b)+"</dd></div>";
  hoja(r.razon,(nota?'<p class="flnAv r">'+nota+"</p>":"")+(s.motivo==="global"?'<p class="flnAv"><b>Este consumo ya entró en tu factura global.</b> Antes de hacer ésta: cancela la global con el motivo 04, hazla otra vez sin esta venta de '+O.mx(s.total)+" y después haz la del cliente. Revísalo con tu contador.</p>":s.motivo==="anio"?'<p class="flnAv"><b>La venta es de otro año.</b> Pregúntale a tu contador antes de hacerla.</p>':s.detalle&&["falla","restaurante"].includes(s.motivo)?'<p class="flnAv">'+e(({plan:"Tu suscripción estaba vencida.",prueba:"Tu cuenta estaba en prueba.",sellos:"Faltaban tus sellos.",sellos_vencidos:"Tus sellos estaban vencidos."})[s.detalle]||llano(s.detalle))+"</p>":"")+
   '<dl class="flnDl">'+d("RFC",r.rfc)+d("Código postal",r.cp)+d("Régimen",conNombre(r.regimen,REG))+d("Uso",conNombre(r.uso,USO))+d("Mandar a",s.contacto||"No dejó correo")+d("Cuenta",O.folio(s.folio)+(s.fecha?" · "+dia(s.fecha):""))+'<div class="g"><dt>Total</dt><dd>'+O.mx(s.total)+"</dd></div></dl>",[["descarta","Quitar de la lista",""],["cierra","Cerrar",""],["hazla",ocupado===id?"Timbrando…":"Hacer la factura","primary"]]);}
const A={
  tab:x=>{tab=x;pinta();if(!L)trae();},otra:()=>trae(),cierra,imprime:()=>{const f=vista&&O.imprime(vista);cierra();if(f)f();},ver:x=>ver(x),
  pon:async(x,b)=>{const n=b.dataset.n;if(ocupado||F[n]===x)return;ocupado=n;pinta();try{guarda(await rpc("factura_linea_guarda",{p_cuenta:O.cuenta(),p_ajustes:{[n]:x}}));}catch(e){O.toast(e.message);}ocupado="";pinta();},
  activa:async v=>{if(ocupado)return;ocupado="activa";pinta();try{guarda(await rpc("factura_linea_guarda",{p_cuenta:O.cuenta(),p_ajustes:{activa:v}}));if(v)cargaQr().catch(()=>{});O.toast(v?"Listo. Los tickets que cobres desde ahora llevan el código.":"Apagado. Los tickets ya no llevan código.");}catch(e){O.toast(e.message);}ocupado="";pinta();},
  reintenta:async x=>{if(ocupado)return;ocupado=x;pinta();try{const r=await servidor("reintentar",{codigo:x});O.toast(r.estado==="facturada"?"Ya salió la factura":r.estado==="datos"?"El SAT no aceptó los datos del cliente. No se timbró: puede volver a intentar con su ticket.":r.error?llano(r.error):"Sigue en proceso. Intenta más tarde.");}catch(e){O.toast(e.message);}ocupado="";await trae();},
  hazla:async()=>{const id=abierta,s=(L&&L.solicitudes||[]).find(x=>x.id===id);if(!s||ocupado)return;ocupado=id;ver(id);document.querySelectorAll("#modalLinea .btn").forEach(b=>{b.disabled=true;});let nota="";
    try{const r=await servidor("atender",{codigo:s.codigo,solicitud:id});if(r.estado==="facturada"){O.toast("Factura hecha"+(s.contacto&&/@/.test(s.contacto)&&!F.prueba?" y enviada a "+s.contacto:""));ocupado="";cierra();return trae();}
      nota=r.estado==="datos"&&r.campos&&r.campos.length?"El SAT no aceptó "+r.campos.map(c=>CAMPO[c]).join(" y ")+". Pídele al cliente que lo revise en su constancia. No se timbró nada.":O.esc(r.error?llano(r.error):(r.estado==="proceso"?"Quedó en proceso. La ves en Facturas.":"No se pudo hacer. Actualiza la lista."));}
    catch(e){nota=O.esc(e.message);}ocupado="";await trae();ver(id,nota);},
  descarta:async()=>{const id=abierta;if(!id||ocupado||!confirm("¿Quitar esta solicitud? El cliente ya no la va a recibir por aquí."))return;try{await rpc("factura_linea_atiende",{p_cuenta:O.cuenta(),p_id:id,p_estado:"descartada"});}catch(e){O.toast(e.message);}cierra();trae();}
};
document.addEventListener("click",e=>{const b=e.target.closest("[data-fl]");if(b&&!b.disabled&&A[b.dataset.fl])A[b.dataset.fl](b.dataset.x||"",b);});
document.addEventListener("change",e=>{if(e.target.dataset&&e.target.dataset.flc==="activa")A.activa(e.target.checked);});
document.addEventListener("input",e=>{if(e.target.id==="flnBusca")pinta();});
function inicia(o){O=o;F=lee();pinta();let n=0;const va=()=>{if(O.sb()&&O.cuenta()&&navigator.onLine)refresca();else if(n++<20)setTimeout(va,1500);};va();addEventListener("online",()=>refresca());document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresca();});}
window.NuvoorLinea={inicia,codigo,control,limite,deCuenta,sePide,html,renglones,png,muestra,cargaQr,abre:()=>{pinta();if(Date.now()-visto<20000)return;visto=Date.now();refresca().then(trae);},ficha:()=>F};
})();
