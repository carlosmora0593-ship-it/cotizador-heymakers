/* Nuvoor Imprenta · lo que todavía se arma con piezas del cotizador, puesto dentro de la vista nueva (29 dic 2026).
   La persona nunca sale de su Imprenta: la pieza (la conexión con el SAT, Personal, las solicitudes de Nexus…) se
   mueve completa a una hoja con el mismo aspecto, con sus botones y sus reglas, y al cerrar regresa a su lugar.
   Hay una sola forma de volver: la flecha de arriba (o Escape). */
(function(){
"use strict";
const NV = window.NuvoorVista; if(!NV) return;
const css = document.createElement("style"); css.id = "nvPrestadoCss"; css.textContent = `
#nvPrestado{position:fixed;inset:0;z-index:59;display:flex;flex-direction:column;background:var(--np-fondo);color:var(--np-tinta);font-family:Inter,system-ui,sans-serif;animation:npEntra .2s cubic-bezier(.2,0,0,1)}
#nvPrestado[hidden]{display:none}
html.nvdOn #nvPrestado{top:40px}
@keyframes npEntra{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){#nvPrestado{animation:none}}
html{--np-fondo:#f5f7fa;--np-tinta:#14213d;--np-sub:#5b6785;--np-tarjeta:#fff;--np-linea:#dde3ee;--np-marca:#4458a4;--np-suave:#eef2fb}
html[data-np=oscuro]{--np-fondo:#0c1120;--np-tinta:#eef2ff;--np-sub:#a5b0d0;--np-tarjeta:#151c31;--np-linea:#28314e;--np-marca:#79cce0;--np-suave:#1c2540}
.npCab{display:flex;align-items:center;gap:14px;padding:calc(12px + env(safe-area-inset-top,0px)) 20px 12px;border-bottom:1px solid var(--np-linea);background:var(--np-tarjeta)}
.npCab button{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 16px 0 12px;border:1px solid var(--np-linea);border-radius:10px;background:var(--np-tarjeta);color:var(--np-tinta);font:600 15px/1 Inter,system-ui,sans-serif;cursor:pointer}
.npCab button:hover{border-color:var(--np-marca)}
.npCab button svg{width:18px;height:18px}
.npCab b{display:block;font-size:17px;line-height:1.25}
.npCab small{display:block;color:var(--np-sub);font-size:13px;margin-top:2px}
.npCuerpo{flex:1;overflow:auto;-webkit-overflow-scrolling:touch;padding:20px 20px calc(32px + env(safe-area-inset-bottom,0px))}
.npCuerpo>.npAncho{max-width:1080px;margin:0 auto}
/* la pieza prestada: tarjetas, campos y botones con las medidas de la vista */
.npCuerpo section[id^=tab-]{display:block!important;padding:0!important;margin:0!important}
.npCuerpo .secOculta,.npCuerpo .card{display:block!important}
.npCuerpo .card{margin:0!important;border:1px solid var(--np-linea)!important;border-radius:14px!important;background:var(--np-tarjeta)!important;color:var(--np-tinta);box-shadow:none!important}
.npCuerpo .card[hidden]{display:none!important}
.npCuerpo .card>header{background:none!important;border-bottom:1px solid var(--np-linea)}
.npCuerpo input:is([type=checkbox],[type=radio]){width:18px!important;height:18px!important;min-height:0!important;flex:none;display:inline-block;margin:0 8px 0 0;vertical-align:-4px;accent-color:var(--np-marca)}
.npCuerpo #cardTimbrado>header{display:none!important}
.npCuerpo :is(.secBarra,.lanzador,.secHoy,.npHero,.npVolverFila){display:none!important}
.npCuerpo .npPersonal[data-vista=inicio] .npInicio{display:block}
:is(.npCuerpo,.con-vista-nueva .modal,.con-vista-nueva .docview .docbar) :is(input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]),select,textarea){border-radius:10px!important;min-height:44px;font-family:Inter,system-ui,sans-serif}
:is(.npCuerpo,.con-vista-nueva .modal,.con-vista-nueva .docbar,.con-vista-nueva .pp2) :is(.btn,button.btn){border-radius:10px!important;font-family:Inter,system-ui,sans-serif!important;font-weight:600!important;letter-spacing:0!important;text-transform:none!important}
/* las ventanas del cotizador que se abren encima */
.con-vista-nueva .modal{background:rgba(12,17,32,.5)!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}
.con-vista-nueva .modal>.card{border-radius:16px!important;border:1px solid var(--np-linea)!important;background:var(--np-tarjeta)!important;box-shadow:0 24px 60px -20px rgba(12,17,32,.45)!important;font-family:Inter,system-ui,sans-serif}
.con-vista-nueva .modal>.card h2{font-family:Inter,system-ui,sans-serif!important;font-weight:700!important;letter-spacing:-.01em!important;text-transform:none!important}
/* mientras entra la vista: nada del cotizador se asoma */
#nvTelon{position:fixed;inset:0;z-index:58;display:grid;place-items:center;align-content:center;gap:16px;background:#f5f7fa;color:#5b6785;font:500 15px/1.4 Inter,system-ui,sans-serif;text-align:center;padding:24px}
html[data-np=oscuro] #nvTelon{background:#0c1120!important;color:#a5b0d0!important}
@media print{#nvTelon,#nvPrestado{display:none!important}}
#nvTelon img{width:72px;height:72px;border-radius:16px}
#nvTelon button{min-height:44px;padding:0 18px;border:0;border-radius:10px;background:#4458a4;color:#fff;font:600 15px/1 Inter,system-ui,sans-serif;cursor:pointer}
#nvTelon[hidden]{display:none}`; document.head.appendChild(css);

const tono = () => { document.documentElement.dataset.np = NV.temaClaro() ? "claro" : "oscuro"; }; tono(); setTimeout(tono, 800);
/* al cambiar entre día y noche, las ventanas de siempre cambian también */
new MutationObserver(tono).observe(document.documentElement, {attributes:true, attributeFilter:["data-theme"]});

let caja = null, ahora = null;
function arma(){
  caja = document.createElement("div"); caja.id = "nvPrestado"; caja.hidden = true; caja.setAttribute("role", "dialog"); caja.setAttribute("aria-modal", "true");
  caja.innerHTML = '<div class="npCab"><button type="button" id="npVuelve"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg><span>Volver</span></button><div><b id="npTit"></b><small id="npSub"></small></div></div><div class="npCuerpo"><div class="npAncho"></div></div>';
  document.body.appendChild(caja);
  caja.querySelector("#npVuelve").addEventListener("click", devuelve);
}
/* pone la pieza en la hoja; {t: título, s: una línea, cierra: qué hacer al volver} */
function presta(sel, o){
  const el = typeof sel === "string" ? document.querySelector(sel) : sel; if(!el) return {error:"Esa parte no está disponible con tu plan o tu puesto."};
  if(ahora) devuelve(); if(!caja) arma(); tono();
  const lugar = document.createComment("prestado"); el.before(lugar);
  ahora = {el, lugar, oculto:el.hidden, cierra:o.cierra}; el.hidden = false;
  caja.querySelector(".npAncho").replaceChildren(el); caja.querySelector("#npTit").textContent = o.t; caja.setAttribute("aria-label", o.t);
  const s = caja.querySelector("#npSub"); s.textContent = o.s || ""; s.hidden = !o.s; caja.hidden = false; caja.querySelector(".npCuerpo").scrollTop = 0;
  setTimeout(()=> caja.querySelector("#npVuelve").focus({preventScroll:true}), 30);
  return {ok:true};
}
function devuelve(){
  if(!ahora) return; const a = ahora; ahora = null; caja.hidden = true;
  a.el.hidden = a.oculto; a.lugar.replaceWith(a.el);
  if(a.cierra) try{ a.cierra(); }catch(e){ console.warn(e); }
  NV._interno.cambio();
}
document.addEventListener("keydown", e=>{ if(e.key !== "Escape" || !ahora || e.defaultPrevented) return; if([...document.querySelectorAll(".modal:not([hidden]),.docview:not([hidden]),.visor:not([hidden]),dialog[open],.pp2")].some(m=>getComputedStyle(m).display !== "none")) return; e.preventDefault(); devuelve(); });

NV.presta = presta; NV.devuelve = devuelve; NV.prestado = () => ahora && ahora.el;
/* ---------- el telón ---------- */
{ const t = document.getElementById("nvTelon"); if(t) setTimeout(()=>{ if(NV.abierta()) return; const p = t.querySelector("p"), b = document.createElement("button"); b.type = "button"; b.textContent = "Recargar"; b.addEventListener("click", ()=> location.reload()); if(p) p.textContent = "Está tardando más de lo normal. Revisa tu internet y recarga."; t.append(b); }, 30000); }
})();
