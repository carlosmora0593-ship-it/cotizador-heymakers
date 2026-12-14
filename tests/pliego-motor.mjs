/* Armador de pliegos · pruebas del MOTOR (sin navegador).  Correr:  node tests/pliego-motor.mjs */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const M = require('../public/pliego-motor.js');
let ok = 0; const t = (n, f) => { f(); ok++; console.log('OK   ', n); };

/* ---------- siluetas de prueba (alfa real, con transparencia) ---------- */
const R = 160;
function alfa(f) { const d = new Uint8Array(R * R); for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) d[y * R + x] = f((x + .5) / R, (y + .5) / R) ? 255 : 0; return { w: R, h: R, datos: d }; }
const enPoli = (p, x, y) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, yi] = p[i], [xj, yj] = p[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
const estrella = (n, Re, ri) => { const p = []; for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + i * Math.PI / n, r = i % 2 ? ri : Re; p.push([.5 + Math.cos(a) * r, .5 + Math.sin(a) * r]); } return p; };
const FORMAS = {
  circulo: alfa((x, y) => (x - .5) ** 2 + (y - .5) ** 2 < .24 ** 2 * 4 * .25 * 4 / 4 * 1.0 && (x - .5) ** 2 + (y - .5) ** 2 < .2401),
  corazon: alfa((x, y) => { const u = (x - .5) * 2.4, v = -(y - .45) * 2.4; return (u * u + v * v - 1) ** 3 - u * u * v ** 3 < 0; }),
  rayo: alfa((x, y) => enPoli([[.62, .02], [.14, .58], [.42, .58], [.3, .98], [.86, .38], [.56, .38], [.76, .02]], x, y)),
  estrella: alfa((x, y) => enPoli(estrella(5, .5, .21), x, y)),
  cactus: alfa((x, y) => (x > .38 && x < .62 && y > .1) || (x > .12 && x < .3 && y > .38 && y < .62) || (x > .12 && x < .62 && y > .5 && y < .62) || (x > .62 && x < .86 && y > .3 && y < .42) || (x > .74 && x < .86 && y > .3 && y < .7 && x > .5 && y < .7) || (x > .38 && x < .86 && y > .58 && y < .7)),
  luna: alfa((x, y) => (x - .5) ** 2 + (y - .5) ** 2 < .2401 && !((x - .68) ** 2 + (y - .42) ** 2 < .17 ** 2 * 1.9)),
  anillo: alfa((x, y) => { const r = (x - .5) ** 2 + (y - .5) ** 2; return r < .2401 && r > .09; }),
  triangulo: alfa((x, y) => enPoli([[.5, .04], [.96, .96], [.04, .96]], x, y)),
  ele: alfa((x, y) => (x > .08 && x < .36 && y > .04) || (x > .08 && y > .72 && y < .96)),
  cruz: alfa((x, y) => (x > .36 && x < .64) || (y > .36 && y < .64)),
  texto: alfa((x, y) => { // «G10»: tres letras a trazos, con huecos entre ellas
    const L = (a, b) => x > a && x < b; const e = .12;
    const G = L(.04, .3) && ((y < e + .12 && y > .12) || (y > .74 && y < .86) || x < .04 + e) ;
    const U = L(.4, .46) || (L(.4, .56) && y > .14 && y < .26); const C = L(.66, .94) && ((y > .12 && y < .24) || (y > .76 && y < .88) || L(.66, .78) || L(.82, .94));
    return (G || U || C) && y > .1 && y < .9;
  }),
  flecha: alfa((x, y) => enPoli([[.04, .38], [.56, .38], [.56, .12], [.96, .5], [.56, .88], [.56, .62], [.04, .62]], x, y)),
};
const nombres = Object.keys(FORMAS);
const DIS = nombres.map((n, i) => ({ id: n, alfa: FORMAS[n], px: 1200 + i * 100 }));
const tams = [[14, 14], [16, 15], [12, 20], [15, 15], [14, 18], [13, 13], [12, 12], [15, 15], [10, 18], [13, 13], [20, 14], [18, 12]];
const designs = DIS.map((d, i) => ({ uid: 'u' + i, d, w: tams[i][0], h: tams[i][1], copies: 4, rot: true }));
const mat = M.matDeCatalogo({ id: 'sv1', nombre: 'Impresión DTF textil 60 cm', ancho: 60, costo: 38, precio: 62, minimo: 0.5, incremento: 0.1, separacion: 0.5, orilla: 1 });

