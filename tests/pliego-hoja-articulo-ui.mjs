/* Armador de pliegos · el flujo de Artículos personalizados (tab, botón, tarjeta, resumen y Después de confirmar), probado en un navegador de verdad sobre una copia sin red.
   Correr:  node tests/pliego-articulos-flujo-ui.mjs      (PLAYWRIGHT_MODULE y CHROME_EXE si están en otra carpeta) */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'file:///C:/Users/hp/Claude programas/cotizador heymakers/tmp/categorias/playwright/package/index.mjs');
const CAPT = process.env.CAPT_DIR ? path.resolve(process.env.CAPT_DIR) : null; if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
const dir = path.resolve('tmp/vista-pliego-hoja2'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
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
await new Promise((r) => server.listen(4201, '127.0.0.1', r));
let ok = 0; const t = async (n, f) => { await f(); ok++; console.log('OK   ', n); };
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROME_EXE || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.route('**/*', (r) => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort());
  await ctx.addInitScript(() => localStorage.setItem('cotizador_tour', '1'));
  let page = await ctx.newPage(); const errores = []; page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => errores.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errores.push(m.text()); });
  await page.goto('http://127.0.0.1:4201/vista.html'); await page.waitForFunction(() => typeof NuvoorPliego === 'object' && typeof cot === 'object'); await page.addStyleTag({ content: '#arranque,.modal.arranque{display:none!important}' });
  const esc = (prende) => page.evaluate(async (prende) => {
    document.querySelectorAll('.modal').forEach((m) => { m.hidden = true; });
    const arte = (d, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; d(c.getContext('2d'), w, h); return c.toDataURL('image/png'); };
    const A1 = arte((g, w, h) => { g.fillStyle = '#1d2a78'; g.beginPath(); g.moveTo(w / 2, 10); g.lineTo(w - 10, h * .25); g.lineTo(w - 20, h * .7); g.lineTo(w / 2, h - 10); g.lineTo(20, h * .7); g.lineTo(10, h * .25); g.fill(); }, 320, 372);
    const A2 = arte((g, w, h) => { g.fillStyle = '#1d2a78'; g.font = 'bold 200px sans-serif'; g.textAlign = 'center'; g.fillText('10', w / 2, h * .62); g.font = 'bold 56px sans-serif'; g.fillText('GOMEZ', w / 2, h * .9); }, 440, 440);
    const A3 = arte((g, w, h) => { g.fillStyle = '#c0392b'; g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? w * .2 : w * .48, a = i * Math.PI / 5 - Math.PI / 2; g.lineTo(w / 2 + r * Math.cos(a), h / 2 + r * Math.sin(a)); } g.fill(); }, 200, 200);
    const A4 = arte((g, w, h) => { g.fillStyle = '#e6b800'; g.beginPath(); g.moveTo(w * .6, 0); g.lineTo(w * .1, h * .55); g.lineTo(w * .45, h * .55); g.lineTo(w * .3, h); g.lineTo(w * .9, h * .4); g.lineTo(w * .55, h * .4); g.fill(); }, 168, 280);
    const mk = (id, ub, w, h, url) => ({ id, ubic: ub, tecnicaId: 't1', ancho: w, alto: h, tintas: 1, art: { id: 'art_' + id, url, nombre: id + '.png', tipo: 'image/png', kb: 40 } });
    cot.apps = [mk('a1', 'Frente', 16, 18.6, A1), mk('a2', 'Espalda', 22, 22, A2), mk('a3', 'Manga izquierda', 5, 5, A3), mk('a4', 'Manga derecha', 4.2, 7, A4)];
    cot.cantidad = 12; cot.tallas = []; delete cot.armado; TEMA.preset = 'papel'; aplicaTema();
    document.querySelector('[data-tab="cot"]').click(); renderCot(); return true;
  }, prende);
  const espera = () => page.waitForFunction(() => { const r = cot.armado && cot.armado[0]; return r && r.pliego && r.pliego.huella; }, null, { timeout: 15000 });
  const estado = () => page.evaluate(() => { const r = cot.armado[0], A = armadoDe(r); return { real: !!A.armadoReal, largo: A.largoPagadoCm, precio: Math.round(A.precio * 100) / 100, pliego: r.pliego || null, cant: piezasDe(r).map((p) => p.cant) }; });

  const usa = async () => { await page.evaluate(() => { NuvoorVariantes.valida = () => ''; document.querySelector('#svVAgregar').disabled = false; }); await page.click('#svVAgregar'); await page.waitForTimeout(800); };   // el inventario de la prueba no trae tallas: se da por buena la selección
  const foto = async (sel, nombre) => { if (!CAPT) return; await page.evaluate(() => { document.querySelectorAll('body *').forEach((e) => { if (getComputedStyle(e).position === 'fixed' && !e.closest('.cajon, #armadoTab')) { e.dataset.oc = e.style.visibility; e.style.visibility = 'hidden'; } }); });
    await page.locator(sel).first().screenshot({ path: path.join(CAPT, nombre + '.png') }); await page.evaluate(() => document.querySelectorAll('[data-oc]').forEach((e) => { e.style.visibility = e.dataset.oc; delete e.dataset.oc; })); };
  const abierto = () => page.evaluate(() => { renderCot(); document.body.classList.remove('cotGuiado'); document.querySelectorAll('.guiaFuturo').forEach((c) => c.classList.remove('guiaFuturo')); });
  const txt = (sel) => page.evaluate((sel) => { const e = document.querySelector(sel); return e ? e.innerText.replace(/\s+/g, ' ').trim() : null; }, sel);
  const listo = async () => { await esc(undefined); await espera(); await abierto(); await page.waitForTimeout(500); };


  const abre = async (conArte) => {
    await page.evaluate(() => { document.querySelectorAll('.modal').forEach((m) => { m.hidden = true; }); if (window.svCierra) try { svCierra(); } catch (e) {} cot.cantidad = 2; cot.tallas = []; delete cot.armado; cot.apps = []; document.querySelector('[data-tab="cot"]').click(); renderCot(); });
    await page.evaluate(() => { const g = caGrupos().find((x) => x.key === 'playeras'); caAbre(g.key); });
    if (conArte) await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 240; c.height = 200; const g = c.getContext('2d'); g.fillStyle = '#1d2a78'; g.beginPath(); g.moveTo(120, 8); g.lineTo(232, 60); g.lineTo(200, 180); g.lineTo(120, 194); g.lineTo(40, 180); g.lineTo(8, 60); g.closePath(); g.fill(); SVV.app.art = { id: 'art_h', url: c.toDataURL('image/png'), nombre: 'h.png', tipo: 'image/png', kb: 10 }; cv2RefrescaApp(); });
    await page.waitForFunction(() => { const p = document.querySelector('#apPlano'); return p && p.querySelector('.plTarjeta') && !/Calculando/.test(p.innerText); }, null, { timeout: 15000 });
    await page.waitForTimeout(700);
  };
  const fotoHoja = async (nombre) => { if (!CAPT) return; await page.locator('#apPlano').scrollIntoViewIfNeeded(); await page.waitForTimeout(300); await page.screenshot({ path: path.join(CAPT, nombre + '.png') }); };

  await t('Artículos personalizados › Playeras › DTF Textil: la hoja trae el armado por pliegos y ya no dice «merma 67%»', async () => {
    await abre(false);
    const x = await txt('#apPlano'); assert.match(x, /Armado · \d+\.\d\d m/); assert.match(x, /Ajustar aquí/); assert.match(x, /Abrir en Pre-Press/); assert.doesNotMatch(x, /merma \d+%/);
    assert.equal(await page.evaluate(() => SVV.app.ubic + '|' + SVV.app.ancho + 'x' + SVV.app.alto + '|' + qtyPedido()), 'Frente|25x20|2');
    assert.equal(await page.evaluate(() => !!document.querySelector('#apArmado').checked), true);
  });
  await t('con diseño: la miniatura dibuja la silueta (no un rectángulo lleno), con % aprovechado y por silueta', async () => {
    await abre(true);
    const x = await txt('#apPlano'); assert.match(x, /\d+ % aprovechado · por silueta/);
    const r = await page.evaluate(() => { const cv = document.querySelector('#apPlano [data-pltmini]'), d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++; return n; });
    assert.ok(r > 50, 'la miniatura tiene dibujo');
  });
  await t('el precio de la hoja usa el armado real: coincide con el del artículo ya agregado', async () => {
    await abre(true);
    const hoja = await txt('#svVTotal'); await usa();
    const largoHoja = await page.evaluate(() => armadoDe(cot.armado[0]).largoPagadoCm);
    await page.waitForFunction(() => cot.armado && cot.armado[0] && cot.armado[0].pliego && cot.armado[0].pliego.huella, null, { timeout: 15000 });
    assert.ok(largoHoja > 0); await page.waitForTimeout(1500); const final = await page.evaluate(() => mx(calcDe(cot).total)); assert.equal(hoja, final, 'el total de la hoja es el que queda en la cotización');
  });
  await t('«Ajustar aquí» abre el panel; cambiar a Rectángulos se recuerda al repintar y al usar el artículo', async () => {
    await abre(true);
    await page.click('#apPlano [data-plhabre]'); await page.waitForSelector('#apPlano .pl [data-plmodo="rect"]');
    await page.click('#apPlano [data-plmodo="rect"]'); await page.waitForTimeout(1500); await page.waitForSelector('#apPlano .pl [data-plmodo="rect"]');
    assert.equal(await page.getAttribute('#apPlano [data-plmodo="rect"]', 'aria-pressed'), 'true', 'el panel sigue abierto y recuerda');
    assert.match(await txt('#apPlano'), /Acomodo por rectángulos/);
    await usa();
    assert.equal(await page.evaluate(() => cot.armado.find((r) => !r.principal).pliegoModo), 'rect');
  });
  await t('«Abrir en Pre-Press» abre Pre-Press con este armado (sin decir «queda en la orden»)', async () => {
    await abre(true);
    await page.click('#apPlano [data-plhpp]'); await page.waitForSelector('#plPP', { timeout: 8000 });
    const x = await txt('#plPP'); assert.doesNotMatch(x, /queda en la orden/i); assert.match(x, /aprovechado/);
    await page.evaluate(() => NuvoorPliego.cierraPrePress());
  });
  for (const [tema, nombre] of [['papel', 'claro'], ['tecno', 'oscuro']]) {
    await t('celular ' + nombre + ': hoja del artículo con el armado (capturas)', async () => {
      await page.setViewportSize({ width: 390, height: 844 }); await abre(true);
      await page.evaluate((tema) => { TEMA.preset = tema; aplicaTema(); }, tema); await page.waitForTimeout(900);
      assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-theme')), nombre === 'oscuro' ? 'dark' : 'light');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1);
      await fotoHoja('hoja-390-' + nombre);
    });
  }
  assert.deepEqual(errores, []);
} finally { if (browser) await browser.close(); server.close(); }
console.log(`\n${ok} pruebas OK`);
