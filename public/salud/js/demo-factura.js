/* Nuvoor Health & Fitness · facturación de demostración para ?demo=1 (pruebas y capturas).
   Contesta como la función facturacion-ventas y configurar-emisor-cfdi, sin salir a internet: no habla con
   Facturapi ni con el SAT. El PDF y el XML dicen DEMOSTRACIÓN y no tienen validez fiscal. */
(function () {
  "use strict";
  if (new URLSearchParams(location.search).get("demo") !== "1" || window.__hfDemoFactura) return;
  window.__hfDemoFactura = true;
  { const s = document.createElement("script"); s.src = "../demo-cfdi.js"; document.head.appendChild(s); }
  if (!window.CONFIG || !window.CONFIG.SUPABASE_URL) window.CONFIG = { SUPABASE_URL: "https://demo.supabase.co", SUPABASE_ANON_KEY: "demo" };
  const RAIZ = String(window.CONFIG.SUPABASE_URL).replace(/\/+$/, "");
  const EMISOR = { rfc: "CRS210315K82", razon: "CENTRO RAIZ SALUD Y MOVIMIENTO", regimen: "612", cp: "58000", serie: "S", folio: 1 };
  const CFG = { giro: "salud", negocios: { salud: { nombre: "Centro Raíz · Salud y Movimiento" } }, usuario: { email: "demo@ejemplo.test" }, hitos: {}, emisor: { ...EMISOR, activado: new Date().toISOString(), aceptado_en: new Date().toISOString() }, timbrados: 0 };
  const J = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { "content-type": "application/json" } });
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()));
  const cent = (n) => Math.round((Number(n) + Number.EPSILON) * 100);
  const FORMA = { efectivo: "01", transferencia: "03", tarjeta: "04" };
  const fiscal = () => window.HFDemo && window.HFDemo._fiscal;

  function receptor(r) {
    const rfc = String((r && r.rfc) || "").trim().toUpperCase();
    if (!/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/.test(rfc) || String(r.razon || "").trim().length < 3 || !/^\d{5}$/.test(String(r.cp || "")) || !/^\d{3}$/.test(String(r.regimen || "")) || !/^[A-Z]\d{2}$/.test(String(r.uso || "")))
      throw Error("Revisa RFC, razón social, código postal, régimen y uso del CFDI");
    if (["XAXX010101000", "XEXX010101000"].includes(rfc)) throw Error("Por ahora se factura a clientes con RFC propio. La factura al público en general y a extranjeros llegará después");
    return { rfc, razon: String(r.razon).trim().toUpperCase(), cp: r.cp, regimen: r.regimen, uso: r.uso };
  }
  function estado(doc) { const f = fiscal().facturas[doc]; return { emisor: { razon: CFG.emisor.razon, rfc: CFG.emisor.rfc }, ambiente: "test", factura: f || null }; }
  async function ventas(b) {
    const F = fiscal(); if (!F || !F.puede()) return J({ error: "Sin permiso en este negocio" }, 403);
    const doc = String(b.documento || ""), d = F.doc(doc);
    if (b.accion === "estado") return J(estado(doc));
    if (!d) return J({ error: "Elige una venta" }, 400);
    if (b.accion === "emitir" || b.accion === "reintentar") {
      const ya = F.facturas[doc]; if (ya && ya.estado !== "cancelada") return J(estado(doc));
      try {
        if (d.estado !== "pagado") throw Error("Ese cobro está cancelado o no existe");
        if (d.faltan_claves > 0) throw Error("Falta la clave SAT de un concepto. Escríbela al facturar y vuelve a intentar");
        const r = receptor(b.receptor || {}), forma = FORMA[d.metodo];
        if (b.receptor.metodo !== "PUE" || String(b.receptor.forma) !== forma) throw Error("La forma de pago debe ser la misma con la que se cobró la venta. Por ahora se factura en una sola exhibición (PUE) con efectivo, transferencia o tarjeta");
        if (cent(d.cfdi.total) !== cent(d.total)) throw Error("Los conceptos no coinciden con el total cobrado; corrige el desglose");
        F.facturas[doc] = { id: uuid(), estado: "timbrada", ambiente: "test", uuid_sat: uuid(), serie: CFG.emisor.serie, folio: CFG.emisor.folio++, creado: new Date().toISOString(), receptor: r, forma, cobro: d.folio, conceptos: d.cfdi.conceptos, total: d.total, demo: true };
        CFG.timbrados++;
        return J(estado(doc));
      } catch (e) { return J({ error: e.message }, 422); }
    }
    if (b.accion === "archivo") {
      const f = F.facturas[doc]; if (!f || !["timbrada", "cancelacion_pendiente", "cancelada"].includes(f.estado)) return J({ error: "El original todavía no está disponible" }, 409);
      return J({ url: RAIZ + "/storage/v1/object/sign/facturas-ventas/demo/" + encodeURIComponent(doc) + "." + (b.formato === "xml" ? "xml" : "pdf") + "?token=demo" });
    }
    if (b.accion === "cancelar") {
      const f = F.facturas[doc]; if (!f || f.estado !== "timbrada") return J({ error: "Todavía no hay una factura para cancelar" }, 409);
      if (!["02", "03"].includes(String(b.motivo))) return J({ error: "Elige el motivo de cancelación" }, 400);
      Object.assign(f, { estado: "cancelada", motivo: String(b.motivo), cancelada_en: new Date().toISOString() });
      return J(estado(doc));
    }
    return J({ error: "Acción no reconocida en la demo." }, 400);
  }
  const dinero = (n) => "$" + Number(n || 0).toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const sin = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  function carga() {
    if (window.jspdf) return Promise.resolve();
    return new Promise((ok, mal) => { const s = document.createElement("script"); s.src = "lib/jspdf.umd.min.js"; s.onload = ok; s.onerror = () => mal(Error("No se pudo cargar el PDF")); document.head.appendChild(s); });
  }
  async function pdf(f) {
    await carga(); const doc = new window.jspdf.jsPDF({ unit: "pt", format: "letter" }), W = 612, M = 44; let y = 60;
    doc.setTextColor(185, 28, 28); doc.setFontSize(9); doc.text("DOCUMENTO DE DEMOSTRACION · SIN VALIDEZ FISCAL · NO ENVIAR AL CLIENTE", W / 2, 34, { align: "center" });
    doc.setTextColor(15, 23, 42); doc.setFontSize(15); doc.text("Factura de prueba " + f.serie + "-" + f.folio, M, y); y += 18;
    doc.setFontSize(9); doc.setTextColor(71, 85, 105); doc.text("Folio fiscal (demostracion): " + f.uuid_sat, M, y); y += 13; doc.text("Fecha: " + new Date(f.creado).toLocaleString("es-MX", { timeZone: "America/Mexico_City" }) + "  ·  Cobro " + f.cobro, M, y); y += 22;
    doc.setTextColor(15, 23, 42); doc.setFontSize(10); doc.text("Emisor", M, y); doc.text("Receptor", W / 2, y); y += 14; doc.setFontSize(9);
    [[CFG.emisor.razon, f.receptor.razon], ["RFC " + CFG.emisor.rfc, "RFC " + f.receptor.rfc], ["Regimen " + CFG.emisor.regimen + " · CP " + CFG.emisor.cp, "Regimen " + f.receptor.regimen + " · CP " + f.receptor.cp], ["", "Uso del CFDI " + f.receptor.uso]].forEach(([a, b]) => { doc.text(sin(a), M, y); doc.text(sin(b), W / 2, y); y += 12; });
    y += 14; doc.setFillColor(238, 242, 255); doc.rect(M, y - 11, W - 2 * M, 16, "F"); doc.setFontSize(8.5);
    const col = [M + 4, M + 40, M + 100, M + 140, W - M - 150, W - M - 4];
    ["Cant.", "Clave SAT", "Unidad", "Descripcion", "Impuesto", "Importe"].forEach((t, i) => doc.text(t, col[i], y, i === 5 ? { align: "right" } : {})); y += 18;
    f.conceptos.forEach((c) => { doc.text(String(c.cantidad), col[0], y); doc.text(c.clave, col[1], y); doc.text(c.unidad, col[2], y); doc.text(sin(c.descripcion).slice(0, 44), col[3], y); doc.text(c.iva === "exento" ? "IVA exento" : c.iva === "0" ? "IVA tasa 0" : "IVA 16% incluido", col[4], y); doc.text(dinero(c.importe), col[5], y, { align: "right" }); y += 15; });
    const iva = f.conceptos.reduce((s, c) => s + (c.iva === "16" ? c.importe - c.importe / 1.16 : 0), 0);
    y += 8; doc.setFontSize(9); doc.text("IVA trasladado", W - M - 150, y); doc.text(dinero(iva), col[5], y, { align: "right" }); y += 14;
    doc.setFontSize(11); doc.text("Total", W - M - 150, y); doc.text(dinero(f.total), col[5], y, { align: "right" }); y += 22;
    doc.setFontSize(8.5); doc.setTextColor(71, 85, 105); doc.text("Forma de pago " + f.forma + " · Metodo PUE · Moneda MXN" + (f.estado === "cancelada" ? " · CANCELADA (motivo " + f.motivo + ")" : ""), M, y);
    doc.text("Hecha en Nuvoor Health & Fitness, modo demostracion. Sin datos del expediente.", M, 760);
    return doc.output("blob");
  }
  function xml(f) {
    const e = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    return new Blob(['<?xml version="1.0" encoding="UTF-8"?>\n<!-- DEMOSTRACION: sin validez fiscal -->\n<cfdi:Comprobante Version="4.0" Serie="' + f.serie + '" Folio="' + f.folio + '" Total="' + Number(f.total).toFixed(2) + '" FormaPago="' + f.forma + '" MetodoPago="PUE" Moneda="MXN">\n <cfdi:Emisor Rfc="' + CFG.emisor.rfc + '" Nombre="' + e(CFG.emisor.razon) + '"/>\n <cfdi:Receptor Rfc="' + f.receptor.rfc + '" Nombre="' + e(f.receptor.razon) + '" UsoCFDI="' + f.receptor.uso + '"/>\n <cfdi:Conceptos>\n' +
      f.conceptos.map((c) => '  <cfdi:Concepto ClaveProdServ="' + c.clave + '" ClaveUnidad="' + c.unidad + '" Cantidad="' + c.cantidad + '" Descripcion="' + e(c.descripcion) + '" Importe="' + Number(c.importe).toFixed(2) + '"/>').join("\n") +
      '\n </cfdi:Conceptos>\n <tfd:TimbreFiscalDigital UUID="' + f.uuid_sat + '"/>\n</cfdi:Comprobante>\n'], { type: "application/xml" });
  }
  const original = window.fetch.bind(window);
  window.fetch = async function (entrada, o) {
    const u = new URL(String(entrada && entrada.url ? entrada.url : entrada), location.href);
    if (u.pathname === "/functions/v1/facturacion-ventas") return ventas(JSON.parse((o && o.body) || "{}"));
    if (u.pathname === "/functions/v1/configurar-emisor-cfdi") {
      if (!window.__demoCfdi) return J({ error: "No disponible en la demo." }, 503);
      const cuerpo = o && o.body instanceof FormData ? Object.fromEntries(o.body.entries()) : JSON.parse((o && o.body) || "{}");
      const r = await window.__demoCfdi.emisor(CFG, cuerpo, { guarda() {}, hito() {} });
      return r.status ? J({ error: r.error }, r.status) : J(r.datos);
    }
    if (u.pathname.startsWith("/storage/v1/object/sign/facturas-ventas/demo/")) {
      const m = u.pathname.match(/\/demo\/([^/]+)\.(pdf|xml)$/), f = m && fiscal() && fiscal().facturas[decodeURIComponent(m[1])];
      if (!f) return new Response("Sin factura", { status: 404 });
      return new Response(m[2] === "xml" ? xml(f) : await pdf(f));
    }
    if (u.pathname.startsWith("/functions/v1/") || u.pathname.startsWith("/storage/v1/")) return J({ error: "No disponible en la demo." }, 503);
    return original(entrada, o);
  };
})();
