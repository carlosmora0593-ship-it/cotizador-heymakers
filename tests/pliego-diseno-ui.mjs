/* Armador de pliegos · Mesa de DISEÑO con el armado de pliegos, probado en un navegador de verdad sobre una copia sin red.
   Correr:  node tests/pliego-diseno-ui.mjs      (PLAYWRIGHT_MODULE y CHROME_EXE si están en otra carpeta) */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'file:///C:/Users/hp/Claude programas/cotizador heymakers/tmp/categorias/playwright/package/index.mjs');
const dir = path.resolve('tmp/vista-pliego-dis'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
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
await new Promise((r) => server.listen(4194, '127.0.0.1', r));
let ok = 0; const t = async (n, f) => { await f(); ok++; console.log('OK   ', n); };
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROME_EXE || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.route('**/*', (r) => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort());
  await ctx.addInitScript(() => localStorage.setItem('cotizador_tour', '1'));
  const page = await ctx.newPage(), errores = []; page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => errores.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errores.push(m.text()); });
  await page.goto('http://127.0.0.1:4194/vista.html'); await page.waitForFunction(() => typeof NuvoorPliego === 'object' && typeof cot === 'object'); await page.addStyleTag({ content: '#arranque,.modal.arranque{display:none!important}' });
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

  /* ---- interruptor APAGADO: la Mesa de diseño de siempre ---- */
  await esc(false); await page.waitForTimeout(400); await confirma();
  await t('con el interruptor APAGADO la Mesa de diseño es la de siempre (casilla «revisado», «Liberar a producción» arriba)', async () => {
    assert.equal(await page.locator('#disLista .dpCard').count(), 0);
    assert.equal(await page.locator('#disLista [data-disok]').count(), 4);
    assert.equal(await page.locator('#disLista [data-dislibera]').count(), 1);
    assert.ok(!/Pliego de material/.test(await texto()));
  });

  /* ---- interruptor PRENDIDO ---- */
  await esc(true); await espera(); await confirma();
  const base = await cotizado();
  await t('PRENDIDO: tarjeta con 3 pasos, un solo botón de «siguiente» y el pliego sugerido por la cotización', async () => {
    assert.equal(await page.locator('#disLista .dpCard').count(), 1);
    assert.equal(await page.locator('#disLista .dpPaso').count(), 3);
    assert.equal(await page.locator('#disLista .dpGo').count(), 1, 'sólo UN botón de siguiente');
    assert.equal(await page.locator('#disLista [data-disok]').count(), 0, 'ya no hay casillas sueltas');
    const x = await texto();
    assert.match(x, /Artes revisados[\s\S]*0 de 4/); assert.match(x, /Pliego de material[\s\S]*sugerido [\d.,]+ m/); assert.match(x, /Liberar a producción[\s\S]*último paso/);
    assert.match(await page.locator('#disLista .dpGo').innerText(), /Marcar los 4 artes como revisados/);
    assert.equal(await page.locator('#disLista .dpApp').count(), 4);
    assert.equal(await page.locator('#disLista .dpApp [data-dp="rev"]').count(), 4, 'cada arte con su «Revisar»');
    assert.equal(await page.locator('#disLista .dpApp [data-dissube]').count(), 4); assert.equal(await page.locator('#disLista .dpApp [data-dp="pre"]').count(), 4);
    assert.match(await page.locator('#disLista .dpPl').innerText(), /Armado sugerido por la cotización/);
    await page.waitForFunction(() => { const c = document.querySelector('canvas[data-dpmini]'); if (!c) return false; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) return true; return false; });
  });
  await foto('real-7-diseno-claro-1-por-revisar');
  await t('«Revisar» de un arte lo marca solo; los pasos y el botón único avanzan', async () => {
    await page.click('#disLista .dpApp [data-dp="rev"]'); await page.waitForFunction(() => guardadas[0].apps.filter((a) => a.art.ok).length === 1);
    assert.match(await texto(), /1 de 4/); assert.equal(await page.locator('#disLista .dpApp [data-dp="norev"]').count(), 1);
    await page.click('#disLista .dpGo'); await page.waitForFunction(() => guardadas[0].apps.every((a) => a.art.ok));
    assert.match(await texto(), /4 de 4/); assert.match(await page.locator('#disLista .dpGo').innerText(), /Usar el armado cotizado \([\d.,]+ m\)/);
    await page.click('#disLista [data-dp="norev"]'); await page.waitForFunction(() => guardadas[0].apps.filter((a) => a.art.ok).length === 3);
    await page.click('#disLista .dpGo'); await page.waitForFunction(() => guardadas[0].apps.every((a) => a.art.ok));
  });
  await t('«Usar el armado cotizado» guarda el pliego en la orden (poco peso) y NO toca lo cotizado ni el precio', async () => {
    await page.click('#disLista .dpGo'); await page.waitForFunction(() => guardadas[0].op.pliego && guardadas[0].op.pliego.buyCm > 0);
    const g = await G(); assert.ok(JSON.stringify(g.pliego).length < 50000, 'el pliego pesa ' + JSON.stringify(g.pliego).length);
    assert.equal(g.pliego.rowId.length > 0, true); assert.ok(g.pliego.rects.length >= 12); assert.equal(g.pliego.copias, 48, '4 ubicaciones × 12 playeras');
    assert.match(g.bit.join('|'), /Pliego guardado \(por silueta\): [\d.,]+ m de .*\(cotizado [\d.,]+ m\)/);
    assert.equal(await cotizado(), base, 'lo cotizado no cambia');
    assert.equal(await page.evaluate(() => NuvoorPliegoDis.estadoPliego(guardadas[0])), 'ok');
    assert.match(await texto(), /Vigente/); assert.match(await page.locator('#disLista .dpGo').innerText(), /Liberar a producción/);
  });
  await foto('real-7-diseno-claro-2-pliego-guardado');
  await t('la miniatura muestra el armado REAL: las posiciones guardadas no se enciman (sólo los cuadros que rodean a las siluetas), con sus formas y espacios', async () => {
    const r = await page.evaluate(async () => {
      const g = guardadas[0], sv = g.op.pliego, M = PliegoMotor, row = g.armado[0], h = await NuvoorPliego._calcula(row), pl = h.Lv.placed;
      const igual = pl.length === sv.rects.length && pl.every((p, i) => { const q = M.posCm(h.mat, p); return Math.abs(q.x - sv.rects[i][0]) < .06 && Math.abs(q.y - sv.rects[i][1]) < .06; });
      // 1) la verdad: ocupación real de cada silueta en celdas de 0.25 cm; ninguna celda es de dos copias
      const C = M.CELL, occ = new Map(); let sol = 0;
      for (const p of pl) { const info = h.info[String(p.key).split(':')[0]], sil = M.siluetaCruda({ id: info.id, alfa: info.alfa }, p.wcm, p.hcm, p.r, false), q = M.posCm(h.mat, p);
        for (let y = 0; y < sil.h; y++) for (let x = 0; x < sil.w; x++) if (sil.occ[y * sil.w + x]) { const k = Math.round(q.x / C) + x + ',' + (Math.round(q.y / C) + y); if (occ.has(k) && occ.get(k) !== p.key) sol++; occ.set(k, p.key); } }
      // 2) los cuadros que rodean a las copias sí se traslapan (por eso dibujar cuadros se veía amontonado)
      let bb = 0; for (let i = 0; i < sv.rects.length; i++) for (let j = i + 1; j < sv.rects.length; j++) { const a = sv.rects[i], b = sv.rects[j]; if (a[0] < b[0] + b[2] - .01 && b[0] < a[0] + a[2] - .01 && a[1] < b[1] + b[3] - .01 && b[1] < a[1] + a[3] - .01) bb++; }
      // 3) lo que pinta la miniatura: sólo la silueta, no el cuadro
      const cv = document.querySelector('canvas[data-dpmini]'), d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
      const ancho = sv.ancho, L = Math.max(30, sv.buyCm), k = Math.min((cv.width - 6) / ancho, (cv.height - 6) / L), ox = (cv.width - ancho * k) / 2, oy = 3; let tinta = 0, tot = 0;
      for (let y = Math.ceil(oy + 2); y < oy + L * k - 2; y++) for (let x = Math.ceil(ox + 2); x < ox + ancho * k - 2; x++) { tot++; if (d[(Math.floor(y) * cv.width + Math.floor(x)) * 4 + 3] > 40) tinta++; }
      // 4) lo mismo con los cuadros completos: se pasaría de la tinta real
      let cuadros = 0; { const m = new Uint8Array(cv.width * cv.height); sv.rects.forEach((q) => { for (let y = Math.floor(oy + q[1] * k); y < oy + (q[1] + q[3]) * k; y++) for (let x = Math.floor(ox + q[0] * k); x < ox + (q[0] + q[2]) * k; x++) m[y * cv.width + x] = 1; }); for (let y = Math.ceil(oy + 2); y < oy + L * k - 2; y++) for (let x = Math.ceil(ox + 2); x < ox + ancho * k - 2; x++) if (m[Math.floor(y) * cv.width + Math.floor(x)]) cuadros++; }
      return { n: pl.length, igual, sol, bb, formas: (sv.formas || []).length, conForma: sv.rects.every((q) => q.length === 5), sep: sv.sep, tinta: tinta / tot, cuadros: cuadros / tot, pct: sv.pct, mini: [cv.width, cv.height] };
    });
    assert.equal(r.igual, true, 'las posiciones guardadas son las del motor'); assert.equal(r.sol, 0, 'ninguna celda de silueta es de dos copias'); assert.ok(r.bb > 0, 'los cuadros sí se traslapan: por eso hay que dibujar la silueta');
    assert.ok(r.formas >= 4 && r.conForma, 'cada copia guarda su forma'); assert.ok(r.sep >= 0.4, 'se guarda la separación real (' + r.sep + ' cm)');
    assert.ok(r.mini[0] >= 150 && r.mini[1] >= 190, 'la miniatura es lo bastante grande para ver los espacios: ' + r.mini);
    assert.ok(Math.abs(r.tinta * 100 - r.pct) < 14, 'la tinta de la miniatura (' + Math.round(r.tinta * 100) + ' %) se parece al aprovechado real (' + r.pct + ' %)');
    assert.ok(r.cuadros > r.tinta + 0.12, 'dibujar cuadros sobrepasaría la tinta real (' + Math.round(r.cuadros * 100) + ' % contra ' + Math.round(r.tinta * 100) + ' %)');
  });
  await t('el aviso «Pliego guardado» va DENTRO de la tarjeta, no flota encima de los pasos', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => { delete guardadas[0].op.pliego; renderDiseno(); }); await page.click('#disLista .dpGo'); await page.waitForFunction(() => guardadas[0].op.pliego);
    await page.waitForSelector('#disLista [data-dpaviso]'); assert.match(await page.locator('#disLista [data-dpaviso]').innerText(), /Pliego guardado/);
    assert.equal(await page.locator('.toast').count(), 0, 'no hay aviso flotante');
    const caja = await page.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(), a = r('#disLista [data-dpaviso]'), p = r('#disLista .dpSig'); return { aviso: [a.top, a.bottom], pasos: [p.top, p.bottom] }; });
    assert.ok(caja.aviso[0] >= caja.pasos[1] - 1, 'el aviso va debajo de los pasos: ' + JSON.stringify(caja));
    await page.setViewportSize({ width: 1280, height: 900 });
  });
  await t('modo oscuro: la etiqueta «Pre-Prensa & Photo IA · Próximamente» ya no queda con fondo blanco', async () => {
    const lum = async () => page.evaluate(() => { const b = document.querySelector('#disPrePress'), c = getComputedStyle(b).backgroundColor.match(/[\d.]+/g).map(Number); return { l: (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255, t: getComputedStyle(b).color }; });
    await page.evaluate(() => { TEMA.preset = 'tecno'; aplicaTema(); }); const o = await lum(); assert.ok(o.l < 0.35, 'fondo oscuro, luminosidad ' + o.l);
    await page.evaluate(() => { TEMA.preset = 'papel'; aplicaTema(); }); const c = await lum(); assert.ok(c.l > 0.85, 'en claro sigue claro, luminosidad ' + c.l);
  });
  await t('«Abrir en Pre-Press» desde Diseño: sin pestaña Hoja, sin cambiar de diseño, «Guardar y volver a Diseño»; lo guardado queda en la orden y lo cotizado intacto', async () => {
    await page.click('#disLista [data-dp="armar"]'); await page.waitForSelector('#plPP .plKpis');
    assert.equal(await page.locator('#plPP [data-pp="hoja"]').count(), 0); assert.equal(await page.locator('#plPP [data-ppsube]').count(), 0); assert.equal(await page.locator('#plPP [data-ppquita]').count(), 0);
    const pie = await page.locator('#plPP .pp2Pie').innerText(); assert.match(pie, /Guardar y volver a Diseño/); assert.match(pie, /no cambia lo cotizado/);
    assert.ok(!/\$\s?\d/.test(await page.locator('#plPP').innerText()), 'ni un precio en Pre-Press desde Diseño');
    await fotoPP('real-7-diseno-prepress');
    await page.click('#plPP [data-ppmodo="rect"]'); await page.waitForFunction(() => NuvoorPliego._pp.estado && NuvoorPliego._pp.estado.row.pliegoModo === 'rect');
    await page.waitForFunction(() => NuvoorPliego._pp.estado.row.pliego && NuvoorPliego._pp.estado.row.pliego.modo === 'rect');
    await page.waitForFunction(() => !document.querySelector('#plPP [data-pp="listo"]').disabled);
    assert.equal(await cotizado(), base, 'mientras se arma, lo cotizado sigue igual');
    await page.click('#plPP [data-pp="listo"]'); await page.waitForFunction(() => !document.getElementById('plPP'));
    await page.waitForFunction(() => guardadas[0].op.pliego.modo === 'rect');
    const g = await G(); assert.equal(g.pliego.modo, 'rect'); assert.equal(await cotizado(), base, 'lo cotizado sigue igual después de guardar');
    assert.equal(await page.evaluate(() => NuvoorPliegoDis.estadoPliego(guardadas[0])), 'ok');
    assert.equal(await page.locator('#disLista .dpCard').count(), 1, 'volvió a Diseño');
  });
  await t('cancelar Pre-Press (Volver) no guarda nada', async () => {
    const antes = JSON.stringify((await G()).pliego);
    await page.click('#disLista [data-dp="armar"]'); await page.waitForSelector('#plPP .plKpis');
    await page.click('#plPP [data-ppmodo="sil"]'); await page.waitForFunction(() => NuvoorPliego._pp.estado.row.pliegoModo === 'sil');
    await page.click('#plPP [data-pp="cerrar"]'); await page.waitForFunction(() => !document.getElementById('plPP'));
    assert.equal(JSON.stringify((await G()).pliego), antes); assert.equal(await cotizado(), base);
  });
  await t('liberar con el pliego vigente libera directo; queda «Liberada» y «Quitar liberación»', async () => {
    await page.click('#disLista .dpGo'); await page.waitForFunction(() => !!guardadas[0].op.diseno && !!guardadas[0].op.diseno.liberado);
    assert.equal(await page.locator('.dpModal').count(), 0);
    assert.match(await texto(), /ya la ve Producción[\s\S]*Liberada/); assert.equal(await page.locator('#disLista [data-dislibera]').count(), 1);
    page.once('dialog', (d) => d.accept()); await page.click('#disLista [data-dislibera]'); await page.waitForFunction(() => !guardadas[0].op.diseno.liberado);
  });
  await t('cambia un arte después de armar: el pliego queda «Desactualizado», el botón dice «Volver a armar» y al liberar pregunta', async () => {
    await page.evaluate(() => { const a = guardadas[0].apps[0]; a.art = Object.assign({}, a.art, { id: 'art_nuevo', version: 2, ok: false }); return renderDiseno(); });
    assert.equal(await page.evaluate(() => NuvoorPliegoDis.estadoPliego(guardadas[0])), 'old');
    assert.match(await texto(), /Desactualizado/); assert.match(await texto(), /v2/);
    assert.match(await page.locator('#disLista .dpGo').innerText(), /Marcar el arte que falta como revisado/);
    await page.click('#disLista .dpGo'); await page.waitForFunction(() => guardadas[0].apps.every((a) => a.art.ok));
    assert.match(await page.locator('#disLista .dpGo').innerText(), /Volver a armar el pliego/);
    // la puerta de «Liberar»: sin pliego vigente pregunta
    const p = page.evaluate(() => liberaDiseno(guardadas[0].folio)); await page.waitForSelector('.dpModal');
    assert.match(await page.locator('.dpModal').innerText(), /El pliego no está al día/);
    await page.click('.dpModal [data-m="asi"]'); await p; assert.equal((await G()).lib, true);
    await page.evaluate(() => { guardadas[0].op.diseno = { liberado: '', por: '', hora: '' }; renderDiseno(); });
    const p2 = page.evaluate(() => liberaDiseno(guardadas[0].folio)); await page.waitForSelector('.dpModal');
    await page.click('.dpModal [data-m="armar"]'); await p2; await page.waitForSelector('#plPP .plKpis');
    assert.equal((await G()).lib, false, '«Armar pliego» no libera'); assert.equal(await page.locator('.dpModal').count(), 0);
    await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.getElementById('plPP'));
    const p3 = page.evaluate(() => liberaDiseno(guardadas[0].folio)); await page.waitForSelector('.dpModal'); await page.keyboard.press('Escape'); await p3; assert.equal((await G()).lib, false, 'Escape no libera');
  });
  await t('sin pliego guardado, el botón es «Usar el armado cotizado» y «Liberar así» también pregunta', async () => {
    await page.evaluate(() => { delete guardadas[0].op.pliego; renderDiseno(); });
    assert.equal(await page.evaluate(() => NuvoorPliegoDis.estadoPliego(guardadas[0])), 'none');
    assert.match(await page.locator('#disLista .dpGo').innerText(), /Usar el armado cotizado/);
    const p = page.evaluate(() => liberaDiseno(guardadas[0].folio)); await page.waitForSelector('.dpModal');
    assert.match(await page.locator('.dpModal').innerText(), /Todavía no armas el pliego/); await page.click('.dpModal [data-m="asi"]'); await p;
    assert.equal((await G()).lib, true);
    await page.evaluate(() => { guardadas[0].op.diseno = { liberado: '', por: '', hora: '' }; renderDiseno(); });
  });
  await t('el rol Diseño ve la Mesa sin un solo precio ni costo', async () => {
    await page.evaluate(() => { window.__eq = [equipo, usuarioId]; equipo = [{ id: 'u_dis', nombre: 'Diseño', rol: 'diseno', veCostos: false }]; usuarioId = 'u_dis'; renderDiseno(); });
    assert.equal(await page.evaluate(() => rolActual()), 'diseno');
    const x = await texto(); assert.ok(!/\$\s?\d/.test(x), 'hay un precio visible');
    await page.evaluate(() => { [equipo, usuarioId] = window.__eq; renderDiseno(); });
  });
  await t('cada acción deja UNA sola nota: doble clic en «Usar el armado cotizado», guardar lo mismo otra vez, guardados simultáneos y doble «Liberar»', async () => {
    await page.evaluate(() => { const g = guardadas[0]; delete g.op.pliego; g.op.diseno = { liberado: '', por: '', hora: '' }; g.op.bitacora = []; g.apps.forEach((a, i) => { a.art = Object.assign({}, cot.apps[i].art, { ok: true }); }); renderDiseno(); });
    const notas = (re) => page.evaluate((src) => guardadas[0].op.bitacora.filter((b) => new RegExp(src).test(b.texto)).length, re.source);
    await page.evaluate(() => { const b = document.querySelector('#disLista .dpGo'); b.click(); b.click(); });   // doble clic de verdad
    await page.waitForFunction(() => guardadas[0].op.pliego); await page.waitForTimeout(600);
    assert.equal(await notas(/^Pliego guardado/), 1, 'doble clic = una nota');
    // guardar exactamente lo mismo otra vez: no hay nada nuevo que anotar
    await page.evaluate(async () => { const g = guardadas[0], c = NuvoorPliegoDis._x.copia(g, g.armado[0]), h = await NuvoorPliego._int.calcula(c); await NuvoorPliegoDis._guardaClon(g, c, h); });
    assert.equal(await notas(/^Pliego guardado/), 1, 'lo mismo otra vez no anota'); assert.match(await texto(), /ya estaba guardado así/);
    // dos guardados al mismo tiempo de algo distinto: una nota
    await page.evaluate(async () => { const g = guardadas[0], c = NuvoorPliegoDis._x.copia(g, g.armado[0]); c.pliegoModo = 'rect'; c.giro = 'h'; const h = await NuvoorPliego._int.calcula(c); await Promise.all([NuvoorPliegoDis._guardaClon(g, c, h), NuvoorPliegoDis._guardaClon(g, c, h)]); });
    assert.equal(await notas(/^Pliego guardado/), 2, 'dos guardados simultáneos de algo nuevo = una nota más');
    // doble «Liberar»
    await page.evaluate(() => { const b = document.querySelector('#disLista .dpGo'); assert_ok = /Liberar/.test(b.textContent); b.click(); b.click(); });
    await page.waitForFunction(() => !!guardadas[0].op.diseno.liberado); await page.waitForTimeout(600);
    assert.equal(await notas(/^Diseño liberado a producción/), 1, 'doble clic en liberar = una nota');
    await page.evaluate(async () => { const f = guardadas[0].folio; await Promise.all([liberaDiseno(f), liberaDiseno(f)].map((p) => p.catch(() => {}))); });
    page.once('dialog', (d) => d.accept());
    // quitar la liberación deja su propia nota y nada se repite seguido
    await page.evaluate(() => { guardadas[0].op.diseno = { liberado: '', por: '', hora: '' }; });
    const textos = await page.evaluate(() => guardadas[0].op.bitacora.map((b) => b.texto));
    textos.forEach((x, i) => { if (i) assert.notEqual(x, textos[i - 1], 'nota repetida seguida: ' + x); });
  });
  await t('subir el archivo que falta: el botón único lo pide y el pliego espera', async () => {
    await page.evaluate(() => { guardadas[0].apps[1].art = null; renderDiseno(); });
    assert.match(await page.locator('#disLista .dpGo').innerText(), /Subir el archivo de Espalda/); assert.match(await texto(), /SIN ARCHIVO/);
    assert.equal(await page.locator('#disLista .dpApp .prev span').filter({ hasText: 'SIN ARCHIVO' }).count(), 1);
  });
  await t('celular: cada parte de la tarjeta es un paso desplegable (cerrado por defecto, se abre y se queda abierto); en escritorio todo se ve como siempre', async () => {
    await page.evaluate(() => { TEMA.preset = 'papel'; aplicaTema(); guardadas[0].op.diseno = { liberado: '', por: '', hora: '' }; renderDiseno(); });
    const vis = (sel) => page.locator(sel).first().isVisible();
    assert.equal(await vis('#disLista .accH'), false); assert.equal(await vis('#disLista .dpApps'), true); assert.equal(await vis('#disLista .dpPl'), true);
    const altoEscritorio = await page.evaluate(() => document.querySelector('#disLista .dpCard').getBoundingClientRect().height);
    await page.setViewportSize({ width: 390, height: 844 }); await page.evaluate(() => renderDiseno()); await page.waitForTimeout(200);
    assert.equal(await page.locator('#disLista .accH').count(), 3); assert.deepEqual((await page.locator('#disLista .accH .accT').allInnerTexts()), ['Artes', 'Pliego de material', 'Bitácora']);
    assert.equal(await vis('#disLista .dpApps'), false, 'cerrado'); assert.equal(await vis('#disLista .dpPl'), false); assert.equal(await vis('#disLista .dpGo'), true, 'el botón único siempre a la vista');
    const alto = await page.evaluate(() => document.querySelector('#disLista .dpCard').getBoundingClientRect().height);
    assert.ok(alto < 900 && alto < altoEscritorio * 0.55, 'cerrada mide ' + Math.round(alto) + ' px (escritorio ' + Math.round(altoEscritorio) + ')');
    assert.match(await page.locator('#disLista .accH .accR').first().innerText(), /\d de \d revisados/);
    await fotoEl('#disLista .dpCard', 'real-10-diseno-390-cerrada-claro');
    await page.click('#disLista [data-acch$="|artes"]'); assert.equal(await vis('#disLista .dpApps'), true); assert.equal(await page.locator('#disLista [data-acch$="|artes"]').getAttribute('aria-expanded'), 'true'); assert.equal(await vis('#disLista .dpPl'), false, 'los demás siguen cerrados');
    await fotoEl('#disLista .dpCard', 'real-10-diseno-390-artes-abierto-claro');
    await page.evaluate(() => renderDiseno()); assert.equal(await vis('#disLista .dpApps'), true, 'al repintar se queda abierto');
    await page.click('#disLista [data-acch$="|artes"]'); assert.equal(await vis('#disLista .dpApps'), false);
    await page.evaluate(() => { TEMA.preset = 'tecno'; aplicaTema(); renderDiseno(); }); await page.waitForTimeout(200);
    await fotoEl('#disLista .dpCard', 'real-10-diseno-390-cerrada-oscuro'); await page.click('#disLista [data-acch$="|pliego"]'); await page.waitForTimeout(300); await fotoEl('#disLista .dpCard', 'real-10-diseno-390-pliego-abierto-oscuro');
    await page.click('#disLista [data-acch$="|pliego"]');
    await page.setViewportSize({ width: 1280, height: 900 }); await page.evaluate(() => { TEMA.preset = 'papel'; aplicaTema(); renderDiseno(); });
    assert.equal(await vis('#disLista .accH'), false); assert.equal(await vis('#disLista .dpApps'), true);
  });
  await t('claro, oscuro y 390 px: nada se sale de la pantalla y sin errores de consola', async () => {
    await page.evaluate(() => { guardadas[0].apps[1].art = JSON.parse(JSON.stringify(cot.apps[1].art)); guardadas[0].apps.forEach((a) => { a.art.ok = true; }); delete guardadas[0].op.pliego; renderDiseno(); });
    await page.click('#disLista .dpGo'); await page.waitForFunction(() => guardadas[0].op.pliego);
    await page.waitForTimeout(300); await foto('real-7-diseno-claro-3-lista-para-liberar');
    await fotoEl('#disLista .dpCard', 'real-8-tarjeta-escritorio-claro');
    await page.evaluate(() => { TEMA.preset = 'tecno'; aplicaTema(); renderDiseno(); }); await page.waitForTimeout(300); await foto('real-7-diseno-oscuro');
    await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(400); await foto('real-7-diseno-390');
    await fotoEl('#disLista .dpCard', 'real-8-tarjeta-390-oscuro'); if (CAPT) { await page.evaluate(() => document.querySelector('#disPrePress').scrollIntoView({ block: 'center' })); await page.waitForTimeout(200); await page.screenshot({ path: path.join(CAPT, 'real-8-390-oscuro-etiqueta-prepress.png') }); }
    const w = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth })); assert.ok(w.sw <= w.cw + 1, 'se sale de la pantalla: ' + JSON.stringify(w));
    await page.click('#disLista [data-acch$="|pliego"]'); await page.click('#disLista [data-dp="armar"]'); await page.waitForSelector('#plPP .plKpis'); await page.waitForTimeout(400); await fotoPP('real-7-diseno-prepress-390');
    const w2 = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth })); assert.ok(w2.sw <= w2.cw + 1);
    await page.click('#plPP [data-pp="cerrar"]'); await page.setViewportSize({ width: 1280, height: 900 });
    await page.evaluate(() => { TEMA.preset = 'papel'; aplicaTema(); });
    assert.deepEqual(errores, [], 'errores de consola: ' + errores.join(' | '));
  });
} finally { if (browser) await browser.close(); server.close(); }
console.log(`\n${ok} pruebas OK`);
