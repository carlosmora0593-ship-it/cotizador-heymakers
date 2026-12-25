/* Nuvoor IA versión completa (SQL 76) · bandeja real, cotización, conexión con Meta y «Pruébalo» con IA, con jsdom y sin red.
   Correr:  JSDOM_MODULE=/ruta/a/jsdom node tests/nuvoor-ia-ui.mjs
   Datos de ejemplo inventados. */
import fs from 'node:fs'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const require = createRequire(import.meta.url);
const { JSDOM } = require(process.env.JSDOM_MODULE || 'jsdom');
let ok = 0; const t = async (n, f) => { await f(); ok++; console.log('OK   ', n); };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
async function hasta(fn, ms = 3000) { const t0 = Date.now(); for (;;) { const v = fn(); if (v) return v; if (Date.now() - t0 > ms) throw Error('No llegó: ' + fn); await espera(15); } }

function monta(query = '?demo=1', antes) {
  const dom = new JSDOM('<!doctype html><body><div id="nexus"></div></body>', { runScripts: 'outside-only', url: 'https://qa.invalid/ia/' + query, pretendToBeVisual: true });
  const w = dom.window;
  if (antes) antes(w);
  for (const f of ['ajustes.js', 'respuestas.js', 'nexus.js']) w.eval(fs.readFileSync('public/ia/' + f, 'utf8'));
  const $ = (s) => w.document.querySelector(s), $$ = (s) => [...w.document.querySelectorAll(s)];
  const clic = (s) => { const el = typeof s === 'string' ? $(s) : s; assert.ok(el, 'falta ' + s); el.dispatchEvent(new w.MouseEvent('click', { bubbles: true })); };
  const escribe = (s, v) => { const el = $(s); el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); };
  const envia = (s) => $(s).dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  return { w, $, $$, clic, escribe, envia, texto: () => w.document.body.textContent, cierra: () => w.close() };
}

// Supabase y la función nuvoor-ia de mentira (para la cuenta real, sin ?demo=1).
function falso(rpcs, funcionResp, llamadas) {
  return (w) => {
    w.CONFIG = { SUPABASE_URL: 'https://sb.invalid', SUPABASE_ANON_KEY: 'anon' };
    w.supabase = { createClient: () => ({
      auth: { getSession: async () => ({ data: { session: { user: {}, access_token: 'token-de-ana' } } }), signOut: async () => ({}) },
      rpc: async (n, a) => { llamadas.push([n, a]); const r = rpcs[n]; if (r instanceof Error) return { error: r }; return { data: typeof r === 'function' ? r(a) : r }; } }) };
    w.fetch = async (url, o) => { const d = JSON.parse(o.body); llamadas.push(['fetch', url, d, o.headers.Authorization]);
      const r = funcionResp(d); return { ok: r.status === 200, status: r.status, json: async () => r.body, blob: async () => new w.Blob(['%PDF']) }; };
  };
}
const NEG = { acceso: true, negocios: [{ id: 'n1', nombre: 'Expos Lumen (ejemplo)', giro: 'expos', plan: 'pro', rol: 'dueno' }] };
const BASE = [{ id: 'b1', tipo: 'producto', titulo: 'Stand 3x3', precio: 18000, detalle: '', claves: 'stand', activo: true },
  { id: 'b2', tipo: 'saludo', titulo: 'Saludo', detalle: '¡Hola!', claves: 'A|B', activo: true }];
const BANDEJA = { ia_sola: true, canales: 1, cuentas: { todas: 1, prospecto: 1, solo_info: 0, persona: 0 },
  platicas: [{ id: 'p1', red: 'whatsapp', nombre: 'Laura (ejemplo)', telefono: '+52 443 000 0001', etiqueta: 'prospecto', ia_activa: true, necesita_persona: false, no_leidos: 2, ultimo_texto: '¿Cuánto cuesta?', ultimo_mensaje: new Date().toISOString() }] };
