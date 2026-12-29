/* Nuvoor · Producción con el armado de pliegos (Imprenta).
   En cada orden que lleva un rollo para armar agrega «Material a ocupar»: el plano del pliego, el largo a imprimir y a cortar,
   «Cotizado vs real», el botón «Descargar PNG 300 dpi» y «Pasar a En impresión».
   - El PNG y «En impresión» se habilitan SÓLO cuando Diseño liberó la orden. Si el pliego quedó desactualizado, no hay PNG.
   - El PNG se arma en el aparato, franja por franja (nunca el archivo completo en memoria) y no se sube a ningún lado.
   - Producción nunca ve precios ni costos; el costo del material sólo lo ve quien puede ver costos.
   Apagado el armado por pliegos (o sin rollo en la orden) no aparece nada: Producción queda como siempre. */
(function (root) {
  'use strict';
  const D = root.NuvoorPliegoDis, NP = root.NuvoorPliego; if (!D || !D._x || !NP || !NP._int) return;
  const I = NP._int, M = I.M, esc = I.esc, fmt = I.fmt, num = I.num, x = D._x, C = () => x.ctx();
  const X = () => I.X;
  const trabajos = {};          // folio -> { cancel, texto, pct }
  /* Un solo aviso a la vez dentro del bloque, y siempre cierto con el estado de AHORA:
     - resultados[folio] = { t, firma }: «PNG listo» sólo mientras el pliego y la liberación sigan como cuando se bajó.
     - mensajes[folio] = { t, ts, vale }: avisos de 8 s que se esconden si dejan de ser ciertos (vale(g) = false). */
  const resultados = {};
  const mensajes = {};
  let enlazado = false, token = 0;

  const firmaDe = (g) => x.estadoPliego(g) + '|' + ((g.op.pliego && g.op.pliego.ts) || 0) + '|' + (C().estadoDiseno(g) === 'liberado' ? 'lib' : 'no');
  const aplica = (g) => !!(g && g.op && D.aplica(g));
  const rolPuede = () => { const r = C().rol(); return r === 'produccion' || r === 'admin'; };
  const liberada = (g) => C().estadoDiseno(g) === 'liberado';
  const veDinero = () => !!X().veDinero();

  /* ---------- los números que se muestran ---------- */
  function numeros(g) {
    const est = x.estadoPliego(g), sv = g.op.pliego, row = x.filaDe(g), svc = X().svc(sv && est !== 'none' ? sv.servicioId : row.servicioId) || X().svc(row.servicioId);
    const q = x.cotizadoCm(g), orilla = num(svc && svc.orilla);
    const copiasPedido = X().piezas(row).reduce((t, p) => t + (num(p.ancho) > 0 && num(p.alto) > 0 ? Math.round(num(p.cant)) : 0), 0);
    let usado = 0, buy = 0, copias = copiasPedido, mat = svc ? svc.nombre : 'Material';
    if (sv && est !== 'none') { usado = sv.usadoCm + 2 * orilla; buy = sv.buyCm; copias = sv.copias; mat = sv.mat; }
    else { buy = q; usado = row.pliego && num(row.pliego.usadoCm) > 0 ? num(row.pliego.usadoCm) + 2 * orilla : 0; }
    const costo = svc ? (svc.unidad === 'm2' ? buy * num(svc.ancho) / 10000 : buy / 100) * num(svc.costo) : 0;
    return { est, sv, q, usado, buy, copias, copiasPedido, mat, costo, real: sv && est !== 'none' ? sv.buyCm : null };
  }

  /* ---------- el bloque dentro de la orden ---------- */
  function bloque(g) {
    if (!aplica(g)) return '';
    const n = numeros(g), lib = liberada(g), puede = rolPuede(), ve = veDinero(), folio = esc(g.folio), tr = trabajos[g.folio];
    const rr = resultados[g.folio], ms = mensajes[g.folio];
    const msOk = ms && Date.now() - ms.ts < 8000 && (!ms.vale || ms.vale(g)), resOk = !msOk && !tr && rr && rr.firma === firmaDe(g);
    if (!msOk && ms) delete mensajes[g.folio]; if (rr && rr.firma !== firmaDe(g)) delete resultados[g.folio];
    const dif = n.q && n.real != null ? (n.real - n.q) / 100 : 0;
    const aviso = n.est === 'none' ? '<div class="prChk warn">Diseño no armó pliego: este es el <b>armado sugerido de la cotización</b>.' + (lib ? '' : ' Se confirma cuando Diseño lo guarde.') + '</div>'
      : n.est === 'old' ? '<div class="prChk bad">Cambió un arte, una medida o el material después de armar el pliego. Pide a Diseño que lo vuelva a armar antes de imprimir.</div>'
      : '<div class="prChk ok">Pliego armado por Diseño, ' + esc(n.sv.at) + '.</div>';
    const fila = (a, b, cls) => '<div class="prFila' + (cls ? ' ' + cls : '') + '"><span>' + a + '</span><b>' + b + '</b></div>';
    const pngOk = lib && n.est !== 'old' && !tr;
    const botones = puede
      ? '<div class="prBtns"><button type="button" class="plBtn pri' + (pngOk ? '' : ' dis') + '" data-pr="png"' + (pngOk ? '' : ' aria-disabled="true"') + '>Descargar PNG 300 dpi</button>' +
        '<button type="button" class="plBtn" data-pr="imprimir"' + (lib && (g.op.estatus || 'Pendiente') !== 'En impresión' ? '' : ' disabled') + '>Pasar a «En impresión»</button></div>'
      : '<p class="plSub">Sólo Producción y administración bajan el PNG y mueven el estatus.</p>';
    const prog = tr ? '<div class="prProg" role="status"><b data-prtxt>' + esc(tr.texto || 'Preparando…') + '</b><div class="prBar"><i data-prbar style="width:' + Math.round(tr.pct || 0) + '%"></i></div>' +
      '<span class="plSub">Se arma a 300 dpi, franja por franja, aquí en tu aparato. No se sube a ningún lado.</span><button type="button" class="plBtn" data-pr="cancela">Cancelar</button></div>' : '';
    const html = '<div class="prMat pl" data-prfolio="' + folio + '"><small class="prK">Material a ocupar</small>' + aviso +
      '<div class="prCols"><canvas class="dpMini prMini" width="150" height="190" data-prmini="' + folio + '" aria-label="Pliego a imprimir"></canvas><div class="prPanel">' +
      fila('Material', esc(n.mat)) + fila('Largo a imprimir', n.usado ? fmt(n.usado / 100, 2) + ' m' : '—') + fila('Largo que se corta', n.buy ? fmt(n.buy / 100, 2) + ' m' : '—') +
      fila('Copias en el pliego', String(n.copias) + (n.copias > n.copiasPedido ? ' (+' + (n.copias - n.copiasPedido) + ' de reposición)' : '')) +
      fila('Merma pagada', n.usado && n.buy ? fmt((n.buy - n.usado) / 100, 2) + ' m' : '—') +
      (n.q ? fila('Cotizado vs real', fmt(n.q / 100, 2) + ' m → ' + (n.real != null ? fmt(n.real / 100, 2) : '—') + ' m' + (n.real != null && Math.abs(dif) > 0.004 ? ' <span class="prChip ' + (dif < 0 ? 'ok' : 'warn') + '">' + (dif < 0 ? '−' : '+') + fmt(Math.abs(dif), 2) + ' m</span>' : ''), 'tot') : '') +
      (ve ? fila('Costo del material (sólo dueño)', X().mx(n.costo)) : '') + '</div></div>' +
      botones + prog + (resOk ? '<div class="prChk ok" role="status">' + esc(rr.t) + '</div>' : '') + (msOk && !tr ? '<div class="prChk warn" role="status" data-prmsg="' + folio + '">' + esc(ms.t) + '</div>' : '') +
      '<p class="plSub">' + (lib ? 'Diseño ya liberó la orden: puedes bajar el PNG.' : 'El PNG se habilita cuando Diseño libera la orden.') + '</p></div>';
    /* en celular es un paso desplegable; se abre solo mientras se arma el PNG */
    return NP.acc(g.folio, 'mat', 'Material a ocupar', (n.buy ? fmt(n.buy / 100, 2) + ' m · ' : '') + n.copias + ' copias', html, !!tr);
  }
  function mensaje(g, t, vale) { delete resultados[g.folio]; mensajes[g.folio] = { t, ts: Date.now(), vale }; setTimeout(() => { const e = document.querySelector('[data-prmsg="' + g.folio + '"]'); if (e && Date.now() - mensajes[g.folio].ts >= 8000) e.remove(); }, 8100); C().renderProduccion(); }

  /* ---------- la miniatura ---------- */
  async function despues(host) {
    enlaza(); const mio = ++token;
    for (const cv of (host || document).querySelectorAll('canvas[data-prmini]')) {
      const g = C().guardadas().find((y) => y.folio === cv.dataset.prmini); if (!g || !aplica(g)) continue;
      const sv = g.op.pliego, est = x.estadoPliego(g);
      if (sv && est !== 'none') { x.dibujaRects(cv, sv.ancho, sv.buyCm || sv.usadoCm, sv.rects, sv.formas, 230); continue; }
      try { const h = await x.layoutDe(g); if (mio !== token || !cv.isConnected || !h || h.Lv.sinPliego) continue; const rd = x.rectsDe(h); x.dibujaRects(cv, h.mat.ancho, h.Lv.buyCm || h.Lv.usedCm, rd.rects, rd.formas, 230); } catch (e) { /* sin miniatura */ }
    }
  }

  /* ---------- PNG a 300 dpi, franja por franja ---------- */
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = (b, c) => { c = c == null ? 0xFFFFFFFF : c; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return c; };
  const u32 = (n) => new Uint8Array([n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255]);
  function chunk(tipo, datos) {
    const t = new Uint8Array([...tipo].map((c) => c.charCodeAt(0))), crc = (crc32(datos, crc32(t)) ^ 0xFFFFFFFF) >>> 0;
    return [u32(datos.length), t, datos, u32(crc)];
  }
  const MAX_PX = 520e6;
  /* Devuelve { blob, W, H, bytes, omitidas }. Opciones: dpi, alProgreso(texto, %), cancelado() */
  async function genera(g, opt) {
    opt = opt || {}; const dpi = opt.dpi || 300, prog = opt.alProgreso || (() => {}), cancelado = opt.cancelado || (() => false);
    if (typeof CompressionStream !== 'function') throw new Error('Este navegador no sabe armar el PNG por franjas. Usa Chrome, Edge o Safari actualizados.');
    const h = await x.layoutDe(g); if (!h || h.Lv.sinPliego) throw new Error('No se pudo armar el pliego de esta orden.');
    if (h.Lv.sinLugar > 0) throw new Error('Hay copias que no caben en el pliego: Diseño tiene que arreglarlo.');
    const mat = h.mat, Lv = h.Lv, k = dpi / 2.54, W = Math.round(mat.roll * k), H = Math.round((Lv.buyCm || (Lv.usedCm + 2 * mat.orilla)) * k);
    if (W * H > MAX_PX) throw new Error('El pliego es demasiado grande para armarlo de una vez (' + W + ' × ' + H + ' px). Divídelo en dos órdenes.');
    // 1) los artes a su tamaño completo
    const placed = Lv.placed || [], uids = [...new Set(placed.map((p) => String(p.key).split(':')[0]))], bmps = {}; let omitidas = 0, i = 0;
    for (const u of uids) {
      if (cancelado()) return null; prog('Preparando diseños (' + (++i) + '/' + uids.length + ')', 2 + 18 * i / uids.length);
      const info = h.info[u], d = h.designs.find((z) => z.uid === u), app = d && d.app && (g.apps || []).find((a) => a.id === d.app);
      if (info && !info.sinArte && app && app.art && app.art.url) {
        /* con el archivo como llegó: la copia ligera es sólo para la pantalla. Un PDF se dibuja a la medida que se necesita. */
        const cr = info.crop || { w: 1, h: 1 }, lado = placed.reduce((m, p) => (String(p.key).split(':')[0] === u ? Math.max(m, p.wcm / cr.w, p.hcm / cr.h) : m), 0) * k;
        try { bmps[u] = window.NuvoorArchivo ? await NuvoorArchivo.fuente(app.art, lado) : await createImageBitmap(await (await fetch(app.art.url)).blob()); }
        catch (e) { if (app.art.orig) throw new Error('No se pudo traer el archivo de ' + (app.ubic || 'una ubicación') + '. Revisa tu internet y vuelve a intentarlo.'); }
      }
    }
    placed.forEach((p) => { if (!bmps[String(p.key).split(':')[0]]) omitidas++; });
    // 2) franjas -> PNG
    const cs = new CompressionStream('deflate'), wr = cs.writable.getWriter(), rd = cs.readable.getReader(), comp = []; let bytes = 0;
    const lector = (async () => { try { for (;;) { const r = await rd.read(); if (r.done) break; comp.push(r.value); bytes += r.value.length; } } catch (e) { /* cancelado: nada que guardar */ } })();
    const SH = opt.franja || Math.max(32, Math.min(256, Math.floor(6e6 / (W * 4)))), cv = document.createElement('canvas'); cv.width = W; cv.height = SH;
    const g2 = cv.getContext('2d', { willReadFrequently: true }); g2.imageSmoothingEnabled = true; g2.imageSmoothingQuality = 'high';
    for (let y0 = 0; y0 < H; y0 += SH) {
      if (cancelado()) { try { await wr.abort(); } catch (e) { /* ya cancelado */ } await lector; return null; }
      const filas = Math.min(SH, H - y0); g2.clearRect(0, 0, W, SH);
      for (const p of placed) {
        const u = String(p.key).split(':')[0], bm = bmps[u], info = h.info[u]; if (!bm) continue;
        const r = p.r % 4, rw = r % 2 ? p.hcm : p.wcm, rh = r % 2 ? p.wcm : p.hcm, q = M.posCm(mat, p), px = q.x * k, py = q.y * k;
        if (py + rh * k <= y0 || py >= y0 + filas) continue;
        const cr = info.crop || { x: 0, y: 0, w: 1, h: 1 }, tr = [[0, 0], [rw, 0], [rw, rh], [0, rh]][r];
        g2.save(); g2.translate(px + tr[0] * k, py - y0 + tr[1] * k); g2.rotate(r * Math.PI / 2);
        g2.drawImage(bm, cr.x * bm.width, cr.y * bm.height, cr.w * bm.width, cr.h * bm.height, 0, 0, p.wcm * k, p.hcm * k); g2.restore();
      }
      const px = g2.getImageData(0, 0, W, filas).data, fila = 1 + W * 4, raw = new Uint8Array(filas * fila);
      for (let r = 0; r < filas; r++) { raw[r * fila] = 0; raw.set(px.subarray(r * W * 4, (r + 1) * W * 4), r * fila + 1); }
      await wr.write(raw);
      prog('Armando el archivo (' + Math.min(100, Math.round((y0 + filas) / H * 100)) + ' %)', 20 + 78 * (y0 + filas) / H);
      await new Promise((ok) => setTimeout(ok, 0));
    }
    await wr.close(); await lector;
    const total = new Uint8Array(bytes); { let o = 0; comp.forEach((c) => { total.set(c, o); o += c.length; }); }
    const ihdr = new Uint8Array(13); ihdr.set(u32(W), 0); ihdr.set(u32(H), 4); ihdr.set([8, 6, 0, 0, 0], 8);
    const ppm = Math.round(dpi / 0.0254), phys = new Uint8Array(9); phys.set(u32(ppm), 0); phys.set(u32(ppm), 4); phys[8] = 1;
    const partes = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])].concat(chunk('IHDR', ihdr), chunk('pHYs', phys));
    for (let o = 0; o < total.length; o += 1 << 20) partes.push(...chunk('IDAT', total.subarray(o, Math.min(total.length, o + (1 << 20)))));
    partes.push(...chunk('IEND', new Uint8Array(0)));
    prog('Listo', 100);
    return { blob: new Blob(partes, { type: 'image/png' }), W, H, bytes: partes.reduce((t, b) => t + b.length, 0), omitidas, buyCm: Lv.buyCm, ancho: mat.roll, copias: placed.length };
  }

  async function descarga(g) {
    const folio = g.folio; if (trabajos[folio]) return { error: 'Ya se está armando' };
    delete resultados[folio]; delete mensajes[folio];
    const t = trabajos[folio] = { cancel: false, texto: 'Preparando diseños…', pct: 1 };
    C().renderProduccion();
    const alProgreso = (txt, pct) => { t.texto = txt; t.pct = pct; const e = document.querySelector('[data-prfolio="' + folio + '"] [data-prtxt]'), b = document.querySelector('[data-prfolio="' + folio + '"] [data-prbar]'); if (e) e.textContent = txt; if (b) b.style.width = Math.round(pct) + '%'; };
    try {
      const r = await genera(g, { alProgreso, cancelado: () => t.cancel });
      delete trabajos[folio];
      if (!r) { delete resultados[folio]; mensaje(g, 'Descarga cancelada. No se guardó nada.'); return { error: 'Descarga cancelada' }; }
      const nombre = 'pliego-' + String(g.op.folio || folio).replace(/[^\w-]+/g, '-') + '-' + Math.round(r.ancho) + 'cmx' + Math.round(r.buyCm) + 'cm.png', url = URL.createObjectURL(r.blob), a = document.createElement('a');
      a.href = url; a.download = nombre; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
      const mb = r.bytes / 1e6;
      delete mensajes[folio]; resultados[folio] = { firma: firmaDe(g), t: 'PNG listo: ' + nombre + ' · ' + r.W.toLocaleString('es-MX') + ' × ' + r.H.toLocaleString('es-MX') + ' px a 300 dpi, fondo transparente · ' + fmt(mb, 1) + ' MB.' + (r.omitidas ? ' ' + r.omitidas + ' copia(s) sin diseño no se imprimen.' : '') };
      g.op.bitacora = g.op.bitacora || [];
      g.op.bitacora.push({ id: C().uid(), rol: C().rol(), autor: C().usuario() || 'Producción', fecha: C().hoyISO(), hora: C().horaAhora(), texto: 'Se descargó el PNG del pliego (' + r.W + ' × ' + r.H + ' px a 300 dpi, ' + fmt(r.buyCm / 100, 2) + ' m).' });
      try { await C().guardaOrden(folio); } catch (e) { /* la descarga ya se hizo */ }
      C().renderProduccion();
      return { ok: true, nombre, W: r.W, H: r.H, mb };
    } catch (e) { delete trabajos[folio]; delete resultados[folio]; const t = e && e.message ? e.message : 'No se pudo armar el PNG.'; mensaje(g, t); return { error: t }; }
  }

  /* ---------- eventos ---------- */
  function enlaza() {
    const tab = document.getElementById('tab-pro'); if (!tab || enlazado) return; enlazado = true;
    tab.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-pr]'); if (!b) return;
      const card = b.closest('[data-prfolio]'), g = card && C().guardadas().find((y) => y.folio === card.dataset.prfolio); if (!g) return;
      const k = b.dataset.pr;
      if (k === 'cancela') { if (trabajos[g.folio]) trabajos[g.folio].cancel = true; }
      else if (k === 'png') {
        if (!liberada(g)) { mensaje(g, 'Diseño todavía no libera la orden: el PNG se habilita cuando la libere.', (y) => !liberada(y)); return; }
        if (x.estadoPliego(g) === 'old') { mensaje(g, 'El pliego no está al día: Diseño tiene que volver a armarlo.', (y) => x.estadoPliego(y) === 'old'); return; }
        await descarga(g);
      } else if (k === 'imprimir') {
        const sel = document.querySelector('select[data-est="' + g.folio + '"]'); if (!sel) return;
        sel.value = 'En impresión'; sel.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });
  }

  root.NuvoorPliegoProd = { aplica, bloque, despues, _genera: genera, _numeros: numeros, _trabajos: trabajos, _descarga: descarga, _limpia: () => { Object.keys(mensajes).forEach((k) => delete mensajes[k]); } };
})(typeof self !== 'undefined' ? self : this);
