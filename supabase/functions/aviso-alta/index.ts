/* ------------------------------------------------------------------
   aviso-alta · Nuvoor · 22 dic 2026 (SQL 74)

   Le manda a Carlos un correo por cada negocio nuevo que se registra.

   Quién la llama:
   · La base (SQL 74), cada vez que nace un negocio. No manda datos:
     la función sólo revisa la lista de avisos pendientes en la base y
     manda los que falten. Por eso no pide sesión: llamarla de más no
     manda nada nuevo ni enseña nada.
   · El Lab, con {"prueba": true}, para mandar un correo de ejemplo.
     Eso sí pide la sesión de alguien del equipo de Nuvoor.

   Secretos (Supabase → Edge Functions → Secrets):
   · AVISO_ALTAS_PARA: el correo (o correos separados por coma) donde
     quieres recibir los avisos. Lo pone Carlos. No va en el repo.
   · Usa la llave de Resend que ya existe (RESTAURANT_EMAIL_KEY) y el
     remitente de Nuvoor (RESTAURANT_EMAIL_FROM). Si algún día quieres
     otros, pon AVISO_ALTAS_RESEND_KEY y AVISO_ALTAS_DE.
   · SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY las pone Supabase sola.

   Sólo importa _shared/llaves.ts; se publica sola desde GitHub. Va escrita en JS
   simple (sin tipos) para poder probar la plantilla del correo.
   ------------------------------------------------------------------ */

import { fetch, llaveServidor } from "../_shared/llaves.ts";

const SB = (Deno.env.get("SUPABASE_URL") || "").replace(/\/+$/, "");
const LLAVE = llaveServidor();
const RESEND = Deno.env.get("AVISO_ALTAS_RESEND_KEY") || Deno.env.get("RESTAURANT_EMAIL_KEY") || "";
const DE = Deno.env.get("AVISO_ALTAS_DE") || Deno.env.get("RESTAURANT_EMAIL_FROM") || "";
const PARA = (Deno.env.get("AVISO_ALTAS_PARA") || "")
  .split(",").map((s) => s.trim()).filter((s) => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(s)).slice(0, 5);
const LAB = "https://app.nuvoor.mx/lab.html";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
};
const resp = (code, cuerpo) => new Response(JSON.stringify(cuerpo), { status: code, headers: { ...CORS, "Content-Type": "application/json" } });
const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/* ---------- Cómo se dicen las cosas ---------- */
const SISTEMAS = { taller: "Imprenta", restaurant: "Restaurant", tiendita: "Store", salud: "Salud" };
const PLANES = { prueba: "Prueba", basico: "Básico", maker: "Maker", pro: "Pro Multisucursal" };
const sistemaDe = (d) => (Array.isArray(d.sistemas) && d.sistemas.length ? d.sistemas : ["taller"]).map((s) => SISTEMAS[s] || s).join(" + ");
const fecha = (t, conHora) => {
  const x = new Date(t || Date.now());
  if (isNaN(x.getTime())) return "";
  return new Intl.DateTimeFormat("es-MX", conHora
    ? { day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Mexico_City" }
    : { day: "numeric", month: "long", timeZone: "America/Mexico_City" }).format(x);
};
const planDe = (d) => d.es_prueba || d.plan === "prueba"
  ? "Prueba de 15 días" + (d.vence ? " (termina el " + fecha(d.vence) + ")" : "")
  : (PLANES[d.plan] || d.plan || "Sin plan");
const entradaDe = (d) => {
  const via = d.proveedor === "google" ? "Con Google" : d.proveedor && d.proveedor !== "email" ? "Con " + d.proveedor : "Con correo y contraseña";
  return via + (d.codigo ? ", con el código " + d.codigo : "");
};
const tipoDe = (d) => d.por_lab ? "Lo creó el equipo de Nuvoor desde el Lab"
  : d.usuario_nuevo ? "Usuario nuevo"
  : d.otros_negocios > 0 ? "Negocio adicional de alguien que ya tenía cuenta (" + d.otros_negocios + (d.otros_negocios === 1 ? " negocio más)" : " negocios más)")
  : "Negocio nuevo";

/* ---------- El correo ---------- */
function correo(d, prueba) {
  const filas = [
    ["Sistema", sistemaDe(d)],
    ["Plan", planDe(d)],
    ["Quién lo abrió", d.nombre || "Sin nombre"],
    ["Correo", d.correo ? '<a href="mailto:' + esc(d.correo) + '" style="color:#4458a4">' + esc(d.correo) + "</a>" : "Sin correo", true],
    ["Cómo entró", entradaDe(d)],
    ["Tipo", tipoDe(d)],
  ];
  if (d.registro && (d.registro.ciudad || d.registro.estado)) filas.push(["Dónde", [d.registro.ciudad, d.registro.estado].filter(Boolean).join(", ")]);
  filas.push(["Fecha", fecha(d.creada, true)]);
  const asunto = (prueba ? "[Prueba] " : "") + "Nuevo registro en Nuvoor: " + String(d.negocio || "Sin nombre").slice(0, 80) + " (" + sistemaDe(d) + ")";
  const html = '<!doctype html><html lang="es-MX"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:24px 12px;background:#eef1f8;color:#0a0e1a;font:15px/1.55 Arial,Helvetica,sans-serif">' +
    '<div style="max-width:520px;margin:auto;background:#fff;border-radius:18px;border:1px solid #dfe3ee;overflow:hidden">' +
    '<div style="padding:18px 26px;background:#4458a4;color:#fff;font-weight:bold;letter-spacing:3px;font-size:12px">NUVOOR · NUEVO REGISTRO</div>' +
    '<div style="padding:24px 26px 8px">' +
    (prueba ? '<p style="margin:0 0 12px;padding:8px 12px;background:#fff6d6;border-radius:10px;font-size:13px">Éste es un correo de prueba con datos de ejemplo. Así te llegará cada registro.</p>' : "") +
    '<h1 style="margin:0 0 4px;font-size:24px;line-height:1.25">' + esc(d.negocio || "Sin nombre") + "</h1>" +
    '<p style="margin:0 0 18px;color:#5b6377">' + esc(sistemaDe(d)) + " · " + esc(planDe(d)) + "</p>" +
    '<table role="presentation" style="width:100%;border-collapse:collapse;font-size:14px">' +
    filas.map((f) => '<tr><td style="padding:9px 0;border-top:1px solid #eef0f5;color:#5b6377;width:38%;vertical-align:top">' + esc(f[0]) +
      '</td><td style="padding:9px 0;border-top:1px solid #eef0f5;font-weight:bold;vertical-align:top">' + (f[2] ? f[1] : esc(f[1])) + "</td></tr>").join("") +
    "</table>" +
    '<p style="margin:22px 0 6px"><a href="' + LAB + '" style="display:inline-block;padding:13px 20px;background:#0a0e1a;color:#fff;border-radius:12px;text-decoration:none;font-weight:bold">Ver en el Lab</a></p>' +
    (d.correo ? '<p style="margin:10px 0 0;font-size:13px;color:#5b6377">Si respondes este correo, tu respuesta le llega a quien se registró.</p>' : "") +
    "</div>" +
    '<p style="margin:0;padding:14px 26px 20px;font-size:12px;color:#8a91a3">Te llega porque estás en los avisos de registros de Nuvoor. Para dejar de recibirlos, apágalos en Lab → Registros nuevos.</p>' +
    "</div></body></html>";
  const texto = [asunto, "", ...filas.map((f) => f[0] + ": " + (f[2] ? (d.correo || "Sin correo") : f[1])), "", "Ver en el Lab: " + LAB].join("\n");
  return { asunto, html, texto };
}

const EJEMPLO = {
  negocio: "Estampados La Huerta", sistemas: ["taller"], plan: "prueba", es_prueba: true,
  vence: new Date(Date.now() + 15 * 864e5).toISOString(), creada: new Date().toISOString(),
  nombre: "María Ejemplo", correo: "maria@ejemplo.com", proveedor: "email", codigo: "HM-EJEMPLO",
  usuario_nuevo: true, otros_negocios: 0, por_lab: false,
};

async function manda(d, prueba, clave) {
  if (!RESEND || !DE) throw new Error("Falta la llave de Resend o el remitente en los secretos.");
  if (!PARA.length) throw new Error("Falta el secreto AVISO_ALTAS_PARA con tu correo.");
  const c = correo(d, prueba);
  const cuerpo = { from: "Nuvoor <" + DE + ">", to: PARA, subject: c.asunto, html: c.html, text: c.texto };
  if (!prueba && d.correo) cuerpo.reply_to = d.correo;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: "Bearer " + RESEND, "Content-Type": "application/json", "Idempotency-Key": clave },
    body: JSON.stringify(cuerpo),
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error("Resend no aceptó el correo (" + r.status + ").");
}

