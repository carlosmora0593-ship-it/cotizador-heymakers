/* Nuvoor Pre-Press · El motor de trazo: quitar el fondo, pasar a líneas, contorno de corte, base blanca y acomodo por forma.

   Corre aparte de la pantalla (trabajo.js) para que el teléfono no se trabe. No toca la página, no sube nada ni pide nada de fuera:
   recibe puntos de color y regresa puntos de color o líneas. Medidas en milímetros, con el origen arriba a la izquierda.
   Usa Clipper 6.4.2 (public/vendor), que va cargado antes que este archivo. */
(function (self) {
'use strict';
const CLIPPER_SCALE = 1000;      /* una unidad de Clipper es una milésima de milímetro */
let listo = false;
/* Clipper avisa sus errores con un alert(): aquí se vuelven un error que se puede atrapar */
function clipper() { const C = self.ClipperLib; if (!C) throw Error('Falta ClipperLib'); if (!listo) { C.Error = (m) => { throw Error('ClipperLib: ' + m); }; listo = true; } return C; }

/* ================= QUITAR EL FONDO ================= */
const LEJOS = Math.sqrt(3) * 255, dif2 = (d, i, c) => { const r = d[i] - c[0], g = d[i + 1] - c[1], b = d[i + 2] - c[2]; return r * r + g * g + b * b; };
/* De qué color es el fondo, viendo la orilla. parejo: qué parte de la orilla es de ese color (una foto da poco).
   tol: la tolerancia que conviene, según cuánto varía (un JPG trae ruido, un PNG casi no). claro: la orilla ya es transparente. */
function fondoDe(img) {
  const { width: w, height: h, data: d } = img, C = new Map(), P = []; let claro = 0;
  const ve = (x, y) => { const i = (y * w + x) * 4; P.push(i); if (d[i + 3] < 8) { claro++; return; } const k = ((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4), s = C.get(k) || [0, 0, 0, 0]; s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; s[3]++; C.set(k, s); };
  for (let x = 0; x < w; x++) { ve(x, 0); ve(x, h - 1); } for (let y = 1; y < h - 1; y++) { ve(0, y); ve(w - 1, y); }
  if (claro > P.length * 0.6) return { claro: true, parejo: 1, tol: 8, c: null };
  let m = null; C.forEach((s) => { if (!m || s[3] > m[3]) m = s; }); let c = [m[0] / m[3], m[1] / m[3], m[2] / m[3]];
  const D = P.filter((i) => d[i + 3] >= 8).map((i) => Math.sqrt(dif2(d, i, c))).sort((a, b) => a - b), cerca = D.filter((x) => x <= 0.22 * LEJOS);
  const p95 = cerca.length ? cerca[Math.floor((cerca.length - 1) * 0.95)] : 0;
  return { c: c.map(Math.round), parejo: cerca.length / Math.max(1, D.length), tol: Math.round(clamp(p95 / LEJOS * 160 + 7, 8, 30)), claro: false };
}
/* Borra los colores «refs» y deja transparencia de verdad. todo: también los huecos de adentro (la «o», la «A»); si no, sólo lo que
   toca la orilla o lo que la persona señaló con el dedo (puntos, de 0 a 1). Las manchitas sueltas del dibujo se respetan.
   Trabaja sobre los mismos datos que recibe, para no gastar el doble de memoria en un teléfono. */
function quitaFondo(img, { tol = 15, todo = true, refs = [], puntos = [], orilla = 0 } = {}) {
  const { width: w, height: h, data: d } = img, T = w * h, t = clamp(tol, 0, 100) / 100 * LEJOS, t2 = t * t, m = new Uint8Array(T), cola = new Int32Array(T), minimo = Math.max(4, Math.round(T * 0.000015)), se = new Set(puntos.map((p) => clamp(Math.round(p.fy * h), 0, h - 1) * w + clamp(Math.round(p.fx * w), 0, w - 1)));
  let quito = 0;
  for (let p = 0, i = 0; p < T; p++, i += 4) { if (d[i + 3] < 8) { m[p] = 1; continue; } for (let k = 0; k < refs.length; k++) if (dif2(d, i, refs[k]) <= t2) { m[p] = 1; break; } }
  for (let p0 = 0; p0 < T; p0++) {
    if (m[p0] !== 1) continue; let a = 0, z = 0, orilla = false, toco = false; m[p0] = 2; cola[z++] = p0;
    while (a < z) { const p = cola[a++], x = p % w, y = (p - x) / w; if (!x || !y || x === w - 1 || y === h - 1) orilla = true; if (se.size && se.has(p)) toco = true;
      if (x > 0 && m[p - 1] === 1) { m[p - 1] = 2; cola[z++] = p - 1; } if (x < w - 1 && m[p + 1] === 1) { m[p + 1] = 2; cola[z++] = p + 1; }
      if (y > 0 && m[p - w] === 1) { m[p - w] = 2; cola[z++] = p - w; } if (y < h - 1 && m[p + w] === 1) { m[p + w] = 2; cola[z++] = p + w; } }
    if (orilla || toco || (todo && z >= minimo)) { for (let i = 0; i < z; i++) m[cola[i]] = 3; quito += z; }
  }
  /* la orilla: sin halo del color de atrás y sin escalones */
  const franja = Math.max(t, 0.04 * LEJOS);
  for (let p = 0; p < T; p++) { const i = p * 4; if (m[p] === 3) { d[i] = d[i + 1] = d[i + 2] = d[i + 3] = 0; continue; } const x = p % w, y = (p - x) / w; let k = 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= w || Y >= h || m[Y * w + X] !== 3) k++; }
    if (k === 9) continue; let q = clamp(k / 9 * 2 - 0.2, 0, 1);
    if (refs.length && ((x > 0 && m[p - 1] === 3) || (x < w - 1 && m[p + 1] === 3) || (y > 0 && m[p - w] === 3) || (y < h - 1 && m[p + w] === 3))) { let c = Infinity; refs.forEach((r) => { c = Math.min(c, dif2(d, i, r)); }); c = Math.sqrt(c); if (c < 2 * franja) q = Math.min(q, clamp((c - franja * 0.5) / (1.5 * franja), 0.15, 1)); }
    if (q < 1) d[i + 3] = Math.round(d[i + 3] * q); }
  if (orilla > 0) suaviza(d, w, h, Math.max(1, Math.round(orilla * Math.max(w, h) / 1100)));
  return { img, quito: quito / T };
}

/* la orilla se desvanece hacia adentro «v» puntos: nunca crece, así no regresa el fondo */
function suaviza(d, w, h, v) {
  const T = w * h, A = new Float32Array(T), B = new Float32Array(T), k = 2 * v + 1; for (let p = 0; p < T; p++) A[p] = d[p * 4 + 3];
  for (let y = 0; y < h; y++) { let s = 0; const g = (x) => (x < 0 || x >= w ? 0 : A[y * w + x]); for (let x = -v; x <= v; x++) s += g(x); for (let x = 0; x < w; x++) { B[y * w + x] = s / k; s += g(x + v + 1) - g(x - v); } }
  for (let x = 0; x < w; x++) { let s = 0; const g = (y) => (y < 0 || y >= h ? 0 : B[y * w + x]); for (let y = -v; y <= v; y++) s += g(y); for (let y = 0; y < h; y++) { const p = y * w + x, a = clamp((s / k / 255 - 0.5) * 2, 0, 1) * 255; if (a < A[p]) d[p * 4 + 3] = Math.round(a); s += g(y + v + 1) - g(y - v); } }
}

/* ================= PASAR A LÍNEAS ================= */
/* Los colores que de verdad trae el dibujo, del que más hay al que menos. Las orillas suavizadas no cuentan como color. */
function cuentaColores(img) {
  const { width: w, height: h, data: d } = img, H = new Map(), paso = Math.max(1, Math.floor(Math.sqrt(w * h / 160000))); let T = 0, liso = 0, visto = 0;
  for (let y = 1; y < h - 1; y += paso) for (let x = 1; x < w - 1; x += paso) { const i = (y * w + x) * 4; if (d[i + 3] < 128) continue; visto++;
    const e = Math.max(Math.abs(d[i] - d[i - 4]) + Math.abs(d[i + 1] - d[i - 3]) + Math.abs(d[i + 2] - d[i - 2]), Math.abs(d[i] - d[i - w * 4]) + Math.abs(d[i + 1] - d[i - w * 4 + 1]) + Math.abs(d[i + 2] - d[i - w * 4 + 2])); if (e > 36) continue; if (e <= 3) liso++;
    const k = ((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3), s = H.get(k) || [0, 0, 0, 0]; s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; s[3]++; H.set(k, s); T++; }
  const L = [...H.values()].map((s) => ({ c: [s[0] / s[3], s[1] / s[3], s[2] / s[3]], n: s[3] })).sort((a, b) => b.n - a.n), G = [];
  L.forEach((x) => { const g = G.find((y) => dif2(x.c, 0, y.c) < 44 * 44); if (g) { const t = g.n + x.n; g.c = g.c.map((v, i) => (v * g.n + x.c[i] * x.n) / t); g.n = t; } else G.push({ c: x.c.slice(), n: x.n }); });
  G.sort((a, b) => b.n - a.n); return { G, T, liso: visto ? liso / visto : 0, bins: H.size };
}
/* foto: muchos tonos y pocas áreas parejas. En una foto las líneas quedan como manchas: se avisa. */
function sugiereColores(img) { const { G, T, liso, bins } = cuentaColores(img), k = G.filter((g) => g.n > T * 0.004).length; return { n: clamp(k, 1, 16), foto: (bins > 900 && liso < 0.72) || k > 18, solido: k <= 1 }; }
function paleta(img, n) {
  const { G, T } = cuentaColores(img); if (!G.length) return [[0, 0, 0]]; let C = G.filter((g) => g.n > T * 0.0008).slice(0, n).map((g) => g.c.slice()); if (!C.length) C = [G[0].c.slice()];
  const { width: w, height: h, data: d } = img, paso = Math.max(1, Math.floor(w * h / 60000));
  for (let v = 0; v < 6; v++) { const S = C.map(() => [0, 0, 0, 0]); for (let p = 0; p < w * h; p += paso) { const i = p * 4; if (d[i + 3] < 128) continue; let m = 0, dm = Infinity; for (let k = 0; k < C.length; k++) { const q = dif2(d, i, C[k]); if (q < dm) { dm = q; m = k; } } if (dm > 60 * 60) continue; const s = S[m]; s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; s[3]++; } C = C.map((c, k) => (S[k][3] ? S[k].slice(0, 3).map((x) => x / S[k][3]) : c)); }
  /* casi blanco y casi negro se dejan puros: salen mejor impresos */
  return C.map((c) => { c = c.map(Math.round); const a = Math.min(...c), b = Math.max(...c); return a >= 247 ? [255, 255, 255] : b <= 22 ? [0, 0, 0] : c; }).filter((c, i, L) => L.findIndex((x) => x.join() === c.join()) === i);
}
/* ---------- de puntos de color a curvas ----------
   Cada orilla se saca con precisión menor a un punto: los puntos de la orilla son mezcla de los dos colores que se tocan y la mezcla
   dice por dónde pasa la línea. Luego se buscan las esquinas de verdad y entre esquina y esquina se ajusta la curva más sencilla. */
/* Dónde cruza la mitad: anillos cerrados, lo de adentro a la derecha. Los de afuera dan área positiva y los huecos negativa. */
const PASO = { 1: ['T', 'L'], 2: ['R', 'T'], 4: ['B', 'R'], 8: ['L', 'B'], 3: ['R', 'L'], 6: ['B', 'T'], 12: ['L', 'R'], 9: ['T', 'B'], 14: ['L', 'T'], 13: ['T', 'R'], 11: ['R', 'B'], 7: ['B', 'L'] };
function anillos(F, w, h, minimo) {
  const W = w + 2, H = h + 2, G = new Uint8Array(W * H); for (let y = 0; y < h; y++) G.set(F.subarray(y * w, y * w + w), (y + 1) * W + 1);
  const sig = new Int32Array(2 * W * H).fill(-1), ll = (e, x, y) => (e === 'T' ? 2 * (y * W + x) : e === 'B' ? 2 * ((y + 1) * W + x) : e === 'L' ? 2 * (y * W + x) + 1 : 2 * (y * W + x + 1) + 1);
  for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) { const p = y * W + x, a = G[p], b = G[p + 1], c = G[p + W + 1], d = G[p + W], k = (a > 127 ? 1 : 0) | (b > 127 ? 2 : 0) | (c > 127 ? 4 : 0) | (d > 127 ? 8 : 0); if (!k || k === 15) continue;
    if (k === 5 || k === 10) { const une = a + b + c + d > 510, S = k === 5 ? (une ? [['T', 'R'], ['B', 'L']] : [['T', 'L'], ['B', 'R']]) : une ? [['L', 'T'], ['R', 'B']] : [['R', 'T'], ['L', 'B']]; S.forEach((s) => { sig[ll(s[0], x, y)] = ll(s[1], x, y); }); }
    else { const s = PASO[k]; sig[ll(s[0], x, y)] = ll(s[1], x, y); } }
  const R = []; for (let k0 = 0; k0 < sig.length; k0++) { if (sig[k0] < 0) continue; const P = []; let k = k0; while (sig[k] >= 0) { const p = k >> 1, x = p % W, y = (p - x) / W, v = k & 1, a = G[p], b = v ? G[p + W] : G[p + 1], t = clamp((127.5 - a) / (b - a), 0, 1); P.push(v ? [x - 0.5, y - 0.5 + t] : [x - 0.5 + t, y - 0.5]); const z = sig[k]; sig[k] = -1; k = z; }
    if (P.length < 4) continue; let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a[0] * b[1] - b[0] * a[1]; } if (Math.abs(s / 2) >= minimo) R.push({ P, area: s / 2 }); }
  return R;
}
/* un paso de suavizado al campo: quita el escalón de las imágenes sin orilla suave */
function difumina(F, w, h) { const T = new Uint8Array(w * h), O = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = y * w + x; T[p] = (F[x ? p - 1 : p] + 2 * F[p] + F[x < w - 1 ? p + 1 : p] + 2) >> 2; } for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = y * w + x; O[p] = (T[y ? p - w : p] + 2 * T[p] + T[y < h - 1 ? p + w : p] + 2) >> 2; } return O; }
const re2 = (a, b) => [a[0] - b[0], a[1] - b[1]], su2 = (a, b) => [a[0] + b[0], a[1] + b[1]], po2 = (a, k) => [a[0] * k, a[1] * k], pt2 = (a, b) => a[0] * b[0] + a[1] * b[1], un2 = (a) => { const l = Math.hypot(a[0], a[1]); return l > 1e-12 ? [a[0] / l, a[1] / l] : [0, 0]; };
const bez = (B, t) => { const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t; return [a * B[0][0] + b * B[1][0] + c * B[2][0] + d * B[3][0], a * B[0][1] + b * B[1][1] + c * B[2][1] + d * B[3][1]]; };
function parejos(P, paso) { const n = P.length; let L = 0; const A = [0]; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; L += Math.hypot(b[0] - a[0], b[1] - a[1]); A.push(L); } const m = Math.max(12, Math.round(L / paso)), O = []; let i = 0; for (let k = 0; k < m; k++) { const s = L * k / m; while (A[i + 1] < s) i++; const a = P[i], b = P[(i + 1) % n], t = (s - A[i]) / Math.max(1e-9, A[i + 1] - A[i]); O.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } return O; }
/* Ajuste de curvas (Schneider 1990): la mejor cúbica entre dos puntos con sus tangentes; si se pasa del error, se parte en dos. */
let RECTA = 1;   /* qué tanto se endereza lo que casi es recto: 1 es lo normal */
function ajusta(D, a, b, t1, t2, err, S, hondo) {
  const n = b - a; if (n < 1) return; const p0 = D[a], p3 = D[b]; if (n === 1) { S.push([p0, su2(p0, po2(re2(p3, p0), 1 / 3)), su2(p3, po2(re2(p0, p3), 1 / 3)), p3]); return; }
  const cu = re2(p3, p0), lc = Math.hypot(cu[0], cu[1]); if (lc > 1e-9) { let m = 0; for (let i = a + 1; i < b; i++) m = Math.max(m, Math.abs((D[i][0] - p0[0]) * cu[1] - (D[i][1] - p0[1]) * cu[0]) / lc); if (m < err * 0.55 * RECTA && pt2(un2(cu), t1) > 0.9 && -pt2(un2(cu), t2) > 0.9) { S.push([p0, null, null, p3]); return; } }
  const u = [0]; for (let i = a + 1; i <= b; i++) u.push(u[u.length - 1] + Math.hypot(D[i][0] - D[i - 1][0], D[i][1] - D[i - 1][1])); const L = u[n] || 1; for (let i = 0; i <= n; i++) u[i] /= L;
  const saca = () => { let c00 = 0, c01 = 0, c11 = 0, x0 = 0, x1 = 0; for (let i = 0; i <= n; i++) { const t = u[i], v = 1 - t, b0 = v * v * v, b1 = 3 * v * v * t, b2 = 3 * v * t * t, b3 = t * t * t, a1 = po2(t1, b1), a2 = po2(t2, b2), q = re2(D[a + i], su2(po2(p0, b0 + b1), po2(p3, b2 + b3))); c00 += pt2(a1, a1); c01 += pt2(a1, a2); c11 += pt2(a2, a2); x0 += pt2(a1, q); x1 += pt2(a2, q); }
    const det = c00 * c11 - c01 * c01; let l1 = Math.abs(det) > 1e-12 ? (x0 * c11 - x1 * c01) / det : 0, l2 = Math.abs(det) > 1e-12 ? (c00 * x1 - c01 * x0) / det : 0; const e = lc * 1e-3; if (!(l1 > e && l2 > e) || l1 > L * 1.5 || l2 > L * 1.5) l1 = l2 = lc / 3; return [p0, su2(p0, po2(t1, l1)), su2(p3, po2(t2, l2)), p3]; };
  const mide = (B) => { let m = 0, k = a + (n >> 1); for (let i = 1; i < n; i++) { const q = re2(bez(B, u[i]), D[a + i]), e = pt2(q, q); if (e > m) { m = e; k = a + i; } } return [Math.sqrt(m), k]; };
  let B = saca(), [e, k] = mide(B); if (e > err && e < err * 5) for (let v = 0; v < 5; v++) { for (let i = 1; i < n; i++) { const t = u[i], w = 1 - t, q = re2(bez(B, t), D[a + i]), d1 = su2(su2(po2(re2(B[1], B[0]), 3 * w * w), po2(re2(B[2], B[1]), 6 * w * t)), po2(re2(B[3], B[2]), 3 * t * t)), d2 = su2(po2(su2(re2(B[2], po2(B[1], 2)), B[0]), 6 * w), po2(su2(re2(B[3], po2(B[2], 2)), B[1]), 6 * t)), den = pt2(d1, d1) + pt2(q, d2); if (Math.abs(den) > 1e-12) u[i] = clamp(t - pt2(q, d1) / den, 0, 1); } B = saca(); [e, k] = mide(B); if (e <= err) break; }
  if (e <= err || hondo > 40) { S.push(B); return; } k = clamp(k, a + 1, b - 1); const z = Math.min(6, k - a, b - k), tc = un2(re2(D[k - z], D[k + z])); ajusta(D, a, k, t1, tc, err, S, hondo + 1); ajusta(D, k, b, po2(tc, -1), t2, err, S, hondo + 1);
}
/* suave: de 0 (pegado al dibujo) a 100 (lo más fluido). esc: tamaño del dibujo entre mil. Regresa curvas; [p0,null,null,p3] es una recta. */
function curvas(P0, suave, esc) {
  const t = clamp(suave, 0, 100) / 100, D0 = parejos(P0, Math.max(0.8, esc)), n = D0.length, s = clamp(Math.round(4 + t * 4), 2, Math.max(2, Math.floor(n / 7))), tope = (34 + t * 40) * Math.PI / 180, V = new Float32Array(n), V2 = new Float32Array(n), at = (i) => D0[((i % n) + n) % n];
  for (let i = 0; i < n; i++) { const a = un2(re2(at(i), at(i - s))), b = un2(re2(at(i + s), at(i))); V[i] = Math.acos(clamp(pt2(a, b), -1, 1)); const e = un2(re2(at(i), at(i - 2 * s))), f = un2(re2(at(i + 2 * s), at(i))); V2[i] = Math.acos(clamp(pt2(e, f), -1, 1)); }
  const E = []; if (n > 20) for (let i = 0; i < n; i++) { if (V[i] < tope || (V[i] < 1.2 && V2[i] > V[i] * 1.45)) continue; /* en una curva el giro crece con la distancia; en una esquina no */ let m = true; for (let k = 1; k <= s && m; k++) if (V[(i + k) % n] > V[i] || V[(i - k + n) % n] >= V[i]) m = false; if (m) E.push(i); }
  /* las esquinas no se mueven; lo demás se relaja sin encoger la figura */
  let D = D0.map((p) => p.slice()); const fija = new Uint8Array(n); E.forEach((i) => { for (let k = -1; k <= 1; k++) fija[(i + k + n) % n] = 1; });
  const vueltas = Math.round(1 + t * 10); for (let v = 0; v < vueltas; v++) [0.5, -0.53].forEach((f) => { const O = new Array(n); for (let i = 0; i < n; i++) { if (fija[i]) { O[i] = D[i]; continue; } const a = D[(i - 1 + n) % n], b = D[(i + 1) % n], p = D[i]; O[i] = [p[0] + f * ((a[0] + b[0]) / 2 - p[0]), p[1] + f * ((a[1] + b[1]) / 2 - p[1])]; } D = O; });
  /* la esquina exacta es donde se cruzan los dos lados: la imagen siempre la trae un poco comida */
  const lado = (i, d) => { const Q = []; for (let k = 2; k <= Math.max(4, s); k++) Q.push(D[((i + d * k) % n + n) % n]); return [Q[0], un2(re2(Q[0], Q[Q.length - 1]))]; };
  E.forEach((i) => { const [a, u] = lado(i, -1), [b, v] = lado(i, 1), x = u[0] * v[1] - u[1] * v[0]; if (Math.abs(x) < 0.25) return; const q = re2(b, a), k = (q[0] * v[1] - q[1] * v[0]) / x, c = su2(a, po2(u, k)); if (Math.hypot(c[0] - D[i][0], c[1] - D[i][1]) < 2.2 * Math.max(1, esc)) { D[i] = c; [-1, 1].forEach((d) => { const j = ((i + d) % n + n) % n, w = d < 0 ? a : b; D[j] = po2(su2(c, w), 0.5); }); } });
  const err = (0.38 + t * 1.5) * Math.max(0.8, esc), S = [], tan = (k, d) => { const z = Math.min(3, n >> 2); return un2(re2(D[((k + d * z) % n + n) % n], D[((k % n) + n) % n])); };
  if (!E.length) { const X = D.concat([D[0]]), h = n >> 1, c = (i) => un2(re2(D[(i + 5) % n], D[(i - 5 + n) % n])), a = c(0), b = c(h); ajusta(X, 0, h, a, po2(b, -1), err, S, 0); ajusta(X, h, n, b, po2(a, -1), err, S, 0); }
  else E.forEach((i, k) => { const j = E[(k + 1) % E.length], m = ((j - i + n) % n) || n, X = []; for (let q = 0; q <= m; q++) X.push(D[(i + q) % n]); const z = Math.min(3, m); ajusta(X, 0, m, un2(re2(X[z], X[0])), un2(re2(X[m - z], X[m])), err, S, 0); });
  return S;
}
const n3 = (v) => String(Math.round(v * 1000) / 1000), aD = (S, k, dx, dy) => { const q = (p) => n3(p[0] * k + (dx || 0)) + ' ' + n3(p[1] * k + (dy || 0)); return 'M' + q(S[0][0]) + S.map((s) => (s[1] ? 'C' + q(s[1]) + ' ' + q(s[2]) + ' ' + q(s[3]) : 'L' + q(s[3]))).join('') + 'Z'; };
const aPuntos = (S, m) => { const O = []; S.forEach((s) => { if (!s[1]) { O.push(s[0]); return; } for (let i = 0; i < m; i++) O.push(bez(s, i / m)); }); return O; };

