/* Nuvoor Imprenta · vista nueva. REGLAS del pedido.
   Los datos, los precios, el armado, el crédito y los folios son los del cotizador (puente.js los trae de index.html).
   Lo que se guarda pasa por las mismas funciones de siempre. Nada de aquí se queda sólo en este aparato, salvo el tema y las ayudas vistas. */
(function () {
  "use strict";
  const B = window.parent.NuvoorVista, M = (window.NIM = B.NIM), V = (window.NuvoorVariantes = B.V), LS = "nuvoor_vista_aparato", LSS = window.parent.localStorage;
  let loc = {}; try { loc = JSON.parse(LSS.getItem(LS) || "{}") || {}; } catch (e) { loc = {}; }
  const guardaLoc = () => { try { LSS.setItem(LS, JSON.stringify(loc)); } catch (e) { /* sin espacio */ } };
  /* S lee y escribe en el cotizador; lo del aparato va aparte */
  const S = {};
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
  const itemsDe = (g) => M.itemsDe(g);
  const appsDe = (g) => itemsDe(g).flatMap((it) => (it.apps || []).map((a) => Object.assign(a, { _it: it.id })));
  const appDe = (g, id) => { for (const it of itemsDe(g)) { const a = (it.apps || []).find((x) => x.id === id); if (a) return a; } return null; };
  const piezasDe = (g) => { const r = M.calcDe(g); return r.qty; };
  const filasPliego = (g) => itemsDe(g).flatMap((it) => (it.armado || []).filter((r) => (r.piezas || []).some((p) => p.appId)).map((row) => ({ it, row, svc: M.svcDe(row.servicioId) })));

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
  function guarda(q) {
    M.guardaItemActivo(q); if (!q.vendedor || !q.vendedor.nombre) q.vendedor = { id: yo().id || "", nombre: yo().nombre || "" };
    /* si ese folio ya es de otra cotización, ésta toma el que sigue */
    if (q.nid && S.guardadas.some((x) => x.folio === q.folio && x.nid !== q.nid)) q.folio = M.folioNuevo();
    const r = calcula(q), g = copia(q); g._total = r.total; g._unit = r.precioUnit; g.clienteFicha = B.fichaPara(g); if (window.NIP) window.NIP.congela(g);
    const i = S.guardadas.findIndex((x) => x.folio === g.folio); if (i >= 0) S.guardadas[i] = g; else S.guardadas.push(g);
    return sube(g); }
  const porSubir = {}, subiendo = {};
  function sube(g) {
    const era = g.folio; porSubir[era] = 1; foto(g); g_avisa("subiendo");
    /* una subida a la vez por cotización: la segunda espera a que la primera tenga su folio */
    const va = (subiendo[era] || Promise.resolve()).then(() => B.guardaCotizacion(g)).then((x) => {
      if (x.error) { porSubir[era] = 2; if (avisa.falla) avisa.falla(g, x.error); }
      else { delete porSubir[era]; if (x.folio) { foto(g); if (avisa.folio) avisa.folio(x.antes, x.folio); } }
      if (subiendo[era] === va) delete subiendo[era]; g_avisa("listo"); return x; });
    subiendo[era] = va; return g; }
  /* antes de confirmar o cobrar: que la cotización ya esté en la nube con su folio definitivo */
  const asegura = (g) => subiendo[g.folio] || (porSubir[g.folio] === 2 ? (sube(g), subiendo[g.folio]) : Promise.resolve({ ok: true }));
  const g_avisa = (k) => { if (avisa.subida) avisa.subida(k, Object.keys(porSubir).length); }, avisa = {};
  const de = (folio) => S.guardadas.find((g) => g.folio === folio);
  const ventaDe = (folio) => S.ventas.find((v) => v.folio === folio);

  /* ---------- caja ---------- */
  function cajaDe(f) { return S.cajas[f] || (S.cajas[f] = { fecha: f, abierta: false, fondo: 0, hora: "", movs: [], cierre: null }); }
  const cajaCerrada = () => !!cajaDe(hoy()).cierre;
  function mov(tipo, concepto, monto, folio) { cajaDe(hoy()).movs.push({ id: uid(), hora: hora(), tipo, concepto, folio: folio || "", monto: r2(monto) }); }
  const enCaja = (f) => { const c = cajaDe(f || hoy()); return r2(n(c.fondo) + c.movs.reduce((s, m) => s + (m.tipo === "salida" ? -m.monto : m.monto), 0)); };
  function cobroDia(folio, monto, forma, quien) { S.cobros.push({ id: uid(), f: hoy(), h: hora(), folio, monto: r2(monto), forma, quien }); }

  /* ---------- material que sale al confirmar ---------- */
  function salidas(g) {
    const antes = {}; S.cat.insumos.forEach((i) => { antes[i.id] = n(i.existencia); });
    const r = M.calcDe(g), arts = [], cortos = [];
    for (const p of r.partes) { const a = S.cat.articulos.find((x) => x.id === p.q.articuloId); if (!a) continue;
      if (!(n(a.existencia) > 0 || (a.invVariantes || []).length)) continue;
      const filas = (p.q.tallas || []).filter((t) => n(t.cant) > 0);
      try { if (V.usa(a) && filas.length) filas.forEach((t) => { V.mueve(a, "salida", n(t.cant), t); arts.push({ id: a.id, nom: a.nombre, cant: n(t.cant), variante: { talla: t.talla, color: t.color } }); });
        else { V.mueve(a, "salida", p.r.qty, null); arts.push({ id: a.id, nom: a.nombre, cant: p.r.qty, variante: null }); } } catch (e) { /* sin existencias capturadas */ }
      if (n(a.existencia) < 0) cortos.push(a.nombre); }
    try { M.consumoDe(g, r).forEach((x) => M.mueveInsumo(x.insumo.id, -x.cant, "Salida por " + g.folio, g.op.folio, null)); } catch (e) { console.warn("consumo", e); }
    try { M.svDescuentaServicios(g, g.op.folio); } catch (e) { console.warn("servicios", e); }
    const ins = S.cat.insumos.map((i) => ({ id: i.id, nom: i.nombre, unidad: i.unidad, cant: r2(antes[i.id] - n(i.existencia)) })).filter((x) => x.cant > 0.0001);
    S.cat.insumos.forEach((i) => { if (n(i.existencia) < 0 && antes[i.id] >= 0 && ins.some((x) => x.id === i.id)) cortos.push(i.nombre); });
    g.op.salidas = { arts, ins }; return cortos;
  }
  function regresa(op) { const s = op.salidas || { arts: [], ins: [] };
    s.arts.forEach((x) => { const a = S.cat.articulos.find((y) => y.id === x.id); if (a) try { V.mueve(a, "entrada", x.cant, x.variante); } catch (e) { a.existencia = n(a.existencia) + x.cant; } });
    s.ins.forEach((x) => { const i = S.cat.insumos.find((y) => y.id === x.id); if (i) i.existencia = r2(n(i.existencia) + x.cant); }); return s.arts.length + s.ins.length; }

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
  /* pago: {tipo:'anticipo'|'total'|'credito', monto, forma, factura:null|{...}} */
  function confirma(folio, pago) {
    const g = de(folio); if (!g) return { error: "Primero guarda la cotización." };
    const falta = faltaConfirmar(g); if (falta) return { error: falta };
    const total = totalDe(g), monto = pago.tipo === "credito" ? 0 : pago.tipo === "total" ? total : r2(n(pago.monto));
    if (pago.tipo === "anticipo" && !(monto > 0)) return { error: "Escribe cuánto deja de anticipo." };
    if (pago.tipo === "anticipo" && monto > total + 0.004) return { error: "El anticipo no puede ser mayor que el total. Si lo paga todo, escoge «Pago total»." };
    if (pago.tipo === "credito") { const c = credito(g, total); if (!c.ok) return { error: c.motivo }; }
    else if (!pago.forma) return { error: "Escoge la forma de pago." };
    if (pago.factura) { const m = motivoFiscal(pago.factura); if (m) return { error: m }; }
    if (monto > 0 && cajaCerrada()) return { error: "La caja del día está cerrada. Abre caja para seguir cobrando." };
    g.estado = "confirmada"; g.op = { folio: M.siguienteFolio("op"), fecha: hoy(), cotizacion: g.folio, estatus: "Pendiente", historial: [{ estatus: "Pendiente", fecha: hoy(), hora: hora() }], bitacora: [], docs: [], admin: { prioridad: "normal", alerta: "", revisada: null } };
    const cortos = salidas(g), r = M.calcDe(g), vend = S.equipo.find((u) => u.id === (g.vendedor || {}).id);
    g.pago = { tipo: pago.tipo, monto, forma: pago.tipo === "credito" ? "Crédito" : pago.forma, fecha: hoy(), hora: hora() };
    const v = { folio: g.folio, fecha: hoy(), cliente: g.cliente, clienteId: g.clienteId || "", ref: g.ref || "", articulo: M.descripcionCot(g), piezas: r.qty, total, iva: r2(r.iva), costo: r2(r.costoTotal), utilidad: r2(r.utilidad),
      pago: g.pago.forma, estado: pago.tipo === "total" ? "pagado" : pago.tipo === "anticipo" ? "anticipo" : "pendiente", recibido: monto, vendedor: g.vendedor || null, comisionPct: n((vend || {}).comision),
      factura: pago.factura ? Object.assign({ requiere: true, estado: "pendiente", metodoPago: pago.tipo === "total" ? "PUE" : "PPD", anticipo: pago.tipo === "anticipo" ? monto : 0 }, pago.factura) : { requiere: false },
      abonos: monto > 0 ? [{ fecha: hoy(), hora: hora(), monto, pago: pago.forma, nota: pago.tipo === "anticipo" ? "Anticipo al confirmar" : "Pago al confirmar" }] : [], origen: "confirmacion" };
    S.ventas.push(v); v.nota = { folio: M.siguienteFolio("nv"), fecha: hoy() };
    if (monto > 0) { cobroDia(g.folio, monto, pago.forma, g.cliente); if (pago.forma === "Efectivo") mov("venta", (pago.tipo === "anticipo" ? "Anticipo de " : "Pago de ") + g.cliente, monto, g.folio); }
    return { ok: true, g, v, cortos };
  }
  function puedeCancelar(g) { return M.opEmpezada(g.op, g.checklist); }
  function cancela(folio) { const g = de(folio), emp = puedeCancelar(g); if (emp) return { error: "Producción ya empezó con la orden " + g.op.folio + " (" + emp + "). Ya no se puede cancelar la confirmación." };
    const k = regresa(g.op); g.estado = "borrador"; g.op = null; return { ok: true, regreso: k }; }

  /* ---------- cobrar ---------- */
  function abona(folio, monto, forma) { const v = ventaDe(folio); if (!v) return { error: "Todavía no hay venta de este pedido." }; monto = r2(n(monto)); const debe = M.saldoDe(v);
    if (!(monto > 0)) return { error: "Escribe cuánto te paga." }; if (monto > debe + 0.004) return { error: "Es más de lo que debe: faltan " + M.mx(debe) + "." };
    if (!forma) return { error: "Escoge la forma de pago." }; if (cajaCerrada()) return { error: "La caja del día está cerrada. Abre caja para seguir cobrando." };
    v.recibido = r2(n(v.recibido) + monto); (v.abonos = v.abonos || []).push({ fecha: hoy(), hora: hora(), monto, pago: forma, nota: "Abono" });
    v.estado = M.saldoDe(v) <= 0.004 ? "pagado" : "anticipo"; cobroDia(folio, monto, forma, v.cliente); if (forma === "Efectivo") mov("venta", "Abono de " + v.cliente, monto, folio); return { ok: true, queda: M.saldoDe(v) }; }
  const debeParaEntregar = (g) => { const v = ventaDe(g.folio); if (v && v.pago === "Crédito") return 0; return v ? M.saldoDe(v) : totalDe(g); };

  /* ---------- diseño ---------- */
  const llevaArte = (g) => appsDe(g).length > 0;
  const estDiseno = (g) => llevaArte(g) ? M.estadoDiseno({ apps: appsDe(g), op: g.op }) : "noaplica";
  function nota(g, texto) { (g.op.bitacora = g.op.bitacora || []).push({ id: uid(), autor: yo().nombre, rol: rol(), fecha: hoy(), hora: hora(), texto }); }
  function quitaLib(g, porque) { if (!(g.op && g.op.diseno && g.op.diseno.liberado)) return; g.op.diseno = { liberado: "", por: "", hora: "" }; nota(g, "Diseño ya no está liberado: " + porque + "."); }
  function ponArte(g, appId, art) { const a = appDe(g, appId); if (!a) return; const habia = !!a.art; a.art = Object.assign({ ok: false, sube: yo().nombre, fecha: hoy() }, art);
    if (g.op) { if (habia) quitaLib(g, "se cambió el archivo de " + a.ubic); (g.op.pliegos = g.op.pliegos || {}); for (const k in g.op.pliegos) g.op.pliegos[k].viejo = true; nota(g, (habia ? "Se reemplazó el archivo de " : "Se cargó el archivo de ") + a.ubic + ": " + art.nombre + ".");
      if (g.op.estatus === "Pendiente") pasa(g, "En diseño", true); } }
  function revisa(g, appId, ok) { const a = appDe(g, appId); if (!a || !a.art) return; a.art.ok = !!ok; a.art.revisoQuien = ok ? yo().nombre : ""; if (!ok) quitaLib(g, "se quitó el visto bueno de " + a.ubic); }
  const faltanPliegos = (g) => filasPliego(g).filter((f) => { const p = (g.op.pliegos || {})[f.row.id]; return !p || p.viejo; });
  function libera(g) { const e = estDiseno(g); if (e === "sin") return { error: "Faltan archivos: no se puede liberar a medias" }; if (e === "revision") return { error: "Palomea «revisado» en cada ubicación antes de liberar" };
    if (e === "liberado") { quitaLib(g, "lo quitó " + yo().nombre); return { ok: true, quito: true }; }
    g.op.diseno = { liberado: hoy(), hora: hora(), por: yo().nombre }; nota(g, "Diseño liberado a producción. Los archivos ya se pueden imprimir."); if (g.op.estatus === "Pendiente") pasa(g, "En diseño", true); return { ok: true }; }

  /* ---------- producción ---------- */
  const TRAS_DISENO = ["En impresión", "En aplicación", "Control de calidad", "Empacada", "Lista para entregar"];
  const SECUENCIA = ["Pendiente", "En diseño", "En impresión", "En aplicación", "Control de calidad", "Empacada", "Lista para entregar"];
  function pasa(g, est) { g.op.estatus = est; g.op.historial = (g.op.historial || []).concat([{ estatus: est, fecha: hoy(), hora: hora(), por: yo().nombre }]).slice(-40); }
  const sinLiberar = (g, est) => TRAS_DISENO.includes(est) && llevaArte(g) && estDiseno(g) !== "liberado";
  function produce(g, est) { if (est === "Entregada") return { error: "La entrega la confirma Ventas, con evidencia." }; if (sinLiberar(g, est)) nota(g, "Se pasó a «" + est + "» sin diseño liberado."); pasa(g, est); return { ok: true }; }
  const sigEst = (g) => { const e = g.op.estatus; if (e === "Detenida") { const h = (g.op.historial || []).filter((x) => x.estatus !== "Detenida"); return h.length ? h[h.length - 1].estatus : "Pendiente"; } const i = SECUENCIA.indexOf(e); let k = i + 1; if (SECUENCIA[k] === "En diseño" && !llevaArte(g)) k++; return i >= 0 ? SECUENCIA[k] || "" : ""; };
  const puedeProducir = () => rol() === "admin" || rol() === "produccion" || rol() === "diseno";
  const puedeEntregar = () => rol() === "admin" || rol() === "ventas";
  function avisaCli(g, medio) { g.op.avisado = { medio, fecha: hoy(), hora: hora() }; nota(g, "Se avisó al cliente por " + medio + " que el pedido está listo."); }
  function entrega(g, quien, notaT, fotos) { if (!puedeEntregar()) return { error: "La entrega la confirma Ventas" }; if (g.op.estatus !== "Lista para entregar") return { error: "Todavía no está lista para entregar." };
    const d = debeParaEntregar(g); if (d > 0.004) return { error: "Para entregar, primero liquida el saldo: faltan " + M.mx(d) }; if (!fotos.length) return { error: "Falta la evidencia: una foto o el PDF firmado" }; if (!String(quien || "").trim()) return { error: "Escribe quién recibió el pedido" };
    pasa(g, "Entregada"); g.entregaReal = { fecha: hoy(), hora: hora(), recibe: quien.trim(), por: yo().nombre, nota: notaT || "", fotos }; (g.checklist = g.checklist || {})[6] = true; nota(g, "Entregado a " + quien.trim() + " · " + fotos.length + " evidencia(s) de la entrega"); return { ok: true }; }

  /* ---------- facturar ---------- */
  function factura(folio, f) { const v = ventaDe(folio); if (!v) return { error: "Primero confirma el pedido." }; const c = clienteDe(v.clienteId);
    if (c) { const p = M.puedeFacturar(c, v.total, folio); if (!p.ok) return { error: p.motivo + (p.tipo === "vencido" ? " Para destrabarlo: que pague lo más viejo y después autorízalo en su ficha." : " Esto no se autoriza: cobra algo de lo que debe o súbele la línea en su ficha.") }; }
    const m = motivoFiscal(f); if (m) return { error: m }; S.folioFac++; v.factura = Object.assign({}, v.factura, f, { requiere: true, estado: "facturada", folio: "F-DEMO-" + String(S.folioFac).padStart(4, "0"), fecha: hoy(), metodoPago: M.saldoDe(v) <= 0.004 ? "PUE" : "PPD" });
    if (c) { c.rfc = f.rfc; c.razon = f.razon; c.cp = f.cp; c.regimen = f.regimen; c.uso = f.uso; } return { ok: true, v }; }

  /* ---------- quién sigue: el mismo orden del botón inteligente, más el turno de Diseño y Producción ---------- */
  function sigue(g) {
    if (!(g.estado === "confirmada" && g.op)) return { k: "confirmar", t: "Confirmar pedido", s: "Con anticipo · ahí nace la orden", de: "ventas", paso: 1 };
    const e = g.op.estatus, d = estDiseno(g), v = ventaDe(g.folio), saldo = v ? M.saldoDe(v) : totalDe(g), cred = !!(v && v.pago === "Crédito");
    if (e === "Entregada") { if (saldo > 0.004) return { k: "cobrar", t: "Cobrar " + M.mx(saldo), s: M.vencidaDe(v, clienteDe(g.clienteId)) ? "A crédito · vencido, lleva " + M.diasDe(v.fecha) + " días" : "Entregado a crédito · plazo de " + M.plazoDeCliente(clienteDe(g.clienteId)) + " días", de: "ventas", paso: 4 };
      if (v && (!v.factura || v.factura.estado !== "facturada")) return { k: "facturar", t: "Facturar", s: "Pagado y entregado · falta su factura si la pide", de: "ventas", paso: 6, suave: true }; return { k: "", t: "Pedido terminado", s: "Entregado, pagado y facturado", de: "", paso: 6 }; }
    if (e === "Detenida") return { k: "producir", t: "Seguir en " + sigEst(g), s: "Está detenida" + (g.op.admin && g.op.admin.alerta ? ": " + g.op.admin.alerta : ""), de: "produccion", paso: 2 };
    if (["Pendiente", "En diseño"].includes(e) && llevaArte(g)) {
      if (d === "sin") return { k: "artes", t: "Subir los archivos", s: "Falta el arte de " + appsDe(g).filter((a) => !a.art).map((a) => a.ubic.toLowerCase()).join(" y "), de: "diseno", paso: 2 };
      if (d === "revision") return { k: "artes", t: "Revisar los artes", s: appsDe(g).filter((a) => a.art && a.art.ok).length + " de " + appsDe(g).length + " revisados", de: "diseno", paso: 2 };
      if (d === "listo" && faltanPliegos(g).length) return { k: "pliego", t: "Armar el pliego", s: "Artes revisados · acomoda el material antes de liberar", de: "diseno", paso: 2 };
      if (d === "listo") return { k: "liberar", t: "Liberar a producción", s: "Artes y pliego listos", de: "diseno", paso: 2 }; }
    if (e === "Lista para entregar") {
      if (!g.op.avisado) return { k: "avisar", t: "Avisar al cliente", s: saldo > 0.004 && !cred ? "Ya está listo · saldo pendiente " + M.mx(saldo) : "Ya está listo · WhatsApp o correo", de: "ventas", paso: 3 };
      if (saldo > 0.004 && !cred) return { k: "cobrar", t: "Cobrar " + M.mx(saldo), s: "Para entregar se liquida", de: "ventas", paso: 4 };
      return { k: "entregar", t: "Entregar pedido", s: cred && saldo > 0.004 ? "A crédito · el saldo queda por cobrar" : "Pagado completo · foto de quien recibe", de: "ventas", paso: 5 }; }
    const s = sigEst(g); return { k: "producir", t: "Pasar a " + s, s: "Va en «" + e + "»", de: "produccion", paso: 2, est: s };
  }
  const PUESTO = { ventas: "Ventas", diseno: "Diseño", produccion: "Producción" };
  const meToca = (x) => x.de && (rol() === "admin" || rol() === x.de);
  function camino(g) { const conf = !!(g.estado === "confirmada" && g.op), v = ventaDe(g.folio), e = conf ? g.op.estatus : ""; return [true, conf, conf && ["Empacada", "Lista para entregar", "Entregada"].includes(e), conf && (!!g.op.avisado || e === "Entregada"), conf && !!v && M.saldoDe(v) <= 0.004, e === "Entregada"]; }
  const PASOS6 = ["Guardar", "Confirmar", "Taller", "Avisar", "Cobrar", "Entregar"];

  /* ---------- mostrador ---------- */
  function vende(ticket, pago, cliente, forma) { if (!ticket.length) return { error: "El ticket está vacío." }; if (!forma) return { error: "Escoge la forma de pago." }; if (cajaCerrada()) return { error: "La caja del día está cerrada. Abre caja para seguir cobrando." };
    const sub = ticket.reduce((s, x) => s + x.precio * x.cant, 0), iva = S.P.ivaOn ? sub * n(S.P.iva) / 100 : 0, total = r2(sub + iva), costo = ticket.reduce((s, x) => s + x.costo * x.cant, 0);
    const v = { folio: M.siguienteFolio("mos"), fecha: hoy(), cliente: cliente ? cliente.nombre : "Público en general", clienteId: cliente ? cliente.id : "", articulo: ticket.map((x) => x.cant + " " + x.nombre).join(" · "), piezas: ticket.reduce((s, x) => s + x.cant, 0), total, iva: r2(iva), costo: r2(costo), utilidad: r2(sub - costo), pago: forma, estado: "pagado", recibido: total, factura: { requiere: false }, abonos: [{ fecha: hoy(), hora: hora(), monto: total, pago: forma, nota: "Mostrador" }], origen: "mostrador", vendedor: { id: yo().id, nombre: yo().nombre }, comisionPct: n(yo().comision) };
    S.ventas.push(v); ticket.forEach((x) => { const a = S.cat.articulos.find((y) => y.id === x.id); if (a) try { V.mueve(a, "salida", x.cant, x.variante || null); } catch (e) { a.existencia = n(a.existencia) - x.cant; } });
    cobroDia(v.folio, total, forma, v.cliente); if (forma === "Efectivo") mov("venta", "Mostrador " + v.folio, total, v.folio); return { ok: true, v }; }

  /* ---------- material: lo que falta, requisiciones ---------- */
  const bajoMinimo = () => S.cat.articulos.filter((a) => n(a.minimo_inv) > 0 && n(a.existencia) <= n(a.minimo_inv)).map((a) => ({ tipo: "art", id: a.id, nombre: a.nombre, hay: n(a.existencia), min: n(a.minimo_inv), u: "pza", costo: n(a.costo) }))
    .concat(S.cat.insumos.filter((i) => n(i.minimo) > 0 && n(i.existencia) <= n(i.minimo)).map((i) => ({ tipo: "ins", id: i.id, nombre: i.nombre, hay: n(i.existencia), min: n(i.minimo), u: i.unidad, costo: n(i.costo) })));
  const totalReq = (r) => r2(r.partidas.reduce((s, x) => s + n(x.cant) * n(x.costo), 0));
  function requisicion(provId, partidas, notaT, urge) { if (!partidas.length) return { error: "Agrega al menos una cosa." }; const pide = S.equipo.length > 1 || totalReq({ partidas }) >= n(S.P.compras.tope);
    const r = { id: uid(), folio: M.siguienteFolio("req"), fecha: hoy(), provId, partidas: partidas.map((x) => Object.assign({ id: uid(), recibido: 0 }, x)), nota: notaT || "", urge: urge ? "urge" : "normal", solicita: yo().nombre, estado: pide ? "porAutorizar" : "autorizada", hist: [{ t: "La pidió " + yo().nombre, f: hoy() + " " + hora() }] }; S.cat.compras.push(r); return { ok: true, r }; }
  function mueveReq(r, a) { const h = (t) => r.hist.push({ t, f: hoy() + " " + hora() });
    if (a === "autoriza" || a === "rechaza") { if (rol() !== "admin") return { error: "Sólo el administrador puede autorizarlas." }; r.estado = a === "autoriza" ? "autorizada" : "rechazada"; h((a === "autoriza" ? "La autorizó " : "La rechazó ") + yo().nombre); }
    if (a === "manda") { r.estado = "enviada"; r.oc = { folio: M.siguienteFolio("oc"), fecha: hoy() }; h("Se mandó al proveedor con la orden " + r.oc.folio); }
    if (a === "llega") { r.partidas.forEach((x) => { const falta = n(x.cant) - n(x.recibido); if (x.tipo === "art") { const y = S.cat.articulos.find((k) => k.id === x.ref); if (y) y.existencia = n(y.existencia) + falta; } else { const y = S.cat.insumos.find((k) => k.id === x.ref); if (y) y.existencia = r2(n(y.existencia) + falta); } x.recibido = n(x.cant); }); r.estado = "recibida"; h("Llegó completa y entró al inventario"); }
    if (a === "paga") { if (rol() !== "admin") return { error: "Los pagos a proveedor los hace el administrador." }; if (cajaCerrada()) return { error: "La caja del día está cerrada." }; if (enCaja() < totalReq(r)) return { error: "En caja hay " + M.mx(enCaja()) + " y la compra es de " + M.mx(totalReq(r)) + "." }; r.estado = "pagada"; mov("salida", "Pago a proveedor " + r.folio, totalReq(r), r.folio); h("Pagada, salió de la caja del día"); }
    return { ok: true }; }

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
  const H = { M, V, B, uid, n, r2, hoy, hora, suma, copia, yo, rol, ve, veCostos, veDinero, nueva, itemBlanco, activa, calcula, totalDe, itemsDe, appsDe, appDe, piezasDe, filasPliego, faltaConfirmar, guarda, asegura, reintenta: () => S.guardadas.filter((g) => porSubir[g.folio] === 2).forEach(sube), porSubir, alGuardar: avisa, de, ventaDe, cajaDe, cajaCerrada, enCaja, mov, credito, motivoFiscal, confirma, puedeCancelar, cancela, abona, debeParaEntregar, llevaArte, estDiseno, nota, ponArte, revisa, faltanPliegos, libera, SECUENCIA, sinLiberar, produce, pasa, sigEst, puedeProducir, puedeEntregar, avisa: avisaCli, entrega, factura, sigue, PUESTO, meToca, camino, PASOS6, vende, bajoMinimo, totalReq, requisicion, mueveReq, clienteDe, con, fotoTodo, guardaTodo,
    get S() { return S; }, carga() { if (window.NIP) window.NIP.asegura(); fotoTodo(); return S; } };
  window.NI = H;
})();
