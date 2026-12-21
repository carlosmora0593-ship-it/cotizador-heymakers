// Capturas de Mensajes (Nexus fase 1) con conversaciones de ejemplo (inventadas). Uso: node capturar.mjs <salida>
// Copia de public/index.html sin red (sin config.js, cuenta.js ni CDN) y la bandeja en modo de ejemplo.
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE);
const SALIDA = path.resolve(process.argv[2] || 'capturas-nexus'); fs.mkdirSync(SALIDA, { recursive: true });
const BASE = 'public';
const dir = path.resolve('tmp/vista-nexus'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
for (const f of fs.readdirSync(BASE)) { const p = path.join(BASE, f); if (fs.statSync(p).isFile() && !/\.(apk|aab)$/.test(f)) fs.copyFileSync(p, path.join(dir, f)); }
for (const sub of ['personal', 'img', 'fuentes', 'marca', 'descargas', 'vendor']) if (fs.existsSync(BASE + '/' + sub)) fs.cpSync(BASE + '/' + sub, path.join(dir, sub), { recursive: true });
let html = fs.readFileSync(BASE + '/index.html', 'utf8');
html = html.replace(/<script\b[^>]*src="(?:https?:\/\/|config\.js|cuenta\.js|diagnostico\.js|suspension\.js)[^"]*"[^>]*><\/script>/g, '').replace(/<link\b[^>]*(?:googleapis|gstatic)\.com[^>]*>/g, '');
html = html.replace('<head>', '<head><script>window.__nxmDemo=true;</script>');
const at = html.lastIndexOf('</body>');
fs.writeFileSync(path.join(dir, 'vista.html'), html.slice(0, at) + '<script>window.__arranca&&window.__arranca().then(()=>{document.body.classList.remove("sin-sesion");window.__listo=1;});</script>' + html.slice(at));
const MIME = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', png: 'image/png', json: 'application/json', svg: 'image/svg+xml', woff2: 'font/woff2' };
const server = http.createServer((req, res) => {
  const file = path.resolve(dir, '.' + decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!file.startsWith(dir + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (e, b) => { if (e) { res.writeHead(404).end(); return; } res.writeHead(200, { 'Content-Type': MIME[file.split('.').pop()] || 'application/octet-stream' }).end(b); });
});
await new Promise((r) => server.listen(4304, '127.0.0.1', r));
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
const errores = [], notas = [];
async function pagina({ w, h, oscuro }) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, locale: 'es-MX', timezoneId: 'America/Mexico_City', colorScheme: oscuro ? 'dark' : 'light', isMobile: w < 600, hasTouch: w < 600 });
  await ctx.route('**/*', (r) => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort());
  await ctx.addInitScript(() => { localStorage.setItem('cotizador_tour', '1'); });
  const page = await ctx.newPage(); page.setDefaultTimeout(20000);
  page.on('pageerror', (e) => errores.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource|ERR_FAILED/.test(m.text())) errores.push(m.text()); });
  await page.goto('http://127.0.0.1:4304/vista.html');
  await page.waitForFunction(() => window.__listo === 1 && window.__msj);
  await page.addStyleTag({ content: '#arranque,.modal.arranque{display:none!important} .toast{transition:none!important}' });
  await page.evaluate((oscuro) => {
    document.querySelectorAll('.modal').forEach((m) => { m.hidden = true; });
    if (!oscuro && typeof TEMA === 'object') { TEMA.preset = 'papel'; aplicaTema(); }
    if (typeof CUENTA === 'undefined') try { brandProducto.textContent = 'Estampados del Centro'; } catch (e) {}
    document.querySelector('#tabs [data-tab="msj"]').click();
  }, !!oscuro);
  await page.waitForSelector('#tab-msj .nxmFila');
  await page.waitForTimeout(500);
  return { page, ctx };
}
const foto = (page, n) => page.screenshot({ path: path.join(SALIDA, n + '.png') });
const abre = async (page, nombre) => { await page.click('#tab-msj .nxmFila:has-text("' + nombre + '")'); await page.waitForSelector('#tab-msj .nxmB'); await page.waitForTimeout(400); };
try {
  // Computadora
  let { page, ctx } = await pagina({ w: 1440, h: 900 });
  notas.push('Menú: ' + await page.evaluate(() => [...document.querySelectorAll('#tabs .nvNavGrupo')].map((g) => g.innerText.replace(/\s+/g, ' ').trim()).join(' | ')));
  notas.push('Número en Mensajes: ' + await page.evaluate(() => { const b = document.getElementById('msjBadge'); return b.hidden ? '(oculto)' : b.textContent; }));
  await foto(page, 'computadora-1-bandeja');
  await abre(page, 'Laura');
  await page.click('[data-nxm-media]'); await page.waitForSelector('.nxmFoto'); await page.waitForTimeout(300);
  await foto(page, 'computadora-2-conversacion');
  await page.fill('[data-nxm-texto]', 'Claro que sí, Laura. Para el viernes sí llegamos. ¿Me mandas el logo en PDF o en buena resolución?');
  await page.click('.nxmEnviar'); await page.waitForTimeout(900);
  await foto(page, 'computadora-3-respuesta-mandada');
  await abre(page, 'Diego');
  await foto(page, 'computadora-4-te-necesita');
  await page.click('[data-nxm="ajustes"]'); await page.waitForSelector('.nxmLlaves ul'); await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(SALIDA, 'computadora-5-ajustes.png'), fullPage: true });
  await page.click('[data-nxm="bandeja"]'); await page.waitForTimeout(200);
  await abre(page, 'Diego');
  await page.click('[data-nxm="cotizar"]'); await page.waitForTimeout(800);
  notas.push('Cotizar desde el chat: cliente=' + await page.evaluate(() => cot.cliente + ' · pestaña cot visible=' + !document.getElementById('tab-cot').hidden));
  await foto(page, 'computadora-6-cotizar-desde-mensaje');
  await ctx.close();
  // Teléfono
  ({ page, ctx } = await pagina({ w: 390, h: 844 }));
  await foto(page, 'telefono-1-bandeja');
  await page.evaluate(() => { if (window.NuvoorMenuCajon) NuvoorMenuCajon.abre(); }); await page.waitForTimeout(800);
  await foto(page, 'telefono-0-menu-con-mensajes');
  await page.evaluate(() => { try { NuvoorMenuCajon.cierra && NuvoorMenuCajon.cierra(); } catch (e) {} const v = document.getElementById('mcVelo'); if (v && !v.hidden) v.click(); }); await page.waitForTimeout(400);
  await abre(page, 'Laura');
  await foto(page, 'telefono-2-conversacion');
  await page.click('[data-nxm="lista"]'); await page.waitForTimeout(200);
  await abre(page, 'Ana Torres');
  await foto(page, 'telefono-3-pasaron-24-horas');
  await ctx.close();
  ({ page, ctx } = await pagina({ w: 390, h: 844, oscuro: true }));
  await abre(page, 'Papelería');
  await foto(page, 'telefono-4-oscuro');
  await page.click('[data-nxm="lista"]'); await page.waitForTimeout(200);
  await foto(page, 'telefono-5-oscuro-bandeja');
  await ctx.close();
} catch (e) { notas.push('FALLA: ' + e.message); console.log('FALLA', e); }
fs.writeFileSync(path.join(SALIDA, 'resultado.txt'), notas.join('\n') + '\n\nErrores de la página:\n' + (errores.join('\n') || '(ninguno)') + '\n');
console.log(notas.join('\n')); console.log('errores:', errores);
await browser.close(); server.close();
if (notas.some((n) => n.startsWith('FALLA'))) process.exit(1);
// 2026-12-21T21:48:35Z
