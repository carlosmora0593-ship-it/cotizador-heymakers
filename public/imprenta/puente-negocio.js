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

/* ---------- piezas comunes ---------- */
/* La vista ya preguntó: a los avisos de «¿seguro?» y «¿por qué?» de la función de siempre se les contesta con eso. */
async function conRespuesta(fn, texto){ const a = [window.nConfirma, window.nPregunta]; window.nConfirma = async ()=> true; window.nPregunta = async ()=> texto == null ? "" : String(texto); try{ return await oye(fn); } finally{ [window.nConfirma, window.nPregunta] = a; } }
const clic = (host, data) => { const b = document.createElement("button"); Object.assign(b.dataset, data); b.hidden = true; $(host).appendChild(b); b.click(); b.remove(); };
const hasta = async (fn, ms) => { for(let t = 0; t < ms; t += 150){ if(fn()) return true; await new Promise(r => setTimeout(r, 150)); } return false; };
const pega = (sel, file) => { const d = new DataTransfer(); d.items.add(file); const i = $(sel); i.files = d.files; i.dispatchEvent(new Event("change", {bubbles:true})); };
const cierraDoc = () => { $("#docview").hidden = true; document.body.style.overflow = ""; };
const tamDe = (a, v) => a && NuvoorVariantes.usa(a) ? v : null;

/* ---------- inventario ---------- */
NV.inv = {
  carpetas(){ if(typeof icMigra === "function") icMigra(); const c = icCarpetas(); return {ins:c.ins, arts:c.arts}; },
  estado: x => x && x.unidad ? estadoIns(Object.assign({}, x, {existencia:num(x.existencia)})) : icArtEstado(x), unidad: i => abrevIns(i.unidad), cant: cantIns, usado: i => icUsadoEn(i), costo: () => icAdmin(), puedeArt: () => rolActual() === "admin",
  esRollo: i => icEsRollo(i),
  rollos(i){ const m2 = i.unidad === "m2"; return {m2, suelto: Array.isArray(i.rollos) ? num(i.suelto) : num(i.existencia), largo: icLargoDef(i), anchos: icAnchosDe(i).map(w => [icK(w), icFmtAncho(w)]), L:(i.rollos||[]).map(e => { const [cer, abi] = icCerAbi(e); return {k:icKey(e), med:(m2 ? icFmtAncho(e.ancho) + " × " : "") + cantIns(e.largo) + " m", cer, abi, ml:e.ml, txt: e.ml <= .005 ? (e.ml < -.005 ? "faltan " + cantIns(-e.ml) + " m" : "sin rollos") : cer + (cer === 1 ? " rollo" : " rollos") + (abi > .005 ? (cer ? " y " : "") + "uno abierto con " + cantIns(abi) + " m" : "")}; })}; },
  llega: (id, q) => oye(()=>{ mueveInsumo(id, num(q), "Entrada · llegó material", ""); persist(); }),
  cuenta: (id, q) => oye(()=>{ const i = insumoDe(id), d = Math.round((num(q) - num(i.existencia))*10000)/10000; if(d){ mueveInsumo(id, d, "Ajuste de existencia (conteo)", ""); persist(); } }),
  async llegaRollo(id, d){ const i = insumoDe(id), antes = num(i.existencia), f = document.createElement("div"); f.innerHTML = icRollosHTML(i); const q = s => f.querySelector(s); q("[data-icrn]").value = d.n; q("[data-icrl]").value = d.L; if(q("[data-icrw]")){ q("[data-icrw]").value = d.w === "otro" ? "otro" : d.w; if(d.w === "otro") q("[data-icrwo]").value = d.wo; } const r = await oye(()=> icRolloLlega(f, i)); return num(i.existencia) === antes ? {error:ult(r, "No se sumó")} : {ok:true, t:ult(r)}; },
  cuentaRollo: (id, k, cer, abi) => oye(()=>{ const i = insumoDe(id); icRollosInit(i); const e = (i.rollos||[]).find(x => icKey(x) === k); if(!e) return; const d = icRed(Math.max(0, num(cer))*e.largo + Math.max(0, num(abi)) - e.ml); if(d){ mueveInsumo(id, icConv(i, e.ancho, d), "Ajuste de existencia (conteo de rollos)", "", {[k]:d}); persist(); } }),
  quitaSuelto: id => oye(()=>{ const i = insumoDe(id); icRollosInit(i); const s = num(i.suelto); if(s) mueveInsumo(id, -s, "Ajuste · lo que no estaba en rollos", "", null); i.suelto = 0; i.existencia = icRed(icRollosTotal(i)); persist(); }),
  quitaMedida: (id, k) => oye(()=>{ const i = insumoDe(id); i.rollos = (i.rollos||[]).filter(x => icKey(x) !== k); persist(); }),
  pon: (id, k, v) => oye(()=>{ insumoDe(id)[k] = Math.max(0, num(v)); persist(); }),
  nuevo: d => oye(()=>{ const i = {id:uid(), nombre:d.nombre, unidad:d.unidad, costo:Math.max(0, num(d.costo)), existencia:0, minimo:Math.max(0, num(d.minimo))}; cat.insumos = (cat.insumos||[]).concat([i]); if(num(d.hay) > 0) mueveInsumo(i.id, num(d.hay), "Existencia inicial", ""); persist(); }),
  unidades: () => UNIDADES_INS, movsIns: id => (cat.insumoMovs||[]).filter(m => m.insumoId === id).slice(-12).reverse(), movsArt: id => (cat.invMovs||[]).filter(m => m.artId === id).slice(-12).reverse(),
  /* entradas y salidas de artículos: con su requisición y el papel firmado, como siempre */
  async mueveArt(d, file){
    if(!ASSETS) return {error:"Adjuntar archivos necesita permiso de edición"};
    if(!revisaArchivo(file, "doc")) return {error:"Ese archivo no se puede adjuntar"};
    let archivo; try{ file = await aligera(await deAqui(file)); const res = await ASSETS.upload(file); archivo = {nombre:file.name, url:res.url, ref:res.id, tipoMime:file.type||"", kb:Math.round(file.size/1024)}; }catch(e){ return {error:"No se pudo subir la requisición"}; }
    const a = cat.articulos.find(a => a.id === d.id), r = {}; const z = await oye(async ()=>{ r.ok = await moverInventario(d.id, d.tipo, num(d.cant), (d.nota||"").trim(), false, {folio:d.req, archivo}, tamDe(a, d.variante)); }); return r.ok ? {ok:true, t:ult(z)} : {error:ult(z, "No se movió el inventario")};
  },
  verReq(id){ const m = (cat.invMovs||[]).find(m => m.id === id); if(m && m.req && m.req.archivo) abreVisor([Object.assign({}, m.req.archivo, {ubic:"Requisición " + (m.req.folio||"")})], 0); },
  porPedir: () => ({arts: faltantesInv().map(a => ({k:a.id, nombre:a.nombre, hay:num(a.existencia), min:num(a.minimo_inv), u:"pza", pide:estadoStock(a).falta || 1})), ins: insFaltantes().map(i => ({k:"ins:" + i.id, nombre:i.nombre, hay:num(i.existencia), min:num(i.minimo), u:abrevIns(i.unidad), pide:pedirInsCant(i)}))}),
  otros(){ const ya = new Set(faltantesInv().map(a => a.id).concat(insFaltantes().map(i => "ins:" + i.id))); return articulosVigilados().map(a => ({k:a.id, nombre:a.nombre, hay:num(a.existencia), min:num(a.minimo_inv), u:"pza", pide:1})).concat((cat.insumos||[]).map(i => ({k:"ins:" + i.id, nombre:i.nombre, hay:num(i.existencia), min:num(i.minimo), u:abrevIns(i.unidad), pide:1}))).filter(x => !ya.has(x.k)); },
  cuantos: () => totalPorPedir(), pedidos: () => solicitudes().slice().reverse().slice(0, 20),
  async pide(L, nota, urge){
    const antes = solicitudes().length; ivMarcados = {}; L.forEach(x => { ivMarcados[x.k] = true; });
    const r = await oye(()=>{ abrePedido(); [...$("#pedPartidas").children].forEach(f => { const x = L.find(x => x.k === f.dataset.ped); if(x) f.querySelector(".pedCant").value = x.cant; }); pon("pedNota", nota); pon("pedUrge", urge || "normal"); guardaPedido(); });
    $("#modalPedir").hidden = true; ivMarcados = {}; return solicitudes().length > antes ? {ok:true, folio:solicitudes().at(-1).folio} : {error:ult(r, "No se mandó la solicitud")};
  }
};

