/* Cancelar un pedido confirmado (29 dic 2026).
   Carlos: «para cancelar el pedido es importante tener autorización del dueño o administrador o gerente y ese folio no se
   puede borrar ni reemplazar ni saltar, se actualiza el PDF como cancelado y con una nota de por qué se canceló».

   · El pedido se queda guardado con estado «cancelada», su mismo folio y g.cancelado {fecha, hora, motivo, por, autorizo, etapa, empezado, dejo}.
   · Lo autoriza el PIN de un administrador o de quien esté marcado «Gerente» en Personal. Con el SQL 123 lo revisa y lo guarda
     la base; sin él, sólo se puede desde el aparato del negocio y el PIN lo revisa la base con el PIN único (SQL 100).
   · Material: quien cancela dice si ya se usó. De inicio regresa al inventario, salvo que el pedido ya haya pasado por impresión.
   · Dinero: lo que ya pagó se queda registrado; lo que faltaba deja de contarse como deuda.
   · Devolución: al cancelar, o después, se anota lo que se le regresó al cliente. Baja la venta, lo cobrado y la utilidad;
     sólo lo que se regresa en efectivo sale de la caja del día. En la nube lo hace la base (SQL 124), que no deja regresar
     de más ni dos veces. Sin ese SQL no se ofrece.
   · Sus papeles (cotización, nota de venta y orden) salen con el sello CANCELADO y el motivo.
   Se carga antes de puente.js. */
