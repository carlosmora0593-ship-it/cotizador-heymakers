/* Nuvoor IA · Cargar el catálogo desde un Excel (23 dic 2026, SQL 88).
   Carlos: «el cliente carga o descarga una plantilla, la IA identifica y adapta el excel para entender el
   negocio y tener contexto de lo que habla sin pedir información sensible como costo de producción».

   Usa el mismo lector de «Importar artículos» de Nuvoor (../importar-articulos.js): escoge la hoja,
   encuentra los encabezados y adivina cada columna. Aquí sólo se queda lo que sirve para vender:
   nombre, categoría, precio de venta y detalles. Costos, compras, márgenes, existencias y claves
   fiscales nunca salen del navegador.

   Funciones puras para probarlas en Node: tests/nuvoor-ia-catalogo.mjs. */
(function (raiz) {
  "use strict";

  const DESTINOS = [["nombre", "Nombre"], ["cat", "Categoría"], ["precio", "Precio de venta"], ["detalle", "Detalle para vender"], ["clave", "Clave o SKU"], ["no", "No subir"]];
  /* Lo que nunca se sube aunque la persona lo escoja: lo que cuesta, lo que se compra y lo que se gana. */
  const PRIVADO = /(costo|\bcost\b|compra|proveedor|margen|utilidad|ganancia|mayoreo proveedor)/;
  /* Columnas de texto que ayudan a vender y el lector de Nuvoor deja fuera. */
  const DETALLE = /(descrip|detalle|caracteristic|medida|tamano|material|acabado|incluye|observaci|nota|colores|tallas|entrega|tiempo|marca|presentacion|modelo)/;
  const FUERA = { costo: "Es costo", existencia: "Es inventario", minimo_inv: "Es inventario", barras: "No hace falta para vender",
    claveSat: "Es dato fiscal", claveUnidad: "Es dato fiscal" };

  function NI() { const n = raiz.NuvoorImporta; if (!n) throw new Error("Falta el lector de Excel."); return n; }
  const vacio = (v) => v == null || String(v).trim() === "";
  const texto = (v) => (vacio(v) ? "" : String(v).replace(/\s+/g, " ").trim());

  /* CSV o TSV sin librerías: comillas, comas o punto y coma. */
  function leeCSV(t) {
    t = String(t || "").replace(/^\uFEFF/, "");
    const primera = t.split(/\r?\n/, 1)[0] || "";
    const sep = (primera.match(/;/g) || []).length > (primera.match(/,/g) || []).length ? ";" : primera.includes("\t") && !primera.includes(",") ? "\t" : ",";
    const filas = []; let fila = [], celda = "", q = false;
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { celda += '"'; i++; } else q = false; } else celda += c; continue; }
      if (c === '"') q = true;
      else if (c === sep) { fila.push(celda); celda = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; fila.push(celda); filas.push(fila); fila = []; celda = ""; }
      else celda += c;
    }
    if (celda !== "" || fila.length) { fila.push(celda); filas.push(fila); }
    while (filas.length && filas[filas.length - 1].every(vacio)) filas.pop();
    return [{ nombre: "Hoja 1", filas: filas.map((r) => r.map((v) => (vacio(v) ? null : v))) }];
  }

  /* Qué hace con cada columna. hojas: [{nombre, filas}] como las da el lector de Nuvoor. */
  function plan(hojas, opciones) {
    const n = NI(), an = n.analiza(hojas, opciones || {});
    const columnas = an.columnas.map((c) => {
      const t = n.norm(c.titulo);
      let destino = "no", bloqueada = false, porque = "";
      if (FUERA[c.campo]) { bloqueada = c.campo === "costo"; porque = FUERA[c.campo]; }
      else if (c.campo === "nombre") destino = "nombre";
      else if (c.campo === "cat") destino = "cat";
      else if (c.campo === "precio") destino = "precio";
      else if (c.campo === "sku") destino = "clave";
      else if (["listaColores", "tallas", "colores"].includes(c.campo)) destino = "detalle";
      else if (c.campo === n.AL_NOMBRE) destino = "detalle";
      else if (t && DETALLE.test(t) && !PRIVADO.test(t) && c.perfil.texto >= 0.5) destino = "detalle";
      if (t && PRIVADO.test(t)) { destino = "no"; bloqueada = true; porque = "Es costo o dato interno"; }
      return { i: c.i, letra: c.letra, titulo: c.titulo, muestras: c.muestras, destino, bloqueada, porque, campo: c.campo };
    });
    /* Nombre, precio y categoría salen de una sola columna: la segunda pasa a detalle si sirve para vender. */
    for (const k of ["nombre", "precio", "cat"]) columnas.filter((c) => c.destino === k).slice(1)
      .forEach((c) => { const t = n.norm(c.titulo); c.destino = k !== "precio" && t && DETALLE.test(t) ? "detalle" : "no"; });
    return { hoja: an.hoja, hojas: an.hojas, indice: an.indice, filaEnc: an.filaEnc, columnas };
  }

  /* Del Excel a piezas de la base. base: lo que ya tiene el negocio (para saber qué se actualiza). */
  function arma(hoja, p, base) {
    const n = NI(), filas = hoja.filas, fEnc = p.filaEnc;
    const col = (d) => p.columnas.filter((c) => c.destino === d && !c.bloqueada);
    const cN = col("nombre")[0], cP = col("precio")[0], cC = col("cat")[0], cK = col("clave"), cD = col("detalle");
    const res = { piezas: [], nuevos: 0, actualiza: 0, sinPrecio: 0, repetidos: [], fuera: p.columnas.filter((c) => c.bloqueada || (c.destino === "no" && c.porque)).map((c) => c.titulo || "Columna " + c.letra) };
    if (!cN) { res.error = "Escoge qué columna trae el nombre."; return res; }
    const ya = new Set((base || []).filter((x) => ["producto", "servicio", "paquete"].includes(x.tipo)).map((x) => n.norm(x.titulo)));
    const enc = fEnc >= 0 ? (filas[fEnc] || []).map(n.norm) : [];
    const vistos = new Set();
    let seccion = "";
    for (let f = fEnc + 1; f < filas.length; f++) {
      const r = filas[f] || [];
      const llenas = r.map((v, i) => (vacio(v) ? -1 : i)).filter((i) => i >= 0);
      if (!llenas.length) continue;
      if (enc.length && n.norm(r[cN.i]) === enc[cN.i]) continue;
      if (llenas.length === 1 && typeof r[llenas[0]] !== "number" && isNaN(n.numero(r[llenas[0]])) && texto(r[llenas[0]]).length <= 40) {
        const t = texto(r[llenas[0]]); if (!/^(sub ?total|total|totales|suma)\b/i.test(t)) seccion = t === t.toUpperCase() ? t.charAt(0) + t.slice(1).toLowerCase() : t;
        continue;
      }
      const titulo = texto(r[cN.i]).slice(0, 120);
      if (!titulo || /^(sub ?total|total|totales|gran total|suma)\b/i.test(titulo) || /^borra este renglon/.test(n.norm(titulo))) continue;
      const k = n.norm(titulo);
      if (vistos.has(k)) { res.repetidos.push(titulo); continue; }
      vistos.add(k);
      const cat = cC ? texto(r[cC.i]) : seccion;
      let precio = cP ? n.numero(r[cP.i]) : NaN;
      if (!(precio >= 0)) { precio = null; res.sinPrecio++; } else precio = Math.round(precio * 100) / 100;
      const partes = [];
      if (cat) partes.push("Categoría: " + cat + ".");
      for (const c of cD) {
        const v = texto(r[c.i]); if (!v || v === "0") continue;
        if (c.campo === "tallas" || c.campo === "colores") { if (n.sino(v) === true) partes.push(c.campo === "tallas" ? "Se hace en varias tallas." : "Se hace en varios colores."); continue; }
        partes.push((c.titulo ? c.titulo + ": " : "") + v + (/[.!?]$/.test(v) ? "" : "."));
      }
      const claves = [cat].concat(cK.map((c) => texto(r[c.i]))).filter(Boolean).join(", ").slice(0, 300);
      res.piezas.push({ tipo: "producto", titulo, categoria: cat.slice(0, 60), precio, detalle: partes.join(" ").slice(0, 1000), claves });
      if (ya.has(k)) res.actualiza++; else res.nuevos++;
    }
    return res;
  }

  raiz.NuvoorIACatalogo = { DESTINOS, PRIVADO, leeCSV, plan, arma };
})(typeof window !== "undefined" ? window : globalThis);
