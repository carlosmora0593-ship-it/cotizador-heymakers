/* Nuvoor CRM · motor de mockups sobre foto real.
   El MISMO archivo corre en dos lugares, para que el cliente vea en el link lo mismo que se le mandó al chat:
     supabase/functions/nuvoor-mockup/motor.js   (lo usa el servidor)
     public/ia/mockup-motor.js                   (lo usan la página del link y la Bandeja)
   Son copias idénticas: tests/nuvoor-crm-mockups-motor.mjs avisa si una cambia y la otra no.
   No usa lienzo ni librerías. Una imagen es { width, height, data } con data en RGBA (como ImageData).
   1 analiza(img)   separa la tela del fondo, mide eje, ancho y cuello
   2 acomoda(...)   propone lugar, tamaño y giro
   3 pinta(...)     pone el diseño sobre la tela: perspectiva, curva, pliegues y luz de la foto */
const Motor = (() => {
  const LIN = new Float32Array(256); for (let i = 0; i < 256; i++) { const c = i / 255; LIN[i] = c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }
  const SRG = new Uint8ClampedArray(4097); for (let i = 0; i <= 4096; i++) { const c = i / 4096; SRG[i] = Math.round(255 * (c <= .0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - .055)); }
  const aS = v => SRG[v <= 0 ? 0 : v >= 1 ? 4096 : (v * 4096) | 0];
  const lim = (v, a, b) => v < a ? a : v > b ? b : v;
  const nueva = (w, h) => { w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h)); return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; };
  /* cambia de tamaño: promedio de área al reducir, interpolado al agrandar. El color va pesado por la transparencia. */
  function escala(img, w, h) {
    const s = nueva(w, h), W = img.width, H = img.height, D = img.data, O = s.data; w = s.width; h = s.height; if (w === W && h === H) { O.set(D); return s; }
    const ejes = (n, N) => { const k = N / n, a = new Int32Array(n + 1), ix = [], pe = []; for (let i = 0; i < n; i++) { a[i] = ix.length; if (k > 1) { const p = i * k, q = Math.min(N, p + k); for (let j = Math.floor(p); j < q; j++) { ix.push(Math.min(N - 1, j)); pe.push((Math.min(q, j + 1) - Math.max(p, j)) / (q - p)); } } else { const p = (i + .5) * k - .5, j = Math.floor(p), f = p - j; ix.push(lim(j, 0, N - 1), lim(j + 1, 0, N - 1)); pe.push(1 - f, f); } } a[n] = ix.length; return { a, ix: Int32Array.from(ix), pe: Float32Array.from(pe) }; };
    const X = ejes(w, W), Y = ejes(h, H);
    let opaca = true; for (let i = 3; i < D.length; i += 4) if (D[i] !== 255) { opaca = false; break; }
    if (opaca) { // sin transparencia: lo mismo, con menos cuentas
      const w3 = w * 3, f3 = new Float32Array(w3), a3 = new Float32Array(w3), XA = X.a, XI = X.ix, XP = X.pe; let u = -1;
      for (let y = 0; y < h; y++) { a3.fill(0); for (let j = Y.a[y]; j < Y.a[y + 1]; j++) { const t = Y.pe[j], yy = Y.ix[j]; if (yy !== u) { u = yy; const o = yy * W * 4; for (let x = 0, c = 0; x < w; x++, c += 3) { let r = 0, g = 0, b = 0; for (let q = XA[x], z = XA[x + 1]; q < z; q++) { const i = o + XI[q] * 4, e = XP[q]; r += D[i] * e; g += D[i + 1] * e; b += D[i + 2] * e; } f3[c] = r; f3[c + 1] = g; f3[c + 2] = b; } } for (let i = 0; i < w3; i++) a3[i] += f3[i] * t; }
        for (let x = 0, o = y * w * 4, c = 0; x < w; x++, o += 4, c += 3) { O[o] = a3[c]; O[o + 1] = a3[c + 1]; O[o + 2] = a3[c + 2]; O[o + 3] = 255; } }
      return s;
    }
    const fila = new Float32Array(w * 4), ac = new Float32Array(w * 4); let ult = -1;
    const lee = y => { if (y === ult) return; ult = y; const o = y * W * 4; for (let x = 0; x < w; x++) { let r = 0, g = 0, b = 0, a = 0; for (let j = X.a[x]; j < X.a[x + 1]; j++) { const i = o + X.ix[j] * 4, t = X.pe[j] * D[i + 3]; r += D[i] * t; g += D[i + 1] * t; b += D[i + 2] * t; a += t; } fila[x * 4] = r; fila[x * 4 + 1] = g; fila[x * 4 + 2] = b; fila[x * 4 + 3] = a; } };
    for (let y = 0; y < h; y++) { ac.fill(0); for (let j = Y.a[y]; j < Y.a[y + 1]; j++) { const t = Y.pe[j]; if (!t) continue; lee(Y.ix[j]); for (let i = 0; i < w * 4; i++) ac[i] += fila[i] * t; } const o = y * w * 4; for (let i = 0; i < w * 4; i += 4) { const a = ac[i + 3]; if (a > .5) { O[o + i] = ac[i] / a; O[o + i + 1] = ac[i + 1] / a; O[o + i + 2] = ac[i + 2] / a; O[o + i + 3] = a; } } }
    return s;
  }
  const med = a => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };

  /* promedio por caja, dos pasadas: se parece a un desenfoque suave y cuesta lo mismo con cualquier radio */
  function caja(src, w, h, r, veces = 2) {
    r = Math.max(1, Math.round(r)); let a = src, b = new Float32Array(w * h); const k = 1 / (2 * r + 1), sc = new Float64Array(w), sal = new Float32Array(w * h);
    for (let n = 0; n < veces; n++) {
      for (let y = 0; y < h; y++) {
        const o = y * w, p = a[o], u = a[o + w - 1]; let s = p * (r + 1); for (let x = 1; x <= r; x++) s += a[o + (x < w ? x : w - 1)];
        for (let x = 0; x < w; x++) { b[o + x] = s * k; s += (x + r + 1 < w ? a[o + x + r + 1] : u) - (x > r ? a[o + x - r] : p); }
      }
      sc.fill(0); for (let y = -r; y <= r; y++) { const o = lim(y, 0, h - 1) * w; for (let x = 0; x < w; x++) sc[x] += b[o + x]; }
      for (let y = 0; y < h; y++) { const o = y * w, e = Math.min(h - 1, y + r + 1) * w, f = Math.max(0, y - r) * w; for (let x = 0; x < w; x++) { sal[o + x] = sc[x] * k; sc[x] += b[e + x] - b[f + x]; } }
      a = sal;
    }
    return sal;
  }
  const lab = (r, g, b) => { const R = LIN[r], G = LIN[g], B = LIN[b], f = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + .1379; const X = f((.4124 * R + .3576 * G + .1805 * B) / .9505), Y = f(.2126 * R + .7152 * G + .0722 * B), Z = f((.0193 * R + .1192 * G + .9505 * B) / 1.089); return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)]; };

  function grupos(P, idx, k) { // k-medias con arranque repartido
    if (!idx.length) return [];
    const C = []; const s = [...idx].sort((a, b) => P[a * 3] - P[b * 3]);
    for (let i = 0; i < k; i++) { const j = s[Math.floor((i + .5) * s.length / k)]; C.push([P[j * 3], P[j * 3 + 1], P[j * 3 + 2], 0, 0]); }
    for (let n = 0; n < 7; n++) {
      const A = C.map(() => [0, 0, 0, 0, 0]);
      for (const i of idx) { let m = 0, d0 = 1e9; for (let c = 0; c < C.length; c++) { const d = dist(P, i, C[c]); if (d < d0) { d0 = d; m = c; } } const a = A[m]; a[0] += P[i * 3]; a[1] += P[i * 3 + 1]; a[2] += P[i * 3 + 2]; a[3]++; a[4] += d0; }
      A.forEach((a, c) => { if (a[3]) C[c] = [a[0] / a[3], a[1] / a[3], a[2] / a[3], a[3] / idx.length, Math.sqrt(a[4] / a[3])]; else C[c][3] = 0; });
    }
    return C.filter(c => c[3] > .02);
  }
  /* la claridad pesa menos que el color: una sombra en la tela sigue siendo tela */
  const dist = (P, i, c) => { const a = P[i * 3] - c[0], b = P[i * 3 + 1] - c[1], d = P[i * 3 + 2] - c[2]; return a * a * .45 + b * b * 1.5 + d * d * 1.5; };
  const dist2 = (a, b) => (a[0] - b[0]) ** 2 * .45 + (a[1] - b[1]) ** 2 * 1.5 + (a[2] - b[2]) ** 2 * 1.5;

  function componente(m, w, h, sx, sy) { // sólo lo que está unido al centro, y sin hoyos
    const q = new Int32Array(w * h), v = new Uint8Array(w * h); let a = 0, b = 0;
    for (let y = sy - 4; y <= sy + 4; y++) for (let x = sx - 4; x <= sx + 4; x++) { const i = y * w + x; if (m[i] && !v[i]) { v[i] = 1; q[b++] = i; } }
    while (a < b) { const i = q[a++], x = i % w; if (x && m[i - 1] && !v[i - 1]) { v[i - 1] = 1; q[b++] = i - 1; } if (x < w - 1 && m[i + 1] && !v[i + 1]) { v[i + 1] = 1; q[b++] = i + 1; } if (i >= w && m[i - w] && !v[i - w]) { v[i - w] = 1; q[b++] = i - w; } if (i < w * h - w && m[i + w] && !v[i + w]) { v[i + w] = 1; q[b++] = i + w; } }
    const f = new Uint8Array(w * h); a = b = 0; const mete = i => { if (!v[i] && !f[i]) { f[i] = 1; q[b++] = i; } };
    for (let x = 0; x < w; x++) { mete(x); mete(w * h - w + x); } for (let y = 0; y < h; y++) { mete(y * w); mete(y * w + w - 1); }
    while (a < b) { const i = q[a++], x = i % w; if (x) mete(i - 1); if (x < w - 1) mete(i + 1); if (i >= w) mete(i - w); if (i < w * h - w) mete(i + w); }
    const r = new Uint8Array(w * h); let n = 0; for (let i = 0; i < w * h; i++) if (!f[i]) { r[i] = 1; n++; } return { r, n };
  }

  function adelgaza(m, w, h, r, quita) { // encoge (o engorda) la silueta r pixeles
    let a = m; const q = quita ? 1 : 0;
    for (let n = 0; n < r; n++) { const b = a.slice(); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (a[i] === q && ((x && a[i - 1] !== q) || (x < w - 1 && a[i + 1] !== q) || (y && a[i - w] !== q) || (y < h - 1 && a[i + w] !== q))) b[i] = 1 - q; } a = b; }
    return a;
  }
  function segmenta(img, W, H, centro) {
    const w = 168, h = Math.round(w * H / W), d = escala(img, w, h).data, P = new Float32Array(w * h * 3);
    for (let i = 0; i < w * h; i++) { const l = lab(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]); P[i * 3] = l[0]; P[i * 3 + 1] = l[1]; P[i * 3 + 2] = l[2]; }
    const sx = Math.round(lim(centro[0], .06, .94) * w), sy = Math.round(lim(centro[1], .06, .94) * h);
    let fi = [], bi = [];
    for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) { const e = ((xx - sx) / (w * .15)) ** 2 + ((yy - sy) / (h * .15)) ** 2; if (e < 1) fi.push(yy * w + xx); else if (xx < w * .05 || xx > w * .95 || yy < h * .045 || yy > h * .955) bi.push(yy * w + xx); }
    let F = grupos(P, fi, 3), B = grupos(P, bi, 6), M, sep = 0;
    // un color del marco que es igual al de la tela: la prenda se sale de la foto, ese grupo no cuenta como fondo
    const limpia = () => { const B2 = B.filter(b => Math.min(...F.map(f => dist2(f, b))) > 60); if (B2.length) B = B2; };
    limpia();
    let pr = new Float32Array(w * h);
    for (let n = 0; n < 4; n++) {
      for (let i = 0; i < w * h; i++) { let a = 1e9, b = 1e9; for (const f of F) a = Math.min(a, dist(P, i, f) / (1 + f[4] * .05)); for (const g of B) b = Math.min(b, dist(P, i, g) / (1 + g[4] * .05)); pr[i] = 1 / (1 + Math.exp(-lim((b - a) / 34, -9, 9))); }
      const s = caja(pr, w, h, 1, 1), m = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) m[i] = s[i] > .5 ? 1 : 0;
      M = componente(m, w, h, sx, sy);
      // corta puentes delgados: un reflejo del piso que toca el cuello no es playera
      const fl = componente(adelgaza(M.r, w, h, 4, true), w, h, sx, sy); if (fl.n > M.n * .3) { const g = adelgaza(fl.r, w, h, 6, false); let c = 0; for (let i = 0; i < w * h; i++) { M.r[i] = M.r[i] && g[i] ? 1 : 0; c += M.r[i]; } M.n = c; }
      if (M.n < w * h * .03) break;
      if (n < 3) { fi = []; bi = []; for (let i = 0; i < w * h; i += 2) (M.r[i] ? fi : bi).push(i); const F2 = grupos(P, fi, 3), B2 = grupos(P, bi, 6); if (F2.length && B2.length) { F = F2; B = B2; limpia(); } }
    }
    // contraste medido en la orilla: qué tan distinto es lo de adentro de lo de afuera
    const or = []; for (let y = 4; y < h - 4; y++) for (let x2 = 4; x2 < w - 4; x2++) { const i = y * w + x2; if (!M.r[i]) continue; for (const o of [1, -1, w, -w]) if (!M.r[i + o] && !M.r[i + 3 * o] && M.r[i - 3 * o]) { const a = (i - 3 * o) * 3, b = (i + 3 * o) * 3; or.push(Math.sqrt((P[a] - P[b]) ** 2 * .45 + (P[a + 1] - P[b + 1]) ** 2 * 1.5 + (P[a + 2] - P[b + 2]) ** 2 * 1.5)); } }
    or.sort((a, b) => a - b); sep = or.length ? or[Math.floor(or.length * .3)] : 0;
    return { w, h, m: M.r, area: M.n / (w * h), sep };
  }

  function filtroGuiado(G, S, W, H, r, e) { // pega la orilla de la máscara a la orilla de la foto (coeficientes a la mitad, guía completa)
    const w = W >> 1, h = H >> 1, n = w * h, g = new Float32Array(n), p0 = new Float32Array(n), gg = new Float32Array(n), gp = new Float32Array(n);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, j = 2 * y * W + 2 * x; g[i] = (G[j] + G[j + 1] + G[j + W] + G[j + W + 1]) * .25; p0[i] = S.m[Math.min(S.h - 1, (y * S.h / h) | 0) * S.w + Math.min(S.w - 1, (x * S.w / w) | 0)]; }
    const p = caja(p0, w, h, w / 300, 1); r /= 2; for (let i = 0; i < n; i++) { gg[i] = g[i] * g[i]; gp[i] = g[i] * p[i]; }
    const mg = caja(g, w, h, r, 1), mp = caja(p, w, h, r, 1), cg = caja(gg, w, h, r, 1), cp = caja(gp, w, h, r, 1), a = new Float32Array(n), b = new Float32Array(n);
    for (let i = 0; i < n; i++) { a[i] = (cp[i] - mg[i] * mp[i]) / (cg[i] - mg[i] * mg[i] + e); b[i] = mp[i] - a[i] * mg[i]; }
    const ma = caja(a, w, h, r, 1), mb = caja(b, w, h, r, 1), o = new Float32Array(W * H);
    for (let y = 0; y < H; y++) { const fy = lim((y - .5) / 2, 0, h - 1), y0 = fy | 0, ty = fy - y0, q = y0 * w, q2 = Math.min(h - 1, y0 + 1) * w; for (let x = 0; x < W; x++) { const fx = lim((x - .5) / 2, 0, w - 1), x0 = fx | 0, x1 = x0 < w - 1 ? x0 + 1 : x0, tx = fx - x0, c0 = (1 - tx) * (1 - ty), c1 = tx * (1 - ty), c2 = (1 - tx) * ty, c3 = tx * ty, i = y * W + x; o[i] = lim(((ma[q + x0] * c0 + ma[q + x1] * c1 + ma[q2 + x0] * c2 + ma[q2 + x1] * c3) * G[i] + mb[q + x0] * c0 + mb[q + x1] * c1 + mb[q2 + x0] * c2 + mb[q2 + x1] * c3 - .2) / .6, 0, 1); } }
    return o;
  }

  function mide(S) { // eje, ancho del cuerpo y cuello, en fracciones del ancho y del alto
    const { w, h, m } = S, filas = []; let y0 = -1, y1 = 0;
    for (let y = 0; y < h; y++) { // el tramo más largo de tela en el renglón
      let b = [0, 0], a = -1; for (let x = 0; x <= w; x++) { const t = x < w && m[y * w + x]; if (t && a < 0) a = x; if (!t && a >= 0) { if (x - a > b[1] - b[0]) b = [a, x]; a = -1; } }
      if (b[1] - b[0] > w * .06) { if (y0 < 0) y0 = y; y1 = y; filas.push([y, b[0], b[1]]); }
    }
    if (filas.length < h * .15) return null;
    const alto = y1 - y0, cu = filas.filter(f => f[0] > y0 + alto * .48 && f[0] < y0 + alto * .92); if (cu.length < 6) return null;
    const ancho = med(cu.map(f => f[2] - f[1]));
    const bu = cu.filter(f => Math.abs(f[2] - f[1] - ancho) < ancho * .22); let sy = 0, sc = 0, n = bu.length || 1; bu.forEach(f => { sy += f[0]; sc += (f[1] + f[2]) / 2; }); sy /= n; sc /= n;
    let a = 0, b = 0; bu.forEach(f => { a += (f[0] - sy) * ((f[1] + f[2]) / 2 - sc); b += (f[0] - sy) ** 2; }); const k = (b ? a / b : 0) * .75;
    const eje = y => sc + k * (y - sy); let cuello = y0; for (let y = y0; y < y1; y++) { const x = Math.round(eje(y)); if (x >= 0 && x < w && m[y * w + x]) { cuello = y; break; } }
    const disp = bu.length / cu.length, toca = filas.filter(f => f[1] < 2 || f[2] > w - 2).length / filas.length;
    const hombro = Math.max(...filas.filter(f => f[0] < y0 + alto * .5).map(f => f[2] - f[1]));
    return { cx: eje(cuello + (y1 - cuello) * .3) / w, linea: [sc, sy, k, w, h], eje: y => (sc + k * (y * h - sy)) / w, k: k * h / w, giro: -Math.atan(k) * 180 / Math.PI, ancho: ancho / w, arriba: y0 / h, cuello: cuello / h, abajo: y1 / h, disp, toca, manga: hombro / ancho };
  }

  /* Las medidas de una foto se guardan (unos 5 KB) para no volver a buscar la prenda cada vez que se pinta. */
  const L64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  function medidas(an) {
    const S = an.S; let t = '', v = 0, k = 0; for (let i = 0; i < S.m.length; i++) { v = v * 2 + S.m[i]; if (++k === 6) { t += L64[v]; v = k = 0; } } if (k) t += L64[v * 2 ** (6 - k)];
    const M = an.M ? { ...an.M } : null; if (M) delete M.eje; return { v: 1, w: S.w, h: S.h, area: S.area, sep: S.sep, m: t, M, seguro: an.seguro, nota: an.nota };
  }
  function revive(p) {
    if (!p || p.v !== 1 || !(p.w > 20 && p.w < 400 && p.h > 20 && p.h < 900) || typeof p.m !== 'string' || p.m.length !== Math.ceil(p.w * p.h / 6)) return null;
    const m = new Uint8Array(p.w * p.h); for (let i = 0; i < p.m.length; i++) { const v = L64.indexOf(p.m[i]); if (v < 0) return null; for (let j = 0; j < 6; j++) if (i * 6 + j < m.length) m[i * 6 + j] = (v >> (5 - j)) & 1; }
    const M = p.M ? { ...p.M } : null; if (M) { const [sc, sy, k, w, h] = M.linea; M.eje = y => (sc + k * (y * h - sy)) / w; } return { S: { w: p.w, h: p.h, m, area: p.area, sep: p.sep }, M, seguro: !!p.seguro, nota: String(p.nota || '') };
  }

  function analiza(img, op = {}) {
    const iw = img.width, ih = img.height, e = Math.min(1, (op.max || 1500) / Math.max(iw, ih)), W = Math.round(iw * e), H = Math.round(ih * e);
    const foto = W === iw ? img : escala(img, W, H), D = foto.data, n = W * H, L = new Float32Array(n);
    for (let i = 0; i < n; i++) L[i] = .2126 * LIN[D[i * 4]] + .7152 * LIN[D[i * 4 + 1]] + .0722 * LIN[D[i * 4 + 2]];
    let S, M = null, seguro = false, mas = new Float32Array(n).fill(1), nota = '';
    if (op.alfa) { // foto de catálogo: la silueta ya viene preparada
      const A = escala(op.alfa, W, H).data; for (let i = 0; i < n; i++) mas[i] = A[i * 4] / 255;
      const w = 168, h = Math.round(w * H / W), a2 = escala(op.alfa, w, h).data; S = { w, h, m: new Uint8Array(w * h), sep: 99, area: .5 }; for (let i = 0; i < w * h; i++) S.m[i] = a2[i * 4] > 128 ? 1 : 0;
      M = mide(S); seguro = !!M;
    } else {
      const ya = revive(op.medidas);
      if (ya) ({ S, M, seguro, nota } = ya); else {
      S = segmenta(foto, W, H, op.centro || [.5, .52]); M = S.area > .04 ? mide(S) : null;
      const razones = []; if (!M) razones.push('no distingo la prenda del fondo'); else { if (S.sep < 8) razones.push('la tela y el fondo son casi del mismo color'); if (S.area < .09) razones.push('sólo distingo una parte de la prenda'); if (S.area > .86) razones.push('la prenda llena toda la foto'); if (M.disp < .6) razones.push('la silueta no es pareja: puede estar doblada o tapada'); if (M.toca > .45) razones.push('la prenda se sale de la foto'); if (Math.abs(M.giro) > 24) razones.push('la prenda está muy girada'); }
      seguro = !razones.length; nota = razones.join('; '); }
      if (M) { const g = new Float32Array(n), CB = new Float32Array(4097); for (let i = 0; i <= 4096; i++) CB[i] = Math.cbrt(i / 4096); for (let i = 0; i < n; i++) g[i] = CB[(L[i] * 4096) | 0]; mas = filtroGuiado(g, S, W, H, W / 130, 6e-4); }
    }
    // color de la tela y luz de la foto
    const mu = [[], [], []], lu = []; const X = M ? M.cx * W : W / 2, Y = M ? (M.cuello + (M.abajo - M.cuello) * .42) * H : H / 2, ra = (M ? M.ancho * W : W * .5) * .36;
    for (let y = Y - ra; y < Y + ra; y += 5) for (let xx = X - ra; xx < X + ra; xx += 5) { const a = xx | 0, b = y | 0; if (a < 0 || b < 0 || a >= W || b >= H) continue; const i = b * W + a; if (mas[i] < .8) continue; mu[0].push(LIN[D[i * 4]]); mu[1].push(LIN[D[i * 4 + 1]]); mu[2].push(LIN[D[i * 4 + 2]]); lu.push(L[i]); }
    const tela = mu.map(a => a.length ? med(a) : .5), Lt = lu.length ? med(lu) : .5; const todo = []; for (let i = 0; i < n; i += 97) todo.push(L[i]); todo.sort((a, b) => a - b); const p97 = todo[Math.floor(todo.length * .97)];
    const mx = Math.max(...tela), mn = Math.min(...tela), sat = mx > 0 ? (mx - mn) / mx : 0, clara = Lt > .34 && sat < .3;
    const E = clara ? lim(Lt / .86, .45, 1.08) : lim(Math.max(p97, Lt * 1.15), .58, .98), tinte = clara ? tela.map(c => lim(c / Lt, .85, 1.15)) : [1, 1, 1];
    // relieve: la sombra suave de la tela hace de mapa de alturas
    const Ls = caja(L, W, H, W / 520, 1), Lb = caja(L, W, H, W / 74), gx = new Float32Array(n), gy = new Float32Array(n), b0 = Lt + .02;
    for (let y = 1; y < H - 1; y++) for (let xx = 1; xx < W - 1; xx++) { const i = y * W + xx; gx[i] = (Lb[i + 1] - Lb[i - 1]) / b0; gy[i] = (Lb[i + W] - Lb[i - W]) / b0; }
    return { W, H, D, L, Ls, gx, gy, mas, foto, M, S, seguro, nota, tela, Lt, sat, clara, E, tinte, alfa: !!op.alfa };
  }

  /* ---- diseño del cliente ---- */
  function diseno(img, quita, max) {
    const iw = img.width, ih = img.height, e = Math.min(1, (max || 1400) / Math.max(iw, ih)), w = Math.round(iw * e), h = Math.round(ih * e);
    const a = escala(img, w, h).data, n = w * h; let transp = 0; for (let i = 3; i < a.length; i += 64) if (a[i] < 20) transp++; transp /= (a.length / 64);
    // fondo parejo: las cuatro esquinas se parecen entre sí
    const esq = [[1, 1], [w - 2, 1], [1, h - 2], [w - 2, h - 2]].map(([p, q]) => { const i = (lim(q, 0, h - 1) * w + lim(p, 0, w - 1)) * 4; return [a[i], a[i + 1], a[i + 2], a[i + 3]]; }), f = [0, 1, 2].map(k => med(esq.map(v => v[k])));
    const parejo = esq.every(v => v[3] > 240 && Math.abs(v[0] - f[0]) + Math.abs(v[1] - f[1]) + Math.abs(v[2] - f[2]) < 34), conFondo = transp < .01 && parejo; let quitado = false;
    if (conFondo && quita !== false) {
      const di = i => Math.max(Math.abs(a[i * 4] - f[0]), Math.abs(a[i * 4 + 1] - f[1]), Math.abs(a[i * 4 + 2] - f[2])), v = new Uint8Array(n), q = new Int32Array(n); let s = 0, t = 0; const U = 46, mete = i => { if (!v[i] && di(i) < U) { v[i] = 1; q[t++] = i; } };
      for (let i = 0; i < w; i++) { mete(i); mete(n - w + i); } for (let y = 0; y < h; y++) { mete(y * w); mete(y * w + w - 1); }
      while (s < t) { const i = q[s++], xx = i % w; if (xx) mete(i - 1); if (xx < w - 1) mete(i + 1); if (i >= w) mete(i - w); if (i < n - w) mete(i + w); }
      // hoyos encerrados del mismo color (el centro de una O): sólo si son casi idénticos al fondo
      for (let i = 0; i < n; i++) if (!v[i] && di(i) < 9) v[i] = 1;
      for (let i = 0; i < n; i++) if (v[i]) { const k = di(i); a[i * 4 + 3] = k < 14 ? 0 : Math.round(255 * (k - 14) / (U - 14)); }
      // la orilla lleva color del fondo mezclado: se le quita
      for (let i = 0; i < n; i++) { const al = a[i * 4 + 3] / 255; if (al > 0 && al < 1) for (let k = 0; k < 3; k++) a[i * 4 + k] = lim((a[i * 4 + k] - f[k] * (1 - al)) / al, 0, 255); }
      quitado = true;
    }
    let x0 = w, y0 = h, x1 = 0, y1 = 0; for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) if (a[(y * w + xx) * 4 + 3] > 20) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 <= x0 || y1 <= y0) { x0 = y0 = 0; x1 = w - 1; y1 = h - 1; }
    const t = nueva(x1 - x0 + 1, y1 - y0 + 1); for (let y = 0; y < t.height; y++) { const o = ((y + y0) * w + x0) * 4; t.data.set(a.subarray(o, o + t.width * 4), y * t.width * 4); }
    return { c: t, r: t.height / t.width, px: (x1 - x0 + 1) / e, conFondo, quitado, transp, niveles: [] };
  }
  function nivel(ds, anchoPx) { // copia ya reducida al tamaño de salida: sin dientes de sierra
    let k = 0, w = ds.c.width; while (w > anchoPx * 1.6 && w > 64) { w /= 2; k++; }
    for (let j = ds.niveles.length; j <= k; j++) { const p = j ? ds.niveles[j - 1].c : ds.c, c = j ? escala(p, p.width / 2, p.height / 2) : p, d = c.data, n = c.width * c.height, f = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const a = d[i * 4 + 3] / 255; f[i * 4] = LIN[d[i * 4]] * a; f[i * 4 + 1] = LIN[d[i * 4 + 1]] * a; f[i * 4 + 2] = LIN[d[i * 4 + 2]] * a; f[i * 4 + 3] = a; } ds.niveles.push({ c, f, w: c.width, h: c.height }); }
    return ds.niveles[k];
  }

  /* ---- lugar ---- A = {cx,cy,w en fracción del ancho de la foto; giro en grados; esq; curva; pliegue} */
  function acomoda(an, r, zona = 'pecho') {
    const M = an.M, P = an.H / an.W, A = { giro: 0, esq: [[0, 0], [0, 0], [0, 0], [0, 0]], curva: 0, pliegue: 1 };
    if (!M) return { ...A, cx: .5, cy: .5, w: .34 };
    const alto = (M.abajo - M.cuello) * P, z = { pecho: [.54, .47, .14], grande: [.72, .66, .12], bolsillo: [.19, .17, .17], gorra: [.44, .3, .2] }[zona];
    let w = Math.min(M.ancho * z[0], alto * z[1] / r); A.giro = M.giro; A.w = w;
    const g = A.giro * Math.PI / 180, ce = M.cuello * P + alto * z[2] + w * r / 2; A.cy = ce / P; A.cx = M.eje(A.cy) + (zona === 'bolsillo' ? M.ancho * .2 * Math.cos(g) : 0);
    if (zona === 'gorra') A.curva = .35; return A;
  }
  function esquinas(A, r, W) { // en pixeles de la foto
    const g = A.giro * Math.PI / 180, c = Math.cos(g), s = Math.sin(g), w = A.w * W / 2, h = w * r;
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b], i) => { const x = a * w + A.esq[i][0] * A.w * W, y = b * h + A.esq[i][1] * A.w * W; return [x * c - y * s, x * s + y * c]; });
  }
  function homografia(q) { // cuadro unitario → cuatro esquinas, e inversa
    const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q, sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3, d1 = x1 - x2, d2 = x3 - x2, e1 = y1 - y2, e2 = y3 - y2, D = d1 * e2 - d2 * e1; if (Math.abs(D) < 1e-6) return null;
    const g = (sx * e2 - d2 * sy) / D, h = (d1 * sy - sx * e1) / D, a = x1 - x0 + g * x1, b = x3 - x0 + h * x3, c = x0, d = y1 - y0 + g * y1, e = y3 - y0 + h * y3, f = y0;
    return { m: [a, b, c, d, e, f, g, h], i: [e - f * h, c * h - b, b * f - c * e, f * g - d, a - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d] };
  }
  const punto = (m, u, v) => { const k = m[6] * u + m[7] * v + 1; return [(m[0] * u + m[1] * v + m[2]) / k, (m[3] * u + m[4] * v + m[5]) / k]; };

  const TEC = { // cuánto deja ver la tela, qué tanto relieve sigue y cómo brilla
    dtf: { n: 'DTF', fino: .45, hondo: 1, brillo: .05, op: .99 }, serigrafia: { n: 'Serigrafía', fino: 1, hondo: 1, brillo: 0, op: .955 }, vinil: { n: 'Vinil textil', fino: .2, hondo: .95, brillo: .1, op: 1 }, sublimacion: { n: 'Sublimación', fino: 1, hondo: 1, brillo: 0, op: .97, multiplica: 1 }, bordado: { n: 'Bordado', fino: .6, hondo: 1, brillo: .03, op: 1, hilo: 1 }
  };

  /* ---- color de la tela ---- */
  function tine(an, hex) { const t = [1, 3, 5].map(i => LIN[parseInt(hex.slice(i, i + 2), 16)]), k = .2126 * t[0] + .7152 * t[1] + .0722 * t[2], osc = k < .12; return { t, osc }; }
  function base(an, color) { // foto con la tela del color pedido (se guarda: sólo cambia al cambiar de color)
    if (an.cBase && an.cColor === (color || '')) return an.cBase; const n = an.W * an.H, B = new Float32Array(n * 3), D = an.D; an.cColor = color || ''; const T = color ? tine(an, color) : null;
    for (let i = 0; i < n; i++) { const m = T ? an.mas[i] : 0, r = LIN[D[i * 4]], g = LIN[D[i * 4 + 1]], b = LIN[D[i * 4 + 2]]; if (m < .004) { B[i * 3] = r; B[i * 3 + 1] = g; B[i * 3 + 2] = b; continue; } const s = an.L[i] / an.Lt, q = T.osc ? Math.pow(s, 1.25) : s, lu = T.osc ? .012 * Math.pow(s, 3) : 0; for (let k = 0; k < 3; k++) { const o = k === 0 ? r : k === 1 ? g : b, v = T.t[k] * q * an.E * an.tinte[k] * (T.osc ? 1.15 : 1) + lu; B[i * 3 + k] = o + (v - o) * m; } }
    an.cTela = T ? T : null; return an.cBase = B;
  }

  /* ---- pinta ---- */
  function pinta(an, ds, A, op = {}) {
    const { W, H, L, Ls, gx, gy, mas } = an, T = TEC[op.tec || 'dtf'], B = base(an, op.color), sal = op.sal && op.sal.width === W && op.sal.height === H ? op.sal : nueva(W, H), O = sal.data, n = W * H; for (let i = 0; i < n; i++) { O[i * 4] = aS(B[i * 3]); O[i * 4 + 1] = aS(B[i * 3 + 1]); O[i * 4 + 2] = aS(B[i * 3 + 2]); O[i * 4 + 3] = 255; }
    let fuera = 0, dentro = 0;
    if (ds && !op.sinDiseno) {
      const q = esquinas(A, ds.r, W), cx = A.cx * W, cy = A.cy * H, Hm = homografia(q); if (Hm) {
        const nv = nivel(ds, A.w * W), { f, w, h } = nv, m = Hm.i, am = Math.abs(A.curva) * .9, th = am * Math.PI / 2.2, st = Math.sin(th), bow = A.curva * .1;
        const K = A.pliegue * W * W * .00012, tope = W * .012, xs = q.map(p => p[0]), ys = q.map(p => p[1]), ex = W * .02 + Math.abs(bow) * A.w * W * ds.r * 1.2, x0 = lim(Math.floor(cx + Math.min(...xs) - ex), 1, W - 2), x1 = lim(Math.ceil(cx + Math.max(...xs) + ex), 1, W - 2), y0 = lim(Math.floor(cy + Math.min(...ys) - ex), 1, H - 2), y1 = lim(Math.ceil(cy + Math.max(...ys) + ex), 1, H - 2);
        const e0 = .012, Lt = an.Lt, E = an.E, clip = op.recorta !== false && an.M && (an.seguro || an.alfa), ppcm = op.ppcm || W / 60, hilo = Math.max(1.5, ppcm * .09);
        const toma = (u, v) => { const X = u * w - .5, Y = v * h - .5, a = Math.floor(X), b = Math.floor(Y), p = X - a, r = Y - b; R = G = Z = Q = 0; for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const xx = a + i, yy = b + j; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const t = (i ? p : 1 - p) * (j ? r : 1 - r), o = (yy * w + xx) * 4; R += f[o] * t; G += f[o + 1] * t; Z += f[o + 2] * t; Q += f[o + 3] * t; } };
        let R = 0, G = 0, Z = 0, Q = 0;
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const i = y * W + x, px = x - cx + lim(gx[i] * K, -tope, tope), py = y - cy + lim(gy[i] * K, -tope, tope);
          const d = m[6] * px + m[7] * py + m[8]; if (!d) continue; let u = (m[0] * px + m[1] * py + m[2]) / d, v = (m[3] * px + m[4] * py + m[5]) / d;
          if (am > .01) { const s = 2 * u - 1; if (Math.abs(s * st) >= 1) continue; v -= bow * (1 - s * s) - bow * .5; u = .5 + Math.asin(s * st) / (2 * th); }
          if (u < -.01 || v < -.01 || u > 1.01 || v > 1.01) continue; toma(u, v); let al = Q; if (al < .004) { continue; } dentro += al; if (mas[i] < .5) fuera += al; if (clip) al *= mas[i];
          // luz de la foto en ese punto: lo hondo de los pliegues y lo fino del tejido, cada técnica deja ver lo suyo
          const gr = (Ls[i] + e0) / (Lt + e0), fi = (L[i] + e0) / (Ls[i] + e0); let s = lim(1 + (gr - 1) * T.hondo, .12, 1.5) * lim(1 + (fi - 1) * T.fino, .6, 1.4); if (!an.clara) s = Math.pow(s, an.Lt < .08 ? .55 : .8); if (s > 1) s = 1 + (s - 1) * .75;
          const nq = 1 / Q; let r = R * nq, g = G * nq, b = Z * nq, br = T.brillo * Math.max(0, gr - 1.02) * 1.2;
          if (T.hilo) { const du = (u - .5) * A.w * W, dv = (v - .5) * A.w * W * ds.r, lm = r * .3 + g * .59 + b * .11, an2 = lm > .3 ? .7 : -.7, fz = Math.sin((du * Math.cos(an2) + dv * Math.sin(an2)) * 2 * Math.PI / (hilo * 2)); s *= .84 + .2 * fz; const Q0 = Q; toma(u - 1.6 / (A.w * W), v - 1.6 / (A.w * W * ds.r)); s *= 1 + lim((Q0 - Q) * .5, -.4, .35); Q = Q0; }
          const o = i * 3, t = al * T.op, a4 = i * 4;
          if (T.multiplica) { O[a4] = aS(B[o] * (1 + (r - 1) * t)); O[a4 + 1] = aS(B[o + 1] * (1 + (g - 1) * t)); O[a4 + 2] = aS(B[o + 2] * (1 + (b - 1) * t)); }
          else { const c = E * s; O[a4] = aS(B[o] + (r * c * an.tinte[0] + br - B[o]) * t); O[a4 + 1] = aS(B[o + 1] + (g * c * an.tinte[1] + br - B[o + 1]) * t); O[a4 + 2] = aS(B[o + 2] + (b * c * an.tinte[2] + br - B[o + 2]) * t); }
        }
      }
    }
    return { c: sal, fuera: dentro ? fuera / dentro : 0 };
  }
  function pierde(an, ds, color) { // qué parte del diseño es casi del color de la tela y no se vería
    const k = nivel(ds, 120), f = k.f, c8 = color ? [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16)) : an.tela.map(v => aS(v / an.E)), t = lab(...c8); let a = 0, b = 0; for (let i = 0; i < k.w * k.h; i++) { const q = f[i * 4 + 3]; if (q < .5) continue; const l = lab(aS(f[i * 4] / q), aS(f[i * 4 + 1] / q), aS(f[i * 4 + 2] / q)); a++; if (Math.hypot(l[0] - t[0], l[1] - t[1], l[2] - t[2]) < 16) b++; } return a ? b / a : 0;
  }
  const nombreColor = an => { const [r, g, b] = an.tela.map(v => aS(v)), l = lab(r, g, b), c = Math.hypot(l[1], l[2]), h = (Math.atan2(l[2], l[1]) * 180 / Math.PI + 360) % 360; if (c < 11) return l[0] > 70 ? 'blanca' : l[0] > 30 ? 'gris' : 'negra'; if (l[0] < 22 && c < 20) return 'negra'; if (h < 20 || h > 345) return l[0] > 62 ? 'rosa' : 'roja'; if (h < 48) return l[0] > 62 ? 'rosa' : 'roja'; if (h < 75) return 'naranja'; if (h < 105) return 'amarilla'; if (h < 190) return 'verde'; if (h < 300) return l[0] < 32 ? 'azul marino' : 'azul'; return 'morada'; };
  return { analiza, diseno, acomoda, pinta, esquinas, TEC, nombreColor, pierde, medidas, escala, nueva, lim };
})();
globalThis.NuvoorMotor = Motor;
