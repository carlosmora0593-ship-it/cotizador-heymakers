/* Función nuvoor-ia con el SQL 95 (Nuvoor CRM): anuncios, mensajes programados y reparto. Sin red: Meta es de mentira;
   la base es Postgres real (PGlite). Correr:
     PGLITE_MODULE=/ruta/pglite/dist/index.js node --experimental-strip-types --no-warnings tests/nuvoor-crm-funcion.mjs
   Datos inventados; los formatos siguen la documentación de Meta (referral de anuncios en WhatsApp, Messenger e Instagram). */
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
for (const f of ['75-nexus-producto.sql', '76-nuvoor-ia-canales.sql', '77-nuvoor-ia-numeros.sql', '78-nuvoor-ia-equipo.sql', '79-nuvoor-ia-horarios.sql', '81-nuvoor-ia-personalidad.sql', '82-nuvoor-ia-embudo.sql', '84-nuvoor-ia-pedidos.sql', '95-nuvoor-crm-ventas.sql']) await db.exec(fs.readFileSync(new URL('../sql/' + f, import.meta.url), 'utf8'));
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


ENV.NUVOOR_IA_CRON = 'clave-del-cron-de-prueba-123';
const cron = (clave = ENV.NUVOOR_IA_CRON) => F.atiende(new Request('https://sb.invalid/functions/v1/nuvoor-ia', { method: 'POST', headers: { 'x-nuvoor-cron': clave } }));
await app(ana, { accion: 'conectar_whatsapp', negocio: neg, code: 'codigo-de-meta', waba_id: '9', phone_number_id: '700800900' });
await app(ana, { accion: 'conectar_paginas', negocio: neg, token: 'corto' });

await t('anuncios: se lee de qué anuncio viene cada mensaje (WhatsApp, Messenger, Instagram)', async () => {
  assert.deepEqual(F.anuncioDe('whatsapp', { source_type: 'ad', source_id: '120201', headline: 'Stands para expo', source_url: 'https://fb.me/xyz' }),
    { id: '120201', titulo: 'Stands para expo', red: 'facebook' });
  assert.equal(F.anuncioDe('whatsapp', { source_type: 'ad', source_id: '7', source_url: 'https://www.instagram.com/p/abc' }).red, 'instagram');
  assert.equal(F.anuncioDe('whatsapp', { source_type: 'post', source_id: '7' }), null, 'una publicación no es anuncio');
  assert.equal(F.anuncioDe('messenger', { source: 'ADS', ad_id: '330303', ads_context_data: { ad_title: 'Reel' } }).titulo, 'Reel');
  assert.equal(F.anuncioDe('instagram', { source: 'ADS', ad_id: '330303' }).red, 'instagram');
  assert.equal(F.anuncioDe('messenger', { source: 'SHORTLINK', ref: 'x' }), null);
  assert.equal(F.anuncioDe('whatsapp', { source_type: 'ad', source_id: 'id con espacios' }), null);
  const ev = F.leeWebhook({ object: 'page', entry: [{ id: '5550001', messaging: [{ sender: { id: '9100' }, recipient: { id: '5550001' }, timestamp: 1,
    referral: { source: 'ADS', type: 'OPEN_THREAD', ad_id: '440404', ads_context_data: { ad_title: 'Promo escuelas' } } }] }] });
  assert.deepEqual(ev, [{ kind: 'anuncio', tipo: 'messenger', canal: '5550001', contacto: '9100', anuncio: { id: '440404', titulo: 'Promo escuelas', red: 'facebook' } }]);
});

await t('anuncios: el cliente que llega por un anuncio de WhatsApp queda con ese anuncio y sale en el ranking', async () => {
  await llegaWA(1, 'Hola, vi su anuncio', { de: '5214430000031', msg: { referral: { source_type: 'ad', source_id: '120201', headline: 'Stands para expo', source_url: 'https://fb.me/x' } } });
  const pl = await uno("select anuncio_id, anuncio_titulo, anuncio_red from nexus_platicas where contacto = '5214430000031'");
  assert.deepEqual(pl, { anuncio_id: '120201', anuncio_titulo: 'Stands para expo', anuncio_red: 'facebook' });
  const r = await como(ana, 'nexus_ia_anuncios', { p_negocio: neg, p_mes: null, p_red: 'facebook' });
  assert.equal(r.filas[0].anuncio, '120201'); assert.equal(r.filas[0].prospectos, 1);
});