/* ---------- compras ---------- */
const req = f => compras().find(r => r.folio === f);
NV.com = {
  lista: () => compras(), de: req, estado: r => ESTADO_REQ[r.estado] || ESTADO_REQ.borrador, puede: () => puedeAutorizar(), provs: () => proveedores(), pideAut: t => pideAutorizacion(t), conAviso: () => conAviso(), texto: r => textoReq(r), reclamo: r => textoReclamo(r),
  solicitudes: () => solicitudes().filter(s => s.estado === "pendiente"), deSolicitud(f){ const s = solicitudes().find(x => x.folio === f); return {partidas:(s.partidas||[]).map(p => ({id:uid(), artId:p.artId||"", desc:p.desc, cant:num(p.cant), costo:0})), nota:(s.nota ? s.nota + " · " : "") + "Solicitud " + s.folio + " de " + (s.quien||"producción"), urge:s.urge||"normal", sol:f}; },
  noSePide: async (f, porque) => { const r = await conRespuesta(async ()=>{ clic("#tab-com", {solno:f}); await hasta(()=> (solicitudes().find(s => s.folio === f)||{}).estado !== "pendiente", 2000); }, porque); return (solicitudes().find(s => s.folio === f)||{}).estado === "cancelada" ? {ok:true} : {error:ult(r)}; },
  pedidos: () => guardadas.filter(g => g.op && g.estado !== "cancelada" && (g.op.estatus||"Pendiente") !== "Entregada").concat(guardadas.filter(g => g.op && g.op.estatus === "Entregada").slice(-10)).map(g => [g.folio, g.op.folio + " · " + (g.cliente||"sin cliente") + (g.ref ? " · " + g.ref : "")]),
  /* nueva o corregida: se llena la forma de siempre y se guarda con su botón */
  async guarda(d){
    if(!d.folio && !proveedores().length) return {error:"Primero da de alta un proveedor"};
    const antes = new Set(compras().map(r => r.folio)), vieja = d.folio && JSON.stringify(req(d.folio));
    const r = await oye(()=>{ if(d.folio && !puedeEditarReq(req(d.folio))) throw new Error("Esta requisición ya no se puede corregir."); abreReq(d.folio || undefined); solLigada = d.folio ? null : d.sol || null;
      pon("reqProv", d.provId); pon("reqFecha", d.para); pon("reqUrge", d.urge === "urge" ? "urge" : "normal"); pon("reqNota", d.nota); if($("#reqPedido")) pon("reqPedido", d.pedido || ""); pintaPartidas(d.partidas); $("#reqGuardar").click(); });
    $("#modalReq").hidden = true; const n = d.folio ? req(d.folio) : compras().find(x => !antes.has(x.folio));
    return n && (!d.folio || JSON.stringify(n) !== vieja) ? {ok:true, folio:n.folio, t:r.dicho[0] || ""} : {error:ult(r, "No se guardó la requisición")};
  },
  /* autoriza, rechaza, wa, mail, copia, doc, verpdf, acuse, cancela, descancela, rehacer, borra, atiende, reclama, paga */
  async haz(folio, que, motivo){
    const r0 = req(folio); if(!r0) return {error:"Esa requisición ya no está"};
    if(!puedeAutorizar() && SOLO_ADMIN_REQ.includes(que) && !(que === "cancela" && puedeBorrarReq(r0))) return {error:"Eso lo hace el administrador. Déjale un comentario en la requisición."};
    const antes = JSON.stringify([r0.estado, r0.bitacora, r0.aviso, r0.comentarios]), n0 = compras().length, papel = ["doc", "verpdf", "acuse"].includes(que);
    const r = await conRespuesta(()=> accionReq(que, folio), motivo); $("#modalReq").hidden = true; if(que === "cancela") cierraDoc();
    const n = req(folio), cambioAlgo = !n || JSON.stringify([n.estado, n.bitacora, n.aviso, n.comentarios]) !== antes || compras().length !== n0;
    if(r.error) return {error:r.error}; if(papel || que === "copia" || que === "wa" || que === "mail") return {ok:true, t:ult(r)};
    return cambioAlgo ? {ok:true, t:ult(r), folio: que === "rehacer" ? compras().at(-1).folio : folio} : {error:ult(r, "No se pudo")};
  },
  async factura(folio, d){ if(!puedeAutorizar()) return {error:"La factura la captura el administrador."}; const r = await oye(()=>{ abreDetalleReq(folio); pon("facFolio", d.folio); pon("facTotal", num(d.total)); return accionReq("guardaFac", folio); }); $("#modalReq").hidden = true; return r.error ? r : {ok:true, t:ult(r)}; },
  async sube(folio, k, file){ if(!puedeAutorizar()) return {error:"La factura la captura el administrador."}; const id = () => ((req(folio).factura||{})[k]||{}).id || "", antes = id(); file = await deAqui(file);
    const r = await oye(async d =>{ abreDetalleReq(folio); facDe = folio; pega(k === "pdf" ? "#facPdf" : "#facXml", file); await hasta(()=> id() !== antes || d.some(t => /^(Ese no es|No se pudo|La carga)|pasa de 8 MB/.test(t)), 60000); }); $("#modalReq").hidden = true; return id() !== antes ? {ok:true, t:ult(r)} : {error:ult(r, "No se pudo subir el archivo")}; },
  async comenta(folio, t, problema){ const n0 = (req(folio).comentarios||[]).length, r = await oye(()=>{ abreDetalleReq(folio); pon("comTexto", t); $("#comProblema").checked = !!problema; return accionReq("comenta", folio); }); $("#modalReq").hidden = true; return (req(folio).comentarios||[]).length > n0 ? {ok:true, t:ult(r)} : {error:ult(r)}; },
  /* lo que llegó: es la misma recepción, con su desglose por talla y color y su lectura del inventario antes de guardar */
  async recibe(folio, filas, nota, avisa){
    const antes = nvReqFirma(req(folio)), r = await oye(async ()=>{ abreChecklist(folio); filas.forEach(d => { const f = $("#modalReq").querySelector('[data-rec="' + CSS.escape(d.id) + '"]'); if(!f) return; const l = f.querySelector(".chkLiga"); if(l && d.artId){ l.value = d.artId; nvReqPinta(f); } f.querySelector(".chkOk").checked = num(d.cant) > 0; f.querySelector(".chkCant").value = num(d.cant);
      if(d.variantes && d.variantes.length){ const a = nvReqArticulo(f), w = f.querySelector(".nvReqVarLista"); if(w) w.innerHTML = d.variantes.map(v => nvReqFila(a, v)).join(""); const F = [...f.querySelectorAll(".nvReqVarFila")]; F.forEach((x, i) => { const v = d.variantes[i], q = (s, y) => { const e = x.querySelector(s); if(e) e.value = y || ""; }; q("[data-nvreq-talla]", v.talla); q("[data-nvreq-color]", v.color); q("[data-nvreq-cant]", v.cant); }); f.querySelector(".chkCant").value = num(d.cant); } });
      pon("chkNota", nota); $("#chkAvisa").checked = !!avisa; await nvReqGuarda(folio); });
    const e = $("#nvReqError"), dice = e && e.isConnected ? e.textContent : ""; $("#modalReq").hidden = true; return nvReqFirma(req(folio)) !== antes ? {ok:true, t:ult(r)} : {error:dice || ult(r, "No se guardó la recepción")};
  },
  prov: {
    async guarda(id, d){ const n0 = proveedores().length, r = await oye(()=>{ abreProv(id || undefined); if($("#modalProv").hidden) return; ["Nombre", "Contacto", "Tel", "Correo", "Rfc", "Credito", "Notas"].forEach(k => pon("pv" + k, d[k.toLowerCase()])); $("#pvGuardar").click(); }), bien = /guardado/.test(ult(r)); $("#modalProv").hidden = true; return bien ? {ok:true, id: id || (proveedores().length > n0 ? proveedores().at(-1).id : "")} : {error:ult(r)}; },
    async quita(id){ const r = await conRespuesta(async ()=>{ abreProv(id); if($("#modalProv").hidden) return; $("#pvBorrar").click(); await hasta(()=> !provDe(id) || compras().some(r => r.provId === id), 2000); }); $("#modalProv").hidden = true; return provDe(id) ? {error:ult(r)} : {ok:true}; }
  },
  baja: mes => bajaMesCompras(mes), reporte(){ NuvoorReportes.baja("compras"); }
};
/* ---------- vales y almacén de herramienta ---------- */
const herrPon = (h, d) => { ["nombre", "tipo", "uni"].forEach(k => { h[k] = d[k]; }); ["hay", "min", "costo"].forEach(k => { h[k] = Math.max(0, num(d[k])); }); };
NV.val = {
  lista: () => vales(), de: valeDe, herr: () => herramienta(), herrDe, folio: folioVale, tipos: () => TIPOS_VALE, tipo: tipoValeDe, puede: () => puedeAutorizar(), fuera: () => prestados(), piso: () => valorHerr(),
  async pide(clase, d){ const n0 = vales().length, r = await oye(()=>{ valClase = clase; pintaFormVale(); if(clase === "herr"){ pon("vlQue", d.que); pon("vlCuanto", d.cant); pon("vlPara", d.para); } else { pon("vlTipo", d.tipo); pon("vlConcepto", d.para); pon("vlMonto", d.monto); } return levantaVale(); }); return vales().length > n0 ? {ok:true, folio:folioVale(vales().at(-1))} : {error:ult(r)}; },
  async entrega(id, firma){ const v = valeDe(id), e0 = v.estado; if(firma) v.firma = firma; const r = await oye(()=> entregaVale(id)); if(v.estado === e0){ delete v.firma; return {error:ult(r)}; } return {ok:true, t:ult(r)}; },
  rechaza: async id => { const r = await oye(()=> clic("#tab-val", {valeNo:id})); return valeDe(id).estado === "rechazado" ? {ok:true} : {error:ult(r, "Sólo el administrador autoriza los vales")}; },
  devuelve: async id => { const r = await oye(()=> devuelveVale(id)); return valeDe(id).estado === "devuelto" ? {ok:true, t:ult(r)} : {error:ult(r)}; },
  async comprueba(id, gasto, factura){ if(!puedeAutorizar()) return {error:"Los vales los comprueba el administrador"}; const v = valeDe(id), f = document.createElement("div"); f.hidden = true; f.innerHTML = '<input data-vale-gasto="' + esc(id) + '"><input type="checkbox" data-vale-fac="' + esc(id) + '">'; $("#tab-val").prepend(f); f.children[0].value = num(gasto); f.children[1].checked = !!factura; const r = await oye(()=> compruebaVale(id)); f.remove(); return v.estado === "comprobado" ? {ok:true, t:ult(r)} : {error:ult(r)}; },
  papel(id){ abreVale(id); }, async sube(id, file){ const v = valeDe(id), a = v.comprobante; file = await deAqui(file); const r = await oye(()=> subeComprobante(id, file)); cierraDoc(); return v.comprobante !== a ? {ok:true} : {error:ult(r)}; },
  herrGuarda: (id, d) => oye(async ()=>{ let h = id && herrDe(id); if(!h){ h = {id:uid()}; herramienta().push(h); } herrPon(h, d); await guardaVales(); renderVales(); }),
  async herrQuita(id){ const r = await oye(()=> clic("#tab-val", {herrDel:id})); return herrDe(id) ? {error:ult(r)} : {ok:true}; }
};

