/* ================= OJILLOS =================
   Regla de Carlos: siempre van a las esquinas. Primero las cuatro esquinas; lo que sobra se reparte
   parejo: cada ojillo que sigue parte el lado donde más separados quedan (arriba y abajo van en pares). */
function ojillosEn(w, h, k) { const E = [[0, 0], [w, 0], [0, h], [w, h]]; k = Math.max(0, Math.round(k)); if (k <= 4) return E.slice(0, k); const L = w >= h ? [["ar", w, 0], ["ab", w, 0], ["iz", h, 0], ["de", h, 0]] : [["iz", h, 0], ["de", h, 0], ["ar", w, 0], ["ab", w, 0]]; for (let i = 4; i < k; i++) { let m = L[0]; L.forEach((l) => { if (l[1] / (l[2] + 1) > m[1] / (m[2] + 1) + 1e-9) m = l; }); m[2]++; } const P = E.slice(); L.forEach(([q, t, c]) => { for (let i = 1; i <= c; i++) { const d = t * i / (c + 1); P.push(q === "ar" ? [d, 0] : q === "ab" ? [d, h] : q === "iz" ? [0, d] : [w, d]); } }); return P; }
function ojillosTxt(w, h, k) { k = Math.round(n(k)); if (!k) return ""; if (k < 4) return "Con 4 se amarran todas las esquinas"; if (k === 4) return "Uno en cada esquina"; const P = ojillosEn(w, h, k), ar = P.filter((p) => p[1] === 0).length, iz = P.filter((p) => p[0] === 0).length, cm = (t, c) => nf(t / (c - 1) * 100, 0) + " cm"; return "4 en las esquinas y " + (k - 4) + (k === 5 ? " en los lados" : " repartidos") + ": arriba cada " + cm(w, ar) + ", a los lados cada " + cm(h, iz); }

/* ================= PUBLICIDAD =================
   La misma regla de la app: cada anuncio dice en cuál espacio sale (cotizador, bloqueo o ambos), a qué giros
   y a qué estados. Los propios de Nuvoor sólo rellenan cuando ese espacio no tiene nada vendido. Una vista
   por anuncio y por sesión, contada cuando se ve al menos la mitad; el clic se cuenta aparte. */
const vistosA = {}; let ojoA = null;
const vaConmigo = (a) => !((a.giros || []).length && !a.giros.includes("taller")) && !((a.estados || []).length && !a.estados.includes(S.P.empresa.estado || ""));
function anunciosDe(donde) { const q = (S.anuncios || []).filter((a) => a && a.img && vaConmigo(a) && [donde, "ambos"].includes(a.lugar || "cotizador")), v = q.filter((a) => !a.interna); return v.length ? v : q; }
function marcaA(a, t) { if (!a) return; if (t === "vista") { if (vistosA[a.id]) return; vistosA[a.id] = 1; } S.anunC = S.anunC || {}; const c = (S.anunC[a.id] = S.anunC[a.id] || { v: 0, c: 0 }); c[t === "vista" ? "v" : "c"]++; guarda(); }
function ojo(el, a, listo) { if (ojoA) ojoA.disconnect(); if (!el || !a) return; ojoA = new IntersectionObserver((E) => { if (!document.hidden && listo() && E.some((x) => x.isIntersecting && x.intersectionRatio >= .5)) marcaA(a, "vista"); }, { threshold: .5 }); ojoA.observe(el); }
const pieza = (a, lug) => { const t = a.enlace ? "button" : "div"; return "<" + t + ' class="anu-p"' + (a.enlace ? ' data-a="anu-ve" data-x="' + a.id + '" data-y="' + lug + '"' : "") + '><span class="anu-i" role="img" aria-label="' + esc(a.alt || a.titulo) + '">' + D.anuncio(a.img) + '</span><span class="anu-t"><small>' + esc(a.de) + "</small><b>" + esc(a.titulo) + "</b>" + (a.enlace ? "<em>Conocer más " + ic("ve") + "</em>" : "") + "</span></" + t + ">"; };
const anuncioHoy = () => { const Q = anunciosDe("cotizador"); if (!Q.length) return ""; const i = (ui.anu || 0) % Q.length; return '<aside class="anu entra" id="anuH" aria-label="Publicidad">' + dentroA(Q, i) + "</aside>"; };
const dentroA = (Q, i) => '<div class="anu-c"><span class="anu-s">Publicidad</span>' + (Q.length > 1 ? '<span class="mini">' + (i + 1) + " de " + Q.length + '</span><button class="redondo chico" data-a="anu-m" data-x="-1" aria-label="Anuncio anterior">' + ic("atras") + '</button><button class="redondo chico" data-a="anu-m" data-x="1" aria-label="Anuncio siguiente"><span style="display:grid;transform:scaleX(-1)">' + ic("atras") + "</span></button>" : "") + "</div>" + pieza(Q[i], "h");
function ojoHoy() { const Q = anunciosDe("cotizador"); if ($("#anuH")) ojo($("#anuH"), Q[(ui.anu || 0) % Q.length], () => ui.vista === "hoy" && $("#flujo").hidden); }
A["anu-m"] = (x) => { const Q = anunciosDe("cotizador"); ui.anu = ((ui.anu || 0) + +x + Q.length) % Q.length; const c = $("#anuH"); c.innerHTML = dentroA(Q, ui.anu); if (suave()) c.lastChild.animate([{ opacity: 0, transform: "translateX(" + (x > 0 ? 24 : -24) + "px)" }, { opacity: 1, transform: "none" }], { duration: 300, easing: "ease-out" }); ojoHoy(); };
A["anu-ve"] = (x, y) => { const a = S.anuncios.find((k) => k.id === x); marcaA(a, "clic"); if (y === "b") return toast("Aquí se abre la página de " + a.de.replace(" (ejemplo)", "")); const c = S.anunC[a.id]; hoja(hojaCab(esc(a.de)) + '<p class="sub" style="margin:0">En tu app aquí se abre la página del anunciante. Es un anuncio inventado para la demo.</p><div class="datos4" style="grid-template-columns:1fr 1fr"><div class="dato"><small>Veces visto</small><div class="num">' + c.v + '</div></div><div class="dato"><small>Clics</small><div class="num">' + c.c + '</div></div></div><div class="hoja-pie">' + btn("cierra", "Listo", { c: "pri" }) + "</div>", { t: "Anuncio" }); };
VISTAS.hoy.luego = ojoHoy;

