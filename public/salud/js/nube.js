/* Nuvoor Health & Fitness · conexión con la base (Supabase).
   Todo lo que se guarda pasa por aquí. La base decide quién ve qué (RLS);
   esta capa sólo pide y guarda. Nada clínico se guarda en el navegador. */
(function () {
  "use strict";
  const DESFASE = "-06:00"; // Ciudad de México no cambia de horario desde 2022.
  let SB = null, CUENTA = null;
  const ok = (r) => { if (r.error) throw r.error; return r.data; };

  window.HFNube = {
    async inicia() {
      if (!window.CONFIG || !window.CONFIG.SUPABASE_URL || !window.supabase) throw new Error("No hay conexión configurada.");
      SB = window.supabase.createClient(window.CONFIG.SUPABASE_URL, window.CONFIG.SUPABASE_ANON_KEY);
      const { data } = await SB.auth.getSession();
      if (!data.session) return { sinSesion: true };
      const uid = data.session.user.id;
      const pf = ok(await SB.from("perfiles").select("nombre,cuenta_activa").eq("id", uid).maybeSingle()) || {};
      const emp = ok(await SB.from("mis_empresas").select("id,nombre,producto,rol,plan,estado,vence"));
      const salud = (emp || []).filter((e) => e.producto === "salud");
      const pedida = new URLSearchParams(location.search).get("cuenta");
      const elegida = salud.find((e) => e.id === pedida) || salud.find((e) => e.id === pf.cuenta_activa) || (salud.length === 1 ? salud[0] : null);
      return { yo: { id: uid, nombre: pf.nombre || data.session.user.email || "" }, cuentas: salud, cuenta: elegida || null };
    },
    usa(cuenta) { CUENTA = cuenta; },
    async info() { return ok(await SB.rpc("salud_yo", { p_cuenta: CUENTA.id })); },
    async configura(d) {
      return ok(await SB.from("salud_negocio").upsert({ cuenta_id: CUENTA.id, modo: d.modo, areas: d.areas, bloqueo_minutos: d.bloqueo_minutos, actualizado: new Date().toISOString() }, { onConflict: "cuenta_id" }));
    },
    async catalogo() {
      const q = (t) => SB.from(t).select("*").eq("cuenta_id", CUENTA.id);
      const [e, s, h] = await Promise.all([q("salud_profesionales").order("nombre"), q("salud_servicios").order("orden").order("nombre"), q("salud_horarios").order("dia")]);
      return { equipo: ok(e), servicios: ok(s), horarios: ok(h) };
    },
    async pacientes() {
      const [p, a] = await Promise.all([
        SB.from("salud_pacientes").select("id,nombre,telefono,correo,nacimiento,consentimiento_en,consentimiento_medio,archivado_en,creado").eq("cuenta_id", CUENTA.id).order("nombre").limit(5000),
        SB.from("salud_paciente_areas").select("paciente_id,area").eq("cuenta_id", CUENTA.id).limit(20000)]);
      return { pacientes: ok(p), areas: ok(a) };
    },
    async citas(desde, hasta) {
      return ok(await SB.from("salud_citas").select("id,paciente_id,profesional_id,servicio_id,inicia,termina,estado,origen,precio,nota")
        .eq("cuenta_id", CUENTA.id).gte("inicia", new Date(desde + "T00:00:00" + DESFASE).toISOString())
        .lt("inicia", new Date(hasta + "T00:00:00" + DESFASE).toISOString()).order("inicia").limit(3000));
    },
    async crearPaciente(p, areas) {
      const fila = ok(await SB.from("salud_pacientes").insert({ cuenta_id: CUENTA.id, nombre: p.nombre, telefono: p.telefono || "", correo: p.correo || "", nacimiento: p.nacimiento || null }).select("id").single());
      if (areas && areas.length) ok(await SB.from("salud_paciente_areas").insert(areas.map((a) => ({ cuenta_id: CUENTA.id, paciente_id: fila.id, area: a }))));
      return fila.id;
    },
    async editaPaciente(id, c) { ok(await SB.from("salud_pacientes").update(c).eq("id", id).eq("cuenta_id", CUENTA.id)); },
    async agregaArea(pid, area) { ok(await SB.from("salud_paciente_areas").insert({ cuenta_id: CUENTA.id, paciente_id: pid, area })); },
    async consentimiento(id, medio) {
      ok(await SB.from("salud_pacientes").update({ consentimiento_en: new Date().toISOString(), consentimiento_medio: medio, consentimiento_version: "registro-manual" }).eq("id", id).eq("cuenta_id", CUENTA.id));
    },
    async crearCita(c) { return ok(await SB.from("salud_citas").insert({ cuenta_id: CUENTA.id, ...c }).select("id").single()).id; },
    async estadoCita(id, estado) { ok(await SB.from("salud_citas").update({ estado }).eq("id", id).eq("cuenta_id", CUENTA.id)); },
    async mueveCita(id, inicia, termina, profesional_id) { ok(await SB.from("salud_citas").update({ inicia, termina, profesional_id }).eq("id", id).eq("cuenta_id", CUENTA.id)); },
    async libres(profesional, servicio, dia) {
      return ok(await SB.rpc("salud_horarios_libres", { p_cuenta: CUENTA.id, p_profesional: profesional, p_servicio: servicio, p_dia: dia, p_paso: 20 }));
    },
    async guarda(tabla, fila) {
      if (!["salud_profesionales", "salud_servicios", "salud_horarios"].includes(tabla)) throw new Error("Tabla no permitida.");
      const f = { ...fila, cuenta_id: CUENTA.id };
      if (fila.id) return ok(await SB.from(tabla).update(f).eq("id", fila.id).eq("cuenta_id", CUENTA.id));
      delete f.id; return ok(await SB.from(tabla).insert(f));
    },
    async borraHorario(id) { ok(await SB.from("salud_horarios").delete().eq("id", id).eq("cuenta_id", CUENTA.id)); },
    async miembros() { return ok(await SB.rpc("salud_miembros", { p_cuenta: CUENTA.id })); },
    async invita(correo, nombre) {
      const r = await SB.functions.invoke("invitar-usuario", { body: { accion: "invitar", correo, nombre, rol: "ventas" } });
      if (r.error) { let m = r.error.message; try { const j = await r.error.context.json(); m = j.error || m; } catch (e) { /* sin detalle */ } throw new Error(m); }
      return r.data;
    },
    /* ---------- PIN único (SQL 100) y turno de Health (SQL 103) ---------- */
    cliente() { return SB; },
    async pinEntra(aparato, pin) { return ok(await SB.rpc("nuvoor_pin_entra", { p_cuenta: CUENTA.id, p_aparato: aparato, p_pin: pin, p_terminal: null })); },
    async pinGuarda(aparato, persona, pin, pase) { return ok(await SB.rpc("nuvoor_pin_guarda", { p_cuenta: CUENTA.id, p_aparato: aparato, p_persona: persona, p_pin: pin, p_pase: pase || null })); },
    async pinQuita(aparato, persona) { return ok(await SB.rpc("nuvoor_pin_quita", { p_cuenta: CUENTA.id, p_aparato: aparato, p_persona: persona })); },
    async checadorRegistra(terminal, nombre) { return ok(await SB.rpc("salud_checador_registra", { p_cuenta: CUENTA.id, p_terminal: terminal, p_nombre: nombre })); },
    async checadorQuita(terminal) { return ok(await SB.rpc("salud_checador_quita", { p_cuenta: CUENTA.id, p_terminal: terminal })); },
    async checadores() { return ok(await SB.rpc("salud_checadores", { p_cuenta: CUENTA.id })) || []; },
    async turno() { return ok(await SB.rpc("salud_turno", { p_cuenta: CUENTA.id })); },
    async turnosHoy() { return ok(await SB.rpc("salud_turnos_hoy", { p_cuenta: CUENTA.id })) || []; },
    /* ---------- expediente (etapa 2, SQL 97) ---------- */
    async areasQueVeo(pid) { return ok(await SB.rpc("salud_areas_que_veo", { p_paciente: pid })) || []; },
    async expediente(pid, area) { return ok(await SB.rpc("salud_expediente_area", { p_paciente: pid, p_area: area })); },
    async alergias(pid) { return ok(await SB.from("salud_alergias").select("id,tipo,clave,nombre,nota,creado").eq("cuenta_id", CUENTA.id).eq("paciente_id", pid).is("retirada_en", null).order("creado")); },
    async medicamentos() { return ok(await SB.from("salud_medicamentos_base").select("clave,nombre,grupos").order("nombre")); },
    async escribeNota(n) {
      const f = { cuenta_id: CUENTA.id, paciente_id: n.paciente_id, area: n.area, tipo: n.tipo, cuerpo: n.cuerpo, privada: !!n.privada };
      if (n.cita_id) f.cita_id = n.cita_id; if (n.corrige_a) f.corrige_a = n.corrige_a;
      return ok(await SB.from("salud_notas").insert(f).select("id").single()).id;
    },
    async agregaAlergia(pid, a) { ok(await SB.from("salud_alergias").insert({ cuenta_id: CUENTA.id, paciente_id: pid, tipo: a.tipo, clave: a.clave, nombre: a.nombre, nota: a.nota || "" })); },
    async retiraAlergia(id, motivo) { ok(await SB.from("salud_alergias").update({ retirada_en: new Date().toISOString(), motivo_retiro: motivo }).eq("id", id).eq("cuenta_id", CUENTA.id)); },
    async registra(pid, area, accion) { return ok(await SB.rpc("salud_registra", { p_paciente: pid, p_area: area, p_accion: accion })); },
    async subeArchivo(pid, area, archivo) {
      // Primero el registro (la base revisa que seas de esa área), luego el archivo al espacio privado.
      const id = crypto.randomUUID(), ruta = CUENTA.id + "/" + pid + "/" + area + "/" + id;
      ok(await SB.from("salud_archivos").insert({ id, cuenta_id: CUENTA.id, paciente_id: pid, area, ruta, nombre: archivo.name.slice(0, 120), tipo: archivo.type, bytes: archivo.size }));
      const r = await SB.storage.from("salud-expedientes").upload(ruta, archivo, { contentType: archivo.type, upsert: false });
      if (r.error) throw new Error("Se registró el archivo pero no se pudo subir. Intenta de nuevo con otro nombre.");
      return id;
    },
    async abreArchivo(pid, area, ruta) {
      await this.registra(pid, area, "archivo");
      const r = await SB.storage.from("salud-expedientes").createSignedUrl(ruta, 300); // el enlace vence en 5 minutos
      if (r.error) throw r.error; return r.data.signedUrl;
    },
    /* ---------- menús, alimentos y platillos (SQL 99) ---------- */
    async menus(pid) {
      let q = SB.from("salud_menus").select("id,paciente_id,nombre,kcal_meta,indicaciones,dias,alergias_vistas,version,creado,actualizado,archivado_en").eq("cuenta_id", CUENTA.id).is("archivado_en", null).order("actualizado", { ascending: false }).limit(200);
      q = pid ? q.eq("paciente_id", pid) : q.is("paciente_id", null);
      return ok(await q) || [];
    },
    async guardaMenu(m) {
      const fila = { nombre: m.nombre, kcal_meta: m.kcal_meta || null, indicaciones: m.indicaciones || "", dias: m.dias };
      if (m.id) return ok(await SB.from("salud_menus").update(fila).eq("id", m.id).eq("cuenta_id", CUENTA.id).select("id,version").single());
      return ok(await SB.from("salud_menus").insert({ ...fila, cuenta_id: CUENTA.id, paciente_id: m.paciente_id || null }).select("id,version").single());
    },
    async archivaMenu(id) { ok(await SB.from("salud_menus").update({ archivado_en: new Date().toISOString() }).eq("id", id).eq("cuenta_id", CUENTA.id)); },
    async pruebaMenu(pid, dias) { return ok(await SB.rpc("salud_menu_prueba", { p_cuenta: CUENTA.id, p_paciente: pid || null, p_dias: dias })) || []; },
    async revisaMenu(id) { return ok(await SB.rpc("salud_menu_revisa", { p_menu: id })); },
    async alimentosPropios() { return ok(await SB.from("salud_alimentos").select("*").eq("cuenta_id", CUENTA.id).is("retirado_en", null).order("nombre").limit(2000)) || []; },
    async altaAlimento(a) { return ok(await SB.from("salud_alimentos").insert({ ...a, cuenta_id: CUENTA.id }).select("*").single()); },
    async platillos() { return ok(await SB.from("salud_platillos").select("*").eq("cuenta_id", CUENTA.id).is("retirado_en", null).order("nombre").limit(1000)) || []; },
    async guardaPlatillo(q) {
      const fila = { nombre: q.nombre, porciones: q.porciones || 1, preparacion: q.preparacion || "", ingredientes: q.ingredientes };
      if (q.id) return ok(await SB.from("salud_platillos").update(fila).eq("id", q.id).eq("cuenta_id", CUENTA.id).select("*").single());
      return ok(await SB.from("salud_platillos").insert({ ...fila, cuenta_id: CUENTA.id }).select("*").single());
    },
    /* ---------- cobros, clases y membresías (SQL 101) ---------- */
    async cobros(desde, hasta) {
      return ok(await SB.from("salud_cobros").select("id,folio,paciente_id,cita_id,membresia_id,profesional_id,conceptos,total,iva,metodo,recibido,cambio,referencia,estado,motivo_cancela,cancelado_en,creado,creado_por")
        .eq("cuenta_id", CUENTA.id).gte("creado", new Date(desde + "T00:00:00" + DESFASE).toISOString()).lt("creado", new Date(hasta + "T00:00:00" + DESFASE).toISOString()).order("folio", { ascending: false }).limit(2000)) || [];
    },
    async cobra(c) {
      const f = { cuenta_id: CUENTA.id, conceptos: c.conceptos, metodo: c.metodo, recibido: c.recibido || 0, referencia: c.referencia || "" };
      if (c.paciente_id) f.paciente_id = c.paciente_id; if (c.cita_id) f.cita_id = c.cita_id; if (c.membresia_id) f.membresia_id = c.membresia_id;
      return ok(await SB.from("salud_cobros").insert(f).select("id,folio,total,cambio").single());
    },
    async cancelaCobro(id, motivo) { ok(await SB.from("salud_cobros").update({ estado: "cancelado", motivo_cancela: motivo }).eq("id", id).eq("cuenta_id", CUENTA.id)); },
    async recibo(id) { return ok(await SB.rpc("salud_recibo", { p_cobro: id })); },
    /* ---------- factura de un cobro (SQL 104) ---------- */
    async cobroClaves(id) { return ok(await SB.rpc("salud_cobro_claves", { p_cuenta: CUENTA.id, p_cobro: id })); },
    async ponClaves(id, lista) { return ok(await SB.rpc("salud_cobro_pon_claves", { p_cuenta: CUENTA.id, p_cobro: id, p_conceptos: lista })); },
    async corte(dia) { return ok(await SB.rpc("salud_corte", { p_cuenta: CUENTA.id, p_dia: dia })); },
    async clases() { return ok(await SB.from("salud_clases").select("*").eq("cuenta_id", CUENTA.id).order("dia").order("hora")) || []; },
    async guardaClase(c) {
      const f = { nombre: c.nombre, coach_id: c.coach_id, dia: c.dia, hora: c.hora, minutos: c.minutos, cupo: c.cupo, sala: c.sala || "", activo: c.activo !== false };
      if (c.id) return ok(await SB.from("salud_clases").update(f).eq("id", c.id).eq("cuenta_id", CUENTA.id));
      return ok(await SB.from("salud_clases").insert({ ...f, cuenta_id: CUENTA.id }));
    },
    async reservas(desde, hasta) { return ok(await SB.from("salud_reservas").select("id,clase_id,fecha,paciente_id,membresia_id,estado,origen").eq("cuenta_id", CUENTA.id).gte("fecha", desde).lt("fecha", hasta).limit(5000)) || []; },
    async reserva(r) { return ok(await SB.from("salud_reservas").insert({ cuenta_id: CUENTA.id, clase_id: r.clase_id, fecha: r.fecha, paciente_id: r.paciente_id, membresia_id: r.membresia_id || null }).select("id").single()).id; },
    async estadoReserva(id, estado) { ok(await SB.from("salud_reservas").update({ estado }).eq("id", id).eq("cuenta_id", CUENTA.id)); },
    async planes() { return ok(await SB.from("salud_membresia_planes").select("*").eq("cuenta_id", CUENTA.id).order("precio")) || []; },
    async guardaPlan(p) {
      const f = { nombre: p.nombre, precio: p.precio, dias: p.dias, clases: p.clases, activo: p.activo !== false };
      if (p.id) return ok(await SB.from("salud_membresia_planes").update(f).eq("id", p.id).eq("cuenta_id", CUENTA.id));
      return ok(await SB.from("salud_membresia_planes").insert({ ...f, cuenta_id: CUENTA.id }));
    },
    async membresias() { return ok(await SB.rpc("salud_membresias_de", { p_cuenta: CUENTA.id })) || []; },
    async vendeMembresia(m) { return ok(await SB.from("salud_membresias").insert({ cuenta_id: CUENTA.id, paciente_id: m.paciente_id, plan_id: m.plan_id, inicia: m.inicia }).select("id").single()); },
    /* ---------- la IA de Nuvoor CRM agenda aquí (SQL 102) ---------- */
    async crmLiga() { return ok(await SB.from("salud_crm_ligas").select("*").eq("cuenta_id", CUENTA.id).maybeSingle()); },
    async crmMisNegocios() { return ok(await SB.rpc("salud_crm_mis_negocios")) || []; },
    async crmLigar(negocio, encendida) { return ok(await SB.rpc("salud_crm_liga", { p_cuenta: CUENTA.id, p_negocio: negocio, p_encendida: !!encendida })); },
    async crmDesliga() { ok(await SB.rpc("salud_crm_desliga", { p_cuenta: CUENTA.id })); },
    async salir() { await SB.auth.signOut(); location.replace("../acceso.html?producto=salud"); }
  };
})();
