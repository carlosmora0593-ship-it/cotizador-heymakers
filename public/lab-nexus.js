/* Nuvoor Lab · Nuvoor IA (SQL 75 y 90) · 22-23 dic 2026.
   SQL 90: la lista de negocios de Nuvoor IA (nexus_lab_negocios) y el cambio de plan y tope (nexus_lab_negocio_plan).
   Nexus se publica dentro de Nuvoor (app.nuvoor.mx/ia/) pero oculto: sólo entran los correos de esta lista
   y el equipo de Nuvoor. El equipo ve la lista; sólo el dueño de Nuvoor la cambia.
   Lee nexus_lab_acceso_lista(); agrega con nexus_lab_acceso_agrega(); quita con nexus_lab_acceso_quita(). */
(function(){
"use strict";
const S = {datos:null, error:"", cargando:null, msg:"", mal:false, ocupado:false, neg:null, negError:"", negCargando:null, editando:""};
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const repinta = () => { if(typeof pinta === "function") pinta(); };
const hayCliente = () => { try{ return typeof SB !== "undefined" && SB && typeof SB.rpc === "function"; }catch(_){ return false; } };
const DIA = new Intl.DateTimeFormat("es-MX", {day:"numeric", month:"short", timeZone:"America/Mexico_City"});
const dia = t => { const d = new Date(t); return isNaN(d) ? "" : DIA.format(d); };
const nombre = () => (window.NEXUS_AJUSTES && window.NEXUS_AJUSTES.NOMBRE) || "Nexus";
// El logo de Nuvoor IA en su recuadro animado; las rutas de ajustes.js son desde /ia/.
const marca = () => {
  const A = window.NEXUS_AJUSTES || {};
  if(!A.LOGO) return "";
  const quieto = A.LOGO_QUIETO ? '<source srcset="ia/' + esc(A.LOGO_QUIETO) + '" media="(prefers-reduced-motion: reduce)">' : "";
  return '<span class="lnOrb" aria-hidden="true"><picture>' + quieto + '<img src="ia/' + esc(A.LOGO) + '" alt="" width="128" height="128" decoding="async"></picture></span>';
};

async function carga(){
  if(S.cargando) return S.cargando;
  if(!hayCliente()){ S.error = "conexion"; repinta(); return; }
  S.cargando = (async () => {
    try{ const {data, error} = await SB.rpc("nexus_lab_acceso_lista"); if(error) throw error; S.datos = data; S.error = ""; }
    catch(e){ const t = String((e && (e.message || e.code)) || ""); S.error = /nexus_lab_acceso_lista|PGRST202|42883|Could not find/i.test(t + (e && e.code)) ? "sql" : /equipo de Nuvoor|42501/.test(t + (e && e.code)) ? "permiso" : "conexion"; }
    finally{ S.cargando = null; repinta(); }
  })();
  return S.cargando;
}

async function cargaNegocios(){
  if(S.negCargando) return S.negCargando;
  if(!hayCliente()){ S.negError = "conexion"; repinta(); return; }
  S.negCargando = (async () => {
    try{ const {data, error} = await SB.rpc("nexus_lab_negocios"); if(error) throw error; S.neg = data; S.negError = ""; }
    catch(e){ const t = String((e && (e.message || e.code)) || "") + (e && e.code); S.negError = /nexus_lab_negocios|PGRST202|42883|Could not find/i.test(t) ? "sql" : /equipo de Nuvoor|42501/.test(t) ? "permiso" : "otro"; }
    finally{ S.negCargando = null; repinta(); }
  })();
  return S.negCargando;
}
const PLANES = {pro:"Nuvoor CRM Pro", empresa:"Nuvoor CRM Empresa", nuvoor:"Incluido en Nuvoor Pro"};
const ESTADOS = {prueba:"Prueba", activo:"Activo", pausado:"Pausado"};
const REDES = {whatsapp:"WhatsApp", messenger:"Messenger", instagram:"Instagram"};
const num = n => Number(n || 0).toLocaleString("es-MX");

function tarjetaNegocios(){
  if(!S.neg && !S.negError && !S.negCargando) cargaNegocios();
  const cabeza = '<header><h2>Negocios de Nuvoor CRM</h2><span class="pista">Quién lo usa, con qué redes y cuántas pláticas lleva este mes</span></header>';
  if(S.negError === "sql") return '<section class="tarjeta lnNexus lnNeg">' + cabeza + '<div class="vacio">Falta correr el <b>SQL 90 · Nuvoor IA en Lab</b> en Base de datos.</div></section>';
  if(S.negError === "permiso") return '<section class="tarjeta lnNexus lnNeg">' + cabeza + '<div class="vacio">Esta lista sólo la ve el equipo de Nuvoor.</div></section>';
  if(S.negError) return '<section class="tarjeta lnNexus lnNeg">' + cabeza + '<div class="vacio">No se pudo traer la lista. <button type="button" class="laBtn" data-ln="recarga-neg">Intentar de nuevo</button></div></section>';
  if(!S.neg) return '<section class="tarjeta lnNexus lnNeg">' + cabeza + '<div class="vacio">Trayendo los negocios…</div></section>';
  const lista = Array.isArray(S.neg.negocios) ? S.neg.negocios : [], puede = !!S.neg.puede_cambiar;
  if(!lista.length) return '<section class="tarjeta lnNexus lnNeg">' + cabeza + '<div class="vacio">Todavía no hay negocios en Nuvoor CRM.</div></section>';
  const total = lista.reduce((a, n) => a + Number(n.platicas || 0), 0);
  const fila = n => {
    const redes = (n.redes || []).map(r => '<span class="lnRed lnRed-' + esc(r) + '">' + esc(REDES[r] || r) + '</span>').join('') || '<span class="lnSin">Sin redes</span>';
    const pct = n.tope ? Math.min(100, Math.round(Number(n.platicas || 0) / n.tope * 100)) : 0;
    const uso = n.tope
      ? '<div class="lnUso"><span>' + esc(num(n.platicas)) + ' de ' + esc(num(n.tope)) + '</span><i style="--p:' + pct + '%"></i></div>'
      : '<div class="lnUso"><span>' + esc(num(n.platicas)) + ' · sin tope</span></div>';
    const editar = S.editando === n.id
      ? '<form class="lnPlan" data-ln="plan" data-id="' + esc(n.id) + '"><select name="plan" aria-label="Plan">' +
          Object.keys(PLANES).map(k => '<option value="' + k + '"' + (k === n.plan ? ' selected' : '') + '>' + esc(PLANES[k]) + '</option>').join('') +
        '</select><label for="tope-' + esc(n.id) + '">Pláticas al mes</label><input id="tope-' + esc(n.id) + '" name="tope" type="number" min="1" max="1000000" placeholder="Sin tope" value="' + esc(n.tope || "") + '" aria-label="Tope de pláticas al mes">' +
        '<button class="laBtn" type="submit"' + (S.ocupado ? ' disabled' : '') + '>Guardar</button><button class="laBtn" type="button" data-ln="cancela">Cancelar</button></form>'
      : (puede ? '<button type="button" class="laBtn" data-ln="edita" data-id="' + esc(n.id) + '">Cambiar plan</button>' : '');
    return '<li><div class="lnNegCab"><b>' + esc(n.nombre) + '</b><small>' + esc(n.giro || "Sin giro") + ' · ' + esc(n.dueno || "sin dueño") + ' · desde el ' + esc(dia(n.creado)) + '</small></div>' +
      '<div class="lnNegDatos"><span class="lnChip">' + esc(PLANES[n.plan] || n.plan) + '</span><span class="lnChip gris">' + esc(ESTADOS[n.estado] || n.estado) + '</span>' +
      (n.con_nuvoor ? '<span class="lnChip info">Ligado a Nuvoor</span>' : '') +
      '<span class="lnChip gris">' + esc(num(n.usuarios)) + (n.usuarios == 1 ? ' usuario' : ' usuarios') + '</span></div>' +
      '<div class="lnNegRedes">' + redes + '</div>' + uso + editar + '</li>';
  };
  return '<section class="tarjeta lnNexus lnNeg">' + cabeza +
    '<div class="lnResumen"><div><b>' + esc(num(lista.length)) + '</b><small>negocios</small></div><div><b>' + esc(num(lista.filter(n => (n.redes || []).length).length)) + '</b><small>con redes conectadas</small></div><div><b>' + esc(num(total)) + '</b><small>pláticas este mes</small></div></div>' +
    '<ul class="lnLista lnNegLista">' + lista.map(fila).join('') + '</ul></section>';
}

async function accion(fn, args, ok){
  if(S.ocupado) return; S.ocupado = true; S.msg = ""; repinta();
  try{ const {error} = await SB.rpc(fn, args); if(error) throw error; S.msg = ok; S.mal = false; S.editando = ""; await Promise.all([carga(), cargaNegocios()]); }
  catch(e){ S.msg = (e && e.message) || "No se pudo guardar."; S.mal = true; }
  finally{ S.ocupado = false; repinta(); }
}

function pantallaAcceso(){
  if(!S.datos && !S.error && !S.cargando) carga();
  const cabeza = '<header><h2>Quién puede entrar</h2><span class="pista">' + esc(nombre()) + ' es privado mientras lo probamos: app.nuvoor.mx/ia/</span></header>';
  if(S.error === "sql") return '<section class="tarjeta lnNexus">' + cabeza + '<div class="vacio">Falta correr el <b>SQL 75 · Nexus como producto aparte</b> en Base de datos.</div></section>';
  if(S.error === "permiso") return '<section class="tarjeta lnNexus">' + cabeza + '<div class="vacio">Esta lista sólo la ve el equipo de Nuvoor.</div></section>';
  if(S.error) return '<section class="tarjeta lnNexus">' + cabeza + '<div class="vacio">No se pudo traer la lista. <button type="button" class="laBtn" data-ln="recarga">Intentar de nuevo</button></div></section>';
  if(!S.datos) return '<section class="tarjeta lnNexus">' + cabeza + '<div class="vacio">Trayendo la lista…</div></section>';
  const d = S.datos, correos = Array.isArray(d.correos) ? d.correos : [];
  const puede = !!d.puede_cambiar;
  return '<section class="tarjeta lnNexus">' + cabeza +
    '<div class="lnNota">El equipo de Nuvoor siempre entra. Además entran estos correos. Si quitas uno, deja de entrar aunque ya tenga un negocio creado. ' +
    esc(String(d.negocios || 0)) + (d.negocios === 1 ? ' negocio creado' : ' negocios creados') + ' en ' + esc(nombre()) + '.</div>' +
    (puede ? '<form class="lnForm" data-ln="agrega"><input name="correo" type="email" required placeholder="correo@ejemplo.com" aria-label="Correo"><input name="nota" maxlength="80" placeholder="Nota (opcional)" aria-label="Nota"><button class="laBtn fuerte"' + (S.ocupado ? ' disabled' : '') + '>Dar acceso</button></form>'
           : '<div class="lnNota">Sólo el dueño de Nuvoor agrega o quita correos.</div>') +
    (correos.length
      ? '<ul class="lnLista">' + correos.map(c => '<li><div><b>' + esc(c.correo) + '</b><small>' + esc(c.nota || "") + (c.nota ? ' · ' : '') + 'desde el ' + esc(dia(c.creado)) + (c.tiene_cuenta ? '' : ' · todavía no tiene cuenta en Nuvoor') + '</small></div>' +
          (puede ? '<button type="button" class="laBtn" data-ln="quita" data-correo="' + esc(c.correo) + '"' + (S.ocupado ? ' disabled' : '') + '>Quitar</button>' : '') + '</li>').join('') + '</ul>'
      : '<div class="vacio">Todavía no hay correos en la lista: sólo entra el equipo de Nuvoor.</div>') +
    '</section>';
}

function pantalla(){
  return '<div class="lnPagina"><div class="lnTitulo">' + marca() + '<h1>' + esc(nombre()) + '</h1><a class="laBtn" href="ia/" target="_blank" rel="noopener">Abrir ' + esc(nombre()) + '</a></div>' +
    (S.msg ? '<div class="laMsg' + (S.mal ? ' mal' : '') + '">' + esc(S.msg) + '</div>' : '') + tarjetaNegocios() + pantallaAcceso() + '</div>';
}

document.addEventListener("submit", e => {
  const fp = e.target.closest('form[data-ln="plan"]');
  if(fp){ e.preventDefault(); const t = fp.elements.tope.value.trim();
    accion("nexus_lab_negocio_plan", {p_negocio: fp.dataset.id, p_plan: fp.elements.plan.value, p_tope: t ? Number(t) : null}, "Listo, guardé el plan."); return; }
  const f = e.target.closest('form[data-ln="agrega"]'); if(!f) return; e.preventDefault();
  const correo = f.elements.correo.value.trim(), nota = f.elements.nota.value.trim();
  accion("nexus_lab_acceso_agrega", {p_correo: correo, p_nota: nota}, "Listo, " + correo + " ya puede entrar a " + nombre() + ".");
});
document.addEventListener("click", e => {
  const b = e.target.closest("[data-ln]"); if(!b || !b.closest(".lnNexus") || b.tagName === "FORM") return;
  if(b.dataset.ln === "recarga"){ S.error = ""; carga(); }
  if(b.dataset.ln === "recarga-neg"){ S.negError = ""; cargaNegocios(); }
  if(b.dataset.ln === "edita"){ S.editando = b.dataset.id; S.msg = ""; repinta(); }
  if(b.dataset.ln === "cancela"){ S.editando = ""; repinta(); }
  if(b.dataset.ln === "quita"){
    const c = b.dataset.correo;
    if(!window.confirm("¿Quitarle el acceso a " + c + "?")) return;
    accion("nexus_lab_acceso_quita", {p_correo: c}, "Listo, " + c + " ya no entra a " + nombre() + ".");
  }
});

window.NuvoorNexusLab = {carga: () => { carga(); cargaNegocios(); }, vista:pantalla, estado:S};
})();