/* ---------- equipo: asistencia, nómina, expedientes y permisos ---------- */
const PI = () => window.__personalImprenta, persona = id => equipo.find(u => u.id === id);
const conNom = async (q, fn) => { const a = [nmPer, nmRef]; nmPer = q.per; nmRef = q.ref; try{ return await fn(); } finally{ [nmPer, nmRef] = a; } };
NV.eq = {
  /* si el negocio usa Personal, las checadas del celular y del código viven en la nube: se leen de ahí */
  personal: () => !!(window.__personalImprentaActivo && window.__personalImprentaActivo() && PI() && PI().leer), gestor: () => !!(PI() && PI().gestor()),
  async lee(semana){ try{ const r = await PI().leer(semana); return r && r.ok ? r : {error:(r && r.error) || "No se pudo cargar Personal."}; }catch(e){ return {error:/Confirma tu PIN/i.test(e.message||"") ? "Este aparato todavía no sabe quién eres. Toca «Abrir el checador» y escribe tu PIN." : e.message || "Sin conexión con Personal."}; } },
  abre(parte){ if(!PI()) return {error:"Personal no está disponible en este aparato."}; const p = {asistencias:["Asistencias y código", "Quién llegó, a qué hora y el código para checar"], horarios:["Horarios y turnos", "La semana de tu equipo"], prenomina:["Horas y pago de la semana", "Lo que trabajó cada quien"], equipo:["Acceso por correo", "Quién puede entrar desde su celular"]}[parte] || ["Personal", ""];
    if(!NV.detras("asi", ()=> PI().abre(parte))) return {error:"No se pudo abrir Personal. Vuelve a intentarlo."}; return NV.presta("#tab-asi", {t:p[0], s:p[1]}); }, puerta(){ if(typeof pideAcceso === "function") pideAcceso({bloqueo:true}); },
  checa(id){ abreCheca(id); }, tieneClave: u => tieneClave(u), tienePin: u => tienePinNube(u), foto: e => e && e.foto && (e.foto.url || e.foto.data) || "", desde: id => desdeHace(id), min: (id, f) => minutosDia(id, f),
  borraChecada: async id => { if(rolActual() !== "admin") return {error:"Sólo el administrador puede borrar una checada"}; await oye(()=> borraChecada(id)); return asistencias.some(a => a.id === id) ? {error:"No se pudo borrar"} : {ok:true}; },
  /* las mismas cuentas de «Horas del periodo» */
  horas(per, ref){
    const R = rango(per, ref), dias = diasDelRango(R), gente = personasChecador(), filas = gente.map(u => { const porDia = dias.map(d => ({d, min:minutosDia(u.id, d)})), min = porDia.reduce((s, x) => s + x.min, 0); return {u, min, porDia, dias:porDia.filter(x => x.min > 0).length}; }).filter(f => f.min > 0 || f.dias > 0).sort((a, b) => b.min - a.min);
    const cerrados = gente.reduce((s, u) => s + dias.reduce((t, d) => t + turnosDe(u.id, d).filter(x => x.salida).length, 0), 0), en = asistencias.filter(a => a.fecha >= R.ini && a.fecha <= R.fin).length, con = dias.filter(d => filas.some(f => f.porDia.find(x => x.d === d && x.min > 0)));
    return {R, et:etiquetaRango(per, R), filas, dias:con, nDias:con.length, total:filas.reduce((s, f) => s + f.min, 0), sueltas:Math.max(0, en - cerrados*2)};
  },
  async horasXls(per, ref){ const a = [asPer, asRef]; asPer = per; asRef = ref; try{ return await NuvoorReportes.baja("asistencia"); } finally{ [asPer, asRef] = a; } },
  nomina: {
    per: () => P.nominaPeriodo || nmPer, ponPer(p){ nmPer = P.nominaPeriodo = p; persist(); }, cerradas: () => nominas, de: f => nominas.find(n => n.folio === f), sinSueldo: () => equipo.filter(u => u.activo !== false && !num((expDe(u.id).sueldo||{}).monto)), hayHorario: id => Object.keys(horarioDe(id)).some(k => horarioDe(id)[k].entra), extraOn: () => horasExtraOn(),
    /* la comisión que ya trae guardada cada venta del periodo */
    comision: (u, R) => { const f = comisionesDe(ventas.filter(v => v.fecha >= R.ini && v.fecha <= R.fin && (v.vendedor||{}).id === u.id)); return Math.round((f || []).reduce((s, x) => s + num(x.comision), 0)*100)/100; },
    async apunta(id, R, d){ apuntaNomina(id, R, d); expCrea(id).retenciones = d.deduc.filter(x => x.fija).map(x => ({concepto:x.concepto, monto:x.monto, fija:true})); await guardaExpediente(id); },
    justifica: async (id, f, m) => { expCrea(id); justifica(id, f, m); await guardaExpediente(id); }, quitaJust: async (id, f) => { quitaJustificacion(id, f); await guardaExpediente(id); },
    cierra: q => conNom(q, async ()=>{ const n0 = nominas.length, r = await oye(()=> cierraNomina()); return nominas.length > n0 ? {ok:true, t:ult(r)} : {error:ult(r, "No se cerró la nómina")}; }),
    paga: async f => { const r = await oye(()=> pagaNomina(f)); return (nominas.find(n => n.folio === f)||{}).pagada ? {ok:true, t:ult(r)} : {error:ult(r)}; }, reabre: async f => { const r = await conRespuesta(()=> reabreNomina(f)); return nominas.some(n => n.folio === f) ? {error:ult(r)} : {ok:true, t:ult(r)}; },
    recibos(f){ recibosNomina(f); }, xls: q => conNom(q, ()=> NuvoorReportes.baja("nomina"))
  },
  exp: {
    lista: () => conExpediente(), de: expDe, carpetas: () => carpetasExp(), faltan: e => faltantesExp(e), docs: (e, c) => docsCarpeta(e, c), periodos: PERIODOS_SUELDO, tolerancia: () => toleranciaMin(), async ponTolerancia(n){ P.tolerancia = Math.max(0, num(n)); persist(); },
    async guarda(id, k, v){ const e = expCrea(id), [a, b] = k.split("."); if(b) (e[a] = e[a] || {})[b] = v; else e[a] = v; const u = persona(id); if(u) e.nombre = u.nombre||""; const r = await oye(()=> guardaExpediente(id)); return r.dicho.length ? {error:ult(r)} : {ok:true}; },
    async horario(id, dia, k, v){ expCrea(id); horarioDe(id)[dia][k] = v; const r = await oye(()=> guardaExpediente(id)); return r.dicho.length ? {error:ult(r)} : {ok:true}; },
    async copiaLunes(id){ expCrea(id); const h = horarioDe(id), l = h.lun||{}; DIAS_SEM.forEach(([k]) => { if(k !== "lun" && k !== "dom") h[k] = {libre:!!l.libre, entra:l.entra||"", sale:l.sale||""}; }); await oye(()=> guardaExpediente(id)); },
    async sube(id, carp, file){ const n0 = (expDe(id).docs||[]).length; file = await deAqui(file); const a = [expAbierto, expCarpetaSubiendo]; expAbierto = id; expCarpetaSubiendo = carp; const r = await oye(()=> subeDocExp(file)); [expAbierto, expCarpetaSubiendo] = a; return expDe(id).docs.length > n0 ? {ok:true, t:ult(r)} : {error:ult(r, "No se pudo subir el documento")}; },
    async quita(id, doc){ const a = expAbierto; expAbierto = id; const r = await conRespuesta(()=> quitaDocExp(doc)); expAbierto = a; return expDe(id).docs.some(d => d.id === doc) ? {error:ult(r)} : {ok:true}; },
    ver(id, doc){ const d = expDe(id).docs.find(x => x.id === doc); if(d) abreVisor([Object.assign({}, d, {ubic:(carpetasExp().find(c => c.id === d.carpeta)||{}).nombre || "Documento"})], 0); }
  },
  /* permisos: los guarda el mismo formulario de Personal, con todas sus reglas */
  perm: {
    extras: () => EXTRAS_SEC, incluye: rol => (ROLES[rol]||ROLES.admin).ve, existe: t => puedeVer(t) && !(window.__enElPlan && !window.__enElPlan(t)), costos: () => hayControlDeCostos(), primerPin: () => !equipo.some(x => x.rol === "admin" && x.activo !== false && tienePinNube(x)),
    /* con el PIN único, primero se guarda a la persona y luego su PIN: si ése no se puede usar, la persona ya quedó y se dice qué falta */
    async guarda(id, d){
      const K = window.NuvoorCandado, pin = String(d.pin||"").trim(); if(id || !pin || !K || !K.activo()) return NV.eq.perm._guarda(id, d);
      const largo = K.estado().largo, bien = p => new RegExp("^\\d{" + largo + "}$").test(p), jefe = NV.eq.perm.primerPin() && d.rol !== "admin" ? equipo.find(x => x.rol === "admin" && x.activo !== false) : null, suyo = String(d.pinAdmin||"").trim();
      if(!bien(pin) || (jefe && !bien(suyo))) return {error:"El PIN lleva " + largo + " números."}; if(jefe && suyo === pin) return {error:"Tu PIN y el de " + d.nombre + " tienen que ser distintos."};
      const antes = equipo.map(x => x.id), r = await NV.eq.perm._guarda(id, Object.assign({}, d, {pin:"", pinAdmin:""})); if(r.error) return r; const u = equipo.find(x => !antes.includes(x.id)); if(!u) return r;
      try{ if(jefe) await K.ponPin(jefe.id, suyo); await K.ponPin(u.id, pin); renderClaves(); return r; }catch(e){ return {ok:true, t:(u.nombre||"Esa persona") + " ya está en tu equipo, pero sin PIN. " + e.message}; }
    },
    async _guarda(id, d){
      if(!window.__impPermisos) return {error:"Los permisos no cargaron. Recarga la página."};
      const sm = HTMLDialogElement.prototype.showModal; HTMLDialogElement.prototype.showModal = function(){ this.style.display = "none"; this.setAttribute("open", ""); };
      try{ window.__impPermisos.abre(id || null); } finally{ HTMLDialogElement.prototype.showModal = sm; }
      const dlg = document.querySelector("dialog.impPerm[open]"); if(!dlg) return {error:"Entra con tu PIN de administrador para cambiar permisos."};
      const f = dlg.querySelector("form"), E = f.elements; E.nombre.value = d.nombre; if(!E.rol.disabled){ E.rol.value = d.rol; E.rol.dispatchEvent(new Event("change")); }
      f.querySelectorAll("[name=extra]").forEach(x => { x.checked = (d.extra||[]).includes(x.value); }); if(E.veCostos) E.veCostos.checked = !!d.veCostos; E.cotiza.checked = !!d.cotiza; if(E.gerente) E.gerente.checked = !!d.gerente; E.comision.value = num(d.comision) ? d.comision : ""; if(!E.activo.disabled) E.activo.checked = !!d.activo; if(E.pin) E.pin.value = d.pin || ""; if(E.pinAdmin) E.pinAdmin.value = d.pinAdmin || "";
      const er = dlg.querySelector(".impPermError"), r = await oye(async ()=>{ f.requestSubmit(); await hasta(()=> !dlg.isConnected || !er.hidden, 20000); }), mal = dlg.isConnected ? er.textContent || "No se pudo guardar." : ""; if(dlg.isConnected) dlg.close(); return mal ? {error:mal} : {ok:true, t:ult(r)};
    },
    async pin(id, pin){
      const u = persona(id); pin = String(pin||"").trim(); if(!/^[0-9]{4,12}$/.test(pin)) return {error:"El PIN lleva de 4 a 12 números."}; if(equipo.some(x => x.id !== id && x.activo !== false && String(x.pin||"") === pin)) return {error:"Ese PIN ya lo usa otra persona. Escoge otro."};
      const K = window.NuvoorCandado; if(!(K && K.activo()) && DB && u.pinConfigurado === true && !String(u.pin||"").trim()) return {error:"Ya tiene un PIN y todavía no se puede cambiar desde aquí: a tu negocio le falta una actualización. Escríbenos en Ayuda."};
      let bloqueado0 = false; const r = await oye(async ()=>{ if(clvPrimeroAdmin(u)){ bloqueado0 = true; return; } await guardaPinEquipo(id, pin); renderClaves(); pintaNotaBloqueo(); }); return bloqueado0 ? {error:ult(r)} : r.error ? {error:r.error} : {ok:true};
    },
    async quitaPin(id){ const u = persona(id), K = window.NuvoorCandado; if(K && K.activo()){ try{ await K.quitaPin(id); renderClaves(); return {ok:true}; }catch(e){ return {error:e.message}; } } if(DB && u.pinConfigurado === true && !String(u.pin||"").trim()) return {error:"Todavía no se puede quitar desde aquí: a tu negocio le falta una actualización. Mientras, puedes desactivar a la persona."}; u.pin = ""; const r = await oye(async ()=>{ await guardaEquipo({estricto:true}); renderClaves(); pintaNotaBloqueo(); }); return r.error ? {error:r.error} : {ok:true}; }
  }
};

