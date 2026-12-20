/* Importar artículos desde cualquier Excel: el análisis (public/importar-articulos.js) con los ejemplos de
   tests/importar-articulos/ejemplos (datos inventados).
   Correr:  node tests/importar-articulos.mjs      (XLSX_MODULE si SheetJS está en otra carpeta; por defecto «xlsx») */
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const require = createRequire(process.env.XLSX_MODULE || import.meta.url);
const XLSX = require(process.env.XLSX_MODULE ? process.env.XLSX_MODULE : 'xlsx');
(0, eval)(fs.readFileSync('public/importar-articulos.js', 'utf8'));
const I = globalThis.NuvoorImporta;
const DIR = 'tests/importar-articulos/ejemplos';
let ok = 0; const t = (n, f) => { f(); ok++; console.log('OK   ', n); };

const lee = (f) => { const wb = XLSX.read(fs.readFileSync(path.join(DIR, f)), { type: 'buffer', cellDates: true, raw: /\.csv$/.test(f) }); return I.hojasDeLibro(wb, XLSX); };
const corre = (f, catalogo = [], cambia = {}) => {
  const hojas = lee(f), an = I.analiza(hojas), mapa = {};
  an.columnas.forEach((c) => { mapa[c.i] = c.campo; });
  Object.assign(mapa, cambia);
  const campo = {}; an.columnas.forEach((c) => { campo[c.titulo || c.letra] = mapa[c.i]; });
  return { an, campo, r: I.construye(hojas[an.indice], an, mapa, catalogo, {}) };
};
const CAT = [{ id: 'a1', nombre: 'Taza blanca 11 oz para sublimar', cat: 'Tazas', costo: 20, precio: 70, existencia: 5, minimo_inv: 3, sku: '' },
  { id: 'a2', nombre: 'Gorra trucker malla', cat: 'Gorras', costo: 39, precio: 95, sku: 'GR-TK', existencia: 200 }];