/* Los colores se separan y de cada uno se sacan sus anillos. Se guardan crudos: cambiar el suavizado no vuelve a separar nada. */
function traza(img, { colores = 6, detalle = 14 } = {}) {
  const { width: w, height: h, data: d } = img, P = paleta(img, colores), T = w * h, NADA = 255, q = new Uint8Array(T), b2 = new Uint8Array(T).fill(NADA), f = new Uint8Array(T).fill(255), duda = [], esc = Math.max(w, h) / 1000;
  for (let p = 0; p < T; p++) { const i = p * 4, al = d[i + 3]; if (al < 8) { q[p] = NADA; continue; } let m = 0, dm = Infinity; for (let k = 0; k < P.length; k++) { const x = dif2(d, i, P[k]); if (x < dm) { dm = x; m = k; } } q[p] = m; if (dm > 26 * 26 || al < 248) { duda.push(p); f[p] = 0; } }
  /* un punto de orilla sólo puede ser mezcla de los dos colores que tiene a su lado; si no, saldrían rayitas de un color ajeno */
  const R = duda.map((p) => { const x = p % w, y = (p - x) / w, V = []; for (let r = 1; r <= 6 && V.length < 2; r++) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue; const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const v = Y * w + X; if (f[v] && !V.includes(q[v])) V.push(q[v]); }
    if (!V.length) return [q[p], NADA, 255]; if (V.length === 1) return V[0] === NADA ? [q[p], NADA, d[p * 4 + 3]] : [V[0], NADA, 255];
    const C = V.filter((v) => v !== NADA), i = p * 4; if (V.includes(NADA) && d[i + 3] < 248) { C.sort((a, b) => dif2(d, i, P[a]) - dif2(d, i, P[b])); return [C[0], NADA, d[i + 3]]; } if (C.length === 1) return [C[0], NADA, 255];
    let m = null; for (let a = 0; a < C.length; a++) for (let b = a + 1; b < C.length; b++) { const A = P[C[a]], Z = P[C[b]], e = [Z[0] - A[0], Z[1] - A[1], Z[2] - A[2]], l = e[0] * e[0] + e[1] * e[1] + e[2] * e[2] || 1, t = clamp(((d[i] - A[0]) * e[0] + (d[i + 1] - A[1]) * e[1] + (d[i + 2] - A[2]) * e[2]) / l, 0, 1), o = dif2(d, i, [A[0] + e[0] * t, A[1] + e[1] * t, A[2] + e[2] * t]); if (!m || o < m[3]) m = [C[a], C[b], Math.round((1 - t) * 255), o]; } return m; });
  duda.forEach((p, i) => { q[p] = R[i][0]; b2[p] = R[i][1]; f[p] = R[i][2]; });
  const L = []; P.forEach((c, k) => { const F = new Uint8Array(T); let hay = 0; for (let p = 0; p < T; p++) { const v = q[p] === k ? f[p] : b2[p] === k && q[p] !== NADA ? 255 - f[p] : 0; if (v) { F[p] = v; hay++; } } if (!hay) return; const A = anillos(difumina(F, w, h), w, h, detalle * esc * esc); if (A.length) L.push({ hex: rgbToHex(c[0], c[1], c[2]), A, area: A.reduce((s, a) => s + Math.max(0, a.area), 0) }); });
  L.sort((a, b) => b.area - a.area); return { L, w, h, esc };
}
/* El dibujo en líneas. Cada color lleva una orilla finita del mismo color, para que entre dos colores no se asome el papel. */
function dibujoSvg(tr, suave, recta) {
  RECTA = recta > 0 ? recta : 1;
  let nodos = 0; const g = n3(0.5 * tr.esc), C = tr.L.map((l) => '<path fill="' + l.hex + '" stroke="' + l.hex + '" stroke-width="' + g + '" stroke-linejoin="round" d="' + l.A.map((a) => { const S = curvas(a.P, suave, tr.esc); nodos += S.length; return aD(S, 1); }).join('') + '"/>');
  RECTA = 1; return { svg: '<svg xmlns="http://www.w3.org/2000/svg" version="1.1" width="' + tr.w + '" height="' + tr.h + '" viewBox="0 0 ' + tr.w + ' ' + tr.h + '" data-nuvoor="lineas">' + C.join('') + '</svg>', colores: tr.L.map((l) => l.hex), nodos, formas: tr.L.reduce((s, l) => s + l.A.length, 0) };
}