/* ================= CATÁLOGO: el editor de artículos, las técnicas, los materiales y lo que gasta cada cosa ================= */
const soloAdmin = () => rolActual() === "admin" ? "" : "Sólo el administrador puede cambiar el catálogo.";
async function conEditor(id, prepara, elimina){
  if(!cePuede()) return {error:soloAdmin() || "Tu plan no deja cambiar el catálogo."};
  const v = $("#ceVelo"), d0 = v.style.display, o0 = document.body.style.overflow; v.style.display = "none";
  try{
    ceAbre("", id || null, document.body); if(!CE) return {error:"El editor del catálogo no abrió."};
    if(prepara) await prepara();
    const n0 = (cat.articulos||[]).length, r = elimina ? await conRespuesta(()=> ceGuarda(true)) : await oye(()=> ceGuarda(false)), e = $("#ceError"), mal = e.hidden ? "" : e.textContent, hecho = elimina ? (cat.articulos||[]).length < n0 : !mal, nid = CE ? CE.id : "";
    return hecho ? {ok:true, id:nid, t:ult(r)} : {error:mal || ult(r, "No se guardó")};
  } finally{ if(CE){ CE.busy = false; ceCierra(); } v.style.display = d0; document.body.style.overflow = o0; }
}
NV.catalogo = {
  puede: () => cePuede(), unidades: CLAVES_UNIDAD, vacio: c => ceNuevo(c), foto: a => fotoDe(a) || "", pideConteo: a => NuvoorVariantes.usa(a) && ceStockPuede(), conteo: a => NuvoorConteo.normaliza(a), revisaConteo: (a, datos, todo) => { try{ return NuvoorConteo.calcula(ceCopia(a), a, datos, todo); }catch(e){ return {error:e.message}; } },
  /* d = campos de la ficha; x = {file, quitaFoto, conteo:[{talla,color,cantidad}], completo} */
  guarda: (id, d, x) => conEditor(id, async ()=>{
    const uso = JSON.stringify(["tallas","colores","listaTallas","listaColores"].map(k => CE.draft[k]||"")); CE_CAMPOS.forEach(k => { if(k in d) CE.draft[k] = d[k]; });
    if(uso !== JSON.stringify(["tallas","colores","listaTallas","listaColores"].map(k => CE.draft[k]||"")) && NuvoorVariantes.usa(CE.draft)) ceStockProyecta();
    x = x || {}; if(x.conteo){ CE.stockDatos = x.conteo.map(v => ({talla:v.talla, color:v.color, cantidad:String(v.cantidad)})); CE.stockCompleto = !!x.completo; CE.stockDirty = true; }
    if(x.file) CE.file = await deAqui(x.file); if(x.quitaFoto){ CE.file = null; CE.quitaFoto = true; }
  }),
  quita: id => conEditor(id, null, true),
  async ajusta(c, p, que){ if(soloAdmin()) return {error:soloAdmin()}; renderCatalogo(); $("#bulk_cat").value = c; $("#bulk_pct").value = p; $("#bulk_que").value = que; const r = await oye(()=> $("#bulk_go").click()); return /ajustado/.test(ult(r)) ? {ok:true, t:ult(r)} : {error:ult(r, "No se ajustó")}; },
  async codigos(){ const r = await oye(()=> $("#catCodsTodos").click()); return {ok:true, t:ult(r)}; }, etiquetas(L){ hojaEtiquetas(L || cat.articulos, L && L.length === 1 ? "Etiqueta · " + L[0].nombre : "Etiquetas del catálogo"); }, ejemplos(){ abreArranque("agregar"); }, async llena(){ const r = await oye(()=> $("#btnLlenarPrecios").click()); return {ok:true, t:ult(r)}; }, importa(){ NV.detras("cat"); $("#catImportar").click(); },
  log: (n, a, d) => { logPrecio(n, a, d); }, vaciaHist(){ $("#clearHist").click(); },
  /* técnicas */
  tec: {
    clase: t => tecTipo(t), tipos: () => tpLista().map(x => [x.id, x.nom]), rollos: t => svcsParaTecnica(t.id), minuto: t => { migraCostoMinTec(t); return costoMinutoTec(t); },
    pon(t, k, v){ t[k] = v; svGuardaPronto(); }, modo(t, v){ t.modo = v; persist(); }, tipo(t, v){ t.tipo = v; persist(); }, estado: t => (tpPausa(tecTipo(t))||{}).motivo || "", pausa(t, m){ tpPausar(tecTipo(t), m); },
    quita(t){ cat.tecnicas = cat.tecnicas.filter(x => x.id !== t.id); persist(); }, llena: async () => { const r = await oye(()=> $("#btnLlenarPrecios").click()); return {ok:true, t:ult(r)}; },
    campos: CLC_CAMPOS, inicio: (t, m) => clcInicio(t, m), minutoDe: clcMinuto, areaDe: clcArea,
    usa(t, m, v){ const val = m === "min" ? Math.round(clcMinuto(v).minuto*10000)/10000 : Math.round(clcArea(v).cm2*100000)/100000; t[m === "min" ? "costoMin" : "costoCm2"] = val; persist(); return val; }
  },
  /* materiales por medida: ligados con el mismo ancho de la venta suelta */
  mat: { liga: () => tpLigaMateriales().conf.map(c => ({id:c.s.id, nombre:c.s.nombre, en:c.pr.nom, venta:c.o.p, ventaC:c.o.c, art:c.s.precio, artC:c.s.costo})), async resuelve(id, cual){ const r = await oye(()=> tpResuelve(id, cual)); return {ok:true, t:ult(r)}; } },
  /* consumibles y lo que gasta cada cosa */
  gas: {
    unidades: () => UNIDADES_INS.map(u => [u[0], abrevIns(u[0])]), por: a => porDe(a), de: (a, id) => consumosDe(a, id), porMil: i => !!porMil(i), partible: i => esTinta(i) && !i.canal, amarres: id => (cat.consumos||[]).filter(c => c.insumoId === id).length,
    nuevo(d){ const i = Object.assign({id:uid(), nombre:"", unidad:"ml", costo:0, existencia:0, minimo:0}, d); cat.insumos = (cat.insumos||[]).concat([i]); persist(); return i.id; }, pon(id, d){ Object.assign(insumoDe(id), d); persist(); },
    quita(id){ cat.insumos = cat.insumos.filter(x => x.id !== id); cat.consumos = (cat.consumos||[]).filter(c => c.insumoId !== id); persist(); }, async parte(id){ const r = await oye(()=> parteTinta(id)); return {ok:true, t:ult(r)}; },
    amarra(a, id){ const i = (cat.insumos||[])[0]; if(!i) return {error:"Primero agrega un consumible."}; cat.consumos = (cat.consumos||[]).concat([{id:uid(), ancla:a, anclaId:id, insumoId:i.id, cant:0, por:porDe(a)[0][0]}]); persist(); return {ok:true}; },
    cambia(id, k, v){ const c = (cat.consumos||[]).find(x => x.id === id); if(c){ c[k] = v; persist(); } }, suelta(id){ cat.consumos = (cat.consumos||[]).filter(c => c.id !== id); persist(); }
  }
};

