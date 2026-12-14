/* Armador de pliegos · el cajón de Cotizar (rollo), probado en un navegador de verdad sobre una copia sin red.
   Correr:  node tests/pliego-cajon-ui.mjs      (PLAYWRIGHT_MODULE y CHROME_EXE si están en otra carpeta) */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'file:///C:/Users/hp/Claude programas/cotizador heymakers/tmp/categorias/playwright/package/index.mjs');
const dir = path.resolve('tmp/vista-pliego-test'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
for (const f of fs.readdirSync('public')) { const p = path.join('public', f); if (fs.statSync(p).isFile() && !/\.(apk|aab)$/.test(f)) fs.copyFileSync(p, path.join(dir, f)); }
for (const sub of ['personal', 'img', 'fuentes']) if (fs.existsSync('public/' + sub)) fs.cpSync('public/' + sub, path.join(dir, sub), { recursive: true });
let html = fs.readFileSync('public/index.html', 'utf8');
html = html.replace(/<script\b[^>]*src="(?:https?:\/\/|config\.js|cuenta\.js|diagnostico\.js|suspension\.js)[^"]*"[^>]*><\/script>/g, '').replace(/<link\b[^>]*(?:googleapis|gstatic)\.com[^>]*>/g, '');
const at = html.lastIndexOf('</body>');
fs.writeFileSync(path.join(dir, 'vista.html'), html.slice(0, at) + '<script>window.__arranca&&window.__arranca().then(()=>document.body.classList.remove("sin-sesion"));</script>' + html.slice(at));
const MIME = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', png: 'image/png', json: 'application/json', svg: 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const file = path.resolve(dir, '.' + decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!file.startsWith(dir + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (e, b) => { if (e) { res.writeHead(404).end(); return; } res.writeHead(200, { 'Content-Type': MIME[file.split('.').pop()] || 'application/octet-stream' }).end(b); });
});
await new Promise((r) => server.listen(4191, '127.0.0.1', r));
let ok = 0; const t = async (n, f) => { await f(); ok++; console.log('OK   ', n); };
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROME_EXE || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.route('**/*', (r) => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort());
  await ctx.addInitScript(() => localStorage.setItem('cotizador_tour', '1'));
  const page = await ctx.newPage(), errores = []; page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => errores.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errores.push(m.text()); });
  await page.goto('http://127.0.0.1:4191/vista.html'); await page.waitForFunction(() => typeof NuvoorPliego === 'object' && typeof cot === 'object'); await page.addStyleTag({ content: '#arranque,.modal.arranque{display:none!important}' });
  const esc = (prende) => page.evaluate(async (prende) => {
    document.querySelectorAll('.modal').forEach((m) => { m.hidden = true; });
    const arte = (d, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; d(c.getContext('2d'), w, h); return c.toDataURL('image/png'); };
    const A1 = arte((g, w, h) => { g.fillStyle = '#1d2a78'; g.beginPath(); g.moveTo(w / 2, 10); g.lineTo(w - 10, h * .25); g.lineTo(w - 20, h * .7); g.lineTo(w / 2, h - 10); g.lineTo(20, h * .7); g.lineTo(10, h * .25); g.fill(); }, 320, 372);
    const A2 = arte((g, w, h) => { g.fillStyle = '#1d2a78'; g.font = 'bold 200px sans-serif'; g.textAlign = 'center'; g.fillText('10', w / 2, h * .62); g.font = 'bold 56px sans-serif'; g.fillText('GOMEZ', w / 2, h * .9); }, 440, 440);
    const A3 = arte((g, w, h) => { g.fillStyle = '#c0392b'; g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? w * .2 : w * .48, a = i * Math.PI / 5 - Math.PI / 2; g.lineTo(w / 2 + r * Math.cos(a), h / 2 + r * Math.sin(a)); } g.fill(); }, 200, 200);
    const A4 = arte((g, w, h) => { g.fillStyle = '#e6b800'; g.beginPath(); g.moveTo(w * .6, 0); g.lineTo(w * .1, h * .55); g.lineTo(w * .45, h * .55); g.lineTo(w * .3, h); g.lineTo(w * .9, h * .4); g.lineTo(w * .55, h * .4); g.fill(); }, 168, 280);
    const mk = (id, ub, w, h, url) => ({ id, ubic: ub, tecnicaId: 't1', ancho: w, alto: h, tintas: 1, art: { id: 'art_' + id, url, nombre: id + '.png', tipo: 'image/png', kb: 40 } });
    cot.apps = [mk('a1', 'Frente', 16, 18.6, A1), mk('a2', 'Espalda', 22, 22, A2), mk('a3', 'Manga izquierda', 5, 5, A3), mk('a4', 'Manga derecha', 4.2, 7, A4)];
    cot.cantidad = 12; cot.tallas = []; delete cot.armado; P.pliegoSilueta = prende; TEMA.preset = 'papel'; aplicaTema();
    document.querySelector('[data-tab="cot"]').click(); renderCot(); return true;
  }, prende);
  const espera = () => page.waitForFunction(() => { const r = cot.armado && cot.armado[0]; return r && r.pliego && r.pliego.huella; }, null, { timeout: 15000 });
  const estado = () => page.evaluate(() => { const r = cot.armado[0], A = armadoDe(r); return { real: !!A.armadoReal, largo: A.largoPagadoCm, precio: Math.round(A.precio * 100) / 100, pliego: r.pliego || null, cant: piezasDe(r).map((p) => p.cant) }; });

  await t('interruptor APAGADO: el cajón es el de siempre, sin panel, sin tarjeta y sin cálculo', async () => {
    await esc(false); await page.evaluate(() => abreArmado(true)); await page.waitForTimeout(800);
    assert.equal(await page.locator('.pl').count(), 0); assert.equal(await page.locator('#plTarjeta').innerText(), '');
    const e = await estado(); assert.equal(e.real, false); assert.equal(e.pliego, null);
    await page.evaluate(() => abreArmado(false));
  });
  let legacy;
  await t('interruptor PRENDIDO: aparece el panel, se arma en segundo plano y el largo sale del pliego', async () => {
    legacy = (await estado());
    await esc(true); await espera(); await page.evaluate(() => abreArmado(true)); await page.waitForSelector('.pl [data-pl="kpis"] .plKpis');
    const e = await estado(); assert.equal(e.real, true); assert.ok(e.largo < legacy.largo, `pliego ${e.largo} < de siempre ${legacy.largo}`); assert.ok(e.precio < legacy.precio);
    console.log(`      de siempre ${legacy.largo / 100} m $${legacy.precio} → por silueta ${e.largo / 100} m $${e.precio}`);
    assert.match(await page.locator('#plTarjeta').innerText(), /Armado · .* m[\s\S]*Armado real \(pliego\)[\s\S]*Pre-Press[\s\S]*Ajustar aquí[\s\S]*Abrir en Pre-Press/);
    assert.equal(await page.locator('.pl [data-plmodo="sil"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('.pl canvas[data-pl="plano"]').evaluate((c) => c.width > 100 && c.height > 100), true);
  });
  await t('«Listo» cierra el cajón y «Ajustar aquí» lo vuelve a abrir', async () => {
    await page.click('.pl [data-cerrarArmado]'); assert.equal(await page.evaluate(() => armadoAbierto()), false);
    await page.evaluate(() => { document.body.classList.remove('cotGuiado'); document.querySelectorAll('[data-paso]').forEach((c) => c.classList.remove('guiaFuturo')); });
    await page.click('#plTarjeta [data-plabre]'); assert.equal(await page.evaluate(() => armadoAbierto()), true);
  });
  await t('«Rectángulos» regresa EXACTAMENTE al cálculo de siempre y «Por silueta» lo vuelve a aplicar', async () => {
    await page.click('.pl [data-plmodo="rect"]'); await page.waitForFunction(() => cot.armado[0].pliego.modo === 'rect');
    let e = await estado(); assert.equal(e.real, false); assert.equal(e.largo, legacy.largo); assert.equal(e.precio, legacy.precio);
    await page.click('.pl [data-plmodo="sil"]'); await page.waitForFunction(() => cot.armado[0].pliego.modo === 'sil' && cot.armado[0].pliego.usadoCm > 0);
    e = await estado(); assert.equal(e.real, true);
  });
  await t('cambiar la cantidad invalida el pliego al instante (cobra de siempre) y luego se rearma solo', async () => {
    const r = await page.evaluate(async () => {
      cot.cantidad = 380; renderCot();                                   // ← justo después de cambiar: el pliego de 12 NO debe aplicar
      const A = armadoDe(cot.armado[0]); const justo = { real: !!A.armadoReal, compradas: A.compradas, cant: piezasDe(cot.armado[0]).map((p) => p.cant) };
      return justo;
    });
    assert.equal(r.real, false); assert.deepEqual(r.cant, [380, 380, 380, 380]);
    await page.waitForFunction(() => { const x = armadoDe(cot.armado[0]); return x.armadoReal; }, null, { timeout: 15000 });
    const e = await estado(); console.log(`      380 piezas: ${e.largo / 100} m $${e.precio}`); assert.ok(e.pliego.usadoCm > 0);
  });
  await t('un diseño más ancho que el rollo avisa y NO se usa para cobrar', async () => {
    await page.evaluate(() => { cot.cantidad = 12; cot.apps[0].ancho = 90; cot.apps[0].alto = 70; renderCot(); abreArmado(true); });
    await page.waitForFunction(() => { const a = document.querySelector('.pl [data-pl="aviso"]'); return a && /más ancho|no cabe/i.test(a.textContent); }, null, { timeout: 15000 });
    assert.equal((await estado()).real, false);
    assert.equal(await page.locator('.pl [data-pl="meds"] .plChip.mal').count() >= 1, true);
  });
  await t('quitar el diseño de una ubicación la deja como rectángulo y ofrece «Subir diseño»', async () => {
    await page.evaluate(() => { cot.apps[0].ancho = 16; cot.apps[0].alto = 18.6; renderCot(); abreArmado(true); });
    await page.waitForSelector('.pl [data-plquita]'); await page.locator('.pl [data-plquita]').first().click();
    await page.waitForFunction(() => cot.apps[0].art === null);
    await page.waitForFunction(() => /Subir diseño/.test(document.querySelector('.pl [data-pl="meds"]')?.textContent || ''), null, { timeout: 15000 });
  });
  await t('«Cobrar el espacio desperdiciado» apagado: se cobra sólo lo usado', async () => {
    await page.evaluate(() => { cot.apps[0].art = null; renderCot(); abreArmado(true); });
    await page.waitForSelector('.pl [data-plmerma]'); await page.waitForTimeout(1500);
    const antes = await estado(); await page.uncheck('.pl [data-plmerma]'); await page.waitForTimeout(300);
    const A = await page.evaluate(() => { const a = armadoDe(cot.armado[0]); return { merma: a.cobraMerma, unidades: a.unidades, compradas: a.compradas, usadas: a.usadas }; });
    assert.equal(A.merma, false); assert.ok(A.unidades <= A.compradas + 1e-9); assert.equal(A.unidades, A.usadas); void antes;
    await page.check('.pl [data-plmerma]');
  });
  await t('390 px y modo oscuro: nada se sale de la pantalla y no hay errores de consola', async () => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.evaluate(() => { TEMA.preset = 'tecno'; aplicaTema(); abreArmado(true); });
    await page.waitForTimeout(1500);
    const d = await page.evaluate(() => { const c = document.querySelector('.cajonCuerpo'), p = document.querySelector('.pl'); return { cuerpo: c.scrollWidth - c.clientWidth, pl: p.scrollWidth - p.clientWidth, doc: document.documentElement.scrollWidth - innerWidth }; });
    assert.ok(d.cuerpo <= 1 && d.pl <= 1 && d.doc <= 1, JSON.stringify(d));
    await page.evaluate(() => abreArmado(false)); await page.waitForTimeout(200);
    assert.deepEqual(errores, []);
  });
} finally { if (browser) await browser.close(); server.close(); }
console.log(`\n${ok} pruebas OK`);
