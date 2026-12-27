/* Función nuvoor-ia + agenda de Nuvoor Health & Fitness (SQL 102), con el consultorio simulado. Sin red: Meta es de mentira;
   la base es Postgres real (PGlite). Correr:
     PGLITE_MODULE=/ruta/pglite/dist/index.js node --experimental-strip-types --no-warnings tests/nuvoor-crm-salud.mjs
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



/* ---------- El consultorio de Health & Fitness, simulado (SQL 102 vive en la rama health-fitness) ---------- */
const SALUD = { ligado: true, servicios: [{ id: 's-nutri', nombre: 'Consulta de nutrición', minutos: 45, precio: 650, con: [{ id: 'p-ana', nombre: 'Lic. Ana Ruiz (ejemplo)' }] },
    { id: 's-fisio', nombre: 'Fisioterapia', minutos: 60, precio: 500, con: [] }],   // sin profesional: no se ofrece
  ocupadas: new Set(), citas: [], llamadas: [] };
const manana = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit' }).format(Date.now() + 864e5);
const isoMX = (dia, h) => new Date(dia + 'T' + String(h).padStart(2, '0') + ':00:00-06:00').toISOString();
const fetchBase = globalThis.fetch;
globalThis.fetch = async (url, o = {}) => {
  const u = new URL(String(url));
  if (u.host === 'sb.invalid' && u.pathname.startsWith('/rest/v1/rpc/salud_crm_')) {
    const n = u.pathname.split('/').pop(), a = JSON.parse(o.body || '{}');
    SALUD.llamadas.push({ n, a, servicio: (o.headers?.Authorization || '').endsWith('servicio') });
    if (!SALUD.ligado) return n === 'salud_crm_servicios' ? resp(200, { ligado: false }) : resp(403, { message: 'SIN_LIGA', code: '42501' });
    if (n === 'salud_crm_servicios') return resp(200, { ligado: true, servicios: SALUD.servicios });
    if (n === 'salud_crm_libres') {
      if (a.p_dia !== manana() || a.p_servicio !== 's-nutri') return resp(200, []);
      return resp(200, [10, 11, 12, 13].map((h) => ({ profesional_id: 'p-ana', profesional: 'Lic. Ana Ruiz (ejemplo)', inicia: isoMX(a.p_dia, h), termina: isoMX(a.p_dia, h) }))
        .filter((x) => !SALUD.ocupadas.has(x.inicia)));
    }
    if (n === 'salud_crm_agenda') {
      if (!a.p_nombre || String(a.p_telefono).replace(/\D/g, '').length < 10) return resp(200, { ok: false, motivo: 'datos' });
      if (SALUD.ocupadas.has(a.p_inicia)) return resp(200, { ok: false, motivo: 'ocupado' });
      SALUD.ocupadas.add(a.p_inicia); SALUD.citas.push(a);
      return resp(200, { ok: true, cita_id: 'c' + SALUD.citas.length, inicia: a.p_inicia, servicio: 'Consulta de nutrición', con: 'Lic. Ana Ruiz (ejemplo)', precio: 650 });
    }
  }
  return fetchBase(url, o);
};
await app(ana, { accion: 'conectar_whatsapp', negocio: neg, code: 'codigo-de-meta', waba_id: '9', phone_number_id: '700800900' });
await app(ana, { accion: 'conectar_paginas', negocio: neg, token: 'corto' });
const ultimo = () => enviados.at(-1);
const textoEnviado = (e) => e.body.text?.body || e.body.message?.text || '';
const llegaMS = async (n, texto) => {
  const cuerpo = JSON.stringify({ object: 'page', entry: [{ id: '5550001', messaging: [{ sender: { id: '9300' }, recipient: { id: '5550001' }, timestamp: 1766350000000, message: { mid: 'ms.s' + n, text: texto } }] }] });
  return F.atiende(new Request('https://sb.invalid/f', { method: 'POST', headers: { 'x-hub-signature-256': firma(cuerpo) }, body: cuerpo }));
};
const ia = (respuesta, extra = {}) => [JSON.stringify(Object.assign({ respuesta, persona: false, motivo: '', cotizar: [] }, extra)), '{"ok": true, "motivo": ""}'];

