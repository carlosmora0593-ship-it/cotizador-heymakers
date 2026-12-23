/* Función nuvoor-ia de punta a punta, sin red: Meta, la IA y Storage son de mentira; la base es Postgres real (PGlite)
   con los SQL 75 y 76. Correr:
     PGLITE_MODULE=/ruta/pglite/dist/index.js node --experimental-strip-types --no-warnings tests/nuvoor-ia-funcion.mjs
   Datos inventados; los formatos siguen la documentación de Meta (WhatsApp Cloud API, Messenger e Instagram). */
import fs from 'node:fs'; import assert from 'node:assert/strict'; import crypto from 'node:crypto'; import { execFileSync } from 'node:child_process';
const { PGlite } = await import(process.env.PGLITE_MODULE || '../tmp/stripe/qa/package/dist/index.js');
const F = await import('../supabase/functions/nuvoor-ia/index.ts');
const R = (await import('../public/ia/respuestas.js')).default;
let ok = 0; const t = async (n, f) => { await f(); ok++; console.log('OK   ', n); };

/* ---------- la base ---------- */
const db = new PGlite();
await db.exec(`create role anon; create role authenticated; create role service_role;
create schema auth; create table auth.users(id uuid primary key default gen_random_uuid(), email text);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth, public to anon, authenticated, service_role;
grant execute on all functions in schema auth to anon, authenticated, service_role;
create table staff(id uuid primary key, rol text);
create function es_staff() returns boolean language sql stable security definer as $$select exists(select 1 from staff where id=auth.uid())$$;
create function es_super() returns boolean language sql stable security definer as $$select exists(select 1 from staff where id=auth.uid() and rol='dueno')$$;`);
for (const f of ['75-nexus-producto.sql', '76-nuvoor-ia-canales.sql']) await db.exec(fs.readFileSync(new URL('../sql/' + f, import.meta.url), 'utf8'));
const uno = async (q, p) => (await db.query(q, p)).rows[0];
const id = async (e) => (await uno('insert into auth.users(email) values($1) returning id', [e])).id;
const carlos = await id('dueno@nuvoor.invalid'), ana = await id('ana@expos.invalid'), eva = await id('eva@expos.invalid');
await db.query("insert into staff values($1,'dueno')", [carlos]);
await db.query("insert into nexus_acceso(correo) values('ana@expos.invalid'),('eva@expos.invalid')");

// Cómo contesta PostgREST: /rest/v1/rpc/<función> con argumentos por nombre, como el usuario de la sesión o con la llave de servicio.
let cola = Promise.resolve();
async function postgrest(nombre, args, token) {
  const corre = async () => {
    await db.exec('reset role'); await db.exec('reset request.jwt.claim.sub');
    if (token === 'servicio') await db.exec('set role service_role');
    else { await db.exec(`set request.jwt.claim.sub='${token}'`); await db.exec('set role authenticated'); }
    const ks = Object.keys(args || {}); const vals = ks.map((k) => (args[k] !== null && typeof args[k] === 'object' ? JSON.stringify(args[k]) : args[k]));
    try {
      const r = await db.query(`select public.${nombre}(${ks.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as r`, vals);
      return { status: 200, body: r.rows[0].r };
    } catch (e) { return { status: 400, body: { message: e.message, code: /permission denied/.test(e.message) ? '42501' : 'P0001' } }; }
    finally { await db.exec('reset role'); }
  };
  const p = cola.then(corre); cola = p.catch(() => {}); return p;
}

/* ---------- Meta, IA y Storage de mentira ---------- */
const enviados = [], storage = new Map(), iaPedidos = []; let iaRespuestas = [], metaFalla = null, metaN = 0, sinInstagram = false; const retirados = new Set(['meta/llama-3.3-70b-instruct']); const metaRechaza = new Set();
const ENV = { SUPABASE_URL: 'https://sb.invalid', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'servicio', META_APP_ID: '111', META_APP_SECRET: 'secreto-app',
  META_VERIFY_TOKEN: 'verifica', META_ES_CONFIG_ID: '222', NUVOOR_IA_LLAVE: 'una-llave-de-prueba-de-32-letras-o-mas!!', NVIDIA_API_KEY: 'nv-prueba', WHATSAPP_TOKEN: 'EAAprueba' };
