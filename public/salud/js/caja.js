/* Nuvoor Health & Fitness · cobros, recibos, clases y membresías (etapa 4) y la liga con Nuvoor CRM.
   La base decide (SQL 101 y 102): folio propio del consultorio, un cobro no se cambia ni se borra
   (se cancela con motivo), el cupo de una clase no se pasa y la IA de Nuvoor CRM sólo agenda si el
   dueño la encendió. Aquí no se cobra ninguna tarjeta: sólo se registra cómo pagó.
   El recibo no lleva nada clínico. Nada se guarda en el navegador. */
(function () {
  "use strict";
  window.HFCaja = function (X) {
    const { $, $$, esc, API, S, ST, toast, errorBonito, abreHoja, cierraHoja, pie, val, fechaC, diaDe, hm, minDe, hoy, suma, dow, DIAS, paciente, persona, servicio, pinta, esDueno } = X;
    const METODO = { efectivo: "Efectivo", tarjeta: "Tarjeta (terminal)", transferencia: "Transferencia" };
    const IVA = { exento: "Exento", "0": "Tasa 0", "16": "IVA 16 % incluido" };
    const RES = { reservada: ["Reservó", "i"], asistio: ["Asistió", "ok"], falto: ["No vino", "no"], cancelada: ["Canceló", "no"] };
    const K = { dia: null, cobros: [], corte: null, clases: [], reservas: [], planes: [], membresias: [], liga: null, negociosCrm: null, semana: null, cargado: false, error: "" };
    const pesos = (n) => "$" + Number(n || 0).toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const pesos0 = (n) => "$" + Number(n || 0).toLocaleString("es-MX", { maximumFractionDigits: 0 });
    const veCaja = () => esDueno() || ((S.info && S.info.yo) || []).some((p) => p.cargo === "recepcion");
    const conClases = () => S.info && S.info.modo !== "consultas";
    const coaches = () => S.equipo.filter((p) => p.activo && p.da_clases);
    const lunes = (d) => suma(d, -((dow(d) + 6) % 7));
    const hhmm = (t) => String(t || "").slice(0, 5);
    const minT = (t) => { const [h, m] = hhmm(t).split(":"); return +h * 60 + +m; };
    const usadas = (m) => Number(m.usadas || 0);
    const vigentes = (pid, fecha) => K.membresias.filter((m) => m.paciente_id === pid && m.estado === "activa" && fecha >= m.inicia && fecha <= m.vence && (m.clases_total == null || usadas(m) < m.clases_total));

    /* ---------- carga ---------- */
    async function cargaCobros() { K.dia = K.dia || hoy(); const [c, k] = await Promise.all([API.cobros(K.dia, suma(K.dia, 1)), veCaja() ? API.corte(K.dia).catch(() => null) : null]); K.cobros = c; K.corte = k; }
    async function cargaClases() { K.semana = K.semana || lunes(hoy()); const [c, r, p, m] = await Promise.all([API.clases(), API.reservas(K.semana, suma(K.semana, 7)), API.planes(), API.membresias()]); K.clases = c; K.reservas = r; K.planes = p; K.membresias = m; }
    async function carga(v) { K.error = ""; try { if (v === "cobros") await cargaCobros(); else if (v === "clases") await cargaClases(); else if (v === "planes") { K.planes = await API.planes(); } else if (v === "crm") { K.liga = await API.crmLiga(); if (esDueno() && !K.negociosCrm) K.negociosCrm = await API.crmMisNegocios().catch(() => []); } K.cargado = true; } catch (e) { K.error = errorBonito(e); } }

    /* ---------- Cobros ---------- */
    function vCobros() {
      const d = K.dia || hoy(), L = K.cobros, vivos = L.filter((c) => c.estado === "pagado");
      let h = '<div class="cab"><div class="crece"><h1 class="titulo">Cobros</h1><p class="sub" style="margin:4px 0 0">' + esc(DIAS[dow(d)] + " " + fechaC(d)) + (d === hoy() ? " · hoy" : "") + '</p></div><button class="btn" data-a="k-dia" data-d="' + suma(d, -1) + '" aria-label="Día anterior">‹</button><button class="btn" data-a="k-dia" data-d="' + suma(d, 1) + '" aria-label="Día siguiente"' + (d >= hoy() ? " disabled" : "") + '>›</button><button class="btn pri" data-a="k-cobra">+ Cobro</button></div>';
      if (K.error) return h + '<section class="tarjeta"><p class="mal">' + esc(K.error) + "</p></section>";
      if (K.corte) { const k = K.corte;
        h += '<section class="franja" style="--k:4">' + [["Cobrado", pesos0(k.total), vivos.length + (vivos.length === 1 ? " cobro" : " cobros")], ["Efectivo", pesos0(k.efectivo), "en caja"], ["Tarjeta", pesos0(k.tarjeta), "en la terminal"], ["Transferencia", pesos0(k.transferencia), k.cancelados ? k.cancelados + (k.cancelados === 1 ? " cancelado" : " cancelados") : "sin cancelados"]]
          .map(([a, b, c]) => '<div class="kp"><small>' + esc(a) + "</small><b>" + esc(b) + "</b><small>" + esc(c) + "</small></div>").join("") + "</section>"; }
      // Citas atendidas de hoy que aún no se cobran
      const porCobrar = d === hoy() ? S.citasHoy.filter((c) => ["llego", "atendida"].includes(c.estado) && !L.some((x) => x.cita_id === c.id && x.estado === "pagado")) : [];
      if (porCobrar.length) h += '<section class="tarjeta"><h2>Por cobrar</h2><div class="filas">' + porCobrar.map((c) => '<button class="fp" data-a="k-cobra" data-cita="' + esc(c.id) + '"><span class="av chico">' + esc(hm(minDe(c.inicia))) + '</span><span class="fp-t"><b>' + esc(paciente(c.paciente_id).nombre) + "</b><small>" + esc(servicio(c.servicio_id).nombre + " · " + persona(c.profesional_id).nombre) + '</small></span><span class="fp-s">' + pesos0(c.precio) + "</span></button>").join("") + "</div></section>";
      h += '<section class="tarjeta"><h2>' + (L.length ? "Cobros del día" : "Sin cobros este día") + "</h2>" + (L.length ? '<div class="filas">' + L.map((c) => '<button class="fp" data-a="k-ver" data-id="' + esc(c.id) + '"' + (c.estado === "cancelado" ? ' style="opacity:.62"' : "") + '><span class="av chico">' + c.folio + '</span><span class="fp-t"><b>' + esc(c.paciente_id ? paciente(c.paciente_id).nombre : "Público en general") + "</b><small>" + esc(c.conceptos.map((x) => x.concepto).join(", ") + " · " + METODO[c.metodo] + " · " + hm(minDe(c.creado))) + (c.estado === "cancelado" ? " · cancelado" : "") + '</small></span><span class="fp-s">' + (c.estado === "cancelado" ? "<s>" + pesos0(c.total) + "</s>" : pesos0(c.total)) + "</span></button>").join("") + "</div>" : '<p class="vacio">Cuando cobres una consulta, una clase o una membresía, aparece aquí con su folio.</p>') + "</section>";
      h += '<p class="mini">Nuvoor no cobra tarjetas: aquí registras cómo te pagaron. El recibo no lleva nada del expediente.</p>';
      return h;
    }
    function filaConcepto(i, c) {
      return '<div class="k-conc" data-i="' + i + '"><input name="cc' + i + '" maxlength="120" placeholder="Concepto" value="' + esc(c.concepto || "") + '" aria-label="Concepto"><input name="cn' + i + '" type="number" min="1" step="1" value="' + (c.cant || 1) + '" aria-label="Cantidad"><input name="cp' + i + '" type="number" min="0" step="0.01" value="' + (c.precio != null ? c.precio : "") + '" placeholder="Precio" aria-label="Precio con IVA"><select name="ci' + i + '" aria-label="IVA">' + Object.entries(IVA).map(([k, t]) => '<option value="' + k + '"' + ((c.iva || "exento") === k ? " selected" : "") + ">" + t + "</option>").join("") + "</select></div>";
    }
    function leeConceptos() { const f = $("#hform"), out = []; $$(".k-conc", f).forEach((r) => { const i = r.dataset.i, n = f.elements["cc" + i].value.trim(), p = Number(f.elements["cp" + i].value); if (!n && !p) return; out.push({ concepto: n, cant: Number(f.elements["cn" + i].value) || 1, precio: p, iva: f.elements["ci" + i].value }); }); return out; }
    function totalHoja() { const t = leeConceptos().reduce((s, c) => s + c.cant * (c.precio || 0), 0), e = $("#k-total"); if (e) e.textContent = pesos(t); const r = $("#hform").elements.recibido, cb = $("#k-cambio"); if (r && cb) { const v = Number(r.value || 0); cb.textContent = v > t ? "Cambio: " + pesos(v - t) : ""; } return t; }
    function hojaCobro(o) {
      o = o || {};
      const c = o.cita ? S.citasHoy.concat(S.citasDia || []).find((x) => x.id === o.cita) : null, m = o.membresia ? K.membresias.find((x) => x.id === o.membresia) : null;
      const pid = (c && c.paciente_id) || (m && m.paciente_id) || o.pac || "";
      const conc = c ? [{ concepto: servicio(c.servicio_id).nombre, cant: 1, precio: Number(c.precio || servicio(c.servicio_id).precio || 0), iva: servicio(c.servicio_id).iva || "exento" }]
        : m ? [{ concepto: "Membresía · " + m.nombre, cant: 1, precio: Number(m.precio), iva: "16" }] : [{ concepto: "", cant: 1, precio: "", iva: "exento" }];
      abreHoja('<h2>' + (c ? "Cobrar la consulta" : m ? "Cobrar la membresía" : "Nuevo cobro") + '</h2><label>¿A quién?<select name="pac"' + (c || m ? " disabled" : "") + '><option value="">Público en general</option>' + S.pacientes.filter((p) => !p.archivado_en).map((p) => '<option value="' + esc(p.id) + '"' + (p.id === pid ? " selected" : "") + ">" + esc(p.nombre) + "</option>").join("") + "</select></label>" +
        (c ? '<p class="mini" style="margin:0">' + esc(servicio(c.servicio_id).nombre + " con " + persona(c.profesional_id).nombre + " · " + hm(minDe(c.inicia))) + "</p>" : "") +
        '<div class="k-concs" id="k-concs">' + conc.map((x, i) => filaConcepto(i, x)).join("") + '</div><button type="button" class="btn chico" data-a="k-mas" style="justify-self:start">+ Otro concepto</button>' +
        '<p class="mini" style="margin:0">El precio ya lleva el IVA. Muchas consultas de salud van exentas: confírmalo con tu contador.</p>' +
        '<div class="k-tot"><span>Total</span><b id="k-total">$0.00</b></div>' +
        '<div class="chips" role="radiogroup" aria-label="Cómo pagó">' + Object.entries(METODO).map(([k, t], i) => '<button type="button" class="chip" data-a="k-metodo" data-v="' + k + '" aria-pressed="' + (i === 0) + '">' + esc(t) + "</button>").join("") + '</div><input type="hidden" name="metodo" value="efectivo">' +
        '<div id="k-pago"><label>Recibido<input name="recibido" type="number" min="0" step="0.01" inputmode="decimal" placeholder="Lo que te dio"></label><small id="k-cambio" class="mini"></small></div>' +
        '<label id="k-ref" hidden>Folio del voucher o de la transferencia (opcional)<input name="referencia" maxlength="40" autocomplete="off" placeholder="Por ejemplo: 004512"></label>' +
        '<p class="mini" id="k-ref-nota" hidden>Nunca escribas el número de la tarjeta.</p>' + pie("Cobrar"),
      async () => {
        const conceptos = leeConceptos(), metodo = val("metodo");
        if (!conceptos.length || conceptos.some((x) => x.concepto.length < 2 || !(x.precio > 0))) return toast("Cada concepto lleva nombre y precio.");
        const t = conceptos.reduce((s, x) => s + x.cant * x.precio, 0), rec = metodo === "efectivo" ? Number(val("recibido") || t) : 0;
        if (metodo === "efectivo" && rec < t) return toast("Lo recibido no cubre el total.");
        if (/\d{13,}/.test(val("referencia").replace(/\s/g, ""))) return toast("No escribas el número de la tarjeta. Basta con el folio del voucher.");
        const r = await API.cobra({ paciente_id: (c || m) ? undefined : (val("pac") || null), cita_id: c ? c.id : null, membresia_id: m ? m.id : null, conceptos, metodo, recibido: rec, referencia: val("referencia") });
        cierraHoja(); K.dia = hoy(); await cargaCobros(); if (ST.vista === "clases") await cargaClases(); pinta();
        toast("Cobro " + r.folio + " por " + pesos(r.total) + (r.cambio > 0 ? ". Cambio: " + pesos(r.cambio) : "") + "."); hojaRecibo(r.id);
      });
      totalHoja();
    }
    function hojaRecibo(id) {
      const c = K.cobros.find((x) => x.id === id); if (!c) return;
      const puede = c.estado === "pagado" && (esDueno() || (c.creado_por === (S.yo && S.yo.id) && diaDe(c.creado) === hoy()));
      abreHoja('<h2>Cobro ' + c.folio + (c.estado === "cancelado" ? ' <span class="et no">Cancelado</span>' : "") + '</h2><p class="sub" style="margin:0">' + esc((c.paciente_id ? paciente(c.paciente_id).nombre : "Público en general") + " · " + fechaC(diaDe(c.creado)) + " · " + hm(minDe(c.creado))) + "</p>" +
        '<div class="k-rec">' + c.conceptos.map((x) => '<div class="renglon"><span class="crece">' + esc((x.cant > 1 ? x.cant + " × " : "") + x.concepto) + '<small class="mini" style="display:block">' + esc(IVA[x.iva || "16"]) + "</small></span><b>" + pesos(x.cant * x.precio) + "</b></div>").join("") + '<div class="renglon"><span class="crece"><b>Total</b></span><b>' + pesos(c.total) + "</b></div></div>" +
        '<dl class="datos"><div><dt>Pagó con</dt><dd>' + esc(METODO[c.metodo]) + "</dd></div>" + (c.metodo === "efectivo" ? "<div><dt>Recibido</dt><dd>" + pesos(c.recibido) + "</dd></div><div><dt>Cambio</dt><dd>" + pesos(c.cambio) + "</dd></div>" : c.referencia ? "<div><dt>Folio</dt><dd>" + esc(c.referencia) + "</dd></div>" : "") + (c.iva > 0 ? "<div><dt>IVA incluido</dt><dd>" + pesos(c.iva) + "</dd></div>" : "") + "</dl>" +
        (c.estado === "cancelado" ? '<p class="mal">Se canceló: ' + esc(c.motivo_cancela) + "</p>" : "") +
        '<p class="mini">El recibo no es una factura y no lleva nada del expediente.</p>' +
        '<div class="hoja-pie">' + (puede ? '<button type="button" class="btn peligro" data-a="k-cancela" data-id="' + esc(c.id) + '">Cancelar cobro</button>' : "") + '<button type="button" class="btn" data-a="cierra">Cerrar</button>' + (c.estado === "pagado" && veCaja() && window.NuvoorFiscal ? '<button type="button" class="btn" data-a="k-factura" data-id="' + esc(c.id) + '">Facturar</button>' : "") + '<button type="button" class="btn pri" data-a="k-pdf" data-id="' + esc(c.id) + '">Recibo en PDF</button></div>');
    }
    /* ---------- Factura de un cobro (SQL 104): el mismo camino que Imprenta, Store y Restaurant ----------
       La clave SAT de cada concepto se confirma aquí y se recuerda para la siguiente vez. Al timbrador sólo va
       lo de la venta (conceptos, total, forma de pago) y los datos fiscales de quien pide la factura. */
    const REGIMEN = [["605", "Sueldos y salarios"], ["612", "Actividades empresariales y profesionales"], ["626", "Régimen Simplificado de Confianza"], ["606", "Arrendamiento"], ["608", "Demás ingresos"], ["616", "Sin obligaciones fiscales"], ["621", "Incorporación fiscal"], ["625", "Plataformas tecnológicas"], ["601", "General de ley, personas morales"], ["603", "Personas morales sin fines de lucro"]];
    const USO = [["D01", "Honorarios médicos, dentales y gastos hospitalarios"], ["D02", "Gastos médicos por incapacidad o discapacidad"], ["G03", "Gastos en general"]];
    const UNIDAD = [["E48", "Servicio"], ["H87", "Pieza"], ["ACT", "Actividad"]];
    const FORMA = { efectivo: ["01", "Efectivo"], transferencia: ["03", "Transferencia"], tarjeta: ["04", "Tarjeta de crédito"] };
    async function pideFactura(accion, extra) {
      const cli = API.cliente(), { data } = await cli.auth.getSession(); if (!data || !data.session) throw new Error("Vuelve a iniciar sesión para facturar.");
      const r = await fetch(String(window.CONFIG.SUPABASE_URL).replace(/\/+$/, "") + "/functions/v1/facturacion-ventas", { method: "POST", headers: { Authorization: "Bearer " + data.session.access_token, apikey: window.CONFIG.SUPABASE_ANON_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ cuenta: S.cuenta.id, sistema: "salud", ...extra, accion }) });
      const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || "No se pudo consultar la facturación."); return d;
    }
    async function hojaFactura(id) {
      const c = K.cobros.find((x) => x.id === id); if (!c) return;
      const fp = FORMA[c.metodo];
      abreHoja('<h2>Factura del cobro ' + c.folio + '</h2><p class="sub" style="margin:0">' + pesos(c.total) + " · " + esc(METODO[c.metodo]) + " · " + fechaC(diaDe(c.creado)) + "</p>" +
        '<section class="k-fac"><h3>Clave SAT de cada concepto</h3><div id="k-fac-claves" class="k-fac-l"><p class="mini">Cargando…</p></div><p class="mini" style="margin:6px 0 0">Pregúntale a tu contador qué clave lleva cada servicio. Nuvoor la recuerda para la siguiente vez.</p></section>' +
        '<section class="k-fac"><h3>¿A quién se factura?</h3><div class="k-fac-g"><label>RFC<input name="f_rfc" maxlength="13" autocapitalize="characters" placeholder="12 o 13 letras y números" style="text-transform:uppercase"></label><label>Código postal<input name="f_cp" inputmode="numeric" maxlength="5" placeholder="58000"></label></div>' +
        '<label>Nombre o razón social<input name="f_razon" maxlength="300" placeholder="Como viene en su constancia"></label>' +
        '<div class="k-fac-g"><label>Régimen fiscal<select name="f_regimen"><option value="">Elige el de su constancia</option>' + REGIMEN.map(([k, t]) => '<option value="' + k + '">' + k + " · " + esc(t) + "</option>").join("") + "</select></label>" +
        '<label>Uso del CFDI<select name="f_uso">' + USO.map(([k, t]) => '<option value="' + k + '">' + k + " · " + esc(t) + "</option>").join("") + "</select></label></div>" +
        '<p class="mini" style="margin:0">Forma de pago: ' + fp[0] + " · " + fp[1] + ", como se cobró. Una sola exhibición (PUE).</p></section>" +
        '<div id="k-fac"></div><div id="k-fac-cancela"></div><div class="hoja-pie"><button type="button" class="btn" data-a="k-ver" data-id="' + esc(id) + '">Volver al cobro</button></div>');
      let info;
      try { info = await API.cobroClaves(id); } catch (e) { $("#k-fac-claves").innerHTML = '<p class="mal">' + esc(errorBonito(e)) + "</p>"; return; }
      const fijo = info.facturado;
      $("#k-fac-claves").innerHTML = info.conceptos.map((x, i) => '<div class="k-fac-c"><span class="crece"><b>' + esc(x.concepto) + "</b>" + (x.recordada ? '<small class="mini" style="display:block">La que usaste la última vez</small>' : "") + '</span><input name="f_clave' + i + '" inputmode="numeric" maxlength="8" placeholder="8 números" value="' + esc(x.clave) + '" aria-label="Clave SAT de ' + esc(x.concepto) + '"' + (fijo ? " disabled" : "") + '><select name="f_unidad' + i + '" aria-label="Unidad"' + (fijo ? " disabled" : "") + ">" + UNIDAD.map(([k, t]) => '<option value="' + k + '"' + (x.unidad === k ? " selected" : "") + ">" + t + "</option>").join("") + "</select></div>").join("");
      const host = $("#k-fac");
      window.NuvoorFiscal.montar(host, {
        classes: { primary: "btn pri", secondary: "btn" },
        context: () => ($("#k-fac") === host ? { cliente: API.cliente(), cuenta: S.cuenta.id, sistema: "salud", documento: id } : null),
        receptor: () => ({ rfc: val("f_rfc").toUpperCase(), razon: val("f_razon"), cp: val("f_cp"), regimen: val("f_regimen"), uso: val("f_uso"), metodo: "PUE", forma: fp[0] }),
        preparar: async () => {
          if (!/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/.test(val("f_rfc").toUpperCase())) throw new Error("Revisa el RFC: son 12 o 13 letras y números.");
          if (val("f_razon").length < 3) throw new Error("Escribe el nombre o la razón social como viene en su constancia.");
          if (!/^\d{5}$/.test(val("f_cp"))) throw new Error("El código postal lleva 5 números.");
          if (!val("f_regimen")) throw new Error("Elige el régimen fiscal de su constancia.");
          if ((await API.cobroClaves(id)).facturado) return;
          const lista = info.conceptos.map((x, i) => ({ clave: val("f_clave" + i), unidad: val("f_unidad" + i) || "E48" }));
          if (lista.some((x) => !/^\d{8}$/.test(x.clave))) throw new Error("A cada concepto ponle su clave SAT de 8 números.");
          await API.ponClaves(id, lista);
        },
        resultado: async (f) => { $$("#k-fac-claves input, #k-fac-claves select").forEach((e) => { e.disabled = true; }); pintaCancelaFactura(id, f); },
      });
      if (fijo) pideFactura("estado", { documento: id }).then((d) => pintaCancelaFactura(id, d.factura)).catch(() => {});
    }
    function pintaCancelaFactura(id, f) {
      const h = $("#k-fac-cancela"); if (!h) return;
      h.innerHTML = f && f.estado === "timbrada" && esDueno() ? '<section class="k-fac"><h3>Cancelar la factura</h3><p class="mini" style="margin:0">Si el cobro se va a cancelar o la factura salió mal, primero se cancela la factura.</p><div class="fila" style="margin-top:8px;flex-wrap:wrap"><select name="f_motivo" aria-label="Motivo"><option value="02">02 · Salió con errores</option><option value="03">03 · No se dio el servicio</option></select><button type="button" class="btn peligro" data-a="k-fac-cancela" data-id="' + esc(id) + '">Cancelar factura</button></div></section>' : "";
    }
    function hojaCancela(id) {
      const c = K.cobros.find((x) => x.id === id);
      abreHoja('<h2>Cancelar el cobro ' + c.folio + '</h2><p class="sub">No se borra: queda cancelado, con tu nombre, la hora y el motivo. Si hay que devolver dinero, devuélvelo como se pagó.</p><label>¿Por qué se cancela?<input name="motivo" required minlength="5" maxlength="200" placeholder="Por ejemplo: se cobró dos veces"></label>' + pie("Cancelar cobro"),
        async () => { const m = val("motivo"); if (m.length < 5) return toast("Escribe por qué se cancela."); await API.cancelaCobro(id, m); cierraHoja(); await cargaCobros(); pinta(); toast("Cobro " + c.folio + " cancelado."); });
    }
    /* Recibo en PDF: negocio, folio, fecha, a quién, conceptos, total y forma de pago. Nada clínico. */
    const guion = (src) => new Promise((ok, mal) => { if (document.querySelector('script[data-hf="' + src + '"]')) return ok(); const s = document.createElement("script"); s.src = src; s.dataset.hf = src; s.onload = ok; s.onerror = () => mal(new Error("No se pudo cargar " + src)); document.head.appendChild(s); });
    let LOGO = null;
    const logo = () => LOGO ? Promise.resolve() : new Promise((ok) => { const im = new Image(); im.onload = () => { try { const c = document.createElement("canvas"); c.width = c.height = 128; c.getContext("2d").drawImage(im, 0, 0, 128, 128); LOGO = c.toDataURL("image/png"); } catch (e) { LOGO = null; } ok(); }; im.onerror = () => ok(); im.src = "../marca/n-512.png"; });
    async function pdf(id) {
      const r = await API.recibo(id); if (!r) return toast("No tienes acceso a ese recibo.");
      await guion("lib/jspdf.umd.min.js"); await logo();
      const doc = hazPdf(r), nom = ("Recibo " + r.folio + " " + r.para).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/-+$/, "") + ".pdf";
      K.ultimoPdf = { nombre: nom, paginas: doc.getNumberOfPages(), datos: doc.output("datauristring"), texto: JSON.stringify(r) };
      doc.save(nom); toast("Recibo listo: " + nom + ".");
    }
    function hazPdf(r) {
      const J = window.jspdf.jsPDF, doc = new J({ unit: "pt", format: [396, 612], compress: true }), W = 396, M0 = 30;
      const t = (x) => String(x == null ? "" : x);
      doc.setFillColor(23, 32, 66); doc.rect(0, 0, W, 92, "F"); doc.setFillColor(68, 88, 164); doc.rect(0, 92, W, 3, "F");
      if (LOGO) { doc.setFillColor(242, 246, 251); doc.roundedRect(W - M0 - 44, 22, 44, 44, 10, 10, "F"); doc.addImage(LOGO, "PNG", W - M0 - 39, 27, 34, 34, "logo-n", "FAST"); }
      doc.setTextColor(158, 180, 240); doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.text(t(r.negocio).toUpperCase(), M0, 34);
      doc.setTextColor(255, 255, 255); doc.setFontSize(21); doc.text("Recibo " + r.folio, M0, 62);
      doc.setFont("helvetica", "normal"); doc.setFontSize(10);
      doc.text(new Date(r.fecha).toLocaleString("es-MX", { day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Mexico_City" }), M0, 80);
      let y = 122; doc.setTextColor(84, 96, 128); doc.setFontSize(9); doc.text("PARA", M0, y); doc.text("ATENDIÓ", W / 2 + 10, y);
      doc.setTextColor(23, 32, 66); doc.setFont("helvetica", "bold"); doc.setFontSize(11.5); doc.text(doc.splitTextToSize(t(r.para), W / 2 - M0 - 6)[0], M0, y + 15); doc.text(doc.splitTextToSize(t(r.atendio || "—"), W / 2 - M0 - 10)[0], W / 2 + 10, y + 15);
      y += 42; doc.setDrawColor(216, 222, 236); doc.line(M0, y, W - M0, y); y += 18;
      doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(84, 96, 128); doc.text("CONCEPTO", M0, y); doc.text("IMPORTE", W - M0, y, { align: "right" }); y += 14;
      doc.setFont("helvetica", "normal"); doc.setFontSize(11); doc.setTextColor(23, 32, 66);
      (r.conceptos || []).forEach((c) => { const L = doc.splitTextToSize((c.cant > 1 ? c.cant + " × " : "") + t(c.concepto), W - 2 * M0 - 90); doc.text(L, M0, y); doc.text(pesos(c.cant * c.precio), W - M0, y, { align: "right" });
        doc.setFontSize(8.5); doc.setTextColor(120, 130, 156); doc.text(IVA[c.iva] || "", M0, y + 11 * L.length + 1); doc.setFontSize(11); doc.setTextColor(23, 32, 66); y += 11 * L.length + 16; });
      doc.line(M0, y - 4, W - M0, y - 4); y += 14;
      doc.setFont("helvetica", "bold"); doc.setFontSize(15); doc.text("Total", M0, y); doc.text(pesos(r.total), W - M0, y, { align: "right" }); y += 18;
      doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(84, 96, 128);
      if (r.iva > 0) { doc.text("IVA incluido", M0, y); doc.text(pesos(r.iva), W - M0, y, { align: "right" }); y += 14; }
      doc.text("Pagó con " + (METODO[r.metodo] || r.metodo).toLowerCase(), M0, y); y += 14;
      if (r.metodo === "efectivo") { doc.text("Recibido " + pesos(r.recibido) + "  ·  cambio " + pesos(r.cambio), M0, y); y += 14; } else if (r.referencia) { doc.text("Folio " + t(r.referencia), M0, y); y += 14; }
      if (r.estado === "cancelado") { y += 8; doc.setFillColor(255, 236, 234); doc.roundedRect(M0, y, W - 2 * M0, 40, 8, 8, "F"); doc.setTextColor(190, 52, 42); doc.setFont("helvetica", "bold"); doc.text("CANCELADO", M0 + 12, y + 16); doc.setFont("helvetica", "normal"); doc.text(doc.splitTextToSize(t(r.motivo_cancela), W - 2 * M0 - 24)[0], M0 + 12, y + 30); y += 52;
        doc.saveGraphicsState(); doc.setGState(new doc.GState({ opacity: 0.08 })); doc.setFontSize(64); doc.setTextColor(190, 52, 42); doc.text("CANCELADO", W / 2, 400, { align: "center", angle: 28 }); doc.restoreGraphicsState(); }
      doc.setFontSize(8.5); doc.setTextColor(120, 130, 156);
      doc.text(doc.splitTextToSize("Este recibo no es una factura. Si necesitas factura, pídela al consultorio.", W - 2 * M0), M0, 560);
      doc.text("Hecho con Nuvoor Health & Fitness", M0, 584);
      return doc;
    }

    /* ---------- Clases ---------- */
    function vClases() {
      const s = K.semana || lunes(hoy());
      let h = '<div class="cab"><div class="crece"><h1 class="titulo">Clases</h1><p class="sub" style="margin:4px 0 0">Semana del ' + esc(fechaC(s)) + " al " + esc(fechaC(suma(s, 6))) + '</p></div><button class="btn" data-a="k-semana" data-d="' + suma(s, -7) + '" aria-label="Semana anterior">‹</button><button class="btn" data-a="k-semana" data-d="' + suma(s, 7) + '" aria-label="Semana siguiente">›</button>' + (esDueno() ? '<button class="btn pri" data-a="k-clase">+ Clase</button>' : "") + "</div>";
      if (K.error) return h + '<section class="tarjeta"><p class="mal">' + esc(K.error) + "</p></section>";
      const act = K.clases.filter((c) => c.activo);
      if (!act.length) return h + '<section class="tarjeta"><p class="vacio">' + (esDueno() ? (coaches().length ? "Agrega tu primera clase: nombre, día, hora, coach y cupo." : "Primero marca en Ajustes › Equipo quién da clases.") : "Todavía no hay clases.") + "</p></section>";
      h += '<div class="k-semana">';
      for (let i = 0; i < 7; i++) { const d = suma(s, i), L = act.filter((c) => c.dia === dow(d)).sort((a, b) => (a.hora < b.hora ? -1 : 1));
        h += '<section class="k-dia' + (d === hoy() ? " hoy" : "") + (d < hoy() ? " paso" : "") + '"><h3>' + esc(DIAS[dow(d)]) + " <small>" + esc(fechaC(d)) + "</small></h3>" + (L.length ? L.map((c) => { const R = K.reservas.filter((r) => r.clase_id === c.id && r.fecha === d && r.estado !== "cancelada"), lleno = R.length >= c.cupo;
          return '<button class="k-clase" data-a="k-sesion" data-id="' + esc(c.id) + '" data-d="' + d + '" style="--c:' + esc(persona(c.coach_id).color) + '"><span class="hora">' + esc(hhmm(c.hora)) + "<small>" + c.minutos + ' min</small></span><span class="crece"><b>' + esc(c.nombre) + "</b><small>" + esc(persona(c.coach_id).nombre + (c.sala ? " · " + c.sala : "")) + '</small><span class="k-cupo"><i style="width:' + Math.min(100, Math.round((R.length / c.cupo) * 100)) + '%"></i></span><small class="' + (lleno ? "mal" : "") + '">' + (lleno ? "Llena · " : "") + R.length + " de " + c.cupo + " lugares</small></span></button>"; }).join("") : '<p class="vacio" style="padding:8px 0">Sin clases</p>') + "</section>"; }
      h += "</div>";
      const M = K.membresias.filter((m) => m.estado === "activa" && m.vence >= hoy());
      h += '<section class="tarjeta"><div class="fila"><h2 class="crece">Membresías activas</h2><button class="btn" data-a="k-vende">+ Vender membresía</button></div>' + (M.length ? '<div class="filas">' + M.map((m) => '<div class="renglon"><span class="crece"><b>' + esc(paciente(m.paciente_id).nombre) + '</b><small class="mini" style="display:block">' + esc(m.nombre + " · vence " + fechaC(m.vence)) + "</small></span><span>" + (m.clases_total == null ? "Ilimitadas" : usadas(m) + " de " + m.clases_total + " clases") + "</span></div>").join("") + "</div>" : '<p class="vacio">Nadie tiene membresía activa.</p>') + "</section>";
      return h;
    }
    function hojaSesion(cid, d) {
      const c = K.clases.find((x) => x.id === cid), R = K.reservas.filter((r) => r.clase_id === cid && r.fecha === d), vivas = R.filter((r) => r.estado !== "cancelada"), lleno = vivas.length >= c.cupo, hoyEs = d <= hoy();
      abreHoja('<h2>' + esc(c.nombre) + '</h2><p class="sub" style="margin:0">' + esc(DIAS[dow(d)] + " " + fechaC(d) + " · " + hhmm(c.hora) + " · " + persona(c.coach_id).nombre) + " · " + vivas.length + " de " + c.cupo + " lugares</p>" +
        (vivas.length ? '<div class="filas">' + vivas.map((r) => { const e = RES[r.estado]; return '<div class="renglon k-res"><span class="crece"><b>' + esc(paciente(r.paciente_id).nombre) + '</b><small class="mini" style="display:block">' + (r.membresia_id ? "Con membresía" : "Sin membresía") + (r.origen === "crm" ? " · reservó por Nuvoor CRM" : "") + '</small></span><span class="et ' + e[1] + '">' + e[0] + '</span><span class="k-acc">' +
          (hoyEs && r.estado === "reservada" ? '<button type="button" class="btn chico" data-a="k-asis" data-id="' + esc(r.id) + '" data-v="asistio">Asistió</button><button type="button" class="btn chico" data-a="k-asis" data-id="' + esc(r.id) + '" data-v="falto">No vino</button>' : "") +
          (r.estado === "reservada" && d >= hoy() ? '<button type="button" class="btn chico" data-a="k-asis" data-id="' + esc(r.id) + '" data-v="cancelada" aria-label="Cancelar reserva">Quitar</button>' : "") + "</span></div>"; }).join("") + "</div>" : '<p class="vacio">Nadie ha reservado.</p>') +
        (d >= hoy() && !lleno ? '<label>Reservar a<select name="pac"><option value="">Elige a la persona</option>' + S.pacientes.filter((p) => !p.archivado_en && !vivas.some((r) => r.paciente_id === p.id)).map((p) => '<option value="' + esc(p.id) + '">' + esc(p.nombre) + (vigentes(p.id, d).length ? " · con membresía" : "") + "</option>").join("") + "</select></label>" : lleno ? '<p class="mal">La clase está llena.</p>' : "") +
        (d >= hoy() && !lleno ? pie("Reservar") : '<div class="hoja-pie"><button type="button" class="btn" data-a="cierra">Cerrar</button></div>'),
      async () => {
        const pid = val("pac"); if (!pid) return toast("Elige a la persona.");
        const m = vigentes(pid, d)[0];
        await API.reserva({ clase_id: cid, fecha: d, paciente_id: pid, membresia_id: m ? m.id : null });
        await cargaClases(); pinta(); hojaSesion(cid, d); toast(paciente(pid).nombre.split(" ")[0] + " reservó" + (m ? " con su membresía." : ". Cóbrale la clase en Cobros."));
      });
    }
    function hojaClase(id) {
      const c = id ? K.clases.find((x) => x.id === id) : { nombre: "", coach_id: (coaches()[0] || {}).id, dia: 1, hora: "19:00", minutos: 50, cupo: 12, sala: "", activo: true };
      if (!coaches().length) return toast("Primero marca en Ajustes › Equipo quién da clases.");
      abreHoja('<h2>' + (id ? "Editar clase" : "Nueva clase") + '</h2><label>Nombre<input name="nombre" required maxlength="80" value="' + esc(c.nombre) + '" placeholder="Pilates reformer, funcional, yoga…"></label>' +
        '<div class="rejilla"><label>Coach<select name="coach">' + coaches().map((p) => '<option value="' + esc(p.id) + '"' + (p.id === c.coach_id ? " selected" : "") + ">" + esc(p.nombre) + "</option>").join("") + '</select></label><label>Día<select name="dia">' + [1, 2, 3, 4, 5, 6, 0].map((d) => '<option value="' + d + '"' + (d === c.dia ? " selected" : "") + ">" + DIAS[d] + "</option>").join("") + "</select></label></div>" +
        '<div class="rejilla"><label>Hora<input name="hora" type="time" required value="' + esc(hhmm(c.hora)) + '"></label><label>Minutos<input name="minutos" type="number" min="15" max="240" required value="' + c.minutos + '"></label><label>Cupo<input name="cupo" type="number" min="1" max="200" required value="' + c.cupo + '"></label></div>' +
        '<label>Sala (opcional)<input name="sala" maxlength="40" value="' + esc(c.sala) + '"></label>' + (id ? '<label class="casilla"><input type="checkbox" name="activo"' + (c.activo ? " checked" : "") + "> Activa</label>" : "") + pie(id ? "Guardar" : "Agregar clase"),
      async () => {
        const f = $("#hform"), n = val("nombre"); if (n.length < 2) return toast("Escribe el nombre de la clase.");
        await API.guardaClase({ id: id || undefined, nombre: n, coach_id: val("coach"), dia: Number(val("dia")), hora: val("hora"), minutos: Number(val("minutos")), cupo: Number(val("cupo")), sala: val("sala"), activo: id ? f.elements.activo.checked : true });
        cierraHoja(); await cargaClases(); pinta(); toast(id ? "Clase guardada." : "Clase agregada: " + n + ", los " + DIAS[Number(val("dia")) || 0].toLowerCase() + ".");
      });
    }
    function hojaVende() {
      const P = K.planes.filter((p) => p.activo);
      if (!P.length) return toast(esDueno() ? "Primero crea un plan en Ajustes › Membresías." : "El dueño todavía no crea planes de membresía.");
      abreHoja('<h2>Vender membresía</h2><label>¿A quién?<select name="pac" required><option value="">Elige a la persona</option>' + S.pacientes.filter((p) => !p.archivado_en).map((p) => '<option value="' + esc(p.id) + '">' + esc(p.nombre) + "</option>").join("") + "</select></label>" +
        '<div class="filas">' + P.map((p, i) => '<label class="fp k-plan"><input type="radio" name="plan" value="' + esc(p.id) + '"' + (i === 0 ? " checked" : "") + '><span class="fp-t"><b>' + esc(p.nombre) + "</b><small>" + (p.clases ? p.clases + " clases" : "Clases ilimitadas") + " · " + p.dias + ' días</small></span><span class="fp-s">' + pesos0(p.precio) + "</span></label>").join("") + "</div>" +
        '<label>Empieza<input name="inicia" type="date" value="' + hoy() + '" min="' + hoy() + '"></label><p class="mini">El precio, los días y las clases se quedan como están hoy, aunque después cambies el plan.</p>' + pie("Vender y cobrar"),
      async () => {
        const pid = val("pac"); if (!pid) return toast("Elige a la persona.");
        const plan = ($("#hform").querySelector('input[name="plan"]:checked') || {}).value;
        const m = await API.vendeMembresia({ paciente_id: pid, plan_id: plan, inicia: val("inicia") || hoy() });
        cierraHoja(); await cargaClases(); pinta(); hojaCobro({ membresia: m.id });
      });
    }

    /* ---------- Ajustes › Membresías ---------- */
    function ajPlanes() {
      let h = '<div class="fila"><h2 class="crece">Planes de membresía</h2><button class="btn pri" data-a="k-plan">+ Plan</button></div><p class="mini">Tú pones el precio, los días y las clases. Lo que ya vendiste no cambia si editas un plan.</p>';
      h += '<section class="tarjeta"><div class="filas">' + (K.planes.length ? K.planes.map((p) => '<button class="fp" data-a="k-plan" data-id="' + esc(p.id) + '"' + (p.activo ? "" : ' style="opacity:.6"') + '><span class="fp-t"><b>' + esc(p.nombre) + "</b><small>" + (p.clases ? p.clases + " clases" : "Ilimitadas") + " · " + p.dias + " días" + (p.activo ? "" : " · ya no se vende") + '</small></span><span class="fp-s">' + pesos0(p.precio) + "</span></button>").join("") : '<p class="vacio">Sin planes. Agrega uno, por ejemplo «8 clases al mes».</p>') + "</div></section>";
      return h;
    }
    function hojaPlan(id) {
      const p = id ? K.planes.find((x) => x.id === id) : { nombre: "", precio: "", dias: 30, clases: 8, activo: true };
      abreHoja('<h2>' + (id ? "Editar plan" : "Nuevo plan") + '</h2><label>Nombre<input name="nombre" required maxlength="80" value="' + esc(p.nombre) + '" placeholder="8 clases al mes"></label>' +
        '<div class="rejilla"><label>Precio (con IVA)<input name="precio" type="number" min="0" step="0.01" required value="' + (p.precio === "" ? "" : p.precio) + '"></label><label>Días de vigencia<input name="dias" type="number" min="1" max="400" required value="' + p.dias + '"></label><label>Clases (vacío = ilimitadas)<input name="clases" type="number" min="1" max="500" value="' + (p.clases == null ? "" : p.clases) + '"></label></div>' +
        (id ? '<label class="casilla"><input type="checkbox" name="activo"' + (p.activo ? " checked" : "") + "> Se vende</label>" : "") + pie(id ? "Guardar" : "Agregar plan"),
      async () => {
        const f = $("#hform"), n = val("nombre"), pr = Number(val("precio")); if (n.length < 2 || !(pr >= 0) || val("precio") === "") return toast("Escribe nombre y precio.");
        await API.guardaPlan({ id: id || undefined, nombre: n, precio: pr, dias: Number(val("dias")), clases: val("clases") ? Number(val("clases")) : null, activo: id ? f.elements.activo.checked : true });
        cierraHoja(); K.planes = await API.planes(); pinta(); toast("Plan guardado.");
      });
    }

    /* ---------- Ajustes › IA de Nuvoor CRM ---------- */
    function ajCrm() {
      const l = K.liga, on = l && l.encendida && !l.desligada_en, ligada = l && !l.desligada_en, enLinea = S.servicios.filter((s) => s.activo && s.en_linea);
      let h = '<section class="tarjeta k-crm"><div class="fila"><div class="crece"><h2>Que la IA de Nuvoor CRM agende aquí</h2><p class="mini" style="margin:4px 0 0">Cuando alguien escribe por WhatsApp, Messenger o Instagram, la IA le ofrece horarios libres y agenda la cita.</p></div>' +
        (ligada && esDueno() ? '<button class="interruptor" role="switch" aria-checked="' + !!on + '" data-a="k-crm-on" aria-label="Encender la IA"><i></i></button>' : "") + "</div>";
      if (!ligada) {
        h += '<p class="sub" style="margin-top:10px">Está apagada. Para encenderla, liga tu Nuvoor CRM con este consultorio.</p>';
        if (esDueno()) h += (K.negociosCrm && K.negociosCrm.length ? '<label>Tu Nuvoor CRM<select id="k-neg">' + K.negociosCrm.map((n) => '<option value="' + esc(n.id) + '">' + esc(n.nombre) + "</option>").join("") + '</select></label><button class="btn pri" data-a="k-crm-liga" style="justify-self:start;margin-top:10px">Ligar (queda apagada)</button>' : '<p class="mini">No encontramos un Nuvoor CRM del que seas dueño.</p>');
      } else {
        h += '<dl class="datos"><div><dt>Estado</dt><dd>' + (on ? "Encendida" : "Apagada") + "</dd></div><div><dt>Servicios en línea</dt><dd>" + enLinea.length + "</dd></div><div><dt>Ligada desde</dt><dd>" + esc(fechaC(diaDe(l.ligada_en))) + "</dd></div></dl>";
        if (!enLinea.length) h += '<p class="mal">Ningún servicio se agenda en línea. Márcalo en Ajustes › Servicios para que la IA lo ofrezca.</p>';
        if (esDueno()) h += '<button class="btn" data-a="k-crm-desliga" style="justify-self:start;margin-top:10px">Desligar</button>';
      }
      h += '<ul class="k-ve"><li><b>Ve:</b> los servicios que marcaste en línea, con su precio y duración, y las horas libres de cada profesional.</li><li><b>Hace:</b> agenda la cita con el nombre y teléfono de la persona. En la agenda sale «Agendó la IA».</li><li><b>Nunca ve:</b> expedientes, notas, alergias, recetas ni el motivo de nadie.</li><li>Dos citas a la misma hora no se pueden: la base no lo deja y la IA ofrece otra hora.</li></ul></section>';
      return h;
    }

    /* ---------- clics ---------- */
    async function clic(a, b, id) {
      if (a === "k-dia") { K.dia = b.dataset.d; await cargaCobros(); pinta(); return true; }
      if (a === "k-cobra") { if (!S.citasDia) S.citasDia = []; hojaCobro({ cita: b.dataset.cita }); return true; }
      if (a === "k-mas") { const w = $("#k-concs"), i = $$(".k-conc", w).length; w.insertAdjacentHTML("beforeend", filaConcepto(i, { cant: 1, precio: "", iva: "16" })); totalHoja(); return true; }
      if (a === "k-metodo") { $$('[data-a="k-metodo"]').forEach((x) => x.setAttribute("aria-pressed", String(x === b))); $("#hform").elements.metodo.value = b.dataset.v; const ef = b.dataset.v === "efectivo"; $("#k-pago").hidden = !ef; $("#k-ref").hidden = ef; $("#k-ref-nota").hidden = ef; return true; }
      if (a === "k-ver") { hojaRecibo(id); return true; }
      if (a === "k-cancela") { hojaCancela(id); return true; }
      if (a === "k-factura") { await hojaFactura(id); return true; }
      if (a === "k-fac-cancela") { if (!confirm("¿Cancelar esta factura? Se avisa al SAT y ya no se puede usar.")) return true; b.disabled = true;
        try { await pideFactura("cancelar", { documento: id, motivo: val("f_motivo") }); toast("Factura cancelada. Ya puedes cancelar el cobro si hace falta."); await hojaFactura(id); } catch (e) { b.disabled = false; toast(errorBonito(e)); } return true; }

      if (a === "k-pdf") { await pdf(id); return true; }
      if (a === "k-semana") { K.semana = b.dataset.d; await cargaClases(); pinta(); return true; }
      if (a === "k-sesion") { hojaSesion(id, b.dataset.d); return true; }
      if (a === "k-asis") { const r = K.reservas.find((x) => x.id === id); await API.estadoReserva(id, b.dataset.v); await cargaClases(); pinta(); hojaSesion(r.clase_id, r.fecha); toast(paciente(r.paciente_id).nombre.split(" ")[0] + ": " + RES[b.dataset.v][0].toLowerCase() + "."); return true; }
      if (a === "k-clase") { hojaClase(id); return true; }
      if (a === "k-vende") { hojaVende(); return true; }
      if (a === "k-plan") { hojaPlan(id); return true; }
      if (a === "k-crm-liga") { const n = $("#k-neg").value; K.liga = await API.crmLigar(n, false); pinta(); toast("Ligado. La IA sigue apagada hasta que la enciendas."); return true; }
      if (a === "k-crm-on") { const on = !(K.liga && K.liga.encendida); K.liga = await API.crmLigar(K.liga.negocio_id, on); pinta(); toast(on ? "Encendida: la IA ya puede agendar en tu consultorio." : "Apagada: la IA ya no ve tus horarios."); return true; }
      if (a === "k-crm-desliga") { if (!confirm("¿Desligar tu Nuvoor CRM? La IA deja de agendar al momento. Las citas que ya agendó se quedan.")) return true; await API.crmDesliga(); K.liga = await API.crmLiga(); pinta(); toast("Desligado."); return true; }
      return false;
    }
    document.addEventListener("input", (ev) => { const f = $("#hform"); if (f && f.contains(ev.target) && ev.target.closest && (ev.target.closest(".k-conc") || ev.target.name === "recibido")) totalHoja(); });

    return { vCobros, vClases, ajPlanes, ajCrm, carga, clic, conClases, veCaja, estado: K, _hazPdf: hazPdf };
  };
})();