await t('ligado: la IA ve servicios en línea y horas libres del consultorio, con quien atiende; sin motivo de consulta', async () => {
  const c = await F.citasSalud(neg, (n, a) => fetch('https://sb.invalid/rest/v1/rpc/' + n, { method: 'POST', headers: { Authorization: 'Bearer servicio' }, body: JSON.stringify(a) }).then((r) => r.json()));
  assert.equal(c.salud, true); assert.equal(c.servicios.length, 1, 'un servicio sin profesional no se ofrece');
  assert.deepEqual(c.libres.map((x) => x.codigo), ['H1', 'H2', 'H3', 'H4']);
  assert.match(c.libres[0].clave, /T10:00$/);
  const tx = F.citasEnTexto(c, 'whatsapp');
  assert.match(tx, /Consulta de nutrición \(45 min, \$650\)/); assert.match(tx, /H1 = Consulta de nutrición, .* 10:00, con Lic\. Ana Ruiz/);
  assert.match(tx, /Nunca preguntes el motivo de la consulta/);
  assert.doesNotMatch(F.citasEnTexto(c, 'whatsapp'), /teléfono de 10 dígitos/, 'en WhatsApp el teléfono es el del chat');
  assert.match(F.citasEnTexto(c, 'messenger'), /teléfono de 10 dígitos/);
});

await t('WhatsApp: agenda en el consultorio con nombre y el teléfono del chat, y sólo después confirma', async () => {
  iaRespuestas = ia('Hola, para nutrición tengo mañana a las 10:00 o a las 11:00 con la Lic. Ana Ruiz (ejemplo). ¿A nombre de quién la aparto?');
  await llegaWA(1, 'Hola, quiero una cita con la nutrióloga', { de: '5214430000051' });
  assert.match(textoEnviado(ultimo()), /10:00 o a las 11:00/);
  assert.equal(SALUD.citas.length, 0);
  iaRespuestas = ia('Listo, Laura: tu consulta de nutrición quedó mañana a las 10:00 con la Lic. Ana Ruiz (ejemplo). Cuesta $650.', { cita: { horario: 'H1', nombre: 'Laura Méndez' } });
  await llegaWA(2, 'La de las 10, a nombre de Laura Méndez', { de: '5214430000051' });
  assert.equal(SALUD.citas.length, 1);
  assert.deepEqual([SALUD.citas[0].p_servicio, SALUD.citas[0].p_profesional, SALUD.citas[0].p_nombre, SALUD.citas[0].p_telefono], ['s-nutri', 'p-ana', 'Laura Méndez', '5214430000051']);
  assert.equal(Object.keys(SALUD.citas[0]).includes('p_motivo'), false, 'no se manda motivo ni nada de salud');
  assert.match(textoEnviado(ultimo()), /^Listo, Laura: tu cita de consulta de nutrición quedó el .* a las 10:00 con Lic\. Ana Ruiz \(ejemplo\)\. El costo es de \$650\./);
  assert.ok(SALUD.llamadas.every((x) => x.servicio), 'sólo con la llave de servicio, nunca con la sesión del navegador');
  if (process.env.SALUD_DUMP) fs.writeFileSync(process.env.SALUD_DUMP, JSON.stringify((await db.query("select m.de, m.texto, m.creado from nexus_mensajes m join nexus_platicas p on p.id = m.platica_id where p.contacto = '5214430000051' order by m.creado")).rows));
  const nx = await uno("select count(*)::int n from nexus_citas").catch(() => ({ n: 0 }));
  assert.equal(nx.n, 0, 'no se duplica en las citas propias de Nuvoor CRM');
});

