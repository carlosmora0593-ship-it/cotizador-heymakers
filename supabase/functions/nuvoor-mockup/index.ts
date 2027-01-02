// Nuvoor CRM · mockups con foto real (SQL 180).
// Hace dos cosas:
//   1. Pinta: pone el diseño del cliente sobre la foto de la prenda. Se lo pide la función nuvoor-ia con la llave de servicio.
//   2. Atiende el link que recibe el cliente (app.nuvoor.mx/mockup/#clave). No hay sesión: lo que protege es la clave al azar
//      de ese mockup, que vence. Con ella sólo se ve, se mueve y se aprueba ese mockup; nunca un teléfono ni otra plática.
// Las fotos están en la carpeta privada «nuvoor-ia»: el cliente recibe una liga firmada que dura minutos.
// Publicar con Verify JWT apagado. No necesita secretos nuevos.
import "./motor.js";
import { lee, aJPEG, tipoDe, NoSeLee } from "./imagenes.js";

const M = (globalThis as any).NuvoorMotor;
const DENO = (globalThis as any).Deno;
const env = (k: string): string => (DENO ? DENO.env.get(k) || "" : ((globalThis as any).__NUVOOR_IA_ENV || {})[k] || "");
const SB = () => env("SUPABASE_URL").replace(/\/+$/, "");
const SERVICIO = () => env("SUPABASE_SERVICE_ROLE_KEY");
const ANON = () => env("SUPABASE_ANON_KEY") || SERVICIO();
const CARPETA = "/storage/v1/object/nuvoor-ia/";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization,content-type,apikey,x-client-info", "Access-Control-Allow-Methods": "POST,OPTIONS" };
const json = (status: number, data: any) => new Response(JSON.stringify(data), { status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });
class Falla extends Error { status: number; constructor(m: string, status = 400) { super(m); this.status = status; } }
const igualSeguro = (a: string, b: string) => { if (!a || !b || a.length !== b.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i); return x === 0; };
const LADO = 960;                       // lado mayor de la foto que se manda al chat
const MAX_FOTO = 8 * 1024 * 1024;