/* ---------- Clipper: agrandar, encoger y juntar figuras ---------- */
/** Ramer–Douglas–Peucker sobre un anillo cerrado; conserva los índices forzados. */
function simplifyRing(pts, eps, forced) {
  const n = pts.length;
  if (n <= 4) return pts.map((_, i) => i);
  // Partir el anillo en el punto más lejano al primero para que el corte no dependa del inicio.
  let far = 0; let best = -1;
  for (let i = 1; i < n; i++) {
    const d = (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2;
    if (d > best) { best = d; far = i; }
  }
  const keep = new Uint8Array(n);
  keep[0] = 1; keep[far] = 1;
  for (let i = 0; i < n; i++) if (forced[i]) keep[i] = 1;
  const eps2 = eps * eps;
  const segDist2 = (p, a, b) => {
    const dx = b[0] - a[0]; const dy = b[1] - a[1];
    const L = dx * dx + dy * dy;
    let t = L ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const x = a[0] + t * dx - p[0]; const y = a[1] + t * dy - p[1];
    return x * x + y * y;
  };
  const stack = [];
  const kept = [];
  for (let i = 0; i < n; i++) if (keep[i]) kept.push(i);
  for (let j = 0; j < kept.length; j++) stack.push([kept[j], kept[(j + 1) % kept.length]]);
  while (stack.length) {
    const [i0, i1] = stack.pop();
    const len = (i1 - i0 + n) % n || n;
    if (len < 2) continue;
    let maxD = -1; let at = -1;
    for (let s = 1; s < len; s++) {
      const i = (i0 + s) % n;
      const dd = segDist2(pts[i], pts[i0], pts[i1]);
      if (dd > maxD) { maxD = dd; at = i; }
    }
    if (maxD > eps2) { keep[at] = 1; stack.push([i0, at], [at, i1]); }
  }
  const idx = [];
  for (let i = 0; i < n; i++) if (keep[i]) idx.push(i);
  return idx;
}

function toClipper(polys) {
  return polys.map((poly) => poly.map((p) => ({ X: Math.round(p.x * CLIPPER_SCALE), Y: Math.round(p.y * CLIPPER_SCALE) })));
}

function fromClipper(paths) {
  return paths.map((path) => path.map((p) => ({ x: p.X / CLIPPER_SCALE, y: p.Y / CLIPPER_SCALE })));
}

function offsetPaths(paths, deltaMm, arcToleranceMm) {
  const C = clipper();
  const co = new C.ClipperOffset(2, Math.max(1, arcToleranceMm * CLIPPER_SCALE));
  co.AddPaths(paths, C.JoinType.jtRound, C.EndType.etClosedPolygon);
  const solution = new C.Paths();
  co.Execute(solution, deltaMm * CLIPPER_SCALE);
  return solution;
}

function unionPaths(paths) {
  const C = clipper();
  const c = new C.Clipper();
  c.AddPaths(paths, C.PolyType.ptSubject, true);
  const solution = new C.Paths();
  c.Execute(C.ClipType.ctUnion, solution, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero);
  return solution;
}

/**
 * Contorno de corte CutContour: desplazamiento redondo (jtRound) a `offsetMm`
 * del arte y unión de islas. Las islas separadas por menos de `mergeIslandsGapMm`
 * quedan en un solo contorno (cierre morfológico: crece, une, encoge).
 *
 * @param {{x:number,y:number}[][]} silhouette polígonos en mm (traceSilhouette)
 * @param {{offsetMm?:number, mergeIslandsGapMm?:number, arcToleranceMm?:number,
 *   simplifyToleranceMm?:number, outerOnly?:boolean, minAreaMm2?:number}} [opts]
 * @returns {{x:number,y:number}[][]} polígonos cerrados sin cruces, en mm
 */
function buildCutContour(silhouette, {
  offsetMm = 2,
  mergeIslandsGapMm = 1.5,
  arcToleranceMm = 0.02,
  simplifyToleranceMm = 0.02,
  outerOnly = true,
  minAreaMm2 = 1,
} = {}) {
  if (!silhouette.length) return [];
  const C = clipper();
  // Douglas-Peucker con error acotado (CleanPolygons de Clipper encadena quitas y deja cuerdas largas en curvas suaves).
  const simplified = simplifyToleranceMm > 0
    ? silhouette.map((poly) => {
      if (poly.length <= 8) return poly;
      const arr = poly.map((p) => [p.x, p.y]);
      return simplifyRing(arr, simplifyToleranceMm, new Uint8Array(arr.length)).map((i) => poly[i]);
    })
    : silhouette;
  let paths = toClipper(simplified);
  paths = C.Clipper.SimplifyPolygons(paths, C.PolyFillType.pftNonZero); // elimina auto-cruces
  const half = Math.max(0, mergeIslandsGapMm) / 2;
  let result = unionPaths(offsetPaths(paths, offsetMm + half, arcToleranceMm));
  if (half > 0) result = unionPaths(offsetPaths(result, -half, arcToleranceMm));
  const minArea = minAreaMm2 * CLIPPER_SCALE * CLIPPER_SCALE;
  result = result.filter((p) => Math.abs(C.Clipper.Area(p)) >= minArea);
  if (outerOnly) {
    // En la salida de la unión los contornos exteriores tienen la orientación positiva.
    const outers = result.filter((p) => C.Clipper.Orientation(p));
    result = outers.length ? outers : result;
  }
  return fromClipper(result);
}

/**
 * Cama de tinta blanca: la silueta reducida `chokeMm` hacia adentro, para que
 * el blanco no asome por el borde del arte.
 * @param {{x:number,y:number}[][]} silhouette
 * @param {{chokeMm?:number, arcToleranceMm?:number, fillRule?:'nonzero'|'evenodd'}} [opts]
 */
function buildWhiteInk(silhouette, { chokeMm = 0.2, arcToleranceMm = 0.02, fillRule = 'nonzero' } = {}) {
  if (!silhouette.length) return [];
  const C = clipper();
  // Con 'evenodd' los huecos de la silueta (letras, marcos) quedan sin blanco.
  const ft = fillRule === 'evenodd' ? C.PolyFillType.pftEvenOdd : C.PolyFillType.pftNonZero;
  let paths = C.Clipper.SimplifyPolygons(toClipper(silhouette), ft);
  paths = chokeMm > 0 ? offsetPaths(paths, -chokeMm, arcToleranceMm) : paths;
  return fromClipper(unionPaths(paths));
}

function rgbToHex(r, g, b) {
  return '#' + [r, g, b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
}

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

/**
 * Perfil por franjas: para cada franja de ancho `step` sobre el eje `axis`
 * ('x' = franjas verticales), el mínimo y máximo de la silueta en el otro eje.
 * Se engorda `pad` mm en todas direcciones (separación entre piezas).
 */
function profile(shape, axis, step, pad) {
  const len = axis === 'x' ? shape.w : shape.h;
  const k = Math.ceil(pad / step) + 1;
  const n = Math.max(1, Math.ceil(len / step)) + 2 * k;
  const x0 = -k * step;
  const lo = new Float64Array(n).fill(Infinity);
  const hi = new Float64Array(n).fill(-Infinity);
  const A = axis === 'x' ? 0 : 1; const B = 1 - A;
  for (const poly of shape.polys) {
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i]; const q = poly[(i + 1) % poly.length];
      const a0 = Math.min(p[A], q[A]); const a1 = Math.max(p[A], q[A]);
      const i0 = Math.max(0, Math.floor((a0 - x0) / step)); const i1 = Math.min(n - 1, Math.floor((a1 - x0) / step));
      for (let j = i0; j <= i1; j++) {
        // Tramo de la arista dentro de la franja j.
        const s0 = Math.max(a0, x0 + j * step); const s1 = Math.min(a1, x0 + (j + 1) * step);
        const da = q[A] - p[A];
        const at = (s) => (Math.abs(da) < 1e-9 ? null : p[B] + (q[B] - p[B]) * (s - p[A]) / da);
        let v0 = at(s0); let v1 = at(s1);
        if (v0 === null) { v0 = p[B]; v1 = q[B]; }
        lo[j] = Math.min(lo[j], v0, v1); hi[j] = Math.max(hi[j], v0, v1);
      }
    }
  }
  if (pad <= 0) return { x0, step, lo, hi };
  const lo2 = new Float64Array(n).fill(Infinity); const hi2 = new Float64Array(n).fill(-Infinity);
  for (let j = 0; j < n; j++) {
    if (!Number.isFinite(lo[j])) continue;
    for (let t = Math.max(0, j - k); t <= Math.min(n - 1, j + k); t++) {
      lo2[t] = Math.min(lo2[t], lo[j] - pad); hi2[t] = Math.max(hi2[t], hi[j] + pad);
    }
  }
  return { x0, step, lo: lo2, hi: hi2 };
}

