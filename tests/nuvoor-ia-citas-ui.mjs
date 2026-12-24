/* Nuvoor IA (SQL 88) · nombre del asistente, «Como tú», catálogo desde CSV, citas y calendario, con jsdom y sin red.
   Correr:  JSDOM_MODULE=/ruta/a/jsdom node tests/nuvoor-ia-citas-ui.mjs
   Datos de ejemplo inventados. */
import fs from 'node:fs'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const require = createRequire(import.meta.url);
const { JSDOM } = require(process.env.JSDOM_MODULE || 'jsdom');
let ok = 0; const t = async (n, f) => { await f(); ok++; console.log('OK   ', n); };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
async function hasta(fn, ms = 3000) { const t0 = Date.now(); for (;;) { const v = fn(); if (v) return v; if (Date.now() - t0 > ms) throw Error('No llegó: ' + fn); await espera(15); } }

function monta(query = '?demo=1', antes) {
  const dom = new JSDOM('<!doctype html><body><div id="nexus"></div></body>', { runScripts: 'outside-only', url: 'https://qa.invalid/ia/' + query, pretendToBeVisual: true });
  const w = dom.window;
  if (antes) antes(w);
  w.eval(fs.readFileSync('public/importar-articulos.js', 'utf8'));
  for (const f of ['ajustes.js', 'respuestas.js', 'catalogo.js', 'nexus.js']) w.eval(fs.readFileSync('public/ia/' + f, 'utf8'));
  const $ = (s) => w.document.querySelector(s), $$ = (s) => [...w.document.querySelectorAll(s)];
  const clic = (s) => { const el = typeof s === 'string' ? $(s) : s; assert.ok(el, 'falta ' + s); el.dispatchEvent(new w.MouseEvent('click', { bubbles: true })); };
  const escribe = (s, v) => { const el = $(s); el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); };
  const envia = (s) => $(s).dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  return { w, $, $$, clic, escribe, envia, texto: () => w.document.body.textContent, cierra: () => w.close() };
}


await t('Personalidad: nombre del asistente, «Como tú» toma tus mensajes y la regla honesta no se apaga', async () => {
  const m = monta(); await hasta(() => m.$('button[data-v="ajustes"]')); m.clic('button[data-v="ajustes"]');
  await hasta(() => m.$('button[data-aj="personalidad"]')); m.clic('button[data-aj="personalidad"]');
  await hasta(() => m.$('[data-k="pz-nombre"]'));
  m.escribe('[data-k="pz-nombre"]', 'Sofi');
  assert.match(m.$('[data-vista-tono]').textContent, /Soy Sofi, el asistente automático de Expos Lumen/);
  assert.match(m.texto(), /Siempre dice que es un asistente automático/); assert.match(m.texto(), /Nunca dice que es humano/);
  m.clic('button[data-estilo="propio"]'); await hasta(() => m.$('button[data-a="mis-mensajes"]'));
  assert.match(m.texto(), /Cómo copia tu forma de escribir/); assert.match(m.texto(), /No copia datos/);
  m.clic('button[data-a="mis-mensajes"]'); await hasta(() => /Holaaa, claro que sí/.test(m.$('textarea[name="ejemplos"]').value));
  m.envia('form[data-f="personalidad"]'); await hasta(() => /Desde el próximo mensaje Sofi habla así/.test(m.texto()));
  m.cierra();
});

