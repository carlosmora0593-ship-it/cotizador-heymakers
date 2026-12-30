/* Nuvoor Imprenta · vista nueva. PANTALLAS. Se arma con vista-imprenta/arma.sh: no edites public/imprenta/vista.js a mano.
   Las reglas viven en nucleo.js, las cuentas en index.html (por puente.js), los dibujos en arte.js y dibujos.js. */
(function () {
"use strict";
const N = window.NI, M = window.NIM, B = N.B, D = window.NIA, V = window.NuvoorVariantes;
const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const n = M.num, mx = M.mx, mx0 = (v) => "$" + Math.round(v).toLocaleString("es-MX"), nf = (v, d) => (Math.round(n(v) * Math.pow(10, d == null ? 2 : d)) / Math.pow(10, d == null ? 2 : d)).toLocaleString("es-MX");
let S = N.S;
const A = {}, VISTAS = {}, CAMBIA = {};            /* acciones por data-a, pantallas por id, campos por data-c */
const LISTAS0 = N.ve("inicio") ? "hoy" : N.ve("sav") ? "pedidos" : N.ve("dis") && !N.ve("pro") ? "diseno" : N.ve("pro") ? "taller" : "catalogo", ui = { vista: LISTAS0, p: {}, filtro: "todos", q: "", hist: [] };
const suave = () => !matchMedia("(prefers-reduced-motion:reduce)").matches;
const espera = (ms) => new Promise((r) => setTimeout(r, suave() ? ms : Math.min(ms, 60)));
const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"], MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"], MESL = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
function dia(f, largo) { if (!f) return "Sin fecha"; if (f === N.hoy()) return "Hoy"; if (f === N.suma(N.hoy(), 1)) return "Mañana"; if (f === N.suma(N.hoy(), -1)) return "Ayer"; const [y, m, d] = f.split("-").map(Number), x = new Date(y, m - 1, d, 12); return DIAS[x.getDay()] + " " + d + " " + (largo ? "de " + MESL[m - 1] : MES[m - 1]); }
function h12(h) { if (!h) return ""; const [a, b] = h.split(":").map(Number); return ((a % 12) || 12) + ":" + String(b).padStart(2, "0") + (a < 12 ? " am" : " pm"); }
const corto = (f) => String(f || "").replace(/^([A-Z]+)-?([A-Z]*)0*(\d+)$/, "$1 $3");
const ini = (s) => String(s || "?").split(/\s+/).slice(0, 2).map((x) => x[0]).join("").toUpperCase();

/* ---------- íconos de línea ---------- */
const IC = { hoy: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>', pedidos: '<path d="M6 3h9l4 4v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM9 12h7M9 16h5M9 8h3"/>', taller: '<path d="M4 9h16v7H4zM7 9V4h10v5M7 16v5h10v-5M16.5 12.5h.01"/>', diseno: '<path d="M4 20l4-1L20 7l-3-3L5 16zM14 7l3 3"/>', vender: '<path d="M3 4h2l2.4 11h10.2L20 7H6.2M9 20h.01M16 20h.01"/>', clientes: '<path d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-6 7-6s7 2 7 6M16 3.5a4 4 0 0 1 0 7M18 15c2.5.6 4 2.6 4 6"/>', crm: '<path d="M4 5h16v11H9l-5 4zM8 9h8M8 12h5"/>', dinero: '<path d="M3 7h18v11H3zM12 15a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM6 7V5h12v2"/>', materiales: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9"/>', equipo: '<path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.5 2"/>', catalogo: '<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>', archivo: '<path d="M3 5h18v4H3zM5 9v11h14V9M10 13h4"/>', ajustes: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10M16 4.5v5M8 14.5v5"/>', mas: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3.4"/>', suma: '<path d="M12 5v14M5 12h14" stroke-width="2.8"/>', ve: '<path d="M5 12h14M13 6l6 6-6 6" stroke-width="2.6"/>', atras: '<path d="M15 5l-7 7 7 7" stroke-width="2.4"/>', x: '<path d="M6 6l12 12M18 6L6 18" stroke-width="2.4"/>', ok: '<path d="M5 12.5l4.5 4.5L19 7" stroke-width="2.8"/>', lupa: '<path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l5 5"/>', tel: '<path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/>', cam: '<path d="M4 8h3l2-3h6l2 3h3v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z"/>', papel: '<path d="M6 3h9l4 4v14H6zM14 3v5h5M9 13h6M9 17h6"/>', baja: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>', sube: '<path d="M12 16V5M7 9l5-5 5 5M5 20h14"/>', caja: '<path d="M3 10h18v10H3zM6 10V4h9l3 3v3M9 15h6"/>', efectivo: '<path d="M3 7h18v10H3zM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z"/>', trans: '<path d="M4 9l8-5 8 5zM6 9v8M10 9v8M14 9v8M18 9v8M4 20h16"/>', tarjeta: '<path d="M3 6h18v12H3zM3 10h18M7 15h3"/>', deposito: '<path d="M12 3v9M8 8l4 4 4-4M4 14v6h16v-6"/>', alerta: '<path d="M12 4l9 16H3zM12 10v4M12 17h.01"/>', bandera: '<path d="M6 21V4h12l-3 4 3 4H6"/>', borra: '<path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13"/>', edita: '<path d="M4 20l4-1L19 8l-3-3L5 16z"/>', llave: '<path d="M14 10a4 4 0 1 0-3.5 4L13 16.5h2V19h3v-3.5L14 11.5"/>', pausa: '<path d="M8 5v14M16 5v14" stroke-width="3"/>', gira: '<path d="M20 11a8 8 0 1 0-2 6M20 5v6h-6"/>', factura: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>', wa: '<path d="M4 20l1.3-4A8 8 0 1 1 8.5 19zM9 9c0 3 3 6 6 6"/>', correo: '<path d="M3 6h18v12H3zM3 7l9 7 9-7"/>', candado: '<path d="M5 11h14v10H5zM8 11V8a4 4 0 0 1 8 0v3M12 15v2"/>', sol: '<path d="M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M19 5l-1.4 1.4M6.4 17.6L5 19"/>', luna: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/>', brillo: '<path d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/>' };
const ic = (k) => '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (IC[k] || "") + "</svg>";

/* ---------- piezas ---------- */
const btn = (a, t, o) => { o = o || {}; return '<button class="btn ' + (o.c || "") + '" data-a="' + a + '"' + (o.x != null ? ' data-x="' + esc(o.x) + '"' : "") + (o.y != null ? ' data-y="' + esc(o.y) + '"' : "") + (o.off ? " disabled" : "") + ">" + (o.i ? ic(o.i) : "") + "<span>" + t + "</span>" + (o.f ? ic(o.f) : "") + "</button>"; };
const chip = (a, x, t, on, y) => '<button class="chip" data-a="' + a + '" data-x="' + esc(x) + '"' + (y != null ? ' data-y="' + esc(y) + '"' : "") + ' aria-pressed="' + !!on + '">' + t + "</button>";
const et = (t, c) => '<span class="et ' + (c || "") + '">' + t + "</span>";
const av = (u, g) => '<span class="av pers ' + (g ? "g" : "") + '" style="background:' + (u.color || "#b5afe5") + '">' + esc(ini(u.nombre)) + "</span>";
function anillo(v, tope, color, dentro, t, tam) { tam = tam || 96; const r = tam / 2 - 8, c = 2 * Math.PI * r, p = Math.max(0, Math.min(1, tope ? v / tope : 0)); return '<div class="anillo-et"><div class="anillo"><svg width="' + tam + '" height="' + tam + '" viewBox="0 0 ' + tam + " " + tam + '"><circle class="f" cx="' + tam / 2 + '" cy="' + tam / 2 + '" r="' + r + '" fill="none" stroke-width="10"/><circle class="v" cx="' + tam / 2 + '" cy="' + tam / 2 + '" r="' + r + '" fill="none" stroke-width="10" stroke-dasharray="' + c + '" stroke-dashoffset="' + c * (1 - p) + '" style="stroke:' + color + ";--c:" + c + '"/></svg><div class="dentro"><span class="num" style="--t:' + (String(dentro).length > 5 ? 20 : 28) + 'px">' + dentro + "</span></div></div>" + t + "</div>"; }
/* un aviso es de la pantalla donde salió: al tocar otra cosa o cambiar de pantalla se quita */
function quitaAviso() { const e = $("#toast"); if (e && !e.hidden) { clearTimeout(toast.t); e.hidden = true; } }
document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest("button,[data-a]")) quitaAviso(); }, true);
function toast(t) { const e = $("#toast"); e.textContent = t; e.hidden = false; e.style.animation = "none"; void e.offsetWidth; e.style.animation = ""; clearTimeout(toast.t); toast.t = setTimeout(() => { e.hidden = true; }, 3400); }
function confeti() { return ""; } /* sin confeti: guía visual */
const LISTO = '<svg class="listo-anim" viewBox="0 0 120 120"><circle cx="60" cy="60" r="52"/><path d="M38 62l15 15 30-32"/></svg>';
/* números que suben rodando */
const antes = {};
function cuenta(el, v, k, f) { /* sólo cuando el número cambia de verdad; 260 ms */ if (!el) return; const de = antes[k] == null ? 0 : antes[k]; antes[k] = v; f = f || mx; if (!suave() || de === v) { el.textContent = f(v); return; } const t0 = performance.now(); const id = (cuenta.r[k] = (cuenta.r[k] || 0) + 1); (function paso(t) { if (cuenta.r[k] !== id) return; const p = Math.max(0, Math.min(1, (t - t0) / 260)), e = 1 - Math.pow(1 - p, 3); el.textContent = f(de + (v - de) * e); if (p < 1) requestAnimationFrame(paso); })(t0); } cuenta.r = {};

