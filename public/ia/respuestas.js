/* Nexus · contestar lo repetido SIN IA, desde la base del negocio (22 dic 2026).
   Recibe la pregunta del cliente y las piezas del negocio (productos, servicios, paquetes, fechas,
   reglas, respuestas frecuentes y saludo) y regresa una respuesta lista, o «ia» si no la sabe.
   Funciona en el navegador (window.NexusRespuestas) y en Node (module.exports) para las pruebas. */
(function (raiz) {
  "use strict";
  const VACIAS = new Set("a al algo alguna alguno ante con como cual cuales de del el ella en es esa ese eso esta este esto ha hay la las le les lo los mas me mi mis muy no nos o para pero por que se si sin son su sus te tengo tiene tienen tu tus un una uno unos y ya yo hola buenas buenos dias tardes noches favor gracias quiero quisiera queria saber me gustaria podrian puedo pueden".split(" "));
  const PRECIO = /\b(cuanto|cuesta|cuestan|precio|precios|costo|costos|vale|valen|cobran|tarifa)\b/;
  const FECHA = /\b(cuando|fecha|fechas|dia|dias|donde|sede|sedes|lugar|calendario)\b/;
  const COTIZA = /\b(cotiza|cotizar|cotizas|cotizame|cotizacion|cotizaciones|presupuesto)\b/;   // pedir cotización lo arma la IA con cantidades
  const INFO = /^(hola\s*)?(quiero |me das |me pasas |me mandas |mas |me interesa |solicito )?(mas )?(info|informacion|informes|detalles)( por favor| porfa| porfavor)?$/;

  const normaliza = (s) => String(s == null ? "" : s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/(\d)\s*[x×]\s*(\d)/g, "$1x$2").replace(/[^a-z0-9ñ]+/g, " ").trim();
  const palabras = (s) => normaliza(s).split(" ").filter((w) => w && (w.length > 2 || /\d/.test(w)) && !VACIAS.has(w));
  const raizDe = (w) => w.length > 4 ? w.replace(/(es|s)$/, "") : w;
  const dinero = (n) => "$" + Number(n).toLocaleString("es-MX", { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 });   // $214.60, no $214.6

  function coincide(preg, pieza) {
    const claves = new Set(palabras(pieza.titulo + " " + (pieza.claves || "")).map(raizDe));
    let n = 0; for (const w of preg) if (claves.has(raizDe(w))) n++;
    return n;
  }

  function responde(texto, piezas) {
    const lista = (piezas || []).filter((p) => p && p.activo !== false);
    const norm = normaliza(texto);
    if (!norm) return { tipo: "ia", motivo: "vacio" };
    const preg = palabras(texto);

    // 1. «Quiero más info» y nada más: el saludo del filtro de anuncios, con sus botones.
    if (INFO.test(norm) || preg.length === 0) {
      const s = lista.find((p) => p.tipo === "saludo");
      if (s) return { tipo: "sin_ia", filtro: true, pieza: s, texto: s.detalle || s.titulo,
                      botones: String(s.claves || "").split("|").map((b) => b.trim()).filter(Boolean).slice(0, 3) };
      return { tipo: "ia", motivo: "sin_saludo" };
    }
    if (COTIZA.test(norm)) return { tipo: "ia", motivo: "cotizacion" };

    // 2. Respuestas frecuentes: la que más palabras comparte (al menos una).
    let mejor = null, puntos = 0;
    for (const p of lista.filter((x) => x.tipo === "respuesta" || x.tipo === "regla")) {
      const n = coincide(preg, p); if (n > puntos) { mejor = p; puntos = n; }
    }

    // 3. Precio de un producto, servicio o paquete que se nombra.
    let venta = null, pv = 0;
    for (const p of lista.filter((x) => ["producto", "servicio", "paquete"].includes(x.tipo))) {
      const n = coincide(preg, p); if (n > pv) { venta = p; pv = n; }
    }
    if (venta && (PRECIO.test(norm) || pv >= puntos)) {
      const precio = venta.precio != null && venta.precio !== "" ? dinero(venta.precio) + " + IVA" : "";
      const t = precio ? `${venta.titulo} cuesta ${precio}.${venta.detalle ? " " + venta.detalle : ""}`
                       : `${venta.titulo}: ${venta.detalle || "te paso el precio en un momento."}`;
      return { tipo: "sin_ia", pieza: venta, texto: t.trim() };
    }
    if (mejor) return { tipo: "sin_ia", pieza: mejor, texto: mejor.detalle || mejor.titulo };

    // 4. Fechas y sedes.
    if (FECHA.test(norm)) {
      const f = lista.filter((x) => x.tipo === "fecha");
      if (f.length) return { tipo: "sin_ia", pieza: f[0], texto: f.map((x) => x.titulo + (x.detalle ? ": " + x.detalle : "")).join(". ") + "." };
    }
    return { tipo: "ia", motivo: "no_esta_en_la_base" };
  }

  const api = { responde, normaliza, palabras };
  if (typeof module === "object" && module.exports) module.exports = api; else raiz.NexusRespuestas = api;
})(typeof window !== "undefined" ? window : globalThis);