t('números como los escribe la gente', () => {
  assert.equal(I.numero('$1,234.50'), 1234.5); assert.equal(I.numero('1.234,50'), 1234.5); assert.equal(I.numero('150,00'), 150);
  assert.equal(I.numero('95,5'), 95.5); assert.equal(I.numero('1,250'), 1250); assert.equal(I.numero(' $ 85 '), 85);
  assert.equal(I.numero('MXN 1,000.00'), 1000); assert.equal(I.numero('12 pzas'), 12); assert.ok(isNaN(I.numero('Consultar')));
  assert.ok(isNaN(I.numero('PL-001'))); assert.equal(I.numero(42), 42);
});
t('sí / no', () => { assert.equal(I.sino('Sí'), true); assert.equal(I.sino('x'), true); assert.equal(I.sino('NO'), false); assert.equal(I.sino('quizá'), null); });
t('encabezados parecidos', () => {
  const k = (h) => (I.campoPorEncabezado(h) || {}).k;
  assert.equal(k('Descripción'), 'nombre'); assert.equal(k('P. Venta'), 'precio'); assert.equal(k('Precio de compra'), 'costo');
  assert.equal(k('Código de barras'), 'barras'); assert.equal(k('Clave SAT'), 'claveSat'); assert.equal(k('Clave'), 'sku');
  assert.equal(k('Stock mínimo'), 'minimo_inv'); assert.equal(k('Existencias'), 'existencia'); assert.equal(k('DEPTO.'), 'cat');
  assert.equal(k('Margen (se calcula solo)'), ''); assert.equal(k('Total'), '');
});
t('plantilla anterior (encabezados en el renglón 1) sigue funcionando', () => {
  const { an, r } = corre('0-plantilla-anterior.xlsx');
  assert.equal(an.filaEnc, 0); assert.equal(r.nuevos.length, 1); assert.equal(r.nuevos[0].precio, 104); assert.equal(r.nuevos[0].tallas, true);
  assert.equal(r.nuevos[0].colores, false); assert.equal(r.nuevos[0].listaColores, '');
});
t('lista de proveedor: logo arriba, secciones como categoría, precios con $, TOTAL fuera', () => {
  const { an, campo, r } = corre('1-proveedor-con-titulos.xlsx', CAT);
  assert.equal(an.filaEnc, 4);
  assert.deepEqual([campo['Clave'], campo['Descripción'], campo['Unidad'], campo['P. Compra'], campo['P. Venta'], campo['Existencias']], ['sku', 'nombre', '', 'costo', 'precio', 'existencia']);
  assert.deepEqual(r.secciones, ['Playeras', 'Tazas', 'Gorras']);
  assert.equal(r.nuevos.length, 6); assert.equal(r.actualiza.length, 1);
  const pl = r.nuevos.find((a) => a.sku === 'PL-001'); assert.equal(pl.cat, 'Playeras'); assert.equal(pl.precio, 104); assert.equal(pl.costo, 58);
  assert.ok(!r.nuevos.some((a) => /total/i.test(a.nombre)));
  const bb = r.nuevos.find((a) => a.sku === 'GR-BB'); assert.equal(bb.precio, 0); assert.equal(r.avisos.length, 1);
  /* Al actualizar sólo cambia lo que trae el archivo: la sección no le pisa la categoría a la taza. */
  assert.deepEqual(r.actualiza.find((x) => x.id === 'a1').cambios, { sku: 'TZ-11', costo: 22.4, precio: 75, existencia: 300 });
  assert.deepEqual(r.iguales, ['Gorra trucker malla']);
});
t('inventario con varias hojas: escoge la buena, códigos de barras y el color se junta al nombre', () => {
  const { an, campo, r } = corre('2-inventario-varias-hojas.xlsx');
  assert.equal(an.hoja, 'Inventario');
  assert.equal(campo['Código de barras'], 'barras'); assert.equal(campo['Nombre del producto'], 'nombre'); assert.equal(campo['Color'], I.AL_NOMBRE);
  assert.equal(campo['Precio menudeo'], 'precio'); assert.equal(campo['Costo unitario'], 'costo'); assert.equal(campo['Stock mínimo'], 'minimo_inv'); assert.equal(campo['Proveedor'], '');
  assert.equal(r.nuevos.length, 7); assert.equal(r.malos.length, 0);
  assert.equal(r.nuevos[0].nombre, 'Termo acero inoxidable 600 ml — Plata'); assert.equal(r.nuevos[0].barras, '7501000000011');
});
t('CSV con punto y coma y decimales con coma', () => {
  const { campo, r } = corre('3-lista-sencilla.csv');
  assert.deepEqual(campo, { Producto: 'nombre', Departamento: 'cat', Precio: 'precio' });
  assert.deepEqual(r.nuevos.map((a) => a.precio), [150, 95.5, 1250, 890, 180]);
});
t('sin encabezados: nombre por el texto, costo y precio por los números', () => {
  const { an, r } = corre('4-sin-encabezados.xlsx');
  assert.equal(an.filaEnc, -1);
  assert.deepEqual(an.columnas.map((c) => c.campo), ['nombre', 'costo', 'precio']);
  assert.ok(an.columnas.every((c) => c.confianza < 60), 'todo se marca «Revisa»');
  assert.equal(r.nuevos.length, 5); assert.equal(r.nuevos[0].precio, 45);
});
t('plantilla nueva llena: todas las columnas, margen fuera', () => {
  const { an, campo, r } = corre('5-plantilla-nuvoor-llena.xlsx');
  assert.equal(an.filaEnc, 5); assert.equal(campo['Margen (se calcula solo)'], '');
  assert.ok(an.columnas.filter((c) => c.campo).every((c) => c.confianza >= 60), 'la plantilla propia se reconoce con seguridad');
  const p = r.nuevos[0];
  assert.deepEqual([p.cat, p.costo, p.precio, p.sku, p.barras, p.claveSat, p.tallas, p.colores, p.listaColores, p.existencia, p.minimo_inv],
    ['Textil', 65, 104, 'PLY-BL-01', '7501234567890', '53103000', true, true, 'Blanco, Negro, Rojo', 48, 12]);
});
t('la plantilla descargable se reconoce sola', () => {
  const wb = XLSX.read(fs.readFileSync('public/descargas/plantilla-articulos-nuvoor.xlsx'), { type: 'buffer' });
  assert.equal(wb.SheetNames[0], 'Artículos');
  const hojas = I.hojasDeLibro(wb, XLSX); assert.deepEqual(hojas.map((h) => h.nombre), ['Artículos']);
});
t('si cambias una columna a «No importar», ese dato no se toca', () => {
  const hojas = lee('1-proveedor-con-titulos.xlsx'), an = I.analiza(hojas), mapa = {};
  an.columnas.forEach((c) => { mapa[c.i] = c.campo === 'existencia' || c.campo === 'costo' ? '' : c.campo; });
  const r = I.construye(hojas[an.indice], an, mapa, CAT, {});
  assert.deepEqual(r.actualiza.find((x) => x.id === 'a1').cambios, { sku: 'TZ-11', precio: 75 });
  assert.equal(r.nuevos[0].existencia, 0); assert.equal(r.nuevos[0].costo, 0);
});
t('repetidos, negativos y códigos de otro artículo se marcan como problema', () => {
  const hojas = [{ nombre: 'H', filas: [['Artículo', 'Precio', 'SKU'], ['Llavero', 10, 'LL-1'], ['llavero', 12, ''], ['Pin', -5, ''], ['Imán', 8, 'GR-TK']] }];
  const an = I.analiza(hojas), mapa = {}; an.columnas.forEach((c) => { mapa[c.i] = c.campo; });
  const r = I.construye(hojas[0], an, mapa, CAT, {});
  assert.equal(r.nuevos.length, 1); assert.equal(r.malos.length, 3);
  assert.match(r.malos.join('|'), /dos veces/); assert.match(r.malos.join('|'), /negativo/); assert.match(r.malos.join('|'), /ya es de «Gorra trucker malla»/);
});
t('sin columna de nombre no se importa nada', () => {
  const hojas = [{ nombre: 'H', filas: [['Precio'], [10], [20]] }];
  const an = I.analiza(hojas); const r = I.construye(hojas[0], an, {}, [], {});
  assert.equal(r.nuevos.length, 0); assert.equal(r.malos.length, 1);
});
console.log('\n' + ok + ' pruebas OK');