t('matDeCatalogo: DTF 60 cm → ancho útil 58, mínimo 50 cm, escalón 10 cm', () => {
  assert.equal(mat.ancho, 58); assert.equal(mat.min, 50); assert.equal(mat.inc, 10); assert.equal(mat.sep, .5);
});

/* ---------- 1. Píxeles ---------- */
const st = { designs, pins: {}, ord: { t: 'a' }, modo: 'sil', cobraMerma: true, rot: true };
let L;
const t0 = Date.now(); L = M.computeLayout(st, mat); const ms1 = Date.now() - t0;
const totalPiezas = designs.reduce((s, D) => s + D.copies, 0);

function verifica(L, designs, mat) {
  const W = Math.floor(mat.ancho / M.CELL), H = Math.ceil(L.usedCm / M.CELL) + 12;
  const dueño = new Int32Array(W * (H + 40)).fill(-1), prop = L.show.placed;
  const radio = Math.ceil((L.sep) / M.CELL) - 1;
  let traslapes = 0, fuera = 0;
  const porUid = Object.fromEntries(designs.map(D => [D.uid, D]));
  prop.forEach((p, idx) => {
    const D = porUid[p.key.split(':')[0]], s = M.siluetaCruda(D.d, p.wcm, p.hcm, p.r, false), k = p.M.k;
    for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (s.occ[y * s.w + x]) {
      const gx = p.x + k + x, gy = p.y + k + y;
      if (gx < 0 || gx >= W) { fuera++; continue; }
      if (dueño[gy * W + gx] !== -1) traslapes++; else dueño[gy * W + gx] = idx;
    }
  });
  let juntas = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = dueño[y * W + x]; if (a < 0) continue;
    for (let dy = -radio; dy <= radio; dy++) for (let dx = -radio; dx <= radio; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || xx >= W || yy < 0) continue; const b = dueño[yy * W + xx]; if (b >= 0 && b !== a) juntas++; } }
  return { traslapes, fuera, juntas, n: prop.length };
}
t('píxeles: 12 siluetas irregulares × 4 copias, cero traslapes, dentro del ancho, separación respetada', () => {
  const v = verifica(L, designs, mat);
  assert.equal(v.n, totalPiezas); assert.equal(L.unplaced.length, 0);
  assert.equal(v.traslapes, 0, 'traslapes'); assert.equal(v.fuera, 0, 'fuera del ancho'); assert.equal(v.juntas, 0, 'separación menor a 0.5 cm');
  assert.ok(L.silUsed <= L.recUsed + 1e-9, 'por silueta no puede salir más largo que rectángulos');
  console.log(`      ${v.n} piezas · silueta ${L.silUsed.toFixed(1)} cm (compra ${L.silBuy}) vs rectángulos ${L.recUsed.toFixed(1)} cm (compra ${L.recBuy}) · ahorro ${(100 * (1 - L.silUsed / L.recUsed)).toFixed(1)} % de largo · ${L.rotadas} giradas · ${ms1} ms`);
});
t('píxeles: el modo «Rectángulos» tampoco traslapa', () => {
  const Lr = M.computeLayout({ ...st, modo: 'rect' }, mat);
  const v = verifica(Lr, designs, mat); assert.equal(v.traslapes, 0); assert.equal(v.fuera, 0);
});
t('determinismo: mismos datos, mismo pliego', () => {
  M.limpiaCache(); const L2 = M.computeLayout(st, mat);
  assert.deepEqual(L2.show.placed.map(p => [p.key, p.x, p.y, p.r]), L.show.placed.map(p => [p.key, p.x, p.y, p.r]));
  const a = M.computeLayout({ ...st, ord: { t: 'rand', seed: 3 } }, mat), b = M.computeLayout({ ...st, ord: { t: 'rand', seed: 3 } }, mat);
  assert.deepEqual(a.show.placed.map(p => [p.key, p.x, p.y]), b.show.placed.map(p => [p.key, p.x, p.y]));
});
t('fijar: fijar todo donde ya está da el mismo largo; fijar o arrastrar de más se rechaza y nunca alarga; quitar el pin regresa igual', () => {
  const todos = {}; L.show.placed.forEach(p => { todos[p.key] = { x: p.x, y: p.y, r: p.r, auto: true }; });
  const Lt = M.computeLayout({ ...st, pins: todos }, mat);
  assert.equal(Lt.usedCm, L.usedCm); assert.equal(verifica(Lt, designs, mat).traslapes, 0);
  let aceptadas = 0, rechazadas = 0;
  for (const i of [0, 7, 15, 23, 31, 40]) {
    const p = L.show.placed[i], pin = { [p.key]: { x: p.x, y: p.y + 8, r: p.r } };   // lo «arrastro» 2 cm hacia abajo
    const res = M.intentaFijar(st, mat, pin, L);
    assert.ok(res.L.usedCm <= L.usedCm + M.CELL + 1e-9, 'el pliego se alargó');
    if (res.ok) { aceptadas++; assert.equal(verifica(res.L, designs, mat).traslapes, 0); } else { rechazadas++; assert.equal(res.L, L); }
  }
  console.log(`      arrastres: ${aceptadas} aceptados, ${rechazadas} rechazados por alargar o no caber`);
  const Lq = M.computeLayout({ ...st, pins: {} }, mat);
  assert.deepEqual(Lq.show.placed.map(p => [p.key, p.x, p.y, p.r]), L.show.placed.map(p => [p.key, p.x, p.y, p.r]));
});