/* ================= DÍA Y NOCHE ================= */
function tema() { const c = S.tema === "claro"; document.documentElement.dataset.tema = c ? "claro" : "oscuro"; const _f = $("#crmMarco"); if (_f && _f.contentWindow) _f.contentWindow.postMessage({ im: "tema", tema: S.tema }, "*"); const m = $('meta[name="theme-color"]'); if (m) m.content = c ? "#f2f6fb" : "#0a0e1a"; $$("[data-tema-i]").forEach((e) => { if (!e.firstChild) e.innerHTML = DN; e.setAttribute("aria-label", c ? "Está en modo día. Cambiar a modo noche" : "Está en modo noche. Cambiar a modo día"); e.title = c ? "Pasar a noche" : "Pasar a día"; }); }
const DN = '<i class="dn-s">' + ic("sol") + '<b>Día</b></i><i class="dn-l">' + ic("luna") + "<b>Noche</b></i>";
A.tema = (x) => { S.tema = x || (S.tema === "claro" ? "oscuro" : "claro"); guarda(); tema(); if (ui.vista === "ajustes") pinta(); };


A.bloquea = () => { if (!$("#velo").hidden) cierraHoja(); B.bloquea(); };
const NE = { situa: () => ({ k: "" }) }, ajustesClaves = () => "";
const ajustesTema = () => '<section class="tarjeta entra"><h2 style="margin-bottom:10px">Apariencia</h2><div class="chips">' + chip("tema", "claro", "Día", S.tema === "claro") + chip("tema", "oscuro", "Noche", S.tema !== "claro") + "</div></section>";
const filaPin = () => "";

/* ================= EL DIBUJO SE ENCOGE AL BAJAR =================
   En el teléfono, la vista previa se queda arriba pero se hace chica, con fondo sólido, para que no tape los títulos. */
function encoge(c) { const e = c && c.querySelector(".estudio.con-art .escenario:not(.fija-no)"); if (!e) return; if (innerWidth >= 700) { e.style.height = e.style.marginBottom = ""; return; } if (!e._h || e._w !== innerWidth) { e.style.height = e.style.marginBottom = ""; e._h = e.offsetHeight; e._w = innerWidth; } const m = Math.max(132, Math.round(e._h * .5)), h = Math.max(m, e._h - Math.max(0, c.scrollTop - 6)); e.style.height = h + "px"; e.style.marginBottom = e._h - h + "px"; const v = e.querySelector("svg.pz3"), ch = h < e._h * .72; e.classList.toggle("baja", ch); if (v) { v._v = v._v || v.getAttribute("viewBox"); v.setAttribute("viewBox", ch ? "24 14 384 240" : v._v); v.classList.toggle("chico", ch); } }
document.addEventListener("scroll", (e) => { if (e.target.classList && e.target.classList.contains("flujo-cuerpo")) encoge(e.target); }, true);
