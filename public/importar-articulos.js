/* Nuvoor Imprenta · Importar artículos desde CUALQUIER Excel (20 dic 2026).
   Carlos: «que podamos utilizar algún excel de los clientes, nuvoor lo analiza y adaptará su contenido
   para importar sus artículos».

   Cómo funciona (todo en el navegador, sin IA y sin costo):
   1. Lee todas las hojas del archivo y escoge la que más parece lista de artículos.
   2. Busca el renglón de encabezados en los primeros 25 (los Excel de proveedores traen logo,
      dirección y fecha arriba).
   3. Adivina qué columna es cada dato por el NOMBRE del encabezado (sinónimos) y por el TIPO de dato
      (números con decimales = precio, 13 dígitos = código de barras, sí/no, textos largos y únicos = nombre).
   4. Si la lista trae renglones-título («PLAYERAS», «TAZAS») sin precio, los usa como categoría.
   5. Muestra «esta columna va a…» para que la persona confirme o corrija, con vista previa.
   6. Regla de siempre: se cruza POR NOMBRE; si ya existe se actualiza SÓLO lo que viene en las
      columnas escogidas; si no, se agrega. Nada se borra.
   El mapeo que confirma la persona se recuerda por archivo (mismos encabezados = mismo acomodo).

   Las funciones de análisis son puras (no tocan el DOM) para poder probarlas en Node:
   tests/importar-articulos.mjs. */
