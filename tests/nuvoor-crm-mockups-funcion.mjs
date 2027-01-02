/* Mockups con foto real y link (SQL 180), de punta a punta y sin red: nuvoor-ia y nuvoor-mockup de verdad, base Postgres real (PGlite), Meta y carpeta de mentira.
   Correr:  PGLITE_MODULE=/ruta/pglite/dist/index.js node --experimental-strip-types --no-warnings tests/nuvoor-crm-mockups-funcion.mjs */
import assert from 'node:assert/strict'; import crypto from 'node:crypto';
import { mundo, F, K, I, M, png, jpg, logo, playera, prendaDelNegocio } from './nuvoor-crm-mockups-mundo.mjs';
let ok = 0; const t = async (n, f) => { await f(); ok++; console.log('OK   ', n); };
const DIS = png(logo()), DISB = jpg(logo([255, 255, 255])), BLANCA = jpg(playera()), NEGRA = jpg(playera([34, 34, 38], [205, 200, 190])), GRIS = jpg(playera([150, 152, 156], [90, 60, 44]));
const ult = (w) => w.enviados[w.enviados.length - 1];

await t('entiende lo que escribe el cliente', async () => {
  for (const [q, n] of [['quiero 24', 24], ['serían 1,200 piezas', 1200], ['dos docenas', 24], ['de 30 cm', null], ['a $220 cada una', null], ['50 de 20 cm', 50], ['hola', null]]) assert.equal(F.cantidadEn(q), n, q);
  const P = [{ id: 'n', nombre: 'Playera negra' }, { id: 'b', nombre: 'Playera blanca' }, { id: 's', nombre: 'Sudadera gris' }], ve = (q, num) => F.prendaPedida(q, P, num);
  assert.equal(ve('2'), 'b'); assert.equal(ve('la negra'), 'n'); assert.equal(ve('en playeras negras por favor', false), 'n'); assert.equal(ve('una playera', false), null); assert.equal(ve('playera'), null); assert.equal(ve('la sudadera'), 's'); assert.equal(ve('quiero 2 playeras', false), null);
  const A = { cx: .5, cy: .4, w: .3, giro: 5 }; assert.ok(F.mueveConPalabras('más grande', A).w > .38); assert.ok(F.mueveConPalabras('súbelo un poco', A).cy > .36); assert.equal(F.mueveConPalabras('¿cuánto tarda?', A), null); assert.ok(F.mueveConPalabras('a la izquierda y más chico', A).cx < .5);
});
await t('distingue diseño, foto y duda', async () => {
  assert.equal(K.clasifica(logo()), 'diseno'); assert.equal(K.clasifica(await I.lee(DISB)), 'diseno'); assert.notEqual(K.clasifica(await I.lee(BLANCA)), 'diseno');
});
await t('sin el SQL 180, o apagado, la foto la sigue viendo una persona', async () => {
  const w = await mundo({ con180: false }); await w.llega('whatsapp', '5214430000001', '', DIS); assert.equal(w.enviados.length, 0); const p = await w.platica('5214430000001'); assert.equal(p.necesita_persona, true); assert.match(p.motivo, /mandó una foto/);
});

const w = await mundo(); const L = '5214430000001';
await w.llega('whatsapp', '5214430000009', '', DIS);
await t('con el SQL puesto pero apagado tampoco cambia nada', async () => { assert.equal(w.enviados.length, 0); assert.equal((await w.platica('5214430000009')).necesita_persona, true); assert.equal(w.storage.size, 0); });
await w.como(w.ana, 'nexus_mockup_guarda_ajustes', { p_negocio: w.neg, p: { activo: true, propia_id: w.piezas.propia } });
const negra = await prendaDelNegocio(w, 'Playera negra', w.piezas.negra, NEGRA, { ancho_cm: 54 }); await prendaDelNegocio(w, 'Sudadera gris', w.piezas.sudadera, GRIS, { ancho_cm: 58 });