/* ---------- hojas y flujos ---------- */
function hoja(h, o) { const v = $("#velo"), c = $("#hoja"); c.innerHTML = h; c.setAttribute("aria-label", (o && o.t) || ""); v.hidden = false; c.scrollTop = 0; if (!(o && o.quieta)) { c.style.animation = "none"; void c.offsetWidth; c.style.animation = ""; } ui.hojaCierra = o && o.alCerrar; const f = c.querySelector("[autofocus]"); if (f) f.focus({ preventScroll: true }); }
function cierraHoja() { const v = $("#velo"); if (v.hidden) return; v.hidden = true; $("#hoja").innerHTML = ""; const f = ui.hojaCierra; ui.hojaCierra = null; if (f) f(); }
const hojaCab = (t, s) => '<div class="fila"><div class="crece"><h2>' + t + "</h2>" + (s ? '<div class="sub" style="margin-top:6px">' + s + "</div>" : "") + '</div><button class="redondo chico" data-a="cierra" aria-label="Cerrar">' + ic("x") + "</button></div>";
function pregunta(t, s, si, fn, no) { ui.preg = fn; hoja(hojaCab(t) + '<p class="sub" style="margin:0">' + s + '</p><div class="hoja-pie">' + btn("cierra", no || "Todavía no") + btn("preg-si", si, { c: "pri" }) + "</div>", { t }); }
A["preg-si"] = () => { const f = ui.preg; ui.preg = null; cierraHoja(); if (f) f(); };
A.cierra = cierraHoja;
function flujo(h, o) { const f = $("#flujo"); f.innerHTML = h; f.hidden = false; document.body.style.overflow = "hidden"; const c = f.querySelector(".flujo-cuerpo"); if (c && !(o && o.arriba === false)) c.scrollTop = 0; }
function cierraFlujo() { $("#flujo").hidden = true; $("#flujo").innerHTML = ""; document.body.style.overflow = ""; }
A["cierra-flujo"] = () => { cierraFlujo(); pinta(); };
const falla = (r) => { if (r && r.error) { toast(r.error); return true; } return false; };
const guarda = () => N.guardaTodo();

