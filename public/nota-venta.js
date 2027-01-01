/* Nota de venta y folios ligados · Nuvoor Imprenta (19 dic 2026)
   Carlos: «al momento del anticipo [...] que lleve el número de folio de la orden
   de trabajo para identificarlo. Y en la nota de venta también debería salir el
   folio de la orden de compra del proveedor [...] para cuando se hacen auditorías».

   Qué hace:
   · Al registrar el anticipo (o el pago total, o el crédito) de un pedido, la
     venta recibe su nota de venta con folio propio: NV-<serie><número>.
   · Cada requisición que se autoriza para un pedido recibe su folio de orden de
     compra al proveedor: OC-<serie><número>. La requisición conserva su REQ.
   · La nota, la orden de producción y la orden de compra se nombran entre sí:
     COT → NV → OP → OC, y la factura (si la piden) sale de la nota.
   · Si el SQL 70 está puesto, el folio lo reparte la base (nunca se repite
     aunque cobren dos aparatos a la vez y queda apuntado aunque se borre la
     venta). Sin el SQL, se reparte con lo que ve este aparato, como los demás.

   No toca la facturación: sólo lee el estado de la factura de la venta.
   Las funciones del archivo principal que usa (ventas, guardadas, compras,
   siguienteFolio, muestraDoc…) existen porque este archivo se carga al final. */
