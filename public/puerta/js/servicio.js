/* Nuvoor · puerta única: todo lo que habla con la base. No toca la pantalla, así que la app puede usar este archivo igual que la web.
   Uso: const SV = NuvoorPuerta.crea(supabase.createClient(url, llave), { base: "https://app.nuvoor.mx/", url, llave }); */
(function (g) {
"use strict";
const SIS = { restaurant: "restaurant", taller: "imprenta", tiendita: "store", salud: "health" }, PRO = { restaurant: "restaurant", imprenta: "taller", store: "tiendita", health: "salud" };
const IDI = ["es", "en", "fr", "pt"];
const limpiaError = (e) => { const m = String((e && (e.message || e.error_description)) || e || ""); const x = new Error(/ALTAS_CERRADAS/.test(m) ? "Las cuentas nuevas abren con código de invitación. Escribe el tuyo." : m.replace(/^ALTA_\w+:?\s*/, "")); x.code = (e && e.code) || ""; x.status = e && e.status; return x; };
function crea(sb, o) {
  const base = o.base, rpc = async (f, a) => { const r = await sb.rpc(f, a || {}); if (r.error) throw limpiaError(r.error); return r.data; };
  let ses = null;
  const P = {
    PRO, SIS, IDI,
    /* ¿Ya está puesto el SQL 170? Si no, la puerta manda a la entrada de siempre. */
    async disponible() { const r = await sb.rpc("nuvoor_puerta_disponible"); return !r.error && r.data === true; },
    opciones: () => rpc("puerta_opciones_ver"),
    async google() { try { if (o.sinGoogle) return false; const r = await sb.rpc("nuvoor_google_disponible"); if (r.error || r.data !== true) return false; const j = await fetch(o.url.replace(/\/+$/, "") + "/auth/v1/settings", { headers: { apikey: o.llave }, credentials: "omit" }).then((x) => (x.ok ? x.json() : null)); return !!(j && j.external && j.external.google === true); } catch (e) { return false; } },
    async sesion() { const r = await sb.auth.getSession(); if (r.error) throw limpiaError(r.error); ses = (r.data && r.data.session) || null; return ses; },
    correo: () => String((ses && ses.user && ses.user.email) || "").toLowerCase(),
    via: () => (ses && ses.user && ses.user.app_metadata && ses.user.app_metadata.provider) || "email",
    nombre: () => { const m = (ses && ses.user && ses.user.user_metadata) || {}; return String(m.nombre || m.full_name || m.name || "").trim(); },
    /* ---- crear cuenta: sólo el usuario; el negocio se abre al final con abre() ---- */
    async codigo(c) { const r = await rpc("revisa_codigo", { p_codigo: String(c || "").trim().toUpperCase() }); return r && r.ok ? r : { ok: false, motivo: (r && r.motivo) || "Ese código no sirve." }; },
    async creaUsuario({ correo, clave, aviso, codigo, idioma }) {
      const r = await sb.auth.signUp({ email: correo, password: clave, options: { emailRedirectTo: base + "puerta/", data: Object.assign({ puerta: "1", aviso_privacidad: aviso, idioma: IDI[idioma] || "es" }, codigo ? { codigo } : {}) } });
      if (r.error) { const m = String(r.error.code || "") + " " + String(r.error.message || ""); throw limpiaError(/already|exists/i.test(m) ? "YA_EXISTE" : /weak|password/i.test(m) ? "Esa contraseña es muy fácil. Usa otra más larga." : /unexpected_failure|database error/i.test(m) ? "ALTAS_CERRADAS" : /not allowed|signup_disabled/i.test(m) ? "ALTAS_CERRADAS" : r.error); }
      /* Supabase contesta igual aunque el correo ya exista; entonces viene sin identidades. */
      if (!r.data.session && r.data.user && Array.isArray(r.data.user.identities) && !r.data.user.identities.length) throw new Error("YA_EXISTE");
      ses = r.data.session || null; return { sesion: ses, confirmar: !ses };
    },
    async confirma(correo, token) { for (const type of ["signup", "email", "invite"]) { const r = await sb.auth.verifyOtp({ email: correo, token, type }); if (!r.error && r.data && r.data.session) { ses = r.data.session; return ses; } } throw new Error("El código no coincide o ya venció. Revisa el correo o pide otro."); },
    async entra(correo, clave) { const r = await sb.auth.signInWithPassword({ email: correo, password: clave }); if (r.error) throw new Error(/invalid/i.test(r.error.message || "") ? "El correo o la contraseña no coinciden." : /confirm/i.test(r.error.message || "") ? "SIN_CONFIRMAR" : limpiaError(r.error).message); ses = r.data.session; return ses; },
    async mandaCodigo(correo) { const r = await sb.auth.signInWithOtp({ email: correo, options: { shouldCreateUser: false, emailRedirectTo: base + "puerta/" } }); if (r.error && !/otp_disabled|signup_disabled/.test(r.error.code || "")) throw new Error(r.error.status === 429 ? "Espera un minuto antes de pedir otro código." : limpiaError(r.error).message); return true; },
    async conGoogle(extra) { const r = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: base + "puerta/" + (extra || ""), queryParams: { prompt: "select_account" } } }); if (r.error) throw limpiaError(r.error); },
    async ponClave(clave) { const r = await sb.auth.updateUser({ password: clave }); if (r.error) throw limpiaError(r.error); return true; },
    async sale() { try { await sb.auth.signOut(); } catch (e) { } ses = null; },
    borrador: () => rpc("puerta_borrador").catch(() => null),
    guardaBorrador: (d) => rpc("puerta_borrador_guarda", { p_datos: d }).catch(() => false),
    /* ---- respuestas de la pantalla ⇄ campos de la base ---- */
    datos(a, docs) {
      const d = { negocio: a.nombre, responsable: a.persona, telefono: a.tel, idioma: IDI[a.idioma] || "es", pais: a.pais, calle: a.sinLocal ? null : a.calle, colonia: a.sinLocal ? null : a.colonia, codigo_postal: a.sinLocal ? null : a.cp, sin_local: !!a.sinLocal, ciudad: a.ciudad, estado: a.region, frontera: !!a.iva8, tasa: a.tasa || null, sistema: PRO[a.sis], giros: a.giros, tipos: a.subs, atiende: a.sirve, otro_giro: a.otra || "", codigo: a.cod || "", nacimiento: a.mes && a.ano ? { mes: +a.mes, ano: +a.ano } : null, giro: a.giroTexto || "" };
      Object.keys(docs || {}).forEach((k) => { if (a.acepta && a.acepta[k]) d[k] = docs[k].version; }); return d;
    },
    respuestas(m) { const d = m.datos || {}, t = (x) => x || ""; return { nombre: t(m.negocio), persona: t(d.responsable), tel: t(d.telefono), idioma: Math.max(0, IDI.indexOf(d.idioma || "es")), idOk: !!d.idioma, pais: d.pais || "MX", paOk: !!d.pais, region: t(d.estado), regOk: !!(d.estado && d.pais), ciudad: t(d.ciudad), calle: t(d.calle), colonia: t(d.colonia), cp: t(d.codigo_postal), sinLocal: !!d.sin_local, iva8: !!d.frontera, tasa: d.pais === "US" && d.impuesto && d.impuesto[0] ? String(d.impuesto[0][1]) : "", pais0: d.pais || "", sis: SIS[m.sistema] || "", giros: d.giros || [], subs: d.tipos || {}, sirve: d.atiende || [], otra: t(d.otro_giro) }; },
    async abre(d, cuenta) { const r = await rpc("puerta_abre", { p_datos: d, p_cuenta: cuenta || null }); if (r.codigo) { try { const c = await sb.rpc("canjear_codigo", { p_codigo: r.codigo }); r.canje = !c.error && c.data && c.data.ok === true; } catch (e) { r.canje = false; } } return r; },
    misDatos: (c) => rpc("puerta_mis_datos", { p_cuenta: c }), guardaDatos: (c, d) => rpc("puerta_mis_datos_guarda", { p_cuenta: c, p_datos: d }), cambiaSistema: (c, d) => rpc("puerta_cambia_sistema", { p_cuenta: c, p_datos: d }),
    /* ---- negocios a los que entra esta persona, como dueño, equipo o personal ---- */
    async empresas() {
      const L = new Map(), e = await sb.from("mis_empresas").select("*"); if (e.error) throw limpiaError(e.error);
      (e.data || []).forEach((n) => L.set(n.id, { id: n.id, nombre: n.nombre || "Mi negocio", sis: n.producto, rol: n.rol, plan: n.plan, estado: n.estado, vence: n.vence, activa: !!n.activa, personal: false, completa: true }));
      const ids = [...L.keys()]; if (ids.length) { const c = await sb.from("cuentas").select("id,alta_completa,es_prueba,productos").in("id", ids); (c.data || []).forEach((x) => { const n = L.get(x.id); n.completa = x.alta_completa !== false; n.prueba = !!x.es_prueba; if (x.productos && x.productos.length > 1) n.varios = x.productos; }); const r = await sb.from("cuentas_registro").select("cuenta_id,pasa_a").in("cuenta_id", ids); if (!r.error) (r.data || []).forEach((x) => { if (x.pasa_a) L.get(x.cuenta_id).guardado = true; }); }
      let p = await sb.rpc("nuvoor_personal_mis_negocios"); if (p.error) p = await sb.rpc("rest_personal_mis_negocios");
      if (!p.error && Array.isArray(p.data)) p.data.forEach((x) => { const v = L.get(x.cuenta), s = x.producto || "restaurant"; if (v && (v.rol === "admin" || s !== "restaurant")) return; L.set(x.cuenta, { id: x.cuenta, nombre: x.negocio, sis: s, rol: x.rol, plan: x.plan, estado: x.estado, vence: x.vence, personal: true, completa: true }); });
      return [...L.values()].filter((n) => n.sis);
    },
    /* a dónde va cada quien. El personal que sólo checa abre su jornada; los demás, su sistema. */
    async destino(n, sis) {
      const s = sis || n.sis, q = "?cuenta=" + encodeURIComponent(n.id) + (o.app ? "&app=" + o.app : "");
      if (n.personal && s !== "restaurant") return base + "restaurante/jornada.html" + q;
      if (s === "taller") { if (!n.activa) await rpc("cambiar_empresa", { destino: n.id }); return base + "taller.html" + (o.app ? "?app=" + o.app : ""); }
      return base + ({ restaurant: "restaurante/", tiendita: "tiendita/" }[s] || "") + q;
    },
    /* ---- equipo ---- */
    invitacionesMias: () => rpc("puerta_invitaciones_mias").catch(() => []), acepta: (id) => rpc("puerta_invitacion_acepta", { p_id: id }),
    equipo: (c) => rpc("puerta_equipo", { p_cuenta: c }), cancela: (id) => rpc("puerta_invitacion_cancela", { p_id: id }),
    async invita(c, x) { const r = await llama("puerta-invitar", { cuenta: c, correo: x.correo, nombre: x.nombre, rol: x.rol }); return r; },
    async quita(c, u) { await rpc("cambiar_empresa", { destino: c }); return llama("invitar-usuario", { accion: "quitar", usuario_id: u }); }
  };
  async function llama(f, b) { const s = await P.sesion(), r = await fetch(o.url.replace(/\/+$/, "") + "/functions/v1/" + f, { method: "POST", headers: { apikey: o.llave, Authorization: "Bearer " + (s && s.access_token), "Content-Type": "application/json" }, body: JSON.stringify(b) }), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "No se pudo mandar. Intenta otra vez."); return j; }
  return P;
}
g.NuvoorPuerta = { crea };
})(typeof window === "undefined" ? globalThis : window);
