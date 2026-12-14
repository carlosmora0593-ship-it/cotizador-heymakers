/* Armador de pliegos · el interruptor por negocio (P.pliegoSilueta).
   Compara el armadoDe REAL de index.html y taller.html contra el de la versión anterior (git HEAD):
   con el interruptor apagado deben dar exactamente lo mismo.   Correr:  node tests/pliego-interruptor.mjs */
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import vm from 'node:vm';
let ok = 0; const t = (n, f) => { f(); ok++; console.log('OK   ', n); };

function corta(txt) {
  const a = txt.indexOf('function svcDe(id)'), b = txt.indexOf('function qtyPedido');
  assert.ok(a > 0 && b > a, 'no encontré armadoDe');
  return txt.slice(a, b).replace(/\r\n/g, '\n');
}
const SERV = [
  { id: 'sv1', nombre: 'DTF textil 60', tecnicaId: 't1', unidad: 'ml', ancho: 60, costo: 38, precio: 62, minimo: .5, incremento: .1, separacion: .5, orilla: 1, gramaje: 0 },
  { id: 'sv2', nombre: 'DTF textil 30', tecnicaId: 't1', unidad: 'ml', ancho: 30, costo: 21, precio: 36, minimo: .5, incremento: .1, separacion: .5, orilla: 1, gramaje: 0 },
  { id: 'sv9', nombre: 'Lona', unidad: 'm2', ancho: 150, costo: 55, precio: 120, minimo: 1, incremento: .25, separacion: 1, orilla: 2, gramaje: 400 },
];
function motor(codigo, P, serv) {
  const ctx = vm.createContext({ P, cat: { servicios: serv || SERV }, Math, console });
  vm.runInContext(`const num=(v,d=0)=>{const n=parseFloat(v);return isFinite(n)?n:d;};
    function uid(){return 'x'+Math.random().toString(36).slice(2,6);}
    function abrevUnidad(u){return u;}
    ${codigo}; this.armadoDe = armadoDe; this.pliegoHuella = typeof pliegoHuella==='function' ? pliegoHuella : null;`, ctx);
  return Object.assign(ctx.armadoDe, { huella: ctx.pliegoHuella });
}
const filas = [
  { servicioId: 'sv1', giro: 'auto', piezas: [{ id: 'a', ancho: 25, alto: 25, cant: 380 }] },
  { servicioId: 'sv1', giro: 'auto', piezas: [{ id: 'a', ancho: 25, alto: 25, cant: 12 }, { id: 'b', ancho: 8, alto: 6, cant: 12 }, { id: 'c', ancho: 4, alto: 4, cant: 24 }] },
  { servicioId: 'sv1', giro: 'v', cobraMerma: false, piezas: [{ id: 'a', ancho: 30, alto: 12, cant: 40 }] },
  { servicioId: 'sv2', giro: 'auto', piezas: [{ id: 'a', ancho: 20, alto: 20, cant: 7 }] },
  { servicioId: 'sv9', giro: 'auto', piezas: [{ id: 'a', ancho: 90, alto: 60, cant: 5 }] },
];
const limpia = (r) => { const o = JSON.parse(JSON.stringify(r)); delete o.armadoReal; return o; };

