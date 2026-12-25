/* Nexus como producto aparte (SQL 75) · la página de Nexus y el panel del Lab con jsdom, sin red.
   Correr:  JSDOM_MODULE=/ruta/a/jsdom node tests/nexus-producto-ui.mjs
   Datos de ejemplo inventados. */
import fs from 'node:fs'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const require = createRequire(import.meta.url);
const { JSDOM } = require(process.env.JSDOM_MODULE || 'jsdom');
let ok = 0; const t = async (n, f) => { await f(); ok++; console.log('OK   ', n); };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
async function hasta(fn, ms = 3000) { const t0 = Date.now(); for (;;) { const v = fn(); if (v) return v; if (Date.now() - t0 > ms) throw Error('No llegó: ' + fn); await espera(15); } }
const R = require('../public/ia/respuestas.js');

function monta(query = '?demo=1', antes) {
  const dom = new JSDOM('<!doctype html><body><div id="nexus"></div></body>', { runScripts: 'outside-only', url: 'https://qa.invalid/ia/' + query, pretendToBeVisual: true });
  const w = dom.window;
  if (antes) antes(w);
  for (const f of ['ajustes.js', 'respuestas.js', 'nexus.js']) w.eval(fs.readFileSync('public/ia/' + f, 'utf8'));
  const $ = (s) => w.document.querySelector(s), $$ = (s) => [...w.document.querySelectorAll(s)];
  const clic = (s) => { const el = typeof s === 'string' ? $(s) : s; assert.ok(el, 'falta ' + s); el.dispatchEvent(new w.MouseEvent('click', { bubbles: true })); };
  const envia = (s) => $(s).dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  return { w, $, $$, clic, envia, texto: () => w.document.body.textContent };
}

await t('contesta sin IA desde la base y deja a la IA lo que no sabe', async () => {
  const P = [
    { tipo: 'producto', titulo: 'Stand 3x3', detalle: 'Incluye mesa.', precio: 18000, claves: '' },
    { tipo: 'respuesta', titulo: '¿Hay estacionamiento?', detalle: 'Sí, en la puerta 2.', claves: 'estacionar coche' },
    { tipo: 'fecha', titulo: 'Expo Hogar', detalle: '12 de marzo' },
    { tipo: 'saludo', titulo: 'Saludo', detalle: '¡Hola! ¿Qué te gustaría saber?', claves: 'Tamaño|Fecha|Precio|Otro' }];
  let r = R.responde('Hola, quiero más información', P);
  assert.equal(r.tipo, 'sin_ia'); assert.equal(r.filtro, true); assert.deepEqual(r.botones, ['Tamaño', 'Fecha', 'Precio']);
  r = R.responde('¿Cuánto cuesta el stand de 3 x 3?', P); assert.equal(r.tipo, 'sin_ia'); assert.match(r.texto, /\$18,000 \+ IVA/);
  r = R.responde('¿dónde me puedo estacionar?', P); assert.equal(r.texto, 'Sí, en la puerta 2.');
  r = R.responde('¿Cuándo es?', P); assert.match(r.texto, /Expo Hogar: 12 de marzo/);
  assert.equal(R.responde('¿Hacen descuento a escuelas?', P).tipo, 'ia');
  assert.equal(R.responde('', P).tipo, 'ia');
  assert.equal(R.responde('quiero info', P.filter((p) => p.tipo !== 'saludo')).tipo, 'ia');
  // Una pieza apagada no contesta.
  assert.equal(R.responde('¿hay estacionamiento?', P.map((p) => Object.assign({}, p, { activo: p.tipo !== 'respuesta' }))).tipo, 'ia');
});