(function(){
  "use strict";
  const es = g => !!g && g.estado === "cancelada", copia = x => JSON.parse(JSON.stringify(x));
  const puedeAutorizar = u => !!u && u.activo !== false && (u.rol === "admin" || u.gerente === true);
  const faltaSql = e => !!e && (e.code === "PGRST202" || e.code === "42883" || /could not find the function|does not exist/i.test(e.message || ""));
  const limpio = t => String(t || "").replace(/\s+/g, " ").trim().slice(0, 300);
  const punto = t => limpio(t).replace(/[. ]+$/, "") + ".";
  const largaF = iso => { try{ return new Date(iso + "T12:00").toLocaleDateString("es-MX", {day:"numeric", month:"long", year:"numeric"}); }catch(e){ return iso || ""; } };
  const doce = h => { const m = /^(\d{1,2}):(\d{2})/.exec(h || ""); return m ? ((+m[1] % 12) || 12) + ":" + m[2] + (+m[1] < 12 ? " am" : " pm") : ""; };

  /* ---------- el sello de los papeles ---------- */
  const COMO = {"Efectivo":"en efectivo", "Transferencia":"por transferencia", "Tarjeta":"a su tarjeta", "Depósito":"por depósito"}, FORMAS = Object.keys(COMO);
  const r2 = x => Math.round(num(x)*100)/100, sumaD = L => r2((L || []).reduce((s, d) => s + num(d.monto), 0)), devuelto = v => sumaD((v || {}).devoluciones), haySaldo = m => m > 0.004;
  /* lo que pagó con cada forma y lo que falta por regresarle de ésa */
  function pagos(v){
    const D = (v && v.devoluciones) || [], ab = ((v && v.abonos) || []).filter(a => num(a.monto) > 0), M = new Map(), pon = (k, m) => M.set(k, r2((M.get(k) || 0) + m));
    ab.forEach(a => pon(a.pago || v.pago || "", num(a.monto))); const ini = v ? r2(num(v.recibido) + sumaD(D) - sumaD(ab)) : 0; if(haySaldo(ini)) pon(v.pago || "", ini);
    return [...M].map(([de, pagado]) => ({de, pagado, queda:r2(pagado - sumaD(D.filter(d => (d.de || d.forma || "") === de)))}));
  }
  /* lo que dicen los papeles sobre su dinero */
  function dineroT(v, k){
    k = k || {}; const L = v && !v.ajena ? v.devoluciones || [] : k.devoluciones || [], dev = sumaD(L), pago = v ? r2(num(v.recibido) + dev) : r2(k.dejo); if(!haySaldo(pago)) return "";
    if(!haySaldo(dev)) return "Pagó " + mx(pago) + ". No se ha registrado ninguna devolución.";
    const J = []; L.forEach(d => { const x = J.find(x => x.fecha === d.fecha && x.forma === d.forma); if(x) x.monto = r2(x.monto + num(d.monto)); else J.push({fecha:d.fecha, forma:d.forma, monto:r2(d.monto)}); });
    return "Pagó " + mx(pago) + " y se le " + (haySaldo(pago - dev) ? "regresaron " + mx(dev) : "regresó todo") + ": " + J.map(d => mx(d.monto) + " " + (COMO[d.forma] || esc(d.forma || "")) + " el " + esc(largaF(d.fecha))).join("; ") + ".";
  }
  function sello(html, k, folio, dinero){
    const linea = t => '<p style="margin:3px 0 0;font:400 12.5px/1.45 Arial,Helvetica,sans-serif;color:#3b1212">' + t + "</p>";
    return '<div style="position:relative"><div class="nvCancelado" style="border:2px solid #b91c1c;border-radius:6px;background:#fdf2f2;padding:11px 14px;margin:0 0 16px;page-break-inside:avoid">' +
      '<p style="margin:0;font:700 19px/1.2 Arial,Helvetica,sans-serif;color:#b91c1c;letter-spacing:.02em">CANCELADO' + (folio ? ' <span style="font-weight:600;font-size:14px">' + esc(folio) + "</span>" : "") + "</p>" +
      linea("<b>Motivo:</b> " + esc(punto(k.motivo))) + linea("Se canceló el " + esc(largaF(k.fecha)) + (k.hora ? " a las " + esc(doce(k.hora)) : "") + (k.autorizo ? " · Lo autorizó " + esc(k.autorizo) : "") + ". Este documento ya no es válido.") + (dinero ? linea("<b>Dinero:</b> " + dinero) : "") + "</div>" + html +
      '<div aria-hidden="true" style="position:absolute;left:0;right:0;top:300px;text-align:center;transform:rotate(-24deg);font:800 104px/1 Arial,Helvetica,sans-serif;letter-spacing:.04em;color:rgba(185,28,28,.15);pointer-events:none">CANCELADO</div></div>';
  }
  const papel = (id, g, conDinero) => { const n = document.getElementById(id); if(n && es(g) && !n.querySelector(".nvCancelado")) n.innerHTML = sello(n.innerHTML, g.cancelado || {}, (g.op || {}).folio || g.folio, conDinero ? dineroT(ventas.find(v => v.folio === g.folio), g.cancelado) : ""); };
  const hoja0 = window.hoja, orden0 = window.ordenHoja;
  if(typeof hoja0 === "function") window.hoja = function(g){ const r = hoja0.apply(this, arguments); papel("hoja", g || cot, true); return r; };
  if(typeof orden0 === "function") window.ordenHoja = function(g){ const r = orden0.apply(this, arguments); papel("hoja", g || cot); return r; };

  /* ---------- quién autoriza ---------- */
  const sesion = () => (typeof window.__personalSesionImprenta === "function" ? window.__personalSesionImprenta() : null);
  const llaves = () => { const p = window.__personalImprenta; return p && p.llaves ? p.llaves() : null; };
  const aparato = () => { const k = llaves(); if(k && k.aparato) return String(k.aparato); let a = ""; try{ a = localStorage.getItem("nv_cancela_aparato") || ""; if(!a){ a = "c-" + uid() + Date.now().toString(36); localStorage.setItem("nv_cancela_aparato", a); } }catch(e){} return a || "c-sin-memoria"; };
  /* ¿hace falta pedir un PIN? Sólo se omite cuando nadie que autorice tiene uno todavía */
  const pidePin = () => equipo.some(u => puedeAutorizar(u) && (String(u.pin || "").trim() || u.pinConfigurado === true)) || rolActual() !== "admin";
  const nombres = () => equipo.filter(puedeAutorizar).map(u => u.nombre || "Administrador");

  const NO = "Esa persona no puede autorizarlo. Pide el PIN del dueño, un administrador o el gerente.";
  async function autorizaAqui(pin, quien){
    pin = String(pin || "").trim(); const s = sesion();
    /* modo de ejemplo o negocio que todavía guarda los PIN en su equipo */
    const local = () => { const L = equipo.filter(u => u.activo !== false && String(u.pin || "") === pin); if(!L.length) return {error:"Ese PIN no es correcto", codigo:"pin"};
      const a = L.find(puedeAutorizar); return a ? {ok:true, nombre:a.nombre, id:a.id} : {error:NO, codigo:"puesto"}; };
    if(!DB){ if(!pidePin()) return {ok:true, nombre:usuarioActual().nombre || "Administrador", id:usuarioActual().id}; return pin ? local() : {error:"Falta el PIN de quien autoriza", codigo:"falta_pin"}; }
    if(!s || !s.admin) return {error:"Desde tu cuenta todavía no se puede cancelar: hazlo en el aparato del negocio, con el PIN de quien autoriza.", codigo:"sql"};
    if(!pidePin()) return {ok:true, nombre:usuarioActual().nombre || "Administrador", id:usuarioActual().id}; if(!pin) return {error:"Falta el PIN de quien autoriza", codigo:"falta_pin"};
    const r = await s.cliente.rpc("nuvoor_pin_entra", {p_cuenta:s.cuenta, p_aparato:aparato(), p_pin:pin, p_terminal:(llaves() || {}).terminal || null, p_quien:quien || null}); if(faltaSql(r.error)) return local(); if(r.error) return {error:"No se pudo revisar el PIN. Revisa tu internet y vuelve a intentarlo."};
    const d = r.data || {};
    if(d.codigo === "quien"){ const L = (d.quienes || []).filter(x => puedeAutorizar(equipo.find(u => u.id === x.persona))); return L.length === 1 ? autorizaAqui(pin, L[0].persona) : L.length ? {codigo:"quien", quienes:L} : {error:NO, codigo:"puesto"}; }
    if(!d.ok) return {error:d.codigo === "espera" ? "Demasiados intentos. Espera " + (d.espera || 30) + " segundos." : "Ese PIN no es correcto", codigo:d.codigo || "pin"};
    const u = equipo.find(x => x.id === d.persona); return d.rol === "gerente" || puedeAutorizar(u) ? {ok:true, nombre:d.nombre, id:d.persona} : {error:(d.nombre || "Esa persona") + " no puede autorizarlo. Pide el PIN del dueño, un administrador o el gerente.", codigo:"puesto"};
  }

  /* ---------- regresar el dinero ---------- */
  const conCaja = () => typeof crCajaPlan41 !== "function" || crCajaPlan41(), cajaHoy = () => conCaja() && typeof cajaDe === "function" ? cajaDe(hoyISO()) : null;
  const CERRADA = "La caja de hoy ya está cerrada. Ábrela otra vez, o registra la devolución mañana.";
  /* ¿la base ya sabe registrar devoluciones? (SQL 124). Si no se pudo preguntar, se ofrece y la base contesta al guardar. */
  const sabe = {}, demo = () => !!(window.supabase || {}).__demo;   /* la demo no tiene base de verdad: lo hace la pantalla */
  async function puedeDevolver(){
    const s = sesion(); if(!DB || !s || demo()) return true; const q = sabe[s.cuenta] || (sabe[s.cuenta] = {t:0, si:null}); if(q.si || Date.now() - q.t < 20000) return q.si !== false;
    try{ const r = await s.cliente.rpc("nuvoor_devolucion_disponible"); q.t = Date.now(); q.si = faltaSql(r.error) ? false : r.error ? null : true; }catch(e){ q.si = null; } return q.si !== false;
  }
  /* lo que se ve en este aparato antes de guardar; la base lo vuelve a revisar */
  function revisaDev(v, d){
    const P = (d.partes || []).map(p => ({de:p.de, forma:p.forma, monto:r2(p.monto)})).filter(p => p.monto), tot = sumaD(P), pg = pagos(v), c = cajaHoy();
    if(!v || !haySaldo(num(v.recibido))) return {error:v && haySaldo(devuelto(v)) ? "Ya se le regresó todo lo que había pagado." : "Este pedido no dejó dinero registrado.", codigo:"nada", cambio:true};
    if(d.visto != null && Math.abs(num(d.visto) - num(v.recibido)) > 0.004) return {error:"El dinero de este pedido cambió en otro aparato. Revísalo otra vez.", codigo:"cambio", cambio:true};
    if(!P.length || P.some(p => p.monto < 0)) return {error:"Escribe cuánto se le regresa.", codigo:"monto"}; if(P.some(p => !FORMAS.includes(p.forma))) return {error:"Escoge cómo se le regresa.", codigo:"forma"};
    if(haySaldo(tot - num(v.recibido)) || P.some(p => haySaldo(sumaD(P.filter(x => x.de === p.de)) - num((pg.find(x => x.de === p.de) || {}).queda)))) return {error:"Es más de lo que había pagado.", codigo:"monto"};
    if(c && c.cierre) return {error:CERRADA, codigo:"caja_cerrada"};
    return {ok:true, P, tot, efe:sumaD(P.filter(p => p.forma === "Efectivo")), c};
  }
  const enBitacora = (k, h) => ({id:uid(), texto:"Se registró una devolución al cliente. La autorizó " + h.autorizo + ".", autor:h.por, rol:rolActual(), fecha:h.fecha, hora:h.hora});
  /* sin nube (modo de ejemplo): lo mismo que hace la base, sobre copias */
  function anotaAqui(g, v, x, d, h){
    const c = x.c, t = c && typeof turnoAbierto === "function" ? turnoAbierto(c) : null, antes = !!c && !c.abierta;
    if(x.efe > 0 && c && !antes){ const hay = t ? num(t.fondo) + c.movs.filter(m => !m.turnoId || m.turnoId === t.id).reduce((s, m) => s + (m.tipo === "salida" || m.tipo === "retiro" ? -1 : 1)*num(m.monto), 0) : saldoCaja(c);
      if(haySaldo(x.efe - hay)) return {error:rolActual() === "admin" && !t ? "En la caja sólo debe haber " + mx(Math.max(0, hay)) + ". Regresa el resto por transferencia o anota la entrada de efectivo." : "No alcanza el efectivo de la caja. Regrésalo por transferencia o pide que metan efectivo.", codigo:"sin_efectivo"}; }
    const filas = x.P.map((p, i) => ({id:d.id + "-" + (i + 1), reg:d.id, fecha:h.fecha, hora:h.hora, monto:p.monto, forma:p.forma, de:p.de, por:h.por, autorizo:h.autorizo}));
    v.devoluciones = (v.devoluciones || []).concat(filas); v.recibido = v.total = Math.max(0, r2(num(v.recibido) - x.tot)); v.estado = "pagado"; v.utilidad = r2(v.recibido - num(v.costo));
    if(!haySaldo(v.recibido) && v.factura && v.factura.estado !== "facturada") v.factura = Object.assign({}, v.factura, {requiere:false});
    g.op.bitacora = (g.op.bitacora || []).concat(enBitacora(g, h)); g.cancelado = Object.assign({}, g.cancelado, {devoluciones:(g.cancelado.devoluciones || []).concat(filas.map(f => ({fecha:f.fecha, hora:f.hora, monto:f.monto, forma:f.forma}))), quedo:v.recibido});
    const guarda = () => { if(!c) return; filas.forEach(f => { const id = "dev-" + f.id; c.cobros = (c.cobros || []).concat({id, folio:v.folio, fecha:h.fecha, total:-f.monto, method:f.forma, shiftId:t ? t.id : "", aperturaRevision:num(c.aperturaRevision), dev:true});
      if(f.forma === "Efectivo") c.movs = (c.movs || []).concat(Object.assign({id, hora:h.hora, tipo:"salida", concepto:"Devolución a " + (v.cliente || g.cliente || "cliente"), folio:v.folio, monto:f.monto, dev:true}, t ? {turnoId:t.id, quien:cajeroDeTurno(t)} : {}, antes ? {antesDeAbrir:true} : {})); }); guardaCaja(c); };
    return {ok:true, guarda, monto:x.tot, efectivo:x.efe, antes:antes && x.efe > 0};
  }
  /* antes de preguntarle a la base, que suba lo que este aparato todavía no manda */
  async function alCorriente(folio){
    try{ if(typeof colaVentas === "function" && colaVentas().length) await vaciaCola(); if(colaVentas().some(x => x.venta && x.venta.folio === folio)) return "Todavía hay un cobro de este pedido sin subir. Espera un momento y vuelve a intentarlo.";
      const ctx = crContexto41(), f = hoyISO(); if(sesion() && sesion().admin && crLee41(ctx, "cajasPendientes41", []).includes(f)) await crEnvia41(ctx, f); }catch(e){ console.warn("antes de devolver", e); } return "";
  }
  const cajaDeBase = x => { try{ if(x.caja && x.fecha){ const ctx = crContexto41(); crFusiona41(ctx, x.fecha, x.caja); crGuarda41(ctx, "cajas", cajas); if(typeof renderCaja === "function" && !document.getElementById("tab-caj").hidden) renderCaja(); } }catch(e){ console.warn("caja de la devolución", e); } };
  const NOSE = "No supe si se guardó. Revisa tu internet y vuelve a tocar el botón: si ya se había guardado, no se repite.", SIN124 = "Tu base todavía no registra devoluciones (falta el SQL 124). No se guardó nada.";
  const delReg = (v, id) => sumaD(((v || {}).devoluciones || []).filter(d => d.reg === id));
  function pon(folio, g, v){
    if(g){ const i = guardadas.findIndex(x => x.folio === folio); if(i >= 0) guardadas[i] = g; else guardadas.push(g); }
    if(v){ const j = ventas.findIndex(x => x.folio === folio); if(j >= 0) ventas[j] = v; else ventas.push(v); }
    if(!DB){ lsSet("cots", guardadas); lsSet("ventas", ventas); }
  }
  const repinta = () => { for(const f of ["renderSaved", "renderProduccion", "renderVentas"]) try{ if(typeof window[f] === "function") window[f](); }catch(e){} };

  /* Regresar dinero de un pedido que ya estaba cancelado. d: {id, partes:[{de, forma, monto}], visto, pin, quien} */
  async function devuelve(g, d){
    const folio = g.folio, s = sesion(); if(!es(g)) return {error:"Sólo se regresa dinero de un pedido cancelado", cambio:true};
    if(DB && navigator.onLine === false) return {error:"Para registrar una devolución necesitas internet"}; if(window.__exigeVigenciaNuvoor && !window.__exigeVigenciaNuvoor()) return {error:"Tu plan está suspendido. Actualiza tu pago para guardar cambios."};
    if(DB){ const m = await alCorriente(folio); if(m) return {error:m}; }
    const v0 = ventas.find(v => v.folio === folio), por = usuarioActual().nombre || "Sin nombre"; if(DB && haySaldo(delReg(v0, d.id))) return {ok:true, folio, g, v:v0, monto:delReg(v0, d.id)};
    const x = revisaDev(v0, d); if(!x.ok) return x;
    if(DB && !demo()){ if(!s) return {error:SIN124};
      const r = await s.cliente.rpc("nuvoor_imprenta_devuelve", {p_cuenta:s.cuenta, p_folio:folio, p_id:d.id, p_partes:x.P, p_visto:num(d.visto), p_aparato:aparato(), p_pin:String(d.pin || "").trim() || null, p_quien:d.quien || null, p_por:por, p_fecha:hoyISO(), p_hora:horaAhora()});
      if(faltaSql(r.error)) return {error:SIN124}; if(r.error) return {error:r.error.code === "42501" ? r.error.message : NOSE};
      const y = r.data || {}; if(y.cot || y.venta) pon(folio, y.cot, y.venta); if(!y.ok) return {error:y.error || "No se pudo registrar", codigo:y.codigo, quienes:y.quienes, cambio:!!y.cambio, cot:y.cot}; cajaDeBase(y); repinta();
      return {ok:true, folio, g:y.cot, v:y.venta, monto:delReg(y.venta, d.id) || y.monto, efectivo:y.efectivo, antes:y.antes};
    }
    const a = await autorizaAqui(d.pin, d.quien); if(!a.ok) return a; const n = copia(g), v = copia(v0), q = anotaAqui(n, v, x, d, {fecha:hoyISO(), hora:horaAhora(), por, autorizo:a.nombre || "Administración"}); if(!q.ok) return q;
    if(DB){ await DB.collection("cotizaciones").doc(folio).set({cot:n, fecha:n.fecha, cliente:n.cliente || "", total:n._total || 0}); await DB.collection("ventas").doc(folio).set(cuerpoVenta(v)); }
    pon(folio, n, v); q.guarda(); repinta(); return {ok:true, folio, g:n, v, monto:q.monto, efectivo:q.efectivo, antes:q.antes};
  }

  /* ¿ya se gastó el material? Lo dice por dónde ha pasado el pedido: hasta Diseño, no */
  const gastado = g => { const antes = ["Pendiente", "En diseño", "Detenida"]; return !!g.op && (!antes.includes(g.op.estatus || "Pendiente") || (g.op.historial || []).some(x => x && x.estatus && !antes.includes(x.estatus)) || Object.keys(g.checklist || {}).some(i => +i >= 2 && g.checklist[i])); };

  /* ---------- cómo queda ---------- */
  function marca(g, k){
    const op = g.op; op.historial = (op.historial || []).concat({estatus:"Cancelado", fecha:k.fecha, hora:k.hora, por:k.por});
    op.bitacora = (op.bitacora || []).concat({id:uid(), texto:"Se canceló el pedido: " + punto(k.motivo) + " Lo autorizó " + k.autorizo + ".", autor:k.por, rol:rolActual(), fecha:k.fecha, hora:k.hora});
    g.estado = "cancelada"; g.cancelado = k; return g;
  }
  function marcaVenta(v, k){
    const rec = Math.round(num(v.recibido)*100)/100, costo = k.usado ? num(v.costo) : 0;
    v.cancelada = {fecha:k.fecha, hora:k.hora, motivo:k.motivo, autorizo:k.autorizo, totalAntes:Math.round(num(v.total)*100)/100};
    v.total = rec; v.costo = costo; v.utilidad = Math.round((rec - costo)*100)/100; v.estado = "pagado"; if(rec <= 0 && (v.factura || {}).estado !== "facturada") v.factura = {requiere:false}; return v;
  }

  /* g ya viene al día. Regresa {ok, g, v, regreso, empezado} o {error, codigo, quienes} */
  async function cancela(g, d){
    const motivo = limpio(d.motivo); if(motivo.length < 4) return {error:"Escribe por qué se cancela", codigo:"motivo"};
    if(es(g)) return {error:"Este pedido ya estaba cancelado", cambio:true}; if(!g.op || g.estado !== "confirmada") return {error:"Este pedido cambió en otro equipo", cambio:true};
    if(g.op.estatus === "Entregada") return {error:"Este pedido ya se entregó: ya no se puede cancelar"};
    if(DB && navigator.onLine === false) return {error:"Para cancelar un pedido necesitas internet"};
    if(window.__exigeVigenciaNuvoor && !window.__exigeVigenciaNuvoor()) return {error:"Tu plan está suspendido. Actualiza tu pago para guardar cambios."};
    const folio = g.folio, opAntes = copia(g.op), empezado = !!opEmpezada(g.op, g.checklist), usado = d.usado == null ? gastado(g) : !!d.usado, sal = opAntes.salidas || salidasDeBitacora(opAntes), por = usuarioActual().nombre || "Sin nombre", s = sesion(), dv = d.devuelve || null;
    let listo = null, xd = null, qd = null;
    if(dv){ if(DB){ const m = await alCorriente(folio); if(m) return {error:m}; } xd = revisaDev(ventas.find(v => v.folio === folio), dv); if(!xd.ok) return xd; }
    if(DB && s){
      const base = {p_cuenta:s.cuenta, p_folio:folio, p_motivo:motivo, p_aparato:aparato(), p_pin:String(d.pin || "").trim() || null, p_quien:d.quien || null, p_por:por, p_usado:usado};
      const r = dv ? await s.cliente.rpc("nuvoor_imprenta_cancela_devuelve", Object.assign(base, {p_id:dv.id, p_partes:xd.P, p_visto:num(dv.visto), p_fecha:hoyISO(), p_hora:horaAhora()})) : await s.cliente.rpc("nuvoor_imprenta_cancela_pedido", base);
      if(dv && faltaSql(r.error) && !demo()) return {error:SIN124 + " Escoge «No por ahora» para cancelar."};
      if(r.error && !faltaSql(r.error)) return {error:r.error.code === "42501" ? r.error.message : dv ? NOSE : "No se pudo cancelar. Revisa tu internet y vuelve a intentarlo."};
      if(!r.error){ const x = r.data || {}; if(!x.ok) return {error:x.error || "No se pudo cancelar", codigo:x.codigo, quienes:x.quienes, cambio:!!x.cot, cot:x.cot}; listo = {g:x.cot, v:x.venta || null}; if(dv){ cajaDeBase(x); qd = {monto:delReg(x.venta, dv.id) || x.monto, antes:x.antes}; } }
    }
    if(!listo){ if(dv && DB && !demo()) return {error:SIN124};
      const a = await autorizaAqui(d.pin, d.quien); if(!a.ok) return a;
      const k = {fecha:hoyISO(), hora:horaAhora(), motivo, por, autorizo:a.nombre || "Administración", autorizoId:a.id || "", etapa:g.op.estatus || "Pendiente", empezado, usado, dejo:0};
      const v0 = ventas.find(v => v.folio === folio), v = v0 ? copia(v0) : null; if(v) k.dejo = Math.round(num(v.recibido)*100)/100;
      const n = marca(copia(g), k); if(v) marcaVenta(v, k);
      if(dv){ qd = anotaAqui(n, v, xd, dv, k); if(!qd.ok) return qd; }
      if(DB){ try{ await DB.collection("cotizaciones").doc(folio).set({cot:n, fecha:n.fecha, cliente:n.cliente || "", total:n._total || 0}); if(v) await DB.collection("ventas").doc(folio).set(cuerpoVenta(v)); }catch(e){ return {error:(e && e.code === "rol" && e.message) || "No se guardó en la nube. Revisa tu internet y vuelve a intentarlo."}; } }
      listo = {g:n, v};
    }
    /* cada uno en su lugar: la pantalla y lo guardado dicen lo mismo */
    pon(folio, listo.g, listo.v); if(qd && qd.guarda) qd.guarda();
    let regreso = 0; if(!usado) try{ regreso = await regresaSalidas(opAntes, sal); }catch(e){ console.warn("material de regreso", e); }
    repinta(); return {ok:true, folio, g:listo.g, v:listo.v, regreso, empezado, devuelto:qd ? qd.monto : 0, antes:!!(qd && qd.antes)};
  }

  window.NuvoorCancela = {es, pagos, devuelto, dineroT, devuelve, puedeDevolver, formas:FORMAS, cajaCerrada:() => !!(cajaHoy() || {}).cierre, gastado, cancela, sello, pidePin, nombres, puedeAutorizar};
})();