/* ---------- Base ---------- */
async function rpc(nombre, args) {
  const r = await fetch(SB + "/rest/v1/rpc/" + nombre, {
    method: "POST",
    headers: { apikey: LLAVE, Authorization: "Bearer " + LLAVE, "Content-Type": "application/json" },
    body: JSON.stringify(args || {}),
  });
  if (!r.ok) throw new Error(nombre + " " + r.status + " " + (await r.text()).slice(0, 200));
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

async function esEquipo(req) {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token || token === LLAVE) return false;
  const u = await fetch(SB + "/auth/v1/user", { headers: { apikey: LLAVE, Authorization: "Bearer " + token } });
  if (!u.ok) return false;
  const yo = await u.json().catch(() => null);
  if (!yo || !yo.id) return false;
  const r = await fetch(SB + "/rest/v1/staff?select=id&id=eq." + encodeURIComponent(yo.id), {
    headers: { apikey: LLAVE, Authorization: "Bearer " + LLAVE },
  });
  const f = r.ok ? await r.json().catch(() => []) : [];
  return Array.isArray(f) && f.length > 0;
}

async function atiende(req) {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return resp(405, { ok: false });
  if (!SB || !LLAVE) return resp(500, { ok: false, error: "Faltan los datos de Supabase." });
  const cuerpo = await req.json().catch(() => ({}));

  if (cuerpo && cuerpo.prueba === true) {
    if (!(await esEquipo(req))) return resp(403, { ok: false, error: "Sólo el equipo de Nuvoor." });
    try {
      await manda(EJEMPLO, true, "aviso-alta-prueba/" + crypto.randomUUID());
      return resp(200, { ok: true, destinos: PARA.length });
    } catch (e) {
      return resp(200, { ok: false, error: String(e && e.message || e) });
    }
  }

  let lista = [];
  try { lista = (await rpc("avisos_altas_toma", { p_max: 10 })) || []; }
  catch (e) { console.error("toma", e); return resp(500, { ok: false }); }
  let enviados = 0;
  for (const d of lista) {
    try {
      await manda(d, false, "aviso-alta/" + d.aviso);
      await rpc("avisos_altas_marca", { p_aviso: d.aviso, p_ok: true, p_error: null });
      enviados++;
    } catch (e) {
      console.error("aviso", d.aviso, e);
      await rpc("avisos_altas_marca", { p_aviso: d.aviso, p_ok: false, p_error: String(e && e.message || e) }).catch(() => {});
    }
  }
  return resp(200, { ok: true, revisados: lista.length, enviados });
}

Deno.serve(atiende);