/* ================= ARCHIVO: las mismas carpetas por cliente y mes ================= */
NV.archivo = {
  anios: () => [...new Set(ordenesArchivables().map(g => mesDeOrden(g).slice(0, 4)))].sort().reverse(), arbol: (anio, q) => arbolArchivo(anio, String(q||"").toLowerCase()), mes: m => MESES_L[+m.slice(5) - 1] + " " + m.slice(0, 4), piezas: g => piezasExp(g), docs: g => (g.op.docs||[]).map(d => d.clase),
  expediente(f){ abreExpPedido(f); }, orden(f){ verOrdenDe(f); }, async baja(cli, mes){ const r = await oye(()=> bajaCarpeta(cli, mes || null)); return r.dicho.length ? {error:ult(r)} : {ok:true}; }
};

/* ================= AJUSTES ================= */
const CTA = () => typeof CUENTA !== "undefined" ? CUENTA : null, presta = (sel, tab, o) => { NV.detras(tab, ()=>{ try{ window.abrePorAncla(sel); }catch(e){} }); return NV.presta(sel, o); };
let fiscalV = null;
NV.ajustes = {
  guarda(){ persist(); }, logo: () => logoSrc(), subeLogo: async f => { const a = logoSrc(); f = await deAqui(f); const r = await oye(async d =>{ if(!ASSETS){ toast("Para cambiar el logo necesitas permiso de edición"); return; } pega("#logoFile", f); await hasta(()=> logoSrc() !== a || d.some(x => /no se pudo|menos de|pasa de/i.test(x)), 30000); }); return logoSrc() !== a ? {ok:true, t:ult(r)} : {error:ult(r, "No se pudo subir el logo")}; }, quitaLogo(){ $("#btnLogoDef").click(); }, marca(){ aplicaMarca(); },
  comision: () => baseComision(), turnos: () => usaTurnos(), ponTurnos(v){ P.turnos = v; persist(); if(typeof renderCaja === "function") renderCaja(); }, vendedorVe: () => P.vendedorVe === "todas" ? "todas" : "suyas",
  /* folios */
  folios: () => { const c = foliosCfg(), prox = t => Math.min(Math.max(num((c.desde||{})[t], 1), ultimoFolio(t) + 1), topeFolio()), hay = !!letrasFolio(); return {letras:letrasFolio(), serie:serieFolio(), digitos:digitosFolio(), sigue:hay ? letrasFolio() + sumaLetra(extraFolio()) : "", quedan:hay ? Math.min(...["cot","op","req"].map(t => topeFolio() - prox(t) + 1)) : null, muestra:hay ? [["Cotización","cot"],["Orden de producción","op"],["Nota de venta","nv"],["Requisición","req"],["Orden de compra","oc"]].map(x => [x[0], armaFolio(x[1], prox(x[1]))]).concat([["Factura", folioFacturaTxt()]]) : [["Cotización", folioNuevo()]]}; },
  ponLetras(v){ foliosCfg().letras = String(v||"").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 3); alineaSerieFactura(); persist(); reexpideFolioAbierto(); return letrasFolio(); }, ponDigitos(n){ foliosCfg().digitos = num(n, 6); persist(); reexpideFolioAbierto(); }, crece(){ creceSerie(true); alineaSerieFactura(); persist(); reexpideFolioAbierto(); },
  /* bloqueo */
  minutos: () => minutosBloqueo(), ponMinutos(n){ P.bloqueoMin = num(n); persist(); reiniciaInactividad(); pintaNotaBloqueo(); }, sinPin: () => equipo.filter(u => u.activo !== false && !tienePinNube(u)),
  /* el PIN único y el checador (personal/candado-imprenta.js): null mientras el negocio no lo tenga */
  candado: () => window.NuvoorCandado && window.NuvoorCandado.activo() ? window.NuvoorCandado : null,
  /* facturación: datos en el mismo lugar; los sellos se suben con la misma pieza del cotizador (prestado.js), que los manda directo al proveedor del SAT */
  fiscal: () => empresaFiscal(), puede: () => puedeFacturar(), regimenes: REGIMENES, folioFactura: () => folioFacturaTxt(), async constancia(f){ f = await deAqui(f); const a = JSON.stringify(P.empresa), r = await oye(async d =>{ pega("#csfEmpresaFile", f); await hasta(()=> d.length > 1, 25000); }); return JSON.stringify(P.empresa) !== a ? {ok:true, t:ult(r)} : {error:ult(r, "No pude leer esa constancia. Revisa que sea el PDF del SAT.")}; },
  abreFactura(){ return presta("#cardTimbrado", "set", {t:"Conexión con el SAT", s:"Tus sellos van directo al proveedor autorizado; Nuvoor no los guarda", cierra: ()=>{ fiscalV = null; }}); },
  async nube(fresco){ if(fiscalV && !fresco && Date.now() - fiscalV.t < 45000) return fiscalV; const C = CTA(), v = {t:Date.now(), ficha:null, timbres:null}; if(typeof SB !== "undefined" && SB && C && C.id){ try{ const r = await SB.rpc("fiscal_emisor_ficha", {p_cuenta:C.id}); if(!r.error) v.ficha = r.data; }catch(e){} try{ let r = await SB.rpc("timbres_estado", {p_cuenta:C.id}); if(r.error || !r.data) r = await SB.rpc("mis_timbres"); if(!r.error && r.data && typeof r.data === "object") v.timbres = r.data; }catch(e){} } return fiscalV = v; },
  /* plan: lo que dice la cuenta; contratar, pagar o dar de baja se hace en «Mi plan» */
  plan: () => { const C = CTA(); if(!C) return null; const f = n => { try{ return n(); }catch(e){ return null; } }; return {nombre:f(()=> nombrePlan()) || "", vence:String(C.vence||"").slice(0, 10), prueba:!!f(()=> esPrueba()), sin:!!f(()=> sinPlan()), viva:!!f(()=> vigente()), ciclo:C.ciclo||"", paga:C.stripe_cliente ? "stripe" : C.mp_preapproval_id ? "mp" : "", dueno:!!f(()=> puedeGestionarPlan()), planes:f(()=> Object.keys(PLANES_NUVOOR).map(k => Object.assign({id:k, mio:plan() === k && vigente()}, PLANES_NUVOOR[k]))) || []}; },
  abrePlan(cual){ if(!CTA()) return {error:"Tu plan se ve cuando entras con tu cuenta."}; $("#btnPlanes").click(); const b = document.querySelector('[data-plantab="' + (cual || "susc") + '"]'); if(b) b.click(); return {ok:true}; },
  /* respaldo del catálogo: el mismo archivo que se copiaba en Ajustes, ahora se descarga */
  exporta(){ if(window.__exigeVigenciaNuvoor && !window.__exigeVigenciaNuvoor()) return {error:"Tu plan está suspendido. Actualiza tu pago para descargarlo."}; const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({cat, P}, null, 2)], {type:"application/json"})); a.download = "Catalogo_" + (P.empresa.nombre||"imprenta").replace(/[^\wáéíóúñÁÉÍÓÚÑ]+/g, "_") + "_" + hoyISO() + ".json"; a.click(); setTimeout(()=> URL.revokeObjectURL(a.href), 4000); return {ok:true, t:"Respaldo descargado"}; },
  async importa(f){ f = await deAqui(f); let o = null; try{ o = JSON.parse(await f.text()); }catch(e){} if(!o || !o.cat || !Array.isArray(o.cat.articulos)) return {error:"Ese archivo no es un respaldo de tu catálogo."}; const r = await oye(async d =>{ pega("#fileIn", f); await hasta(()=> d.length > 0, 8000); }); return /importado/i.test(ult(r, "")) ? {ok:true, t:"Listo, tu catálogo quedó como en el respaldo"} : {error:ult(r, "No se pudo leer el respaldo")}; },
  async ejemplo(){ const r = await oye(()=> $("#btnReset").click()); return {ok:true, t:ult(r)}; }
};

