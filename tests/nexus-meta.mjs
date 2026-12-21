/* Nexus · lo que se entiende de Meta (supabase/functions/_shared/nexus-meta.ts) sin red ni Deno.
   Correr:  node --experimental-strip-types tests/nexus-meta.mjs
   Datos inventados; los formatos siguen la documentación de Meta (WhatsApp Cloud API, Messenger e Instagram). */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
const M = await import('../supabase/functions/_shared/nexus-meta.ts');
let ok = 0; const t = async (n, f) => { await f(); ok++; console.log('OK   ', n); };

await t('firma de Meta: válida, alterada y ausente', async () => {
  const cuerpo = Buffer.from('{"object":"page","entry":[]}');
  const firma = 'sha256=' + crypto.createHmac('sha256', 'secreto-de-prueba').update(cuerpo).digest('hex');
  assert.equal(await M.firmaValida('secreto-de-prueba', new Uint8Array(cuerpo), firma), true);
  assert.equal(await M.firmaValida('otro', new Uint8Array(cuerpo), firma), false);
  assert.equal(await M.firmaValida('secreto-de-prueba', new Uint8Array(Buffer.from(cuerpo + ' ')), firma), false);
  assert.equal(await M.firmaValida('secreto-de-prueba', new Uint8Array(cuerpo), null), false);
  assert.equal(await M.firmaValida('', new Uint8Array(cuerpo), firma), false);
});

await t('WhatsApp: texto, foto, ubicación, botón y palomitas', () => {
  const ev = M.leeWebhook({ object: 'whatsapp_business_account', entry: [{ id: '1', changes: [{ field: 'messages', value: {
    messaging_product: 'whatsapp', metadata: { display_phone_number: '524430000000', phone_number_id: '100200300400' },
    contacts: [{ profile: { name: 'Laura Prueba' }, wa_id: '5214430000001' }],
    messages: [
      { from: '5214430000001', id: 'wamid.1', timestamp: '1766350000', type: 'text', text: { body: 'Hola' } },
      { from: '5214430000001', id: 'wamid.2', timestamp: '1766350001', type: 'image', image: { id: '987', mime_type: 'image/jpeg', caption: 'Así la quiero' } },
      { from: '5214430000001', id: 'wamid.3', timestamp: '1766350002', type: 'location', location: { latitude: 19.7, longitude: -101.19, name: 'Taller' } },
      { from: '5214430000001', id: 'wamid.4', timestamp: '1766350003', type: 'interactive', interactive: { type: 'button_reply', button_reply: { id: 'x', title: 'Sí, la acepto' } } },
    ],
    statuses: [{ id: 'wamid.S', status: 'read', timestamp: '1766350004', recipient_id: '5214430000001' },
      { id: 'wamid.F', status: 'failed', errors: [{ code: 131026, title: 'Message undeliverable' }] }],
  } }] }] });
  const ms = ev.filter((e) => e.kind === 'mensaje');
  assert.equal(ms.length, 4);
  assert.deepEqual(ms[0], { kind: 'mensaje', tipo: 'whatsapp', canal: '100200300400', contacto: '5214430000001', nombre: 'Laura Prueba', telefono: '+5214430000001', id_meta: 'wamid.1', clase: 'texto', texto: 'Hola', media: {}, instante: 1766350000, eco: false });
  assert.equal(ms[1].clase, 'imagen'); assert.equal(ms[1].media.id, '987'); assert.equal(ms[1].texto, 'Así la quiero');
  assert.equal(ms[2].clase, 'ubicacion'); assert.equal(ms[2].media.lat, 19.7);
  assert.equal(ms[3].texto, 'Sí, la acepto');
  const es = ev.filter((e) => e.kind === 'estado');
  assert.deepEqual(es[0], { kind: 'estado', id_meta: 'wamid.S', estado: 'leido', error: '' });
  assert.equal(es[1].estado, 'fallo'); assert.match(es[1].error, /undeliverable/);
});

await t('Messenger: mensaje, adjunto, eco y lo que no es mensaje', () => {
  const ev = M.leeWebhook({ object: 'page', entry: [{ id: '555000111', time: 1, messaging: [
    { sender: { id: '6000001' }, recipient: { id: '555000111' }, timestamp: 1766350000123, message: { mid: 'm_1', text: '¿Hacen lonas?' } },
    { sender: { id: '6000001' }, recipient: { id: '555000111' }, timestamp: 1766350001000, message: { mid: 'm_2', attachments: [{ type: 'image', payload: { url: 'https://scontent.xx.fbcdn.net/v/foto.jpg' } }] } },
    { sender: { id: '555000111' }, recipient: { id: '6000001' }, timestamp: 1766350002000, message: { mid: 'm_3', text: 'Sí, de 13 oz', is_echo: true } },
    { sender: { id: '6000001' }, recipient: { id: '555000111' }, timestamp: 1766350003000, read: { watermark: 1 } },
  ] }] });
  assert.equal(ev.length, 3);
  assert.equal(ev[0].tipo, 'messenger'); assert.equal(ev[0].canal, '555000111'); assert.equal(ev[0].contacto, '6000001'); assert.equal(ev[0].instante, 1766350000);
  assert.equal(ev[1].clase, 'imagen'); assert.match(ev[1].media.url, /fbcdn/);
  assert.equal(ev[2].eco, true); assert.equal(ev[2].contacto, '6000001'); assert.equal(ev[2].canal, '555000111');
});