const HILO = { platica: { id: 'p1', red: 'whatsapp', nombre: 'Laura (ejemplo)', etiqueta: 'prospecto', ia_activa: true, necesita_persona: false, ultimo_cliente: new Date().toISOString() },
  mensajes: [{ id: 'm1', de: 'cliente', texto: '¿Cuánto cuesta el stand?', clase: 'texto', estado: 'recibido', creado: new Date().toISOString(), media: {} },
             { id: 'm2', de: 'base', texto: 'Stand 3x3 cuesta $18,000 + IVA.', clase: 'texto', estado: 'leido', creado: new Date().toISOString(), media: {} }], cotizaciones: [] };

await t('ejemplo: bandeja con filtro de prospectos y plática que necesita a una persona', async () => {
  const m = monta(); await hasta(() => m.$$('.pl').length === 5);
  assert.match(m.texto(), /2 canales conectados\. Nuvoor IA contesta sola/);
  m.clic('button[data-fil="persona"]'); await hasta(() => m.$$('.pl').length === 1);
  m.clic('.pl'); await hasta(() => m.$('.m.ret'));
  assert.match(m.texto(), /Necesita a una persona: La IA dio un precio que no está en tu base \(\$12,000\)/);
  assert.match(m.$('.m.ret').textContent, /Propuesta de la IA · no se mandó/);
  m.clic('button[data-a="usar"]'); assert.equal(m.$('[data-k="borrador"]').value, 'Para escuelas el stand queda en $12,000 + IVA.');
  m.escribe('[data-k="borrador"]', 'Para escuelas te paso el precio por llamada.');
  m.clic('button[data-a="enviar"]'); await hasta(() => /Mandado\./.test(m.texto()));
  assert.equal(m.$$('.m.per').at(-1).textContent.includes('Para escuelas te paso el precio por llamada.'), true);
  assert.equal(m.$('[data-k="borrador"]').value, '');
  assert.match(m.$('button[data-a="toma"]').textContent, /Que siga Nuvoor IA/);
  m.clic('button[data-a="toma"]'); await hasta(() => /sigue con esta plática/.test(m.texto()));
  m.cierra();
});

await t('ejemplo: cotizar desde la plática con los precios de la base', async () => {
  const m = monta(); await hasta(() => m.$$('.pl').length === 5);
  m.clic('button[data-pl="p4"]'); await hasta(() => m.$('.hilo .m'));
  m.clic('button[data-a="cotizar"]'); await hasta(() => m.$('.cotiza'));
  m.clic('button[data-a="manda-cot"]'); await hasta(() => /al menos un producto/.test(m.texto()));
  m.escribe('[data-k="cant-d0"]', '2'); m.escribe('[data-k="cant-d4"]', '4');
  assert.equal(m.$('[data-total]').textContent, '$42,920');
  m.clic('button[data-a="manda-cot"]'); await hasta(() => /Mandé la cotización COT-0002 por \$42,920 con IVA/.test(m.texto()));
  assert.ok(m.$('.m.per .pdf')); assert.equal(m.$('select[data-et]').value, 'cotizado');
  m.cierra();
});