(function(){'use strict';
if(typeof window === 'undefined' || typeof PREFIJO_FOLIO === 'undefined') return;

/* ---------- utilidades ---------- */
const hoy = () => (typeof hoyISO === 'function' ? hoyISO() : new Date().toISOString().slice(0,10));
const hora = () => (typeof horaAhora === 'function' ? horaAhora() : '');
const quien = () => { try{ return (usuarioActual()||{}).nombre || ''; }catch(e){ return ''; } };
const MES_C = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
function fechaLarga(iso){
  const m = String(iso||'').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? (+m[3]) + ' ' + MES_C[+m[2]-1] + ' ' + m[1] : String(iso||'');
}
const r2 = n => Math.round((Number(n)||0)*100)/100;
const OC_ESTADOS = ['autorizada','enviada','parcial','recibida','pagada'];
/* Al ver o mandar una compra vieja que ya llegó o se pagó no se le inventa
   un folio con la fecha de hoy: sólo a las que siguen abiertas. */
const OC_ABIERTAS = ['autorizada','enviada','parcial'];

/* ---------- folios ---------- */
function foliosNV(){ return (ventas||[]).map(v=> v && v.nota && v.nota.folio); }
function foliosOC(){ try{ return compras().map(r=> r && r.oc && r.oc.folio); }catch(e){ return []; } }
function folioLocal(tipo){
  if(letrasFolio()) return siguienteFolio(tipo);
  return folioPorFecha(PREFIJO_FOLIO[tipo], tipo === 'nv' ? foliosNV() : foliosOC());
}

/* La base reparte el folio cuando el SQL 70 está puesto. Si no está (o no hay
   sesión en la nube), regresa null y se queda el folio de este aparato. */
let sinSql = false;
async function folioServidor(tipo, documento, local, ligas){
  if(sinSql) return null;
  const s = typeof window.__personalSesionImprenta === 'function' ? window.__personalSesionImprenta() : null;
  if(!s || !s.cliente || !s.cuenta) return null;
  const m = String(local).match(/^(.*?)(\d+)$/);
  if(!m) return null;
  const pre = m[1], digitos = m[2].length, minimo = parseInt(m[2], 10);
  try{
    const {data, error} = await s.cliente.rpc('nuvoor_emite_folio', {
      p_cuenta: s.cuenta, p_tipo: tipo, p_prefijo: pre, p_digitos: digitos,
      p_minimo: minimo, p_documento: String(documento), p_ligas: ligas || {}});
    if(error){
      if(error.code === 'PGRST202' || /could not find the function|does not exist/i.test(error.message||'')) sinSql = true;
      else console.warn('folio en la nube', error);
      return null;
    }
    if(data && data.ok && data.folio) return String(data.folio);
    if(data && data.motivo === 'agotado' && typeof creceSerie === 'function'){
      creceSerie();
      return folioServidor(tipo, documento, folioLocal(tipo), ligas);
    }
  }catch(e){ console.warn('folio en la nube', e); }
  return null;
}

/* ---------- lo que está ligado a un pedido ---------- */
function pedidoDe(folio){
  return (guardadas||[]).find(g=>g.folio===folio) || (typeof cot !== 'undefined' && cot && cot.folio===folio ? cot : null);
}
function ventaDe(folio){ return (ventas||[]).find(v=>v.folio===folio) || null; }
function comprasDe(folio){
  try{ return compras().filter(r=> r.pedido === folio); }catch(e){ return []; }
}
function estaAnulada(r){ return r.estado === 'cancelada' || r.estado === 'rechazada'; }
function ligasDe(folio){
  const g = pedidoDe(folio), v = ventaDe(folio);
  const op = g && g.op ? g.op.folio : '';
  const ocs = comprasDe(folio).map(r=>({
    folio: r.oc && r.oc.folio ? r.oc.folio : '', req: r.folio, estado: r.estado,
    anulada: estaAnulada(r), prov: ((typeof provDe === 'function' ? provDe(r.provId) : null) || {}).nombre || '',
    total: typeof totalReq === 'function' ? totalReq(r) : 0}));
  const fac = v && v.factura && v.factura.requiere ? v.factura : (g && g.factura && g.factura.requiere ? g.factura : null);
  const ocCliente = g && g.op ? (g.op.docs||[]).filter(d=>d.clase==='oc').map(d=>d.nombre||'archivo') : [];
  return {g, v, cot: folio, op, ocs, fac, ocCliente,
          nota: (v && v.nota && v.nota.folio) || (g && g.notaVenta && g.notaVenta.folio) || ''};
}
function txtFactura(f){
  if(!f) return 'No la pidió';
  if(f.estado === 'facturada') return f.serie ? 'Facturada · ' + f.serie : 'Facturada';
  return 'Por facturar';
}

/* ---------- emitir la nota ---------- */
const enCurso = new Set();
async function guardaVenta(v){
  if(typeof subeVenta === 'function'){      /* sin internet queda en el aparato y sube sola (26 dic 2026) */
    if(!await subeVenta(v)) toast('Sin internet: la nota quedó guardada en este aparato y sube sola al volver la conexión.');
  } else if(typeof lsSet === 'function') lsSet('ventas', ventas);
}
async function emiteNota(v, q){
  if(!v || !v.folio || v.mostrador) return null;
  if(v.nota && v.nota.folio){
    if(q && !(q.notaVenta && q.notaVenta.folio)) q.notaVenta = {folio: v.nota.folio, fecha: v.nota.fecha};
    return v.nota;
  }
  if(enCurso.has(v.folio)) return null;
  enCurso.add(v.folio);
  try{
    const L = ligasDe(v.folio);
    const local = folioLocal('nv');
    const nube = await folioServidor('nv', v.folio, local, {cot: v.folio, op: L.op || null});
    if(v.nota && v.nota.folio) return v.nota;   // otra llamada ganó mientras esperábamos
    const ab = (v.abonos||[])[0];
    v.nota = {folio: nube || local, fecha: hoy(), hora: hora(), por: quien(), enNube: !!nube,
              venta: v.fecha, total: r2(v.total), recibido: r2(v.recibido),
              forma: (ab && ab.pago) || v.pago || '', factura: !!(v.factura && v.factura.requiere),
              op: L.op || ''};
    const g = q || pedidoDe(v.folio);
    if(g) g.notaVenta = {folio: v.nota.folio, fecha: v.nota.fecha};
    await guardaVenta(v);
    return v.nota;
  } finally { enCurso.delete(v.folio); }
}

/* ---------- la orden de compra al proveedor ---------- */
function aseguraOC(r, alAutorizar){
  if(!r || (r.oc && r.oc.folio)) return false;
  if((alAutorizar ? OC_ESTADOS : OC_ABIERTAS).indexOf(r.estado) < 0) return false;
  const folio = folioLocal('oc');
  r.oc = {folio, fecha: hoy(), hora: hora()};
  r.bitacora = r.bitacora || [];
  r.bitacora.push({f: hoy()+' '+hora(), t: 'Se le dio el folio de orden de compra ' + folio + '.'});
  if(typeof persist === 'function') persist();
  const L = r.pedido ? ligasDe(r.pedido) : null;
  folioServidor('oc', r.folio, folio, {req: r.folio, cot: r.pedido || null, op: L && L.op || null, nv: L && L.nota || null})
    .then(f=>{
      if(!f || !r.oc || r.oc.folio === f) return;
      r.bitacora.push({f: hoy()+' '+hora(), t: 'El folio ' + r.oc.folio + ' ya lo había usado otro aparato: queda como ' + f + '.'});
      r.oc.folio = f;
      if(typeof persist === 'function') persist();
      if(typeof renderCompras === 'function') try{ renderCompras(); }catch(e){}
    });
  return true;
}
function aseguraTodasOC(){
  let n = 0;
  try{ compras().forEach(r=>{ if(aseguraOC(r, false)) n++; }); }catch(e){}
  return n;
}
const tituloReq = r => (r && r.oc && r.oc.folio) ? 'Orden de compra' : 'Requisición de compra';
const folioReqTxt = r => (r && r.oc && r.oc.folio) ? r.oc.folio + ' · requisición ' + r.folio : (r ? r.folio : '');
/* Renglones para la tabla de la requisición: a qué trabajo va. */
function ligasReqFilas(r, th){
  if(!r || !r.pedido) return '';
  const L = ligasDe(r.pedido);
  const det = [L.op ? 'Orden de producción ' + L.op : '', L.nota ? 'Nota de venta ' + L.nota : '', 'Cotización ' + r.pedido]
    .filter(Boolean).join(' · ');
  const cli = L.g && L.g.cliente ? ' · ' + L.g.cliente : '';
  return '<tr><th' + (th||'') + '>Para el trabajo</th><td>' + esc(det + cli) + '</td></tr>';
}
function ligasReqTexto(r){
  if(!r) return '';
  const L = r.pedido ? ligasDe(r.pedido) : null;
  return (L ? '\nPara el trabajo: ' + (L.op || r.pedido) : '') +
    (r.oc && r.oc.folio ? '\nPor favor anota la orden de compra ' + r.oc.folio + ' en tu factura.' : '');
}

/* ---------- lo que se ve en la orden de producción (sin precios) ---------- */
function ligasOrden(g){
  if(!g) return '';
  const L = ligasDe(g.folio);
  const ocs = L.ocs.filter(o=>!o.anulada).map(o=>o.folio || o.req);
  if(!L.nota && !ocs.length) return '';
  return '<p style="margin:4px 0 0;font-size:11.5px"><b>Folios ligados:</b> ' +
    [L.nota ? 'Nota de venta ' + esc(L.nota) : '', ocs.length ? 'Compras ' + esc(ocs.join(', ')) : ''].filter(Boolean).join(' · ') + '</p>';
}

/* ---------- el documento ---------- */
const PRINT = '<style>' +
  '.nvDoc{font-family:"DM Sans","Nunito Sans",system-ui,sans-serif;color:#0c1220;font-size:12.5px;line-height:1.45}' +
  '.nvDoc *{box-sizing:border-box}' +
  '.nvCab{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;padding:6px 0 14px;border-bottom:1.5px solid #0c1220}' +
  '.nvEt{display:inline-block;font-size:10.5px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#D6127F}' +
  '.nvCab h1{font-size:26px;line-height:1.05;margin:2px 0 4px;font-weight:800;letter-spacing:-.02em}' +
  '.nvFolio{font-family:"IBM Plex Mono",ui-monospace,monospace;font-weight:600;letter-spacing:-.01em}' +
  '.nvCab small{color:#5a6670;font-size:11.5px}' +
  '.nvEstado{border-radius:999px;padding:6px 12px;font-weight:700;font-size:12px;white-space:nowrap;border:1.5px solid currentColor}' +
  '.nvEstado.anticipo{color:#a15c00}.nvEstado.pagado{color:#127a3e}.nvEstado.credito{color:#3a4ab0}' +
  '.nvLigas{margin:14px 0 4px}' +
  '.nvTit{font-size:10.5px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#5a6670;margin:0 0 7px}' +
  '.nvCadena{display:flex;flex-wrap:wrap;align-items:stretch;gap:6px}' +
  '.nvEsl{display:flex;flex-direction:column;min-width:118px;padding:7px 10px;border-radius:10px;border:1px solid #d5dde4;background:#f6f8fa}' +
  '.nvEsl span{font-size:10px;color:#5a6670;font-weight:600}' +
  '.nvEsl b{font-family:"IBM Plex Mono",ui-monospace,monospace;font-size:12.5px;font-weight:600}' +
  '.nvEsl small{font-size:10px;color:#5a6670}' +
  '.nvEsl.yo{background:#fde8f3;border-color:#f3b6d6}.nvEsl.yo b{color:#a50d62}' +
  '.nvEsl.falta{border-style:dashed;background:transparent}.nvEsl.falta b{color:#7e8b95;font-family:inherit;font-weight:600}' +
  '.nvEsl.anulada b{text-decoration:line-through;color:#7e8b95}' +
  '.nvFlecha{align-self:center;color:#b0bcc6;font-size:14px}' +
  '.nvGrid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:14px 0}' +
  '.nvCaja{border:1px solid #d5dde4;border-radius:12px;padding:10px 12px}' +
  '.nvCaja .nvTit{margin-bottom:4px}.nvCaja p{margin:0}.nvCaja b{font-size:13.5px}' +
  '.nvTabla{width:100%;border-collapse:collapse;margin-top:4px}' +
  '.nvTabla th{font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:#5a6670;text-align:left;padding:6px 8px;border-bottom:1.5px solid #0c1220}' +
  '.nvTabla td{padding:8px;border-bottom:1px solid #e3e9ee;vertical-align:top}' +
  '.nvTabla .num{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}' +
  '.nvPie{display:grid;grid-template-columns:1.2fr 1fr;gap:16px;margin-top:12px;align-items:start}' +
  '.nvTot{border-radius:12px;background:#f6f8fa;padding:10px 12px}' +
  '.nvTot div{display:flex;justify-content:space-between;padding:3px 0;font-variant-numeric:tabular-nums}' +
  '.nvTot .grande{font-size:15px;font-weight:800;border-top:1px solid #d5dde4;margin-top:4px;padding-top:7px}' +
  '.nvTot .saldo{font-size:15px;font-weight:800;color:#a50d62}.nvTot .saldo.cero{color:#127a3e}' +
  '.nvPagos{width:100%;border-collapse:collapse}.nvPagos td{padding:4px 0;border-bottom:1px dashed #e3e9ee;font-size:11.5px}' +
  '.nvPagos td:last-child{text-align:right;font-variant-numeric:tabular-nums}' +
  '.nvLegal{margin:16px 0 0;font-size:10.5px;color:#5a6670}' +
  '.nvFirmas{display:flex;gap:40px;margin-top:38px}.nvFirmas div{flex:1;border-top:1px solid #8a96a0;padding-top:5px;font-size:11px;color:#5a6670}' +
  '.nvEmision{margin-top:10px;font-size:10.5px;color:#7e8b95}' +
  '@media print{.nvEsl,.nvTot,.nvEsl.yo{-webkit-print-color-adjust:exact;print-color-adjust:exact}}' +
  '@media (max-width:560px){.nvGrid,.nvPie{grid-template-columns:1fr}.nvCab{flex-direction:column;align-items:flex-start}}' +
  '</style>';

function eslabon(et, folio, extra, clase){
  return '<div class="nvEsl' + (clase ? ' ' + clase : '') + '"><span>' + esc(et) + '</span><b>' + esc(folio) + '</b>' +
    (extra ? '<small>' + esc(extra) + '</small>' : '') + '</div>';
}
function cadena(L, conNota){
  const flecha = '<i class="nvFlecha" aria-hidden="true">›</i>';
  const e = [eslabon('Cotización', L.cot)];
  if(conNota) e.push(eslabon('Nota de venta', L.nota || 'Sin emitir', '', L.nota ? 'yo' : 'falta'));
  e.push(L.op ? eslabon('Orden de producción', L.op) : eslabon('Orden de producción', 'Sin confirmar', '', 'falta'));
  const oc = L.ocs.length
    ? L.ocs.map(o=> eslabon(o.folio ? 'Orden de compra' : 'Requisición', o.folio || o.req,
        (o.prov || '') + (o.anulada ? ' · ' + (o.estado === 'rechazada' ? 'rechazada' : 'cancelada') : ''),
        o.anulada ? 'anulada' : ''))
    : [eslabon('Compras al proveedor', 'Ninguna', '', 'falta')];
  const f = L.fac;
  const fac = eslabon('Factura', f ? (f.estado === 'facturada' ? (f.serie || 'Facturada') : 'Por facturar') : 'No la pidió', '',
    f && f.estado === 'facturada' ? '' : 'falta');
  return '<div class="nvCadena">' + e.join(flecha) + flecha + oc.join('') + flecha + fac + '</div>';
}

function documentoNota(v){
  const L = ligasDe(v.folio), n = v.nota || {};
  const g = L.g || {};
  const canc = v.cancelada || null, regreso = window.NuvoorCancela ? NuvoorCancela.devuelto(v) : 0;       // pedido cancelado: la nota conserva su importe y dice por qué se canceló
  if(canc) v = Object.assign({}, v, {total: r2(canc.totalAntes)});
  const total = r2(v.total), pagado = r2(num(v.recibido) + regreso), saldo = canc ? 0 : typeof saldoDe === 'function' ? saldoDe(v) : Math.max(0, r2(total - pagado));
  const credito = v.pago === 'Crédito' && !pagado;
  const est = canc ? ['anticipo','Cancelada'] : saldo <= 0.004 ? ['pagado','Pagada completa'] : credito ? ['credito','A crédito · ' + mx(saldo)] : ['anticipo','Anticipo · faltan ' + mx(saldo)];
  const ps = (typeof partidasDe === 'function' ? partidasDe(v) : []) || [];
  const filas = ps.length ? ps.map(p=>'<tr><td>' + esc(p.nom||'Concepto') + (p.cat ? '<br><small style="color:#7e8b95">' + esc(p.cat) + '</small>' : '') +
      '</td><td class="num">' + (Number(p.piezas)||0).toLocaleString('es-MX') + '</td><td class="num">' + mx(p.total) + '</td></tr>').join('')
    : '<tr><td>' + esc(v.articulo || 'Trabajo') + '</td><td class="num">' + (Number(v.piezas)||0).toLocaleString('es-MX') + '</td><td class="num">' + mx(total) + '</td></tr>';
  const IV = typeof ivaDeVenta === 'function' ? ivaDeVenta(v) : {on:!!(P && P.ivaOn), pct:num(P && P.iva, 16)}, ivaOn = IV.on, tasa = IV.pct;
  const sub = ivaOn ? r2(total/(1+tasa/100)) : total;
  const pagos = (v.abonos||[]).filter(a=>num(a.monto) > 0);
  const f = L.fac;
  const cliente = v.cliente || g.cliente || 'Público en general';
  const contacto = g.contacto || '';
  const vend = (v.vendedor && v.vendedor.nombre) || '';
  const papel = '<div class="nvDoc">' + membrete() +
    '<header class="nvCab"><div><span class="nvEt">Nota de venta</span>' +
      '<h1 class="nvFolio">' + esc(n.folio || 'Sin folio') + '</h1>' +
      '<small>' + esc((P.empresa && P.empresa.nombre) || '') + ' · emitida el ' + esc(fechaLarga(n.fecha)) + (n.hora ? ' a las ' + esc(n.hora) : '') + '</small></div>' +
      '<span class="nvEstado ' + est[0] + '">' + esc(est[1]) + '</span></header>' +
    '<section class="nvLigas"><p class="nvTit">Folios ligados</p>' + cadena(L, true) +
      (L.ocCliente.length ? '<p style="margin:7px 0 0;font-size:11px;color:#5a6670">Orden de compra del cliente: ' + esc(L.ocCliente.join(', ')) + '</p>' : '') +
    '</section>' +
    '<section class="nvGrid">' +
      '<div class="nvCaja"><p class="nvTit">Cliente</p><p><b>' + esc(cliente) + '</b></p>' +
        (contacto ? '<p>' + esc(contacto) + '</p>' : '') +
        (f && f.rfc ? '<p>RFC ' + esc(f.rfc) + (f.razon ? ' · ' + esc(f.razon) : '') + '</p>' : '') + '</div>' +
      '<div class="nvCaja"><p class="nvTit">Trabajo</p><p><b>' + esc(v.ref || g.ref || v.articulo || 'Pedido') + '</b></p>' +
        (g.entrega ? '<p>Entrega: ' + esc(fechaLarga(g.entrega)) + (g.entregaHora ? ' · ' + esc(g.entregaHora) : '') + '</p>' : '') +
        (vend ? '<p>Atendió: ' + esc(vend) + '</p>' : '') + '</div>' +
    '</section>' +
    '<table class="nvTabla"><thead><tr><th>Concepto</th><th class="num">Piezas</th><th class="num">Importe</th></tr></thead><tbody>' + filas + '</tbody></table>' +
    '<div class="nvPie"><div>' +
      '<p class="nvTit">Pagos</p>' +
      (pagos.length ? '<table class="nvPagos"><tbody>' + pagos.map(a=>'<tr><td>' + esc(fechaLarga(a.fecha)) + ' · ' + esc(a.pago||'') +
          (a.nota ? ' · ' + esc(a.nota) : '') + '</td><td>' + mx(a.monto) + '</td></tr>').join('') +
          (v.devoluciones||[]).map(d=>'<tr><td>' + esc(fechaLarga(d.fecha)) + ' · ' + esc(d.forma||'') + ' · Devolución</td><td>−' + mx(d.monto) + '</td></tr>').join('') + '</tbody></table>'
        : '<p style="margin:0;font-size:11.5px;color:#5a6670">' + (credito ? 'Se cargó a su crédito.' : 'Sin pagos registrados.') + '</p>') +
      '<p class="nvTit" style="margin-top:12px">Factura</p><p style="margin:0;font-size:12px">' + esc(txtFactura(f)) +
        (f && f.estado !== 'facturada' ? ' · sale de esta nota con los datos fiscales del cliente' : '') + '</p>' +
    '</div><div class="nvTot">' +
      (ivaOn ? '<div><span>Subtotal</span><span>' + mx(sub) + '</span></div><div><span>IVA ' + tasa + '%</span><span>' + mx(total - sub) + '</span></div>' : '') +
      '<div class="grande"><span>Total</span><span>' + mx(total) + '</span></div>' +
      '<div><span>Pagado</span><span>' + mx(pagado) + '</span></div>' + (regreso > 0 ? '<div><span>Se le regresó</span><span>−' + mx(regreso) + '</span></div>' : '') +
      '<div class="saldo' + (saldo <= 0.004 ? ' cero' : '') + '"><span>' + (canc ? 'Por pagar' : 'Saldo') + '</span><span>' + mx(saldo) + '</span></div>' +
    '</div></div>' +
    '<p class="nvLegal">Este documento no es un comprobante fiscal.' + (f ? ' La factura se emite aparte, ligada a esta nota.' : '') + '</p>' +
    '<div class="nvFirmas"><div>Recibí conforme · cliente</div><div>Atendió · ' + esc(vend || n.por || '') + '</div></div>' +
    '<p class="nvEmision">Al emitirse: total ' + mx(n.total) + ', pagado ' + mx(n.recibido) + (n.forma ? ' en ' + esc(n.forma) : '') +
      (n.por ? ' · la emitió ' + esc(n.por) : '') + (n.enNube ? ' · folio apuntado en la nube' : '') + '.</p>' +
    (!canc && f && f.estado !== 'facturada' && typeof abreFactura === 'function' && (typeof rolActual !== 'function' || rolActual() !== 'produccion')
      ? '<div class="no-print" style="margin-top:16px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" type="button" data-nvfactura="' + esc(v.folio) + '">Facturar desde esta nota</button></div>' : '') +
  '</div>';
  return PRINT + (canc && window.NuvoorCancela ? NuvoorCancela.sello(papel, canc, n.folio, NuvoorCancela.dineroT(v)) : papel);
}

/* La orden de compra al proveedor, con el mismo estilo que la nota. La
   requisición que todavía no se autoriza sigue con su papel de siempre. */
function documentoOC(r){
  const pv = (typeof provDe === 'function' ? provDe(r.provId) : null) || {};
  const L = r.pedido ? ligasDe(r.pedido) : null;
  const e = (typeof ESTADO_REQ === 'object' && ESTADO_REQ[r.estado]) || {txt: r.estado};
  const filas = (r.partidas||[]).map(x=>'<tr><td>' + esc(x.desc) + '</td><td class="num">' + num(x.cant) +
    '</td><td class="num">' + mx(num(x.costo)) + '</td><td class="num">' + mx(num(x.cant)*num(x.costo)) + '</td></tr>').join('');
  const flecha = '<i class="nvFlecha" aria-hidden="true">›</i>';
  const eslab = L ? [eslabon('Cotización', L.cot),
      L.nota ? eslabon('Nota de venta', L.nota) : eslabon('Nota de venta', 'Sin emitir', '', 'falta'),
      L.op ? eslabon('Orden de producción', L.op) : eslabon('Orden de producción', 'Sin confirmar', '', 'falta')].join(flecha) + flecha : '';
  const aut = r.autoriza && r.autoriza.quien ? esc(r.autoriza.quien) + ' · ' + esc(r.autoriza.fecha||'') : 'No la necesitó';
  return PRINT + '<div class="nvDoc">' + membrete() +
    '<header class="nvCab"><div><span class="nvEt">Orden de compra</span>' +
      '<h1 class="nvFolio">' + esc(r.oc.folio) + '</h1>' +
      '<small>' + esc((P.empresa && P.empresa.nombre) || '') + ' · requisición ' + esc(r.folio) + ' · ' + esc(fechaLarga(r.oc.fecha)) + '</small></div>' +
      '<span class="nvEstado ' + (r.estado === 'pagada' || r.estado === 'recibida' ? 'pagado' : 'credito') + '">' + esc(e.txt || r.estado) + '</span></header>' +
    '<section class="nvLigas"><p class="nvTit">' + (L ? 'Para el trabajo' : 'Folios') + '</p><div class="nvCadena">' + eslab +
      eslabon('Orden de compra', r.oc.folio, pv.nombre || '', 'yo') + '</div>' +
      (L && L.g && L.g.cliente ? '<p style="margin:7px 0 0;font-size:11px;color:#5a6670">Cliente del trabajo: ' + esc(L.g.cliente) + '</p>' :
       (!L ? '<p style="margin:7px 0 0;font-size:11px;color:#5a6670">Compra para el taller, sin trabajo ligado.</p>' : '')) +
    '</section>' +
    '<section class="nvGrid">' +
      '<div class="nvCaja"><p class="nvTit">Proveedor</p><p><b>' + esc(pv.nombre || '—') + '</b></p>' +
        (pv.contacto ? '<p>' + esc(pv.contacto) + '</p>' : '') + (pv.rfc ? '<p>RFC ' + esc(pv.rfc) + '</p>' : '') +
        (pv.tel ? '<p>Tel. ' + esc(pv.tel) + '</p>' : '') + '</div>' +
      '<div class="nvCaja"><p class="nvTit">Entrega</p><p><b>' + esc(r.para ? fechaLarga(r.para) : 'Por acordar') + '</b>' + (r.urge === 'urge' ? ' · urgente' : '') + '</p>' +
        '<p>La pide: ' + esc(r.solicita || '—') + '</p><p>Autorizó: ' + aut + '</p>' +
        (r.nota ? '<p>' + esc(r.nota) + '</p>' : '') + '</div>' +
    '</section>' +
    '<table class="nvTabla"><thead><tr><th>Concepto</th><th class="num">Cantidad</th><th class="num">Costo c/u</th><th class="num">Importe</th></tr></thead><tbody>' + filas + '</tbody></table>' +
    '<div class="nvPie"><div><p class="nvTit">Para tu factura</p><p style="margin:0;font-size:12px">Anota la orden de compra <b>' + esc(r.oc.folio) + '</b> en tu factura o remisión.</p></div>' +
      '<div class="nvTot"><div class="grande" style="border:0;margin:0;padding:3px 0"><span>Total estimado</span><span>' + mx(typeof totalReq === 'function' ? totalReq(r) : 0) + '</span></div></div></div>' +
    '<div class="nvFirmas"><div>Quien la pide</div><div>Quien autoriza</div><div>Quien recibe</div></div>' +
  '</div>';
}

async function abreNota(folio){
  if(typeof rolActual === 'function' && rolActual() === 'produccion'){ toast('La nota de venta la ven ventas y administración'); return; }
  const v = ventaDe(folio);
  if(!v){ toast('Este pedido todavía no tiene pago registrado: la nota sale al dejar el anticipo.'); return; }
  if(!(v.nota && v.nota.folio)){
    const ok = typeof nConfirma === 'function'
      ? await nConfirma('Esta venta es de antes de las notas de venta. ¿Le saco su nota con folio ahora? Queda con la fecha de hoy.')
      : true;
    if(!ok) return;
    await emiteNota(v, pedidoDe(folio));
    if(typeof guardaCot === 'function' && typeof cot !== 'undefined' && cot && cot.folio === folio) try{ await guardaCot(); }catch(e){}
    if(typeof renderVentas === 'function' && !(document.getElementById('tab-ven')||{}).hidden) try{ renderVentas(); }catch(e){}
  }
  if(!(v.nota && v.nota.folio)) return;
  if(typeof $ === 'function' && $('#modalPed')) $('#modalPed').hidden = true;
  muestraDoc('Nota de venta · ' + v.nota.folio, documentoNota(v));
}

/* ---------- el bloque del expediente ---------- */
function bloqueExp(g){
  if(!g) return null;
  const L = ligasDe(g.folio);
  if(!L.v) return {ico:'nota', et:'Nota de venta', det:'Sale al registrar el anticipo', n:0, ver:''};
  const ocs = L.ocs.filter(o=>!o.anulada).length;
  const det = L.nota
    ? L.nota + ' · ' + [L.op ? 'liga ' + L.op : '', ocs ? ocs + ' compra(s)' : '', txtFactura(L.fac).toLowerCase()].filter(Boolean).join(' · ')
    : 'Venta de antes de las notas · sácale su folio';
  return {ico:'nota', et:'Nota de venta', det, n: L.nota ? 1 : 0, ver:'data-nvnota="' + esc(g.folio) + '"'};
}
function detComprasExp(folio){
  const ocs = ligasDe(folio).ocs;
  if(!ocs.length) return 'no se compró nada para este pedido';
  return ocs.map(o=> (o.folio || o.req) + (o.anulada ? ' (anulada)' : '')).join(', ');
}

/* ---------- el renglón de Ventas y el estado del pedido ---------- */
function botonNota(v){
  if(!v || v.mostrador) return '';
  return v.nota && v.nota.folio
    ? '<button class="btn sm nvBoton" type="button" data-nvnota="' + esc(v.folio) + '" title="Ver la nota de venta">' + esc(v.nota.folio) + '</button>' +
      (window.NuvoorEnviar ? '<button class="btn sm ghost nvPdfBtn" type="button" data-nvpdf="' + esc(v.folio) + '" title="Bajar la nota de venta en PDF">PDF</button>' : '')
    : '<button class="btn sm ghost" type="button" data-nvnota="' + esc(v.folio) + '" title="Sacar la nota de venta de esta venta">Nota de venta</button>';
}
function chipEstado(folio){
  const v = ventaDe(folio);
  if(!v || !(v.nota && v.nota.folio)) return '';
  return ' <button class="nvChip" type="button" data-nvnota="' + esc(folio) + '">Nota ' + esc(v.nota.folio) + '</button>';
}

/* ---------- clics ---------- */
document.addEventListener('click', e=>{
  const b = e.target.closest('[data-nvnota]');
  if(b){ e.preventDefault(); abreNota(b.dataset.nvnota); return; }
  const f = e.target.closest('[data-nvfactura]');
  if(f){
    const v = ventaDe(f.dataset.nvfactura);
    if(v && typeof abreFactura === 'function'){ const dv = document.getElementById('docview'); if(dv) dv.hidden = true; abreFactura(v); }
  }
});

/* ---------- ícono para el expediente ---------- */
try{
  if(typeof ICO_HUB === 'object' && !ICO_HUB.nota)
    ICO_HUB.nota = '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>';
}catch(e){}

window.nvEmiteNota = emiteNota;
window.nvAbreNota = abreNota;
window.nvDocumentoNota = documentoNota;   // para mandarla en PDF desde Enviar (enviar-pdf.js)
window.nvLigasDe = ligasDe;
window.nvBloqueExp = bloqueExp;
window.nvDetComprasExp = detComprasExp;
window.nvLigasOrden = ligasOrden;
window.nvAseguraOC = aseguraOC;
window.nvAseguraTodasOC = aseguraTodasOC;
window.nvTituloReq = tituloReq;
window.nvFolioReqTxt = folioReqTxt;
window.nvLigasReqFilas = ligasReqFilas;
window.nvLigasReqTexto = ligasReqTexto;
window.nvBotonNota = botonNota;
window.nvChipEstado = chipEstado;
window.nvDocumentoNota = documentoNota;
window.nvDocumentoOC = documentoOC;
})();