await t('Mi negocio: el catálogo se carga desde un CSV y los costos no se suben', async () => {
  const m = monta(); await hasta(() => m.$('button[data-v="negocio"]')); m.clic('button[data-v="negocio"]');
  await hasta(() => m.$('button[data-a="cat-abre"]')); m.clic('button[data-a="cat-abre"]');
  await hasta(() => m.$('[data-k="cat-archivo"]'));
  assert.match(m.texto(), /Costos, compras, márgenes, existencias y claves fiscales se quedan en tu computadora/);
  assert.ok(m.$('a[href$="plantilla-articulos-nuvoor.xlsx"]'));
  const csv = 'Producto,Categoría,Costo,Precio venta,Medidas\nLona front,Gran formato,40,150,1 x 1 m\nTarjetas 1000,Impresos,120,450,9 x 5 cm\nStand 3x3,Stands,9000,18500,3 x 3 m\n';
  const inp = m.$('[data-k="cat-archivo"]');
  Object.defineProperty(inp, 'files', { value: [new m.w.File([csv], 'precios.csv', { type: 'text/csv' })] });
  inp.dispatchEvent(new m.w.Event('change', { bubbles: true }));
  await hasta(() => m.$('button[data-a="cat-sube"]'));
  assert.match(m.$('.cat-cuentas').textContent, /3\s*artículos\s*2\s*nuevos\s*1\s*se actualizan/);
  const costo = m.$$('.cat-cols tr').find((r) => /Costo/.test(r.textContent));
  assert.ok(costo.classList.contains('privada')); assert.ok(costo.querySelector('select').disabled); assert.ok(!/9000/.test(costo.textContent));
  assert.match(m.$('.cat-prev').textContent, /Medidas: 1 x 1 m/);
  m.clic('button[data-a="cat-sube"]'); await hasta(() => /Subí 2 artículos nuevos y actualicé 1/.test(m.texto()));
  assert.ok(!/9000|9,000/.test(m.$('.rejilla').textContent)); assert.match(m.$('.rejilla').textContent, /Lona front/); assert.ok(m.$$('.cat-gcab b').some((x) => x.textContent === 'Gran formato'));
  m.cierra();
});

await t('Citas: calendario de semana, día y mes; se agenda sin empalmar y sale en tu calendario con una liga privada', async () => {
  const m = monta(); await hasta(() => m.$('button[data-v="citas"]')); m.clic('button[data-v="citas"]');
  await hasta(() => m.$('.cal-sem.semana') && m.$$('.cal-cita').length >= 3);
  assert.equal(m.$$('.cal-cab button').length, 7, 'la semana tiene 7 días');
  assert.ok(m.$('.cal-libre'), 'se ven las horas libres');
  m.clic('button[data-cita="ct1"]'); await hasta(() => m.$('.cita-ficha'));
  assert.match(m.$('.cita-ficha').textContent, /la agendó Nuvoor IA/);
  m.clic('button[data-a="cita-recuerda"]'); await hasta(() => m.$('[data-k="borrador"]') && /te recuerdo tu cita/.test(m.$('[data-k="borrador"]').value));
  m.clic('button[data-v="citas"]'); await hasta(() => m.$('.cal-libre'));
  const libre = m.$('.cal-libre'); const hora = libre.dataset.hora; m.clic(libre);
  await hasta(() => m.$('form[data-f="cita"]'));
  m.$('form[data-f="cita"] [name="cliente"]').value = 'Mario (ejemplo)';
  const antes = m.$$('.cal-cita').length;
  m.envia('form[data-f="cita"]'); await hasta(() => m.$$('.cal-cita').length === antes + 1);
  m.clic('button[data-a="cita-nueva"]'); await hasta(() => m.$('form[data-f="cita"]'));
  m.$('form[data-f="cita"] [name="libre"]').value = 'otra'; m.$('form[data-f="cita"] [name="otra"]').value = hora;
  m.envia('form[data-f="cita"]'); await hasta(() => /Ya hay una cita a esa hora/.test(m.texto()));
  m.clic('button[data-a="cita-cancela"]');
  m.clic('button[data-calv="mes"]'); await hasta(() => m.$$('.cal-dia').length === 42);
  m.clic(m.$$('.cal-dia').find((d) => d.querySelector('.mini'))); await hasta(() => m.$('.cal-sem.dia'));
  m.clic('button[data-cal="next"]'); await hasta(() => m.$('.cal-sem.dia'));
  m.clic('button[data-v="ajustes"]'); await hasta(() => m.$('button[data-aj="citas"]')); m.clic('button[data-aj="citas"]');
  await hasta(() => m.$('form[data-f="citas"]'));
  assert.ok(!m.$('[data-liga]') && !m.$('form[data-f="calendario"]'), 'ya no hay ligas iCal');
  assert.match(m.texto(), /Google Calendar[\s\S]*Próximamente/);
  m.$('form[data-f="citas"] [name="activo"]').checked = false; m.envia('form[data-f="citas"]');
  await hasta(() => !m.$('button[data-v="citas"]'));
  m.cierra();
  const e = monta('?demo=1&rol=equipo'); await hasta(() => e.$('.pl')); assert.ok(!e.$('button[data-v="ajustes"]')); e.cierra();
});

