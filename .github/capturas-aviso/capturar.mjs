// Capturas de «Registros nuevos» en el Lab y del correo de aviso. Datos inventados. Uso: node capturar.mjs <salida>
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE);
const SALIDA = path.resolve(process.argv[2] || 'capturas-aviso'); fs.mkdirSync(SALIDA, { recursive: true });
const dir = path.resolve('tmp/vista-aviso'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
fs.cpSync('public', dir, { recursive: true, filter: (f) => !/\.(apk|aab)$/.test(f) });
fs.copyFileSync('.github/capturas-aviso/fake-sb.js', path.join(dir, 'fake-sb.js'));
let html = fs.readFileSync('public/lab.html', 'utf8');
html = html.replace(/<script src="config\.js[^"]*"><\/script>/, '<script src="fake-sb.js"></script>')
  .replace(/<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase[^"]*"><\/script>/, '')
  .replace(/<link\b[^>]*(?:googleapis|gstatic)\.com[^>]*>/g, '');
fs.writeFileSync(path.join(dir, 'lab.html'), html);
// El correo: la misma plantilla de la función, con Deno de mentira.
globalThis.Deno = { env: { get: () => '' }, serve: () => {} };
const src = fs.readFileSync('supabase/functions/aviso-alta/index.ts', 'utf8').replace('Deno.serve(atiende);', 'export { correo, EJEMPLO };');
fs.writeFileSync(path.join(dir, 'correo.mjs'), src);
const { correo, EJEMPLO } = await import(path.join(dir, 'correo.mjs'));
const ejemplo = { ...EJEMPLO, negocio: 'Estampados La Huerta', nombre: 'María Fernanda Ruiz', correo: 'maria.ruiz@ejemplo.com', codigo: 'HM-CURSO', registro: { ciudad: 'Morelia', estado: 'Michoacán' } };
fs.writeFileSync(path.join(dir, 'correo.html'), correo(ejemplo, false).html);
fs.writeFileSync(path.join(dir, 'correo-prueba.html'), correo(EJEMPLO, true).html);
fs.writeFileSync(path.join(SALIDA, 'correo-asunto-y-texto.txt'), correo(ejemplo, false).asunto + '\n\n' + correo(ejemplo, false).texto + '\n');

const MIME = { html: 'text/html; charset=utf-8', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', png: 'image/png', json: 'application/json', svg: 'image/svg+xml', woff2: 'font/woff2' };
const server = http.createServer((req, res) => {
  const file = path.resolve(dir, '.' + decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!file.startsWith(dir + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (e, b) => { if (e) { res.writeHead(404).end(); return; } res.writeHead(200, { 'Content-Type': MIME[file.split('.').pop()] || 'application/octet-stream' }).end(b); });
});
await new Promise((r) => server.listen(4310, '127.0.0.1', r));
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
const errores = [];
async function abre({ w, h, tema }) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, locale: 'es-MX', timezoneId: 'America/Mexico_City', colorScheme: tema, isMobile: w < 600, hasTouch: w < 600 });
  await ctx.route('**/*', (r) => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort());
  await ctx.addInitScript((t) => { try { localStorage.setItem('nuvoor_lab_tema', t); } catch (_) {} }, tema);
  const page = await ctx.newPage(); page.setDefaultTimeout(20000);
  page.on('pageerror', (e) => errores.push(w + ': ' + e.message));
  return { ctx, page };
}
const foto = (page, n, full) => page.screenshot({ path: path.join(SALIDA, n + '.png'), fullPage: !!full });
async function lab(page, w) {
  await page.goto('http://127.0.0.1:4310/lab.html');
  await page.waitForFunction(() => typeof listo !== 'undefined' && listo && window.NuvoorAltas);
  await page.waitForTimeout(800);
  await page.evaluate(() => { vista = 'altas'; pinta(); NuvoorAltas.carga(); });
  await page.waitForSelector('.laLista');
  await page.waitForTimeout(400);
}
const pc = { w: 1366, h: 900 }, tel = { w: 390, h: 844 };
try {
  let { ctx, page } = await abre({ ...pc, tema: 'light' });
  await lab(page, pc.w);
  await foto(page, 'computadora-1-registros-nuevos');
  await page.click('[data-la="prueba"]'); await page.waitForSelector('.laMsg:not(.mal)'); await page.waitForTimeout(300);
  await foto(page, 'computadora-2-correo-de-prueba');
  await page.click('[data-la="visto"]'); await page.waitForFunction(() => /marcaste/.test(document.querySelector('.laMsg')?.textContent || ''));
  await foto(page, 'computadora-3-todo-visto');
  await page.evaluate(() => { vista = 'base'; pinta(); });
  await page.waitForTimeout(500);
  const caja = await page.evaluate(() => { const el = [...document.querySelectorAll('#vista *')].find((x) => x.children.length < 6 && /74 · Aviso por cada registro nuevo/.test(x.textContent || '')); if (!el) return null; el.scrollIntoView({ block: 'center' }); return true; });
  if (caja) { await page.waitForTimeout(300); await foto(page, 'computadora-4-base-de-datos-sql74'); }
  else errores.push('No encontré la entrada del SQL 74 en Base de datos');
  await ctx.close();
  ({ ctx, page } = await abre({ ...pc, tema: 'dark' }));
  await lab(page, pc.w); await foto(page, 'computadora-5-noche'); await ctx.close();
  ({ ctx, page } = await abre({ ...tel, tema: 'light' }));
  await lab(page, tel.w); await foto(page, 'telefono-1-registros-nuevos', true); await ctx.close();
  // El correo
  for (const [n, f, v] of [['correo-1-computadora', 'correo.html', { w: 760, h: 900 }], ['correo-2-telefono', 'correo.html', tel], ['correo-3-prueba', 'correo-prueba.html', tel]]) {
    ({ ctx, page } = await abre({ ...v, tema: 'light' }));
    await page.goto('http://127.0.0.1:4310/' + f); await page.waitForTimeout(300);
    await foto(page, n, true); await ctx.close();
  }
} finally {
  fs.writeFileSync(path.join(SALIDA, 'errores.txt'), errores.length ? errores.join('\n') + '\n' : 'Sin errores de página.\n');
  await browser.close(); server.close();
}
console.log('Capturas listas en', SALIDA, errores.length ? '(con errores, ver errores.txt)' : '');