/* ---------- menú: cada quien ve lo de su puesto ---------- */
const NAV = [["hoy", "Hoy", ["inicio"]], ["pedidos", "Pedidos", ["sav"]], ["taller", "Taller", ["pro"]], ["diseno", "Diseño", ["dis"]], ["vender", "Vender", ["mos"]], ["clientes", "Clientes", ["cli"]], ["crm", "Nuvoor CRM", ["cli"]],
  ["dinero", "Dinero", ["caj", "ven"]], ["materiales", "Materiales", ["inv", "com", "val"]], ["equipo", "Equipo", ["asi", "nom"]], ["catalogo", "Catálogo", ["cat"]], ["archivo", "Archivo", ["arc"]], ["ajustes", "Ajustes", ["set"]]];
/* las secciones de esta vista */
const LISTAS = ["hoy", "vender", "dinero", "materiales", "equipo", "clientes", "catalogo", "pedidos", "pedido", "taller", "diseno", "archivo", "ajustes", "ayuda", "crm"];
const puedo = (id) => { if (id === "crm" && !B.crm.hay()) return false; const x = NAV.find((k) => k[0] === id); return !!x && x[2].some((s) => N.ve(s)); };
const deCelular = () => ({ diseno: ["hoy", "diseno", "taller", "mas"], produccion: ["hoy", "taller", "materiales", "mas"] }[N.rol()] || ["hoy", "pedidos", "cot", "taller", "mas"]);
const cuantos = (id) => id === "taller" ? activos().filter((g) => N.sigue(g).de === "produccion").length : id === "diseno" ? activos().filter((g) => N.sigue(g).de === "diseno").length : id === "materiales" && N.ve("inv") ? B.inv.cuantos() : 0;
const activos = () => S.guardadas.filter((g) => g.estado === "confirmada" && g.op && g.op.estatus !== "Entregada");
function menu() {
  const act = ui.vista === "pedido" ? "pedidos" : ui.vista;
  const b = (id, t) => { const c = cuantos(id); return '<button class="nav" data-a="ir" data-x="' + id + '"' + (act === id ? ' aria-current="page"' : "") + ">" + ic(id) + "<span>" + t + "</span>" + (c ? '<span class="n">' + c + "</span>" : "") + "</button>"; };
  const L = NAV.filter((x) => puedo(x[0])), prim = L.filter((x) => ["hoy", "pedidos", "taller", "diseno", "vender", "clientes", "crm"].includes(x[0])), seg = L.filter((x) => !prim.includes(x));
  $("#navs").innerHTML = (N.ve("cot") ? '<button class="nav-cot" data-a="cotizar">' + ic("suma") + "Cotizar</button>" : "") + prim.map((x) => b(x[0], x[1])).join("") + (seg.length ? '<div class="nav-t">El negocio</div>' + seg.map((x) => b(x[0], x[1])).join("") : "");
  $("#navs").style.cssText = "display:flex;flex-direction:column;gap:3px";
  const T = deCelular(), tb = $("#tabbar"); tb.style.setProperty("--n", T.length);
  tb.innerHTML = T.map((id) => id === "cot" ? '<button class="mas-c" data-a="cotizar" aria-label="Cotizar">' + ic("suma") + "Cotizar</button>" : id === "mas" ? '<button data-a="mas"' + (T.includes(act) ? "" : ' aria-current="page"') + ">" + ic("mas") + "Más</button>" : '<button data-a="ir" data-x="' + id + '"' + (act === id ? ' aria-current="page"' : "") + ">" + ic(id) + NAV.find((x) => x[0] === id)[1] + "</button>").join("");
  const u = N.yo(); $$("[data-quien]").forEach((e) => { e.innerHTML = av(u) + '<span class="crece solo-riel"><b>' + esc(u.nombre) + "</b><small>" + M.ROLES[u.rol].nombre + "</small></span>"; });
  $$("[data-negocio]").forEach((e) => { e.textContent = S.P.empresa.nombre; });
}
A.mas = () => { const T = deCelular(); hoja('<h2>Todo lo demás</h2><div class="herr">' + NAV.filter((x) => puedo(x[0]) && !T.includes(x[0])).map((x) => '<button data-a="ir" data-x="' + x[0] + '">' + ic(x[0]) + "<span>" + x[1] + "</span></button>").join("") + '</div><button class="yo" data-a="cuenta">' + av(N.yo()) + '<span class="crece"><b>' + esc(N.yo().nombre) + "</b><small>" + M.ROLES[N.rol()].nombre + " · tu cuenta</small></span>" + ic("ve") + '</button><div class="fila">' + btn("bloquea", "Bloquear pantalla", { i: "candado" }) + btn("tema", S.tema === "claro" ? "Modo noche" : "Modo día", { i: S.tema === "claro" ? "luna" : "sol" }) + '</div>', { t: "Más" }); };
A.ir = (x) => { cierraHoja(); va(x); };
function va(v, p) { if (!LISTAS.includes(v)) v = LISTAS0; if (!$("#flujo").hidden) cierraFlujo(); if (ui.dentro) { ui.hist.push([ui.vista, ui.p, scrollY]); if (ui.hist.length > 20) ui.hist.shift(); } ui.dentro = true; ui.vista = v; ui.p = p || {}; ui.q = ""; scrollTo(0, 0); pinta(true); }
A.atras = () => { const h = ui.hist.pop(); if (!h) { ui.vista = LISTAS0; ui.p = {}; return pinta(true); } ui.vista = h[0]; ui.p = h[1]; pinta(true); scrollTo(0, h[2]); };
function pinta(cambio) {
  N.fotoTodo(); if (ui.vista !== "pedido" && !puedo(ui.vista)) ui.vista = LISTAS0;
  const m = $("#main"); document.body.classList.toggle("en-crm", ui.vista === "crm");
  if (ui.vista === "crm" && $("#crmMarco")) { menu(); return; }
  m.innerHTML = avisosArriba() + VISTAS[ui.vista](ui.p); if (cambio) { m.classList.remove("cambio"); void m.offsetWidth; m.classList.add("cambio"); }
  $$(".entra", m).forEach((e, i) => e.style.setProperty("--i", Math.min(i, 9))); menu(); inclina(); $$(".tabs .tab[aria-selected=true]", m).forEach((t) => { const p = t.parentElement; if (p.scrollWidth > p.clientWidth) p.scrollLeft = t.offsetLeft - p.offsetLeft - 48; }); const f = VISTAS[ui.vista].luego; if (f) f(ui.p);
}
/* el héroe se inclina con el dedo o el mouse */
function inclina() { const h = $(".heroe"); if (!h || !suave()) return; const mv = (x, y) => { const r = h.getBoundingClientRect(); h.style.setProperty("--mx", ((x - r.left) / r.width - 0.5).toFixed(3)); h.style.setProperty("--my", ((y - r.top) / r.height - 0.5).toFixed(3)); }; h.addEventListener("pointermove", (e) => mv(e.clientX, e.clientY)); h.addEventListener("pointerleave", () => { h.style.setProperty("--mx", 0); h.style.setProperty("--my", 0); }); }