(function (raiz) {
  "use strict";

  /* ---------- Campos de Nuvoor ---------- */
  const CAMPOS = [
    { k: "nombre", et: "Nombre del artículo", req: true, tipo: "texto",
      sin: ["articulo", "articulos", "nombre", "nombre del articulo", "nombre del producto", "producto", "productos",
        "descripcion", "descripcion del producto", "concepto", "item", "items", "detalle", "mercancia", "nombre articulo"] },
    { k: "cat", et: "Categoría", tipo: "texto",
      sin: ["categoria", "categorias", "departamento", "depto", "linea", "familia", "grupo", "seccion",
        "clasificacion", "rubro", "tipo de producto", "tipo"] },
    { k: "costo", et: "Costo", tipo: "dinero",
      sin: ["costo", "costos", "costo produccion", "costo de produccion", "costo unitario", "costo u", "precio compra",
        "precio de compra", "p compra", "compra", "precio proveedor", "costo proveedor", "costo neto", "cost"] },
    { k: "precio", et: "Precio al público", tipo: "dinero",
      sin: ["precio", "precios", "precio publico", "precio al publico", "precio venta", "precio de venta", "p venta",
        "pvp", "venta", "precio menudeo", "menudeo", "precio unitario", "precio u", "p u", "pu", "precio lista",
        "precio de lista", "precio sugerido", "precio cliente", "price", "precio final"] },
    { k: "sku", et: "SKU / clave", tipo: "codigo",
      sin: ["sku", "clave", "codigo", "cod", "codigo interno", "clave interna", "clave del producto", "id", "ref",
        "referencia", "no parte", "numero de parte", "num parte", "folio producto", "codigo producto"] },
    { k: "barras", et: "Código de barras", tipo: "codigo",
      sin: ["codigo de barras", "codigo barras", "cod barras", "cod de barras", "barras", "ean", "ean13", "upc", "gtin"] },
    { k: "claveSat", et: "Clave SAT", tipo: "codigo",
      sin: ["clave sat", "clave prod serv", "clave producto servicio", "clave prodserv", "prodserv", "clave sat producto", "sat"] },
    { k: "claveUnidad", et: "Clave de unidad SAT", tipo: "codigo",
      sin: ["clave unidad", "clave de unidad", "unidad sat", "clave unidad sat"] },
    { k: "tallas", et: "Lleva tallas (sí/no)", tipo: "sino",
      sin: ["lleva tallas", "tallas", "con tallas", "lleva tallas si no", "maneja tallas"] },
    { k: "colores", et: "Lleva colores (sí/no)", tipo: "sino",
      sin: ["lleva colores", "con colores", "lleva colores si no", "maneja colores"] },
    { k: "listaColores", et: "Lista de colores", tipo: "texto",
      sin: ["colores", "lista de colores", "colores disponibles", "colores que maneja"] },
    { k: "existencia", et: "Existencia", tipo: "numero",
      sin: ["existencia", "existencias", "stock", "inventario", "disponible", "disponibles", "piezas", "pzas", "unidades",
        "cantidad", "cant", "qty", "en almacen", "almacen"] },
    { k: "minimo_inv", et: "Mínimo de inventario", tipo: "numero",
      sin: ["minimo", "minimos", "stock minimo", "existencia minima", "inventario minimo", "min", "punto de reorden", "reorden"] }
  ];
  /* Destinos que no son un campo. */
  const IGNORA = "", AL_NOMBRE = "+nombre";
  /* Encabezados que se reconocen pero no se importan (se calculan o no aplican). */
  const NO_IMPORTA = ["total", "importe", "importe total", "subtotal", "iva", "ganancia", "margen", "utilidad",
    "margen se calcula solo", "foto", "fotos", "imagen", "imagenes", "observaciones", "notas", "comentarios",
    "proveedor", "marca", "unidad", "u m", "um", "fecha", "no", "num", "numero", "#", "consecutivo", "renglon"];
  const CAMPO = {}; CAMPOS.forEach((c) => { CAMPO[c.k] = c; });

  /* ---------- Utilidades de texto y números ---------- */
  function norm(s) {
    return String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
      .replace(/[^a-z0-9#]+/g, " ").trim();
  }
  function vacio(v) { return v == null || String(v).trim() === ""; }
  function texto(v) { return vacio(v) ? "" : String(v).replace(/\s+/g, " ").trim(); }

  /* «$1,234.50», «1.234,50», «MXN 85», «85 pesos», 85 → número. NaN si no es número. */
  function numero(v) {
    if (typeof v === "number") return isFinite(v) ? v : NaN;
    if (typeof v === "boolean" || vacio(v)) return NaN;
    let s = String(v).trim().toLowerCase().replace(/mxn|m\.n\.|pesos|pzas?|piezas|pz|\$|usd|\s/g, "");
    let neg = false;
    if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
    if (s.startsWith("-")) { neg = true; s = s.slice(1); }
    if (!/^[\d.,]+$/.test(s) || !/\d/.test(s)) return NaN;
    const coma = s.lastIndexOf(","), punto = s.lastIndexOf(".");
    if (coma >= 0 && punto >= 0) {
      if (coma > punto) s = s.replace(/\./g, "").replace(",", "."); else s = s.replace(/,/g, "");
    } else if (coma >= 0) {
      s = /^\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, "") : s.replace(/,/g, ".");
    } else if (punto >= 0 && (s.match(/\./g) || []).length > 1) {
      s = /^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, "") : NaN;
    }
    const n = parseFloat(s);
    return isFinite(n) ? (neg ? -n : n) : NaN;
  }
  const SI = ["si", "s", "x", "1", "true", "verdadero", "yes", "y", "v", "ok"];
  const NO = ["no", "n", "0", "false", "falso"];
  function sino(v) {
    if (v === true) return true; if (v === false) return false;
    const t = norm(v); if (!t) return null;
    if (SI.includes(t) || /^[✓✔☑]$/.test(String(v).trim())) return true;
    if (NO.includes(t)) return false;
    return null;
  }
  function columnaLetra(i) { let s = ""; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }

  /* ---------- Leer el libro (SheetJS) ---------- */
  function hojasDeLibro(wb, XLSX) {
    return (wb.SheetNames || []).map((nombre) => {
      const ws = wb.Sheets[nombre];
      let filas = [];
      try { filas = XLSX.utils.sheet_to_json(ws, { header: 1, blankrows: true, defval: null, raw: true }); } catch (e) { filas = []; }
      /* Se quitan los renglones vacíos del final y las columnas vacías de la derecha. */
      while (filas.length && (filas[filas.length - 1] || []).every(vacio)) filas.pop();
      return { nombre, filas: filas.map((r) => (r || []).slice()) };
    }).filter((h) => !/^(listas?|como llenarla|instrucciones|ayuda)$/i.test(norm(h.nombre)) || h.filas.length > 30);
  }

  /* ---------- Encabezados ---------- */
  /* ¿Qué campo es este encabezado? Gana el sinónimo más largo que aparezca. */
  function campoPorEncabezado(h) {
    const t = norm(h).replace(/\b(del|de|la|el|los|las|al|en)\b/g, " ").replace(/\s+/g, " ").trim();
    const crudo = norm(h);
    if (!t) return null;
    let mejor = null;
    const prueba = (k, s, base) => {
      const sn = s.replace(/\b(del|de|la|el|los|las|al|en)\b/g, " ").replace(/\s+/g, " ").trim();
      let pts = 0;
      if (t === sn || crudo === s) pts = 100;
      else if ((" " + t + " ").includes(" " + sn + " ")) pts = 55 + Math.min(40, sn.length * 2);
      else return;
      pts += base;
      if (!mejor || pts > mejor.pts || (pts === mejor.pts && sn.length > mejor.largo)) mejor = { k, pts: Math.min(100, pts), largo: sn.length };
    };
    CAMPOS.forEach((c) => c.sin.forEach((s) => prueba(c.k, s, 0)));
    NO_IMPORTA.forEach((s) => prueba(IGNORA, s, -1));
    return mejor;
  }
  function pareceEncabezado(fila) {
    const llenas = (fila || []).filter((v) => !vacio(v));
    if (llenas.length < 2) return 0;
    let pts = 0;
    llenas.forEach((v) => {
      if (typeof v === "number") { pts -= 2; return; }
      const c = campoPorEncabezado(v);
      if (c && c.k !== IGNORA) pts += c.pts >= 100 ? 4 : 2.5;
      else if (c) pts += 1;
      else if (String(v).length <= 30 && isNaN(numero(v))) pts += 0.4;
      else pts -= 0.5;
    });
    return pts;
  }
  /* Busca el renglón de encabezados. Devuelve -1 si la lista no trae encabezados. */
  function buscaEncabezado(filas) {
    let mejor = -1, pts = 0;
    const tope = Math.min(filas.length, 25);
    for (let i = 0; i < tope; i++) {
      const p = pareceEncabezado(filas[i]);
      /* Debe haber datos debajo. */
      const debajo = filas.slice(i + 1, i + 6).filter((r) => (r || []).filter((v) => !vacio(v)).length >= 2).length;
      if (!debajo) continue;
      if (p > pts + 0.01) { pts = p; mejor = i; }
    }
    return pts >= 2.5 ? mejor : -1;
  }

  /* ---------- Perfil de cada columna (qué tipo de datos trae) ---------- */
  function perfilColumna(datos) {
    const vals = datos.filter((v) => !vacio(v));
    const n = vals.length || 1;
    let nums = 0, decs = 0, enteros = 0, sinos = 0, largo = 0, barras = 0, sat = 0, codigos = 0;
    const unicos = new Set();
    let suma = 0;
    vals.forEach((v) => {
      const s = String(v).trim();
      unicos.add(norm(s));
      largo += s.length;
      const x = numero(v);
      if (!isNaN(x)) {
        nums++; suma += x;
        if (Math.round(x) !== x || /[.,]\d{1,2}$/.test(s) || /\$/.test(s)) decs++; else enteros++;
        if (/^\d{12,14}$/.test(s.replace(/\.0+$/, "")) || (typeof v === "number" && v >= 1e11 && v < 1e14 && Math.round(v) === v)) barras++;
        if (/^\d{8}$/.test(s)) sat++;
      } else if (sino(v) !== null) sinos++;
      else if (/^[A-Za-z0-9][A-Za-z0-9\-_.\/]{1,18}$/.test(s) && /\d/.test(s) && /[A-Za-z]/.test(s) && !/\s/.test(s)) codigos++;
    });
    return {
      llenas: vals.length, num: nums / n, dec: decs / n, ent: enteros / n, sino: sinos / n, barras: barras / n, sat: sat / n,
      codigo: codigos / n, unico: unicos.size / n, largo: largo / n, promedio: nums ? suma / nums : 0, texto: (vals.length - nums - sinos) / n
    };
  }

  /* ¿El tipo de datos cuadra con el campo? 0 a 1. */
  function cuadra(k, p) {
    if (!p.llenas) return 0.5;
    const tipo = CAMPO[k] ? CAMPO[k].tipo : "";
    if (tipo === "dinero") return p.num >= 0.6 ? 1 : p.num >= 0.3 ? 0.5 : 0.1;
    if (tipo === "numero") return p.num >= 0.6 ? 1 : 0.2;
    if (tipo === "sino") return p.sino >= 0.6 ? 1 : 0.2;
    if (k === "nombre") return p.texto >= 0.6 && p.largo >= 3 ? 1 : 0.2;
    if (k === "barras") return p.barras >= 0.5 ? 1 : p.num >= 0.6 ? 0.6 : 0.3;
    if (k === "claveSat") return p.sat >= 0.6 ? 1 : 0.3;
    if (tipo === "codigo") return p.unico >= 0.7 ? 1 : 0.5;
    if (k === "cat") return p.texto >= 0.6 && p.unico <= 0.6 ? 1 : p.texto >= 0.6 ? 0.7 : 0.2;
    return p.texto >= 0.5 ? 1 : 0.4;
  }

  /* ---------- Renglones-título («PLAYERAS») y renglones que no son artículos ---------- */
  function esTotal(t) { return /^(sub ?total|total|totales|gran total|suma)\b/.test(norm(t)); }

  /* ---------- Análisis de una hoja ---------- */
  function analizaHoja(hoja, opciones) {
    opciones = opciones || {};
    const filas = hoja.filas;
    const fEnc = opciones.filaEnc != null ? opciones.filaEnc : buscaEncabezado(filas);
    const enc = fEnc >= 0 ? (filas[fEnc] || []) : [];
    const cuerpo = filas.slice(fEnc + 1);
    let ancho = 0;
    filas.forEach((r) => { for (let i = (r || []).length - 1; i >= 0; i--) if (!vacio(r[i])) { ancho = Math.max(ancho, i + 1); break; } });
    const columnas = [];
    for (let i = 0; i < ancho; i++) {
      const datos = cuerpo.filter((r) => (r || []).filter((v) => !vacio(v)).length >= 2).map((r) => (r || [])[i]);
      if (vacio(enc[i]) && datos.every(vacio)) continue;
      const titulo = texto(enc[i]);
      columnas.push({ i, letra: columnaLetra(i), titulo, perfil: perfilColumna(datos),
        muestras: datos.filter((v) => !vacio(v)).slice(0, 3).map(texto), porEnc: titulo ? campoPorEncabezado(titulo) : null });
    }
    /* Candidatos (columna, campo, puntos). */
    const cand = [];
    columnas.forEach((c) => {
      if (c.porEnc && c.porEnc.k === IGNORA) return;
      CAMPOS.forEach((f) => {
        let pts = 0;
        if (c.porEnc && c.porEnc.k === f.k) pts = c.porEnc.pts * (0.55 + 0.45 * cuadra(f.k, c.perfil));
        else {
          /* Sin encabezado reconocible: sólo por el tipo de datos, con poca confianza. */
          const p = c.perfil;
          if (f.k === "barras" && p.barras >= 0.7) pts = 45;
          else if (f.k === "claveSat" && p.sat >= 0.8 && !c.titulo) pts = 25;
          else if (f.k === "sku" && p.codigo >= 0.6 && p.unico >= 0.8) pts = 35;
          else if (f.k === "nombre" && p.texto >= 0.8 && p.unico >= 0.7 && p.largo >= 6) pts = 30 + Math.min(14, p.largo / 3);
          else if (f.k === "cat" && p.texto >= 0.8 && p.unico <= 0.35 && p.largo >= 3 && p.llenas >= 4) pts = 28;
        }
        if (pts > 0) cand.push({ c, k: f.k, pts });
      });
    });
    cand.sort((a, b) => b.pts - a.pts);
    const mapa = {}, usado = {};
    cand.forEach((x) => {
      if (mapa[x.c.i] !== undefined || usado[x.k]) return;
      mapa[x.c.i] = x.k; usado[x.k] = x.c.i; x.c.campo = x.k; x.c.confianza = x.pts;
    });
    /* Columnas de números sin encabezado reconocible: si sólo hay una es el precio; si hay dos,
       la que casi siempre es menor es el costo y la mayor el precio. */
    const libres = columnas.filter((c) => c.campo === undefined && !(c.porEnc && c.porEnc.k === IGNORA) &&
      c.perfil.num >= 0.8 && c.perfil.barras < 0.2 && c.perfil.sat < 0.5);
    const falta = (k) => usado[k] === undefined;
    if (falta("precio") && falta("costo") && libres.length >= 2) {
      const [a, b] = libres;
      let aMenor = 0, n = 0;
      cuerpo.forEach((r) => { const x = numero((r || [])[a.i]), y = numero((r || [])[b.i]); if (!isNaN(x) && !isNaN(y)) { n++; if (x <= y) aMenor++; } });
      const menor = n && aMenor / n >= 0.7 ? a : n && aMenor / n <= 0.3 ? b : null;
      if (menor) {
        const mayor = menor === a ? b : a;
        menor.campo = "costo"; menor.confianza = 30; mayor.campo = "precio"; mayor.confianza = 30; usado.costo = menor.i; usado.precio = mayor.i;
      } else { a.campo = "precio"; a.confianza = 25; usado.precio = a.i; }
    } else if (falta("precio") && libres.length >= 1) {
      const co = columnas.find((x) => x.i === usado.costo);
      const c = (co && libres.find((x) => x.perfil.promedio > co.perfil.promedio)) || libres[0];
      c.campo = "precio"; c.confianza = 25; usado.precio = c.i;
    } else if (falta("costo") && !falta("precio") && libres.length >= 1) {
      const pr = columnas.find((c) => c.i === usado.precio);
      const c = libres.find((x) => pr && x.perfil.promedio < pr.perfil.promedio);
      if (c) { c.campo = "costo"; c.confianza = 25; usado.costo = c.i; }
    }
    columnas.forEach((c) => {
      if (c.campo === undefined) { c.campo = IGNORA; c.confianza = c.porEnc && c.porEnc.k === IGNORA ? 90 : 0; }
    });
    /* Nombres repetidos que se vuelven únicos con otra columna de texto (talla, color, medida). */
    const cN = columnas.find((c) => c.campo === "nombre");
    if (cN) {
      const nombres = cuerpo.map((r) => norm((r || [])[cN.i])).filter(Boolean);
      const rep = nombres.length - new Set(nombres).size;
      if (rep >= 2) {
        const otra = columnas.filter((c) => c !== cN && (c.campo === IGNORA || c.campo === "listaColores" || c.campo === "cat") && c.perfil.texto >= 0.6 && !(c.porEnc && c.porEnc.k === IGNORA && c.porEnc.pts >= 100))
          .map((c) => ({ c, u: new Set(cuerpo.filter((r) => !vacio((r || [])[cN.i])).map((r) => norm(r[cN.i]) + "|" + norm(r[c.i]))).size }))
          .sort((a, b) => b.u - a.u)[0];
        if (otra && otra.u === nombres.length && otra.c.campo !== "cat") { otra.c.campo = AL_NOMBRE; otra.c.confianza = 40; }
      }
    }
    /* Puntaje de la hoja: qué tanto parece lista de artículos. */
    const tiene = (k) => columnas.some((c) => c.campo === k);
    const pts = (tiene("nombre") ? 40 : 0) + (tiene("precio") ? 30 : 0) + (tiene("costo") ? 10 : 0) + (fEnc >= 0 ? 10 : 0) +
      Math.min(20, cuerpo.filter((r) => (r || []).filter((v) => !vacio(v)).length >= 2).length);
    return { hoja: hoja.nombre, filaEnc: fEnc, columnas, pts, firma: firmaDe(columnas) };
  }
  function firmaDe(columnas) { return columnas.map((c) => norm(c.titulo) || "·").join("|"); }

  /* Analiza todas las hojas y escoge la mejor. */
  function analiza(hojas, opciones) {
    opciones = opciones || {};
    const res = hojas.map((h) => analizaHoja(h, opciones.hoja === h.nombre ? opciones : {}));
    let mejor = 0;
    if (opciones.hoja != null) mejor = Math.max(0, hojas.findIndex((h) => h.nombre === opciones.hoja));
    else res.forEach((r, i) => { if (r.pts > res[mejor].pts) mejor = i; });
    return Object.assign(res[mejor] || { columnas: [], filaEnc: -1, pts: 0 }, { hojas: hojas.map((h) => h.nombre), indice: mejor });
  }

  /* ---------- Del Excel a artículos de Nuvoor ---------- */
  /* mapa: {indiceColumna: campo}. catalogo: los artículos que ya existen. */
  function construye(hoja, analisis, mapa, catalogo, opciones) {
    opciones = opciones || {};
    const filas = hoja.filas, fEnc = analisis.filaEnc;
    const col = {}; Object.keys(mapa).forEach((i) => { const k = mapa[i]; if (k && k !== AL_NOMBRE) col[k] = +i; });
    const alNombre = Object.keys(mapa).filter((i) => mapa[i] === AL_NOMBRE).map(Number);
    const enc = fEnc >= 0 ? (filas[fEnc] || []).map(norm) : [];
    const nuevos = [], actualiza = [], iguales = [], malos = [], avisos = [], secciones = [];
    const res = { nuevos, actualiza, iguales, malos, avisos, secciones, sinPrecio: 0, campos: Object.keys(col) };
    if (col.nombre == null) { malos.push("Escoge qué columna trae el nombre del artículo."); return res; }
    const porNombre = {}, porCodigo = {};
    (catalogo || []).forEach((a) => {
      porNombre[norm(a.nombre)] = a;
      [a.sku, a.barras].forEach((x) => { if (!vacio(x)) porCodigo[String(x).trim().toUpperCase()] = a; });
    });
    const usaSecciones = col.cat == null && opciones.secciones !== false;
    let seccion = "";
    const vistos = {};
    const numericos = ["costo", "precio", "existencia", "minimo_inv"];
    for (let f = fEnc + 1; f < filas.length; f++) {
      const r = filas[f] || [];
      const llenas = r.map((v, i) => (vacio(v) ? -1 : i)).filter((i) => i >= 0);
      if (!llenas.length) continue;
      const renglon = "Renglón " + (f + 1);
      let nombre = texto(r[col.nombre]);
      /* Encabezado repetido (listas de varias páginas). */
      if (enc.length && norm(r[col.nombre]) === enc[col.nombre]) continue;
      /* Renglón-título: una sola celda con texto y nada más. */
      if (llenas.length === 1 && typeof r[llenas[0]] !== "number" && isNaN(numero(r[llenas[0]])) && texto(r[llenas[0]]).length <= 40) {
        const t = texto(r[llenas[0]]);
        if (!esTotal(t)) { seccion = titulo(t); if (!secciones.includes(seccion)) secciones.push(seccion); }
        continue;
      }
      if (!nombre) continue;
      if (esTotal(nombre) || /^borra este renglon/.test(norm(nombre))) continue;
      alNombre.forEach((i) => { const x = texto(r[i]); if (x) nombre += " — " + x; });
      const clave = norm(nombre);
      if (vistos[clave]) { malos.push(renglon + ": «" + nombre + "» viene dos veces"); continue; }
      vistos[clave] = true;
      /* Datos que trae este renglón (sólo columnas escogidas y no vacías). */
      const d = {};
      let malo = "";
      Object.keys(col).forEach((k) => {
        if (k === "nombre") return;
        const v = r[col[k]];
        if (vacio(v) || (v === 0 && !numericos.includes(k) && k !== "tallas" && k !== "colores")) return;
        if (numericos.includes(k)) {
          const n = numero(v);
          if (isNaN(n)) { if (k === "precio" || k === "costo") avisos.push(renglon + ": «" + nombre + "» trae «" + texto(v) + "» como " + CAMPO[k].et.toLowerCase() + "; se deja sin cambiar"); return; }
          if (n < 0) { malo = renglon + ": «" + nombre + "» trae un número negativo"; return; }
          d[k] = Math.round(n * 100) / 100;
        } else if (k === "tallas" || k === "colores") {
          const b = sino(v); if (b !== null) d[k] = b;
        } else if (k === "sku" || k === "barras") {
          d[k] = String(typeof v === "number" ? Math.round(v) : v).trim().toUpperCase().replace(/\s+/g, "");
        } else if (k === "claveSat" || k === "claveUnidad") {
          d[k] = String(typeof v === "number" ? Math.round(v) : v).trim();
          if (k === "claveSat" && !/^\d{8}$/.test(d[k])) { avisos.push(renglon + ": la clave SAT «" + d[k] + "» no tiene 8 dígitos; se deja sin cambiar"); delete d[k]; }
        } else d[k] = texto(v);
      });
      if (malo) { malos.push(malo); continue; }
      if (d.listaColores && d.colores === undefined) d.colores = true;
      const ya = porNombre[clave];
      /* La sección sólo pone categoría a los NUEVOS: la que ya tenía un artículo la escogió alguien. */
      if (usaSecciones && seccion && !d.cat && !ya) d.cat = seccion;
      /* Un código que ya es de OTRO artículo no se repite. */
      const codigoAjeno = ["sku", "barras"].map((k) => d[k]).filter(Boolean).find((x) => porCodigo[x] && porCodigo[x] !== ya);
      if (codigoAjeno) { malos.push(renglon + ": el código «" + codigoAjeno + "» ya es de «" + porCodigo[codigoAjeno].nombre + "»"); continue; }
      if (ya) {
        const cambios = {};
        Object.keys(d).forEach((k) => {
          const antes = ya[k];
          const igual = numericos.includes(k) ? Number(antes || 0) === d[k] : String(antes == null ? "" : antes) === String(d[k]);
          if (!igual) cambios[k] = d[k];
        });
        if (Object.keys(cambios).length) actualiza.push({ id: ya.id, nombre: ya.nombre, cambios, antes: ya, renglon: f + 1 });
        else iguales.push(ya.nombre);
      } else {
        const nuevo = Object.assign({ nombre, cat: "Otros", costo: 0, precio: 0, tallas: false, colores: false, listaColores: "",
          sku: "", barras: "", claveSat: "", claveUnidad: "", existencia: 0, minimo_inv: 0 }, d);
        if (d.precio === undefined) res.sinPrecio++;
        nuevo._renglon = f + 1;
        nuevos.push(nuevo);
        ["sku", "barras"].forEach((k) => { if (d[k]) porCodigo[d[k]] = nuevo; });
      }
    }
    if (secciones.length && !usaSecciones) secciones.length = 0;
    return res;
  }
  function titulo(t) {
    const s = String(t).trim();
    return s === s.toUpperCase() && /[A-ZÁÉÍÓÚÑ]/.test(s) ? s.charAt(0) + s.slice(1).toLowerCase() : s;
  }

  /* ---------- Mapeos recordados ---------- */
  const LLAVE = "nv_imp_mapeos";
  function recuerda(firma, mapaPorTitulo) {
    try {
      const m = JSON.parse(localStorage.getItem(LLAVE) || "{}");
      m[firma] = { mapa: mapaPorTitulo, t: Date.now() };
      const ks = Object.keys(m).sort((a, b) => m[b].t - m[a].t); ks.slice(20).forEach((k) => delete m[k]);
      localStorage.setItem(LLAVE, JSON.stringify(m));
    } catch (e) { /* sin almacenamiento: no pasa nada */ }
  }
  function recordado(firma) {
    try { const m = JSON.parse(localStorage.getItem(LLAVE) || "{}"); return m[firma] ? m[firma].mapa : null; } catch (e) { return null; }
  }

  /* =========================================================================
     Pantalla: «Así entendí tu archivo» dentro de la ventana Importar artículos
     ========================================================================= */
  const UI = { st: null };
  function h(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }
  function dinero(n) { return "$" + Number(n || 0).toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

  /* Arranca con un archivo. cfg: {XLSX, catalogo: () => [], cont: elemento, modal: elemento, alAplicar(res), toast(m)} */
  async function abre(file, cfg) {
    const XLSX = cfg.XLSX;
    let hojas;
    try {
      const buf = await file.arrayBuffer();
      /* raw: en un CSV «150,00» se queda como texto y lo interpreta numero() (si no, SheetJS lo vuelve 15000). */
      const wb = XLSX.read(buf, { type: "array", cellDates: true, raw: /\.(csv|txt|tsv)$/i.test(file.name || "") });
      hojas = hojasDeLibro(wb, XLSX);
    } catch (e) { cfg.toast && cfg.toast("No se pudo leer el archivo. ¿Es un Excel o CSV?"); return null; }
    if (!hojas.length || hojas.every((x) => x.filas.length < 1)) { cfg.toast && cfg.toast("El archivo viene vacío"); return null; }
    return abreHojas(hojas, file.name, cfg);
  }
  function abreHojas(hojas, nombreArchivo, cfg) {
    UI.st = { hojas, archivo: nombreArchivo, cfg, secciones: true };
    prepara({});
    pinta();
    return UI.st;
  }
  function prepara(opc) {
    const st = UI.st;
    st.an = analiza(st.hojas, opc);
    st.mapa = {};
    const prev = recordado(st.an.firma);
    st.recordado = !!prev;
    st.an.columnas.forEach((c) => {
      st.mapa[c.i] = prev && Object.prototype.hasOwnProperty.call(prev, norm(c.titulo) || c.letra) ? prev[norm(c.titulo) || c.letra] : c.campo;
    });
    calcula();
  }
  function hojaActual() { return UI.st.hojas[UI.st.an.indice]; }
  function calcula() {
    const st = UI.st;
    st.res = construye(hojaActual(), st.an, st.mapa, st.cfg.catalogo ? st.cfg.catalogo() : [], { secciones: st.secciones });
  }

  function opcionesDestino(sel) {
    const ocupados = {}; Object.keys(UI.st.mapa).forEach((i) => { const k = UI.st.mapa[i]; if (k && k !== AL_NOMBRE) ocupados[k] = true; });
    let o = '<option value=""' + (sel === IGNORA ? " selected" : "") + ">No importar</option>";
    CAMPOS.forEach((c) => {
      o += '<option value="' + c.k + '"' + (sel === c.k ? " selected" : "") + ">" + h(c.et) + (c.req ? " *" : "") + (ocupados[c.k] && sel !== c.k ? " (ya usada)" : "") + "</option>";
    });
    o += '<option value="' + AL_NOMBRE + '"' + (sel === AL_NOMBRE ? " selected" : "") + ">Agregar al nombre (talla, color…)</option>";
    return o;
  }

  function pinta() {
    const st = UI.st, cfg = st.cfg, an = st.an, r = st.res;
    if (cfg.modal) cfg.modal.classList.add("impPaso2");
    const total = r.nuevos.length + r.actualiza.length;
    const hojaSel = an.hojas.length > 1
      ? '<label class="impMini">Hoja <select id="impHoja">' + an.hojas.map((n, i) => '<option value="' + i + '"' + (i === an.indice ? " selected" : "") + ">" + h(n) + "</option>").join("") + "</select></label>" : "";
    const filasOpc = []; const tope = Math.min(hojaActual().filas.length, 25);
    filasOpc.push('<option value="-1"' + (an.filaEnc < 0 ? " selected" : "") + ">No trae encabezados</option>");
    for (let i = 0; i < tope; i++) filasOpc.push('<option value="' + i + '"' + (i === an.filaEnc ? " selected" : "") + ">Renglón " + (i + 1) + "</option>");
    const sinNombre = !Object.keys(st.mapa).some((i) => st.mapa[i] === "nombre");

    let html = '<div class="impArch"><div class="impArchNom"><span class="impArchIco" aria-hidden="true"></span><div><b>' + h(st.archivo) + "</b><small>" +
      an.columnas.length + " columnas · " + (hojaActual().filas.length - an.filaEnc - 1) + " renglones" + (st.recordado ? " · acomodo que usaste la vez pasada" : "") + "</small></div></div>" +
      '<button class="btn sm ghost" id="impOtro">Cambiar archivo</button></div>';
    html += '<h3 class="impH">Así entendí tu archivo</h3><p class="impSub">Revisa a dónde va cada columna. Lo marcado en <span class="impChip revisa">Revisa</span> lo adiviné por los datos; cámbialo si no es. Sólo se cambia lo que traen las columnas que escojas; nada se borra.</p>';
    html += '<div class="impAjustes">' + hojaSel + '<label class="impMini">Encabezados en <select id="impFila">' + filasOpc.join("") + "</select></label></div>";
    html += '<div class="impCols" role="list">';
    an.columnas.forEach((c) => {
      const k = st.mapa[c.i];
      const auto = k === c.campo && k !== IGNORA;
      const chip = k === IGNORA ? '<span class="impChip off">No se importa</span>'
        : !auto ? '<span class="impChip tuyo">Lo escogiste tú</span>'
        : c.confianza >= 60 ? '<span class="impChip seguro">Seguro</span>' : '<span class="impChip revisa">Revisa</span>';
      html += '<div class="impCol' + (k === IGNORA ? " apagada" : "") + '" role="listitem">' +
        '<div class="impColOrigen"><span class="impLetra">' + c.letra + "</span><div><b>" + (c.titulo ? h(c.titulo) : "Columna " + c.letra) + "</b>" +
        '<small>' + (c.muestras.length ? c.muestras.map(h).join(" · ") : "vacía") + "</small></div></div>" +
        '<div class="impColFlecha" aria-hidden="true">→</div>' +
        '<div class="impColDestino"><label class="sr" for="impMap' + c.i + '">Columna ' + c.letra + " va a</label>" +
        '<select id="impMap' + c.i + '" data-impcol="' + c.i + '">' + opcionesDestino(k) + "</select>" + chip + "</div></div>";
    });
    html += "</div>";
    if (sinNombre) html += '<div class="impAviso mal">Falta escoger la columna con el <b>nombre del artículo</b>. Es la única obligatoria.</div>';
    if (r.secciones.length) {
      html += '<label class="impSecc"><input type="checkbox" id="impSecciones"' + (st.secciones ? " checked" : "") + "> Tu lista trae títulos de sección (" +
        r.secciones.slice(0, 4).map(h).join(", ") + (r.secciones.length > 4 ? "…" : "") + "). Usarlos como categoría.</label>";
    }
    /* Resumen */
    html += '<div class="impResumen">' +
      '<div class="impT bien"><b>' + r.nuevos.length + "</b><small>entran nuevos</small></div>" +
      '<div class="impT ojo"><b>' + r.actualiza.length + "</b><small>se actualizan</small></div>" +
      '<div class="impT"><b>' + r.iguales.length + "</b><small>sin cambios</small></div>" +
      '<div class="impT' + (r.malos.length ? " mal" : "") + '"><b>' + r.malos.length + "</b><small>con problema</small></div></div>";
    /* Vista previa */
    const muestra = r.nuevos.slice(0, 4).map((a) => ({ tipo: "nuevo", a }))
      .concat(r.actualiza.slice(0, 3).map((x) => ({ tipo: "cambia", a: Object.assign({}, x.antes, x.cambios), x })));
    if (muestra.length) {
      html += '<h3 class="impH sm">Así van a quedar</h3><div class="impPrevia">';
      muestra.forEach((m) => {
        const a = m.a;
        let det = "";
        if (m.tipo === "cambia") {
          det = Object.keys(m.x.cambios).map((k) => {
            const ant = m.x.antes[k], nv = m.x.cambios[k];
            const f = (v) => (k === "precio" || k === "costo" ? dinero(v) : k === "tallas" || k === "colores" ? (v ? "sí" : "no") : (v === "" || v == null ? "—" : v));
            return '<span class="impCambio">' + h((CAMPO[k] || { et: k }).et) + ": <s>" + h(f(ant)) + "</s> " + h(f(nv)) + "</span>";
          }).join("");
        } else {
          det = '<span class="impCambio">' + h(a.cat || "Otros") + "</span>" + (a.sku ? '<span class="impCambio">' + h(a.sku) + "</span>" : "") +
            (a.existencia ? '<span class="impCambio">' + a.existencia + " en existencia</span>" : "");
        }
        html += '<div class="impFila"><div class="impFilaNom"><b><span class="impEt ' + (m.tipo === "nuevo" ? "nuevo" : "cambia") + '">' + (m.tipo === "nuevo" ? "Nuevo" : "Cambia") + "</span>" +
          h(a.nombre) + "</b><div>" + det + "</div></div>" +
          '<div class="impFilaPre"><b>' + dinero(a.precio) + "</b><small>costo " + dinero(a.costo) + "</small></div></div>";
      });
      if (total > muestra.length) html += '<div class="impMas">y ' + (total - muestra.length) + " más</div>";
      html += "</div>";
    }
    if (r.malos.length) html += '<div class="impMal">' + r.malos.slice(0, 50).map((m) => "<div>" + h(m) + "</div>").join("") + (r.malos.length > 50 ? "<div>…y " + (r.malos.length - 50) + " más</div>" : "") + "</div>";
    if (r.avisos.length) html += '<details class="impAvisos"><summary>' + r.avisos.length + " aviso(s)</summary>" + r.avisos.slice(0, 50).map((m) => "<div>" + h(m) + "</div>").join("") + "</details>";
    if (r.sinPrecio) html += '<p class="impNota">' + r.sinPrecio + " artículo(s) nuevo(s) no traen precio: entran en $0 y se lo pones después.</p>";
    html += total
      ? '<div class="impPie"><button class="btn primary" id="impAplica">Importar ' + total + " artículo" + (total === 1 ? "" : "s") + "</button>" +
        '<span class="impNota">Sólo se cambia lo que viene en las columnas escogidas. Nada se borra.</span></div>'
      : '<p class="impNota" style="margin-top:14px">' + (sinNombre ? "" : "No hay nada nuevo que importar en ese archivo.") + "</p>";
    cfg.cont.innerHTML = html;
  }

  function cierra() {
    if (UI.st && UI.st.cfg.modal) UI.st.cfg.modal.classList.remove("impPaso2");
    if (UI.st && UI.st.cfg.cont) UI.st.cfg.cont.innerHTML = "";
    UI.st = null;
  }
  function aplica() {
    const st = UI.st; if (!st) return null;
    const porTitulo = {};
    st.an.columnas.forEach((c) => { porTitulo[norm(c.titulo) || c.letra] = st.mapa[c.i]; });
    recuerda(st.an.firma, porTitulo);
    const r = st.res;
    const cfg = st.cfg;
    cierra();
    if (cfg.alAplicar) cfg.alAplicar(r);
    return r;
  }

  if (typeof document !== "undefined") {
    document.addEventListener("change", (e) => {
      const st = UI.st; if (!st) return;
      const t = e.target;
      if (t.dataset && t.dataset.impcol != null) {
        const i = +t.dataset.impcol, k = t.value;
        /* Un campo sólo puede venir de una columna: la otra queda en «No importar». */
        if (k && k !== AL_NOMBRE) Object.keys(st.mapa).forEach((j) => { if (+j !== i && st.mapa[j] === k) st.mapa[j] = IGNORA; });
        st.mapa[i] = k; calcula(); pinta();
        const s = document.getElementById("impMap" + i); if (s) s.focus();
      } else if (t.id === "impHoja") { prepara({ hoja: st.hojas[+t.value].nombre }); pinta(); }
      else if (t.id === "impFila") { prepara({ hoja: hojaActual().nombre, filaEnc: +t.value }); pinta(); }
      else if (t.id === "impSecciones") { st.secciones = t.checked; calcula(); pinta(); }
    });
    document.addEventListener("click", (e) => {
      if (!UI.st) return;
      if (e.target.closest("#impOtro")) { const cfg = UI.st.cfg; cierra(); const i = document.getElementById("impFile"); if (i) i.click(); if (cfg.alCambiar) cfg.alCambiar(); }
    });
  }

  raiz.NuvoorImporta = { CAMPOS, IGNORA, AL_NOMBRE, norm, numero, sino, campoPorEncabezado, buscaEncabezado, hojasDeLibro, analiza, construye,
    abre, abreHojas, aplica, cierra, activo: () => !!UI.st, estado: () => UI.st };
})(typeof window !== "undefined" ? window : globalThis);
