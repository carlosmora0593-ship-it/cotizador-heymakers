/* Precios fijos: listas (Público, Maquila, Preferencial y las que se creen), precios pactados por cliente
   y precio puesto a mano al cotizar. Se guardan en el catálogo (listas), en la ficha del cliente (lista, pactos)
   y en la cotización (px, pf, cong): las cuentas del cotizador (calc y svCalc) los leen de ahí.
   Orden: a mano > pactado con el cliente > lista del cliente > público con mayoreo. */
(function () {
  "use strict";
  const N = () => window.NI, M = () => window.NIM, S = () => window.NI.S, n = (x) => +x || 0, r2 = (x) => Math.round((+x || 0) * 100) / 100;
  const cp = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));

  /* ---- claves: a:artículo · t:técnica[:tamaño] · s:servicio:opción · p:pieza terminada ---- */
  const kArt = (id) => "a:" + id, kSvc = (pid, op) => "s:" + pid + ":" + op;
  const kPieza = (it) => "p:" + it.articuloId + "|" + (it.apps || []).map((a) => [a.tecnicaId, a.ubic, n(a.ancho) + "x" + n(a.alto), n(a.tintas) || 1].join("@")).sort().join(";");
  const opDe = (pid, st) => { const pr = M().svProd(pid); if (!pr) return null; if (pr.rigido) { const g = (pr.grupos || []).find((x) => x.modo === "base"), L = g ? M().svOpsVis(g, st, pr) : []; return L.find((o) => o.id === st.sel[g.id]) || L[0] || null; } return M().svBaseDe(pr, st).base; };
  const cobroDe = (pid, o) => (o && o.cobro) || M().svProd(pid).cobro;
  const UN = { m2: "m²", ml: "metro lineal", hoja: "hoja", pieza: "pieza" };
  function unidad(k) { const p = k.split(":"); if (p[0] === "s") { const o = ops(p[1]).find((x) => String(x.id) === p[2]); if (o && o.uni === "min") return "minuto"; if (o && o.uni) return o.uni + (o.uni === "cm" ? " de alto" : ""); } return p[0] === "a" ? "pieza" : p[0] === "t" ? "impresión" : p[0] === "p" ? "pieza terminada" : UN[M().svProd(p[1]).rigido ? "m2" : cobroDe(p[1], ops(p[1]).find((o) => String(o.id) === p[2]))] || "pieza"; }
  const ops = (pid) => (M().svProd(pid).grupos || []).filter((g) => g.modo === "base").flatMap((g) => g.ops || []);
  function publico(k) { const p = k.split(":"); if (p[0] === "a") { const a = S().cat.articulos.find((x) => x.id === p[1]); return a ? n(a.precio) : null; } if (p[0] === "s") { const o = ops(p[1]).find((x) => String(x.id) === p[2]); return o ? n(o.p) : null; } return null; }
  function nombre(k) {
    const p = k.split(":"), c = S().cat;
    if (p[0] === "a") return (c.articulos.find((x) => x.id === p[1]) || {}).nombre || "Artículo";
    if (p[0] === "t") { const t = c.tecnicas.find((x) => x.id === p[1]), z = p[2] && c.tamanos.find((x) => x.id === p[2]); return ((t || {}).nombre || "Impresión") + (z ? " · " + z.nombre : ""); }
    if (p[0] === "s") { const pr = M().svProd(p[1]), o = ops(p[1]).find((x) => String(x.id) === p[2]); return pr.nom + (o ? " · " + o.nom : ""); }
    const [aid, ap] = k.slice(2).split("|"); return ((c.articulos.find((x) => x.id === aid) || {}).nombre || "Pieza") + (ap ? " con " + ap.split(";").map((x) => { const q = x.split("@"); return ((c.tecnicas.find((t) => t.id === q[0]) || {}).nombre || "") + " en " + q[1].toLowerCase() + " (" + q[2].replace("x", " × ") + " cm)"; }).join(" y ") : "");
  }

  /* ---- listas ---- */
  function asegura(s) { s = s || S(); if (s && s.cat && !s.cat.listas) { s.cat.listas = [{ id: "maq", nom: "Maquila", px: {} }, { id: "pref", nom: "Preferencial", px: {} }]; s.cat.histPrecios = s.cat.histPrecios || []; } }
  const listas = () => [{ id: "pub", nom: "Público", px: {}, base: true }].concat(S().cat.listas || []);
  const lista = (id) => listas().find((l) => l.id === id) || listas()[0];
  const cliente = (q) => S().clientes.find((c) => c.id === q.clienteId);
  const listaDe = (q) => (q.lista ? lista(q.lista) : lista((cliente(q) || {}).lista || "pub"));

  /* ---- resolver ---- */
  function busca(q, ks) { const c = cliente(q), L = listaDe(q); for (const k of ks) { const e = c && c.pactos && c.pactos[k]; if (e && e.v != null) return { v: n(e.v), de: "cliente", k }; } if (!L.base) for (const k of ks) if (L.px[k] != null && L.px[k] !== "") return { v: n(L.px[k]), de: "lista", l: L.nom, k }; return null; }
  function uno(q, it, llena) {
    if (it.modo === "impresion") {
      if (!it.svc || !it.svc.st) return; const { pid, st } = it.svc; if (!llena) { delete st.cong; if (st.rmat) delete st.rmat.cong; } const o = opDe(pid, st); if (!o) return; const k = String(o.id), v0 = st.px || {};
      if (st.pf && st.pf.m === "unidad" && st.pf.op !== k) { it._pfFue = 1; delete st.pf; }
      if (llena) M().svCongela(pid, st); if (llena && v0[k]) return; st.px = llena ? v0 : {}; st.px[k] = busca(q, [kSvc(pid, k)]) || { v: n(o.p), de: "pub" }; return;
    }
    const a = it.px || {}, px = llena ? a : {}; if (!px.tec || !llena) px.tec = llena && a.tec ? a.tec : {};
    const kp = kPieza(it); if (!llena || px.kp !== kp) { const e = it.articuloId && (it.apps || []).length ? busca(q, [kp]) : null; if (e && e.de === "cliente") px.pieza = e; else delete px.pieza; px.kp = kp; }
    if (it.articuloId && !(llena && px.prenda && px.aid === it.articuloId)) { px.prenda = busca(q, [kArt(it.articuloId)]) || { v: n(it.precioArt), de: "pub" }; px.aid = it.articuloId; }
    (it.apps || []).forEach((p) => { const m = [p.tecnicaId, p.tamanoId || "", n(p.ancho), n(p.alto)].join("|"); if (llena && px.tec[p.id] && px.tec[p.id].m === m) return; const e = busca(q, (p.tamanoId ? ["t:" + p.tecnicaId + ":" + p.tamanoId] : []).concat(["t:" + p.tecnicaId])) || { v: null, de: "pub" }; e.m = m; px.tec[p.id] = e; });
    it.px = px;
  }
  function resuelve(q) { if (!q || !S() || !S().cat.listas) return; if (!q.cong) delete q.aj;  const its = q.items && q.items.length ? q.items : null; uno(q, q, !!q.cong); if (its) its.forEach((it, i) => { if (it.id === q.itemId || i === q.iAct) { it.px = q.px; it.pf = q.pf; if (q.modo === "impresion") it.svc = q.svc; } else uno(q, it, !!q.cong); }); }
  /* una cotización guardada se queda con sus precios aunque después cambien el catálogo o las listas */
  function congela(g) { const its = g.items && g.items.length ? g.items : [g]; its.forEach((it) => uno(g, it, true)); if (its[0] !== g) { const it = its.find((x) => x.id === g.itemId) || its[0]; g.px = it.px; g.pf = it.pf; if (it.svc) g.svc = it.svc; } g.cong = true; if (M().ajFoto) g.aj = M().ajFoto(g); }

  /* ---- de dónde sale el precio de un concepto ---- */
  function origen(q, it) {
    const L = listaDe(q), f = [], pub = []; let nivel = "pub";
    const pone = (e) => { if (e.de === "cliente") nivel = "cliente"; else if (e.de === "lista" && nivel !== "cliente") nivel = "lista"; };
    if (it.modo === "impresion") { if (!it.svc) return { nivel, f, pub, L }; const st = it.svc.st, o = opDe(it.svc.pid, st), e = o && (st.px || {})[String(o.id)]; if (st.pf) return { nivel: "mano", pf: st.pf, f, pub, L }; if (e && e.de !== "pub") pone(e); else if (!L.base) pub.push(M().svProd(it.svc.pid).nom + (o ? " " + o.nom : "")); return { nivel, f, pub, L, l: e && e.l }; }
    if (it.pf) { if (it.pf.m !== "prenda") return { nivel: "mano", pf: it.pf, f, pub, L }; nivel = "mano"; }
    const px = it.px || {}; if (px.pieza && !it.pf) return { nivel: "cliente", f, pub, L };
    let l = ""; if (px.prenda) { if (px.prenda.de !== "pub") { pone(px.prenda); l = px.prenda.l; } else if (!it.pf && !L.base && n(px.prenda.v)) pub.push("la prenda"); }
    Object.keys(px.tec || {}).filter((id) => (it.apps || []).some((a) => a.id === id)).forEach((id) => { const e = px.tec[id]; if (e.de !== "pub") { if (nivel !== "mano") pone(e); l = l || e.l; } else if (!L.base) { const a = it.apps.find((x) => x.id === id); pub.push("la impresión en " + a.ubic.toLowerCase()); } });
    return { nivel, pf: it.pf, f, pub, L, l: l || undefined };
  }
  const de = (x) => (/^preferencial$/i.test(x) ? "Precio preferencial" : /^maquila$/i.test(x) ? "Precio de maquila" : "Lista " + x);
  function etiqueta(o) { return o.nivel === "mano" ? "Precio puesto a mano" : o.nivel === "cliente" ? "Precio fijo del cliente" : o.nivel === "lista" ? de(o.l || o.L.nom) : "Precio público"; }

  /* ---- permiso y registro ---- */
  const puede = () => N().rol() === "admin" || (N().rol() === "ventas" && !!S().P.ventasPrecios);
  const admin = () => N().rol() === "admin";
  function apunta(q, x) { const e = Object.assign({ id: N().uid(), f: N().hoy(), h: N().hora(), quien: N().yo().nombre }, x); if (q) (q.preciosLog = q.preciosLog || []).push(e); else (S().cat.histPrecios = S().cat.histPrecios || []).unshift(e); return e; }

  /* m: pieza | prenda | unidad | total · alcance: cot | cliente | catalogo */
  function aplica(q, m, v, alcance) {
    if (!puede()) return { error: "Sólo el administrador puede cambiar precios" };
    v = r2(v); if (!(v >= 0) || v === 0) return { error: "Escribe un precio mayor a cero" };
    if (alcance !== "cot" && !admin()) return { error: "Los precios fijos y el catálogo sólo los cambia el administrador" };
    const c = cliente(q), svc = q.modo === "impresion", o = svc && opDe(q.svc.pid, q.svc.st), a = actual(q, m); if (svc && m !== "total") m = "unidad"; if (alcance === "cliente" && !c) return { error: "Primero escoge un cliente registrado" };
    if ((m === "total" && alcance !== "cot") || (m === "pieza" && alcance === "catalogo")) return { error: "Ese cambio sólo aplica a esta cotización" };
    const k = svc ? kSvc(q.svc.pid, String(o.id)) : m === "prenda" ? kArt(q.articuloId) : kPieza(q), que = m === "total" ? M().nombreItem(q, (q.iAct || 0) + 1) + " · total" : nombre(k);
    if (alcance === "cot") { const pf = { m, v, antes: a, quien: N().yo().nombre, f: N().hoy(), h: N().hora() }; if (svc) { if (m === "unidad") pf.op = String(o.id); q.svc.st.pf = pf; } else q.pf = pf; }
    else if (alcance === "cliente") { const base = m === "pieza" ? r2(v - extras(q)) : v; c.pactos = c.pactos || {}; const an = c.pactos[k]; c.pactos[k] = { v: base, f: N().hoy(), quien: N().yo().nombre }; quita(q); apunta(null, { que, cliente: c.nombre, de: an ? an.v : a, a: base }); q.cong = false; }
    else { if (svc) { delete q.svc.st.cong; o.p = v; ops(q.svc.pid).filter((x) => x.id === o.id).forEach((x) => { x.p = v; }); } else { S().cat.articulos.find((x) => x.id === q.articuloId).precio = v; q.precioArt = v; } quita(q); apunta(null, { que, cat: 1, de: a, a: v }); q.cong = false; }
    apunta(q, { que, de: a, a: v, alcance }); M().guardaItemActivo(q); resuelve(q); return { ok: 1 };
  }
  const extras = (q) => (q.extras || []).filter((e) => e.on).reduce((s, e) => { const x = S().cat.extras.find((y) => y.id === e.id); return s + (x && x.tipo === "pieza" ? n(x.monto) : 0); }, 0);
  function quita(q) { if (q.modo === "impresion") { if (q.svc) delete q.svc.st.pf; } else delete q.pf; M().guardaItemActivo(q); }
  /* precio que tiene hoy el concepto, por la medida que se va a cambiar */
  function actual(q, m) { const p = N().calcula(q).partes[q.iAct || 0].r; if (m === "total") return r2(p.subtotal); if (q.modo === "impresion") { const st = q.svc.st, o = opDe(q.svc.pid, st), k = String(o.id); return r2(st.pf && st.pf.m === "unidad" && st.pf.op === k ? st.pf.v : ((st.px || {})[k] || { v: o.p }).v); } if (m === "prenda") return r2(q.pf && q.pf.m === "prenda" ? q.pf.v : ((q.px || {}).prenda || { v: q.precioArt }).v); return r2(p.precioUnit); }
  /* cómo quedaría, sin tocar la cotización */
  function prueba(q, m, v) { const t = cp(q); if (t.items) t.items[t.iAct || 0] = Object.assign(t.items[t.iAct || 0], {}); if (t.modo === "impresion") { const o = opDe(t.svc.pid, t.svc.st); t.svc.st.pf = { m: m === "total" ? "total" : "unidad", op: String(o.id), v: n(v) }; } else t.pf = { m, v: n(v) }; const r = N().calcula(t); return { r, p: r.partes[t.iAct || 0].r }; }

  /* precio que enseña cada opción al cotizar: el de la lista del cliente si lo tiene */
  const precioOp = (q, pid, o) => { const e = busca(q, [kSvc(pid, String(o.id))]); return e ? e.v : n(o.p); };
  /* todo lo que se cobra por pieza es fijo: el mayoreo ya no baja nada */
  function todoFijo(q, it) { if (it.pf && it.pf.m !== "prenda") return true; const px = it.px || {}; if (px.pieza) return true; if (!(it.pf || (px.prenda && px.prenda.de !== "pub") || (!it.articuloId && !n(it.costoArt)))) return false; const L = it.apps || []; return !!(it.articuloId || L.length) && L.every((a) => px.tec && px.tec[a.id] && px.tec[a.id].de !== "pub"); }
  function claves() { const c = S().cat, s = M().svCat().secciones.filter((x) => !x.off && !x.del).flatMap((x) => (x.prods || []).filter((p) => { const k = M().svProd(p); return k && !k.off && !k.del; }).map((p) => [x, p])); return { serv: s.flatMap(([x, p]) => ops(p).filter((o) => !o.off && !o.del).map((o) => ({ k: kSvc(p, o.id), g: M().svProd(p).nom, sec: x.id, t: o.nom }))), arts: c.articulos.map((a) => ({ k: kArt(a.id), t: a.nombre, g: a.cat })), tec: c.tecnicas.map((t) => ({ k: "t:" + t.id, t: t.nombre, tam: c.tamanos.map((z) => ({ k: "t:" + t.id + ":" + z.id, t: z.nombre + " · " + z.ancho + " × " + z.alto + " cm" })) })) }; }

  window.NIP = { asegura, listas, lista, listaDe, cliente, resuelve, congela, origen, etiqueta, puede, admin, aplica, quita, actual, prueba, publico, nombre, unidad, claves, apunta, opDe, kPieza, kSvc, kArt, extras, precioOp, todoFijo };
})();