/* ================= AYUDA, NEGOCIOS Y CRM ================= */
/* igual que guardaTicket, pero si la base no lo recibió lo dice: un reporte que no salió no puede decir «enviado» */
async function subeTicket(t){ const i = soporte.findIndex(x => x.id === t.id), a = i >= 0 ? soporte[i] : null; if(i >= 0) soporte[i] = t; else soporte.unshift(t);
  if(!DB){ lsSet("soporte", soporte); return {ok:true}; }
  try{ if(navigator.onLine === false) throw 0; const c = JSON.parse(JSON.stringify(t)); delete c.id; await DB.collection("soporte").doc(t.id).set(c); return {ok:true}; }catch(e){ if(a) soporte[i] = a; else soporte = soporte.filter(x => x.id !== t.id); return {error:"No salió. Revisa tu internet y vuelve a intentarlo."}; } }
NV.ayuda = {
  async trae(){ await cargaSoporte(); return soporte; }, lista: () => soporte, estado: t => textoEstado(t), pantallas: AYUDA_PANTALLA,
  async manda({donde, texto, detenido}){ const t = {id:uid(), folio:"AY-" + hoyISO().replace(/-/g, "").slice(2) + "-" + String(soporte.length + 1).padStart(2, "0"), asunto:texto.split("\n")[0].slice(0, 70), estado:"enviado", bloquea:!!detenido, pantalla:donde, creado:hoyISO() + " " + horaAhora(), sinLeer:false, contexto:Object.assign(contextoAhora(), {pantalla:donde + " (vista nueva)"}), errores:erroresSesion.slice(0, 8), mensajes:[{de:"cliente", txt:texto, hora:horaAhora()}]}; const r = await subeTicket(t); return r.error ? r : {ok:true, id:t.id}; },
  async contesta(id, txt, como){ const o = soporte.find(x => x.id === id); if(!o) return {error:"No encuentro ese reporte."}; const t = JSON.parse(JSON.stringify(o)); t.mensajes.push({de:"cliente", txt, hora:horaAhora()}); if(como === "si") t.estado = "cerrado"; else if(como === "no"){ t.estado = "enviado"; t.reabierto = (t.reabierto||0) + 1; } else if(t.estado === "esperando") t.estado = "enviado"; return await subeTicket(t); },
  async leido(id){ const t = soporte.find(x => x.id === id); if(t && t.sinLeer){ t.sinLeer = false; await guardaTicket(t); const p = $("#ayudaPin"); if(p) p.hidden = true; } }
};
NV.negocios = { lista: () => [...document.querySelectorAll("#empresaSel option")].map(o => ({id:o.value, nombre:o.textContent, aqui:o.selected})), otros: () => typeof EMPRESAS !== "undefined" && EMPRESAS.some(e => productosEmpresa(e).some(p => p !== "taller")), cambia(id){ const s = $("#empresaSel"); s.value = id; s.dispatchEvent(new Event("change", {bubbles:true})); }, irOtros(){ location.href = "acceso.html"; } };
/* ---------- sacar costos ----------
   La calculadora de una pieza usa la hora y los gastos que se contestaron en la guía (cat.costeo.guia), para que no haya dos verdades. */
