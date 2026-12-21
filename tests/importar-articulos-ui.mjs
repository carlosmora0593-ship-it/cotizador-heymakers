/* Importar artículos · la pantalla «Así entendí tu archivo» (jsdom, sin navegador).
   Correr:  node tests/importar-articulos-ui.mjs     (JSDOM_MODULE y XLSX_MODULE si están en otra carpeta) */
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const require = createRequire(import.meta.url);
const { JSDOM } = require(process.env.JSDOM_MODULE || 'jsdom');
const XLSX = require(process.env.XLSX_MODULE || 'xlsx');
const dom = new JSDOM('<!doctype html><div class="modal" id="modalImp"><div class="card"><div class="body"><div class="impInicio"></div><input type="file" id="impFile"><div id="impPrevia"></div></div></div></div>', { runScripts: 'outside-only', url: 'http://localhost/' });
const w = dom.window;
w.eval(fs.readFileSync('public/importar-articulos.js', 'utf8'));
const I = w.NuvoorImporta, $ = (s) => w.document.querySelector(s);
let ok = 0; const t = async (n, f) => { await f(); ok++; console.log('OK   ', n); };
const cat = [{ id: 'a1', nombre: 'Taza blanca 11 oz para sublimar', cat: 'Tazas', costo: 20, precio: 70 }];
let aplicado = null;
const cfg = { XLSX, catalogo: () => cat, cont: $('#impPrevia'), modal: $('#modalImp'), toast: () => {}, alAplicar: (r) => { aplicado = r; } };
const hojasDe = (f) => I.hojasDeLibro(XLSX.read(fs.readFileSync('tests/importar-articulos/ejemplos/' + f), { type: 'buffer' }), XLSX);
const cambia = (el, v) => { el.value = v; el.dispatchEvent(new w.Event('change', { bubbles: true })); };

await t('pinta columnas, resumen, vista previa y botón', () => {
  I.abreHojas(hojasDe('1-proveedor-con-titulos.xlsx'), 'lista-proveedor.xlsx', cfg);
  assert.ok($('#modalImp').classList.contains('impPaso2'));
  assert.equal(w.document.querySelectorAll('.impCol').length, 6);
  assert.match($('#impPrevia').textContent, /Así entendí tu archivo/);
  assert.match($('#impAplica').textContent, /Importar 8 artículos/);
  assert.ok($('#impSecciones').checked);
  assert.equal(w.document.querySelectorAll('.impFila').length, 5);
});
await t('cambiar una columna a «No importar» recalcula', () => {
  const sel = [...w.document.querySelectorAll('[data-impcol]')].find((s) => s.value === 'existencia');
  cambia(sel, '');
  const sel2 = [...w.document.querySelectorAll('[data-impcol]')].find((s) => s.closest('.impCol').textContent.includes('Existencias'));
  assert.equal(sel2.value, ''); assert.ok(sel2.closest('.impCol').classList.contains('apagada'));
});
await t('un campo sólo viene de una columna', () => {
  const sels = [...w.document.querySelectorAll('[data-impcol]')];
  const unidad = sels.find((s) => s.closest('.impCol').textContent.includes('Unidad'));
  cambia(unidad, 'precio');
  const precios = [...w.document.querySelectorAll('[data-impcol]')].filter((s) => s.value === 'precio');
  assert.equal(precios.length, 1);
});
await t('quitar el nombre avisa y no deja importar', () => {
  const nom = [...w.document.querySelectorAll('[data-impcol]')].find((s) => s.value === 'nombre');
  cambia(nom, '');
  assert.match($('#impPrevia').textContent, /Falta escoger la columna con el nombre/);
  assert.equal($('#impAplica'), null);
});
await t('escoger otra hoja y renglón de encabezados', () => {
  I.abreHojas(hojasDe('2-inventario-varias-hojas.xlsx'), 'inventario.xlsx', cfg);
  assert.equal($('#impHoja').value, '1');
  cambia($('#impHoja'), '0');
  assert.equal(I.estado().an.hoja, 'Resumen');
  cambia($('#impHoja'), '1');
  cambia($('#impFila'), '0');
  assert.equal(I.estado().an.filaEnc, 0);
});
await t('importar entrega el resultado y recuerda el acomodo', () => {
  I.aplica();
  assert.equal(aplicado.nuevos.length, 7);
  assert.equal($('#impPrevia').innerHTML, '');
  assert.ok(!$('#modalImp').classList.contains('impPaso2'));
  I.abreHojas(hojasDe('2-inventario-varias-hojas.xlsx'), 'inventario.xlsx', cfg);
  assert.ok(I.estado().recordado);
  assert.match($('#impPrevia').textContent, /acomodo que usaste la vez pasada/);
  I.cierra();
});
console.log('\n' + ok + ' pruebas OK');
