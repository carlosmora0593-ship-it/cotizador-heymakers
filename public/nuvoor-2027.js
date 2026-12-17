/* nuvoor-2027.js · 16 dic 2026
   Dos piezas del diseño 2027 de Imprenta.

   1)    Avisos propios de Nuvoor en lugar de confirm(), alert() y prompt() del
   navegador. Mismo texto de siempre, pero con la cara de la app: tarjeta al
   centro en la computadora y hoja que sube desde abajo en el celular.

   Los tres regresan una promesa, así que se usan con await:
     if(!await nConfirma("¿Quitar «X»?")) return;
     await nAvisa("Todavía no se puede autorizar.\n\nLo más viejo…");
     const m = await nPregunta("¿Por qué la rechazas?", ""); if(m === null) return;

   El primer párrafo (hasta el primer salto doble) es el título; lo demás va
   como texto. El botón de sí toma el verbo de la pregunta («¿Quitar…?» →
   Quitar) y se pinta rojo cuando borra, quita, elimina o cancela. */
(function(){
  "use strict";
  if(window.nConfirma) return;

  const PELIGRO = /^(borrar|quitar|eliminar|cancelar|vaciar)$/;
  const CLITICO = /(las|los|les|la|le|lo)$/;

  function verboDe(txt){
    const m = /^\s*¿\s*([A-Za-zÁÉÍÓÚáéíóúÑñ]+)/.exec(txt || "");
    if(!m) return "";
    let v = m[1].toLowerCase();
    if(!/(ar|er|ir)(las|los|les|la|le|lo)?$/.test(v)) return "";
    v = v.replace(CLITICO, "");
    if(!/(ar|er|ir)$/.test(v)) return "";
    v = v.replace(/á(r)$/, "a$1").replace(/é(r)$/, "e$1").replace(/í(r)$/, "i$1");
    return v;
  }
  const mayus = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;

  function parte(txt){
    const t = String(txt == null ? "" : txt).replace(/\r/g, "").trim();
    const i = t.indexOf("\n\n");
    return i < 0 ? {titulo: t, cuerpo: ""} : {titulo: t.slice(0, i).trim(), cuerpo: t.slice(i + 2).trim()};
  }

  function pintaCuerpo(caja, txt){
    txt.split(/\n{2,}/).forEach(p => {
      const el = document.createElement("p");
      p.split("\n").forEach((ln, k) => {
        if(k) el.appendChild(document.createElement("br"));
        el.appendChild(document.createTextNode(ln));
      });
      caja.appendChild(el);
    });
  }

  let cola = Promise.resolve();

  function abre(tipo, txt, op){
    op = op || {};
    const turno = cola.then(() => new Promise(resolve => {
      const previo = document.activeElement;
      const hoja = window.matchMedia && window.matchMedia("(max-width:760px)").matches;
      const d = document.createElement("dialog");
      d.className = "nAviso" + (hoja ? " hoja" : "");
      d.setAttribute("aria-modal", "true");

      const {titulo, cuerpo} = parte(txt);
      const verbo = tipo === "confirma" ? (op.si ? "" : verboDe(titulo)) : "";
      const peligro = tipo === "confirma" && (op.peligro != null ? !!op.peligro : PELIGRO.test(verbo));

      if(hoja){ const asa = document.createElement("span"); asa.className = "nAvisoAsa"; asa.setAttribute("aria-hidden", "true"); d.appendChild(asa); }
      const h = document.createElement("h2"); h.className = "nAvisoTitulo"; h.id = "nAvisoT" + Date.now();
      h.textContent = titulo || (tipo === "avisa" ? "Aviso" : "¿Seguir?");
      d.setAttribute("aria-labelledby", h.id);
      d.appendChild(h);
      if(cuerpo){ const c = document.createElement("div"); c.className = "nAvisoTexto"; pintaCuerpo(c, cuerpo); d.appendChild(c); }

      let campo = null;
      if(tipo === "pregunta"){
        campo = document.createElement(op.lineas > 1 ? "textarea" : "input");
        campo.className = "nAvisoCampo";
        if(op.lineas > 1) campo.rows = op.lineas; else campo.type = "text";
        campo.value = op.valor == null ? "" : String(op.valor);
        campo.setAttribute("aria-labelledby", h.id);
        d.appendChild(campo);
      }

      const pie = document.createElement("div"); pie.className = "nAvisoPie";
      let no = null;
      if(tipo !== "avisa"){
        no = document.createElement("button"); no.type = "button"; no.className = "btn"; no.value = "no";
        const siTxt = op.si || (tipo === "confirma" ? (mayus(verbo) || "Sí, seguir") : "Guardar");
        no.textContent = op.no || (siTxt === "Cancelar" ? "No" : "Cancelar");
        pie.appendChild(no);
      }
      const si = document.createElement("button"); si.type = "button";
      si.className = "btn primary" + (peligro ? " peligro" : ""); si.value = "si";
      si.textContent = tipo === "avisa" ? (op.si || "Entendido")
                     : (op.si || (tipo === "confirma" ? (mayus(verbo) || "Sí, seguir") : "Guardar"));
      pie.appendChild(si);
      d.appendChild(pie);

      let hecho = false;
      const fin = val => {
        if(hecho) return; hecho = true;
        d.classList.add("sale");
        const quita = () => { try{ d.close(); }catch(_){} d.remove();
          if(previo && previo.focus && document.contains(previo)) try{ previo.focus({preventScroll:true}); }catch(_){}
          resolve(val); };
        const sinMov = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        sinMov ? quita() : setTimeout(quita, 140);
      };
      const cancela = () => fin(tipo === "confirma" ? false : tipo === "pregunta" ? null : undefined);
      si.addEventListener("click", () => fin(tipo === "confirma" ? true : tipo === "pregunta" ? campo.value : undefined));
      if(no) no.addEventListener("click", cancela);
      d.addEventListener("cancel", e => { e.preventDefault(); cancela(); });
      d.addEventListener("click", e => { if(e.target === d) cancela(); });
      if(campo && campo.tagName === "INPUT")
        campo.addEventListener("keydown", e => { if(e.key === "Enter"){ e.preventDefault(); si.click(); } });

      document.body.appendChild(d);
      try{ d.showModal(); }catch(_){ d.setAttribute("open", ""); }
      (campo || (peligro && no) || si).focus();
      if(campo && campo.select) campo.select();
    }));
    cola = turno.catch(() => {});
    return turno;
  }

  window.nConfirma = (txt, op) => abre("confirma", txt, op);
  window.nAvisa    = (txt, op) => abre("avisa", txt, op);
  window.nPregunta = (txt, valor, op) => abre("pregunta", txt, Object.assign({valor: valor}, op || {}));

  /* 2) Las ✕ de cerrar y quitar. Eran una letra «✕» de distinto tamaño en
     cada pantalla. Aquí se marcan con la clase nX y nuvoor-2027.css les pone
     el mismo ícono y el mismo tamaño. Si no tenían nombre para el lector de
     pantalla, toman su title o «Quitar». El botón y su data-* no cambian. */
  function marcaX(raiz){
    (raiz || document).querySelectorAll("button:not(.nX), [role=button]:not(.nX)").forEach(b => {
      if(b.textContent.trim() !== "✕" || b.children.length) return;
      b.classList.add("nX");
      if(!b.getAttribute("aria-label")) b.setAttribute("aria-label", b.getAttribute("title") || "Quitar");
    });
  }
  let pendienteX = false;
  function pideX(){
    if(pendienteX) return; pendienteX = true;
    requestAnimationFrame(() => { pendienteX = false; try{ marcaX(); }catch(_){} });
  }
  /* 3) Avisos de abajo («Guardado», «Escribe el monto»…). La función toast()
     de cada página no cambia: aquí sólo se lee su texto para ponerle ícono.
     Palomita verde si salió bien, signo de admiración si falta algo o no se
     pudo, y una ruedita si dice que está trabajando («Leyendo…»). */
  const AVISO_INICIO = /^(no |ning[uú]n|palomea|marca al menos|ponle nombre|usa un (logo|archivo) de menos|para entregar|para guardar|la entrega la confirma|facturar lo hacen|la cotizaci[óo]n es para|ventas solo puede|la clave del sat|tu navegador no dej|nada |escribe|elige|escoge|falta|primero|revisa|esa |ese |esta |este |adjunta|agrega al menos|abre la caja|captura|cuenta el|confirma el|corr[ií]gel|debe |espera a|liga primero|aqu[ií] solo|archivo no|solo |s[óo]lo |pon |necesitas|hubo |error|algo |cambi[óo] el|con esos|cu[ée]ntanos)/i;
  const AVISO_DENTRO = /(hace falta|no se suben|sin turno abierto|no se pud|no pudo|error|fall[óo]|no est[áa]|todav[ií]a no|ya no |ya est[áa]|ya estaba|ya se pag|necesita|no es |no tiene|no puede|no se puede|no carg[óo]|no arranca|bloque[óo]|pasa de|tiene que|vac[ií]o)/i;
  const PROCESO = /(…|\.\.\.)\s*$|^(descargando|leyendo|subiendo|guardando|enviando|cargando|buscando|preparando)\b/i;
  function tonoToast(){
    document.querySelectorAll(".toast").forEach(t => {
      const m = (t.textContent || "").trim();
      const tono = PROCESO.test(m) ? "proceso" : (AVISO_INICIO.test(m) || AVISO_DENTRO.test(m)) ? "aviso" : "ok";
      if(t.getAttribute("data-tono") !== tono) t.setAttribute("data-tono", tono);
    });
  }

  /* 4) Pantallas vacías que dicen «Presiona + Técnica»: además del texto, el
     mismo botón ahí en medio. Sólo si en la pantalla hay un botón visible con
     ese texto exacto; el botón nuevo nada más le da clic a ese. */
  function botonVacio(){
    document.querySelectorAll(".empty:not([data-n27v])").forEach(v => {
      const b = [...v.querySelectorAll("b")].find(x => /^\+\s?\S/.test(x.textContent.trim()));
      if(!b){ v.setAttribute("data-n27v", "0"); return; }
      const txt = b.textContent.trim();
      const zona = v.closest("section[id^='tab-'], .modal, .card") || document;
      const buscar = r => [...r.querySelectorAll("button")].find(x =>
        x.textContent.trim() === txt && !x.closest(".empty") && !x.closest("[hidden]") && !x.disabled);
      const orig = buscar(zona) || (zona !== document && buscar(document));
      if(!orig) return;                       // se vuelve a intentar al siguiente cambio
      v.setAttribute("data-n27v", "1");
      const caja = document.createElement("div");
      caja.className = "nVacioAcc";
      const nb = document.createElement("button");
      nb.type = "button"; nb.className = "btn primary"; nb.textContent = txt;
      nb.addEventListener("click", () => orig.click());
      caja.appendChild(nb); v.appendChild(caja);
    });
  }

  /* 5) Teclado de números en el celular: los campos de cantidad o precio que
     no aceptan negativos (min="0" o más) piden el teclado numérico con punto. */
  function tecladoNumero(){
    document.querySelectorAll("input[type=number]:not([inputmode]):not([data-n27im])").forEach(i => {
      i.setAttribute("data-n27im", "");
      const min = i.getAttribute("min");
      if(min !== null && min !== "" && parseFloat(min) >= 0) i.setAttribute("inputmode", "decimal");
    });
  }

  function alCambiar(){
    try{ tonoToast(); botonVacio(); tecladoNumero(); }catch(_){}
    pideX();
  }
  function arrancaX(){
    marcaX(); tonoToast(); botonVacio(); tecladoNumero();
    new MutationObserver(alCambiar).observe(document.body, {subtree: true, childList: true, characterData: true});
  }
  if(document.body) arrancaX(); else document.addEventListener("DOMContentLoaded", arrancaX);
})();
