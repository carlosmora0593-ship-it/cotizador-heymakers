/* Cancelar un pedido confirmado (29 dic 2026).
   Carlos: «para cancelar el pedido es importante tener autorización del dueño o administrador o gerente y ese folio no se
   puede borrar ni reemplazar ni saltar, se actualiza el PDF como cancelado y con una nota de por qué se canceló».

   · El pedido se queda guardado con estado «cancelada», su mismo folio y g.cancelado {fecha, hora, motivo, por, autorizo, etapa, empezado, dejo}.
   · Lo autoriza el PIN de un administrador o de quien esté marcado «Gerente» en Personal. Con el SQL 123 lo revisa y lo guarda
     la base; sin él, sólo se puede desde el aparato del negocio y el PIN lo revisa la base con el PIN único (SQL 100).
   · Material: quien cancela dice si ya se usó. De inicio regresa al inventario, salvo que el pedido ya haya pasado por impresión.
   · Dinero: lo que ya pagó se queda registrado; lo que faltaba deja de contarse como deuda.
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
  function sello(html, k, folio){
    const linea = t => '<p style="margin:3px 0 0;font:400 12.5px/1.45 Arial,Helvetica,sans-serif;color:#3b1212">' + t + "</p>";
    return '<div style="position:relative"><div class="nvCancelado" style="border:2px solid #b91c1c;border-radius:6px;background:#fdf2f2;padding:11px 14px;margin:0 0 16px;page-break-inside:avoid">' +
      '<p style="margin:0;font:700 19px/1.2 Arial,Helvetica,sans-serif;color:#b91c1c;letter-spacing:.02em">CANCELADO' + (folio ? ' <span style="font-weight:600;font-size:14px">' + esc(folio) + "</span>" : "") + "</p>" +
      linea("<b>Motivo:</b> " + esc(punto(k.motivo))) + linea("Se canceló el " + esc(largaF(k.fecha)) + (k.hora ? " a las " + esc(doce(k.hora)) : "") + (k.autorizo ? " · Lo autorizó " + esc(k.autorizo) : "") + ". Este documento ya no es válido.") + "</div>" + html +
      '<div aria-hidden="true" style="position:absolute;left:0;right:0;top:300px;text-align:center;transform:rotate(-24deg);font:800 104px/1 Arial,Helvetica,sans-serif;letter-spacing:.04em;color:rgba(185,28,28,.15);pointer-events:none">CANCELADO</div></div>';
  }
  const papel = (id, g) => { const n = document.getElementById(id); if(n && es(g) && !n.querySelector(".nvCancelado")) n.innerHTML = sello(n.innerHTML, g.cancelado || {}, (g.op || {}).folio || g.folio); };
  const hoja0 = window.hoja, orden0 = window.ordenHoja;
  if(typeof hoja0 === "function") window.hoja = function(g){ const r = hoja0.apply(this, arguments); papel("hoja", g || cot); return r; };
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
    const folio = g.folio, opAntes = copia(g.op), empezado = !!opEmpezada(g.op, g.checklist), usado = d.usado == null ? gastado(g) : !!d.usado, sal = opAntes.salidas || salidasDeBitacora(opAntes), por = usuarioActual().nombre || "Sin nombre", s = sesion();
    let listo = null;
    if(DB && s){
      const r = await s.cliente.rpc("nuvoor_imprenta_cancela_pedido", {p_cuenta:s.cuenta, p_folio:folio, p_motivo:motivo, p_aparato:aparato(), p_pin:String(d.pin || "").trim() || null, p_quien:d.quien || null, p_por:por, p_usado:usado});
      if(r.error && !faltaSql(r.error)) return {error:r.error.code === "42501" ? r.error.message : "No se pudo cancelar. Revisa tu internet y vuelve a intentarlo."};
      if(!r.error){ const x = r.data || {}; if(!x.ok) return {error:x.error || "No se pudo cancelar", codigo:x.codigo, quienes:x.quienes, cambio:!!x.cot, cot:x.cot}; listo = {g:x.cot, v:x.venta || null}; }
    }
    if(!listo){
      const a = await autorizaAqui(d.pin, d.quien); if(!a.ok) return a;
      const k = {fecha:hoyISO(), hora:horaAhora(), motivo, por, autorizo:a.nombre || "Administración", autorizoId:a.id || "", etapa:g.op.estatus || "Pendiente", empezado, usado, dejo:0};
      const v0 = ventas.find(v => v.folio === folio), v = v0 ? copia(v0) : null; if(v) k.dejo = Math.round(num(v.recibido)*100)/100;
      const n = marca(copia(g), k); if(v) marcaVenta(v, k);
      if(DB){ try{ await DB.collection("cotizaciones").doc(folio).set({cot:n, fecha:n.fecha, cliente:n.cliente || "", total:n._total || 0}); if(v) await DB.collection("ventas").doc(folio).set(cuerpoVenta(v)); }catch(e){ return {error:(e && e.code === "rol" && e.message) || "No se guardó en la nube. Revisa tu internet y vuelve a intentarlo."}; } }
      listo = {g:n, v};
    }
    /* cada uno en su lugar: la pantalla y lo guardado dicen lo mismo */
    const i = guardadas.findIndex(x => x.folio === folio); if(i >= 0) guardadas[i] = listo.g; else guardadas.push(listo.g);
    if(listo.v){ const j = ventas.findIndex(x => x.folio === folio); if(j >= 0) ventas[j] = listo.v; else ventas.push(listo.v); }
    if(!DB){ lsSet("cots", guardadas); lsSet("ventas", ventas); }
    let regreso = 0; if(!usado) try{ regreso = await regresaSalidas(opAntes, sal); }catch(e){ console.warn("material de regreso", e); }
    for(const f of ["renderSaved", "renderProduccion", "renderVentas"]) try{ if(typeof window[f] === "function") window[f](); }catch(e){}
    return {ok:true, folio, g:listo.g, v:listo.v, regreso, empezado};
  }

  window.NuvoorCancela = {es, gastado, cancela, sello, pidePin, nombres, puedeAutorizar};
})();
