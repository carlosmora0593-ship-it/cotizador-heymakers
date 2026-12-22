/* Nuvoor Lab · Nexus privado (SQL 75) · 22 dic 2026.
   Nexus se publica dentro de Nuvoor (app.nuvoor.mx/nexus/) pero oculto: sólo entran los correos de esta lista
   y el equipo de Nuvoor. El equipo ve la lista; sólo el dueño de Nuvoor la cambia.
   Lee nexus_lab_acceso_lista(); agrega con nexus_lab_acceso_agrega(); quita con nexus_lab_acceso_quita(). */
(function(){
"use strict";
const S = {datos:null, error:"", cargando:null, msg:"", mal:false, ocupado:false};
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const repinta = () => { if(typeof pinta === "function") pinta(); };
const hayCliente = () => { try{ return typeof SB !== "undefined" && SB && typeof SB.rpc === "function"; }catch(_){ return false; } };
const DIA = new Intl.DateTimeFormat("es-MX", {day:"numeric", month:"short", timeZone:"America/Mexico_City"});
const dia = t => { const d = new Date(t); return isNaN(d) ? "" : DIA.format(d); };
const nombre = () => (window.NEXUS_AJUSTES && window.NEXUS_AJUSTES.NOMBRE) || "Nexus";
// El logo de Nuvoor IA en su recuadro animado; las rutas de ajustes.js son desde /nexus/.
const marca = () => {
  const A = window.NEXUS_AJUSTES || {};
  if(!A.LOGO) return "";
  const quieto = A.LOGO_QUIETO ? '<source srcset="nexus/' + esc(A.LOGO_QUIETO) + '" media="(prefers-reduced-motion: reduce)">' : "";
  return '<span class="lnOrb" aria-hidden="true"><picture>' + quieto + '<img src="nexus/' + esc(A.LOGO) + '" alt="" width="128" height="128" decoding="async"></picture></span>';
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

async function accion(fn, args, ok){
  if(S.ocupado) return; S.ocupado = true; S.msg = ""; repinta();
  try{ const {error} = await SB.rpc(fn, args); if(error) throw error; S.msg = ok; S.mal = false; await carga(); }
  catch(e){ S.msg = (e && e.message) || "No se pudo guardar."; S.mal = true; }
  finally{ S.ocupado = false; repinta(); }
}

function pantalla(){
  if(!S.datos && !S.error && !S.cargando) carga();
  const cabeza = '<header>' + marca() + '<h2>' + esc(nombre()) + ' privado</h2><span class="pista">Quién puede entrar a app.nuvoor.mx/nexus/ mientras lo probamos</span></header>';
  if(S.error === "sql") return '<section class="tarjeta lnNexus">' + cabeza + '<div class="vacio">Falta correr el <b>SQL 75 · Nexus como producto aparte</b> en Base de datos.</div></section>';
  if(S.error === "permiso") return '<section class="tarjeta lnNexus">' + cabeza + '<div class="vacio">Esta lista sólo la ve el equipo de Nuvoor.</div></section>';
  if(S.error) return '<section class="tarjeta lnNexus">' + cabeza + '<div class="vacio">No se pudo traer la lista. <button type="button" class="laBtn" data-ln="recarga">Intentar de nuevo</button></div></section>';
  if(!S.datos) return '<section class="tarjeta lnNexus">' + cabeza + '<div class="vacio">Trayendo la lista…</div></section>';
  const d = S.datos, correos = Array.isArray(d.correos) ? d.correos : [];
  const puede = !!d.puede_cambiar;
  return '<section class="tarjeta lnNexus">' + cabeza +
    (S.msg ? '<div class="laMsg' + (S.mal ? ' mal' : '') + '">' + esc(S.msg) + '</div>' : '') +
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

document.addEventListener("submit", e => {
  const f = e.target.closest('form[data-ln="agrega"]'); if(!f) return; e.preventDefault();
  const correo = f.elements.correo.value.trim(), nota = f.elements.nota.value.trim();
  accion("nexus_lab_acceso_agrega", {p_correo: correo, p_nota: nota}, "Listo, " + correo + " ya puede entrar a " + nombre() + ".");
});
document.addEventListener("click", e => {
  const b = e.target.closest("[data-ln]"); if(!b || !b.closest(".lnNexus") || b.tagName === "FORM") return;
  if(b.dataset.ln === "recarga"){ S.error = ""; carga(); }
  if(b.dataset.ln === "quita"){
    const c = b.dataset.correo;
    if(!window.confirm("¿Quitarle el acceso a " + c + "?")) return;
    accion("nexus_lab_acceso_quita", {p_correo: c}, "Listo, " + c + " ya no entra a " + nombre() + ".");
  }
});

window.NuvoorNexusLab = {carga, vista:pantalla, estado:S};
})();
