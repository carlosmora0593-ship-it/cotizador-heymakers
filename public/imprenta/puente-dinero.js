/* Nuvoor Imprenta · vista nueva. PUENTE DEL DINERO: caja, ventas, comisiones, clientes y anuncios.
   No tiene cuentas ni datos propios: llama a las funciones de siempre de index.html y taller.html.
   La caja se mueve con los mismos botones de «Caja», así que guarda igual, con turnos, plan y permisos. */
{
const NV = window.NuvoorVista, {oye, cambio} = NV._interno, NEG = NV.NIM.NEG;
const espera0 = () => new Promise(r => setTimeout(r, 0)), ult = r => r.error || r.dicho[r.dicho.length-1] || "";

/* ---------- caja ---------- */
const cajaHay = () => crCajaPlan41();
/* Hace algo en la pantalla de Caja de hoy y regresa la fecha que estaba puesta. */
async function enLaCaja(fn){
  const antes = cajaFecha; cajaFecha = hoyISO();
  try{ renderCaja(); const v0 = JSON.stringify(cajaDe(cajaFecha)), r = await oye(async ()=>{ fn(); await espera0(); await espera0(); });
    return JSON.stringify(cajaDe(cajaFecha)) === v0 ? {error:ult(r) || "No se hizo el cambio"} : {ok:true, dicho:ult(r)}; }
  finally{ cajaFecha = antes; try{ renderCaja(); renderCortes(); }catch(e){} }
}
const ponEn = (id, v) => { const e = document.getElementById(id); if(!e) throw new Error("La caja cambió en otro aparato. Vuelve a abrirla."); e.value = v; };
const pica = id => { const e = document.getElementById(id); if(!e) throw new Error("La caja cambió en otro aparato. Vuelve a abrirla."); e.click(); };
const caja = {
  hay: cajaHay, turnos: () => usaTurnos(), dia: f => cajaDe(f), saldo: c => saldoCaja(c), turno: c => turnoAbierto(c),
  movsDe: (c, t) => movsDeTurno(c, t), cajero: t => cajeroDeTurno(t),
  /* días con caja, del más viejo al más nuevo */
  dias: () => Object.keys(cajas).filter(f => { const c = cajas[f]; return c && (c.cierre || c.abierta || (c.movs||[]).length); }).sort(),
  tardios: (c, t) => { const r = NuvoorCortes.tardiosDia(c, t); return r && r.cuentas ? r : null; },
  abre: (fondo, quien) => enLaCaja(()=>{ if(usaTurnos()){ if(quien) ponEn("tnQuien", quien); ponEn("tnFondo", fondo); pica("tnAbrir"); } else { ponEn("cajaFondo", fondo); pica("cajaAbrir"); } }),
  mueve: (tipo, concepto, monto) => enLaCaja(()=>{ ponEn("movTipo", tipo); ponEn("movConcepto", concepto); ponEn("movMonto", monto); pica("movAgregar"); }),
  quita: id => enLaCaja(()=>{ const b = [...document.querySelectorAll("#cajaCuerpo [data-delmov]")].find(b => b.dataset.delmov === id); if(!b) throw new Error("Ese movimiento ya no está"); b.click(); }),
  cierra: (contado, nota) => enLaCaja(()=>{ if(usaTurnos()){ ponEn("tnContado", contado); ponEn("tnNota", nota||""); pica("tnCerrar"); } else { ponEn("cajaContado", contado); ponEn("cajaNota", nota||""); pica("cajaCerrar"); } }),
  reabre: () => enLaCaja(()=> pica("cajaReabrir")),
  corte(f){ hojaCorte(cajaDe(f)); },
  /* lo que falta por subir a la nube, con su razón */
  porSubir(){ const ctx = crContexto41(), ap = crLee41(ctx, "cajasApartadas41", {}), p = crLee41(ctx, "cajasPendientes41", []); return Object.keys(ap).length ? {texto:Object.values(ap)[0].texto, reintenta:crCajaPlan41()} : p.length ? {texto:"Hay cambios de caja que se subirán cuando haya conexión."} : null; },
  reintenta(){ const ctx = crContexto41(), f = [...new Set([...crLee41(ctx, "cajasPendientes41", []), ...Object.keys(crLee41(ctx, "cajasApartadas41", {}))])]; crGuarda41(ctx, "cajasApartadas41", {}); crGuarda41(ctx, "cajasPendientes41", f); f.forEach(x => crEnvia41(ctx, x)); setTimeout(cambio, 2500); }
};
/* Lo que cambió la caja desde otro aparato también se pinta aquí. */
{ const f0 = crFusiona41; crFusiona41 = function(){ const r = f0.apply(this, arguments); if(r) setTimeout(cambio, 0); return r; }; }
/* Lo que entró un día, por forma de pago: la lista de cobros de la caja; sin ella (otro puesto o plan), lo que dicen las ventas. */
function cobrosDe(f){
  const c = cajaHay() && (rolActual() === "admin" || puedeVer("caj")) ? cajas[f] : null;
  if(c && (c.cobros||[]).length) return c.cobros.map(x => ({f, forma:x.method, monto:num(x.total), folio:x.folio, dev:!!x.dev}));
  const L = [];
  ventasValidas().filter(v => !v.ajena).forEach(v => { const ab = v.abonos||[], s = ab.reduce((q, a) => q + num(a.monto), 0), D = v.devoluciones||[], ini = Math.round((num(v.recibido) + D.reduce((q, d) => q + num(d.monto), 0) - s)*100)/100;
    if(v.fecha === f && ini > 0.004) L.push({f, forma:v.pago||"Otro", monto:ini, folio:v.folio});
    ab.forEach(a => { if(a.fecha === f && num(a.monto)) L.push({f, forma:a.pago||v.pago||"Otro", monto:num(a.monto), folio:v.folio}); });
    D.forEach(d => { if(d.fecha === f) L.push({f, forma:d.forma, monto:-num(d.monto), folio:v.folio, dev:true}); }); });
  return L;
}

/* ---------- ventas ---------- */
/* Usa el periodo de la vista en las cuentas de siempre y deja el que estaba. */
function conPer(o, fn){
  const a = [venPer, venRef, venDesde, venHasta]; if(o.per) venPer = o.per; if(o.ref) venRef = o.ref; if(o.de) venDesde = o.de; if(o.a) venHasta = o.a;
  const deja = () => { [venPer, venRef, venDesde, venHasta] = a; }; let r; try{ r = fn(); }catch(e){ deja(); throw e; }
  if(r && r.then) return r.finally(deja); deja(); return r;
}
/* Las mismas ocho cuentas y las mismas barras de «Corte» */
NEG.corte = (per, ref, de, a) => conPer({per, ref, de, a}, ()=>{
  const R = rango(venPer, venRef), en = ventas.filter(v => v.fecha >= R.ini && v.fecha <= R.fin), suma = k => en.reduce((s, v) => s + num(v[k]), 0);
  const cr = compras().filter(r => !anulada(r) && r.fecha >= R.ini && r.fecha <= R.fin), gasto = cr.reduce((s, r) => s + totalReq(r), 0), flujo = suma("recibido") - cr.filter(r => r.estado === "pagada").reduce((s, r) => s + totalReq(r), 0);
  const nDias = Math.round((dmy(R.fin) - dmy(R.ini))/864e5) + 1, A = dmy(R.ini), Z = dmy(R.fin); let cubos = [], tit;
  if(venPer === "anio" || (venPer === "rango" && nDias > 62)){ for(let d = new Date(A.getFullYear(), A.getMonth(), 1); d <= Z; d.setMonth(d.getMonth()+1)) cubos.push({k:iso(d).slice(0,7), lab:MES[d.getMonth()], mes:true}); tit = "Ventas y compras por mes"; }
  else if(venPer !== "dia"){ for(let d = new Date(A); d <= Z; d.setDate(d.getDate()+1)) cubos.push({k:iso(new Date(d)), lab:String(d.getDate())}); tit = "Ventas y compras por día"; }
  else { for(let i = 13; i >= 0; i--){ const d = new Date(A); d.setDate(A.getDate()-i); cubos.push({k:iso(d), lab:String(d.getDate())}); } tit = "Ventas y compras de los últimos 14 días"; }
  cubos.forEach(c => { const es = f => c.mes ? (String(f).slice(0,7) === c.k && f >= R.ini && f <= R.fin) : f === c.k;
    c.v = ventas.filter(v => es(v.fecha)).reduce((s, v) => s + num(v.total), 0); c.g = compras().filter(r => !anulada(r) && es(r.fecha)).reduce((s, r) => s + totalReq(r), 0); });
  return {R, et:etiquetaRango(venPer, R), en, total:suma("total"), util:suma("utilidad"), gasto, flujo, piezas:suma("piezas"), n:en.length, ticket:en.length ? suma("total")/en.length : 0,
    porCobrar:en.reduce((s, v) => s + Math.max(0, num(v.total) - num(v.recibido)), 0), cubos, tit};
});
/* Análisis mes contra mes: las mismas cuentas y las mismas ideas de «Análisis», sin pintar. */
NEG.analiza = o => {
  const vu = veDetalle(), todas = ventasValidas(), hoyK = hoyISO().slice(0,7), mes = o.mes > hoyK ? hoyK : o.mes, kComp = o.comp === "prev" ? mesDe(mes, -1) : o.comp === "anio" ? mesDe(mes, -12) : "";
  const etA = etMes(mes), etC = kComp ? etMes(kComp) : "", delMes = k => todas.filter(v => String(v.fecha).slice(0,7) === k), vsMes = delMes(mes), vsComp = kComp ? delMes(kComp) : [], st = anaStats(vsMes), cs = anaStats(vsComp), conComp = !!kComp && cs.n > 0;
  const meses = []; for(let i = 11; i >= 0; i--){ const k = mesDe(mes, -i), [y, m] = k.split("-").map(Number), vs = delMes(k); meses.push({k, lab:MES[m-1], anio:y, v:vs.reduce((s, x) => s + num(x.total), 0), u:vs.reduce((s, x) => s + num(x.utilidad), 0)}); }
  let proy = null; if(mes === hoyK){ const hoy = dmy(hoyISO()), d = hoy.getDate(), dm = new Date(hoy.getFullYear(), hoy.getMonth()+1, 0).getDate(), prev = meses.slice(0, 11).filter(m => m.v > 0).slice(-3); proy = {ritmo:d > 0 ? (st.t/d)*dm : 0, prom:prev.length ? prev.reduce((s, m) => s + m.v, 0)/prev.length : 0, dia:d, de:dm}; }
  const nombres = {}; anaProductos(vsMes.concat(vsComp), nombres); const pm = anaProductos(vsMes, nombres), pc = anaProductos(vsComp, nombres), arr = Object.keys(pm).map(k => pm[k]);
  arr.forEach(x => { x.mg = x.t > 0 ? x.u/x.t*100 : null; x.pv = pc[x.k] ? pc[x.k].t : 0; });
  const mejor = (l, f, asc) => l.slice().sort((a, b) => asc ? f(a)-f(b) : f(b)-f(a))[0], conVenta = arr.filter(x => x.t > 0);
  const tres = arr.length ? {top:mejor(arr, x => x.t), dej:mejor(arr, x => x.u), bajo:mejor(conVenta, x => x.mg, true)} : null;
  const ord = {vendido:(a, b) => b.t-a.t, util:(a, b) => b.u-a.u, margen:(a, b) => (a.mg == null ? 999 : a.mg)-(b.mg == null ? 999 : b.mg)}, lista = arr.slice().sort(ord[vu ? o.orden : "vendido"]);
  const ideas = [], act = mes === hoyK, estaEt = act ? "este mes" : "en "+etA;
  if(!vsMes.length) ideas.push("No hay ventas en <b>"+esc(etA)+"</b>. Escoge otro mes arriba o cobra una cotización.");
  else {
    if(conComp && cs.t > 0){ const pct = (st.t/cs.t-1)*100;
      if(Math.abs(pct) >= 5){ const difs = arr.map(x => ({o:x, d:x.t-x.pv})); Object.keys(pc).forEach(k => { if(!pm[k]) difs.push({o:pc[k], d:-pc[k].t}); }); difs.sort((a, b) => pct > 0 ? b.d-a.d : a.d-b.d); const tp = difs[0];
        const causa = tp && ((pct > 0 && tp.d > 0) || (pct < 0 && tp.d < 0)) ? " Lo explica sobre todo <b>"+esc(tp.o.nom)+"</b> ("+(tp.d > 0 ? "+" : "−")+mx(Math.abs(tp.d))+")." : "";
        ideas.push("Vendiste <b>"+Math.abs(Math.round(pct))+"% "+(pct > 0 ? "más" : "menos")+"</b> que en "+esc(etC)+"."+causa+(act ? " El mes aún no termina." : "")); }
      else ideas.push("Vas parejo con "+esc(etC)+": "+(pct >= 0 ? "+" : "")+pct.toFixed(1)+"% en ventas."); }
    const top3 = arr.slice().sort((a, b) => b.t-a.t).slice(0, 3);
    if(vu){ const bm = top3.find(x => x.mg != null && x.mg < 15); if(bm) ideas.push("<b>"+esc(bm.nom)+"</b> se vende mucho pero deja sólo <b>"+Math.round(bm.mg)+"%</b>: revisa su precio o su costo.");
      const am = arr.filter(x => x.mg != null && x.mg > 40 && top3.indexOf(x) < 0).sort((a, b) => b.u-a.u)[0]; if(am) ideas.push("<b>"+esc(am.nom)+"</b> deja <b>"+Math.round(am.mg)+"%</b> pero se vende poco: promociónalo."); }
    if(conComp){ const esPub = x => !x || /^p[uú]blico/i.test(x), ahora = {}, antes = {}; vsMes.forEach(v => { ahora[v.clienteId || v.cliente || ""] = 1; });
      vsComp.forEach(v => { const k = v.clienteId || v.cliente || ""; if(!k || esPub(v.cliente)) return; const x = antes[k] || (antes[k] = {nom:v.cliente||"Cliente", t:0}); x.t += num(v.total); });
      const pe = Object.keys(antes).filter(k => !ahora[k]).map(k => antes[k]).sort((a, b) => b.t-a.t)[0]; if(pe) ideas.push("<b>"+esc(pe.nom)+"</b> no te "+(act ? "ha comprado este mes" : "compró en "+esc(etA))+": dale seguimiento (en "+esc(etC)+" te compró "+mx(pe.t)+")."); }
    const pcb = vsMes.reduce((s, v) => s + saldoDe(v), 0), nc = vsMes.filter(v => saldoDe(v) > 0).length; if(pcb > 0) ideas.push("Te deben <b>"+mx(pcb)+"</b> de lo vendido "+estaEt+" ("+nc+" venta"+(nc === 1 ? "" : "s")+"). Míralo en Por cobrar.");
    if(vu){ const emp = mejor(arr, x => x.u); if(emp && emp.u > 0) ideas.push("Empuja <b>"+esc(emp.nom)+"</b>: te deja <b>"+mx(emp.u)+"</b> ("+Math.round(emp.mg||0)+"%)."); } }
  return {mes, etA, etC, conComp, kComp, st, cs, meses, proy, tres, lista, ideas:ideas.slice(0, 5), clientes:agrupa(vsMes, v => v.cliente || "Público general"), pagos:agrupa(vsMes, v => v.pago||"Otro"), estados:agrupa(vsMes, v => v.cancelada ? "Canceladas" : v.estado === "pagado" ? "Pagadas" : v.estado === "anticipo" ? "Con anticipo" : "Pendientes")};
};
/* Reportes de Excel: los publicados, con el periodo que se está viendo */
NEG.reporte = (tipo, per) => window.NuvoorReportes ? conPer(per||{}, ()=> NuvoorReportes.baja(tipo)) : toast("La herramienta de reportes no cargó. Recarga la página.");

/* El tablero del año sale del servidor (SQL 80) porque aquí sólo están las ventas más nuevas. Se pide una vez por minuto. */
const RES = {}; let metasVan = {};
function tablero(anio){
  const r = RES[anio] || (RES[anio] = {t:0});
  if(!r.va && Date.now() - r.t > 60000){ r.va = 1;
    (async ()=>{ let q = null, nota = ""; if(DB && window.__ventasTablero){ try{ q = await window.__ventasTablero.resumen(anio); if(!q) nota = "Para ver años completos corre el SQL 80 en Lab. Mientras, van las ventas más nuevas cargadas en este aparato."; }catch(e){ nota = "No pude leer el resumen completo. Van las ventas cargadas en este aparato."; } }
      const antes = JSON.stringify([r.q, r.nota]); r.q = q; r.nota = nota; r.t = Date.now(); r.va = 0; if(JSON.stringify([q, nota]) !== antes) cambio(); })(); }
  return {r:r.q || NuvoorVentasTablero.agrega(ventas, anio, hoyISO(), veDetalle()), nota:r.nota||"", listo:!!r.t || !DB, completo:!!r.q};
}
const olvida = () => { Object.values(RES).forEach(r => { r.t = 0; }); };
/* index.html ya trae las metas en vtMetas; taller.html no tiene ese tablero y las lee aquí. */
const METAS = typeof vtMetas === "object" ? vtMetas : {};
async function leeMeta(anio){ if(typeof vtLeeMeta === "function") return vtLeeMeta(anio); let m = null; try{ if(DB){ const r = await DB.collection("metas").doc(String(anio)).get(); m = r && r.exists ? r.data() || null : null; } else m = lsGet("meta_"+anio, null); }catch(e){} return (METAS[anio] = m); }
function meta(anio){ if(Object.prototype.hasOwnProperty.call(METAS, anio)) return METAS[anio]; if(!metasVan[anio]) metasVan[anio] = leeMeta(anio).then(()=> cambio()); return null; }
async function ponMeta(anio, total, meses){
  if(rolActual() !== "admin") return {error:"Sólo el administrador pone la meta."};
  const doc = {anio, total, meses, guardada:hoyISO()};
  try{ if(DB) await DB.collection("metas").doc(String(anio)).set(doc); else lsSet("meta_"+anio, doc); }catch(e){ return {error:"No se guardó la meta: " + ((e && e.message) || "revisa tu internet")}; }
  METAS[anio] = doc; return {ok:true};
}
const comision = {
  base: () => baseComision(), bases: BASES_COMISION, de: v => comisionDe(v), sobre: v => baseDeVenta(v), pct: u => pctDe(u),
  mes: k => comisionesDe(ventas.filter(v => String(v.fecha).slice(0,7) === k)), porque: k => porQueNoHayComisiones(ventas.filter(v => String(v.fecha).slice(0,7) === k)),
  ponBase(b){ if(rolActual() !== "admin" || !BASES_COMISION[b]) return; P.comisionBase = b; persist(); },
  aplica: k => conPer({per:"mes", ref:k+"-01"}, ()=> aplicaComisionAlPeriodo()).then(cambio)
};
async function quitaVenta(folio){
  if(!puedeVer("ven")) return {error:"Las ventas las quita quien lleva Ventas. Pídeselo al administrador."};
  const va = ventas.find(v => v.folio === folio); if(!va) return {error:"Esa venta ya no está"};
  if(DB){ try{ await DB.collection("ventas").doc(folio).delete(); }catch(e){ return {error:"No se pudo quitar. Revisa tu internet y vuelve a intentarlo."}; } }
  sacaDeCola(va); ventas = ventas.filter(v => v.folio !== folio); if(!DB) lsSet("ventas", ventas); olvida(); return {ok:true};
}

/* ---------- clientes ---------- */
const cliente = {
  nuevo: () => nuevoCliente(), plazo: () => plazoCxc(), credito: c => creditoDe(c), docTipos: ["Constancia de situación fiscal","Comprobante de domicilio","Identificación oficial","Acta constitutiva","Orden de compra","Contrato","Otro"],
  async guarda(c){ const r = await oye(()=> guardaCliente(c)); if(/No se pudo/.test(r.dicho.join(" ")) || r.error) return {error:r.error || "No se guardó en la nube. Revisa tu internet y vuelve a intentarlo."}; try{ pintaSelectClientes(); }catch(e){} return {ok:true}; },
  async borra(id){ if(DB){ try{ await DB.collection("clientes").doc(id).delete(); }catch(e){ return {error:"No se pudo eliminar. Revisa tu internet y vuelve a intentarlo."}; } } clientes = clientes.filter(c => c.id !== id); if(!DB) lsSet("clientes", clientes); try{ clienteSel = null; pintaSelectClientes(); }catch(e){} return {ok:true}; },
  /* la misma condición de siempre: sólo si ya pagó lo más viejo; y sólo por hoy */
  async autoriza(id, nota){ if(rolActual() !== "admin") return {error:"Lo autoriza el administrador"}; const c = clienteDe(id), r = c && creditoDe(c); if(!r) return {error:"No encuentro al cliente"}; if(!r.masVieja && !r.vencido) return {error:"Este cliente no tiene nada vencido"};
    if(r.masVieja && saldoDe(r.masVieja) > 0) return {error:"Primero que pague lo más viejo: " + (r.masVieja.folio||"") + ", con " + mx(saldoDe(r.masVieja)) + " pendientes desde hace " + r.dias + " días."};
    c.autoriza = {dia:hoyISO(), quien:usuarioActual().nombre||"—", nota:String(nota||"").trim(), cuando:new Date().toISOString()}; return cliente.guarda(c); },
  async desautoriza(id){ const c = clienteDe(id); c.autoriza = null; return cliente.guarda(c); },
  async doc(id, tipo, file){ const c = clienteDe(id); if(!ASSETS) return {error:"La carga de archivos necesita permiso de edición"}; file = await NV._interno.deAqui(file); if(!revisaArchivo(file, "doc")) return {callado:true}; const f = await aligera(file);
    try{ const res = await ASSETS.upload(f); (c.docs = c.docs||[]).push({id:uid(), nombre:f.name, tipo, tipoMime:f.type||"", url:res.url, ref:res.id, kb:Math.round(f.size/1024), fecha:hoyISO()}); }catch(e){ return {error:"No se pudo subir el documento"}; } return cliente.guarda(c); },
  async quitaDoc(id, doc){ const c = clienteDe(id); c.docs = (c.docs||[]).filter(d => d.id !== doc); return cliente.guarda(c); },
  verDoc(id, doc){ const c = clienteDe(id), L = c.docs||[]; abreVisor(L.map(x => Object.assign({}, x, {ubic:x.tipo||"Documento", folio:c.nombre})), L.findIndex(d => d.id === doc)); },
  /* lee el PDF del SAT; regresa los datos y quien captura decide */
  async constancia(file){ file = await NV._interno.deAqui(file); try{ const d = await leeConstancia(file); return {d, calle:[d.calle, d.numExt, d.numInt ? "int. " + d.numInt : ""].filter(Boolean).join(" ")}; }catch(e){ const r = await oye(()=> avisaConstancia(e)); return {error:ult(r) || "No se pudo leer la constancia"}; } },
  /* al abrir se cargan 500 fichas; las demás se buscan en la nube y se traen al tocarlas */
  async busca(t){ if(!DB || !window.__directorioClientes || String(t||"").trim().length < 2) return []; try{ const d = await window.__directorioClientes.buscar(t, 0, fclCuenta()); return ((d||{}).clientes||[]).filter(x => !clientes.some(k => k.id === x.id)); }catch(e){ return []; } },
  async trae(id){ if(clienteDe(id)) return {ok:true}; try{ const c = await window.__directorioClientes.obtener(id, fclCuenta()); clientes.push(c); return {ok:true}; }catch(e){ return {error:(e && e.message) || "No se pudo abrir la ficha"}; } }
};
/* El recordatorio de saldo con el texto de siempre; se puede cambiar antes de abrir WhatsApp o el correo. */
function recuerda(folio){ const v = ventas.find(v => v.folio === folio), c = clientes.find(c => c.id === v.clienteId), g = guardadas.find(g => g.folio === folio) || {}, tel = c ? c.tel : /@/.test(g.contacto||"") ? "" : g.contacto, mail = (c && c.mail) || (/@/.test(g.contacto||"") ? g.contacto : "");
  return {texto:textoCobro(v), tel:tel||"", wa:telWhats(tel), mail:mail||"", asunto:"Saldo de su pedido " + folio}; }
function mensaje(medio, a, texto, asunto){ const ok = abreLink(medio === "wa" ? "https://wa.me/" + telWhats(a) + "?text=" + encodeURIComponent(texto) : "mailto:" + encodeURIComponent(a) + "?subject=" + encodeURIComponent(asunto||"") + "&body=" + encodeURIComponent(texto)); if(!ok && navigator.clipboard) navigator.clipboard.writeText(texto).catch(()=>{}); return ok; }

/* ---------- Hoy ---------- */
const hoy = { pendientes: () => pendientesMios().filter(p => puedeVer(p.t) && NV.ve(p.t)), urgencias: () => urgenciasDeHoy(), movimientos: () => turnoGuardado() ? movimientosDelTurno() : null, desde: () => (turnoGuardado()||{}).cuando || "", visto(){ P.turno = fotoDelTurno(); persist(); } };
const anuncios = { de: lugar => anunciosDe(lugar), seguro: u => window.NuvoorTablero ? window.NuvoorTablero.seguro(u) : "", marca: (a, t) => marcaAnuncio(a, t) };
/* Cuando los anuncios terminan de llegar se pintan también aquí. */
if(typeof cargaAnuncios === "function"){ const c0 = cargaAnuncios; cargaAnuncios = async function(){ const r = await c0.apply(this, arguments); cambio(); return r; }; }

Object.assign(NV, {caja, cobrosDe, tablero, olvidaTablero:olvida, meta, ponMeta, comision, quitaVenta, cliente, recuerda, mensaje, hoy, anuncios,
  paqueteFactura(folio){ const v = ventas.find(v => v.folio === folio); if(v) abreFactura(v); }, vales: () => cat.vales || [], herramienta: () => cat.herramienta || []});
}