/* ---------- lo que tiene que verse en cualquier sección: tu plan y los cobros que faltan de subir ---------- */
function avisosArriba() { const a = B.avisoPlan(), c = B.porSubir(); let h = "";
  if (a) h += '<div class="aviso-a" role="status"><span class="crece">' + esc(a.t) + "</span>" + btn("plan-ir", esc(a.b), { c: "chico pri" }) + "</div>";
  if (c.n) h += '<div class="aviso-a" role="status"><span class="crece"><b>' + (c.n === 1 ? "1 cobro guardado en este aparato" : c.n + " cobros guardados en este aparato") + " · " + mx(c.total) + "</b><br>" + esc(c.motivo || (c.red ? "Falta subirlo a la nube. Se manda solo; también puedes mandarlo ahora." : "No hay internet. Puedes seguir cobrando: sube solo al volver la conexión.")) + "</span>" + (c.red ? btn("sube-ya", "Subir ahora", { c: "chico pri" }) : "") + "</div>";
  if (c.otros.length) h += '<div class="aviso-a" role="status"><span class="crece"><b>' + (c.otros.length === 1 ? "Un folio cambió al subir" : c.otros.length + " folios cambiaron al subir") + "</b><br>" + c.otros.map((o) => esc(o.antes) + " ahora es " + esc(o.ahora)).join(", ") + ". Otro aparato ya lo había usado.</span>" + btn("otros-ok", "Entendido", { c: "chico" }) + "</div>";
  return h; }
