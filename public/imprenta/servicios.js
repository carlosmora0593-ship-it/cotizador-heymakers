/* Servicios propios y servicios que no se ocupan .
   Un servicio propio es una sección más del catálogo, con sus trabajos adentro, y usa las mismas cuentas del motor.
   Quitar no borra: guarda una marca. Así lo cotizado se sigue leyendo igual y se puede regresar. */
window.NISV = (function () {
  "use strict";
  const M = window.NIM, n = (v) => +v || 0, cp = (x) => JSON.parse(JSON.stringify(x)), N = () => window.NI, S = () => window.NI.S;
  let k0 = 0; const uid = () => Date.now().toString(36) + (++k0).toString(36) + Math.random().toString(36).slice(2, 5);
  const C = () => M.svCat(), sec = (id) => C().secciones.find((s) => s.id === id), prod = (id) => M.svProd(id);
  const visP = (pid) => { const p = prod(pid); return !!p && !p.off && !p.del; };
  const prods = (s) => (s.prods || []).filter(visP), vis = (s) => !s.off && !s.del && prods(s).length > 0;
  /* lo que se ofrece al cotizar, y lo que se quitó y se puede regresar */
  const activos = () => C().secciones.filter(vis);
  const quitados = () => C().secciones.filter((s) => !s.del && (s.prods || []).length).flatMap((s) => (s.off ? [{ t: "s", id: s.id, nom: s.nom, de: "" }] : []).concat(s.off ? [] : s.prods.filter((p) => { const x = prod(p); return x && x.off && !x.del; }).map((p) => ({ t: "p", id: p, nom: prod(p).nom, de: s.nom }))));
  const raiz = (pid) => { const p = prod(pid); return p && p.propia ? p.base || "" : pid; };
  const secRaiz = (pid) => { const s = sec(M.svSecDe(pid)); return s && s.propia ? (raiz(pid) ? M.svSecDe(raiz(pid)) : s.de || "") : s ? s.id : ""; };

  /* ---- las cinco formas de cobrar que ya tiene la app ---- */
  const FORMAS = [
    { id: "m2", nom: "Por metro cuadrado", ej: "Lonas, vinil, telas. Pones la medida y sale el precio.", uni: "m²", cob: "m2" },
    { id: "ml", nom: "Por metro lineal", ej: "Película o papel en rollo, corte por metro.", uni: "metro", cob: "ml" },
    { id: "hoja", nom: "Por hoja", ej: "Copias, tabloides, hojas de stickers.", uni: "hoja", cob: "hoja" },
    { id: "pieza", nom: "Por pieza", ej: "Estructuras, cajas, letreros con precio fijo.", uni: "pieza", cob: "pieza" },
    { id: "min", nom: "Por minuto de máquina", ej: "Láser, router, impresión 3D.", uni: "minuto", cob: "pieza" }];
  const formaDe = (pr) => { const g = (pr.grupos || []).find((x) => x.modo === "base"), o = g && (g.ops || [])[0]; return o && o.uni === "min" ? "min" : (o && o.cobro) || pr.cobro; };
  const uniDe = (pr, o) => (o && o.uni ? (o.uni === "min" ? "minuto" : o.uni) : { m2: "m²", ml: "metro", hoja: "hoja", pieza: "pieza" }[(o && o.cobro) || pr.cobro]);
  /* opciones que se le pueden poner a un trabajo que empieza de cero */
  const EXTRAS = [
    { id: "lam", nom: "Laminado", f: ["m2"], g: { nom: "Laminado", modo: "porM2", ops: [["no", "Sin laminar", 0, 0], ["bri", "Brillante", 45, 18], ["mat", "Mate", 48, 19]] } },
    { id: "bast", nom: "Bastilla", f: ["m2"], g: { nom: "Bastilla", modo: "perim", ops: [["no", "Sin bastilla", 0, 0], ["todo", "Todo el contorno", 14, 4]] } },
    { id: "ojillos", nom: "Ojillos", f: ["m2"], g: { nom: "Ojillos", tipo: "num", por: "unidad", p: 4, c: 1.2, uni: "ojillos" } },
    { id: "caras", nom: "Una o dos caras", f: ["hoja", "pieza"], g: { nom: "Caras", modo: "x", ops: [["una", "Una cara", 1], ["dos", "Las dos caras", 1.8]] } },
    { id: "corte", nom: "Corte", f: ["hoja", "ml", "pieza"], g: { nom: "Corte", modo: "porUnidad", ops: [["no", "Sin corte", 0, 0], ["recto", "Corte recto", 3, 1], ["cont", "Corte de contorno", 6, 2]] } },
    { id: "mat", nom: "Material aparte", f: ["pieza", "min"], g: { nom: "Material", modo: "porUnidad", ops: [["cli", "Lo trae el cliente", 0, 0], ["mio", "Lo pongo yo", 20, 9]] } },
    { id: "mont", nom: "Preparación", f: ["min", "pieza", "hoja"], g: { nom: "Preparación", modo: "pedido", ops: [["nor", "Normal", 50, 15], ["esp", "Trabajo especial", 150, 50]] } },
    { id: "inst", nom: "Instalación", f: ["m2", "ml", "pieza"], g: { nom: "Instalación", modo: "pedido", ops: [["no", "Sin instalar", 0, 0], ["si", "Con instalación", 350, 150]] } }];
  function grupoX(e) { const g = cp(e.g); g.id = "x" + e.id; if (g.ops) g.ops = g.ops.map((o) => ({ id: o[0], nom: o[1], p: o[2], c: o[3] || 0 })); if (g.tipo === "num") g.def = 0; g.mio = e.id; return g; }

  /* ---- hacer un trabajo ---- */
  /* copia: mismas opciones, medidas, mínimos e inventario; desde ahí sus precios ya son aparte */
  function copia(src) { const p = prod(src), q = cp(p); q.base = raiz(src) || ""; if (p.propia && p.dib) q.dib = p.dib; q.propia = true; delete q.id; delete q.off; delete q.del; const tr = M.svTramoDe ? M.svTramoDe(src) : ""; if (tr) q.tramo = tr;
    q.grupos = (q.grupos || []).filter((g) => !g.del); q.grupos.forEach((g) => { const o0 = (p.grupos || []).find((x) => x.id === g.id), inv = M.svInvDe(src, o0); if (inv) g.inv = inv; if (g.ops) g.ops = g.ops.filter((o) => !o.del).map((o) => { delete o.p0; return o; }); }); return q; }
  function nuevo(f, nom) { const F = FORMAS.find((x) => x.id === f), q = { nom: nom || "", propia: true, base: "", cobro: F.cob, sat: f === "m2" ? "82121505" : "82121500", def: { q: 1 }, grupos: [] };
    if (f === "m2") Object.assign(q, { medida: "m", orilla: .02, sep: .01, minPieza: 0, rollos: [1.0, 1.5], def: { w: 1, h: 1, q: 1 } }); if (f === "hoja") Object.assign(q, { hojaCm: [33, 48.3], rapidos: [10, 25, 50, 100], def: { q: 10 } }); if (f === "ml") Object.assign(q, { rapidos: [1, 3, 5, 10] }); if (f === "pieza" || f === "min") q.rapidos = [1, 5, 10, 25];
    if (f === "min") q.grupos = [{ id: "maq", nom: "Máquina", modo: "base", esMaq: true, ops: [] }, { id: "min", nom: "Minutos por pieza", tipo: "num", por: "base", uni: "min", paso: .5, def: 3 }]; else q.grupos = [{ id: "mat", nom: f === "pieza" ? "Tipo" : "Material", modo: "base", ops: [] }].concat(f === "m2" ? [{ id: "rollo", nom: "Ancho de rollo", modo: "rollo" }] : []);
    return q; }
  const grupoB = (pr) => (pr.grupos || []).find((g) => g.modo === "base");

  /* ---- guardar ---- */
  function pon(pr) { const id = "pv" + uid(); pr.id = id; const ls = {}; const g = grupoB(pr); (g ? g.ops : []).forEach((o) => { if (o._l) { ls[o.id] = o._l; delete o._l; } o.p = Math.round(n(o.p) * 100) / 100; o.c = Math.round(n(o.c) * 100) / 100; }); C().productos[id] = pr;
    if (window.NIP && S() && S().cat.listas) S().cat.listas.forEach((l) => { (g ? g.ops : []).forEach((o) => { const v = ls[o.id] && ls[o.id][l.id]; if (n(v) > 0) l.px["s:" + id + ":" + o.id] = Math.round(n(v) * 100) / 100; }); }); return id; }
  function crea(d, L) { const c = C(), s = { id: "sv" + uid(), nom: d.nom, sub: d.sub || "", det: d.det || "", dib: d.dib || "lona", de: d.de || "", propia: true, prods: L.map(pon) }, i = c.secciones.findIndex((x) => x.id === d.de); c.secciones.splice(i >= 0 ? i + 1 : c.secciones.length, 0, s); return s; }
  const agrega = (sid, L) => { const s = sec(sid); s.prods = s.prods.concat(L.map(pon)); return s; };

  /* ---- quitar, regresar y borrar ---- */
  const usos = (pids) => { let k = 0; (S().guardadas || []).forEach((g) => { if (N().itemsDe(g).some((it) => it.svc && pids.includes(it.svc.pid))) k++; }); return k; };
  const solo = (t, id) => { const L = activos(); return t === "s" ? L.length === 1 && L[0].id === id : L.length === 1 && prods(L[0]).length === 1 && prods(L[0])[0] === id; };
  function quita(t, id) { if (solo(t, id)) return false; if (t === "s") sec(id).off = true; else { prod(id).off = true; } return true; }
  function regresa(t, id) { if (t === "s") { const s = sec(id); delete s.off; if (!prods(s).length) s.prods.forEach((p) => { if (!prod(p).del) delete prod(p).off; }); } else { delete prod(id).off; const s = sec(M.svSecDe(id)); if (s) delete s.off; } }
  function limpiaPx(pid) { const k = "s:" + pid + ":"; const q = (o) => o && Object.keys(o).forEach((x) => { if (x.indexOf(k) === 0) delete o[x]; }); (S().cat.listas || []).forEach((l) => q(l.px)); (S().clientes || []).forEach((c) => q(c.pactos)); }
  /* sólo los propios se borran; si ya se cotizó con ellos, se guarda su ficha para que esos pedidos se lean igual */
  function borra(t, id) { const c = C(), s = t === "s" ? sec(id) : sec(M.svSecDe(id)), L = t === "s" ? s.prods.slice() : [id]; if (!s || !s.propia && !prod(id).propia) return; L.forEach((p) => { if (usos([p])) { prod(p).del = true; delete prod(p).off; } else { limpiaPx(p); delete c.productos[p]; s.prods = s.prods.filter((x) => x !== p); } }); if (!s.prods.some((p) => !prod(p).del) && s.propia) { if (s.prods.length) s.del = true; else c.secciones = c.secciones.filter((x) => x !== s); } }

  return { sec, prods, activos, quitados, raiz, secRaiz, FORMAS, formaDe, uniDe, EXTRAS, grupoX, copia, nuevo, grupoB, crea, agrega, usos, solo, quita, regresa, borra };
})();
