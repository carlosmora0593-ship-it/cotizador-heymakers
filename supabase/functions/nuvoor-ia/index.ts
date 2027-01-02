/* ------------------------------------------------------------------
   nuvoor-ia · Nuvoor IA (antes Nexus) · 22 dic 2026 (SQL 75 y 76)

   Una sola dirección para todo:
     https://<proyecto>.supabase.co/functions/v1/nuvoor-ia

   · GET  ?hub.mode=subscribe…    Meta comprueba el webhook (META_VERIFY_TOKEN).
   · POST con X-Hub-Signature-256  Meta avisa de mensajes y palomitas de WhatsApp,
                                   Messenger e Instagram. Se revisa la firma con META_APP_SECRET.
                                   Se guarda el mensaje y se contesta en segundo plano:
                                   1) lo repetido, sin IA, desde la base del negocio (el saludo
                                      del filtro no cuenta en el límite);
                                   2) lo demás, con la IA (NVIDIA u otra compatible);
                                   3) un revisor checa la respuesta antes de mandarla: precios
                                      que no están en la base, ligas o datos inventados, o si la
                                      IA no estaba segura → no se manda y pasa a una persona.
   · POST con la sesión de la app  {accion: ...} desde app.nuvoor.mx/ia/:
       estado · conectar_whatsapp · conectar_paginas · conectar_prueba · enviar · cotizar · pdf · probar · vencidas · archivo · manda_mockup
   · Horarios (SQL 79): en horario y con alguien trabajando, la IA espera unos minutos.
       Si nadie contestó, entra sólo con lo de la base (y cotiza con sus precios). Las
       pláticas vencidas se contestan cuando llega otro aviso de Meta, cada minuto desde
       la Bandeja abierta y, si se configura, con un cron (encabezado x-nuvoor-cron).

   Secretos (los pega Carlos en Supabase → Edge Functions → Secrets; nunca en el repo):
     META_APP_ID, META_APP_SECRET, META_VERIFY_TOKEN       (la app de Meta)
     META_ES_CONFIG_ID                                     (registro integrado de WhatsApp)
     META_LOGIN_CONFIG_ID                                  (opcional: inicio con Facebook para Messenger e Instagram)
     META_GRAPH_VERSION                                    (opcional, v26.0 si no se pone)
     NUVOOR_IA_LLAVE                                       (32 letras o más al azar: cifra las llaves de cada canal)
     NVIDIA_API_KEY                                        (la IA; sin ella contesta sólo lo repetido)
     IA_MODELO, IA_URL, IA_REVISOR                         (opcionales: modelo, dirección compatible con OpenAI, revisor con IA 1/0)
     WHATSAPP_TOKEN                                        (opcional: el número de prueba de Meta, sólo para el equipo de Nuvoor)
     NUVOOR_IA_CRON                                        (opcional: clave del cron que contesta las esperas vencidas y manda
                                                            los mensajes programados; la misma va en GitHub para el cron de cada 5 min)
   SUPABASE_URL, SUPABASE_ANON_KEY y SUPABASE_SERVICE_ROLE_KEY las pone Supabase sola.
   Publicar con «Verify JWT» apagado: Meta no manda sesión; la función revisa las dos cosas.

   Va en un solo archivo, sin importar nada, para poder pegarla en el tablero.
   Las pruebas (tests/nuvoor-ia-funcion.mjs) importan este mismo archivo.
   ------------------------------------------------------------------ */

// @ts-nocheck
const DENO = typeof Deno !== "undefined" ? Deno : null;
const env = (k) => (DENO ? DENO.env.get(k) || "" : (globalThis.__NUVOOR_IA_ENV || {})[k] || "");

const txt = (v, max) => String(v ?? "").slice(0, max);
const soloNumeros = (v) => /^[0-9]{1,30}$/.test(String(v ?? ""));
const RED_NOMBRE = { whatsapp: "WhatsApp", messenger: "Messenger", instagram: "Instagram" };

/* ==================================================================
   1. Meta: firma, lectura del webhook y armado de envíos
   ================================================================== */

export async function firmaValida(secreto, cuerpo, encabezado) {
  if (!secreto || !encabezado || !/^sha256=[0-9a-f]{64}$/i.test(String(encabezado).trim())) return false;
  const llave = await crypto.subtle.importKey("raw", new TextEncoder().encode(secreto), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const firma = new Uint8Array(await crypto.subtle.sign("HMAC", llave, cuerpo));
  const esperado = [...firma].map((b) => b.toString(16).padStart(2, "0")).join("");
  const recibido = String(encabezado).trim().slice(7).toLowerCase();
  let dif = 0;
  for (let i = 0; i < 64; i++) dif |= esperado.charCodeAt(i) ^ recibido.charCodeAt(i);
  return dif === 0;
}

function claseWhatsApp(m) {
  const t = String(m?.type || "");
  const med = (o, extra = {}) => ({ id: txt(o?.id, 80), mime: txt(o?.mime_type, 80), ...extra });
  switch (t) {
    case "text": return { clase: "texto", texto: txt(m.text?.body, 4096), media: {} };
    case "image": return { clase: "imagen", texto: txt(m.image?.caption, 1024), media: med(m.image) };
    case "sticker": return { clase: "sticker", texto: "", media: med(m.sticker) };
    case "audio": return { clase: "audio", texto: "", media: med(m.audio, { voz: !!m.audio?.voice }) };
    case "video": return { clase: "video", texto: txt(m.video?.caption, 1024), media: med(m.video) };
    case "document": return { clase: "documento", texto: txt(m.document?.caption, 1024), media: med(m.document, { nombre: txt(m.document?.filename, 120) }) };
    case "location": {
      const l = m.location || {};
      return { clase: "ubicacion", texto: txt([l.name, l.address].filter(Boolean).join(" · "), 300), media: { lat: Number(l.latitude) || 0, lng: Number(l.longitude) || 0 } };
    }
    case "contacts": {
      const c = (m.contacts || [])[0] || {};
      return { clase: "contacto", texto: txt([c.name?.formatted_name, c.phones?.[0]?.phone].filter(Boolean).join(" · "), 200), media: {} };
    }
    case "reaction": return { clase: "reaccion", texto: txt(m.reaction?.emoji, 16), media: { a: txt(m.reaction?.message_id, 200) } };
    case "button": return { clase: "texto", texto: txt(m.button?.text, 1024), media: {} };
    case "interactive": {
      const r = m.interactive?.button_reply || m.interactive?.list_reply || {};
      return { clase: "texto", texto: txt(r.title, 1024), media: {} };
    }
    default: return { clase: "otro", texto: "", media: {} };
  }
}
const ESTADO_WA = { sent: "enviado", delivered: "entregado", read: "leido", failed: "fallo" };

// De qué anuncio llegó el cliente (SQL 95). WhatsApp manda «referral» con source_type «ad»;
// Messenger e Instagram mandan «referral» con source «ADS» y el id del anuncio.
export function anuncioDe(tipo, ref) {
  if (!ref || typeof ref !== "object") return null;
  if (tipo === "whatsapp") {
    if (String(ref.source_type || "").toLowerCase() !== "ad") return null;
    const id = String(ref.source_id || "");
    if (!/^[0-9A-Za-z_.:-]{1,80}$/.test(id)) return null;
    return { id, titulo: txt(ref.headline || ref.body, 120), red: /instagram\.com/i.test(String(ref.source_url || "")) ? "instagram" : "facebook" };
  }
  if (String(ref.source || "").toUpperCase() !== "ADS") return null;
  const id = String(ref.ad_id || "");
  if (!/^[0-9A-Za-z_.:-]{1,80}$/.test(id)) return null;
  return { id, titulo: txt(ref.ads_context_data?.ad_title, 120), red: tipo === "instagram" ? "instagram" : "facebook" };
}

function leeWhatsApp(body, out) {
  for (const e of body.entry || []) for (const ch of e.changes || []) {
    // Número que también se usa en la app WhatsApp Business (coexistencia, registro v5):
    // lo que el negocio contesta desde su celular llega como eco, y el historial de hasta 180 días llega por partes.
    if (ch.field === "smb_message_echoes") {
      const v = ch.value || {}, canal = String(v.metadata?.phone_number_id || "");
      if (!soloNumeros(canal)) continue;
      for (const m of v.message_echoes || []) {
        const contacto = String(m.to || "");
        if (!soloNumeros(contacto) || !m.id) continue;
        const k = claseWhatsApp(m);
        out.push({ kind: "mensaje", tipo: "whatsapp", canal, contacto, nombre: "", telefono: "+" + contacto,
          id_meta: txt(m.id, 200), clase: k.clase, texto: k.texto, media: k.media, instante: Number(m.timestamp) || 0, eco: true });
      }
      continue;
    }
    if (ch.field === "history") {
      const v = ch.value || {}, canal = String(v.metadata?.phone_number_id || ""), propio = String(v.metadata?.display_phone_number || "").replace(/\D/g, "");
      if (!soloNumeros(canal)) continue;
      for (const h of v.history || []) for (const th of h.threads || []) {
        const contacto = String(th.id || "");
        if (!soloNumeros(contacto)) continue;
        for (const m of (th.messages || []).slice(0, 500)) {
          if (!m.id) continue;
          const k = claseWhatsApp(m);
          const delNegocio = String(m.from || "").replace(/\D/g, "") === propio && !!propio;
          out.push({ kind: "historial", tipo: "whatsapp", canal, contacto, id_meta: txt(m.id, 200), clase: k.clase, texto: k.texto,
            media: k.media, instante: Number(m.timestamp) || 0, de: delNegocio ? "persona" : "cliente" });
        }
      }
      continue;
    }
    // El cliente detuvo o volvió a aceptar promociones desde WhatsApp (SQL 92).
    if (ch.field === "user_preferences") {
      const v = ch.value || {}, canal = String(v.metadata?.phone_number_id || "");
      if (!soloNumeros(canal)) continue;
      for (const u of v.user_preferences || []) {
        const contacto = String(u.wa_id || "");
        if (soloNumeros(contacto) && u.category === "marketing_messages" && (u.value === "stop" || u.value === "resume"))
          out.push({ kind: "preferencia", canal, contacto, valor: u.value });
      }
      continue;
    }
    if (ch.field !== "messages") continue;
    const v = ch.value || {}, canal = String(v.metadata?.phone_number_id || "");
    if (!soloNumeros(canal)) continue;
    const nombres = {};
    for (const c of v.contacts || []) nombres[String(c.wa_id)] = txt(c.profile?.name, 80);
    for (const m of v.messages || []) {
      const contacto = String(m.from || "");
      if (!soloNumeros(contacto) || !m.id) continue;
      const k = claseWhatsApp(m);
      out.push({ kind: "mensaje", tipo: "whatsapp", canal, contacto, nombre: nombres[contacto] || "", telefono: "+" + contacto,
        id_meta: txt(m.id, 200), clase: k.clase, texto: k.texto, media: k.media, instante: Number(m.timestamp) || 0, eco: false,
        anuncio: anuncioDe("whatsapp", m.referral) });
    }
    for (const s of v.statuses || []) {
      const estado = ESTADO_WA[String(s.status)];
      if (!estado || !s.id) continue;
      const er = (s.errors || [])[0];
      out.push({ kind: "estado", id_meta: txt(s.id, 200), estado, error: er ? txt(er.error_data?.details || er.message || er.title, 300) : "" });
    }
  }
}

function claseAdjunto(a) {
  const t = String(a?.type || ""), url = txt(a?.payload?.url, 2000);
  if (t === "image") return { clase: a?.payload?.sticker_id ? "sticker" : "imagen", media: { url } };
  if (t === "audio") return { clase: "audio", media: { url } };
  if (t === "video") return { clase: "video", media: { url } };
  if (t === "file") return { clase: "documento", media: { url } };
  if (t === "location") return { clase: "ubicacion", media: { lat: Number(a?.payload?.coordinates?.lat) || 0, lng: Number(a?.payload?.coordinates?.long) || 0 } };
  return { clase: "otro", media: url ? { url } : {} };
}

function leeMessaging(tipo, cuenta, ev, out) {
  const msg = ev?.message, postback = ev?.postback;
  const anuncio = anuncioDe(tipo, ev?.referral || msg?.referral || postback?.referral);
  if (!msg && !postback) {                               // leídos y entregas: no son mensajes
    // Alguien que ya había escrito volvió a entrar por un anuncio (messaging_referrals).
    const c = String(ev?.sender?.id || ""), k = String(cuenta || ev?.recipient?.id || "");
    if (anuncio && soloNumeros(c) && soloNumeros(k)) out.push({ kind: "anuncio", tipo, canal: k, contacto: c, anuncio });
    return;
  }
  if (msg?.is_deleted || msg?.is_unsupported) return;
  const eco = !!msg?.is_echo;
  const contacto = String(eco ? ev.recipient?.id : ev.sender?.id || "");
  const canal = String(cuenta || (eco ? ev.sender?.id : ev.recipient?.id) || "");
  if (!soloNumeros(contacto) || !soloNumeros(canal)) return;
  const id = txt(msg?.mid || postback?.mid || "", 200);
  if (!id) return;
  let clase = "texto", texto = txt(msg?.text ?? postback?.title ?? "", 4096), media = {};
  const adj = (msg?.attachments || [])[0];
  if (adj && !msg?.text) { const k = claseAdjunto(adj); clase = k.clase; media = k.media; }
  else if (msg?.quick_reply && !texto) texto = txt(msg.quick_reply.payload, 1024);
  const ms = Number(ev.timestamp) || 0;
  out.push({ kind: "mensaje", tipo, canal, contacto, nombre: "", telefono: "", id_meta: id, clase, texto, media,
    instante: ms > 1e12 ? Math.floor(ms / 1000) : ms, eco, app_id: txt(msg?.app_id, 40), anuncio: eco ? null : anuncio });
}

function leePagina(tipo, body, out) {
  for (const e of body.entry || []) {
    const cuenta = String(e.id || "");
    for (const ev of e.messaging || []) leeMessaging(tipo, cuenta, ev, out);
    for (const ch of e.changes || []) if (ch.field === "messages" && ch.value) leeMessaging(tipo, cuenta, ch.value, out);
  }
}

export function leeWebhook(body) {
  const out = [];
  if (!body || typeof body !== "object") return out;
  if (body.object === "whatsapp_business_account") leeWhatsApp(body, out);
  else if (body.object === "page") leePagina("messenger", body, out);
  else if (body.object === "instagram") leePagina("instagram", body, out);
  return out;
}

export const LIMITE = { whatsapp: 4096, messenger: 2000, instagram: 1000 };
const versionOk = (v) => (/^v\d{1,2}\.\d$/.test(v || "") ? v : "v26.0");

function destino(tipo, canal, contacto, version) {
  if (!soloNumeros(canal) || !soloNumeros(contacto)) throw new Falla("El canal o el contacto no son válidos");
  if (tipo === "whatsapp") return "https://graph.facebook.com/" + versionOk(version) + "/" + canal + "/messages";
  return "https://graph.facebook.com/" + versionOk(version) + "/me/messages";   // con la llave de la página
}

// Formas de escribir el mismo celular en WhatsApp. El número que manda Meta (wa_id) a veces no es el que
// Meta acepta para contestar (sobre todo con el número de prueba, que sólo deja escribir a los números
// tal como se agregaron). Mismo celular, otra forma; nunca otra persona:
//  · México:    521 + 10 dígitos (el «1» viejo) ↔ 52 + 10 dígitos. Primero sin el «1» (así funcionó con Carlos).
//  · Argentina: 549 + 10 dígitos (el «9» de celular) ↔ 54 + 10 dígitos. Primero tal como llegó.
//  · Brasil:    55 + lada + 9 + 8 dígitos ↔ 55 + lada + 8 dígitos (el «9» extra). Primero tal como llegó.
//  · Los demás países: sólo como llegó (Meta dice que el wa_id es el bueno).
export function formasWhatsApp(contacto) {
  const s = String(contacto ?? ""), out = [];
  const agrega = (x) => { if (x && !out.includes(x)) out.push(x); };
  let m;
  if ((m = s.match(/^521(\d{10})$/))) { agrega("52" + m[1]); agrega(s); }
  else if ((m = s.match(/^52(\d{10})$/))) { agrega(s); agrega("521" + m[1]); }
  else if ((m = s.match(/^549(\d{10})$/))) { agrega(s); agrega("54" + m[1]); }
  else if ((m = s.match(/^54(\d{10})$/))) { agrega(s); agrega("549" + m[1]); }
  else if ((m = s.match(/^55([1-9]\d)9(\d{8})$/))) { agrega(s); agrega("55" + m[1] + m[2]); }
  else if ((m = s.match(/^55([1-9]\d)([6-9]\d{7})$/))) { agrega(s); agrega("55" + m[1] + "9" + m[2]); }
  else agrega(s);
  return out;
}
export const numeroWhatsApp = (contacto) => formasWhatsApp(contacto)[0];

// Errores de Meta que pueden ser por la forma del número: se reintenta con la otra forma.
export const REINTENTA_NUMERO = new Set([131030, 131026, 131009]);

// Mensaje de texto, con botones (hasta 3) o un documento. Con «exacto», el número va tal cual.
export function armaEnvio(tipo, canal, contacto, m, version, exacto = false) {
  const url = destino(tipo, canal, contacto, version);
  if (tipo === "whatsapp" && !exacto) contacto = numeroWhatsApp(contacto);
  const t = String(m.texto || "").trim();
  if (m.imagen) {
    const d = m.imagen;
    if (!/^https:\/\//.test(d.url || "")) throw new Falla("La imagen no tiene liga");
    // Foto con botón que abre un link (mockups, SQL 180). Messenger e Instagram no lo tienen: ahí la foto va sola y el link en el texto que sigue.
    if (m.enlace && tipo === "whatsapp") {
      if (!/^https:\/\//.test(m.enlace.url || "")) throw new Falla("El link no es válido");
      return { url, body: { messaging_product: "whatsapp", recipient_type: "individual", to: contacto, type: "interactive",
        interactive: { type: "cta_url", header: { type: "image", image: { link: d.url } }, body: { text: txt(t, 1024) }, ...(m.enlace.pie ? { footer: { text: txt(m.enlace.pie, 60) } } : {}),
          action: { name: "cta_url", parameters: { display_text: txt(m.enlace.titulo || "Abrir", 20), url: m.enlace.url } } } } };
    }
    if (tipo === "whatsapp") return { url, body: { messaging_product: "whatsapp", recipient_type: "individual", to: contacto, type: "image",
      image: { link: d.url, caption: txt(t, 1024) } } };
    return { url, body: { recipient: { id: contacto }, messaging_type: "RESPONSE", message: { attachment: { type: "image", payload: { url: d.url, is_reusable: false } } } } };
  }
  if (m.documento) {
    const d = m.documento;
    if (!/^https:\/\//.test(d.url || "")) throw new Falla("El PDF no tiene liga");
    if (tipo === "whatsapp") return { url, body: { messaging_product: "whatsapp", recipient_type: "individual", to: contacto, type: "document",
      document: { link: d.url, filename: txt(d.nombre || "cotizacion.pdf", 120), caption: txt(t, 1024) } } };
    return { url, body: { recipient: { id: contacto }, messaging_type: "RESPONSE", message: { attachment: { type: "file", payload: { url: d.url, is_reusable: false } } } } };
  }
  if (m.plantilla) {
    if (tipo !== "whatsapp") throw new Falla("Los mensajes aprobados por Meta sólo son de WhatsApp");
    const pl = m.plantilla;
    if (!/^[a-z0-9_]{1,60}$/.test(pl.nombre || "")) throw new Falla("El mensaje aprobado no tiene nombre válido");
    const comp = (pl.params || []).length ? [{ type: "body", parameters: pl.params.map((x) => ({ type: "text", text: txt(String(x || "").trim() || "cliente", 60) })) }] : [];
    return { url, body: { messaging_product: "whatsapp", recipient_type: "individual", to: contacto, type: "template",
      template: { name: pl.nombre, language: { code: pl.idioma || "es_MX" }, ...(comp.length ? { components: comp } : {}) } } };
  }
  if (!t) throw new Falla("Escribe el mensaje");
  if (t.length > LIMITE[tipo]) throw new Falla("El mensaje es muy largo para " + RED_NOMBRE[tipo] + " (máximo " + LIMITE[tipo] + " letras)");
  const botones = (m.botones || []).map((b) => txt(String(b).trim(), 20)).filter(Boolean).slice(0, 3);
  if (botones.length && tipo === "whatsapp") return { url, body: { messaging_product: "whatsapp", recipient_type: "individual", to: contacto, type: "interactive",
    interactive: { type: "button", body: { text: txt(t, 1024) }, action: { buttons: botones.map((b, i) => ({ type: "reply", reply: { id: "b" + (i + 1), title: b } })) } } } };
  if (botones.length) return { url, body: { recipient: { id: contacto }, messaging_type: "RESPONSE",
    message: { text: t, quick_replies: botones.map((b, i) => ({ content_type: "text", title: b, payload: "b" + (i + 1) })) } } };
  if (tipo === "whatsapp") return { url, body: { messaging_product: "whatsapp", recipient_type: "individual", to: contacto, type: "text", text: { preview_url: false, body: t } } };
  return { url, body: { recipient: { id: contacto }, messaging_type: "RESPONSE", message: { text: t } } };
}

export const idEnviado = (tipo, r) => txt(tipo === "whatsapp" ? r?.messages?.[0]?.id : r?.message_id, 200);

export function errorMeta(r) {
  const e = r?.error || {};
  const code = Number(e.code), sub = Number(e.error_subcode);
  if (code === 190) return "La llave de Meta venció o no es válida. Vuelve a conectar el canal en Canales y plan";
  if (code === 10 || code === 200) return "Meta no dio permiso para mandar este mensaje. Revisa los permisos de la app";
  if (code === 131047 || sub === 2018278 || code === 551) return "Pasaron más de 24 horas desde el último mensaje del cliente. Meta sólo deja contestar dentro de ese tiempo";
  if (code === 131026) return "Ese número no puede recibir mensajes de WhatsApp";
  if (code === 131030) return "Con el número de prueba sólo puedes escribir a los números que agregaste en Meta";
  if (code === 131056 || code === 4 || code === 80007 || code === 130429) return "Van demasiados mensajes seguidos; Meta pidió esperar";
  if (code === 131042) return "Meta no mandó el mensaje porque tu cuenta de WhatsApp no tiene forma de pago. Se agrega en el Administrador de WhatsApp de Meta";
  if (code === 131050) return "El cliente pidió no recibir promociones de tu negocio";
  if (code === 131049) return "Meta no lo entregó para cuidar que el cliente no reciba demasiadas promociones. Intenta otro día";
  if (code === 132001) return "Meta todavía no aprueba ese mensaje o ya no existe";
  if (code === 132015 || code === 132016) return "Meta pausó o apagó ese mensaje por quejas de clientes";
  return txt(String(e.message || "Meta no aceptó el mensaje").replace(/(EAA|IG)[A-Za-z0-9]{10,}/g, "[oculta]"), 240);
}

/* ==================================================================
   2. Llaves de cada canal, cifradas (AES-GCM con NUVOOR_IA_LLAVE)
   ================================================================== */
const b64 = (u) => { let s = ""; for (const x of u) s += String.fromCharCode(x); return btoa(s); };
const deb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function llaveAES(secreto) {
  if (!secreto || secreto.length < 32) throw new Falla("Falta el secreto NUVOOR_IA_LLAVE (32 letras o más) en Supabase", 503);
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secreto));
  return crypto.subtle.importKey("raw", h, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}
export async function cifra(datos, secreto) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await llaveAES(secreto), new TextEncoder().encode(JSON.stringify(datos))));
  return "v1." + b64(iv) + "." + b64(ct);
}
export async function descifra(texto, secreto) {
  const [v, iv, ct] = String(texto || "").split(".");
  if (v !== "v1" || !iv || !ct) throw new Falla("La llave del canal está dañada. Vuelve a conectarlo", 409);
  try {
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: deb64(iv) }, await llaveAES(secreto), deb64(ct));
    return JSON.parse(new TextDecoder().decode(pt));
  } catch (e) {
    if (e instanceof Falla) throw e;
    throw new Falla("No pude abrir la llave del canal (¿cambió NUVOOR_IA_LLAVE?). Vuelve a conectarlo", 409);
  }
}

