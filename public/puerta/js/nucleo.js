/* Nuvoor · puerta única: ayudas de pantalla y estado. La red está en servicio.js y las pantallas en alta.js y negocios.js. */
"use strict";
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const IC = { inicio: "M3 11l9-8 9 8v9H3zM9 20v-6h6v6", vender: "M5 8h14l-1 13H6zM9 8V6a3 3 0 0 1 6 0v2", menu: "M5 3h14v18H5zM8.500 8h7M8.500 12h7M8.500 16h4", insumos: "M3 8l9-5 9 5v9l-9 5-9-5zM3 8l9 5 9-5M12 13v9", pesadas: "M4 7h16M12 7v3M6 20a6 6 0 0 1 12 0zM12 20v-3.500", tools: "M4 7h9M17 7h3M4 17h3M11 17h9M15 9.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM9 19.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z", negocio: "M4 9l1.500-5h13L20 9M4 9v11h16V9M4 9h16M9 20v-6h6v6", mesas: "M3 8h18M5 8l-1 11M19 8l1 11M12 8v11M8 19h8", cocina: "M7 3v7a3 3 0 0 0 6 0V3M10 3v18M18 3c-2 2-3 5-3 9h3zM18 12v9", llevar: "M5 8h14l-1 13H6zM8 8l2-5h4l2 5", kilo: "M4 20h16l-2-9H6zM12 11V6M8 6h8M9 3h6", costos: "M5 3h14v18H5zM8 7h8M8 12h2M12 12h.01M16 12v5M8 17h2M12 17h.01", personal: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-7 7-7s7 3 7 7M16 4a4 4 0 0 1 0 7M18 14c2.500 1 4 3.500 4 7", eventos: "M4 5h16v16H4zM4 10h16M8 3v4M16 3v4", taller: "M6 9V3h12v6M4 9h16v8h-3M7 17H4V9M7 14h10v7H7z", otro: "M4 5h7v7H4zM13 5h7v7h-7zM4 14h7v6H4zM13 14h7v6h-7z", der: "M9 5l7 7-7 7", atras: "M15 5l-7 7 7 7", x: "M6 6l12 12M18 6L6 18", ok: "M5 12.500l4.500 4.500L19 7", suma: "M12 5v14M5 12h14", menos: "M5 12h14", sol: "M12 16.500a4.500 4.500 0 1 0 0-9 4.500 4.500 0 0 0 0 9zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.400 1.400M17.600 17.600L19 19M5 19l1.400-1.400M17.600 6.400L19 5", luna: "M20 14.500A8 8 0 0 1 9.500 4 8 8 0 1 0 20 14.500z", lupa: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l5 5", mas: "M5 12h.01M12 12h.01M19 12h.01", globo: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c3 3 3.500 6 3.500 9S15 18 12 21c-3-3-3.500-6-3.500-9S9 6 12 3z", edita: "M4 20l1-4L16 5l3 3L8 19zM14 7l3 3", info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01", mesa: "M3 9h18M5 9l-1 10M19 9l1 10M12 9v10M8 19h8", bolsa: "M5 8h14l-1 13H6zM9 8V6a3 3 0 0 1 6 0v2", moto: "M6 19a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 19a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM9 16h6l-3-8h3l3 5M6 10h5", truck: "M3 6h11v11H3zM14 10h4l3 4v3h-7M7 19.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4z", reloj: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.500 2" };
Object.assign(IC, { cotiza: IC.costos, armador: IC.otro, prepress: IC.taller, maquila: IC.negocio, productos: IC.insumos, variantes: IC.otro, citas: IC.eventos, envio: IC.moto });
const ic = (k) => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${IC[k] || IC.otro}"/></svg>`;
const at = (o) => (o.x != null ? ` data-x="${esc(o.x)}"` : "") + (o.y != null ? ` data-y="${esc(o.y)}"` : "");
const btn = (a, t, o = {}) => `<button type="button" class="btn ${o.c || ""}" data-a="${a}"${at(o)}${o.id ? ` id="${o.id}"` : ""}${o.off ? " disabled" : ""}>${o.i ? ic(o.i) : ""}<span>${t}</span></button>`;
const mini = (k, c = "") => `<span class="mini ${c}">${NN.de(k)}</span>`, eti = (t, c = "") => `<span class="et ${c}">${t}</span>`, est = (t, c = "") => `<span class="est ${c}">${t}</span>`;
const cab = (t, sub, acc = "") => `<div class="cab"><div class="crece"><p class="sub">${sub}</p><h1 tabindex="-1">${t}</h1></div>${acc ? `<div class="acc">${acc}</div>` : ""}</div>`;
const aviso = (h, c = "", i = "info") => `<div class="aviso ${c}">${ic(i)}<div>${h}</div></div>`;

/* ---- estado: vive sólo mientras la página está abierta ----

/* ---- estado ----
   Vive en esta pestaña para no perder el avance al ir a Google y volver. La contraseña nunca entra aquí.
   Ya con cuenta, el avance se guarda en la base (puerta_borrador_guarda) para seguirlo en otro aparato. */
const LLAVE = "nuvoor_puerta_1", A = {}, VISTAS = {}, ENT = {}, CAM = {};
const nuevoS = () => ({ v: 1, tema: "", parte: "portada", paso: 0, a: nuevoA({ via: "", cta: false, idOk: false, paOk: false, edOk: false, regOk: false, sinLocal: false, docs: {}, acepta: {}, correo: "", persona: "", tel: "", calle: "", colonia: "", cp: "", mes: 0, ano: 0, cod: "", region: "" }), busca: "", promo: false, vuelve: "", modo: "", cuenta: "", edita: "" });
let S = nuevoS(); const bienA = (a) => a && Array.isArray(a.giros) && !(a.sis && !SISTEMAS[a.sis]) && a.giros.every((g) => G[g]) && a.subs && Array.isArray(a.sirve);
const CAMPOS = ["sis", "giros", "subs", "nombre", "pais", "region", "ciudad", "iva8", "tasa", "idioma", "sirve", "otra", "via", "idOk", "paOk", "edOk", "regOk", "sinLocal", "docs", "acepta", "persona", "tel", "calle", "colonia", "cp", "mes", "ano", "cod", "correo"];
const avance = () => Object.fromEntries(CAMPOS.map((k) => [k, S.a[k]]));
function retoma(d) { if (!d || !bienA({ ...nuevoS().a, ...d })) return false; CAMPOS.forEach((k) => { if (d[k] !== undefined) S.a[k] = d[k]; }); return true; }
let tG; const pon = () => { try { if (S.parte === "alta" && !S.edita) sessionStorage.setItem(LLAVE, JSON.stringify({ paso: S.paso, a: avance() })); } catch (e) { } };
const guarda = () => { clearTimeout(tG); tG = setTimeout(pon, 150); }, olvida = () => { clearTimeout(tG); try { sessionStorage.removeItem(LLAVE); } catch (e) { } };
addEventListener("pagehide", pon);
const temaDe = () => { try { const t = localStorage.getItem("nuvoor_puerta_tema"); if (t) return t; } catch (e) { } return "claro"; };

/* idioma: «español|English|français»; el portugués va en pt.js */
const t3 = (s, i) => { const q = String(s).split("|"); return q[i] ?? (i === 3 ? PT[q[0]] : null) ?? q[0]; }, T = (s) => t3(s, S.a.idioma), TE = (s) => esc(T(s));
const LOC0 = ["es-MX", "en-CA", "fr-CA", "pt-BR"], LOC = LOC0, IDIOMAS = ["Español", "English", "Français", "Português"];
const locD = (a, i) => a.pais === "CA" ? LOC0[i === 2 ? 2 : 1] : PAISES[a.pais].mo[2];
const din = (v, a = S.a, i = a.idioma) => { const [, s, , , d = 2] = PAISES[a.pais].mo, x = v.toLocaleString(locD(a, i), { minimumFractionDigits: d, maximumFractionDigits: d }); return a.pais === "CA" && i === 2 ? x + " $" : s + (s.length > 1 ? " " : "") + x; };
const din0 = (v, a, i) => din(v, a, i).replace(/[.,]00(?=( \$)?$)/, ""), pct = (v, i = S.a.idioma) => v.toLocaleString(LOC0[i], { maximumFractionDigits: 3 }) + (i === 2 ? " %" : "%"), moneda = (a) => PAISES[a.pais].mo[0];
const regionN = (a, i = a.idioma) => !a.regOk && !a.ciudad ? "" : a.pais === "CA" ? t3(PROV[a.region][0], i) : a.region, sitio = (a) => [a.ciudad, regionN(a), a.pais === "MX" ? "" : t3(PAISES[a.pais].n, a.idioma)].filter(Boolean).join(", "), nombre = (a = S.a) => a.nombre || t3("Tu negocio|Your business|Votre commerce", a.idioma);
const DENTRO = ["ya incluido en el precio|already in the price|compris dans le prix", "se suma al final|added at the end|ajoutée à la fin"];
function impuesto(a, i = a.idioma) {
  if (a.pais === "CA") { if (!PROV[a.region]) return t3("Según tu provincia, se suma al final|By province, added at the end|Selon la province, ajoutée à la fin", i); const R = PROV[a.region][1], f = clase0(a), L = [R.hst ? NOMIMP.hst[i] + " " + pct(R.hst, i) : NOMIMP.gst[i] + " " + pct(5, i)]; if (R.pr && R.pr[1][f]) L.push(NOMIMP[R.pr[0]][i] + " " + pct(R.pr[1][f], i)); return L.join(" + ") + ", " + t3(DENTRO[1], i); }
  if (a.pais === "BR") return t3("Impuestos ya incluidos en el precio|Taxes already in the price|Taxes comprises dans le prix", i);
  const X = PAISES[a.pais].imp, [n, q] = tasaDe(a, clase0(a)); if (a.pais === "US" && !a.region) return t3("Según tu estado y ciudad, se suma al final|By state and city, added at the end|Selon l’État et la ville, ajoutée à la fin", i); return (q ? t3(n, i) + " " + pct(q, i) + ", " + t3(DENTRO[X[2] ? 0 : 1], i) : t3("Sin impuesto estatal|No state tax|Pas de taxe d’État", i));
}
const clase0 = (a) => a.sis === "imprenta" ? "g" : a.sis === "store" ? (a.giros[0] === "citas" ? "v" : "g") : "f";
const peso = (n, a) => a.lb ? [(n * 2.20462).toLocaleString(LOC[a.idioma], { maximumFractionDigits: 1, minimumFractionDigits: 1 }), "lb"] : [Number(n).toLocaleString(LOC[a.idioma], { minimumFractionDigits: 1, maximumFractionDigits: 1 }), "kg"];
const marca = (k, a) => { const e = E[k]; return e[2] === "w" ? peso(+e[4], a).join(" ") : e[4]; }, aparato = (k, a) => NN.aparato(E[k][2], E[k][3], marca(k, a));
const MODO = { w: "Se pesa|Weighed|Se pèse", c: "Se cuenta|Counted|Se compte", v: "Se mide en litros|Measured in litres|Se mesure en litres", m: "Se mide en metros|Measured in metres|Se mesure en mètres" };


/* ---- armazón ---- */
const giroN = (R, i = R.a.idioma) => R.sin ? (R.a.otra || t3(SISTEMAS[R.sis].l, i)) : R.giros.map((g) => g === "otra" && R.a.otra ? R.a.otra : t3(G[g].n, i)).join(" + ");
function pinta(arriba) {
  document.documentElement.dataset.tema = S.tema; document.documentElement.lang = LOC[S.a.idioma]; document.body.dataset.parte = S.parte;
  const foco = document.activeElement && document.activeElement.id; $("#main").innerHTML = VISTAS[S.parte](S.a, S.parte === "alta" ? arma(S.a) : null);
  if (foco && document.getElementById(foco)) document.getElementById(foco).focus({ preventScroll: true });
  if (arriba) { scrollTo(0, 0); const h = $("#main h1"); if (h) h.focus({ preventScroll: true }); } guarda();
}
let tT; const toast = (t) => { const e = $("#toast"); e.textContent = t; e.hidden = false; clearTimeout(tT); tT = setTimeout(() => { e.hidden = true; }, 2800); };
let antes = null; function hoja(t, sub, cuerpo, pie = "") { if ($("#velo").hidden) antes = document.activeElement; $("#hoja").className = "hoja mov-hoja"; $("#hoja").innerHTML = `<div class="hoja-c"><div class="crece"><h2 id="hT" tabindex="-1">${t}</h2>${sub ? `<small>${sub}</small>` : ""}</div><button type="button" class="ib" data-a="cierra" aria-label="${T("Cerrar|Close|Fermer")}">${ic("x")}</button></div><div class="hoja-b">${cuerpo}</div>${pie ? `<div class="hoja-p">${pie}</div>` : ""}`; $("#velo").hidden = false; $("#hT").focus({ preventScroll: true }); }
A.cierra = () => { if ($("#velo").hidden) return; $("#velo").hidden = true; if (antes && document.contains(antes)) antes.focus({ preventScroll: true }); };
A.tema = () => { S.tema = S.tema === "claro" ? "oscuro" : "claro"; try { localStorage.setItem("nuvoor_puerta_tema", S.tema); } catch (e) { } pinta(); };
/* mientras la base contesta: se apaga el botón y se dice qué pasa */
async function ocupa(id, texto, fn) { const b = document.getElementById(id), s = b && b.querySelector("span"), t = s && s.textContent; if (b) { if (b.dataset.va) return; b.dataset.va = 1; b.disabled = true; if (s) s.textContent = texto; } try { return await fn(); } finally { const c = document.getElementById(id); if (c && c === b) { delete c.dataset.va; c.disabled = false; if (s) s.textContent = t; } } }
const falla = (e) => { const m = String((e && e.message) || e || ""); return /failed to fetch|network|load failed/i.test(m) || navigator.onLine === false ? T("No hay conexión. Revisa tu internet e intenta otra vez.|No connection. Check your internet and try again.|Pas de connexion. Vérifiez votre accès internet et réessayez.") : esc(m) || T("No se pudo. Intenta otra vez.|It did not work. Try again.|Cela n’a pas fonctionné. Réessayez."); };
const error = (t) => hoja(T("No se pudo continuar|We could not continue|Impossible de continuer"), "", `<p>${t}</p>`, btn("cierra", T("Entendido|Got it|Compris"), { c: "pri" }));

/* ---- toques ---- */
document.addEventListener("click", (e) => { const t = e.target.closest("[data-a]"); if (t && !t.disabled) { A[t.dataset.a] && A[t.dataset.a](t.dataset.x, t.dataset.y); return; } if (e.target.id === "velo") A.cierra(); });
document.addEventListener("input", (e) => { const k = e.target.dataset.c; if (k && ENT[k]) { ENT[k](e.target, e.target.dataset.x); guarda(); } });
document.addEventListener("change", (e) => { const k = e.target.dataset.c; if (k && CAM[k]) CAM[k](e.target, e.target.dataset.x); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") A.cierra(); if (e.key === "Tab" && !$("#velo").hidden) { const F = $$("#hoja button,#hoja input,#hoja select,#hoja a").filter((x) => !x.disabled), d = document.activeElement; if (!F.length) return; if (e.shiftKey && (d === F[0] || d.id === "hT")) { e.preventDefault(); F[F.length - 1].focus(); } else if (!e.shiftKey && d === F[F.length - 1]) { e.preventDefault(); F[0].focus(); } } });
