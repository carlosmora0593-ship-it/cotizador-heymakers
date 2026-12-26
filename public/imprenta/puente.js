/* Nuvoor Imprenta · vista nueva: el puente con el cotizador.

   La vista nueva vive en su propia página (imprenta/index.html) y se abre encima de la de siempre.
   No tiene datos ni cuentas propias: lee y cambia, a través de este archivo, los mismos que usa el
   cotizador (cat, P, guardadas, ventas, clientes, equipo) y guarda por el mismo camino.
   Se carga después del cotizador porque usa sus funciones y sus variables. */
(function(){
"use strict";
const LS_VISTA = "nuvoor_imprenta_vista";          /* "clasica" = este aparato se queda con la vista de antes */
let marco = null, dentro = null, enEspera = null, tab0 = "";

/* ---------- las cuentas del cotizador, tal cual ---------- */
const NIM = {
  pon(){}, usa(q, fn){ const antes = cot; cot = q; try{ return fn(); } finally { cot = antes; } },
  defaults, defaultParams, icMigra, mx, num, uid, hoyISO, horaAhora, iso, CHECKS, ESTATUS, ROLES, PRIORIDADES, REGIMENES, USOS_CFDI, FORMAS_SAT, ESTADO_REQ, CAMPOS_ITEM,
  nuevaCot, calcDe, calcUno, sincronizaArmado, armadoDe, piezasDe, svcDe, svcsParaTecnica, svcDeApp, escalaDe, sumaTallas, usaTallas, llevaTallas, llevaColores, coloresDe,
  itemsDe, itemDeCot, guardaItemActivo, nombreItem, descripcionCot, partidasDeCot, cantConUnidad, consumoDe, mueveInsumo, insumoDe, svDescuentaServicios,
  saldoDe, creditoDe, puedeFacturar, autorizacionVigente, plazoDeCliente, ventasDeCliente, vencidaDe, diasDe, textoCobro, facturaDe, baseComision,
  estadoCot, estadoDiseno, opEmpezada, faltaPara, limiteEntrega, mensajeListo, siguienteFolio, folioNuevo, serieFolio, abrevUni: u => u === "m2" ? "m²" : u === "ml" ? "m" : u,
  cv2Ubicaciones, cv2TamPorUbi, svCat, svProd, svSecDe, svStDefault, svNormaliza, svGruposVis, svOpsVis, svCalc, svDetalle, svDesc, svNom, svTramoDe, svConsumoServicio, svCantTxt, svIco, svDefs, svRigidos, svMatSel,
  svArmable, svBaseDe, svCongela, svCostoMaq, svFmtRollo, svInvDe, svLamina, svMaquina, svMejorRollo, svNoCabe, svResumen, svRollos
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
    /* la primera vez se crea sin encimar: si otro aparato ya usó ese folio, toma el que sigue */
    if(rec.nid && !yaEnNube.has(rec.nid)){
      const antes = rec.folio;
      await apartaFolio("cotizaciones", "cot", rec, doc, f=>guardadas.some(g=>g !== rec && g.folio === f && !mismoDoc(g, rec)), folioNuevo);
      yaEnNube.add(rec.nid);
      if(!DB) lsSet("cots", guardadas);
      if(rec.folio !== antes) return {ok:true, folio:rec.folio, antes};
    } else if(DB) await DB.collection("cotizaciones").doc(rec.folio).set(doc());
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
async function subeImagen(file, clase){
  if(!ASSETS) return {error:"La carga de archivos no está disponible en esta vista"};
  if(!revisaArchivo(file, clase || "diseno")) return {callado:true};
  try{
    const f = await aligera(file), res = await ASSETS.upload(f);
    return {id:res.id, url:res.url, nombre:f.name, tipo:f.type||res.contentType||"", kb:Math.round(f.size/1024)};
  }catch(e){ const c = e && e.code; return {error: c === "not_granted" ? "Falta permiso para guardar archivos" : c === "quota_exceeded" ? "Ya no hay espacio de archivos" : "No se pudo subir el archivo"}; }
}

/* ---------- abrir y cerrar ----------
   La vista va debajo de las ventanas del cotizador (documento, envío, cobro, bloqueo): cuando una
   se abre desde aquí, se ve encima y al cerrarla se sigue donde estaba. */
{ const e = document.createElement("style"); e.textContent = "html.con-vista-nueva{overflow:hidden}html.nvdOn #vistaNueva{top:40px!important;height:calc(100% - 40px)!important}html.con-vista-nueva :is(.mcBar,.mcCajonBarra,.ayudaBtn,#nvNavFondo,nav.tabs,.nbAbajo,#nbNuevo,.armadoTab){visibility:hidden!important}"; document.head.appendChild(e); }
const activa = () => { try{ return localStorage.getItem(LS_VISTA) !== "clasica"; }catch(e){ return true; } };
const abierta = () => !!marco && !marco.hidden;
const temaClaro = () => { try{ return modoDe(TEMA.preset) === "papel"; }catch(e){ return true; } };
/* Los huecos del teléfono (muesca y barra de inicio) no llegan a una página dentro de otra: se miden aquí. */
function huecos(){
  const d = document.createElement("div"); d.style.cssText = "position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)";
  document.body.appendChild(d); const s = getComputedStyle(d), r = [s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft]; d.remove(); return r;
}
function abre(que){
  if(!activa()) return false;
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
/* «Cotizar» abre la vista nueva; una orden ya confirmada se sigue abriendo en su pantalla de siempre. */
document.addEventListener("click", e=>{
  const t = !clasico && activa() && e.target.closest && e.target.closest('#tabs [data-tab="cot"]'); if(!t || !puedeCotizar()) return;
  const q = cot && cot.folio && guardadas.find(g=>g.folio === cot.folio);      /* lo que se acaba de abrir desde Pedidos */
  if(q && !e.isTrusted && q.estado === "confirmada") return;
  e.preventDefault(); e.stopImmediatePropagation();
  abre(q && !e.isTrusted ? {cot:q.folio} : {nueva:true});
}, true);

/* Los avisos del cotizador se ven en la vista que está al frente. */
const toast0 = window.toast;
window.toast = function(t){ if(abierta() && dentro) dentro.toast(t); else return toast0.apply(this, arguments); };
/* Lo que cambió en otro aparato también se pinta en la vista nueva. */
const repinta0 = window.cfgRepinta;
if(typeof repinta0 === "function") window.cfgRepinta = function(){ const r = repinta0.apply(this, arguments); if(abierta() && dentro) dentro.cambio(); return r; };

window.NuvoorVista = {
  NIM, V: window.NuvoorVariantes, abre, cierra, abierta, activa, temaClaro, huecos, subeImagen, guardaCotizacion, fichaPara, guardaCliente, guardaOrden,
  usaClasica(si){ try{ if(si) localStorage.setItem(LS_VISTA, "clasica"); else localStorage.removeItem(LS_VISTA); }catch(e){} if(si) cierra("cot"); },
  /* la vista avisa cuando ya cargó */
  lista(api){ dentro = api; const q = enEspera; enEspera = null; return q || {}; },
  toca(){ try{ reiniciaInactividad(); }catch(e){} },
  ponTema(claro){ try{ TEMA.preset = claro ? "papel" : "tecno"; guardaTema(); aplicaTema(); }catch(e){ console.warn(e); } },
  persist(){ persist("cat"); },
  ve: s => puedeVer(s) && !(window.__enElPlan && !window.__enElPlan(s)), rol: () => rolActual(), veCostos: () => veCostos(), veDetalle: () => veDetalle(), yo: () => usuarioActual(),
  abierta1: s => svSeccionAbierta(s),
  /* abre una cotización en la pantalla de siempre; con «confirma» sigue directo a cobrar */
  clasica(folio, confirma){ const g = guardadas.find(x=>x.folio === folio); if(!g) return cierra("sav"); cot = JSON.parse(JSON.stringify(g)); normalizaItems(cot); renderCot(); cierra("cot"); if(confirma) setTimeout(()=>{ const b = $("#btnConfirmar"); if(b) b.click(); }, 60); },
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