await t('cuenta real: abre la plática, contesta por la función nuvoor-ia con la sesión', async () => {
  const ll = []; let falla = 0;
  const m = monta('', falso({ nexus_mis_negocios: NEG, nexus_base_de: BASE, nexus_uso_de: { plan: 'pro', platicas: 0, filtro: 0 }, nexus_ia_bandeja: BANDEJA, nexus_ia_mensajes: HILO },
    (d) => (falla ? { status: 404, body: { code: 'NOT_FOUND' } } : d.accion === 'enviar' ? { status: 200, body: { ok: true } } : { status: 200, body: { ok: true } }), ll));
  await hasta(() => m.$('.pl')); assert.match(m.$('.pl').textContent, /Laura \(ejemplo\)/); assert.equal(m.$('.pl .hr i').textContent, '2');
  m.clic('.pl'); await hasta(() => m.$('.m.nexo'));
  assert.match(m.$('.m.nexo small').textContent, /desde tu base, sin IA/); assert.match(m.$('.m.nexo').textContent, /Leído/);
  m.escribe('[data-k="borrador"]', 'Hola Laura, soy Ana');
  m.clic('button[data-a="enviar"]'); await hasta(() => /Mandado\./.test(m.texto()));
  const f = ll.find((x) => x[0] === 'fetch');
  assert.equal(f[1], 'https://sb.invalid/functions/v1/nuvoor-ia'); assert.equal(f[3], 'Bearer token-de-ana');
  assert.deepEqual({ accion: f[2].accion, platica: f[2].platica, texto: f[2].texto }, { accion: 'enviar', platica: 'p1', texto: 'Hola Laura, soy Ana' });
  falla = 1; m.escribe('[data-k="borrador"]', 'otra'); m.clic('button[data-a="enviar"]');
  await hasta(() => /Falta publicar la función nuvoor-ia en Supabase/.test(m.texto()));
  assert.equal(m.$('[data-k="borrador"]').value, 'otra', 'no se pierde lo escrito');
  m.cierra();
});

await t('sin el SQL 76 la bandeja avisa y «Pruébalo» sigue funcionando', async () => {
  const e = new Error('Could not find the function public.nexus_ia_bandeja(p_negocio, p_filtro)'); e.code = 'PGRST202';
  const ll = [];
  const m = monta('', falso({ nexus_mis_negocios: NEG, nexus_base_de: BASE, nexus_uso_de: { plan: 'pro', platicas: 0, filtro: 0 }, nexus_ia_bandeja: e }, () => ({ status: 200, body: { ok: true, de: 'ia', texto: 'Sí, el stand incluye mesa.' } }), ll));
  await hasta(() => /Falta correr el SQL 76/.test(m.texto()));
  m.clic('button[data-sub="probar"]'); await hasta(() => m.$('form[data-f="prueba"]'));
  m.$('form[data-f="prueba"] input').value = '¿Puedo llevar a mi perro al montaje?'; m.envia('form[data-f="prueba"]');
  await hasta(() => m.$$('.burb.nexo').length);
  assert.match(m.$('.burb.nexo').textContent, /IA revisada/);
  const f = ll.find((x) => x[0] === 'fetch'); assert.equal(f[2].accion, 'probar'); assert.equal(f[2].negocio, 'n1');
  m.cierra();
});

