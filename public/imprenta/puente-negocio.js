/* Nuvoor Imprenta · vista nueva. PUENTE DEL NEGOCIO: vender en mostrador, materiales, compras, equipo y ajustes.
   Igual que los otros puentes: no guarda nada propio, llama a lo que ya hace index.html y taller.html. */
{
const NV = window.NuvoorVista, {oye, cambio, deAqui} = NV._interno, ult = (r, si) => r.error || r.dicho[r.dicho.length-1] || si || "";
const pon = (id, v) => { const e = document.getElementById(id); if(!e) throw new Error("Esta parte cambió. Recarga la página."); e.value = v == null ? "" : v; return e; };

/* ---------- mostrador: es el mismo ticket de «Vender» ---------- */
NV.mos = {
  lineas: () => mosTicket.lineas.map(l => Object.assign({}, l, {cobra:cobraLinea(l)})), totales: () => mosTotales(), precio: a => precioMostrador(a), granel: a => a && a.granel || "", promo: a => promoDe(a), cantTxt, caduca: a => { const e = estadoCaducidad(a); return e && e.clase !== "bien" ? e.et : ""; }, vigila: a => seVigila(a), formas: MOS_FORMAS,
  lista(q, c){ const a = [mosQ, mosCat]; mosQ = q||""; mosCat = c||""; try{ return mosLista(); }finally{ [mosQ, mosCat] = a; } },
  codigo: t => artPorCodigo(t), agrega(id, cant, variante){ mosAgrega(id, cant, variante || undefined); }, cambia: (lid, n) => mosCambia(lid, n), quita(lid){ mosTicket.lineas = mosTicket.lineas.filter(l => l.id !== lid); renderMostrador(); },
  vacia(){ mosTicket = {lineas:[], clienteId:""}; renderMostrador(); }, cliente: () => mosTicket.clienteId, ponCliente(id){ mosTicket.clienteId = id||""; renderMostrador(); },
  /* a crédito: la misma regla de siempre, y cuánto le quedaría */
  credito(){ const c = mosClienteSel(); if(!c) return {ok:false, t:"A crédito se le vende a un cliente con ficha. Escógelo primero."}; const p = puedeFacturar(c, mosTotales().total, null); return p.ok ? {ok:true, t:"Se carga a su cuenta. Le quedarían " + mx(Math.max(0, num(p.cred.limite) - num(p.cred.deuda) - mosTotales().total)) + " de línea."} : {ok:false, t:p.motivo}; },
  async cobra(forma, recibe){
    const antes = new Set(ventas.map(v => v.folio)); mosForma = forma; pon("mp_recibe", forma === "Efectivo" && recibe ? recibe : "");
    const r = await oye(()=> cobraMostrador(false)), v = ventas.find(v => v.mostrador && !antes.has(v.folio)); $("#modalMos").hidden = true;
    if(!v) return {error:ult(r, "No se registró la venta. Vuelve a intentarlo.")};
    NV.olvidaTablero(); const nota = r.dicho.filter(t => !t.startsWith("Venta " + v.folio)).join(" "); return {ok:true, v, nota};
  },
  ticket(folio){ const v = ventas.find(v => v.folio === folio); if(v) imprimeTicket(v); },
  deHoy(){ return ventas.filter(v => !v.ajena && v.mostrador && v.fecha === hoyISO()).sort((x, y) => String(y.hora||"").localeCompare(String(x.hora||""))); }
};
}