A["plan-ir"] = () => { cierraHoja(); B.irPlan(); }; A["sube-ya"] = () => { B.subeYa(); toast("Mandando tus cobros…"); setTimeout(() => { if (ui.dentro && $("#flujo").hidden && $("#velo").hidden) pinta(); }, 2500); }; A["otros-ok"] = () => { B.vistosOtros(); pinta(); };
/* ---------- tu cuenta: cambiar de persona, plan, negocios y salir ---------- */
A.cuenta = () => { const u = N.yo(), s = B.sesion(); hoja(hojaCab(esc(u.nombre || "Tu cuenta"), M.ROLES[u.rol].nombre + (N.rol() === "admin" && s.correo ? " · " + esc(s.correo) : "")) + '<div class="herr cta">' + [["elige-yo", "clientes", "Cambiar de persona"], ["bloquea", "candado", "Bloquear la pantalla"], N.ve("set") && ["cta-plan", "dinero", "Mi plan"], N.ve("set") && ["ir", "ajustes", "Ajustes", "ajustes"], (B.negocios.lista().length > 1 || B.negocios.otros()) && ["negocios", "negocio", "Mis negocios"], ["ir", "ayuda", "Ayuda y soporte", "ayuda"], s.lab && ["cta-lab", "ia", "Nuvoor Lab"]].filter(Boolean).map((x) => '<button data-a="' + x[0] + '" data-x="' + (x[3] || "") + '">' + ic(x[1]) + "<span>" + x[2] + "</span></button>").join("") + "</div>" + '<div class="fila">' + btn("tema", S.tema === "claro" ? "Modo noche" : "Modo día", { i: S.tema === "claro" ? "luna" : "sol" }) + (s.salir ? btn("cta-sale", "Cerrar sesión", { c: "peligro" }) : "") + "</div>" + (s.version ? '<p class="mini" style="margin:0">' + esc(s.version) + "</p>" : ""), { t: "Tu cuenta" }); };
A["cta-plan"] = () => { cierraHoja(); va("ajustes", { t: "plan" }); }; A["cta-lab"] = () => { cierraHoja(); B.abreLab(); }; A["cta-sale"] = () => { cierraHoja(); pregunta("¿Cerrar la sesión?", "Para volver a entrar vas a necesitar tu correo y tu contraseña.", "Cerrar sesión", () => B.salir()); };
/* ---------- cambiar de persona: es el bloqueo, cada quien entra con su clave ---------- */
A["elige-yo"] = () => B.bloquea();