await t('el nombre del agente sale de ajustes.js', async () => {
  const m = monta();
  await hasta(() => m.$('main'));
  assert.equal(m.w.document.title, 'Nuvoor CRM');
  // El logo de Carlos va dentro del recuadro animado, ligero y con versión quieta.
  assert.equal(m.$('.lado .orb img').getAttribute('src'), 'img/nuvoor-ia.webp');
  assert.equal(m.$('.lado .orb source').getAttribute('srcset'), 'img/nuvoor-ia-quieto.webp');
  assert.ok(fs.statSync('public/ia/img/nuvoor-ia.webp').size < 200 * 1024, 'el logo animado debe pesar menos de 200 KB');
  // Con el nombre cambiado en ajustes.js, toda la página dice el nuevo nombre.
  const dom = new JSDOM('<!doctype html><body><div id="nexus"></div></body>', { runScripts: 'outside-only', url: 'https://qa.invalid/ia/?demo=1' });
  dom.window.eval(fs.readFileSync('public/ia/ajustes.js', 'utf8') + ';window.NEXUS_AJUSTES.NOMBRE="Torio";window.NEXUS_AJUSTES.ASISTENTE="Tori";window.NEXUS_AJUSTES.SIGLAS="to";');
  dom.window.eval(fs.readFileSync('public/ia/respuestas.js', 'utf8')); dom.window.eval(fs.readFileSync('public/ia/nexus.js', 'utf8'));
  await hasta(() => dom.window.document.querySelector('main'));
  assert.equal(dom.window.document.title, 'Torio');
  assert.match(dom.window.document.body.textContent, /Tori contesta sola/);
  assert.doesNotMatch(dom.window.document.body.textContent, /Nuvoor IA|Nuvoor CRM|Nexus/);
});

await t('bandeja: probar como cliente', async () => {
  const m = monta(); await hasta(() => m.$('button[data-sub="probar"]')); m.clic('button[data-sub="probar"]'); await hasta(() => m.$('form[data-f="prueba"]'));
  m.$('form[data-f="prueba"] input').value = 'quiero más información'; m.envia('form[data-f="prueba"]');
  await hasta(() => m.$$('.burb.nexo').length === 1);
  assert.match(m.texto(), /no cuenta en tu límite/); assert.equal(m.$$('.burb.nexo .botones span').length, 3);
  m.$('form[data-f="prueba"] input').value = '¿hacen descuento a escuelas?'; m.envia('form[data-f="prueba"]');
  await hasta(() => m.$('.burb.ia')); assert.match(m.texto(), /No está en tu base/);
  m.clic('button[data-a="limpia"]'); await hasta(() => !m.$('.burb'));
});

await t('Mi negocio: agregar, cambiar y borrar piezas', async () => {
  const m = monta(); await hasta(() => m.$('main'));
  m.clic('button[data-v="negocio"]'); await hasta(() => m.$('.rejilla'));
  const antes = m.$$('.pieza').length; assert.ok(antes > 10);
  m.clic('button[data-t="respuesta"]'); m.clic('button[data-a="nueva"]');
  assert.equal(m.$('form[data-f="pieza"] select').value, 'respuesta');
  assert.ok(!m.$('form[data-f="pieza"] input[name="precio"]'), 'una respuesta no lleva precio');
  m.$('form[data-f="pieza"] input[name="titulo"]').value = '¿Hay baños?';
  m.$('form[data-f="pieza"] textarea').value = 'Sí, en cada pasillo.';
  m.$('form[data-f="pieza"] input[name="claves"]').value = 'baño baños';
  m.envia('form[data-f="pieza"]'); await hasta(() => /Listo, la guardé/.test(m.texto()));
  assert.ok(m.$$('.pieza').some((p) => /¿Hay baños\?/.test(p.textContent)));
  // Ya contesta la pregunta nueva sin IA.
  m.clic('button[data-v="bandeja"]'); await hasta(() => m.$('button[data-sub="probar"]')); m.clic('button[data-sub="probar"]'); await hasta(() => m.$('form[data-f="prueba"]'));
  m.$('form[data-f="prueba"] input').value = '¿hay baños?'; m.envia('form[data-f="prueba"]');
  await hasta(() => /Sí, en cada pasillo/.test(m.texto()));
  // Cambiar el tipo en el formulario muestra el precio.
  m.clic('button[data-v="negocio"]'); m.clic('button[data-a="nueva"]');
  const sel = m.$('form[data-f="pieza"] select'); sel.value = 'servicio'; sel.dispatchEvent(new m.w.Event('change', { bubbles: true }));
  await hasta(() => m.$('form[data-f="pieza"] input[name="precio"]'));
  m.clic('button[data-a="cancela"]');
  m.clic('button[data-t="todo"]');
  const n = m.$$('.pieza').length; m.clic(m.$$('button[data-a="borra"]')[0]);
  await hasta(() => m.$$('.pieza').length === n - 1);
});

