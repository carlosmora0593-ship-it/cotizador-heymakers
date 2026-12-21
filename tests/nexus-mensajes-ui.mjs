/* Mensajes (Nexus fase 1) · la pantalla con jsdom, sin navegador ni red. Datos de ejemplo inventados.
   Correr:  JSDOM_MODULE=/ruta/a/jsdom node tests/nexus-mensajes-ui.mjs */
import fs from 'node:fs'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const require = createRequire(import.meta.url);
const { JSDOM } = require(process.env.JSDOM_MODULE || 'jsdom');
let ok = 0; const t = async (n, f) => { await f(); ok++; console.log('OK   ', n); };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
async function hasta(fn, ms = 3000) { const t0 = Date.now(); for (;;) { const v = fn(); if (v) return v; if (Date.now() - t0 > ms) throw Error('No llegó: ' + fn); await espera(15); } }

function monta({ demo = true, cliente = null, rol = 'admin', cotizar } = {}) {
  const dom = new JSDOM('<!doctype html><body><section id="tab-msj"></section><span id="b" hidden></span></body>', { runScripts: 'outside-only', url: 'https://qa.invalid/', pretendToBeVisual: true });
  const w = dom.window; w.URL.createObjectURL = () => 'blob:prueba';
  w.eval(fs.readFileSync('public/nexus-mensajes.js', 'utf8'));
  const toasts = [], badges = [];
  const m = w.NuvoorMensajes.crear({ root: w.document.getElementById('tab-msj'), cliente: () => cliente, cuenta: () => 'C1', rol: () => rol, persona: () => 'Mariana',
    funciones: () => 'https://qa.invalid/functions/v1', anon: () => 'anon', clientes: () => [{ id: 'cl1', nombre: 'Laura Méndez Café', tel: '443 111 2233' }],
    cotizar: cotizar || (() => {}), toast: (x) => toasts.push(x), badge: (n) => badges.push(n), demo: () => demo });
  const d = w.document, $ = (s) => d.querySelector(s), $$ = (s) => [...d.querySelectorAll(s)];
  return { w, d, m, $, $$, toasts, badges };
}

await t('sin el SQL 72 avisa qué falta', async () => {
  const sb = { rpc: async () => ({ data: null, error: { message: 'Could not find the function' } }), auth: { getSession: async () => ({ data: { session: null } }) } };
  const { m, $ } = monta({ demo: false, cliente: sb });
  await m.mostrar();
  assert.match($('#tab-msj').textContent, /Falta un paso para encender Mensajes/);
  assert.match($('#tab-msj').textContent, /SQL 72/);
});

await t('sin sesión pide entrar', async () => {
  const { m, $ } = monta({ demo: false, cliente: null });
  await m.mostrar();
  assert.match($('#tab-msj').textContent, /Inicia sesión/);
});