/* ---------- 2. Tiempo y tope ---------- */
t('tiempo: 40 diseños y 200 copias en 5 s o menos', () => {
  const ds = []; for (let i = 0; i < 40; i++) { const base = DIS[i % DIS.length]; ds.push({ uid: 'z' + i, d: { ...base, id: base.id + i }, w: 8 + (i % 7) * 1.5, h: 8 + ((i * 3) % 9) * 1.4, copies: 5, rot: true }); }
  assert.equal(ds.reduce((s, D) => s + D.copies, 0), 200);
  const a = Date.now(); const L2 = M.computeLayout({ designs: ds, pins: {}, ord: { t: 'a' }, modo: 'sil', rot: true }, mat); const ms = Date.now() - a;
  console.log(`      40 diseños / 200 copias: ${ms} ms · largo ${L2.usedCm.toFixed(1)} cm (rect ${L2.recUsed.toFixed(1)})`);
  assert.ok(ms <= 5000, ms + ' ms'); assert.equal(L2.unplaced.length, 0);
});
t('topes: al pasarse de tiempo cae a rectángulos, con aviso, y sin piezas perdidas', () => {
  const ds = [{ uid: 'q', d: DIS[0], w: 6, h: 6, copies: 400, rot: true }];
  const L2 = M.computeLayout({ designs: ds, pins: {}, ord: { t: 'a' }, modo: 'sil', rot: true }, mat, { limiteMs: 3 });
  assert.equal(L2.agotado, true); assert.equal(L2.fallback.motivo, 'tiempo'); assert.match(L2.fallback.aviso, /rectángulos/);
  assert.equal(L2.show, L2.rec); assert.equal(L2.unplaced.length, 0); assert.equal(L2.show.placed.length, 400);
  assert.equal(L2.ahorroCm, 0);
});
t('topes: arriba de maxPiezas no calcula, avisa y deja el armado de siempre', () => {
  const ds = [{ uid: 'q', d: DIS[0], w: 3, h: 3, copies: 2500, rot: true }];
  const a = Date.now(), L2 = M.computeLayout({ designs: ds, pins: {}, ord: { t: 'a' }, modo: 'sil', rot: true }, mat);
  assert.equal(L2.sinPliego, true); assert.equal(L2.fallback.motivo, 'piezas'); assert.ok(Date.now() - a < 500, 'tardó en rendirse');
  assert.equal(M.liviano(L2).sinPliego, true);
});
t('topes: lo liviano del Worker no trae máscaras ni cuadrícula', () => {
  const lv = M.liviano(L), txt = JSON.stringify(lv);
  assert.ok(txt.length < 20000, txt.length + ' bytes'); assert.equal(lv.placed.length, totalPiezas); assert.ok(!('G' in lv) && !('sil' in lv));
});

