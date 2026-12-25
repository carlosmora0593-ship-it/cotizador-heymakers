/* Nuvoor Lab · Registros nuevos (SQL 74) · 22 dic 2026.
   Cada negocio que nace en Nuvoor queda en avisos_altas y la función aviso-alta le manda un correo a Carlos.
   Esta pantalla enseña la lista, cuántos no ha visto, si el correo salió, y deja mandar un correo de prueba.
   Lee lab_altas_lista(); marca con lab_altas_visto(); reintenta con lab_altas_reintenta();
   prende o apaga con lab_altas_activo(); la prueba llama a la función aviso-alta con la sesión del Lab. */
(function(){
"use strict";
const SISTEMAS = {taller:"Imprenta", restaurant:"Restaurant", tiendita:"Store", salud:"Salud"};
const PLANES = {prueba:"Prueba", basico:"Básico", maker:"Maker", pro:"Pro Multisucursal"};
const S = {datos:null, error:"", cargando:null, msg:"", msgMal:false, ocupado:false};

const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const repinta = () => { if(typeof pinta === "function") pinta(); };
/* Al refrescar en segundo plano sólo se redibuja si estás en esta pantalla; si no, sólo el contador. */
const enAltas = () => { try{ return typeof vista !== "undefined" && vista === "altas"; }catch(_){ return false; } };
const refresca = () => { if(enAltas()) repinta(); else cuenta(); };
const hayCliente = () => { try{ return typeof SB !== "undefined" && SB && typeof SB.rpc === "function"; }catch(_){ return false; } };
const FECHA = new Intl.DateTimeFormat("es-MX", {day:"numeric", month:"short", hour:"numeric", minute:"2-digit", timeZone:"America/Mexico_City"});
const DIA = new Intl.DateTimeFormat("es-MX", {day:"numeric", month:"short", timeZone:"America/Mexico_City"});
const fecha = t => { const d = new Date(t); return isNaN(d) ? "" : FECHA.format(d); };
const dia = t => { const d = new Date(t); return isNaN(d) ? "" : DIA.format(d); };
const sistemas = f => (Array.isArray(f.sistemas) && f.sistemas.length ? f.sistemas : ["taller"]).map(s => SISTEMAS[s] || s);
const plan = f => f.es_prueba || f.plan === "prueba" ? "Prueba" + (f.vence ? " · termina " + dia(f.vence) : "") : (PLANES[f.plan] || f.plan || "Sin plan");
const entrada = f => (f.proveedor === "google" ? "Google" : f.proveedor && f.proveedor !== "email" ? f.proveedor : "Correo") + (f.codigo ? " · código " + f.codigo : "");
const tipo = f => f.por_lab ? "Desde el Lab" : f.usuario_nuevo ? "Usuario nuevo" : f.otros_negocios > 0 ? "Negocio adicional" : "Negocio nuevo";
const hace = t => {
  const m = Math.round((Date.now() - new Date(t)) / 60000);
  if(!(m >= 0)) return "";
  if(m < 1) return "ahora"; if(m < 60) return "hace " + m + " min";
  const h = Math.round(m / 60); if(h < 24) return "hace " + h + (h === 1 ? " hora" : " horas");
  const d = Math.round(h / 24); return "hace " + d + (d === 1 ? " día" : " días");
};

async function carga(){
  if(S.cargando) return S.cargando;
  if(!hayCliente()){ S.error = "conexion"; repinta(); return; }
  S.cargando = (async () => {
    try{
      const {data, error} = await SB.rpc("lab_altas_lista", {p_limite: 60});
      if(error) throw error;
      S.datos = data || {filas:[], sin_ver:0, activo:true}; S.error = "";
    }catch(err){
      S.error = err && err.code === "PGRST202" ? "sql" : err && err.code === "42501" ? "permiso" : "conexion";
    }finally{ S.cargando = null; refresca(); }
  })();
  return S.cargando;
}

async function accion(nombre, args, ok){
  if(S.ocupado || !hayCliente()) return;
  S.ocupado = true; S.msg = ""; repinta();
  try{
    const {data, error} = await SB.rpc(nombre, args || {});
    if(error) throw error;
    S.msg = typeof ok === "function" ? ok(data) : ok; S.msgMal = false;
  }catch(err){ S.msg = "No se pudo: " + ((err && err.message) || "revisa tu conexión."); S.msgMal = true; }
  finally{ S.ocupado = false; await carga(); }
}

async function prueba(){
  if(S.ocupado || !hayCliente() || !SB.functions) return;
  S.ocupado = true; S.msg = "Mandando el correo de prueba…"; S.msgMal = false; repinta();
  try{
    const {data, error} = await SB.functions.invoke("aviso-alta", {body:{prueba:true}});
    if(error) throw error;
    if(!data || !data.ok) throw new Error((data && data.error) || "La función no contestó.");
    S.msg = "Listo, te mandamos un correo de prueba. Revisa tu bandeja (y la de no deseado la primera vez)."; S.msgMal = false;
  }catch(err){
    const m = (err && err.message) || "";
    S.msg = /Failed to send|404|not found/i.test(m) ? "La función aviso-alta todavía no está publicada en Supabase." : "No salió el correo: " + m;
    S.msgMal = true;
  }finally{ S.ocupado = false; repinta(); }
}

function estadoCorreo(f){
  if(f.estado_aviso === "enviado") return '<span class="laChip bien" title="' + esc(fecha(f.enviado)) + '">Correo enviado</span>';
  if(f.estado_aviso === "error") return '<span class="laChip mal" title="' + esc(f.error || "") + '">No salió</span>';
  return '<span class="laChip">Pendiente</span>';
}

function fila(f){
  const nuevo = !f.visto;
  const lugar = f.registro && (f.registro.ciudad || f.registro.estado) ? [f.registro.ciudad, f.registro.estado].filter(Boolean).join(", ") : "";
  return '<li class="laFila' + (nuevo ? " nuevo" : "") + '">' +
    '<div class="laQuien">' +
      '<div class="laNombre"><b>' + esc(f.negocio || "Sin nombre") + '</b>' + (nuevo ? '<em class="laNuevo">Nuevo</em>' : '') + '</div>' +
      '<span>' + esc(f.nombre || "Sin nombre") + (f.correo ? ' · <a href="mailto:' + esc(f.correo) + '">' + esc(f.correo) + '</a>' : '') + '</span>' +
      (lugar ? '<span class="laLugar">' + esc(lugar) + '</span>' : (f.alta_completa === false ? '<span class="laLugar">Todavía no termina su registro</span>' : '')) +
    '</div>' +
    '<div class="laDatos">' +
      sistemas(f).map(s => '<span class="laSis">' + esc(s) + '</span>').join("") +
      '<span class="laChip">' + esc(plan(f)) + '</span>' +
      '<span class="laChip suave">' + esc(tipo(f)) + '</span>' +
      '<span class="laChip suave">' + esc(entrada(f)) + '</span>' +
    '</div>' +
    '<div class="laCuando"><span title="' + esc(fecha(f.creada || f.avisado)) + '">' + esc(hace(f.creada || f.avisado)) + '</span>' + estadoCorreo(f) + '</div>' +
  '</li>';
}

function pantalla(){
  if(!S.datos && !S.error && !S.cargando) carga();
  const cabeza = '<header><h2>Registros nuevos</h2><span class="pista">Cada negocio que se da de alta en Nuvoor</span></header>';
  if(S.error === "sql") return '<section class="tarjeta laAltas">' + cabeza + '<div class="vacio">Falta correr el <b>SQL 74 · Aviso de registros</b> en Base de datos. En cuanto lo corras, aquí aparece cada negocio nuevo.</div></section>';
  if(S.error === "permiso") return '<section class="tarjeta laAltas">' + cabeza + '<div class="vacio">Esta lista sólo la ve el equipo de Nuvoor.</div></section>';
  if(S.error) return '<section class="tarjeta laAltas">' + cabeza + '<div class="vacio">No se pudo traer la lista. Revisa tu conexión. <button type="button" class="laBtn" data-la="recarga">Intentar de nuevo</button></div></section>';
  if(!S.datos) return '<section class="tarjeta laAltas">' + cabeza + '<div class="vacio">Trayendo los registros…</div></section>';
  const d = S.datos, filas = Array.isArray(d.filas) ? d.filas : [];
  const hoy = filas.filter(f => Date.now() - new Date(f.creada || f.avisado) < 864e5).length;
  const semana = filas.filter(f => Date.now() - new Date(f.creada || f.avisado) < 7 * 864e5).length;
  const fallas = filas.filter(f => f.estado_aviso === "error").length;
  const tiles = [
    ["Sin ver", d.sin_ver || 0, d.sin_ver ? "aviso" : "", "desde la última vez"],
    ["Hoy", hoy, "", "últimas 24 horas"],
    ["Esta semana", semana, "", "últimos 7 días"],
    ["Correos que no salieron", fallas, fallas ? "mal" : "bien", fallas ? "puedes reintentarlos" : "todo enviado"]
  ].map(t => '<div class="laTile ' + t[2] + '"><span>' + t[0] + '</span><b>' + t[1] + '</b><small>' + t[3] + '</small></div>').join("");
  const botones = '<div class="laAcciones">' +
    (d.sin_ver ? '<button type="button" class="laBtn fuerte" data-la="visto"' + (S.ocupado ? " disabled" : "") + '>Marcar todo como visto</button>' : '') +
    '<button type="button" class="laBtn" data-la="prueba"' + (S.ocupado ? " disabled" : "") + '>Mandarme un correo de prueba</button>' +
    (fallas ? '<button type="button" class="laBtn" data-la="reintenta"' + (S.ocupado ? " disabled" : "") + '>Reintentar correos</button>' : '') +
    '<label class="laSwitch"><input type="checkbox" data-la="activo"' + (d.activo ? " checked" : "") + (S.ocupado ? " disabled" : "") + '> Avisarme por correo</label>' +
  '</div>';
  const lista = filas.length ? '<ul class="laLista">' + filas.map(fila).join("") + '</ul>'
    : '<div class="vacio">Todavía no hay registros desde que se puso el aviso. El siguiente negocio que se dé de alta aparece aquí y te llega por correo.</div>';
  return '<section class="tarjeta laAltas">' + cabeza +
    (S.msg ? '<p class="laMsg' + (S.msgMal ? " mal" : "") + '" role="status">' + esc(S.msg) + '</p>' : '') +
    '<div class="laTiles">' + tiles + '</div>' + botones + lista +
    '<p class="laNota">El correo lleva el negocio, el sistema, el plan, quién lo abrió con su correo y cómo entró. No lleva teléfonos ni datos fiscales. Si respondes el correo, le llega a quien se registró.</p>' +
  '</section>';
}

function cuenta(){
  const el = document.getElementById("n_altas"); if(!el) return;
  const n = S.datos ? (S.datos.sin_ver || 0) : null;
  el.textContent = n == null ? "·" : n;
  el.classList.toggle("urge", !!n);
}

document.addEventListener("click", e => {
  const b = e.target.closest("[data-la]"); if(!b || !b.closest(".laAltas") || b.tagName === "INPUT") return;
  const a = b.dataset.la;
  if(a === "recarga"){ S.error = ""; carga(); }
  else if(a === "visto") accion("lab_altas_visto", {}, n => "Listo, marcaste " + (n || 0) + (n === 1 ? " registro" : " registros") + " como vistos.");
  else if(a === "reintenta") accion("lab_altas_reintenta", {}, n => "Listo, se volvieron a mandar " + (n || 0) + (n === 1 ? " correo." : " correos."));
  else if(a === "prueba") prueba();
});
document.addEventListener("change", e => {
  const c = e.target.closest('input[data-la="activo"]'); if(!c || !c.closest(".laAltas")) return;
  const on = c.checked;
  accion("lab_altas_activo", {p_activo:on}, () => on ? "Listo, te llegará un correo por cada registro." : "Listo, ya no te llegarán correos. La lista sigue aquí.");
});

window.NuvoorAltas = {carga, vista:pantalla, cuenta, estado:S};
/* Igual que el monitor de seguridad: en cuanto el Lab esté listo trae la lista para llenar el contador
   del menú, y la refresca cada 2 minutos mientras la pestaña está abierta. */
(function arranca(i){
  try{ if(typeof listo !== "undefined" && listo && hayCliente()){ if(!S.datos && !S.cargando) carga(); return; } }catch(_){}
  if(i < 40) setTimeout(() => arranca(i + 1), 1000);
})(0);
setInterval(() => { if(!document.hidden && !S.cargando && !S.error) carga(); }, 120000);
})();
