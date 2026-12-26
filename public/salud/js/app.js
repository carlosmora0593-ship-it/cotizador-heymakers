/* Nuvoor Health & Fitness · pantalla (etapa 1: acceso, PIN, equipo y áreas, pacientes, agenda y Hoy; etapa 2: expediente por área en expediente.js).
   La base decide los permisos (SQL 73, 96 y 97). Aquí sólo se esconde lo que a cada quien no le toca.
   Nada clínico se guarda en el navegador: sólo el tema y la hora del último desbloqueo. */
(function () {
  "use strict";
  const params = new URLSearchParams(location.search), DEMO = params.get("demo") === "1";
  const API = DEMO ? window.HFDemo : window.HFNube;
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const TZ = "America/Mexico_City", DESFASE = "-06:00";
  const AREAS = { nutricion: ["Nutrición", "#ff9ad5"], odontologia: ["Odontología", "#5be3a4"], psicologia: ["Psicología", "#e9d65b"], medicina: ["Medicina general", "#ff7a70"],
    fisioterapia: ["Fisioterapia", "#c9d3e6"], optometria: ["Optometría", "#a5a0dc"], podologia: ["Podología", "#f2a65a"] };
  const AREA_DESC = { nutricion: "Medidas, menús y seguimiento", odontologia: "Odontograma y plan de tratamiento", psicologia: "Sesiones con nota privada", medicina: "Signos vitales, diagnóstico y receta",
    fisioterapia: "Valoración y ejercicios", optometria: "Graduación y lentes", podologia: "Valoración del pie" };
  const ESTADO = { agendada: ["Sin confirmar", "m", "pend"], confirmada: ["Confirmada", "i", "ok"], llego: ["Ya llegó", "a", "cielo"], atendida: ["Atendida", "v", "ok"], cancelada: ["Cancelada", "r", "no"], falto: ["No vino", "r", "no"] };
  const CARGO = { profesional: "Profesional", recepcion: "Recepción", coach: "Coach de clases" };
  const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"], DC = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
  const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"], MESL = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  const ICON = { hoy: "M4 12a8 8 0 1 0 16 0 8 8 0 0 0-16 0M12 8v4l3 2", agenda: "M5 6h14v14H5zM5 10h14M9 4v4M15 4v4", pacientes: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20c1-4 4.5-6 8-6s7 2 8 6",
    ajustes: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM4 12h2M18 12h2M12 4v2M12 18v2M6.3 6.3l1.4 1.4M16.3 16.3l1.4 1.4M6.3 17.7l1.4-1.4M16.3 7.7l1.4-1.4", candado: "M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3", cobros: "M4 7h16v10H4zM4 11h16M8 15h3", clases: "M6 20l3-7 3 3 3-6 3 10M12 6a2 2 0 1 0 0-4 2 2 0 0 0 0 4" };
  const svg = (k) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + ICON[k] + '"/></svg>';
  const VISTAS = { hoy: "Hoy", agenda: "Agenda", pacientes: "Pacientes", clases: "Clases", cobros: "Cobros", ajustes: "Ajustes" };

  /* ---------- fechas en la hora de Ciudad de México ---------- */
  const fmtDia = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
  const fmtHora = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const diaDe = (t) => fmtDia.format(new Date(t));
  const minDe = (t) => { const [h, m] = fmtHora.format(new Date(t)).split(":"); return +h * 60 + +m; };
  const hm = (min) => Math.floor(min / 60) + ":" + String(min % 60).padStart(2, "0");
  const hoy = () => diaDe(Date.now());
  const ahoraMin = () => minDe(Date.now());
  const suma = (d, n) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const dow = (d) => new Date(d + "T12:00:00Z").getUTCDay();
  const fechaLarga = (d) => DIAS[dow(d)] + " " + +d.slice(8) + " de " + MESL[+d.slice(5, 7) - 1];
  const fechaC = (d) => +d.slice(8) + " " + MES[+d.slice(5, 7) - 1];
  const isoDe = (dia, min) => new Date(dia + "T" + String(Math.floor(min / 60)).padStart(2, "0") + ":" + String(min % 60).padStart(2, "0") + ":00" + DESFASE).toISOString();
  const ini = (n) => String(n || "?").replace(/^(Lic\.|Dr\.|Dra\.|Psic\.|Mtra?\.)\s/, "").split(/\s+/).slice(0, 2).map((x) => x[0] || "").join("").toUpperCase();
  const corto = (n) => String(n || "").replace(/^(Lic\.|Dr\.|Dra\.|Psic\.)\s/, "").split(/\s+/)[0];
  const saludo = () => { const h = +fmtHora.format(new Date()).slice(0, 2); return h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches"; };

  /* ---------- estado ---------- */
  const S = { yo: null, cuenta: null, cuentas: [], info: null, equipo: [], servicios: [], horarios: [], pacientes: [], pacAreas: [], citasHoy: [], citasDia: [], citasPac: [], miembros: null, turno: null, turnos: null };
  const ST = { vista: "hoy", dia: null, filtro: null, busca: "", areaF: "todas", pac: null, tabAj: "negocio" };
  const esDueno = () => S.info && S.info.rol === "admin";
  const misFilas = () => (S.info && S.info.yo) || [];
  const soyProfesional = () => misFilas().some((p) => p.cargo === "profesional");
  const veTodo = () => esDueno() || !soyProfesional();
  const areasNeg = () => (S.info && S.info.areas) || ["nutricion"];
  const conConsultas = () => !S.info || S.info.modo !== "clases";
  const persona = (id) => S.equipo.find((p) => p.id === id) || { nombre: "", color: "#8794b0", area: "" };
  const servicio = (id) => S.servicios.find((s) => s.id === id) || { nombre: "Servicio", minutos: 30, area: "" };
  const paciente = (id) => S.pacientes.find((p) => p.id === id) || { nombre: "Paciente" };
  const areasDe = (pid) => S.pacAreas.filter((a) => a.paciente_id === pid).map((a) => a.area);
  const daConsultas = () => S.equipo.filter((p) => p.activo && p.da_consultas && p.cargo !== "recepcion" && (!p.area || areasNeg().includes(p.area)));
  const vivas = (c) => !["cancelada", "falto"].includes(c.estado);
  const dur = (c) => Math.round((new Date(c.termina) - new Date(c.inicia)) / 6e4);
  const yoPersona = () => misFilas()[0] || null;
  const nombreYo = () => (yoPersona() && yoPersona().nombre) || (S.yo && S.yo.nombre) || "";

  function toast(t) { const el = $("#toast"); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (el.hidden = true), 3800); }
  function errorBonito(e) {
    const m = String((e && (e.message || e.error_description || e.details)) || e || "");
    if (/salud_crm_/.test(m)) return "Falta correr el SQL 102 en Lab › Base de datos.";
    if (/salud_cobros|salud_clases|salud_reservas|salud_membresia|salud_corte|salud_recibo|salud_folios/.test(m)) return "Falta correr el SQL 101 en Lab › Base de datos.";
    if (/salud_turno|salud_checar|nuvoor_qr_situacion|rest_personal_checadas/.test(m)) return "Falta correr el SQL 98 en Lab › Base de datos.";
    if (/salud_expediente_area|salud_areas_que_veo|salud_alergias|salud_archivos|salud_registra|salud_medicamentos|cedula|privada/.test(m)) return "Falta correr el SQL 97 en Lab › Base de datos.";
    if (/salud_yo|salud_negocio|salud_paciente_areas|salud_pin|function .* does not exist|PGRST20/.test(m)) return "Falta correr el SQL 96 en Lab › Base de datos.";
    if (/salud_|relation .* does not exist/.test(m)) return "Falta correr el SQL 73 en Lab › Base de datos.";
    if (/row-level security|42501|permission/i.test(m)) return "No tienes permiso para hacer esto.";
    if (/Failed to fetch|NetworkError/i.test(m)) return "Sin conexión. Revisa tu internet e intenta otra vez.";
    return m.replace(/^Error:\s*/, "") || "Algo salió mal. Intenta otra vez.";
  }
  const etArea = (a) => '<span class="et-area"><i style="background:' + (AREAS[a] || ["", "#8794b0"])[1] + '"></i>' + esc((AREAS[a] || [a])[0]) + "</span>";

  /* ---------- carga ---------- */
  async function cargaCatalogo() { Object.assign(S, await API.catalogo()); }
  async function cargaPacientes() { const r = await API.pacientes(); S.pacientes = r.pacientes; S.pacAreas = r.areas; }
  async function cargaHoy() { const d = hoy(); S.citasHoy = await API.citas(d, suma(d, 1)); }
  async function cargaDia() { if (!ST.dia) ST.dia = hoy(); S.citasDia = ST.dia === hoy() ? S.citasHoy : await API.citas(ST.dia, suma(ST.dia, 1)); }
  async function cargaTodo() { await Promise.all([cargaCatalogo(), cargaPacientes(), cargaHoy()]); await cargaDia(); }

  /* ---------- arranque ---------- */
  async function arranca() {
    try {
      const r = await API.inicia();
      if (r.sinSesion) { location.replace("../acceso.html?producto=salud"); return; }
      S.yo = r.yo; S.cuentas = r.cuentas || [];
      if (!r.cuenta) { pintaEleccion(); return; }
      S.cuenta = r.cuenta; API.usa(r.cuenta);
      S.info = await API.info();
      document.querySelectorAll("[data-negocio]").forEach((e) => (e.textContent = S.cuenta.nombre));
      if (!S.info.configurado) {
        if (esDueno()) { pintaPrimerUso(); return; }
        pantallaMensaje("Tu consultorio todavía no está listo", "El dueño tiene que terminar la configuración. Cuando lo haga, vuelve a entrar.");
        return;
      }
      await cargaTodo();
      ST.vista = params.get("vista") && VISTAS[params.get("vista")] ? params.get("vista") : "hoy";
      pinta();
      if (!S.info.con_pin) creaPin(true); else if (debeBloquear()) bloquea();
      cargaTurno().then(() => { if (!bloqueado && ST.vista === "hoy") pinta(); });
      vigila();
    } catch (e) { pantallaMensaje("No se pudo abrir Nuvoor Health & Fitness", errorBonito(e)); }
  }
  function pantallaMensaje(t, m) {
    $("#main").innerHTML = '<section class="tarjeta" style="max-width:560px;margin:40px auto"><h1 class="titulo" style="font-size:28px">' + esc(t) + '</h1><p class="sub">' + esc(m) + '</p><div class="fila" style="margin-top:16px"><a class="btn pri" href="../acceso.html?producto=salud">Ir a la entrada</a></div></section>';
  }
  function pintaEleccion() {
    if (!S.cuentas.length) { pantallaMensaje("No tienes un consultorio en Nuvoor Health & Fitness", "Pide al dueño del consultorio que te invite, o agrega un negocio de Health & Fitness desde la entrada."); return; }
    $("#main").innerHTML = '<section class="tarjeta" style="max-width:560px;margin:40px auto"><h1 class="titulo" style="font-size:30px">¿Con qué consultorio trabajas hoy?</h1><div class="filas" style="margin-top:14px">' +
      S.cuentas.map((c) => '<a class="fp" href="?cuenta=' + encodeURIComponent(c.id) + '"><span class="av chico">' + esc(ini(c.nombre)) + '</span><span class="fp-t"><b>' + esc(c.nombre) + '</b><small>' + esc(c.rol === "admin" ? "Dueño" : "Equipo") + '</small></span><span class="fp-s">Abrir</span></a>').join("") + "</div></section>";
  }

  /* ---------- primer uso (sólo el dueño) ---------- */
  const PU = { paso: 0, modo: "consultas", areas: ["nutricion"] };
  function pintaPrimerUso() {
    const b = $("#bienv"); b.hidden = false;
    const op = (k, t, d) => '<button type="button" class="opcion" data-a="pu-modo" data-v="' + k + '" aria-pressed="' + (PU.modo === k) + '"><span class="titulo">' + t + '</span><span class="sub">' + d + "</span></button>";
    b.innerHTML = '<div class="bienv-caja"><div class="marca"><div class="logo"><img src="../marca/n-64.png" alt="Nuvoor"></div><div><span class="palabra" role="img" aria-label="Nuvoor"></span><b>Health &amp; Fitness</b><small>' + esc(S.cuenta.nombre) + '</small></div></div>' +
      '<p class="mini">Paso 1 de 1 · lo puedes cambiar después en Ajustes</p><h1 class="titulo" style="font-size:30px">¿Qué das en tu negocio?</h1><div class="opciones">' +
      op("consultas", "Consultas", "Nutrición, odontología, psicología, medicina y más. Cada área con su expediente.") + op("clases", "Clases", "Pilates, funcional, yoga. Horarios, cupo y membresías.") + op("ambos", "Las dos", "Consultorio y estudio juntos. Cada quien ve sólo lo suyo.") + "</div>" +
      (PU.modo !== "clases" ? '<h2 style="margin-top:18px">¿De qué área es tu consultorio?</h2><p class="mini">Elige una o varias. Cada profesional ve el expediente de su área.</p><div class="chips">' +
        Object.keys(AREAS).map((a) => '<button type="button" class="chip" data-a="pu-area" data-v="' + a + '" aria-pressed="' + PU.areas.includes(a) + '"><i class="pt" style="background:' + AREAS[a][1] + '"></i>' + esc(AREAS[a][0]) + "</button>").join("") + "</div>" : "") +
      '<div class="fila" style="margin-top:20px"><button type="button" class="btn pri crece" data-a="pu-listo">Seguir</button></div></div>';
  }
  async function guardaPrimerUso() {
    if (PU.modo !== "clases" && !PU.areas.length) { toast("Elige al menos un área."); return; }
    await API.configura({ modo: PU.modo, areas: PU.areas.length ? PU.areas : ["nutricion"], bloqueo_minutos: 5 });
    $("#bienv").hidden = true; S.info = await API.info(); await cargaTodo(); ST.vista = "ajustes"; ST.tabAj = "equipo"; pinta();
    if (!S.info.con_pin) creaPin(true);
  }

  /* ---------- menú ---------- */
  function menu() { const m = ["hoy"]; if (conConsultas()) m.push("agenda", "pacientes"); if (S.info && S.info.modo !== "consultas") { if (!conConsultas()) m.push("pacientes"); m.push("clases"); } m.push("cobros", "ajustes"); return m; }
  function pinta() {
    const m = menu(), actual = ST.vista === "paciente" ? "pacientes" : ST.vista;
    if (!m.includes(actual)) { ST.vista = "hoy"; return pinta(); }
    $("#navs").innerHTML = m.map((k) => '<button class="nav" data-ir="' + k + '"' + (actual === k ? ' aria-current="page"' : "") + ">" + svg(k) + esc(VISTAS[k]) + "</button>").join("");
    $("#tabbar").style.setProperty("--n", m.length);
    $("#tabbar").innerHTML = m.map((k) => '<button data-ir="' + k + '"' + (actual === k ? ' aria-current="page"' : "") + ">" + svg(k) + esc(VISTAS[k]) + "</button>").join("");
    const rolTxt = esDueno() ? "Dueño" : soyProfesional() ? (AREAS[yoPersona().area] || [""])[0] : yoPersona() ? CARGO[yoPersona().cargo] : "Recepción";
    $$("[data-quien]").forEach((e) => (e.innerHTML = '<span class="av" style="width:36px;height:36px;font-size:14px">' + esc(ini(nombreYo())) + '</span><span class="solo-riel"><b style="display:block;font-size:14px">' + esc(nombreYo()) + "</b><small>" + esc(rolTxt) + "</small></span>"));
    const V = { hoy: vHoy, agenda: vAgenda, pacientes: vPacientes, paciente: vPaciente, ajustes: vAjustes, cobros: () => CAJA.vCobros(), clases: () => CAJA.vClases() }[ST.vista] || vHoy;
    $("#main").innerHTML = V();
    if (pinta.ult !== ST.vista) { const mm = $("#main"); mm.classList.remove("cambio"); void mm.offsetWidth; mm.classList.add("cambio"); pinta.ult = ST.vista; }
  }

  /* ---------- Hoy ---------- */
  function vHoy() {
    const d = hoy(), ahora = ahoraMin();
    const mias = S.citasHoy.filter((c) => vivas(c) && (veTodo() || misFilas().some((p) => p.id === c.profesional_id))).sort((a, b) => (a.inicia < b.inicia ? -1 : 1));
    const at = mias.filter((c) => c.estado === "atendida").length, prox = mias.find((c) => minDe(c.termina) > ahora && c.estado !== "atendida");
    const noConf = mias.filter((c) => c.estado === "agendada"), ia = mias.filter((c) => c.origen === "nexus").length;
    const pacsHoy = [...new Set(mias.map((c) => c.paciente_id))], sinFirma = pacsHoy.map(paciente).filter((p) => p.id && !p.consentimiento_en);
    const tit = mias.length + (mias.length === 1 ? " consulta hoy" : " consultas hoy");
    let h = '<section class="hoy-cab"><div class="crece"><p class="sub">' + esc(saludo()) + ", " + esc(corto(nombreYo())) + " · " + esc(fechaLarga(d)) + '</p><h1 class="titulo">' + esc(tit) + '</h1></div><div class="fila"><button class="btn" data-ir="agenda">Agenda</button><button class="btn pri" data-a="nueva-cita">Nueva cita</button></div></section>';
    const et = estadoTurno(S.turno);
    if (et && (et.falta || et.comida) && S.info.con_pin) h += '<div class="aviso informativo turno-aviso">' + (et.comida ? "Sigues en tu comida." : "Todavía no checas tu entrada de hoy.") + '<div class="acciones"><button class="btn pri chico" data-a="checar-turno">' + (et.comida ? "Regresar" : "Checar entrada") + "</button></div></div>";
    const kp = [["Atendidas", at + " de " + mias.length, mias.length ? at / mias.length : 0, prox ? "Siguiente " + hm(minDe(prox.inicia)) : "Sin más citas hoy"],
      ["Por confirmar", String(noConf.length), null, noConf.length === 1 ? "cita sin confirmar" : "citas sin confirmar"],
      ["Sin consentimiento", String(sinFirma.length), null, "de los pacientes de hoy"],
      ["Agendó la IA", String(ia), null, ia === 1 ? "cita por Nuvoor CRM" : "citas por Nuvoor CRM"]];
    h += '<section class="franja" style="--k:' + kp.length + '">' + kp.map(([a, b, r, c]) => '<div class="kp"><small>' + esc(a) + "</small><b>" + esc(b) + '</b><span class="riel-k">' + (r === null ? "" : '<i style="width:' + Math.round(r * 100) + '%"></i>') + "</span><small>" + esc(c) + "</small></div>").join("") + "</section>";
    const H0 = 480, H1 = 1200, pct = (m) => Math.max(0, Math.min(100, ((m - H0) / (H1 - H0)) * 100));
    const estH = (c) => (c.estado === "confirmada" && minDe(c.termina) < ahora ? ["Sin atender", "r"] : [ESTADO[c.estado][0], ESTADO[c.estado][1]]);
    h += '<section class="tarjeta agenda"><div class="sig-c"><h2>Citas de hoy</h2><span class="mini">' + at + " de " + mias.length + " atendidas</span></div>" + (mias.length ?
      '<div class="ag-e"><div class="ag-h">' + [8, 11, 14, 17, 20].map((x) => '<i style="left:' + pct(x * 60) + '%">' + (x > 12 ? x - 12 : x) + (x >= 12 ? " pm" : " am") + "</i>").join("") + '</div><div class="ag-l"><span class="ag-p" style="width:' + pct(ahora) + '%"></span>' + (ahora > H0 && ahora < H1 ? '<span class="ag-a" style="left:' + pct(ahora) + '%"></span>' : "") +
        mias.map((c) => '<span class="ag-n' + (c.estado === "atendida" ? " ok" : minDe(c.termina) < ahora ? " tarde" : "") + '" style="left:' + pct(minDe(c.inicia)) + '%" title="' + hm(minDe(c.inicia)) + '"></span>').join("") + "</div></div>" +
        '<div class="filas">' + mias.map((c) => { const p = paciente(c.paciente_id), e = estH(c); return '<button class="fp" data-a="ver-cita" data-id="' + esc(c.id) + '"><span class="ag-hr' + (e[1] === "r" ? " mal" : "") + '">' + hm(minDe(c.inicia)) + '</span><span class="av chico">' + esc(ini(p.nombre)) + '</span><span class="fp-t"><b>' + esc(p.nombre) + "</b><small>" + esc(servicio(c.servicio_id).nombre) + " · " + esc(corto(persona(c.profesional_id).nombre)) + (c.origen === "nexus" ? " · agendó la IA" : "") + '</small></span><span class="est ' + e[1] + '">' + esc(e[0]) + "</span></button>"; }).join("") + "</div>"
      : '<p class="vacio">No hay citas hoy. Toca «Nueva cita» para agendar.</p>') + "</section>";
    h += '<div class="hoy-2">';
    if (prox) {
      const p = paciente(prox.paciente_id), pr = persona(prox.profesional_id), falta = minDe(prox.inicia) - ahora;
      h += '<section class="tarjeta sig"><div class="sig-c"><h2>Sigue</h2><span class="mini">' + (falta > 0 ? "En " + (falta >= 60 ? Math.floor(falta / 60) + " h " : "") + (falta % 60) + " min" : "Ahora") + '</span></div><div class="fila" style="gap:14px"><span class="av">' + esc(ini(p.nombre)) + '</span><span class="fp-t"><b>' + esc(p.nombre) + "</b><small>" + esc(servicio(prox.servicio_id).nombre) + " · " + hm(minDe(prox.inicia)) + " con " + esc(corto(pr.nombre)) + '</small></span></div><dl class="datos" style="margin-top:12px"><div><dt>Área</dt><dd>' + esc((AREAS[pr.area] || ["General"])[0]) + "</dd></div><div><dt>Consentimiento</dt><dd" + (p.consentimiento_en ? "" : ' class="mal"') + ">" + (p.consentimiento_en ? "Firmado" : "Falta firmar") + '</dd></div></dl><div class="fila" style="margin-top:14px"><button class="btn" data-a="ver-cita" data-id="' + esc(prox.id) + '">Ver cita</button><button class="btn" data-a="abre-pac" data-id="' + esc(p.id) + '">Ver paciente</button></div></section>';
    }
    const tareas = [];
    if (sinFirma.length) tareas.push(["Falta firmar el consentimiento", sinFirma.map((p) => p.nombre.split(" ")[0]).slice(0, 3).join(", ") + (sinFirma.length > 3 ? " y " + (sinFirma.length - 3) + " más" : ""), "pacientes", "m"]);
    const fut = noConf.filter((c) => minDe(c.inicia) > ahora); if (fut.length) tareas.push(["Citas sin confirmar", fut.map((c) => hm(minDe(c.inicia)) + " " + paciente(c.paciente_id).nombre.split(" ")[0]).join(", "), "agenda", "m"]);
    const sinAtender = mias.filter((c) => ["confirmada", "llego"].includes(c.estado) && minDe(c.termina) < ahora); if (sinAtender.length) tareas.push(["Citas que ya pasaron sin cerrar", sinAtender.map((c) => hm(minDe(c.inicia)) + " " + paciente(c.paciente_id).nombre.split(" ")[0]).join(", "), "agenda", "r"]);
    if (esDueno() && !S.horarios.length) tareas.push(["Falta poner horarios", "Sin horarios no salen horas libres para agendar", "ajustes", "a"]);
    h += '<section class="tarjeta lis"><div class="sig-c"><h2>Para que no se te pase</h2><span class="mini">' + tareas.length + (tareas.length === 1 ? " pendiente" : " pendientes") + "</span></div>" + (tareas.length ? '<div class="filas">' + tareas.map(([a, b, ir, e]) => '<button class="fp" data-ir="' + ir + '"><span class="est ' + e + '"></span><span class="fp-t"><b>' + esc(a) + "</b><small>" + esc(b) + '</small></span><span class="fp-s">Ver</span></button>').join("") + "</div>" : '<p class="vacio">Nada pendiente por ahora.</p>') + "</section></div>";
    return h;
  }

  /* ---------- Agenda ---------- */
  function vAgenda() {
    if (!ST.dia) ST.dia = hoy();
    const profs = daConsultas(); if (ST.filtro === null) ST.filtro = veTodo() ? "todos" : (misFilas()[0] || {}).id || "todos";
    const dias = []; for (let d = hoy(); dias.length < 10; d = suma(d, 1)) if (dow(d) !== 0) dias.push(d);
    if (!dias.includes(ST.dia)) dias.unshift(ST.dia);
    const del = S.citasDia.slice().sort((a, b) => (a.inicia < b.inicia ? -1 : 1));
    const cols = ST.filtro === "todos" ? profs : profs.filter((p) => p.id === ST.filtro);
    let h = '<div class="cab"><div class="crece"><h1 class="titulo">Agenda</h1><p class="sub" style="margin:4px 0 0">' + esc(fechaLarga(ST.dia)) + " · " + del.filter(vivas).length + (del.filter(vivas).length === 1 ? " cita" : " citas") + '</p></div><button class="btn pri" data-a="nueva-cita">+ Nueva cita</button></div>';
    h += '<div class="desliza">' + dias.map((d) => '<button class="dia" data-a="dia" data-d="' + d + '" aria-pressed="' + (d === ST.dia) + '"><small>' + DC[dow(d)] + "</small><b>" + +d.slice(8) + "</b>" + (d === hoy() ? "<i></i>" : "<small>&nbsp;</small>") + "</button>").join("") + '<label class="dia otro"><small>Otro</small><input type="date" data-a="dia-otro" value="' + ST.dia + '" aria-label="Elegir otro día"></label></div>';
    if (profs.length > 1) h += '<div class="chips"><button class="chip" data-a="filtro" data-f="todos" aria-pressed="' + (ST.filtro === "todos") + '">Todos</button>' + profs.map((p) => '<button class="chip" data-a="filtro" data-f="' + esc(p.id) + '" aria-pressed="' + (ST.filtro === p.id) + '">' + esc(corto(p.nombre)) + "</button>").join("") + "</div>";
    if (!profs.length) return h + '<div class="aviso">Todavía no hay profesionales que den consultas. ' + (esDueno() ? "Dalos de alta en Ajustes › Equipo." : "Pídele al dueño que los dé de alta.") + "</div>";
    h += '<p class="desliza-nota" aria-hidden="true">Hay ' + cols.length + " profesionales: desliza para ver a todos →</p>";
    h += '<div class="columnas" style="--n:' + cols.length + '">' + cols.map((p) => { const cs = del.filter((c) => c.profesional_id === p.id);
      return '<section><div class="col-cab" style="--c:' + esc(p.color) + '"><i></i><b>' + esc(p.nombre) + '</b><span class="mini">' + cs.filter(vivas).length + (cs.filter(vivas).length === 1 ? ' cita' : ' citas') + '</span></div><div class="lista">' + (cs.length ? cs.map(tarjetaCita).join("") : '<div class="tarjeta limpia vacio">Sin citas.</div>') + "</div></section>"; }).join("") + "</div>";
    return h + '<div class="aviso ia">La IA de Nuvoor CRM agenda en esta misma agenda: lo que se aparta aquí ya no se le ofrece a nadie.</div>';
  }
  function tarjetaCita(c) {
    const p = paciente(c.paciente_id), s = servicio(c.servicio_id), e = ESTADO[c.estado];
    return '<button class="cita ' + c.estado + '" style="--c:' + esc(persona(c.profesional_id).color) + '" data-a="ver-cita" data-id="' + esc(c.id) + '"><span class="hora">' + hm(minDe(c.inicia)) + "<small>" + dur(c) + ' min</small></span><span class="crece"><b style="display:block;font-size:16px">' + esc(p.nombre) + '</b><span class="sub" style="font-size:13.5px">' + esc(s.nombre) + (s.en_linea ? " · en línea" : "") + '</span><span class="fila" style="gap:6px;margin-top:6px"><span class="et ' + e[2] + '">' + e[0] + "</span>" + (c.origen === "nexus" ? '<span class="et ia">Agendó la IA</span>' : "") + "</span></span></button>";
  }

  /* ---------- Pacientes ---------- */
  function vPacientes() {
    const q = ST.busca.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const L = S.pacientes.filter((p) => !p.archivado_en && (!q || p.nombre.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").includes(q) || String(p.telefono || "").includes(q)) && (ST.areaF === "todas" || areasDe(p.id).includes(ST.areaF)));
    const sinFirma = S.pacientes.filter((p) => !p.archivado_en && !p.consentimiento_en).length;
    let h = '<div class="cab"><div class="crece"><h1 class="titulo">Pacientes</h1><p class="sub" style="margin:4px 0 0">' + S.pacientes.filter((p) => !p.archivado_en).length + " pacientes" + (sinFirma ? " · " + sinFirma + " sin consentimiento" : "") + '</p></div><button class="btn pri" data-a="nuevo-paciente">+ Paciente</button></div>';
    h += '<label class="busca"><input type="search" data-a="busca" value="' + esc(ST.busca) + '" placeholder="Buscar por nombre o teléfono" aria-label="Buscar paciente"></label>';
    if (areasNeg().length > 1) h += '<div class="chips"><button class="chip" data-a="area-f" data-v="todas" aria-pressed="' + (ST.areaF === "todas") + '">Todas</button>' + areasNeg().map((a) => '<button class="chip" data-a="area-f" data-v="' + a + '" aria-pressed="' + (ST.areaF === a) + '"><i class="pt" style="background:' + AREAS[a][1] + '"></i>' + esc(AREAS[a][0]) + "</button>").join("") + "</div>";
    h += '<section class="tarjeta"><div class="filas" id="listaPac">' + (L.length ? L.map((p) => '<button class="fp" data-a="abre-pac" data-id="' + esc(p.id) + '"><span class="av chico">' + esc(ini(p.nombre)) + '</span><span class="fp-t"><b>' + esc(p.nombre) + "</b><small>" + (areasDe(p.id).map((a) => AREAS[a] ? AREAS[a][0] : a).join(" · ") || "Sin área") + (p.telefono ? " · " + esc(p.telefono) : "") + '</small></span><span class="est ' + (p.consentimiento_en ? "v" : "m") + '">' + (p.consentimiento_en ? "Consentimiento" : "Falta firmar") + "</span></button>").join("") : '<p class="vacio">' + (q ? "Nadie coincide con «" + esc(ST.busca) + "»." : "Todavía no hay pacientes. Toca «+ Paciente».") + "</p>") + "</div></section>";
    return h;
  }
  function vPaciente() {
    const p = paciente(ST.pac); if (!p.id) { ST.vista = "pacientes"; return vPacientes(); }
    const ar = areasDe(p.id), libres = areasNeg().filter((a) => !ar.includes(a));
    const edad = p.nacimiento ? Math.floor((Date.now() - new Date(p.nacimiento + "T12:00:00Z")) / 31557600000) : null;
    const cs = S.citasPac.slice().sort((a, b) => (a.inicia < b.inicia ? 1 : -1)), fut = cs.filter((c) => diaDe(c.inicia) >= hoy() && vivas(c)).reverse(), pas = cs.filter((c) => diaDe(c.inicia) < hoy() || (diaDe(c.inicia) === hoy() && !vivas(c))).slice(0, 8);
    let h = '<div class="fila"><button class="btn chico" data-ir="pacientes">‹ Pacientes</button></div>';
    h += '<section class="heroe heroe-c"><div class="fila" style="gap:16px;align-items:center"><span class="av g">' + esc(ini(p.nombre)) + '</span><div class="crece"><h1 class="titulo" style="font-size:30px">' + esc(p.nombre) + '</h1><p class="sub" style="margin:2px 0 0">' + [edad != null ? edad + " años" : "", p.telefono, p.correo].filter(Boolean).map(esc).join(" · ") + '</p></div></div><div class="fila" style="margin-top:14px"><button class="btn pri" data-a="nueva-cita" data-pac="' + esc(p.id) + '">Agendar</button><button class="btn" data-a="edita-pac" data-id="' + esc(p.id) + '">Editar datos</button></div></section>';
    h += '<div class="chips">' + ar.map((a) => '<span class="chip" aria-pressed="true"><i class="pt" style="background:' + AREAS[a][1] + '"></i>' + esc(AREAS[a][0]) + "</span>").join("") + (libres.length ? '<button class="chip" data-a="otra-area" data-id="' + esc(p.id) + '">+ Otra área</button>' : "") + "</div>";
    h += p.consentimiento_en ? '<div class="aviso ok">Consentimiento registrado el ' + esc(fechaC(diaDe(p.consentimiento_en))) + (p.consentimiento_medio ? " (" + esc({ papel: "en papel", firma_electronica: "firma electrónica", whatsapp: "por WhatsApp" }[p.consentimiento_medio] || p.consentimiento_medio) + ")" : "") + ".</div>"
      : '<div class="aviso cuidado">Falta el consentimiento firmado. Pídelo antes de la consulta.<div class="acciones"><button class="btn chico" data-a="consentimiento" data-id="' + esc(p.id) + '">Registrar consentimiento</button></div></div>';
    h += '<section class="tarjeta"><div class="sig-c"><h2>Hoy y próximas citas</h2></div>' + (fut.length ? '<div class="filas">' + fut.map(filaCitaPac).join("") + "</div>" : '<p class="vacio">Sin citas próximas.</p>') + "</section>";
    h += EXP.seccion(p);
    if (pas.length) h += '<section class="tarjeta"><div class="sig-c"><h2>Citas anteriores</h2></div><div class="filas">' + pas.map(filaCitaPac).join("") + "</div></section>";
    if (esDueno()) h += '<div class="fila"><button class="btn chico" data-a="archiva-pac" data-id="' + esc(p.id) + '">Archivar paciente</button></div>';
    return h;
  }
  const filaCitaPac = (c) => { const e = ESTADO[c.estado], d = diaDe(c.inicia); return '<button class="fp" data-a="ver-cita" data-id="' + esc(c.id) + '"><span class="ag-hr">' + esc(d === hoy() ? "Hoy" : DC[dow(d)] + " " + fechaC(d)) + '</span><span class="fp-t"><b>' + esc(servicio(c.servicio_id).nombre) + "</b><small>" + hm(minDe(c.inicia)) + " · " + esc(persona(c.profesional_id).nombre) + '</small></span><span class="est ' + e[1] + '">' + esc(e[0]) + "</span></button>"; };

  /* ---------- Ajustes ---------- */
  function vAjustes() {
    const tabs = esDueno() ? [["negocio", "Negocio"], ["equipo", "Equipo"], ["servicios", "Servicios"], ["horarios", "Horarios"]].concat(S.info.modo !== "consultas" ? [["planes", "Membresías"]] : [], conConsultas() ? [["crm", "IA de Nuvoor CRM"]] : [], [["pin", "Mi PIN"]]) : [["pin", "Mi PIN"]];
    if (!tabs.some((t) => t[0] === ST.tabAj)) ST.tabAj = tabs[0][0];
    let h = '<div class="cab"><div class="crece"><h1 class="titulo">Ajustes</h1><p class="sub" style="margin:4px 0 0">' + esc(S.cuenta.nombre) + '</p></div><button class="btn" data-a="salir">Cerrar sesión</button></div>';
    h += '<div class="tabs" role="tablist">' + tabs.map(([k, t]) => '<button class="tab" role="tab" data-a="tab-aj" data-v="' + k + '" aria-selected="' + (ST.tabAj === k) + '">' + t + "</button>").join("") + "</div>";
    if (ST.tabAj === "negocio") {
      const n = S.info;
      h += '<section class="tarjeta"><h2>¿Qué das en tu negocio?</h2><div class="chips" style="margin-top:10px">' + [["consultas", "Consultas"], ["clases", "Clases"], ["ambos", "Las dos"]].map(([k, t]) => '<button class="chip" data-a="aj-modo" data-v="' + k + '" aria-pressed="' + (n.modo === k) + '">' + t + "</button>").join("") + '</div><p class="mini" style="margin-top:8px">Con clases, aparecen Clases y Ajustes › Membresías.</p></section>';
      h += '<section class="tarjeta"><h2>Áreas del consultorio</h2><p class="mini">Cada profesional ve el expediente de su área. Quitar un área no borra nada.</p><div class="filas" style="margin-top:8px">' + Object.keys(AREAS).map((a) => '<button class="fp" data-a="aj-area" data-v="' + a + '"><i class="pt g" style="background:' + AREAS[a][1] + '"></i><span class="fp-t"><b>' + esc(AREAS[a][0]) + "</b><small>" + esc(AREA_DESC[a]) + (["fisioterapia", "optometria", "podologia"].includes(a) ? " · modelo base" : "") + '</small></span><span class="interruptor" aria-checked="' + areasNeg().includes(a) + '" role="switch"></span></button>').join("") + "</div></section>";
      h += '<section class="tarjeta"><h2>Bloqueo de pantalla</h2><p class="mini">Si nadie usa la pantalla, se bloquea y pide el PIN de quien entró.</p><div class="chips" style="margin-top:10px">' + [2, 5, 10, 15, 30].map((m) => '<button class="chip" data-a="aj-bloqueo" data-v="' + m + '" aria-pressed="' + (n.bloqueo_minutos === m) + '">' + m + " min</button>").join("") + "</div></section>";
    } else if (ST.tabAj === "equipo") {
      h += '<div class="fila"><h2 class="crece">Tu equipo</h2><button class="btn" data-a="invita">Invitar por correo</button><button class="btn pri" data-a="persona">+ Persona</button></div><p class="mini">Cada persona entra con su propio correo y su PIN. Recepción ve la agenda y los pacientes, nunca el expediente.</p>';
      h += '<section class="tarjeta"><div class="filas">' + S.equipo.map((p) => { const m = (S.miembros || []).find((x) => x.usuario_id === p.usuario_id);
        return '<button class="fp" data-a="persona" data-id="' + esc(p.id) + '"' + (p.activo ? "" : ' style="opacity:.6"') + '><span class="av chico">' + esc(ini(p.nombre)) + '</span><span class="fp-t"><b>' + esc(p.nombre) + "</b><small>" + esc(CARGO[p.cargo] || p.cargo) + (p.area ? " · " + esc(AREAS[p.area][0]) : "") + (p.da_clases ? " · da clases" : "") + (p.activo ? "" : " · inactiva") + (function () { const t = (S.turnos || []).find((x) => x.usuario_id && x.usuario_id === p.usuario_id), e = t ? (t.dentro ? "Entró " + hm(minDe(t.entrada_hoy || t.ultima.instante)) : (t.opciones || [])[0] === "comida_regreso" ? "Comiendo" : t.minutos_hoy ? "Salió · " + horasTxt(t.minutos_hoy) : "Sin checar hoy") : ""; return e ? " · " + esc(e) : ""; })() + '</small></span><span class="est ' + (p.usuario_id ? (m && !m.con_pin ? "m" : "v") : "a") + '">' + (p.usuario_id ? (m && !m.con_pin ? "Sin PIN" : "Con acceso") : "Sin acceso") + "</span></button>"; }).join("") + "</div></section>";
    } else if (ST.tabAj === "servicios") {
      h += '<div class="fila"><h2 class="crece">Servicios</h2><button class="btn pri" data-a="servicio">+ Servicio</button></div><p class="mini">Cada servicio es de un área: sólo se agenda con profesionales de esa área.</p>';
      h += '<section class="tarjeta"><div class="filas">' + (S.servicios.length ? S.servicios.map((s) => '<button class="fp" data-a="servicio" data-id="' + esc(s.id) + '"' + (s.activo ? "" : ' style="opacity:.6"') + '><span class="fp-t"><b>' + esc(s.nombre) + "</b><small>" + (s.area ? esc(AREAS[s.area][0]) : "General") + " · " + s.minutos + " min" + (s.en_linea ? " · en línea" : "") + '</small></span><span class="fp-s">$' + Number(s.precio || 0).toLocaleString("es-MX") + "</span></button>").join("") : '<p class="vacio">Agrega tu primer servicio, por ejemplo «Primera consulta, 60 min».</p>') + "</div></section>";
    } else if (ST.tabAj === "horarios") {
      h += '<h2>Horarios de atención</h2><p class="mini">Con estos horarios salen las horas libres al agendar, también para Nuvoor CRM.</p>';
      h += daConsultas().map((p) => { const hs = S.horarios.filter((x) => x.profesional_id === p.id).sort((a, b) => a.dia - b.dia || (a.desde < b.desde ? -1 : 1));
        return '<section class="tarjeta"><div class="fila"><h2 class="crece" style="font-size:16px">' + esc(p.nombre) + '</h2><button class="btn chico" data-a="horario" data-prof="' + esc(p.id) + '">+ Horario</button></div>' + (hs.length ? '<div class="filas">' + hs.map((x) => '<div class="renglon"><span class="crece">' + DIAS[x.dia] + " · " + String(x.desde).slice(0, 5) + " a " + String(x.hasta).slice(0, 5) + '</span><button class="btn chico" data-a="borra-horario" data-id="' + esc(x.id) + '">Quitar</button></div>').join("") + "</div>" : '<p class="vacio">Sin horarios.</p>') + "</section>"; }).join("") || '<div class="aviso">Primero da de alta a tu equipo.</div>';
    } else if (ST.tabAj === "planes") { h += CAJA.ajPlanes();
    } else if (ST.tabAj === "crm") { h += CAJA.ajCrm();
    } else {
      h += '<section class="tarjeta"><h2>Mi PIN</h2><p class="sub">Con tu PIN desbloqueas la pantalla. Nadie más lo ve, ni el dueño.</p><div class="fila" style="margin-top:12px"><button class="btn pri" data-a="cambia-pin">' + (S.info.con_pin ? "Cambiar mi PIN" : "Poner mi PIN") + '</button><button class="btn" data-a="bloquear">Bloquear ahora</button></div></section>';
    }
    return h;
  }

  /* ---------- hojas ---------- */
  let hojaSubmit = null;
  function abreHoja(html, alGuardar) { $("#hoja").innerHTML = '<form id="hform" style="display:contents" novalidate>' + html + "</form>"; $("#velo").hidden = false; hojaSubmit = alGuardar || null; const f = $("#hform input:not([type=hidden]),#hform select"); if (f && innerWidth > 700) f.focus(); }
  function cierraHoja() { $("#velo").hidden = true; $("#hoja").innerHTML = ""; hojaSubmit = null; }
  const pie = (t, extra) => '<div class="hoja-pie">' + (extra || "") + '<button type="button" class="btn" data-a="cierra">Cancelar</button>' + (t ? '<button class="btn pri">' + t + "</button>" : "") + "</div>";
  const val = (n) => { const e = $("#hform").elements[n]; return e ? String(e.value || "").trim() : ""; };

  function hojaCita(c) {
    const p = paciente(c.paciente_id), s = servicio(c.servicio_id), pr = persona(c.profesional_id), e = ESTADO[c.estado], d = diaDe(c.inicia);
    const pasos = { agendada: [["confirmada", "Confirmar"], ["llego", "Ya llegó"]], confirmada: [["llego", "Ya llegó"], ["atendida", "Atendida"]], llego: [["atendida", "Atendida"]], atendida: [], cancelada: [["agendada", "Reactivar"]], falto: [["agendada", "Reactivar"]] }[c.estado] || [];
    abreHoja('<h2>' + esc(p.nombre) + '</h2><p class="sub" style="margin:0">' + esc(s.nombre) + " · " + esc(DIAS[dow(d)] + " " + fechaC(d)) + " · " + hm(minDe(c.inicia)) + " a " + hm(minDe(c.termina)) + '</p><dl class="datos"><div><dt>Con</dt><dd>' + esc(pr.nombre) + "</dd></div><div><dt>Área</dt><dd>" + esc((AREAS[pr.area] || ["General"])[0]) + "</dd></div><div><dt>Estado</dt><dd>" + esc(e[0]) + "</dd></div><div><dt>Origen</dt><dd>" + (c.origen === "nexus" ? "Agendó la IA" : c.origen === "reserva" ? "Reservó en línea" : "En recepción") + "</dd></div></dl>" + (c.nota ? '<p class="mini">Nota de agenda: ' + esc(c.nota) + "</p>" : "") +
      '<div class="fila" style="flex-wrap:wrap;gap:8px">' + pasos.map(([k, t]) => '<button type="button" class="btn' + (k === pasos[0][0] ? " pri" : "") + '" data-a="estado" data-id="' + esc(c.id) + '" data-v="' + k + '">' + t + "</button>").join("") + (["llego", "atendida"].includes(c.estado) ? '<button type="button" class="btn' + (c.estado === "atendida" ? " pri" : "") + '" data-a="k-cobra" data-cita="' + esc(c.id) + '">Cobrar</button>' : "") + (vivas(c) && c.estado !== "atendida" ? '<button type="button" class="btn" data-a="mover" data-id="' + esc(c.id) + '">Mover</button><button type="button" class="btn" data-a="estado" data-id="' + esc(c.id) + '" data-v="falto">No vino</button><button type="button" class="btn" data-a="estado" data-id="' + esc(c.id) + '" data-v="cancelada">Cancelar cita</button>' : "") + (misFilas().some((x) => x.id === c.profesional_id && x.cargo === "profesional") && p.consentimiento_en && vivas(c) && c.estado !== "atendida" ? '<button type="button" class="btn pri" data-a="abre-pac" data-id="' + esc(p.id) + '" data-consulta="' + esc(pr.area) + '" data-cita="' + esc(c.id) + '">Iniciar ' + (pr.area === "psicologia" ? "sesión" : "consulta") + "</button>" : "") + '<button type="button" class="btn" data-a="abre-pac" data-id="' + esc(p.id) + '">' + (S.info.ve_expediente ? "Abrir expediente" : "Ver paciente") + '</button></div>' + pie(""));
  }
  function hojaNuevaCita(o) {
    o = o || {};
    if (!daConsultas().length) { toast("Primero da de alta a un profesional en Ajustes › Equipo."); return; }
    const mia = soyProfesional() ? misFilas().find((p) => p.cargo === "profesional") : null;
    const area = o.area || (mia && mia.area) || (o.pac && areasDe(o.pac)[0]) || areasNeg()[0];
    const pacs = S.pacientes.filter((p) => !p.archivado_en);
    abreHoja('<h2>Nueva cita</h2><label>Paciente<select name="pac" required><option value="">Elige al paciente</option>' + pacs.map((p) => '<option value="' + esc(p.id) + '"' + (p.id === o.pac ? " selected" : "") + ">" + esc(p.nombre) + "</option>").join("") + '</select></label><button type="button" class="btn chico" data-a="nuevo-paciente" data-desde="cita" style="justify-self:start">+ Paciente nuevo</button>' +
      '<div class="rejilla"><label>Área<select name="area">' + areasNeg().map((a) => '<option value="' + a + '"' + (a === area ? " selected" : "") + ">" + esc(AREAS[a][0]) + "</option>").join("") + '</select></label><label>Servicio<select name="serv"></select></label></div>' +
      '<div class="rejilla"><label>Con<select name="prof"></select></label><label>Día<input type="date" name="dia" value="' + (o.dia || (ST.dia && ST.dia >= hoy() ? ST.dia : hoy())) + '" min="' + hoy() + '"></label></div>' +
      '<p class="mini" style="margin:4px 0 0">Horarios libres</p><div class="horas" id="horas"><p class="vacio">Elige servicio y profesional.</p></div><input type="hidden" name="hora">' +
      '<label>Nota para la agenda (opcional)<input name="nota" maxlength="200" placeholder="Por ejemplo: trae sus estudios"></label><p class="mini">Esta nota la ve recepción: no escribas nada clínico aquí.</p>' + pie("Agendar"),
    async () => {
      const pac = val("pac"), sv = val("serv"), pr = val("prof"), hora = val("hora");
      if (!pac) return toast("Elige al paciente."); if (!sv || !pr) return toast("Elige servicio y profesional."); if (!hora) return toast("Elige un horario libre.");
      const [ini0, fin0] = hora.split("|");
      await API.crearCita({ paciente_id: pac, profesional_id: pr, servicio_id: sv, inicia: ini0, termina: fin0, precio: Number(servicio(sv).precio || 0), nota: val("nota") });
      const a = $("#hform").elements.area.value; if (!areasDe(pac).includes(a)) { try { await API.agregaArea(pac, a); } catch (e) { /* el área no es indispensable para la cita */ } }
      cierraHoja(); await Promise.all([cargaHoy(), cargaPacientes()]); ST.dia = diaDe(ini0); await cargaDia(); if (ST.vista === "paciente") await cargaCitasPac(); pinta(); toast("Cita agendada: " + paciente(pac).nombre.split(" ")[0] + ", " + hm(minDe(ini0)) + ".");
    });
    llenaServicios(mia && mia.id);
  }
  function llenaServicios(profPref) {
    const f = $("#hform"); if (!f) return; const a = f.elements.area.value;
    const ss = S.servicios.filter((s) => s.activo && (!s.area || s.area === a));
    f.elements.serv.innerHTML = ss.length ? ss.map((s) => '<option value="' + esc(s.id) + '">' + esc(s.nombre) + " · " + s.minutos + " min</option>").join("") : '<option value="">Sin servicios de esta área</option>';
    const ps = daConsultas().filter((p) => p.area === a || (!p.area && p.cargo === "coach"));
    f.elements.prof.innerHTML = ps.length ? ps.map((p) => '<option value="' + esc(p.id) + '"' + (p.id === profPref ? " selected" : "") + ">" + esc(p.nombre) + "</option>").join("") : '<option value="">Nadie de esta área</option>';
    pintaHoras();
  }
  async function pintaHoras(ignora) {
    const f = $("#hform"); if (!f || !f.elements.serv) return; const sv = f.elements.serv.value, pr = f.elements.prof.value, dia = f.elements.dia.value, caja = $("#horas");
    f.elements.hora.value = "";
    if (!sv || !pr || !dia) { caja.innerHTML = '<p class="vacio">Elige servicio y profesional.</p>'; return; }
    caja.innerHTML = '<p class="vacio">Buscando horarios…</p>';
    try {
      const L = (await API.libres(pr, sv, dia)).filter((x) => !ignora || true);
      if (f !== $("#hform") || f.elements.dia.value !== dia) return;
      caja.innerHTML = L.length ? L.map((x) => '<button type="button" class="chip" data-a="hora" data-v="' + esc(x.inicia + "|" + x.termina) + '" aria-pressed="false">' + hm(minDe(x.inicia)) + "</button>").join("") : '<p class="vacio">No hay horarios libres ese día. Prueba otro día' + (esDueno() ? " o revisa Ajustes › Horarios" : "") + ".</p>";
    } catch (e) { caja.innerHTML = '<p class="vacio">' + esc(errorBonito(e)) + "</p>"; }
  }
  function hojaMover(c) {
    const pr = persona(c.profesional_id);
    abreHoja('<h2>Mover la cita</h2><p class="sub" style="margin:0">' + esc(paciente(c.paciente_id).nombre) + " · " + esc(servicio(c.servicio_id).nombre) + '</p><input type="hidden" name="area" value="' + esc(pr.area) + '"><input type="hidden" name="serv" value="' + esc(c.servicio_id) + '"><div class="rejilla"><label>Con<select name="prof">' + daConsultas().filter((p) => p.area === pr.area).map((p) => '<option value="' + esc(p.id) + '"' + (p.id === pr.id ? " selected" : "") + ">" + esc(p.nombre) + '</option>').join("") + '</select></label><label>Día<input type="date" name="dia" value="' + diaDe(c.inicia) + '" min="' + hoy() + '"></label></div><div class="horas" id="horas"></div><input type="hidden" name="hora">' + pie("Mover"),
      async () => { const hora = val("hora"); if (!hora) return toast("Elige un horario libre."); const [a, b] = hora.split("|"); await API.mueveCita(c.id, a, b, val("prof")); cierraHoja(); await cargaHoy(); await cargaDia(); if (ST.vista === "paciente") await cargaCitasPac(); pinta(); toast("Cita movida a las " + hm(minDe(a)) + "."); });
    pintaHoras();
  }
  function hojaPaciente(desdeCita, editar) {
    const p = editar ? paciente(editar) : {};
    abreHoja('<h2>' + (editar ? "Datos del paciente" : "Paciente nuevo") + '</h2><label>Nombre completo<input name="nombre" required minlength="2" maxlength="120" autocomplete="off" value="' + esc(p.nombre || "") + '"></label><div class="rejilla"><label>Teléfono<input name="telefono" inputmode="tel" maxlength="30" value="' + esc(p.telefono || "") + '"></label><label>Nacimiento<input type="date" name="nacimiento" value="' + esc(p.nacimiento || "") + '"></label></div><label>Correo<input name="correo" type="email" maxlength="160" value="' + esc(p.correo || "") + '"></label>' +
      (editar ? "" : '<p class="mini" style="margin:6px 0 0">¿En qué área se atiende?</p><div class="chips">' + areasNeg().map((a, i) => '<label class="chip"><input type="checkbox" name="area" value="' + a + '"' + (i === 0 ? " checked" : "") + '> ' + esc(AREAS[a][0]) + "</label>").join("") + "</div>") +
      '<p class="mini">Aquí van sólo datos de contacto. Lo clínico va en el expediente de cada área.</p>' + pie(editar ? "Guardar" : "Guardar paciente"),
    async () => {
      const nombre = val("nombre"); if (nombre.length < 2) return toast("Escribe el nombre completo.");
      const datos = { nombre, telefono: val("telefono"), correo: val("correo"), nacimiento: val("nacimiento") || null };
      if (editar) { await API.editaPaciente(editar, datos); cierraHoja(); await cargaPacientes(); pinta(); toast("Datos guardados."); return; }
      const areas = $$('#hform input[name="area"]:checked').map((x) => x.value);
      const nid = await API.crearPaciente(datos, areas); await cargaPacientes();
      if (desdeCita) { hojaNuevaCita({ pac: nid, area: areas[0] }); toast("Paciente guardado. Ahora agenda su cita."); return; }
      cierraHoja(); ST.pac = nid; ST.vista = "paciente"; S.citasPac = []; await Promise.all([EXP.abre(nid), MEN.abre(nid)]); pinta(); toast("Paciente guardado.");
    });
  }
  function hojaConsentimiento(pid) {
    abreHoja('<h2>Registrar consentimiento</h2><p class="sub">Registra que ' + esc(paciente(pid).nombre.split(" ")[0]) + ' firmó el aviso de privacidad y el consentimiento informado. La firma la hace el paciente; aquí sólo queda la fecha y cómo se firmó.</p><label>¿Cómo lo firmó?<select name="medio"><option value="papel">En papel, en el consultorio</option><option value="firma_electronica">Con firma electrónica</option></select></label>' + pie("Registrar"),
      async () => { await API.consentimiento(pid, val("medio")); cierraHoja(); await cargaPacientes(); pinta(); toast("Consentimiento registrado."); });
  }
  function hojaOtraArea(pid) {
    const libres = areasNeg().filter((a) => !areasDe(pid).includes(a));
    abreHoja('<h2>Agregar un área</h2><p class="sub">' + esc(paciente(pid).nombre.split(" ")[0]) + ' también se atenderá en:</p><div class="filas">' + libres.map((a) => '<button type="button" class="fp" data-a="pon-area" data-id="' + esc(pid) + '" data-v="' + a + '"><i class="pt g" style="background:' + AREAS[a][1] + '"></i><span class="fp-t"><b>' + esc(AREAS[a][0]) + "</b><small>" + esc(AREA_DESC[a]) + '</small></span><span class="fp-s">Agregar</span></button>').join("") + "</div>" + pie(""));
  }
  function hojaPersona(id) {
    const p = id ? S.equipo.find((x) => x.id === id) : { nombre: "", especialidad: "", cargo: "profesional", area: areasNeg()[0], color: "#4458A4", activo: true, da_consultas: true, da_clases: false, usuario_id: null };
    const ligados = S.equipo.filter((x) => x.usuario_id && x.id !== id).map((x) => x.usuario_id);
    const mm = (S.miembros || []).filter((m) => !ligados.includes(m.usuario_id));
    abreHoja('<h2>' + (id ? "Editar a " + esc(corto(p.nombre)) : "Persona nueva") + '</h2><label>Nombre como lo ven los pacientes<input name="nombre" required minlength="2" maxlength="80" value="' + esc(p.nombre) + '" placeholder="Por ejemplo: Lic. Ana Ruiz"></label><div class="rejilla"><label>Papel<select name="cargo">' + Object.entries(CARGO).map(([k, t]) => '<option value="' + k + '"' + (p.cargo === k ? " selected" : "") + ">" + t + "</option>").join("") + '</select></label><label>Área<select name="area"><option value="">Sin área</option>' + areasNeg().map((a) => '<option value="' + a + '"' + (p.area === a ? " selected" : "") + ">" + esc(AREAS[a][0]) + "</option>").join("") + "</select></label></div>" +
      '<div class="rejilla"><label>Especialidad (opcional)<input name="especialidad" maxlength="80" value="' + esc(p.especialidad || "") + '"></label><label>Color en la agenda<input type="color" name="color" value="' + esc(p.color || "#4458A4") + '"></label></div>' +
      '<label>Cédula profesional (va en la receta)<input name="cedula" maxlength="20" inputmode="numeric" value="' + esc(p.cedula || "") + '" placeholder="Opcional"></label>' +
      '<label class="casilla"><input type="checkbox" name="da_consultas"' + (p.da_consultas ? " checked" : "") + "> Da consultas</label><label class=\"casilla\"><input type=\"checkbox\" name=\"da_clases\"" + (p.da_clases ? " checked" : "") + "> Da clases</label>" +
      '<label>Su acceso<select name="usuario"><option value="">Sin acceso todavía</option>' + mm.map((m) => '<option value="' + esc(m.usuario_id) + '"' + (m.usuario_id === p.usuario_id ? " selected" : "") + ">" + esc(m.nombre) + (m.rol === "admin" ? " (dueño)" : "") + "</option>").join("") + '</select></label><p class="mini">Si todavía no tiene usuario, invítala por correo desde «Invitar por correo» y luego elígela aquí.</p>' +
      (id ? '<label class="casilla"><input type="checkbox" name="activo"' + (p.activo ? " checked" : "") + "> Activa en el equipo</label>" : "") +
      pie(id ? "Guardar" : "Dar de alta", id && p.usuario_id && esDueno() ? '<button type="button" class="btn" data-a="quita-pin" data-u="' + esc(p.usuario_id) + '">Quitar su PIN</button>' : ""),
    async () => {
      const f = $("#hform").elements, cargo = val("cargo"), area = cargo === "recepcion" ? "" : val("area");
      if (val("nombre").length < 2) return toast("Escribe el nombre.");
      if (cargo === "profesional" && !area) return toast("Un profesional necesita su área.");
      await API.guarda("salud_profesionales", { id: id || undefined, nombre: val("nombre"), especialidad: val("especialidad"), cedula: val("cedula"), cargo, area, color: (val("color") || "#4458A4").toUpperCase(), da_consultas: cargo !== "recepcion" && f.da_consultas.checked, da_clases: f.da_clases.checked, usuario_id: val("usuario") || null, activo: id ? f.activo.checked : true });
      cierraHoja(); await cargaCatalogo(); S.info = await API.info(); pinta(); toast(id ? "Cambios guardados." : "Persona dada de alta.");
    });
  }
  function hojaInvita() {
    abreHoja('<h2>Invitar por correo</h2><p class="sub">Le llega acceso a este consultorio. Luego la eliges en su ficha del equipo para darle su papel y su área.</p><label>Nombre<input name="nombre" maxlength="80" required></label><label>Correo<input name="correo" type="email" maxlength="160" required></label><p class="mini">Cuántas personas caben depende del plan del consultorio.</p>' + pie("Invitar"),
      async () => { const correo = val("correo"); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) return toast("Escribe un correo válido."); const r = await API.invita(correo, val("nombre")); S.miembros = await API.miembros(); cierraHoja(); pinta();
        if (r && r.temporal && r.temporal !== "(demo)") abreHoja('<h2>Listo</h2><p class="sub">Ya tiene acceso. Para su primera entrada usa esta contraseña temporal y pídele que la cambie:</p><p><code style="user-select:all;word-break:break-all">' + esc(r.temporal) + "</code></p>" + pie("")); else toast("Invitación lista."); });
  }
  function hojaServicio(id) {
    const s = id ? S.servicios.find((x) => x.id === id) : { nombre: "", minutos: 40, precio: 0, area: areasNeg()[0], en_linea: false, activo: true };
    abreHoja('<h2>' + (id ? "Editar servicio" : "Servicio nuevo") + '</h2><label>Nombre<input name="nombre" required maxlength="80" value="' + esc(s.nombre) + '" placeholder="Por ejemplo: Primera consulta"></label><div class="rejilla"><label>Área<select name="area"><option value="">General (cualquier área)</option>' + areasNeg().map((a) => '<option value="' + a + '"' + (s.area === a ? " selected" : "") + ">" + esc(AREAS[a][0]) + '</option>').join("") + '</select></label><label>Duración<select name="minutos">' + [15, 20, 30, 40, 45, 50, 60, 75, 90, 120].map((m) => '<option value="' + m + '"' + (s.minutos === m ? " selected" : "") + ">" + m + " min</option>").join("") + '</select></label></div><label>Precio con IVA<input name="precio" inputmode="decimal" value="' + esc(s.precio) + '"></label><label class="casilla"><input type="checkbox" name="en_linea"' + (s.en_linea ? " checked" : "") + "> También en línea</label>" + (id ? '<label class="casilla"><input type="checkbox" name="activo"' + (s.activo ? " checked" : "") + "> Activo</label>" : "") + pie("Guardar"),
      async () => { const f = $("#hform").elements, precio = Number(String(val("precio")).replace(/[$,\s]/g, "")); if (val("nombre").length < 2) return toast("Escribe el nombre del servicio."); if (!(precio >= 0)) return toast("Revisa el precio.");
        await API.guarda("salud_servicios", { id: id || undefined, nombre: val("nombre"), area: val("area"), minutos: Number(val("minutos")), precio, en_linea: f.en_linea.checked, activo: id ? f.activo.checked : true }); cierraHoja(); await cargaCatalogo(); pinta(); toast("Servicio guardado."); });
  }
  function hojaHorario(prof) {
    abreHoja('<h2>Horario de ' + esc(corto(persona(prof).nombre)) + '</h2><div class="chips">' + [1, 2, 3, 4, 5, 6, 0].map((d) => '<label class="chip"><input type="checkbox" name="dia" value="' + d + '"' + (d >= 1 && d <= 5 ? " checked" : "") + "> " + DC[d] + "</label>").join("") + '</div><div class="rejilla"><label>Desde<input type="time" name="desde" value="09:00" step="900"></label><label>Hasta<input type="time" name="hasta" value="18:00" step="900"></label></div>' + pie("Agregar"),
      async () => { const dias = $$('#hform input[name="dia"]:checked').map((x) => Number(x.value)), a = val("desde"), b = val("hasta"); if (!dias.length) return toast("Elige al menos un día."); if (!(a < b)) return toast("La hora de salida va después de la de entrada.");
        for (const d of dias) await API.guarda("salud_horarios", { profesional_id: prof, dia: d, desde: a, hasta: b }); cierraHoja(); await cargaCatalogo(); pinta(); toast("Horario agregado."); });
  }

  /* ---------- PIN y bloqueo ---------- */
  const LLAVE = () => "hf-desbloqueo-" + (S.cuenta ? S.cuenta.id : "");
  let ultimo = Date.now(), bloqueado = false;
  function debeBloquear() { let t = 0; try { t = Number(sessionStorage.getItem(LLAVE()) || 0); } catch (e) { t = 0; } return Date.now() - t > (S.info.bloqueo_minutos || 5) * 6e4; }
  function marcaDesbloqueo() { try { sessionStorage.setItem(LLAVE(), String(Date.now())); } catch (e) { /* privado */ } }
  function vigila() {
    ["pointerdown", "keydown", "wheel", "touchstart"].forEach((t) => addEventListener(t, () => { if (!bloqueado) { ultimo = Date.now(); marcaDesbloqueo(); } }, { passive: true }));
    setInterval(() => { if (!bloqueado && S.info && S.info.con_pin && Date.now() - ultimo > (S.info.bloqueo_minutos || 5) * 6e4) bloquea(); }, 15000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden && !bloqueado && S.info && S.info.con_pin && debeBloquear()) bloquea(); });
  }
  const PIN = { buf: "", modo: "abrir", primero: "", actual: "", acc: null, listo: null };
  /* ---------- turno: el checador de Personal desde la pantalla de bloqueo (SQL 98) ---------- */
  const MOV = { entrada: "Entrada", comida_salida: "Salida a comer", comida_regreso: "Regreso de comer", salida: "Salida" };
  const horasTxt = (m) => { m = Math.max(0, Math.round(m || 0)); const h = Math.floor(m / 60), r = m % 60; return h ? h + " h" + (r ? " " + r + " min" : "") : r + " min"; };
  async function cargaTurno() { try { S.turno = await API.turno(); } catch (e) { S.turno = null; } }
  function accInicial(t) {
    if (!t) return "abrir"; const ops = t.opciones || [];
    if (ops.length === 1 && ops[0] === "comida_regreso") return "comida_regreso";
    return !t.dentro && !t.minutos_hoy ? "entrada" : "abrir";
  }
  // Para el aviso de Hoy: si todavía no checa.
  function estadoTurno(t) { return t ? { falta: accInicial(t) === "entrada" && !t.minutos_hoy, comida: accInicial(t) === "comida_regreso" } : null; }
  function horarioHoy() { const me = yoPersona(); if (!me) return null; return (S.horarios || []).find((h) => h.profesional_id === me.id && Number(h.dia) === dow(hoy())) || null; }
  function franja() {
    const t = S.turno; if (!t) return "";
    const a = PIN.acc, u = t.ultima, ent = t.entrada_hoy || (u && u.instante), H = horarioHoy();
    const de = (x) => String(x || "").slice(0, 5), tarde = H && a === "entrada" ? ahoraMin() - (+de(H.desde).slice(0, 2) * 60 + +de(H.desde).slice(3)) : 0;
    let cls = "", tit = "", sub = "";
    if (a === "entrada") { tit = "Checa tu entrada"; sub = H ? "Tu horario de hoy es de " + de(H.desde) + " a " + de(H.hasta) + (tarde > 10 ? " · vas " + horasTxt(tarde) + " tarde" : "") : "Registra la hora a la que llegas."; }
    else if (a === "comida_regreso") { tit = "Regresa de comer"; sub = "Saliste a las " + hm(minDe(u.instante)); }
    else if (a === "comida_salida") { tit = "Sales a comer"; sub = "Entraste a las " + hm(minDe(ent)); }
    else if (a === "salida") { tit = "Checa tu salida"; sub = "Entraste a las " + hm(minDe(ent)) + " · llevas " + horasTxt(t.minutos_hoy); }
    else if (t.dentro) { cls = "si"; tit = "Ya estás en turno"; sub = "Desde las " + hm(minDe(ent)) + " · llevas " + horasTxt(t.minutos_hoy); }
    else if (t.minutos_hoy) { cls = "no"; tit = "Terminaste tu jornada"; sub = "Hoy trabajaste " + horasTxt(t.minutos_hoy); }
    else return "";
    return '<div class="franja-t ' + cls + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">' + (cls === "si" ? '<path d="M5 12.5l4.5 4.5L19 7"/>' : '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>') + '</svg><div><b>' + esc(tit) + "</b>" + (sub ? "<span>" + esc(sub) + "</span>" : "") + "</div></div>";
  }
  function equipoHoy() {
    if (!esDueno() || !S.turnos || !S.turnos.length) return "";
    const L = S.turnos.map((t) => ({ t, p: S.equipo.find((x) => x.id === t.profesional_id) || {} })).filter((x) => x.p.nombre);
    const O = (t) => accInicial(t) === "entrada" ? 0 : accInicial(t) === "comida_regreso" ? 1 : t.dentro ? 2 : 3;
    L.sort((a, b) => O(a.t) - O(b.t));
    const dentro = L.filter((x) => x.t.dentro).length, falta = L.filter((x) => O(x.t) === 0).length;
    const cabEq = '<div class="eq-cab"><b>Equipo de hoy</b><small>' + dentro + " en turno" + (falta ? ' · <b class="mal">' + (falta === 1 ? "falta 1" : "faltan " + falta) + "</b>" : "") + "</small></div>";
    // Con más de 8 personas la lista ya no cabe: sólo el resumen y quién falta (pedido de Carlos, 26 dic).
    if (L.length > 8) { const F = L.filter((x) => O(x.t) === 0).map((x) => corto(x.p.nombre)); return '<section class="eq-hoy">' + cabEq + '<div class="eq-res"><div><b>' + dentro + '</b><small>en turno</small></div><div><b class="' + (falta ? "mal" : "") + '">' + falta + '</b><small>sin checar</small></div><div><b>' + L.length + '</b><small>en el equipo</small></div></div>' + (F.length ? '<p class="mini">Sin checar: ' + esc(F.slice(0, 6).join(", ") + (F.length > 6 ? " y " + (F.length - 6) + " más" : "")) + "</p>" : "") + '<p class="mini">Cada quien checa con su propio PIN, desde su sesión.</p></section>'; }
    return '<section class="eq-hoy">' + cabEq +
      L.map(({ t, p }) => { const k = O(t), d = k === 0 ? "Sin checar hoy" : k === 1 ? "Salió a comer a las " + hm(minDe(t.ultima.instante)) : k === 2 ? "En turno desde las " + hm(minDe(t.entrada_hoy || t.ultima.instante)) : "Terminó · " + horasTxt(t.minutos_hoy);
        return '<div class="eq-u' + (k === 0 ? " falta" : "") + '"><span class="av chico">' + esc(ini(p.nombre)) + '</span><span class="crece"><b>' + esc(p.nombre) + '</b><small class="' + (k === 2 ? "si" : "") + '">' + esc(d) + "</small></span></div>"; }).join("") +
      '<p class="mini">Cada quien checa con su propio PIN, desde su sesión.</p></section>';
  }
  async function checaTurno(accion) {
    if (PIN.buf.length < 4) return pintaCandado("Escribe tu PIN para checar.");
    if (accion === "salida" && !confirm("¿Terminar tu jornada? Llevas " + horasTxt(S.turno && S.turno.minutos_hoy) + " hoy.")) return;
    const pin = PIN.buf; PIN.buf = "";
    try {
      const r = await API.checar(pin, accion);
      if (!r.ok) { if (r.codigo === "sin_pin") { S.info.con_pin = false; return creaPin(true); } return pintaCandado(r.error || "No se registró."); }
      S.turno = r.turno; S.turnos = null; if (esDueno()) API.turnosHoy().then((x) => { S.turnos = x; if (PIN.listo) pintaCandado(); }).catch(() => {});
      PIN.listo = { accion: r.accion, instante: r.instante, entrar: ["entrada", "comida_regreso"].includes(r.accion) };
      pintaCandado();
    } catch (e) { pintaCandado(errorBonito(e)); }
  }
  function abre() { $("#bloqueo").hidden = true; bloqueado = false; ultimo = Date.now(); marcaDesbloqueo(); PIN.listo = null; PIN.acc = null; if (ST.vista === "hoy" || ST.vista === "ajustes") pinta(); }
  function bloquea() {
    if (!S.info.con_pin) return creaPin(true);
    bloqueado = true; cierraHoja(); PIN.buf = ""; PIN.modo = "abrir"; PIN.listo = null; PIN.acc = accInicial(S.turno); pintaCandado();
    Promise.all([cargaTurno(), esDueno() ? API.turnosHoy().then((x) => (S.turnos = x)).catch(() => null) : null]).then(() => { if (bloqueado && PIN.modo === "abrir" && !PIN.listo) { if (!PIN.buf) PIN.acc = accInicial(S.turno); pintaCandado(); } });
  }
  function creaPin(obligado) { bloqueado = true; PIN.buf = ""; PIN.primero = ""; PIN.actual = ""; PIN.modo = S.info.con_pin ? "actual" : "nuevo"; PIN.obligado = !!obligado; pintaCandado(); }
  function pintaCandado(err) {
    if (PIN.modo === "abrir") return pintaAbrir(err);
    const b = $("#bloqueo"); b.hidden = false;
    const tit = { abrir: "Escribe tu PIN", actual: "Escribe tu PIN actual", nuevo: S.info.con_pin ? "Escribe tu PIN nuevo" : "Crea tu PIN", repite: "Escríbelo otra vez" }[PIN.modo];
    const sub = PIN.modo === "nuevo" && !S.info.con_pin ? "De 4 a 8 números. Con él desbloqueas la pantalla; nadie más lo ve." : PIN.modo === "abrir" ? "La pantalla se bloqueó para cuidar los datos de tus pacientes." : "";
    const ahora = new Date();
    b.innerHTML = '<div class="bloqueo-caja"><div class="marca"><div class="logo"><img src="../marca/n-64.png" alt="Nuvoor"></div><div><span class="palabra" role="img" aria-label="Nuvoor"></span><b>Health &amp; Fitness</b><small>' + esc(S.cuenta.nombre) + '</small></div></div>' +
      '<time class="reloj">' + esc(new Intl.DateTimeFormat("es-MX", { timeZone: TZ, hour: "numeric", minute: "2-digit" }).format(ahora)) + '</time><p class="sub">' + esc(fechaLarga(hoy())) + '</p><span class="av g">' + esc(ini(nombreYo())) + '</span><b>' + esc(nombreYo()) + '</b><h2>' + esc(tit) + "</h2>" + (sub ? '<p class="mini" style="max-width:300px;text-align:center">' + esc(sub) + "</p>" : "") +
      '<div class="puntos" aria-label="' + PIN.buf.length + ' números escritos">' + Array.from({ length: Math.max(4, PIN.buf.length) }, (_, i) => '<i class="' + (i < PIN.buf.length ? "si" : "") + '"></i>').join("") + "</div>" +
      '<p class="candado-err" role="alert">' + esc(err || "") + '</p><div class="teclado">' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => '<button type="button" data-pin="' + n + '">' + n + "</button>").join("") + '<button type="button" data-pin="borra" aria-label="Borrar">⌫</button><button type="button" data-pin="0">0</button><button type="button" data-pin="listo" class="pri" aria-label="Entrar">✓</button></div>' +
      '<div class="fila" style="justify-content:center">' + (PIN.modo === "abrir" || PIN.obligado ? '<button type="button" class="btn chico" data-a="salir">Salir de la cuenta</button>' : '<button type="button" class="btn chico" data-pin="cancela">Cancelar</button>') + "</div></div>";
  }
  function pintaAbrir(err) {
    const b = $("#bloqueo"); b.hidden = false;
    const reloj = new Intl.DateTimeFormat("es-MX", { timeZone: TZ, hour: "numeric", minute: "2-digit" }).format(new Date());
    const cab = '<header class="bq-cab"><div class="marca"><div class="logo"><img src="../marca/n-64.png" alt="Nuvoor"></div><div><span class="palabra" role="img" aria-label="Nuvoor"></span><b>Health &amp; Fitness</b></div></div><small class="corta">' + esc(S.cuenta.nombre) + "</small></header>";
    const quien = '<div class="bq-quien"><span class="av">' + esc(ini(nombreYo())) + '</span><div class="crece"><b>' + esc(nombreYo()) + "</b><small>" + esc(esDueno() ? "Dueño" : soyProfesional() ? (AREAS[yoPersona().area] || [""])[0] : yoPersona() ? CARGO[yoPersona().cargo] : "Equipo") + '</small></div><button type="button" class="btn chico" data-a="salir">No soy yo</button></div>';
    let h;
    if (PIN.listo) {
      const L = PIN.listo, n = corto(nombreYo());
      const t = { entrada: "Buen turno, ", comida_salida: "Provecho, ", comida_regreso: "Listo, ", salida: "Hasta mañana, " }[L.accion] + n;
      const d = L.accion === "salida" ? "Hoy trabajaste " + horasTxt(S.turno && S.turno.minutos_hoy) : L.accion === "entrada" && horarioHoy() ? "Tu horario termina a las " + String(horarioHoy().hasta).slice(0, 5) : "";
      h = quien + '<div class="bq-fin"><svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="22" fill="var(--verde)" opacity=".14"/><path d="M14 25l7 7 13-15" fill="none" stroke="var(--verde)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg><h2>' + esc(t) + "</h2><b>" + esc(MOV[L.accion] + " a las " + hm(minDe(L.instante))) + "</b>" + (d ? '<span class="mini">' + esc(d) + "</span>" : "") + "</div>" +
        (L.entrar ? '<button type="button" class="btn pri grande todo" data-pin="entrar-ya">Entrar a Nuvoor</button>' : '<button type="button" class="btn grande todo" data-pin="otra-vez">Listo</button>');
    } else {
      const a = PIN.acc || "abrir", chk = a !== "abrir", t = S.turno;
      h = quien + franja() + '<p class="bq-p">Escribe tu PIN para ' + (chk ? "checar" : "entrar") + '</p><div class="puntos" aria-label="' + PIN.buf.length + ' números escritos">' + Array.from({ length: Math.max(4, PIN.buf.length) }, (_, i) => '<i class="' + (i < PIN.buf.length ? "si" : "") + '"></i>').join("") + "</div>" +
        '<p class="candado-err" role="alert">' + esc(err || "") + '</p><div class="teclado">' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => '<button type="button" data-pin="' + n + '">' + n + "</button>").join("") + '<button type="button" data-pin="limpia" class="txt">Borrar</button><button type="button" data-pin="0">0</button><button type="button" data-pin="borra" class="txt" aria-label="Borrar el último">Atrás</button></div>' +
        '<button type="button" class="btn pri grande todo" data-pin="listo">' + ({ entrada: "Checar entrada", comida_regreso: "Checar regreso", comida_salida: "Checar salida a comer", salida: "Checar salida", abrir: "Entrar" }[a]) + "</button>" +
        '<div class="bq-x">' + (chk ? '<button type="button" class="btn todo" data-pin="acc:abrir">' + (a === "entrada" || a === "comida_regreso" ? "Entrar sin checar" : "Cancelar") + "</button>"
          : t && t.dentro ? '<button type="button" class="btn" data-pin="acc:comida_salida">Salir a comer</button><button type="button" class="btn" data-pin="acc:salida">Checar salida</button>'
          : t && t.minutos_hoy ? '<button type="button" class="btn todo" data-pin="acc:entrada">Volver a entrar</button>' : "") + "</div>";
    }
    b.innerHTML = '<div class="bq' + (equipoHoy() ? " con-eq" : "") + '">' + cab + '<div class="bq-g"><section class="bq-izq"><div class="bq-h"><time>' + esc(reloj) + '</time><span>' + esc(fechaLarga(hoy())) + "</span></div>" + equipoHoy() + '</section><section class="bq-t">' + h + "</section></div></div>";
  }
  async function teclaPin(k) {
    if (k === "cancela") { if (S.info.con_pin) { $("#bloqueo").hidden = true; bloqueado = false; } return; }
    if (k.startsWith("acc:")) { PIN.acc = k.slice(4); return pintaCandado(); }
    if (k === "entrar-ya") return abre();
    if (k === "otra-vez") { PIN.listo = null; PIN.acc = accInicial(S.turno); return pintaCandado(); }
    if (k === "limpia") { PIN.buf = ""; return pintaCandado(); }
    if (k === "borra") { PIN.buf = PIN.buf.slice(0, -1); return pintaCandado(); }
    if (PIN.listo) return;
    if (k !== "listo") { if (PIN.buf.length < 8) PIN.buf += k; pintaCandado(); if (PIN.modo !== "abrir" || PIN.buf.length < 4) return; if (PIN.buf.length < 4) return; return; }
    if (PIN.buf.length < 4) return pintaCandado("El PIN lleva de 4 a 8 números.");
    try {
      if (PIN.modo === "abrir" && PIN.acc && PIN.acc !== "abrir") return checaTurno(PIN.acc);
      if (PIN.modo === "abrir") {
        const r = await API.pinVerifica(PIN.buf); PIN.buf = "";
        if (r.ok) return abre();
        if (r.sin_pin) { S.info.con_pin = false; return creaPin(true); }
        return pintaCandado(r.error || "PIN incorrecto.");
      }
      if (PIN.modo === "actual") { PIN.actual = PIN.buf; PIN.buf = ""; PIN.modo = "nuevo"; return pintaCandado(); }
      if (PIN.modo === "nuevo") { PIN.primero = PIN.buf; PIN.buf = ""; PIN.modo = "repite"; return pintaCandado(); }
      if (PIN.modo === "repite") {
        if (PIN.buf !== PIN.primero) { PIN.buf = ""; PIN.primero = ""; PIN.modo = "nuevo"; return pintaCandado("No coinciden. Escríbelo de nuevo."); }
        const r = await API.pinCambia(PIN.actual, PIN.buf); PIN.buf = "";
        if (!r.ok) { PIN.modo = S.info.con_pin ? "actual" : "nuevo"; PIN.primero = ""; PIN.actual = ""; return pintaCandado(r.error); }
        S.info.con_pin = true; $("#bloqueo").hidden = true; bloqueado = false; ultimo = Date.now(); marcaDesbloqueo(); pinta(); toast("Tu PIN quedó guardado.");
      }
    } catch (e) { PIN.buf = ""; pintaCandado(errorBonito(e)); }
  }
  setInterval(() => { const r = $("#bloqueo .reloj"); if (r && !$("#bloqueo").hidden) r.textContent = new Intl.DateTimeFormat("es-MX", { timeZone: TZ, hour: "numeric", minute: "2-digit" }).format(new Date()); }, 20000);

  async function cargaCitasPac() { const d = hoy(); const L = await API.citas(suma(d, -365), suma(d, 366)); S.citasPac = L.filter((c) => c.paciente_id === ST.pac); }
  const EXP = window.HFExpediente({ $, $$, esc, API, S, AREAS, toast, errorBonito, abreHoja, cierraHoja, pie, val, diaDe, fechaC, hm, minDe, hoy, pinta, paciente, areasDe, cargaHoy, cargaCitasPac });
  const CTX_M = { $, esc, API, S, toast, errorBonito, abreHoja, cierraHoja, pie, val, fechaC, diaDe, pinta, paciente, estado: () => EXP.estado };
  const MEN = window.HFMenus(CTX_M);
  EXP.conMenus(MEN);
  const CAJA = window.HFCaja({ $, $$, esc, API, S, ST, toast, errorBonito, abreHoja, cierraHoja, pie, val, fechaC, diaDe, hm, minDe, hoy, suma, dow, DIAS, paciente, persona, servicio, pinta, esDueno });
  if (/[?&]demo=1/.test(location.search)) window.__hfCaja = CAJA;
  if (/[?&]demo=1/.test(location.search)) window.__hfMenus = MEN; // sólo para las pruebas con datos de ejemplo

  /* ---------- clics ---------- */
  document.addEventListener("click", async (ev) => {
    const t = ev.target.closest("[data-pin]"); if (t) { ev.preventDefault(); return teclaPin(t.dataset.pin); }
    const b = ev.target.closest("[data-ir],[data-a]"); if (!b) return;
    const a = b.dataset.a, id = b.dataset.id;
    if (a === "dia-otro" || a === "busca") return;
    if (b.tagName === "INPUT" && b.type !== "checkbox") return;
    try {
      if (a && a.startsWith("x-") && (await EXP.clic(a, b, id))) return;
      if (a && (a.startsWith("m-") || a.startsWith("p-")) && (await MEN.clic(a, b, id))) return;
      if (a && a.startsWith("k-") && (await CAJA.clic(a, b, id))) return;
      if (b.dataset.ir) { cierraHoja(); EXP.olvida(); MEN.olvida(); ST.vista = b.dataset.ir; if (ST.vista === "agenda") await cargaDia(); if (ST.vista === "cobros" || ST.vista === "clases") { $("#main").innerHTML = '<p class="vacio" style="margin:40px auto">Abriendo…</p>'; await CAJA.carga(ST.vista); } pinta(); window.scrollTo(0, 0); return; }
      if (a === "cierra") return cierraHoja();
      if (a === "pu-modo") { PU.modo = b.dataset.v; return pintaPrimerUso(); }
      if (a === "pu-area") { const v = b.dataset.v; PU.areas = PU.areas.includes(v) ? PU.areas.filter((x) => x !== v) : PU.areas.concat(v); return pintaPrimerUso(); }
      if (a === "pu-listo") return await guardaPrimerUso();
      if (a === "nueva-cita") return hojaNuevaCita({ pac: b.dataset.pac });
      if (a === "nuevo-paciente") return hojaPaciente(b.dataset.desde === "cita");
      if (a === "edita-pac") return hojaPaciente(false, id);
      if (a === "ver-cita") { const c = S.citasHoy.concat(S.citasDia, S.citasPac).find((x) => x.id === id); if (c) hojaCita(c); return; }
      if (a === "estado") { await API.estadoCita(id, b.dataset.v); cierraHoja(); await cargaHoy(); await cargaDia(); if (ST.vista === "paciente") await cargaCitasPac(); pinta(); toast("Cita: " + ESTADO[b.dataset.v][0].toLowerCase() + "."); return; }
      if (a === "mover") { const c = S.citasHoy.concat(S.citasDia, S.citasPac).find((x) => x.id === id); if (c) hojaMover(c); return; }
      if (a === "hora") { $$("#horas .chip").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); $("#hform").elements.hora.value = b.dataset.v; return; }
      if (a === "dia") { ST.dia = b.dataset.d; await cargaDia(); pinta(); return; }
      if (a === "filtro") { ST.filtro = b.dataset.f; pinta(); return; }
      if (a === "area-f") { ST.areaF = b.dataset.v; pinta(); return; }
      if (a === "abre-pac") { cierraHoja(); ST.pac = id; ST.vista = "paciente"; S.citasPac = []; pinta(); await Promise.all([cargaCitasPac(), EXP.abre(id), MEN.abre(id)]); pinta(); window.scrollTo(0, 0); if (b.dataset.consulta) EXP.inicia(id, b.dataset.consulta, b.dataset.cita); return; }
      if (a === "consentimiento") return hojaConsentimiento(id);
      if (a === "otra-area") return hojaOtraArea(id);
      if (a === "pon-area") { await API.agregaArea(id, b.dataset.v); cierraHoja(); await cargaPacientes(); pinta(); toast("Área agregada."); return; }
      if (a === "archiva-pac") { if (!confirm("¿Archivar a " + paciente(id).nombre + "? Su expediente y sus citas se conservan.")) return; await API.editaPaciente(id, { archivado_en: new Date().toISOString() }); await cargaPacientes(); ST.vista = "pacientes"; pinta(); toast("Paciente archivado."); return; }
      if (a === "tab-aj") { ST.tabAj = b.dataset.v; if (ST.tabAj === "equipo" && esDueno() && !S.miembros) S.miembros = await API.miembros(); if (ST.tabAj === "equipo" && esDueno() && !S.turnos) S.turnos = await API.turnosHoy().catch(() => null); if (ST.tabAj === "planes" || ST.tabAj === "crm") await CAJA.carga(ST.tabAj); pinta(); return; }
      if (a === "aj-modo") { S.info.modo = b.dataset.v; await API.configura(S.info); pinta(); toast("Guardado."); return; }
      if (a === "aj-area") { const v = b.dataset.v, L = areasNeg().includes(v) ? areasNeg().filter((x) => x !== v) : areasNeg().concat(v); if (!L.length) return toast("Deja al menos un área."); S.info.areas = L; await API.configura(S.info); pinta(); return; }
      if (a === "aj-bloqueo") { S.info.bloqueo_minutos = Number(b.dataset.v); await API.configura(S.info); pinta(); toast("La pantalla se bloquea a los " + b.dataset.v + " min."); return; }
      if (a === "persona") { if (esDueno() && !S.miembros) S.miembros = await API.miembros(); return hojaPersona(id); }
      if (a === "invita") return hojaInvita();
      if (a === "quita-pin") { if (!confirm("¿Quitar su PIN? Pondrá uno nuevo la próxima vez que entre.")) return; await API.pinQuita(b.dataset.u); S.miembros = await API.miembros(); cierraHoja(); pinta(); toast("PIN quitado."); return; }
      if (a === "servicio") return hojaServicio(id);
      if (a === "horario") return hojaHorario(b.dataset.prof);
      if (a === "borra-horario") { await API.borraHorario(id); await cargaCatalogo(); pinta(); return; }
      if (a === "cambia-pin") return creaPin(false);
      if (a === "bloquear") return bloquea();
      if (a === "checar-turno") return bloquea();
      if (a === "salir") return API.salir();
    } catch (e) { toast(errorBonito(e)); }
  });
  document.addEventListener("change", (ev) => {
    const t = ev.target; if (t.dataset.a === "dia-otro" && t.value) { ST.dia = t.value; cargaDia().then(pinta).catch((e) => toast(errorBonito(e))); return; }
    const f = $("#hform"); if (!f || !f.contains(t)) return;
    if (t.name === "area" && f.elements.serv && t.tagName === "SELECT") llenaServicios();
    else if (["serv", "prof", "dia"].includes(t.name)) pintaHoras();
  });
  document.addEventListener("input", (ev) => { const t = ev.target; if (t.dataset.a === "busca") { ST.busca = t.value; const pos = t.selectionStart; pinta(); const n = $('[data-a="busca"]'); n.focus(); n.setSelectionRange(pos, pos); } });
  document.addEventListener("submit", async (ev) => { if (ev.target.id !== "hform") return; ev.preventDefault(); if (!hojaSubmit) return; const btn = ev.target.querySelector(".hoja-pie .pri"); if (btn) btn.disabled = true; try { await hojaSubmit(); } catch (e) { toast(errorBonito(e)); } finally { if (btn && btn.isConnected) btn.disabled = false; } });
  document.addEventListener("keydown", (ev) => {
    if (!$("#bloqueo").hidden) { if (/^[0-9]$/.test(ev.key)) { ev.preventDefault(); teclaPin(ev.key); } else if (ev.key === "Backspace") { ev.preventDefault(); teclaPin("borra"); } else if (ev.key === "Enter") { ev.preventDefault(); teclaPin("listo"); } return; }
    if (ev.key === "Escape" && !$("#velo").hidden) cierraHoja();
  });
  $("#velo").addEventListener("click", (ev) => { if (ev.target.id === "velo") cierraHoja(); });
  window.__hf = { S, ST, bloquea };
  arranca();
})();