/* ---------- 3. Cobro ---------- */
t('cobro: el largo comprado respeta mínimo y escalón', () => {
  assert.equal(M.buyOf(mat, 0), 0); assert.equal(M.buyOf(mat, 1), 50); assert.equal(M.buyOf(mat, 50), 50);
  assert.equal(M.buyOf(mat, 50.01), 60); assert.equal(M.buyOf(mat, 237), 240); assert.equal(M.buyOf(mat, 240.0000001), 240); assert.equal(M.buyOf(mat, 240.2), 250);
  const m2 = M.matDeCatalogo({ ancho: 110, orilla: 2, costo: 21, precio: 36, minimo: 1, incremento: 0.5, separacion: 0.8 });
  assert.equal(M.buyOf(m2, 101), 150); assert.equal(M.buyOf(m2, 30), 100);
});
t('cobro: con «Cobrar el espacio desperdiciado» apagado se cobra lo usado', () => {
  const Lc = M.computeLayout({ ...st, cobraMerma: true }, mat), Ln = M.computeLayout({ ...st, cobraMerma: false }, mat);
  assert.equal(Lc.cobraCm, Lc.buyCm); assert.equal(Ln.cobraCm, Ln.usedCm); assert.ok(Ln.cobraCm <= Lc.cobraCm);
  const nc = M.numeros(st, Lc), nn = M.numeros(st, Ln);
  assert.ok(Math.abs(nc.precio - Lc.buyCm / 100 * 62) < 1e-9); assert.ok(Math.abs(nn.precio - Ln.usedCm / 100 * 62) < 1e-9);
  assert.ok(Math.abs(nc.costo - Lc.buyCm / 100 * 38) < 1e-9, 'el costo siempre es lo comprado');
});
t('caso real de Carlos: 380 playeras, frente 25 × 25, DTF 60 cm = 48.5 ml (rectángulos y silueta)', () => {
  const cuadro = { id: 'cuad', alfa: { w: 8, h: 8, datos: new Uint8Array(64).fill(255) } };
  const D = [{ uid: 'p', d: cuadro, w: 25, h: 25, copies: 380, rot: true }];
  const a = Date.now(); const Lk = M.computeLayout({ designs: D, pins: {}, ord: { t: 'a' }, modo: 'sil', rot: true }, mat); const ms = Date.now() - a;
  // la cuenta de siempre (acomodaGrupo): 2 por fila, 190 filas de 25.5 menos la última separación
  const util = 60 - 2, g = .5, porFila = Math.floor((util + g) / (25 + g)), filas = Math.ceil(380 / porFila), cmLegado = filas * (25 + g) - g;
  const legadoMl = Math.ceil((cmLegado / 100 - 1e-9) / 0.1) * 0.1;
  console.log(`      legado: ${porFila}/fila × ${filas} filas = ${cmLegado} cm → ${legadoMl.toFixed(2)} ml · motor: rect ${Lk.recBuy} cm, silueta ${Lk.silBuy} cm (${ms} ms)`);
  assert.equal(Math.round(legadoMl * 10) / 10, 48.5);
  assert.equal(Lk.recBuy, 4850); assert.equal(Lk.silBuy, 4850); assert.equal(Lk.buyCm, 4850); assert.equal(Lk.unplaced.length, 0);
});

