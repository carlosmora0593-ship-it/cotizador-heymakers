/* Nuvoor · El ajolote del tutorial. Dibujo propio: todo el cuerpo son curvas calculadas, así que respira, mece branquias y cola
   y pasa de un gesto a otro sin saltos. Una sola figura: no hay piezas pegadas.
   NuvoorAjolote.monta(nodo,{pose,dir,mira,vb}) → {pose(nombre,o), quita()} · NuvoorAjolote.svg(pose,{t,dir,vb}) → texto
   poses: reposo, saluda, senala, celebra. dir: grados hacia donde señala (180 izquierda, 0 derecha, -90 arriba, 90 abajo). */
(() => { 'use strict';
  const BASE = window.NV_N || (document.currentScript ? document.currentScript.src : location.href).replace(/[^/]*$/, '') + 'marca/n-192.png';
  const S = Math.sin, C = Math.cos, PI = Math.PI, n2 = (v) => Math.round(v * 10) / 10, mez = (a, b, t) => a + (b - a) * t, pt = (a, b, t) => [mez(a[0], b[0], t), mez(a[1], b[1], t)];
  /* curva suave que pasa por los puntos */
  function suave(p, cerrada, k = 6) {
    const n = p.length, g = (i) => cerrada ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))]; let d = `M${n2(p[0][0])} ${n2(p[0][1])}`;
    for (let i = 0; i < (cerrada ? n : n - 1); i++) { const a = g(i - 1), b = g(i), c = g(i + 1), e = g(i + 2); d += `C${n2(b[0] + (c[0] - a[0]) / k)} ${n2(b[1] + (c[1] - a[1]) / k)} ${n2(c[0] - (e[0] - b[0]) / k)} ${n2(c[1] - (e[1] - b[1]) / k)} ${n2(c[0])} ${n2(c[1])}`; }
    return d + (cerrada ? 'Z' : '');
  }
  const bez = (p, t) => { let q = p; while (q.length > 1) q = q.slice(1).map((v, i) => pt(q[i], v, t)); return q[0]; };
  /* un trazo que se adelgaza: eje = puntos de control, ancho(t) */
  function largo(eje, ancho, n = 9, punta = 1) {
    const A = [], B = [], P = []; for (let i = 0; i <= n; i++) P.push(bez(eje, i / n));
    for (let i = 0; i <= n; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(n, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], z = Math.hypot(dx, dy) || 1, w = ancho(i / n) / 2; A.push([P[i][0] - dy / z * w, P[i][1] + dx / z * w]); B.push([P[i][0] + dy / z * w, P[i][1] - dx / z * w]); }
    const u = P[n], v = P[n - 1], z = Math.hypot(u[0] - v[0], u[1] - v[1]) || 1, w = ancho(1) / 2 * punta; return suave([...A, [u[0] + (u[0] - v[0]) / z * w, u[1] + (u[1] - v[1]) / z * w], ...B.reverse()], true);
  }

  const POSES = {
    reposo: { cab: 0, cx: 0, ojo: 0, boca: 0.18, iz: [[124, 362], [177, 404]], ia: 8, iab: .35, ide: 0, de: [[356, 362], [303, 404]], da: 172, dab: .35, alto: 0, fi: 0 },
    saluda: { cab: -4, cx: -3, ojo: 0, boca: .55, iz: [[104, 338], [84, 262]], ia: -98, iab: 1, ide: 0, de: [[356, 362], [303, 404]], da: 172, dab: .35, alto: 0, fi: 0 },
    senala: { cab: -5, cx: -6, ojo: 0, boca: .22, iz: [[118, 352], [70, 318]], ia: 190, iab: 0, ide: 1, de: [[356, 362], [303, 404]], da: 172, dab: .35, alto: 0, fi: 0 },
    celebra: { cab: 3, cx: 0, ojo: 1, boca: 1, iz: [[108, 318], [86, 236]], ia: -106, iab: 1, ide: 0, de: [[372, 318], [394, 236]], da: -74, dab: 1, alto: 1, fi: 1 }
  };
  const copia = (p) => JSON.parse(JSON.stringify(p));
  function mezcla(a, b, t) { const o = {}; for (const k in b) o[k] = k === 'vol' ? b[k] : Array.isArray(b[k]) ? b[k].map((v, i) => pt(a[k][i], v, t)) : mez(a[k], b[k], t); return o; }

  let serie = 0;
  function escena(P, t, id, mira = [0, 0], parpado = 0) {
    const u = (k) => `url(#${id}${k})`, E = [], f = (d, fill, o) => E.push(['path', { d, fill, ...o }]), l = (d, stroke, w, o) => E.push(['path', { d, fill: 'none', stroke, 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...o }]), e = (cx, cy, rx, ry, fill, o) => E.push(['ellipse', { cx: n2(cx), cy: n2(cy), rx: n2(rx), ry: n2(ry), fill, ...o }]);
    const res = S(t * 1.7), vai = S(t * 1.05), brinco = P.alto * Math.abs(S(t * 3.1)) * 15, Y = -brinco, X = vai * 1.6;
    const q = (x, y) => [x + X * (1 - (y - 120) / 400), y + Y];
    const aplasta = 1 + P.alto * (brinco < 3 ? (3 - brinco) * .006 : 0);
    e(240, 528, 104 - brinco * 1.5, 8.5, '#14204d', { opacity: .13 });

    /* ---- cola: nace de la cadera y cierra en rizo ---- */
    const co = (k) => S(t * 1.5 - k * .9) * (4 + k * 4), cola = [q(262, 444), q(326, 512 + co(0) * .4), q(446 + co(1), 498 + co(0)), q(470 + co(2), 366 + co(1)), q(414 + co(3) * 1.2, 296 + co(2))];
    f(largo(cola, (s) => 34 + 60 * S(Math.pow(s, .85) * PI * .97) - 26 * s, 12, 1), u('a'), { opacity: .9 });
    f(largo(cola, (s) => 66 * Math.pow(1 - s, .8) + 7, 12, 1.1), u('t'));
    l(suave([.2, .34, .48, .62, .74].map((s) => { const b = bez(cola, s); return [b[0] - 9 + s * 6, b[1] - 9 + s * 4]; })), '#f1f5ff', 6, { opacity: .5 });

    [[.3, 8, 5.4], [.42, 12, 7], [.54, 11, 6.2], [.65, 9, 5], [.75, 6, 3.8]].forEach(([s, d, r]) => { const b = bez(cola, s); e(b[0] + d, b[1] + d * .9, r, r * .9, '#4f6fcb', { opacity: .42 }); });

    /* ---- cabeza: su centro manda ---- */
    const cx = 240 + P.cx + X * 1.1, cy = 192 + Y * 1.05 + res * 1.6, ca = (P.cab + vai * 1.3) * PI / 180, H = (x, y) => [cx + x * C(ca) - y * S(ca), cy + x * S(ca) + y * C(ca)];

    /* ---- branquias: tres plumas por lado, se mecen con retraso ---- */
    const pluma = (lado, i) => {
      const b = [[101, -46], [122, -4], [108, 38]][i], an = [-50, -12, 24][i], lg = [104, 108, 88][i], fa = t * 1.35 - i * .8 + (lado > 0 ? .5 : 0), m = S(fa) * 5 + P.alto * S(t * 6.2 - i) * 4, a = (an + m * .6) * PI / 180, a2 = (an + [30, 20, 10][i] * .9 - 26 + m * 1.6) * PI / 180;
      const p0 = [b[0] - 14, b[1]], p1 = [b[0] + C(a) * lg * .5, b[1] + S(a) * lg * .5], p2 = [p1[0] + C(a2) * lg * .36, p1[1] + S(a2) * lg * .36], p3 = [p2[0] + C(a2 - .5) * lg * .3, p2[1] + S(a2 - .5) * lg * .3], eje = [p0, p1, p2, p3].map(([x, y]) => H(x * lado, y));
      f(largo(eje, (s) => 14 + 34 * S(Math.pow(s, .8) * PI), 9, 1), u('g'));
      for (let k = 0; k < 8; k++) { const s = .1 + k * .112, w0 = bez(eje, s), w1 = bez(eje, Math.min(1, s + .05)), d = Math.atan2(w1[1] - w0[1], w1[0] - w0[0]), r = (20 + 22 * S(Math.min(1, s + .12) * PI)) * (1 - s * .12), z = S(fa - k * .5) * .1;
        for (const c of [-1, 1]) { const g1 = d + c * (1.05 - s * .5) + z, g2 = d + c * (.12 - s * .1) + z; f(largo([w0, [w0[0] + C(g1) * r * .62, w0[1] + S(g1) * r * .62], [w0[0] + C(g1) * r * .66 + C(g2) * r * .7, w0[1] + S(g1) * r * .66 + S(g2) * r * .7]], (v) => 9 + 6 * S(v * PI) - 4 * v, 5, 1.1), ['#2b7fbd', '#3490c8', '#409fd0', '#50aed8', '#64bcdf', '#7ccae6', '#97d8ec', '#b2e5f2'][k]); } }
      f(largo(eje, (s) => 17 - 11 * s, 8, 1.1), u('k'));
    };
    for (const lado of [-1, 1]) for (const i of [2, 1, 0]) pluma(lado, i);

    /* ---- cuerpo y piernas: un solo contorno ---- */
    const h = res * 1.8, cu = [[206, 262], [190, 296], [172 - h * .6, 332], [155 - h, 376], [150 - h, 420], [164, 460], [172, 486], [158, 506], [166, 522], [198, 525], [220, 515], [240, 494], [260, 515], [282, 525], [314, 522], [322, 506], [308, 486], [316, 460], [330 + h, 420], [325 + h, 376], [308 + h * .6, 332], [290, 296], [274, 262]].map(([x, y]) => y > 480 ? [x, y] : q(240 + (x - 240) * aplasta, y));
    const CU = suave(cu, true); f(CU, u('b'));
    f(suave([q(214, 292), q(192 - h, 346), q(180 - h, 410), q(200, 468), q(240, 484), q(280, 468), q(300 + h, 410), q(288 + h, 346), q(266, 292)], true), u('p'));
    for (const c of [-1, 1]) for (const d of [42, 55, 68]) l(`M${240 + c * d} 516q${c} 3 0 5`, '#7389d8', 3, { opacity: .45 });
    f(suave([q(194, 268), q(240, 312 + h), q(286, 268), q(240, 258)], true), '#5f78cf', { opacity: .3 });

    /* ---- mandil: abraza la panza y cae con vuelo ---- */
    const o = (k) => S(t * 1.3 + k) * 2.2, z = h * .9;
    l(suave([q(214, 322), q(206, 298), q(208, 266)]), '#4358a8', 8); l(suave([q(266, 322), q(274, 298), q(272, 266)]), '#4358a8', 8);
    const lazo = (x0, y0, a, lg, k, w) => { const b = a + S(t * 1.5 - k) * .14; f(largo([q(x0, y0), [q(x0, y0)[0] + C(a) * lg * .5, q(x0, y0)[1] + S(a) * lg * .5 - 6], [q(x0, y0)[0] + C(b) * lg, q(x0, y0)[1] + S(b) * lg + 5]], (s) => 5 + w * S(Math.pow(s, .8) * PI * .9), 6, 1), k % 2 ? '#4a60b4' : '#3a4c98'); };
    lazo(317 + h, 392, .95, 46, 1, 9); lazo(317 + h, 390, .25, 42, 2, 11);
    const M = [q(211, 318), q(203, 338), q(184 - z, 364), q(164 - h, 394), q(163 - h, 430 + o(0)), q(186, 461 + o(1)), q(218, 474 + o(2)), q(240, 476 + o(2.6)), q(262, 474 + o(3.2)), q(294, 461 + o(4)), q(317 + h, 430 + o(5)), q(316 + h, 394), q(296 + z, 364), q(277, 338), q(269, 318), q(240, 326)];
    f(suave(M.map(([x, y]) => [x + 1, y + 6]), true), '#4458a4', { opacity: .16 }); f(suave(M, true), u('m'));
    f(suave([q(211, 318), q(203, 338), q(184 - z, 364), q(164 - h, 394), q(163 - h, 430 + o(0)), q(186, 461 + o(1)), q(204, 469 + o(2)), q(190, 430), q(198, 390), q(218, 356), q(226, 323)], true), '#a5b6f7', { opacity: .26 });
    l(suave([q(172 - h, 434 + o(0)), q(192, 454 + o(1)), q(220, 465 + o(2)), q(240, 467 + o(2.6)), q(260, 465 + o(3.2)), q(288, 454 + o(4)), q(308 + h, 434 + o(5))]), '#a9b9f6', 1.8, { 'stroke-dasharray': '4 5', opacity: .7 });
    { const a = q(264, 412), g = -1.28 + S(t * 1.3) * .02, V = (u, v) => [a[0] + C(g) * u - S(g) * v, a[1] + S(g) * u + C(g) * v], d = (...k) => 'M' + k.map(([x, y]) => n2(x) + ' ' + n2(y)).join('L') + 'Z'; f(d(V(0, -5.5), V(38, -5.5), V(38, 5.5), V(0, 5.5)), '#f2b24a'); f(d(V(0, 1.5), V(38, 1.5), V(38, 5.5), V(0, 5.5)), '#d8922c'); f(d(V(38, -5.5), V(51, 0), V(38, 5.5)), '#f7e3c4'); f(d(V(46.500, -1.900), V(51, 0), V(46.500, 1.900)), '#24336f'); }
    f(suave([q(206, 404), q(222, 413 + z), q(240, 416 + z), q(258, 413 + z), q(274, 404), q(268, 428), q(254, 440), q(240, 442), q(226, 440), q(212, 428)], true), '#465cb0');
    l(suave([q(206, 404), q(222, 413 + z), q(240, 416 + z), q(258, 413 + z), q(274, 404)]), '#2f4086', 5); l(suave([q(206, 408), q(212, 428), q(226, 440), q(240, 442), q(254, 440), q(268, 428), q(274, 408)]), '#a9b9f6', 1.8, { 'stroke-dasharray': '4 5', opacity: .7 });
    const N = q(240, 366 + z * .6); E.push(['rect', { x: n2(N[0] - 15), y: n2(N[1] - 15), width: 30, height: 30, rx: 9, fill: '#fff' }], ['image', { href: BASE, x: n2(N[0] - 11.5), y: n2(N[1] - 11.5), width: 23, height: 23, transform: P.vol ? `translate(${n2(N[0] * 2)} 0) scale(-1 1)` : 'scale(1)' }]);

    /* ---- brazos: salen del hombro, se adelgazan y terminan en mano, en un solo trazo ---- */
    const brazo = (c, [co1, mu], an, ab, dedo) => {
      const ho = q(240 + c * 54, 312), k = q(...co1), m = q(...mu), a = an * PI / 180, eje = [[ho[0] - c * 10, ho[1] + 4], ho, k, m], V = (g, v) => [m[0] + C(a + g) * v, m[1] + S(a + g) * v];
      const B = largo(eje, (s) => 40 - 17 * Math.pow(s, .8), 12, 1); const cuelga = mu[1] > 380 ? 1 : 0; f(largo([[ho[0] + c * 2, ho[1] + 22], [k[0] - c * 4, k[1] + 9], [m[0], m[1] + 9], V(0, 14).map((v, i) => v + (i ? 9 : 0))], (s) => 26 + 4 * s, 10, 1), '#27377c', { opacity: .2 * cuelga });
      const raya = (x, y, w, z) => l(suave([x, pt(x, y, .5), z || y]), u('b'), w), pal = V(0, 9);
      if (dedo > .5) { raya(V(-.35, 12), V(-.1, 50), 13.5); raya(V(.35, 10), V(.5, 19), 15); raya(V(.9, 9), V(1, 17), 15); raya(V(-1.3, 8), V(-1.05, 27), 12.5); }
      else for (const [g, r] of [[-1.05, 27], [-.36, 34], [.24, 34], [.82, 28]]) { const w = g * mez(.55, 1, ab); raya(V(w * .7, 9), V(w, r - (1 - ab) * 8), 13); }
      e(pal[0], pal[1], 15.5, 15, u('b')); f(B, u('b'));
      l(suave([.3, .48, .66, .84].map((s) => { const w = bez(eje, s); return [w[0] - 4.5, w[1] - 6]; })), '#f6f9ff', 5.5, { opacity: .42 });
      if (dedo > .5) l(suave([V(.35, 21), V(.75, 17), V(1.2, 14)]), '#7389d8', 2.4, { opacity: .55 }); else l('M0 0', 'none', 0, { opacity: 0 });
    };
    const ola = (v) => S(t * 5.2) * v;
    brazo(1, P.de, P.da + P.alto * ola(9), P.dab, 0);
    brazo(-1, P.iz, P.ia + (P.iab > .6 ? ola(P.alto > .5 ? 9 : 13) : S(t * 2.4) * (P.ide > .5 ? 2.5 : 1)), P.iab, P.ide);

    /* ---- cara ---- */
    const K = [[0, -98], [50, -92], [93, -66], [119, -22], [123, 26], [99, 66], [53, 89], [0, 95], [-53, 89], [-99, 66], [-123, 26], [-119, -22], [-93, -66], [-50, -92]].map(([x, y]) => H(x, y));
    f(suave(K, true), u('c'));
    { const a = H(-46, -56); E.push(['ellipse', { cx: n2(a[0]), cy: n2(a[1]), rx: 60, ry: 32, fill: u('l'), transform: `rotate(${n2(-20 + ca * 57.3)} ${n2(a[0])} ${n2(a[1])})` }]); }
    for (const [x, y, r] of [[-8, -79, 4.6], [10, -74, 6.6], [31, -69, 7.6], [52, -60, 6.4], [69, -48, 5], [82, -35, 3.6], [22, -87, 3.2], [45, -80, 3.6]]) { const a = H(x, y); e(a[0], a[1], r, r * .82, '#4f6fcb', { opacity: .5 }); }
    for (const c of [-1, 1]) { const a = H(c * 86, 38); e(a[0], a[1], 19, 11.5, '#f39ab0', { opacity: .5 }); }
    const ab = Math.max(.04, 1 - parpado), vis = P.ojo < .5 ? 1 : 0;
    for (const c of [-1, 1]) {
      const a = H(c * 58, 10), mx = mira[0] * 4.5, my = mira[1] * 4, r = `rotate(${n2(ca * 57.3)} ${n2(a[0])} ${n2(a[1])})`;
      E.push(['ellipse', { cx: n2(a[0]), cy: n2(a[1]), rx: 22, ry: n2(26.5 * ab), fill: '#172049', transform: r, opacity: vis }], ['ellipse', { cx: n2(a[0] + mx), cy: n2(a[1] + 7 * ab + my), rx: 16, ry: n2(15 * ab), fill: u('i'), transform: r, opacity: vis }]);
      e(a[0] - 6 + mx * .7, a[1] - 9 * ab + my * .6, 7, 8 * ab, '#fff', { opacity: vis }); e(a[0] + 8 + mx * .7, a[1] + 9 * ab + my * .6, 3.2, 3.4 * ab, '#fff', { opacity: vis * .85 });
      const s0 = H(c * 58 - 20, 15), s1 = H(c * 58, -16), s2 = H(c * 58 + 20, 15); l(`M${n2(s0[0])} ${n2(s0[1])}Q${n2(s1[0])} ${n2(s1[1])} ${n2(s2[0])} ${n2(s2[1])}`, '#172049', 7, { opacity: 1 - vis });
      const j0 = H(c * 76, -28 - P.ojo * 4), j1 = H(c * 60, -40 - P.ojo * 6), j2 = H(c * 42, -34 - P.ojo * 5); l(`M${n2(j0[0])} ${n2(j0[1])}Q${n2(j1[0])} ${n2(j1[1])} ${n2(j2[0])} ${n2(j2[1])}`, '#5f78cf', 5, { opacity: .8 });
      const na = H(c * 7, 24); e(na[0], na[1], 2, 2.5, '#5f78cf', { opacity: .8 });
    }
    const bo = P.boca, B = [[-27, 42], [-14, 48], [0, 50], [14, 48], [27, 42], [20, 48 + bo * 20], [0, 51 + bo * 29], [-20, 48 + bo * 20]].map(([x, y]) => H(x, y)); f(suave(B, true), '#1f2a5c', { opacity: bo > .3 ? 1 : 0 });
    f(suave([[-13, 52 + bo * 19], [0, 47 + bo * 19], [13, 52 + bo * 19], [0, 52 + bo * 27]].map(([x, y]) => H(x, y)), true), '#f08fa6', { opacity: bo > .4 ? 1 : 0 });
    l(suave([[-32, 38], [-27, 42], [-14, 48], [0, 50], [14, 48], [27, 42], [32, 38]].map(([x, y]) => H(x, y))), '#3b4a8c', 5);

    /* ---- chispas al celebrar ---- */
    [[60, 120, 13, '#79cce0'], [424, 108, 12, '#f2b24a'], [36, 196, 7, '#4458a4'], [448, 190, 8, '#79cce0'], [150, 58, 8, '#f2b24a'], [332, 54, 9, '#79cce0']].forEach(([x, y, r, k], i) => { const s = (.65 + .35 * S(t * 3.4 + i * 1.3)) * P.fi * r, yy = y + S(t * 1.6 + i) * 6; f(`M${x} ${n2(yy - s)}Q${x} ${n2(yy)} ${n2(x + s)} ${n2(yy)}Q${x} ${n2(yy)} ${x} ${n2(yy + s)}Q${x} ${n2(yy)} ${n2(x - s)} ${n2(yy)}Q${x} ${n2(yy)} ${x} ${n2(yy - s)}Z`, k, { opacity: n2(P.fi) }); });
    return E;
  }

  const lin = (i, x1, y1, x2, y2, ...k) => `<linearGradient id="${i}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${k.map((c, j) => `<stop offset="${j / (k.length - 1)}" stop-color="${c}"/>`).join('')}</linearGradient>`;
  const defs = (i) => lin(i + 'b', 120, 260, 350, 520, '#d0e2fe', '#aac8f9', '#83a8ec') + lin(i + 'p', 200, 300, 280, 470, '#f4f7ff', '#dbe5ff') + lin(i + 'm', 160, 320, 320, 480, '#6379cf', '#4a60b4', '#3a4c98') + lin(i + 't', 290, 480, 430, 350, '#93b5f2', '#84b4ee', '#6cc3e0') + lin(i + 'a', 280, 500, 430, 340, '#7c9be8', '#58b6da') + lin(i + 'g', 60, 120, 420, 240, '#4da9d6', '#3f9bcd') + lin(i + 'k', 90, 90, 390, 260, '#2c4fa8', '#27449a')
    + `<radialGradient id="${i}c" gradientUnits="userSpaceOnUse" cx="196" cy="136" r="200"><stop offset="0" stop-color="#eaf0ff"/><stop offset=".42" stop-color="#c0d6fd"/><stop offset=".8" stop-color="#9bbcf5"/><stop offset="1" stop-color="#82a6ea"/></radialGradient><radialGradient id="${i}l"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient><radialGradient id="${i}i" cx=".5" cy=".8" r=".75"><stop offset="0" stop-color="#7fa0f5"/><stop offset=".7" stop-color="#3c50a6"/><stop offset="1" stop-color="#25336f"/></radialGradient>`;
  const arma = (o = {}, pose) => { const p = copia(POSES[pose] || POSES.reposo); p.vol = o.voltea ? 1 : 0; if (pose === 'senala' && o.dir != null) { const d = o.dir * PI / 180; p.ia = o.dir; const su = Math.max(0, -S(d)); p.iz = [[116 - su * 26, 346 + S(d) * 4], [112 + C(d) * 44 - su * 38, 318 + S(d) * 44]]; } return p; };
  const texto = (E) => E.map(([t, a]) => `<${t} ${Object.entries(a).map(([k, v]) => `${k}="${v}"`).join(' ')}/>`).join('');
  const VB = '-24 8 528 534';
  const svg = (pose, o = {}) => { const id = 'nvaj' + (++serie); return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${o.vb || VB}" aria-hidden="true"><defs>${defs(id)}</defs>${texto(escena(arma(o, pose), o.t == null ? .6 : o.t, id, o.mira, o.parpado || 0))}</svg>`; };
  function monta(nodo, o = {}) {
    const id = 'nvaj' + (++serie), quieto = matchMedia('(prefers-reduced-motion:reduce)').matches; let P = arma(o, o.pose), de = P, a = P, t0 = 0, mira = o.mira || [0, 0], mr = mira, vivo = true, viejo = null, els = null, ini = performance.now(), sigP = 2.4, ult = 0;
    nodo.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${o.vb || VB}" aria-hidden="true"><defs>${defs(id)}</defs><g></g></svg>`; const g = nodo.querySelector('g');
    const pinta = (t, par) => { const E = escena(P, t, id, mr, par); if (!els || E.length !== els.length) { g.innerHTML = texto(E); els = [...g.children]; } else E.forEach(([, at], i) => { const v = viejo[i][1]; for (const k in at) if (at[k] !== v[k]) els[i].setAttribute(k, at[k]); }); viejo = E; };
    const suaviza = (x) => x < 0 ? 0 : x > 1 ? 1 : 1 - Math.pow(1 - x, 3) * C(x * 4.2);
    const paso = (ahora) => { if (!vivo) return; if (!nodo.isConnected) { vivo = false; return; } requestAnimationFrame(paso); if (document.hidden || ahora - ult < 15) return; ult = ahora;
      const t = (ahora - ini) / 1000, x = (ahora - t0) / 620; P = x < 1 ? mezcla(de, a, suaviza(x)) : a; mr = pt(mr, mira, .12); if (t > sigP + .17) sigP = t + 2.2 + (t * 7.3 % 2.6); const par = t > sigP ? S((t - sigP) / .17 * PI) : 0; pinta(t, par); };
    pinta(.6, 0); if (!quieto) requestAnimationFrame(paso);
    return { pose(k, p = {}) { if (p.mira) mira = p.mira; de = P; a = arma(p, k); t0 = performance.now(); if (quieto) { P = a; mr = mira; pinta(.6, 0); } }, mira(m) { mira = m; }, quita() { vivo = false; nodo.innerHTML = ''; } };
  }
  window.NuvoorAjolote = { svg, monta, POSES: Object.keys(POSES) };
})();
