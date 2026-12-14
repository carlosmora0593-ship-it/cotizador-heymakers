/* Nuvoor · Mesa de diseño con el armado de pliegos (Imprenta).
   Sólo entra cuando el negocio tiene prendido el armado por pliegos y la orden trae un rollo para armar.
   Apagado, o sin rollo, la Mesa de diseño se ve y se comporta exactamente como siempre.

   Lo que guarda: g.op.pliego = { v, rowId, servicioId, mat, ancho, modo, giro, merma, pins, rects, piezas, arte, svcSig,
   usadoCm, buyCm, pct, copias, at, por }  (unos cuantos KB; sin imágenes). Lo cotizado NO se toca: Diseño arma sobre una copia.
   Diseño y Producción nunca ven costos ni precios: aquí sólo hay metros y porcentajes. */
(function (root) {
  'use strict';
  const NP = root.NuvoorPliego; if (!NP || !NP._int) return;
  const I = NP._int, M = I.M, esc = I.esc, num = I.num, fmt = I.fmt;
  let C = null, enlazado = false, token = 0;
  /* Avisos DENTRO de la tarjeta (no flotan encima de nada): folio -> {t, ts} */
  const avisos = {};
  const ocupado = {};   // folio -> true mientras se guarda: un doble clic no repite la acción ni la nota
  function avisa(g, t) { avisos[g.folio] = { t, ts: Date.now() }; setTimeout(() => { const e = document.querySelector('[data-dpaviso="' + g.folio + '"]'); if (e && avisos[g.folio] && Date.now() - avisos[g.folio].ts >= 7000) { e.remove(); delete avisos[g.folio]; } }, 7100); }

  function config(ctx) { C = ctx; }
  const X = () => I.X;
  function toast(t) { try { if (typeof root.toast === 'function') root.toast(t); } catch (e) { /* sin aviso */ } }
  const r2 = (n) => Math.round(n * 100) / 100, r1 = (n) => Math.round(n * 10) / 10;

  /* ---------- qué renglón se arma y en qué estado está el pliego ---------- */
  const filas = (g) => NP.filasDe(g);
  const filaDe = (g) => filas(g)[0] || null;
  function aplica(g) { return !!(C && NP.activo() && g && g.op && (g.apps || []).length && filaDe(g)); }
  /* una «vista» del renglón original que sabe de qué orden es (para leer sus artes) */
  function vista(g, row) { const v = Object.create(row); Object.defineProperty(v, '_g', { value: g, enumerable: false }); return v; }
  const piezasSig = (row) => JSON.stringify(X().piezas(row).filter((p) => num(p.ancho) > 0 && num(p.alto) > 0 && num(p.cant) > 0).map((p) => [num(p.ancho), num(p.alto), num(p.cant)]));
  const svcSig = (s) => JSON.stringify([s.id, num(s.ancho), num(s.orilla), num(s.separacion), num(s.minimo), num(s.incremento)]);
  /* ok = vigente · old = cambió un arte, una medida o el material · none = todavía no se arma */
  function estadoPliego(g) {
    const sv = g.op && g.op.pliego; if (!sv) return 'none';
    const row = filaDe(g), svc = X().svc(sv.servicioId);
    if (!row || sv.rowId !== row.id || !svc) return 'old';
    if (sv.piezas !== piezasSig(row) || sv.arte !== I.arteSig(vista(g, row)) || sv.svcSig !== svcSig(svc)) return 'old';
    return 'ok';
  }
  /* la copia del renglón con la que se trabaja en Pre-Press (parte de lo guardado, o de lo cotizado) */
  function copia(g, row) {
    const c = JSON.parse(JSON.stringify(row)), sv = g.op && g.op.pliego;
    c.id = row.id + '~d'; c.pliego = null; delete c.pliegoHoja;
    Object.defineProperty(c, '_g', { value: g, enumerable: false, writable: true });
    if (sv && sv.rowId === row.id && X().svc(sv.servicioId)) {
      c.servicioId = sv.servicioId; c.pliegoModo = sv.modo; c.giro = sv.giro; c.cobraMerma = sv.merma;
      c.pliegoPins = estadoPliego(g) === 'ok' ? JSON.parse(JSON.stringify(sv.pins || {})) : {};
    }
    return c;
  }
  const cotizadoCm = (g) => { const row = filaDe(g), A = row && X().armadoDe(row); return A && !A.error ? A.largoPagadoCm : 0; };

  /* ---------- guardar el pliego en la orden ---------- */
  /* Cada copia se guarda con su lugar [x, y, ancho, alto, forma]. Las siluetas se encajan unas con otras, así que los cuadros
     que las rodean SÍ se traslapan aunque las copias no se toquen: por eso se guarda también la forma real (una cuadrícula chica
     por diseño y giro, en hexadecimal) y la miniatura dibuja la silueta, no el cuadro. */
  function formaHex(sil) {
    const s = Math.max(1, Math.ceil(Math.max(sil.w, sil.h) / 32)), gw = Math.ceil(sil.w / s), gh = Math.ceil(sil.h / s); let bits = '';
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { let on = 0; for (let j = 0; j < s && !on; j++) for (let i = 0; i < s; i++) { const xx = x * s + i, yy = y * s + j; if (xx < sil.w && yy < sil.h && sil.occ[yy * sil.w + xx]) { on = 1; break; } } bits += on; }
    let hex = ''; for (let i = 0; i < bits.length; i += 4) hex += parseInt((bits.slice(i, i + 4) + '000').slice(0, 4), 2).toString(16);
    return { w: gw, h: gh, b: hex };
  }
  function rectsDe(h) {
    const formas = [], idx = {}, rects = [];
    (h.Lv.placed || []).forEach((p) => {
      const q = M.posCm(h.mat, p), r = p.r % 4, uid = String(p.key).split(':')[0], k = uid + '|' + r, info = h.info && h.info[uid];
      if (info && !(k in idx)) { try { idx[k] = formas.length; formas.push(formaHex(M.siluetaCruda({ id: info.id, alfa: info.alfa }, p.wcm, p.hcm, p.r, false))); } catch (e) { idx[k] = -1; } }
      const f = k in idx ? idx[k] : -1;
      rects.push([r1(q.x), r1(q.y), r1(r % 2 ? p.hcm : p.wcm), r1(r % 2 ? p.wcm : p.hcm)].concat(f >= 0 ? [f] : []));
    });
    return { rects, formas };
  }
  async function guardaClon(g, clone, h) {
    if (ocupado[g.folio]) return false;
    ocupado[g.folio] = true;
    try { return await guardaClon1(g, clone, h); } finally { delete ocupado[g.folio]; }
  }
  const firmaPliego = (d) => JSON.stringify([d.rowId, d.servicioId, d.modo, d.giro, d.merma, d.pins, d.piezas, d.arte, d.svcSig, d.buyCm, d.usadoCm, d.copias, d.rects]);
  async function guardaClon1(g, clone, h) {
    if (!h || !h.Lv || h.Lv.sinPliego) { toast('Todavía no hay un acomodo que guardar.'); return false; }
    if (h.Lv.sinLugar > 0) { toast('Hay piezas sin lugar: arréglalo antes de guardar.'); return false; }
    const row = filaDe(g), svc = X().svc(clone.servicioId); if (!row || !svc || !g.op) return false;
    const Lv = h.Lv, mat = h.mat, copias = h.designs.reduce((t, D) => t + D.copies, 0), hoy = new Date();
    const data = { v: 1, rowId: row.id, servicioId: svc.id, mat: svc.nombre, ancho: mat.ancho, modo: clone.pliegoModo === 'rect' ? 'rect' : 'sil', giro: clone.giro === 'h' ? 'h' : 'auto', merma: clone.cobraMerma !== false,
      pins: clone.pliegoPins || {}, rects: null, formas: null, sep: r2(Lv.sep || 0), piezas: piezasSig(row), arte: I.arteSig(clone), svcSig: svcSig(svc),
      usadoCm: r2(Lv.usedCm), buyCm: r2(Lv.buyCm || 0), pct: Math.round(Lv.pct || 0), copias, at: C.hoyISO() + ' ' + C.horaAhora(), por: C.usuario() || 'Diseño', ts: hoy.getTime() };
    { const rd = rectsDe(h); data.rects = rd.rects; data.formas = rd.formas; }
    if (JSON.stringify(data).length > 48000) data.formas = [];
    if (JSON.stringify(data).length > 48000) data.rects = [];
    if (JSON.stringify(data).length > 48000) { toast('El pliego quedó demasiado grande para guardarse. Baja el número de copias.'); return false; }
    const q = cotizadoCm(g), previo = g.op.pliego;
    if (previo && estadoPliego(g) === 'ok' && firmaPliego(previo) === firmaPliego(data)) { avisa(g, 'El pliego ya estaba guardado así: no hay nada nuevo que anotar.'); C.renderDiseno(); return true; }   // misma cosa guardada otra vez = una sola nota
    g.op.pliego = data;
    g.op.bitacora = g.op.bitacora || [];
    g.op.bitacora.push({ id: C.uid(), rol: C.rol(), autor: C.usuario() || 'Diseño', fecha: C.hoyISO(), hora: C.horaAhora(),
      texto: 'Pliego guardado (' + (data.modo === 'rect' ? 'en rectángulos' : 'por silueta') + (data.giro === 'h' ? ', sin girar' : '') + '): ' + fmt(data.buyCm / 100, 2) + ' m de ' + svc.nombre + (q ? ' (cotizado ' + fmt(q / 100, 2) + ' m)' : '') + ', ' + data.pct + ' % aprovechado, ' + copias + ' copias.' });
    try { await C.guardaOrden(g.folio); } catch (e) { g.op.pliego = previo; g.op.bitacora.pop(); toast('No se pudo guardar el pliego en la orden.'); return false; }
    avisa(g, 'Pliego guardado en la orden ' + (g.op.folio || g.folio) + '. Producción lo verá en «Material a ocupar».');
    C.renderDiseno();
    return true;
  }
  /* abre Pre-Press sobre la orden */
  function abrePliego(g) {
    const row = filaDe(g); if (!row) return;
    if (!NP.abrePrePress) { toast('Pre-Press no está disponible.'); return; }
    NP.abrePrePress('rollo', copia(g, row), { desde: 'diseno', onGuardar: (r, h) => guardaClon(g, r, h) });
  }
  /* «Usar el armado cotizado»: lo mismo que abrir Pre-Press y guardar, sin abrirlo */
  async function usaCotizado(g, boton) {
    const row = filaDe(g); if (!row || ocupado[g.folio]) return;
    if (boton) boton.disabled = true;
    try { const c = copia(g, row), h = await I.calcula(c); await guardaClon(g, c, h); }
    finally { if (boton && boton.isConnected) boton.disabled = false; }
  }

  /* ---------- la miniatura del pliego ---------- */
  function pintaForma(f, color) {
    const c = document.createElement('canvas'); c.width = f.w; c.height = f.h; const g = c.getContext('2d'), im = g.createImageData(f.w, f.h);
    for (let i = 0; i < f.w * f.h; i++) { const nib = parseInt(f.b[i >> 2] || '0', 16); if ((nib >> (3 - (i & 3))) & 1) { im.data[i * 4] = color[0]; im.data[i * 4 + 1] = color[1]; im.data[i * 4 + 2] = color[2]; im.data[i * 4 + 3] = 255; } }
    g.putImageData(im, 0, 0); return c;
  }
  const rgb = (css) => { const t = document.createElement('canvas').getContext('2d'); t.fillStyle = '#4458a4'; t.fillStyle = css; const v = t.fillStyle; if (v[0] === '#') return [parseInt(v.slice(1, 3), 16), parseInt(v.slice(3, 5), 16), parseInt(v.slice(5, 7), 16)]; const m = v.match(/[\d.]+/g) || [68, 88, 164]; return [+m[0], +m[1], +m[2]]; };
  /* La miniatura dibuja el armado real: cada copia con su silueta y los espacios entre ellas. */
  function dibujaRects(cv, ancho, largo, rects, formas, wpx) {
    const L = Math.max(30, largo), W = wpx || 170, k = (W - 6) / ancho, H = Math.min(wpx ? 520 : 340, Math.max(120, Math.round(L * k + 6)));
    const kk = Math.min(k, (H - 6) / L); cv.width = W; cv.height = H; cv.style.width = W + 'px'; cv.style.height = H + 'px';
    const g = cv.getContext('2d'), ox = (W - ancho * kk) / 2, oy = 3, cs = getComputedStyle(cv), ac = (cs.getPropertyValue('--accent') || '#4458a4').trim(), ln = (cs.getPropertyValue('--line') || '#ccc').trim(), col = rgb(ac);
    g.clearRect(0, 0, W, H); g.strokeStyle = ln; g.lineWidth = 1; g.strokeRect(ox + .5, oy + .5, ancho * kk, L * kk);
    const cache = {}; g.imageSmoothingEnabled = true;
    (rects || []).forEach((q) => {
      const f = q.length > 4 && formas && formas[q[4]];
      if (f) { const c = cache[q[4]] || (cache[q[4]] = pintaForma(f, col)); g.globalAlpha = .62; g.drawImage(c, ox + q[0] * kk, oy + q[1] * kk, Math.max(1, q[2] * kk), Math.max(1, q[3] * kk)); g.globalAlpha = 1; }
      else { g.globalAlpha = .35; g.fillStyle = ac; g.fillRect(ox + q[0] * kk, oy + q[1] * kk, Math.max(1, q[2] * kk), Math.max(1, q[3] * kk)); g.globalAlpha = 1; g.strokeStyle = ac; g.lineWidth = .6; g.strokeRect(ox + q[0] * kk, oy + q[1] * kk, Math.max(1, q[2] * kk), Math.max(1, q[3] * kk)); }
    });
  }
  async function pintaMinis(host) {
    const mio = ++token;
    for (const cv of host.querySelectorAll('canvas[data-dpmini]')) {
      const g = C.guardadas().find((x) => x.folio === cv.dataset.dpmini); if (!g || !aplica(g)) continue;
      const sv = g.op.pliego;
      if (sv) { dibujaRects(cv, sv.ancho, sv.buyCm || sv.usadoCm, sv.rects, sv.formas); continue; }
      const row = filaDe(g); if (!row) continue;
      try { const h = await I.calcula(copia(g, row)); if (mio !== token || !cv.isConnected || !h || h.Lv.sinPliego) continue; { const rd = rectsDe(h); dibujaRects(cv, h.mat.ancho, h.Lv.buyCm || h.Lv.usedCm, rd.rects, rd.formas); } } catch (e) { /* sin miniatura */ }
    }
  }

  /* ---------- la tarjeta ---------- */
  const ic = {
    check: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>',
    up: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M5 20h14"/></svg>',
    ext: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5"/></svg>'
  };
  function siguiente(g, est) {
    const apps = g.apps || [], falta = apps.find((a) => !a.art), sinRev = apps.filter((a) => a.art && !a.art.ok), lib = C.estadoDiseno(g) === 'liberado';
    if (lib) return null;
    if (falta) return { a: 'sube', t: 'Subir el archivo de ' + (falta.ubic || 'la ubicación'), id: falta.id };
    if (sinRev.length) return { a: 'todo', t: sinRev.length === apps.length ? 'Marcar los ' + apps.length + ' artes como revisados' : 'Marcar ' + (sinRev.length === 1 ? 'el arte que falta' : 'los ' + sinRev.length + ' artes que faltan') + ' como revisados' };
    if (est === 'none') { const q = cotizadoCm(g); return { a: 'usaCot', t: 'Usar el armado cotizado' + (q ? ' (' + fmt(q / 100, 2) + ' m)' : '') }; }
    if (est !== 'ok') return { a: 'armar', t: 'Volver a armar el pliego' };
    return { a: 'libera', t: 'Liberar a producción' };
  }
  function appCard(g, a) {
    const t = C.tecnica(a.tecnicaId), img = a.art && (a.art.tipo || '').indexOf('image') === 0, med = C.medidaApp(a, t), folio = esc(g.folio), id = esc(a.id);
    const prev = '<div class="prev" data-disver="' + folio + '|' + id + '">' + (a.art ? (img ? '<img src="' + esc(a.art.url) + '" alt="Arte de ' + esc(a.ubic || 'la ubicación') + '">' : '<span>' + esc((a.art.nombre.split('.').pop() || 'DOC').toUpperCase()) + '</span>') : '<span>SIN ARCHIVO</span>') + '</div>';
    const rev = !a.art ? '<span class="dpChip bad"><i></i>Sin archivo</span>'
      : a.art.ok ? '<button type="button" class="dpChip ok" data-dp="norev" data-dpapp="' + id + '" title="Quitar la revisión"><i></i>Revisado</button>' : '<span class="dpChip warn"><i></i>Sin revisar</span>';
    return '<article class="dpApp">' + prev + '<div class="dpInfo"><div class="dpR1"><b>' + esc(a.ubic || 'Ubicación') + '</b>' + (a.art ? '<span class="dpChip">v' + C.versionArt(a) + '</span>' : '') + '<span class="dpSp"></span>' + rev + '</div>' +
      '<small title="' + esc((a.art ? a.art.nombre + ' · ' + (a.art.kb || 0) + ' KB · ' : '') + (a.art && a.art.por ? a.art.por + ' · ' : '') + (a.art && a.art.fecha || '')) + '">' + (a.art ? esc(a.art.nombre) + ' · ' : '') + esc(med) + '</small>' +
      '<div class="dpAcc">' + (a.art && !a.art.ok ? '<button type="button" class="plBtn dpSm" data-dp="rev" data-dpapp="' + id + '">' + ic.check + ' Revisar</button>' : '') +
      '<button type="button" class="plBtn dpSm dpIco" data-dissube="' + folio + '|' + id + '" aria-label="' + (a.art ? 'Subir un arte nuevo' : 'Subir el archivo') + '" title="' + (a.art ? 'Subir un arte nuevo' : 'Subir el archivo') + '">' + ic.up + '</button>' +
      (a.art ? '<button type="button" class="plBtn dpSm dpIco" data-dp="pre" aria-label="Abrir en Pre-Press" title="Abrir en Pre-Press">' + ic.ext + '</button>' : '') +
      '<input type="file" id="dis_' + folio + '_' + id + '" accept="image/png,image/jpeg,image/webp" hidden></div></div></article>';
  }
  function bloquePliego(g, est) {
    const sv = g.op.pliego, q = cotizadoCm(g), row = filaDe(g), svc = row && X().svc(row.servicioId);
    if (!sv) return '<div class="dpPl"><canvas class="dpMini" width="150" height="190" data-dpmini="' + esc(g.folio) + '" aria-label="Armado sugerido"></canvas><div class="dpTxt"><small>Pliego de material</small><b>' + (q ? fmt(q / 100, 2) + ' m de ' + esc(svc ? svc.nombre : 'material') : 'Todavía no hay pliego') + '</b>' +
      '<span>Armado sugerido por la cotización. Si no lo ajustas, Producción imprime este.</span></div><div class="dpAcc"><button type="button" class="plBtn" data-dp="armar">Ajustar en Pre-Press ' + ic.ext + '</button></div></div>';
    const dif = q ? (sv.buyCm - q) / 100 : 0;
    const chip = est === 'ok' ? '<span class="dpChip ok"><i></i>Vigente</span>' : '<span class="dpChip bad"><i></i>Desactualizado: cambió un arte, una medida o el material</span>';
    return '<div class="dpPl"><canvas class="dpMini" width="150" height="190" data-dpmini="' + esc(g.folio) + '" aria-label="Miniatura del pliego"></canvas><div class="dpTxt"><small>Pliego de material</small><b>' + fmt(sv.buyCm / 100, 2) + ' m de ' + esc(sv.mat) + '</b>' +
      '<span>' + (q ? (Math.abs(dif) <= 0.004 ? 'Igual a lo cotizado' : (dif < 0 ? '−' : '+') + fmt(Math.abs(dif), 2) + ' m contra lo cotizado') + ' · ' : '') + sv.pct + ' % aprovechado · ' + sv.copias + ' copias · guardado ' + esc(sv.at) + '</span><div class="dpChips">' + chip + '</div></div>' +
      '<div class="dpAcc"><button type="button" class="plBtn' + (est === 'ok' ? '' : ' pri') + '" data-dp="armar">' + (est === 'ok' ? 'Ver pliego' : 'Volver a armar') + ' ' + ic.ext + '</button></div></div>';
  }
  /* la tarjeta completa de una orden (o '' si la Mesa de diseño de siempre es la que corresponde) */
  function tarjeta(o) {
    if (!aplica(o)) return '';
    const apps = o.apps || [], est = estadoPliego(o), lib = C.estadoDiseno(o) === 'liberado', nOk = apps.filter((a) => a.art && a.art.ok).length, allOk = nOk === apps.length, sg = siguiente(o, est), q = cotizadoCm(o);
    const pasos = [
      { t: 'Artes revisados', s: nOk + ' de ' + apps.length, ok: allOk },
      { t: 'Pliego de material', s: est === 'ok' ? fmt(o.op.pliego.buyCm / 100, 2) + ' m guardados' : est === 'none' ? (q ? 'sugerido ' + fmt(q / 100, 2) + ' m' : 'sin armar') : 'desactualizado', ok: est === 'ok' },
      { t: 'Liberar a producción', s: lib ? 'ya la ve Producción' : 'último paso', ok: lib }];
    const falta = apps.some((a) => !a.art), folio = esc(o.folio);
    return '<div class="disCard dpCard pl' + (falta ? ' sinArchivo' : '') + '" data-dpfolio="' + folio + '">' +
      '<div class="disTop"><span class="folio">' + esc(o.op.folio) + '</span><span style="color:var(--ink-2);font-size:13px">' + esc(o.cliente || 'Sin cliente') + (o.ref ? ' · ' + esc(o.ref) : '') + '</span>' +
      C.chipFalta(o) + '<span class="estatus ' + C.claseEstatus(o.op.estatus) + '">' + esc(o.op.estatus || 'Pendiente') + '</span>' + (o.op.archivosCambiados ? '<span class="cambiado">Archivos actualizados</span>' : '') + C.chipDiseno(o) +
      '<span style="margin-left:auto;display:flex;gap:6px;flex-wrap:wrap"><button class="btn sm" data-verdoc-op="' + folio + '">Ver orden</button>' + (apps.some((a) => a.art) ? '<button class="btn sm" data-diszip="' + folio + '">Bajar los artes</button>' : '') + '</span></div>' +
      '<div class="dpSig" role="group" aria-label="Pasos para liberar">' + pasos.map((p, i) => '<div class="dpPaso' + (p.ok ? ' hecho' : '') + '"><i>' + (p.ok ? ic.check : i + 1) + '</i><div><b>' + p.t + '</b><small>' + esc(p.s) + '</small></div></div>').join('<span class="dpLin"></span>') +
      (sg ? '<button type="button" class="plBtn pri dpGo" data-dp="sig" data-dpa="' + sg.a + '"' + (sg.id ? ' data-dpapp="' + esc(sg.id) + '"' : '') + '>' + esc(sg.t) + '</button>'
        : '<span class="dpChip ok dpGo"><i></i>Liberada</span><button type="button" class="plBtn dpSm" data-dislibera="' + folio + '">Quitar liberación</button>') + '</div>' +
      (avisos[o.folio] && Date.now() - avisos[o.folio].ts < 7000 ? '<div class="dpAviso" role="status" data-dpaviso="' + folio + '">' + ic.check + ' ' + esc(avisos[o.folio].t) + '</div>' : '') +
      NP.acc(o.folio, 'artes', 'Artes', nOk + ' de ' + apps.length + ' revisados', '<div class="dpApps">' + apps.map((a) => appCard(o, a)).join('') + '</div>') +
      NP.acc(o.folio, 'pliego', 'Pliego de material', est === 'ok' ? fmt(o.op.pliego.buyCm / 100, 2) + ' m · vigente' : est === 'none' ? (q ? 'sugerido ' + fmt(q / 100, 2) + ' m' : 'sin armar') : 'desactualizado', '<div class="dpSec">' + bloquePliego(o, est) + '</div>') +
      NP.acc(o.folio, 'bita', 'Bitácora', ((o.op.bitacora || []).length) + ' nota(s)', '<div style="width:100%">' + C.bitacora(o) + '</div>') + '</div>';
  }

  /* ---------- eventos (una sola vez, sobre la Mesa de diseño) ---------- */
  function enlaza() {
    const tab = document.getElementById('tab-dis'); if (!tab || enlazado) return; enlazado = true;
    tab.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-dp]'); if (!b || !C) return;
      const card = b.closest('[data-dpfolio]'); if (!card) return;
      const g = C.guardadas().find((x) => x.folio === card.dataset.dpfolio); if (!g) return;
      const k = b.dataset.dp, id = b.dataset.dpapp, a = id && (g.apps || []).find((x) => x.id === id);
      if (k === 'rev' && a) await C.marcaRevisado(g.folio, a.id, true);
      else if (k === 'norev' && a) await C.marcaRevisado(g.folio, a.id, false);
      else if (k === 'pre' || k === 'armar') abrePliego(g);
      else if (k === 'sig') {
        const s = b.dataset.dpa;
        if (s === 'sube') { const bt = card.querySelector('[data-dissube="' + g.folio + '|' + id + '"]'); if (bt) bt.click(); }
        else if (s === 'todo') {
          const quien = C.usuario() || '';
          (g.apps || []).forEach((x) => { if (x.art && !x.art.ok) { x.art.ok = true; x.art.revisoQuien = quien; } });
          await C.guardaOrden(g.folio); avisa(g, 'Los artes quedaron revisados.'); C.renderDiseno();
        } else if (s === 'usaCot') await usaCotizado(g, b);
        else if (s === 'armar') abrePliego(g);
        else if (s === 'libera') await C.liberaDiseno(g.folio);
      }
    });
  }
  /* se llama después de pintar la lista: enlaza y dibuja las miniaturas */
  function despues(host) { enlaza(); if (host && host.querySelector('canvas[data-dpmini]')) pintaMinis(host); }

  /* ---------- la puerta de «Liberar» ---------- */
  function dialogo(g, est) {
    return new Promise((res) => {
      const prev = document.activeElement, d = document.createElement('div'); d.className = 'dpModal pl'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'dpModT');
      d.innerHTML = '<div class="dpModCaja"><h3 id="dpModT">' + (est === 'none' ? 'Todavía no armas el pliego' : 'El pliego no está al día') + '</h3>' +
        '<p>' + (est === 'none' ? 'Si liberas ahora, Producción verá sólo el armado sugerido de la cotización.' : 'Cambió un arte, una medida o el material después de armar el pliego. Producción vería un armado que ya no coincide.') + '</p>' +
        '<div class="dpModBtn"><button type="button" class="plBtn pri" data-m="armar">' + (est === 'none' ? 'Armar pliego' : 'Revisar el pliego') + '</button><button type="button" class="plBtn" data-m="asi">Liberar así</button></div></div>';
      const fin = (v) => { document.removeEventListener('keydown', tecla, true); d.remove(); if (prev && prev.isConnected) try { prev.focus(); } catch (x) { /* sin foco */ } res(v); };
      const tecla = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fin(false); } };
      d.addEventListener('click', (e) => { const b = e.target.closest('[data-m]'); if (b) { if (b.dataset.m === 'asi') fin(true); else { fin(false); abrePliego(g); } } else if (e.target === d) fin(false); });
      document.addEventListener('keydown', tecla, true); document.body.appendChild(d); const p = d.querySelector('[data-m="armar"]'); if (p) p.focus();
    });
  }
  /* true = se puede liberar. Si falta el pliego o está viejo pregunta; «Armar pliego» abre Pre-Press y no libera. */
  async function puedeLiberar(g) {
    if (!aplica(g)) return true;
    const est = estadoPliego(g); if (est === 'ok') return true;
    return dialogo(g, est);
  }

  /* El pliego tal como lo calcula el motor para esta orden (guardado o, si no hay, el cotizado) */
  async function layoutDe(g) { const row = filaDe(g); if (!row) return null; return I.calcula(copia(g, row)); }
  root.NuvoorPliegoDis = { _x: { filaDe, estadoPliego, cotizadoCm, copia, dibujaRects, rectsDe, layoutDe, ctx: () => C }, config, aplica, tarjeta, despues, puedeLiberar, estadoPliego, abrePliego, _guardaClon: guardaClon };
})(typeof self !== 'undefined' ? self : this);
