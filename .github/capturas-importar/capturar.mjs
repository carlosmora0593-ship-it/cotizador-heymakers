// Capturas de Importar artículos con Excel de ejemplo (datos inventados). Uso: node capturar.mjs <salida>
// Usa una copia de public/index.html sin red (sin config.js, cuenta.js ni CDN), con SheetJS local.
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE);
const SALIDA = path.resolve(process.argv[2] || 'capturas-importar'); fs.mkdirSync(SALIDA, { recursive: true });
const BASE = process.env.BASE || 'public';
const EJ = path.resolve('tests/importar-articulos/ejemplos');
const dir = path.resolve('tmp/vista-importar'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
for (const f of fs.readdirSync(BASE)) { const p = path.join(BASE, f); if (fs.statSync(p).isFile() && !/\.(apk|aab)$/.test(f)) fs.copyFileSync(p, path.join(dir, f)); }
for (const sub of ['personal', 'img', 'fuentes', 'marca', 'descargas', 'vendor']) if (fs.existsSync(BASE + '/' + sub)) fs.cpSync(BASE + '/' + sub, path.join(dir, sub), { recursive: true });
fs.copyFileSync(process.env.XLSX_JS, path.join(dir, 'xlsx.full.min.js'));
let html = fs.readFileSync(BASE + '/index.html', 'utf8');
html = html.replace(/<script\b[^>]*src="(?:https?:\/\/|config\.js|cuenta\.js|diagnostico\.js|suspension\.js)[^"]*"[^>]*><\/script>/g, '').replace(/<link\b[^>]*(?:googleapis|gstatic)\.com[^>]*>/g, '');
html = html.replace('<script src="variantes.js', '<script src="xlsx.full.min.js"></script>\n<script src="variantes.js');
const at = html.lastIndexOf('</body>');
fs.writeFileSync(path.join(dir, 'vista.html'), html.slice(0, at) + '<script>window.__arranca&&window.__arranca().then(()=>{document.body.classList.remove("sin-sesion");window.__listo=1;});</script>' + html.slice(at));
const MIME = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', png: 'image/png', json: 'application/json', svg: 'image/svg+xml', xlsx: 'application/octet-stream' };
const server = http.createServer((req, res) => {
  const file = path.resolve(dir, '.' + decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!file.startsWith(dir + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (e, b) => { if (e) { res.writeHead(404).end(); return; } res.writeHead(200, { 'Content-Type': MIME[file.split('.').pop()] || 'application/octet-stream' }).end(b); });
});
await new Promise((r) => server.listen(4303, '127.0.0.1', r));
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
const errores = [], notas = [];
async function pagina({ w, h, oscuro, claro }) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, locale: 'es-MX', timezoneId: 'America/Mexico_City', colorScheme: oscuro ? 'dark' : 'light', isMobile: w < 600, hasTouch: w < 600 });
  await ctx.route('**/*', (r) => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort());
  await ctx.addInitScript(() => { localStorage.setItem('cotizador_tour', '1'); });
  const page = await ctx.newPage(); page.setDefaultTimeout(20000);
  page.on('pageerror', (e) => errores.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource|ERR_FAILED/.test(m.text())) errores.push(m.text()); });
  await page.goto('http://127.0.0.1:4303/vista.html');
  await page.waitForFunction(() => window.__listo === 1 && typeof cat === 'object' && window.NuvoorImporta);
  await page.addStyleTag({ content: '#arranque,.modal.arranque{display:none!important} .toast{transition:none!important}' });
  await page.evaluate((claro) => {
    document.querySelectorAll('.modal').forEach((m) => { if (m.id !== 'modalImp') m.hidden = true; });
    if (claro) { TEMA.preset = 'papel'; aplicaTema(); }
    /* Catálogo de prueba: dos artículos que también vienen en la lista del proveedor, para ver «Cambia». */
    cat.articulos.push({ id: 'p1', nombre: 'Taza blanca 11 oz para sublimar', cat: 'Tazas', costo: 20, precio: 70, existencia: 12, minimo_inv: 6 },
      { id: 'p2', nombre: 'Gorra trucker malla', cat: 'Gorras', costo: 39, precio: 89, existencia: 40 });
    localStorage.removeItem('nv_imp_mapeos');
    document.querySelector('[data-tab="cat"]').click();
    const t = SEC_LZ.cat.tarjetas.find((x) => /articulos/.test(x.card) && x.id !== 'traer'); abreTarjetaSec('cat', t.id);
  }, !!claro);
  await page.waitForTimeout(500);
  await page.click('#catImportar');
  await page.waitForSelector('#modalImp:not([hidden])');
  await page.waitForTimeout(400);
  return { page, ctx };
}
const foto = (page, n) => page.screenshot({ path: path.join(SALIDA, n + '.png') });
const sube = async (page, f) => { await page.setInputFiles('#impFile', path.join(EJ, f)); await page.waitForSelector('#impPrevia .impCols'); await page.waitForTimeout(500); };
const abajo = (page) => page.evaluate(() => { const c = document.querySelector('#modalImp>.card'); c.scrollTop = c.scrollHeight; });
const mitad = (page, sel) => page.evaluate((sel) => { const c = document.querySelector('#modalImp>.card'), e = document.querySelector(sel); if (e) c.scrollTop = e.offsetTop - 70; }, sel);

