/* Armador de pliegos · ¿el motor de Rollo aguanta una hoja (ancho y largo fijos)?  Correr:  node tests/pliego-hoja.mjs
   Las medidas de hoja de aquí son valores de PRUEBA, no una lista de tamaños del producto. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const M = require('../public/pliego-motor.js');
let ok = 0; const t = (n, f) => { f(); ok++; console.log('OK   ', n); };
const R = 120;
const alfa = (f) => { const d = new Uint8Array(R * R); for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) d[y * R + x] = f((x + .5) / R, (y + .5) / R) ? 255 : 0; return { w: R, h: R, datos: d }; };
const LLENO = { id: 'lleno', alfa: alfa(() => true), px: 3000 };
const CIRC = { id: 'circ', alfa: alfa((x, y) => (x - .5) ** 2 + (y - .5) ** 2 < .24), px: 3000 };
const TRI = { id: 'tri', alfa: alfa((x, y) => y > .08 && Math.abs(x - .5) < (y - .08) * .55), px: 3000 };
const hoja = (o) => M.matDeHoja(Object.assign({ ancho: 30, largo: 40, margen: 1, sep: 0.4 }, o));
const st = (d, w, h, n, modo, extra) => Object.assign({ designs: [{ uid: 'u', d, w, h, copies: n, rot: true }], pins: {}, ord: { t: 'a' }, modo, cobraMerma: true, rot: true }, extra || {});

/* cada copia colocada debe quedar dentro de la hoja y sin tocar a otra */
function revisa(L, mat, designs) {
  // coordenadas ÚTILES: (0,0) es la esquina de dentro del margen; la silueta debe quedar en [0, ancho] × [0, largo]
  const W = Math.round(mat.ancho / M.CELL), H = Math.round(mat.largoMax / M.CELL), dueño = new Int32Array((W + 8) * (H + 8)).fill(-1); let fuera = 0, traslapes = 0;
  const por = Object.fromEntries(designs.map(D => [D.uid, D]));
  L.show.placed.forEach((p, i) => {
    const D = por[p.key.split(':')[0]], s = M.siluetaCruda(D.d, p.wcm, p.hcm, p.r, L.show === L.rec), q = M.posCm(mat, p), ox = Math.round((q.x - mat.orilla) / M.CELL), oy = Math.round((q.y - mat.orilla) / M.CELL);
    for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (s.occ[y * s.w + x]) {
      const gx = ox + x, gy = oy + y;
      if (gx < 0 || gx >= W || gy < 0 || gy >= H) { fuera++; continue; }
      if (dueño[gy * (W + 8) + gx] !== -1) traslapes++; else dueño[gy * (W + 8) + gx] = i;
    }
  });
  return { fuera, traslapes };
}

