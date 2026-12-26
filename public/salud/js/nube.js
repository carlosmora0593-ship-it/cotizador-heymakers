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
    async pinCambia(actual, nuevo) { return ok(await SB.rpc("salud_pin_cambia", { p_cuenta: CUENTA.id, p_actual: actual || null, p_nuevo: nuevo })); },
    async pinVerifica(pin) { return ok(await SB.rpc("salud_pin_verifica", { p_cuenta: CUENTA.id, p_pin: pin })); },
    async pinQuita(usuario) { return ok(await SB.rpc("salud_pin_quita", { p_cuenta: CUENTA.id, p_usuario: usuario })); },
    async salir() { await SB.auth.signOut(); location.replace("../acceso.html?producto=salud"); }
  };
})();