await t('Mi negocio: agrupado por categoría, con búsqueda y el formulario con categoría', async () => {
  const m = monta(); await hasta(() => m.$('button[data-v="negocio"]')); m.clic('button[data-v="negocio"]');
  await hasta(() => m.$('.cat-gcab'));
  assert.deepEqual(m.$$('.cat-gcab b').map((x) => x.textContent), ['Extras para tu stand', 'Patrocinios', 'Stands']);
  assert.match(m.$('.resumen-base').textContent, /1 sin precio no se cotizan/);
  m.escribe('[data-k="neg-busca"]', 'isla'); await hasta(() => m.$$('.fila-cat').length === 1);
  m.escribe('[data-k="neg-busca"]', '');
  const sel = m.$('select[data-orden]'); sel.value = 'precio-desc'; sel.dispatchEvent(new m.w.Event('change', { bubbles: true }));
  await hasta(() => /Isla/.test(m.$$('.cat-grupo')[2].querySelector('.fila-cat').textContent));
  m.clic('button[data-a="nueva"]'); await hasta(() => m.$('form[data-f="pieza"] [name="categoria"]'));
  const f = m.$('form[data-f="pieza"]'); f.querySelector('[name="titulo"]').value = 'Alfombra extra'; f.querySelector('[name="precio"]').value = '900'; f.querySelector('[name="categoria"]').value = 'Extras para tu stand';
  m.envia('form[data-f="pieza"]'); await hasta(() => /Listo, la guardé/.test(m.texto()));
  m.cierra();
});

await t('el SQL 88 está igual en Lab → Base de datos y con su señal', async () => {
  const lab = fs.readFileSync('public/lab.html', 'utf8');
  const tag = lab.match(/<script data-sql88>window\.__MIGRACIONES\.push\(([\s\S]*?)\);<\/script>/);
  assert.ok(tag, 'falta el SQL 88 en el Lab');
  const mig = JSON.parse(tag[1].replace(/<\\\//g, '</'));
  assert.equal(mig.sql, fs.readFileSync('sql/88-nuvoor-ia-catalogo-citas.sql', 'utf8'));
  assert.match(lab, /"88-nuvoor-ia-catalogo-citas\.sql": "nuvoor_ia_catalogo_citas_disponible"/);
});

await t('Ajustes como pantalla de configuración; primeros pasos pregunta si agendas citas; el equipo de Nuvoor prueba la IA', async () => {
  const m = monta('?demo=1&citas=0'); await hasta(() => m.$('button[data-a="pasos-citas"]'));
  assert.ok(!m.$('button[data-v="citas"]'));
  m.clic('button[data-a="pasos-citas"][data-si="1"]'); await hasta(() => m.$('button[data-v="citas"]'));
  assert.match(m.texto(), /Agregué Citas al menú/);
  m.clic('button[data-v="ajustes"]'); await hasta(() => m.$$('.aj-item').length >= 8);
  assert.deepEqual(m.$$('.aj-item b').map((x) => x.textContent).slice(0, 4), ['Conectar redes sociales', 'Equipo y permisos', 'Horario de atención', 'Citas']);
  assert.match(m.$('.aj-cab').textContent, /Conectar redes sociales/);
  assert.ok(!/Supabase/.test(m.$('.aj-cont').textContent));
  await hasta(() => m.$('button[data-aj="nuvoor"]')); m.clic('button[data-aj="nuvoor"]'); await hasta(() => m.$('button[data-a="prueba-modelo"]'));
  m.clic('button[data-a="prueba-modelo"]'); await hasta(() => /Contesta con/.test(m.texto()));
  m.cierra();
});

console.log(`\n${ok} pruebas OK`);
