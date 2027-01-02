/* Nuvoor CRM · mockups con foto real (SQL 180 y función nuvoor-mockup).
   Dos pantallas: Ajustes → Mockups (las fotos del negocio, sus medidas y cuánto le queda) y el mockup de una plática
   (moverlo, cambiar de prenda, mandarlo con su link). nexus.js llama a este archivo; sin el SQL 180 no cambia nada.
   Las ventanas viven fuera de #nexus porque esa página se vuelve a dibujar completa a cada rato. */
(function () {
  "use strict";
  let X = null;   // lo que presta nexus.js: { S, DEMO, rpc, esc, dinero, aviso, leeError, pinta, cargaBandeja, funcion, sesion, esDueno, vendibles }
  const M = () => window.NuvoorMotor, V = { falta: null, cfg: null, fotos: {}, deHilo: null, lista: [], minis: {}, ed: null, capa: null, abierto: null, ocupado: false, sel: null };
  const ZONAS = { pecho: "Pecho", grande: "Frente completo", bolsillo: "Pecho, a un lado", gorra: "Frente de la gorra" }, TEC = { dtf: "DTF", serigrafia: "Serigrafía", vinil: "Vinil textil", sublimacion: "Sublimación", bordado: "Bordado" };
  const MUESTRAS = [["blanca", "Playera blanca", "pecho", 51], ["negra", "Playera negra", "pecho", 51], ["azul", "Playera azul", "pecho", 51], ["blanca2", "Playera blanca, otra", "pecho", 51], ["sudadera", "Sudadera gris", "pecho", 56], ["gorra", "Gorra", "gorra", 18]];
  const num = (n, d = 1) => (Math.round(n * 10 ** d) / 10 ** d).toLocaleString("es-MX", { maximumFractionDigits: d }), MB = (b) => num(b / 1048576, b < 10485760 ? 1 : 0);
  const espera = (ms) => new Promise((r) => setTimeout(r, ms)), ruta = (n) => "img/prendas/" + n;
  const falta = (e) => /nexus_mockup|PGRST202|Could not find the function|42883|SQL 180/i.test(String((e && (e.message || e.code)) || "") + ((e && e.code) || ""));

  /* ---------- servidor ---------- */
  async function pide(accion, d) {
    if (X.DEMO) return demo(accion, d || {});
    let r; const tok = await X.sesion();
    try { r = await fetch(String(window.CONFIG.SUPABASE_URL).replace(/\/+$/, "") + "/functions/v1/nuvoor-mockup", { method: "POST", headers: { "Content-Type": "application/json", apikey: window.CONFIG.SUPABASE_ANON_KEY, Authorization: "Bearer " + tok }, body: JSON.stringify({ accion, ...d }) }); }
    catch (e) { throw new Error("No pude hablar con la función nuvoor-mockup. Revisa que esté publicada en Supabase."); }
    if (r.status === 404) { const j = await r.json().catch(() => null); throw new Error((j && j.error) || "Falta publicar la función nuvoor-mockup en Supabase."); }
    const j = await r.json().catch(() => ({})); if (!r.ok || !j.ok) throw new Error(j.error || "Algo falló. Intenta de nuevo."); return j;
  }
  const rpc = (n, a) => (X.DEMO ? demo(n, a) : X.rpc(n, a));

  async function cargaConfig(conFotos) {
    try { V.cfg = await rpc("nexus_mockup_config", { p_negocio: X.S.negocio.id }); V.falta = false; } catch (e) { V.falta = falta(e); if (!V.falta) throw e; return; }
    if (conFotos && V.cfg.prendas.some((p) => p.con_foto && !V.fotos[p.id])) try { V.fotos = (await pide("fotos", { negocio: X.S.negocio.id })).fotos || {}; } catch (e) { V.error = X.leeError(e); }
  }
  // Los mockups de la plática abierta. Se pide junto con los mensajes.
  async function cargaHilo(platica) {
    if (V.falta) return; const nueva = V.deHilo !== platica; if (nueva) { V.lista = []; V.deHilo = platica; }
    try { V.lista = ((await rpc("nexus_mockups_de", { p_platica: platica })) || {}).mockups || []; V.falta = false; } catch (e) { if (falta(e)) V.falta = true; }
  }

  /* ---------- en la plática ---------- */
  const estado = (m) => m.estado === "aprobado" ? ["ok", "Aprobado" + (m.aprobado_por === "link" ? " en el link" : m.aprobado_por === "chat" ? " en el chat" : "")] : m.sin_archivos || m.estado === "cerrado" || m.vencido ? ["", "Venció"] : m.estado === "listo" ? ["aviso", "Esperando al cliente"] : ["aviso", m.paso === "prenda" ? "Falta escoger la prenda" : m.paso === "diseno" ? "Falta su diseño" : "Sin mandar"];
  function vTira() {
    if (V.falta !== false) return ""; const m = V.lista.find((x) => !x.sin_archivos && x.estado !== "cerrado"); if (!m) return ""; const [c, t] = estado(m), e = X.esc;
    return `<div class="mkx-tira"><div class="mkx-mini" ${m.pintado ? `data-mkfoto="${e(m.id)}"` : ""}>${V.minis[m.id] ? `<img src="${e(V.minis[m.id])}" alt="">` : ""}</div><div class="mkx-txt"><b>Mockup en ${e(m.propia ? "la prenda del cliente" : (m.titulo || "una prenda").toLowerCase())}</b><small>${[m.cm ? num(m.cm) + " cm de ancho" : "", m.cantidad ? num(m.cantidad, 0) + (m.cantidad === 1 ? " pieza" : " piezas") : "", m.nota ? e(m.nota) : ""].filter(Boolean).join(" · ") || "Todavía sin medida"}</small></div><span class="pill ${c}">${t}</span><button class="btn mini" data-mkx="abre" data-id="${e(m.id)}">Abrir mockup</button></div>`;
  }
  // Botones y miniatura dentro de una burbuja. Regresa null si no toca (y nexus.js dibuja lo de siempre).
  function enMensaje(m) {
    if (V.falta !== false) return null; const e = X.esc, k = m.media || {};
    if (m.de === "cliente") return m.clase === "imagen" || (m.clase === "documento" && /^image\//.test(k.mime || "")) ? { boton: `<button class="btn mini" data-mkx="arma" data-id="${e(m.id)}">Ponerlo en una prenda</button>`, foto: "" } : null;
    if (!k.mockup || k.mockup === true) return null; const id = k.mockup;
    if (k.borrado) return { boton: `<span class="pill">La foto ya se borró</span>`, foto: "" };
    return { boton: `<button class="btn mini" data-mkx="abre" data-id="${e(id)}">Abrir mockup</button>`, foto: `<div class="mkx-foto" data-mkfoto="${e(id)}" data-msj="${e(m.id)}">${V.minis[m.id] ? `<img src="${e(V.minis[m.id])}" alt="Mockup que recibió el cliente">` : ""}</div>` };
  }
  const pidiendo = new Set();
  // Después de cada dibujo: pide las miniaturas que falten (una sola vez) y pone la sección de Ajustes.
  function trasPintar(raiz) {
    const a = raiz.querySelector("#mkAjuste"); if (a) ajuste(a);
    raiz.querySelectorAll("[data-mkfoto]").forEach(async (d) => { const k = d.dataset.msj || d.dataset.mkfoto; if (V.minis[k] || pidiendo.has(k)) return; pidiendo.add(k);
      try { const u = d.dataset.msj && !X.DEMO ? (await X.funcion("archivo", { mensaje: k })).url : (await pide("equipo_ver", { mockup: d.dataset.mkfoto })).imagen; V.minis[k] = u; const q = raiz.querySelector(d.dataset.msj ? `[data-msj="${k}"]` : `.mkx-mini[data-mkfoto="${k}"]`); if (q && u) { q.innerHTML = `<img src="${X.esc(u)}" alt="Mockup que recibió el cliente">`; const h = raiz.querySelector(".msgs"); if (h && d.dataset.msj) q.firstChild.onload = () => { h.scrollTop = h.scrollHeight; }; } } catch (e) { /* se queda el botón para abrirlo */ } });
  }

  /* ---------- ventanas ---------- */
  function capa(html, clase = "") { const a = V.abierto, q = V.sel; cierra(); V.abierto = a; V.sel = q; V.capa = document.createElement("div"); V.capa.className = "mkx-capa " + clase; V.capa.innerHTML = `<section class="mkx-hoja" role="dialog" aria-modal="true">${html}</section>`; document.body.append(V.capa); document.body.classList.add("mkx-fijo"); V.capa.addEventListener("click", alTocar); V.capa.addEventListener("input", alEscribir); V.capa.addEventListener("change", alCambiarCampo); V.capa.addEventListener("keydown", (e) => { if (e.key === "Escape") cierra(); }); const f = V.capa.querySelector("[data-mkx=cierra]"); if (f) f.focus(); return V.capa; }
  function cierra() { if (V.ed) V.ed.cierra(); V.ed = null; if (V.capa) V.capa.remove(); V.capa = null; V.abierto = null; V.sel = null; document.body.classList.remove("mkx-fijo"); }
  const $ = (s) => V.capa && V.capa.querySelector(s), dice = (t, mal) => { const a = $(".mkx-av"); if (a) { a.hidden = !t; a.textContent = t || ""; a.classList.toggle("mal", !!mal); } };
  const cab = (t, s) => `<header class="mkx-cab"><div><h2>${X.esc(t)}</h2>${s ? `<div class="sub">${X.esc(s)}</div>` : ""}</div><button class="btn" data-mkx="cierra">Cerrar</button></header>`;
  const controles = `<label class="mkx-ran">Tamaño<input type="range" id="mkTam" min="2" max="60" step=".5" disabled><output id="mkTamO"></output></label><label class="mkx-ran">Giro<input type="range" id="mkGir" min="-180" max="180" step="1" disabled><output id="mkGirO"></output></label><div class="mkx-fila"><button class="btn" data-mkx="centra">Centrar</button><button class="btn" data-mkx="deshace">Deshacer</button><label class="mkx-chk"><input type="checkbox" id="mkEsq"> Mover cada esquina</label><label class="mkx-chk" id="mkFonL" hidden><input type="checkbox" id="mkFon"> Quitar el fondo del diseño</label></div>`;
  async function monta(d, alMover) {
    if (V.ed) { V.ed.cierra(); V.ed = null; } const mesa = $("#mkMesa"); mesa.innerHTML = '<div class="sub">Abriendo la foto…</div>';
    const pon = (x) => { V.med = x; const t = $("#mkTam"), g = $("#mkGir"); if (!t) return; $("#mkCm").textContent = num(x.w) + " × " + num(x.h) + " cm"; $("#mkTamO").textContent = num(x.w) + " cm"; $("#mkGirO").textContent = Math.round(x.giro) + "°"; if (document.activeElement !== t || x.fin) t.value = x.w; if (document.activeElement !== g || x.fin) g.value = x.giro; if (x.fin) V.movio = true; if (alMover) alMover(x); };
    V.ed = await window.NuvoorEditorMockup(mesa, d, { alCambiar: pon }); const t = $("#mkTam"); if (!t) return; t.max = Math.max(12, Math.round(V.ed.maxCm)); t.disabled = $("#mkGir").disabled = false; $("#mkFonL").hidden = !V.ed.conFondo || d.ejemplo; $("#mkFon").checked = d.quita_fondo !== false; V.movio = false; pon({ ...V.med, fin: false }); t.value = V.med.w; $("#mkGir").value = V.med.giro;
  }

  /* ---------- el mockup de una plática ---------- */
  async function abre(id) {
    capa(cab("Mockup", "Abriendo…") + '<div class="mkx-cuerpo"><div class="sub">Abriendo…</div></div>');
    try { if (!V.cfg) await cargaConfig(true); else if (!Object.keys(V.fotos).length) await cargaConfig(true); V.abierto = await pide("equipo_ver", { mockup: id }); } catch (e) { capa(cab("Mockup") + `<div class="mkx-cuerpo"><div class="msg mal">${X.esc(X.leeError(e))}</div></div>`); return; }
    await vMockup();
  }
  async function vMockup() {
    const m = V.abierto, e = X.esc, fin = m.estado === "aprobado", con = (V.cfg.prendas || []).filter((p) => p.con_foto && p.activo), viva = m.foto && m.diseno && !m.vencido && !fin;
    const sub = [m.cliente, m.pieza ? m.pieza + (m.precio != null ? ", " + X.dinero(m.precio) + " más IVA" : "") : ""].filter(Boolean).join(" · ");
    capa(cab(fin ? "Mockup aprobado" : "Mockup en " + (m.propia ? "la prenda del cliente" : (m.titulo || "una prenda").toLowerCase()), sub) + `<div class="mkx-cuerpo"><div class="mkx-esc"><div class="mkx-mesa" id="mkMesa">${!viva && m.imagen ? `<img src="${e(m.imagen)}" alt="Mockup">` : !viva ? '<div class="sub">Escoge una prenda para ver el diseño puesto.</div>' : ""}</div>${viva ? '<span class="mkx-cm" id="mkCm"></span>' : ""}</div>
      <div class="mkx-ctl"><p class="mkx-av msg aviso" ${m.nota && !fin ? "" : "hidden"}>${m.nota ? "Revisa esto: " + e(m.nota) + "." : ""}</p>
        ${fin ? `<div class="msg">${m.aprobado_el ? "El cliente lo aprobó el " + new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }).format(new Date(m.aprobado_el)) + "." : "Aprobado."} Ya no se mueve.</div><dl class="mkx-dl"><div><dt>Prenda</dt><dd>${e(m.propia ? "La del cliente" : m.titulo)}</dd></div><div><dt>Diseño</dt><dd>${m.cm ? num(m.cm) + " cm de ancho, " : ""}${TEC[m.tecnica] || ""}</dd></div><div><dt>Piezas</dt><dd>${m.cantidad ? num(m.cantidad, 0) : "Falta preguntarle"}</dd></div></dl><p class="sub">Las fotos se guardan 60 días desde que se aprueba. Baja el diseño original antes de mandarlo a producir.</p>`
        : m.vencido ? '<div class="msg aviso">El link de este mockup ya venció. Desde la foto que mandó el cliente puedes hacer otro.</div>'
        : `${viva ? controles : ""}<b class="mkx-tit">Prenda</b><div class="mkx-prendas">${m.propia ? `<button aria-pressed="true"><span class="mkx-pf" style="background-image:url('${e(m.foto)}')"></span>La del cliente</button>` : ""}${con.map((p) => `<button data-mkx="prenda" data-id="${e(p.id)}" aria-pressed="${!m.propia && m.prenda_id === p.id}"><span class="mkx-pf" style="background-image:url('${e(V.fotos[p.id] || "")}')"></span>${e(p.nombre)}</button>`).join("")}</div>${con.length ? "" : `<div class="sub">Todavía no subes fotos de tus prendas. Se hace en Ajustes → Mockups.</div>`}
          ${viva ? `<label class="campo">Mensaje para el cliente<textarea id="mkTexto" maxlength="900" placeholder="Si lo dejas vacío va el de siempre: medida, precio y cómo aprobarlo."></textarea></label><div class="mkx-fila"><button class="btn pri" data-mkx="manda">Mandar al cliente</button><button class="btn" data-mkx="guarda">Guardar</button></div>` : ""}`}
        <div class="mkx-fila">${m.imagen ? '<button class="btn" data-mkx="baja">Bajar la imagen</button>' : ""}${m.diseno ? '<button class="btn" data-mkx="original">Bajar el diseño original</button>' : ""}${viva ? '<button class="btn" data-mkx="copia">Copiar link</button>' : ""}</div>
        ${viva ? '<p class="sub">El cliente recibe la foto con un link. Ahí lo mueve y lo aprueba, sin cuenta. Vence el ' + new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "long" }).format(new Date(m.vence)) + ".</p>" : ""}</div></div>`, "ancha");
    if (viva) try { await monta(m); } catch (x) { dice("No pude abrir la foto para moverla. " + X.leeError(x), true); }
  }
  async function guarda(extra = {}) { // vuelve a pintar en el servidor sólo si algo cambió
    if (!V.movio && !Object.keys(extra).length) return; const r = await pide("equipo_guarda", { mockup: V.abierto.id, ...(V.ed && !extra.prenda_id ? { acomodo: V.ed.acomodo(), quita_fondo: $("#mkFon").checked } : {}), ...extra }); V.abierto = r; delete V.minis[r.id]; pidiendo.delete(r.id); V.movio = false; return r;
  }
  const trabaja = async (b, t, fn) => { const a = b.textContent; b.disabled = true; b.textContent = t; while (V.ocupado) await espera(50); if (!b.isConnected) return; V.ocupado = true; dice(""); try { await fn(); } catch (e) { dice(X.leeError(e), true); } V.ocupado = false; if (b.isConnected) { b.disabled = false; b.textContent = a; } };
  async function arma(id) { // desde la foto que mandó el cliente
    capa(cab("Mockup", "Preparando la foto del cliente…") + '<div class="mkx-cuerpo"><div class="sub">Bajando la foto y poniéndola en tu prenda. Tarda unos segundos.</div></div>');
    try { const r = X.DEMO ? demo("mockup_arma", { mensaje: id }) : await X.funcion("mockup_arma", { mensaje: id, rol: "diseno" }); await abre(r.id); await cargaHilo(X.S.abierta); X.pinta(); }
    catch (e) { capa(cab("Mockup") + `<div class="mkx-cuerpo"><div class="msg mal">${X.esc(X.leeError(e))}</div></div>`); }
  }

  /* ---------- Ajustes → Mockups ---------- */
  function costo(p, cm, alto) { const a = (cm || 0) * (alto || 0), n = (v) => Number(v) || 0; return { prenda: n(p.costo_prenda), imp: a * n(p.costo_cm2), mano: n(p.costo_mano), area: a, puesto: p.costo_prenda != null || p.costo_cm2 != null || p.costo_mano != null }; }
  const piezaDe = (p) => X.vendibles().find((b) => b.id === p.base_id);
  function queda(p) { const b = piezaDe(p); if (!b) return null; const A = p.acomodo, cm = A && A.cm || 28, c = costo(p, cm, A && A.alto || cm * .7), t = c.prenda + c.imp + c.mano; return { precio: Number(b.precio), costo: t, queda: Number(b.precio) - t, puesto: c.puesto, c }; }
  async function ajuste(el) {
    const e = X.esc; if (V.falta) { el.innerHTML = '<section class="tarj"><div class="sub">Falta correr el SQL 180 en Lab → Base de datos para usar los mockups con foto.</div></section>'; return; }
    if (!V.cfg) { el.innerHTML = '<section class="tarj sub">Abriendo…</section>'; try { await cargaConfig(true); } catch (x) { el.innerHTML = `<section class="tarj"><div class="msg mal">${e(X.leeError(x))}</div></section>`; return; } if (el.isConnected) ajuste(el); return; }
    const c = V.cfg, d = X.esDueno(), u = c.uso || { negocio: 0, tope: 1 }, sw = (k, t, s) => `<label class="mkx-sw"><input type="checkbox" data-mkcfg="${k}" ${c[k] ? "checked" : ""} ${d ? "" : "disabled"}><span><b>${t}</b><small>${s}</small></span></label>`, listas = c.prendas.filter((p) => p.con_foto && p.activo).length;
    el.innerHTML = `<section class="tarj"><h2>Que tu cliente se vea su diseño puesto</h2><div class="sub" style="margin-bottom:8px">Te manda su logo por WhatsApp, Messenger o Instagram y recibe la foto de tu prenda con su diseño ya puesto, más un link para moverlo y aprobarlo.</div>
        ${sw("activo", "Mandar mockups solos", listas ? "Cuando un cliente mande su diseño, sale la foto sin que hagas nada." : "Cuando un cliente mande su diseño. Sube primero la foto de una prenda; mientras, sólo funciona con fotos que mande el cliente.")}${sw("cotiza", "Al aprobar, mandar la cotización en PDF", "Con el precio de tu catálogo. Si faltan las piezas, se las pregunta.")}${sw("al_momento", "No esperar en tu horario", "Si alguien de tu equipo está atendiendo, el mockup sale de todos modos.")}</section>
      <section class="tarj"><div class="cabtarj"><h2>Tus prendas</h2><span class="sub">${c.prendas.length ? c.prendas.length + (c.prendas.length === 1 ? " foto" : " fotos") : "Una foto por producto y color"}</span></div>
        <div class="mkx-rej">${c.prendas.map((p) => { const q = queda(p), b = piezaDe(p); return `<button class="mkx-pr" data-mkx="edita" data-id="${e(p.id)}"><span class="mkx-pf" style="background-image:url('${e(V.fotos[p.id] || "")}')"></span><b>${e(p.nombre)}</b><small>${b ? X.dinero(b.precio) + " más IVA" : "Sin precio: lígala a tu catálogo"}</small>${d && q ? q.puesto ? `<span class="pill ${q.queda > 0 ? "ok" : "aviso"}">${q.queda > 0 ? "Te quedan " + X.dinero(Math.round(q.queda)) : "Pierdes " + X.dinero(Math.round(-q.queda))}</span>` : '<span class="pill">Falta tu costo</span>' : ""}${p.activo ? "" : '<span class="pill">Apagada</span>'}</button>`; }).join("")}
          ${d ? `<label class="mkx-pr sube"><input type="file" accept="image/png,image/jpeg,image/webp" id="mkSube" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V5M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg><b>Subir foto</b><small>Extendida, de frente, en un fondo de otro color</small></label><button class="mkx-pr sube" data-mkx="muestras"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v14H4zM4 15l5-5 4 4 3-3 4 4M15.500 9h.01"/></svg><b>Usar una de muestra</b><small>Para empezar hoy mientras tomas las tuyas</small></button>` : ""}</div><div id="mkAv" class="msg mal" hidden></div></section>
      <div class="dos"><section class="tarj"><h2>Cuando el cliente pone la prenda</h2><div class="sub" style="margin-bottom:10px">Manda la foto de su playera y sobre esa se pone su diseño. Aquí dices qué le cobras.</div>
          <label class="campo">Servicio de tu catálogo<select data-mkcfg="propia_id" ${d ? "" : "disabled"}><option value="">Sin precio: lo cotiza una persona</option>${X.vendibles().map((b) => `<option value="${e(b.id)}" ${c.propia_id === b.id ? "selected" : ""}>${e(b.titulo)}, ${X.dinero(b.precio)}</option>`).join("")}</select></label>
          <label class="campo" style="margin-top:8px">Ancho de la prenda, de axila a axila (cm)<input type="number" inputmode="decimal" min="5" max="300" step="1" data-mkcfg="propia_ancho" value="${e(c.propia_ancho)}" ${d ? "" : "disabled"}></label><div class="sub" style="margin-top:4px">No se puede medir en la foto: con este número se calculan los centímetros del diseño.</div></section>
        <section class="tarj"><h2>Este mes</h2><dl class="mkx-dl"><div><dt>Mockups hechos</dt><dd>${num((c.mes || {}).hechos || 0, 0)}</dd></div><div><dt>Aprobados</dt><dd>${num((c.mes || {}).aprobados || 0, 0)}</dd></div><div><dt>Espacio que usas</dt><dd>${MB(u.negocio)} de ${MB(u.tope)} MB</dd></div></dl><div class="barra"><i style="width:${Math.min(100, u.negocio / u.tope * 100)}%"></i></div><div class="sub" style="margin-top:8px">Las fotos son privadas. Lo que no se aprueba se borra a los ${c.dias} días, y lo aprobado a los 60.</div></section></div>`;
  }
  async function reduce(f, max = 1200) { const u = typeof f === "string" ? f : URL.createObjectURL(f); let im; try { im = await window.NuvoorEditorMockup.carga(u); } catch (e) { throw new Error("No pude abrir esa foto. Guárdala como JPG o PNG e intenta otra vez."); } const px = window.NuvoorEditorMockup.crudo(im, max), c = document.createElement("canvas"); c.width = px.width; c.height = px.height; const x = c.getContext("2d", { willReadFrequently: true }); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); if (typeof f !== "string") URL.revokeObjectURL(u); await espera(10); const an = M().analiza(x.getImageData(0, 0, c.width, c.height), { max: 720 }); return { foto: c.toDataURL("image/jpeg", .84), medidas: M().medidas(an), an }; }
  async function nuevaPrenda(f, datos) {
    capa(cab("Nueva prenda", "Revisando la foto…") + '<div class="mkx-cuerpo"><div class="sub">Buscando la prenda en la foto.</div></div>');
    try { const r = await reduce(f), b = X.vendibles().find((q) => q.titulo.toLowerCase().includes((datos.nombre || "~").toLowerCase())); const g = await rpc("nexus_mockup_guarda_prenda", { p_negocio: X.S.negocio.id, p_id: null, p: { ...datos, ...(b ? { base_id: b.id } : {}) } }); try { V.fotos[g.id] = (await pide("sube_foto", { prenda: g.id, foto: r.foto, medidas: r.medidas })).url; } catch (e) { await rpc("nexus_mockup_quita_prenda", { p_id: g.id }).catch(() => {}); throw e; } await cargaConfig(false); await vPrenda(g.id, r.an.seguro ? "" : "En esta foto " + r.an.nota + ". Acomoda el diseño donde va, o toma otra sobre un fondo de otro color."); }
    catch (e) { capa(cab("Nueva prenda") + `<div class="mkx-cuerpo"><div class="msg mal">${X.esc(X.leeError(e))}</div></div>`); }
  }
  function muestras() { capa(cab("Fotos de muestra", "Son de uso libre y sin marcas. Cámbialas por las tuyas cuando las tengas.") + `<div class="mkx-cuerpo una"><div class="mkx-rej">${MUESTRAS.map(([k, n], i) => `<button class="mkx-pr" data-mkx="muestra" data-i="${i}"><span class="mkx-pf" style="background-image:url('${ruta(k + ".jpg")}')"></span><b>${n}</b></button>`).join("")}</div></div>`); }
  async function vPrenda(id, av) {
    const p = { ...V.cfg.prendas.find((x) => x.id === id) }, e = X.esc, d = X.esDueno(); if (!p.id) return; if (p.nombre === "Prenda nueva") { p.nombre = ""; p.activo = true; } V.sel = p;
    const campo = (k, t, s, paso) => `<label class="mkx-cam"><span>${t}<small>${s}</small></span><span class="mkx-inu">$<input type="number" inputmode="decimal" min="0" step="${paso}" data-mkp="${k}" value="${p[k] == null ? "" : e(p[k])}" placeholder="0"></span></label>`;
    capa(cab(p.nombre || "Prenda nueva", "Deja el diseño donde lo pones siempre. Así sale en cada mockup.") + `<div class="mkx-cuerpo"><div class="mkx-esc"><div class="mkx-mesa" id="mkMesa"></div><span class="mkx-cm" id="mkCm"></span></div><div class="mkx-ctl"><p class="mkx-av msg aviso" ${av ? "" : "hidden"}>${e(av || "")}</p>${controles}
        <div class="form"><label class="campo">Nombre que ve el cliente<input data-mkp="nombre" maxlength="40" placeholder="Playera negra" value="${e(p.nombre)}"></label><label class="campo">Producto de tu catálogo<select data-mkp="base_id"><option value="">Sin precio</option>${X.vendibles().map((b) => `<option value="${e(b.id)}" ${p.base_id === b.id ? "selected" : ""}>${e(b.titulo)}, ${X.dinero(b.precio)}</option>`).join("")}</select></label>
          <label class="campo">Ancho de la prenda (cm)<input type="number" inputmode="decimal" min="2" max="300" data-mkp="ancho_cm" value="${e(p.ancho_cm)}"></label><label class="campo">Técnica<select data-mkp="tecnica">${Object.entries(TEC).map(([k, t]) => `<option value="${k}" ${p.tecnica === k ? "selected" : ""}>${t}</option>`).join("")}</select></label><label class="campo ancho">Lugar del diseño<select data-mkp="zona">${Object.entries(ZONAS).map(([k, t]) => `<option value="${k}" ${p.zona === k ? "selected" : ""}>${t}</option>`).join("")}</select></label></div>
        <div class="mkx-cos"><b class="mkx-tit">Cuánto te queda por pieza</b>${campo("costo_prenda", "Prenda en blanco", "Lo que te cuesta a ti, sin IVA.", ".01")}${campo("costo_cm2", "Impresión por cm²", "Lo que pagas por metro, entre los cm² que trae. Rollo de 58 cm: entre 5,800.", ".001")}${campo("costo_mano", "Mano de obra", "Minutos que tardas por lo que vale tu minuto.", ".01")}<div id="mkQueda"></div></div>
        <div class="mkx-fila"><button class="btn pri" data-mkx="guarda-prenda">Guardar</button><label class="btn">Cambiar la foto<input type="file" accept="image/png,image/jpeg,image/webp" id="mkCambia" hidden></label><label class="mkx-chk"><input type="checkbox" data-mkp="activo" ${p.activo ? "checked" : ""}> Ofrecerla a los clientes</label><button class="btn mal" data-mkx="quita-prenda">Quitar</button></div></div></div>`, "ancha");
    if (!d) V.capa.querySelectorAll("input,select,.mkx-fila .pri,.mkx-fila .mal").forEach((i) => { i.disabled = true; });
    await ponPrenda();
  }
  async function ponPrenda(zona) { const p = V.sel; try { await monta({ foto: V.fotos[p.id], diseno: ruta("ejemplo-logo.png"), acomodo: null, acomodo_base: zona ? null : p.acomodo, zona: p.zona, tecnica: p.tecnica, ancho_cm: p.ancho_cm, ejemplo: true }, vQueda); } catch (e) { dice(X.leeError(e), true); } }
  function vQueda() {
    const q = $("#mkQueda"), p = V.sel, x = V.med; if (!q || !p || !x) return; const b = piezaDe(p), c = costo(p, x.w, x.h), t = c.prenda + c.imp + c.mano, L = [["Prenda", c.prenda, "#4c4780"], [(TEC[p.tecnica] || "Impresión") + ", " + num(c.area, 0) + " cm²", c.imp, "#4458a4"], ["Mano de obra", c.mano, "#49a6de"]].filter((l) => l[1] > 0);
    if (!b) { q.innerHTML = '<div class="sub">Liga un producto de tu catálogo para comparar tu costo con lo que cobras.</div>'; return; } if (!c.puesto) { q.innerHTML = `<div class="sub">Cobras ${X.dinero(b.precio)} por pieza. Escribe tus costos y ves cuánto te queda.</div>`; return; }
    const pr = Number(b.precio), g = pr - t; if (g > 0) L.push(["Te queda", g, "#0e9c6e"]); const s = L.reduce((a, l) => a + l[1], 0) || 1;
    q.innerHTML = `<div class="mkx-bar">${L.map((l) => `<i style="width:${l[1] / s * 100}%;background:${l[2]}"></i>`).join("")}</div><div class="mkx-ley">${L.map((l) => `<div><i style="background:${l[2]}"></i><span>${X.esc(l[0])}</span><b>${X.dinero(Math.round(l[1] * 100) / 100)}</b></div>`).join("")}<div class="tot"><span>Precio en tu catálogo, sin IVA</span><b>${X.dinero(pr)}</b></div></div><p class="sub">${g > 0 ? `De cada $100 que cobras te quedan ${num(g / pr * 100, 0)}. De ahí salen la renta, la luz y tu sueldo.` : `A este precio pierdes ${X.dinero(Math.round(-g * 100) / 100)} en cada pieza. Sube el precio en tu catálogo o baja el tamaño del diseño.`}</p>`;
  }

  /* ---------- qué pasa al tocar ---------- */
  async function alTocar(ev) {
    if (ev.target === V.capa) return cierra(); const b = ev.target.closest("[data-mkx]"); if (!b || b.disabled) return; const a = b.dataset.mkx;
    if (a === "cierra") return cierra(); if (a === "centra") return V.ed && V.ed.centra(); if (a === "deshace") return V.ed && V.ed.deshace();
    if (a === "muestra") { const [k, n, z, w] = MUESTRAS[b.dataset.i]; return nuevaPrenda(ruta(k + ".jpg"), { nombre: n.replace(/, otra$/, ""), zona: z, ancho_cm: w }); }
    if (a === "guarda") return trabaja(b, "Guardando…", async () => { V.movio = true; await guarda(); dice("Guardado. Todavía no se manda."); await cargaHilo(X.S.abierta); X.pinta(); });
    if (a === "prenda") return trabaja(b, "Cambiando…", async () => { await guarda({ prenda_id: b.dataset.id }); await vMockup(); await cargaHilo(X.S.abierta); X.pinta(); });
    if (a === "manda") return trabaja(b, "Mandando…", async () => { const t = $("#mkTexto").value.trim(); await guarda(); const r = X.DEMO ? demo("mockup_manda", { mockup: V.abierto.id, texto: t }) : await X.funcion("mockup_manda", { mockup: V.abierto.id, texto: t }); if (!r.ok) throw new Error("No se mandó: " + r.error); cierra(); await X.cargaBandeja(); await cargaHilo(X.S.abierta); X.aviso("Listo, le mandé la foto con su link."); });
    if (a === "copia") { try { await guarda(); await navigator.clipboard.writeText(V.abierto.link); dice("Link copiado. Quien lo tenga puede ver, mover y aprobar este mockup."); } catch (e) { dice(V.abierto.link); } return; }
    if (a === "baja" || a === "original") return trabaja(b, "Bajando…", async () => { const u = a === "baja" ? V.abierto.imagen : V.abierto.diseno, q = await (await fetch(u)).blob(), l = document.createElement("a"); l.href = URL.createObjectURL(q); l.download = (a === "baja" ? "mockup" : "diseno-original") + (q.type === "image/png" ? ".png" : ".jpg"); l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 4000); });
    if (a === "quita-prenda") { if (!confirm("¿Quitar esta foto? Los mockups que ya mandaste con ella se quedan con su imagen, pero ya no se podrán mover.")) return; return trabaja(b, "Quitando…", async () => { await rpc("nexus_mockup_quita_prenda", { p_id: V.sel.id }); await cargaConfig(false); cierra(); X.pinta(); }); }
    if (a === "guarda-prenda") return trabaja(b, "Guardando…", async () => { const p = V.sel, n = (v) => v === "" || v == null ? "" : v; if (!String(p.nombre || "").trim()) throw new Error("Escribe el nombre que verá tu cliente, por ejemplo Playera negra."); if (!(Number(p.ancho_cm) >= 2)) throw new Error("Escribe cuánto mide de ancho la prenda."); const A = V.ed && { ...V.ed.acomodo(), r: V.med.h / V.med.w, cm: Math.round(V.med.w * 10) / 10, alto: Math.round(V.med.h * 10) / 10 };
      await rpc("nexus_mockup_guarda_prenda", { p_negocio: X.S.negocio.id, p_id: p.id, p: { nombre: p.nombre, base_id: n(p.base_id), ancho_cm: p.ancho_cm, zona: p.zona, tecnica: p.tecnica, activo: p.activo, costo_prenda: n(p.costo_prenda), costo_cm2: n(p.costo_cm2), costo_mano: n(p.costo_mano), ...(A ? { acomodo: A } : {}) } }); await cargaConfig(false); cierra(); X.aviso("Listo, guardé " + p.nombre + "."); });
  }
  let arr = false;
  function alEscribir(e) { const i = e.target; if (i.id === "mkTam" || i.id === "mkGir") { if (!arr) { V.ed.empieza(); arr = true; } V.ed.pon(i.id === "mkTam" ? { cm: +i.value } : { giro: +i.value }); } else if (i.dataset.mkp && i.type !== "checkbox" && i.tagName === "INPUT") { V.sel[i.dataset.mkp] = i.value; if (i.dataset.mkp !== "ancho_cm") vQueda(); } }
  async function alCambiarCampo(e) {
    const i = e.target, k = i.dataset.mkp; if (i.id === "mkTam" || i.id === "mkGir") { arr = false; V.ed.termina(); return; } if (i.id === "mkEsq") return V.ed && V.ed.esquinas(i.checked); if (i.id === "mkFon") return V.ed && V.ed.quitaFondo(i.checked);
    if (i.id === "mkCambia" && i.files[0]) { const f = i.files[0]; dice("Revisando la foto…"); try { const r = await reduce(f); V.fotos[V.sel.id] = (await pide("sube_foto", { prenda: V.sel.id, foto: r.foto, medidas: r.medidas })).url; V.sel.acomodo = null; await cargaConfig(false); await ponPrenda(); dice(r.an.seguro ? "" : "En esta foto " + r.an.nota + "."); } catch (x) { dice(X.leeError(x), true); } return; }
    if (!k) return; V.sel[k] = i.type === "checkbox" ? i.checked : i.value; if (k === "base_id" && !V.sel.nombre && i.value) { V.sel.nombre = (X.vendibles().find((b) => b.id === i.value) || {}).titulo.slice(0, 40); $("[data-mkp=nombre]").value = V.sel.nombre; } if (k === "zona") await ponPrenda(true); else if (k === "tecnica" || k === "ancho_cm") { const A = V.ed && V.ed.acomodo(); if (A) V.sel.acomodo = A; await ponPrenda(); } else vQueda();
  }

  /* ---------- el ejemplo (?demo=1): todo en memoria, con fotos de uso libre ---------- */
  const DM = { cfg: null, mk: null };
  function demoDatos() {
    if (DM.cfg) return DM; const base = X.S.base, mete = (id, tipo, titulo, precio) => { if (!base.some((b) => b.id === id)) base.push({ id, tipo, titulo, precio, detalle: "", claves: "", activo: true, categoria: "Ropa" }); };
    mete("mkb1", "producto", "Playera negra con tu logo", 220); mete("mkb2", "producto", "Playera blanca con tu logo", 205); mete("mkb3", "producto", "Sudadera con tu logo", 420); mete("mkb4", "servicio", "Estampado en tu prenda", 95);
    const P = (id, nombre, f, base_id, zona, ancho_cm, c) => { V.fotos[id] = ruta(f); return { id, nombre, base_id, con_foto: true, ancho_cm, zona, tecnica: "dtf", centro: null, acomodo: null, activo: true, costo_prenda: c[0], costo_cm2: c[1], costo_mano: c[2] }; };
    DM.cfg = { activo: true, al_momento: false, cotiza: true, dias: 7, propia_id: "mkb4", propia_ancho: 54, propia_tecnica: "dtf", uso: { negocio: 14.6e6, tope: 150 * 1048576 }, mes: { hechos: 23, aprobados: 14 }, prendas: [P("mkp1", "Playera negra", "negra.jpg", "mkb1", "pecho", 51, [62, .045, 18]), P("mkp2", "Playera blanca", "blanca.jpg", "mkb2", "pecho", 51, [55, .045, 18]), P("mkp3", "Sudadera gris", "sudadera.jpg", "mkb3", "pecho", 56, [null, null, null])] };
    DM.mk = { id: "mk1", negocio: X.S.negocio.nombre, titulo: "Playera negra", prenda_id: "mkp1", pieza: "Playera negra con tu logo", precio: 220, cantidad: null, estado: "listo", paso: "", vence: new Date(Date.now() + 6 * 864e5).toISOString(), foto: ruta("negra.jpg"), diseno: ruta("ejemplo-logo.png"), imagen: "", acomodo: null, zona: "pecho", tecnica: "dtf", cm: 27.5, quita_fondo: true, ancho_cm: 51, propia: false, seguro: true, nota: "", cliente: "Diego (ejemplo)", link: "https://app.nuvoor.mx/mockup/#ejemplo", vencido: false, pintado: true };
    return DM;
  }
  async function demoPinta(m) { const C = window.NuvoorEditorMockup, [f, d] = await Promise.all([C.carga(m.foto), C.carga(m.diseno)]), an = M().analiza(C.crudo(f, 760), { max: 760 }), ds = M().diseno(C.crudo(d, 800), m.quita_fondo), A = m.acomodo || M().acomoda(an, ds.r, m.zona), r = M().pinta(an, ds, A, { tec: m.tecnica }), c = document.createElement("canvas"); m.acomodo = A; c.width = an.W; c.height = an.H; c.getContext("2d").putImageData(new ImageData(r.c.data, an.W, an.H), 0, 0); m.imagen = c.toDataURL("image/jpeg", .86); m.cm = Math.round(A.w / (an.M ? an.M.ancho : .6) * m.ancho_cm * 10) / 10; return m; }
  function demo(n, a) {
    const D = demoDatos(), m = D.mk, pr = (id) => D.cfg.prendas.find((p) => p.id === id);
    if (n === "nexus_mockup_config") return JSON.parse(JSON.stringify(D.cfg)); if (n === "fotos") return { ok: true, fotos: V.fotos }; if (n === "nexus_mockups_de") return { mockups: a.p_platica === "p6" ? [m] : [] };
    if (n === "nexus_mockup_guarda_ajustes") { Object.assign(D.cfg, a.p); return D.cfg; } if (n === "nexus_mockup_quita_prenda") { D.cfg.prendas = D.cfg.prendas.filter((p) => p.id !== a.p_id); return { ok: true }; }
    if (n === "nexus_mockup_guarda_prenda") { const z = (v) => v === "" ? null : v, q = Object.fromEntries(Object.entries(a.p).map(([k, v]) => [k, /^costo/.test(k) ? (z(v) == null ? null : Number(v)) : k === "base_id" ? z(v) : v])); if (a.p_id) { Object.assign(pr(a.p_id), q); return { ok: true, id: a.p_id }; } const id = "mkp" + Date.now(); D.cfg.prendas.push({ id, nombre: "Prenda", base_id: null, con_foto: true, ancho_cm: 54, zona: "pecho", tecnica: "dtf", acomodo: null, activo: true, costo_prenda: null, costo_cm2: null, costo_mano: null, ...q }); return { ok: true, id }; }
    if (n === "sube_foto") { V.fotos[a.prenda] = a.foto; return { ok: true, url: a.foto }; }
    if (n === "equipo_ver") return (m.imagen ? Promise.resolve(m) : demoPinta(m)).then((x) => ({ ok: true, ...x }));
    if (n === "equipo_guarda") { if (a.prenda_id) { const p = pr(a.prenda_id), b = X.S.base.find((q) => q.id === p.base_id) || {}; Object.assign(m, { prenda_id: p.id, titulo: p.nombre, foto: V.fotos[p.id], zona: p.zona, ancho_cm: p.ancho_cm, pieza: b.titulo || "", precio: b.precio, acomodo: null }); } else Object.assign(m, { acomodo: a.acomodo, quita_fondo: a.quita_fondo }); return demoPinta(m).then((x) => ({ ok: true, ...x })); }
    if (n === "mockup_arma") return { ok: true, id: "mk1" }; if (n === "mockup_manda") return { ok: true }; throw new Error("En el ejemplo no se puede.");
  }
  // La plática de ejemplo con un mockup.
  const demoPlatica = (hace) => ({ id: "p6", red: "whatsapp", nombre: "Diego (ejemplo)", telefono: "+52 443 000 0006", etiqueta: "prospecto", ia_activa: true, necesita_persona: false, motivo: "", no_leidos: 0, ultimo_texto: "Así queda tu diseño en playera negra", ultimo_mensaje: hace(3), ultimo_cliente: hace(4),
    mensajes: [["cliente", "Hola, quiero este logo en una playera negra", 4, { id: "2", mime: "image/png" }, "recibido", "imagen"], ["base", "Así queda tu diseño en playera negra, de unos 28 cm de ancho. Cuesta $220 por pieza, más IVA.\n\nSi te gusta así, contesta «Me gusta». Para moverlo o cambiar su tamaño, toca el botón.", 3, { mockup: "mk1", link: true }, "leido", "imagen"]] });

  window.NuvoorMockups = {
    inicia(x) { X = x; if (X.DEMO) V.falta = false; }, cargaHilo, enMensaje, vTira, trasPintar, demoPlatica,
    async cargaAjuste() { V.cfg = null; await cargaConfig(true).catch((e) => { V.error = X.leeError(e); }); },
    // Un toque dentro de #nexus. Regresa true si era de aquí.
    toca(b) { const a = b.dataset.mkx; if (!a) return false; if (a === "abre") abre(b.dataset.id); else if (a === "arma") arma(b.dataset.id); else if (a === "edita") vPrenda(b.dataset.id); else if (a === "muestras") muestras(); return true; },
    async cambia(i) {
      if (i.id === "mkSube" && i.files[0]) { const f = i.files[0]; i.value = ""; nuevaPrenda(f, { nombre: "Prenda nueva", activo: false }); return true; }
      const k = i.dataset && i.dataset.mkcfg; if (!k) return false; try { V.cfg = await rpc("nexus_mockup_guarda_ajustes", { p_negocio: X.S.negocio.id, p: { [k]: i.type === "checkbox" ? i.checked : i.value } }); X.aviso("Listo, guardado."); } catch (e) { X.aviso(X.leeError(e), true); } return true;
    },
  };
})();