/** Separación mínima en el eje perpendicular para que B (corrido `shift` en el eje de franjas) no toque a A. */
function clearance(pa, pb, shift) {
  let need = -Infinity;
  for (let i = 0; i < pa.lo.length; i++) {
    if (!Number.isFinite(pa.hi[i])) continue;
    const x = pa.x0 + (i + 0.5) * pa.step - shift;
    const j = Math.floor((x - pb.x0) / pb.step);
    let m = Infinity;
    for (let t = j - 1; t <= j + 1; t++) if (t >= 0 && t < pb.lo.length) m = Math.min(m, pb.lo[t]);
    if (Number.isFinite(m)) need = Math.max(need, pa.hi[i] - m);
  }
  return need;
}

/** Paso entre filas cuando la fila de abajo usa la forma B corrida `sx` (mira vecinos de la fila). */
function rowPitch(A, B, sx, px) {
  let need = 0;
  for (let m = -2; m <= 2; m++) need = Math.max(need, clearance(A.px, B.px, sx + m * px));
  return need;
}

/** Acomodo de filas dentro de un área (h = Infinity en rollo, con `stopAt` piezas). */
function fillRows(pattern, area, stopAt = Infinity) {
  const rows = [];
  let y = 0; let total = 0;
  for (let k = 0; ; k++) {
    const shape = pattern.shapes[k % pattern.shapes.length];
    if (y + shape.h > area.h + 1e-6) break;
    const ox = pattern.offsets[k % pattern.offsets.length];
    const xs = [];
    for (let x = ox; x + shape.w <= area.w + 1e-6; x += pattern.px) xs.push(x);
    if (!xs.length) break;
    rows.push({ y, shape, xs });
    total += xs.length;
    if (total >= stopAt) break;
    y += pattern.pitches[k % pattern.pitches.length];
    if (rows.length > 5000) break;
  }
  return { rows, total };
}