await t('plan: medidor y paquetes sólo desde 90%', async () => {
  const m = monta(); await hasta(() => m.$('main'));
  m.clic('button[data-v="plan"]'); await hasta(() => m.$('.barra'));
  assert.match(m.texto(), /40% usado/); assert.ok(!m.$('.paquete'), 'antes de 90% no hay paquetes');
  assert.match(m.texto(), /Al llegar a 90% te ofrecemos pláticas extra/);
  assert.match(m.texto(), /\$899 al mes \+ IVA/); assert.match(m.texto(), /\$2,500 al mes \+ IVA/); assert.match(m.texto(), /\$250 por usuario extra/);
  m.clic('button[data-u="1"]'); await hasta(() => m.$('.paquete'));
  assert.deepEqual(m.$$('.paquete').map((p) => [...p.children].map((c) => c.textContent).join(' ')), ['100 pláticas $49', '300 pláticas $129', '1,000 pláticas $399']);
  assert.match(m.texto(), /Duran 12 meses/);
  m.clic(m.$$('.paquete')[1]); await hasta(() => /se activan cuando lancemos/.test(m.texto()));
  m.clic('button[data-u="2"]'); await hasta(() => /100% usado/.test(m.texto()));
  assert.match(m.$('.barra i').getAttribute('style'), /rojo/);
});

await t('el equipo no ve Canales y plan ni cambia la base', async () => {
  const m = monta('?demo=1&rol=equipo'); await hasta(() => m.$('main'));
  assert.ok(!m.$('button[data-v="plan"]'));
  m.clic('button[data-v="negocio"]'); await hasta(() => m.$('.rejilla'));
  assert.ok(!m.$('button[data-a="nueva"]') && !m.$('button[data-a="borra"]'));
  assert.match(m.texto(), /Sólo el dueño cambia la base/);
});

function falsoSB(resp) {
  return (w) => {
    w.CONFIG = { SUPABASE_URL: 'https://qa.invalid', SUPABASE_ANON_KEY: 'x' };
    w.supabase = { createClient: () => ({
      auth: { getSession: async () => ({ data: { session: resp.sesion || null } }),
              signInWithPassword: async ({ email }) => (email === 'ana@qa.invalid' ? { data: { session: { user: {} } } } : { error: { message: 'Invalid login' } }),
              signOut: async () => ({}) },
      rpc: async (n) => (resp[n] instanceof Error ? { error: resp[n] } : { data: typeof resp[n] === 'function' ? resp[n]() : resp[n] }) }) };
  };
}

await t('sin sesión pide entrar; un correo sin acceso ve que es privado', async () => {
  const m = monta('', falsoSB({ nexus_mis_negocios: { acceso: false, negocios: [] } }));
  await hasta(() => m.$('form[data-f="entrar"]'));
  m.$('input[name="correo"]').value = 'otro@qa.invalid'; m.$('input[name="clave"]').value = 'x'; m.envia('form[data-f="entrar"]');
  await hasta(() => /no coinciden/.test(m.texto()));
  m.$('input[name="correo"]').value = 'ana@qa.invalid'; m.$('input[name="clave"]').value = 'x'; m.envia('form[data-f="entrar"]');
  await hasta(() => /todavía es privado/.test(m.texto()));
});

await t('sin SQL 75 avisa que falta; con acceso y sin negocio pide crearlo', async () => {
  const e = new Error('Could not find the function public.nexus_mis_negocios'); e.code = 'PGRST202';
  const m = monta('', falsoSB({ sesion: { user: {} }, nexus_mis_negocios: e }));
  await hasta(() => /SQL 75/.test(m.texto()));
  const m2 = monta('', falsoSB({ sesion: { user: {} }, nexus_mis_negocios: { acceso: true, negocios: [] } }));
  await hasta(() => m2.$('form[data-f="crear"]'));
});

