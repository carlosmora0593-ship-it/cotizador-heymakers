/* Nuvoor · Armador de pliegos · la pantalla (Cotizar, rollo).
   La página le pasa lo que sabe con NuvoorPliego.config({...}); aquí sólo vive la mini herramienta:
   ficha por ubicación, «Por silueta / Rectángulos», giro, reporte, «Cobrar el espacio desperdiciado»,
   «caben N más» y el plano. El acomodo lo hace pliego-motor.js dentro de un Worker (pliego-worker.js).
   Sólo funciona con el interruptor del negocio P.pliegoSilueta; apagado, esta pieza ni se nota. */
(function (root) {
  'use strict';
  const M = root.PliegoMotor;
  let X = null;                         // lo que la página nos presta
  const cacheAlfa = new Map();          // arte -> Promise<{id, alfa, fx, fy, canvas, sinArte}>
  const hechos = new Map();             // row.id -> {key, Lv, info, designs}
  const enCurso = new Map();            // row.id -> key que se está calculando
  const vistos = new Map();             // row.id -> último key pintado en el panel
  let worker = null, seq = 0, tVigila = 0, tProx = 0;
  const pend = new Map();

  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = (v, d) => { const n = parseFloat(v); return isFinite(n) ? n : (d || 0); };
  const fmt = (n, d) => Number(n || 0).toLocaleString('es-MX', { minimumFractionDigits: d == null ? 0 : d, maximumFractionDigits: d == null ? 0 : d });

  function config(ctx) { X = ctx; }
  const activo = () => !!(X && M && X.P().pliegoSilueta);

  /* ---------- Worker (con tope de tiempo); si no hay Worker, se calcula aquí con tope más corto ---------- */
  function getWorker() {
    if (worker !== null) return worker || null;
    try {
      worker = new Worker('pliego-worker.js');
      worker.onmessage = (e) => { const p = pend.get(e.data.id); if (p) { pend.delete(e.data.id); p(e.data); } };
      worker.onerror = () => { worker = false; pend.forEach((p, id) => p({ id, ok: false, error: 'worker' })); pend.clear(); };
    } catch (err) { worker = false; }
    return worker || null;
  }
  function corre(op, st, mat, o) {
    return new Promise((ok) => {
      const w = getWorker(), id = ++seq;
      const sal = (r) => ok(r);
      if (w) {
        // el Worker nunca debe colgar la pantalla: si no contesta en 9 s se rinde
        const t = setTimeout(() => { if (pend.delete(id)) sal({ ok: false, error: 'tiempo' }); }, 9000);
        pend.set(id, (r) => { clearTimeout(t); sal(r); });
        w.postMessage({ id, op, st, mat, o });
      } else {
        setTimeout(() => {
          try {
            st.designs.forEach((D) => { D.d = D.d || { id: D.dsId, alfa: D.alfa }; });
            const o2 = Object.assign({}, o, { limiteMs: Math.min((o && o.limiteMs) || 2500, 2500) });
            if (op === 'layout') sal({ id, ok: true, L: M.liviano(M.computeLayout(st, mat, o2)) });
            else { const L = M.computeLayout(st, mat, Object.assign({ soloSil: true }, o2)); const n = {}; st.designs.forEach((D) => { n[D.uid] = M.cabenMas(L, D); }); sal({ id, ok: true, n }); }
          } catch (err) { sal({ id, ok: false, error: String(err && err.message || err) }); }
        }, 0);
      }
    });
  }

  /* ---------- el arte de cada ubicación, como transparencia (alfa) ---------- */
  const RECT = { id: 'rect', alfa: { w: 8, h: 8, datos: new Uint8Array(64).fill(255) }, fx: 1, fy: 1, canvas: null, sinArte: true };
  function alfaDe(app) {
    const art = app && app.art;
    if (!art || art.cerrado || (art.tipo || '').indexOf('image') !== 0 || !art.url) return Promise.resolve(RECT);   // un CDR o un bordado no se puede ver: va su rectángulo
    const k = String(art.id || art.url);
    if (cacheAlfa.has(k)) return cacheAlfa.get(k);
    const p = (async () => {
      try {
        const blob = await (await fetch(art.url)).blob(), bmp = await createImageBitmap(blob);
        const MAX = 240, esc1 = Math.min(1, MAX / Math.max(bmp.width, bmp.height));
        const w = Math.max(1, Math.round(bmp.width * esc1)), h = Math.max(1, Math.round(bmp.height * esc1));
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0, w, h);
        const px = g.getImageData(0, 0, w, h).data, datos = new Uint8Array(w * h);
        for (let i = 0; i < w * h; i++) datos[i] = px[i * 4 + 3];
        const rc = M.recortaAlfa({ w, h, datos });
        if (rc.vacio) return Object.assign({}, RECT, { id: k });
        // el recorte también se aplica a la imagen que se dibuja en el plano
        const cv = document.createElement('canvas');
        let ax = 0, ay = 0; { let mx = w, my = h; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (datos[y * w + x] >= 24) { if (x < mx) mx = x; if (y < my) my = y; } ax = mx; ay = my; }
        cv.width = rc.alfa.w; cv.height = rc.alfa.h; cv.getContext('2d').drawImage(c, ax, ay, rc.alfa.w, rc.alfa.h, 0, 0, rc.alfa.w, rc.alfa.h);
        return { id: k, alfa: rc.alfa, fx: rc.fx, fy: rc.fy, canvas: cv, sinArte: false, pxW: bmp.width * rc.fx,
          crop: { x: ax / w, y: ay / h, w: rc.alfa.w / w, h: rc.alfa.h / h } };   // qué parte del arte se imprime (para bajarlo a 300 dpi)
      } catch (err) { return Object.assign({}, RECT, { id: k, fallo: true }); }
    })();
    cacheAlfa.set(k, p); return p;
  }
  /* El pliego de Diseño se arma sobre una COPIA del renglón (row._g = la orden): lo cotizado no se toca. */
  const cotDe = (row) => (row && row._g) || X.cot();
  const avisa = (row) => { if (!(row && row._g) && X.alCambiar) X.alCambiar(); };
  const arteSig = (row) => X.piezas(row).map((pz) => { const a = pz.appId && cotDe(row).apps.find((x) => x.id === pz.appId); return a && a.art ? String(a.art.id || a.art.url || '') : ''; }).join('|');

  /* ---------- armar lo que lee el motor ---------- */
  function filasConPliego(c) {
    if (!activo()) return [];
    const cot = c || X.cot();
    if (cot.modo !== 'articulo' || !Array.isArray(cot.armado)) return [];
    return cot.armado.filter((r) => !r.principal && X.svc(r.servicioId) && X.piezas(r).some((p) => num(p.ancho) > 0 && num(p.alto) > 0 && num(p.cant) > 0));
  }
  const pinsSig = (row) => { const k = Object.keys(row.pliegoPins || {}).sort(); return k.length ? k.map((x) => x + '=' + row.pliegoPins[x].x + ',' + row.pliegoPins[x].y + ',' + row.pliegoPins[x].r).join(';') : ''; };
  const claveDe = (row) => { const s = X.svc(row.servicioId); return s ? [X.huella(row, s), row.pliegoModo || 'sil', row.giro === 'h' ? 'h' : 'a', arteSig(row), pinsSig(row)].join('§') : ''; };
  async function armaEntrada(row) {
    const s = X.svc(row.servicioId), mat = M.matDeCatalogo(s), cot = cotDe(row), designs = [], info = {};
    for (const pz of X.piezas(row)) {
      if (!(num(pz.ancho) > 0 && num(pz.alto) > 0 && num(pz.cant) > 0)) continue;
      const app = pz.appId ? cot.apps.find((a) => a.id === pz.appId) : null, al = await alfaDe(app);
      designs.push({ uid: pz.id, dsId: al.id, alfa: al.alfa, w: num(pz.ancho) * al.fx, h: num(pz.alto) * al.fy, copies: Math.max(1, Math.round(num(pz.cant))), rot: true,
        app: app ? app.id : '', etiqueta: pz.etiqueta || (app && app.ubic) || 'Medida' });
      info[pz.id] = al;
    }
    return { mat, designs, info, st: { designs: designs.map(({ app, etiqueta, ...D }) => D), pins: row.pliegoPins || {}, ord: { t: 'a' }, modo: 'sil', cobraMerma: row.cobraMerma !== false, rot: row.giro !== 'h' } };
  }
  /* Calcula (una vez por clave), guarda el pliego en el renglón y avisa a la página. Siempre devuelve algo. */
  async function calcula(row) {
    const key = claveDe(row); if (!key) return null;
    const h = hechos.get(row.id); if (h && h.key === key) return h;
    if (enCurso.get(row.id) === key) return enCurso.get(row.id + '#p');
    enCurso.set(row.id, key);
    const prom = (async () => {
      const ent = await armaEntrada(row);
      const r = await corre('layout', ent.st, ent.mat, { limiteMs: 6000, maxPiezas: 2000 });
      if (claveDe(row) !== key) { enCurso.delete(row.id); enCurso.delete(row.id + '#p'); return null; }   // mientras tanto cambió: otro cálculo lo alcanzará
      const Lv = r.ok ? r.L : { sinPliego: true, fallback: { motivo: 'error', aviso: 'No se pudo armar el pliego (' + (r.error || 'error') + '). Se cotiza por rectángulos, como siempre.' } };
      const s = X.svc(row.servicioId), huella = X.huella(row, s);
      const guard = (row.pliegoModo === 'rect' || Lv.sinPliego) ? null : M.paraGuardar(Lv, huella);
      const nuevo = guard ? Object.assign(guard, { arte: arteSig(row), pins: pinsSig(row), ahorraCm: Math.round((Lv.ahorroCm || 0) * 100) / 100 })
        : { usadoCm: 0, sinLugar: Lv.sinLugar || 0, huella, modo: row.pliegoModo || 'sil', arte: arteSig(row), pins: pinsSig(row), desactualizado: false };
      const cambio = JSON.stringify(nuevo) !== JSON.stringify(row.pliego || null);
      row.pliego = nuevo;
      const res = { key, Lv, info: ent.info, designs: ent.designs, mat: ent.mat };
      hechos.set(row.id, res); enCurso.delete(row.id); enCurso.delete(row.id + '#p');
      if (cambio) avisa(row);
      return res;
    })();
    enCurso.set(row.id + '#p', prom);
    return prom;
  }

  /* La página nos avisa cada vez que se arma de nuevo: aquí se recalculan, sin prisa, los pliegos vencidos. */
  function vigila() {
    if (!X) return;
    if (!activo()) { pintaTarjeta(); return; }
    clearTimeout(tVigila);
    tVigila = setTimeout(async () => {
      const filas = filasConPliego();
      for (const row of filas) {
        const key = claveDe(row), h = hechos.get(row.id);
        const vigente = row.pliego && row.pliego.huella === X.huella(row, X.svc(row.servicioId)) && row.pliego.arte === arteSig(row) && (row.pliego.pins || '') === pinsSig(row) && (row.pliego.modo || 'sil') === (row.pliegoModo || 'sil');
        if (h && h.key === key && vigente) continue;
        if (!h && vigente) continue;                       // venía guardado y sigue vigente: no hace falta recalcular al abrir
        await calcula(row);
      }
      pintaTarjeta();
    }, 280);
    pintaTarjeta();
  }

  /* ---------- el plano ---------- */
  function dibujaPlano(cv, h, row, ancho, opc) {
    opc = opc || {};
    const Lv = h.Lv, mat = h.mat, cs = getComputedStyle(cv);
    const col = (n, d) => (cs.getPropertyValue(n) || '').trim() || d;
    const line = col('--line', '#cbd5e1'), ink3 = col('--ink-3', '#64748b'),
      acc = col('--accent', '#4458a4'), accS = col('--accent-soft', '#e0e7ff'), warnS = col('--warn-soft', '#fef3c7');
    const rul = 24, pxcm = opc.pxcm || Math.max(2.4, Math.min(5.2, (ancho - rul - 12) / mat.roll)), hoja = !!mat.hoja,
      largo = hoja ? mat.rollLargo : Math.max(Lv.buyCm || 0, (Lv.usedCm || 0) + 2 * mat.orilla, 30) + 4;
    const W = Math.round(rul + mat.roll * pxcm + 6), H = Math.round(largo * pxcm + 18), dpr = Math.min(2, root.devicePixelRatio || 1);
    cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const ox = rul, oy = 12;
    g.fillStyle = '#ffffff'; g.fillRect(ox, oy, mat.roll * pxcm, largo * pxcm);   // la película se ve sobre blanco en día y en oscuro: así se lee cualquier color de diseño
    // lo que se paga y no se usa
    const usedEnd = (Lv.usedCm + 2 * mat.orilla) * pxcm, buyEnd = hoja ? 0 : (Lv.buyCm || 0) * pxcm;
    if (buyEnd > usedEnd) { g.fillStyle = warnS; g.fillRect(ox, oy + usedEnd, mat.roll * pxcm, buyEnd - usedEnd); }
    // orillas
    g.fillStyle = '#e9edf3'; g.fillRect(ox, oy, mat.orilla * pxcm, largo * pxcm); g.fillRect(ox + (mat.roll - mat.orilla) * pxcm, oy, mat.orilla * pxcm, largo * pxcm);
    if (hoja) { g.fillRect(ox, oy, mat.roll * pxcm, mat.orilla * pxcm); g.fillRect(ox, oy + (largo - mat.orilla) * pxcm, mat.roll * pxcm, mat.orilla * pxcm); }
    g.strokeStyle = line; g.lineWidth = 1; g.strokeRect(ox + .5, oy + .5, mat.roll * pxcm, largo * pxcm);
    // piezas
    const cell = M.CELL;
    const dibujaP = (p, x, y, alfa, fija) => {
      const uid = String(p.key).split(':')[0], info = h.info[uid], r = p.r % 4, rw = (r % 2 ? p.hcm : p.wcm), rh = (r % 2 ? p.wcm : p.hcm);
      g.save(); g.globalAlpha = alfa;
      if (info && info.canvas) {
        const tr = [[0, 0], [rw, 0], [rw, rh], [0, rh]][r];
        g.translate(x + tr[0] * pxcm, y + tr[1] * pxcm); g.rotate(r * Math.PI / 2);
        g.drawImage(info.canvas, 0, 0, p.wcm * pxcm, p.hcm * pxcm);
      } else {
        g.fillStyle = accS; g.strokeStyle = acc; g.lineWidth = 1;
        g.beginPath(); g.rect(x + .5, y + .5, rw * pxcm - 1, rh * pxcm - 1); g.fill(); g.stroke();
      }
      g.restore();
      if (fija) { g.save(); g.strokeStyle = acc; g.lineWidth = 1.5; g.setLineDash([4, 3]); g.strokeRect(x - 1.5, y - 1.5, rw * pxcm + 3, rh * pxcm + 3); g.restore(); }
    };
    (Lv.placed || []).forEach((p) => {
      if (opc.oculta && opc.oculta === p.key) return;
      const q = M.posCm(mat, p); dibujaP(p, ox + q.x * pxcm, oy + q.y * pxcm, 1, p.pinned && !p.auto);
    });
    if (opc.fantasma) dibujaP(opc.fantasma.p, ox + opc.fantasma.cx * pxcm, oy + opc.fantasma.cy * pxcm, .75, true);
    // línea de lo comprado + regla
    if (!hoja) { g.strokeStyle = acc; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(ox, oy + buyEnd + .5); g.lineTo(ox + mat.roll * pxcm, oy + buyEnd + .5); g.stroke(); g.setLineDash([]); }
    g.fillStyle = ink3; g.font = '10px system-ui,-apple-system,Segoe UI,sans-serif'; g.textAlign = 'right'; g.textBaseline = 'middle';
    for (let c = 0; c <= largo; c += 10) { const yy = oy + c * pxcm; g.fillRect(ox - 6, yy, 5, 1); if (c) g.fillText(String(c), ox - 8, yy); }
    g.textAlign = 'center'; g.textBaseline = 'bottom';
    for (let c = 0; c <= mat.roll; c += 10) { const xx = ox + c * pxcm; g.fillRect(xx, oy - 5, 1, 4); g.fillText(String(c), xx, oy - 5); }
    return { pxcm, ox, oy, W, H };
  }

  /* ---------- el panel del cajón ---------- */
  function resumenNum(row) {
    const A = X.armadoDe(row);
    if (!A || A.error) return null;
    return A;
  }
  function pinta(host, row) {
    if (!host || !activo()) return;
    const ve = !!X.veDinero();
    host.innerHTML =
      '<div class="pl" data-plrow="' + esc(row.id) + '">' +
      '<span class="plEtiq">Nuvoor Pre-Press · armado del material</span>' +
      '<p class="plSub">Cómo se acomodan las ubicaciones en la película. Es el mismo armado que se abre en Pre-Press.</p>' +
      '<div><span class="plLbl">Medidas · ligadas a las aplicaciones</span><div class="plMeds" data-pl="meds"></div></div>' +
      '<div class="plCtl">' +
      '<div><span class="plLbl">Acomodo</span><div class="plSeg" role="group" aria-label="Cómo acomodar"><button type="button" data-plmodo="sil">Por silueta</button><button type="button" data-plmodo="rect">Rectángulos</button></div></div>' +
      '<div><span class="plLbl">Giro</span><div class="plSeg" role="group" aria-label="Giro de las piezas"><button type="button" data-plgiro="auto">Máximo</button><button type="button" data-plgiro="h">Sin girar</button></div></div>' +
      '</div>' +
      '<div data-pl="kpis"></div>' +
      '<label class="plSw"><input type="checkbox" data-plmerma> <span>Cobrar el espacio desperdiciado</span></label>' +
      '<div class="plAviso" data-pl="aviso" aria-live="polite"></div>' +
      '<div class="plAviso" data-pl="caben" aria-live="polite"></div>' +
      '<div><span class="plLbl">Plano · así se corta la película</span><div class="plBox" data-pl="box"><canvas data-pl="plano" aria-label="Plano del material"></canvas></div></div>' +
      '<div class="plPie"><button type="button" class="plBtn" data-plpre>Abrir en Pre-Press ↗</button><button type="button" class="plBtn pri" data-cerrarArmado>Listo</button></div>' +
      '</div>';
    host.__ve = ve;
    host.onclick = (e) => alClic(host, row, e);
    host.onchange = (e) => alCambio(host, row, e);
    refresca(host, row);
  }
  async function refresca(host, row) {
    const raiz = $('.pl', host); if (!raiz) return;
    const modo = row.pliegoModo || 'sil', giro = row.giro === 'h' ? 'h' : 'auto';
    raiz.querySelectorAll('[data-plmodo]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.plmodo === modo)));
    raiz.querySelectorAll('[data-plgiro]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.plgiro === giro)));
    $('[data-plmerma]', raiz).checked = row.cobraMerma !== false;
    const cot = X.cot(), meds = $('[data-pl="meds"]', raiz);
    meds.innerHTML = X.piezas(row).filter((p) => num(p.ancho) > 0).map((p) => {
      const a = p.appId && cot.apps.find((x) => x.id === p.appId);
      const ancha = num(p.ancho) > 0 && Math.min(num(p.ancho), num(p.alto)) > (X.svc(row.servicioId) ? num(X.svc(row.servicioId).ancho) - 2 * num(X.svc(row.servicioId).orilla) : 1e9);
      return '<span class="plChip' + (ancha ? ' mal' : '') + '">' + esc(p.etiqueta || (a && a.ubic) || 'Medida') + ' · ' + fmt(num(p.ancho), 1) + ' × ' + fmt(num(p.alto), 1) + ' cm · ×' + fmt(num(p.cant)) +
        (a ? ' <button type="button" class="plBtn" style="min-height:26px;padding:2px 9px;font-size:12px" data-plsube="' + esc(a.id) + '">' + (a.art ? 'Reemplazar' : 'Subir diseño') + '</button>' +
          (a.art ? ' <button type="button" class="plBtn" style="min-height:26px;padding:2px 9px;font-size:12px" data-plquita="' + esc(a.id) + '" title="Quitar el diseño: se acomoda como rectángulo">Quitar</button>' : '') : '') + '</span>';
    }).join('');
    const kp = $('[data-pl="kpis"]', raiz), av = $('[data-pl="aviso"]', raiz), cb = $('[data-pl="caben"]', raiz), cv = $('[data-pl="plano"]', raiz);
    kp.innerHTML = '<div class="plCalc">Calculando el acomodo…</div>'; av.innerHTML = ''; cb.innerHTML = '';
    const sigLocal = claveDe(row); vistos.set(row.id, sigLocal);
    const h = await calcula(row);
    if (!h || vistos.get(row.id) !== sigLocal || !host.isConnected) return;
    const Lv = h.Lv, A = resumenNum(row), mat = h.mat, ve = !!X.veDinero();
    if (Lv.sinPliego) {
      kp.innerHTML = ''; av.className = 'plAviso mal'; av.textContent = (Lv.fallback && Lv.fallback.aviso) || 'No se pudo armar el pliego.';
      cv.width = cv.height = 0; return;
    }
    const hay = (Lv.placed || []).length > 0;
    const usadoM = (Lv.usedCm + 2 * mat.orilla) / 100, compraM = A ? A.largoPagadoCm / 100 : (Lv.buyCm || 0) / 100;
    const merma = Math.max(0, 100 - Lv.pct);
    const antes = X.armadoDe(Object.assign({}, row, { pliego: null })), ahorra = (A && antes && !antes.error) ? Math.max(0, antes.largoPagadoCm - A.largoPagadoCm) / 100 : 0;   // contra el armado de siempre
    kp.innerHTML = '<div class="plKpis">' +
      '<div class="plKpi"><small>Película</small><b>' + (hay ? fmt(compraM, 2) + ' m' : '—') + '</b><span>usas ' + fmt(usadoM, 2) + ' m</span></div>' +
      '<div class="plKpi"><small>Aprovechado</small><b>' + (hay ? Math.round(Lv.pct) + ' %' : '—') + '</b><span>' + Math.round(merma) + ' % de merma</span></div>' +
      '<div class="plKpi' + (ahorra > 0 ? ' bien' : '') + '"><small>Ahorras</small><b>' + fmt(ahorra, 2) + ' m</b><span>vs el armado de siempre</span></div></div>' +
      '<div class="plCobra" style="margin-top:8px"><span>' + (row.cobraMerma !== false ? 'Se cobra lo que compras' : 'Se cobra sólo lo que usas') + '</span><b>' +
      (A ? fmt(A.unidades, 2) + ' ' + esc(X.abrev(A.unidad)) + (ve ? ' · ' + X.mx(A.precio) : '') : '—') + '</b></div>';
    const avisos = [];
    if (Lv.aviso) avisos.push(Lv.aviso);
    if (Lv.fallback && Lv.fallback.aviso) avisos.push(Lv.fallback.aviso);
    if ((Lv.sinLugar || 0) > 0 || (row.pliego && row.pliego.sinLugar > 0)) { av.className = 'plAviso mal'; av.innerHTML = '<span>' + esc(avisos.join(' ') || 'Hay piezas sin lugar en el rollo.') + ' <b>Este pliego no se usa para cobrar</b> hasta que todo quepa.</span>'; }
    else if (avisos.length) { av.className = 'plAviso'; av.innerHTML = '<span>' + esc(avisos.join(' ')) + '</span>'; }
    else if (row.pliego && row.pliego.usadoCm > 0 && !(A && A.armadoReal)) { av.className = 'plAviso'; av.innerHTML = '<span>Este armado quedó más largo que el de siempre, así que se cotiza con el de siempre.</span>'; }
    else if (A && A.armadoReal) { av.className = 'plAviso bien'; av.innerHTML = '<span>Armado real (pliego): el largo de la cotización sale de este acomodo.</span>'; }
    else av.className = 'plAviso';
    dibujaPlano(cv, h, row, Math.max(240, $('[data-pl="box"]', raiz).clientWidth || 360));
    caben(host, row, h, cb, sigLocal);
  }
  /* «caben N más»: cuántas piezas más del pedido caben en lo que ya compras (con tope de tiempo en cada intento). */
  async function caben(host, row, h, el, sig) {
    if (!(h.Lv.placed || []).length || h.Lv.sinLugar) return;
    el.className = 'plAviso'; el.innerHTML = '<span class="plCalc">Calculando cuántas piezas más caben…</span>';
    const q0 = Math.max(1, ...h.designs.filter((D) => D.app).map((D) => D.copies)), buy = h.Lv.buyCm; let mejor = q0;
    for (let k = q0 + 1; k <= q0 + 16; k++) {
      if (vistos.get(row.id) !== sig || !host.isConnected) return;
      const st = Object.assign({}, h.mat && {}, { designs: h.designs.map(({ app, etiqueta, ...D }) => (app ? Object.assign({}, D, { copies: D.copies - q0 + k }) : D)), pins: {}, ord: { t: 'a' }, modo: 'sil', cobraMerma: true, rot: row.giro !== 'h' });
      const r = await corre('layout', st, h.mat, { limiteMs: 1200, maxPiezas: 2000 });
      if (!r.ok || r.L.sinPliego || r.L.agotado || r.L.sinLugar || r.L.buyCm > buy + 1e-6) break;
      mejor = k;
    }
    if (vistos.get(row.id) !== sig || !host.isConnected) return;
    el.className = 'plAviso ' + (mejor > q0 ? '' : 'bien');
    el.innerHTML = mejor > q0 ? '<span>Con la misma película caben <b>' + (mejor - q0) + '</b> pieza' + (mejor - q0 > 1 ? 's' : '') + ' más del pedido (hasta ' + mejor + ').</span>'
      : '<span>El material ya está bien aprovechado: una pieza más pide más película.</span>';
  }
  function alClic(host, row, e) {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.plmodo) { if (b.dataset.plmodo !== (row.pliegoModo || 'sil')) { row.pliegoModo = b.dataset.plmodo; cambioDeFondo(host, row); } }
    else if (b.dataset.plgiro) { if (b.dataset.plgiro !== (row.giro === 'h' ? 'h' : 'auto')) { row.giro = b.dataset.plgiro; cambioDeFondo(host, row); } }
    else if (b.dataset.plsube) X.sube(b.dataset.plsube, () => cambioDeFondo(host, row));
    else if (b.dataset.plquita) { X.quita(b.dataset.plquita); cambioDeFondo(host, row); }
    else if (b.hasAttribute('data-plpre')) { if (root.NuvoorPliego.abrePrePress) root.NuvoorPliego.abrePrePress('rollo', row, { desde: 'cotizar' }); }
  }
  function alCambio(host, row, e) {
    if (e.target.matches('[data-plmerma]')) { row.cobraMerma = e.target.checked; X.alCambiar && X.alCambiar(); refresca(host, row); }
  }
  function cambioDeFondo(host, row) { hechos.delete(row.id); X.alCambiar && X.alCambiar(); refresca(host, row); pintaTarjeta(); }

  /* ---------- la hoja del artículo (Artículos personalizados › Playeras…): el mismo armado por silueta, antes de «Usar este artículo» ----------
     Las filas son de una copia temporal de la cotización (row._g). Lo que se ajusta aquí se guarda en SVV.ajustes y, ya calculado, en SVV.plCache. */
  const AJ = ['pliegoModo', 'giro', 'cobraMerma', 'pliegoPins'];
  let hojaN = 0;
  function hojaPrepara(row, q, S) {   // antes de cotizar la copia: ids propios, ajustes de la hoja y, si ya estaba calculado, el pliego
    Object.defineProperty(row, '_g', { value: q, enumerable: false, configurable: true }); Object.defineProperty(row, '_hoja', { value: true, enumerable: false, configurable: true });
    const aj = (S.ajustes || {})[row.servicioId]; if (aj) AJ.forEach((k) => { if (aj[k] !== undefined) row[k] = JSON.parse(JSON.stringify(aj[k])); });
    const c = (S.plCache || {})[row.servicioId], key = claveDe(row);
    if (c && c.key === key) { row.pliego = JSON.parse(JSON.stringify(c.pliego)); return true; }
    return false;
  }
  function hojaGuardaAjustes(row, S) { S.ajustes = S.ajustes || {}; const aj = S.ajustes[row.servicioId] = S.ajustes[row.servicioId] || {}; AJ.forEach((k) => { if (row[k] !== undefined) aj[k] = JSON.parse(JSON.stringify(row[k])); else delete aj[k]; }); }
  async function hojaArmado(host, row, S, viejo, onCambio) {
    if (!host) return;
    const tk = host.__tk = ++hojaN, abierto = !!host.__panel;
    if (host.__antes) { hechos.delete(host.__antes); }
    row.id = 'hoja-' + row.servicioId + '-' + tk; host.__antes = row.id;
    const key = claveDe(row), c = (S.plCache || {})[row.servicioId];
    let h = c && c.key === key ? c.h : null;
    if (h) hechos.set(row.id, h);
    else {
      host.innerHTML = '<div class="plCalc">Calculando el armado…</div>';
      try { h = await calcula(row); } catch (e) { h = null; }
      if (host.__tk !== tk) return;
      if (h && !h.Lv.sinPliego && row.pliego) { S.plCache = S.plCache || {}; S.plCache[row.servicioId] = { key, h, pliego: JSON.parse(JSON.stringify(row.pliego)) }; if (onCambio) onCambio(); return; }   // ya con el pliego, la hoja se repinta con el precio real
    }
    const A = h && !h.Lv.sinPliego ? X.armadoDe(row) : null;
    if (!A || A.error) { host.innerHTML = viejo || ''; return; }
    const real = !!A.armadoReal, antes = X.armadoDe(Object.assign({}, row, { pliego: null })), ahorra = (real && antes && !antes.error) ? Math.max(0, antes.largoPagadoCm - A.largoPagadoCm) / 100 : 0;
    const conArte = X.piezas(row).some((p) => { const a = p.appId && cotDe(row).apps.find((x) => x.id === p.appId); return a && a.art; });
    host.innerHTML = '<div class="plTarjeta plHojaT"><canvas width="84" height="96" data-pltmini aria-hidden="true"></canvas><div class="plTxt"><b>Armado · ' + fmt(A.largoPagadoCm / 100, 2) + ' m</b>' +
      '<span>' + esc(A.s.nombre) + '</span>' + (real ? '<span class="plDet">' + Math.round(A.usoPct) + ' % aprovechado · ' + (row.pliegoModo === 'rect' ? 'por rectángulos' : 'por silueta') + (ahorra > 0 ? ' · ahorra ' + fmt(ahorra, 2) + ' m' : '') + '</span>' : (row.pliegoModo === 'rect' ? '<span class="plDet">Acomodo por rectángulos</span>' : '')) +
      (conArte ? '' : '<span class="plDet">Sin diseño subido se acomoda como rectángulo. Con el diseño se arma por silueta.</span>') + '<span class="plEtiq" style="margin-top:4px">Nuvoor Pre-Press</span></div>' +
      '<div class="plAcc"><button type="button" class="plBtn" data-plhabre="1" aria-expanded="' + abierto + '">Ajustar aquí</button><button type="button" class="plBtn" data-plhpp="1">Abrir en Pre-Press ↗</button></div></div><div data-plhpanel' + (abierto ? '' : ' hidden') + '></div>';
    const mini = $('[data-pltmini]', host); if (mini && !h.Lv.sinPliego) dibujaMini(mini, h);
    const panel = $('[data-plhpanel]', host), guarda = () => { hojaGuardaAjustes(row, S); host.__panel = !panel.hidden; if (onCambio) onCambio(); };
    if (abierto) { pinta(panel, row); ['click', 'change'].forEach((ev) => panel.addEventListener(ev, () => setTimeout(guarda, 60))); }
    host.onclick = (e) => {
      const b = e.target.closest('button'); if (!b || panel.contains(b)) return;
      if (b.dataset.plhabre) { host.__panel = panel.hidden; panel.hidden = !panel.hidden; b.setAttribute('aria-expanded', String(!panel.hidden)); if (!panel.hidden) { pinta(panel, row); ['click', 'change'].forEach((ev) => panel.addEventListener(ev, () => setTimeout(guarda, 60))); } }
      else if (b.dataset.plhpp && root.NuvoorPliego.abrePrePress) root.NuvoorPliego.abrePrePress('rollo', row, { desde: 'hoja', onGuardar: () => { hojaGuardaAjustes(row, S); if (onCambio) onCambio(); } });
    };
  }

  /* ---------- lo que Cotizar (Artículos personalizados) muestra del armado: tarjeta, botón flotante, resumen y «Después de confirmar» ---------- */
  function resumenCot() {
    if (!activo()) return null;
    const filas = filasConPliego(); if (!filas.length) return null;
    const row = filas[0], A = X.armadoDe(row); if (!A || A.error) return null;
    const antes = X.armadoDe(Object.assign({}, row, { pliego: null })), real = !!A.armadoReal;
    const ahorraM = (real && antes && !antes.error) ? Math.max(0, antes.largoPagadoCm - A.largoPagadoCm) / 100 : 0;
    return { row, A, real, largoM: A.largoPagadoCm / 100, uso: Math.round(A.usoPct), modo: row.pliegoModo === 'rect' ? 'por rectángulos' : 'por silueta', ahorraM, nombre: A.s.nombre };
  }
  function pintaSigue() {
    const ref = document.getElementById('rPedido'); if (!ref) return;
    let h = document.getElementById('plSigue');
    if (!h) { h = document.createElement('div'); h.id = 'plSigue'; h.className = 'plSigue'; ref.after(h);
      h.addEventListener('click', (e) => { if (!e.target.closest('[data-plver]')) return; const r = resumenCot(); if (r && root.NuvoorPliego.abrePrePress) root.NuvoorPliego.abrePrePress('rollo', r.row, { desde: 'cotizar' }); }); }
    const r = (typeof cot === 'object' && cot && cot.modo === 'articulo') ? resumenCot() : null;
    if (!r) { h.hidden = true; h.innerHTML = ''; return; }
    h.hidden = false;
    h.innerHTML = '<small class="plK">Después de confirmar</small><div class="plRuta"><span class="cur">Cotizar</span><i>›</i><span>Diseño</span><i>›</i><span class="pp">Pre-Press</span><i>›</i><span>Producción</span></div>' +
      '<button type="button" class="plLiga" data-plver="1">Ver este armado en Pre-Press ↗</button>';
  }
  /* ---------- la tarjeta de Cotizar ---------- */
  function pintaTarjeta() {
    try { if (typeof pintaTabArmado === 'function') pintaTabArmado(); pintaSigue(); } catch (e) { /* nunca estorba a Cotizar */ }
    const host = document.getElementById('plTarjeta'); if (!host) return;
    const filas = activo() ? filasConPliego() : [];
    if (!filas.length) { host.innerHTML = ''; return; }
    const row = filas[0], h = hechos.get(row.id), A = X.armadoDe(row);
    if (!A || A.error) { host.innerHTML = ''; return; }
    const largo = A.largoPagadoCm / 100, real = !!A.armadoReal, rs = resumenCot();
    host.innerHTML = '<div class="plTarjeta"><canvas width="84" height="96" data-pltmini aria-hidden="true"></canvas><div class="plTxt"><b>Armado · ' + fmt(largo, 2) + ' m</b>' +
      '<span>' + esc(A.s.nombre) + (real ? ' · Armado real (pliego)' : '') + '</span>' +
      (rs && real ? '<span class="plDet">' + rs.uso + ' % aprovechado · ' + rs.modo + (rs.ahorraM > 0 ? ' · ahorra ' + fmt(rs.ahorraM, 2) + ' m' : '') + '</span>' : '') + '<span class="plEtiq" style="margin-top:4px">Nuvoor Pre-Press</span></div>' +
      '<div class="plAcc"><button type="button" class="plBtn" data-plabre="1">Ajustar aquí</button><button type="button" class="plBtn" data-plprefuera="1">Abrir en Pre-Press ↗</button></div></div>';
    host.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.plabre) X.abreCajon(); else if (b.dataset.plprefuera && root.NuvoorPliego.abrePrePress) root.NuvoorPliego.abrePrePress('rollo', row, { desde: 'cotizar' }); };
    tapaFlotante(host);
    const mini = $('[data-pltmini]', host);
    if (h && !h.Lv.sinPliego && mini) dibujaMini(mini, h);
  }
  /* El botón flotante «Armado · X m» se aparta mientras la tarjeta está a la vista: así no tapa «Ajustar aquí». */
  let vigiaTarjeta = null;
  function tapaFlotante(host) {
    if (!root.IntersectionObserver) return;
    if (vigiaTarjeta) vigiaTarjeta.disconnect();
    vigiaTarjeta = new IntersectionObserver((es) => { const t = document.getElementById('armadoTab'); if (t) t.classList.toggle('plApartado', es.some((e) => e.isIntersecting)); }, { threshold: 0 });
    vigiaTarjeta.observe(host);
  }
  function dibujaMini(cv, h) {
    const Lv = h.Lv, mat = h.mat, g = cv.getContext('2d'), W = cv.width, H = cv.height, largo = Math.max(30, Lv.buyCm || Lv.usedCm || 30);
    const k = Math.min((W - 6) / mat.roll, (H - 6) / largo), ox = (W - mat.roll * k) / 2, oy = 3;
    const cs = getComputedStyle(cv), ac = (cs.getPropertyValue('--accent') || '#4458a4').trim(), as = (cs.getPropertyValue('--accent-soft') || '#e0e7ff').trim();
    g.clearRect(0, 0, W, H);
    (Lv.placed || []).forEach((p) => {
      const r = p.r % 4, rw = (r % 2 ? p.hcm : p.wcm), rh = (r % 2 ? p.wcm : p.hcm);
      const q = M.posCm(mat, p), uid = String(p.key).split(':')[0], info = h.info && h.info[uid], x = ox + q.x * k, y = oy + q.y * k;
      if (info && info.canvas) {   // la silueta real del diseño, girada como quedó en el pliego (igual que en Diseño y Producción)
        const tr = [[0, 0], [rw, 0], [rw, rh], [0, rh]][r];
        g.save(); g.translate(x + tr[0] * k, y + tr[1] * k); g.rotate(r * Math.PI / 2); g.drawImage(info.canvas, 0, 0, Math.max(1, p.wcm * k), Math.max(1, p.hcm * k)); g.restore();
      } else { g.fillStyle = as; g.strokeStyle = ac; g.lineWidth = .6; g.beginPath(); g.rect(x, y, Math.max(1, rw * k), Math.max(1, rh * k)); g.fill(); g.stroke(); }
    });
  }

  /* ---------- pasos desplegables (sólo en celular; en escritorio todo se ve como siempre) ----------
     acc(folio, id, titulo, resumen, html): envuelve una parte de una tarjeta. Sin el armado por pliegos prendido devuelve el html tal cual.
     Lo abierto o cerrado se recuerda por orden y por paso mientras la página siga abierta. */
  const abiertos = {};
  function acc(folio, id, titulo, resumen, html, abrir) {
    if (!activo() || !html) return html;
    const k = folio + '|' + id, open = k in abiertos ? abiertos[k] : !!abrir;
    return '<section class="acc' + (open ? ' abierto' : '') + '" data-acc="' + esc(k) + '"><button type="button" class="accH" aria-expanded="' + open + '" data-acch="' + esc(k) + '"><span class="accT">' + esc(titulo) + '</span>' +
      (resumen ? '<span class="accR">' + esc(resumen) + '</span>' : '') + '<i class="accF" aria-hidden="true"></i></button><div class="accB">' + html + '</div></section>';
  }
  if (typeof document !== 'undefined') document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-acch]'); if (!b) return;
    const s = b.parentElement, open = !s.classList.contains('abierto'); s.classList.toggle('abierto', open); b.setAttribute('aria-expanded', String(open)); abiertos[b.dataset.acch] = open;
  });
  root.NuvoorPliego = { config, vigila, acc, resumenCot, hojaPrepara, hojaArmado, filasDe: filasConPliego, pinta, pintaTarjeta, activo, _hechos: hechos, _calcula: calcula, _claveDe: claveDe, _corre: corre,
    _int: { get X() { return X; }, M, cotDe, avisa, arteSig, hechos, calcula, claveDe, corre, armaEntrada, alfaDe, dibujaPlano, filasConPliego, esc, num, fmt, pinsSig, refrescaCajon: () => { pintaTarjeta(); } } };
})(typeof self !== 'undefined' ? self : this);