const cgG = () => ((cat && cat.costeo) || {}).guia || {}, cgGastos = () => { const g = cgG(); return Object.values(g.gastos||{}).reduce((s, v) => s + num(v), 0) + Object.values(g.extra||{}).reduce((s, x) => s + num(x.m), 0); };
const cgHay = () => { const g = cgG(), m = g.modo || "hora"; return cgGastos() > 0 && num({hora:g.hora, peso:g.venta, pieza:g.pz}[m]) > 0; };
const cpTiempo0 = cpTiempo, cpFijos0 = cpFijos;
cpTiempo = function(){ if(!cgHay()) return cpTiempo0(); const g = cgG(), t = (g.gente||{}).taller; if(g.quien === "yo" || !t) return g.quien === "yo" ? 0 : cpTiempo0(); return num(CP.minutos)/60 * (t.mes != null ? num(t.mes)/Math.max(1, num(t.hrs, 160)) : num(t.hora)); };
cpFijos = function(){ if(!cgHay()) return cpFijos0(); const g = cgG(), m = g.modo || "hora", T = cgGastos(); if(m === "pieza") return T/num(g.pz); if(m === "hora") return T/num(g.hora)*num(CP.minutos)/60; const r = cpCostea(); return r ? T/num(g.venta)*num(r.subtotal) : 0; };
NV.costosGuia = { hay: cgHay, cuenta: () => (CTA()||{}).id || "", listo: () => window.__cargaLista === true && !window.__cargaIncompleta, libre: () => !document.querySelector(".modal:not([hidden]),#arranque:not([hidden])") };
/* el CRM sigue privado: sólo lo ve quien es de Nuvoor, hasta que se abra a los negocios */
NV.crm = { hay: () => typeof SOY_STAFF !== "undefined" && SOY_STAFF === true, url: "../ia/index.html" };
}