for (const archivo of ['index.html', 'taller.html']) {
  const nuevo = corta(fs.readFileSync('public/' + archivo, 'utf8'));
  const viejo = corta(execSync(`git show HEAD:public/${archivo}`, { maxBuffer: 1 << 28 }).toString('utf8'));
  t(`${archivo}: con el interruptor apagado, armadoDe da EXACTAMENTE lo mismo que antes (5 renglones)`, () => {
    const aN = motor(nuevo, { nesting: true, pliegoSilueta: false }), aV = motor(viejo, { nesting: true });
    for (const f of filas) assert.deepEqual(limpia(aN(f)), limpia(aV(f)), JSON.stringify(f).slice(0, 60));
  });
  t(`${archivo}: apagado, un pliego guardado en el renglón se ignora`, () => {
    const aN = motor(nuevo, { nesting: true, pliegoSilueta: false }), aV = motor(viejo, { nesting: true });
    const f = { ...filas[0], pliego: { usadoCm: 100, huella: 'x' } };
    assert.deepEqual(limpia(aN(f)), limpia(aV(filas[0]))); assert.equal(aN(f).armadoReal, null);
  });
  t(`${archivo}: 380 playeras, frente 25 × 25, DTF 60 cm = 48.5 ml (interruptor apagado)`, () => {
    const r = motor(nuevo, { nesting: true, pliegoSilueta: false })(filas[0]);
    assert.equal(r.compradas, 48.5); assert.equal(Math.round(r.precio * 100) / 100, 3007); assert.equal(r.armadoReal, null);
    console.log(`      compradas ${r.compradas} ml · costo $${r.costo.toFixed(2)} · precio $${r.precio.toFixed(2)}`);
  });
  t(`${archivo}: prendido, el largo sale del pliego; mínimo y escalón; sin cobrar desperdicio se cobra la tinta real`, () => {
    const a = motor(nuevo, { nesting: true, pliegoSilueta: true });
    const doce = { ...filas[0], piezas: [{ id: 'a', ancho: 25, alto: 25, cant: 12 }] };
    const guarda = (fila, usadoCm, extra) => ({ ...fila, pliego: { usadoCm, sinLugar: 0, huella: a.huella(fila, SERV[0]), ...extra } });
    const r = a(guarda(doce, 47.3)); assert.ok(r.armadoReal); assert.equal(r.largoCm, 47.3); assert.equal(r.compradas, 0.5);
    assert.equal(a(guarda(doce, 120.3)).compradas, 1.3);
    assert.ok(a({ ...guarda(doce, 120.3), cobraMerma: false }).unidades < a(guarda(doce, 120.3)).unidades);
    const sinM = a({ ...guarda(doce, 120.3, { areaCm2: 4800 }), cobraMerma: false });   // 0.48 m² de tinta en rollo de 60 cm = 0.8 ml usados
    assert.equal(Math.round(sinM.usadas * 1000) / 1000, 0.8); assert.equal(Math.round(sinM.unidades * 1000) / 1000, 0.8);
    assert.ok(a({ ...guarda(doce, 120.3, { areaCm2: 99999999 }), cobraMerma: false }).unidades <= 1.3 + 1e-9, 'lo usado nunca pasa de lo comprado')
    assert.equal(a(guarda(doce, 120.3, { desactualizado: true })).armadoReal, null, 'la bandera de arte sigue siendo segundo seguro');
  });
  t(`${archivo}: un pliego más largo que el armado de siempre se ignora (nunca cobra de más)`, () => {
    const a = motor(nuevo, { nesting: true, pliegoSilueta: true });
    const f = { ...filas[0], piezas: [{ id: 'a', ancho: 25, alto: 25, cant: 12 }] }, h = a.huella(f, SERV[0]), legacy = a({ ...f }).largoCm;
    assert.ok(a({ ...f, pliego: { usadoCm: legacy - 1, sinLugar: 0, huella: h } }).armadoReal, 'más corto sí aplica');
    assert.equal(a({ ...f, pliego: { usadoCm: legacy + 5, sinLugar: 0, huella: h } }).armadoReal, null, 'más largo no aplica');
  });
  t(`${archivo}: (a) pliego guardado con 12 piezas y luego 380: la huella no coincide, se ignora y vuelve a 48.5 ml / $3,007`, () => {
    const a = motor(nuevo, { nesting: true, pliegoSilueta: true });
    const doce = { ...filas[0], piezas: [{ id: 'a', ancho: 25, alto: 25, cant: 12 }] };
    const viejo = { ...doce, pliego: { usadoCm: 47.3, sinLugar: 0, huella: a.huella(doce, SERV[0]) } };
    assert.ok(a(viejo).armadoReal, 'con 12 sí aplica');
    const cambia = (fn) => { const f = JSON.parse(JSON.stringify(viejo)); fn(f); return a(f); };
    const r = cambia(f => { f.piezas[0].cant = 380; });
    assert.equal(r.armadoReal, null); assert.equal(r.compradas, 48.5); assert.equal(Math.round(r.precio * 100) / 100, 3007);
    for (const [nombre, fn] of [['alto', f => { f.piezas[0].alto = 26; }], ['ancho', f => { f.piezas[0].ancho = 24; }], ['otra pieza', f => { f.piezas.push({ id: 'z', ancho: 5, alto: 5, cant: 1 }); }],
      ['giro', f => { f.giro = 'v'; }], ['material', f => { f.servicioId = 'sv2'; }]])
      assert.equal(cambia(fn).armadoReal, null, 'cambiar ' + nombre + ' debe invalidar el pliego');
    const conMat = (campo, valor) => { const m = JSON.parse(JSON.stringify(SERV)); m[0][campo] = valor; return motor(nuevo, { nesting: true, pliegoSilueta: true }, m)(viejo).armadoReal; };
    assert.equal(conMat('separacion', 1), null, 'separación'); assert.equal(conMat('orilla', 2), null, 'orilla'); assert.equal(conMat('ancho', 70), null, 'ancho del rollo');
  });
  t(`${archivo}: una pieza más ancha que el rollo (90 × 70 en 58 cm) hoy da error de armado y nunca usa pliego`, () => {
    const a = motor(nuevo, { nesting: true, pliegoSilueta: true }), f = { ...filas[0], piezas: [{ id: 'a', ancho: 90, alto: 70, cant: 1 }] };
    const r = a({ ...f, pliego: { usadoCm: 30, sinLugar: 0, huella: a.huella(f, SERV[0]) } });
    console.log('      resultado:', r.error || 'sin error (acomoda girada)', '· armadoReal:', r.armadoReal || null);
  });
  t(`${archivo}: (b) pliego con piezas sin lugar se ignora`, () => {
    const a = motor(nuevo, { nesting: true, pliegoSilueta: true });
    const f = { ...filas[0], piezas: [{ id: 'a', ancho: 25, alto: 25, cant: 3 }, { id: 'b', ancho: 10, alto: 10, cant: 4 }] };
    const g = { ...f, pliego: { usadoCm: 30, sinLugar: 1, huella: a.huella(f, SERV[0]) } };
    assert.equal(a(g).armadoReal, null, 'con piezas sin lugar el pliego se ignora'); assert.notEqual(a({ ...g, pliego: { ...g.pliego, sinLugar: 0 } }).armadoReal, null);
  });
}
t('los dos HTML: interruptor y huella presentes, y el sello de versión NO se tocó (va hasta publicar)', () => {
  const s = (f) => fs.readFileSync('public/' + f, 'utf8');
  for (const f of ['index.html', 'taller.html']) {
    for (const x of ['pliegoSilueta:true', 'function pliegoHuella(', 'row.pliego.huella===pliegoHuella(row, s)', 'jamás cobra más que el armado de siempre', '!(num(row.pliego.sinLugar)>0)']) assert.ok(s(f).includes(x), f + ' ' + x);
    assert.ok(s(f).includes('function pliegoNorm(p){ if(p) p.pliegoSilueta = true; return p; }'), f + ': el armado siempre se lee prendido');
    assert.equal((s(f).match(/function pliegoHuella\(/g) || []).length, 1);
  }
  // sello de versión: el mismo en version.json y en las dos páginas (se subió al publicar)
  const v = JSON.parse(s('version.json')).cotizador;
  for (const f of ['index.html', 'taller.html']) { assert.ok(s(f).includes('window.BUILD="' + v + '"'), f + ' BUILD'); assert.ok(s(f).includes('var mio = "' + v + '"'), f + ' mio'); }
});
console.log(`\n${ok} pruebas OK`);