/* ---------- dibujo de un pedido ---------- */
function apps2(it) { return (it.apps || []).map((a) => ({ ubic: a.ubic, ancho: a.ancho, alto: a.alto, url: D.urlArte(a.art) })); }
/* un impreso se representa por su propia proporción, con su medida; lo que no lleva medida, por el icono del servicio */
const SV_IC = { gran: "M4 9h16v7H4zM7 9V4h10v5M7 16v5h10v-5", digital: "M7 3h10v5H7zM4 8h16v9H4zM7 14h10v7H7z", subli: "M4 6h16M12 6v4M6 10h12v3H6zM4 17h16", seri: "M4 5h16v14H4zM8 9h8v6H8zM4 12h4M16 12h4", dtf: "M5 4h14M5 4v13a3 3 0 0 0 6 0V4M11 17h8V4", uv: "M5 4h14M5 4v13a3 3 0 0 0 6 0V4M11 17h8V4M15 8v5", uvcama: "M3 15h18v4H3zM8 5h8v4H8zM12 9v3", camauv: "M3 15h18v4H3zM8 5h8v4H8zM12 9v3", hibrido: "M4 9h16v7H4zM7 9V4h10v5M4 19h16", vinil: "M6 6l12 9M6 15l12-9M6 18a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM6 8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z", laser: "M12 3v9M4 20h16M8 16l4-4 4 4M12 12v5", rotul: "M3 7h11v9H3zM14 10h4l3 3v3h-7M7 18.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 18.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4z", letras: "M5 19L10 5h2l5 14M7 14h8M17 7l3 2v11l-3-1", router: "M8 4h8v5H8zM12 9v5M10 14h4l-2 4zM4 20h16", caja: "M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9" };
const secIc = (id) => '<svg class="sec-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + (SV_IC[id] || SV_IC.gran) + '"/></svg>';
function muestraSv(svc) { const pr = svc && M.svProd(svc.pid), st = svc && svc.st; if (!pr || !pr.medida || !(st.w > 0 && st.h > 0)) return svc && pr ? NIS.mini(svc.pid) : NIS.seccion("gran"); const k = Math.min(48 / st.w, 34 / st.h), w = Math.max(5, st.w * k), h = Math.max(5, st.h * k), x = 32 - w / 2, y = 26 - h / 2; return '<svg class="mues" viewBox="0 0 64 64" aria-hidden="true"><rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" class="m1"/><path class="m2" d="M' + x + " " + (y + h * .72) + "L" + (x + w * .4) + " " + (y + h * .42) + "L" + (x + w * .66) + " " + (y + h * .66) + "L" + (x + w) + " " + (y + h * .34) + "V" + (y + h) + "H" + x + 'Z"/><text x="32" y="58" text-anchor="middle">' + nf(st.w) + "×" + nf(st.h) + (pr.medida === "m" ? " m" : "") + "</text></svg>"; }
function dibujoItem(it, o) { o = o || {}; if (it.modo === "impresion") return muestraSv(it.svc); const a = S.cat.articulos.find((x) => x.id === it.articuloId) || { nombre: it.desc }, col = o.color || ((it.tallas || []).find((t) => t.color) || {}).color || ""; const c = D.clase(a), ap = apps2(it), soloAtras = ap.length && ap.every((x) => x.ubic === "Espalda"); return D.articulo(c, col || colorBase(a), { apps: ap.filter((x) => (o.vista || (soloAtras ? "espalda" : "frente")) === "espalda" ? x.ubic === "Espalda" || /Manga|Nuca/.test(x.ubic) : x.ubic !== "Espalda" && x.ubic !== "Nuca"), vista: o.vista || (soloAtras ? "espalda" : "frente"), cls: o.cls, cerca: o.cerca !== false, cotas: o.cotas }); }
const colorBase = (a) => /blanca/i.test(a.nombre) ? "Blanca" : /premium/i.test(a.nombre) ? "Gris jaspe" : /polo/i.test(a.nombre) ? "Marino" : "";
const dibujo = (g, o) => { try { return dibujoItem(N.itemsDe(g)[0], o); } catch (e) { return NIS.seccion("gran"); } };
const mini = (g) => '<span class="mini-art">' + dibujo(g) + "</span>";
const titulo = (g) => esc(g.ref || N.itemsDe(g).map((it) => it.modo === "impresion" && it.svc ? M.svNom(it.svc.pid, it.svc.st) : it.desc).join(" y "));
const piezasT = (g) => { const its = N.itemsDe(g); return its.length > 1 ? its.length + " conceptos" : M.cantConUnidad(M.calcDe(g)).replace(" pza(s)", " piezas"); };
const entregaT = (g) => dia(g.entrega) + (g.entrega && g.entregaHora ? ", " + h12(g.entregaHora) : "");
const atrasado = (g) => g.op && !N.cancelado(g) && g.op.estatus !== "Entregada" && g.entrega && g.entrega < N.hoy();
const mcam = (g) => { const c = N.camino(g), k = c.indexOf(false); return '<div class="mcam">' + c.map((x, i) => '<i class="' + (x ? "si" : i === k ? "ya" : "") + '"></i>').join("") + "</div>"; };
/* lo que sigue, por urgencia y fecha */
const peso = (g) => (g.op && (g.op.estatus === "Entregada" || N.cancelado(g)) ? 40 : 0) + (N.adm(g).prioridad === "urgente" ? -3 : 0) + (g.op ? 0 : 6) + Math.min(20, Math.round((new Date(g.entrega || "2099-01-01") - new Date(N.hoy())) / 864e5));
const pendientes = () => S.guardadas.map((g) => ({ g, s: N.sigue(g) })).filter((x) => x.s.k && !x.s.suave && N.meToca(x.s)).sort((a, b) => peso(a.g) - peso(b.g));
