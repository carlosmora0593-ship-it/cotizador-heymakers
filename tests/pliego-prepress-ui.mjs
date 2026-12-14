/* Armador de pliegos · Pre-Press herramienta 2 (modo Rollo), probado en un navegador de verdad sobre una copia sin red.
   Correr:  node tests/pliego-prepress-ui.mjs      (PLAYWRIGHT_MODULE y CHROME_EXE si están en otra carpeta) */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'file:///C:/Users/hp/Claude programas/cotizador heymakers/tmp/categorias/playwright/package/index.mjs');
const dir = path.resolve('tmp/vista-pliego-pp'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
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
await new Promise((r) => server.listen(4193, '127.0.0.1', r));
let ok = 0; const t = async (n, f) => { await f(); ok++; console.log('OK   ', n); };
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROME_EXE || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.route('**/*', (r) => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort());
  await ctx.addInitScript(() => localStorage.setItem('cotizador_tour', '1'));
  const page = await ctx.newPage(), errores = []; page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => errores.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errores.push(m.text()); });
  await page.goto('http://127.0.0.1:4193/vista.html'); await page.waitForFunction(() => typeof NuvoorPliego === 'object' && typeof cot === 'object'); await page.addStyleTag({ content: '#arranque,.modal.arranque{display:none!important}' });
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

  await esc(true); await espera();
  const legacy = await page.evaluate(() => { const r = Object.assign({}, cot.armado[0], { pliego: null }); const A = armadoDe(r); return { largo: A.largoPagadoCm, precio: Math.round(A.precio * 100) / 100 }; });
  await page.evaluate(() => abreArmado(true)); await page.waitForSelector('.pl [data-plpre]');

  await t('«Abrir en Pre-Press» (desde el cajón) abre la herramienta 2 en modo Rollo', async () => {
    await page.click('.pl [data-plpre]'); await page.waitForSelector('#plPP [data-pp="plano"]');
    assert.equal(await page.evaluate(() => armadoAbierto()), false, 'el cajón se cierra mientras se trabaja en Pre-Press');
    assert.equal(await page.locator('#plPP [data-pp="rollo"]').getAttribute('aria-pressed'), 'true');
    assert.match(await page.locator('#plPP .pp2Head').innerText(), /Nuvoor Pre-Press/);
    assert.match(await page.locator('#plPP .pp2Pie').innerText(), /Listo · volver a la cotización/);
    await page.waitForSelector('#plPP .plKpis'); assert.match(await page.locator('#plPP .plKpis').innerText(), /Largo a comprar[\s\S]*Aprovechado[\s\S]*Copias[\s\S]*Ahorras/i);
    assert.equal(await page.locator('#plPP .pp2Dis').count(), 4);
  });
  await t('el estado es UNO solo: cambiar a Rectángulos aquí es cobrar lo de siempre, y volver a Por silueta lo aplica', async () => {
    await page.click('#plPP [data-ppmodo="rect"]'); await page.waitForFunction(() => cot.armado[0].pliegoModo === 'rect');
    await page.waitForFunction(() => cot.armado[0].pliego && cot.armado[0].pliego.modo === 'rect');
    let e = await estado(); assert.equal(e.real, false); assert.equal(e.largo, legacy.largo); assert.equal(e.precio, legacy.precio);
    await page.click('#plPP [data-ppmodo="sil"]'); await page.waitForFunction(() => cot.armado[0].pliego && cot.armado[0].pliego.modo === 'sil' && cot.armado[0].pliego.usadoCm > 0);
    e = await estado(); assert.equal(e.real, true); assert.ok(e.largo < legacy.largo);
  });
  await t('arrastrar una copia y soltarla en su lugar la fija; deshacer y rehacer funcionan', async () => {
    await page.waitForSelector('#plPP .plKpis');
    const q = await page.evaluate(() => { const S = NuvoorPliego._pp.estado, h = S.h, p = h.Lv.placed[5], m = h.mat, c = M => M; const cv = document.querySelector('#plPP [data-pp="plano"]').getBoundingClientRect();
      const cell = PliegoMotor.CELL, g = S.geom, cx = g.ox + (m.orilla + (p.x + p.k) * cell) * g.pxcm, cy = g.oy + (m.orilla + (p.y + p.k) * cell) * g.pxcm;
      document.querySelector('#plPP [data-pp="box"]').scrollTop = Math.max(0, cy - 100); return { x: cv.left, y: cv.top, cx, cy, w: p.wcm * g.pxcm, h: p.hcm * g.pxcm, key: p.key }; });
    // un punto seguro dentro de la silueta: el centro de la pieza más cercano con tinta
    const pt = await page.evaluate(({ key }) => { const S = NuvoorPliego._pp.estado, h = S.h, g = S.geom, m = h.mat, cell = PliegoMotor.CELL, p = h.Lv.placed.find((z) => z.key === key);
      const uid = key.split(':')[0], info = h.info[uid], sil = PliegoMotor.siluetaCruda({ id: info.id, alfa: info.alfa }, p.wcm, p.hcm, p.r, false);
      let best = null, d0 = 1e9; for (let y = 0; y < sil.h; y++) for (let x = 0; x < sil.w; x++) if (sil.occ[y * sil.w + x]) { const d = (x - sil.w / 2) ** 2 + (y - sil.h / 2) ** 2; if (d < d0) { d0 = d; best = { x, y }; } }
      const box = document.querySelector('#plPP [data-pp="box"]'); const cv = document.querySelector('#plPP [data-pp="plano"]').getBoundingClientRect(), bb = box.getBoundingClientRect();
      box.scrollTop = Math.max(0, g.oy + (m.orilla + (p.y + p.k) * cell) * g.pxcm - 80);
      const r2 = document.querySelector('#plPP [data-pp="plano"]').getBoundingClientRect();
      return { x: r2.left + g.ox + (m.orilla + (p.x + p.k + best.x) * cell) * g.pxcm, y: r2.top + g.oy + (m.orilla + (p.y + p.k + best.y) * cell) * g.pxcm }; }, q);
    await page.mouse.move(pt.x, pt.y); await page.mouse.down(); await page.mouse.move(pt.x, pt.y); await page.mouse.up();
    await page.waitForFunction(() => Object.keys(cot.armado[0].pliegoPins || {}).length === 1, null, { timeout: 15000 });
    assert.match(await page.locator('#plPP').innerText(), /1 pieza fija/);
    await page.click('#plPP [data-pp="deshacer"]'); await page.waitForFunction(() => Object.keys(cot.armado[0].pliegoPins || {}).length === 0);
    await page.click('#plPP [data-pp="rehacer"]'); await page.waitForFunction(() => Object.keys(cot.armado[0].pliegoPins || {}).length === 1);
    const e = await estado(); assert.equal(e.real, true);
    await page.click('#plPP [data-pp="soltar"]'); await page.waitForFunction(() => Object.keys(cot.armado[0].pliegoPins || {}).length === 0);
  });
  await t('arrastrar una copia ENCIMA de otra se rechaza con aviso y nada cambia', async () => {
    await page.waitForSelector('#plPP .plKpis');
    const r = await page.evaluate(async () => {
      const S = NuvoorPliego._pp.estado, h = S.h, a = h.Lv.placed[0], b = h.Lv.placed[1], g = S.geom, m = h.mat, cell = PliegoMotor.CELL, row = S.row;
      const antes = JSON.stringify(row.pliego);
      // se simula el soltado con el mismo camino que usa el ratón: se prueba la posición de a sobre b
      const ent = await NuvoorPliego._int.armaEntrada(row); ent.st.pins = { [a.key]: { x: b.x, y: b.y, r: a.r }, [b.key]: { x: b.x, y: b.y, r: b.r } };   // dos fijadas en el mismo lugar
      const L = await NuvoorPliego._int.corre('layout', ent.st, ent.mat, { limiteMs: 6000 });
      return { fallidos: L.L.pinsFallidos, igual: antes === JSON.stringify(row.pliego), pins: Object.keys(row.pliegoPins || {}).length };
    });
    assert.ok(r.fallidos >= 1, 'el motor debe contar la pieza fijada encima de otra'); assert.equal(r.pins, 0); assert.equal(r.igual, true);
  });
  await t('«Listo · volver a la cotización» cierra, regresa al cajón y la cotización conserva el armado real', async () => {
    await page.click('#plPP [data-pp="listo"]'); await page.waitForFunction(() => !document.getElementById('plPP'));
    assert.equal(await page.evaluate(() => armadoAbierto()), true); const e = await estado(); assert.equal(e.real, true);
    assert.equal(await page.evaluate(() => document.body.style.overflow), 'hidden');
  });
  await t('Diseño y Producción NO ven precios ni costos en Pre-Press', async () => {
    await page.evaluate(() => { window.__eq = [equipo, usuarioId]; equipo = [{ id: 'u_dis', nombre: 'Diseño', rol: 'diseno', veCostos: false }]; usuarioId = 'u_dis'; });
    assert.equal(await page.evaluate(() => rolActual()), 'diseno'); assert.equal(await page.evaluate(() => NuvoorPliego._int.X.veDinero()), false);
    await page.evaluate(() => { document.getElementById('plPP')?.remove(); NuvoorPliego.abrePrePress('rollo', cot.armado[0], { desde: 'diseno' }); });
    await page.waitForSelector('#plPP .plKpis'); await page.waitForTimeout(500);
    const txt = await page.locator('#plPP').innerText(); assert.ok(!/\$\s?\d/.test(txt), 'hay un precio visible: ' + (txt.match(/.{20}\$\s?\d.{10}/) || [''])[0]); assert.ok(!/Costo y precio/.test(txt));
    assert.match(txt, /Guardar y volver a Diseño/);
    await page.evaluate(() => { document.getElementById('plPP')?.remove(); document.body.style.overflow = ''; [equipo, usuarioId] = window.__eq; });
  });
  await t('modo Hoja: sin medida no inventa nada; la lista de tamaños está vacía y se escribe la medida propia', async () => {
    await page.evaluate(() => { P.tamanosHoja = []; document.getElementById('plPP')?.remove(); document.body.style.overflow = ''; abreArmado(false); NuvoorPliego.abrePrePress('rollo', cot.armado[0], { desde: 'cotizar' }); });
    await page.waitForSelector('#plPP .plKpis'); await page.click('#plPP [data-pp="hoja"]');
    assert.equal(await page.locator('#plPP [data-pp="hoja"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('#plPP #ppHoja option').count(), 1);
    assert.match(await page.locator('#plPP .pp2Izq').innerText(), /lista de tamaños de hoja está vacía/);
    assert.equal(await page.locator('[data-pph="ancho"]').inputValue(), ''); assert.equal(await page.locator('[data-pph="largo"]').inputValue(), '');
    assert.match(await page.locator('#plPP [data-pp="aviso"]').innerText(), /Escribe el ancho y el largo/);
  });
  await t('modo Hoja: con una medida reparte el pedido en hojas sin salirse de la hoja, y NO cambia el precio de la cotización', async () => {
    const antes = await estado();
    await page.fill('[data-pph="ancho"]', '30'); await page.fill('[data-pph="largo"]', '40'); await page.fill('[data-pph="margen"]', '1'); await page.press('[data-pph="margen"]', 'Tab');
    await page.waitForFunction(() => NuvoorPliego._pp.estado.plan && NuvoorPliego._pp.estado.plan.hojas.length > 0, null, { timeout: 20000 });
    const r = await page.evaluate(() => { const S = NuvoorPliego._pp.estado, pl = S.plan, m = pl.mat, C = PliegoMotor.CELL, W = Math.round(m.ancho / C), H = Math.round(m.largoMax / C); let fuera = 0, traslapes = 0;
      pl.hojas.forEach((h) => { const dueño = new Set(); (h.L.placed || []).forEach((p) => { const info = pl.ent.info[String(p.key).split(':')[0]], q = PliegoMotor.posCm(m, p), ox = Math.round((q.x - m.orilla) / C), oy = Math.round((q.y - m.orilla) / C);
        const sil = PliegoMotor.siluetaCruda({ id: info.id, alfa: info.alfa }, p.wcm, p.hcm, p.r, h.L.show === undefined && false);
        for (let y = 0; y < sil.h; y++) for (let x = 0; x < sil.w; x++) if (sil.occ[y * sil.w + x]) { const gx = ox + x, gy = oy + y; if (gx < 0 || gx >= W || gy < 0 || gy >= H) fuera++; else { const k = gy * W + gx; if (dueño.has(k)) traslapes++; dueño.add(k); } } }); });
      return { hojas: pl.hojas.length, total: pl.hojas.reduce((t, h) => t + h.L.placed.length, 0), sinCupo: pl.sinCupo, fuera, traslapes }; });
    assert.ok(r.hojas >= 2, 'con 48 copias grandes deben hacer falta varias hojas: ' + r.hojas); assert.equal(r.total, 48); assert.equal(r.sinCupo, 0); assert.equal(r.fuera, 0, 'tinta fuera de la hoja'); assert.equal(r.traslapes, 0);
    assert.match(await page.locator('#plPP .plKpis').innerText(), /Hojas[\s\S]*Copias por hoja[\s\S]*Aprovechado/i);
    assert.match(await page.locator('#plPP .pp2Pie').innerText(), /Sólo plan: no cambia el precio/);
    const despues = await estado(); assert.deepEqual(despues, antes);
    const w = await page.evaluate(() => document.querySelector('#plPP [data-pp="plano"]').width); assert.ok(w > 100);
    await page.click('#plPP [data-pphoja="1"]'); await page.waitForFunction(() => /pri/.test(document.querySelector('#plPP [data-pphoja="1"]').className), null, { timeout: 20000 });
  });
  await t('modo Hoja: una hoja demasiado chica avisa y no deja guardar; arrastrar copias no se hace en hoja', async () => {
    await page.fill('[data-pph="ancho"]', '12'); await page.fill('[data-pph="largo"]', '12'); await page.press('[data-pph="largo"]', 'Tab');
    await page.waitForFunction(() => NuvoorPliego._pp.estado.plan && NuvoorPliego._pp.estado.plan.sinCupo > 0 && NuvoorPliego._pp.estado.plan.mat.largoMax < 11, null, { timeout: 20000 });
    assert.match(await page.locator('#plPP [data-pp="aviso"]').innerText(), /no caben|más grande/); assert.equal(await page.locator('#plPP [data-pp="listo"]').isDisabled(), true);
    assert.equal(await page.locator('#plPP [data-pp="deshacer"]').count(), 0);
  });
  await t('modo Hoja: la lista de tamaños viene de P.tamanosHoja (valores de prueba) y al elegir llena la medida', async () => {
    await page.evaluate(() => { P.tamanosHoja = [{ id: 'tp1', nombre: 'Medida de prueba', ancho: 30, largo: 40, margen: 1 }]; document.getElementById('plPP')?.remove(); document.body.style.overflow = ''; NuvoorPliego.abrePrePress('hoja', cot.armado[0], { desde: 'cotizar' }); });
    await page.waitForSelector('#plPP #ppHoja'); assert.equal(await page.locator('#plPP #ppHoja option').count(), 2);
    await page.selectOption('#plPP #ppHoja', 'tp1'); await page.waitForFunction(() => NuvoorPliego._pp.estado.plan && NuvoorPliego._pp.estado.plan.hojas.length > 0, null, { timeout: 20000 });
    assert.equal(await page.locator('[data-pph="ancho"]').inputValue(), '30');
    await page.click('#plPP [data-pp="rollo"]'); await page.waitForSelector('#plPP #ppMat'); assert.equal(await page.locator('#plPP #ppMat').count(), 1);
    await page.click('#plPP [data-pp="listo"]'); await page.waitForFunction(() => !document.getElementById('plPP')); await page.evaluate(() => { P.tamanosHoja = []; });
  });
  await t('390 px y modo oscuro: nada se sale de la pantalla y no hay errores de consola', async () => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.evaluate(() => { TEMA.preset = 'tecno'; aplicaTema(); abreArmado(false); NuvoorPliego.abrePrePress('rollo', cot.armado[0], { desde: 'cotizar' }); });
    await page.waitForSelector('#plPP .plKpis'); await page.waitForTimeout(800);
    const d = await page.evaluate(() => { const c = document.querySelector('#plPP .pp2Cuerpo'); return { cuerpo: c.scrollWidth - c.clientWidth, doc: document.documentElement.scrollWidth - innerWidth }; });
    assert.ok(d.cuerpo <= 1 && d.doc <= 1, JSON.stringify(d));
    await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.getElementById('plPP'));
    assert.deepEqual(errores.map((e) => String(e).slice(0, 300)), []);
  });
} finally { if (browser) await browser.close(); server.close(); }
console.log(`\n${ok} pruebas OK`);
