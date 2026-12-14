/* Nuvoor · Armador de pliegos · MOTOR (sin pantalla).
   Se carga igual en la página, en el Worker (importScripts) y en Node (pruebas).
   Es el motor de máscara de la maqueta aprobada: cada diseño es una máscara de celdas
   de 2.5 mm, se acomoda por silueta con giro y separación real, y la misma rutina
   acomoda «por rectángulos» para comparar. Todo en centímetros.

   Un diseño llega así:  { id, alfa:{w,h,datos:Uint8Array}, px }   (alfa = canal alfa del arte,
   de cualquier resolución; no hace falta el arte a color para acomodar). */
(function (raiz, fabrica) {
  const M = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = M;
  else raiz.PliegoMotor = M;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const CELL = 0.25;      // cm por celda
  const SS = 3;           // supermuestreo por celda
  const MAXCM = 20000;    // largo máximo que se arma aquí (200 m): una orden grande de DTF pasa de 48 m
  const UMBRAL_ALFA = 24; // lo que cuenta como «hay tinta»
  let ROTPEN = 4;         // filas de castigo por girar: sólo gira si de verdad ahorra
  const BAND = 2.2;
  const DPI_OK = 250, DPI_MIN = 150;

  /* ---------- máscara de un diseño ---------- */
  const cacheMasc = new Map();

  function celdas(wcm, hcm) { return { w: Math.max(1, Math.round(wcm / CELL)), h: Math.max(1, Math.round(hcm / CELL)) }; }

  /* Pasa el alfa del arte a una cuadrícula de celdas. Una celda está ocupada si
     alguna de sus 3×3 muestras tiene tinta. `area` es la tinta real en cm². */
  function baseGrid(d, wcm, hcm) {
    const { w, h } = celdas(wcm, hcm);
    const A = d.alfa, occ = new Uint8Array(w * h);
    let suma = 0, opaco = true, n = 0;
    if (!A || !A.datos || !A.w || !A.h) { occ.fill(1); return { w, h, occ, area: wcm * hcm, opaque: true }; }
    const cw = w * SS, ch = h * SS;
    for (let y = 0; y < ch; y++) {
      const sy = Math.min(A.h - 1, Math.floor((y + 0.5) / ch * A.h)), ro = ((y / SS) | 0) * w;
      for (let x = 0; x < cw; x++) {
        const sx = Math.min(A.w - 1, Math.floor((x + 0.5) / cw * A.w));
        const a = A.datos[sy * A.w + sx];
        if (a >= UMBRAL_ALFA) occ[ro + ((x / SS) | 0)] = 1;
        suma += a; n++; if (a < 250) opaco = false;
      }
    }
    return { w, h, occ, area: (suma / 255) / (SS * SS) * CELL * CELL, opaque: opaco };
  }
  function rot90(occ, w, h) {
    const o = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (occ[y * w + x]) o[x * h + (h - 1 - y)] = 1;
    return { occ: o, w: h, h: w };
  }
  function dilate(occ, w, h, k) {
    if (!k) return { occ, w, h };
    const W = w + 2 * k, H = h + 2 * k, o = new Uint8Array(W * H);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (occ[y * w + x])
      for (let dy = -k; dy <= k; dy++) { const ro = (y + k + dy) * W + x + k; for (let dx = -k; dx <= k; dx++) o[ro + dx] = 1; }
    return { occ: o, w: W, h: H };
  }
  function toBits(occ, w, h) {
    const nw = (w + 31) >>> 5, rows = new Uint32Array(h * nw);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (occ[y * w + x]) rows[y * nw + (x >>> 5)] |= (1 << (x & 31));
    return { w, h, nw, rows };
  }
  function hashOcc(o) { let h = 2166136261; for (let i = 0; i < o.length; i++) { h ^= o[i]; h = Math.imul(h, 16777619); } return h >>> 0; }

  /* Las rotaciones únicas de un diseño, con su separación incluida. */
  function getMasks(d, wcm, hcm, sepCm, rect, allowRot) {
    const key = [d.id, wcm.toFixed(2), hcm.toFixed(2), sepCm, rect ? 1 : 0, allowRot ? 1 : 0].join('|');
    let m = cacheMasc.get(key); if (m) return m;
    const k = Math.max(0, Math.ceil(sepCm / (2 * CELL)));
    const b = baseGrid(d, wcm, hcm);
    let occ = b.occ; const w = b.w, h = b.h;
    if (rect) occ = new Uint8Array(w * h).fill(1);
    const outs = [], vistas = new Set(); let cur = { occ, w, h };
    for (let r = 0; r < (allowRot ? 4 : 1); r++) {
      const sig = cur.w + 'x' + cur.h + ':' + hashOcc(cur.occ);
      if (!vistas.has(sig)) {
        vistas.add(sig);
        const dl = dilate(cur.occ, cur.w, cur.h, k);
        outs.push({ r, k, bits: toBits(dl.occ, dl.w, dl.h), bw: cur.w, bh: cur.h });
      }
      cur = rot90(cur.occ, cur.w, cur.h);
    }
    m = { masks: outs, area: b.area, opaque: b.opaque, w: b.w, h: b.h, k };
    if (cacheMasc.size > 400) cacheMasc.clear();
    cacheMasc.set(key, m); return m;
  }
  /* La silueta cruda (sin separación) girada `r` cuartos de vuelta (0..3, como `placed[].r`): para dibujar y para las pruebas. */
  function siluetaCruda(d, wcm, hcm, r, rect) {
    const b = baseGrid(d, wcm, hcm);
    let cur = { occ: rect ? new Uint8Array(b.w * b.h).fill(1) : b.occ, w: b.w, h: b.h };
    for (let i = 0; i < (r % 4); i++) cur = rot90(cur.occ, cur.w, cur.h);
    return cur;
  }

  /* ---------- cuadrícula de ocupación ---------- */
  function newGrid(widthCm, maxLenCm) {
    // maxLenCm: largo fijo (una hoja). Sin él, el rollo llega hasta MAXCM.
    const W = Math.floor(widthCm / CELL), gw = ((W + 31) >>> 5) + 2, HR = Math.floor(Math.min(MAXCM, maxLenCm || MAXCM) / CELL + 1e-9);
    return { W, gw, HR, g: new Uint32Array(HR * gw) };
  }
  function fits(G, M, x, y) {
    const { g, gw } = G, wi = x >>> 5, off = x & 31, nw = M.nw, rows = M.rows;
    for (let r = 0; r < M.h; r++) {
      const gi = (y + r) * gw + wi, mi = r * nw;
      for (let k = 0; k < nw; k++) {
        const m = rows[mi + k]; if (!m) continue;
        if (g[gi + k] & (m << off)) return false;
        if (off && (g[gi + k + 1] & (m >>> (32 - off)))) return false;
      }
    }
    return true;
  }
  function stamp(G, M, x, y, clear) {
    const { g, gw } = G, wi = x >>> 5, off = x & 31, nw = M.nw, rows = M.rows;
    for (let r = 0; r < M.h; r++) {
      const gi = (y + r) * gw + wi, mi = r * nw;
      for (let k = 0; k < nw; k++) {
        const m = rows[mi + k]; if (!m) continue;
        if (clear) { g[gi + k] &= ~(m << off); if (off) g[gi + k + 1] &= ~(m >>> (32 - off)); }
        else { g[gi + k] |= (m << off); if (off) g[gi + k + 1] |= (m >>> (32 - off)); }
      }
    }
  }

  /* ---------- el acomodo ----------
     items: [{key,d,wcm,hcm,rot,pin}]   o: {widthCm,sepCm,rect,band,limiteMs}
     pin: {x,y,r} en celdas (posición de la máscara con separación).
     limiteMs: tope de tiempo; si se agota, lo que falta queda en `unplaced` y `agotado` = true. */
  const ahora = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  function packItems(items, o) {
    const G = newGrid(o.widthCm, o.maxLenCm), placed = [], unplaced = [];
    const t0 = ahora(); let agotado = false;
    let bottom = 0, bottomAll = 0;
    const prep = items.map(it => ({ it, mm: getMasks(it.d, it.wcm, it.hcm, o.sepCm, o.rect, it.rot) }));
    let pinsFallidos = 0;
    for (const p of prep) {
      if (!p.it.pin) continue;
      const M = p.mm.masks.find(m => m.r === p.it.pin.r) || p.mm.masks[0];
      // una pieza fijada a mano que se sale del ancho o pisa a otra ya fijada se ignora (y se cuenta: la pantalla la rechaza)
      if (!p.it.pin.auto && (p.it.pin.x < 0 || p.it.pin.y < 0 || p.it.pin.x + M.bits.w > G.W || p.it.pin.y + M.bits.h > G.HR || !fits(G, M.bits, p.it.pin.x, p.it.pin.y))) { pinsFallidos++; p.it.pin = null; continue; }
      stamp(G, M.bits, p.it.pin.x, p.it.pin.y, false);
      placed.push({ key: p.it.key, d: p.it.d, x: p.it.pin.x, y: p.it.pin.y, r: M.r, M, wcm: p.it.wcm, hcm: p.it.hcm, pinned: true, auto: !!p.it.pin.auto });
      bottomAll = Math.max(bottomAll, p.it.pin.y + M.bits.h);
      if (p.it.pin.auto) bottom = Math.max(bottom, p.it.pin.y + M.bits.h);
    }
    for (const p of prep) {
      if (p.it.pin) continue;
      if (o.limiteMs && ahora() - t0 > o.limiteMs) { agotado = true; unplaced.push(p.it); continue; }
      let best = null;
      for (const M of p.mm.masks) {
        if (M.bits.w > G.W) continue;
        const yStart = o.band == null ? 0 : Math.max(0, bottom - Math.round(o.band * M.bits.h));
        let found = null;
        for (let y = yStart; y <= Math.max(bottom, yStart) + 1 && !found && y + M.bits.h <= G.HR; y++)
          for (let x = 0; x + M.bits.w <= G.W; x++) if (fits(G, M.bits, x, y)) { found = { x, y }; break; }
        if (!found) for (let y = bottom; y + M.bits.h <= G.HR && !found; y++)
          for (let x = 0; x + M.bits.w <= G.W; x++) if (fits(G, M.bits, x, y)) { found = { x, y }; break; }
        if (found) { const sc = (found.y + M.bits.h + (M.r ? ROTPEN : 0)) * 10000 + found.x; if (!best || sc < best.sc) best = { M, x: found.x, y: found.y, sc }; }
      }
      if (!best) { unplaced.push(p.it); continue; }
      stamp(G, best.M.bits, best.x, best.y, false);
      placed.push({ key: p.it.key, d: p.it.d, x: best.x, y: best.y, r: best.M.r, M: best.M, wcm: p.it.wcm, hcm: p.it.hcm, pinned: false });
      bottom = Math.max(bottom, best.y + best.M.bits.h); bottomAll = Math.max(bottomAll, best.y + best.M.bits.h);
    }
    const k = prep.length && prep[0].mm.k || 0;
    return { G, placed, unplaced, agotado, pinsFallidos, bottomRows: bottomAll, usedCm: Math.max(0, (bottomAll - (o.maxLenCm ? 2 : 1) * k) * CELL), k };   // en hoja el área ya trae 2k de holgura
  }
  /* Intenta poner UNA copia más dentro de las primeras `maxRows` filas. */
  function tryAdd(G, mm, maxRows) {
    let best = null;
    for (const M of mm.masks) {
      if (M.bits.w > G.W) continue;
      for (let y = 0; y + M.bits.h <= maxRows && (!best || y <= best.y); y++) {
        let ok = false;
        for (let x = 0; x + M.bits.w <= G.W; x++) if (fits(G, M.bits, x, y)) { const sc = (y + M.bits.h) * 10000 + x; if (!best || sc < best.sc) best = { M, x, y, sc }; ok = true; break; }
        if (ok) break;
      }
    }
    return best;
  }

  /* ---------- material ----------
     Un renglón de cat.servicios (metros: ancho en cm, minimo e incremento en ml) -> lo que usa el motor. */
  function matDeCatalogo(s) {
    const orilla = Number(s.orilla) || 0, roll = Number(s.ancho) || 0;
    return { id: s.id, nombre: s.nombre, roll, orilla, ancho: Math.round((roll - 2 * orilla) * 100) / 100,
      costo: Number(s.costo) || 0, precio: Number(s.precio) || 0,
      min: Math.round((Number(s.minimo) || 0) * 10000) / 100, inc: Math.round((Number(s.incremento) || 0) * 10000) / 100,
      sep: Number(s.separacion) || 0 };
  }
  /* Lo que se compra: respeta el mínimo y el escalón del material (en cm). */
  function buyOf(mat, usedCm) {
    if (usedCm <= 0) return 0;
    const inc = mat.inc > 0 ? mat.inc : 0.01;
    return Math.max(mat.min, Math.round(Math.ceil((usedCm - 1e-6) / inc) * inc * 100) / 100);
  }
  function areaTotal(placed) { let s = 0; for (const p of placed) s += getMasks(p.d, p.wcm, p.hcm, 0, false, false).area; return s; }

  /* ---------- ordenar y calcular ---------- */
  function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function expandir(st) {
    const items = [];
    for (const D of st.designs) for (let i = 0; i < D.copies; i++) {
      const key = D.uid + ':' + i;
      items.push({ key, D, d: D.d, wcm: D.w, hcm: D.h, rot: st.rot !== false && D.rot !== false, pin: (st.pins || {})[key] || null });
    }
    return items;
  }
  function ordenar(items, ord) {
    ord = ord || { t: 'a' };
    const a = items.map(it => ({ it, k: 0 })), area = i => i.wcm * i.hcm;
    if (ord.t === 'h') a.forEach(x => x.k = Math.max(x.it.wcm, x.it.hcm) * 1000 + area(x.it) / 1000);
    else if (ord.t === 'w') a.forEach(x => x.k = Math.min(x.it.wcm, x.it.hcm) * 1000 + area(x.it) / 1000);
    else if (ord.t === 'rand') { const r = mulberry((ord.seed || 0) * 7919 + 13); a.forEach(x => x.k = area(x.it) * (0.55 + 0.9 * r())); }
    else a.forEach(x => x.k = area(x.it) * 1000 + x.it.hcm);
    a.sort((p, q) => q.k - p.k);
    return a.map(x => x.it);
  }
  /* st: { designs:[{uid,d,w,h,copies,rot}], pins, ord, modo:'sil'|'rect', cobraMerma, rot }
     mat: salida de matDeCatalogo.  Nunca devuelve algo más largo que rectángulos. */
  /* Topes: por tiempo (limiteMs, 6 s) y por número de piezas (maxPiezas, 2000). Si por silueta se pasa de
     cualquiera, cae a rectángulos y lo dice en L.fallback.aviso; si hasta rectángulos se pasa de piezas,
     devuelve sinPliego y la página sigue con el armado de siempre. Nunca se queda colgado esperando. */
  const LIMITE_MS = 6000, MAX_PIEZAS = 2000;
  function computeLayout(st, mat, o) {
    o = o || {}; const sep = st.sep == null ? mat.sep : st.sep;
    const maxP = o.maxPiezas == null ? MAX_PIEZAS : o.maxPiezas, limite = o.limiteMs == null ? LIMITE_MS : o.limiteMs;
    const items = expandir(st);
    if (items.length > maxP) return { mat, sep, items: items.length, sinPliego: true, buyCm: 0, usedCm: 0, unplaced: [], placedN: 0,
      fallback: { motivo: 'piezas', aviso: 'Son ' + items.length + ' piezas: arriba de ' + maxP + ' el material se calcula por rectángulos, como siempre.' } };
    const ord = ordenar(items, st.ord);
    // hoja: ancho y largo fijos. Las piezas llevan media separación de cada lado dentro de su máscara, así que el área se amplía
    // 2·k celdas (lo que la separación se redondea) para que las piezas lleguen justo al margen. En pantalla, la esquina de la silueta
    // de una hoja está en  margen + x·CELL  (en un rollo: orilla + (x+k)·CELL); ver posCm().
    const kH = Math.max(0, Math.ceil(sep / (2 * CELL))), ext = 2 * kH * CELL;
    const hojaF = mat.hoja ? { widthCm: mat.ancho + ext, maxLenCm: mat.largoMax + ext } : { widthCm: mat.ancho };
    const bandaF = mat.hoja ? (o.band === undefined ? null : o.band) : (o.band === undefined ? BAND : o.band);
    const sil = packItems(ord, Object.assign({ sepCm: sep, rect: false, band: bandaF, limiteMs: limite }, hojaF));
    const rec = packItems(ordenar(items.map(i => Object.assign({}, i, { pin: null })), st.ord), Object.assign({ sepCm: sep, rect: true, band: mat.hoja ? null : BAND }, hojaF));
    const L = { mat, sep, sil, rec, items: items.length };
    L.silUsed = sil.usedCm; L.silBuy = buyOf(mat, sil.usedCm);
    L.recUsed = rec.usedCm; L.recBuy = buyOf(mat, rec.usedCm);
    // por silueta nunca debe salir peor que rectángulos (si pasa, se queda con rectángulos y se avisa)
    const peor = mat.hoja ? (sil.unplaced.length > rec.unplaced.length || (sil.unplaced.length === rec.unplaced.length && sil.usedCm > rec.usedCm + 1e-9))   // en hoja gana quien coloque más copias
      : (!sil.unplaced.length && rec.unplaced.length === 0 && sil.usedCm > rec.usedCm + 1e-9);
    L.fallback = null;
    if (sil.agotado) L.fallback = { motivo: 'tiempo', aviso: 'El acomodo por silueta tardó más de ' + (limite / 1000) + ' s; se dejó por rectángulos. Puedes probar con menos piezas.' };
    else if (peor) L.fallback = { motivo: 'peor', aviso: 'Por silueta no ahorraba nada en este pedido; se dejó por rectángulos.' };
    L.cayoEnRectangulos = !!L.fallback;
    const show = (st.modo === 'rect' || L.fallback) ? rec : sil;
    L.show = show; L.usedCm = show.usedCm; L.buyCm = mat.hoja ? (show.placed.length ? mat.largoMax : 0) : buyOf(mat, show.usedCm);   // una hoja se compra completa
    L.cobraMerma = st.cobraMerma !== false; L.cobraCm = L.cobraMerma ? L.buyCm : L.usedCm;
    L.areaCm2 = areaTotal(show.placed);
    L.pct = L.buyCm > 0 ? L.areaCm2 / (mat.ancho * L.buyCm) * 100 : 0;
    L.unplaced = show.unplaced; L.agotado = !!sil.agotado;
    L.sinLugar = show.unplaced.length; L.pinsFallidos = sil.pinsFallidos || 0;
    L.anchas = []; (st.designs || []).forEach(D => { if (D.w > 0 && D.h > 0 && Math.min(D.w, D.h) > mat.ancho + 1e-9) L.anchas.push({ uid: D.uid, w: D.w, h: D.h }); });
    L.aviso = L.anchas.length ? 'Hay ' + L.anchas.length + ' diseño(s) más ancho(s) que el rollo (' + mat.ancho + ' cm útiles). Achícalos o usa un material más ancho.'
      : (L.sinLugar ? 'No les encontré lugar a ' + L.sinLugar + ' pieza(s). No se puede guardar así.' : '');
    L.rotadas = show.placed.filter(p => p.r !== 0).length;
    L.ahorroCm = (L.fallback || mat.hoja) ? 0 : Math.max(0, L.recBuy - L.silBuy);
    return L;
  }

  /* Lo que se guarda en el renglón. Con piezas sin lugar NO se guarda nada (devuelve null y la pantalla muestra L.aviso). */
  function paraGuardar(L, huella) {
    if (!L || L.sinPliego || L.sinLugar > 0) return null;
    // usadoCm = largo de las piezas MÁS las dos orillas del rollo: así se compara igual que el armado de siempre
    return { usadoCm: Math.round((L.usedCm + 2 * ((L.mat && L.mat.orilla) || 0)) * 100) / 100, sinLugar: 0, pct: Math.round(L.pct * 10) / 10, areaCm2: Math.round(L.areaCm2 * 10) / 10,
      modo: L.modoMostrado || (L.show === L.rec ? 'rect' : 'sil'), huella, desactualizado: false };
  }

  /* Fijar o arrastrar a mano: sólo se acepta si el pliego no se alarga ni se queda sin lugar. Si no,
     devuelve ok:false y la página deja todo como estaba (así deshacer siempre regresa al mismo pliego). */
  function intentaFijar(st, mat, pinsNuevos, base, o) {
    const L = computeLayout(Object.assign({}, st, { pins: pinsNuevos }), mat, o);
    const ok = !L.agotado && !L.pinsFallidos && !L.unplaced.length && L.usedCm <= base.usedCm + CELL + 1e-9;
    return { ok, L: ok ? L : base, motivo: ok ? '' : (L.pinsFallidos ? 'se encima con otra pieza o se sale del rollo' : L.unplaced.length ? 'no cabe' : 'alarga el pliego') };
  }
  /* Esquina superior izquierda de la silueta de una pieza colocada, en cm desde el borde del material (rollo u hoja). */
  function posCm(mat, p) { const c = mat.hoja ? 0 : p.k; return { x: mat.orilla + (p.x + c) * CELL, y: mat.orilla + (p.y + c) * CELL }; }
  /* ---------- hoja: un rollo de ancho y largo fijos ----------
     h: {ancho, largo, margen, sep}  (cm).  El largo útil es el tope: lo que no cabe queda sin lugar. */
  function matDeHoja(h) {
    const margen = Number(h.margen) || 0, ancho = Math.round((Number(h.ancho) - 2 * margen) * 100) / 100, largo = Math.round((Number(h.largo) - 2 * margen) * 100) / 100;
    return { id: h.id || 'hoja', nombre: h.nombre || 'Hoja', hoja: true, roll: Number(h.ancho) || 0, rollLargo: Number(h.largo) || 0, orilla: margen, ancho, largoMax: largo,
      costo: Number(h.costo) || 0, precio: Number(h.precio) || 0, min: 0, inc: 0.01, sep: Number(h.sep) || 0 };
  }
  /* Cuántas copias de UNA pieza caben en una hoja (con el modo que traiga st). Se pide un número de copias de sobra y se cuentan las colocadas. */
  function capacidadHoja(st, mat, D, o) {
    const area = Math.max(0.01, D.w * D.h), tope = Math.min(2000, Math.ceil((mat.ancho * mat.largoMax) / area) + 4);
    const st2 = Object.assign({}, st, { designs: [Object.assign({}, D, { copies: tope })], pins: {} });
    const L = computeLayout(st2, mat, Object.assign({ limiteMs: 3000, maxPiezas: 2000 }, o));
    return { n: L.sinPliego ? 0 : L.show.placed.length, L, tope };
  }
  /* Cuántas copias más de un diseño caben en lo que ya se paga. */
  function cabenMas(L, D) {
    if (!L.show || !L.buyCm) return 0;
    const G = { W: L.show.G.W, gw: L.show.G.gw, HR: L.show.G.HR, g: L.show.G.g.slice() };
    const rows = L.mat && L.mat.hoja ? G.HR : Math.floor(L.buyCm / CELL) + L.show.k;
    const mm = getMasks(D.d, D.w, D.h, L.sep, false, D.rot !== false);
    let n = 0;
    for (; n < 999; n++) { const b = tryAdd(G, mm, rows); if (!b) break; stamp(G, b.M.bits, b.x, b.y, false); }
    return n;
  }
  function numeros(st, L) {
    const mat = L.mat, m = L.buyCm / 100, copias = st.designs.reduce((s, D) => s + D.copies, 0);
    const costo = m * mat.costo, cobraM = L.cobraCm / 100, precio = cobraM * mat.precio;
    return { m, cobraM, copias, costo, precio, porCopia: copias ? costo / copias : 0, margen: precio - costo,
      recM: (L.recBuy || 0) / 100, ahorroM: L.ahorroCm / 100, ahorroCosto: L.ahorroCm / 100 * mat.costo };
  }
  /* Repartir un importe entre grupos sin perder ni un centavo (el resto va a los que más les sobra). */
  function repartir(total, pesos) {
    const sum = pesos.reduce((a, b) => a + b, 0) || 1, cents = Math.round(total * 100);
    const raw = pesos.map(w => w / sum * cents), base = raw.map(Math.floor); let rest = cents - base.reduce((a, b) => a + b, 0);
    raw.map((r, i) => [r - base[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (rest > 0) { base[i]++; rest--; } });
    return base.map(c => c / 100);
  }
  /* Recorte automático de los bordes transparentes: la medida del diseño es la de la tinta, no la del lienzo.
     Devuelve el alfa recortado y la proporción de ancho y alto que se quedó (para ajustar w y h en cm). */
  function recortaAlfa(A, umbral) {
    umbral = umbral == null ? UMBRAL_ALFA : umbral;
    let x0 = A.w, y0 = A.h, x1 = -1, y1 = -1;
    for (let y = 0; y < A.h; y++) for (let x = 0; x < A.w; x++) if (A.datos[y * A.w + x] >= umbral) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return { alfa: A, fx: 1, fy: 1, vacio: true };
    const w = x1 - x0 + 1, h = y1 - y0 + 1, datos = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) datos.set(A.datos.subarray((y0 + y) * A.w + x0, (y0 + y) * A.w + x0 + w), y * w);
    return { alfa: { w, h, datos }, fx: w / A.w, fy: h / A.h, vacio: false };
  }
  /* ---------- nitidez ---------- */
  function nitidez(d, wcm, hcm) {
    if (!d.px) return { nivel: 'vector', dpi: Infinity, maxW: Infinity, maxH: Infinity };
    const dpi = d.px / (wcm / 2.54), maxW = d.px / DPI_OK * 2.54, maxH = maxW * (hcm / wcm);
    return { nivel: dpi >= DPI_OK ? 'ok' : dpi >= DPI_MIN ? 'justo' : 'bajo', dpi, maxW, maxH };
  }
  /* Lo que viaja del Worker a la página: sin las máscaras ni la cuadrícula (pesan). */
  function liviano(L) {
    if (L.sinPliego) return { sinPliego: true, fallback: L.fallback, items: L.items, mat: L.mat };
    const pl = p => ({ key: p.key, did: p.d.id, x: p.x, y: p.y, r: p.r, wcm: p.wcm, hcm: p.hcm, pinned: !!p.pinned, auto: !!p.auto, k: L.show.k });
    const o = {};
    ['sep', 'items', 'silUsed', 'silBuy', 'recUsed', 'recBuy', 'usedCm', 'buyCm', 'cobraMerma', 'cobraCm', 'areaCm2', 'pct',
      'agotado', 'rotadas', 'ahorroCm', 'cayoEnRectangulos', 'fallback', 'sinLugar', 'anchas', 'aviso', 'recUsed', 'pinsFallidos'].forEach(k => o[k] = L[k]);
    o.mat = L.mat; o.placed = L.show.placed.map(pl); o.unplaced = L.unplaced.map(i => i.key);
    o.modoMostrado = L.show === L.rec ? 'rect' : 'sil'; o.k = L.show.k;
    return o;
  }
  function ponRotPen(v) { ROTPEN = v; }

  return { CELL, SS, MAXCM, BAND, DPI_OK, DPI_MIN, baseGrid, getMasks, siluetaCruda, rot90, packItems, tryAdd, newGrid, stamp, fits,
    matDeCatalogo, matDeHoja, posCm, capacidadHoja, buyOf, computeLayout, cabenMas, numeros, repartir, nitidez, recortaAlfa, liviano, intentaFijar, paraGuardar, expandir, ordenar, mulberry, ponRotPen,
    limpiaCache: () => cacheMasc.clear() };
});
