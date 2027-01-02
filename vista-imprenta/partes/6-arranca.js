/* ================= EVENTOS Y ARRANQUE ================= */
const ENVIA = { cancela: (f) => enviaCancela(f), devuelve: (f) => enviaDevuelve(f), nota: (f) => { const t = f.t.value.trim(); if (t) anota(f.dataset.x, t); }, alerta: (f) => { const t = f.t.value.trim(); if (!t) return toast("Escribe el aviso"); adm1(f.dataset.x, { alerta: t, alertaFecha: N.hoy() + " " + N.hora(), alertaPor: N.yo().nombre || "Administración" }, "El taller ya lo ve"); }, };
Object.assign(ENVIA, ENV2);
document.addEventListener("click", (e) => { const b = e.target.closest("[data-a]"); if (!b || b.disabled) { if (e.target.id === "velo") cierraHoja(); return; } if (b.tagName === "BUTTON") e.preventDefault(); const f = A[b.dataset.a]; if (f) f(b.dataset.x, b.dataset.y, b); });
document.addEventListener("input", (e) => { const i = e.target.closest("[data-c]"); if (i && !["checkbox", "file", "radio"].includes(i.type) && i.tagName !== "SELECT") { const f = CAMBIA[i.dataset.c]; if (f) f(i); } });
document.addEventListener("change", (e) => { const i = e.target.closest("[data-c]"); if (!i) return; const f = CAMBIA[i.dataset.c]; if (!f) return; if (["checkbox", "file", "radio"].includes(i.type) || i.tagName === "SELECT") f(i); else if (f.fin) f.fin(i); });
document.addEventListener("submit", (e) => { const f = e.target.closest("[data-s]"); if (f) { e.preventDefault(); ENVIA[f.dataset.s](f); } });
document.addEventListener("focusin", (e) => { if (e.target.matches('.masmen input,.medidas input')) e.target.select(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { if (!$("#velo").hidden) cierraHoja(); else if (!$("#flujo").hidden) { const c = $("#flujo .cierra"); if (c) c.click(); } } });
let an = innerWidth < 900; addEventListener("resize", () => { const a = innerWidth < 900; if (a !== an) { an = a; if ($("#flujo").hidden) pinta(); } });

/* mientras se usa esta vista, el bloqueo por inactividad del cotizador no corre */
["pointerdown", "keydown", "wheel", "touchstart"].forEach((e) => document.addEventListener(e, () => B.toca(), { passive: true, capture: true }));
/* ---- subir a la nube: se avisa sólo si no se pudo ---- */
N.alGuardar.folio = (antes, f) => { if (ui.p && ui.p.f === antes) { ui.p.f = f; if ($("#flujo").hidden) pinta(); } toast("El folio " + antes + " ya era de otra cotización. Ésta quedó como " + f + "."); };
N.alGuardar.cambio = (m) => { toast(m); pinta(); };
N.alGuardar.falla = (g, m) => { B.abre({ sigue: true }); pregunta("No se guardó en la nube", esc(m) + " Tu cotización " + g.folio + " sigue aquí mientras no cierres la aplicación.", "Reintentar", () => N.reintenta(), "Después"); };
addEventListener("online", () => N.reintenta());
addEventListener("beforeunload", (e) => { if (Object.keys(N.porSubir).length) { e.preventDefault(); e.returnValue = ""; } });
/* ---- quien la abre (puente.js) dice a dónde llegar ---- */
function llega(q, ya) { if (q.recorrido) setTimeout(() => { if (ui.dentro && $("#flujo").hidden) A.tour(); }, 900); if (q.sigue) return; quitaAviso(); tema(); huecos(); N.fotoTodo(); if (q.vista && LISTAS.includes(q.vista)) { if (!$("#flujo").hidden && C) { return; } ui.dentro = false; ui.hist = []; va(q.vista, q.p); B.traeCambios(); return; }
  if (q.cot) { const g = N.de(q.cot); if (g) { ui.dentro = false; $("#main").innerHTML = ""; const c = N.edita(g); if (!c.items || !c.items.length) { c.items = [M.itemDeCot(c)]; c.itemId = c.items[0].id; c.iAct = 0; } return abreCot(c, "revisa"); } }
  if (!N.ve("cot")) { ui.dentro = false; ui.hist = []; return va(N.ve("dis") ? "diseno" : "taller"); }
  if (!ya || q.nueva) { ui.dentro = false; $("#main").innerHTML = ""; menu(); A.cotizar(); } }
function huecos() { const h = B.huecos(); ["t", "r", "b", "l"].forEach((k, i) => document.documentElement.style.setProperty("--hueco-" + k, h[i])); }
addEventListener("resize", huecos);
M.svDefs(); N.carga(); tema(); huecos();
window.IM = { cos: { suyoC, hoyC, ivaC, itemC, calculaC, desarmaC, muestraC, negocioC, realC, palancaC, idC, moC, hay: () => !!cgApp }, N, A, ui, pinta, va, ojillosEn, anunciosDe, get pz() { return PQ; } };
llega(B.lista({ llega, toast, recorrido: () => { if ($("#flujo").hidden) A.tour(); }, pendiente: (f) => !!N.porSubir[f], porSubir: (f) => { N.porSubir[f] = 2; }, cambio: () => { N.fotoTodo(); const f = document.activeElement; if (ui.dentro && !haciendo && !(cgApp && cgApp.ocupada()) && $("#flujo").hidden && $("#velo").hidden && !(f && /^(INPUT|TEXTAREA)$/.test(f.tagName) && f.type !== "checkbox" && f.value)) pinta(); } }));
})();