/* ================= CONTORNO DE CORTE Y BASE BLANCA ================= */
const areaDe = (P) => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a.x * b.y - b.x * a.y; } return s / 2; };
const cajaDe = (L) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; L.forEach((P) => P.forEach((p) => { a = Math.min(a, p.x); b = Math.min(b, p.y); c = Math.max(c, p.x); d = Math.max(d, p.y); })); return a < c ? { x: a, y: b, w: c - a, h: d - b } : null; };
const llana = (P, e) => { if (P.length <= 8) return P; const A = P.map((p) => [p.x, p.y]); return simplifyRing(A, e, new Uint8Array(A.length)).map((i) => P[i]); };
/* img: la pieza ya compuesta a su medida, k puntos por milímetro. Todo sale medido desde el centro de la pieza.
   mm: cuánto se separa el corte del dibujo. una: que todo quede en una sola pieza (junta letras sueltas). */
let silueta = null;   /* la última figura: mover la separación o la base blanca no la vuelve a buscar */
function contorno(img, { k, mm = 2, suave = 30, una = false, blanca = false, adentro = 0.2, junta: junta0 = 1.5 }) {
  if (!img) { if (!silueta) throw Error('silueta'); img = silueta.img; k = silueta.k; } else silueta = { img, k, F: null, B: null };
  const cx = img.width / k / 2, cy = img.height / k / 2, w = img.width, h = img.height, esc = Math.max(w, h) / 1000, campo = (min) => { const F = new Uint8Array(w * h); for (let p = 0; p < F.length; p++) { const v = img.data[p * 4 + 3]; F[p] = v < min ? 0 : v; } return anillos(difumina(F, w, h), w, h, 20 * esc * esc); };
  const enMm = (R) => R.map((a) => aPuntos(curvas(a.P, suave, esc), 20).map((p) => ({ x: p[0] / k, y: p[1] / k }))), F = silueta.F || (silueta.F = enMm(campo(24).filter((a) => a.area > 0))); if (!F.length) return { vacio: true };
  const fino = clamp(Math.max(w, h) / k / 4000, 0.02, 0.2), hace = (u) => buildCutContour(F, { offsetMm: mm, mergeIslandsGapMm: u, arcToleranceMm: fino, simplifyToleranceMm: fino, minAreaMm2: 1 });
  let C = hace(junta0), junta = junta0; if (una) for (const u of [3, 6, 10, 16, 25, 40, 70, 120, 200]) { if (C.length < 2) break; if (u <= junta0) continue; C = hace(u); junta = u; }
  /* el corte también se deja en curvas sencillas: la navaja va pareja y no brinca de punto en punto */
  const caja0 = cajaDe(C), e2 = Math.max(caja0.w, caja0.h) / 1000, K = C.map((P) => curvas(P.map((p) => [p.x / e2, p.y / e2]), 12, 1)), CP = K.map((S) => aPuntos(S, 20).map((p) => ({ x: p[0] * e2, y: p[1] * e2 })));
  const mueve = (L) => L.map((P) => P.map((p) => ({ x: p.x - cx, y: p.y - cy }))), corte = mueve(CP).map((P) => llana(P, fino)), caja = cajaDe(corte), sil = cajaDe(F), lleno = F.reduce((s, P) => s + Math.abs(areaDe(P)), 0) / Math.max(1e-6, sil.w * sil.h);
  let B = ''; if (blanca) { const e = silueta.B || (silueta.B = enMm(campo(110))), Z = buildWhiteInk(e, { chokeMm: adentro, arcToleranceMm: fino, fillRule: 'nonzero' }).map((P) => llana(P, fino)); B = Z.filter((P) => P.length > 2).map((P) => 'M' + P.map((p) => n3(p.x - cx) + ' ' + n3(p.y - cy)).join('L') + 'Z').join(''); }
  return { corte: K.map((S) => aD(S, e2, -cx, -cy)).join(''), blanca: B, nodos: K.reduce((s, S) => s + S.length, 0), caja, islas: corte.length, junta, rectangulo: lleno > 0.985 && F.length === 1, polis: corte.map((P) => P.map((p) => [Math.round(p.x * 100) / 100, Math.round(p.y * 100) / 100])), area: corte.reduce((s, P) => s + Math.abs(areaDe(P)), 0), largo: corte.reduce((s, P) => s + P.reduce((t, p, i) => { const q = P[(i + 1) % P.length]; return t + Math.hypot(p.x - q.x, p.y - q.y); }, 0), 0) };
}

