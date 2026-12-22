/* Nexus · producto aparte, alojado y probado dentro de Nuvoor (22 dic 2026). Privado: sólo entran los
   correos que Carlos autoriza en Lab → Nexus privado y el equipo de Nuvoor (SQL 75).
   Usa el mismo Supabase que Nuvoor, pero sus propias tablas (nexus_*), para poder llevarlo aparte después.
   El nombre del agente sale de ajustes.js. Con ?demo=1 todo vive en memoria con datos de ejemplo. */
(function () {
  "use strict";
  const A = window.NEXUS_AJUSTES || { NOMBRE: "Nexus", PLANES: {}, PAQUETES: [], AVISO_PAQUETES: 0.9 };
  const R = window.NexusRespuestas;
  const NOMBRE = A.NOMBRE || "Nexus";
  // El ejemplo (?demo=1) sólo abre en una copia local o de pruebas: en app.nuvoor.mx Nexus es privado.
  const LOCAL = location.protocol === "file:" || /^(localhost|127\.0\.0\.1|qa\.invalid)$/.test(location.hostname);
  const DEMO = LOCAL && /[?&]demo=1\b/.test(location.search);
  const raiz = document.getElementById("nexus");
  const TIPOS = [
    ["producto", "Productos"], ["servicio", "Servicios"], ["paquete", "Paquetes"], ["fecha", "Fechas y sedes"],
    ["regla", "Reglas"], ["respuesta", "Respuestas frecuentes"], ["saludo", "Saludo del filtro"]];
  const NOMBRE_TIPO = Object.fromEntries(TIPOS);
  const CON_PRECIO = new Set(["producto", "servicio", "paquete"]);
  const CANALES = [["WhatsApp", "WA", "#1f9d6b"], ["Instagram", "IG", "#c2367a"], ["Messenger", "MS", "#2f6fe4"], ["TikTok", "TT", "#0a0e1a"], ["Correo", "@", "#7a5af8"]];

  const S = { modo: "cargando", vista: "bandeja", negocios: [], negocio: null, base: [], uso: null,
              tipo: "todo", editando: null, msg: "", mal: false, chat: [], ocupado: false, usoDemo: 0 };
  let sb = null;

  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const dinero = (n) => "$" + Number(n).toLocaleString("es-MX", { maximumFractionDigits: 2 });
  const FECHA = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "long", timeZone: "America/Mexico_City" });
  const esDueno = () => S.negocio && S.negocio.rol === "dueno";
  const aviso = (m, mal) => { S.msg = m || ""; S.mal = !!mal; pinta(); };
  const leeError = (e) => {
    const t = (e && (e.message || e.details)) || String(e || "");
    if (/nexus_mis_negocios|Could not find the function|42883|PGRST202/i.test(t + (e && e.code))) return "falta_sql";
    return t || "Algo salió mal. Intenta de nuevo.";
  };

  /* ---------- datos de ejemplo (sólo ?demo=1) ---------- */
  const DEMO_BASE = [
    { tipo: "producto", titulo: "Stand 3x3", detalle: "Incluye mampara, antepecho con tu nombre, 1 contacto, mesa, 2 sillas y 2 gafetes.", precio: 18000, claves: "stand chico" },
    { tipo: "producto", titulo: "Stand 3x6", detalle: "Lo mismo que el 3x3, con el doble de espacio.", precio: 32000, claves: "stand mediano doble" },
    { tipo: "producto", titulo: "Isla 6x6", detalle: "Cuatro frentes abiertos. Montaje propio.", precio: 58000, claves: "isla grande" },
    { tipo: "servicio", titulo: "Contacto eléctrico extra", precio: 850, claves: "luz electricidad enchufe contacto" },
    { tipo: "servicio", titulo: "Gafete adicional", precio: 250, claves: "gafete gafetes credencial" },
    { tipo: "paquete", titulo: "Patrocinio", detalle: "Lo ve Mariana, de ventas, contigo.", claves: "patrocinio patrocinador" },
    { tipo: "fecha", titulo: "Expo Hogar y Diseño", detalle: "12 al 14 de marzo, Morelia" },
    { tipo: "fecha", titulo: "Expo Negocio Verde", detalle: "4 al 6 de junio, Querétaro" },
    { tipo: "regla", titulo: "Anticipo para apartar", detalle: "Se aparta con 30% y se liquida 30 días antes de la expo.", claves: "anticipo apartar liquidar pagar" },
    { tipo: "regla", titulo: "Cancelaciones", detalle: "El anticipo no se devuelve; se puede pasar a otra expo del mismo año.", claves: "cancelar cancelacion devolucion reembolso" },
    { tipo: "respuesta", titulo: "¿Hay estacionamiento?", detalle: "Sí, en la puerta 2, sin costo para expositores.", claves: "estacionamiento estacionar coche carro" },
    { tipo: "respuesta", titulo: "¿Puedo meter mi camioneta?", detalle: "Sí, por la puerta 4, de 7 a 10 de la mañana el día de montaje. Hay que registrar las placas.", claves: "camioneta descargar carga descarga vehiculo" },
    { tipo: "respuesta", titulo: "¿Hay wifi?", detalle: "Sí, hay wifi gratis para expositores. La clave te llega con tus gafetes.", claves: "wifi internet red" },
    { tipo: "saludo", titulo: "Saludo para quien sólo pide información", detalle: "¡Hola! Vendemos stands para Expo Hogar y Diseño y Expo Negocio Verde, desde $18,000 + IVA. ¿Qué te gustaría saber?", claves: "¿Qué tamaño?|¿Para qué expo?|¿Cuántos stands?" }
  ].map((p, i) => Object.assign({ id: "d" + i, activo: true, orden: i, precio: null, detalle: "", claves: "" }, p));

  /* ---------- servidor ---------- */
  async function rpc(nombre, args) {
    if (DEMO) return demoRpc(nombre, args || {});
    const { data, error } = await sb.rpc(nombre, args || {});
    if (error) throw error;
    return data;
  }
  function demoRpc(n, a) {
    if (n === "nexus_mis_negocios") return { acceso: true, negocios: S.negocios.length ? S.negocios : [{ id: "demo", nombre: "Expos Lumen (ejemplo)", giro: "Organizador de expos", plan: "pro", estado: "prueba", rol: /[?&]rol=equipo\b/.test(location.search) ? "equipo" : "dueno" }] };
    if (n === "nexus_base_de") return S.base.length ? S.base : DEMO_BASE.map((p) => Object.assign({}, p));
    if (n === "nexus_uso_de") { const tope = 1500; const p = [0.4, 0.9, 1][S.usoDemo] || 0.4; return { plan: "pro", tope, platicas: Math.round(tope * p), filtro: 184, reinicia: "2027-01-01", ejemplo: true }; }
    if (n === "nexus_guarda_pieza") {
      const p = { id: a.p_id || "n" + Date.now(), tipo: a.p_tipo, titulo: a.p_titulo, detalle: a.p_detalle || "", precio: a.p_precio, claves: a.p_claves || "", activo: true };
      S.base = a.p_id ? S.base.map((x) => (x.id === a.p_id ? p : x)) : S.base.concat(p); return { ok: true, id: p.id };
    }
    if (n === "nexus_borra_pieza") { S.base = S.base.filter((x) => x.id !== a.p_id); return { ok: true }; }
    if (n === "nexus_crea_negocio") { S.negocios = [{ id: "n1", nombre: a.p_nombre, giro: a.p_giro, plan: "pro", rol: "dueno" }]; return { ok: true, id: "n1" }; }
    return null;
  }

  async function arranca() {
    document.title = NOMBRE;
    if (DEMO) { S.sesion = { user: { email: "demo" } }; return abre(); }
    if (!window.supabase || !window.CONFIG) { S.modo = "sin_conexion"; return pinta(); }
    sb = window.supabase.createClient(window.CONFIG.SUPABASE_URL, window.CONFIG.SUPABASE_ANON_KEY);
    const { data } = await sb.auth.getSession();
    S.sesion = data && data.session;
    if (!S.sesion) { S.modo = "entrar"; return pinta(); }
    return abre();
  }

  async function abre() {
    try {
      const r = await rpc("nexus_mis_negocios");
      if (!r || !r.acceso) { S.modo = "sin_acceso"; return pinta(); }
      S.negocios = r.negocios || [];
      if (!S.negocios.length) { S.modo = "crear"; return pinta(); }
      S.negocio = S.negocios[0];
      S.modo = "app";
      await cargaNegocio();
    } catch (e) { const t = leeError(e); S.modo = t === "falta_sql" ? "falta_sql" : "error"; S.error = t; pinta(); }
  }

  async function cargaNegocio() {
    try {
      S.base = await rpc("nexus_base_de", { p_negocio: S.negocio.id }) || [];
      S.uso = esDueno() ? await rpc("nexus_uso_de", { p_negocio: S.negocio.id }) : null;
    } catch (e) { aviso(leeError(e), true); return; }
    if (!esDueno() && S.vista === "plan") S.vista = "bandeja";
    pinta();
  }

  /* ---------- pantallas ---------- */
  const figura = () => A.LOGO
    ? `<picture>${A.LOGO_QUIETO ? `<source srcset="${esc(A.LOGO_QUIETO)}" media="(prefers-reduced-motion: reduce)">` : ""}<img src="${esc(A.LOGO)}" alt="" width="128" height="128" decoding="async"></picture>`
    : `<span>${esc(A.SIGLAS || NOMBRE.slice(0, 2).toLowerCase())}</span>`;
  const logo = () => `<div class="marca"><div class="orb" aria-hidden="true">${figura()}</div><div><b>${esc(NOMBRE)}</b><small>${esc(S.negocio ? S.negocio.nombre : "Privado")}</small></div></div>`;

  function puerta(cuerpo) { return `<div class="puerta"><div class="tarj">${logo()}${cuerpo}</div></div>`; }

  function vEntrar() {
    return puerta(`<h1>Entra a ${esc(NOMBRE)}</h1>
      <div class="sub">${esc(NOMBRE)} es privado mientras lo probamos. Entra con el correo que tiene acceso.</div>
      ${S.msg ? `<div class="msg${S.mal ? " mal" : ""}">${esc(S.msg)}</div>` : ""}
      <form data-f="entrar" style="display:flex;flex-direction:column;gap:10px">
        <label class="campo">Correo<input name="correo" type="email" autocomplete="email" required></label>
        <label class="campo">Contraseña<input name="clave" type="password" autocomplete="current-password" required></label>
        <button class="btn pri" ${S.ocupado ? "disabled" : ""}>${S.ocupado ? "Entrando…" : "Entrar"}</button>
      </form>
      <div class="sub">Es la misma cuenta de Nuvoor. Si todavía no tienes una, <a href="../acceso.html">créala en Nuvoor</a>.</div>`);
  }

  function vCrear() {
    return puerta(`<h1>Tu negocio en ${esc(NOMBRE)}</h1>
      <div class="sub">Con el nombre y el giro, ${esc(NOMBRE)} sabe qué preguntarte para armar la base de tu negocio.</div>
      ${S.msg ? `<div class="msg${S.mal ? " mal" : ""}">${esc(S.msg)}</div>` : ""}
      <form data-f="crear" style="display:flex;flex-direction:column;gap:10px">
        <label class="campo">Nombre del negocio<input name="nombre" maxlength="80" required></label>
        <label class="campo">¿A qué se dedica?<input name="giro" maxlength="60" placeholder="Por ejemplo: organizador de expos, nutrióloga, imprenta"></label>
        <label class="campo">Tu nombre<input name="minombre" maxlength="60"></label>
        <button class="btn pri" ${S.ocupado ? "disabled" : ""}>Crear mi negocio</button>
      </form>`);
  }

  const vSinAcceso = () => puerta(`<h1>${esc(NOMBRE)} todavía es privado</h1>
    <div class="sub">Por ahora sólo entran las cuentas que autoriza Nuvoor. Si te invitaron, pide que agreguen tu correo.</div>
    <button class="btn" data-a="salir">Salir</button>`);
  const vFaltaSql = () => puerta(`<h1>Falta un paso en la base de datos</h1>
    <div class="sub">Para abrir ${esc(NOMBRE)} hay que correr el SQL 75 en Lab → Base de datos.</div>`);
  const vError = () => puerta(`<h1>No pude abrir ${esc(NOMBRE)}</h1><div class="msg mal">${esc(S.error || "")}</div><button class="btn" data-a="recarga">Intentar de nuevo</button>`);

  function vApp() {
    const nav = [["bandeja", "Bandeja"], ["negocio", "Mi negocio"]].concat(esDueno() ? [["plan", "Canales y plan"]] : []);
    const cuerpo = S.vista === "negocio" ? vNegocio() : S.vista === "plan" ? vPlan() : vBandeja();
    return `<div class="nx"><nav class="lado" aria-label="Menú de ${esc(NOMBRE)}">${logo()}
      ${nav.map(([v, t]) => `<button class="nav" data-v="${v}" ${S.vista === v ? 'aria-current="page"' : ""}>${t}</button>`).join("")}
      <div class="privado"><b>Privado.</b> Sólo lo ven las cuentas que autoriza Nuvoor mientras lo probamos.${DEMO ? " Datos de ejemplo." : ""}
        ${DEMO ? "" : '<br><button class="salir" data-a="salir">Salir</button>'}</div>
    </nav><main>${S.msg ? `<div class="msg${S.mal ? " mal" : ""}" role="status">${esc(S.msg)}</div>` : ""}${cuerpo}</main></div>`;
  }

  function vBandeja() {
    const piezas = S.base.filter((p) => p.activo !== false).length;
    const chat = S.chat.map((m) => m.de === "cli"
      ? `<div class="burb cli"><small>Tú, como cliente</small>${esc(m.texto)}</div>`
      : m.tipo === "sin_ia"
        ? `<div class="burb nexo"><small>${esc(NOMBRE)} · sin IA, desde tu base${m.filtro ? " · no cuenta en tu límite" : ""}</small>${esc(m.texto)}${m.botones && m.botones.length ? `<div class="botones">${m.botones.map((b) => `<span>${esc(b)}</span>`).join("")}</div>` : ""}</div>`
        : `<div class="burb ia"><small>No está en tu base</small>Esta pregunta la contestaría la IA de ${esc(NOMBRE)} o alguien de tu equipo. Si se repite, agrégala en Mi negocio como respuesta frecuente.</div>`).join("");
    return `<div class="cab"><div><h1>Bandeja</h1><div class="sub">Tus canales se conectan cuando lancemos ${esc(NOMBRE)}. Mientras, prueba cómo contesta lo repetido.</div></div><span class="pill">${piezas} piezas en tu base</span></div>
      <div class="dos">
        <section class="tarj" aria-label="Prueba como cliente"><h2>Pruébalo como cliente</h2>
          <div class="sub" style="margin-bottom:10px">Escribe lo que preguntaría un cliente. ${esc(NOMBRE)} contesta sin IA lo que ya está en tu base.</div>
          <div class="chat">${chat || '<div class="sub">Por ejemplo: «quiero más información», «¿cuánto cuesta el stand de 3x3?» o «¿hay estacionamiento?».</div>'}</div>
          <form data-f="prueba" class="escribe" style="margin-top:10px"><input name="texto" maxlength="400" placeholder="Escribe como cliente…" aria-label="Pregunta del cliente"><button class="btn pri">Enviar</button></form>
          ${S.chat.length ? '<button class="btn" data-a="limpia" style="margin-top:8px">Empezar de nuevo</button>' : ""}
        </section>
        <section class="tarj" aria-label="Cómo contesta"><h2>Cómo contesta ${esc(NOMBRE)}</h2>
          <div class="sub">1. Si sólo piden información, manda tu saludo con botones. Esas respuestas no cuentan en tu límite.<br>
          2. Si preguntan algo que está en tu base (precios, fechas, reglas, respuestas frecuentes), lo contesta sin IA.<br>
          3. Lo demás lo contesta la IA o pasa a una persona. La IA todavía no está conectada en estas pruebas.</div>
        </section>
      </div>`;
  }

  function vNegocio() {
    const cuenta = (t) => S.base.filter((p) => p.tipo === t).length;
    const lista = S.base.filter((p) => S.tipo === "todo" || p.tipo === S.tipo);
    const form = S.editando ? vForm(S.editando) : "";
    return `<div class="cab"><div><h1>Mi negocio</h1><div class="sub">Lo que ${esc(NOMBRE)} sabe de ${esc(S.negocio.nombre)}, en piezas que sirven para cualquier giro${S.negocio.giro ? " · " + esc(S.negocio.giro) : ""}.</div></div>
        ${esDueno() ? '<button class="btn pri" data-a="nueva">Agregar pieza</button>' : '<span class="pill">Sólo el dueño cambia la base</span>'}</div>
      <div class="chips" role="group" aria-label="Tipo de pieza"><button class="chip" data-t="todo" aria-pressed="${S.tipo === "todo"}">Todo · ${S.base.length}</button>
        ${TIPOS.map(([t, n]) => `<button class="chip" data-t="${t}" aria-pressed="${S.tipo === t}">${n} · ${cuenta(t)}</button>`).join("")}</div>
      ${form}
      <div class="rejilla">${lista.map(vPieza).join("") || '<div class="tarj sub">Todavía no hay piezas de este tipo.</div>'}</div>`;
  }

  function vPieza(p) {
    const precio = p.precio != null && p.precio !== "" ? `<span class="pill">${dinero(p.precio)} + IVA</span>` : "";
    const sinIa = ["respuesta", "regla", "saludo"].includes(p.tipo) ? '<span class="pill ok">sin IA</span>' : "";
    const botones = p.tipo === "saludo" && p.claves ? `<div class="botones">${String(p.claves).split("|").filter(Boolean).map((b) => `<span style="border:1px solid #d5dbe9">${esc(b.trim())}</span>`).join("")}</div>` : "";
    return `<article class="tarj pieza"><span class="sub">${esc(NOMBRE_TIPO[p.tipo] || p.tipo)}</span><h3>${esc(p.titulo)} ${precio} ${sinIa}</h3>${p.detalle ? `<p>${esc(p.detalle)}</p>` : ""}${botones}
      ${esDueno() ? `<div class="acc"><button class="btn" data-a="edita" data-id="${esc(p.id)}">Cambiar</button><button class="btn mal" data-a="borra" data-id="${esc(p.id)}">Borrar</button></div>` : ""}</article>`;
  }

  function vForm(p) {
    const tipo = p.tipo || (S.tipo !== "todo" ? S.tipo : "producto");
    const ayuda = tipo === "saludo" ? "Botones (sepáralos con |)" : "Palabras con las que lo reconoce (opcional)";
    return `<form class="tarj form" data-f="pieza" aria-label="Pieza">
      <label class="campo">Tipo<select name="tipo">${TIPOS.map(([t, n]) => `<option value="${t}" ${t === tipo ? "selected" : ""}>${n}</option>`).join("")}</select></label>
      <label class="campo">${tipo === "respuesta" ? "Pregunta" : "Nombre"}<input name="titulo" maxlength="120" required value="${esc(p.titulo || "")}"></label>
      <label class="campo ancho">${tipo === "respuesta" ? "Respuesta" : "Detalle"}<textarea name="detalle" maxlength="1000">${esc(p.detalle || "")}</textarea></label>
      ${CON_PRECIO.has(tipo) ? `<label class="campo">Precio sin IVA<input name="precio" type="number" min="0" step="0.01" value="${p.precio != null ? esc(p.precio) : ""}"></label>` : ""}
      <label class="campo ${CON_PRECIO.has(tipo) ? "" : "ancho"}">${ayuda}<input name="claves" maxlength="300" value="${esc(p.claves || "")}"></label>
      <div class="ancho" style="display:flex;gap:8px"><button class="btn pri" ${S.ocupado ? "disabled" : ""}>Guardar</button><button class="btn" type="button" data-a="cancela">Cancelar</button></div>
    </form>`;
  }

  function vPlan() {
    const u = S.uso || {}; const tope = u.tope || 0; const pct = tope ? Math.min(100, Math.round((u.platicas || 0) / tope * 100)) : 0;
    const cerca = tope && pct >= A.AVISO_PAQUETES * 100;
    const color = pct >= 100 ? "var(--rojo)" : cerca ? "var(--naranja)" : "var(--indigo)";
    const reinicia = u.reinicia ? FECHA.format(new Date(u.reinicia + "T12:00:00")) : "";
    const planes = ["pro", "empresa"].map((k) => { const p = A.PLANES[k] || {}; return `<div class="tarj plan" aria-current="${S.negocio.plan === k}">
        <span class="sub">${k === "pro" ? "Un negocio" : "Muchos empleados"}</span><h2>${esc(NOMBRE)} ${esc(p.nombre || k)}</h2>
        <div class="precio">${dinero(p.precio || 0)} al mes + IVA</div>
        <div class="sub">${k === "empresa" ? `Hasta ${p.usuarios} usuarios; ${dinero(p.extra || 0)} por usuario extra. ` : ""}${esc(p.texto || "")}</div>
        <span class="pill">${S.negocio.plan === k ? "Tu plan" : "Disponible al lanzar"}</span></div>`; }).join("");
    const medidor = tope
      ? `<div class="uso"><div class="fila"><b>Pláticas del mes</b><span>${pct}% usado</span></div><div class="barra"><i style="width:${pct}%;background:${color}"></i></div><small>${reinicia ? "Se reinicia el " + esc(reinicia) : ""}</small></div>`
      : `<div class="uso"><div class="fila"><b>Pláticas del mes</b><span>${u.platicas || 0}</span></div><small>Tu plan todavía no tiene tope de pláticas.</small></div>`;
    const paquetes = cerca ? `<div class="msg" style="background:#fff4e5;color:#7a4300">Vas en ${pct}% de tus pláticas del mes. Si quieres, compra más sin cambiar de plan:</div>
        <div class="paquetes">${A.PAQUETES.map(([n, p]) => `<button class="paquete" data-a="paquete"><b>${n.toLocaleString("es-MX")} pláticas</b><span>${dinero(p)}</span></button>`).join("")}</div>
        <small class="sub">Más IVA. Duran ${A.VIGENCIA_PAQUETES_MESES || 12} meses y se usan sólo cuando se acaban las de tu plan.</small>`
      : tope ? `<small class="sub">Al llegar a ${Math.round(A.AVISO_PAQUETES * 100)}% te ofrecemos pláticas extra.</small>` : "";
    return `<div class="cab"><div><h1>Canales y plan</h1><div class="sub">Precios más IVA. Los mensajes de WhatsApp que cobra Meta van aparte, al costo.</div></div></div>
      <div class="planes">${planes}</div>
      <div class="dos">
        <section class="tarj" aria-label="Tu uso" style="display:flex;flex-direction:column;gap:9px"><h2>Tu uso</h2>${medidor}
          <div class="fila uso"><div class="fila"><b>Respuestas del filtro</b><span class="pill ok">No cuentan</span></div><small>${u.filtro || 0} este mes</small></div>
          ${paquetes}
          ${u.ejemplo ? `<div class="chips" role="group" aria-label="Uso de ejemplo">${["40%", "90%", "100%"].map((t, i) => `<button class="chip" data-u="${i}" aria-pressed="${S.usoDemo === i}">${t}</button>`).join("")}</div><small class="sub">Tope de ejemplo: el de ${esc(NOMBRE)} Pro todavía está por decidir.</small>` : ""}
        </section>
        <section class="tarj" aria-label="Canales"><h2>Canales</h2>
          ${CANALES.map(([n, k, c]) => `<div class="canal"><span class="ic" style="background:${c}">${k}</span><div><b>${n}</b><div class="sub">Se conecta con su botón oficial al lanzar</div></div><span class="pill">Pronto</span></div>`).join("")}
        </section>
      </div>`;
  }

  function pinta() {
    const v = { cargando: () => puerta('<div class="sub">Abriendo…</div>'), entrar: vEntrar, crear: vCrear, sin_acceso: vSinAcceso,
                falta_sql: vFaltaSql, error: vError, sin_conexion: () => puerta('<div class="msg mal">No pude cargar la conexión. Revisa tu internet.</div>'), app: vApp }[S.modo];
    raiz.innerHTML = (v || vError)();
  }

  /* ---------- acciones ---------- */
  raiz.addEventListener("click", async (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.v) { S.vista = b.dataset.v; S.msg = ""; S.editando = null; return pinta(); }
    if (b.dataset.t) { S.tipo = b.dataset.t; return pinta(); }
    if (b.dataset.u) { S.usoDemo = Number(b.dataset.u); S.uso = await rpc("nexus_uso_de", { p_negocio: S.negocio.id }); return pinta(); }
    const a = b.dataset.a; if (!a) return;
    if (a === "nueva") { S.editando = { tipo: S.tipo !== "todo" ? S.tipo : "producto" }; S.msg = ""; return pinta(); }
    if (a === "cancela") { S.editando = null; return pinta(); }
    if (a === "edita") { S.editando = Object.assign({}, S.base.find((p) => String(p.id) === b.dataset.id)); return pinta(); }
    if (a === "borra") {
      const p = S.base.find((x) => String(x.id) === b.dataset.id); if (!p) return;
      if (!DEMO && !window.confirm(`¿Borrar «${p.titulo}» de tu base?`)) return;
      try { await rpc("nexus_borra_pieza", { p_id: p.id }); S.base = S.base.filter((x) => x !== p); aviso("Listo, la borré."); } catch (er) { aviso(leeError(er), true); }
      return;
    }
    if (a === "limpia") { S.chat = []; return pinta(); }
    if (a === "paquete") return aviso(`Las compras se activan cuando lancemos ${NOMBRE}. Por ahora es una prueba.`);
    if (a === "recarga") { S.modo = "cargando"; pinta(); return abre(); }
    if (a === "salir") { if (sb) await sb.auth.signOut(); S.modo = "entrar"; S.negocio = null; S.msg = ""; return pinta(); }
  });

  raiz.addEventListener("change", (e) => {
    const f = e.target.closest('form[data-f="pieza"]');
    if (f && e.target.name === "tipo") { S.editando = Object.assign({}, S.editando, leeForm(f), { tipo: e.target.value }); pinta(); }
  });

  const leeForm = (f) => Object.fromEntries(new FormData(f).entries());

  raiz.addEventListener("submit", async (e) => {
    const f = e.target.closest("form"); if (!f) return; e.preventDefault();
    const d = leeForm(f);
    if (f.dataset.f === "entrar") {
      S.ocupado = true; S.msg = ""; pinta();
      const { data, error } = await sb.auth.signInWithPassword({ email: String(d.correo || "").trim(), password: d.clave || "" });
      S.ocupado = false;
      if (error) return aviso("El correo o la contraseña no coinciden.", true);
      S.sesion = data.session; S.msg = ""; return abre();
    }
    if (f.dataset.f === "crear") {
      S.ocupado = true; pinta();
      try { await rpc("nexus_crea_negocio", { p_nombre: d.nombre, p_giro: d.giro || "", p_mi_nombre: d.minombre || "" }); S.ocupado = false; S.msg = ""; return abre(); }
      catch (er) { S.ocupado = false; return aviso(leeError(er), true); }
    }
    if (f.dataset.f === "pieza") {
      const precio = d.precio === undefined || d.precio === "" ? null : Number(d.precio);
      S.ocupado = true; pinta();
      try {
        const r = await rpc("nexus_guarda_pieza", { p_negocio: S.negocio.id, p_id: S.editando && S.editando.id || null, p_tipo: d.tipo,
          p_titulo: d.titulo, p_detalle: d.detalle || "", p_precio: precio, p_claves: d.claves || "" });
        S.ocupado = false; S.editando = null;
        S.base = await rpc("nexus_base_de", { p_negocio: S.negocio.id }) || [];
        aviso(r && r.ok ? "Listo, la guardé." : "Guardado.");
      } catch (er) { S.ocupado = false; aviso(leeError(er), true); }
      return;
    }
    if (f.dataset.f === "prueba") {
      const t = String(d.texto || "").trim(); if (!t) return;
      const r = R.responde(t, S.base);
      S.chat = S.chat.concat({ de: "cli", texto: t }, Object.assign({ de: "nx" }, r)).slice(-12);
      pinta();
      const i = raiz.querySelector('form[data-f="prueba"] input'); if (i) i.focus();
    }
  });

  window.NexusApp = { estado: S, pinta };
  arranca().catch((e) => { S.modo = "error"; S.error = leeError(e); pinta(); });
})();
