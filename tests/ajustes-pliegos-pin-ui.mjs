/* Ajustes: interruptor del armado por pliegos + el PIN del dueño que se guarda en el servidor.
   Correr:  node tests/ajustes-pliegos-pin-ui.mjs  (PLAYWRIGHT_MODULE y CHROME_EXE si están en otra carpeta; CAPT_DIR para capturas) */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'file:///C:/Users/hp/Claude programas/cotizador heymakers/tmp/categorias/playwright/package/index.mjs');
const CAPT = process.env.CAPT_DIR ? path.resolve(process.env.CAPT_DIR) : null; if (CAPT) fs.mkdirSync(CAPT, { recursive: true });
const dir = path.resolve('tmp/vista-ajustes-pliegos'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
for (const f of fs.readdirSync('public')) { const p = path.join('public', f); if (fs.statSync(p).isFile() && !/\.(apk|aab)$/.test(f)) fs.copyFileSync(p, path.join(dir, f)); }
for (const sub of ['personal', 'img', 'fuentes']) if (fs.existsSync('public/' + sub)) fs.cpSync('public/' + sub, path.join(dir, sub), { recursive: true });
const ARCHIVOS = process.env.SOLO_TALLER ? ['taller.html'] : ['index.html', 'taller.html'];
for (const f of ['index.html', 'taller.html']) {
  let html = fs.readFileSync('public/' + f, 'utf8');
  html = html.replace(/<script\b[^>]*src="(?:https?:\/\/|config\.js|cuenta\.js|diagnostico\.js|suspension\.js)[^"]*"[^>]*><\/script>/g, '').replace(/<link\b[^>]*(?:googleapis|gstatic)\.com[^>]*>/g, '');
  const at = html.lastIndexOf('</body>');
  fs.writeFileSync(path.join(dir, 'vista-' + f), html.slice(0, at) + '<script>window.__arranca&&window.__arranca().then(()=>document.body.classList.remove("sin-sesion"));</script>' + html.slice(at));
}
const MIME = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', png: 'image/png', json: 'application/json', svg: 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const file = path.resolve(dir, '.' + decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!file.startsWith(dir + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (e, b) => { if (e) { res.writeHead(404).end(); return; } res.writeHead(200, { 'Content-Type': MIME[file.split('.').pop()] || 'application/octet-stream' }).end(b); });
});
await new Promise((r) => server.listen(4197, '127.0.0.1', r));
let ok = 0; const t = async (n, f) => { await f(); ok++; console.log('OK   ', n); };
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROME_EXE || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  for (const archivo of ARCHIVOS) {
    console.log('--', archivo);
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.route('**/*', (r) => new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort());
    await ctx.addInitScript(() => { if (!sessionStorage.getItem('yaInicio')) { localStorage.clear(); sessionStorage.setItem('yaInicio', '1'); } localStorage.setItem('cotizador_tour', '1'); });
    const page = await ctx.newPage(), errores = []; page.setDefaultTimeout(15000);
    page.on('pageerror', (e) => errores.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errores.push(m.text()); });
    await page.goto('http://127.0.0.1:4197/vista-' + archivo); await page.waitForFunction(() => typeof guardaPinEquipo === 'function' && typeof cot === 'object');
    await page.addStyleTag({ content: '#arranque,.modal-fondo{display:none!important}' }).catch(() => {});
    const abre = async (tema) => { await page.addStyleTag({ content: '#arranque{display:none!important}' }); await page.evaluate((tema) => { document.querySelectorAll('.modal').forEach((m) => { m.hidden = true; }); window.__rolServidor = null; TEMA.preset = tema; aplicaTema(); document.querySelector('[data-tab="set"]').click(); }, tema); await page.waitForSelector('#lz_set .bnt'); };
    const foto = async (sel, nombre) => { if (!CAPT) return; await page.evaluate(() => { document.querySelectorAll('body *').forEach((e) => { if (getComputedStyle(e).position === 'fixed') e.style.visibility = 'hidden'; }); }); await page.locator(sel).first().screenshot({ path: path.join(CAPT, nombre + '.png') }); await page.evaluate(() => { document.querySelectorAll('body *').forEach((e) => { if (e.style.visibility === 'hidden') e.style.visibility = ''; }); }); };
    const vis = (sel) => page.locator(sel).first().isVisible();

    await t(archivo + ': el armado por pliegos viene siempre prendido y Ajustes ya no tiene interruptor (azulejo ni tarjeta) en celular claro y oscuro', async () => {
      assert.equal(await page.evaluate(() => P.pliegoSilueta), true);
      for (const tema of ['papel', 'tecno']) {
        await abre(tema);
        assert.equal(await page.locator('#lz_set [data-pli-sw], #lz_set [data-bnt="pliegos"], #lz_set [data-seclz="set|pliegos"]').count(), 0, 'sin azulejo');
        assert.equal(await page.locator('[data-set="pliegos"], [data-pli-sw]').count(), 0, 'sin tarjeta');
        assert.equal(await page.evaluate(() => typeof pliegosCambia + typeof renderPliegos), 'undefinedundefined');
        assert.doesNotMatch(await page.locator('#lz_set').innerText(), /Armado por pliegos/);
      }
      const w = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth })); assert.ok(w.sw <= w.cw + 1, JSON.stringify(w));
    });
    await t(archivo + ': aunque alguien lo hubiera apagado o guardado en false, al leer los ajustes vuelve a true', async () => {
      const r = await page.evaluate(() => [pliegoNorm({ pliegoSilueta: false }).pliegoSilueta, pliegoNorm({ pliegoSilueta: false, pliegoElegido: true }).pliegoSilueta, pliegoNorm({}).pliegoSilueta, defaultParams().pliegoSilueta]);
      assert.deepEqual(r, [true, true, true, true]);
    });

    /* ---------- el PIN del dueño ---------- */
    const monta = (modo) => page.evaluate((modo) => {
      /* Servidor de mentiras con el disparador del SQL 46: guarda el hash aparte y devuelve el equipo SIN pin, con pinConfigurado. */
      const nube = { equipo: null, sets: 0 };
      window.__nube = nube;
      DB = {
        doc: () => ({
          async get() { return { exists: !!nube.equipo, error: null, version: null, data: () => ({ equipo: nube.equipo }) }; },
          async set(c) {
            nube.sets++;
            if (modo === 'falla') throw Error('permiso denegado');
            if (modo === 'pierde') return;                                   // dice que sí y no guarda nada
            nube.equipo = c.equipo.map((p) => { const { pin, ...r } = p; return modo === 'sinTrigger' ? p : Object.assign(r, { pinConfigurado: !!(p.pin || (nube.equipo || []).find((x) => x.id === p.id)?.pinConfigurado) }); });
          }
        })
      };
      window.__cargaIncompleta = false; window.__cargaLista = true;
      equipo = [{ id: 'dueno1', nombre: 'Administrador', rol: 'admin', pin: '', activo: true }, { id: 'v1', nombre: 'Ventas', rol: 'ventas', pin: '', activo: true }];
    }, modo);
    await t(archivo + ': con el servidor del SQL 46 el PIN queda guardado y, al recargar (sin «pin», con pinConfigurado), ya no se vuelve a pedir', async () => {
      await monta('sql46');
      assert.equal(await page.evaluate(() => equipo.some((u) => u.rol === 'admin' && tienePinNube(u))), false, 'antes de crearlo sí falta');
      const r = await page.evaluate(async () => { await guardaPinEquipo('dueno1', '4829'); return { nube: __nube.equipo.find((p) => p.id === 'dueno1'), sets: __nube.sets }; });
      assert.equal(r.nube.pin, undefined, 'el servidor no devuelve el PIN'); assert.equal(r.nube.pinConfigurado, true); assert.equal(r.sets, 1);
      // «recargar»: el equipo vuelve del servidor tal cual
      const tras = await page.evaluate(async () => { equipo = (await DB.doc('config/equipo').get()).data().equipo; return { pideOtraVez: !equipo.some((u) => u.rol === 'admin' && u.activo !== false && tienePinNube(u)), tieneClaveLocal: tieneClave(equipo[0]), sinClave: sinClaveCuenta() }; });
      assert.equal(tras.pideOtraVez, false, 'no se vuelve a pedir el PIN'); assert.equal(tras.tieneClaveLocal, false, 'el bloqueo local no se confunde: no hay PIN en claro aquí'); assert.equal(tras.sinClave, 1, 'sólo falta el de Ventas');
    });
    await t(archivo + ': si el servidor rechaza el guardado, NO se dice «PIN guardado» y el PIN no queda a medias', async () => {
      await monta('falla');
      const msg = await page.evaluate(async () => { try { await guardaPinEquipo('dueno1', '4829'); return 'guardó'; } catch (e) { return e.message; } });
      assert.notEqual(msg, 'guardó'); assert.match(msg, /permiso denegado/);
      assert.equal(await page.evaluate(() => equipo[0].pin || ''), '', 'se deshace el PIN local'); assert.equal(await page.evaluate(() => equipo.some((u) => tienePinNube(u))), false);
    });
    await t(archivo + ': si el servidor dice que sí pero no lo guardó, se comprueba y se avisa', async () => {
      await monta('pierde');
      const msg = await page.evaluate(async () => { try { await guardaPinEquipo('dueno1', '4829'); return 'guardó'; } catch (e) { return e.message; } });
      assert.match(msg, /No pude confirmar|no guardó tu PIN/); assert.equal(await page.evaluate(() => equipo[0].pin || ''), '');
    });
    await t(archivo + ': un servidor sin el SQL 46 (devuelve el pin) también funciona; sin base (aparato solo) guarda en el aparato; con carga incompleta no guarda', async () => {
      await monta('sinTrigger'); assert.equal(await page.evaluate(async () => guardaPinEquipo('dueno1', '4829')), true);
      await monta('sql46'); await page.evaluate(() => { window.__cargaIncompleta = ['ajustes']; });
      const m = await page.evaluate(async () => { try { await guardaPinEquipo('dueno1', '4829'); return 'guardó'; } catch (e) { return e.message; } }); assert.match(m, /Todavía no termina de cargar/);
      assert.equal(await page.evaluate(() => equipo[0].pin || ''), '');
      await page.evaluate(() => { DB = null; window.__cargaIncompleta = false; equipo = [{ id: 'dueno1', nombre: 'Administrador', rol: 'admin', pin: '', activo: true }]; });
      assert.equal(await page.evaluate(async () => guardaPinEquipo('dueno1', '4829')), true); assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem(LS + '_equipo'))[0].pin), '4829');
    });
    await t(archivo + ': personal/imprenta.js usa el guardado comprobado y cuenta el PIN que ya está en el servidor', async () => {
      const s = fs.readFileSync('public/personal/imprenta.js', 'utf8');
      assert.ok(s.includes('await guardaPinEquipo(u.id,pin)')); assert.ok(s.includes("u.activo!==false&&tienePinNube(u)")); assert.ok(!/necesita[\s\S]{0,700}tieneClave\(u\)/.test(s.split('async guardar')[0]), 'necesita() ya no depende sólo de u.pin');
      assert.ok(s.includes('guardaEquipo=async function(opc)') && s.includes('return r;'));
    });
    assert.deepEqual(errores, [], 'errores de consola: ' + errores.join(' | '));
    await ctx.close();
  }
  console.log(`\n${ok} pruebas OK`);
} finally { await browser?.close(); server.close(); }
