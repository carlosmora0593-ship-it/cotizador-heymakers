/* Nuvoor Imprenta · vista nueva: el puente con el cotizador.

   La vista nueva vive en su propia página (imprenta/index.html) y se abre encima de la de siempre.
   No tiene datos ni cuentas propias: lee y cambia, a través de este archivo, los mismos que usa el
   cotizador (cat, P, guardadas, ventas, clientes, equipo) y guarda por el mismo camino.
   Se carga después del cotizador porque usa sus funciones y sus variables. */
(function(){
"use strict";
try{ localStorage.removeItem("nuvoor_imprenta_vista"); }catch(e){}      /* 29 dic 2026: ya nadie se queda con la pantalla de antes */
let deTaller = false;                    /* sólo para las pruebas: deja ver el cotizador de abajo */
let marco = null, dentro = null, enEspera = null, tab0 = "";

/* ---------- las cuentas del cotizador, tal cual ---------- */
const NIM = {
  pon(){}, usa(q, fn){ const antes = cot; cot = q; try{ return fn(); } finally { cot = antes; } },
  defaults, defaultParams, icMigra, mx, num, uid, hoyISO, horaAhora, iso, CHECKS, ESTATUS, ROLES, PRIORIDADES, REGIMENES, USOS_CFDI, FORMAS_SAT, ESTADO_REQ, CAMPOS_ITEM,
  nuevaCot, calcDe, calcUno, ajFoto, conAj, sincronizaArmado, armadoDe, piezasDe, svcDe, svcsParaTecnica, svcDeApp, escalaDe, sumaTallas, usaTallas, llevaTallas, llevaColores, coloresDe,
  itemsDe, itemDeCot, guardaItemActivo, nombreItem, descripcionCot, partidasDeCot, cantConUnidad, consumoDe, mueveInsumo, insumoDe, svDescuentaServicios,
  saldoDe, creditoDe, puedeFacturar, autorizacionVigente, plazoDeCliente, ventasDeCliente, vencidaDe, diasDe, textoCobro, facturaDe, baseComision,
  estadoCot, estadoDiseno, opEmpezada, faltaPara, limiteEntrega, mensajeListo, siguienteFolio, folioNuevo, serieFolio, abrevUni: u => u === "m2" ? "m²" : u === "ml" ? "m" : u,
  cv2Ubicaciones, cv2TamPorUbi, svCat, svProd, svSecDe, svStDefault, svNormaliza, svGruposVis, svOpsVis, svCalc, svDetalle, svDesc, svNom, svTramoDe, svConsumoServicio, svCantTxt, svIco, svDefs, svRigidos, svMatSel,
  svArmable, svBaseDe, svCongela, svCostoMaq, svFmtRollo, svInvDe, svLamina, svMaquina, svMejorRollo, svNoCabe, svResumen, svRollos, svCobroNuevo, svConRollo, svN4
};

/* las del negocio: ventas, horas, nómina, costos y compras */
NIM.NEG = {
  partidasDe, rango, etiquetaRango, etMes, estadoDe, horasTxt, horasDec, turnosDe, minutosDia, eventosDe, estaDentro, desdeHace, minutosDe, MODOS_PAGO, DIAS_SEM, 
  horarioDe, retardosDe, descuentoDe, minutosTxt, rangoNomina, etiquetaNomina, renglonNomina, renglonesDelPeriodo, nominaCerradaDe, llaveNomina, salarioDiario, 
  salarioHora, trabajoDe, normalizaCalc, calcCostos, cpFalta, cpTotales, cpConsumo, cpAncho, cpAlto, cpArt, cpSvc, cpTec, cpTam, cpFijos, TIPOS_MAQ, nuevaMaquina, 
  desgloseMaq, maquinas, maqDe, tarifaKwh, CP_TITULOS, provDe, faltaDe, faltantesDe, completaReq, tieneFactura, anulada, puedeEditarReq, puedeBorrarReq, 
  totalReq, textoReq, textoReclamo, solicitudes, folioSol, nombreMes, htmlReq, TIPOS_VALE, AYUDA_PANTALLA, PREGUNTAS, PASOS_TOUR, expDe,
  mesMas: (k, d) => { const [y, m] = k.split("-").map(Number), x = new Date(y, m-1+d, 1); return x.getFullYear() + "-" + String(x.getMonth()+1).padStart(2, "0"); },
  ventasTodas: () => ventas
};

/* ---------- guardar ---------- */
const plan = () => { if(window.__exigeVigenciaNuvoor && !window.__exigeVigenciaNuvoor()) throw new Error("Tu plan está suspendido. Actualiza tu pago para guardar cambios."); };
const yaEnNube = new Set();              /* señas de lo que esta sesión ya creó; lo demás se confirma con la nube */
/* Una cotización hecha en la vista nueva: mismo documento y mismos campos que guardaCot(). */
async function guardaCotizacion(rec){
  try{
    plan();
    const doc = () => ({cot:rec, fecha:rec.fecha, cliente:rec.cliente||"", total:num(rec._total)});
    const ref = DB ? DB.collection("cotizaciones").doc(rec.folio) : null;
    /* ya existía: se junta con lo que otro aparato haya cambiado, y si otro la confirmó ya es un pedido y no se encima */
    if(DB && !rec.op && (!rec.nid || yaEnNube.has(rec.nid) || rec.de)){
      const d = await ref.get(), hoy = !d.error && d.exists ? (d.data()||{}).cot : null;
      if(hoy && hoy.op && mismoDoc(hoy, rec)){ ponOrden(copiaDe(hoy)); return {error:"Este pedido ya se confirmó en otro aparato. Lo que cambiaste aquí no se guardó.", cambio:true}; }
      if(hoy && rec.nid && mismoDoc(hoy, rec)) yaEnNube.add(rec.nid);
    }
    delete rec.de;
    /* la primera vez se crea sin encimar: si otro aparato ya usó ese folio, toma el que sigue */
    if(rec.nid && !yaEnNube.has(rec.nid)){
      const antes = rec.folio;
      await apartaFolio("cotizaciones", "cot", rec, doc, f=>guardadas.some(g=>g !== rec && g.folio === f && !mismoDoc(g, rec)), folioNuevo);
      yaEnNube.add(rec.nid);
      if(!DB) lsSet("cots", guardadas);
      if(rec.folio !== antes) return {ok:true, folio:rec.folio, antes};
    } else if(DB){
      await ref.set(doc());
      /* si se juntó con lo que cambió otro aparato, el total es el de la cotización ya junta */
      const t = calcDe(rec); if(Math.abs(num(rec._total) - t.total) > 0.004){ rec._total = t.total; rec._unit = t.precioUnit; await ref.set(doc()); }
    }
    else lsSet("cots", guardadas);
  }catch(e){ return {error: e && e.message && e.code !== "red" ? e.message : "No se guardó en la nube. Revisa tu internet y vuelve a intentarlo."}; }
  return {ok:true};
}
/* La ficha que viaja con la cotización: la misma que arma «Datos del cliente». */
function fichaPara(q){
  const c = clientes.find(x=>x.id === q.clienteId), d = c ? fclDesdeCliente(c) : fclVacia(), f = q.clienteFicha || {};
  if(!c || f.version) FCL_CAMPOS.forEach(k=>{ if(f[k]) d[k] = String(f[k]); });
  d.nombre = q.cliente || d.nombre;
  if(!d.tel && !d.mail && q.contacto) d[/@/.test(q.contacto) ? "mail" : "tel"] = q.contacto;
  return Object.assign({version:1}, d);
}
/* El archivo se escogió dentro de la vista (otra página): se pasa a uno de aquí para que todo lo reconozca. */
const deAqui = async file => !file || file instanceof File ? file : new File([await file.arrayBuffer()], file.name, {type:file.type, lastModified:file.lastModified});
async function subeImagen(file, clase){
  if(!ASSETS) return {error:"La carga de archivos no está disponible en esta vista"};
  if(!revisaArchivo(file, clase || "diseno")) return {callado:true};
  try{
    file = await deAqui(file);
    const f = await aligera(file), res = await ASSETS.upload(f);
    return {id:res.id, url:res.url, nombre:f.name, tipo:f.type||res.contentType||"", kb:Math.round(f.size/1024)};
  }catch(e){ const c = e && e.code; return {error: c === "not_granted" ? "Falta permiso para guardar archivos" : c === "quota_exceeded" ? "Ya no hay espacio de archivos" : "No se pudo subir el archivo"}; }
}

/* ---------- abrir y cerrar ----------
   La vista va debajo de las ventanas del cotizador (documento, envío, cobro, bloqueo): cuando una
   se abre desde aquí, se ve encima y al cerrarla se sigue donde estaba. */
{ const e = document.createElement("style"); e.textContent = "html.con-vista-nueva{overflow:hidden}html.nvdOn #vistaNueva{top:40px!important;height:calc(100% - 40px)!important}html.con-vista-nueva :is(.mcBar,.mcCajonBarra,.ayudaBtn,#nvNavFondo,nav.tabs,.nbAbajo,#nbNuevo,.armadoTab){visibility:hidden!important}"; document.head.appendChild(e); }
const activa = () => { try{ return giroActual() === "taller" && !deTaller; }catch(e){ return true; } };
const abierta = () => !!marco && !marco.hidden;
const temaClaro = () => { try{ return modoDe(TEMA.preset) === "papel"; }catch(e){ return true; } };
/* Los huecos del teléfono (muesca y barra de inicio) no llegan a una página dentro de otra: se miden aquí. */
function huecos(){
  const d = document.createElement("div"); d.style.cssText = "position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)";
  document.body.appendChild(d); const s = getComputedStyle(d), r = [s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft]; d.remove(); return r;
}
function abre(que){
  if(!activa()) return false;
  if(window.NuvoorVista && NuvoorVista.devuelve) NuvoorVista.devuelve();      /* si había una pieza prestada, regresa a su lugar */
  if(!marco){
    marco = document.createElement("iframe"); marco.id = "vistaNueva"; marco.title = "Nuvoor Imprenta";
    marco.setAttribute("allow", "camera; clipboard-write; geolocation");
    marco.style.cssText = "position:fixed;inset:0;width:100%;height:100%;border:0;z-index:59;background:" + (temaClaro() ? "#f5f7fa" : "#0c1120");
    marco.src = "imprenta/index.html?v=" + encodeURIComponent(window.BUILD || "");
    document.body.appendChild(marco); enEspera = que || {};
  } else { const ya = abierta(); marco.hidden = false; if(dentro) dentro.llega(que || {}, ya); else enEspera = que || {}; }
  document.documentElement.classList.add("con-vista-nueva");
  return true;
}
function cierra(tab){
  if(marco) marco.hidden = true;
  document.documentElement.classList.remove("con-vista-nueva");
  const b = tab && document.querySelector('#tabs [data-tab="' + tab + '"]');
  if(b){ clasico = true; b.click(); clasico = false; }
  try{ renderSaved(); }catch(e){}
}
let clasico = false;
/* pone una sección del cotizador debajo, sin quitar la vista: la usa prestado.js para tomar una pieza */
function detras(tab, fn){ const b = document.querySelector('#tabs [data-tab="' + tab + '"]'); clasico = true; try{ if(b) b.click(); return fn ? fn() : !!b; } finally{ clasico = false; } }
const DE_TAB = {inicio:["hoy"], mos:["vender"], sav:["pedidos"], pro:["taller"], dis:["diseno"], cli:["clientes"], caj:["dinero",{t:"caja"}], ven:["dinero",{t:"ventas"}], inv:["materiales",{t:"inventario"}], com:["materiales",{t:"compras"}], val:["materiales",{t:"vales"}], asi:["equipo",{t:"asistencia"}], nom:["equipo",{t:"nomina"}], cat:["catalogo",{t:"art"}], arc:["archivo",{}], set:["ajustes",{}]};
/* «Cotizar» abre la vista nueva; una orden ya confirmada se abre en su pedido. */
document.addEventListener("click", e=>{
  const o = !clasico && activa() && e.target.closest && e.target.closest(Object.keys(DE_TAB).map(t=>'#tabs [data-tab="'+t+'"]').join());
  if(o){ e.preventDefault(); e.stopImmediatePropagation(); const d = DE_TAB[o.dataset.tab]; abre({vista:d[0], p:d[1]}); return; }
  const t = !clasico && activa() && e.target.closest && e.target.closest('#tabs [data-tab="cot"]'); if(!t || !puedeCotizar()) return;
  const q = cot && cot.folio && guardadas.find(g=>g.folio === cot.folio);      /* lo que se acaba de abrir desde Pedidos */
  if(q && !e.isTrusted && (q.estado === "confirmada" || q.estado === "cancelada")){ e.preventDefault(); e.stopImmediatePropagation(); abre({vista:"pedido", p:{f:q.folio}}); return; }
  e.preventDefault(); e.stopImmediatePropagation();
  abre(q && !e.isTrusted ? {cot:q.folio} : {nueva:true});
}, true);

let oidos = null;                       /* mientras un paso del pedido corre, sus avisos se leen aquí para saber qué pasó */
/* Los avisos del cotizador se ven en la vista que está al frente. */
const toast0 = window.toast;
window.toast = function(t){ if(oidos){ oidos.push(String(t)); return; } if(abierta() && dentro) dentro.toast(t); else return toast0.apply(this, arguments); };
/* Lo que cambió en otro aparato también se pinta en la vista nueva. */
const repinta0 = window.cfgRepinta;
if(typeof repinta0 === "function") window.cfgRepinta = function(){ const r = repinta0.apply(this, arguments); if(abierta() && dentro) dentro.cambio(); return r; };

/* ---------- el pedido: cada paso lo hace la función de siempre ----------
   Aquí sólo se le ponen los datos que la vista nueva ya pidió y se devuelve qué pasó. Va de uno en uno:
   dos toques seguidos no cobran ni confirman dos veces. */
let turno = Promise.resolve();
const enFila = fn => { const r = turno.then(fn, fn); turno = r.catch(()=>{}); return r; };
async function oye(fn){ window.__ordenRegreso = null; const antes = oidos, dicho = oidos = []; try{ await fn(dicho); return {dicho}; }catch(e){ return {dicho, error:(e && e.message) || "No se pudo. Vuelve a intentarlo."}; } finally{ oidos = antes; } }
const ultimo = (r, si) => r.error || r.dicho[r.dicho.length-1] || si;
const orden = folio => guardadas.find(g=>g.folio === folio) || null, venta = folio => ventas.find(v=>v.folio === folio) || null, copiaDe = x => JSON.parse(JSON.stringify(x));
const pendiente = folio => !!(dentro && dentro.pendiente && dentro.pendiente(folio));
/* Antes de tocar algo se mira cómo está en la nube: otro aparato pudo moverlo hace un momento. */
async function ordenAlDia(folio){
  if(!DB || pendiente(folio)) return orden(folio);
  try{ const d = await DB.collection("cotizaciones").doc(folio).get(), q = !d.error && d.exists ? (d.data()||{}).cot : null; if(q) ponOrden(copiaDe(q)); }catch(e){}
  return orden(folio);
}
function ponOrden(q){ if(window.__apuntaVisto) window.__apuntaVisto(q); const i = guardadas.findIndex(g=>g.folio === q.folio); if(i < 0){ guardadas.push(q); return true; } if(JSON.stringify(guardadas[i]) === JSON.stringify(q)) return false; guardadas[i] = q; return true; }
async function ventaAlDia(folio){
  if(!DB || colaVentas().some(x=>x.venta.folio === folio)) return venta(folio);
  try{ const d = await DB.collection("ventas").doc(folio).get(), v = !d.error && d.exists ? (d.data()||{}).venta : null; if(v) ponVenta(copiaDe(v)); }catch(e){}
  return venta(folio);
}
function ponVenta(v){ const i = ventas.findIndex(k=>k.folio === v.folio); if(i < 0){ ventas.push(v); return true; } if(JSON.stringify(ventas[i]) === JSON.stringify(v)) return false; ventas[i] = v; return true; }
/* Lo que hicieron los otros aparatos, sin encimar lo que aquí falta por subir. */
let trayendo = false;
async function traeCambios(){
  if(!DB || trayendo || window.__cargaLista === false) return false; trayendo = true; let algo = false;
  try{
    const [q, v] = await Promise.all(["cotizaciones","ventas"].map(c=>DB.collection(c).orderBy("actualizado","desc").limit(60).get()));
    if(!q.error) q.docs.forEach(d=>{ const g = (d.data()||{}).cot; if(g && g.folio && !pendiente(g.folio) && ponOrden(copiaDe(g))) algo = true; });
    if(!v.error){ const cola = new Set(colaVentas().map(x=>x.venta.folio)); v.docs.forEach(d=>{ const x = (d.data()||{}).venta; if(x && x.folio && !cola.has(x.folio) && ponVenta(copiaDe(x))) algo = true; }); }
  }catch(e){}
  trayendo = false; if(algo && abierta() && dentro) dentro.cambio(); return algo;
}
setInterval(()=>{ if(abierta() && !document.hidden) traeCambios(); }, 25000);
document.addEventListener("visibilitychange", ()=>{ if(!document.hidden && abierta()) traeCambios(); });
/* Hace algo con una cotización puesta en la pantalla de siempre y deja la que estaba, con su borrador. */
async function enPantalla(g, fn){
  const antes = cot, borr = lsGet("borrador", null);
  try{ cot = copiaDe(g); normalizaItems(cot); renderCot(); return await fn(); }
  finally{
    const u = antes && orden(antes.folio); cot = antes && antes.folio === g.folio && u ? normalizaItems(copiaDe(u)) : antes;
    try{ renderCot(); }catch(e){} try{ clearTimeout(borradorReloj); if(borr) lsSet("borrador", borr); else localStorage.removeItem(LS+"_borrador"); }catch(e){}
  }
}
const pedido = {
  confirma: (folio, pago) => enFila(async ()=>{
    const g = await ordenAlDia(folio); if(!g) return {error:"No encuentro esa cotización"};
    if(g.estado === "confirmada") return {error:"Este pedido ya se confirmó desde otro equipo", cambio:true};
    const r = await enPantalla(g, ()=>{
      cot.pago = {tipo:pago.tipo, monto:pago.tipo === "credito" ? 0 : Math.round(num(pago.monto)*100)/100, forma:pago.tipo === "credito" ? "Crédito" : pago.forma,
                  factura:pago.factura ? copiaDe(pago.factura) : null, fecha:hoyISO(), hora:horaAhora(), registrado:false};
      cot._pagoListo = true; return oye(()=>confirmaPedido(true));
    });
    const h = orden(folio), v = venta(folio); if(!h || h.estado !== "confirmada" || !h.op) return {error:ultimo(r, "No se pudo confirmar")};
    const m = r.dicho.join(" ").match(/sin material: ([^·]+)$/), bajo = ((h.op.salidas||{}).arts||[]).map(x=>(cat.articulos||[]).find(a=>a.id === x.id)).filter(a=>a && num(a.existencia) < 0).map(a=>a.nombre);
    return {ok:true, g:h, v, cortos:[...new Set(bajo.concat(m ? m[1].split(", ") : []))]};
  }),
  /* el pedido no vuelve a cotización: se queda cancelado, con su folio y su motivo (cancelar-pedido.js) */
  cancela: (folio, d) => enFila(async ()=>{ const g = await ordenAlDia(folio); if(!g || !g.op) return {error:"Este pedido cambió en otro equipo", cambio:true}; await ventaAlDia(folio); let x; await oye(async ()=>{ x = await NuvoorCancela.cancela(orden(folio), d || {}); }); if(x && x.cot) ponOrden(x.cot); return x || {error:"No se pudo cancelar. Vuelve a intentarlo."}; }),
  cancelaPide: folio => ({usado:NuvoorCancela.gastado(orden(folio)||{}), pin:NuvoorCancela.pidePin(), nombres:NuvoorCancela.nombres(), pagos:NuvoorCancela.pagos(venta(folio)), formas:NuvoorCancela.formas, cerrada:NuvoorCancela.cajaCerrada()}),
  puedeDevolver: () => NuvoorCancela.puedeDevolver(), pagosDe: v => NuvoorCancela.pagos(v), devueltoDe: v => NuvoorCancela.devuelto(v),
  devuelve: (folio, d) => enFila(async ()=>{ const g = await ordenAlDia(folio); if(!g || !g.op) return {error:"Este pedido cambió en otro equipo", cambio:true}; await ventaAlDia(folio); let x; await oye(async ()=>{ x = await NuvoorCancela.devuelve(orden(folio), d || {}); }); if(x && x.cot) ponOrden(x.cot); return x || {error:"No se pudo registrar. Vuelve a intentarlo."}; }),
  cobra: (folio, monto, forma) => enFila(async ()=>{
    const v0 = await ventaAlDia(folio); if(!v0) return {error:"Todavía no hay venta de este pedido"}; if(num(monto) > saldoDe(v0) + 0.004) return {error:"Es más de lo que debe: faltan " + mx(saldoDe(v0)), cambio:true};
    const antes = num(v0.recibido); abonando = folio; $("#ab_monto").value = monto; $("#ab_fecha").value = hoyISO(); $("#ab_pago").value = forma;
    const r = await oye(()=>registraAbono()), v = venta(folio); abonando = null; $("#modalAbono").hidden = true;
    return v && num(v.recibido) > antes ? {ok:true, queda:saldoDe(v), sinSubir:colaVentas().some(x=>x.venta.folio === folio)} : {error:ultimo(r, "No se pudo registrar el pago")};
  }),
  entrega: (folio, quien, nota, fotos) => enFila(async ()=>{
    const g = await ordenAlDia(folio); await ventaAlDia(folio); if(!puedeEntregar()) return {error:"La entrega la confirma Ventas"}; if(!listaParaEntregar(g)) return {error:"Todavía no está lista para entregar", cambio:true};
    entregando = folio; entFotos = fotos.slice(); $("#enQuien").value = quien; $("#enNota").value = nota||""; $("#enFecha").value = hoyISO();
    const r = await oye(()=>cierraEntrega()), h = orden(folio); entregando = null; entFotos = []; $("#modalEntrega").hidden = true;
    return h.op.estatus === "Entregada" ? fin(folio, r) : {error:ultimo(r, "No se pudo registrar la entrega")};
  }),
  estatus: (folio, est, motivo) => enFila(async ()=>{ const g = await ordenAlDia(folio); if(!g || !g.op) return {error:"Este pedido cambió en otro equipo", cambio:true}; const r = await oye(async ()=>{ await cambiaEstatus(folio, est, true); if(motivo){ await agregaNota(folio, "Se detuvo: " + motivo + "."); if(rolActual() === "admin") await guardaAdmin(folio, {alerta:motivo, alertaFecha:hoyISO()+" "+horaAhora(), alertaPor:usuarioActual().nombre||"Administración"}); } }); return fin(folio, r); }),
  /* s: lo que regresó subeArte. El archivo sube antes de formarse, para no detener cobros ni ventas mientras tanto. */
  arte: (folio, appId, s) => enFila(async ()=>{ await ordenAlDia(folio); if(!ASSETS) return {error:"La carga de archivos necesita permiso de edición"}; const a = appsDelPedido(orden(folio)).find(x=>x.id === appId), v = a && a.art && a.art.id; const r = await oye(()=>reemplazaDiseno(folio, appId, null, s.art)), b = appsDelPedido(orden(folio)).find(x=>x.id === appId); return b && b.art && b.art.id !== v ? fin(folio, r) : {error:ultimo(r, "No se pudo subir el archivo")}; }),
  revisado: (folio, appId, ok) => enFila(async ()=>{ await ordenAlDia(folio); return fin(folio, await oye(()=>marcaRevisado(folio, appId, ok))); }),
  /* el arte de un servicio de impresión: se sube, se le hace su pre prensa o se marca que no lleva */
  arteSv: (folio, appId, s) => enFila(async ()=>{ const g = await ordenAlDia(folio); if(!g || !g.op) return {error:"Este pedido cambió en otro equipo", cambio:true}; NuvoorArteSvc.materializa(g); const x = NuvoorArteSvc.uno(g, appId); if(!x) return {error:"Este pedido cambió en otro equipo", cambio:true};
    const a = x.a, antes = a.art, dos = NuvoorArteSvc.caras(x.svc).length > 1; a.art = NuvoorArteSvc.sigueDe(s.art, antes); delete a.no; if(antes) g.op.archivosCambiados = true;
    const y = s.vuelta && dos && a.sv === "f" && NuvoorArteSvc.lista(g).find(z=>z.k === x.k && z.a.sv === "v" && !z.a.art && !z.a.no); if(y) y.a.art = s.vuelta;      /* un PDF de dos páginas trae frente y vuelta */
    NuvoorArteSvc.materializa(g); NuvoorArteSvc.nombra(a, x.svc, a.sv, dos); if(y) NuvoorArteSvc.nombra(y.a, x.svc, "v", dos);
    quitaLiberacion(g, "se cambió el archivo de " + a.ubic); anotaSv(g, s.pagina ? "En " + a.ubic + " ahora va la página " + s.art.pdf.pag + " de " + s.art.nombre + "." : antes ? "Se cambió el archivo de " + a.ubic + ": ahora es " + s.art.nombre + " (versión " + s.art.version + "). El anterior era " + antes.nombre + "." : "Se cargó el archivo de " + a.ubic + ": " + s.art.nombre + (y ? ", con la vuelta en su segunda página" : "") + "."); return fin(folio, await oye(()=>guardaOrden(folio))); }),
  preprensa: (folio, appId, pp, med, px) => enFila(async ()=>{ const g = await ordenAlDia(folio); if(!g || !g.op) return {error:"Este pedido cambió en otro equipo", cambio:true}; NuvoorArteSvc.materializa(g); const x = NuvoorArteSvc.uno(g, appId), a = x && x.a; if(!a || !a.art || a.art.id !== pp.art) return {error:"Alguien cambió ese archivo. Revísalo otra vez.", cambio:true};
    if(med) a.med = med; if(px && !a.art.px) a.art.px = px; const vta = pp.tipo === "cuadernillo" && NuvoorArteSvc.lista(g).find(z=>z.k === x.k && z.a.sv === "v" && !z.a.no); if(vta){ vta.a.no = true; anotaSv(g, "La vuelta va dentro del cuadernillo."); } if(!pp.directo){ a.ancho = pp.w; a.alto = pp.h; } const q = Object.assign({}, pp, {quien:usuarioActual().nombre||"", fecha:hoyISO()+" "+horaAhora()}); delete q.w; delete q.h; a.pp = q; a.art.ok = true; a.art.revisoQuien = q.quien;
    anotaSv(g, "Pre prensa lista de " + a.ubic + ": " + NuvoorArteSvc.dice(a, q, NuvoorArteSvc.arma(x.svc, a, q)) + "."); return fin(folio, await oye(()=>guardaOrden(folio))); }),
  noLleva: (folio, appId, si) => enFila(async ()=>{ const g = await ordenAlDia(folio); if(!g || !g.op) return {error:"Este pedido cambió en otro equipo", cambio:true}; NuvoorArteSvc.materializa(g); const x = NuvoorArteSvc.uno(g, appId); if(!x) return {error:"Este pedido cambió en otro equipo", cambio:true}; if(si) x.a.no = true; else delete x.a.no;
    if(!si) quitaLiberacion(g, x.a.ubic + " sí lleva diseño"); anotaSv(g, x.a.ubic + (si ? " no lleva diseño." : " sí lleva diseño.")); return fin(folio, await oye(()=>guardaOrden(folio))); }),
  /* el visto bueno del cliente, de una pieza o de todas: k = 'pide' (ya se le mandó), 'si', 'cambios' o 'sin' (se libera sin él) */
  visto: (folio, ids, v) => enFila(async ()=>{ const g = await ordenAlDia(folio); if(!g || !g.op) return {error:"Este pedido cambió en otro equipo", cambio:true}; NuvoorArteSvc.materializa(g); const L = NuvoorArteSvc.lista(g).filter(x=>!x.a.no && x.a.art && (!ids || ids.includes(x.a.id))); if(!L.length) return {error:"Este pedido cambió en otro equipo", cambio:true};
    const y = usuarioActual().nombre||"", q = String(v.quien||"").trim(), d = NuvoorArteSvc.junta(L.map(x=>x.a)), nt = String(v.nota||"").trim(); L.forEach(x=>{ const a = x.a, o = {k:v.k, f:NuvoorArteSvc.firma(x), por:y, fecha:hoyISO()+" "+horaAhora()}; if(q) o.quien = q; if(v.medio) o.medio = v.medio; if(nt) o.nota = nt; if(v.ev) o.ev = v.ev; a.ap = o; if(v.k === "cambios") a.art.ok = false; });
    if(v.k === "cambios") quitaLiberacion(g, "el cliente pidió cambios en " + d);
    anotaSv(g, v.k === "si" ? (q || "El cliente") + " dio el visto bueno de " + d + (v.medio ? " (" + v.medio.replace(/^[ELC]/, c=>c.toLowerCase()) + ")" : "") + (v.ev ? ", con su comprobante" : "") + "." + (nt ? " " + nt : "") : v.k === "cambios" ? (q || "El cliente") + " pidió cambios en " + d + ": " + (nt || "sin detalle") + "." : v.k === "pide" ? "Se le mandó al cliente " + d + " para que lo autorice" + (v.medio ? " (" + v.medio.replace(/^[ELC]/, c=>c.toLowerCase()) + ")" : "") + "." : "Se libera " + d + " sin el visto bueno del cliente." + (nt ? " " + nt : ""));
    return fin(folio, await oye(()=>guardaOrden(folio))); }),
  libera: folio => enFila(async ()=>{ const g = await ordenAlDia(folio), era = estadoDiseno(g) === "liberado", r = await oye(()=>liberaDiseno(folio, true)), es = estadoDiseno(orden(folio)) === "liberado"; return es === era ? {error:ultimo(r, "No se pudo liberar"), cambio:true} : Object.assign(await fin(folio, r), {quito:era}); }),
  nota: (folio, t) => enFila(async ()=>{ await ordenAlDia(folio); return fin(folio, await oye(()=>agregaNota(folio, t))); }),
  admin: (folio, c) => enFila(async ()=>{ await ordenAlDia(folio); return fin(folio, await oye(()=>guardaAdmin(folio, c))); }),
  revisa: (folio, i, si) => enFila(async ()=>{ const g = await ordenAlDia(folio); (g.checklist = g.checklist||{})[i] = !!si; return fin(folio, await oye(()=>guardaOrden(folio))); }),
  papel: (folio, clase, file) => enFila(async ()=>{ file = await deAqui(file); await ordenAlDia(folio); const k = ((orden(folio).op||{}).docs||[]).length; claseSubiendo = clase; const r = await oye(()=>subeDocPedido(folio, file)); return ((orden(folio).op||{}).docs||[]).length > k ? fin(folio, r) : {error:ultimo(r, "No se pudo subir el documento")}; }),
  quitaPapel: (folio, id) => enFila(async ()=>{ const g = await ordenAlDia(folio); g.op.docs = (g.op.docs||[]).filter(d=>d.id !== id); return fin(folio, await oye(()=>guardaOrden(folio))); }),
  /* el mensaje y a dónde va, con las mismas reglas de «Avisar al cliente» */
  aviso(folio){ const g = orden(folio), c = clientes.find(x=>x.id === g.clienteId), tel = c ? c.tel : (/@/.test(g.contacto||"") ? "" : g.contacto), mail = (c && c.mail) || (/@/.test(g.contacto||"") ? g.contacto : ""); return {texto:mensajeListo(g, "entrega"), tel:tel||"", wa:telWhats(tel), mail:mail||""}; },
  /* abre WhatsApp o el correo con el mensaje escrito (va antes que nada: el navegador sólo lo deja en el toque) y lo anota */
  avisa(folio, medio, texto){
    const g = orden(folio), d = pedido.aviso(folio), url = medio === "WhatsApp" ? "https://wa.me/" + d.wa + "?text=" + encodeURIComponent(texto) : "mailto:" + encodeURIComponent(d.mail) + "?subject=" + encodeURIComponent("Su pedido " + g.op.folio + " de " + (P.empresa.nombre||"")) + "&body=" + encodeURIComponent(texto);
    const abrio = abreLink(url); if(!abrio && navigator.clipboard) navigator.clipboard.writeText(texto).catch(()=>{});
    return enFila(async ()=>{ await ordenAlDia(folio); return Object.assign(await fin(folio, await oye(()=>notaAviso(folio, medio))), {abrio}); });
  },
  avisado: (folio, medio) => enFila(async ()=>{ await ordenAlDia(folio); return fin(folio, await oye(()=>notaAviso(folio, medio))); }),
  pliego: {
    aplica: g => !!(window.NuvoorPliegoDis && NuvoorPliegoDis.aplica(g)), estado: g => NuvoorPliegoDis.estadoPliego(g), fila: g => NuvoorPliegoDis._x.filaDe(g), cotizadoCm: g => NuvoorPliegoDis._x.cotizadoCm(g),
    /* mueve una copia y prueba: si se encima, se sale o alarga el pliego, no se mueve */
    async mueve(folio, p, x, y, r, pins0){ const g = orden(folio), X = NuvoorPliegoDis._x, I = NuvoorPliego._int, c = X.copia(g, X.filaDe(g)), M = window.PliegoMotor, h = p.h, base = h.Lv; c.pliegoModo = p.c.pliegoModo; c.giro = p.c.giro; const pins = Object.assign({}, p.c.pliegoPins || {}); if(pins0) Object.assign(pins, pins0); else pins[p.key] = {x, y, r}; c.pliegoPins = pins;
      const ent = await I.armaEntrada(c); ent.st.pins = pins; const t = await I.corre("layout", ent.st, ent.mat, {limiteMs:6000, maxPiezas:2000}); if(!t.ok || t.L.sinPliego) return {no:"No se pudo calcular"}; if(t.L.pinsFallidos) return {no:"Se encima con otra copia o se sale del rollo"}; if(t.L.sinLugar) return {no:"Ya no cabe todo"}; if(t.L.usedCm > base.usedCm + M.CELL + 1e-9) return {no:"Alargaría el pliego"}; return {c, h:await NuvoorPliego._calcula(c)}; },
    async calcula(folio, modo, giro, suelta){ const g = orden(folio), X = NuvoorPliegoDis._x, c = X.copia(g, X.filaDe(g)); if(modo){ c.pliegoModo = modo; c.giro = giro; if(!(g.op.pliego && g.op.pliego.modo === modo && (g.op.pliego.giro||"auto") === giro)) c.pliegoPins = {}; } if(suelta) c.pliegoPins = {}; const h = await NuvoorPliego._calcula(c); return {c, h}; },
    guarda: (folio, c, h) => enFila(async ()=>{ const g = await ordenAlDia(folio); c._g = g; const r = await oye(()=>NuvoorPliegoDis._guardaClon(g, c, h)); return NuvoorPliegoDis.estadoPliego(orden(folio)) === "ok" ? fin(folio, r) : {error:ultimo(r, "No se pudo guardar el pliego")}; }),
    abreProduccion(){ abre({vista:"taller"}); }
  }
};
const anotaSv = (g, texto) => { (g.op.bitacora = g.op.bitacora||[]).push({id:uid(), rol:rolActual(), autor:usuarioActual().nombre||"", fecha:hoyISO(), hora:horaAhora(), texto}); };
const fallo = r => /No se pudo|No se guardó/.test(r.dicho.join(" ")) || !!r.error;
/* No llegó a la nube. Si la nube contesta, no la dejó guardar (permisos del puesto): se regresa a como estaba.
   Si no contesta, es el internet: la orden queda marcada y sube sola al volver la conexión. */
async function fin(folio, r){
  /* a quien no es administrador la pantalla ya le regresó el pedido como estaba: se le dice por qué */
  const n = window.__ordenRegreso; if(n && n.folio === folio){ window.__ordenRegreso = null; return {error:n.t, cambio:true}; }
  if(!fallo(r)) return {ok:true};
  let q = null, hay = false;
  try{ const d = await DB.collection("cotizaciones").doc(folio).get(); if(!d.error){ hay = true; q = d.exists ? (d.data()||{}).cot : null; } }catch(e){}
  if(hay && q){ ponOrden(copiaDe(q)); return {error:"La nube no dejó guardar este cambio con el puesto de " + (ROLES[rolActual()]||{}).nombre + ". Pídeselo a Administración.", cambio:true}; }
  if(dentro && dentro.porSubir) dentro.porSubir(folio);
  return {ok:true, sinSubir:true};
}
/* Cuando se cierra una ventana de siempre que se abrió desde aquí, la vista se vuelve a pintar. */
{ const ojo = new MutationObserver(L=>{ if(abierta() && dentro && L.some(m=>m.target.hidden)) setTimeout(()=>dentro.cambio(), 60); });
  ["modalFactura","modalAbono","modalCobro","modalAProd","docview","visor","modalCheca"].forEach(id=>{ const e = document.getElementById(id); if(e) ojo.observe(e, {attributes:true, attributeFilter:["hidden"]}); }); }

/* Al abrir la app se llega a Hoy, cuando ya cargó el negocio y no hay nada encima (bloqueo, alta, recorrido o aviso de plan).
   Si entra otra persona con su PIN, la vista empieza de nuevo con lo que a ella le toca. */
{ const puerta = $("#acceso"), hay = s => [...document.querySelectorAll(s)].some(e=>!e.hidden && e.offsetParent !== null); let quien = "", llego = false;
  const libre = () => window.__cargaLista === true && !(puerta && !puerta.hidden) && !document.querySelector("#tourCapa:not([hidden])") && !hay("#arranque,.modal");
  const entra = () => { if(llego || abierta() || !activa()) return; if(!libre()) return; let nuevo = false; try{ nuevo = localStorage.getItem("cotizador_tour") !== "1"; }catch(e){}
    /* el recorrido es el de esta vista, y sólo la primera vez de un negocio que empieza */
    if(nuevo){ marcaTourVisto(); nuevo = typeof esPrimeraVez === "function" ? esPrimeraVez() : !guardadas.length; }
    llego = true; quien = usuarioActual().id; abre({vista:"hoy", recorrido:nuevo}); };
  const tour0 = window.abreTour; window.abreTour = function(){ if(!activa()) return tour0.apply(this, arguments); marcaTourVisto(); if(abierta() && dentro && dentro.recorrido) dentro.recorrido(); };
  const reloj = setInterval(()=>{ entra(); if(llego) clearInterval(reloj); }, 500);
  if(puerta) new MutationObserver(()=>{ if(!puerta.hidden){ quien = quien || usuarioActual().id; return; } const y = usuarioActual().id; if(abierta() && dentro){ if(quien && quien !== y) dentro.llega({vista:"hoy"}); else dentro.cambio(); } quien = y; }).observe(puerta, {attributes:true, attributeFilter:["hidden"]}); }

window.NuvoorVista = {
  _interno: {oye, deAqui, cambio: ()=>{ if(abierta() && dentro) dentro.cambio(); }},      /* para puente-dinero.js */
  arteSvc: window.NuvoorArteSvc, prepress: window.NuvoorPrepress, async subeArte(f, o){ return NuvoorArteSvc.sube(await deAqui(f), o); }, otraPagina: (art, p) => NuvoorArteSvc.otraPagina(art, p),
  /* el archivo listo para imprimir de los servicios del pedido */
  async imprimible(folio, id){ const A = NuvoorArteSvc, g = orden(folio); try{ const L = A.lista(g).filter(x=>x.a.sv && !x.a.no && (!id || x.a.id === id)), f = await A.pdf(g, L); if(!f) return {error: L.some(x=>A.hecha(x.a)) ? "Ese archivo se usa como llegó: descárgalo" : "Falta la pre prensa"}; await descargaBlob(f.blob, f.nombre); return f; }catch(e){ console.warn(e); return {error:"No se pudo armar el PDF. Revisa tu internet y vuelve a intentarlo."}; } },
  pedido, notasRapidas: NOTAS_RAPIDAS, traeCambios, estadoDiseno: g => estadoDiseno(g), cajaCerrada: () => crCajaPlan41() && !!cajaDe(hoyISO()).cierre, planFactura: () => planFactura(),
  puedeDiseno: () => !!ASSETS, enlaceDe: async ref => { try{ return ASSETS && ASSETS.url ? await ASSETS.url(ref) : ""; }catch(e){ return ""; } }, archivos: g => archivosDe(g), visor(L, i){ abreVisor(L, i); }, artes(folio){ return zipDisenos(folio); }, expediente(folio){ abreExpPedido(folio); }, baja: (url, n) => descarga(url, n),
  orden(folio){ verOrdenDe(folio); }, notaPdf: folio => NuvoorEnviar.bajaNota(folio), manda(folio, doc){ abreEnviar(folio); if(doc && doc !== "cot") NuvoorEnviar.elige(doc); }, factura(folio){ return abreGeneraFactura(folio); },
  cobroDeSiempre(folio){ const g = orden(folio); if(g) abrirCobro(g); }, evidencia(folio, i){ const g = orden(folio); abreVisor((g.entregaReal.fotos||[]).map(f=>Object.assign({}, f, {ubic:"Evidencia de entrega", folio:(g.op||{}).folio||g.folio})), i||0); },
  png: async folio => { const g = await ordenAlDia(folio), r = await NuvoorPliegoProd._descarga(g); return r || {error:"No se pudo armar el PNG"}; }, avancePng: folio => (NuvoorPliegoProd._trabajos[folio]||{}).texto || "", paraPng: g => !!(window.NuvoorPliegoProd && NuvoorPliegoProd.aplica(g)),
  borra: folio => enFila(async ()=>{ const b = document.createElement("button"); b.dataset.delcot = folio; b.hidden = true; $("#tab-sav").appendChild(b); const g = orden(folio); if(g && g.op){ b.remove(); return {error:"Un pedido con folio no se borra"}; } const r = await oye(async ()=>{ b.click(); }); b.remove(); return orden(folio) ? {error:ultimo(r, "No se pudo borrar")} : {ok:true}; }),
  NIM, V: window.NuvoorVariantes, abre, cierra, abierta, activa, temaClaro, huecos, subeImagen, guardaCotizacion, fichaPara, guardaCliente, guardaOrden,
  usaClasica(si){ deTaller = !!si; const t = document.getElementById("nvTelon"); if(t) t.hidden = !!si; if(si) cierra("cot"); },      /* sólo pruebas */
  /* mandar la hoja de autorización: con el menú del teléfono va adjunta; en la computadora se descarga y se abre el chat o el correo */
  comparte: { liga: b => URL.createObjectURL(b), puede(){ try{ return innerWidth < 1100 && !!navigator.canShare && navigator.canShare({files:[new File([new Blob(["x"])], "x.pdf", {type:"application/pdf"})]}); }catch(e){ return false; } },
    manda(p, texto, medio, d, asunto){ if(NuvoorVista.comparte.puede()){ navigator.share({files:[new File([p.blob], p.nombre, {type:"application/pdf"})], text:texto}).catch(e=>{ if(e && e.name !== "AbortError") descargaBlob(p.blob, p.nombre); }); return; }
      descargaBlob(p.blob, p.nombre); const abrio = abreLink(medio === "WhatsApp" ? "https://wa.me/" + (d.wa||"") + "?text=" + encodeURIComponent(texto) : "mailto:" + encodeURIComponent(d.mail||"") + "?subject=" + encodeURIComponent(asunto) + "&body=" + encodeURIComponent(texto)); if(!abrio && navigator.clipboard) navigator.clipboard.writeText(texto).catch(()=>{}); },
    async guarda(f){ try{ f = await deAqui(f); const m = f.size > 20*1048576 ? "Ese archivo pesa más de 20 MB" : ""; if(m) return {error:m}; const g = /^image\//.test(f.type) ? await aligera(f) : f, o = await NuvoorArchivo.guarda(g); return o ? {id:o.id, url:o.url, nombre:f.name} : {error:"Ya no hay espacio para guardar archivos. Avísale al administrador."}; }catch(e){ return {error:"No se pudo subir el comprobante"}; } } },
  detras,
  /* el plan: lo que dice el aviso de arriba del cotizador, para enseñarlo en la vista */
  avisoPlan(){ const a = $("#avisoPago"), t = $("#avisoPagoTxt"); return a && !a.hidden && t && t.textContent.trim() && !document.body.classList.contains("sin-plan") ? {t:t.textContent.trim(), b:($("#avisoPagoBtn")||{}).textContent || "Ver planes"} : null; },
  irPlan(){ $("#avisoPagoBtn").click(); },
  /* tu sesión */
  sesion(){ const L = $("#btnLab"), S1 = $("#btnSalir"); return {correo:(($("#cuentaMail")||{}).textContent||"").trim(), lab:!!L && !L.hidden, salir:!!S1 && !document.body.classList.contains("sin-sesion"), version:(($("#perfilVersion")||{}).textContent||"").trim()}; },
  abreLab(){ $("#btnLab").click(); }, salir(){ $("#btnSalir").click(); },
  /* cobros hechos sin internet que todavía no suben, y folios que cambiaron al subir */
  porSubir(){ let l = [], o = []; try{ l = DB ? colaVentas() : []; o = DB ? crLee41(crContexto41(), "ventasOtroFolio", []) : []; }catch(e){} return {n:l.length, total:l.reduce((s, x)=> s + num(x.venta.total), 0), red:hayRed(), motivo:colaMem.length ? AVISO_SIN_GUARDAR : colaMotivo || "", otros:o}; },
  subeYa(){ vaciaCola(); }, vistosOtros(){ crGuarda41(crContexto41(), "ventasOtroFolio", []); pintaSinSubir(); },
  /* solicitudes que llegan de Nexus: sólo si hay */
  nexus: { cuantas: () => typeof nexusCotRequests !== "undefined" && CUENTA && nexusCotAccount === CUENTA.id ? nexusCotRequests.filter(r=>!guardadas.some(g=>g.nexusRequestId === r.id)).length : 0, async trae(){ if(typeof nexusCotRefresh !== "function" || !CUENTA) return 0; await nexusCotRefresh(); return NuvoorVista.nexus.cuantas(); }, abre(){ return NuvoorVista.presta("#nexusCotPanel", {t:"Solicitudes de Nexus", s:"Crear borrador las deja en Pedidos, sin confirmar"}); }, async revisa(folio){ const g = orden(folio); await nexusCotReview(folio); return orden(folio) && orden(folio).nexusPricingStatus !== "pending" ? {ok:true} : {callado:true}; } },
  /* la vista avisa cuando ya cargó */
  lista(api){ dentro = api; const q = enEspera; enEspera = null; return q || {}; },
  toca(){ try{ reiniciaInactividad(); }catch(e){} },
  ponTema(claro){ try{ TEMA.preset = claro ? "papel" : "tecno"; guardaTema(); aplicaTema(); }catch(e){ console.warn(e); } },
  persist(){ persist("cat"); },
  ve: s => puedeVer(s) && !(window.__enElPlan && !window.__enElPlan(s)), rol: () => rolActual(), veCostos: () => veCostos(), veDetalle: () => veDetalle(), yo: () => usuarioActual(),
  abierta1: s => svSeccionAbierta(s),
  bloquea(){ bloqueaPantalla(true); },
  envia(folio){ abreEnviar(folio); }, pdf(folio){ descargaCotizacion(folio); },
  pausa(sec){ const z = tpPausa(sec); return z ? TP_MOTIVO[z.motivo] || "Suspendido" : ""; }, tecPausada: t => !!tpTecPausada(t),
  get cat(){ return cat; }, get P(){ return P; }, get cp(){ return CP; },
  get guardadas(){ return guardadas; }, set guardadas(v){ guardadas = v; },
  get ventas(){ return ventas; }, set ventas(v){ ventas = v; },
  get clientes(){ return clientes; }, set clientes(v){ clientes = v; },
  get equipo(){ return equipo; }, set equipo(v){ equipo = v; }
};
})();
