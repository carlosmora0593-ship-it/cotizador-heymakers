// Nexus · fase 1: la bandeja de Mensajes de Nuvoor Imprenta.
//
// Una sola dirección para todo (https://<proyecto>.supabase.co/functions/v1/nexus-meta):
//  · GET  ?hub.mode=subscribe…   Meta comprueba el webhook con META_VERIFY_TOKEN.
//  · POST con X-Hub-Signature-256  Meta avisa de mensajes y palomitas. Se revisa la firma con META_APP_SECRET.
//  · POST con la sesión de la app  {accion:'enviar'|'media'|'estado'} desde la pantalla Mensajes.
//
// Secretos (los pega Carlos en Supabase; nunca en el repo):
//   META_APP_SECRET, META_VERIFY_TOKEN, WHATSAPP_TOKEN, PAGE_TOKEN,
//   opcionales: INSTAGRAM_TOKEN, INSTAGRAM_APP_SECRET, META_GRAPH_VERSION.
//   Para un canal con llave propia: WHATSAPP_TOKEN_<id del número>, PAGE_TOKEN_<id de la página>, INSTAGRAM_TOKEN_<id>.
// Requiere el SQL 72. La verificación JWT de la puerta va apagada (config.toml): Meta no manda sesión.
import { armaEnvio, errorMeta, firmaValida, idEnviado, leeWebhook, urlAdjuntoPermitida, type Tipo } from '../_shared/nexus-meta.ts';

