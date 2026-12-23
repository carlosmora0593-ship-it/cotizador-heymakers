/* Nuvoor IA · catálogo desde Excel (public/ia/catalogo.js) con los ejemplos de «Importar artículos» (datos inventados).
   Correr:  XLSX_MODULE=/ruta/a/xlsx node tests/nuvoor-ia-catalogo.mjs      (por defecto «xlsx») */
import fs from 'node:fs'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const require = createRequire(process.env.XLSX_MODULE || import.meta.url);
const XLSX = require(process.env.XLSX_MODULE ? process.env.XLSX_MODULE : 'xlsx');
(0, eval)(fs.readFileSync('public/importar-articulos.js', 'utf8'));
(0, eval)(fs.readFileSync('public/ia/catalogo.js', 'utf8'));
const C = globalThis.NuvoorIACatalogo, I = globalThis.NuvoorImporta;
let ok = 0; const t = (n, f) => { f(); ok++; console.log('OK   ', n); };
const DIR = 'tests/importar-articulos/ejemplos';
const lee = (f) => { const b = fs.readFileSync(DIR + '/' + f); return /\.csv$/.test(f) ? C.leeCSV(b.toString('utf8')) : I.hojasDeLibro(XLSX.read(b, { type: 'buffer', cellDates: true }), XLSX); };
const corre = (f, base = []) => { const h = lee(f), p = C.plan(h); return { p, r: C.arma(h[p.indice], p, base), d: Object.fromEntries(p.columnas.map((c) => [c.titulo || c.letra, c])) }; };

t('la plantilla de Nuvoor: nombre, categoría, precio y detalles; costo y margen nunca', () => {
  const { r, d } = corre('5-plantilla-nuvoor-llena.xlsx');
  assert.equal(d['Costo de producción'].bloqueada, true); assert.equal(d['Margen (se calcula solo)'].bloqueada, true);
  assert.equal(d['Existencia'].destino, 'no'); assert.equal(d['Clave SAT'].destino, 'no');
  assert.equal(r.piezas.length, 5);
  const p = r.piezas[0];
  assert.deepEqual(Object.keys(p).sort(), ['categoria', 'claves', 'detalle', 'precio', 'tipo', 'titulo']);
  assert.equal(p.precio, 104); assert.equal(p.categoria, 'Textil'); assert.match(p.detalle, /Categoría: Textil\. Se hace en varias tallas\./);
  assert.ok(!JSON.stringify(r.piezas).match(/\b65\b|margen/i));
});

t('la lista de un proveedor: secciones como categoría y «P. Compra» bloqueado', () => {
  const { r, d } = corre('1-proveedor-con-titulos.xlsx');
  assert.equal(d['P. Compra'].bloqueada, true); assert.equal(d['P. Venta'].destino, 'precio'); assert.equal(d['Descripción'].destino, 'nombre');
  assert.match(r.piezas[0].detalle, /^Categoría: Playeras\./); assert.match(r.piezas[0].claves, /PL-001/);
});

t('sin encabezados: la columna menor de dos números se toma como costo y no se sube', () => {
  const { p, r } = corre('4-sin-encabezados.xlsx');
  assert.equal(p.columnas.find((c) => c.letra === 'B').bloqueada, true);
  assert.equal(r.piezas.length, 5); assert.equal(r.piezas[0].precio, 45);
});

t('CSV con punto y coma y comillas; cruza por nombre con la base', () => {
  const h = C.leeCSV('Producto;Precio venta;Costo proveedor\n"Lona, 13 oz";150;40\nGafete;25;8\n');
  const p = C.plan(h), r = C.arma(h[0], p, [{ tipo: 'producto', titulo: 'GAFETE' }]);
  assert.equal(r.piezas[0].titulo, 'Lona, 13 oz'); assert.equal(r.nuevos, 1); assert.equal(r.actualiza, 1);
  assert.ok(p.columnas.find((c) => c.titulo === 'Costo proveedor').bloqueada);
});

console.log(`\n${ok} pruebas OK`);