const A = monta();
await t('la bandeja de ejemplo: lista, números y archivadas aparte', async () => {
  await A.m.mostrar();
  await hasta(() => A.$$('.nxmFila').length);
  assert.equal(A.$$('.nxmFila').length, 5, 'la archivada no sale en la bandeja');
  assert.equal(A.badges.at(-1), 2, 'dos conversaciones con mensajes sin leer');
  assert.match(A.$('.nxmFila').textContent, /Laura Méndez/);
  assert.match(A.$('.nxmFila .nxmNum').textContent, /2/);
  assert.match(A.$('.nxmNexus').textContent, /Nexus · Apagado/);
  assert.equal(A.$$('.nxmFila .nxmTe').length, 1, 'Diego trae «Te necesita»');
  assert.ok(!A.$('#tab-msj').innerHTML.match(/#25D366|#0084FF|#E4405F/i), 'sin colores de las marcas');
});

await t('filtros por canal, sin leer, archivadas y búsqueda', async () => {
  A.$('[data-nxm-filtro="whatsapp"]').click();
  assert.equal(A.$$('.nxmFila').length, 2);
  A.$('[data-nxm-filtro="todos"]').click();
  A.$('[data-nxm-solo="sinleer"]').click();
  assert.equal(A.$$('.nxmFila').length, 2);
  A.$('[data-nxm-solo="archivadas"]').click();
  assert.equal(A.$$('.nxmFila').length, 1); assert.match(A.$('.nxmFila').textContent, /Mariano Sport/);
  A.$('[data-nxm-solo="archivadas"]').click();
  const b = A.$('[data-nxm-busca]'); b.value = 'lona'; b.dispatchEvent(new A.w.Event('input', { bubbles: true }));
  assert.equal(A.$$('.nxmFila').length, 0, 'busca en nombre, teléfono y último mensaje');
  const b2 = A.$('[data-nxm-busca]'); b2.value = 'estrella'; b2.dispatchEvent(new A.w.Event('input', { bubbles: true }));
  assert.equal(A.$$('.nxmFila').length, 1);
  const b3 = A.$('[data-nxm-busca]'); b3.value = ''; b3.dispatchEvent(new A.w.Event('input', { bubbles: true }));
});

await t('abrir una conversación la marca leída y deja contestar dentro de 24 h', async () => {
  A.$$('.nxmFila')[0].click();
  await hasta(() => A.$$('.nxmB').length >= 5);
  assert.equal(A.$('#tab-msj').dataset.vista, 'chat');
  assert.match(A.$('.nxmChatTit').textContent, /Laura Méndez.*WhatsApp.*443 111 2233.*Cliente: Laura Méndez Café/s, 'la liga al cliente por teléfono');
  assert.equal(A.badges.at(-1), 1);
  assert.ok(A.$('[data-nxm-form]'), 'la ventana está abierta');
  assert.match(A.$('.nxmVentana').textContent, /Puedes contestar durante 23 h/);
  assert.ok(A.$('[data-nxm-media]'), 'la foto se abre con un botón');
  A.$('[data-nxm-media]').click();
  await hasta(() => A.$('.nxmFoto'));
});

await t('mandar una respuesta', async () => {
  const ta = A.$('[data-nxm-texto]'); ta.value = 'Claro que sí, Laura. ¿Me mandas el logo en PDF?';
  A.$('[data-nxm-form]').dispatchEvent(new A.w.Event('submit', { bubbles: true, cancelable: true }));
  await hasta(() => A.$$('.nxmB.sale').some((b) => /logo en PDF/.test(b.textContent) && /✓/.test(b.textContent)));
  assert.match(A.$$('.nxmB.sale').at(-1).textContent, /Mariana/);
  assert.match(A.$('.nxmFila').textContent, /Tú: Claro que sí/);
});

await t('tomar, cotizar y cerrar', async () => {
  let pedido = null;
  const B = monta({ cotizar: (c) => { pedido = c; } });
  await B.m.mostrar(); await hasta(() => B.$$('.nxmFila').length);
  B.$$('.nxmFila')[1].click();                     // Diego (Instagram, te necesita)
  await hasta(() => B.$('.nxmBanda.te'));
  B.$('[data-nxm-acc="tomar"]').click();
  await hasta(() => /Atiende Mariana/.test(B.$('.nxmQuien').textContent));
  B.$('[data-nxm="cotizar"]').click();
  assert.deepEqual(JSON.parse(JSON.stringify(pedido)), { nombre: 'Diego Ruiz', tel: '', clienteId: null, ref: 'Mensaje de Instagram' });
  B.$('[data-nxm-acc="cerrar"]').click();
  await hasta(() => B.$$('.nxmFila em').some((e) => e.textContent === 'Cerrada'));
});

await t('pasadas 24 horas no deja escribir y explica por qué', async () => {
  const fila = A.$$('.nxmFila').find((f) => /Ana Torres/.test(f.textContent));
  fila.click();
  await hasta(() => A.$('.nxmCerrada'));
  assert.equal(A.$('[data-nxm-form]'), null);
  assert.match(A.$('.nxmCerrada').textContent, /Pasaron 2 días .*plantilla aprobada por Meta/s);
});

await t('regresar a la bandeja en el teléfono', async () => {
  A.$('[data-nxm="lista"]').click();
  assert.equal(A.$('#tab-msj').dataset.vista, 'lista');
});

await t('ajustes: sólo Apagado por ahora, canales y llaves', async () => {
  A.$('[data-nxm="ajustes"]').click();
  await hasta(() => A.$('.nxmLlaves ul'));
  const modos = A.$$('input[name="nxmModo"]');
  assert.deepEqual(modos.map((x) => [x.value, x.disabled]), [['apagado', false], ['copiloto', true], ['automatico', true]]);
  assert.equal(A.$$('.nxmCanalLista em.si').length, 3);
  assert.match(A.$('.nxmLlaves').textContent, /✓ META_APP_SECRET/);
  assert.match(A.$('.nxmLlaves').textContent, /https:\/\/qa\.invalid\/functions\/v1\/nexus-meta/);
  A.$('[data-nxm-dias]').value = '15';
  A.$('[data-nxm-ajustes]').dispatchEvent(new A.w.Event('submit', { bubbles: true, cancelable: true }));
  await hasta(() => A.toasts.includes('Ajustes guardados'));
  assert.equal(A.m.estado().ajustes.archivar_dias, 15);
  A.$('[data-nxm="bandeja"]').click();
  assert.ok(A.$('.nxmFilas'));
});

await t('Ventas no ve Ajustes', async () => {
  const V = monta({ rol: 'ventas' });
  await V.m.mostrar(); await hasta(() => V.$$('.nxmFila').length);
  assert.equal(V.$('[data-nxm="ajustes"]'), null);
});

await t('lo que manda el cliente se escapa (sin HTML)', async () => {
  const api = A.w.NuvoorMensajes._util.apiDemo();
  const B = monta();
  B.m.estado().api = { ...api, async todo() { const d = await api.todo(); d.conversaciones[0].nombre = '<img src=x onerror=alert(1)>'; d.conversaciones[0].ultimo_texto = '<b>hola</b>'; return d; } };
  await B.m.mostrar(); await hasta(() => B.$$('.nxmFila').length);
  assert.equal(B.$('.nxmFila img'), null); assert.equal(B.$('.nxmFila .nxmPrev b'), null);
  assert.match(B.$('.nxmFila').textContent, /<img src=x/);
});

await t('la ventana de 24 horas', () => {
  const U = A.w.NuvoorMensajes._util, ahora = Date.parse('2026-12-21T20:00:00Z');
  assert.equal(U.ventana({ ultima_entrada: '2026-12-21T10:00:00Z' }, ahora).abierta, true);
  assert.equal(U.ventana({ ultima_entrada: '2026-12-20T19:59:00Z' }, ahora).abierta, false);
  assert.equal(U.ventana({ ultima_entrada: null }, ahora).abierta, false);
  assert.equal(U.mismoTel('+52 1 443 111 2233', '4431112233'), true);
  assert.equal(U.mismoTel('123', '123'), false);
  assert.equal(U.nombreDe({ tipo: 'messenger', contacto: '6000009', nombre: '' }), 'Cliente de Messenger · 0009');
});
console.log('\n' + ok + ' pruebas OK');
process.exit(0);
