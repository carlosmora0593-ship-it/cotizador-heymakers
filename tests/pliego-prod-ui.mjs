/* Armador de pliegos · PRODUCCIÓN con el armado de pliegos, probado en un navegador de verdad sobre una copia sin red.
   Correr:  node tests/pliego-prod-ui.mjs      (PLAYWRIGHT_MODULE y CHROME_EXE si están en otra carpeta) */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'file:///C:/Users/hp/Claude programas/cotizador heymakers/tmp/categorias/playwright/package/index.mjs');
const dir = path.resolve('tmp/vista-pliego-prod'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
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
await new Promise((r) => server.listen(4196, '127.0.0.1', r));
let ok = 0; const t = async (n, f) => { await f(); ok++; console.log('OK   ', n); };
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROME_EXE || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.route('**/*', (r) => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort());
  await ctx.addInitScript(() => localStorage.setItem('cotizador_tour', '1'));
  const page = await ctx.newPage(), errores = []; page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => errores.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errores.push(m.text()); });
  await page.goto('http://127.0.0.1:4196/vista.html'); await page.waitForFunction(() => typeof NuvoorPliego === 'object' && typeof cot === 'object'); await page.addStyleTag({ content: '#arranque,.modal.arranque{display:none!important}' });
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


  const CAPT = process.env.CAPT_DIR; if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
  const foto = async (n) => { if (CAPT) await page.screenshot({ path: path.join(CAPT, n + '.png'), fullPage: false }); };
  /* foto de un elemento completo sin las barras fijas (menú de abajo, ayuda, avisos) que se pegarían encima */
  const fotoEl = async (sel, n) => { if (!CAPT) return; await page.evaluate(() => { document.querySelectorAll('*').forEach((e) => { if (getComputedStyle(e).position === 'fixed' && !e.closest('#plPP')) { e.dataset.vis = e.style.visibility; e.style.visibility = 'hidden'; } }); });
    await page.locator(sel).screenshot({ path: path.join(CAPT, n + '.png') }); await page.evaluate(() => { document.querySelectorAll('[data-vis]').forEach((e) => { e.style.visibility = e.dataset.vis; delete e.dataset.vis; }); }); };
  const fotoPP = async (n) => { if (CAPT) await page.screenshot({ path: path.join(CAPT, n + '.png') }); };
  /* confirma el pedido y lo deja en la lista de órdenes, como si ya estuviera en Diseño */
  const confirma = () => page.evaluate(() => {
    cot.folio = 'COT-DIS1'; cot.cliente = 'Club Deportivo Morelia'; cot.ref = 'Playeras equipo'; cot.estado = 'confirmada';
    cot.op = { folio: 'OP-0001', fecha: hoyISO(), cotizacion: cot.folio, estatus: 'Pendiente', historial: [], bitacora: [] };
    guardadas.length = 0; guardadas.push(JSON.parse(JSON.stringify(cot)));
    disFiltro = 'todas'; document.querySelector('[data-tab="dis"]').click(); renderDiseno(); return true; });
  const G = () => page.evaluate(() => { const g = guardadas[0]; return { pliego: g.op.pliego || null, lib: !!(g.op.diseno && g.op.diseno.liberado), ok: g.apps.map((a) => !!(a.art && a.art.ok)), bit: (g.op.bitacora || []).map((b) => b.texto) }; });
  const cotizado = () => page.evaluate(() => { const g = guardadas[0], r = g.armado[0], A = armadoDe(r); return JSON.stringify({ largo: A.largoPagadoCm, precio: Math.round(A.precio * 100) / 100, pins: r.pliegoPins || {}, modo: r.pliegoModo || 'sil', giro: r.giro || 'auto', svc: r.servicioId, pliego: r.pliego }); });
  const texto = () => page.locator('#disLista').innerText();

  const irProd = () => page.evaluate(() => { document.querySelector('[data-tab="pro"]').click(); proFiltro = 'todas'; renderProduccion(); return true; });
  const bloque = () => page.locator('#proLista .prMat');
  const arma = async () => { // revisa los artes y guarda el pliego desde Diseño, como lo haría el diseñador
    await page.evaluate(() => { document.querySelector('[data-tab="dis"]').click(); renderDiseno(); });
    await page.click('#disLista .dpGo'); await page.waitForFunction(() => guardadas[0].apps.every((a) => a.art.ok));
    await page.click('#disLista .dpGo'); await page.waitForFunction(() => guardadas[0].op.pliego && guardadas[0].op.pliego.buyCm > 0);
  };
  const libera = async () => { await page.evaluate(() => liberaDiseno(guardadas[0].folio)); await page.waitForFunction(() => !!guardadas[0].op.diseno && !!guardadas[0].op.diseno.liberado); };
  const png = (dpi, franja) => page.evaluate(async ({ dpi, franja }) => {
    const g = guardadas[0], t0 = performance.now(), r = await NuvoorPliegoProd._genera(g, { dpi, franja }); const ab = new Uint8Array(await r.blob.arrayBuffer());
    const dv = new DataView(ab.buffer), tipo = (o) => String.fromCharCode(...ab.slice(o + 4, o + 8)); const chunks = []; for (let o = 8; o < ab.length;) { const n = dv.getUint32(o); chunks.push({ t: tipo(o), n }); o += 12 + n; }
    const phys = chunks.findIndex((c) => c.t === 'pHYs');
    let ox = 8; ox += 12 + dv.getUint32(8); const px = phys >= 0 ? dv.getUint32(ox + 8) : 0;
    return { W: dv.getUint32(16), H: dv.getUint32(20), bits: ab[24], color: ab[25], ppm: px, chunks: chunks.map((c) => c.t), firma: Array.from(ab.slice(0, 8)), bytes: ab.length, ms: Math.round(performance.now() - t0), omitidas: r.omitidas, mat: { roll: g.armado[0] && 0 } };
  }, { dpi, franja });
  const pixeles = (dpi, franja) => page.evaluate(async ({ dpi, franja }) => {
    const g = guardadas[0], r = await NuvoorPliegoProd._genera(g, { dpi, franja }), bm = await createImageBitmap(r.blob), cv = document.createElement('canvas'); cv.width = bm.width; cv.height = bm.height;
    const c = cv.getContext('2d', { willReadFrequently: true }); c.drawImage(bm, 0, 0); const d = c.getImageData(0, 0, cv.width, cv.height).data; let op = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) op++;
    let h = 2166136261; for (let i = 0; i < d.length; i += 97) h = Math.imul(h ^ d[i], 16777619);
    const k = dpi / 2.54, sv = g.op.pliego, corner = d[(Math.floor(.2 * k) * cv.width + Math.floor(.2 * k)) * 4 + 3];
    const col = []; for (let i = 0; i < d.length && col.length < 400; i += 4 * 997) if (d[i + 3] > 250) col.push([d[i], d[i + 1], d[i + 2]]);
    return { W: cv.width, H: cv.height, frac: op / (cv.width * cv.height), pct: sv.pct, corner, hash: h, colores: col.length, ejemplo: col[0] };
  }, { dpi, franja });

  /* ---- APAGADO ---- */
  await esc(false); await page.waitForTimeout(400); await confirma(); await irProd();
  await t('con el interruptor APAGADO Producción es la de siempre (sin «Material a ocupar»)', async () => {
    assert.equal(await bloque().count(), 0); assert.ok(await page.locator('#proLista .op').count() >= 1);
  });

  /* ---- PRENDIDO ---- */
  await esc(true); await espera(); await confirma(); await arma(); await irProd();
  const base = await page.evaluate(() => { const r = guardadas[0].armado[0], A = armadoDe(r); return JSON.stringify([A.largoPagadoCm, A.precio, r.pliegoPins || {}]); });
  await t('PRENDIDO, sin liberar: «Material a ocupar» con plano, largos, merma y «Cotizado vs real»; PNG y «En impresión» deshabilitados', async () => {
    assert.equal(await bloque().count(), 1); const x = await bloque().innerText();
    assert.match(x, /Material a ocupar/i); assert.match(x, /Pliego armado por Diseño/); assert.match(x, /Largo a imprimir[\s\S]*[\d.,]+ m/); assert.match(x, /Largo que se corta[\s\S]*1\.10 m/);
    assert.match(x, /Copias en el pliego[\s\S]*48/); assert.match(x, /Merma pagada[\s\S]*[\d.,]+ m/); assert.match(x, /Cotizado vs real[\s\S]*1\.10 m → 1\.10 m/);
    assert.match(x, /El PNG se habilita cuando Diseño libera la orden/);
    assert.equal(await page.locator('#proLista [data-pr="png"]').getAttribute('aria-disabled'), 'true'); assert.equal(await page.locator('#proLista [data-pr="imprimir"]').isDisabled(), true);
    await page.waitForFunction(() => { const c = document.querySelector('canvas[data-prmini]'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) return true; return false; });
    await page.click('#proLista [data-pr="png"]', { force: true }); await page.waitForSelector('#proLista [data-prmsg]'); assert.match(await page.locator('#proLista [data-prmsg]').innerText(), /Diseño todavía no libera/);
    assert.equal(await page.locator('.toast').count(), 0, 'el aviso va dentro del bloque');
  });
  await t('el PNG es un PNG de verdad: firma, 8 bits RGBA, 300 dpi (pHYs), medidas del rollo × lo que se corta, IDAT e IEND', async () => {
    const a = await png(75); assert.deepEqual(a.firma, [137, 80, 78, 71, 13, 10, 26, 10]); assert.equal(a.bits, 8); assert.equal(a.color, 6);
    assert.equal(a.ppm, Math.round(75 / 0.0254)); assert.deepEqual([a.chunks[0], a.chunks[1], a.chunks.at(-1)], ['IHDR', 'pHYs', 'IEND']); assert.ok(a.chunks.includes('IDAT'));
    const dim = await page.evaluate(() => { const sv = guardadas[0].op.pliego; return { W: Math.round(60 * 75 / 2.54), H: Math.round(sv.buyCm * 75 / 2.54) }; });
    assert.equal(a.W, dim.W); assert.equal(a.H, dim.H);
  });
  await t('el PNG dibuja los artes en su lugar (tinta ≈ aprovechado real, orilla transparente, colores del arte) y las franjas no dejan costuras', async () => {
    const a = await pixeles(75, 64), b = await pixeles(75, 4000);
    assert.equal(a.corner, 0, 'la orilla va transparente'); assert.ok(Math.abs(a.frac * 100 - a.pct) < 12, 'tinta ' + Math.round(a.frac * 100) + ' % contra ' + a.pct + ' %'); assert.ok(a.colores > 20, 'trae los colores del arte');
    assert.deepEqual([a.W, a.H], [b.W, b.H]);
    const dif = await page.evaluate(async () => {   // franjas de 64 filas contra una sola franja: sólo puede variar el suavizado de los bordes
      const dec = async (franja) => { const r = await NuvoorPliegoProd._genera(guardadas[0], { dpi: 75, franja }), bm = await createImageBitmap(r.blob), cv = document.createElement('canvas'); cv.width = bm.width; cv.height = bm.height; const c = cv.getContext('2d', { willReadFrequently: true }); c.drawImage(bm, 0, 0); return { d: c.getImageData(0, 0, cv.width, cv.height).data, W: cv.width }; };
      const A = await dec(64), B = await dec(4000); let n = 0, grandes = 0, enBorde = 0; for (let i = 0; i < A.d.length; i++) { const x = Math.abs(A.d[i] - B.d[i]); if (x) { n++; if (x > 40) { grandes++; const fila = Math.floor(i / 4 / A.W); if (fila % 64 === 0 || fila % 64 === 63) enBorde++; } } }
      return { n, total: A.d.length, grandes, enBorde };
    });
    assert.ok(dif.n / dif.total < 0.0005, 'franjas distintas a una sola: ' + JSON.stringify(dif)); assert.ok(dif.enBorde <= Math.max(2, dif.grandes * 0.2), 'las diferencias se juntan en los cortes de franja: ' + JSON.stringify(dif));
  });
  await t('Diseño libera: el PNG y «En impresión» se habilitan, y se descarga el PNG a 300 dpi con barra de avance (y se puede cancelar)', async () => {
    await libera(); await irProd();
    assert.equal(await page.locator('#proLista [data-pr="png"]').getAttribute('aria-disabled'), null); assert.equal(await page.locator('#proLista [data-pr="imprimir"]').isDisabled(), false);
    await page.click('#proLista [data-pr="png"]'); await page.waitForSelector('#proLista .prProg'); assert.match(await page.locator('#proLista .prProg').innerText(), /Preparando diseños|Armando el archivo/);
    await page.click('#proLista [data-pr="cancela"]'); await page.waitForFunction(() => !document.querySelector('#proLista .prProg') && document.querySelector('[data-prmsg]'), null, { timeout: 60000 });
    assert.match(await page.locator('#proLista [data-prmsg]').innerText(), /Descarga cancelada/);
    const t0 = Date.now(); const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 180000 }), page.click('#proLista [data-pr="png"]')]);
    const ruta = path.join(dir, 'salida.png'); await dl.saveAs(ruta); const ab = fs.readFileSync(ruta);
    assert.match(dl.suggestedFilename(), /^pliego-OP-0001-60cmx110cm\.png$/); assert.deepEqual([...ab.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    const W = ab.readUInt32BE(16), H = ab.readUInt32BE(20); assert.equal(W, Math.round(60 / 2.54 * 300)); assert.equal(H, Math.round(110 / 2.54 * 300)); assert.equal(ab.readUInt32BE(ab.indexOf('pHYs') + 4), 11811);
    assert.equal(ab.subarray(-8, -4).toString('latin1'), 'IEND'); console.log('      · PNG 300 dpi: ' + W + ' × ' + H + ' px, ' + (ab.length / 1e6).toFixed(1) + ' MB, ' + Math.round((Date.now() - t0) / 1000) + ' s');
    await page.waitForFunction(() => /PNG listo/.test(document.querySelector('#proLista').innerText), null, { timeout: 30000 });
    assert.match(await page.locator('#proLista .prChk.ok').last().innerText(), /PNG listo: pliego-OP-0001.*300 dpi/);
    assert.match(await page.evaluate(() => guardadas[0].op.bitacora.map((b) => b.texto).join('|')), /Se descargó el PNG del pliego/);
    // capturas en un estado limpio: liberada, PNG listo, sin avisos viejos
    await page.evaluate(() => { NuvoorPliegoProd._limpia(); renderProduccion(); }); await page.waitForTimeout(500);
    await fotoEl('#proLista .op', 'real-9-produccion-escritorio-claro'); await fotoEl('#proLista .prMat', 'real-9-material-a-ocupar-escritorio');
    await page.evaluate(() => { TEMA.preset = 'tecno'; aplicaTema(); renderProduccion(); }); await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(600);
    await page.setViewportSize({ width: 1280, height: 900 }); await page.evaluate(() => { TEMA.preset = 'papel'; aplicaTema(); renderProduccion(); });
  });
  await t('nunca se muestran juntos avisos que se contradicen: «PNG listo» sólo mientras siga cierto, y un solo aviso a la vez', async () => {
    const hay = async () => { const x = await bloque().innerText(); return { listo: /PNG listo/.test(x), viejo: /no está al día|Cambió un arte/.test(x), avisos: await page.locator('#proLista .prMat [role="status"]').count(), x }; };
    await page.evaluate(() => { NuvoorPliegoProd._limpia(); renderProduccion(); });
    // 1) recién descargado: sólo «PNG listo», una nota de descarga
    let a = await hay(); assert.equal(a.listo, true); assert.equal(a.viejo, false); assert.equal(a.avisos, 1);
    assert.equal(await page.evaluate(() => guardadas[0].op.bitacora.filter((b) => /^Se descargó el PNG/.test(b.texto)).length), 1, 'una descarga = una nota');
    // 2) Diseño quita la liberación: el PNG ya no es «listo» y el botón se bloquea
    await page.evaluate(() => { guardadas[0].op.diseno = { liberado: '', por: '', hora: '' }; renderProduccion(); });
    a = await hay(); assert.equal(a.listo, false, '«PNG listo» desaparece si ya no está liberada'); assert.equal(await page.locator('#proLista [data-pr="png"]').getAttribute('aria-disabled'), 'true');
    await page.evaluate(() => { guardadas[0].op.diseno = { liberado: '2026-12-13', por: 'Diseño', hora: '19:00' }; renderProduccion(); });
    // 3) cambia un arte: el pliego queda viejo; sólo el aviso del pliego, nunca junto a «PNG listo»
    await page.evaluate(() => { guardadas[0].apps[0].art = Object.assign({}, guardadas[0].apps[0].art, { id: 'art_cambiado' }); renderProduccion(); });
    a = await hay(); assert.equal(a.viejo, true); assert.equal(a.listo, false); assert.equal(a.avisos, 0);
    await page.click('#proLista [data-pr="png"]', { force: true }); await page.waitForSelector('#proLista [data-prmsg]');
    a = await hay(); assert.equal(a.viejo, true); assert.equal(a.listo, false); assert.equal(a.avisos, 1, 'un solo aviso');
    // 4) si el pliego se vuelve a armar, el aviso viejo se esconde solo
    await page.evaluate(async () => { const g = guardadas[0], c = NuvoorPliegoDis._x.copia(g, g.armado[0]), h = await NuvoorPliego._int.calcula(c); await NuvoorPliegoDis._guardaClon(g, c, h); renderProduccion(); });
    a = await hay(); assert.equal(await page.evaluate(() => NuvoorPliegoDis.estadoPliego(guardadas[0])), 'ok'); assert.equal(a.avisos, 0, 'el aviso de «no está al día» se fue porque ya no es cierto'); assert.equal(a.viejo, false);
    await page.evaluate(() => { guardadas[0].apps[0].art = Object.assign({}, guardadas[0].apps[0].art, { id: cot.apps[0].art.id }); delete guardadas[0].op.pliego; renderProduccion(); });
  });
  await t('«Pasar a En impresión» mueve el estatus y deja la nota; lo cotizado y el precio no cambian', async () => {
    await page.click('#proLista [data-pr="imprimir"]'); await page.waitForFunction(() => guardadas[0].op.estatus === 'En impresión'); await page.waitForTimeout(200);
    assert.equal(await page.locator('#proLista [data-pr="imprimir"]').isDisabled(), true);
    assert.equal(await page.evaluate(() => { const r = guardadas[0].armado[0], A = armadoDe(r); return JSON.stringify([A.largoPagadoCm, A.precio, r.pliegoPins || {}]); }), base);
  });
  await t('si Diseño no armó pliego y libera «así», Producción ve el armado sugerido y puede bajar el PNG', async () => {
    await page.evaluate(() => { delete guardadas[0].op.pliego; guardadas[0].op.estatus = 'Pendiente'; renderProduccion(); });
    assert.match(await bloque().innerText(), /Diseño no armó pliego[\s\S]*armado sugerido de la cotización/); assert.match(await bloque().innerText(), /Cotizado vs real/); assert.equal(await page.locator('#proLista [data-pr="png"]').getAttribute('aria-disabled'), null);
    const a = await png(50); assert.ok(a.W > 100 && a.H > 100 && a.chunks.at(-1) === 'IEND');
  });
  await t('pliego desactualizado: sin PNG, aviso claro y el botón avisa en el bloque', async () => {
    await arma().catch(() => {}); await page.evaluate(() => { const a = guardadas[0].apps[0]; guardadas[0].op.pliego = guardadas[0].op.pliego || null; a.art = Object.assign({}, a.art, { id: 'art_nuevo', ok: true }); });
    await page.evaluate(() => { document.querySelector('[data-tab="dis"]').click(); renderDiseno(); });
    await page.evaluate(async () => { const g = guardadas[0]; if (!g.op.pliego) { const r = g.armado[0]; const c = NuvoorPliegoDis._x.copia(g, r); const h = await NuvoorPliego._int.calcula(c); await NuvoorPliegoDis._guardaClon(g, c, h); } });
    await page.evaluate(() => { guardadas[0].apps[0].art = Object.assign({}, guardadas[0].apps[0].art, { id: 'art_otro' }); });
    await irProd(); assert.equal(await page.evaluate(() => NuvoorPliegoDis.estadoPliego(guardadas[0])), 'old');
    assert.match(await bloque().innerText(), /Cambió un arte, una medida o el material/); assert.equal(await page.locator('#proLista [data-pr="png"]').getAttribute('aria-disabled'), 'true');
    await page.click('#proLista [data-pr="png"]', { force: true }); await page.waitForSelector('#proLista [data-prmsg]'); assert.match(await page.locator('#proLista [data-prmsg]').innerText(), /no está al día/);
  });
  await t('roles: Producción no ve un solo precio ni costo; el dueño ve el costo del material; Ventas sólo consulta', async () => {
    await page.evaluate(() => { guardadas[0].apps[0].art = Object.assign({}, guardadas[0].apps[0].art, { id: cot.apps[0].art.id }); delete guardadas[0].op.pliego; });
    const rol = (r, costos) => page.evaluate(({ r, costos }) => { window.__eq = window.__eq || [equipo, usuarioId]; equipo = [{ id: 'u_x', nombre: 'Prueba', rol: r, veCostos: costos }]; usuarioId = 'u_x'; renderProduccion(); }, { r, costos });
    await rol('produccion', false); assert.equal(await page.evaluate(() => rolActual()), 'produccion'); let x = await bloque().innerText();
    assert.ok(!/\$\s?\d/.test(x), 'hay un precio visible'); assert.ok(!/Costo del material/.test(x)); assert.ok(await page.locator('#proLista [data-pr="png"]').count() === 1);
    await rol('ventas', false); x = await bloque().innerText(); assert.equal(await page.locator('#proLista [data-pr="png"]').count(), 0); assert.match(x, /Sólo Producción y administración/);
    await page.evaluate(() => { [equipo, usuarioId] = window.__eq; renderProduccion(); }); x = await bloque().innerText(); assert.match(x, /Costo del material \(sólo dueño\)[\s\S]*\$/);
  });
  await t('celular: la tarjeta de Producción se parte en pasos desplegables (cerrados al inicio); en escritorio todo se ve como siempre', async () => {
    await page.evaluate(() => { guardadas[0].op.estatus = 'Pendiente'; TEMA.preset = 'papel'; aplicaTema(); renderProduccion(); });
    const vis = (sel) => page.locator(sel).first().isVisible();
    assert.equal(await vis('#proLista .accH'), false); assert.equal(await vis('#proLista .prMat'), true); assert.equal(await vis('#proLista .opChk'), true);
    const alto0 = await page.evaluate(() => document.querySelector('#proLista .op').getBoundingClientRect().height);
    await page.setViewportSize({ width: 390, height: 844 }); await page.evaluate(() => renderProduccion()); await page.waitForTimeout(250);
    assert.deepEqual(await page.locator('#proLista .accH .accT').allInnerTexts(), ['Pedido y artes', 'Material a ocupar', 'Checklist', 'Seguimiento de administración', 'Documentos del pedido', 'Bitácora']);
    for (const sel of ['.opSpec', '.prMat', '.opChk', '.bitacora, .bita, [data-addnota]']) assert.equal(await vis('#proLista ' + sel), false, sel + ' va cerrado');
    const alto = await page.evaluate(() => document.querySelector('#proLista .op').getBoundingClientRect().height);
    assert.ok(alto < alto0 * 0.6, 'cerrada mide ' + Math.round(alto) + ' px (escritorio ' + Math.round(alto0) + ')');
    const res = await page.locator('#proLista .accH .accR').allInnerTexts(); assert.match(res.join('|'), /4 ubicaciones/); assert.match(res.join('|'), /1\.10 m · 48 copias/); assert.match(res.join('|'), /0 de 7/);
    await fotoEl('#proLista .op', 'real-10-produccion-390-cerrada-claro');
    await page.click('#proLista [data-acch$="|mat"]'); assert.equal(await vis('#proLista .prMat'), true); assert.equal(await vis('#proLista .opChk'), false, 'sólo se abre el que tocaste');
    await page.waitForFunction(() => { const c = document.querySelector('canvas[data-prmini]'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) return true; return false; });
    await page.evaluate(() => renderProduccion()); assert.equal(await vis('#proLista .prMat'), true, 'al repintar se queda abierto');
    await fotoEl('#proLista .op', 'real-10-produccion-390-material-abierto-claro');
    await page.click('#proLista [data-acch$="|check"]'); assert.equal(await vis('#proLista .opChk'), true);
    await page.click('#proLista [data-acch$="|check"]'); await page.click('#proLista [data-acch$="|mat"]');
    await page.evaluate(() => { TEMA.preset = 'tecno'; aplicaTema(); renderProduccion(); }); await page.waitForTimeout(250);
    await fotoEl('#proLista .op', 'real-10-produccion-390-cerrada-oscuro');
    await page.click('#proLista [data-acch$="|mat"]'); await page.waitForTimeout(300); await fotoEl('#proLista .op', 'real-10-produccion-390-material-abierto-oscuro'); await page.click('#proLista [data-acch$="|mat"]');
    const w = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth })); assert.ok(w.sw <= w.cw + 1, JSON.stringify(w));
    await page.setViewportSize({ width: 1280, height: 900 }); await page.evaluate(() => { TEMA.preset = 'papel'; aplicaTema(); renderProduccion(); });
    assert.equal(await vis('#proLista .accH'), false); assert.equal(await vis('#proLista .prMat'), true);
  });
  await t('claro, oscuro y 390 px: nada se sale de la pantalla y sin errores de consola', async () => {
    await page.evaluate(async () => { const g = guardadas[0]; const c = NuvoorPliegoDis._x.copia(g, g.armado[0]); const h = await NuvoorPliego._int.calcula(c); await NuvoorPliegoDis._guardaClon(g, c, h); renderProduccion(); });
    await page.waitForTimeout(300);
    await page.evaluate(() => { TEMA.preset = 'tecno'; aplicaTema(); renderProduccion(); }); await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(500);
    const w = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth })); assert.ok(w.sw <= w.cw + 1, JSON.stringify(w));
    await page.setViewportSize({ width: 1280, height: 900 }); await page.waitForTimeout(300);
    await page.evaluate(() => { TEMA.preset = 'papel'; aplicaTema(); });
    assert.deepEqual(errores, [], 'errores de consola: ' + errores.join(' | '));
  });
} finally { if (browser) await browser.close(); server.close(); }
console.log(`\n${ok} pruebas OK`);