await t('Lab: lista de acceso a Nexus privado', async () => {
  const dom = new JSDOM('<!doctype html><body><div id="vista"></div></body>', { runScripts: 'outside-only', url: 'https://qa.invalid/lab.html' });
  const w = dom.window; const llamadas = [];
  let correos = [{ correo: 'ana@qa.invalid', nota: 'expos', creado: '2026-12-22T04:00:00Z', tiene_cuenta: true }];
  w.eval('var SB, vista="nexus"; function pinta(){ document.getElementById("vista").innerHTML = window.NuvoorNexusLab.vista(); }');
  w.SB = { rpc: async (n, a) => { llamadas.push([n, a]);
    if (n === 'nexus_lab_acceso_lista') return { data: { puede_cambiar: true, correos, negocios: 1 } };
    if (n === 'nexus_lab_acceso_agrega') { correos = correos.concat({ correo: a.p_correo, nota: a.p_nota, creado: '2026-12-22T05:00:00Z', tiene_cuenta: false }); return { data: { ok: true } }; }
    if (n === 'nexus_lab_acceso_quita') { correos = correos.filter((c) => c.correo !== a.p_correo); return { data: { ok: true } }; }
  } };
  w.eval('SB = window.SB'); w.confirm = () => true;
  w.eval(fs.readFileSync('public/ia/ajustes.js', 'utf8')); w.eval(fs.readFileSync('public/lab-nexus.js', 'utf8'));
  w.pinta(); await hasta(() => /ana@qa\.invalid/.test(w.document.body.textContent));
  assert.match(w.document.body.textContent, /1 negocio creado/);
  assert.equal(w.document.querySelector('.lnOrb img').getAttribute('src'), 'ia/img/nuvoor-ia.webp');
  const f = w.document.querySelector('form[data-ln="agrega"]'); f.elements.correo.value = 'beto@qa.invalid'; f.elements.nota.value = '';
  f.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  await hasta(() => /beto@qa\.invalid ya puede entrar/.test(w.document.body.textContent));
  assert.match(w.document.body.textContent, /todavía no tiene cuenta en Nuvoor/);
  w.document.querySelector('[data-ln="quita"][data-correo="ana@qa.invalid"]').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  await hasta(() => /ya no entra/.test(w.document.body.textContent));
  assert.ok(llamadas.some(([n]) => n === 'nexus_lab_acceso_quita'));
});

await t('el SQL 75 está igual en Lab → Base de datos y con su señal', async () => {
  const lab = fs.readFileSync('public/lab.html', 'utf8');
  const m = lab.match(/<script data-sql75>window\.__MIGRACIONES\.push\((.*?)\);<\/script>/s); assert.ok(m, 'falta el SQL 75 en el Lab');
  const mig = JSON.parse(m[1].replace(/<\\\//g, '</'));
  assert.equal(mig.sql, fs.readFileSync('sql/75-nexus-producto.sql', 'utf8'));
  assert.match(lab, /"75-nexus-producto\.sql": "nuvoor_nexus_producto_disponible"/);
  assert.match(lab, /data-v="nexus"/); assert.match(lab, /lab-nexus\.js/);
  const v = JSON.parse(fs.readFileSync('public/version.json', 'utf8')); assert.ok(lab.includes(`window.BUILD="${v.lab}"`));
});

await t('en app.nuvoor.mx el ejemplo no abre: pide entrar', async () => {
  const dom = new JSDOM('<!doctype html><body><div id="nexus"></div></body>', { runScripts: 'outside-only', url: 'https://app.nuvoor.mx/ia/?demo=1' });
  const w = dom.window; falsoSB({ nexus_mis_negocios: { acceso: false, negocios: [] } })(w);
  for (const f of ['ajustes.js', 'respuestas.js', 'nexus.js']) w.eval(fs.readFileSync('public/ia/' + f, 'utf8'));
  await hasta(() => w.document.querySelector('form[data-f="entrar"]'));
  assert.doesNotMatch(w.document.body.textContent, /Expos Lumen/);
});

await t('la página de Nexus no se indexa', async () => {
  const h = fs.readFileSync('public/ia/index.html', 'utf8');
  assert.match(h, /noindex, nofollow/); assert.match(h, /\.\.\/config\.js/);
});

console.log(`\n${ok} pruebas OK`);
