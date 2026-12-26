/* Nuvoor Health & Fitness · datos de ejemplo para ?demo=1 (pruebas y capturas).
   Todo vive en memoria: al recargar se pierde. Los nombres son inventados. */
(function () {
  "use strict";
  const hoy = () => new Date(Date.now() - 6 * 36e5).toISOString().slice(0, 10);
  const iso = (dia, min) => new Date(dia + "T" + String(Math.floor(min / 60)).padStart(2, "0") + ":" + String(min % 60).padStart(2, "0") + ":00-06:00").toISOString();
  const suma = (d, n) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  let n = 0; const id = (p) => p + "-" + (++n);
  const quien = new URLSearchParams(location.search).get("como") || "dueno";
  const D = {
    yo: { id: "u-" + quien, nombre: { dueno: "Lic. Ana Ruiz", recepcion: "Regina Vela", nutri: "Lic. Diego Paz", dental: "Dra. Lucía Méndez", psico: "Psic. Andrés Villa" }[quien] || "Lic. Ana Ruiz" },
    negocio: new URLSearchParams(location.search).get("nuevo") ? null : { modo: "ambos", areas: ["nutricion", "odontologia", "psicologia", "medicina"], bloqueo_minutos: 5 },
    pin: new URLSearchParams(location.search).get("sinpin") ? null : "4831", intentos: 0,
    equipo: [
      { id: "p-ana", nombre: "Lic. Ana Ruiz", especialidad: "Nutrióloga", area: "nutricion", cargo: "profesional", color: "#FF9AD5", usuario_id: "u-dueno", activo: true, da_consultas: true, da_clases: false },
      { id: "p-diego", nombre: "Lic. Diego Paz", especialidad: "Nutrición deportiva", area: "nutricion", cargo: "profesional", color: "#79CCE0", usuario_id: "u-nutri", activo: true, da_consultas: true, da_clases: false },
      { id: "p-lucia", nombre: "Dra. Lucía Méndez", especialidad: "Cirujana dentista", area: "odontologia", cargo: "profesional", color: "#5BE3A4", usuario_id: "u-dental", activo: true, da_consultas: true, da_clases: false },
      { id: "p-andres", nombre: "Psic. Andrés Villa", especialidad: "Psicólogo clínico", area: "psicologia", cargo: "profesional", color: "#E9D65B", usuario_id: "u-psico", activo: true, da_consultas: true, da_clases: false },
      { id: "p-raul", nombre: "Dr. Raúl Soto", especialidad: "Médico general", area: "medicina", cargo: "profesional", color: "#FF7A70", usuario_id: null, activo: true, da_consultas: true, da_clases: false },
      { id: "p-dani", nombre: "Dani Soto", especialidad: "Coach de pilates", area: "", cargo: "coach", color: "#A5A0DC", usuario_id: null, activo: true, da_consultas: false, da_clases: true },
      { id: "p-regina", nombre: "Regina Vela", especialidad: "Recepción", area: "", cargo: "recepcion", color: "#4458A4", usuario_id: "u-recepcion", activo: true, da_consultas: false, da_clases: false }],
    servicios: [
      { id: "s-1", nombre: "Primera consulta", minutos: 60, precio: 650, area: "nutricion", en_linea: false, activo: true },
      { id: "s-2", nombre: "Seguimiento", minutos: 40, precio: 450, area: "nutricion", en_linea: true, activo: true },
      { id: "s-3", nombre: "Valoración dental", minutos: 40, precio: 400, area: "odontologia", en_linea: false, activo: true },
      { id: "s-4", nombre: "Resina", minutos: 60, precio: 900, area: "odontologia", en_linea: false, activo: true },
      { id: "s-5", nombre: "Sesión de psicología", minutos: 50, precio: 600, area: "psicologia", en_linea: true, activo: true },
      { id: "s-6", nombre: "Consulta médica", minutos: 30, precio: 500, area: "medicina", en_linea: false, activo: true }],
    horarios: [],
    pacientes: [
      ["Mariana López", 1], ["Luis Herrera", 1], ["Patricia Núñez", 1], ["Jorge Medina", 1], ["Rodrigo Álvarez", 1], ["Carmen Ortiz", 0],
      ["Andrea Molina", 1], ["Sofía Rangel", 1], ["Paola Ríos", 0], ["Héctor Ibarra", 1], ["Fernanda Torres", 1], ["Elena Cruz", 1], ["Iván Torres", 1]]
      .map(([nombre, c], i) => ({ id: "x-" + i, nombre, telefono: "443 000 " + String(1000 + i), correo: "", nacimiento: null, consentimiento_en: c ? new Date(Date.now() - 864e5 * 20).toISOString() : null, consentimiento_medio: c ? "papel" : "", archivado_en: null })),
    areas: [], citas: [], miembros: [
      { usuario_id: "u-dueno", nombre: "Lic. Ana Ruiz", rol: "admin", con_pin: true }, { usuario_id: "u-nutri", nombre: "Lic. Diego Paz", rol: "ventas", con_pin: true },
      { usuario_id: "u-dental", nombre: "Dra. Lucía Méndez", rol: "ventas", con_pin: false }, { usuario_id: "u-psico", nombre: "Psic. Andrés Villa", rol: "ventas", con_pin: true },
      { usuario_id: "u-recepcion", nombre: "Regina Vela", rol: "ventas", con_pin: true }]
  };
  const AREA_PAC = { 0: "nutricion", 1: "nutricion", 2: "medicina", 3: "nutricion", 4: "odontologia", 5: "nutricion", 6: "psicologia", 7: "nutricion", 8: "nutricion", 9: "medicina", 10: "nutricion", 11: "odontologia", 12: "psicologia" };
  Object.entries(AREA_PAC).forEach(([i, a]) => D.areas.push({ paciente_id: "x-" + i, area: a }));
  D.areas.push({ paciente_id: "x-4", area: "nutricion" });
  [1, 2, 3, 4, 5].forEach((dia) => D.equipo.filter((p) => p.da_consultas).forEach((p) => D.horarios.push({ id: id("h"), profesional_id: p.id, dia, desde: "09:00", hasta: "19:00" })));
  const H = hoy();
  [[0, "p-ana", "s-1", 480, "atendida", "nexus"], [1, "p-diego", "s-2", 540, "atendida", "nuvoor"], [2, "p-raul", "s-6", 570, "atendida", "nuvoor"], [3, "p-ana", "s-2", 600, "atendida", "nuvoor"],
   [4, "p-lucia", "s-4", 600, "confirmada", "nuvoor"], [5, "p-diego", "s-1", 660, "llego", "nexus"], [6, "p-andres", "s-5", 660, "confirmada", "nuvoor"], [7, "p-ana", "s-2", 760, "confirmada", "nuvoor"],
   [8, "p-ana", "s-1", 960, "agendada", "nexus"], [9, "p-raul", "s-6", 990, "agendada", "nuvoor"], [10, "p-diego", "s-2", 1020, "agendada", "nuvoor"], [11, "p-lucia", "s-3", 1060, "confirmada", "nuvoor"], [12, "p-andres", "s-5", 1080, "agendada", "nuvoor"]]
    .forEach(([pi, pr, sv, ini, estado, origen]) => { const s = D.servicios.find((x) => x.id === sv); D.citas.push({ id: id("c"), paciente_id: "x-" + pi, profesional_id: pr, servicio_id: sv, inicia: iso(H, ini), termina: iso(H, ini + s.minutos), estado, origen, precio: s.precio, nota: "" }); });
  [[1, 3, "p-ana", "s-2", 600], [4, 7, "p-lucia", "s-4", 660], [2, 9, "p-raul", "s-6", 720]].forEach(([d, pi, pr, sv, ini]) => { const s = D.servicios.find((x) => x.id === sv); D.citas.push({ id: id("c"), paciente_id: "x-" + pi, profesional_id: pr, servicio_id: sv, inicia: iso(suma(H, d), ini), termina: iso(suma(H, d), ini + s.minutos), estado: "agendada", origen: "nuvoor", precio: s.precio, nota: "" }); });

  const espera = (v) => new Promise((r) => setTimeout(() => r(JSON.parse(JSON.stringify(v === undefined ? null : v))), 40));
  const yoProf = () => D.equipo.filter((p) => p.usuario_id === D.yo.id && p.activo);
  const rol = () => quien === "dueno" ? "admin" : "ventas";
  const choca = (c) => D.citas.some((x) => x.id !== c.id && x.profesional_id === c.profesional_id && !["cancelada", "falto"].includes(x.estado) && x.inicia < c.termina && c.inicia < x.termina);
  window.HFDemo = {
    async inicia() { return espera({ yo: D.yo, cuentas: [{ id: "demo", nombre: "Centro Raíz · Salud y Movimiento", producto: "salud", rol: rol() }], cuenta: { id: "demo", nombre: "Centro Raíz · Salud y Movimiento", producto: "salud", rol: rol() } }); },
    usa() {},
    async info() {
      const mios = yoProf(), prof = mios.filter((p) => p.cargo === "profesional");
      return espera({ rol: rol(), yo: mios, mis_areas: [...new Set(prof.map((p) => p.area))], ve_expediente: rol() === "admin" || prof.length > 0, configurado: !!D.negocio,
        modo: D.negocio ? D.negocio.modo : "consultas", areas: D.negocio ? D.negocio.areas : ["nutricion"], bloqueo_minutos: D.negocio ? D.negocio.bloqueo_minutos : 5, con_pin: !!D.pin });
    },
    async configura(d) { if (rol() !== "admin") throw new Error("Sólo el dueño cambia los ajustes."); D.negocio = { modo: d.modo, areas: d.areas, bloqueo_minutos: d.bloqueo_minutos }; return espera(); },
    async catalogo() { return espera({ equipo: D.equipo, servicios: D.servicios, horarios: D.horarios }); },
    async pacientes() { return espera({ pacientes: D.pacientes, areas: D.areas }); },
    async citas(desde, hasta) { const a = new Date(desde + "T00:00:00-06:00").toISOString(), b = new Date(hasta + "T00:00:00-06:00").toISOString(); return espera(D.citas.filter((c) => c.inicia >= a && c.inicia < b).sort((x, y) => x.inicia < y.inicia ? -1 : 1)); },
    async crearPaciente(p, areas) { const nid = id("x"); D.pacientes.push({ id: nid, nombre: p.nombre, telefono: p.telefono || "", correo: p.correo || "", nacimiento: p.nacimiento || null, consentimiento_en: null, consentimiento_medio: "", archivado_en: null }); (areas || []).forEach((a) => D.areas.push({ paciente_id: nid, area: a })); return espera(nid); },
    async editaPaciente(pid, c) { Object.assign(D.pacientes.find((p) => p.id === pid), c); return espera(); },
    async agregaArea(pid, area) { if (!D.areas.some((a) => a.paciente_id === pid && a.area === area)) D.areas.push({ paciente_id: pid, area }); return espera(); },
    async consentimiento(pid, medio) { Object.assign(D.pacientes.find((p) => p.id === pid), { consentimiento_en: new Date().toISOString(), consentimiento_medio: medio }); return espera(); },
    async crearCita(c) {
      const p = D.equipo.find((x) => x.id === c.profesional_id), s = D.servicios.find((x) => x.id === c.servicio_id);
      if (!p || !p.da_consultas) throw new Error("Esa persona no da consultas.");
      if (s.area && s.area !== p.area) throw new Error("Ese servicio es de otra área. Agéndalo con un profesional de esa área.");
      const n2 = { id: id("c"), estado: "agendada", origen: "nuvoor", nota: "", ...c }; if (choca(n2)) throw new Error("Ese horario ya está ocupado para ese profesional.");
      D.citas.push(n2); return espera(n2.id);
    },
    async estadoCita(cid, estado) { D.citas.find((c) => c.id === cid).estado = estado; return espera(); },
    async mueveCita(cid, inicia, termina, profesional_id) { const c = D.citas.find((x) => x.id === cid), prueba = { ...c, inicia, termina, profesional_id }; if (choca(prueba)) throw new Error("Ese horario ya está ocupado para ese profesional."); Object.assign(c, { inicia, termina, profesional_id }); return espera(); },
    async libres(prof, serv, dia) {
      const s = D.servicios.find((x) => x.id === serv), dow = new Date(dia + "T12:00:00-06:00").getDay(), out = [];
      D.horarios.filter((h) => h.profesional_id === prof && h.dia === dow).forEach((h) => {
        const [a, b] = [h.desde, h.hasta].map((t) => +t.slice(0, 2) * 60 + +t.slice(3, 5));
        for (let m = a; m + s.minutos <= b; m += 20) { const c = { id: "?", profesional_id: prof, inicia: iso(dia, m), termina: iso(dia, m + s.minutos) }; if (c.inicia > new Date().toISOString() && !choca(c)) out.push({ inicia: c.inicia, termina: c.termina }); }
      });
      return espera(out);
    },
    async guarda(tabla, fila) {
      if (rol() !== "admin") throw new Error("Sólo el dueño cambia al equipo y los servicios.");
      const L = { salud_profesionales: D.equipo, salud_servicios: D.servicios, salud_horarios: D.horarios }[tabla];
      if (fila.id) Object.assign(L.find((x) => x.id === fila.id), fila); else L.push({ ...fila, id: id("n"), activo: fila.activo !== false });
      return espera();
    },
    async borraHorario(hid) { D.horarios = D.horarios.filter((h) => h.id !== hid); return espera(); },
    async miembros() { if (rol() !== "admin") throw new Error("Sólo el dueño ve esta lista."); return espera(D.miembros); },
    async invita(correo, nombre) { D.miembros.push({ usuario_id: id("u"), nombre: nombre || correo, rol: "ventas", con_pin: false }); return espera({ ok: true, correo, temporal: "(demo)" }); },
    async pinCambia(actual, nuevo) { if (!/^[0-9]{4,8}$/.test(nuevo)) return espera({ ok: false, error: "El PIN lleva de 4 a 8 números." }); if (D.pin && actual !== D.pin) return espera({ ok: false, error: "El PIN actual no es correcto." }); D.pin = nuevo; return espera({ ok: true }); },
    async pinVerifica(pin) { if (!D.pin) return espera({ ok: false, sin_pin: true, error: "Todavía no tienes PIN." }); if (pin === D.pin) { D.intentos = 0; return espera({ ok: true }); } D.intentos++; return espera({ ok: false, error: "PIN incorrecto." }); },
    async pinQuita(u) { const m = D.miembros.find((x) => x.usuario_id === u); if (m) m.con_pin = false; return espera(true); },
    async salir() { location.reload(); }
  };
})();