await t('Ajustes → Canales: conectar WhatsApp con la ventana oficial de Meta (registro integrado)', async () => {
  const ll = []; let opciones = null;
  const m = monta('', (w) => {
    falso({ nexus_mis_negocios: NEG, nexus_base_de: BASE, nexus_uso_de: { plan: 'pro', platicas: 0, filtro: 0 }, nexus_ia_bandeja: BANDEJA,
      nexus_ia_canales: { ia_sola: true, es_equipo_nuvoor: false, canales: [] } },
      (d) => d.accion === 'estado' ? { status: 200, body: { ok: true, app_id: '111', config_id: '222', version: 'v23.0', listo: { app: true } } }
        : d.accion === 'conectar_whatsapp' ? { status: 200, body: { ok: true, nombre: 'Expos Lumen · +52 443 000 0000' } } : { status: 400, body: { error: 'no' } }, ll)(w);
    w.FB = { init() {}, login(cb, o) { opciones = o;
      w.dispatchEvent(new w.MessageEvent('message', { origin: 'https://www.facebook.com', data: JSON.stringify({ type: 'WA_EMBEDDED_SIGNUP', event: 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING', data: { phone_number_id: '700800900', messaging_account_ids: ['9'] } }) }));
      w.dispatchEvent(new w.MessageEvent('message', { origin: 'https://otro.invalid', data: JSON.stringify({ type: 'WA_EMBEDDED_SIGNUP', event: 'FINISH', data: { phone_number_id: '666', waba_id: '6' } }) }));
      cb({ authResponse: { code: 'codigo-de-meta' } }); } };
  });
  await hasta(() => m.$('button[data-v="ajustes"]')); m.clic('button[data-v="ajustes"]');
  await hasta(() => m.$('button[data-a="con-wa"]') && !m.$('button[data-a="con-wa"]').disabled);
  assert.ok(!m.$('button[data-aj="nuvoor"]'), 'el cliente no ve la pestaña del equipo de Nuvoor');
  assert.ok(!m.$('form[data-f="prueba-wa"]'), 'el número de prueba es sólo del equipo de Nuvoor');
  assert.ok(!/Lo que falta en Supabase/.test(m.texto()));
  m.clic('button[data-a="con-wa"]'); await hasta(() => /Listo, conecté WhatsApp: Expos Lumen/.test(m.texto()));
  assert.equal(opciones.config_id, '222'); assert.equal(opciones.response_type, 'code'); assert.equal(opciones.extras.version, 'v5');
  const c = ll.find((x) => x[0] === 'fetch' && x[2].accion === 'conectar_whatsapp');
  // Registro v5 con el número que ya usa en su celular (coexistencia): la cuenta llega en messaging_account_ids.
  assert.deepEqual({ code: c[2].code, cuentas: c[2].messaging_account_ids, num: c[2].phone_number_id, co: c[2].coexistencia }, { code: 'codigo-de-meta', cuentas: ['9'], num: '700800900', co: true });
  m.cierra();
});

await t('cada plática muestra su red y la Bandeja filtra por WhatsApp, Messenger e Instagram', async () => {
  const m = monta(); await hasta(() => m.$$('.pl').length === 5);
  assert.equal(m.$$('.pl .pill.fuente').length, 5); assert.match(m.$('.pl').textContent, /WhatsApp/);
  m.clic('button[data-red="instagram"]'); await hasta(() => m.$$('.pl').length === 1);
  assert.match(m.$('.pl').textContent, /Instagram/);
  m.clic('button[data-red="whatsapp"]'); await hasta(() => m.$$('.pl').length === 3);
  assert.ok(m.$('.redes button[disabled]').textContent.includes('TikTok'), 'TikTok aparece como pronto');
  m.clic('button[data-red="todas"]'); await hasta(() => m.$$('.pl').length === 5);
  m.cierra();
});

await t('Ajustes: el dueño invita, cambia roles y quita; el equipo no ve Ajustes; cada plática se asigna', async () => {
  const e = monta('?demo=1&rol=equipo'); await hasta(() => e.$('.pl')); assert.ok(!e.$('button[data-v="ajustes"]')); e.cierra();
  const m = monta(); await hasta(() => m.$('button[data-v="ajustes"]')); m.clic('button[data-v="ajustes"]');
  await hasta(() => m.$('button[data-aj="usuarios"]')); m.clic('button[data-aj="usuarios"]');
  await hasta(() => m.$$('.persona').length === 3);
  assert.match(m.texto(), /Por entrar/); assert.match(m.texto(), /luis@example\.com/);
  assert.ok(m.$('.persona.yo select').disabled, 'el único dueño no puede dejar de serlo');
  m.$('form[data-f="invita"] input[name="correo"]').value = 'rosa@example.com';
  m.$('form[data-f="invita"]').dispatchEvent(new m.w.Event('submit', { bubbles: true, cancelable: true }));
  await hasta(() => /rosa@example\.com/.test(m.texto()));
  m.clic('button[data-a="cancela-inv"]'); await hasta(() => !/luis@example\.com/.test(m.texto()));
  m.cierra();
});

await t('el equipo no ve Plan ni Ajustes; los canales están en Ajustes y lo técnico sólo en Equipo Nuvoor', async () => {
  const e = monta('?demo=1&rol=equipo'); await hasta(() => e.$('.pl')); assert.ok(!e.$('button[data-v="plan"]') && !e.$('button[data-v="ajustes"]')); e.cierra();
  const m = monta(); await hasta(() => m.$('button[data-v="ajustes"]')); m.clic('button[data-v="ajustes"]');
  await hasta(() => m.$$('.canal').length >= 3);
  assert.match(m.texto(), /@expos\.lumen\.ejemplo/); assert.match(m.texto(), /En pausa/);
  assert.ok(!/Lo que falta en Supabase|NUVOOR_IA_LLAVE|Supabase/.test(m.texto()), 'el cliente no ve lo técnico');
  assert.match(m.texto(), /La conexión con Meta todavía no está lista en tu cuenta/);
  m.clic('button[data-aj="nuvoor"]'); await hasta(() => /Lo que falta en Supabase/.test(m.texto())); assert.match(m.texto(), /NUVOOR_IA_LLAVE/);
  assert.ok(m.$('form[data-f="prueba-wa"]'));
  m.clic('button[data-aj="canales"]'); await hasta(() => m.$('button[data-a="con-wa"]'));
  assert.ok(m.$('button[data-a="con-wa"]').disabled, 'sin app de Meta no se puede conectar');
  assert.equal(m.$('button[data-a="con-ms"]').textContent.trim(), 'Conectar Messenger');
  assert.equal(m.$('button[data-a="con-ig"]').textContent.trim(), 'Conectar Instagram');
  assert.ok(!m.$('button[data-a="con-fb"]'), 'ya no hay botón junto de Messenger e Instagram');
  m.clic('button[data-iasola="false"]'); await hasta(() => /alguien de tu equipo la manda/.test(m.texto()));
  m.cierra();
});

await t('horarios: la Bandeja dice quién contesta, la IA espera y cada mensaje dice por qué entró la IA', async () => {
  const m = monta(); await hasta(() => m.$$('.pl').length === 5);
  assert.match(m.texto(), /En horario\s*Si nadie contesta en 5 min, Nuvoor IA contesta lo que está en tu base/);
  assert.match(m.$('button[data-pl="p5"]').textContent, /Nuvoor IA en [1-3] min/);
  m.clic('button[data-pl="p5"]'); await hasta(() => m.$('.msg.espera'));
  assert.match(m.$('.msg.espera').textContent, /Si nadie contesta, Nuvoor IA contesta a las/);
  m.clic('button[data-pl="p1"]'); await hasta(() => /nadie contestó a tiempo/.test(m.$('.hilo').textContent));
  m.clic('button[data-pl="p3"]'); await hasta(() => /fuera de horario · filtro/.test(m.$('.hilo').textContent));
  m.clic('button[data-pl="p4"]'); await hasta(() => m.$('.m.per')); assert.match(m.$('.m.per small').textContent, /^Ana$/);
  m.clic('button[data-a="hoy"]'); await hasta(() => /hoy no trabajas/.test(m.texto()));
  assert.match(m.$('button[data-a="hoy"]').textContent, /Hoy no trabajo/);
  m.clic('button[data-a="sonido"]'); await hasta(() => /Sonido apagado/.test(m.texto()));
  // El dueño ve el aviso del 80% de las respuestas gratis de WhatsApp.
  assert.match(m.texto(), /lleva 846 de 1,000 respuestas gratis del mes \(85%\)/);
  m.cierra();
  const e = monta('?demo=1&rol=equipo'); await hasta(() => e.$('.pl')); assert.ok(!/respuestas gratis/.test(e.texto()), 'el equipo no ve el medidor'); e.cierra();
});

await t('Ajustes → Horarios y Resumen; Plan con el medidor de WhatsApp', async () => {
  const m = monta(); await hasta(() => m.$('button[data-v="ajustes"]')); m.clic('button[data-v="ajustes"]');
  await hasta(() => m.$('button[data-aj="horarios"]')); m.clic('button[data-aj="horarios"]');
  await hasta(() => m.$('form[data-f="horario"]'));
  assert.equal(m.$$('.dia').length, 7); assert.equal(m.$$('.dia.cerrado').length, 1, 'el domingo está cerrado');
  assert.match(m.texto(), /Quién trabaja hoy/); assert.match(m.texto(), /Sofía \(ejemplo\)Equipo\s*Hoy no/);
  const f = m.$('form[data-f="horario"]');
  f.querySelector('input[name="de1"]').value = '18:00'; f.querySelector('input[name="a1"]').value = '09:00';
  f.dispatchEvent(new m.w.Event('submit', { bubbles: true, cancelable: true }));
  await hasta(() => /La hora de cierre va después/.test(m.texto()));
  const g = m.$('form[data-f="horario"]');
  g.querySelector('input[name="de1"]').value = '08:00'; g.querySelector('input[name="a1"]').value = '17:00';
  g.querySelector('select[name="espera"]').value = '10';
  g.dispatchEvent(new m.w.Event('submit', { bubbles: true, cancelable: true }));
  await hasta(() => /guardé tu horario/.test(m.texto()));
  assert.equal(m.$('form[data-f="horario"] select[name="espera"]').value, '10');
  m.clic('button[data-hoyde="u3"]'); await hasta(() => /Sofía \(ejemplo\)Equipo\s*Trabaja hoy/.test(m.texto()));
  m.clic('button[data-aj="resumen"]'); await hasta(() => m.$('.tabla'));
  const filas = m.$$('.tabla tbody tr'); assert.equal(filas.length, 3);
  assert.match(filas[0].textContent, /Ana \(ejemplo\)\s*18\s*3 min\s*54\s*6/);
  assert.match(filas.at(-1).textContent, /Nuvoor IA\s*27\s*al instante\s*61\s*9/);
  m.clic('button[data-v="plan"]'); await hasta(() => /Respuestas de WhatsApp del mes/.test(m.texto()));
  assert.match(m.texto(), /846 de 1,000 gratis/); assert.match(m.texto(), /Vas en 85% de las respuestas gratis del mes/);
  m.cierra();
});

await t('el SQL 76 está igual en Lab → Base de datos y con su señal', async () => {
  const lab = fs.readFileSync('public/lab.html', 'utf8');
  const tag = lab.match(/<script data-sql76>window\.__MIGRACIONES\.push\(([\s\S]*?)\);<\/script>/);
  assert.ok(tag, 'falta el SQL 76 en el Lab');
  const mig = JSON.parse(tag[1].replace(/<\\\//g, '</'));
  assert.equal(mig.archivo, '76-nuvoor-ia-canales.sql');
  assert.equal(mig.sql, fs.readFileSync('sql/76-nuvoor-ia-canales.sql', 'utf8'));
  assert.match(lab, /"76-nuvoor-ia-canales\.sql":\s*"nuvoor_ia_canales_disponible"/);
  const t77 = lab.match(/<script data-sql77>window\.__MIGRACIONES\.push\(([\s\S]*?)\);<\/script>/);
  assert.ok(t77, 'falta el SQL 77 en el Lab');
  assert.equal(JSON.parse(t77[1].replace(/<\\\//g, '</')).sql, fs.readFileSync('sql/77-nuvoor-ia-numeros.sql', 'utf8'));
  assert.match(lab, /"77-nuvoor-ia-numeros\.sql":\s*"nuvoor_ia_numeros_disponible"/);
});

await t('la dirección vieja /nexus/ reenvía a /ia/ con lo que traiga después', async () => {
  const html = fs.readFileSync('public/nexus/index.html', 'utf8');
  assert.match(html, /noindex/); assert.match(html, /url=\.\.\/ia\//);
  let a = null;
  const js = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  new Function('location', js)({ search: '?x=1', hash: '#y', replace: (u) => { a = u; } });
  assert.equal(a, '../ia/?x=1#y');
  assert.ok(fs.existsSync('public/ia/index.html') && fs.existsSync('public/ia/img/nuvoor-ia.webp'));
});

console.log(`\n${ok} pruebas OK`);