await t('si el horario se ocupó al agendar, no confirma: ofrece otras horas', async () => {
  iaRespuestas = ia('Te aparto mañana a las 11:00 con la Lic. Ana Ruiz (ejemplo).', { cita: { horario: 'H1', nombre: 'Pedro Gil' } });
  SALUD.ocupadas.add(isoMX(manana(), 11));     // alguien la tomó en el consultorio mientras tanto
  // La lista que ve la IA ya se armó antes con la hora libre: simulamos que se ocupa justo al agendar.
  const antes = SALUD.ocupadas; SALUD.ocupadas = new Set([...antes].filter((x) => x !== isoMX(manana(), 11)));
  const fb = globalThis.fetch; let cambio = false;
  globalThis.fetch = async (url, o = {}) => { if (!cambio && String(url).endsWith('/salud_crm_agenda')) { cambio = true; SALUD.ocupadas.add(isoMX(manana(), 11)); } return fb(url, o); };
  await llegaWA(3, 'Mejor a las 11 a nombre de Pedro Gil', { de: '5214430000052' });
  globalThis.fetch = fb;
  const tx = textoEnviado(ultimo());
  assert.match(tx, /Ese horario se acaba de ocupar/); assert.doesNotMatch(tx, /11:00 con/); assert.match(tx, /12:00 con Lic\. Ana Ruiz/);
  assert.equal(SALUD.citas.length, 1, 'no quedó otra cita');
});

await t('urgencia: dice que llame al 911, no agenda y pasa la plática a una persona', async () => {
  const n = SALUD.citas.length, pedidos = iaPedidos.length;
  await llegaWA(4, 'Es urgente, tengo dolor en el pecho y no puedo respirar', { de: '5214430000053' });
  assert.equal(textoEnviado(ultimo()), F.TEXTO_URGENCIA);
  assert.equal(iaPedidos.length, pedidos, 'ni siquiera se le pregunta a la IA');
  assert.equal(SALUD.citas.length, n);
  const pl = await uno("select necesita_persona, motivo from nexus_platicas where contacto = '5214430000053'");
  assert.equal(pl.necesita_persona, true); assert.match(pl.motivo, /urgencia/);
});

await t('Messenger: pide teléfono; sin teléfono válido no se agenda', async () => {
  iaRespuestas = ia('Te la aparto a las 12:00 con la Lic. Ana Ruiz (ejemplo).', { cita: { horario: 'H1', nombre: 'Sofía Paz', telefono: '123' } });
  const n = SALUD.citas.length;
  await llegaMS(1, 'La de las 12 a nombre de Sofía Paz');
  assert.equal(SALUD.citas.length, n);
  assert.match(textoEnviado(ultimo()), /teléfono de 10 dígitos/);
  iaRespuestas = ia('Listo, Sofía: quedó mañana a las 12:00 con la Lic. Ana Ruiz (ejemplo).', { cita: { horario: 'H1', nombre: 'Sofía Paz', telefono: '443 000 0099' } });
  await llegaMS(2, 'Mi teléfono es 443 000 0099');
  assert.equal(SALUD.citas.at(-1).p_telefono, '4430000099'); assert.equal(SALUD.citas.at(-1).p_inicia, isoMX(manana(), 12));
  assert.match(textoEnviado(ultimo()), /^Listo, Sofía: tu cita/);
});

await t('sin liga o apagada: todo sigue como antes, con las citas de Nuvoor CRM', async () => {
  SALUD.ligado = false;
  assert.equal(await F.citasSalud(neg, (n, a) => fetch('https://sb.invalid/rest/v1/rpc/' + n, { method: 'POST', headers: { Authorization: 'Bearer servicio' }, body: JSON.stringify(a) }).then((r) => r.json())), null);
  iaRespuestas = ia('Te aparto mañana a las 13:00.', { cita: { horario: 'H4', nombre: 'Luis' } });
  const n = SALUD.citas.length;
  await llegaWA(5, 'Quiero cita a las 13', { de: '5214430000054' });
  assert.equal(SALUD.citas.length, n, 'sin liga no se toca el consultorio');
  // Sin el SQL 102 (la función no existe) también regresa null.
  assert.equal(await F.citasSalud(neg, async () => { throw new Error('PGRST202'); }), null);
  SALUD.ligado = true;
});

console.log('Función nuvoor-ia con la agenda de Health & Fitness: OK');
