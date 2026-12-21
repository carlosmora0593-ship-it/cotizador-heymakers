// Nexus · lo que se entiende de Meta (WhatsApp, Messenger e Instagram) sin tocar la red.
// Lo usa la función nexus-meta y lo prueba tests/nexus-meta.mjs (Node 22, sin Deno).
// Sin llaves aquí: los tokens viven en los secretos de Supabase.

export type Tipo = 'whatsapp' | 'messenger' | 'instagram';
export type EventoMensaje = {
  kind: 'mensaje'; tipo: Tipo; canal: string; contacto: string; nombre: string; telefono: string;
  id_meta: string; clase: string; texto: string; media: Record<string, unknown>; instante: number; eco: boolean;
};
export type EventoEstado = { kind: 'estado'; id_meta: string; estado: 'enviado' | 'entregado' | 'leido' | 'fallo'; error: string };
export type Evento = EventoMensaje | EventoEstado;

const txt = (v: unknown, max: number) => String(v ?? '').slice(0, max);
const soloNumeros = (v: unknown) => /^[0-9]{1,30}$/.test(String(v ?? ''));

// ---------- Firma X-Hub-Signature-256 ----------
// Meta firma el cuerpo EXACTO con el App Secret. Se compara en tiempo constante.
export async function firmaValida(secreto: string, cuerpo: Uint8Array, encabezado: string | null): Promise<boolean> {
  if (!secreto || !encabezado || !/^sha256=[0-9a-f]{64}$/i.test(encabezado.trim())) return false;
  const llave = await crypto.subtle.importKey('raw', new TextEncoder().encode(secreto), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const firma = new Uint8Array(await crypto.subtle.sign('HMAC', llave, cuerpo));
  const esperado = [...firma].map((b) => b.toString(16).padStart(2, '0')).join('');
  const recibido = encabezado.trim().slice(7).toLowerCase();
  let dif = 0;
  for (let i = 0; i < 64; i++) dif |= esperado.charCodeAt(i) ^ recibido.charCodeAt(i);
  return dif === 0;
}

// ---------- WhatsApp Cloud API ----------
function claseWhatsApp(m: any): { clase: string; texto: string; media: Record<string, unknown> } {
  const t = String(m?.type || '');
  const med = (o: any, extra: Record<string, unknown> = {}) => ({ id: txt(o?.id, 80), mime: txt(o?.mime_type, 80), ...extra });
  switch (t) {
    case 'text': return { clase: 'texto', texto: txt(m.text?.body, 4096), media: {} };
    case 'image': return { clase: 'imagen', texto: txt(m.image?.caption, 1024), media: med(m.image) };
    case 'sticker': return { clase: 'sticker', texto: '', media: med(m.sticker) };
    case 'audio': return { clase: 'audio', texto: '', media: med(m.audio, { voz: !!m.audio?.voice }) };
    case 'video': return { clase: 'video', texto: txt(m.video?.caption, 1024), media: med(m.video) };
    case 'document': return { clase: 'documento', texto: txt(m.document?.caption, 1024), media: med(m.document, { nombre: txt(m.document?.filename, 120) }) };
    case 'location': {
      const l = m.location || {};
      return { clase: 'ubicacion', texto: txt([l.name, l.address].filter(Boolean).join(' · '), 300), media: { lat: Number(l.latitude) || 0, lng: Number(l.longitude) || 0 } };
    }
    case 'contacts': {
      const c = (m.contacts || [])[0] || {};
      return { clase: 'contacto', texto: txt([c.name?.formatted_name, c.phones?.[0]?.phone].filter(Boolean).join(' · '), 200), media: {} };
    }
    case 'reaction': return { clase: 'reaccion', texto: txt(m.reaction?.emoji, 16), media: { a: txt(m.reaction?.message_id, 200) } };
    case 'button': return { clase: 'texto', texto: txt(m.button?.text, 1024), media: {} };
    case 'interactive': {
      const r = m.interactive?.button_reply || m.interactive?.list_reply || {};
      return { clase: 'texto', texto: txt(r.title, 1024), media: {} };
    }
    default: return { clase: 'otro', texto: '', media: {} };
  }
}
const ESTADO_WA: Record<string, EventoEstado['estado']> = { sent: 'enviado', delivered: 'entregado', read: 'leido', failed: 'fallo' };

function whatsapp(body: any, out: Evento[]) {
  for (const e of body.entry || []) for (const ch of e.changes || []) {
    if (ch.field !== 'messages') continue;
    const v = ch.value || {}, canal = String(v.metadata?.phone_number_id || '');
    if (!soloNumeros(canal)) continue;
    const nombres: Record<string, string> = {};
    for (const c of v.contacts || []) nombres[String(c.wa_id)] = txt(c.profile?.name, 80);
    for (const m of v.messages || []) {
      const contacto = String(m.from || '');
      if (!soloNumeros(contacto) || !m.id) continue;
      const k = claseWhatsApp(m);
      out.push({ kind: 'mensaje', tipo: 'whatsapp', canal, contacto, nombre: nombres[contacto] || '', telefono: '+' + contacto,
        id_meta: txt(m.id, 200), clase: k.clase, texto: k.texto, media: k.media, instante: Number(m.timestamp) || 0, eco: false });
    }
    for (const s of v.statuses || []) {
      const estado = ESTADO_WA[String(s.status)];
      if (!estado || !s.id) continue;
      const er = (s.errors || [])[0];
      out.push({ kind: 'estado', id_meta: txt(s.id, 200), estado, error: er ? txt(er.error_data?.details || er.message || er.title, 300) : '' });
    }
  }
}

// ---------- Messenger e Instagram (mismo formato de «messaging») ----------
function claseAdjunto(a: any): { clase: string; media: Record<string, unknown> } {
  const t = String(a?.type || ''), url = txt(a?.payload?.url, 2000);
  if (t === 'image') return { clase: a?.payload?.sticker_id ? 'sticker' : 'imagen', media: { url } };
  if (t === 'audio') return { clase: 'audio', media: { url } };
  if (t === 'video') return { clase: 'video', media: { url } };
  if (t === 'file') return { clase: 'documento', media: { url } };
  if (t === 'location') return { clase: 'ubicacion', media: { lat: Number(a?.payload?.coordinates?.lat) || 0, lng: Number(a?.payload?.coordinates?.long) || 0 } };
  return { clase: 'otro', media: url ? { url } : {} };
}

function messaging(tipo: Tipo, cuenta: string, ev: any, out: Evento[]) {
  const msg = ev?.message, postback = ev?.postback;
  if (!msg && !postback) return;                        // leídos, entregas, reacciones de otros: no son mensajes
  if (msg?.is_deleted || msg?.is_unsupported) return;
  const eco = !!msg?.is_echo;
  const contacto = String(eco ? ev.recipient?.id : ev.sender?.id || '');
  const canal = String(cuenta || (eco ? ev.sender?.id : ev.recipient?.id) || '');
  if (!soloNumeros(contacto) || !soloNumeros(canal)) return;
  const id = txt(msg?.mid || postback?.mid || '', 200);
  if (!id) return;
  let clase = 'texto', texto = txt(msg?.text ?? postback?.title ?? '', 4096), media: Record<string, unknown> = {};
  const adj = (msg?.attachments || [])[0];
  if (adj && !msg?.text) { const k = claseAdjunto(adj); clase = k.clase; media = k.media; }
  else if (msg?.quick_reply && !texto) texto = txt(msg.quick_reply.payload, 1024);
  const ms = Number(ev.timestamp) || 0;
  out.push({ kind: 'mensaje', tipo, canal, contacto, nombre: '', telefono: '', id_meta: id, clase, texto, media,
    instante: ms > 1e12 ? Math.floor(ms / 1000) : ms, eco });
}

function pagina(tipo: Tipo, body: any, out: Evento[]) {
  for (const e of body.entry || []) {
    const cuenta = String(e.id || '');
    for (const ev of e.messaging || []) messaging(tipo, cuenta, ev, out);
    // Instagram también puede llegar como «changes» con field messages.
    for (const ch of e.changes || []) if (ch.field === 'messages' && ch.value) messaging(tipo, cuenta, ch.value, out);
  }
}

export function leeWebhook(body: any): Evento[] {
  const out: Evento[] = [];
  if (!body || typeof body !== 'object') return out;
  if (body.object === 'whatsapp_business_account') whatsapp(body, out);
  else if (body.object === 'page') pagina('messenger', body, out);
  else if (body.object === 'instagram') pagina('instagram', body, out);
  return out;
}

// ---------- Mandar ----------
export const LIMITE: Record<Tipo, number> = { whatsapp: 4096, messenger: 2000, instagram: 1000 };

export function armaEnvio(tipo: Tipo, canal: string, contacto: string, texto: string, token: string, version = 'v21.0') {
  if (!soloNumeros(canal) || !soloNumeros(contacto)) throw new Error('El canal o el contacto no son válidos');
  if (!/^v\d{1,2}\.\d$/.test(version)) version = 'v21.0';
  const t = String(texto || '').trim();
  if (!t) throw new Error('Escribe el mensaje');
  if (t.length > LIMITE[tipo]) throw new Error('El mensaje es muy largo para ' + (tipo === 'whatsapp' ? 'WhatsApp' : tipo === 'messenger' ? 'Messenger' : 'Instagram') + ' (máximo ' + LIMITE[tipo] + ' letras)');
  if (tipo === 'whatsapp') return {
    url: 'https://graph.facebook.com/' + version + '/' + canal + '/messages',
    body: { messaging_product: 'whatsapp', recipient_type: 'individual', to: contacto, type: 'text', text: { preview_url: false, body: t } },
  };
  // Instagram con «Instagram Login» usa graph.instagram.com; con la página de Facebook, graph.facebook.com.
  const host = tipo === 'instagram' && /^IG/.test(token) ? 'graph.instagram.com' : 'graph.facebook.com';
  return {
    url: 'https://' + host + '/' + version + '/' + (tipo === 'instagram' && host === 'graph.facebook.com' ? 'me' : canal) + '/messages',
    body: { recipient: { id: contacto }, messaging_type: 'RESPONSE', message: { text: t } },
  };
}

// El id que devuelve Meta al mandar.
export function idEnviado(tipo: Tipo, r: any): string {
  return txt(tipo === 'whatsapp' ? r?.messages?.[0]?.id : r?.message_id, 200);
}

// Un error de Meta en palabras de la imprenta (sin llaves ni ids internos).
export function errorMeta(r: any): string {
  const e = r?.error || {};
  const code = Number(e.code), sub = Number(e.error_subcode);
  if (code === 190) return 'La llave de Meta venció o no es válida. Hay que pegar una nueva en los secretos de Supabase';
  if (code === 10 || code === 200) return 'Meta no dio permiso para mandar este mensaje. Revisa los permisos de la app';
  if (code === 131047 || sub === 2018278) return 'Pasaron más de 24 horas desde el último mensaje del cliente';
  if (code === 131026) return 'Ese número no puede recibir mensajes de WhatsApp';
  if (code === 131056 || code === 4 || code === 80007) return 'Van demasiados mensajes seguidos; Meta pidió esperar';
  return txt(String(e.message || 'Meta no aceptó el mensaje').replace(/(EAA|IG)[A-Za-z0-9]{10,}/g, '[oculta]'), 240);
}

// Hosts de donde se pueden bajar adjuntos de Messenger e Instagram.
export function urlAdjuntoPermitida(u: string): boolean {
  try {
    const x = new URL(u);
    return x.protocol === 'https:' && /(^|\.)(fbcdn\.net|fbsbx\.com|cdninstagram\.com|facebook\.com)$/.test(x.hostname);
  } catch { return false; }
}
