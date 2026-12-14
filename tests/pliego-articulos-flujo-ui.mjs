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
const dir = path.resolve('tmp/vista-pliego-flujo'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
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
await new Promise((r) => server.listen(4200, '127.0.0.1', r));
let ok = 0; const t = async (n, f) => { await f(); ok++; console.log('OK   ', n); };
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROME_EXE || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.route('**/*', (r) => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort());
  await ctx.addInitScript(() => localStorage.setItem('cotizador_tour', '1'));
  let page = await ctx.newPage(); const errores = []; page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => errores.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errores.push(m.text()); });
  await page.goto('http://127.0.0.1:4200/vista.html'); await page.waitForFunction(() => typeof NuvoorPliego === 'object' && typeof cot === 'object'); await page.addStyleTag({ content: '#arranque,.modal.arranque{display:none!important}' });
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

  const foto = async (sel, nombre) => { if (!CAPT) return; await page.evaluate(() => { document.querySelectorAll('body *').forEach((e) => { if (getComputedStyle(e).position === 'fixed' && !e.closest('.cajon, #armadoTab')) { e.dataset.oc = e.style.visibility; e.style.visibility = 'hidden'; } }); });
    await page.locator(sel).first().screenshot({ path: path.join(CAPT, nombre + '.png') }); await page.evaluate(() => document.querySelectorAll('[data-oc]').forEach((e) => { e.style.visibility = e.dataset.oc; delete e.dataset.oc; })); };
  const abierto = () => page.evaluate(() => { renderCot(); document.body.classList.remove('cotGuiado'); document.querySelectorAll('.guiaFuturo').forEach((c) => c.classList.remove('guiaFuturo')); });
  const txt = (sel) => page.evaluate((sel) => { const e = document.querySelector(sel); return e ? e.innerText.replace(/\s+/g, ' ').trim() : null; }, sel);
  const listo = async () => { await esc(undefined); await espera(); await abierto(); await page.waitForTimeout(500); };

  await t('Artículos personalizados: la tarjeta dice cuánto se aprovecha, cómo se armó y cuánto ahorra', async () => {
    await listo();
    const tj = await txt('#plTarjeta'); assert.match(tj, /Armado · \d+\.\d\d m/); assert.match(tj, /\d+ % aprovechado · por silueta/); assert.match(tj, /ahorra \d+\.\d\d m/); assert.match(tj, /Ajustar aquí/); assert.match(tj, /Abrir en Pre-Press/);
  });
  await t('la miniatura de la tarjeta dibuja siluetas reales (no cuadros encimados) y el flotante se aparta de «Ajustar aquí»', async () => {
    await page.locator('#plTarjeta').scrollIntoViewIfNeeded(); await page.waitForTimeout(500);
    const r = await page.evaluate(() => { const cv = document.querySelector('[data-pltmini]'), g = cv.getContext('2d'), d = g.getImageData(0, 0, cv.width, cv.height).data; let rel = 0, tot = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) { tot++; if (d[i] < 255) rel++; }
      const h = NuvoorPliego._hechos.get(cot.armado[0].id), cajas = (h.Lv.placed || []).length; return { tot, rel, cajas, tab: getComputedStyle(document.getElementById('armadoTab')).opacity }; });
    assert.ok(r.tot > 0 && r.cajas > 1); assert.equal(r.tab, '0', 'el flotante no tapa la tarjeta');
    const fuente = await page.evaluate(() => NuvoorPliego._int.hechos.get(cot.armado[0].id).info); assert.ok(Object.values(fuente).some((i) => i && i.canvas), 'hay siluetas reales con las que dibujar');
    await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(500);
  });
  await t('el botón flotante «Armado · X m» siempre visible y el botón de Aplicaciones dicen los metros reales, no la merma vieja', async () => {
    const largo = await page.evaluate(() => armadoDe(cot.armado[0]).largoPagadoCm / 100);
    const tab = await txt('#armadoTab'); assert.equal(tab, 'Armado · ' + largo.toFixed(2) + ' m'); assert.equal(await page.locator('#armadoTab').isVisible(), true);
    const bt = await txt('[data-paso="apps"] [data-abrearmado="1"]'); assert.match(bt, new RegExp('Armado del material ' + largo.toFixed(2).replace('.', '\\.') + ' m')); assert.doesNotMatch(bt + tab, /merma/);
    await page.click('#armadoTab'); assert.equal(await page.evaluate(() => armadoAbierto()), true, 'el flotante abre el armado'); await page.evaluate(() => abreArmado(false));
    await page.click('[data-paso="apps"] [data-abrearmado="1"]'); assert.equal(await page.evaluate(() => armadoAbierto()), true, 'el botón abre el armado'); await page.evaluate(() => abreArmado(false));
  });
  await t('el resumen cobra «Película que se cobra X m (lo que compras)», muestra lo que ahorra la silueta y el material a comprar dice «Armado por silueta»', async () => {
    const r = await txt('#resumen, .resumenCard, #tab-cot .sumCard') ; const todo = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
    assert.match(todo, /Película que se cobra \d+\.\d\d m \(lo que compras\)/); assert.match(todo, /Por silueta −\d+\.\d\d m vs el armado de siempre/);
    assert.match(await txt('#rPedido'), /Armado por silueta\. Lo que hay que comprar/);
  });
  await t('«Después de confirmar» (Cotizar › Diseño › Pre-Press › Producción) con «Ver este armado en Pre-Press», y Confirmar pedido dice que pasa a Diseño con este armado', async () => {
    const s = await txt('#plSigue'); assert.match(s, /Después de confirmar\s*Cotizar\s*›\s*Diseño\s*›\s*Pre-Press\s*›\s*Producción/i); assert.match(s, /Ver este armado en Pre-Press/);
    const e = await page.evaluate(() => { guardadas.push(JSON.parse(JSON.stringify(cot))); sbBase(); const r = sbEstado(); return r.a; });
    assert.equal(e.t, 'Confirmar pedido'); assert.equal(e.s, 'Pasa a Diseño con este armado de referencia');
    await page.click('#plSigue [data-plver]'); await page.waitForSelector('.pp2, #ppFondo, [data-ppcierra], .ppFondo, .pp2Fondo', { timeout: 8000 }).catch(() => {});
    assert.equal(await page.evaluate(() => !!document.querySelector('[class*="pp2"]')), true, 'abre Pre-Press');
    await page.evaluate(() => { const x = document.querySelector('[data-ppcierra], .pp2 [data-cerrar]'); if (x) x.click(); });
  });
  await t('en «Rectángulos» el armado sigue conectado (metros en el flotante) pero sin «por silueta» ni ahorro', async () => {
    await page.evaluate(() => { document.querySelectorAll('[class*="pp2"]').forEach((e) => e.remove()); document.body.style.overflow = ''; cot.armado[0].pliegoModo = 'rect'; cot.armado[0].pliego = null; renderCot(); });
    await page.waitForTimeout(1200); await abierto(); await page.waitForTimeout(500);
    const tj = await txt('#plTarjeta'); assert.doesNotMatch(tj || '', /por silueta/); assert.match(await txt('#armadoTab'), /^Armado · \d+\.\d\d m$/);
  });
  await t('Servicio de impresión no lleva «Después de confirmar» de artículos; y con el armado forzado a apagado todo es como antes (merma)', async () => {
    await page.evaluate(() => { cot.armado[0].pliegoModo = 'sil'; P.pliegoSilueta = false; renderCot(); pintaTabArmado(); });
    assert.match(await txt('#armadoTab'), /merma/); assert.equal(await page.locator('#plSigue:not([hidden])').count(), 0);
    const todo = await page.evaluate(() => document.body.innerText); assert.doesNotMatch(todo, /Película que se cobra/);
    await page.evaluate(() => { P.pliegoSilueta = true; renderCot(); });
  });
  for (const [tema, nombre, w, h] of [['papel', 'claro', 390, 844], ['tecno', 'oscuro', 390, 844]]) {
    await t('celular ' + nombre + ': Artículos personalizados con el armado conectado (capturas)', async () => {
      await page.setViewportSize({ width: w, height: h }); await listo();
      await page.evaluate((tema) => { TEMA.preset = tema; aplicaTema(); }, tema); await page.waitForTimeout(1200);
      assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-theme')), nombre === 'oscuro' ? 'dark' : 'light');
      const d = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(d <= 1, 'desborda ' + d);
      await page.locator('[data-paso="apps"]').scrollIntoViewIfNeeded(); await foto('[data-paso="apps"]', 'real-13-articulos-390-' + nombre + '-apps');
      await page.locator('#plSigue').scrollIntoViewIfNeeded(); await foto('.sumCard, #tab-cot .cols > div:last-child', 'real-13-articulos-390-' + nombre + '-resumen');
      await page.evaluate(() => scrollTo(0, 0)); await page.screenshot({ path: path.join(CAPT || '.', 'real-13-articulos-390-' + nombre + '-pantalla.png') });
    });
  }
  assert.deepEqual(errores, []);
} finally { if (browser) await browser.close(); server.close(); }
console.log(`\n${ok} pruebas OK`);