async function rpc(nombre: string, datos: any, sesion = ""): Promise<any> {
  const r = await fetch(SB() + "/rest/v1/rpc/" + nombre, { method: "POST", signal: AbortSignal.timeout(12000),
    headers: { apikey: sesion ? ANON() : SERVICIO(), Authorization: "Bearer " + (sesion || SERVICIO()), "Content-Type": "application/json" }, body: JSON.stringify(datos || {}) });
  const d = r.status === 204 ? null : await r.json().catch(() => null);
  if (!r.ok) {
    if (d?.code === "PGRST202") throw new Falla("Falta correr el SQL 180 en Lab → Base de datos", 503);
    throw new Falla(String(d?.message || "No se pudo consultar la base").slice(0, 200), r.status === 401 || r.status === 403 || d?.code === "42501" ? 403 : 409);
  }
  return d;
}
const llaves = (mime?: string) => ({ apikey: SERVICIO(), Authorization: "Bearer " + SERVICIO(), ...(mime ? { "Content-Type": mime } : {}) });
async function baja(ruta: string): Promise<Uint8Array> {
  const r = await fetch(SB() + CARPETA + ruta, { headers: llaves(), signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Falla("Esa foto ya no está guardada", 410);
  const b = new Uint8Array(await r.arrayBuffer()); if (b.length > MAX_FOTO) throw new Falla("La foto pesa más de 8 MB", 413); return b;
}
async function sube(ruta: string, b: Uint8Array, mime: string) {
  const r = await fetch(SB() + CARPETA + ruta, { method: "POST", headers: { ...llaves(mime), "x-upsert": "true" }, body: b as any, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Falla("No pude guardar la foto", 503);
}
async function firma(ruta: string, seg = 900): Promise<string> {
  const r = await fetch(SB() + "/storage/v1/object/sign/nuvoor-ia/" + ruta, { method: "POST", headers: llaves("application/json"), body: JSON.stringify({ expiresIn: seg }), signal: AbortSignal.timeout(10000) });
  const j = await r.json().catch(() => ({})); if (!r.ok || !j.signedURL) throw new Falla("No pude abrir la foto", 503);
  return SB() + "/storage/v1" + (String(j.signedURL).startsWith("/") ? "" : "/") + j.signedURL;
}

// ---------- Acomodo: sólo números dentro de lo posible ----------
export function limpiaAcomodo(a: any) {
  if (!a || typeof a !== "object") return null;
  const n = (v: any, min: number, max: number, def: number) => { const x = Number(v); return Number.isFinite(x) ? Math.round(M.lim(x, min, max) * 1e5) / 1e5 : def; };
  if (![a.cx, a.cy, a.w].every((v) => Number.isFinite(Number(v)))) return null;
  const e = Array.isArray(a.esq) && a.esq.length === 4 ? a.esq : [];
  return { cx: n(a.cx, -.1, 1.1, .5), cy: n(a.cy, -.1, 1.1, .5), w: n(a.w, .02, 1.6, .3), giro: n(a.giro, -180, 180, 0), curva: n(a.curva, -1, 1, 0), pliegue: n(a.pliegue, 0, 1.5, 1),
    esq: [0, 1, 2, 3].map((i) => [n(e[i]?.[0], -1, 1, 0), n(e[i]?.[1], -1, 1, 0)]) };
}

// ---------- ¿Es un diseño o la foto de una prenda? Cuando no es claro se le pregunta al cliente ----------
export function clasifica(im: any) {
  const e = Math.min(1, 480 / Math.max(im.width, im.height)), g = M.escala(im, im.width * e, im.height * e), a = g.data, w = g.width, h = g.height;
  let plano = 0; for (let y = 1; y < h; y++) for (let x = 1; x < w; x++) { const i = (y * w + x) * 4; let d = 0; for (let k = 0; k < 3; k++) d = Math.max(d, Math.abs(a[i + k] - a[i - 4 + k]), Math.abs(a[i + k] - a[i - w * 4 + k])); if (d <= 3) plano++; }
  plano /= (w - 1) * (h - 1); const d = M.diseno(g, false);
  if (d.transp > .02 || (d.conFondo && plano > .82)) return "diseno";
  return d.conFondo ? "duda" : "foto";
}
async function revisa(d: any) {
  const b = await baja(String(d.ruta)), im = await lee(b), tipo = clasifica(im);
  // Si puede ser una prenda, de una vez se mide: así pintar después tarda menos.
  const an = tipo === "diseno" ? null : M.analiza(im, { max: 720 });
  return json(200, { ok: true, tipo, ancho: im.width, alto: im.height, bytes: b.length, ...(an ? { medidas: M.medidas(an), seguro: an.seguro, nota: an.nota, color: M.nombreColor(an) } : {}) });
}

// ---------- Pintar ----------
export function arma(foto: any, dis: any, t: any, max = LADO) {
  const an = M.analiza(foto, { max, medidas: t.medidas, centro: Array.isArray(t.centro) ? t.centro : undefined }), ds = M.diseno(dis, t.quita_fondo !== false, 1000);
  const A = limpiaAcomodo(t.acomodo) || limpiaAcomodo(t.acomodo_base && { ...t.acomodo_base, ...(t.acomodo_base.r ? { w: Math.min(t.acomodo_base.w, t.acomodo_base.w * t.acomodo_base.r / ds.r) } : {}) }) || M.acomoda(an, ds.r, t.zona || "pecho");
  const propia = !!t.propia, ancho = an.M ? an.M.ancho : .6, cm = Number(t.ancho_cm) || 54;
  const r = M.pinta(an, ds, A, { tec: M.TEC[t.tecnica] ? t.tecnica : "dtf", color: t.color || "", ppcm: ancho * an.W / cm });
  const pierde = M.pierde(an, ds, t.color || ""), nota: string[] = [];
  if (!an.seguro && propia) nota.push(an.nota || "no distingo bien la prenda");
  if (pierde > .3) nota.push("parte del diseño es casi del color de la tela");
  if (ds.px < A.w * an.W * .9) nota.push("el diseño viene en baja calidad");
  return { im: r.c, A, seguro: an.seguro || !propia, nota: nota.join("; "), pierde, cm: Math.round(A.w / ancho * cm * 10) / 10, alto_cm: Math.round(A.w / ancho * cm * ds.r * 10) / 10, conFondo: ds.conFondo };
}
async function pinta(id: string, max = LADO) {
  const t = await rpc("nexus_mockup_trabajo", { p_id: id });
  if (!t || !t.diseno_ruta || !t.foto_ruta) throw new Falla("Falta el diseño o la foto de la prenda", 409);
  const [fb, db] = await Promise.all([baja(t.foto_ruta), baja(t.diseno_ruta)]);
  const x = arma(await lee(fb), await lee(db), t, max), j = aJPEG(x.im, 84), ruta = t.negocio_id + "/mockups/" + crypto.randomUUID() + ".jpg";
  await sube(ruta, j, "image/jpeg");
  const bytes = db.length + (t.propia ? fb.length : 0) + j.length;
  const g = await rpc("nexus_mockup_guarda", { p_id: id, p_platica: null, p: { resultado_ruta: ruta, acomodo: x.A, seguro: x.seguro, nota: x.nota, cm: x.cm, bytes, ...(t.estado === "abierto" ? { estado: "listo", paso: "" } : {}) } });
  return { ...g, cm: x.cm, alto_cm: x.alto_cm, pierde: x.pierde, conFondo: x.conFondo };
}

// ---------- Lo que ve quien abre el link (o la persona del equipo) ----------
async function vista(m: any, equipo = false) {
  const t = await rpc("nexus_mockup_trabajo", { p_id: m.id }), movible = !!(t.foto_ruta && t.diseno_ruta);
  const [foto, diseno, imagen] = await Promise.all([movible ? firma(t.foto_ruta) : "", movible ? firma(t.diseno_ruta) : "", t.resultado_ruta ? firma(t.resultado_ruta) : ""]);
  return { negocio: t.negocio, titulo: t.titulo, pieza: t.pieza || "", precio: t.precio == null ? null : Number(t.precio), cantidad: t.cantidad, estado: t.estado, vence: t.vence, aprobado_el: t.aprobado_el,
    foto, diseno, imagen, medidas: t.medidas || null, centro: t.centro || null, acomodo: t.acomodo, acomodo_base: t.acomodo_base || null, zona: t.zona, tecnica: t.tecnica, cm: t.cm, color: t.color, quita_fondo: t.quita_fondo, ancho_cm: Number(t.ancho_cm), propia: t.propia, seguro: t.seguro, nota: t.nota,
    ...(equipo ? { id: t.id, prenda_id: t.prenda_id, cliente: t.cliente, link: liga(t.token), vencido: t.vencido } : {}) };
}
export const liga = (token: string) => (env("NUVOOR_APP_URL") || "https://app.nuvoor.mx").replace(/\/+$/, "") + "/mockup/#" + token;
const delLink = async (t: any) => { const m = await rpc("nexus_mockup_por_token", { p_token: String(t || "") }); if (!m) throw new Falla("Este link ya venció o no existe. Pídele otro al negocio por el chat.", 404); return m; };
const cantidadDe = (v: any) => { const n = Math.round(Number(v)); return n >= 1 && n <= 100000 ? n : null; };
const cambios = (d: any) => { const a = limpiaAcomodo(d.acomodo); return { ...(a ? { acomodo: a } : {}), ...(typeof d.quita_fondo === "boolean" ? { quita_fondo: d.quita_fondo } : {}), ...(cantidadDe(d.cantidad) ? { cantidad: cantidadDe(d.cantidad) } : {}) }; };

async function avisa(id: string) {
  const r = await fetch(SB() + "/functions/v1/nuvoor-ia", { method: "POST", signal: AbortSignal.timeout(40000), headers: { ...llaves("application/json"), "x-nuvoor-interno": SERVICIO() }, body: JSON.stringify({ accion: "mockup_aprobado", id }) });
  return r.ok ? await r.json().catch(() => ({})) : {};
}
const publicas: Record<string, (d: any) => Promise<Response>> = {
  ver: async (d) => json(200, { ok: true, ...(await vista(await delLink(d.t))) }),
  guarda: async (d) => { await delLink(d.t); await rpc("nexus_mockup_acomoda", { p_token: d.t, p: cambios(d) }); return json(200, { ok: true }); },
  aprueba: async (d) => {
    const m = await delLink(d.t);
    if (m.estado !== "aprobado") {
      await rpc("nexus_mockup_acomoda", { p_token: d.t, p: { ...cambios(d), final: true } });
      const a = await rpc("nexus_mockup_aprueba", { p_id: m.id, p_por: "link", p_cantidad: cantidadDe(d.cantidad) });
      if (!a.ya) {
        // Aunque la foto final no se pudiera pintar, lo aprobado ya quedó guardado con su lugar y su tamaño.
        await pinta(m.id).catch(() => pinta(m.id, 640)).catch((e) => console.error("nuvoor-mockup", e?.message));
        const r = await avisa(m.id).catch(() => ({} as any));
        return json(200, { ok: true, ...(await vista(m)), chat: !!r.mandado, folio: r.folio || "", total: r.total || null });
      }
    }
    return json(200, { ok: true, ...(await vista(m)) });
  },
};

// ---------- El equipo, con su sesión ----------
export function fotoDeDataURL(u: any) {
  const m = /^data:image\/(jpeg|png);base64,([A-Za-z0-9+/=]+)$/.exec(String(u || "")); if (!m) throw new Falla("La foto no es JPG ni PNG");
  const s = atob(m[2]); if (s.length > 3 * 1024 * 1024) throw new Falla("La foto pesa más de 3 MB", 413);
  const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  const t = tipoDe(b); if (t !== "jpg" && t !== "png") throw new Falla("La foto no es JPG ni PNG"); return { b, t };
}
const equipo: Record<string, (s: string, d: any) => Promise<Response>> = {
  equipo_ver: async (s, d) => json(200, { ok: true, ...(await vista(await rpc("nexus_mockup_mio", { p_id: d.mockup }, s), true)) }),
  // Guarda lo que movió la persona (o cambia de prenda) y vuelve a pintar. No manda nada.
  equipo_guarda: async (s, d) => {
    const m = await rpc("nexus_mockup_mio", { p_id: d.mockup }, s); if (m.estado === "aprobado") throw new Falla("Este mockup ya está aprobado", 409);
    const p: any = cambios(d);
    if (d.prenda_id) { const x = await rpc("nexus_mockup_prenda_mia", { p_id: d.prenda_id }, s); if (x.negocio_id !== m.negocio_id) throw new Falla("Esa foto es de otro negocio", 403); p.prenda_id = d.prenda_id; p.prenda_ruta = ""; if (!p.acomodo) p.acomodo = null; }
    await rpc("nexus_mockup_guarda", { p_id: m.id, p_platica: null, p }); await pinta(m.id).catch((e) => { if (e instanceof Falla || e instanceof NoSeLee) throw e; return pinta(m.id, 640); });
    return json(200, { ok: true, ...(await vista(m, true)) });
  },
  // La foto de una prenda del negocio. Llega ya reducida por la página (unos 300 KB) con sus medidas.
  sube_foto: async (s, d) => {
    const p = await rpc("nexus_mockup_prenda_mia", { p_id: d.prenda }, s); if (!p.dueno) throw new Falla("Sólo el dueño cambia las fotos", 403);
    const { b, t } = fotoDeDataURL(d.foto), ruta = p.negocio_id + "/mockups/" + crypto.randomUUID() + "." + t;
    await sube(ruta, b, t === "jpg" ? "image/jpeg" : "image/png");
    await rpc("nexus_mockup_prenda_foto", { p_id: p.id, p_ruta: ruta, p_bytes: b.length, p_medidas: d.medidas && JSON.stringify(d.medidas).length < 30000 ? d.medidas : null });
    return json(200, { ok: true, url: await firma(ruta, 3600) });
  },
  fotos: async (s, d) => {
    const c = await rpc("nexus_mockup_config", { p_negocio: d.negocio }, s), out: Record<string, string> = {};
    await Promise.all((c.prendas || []).filter((p: any) => p.con_foto).map(async (p: any) => { const x = await rpc("nexus_mockup_prenda_mia", { p_id: p.id }, s); out[p.id] = await firma(x.foto_ruta, 3600).catch(() => ""); }));
    return json(200, { ok: true, fotos: out });
  },
};

export async function atiende(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    if (!SB() || !SERVICIO()) throw new Falla("La función no está configurada", 503);
    if (req.method !== "POST") return new Response("no", { status: 405 });
    if (Number(req.headers.get("content-length") || 0) > 5_000_000) throw new Falla("Eso es muy grande", 413);
    const interno = req.headers.get("x-nuvoor-interno"); if (interno !== null && !igualSeguro(interno, SERVICIO())) return new Response("no", { status: 403 });
    const d = await req.json().catch(() => ({}));
    if (interno) {
      if (d.accion === "revisa") return await revisa(d);
      if (d.accion === "pinta") return json(200, { ok: true, mockup: await pinta(d.id, Number(d.max) || LADO) });
      throw new Falla("Acción desconocida");
    }
    if (Object.hasOwn(publicas, d.accion)) return await publicas[d.accion](d);
    const sesion = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    if (!sesion || sesion === ANON()) throw new Falla("Inicia sesión", 401);
    if (!Object.hasOwn(equipo, d.accion)) throw new Falla("Acción desconocida");
    return await equipo[d.accion](sesion, d);
  } catch (e: any) {
    if (e instanceof NoSeLee) return json(415, { ok: false, no_se_lee: true, error: e.message });
    const f = e instanceof Falla ? e : new Falla("Algo falló. Intenta otra vez", 500);
    if (!(e instanceof Falla)) console.error("nuvoor-mockup", e?.message);
    return json(f.status, { ok: false, error: f.message });
  }
}
if (DENO) DENO.serve(atiende);
