/* Nuvoor Imprenta · vista nueva. REGLAS del pedido.
   Los datos, los precios, el armado, el crédito y los folios son los del cotizador (puente.js los trae de index.html).
   Lo que se guarda pasa por las mismas funciones de siempre. Nada de aquí se queda sólo en este aparato, salvo el tema y las ayudas vistas. */
(function () {
  "use strict";
  const B = window.parent.NuvoorVista, M = (window.NIM = B.NIM), V = (window.NuvoorVariantes = B.V), LS = "nuvoor_vista_aparato", LSS = window.parent.localStorage;
  let loc = {}; try { loc = JSON.parse(LSS.getItem(LS) || "{}") || {}; } catch (e) { loc = {}; }
  const guardaLoc = () => { try { LSS.setItem(LS, JSON.stringify(loc)); } catch (e) { /* sin espacio */ } };
  /* S lee y escribe en el cotizador; lo del aparato va aparte */
  const S = {}, P1 = B.pedido, P2 = B.pedido.pliego;
  ["cat", "P", "cp"].forEach((k) => Object.defineProperty(S, k, { get: () => B[k], enumerable: true }));
  ["guardadas", "ventas", "clientes", "equipo"].forEach((k) => Object.defineProperty(S, k, { get: () => B[k], set: (v) => { B[k] = v; }, enumerable: true }));
  Object.defineProperty(S, "yo", { get: () => B.yo().id, enumerable: true });
  Object.defineProperty(S, "tema", { get: () => (B.temaClaro() ? "claro" : "oscuro"), set: (v) => B.ponTema(v === "claro"), enumerable: true });
  ["ayuda", "tour"].forEach((k) => Object.defineProperty(S, k, { get: () => loc[k], set: (v) => { loc[k] = v; guardaLoc(); }, enumerable: true }));
  const n = M.num, r2 = (v) => Math.round(v * 100) / 100, uid = M.uid;
  const hoy = () => M.hoyISO(), hora = () => M.horaAhora();
  const suma = (s, k) => { const [y, m, d] = s.split("-").map(Number), x = new Date(y, m - 1, d + k, 12); return M.iso(x); };
  const copia = (x) => JSON.parse(JSON.stringify(x));
  const yo = () => B.yo(), rol = () => B.rol(), ve = (sec) => B.ve(sec), veCostos = () => B.veCostos();
  const veDinero = () => rol() === "admin" || rol() === "ventas";
  const con = (q, fn) => M.usa(q, fn);

  /* ---------- cotización ---------- */
  function nueva() { const q = M.nuevaCot(false); q.fecha = hoy(); q.items = [M.itemDeCot(q)]; q.itemId = q.items[0].id; q.iAct = 0; return q; }
  const itemBlanco = (modo) => { const q = M.nuevaCot(false); q.modo = modo; const it = M.itemDeCot(q); it.id = uid(); return it; };
  /* deja activo el concepto i (lo que en el cotizador hace la tira de conceptos) */
  function activa(q, i) { M.guardaItemActivo(q); const it = q.items[i]; if (!it) return; q.iAct = i; q.itemId = it.id; M.CAMPOS_ITEM.forEach((k) => { q[k] = it[k]; }); if (!q.apps) q.apps = []; if (!q.tallas) q.tallas = []; if (!q.armado) q.armado = []; if (!q.extras) q.extras = []; }
  const calcula = (q) => (window.NIP && window.NIP.resuelve(q)) || con(q, () => { if (q.modo !== "impresion") M.sincronizaArmado(); return M.calcDe(q); });
  const totalDe = (g) => r2(M.calcDe(g).total);
  /* En una orden, las ubicaciones del concepto activo viven arriba (ahí las sube y revisa Diseño): se leen de ahí. */
  function itemsDe(g) { const L = M.itemsDe(g); if (!g || !g.op || !g.apps || !(g.items || []).length) return L; const i = L.findIndex((x) => x.id === g.itemId), k = i >= 0 ? i : Math.min(Math.max(0, Math.round(n(g.iAct))), L.length - 1);
    return L[k] && L[k].apps !== g.apps ? L.map((x, j) => (j === k ? Object.assign({}, x, { apps: g.apps }) : x)) : L; }
  /* lo que pasa por Diseño: las ubicaciones de los artículos y el arte de los servicios de impresión */
  const AS = B.arteSvc, appsDe = (g) => (AS.hay(g) ? AS.apps(g) : itemsDe(g).flatMap((it) => it.apps || []));
  const appDe = (g, id) => { if (AS.hay(g)) { const x = AS.uno(g, id); return x ? x.a : null; } for (const it of itemsDe(g)) { const a = (it.apps || []).find((x) => x.id === id); if (a) return a; } return null; };
  const faltaPP = (g) => (AS.hay(g) ? AS.lista(g).filter((x) => x.svc && !x.a.no && x.a.art && !AS.hecha(x.a)) : []);
  const piezasDe = (g) => { const r = M.calcDe(g); return r.qty; };
  /* el pliego de la orden: el mismo de la Mesa de diseño (uno por pedido, con el armado por pliegos prendido) */
  const pliego = (g) => { if (!g.op || !P2.aplica(g)) return null; const row = P2.fila(g), sv = g.op.pliego, svc = M.svcDe((sv && sv.servicioId) || row.servicioId) || M.svcDe(row.servicioId); return { row, svc, sv, est: P2.estado(g), cot: P2.cotizadoCm(g) }; };
  const adm = (g) => Object.assign({ prioridad: "normal", alerta: "", revisada: null }, (g.op || {}).admin);

  function faltaConfirmar(q) {
    M.guardaItemActivo(q);
    if (!(q.cliente || "").trim()) return "Escribe el nombre del cliente antes de confirmar";
    const its = M.itemsDe(q);
    for (let i = 0; i < its.length; i++) { const it = its[i];
      if (it.modo === "impresion") { if (!it.svc) return "El concepto " + (i + 1) + " todavía no tiene su servicio de impresión"; continue; }
      const a = S.cat.articulos.find((x) => x.id === it.articuloId);
      const f = V.valida(a, it.tallas, Math.max(1, M.usaTallas(it) ? M.sumaTallas(it) : Math.round(n(it.cantidad, 1)))); if (f) return f;
      if (!(it.apps || []).length) return (its.length > 1 ? "«" + M.nombreItem(it, i + 1) + "» no tiene" : "Agrega al menos una") + " ubicación con su impresión antes de confirmar"; }
    return "";
  }
  /* guarda la cotización: se ve al momento y sube a la nube; si no pudo, avisa y se puede reintentar */
  const bases = new WeakMap();
  /* una copia para editar que recuerda cómo estaba: al guardar sólo sube lo que aquí cambió */
  const edita = (g) => { const q = copia(g); bases.set(q, JSON.stringify(g)); return q; };
  function guarda(q) {
    M.guardaItemActivo(q); AS.materializa(q); if (!q.vendedor || !q.vendedor.nombre) q.vendedor = { id: yo().id || "", nombre: yo().nombre || "" };
    /* si ese folio ya es de otra cotización, ésta toma el que sigue */
    if (q.nid && S.guardadas.some((x) => x.folio === q.folio && x.nid !== q.nid)) q.folio = M.folioNuevo();
    const r = calcula(q), g = copia(q); g._total = r.total; g._unit = r.precioUnit; g.clienteFicha = B.fichaPara(g); if (window.NIP) window.NIP.congela(g); const b0 = bases.get(q); if (b0) { g.de = 1; if (parent.__apuntaBase) parent.__apuntaBase(g, b0); } bases.set(q, JSON.stringify(Object.assign({}, g, { de: undefined })));
    const i = S.guardadas.findIndex((x) => x.folio === g.folio); if (i >= 0) S.guardadas[i] = g; else S.guardadas.push(g);
    return sube(g); }
  const porSubir = {}, subiendo = {};
  function sube(g) {
    const era = g.folio; porSubir[era] = 1; foto(g); g_avisa("subiendo");
    /* una subida a la vez por cotización: la segunda espera a que la primera tenga su folio */
    const va = (subiendo[era] || Promise.resolve()).then(() => B.guardaCotizacion(g)).then((x) => {
      if (x.error) { if (x.cambio) { delete porSubir[era]; if (avisa.cambio) avisa.cambio(x.error); } else { porSubir[era] = 2; if (avisa.falla) avisa.falla(g, x.error); } }
      else { delete porSubir[era]; if (x.folio) { foto(g); if (avisa.folio) avisa.folio(x.antes, x.folio); } }
      if (subiendo[era] === va) delete subiendo[era]; g_avisa("listo"); return x; });
    subiendo[era] = va; return g; }
  /* antes de confirmar o cobrar: que la cotización ya esté en la nube con su folio definitivo */
  const asegura = (g) => subiendo[g.folio] || (porSubir[g.folio] === 2 ? (sube(g), subiendo[g.folio]) : Promise.resolve({ ok: true }));
  const g_avisa = (k) => { if (avisa.subida) avisa.subida(k, Object.keys(porSubir).length); }, avisa = {};
  const de = (folio) => S.guardadas.find((g) => g.folio === folio);
  const ventaDe = (folio) => S.ventas.find((v) => v.folio === folio);

  /* ---------- los pasos del pedido ----------
     Los hace el cotizador (puente.js). Aquí se espera a que la cotización ya esté en la nube y se toma la foto de cómo quedó. */
  const cajaCerrada = () => B.cajaCerrada();
  async function paso(folio, fn) { const g = de(folio); if (!g) return { error: "No encuentro ese pedido" }; const a = await asegura(g); if (a && a.error) return { error: a.error }; const f = (a && a.folio) || folio, r = await fn(f), h = de(f); if (h) foto(h); return Object.assign({ folio: f }, r); }

  /* ---------- confirmar con pago ---------- */
  const clienteDe = (id) => S.clientes.find((c) => c.id === id) || null;
  function credito(q, total) { const c = clienteDe(q.clienteId);
    if (!c) return { ok: false, motivo: "Sólo un cliente guardado puede llevar a crédito. Guarda su ficha y ponle su línea." };
    const cr = M.creditoDe(c); if (!(cr.limite > 0)) return { ok: false, c, cr, motivo: c.nombre + " es de contado: no tiene línea de crédito en su ficha." };
    const pf = M.puedeFacturar(c, total, q.folio); return pf.ok ? { ok: true, c, cr } : { ok: false, c, cr, motivo: pf.motivo }; }
  function motivoFiscal(f) {
    if (!/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/.test(f.rfc || "")) return "Para facturar falta el RFC del cliente (12 o 13 caracteres).";
    if (!String(f.razon || "").trim()) return "Escribe el nombre o razón social fiscal del cliente.";
    if (!/^\d{5}$/.test(f.cp || "")) return "Captura los 5 dígitos del código postal fiscal.";
    if (!M.REGIMENES.some((x) => x[0] === f.regimen)) return "Selecciona el régimen fiscal que indicó el cliente.";
    if (!M.USOS_CFDI.some((x) => x[0] === f.uso)) return "Selecciona el uso del CFDI que indicó el cliente.";
    return ""; }
  /* si el pedido se canceló y se vuelve a confirmar, lo que ya había dejado cuenta */
  const yaDejo = (g) => { const v = ventaDe(g.folio); return v ? r2(n(v.recibido)) : 0; }, porPagar = (g) => Math.max(0, r2(totalDe(g) - yaDejo(g)));
  /* pago: {tipo:'anticipo'|'total'|'credito', monto, forma, factura:null|{...}} */
  function motivoPago(g, pago) { const falta = faltaConfirmar(copia(g)); if (falta) return falta; const total = porPagar(g);
    if (pago.tipo === "anticipo" && !(n(pago.monto) > 0)) return "Escribe cuánto deja de anticipo."; if (pago.tipo === "anticipo" && n(pago.monto) > total + 0.004) return "El anticipo no puede ser mayor que el total. Si lo paga todo, escoge «Pago total».";
    if (pago.tipo === "credito") { const c = credito(g, total); if (!c.ok) return c.motivo; } else if (!pago.forma) return "Escoge la forma de pago.";
    if (pago.factura) { const m = motivoFiscal(pago.factura); if (m) return m; } if (pago.tipo !== "credito" && cajaCerrada()) return "La caja del día está cerrada. Abre caja para seguir cobrando."; return ""; }
  const confirma = (folio, pago) => { const g = de(folio), m = g && motivoPago(g, pago); return m ? Promise.resolve({ error: m }) : paso(folio, (f) => P1.confirma(f, Object.assign({}, pago, pago.tipo === "total" ? { monto: porPagar(de(f)) } : {}))); };
  /* Un pedido confirmado se cancela en cualquier etapa antes de entregarse, con el PIN de quien autoriza y su motivo.
     Su folio se queda: el pedido no vuelve a ser cotización ni se borra. */
  const cancelado = (g) => g.estado === "cancelada", empezada = (g) => M.opEmpezada(g.op, g.checklist), porQueNoCancela = (g) => !g || !g.op ? "Este pedido todavía no se confirma" : cancelado(g) ? "Este pedido ya está cancelado" : g.op.estatus === "Entregada" ? "Este pedido ya se entregó: ya no se puede cancelar" : ve("cot") ? "" : "Los pedidos los cancela Ventas o Administración";
  /* Lo que pagó se le puede regresar al cancelar o después; lo autoriza la misma persona. */
  const devuelto = (v) => v ? P1.devueltoDe(v) : 0, porRegresar = (g) => { const v = ventaDe(g.folio); return cancelado(g) && v && !v.ajena ? r2(n(v.recibido)) : 0; }, devuelve = (folio, d) => ve("cot") && de(folio) ? paso(folio, (f) => P1.devuelve(f, d)) : Promise.resolve({ error: "El dinero lo regresa Ventas o Administración" });
  const cancela = (folio, d) => { const m = porQueNoCancela(de(folio)); return m ? Promise.resolve({ error: m }) : paso(folio, (f) => P1.cancela(f, d)); };

  /* ---------- cobrar ---------- */
  function abona(folio, monto, forma) { const v = ventaDe(folio), mal = (m) => Promise.resolve({ error: m }); if (!v) return mal("Todavía no hay venta de este pedido."); monto = r2(n(monto)); const debe = M.saldoDe(v);
    if (!(monto > 0)) return mal("Escribe cuánto te paga."); if (monto > debe + 0.004) return mal("Es más de lo que debe: faltan " + M.mx(debe) + "."); if (!forma) return mal("Escoge la forma de pago."); if (cajaCerrada()) return mal("La caja del día está cerrada. Abre caja para seguir cobrando.");
    return paso(folio, (f) => P1.cobra(f, monto, forma)); }
  const debeParaEntregar = (g) => { const v = ventaDe(g.folio); if (v && v.pago === "Crédito") return 0; return v ? M.saldoDe(v) : totalDe(g); };

  /* ---------- diseño ---------- */
  const llevaArte = (g) => appsDe(g).length > 0;
  const estDiseno = (g) => llevaArte(g) ? (g.op ? B.estadoDiseno(g) : appsDe(g).some((a) => !a.art) ? "sin" : "revision") : "noaplica";
  /* en una cotización sin confirmar el archivo se guarda con ella; en una orden, por la Mesa de diseño (versión, nota y aviso) */
  /* sube el archivo; si es el frente de algo con vuelta y es un PDF de dos páginas, de una vez trae la vuelta */
  function subeArte(folio, appId, file) { const g = de(folio), x = AS.hay(g) ? AS.uno(g, appId) : null; return B.subeArte(file, { dos: !!(x && x.svc && x.a.sv === "f" && AS.lista(g).some((z) => z.k === x.k && z.a.sv === "v" && !z.a.art && !z.a.no)) }); }
  async function ponArte(folio, appId, s) { const g = de(folio); if (!g) return { error: "Este pedido cambió en otro equipo" }; const sv = AS.hay(g) && (AS.uno(g, appId) || {}).svc; if (g.op) return paso(folio, (f) => (sv ? P1.arteSv(f, appId, s) : P1.arte(f, appId, s)));
    if (sv) { const h = AS.materializa(de(folio)), x = AS.uno(h, appId); if (!x) return { error: "Esa cotización cambió" }; x.a.art = AS.sigueDe(s.art, x.a.art); delete x.a.no; const y = s.vuelta && x.a.sv === "f" && AS.lista(h).find((z) => z.k === x.k && z.a.sv === "v" && !z.a.art && !z.a.no); if (y) y.a.art = s.vuelta; AS.materializa(h); sube(h); return { ok: true }; }
    const h = de(folio); (h.apps || []).concat(...(h.items || []).map((x) => x.apps || [])).forEach((a) => { if (a.id === appId && a.art !== s.art) a.art = AS.sigueDe(s.art, a.art); }); sube(h); return { ok: true }; }
  const revisa = (folio, appId, ok) => paso(folio, (f) => P1.revisado(f, appId, ok)), libera = (folio) => paso(folio, P1.libera), nota = (folio, t) => paso(folio, (f) => P1.nota(f, t));
  const preprensa = (folio, id, pp, med, px) => paso(folio, (f) => P1.preprensa(f, id, pp, med, px));
  /* El cliente autoriza antes de liberar. Se puede apagar en Ajustes; lo que ya pasó de Diseño no se toca. */
  /* op.vb: el pedido se confirmó cuando ya existía este paso. A los que venían de antes no se les pide */
  const conVisto = (g) => S.P.vistoBueno !== false && (!g || !!(g.op && (g.op.vb || AS.lista(g).some((x) => x.a.ap)))), faltaVisto = (g) => (g.op && conVisto(g) && AS.vive(g) ? AS.faltaVisto(g) : []), visto = (folio, ids, v) => paso(folio, (f) => P1.visto(f, ids, v));
  /* un servicio que no lleva diseño (copias, corte por metro) no espera a nadie */
  async function noLleva(folio, id, si) { const g = de(folio); if (g.op) return paso(folio, (f) => P1.noLleva(f, id, si)); const x = AS.uno(AS.materializa(g), id); if (!x) return { error: "Esa cotización cambió" }; if (si) x.a.no = true; else delete x.a.no; sube(g); return { ok: true }; }
  const faltaPliego = (g) => { const p = pliego(g); return !!p && p.est !== "ok"; };

  /* ---------- producción ---------- */
  const TRAS_DISENO = ["En impresión", "En aplicación", "Control de calidad", "Empacada", "Lista para entregar"];
  const SECUENCIA = ["Pendiente", "En diseño", "En impresión", "En aplicación", "Control de calidad", "Empacada", "Lista para entregar"];
  const sinLiberar = (g, est) => TRAS_DISENO.includes(est) && llevaArte(g) && estDiseno(g) !== "liberado";
  const produce = (folio, est, motivo) => est === "Entregada" ? Promise.resolve({ error: "La entrega la confirma Ventas, con evidencia." }) : paso(folio, (f) => P1.estatus(f, est, motivo));
  const sigEst = (g) => { const e = g.op.estatus; if (e === "Detenida") { const h = (g.op.historial || []).filter((x) => x.estatus !== "Detenida"); return h.length ? h[h.length - 1].estatus : "Pendiente"; } const i = SECUENCIA.indexOf(e || "Pendiente"); let k = i + 1; if (SECUENCIA[k] === "En diseño" && (!llevaArte(g) || estDiseno(g) === "liberado")) k++; return i >= 0 ? SECUENCIA[k] || "" : ""; };
  const puedeProducir = () => rol() === "admin" || rol() === "produccion" || rol() === "diseno";
  const puedeEntregar = () => rol() === "admin" || rol() === "ventas";
  const puedeAnotar = () => rol() !== "ventas";     /* igual que hoy: Ventas lee la bitácora, no escribe en ella */
  function motivoEntrega(g, quien, fotos) { if (!puedeEntregar()) return "La entrega la confirma Ventas"; if (g.op.estatus !== "Lista para entregar") return "Todavía no está lista para entregar.";
    const d = debeParaEntregar(g); if (d > 0.004) return "Para entregar, primero liquida el saldo: faltan " + M.mx(d); if (!fotos.length) return "Falta la evidencia: una foto o el PDF firmado"; return String(quien || "").trim() ? "" : "Escribe quién recibió el pedido"; }
  const entrega = (folio, quien, notaT, fotos) => { const m = motivoEntrega(de(folio), quien, fotos); return m ? Promise.resolve({ error: m }) : paso(folio, (f) => P1.entrega(f, quien.trim(), notaT || "", fotos)); };

  const porQue = (g) => { const a = adm(g).alerta, b = (g.op.bitacora || []).filter((x) => /^Se detuvo: /.test(x.texto)).pop(); return a ? ": " + a : b ? ": " + b.texto.slice(11).replace(/\.$/, "") : ""; };
  /* ---------- quién sigue: el mismo orden del botón inteligente, más el turno de Diseño y Producción ---------- */
  function sigue(g) {
    if (cancelado(g)) return { k: "", t: "Pedido cancelado", s: (g.cancelado || {}).motivo || "Se canceló", de: "", paso: 6 };
    if (!(g.estado === "confirmada" && g.op)) return { k: "confirmar", t: "Confirmar pedido", s: "Con anticipo · ahí nace la orden", de: "ventas", paso: 1 };
    const e = g.op.estatus || "Pendiente", d = estDiseno(g), v = ventaDe(g.folio), saldo = v ? M.saldoDe(v) : totalDe(g), cred = !!(v && v.pago === "Crédito");
    /* A Ventas no se le cargan las ventas ya liquidadas de otros días: si el pedido se entregó y no hay venta a la vista, ya no debe. */
    if (e === "Entregada" && !v) return rol() === "admin" && saldo > 0.004 ? { k: "cobrar", t: "Registrar el cobro", s: "Entregado · falta registrar su pago", de: "ventas", paso: 4 } : { k: "", t: "Pedido terminado", s: "Ya se entregó", de: "", paso: 6 };
    if (e === "Entregada") { if (saldo > 0.004) return { k: "cobrar", t: "Cobrar " + M.mx(saldo), s: M.vencidaDe(v, clienteDe(g.clienteId)) ? "A crédito · vencido, lleva " + M.diasDe(v.fecha) + " días" : "Entregado a crédito · plazo de " + M.plazoDeCliente(clienteDe(g.clienteId)) + " días", de: "ventas", paso: 4 };
      if (v && (!v.factura || v.factura.estado !== "facturada")) return { k: "facturar", t: "Facturar", s: "Pagado y entregado · falta su factura si la pide", de: "ventas", paso: 6, suave: true }; return { k: "", t: "Pedido terminado", s: "Entregado, pagado y facturado", de: "", paso: 6 }; }
    if (e === "Detenida") return { k: "producir", t: sigEst(g) === "Pendiente" ? "Reanudar el pedido" : "Seguir en " + sigEst(g), s: "Está detenida" + porQue(g), de: "produccion", paso: 2 };
    if (["Pendiente", "En diseño"].includes(e) && llevaArte(g)) {
      if (d === "sin") return { k: "artes", t: "Subir los archivos", s: "Falta el arte de " + AS.junta(appsDe(g).filter((a) => !a.art)), de: "diseno", paso: 2 };
      if (d === "revision" && faltaPP(g).length) { const L = faltaPP(g), c = L[0].a.art.cerrado; return { k: "preprensa", id: L[0].a.id, t: c ? "Preparar el archivo" : "Hacer la pre prensa", s: (c ? "Falta la versión lista de " : "Falta la pre prensa de ") + AS.junta(L.map((x) => x.a)), de: "diseno", paso: 2 }; }
      if (d === "revision") return { k: "artes", t: "Revisar los artes", s: appsDe(g).filter((a) => a.art && a.art.ok).length + " de " + appsDe(g).length + " revisados", de: "diseno", paso: 2 };
      if (d === "listo" && faltaVisto(g).length) { const L = faltaVisto(g), ya = L.every((x) => x.a.ap && x.a.ap.k === "pide" && AS.visto(x) === "pide"); return { k: "visto", t: ya ? "Registrar el visto bueno" : "Pedir el visto bueno", s: (ya ? "Se le mandó al cliente: falta que autorice " : "Falta que el cliente autorice ") + AS.junta(L.map((x) => x.a)), de: "ventas", paso: 2 }; }
      if (d === "listo" && faltaPliego(g)) return { k: "pliego", t: "Armar el pliego", s: "Artes revisados · acomoda el material antes de liberar", de: "diseno", paso: 2 };
      if (d === "listo") return { k: "liberar", t: "Liberar a producción", s: AS.hay(g) ? "Diseño revisado y pre prensa lista" : "Artes y pliego listos", de: "diseno", paso: 2 }; }
    if (e === "Lista para entregar") {
      if (!g.op.avisado) return { k: "avisar", t: "Avisar al cliente", s: saldo > 0.004 && !cred ? "Ya está listo · saldo pendiente " + M.mx(saldo) : "Ya está listo · WhatsApp o correo", de: "ventas", paso: 3 };
      if (saldo > 0.004 && !cred) return { k: "cobrar", t: "Cobrar " + M.mx(saldo), s: "Para entregar se liquida", de: "ventas", paso: 4 };
      return { k: "entregar", t: "Entregar pedido", s: cred && saldo > 0.004 ? "A crédito · el saldo queda por cobrar" : "Pagado completo · foto de quien recibe", de: "ventas", paso: 5 }; }
    const s = sigEst(g); return { k: "producir", t: "Pasar a " + s, s: "Va en «" + e + "»", de: "produccion", paso: 2, est: s };
  }
  const PUESTO = { ventas: "Ventas", diseno: "Diseño", produccion: "Producción" };
  const meToca = (x) => x.de && (rol() === "admin" || rol() === x.de);
  function camino(g) { const conf = !!(g.estado === "confirmada" && g.op), v = ventaDe(g.folio), e = conf ? g.op.estatus : ""; return [true, conf, conf && ["Empacada", "Lista para entregar", "Entregada"].includes(e), conf && (!!g.op.avisado || e === "Entregada"), conf && (v ? M.saldoDe(v) <= 0.004 : e === "Entregada" && rol() !== "admin"), e === "Entregada"]; }
  const PASOS6 = ["Guardar", "Confirmar", "Taller", "Avisar", "Cobrar", "Entregar"];

  /* ---------- guardar lo que cambió: catálogo, ajustes, clientes y pedidos ----------
     Se compara cada ficha con su última foto y sólo sube la que cambió. */
  const fotos = new WeakMap(), quieta = (x) => JSON.stringify(x, (k, v) => (k === "_it" || k === "_t" || k === "_cae" ? undefined : v));
  const foto = (o) => fotos.set(o, quieta(o));
  const fotoTodo = () => { S.guardadas.concat(S.clientes).forEach((o) => { if (o && !fotos.has(o)) foto(o); }); };
  const cambio = (o) => { const a = fotos.get(o), b = quieta(o); if (a === b) return false; fotos.set(o, b); return true; };
  function guardaTodo() {
    if (rol() === "admin") B.persist();
    S.clientes.forEach((c) => { if (cambio(c)) B.guardaCliente(c); });
    S.guardadas.forEach((g) => { if (cambio(g)) sube(g); });
  }
  const H = { AS, PP: B.prepress, faltaPP, conVisto, faltaVisto, visto, preprensa, noLleva, M, V, B, uid, n, r2, hoy, hora, suma, copia, yo, rol, ve, veCostos, veDinero, nueva, itemBlanco, activa, calcula, totalDe, itemsDe, appsDe, appDe, piezasDe, pliego, adm, faltaConfirmar, guarda, edita, asegura, reintenta: () => S.guardadas.filter((g) => porSubir[g.folio] === 2).forEach(sube), porSubir, alGuardar: avisa, de, ventaDe, cajaCerrada, credito, motivoFiscal, motivoPago, yaDejo, porPagar, confirma, cancelado, empezada, porQueNoCancela, cancela, devuelve, devuelto, porRegresar, abona, debeParaEntregar, llevaArte, estDiseno, nota, subeArte, ponArte, revisa, faltaPliego, libera, SECUENCIA, sinLiberar, produce, sigEst, puedeProducir, puedeEntregar, puedeAnotar, entrega, paso, foto, sube, sigue, PUESTO, meToca, camino, PASOS6, clienteDe, con, fotoTodo, guardaTodo,
    get S() { return S; }, carga() { if (window.NIP) window.NIP.asegura(); fotoTodo(); return S; } };
  window.NI = H;
})();