await t('Instagram: messaging y changes, sin borrados', () => {
  const ev = M.leeWebhook({ object: 'instagram', entry: [{ id: '17841400000000001', time: 1, messaging: [
    { sender: { id: '7000001' }, recipient: { id: '17841400000000001' }, timestamp: 1766350000000, message: { mid: 'ig_1', text: 'Precio de 50 playeras' } },
    { sender: { id: '7000001' }, recipient: { id: '17841400000000001' }, timestamp: 1766350000000, message: { mid: 'ig_2', is_deleted: true } },
  ], changes: [{ field: 'messages', value: { sender: { id: '7000002' }, recipient: { id: '17841400000000001' }, timestamp: '1766350005', message: { mid: 'ig_3', text: 'Hola' } } }] }] });
  assert.deepEqual(ev.map((e) => [e.tipo, e.id_meta, e.contacto]), [['instagram', 'ig_1', '7000001'], ['instagram', 'ig_3', '7000002']]);
});

await t('Algo que no es de Meta no se convierte en mensajes', () => {
  assert.deepEqual(M.leeWebhook(null), []);
  assert.deepEqual(M.leeWebhook({ object: 'otra', entry: [{}] }), []);
  assert.deepEqual(M.leeWebhook({ object: 'whatsapp_business_account', entry: [{ changes: [{ field: 'messages', value: { metadata: { phone_number_id: 'abc' }, messages: [{ from: '1', id: 'x', type: 'text', text: { body: 'y' } }] } }] }] }), []);
});

await t('Armar el envío por canal', () => {
  const w = M.armaEnvio('whatsapp', '100200300400', '5214430000001', '  Listo  ', 'EAAtoken');
  assert.equal(w.url, 'https://graph.facebook.com/v21.0/100200300400/messages');
  assert.deepEqual(w.body, { messaging_product: 'whatsapp', recipient_type: 'individual', to: '5214430000001', type: 'text', text: { preview_url: false, body: 'Listo' } });
  const m = M.armaEnvio('messenger', '555000111', '6000001', 'Hola', 'EAAtoken', 'v22.0');
  assert.equal(m.url, 'https://graph.facebook.com/v22.0/555000111/messages');
  assert.deepEqual(m.body, { recipient: { id: '6000001' }, messaging_type: 'RESPONSE', message: { text: 'Hola' } });
  assert.equal(M.armaEnvio('instagram', '17841400000000001', '7000001', 'Hola', 'EAAtoken').url, 'https://graph.facebook.com/v21.0/me/messages');
  assert.equal(M.armaEnvio('instagram', '17841400000000001', '7000001', 'Hola', 'IGAAtoken').url, 'https://graph.instagram.com/v21.0/17841400000000001/messages');
  assert.throws(() => M.armaEnvio('instagram', '1784', '7000001', 'x'.repeat(1001), 'IG'), /máximo 1000/);
  assert.throws(() => M.armaEnvio('whatsapp', '1../x', '1', 'hola', 't'), /no son válidos/);
  assert.throws(() => M.armaEnvio('whatsapp', '123', '1', '   ', 't'), /Escribe/);
  assert.equal(M.armaEnvio('whatsapp', '123', '1', 'a', 't', '../x').url, 'https://graph.facebook.com/v21.0/123/messages');
});

await t('Respuestas y errores de Meta', () => {
  assert.equal(M.idEnviado('whatsapp', { messages: [{ id: 'wamid.X' }] }), 'wamid.X');
  assert.equal(M.idEnviado('messenger', { recipient_id: '1', message_id: 'm_X' }), 'm_X');
  assert.match(M.errorMeta({ error: { code: 190 } }), /llave de Meta venció/);
  assert.match(M.errorMeta({ error: { code: 10, error_subcode: 2018278 } }), /permiso/);
  assert.match(M.errorMeta({ error: { code: 131047 } }), /24 horas/);
  assert.doesNotMatch(M.errorMeta({ error: { message: 'bad token EAAB1234567890abcdef' } }), /EAAB1234567890/);
});

await t('Sólo se bajan adjuntos de los servidores de Meta', () => {
  assert.equal(M.urlAdjuntoPermitida('https://scontent.xx.fbcdn.net/v/a.jpg'), true);
  assert.equal(M.urlAdjuntoPermitida('https://lookaside.fbsbx.com/ig_messaging_cdn/?asset_id=1'), true);
  assert.equal(M.urlAdjuntoPermitida('http://scontent.xx.fbcdn.net/a.jpg'), false);
  assert.equal(M.urlAdjuntoPermitida('https://fbcdn.net.ejemplo.com/a.jpg'), false);
  assert.equal(M.urlAdjuntoPermitida('https://169.254.169.254/latest'), false);
});
console.log('\n' + ok + ' pruebas OK');