/* ---------- 4. Reparto, nitidez, caben más ---------- */
t('reparto: la suma cuadra al centavo (2000 casos al azar)', () => {
  const r = M.mulberry(7); for (let i = 0; i < 2000; i++) { const n = 1 + Math.floor(r() * 6), pesos = Array.from({ length: n }, () => r() * 100 + .01), total = Math.round(r() * 1e6) / 100;
    const rep = M.repartir(total, pesos); assert.equal(Math.round(rep.reduce((a, b) => a + b, 0) * 100), Math.round(total * 100)); assert.ok(rep.every(x => x >= 0)); }
});
t('nitidez: bordes de cada umbral', () => {
  const dpi = (d) => M.nitidez({ px: d }, 2.54, 2.54); // 1 pulgada: px = dpi
  assert.equal(dpi(250).nivel, 'ok'); assert.equal(dpi(249.99).nivel, 'justo'); assert.equal(dpi(150).nivel, 'justo'); assert.equal(dpi(149.99).nivel, 'bajo');
  assert.equal(M.nitidez({}, 10, 10).nivel, 'vector');
  const n = M.nitidez({ px: 2500 }, 20, 10); assert.ok(Math.abs(n.maxW - 25.4) < 1e-9 && Math.abs(n.maxH - 12.7) < 1e-9);
});
t('«caben N más»: lo que entra en lo ya pagado no alarga el pliego', () => {
  const D = [{ uid: 'c', d: DIS[0], w: 14, h: 14, copies: 9, rot: true }]; const s2 = { designs: D, pins: {}, ord: { t: 'a' }, modo: 'sil', rot: true };
  const Lc = M.computeLayout(s2, mat), n = M.cabenMas(Lc, D[0]);
  const Lm = M.computeLayout({ ...s2, designs: [{ ...D[0], copies: 9 + n }] }, mat);
  console.log(`      ${n} copias más caben en ${Lc.buyCm} cm pagados`);
  assert.ok(Lm.buyCm <= Lc.buyCm, 'meter las copias extra subió lo comprado');
});

t('recorte de bordes transparentes: la medida es la de la tinta', () => {
  const c = M.recortaAlfa(FORMAS.circulo), ancho = c.fx * 14;
  assert.ok(c.alfa.w < FORMAS.circulo.w && c.fx < .55 && c.fx > .45, 'fx ' + c.fx);
  assert.ok(Math.abs(c.alfa.w - c.alfa.h) <= 1);
  assert.equal(M.recortaAlfa({ w: 4, h: 4, datos: new Uint8Array(16) }).vacio, true);
  console.log(`      un círculo en lienzo de 14 cm mide ${ancho.toFixed(1)} cm de tinta`);
});

t('pieza más ancha que el rollo (90 × 70 en 58 cm): queda sin lugar, avisa y NO se puede guardar', () => {
  const ds = [{ uid: 'g', d: DIS[0], w: 90, h: 70, copies: 1, rot: true }, { uid: 'h', d: DIS[0], w: 10, h: 10, copies: 3, rot: true }];
  const L2 = M.computeLayout({ designs: ds, pins: {}, ord: { t: 'a' }, modo: 'sil', rot: true }, mat);
  assert.equal(L2.sinLugar, 1); assert.equal(L2.anchas.length, 1); assert.match(L2.aviso, /más ancho/); assert.equal(M.paraGuardar(L2, 'h'), null);
  const ok = M.paraGuardar(L, 'huella'); assert.equal(ok.sinLugar, 0); assert.equal(ok.huella, 'huella'); assert.ok(JSON.stringify(ok).length < 500);
});

t('fijar a mano: encimar una pieza sobre otra o sacarla del rollo se rechaza', () => {
  const p0 = L.show.placed[0], p1 = L.show.placed[1];
  const encima = M.intentaFijar(st, mat, { [p1.key]: { x: p0.x, y: p0.y, r: p1.r } , [p0.key]: { x: p0.x, y: p0.y, r: p0.r } }, L);
  assert.equal(encima.ok, false); assert.match(encima.motivo, /encima|sale/); assert.equal(encima.L, L);
  const fuera = M.intentaFijar(st, mat, { [p0.key]: { x: -3, y: 0, r: p0.r } }, L);
  assert.equal(fuera.ok, false);
});

/* ---------- 5. Hoja (fórmulas de Duet) ---------- */
const E = await import('../public/prepress/imposition-engine.js');
t('hoja: tarjetas 9 × 5 cm en tabloide 11 × 17 → 24 por hoja con computeGrid de Duet', () => {
  const sheet = { ...E.SHEET_PRESETS.tabloide_11x17, orientation: 'portrait', marginsMm: { top: 0, right: 0, bottom: 0, left: 0 } };
  const g0 = E.computeGrid(sheet, { w: 90, h: 50 }), g1 = E.computeGrid(sheet, { w: 50, h: 90 });
  const n0 = g0.fits ? g0.cells.length : 0, n1 = g1.fits ? g1.cells.length : 0;
  console.log(`      derecha ${n0} · girada ${n1}`); assert.equal(Math.max(n0, n1), 24);
});
console.log(`\n${ok} pruebas OK`);