let m;
await t('WhatsApp: manda su logo y dice dónde; recibe la foto ya puesta con botón al link', async () => {
  await w.llega('whatsapp', L, 'quiero este logo en una playera negra', DIS);
  assert.equal(w.enviados.length, 1); const e = ult(w), i = e.interactive; assert.equal(e.to, '524430000001'); assert.equal(i.type, 'cta_url');
  assert.match(i.header.image.link, /^https:\/\/sb\.invalid\/storage\/v1\/object\/sign\/nuvoor-ia\//); assert.match(i.body.text, /en playera negra/); assert.match(i.body.text, /\$220 por pieza, más IVA/); assert.match(i.body.text, /Me gusta/);
  assert.match(i.action.parameters.url, /^https:\/\/app\.nuvoor\.mx\/mockup\/#[A-Za-z0-9_-]{43}$/); assert.ok(i.action.parameters.display_text.length <= 20); assert.ok(i.body.text.length <= 1024 && i.footer.text.length <= 60);
  m = await w.uno('select * from nexus_mockups'); assert.equal(m.estado, 'listo'); assert.equal(m.seguro, true); assert.ok(m.cm > 15 && m.cm < 40, 'cm ' + m.cm);
  const im = await I.lee(w.storage.get(m.resultado_ruta)); assert.ok(im.width >= 700 && im.height <= 960);
  const A = m.acomodo, px = (x, y) => { const j = (Math.round(y * im.height) * im.width + Math.round(x * im.width)) * 4; return [...im.data.slice(j, j + 3)]; }, rojo = px(A.cx - A.w * .22, A.cy); assert.ok(rojo[0] > rojo[2] + 40, 'el círculo rojo del logo se ve sobre la tela: ' + rojo);
  const ms = await w.mensajes(L); assert.equal(ms[1].clase, 'imagen'); assert.equal(ms[1].de, 'base'); assert.equal(ms[1].media.mockup, m.id); assert.equal((await w.platica(L)).necesita_persona, false);
});
await t('pide «más grande» en el chat y sale otra foto; la anterior se tira', async () => {
  const a = m.acomodo.w, r = m.resultado_ruta; await w.llega('whatsapp', L, 'un poco más grande porfa'); m = await w.uno('select * from nexus_mockups'); assert.ok(m.acomodo.w > a); assert.equal(w.enviados.length, 2); await w.espera(); assert.equal(w.storage.has(r), false);
});
await t('una pregunta que no es del mockup sigue el camino de siempre', async () => {
  const n = w.enviados.length; await w.llega('whatsapp', L, '¿cuánto cuesta la playera negra estampada?'); assert.match(ult(w).text?.body || ult(w).interactive?.body?.text || '', /220/); assert.equal(w.enviados.length, n + 1); assert.equal((await w.uno('select estado from nexus_mockups')).estado, 'listo');
});
const tok = () => w.uno('select token from nexus_mockups where id=$1', [m.id]).then((x) => x.token);
await t('el link: sin clave, con clave falsa o adivinando, no abre; con la suya ve sólo su mockup', async () => {
  for (const x of [undefined, '', 'a'.repeat(43), "x' or '1'='1", m.id]) assert.equal((await w.mockup('', { accion: 'ver', t: x })).status, 404, String(x));
  const v = await w.mockup('', { accion: 'ver', t: await tok() }); assert.equal(v.ok, true); assert.equal(v.precio, 220); assert.equal(v.negocio, 'Taller Lumen'); assert.match(v.foto, /token=firmado/);
  const s = JSON.stringify(v); for (const no of ['5214430000001', 'Laura', 'platica', m.negocio_id + '"', 'costo']) assert.equal(s.includes(no), false, 'no enseña ' + no);
});
await t('el cliente lo mueve y lo aprueba en el link: vuelve al chat con la foto final y la cotización a su precio', async () => {
  const n = w.enviados.length, T = await tok(); const g = await w.mockup('', { accion: 'guarda', t: T, acomodo: { cx: .52, cy: .42, w: .25, giro: 3, esq: 'x', raro: 1 } }); assert.equal(g.ok, true);
  const a = await w.mockup('', { accion: 'aprueba', t: T, acomodo: { cx: .5, cy: .45, w: .3, giro: -4 }, cantidad: 24 }); assert.equal(a.ok, true); assert.equal(a.estado, 'aprobado'); assert.equal(a.chat, true); assert.equal(a.total, 6124.8); assert.match(a.folio, /^COT-/);
  const s = w.enviados.slice(n); assert.equal(s.length, 2); assert.equal(s[0].type, 'image'); assert.match(s[0].image.caption, /aprobado.*24 piezas/); assert.equal(s[1].type, 'document');
  const c = await w.uno('select * from nexus_cotizaciones'); assert.equal(Number(c.subtotal), 5280); assert.match(c.notas, /Mockup aprobado.*Playera negra, DTF, diseño de \d+(\.\d)? cm/);
  m = await w.uno('select * from nexus_mockups'); assert.equal(m.cotizacion_id, c.id); assert.equal(m.acomodo.giro, -4); assert.equal(m.aprobado_por, 'link');
});
await t('aprobar dos veces no manda nada otra vez y ya no se puede mover', async () => {
  const n = w.enviados.length, T = await tok(); const b = await w.mockup('', { accion: 'aprueba', t: T, cantidad: 999 }); assert.equal(b.estado, 'aprobado'); assert.equal(b.cantidad, 24); assert.equal(w.enviados.length, n); assert.equal((await w.mockup('', { accion: 'guarda', t: T, acomodo: { cx: .1, cy: .1, w: .1 } })).ok, false);
});

const IG = '77001', FB = '66001';
await t('Messenger: foto de su playera y luego su logo; la foto va sola y el link en el texto con «Me gusta»', async () => {
  let n = w.enviados.length; await w.llega('messenger', FB, 'Hola, tengo esta playera y le quiero poner un logo'); n = w.enviados.length;
  await w.db.exec('reset role'); await w.db.query("update nexus_platicas set necesita_persona=false where contacto=$1", [FB]);
  await w.llega('messenger', FB, '', BLANCA); assert.equal(w.enviados.length, n + 1); assert.match(ult(w).message.text, /tu diseño o la prenda/); assert.deepEqual(ult(w).message.quick_replies.map((q) => q.title), ['Es mi diseño', 'Es mi prenda', 'Es otra cosa']);
  await w.llega('messenger', FB, 'Es mi prenda'); assert.match(ult(w).message.text, /mándame tu diseño/); assert.doesNotMatch(ult(w).message.text, /documento/);
  await w.llega('messenger', FB, '', DIS); const s = w.enviados.slice(-2); assert.equal(s[0].message.attachment.type, 'image'); assert.match(s[1].message.text, /en tu prenda/); assert.match(s[1].message.text, /\$95 por pieza/); assert.match(s[1].message.text, /https:\/\/app\.nuvoor\.mx\/mockup\/#/); assert.equal(s[1].message.quick_replies[0].title, 'Me gusta'); assert.ok(s[1].message.text.length < 1000);
});
await t('contesta «Me gusta», pregunta cuántas y con el número sale la cotización', async () => {
  await w.llega('messenger', FB, 'Me gusta'); assert.match(ult(w).message.text, /aprobado tu diseño en tu prenda.*Cuántas piezas/); await w.llega('messenger', FB, 'serían 12'); assert.equal(ult(w).message.attachment.type, 'file');
  const c = await w.uno("select c.* from nexus_cotizaciones c join nexus_platicas p on p.id=c.platica_id where p.contacto=$1", [FB]); assert.equal(Number(c.subtotal), 1140); assert.match(c.notas, /su propia prenda/);
});
await t('Instagram: manda la foto sin decir nada; se pregunta antes de armar y «Es otra cosa» la pasa a una persona', async () => {
  await w.llega('instagram', IG, '', DISB); assert.match(ult(w).message.text, /Quieres ver cómo queda/); for (const q of ult(w).message.quick_replies) assert.ok(q.title.length <= 20);
  const r = (await w.uno("select m.* from nexus_mockups m join nexus_platicas p on p.id=m.platica_id where p.contacto=$1", [IG])).pendiente_ruta; assert.ok(w.storage.has(r));
  await w.llega('instagram', IG, 'Es otra cosa'); assert.equal((await w.platica(IG)).necesita_persona, true); await w.espera(); assert.equal(w.storage.has(r), false);
});
await t('Instagram: «sí, es mi diseño» → escoge entre sus prendas → foto', async () => {
  const D = '77002'; await w.llega('instagram', D, '', DISB); await w.llega('instagram', D, 'Sí, es mi diseño'); assert.deepEqual(ult(w).message.quick_replies.map((q) => q.title), ['Playera negra', 'Sudadera gris', 'En mi prenda']);
  await w.llega('instagram', D, 'Sudadera gris'); assert.match(ult(w).message.text, /en sudadera gris/); assert.match(ult(w).message.text, /\$420/);
});
await t('un comprobante de pago no se vuelve mockup', async () => { const D = '5214430000005', n = w.enviados.length; await w.llega('whatsapp', D, 'te mando mi comprobante de la transferencia', DISB); assert.equal((await w.platica(D)).necesita_persona === true || w.enviados.length >= n, true); assert.equal(await w.uno("select m.id from nexus_mockups m join nexus_platicas p on p.id=m.platica_id where p.contacto=$1", [D]), undefined); });
await t('dos fotos seguidas (prenda y logo) arman un solo mockup', async () => {
  const D = '5214430000006'; await Promise.all([w.llega('whatsapp', D, 'esta es mi playera', BLANCA), w.llega('whatsapp', D, 'y este es mi logo', DIS)]); await w.espera();
  await w.db.exec('reset role'); const q = (await w.db.query("select m.* from nexus_mockups m join nexus_platicas p on p.id=m.platica_id where p.contacto=$1", [D])).rows; assert.equal(q.length, 1); assert.equal(q[0].estado, 'listo'); assert.ok(q[0].prenda_ruta && q[0].diseno_ruta);
});
await t('si el servidor no alcanza a pintar grande, pinta más chico; si tampoco, lo ve una persona', async () => {
  const D = '5214430000007'; w.fallaMockup = 1; await w.llega('whatsapp', D, 'mi logo en la playera negra', DIS); assert.equal(ult(w).interactive.type, 'cta_url'); const x = await w.uno("select m.* from nexus_mockups m join nexus_platicas p on p.id=m.platica_id where p.contacto=$1", [D]); assert.ok((await I.lee(w.storage.get(x.resultado_ruta))).height <= 640);
  const E = '5214430000008'; w.fallaMockup = 2; await w.llega('whatsapp', E, 'mi logo en la playera negra', DIS); assert.equal((await w.platica(E)).necesita_persona, true); w.fallaMockup = 0;
});
await t('si Meta no acepta el botón, va la foto con el link escrito', async () => {
  const D = '5214430000010'; w.metaFalla = (b) => (b.interactive?.type === 'cta_url' ? { code: 131009, message: 'Parameter value is not valid' } : null); await w.llega('whatsapp', D, 'mi logo en la playera negra', DIS); w.metaFalla = null; assert.equal(ult(w).type, 'image'); assert.match(ult(w).image.caption, /app\.nuvoor\.mx\/mockup\/#/);
});
await t('una foto en WebP o rota la ve una persona y no deja archivos sueltos', async () => {
  const D = '5214430000011', n = w.storage.size, webp = new Uint8Array([...Buffer.from('RIFF0000WEBPVP8 '), ...new Uint8Array(40)]); await w.llega('whatsapp', D, 'mi logo para una playera negra', webp); const p = await w.platica(D); assert.equal(p.necesita_persona, true); assert.match(p.motivo, /no se pudo leer/); assert.equal(w.storage.size, n);
});
await t('el equipo arma uno desde la Bandeja, lo mueve, cambia la prenda y lo manda', async () => {
  const D = '5214430000012'; await w.como(w.ana, 'nexus_mockup_guarda_ajustes', { p_negocio: w.neg, p: { activo: false } }); await w.llega('whatsapp', D, '', DIS);
  const msj = (await w.mensajes(D))[0].id; assert.equal((await w.app(w.otra, { accion: 'mockup_arma', mensaje: msj })).ok, false);
  const a = await w.app(w.jorge, { accion: 'mockup_arma', mensaje: msj, rol: 'diseno' }); assert.equal(a.ok, true, a.error); assert.equal(a.falta, '');
  assert.match((await w.mockup(w.otra, { accion: 'equipo_ver', mockup: a.id })).error, /No tienes acceso/);
  const v = await w.mockup(w.jorge, { accion: 'equipo_ver', mockup: a.id }); assert.match(v.link, /\/mockup\/#/); assert.equal(v.titulo, 'Playera negra');
  const g = await w.mockup(w.jorge, { accion: 'equipo_guarda', mockup: a.id, acomodo: { cx: .5, cy: .5, w: .2, giro: 0 }, prenda_id: negra }); assert.equal(g.ok, true, g.error); assert.equal(g.acomodo.w, .2);
  const e = await w.app(w.jorge, { accion: 'mockup_manda', mockup: a.id, texto: 'Mira cómo queda' }); assert.equal(e.ok, true, e.error); assert.equal(ult(w).interactive.body.text, 'Mira cómo queda'); const ms = await w.mensajes(D), u = ms[ms.length - 1]; assert.equal(u.de, 'persona'); assert.equal(u.media.mockup, a.id);
  await w.como(w.ana, 'nexus_mockup_guarda_ajustes', { p_negocio: w.neg, p: { activo: true } });
});
await t('la puerta interna pide la llave de servicio', async () => {
  for (const X of [F, K]) for (const k of ['', 'anon', w.ana, 'servici0']) { const r = await X.atiende(new Request('https://sb.invalid/f', { method: 'POST', headers: { 'x-nuvoor-interno': k, authorization: 'Bearer ' + w.ana }, body: '{"accion":"pinta"}' })); assert.equal(r.status, 403); }
});
await t('aprobar por el link pasadas 24 horas: queda guardado, no se escribe y se avisa al equipo', async () => {
  const D = '5214430000006'; await w.db.exec('reset role'); await w.db.query("update nexus_platicas set ultimo_cliente = now() - interval '30 hours' where contacto=$1", [D]); const x = await w.uno("select m.* from nexus_mockups m join nexus_platicas p on p.id=m.platica_id where p.contacto=$1", [D]), n = w.enviados.length;
  const a = await w.mockup('', { accion: 'aprueba', t: x.token, acomodo: x.acomodo, cantidad: 5 }); assert.equal(a.estado, 'aprobado'); assert.equal(a.chat, false); assert.equal(w.enviados.length, n); const p = await w.platica(D); assert.equal(p.necesita_persona, true); assert.match(p.motivo, /24 horas/);
});
await t('lo vencido se borra de la carpeta cuando llega cualquier mensaje', async () => {
  await w.db.exec('reset role'); await w.db.query("update nexus_mockups set vence = now() - interval '1 hour' where estado <> 'aprobado'"); const v = (await w.db.query("select resultado_ruta r from nexus_mockups where estado='listo'")).rows.map((x) => x.r).filter(Boolean); assert.ok(v.length);
  await w.llega('whatsapp', '5214430000013', 'hola'); await w.espera(); for (const r of v) assert.equal(w.storage.has(r), false); assert.equal((await w.uno('select count(*)::int c from nexus_mockup_basura')).c, 0);
  await w.db.exec('reset role'); const vivas = new Set((await w.db.query("select unnest(array[pendiente_ruta,diseno_ruta,prenda_ruta,resultado_ruta]) r from nexus_mockups union select foto_ruta from nexus_mockup_prendas")).rows.map((x) => x.r)); for (const r of w.storage.keys()) if (r.includes('/mockups/')) assert.ok(vivas.has(r), 'archivo suelto ' + r);
});
console.log('\n' + ok + ' pruebas bien');
process.exit(0);