const SB = (Deno.env.get('SUPABASE_URL') || '').replace(/\/+$/, ''), SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
const ANON = Deno.env.get('SUPABASE_ANON_KEY') || SERVICE;
const VERSION = Deno.env.get('META_GRAPH_VERSION') || 'v21.0';
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization,content-type,apikey,x-client-info', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' };
const json = (status: number, data: unknown) => new Response(JSON.stringify(data), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

class Falla extends Error { constructor(m: string, public status = 400) { super(m); } }

async function rpc(nombre: string, datos: unknown, token?: string) {
  const r = await fetch(SB + '/rest/v1/rpc/' + nombre, {
    method: 'POST',
    headers: { apikey: token ? ANON : SERVICE, Authorization: 'Bearer ' + (token || SERVICE), 'Content-Type': 'application/json' },
    body: JSON.stringify(datos), signal: AbortSignal.timeout(12000),
  });
  const d = r.status === 204 ? null : await r.json().catch(() => null);
  if (!r.ok) {
    const sinPermiso = r.status === 401 || r.status === 403 || d?.code === '42501';
    throw new Falla(String(d?.message || 'No se pudo consultar la base').slice(0, 240), sinPermiso ? 403 : d?.code === 'PGRST202' ? 503 : 409);
  }
  return d;
}

function token(tipo: Tipo, canal: string): string {
  const base = tipo === 'whatsapp' ? 'WHATSAPP_TOKEN' : tipo === 'messenger' ? 'PAGE_TOKEN' : 'INSTAGRAM_TOKEN';
  const t = Deno.env.get(base + '_' + canal) || Deno.env.get(base) || (tipo === 'instagram' ? Deno.env.get('PAGE_TOKEN_' + canal) || Deno.env.get('PAGE_TOKEN') : '') || '';
  if (!t) throw new Falla('Falta la llave de ' + (tipo === 'whatsapp' ? 'WhatsApp' : tipo === 'messenger' ? 'Messenger' : 'Instagram') + ' en los secretos de Supabase', 503);
  return t;
}

// ---------- Meta → Nuvoor ----------
async function webhook(req: Request) {
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (bytes.byteLength > 1_000_000) return new Response('grande', { status: 413 });
  const firma = req.headers.get('x-hub-signature-256');
  const secretos = [Deno.env.get('META_APP_SECRET') || '', Deno.env.get('INSTAGRAM_APP_SECRET') || ''].filter(Boolean);
  let valida = false;
  for (const s of secretos) if (await firmaValida(s, bytes, firma)) { valida = true; break; }
  if (!valida) return new Response('firma', { status: 401 });
  let body: unknown;
  try { body = JSON.parse(new TextDecoder().decode(bytes)); } catch { return new Response('ok', { status: 200 }); }
  let fallo = false;
  for (const ev of leeWebhook(body)) {
    try {
      if (ev.kind === 'mensaje') {
        const { kind: _k, ...p } = ev;
        await rpc('nexus_recibe', { p });
      } else {
        await rpc('nexus_estado_envio', { p_id_meta: ev.id_meta, p_estado: ev.estado, p_error: ev.error });
      }
    } catch (e) {
      console.error('nexus-meta', (e as Error).message);
      fallo = true;
    }
  }
  // Si la base no contestó, Meta reintenta; los repetidos se ignoran por id_meta.
  return new Response(fallo ? 'reintenta' : 'EVENT_RECEIVED', { status: fallo ? 500 : 200 });
}

// ---------- La app → Meta ----------
async function enviar(sesion: string, d: any) {
  const p = await rpc('nexus_prepara_envio', { p_conv: d.conversacion, p_texto: d.texto, p_nombre: String(d.nombre || '').slice(0, 60) }, sesion);
  const tipo = p.tipo as Tipo;
  let idMeta = '', error = '';
  try {
    const t = token(tipo, p.canal);
    const envio = armaEnvio(tipo, p.canal, p.contacto, p.texto, t, VERSION);
    const r = await fetch(envio.url, { method: 'POST', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify(envio.body), signal: AbortSignal.timeout(15000) });
    const res = await r.json().catch(() => ({}));
    if (!r.ok) error = errorMeta(res); else idMeta = idEnviado(tipo, res);
    if (r.ok && !idMeta) error = 'Meta no confirmó el envío';
  } catch (e) {
    error = e instanceof Falla ? e.message : 'No se pudo hablar con Meta. Intenta otra vez';
  }
  await rpc('nexus_resultado_envio', { p_mensaje: p.mensaje_id, p_id_meta: idMeta, p_error: error });
  return json(200, { ok: !error, mensaje_id: p.mensaje_id, estado: error ? 'fallo' : 'enviado', error });
}

async function media(sesion: string, d: any) {
  const m = await rpc('nexus_media_de', { p_mensaje: d.mensaje }, sesion);
  const tipo = m.tipo as Tipo, info = m.media || {};
  let url = '', auth: Record<string, string> = {};
  if (tipo === 'whatsapp' && /^[0-9]{1,40}$/.test(String(info.id || ''))) {
    const t = token('whatsapp', String(m.canal || ''));
    const r = await fetch('https://graph.facebook.com/' + VERSION + '/' + info.id, { headers: { Authorization: 'Bearer ' + t }, signal: AbortSignal.timeout(10000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.url) throw new Falla('Meta ya no tiene ese archivo (WhatsApp los guarda unos días)', 404);
    url = j.url; auth = { Authorization: 'Bearer ' + t };
  } else if (typeof info.url === 'string' && urlAdjuntoPermitida(info.url)) {
    url = info.url;
  } else throw new Falla('Ese mensaje no trae archivo', 404);
  const r = await fetch(url, { headers: auth, signal: AbortSignal.timeout(20000) });
  if (!r.ok || !r.body) throw new Falla('Meta ya no tiene ese archivo', 404);
  const largo = Number(r.headers.get('content-length') || 0);
  if (largo > 16 * 1024 * 1024) throw new Falla('El archivo pesa más de 16 MB; ábrelo en el teléfono', 413);
  return new Response(r.body, { status: 200, headers: { ...CORS, 'Content-Type': r.headers.get('content-type') || 'application/octet-stream', 'Cache-Control': 'private, max-age=300' } });
}

// Para Ajustes › Mensajes: qué llaves ya están puestas (sí/no, nunca el valor).
async function estado(sesion: string) {
  const puede = await rpc('nexus_puedo_conectar', {}, sesion);
  const hay = (n: string) => !!Deno.env.get(n);
  return json(200, {
    ok: true, puede_conectar: puede === true,
    llaves: { app_secret: hay('META_APP_SECRET'), verify_token: hay('META_VERIFY_TOKEN'), whatsapp: hay('WHATSAPP_TOKEN'), messenger: hay('PAGE_TOKEN'), instagram: hay('INSTAGRAM_TOKEN') || hay('PAGE_TOKEN') },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    if (!SB || !SERVICE) throw new Falla('La función no está configurada', 503);
    if (req.method === 'GET') {
      const u = new URL(req.url), vt = Deno.env.get('META_VERIFY_TOKEN') || '';
      if (u.searchParams.get('hub.mode') === 'subscribe' && vt && u.searchParams.get('hub.verify_token') === vt)
        return new Response(u.searchParams.get('hub.challenge') || '', { status: 200 });
      return new Response('no', { status: 403 });
    }
    if (req.method !== 'POST') return new Response('no', { status: 405 });
    if (req.headers.has('x-hub-signature-256')) return await webhook(req);
    const sesion = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    if (!sesion || sesion === ANON) throw new Falla('Inicia sesión', 401);
    const d = await req.json().catch(() => ({}));
    if (d.accion === 'enviar') return await enviar(sesion, d);
    if (d.accion === 'media') return await media(sesion, d);
    if (d.accion === 'estado') return await estado(sesion);
    throw new Falla('Acción desconocida', 400);
  } catch (e) {
    const f = e instanceof Falla ? e : new Falla('Algo falló. Intenta otra vez', 500);
    if (!(e instanceof Falla)) console.error('nexus-meta', (e as Error).message);
    return json(f.status, { ok: false, error: f.message });
  }
});