await t('programados: sale una sola vez por el cron, con su autor; el cron necesita su clave', async () => {
  const pl = (await uno("select id from nexus_platicas where contacto = '5214430000031'")).id;
  const p = await como(ana, 'nexus_ia_programa', { p_platica: pl, p_texto: 'Hola Laura, ¿pudiste ver la cotización?', p_cuando: new Date(Date.now() + 3600e3).toISOString() });
  await db.query("update nexus_programados set cuando = now() - interval '1 minute' where id = $1", [p.id]);
  assert.equal((await cron('clave-equivocada')).status, 403);
  const antes = enviados.length;
  const [r1, r2] = await Promise.all([cron(), cron()]);                  // dos a la vez
  const j1 = await r1.json(), j2 = await r2.json();
  assert.equal(j1.programados + j2.programados, 1);
  assert.equal((await (await cron()).json()).programados, 0);
  const nuevos = enviados.slice(antes).filter((e) => e.body.text?.body === 'Hola Laura, ¿pudiste ver la cotización?');
  assert.equal(nuevos.length, 1, 'no sale dos veces');
  const m = await uno("select de, estado, id_meta, autor_nombre from nexus_mensajes where texto = 'Hola Laura, ¿pudiste ver la cotización?'");
  assert.equal(m.de, 'persona'); assert.equal(m.estado, 'enviado'); assert.match(m.id_meta, /^wamid\.out/); assert.equal(m.autor_nombre, 'Ana');
  assert.equal((await uno('select estado from nexus_programados where id = $1', [p.id])).estado, 'enviado');
});

await t('programados: cancelado no sale; si Meta falla queda como falló y no se reintenta solo', async () => {
  const pl = (await uno("select id from nexus_platicas where contacto = '5214430000031'")).id;
  const a = await como(ana, 'nexus_ia_programa', { p_platica: pl, p_texto: 'Este lo cancelo', p_cuando: new Date(Date.now() + 3600e3).toISOString() });
  const b = await como(ana, 'nexus_ia_programa', { p_platica: pl, p_texto: 'A este Meta le dice que no', p_cuando: new Date(Date.now() + 3600e3).toISOString() });
  await como(ana, 'nexus_ia_programado_cancela', { p_id: a.id });
  await db.query("update nexus_programados set cuando = now() - interval '1 minute' where estado = 'pendiente'");
  const antes = enviados.length;
  metaFalla = { code: 131047, message: 'Re-engagement message' };
  await cron(); metaFalla = null; await cron();
  const mandados = enviados.slice(antes).map((e) => e.body.text?.body);
  assert.equal(mandados.includes('Este lo cancelo'), false);
  assert.equal(mandados.filter((x) => x === 'A este Meta le dice que no').length, 1);
  assert.equal((await uno('select estado from nexus_programados where id = $1', [b.id])).estado, 'fallo');
  assert.equal((await uno('select estado from nexus_programados where id = $1', [a.id])).estado, 'cancelado');
});

await t('reparto: con reparto automático, el chat nuevo queda con alguien del equipo; la Bandeja abierta también manda los programados', async () => {
  await como(ana, 'nexus_ia_guarda_reparto', { p_negocio: neg, p_auto: true, p_modo: 'turnos' });
  await llegaWA(2, 'Hola', { de: '5214430000032' });
  await llegaWA(3, 'Hola', { de: '5214430000033' });
  const a = (await uno("select asignada_a from nexus_platicas where contacto = '5214430000032'")).asignada_a;
  const b = (await uno("select asignada_a from nexus_platicas where contacto = '5214430000033'")).asignada_a;
  assert.deepEqual(new Set([a, b]), new Set([ana, eva]));
  const pl = (await uno("select id from nexus_platicas where contacto = '5214430000032'")).id;
  const p = await como(eva, 'nexus_ia_programa', { p_platica: pl, p_texto: 'Sale desde la bandeja', p_cuando: new Date(Date.now() + 3600e3).toISOString() });
  await db.query("update nexus_programados set cuando = now() - interval '1 minute' where id = $1", [p.id]);
  const r = await (await app(eva, { accion: 'vencidas', negocio: neg })).json();
  assert.equal(r.programados, 1);
});

console.log(`Función nuvoor-ia con anuncios, programados y reparto (${ok} pruebas): OK`);
