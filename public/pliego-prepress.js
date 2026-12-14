/* Nuvoor Pre-Press · herramienta 2 «Armado de material por pliegos» · modo Rollo.
   Pantalla completa que se abre desde Cotizar («Abrir en Pre-Press») y, más adelante, desde Diseño.
   Usa el mismo estado que el cajón de Cotizar (row.pliego, row.pliegoPins, row.giro, row.cobraMerma, row.pliegoModo):
   lo que se mueve aquí se ve allá y al revés. El modo Hoja llega en la siguiente fase. */
(function (root) {
  'use strict';
  const NP = root.NuvoorPliego; if (!NP || !NP._int) return;
  const I = NP._int, M = I.M, esc = I.esc, num = I.num, fmt = I.fmt;
  const $ = (s, r) => (r || document).querySelector(s);
  let ov = null, S = null, drag = null, sigPintado = '';

  const X = () => I.X;
  const veDinero = () => !!X().veDinero();
  function toast(t) { try { if (typeof root.toast === 'function') root.toast(t); } catch (e) { /* sin aviso */ } }

  function snap(row) { return JSON.stringify({ pins: row.pliegoPins || {}, modo: row.pliegoModo || 'sil', giro: row.giro || 'auto', merma: row.cobraMerma !== false, svc: row.servicioId }); }
  function pon(row, j) { const o = JSON.parse(j); row.pliegoPins = o.pins; row.pliegoModo = o.modo; row.giro = o.giro; row.cobraMerma = o.merma; row.servicioId = o.svc; }
  /* Cada cambio guarda cómo estaba (para deshacer), actualiza el renglón y recalcula lo de Cotizar. */
  function cambia(fn, sinHistoria) {
    const row = S.row, antes = snap(row);
    fn(row);
    if (snap(row) === antes) return;
    if (!sinHistoria) { S.undo.push(antes); if (S.undo.length > 60) S.undo.shift(); S.redo = []; }
    I.hechos.delete(row.id); I.avisa(row); I.refrescaCajon(); pinta();
  }
  function deshace() { if (!S.undo.length) return; const row = S.row; S.redo.push(snap(row)); pon(row, S.undo.pop()); I.hechos.delete(row.id); I.avisa(row); I.refrescaCajon(); pinta(); }
  function rehace() { if (!S.redo.length) return; const row = S.row; S.undo.push(snap(row)); pon(row, S.redo.pop()); I.hechos.delete(row.id); I.avisa(row); I.refrescaCajon(); pinta(); }

  /* ---------- hoja: ancho y largo fijos ----------
     LISTA DE TAMAÑOS: va en los parámetros del negocio, P.tamanosHoja = [{id, nombre, ancho, largo, margen}] (cm).
     Hoy está vacía a propósito: no se inventa ningún tamaño. Mientras tanto se escribe la medida propia. */
  function hojaDe(row) {
    const svc = X().svc(row.servicioId) || {}, h = row.pliegoHoja || {};
    return { sel: h.sel || '', ancho: h.ancho || '', largo: h.largo || '', margen: h.margen != null && h.margen !== '' ? h.margen : (num(svc.orilla) || 0), sep: h.sep != null && h.sep !== '' ? h.sep : (num(svc.separacion) || 0) };
  }
  const listaHojas = () => { try { return (X().tamanosHoja && X().tamanosHoja()) || []; } catch (e) { return []; } };
  function hojaValida(hj) { const a = num(hj.ancho), l = num(hj.largo), m = num(hj.margen), sp = num(hj.sep); return a > 0 && l > 0 && m >= 0 && sp >= 0 && a - 2 * m > 0 && l - 2 * m > 0; }
  /* Reparte el pedido en hojas: lo que no cabe en una pasa a la siguiente. */
  async function planHojas(row, hj) {
    const ent = await I.armaEntrada(row), mat = M.matDeHoja({ id: 'hoja', nombre: 'Hoja', ancho: num(hj.ancho), largo: num(hj.largo), margen: num(hj.margen), sep: num(hj.sep) });
    const modo = row.pliegoModo === 'rect' ? 'rect' : 'sil', rest = {}; ent.st.designs.forEach((D) => { rest[D.uid] = D.copies; });
    const hojas = []; let sinCupo = 0, error = '';
    while (Object.values(rest).some((n) => n > 0) && hojas.length < 40) {
      const ds = ent.st.designs.filter((D) => rest[D.uid] > 0).map((D) => Object.assign({}, D, { copies: rest[D.uid] }));
      const r = await I.corre('layout', Object.assign({}, ent.st, { designs: ds, pins: {}, modo }), mat, { limiteMs: 6000, maxPiezas: 2000 });
      if (!r.ok || r.L.sinPliego) { error = (r.L && r.L.fallback && r.L.fallback.aviso) || r.error || 'No se pudo armar la hoja.'; break; }
      const L = r.L, por = {}; (L.placed || []).forEach((p) => { const u = String(p.key).split(':')[0]; por[u] = (por[u] || 0) + 1; });
      if (!(L.placed || []).length) { sinCupo = Object.values(rest).reduce((t, n) => t + n, 0); break; }
      Object.keys(por).forEach((u) => { rest[u] -= por[u]; });
      hojas.push({ L, por });
    }
    if (hojas.length >= 40 && Object.values(rest).some((n) => n > 0)) sinCupo = Object.values(rest).reduce((t, n) => t + n, 0);
    return { ent, mat, hojas, sinCupo, error, anchas: hojas.length ? hojas[0].L.anchas : [], rest };
  }

  /* ---------- abrir y cerrar ---------- */
  function abre(modo, row, opts) {
    opts = opts || {};
    if (!row) { const f = I.filasConPliego(); row = f[0]; }
    if (!row || !X() || !X().P().pliegoSilueta) { toast('El armado por pliegos no está prendido en este negocio.'); return; }
    cierra(true);
    const cajonAbierto = typeof root.armadoAbierto === 'function' && root.armadoAbierto(); if (cajonAbierto) root.abreArmado(false);
    S = { cajon: cajonAbierto, orden: !!row._g && !row._hoja, row, desde: opts.desde || 'cotizar', onGuardar: opts.onGuardar || null, undo: [], redo: [], zoom: 1, modo: modo === 'hoja' ? 'hoja' : 'rollo', hi: 0, hoja: hojaDe(row), geom: null, h: null, masc: new Map() };
    ov = document.createElement('div'); ov.id = 'plPP'; ov.className = 'pp2 pl'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Nuvoor Pre-Press · Armado de material por pliegos');
    ov.innerHTML = '<div class="pp2Marco"></div>';
    document.body.appendChild(ov); document.body.style.overflow = 'hidden';
    ov.addEventListener('click', alClic); ov.addEventListener('change', alCambio);
    ov.addEventListener('pointerdown', alBajar); ov.addEventListener('pointermove', alMover); ov.addEventListener('pointerup', alSoltar); ov.addEventListener('pointercancel', alSoltar);
    document.addEventListener('keydown', alTecla, true);
    pinta();
    const c = $('[data-pp="cerrar"]', ov); if (c) c.focus();
  }
  function cierra(sinFoco) {
    if (!ov) return;
    document.removeEventListener('keydown', alTecla, true);
    const volver = S && S.cajon; ov.remove(); ov = null; S = null; drag = null; document.body.style.overflow = '';
    I.refrescaCajon(); if (!sinFoco && volver && typeof root.abreArmado === 'function') root.abreArmado(true);
  }
  function alTecla(e) {
    if (!ov) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cierra(); }
    else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); deshace(); }
    else if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || e.key === 'Y' || (e.shiftKey && (e.key === 'z' || e.key === 'Z')))) { e.preventDefault(); rehace(); }
  }

  /* ---------- la pantalla ---------- */
  function listaMateriales() { return (X().servicios() || []).filter((s) => s.unidad === 'ml' && num(s.ancho) > 0); }
  function pinta() {
    if (!ov || !S) return;
    const row = S.row, cot = I.cotDe(row), svc = X().svc(row.servicioId), ve = veDinero();
    const modo = row.pliegoModo || 'sil', giro = row.giro === 'h' ? 'h' : 'auto', mat = svc ? M.matDeCatalogo(svc) : null;
    const meds = X().piezas(row).filter((p) => num(p.ancho) > 0 && num(p.alto) > 0);
    const piezasTot = meds.reduce((t, p) => t + Math.round(num(p.cant)), 0);
    const nPins = Object.keys(row.pliegoPins || {}).length, H = S.modo === 'hoja';
    $('.pp2Marco', ov).innerHTML =
      '<header class="pp2Head"><span class="pp2Logo" aria-hidden="true">N</span><div class="pp2Tit"><b>Nuvoor Pre-Press</b><span>Mesa de diseño · Acomodo e impresión</span></div>' +
      '<span class="pp2Folio">' + esc(cot.folio || cot.id || 'Cotización') + '</span>' +
      '<button type="button" class="pp2Cerrar" data-pp="cerrar">‹ ' + (S.desde === 'diseno' ? 'Volver a Diseño' : 'Volver a la cotización') + '</button></header>' +
      '<div class="pp2Aviso">' + (S.desde === 'diseno' ? 'Lo que armes aquí queda en la orden para Producción.' : 'Todavía no confirmas el pedido: lo que armes aquí se refleja en la cotización.') + '</div>' +
      '<div class="pp2Cuerpo"><section class="pp2Card">' +
      '<div class="pp2Cab"><h2>Armado de material por pliegos</h2><div class="plSeg" role="group" aria-label="Qué se arma"><button type="button" aria-pressed="' + !H + '" data-pp="rollo">Rollo · DTF y sublimación</button>' + (S.orden ? '' : '<button type="button" aria-pressed="' + H + '" data-pp="hoja">Hoja · tarjetas y volantes</button>') + '</div></div>' +
      '<div class="pp2Grid"><div class="pp2Izq">' +
      (H ? bloqueHoja() :
      '<label class="plLbl" for="ppMat">Material</label><select class="pp2Sel" id="ppMat" data-pp="mat">' + listaMateriales().map((s) => '<option value="' + esc(s.id) + '"' + (s.id === row.servicioId ? ' selected' : '') + '>' + esc(s.nombre) + '</option>').join('') + '</select>' +
      (mat ? '<p class="plSub" style="margin-top:6px">Ancho útil ' + mat.ancho + ' cm · se compra de ' + mat.inc + ' en ' + mat.inc + ' cm · mínimo ' + mat.min + ' cm</p>' : '')) +
      '<div class="pp2Lista" data-pp="lista">' + meds.map((p) => tarjetaDiseno(p, cot)).join('') + '</div>' +
      '<p class="plSub">' + meds.length + ' medida' + (meds.length === 1 ? '' : 's') + ' · ' + piezasTot + ' copias. Las medidas y cantidades se cambian en la cotización; aquí se cambia el diseño de cada ubicación.</p>' +
      '</div><div class="pp2Der">' +
      '<div data-pp="kpis"></div>' +
      '<div class="pp2Barra"><div class="plSeg" role="group" aria-label="Cómo acomodar"><button type="button" data-ppmodo="sil" aria-pressed="' + (modo === 'sil') + '">Por silueta</button><button type="button" data-ppmodo="rect" aria-pressed="' + (modo === 'rect') + '">Rectángulos</button></div>' +
      '<div class="plSeg" role="group" aria-label="Giro de las piezas"><button type="button" data-ppgiro="auto" aria-pressed="' + (giro === 'auto') + '">Máximo</button><button type="button" data-ppgiro="h" aria-pressed="' + (giro === 'h') + '">Sin girar</button></div>' +
      (H ? '' : '<span class="pp2Esp"></span><button type="button" class="plBtn pp2Ico" data-pp="deshacer" aria-label="Deshacer" title="Deshacer (Ctrl+Z)"' + (S.undo.length ? '' : ' disabled') + '>↶</button><button type="button" class="plBtn pp2Ico" data-pp="rehacer" aria-label="Rehacer" title="Rehacer (Ctrl+Y)"' + (S.redo.length ? '' : ' disabled') + '>↷</button>') + '</div>' +
      (H ? '<div data-pp="hojas" class="pp2Barra"></div>' : '<div class="pp2Barra"><label class="plSw"><input type="checkbox" data-ppmerma' + (row.cobraMerma !== false ? ' checked' : '') + '> <span>Cobrar el espacio desperdiciado</span></label>' +
      '<span class="pp2Esp"></span>' + (nPins ? '<span class="plChip">' + nPins + ' pieza' + (nPins === 1 ? '' : 's') + ' fija' + (nPins === 1 ? '' : 's') + '</span><button type="button" class="plBtn" data-pp="soltar">Soltar todas</button>' : '') + '</div>') +
      '<div class="plAviso" data-pp="aviso" aria-live="polite"></div>' +
      '<div class="pp2PlanoMarco"><div class="plBox pp2Plano" data-pp="box"><canvas data-pp="plano" aria-label="Plano del material: arrastra una copia para moverla"></canvas></div>' +
      '<div class="pp2Zoom"><button type="button" class="plBtn pp2Ico" data-pp="zmas" aria-label="Acercar">+</button><button type="button" class="plBtn pp2Ico" data-pp="zmenos" aria-label="Alejar">−</button></div></div>' +
      '<p class="plSub pp2Pista">' + (H ? 'La hoja tiene medida fija: lo que no cabe pasa a la siguiente hoja. Por ahora las copias de una hoja no se mueven a mano.' : 'Arrastra una copia para moverla (en el celular, mantén apretado). Se queda ahí y el resto se acomoda alrededor. Si encimas piezas o el pliego se alarga, no se mueve.') + '</p>' +
      '<div class="pp2Dos"><div class="pp2Mini" data-pp="checks"></div>' + (ve && !H && !S.orden ? '<div class="pp2Mini" data-pp="dinero"></div>' : '') + '</div>' +
      '<details class="pp2Mas"><summary>Más detalles <span>' + (H ? 'cómo se reparte · dónde se guarda' : 'revisiones · dónde se guarda') + '</span></summary><div data-pp="mas"></div></details>' +
      '</div></div></section></div>' +
      '<footer class="pp2Pie"><div class="pp2Res" data-pp="res"></div><button type="button" class="plBtn pri" data-pp="listo">' + (S.desde === 'diseno' ? 'Guardar y volver a Diseño' : 'Listo · volver a la cotización') + '</button></footer>';
    actualiza();
  }
  function tarjetaDiseno(p, cot) {
    const a = p.appId && cot.apps.find((x) => x.id === p.appId), nom = p.etiqueta || (a && a.ubic) || 'Medida';
    const tieneArte = !!(a && a.art);
    return '<div class="pp2Dis" data-pp-dis="' + esc(p.id) + '"><canvas width="56" height="56" data-ppthumb="' + esc(a ? a.id : '') + '" aria-hidden="true"></canvas>' +
      '<div class="pp2DisT"><b>' + esc(nom) + '</b><span>' + fmt(num(p.ancho), 1) + ' × ' + fmt(num(p.alto), 1) + ' cm · ×' + fmt(num(p.cant)) + '</span><span data-ppnit="' + esc(p.id) + '"></span></div>' +
      (a && !S.orden && !S.row._hoja ? '<div class="pp2DisA"><button type="button" class="plBtn" data-ppsube="' + esc(a.id) + '">' + (tieneArte ? 'Reemplazar' : 'Subir diseño') + '</button>' +
        (tieneArte ? '<button type="button" class="plBtn" data-ppquita="' + esc(a.id) + '" title="Quitar el diseño: se acomoda como rectángulo">Quitar</button>' : '') + '</div>' : '') + '</div>';
  }

  /* ---------- lo que depende del cálculo ---------- */
  /* miniaturas y nitidez de cada diseño (sirve igual para rollo y para hoja) */
  function pintaDis(h) {
    ov.querySelectorAll('[data-ppthumb]').forEach((cv) => {
      const g = cv.getContext('2d'), D0 = cv.dataset.ppthumb && h.designs.find((D) => D.app === cv.dataset.ppthumb), info = D0 ? h.info[D0.uid] : null;
      g.clearRect(0, 0, 56, 56);
      if (info && info.canvas) { const k = Math.min(52 / info.canvas.width, 52 / info.canvas.height); g.drawImage(info.canvas, 28 - info.canvas.width * k / 2, 28 - info.canvas.height * k / 2, info.canvas.width * k, info.canvas.height * k); }
      else { g.strokeStyle = '#94a3b8'; g.setLineDash([3, 3]); g.strokeRect(6, 6, 44, 44); }
    });
    h.designs.forEach((D) => {
      const el = $('[data-ppnit="' + D.uid + '"]', ov), info = h.info[D.uid]; if (!el) return;
      if (!info || info.sinArte) { el.innerHTML = '<span class="pp2Badge">Sin diseño · se acomoda como rectángulo</span>'; return; }
      if (info.fallo) { el.innerHTML = '<span class="pp2Badge mal">No se pudo leer el archivo</span>'; return; }
      const n = M.nitidez({ px: info.pxW }, D.w, D.h);
      el.innerHTML = n.nivel === 'ok' ? '<span class="pp2Badge bien">Nítido · hasta ' + fmt(n.maxW, 1) + ' × ' + fmt(n.maxH, 1) + ' cm</span>'
        : n.nivel === 'justo' ? '<span class="pp2Badge aviso">Resolución justa (' + Math.round(n.dpi) + ' dpi)</span>' : '<span class="pp2Badge mal">Poca resolución (' + Math.round(n.dpi) + ' dpi)</span>';
    });
  }
  async function actualiza() {
    if (!ov || !S) return;
    if (S.modo === 'hoja') return actualizaHoja();
    const row = S.row, sig = I.claveDe(row) + '|' + S.zoom; sigPintado = sig;
    const kp = $('[data-pp="kpis"]', ov); kp.innerHTML = '<div class="plCalc">Calculando el acomodo…</div>';
    const h = await I.calcula(row);
    if (!ov || !S || sigPintado !== sig) return;
    S.h = h; if (!h) return;
    const Lv = h.Lv, mat = h.mat, A = X().armadoDe(row), ve = veDinero();
    pintaDis(h);
    if (Lv.sinPliego) { kp.innerHTML = ''; const av = $('[data-pp="aviso"]', ov); av.className = 'plAviso mal'; av.textContent = (Lv.fallback && Lv.fallback.aviso) || 'No se pudo armar el pliego.'; return; }
    const hay = (Lv.placed || []).length > 0, usadoM = (Lv.usedCm + 2 * mat.orilla) / 100, compraM = (A && !S.orden) ? A.largoPagadoCm / 100 : (Lv.buyCm || 0) / 100;
    const antes = X().armadoDe(Object.assign({}, row, { pliego: null })), ahorra = (A && antes && !antes.error) ? Math.max(0, antes.largoPagadoCm - A.largoPagadoCm) / 100 : 0;
    const copias = h.designs.reduce((t, D) => t + D.copies, 0);
    kp.innerHTML = '<div class="plKpis">' +
      '<div class="plKpi"><small>Largo a comprar</small><b>' + (hay ? fmt(compraM, 2) + ' m' : '—') + '</b><span>usas ' + fmt(usadoM, 2) + ' m</span></div>' +
      '<div class="plKpi"><small>Aprovechado</small><b>' + (hay ? Math.round(Lv.pct) + ' %' : '—') + '</b><span>de lo que compras</span></div>' +
      '<div class="plKpi"><small>Copias</small><b>' + copias + '</b><span>las ' + copias + ' del pedido</span></div>' +
      '<div class="plKpi' + (ahorra > 0 ? ' bien' : '') + '"><small>Ahorras</small><b>' + fmt(ahorra, 2) + ' m</b><span>vs el armado de siempre</span></div></div>';
    // avisos
    const av = $('[data-pp="aviso"]', ov), avisos = [];
    if (Lv.aviso) avisos.push(Lv.aviso); if (Lv.fallback && Lv.fallback.aviso) avisos.push(Lv.fallback.aviso);
    if (S.aviso) avisos.push(S.aviso);
    if (Lv.sinLugar > 0) { av.className = 'plAviso mal'; av.innerHTML = '<span>' + esc(avisos.join(' ') || 'Hay piezas sin lugar.') + ' <b>Este pliego no se usa para cobrar</b> hasta que todo quepa.</span>'; }
    else if (avisos.length) { av.className = 'plAviso'; av.innerHTML = '<span>' + esc(avisos.join(' ')) + '</span>'; }
    else if (S.orden) { av.className = 'plAviso'; av.innerHTML = '<span>Este armado queda en la orden para Producción. No cambia lo cotizado ni el precio.</span>'; }
    else if (A && A.armadoReal) { av.className = 'plAviso bien'; av.innerHTML = '<span>Armado real (pliego): la cotización usa este acomodo.</span>'; }
    else av.className = 'plAviso';
    // plano
    const box = $('[data-pp="box"]', ov), cv = $('[data-pp="plano"]', ov), ancho = Math.max(280, box.clientWidth || 420);
    const base = Math.max(2.4, Math.min(5.2, (ancho - 36) / mat.roll));
    S.base = base; S.geom = I.dibujaPlano(cv, h, row, ancho, { pxcm: base * S.zoom });
    // revisiones
    const arts = I.cotDe(row).apps.filter((a) => h.designs.some((D) => D.app === a.id));
    const sinArte = h.designs.filter((D) => h.info[D.uid] && h.info[D.uid].sinArte).length, bajas = h.designs.filter((D) => { const i = h.info[D.uid]; return i && !i.sinArte && !i.fallo && M.nitidez({ px: i.pxW }, D.w, D.h).nivel === 'bajo'; }).length;
    const sinRev = arts.filter((a) => a.art && !a.art.ok).length;
    const checks = [
      [Lv.sinLugar === 0 && !(Lv.anchas || []).length, 'Todo cabe en el ancho del rollo'],
      [true, 'Ninguna copia se encima con otra (' + fmt(Lv.sep, 1) + ' cm de separación)'],
      [sinArte === 0, sinArte ? sinArte + ' ubicación(es) sin diseño: se acomodan como rectángulo' : 'Todas las ubicaciones tienen su diseño'],
      [bajas === 0, bajas ? bajas + ' diseño(s) con poca resolución' : 'Los diseños tienen resolución suficiente'],
      [sinRev === 0, sinRev ? sinRev + ' arte(s) por revisar (lo hace Diseño)' : 'Los artes ya están revisados']];
    const pend = checks.filter((c) => !c[0]).length;
    $('[data-pp="checks"]', ov).innerHTML = '<div class="pp2MiniT"><b>Antes de descargar</b><span class="pp2Badge ' + (pend ? 'aviso' : 'bien') + '">' + (pend ? pend + ' por revisar' : 'Todo en orden') + '</span></div>' +
      '<ul class="pp2Checks">' + checks.map((c) => '<li class="' + (c[0] ? 'ok' : 'no') + '"><i aria-hidden="true">' + (c[0] ? '✓' : '!') + '</i>' + esc(c[1]) + '</li>').join('') + '</ul>';
    if (veDinero() && A && !S.orden) {
      const costo = A.compradas * (A.s.costo || 0), cobra = A.precio;
      $('[data-pp="dinero"]', ov).innerHTML = '<div class="pp2MiniT"><b>Costo y precio</b><span class="pp2Badge">sólo dueño</span></div>' +
        '<div class="pp2Fila"><span>Película que compras (' + fmt(compraM, 2) + ' m × ' + X().mx(A.s.costo) + ')</span><b>' + X().mx(costo) + '</b></div>' +
        '<div class="pp2Fila"><span>Cobras (' + fmt(A.unidades, 2) + ' ' + esc(X().abrev(A.unidad)) + ' × ' + X().mx(A.s.precio) + ')</span><b>' + X().mx(cobra) + '</b></div>' +
        '<div class="pp2Fila fuerte"><span>Margen de la película</span><b>' + X().mx(cobra - costo) + '</b></div>' +
        (ahorra > 0 ? '<div class="plAviso bien" style="margin-top:8px"><span>Armar por silueta ahorra ' + fmt(ahorra, 2) + ' m · ' + X().mx(ahorra * (A.s.costo || 0)) + ' de material.</span></div>' : '');
    }
    $('[data-pp="mas"]', ov).innerHTML = '<ul class="pp2Checks">' + checks.map((c) => '<li class="' + (c[0] ? 'ok' : 'no') + '"><i aria-hidden="true">' + (c[0] ? '✓' : '!') + '</i>' + esc(c[1]) + '</li>').join('') + '</ul>' +
      '<p class="plSub">Por silueta: ' + fmt((Lv.silBuy || 0) / 100, 2) + ' m · Rectángulos: ' + fmt((Lv.recBuy || 0) / 100, 2) + ' m (lo que compras en cada modo).</p>' +
      '<p class="plSub">Dónde se guarda: el acomodo (qué copia va dónde, el material y la separación) se guarda dentro de la cotización y de la orden, en tu cuenta. Los archivos de diseño siguen en tu almacenamiento privado. La imagen de 300 dpi no se sube: se genera en tu aparato cuando Producción la necesita.</p>';
    $('[data-pp="res"]', ov).innerHTML = '<b>' + fmt(compraM, 2) + ' m</b> a comprar · ' + Math.round(Lv.pct) + ' % aprovechado' + (veDinero() && A && !S.orden ? ' · ' + X().mx(A.precio) : '') +
      ' <span class="pp2Badge bien">' + (S.orden ? 'Queda en la orden · no cambia lo cotizado' : 'Se refleja en la cotización') + '</span><br><span class="plSub">' + mat.ancho + ' cm de ancho · ' + copias + ' copias · usas ' + fmt(usadoM, 2) + ' m</span>';
    $('[data-pp="listo"]', ov).disabled = Lv.sinLugar > 0;
    $('[data-pp="listo"]', ov).title = Lv.sinLugar > 0 ? 'Hay piezas sin lugar: arréglalo antes de guardar.' : '';
  }

  /* ---------- modo Hoja ---------- */
  function bloqueHoja() {
    const hj = S.hoja, lista = listaHojas(), sel = hj.sel;
    const campo = (k, rot, paso) => '<label class="pp2Campo"><span>' + rot + '</span><input type="number" inputmode="decimal" min="0" step="' + paso + '" data-pph="' + k + '" value="' + esc(hj[k]) + '"></label>';
    return '<label class="plLbl" for="ppHoja">Hoja</label><select class="pp2Sel" id="ppHoja" data-pph="sel"><option value="">Medida propia</option>' +
      lista.map((t) => '<option value="' + esc(t.id) + '"' + (t.id === sel ? ' selected' : '') + '>' + esc(t.nombre || (t.ancho + ' × ' + t.largo + ' cm')) + '</option>').join('') + '</select>' +
      (lista.length ? '' : '<p class="plSub" style="margin-top:6px">Tu lista de tamaños de hoja está vacía. Escribe la medida de tu hoja aquí abajo; la lista se llena en los parámetros del negocio (tamanosHoja).</p>') +
      '<div class="pp2Campos">' + campo('ancho', 'Ancho (cm)', '0.1') + campo('largo', 'Largo (cm)', '0.1') + campo('margen', 'Margen (cm)', '0.1') + campo('sep', 'Separación (cm)', '0.1') + '</div>' +
      '<p class="plSub">El margen es lo que la impresora no alcanza en cada borde. Todo se acomoda dentro de lo que queda.</p>';
  }
  function cambiaHoja(el) {
    const hj = S.hoja, k = el.dataset.pph;
    if (k === 'sel') {
      hj.sel = el.value; const t = listaHojas().find((x) => x.id === el.value);
      if (t) { hj.ancho = num(t.ancho); hj.largo = num(t.largo); if (t.margen != null) hj.margen = num(t.margen); }
      S.row.pliegoHoja = Object.assign({}, hj); pinta(); return;
    }
    hj[k] = el.value === '' ? '' : Math.max(0, num(el.value)); if (k === 'ancho' || k === 'largo') hj.sel = '';
    S.row.pliegoHoja = Object.assign({}, hj); S.hi = 0; actualizaHoja();
  }
  async function actualizaHoja() {
    if (!ov || !S) return;
    const row = S.row, hj = S.hoja, tok = (S.tok = (S.tok || 0) + 1), kp = $('[data-pp="kpis"]', ov), av = $('[data-pp="aviso"]', ov);
    const fin = (t) => { $('[data-pp="res"]', ov).innerHTML = t; };
    $('[data-pp="listo"]', ov).disabled = false; $('[data-pp="listo"]', ov).title = '';
    if (!hojaValida(hj)) {
      kp.innerHTML = ''; av.className = 'plAviso'; av.innerHTML = '<span>Escribe el ancho y el largo de la hoja (y un margen que deje espacio) para armar el pedido.</span>';
      const cv = $('[data-pp="plano"]', ov); cv.width = cv.height = 0; cv.style.width = cv.style.height = '0';
      $('[data-pp="checks"]', ov).innerHTML = ''; $('[data-pp="mas"]', ov).innerHTML = ''; $('[data-pp="hojas"]', ov).innerHTML = '';
      fin('Falta la medida de la hoja'); return;
    }
    kp.innerHTML = '<div class="plCalc">Calculando el acomodo…</div>'; $('[data-pp="listo"]', ov).disabled = true; $('[data-pp="listo"]', ov).title = 'Calculando…'; S.plan = null;
    const plan = await planHojas(row, hj);
    if (!ov || !S || tok !== S.tok) return;
    S.plan = plan; const mat = plan.mat, hojas = plan.hojas, n = hojas.length;
    pintaDis({ designs: plan.ent.designs, info: plan.ent.info });
    if (S.hi >= n) S.hi = Math.max(0, n - 1);
    const copias = plan.ent.designs.reduce((t, D) => t + D.copies, 0), colocadas = hojas.reduce((t, x) => t + (x.L.placed || []).length, 0);
    const aprov = n ? hojas.reduce((t, x) => t + (x.L.pct || 0), 0) / n : 0, porHoja = n ? (hojas[0].L.placed || []).length : 0;
    kp.innerHTML = '<div class="plKpis">' +
      '<div class="plKpi"><small>Hojas</small><b>' + (plan.sinCupo ? '—' : n) + '</b><span>de ' + fmt(num(hj.ancho), 1) + ' × ' + fmt(num(hj.largo), 1) + ' cm</span></div>' +
      '<div class="plKpi"><small>Copias por hoja</small><b>' + porHoja + '</b><span>en la primera hoja</span></div>' +
      '<div class="plKpi"><small>Aprovechado</small><b>' + (n ? Math.round(aprov) + ' %' : '—') + '</b><span>del área útil</span></div>' +
      '<div class="plKpi"><small>Copias</small><b>' + colocadas + '</b><span>de ' + copias + ' del pedido</span></div></div>';
    const avisos = [];
    if (plan.error) avisos.push(plan.error);
    if (plan.anchas && plan.anchas.length) avisos.push('Hay ' + plan.anchas.length + ' diseño(s) más grande(s) que la hoja útil (' + mat.ancho + ' × ' + mat.largoMax + ' cm).');
    if (plan.sinCupo) avisos.push('Quedan ' + plan.sinCupo + ' copia(s) que no caben en una hoja de esta medida.');
    av.className = avisos.length ? 'plAviso mal' : 'plAviso bien';
    av.innerHTML = '<span>' + (avisos.length ? esc(avisos.join(' ')) + ' <b>No se puede dar por bueno así.</b>' : 'Todo el pedido cabe en ' + n + ' hoja' + (n === 1 ? '' : 's') + '.') + '</span>';
    // hojas (pestañas) y plano de la hoja elegida
    $('[data-pp="hojas"]', ov).innerHTML = n > 1 ? hojas.slice(0, 12).map((x, i) => '<button type="button" class="plBtn' + (i === S.hi ? ' pri' : '') + '" data-pphoja="' + i + '">Hoja ' + (i + 1) + ' · ' + (x.L.placed || []).length + '</button>').join('') + (n > 12 ? '<span class="plSub">+' + (n - 12) + ' más</span>' : '') : '';
    const box = $('[data-pp="box"]', ov), cv = $('[data-pp="plano"]', ov), ancho = Math.max(280, box.clientWidth || 420);
    if (n) {
      const base = Math.max(2.4, Math.min(8, (ancho - 40) / mat.roll)); S.base = base;
      S.geom = I.dibujaPlano(cv, { Lv: hojas[S.hi].L, mat, info: plan.ent.info, designs: plan.ent.designs }, row, ancho, { pxcm: base * S.zoom });
    } else { cv.width = cv.height = 0; cv.style.width = cv.style.height = '0'; }
    const sinArte = plan.ent.designs.filter((D) => plan.ent.info[D.uid] && plan.ent.info[D.uid].sinArte).length;
    const bajas = plan.ent.designs.filter((D) => { const i = plan.ent.info[D.uid]; return i && !i.sinArte && !i.fallo && M.nitidez({ px: i.pxW }, D.w, D.h).nivel === 'bajo'; }).length;
    const checks = [[!plan.sinCupo && !plan.error, 'Todas las copias caben en la medida de hoja'], [true, 'Ninguna copia se sale del margen ni se encima con otra (' + fmt(hojas[0] ? hojas[0].L.sep : num(hj.sep), 1) + ' cm de separación)'],
      [sinArte === 0, sinArte ? sinArte + ' ubicación(es) sin diseño: se acomodan como rectángulo' : 'Todas las ubicaciones tienen su diseño'], [bajas === 0, bajas ? bajas + ' diseño(s) con poca resolución' : 'Los diseños tienen resolución suficiente']];
    const pend = checks.filter((c) => !c[0]).length, lista = '<ul class="pp2Checks">' + checks.map((c) => '<li class="' + (c[0] ? 'ok' : 'no') + '"><i aria-hidden="true">' + (c[0] ? '✓' : '!') + '</i>' + esc(c[1]) + '</li>').join('') + '</ul>';
    $('[data-pp="checks"]', ov).innerHTML = '<div class="pp2MiniT"><b>Antes de descargar</b><span class="pp2Badge ' + (pend ? 'aviso' : 'bien') + '">' + (pend ? pend + ' por revisar' : 'Todo en orden') + '</span></div>' + lista;
    $('[data-pp="mas"]', ov).innerHTML = lista + '<p class="plSub">Por hoja: ' + hojas.map((x, i) => (i + 1) + '→' + (x.L.placed || []).length).slice(0, 12).join(' · ') + '. Cada hoja se arma sola con lo que falta de la anterior.</p>' +
      '<p class="plSub">Importante: el modo Hoja es un plan de armado. Todavía no cambia el precio de la cotización; eso llega con Cotizar hoja. La medida de hoja se guarda con la cotización.</p>';
    fin('<b>' + (plan.sinCupo ? 'No cabe todo' : n + ' hoja' + (n === 1 ? '' : 's')) + '</b> · ' + porHoja + ' copias por hoja · ' + (n ? Math.round(aprov) + ' % aprovechado' : '') + ' <span class="pp2Badge aviso">Sólo plan: no cambia el precio</span><br><span class="plSub">' + fmt(num(hj.ancho), 1) + ' × ' + fmt(num(hj.largo), 1) + ' cm · margen ' + fmt(num(hj.margen), 1) + ' cm · ' + copias + ' copias</span>');
    $('[data-pp="listo"]', ov).disabled = !!(plan.sinCupo || plan.error);
    $('[data-pp="listo"]', ov).title = (plan.sinCupo || plan.error) ? 'Hay copias que no caben: cambia la medida de la hoja o los diseños.' : '';
  }

  /* ---------- eventos ---------- */
  function alClic(e) {
    if (!S) return;
    const b = e.target.closest('button'); if (!b) return;
    const row = S.row;
    if (b.dataset.pp === 'cerrar') cierra();
    else if (b.dataset.pp === 'listo') {
      if (!S.onGuardar) { cierra(); return; }
      b.disabled = true;
      Promise.resolve(S.onGuardar(row, S.h)).then((r) => { if (r === false) { if (b.isConnected) b.disabled = false; } else cierra(); }, () => { if (b.isConnected) b.disabled = false; });
    }
    else if (b.dataset.pp === 'rollo' || b.dataset.pp === 'hoja') { if (S.modo !== b.dataset.pp) { S.modo = b.dataset.pp; S.hi = 0; pinta(); } }
    else if (b.dataset.pphoja) { S.hi = +b.dataset.pphoja; actualizaHoja(); }
    else if (b.dataset.pp === 'deshacer') deshace();
    else if (b.dataset.pp === 'rehacer') rehace();
    else if (b.dataset.pp === 'soltar') cambia((r) => { r.pliegoPins = {}; });
    else if (b.dataset.pp === 'zmas') { S.zoom = Math.min(3, Math.round((S.zoom + 0.5) * 10) / 10); actualiza(); }
    else if (b.dataset.pp === 'zmenos') { S.zoom = Math.max(0.5, Math.round((S.zoom - 0.5) * 10) / 10); actualiza(); }
    else if (b.dataset.ppmodo) cambia((r) => { r.pliegoModo = b.dataset.ppmodo; });
    else if (b.dataset.ppgiro) cambia((r) => { r.giro = b.dataset.ppgiro; r.pliegoPins = {}; });
    else if (b.dataset.ppsube) X().sube(b.dataset.ppsube, () => { I.hechos.delete(row.id); I.avisa(row); pinta(); });
    else if (b.dataset.ppquita) { X().quita(b.dataset.ppquita); I.hechos.delete(row.id); I.avisa(row); pinta(); }
  }
  function alCambio(e) {
    if (!S) return;
    if (e.target.matches('[data-pph]')) cambiaHoja(e.target);
    else if (e.target.matches('[data-ppmerma]')) cambia((r) => { r.cobraMerma = e.target.checked; });
    else if (e.target.matches('[data-pp="mat"]')) cambia((r) => { r.servicioId = e.target.value; r.pliegoPins = {}; });
  }

  /* arrastrar una copia: se acomoda donde la sueltes y el resto se acomoda alrededor */
  function cmDe(e) { const cv = $('[data-pp="plano"]', ov), r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left - S.geom.ox) / S.geom.pxcm, y: (e.clientY - r.top - S.geom.oy) / S.geom.pxcm }; }
  function masc(p) {
    const uid = String(p.key).split(':')[0], k = uid + '|' + p.wcm + '|' + p.hcm + '|' + p.r;
    if (!S.masc.has(k)) { const info = S.h.info[uid]; S.masc.set(k, M.siluetaCruda({ id: info.id, alfa: info.alfa }, p.wcm, p.hcm, p.r, (S.row.pliegoModo || 'sil') === 'rect')); }
    return S.masc.get(k);
  }
  function alBajar(e) {
    if (!S || S.modo === 'hoja' || !S.h || !S.geom || e.target.getAttribute('data-pp') !== 'plano' || e.button > 0) return;
    const c = cmDe(e), mat = S.h.mat, cell = M.CELL, Lv = S.h.Lv;
    for (let i = Lv.placed.length - 1; i >= 0; i--) {
      const p = Lv.placed[i], q = M.posCm(mat, p), px0 = q.x, py0 = q.y, m = masc(p);
      const gx = Math.floor((c.x - px0) / cell), gy = Math.floor((c.y - py0) / cell);
      if (gx >= 0 && gy >= 0 && gx < m.w && gy < m.h && m.occ[gy * m.w + gx]) {
        drag = { p, px0, py0, dx: c.x - px0, dy: c.y - py0, movido: false, id: e.pointerId };
        e.target.setPointerCapture && e.target.setPointerCapture(e.pointerId); e.preventDefault(); return;
      }
    }
  }
  function alMover(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const c = cmDe(e); drag.movido = true; drag.cx = c.x - drag.dx; drag.cy = c.y - drag.dy;
    const row = S.row;
    I.dibujaPlano($('[data-pp="plano"]', ov), S.h, row, 0, { pxcm: S.geom.pxcm, oculta: drag.p.key, fantasma: { p: drag.p, cx: drag.cx, cy: drag.cy } });
  }
  async function alSoltar(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    const row = S.row, h = S.h, mat = h.mat, cell = M.CELL;
    if (!d.movido) return;
    const nx = Math.round((d.cx - mat.orilla) / cell) - d.p.k, ny = Math.round((d.cy - mat.orilla) / cell) - d.p.k;
    const pins = Object.assign({}, row.pliegoPins || {}); pins[d.p.key] = { x: nx, y: ny, r: d.p.r };
    // se prueba aparte: si se encima, se sale o alarga el pliego, todo queda como estaba
    const ent = await I.armaEntrada(row); ent.st.pins = pins;
    const r = await I.corre('layout', ent.st, ent.mat, { limiteMs: 6000, maxPiezas: 2000 });
    const base = h.Lv;
    let motivo = '';
    if (!r.ok || r.L.sinPliego) motivo = 'no se pudo calcular';
    else if (r.L.pinsFallidos) motivo = 'se encima con otra copia o se sale del rollo';
    else if (r.L.sinLugar) motivo = 'ya no cabe todo';
    else if (r.L.usedCm > base.usedCm + M.CELL + 1e-9) motivo = 'alargaría el pliego';
    if (motivo) { S.aviso = 'No se movió: ' + motivo + '.'; setTimeout(() => { if (S) { S.aviso = ''; actualiza(); } }, 4000); toast('No se movió: ' + motivo + '.'); await actualiza(); return; }
    S.aviso = ''; cambia((rw) => { rw.pliegoPins = pins; });
  }

  NP.abrePrePress = abre; NP.cierraPrePress = () => cierra();
  NP._pp = { get estado() { return S; } };
})(typeof self !== 'undefined' ? self : this);