/* ================= ACOMODO POR FORMA =================
   Prueba la figura derecha, acostada, de cabeza y con filas encontradas o corridas; se queda con el acomodo que más piezas mete
   (en rollo, el que menos largo gasta). Regresa el patrón que se repite, no cada pieza: así cabe en el pedido.
     { f:[{r,w,h,dx,dy}], ox:[…], px, py:[…] }   r: cuartos de vuelta; dx,dy: el centro de la pieza dentro de la caja de su contorno */
function girada(polis, r) {
  let P = polis.map((p) => p.map((q) => q.slice())); for (let i = 0; i < r; i++) P = P.map((p) => p.map((q) => [-q[1], q[0]]));
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; P.forEach((p) => p.forEach((q) => { a = Math.min(a, q[0]); b = Math.min(b, q[1]); c = Math.max(c, q[0]); d = Math.max(d, q[1]); }));
  return { r, polys: P.map((p) => p.map((q) => [q[0] - a, q[1] - b])), w: c - a, h: d - b, dx: -a, dy: -b };
}
function acomoda({ polis, W, H, sep = 3, n = 1, giros = [0, 1, 2, 3] }) {
  const lado = Math.max(...giros.slice(0, 2).map((r) => { const s = girada(polis, r); return Math.max(s.w, s.h); })), paso = clamp(lado / 300, 0.2, 5), pad = sep / 2, G = {};
  const de = (r) => { r = ((r % 4) + 4) % 4; if (G[r]) return G[r]; const s = girada(polis, r); s.px = profile(s, 'x', paso, pad); const py = profile(s, 'y', paso, pad); let p = 0; for (let i = 0; i < py.lo.length; i++) if (Number.isFinite(py.lo[i])) p = Math.max(p, py.hi[i] - py.lo[i] - 2 * pad + sep); s.colPitch = Math.max(p, 0.1); return (G[r] = s); };
  const C = []; giros.forEach((r) => { const A = de(r), px = A.colPitch; C.push({ shapes: [A], offsets: [0], px, pitches: [rowPitch(A, A, 0, px)] });
    for (let i = 1; i < 8; i++) { const s = px * i / 8; C.push({ shapes: [A], offsets: [0, s], px, pitches: [rowPitch(A, A, s, px), rowPitch(A, A, -s, px)] }); }
    if (giros.includes((r + 2) % 4)) { const B = de(r + 2), pb = Math.max(px, B.colPitch); for (let i = 0; i < 8; i++) { const s = pb * i / 8; C.push({ shapes: [A, B], offsets: [0, s], px: pb, pitches: [rowPitch(A, B, s, pb), rowPitch(B, A, -s, pb)] }); } } });
  let m = null; C.forEach((c) => { if (c.pitches.some((p) => !(p > 0))) return; const f = fillRows(c, { w: W, h: H || Infinity }, H ? Infinity : n); if (!f.total) return; const u = f.rows[f.rows.length - 1], largo = u.y + u.shape.h; if (!m || (H ? f.total > m.t || (f.total === m.t && largo < m.largo - 1e-6) : largo < m.largo - 1e-6)) m = { c, t: f.total, largo }; });
  if (!m) return null; const e = (v) => Math.ceil(v * 1000) / 1000;
  return { f: m.c.shapes.map((s) => ({ r: s.r, w: e(s.w), h: e(s.h), dx: e(s.dx), dy: e(s.dy) })), ox: m.c.offsets.map(e), px: e(m.c.px), py: m.c.pitches.map(e), cabe: m.t };
}
/* lo que se le puede pedir: igual desde trabajo.js (aparte) que en la página, si el navegador no deja trabajar aparte */
let crudo = null;
const HACE = {
  mira: (img) => ({ fondo: fondoDe(img), colores: sugiereColores(img) }),
  quita: (img, o) => quitaFondo(img, o),
  colores: (img, o) => { if (o.quita) quitaFondo(img, o.quita); return sugiereColores(img); },
  /* sin imagen: es el mismo trazo de hace un momento y sólo cambia el suavizado */
  lineas: (img, o) => { if (img) { if (o.quita) quitaFondo(img, o.quita); crudo = traza(img, o); } if (!crudo) throw Error('trazo'); return dibujoSvg(crudo, o.suave, o.recta); },
  contorno: (img, o) => contorno(img, o),
  acomoda: (img, o) => acomoda(o) || { no: true }
};
self.NuvoorTrazo = { hace: (que, img, o) => HACE[que](img, o || {}), fondoDe, quitaFondo, sugiereColores, paleta, traza, dibujoSvg, contorno, acomoda };
})(typeof self !== 'undefined' ? self : globalThis);