/* ==================================================================
   3. Contestar lo repetido sin IA (misma lógica que public/ia/respuestas.js;
      tests/nuvoor-ia-funcion.mjs revisa que contesten igual)
   ================================================================== */
const VACIAS = new Set("a al algo alguna alguno ante con como cual cuales de del el ella en es esa ese eso esta este esto ha hay la las le les lo los mas me mi mis muy no nos o para pero por que se si sin son su sus te tengo tiene tienen tu tus un una uno unos y ya yo hola buenas buenos dias tardes noches favor gracias quiero quisiera queria saber me gustaria podrian puedo pueden".split(" "));
const PRECIO = /\b(cuanto|cuesta|cuestan|precio|precios|costo|costos|vale|valen|cobran|tarifa)\b/;
const FECHA = /\b(cuando|fecha|fechas|dia|dias|donde|sede|sedes|lugar|calendario)\b/;
const COTIZA = /\b(cotiza|cotizar|cotizas|cotizame|cotizacion|cotizaciones|presupuesto)\b/;   // pedir cotización lo arma la IA con cantidades
const INFO = /^(hola\s*)?(quiero |me das |me pasas |me mandas |mas |me interesa |solicito )?(mas )?(info|informacion|informes|detalles)( por favor| porfa| porfavor)?$/;
const normaliza = (s) => String(s == null ? "" : s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .replace(/(\d)\s*[x×]\s*(\d)/g, "$1x$2").replace(/[^a-z0-9ñ]+/g, " ").trim();
const palabras = (s) => normaliza(s).split(" ").filter((w) => w && (w.length > 2 || /\d/.test(w)) && !VACIAS.has(w));
const raizDe = (w) => (w.length > 4 ? w.replace(/(es|s)$/, "") : w);
export const dinero = (n) => "$" + Number(n).toLocaleString("es-MX", { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 });   // $214.60, no $214.6
function coincide(preg, pieza) {
  const claves = new Set(palabras(pieza.titulo + " " + (pieza.claves || "")).map(raizDe));
  let n = 0; for (const w of preg) if (claves.has(raizDe(w))) n++;
  return n;
}
export function respondeSinIA(texto, piezas) {
  const lista = (piezas || []).filter((p) => p && p.activo !== false);
  const norm = normaliza(texto);
  if (!norm) return { tipo: "ia", motivo: "vacio" };
  const preg = palabras(texto);
  if (INFO.test(norm) || preg.length === 0) {
    const s = lista.find((p) => p.tipo === "saludo");
    if (s) return { tipo: "sin_ia", filtro: true, pieza: s, texto: s.detalle || s.titulo,
                    botones: String(s.claves || "").split("|").map((b) => b.trim()).filter(Boolean).slice(0, 3) };
    return { tipo: "ia", motivo: "sin_saludo" };
  }
  if (COTIZA.test(norm)) return { tipo: "ia", motivo: "cotizacion" };
  let mejor = null, puntos = 0;
  for (const p of lista.filter((x) => x.tipo === "respuesta" || x.tipo === "regla")) {
    const n = coincide(preg, p); if (n > puntos) { mejor = p; puntos = n; }
  }
  let venta = null, pv = 0;
  for (const p of lista.filter((x) => ["producto", "servicio", "paquete"].includes(x.tipo))) {
    const n = coincide(preg, p); if (n > pv) { venta = p; pv = n; }
  }
  if (venta && (PRECIO.test(norm) || pv >= puntos)) {
    const precio = venta.precio != null && venta.precio !== "" ? dinero(venta.precio) + " + IVA" : "";
    const t = precio ? `${venta.titulo} cuesta ${precio}.${venta.detalle ? " " + venta.detalle : ""}`
                     : `${venta.titulo}: ${venta.detalle || "te paso el precio en un momento."}`;
    return { tipo: "sin_ia", pieza: venta, texto: t.trim() };
  }
  if (mejor) return { tipo: "sin_ia", pieza: mejor, texto: mejor.detalle || mejor.titulo };
  if (FECHA.test(norm)) {
    const f = lista.filter((x) => x.tipo === "fecha");
    if (f.length) return { tipo: "sin_ia", pieza: f[0], texto: f.map((x) => x.titulo + (x.detalle ? ": " + x.detalle : "")).join(". ") + "." };
  }
  return { tipo: "ia", motivo: "no_esta_en_la_base" };
}

/* ==================================================================
   4. La IA y su revisor
   ================================================================== */
const TIPO_BASE = { producto: "Producto", servicio: "Servicio", paquete: "Paquete", fecha: "Fecha o sede", regla: "Regla", respuesta: "Pregunta frecuente", saludo: "Saludo" };

export function baseEnTexto(base) {
  return (base || []).filter((p) => p && p.activo !== false && p.tipo !== "saludo").slice(0, 120).map((p) => {
    const precio = p.precio != null && p.precio !== "" ? " · precio " + dinero(p.precio) + " + IVA" : "";
    const id = ["producto", "servicio", "paquete"].includes(p.tipo) && p.precio != null ? " [id " + p.id + "]" : "";
    return "- " + (TIPO_BASE[p.tipo] || p.tipo) + ": " + txt(p.titulo, 120) + precio + id + (p.detalle ? " — " + txt(p.detalle, 400) : "");
  }).join("\n");
}

// Con un catálogo grande (SQL 88 permite 2,000 piezas) la IA sólo ve lo que tiene que ver con la plática:
// reglas, respuestas y fechas siempre; productos según las palabras del cliente.
export function eligeBase(base, historial, max = 120) {
  const activos = (base || []).filter((p) => p && p.activo !== false && p.tipo !== "saludo");
  if (activos.length <= max) return activos;
  const fijos = activos.filter((p) => !["producto", "servicio", "paquete"].includes(p.tipo)).slice(0, 40);
  const pedido = new Set((historial || []).filter((h) => h && h.de === "cliente").slice(-4).flatMap((h) => palabras(h.texto).map(raizDe)));
  const ventas = activos.filter((p) => ["producto", "servicio", "paquete"].includes(p.tipo))
    .map((p, i) => { const w = new Set(palabras(p.titulo + " " + (p.claves || "") + " " + (p.detalle || "").slice(0, 200)).map(raizDe)); let pts = 0;
      for (const x of w) if (pedido.has(x)) pts++;
      return { p, pts, i }; })
    .sort((a, b) => b.pts - a.pts || a.i - b.i).slice(0, max - fijos.length).map((x) => x.p);
  return fijos.concat(ventas);
}

// Personalidad que eligió el dueño (SQL 81). Vacía = como antes: amable y breve.
const ESTILO = {
  cercano: "Habla de tú, con calidez y pocas palabras.",
  formal: "Habla de usted, con respeto y sin bromas.",
  divertido: "Habla de tú, con buen humor y alguna broma ligera, sin burlarte de nadie.",
  propio: "Escribe como el dueño en sus ejemplos: copia su tono y sus palabras, nunca sus datos.",
};
const nivel = (n) => (typeof n === "number" ? (n < 34 ? 0 : n < 67 ? 1 : 2) : -1);
export function tonoEnTexto(p) {
  if (!p || typeof p !== "object" || !Object.hasOwn(ESTILO, p.estilo)) return "";
  const l = [ESTILO[p.estilo]];
  l.push(["Puedes ser relajado.", "", "Cuida la formalidad en todo momento."][nivel(p.formalidad)] || "");
  l.push(["No hagas bromas.", "", "Puedes hacer bromas ligeras cuando venga al caso."][nivel(p.humor)] || "");
  l.push(["Contesta en 1 o 2 renglones.", "Contesta en 2 o 3 renglones.", "Puedes dar detalle, hasta 4 renglones."][nivel(p.largo)] || "");
  l.push(["Sólo contesta lo que preguntan; no ofrezcas nada extra.", "", "Cuando venga al caso, propón el siguiente paso: cotizar, apartar o pasar a recoger."][nivel(p.iniciativa)] || "");
  if (p.usa) l.push("Palabras que le gustan al negocio: " + txt(p.usa, 300));
  if (p.nunca) l.push("Nunca digas: " + txt(p.nunca, 300));
  if (p.pasa) l.push("Pon persona=true también cuando: " + txt(p.pasa, 300));
  if (p.estilo === "propio" && p.ejemplos) l.push("Así escribe el dueño:\n" + txt(p.ejemplos, 800));
  return "Estilo del negocio (no cambia las reglas de arriba):\n" + l.filter(Boolean).map((x) => "- " + x).join("\n");
}

// Nombre que el negocio le pone a su asistente (SQL 88). Sólo letras, números y espacios; si no hay, «Nuvoor IA».
export function nombreAsistente(p) {
  const n = String((p && p.nombre) || "").replace(/[^\p{L}\p{N} .'-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 40);
  return n || "Nuvoor IA";
}

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
// «2026-12-24T10:30» → «jueves 24 dic, 10:30»
export function horaBonita(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(String(s || ""));
  if (!m) return "";
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return DIAS[d.getUTCDay()] + " " + (+m[3]) + " " + MESES[+m[2] - 1] + ", " + m[4] + ":" + m[5];
}

// ---------- Agenda de Nuvoor Health & Fitness (SQL 102) ----------
// Si el negocio ligó su Nuvoor CRM con su consultorio y la opción está encendida, la IA ofrece los
// servicios que se agendan en línea y las horas libres de cada profesional, y agenda con nombre y
// teléfono. Nunca pide ni recibe el motivo de consulta ni nada del expediente. Ante una urgencia,
// dice que llamen al 911 y pasa la plática a una persona. Sin la liga, o sin el SQL 102, todo sigue
// con las citas propias de Nuvoor CRM.
const ZONA_MX = "America/Mexico_City";
const diaMX = (t) => new Intl.DateTimeFormat("en-CA", { timeZone: ZONA_MX, year: "numeric", month: "2-digit", day: "2-digit" }).format(t);
export const claveMX = (iso) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: ZONA_MX, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return p.year + "-" + p.month + "-" + p.day + "T" + p.hour + ":" + p.minute;
};
const URGENCIA = /(urgen|emergenc|me muero|no puedo respirar|me falta el aire|dolor (muy )?fuerte|dolor en el pecho|infarto|sangr|desmay|convuls|me quiero morir|suicid|quitarme la vida|envenen|sobredosis|accidente|me desmayo)/i;
export const esUrgencia = (t) => { const x = String(t || ""); return URGENCIA.test(x) || URGENCIA.test(x.normalize("NFD").replace(/[\u0300-\u036f]/g, "")); };
export const TEXTO_URGENCIA = "Si es una emergencia, llama al 911 ahora mismo. Ya le avisé a alguien del consultorio para que te conteste en cuanto pueda.";

// Arma lo que la IA puede ofrecer: hasta 5 servicios en línea y hasta 4 horarios libres de cada uno, en los próximos 14 días.
export async function citasSalud(negocioId, llama = rpc) {
  const s = await llama("salud_crm_servicios", { p_negocio: negocioId }).catch(() => null);
  if (!s || s.ligado !== true) return null;
  const servicios = (Array.isArray(s.servicios) ? s.servicios : []).filter((x) => x && x.id && Array.isArray(x.con) && x.con.length).slice(0, 5);
  const libres = [];
  for (const sv of servicios) {
    let n = 0;
    for (let d = 0; d < 14 && n < 4; d++) {
      const filas = await llama("salud_crm_libres", { p_negocio: negocioId, p_servicio: sv.id, p_dia: diaMX(Date.now() + d * 864e5), p_profesional: null }).catch(() => []);
      const vistos = new Set();
      for (const f of Array.isArray(filas) ? filas : []) {
        if (n >= 4) break;
        const clave = claveMX(f.inicia);
        if (vistos.has(clave.slice(0, 13))) continue;            // una por hora, para no ofrecer seis de la misma mañana
        vistos.add(clave.slice(0, 13));
        libres.push({ codigo: "H" + (libres.length + 1), servicio_id: sv.id, servicio: txt(sv.nombre, 80), profesional_id: f.profesional_id,
          profesional: txt(f.profesional, 80), inicia: new Date(f.inicia).toISOString(), clave });
        n++;
      }
    }
  }
  return { activo: true, salud: true, servicios: servicios.map((x) => ({ id: x.id, nombre: txt(x.nombre, 80), minutos: Number(x.minutos) || 30, precio: x.precio == null ? null : Number(x.precio) })), libres };
}

export function citasSaludEnTexto(c, red) {
  const l = ["Citas del consultorio: agendas en su agenda. Servicios que se agendan en línea:"];
  for (const s of c.servicios) l.push("  - " + s.nombre + " (" + s.minutos + " min" + (s.precio != null ? ", " + dinero(s.precio) : "") + ")");
  if (!c.libres.length) l.push("Ahora no hay horarios libres: si piden cita, pon persona=true.");
  else {
    l.push("Horarios libres (hora del consultorio). Ofrece SÓLO estos, dos o tres a la vez, con el nombre de quien atiende:");
    for (const x of c.libres) l.push("  " + x.codigo + " = " + x.servicio + ", " + horaBonita(x.clave) + ", con " + x.profesional);
    l.push("Para agendar necesitas el nombre completo del paciente" + (red === "whatsapp" ? "" : " y un teléfono de 10 dígitos") + ". Pídelos si faltan.");
    l.push("Cuando el cliente elija claramente un horario y tengas esos datos, confirma en tu respuesta y pon \"cita\": {\"horario\": \"H1\", \"nombre\": \"...\"" + (red === "whatsapp" ? "" : ", \"telefono\": \"...\"") + "}. No inventes horarios.");
  }
  l.push("Nunca preguntes el motivo de la consulta, síntomas, enfermedades, medicinas ni nada de salud: eso lo ve el profesional en la cita. Si el cliente lo cuenta, no lo repitas.");
  l.push("Si parece una urgencia o el cliente está en peligro, pon persona=true.");
  return l.join("\n");
}

export function citasEnTexto(c, red) {
  if (c && c.salud) return citasSaludEnTexto(c, red);
  if (!c || !c.activo) return "";
  const libres = (Array.isArray(c.libres) ? c.libres : []).filter((x) => horaBonita(x)).slice(0, 12);
  const l = ["Citas: el negocio agenda citas de " + (Number(c.minutos) || 30) + " minutos" + (c.servicios ? " para: " + txt(c.servicios, 300) : "") + "."];
  if (!libres.length) l.push("Ahora no hay horarios libres: si piden cita, pon persona=true.");
  else {
    l.push("Horarios libres (hora del negocio). Ofrece SÓLO estos, dos o tres a la vez:");
    for (const x of libres) l.push("  " + x + " = " + horaBonita(x));
    l.push("Cuando el cliente elija claramente uno, confirma en tu respuesta y pon \"cita\": {\"inicio\": \"AAAA-MM-DDTHH:MM\", \"servicio\": \"...\"} con el horario tal cual está arriba. No inventes horarios.");
  }
  return l.join("\n");
}

export function armaMensajesIA(negocio, base, historial, red, personalidad, citas) {
  const tono = tonoEnTexto(personalidad);
  const yo = nombreAsistente(personalidad);
  const agenda = citasEnTexto(citas, red);
  const sistema = [
    `Eres ${yo}, el asistente automático del negocio. Contestas los mensajes de ${RED_NOMBRE[red] || "redes"} del negocio «${txt(negocio?.nombre, 80)}»${negocio?.giro ? " (" + txt(negocio.giro, 60) + ")" : ""}, en español de México, amable y breve (máximo 4 renglones).`,
    "Reglas que no se rompen:",
    "1. Usa SÓLO lo que dice la base del negocio. No inventes precios, fechas, promociones, ligas, teléfonos ni datos.",
    "2. Los precios van tal cual están en la base y siempre con «+ IVA».",
    "3. Si la respuesta no está en la base, si piden algo fuera de lo normal, si están molestos o piden hablar con alguien, pon persona=true.",
    "4. Nunca pidas datos de tarjeta, contraseñas ni códigos.",
    "5. Si el cliente pide cotización con productos y cantidades que sí están en la base con [id], pon cotizar con esos ids y cantidades. Si falta la cantidad, pregúntala.",
    `6. Te llamas ${yo}. Si el cliente pregunta en serio si habla con una persona, con el dueño, con un robot o con una IA, dile con claridad que eres el asistente automático del negocio y ofrece pasarlo con alguien del equipo. Nunca digas que eres una persona ni lo niegues.`,
    "Contesta SÓLO con un JSON así: {\"respuesta\": \"...\", \"persona\": false, \"motivo\": \"\", \"cotizar\": [{\"id\": \"...\", \"cantidad\": 1}]" + (agenda ? ", \"cita\": null" : "") + "}",
    "",
    ...(agenda ? [agenda, ""] : []),
    ...(tono ? [tono, ""] : []),
    "Base del negocio:",
    baseEnTexto(eligeBase(base, historial)) || "(vacía)",
  ].join("\n");
  const m = [{ role: "system", content: sistema }];
  for (const h of (historial || []).slice(-12)) {
    if (!h.texto) continue;
    m.push({ role: h.de === "cliente" ? "user" : "assistant", content: txt(h.texto, 1500) });
  }
  return m;
}

export function leeJSON(t) {
  const s = String(t || "").replace(/```(json)?/gi, "");
  const a = s.indexOf("{"), b = s.lastIndexOf("}");
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch { return null; }
}

// Revisor sin IA: precios, ligas, teléfonos y correos sólo si están en la base.
export function revisaReglas(respuesta, base, extra = []) {
  const r = String(respuesta || "").trim();
  if (!r) return { ok: false, motivo: "La IA no dio respuesta" };
  if (r.length > 1200) return { ok: false, motivo: "La respuesta salió muy larga" };
  const textoBase = (base || []).map((p) => p.titulo + " " + (p.detalle || "") + " " + (p.claves || "")).join(" ");
  const cifra = (s) => Number(String(s).replace(/[$,\s]/g, ""));
  const permitidos = new Set((base || []).filter((p) => p.precio != null && p.precio !== "").map((p) => Number(p.precio)).concat(extra.map(Number)));
  for (const m of textoBase.matchAll(/\$\s?[\d,]+(\.\d+)?/g)) permitidos.add(cifra(m[0]));
  for (const m of r.matchAll(/\$\s?[\d,]+(\.\d+)?/g)) {
    if (!permitidos.has(cifra(m[0]))) return { ok: false, motivo: "La IA dio un precio que no está en tu base (" + m[0].trim() + ")" };
  }
  for (const m of r.matchAll(/(https?:\/\/|www\.)\S+/gi)) if (!textoBase.includes(m[0].replace(/[.,)]+$/, ""))) return { ok: false, motivo: "La IA puso una liga que no está en tu base" };
  for (const m of r.matchAll(/[\w.+-]+@[\w-]+\.[\w.]+/g)) if (!textoBase.includes(m[0])) return { ok: false, motivo: "La IA puso un correo que no está en tu base" };
  for (const m of r.matchAll(/(\+?\d[\d\s-]{8,}\d)/g)) {
    const d = m[0].replace(/\D/g, "");
    if (d.length >= 10 && !textoBase.replace(/\D/g, " ").split(/\s+/).some((x) => x.length >= 10 && x.endsWith(d.slice(-10)))) return { ok: false, motivo: "La IA puso un teléfono que no está en tu base" };
  }
  if (/(tarjeta|cvv|contraseñ|nip\b|c[oó]digo de verificaci)/i.test(r) && /(manda|env[ií]a|pasa|comparte|dame|dime)/i.test(r)) return { ok: false, motivo: "La IA pidió datos que no se piden por mensaje" };
  return { ok: true };
}

// NVIDIA retira modelos sin aviso (llama-3.3-70b el 26 ago 2026, gpt-oss-120b el 3 sep, gpt-oss-20b el 18 nov).
// Se prueba IA_MODELO si lo pusiste y luego los de respaldo; si todos están retirados, se pregunta a NVIDIA
// qué modelos sirven hoy (GET /v1/models) y se usa el primero que conteste. El que sirve se recuerda.
export const MODELOS_RESPALDO = ["openai/gpt-oss-20b", "openai/gpt-oss-120b"];
const iaConfig = () => ({
  url: env("IA_URL") || "https://integrate.api.nvidia.com/v1/chat/completions",
  llave: env("NVIDIA_API_KEY") || env("IA_LLAVE"),
  modelo: env("IA_MODELO") || MODELOS_RESPALDO[0],
  revisor: env("IA_REVISOR") !== "0",
});
let modeloQueSirve = "";
let catalogo = { ids: [], hasta: 0 };
// Modelos de chat en orden de preferencia (rápidos y buenos en español primero). Nunca de visión, seguridad o embeddings.
const PREFERIDOS = [/glm-[\d.]+-flash/, /minimax.*flash/, /mistral-large/, /nemotron-3[\w.-]*ultra/, /kimi-k[\d.]+/, /nemotron[\w.-]*super/, /llama-?[34]/, /qwen/, /deepseek/, /gemma/, /gpt-oss/, /nemotron/];
const NO_CHAT = /(embed|rerank|guard|safety|vision|-vl\b|vl-|ocr|retriev|reward|parse|cosmos|clip|tts|asr|whisper|coder|image|video|audio|omni|riva|fuyu|kosmos|neva|paligemma|deplot|translate)/i;
export function eligeModelos(ids, ya = []) {
  const vivos = [...new Set((ids || []).map(String))].filter((x) => x && !NO_CHAT.test(x) && !ya.includes(x));
  const puntos = (x) => { const i = PREFERIDOS.findIndex((r) => r.test(x)); return i < 0 ? 99 : i; };
  return vivos.filter((x) => puntos(x) < 99).sort((a, b) => puntos(a) - puntos(b) || a.localeCompare(b));
}
async function modelosDeNvidia(cfg, f = fetch) {
  if (catalogo.hasta > Date.now()) return catalogo.ids;
  try {
    const r = await f(cfg.url.replace(/\/chat\/completions\/?$/, "/models"), { headers: { Authorization: "Bearer " + cfg.llave, Accept: "application/json" }, signal: AbortSignal.timeout(15000) });
    const j = await r.json().catch(() => ({}));
    const ids = Array.isArray(j?.data) ? j.data.map((m) => m && m.id).filter(Boolean) : [];
    if (ids.length) catalogo = { ids, hasta: Date.now() + 3600000 };
    return ids;
  } catch { return []; }
}
const retirado = (status, j) => status === 404 || status === 410 || ((status === 400 || status === 422) && /model|function/i.test(JSON.stringify(j || {})));

async function pideIA(cfg, mensajes, f = fetch) {
  const probados = [];
  let ultimo = 0;
  const intenta = async (modelo) => {
    probados.push(modelo);
    // Los modelos que piensan antes de contestar: se les pide pensar poco para que no se acaben los tokens.
    const msgs = /gpt-oss/.test(modelo) ? [{ role: "system", content: "Reasoning: low" }, ...mensajes] : mensajes;
    const r = await f(cfg.url, {
      method: "POST", headers: { Authorization: "Bearer " + cfg.llave, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ model: modelo, messages: msgs, temperature: 0.2, max_tokens: 1500 }),
      signal: AbortSignal.timeout(25000),
    });
    const j = await r.json().catch(() => ({}));
    ultimo = r.status;
    if (retirado(r.status, j)) { console.warn("nuvoor-ia modelo retirado", modelo, r.status); if (modeloQueSirve === modelo) modeloQueSirve = ""; return null; }
    if (!r.ok) throw new Falla("La IA no contestó (" + r.status + ")", 502);
    modeloQueSirve = modelo;
    return String(j?.choices?.[0]?.message?.content || "");
  };
  for (const modelo of [...new Set([modeloQueSirve, cfg.modelo, ...(env("IA_URL") ? [] : MODELOS_RESPALDO)].filter(Boolean))]) {
    const t = await intenta(modelo); if (t !== null) return t;
  }
  // Todos los conocidos están retirados: se le pregunta a NVIDIA cuáles sirven hoy.
  for (const modelo of eligeModelos(await modelosDeNvidia(cfg, f), probados).slice(0, 5)) {
    const t = await intenta(modelo); if (t !== null) return t;
  }
  throw new Falla("La IA no contestó (" + ultimo + "): NVIDIA ya no tiene ningún modelo de los conocidos. Escribe en IA_MODELO uno que siga vivo", 502);
}
export const modeloActual = () => modeloQueSirve;

// Para el equipo de Nuvoor: qué modelo usa hoy la IA y cuáles ofrece NVIDIA.
async function modelos(sesion, d) {
  const p = await dueno(sesion, d.negocio);
  if (!p.equipo_nuvoor) throw new Falla("Sólo para el equipo de Nuvoor", 403);
  const cfg = iaConfig();
  if (!cfg.llave) return json(200, { ok: false, error: "Falta NVIDIA_API_KEY en los secretos de Supabase" });
  let prueba = "", error = "";
  try { prueba = await pideIA(cfg, [{ role: "user", content: "Contesta sólo: listo" }]); } catch (e) { error = e instanceof Falla ? e.message : "La IA no contestó"; }
  const ids = await modelosDeNvidia(cfg);
  return json(200, { ok: !error, modelo: modeloQueSirve, configurado: env("IA_MODELO") || "", prueba: txt(prueba, 80), error, candidatos: eligeModelos(ids).slice(0, 8), total: ids.length });
}

async function revisorIA(cfg, base, pregunta, respuesta, f, agenda = "") {
  const m = [{ role: "system", content: "Revisas respuestas de un asistente de ventas antes de mandarlas. Base del negocio:\n" + (baseEnTexto(base) || "(vacía)") +
      (agenda ? "\nAgenda que sí puede ofrecer (servicios, horarios libres y quién atiende):\n" + agenda : "") +
      "\nAprueba sólo si todo lo que afirma está en la base, es amable y no promete nada fuera de la base. Contesta SÓLO JSON: {\"ok\": true, \"motivo\": \"\"}" },
    { role: "user", content: "Cliente: " + txt(pregunta, 1500) + "\nRespuesta propuesta: " + txt(respuesta, 1500) }];
  const j = leeJSON(await pideIA(cfg, m, f));
  if (!j) return { ok: false, motivo: "El revisor no pudo revisar la respuesta" };
  return { ok: j.ok === true, motivo: txt(j.motivo || (j.ok === true ? "" : "El revisor no la aprobó"), 200) };
}

// Decide qué contestar. Nunca manda nada: regresa la decisión.
export async function decide(d, f = fetch, cfg = iaConfig()) {
  const texto = String(d.texto || "").trim();
  if (!texto) {
    const que = { imagen: "una foto", audio: "un audio", video: "un video", documento: "un archivo", ubicacion: "su ubicación", sticker: "un sticker" }[d.clase] || "algo que no es texto";
    return { retener: true, motivo: "El cliente mandó " + que + ". Lo ve una persona" };
  }
  // Consultorio ligado: ante una urgencia no se agenda ni se contesta otra cosa (SQL 102).
  if (d.citas && d.citas.salud && esUrgencia(texto)) return { de: "ia", texto: TEXTO_URGENCIA, botones: [], cotizar: [], urgencia: true };
  const s = respondeSinIA(texto, d.base);
  if (s.tipo === "sin_ia") return { de: s.filtro ? "filtro" : "base", texto: s.texto, botones: s.botones || [] };
  // En horario, cuando nadie contestó a tiempo: sólo lo de la base o una cotización con sus precios (SQL 79).
  const NADIE = "Nadie del equipo contestó a tiempo";
  if (d.solo_base && s.motivo !== "cotizacion") return { retener: true, motivo: NADIE + " y no está en tu base. Lo contesta una persona" };
  if (d.tope && d.usadas >= d.tope && !d.ya_contada) return { retener: true, motivo: "Llegaste al límite de pláticas del mes. Contesta una persona" };
  if (!cfg.llave) return { retener: true, motivo: "No está en tu base y la IA todavía no está conectada" };
  let j;
  try { j = leeJSON(await pideIA(cfg, armaMensajesIA(d.negocio, d.base, d.historial && d.historial.length ? d.historial : [{ de: "cliente", texto }], d.red, d.personalidad, d.citas), f)); }
  catch (e) { return { retener: true, falla: true, motivo: e instanceof Falla ? e.message : "La IA no contestó" }; }
  if (!j || typeof j.respuesta !== "string") return { retener: true, falla: true, motivo: "La IA no dio una respuesta clara" };
  if (j.persona === true) return { retener: true, motivo: txt(j.motivo || "La IA prefirió que conteste una persona", 200), propuesta: txt(j.respuesta, 1200) };
  const ids = new Map((d.base || []).filter((p) => ["producto", "servicio", "paquete"].includes(p.tipo) && p.precio != null).map((p) => [String(p.id), p]));
  const cotizar = (Array.isArray(j.cotizar) ? j.cotizar : [])
    .map((x) => ({ id: String(x?.id || ""), cantidad: Number(x?.cantidad) }))
    .filter((x) => ids.has(x.id) && x.cantidad > 0 && x.cantidad <= 100000).slice(0, 30);
  const extra = [];
  if (cotizar.length) {
    const sub = cotizar.reduce((a, x) => a + Number(ids.get(x.id).precio) * x.cantidad, 0);
    extra.push(sub, Math.round(sub * 16) / 100, sub + Math.round(sub * 16) / 100);
    for (const x of cotizar) extra.push(Number(ids.get(x.id).precio) * x.cantidad);
  }
  if (d.citas && d.citas.salud) for (const sv of d.citas.servicios || []) if (sv.precio != null) extra.push(sv.precio);
  const reglas = revisaReglas(j.respuesta, d.base, extra);
  if (!reglas.ok) return { retener: true, motivo: reglas.motivo, propuesta: txt(j.respuesta, 1200) };
  if (cfg.revisor) {
    let rv;
    try { rv = await revisorIA(cfg, d.base, texto, j.respuesta, f, citasEnTexto(d.citas, d.red)); } catch { rv = { ok: false, falla: true, motivo: "El revisor no contestó" }; }
    if (!rv.ok) return { retener: true, falla: !!rv.falla, motivo: rv.motivo, propuesta: txt(j.respuesta, 1200) };
  }
  // Cita: sólo un horario de la lista de libres (SQL 88).
  let cita = null;
  if (j.cita && typeof j.cita === "object" && d.citas && d.citas.salud) {
    const h = (d.citas.libres || []).find((x) => x.codigo === String(j.cita.horario || "").trim().toUpperCase());
    if (!h) return { retener: true, motivo: "La IA quiso agendar un horario que no está libre", propuesta: txt(j.respuesta, 1200) };
    const tel = d.red === "whatsapp" ? String(d.contacto || "") : String(j.cita.telefono || "").replace(/\D/g, "");
    cita = { salud: true, servicio_id: h.servicio_id, profesional_id: h.profesional_id, inicia: h.inicia, clave: h.clave, servicio: h.servicio, profesional: h.profesional,
      nombre: txt(j.cita.nombre || d.cliente || "", 120).trim(), telefono: tel };
  } else if (j.cita && typeof j.cita === "object" && d.citas && d.citas.activo) {
    const ini = String(j.cita.inicio || "");
    if (!(d.citas.libres || []).includes(ini)) return { retener: true, motivo: "La IA quiso agendar un horario que no está libre", propuesta: txt(j.respuesta, 1200) };
    cita = { inicio: ini, servicio: txt(j.cita.servicio || "", 120) };
  }
  if (d.solo_base && !cotizar.length && !cita) return { retener: true, motivo: NADIE + ". La IA sólo cotiza o agenda con tu base en horario", propuesta: txt(j.respuesta, 1200) };
  return { de: "ia", texto: txt(j.respuesta.trim(), 1200), botones: [], cotizar, ...(cita ? { cita } : {}) };
}

/* ==================================================================
   5. PDF de la cotización (sin librerías: texto en Helvetica)
   ================================================================== */
const WIN = { "€": 128, "‚": 130, "„": 132, "…": 133, "‘": 145, "’": 146, "“": 147, "”": 148, "•": 149, "–": 150, "—": 151 };
function pdfTexto(s) {
  let out = "";
  for (const ch of String(s ?? "")) {
    let c = WIN[ch] ?? ch.codePointAt(0);
    if (c > 255) c = 63;                                   // «?» para lo que no cabe en WinAnsi
    const k = String.fromCharCode(c);
    out += k === "(" || k === ")" || k === "\\" ? "\\" + k : c < 32 ? " " : k;
  }
  return out;
}
const ANCHO = { " ": 278, ".": 278, ",": 278, "$": 556, "-": 333, ":": 278, "/": 278, "(": 333, ")": 333, "+": 584 };
const anchoTexto = (s, tam) => [...String(s)].reduce((a, ch) => a + (ANCHO[ch] ?? (/[0-9]/.test(ch) ? 556 : /[A-Z]/.test(ch) ? 667 : 520)), 0) * tam / 1000;

export function pdfCotizacion(c) {
  const ops = [];
  const T = (x, y, s, tam = 10, negrita = false) => ops.push(`BT /${negrita ? "F2" : "F1"} ${tam} Tf ${x.toFixed(1)} ${y.toFixed(1)} Td (${pdfTexto(s)}) Tj ET`);
  const D = (x, y, s, tam = 10, negrita = false) => T(x - anchoTexto(s, tam), y, s, tam, negrita);   // a la derecha
  const L = (x1, y1, x2, y2) => ops.push(`${x1} ${y1} m ${x2} ${y2} l S`);
  const fecha = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Mexico_City" }).format(new Date(c.creado || Date.now()));
  ops.push("0.27 0.35 0.64 rg 0 742 612 50 re f 1 1 1 rg");
  T(40, 760, txt(c.negocio?.nombre || "Cotización", 60), 18, true);
  ops.push("0 0 0 rg");
  T(40, 712, "Cotización " + c.folio, 14, true);
  D(572, 712, fecha, 10);
  if (c.cliente) T(40, 694, "Para: " + txt(c.cliente, 60), 10);
  let y = 664;
  ops.push("0.5 w 0.75 0.78 0.85 RG");
  T(40, y, "Concepto", 9, true); D(360, y, "Cantidad", 9, true); D(460, y, "Precio", 9, true); D(572, y, "Importe", 9, true);
  L(40, y - 6, 572, y - 6); y -= 22;
  for (const p of (c.partidas || []).slice(0, 30)) {
    T(40, y, txt(p.titulo, 58), 10);
    D(360, y, Number(p.cantidad).toLocaleString("es-MX"), 10);
    D(460, y, dinero(p.precio), 10);
    D(572, y, dinero(p.importe), 10);
    y -= 18;
  }
  L(320, y + 8, 572, y + 8); y -= 8;
  D(460, y, "Subtotal", 10); D(572, y, dinero(c.subtotal), 10); y -= 16;
  D(460, y, "IVA 16%", 10); D(572, y, dinero(c.iva), 10); y -= 18;
  D(460, y, "Total", 12, true); D(572, y, dinero(c.total), 12, true); y -= 34;
  if (c.notas) { T(40, y, "Notas", 9, true); y -= 14;
    for (const r of String(c.notas).match(/.{1,95}(\s|$)/g) || []) { T(40, y, r.trim(), 9); y -= 12; } y -= 8; }
  ops.push("0.4 0.43 0.5 rg");
  T(40, 40, "Precios en pesos mexicanos. Cotización hecha con Nuvoor CRM.", 8);
  const contenido = ops.join("\n");
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
    `<< /Length ${contenido.length} >>\nstream\n${contenido}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n"; const pos = [];
  objs.forEach((o, i) => { pos.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + pos.map((p) => String(p).padStart(10, "0") + " 00000 n \n").join("");
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Uint8Array.from(pdf, (ch) => ch.charCodeAt(0) & 255);
}

/* ==================================================================
   6. La función
   ================================================================== */
class Falla extends Error { constructor(m, status = 400) { super(m); this.status = status; } }
export { Falla };
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization,content-type,apikey,x-client-info", "Access-Control-Allow-Methods": "GET,POST,OPTIONS" };
const json = (status, data) => new Response(JSON.stringify(data), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const SB = () => env("SUPABASE_URL").replace(/\/+$/, "");
const SERVICIO = () => env("SUPABASE_SERVICE_ROLE_KEY");
const ANON = () => env("SUPABASE_ANON_KEY") || SERVICIO();
const VERSION = () => versionOk(env("META_GRAPH_VERSION"));

async function rpc(nombre, datos, sesion) {
  const r = await fetch(SB() + "/rest/v1/rpc/" + nombre, {
    method: "POST",
    headers: { apikey: sesion ? ANON() : SERVICIO(), Authorization: "Bearer " + (sesion || SERVICIO()), "Content-Type": "application/json" },
    body: JSON.stringify(datos || {}), signal: AbortSignal.timeout(12000),
  });
  const d = r.status === 204 ? null : await r.json().catch(() => null);
  if (!r.ok) {
    const sinPermiso = r.status === 401 || r.status === 403 || d?.code === "42501";
    if (d?.code === "PGRST202") throw new Falla("Falta correr el SQL 76 en Lab → Base de datos", 503);
    throw new Falla(String(d?.message || "No se pudo consultar la base").slice(0, 240), sinPermiso ? 403 : 409);
  }
  return d;
}

async function graph(metodo, ruta, token, cuerpo, query) {
  const u = new URL("https://graph.facebook.com/" + VERSION() + "/" + ruta.replace(/^\/+/, ""));
  for (const [k, v] of Object.entries(query || {})) u.searchParams.set(k, String(v));
  const r = await fetch(u, { method: metodo, headers: { ...(token ? { Authorization: "Bearer " + token } : {}), ...(cuerpo ? { "Content-Type": "application/json" } : {}) },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined, signal: AbortSignal.timeout(15000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Falla(errorMeta(j), 409); e.meta = j; throw e; }
  return j;
}

// Nombre y foto del cliente en Messenger e Instagram (SQL 91). WhatsApp no da la foto.
// La API de perfil de Meta sólo contesta si el cliente ya escribió; la liga de la foto vence en días.
export function camposPerfil(red) {
  return red === "instagram" ? "name,username,profile_pic" : red === "messenger" ? "first_name,last_name,profile_pic" : "";
}
export function leePerfil(red, j) {
  const foto = typeof j?.profile_pic === "string" && /^https:\/\//.test(j.profile_pic) ? j.profile_pic.slice(0, 2000) : "";
  const nombre = red === "instagram" ? txt(j?.name || (j?.username ? "@" + j.username : ""), 80)
    : txt([j?.first_name, j?.last_name].filter(Boolean).join(" "), 80);
  return { nombre, foto };
}
async function perfilCliente(ev, f = fetch) {
  const campos = camposPerfil(ev.tipo); if (!campos || ev.eco) return;
  const falta = await rpc("nexus_ia_perfil_falta", { p_red: ev.tipo, p_canal: ev.canal, p_contacto: ev.contacto }).catch(() => null);
  if (!falta?.platica_id) return;
  let perfil = { nombre: "", foto: "" };
  try {
    const token = await llaveDe({ prueba: falta.prueba, canal_id: falta.canal_id });
    const u = new URL("https://graph.facebook.com/" + VERSION() + "/" + ev.contacto);
    u.searchParams.set("fields", campos);
    const r = await f(u, { headers: { Authorization: "Bearer " + token }, signal: AbortSignal.timeout(8000) });
    if (r.ok) perfil = leePerfil(ev.tipo, await r.json().catch(() => ({})));
  } catch (e) { console.error("nuvoor-ia perfil", e?.message); }
  // Aunque no haya foto se marca la fecha, para no preguntar a Meta en cada mensaje.
  await rpc("nexus_ia_guarda_perfil", { p_platica: falta.platica_id, p_nombre: perfil.nombre, p_foto: perfil.foto }).catch(() => {});
}

// La llave para mandar por un canal.
async function llaveDe(canal) {
  if (canal.prueba) {
    const t = env("WHATSAPP_TOKEN");
    if (!t) throw new Falla("Falta WHATSAPP_TOKEN (número de prueba) en los secretos de Supabase", 503);
    return t;
  }
  const cif = await rpc("nexus_ia_llave", { p_canal: canal.canal_id });
  if (!cif) throw new Falla("Ese canal no tiene llave. Vuelve a conectarlo en Canales y plan", 409);
  return (await descifra(cif, env("NUVOOR_IA_LLAVE"))).t;
}

// A qué formas del número se intenta mandar: primero la que ya funcionó con esa plática (SQL 77).
async function formasDe(canal) {
  const formas = formasWhatsApp(canal.contacto);
  if (!canal.platica_id) return formas;
  const ya = await rpc("nexus_ia_envio_a", { p_platica: canal.platica_id }).catch(() => null);
  return typeof ya === "string" && soloNumeros(ya) ? [ya].concat(formas.filter((x) => x !== ya)) : formas;
}

async function manda(canal, m) {
  const token = await llaveDe(canal);
  const formas = canal.red === "whatsapp" ? await formasDe(canal) : [canal.contacto];
  for (let i = 0; i < formas.length; i++) {
    const envio = armaEnvio(canal.red, canal.cuenta, formas[i], m, VERSION(), true);
    const r = await fetch(envio.url, { method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify(envio.body), signal: AbortSignal.timeout(15000) });
    const res = await r.json().catch(() => ({}));
    if (r.ok) {
      const id = idEnviado(canal.red, res);
      if (!id) return { error: "Meta no confirmó el envío" };
      // Si funcionó otra forma del número, se recuerda para esa plática.
      if (i > 0 && canal.platica_id)
        await rpc("nexus_ia_recuerda_envio", { p_platica: canal.platica_id, p_numero: formas[i] }).catch(() => {});
      return { id, numero: formas[i] };
    }
    const code = Number(res?.error?.code);
    if (code === 190 && !canal.prueba) await rpc("nexus_ia_canal_error", { p_canal: canal.canal_id, p_error: errorMeta(res) }).catch(() => {});
    if (!(canal.red === "whatsapp" && REINTENTA_NUMERO.has(code) && i < formas.length - 1)) return { error: errorMeta(res), codigo: code };
  }
  return { error: "Meta no aceptó el mensaje" };
}

// PDF a la carpeta privada y liga firmada (24 h) para que Meta lo baje.
async function subePDF(c) {
  const ruta = c.negocio.id + "/" + c.folio + "-" + String(c.id).slice(0, 8) + ".pdf";
  const r = await fetch(SB() + "/storage/v1/object/nuvoor-ia/" + ruta, {
    method: "POST", headers: { apikey: SERVICIO(), Authorization: "Bearer " + SERVICIO(), "Content-Type": "application/pdf", "x-upsert": "true" },
    body: pdfCotizacion(c), signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Falla("No pude guardar el PDF (¿corriste el SQL 76?)", 503);
  const f = await fetch(SB() + "/storage/v1/object/sign/nuvoor-ia/" + ruta, {
    method: "POST", headers: { apikey: SERVICIO(), Authorization: "Bearer " + SERVICIO(), "Content-Type": "application/json" },
    body: JSON.stringify({ expiresIn: 86400 }), signal: AbortSignal.timeout(10000) });
  const j = await f.json().catch(() => ({}));
  if (!f.ok || !j.signedURL) throw new Falla("No pude preparar la liga del PDF", 503);
  return { ruta, url: SB() + "/storage/v1" + (String(j.signedURL).startsWith("/") ? "" : "/") + j.signedURL };
}

// ---------- Meta → Nuvoor IA ----------
// Por qué contestó la IA (fuera de horario, nadie contestó, nadie trabaja hoy). Sin el SQL 79 no pasa nada.
async function motivo(g, m) {
  if (m && g && g.mensaje_id) await rpc("nexus_ia_motivo", { p_mensaje: g.mensaje_id, p_motivo: m }).catch(() => {});
}

// ---------- SQL 95: anuncios, mensajes programados y reparto ----------
async function guardaAnuncio(ev) {
  await rpc("nexus_ia_guarda_anuncio", { p_tipo: ev.tipo, p_canal: ev.canal, p_contacto: ev.contacto, p_anuncio: ev.anuncio }).catch(() => {});
}
// Los mensajes programados que ya tocan. La base los entrega una sola vez (pendiente → enviando con candado)
// y no entrega los que pasaron las 24 horas del último mensaje del cliente. Sin el SQL 95 no hace nada.
export async function programados(negocio, enviar = manda) {
  const lote = await rpc("nexus_ia_programados_toma", { p_negocio: negocio || null }).catch(() => []);
  let n = 0;
  for (const x of Array.isArray(lote) ? lote : []) {
    let res;
    try { res = await enviar({ canal_id: x.canal_id, red: x.red, cuenta: x.cuenta, contacto: x.contacto, prueba: x.prueba, platica_id: x.platica_id }, { texto: x.texto }); }
    catch (e) { res = { error: e instanceof Falla ? e.message : "No se pudo hablar con Meta" }; }
    await rpc("nexus_ia_resultado_envio", { p_mensaje: x.mensaje_id, p_id_meta: res.id || null, p_error: res.error || "" }).catch(() => {});
    await rpc("nexus_ia_programado_listo", { p_id: x.programado, p_error: res.error || "" }).catch(() => {});
    if (!res.error) n++;
  }
  return n;
}
async function tareas(negocio) {
  const enviados = await programados(negocio);
  const repartidas = await rpc("nexus_ia_reparte_pendientes", { p_negocio: negocio || null }).catch(() => 0);
  await limpiaMockups();
  return { enviados, repartidas: Number(repartidas) || 0 };
}

// Las pláticas en las que la IA esperaba y nadie contestó (SQL 79). Sin el SQL 79 regresa [].
async function vencidas(negocio) {
  const v = await rpc("nexus_ia_vencidas", { p_negocio: negocio || null }).catch(() => []);
  return Array.isArray(v) ? v.filter((x) => x && x.contestar) : [];
}

// La IA armó una cotización: precios de la base, PDF y se manda.
async function mandaCotizacion(canal, platica, partidas, notas, motivoIA) {
  try {
    const c = await rpc("nexus_ia_cotiza_servicio", { p_platica: platica, p_partidas: partidas, p_notas: notas });
    const pdf = await subePDF(c);
    const cap = "Cotización " + c.folio + " por " + dinero(c.total) + " con IVA";
    const e = await manda(canal, { texto: cap, documento: { url: pdf.url, nombre: c.folio + ".pdf" } });
    await rpc("nexus_ia_cotizacion_lista", { p_id: c.id, p_ruta: pdf.ruta, p_estado: e.error ? "fallo" : "enviada" });
    const gc = await rpc("nexus_ia_guarda_salida", { p_platica: platica, p_de: "ia", p_texto: cap, p_estado: e.error ? "fallo" : "enviado", p_id_meta: e.id || "",
      p_error: e.error || "", p_media: { cotizacion: c.id, folio: c.folio }, p_clase: "documento", p_necesita: !!e.error, p_motivo: e.error ? "No se pudo mandar la cotización" : "" });
    await motivo(gc, motivoIA);
    return c;
  } catch (e) {
    await rpc("nexus_ia_guarda_salida", { p_platica: platica, p_de: "ia", p_texto: "", p_estado: "retenido", p_id_meta: "", p_error: "",
      p_media: {}, p_clase: "texto", p_necesita: true, p_motivo: "No se pudo armar la cotización: " + (e instanceof Falla ? e.message : "error") }).catch(() => {});
    return null;
  }
}

async function procesa(r) {
  const canal = { canal_id: r.canal_id, red: r.red, cuenta: r.cuenta, contacto: r.contacto, prueba: r.prueba, platica_id: r.platica_id };
  // Mockup con foto real (SQL 180): si el mensaje es de eso, aquí se contesta. Sin el SQL 180, o apagado, sigue como antes.
  if (r.contestar && !r.propone && await mockupAuto(r, canal)) return;
  if (r.solo_mockup) return;                       // no era del mockup: la espera del horario sigue su curso
  // Personalidad del negocio (SQL 81). Sin el SQL 81 contesta como antes.
  const personalidad = r.negocio && r.negocio.id ? await rpc("nexus_ia_personalidad_servicio", { p_negocio: r.negocio.id }).catch(() => null) : null;
  // Citas (SQL 88): si el negocio agenda, la IA ofrece horarios libres.
  if (r.negocio && r.negocio.id) await sincronizaCalendario(r.negocio.id).catch(() => null);
  const salud = r.negocio && r.negocio.id ? await citasSalud(r.negocio.id).catch(() => null) : null;
  const citas = salud || (r.negocio && r.negocio.id ? await rpc("nexus_ia_citas_servicio", { p_negocio: r.negocio.id }).catch(() => null) : null);
  const d = await decide(Object.assign({}, r, { personalidad, citas }));
  // Consultorio: primero se agenda y sólo si quedó, se confirma. Si se ocupó, se ofrecen otras horas.
  if (!d.retener && d.cita && d.cita.salud && !r.propone) {
    const a = await rpc("salud_crm_agenda", { p_negocio: r.negocio.id, p_servicio: d.cita.servicio_id, p_profesional: d.cita.profesional_id, p_inicia: d.cita.inicia,
      p_nombre: d.cita.nombre, p_telefono: d.cita.telefono }).catch(() => ({ ok: false, motivo: "error" }));
    if (a && a.ok) {
      // La confirmación sale de lo que quedó en la agenda, no de lo que escribió la IA.
      const nombre = d.cita.nombre ? d.cita.nombre.split(/\s+/)[0] : "", sv = String(a.servicio || d.cita.servicio || "");
      const servicio = /^[A-ZÁÉÍÓÚÑ][a-záéíóúñ]/.test(sv) ? sv[0].toLowerCase() + sv.slice(1) : sv, con = a.con || d.cita.profesional;
      d.texto = "Listo" + (nombre ? ", " + nombre : "") + ": tu cita de " + servicio + " quedó el " + horaBonita(claveMX(a.inicia || d.cita.inicia)).replace(", ", " a las ") +
        (con ? " con " + con : "") + "." + (a.precio != null ? " El costo es de " + dinero(a.precio) + "." : "") + " Si necesitas cambiarla, escríbeme por aquí.";
    }
    if (!a || !a.ok) {
      const m = a && a.motivo;
      if (m === "ocupado" || m === "hora") {
        const otra = await citasSalud(r.negocio.id).catch(() => null);
        const ops = ((otra && otra.libres) || []).filter((x) => x.servicio_id === d.cita.servicio_id && x.clave !== d.cita.clave).slice(0, 3);
        d.texto = ops.length ? "Ese horario se acaba de ocupar. Te puedo ofrecer: " + ops.map((x) => horaBonita(x.clave) + " con " + x.profesional).join("; ") + ". ¿Cuál te acomoda?"
          : "Ese horario se acaba de ocupar y por ahora no veo otro libre. Le pido a alguien del consultorio que te escriba.";
        d.necesita = !ops.length; d.cita = null;
      } else if (m === "datos") {
        d.texto = "Para apartar tu cita necesito tu nombre completo" + (r.red === "whatsapp" ? "" : " y un teléfono de 10 dígitos") + ". ¿Me los compartes?"; d.cita = null;
      } else {
        await rpc("nexus_ia_guarda_salida", { p_platica: r.platica_id, p_de: "ia", p_texto: d.texto, p_estado: "retenido", p_id_meta: "", p_error: "",
          p_media: { propuesta: true }, p_clase: "texto", p_necesita: true, p_motivo: "La IA no pudo agendar en el consultorio. Revísala con el cliente" });
        return;
      }
    }
  }
  if (r.propone && !d.retener) {
    // La IA sólo propone: una persona la manda desde la bandeja.
    await rpc("nexus_ia_guarda_salida", { p_platica: r.platica_id, p_de: d.de, p_texto: d.texto, p_estado: "retenido", p_id_meta: "", p_error: "",
      p_media: { propuesta: true, botones: d.botones || [] }, p_clase: "texto", p_necesita: true, p_motivo: "Respuesta de la IA lista para revisar" });
    return;
  }
  if (d.retener) {
    await rpc("nexus_ia_guarda_salida", { p_platica: r.platica_id, p_de: "ia", p_texto: d.propuesta || "", p_estado: "retenido", p_id_meta: "", p_error: "",
      p_media: d.propuesta ? { propuesta: true } : {}, p_clase: "texto", p_necesita: true, p_motivo: d.motivo });
    // Si fue una falla de la IA, cuando el cliente vuelva a escribir se intenta otra vez (SQL 81).
    if (d.falla) await rpc("nexus_ia_marca_falla", { p_platica: r.platica_id }).catch(() => {});
    return;
  }
  let res;
  try { res = await manda(canal, { texto: d.texto, botones: d.botones }); } catch (e) { res = { error: e instanceof Falla ? e.message : "No se pudo hablar con Meta" }; }
  const g = await rpc("nexus_ia_guarda_salida", { p_platica: r.platica_id, p_de: d.de, p_texto: d.texto, p_estado: res.error ? "fallo" : "enviado",
    p_id_meta: res.id || "", p_error: res.error || "", p_media: d.botones && d.botones.length ? { botones: d.botones } : {}, p_clase: "texto",
    p_necesita: !!res.error || !!d.urgencia || !!d.necesita,
    p_motivo: res.error ? "No se pudo mandar: " + res.error : d.urgencia ? "Posible urgencia: el cliente necesita a una persona ya" : d.necesita ? "No hay horarios libres en el consultorio" : "" });
  await motivo(g, r.motivo_ia);
  if (!res.error && d.cita && !d.cita.salud) {
    const a = await rpc("nexus_ia_agenda_ia", { p_platica: r.platica_id, p_inicio: d.cita.inicio, p_servicio: d.cita.servicio }).catch(() => null);
    if (!a || !a.ok) await rpc("nexus_ia_guarda_salida", { p_platica: r.platica_id, p_de: "ia", p_texto: "", p_estado: "retenido", p_id_meta: "", p_error: "",
      p_media: {}, p_clase: "texto", p_necesita: true, p_motivo: "La IA confirmó una cita pero ese horario ya se ocupó. Revísala con el cliente" }).catch(() => {});
  }
  if (res.error || !(d.cotizar && d.cotizar.length)) return;
  await mandaCotizacion(canal, r.platica_id, d.cotizar, "", r.motivo_ia);
}

const enFondo = (p) => {
  const t = p.catch((e) => console.error("nuvoor-ia", e?.message));
  if (globalThis.EdgeRuntime?.waitUntil) globalThis.EdgeRuntime.waitUntil(t); else return t;
};

export async function webhook(req) {
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (bytes.byteLength > 1_000_000) return new Response("grande", { status: 413 });
  if (!(await firmaValida(env("META_APP_SECRET"), bytes, req.headers.get("x-hub-signature-256")))) return new Response("firma", { status: 401 });
  let body;
  try { body = JSON.parse(new TextDecoder().decode(bytes)); } catch { return new Response("ok", { status: 200 }); }
  let fallo = false; const pendientes = [], historial = [], perfiles = [];
  for (const ev of leeWebhook(body)) {
    try {
      if (ev.kind === "estado") { await rpc("nexus_ia_estado_envio", { p_id_meta: ev.id_meta, p_estado: ev.estado, p_error: ev.error }); continue; }
      if (ev.kind === "preferencia") { await rpc("nexus_ia_preferencia", { p_canal: ev.canal, p_contacto: ev.contacto, p_valor: ev.valor }); continue; }
      if (ev.kind === "anuncio") { await guardaAnuncio(ev); continue; }
      // El historial sólo se guarda: nunca hace contestar a la IA (SQL 86).
      if (ev.kind === "historial") { const { kind: _h, ...p } = ev; historial.push(p); continue; }
      // Un eco de lo que mandó esta misma función no se guarda dos veces; el resto lo escribió una persona.
      if (ev.eco && ev.app_id && ev.app_id === env("META_APP_ID")) continue;
      const { kind: _k, app_id: _a, anuncio: _n, ...p } = ev;
      const r = await rpc("nexus_ia_recibe", { p });
      if (ev.anuncio) await guardaAnuncio(ev);
      if (r && (r.contestar || r.propone)) pendientes.push(r);
      // En horario la IA espera, pero a quien ya está armando su mockup no se le deja esperando (SQL 180).
      else if (r && r.espera) { const sg = await rpc("nexus_mockup_sigue", { p_red: ev.tipo, p_canal: ev.canal, p_contacto: ev.contacto }).catch(() => null); if (sg && sg.contestar) pendientes.push(sg); }
      if (!ev.eco && (ev.tipo === "messenger" || ev.tipo === "instagram")) perfiles.push(ev);
    } catch (e) { console.error("nuvoor-ia", e?.message); fallo = true; }
  }
  for (let i = 0; i < historial.length; i += 200) {
    try { await rpc("nexus_ia_importa", { p: historial.slice(i, i + 200) }); } catch (e) { console.error("nuvoor-ia historial", e?.message); fallo = true; }
  }
  for (const r of pendientes) { const w = enFondo(procesa(r)); if (w) await w; }
  for (const ev of perfiles) { const w = enFondo(perfilCliente(ev)); if (w) await w; }
  // De paso, contesta las esperas que ya vencieron, manda los mensajes programados y reparte las que esperaban.
  const w = enFondo(vencidas(null).then(async (v) => { for (const r of v) await procesa(r); }).then(() => tareas(null))); if (w) await w;
  return new Response(fallo ? "reintenta" : "EVENT_RECEIVED", { status: fallo ? 500 : 200 });
}

// ---------- La app → Nuvoor IA ----------
async function usuarioDe(sesion) {
  const r = await fetch(SB() + "/auth/v1/user", { headers: { apikey: ANON(), Authorization: "Bearer " + sesion }, signal: AbortSignal.timeout(8000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j?.id) throw new Falla("Inicia sesión otra vez", 401);
  return j.id;
}

async function dueno(sesion, negocio) {
  const p = await rpc("nexus_ia_puedo_conectar", { p_negocio: negocio }, sesion);
  if (!p?.dueno) throw new Falla("Sólo el dueño conecta canales", 403);
  return p;
}

async function estado(sesion, d) {
  const p = await dueno(sesion, d.negocio);
  return json(200, { ok: true, app_id: env("META_APP_ID"), config_id: env("META_ES_CONFIG_ID"), login_config_id: env("META_LOGIN_CONFIG_ID"),
    version: VERSION(), webhook: SB() + "/functions/v1/nuvoor-ia",
    listo: { app: !!(env("META_APP_ID") && env("META_APP_SECRET")), webhook: !!env("META_VERIFY_TOKEN"), whatsapp: !!env("META_ES_CONFIG_ID"),
             cifrado: env("NUVOOR_IA_LLAVE").length >= 32, ia: !!(env("NVIDIA_API_KEY") || env("IA_LLAVE")), prueba: p.equipo_nuvoor && !!env("WHATSAPP_TOKEN") } });
}

async function canjeaCodigo(code) {
  if (!env("META_APP_ID") || !env("META_APP_SECRET")) throw new Falla("Faltan META_APP_ID y META_APP_SECRET en los secretos de Supabase", 503);
  const j = await graph("GET", "oauth/access_token", "", null, { client_id: env("META_APP_ID"), client_secret: env("META_APP_SECRET"), code });
  if (!j.access_token) throw new Falla("Meta no regresó la llave. Intenta conectar otra vez", 409);
  return j.access_token;
}

// Registro integrado v5 (oct 2026): la cuenta llega como waba_id o como messaging_account_ids[0].
export function datosRegistro(wa) {
  const w = wa && typeof wa === "object" ? wa : {};
  const cuenta = soloNumeros(String(w.waba_id || "")) ? String(w.waba_id)
    : (Array.isArray(w.messaging_account_ids) ? w.messaging_account_ids.map(String).find(soloNumeros) : "") || "";
  const numero = soloNumeros(String(w.phone_number_id || "")) ? String(w.phone_number_id)
    : (Array.isArray(w.phone_number_ids) ? w.phone_number_ids.map(String).find(soloNumeros) : "") || "";
  return { cuenta, numero, coexistencia: w.coexistencia === true };
}

async function conectarWhatsApp(sesion, d) {
  await dueno(sesion, d.negocio);
  const usuario = await usuarioDe(sesion);
  const x = datosRegistro({ waba_id: d.waba_id, messaging_account_ids: d.messaging_account_ids, phone_number_id: d.phone_number_id, coexistencia: d.coexistencia === true });
  if (!d.code || !x.cuenta || !x.numero) throw new Falla("Meta no terminó el registro. Intenta otra vez", 400);
  const token = await canjeaCodigo(String(d.code).slice(0, 1000));
  const num = await graph("GET", x.numero, token, null, { fields: "display_phone_number,verified_name" });
  await graph("POST", x.cuenta + "/subscribed_apps", token);
  let aviso = "", pin = "";
  if (x.coexistencia) {
    // El número sigue en la app WhatsApp Business del celular: no se registra otra vez. Hay 24 horas
    // para pedir los contactos y el historial (hasta 180 días), y cada uno se pide una sola vez.
    const pide = async (tipo) => { try { await graph("POST", x.numero + "/smb_app_data", token, { messaging_product: "whatsapp", sync_type: tipo }); return true; } catch (e) { return e.message; } };
    const c = await pide("smb_app_state_sync"), h = await pide("history");
    aviso = (c === true && h === true) ? "Sigues contestando desde tu celular. El historial de tus pláticas va llegando en unos minutos."
      : "Quedó conectado, pero Meta no aceptó traer " + (c !== true && h !== true ? "los contactos ni el historial" : c !== true ? "los contactos" : "el historial") + ".";
  } else {
    // El número queda listo para la API de la nube con un PIN de 6 cifras que guardamos cifrado.
    pin = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, "0");
    try { await graph("POST", x.numero + "/register", token, { messaging_product: "whatsapp", pin }); }
    catch (e) { aviso = "Meta dijo: " + e.message + ". Si el número ya estaba registrado, no pasa nada."; }
  }
  const cifrado = await cifra(pin ? { t: token, pin } : { t: token }, env("NUVOOR_IA_LLAVE"));
  const nombre = txt([num.verified_name, num.display_phone_number].filter(Boolean).join(" · "), 80);
  const r = await rpc("nexus_ia_registra_canal", { p_negocio: d.negocio, p_usuario: usuario, p_red: "whatsapp", p_cuenta: x.numero,
    p_nombre: nombre, p_extra: { waba: x.cuenta, coexistencia: x.coexistencia }, p_cifrado: cifrado, p_prueba: false });
  return json(200, { ok: true, canal: r.id, nombre, aviso, coexistencia: x.coexistencia });
}

async function conectarPaginas(sesion, d) {
  await dueno(sesion, d.negocio);
  const usuario = await usuarioDe(sesion);
  let corto = String(d.token || "");
  if (d.code) corto = await canjeaCodigo(String(d.code).slice(0, 1000));
  if (!corto) throw new Falla("Meta no terminó el inicio. Intenta otra vez", 400);
  // solo: "messenger" o "instagram" (botones separados); vacío conecta los dos, como antes.
  const solo = d.solo === "messenger" || d.solo === "instagram" ? d.solo : "";
  // Llave larga de la persona → llaves de sus páginas (no vencen mientras la persona no cambie su contraseña).
  const largo = await graph("GET", "oauth/access_token", "", null, { grant_type: "fb_exchange_token", client_id: env("META_APP_ID"), client_secret: env("META_APP_SECRET"), fb_exchange_token: corto });
  const paginas = await graph("GET", "me/accounts", largo.access_token || corto, null, { fields: "id,name,access_token,instagram_business_account{id,username}", limit: 25 });
  const hechos = [];
  let sinIg = 0;
  for (const pg of (paginas.data || []).slice(0, 10)) {
    if (!soloNumeros(pg.id) || !pg.access_token) continue;
    const ig = pg.instagram_business_account;
    const hayIg = !!(ig && soloNumeros(ig.id));
    if (solo === "instagram" && !hayIg) { sinIg++; continue; }
    await graph("POST", pg.id + "/subscribed_apps", pg.access_token, null, { subscribed_fields: "messages,messaging_postbacks,message_echoes" });
    const cifrado = await cifra({ t: pg.access_token }, env("NUVOOR_IA_LLAVE"));
    if (solo !== "instagram") {
      await rpc("nexus_ia_registra_canal", { p_negocio: d.negocio, p_usuario: usuario, p_red: "messenger", p_cuenta: pg.id, p_nombre: txt(pg.name, 80),
        p_extra: {}, p_cifrado: cifrado, p_prueba: false });
      hechos.push("Messenger · " + txt(pg.name, 60));
    }
    if (solo !== "messenger" && hayIg) {
      await rpc("nexus_ia_registra_canal", { p_negocio: d.negocio, p_usuario: usuario, p_red: "instagram", p_cuenta: ig.id, p_nombre: txt(ig.username ? "@" + ig.username : pg.name, 80),
        p_extra: { pagina: pg.id }, p_cifrado: cifrado, p_prueba: false });
      hechos.push("Instagram · " + txt(ig.username ? "@" + ig.username : pg.name, 60));
    }
  }
  if (!hechos.length && solo === "instagram" && sinIg) throw new Falla("Esa página no tiene una cuenta de Instagram profesional vinculada. Vincula tu Instagram a la página en Meta y vuelve a intentar", 409);
  if (!hechos.length) throw new Falla("Meta no regresó páginas. Al conectar, elige la página de tu negocio", 409);
  return json(200, { ok: true, conectados: hechos });
}

async function conectarPrueba(sesion, d) {
  const p = await dueno(sesion, d.negocio);
  if (!p.equipo_nuvoor) throw new Falla("El número de prueba sólo lo conecta el equipo de Nuvoor", 403);
  if (!soloNumeros(d.cuenta)) throw new Falla("Pega el «Phone number ID» del número de prueba (sólo números)", 400);
  if (!env("WHATSAPP_TOKEN")) throw new Falla("Primero pega WHATSAPP_TOKEN en los secretos de Supabase", 503);
  const usuario = await usuarioDe(sesion);
  const r = await rpc("nexus_ia_registra_canal", { p_negocio: d.negocio, p_usuario: usuario, p_red: "whatsapp", p_cuenta: d.cuenta,
    p_nombre: txt(d.nombre || "Número de prueba de Meta", 80), p_extra: {}, p_cifrado: "", p_prueba: true });
  return json(200, { ok: true, canal: r.id });
}

async function enviar(sesion, d) {
  const p = await rpc("nexus_ia_prepara_envio", { p_platica: d.platica, p_texto: d.texto, p_nombre: txt(d.nombre, 60) }, sesion);
  let res;
  try { res = await manda({ ...p, platica_id: d.platica }, { texto: p.texto }); } catch (e) { res = { error: e instanceof Falla ? e.message : "No se pudo hablar con Meta" }; }
  await rpc("nexus_ia_resultado_envio", { p_mensaje: p.mensaje_id, p_id_meta: res.id || "", p_error: res.error || "" });
  return json(200, { ok: !res.error, mensaje_id: p.mensaje_id, estado: res.error ? "fallo" : "enviado", error: res.error || "" });
}

async function cotizar(sesion, d) {
  const c = await rpc("nexus_ia_cotiza", { p_platica: d.platica, p_partidas: d.partidas, p_notas: txt(d.notas, 500) }, sesion);
  const pdf = await subePDF(c);
  const cap = "Te mando la cotización " + c.folio + " por " + dinero(c.total) + " con IVA.";
  const p = await rpc("nexus_ia_prepara_envio", { p_platica: d.platica, p_texto: cap, p_nombre: txt(d.nombre, 60) }, sesion);
  let res;
  try { res = await manda({ ...p, platica_id: d.platica }, { texto: cap, documento: { url: pdf.url, nombre: c.folio + ".pdf" } }); } catch (e) { res = { error: e instanceof Falla ? e.message : "No se pudo hablar con Meta" }; }
  await rpc("nexus_ia_resultado_envio", { p_mensaje: p.mensaje_id, p_id_meta: res.id || "", p_error: res.error || "", p_media: { cotizacion: c.id, folio: c.folio } });
  await rpc("nexus_ia_cotizacion_lista", { p_id: c.id, p_ruta: pdf.ruta, p_estado: res.error ? "fallo" : "enviada" });
  return json(200, { ok: !res.error, folio: c.folio, total: c.total, cotizacion: c.id, error: res.error || "" });
}

/* ---------- Archivos por plática y mockup (SQL 83) ---------- */
const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "application/pdf": "pdf", "audio/ogg": "ogg", "audio/mpeg": "mp3",
  "audio/mp4": "m4a", "audio/aac": "aac", "video/mp4": "mp4", "video/3gpp": "3gp", "text/plain": "txt",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "application/msword": "doc", "application/vnd.ms-excel": "xls", "application/zip": "zip" };
export const extDe = (mime) => EXT[String(mime || "").split(";")[0].trim().toLowerCase()] || "bin";
// Sólo se bajan archivos de los servidores de Meta (las ligas de Messenger e Instagram llegan en el aviso de Meta).
export const ligaDeMeta = (u) => { try { const x = new URL(u); return x.protocol === "https:" && /(^|\.)(fbcdn\.net|fbsbx\.com|cdninstagram\.com|facebook\.com|whatsapp\.net)$/.test(x.hostname); } catch { return false; } };
const MAX_ARCHIVO = 25 * 1024 * 1024;

async function firmaRuta(ruta, segundos) {
  const f = await fetch(SB() + "/storage/v1/object/sign/nuvoor-ia/" + ruta, {
    method: "POST", headers: { apikey: SERVICIO(), Authorization: "Bearer " + SERVICIO(), "Content-Type": "application/json" },
    body: JSON.stringify({ expiresIn: segundos }), signal: AbortSignal.timeout(10000) });
  const j = await f.json().catch(() => ({}));
  if (!f.ok || !j.signedURL) throw new Falla("No pude preparar la liga del archivo", 503);
  return SB() + "/storage/v1" + (String(j.signedURL).startsWith("/") ? "" : "/") + j.signedURL;
}
async function guardaEnCarpeta(ruta, bytes, mime) {
  const r = await fetch(SB() + "/storage/v1/object/nuvoor-ia/" + ruta, {
    method: "POST", headers: { apikey: SERVICIO(), Authorization: "Bearer " + SERVICIO(), "Content-Type": mime || "application/octet-stream", "x-upsert": "true" },
    body: bytes, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Falla("No pude guardar el archivo (¿corriste el SQL 76?)", 503);
}
async function bajaLimitado(u, headers) {
  const r = await fetch(u, { headers, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Falla("Meta ya no tiene ese archivo (" + r.status + ")", 409);
  const largo = Number(r.headers.get("content-length") || 0);
  if (largo > MAX_ARCHIVO) throw new Falla("El archivo pesa más de 25 MB", 413);
  const b = new Uint8Array(await r.arrayBuffer());
  if (b.byteLength > MAX_ARCHIVO) throw new Falla("El archivo pesa más de 25 MB", 413);
  return { bytes: b, mime: txt(r.headers.get("content-type") || "", 80) };
}

// Baja de Meta el archivo de un mensaje (WhatsApp por su id; Messenger e Instagram por la liga del aviso).
async function bajaDeMeta(a) {
  const m = a.media || {};
  let baj;
  if (a.red === "whatsapp") {
    if (!m.id) throw new Falla("Ese archivo no trae datos de Meta", 409);
    const token = await llaveDe({ canal_id: a.canal_id, prueba: a.prueba });
    const info = await graph("GET", String(m.id).replace(/[^0-9]/g, ""), token);
    if (Number(info.file_size) > MAX_ARCHIVO) throw new Falla("El archivo pesa más de 25 MB", 413);
    if (!ligaDeMeta(info.url)) throw new Falla("Meta dio una liga que no reconozco", 409);
    baj = await bajaLimitado(info.url, { Authorization: "Bearer " + token });
    baj.mime = txt(info.mime_type || baj.mime, 80);
  } else {
    if (!ligaDeMeta(m.url)) throw new Falla("Ese archivo ya no está en Meta", 409);
    baj = await bajaLimitado(m.url, {});
  }
  return baj;
}

// Abre un archivo de la plática: la primera vez lo baja de Meta y lo guarda; después sólo da la liga.
async function archivo(sesion, d) {
  const a = await rpc("nexus_ia_archivo_de", { p_mensaje: d.mensaje }, sesion);
  const m = a.media || {};
  if (m.ruta) return json(200, { ok: true, url: await firmaRuta(m.ruta, 3600), mime: m.mime || "", nombre: m.nombre || "" });
  const baj = await bajaDeMeta(a);
  const ruta = a.negocio_id + "/archivos/" + a.mensaje_id + "." + extDe(baj.mime || m.mime);
  await guardaEnCarpeta(ruta, baj.bytes, baj.mime || m.mime);
  await rpc("nexus_ia_guarda_ruta", { p_mensaje: a.mensaje_id, p_ruta: ruta, p_mime: baj.mime || m.mime || "" });
  return json(200, { ok: true, url: await firmaRuta(ruta, 3600), mime: baj.mime || m.mime || "", nombre: m.nombre || "" });
}

// El mockup que armó la app (PNG) se guarda, se manda al cliente como imagen y queda en sus archivos.
export function pngDeDataURL(u) {
  const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(String(u || ""));
  if (!m) throw new Falla("El mockup no es una imagen PNG", 400);
  const bin = atob(m[1]); const b = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
  if (b.byteLength > 4 * 1024 * 1024) throw new Falla("El mockup pesa más de 4 MB", 413);
  if (!(b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47)) throw new Falla("El mockup no es una imagen PNG", 400);
  return b;
}
async function mandaMockup(sesion, d) {
  const png = pngDeDataURL(d.png);
  const cap = txt(String(d.texto || "").trim() || "Te mando el mockup con tu logo.", 1024);
  const p = await rpc("nexus_ia_prepara_envio", { p_platica: d.platica, p_texto: cap, p_nombre: txt(d.nombre, 60) }, sesion);
  // prepara_envio ya revisó que la plática sea de su negocio; la carpeta va por canal.
  const ruta = p.canal_id + "/mockups/" + p.mensaje_id + ".png";
  await guardaEnCarpeta(ruta, png, "image/png");
  const url = await firmaRuta(ruta, 86400);
  let res;
  try { res = await manda({ ...p, platica_id: d.platica }, { texto: cap, imagen: { url } }); } catch (e) { res = { error: e instanceof Falla ? e.message : "No se pudo hablar con Meta" }; }
  await rpc("nexus_ia_resultado_envio", { p_mensaje: p.mensaje_id, p_id_meta: res.id || "", p_error: res.error || "", p_media: { mockup: true, ruta, mime: "image/png", nombre: "mockup.png" } });
  return json(200, { ok: !res.error, mensaje_id: p.mensaje_id, error: res.error || "" });
}

/* ---------- Mockup con foto real y link (SQL 180 y función nuvoor-mockup) ----------
   El cliente manda su diseño, y si quiere la foto de su prenda. Aquí se decide qué falta y se contesta en el chat;
   las fotos las acomoda y las pinta la función nuvoor-mockup. En el chat no se puede mover nada: por eso va un link. */
const RE_PRENDA = /\b(playera|camiseta|camisa|polo|sudadera|sueter|gorra|prenda|chamarra|mandil|uniforme)s?\b/;
const RE_TEMA = /\b(playera|camiseta|camisa|polo|sudadera|sueter|gorra|prenda|chamarra|mandil|uniforme|logo|diseno|estampad[oa]|estampar|imprimir|impresion|serigrafia|bordad[oa]|bordar|vinil|dtf|sublima\w*|mockup)s?\b/;
const RE_PAGO = /\b(comprobante|transferi|transferencia|deposit\w*|pago|pague|recibo|factura|ticket|constancia)\b/;
const RE_PIDE = /\b(mockup|como (se ve|se veria|queda|quedaria)|ver (mi|el) (logo|diseno))\b/;
const RE_SI = /^(si|ok|okay|va|sale|listo|claro|dale)\b.{0,12}$/;
const RE_GUSTA = /^(perfecto|excelente|aprobado|(si,? )?lo apruebo|apruebo|me (gusta|encanta|late|encanto|gusto)|asi (esta bien|me gusta|dejalo)|queda (bien|perfecto)|esta (bien|perfecto|padre))\b(?!.*\b(pero|mas|no|cambia|mueve|otro|otra|menos)\b)/;
const PALABRA_A_NUM = { dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, docena: 12, quince: 15, veinte: 20, treinta: 30, cincuenta: 50, cien: 100 };
const sinAcento = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
const esFoto = (m) => m.clase === "imagen" || (m.clase === "documento" && /^image\/(png|jpe?g)/.test(String(m.media?.mime || "")));

const fotosNuevas = (c) => (c.mensajes || []).some(esFoto);

export function cantidadEn(t) {
  const x = sinAcento(t), m = /(?:^|[^\d$.,])(\d{1,3}(?:,\d{3})+|\d{1,6})(?![\d.,]*\s*(?:cm|mm|x|%|pesos|por|am|pm|hrs?|:))/.exec(" " + x);
  if (m) { const n = Number(m[1].replace(/,/g, "")); return n >= 1 && n <= 100000 ? n : null; }
  if (/^(un|una|uno)( sola| solo| pieza)?$|\b(una|un) (sola|solo|pieza)\b/.test(x)) return 1;
  for (const w of x.split(/[^a-z]+/)) if (PALABRA_A_NUM[w]) return PALABRA_A_NUM[w] * (w === "docena" || !/\bdocenas?\b/.test(x) ? 1 : 12);
  return null;
}
// ¿Cuál de las fotos del negocio pidió? «2», «la negra», «playeras negras». Si empatan dos, no se adivina.
export function prendaPedida(t, prendas, porNumero = true) {
  const x = sinAcento(t); if (!x) return null;
  const n = porNumero ? /^(?:la |el |opcion )?(\d{1,2})\b(?!.*\d)/.exec(x) : null;
  if (n && Number(n[1]) >= 1 && Number(n[1]) <= prendas.length && x.length < 16) return prendas[Number(n[1]) - 1].id;
  const raiz = (w) => w.replace(/(es|s)$/, "").replace(/[ao]$/, ""), dice = new Set(x.split(/[^a-z0-9]+/).filter(Boolean).map(raiz));
  const cal = prendas.map((p) => { const w = sinAcento(p.nombre).split(/[^a-z0-9]+/).filter((q) => q.length > 2).map(raiz); return { id: p.id, tiene: w.filter((q) => dice.has(q)).length, de: w.length }; }).filter((p) => p.tiene).sort((a, b) => b.tiene - a.tiene || a.de - b.de);
  if (!cal.length || (cal[1] && cal[1].tiene === cal[0].tiene && cal[1].de === cal[0].de)) return null;
  if (cal[1] && cal[1].tiene === cal[0].tiene && cal[0].tiene < cal[0].de) return null;
  return porNumero || cal[0].tiene === cal[0].de ? cal[0].id : null;
}
// «Más grande», «súbelo», «a la izquierda»: se mueve desde el chat, sin abrir el link.
export function mueveConPalabras(t, a) {
  const x = sinAcento(t), b = a && { ...a }; if (!b || x.length > 80) return null; const poco = /\b(poco|poquito|tantito)\b/.test(x), k = poco ? .5 : 1; let si = false;
  const hay = (re) => re.test(x) && (si = true);
  if (hay(/\b(mas grande|agranda\w*|mas ancho)\b/)) b.w *= 1 + .3 * k; if (hay(/\b(mas (chico|chica|pequen\w*)|achica\w*|reduce\w*|menos grande)\b/)) b.w *= 1 - .22 * k;
  if (hay(/\b(mas (arriba|alto)|sube\w*)\b/)) b.cy -= .06 * k; if (hay(/\b(mas abajo|baja(lo|le|r)?)\b/)) b.cy += .06 * k;
  if (hay(/\b(a la |mas a la |hacia la )izquierda\b/)) b.cx -= .06 * k; if (hay(/\b(a la |mas a la |hacia la )derecha\b/)) b.cx += .06 * k;
  if (hay(/\b(centra\w*|al centro|en medio)\b/)) { b.giro = 0; b.cx = .5; } return si ? b : null;
}

/* El siguiente paso de la plática. Función pura: recibe lo que hay y regresa qué guardar y qué contestar.
   c = contexto del SQL; fotos = [{id, tipo:'diseno'|'foto'|'duda', ruta, medidas}] ya guardadas; regresa
   { nada } si no es del mockup, o { guarda, pinta, pregunta, botones, aprueba, cantidad, persona }. */
export function pasoMockup(c, fotos) {
  const m = c.mockup, prendas = c.prendas || [], textos = (c.mensajes || []).map((x) => x.texto).filter(Boolean).join(" · "), t = sinAcento(textos), antes = sinAcento(c.antes);
  const g = {}, tiene = { diseno: !!(m && m.diseno_ruta), prenda: !!(m && (m.prenda_ruta || m.prenda_id)) };
  const pon = (f, rol) => { if (rol === "diseno") { g.diseno_ruta = f.ruta; tiene.diseno = true; g.acomodo = null; } else { g.prenda_ruta = f.ruta; if (f.medidas !== undefined) g.medidas = f.medidas; else if (m && m.prenda_ruta) g.medidas = null; g.acomodo = null; tiene.prenda = true; } };
  let paso = m ? m.paso : "";
  if (m && m.estado === "aprobado" && paso === "cantidad" && !fotos.length) { const n = cantidadEn(t); return n ? { cantidad: n } : { nada: true }; }
  if (!fotos.length) {
    if (!m) return RE_PIDE.test(t) ? { guarda: { paso: "diseno" }, pregunta: "¡Claro! Mándame tu diseño o logo y te enseño cómo queda. Si lo tienes en PNG sin fondo, mándalo como documento para que se vea mejor." } : { nada: true };
    if (!t) return { nada: true };
    if ((paso === "confirma" || paso === "que_es") && m.pendiente_ruta) {
      if (/\b(otra cosa|no es|ninguna)\b/.test(t) || /^no\b/.test(t)) return { guarda: { ...(m.resultado_ruta ? {} : { estado: "cerrado" }), paso: "", pendiente_ruta: "" }, persona: "El cliente mandó una foto. Lo ve una persona" };
      const rol = /\b(diseno|logo|imagen|dibujo|estampado)\b/.test(t) ? "diseno" : RE_PRENDA.test(t) ? "prenda" : /^(si|ok|claro|va|sale)\b/.test(t) ? "diseno" : "";
      if (!rol) return { nada: true };
      g.pendiente_ruta = ""; pon({ ruta: m.pendiente_ruta }, rol);   // sus medidas ya están guardadas
    } else if (paso === "prenda") {
      const id = prendaPedida(t, prendas), propia = prendas.length ? Number((/^(\d{1,2})$/.exec(t) || [])[1]) === prendas.length + 1 || /\b(mi|mio|mia|propia|tengo|otra)\b/.test(t) : true;
      if (id) { g.prenda_id = id; tiene.prenda = true; }
      else if (propia && prendas.length) return { guarda: { paso: "prenda" }, pregunta: "Mándame la foto de tu prenda: extendida, de frente y sobre un fondo de otro color." };
      else return { nada: true };
    } else if (m.estado === "listo") {
      if (RE_GUSTA.test(t) || (c.ultimo && RE_SI.test(t))) return { aprueba: true, ...(cantidadEn(t) ? { piezas: cantidadEn(t) } : {}) };
      const a = mueveConPalabras(t, m.acomodo); if (a) return { guarda: { acomodo: a }, pinta: true };
      const id = /\b(en|ponlo|ponla|mejor|otra|otro|cambia\w*|color|quiero)\b/.test(t) ? prendaPedida(t, prendas, false) : null;
      if (id && id !== m.prenda_id) return { guarda: { prenda_id: id, prenda_ruta: "", acomodo: null }, pinta: true };
      return { nada: true };
    } else return { nada: true };
  } else {
    const tema = m || RE_TEMA.test(t) || RE_TEMA.test(antes);
    if (RE_PAGO.test(t) && (!m || m.estado === "listo")) return { nada: true };
    if (!tema) return { guarda: { paso: "confirma", pendiente_ruta: fotos[0].ruta, medidas: fotos[0].medidas || null }, pregunta: "¡Gracias por la foto! ¿Quieres ver cómo queda puesta en una prenda?", botones: ["Sí, es mi diseño", "Es mi prenda", "Es otra cosa"] };
    const pie = (f) => sinAcento(f.texto), rolDe = (f) => { const x = pie(f); if (f.tipo === "diseno") return "diseno"; if (/\b(est[ae]|mi|tengo|en)\b.*\b(playera|camiseta|camisa|polo|sudadera|sueter|gorra|prenda|chamarra|mandil)\b/.test(x) && !/\b(est[ae]|mi|el) (logo|diseno|imagen|dibujo)\b/.test(x)) return "prenda"; if (/\b(logo|diseno|imagen|dibujo)\b/.test(x)) return "diseno"; if (paso === "diseno") return "diseno"; if (paso === "prenda") return "prenda"; return ""; };
    const roles = fotos.slice(-2).map((f) => [f, rolDe(f)]), libres = roles.filter((x) => !x[1]);
    // Dos fotos juntas: si una es clara, la otra es lo que falta.
    if (roles.length === 2 && libres.length === 1) libres[0][1] = roles.find((x) => x !== libres[0])[1] === "diseno" ? "prenda" : "diseno";
    for (const [f, rol] of roles) if (rol) pon(f, rol);
    const duda = roles.find((x) => !x[1]);
    if (duda) return { guarda: { ...g, paso: "que_es", pendiente_ruta: duda[0].ruta, ...(m && m.prenda_ruta ? {} : { medidas: duda[0].medidas || null }) }, pregunta: "Recibí tu foto. ¿Es tu diseño o la prenda donde va?", botones: ["Es mi diseño", "Es mi prenda", "Es otra cosa"] };
  }
  // Lo que ya dijo antes: «quiero este logo en una playera negra».
  if (tiene.diseno && !tiene.prenda && prendas.length) { const id = prendaPedida(antes || t, prendas, false); if (id) { g.prenda_id = id; tiene.prenda = true; } }
  if (!tiene.diseno) return { guarda: { ...g, paso: "diseno" }, pregunta: "Ya tengo la foto de tu prenda. Ahora mándame tu diseño o logo; si lo tienes en PNG sin fondo, mándalo como documento." };
  if (!tiene.prenda) {
    if (!prendas.length) return { guarda: { ...g, paso: "prenda" }, pregunta: "Ya tengo tu diseño. Ahora mándame la foto de tu prenda: extendida, de frente y sobre un fondo de otro color." };
    if (prendas.length <= 2 && prendas.every((p) => p.nombre.length <= 20)) return { guarda: { ...g, paso: "prenda" }, pregunta: "Ya tengo tu diseño. ¿Dónde quieres verlo?", botones: [...prendas.map((p) => p.nombre), "En mi prenda"] };
    return { guarda: { ...g, paso: "prenda" }, pregunta: "Ya tengo tu diseño. ¿Dónde quieres verlo? Contesta con el número:\n" + [...prendas.slice(0, 9).map((p) => p.nombre), "En mi propia prenda"].map((n, i) => (i + 1) + ". " + n).join("\n") };
  }
  return { guarda: { ...g, paso: "" }, pinta: true };
}

async function pideMockup(d) {
  const r = await fetch(SB() + "/functions/v1/nuvoor-mockup", { method: "POST", signal: AbortSignal.timeout(30000),
    headers: { apikey: SERVICIO(), Authorization: "Bearer " + SERVICIO(), "Content-Type": "application/json", "x-nuvoor-interno": SERVICIO() }, body: JSON.stringify(d) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) { const e = new Falla(j.error || "No se pudo armar la foto", 409); e.noSeLee = !!j.no_se_lee; throw e; }
  return j;
}
// Pinta; si la foto es pesada para el servidor, lo intenta otra vez más chica.
const pintaMockup = (id) => pideMockup({ accion: "pinta", id }).catch((e) => { if (e.noSeLee) throw e; return pideMockup({ accion: "pinta", id, max: 640 }); }).then((j) => j.mockup);
// Guarda en privado la foto que mandó el cliente. Hasta 8 MB: lo demás lo ve una persona.
async function fotoDeCliente(a) {
  const baj = await bajaDeMeta(a), png = baj.bytes[0] === 0x89;
  if (baj.bytes.byteLength > 8 * 1024 * 1024) throw new Falla("La foto pesa más de 8 MB", 413);
  const ruta = a.negocio_id + "/mockups/" + crypto.randomUUID() + (png ? ".png" : ".jpg");
  await guardaEnCarpeta(ruta, baj.bytes, png ? "image/png" : "image/jpeg");
  try { const v = await pideMockup({ accion: "revisa", ruta }); return { ruta, tipo: v.tipo, medidas: v.medidas || null, bytes: v.bytes }; }
  catch (e) { await borraRutas([ruta]).catch(() => {}); throw e; }
}
async function borraRutas(rutas) {
  const r = await fetch(SB() + "/storage/v1/object/nuvoor-ia", { method: "DELETE", signal: AbortSignal.timeout(15000), headers: { apikey: SERVICIO(), Authorization: "Bearer " + SERVICIO(), "Content-Type": "application/json" }, body: JSON.stringify({ prefixes: rutas }) });
  if (!r.ok) throw new Falla("No se pudo borrar", 409);
}
// Fotos vencidas: se borran de la carpeta y luego de la lista. Sin el SQL 180 no hace nada.
async function limpiaMockups() {
  const rutas = await rpc("nexus_mockup_basura_toma").catch(() => null);
  if (!Array.isArray(rutas) || !rutas.length) return 0;
  try { await borraRutas(rutas); await rpc("nexus_mockup_basura_lista", { p_rutas: rutas }); return rutas.length; } catch (e) { console.error("nuvoor-ia mockups", e?.message); return 0; }
}

export const ligaMockup = (token) => (env("NUVOOR_APP_URL") || "https://app.nuvoor.mx").replace(/\/+$/, "") + "/mockup/#" + token;
const diaCorto = (iso) => new Intl.DateTimeFormat("es-MX", { timeZone: ZONA_MX, day: "numeric", month: "long" }).format(new Date(iso));
// Lo que dice el mensaje que acompaña a la foto. Precio del catálogo del negocio, o nada.
export function textoMockup(m, red) {
  const donde = m.propia ? "en tu prenda" : "en " + String(m.titulo || "la prenda").replace(/^./, (x) => x.toLowerCase());
  const l = ["Así queda tu diseño " + donde + (m.cm ? ", de unos " + Math.round(m.cm) + " cm de ancho" : "") + "."];
  if (!m.seguro) l.push("No distinguí bien tu prenda, así que revisa el lugar en el link.");
  if (m.pierde > .3) l.push("Ojo: parte del diseño es casi del color de la tela y se pierde.");
  if (m.precio != null) l.push("Cuesta " + dinero(m.precio) + " por pieza, más IVA.");
  return l.join(" ") + "\n\n" + (red === "whatsapp" ? "Si te gusta así, contesta «Me gusta». Para moverlo o cambiar su tamaño, toca el botón." : "Si te gusta así, contesta «Me gusta». Para moverlo o cambiar su tamaño, abre este link (vence el " + diaCorto(m.vence) + "):\n" + ligaMockup(m.token));
}
// Manda la foto y el link. WhatsApp: un solo mensaje con botón. Messenger e Instagram: la foto y luego el texto con el link.
async function mandaFotoMockup(canal, m, texto) {
  const url = await firmaRuta(m.resultado_ruta, 3600), out = [], media = { mockup: m.id, ruta: m.resultado_ruta, mime: "image/jpeg", nombre: "mockup.jpg" };
  const intenta = async (x) => { try { return await manda(canal, x); } catch (e) { return { error: e instanceof Falla ? e.message : "No se pudo hablar con Meta" }; } };
  if (canal.red === "whatsapp") {
    let r = await intenta({ texto, imagen: { url }, enlace: { url: ligaMockup(m.token), titulo: "Mover y aprobar", pie: "El link vence el " + diaCorto(m.vence) } });
    // Si Meta no acepta el botón (por ejemplo, en un número viejo), va la foto con el link escrito.
    if (r.error && [100, 131009, 131051].includes(r.codigo)) { texto += "\n" + ligaMockup(m.token); r = await intenta({ texto, imagen: { url } }); }
    return [{ clase: "imagen", texto, media: { ...media, link: true }, r }];
  }
  const a = await intenta({ texto: "", imagen: { url } }); out.push({ clase: "imagen", texto: "", media, r: a });
  if (!a.error) { const b = await intenta({ texto, botones: ["Me gusta"] }); out.push({ clase: "texto", texto, media: { botones: ["Me gusta"], link: true }, r: b }); }
  return out;
}
const guardaSalida = (platica, de, x, necesita = "") => rpc("nexus_ia_guarda_salida", { p_platica: platica, p_de: de, p_texto: x.texto, p_estado: x.r.error ? "fallo" : "enviado", p_id_meta: x.r.id || "", p_error: x.r.error || "",
  p_media: x.media || {}, p_clase: x.clase || "texto", p_necesita: !!x.r.error || !!necesita, p_motivo: x.r.error ? "No se pudo mandar: " + x.r.error : necesita });
const pasaAPersona = (platica, motivo) => rpc("nexus_ia_guarda_salida", { p_platica: platica, p_de: "ia", p_texto: "", p_estado: "retenido", p_id_meta: "", p_error: "", p_media: {}, p_clase: "texto", p_necesita: true, p_motivo: motivo });

// Regresa true si el mensaje era del mockup (y ya se contestó) o si otra parte lo está atendiendo en este momento.
async function mockupAuto(r, canal) {
  let c = await rpc("nexus_mockup_contexto", { p_platica: r.platica_id }).catch(() => null);
  if (!c) return false;
  const interesa = (x) => x.mockup || (x.mensajes || []).some(esFoto) || RE_PIDE.test(sinAcento((x.mensajes || []).map((q) => q.texto).join(" ")));
  if (!interesa(c)) return false;
  if (!(await rpc("nexus_mockup_toma", { p_platica: r.platica_id }).catch(() => false))) return true;
  let atendida = false;
  try {
    for (let v = 0; v < 3; v++) {
      if (v) c = await rpc("nexus_mockup_contexto", { p_platica: r.platica_id });
      if (!c || !(c.mensajes || []).length || !interesa(c)) break;
      const ult = c.mensajes[c.mensajes.length - 1].id;
      if (!(await atiendeMockup(r, canal, c))) break;
      atendida = true;
      // ¿Escribió algo más mientras se armaba? Se atiende en la misma vuelta.
      const n = await rpc("nexus_mockup_contexto", { p_platica: r.platica_id }).catch(() => null); if (!n || !(n.mensajes || []).length || n.mensajes[n.mensajes.length - 1].id === ult) break;
    }
  } catch (e) {
    console.error("nuvoor-ia mockup", e?.message); atendida = true;
    await pasaAPersona(r.platica_id, e?.noSeLee ? "El cliente mandó una foto que no se pudo leer. Lo ve una persona" : "No se pudo armar el mockup: " + (e instanceof Falla ? e.message : "error")).catch(() => {});
  } finally { await rpc("nexus_mockup_suelta", { p_platica: r.platica_id, p_atendida: atendida }).catch(() => {}); }
  return atendida;
}
async function atiendeMockup(r, canal, c) {
  const t = (c.mensajes || []).map((x) => x.texto).filter(Boolean).join(" "), fotos = [];
  if (RE_PAGO.test(sinAcento(t)) && (!c.mockup || c.mockup.estado === "listo")) return false;
  let bytes = c.mockup && fotosNuevas(c) ? Number((await rpc("nexus_mockup_trabajo", { p_id: c.mockup.id }))?.bytes) || 0 : 0;
  for (const x of c.mensajes.filter(esFoto).slice(-2)) { const f = await fotoDeCliente({ red: r.red, canal_id: r.canal_id, prueba: r.prueba, negocio_id: r.negocio.id, media: x.media }); bytes += f.bytes || 0; fotos.push({ ...f, id: x.id, texto: x.texto }); }
  const p = pasoMockup(c, fotos);
  // «Mándalo como documento» sólo existe en WhatsApp.
  if (p.pregunta && r.red !== "whatsapp") p.pregunta = p.pregunta.replace(/[.;] si lo tienes en PNG sin fondo[^.]*\./i, ".");
  if (p.nada) { if (fotos.length) await borraRutas(fotos.map((f) => f.ruta)).catch(() => {}); return false; }
  const contesta = async (texto, botones, necesita) => { let e; try { e = await manda(canal, { texto, botones }); } catch (x) { e = { error: x instanceof Falla ? x.message : "No se pudo hablar con Meta" }; }
    await motivo(await guardaSalida(r.platica_id, "base", { texto, media: botones && botones.length ? { botones } : {}, r: e }, necesita), r.motivo_ia); };
  let m = c.mockup;
  if (p.guarda) {
    try { m = await rpc("nexus_mockup_guarda", { p_id: m ? m.id : null, p_platica: r.platica_id, p: { ...p.guarda, ...(fotos.length ? { bytes } : {}) } }); }
    catch (e) { await borraRutas(fotos.map((f) => f.ruta)).catch(() => {}); throw e; }
  }
  if (p.persona) { await pasaAPersona(r.platica_id, p.persona); return true; }
  if (p.pregunta) { await contesta(p.pregunta, p.botones || []); return true; }
  if (p.aprueba) { const a = await rpc("nexus_mockup_aprueba", { p_id: m.id, p_por: "chat", p_cantidad: p.piezas || null }); if (!a.ya) await mockupAprobado(m.id, "chat", canal, r.motivo_ia); return true; }
  if (p.cantidad) { await rpc("nexus_mockup_guarda", { p_id: m.id, p_platica: null, p: { cantidad: p.cantidad, paso: "" } }); await cotizaMockup(await rpc("nexus_mockup_trabajo", { p_id: m.id }), canal, r.motivo_ia); return true; }
  const x = await pintaMockup(m.id);
  for (const s of await mandaFotoMockup(canal, x, textoMockup(x, r.red))) await motivo(await guardaSalida(r.platica_id, "base", s), r.motivo_ia);
  return true;
}

// Partida y notas: el precio es el del catálogo; las medidas van en las notas para que salgan en el PDF y en el pedido.
export const notaMockup = (m) => txt("Mockup aprobado por el cliente: " + (m.propia ? "en su propia prenda" : m.titulo) + ", " + ({ dtf: "DTF", serigrafia: "serigrafía", vinil: "vinil textil", sublimacion: "sublimación", bordado: "bordado" }[m.tecnica] || m.tecnica) + (m.cm ? ", diseño de " + String(m.cm).replace(/\.0$/, "") + " cm de ancho" : "") + ".", 500);
async function cotizaMockup(m, canal, motivoIA) {
  if (!m.pieza_id || m.precio == null) { await pasaAPersona(m.platica_id, "Aprobó su mockup y falta ponerle precio"); return null; }
  const c = await mandaCotizacion(canal, m.platica_id, [{ id: m.pieza_id, cantidad: m.cantidad }], notaMockup(m), motivoIA);
  if (c) await rpc("nexus_mockup_cotizado", { p_id: m.id, p_cotizacion: c.id }).catch(() => {});
  return c;
}
// El cliente aprobó: se confirma en el chat y sale la cotización con los precios del negocio.
async function mockupAprobado(id, por, canal, motivoIA) {
  const m = await rpc("nexus_mockup_trabajo", { p_id: id }), k = canal || await rpc("nexus_mockup_canal", { p_id: id });
  if (!m || !k) throw new Falla("Ese mockup ya no existe", 404);
  const que = m.propia ? "tu prenda" : m.titulo;
  if (!canal && !k.abierta) { await pasaAPersona(m.platica_id, "Aprobó su mockup desde el link. Ya pasaron 24 horas y Meta no deja escribirle hasta que escriba"); return { mandado: false }; }
  const conPrecio = m.cotiza && m.pieza_id && m.precio != null, pide = conPrecio && !m.cantidad;
  const texto = "¡Listo! Quedó aprobado tu diseño en " + String(que).replace(/^./, (x) => x.toLowerCase()) + (m.cantidad ? ", " + m.cantidad + (m.cantidad === 1 ? " pieza" : " piezas") : "") + ". " +
    (pide ? "¿Cuántas piezas quieres? Con eso te mando tu cotización." : conPrecio ? "Ahora te mando tu cotización." : "En un momento te escribimos para darte el precio y la entrega.");
  let r; const media = {};
  try {
    if (por === "link" && m.resultado_ruta) {   // desde el link pudo moverlo: se manda la foto como quedó
      const url = await firmaRuta(m.resultado_ruta, 3600); Object.assign(media, { mockup: m.id, ruta: m.resultado_ruta, mime: "image/jpeg", nombre: "mockup-aprobado.jpg", aprobado: true });
      r = await manda(k, { texto, imagen: { url } });
      if (!r.error && k.red !== "whatsapp") { await guardaSalida(m.platica_id, "base", { clase: "imagen", texto: "", media, r }); r = await manda(k, { texto }); for (const q of Object.keys(media)) delete media[q]; }
    } else r = await manda(k, { texto });
  } catch (e) { r = { error: e instanceof Falla ? e.message : "No se pudo hablar con Meta" }; }
  await motivo(await guardaSalida(m.platica_id, "base", { clase: media.ruta ? "imagen" : "texto", texto, media, r }, conPrecio ? "" : "Aprobó su mockup y falta ponerle precio"), motivoIA);
  if (r.error) return { mandado: false };
  if (pide) { await rpc("nexus_mockup_guarda", { p_id: id, p_platica: null, p: { paso: "cantidad" } }); return { mandado: true }; }
  const c = conPrecio ? await cotizaMockup(m, k, motivoIA) : null;
  return { mandado: true, ...(c ? { folio: c.folio, total: c.total } : {}) };
}

// ---------- Lo mismo, hecho por una persona del equipo desde la Bandeja ----------
// «Ponerlo en una prenda»: toma la foto que mandó el cliente como diseño (o como prenda) y abre el mockup.
async function mockupArma(sesion, d) {
  const a = await rpc("nexus_ia_archivo_de", { p_mensaje: d.mensaje }, sesion), f = await fotoDeCliente(a), cfg = await rpc("nexus_mockup_config", { p_negocio: a.negocio_id }, sesion);
  const ya = d.mockup ? await rpc("nexus_mockup_mio", { p_id: d.mockup }, sesion) : null; if (ya && ya.platica_id !== a.platica_id) throw new Falla("Ese mockup es de otra plática", 403);
  const con = (cfg.prendas || []).filter((p) => p.con_foto && p.activo), g = d.rol === "prenda" ? { prenda_ruta: f.ruta, medidas: f.medidas, acomodo: null } : { diseno_ruta: f.ruta, acomodo: null, ...(!ya && con.length ? { prenda_id: con[0].id } : {}) };
  const m = await rpc("nexus_mockup_guarda", { p_id: ya ? ya.id : null, p_platica: a.platica_id, p: { ...g, bytes: f.bytes } });
  const listo = m.diseno_ruta && m.foto_ruta ? await pintaMockup(m.id) : m;
  return json(200, { ok: true, id: m.id, falta: !m.diseno_ruta ? "diseno" : !m.foto_ruta ? "prenda" : "", nota: listo.nota || "" });
}
async function mockupManda(sesion, d) {
  const m = await rpc("nexus_mockup_mio", { p_id: d.mockup }, sesion);
  if (!m.resultado_ruta) throw new Falla("Todavía no está pintado", 409);
  if (m.vencido) throw new Falla("El link de este mockup ya venció. Haz otro con la misma foto", 409);
  const red = (await rpc("nexus_mockup_canal", { p_id: m.id })).red, texto = txt(String(d.texto || "").trim(), 900) || textoMockup(m, red), cap = red === "whatsapp" || texto.includes(ligaMockup(m.token)) ? texto : texto + "\n" + ligaMockup(m.token);
  const p = await rpc("nexus_ia_prepara_envio", { p_platica: m.platica_id, p_texto: cap, p_nombre: txt(d.nombre, 60) }, sesion);
  const s = await mandaFotoMockup({ ...p, platica_id: m.platica_id }, m, cap), mal = s.find((x) => x.r.error);
  await rpc("nexus_ia_resultado_envio", { p_mensaje: p.mensaje_id, p_id_meta: (s[s.length - 1].r.id) || "", p_error: mal ? mal.r.error : "", p_media: { ...s[0].media, link: true } });
  return json(200, { ok: !mal, mensaje_id: p.mensaje_id, error: mal ? mal.r.error : "" });
}

async function pdf(sesion, d) {
  const c = await rpc("nexus_ia_cotizacion", { p_id: d.cotizacion }, sesion);
  return new Response(pdfCotizacion(c), { status: 200, headers: { ...CORS, "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${c.folio}.pdf"` } });
}

// «Pruébalo como cliente» con la IA de verdad (no manda nada).
// La Bandeja abierta pregunta cada minuto: contesta las esperas vencidas de su negocio.
async function vencidasApp(sesion, d) {
  await rpc("nexus_ia_horario", { p_negocio: d.negocio }, sesion);   // revisa que sea del negocio
  const v = await vencidas(d.negocio);
  for (const r of v) await procesa(r);
  const t = await tareas(d.negocio);
  return json(200, { ok: true, contestadas: v.length, programados: t.enviados, repartidas: t.repartidas });
}

const igualSeguro = (a, b) => { a = String(a || ""); b = String(b || ""); if (!a || a.length !== b.length) return false;
  let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i); return x === 0; };

// ---------- Envíos masivos (SQL 92) ----------
// El mensaje del dueño usa {{nombre}}; Meta pide {{1}} y un ejemplo.
export function plantillaParaMeta(p) {
  const usa = String(p.texto).includes("{{nombre}}");
  const body = { type: "BODY", text: String(p.texto).replaceAll("{{nombre}}", "{{1}}") };
  if (usa) body.example = { body_text: [["Sofía"]] };
  return { name: p.nombre, language: p.idioma || "es_MX", category: "MARKETING",
    components: [body, { type: "BUTTONS", buttons: [{ type: "QUICK_REPLY", text: "Ya no quiero promociones" }] }] };
}
const ESTADO_PLANTILLA = { APPROVED: "aprobada", PENDING: "revision", IN_APPEAL: "revision", REJECTED: "rechazada", PAUSED: "pausada", DISABLED: "rechazada", LIMIT_EXCEEDED: "rechazada" };
export const estadoPlantilla = (s) => ESTADO_PLANTILLA[String(s || "").toUpperCase()] || "revision";
const textoEnvio = (texto, nombre) => String(texto).replaceAll("{{nombre}}", String(nombre || "").trim() || "cliente");

async function wabaDe(p) {
  const w = p.waba || (p.prueba ? env("WHATSAPP_WABA_ID") : "");
  if (!soloNumeros(w)) throw new Falla(p.prueba ? "Para el número de prueba falta WHATSAPP_WABA_ID (el id de tu cuenta de WhatsApp en Meta) en los secretos de Supabase" : "Ese WhatsApp no tiene su cuenta de Meta. Vuelve a conectarlo", 409);
  return w;
}

async function plantillaManda(sesion, d) {
  const p = await rpc("nexus_ia_plantilla_prepara", { p_plantilla: d.plantilla }, sesion);
  if (p.estado !== "borrador" && p.estado !== "rechazada") throw new Falla("Ese mensaje ya está con Meta", 409);
  const token = await llaveDe({ prueba: p.prueba, canal_id: p.canal_id });
  const r = await graph("POST", (await wabaDe(p)) + "/message_templates", token, plantillaParaMeta(p));
  const estado = estadoPlantilla(r.status);
  await rpc("nexus_ia_plantilla_estado", { p_plantilla: p.id, p_estado: estado, p_motivo: "", p_meta_id: String(r.id || "") });
  return json(200, { ok: true, estado });
}

async function plantillaRevisa(sesion, d) {
  const p = await rpc("nexus_ia_plantilla_prepara", { p_plantilla: d.plantilla }, sesion);
  if (!p.meta_id) return json(200, { ok: true, estado: p.estado });
  const token = await llaveDe({ prueba: p.prueba, canal_id: p.canal_id });
  const r = await graph("GET", p.meta_id, token, null, { fields: "status,rejected_reason" });
  const estado = estadoPlantilla(r.status);
  const motivo = estado === "rechazada" ? txt(String(r.rejected_reason || "").replaceAll("_", " ").toLowerCase(), 200) : "";
  await rpc("nexus_ia_plantilla_estado", { p_plantilla: p.id, p_estado: estado, p_motivo: motivo, p_meta_id: "" });
  return json(200, { ok: true, estado, motivo });
}

// Manda un grupo (hasta 40) y regresa cuántos faltan; la página vuelve a llamar mientras quede cupo.
async function envioManda(sesion, d) {
  const t = await rpc("nexus_ia_envio_toma", { p_envio: d.envio, p_max: 40 }, sesion);
  let enviados = 0, fallidos = 0, ultimoError = "";
  for (const x of t.lote || []) {
    const nombre = String(x.nombre || "").split(/\s+/)[0] || "";
    let res;
    try { res = await manda({ ...x, platica_id: x.platica_id }, { plantilla: { nombre: t.plantilla.nombre, idioma: t.plantilla.idioma, params: t.plantilla.usa_nombre ? [nombre] : [] } }); }
    catch (e) { res = { error: e instanceof Falla ? e.message : "No se pudo hablar con Meta" }; }
    if (res.id) enviados++; else { fallidos++; ultimoError = res.error || ""; }
    await rpc("nexus_ia_envio_resultado", { p_envio: d.envio, p_platica: x.platica_id, p_id_meta: res.id || "", p_error: res.error || "",
      p_texto: textoEnvio(t.plantilla.texto, nombre) }).catch(() => {});
    // Si Meta dice que falta la forma de pago, no tiene caso seguir con los demás.
    if (/forma de pago/.test(res.error || "")) { await rpc("nexus_ia_envio_pausa", { p_envio: d.envio, p_estado: "pausado" }, sesion).catch(() => {}); break; }
  }
  return json(200, { ok: true, enviados, fallidos, error: ultimoError, quedan: Math.max(0, Number(t.quedan || 0) - enviados - fallidos), cupo: Math.max(0, Number(t.cupo || 0) - enviados - fallidos) });
}

async function probar(sesion, d) {
  const base = await rpc("nexus_base_de", { p_negocio: d.negocio }, sesion);
  const negocios = await rpc("nexus_mis_negocios", {}, sesion);
  const negocio = (negocios?.negocios || []).find((n) => n.id === d.negocio) || {};
  const historial = (Array.isArray(d.historial) ? d.historial : []).slice(-12).map((h) => ({ de: h.de === "cliente" ? "cliente" : "ia", texto: txt(h.texto, 1500) }));
  // La prueba usa la personalidad que el dueño está viendo (aunque no la haya guardado) o la guardada.
  let personalidad = d.personalidad && typeof d.personalidad === "object" && !Array.isArray(d.personalidad) ? d.personalidad : null;
  if (!personalidad) personalidad = await rpc("nexus_ia_personalidad", { p_negocio: d.negocio }, sesion).then((x) => x && x.personalidad).catch(() => null);
  const cc = await rpc("nexus_ia_citas", { p_negocio: d.negocio, p_desde: null, p_dias: 7 }, sesion).catch(() => null);
  const cf = cc ? await rpc("nexus_ia_citas_config", { p_negocio: d.negocio }, sesion).catch(() => null) : null;
  // «Pruébalo» con el consultorio ligado: ofrece sus horas, pero nunca agenda (SQL 102).
  const citas = (await citasSalud(d.negocio).catch(() => null)) || (cf && cf.activo ? { activo: true, minutos: cf.minutos, servicios: cf.servicios, libres: cc.libres || [] } : null);
  const r = await decide({ texto: txt(d.texto, 1500), clase: "texto", base, negocio, red: "whatsapp", personalidad, citas, historial: historial.concat({ de: "cliente", texto: txt(d.texto, 1500) }) });
  return json(200, { ok: true, ...r });
}

/* ==================================================================
   Calendario del negocio (SQL 88): Google Calendar, Outlook o Apple
   - Entrada: la dirección privada en formato iCal. Lo ocupado no se ofrece.
   - Salida: una liga privada (?cal=…) que el dueño agrega a su calendario.
   Sin llaves de Google ni de Microsoft.
   ================================================================== */
export const CAL_HOSTS = /^(calendar\.google\.com|outlook\.office365\.com|outlook\.live\.com|outlook\.office\.com|p\d+-caldav\.icloud\.com|calendar\.zoho\.com)$/;

// Diferencia en ms entre la hora local de «zona» y UTC en ese momento.
function desfase(ms, zona) {
  const f = new Intl.DateTimeFormat("en-US", { timeZone: zona, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const x = Object.fromEntries(f.formatToParts(new Date(ms)).map((p) => [p.type, p.value]));
  return Date.UTC(+x.year, +x.month - 1, +x.day, +x.hour, +x.minute, +x.second) - ms;
}
export function localAUTC(y, mo, d, h, mi, s, zona) {
  const g = Date.UTC(y, mo - 1, d, h, mi, s);
  let t = g - desfase(g, zona);
  t = g - desfase(t, zona);
  return t;
}
function zonaValida(z) { try { new Intl.DateTimeFormat("en-US", { timeZone: z }); return true; } catch { return false; } }

// «20261224T103000Z», «20261224T103000» (con TZID o la zona del negocio) o «20261224» (todo el día).
function fechaICS(valor, params, zona) {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(String(valor || "").trim());
  if (!m) return null;
  const [, y, mo, d, h, mi, se, z] = m;
  if (h === undefined) return { ms: localAUTC(+y, +mo, +d, 0, 0, 0, zona), dia: true };
  if (z) return { ms: Date.UTC(+y, +mo - 1, +d, +h, +mi, +(se || 0)), dia: false };
  const tz = /TZID=([^;:]+)/.exec(params || ""); const zz = tz && zonaValida(tz[1].replace(/^"|"$/g, "")) ? tz[1].replace(/^"|"$/g, "") : zona;
  return { ms: localAUTC(+y, +mo, +d, +h, +mi, +(se || 0), zz), dia: false };
}

const DIA_ICS = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
// Lo ocupado entre «desde» y «hasta» (ms). Repite eventos diarios, semanales y mensuales sencillos.
export function ocupadoDeICS(texto, desde, hasta, zona = "America/Mexico_City") {
  const lineas = String(texto || "").replace(/\r\n[ \t]/g, "").replace(/\n[ \t]/g, "").split(/\r?\n/);
  const out = []; let ev = null;
  for (const l of lineas) {
    if (l === "BEGIN:VEVENT") { ev = { ex: [] }; continue; }
    if (l === "END:VEVENT") {
      if (ev && ev.ini && ev.estado !== "CANCELLED" && ev.transp !== "TRANSPARENT") {
        const dur = ev.fin ? ev.fin.ms - ev.ini.ms : ev.ini.dia ? 86400000 : 3600000;
        const ex = new Set(ev.ex);
        const mete = (ms) => { if (ms < hasta && ms + dur > desde && !ex.has(ms) && dur > 0) out.push({ inicio: new Date(ms).toISOString(), fin: new Date(ms + dur).toISOString() }); };
        if (!ev.rrule) mete(ev.ini.ms);
        else {
          const r = Object.fromEntries(ev.rrule.split(";").map((x) => x.split("=")));
          const paso = Math.max(1, +(r.INTERVAL || 1)), cuenta = r.COUNT ? +r.COUNT : Infinity;
          const hastaR = r.UNTIL ? (fechaICS(r.UNTIL, "", zona) || { ms: Infinity }).ms : Infinity;
          const dias = r.BYDAY ? r.BYDAY.split(",").map((x) => DIA_ICS[x.slice(-2)]).filter((x) => x !== undefined) : null;
          let n = 0;
          for (let k = 0; k < 800 && n < cuenta; k++) {
            let candidatos = [];
            if (r.FREQ === "DAILY") candidatos = [ev.ini.ms + k * paso * 86400000];
            else if (r.FREQ === "WEEKLY") {
              const base = ev.ini.ms + k * paso * 7 * 86400000, dBase = new Date(base + desfase(base, zona)).getUTCDay();
              candidatos = (dias && dias.length ? dias : [dBase]).map((d) => base + ((d - dBase + 7) % 7) * 86400000).sort((a, b) => a - b);
            } else if (r.FREQ === "MONTHLY" && !r.BYDAY) {
              const d = new Date(ev.ini.ms + desfase(ev.ini.ms, zona));
              const loc = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + k * paso, d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes()));
              if (loc.getUTCDate() === d.getUTCDate()) candidatos = [localAUTC(loc.getUTCFullYear(), loc.getUTCMonth() + 1, loc.getUTCDate(), loc.getUTCHours(), loc.getUTCMinutes(), 0, zona)];
            } else { mete(ev.ini.ms); break; }
            let fin = false;
            for (const c of candidatos) { if (c < ev.ini.ms) continue; if (c > hastaR || c >= hasta || n >= cuenta) { fin = true; break; } n++; mete(c); }
            if (fin) break;
          }
        }
      }
      ev = null; continue;
    }
    if (!ev) continue;
    const i = l.indexOf(":"); if (i < 0) continue;
    const izq = l.slice(0, i), val = l.slice(i + 1), nombre = izq.split(";")[0].toUpperCase(), params = izq.slice(nombre.length);
    if (nombre === "DTSTART") ev.ini = fechaICS(val, params, zona);
    else if (nombre === "DTEND") ev.fin = fechaICS(val, params, zona);
    else if (nombre === "DURATION") { const m = /P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?/.exec(val); if (m && ev.ini) ev.fin = { ms: ev.ini.ms + ((+m[1] || 0) * 1440 + (+m[2] || 0) * 60 + (+m[3] || 0)) * 60000 }; }
    else if (nombre === "RRULE") ev.rrule = val;
    else if (nombre === "EXDATE") for (const v of val.split(",")) { const f = fechaICS(v, params, zona); if (f) ev.ex.push(f.ms); }
    else if (nombre === "STATUS") ev.estado = val.trim().toUpperCase();
    else if (nombre === "TRANSP") ev.transp = val.trim().toUpperCase();
  }
  return out.slice(0, 2000);
}

// Lee el calendario del negocio si pasaron más de 10 minutos (o si el dueño lo pide).
export async function sincronizaCalendario(negocioId, forzar = false, f = fetch) {
  const c = await rpc("nexus_ia_cal_de", { p_negocio: negocioId }).catch(() => null);
  if (!c || !c.url) return { ok: true, calendario: false };
  if (!forzar && c.sincronizado && Date.now() - Date.parse(c.sincronizado) < 10 * 60000) return { ok: true, calendario: true, reciente: true };
  let error = "", ocupado = [];
  try {
    const u = new URL(c.url);
    if (u.protocol !== "https:" || !CAL_HOSTS.test(u.hostname)) throw new Falla("Esa dirección no es de un calendario conocido");
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 8000);
    const r = await f(u.href, { headers: { accept: "text/calendar" }, signal: ctl.signal }).finally(() => clearTimeout(t));
    const fin = new URL(r.url || u.href);
    if (fin.protocol !== "https:" || !CAL_HOSTS.test(fin.hostname)) throw new Falla("El calendario mandó a otra página");
    if (!r.ok) throw new Falla(r.status === 404 || r.status === 401 || r.status === 403 ? "El calendario no deja leer esa dirección. Copia otra vez la dirección privada" : "El calendario no contestó");
    const texto = (await r.text()).slice(0, 3_000_000);
    if (!/BEGIN:VCALENDAR/.test(texto)) throw new Falla("Esa dirección no es un calendario en formato iCal");
    const ahora = Date.now();
    ocupado = ocupadoDeICS(texto, ahora - 3600000, ahora + 15 * 86400000, c.zona || "America/Mexico_City");
  } catch (e) { error = e instanceof Falla ? e.message : "No pude leer tu calendario"; }
  await rpc("nexus_ia_guarda_ocupado", { p_negocio: negocioId, p: ocupado, p_error: error });
  return { ok: !error, calendario: true, ocupados: ocupado.length, error };
}

const icsTexto = (s) => String(s || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const icsFecha = (ms) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
export function citasEnICS(feed) {
  const l = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Nuvoor//Nuvoor CRM//ES", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "X-WR-CALNAME:" + icsTexto("Citas de " + txt(feed.nombre, 80)), "REFRESH-INTERVAL;VALUE=DURATION:PT1H", "X-PUBLISHED-TTL:PT1H"];
  for (const c of feed.citas || []) {
    const ini = Date.parse(c.inicio); if (!isFinite(ini)) continue;
    l.push("BEGIN:VEVENT", "UID:" + c.id + "@nuvoor.mx", "DTSTAMP:" + icsFecha(Date.now()), "DTSTART:" + icsFecha(ini), "DTEND:" + icsFecha(ini + (Number(c.minutos) || 30) * 60000),
      "SUMMARY:" + icsTexto((c.servicio || "Cita") + (c.cliente ? " · " + c.cliente : "")), "DESCRIPTION:" + icsTexto((c.notas ? c.notas + "\n" : "") + "Agendada en Nuvoor CRM"),
      "STATUS:" + (c.estado === "confirmada" ? "CONFIRMED" : "TENTATIVE"), "END:VEVENT");
  }
  l.push("END:VCALENDAR");
  return l.join("\r\n") + "\r\n";
}

async function calendario(sesion, d) {
  await rpc("nexus_ia_citas_config", { p_negocio: d.negocio }, sesion);   // revisa que sea del negocio
  return json(200, await sincronizaCalendario(d.negocio, true));
}

export async function atiende(req) {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    if (!SB() || !SERVICIO()) throw new Falla("La función no está configurada", 503);
    if (req.method === "GET") {
      const u = new URL(req.url), vt = env("META_VERIFY_TOKEN");
      if (u.searchParams.get("hub.mode") === "subscribe" && vt && u.searchParams.get("hub.verify_token") === vt)
        return new Response(u.searchParams.get("hub.challenge") || "", { status: 200 });
      return new Response("no", { status: 403 });
    }
    if (req.method !== "POST") return new Response("no", { status: 405 });
    if (req.headers.has("x-hub-signature-256")) return await webhook(req);
    if (req.headers.has("x-nuvoor-cron")) {
      if (!igualSeguro(req.headers.get("x-nuvoor-cron"), env("NUVOOR_IA_CRON"))) return new Response("no", { status: 403 });
      const v = await vencidas(null);
      for (const r of v) await procesa(r);
      const t = await tareas(null);
      return json(200, { ok: true, contestadas: v.length, programados: t.enviados, repartidas: t.repartidas });
    }
    // La función nuvoor-mockup avisa que el cliente aprobó desde su link (SQL 180). Pide la llave de servicio.
    if (req.headers.has("x-nuvoor-interno")) {
      if (!igualSeguro(req.headers.get("x-nuvoor-interno"), SERVICIO())) return new Response("no", { status: 403 });
      const d = await req.json().catch(() => ({}));
      if (d.accion === "mockup_aprobado") return json(200, { ok: true, ...(await mockupAprobado(d.id, "link")) });
      throw new Falla("Acción desconocida", 400);
    }
    const sesion = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    if (!sesion || sesion === ANON()) throw new Falla("Inicia sesión", 401);
    const d = await req.json().catch(() => ({}));
    const acciones = { estado, conectar_whatsapp: conectarWhatsApp, conectar_paginas: conectarPaginas, conectar_prueba: conectarPrueba, enviar, cotizar, pdf, probar, vencidas: vencidasApp, archivo, manda_mockup: mandaMockup, mockup_arma: mockupArma, mockup_manda: mockupManda, calendario, modelos, plantilla_manda: plantillaManda, plantilla_revisa: plantillaRevisa, envio_manda: envioManda };
    const f = acciones[d.accion];
    if (!f) throw new Falla("Acción desconocida", 400);
    return await f(sesion, d);
  } catch (e) {
    const f = e instanceof Falla ? e : new Falla("Algo falló. Intenta otra vez", 500);
    if (!(e instanceof Falla)) console.error("nuvoor-ia", e?.message);
    return json(f.status, { ok: false, error: f.message });
  }
}

if (DENO) DENO.serve(atiende);
