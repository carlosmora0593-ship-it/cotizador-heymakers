/* El link que recibe el cliente en WhatsApp, Messenger o Instagram: ve su diseño puesto en la prenda, lo mueve y lo aprueba.
   No hay cuenta ni se guarda nada en el teléfono. La clave va después del # para que no quede en registros de servidores.
   Todo lo decide la función nuvoor-mockup; la foto final la vuelve a pintar el servidor con lo que aquí se aprobó. */
(() => {
"use strict";
const $ = (s) => document.querySelector(s), pag = $("#pag");
const esc = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pesos = (n) => "$" + (Number(n) || 0).toLocaleString("es-MX", { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 });
const num = (n, d = 1) => (Math.round(n * 10 ** d) / 10 ** d).toLocaleString("es-MX", { maximumFractionDigits: d });
const dia = (f) => new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "long" }).format(new Date(f));
const clave = () => { const h = location.hash.replace(/^#/, ""), q = new URLSearchParams(location.search).get("t") || ""; return (h || q).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 60); };
const URL_F = String((window.CONFIG || {}).SUPABASE_URL || "").replace(/\/+$/, "") + "/functions/v1/nuvoor-mockup";
const IC = { luna: "M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z", sol: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4", ok: "M6 12.5l4 4L18 8", reloj: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2", deshace: "M8 5 4 9l4 4M4 9h10a6 6 0 0 1 0 12h-3", centra: "M12 3v4M12 17v4M3 12h4M17 12h4M9 9h6v6H9z", ojo: "M2.5 12S6 5.5 12 5.5 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z", baja: "M12 4v11M7 11l5 5 5-5M4 20h16" };
const ic = (k) => `<svg class="l" viewBox="0 0 24 24" aria-hidden="true"><path d="${IC[k]}"/></svg>`;
const TEC = { dtf: "DTF", serigrafia: "Serigrafía", vinil: "Vinil textil", sublimacion: "Sublimación", bordado: "Bordado" };
const V = { t: "", d: null, ed: null, med: null, cant: 0, sucio: false, guardado: 0, reloj: 0, confirma: false, ocupado: false, error: "", sin: false };
let tema = "claro"; try { if (localStorage.getItem("nv-tema") === "oscuro") tema = "oscuro"; } catch (e) { /* sin memoria del navegador */ }
const ponTema = () => { document.documentElement.dataset.tema = tema; const m = $("meta[name=theme-color]"); if (m) m.content = tema === "oscuro" ? "#131b2d" : "#ffffff"; }; ponTema();

async function pide(accion, d, ms = 30000) {
  const c = new AbortController(), r = setTimeout(() => c.abort(), ms);
  try {
    const h = { "Content-Type": "application/json" }; if (window.CONFIG && CONFIG.SUPABASE_ANON_KEY) h.apikey = CONFIG.SUPABASE_ANON_KEY;
    const x = await fetch(URL_F, { method: "POST", headers: h, body: JSON.stringify({ accion, t: V.t, ...d }), signal: c.signal, cache: "no-store" }), j = await x.json().catch(() => null);
    if (!x.ok || !j || !j.ok) { const e = new Error((j && j.error) || "No pude abrir tu diseño. Intenta otra vez."); e.estado = x.status; throw e; } return j;
  } catch (e) { if (e.estado) throw e; throw new Error("Parece que no hay buena señal. Revisa tu internet e intenta otra vez."); } finally { clearTimeout(r); }
}
const cab = (d) => `<header class="top"><div><span class="ini" aria-hidden="true">${esc((d.negocio || "N").trim()[0].toUpperCase())}</span><div><b>${esc(d.negocio || "Tu diseño")}</b><small>${d.titulo ? "Tu diseño en " + esc(d.propia ? "tu prenda" : d.titulo.toLowerCase()) : "Abriendo tu diseño"}</small></div><button class="tema" data-a="tema" aria-label="Cambiar entre día y noche">${ic(tema === "claro" ? "luna" : "sol")}</button></div></header>`;
const nuv = `<p class="nuv">Con <img src="../marca/n-64.png" alt=""><img class="pal" src="../marca/palabra-96.png" alt="Nuvoor"></p>`;
const conPrecio = () => V.d.precio != null, cantOk = () => V.cant >= 1 && V.cant <= 100000;

function cargando() { pag.innerHTML = cab({}) + `<div class="cargando" role="status" aria-label="Abriendo tu diseño"><div class="hue foto"></div></div>`; }
function mensaje(tit, txt, boton) { pag.innerHTML = cab(V.d || {}) + `<div class="solo"><span class="sello gris">${ic("reloj")}</span><h1>${esc(tit)}</h1><p>${esc(txt)}</p>${boton ? `<button class="b p" data-a="otra">${esc(boton)}</button>` : ""}${nuv}</div>`; pag.focus(); }

function aprobado() {
  const d = V.d, f = [["Prenda", d.propia ? "La tuya" : d.titulo]]; if (d.cm) f.push(["Diseño", num(d.cm) + " cm de ancho" + (TEC[d.tecnica] ? ", " + TEC[d.tecnica] : "")]); if (d.cantidad) f.push(["Piezas", Number(d.cantidad).toLocaleString("es-MX")]);
  if (d.folio) f.push(["Cotización", d.folio]); if (d.total) f.push(["Total con IVA", pesos(d.total)]);
  const sig = d.folio ? "Ya te mandamos al chat tu diseño y tu cotización en PDF." : d.chat ? "Ya te lo mandamos al chat. Ahí seguimos con tu pedido." : `${d.negocio} ya lo tiene. Escríbele por el chat para seguir con tu pedido.`;
  pag.innerHTML = cab(d) + `<div class="solo"><span class="sello">${ic("ok")}</span><h1>Diseño aprobado</h1><p>${esc(sig)}</p>${d.imagen ? `<img class="foto" src="${esc(d.imagen)}" alt="Tu diseño aprobado, puesto en la prenda">` : ""}<div class="fic">${f.map(([a, b]) => `<div><span>${esc(a)}</span><b>${esc(b)}</b></div>`).join("")}</div>${d.imagen ? `<button class="b" data-a="baja">${ic("baja")}Guardar la imagen</button>` : ""}${nuv}</div>`; pag.focus();
}
function editor() {
  const d = V.d;
  pag.innerHTML = cab(d) + `<div class="cuerpo"><div class="esc"><img id="previa" src="${esc(d.imagen || d.foto)}" alt="Tu diseño puesto en la prenda"><div class="mesa" id="mesa"></div><div class="cm" id="cm"></div><div class="car" id="car" role="status">Preparando para mover…</div></div>
    <section class="ctl" aria-label="Acomodar tu diseño"><p class="ay">${matchMedia("(pointer:fine)").matches ? "Arrástralo a su lugar. Las esquinas cambian el tamaño y el punto de arriba lo gira." : "Arrástralo con un dedo. Con dos dedos lo haces grande y lo giras."}</p><div id="avisos"></div>
      <label class="ran">Tamaño<input type="range" id="tam" min="3" max="60" step=".5" disabled><output id="otam"></output></label>
      <label class="ran">Giro<input type="range" id="gir" min="-180" max="180" step="1" disabled><output id="ogir"></output></label>
      <div class="her"><button class="b" data-a="centra" disabled>${ic("centra")}Centrar</button><button class="b" data-a="deshace" disabled>${ic("deshace")}Deshacer</button><button class="b" data-a="sin" aria-pressed="false" disabled>${ic("ojo")}Sin diseño</button></div>
      <details><summary>Más ajustes</summary><div><label class="chk"><input type="checkbox" id="esq"> Mover cada esquina, si la prenda está de lado</label><label class="chk" id="lfon" hidden><input type="checkbox" id="fon"> Quitar el fondo de mi diseño</label></div></details>
      ${conPrecio() ? `<div class="cant"><div><b>¿Cuántas piezas?</b><small>${pesos(d.precio)} por pieza, más IVA</small></div><div class="num"><button data-a="menos" aria-label="Una menos">−</button><input id="cant" type="number" inputmode="numeric" min="1" max="100000" value="${V.cant || ""}" aria-label="Piezas" placeholder="0"><button data-a="mas" aria-label="Una más">+</button></div><div class="tot" id="tot"></div></div>` : ""}
      <div class="pie" id="pie"></div>${nuv}</section></div>`;
  total(); pie();
}
function total() { const t = $("#tot"); if (!t) return; const s = V.d.precio * (cantOk() ? V.cant : 0), T = Math.round(s * 116) / 100; t.innerHTML = s ? `<span>Total con IVA</span><b>${pesos(T)}</b>` : "<span>Escribe cuántas quieres y ves tu total.</span>"; }
function pie() {
  const p = $("#pie"); if (!p) return; const m = V.med, d = V.d;
  p.innerHTML = V.confirma
    ? `<div role="dialog" aria-label="Aprobar tu diseño"><h2>¿Así lo quieres?</h2><p>${m ? num(m.w) + " × " + num(m.h) + " cm" : ""} en ${esc(d.propia ? "tu prenda" : d.titulo.toLowerCase())}${conPrecio() && cantOk() ? `, ${V.cant.toLocaleString("es-MX")} ${V.cant === 1 ? "pieza" : "piezas"}` : ""}. Después de aprobar ya no se mueve aquí.</p>${V.error ? `<p class="av mal" role="alert">${esc(V.error)}</p>` : ""}<div class="dos"><button class="b" data-a="no" ${V.ocupado ? "disabled" : ""}>Seguir moviendo</button><button class="b p" data-a="si" ${V.ocupado ? "disabled" : ""}>${V.ocupado ? "Aprobando…" : "Sí, aprobar"}</button></div></div>`
    : `<div><button class="b p" data-a="aprueba" ${V.ed ? "" : "disabled"}>Aprobar mi diseño</button><small>${d.vence ? "Este link vence el " + dia(d.vence) + ". Aprobar no cobra nada." : "Aprobar no cobra nada."}</small></div>`;
}
function alCambiar(x) {
  V.med = x; $("#cm").innerHTML = `<span>${num(x.w)} × ${num(x.h)} cm</span>`; const t = $("#tam"), g = $("#gir"); if (document.activeElement !== t || x.fin) t.value = x.w; $("#otam").textContent = num(x.w) + " cm"; if (document.activeElement !== g || x.fin) g.value = x.giro; $("#ogir").textContent = Math.round(x.giro) + "°";
  const b = $('[data-a="deshace"]'); if (b) b.disabled = !x.deshacer; if (x.fin) { V.sucio = true; guardaLuego(); avisos(); }
}
function avisos() {
  const m = V.med, L = []; if (!m) return; if (V.ed && !V.ed.seguro && V.d.propia) L.push("No distinguimos bien la orilla de tu prenda. Acomódalo tú donde lo quieres."); if (m.fuera > .04 && V.ed.analisis.M) L.push("Una parte se sale de la tela y no se imprimiría."); if (m.pierde) L.push("Parte de tu diseño es casi del color de la tela y no se va a notar."); if (m.ppp < 90) L.push("A este tamaño tu imagen se puede ver borrosa. Si tienes una más grande, mándala por el chat.");
  $("#avisos").innerHTML = L.length ? `<p class="av">${L.map(esc).join("<br>")}</p>` : "";
}
// Lo que va moviendo se guarda solo, a lo más una vez cada 8 segundos y al salir de la página.
function guardaLuego() { clearTimeout(V.reloj); V.reloj = setTimeout(guarda, Math.max(1500, 8000 - (Date.now() - V.guardado))); }
async function guarda() { if (!V.sucio || !V.ed || V.ocupado || V.d.estado === "aprobado") return; V.sucio = false; V.guardado = Date.now(); await pide("guarda", cambios()).catch(() => { /* si falla, se guarda con el siguiente cambio o al aprobar */ }); }
const cambios = () => ({ acomodo: V.ed.acomodo(), quita_fondo: $("#fon") ? $("#fon").checked : V.d.quita_fondo !== false, ...(cantOk() ? { cantidad: V.cant } : {}) });

async function abre() {
  V.t = clave(); if (V.ed) { V.ed.cierra(); V.ed = null; } V.confirma = false; V.error = "";
  if (V.t.length < 40) return mensaje("Falta tu link", "Abre esta página con el link que te mandaron por WhatsApp, Messenger o Instagram.");
  cargando(); let d; try { d = await pide("ver", {}); } catch (e) { return e.estado === 404 ? mensaje("Este link ya venció", "Escríbele al negocio por el chat y te mandan uno nuevo.") : mensaje("No se pudo abrir", e.message, "Intentar otra vez"); }
  V.d = d; V.cant = Number(d.cantidad) || 0; document.title = "Tu diseño · " + d.negocio; if (d.estado === "aprobado") return aprobado();
  if (!d.foto || !d.diseno) return mensaje("Falta una foto", "Escríbele al negocio por el chat para seguir con tu diseño.");
  editor();
  try {
    V.ed = await window.NuvoorEditorMockup($("#mesa"), d, { alCambiar: (x) => V.ed ? alCambiar(x) : (V.med = x) });
    $("#previa").remove(); $("#car").remove(); const t = $("#tam"); t.max = Math.max(20, Math.round(V.ed.maxCm)); t.disabled = $("#gir").disabled = false; document.querySelectorAll(".her .b").forEach((b) => { b.disabled = false; }); $("#lfon").hidden = !V.ed.conFondo; $("#fon").checked = d.quita_fondo !== false; alCambiar(V.med); avisos(); pie();
  } catch (e) { $("#car").textContent = "No se pudo preparar para mover. Recarga la página, o pide el cambio por el chat."; }
}
async function aprueba() {
  V.ocupado = true; V.error = ""; clearTimeout(V.reloj); pie();
  try { const r = await pide("aprueba", cambios(), 90000); V.d = r; V.ed.cierra(); V.ed = null; aprobado(); scrollTo(0, 0); } catch (e) { V.error = e.message; } V.ocupado = false; pie();
}
const ponCant = (n) => { V.cant = Math.max(0, Math.min(100000, Math.round(Number(n) || 0))); total(); pie(); V.sucio = true; guardaLuego(); };
pag.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-a]"); if (!b || b.disabled) return; const a = b.dataset.a;
  if (a === "tema") { tema = tema === "claro" ? "oscuro" : "claro"; try { localStorage.setItem("nv-tema", tema); } catch (x) { /* sin memoria */ } ponTema(); b.innerHTML = ic(tema === "claro" ? "luna" : "sol"); }
  else if (a === "otra") abre(); else if (a === "centra") V.ed.centra(); else if (a === "deshace") V.ed.deshace();
  else if (a === "sin") { V.sin = !V.sin; b.setAttribute("aria-pressed", V.sin); b.lastChild.textContent = V.sin ? "Con diseño" : "Sin diseño"; V.ed.sinDiseno(V.sin); }
  else if (a === "mas" || a === "menos") { ponCant(V.cant + (a === "mas" ? 1 : -1)); $("#cant").value = V.cant || ""; }
  else if (a === "aprueba") { if (V.sin) $('[data-a="sin"]').click(); V.confirma = true; V.error = ""; pie(); $('[data-a="si"]').focus(); } else if (a === "no") { V.confirma = false; pie(); } else if (a === "si") aprueba();
  else if (a === "baja") { b.disabled = true; try { const u = URL.createObjectURL(await (await fetch(V.d.imagen)).blob()), l = document.createElement("a"); l.href = u; l.download = "mi-diseno.jpg"; l.click(); setTimeout(() => URL.revokeObjectURL(u), 4000); } catch (x) { b.textContent = "Deja presionada la imagen para guardarla"; } b.disabled = false; }
});
let arr = false; pag.addEventListener("input", (e) => { const i = e.target; if (i.id === "tam" || i.id === "gir") { if (!arr) { V.ed.empieza(); arr = true; } V.ed.pon(i.id === "tam" ? { cm: +i.value } : { giro: +i.value }); } else if (i.id === "cant") ponCant(i.value); else if (i.id === "esq") V.ed.esquinas(i.checked); else if (i.id === "fon") V.ed.quitaFondo(i.checked); });
pag.addEventListener("change", (e) => { if (e.target.id === "tam" || e.target.id === "gir") { arr = false; V.ed.termina(); } });
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") { clearTimeout(V.reloj); guarda(); } });
addEventListener("hashchange", abre); abre(); window.__mockup = V;
})();