globalThis.__NUVOOR_IA_ENV = ENV;
const resp = (status, body, tipo = 'application/json') => new Response(body instanceof Uint8Array ? body : JSON.stringify(body), { status, headers: { 'Content-Type': tipo } });
globalThis.fetch = async (url, o = {}) => {
  const u = new URL(String(url)); const auth = (o.headers?.Authorization || '').replace('Bearer ', '');
  if (u.host === 'sb.invalid' && u.pathname.startsWith('/rest/v1/rpc/')) {
    const r = await postgrest(u.pathname.split('/').pop(), JSON.parse(o.body || '{}'), auth === 'servicio' ? 'servicio' : auth);
    return resp(r.status, r.body);
  }
  if (u.host === 'sb.invalid' && u.pathname === '/auth/v1/user') return resp(200, { id: auth });
  if (u.host === 'sb.invalid' && u.pathname.startsWith('/storage/v1/object/sign/')) return resp(200, { signedURL: '/object/sign/' + u.pathname.split('/sign/')[1] + '?token=firmado' });
  if (u.host === 'sb.invalid' && u.pathname.startsWith('/storage/v1/object/')) { storage.set(u.pathname, new Uint8Array(o.body)); return resp(200, { Key: u.pathname }); }
  if (u.host === 'integrate.api.nvidia.com') { const pb = JSON.parse(o.body); if (retirados.has(pb.model)) return resp(410, { status: 410, title: 'Gone', detail: 'end of life' }); iaPedidos.push(pb); return resp(200, { choices: [{ message: { content: iaRespuestas.shift() || '{}' } }] }); }
  if (u.host === 'graph.facebook.com') {
    const ruta = u.pathname.replace(/^\/v\d+\.\d\//, '');
    if (ruta === 'oauth/access_token') return resp(200, { access_token: u.searchParams.get('code') ? 'EAAnegocio' : 'EAAlarga' });
    if (ruta === '700800900') return resp(200, { display_phone_number: '+52 443 000 0000', verified_name: 'Expos Lumen' });
    if (/subscribed_apps$|\/register$/.test(ruta)) return resp(200, { success: true });
    if (ruta === 'me/accounts') return resp(200, { data: [{ id: '5550001', name: 'Expos Lumen', access_token: 'EAApagina', ...(sinInstagram ? {} : { instagram_business_account: { id: '1784000', username: 'exposlumen' } }) }] });
    if (/messages$/.test(ruta)) {
      const body = JSON.parse(o.body); enviados.push({ ruta, token: auth, body });
      if (metaFalla) return resp(400, { error: metaFalla });
      if (metaRechaza.has(body.to)) return resp(400, { error: { code: 131030, message: 'Recipient phone number not in allowed list' } });
      metaN++; return resp(200, ruta.startsWith('me/') ? { recipient_id: body.recipient.id, message_id: 'm_' + metaN } : { messages: [{ id: 'wamid.out' + metaN }] });
    }
  }
  throw new Error('fetch inesperado ' + url);
};

const firma = (cuerpo) => 'sha256=' + crypto.createHmac('sha256', ENV.META_APP_SECRET).update(cuerpo).digest('hex');
const llegaWA = async (n, texto, extra = {}) => {
  const cuerpo = JSON.stringify({ object: 'whatsapp_business_account', entry: [{ id: '9', changes: [{ field: 'messages', value: {
    messaging_product: 'whatsapp', metadata: { phone_number_id: extra.canal || '700800900' }, contacts: [{ profile: { name: 'Laura Prueba' }, wa_id: extra.de || '5214430000001' }],
    messages: [Object.assign({ from: extra.de || '5214430000001', id: 'wamid.in' + n, timestamp: '1766350000', type: 'text', text: { body: texto } }, extra.msg || {})] } }] }] });
  return F.atiende(new Request('https://sb.invalid/functions/v1/nuvoor-ia', { method: 'POST', headers: { 'x-hub-signature-256': firma(cuerpo), 'content-type': 'application/json' }, body: cuerpo }));
};
const app = (token, d) => F.atiende(new Request('https://sb.invalid/functions/v1/nuvoor-ia', { method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify(d) }));
const como = (token, sqlq, args) => postgrest(sqlq, args, token).then((r) => { if (r.status !== 200) throw new Error(r.body.message); return r.body; });

/* ---------- negocio de ejemplo ---------- */
const neg = (await como(ana, 'nexus_crea_negocio', { p_nombre: 'Expos Lumen', p_giro: 'expos', p_mi_nombre: 'Ana' })).id;
await db.query("insert into nexus_miembros(negocio_id, usuario_id, rol) values($1,$2,'equipo')", [neg, eva]);
const pieza = (tipo, titulo, detalle, precio, claves) => como(ana, 'nexus_guarda_pieza', { p_negocio: neg, p_id: null, p_tipo: tipo, p_titulo: titulo, p_detalle: detalle, p_precio: precio, p_claves: claves }).then((r) => r.id);
const stand = await pieza('producto', 'Stand 3x3', 'Mampara, antepecho, mesa y 2 sillas.', 18000, 'stand chico');
const gafete = await pieza('servicio', 'Gafete adicional', '', 250, 'gafete gafetes');
await pieza('respuesta', '¿Hay estacionamiento?', 'Sí, en la puerta 2, sin costo para expositores.', null, 'estacionamiento coche');
await pieza('fecha', 'Expo Hogar y Diseño', '12 al 14 de marzo, Morelia', null, '');
await pieza('saludo', 'Saludo', '¡Hola! Vendemos stands desde $18,000 + IVA. ¿Qué te gustaría saber?', null, '¿Qué tamaño?|¿Para qué expo?|¿Cuántos stands?');

await t('la lógica sin IA de la función contesta igual que la de la página', async () => {
  const base = (await como(ana, 'nexus_base_de', { p_negocio: neg }));
  for (const q of ['Hola, quiero más información', 'info', '¿Cuánto cuesta el stand de 3x3?', '¿hay estacionamiento?', '¿cuándo es la expo?', 'quiero 3 gafetes', '¿hacen descuento a escuelas?', '', 'hola', '¿me cotizas 2 stands?']) {
    const a = F.respondeSinIA(q, base), b = R.responde(q, base);
    assert.deepEqual({ tipo: a.tipo, texto: a.texto, botones: a.botones, filtro: a.filtro }, { tipo: b.tipo, texto: b.texto, botones: b.botones, filtro: b.filtro }, q);
  }
});

await t('WhatsApp: a los celulares de México se les escribe sin el «1» viejo (error 131030 de Meta)', async () => {
  assert.equal(F.numeroWhatsApp('5214435317945'), '524435317945');
  assert.equal(F.numeroWhatsApp('524435317945'), '524435317945');
  assert.equal(F.numeroWhatsApp('14155550100'), '14155550100', 'otros países igual');
  assert.equal(F.numeroWhatsApp('52144353179450'), '52144353179450', 'sólo 521 + 10 dígitos');
  const txt = F.armaEnvio('whatsapp', '700800900', '5214435317945', { texto: 'Hola' });
  const bot = F.armaEnvio('whatsapp', '700800900', '5214435317945', { texto: 'Hola', botones: ['A', 'B'] });
  const doc = F.armaEnvio('whatsapp', '700800900', '5214435317945', { texto: 'PDF', documento: { url: 'https://sb.invalid/x.pdf', nombre: 'COT-0001.pdf' } });
  for (const e of [txt, bot, doc]) assert.equal(e.body.to, '524435317945');
  // Messenger e Instagram usan su propio id: no se toca.
  assert.equal(F.armaEnvio('messenger', '5550001', '5214435317945', { texto: 'Hola' }).body.recipient.id, '5214435317945');
});

await t('precios con centavos completos: $214.60, no $214.6', () => {
  assert.equal(F.dinero(214.6), '$214.60'); assert.equal(F.dinero(18000), '$18,000'); assert.equal(F.dinero(42920.5), '$42,920.50');
  assert.equal(R.responde('¿cuánto cuesta el llavero?', [{ tipo: 'producto', titulo: 'Llavero', precio: 18.5, claves: 'llavero' }]).texto, 'Llavero cuesta $18.50 + IVA.');
});

await t('formas del mismo celular por país: México, Argentina y Brasil; los demás tal cual', async () => {
  assert.deepEqual(F.formasWhatsApp('5214435317945'), ['524435317945', '5214435317945']);
  assert.deepEqual(F.formasWhatsApp('524435317945'), ['524435317945', '5214435317945']);
  assert.deepEqual(F.formasWhatsApp('5491123456789'), ['5491123456789', '541123456789']);
  assert.deepEqual(F.formasWhatsApp('541123456789'), ['541123456789', '5491123456789']);
  assert.deepEqual(F.formasWhatsApp('5511987654321'), ['5511987654321', '551187654321']);
  assert.deepEqual(F.formasWhatsApp('553587654321'), ['553587654321', '5535987654321']);
  assert.deepEqual(F.formasWhatsApp('551132654321'), ['551132654321'], 'un fijo de Brasil no lleva el 9');
  assert.deepEqual(F.formasWhatsApp('14155550100'), ['14155550100']);
  assert.deepEqual(F.formasWhatsApp('34612345678'), ['34612345678']);
});

await t('webhook: Meta comprueba la dirección; sin firma válida no entra nada', async () => {
  const g = await F.atiende(new Request('https://sb.invalid/functions/v1/nuvoor-ia?hub.mode=subscribe&hub.verify_token=verifica&hub.challenge=123'));
  assert.equal(await g.text(), '123');
  assert.equal((await F.atiende(new Request('https://sb.invalid/f?hub.mode=subscribe&hub.verify_token=otro&hub.challenge=1'))).status, 403);
  const mala = await F.atiende(new Request('https://sb.invalid/f', { method: 'POST', headers: { 'x-hub-signature-256': 'sha256=' + '0'.repeat(64) }, body: '{}' }));
  assert.equal(mala.status, 401);
});

await t('conectar WhatsApp con el registro integrado: sólo el dueño; la llave se guarda cifrada', async () => {
  assert.equal((await app(eva, { accion: 'conectar_whatsapp', negocio: neg, code: 'c', waba_id: '9', phone_number_id: '700800900' })).status, 403);
  const e = await (await app(ana, { accion: 'estado', negocio: neg })).json();
  assert.equal(e.app_id, '111'); assert.equal(e.config_id, '222'); assert.equal(e.listo.ia, true); assert.equal(e.listo.prueba, false, 'Ana no es del equipo de Nuvoor');
  assert.equal(JSON.stringify(e).includes('secreto-app'), false);
  const r = await (await app(ana, { accion: 'conectar_whatsapp', negocio: neg, code: 'codigo-de-meta', waba_id: '9', phone_number_id: '700800900' })).json();
  assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(r.nombre, 'Expos Lumen · +52 443 000 0000');
  const fila = await uno('select cifrado from nexus_canal_llaves');
  assert.equal(fila.cifrado.includes('EAAnegocio'), false);
  assert.equal((await F.descifra(fila.cifrado, ENV.NUVOOR_IA_LLAVE)).t, 'EAAnegocio');
  await assert.rejects(F.descifra(fila.cifrado, 'otra-llave-distinta-de-32-letras-o-mas!!'), /No pude abrir/);
});

await t('«quiero más información»: el filtro manda el saludo con 3 botones y no cuenta', async () => {
  const r = await llegaWA(1, 'Hola, quiero más información');
  assert.equal(r.status, 200);
  const e = enviados.at(-1);
  assert.equal(e.token, 'EAAnegocio'); assert.equal(e.body.type, 'interactive'); assert.equal(e.body.interactive.action.buttons.length, 3);
  assert.equal(e.body.to, '524430000001', 'llegó como 521…, se contesta a 52…');
  const u = await como(ana, 'nexus_uso_de', { p_negocio: neg }); assert.equal(u.filtro, 1); assert.equal(u.platicas, 0);
  const b = await como(eva, 'nexus_ia_bandeja', { p_negocio: neg, p_filtro: 'solo_info' }); assert.equal(b.platicas.length, 1);
  // Meta reintenta el mismo aviso: no se contesta dos veces.
  await llegaWA(1, 'Hola, quiero más información'); assert.equal(enviados.length, 1);
});

await t('pregunta con precio en la base: contesta sin IA y ya es prospecto', async () => {
  await llegaWA(2, '¿Cuánto cuesta el stand de 3x3?');
  assert.match(enviados.at(-1).body.text.body, /Stand 3x3 cuesta \$18,000 \+ IVA/);
  const b = await como(eva, 'nexus_ia_bandeja', { p_negocio: neg, p_filtro: 'prospecto' }); assert.equal(b.platicas.length, 1);
  assert.equal((await como(ana, 'nexus_uso_de', { p_negocio: neg })).platicas, 1);
  assert.equal(iaPedidos.length, 0, 'lo repetido no gasta IA');
});

await t('IA con revisor: contesta lo que está en la base y cotiza con PDF', async () => {
  iaRespuestas = [JSON.stringify({ respuesta: 'Claro, 2 stands de 3x3 y 4 gafetes suman $37,000 + IVA. Te mando la cotización.', persona: false, cotizar: [{ id: stand, cantidad: 2 }, { id: gafete, cantidad: 4 }] }),
                  '{"ok": true, "motivo": ""}'];
  await llegaWA(3, 'Necesito 2 stands chicos para mi empresa y 4 gafetes extra, ¿me cotizas?');
  assert.equal(iaPedidos.length, 2, 'una llamada para contestar y otra para revisar');
  assert.equal(iaPedidos[0].model, 'openai/gpt-oss-20b'); assert.equal(iaPedidos[0].messages[0].content, 'Reasoning: low');
  assert.match(iaPedidos[0].messages[1].content, /Stand 3x3 · precio \$18,000 \+ IVA \[id /);
  const doc = enviados.at(-1).body; assert.equal(doc.type, 'document'); assert.equal(doc.to, '524430000001'); assert.match(doc.document.filename, /^COT-0001\.pdf$/);
  assert.match(doc.document.link, /^https:\/\/sb\.invalid\/storage\/v1\/object\/sign\/nuvoor-ia\/.+COT-0001-.+\.pdf\?token=/);
  assert.match(doc.document.caption, /\$42,920 con IVA/);
  const pdf = [...storage.values()].at(-1); assert.equal(Buffer.from(pdf.slice(0, 8)).toString('latin1'), '%PDF-1.4');
  fs.mkdirSync('/tmp/nuvoor-ia', { recursive: true }); fs.writeFileSync('/tmp/nuvoor-ia/COT-0001.pdf', pdf);
  try { execFileSync('pdftotext', ['/tmp/nuvoor-ia/COT-0001.pdf', '/tmp/nuvoor-ia/cot.txt']); const txt = fs.readFileSync('/tmp/nuvoor-ia/cot.txt', 'utf8');
        assert.match(txt, /Cotización COT-0001/); assert.match(txt, /\$42,920/); assert.match(txt, /Stand 3x3/); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  const m = await como(ana, 'nexus_ia_mensajes', { p_platica: (await como(ana, 'nexus_ia_bandeja', { p_negocio: neg, p_filtro: 'todas' })).platicas[0].id });
  assert.equal(m.platica.etiqueta, 'cotizado'); assert.equal(m.cotizaciones[0].estado, 'enviada');
});

await t('el revisor detiene un precio inventado y pasa la plática a una persona', async () => {
  const antes = enviados.length;
  iaRespuestas = [JSON.stringify({ respuesta: 'Para escuelas el stand queda en $12,000 + IVA.', persona: false })];
  await llegaWA(4, '¿Hacen descuento a escuelas?');
  assert.equal(enviados.length, antes, 'no se manda');
  const b = await como(eva, 'nexus_ia_bandeja', { p_negocio: neg, p_filtro: 'persona' });
  assert.match(b.platicas[0].motivo, /precio que no está en tu base \(\$12,000\)/);
  const m = await como(eva, 'nexus_ia_mensajes', { p_platica: b.platicas[0].id });
  assert.equal(m.mensajes.at(-1).estado, 'retenido'); assert.equal(m.mensajes.at(-1).media.propuesta, true);
});

await t('una persona contesta desde la bandeja y cotiza a mano; la IA deja de contestar esa plática', async () => {
  const pl = (await como(eva, 'nexus_ia_bandeja', { p_negocio: neg, p_filtro: 'todas' })).platicas[0].id;
  const r = await (await app(eva, { accion: 'enviar', platica: pl, texto: 'Hola, soy Eva. Te paso el descuento por llamada.', nombre: 'Eva' })).json();
  assert.equal(r.ok, true); assert.equal(enviados.at(-1).body.text.body, 'Hola, soy Eva. Te paso el descuento por llamada.');
  const antes = enviados.length;
  await llegaWA(5, 'Va, gracias'); assert.equal(enviados.length, antes, 'la tomó una persona');
  const c = await (await app(eva, { accion: 'cotizar', platica: pl, partidas: [{ id: gafete, cantidad: 10 }], notas: 'Vigente 15 días', nombre: 'Eva' })).json();
  assert.equal(c.ok, true); assert.equal(c.folio, 'COT-0002'); assert.equal(Number(c.total), 2900);
  const p = await app(eva, { accion: 'pdf', cotizacion: c.cotizacion });
  assert.equal(p.headers.get('content-type'), 'application/pdf');
  fs.writeFileSync('/tmp/nuvoor-ia/COT-0002.pdf', new Uint8Array(await p.arrayBuffer()));
});

await t('error de Meta en palabras (24 horas) y llave vencida marca el canal', async () => {
  const pl = (await como(eva, 'nexus_ia_bandeja', { p_negocio: neg, p_filtro: 'todas' })).platicas[0].id;
  metaFalla = { code: 131047, message: 'Re-engagement message' };
  const r = await (await app(eva, { accion: 'enviar', platica: pl, texto: 'Hola de nuevo' })).json();
  assert.equal(r.ok, false); assert.match(r.error, /24 horas/);
  metaFalla = { code: 190, message: 'Error validating access token EAAabcdefghijklmnop' };
  const r2 = await (await app(eva, { accion: 'enviar', platica: pl, texto: 'Hola' })).json();
  assert.match(r2.error, /venció/); assert.equal(r2.error.includes('EAAabc'), false);
  metaFalla = null;
  assert.equal((await como(ana, 'nexus_ia_canales', { p_negocio: neg })).canales[0].estado, 'error');
});

await t('Messenger e Instagram con la página; el eco de nuestra app no se guarda dos veces', async () => {
  const r = await (await app(ana, { accion: 'conectar_paginas', negocio: neg, token: 'corto' })).json();
  assert.deepEqual(r.conectados, ['Messenger · Expos Lumen', 'Instagram · @exposlumen']);
  const cuerpo = JSON.stringify({ object: 'instagram', entry: [{ id: '1784000', time: 1766350000000, messaging: [{ sender: { id: '9001' }, recipient: { id: '1784000' }, timestamp: 1766350000000, message: { mid: 'ig.1', text: '¿hay estacionamiento?' } }] }] });
  await F.atiende(new Request('https://sb.invalid/f', { method: 'POST', headers: { 'x-hub-signature-256': firma(cuerpo) }, body: cuerpo }));
  const e = enviados.at(-1); assert.equal(e.ruta, 'me/messages'); assert.equal(e.token, 'EAApagina'); assert.equal(e.body.recipient.id, '9001');
  assert.match(e.body.message.text, /puerta 2/);
  const eco = JSON.stringify({ object: 'page', entry: [{ id: '5550001', messaging: [{ sender: { id: '5550001' }, recipient: { id: '9002' }, timestamp: 1766350000000, message: { mid: 'm_eco', is_echo: true, app_id: 111, text: 'hola' } }] }] });
  await F.atiende(new Request('https://sb.invalid/f', { method: 'POST', headers: { 'x-hub-signature-256': firma(eco) }, body: eco }));
  assert.equal(Number((await uno("select count(*) n from nexus_mensajes where id_meta = 'm_eco'")).n), 0);
});

await t('botones separados: Messenger solo, Instagram solo, y aviso si la página no tiene Instagram', async () => {
  const m = await (await app(ana, { accion: 'conectar_paginas', negocio: neg, token: 'corto', solo: 'messenger' })).json();
  assert.deepEqual(m.conectados, ['Messenger · Expos Lumen']);
  const i = await (await app(ana, { accion: 'conectar_paginas', negocio: neg, token: 'corto', solo: 'instagram' })).json();
  assert.deepEqual(i.conectados, ['Instagram · @exposlumen']);
  sinInstagram = true;
  const n = await (await app(ana, { accion: 'conectar_paginas', negocio: neg, token: 'corto', solo: 'instagram' })).json();
  sinInstagram = false;
  assert.equal(n.ok, false); assert.match(n.error, /no tiene una cuenta de Instagram/);
});

await t('número de prueba de Meta: sólo el equipo de Nuvoor; «Pruébalo» con la IA no manda nada', async () => {
  assert.equal((await app(ana, { accion: 'conectar_prueba', negocio: neg, cuenta: '123' })).status, 403);
  const antes = enviados.length;
  iaRespuestas = [JSON.stringify({ respuesta: 'No lo tengo en mi información; te comunico con alguien del equipo.', persona: true, motivo: 'No está en la base' })];
  const p = await (await app(ana, { accion: 'probar', negocio: neg, texto: '¿Puedo llevar a mi perro?' })).json();
  assert.equal(p.retener, true); assert.equal(p.motivo, 'No está en la base');
  const p2 = await (await app(ana, { accion: 'probar', negocio: neg, texto: '¿hay estacionamiento?' })).json();
  assert.equal(p2.de, 'base');
  assert.equal(enviados.length, antes);
});

await t('si Meta no acepta el número, prueba la otra forma del mismo celular y la recuerda (SQL 77)', async () => {
  await db.exec(fs.readFileSync(new URL('../sql/77-nuvoor-ia-numeros.sql', import.meta.url), 'utf8'));
  const wa = (await uno("select id from nexus_canales where red = 'whatsapp'")).id;
  await como(ana, 'nexus_ia_canal_estado', { p_canal: wa, p_estado: 'activo' });   // la prueba de la llave vencida lo dejó en error
  // Argentina: llega 549…, pero en Meta está agregado como 54… (sin el 9).
  metaRechaza.add('5491123456789');
  let antes = enviados.length;
  await llegaWA(20, 'Hola, quiero más información', { de: '5491123456789' });
  assert.deepEqual(enviados.slice(antes).map((e) => e.body.to), ['5491123456789', '541123456789']);
  const pl = (await uno("select id, envio_a from nexus_platicas where contacto = '5491123456789'"));
  assert.equal(pl.envio_a, '541123456789');
  let m = (await uno("select estado from nexus_mensajes where platica_id = $1 and de = 'filtro'", [pl.id]));
  assert.equal(m.estado, 'enviado');
  // La siguiente sale a la primera con la forma que funcionó, también desde la bandeja.
  antes = enviados.length;
  await llegaWA(21, '¿Hay estacionamiento?', { de: '5491123456789' });
  assert.deepEqual(enviados.slice(antes).map((e) => e.body.to), ['541123456789']);
  antes = enviados.length;
  const r = await (await app(eva, { accion: 'enviar', platica: pl.id, texto: 'Te esperamos' })).json();
  assert.equal(r.ok, true); assert.deepEqual(enviados.slice(antes).map((e) => e.body.to), ['541123456789']);
  // Brasil: llega sin el 9 extra y Meta lo quiere con el 9.
  metaRechaza.add('553587654321'); antes = enviados.length;
  await llegaWA(22, 'Hola, quiero más información', { de: '553587654321' });
  assert.deepEqual(enviados.slice(antes).map((e) => e.body.to), ['553587654321', '5535987654321']);
  // Si ninguna forma sirve, se dice en palabras y no se repite sin fin.
  metaRechaza.add('5535912345678'); metaRechaza.add('553512345678'); antes = enviados.length;
  await llegaWA(23, 'Hola, quiero más información', { de: '5535912345678' });
  assert.equal(enviados.length - antes, 2);
  const f = await uno("select m.estado, m.error from nexus_mensajes m join nexus_platicas p on p.id = m.platica_id where p.contacto = '5535912345678' and m.de = 'filtro'");
  assert.equal(f.estado, 'fallo'); assert.match(f.error, /número de prueba/);
  // Un error que no es del número (24 horas) no se reintenta.
  metaFalla = { code: 131047, message: 'Re-engagement message' }; antes = enviados.length;
  await app(eva, { accion: 'enviar', platica: pl.id, texto: 'Hola otra vez' });
  assert.equal(enviados.length - antes, 1);
  metaFalla = null;
});

await t('si NVIDIA retiró el modelo (410), prueba el de respaldo y contesta', async () => {
  ENV.IA_MODELO = 'meta/llama-3.3-70b-instruct'; iaPedidos.length = 0;
  iaRespuestas = [JSON.stringify({ respuesta: 'Sí, el salón tiene aire acondicionado.', persona: false }), JSON.stringify({ ok: true, motivo: '' })];
  const p = await (await app(ana, { accion: 'probar', negocio: neg, texto: '¿El salón tiene aire acondicionado?' })).json();
  delete ENV.IA_MODELO;
  assert.equal(p.texto, 'Sí, el salón tiene aire acondicionado.', JSON.stringify(p)); assert.equal(iaPedidos[0].model, 'openai/gpt-oss-20b');
  retirados.add('openai/gpt-oss-20b'); retirados.add('openai/gpt-oss-120b');
  const q = await (await app(ana, { accion: 'probar', negocio: neg, texto: '¿El salón tiene aire acondicionado?' })).json();
  retirados.delete('openai/gpt-oss-20b'); retirados.delete('openai/gpt-oss-120b');
  assert.equal(q.retener, true); assert.match(q.motivo, /NVIDIA ya no tiene ningún modelo de los conocidos/);
});

await t('sin llave de IA: contesta lo repetido y lo demás pasa a una persona', async () => {
  delete ENV.NVIDIA_API_KEY;
  const d = await F.decide({ texto: '¿Puedo llevar a mi perro?', base: [], clase: 'texto' });
  assert.equal(d.retener, true); assert.match(d.motivo, /IA todavía no está conectada/);
  const a = await F.decide({ texto: '', clase: 'audio', base: [] }); assert.match(a.motivo, /un audio/);
  ENV.NVIDIA_API_KEY = 'nv-prueba';
});

await t('horarios (SQL 79): en horario la IA espera; si nadie contesta, entra sólo con la base y dice por qué', async () => {
  for (const f of ['78-nuvoor-ia-equipo.sql', '79-nuvoor-ia-horarios.sql']) await db.exec(fs.readFileSync(new URL('../sql/' + f, import.meta.url), 'utf8'));
  const abierto = Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((d) => [String(d), { de: '00:00', a: '23:59' }]));
  await como(ana, 'nexus_ia_guarda_horario', { p_negocio: neg, p_activo: true, p_horario: abierto, p_espera: 5 });
  const antes = enviados.length; iaPedidos.length = 0;
  await llegaWA(60, '¿Cuánto cuesta el stand de 3x3?', { de: '5214430000060' });
  assert.equal(enviados.length, antes, 'en horario la IA espera');
  // La Bandeja pregunta antes de tiempo: no contesta nada.
  assert.equal((await (await app(eva, { accion: 'vencidas', negocio: neg })).json()).contestadas, 0);
  await db.exec("update nexus_platicas set ia_espera_hasta = now() - interval '1 second' where ia_espera_hasta is not null");
  const r = await (await app(eva, { accion: 'vencidas', negocio: neg })).json();
  assert.equal(r.contestadas, 1); assert.match(enviados.at(-1).body.text.body, /Stand 3x3 cuesta \$18,000 \+ IVA/);
  const pl = (await como(ana, 'nexus_ia_bandeja', { p_negocio: neg, p_filtro: 'todas' })).platicas.find((x) => x.espera_hasta === null && x.ultimo_texto.startsWith('Stand 3x3'));
  const m = await como(ana, 'nexus_ia_mensajes', { p_platica: pl.id });
  assert.equal(m.mensajes.at(-1).de, 'base'); assert.equal(m.mensajes.at(-1).motivo_ia, 'sin_respuesta');
  assert.equal(iaPedidos.length, 0, 'lo de la base no gasta IA');
  // Lo que no está en la base no lo contesta la IA en horario: pasa a una persona.
  await llegaWA(61, '¿Puedo llevar a mi perro?', { de: '5214430000060' });
  await db.exec("update nexus_platicas set ia_espera_hasta = now() - interval '1 second' where ia_espera_hasta is not null");
  const n = enviados.length;
  await llegaWA(62, '¿Hay de 6x3?', { de: '5214430000061' });   // otro aviso de Meta contesta lo vencido de paso
  assert.equal(enviados.length, n, 'no se mandó nada');
  const p2 = await como(ana, 'nexus_ia_mensajes', { p_platica: pl.id });
  assert.equal(p2.platica.necesita_persona, true); assert.match(p2.platica.motivo, /Nadie del equipo contestó a tiempo y no está en tu base/);
  assert.equal(iaPedidos.length, 0);
});

await t('horarios: fuera de horario contesta la IA con su motivo; el cron necesita su clave', async () => {
  const cerrado = Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((d) => [String(d), { de: '00:00', a: '00:01' }]));
  await como(ana, 'nexus_ia_guarda_horario', { p_negocio: neg, p_activo: true, p_horario: cerrado, p_espera: 5 });
  await llegaWA(63, '¿Hay estacionamiento?', { de: '5214430000063' });
  assert.match(enviados.at(-1).body.text.body, /puerta 2/);
  const pl = (await como(ana, 'nexus_ia_bandeja', { p_negocio: neg, p_filtro: 'todas' })).platicas.find((x) => x.telefono === '+5214430000063' || x.ultimo_texto.includes('puerta 2'));
  assert.equal((await como(ana, 'nexus_ia_mensajes', { p_platica: pl.id })).mensajes.at(-1).motivo_ia, 'fuera_horario');
  const cron = (clave) => F.atiende(new Request('https://sb.invalid/functions/v1/nuvoor-ia', { method: 'POST', headers: { 'x-nuvoor-cron': clave } }));
  assert.equal((await cron('')).status, 403, 'sin clave configurada no entra');
  ENV.NUVOOR_IA_CRON = 'clave-del-cron-de-prueba';
  assert.equal((await cron('otra')).status, 403);
  const c = await cron('clave-del-cron-de-prueba'); assert.equal(c.status, 200); assert.equal((await c.json()).contestadas, 0);
  delete ENV.NUVOOR_IA_CRON;
  await como(ana, 'nexus_ia_guarda_horario', { p_negocio: neg, p_activo: false, p_horario: {}, p_espera: 5 });
});

console.log(`\nFunción nuvoor-ia de punta a punta (${ok} pruebas): OK`);
