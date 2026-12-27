/* Factura en línea · la página que abre el código del ticket. No hay sesión ni se guarda nada en el teléfono:
   lo que se escribe vive en la memoria mientras la página está abierta. Todo lo decide el servidor (función factura-en-linea). */
(() => {
"use strict";
const $ = (s, d) => (d || document).querySelector(s), $$ = (s, d) => [...(d || document).querySelectorAll(s)];
const esc = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const mx = (n) => "$" + (Number(n) || 0).toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const hoyMx = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const dia = (f) => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(f || ""); return m ? Number(m[3]) + " de " + MESES[m[2] - 1] + (m[1] === hoyMx().slice(0, 4) ? "" : " de " + m[1]) : ""; };
const h12 = (h) => { const m = /^(\d\d?):(\d\d)/.exec(h || ""); return m ? ((m[1] % 12) || 12) + ":" + m[2] + (m[1] < 12 ? " am" : " pm") : ""; };
const IC = { reloj: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2", alerta: "M12 4l9 16H3zM12 10v4M12 17h.01", tienda: "M4 9l1.500-5h13L20 9M4 9v11h16V9M4 9h16M9 20v-6h6v6", tel: "M5 3h4l2 5-2.500 1.500a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z", factura: "M6 3h9l4 4v14H6zM14 3v5h5M9 13h6M9 17h6", baja: "M12 4v11M7 11l5 5 5-5M5 20h14", ok: "M5 12.500l4.500 4.500L19 7.500", red: "M3 3l18 18M5.500 13a10 10 0 0 1 4-2.300M9 16.500a5 5 0 0 1 6 0M12 20h.010" };
const ic = (k) => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${IC[k]}"/></svg>`;
const PALOMA = '<svg class="chk" viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="25"/><path d="M17 29l8 8 15-17"/></svg>';
/* régimen: a quién le toca (m = empresa, f = persona). Con 605 y 616 sólo se puede «sin efectos fiscales». */
const REG = [["601", "General de Ley Personas Morales", "m"], ["603", "Personas Morales con Fines no Lucrativos", "m"], ["605", "Sueldos y Salarios", "f"], ["606", "Arrendamiento", "f"], ["607", "Enajenación o Adquisición de Bienes", "f"], ["608", "Demás ingresos", "f"], ["610", "Residentes en el Extranjero", "mf"], ["611", "Dividendos", "f"], ["612", "Actividades Empresariales y Profesionales", "f"], ["614", "Ingresos por Intereses", "f"], ["615", "Obtención de premios", "f"], ["616", "Sin obligaciones fiscales", "f"], ["620", "Sociedades Cooperativas de Producción", "m"], ["621", "Incorporación Fiscal", "f"], ["622", "Agrícolas, Ganaderas, Silvícolas y Pesqueras", "mf"], ["623", "Opcional para Grupos de Sociedades", "m"], ["624", "Coordinados", "m"], ["625", "Plataformas Tecnológicas", "f"], ["626", "Régimen Simplificado de Confianza", "mf"]];
const USOS = { G03: "Gastos en general", S01: "Sin efectos fiscales" }, usosDe = (r) => ["605", "616"].includes(r) ? ["S01"] : ["G03", "S01"];
const LETRAS = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ", limpia = (c) => String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12), bonito = (c) => (c.match(/.{1,4}/g) || []).join("-");
const control = (o) => { let s = 0; for (const l of o) { s = (s << 1) ^ LETRAS.indexOf(l); if (s & 32) s ^= 37; } s <<= 1; if (s & 32) s ^= 37; return LETRAS[s]; };
const bienEscrito = (c) => c.length === 12 && [...c].every((x) => LETRAS.includes(x)) && control(c.slice(0, 11)) === c[11];
const URL_F = String((window.CONFIG || {}).SUPABASE_URL || "").replace(/\/+$/, "") + "/functions/v1/factura-en-linea";

/* estado de esta visita: t = lo último que dijo el servidor */
const V = { codigo: "", t: null, D: { rfc: "", razon: "", cp: "", regimen: "", uso: "G03", correo: "" }, err: {}, modo: "", rfc: "", ocupado: false, vueltas: 0 };
let relojA = 0, relojC = 0;
class SinRed extends Error {}
async function pide(accion, d, crudo) {
  const c = new AbortController(), r = setTimeout(() => c.abort(), accion === "generar" || accion === "consulta" ? 100000 : 30000);
  try {
    const h = { "Content-Type": "application/json" }; if (window.CONFIG && CONFIG.SUPABASE_ANON_KEY) h.apikey = CONFIG.SUPABASE_ANON_KEY;
    let q; try { q = await fetch(URL_F, { method: "POST", headers: h, body: JSON.stringify({ accion, codigo: V.codigo, ...d }), signal: c.signal }); } catch (e) { throw new SinRed(); }
    if (q.ok && crudo) return q.blob();
    const j = await q.json().catch(() => ({})); if (q.status >= 500 || q.status === 404) throw new SinRed(); if (!q.ok) throw new Error(j.error || "No se pudo completar"); return j;
  } finally { clearTimeout(r); }
}
function avisa(t) { const e = $("#aviso"); e.textContent = t; e.hidden = false; clearTimeout(relojA); relojA = setTimeout(() => { e.hidden = true; }, 4200); }

/* ---- armado ---- */
const PASOS = ["Ticket", "Datos", "Revisar", "Lista"];
const neg = () => (V.t && V.t.negocio) || null, telN = () => String((neg() || {}).telefono || "").replace(/\D/g, "");
const cab = () => { const n = neg(); return `<header class="cab"><span class="sello">${n ? esc((n.nombre || "R").trim().charAt(0).toUpperCase()) : '<img src="../marca/n-192.png" alt="">'}</span><div><b>${n ? esc(n.nombre) : "Factura tu consumo"}</b><small>${n ? "Factura tu consumo" : "Con el código de tu ticket"}</small></div></header>` + (V.t && V.t.prueba ? '<p class="prueba"><b>Modo prueba.</b> Esta factura no tiene validez fiscal.</p>' : ""); };
const btn = (a, t, c, i) => `<button type="button" class="btn ${c || ""}" data-a="${a}">${i ? ic(i) : ""}<span>${t}</span></button>`;
const llama = () => telN().length >= 10 ? `<a class="btn todo" href="tel:${telN()}">${ic("tel")}<span>Llamar al ${esc(neg().telefono)}</span></a>` : "";
const alto = (i, c, t, s) => `<div class="alto"><span class="mini ${c}">${ic(i)}</span><h1>${t}</h1><p>${s}</p></div>`;
function pon(n, cuerpo, pie) {
  clearTimeout(relojC);
  $("#pag").innerHTML = cab() + (n == null ? "" : `<ol class="pasos" aria-label="Paso ${n + 1} de 4">${PASOS.map((p, i) => `<li class="${i < n ? "ya" : i === n ? "va" : ""}"${i === n ? ' aria-current="step"' : ""}><i></i>${p}</li>`).join("")}</ol>`) + `<div class="cue">${cuerpo}</div>` + (pie ? `<div class="pie">${pie}</div>` : "");
  scrollTo(0, 0); $("#pag").focus({ preventScroll: true });
}
const campo = (id, t, ex, v) => { const e = V.err[id] || ""; return `<label class="campo${e ? " con-mal" : ""}">${t}<input data-x="${id}" value="${esc(v == null ? V.D[id] : v)}" ${ex}${e ? ' aria-invalid="true"' : ""}><em role="alert">${esc(e)}</em></label>`; };
const opReg = () => { const l = V.D.rfc.length, t = l === 12 ? "m" : l === 13 ? "f" : ""; return '<option value="">Elige tu régimen</option>' + REG.filter((r) => !t || r[2].includes(t)).map(([k, n]) => `<option value="${k}"${k === V.D.regimen ? " selected" : ""}>${k} ${n}</option>`).join(""); };
const opUso = () => usosDe(V.D.regimen).map((k) => `<option value="${k}"${k === V.D.uso ? " selected" : ""}>${k} ${USOS[k]}</option>`).join("");

/* ---- pantallas ---- */
const P = {
  cargando: (t) => pon(null, `<h1>${t || "Buscando tu ticket"}</h1><div class="va-barra" role="progressbar" aria-label="Trabajando"><i></i></div>`),
  codigo: () => pon(null, `<h1>Escribe los datos de tu ticket</h1><p class="t2">El código está abajo de «¿Necesitas factura?».</p>${campo("codigo", "Código del ticket", 'maxlength="14" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" placeholder="XXXX-XXXX-XXXX"', V.cod || "")}${campo("total", "Total que pagaste", 'inputmode="decimal" autocomplete="off" placeholder="0.00"', V.tot || "")}`, btn("busca", "Buscar mi ticket", "pri todo")),
  espera: (m) => pon(null, alto("reloj", "a", "Demasiados intentos", `Espera ${m === 1 ? "1 minuto" : m + " minutos"} y vuelve a intentar, o pide tu factura en el restaurante.`), btn("codigo", "Escribir otro código", "todo")),
  noexiste: () => pon(null, alto("factura", "a", "No encontramos este ticket", "Si acabas de pagar, espera unos minutos y vuelve a intentar: puede que la caja todavía no lo mande. Si sigue igual, pídela en el restaurante con tu ticket."), btn("otra", "Buscar otra vez", "pri todo") + btn("codigo", "Escribir el código", "todo")),
  sinred: () => pon(null, alto("red", "a", "No hay conexión", "Revisa tu internet y vuelve a intentar. Tu ticket sigue igual."), btn("otra", "Volver a intentar", "pri todo")),
  ticket: () => { const k = V.t.ticket, l = k.lineas || []; pon(0, `<h1>¿Este es tu consumo?</h1><div class="tk"><div class="tk-a"><div><small>${dia(V.t.fecha)}${h12(k.hora) ? ", " + h12(k.hora) : ""}</small><b>${esc(k.folio)}</b></div><div class="der"><small>Se factura</small><b class="gran">${mx(k.consumo)}</b></div></div>
    <details><summary>Ver mi consumo</summary>${l.map((x) => `<div class="r"><span>${x.kg ? x.c.toLocaleString("es-MX", { maximumFractionDigits: 3 }) + " kg" : x.c + "×"} ${esc(x.n)}</span><span>${mx(x.i)}</span></div>`).join("")}</details>
    <div class="r"><span>Sin IVA</span><span>${mx(k.consumo - k.iva)}</span></div><div class="r"><span>IVA</span><span>${mx(k.iva)}</span></div>${k.propina ? `<div class="r t3"><span>Propina, no se factura</span><span>${mx(k.propina)}</span></div>` : ""}</div>
    <p class="lim">${ic("reloj")}<span>Puedes hacer tu factura aquí hasta el <b>${dia(V.t.limite)}</b>.</span></p>`, btn("datos", "Sí, facturar " + mx(k.consumo), "pri todo")); },
  datos: () => pon(1, `<h1>${V.modo ? "Tus datos para el restaurante" : "¿A nombre de quién?"}</h1><p class="t2">Cópialos de tu constancia de situación fiscal. No hace falta subirla.</p>
    ${campo("rfc", "RFC", 'maxlength="13" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" placeholder="12 o 13 letras y números"')}
    ${campo("razon", "Nombre o razón social", 'maxlength="250" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" placeholder="Igual que en tu constancia"')}
    <div class="dos">${campo("cp", "Código postal fiscal", 'inputmode="numeric" maxlength="5" autocomplete="off" placeholder="58000"')}<label class="campo${V.err.uso ? " con-mal" : ""}">Uso de la factura<select data-x="uso" id="f-uso">${opUso()}</select><em role="alert">${esc(V.err.uso || "")}</em></label></div>
    <label class="campo${V.err.regimen ? " con-mal" : ""}">Régimen fiscal<select data-x="regimen" id="f-reg">${opReg()}</select><em role="alert">${esc(V.err.regimen || "")}</em></label>
    ${campo("correo", V.modo ? "¿A qué correo te la mandan?" : "Correo (opcional)", 'type="email" inputmode="email" autocomplete="email" autocapitalize="none" maxlength="200" placeholder="Para mandarte el PDF y el XML"')}
    <p class="priv">Se usan para hacer tu factura y los recibe ${esc((neg() || {}).nombre || "el restaurante")}. <a href="../aviso-de-privacidad.html" target="_blank" rel="noopener">Aviso de privacidad</a></p>`, btn("ticket", "Atrás") + btn("revisar", "Continuar", "pri")),
  revisar: () => { const D = V.D, f = (a, b) => `<div><dt>${a}</dt><dd>${b}</dd></div>`; pon(2, `<h1>${V.modo ? "Revisa y envía" : "Revisa antes de generarla"}</h1><p class="t2">${V.modo ? "El restaurante la hace y te la manda." : "Después, sólo el restaurante la puede corregir."}</p><dl class="compro">${f("Nombre", esc(D.razon))}${f("RFC", esc(D.rfc))}${f("Código postal", esc(D.cp))}${f("Régimen", esc(D.regimen + " " + (REG.find((r) => r[0] === D.regimen) || ["", ""])[1]))}${f("Uso", esc(USOS[D.uso]))}${f("Correo", D.correo ? esc(D.correo) : "Sin correo")}<div class="g"><dt>Total</dt><dd>${mx(V.t.ticket.consumo)}</dd></div></dl>`, btn("datos", "Corregir") + btn(V.modo ? "pide" : "genera", V.modo ? "Enviar" : "Generar factura", "pri")); },
  generando: () => pon(2, `<h1>Generando tu factura</h1><div class="va-barra" role="progressbar" aria-label="Trabajando"><i></i></div><p class="t2">Suele tardar menos de un minuto. No cierres esta página.</p>`),
  proceso: () => pon(3, alto("reloj", "a", "Tu factura está en proceso", "El SAT está tardando en responder. Tus datos ya quedaron: no hace falta que hagas otra." + (V.D.correo && !V.t.prueba ? " Te la mandamos a " + esc(V.D.correo) + " en cuanto salga." : " Vuelve a escanear tu ticket más tarde para bajarla.")), btn("consulta", "Consultar otra vez", "pri todo")),
  corte: () => pon(2, alto("red", "a", "Se cortó la conexión", "No sabemos si tu factura alcanzó a salir. Toca el botón: si ya está hecha te la mostramos, y si no, la terminamos. Nunca salen dos."), btn("genera", "Revisar mi factura", "pri todo")),
  lista: () => { const f = V.t.factura; pon(3, `<div class="bien">${PALOMA}<h1>Tu factura está lista</h1><p>${esc(f.razon)}<br>${mx(f.total)}</p></div><div class="dos-b">${btn("pdf", "PDF", "pri", "baja")}${btn("xml", "XML", "", "baja")}</div><dl class="compro"><div><dt>RFC</dt><dd>${esc(f.rfc)}</dd></div><div><dt>Folio fiscal</dt><dd><small>${esc(f.uuid)}</small></dd></div></dl>${V.t.prueba ? "" : `${campo("correo", "¿También por correo?", 'type="email" inputmode="email" autocomplete="email" autocapitalize="none" maxlength="200" placeholder="tu@correo.com"')}${btn("correo", "Mandar a mi correo", "todo")}`}<p class="t2">Si la pierdes, vuelve a escanear tu ticket y bájala otra vez con tu RFC.</p>`); },
  facturada: () => pon(null, alto("factura", "", "Este ticket ya se facturó", "Cada cuenta se factura una sola vez. Si es tuya, escribe el RFC con el que la pediste para bajarla.") + campo("rfcya", "RFC completo", 'maxlength="13" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" placeholder="12 o 13 letras y números"', V.rfc), btn("abre", "Ver mi factura", "pri todo") + llama()),
  caja: () => pon(null, alto("tienda", "", "El restaurante lleva esta factura", "Ya la está haciendo o ya la hizo de su lado. Pídesela con tu ticket."), llama()),
  cancelada: () => pon(null, alto("alerta", "r", "Esta cuenta se canceló", "El restaurante la canceló, así que no hay un consumo que facturar. Si tú sí pagaste, llámales con tu ticket en la mano."), llama()),
  vencida: () => pon(null, alto("reloj", "a", "Pasó el plazo para hacerla aquí", `Se podía hasta el <b>${dia(V.t.limite)}</b>. Pídesela al restaurante: mándale tus datos y te responde.`), btn("pedir", "Pedirla al restaurante", "pri todo") + llama()),
  global: () => pon(null, alto("reloj", "a", "Esta la hace el restaurante", `Tu consumo del ${dia(V.t.fecha)} ya entró en la factura del periodo. Mándale tus datos al restaurante para que vea la tuya.`), btn("pedir", "Pedirla al restaurante", "pri todo") + llama()),
  anio: () => pon(null, alto("reloj", "a", "Este ticket es de otro año", "Ya no se puede facturar aquí. Mándale tus datos al restaurante para saber qué se puede hacer."), btn("pedir", "Pedirla al restaurante", "pri todo") + llama()),
  apagada: () => pon(null, alto("tienda", "", "Pide tu factura en el restaurante", `${esc(neg().nombre)} no la tiene disponible en línea por ahora. Llévales tu ticket o llámales.`), llama()),
  no_facturable: () => pon(null, alto("tienda", "", "Esta se pide en otro lado", "Los pedidos por app de reparto se facturan en esa app o con el restaurante."), llama()),
  restaurante: () => pon(null, alto("reloj", "a", "Ahora no se puede generar", "No es por tus datos ni por tu ticket. Mándale tus datos al restaurante y te la hace en cuanto pueda."), btn("pedir", "Pedirla al restaurante", "pri todo") + llama()),
  pedida: () => pon(null, alto("ok", "v", "El restaurante ya tiene tus datos", V.D.correo ? "Te la mandan a " + esc(V.D.correo) + "." : "Vuelve a escanear tu ticket en unos días: cuando esté lista, aquí la bajas con tu RFC."), llama()),
  otra: () => pon(null, alto("tienda", "a", "Alguien más ya la pidió", "Este ticket ya tiene una solicitud con otro RFC. Si no fuiste tú, aclara con el restaurante."), llama())
};
/* a dónde lleva lo que dijo el servidor */
function lleva(r) {
  V.ocupado = false;
  if (r.negocio) V.t = r; const e = r.estado;
  if (e === "espera") return P.espera(r.minutos);
  if (e === "mal_escrito") { V.err = { codigo: "Revisa el código: una letra no coincide. No lleva la letra O, la I ni los números 0 y 1." }; return P.codigo(); }
  if (e === "no_existe") return P.noexiste();
  if (e === "datos") { const T = { rfc: "El SAT no encuentra este RFC. Revísalo en tu constancia.", razon: "No coincide con el nombre que tiene el SAT. Escríbelo igual que en tu constancia" + (V.D.rfc.length === 12 ? ", sin el tipo de sociedad (S.A. de C.V.)." : ", con tus apellidos completos."), cp: "No es el código postal de tu domicilio fiscal.", regimen: "Ese régimen no está en tu RFC.", uso: "Ese uso no va con tu régimen.", correo: V.modo ? "Escribe un correo para que te la manden." : "Revisa el correo, o déjalo vacío." };
    V.err = {}; (r.campos || []).forEach((c) => { V.err[c] = T[c]; }); if (!(r.campos || []).length) avisa("No se timbró. Revisa tus datos y vuelve a intentar."); P.datos(); return enfocaMal(); }
  if (r.otra) return P.otra();
  if (r.factura) return r.factura.estado === "lista" ? P.lista() : sigue();
  if (e === "falla") return P.pedida();
  if (e === "facturada" || e === "proceso") return P.facturada();
  if (r.pedida && ["vencida", "global", "anio", "restaurante"].includes(e)) return P.pedida();
  if (e === "libre") return P.ticket();
  return (P[e] || P.restaurante)();
}
/* en proceso: pregunta sola unas veces y luego deja el botón */
function sigue() { P.proceso(); if (V.vueltas++ < 5) relojC = setTimeout(consulta, 9000); }
async function haz(f, alFallar) { if (V.ocupado) return; V.ocupado = true; $$("[data-a]").forEach((b) => { b.disabled = true; }); try { const r = await f(); lleva(r); } catch (e) { V.ocupado = false; if (e instanceof SinRed) return (alFallar || P.sinred)(); $$("[data-a]").forEach((b) => { b.disabled = false; }); avisa(e.message); } }
const busca = (total) => { P.cargando(); return haz(() => pide("buscar", total ? { total } : {})); };
const consulta = () => haz(() => pide("consulta", { rfc: V.rfc || V.D.rfc }), () => { P.proceso(); avisa("Sin conexión. Vuelve a intentar en un momento."); });
function enfocaMal() { const m = $(".con-mal"); if (!m) return; m.scrollIntoView({ block: "center" }); const i = $("input,select", m); if (i) i.focus({ preventScroll: true }); }
function revisaDatos() { const D = V.D, e = {}; D.razon = D.razon.trim().replace(/\s+/g, " "); D.correo = D.correo.trim();
  if (!/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/.test(D.rfc)) e.rfc = D.rfc ? "Revisa tu RFC: son 12 letras y números si es empresa, 13 si es persona." : "Escribe tu RFC."; else if (/^X[AE]XX010101000$/.test(D.rfc)) e.rfc = "Ese es el RFC de público en general. Escribe el tuyo.";
  if (D.razon.length < 3) e.razon = "Escribe tu nombre o razón social."; if (!/^\d{5}$/.test(D.cp)) e.cp = "Son 5 números."; if (!D.regimen) e.regimen = "Elige tu régimen. Viene en tu constancia.";
  if (D.correo ? !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(D.correo) : V.modo) e.correo = V.modo ? "Escribe un correo para que te la manden." : "Revisa el correo, o déjalo vacío."; return e; }
const receptor = () => ({ rfc: V.D.rfc, razon: V.D.razon, cp: V.D.cp, regimen: V.D.regimen, uso: V.D.uso });
async function baja(f) { const b = $(`[data-a=${f}]`); if (b.disabled) return; b.disabled = true; try { const blob = await pide("archivo", { rfc: V.rfc || V.t.factura.rfc, formato: f }, true); if (!/pdf|xml/.test(blob.type)) throw new Error("El archivo todavía no está listo"); const u = URL.createObjectURL(blob), a = document.createElement("a"); a.href = u; a.download = "factura-" + V.codigo.slice(0, 4) + "." + f; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); avisa("Se descargó tu " + f.toUpperCase()); } catch (e) { avisa(e instanceof SinRed ? "Sin conexión. Vuelve a intentar." : e.message); } finally { b.disabled = false; } }

const A = {
  codigo: () => { V.err = {}; V.cod = V.codigo ? bonito(V.codigo) : V.cod; P.codigo(); },
  busca: () => { const c = limpia(V.cod), e = {}; if (!bienEscrito(c)) e.codigo = c.length < 12 ? "Son 12 letras y números." : "Revisa el código: una letra no coincide. No lleva la letra O, la I ni los números 0 y 1."; if (!(parseFloat(String(V.tot || "").replace(/[$,\s]/g, "")) > 0)) e.total = "Escribe el total de tu ticket."; V.err = e; if (Object.keys(e).length) { P.codigo(); return enfocaMal(); } V.codigo = c; V.rfc = ""; busca(V.tot); },
  otra: () => V.codigo ? busca(V.tot) : P.codigo(),
  ticket: () => { V.err = {}; if (V.modo) { V.modo = ""; return (P[V.t.estado] || P.restaurante)(); } P.ticket(); },
  datos: () => { V.err = {}; P.datos(); },
  pedir: () => { V.modo = "pedir"; V.err = {}; P.datos(); },
  revisar: () => { V.err = revisaDatos(); if (Object.keys(V.err).length) { P.datos(); return enfocaMal(); } P.revisar(); },
  genera: () => { V.vueltas = 0; V.rfc = V.D.rfc; P.generando(); haz(() => pide("generar", { receptor: receptor(), correo: V.D.correo }), P.corte); },
  consulta: () => { V.vueltas = 9; consulta(); },
  pide: () => haz(() => pide("pedir", { receptor: receptor(), correo: V.D.correo }), () => { P.revisar(); avisa("Sin conexión. Vuelve a intentar."); }),
  abre: () => { if (V.rfc.length < 12) { V.err = { rfcya: "Escribe el RFC completo." }; P.facturada(); return enfocaMal(); } haz(async () => { const r = await pide("consulta", { rfc: V.rfc }); V.err = r.ajena ? { rfcya: "No es el RFC de esta factura." } : {}; return r; }, () => { P.facturada(); avisa("Sin conexión. Vuelve a intentar."); }); },
  pdf: () => baja("pdf"), xml: () => baja("xml"),
  correo: async () => { const c = V.D.correo.trim(), b = $("[data-a=correo]"); if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c)) return avisa("Revisa el correo."); b.disabled = true; try { const r = await pide("correo", { rfc: V.rfc || V.t.factura.rfc, correo: c }); avisa(r.enviado ? "Va en camino a " + c : r.estado === "espera" ? "Espera unos minutos" : "No se pudo mandar. Descárgala aquí mismo."); } catch (e) { avisa("No se pudo mandar. Descárgala aquí mismo."); } finally { b.disabled = false; } }
};
document.addEventListener("click", (ev) => { const b = ev.target.closest("[data-a]"); if (b && !b.disabled && A[b.dataset.a]) A[b.dataset.a](); });
document.addEventListener("keydown", (ev) => { if (ev.key === "Enter" && ev.target.matches("input")) { ev.preventDefault(); const b = $(".pie .btn.pri"); if (b) b.click(); } });
document.addEventListener("input", (ev) => { const e = ev.target, id = e.dataset.x; if (!id) return; let v = e.value; const p = e.selectionStart, n0 = v.length;
  if (id === "codigo") { const l = limpia(v); v = bonito(l); V.cod = v; } else if (id === "total") { v = v.replace(/[^\d.,$ ]/g, ""); V.tot = v; } else if (id === "rfcya") { v = v.toUpperCase().replace(/[^A-ZÑ&0-9]/g, ""); V.rfc = v; }
  else { if (id === "rfc") v = v.toUpperCase().replace(/[^A-ZÑ&0-9]/g, ""); if (id === "razon") v = v.toUpperCase(); if (id === "cp") v = v.replace(/\D/g, ""); V.D[id] = v; }
  if (v !== e.value) { e.value = v; const q = p === n0 ? v.length : p; try { e.setSelectionRange(q, q); } catch (z) { /* los campos de correo no lo permiten */ } }
  if (V.err[id]) { delete V.err[id]; const l = e.closest(".campo"); l.classList.remove("con-mal"); $("em", l).textContent = ""; e.removeAttribute("aria-invalid"); }
  if (id === "rfc" && (v.length === 12 || v.length === 13)) { const t = v.length === 12 ? "m" : "f"; if (!REG.some((q) => q[0] === V.D.regimen && q[2].includes(t))) V.D.regimen = ""; $("#f-reg").innerHTML = opReg(); }
  if (id === "regimen" || id === "rfc") { if (!usosDe(V.D.regimen).includes(V.D.uso)) V.D.uso = usosDe(V.D.regimen)[0]; $("#f-uso").innerHTML = opUso(); } });
/* el código viaja después del #: así no se queda en los registros de ningún servidor */
function entra() { const c = limpia(decodeURIComponent((location.hash || "").slice(1)).replace(/^t-/i, "")); if (!c) return P.codigo(); Object.assign(V, { codigo: c, cod: bonito(c), tot: "", t: null, rfc: "", modo: "", err: {} }); if (!bienEscrito(c)) { V.err = { codigo: "El código no se leyó completo. Escríbelo como viene en tu ticket." }; return P.codigo(); } busca(); }
addEventListener("hashchange", entra); entra();
})();
