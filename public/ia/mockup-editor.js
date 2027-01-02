/* Nuvoor CRM · mover el diseño sobre la foto con el dedo, el ratón o el teclado.
   Lo usan la página del link (public/mockup) y la Bandeja (public/ia). Necesita mockup-motor.js.
   const ed = await NuvoorEditorMockup(caja, datos, { alCambiar }); ed.acomodo(), ed.medida(), ed.pon({w, giro}), ed.centra()… */
(function () {
  "use strict";
  const M = window.NuvoorMotor, lim = M.lim;
  const carga = (u) => new Promise((ok, no) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = () => no(new Error("No pude abrir la foto.")); i.src = u; });
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  // De <img> a pixeles; max = lado mayor.
  function crudo(im, max) { const w = im.naturalWidth, h = im.naturalHeight, e = Math.min(1, max / Math.max(w, h)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w * e)); c.height = Math.max(1, Math.round(h * e)); const x = c.getContext("2d", { willReadFrequently: true }); x.imageSmoothingQuality = "high"; x.drawImage(im, 0, 0, c.width, c.height); return x.getImageData(0, 0, c.width, c.height); }
  const copia = (A) => ({ ...A, esq: A.esq.map((e) => [...e]) }), norm = (g) => ((g + 180) % 360 + 360) % 360 - 180, dis = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  async function NuvoorEditorMockup(caja, d, op = {}) {
    const [fi, di] = await Promise.all([carga(d.foto), carga(d.diseno)]); await espera(20);
    const cf = Array.isArray(d.centro) ? d.centro : undefined, foto = crudo(fi, 1200), dis0 = crudo(di, 1400);
    const an = M.analiza(foto, { max: 1200, medidas: d.medidas, centro: cf }); await espera(10);
    const ra = M.analiza(foto, { max: 560, medidas: M.medidas(an) }); ["E", "Lt", "tinte", "clara", "tela"].forEach((k) => { ra[k] = an[k]; });
    let quita = d.quita_fondo !== false, ds = M.diseno(dis0, quita), W = an.W, H = an.H, esqs = false, sin = false, hist = [], vivo = true, tF = 0, sR = null, sF = null;
    const telaFrac = an.M ? an.M.ancho : .6, ancho = Number(d.ancho_cm) || 54;
    const deBase = () => { const b = d.acomodo_base; if (!b || !(b.w > 0)) return null; const A = { giro: 0, curva: 0, pliegue: 1, ...b, esq: b.esq || [[0, 0], [0, 0], [0, 0], [0, 0]] }; if (b.r) A.w = Math.min(b.w, b.w * b.r / ds.r); return A; };
    const inicial = () => deBase() || M.acomoda(an, ds.r, d.zona || "pecho");
    let A = d.acomodo && d.acomodo.w > 0 ? { giro: 0, curva: 0, pliegue: 1, ...d.acomodo, esq: (d.acomodo.esq || [[0, 0], [0, 0], [0, 0], [0, 0]]).map((e) => [...e]) } : inicial();
    const o = (w, sal) => ({ tec: d.tecnica || "dtf", color: d.color || "", ppcm: telaFrac * w / ancho, sal, sinDiseno: sin });
    caja.replaceChildren(); const obra = document.createElement("canvas"), sobre = document.createElement("canvas"); obra.width = sobre.width = W; obra.height = sobre.height = H; obra.className = "mke-obra"; sobre.className = "mke-sobre"; sobre.tabIndex = 0;
    sobre.setAttribute("role", "application"); sobre.setAttribute("aria-label", "Foto de la prenda con tu diseño. Muévelo con las flechas, más y menos cambian el tamaño, corchetes lo giran."); caja.append(obra, sobre);
    const co = obra.getContext("2d"), cs = sobre.getContext("2d"), tmp = document.createElement("canvas"), ct = tmp.getContext("2d");
    const pon = (r) => { const im = new ImageData(r.data, r.width, r.height); if (r.width === W) co.putImageData(im, 0, 0); else { tmp.width = r.width; tmp.height = r.height; ct.putImageData(im, 0, 0); co.imageSmoothingQuality = "high"; co.drawImage(tmp, 0, 0, W, H); } };
    let fuera = 0; const rapido = () => { const r = M.pinta(ra, ds, A, o(ra.W, sR)); sR = r.c; fuera = r.fuera; pon(sR); marco(); avisa(); clearTimeout(tF); tF = setTimeout(fino, 160); };
    function fino() { clearTimeout(tF); if (!vivo) return; const r = M.pinta(an, ds, A, o(W, sF)); sF = r.c; fuera = r.fuera; pon(sF); marco(); }
    const medida = () => { const w = A.w / telaFrac * ancho; return { w, h: w * ds.r, fuera, ppp: ds.px / (w / 2.54), pierde: M.pierde(an, ds, d.color || "") > .3 }; };
    const avisa = (fin) => op.alCambiar && op.alCambiar({ acomodo: copia(A), ...medida(), giro: A.giro, deshacer: hist.length > 0, fin: !!fin });
    const esc = () => W / (sobre.clientWidth || W);
    // El marco va 7 px afuera del diseño para no taparle la orilla.
    const pts = () => { const q = M.esquinas(A, ds.r, W), k = esqs ? 0 : 7 * esc(), u = (a, b) => { const l = Math.hypot(q[a][0] - q[b][0], q[a][1] - q[b][1]) || 1; return [(q[a][0] - q[b][0]) / l * k, (q[a][1] - q[b][1]) / l * k]; }; return q.map((p, i) => { const x = u(i, i ^ 1), y = u(i, 3 - i); return [A.cx * W + p[0] + x[0] + y[0], A.cy * H + p[1] + x[1] + y[1]]; }); };
    const giroPt = (q) => { const e = esc(), m = [(q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2], c = [A.cx * W, A.cy * H], k = dis(m, c) || 1, s = m[1] - 34 * e * Math.abs((m[1] - c[1]) / k) < 14 * e ? -1 : 1; return [m[0] + (m[0] - c[0]) / k * 34 * e * s, m[1] + (m[1] - c[1]) / k * 34 * e * s]; };
    function marco() {
      cs.clearRect(0, 0, W, H); if (sin || op.quieto) return; const e = esc(), q = pts(), g = giroPt(q), tono = "#4458a4", bola = (p, r, f) => { cs.beginPath(); cs.arc(p[0], p[1], r * e, 0, 7); cs.fillStyle = f; cs.fill(); cs.lineWidth = 2.5 * e; cs.strokeStyle = "#fff"; cs.stroke(); };
      const linea = (c, l, r) => { cs.strokeStyle = c; cs.lineWidth = l * e; cs.setLineDash(r.map((v) => v * e)); cs.beginPath(); q.forEach((p, i) => cs[i ? "lineTo" : "moveTo"](...p)); cs.closePath(); cs.stroke(); cs.setLineDash([]); };
      linea("rgba(255,255,255,.85)", 3.5, []); linea(tono, 1.8, [7, 5]);
      if (!esqs) { const m = [(q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2]; cs.beginPath(); cs.moveTo(...m); cs.lineTo(...g); cs.lineWidth = 2 * e; cs.strokeStyle = tono; cs.stroke(); bola(g, 9, "#49a6de"); cs.strokeStyle = "#fff"; cs.lineWidth = 1.8 * e; cs.beginPath(); cs.arc(g[0], g[1], 4 * e, .6, 5.4); cs.stroke(); q.forEach((p) => bola(p, 8, tono)); }
      else q.forEach((p) => { cs.fillStyle = tono; cs.fillRect(p[0] - 9 * e, p[1] - 9 * e, 18 * e, 18 * e); cs.strokeStyle = "#fff"; cs.lineWidth = 2.5 * e; cs.strokeRect(p[0] - 9 * e, p[1] - 9 * e, 18 * e, 18 * e); });
    }
    const marca = () => { hist.push(copia(A)); if (hist.length > 40) hist.shift(); };
    const dedos = new Map(); let ac = null, cuadro = 0, antes = "";
    const en = (e) => { const r = sobre.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
    if (!op.quieto) {
      sobre.onpointerdown = (e) => {
        if (sin) return; const p = en(e); dedos.set(e.pointerId, p); try { sobre.setPointerCapture(e.pointerId); } catch (x) { /* el navegador ya soltó ese dedo */ }
        if (dedos.size === 2) { const [a, b] = [...dedos.values()]; ac = { t: "dos", d: dis(a, b) || 1, g: Math.atan2(b[1] - a[1], b[0] - a[0]), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], A: copia(A) }; return; }
        const q = pts(), r = 26 * esc(), k = q.map((x) => dis(x, p)), i = k.indexOf(Math.min(...k)); if (!ac) { marca(); antes = JSON.stringify(A); }
        if (k[i] < r) ac = { t: esqs ? "esq" : "tam", i, p, A: copia(A) };
        else if (!esqs && dis(giroPt(q), p) < r) ac = { t: "giro", g: Math.atan2(p[1] - A.cy * H, p[0] - A.cx * W), A: copia(A) };
        else ac = { t: "mov", p, A: copia(A) };
        caja.classList.add("suelta");
      };
      sobre.onpointermove = (e) => {
        if (!dedos.has(e.pointerId) || !ac) return; const p = en(e), B = ac.A, c = [B.cx * W, B.cy * H]; dedos.set(e.pointerId, p);
        if (ac.t === "dos") { if (dedos.size < 2) return; const [a, b] = [...dedos.values()], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; A.w = lim(B.w * dis(a, b) / ac.d, .03, 1.2); A.giro = norm(B.giro + (Math.atan2(b[1] - a[1], b[0] - a[0]) - ac.g) * 180 / Math.PI); A.cx = lim(B.cx + (m[0] - ac.m[0]) / W, 0, 1); A.cy = lim(B.cy + (m[1] - ac.m[1]) / H, 0, 1); }
        else if (ac.t === "mov") { A.cx = lim(B.cx + (p[0] - ac.p[0]) / W, 0, 1); A.cy = lim(B.cy + (p[1] - ac.p[1]) / H, 0, 1); }
        else if (ac.t === "tam") A.w = lim(B.w * dis(p, c) / Math.max(4, dis(ac.p, c)), .03, 1.2);
        else if (ac.t === "giro") { let g = norm(B.giro + (Math.atan2(p[1] - c[1], p[0] - c[0]) - ac.g) * 180 / Math.PI); for (const k of [0, an.M ? an.M.giro : 0, 90, -90, 180]) if (Math.abs(g - k) < 2) g = k; A.giro = g; }
        else { const g = -B.giro * Math.PI / 180, dx = p[0] - ac.p[0], dy = p[1] - ac.p[1], f = B.w * W; A.esq[ac.i] = [lim(B.esq[ac.i][0] + (dx * Math.cos(g) - dy * Math.sin(g)) / f, -.45, .45), lim(B.esq[ac.i][1] + (dx * Math.sin(g) + dy * Math.cos(g)) / f, -.45, .45)]; }
        if (!cuadro) cuadro = requestAnimationFrame(() => { cuadro = 0; if (vivo) rapido(); });
      };
      sobre.onpointerup = sobre.onpointercancel = (e) => { if (!dedos.delete(e.pointerId)) return; if (dedos.size) { ac = { t: "mov", p: [...dedos.values()][0], A: copia(A) }; return; } ac = null; caja.classList.remove("suelta"); if (antes === JSON.stringify(A) && hist.length) hist.pop(); fino(); avisa(true); };
      sobre.onkeydown = (e) => { const t = e.shiftKey ? .03 : .006, m = { ArrowLeft: [-t, 0], ArrowRight: [t, 0], ArrowUp: [0, -t], ArrowDown: [0, t] }[e.key], z = { "+": 1.03, "=": 1.03, "-": 1 / 1.03 }[e.key], g = { "[": -1, "]": 1 }[e.key]; if (!m && !z && !g) return; e.preventDefault(); if (!e.repeat) marca(); if (m) { A.cx = lim(A.cx + m[0], 0, 1); A.cy = lim(A.cy + m[1], 0, 1); } if (z) A.w = lim(A.w * z, .03, 1.2); if (g) A.giro = norm(A.giro + g); rapido(); avisa(true); };
    }
    const alMedir = () => vivo && marco(); window.addEventListener("resize", alMedir);
    fino(); avisa();
    const cambia = (fn) => { marca(); fn(); rapido(); avisa(true); };
    return {
      acomodo: () => copia(A), medida, analisis: an, conFondo: ds.conFondo, seguro: an.seguro, maxCm: ancho * 1.05,
      empieza: marca, pon: (x) => { if (x.cm) A.w = lim(x.cm / ancho * telaFrac, .03, 1.2); if (x.giro != null) A.giro = norm(x.giro); rapido(); }, termina: () => avisa(true),
      centra: () => cambia(() => { A = inicial(); esqs = false; }), deshace: () => { const a = hist.pop(); if (a) { A = a; rapido(); avisa(true); } },
      sinDiseno: (v) => { sin = v; fino(); }, esquinas: (v) => { esqs = v; if (!v) cambia(() => { A.esq = [[0, 0], [0, 0], [0, 0], [0, 0]]; }); else marco(); },
      quitaFondo: (v) => { quita = v; ds = M.diseno(dis0, v); rapido(); avisa(true); },
      imagen: () => { const s = sin; sin = false; const r = M.pinta(an, ds, A, o(W)); sin = s; tmp.width = W; tmp.height = H; ct.putImageData(new ImageData(r.c.data, W, H), 0, 0); return tmp.toDataURL("image/jpeg", .9); },
      cierra: () => { vivo = false; clearTimeout(tF); window.removeEventListener("resize", alMedir); caja.replaceChildren(); },
    };
  }
  NuvoorEditorMockup.crudo = crudo; NuvoorEditorMockup.carga = carga; window.NuvoorEditorMockup = NuvoorEditorMockup;
})();