const tel = { w: 390, h: 844 }, pc = { w: 1366, h: 900 };
try {
  // Teléfono
  let { page, ctx } = await pagina({ ...tel, claro: true });
  await foto(page, 'telefono-1-subir');
  await sube(page, '1-proveedor-con-titulos.xlsx');
  await foto(page, 'telefono-2-asi-entendi');
  await mitad(page, '.impSecc'); await page.waitForTimeout(300); await foto(page, 'telefono-3-secciones-y-resumen');
  await abajo(page); await page.waitForTimeout(300); await foto(page, 'telefono-4-vista-previa');
  await ctx.close();
  ({ page, ctx } = await pagina({ ...tel, oscuro: true }));
  await sube(page, '2-inventario-varias-hojas.xlsx');
  await foto(page, 'telefono-5-oscuro-inventario');
  await ctx.close();
  // Computadora
  ({ page, ctx } = await pagina({ ...pc, claro: true }));
  await foto(page, 'computadora-1-subir');
  await sube(page, '2-inventario-varias-hojas.xlsx');
  await foto(page, 'computadora-2-inventario');
  await abajo(page); await page.waitForTimeout(300); await foto(page, 'computadora-3-inventario-abajo');
  await page.setInputFiles('#impFile', []);
  await page.click('#impOtro').catch(() => {});
  await page.waitForTimeout(300);
  await sube(page, '4-sin-encabezados.xlsx');
  await foto(page, 'computadora-4-sin-encabezados');
  await page.evaluate(() => NuvoorImporta.cierra());
  await sube(page, '3-lista-sencilla.csv');
  await foto(page, 'computadora-4b-csv');
  await page.evaluate(() => NuvoorImporta.cierra());
  await sube(page, '1-proveedor-con-titulos.xlsx');
  const antes = await page.evaluate(() => cat.articulos.length);
  await page.click('#impAplica');
  await page.waitForTimeout(800);
  const despues = await page.evaluate(() => ({ n: cat.articulos.length, taza: cat.articulos.find((a) => a.id === 'p1'), nueva: cat.articulos.find((a) => a.sku === 'PL-001'), modal: document.querySelector('#modalImp').hidden }));
  notas.push('Antes ' + antes + ' artículos, después ' + despues.n + ' (esperado +6).');
  notas.push('Taza actualizada: ' + JSON.stringify(despues.taza));
  notas.push('Nueva: ' + JSON.stringify(despues.nueva));
  if (despues.n !== antes + 6 || despues.taza.precio !== 75 || despues.taza.cat !== 'Tazas' || despues.taza.minimo_inv !== 6 || despues.nueva.cat !== 'Playeras' || !despues.modal) throw new Error('El resultado de importar no es el esperado: ' + notas.join(' | '));
  await page.evaluate(() => { const b = document.querySelector('[data-cat="articulos"] input[type=search], #catBusca, [data-cat="articulos"] input'); if (b) { b.value = 'playera'; b.dispatchEvent(new Event('input', { bubbles: true })); } });
  await page.waitForTimeout(500);
  await foto(page, 'computadora-5-ya-importado');
  // Plantilla: que el botón la baje
  await page.click('#catImportar'); await page.waitForTimeout(300);
  const [descarga] = await Promise.all([page.waitForEvent('download'), page.click('#impPlantilla')]);
  notas.push('Plantilla descargada: ' + descarga.suggestedFilename());
  await ctx.close();
} catch (e) { notas.push('FALLA: ' + e.message); console.log('FALLA', e); }
fs.writeFileSync(path.join(SALIDA, 'resultado.txt'), notas.join('\n') + '\n\nErrores de la página:\n' + (errores.join('\n') || '(ninguno)') + '\n');
console.log(notas.join('\n')); console.log('errores:', errores);
await browser.close(); server.close();
if (notas.some((n) => n.startsWith('FALLA'))) process.exit(1);