t('matDeHoja: ancho y largo útiles descuentan el margen de los dos lados; no inventa tamaños', () => {
  const m = hoja({}); assert.equal(m.ancho, 28); assert.equal(m.largoMax, 38); assert.equal(m.hoja, true); assert.equal(m.orilla, 1);
  assert.equal(typeof M.TAMANOS_HOJA, 'undefined');
});
t('tarjetas 9×5 en rectángulos: caben las que el cálculo a mano dice y ninguna se sale del largo', () => {
  const m = hoja({}), D = [{ uid: 'u', d: LLENO, w: 9, h: 5, copies: 400, rot: true }];
  const L = M.computeLayout(st(LLENO, 9, 5, 400, 'rect'), m);
  const r = revisa(L, m, D); assert.equal(r.fuera, 0); assert.equal(r.traslapes, 0);
  assert.ok(L.usedCm <= m.largoMax + 1e-6, 'usó ' + L.usedCm + ' de ' + m.largoMax);
  assert.equal(L.show.placed.length + L.sinLugar, 400); assert.ok(L.sinLugar > 0);
  // cota de área: nunca más copias que el área útil permite
  assert.ok(L.show.placed.length * 45 <= 28 * 38 + 1e-6);
  // y al menos una cuadrícula simple girando todas igual: 3 por renglón × 7 renglones con la separación
  assert.ok(L.show.placed.length >= 3 * 7, 'colocó ' + L.show.placed.length);
  console.log('      tarjetas: ' + L.show.placed.length + ' por hoja, ' + L.sinLugar + ' sin lugar');
});
t('pedido que sí cabe en una hoja: sinLugar 0, se compra una hoja completa', () => {
  const m = hoja({}), L = M.computeLayout(st(LLENO, 9, 5, 12, 'sil'), m);
  assert.equal(L.sinLugar, 0); assert.equal(L.buyCm, m.largoMax); assert.ok(L.usedCm < m.largoMax);
  assert.ok(M.paraGuardar(L, 'h'));
});
t('pedido que NO cabe: sinLugar > 0, no se guarda, y el aviso lo dice', () => {
  const m = hoja({}), L = M.computeLayout(st(LLENO, 9, 5, 400, 'sil'), m);
  assert.ok(L.sinLugar > 0); assert.equal(M.paraGuardar(L, 'h'), null); assert.match(L.aviso, /No les encontré lugar/);
});
for (const [nom, D, w, h, n] of [['círculos', CIRC, 6, 6, 200], ['triángulos', TRI, 7, 6, 200], ['círculos grandes', CIRC, 12, 12, 30]]) {
  t('por silueta (' + nom + '): dentro de la hoja, sin traslapes, y nunca caben menos que en rectángulos', () => {
    const m = hoja({}), des = [{ uid: 'u', d: D, w, h, copies: n, rot: true }];
    const A = M.computeLayout(st(D, w, h, n, 'sil'), m), B = M.computeLayout(st(D, w, h, n, 'rect'), m);
    for (const L of [A, B]) { const r = revisa(L, m, des); assert.equal(r.fuera, 0); assert.equal(r.traslapes, 0); assert.ok(L.usedCm <= m.largoMax + 1e-6); }
    assert.ok(A.show.placed.length >= B.show.placed.length, 'silueta ' + A.show.placed.length + ' vs rect ' + B.show.placed.length);
    console.log('      ' + nom + ': silueta ' + A.show.placed.length + ' · rectángulos ' + B.show.placed.length + (A.fallback ? ' (cayó a rectángulos)' : ''));
  });
}
t('una pieza más larga que la hoja gira si cabe girada; si no cabe de ninguna forma, queda sin lugar', () => {
  const m = hoja({ ancho: 20, largo: 40 });   // útil 18 × 38
  let L = M.computeLayout(st(LLENO, 30, 10, 1, 'rect'), m); assert.equal(L.sinLugar, 0); assert.equal(L.show.placed[0].r % 2, 1);   // 30 de largo no cabe de ancho (18): gira
  L = M.computeLayout(st(LLENO, 30, 25, 1, 'rect'), m); assert.equal(L.sinLugar, 1);
});
t('fijar a mano en una hoja: no se puede sacar la pieza por abajo del largo', () => {
  const m = hoja({}), s0 = st(CIRC, 6, 6, 6, 'sil'), L0 = M.computeLayout(s0, m), p = L0.show.placed[0];
  const fuera = { [p.key]: { x: p.x, y: Math.ceil(m.largoMax / M.CELL) + 10, r: p.r } };
  const r = M.intentaFijar(s0, m, fuera, L0); assert.equal(r.ok, false);
});
t('cabenMas funciona dentro del tope de la hoja', () => {
  const m = hoja({}), s0 = st(LLENO, 9, 5, 10, 'rect'), L = M.computeLayout(s0, m);
  const n = M.cabenMas(L, s0.designs[0]); assert.ok(n >= 0 && L.show.placed.length + n <= 3 * 8 + 6);
  const full = M.computeLayout(st(LLENO, 9, 5, 400, 'rect'), m); assert.equal(M.cabenMas(full, st(LLENO, 9, 5, 1, 'rect').designs[0]), 0);
});
t('capacidadHoja: cuántas de UNA pieza caben en una hoja, igual que armando el pedido completo', () => {
  const m = hoja({}), c = M.capacidadHoja(st(LLENO, 9, 5, 1, 'rect'), m, { uid: 'u', d: LLENO, w: 9, h: 5, rot: true });
  const L = M.computeLayout(st(LLENO, 9, 5, 400, 'rect'), m); assert.equal(c.n, L.show.placed.length);
});
t('el rollo de siempre no cambió: sin maxLen sigue llegando a MAXCM', () => {
  const mat = M.matDeCatalogo({ id: 's', nombre: 'DTF 60', ancho: 60, costo: 38, precio: 62, minimo: 0.5, incremento: 0.1, separacion: 0.5, orilla: 1 });
  const L = M.computeLayout(st(LLENO, 20, 20, 400, 'rect'), mat); assert.equal(L.sinLugar, 0); assert.ok(L.usedCm > 3000);
});
t('tiempo: una hoja con 300 copias por silueta responde en pocos segundos', () => {
  const t0 = Date.now(); M.computeLayout(st(TRI, 3, 3, 300, 'sil'), hoja({})); assert.ok(Date.now() - t0 < 6500);
});
console.log(`\n${ok} pruebas OK`);
