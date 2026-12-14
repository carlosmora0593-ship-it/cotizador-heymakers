/* Cotizar › Cliente y pedido compacto en celular, probado en un navegador de verdad sobre una copia sin red.
   Correr:  node tests/pliego-articulos-flujo-ui.mjs      (PLAYWRIGHT_MODULE y CHROME_EXE si están en otra carpeta) */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'file:///C:/Users/hp/Claude programas/cotizador heymakers/tmp/categorias/playwright/package/index.mjs');
const CAPT = process.env.CAPT_DIR ? path.resolve(process.env.CAPT_DIR) : null; if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
const dir = path.resolve('tmp/vista-cli'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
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
await new Promise((r) => server.listen(4205, '127.0.0.1', r));
let ok = 0; const t = async (n, f) => { await f(); ok++; console.log('OK   ', n); };
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROME_EXE || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await ctx.route('**/*', (r) => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort());
  await ctx.addInitScript(() => localStorage.setItem('cotizador_tour', '1'));
  let page = await ctx.newPage(); const errores = []; page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => errores.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errores.push(m.text()); });
  await page.goto('http://127.0.0.1:4205/vista.html'); await page.waitForFunction(() => typeof NuvoorPliego === 'object' && typeof cot === 'object'); await page.addStyleTag({ content: '#arranque,.modal.arranque{display:none!important}' });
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


  const visible = () => page.evaluate(async () => { await new Promise((r) => setTimeout(r, 900)); const ab = document.querySelector('.caAcc.abierto'), r = ab.getBoundingClientRect(), pie = document.querySelector('.svVPie').getBoundingClientRect(), cab = document.querySelector('.svVCab').getBoundingClientRect(); return { top: Math.round(r.top - cab.bottom), cabeza: r.top >= cab.bottom - 2 && r.top < pie.top - 40 }; });
  const alto = (sel) => page.evaluate((sel) => { const e = document.querySelector(sel); return e ? Math.round(e.getBoundingClientRect().height) : -1; }, sel);
  const abre = async () => { await page.evaluate(() => { document.querySelectorAll('.modal').forEach((m) => { m.hidden = true; }); document.querySelector('[data-tab="cot"]').click(); renderCot(); const c = document.querySelector('[data-paso="cliente"]'); if (c) c.classList.remove('cerrado'); }); await page.waitForTimeout(700); };
  const temas = async (nombre) => { if (!CAPT) return; for (const [tema, n] of [['papel', 'claro'], ['tecno', 'oscuro']]) { await page.evaluate((tema) => { TEMA.preset = tema; aplicaTema(); }, tema); await page.waitForTimeout(500); await page.locator('[data-paso="cliente"]').scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(CAPT, nombre + '-' + n + '.png') }); } await page.evaluate(() => { TEMA.preset = 'papel'; aplicaTema(); }); };

  await t('el paso Cliente y pedido ocupa poco: opciones en una fila baja y datos en dos columnas', async () => {
    await abre();
    const r = await page.evaluate(() => { const q = (s) => { const e = document.querySelector(s); return e ? e.getBoundingClientRect() : null; }, op = [...document.querySelectorAll('.nvCliOpcion')].map((e) => Math.round(e.getBoundingClientRect().height)), per = q('#fcl_persona'), tel = q('#fcl_tel');
      return { op, mismaFila: per && tel && Math.abs(per.top - tel.top) < 4 && per.right <= tel.left + 2, tarjeta: Math.round(q('[data-paso="cliente"]').height), desborda: document.documentElement.scrollWidth - innerWidth, inputs: [...document.querySelectorAll('.fclBody .fclBasicos input')].filter((i) => i.offsetParent).map((i) => Math.round(i.getBoundingClientRect().height)) }; });
    console.log('  medidas', JSON.stringify(r));
    assert.ok(r.op.length === 2 && r.op.every((h) => h <= 64), 'opciones bajas: ' + r.op);
    assert.equal(r.mismaFila, true, 'persona y teléfono en la misma fila');
    assert.ok(r.tarjeta <= 720, 'la tarjeta completa mide ' + r.tarjeta);
    assert.ok(r.desborda <= 1); assert.ok(r.inputs.every((h) => h >= 40), 'campos cómodos de tocar: ' + r.inputs);
    await temas('cliente-compacto');
  });
  await t('todo sigue funcionando: «Buscar cliente» abre la búsqueda, se puede escribir y los datos fiscales siguen plegados', async () => {
    await page.fill('#c_cliente', 'Club de prueba'); await page.fill('#fcl_tel', '4431234567'); await page.fill('#fcl_mail', 'a@b.com');
    assert.equal(await page.evaluate(() => cot.cliente), 'Club de prueba');
    assert.equal(await page.evaluate(() => document.querySelector('#fclFiscal').open), false);
    await page.tap('#nvCliAbrir'); await page.waitForTimeout(500); assert.equal(await page.evaluate(() => !document.querySelector('#modalBuscarClientes').hidden), true);
    await page.evaluate(() => { document.querySelector('#modalBuscarClientes').hidden = true; });
    await page.tap('#fclFiscal summary'); assert.equal(await page.evaluate(() => document.querySelector('#fclFiscal').open), true);
  });
  assert.deepEqual(errores, []);
} finally { if (browser) await browser.close(); server.close(); }
console.log(`\n${ok} pruebas OK`);
