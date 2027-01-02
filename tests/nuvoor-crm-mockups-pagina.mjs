/* La parte del CRM de los mockups: archivos enlazados, mismo motor que el servidor, y sin el SQL 180 todo sigue como estaba. */
import fs from 'node:fs'; import vm from 'node:vm'; import assert from 'node:assert/strict';
const lee = (r) => fs.readFileSync(new URL('../' + r, import.meta.url), 'utf8'), html = lee('public/ia/index.html'), nexus = lee('public/ia/nexus.js');
const sellos = new Set([...html.matchAll(/(?:nexus|mockups|mockup-motor|mockup-editor)\.(?:js|css)\?v=([\d-]+)/g)].map((m) => m[1])); assert.equal(sellos.size, 1, 'todos con el mismo sello');
for (const a of ['mockup-motor.js', 'mockup-editor.js', 'mockups.js']) assert.ok(html.indexOf(a) > 0 && html.indexOf(a) < html.indexOf('src="nexus.js'), a + ' va antes de nexus.js');
assert.equal(lee('public/ia/mockup-motor.js'), lee('supabase/functions/nuvoor-mockup/motor.js'));
const ctx = { window: {}, console, setTimeout }; vm.createContext(ctx); vm.runInContext(lee('public/ia/mockups.js'), ctx); const MK = ctx.window.NuvoorMockups;
const S = { negocio: { id: 'n' }, base: [], abierta: 'p' }, x = { S, DEMO: false, esc: (s) => String(s), dinero: (n) => '$' + n, aviso() {}, leeError: (e) => e.message, pinta() {}, esDueno: () => true, vendibles: () => [] };
MK.inicia({ ...x, rpc: async () => { throw Object.assign(new Error('Could not find the function public.nexus_mockups_de'), { code: 'PGRST202' }); } });
await MK.cargaHilo('p'); assert.equal(MK.enMensaje({ id: '1', de: 'cliente', clase: 'imagen', media: {} }), null); assert.equal(MK.vTira(), '');
MK.inicia({ ...x, DEMO: true }); assert.match(MK.enMensaje({ id: '1', de: 'cliente', clase: 'imagen', media: {} }).boton, /Ponerlo en una prenda/); assert.equal(MK.enMensaje({ id: '2', de: 'cliente', clase: 'texto', media: {} }), null);
assert.match(MK.enMensaje({ id: '3', de: 'base', clase: 'imagen', media: { mockup: 'm', borrado: true } }).boton, /ya se borró/);
assert.match(nexus, /mkr \? mkr\.boton : m\.de === "cliente" && m\.clase === "imagen"/);
for (const f of ['blanca', 'blanca2', 'negra', 'azul', 'sudadera', 'gorra']) assert.ok(fs.statSync(new URL('../public/ia/img/prendas/' + f + '.jpg', import.meta.url)).size < 80000);
console.log('OK página de mockups en el CRM');
