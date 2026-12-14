/* Armador de pliegos · PRENDIDO POR DEFECTO sin tocar el interruptor, probado en un navegador de verdad sobre una copia sin red.
   Correr:  node tests/pliego-defecto-prendido-ui.mjs      (PLAYWRIGHT_MODULE y CHROME_EXE si están en otra carpeta) */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'file:///C:/Users/hp/Claude programas/cotizador heymakers/tmp/categorias/playwright/package/index.mjs');
const CAPT = process.env.CAPT_DIR ? path.resolve(process.env.CAPT_DIR) : null; if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
const dir = path.resolve('tmp/vista-pliego-defecto'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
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
await new Promise((r) => server.listen(4198, '127.0.0.1', r));
let ok = 0; const t = async (n, f) => { await f(); ok++; console.log('OK   ', n); };
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROME_EXE || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.route('**/*', (r) => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort());
  await ctx.addInitScript(() => localStorage.setItem('cotizador_tour', '1'));
  let page = await ctx.newPage(); const errores = []; page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => errores.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errores.push(m.text()); });
  await page.goto('http://127.0.0.1:4198/vista.html'); await page.waitForFunction(() => typeof NuvoorPliego === 'object' && typeof cot === 'object'); await page.addStyleTag({ content: '#arranque,.modal.arranque{display:none!important}' });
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

  const foto = async (nombre) => { if (!CAPT) return; await page.evaluate(() => { document.querySelectorAll('body *').forEach((e) => { if (getComputedStyle(e).position === 'fixed' && !e.closest('.cajon, .cajonCuerpo, #cajonArmado, .pl')) e.dataset.oc = e.style.visibility, e.style.visibility = 'hidden'; }); }); await page.screenshot({ path: path.join(CAPT, nombre + '.png') }); await page.evaluate(() => document.querySelectorAll('[data-oc]').forEach((e) => { e.style.visibility = e.dataset.oc; delete e.dataset.oc; })); };
  await t('el armado por pliegos viene SIEMPRE prendido y Cotizar lo usa', async () => {
    assert.equal(await page.evaluate(() => defaultParams().pliegoSilueta), true);     await esc(undefined); assert.equal(await page.evaluate(() => P.pliegoSilueta), true); await espera();
    const e = await estado(); assert.equal(e.real, true, 'el largo sale del pliego'); assert.ok(e.pliego && e.pliego.huella);
    assert.equal(await page.evaluate(() => NuvoorPliego.activo()), true);
  });
  await t('para todos: cuentas existentes, apagadas a mano antes o nuevas, el armado se lee prendido (de punta a punta, un aparato por caso)', async () => {
    const LSK = await page.evaluate(() => LS + '_P');
    const lee = async (obj) => {
      const c2 = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      await c2.route('**/*', (r) => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort());
      await c2.addInitScript(([k, v]) => { localStorage.setItem('cotizador_tour', '1'); if (v) localStorage.setItem(k, v); }, [LSK, obj ? JSON.stringify(obj) : '']);
      const p2 = await c2.newPage(); await p2.goto('http://127.0.0.1:4198/vista.html'); await p2.waitForFunction(() => typeof P === 'object' && typeof NuvoorPliego === 'object');
      const v = await p2.evaluate(() => [P.pliegoSilueta, NuvoorPliego.activo()]); await c2.close(); return v;
    };
    assert.deepEqual(await lee({ margen: 50 }), [true, true], 'cuenta existente sin la clave');
    assert.deepEqual(await lee({ margen: 50, pliegoSilueta: false }), [true, true], 'guardado en false');
    assert.deepEqual(await lee({ margen: 50, pliegoSilueta: false, pliegoElegido: true }), [true, true], 'alguien lo había apagado');
    assert.deepEqual(await lee(null), [true, true], 'cuenta nueva');
  });
  await t('no queda ningún interruptor: ni función, ni azulejo, ni tarjeta en Ajustes', async () => {
    assert.equal(await page.evaluate(() => typeof pliegosCambia), 'undefined');
    await page.evaluate(() => { document.querySelectorAll('.modal').forEach((m) => { m.hidden = true; }); document.querySelector('[data-tab="set"]').click(); });
    assert.equal(await page.locator('[data-pli-sw], [data-set="pliegos"], [data-seclz="set|pliegos"]').count(), 0);
  });
  for (const [tema, nombre] of [['papel', 'claro'], ['tecno', 'oscuro']]) {
    await t('celular ' + nombre + ': Cotizar con el armado prendido por defecto (armado siempre prendido)', async () => {
      await page.context().close();   // aparato nuevo: nadie ha tocado el interruptor
      const c3 = await browser.newContext({ viewport: { width: 390, height: 844 } });
      await c3.route('**/*', (r) => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()); await c3.addInitScript(() => localStorage.setItem('cotizador_tour', '1'));
      page = await c3.newPage(); page.setDefaultTimeout(15000); page.on('pageerror', (e) => errores.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errores.push(m.text()); });
      await page.goto('http://127.0.0.1:4198/vista.html'); await page.waitForFunction(() => typeof P === 'object' && typeof NuvoorPliego === 'object' && typeof cot === 'object');
      await page.addStyleTag({ content: '#arranque{display:none!important}' });
      await page.setViewportSize({ width: 390, height: 844 });
      await esc(undefined); await page.evaluate((tema) => { TEMA.preset = tema; aplicaTema(); }, tema); await espera();
      await page.evaluate(() => { renderCot(); document.body.classList.remove('cotGuiado'); document.querySelectorAll('.guiaFuturo').forEach((c) => c.classList.remove('guiaFuturo')); }); await page.waitForTimeout(600);
      assert.equal(await page.evaluate(() => P.pliegoSilueta), true); 
      assert.match(await page.locator('#plTarjeta').innerText(), /Armado real \(pliego\)/);
      await page.locator('#plTarjeta').scrollIntoViewIfNeeded(); await page.waitForTimeout(200); await foto('real-12-cotizar-390-' + nombre + '-tarjeta');
      await page.evaluate(() => abreArmado(true)); await page.waitForSelector('.pl [data-pl="kpis"] .plKpis'); await page.waitForTimeout(1200);
      const d = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(d <= 1, 'desborda ' + d);
      await foto('real-12-cotizar-390-' + nombre + '-cajon'); await page.evaluate(() => abreArmado(false));
    });
  }
  assert.deepEqual(errores, []);
} finally { if (browser) await browser.close(); server.close(); }
console.log(`\n${ok} pruebas OK`);
