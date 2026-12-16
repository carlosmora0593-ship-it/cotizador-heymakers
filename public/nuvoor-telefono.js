/* Nuvoor en el teléfono · Imprenta, Restaurant y Store · 5 dic 2026.
   1. La barra de abajo: cinco botones con el principal al centro, como en la app general.
   2. Las tablas anchas se vuelven tarjetas.
   3. Restaurant: el aviso de que para mandar pedidos desde el teléfono se necesita una tablet central o una computadora.
   No cambia cómo funciona nada: cada botón abre la misma sección que el menú, y «Más» abre el mismo menú (☰).
   Sólo se ve en pantallas de teléfono (760 px o menos); en tablet y computadora sigue el menú de la izquierda. */
(function(){
"use strict";
const $ = s => document.querySelector(s);
const SVG = d => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+d+'</svg>';
const ICO = {
  casa:'<path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5.5h4V20"/>',
  carrito:'<circle cx="9" cy="20" r="1.3"/><circle cx="17" cy="20" r="1.3"/><path d="M3 4h2.2l2.2 11h10.4l2-8H6.3"/>',
  mas:'<path d="M12 5v14M5 12h14"/>',
  lista:'<path d="M9 6.5h11M9 12h11M9 17.5h11"/><circle cx="4.6" cy="6.5" r="1.1"/><circle cx="4.6" cy="12" r="1.1"/><circle cx="4.6" cy="17.5" r="1.1"/>',
  mosaico:'<rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/>',
  caja:'<path d="M3.5 7.5 12 3.5l8.5 4L12 11.5z"/><path d="M3.5 7.5v9l8.5 4 8.5-4v-9"/><path d="M12 11.5v9"/>',
  recibo:'<path d="M6 3h12v18l-3-1.8-3 1.8-3-1.8L6 21z"/><path d="M9 8h6M9 12h6M9 16h3.5"/>',
  mesa:'<path d="M3 9h18"/><path d="M6 9v10M18 9v10"/><path d="M8.5 9 7.5 5h9l-1 4"/>',
  gorro:'<path d="M7 14.5a4 4 0 0 1-.9-7.9A5.2 5.2 0 0 1 12 3.5a5.2 5.2 0 0 1 5.9 3.1A4 4 0 0 1 17 14.5z"/><path d="M7 14.5V20h10v-5.5"/><path d="M10 17h4"/>',
  cajareg:'<rect x="3" y="10.5" width="18" height="9.5" rx="2"/><path d="M7 10.5V5h10v5.5"/><path d="M10 7.5h4M8 15h.01M12 15h.01M16 15h.01"/>',
  tablet:'<rect x="4.5" y="2.5" width="15" height="19" rx="2.5"/><path d="M10.5 18.5h3"/><path d="M8.5 8.5h7M8.5 12h7"/>'
};

/* ---------- qué sistema es ---------- */
function sistema(){
  /* Con el menú de antes (?menu=fijo) no se pone: esa vista tiene su propio acomodo. */
  const cajon = document.body.classList.contains("mc");
  if(cajon && $("#barra") && $("#tabs") && typeof window.vaATab === "function") return "imprenta";
  if(cajon && $("#n7Barra")) return "store";
  if(document.body.classList.contains("lp") && $("#lpMenuBtn")) return "restaurant";
  return "";
}
const visible = el => !!el && !el.hidden && getComputedStyle(el).display !== "none";
const clic = sel => { const b = $(sel); if(b) b.click(); };

const CONF = {
  imprenta: () => {
    const tab = k => $('#tabs [data-tab="'+k+'"]');
    const puede = k => { const t = tab(k); return !!t && !t.hidden; };
    const ir = k => { try{ window.vaATab(k); window.scrollTo(0,0); }catch(_){} };
    return {
      vista(){ const s = [...document.querySelectorAll('.wrap > section[id^="tab-"]')].find(x=>!x.hidden && x.offsetParent !== null); return s ? s.id.slice(4) : "inicio"; },
      bloqueada(){ const a = $("#acceso"); return document.body.classList.contains("sin-sesion") || document.body.classList.contains("sin-acceso") || (!!a && !a.hidden); },
      mas(){ if(window.NuvoorMenuCajon) window.NuvoorMenuCajon.abre(); else clic("#mcMenuBtn"); },
      /* El botón de en medio abre este menú: Cotizar, Vender o Facturar. */
      nuevo(v){
        const enCot = v === "cot";
        return [
          {t:"Cotizar", s:enCot ? "Empezar una cotización nueva" : "Armar una cotización o pedido", i:"mas", ve:()=>puede("cot"),
            ir:()=>{ if(enCot && window.cotizarDesdeBarra) window.cotizarDesdeBarra(); else ir("cot"); }},
          {t:"Vender", s:"Cobrar en mostrador", i:"carrito", ve:()=>puede("mos"), ir:()=>ir("mos")},
          {t:"Facturar", s:"Pedidos por facturar", i:"recibo", ve:()=>puede("sav"), ir:()=>ir("sav")}
        ];
      },
      botones:[
        {k:"inicio", t:"Inicio",  i:"casa",    ir:()=>ir("inicio"), es:v=>v==="inicio"},
        {k:"mos",    t:"Vender",  i:"carrito", ir:()=>ir("mos"),    es:v=>v==="mos", ve:()=>puede("mos")},
        {k:"cot",    t:"Cotizar", i:"mas",     menu:true, ir:()=>ir("cot"), es:v=>v==="cot", ve:()=>puede("cot"), centro:true},
        {k:"sav",    t:"Pedidos", i:"lista",   ir:()=>ir("sav"),    es:v=>v==="sav" || v==="pro" || v==="dis", ve:()=>puede("sav")},
        {k:"mas",    t:"Más",     i:"mosaico", mas:true}
      ]
    };
  },
  store: () => {
    const boton = v => $('#n7Barra [data-view="'+v+'"]') || $('[data-view="'+v+'"]');
    const puede = v => { const b = boton(v); return !!b && !b.hidden; };
    const ir = v => { const b = boton(v); if(b){ b.click(); window.scrollTo(0,0); } };
    return {
      vista(){ const v = $(".view.active"); return v ? v.id.replace(/^view-/,"") : "inicio"; },
      bloqueada(){ const a = $("#acceso"); return !!a && !a.hidden; },
      mas(){ if(window.NuvoorMenuCajon) window.NuvoorMenuCajon.abre(); else clic("#mcMenuBtn"); },
      botones:[
        {k:"inicio",     t:"Inicio",    i:"casa",    ir:()=>ir("inicio"),     es:v=>v==="inicio"},
        {k:"inventario", t:"Productos", i:"caja",    ir:()=>ir("inventario"), es:v=>v==="inventario" || v==="compras", ve:()=>puede("inventario")},
        {k:"venta",      t:"Vender",    i:"carrito", ir:()=>ir("venta"),      es:v=>v==="venta", ve:()=>puede("venta"), centro:true},
        {k:"ventas",     t:"Ventas",    i:"recibo",  ir:()=>ir("ventas"),     es:v=>v==="ventas" || v==="caja" || v==="reportes", ve:()=>puede("ventas")},
        {k:"mas",        t:"Más",       i:"mosaico", mas:true}
      ]
    };
  },
  restaurant: () => {
    const boton = k => $('#barra [data-tab="'+k+'"]') || $('[data-tab="'+k+'"]');
    const puede = k => { const b = boton(k); return !!b && visible(b); };
    const ir = k => { const b = boton(k); if(b){ b.click(); window.scrollTo(0,0); } };
    return {
      vista(){ const s = [...document.querySelectorAll('section[id^="tab-"]')].find(x=>x.offsetParent !== null); return s ? s.id.slice(4) : "inicio"; },
      /* Dentro de una mesa (la comanda) manda su propia barra de abajo con «Ver cuenta»; ahí se esconde esta. */
      bloqueada(){ const a = $("#acceso"); return (!!a && !a.hidden) || visible($("#lpAtras")) ||
        document.body.classList.contains("lpVerCuenta") || document.body.classList.contains("lpEditandoSalon"); },
      mas(){ clic("#lpMenuBtn"); },
      botones:[
        {k:"inicio", t:"Inicio", i:"casa",    ir:()=>ir("inicio"), es:v=>v==="inicio"},
        {k:"cocina", t:"Cocina", i:"gorro",   ir:()=>ir("cocina"), es:v=>v==="cocina", ve:()=>puede("cocina")},
        {k:"mesas",  t:"Mesas",  i:"mesa",    ir:()=>ir("mesas"),  es:v=>v==="mesas", ve:()=>puede("mesas"), centro:true},
        {k:"caja",   t:"Caja",   i:"cajareg", ir:()=>ir("caja"),   es:v=>v==="caja" || v==="ventas", ve:()=>puede("caja")},
        {k:"mas",    t:"Más",    i:"mosaico", mas:true}
      ]
    };
  }
};

let C = null, nav = null, SIS = "", altoMax = 0, anchoVisto = 0;
const campo = t => !!t && !!t.matches && t.matches('input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=range]):not([type=color]):not([type=file]),textarea,[contenteditable="true"]');
function tecladoAbierto(){
  const vv = window.visualViewport, h = vv ? vv.height : innerHeight, w = innerWidth;
  if(w !== anchoVisto){ anchoVisto = w; altoMax = 0; }
  if(h > altoMax) altoMax = h;
  return campo(document.activeElement) && altoMax - h > 140;
}
/* El menú del botón de en medio (Cotizar, Vender, Facturar). */
let menuNuevo = null;
function cierraNuevo(){
  if(!menuNuevo || menuNuevo.hidden) return;
  menuNuevo.hidden = true;
  const bt = nav && nav.querySelector(".nbCentro"); if(bt) bt.setAttribute("aria-expanded","false");
}
function alternaNuevo(bt){
  if(!menuNuevo){
    menuNuevo = document.createElement("div"); menuNuevo.id = "nbNuevo"; menuNuevo.setAttribute("role","menu"); menuNuevo.setAttribute("aria-label","¿Qué quieres hacer?"); menuNuevo.hidden = true;
    menuNuevo.addEventListener("click", e=>{
      const it = e.target.closest("[data-nbn]"); if(!it) return;
      const x = menuNuevo._items[Number(it.dataset.nbn)]; cierraNuevo(); if(x) x.ir(); pide();
    });
    document.body.appendChild(menuNuevo);
    document.addEventListener("click", e=>{ if(menuNuevo.hidden) return; if(e.target.closest("#nbNuevo") || e.target.closest(".nbCentro")) return; cierraNuevo(); });
    document.addEventListener("keydown", e=>{ if(e.key === "Escape" && !menuNuevo.hidden){ cierraNuevo(); const c = nav && nav.querySelector(".nbCentro"); if(c) c.focus(); } });
  }
  if(!menuNuevo.hidden){ cierraNuevo(); return; }
  let v = "inicio"; try{ v = C.vista(); }catch(_){}
  const items = C.nuevo(v).filter(x=>{ try{ return !x.ve || x.ve(); }catch(_){ return true; } });
  if(!items.length) return;
  menuNuevo._items = items;
  menuNuevo.innerHTML = items.map((x,i)=>'<button type="button" role="menuitem" data-nbn="'+i+'"><span class="nbnIc">'+SVG(ICO[x.i])+'</span><span><b>'+x.t+'</b><small>'+x.s+'</small></span></button>').join("");
  menuNuevo.hidden = false; bt.setAttribute("aria-expanded","true");
  const p = menuNuevo.querySelector("button"); if(p) p.focus();
}
function monta(){
  const s = sistema(); if(!s) return false;
  SIS = s; C = CONF[s]();
  document.body.classList.add("nbOn");
  nav = document.createElement("nav");
  nav.className = "nbAbajo"; nav.id = "nbAbajo"; nav.setAttribute("aria-label","Accesos rápidos");
  nav.innerHTML = C.botones.map(b=>'<button type="button" data-nb="'+b.k+'"'+(b.centro?' class="nbCentro"':'')+(b.menu?' aria-haspopup="menu" aria-expanded="false" aria-controls="nbNuevo"':'')+'>'+
    '<span class="nbIco">'+SVG(ICO[b.i])+'</span><span>'+b.t+'</span></button>').join("");
  document.body.appendChild(nav);
  nav.addEventListener("click", e=>{
    const el = e.target.closest("[data-nb]"); if(!el) return;
    const b = C.botones.find(x=>x.k === el.dataset.nb); if(!b) return;
    if(b.menu && C.nuevo){ alternaNuevo(el); return; }
    cierraNuevo();
    if(b.mas) C.mas(); else b.ir();
    pide();
  });
  /* Con el teclado del teléfono abierto la barra estorba: se esconde mientras se escribe. Sólo cuenta si el teclado
     de verdad se abrió (la pantalla visible se encoge), no cuando una sección pone el cursor sola en su buscador. */
  document.addEventListener("focusin", ()=>setTimeout(pide, 350));
  document.addEventListener("focusout", ()=>setTimeout(pide, 150));
  if(window.visualViewport) window.visualViewport.addEventListener("resize", pide);
  addEventListener("resize", pide);
  const obs = new MutationObserver(ms=>{ if(ms.some(m=>!nav.contains(m.target))) pide(); });
  obs.observe(document.body, {subtree:true, childList:true, attributes:true, attributeFilter:["hidden","class"]});
  pinta();
  window.NuvoorBarraAbajo = {pinta};
  return true;
}
/* Tablas anchas (Personal en los tres sistemas; productos, ventas y compras de Store; y desde el 16 dic 2026 las
   listas de Imprenta: catálogo, consumibles, historial, movimientos, compras, proveedores, checador, herramientas
   y equipo): en el teléfono cada renglón se vuelve una tarjeta, con el nombre de cada columna encima de su dato.
   La tabla y sus botones son los mismos. Inventario no entra: ya tiene su propia vista de tarjetas. */
const TABLAS = ".npTable table, body.mcStore .tablewrap table.dataTable, " +
  "body.mcImprenta .tbl-wrap > table:is(#t_articulos,#t_servicios,#t_tamanos,#t_volumen,#t_extras,#t_insumos," +
  "#t_hist,#t_invMov,#t_compras,#t_proveedores,#t_asis,#t_herr,#t_equipo)";
const telefono = window.matchMedia ? window.matchMedia("(max-width:760px)") : {matches:false};
function tarjetas(){
  if(!telefono.matches) return;
  document.querySelectorAll(TABLAS).forEach(t=>{
    if(!t.classList.contains("nbTarjetas")) t.classList.add("nbTarjetas");
    const etq = [...t.querySelectorAll("thead th")].map(th=>th.textContent.replace(/\s+/g," ").trim());
    t.querySelectorAll("tbody tr").forEach(tr=>{
      [...tr.cells].forEach((td,i)=>{
        const e = td.colSpan > 1 ? "" : (etq[i] || "");
        if((td.dataset.etq || "") !== e){ if(e) td.dataset.etq = e; else delete td.dataset.etq; }
        const soloBotones = !!td.querySelector("button,a") && [...td.childNodes].every(n=>
          (n.nodeType === 3 && !n.textContent.trim()) || (n.nodeType === 1 && n.matches("button,a,.btn")));
        if(td.classList.contains("nbAcciones") !== soloBotones) td.classList.toggle("nbAcciones", soloBotones);
        const todo = td.colSpan > 1;
        if(td.classList.contains("nbTodo") !== todo) td.classList.toggle("nbTodo", todo);
      });
    });
  });
}
/* Restaurant en el teléfono: los pedidos llegan a la tablet central o a la computadora de la caja o de la cocina;
   de ahí se imprimen las comandas. El aviso sale arriba de Mesas hasta que se toca «Entendido» en ese teléfono. */
const AVISO_COCINA = "nuvoor_aviso_cocina_tel";
function avisoCocina(){
  if(SIS !== "restaurant") return;
  const sec = $("#tab-mesas"); if(!sec) return;
  let visto = false; try{ visto = localStorage.getItem(AVISO_COCINA) === "1"; }catch(_){}
  let a = $("#nbAvisoCocina");
  if(visto){ if(a && !a.hidden) a.hidden = true; return; }
  if(a) return;
  sec.insertAdjacentHTML("afterbegin",
    '<div class="nbAviso" id="nbAvisoCocina" role="note">'+SVG(ICO.tablet)+'<div><b>Para mandar pedidos desde el teléfono</b>'+
    '<p>Se necesita una tablet central o una computadora con Nuvoor abierto en la caja o en la cocina. Ahí llegan los pedidos y de ahí se imprimen las comandas.</p>'+
    '<button type="button" data-nb-aviso>Entendido</button></div></div>');
  a = $("#nbAvisoCocina");
  a.querySelector("[data-nb-aviso]").addEventListener("click", ()=>{ try{ localStorage.setItem(AVISO_COCINA, "1"); }catch(_){} a.hidden = true; });
}
function pinta(){
  try{ tarjetas(); }catch(_){}
  try{ avisoCocina(); }catch(_){}
  if(!C) return;
  let v = "inicio"; try{ v = C.vista(); }catch(_){}
  let oculta = tecladoAbierto();
  try{ oculta = oculta || C.bloqueada(); }catch(_){}
  if(document.body.classList.contains("nbOculta") !== oculta) document.body.classList.toggle("nbOculta", oculta);
  if(oculta) cierraNuevo();
  C.botones.forEach(b=>{
    const el = nav.querySelector('[data-nb="'+b.k+'"]'); if(!el) return;
    let ve = true; try{ ve = !b.ve || b.ve(); }catch(_){}
    if(el.hidden !== !ve) el.hidden = !ve;
    const actual = !b.mas && !!b.es && b.es(v);
    if((el.getAttribute("aria-current") === "page") !== actual){ if(actual) el.setAttribute("aria-current","page"); else el.removeAttribute("aria-current"); }
  });
}
let pendiente = false;
function pide(){ if(pendiente) return; pendiente = true; requestAnimationFrame(()=>{ pendiente = false; pinta(); }); }

/* Cada sistema arma su barra de arriba y su menú al cargar; la de abajo espera a que estén listos. */
let intentos = 0;
(function espera(){
  if(monta()) return;
  if(++intentos < 60) setTimeout(espera, 250);
})();
})();
