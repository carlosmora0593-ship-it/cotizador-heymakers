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
    yo: { id: "u-" + quien, nombre: { dueno: "Lic. Ana Ruiz", recepcion: "Regina Vela", nutri: "Lic. Diego Paz", dental: "Dra. Lucía Méndez", psico: "Psic. Andrés Villa", medico: "Dr. Raúl Soto" }[quien] || "Lic. Ana Ruiz" },
    negocio: new URLSearchParams(location.search).get("nuevo") ? null : { modo: "ambos", areas: ["nutricion", "odontologia", "psicologia", "medicina"], bloqueo_minutos: 5 },
    intentos: 0,
    equipo: [
      { id: "p-ana", nombre: "Lic. Ana Ruiz", especialidad: "Nutrióloga", area: "nutricion", cargo: "profesional", color: "#FF9AD5", usuario_id: "u-dueno", activo: true, da_consultas: true, da_clases: false },
      { id: "p-diego", nombre: "Lic. Diego Paz", especialidad: "Nutrición deportiva", area: "nutricion", cargo: "profesional", color: "#79CCE0", usuario_id: "u-nutri", activo: true, da_consultas: true, da_clases: false },
      { id: "p-lucia", nombre: "Dra. Lucía Méndez", especialidad: "Cirujana dentista", area: "odontologia", cargo: "profesional", color: "#5BE3A4", usuario_id: "u-dental", activo: true, da_consultas: true, da_clases: false },
      { id: "p-andres", nombre: "Psic. Andrés Villa", especialidad: "Psicólogo clínico", area: "psicologia", cargo: "profesional", color: "#E9D65B", usuario_id: "u-psico", activo: true, da_consultas: true, da_clases: false },
      { id: "p-raul", nombre: "Dr. Raúl Soto", especialidad: "Médico general", area: "medicina", cargo: "profesional", color: "#FF7A70", usuario_id: "u-medico", activo: true, da_consultas: true, da_clases: false },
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
      { usuario_id: "u-medico", nombre: "Dr. Raúl Soto", rol: "ventas", con_pin: true }, { usuario_id: "u-recepcion", nombre: "Regina Vela", rol: "ventas", con_pin: true }]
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

  /* ---------- expediente de ejemplo (etapa 2) ---------- */
  const hace = (dias, hora) => new Date(Date.now() - dias * 864e5 - (hora || 0) * 36e5).toISOString();
  D.notas = []; D.accesos = []; D.alergias = []; D.archivos = [];
  const nota = (pac, area, tipo, cuerpo, dias, autor, extra) => D.notas.push({ id: id("n"), paciente_id: pac, area, tipo, cuerpo, creado: hace(dias, 2), autor, autor_nombre: D.equipo.find((p) => p.usuario_id === autor).nombre, privada: false, corrige_a: null, cita_id: null, ...(extra || {}) });
  [[150, 74.2, 92, 33.1], [120, 72.8, 90, 32.0], [90, 71.5, 88, 31.2], [60, 70.1, 86, 30.1], [30, 69.0, 84.5, 29.4]].forEach(([d, peso, cintura, grasa], i) =>
    nota("x-0", "nutricion", "consulta", { peso, talla: 164, cintura, grasa, nota: ["Inicia plan. Come fuera 4 días a la semana.", "Bien con desayunos; cenas tarde.", "Subió agua a 2 L. Camina 30 min.", "Ajuste de colaciones.", "Constante. Pide ideas para fin de semana."][i], plan: "Seguir menú de 1,600 kcal" }, d, "u-dueno"));
  nota("x-10", "nutricion", "consulta", { peso: 58.4, talla: 160, cintura: 70, grasa: 24.5, nota: "Primera consulta. Objetivo: ganar masa muscular.", plan: "Menú de 2,000 kcal" }, 21, "u-nutri");
  nota("x-4", "odontologia", "consulta", { motivo: "Dolor al masticar del lado derecho", dientes: { 16: "caries", 26: "obturado", 36: "endodoncia", 46: "caries", 18: "ausente", 48: "extraer" },
    tratamiento: [{ diente: "16", proc: "Resina", hecho: false }, { diente: "46", proc: "Resina", hecho: false }, { diente: "48", proc: "Extracción", hecho: false }, { diente: "", proc: "Limpieza", hecho: true }], nota: "Explicado el plan. Inicia hoy con resina en 16." }, 14, "u-dental");
  nota("x-11", "odontologia", "consulta", { motivo: "Revisión semestral", dientes: { 11: "corona", 21: "obturado" }, tratamiento: [{ diente: "", proc: "Limpieza", hecho: true }], nota: "Sin hallazgos nuevos." }, 40, "u-dental");
  [[56, 16, 13], [42, 13, 11], [28, 11, 9], [14, 8, 7]].forEach(([d, phq9, gad7], i) => nota("x-6", "psicologia", "consulta", { escalas: { phq9, gad7 }, nota: ["Primera sesión. Motivo: estrés laboral y sueño.", "Registro de pensamientos.", "Mejora en el sueño, aplica respiración.", "Trabaja límites en el trabajo."][i] }, d, "u-psico"));
  nota("x-6", "psicologia", "nota", { nota: "Hipótesis de trabajo para la siguiente sesión." }, 14, "u-psico", { privada: true });
  nota("x-2", "medicina", "consulta", { signos: { ta: "128/82", fc: 78, temp: 36.6, peso: 66, spo2: 97 }, motivo: "Ardor al orinar, 2 días", dx: [{ clave: "N39.0", nombre: "Infección de vías urinarias" }], nota: "Sin fiebre. Se pide examen general de orina." }, 9, "u-medico");
  nota("x-2", "medicina", "receta", { medicamentos: [{ clave: "nitro", nombre: "Nitrofurantoína 100 mg cápsula", indicacion: "1 cada 12 horas por 5 días" }, { clave: "para", nombre: "Paracetamol 500 mg tableta", indicacion: "1 cada 8 horas si hay dolor" }], indicaciones: "Tomar 2 L de agua al día." }, 9, "u-medico");
  nota("x-9", "medicina", "consulta", { signos: { ta: "142/90", fc: 84, temp: 36.4, peso: 88, spo2: 98 }, motivo: "Control de presión", dx: [{ clave: "I10", nombre: "Hipertensión esencial" }], nota: "Toma losartán. Bajar sal." }, 30, "u-medico");
  D.alergias.push({ id: id("al"), paciente_id: "x-2", tipo: "medicamento", clave: "penicilina", nombre: "Penicilina", nota: "Ronchas en 2019", creado: hace(90) },
    { id: id("al"), paciente_id: "x-9", tipo: "medicamento", clave: "aines", nombre: "Antiinflamatorios (AINE)", nota: "", creado: hace(200) },
    { id: id("al"), paciente_id: "x-0", tipo: "alimento", clave: "nueces", nombre: "Nueces y almendras", nota: "Leve", creado: hace(150) },
    { id: id("al"), paciente_id: "x-10", tipo: "alimento", clave: "lacteos", nombre: "Leche y lácteos", nota: "Intolerancia fuerte", creado: hace(21) },
    { id: id("al"), paciente_id: "x-10", tipo: "alimento", clave: "ajonjoli", nombre: "Ajonjolí", nota: "", creado: hace(21) });
  D.archivos.push({ id: id("f"), paciente_id: "x-2", area: "medicina", nombre: "Examen general de orina.pdf", tipo: "application/pdf", bytes: 182000, ruta: "demo", creado: hace(7) },
    { id: id("f"), paciente_id: "x-4", area: "odontologia", nombre: "Radiografía panorámica.jpg", tipo: "image/jpeg", bytes: 940000, ruta: "demo", creado: hace(14) });
  [["x-0", "nutricion", "u-dueno", 30], ["x-0", "nutricion", "u-nutri", 12], ["x-6", "psicologia", "u-psico", 14], ["x-2", "medicina", "u-medico", 9]].forEach(([pac, area, u, d]) => D.accesos.push({ paciente_id: pac, area, usuario_id: u, accion: "abrir", creado: hace(d, 3) }));
  const MEDS = [["para", "Paracetamol 500 mg tableta", []], ["ibu", "Ibuprofeno 400 mg tableta", ["aines"]], ["napro", "Naproxeno 250 mg tableta", ["aines"]], ["diclo", "Diclofenaco 100 mg tableta", ["aines"]], ["keto", "Ketorolaco 10 mg tableta", ["aines"]],
    ["metam", "Metamizol 500 mg tableta", ["metamizol"]], ["amox", "Amoxicilina 500 mg cápsula", ["penicilina"]], ["amoxc", "Amoxicilina con ácido clavulánico 875/125 mg tableta", ["penicilina"]], ["cefa", "Cefalexina 500 mg cápsula", ["cefalosporina"]],
    ["azit", "Azitromicina 500 mg tableta", ["macrolido"]], ["clari", "Claritromicina 500 mg tableta", ["macrolido"]], ["cipro", "Ciprofloxacino 500 mg tableta", ["quinolona"]], ["doxi", "Doxiciclina 100 mg cápsula", ["tetraciclina"]],
    ["tmp", "Trimetoprima con sulfametoxazol 160/800 mg tableta", ["sulfas"]], ["nitro", "Nitrofurantoína 100 mg cápsula", []], ["lora", "Loratadina 10 mg tableta", []], ["ome", "Omeprazol 20 mg cápsula", []], ["butil", "Butilhioscina 10 mg tableta", []],
    ["metf", "Metformina 850 mg tableta", []], ["losa", "Losartán 50 mg tableta", []], ["salb", "Salbutamol 100 mcg inhalador", []]].map(([clave, nombre, grupos]) => ({ clave, nombre, grupos }));
  const chocaCon = (m, al) => window.HFAlergias.choca(m, al, MEDS);
  const deArea = (area) => yoProf().some((p) => p.cargo === "profesional" && p.area === area);
  const veArea = (area) => deArea(area) || (rol() === "admin" && area !== "psicologia");
  const veExp = () => rol() === "admin" || yoProf().some((p) => p.cargo === "profesional");
  const nombreDe = (u) => (D.miembros.find((m) => m.usuario_id === u) || {}).nombre || "Usuario";
  const sinAcceso = () => { throw new Error("Este expediente sólo lo ven los profesionales de esa área."); };

  /* ---------- turno (SQL 103): las mismas reglas que el checador de Personal ---------- */
  D.checadas = [];
  [["u-nutri", 8 * 60 + 52], ["u-dental", 9 * 60 + 41], ["u-recepcion", 8 * 60 + 30]].forEach(([u, m]) => D.checadas.push({ persona: u, tipo: "entrada", momento: "entrada", instante: iso(hoy(), m), origen: u === "u-dental" ? "terminal" : "qr", revisar: u === "u-dental" }));
  const situacion = (u) => {
    const L = D.checadas.filter((c) => c.persona === u).sort((a, b) => a.instante < b.instante ? -1 : 1), ult = L[L.length - 1], H = hoy();
    const delDia = L.filter((c) => new Date(new Date(c.instante).getTime() - 6 * 36e5).toISOString().slice(0, 10) === H);
    const abierta = ult && ult.tipo === "entrada" && Date.now() - new Date(ult.instante) < 18 * 36e5;
    const opciones = !ult ? ["entrada"] : ult.tipo === "salida" && ult.momento === "comida_salida" ? ["comida_regreso"] : ult.tipo === "salida" ? ["entrada"] : abierta ? ["comida_salida", "salida"] : ["entrada"];
    let min = 0, ab = null; delDia.forEach((c) => { if (c.tipo === "entrada") ab = ab || c.instante; else if (ab) { min += (new Date(c.instante) - new Date(ab)) / 6e4; ab = null; } }); if (ab) min += (Date.now() - new Date(ab)) / 6e4;
    return { requiere: !delDia.length && !abierta, opciones, dentro: opciones.includes("salida"), entrada_hoy: (delDia.find((c) => c.tipo === "entrada") || {}).instante || null, minutos_hoy: Math.round(min), ultima: ult ? { tipo: ult.tipo, momento: ult.momento, instante: ult.instante } : null };
  };

  /* ---------- el PIN único en la demo: lo mismo que responden nuvoor_pin_* (SQL 100) con Health (SQL 103) ---------- */
  // Cada quien con su PIN único. Quien entra en la demo siempre usa 4831.
  D.pines = { "u-dueno": "5146", "u-nutri": "2468", "u-dental": "7302", "u-psico": "5791", "u-medico": "8024", "u-recepcion": "3690" }; D.pines[D.yo.id] = "4831";
  if (new URLSearchParams(location.search).get("sinpin")) D.pines[D.yo.id] = null;
  D.checadores = []; D.pases = {};
  D.qr = { activo: false, lat: null, lng: null, radio: 100, selfie: false }; D.seguro = { redLocal: false, celularUnico: true, testigo: false };
  const CHK = !!new URLSearchParams(location.search).get("checador");
  // ?checador=1: este aparato ya es el checador de recepción. ?qr=1: el código para checar desde el celular está encendido.
  if (CHK || new URLSearchParams(location.search).get("qr")) { D.qr = { activo: true, lat: 19.7, lng: -101.19, radio: 100, selfie: false }; }
  const CAR = { profesional: "mesero", recepcion: "cajero", coach: "mesero" };
  const activos = () => D.equipo.filter((p) => p.activo && p.usuario_id).map((p) => ({ persona: p.usuario_id, nombre: p.nombre, rol: p.usuario_id === "u-dueno" ? "gerente" : CAR[p.cargo] || "mesero", rolPos: null }));
  const modo = () => "propio";   // en Health cada quien entra con su propio correo, también el dueño
  const terminalOk = (t) => !!t && D.checadores.some((c) => c.t === t && c.activo);
  const horarioDe = (u) => { const p = D.equipo.find((x) => x.usuario_id === u); const dia = new Date(Date.now() - 6 * 36e5).getUTCDay(); const L = p ? D.horarios.filter((h) => h.profesional_id === p.id && Number(h.dia) === dia) : [];
    return L.length ? { entrada: L.map((h) => String(h.desde).slice(0, 5)).sort()[0], salida: L.map((h) => String(h.hasta).slice(0, 5)).sort().pop() } : { libre: true }; };
  const turnoDe = (u) => { const s = situacion(u), est = s.opciones.includes("salida") ? "dentro" : s.opciones.includes("comida_regreso") ? "comida" : s.minutos_hoy || s.entrada_hoy ? "salio" : "fuera";
    return { estado: est, opciones: s.opciones, ultima: s.ultima, entrada: s.entrada_hoy, minutos: s.minutos_hoy, horario: horarioDe(u), ahora: new Date().toISOString(), dentro: est === "dentro", entrada_hoy: s.entrada_hoy, minutos_hoy: s.minutos_hoy }; };
  const gerencia = () => rol() === "admin";
  const debil = (p) => /^(\d)\1+$/.test(p) || "0123456789".includes(p) || "9876543210".includes(p) || ["2580", "0852", "1397", "7931"].includes(p);
  const ficha = (u, ap, t) => { const a = activos().find((x) => x.persona === u); const pase = id("pase"); D.pases[pase] = { persona: u, ap, vence: Date.now() + 18e4 };
    return { ok: true, pase, persona: u, nombre: a.nombre, rol: a.rol, rolPos: null, modo: modo(), terminal: terminalOk(t), turno: turnoDe(u), cambiar: null, largo: 4, noCheca: false, soloCheca: u !== D.yo.id }; };
  const pase = (p, ap) => { const x = D.pases[p]; return x && x.ap === ap && x.vence > Date.now() && activos().some((a) => a.persona === x.persona) ? x : null; };
  const PIN_RPC = {
    nuvoor_pin_estado: (a) => { if (CHK && a.p_terminal && !D.checadores.length) D.checadores.push({ t: a.p_terminal, nombre: "Tableta de recepción", activo: true }); const n = activos().filter((x) => D.pines[x.persona]).length; return { ok: true, modo: modo(), largo: 4, solo: n > 0, letras: false, sinPin: n === 0, terminal: terminalOk(a.p_terminal), sinChecador: !D.checadores.some((c) => c.activo), sinCamara: "revisar", qr: !!(D.qr.activo && D.qr.lat), espera: 0 }; },
    nuvoor_pin_entra: (a) => { let v = activos().filter((x) => a.p_pin && D.pines[x.persona] === a.p_pin).map((x) => x.persona); if (!terminalOk(a.p_terminal)) v = v.filter((x) => x === D.yo.id);
      if (!v.length) { D.intentos++; return { ok: false, codigo: "pin", espera: 0, error: "Ese PIN no es correcto." }; } D.intentos = 0; return ficha(v[0], a.p_aparato, a.p_terminal); },
    nuvoor_pin_adentro: (a) => ficha(D.yo.id, a.p_aparato, a.p_terminal),
    nuvoor_pin_abre: (a) => { const x = pase(a.p_pase, a.p_aparato); if (!x) return { ok: false, codigo: "pase", error: "Pasó mucho tiempo. Pon tu PIN otra vez." }; if (x.persona !== D.yo.id) return { ok: false, codigo: "otro", error: "Aquí está abierta la cuenta de otra persona. En este aparato sólo puedes checar." };
      const p = activos().find((y) => y.persona === x.persona); return { ok: true, persona: p.persona, nombre: p.nombre, rol: p.rol, rolPos: null }; },
    nuvoor_pin_checa: (a) => { const x = pase(a.p_pase, a.p_aparato); if (!x) return { ok: false, codigo: "pase", error: "Pasó mucho tiempo. Pon tu PIN otra vez." };
      if (!terminalOk(a.p_terminal)) return { ok: false, codigo: "qr", error: "Desde tu celular se checa con el código de la pantalla del negocio." };
      const ops = situacion(x.persona).opciones; if (!ops.includes(a.p_accion)) return { ok: false, codigo: "accion", error: "Eso ya no aplica.", turno: turnoDe(x.persona) };
      const ult = D.checadas.filter((c) => c.persona === x.persona).pop(); if (ult && Date.now() - new Date(ult.instante) < 15000) return { ok: false, codigo: "reciente", error: "Acabas de checar. Espera unos segundos." };
      const instante = new Date().toISOString(), foto = /^data:image\/jpeg;base64,/.test(a.p_foto || "");
      D.checadas.push({ persona: x.persona, tipo: ["entrada", "comida_regreso"].includes(a.p_accion) ? "entrada" : "salida", momento: a.p_accion, instante, origen: "terminal", foto }); x.checada = D.checadas.length - 1;
      return { ok: true, accion: a.p_accion, instante, sinFoto: !foto, turno: turnoDe(x.persona) }; },
    nuvoor_pin_deshace: (a) => { const x = pase(a.p_pase, a.p_aparato); if (!x || x.checada == null) return { ok: false, error: "Ya no se puede deshacer." }; D.checadas.splice(x.checada, 1); x.checada = null; return { ok: true }; },
    nuvoor_pin_atrasadas: () => ({ ok: true, hechas: [], rechazadas: [] }),
    nuvoor_pin_guarda: (a) => { const x = a.p_pase ? pase(a.p_pase, a.p_aparato) : null, propio = (x && x.persona === a.p_persona) || (!a.p_pase && modo() === "propio" && a.p_persona === D.yo.id && !D.pines[a.p_persona]);
      if (a.p_pase && !propio) return { ok: false, codigo: "pase", error: "Pasó mucho tiempo. Pon tu PIN otra vez." };
      if (!propio && !gerencia()) throw new Error("Esto sólo lo hace gerencia. Pon un PIN de gerencia.");
      if (!/^[0-9]{4}$/.test(a.p_pin || "")) return { ok: false, codigo: "largo", error: "El PIN lleva 4 números." };
      if (debil(a.p_pin)) return { ok: false, codigo: "debil", error: "Ese PIN es muy fácil de adivinar. Elige otro." };
      if (Object.entries(D.pines).some(([u, p]) => u !== a.p_persona && p === a.p_pin)) return { ok: false, codigo: "ocupado", error: "Ese PIN no se puede usar. Elige otro." };
      D.pines[a.p_persona] = a.p_pin; const m = D.miembros.find((y) => y.usuario_id === a.p_persona); if (m) m.con_pin = true; return { ok: true }; },
    nuvoor_pin_quita: (a) => { if (!gerencia()) throw new Error("Esto sólo lo hace gerencia. Pon un PIN de gerencia.");
      if (a.p_persona === "u-dueno") return { ok: false, codigo: "ultimo", error: "Es el único PIN de gerencia. Cámbialo por otro en lugar de quitarlo." };
      D.pines[a.p_persona] = null; const m = D.miembros.find((y) => y.usuario_id === a.p_persona); if (m) m.con_pin = false; return { ok: true }; },
    nuvoor_pin_equipo: () => { if (!gerencia()) throw new Error("Esto sólo lo hace gerencia."); return { ok: true, largo: 4, sinCamara: "revisar", personas: activos().map((p) => ({ ...p, noCheca: false, estado: D.pines[p.persona] ? "listo" : "sin", con: [] })), intentos: 0 }; },
    nuvoor_pin_libre: () => { let p; do { p = String(Math.floor(1000 + Math.random() * 9000)); } while (debil(p) || Object.values(D.pines).includes(p)); return { ok: true, pin: p }; },
    nuvoor_pin_ajustes: () => ({ ok: true }),
    nuvoor_pin_terminal: (a) => { if (!gerencia()) throw new Error("Esto sólo lo hace gerencia. Pon un PIN de gerencia."); if (!a.p_terminal || a.p_terminal.length < 32) throw new Error("Identificador inválido.");
      D.checadores = D.checadores.filter((c) => c.t !== a.p_terminal).concat([{ t: a.p_terminal, nombre: a.p_nombre || "Checador del negocio", activo: a.p_activo !== false }]); return { ok: true, terminal: a.p_activo !== false }; },
    /* el código para checar desde el celular (SQL 61 y 64), como lo ve el dueño */
    nuvoor_qr_config_leer: () => ({ ok: true, ...D.qr, ubicado: D.qr.lat != null, remotos: [] }),
    nuvoor_qr_config_guardar: (a) => { const d = a.p_datos || {}; if ("lat" in d) { D.qr.lat = Number(d.lat); D.qr.lng = Number(d.lng); } ["radio", "selfie", "activo"].forEach((k) => { if (k in d) D.qr[k] = k === "radio" ? Number(d[k]) : d[k] === true || d[k] === "true"; });
      if (D.qr.activo && D.qr.lat == null) throw new Error("Primero fija la ubicación del local desde este aparato."); return PIN_RPC.nuvoor_qr_config_leer(); },
    nuvoor_qr_home_office: () => true,
    nuvoor_qr_emitir: () => ({ token: "NQ1.demo." + Date.now().toString(36), nonce: id("nonce") }),
    nuvoor_qr_token_estado: () => ({ usado: false }),
    nuvoor_seguro_config: (a) => { if (a && a.p_datos) Object.assign(D.seguro, a.p_datos); return { ok: true, ...D.seguro }; },
    nuvoor_seguro_revisar: () => ({ ok: true, checadas: D.checadas.filter((c) => c.revisar).map((c, i) => ({ id: "rv-" + i, persona: c.persona, nombre: (activos().find((x) => x.persona === c.persona) || {}).nombre || "Sin nombre", instante: c.instante, tipo: c.tipo, momento: c.momento, origen: c.origen, motivos: ["sin_foto"], foto: false, testigo: false })), celulares: [], reclamos: [] }),
    nuvoor_seguro_verificar: () => ({ ok: true, total: D.checadas.length, ultimoSello: "a3f9c1d27b8e4f60" }),
    nuvoor_seguro_bitacora: () => [],
  };
  PIN_RPC.nuvoor_facturas_permitidas = () => ({ permitido: true });
  const PINDEMO = { auth: { getSession: async () => ({ data: { session: { access_token: "demo" } }, error: null }) }, rpc: (f, a) => new Promise((ok) => setTimeout(() => { try { ok(PIN_RPC[f] ? { data: PIN_RPC[f](a || {}), error: null } : { data: null, error: { code: "PGRST202", message: "Could not find the function " + f } }); } catch (e) { ok({ data: null, error: { code: "42501", message: e.message } }); } }, 60)) };

  /* ---------- menús (SQL 99): mismas reglas que la base ---------- */
  D.propios = [{ id: "a-1", dibujo: "avena", nombre: "Barra de amaranto con chocolate", grupo: "Cereales", porcion: "1 barra", gramos: 30, kcal: 128, prot: 3, carb: 22, grasa: 3.5, alergenos: [], fuente: "etiqueta", fuente_detalle: "Etiqueta del empaque", creado: hace(30) },
    { id: "a-2", dibujo: "tortilla", nombre: "Tortilla de nopal", grupo: "Cereales", porcion: "1 pieza", gramos: 30, kcal: 45, prot: 1.5, carb: 9, grasa: 0.4, alergenos: [], fuente: "tabla", fuente_detalle: "SMAE 4a. edición", creado: hace(30) }];
  D.platillos = [{ id: "q-1", nombre: "Enfrijoladas de pollo", porciones: 1, preparacion: "Calienta las tortillas, báñalas en frijol licuado, rellena con pollo deshebrado y cubre con jitomate, lechuga y pepino.",
      ingredientes: [{ ref: "c:tortilla", nombre: "Tortilla de maíz", g: 52 }, { ref: "c:frijol", nombre: "Frijoles negros cocidos", g: 86 }, { ref: "c:pollo", nombre: "Pechuga de pollo asada", g: 60 }, { ref: "c:jitomate", nombre: "Jitomate picado", g: 45 }, { ref: "c:ensalada", nombre: "Lechuga", g: 36 }, { ref: "u11205", nombre: "Pepino, con cáscara, crudo", g: 26 }], creado: hace(12) },
    { id: "q-2", nombre: "Avena con fruta", porciones: 1, preparacion: "Cuece la avena en leche, agrega la fresa picada y la almendra.",
      ingredientes: [{ ref: "c:avena", nombre: "Avena en hojuela", g: 40 }, { ref: "c:leche", nombre: "Leche descremada", g: 240 }, { ref: "c:fresa", nombre: "Fresas", g: 75 }, { ref: "c:almendra", nombre: "Almendras", g: 7 }], creado: hace(12) }];
  const it = (ref, nombre, g, cant) => ({ t: ref.startsWith("q:") ? "p" : "a", ref, nombre, g, cant: cant || "" });
  const DIA1 = [[it("q:q-2", "Avena con fruta", 362)], [it("c:manzana", "Manzana", 120, "1 pieza")], [it("q:q-1", "Enfrijoladas de pollo", 258), it("c:aguacate", "Aguacate", 30, "1/3 pieza")], [it("c:yogur", "Yogur natural", 125, "1/2 taza")], [it("c:huevo", "Huevo", 100, "2 piezas"), it("c:tortilla", "Tortilla de maíz", 52, "2 piezas"), it("c:espinaca", "Espinaca cocida", 90, "1/2 taza")]];
  const DIA2 = [[it("c:huevo", "Huevo", 100, "2 piezas"), it("c:tortilla", "Tortilla de maíz", 52, "2 piezas"), it("c:papaya", "Papaya", 140, "1 taza")], [it("c:almendra", "Almendras", 14, "10 piezas")], [it("c:salmon", "Salmón", 90), it("c:arroz", "Arroz cocido", 90, "1/2 taza"), it("c:brocoli", "Brócoli cocido", 92, "1 taza")], [it("c:platano", "Plátano", 60, "1/2 pieza")], [it("p:a-2", "Tortilla de nopal", 60, "2 piezas"), it("c:frijol", "Frijol negro cocido", 86, "1/2 taza")]];
  D.menus = [
    { id: "m-1", paciente_id: null, nombre: "Plantilla 1,600 kcal", kcal_meta: 1600, indicaciones: "", dias: [DIA1], alergias_vistas: [], version: 1, creado: hace(40), actualizado: hace(40) },
    { id: "m-2", paciente_id: null, nombre: "Plantilla 1,800 kcal · semana variada", kcal_meta: 1800, indicaciones: "", dias: [DIA1, DIA2, DIA1, DIA2, DIA1, DIA2, DIA1], alergias_vistas: [], version: 3, creado: hace(60), actualizado: hace(10) },
    { id: "m-3", paciente_id: "x-0", nombre: "Menú de Mariana · 1,500 kcal", kcal_meta: 1500, indicaciones: "Toma 2 litros de agua al día. Cena antes de las 9.", dias: [JSON.parse(JSON.stringify(DIA1)).map((t, i) => i === 0 ? [it("c:huevo", "Huevo", 100, "2 piezas"), it("c:tortilla", "Tortilla de maíz", 52, "2 piezas")] : t)], alergias_vistas: [{ clave: "nueces", nombre: "Nueces y almendras" }], version: 2, creado: hace(30), actualizado: hace(30) }];
  const alergenosDe = (ref, nombre) => {
    const A = window.HFAlergenos, C = window.HFCatalogo; let g = A.porNombre(nombre);
    if (ref.startsWith("p:")) { const a = D.propios.find((x) => "p:" + x.id === ref); if (!a) throw new Error("Ese alimento no es de este consultorio."); return { al: g.concat(a.alergenos, A.porNombre(a.nombre)), nombres: [a.nombre] }; }
    const c = C && C.de(ref); return { al: g.concat(c ? c.alergenos : []), nombres: [] };
  };
  const choquesDe = (pid, dias) => {
    if (!pid) return []; const al = D.alergias.filter((a) => a.paciente_id === pid && a.tipo === "alimento" && !a.retirada_en), out = [];
    dias.forEach((d) => d.forEach((tm) => tm.forEach((x) => {
      let r;
      if (x.t === "p") { const q = D.platillos.find((y) => "q:" + y.id === x.ref); if (!q) throw new Error("Ese platillo no es de este consultorio.");
        r = { al: window.HFAlergenos.porNombre(q.nombre).concat(window.HFAlergenos.porNombre(q.preparacion || "")), nombres: [q.nombre, q.preparacion || ""] }; q.ingredientes.forEach((i) => { const z = alergenosDe(i.ref, i.nombre); r.al = r.al.concat(z.al); r.nombres.push(i.nombre, ...z.nombres); });
      } else r = alergenosDe(x.ref, x.nombre);
      window.HFAlergenos.choca({ nombre: x.nombre, alergenos: r.al, nombres: r.nombres }, al).forEach((a) => { if (!out.some((o) => o.item === x.nombre && o.alergia === a.nombre)) out.push({ item: x.nombre, alergia: a.nombre }); });
    })));
    return out;
  };
  const veNut = () => veArea("nutricion"), deNut = () => deArea("nutricion");
  const sinNut = () => { throw new Error("Los menús los ve el nutriólogo del consultorio."); };

  /* ---------- cobros, clases y membresías de ejemplo (etapa 4) ---------- */
  D.folio = 0; D.cobros = []; D.clases = []; D.reservas = []; D.planes = []; D.membresias = [];
  D.liga = { cuenta_id: "demo", negocio_id: "crm-demo", encendida: true, ligada_en: new Date(Date.now() - 864e5 * 9).toISOString(), desligada_en: null };
  D.negociosCrm = [{ id: "crm-demo", nombre: "Centro Raíz (Nuvoor CRM)" }];
  const cobraDemo = (c, minutos) => { D.folio++; const total = c.conceptos.reduce((s, x) => s + x.cant * x.precio, 0), iva = c.conceptos.reduce((s, x) => s + ((x.iva || "16") === "16" ? Math.round((x.cant * x.precio - x.cant * x.precio / 1.16) * 100) / 100 : 0), 0);
    const r = { id: id("k"), folio: D.folio, paciente_id: c.paciente_id || null, cita_id: c.cita_id || null, membresia_id: c.membresia_id || null, profesional_id: c.profesional_id || null, conceptos: c.conceptos, total, iva, metodo: c.metodo,
      recibido: c.metodo === "efectivo" ? (c.recibido || total) : total, cambio: c.metodo === "efectivo" ? (c.recibido || total) - total : 0, referencia: c.referencia || "", estado: "pagado", motivo_cancela: "", cancelado_en: null,
      creado: minutos == null ? new Date().toISOString() : iso(H, minutos), creado_por: c.creado_por || D.yo.id };
    D.cobros.push(r); return r; };
  D.citas.filter((c) => c.estado === "atendida" && c.inicia.slice(0, 10) >= iso(H, 0).slice(0, 10)).forEach((c, i) => { const sv = D.servicios.find((x) => x.id === c.servicio_id);
    cobraDemo({ paciente_id: c.paciente_id, cita_id: c.id, profesional_id: c.profesional_id, conceptos: [{ concepto: sv.nombre, cant: 1, precio: c.precio, iva: "exento" }], metodo: ["efectivo", "tarjeta", "transferencia", "tarjeta"][i % 4], recibido: i % 4 === 0 ? 700 : 0, referencia: i % 4 === 1 ? "004512" : "", creado_por: "u-recepcion" }, (new Date(c.termina).getTime() - new Date(iso(H, 0)).getTime()) / 6e4 + 3); });
  D.equipo.push({ id: "p-vale", nombre: "Vale Ríos", especialidad: "Coach de funcional", area: "", cargo: "coach", color: "#79CCE0", usuario_id: null, activo: true, da_consultas: false, da_clases: true });
  [["Pilates reformer", "p-dani", [1, 3, 5], "07:00", 50, 8, "Sala 1"], ["Pilates reformer", "p-dani", [2, 4], "19:00", 50, 8, "Sala 1"], ["Funcional", "p-vale", [1, 3, 5], "19:30", 45, 14, "Sala 2"], ["Yoga suave", "p-dani", [6], "09:00", 60, 12, "Sala 1"]]
    .forEach(([nombre, coach, dias, hora, minutos, cupo, sala]) => dias.forEach((dia) => D.clases.push({ id: id("cl"), nombre, coach_id: coach, dia, hora, minutos, cupo, sala, activo: true })));
  D.planes.push({ id: "pl-1", nombre: "4 clases al mes", precio: 650, dias: 30, clases: 4, activo: true }, { id: "pl-2", nombre: "8 clases al mes", precio: 1150, dias: 30, clases: 8, activo: true }, { id: "pl-3", nombre: "Ilimitado mensual", precio: 1690, dias: 30, clases: null, activo: true });
  const venDemo = (pid, plan, hace) => { const p = D.planes.find((x) => x.id === plan), ini = suma(H, -hace); const m = { id: id("mb"), paciente_id: pid, plan_id: plan, nombre: p.nombre, precio: p.precio, inicia: ini, vence: suma(ini, p.dias - 1), clases_total: p.clases, estado: "activa", creado: iso(ini, 600) }; D.membresias.push(m); return m; };
  [venDemo("x-7", "pl-2", 6), venDemo("x-3", "pl-3", 12), venDemo("x-11", "pl-1", 20), venDemo("x-1", "pl-2", 2)];
  { const lun = suma(H, -((new Date(H + "T12:00:00Z").getUTCDay() + 6) % 7)), pers = ["x-7", "x-3", "x-11", "x-1", "x-5", "x-8", "x-12", "x-9", "x-2", "x-6"];
    for (let i = 0; i < 7; i++) { const d = suma(lun, i), dw = new Date(d + "T12:00:00Z").getUTCDay();
      D.clases.filter((c) => c.dia === dw).forEach((c, j) => { const n = Math.min(c.cupo, (c.nombre === "Funcional" ? 9 : c.cupo - 1 - (i % 3)) + (c.hora === "07:00" && i === 2 ? 1 : 0));
        for (let k = 0; k < n; k++) { const pid = pers[(k + i + j) % pers.length], m = D.membresias.find((x) => x.paciente_id === pid && d >= x.inicia && d <= x.vence);
          if (D.reservas.some((r) => r.clase_id === c.id && r.fecha === d && r.paciente_id === pid)) continue;
          if (m && m.clases_total != null && D.reservas.filter((r) => r.membresia_id === m.id && r.estado !== "cancelada").length >= m.clases_total) continue;
          D.reservas.push({ id: id("rs"), clase_id: c.id, fecha: d, paciente_id: pid, membresia_id: m ? m.id : null, estado: d < H ? (k % 6 === 5 ? "falto" : "asistio") : "reservada", origen: k === 2 ? "crm" : "nuvoor" }); } }); } }
  cobraDemo({ paciente_id: "x-1", membresia_id: D.membresias[3].id, conceptos: [{ concepto: "Membresía · 8 clases al mes", cant: 1, precio: 1150, iva: "16" }], metodo: "transferencia", referencia: "SPEI 88213", creado_por: "u-recepcion" }, 545);
  const veCajaD = () => rol() === "admin" || quien === "recepcion";
  /* ---------- factura de un cobro (SQL 104): mismas reglas que la base ---------- */
  D.clavesSat = {}; D.cobrosFiscal = {}; D.facturas = {};
  const llaveConcepto = (t) => String(t || "").trim().replace(/\s+/g, " ").toLowerCase().slice(0, 120);
  const facturado = (cid) => !!(D.facturas[cid] && D.facturas[cid].estado !== "cancelada");
  const docFiscal = (cid) => { const k = D.cobros.find((x) => x.id === cid); if (!k) return null; const g = D.cobrosFiscal[cid] || []; let falta = 0, suma = 0;
    const conceptos = k.conceptos.map((x, i) => { const clave = (g[i] && g[i].clave) || x.clave || "", imp = Math.round(x.cant * x.precio * 100) / 100; if (!clave) falta++; suma += imp;
      return { descripcion: x.concepto.trim(), cantidad: x.cant, importe: imp, iva: x.iva || "16", clave, unidad: (g[i] && g[i].unidad) || x.unidad || "E48" }; });
    return { id: k.id, folio: k.folio, estado: k.estado, metodo: k.metodo, total: k.total, recibido: k.recibido, cancelada: k.estado === "cancelado", faltan_claves: falta,
      cfdi: { version: 1, forma: { efectivo: "01", transferencia: "03", tarjeta: "04" }[k.metodo], total: Math.round(suma * 100) / 100, conceptos } }; };
  const usadasD = (m) => D.reservas.filter((r) => r.membresia_id === m.id && r.estado !== "cancelada").length;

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
        modo: D.negocio ? D.negocio.modo : "consultas", areas: D.negocio ? D.negocio.areas : ["nutricion"], bloqueo_minutos: D.negocio ? D.negocio.bloqueo_minutos : 5, con_pin: !!D.pines[D.yo.id] });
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
    /* ---------- PIN único (SQL 100) y turno de Health (SQL 103): mismas respuestas que la base ---------- */
    cliente() { return PINDEMO; },
    async pinEntra(aparato, pin) { return espera(PIN_RPC.nuvoor_pin_entra({ p_aparato: aparato, p_pin: pin })); },
    async pinGuarda(aparato, persona, pin, pase) { return espera(PIN_RPC.nuvoor_pin_guarda({ p_aparato: aparato, p_persona: persona, p_pin: pin, p_pase: pase || null })); },
    async pinQuita(aparato, persona) { return espera(PIN_RPC.nuvoor_pin_quita({ p_aparato: aparato, p_persona: persona })); },
    async checadorRegistra(terminal, nombre) { if (rol() !== "admin") throw new Error("Sólo el dueño del consultorio registra un checador."); D.checadores = D.checadores.filter((c) => c.t !== terminal).concat([{ t: terminal, nombre, activo: true }]); return espera({ ok: true }); },
    async checadorQuita(terminal) { if (rol() !== "admin") throw new Error("Sólo el dueño del consultorio quita un checador."); D.checadores.forEach((c) => { if (c.t === terminal) c.activo = false; }); return espera(); },
    async checadores() { if (rol() !== "admin") throw new Error("Sólo el dueño ve los checadores."); return espera(D.checadores.map((c) => ({ nombre: c.nombre, activo: c.activo }))); },
    async turno() { return espera(turnoDe(D.yo.id)); },
    async turnosHoy() { if (rol() !== "admin") throw new Error("Sólo el dueño ve el turno de todo el equipo."); return espera(D.equipo.filter((p) => p.activo && p.usuario_id).map((p) => ({ profesional_id: p.id, usuario_id: p.usuario_id, ...turnoDe(p.usuario_id) }))); },
    async areasQueVeo(pid) { return espera(D.areas.filter((a) => a.paciente_id === pid && veArea(a.area)).map((a) => a.area)); },
    async expediente(pid, area) {
      if (!veArea(area)) sinAcceso();
      D.accesos.push({ paciente_id: pid, area, usuario_id: D.yo.id, accion: "abrir", creado: new Date().toISOString() });
      return espera({ notas: D.notas.filter((n) => n.paciente_id === pid && n.area === area && (!n.privada || n.autor === D.yo.id)).sort((a, b) => a.creado < b.creado ? -1 : 1),
        archivos: D.archivos.filter((f) => f.paciente_id === pid && f.area === area), accesos: D.accesos.filter((x) => x.paciente_id === pid && x.area === area).slice(-20).reverse().map((x) => ({ accion: x.accion, creado: x.creado, quien: nombreDe(x.usuario_id) })),
        alergias: D.alergias.filter((a) => a.paciente_id === pid && !a.retirada_en) });
    },
    async alergias(pid) { if (!veExp()) return espera([]); return espera(D.alergias.filter((a) => a.paciente_id === pid && !a.retirada_en)); },
    async medicamentos() { return espera(MEDS); },
    async escribeNota(n) {
      const pac = D.pacientes.find((p) => p.id === n.paciente_id);
      if (!deArea(n.area)) throw new Error("Sólo el profesional de esa área escribe en ella.");
      if (n.tipo !== "correccion" && !pac.consentimiento_en) throw new Error("Falta registrar el consentimiento del paciente antes de escribir en su expediente.");
      if (!D.areas.some((a) => a.paciente_id === n.paciente_id && a.area === n.area)) throw new Error("El paciente todavía no está en esa área. Agrégalo primero.");
      if (n.privada && n.area !== "psicologia") throw new Error("Sólo psicología tiene notas privadas.");
      if (n.tipo === "receta") {
        const meds = (n.cuerpo && n.cuerpo.medicamentos) || []; if (!meds.length) throw new Error("La receta no lleva medicamentos.");
        const al = D.alergias.filter((a) => a.paciente_id === n.paciente_id && a.tipo === "medicamento" && !a.retirada_en);
        const choca = [...new Set(meds.flatMap((m) => chocaCon(m, al).map((a) => a.nombre)))];
        if (choca.length) throw new Error("No se guardó: el paciente es alérgico a " + choca.join(", ") + ".");
      }
      const nid = id("n"); D.notas.push({ id: nid, paciente_id: n.paciente_id, area: n.area, tipo: n.tipo, cuerpo: n.cuerpo, privada: !!n.privada, corrige_a: n.corrige_a || null, cita_id: n.cita_id || null, creado: new Date().toISOString(), autor: D.yo.id, autor_nombre: D.yo.nombre });
      D.accesos.push({ paciente_id: n.paciente_id, area: n.area, usuario_id: D.yo.id, accion: "escribir", creado: new Date().toISOString() });
      return espera(nid);
    },
    async agregaAlergia(pid, a) { if (!veExp()) sinAcceso(); if (D.alergias.some((x) => x.paciente_id === pid && x.tipo === a.tipo && x.clave === a.clave && !x.retirada_en)) throw new Error("Esa alergia ya está registrada."); D.alergias.push({ id: id("al"), paciente_id: pid, ...a, creado: new Date().toISOString() }); return espera(); },
    async retiraAlergia(aid, motivo) { if (!motivo || motivo.trim().length < 3) throw new Error("Para quitar una alergia escribe el motivo."); Object.assign(D.alergias.find((x) => x.id === aid), { retirada_en: new Date().toISOString(), motivo_retiro: motivo, retirada_por: D.yo.id }); return espera(); },
    async registra(pid, area, accion) { if (!veArea(area)) sinAcceso(); D.accesos.push({ paciente_id: pid, area, usuario_id: D.yo.id, accion, creado: new Date().toISOString() }); return espera(true); },
    async subeArchivo(pid, area, archivo) {
      if (!deArea(area)) throw new Error("Sólo el profesional de esa área sube archivos.");
      if (!/^(application\/pdf|image\/(jpeg|png|webp))$/.test(archivo.type)) throw new Error("Sube un PDF o una foto (JPG, PNG o WebP).");
      if (archivo.size > 10485760) throw new Error("El archivo pesa más de 10 MB.");
      const fid = id("f"); D.archivos.unshift({ id: fid, paciente_id: pid, area, nombre: archivo.name.slice(0, 120), tipo: archivo.type, bytes: archivo.size, ruta: URL.createObjectURL(archivo), creado: new Date().toISOString() }); return espera(fid);
    },
    async abreArchivo(pid, area, ruta) { await this.registra(pid, area, "archivo"); return ruta === "demo" ? null : ruta; },
    async menus(pid) { if (!veNut()) return espera([]); return espera(D.menus.filter((m) => !m.archivado_en && (pid ? m.paciente_id === pid : !m.paciente_id)).sort((a, b) => a.actualizado < b.actualizado ? 1 : -1)); },
    async guardaMenu(m) {
      if (!deNut()) throw new Error("Sólo el nutriólogo escribe menús.");
      const pid = m.id ? D.menus.find((x) => x.id === m.id).paciente_id : m.paciente_id || null;
      if (pid) { const p = D.pacientes.find((x) => x.id === pid); if (!p.consentimiento_en) throw new Error("Falta registrar el consentimiento del paciente antes de escribir en su expediente.");
        const c = choquesDe(pid, m.dias); if (c.length) { const e = new Error("No se guardó: el paciente es alérgico a algo del menú: " + c.map((x) => x.item + " (" + x.alergia + ")").join(", ") + "."); e.hint = "ALERGIA"; throw e; }
        D.accesos.push({ paciente_id: pid, area: "nutricion", usuario_id: D.yo.id, accion: "escribir", creado: new Date().toISOString() }); }
      const vistas = pid ? D.alergias.filter((a) => a.paciente_id === pid && a.tipo === "alimento" && !a.retirada_en).map((a) => ({ clave: a.clave, nombre: a.nombre })) : [];
      if (m.id) { const x = D.menus.find((y) => y.id === m.id); Object.assign(x, { nombre: m.nombre, kcal_meta: m.kcal_meta, indicaciones: m.indicaciones || "", dias: m.dias, alergias_vistas: vistas, version: x.version + 1, actualizado: new Date().toISOString() }); return espera({ id: x.id, version: x.version }); }
      const nid = id("m"); D.menus.push({ id: nid, paciente_id: pid, nombre: m.nombre, kcal_meta: m.kcal_meta, indicaciones: m.indicaciones || "", dias: m.dias, alergias_vistas: vistas, version: 1, creado: new Date().toISOString(), actualizado: new Date().toISOString() });
      return espera({ id: nid, version: 1 });
    },
    async archivaMenu(mid) { if (!deNut()) sinNut(); D.menus.find((m) => m.id === mid).archivado_en = new Date().toISOString(); return espera(); },
    async pruebaMenu(pid, dias) { if (!veNut()) sinNut(); return espera(choquesDe(pid, dias)); },
    async revisaMenu(mid) {
      const m = D.menus.find((x) => x.id === mid); if (!m || !veNut()) sinNut();
      const c = choquesDe(m.paciente_id, m.dias), al = m.paciente_id ? D.alergias.filter((a) => a.paciente_id === m.paciente_id && a.tipo === "alimento" && !a.retirada_en).map((a) => ({ clave: a.clave, nombre: a.nombre })) : [];
      if (c.length) return espera({ ok: false, choques: c, alergias: al });
      if (m.paciente_id) D.accesos.push({ paciente_id: m.paciente_id, area: "nutricion", usuario_id: D.yo.id, accion: "imprimir", creado: new Date().toISOString() });
      const qs = new Set(m.dias.flat(2).filter((x) => x.t === "p").map((x) => x.ref.slice(2)));
      return espera({ ok: true, choques: [], alergias: al, revisado: new Date().toISOString(), menu: m, platillos: D.platillos.filter((q) => qs.has(q.id)) });
    },
    async alimentosPropios() { if (!veNut()) return espera([]); return espera(D.propios.filter((a) => !a.retirado_en)); },
    async altaAlimento(a) { if (!deNut()) sinNut(); const x = { ...a, id: id("a"), alergenos: [...new Set((a.alergenos || []).concat(window.HFAlergenos.porNombre(a.nombre)))], creado: new Date().toISOString() }; D.propios.push(x); return espera(x); },
    async platillos() { if (!veNut()) return espera([]); return espera(D.platillos.filter((q) => !q.retirado_en)); },
    async guardaPlatillo(q) { if (!deNut()) sinNut(); if (!q.ingredientes || !q.ingredientes.length) throw new Error("Un platillo lleva de 1 a 40 ingredientes.");
      if (q.id) { Object.assign(D.platillos.find((x) => x.id === q.id), q); return espera(D.platillos.find((x) => x.id === q.id)); }
      const x = { ...q, id: id("q"), creado: new Date().toISOString() }; D.platillos.push(x); return espera(x); },
    /* ---------- cobros, clases y membresías (SQL 101) ---------- */
    async cobros(desde, hasta) { const a = new Date(desde + "T00:00:00-06:00").toISOString(), b = new Date(hasta + "T00:00:00-06:00").toISOString(), mias = yoProf().map((p) => p.id);
      return espera(D.cobros.filter((c) => c.creado >= a && c.creado < b && (veCajaD() || c.creado_por === D.yo.id || mias.includes(c.profesional_id))).sort((x, y) => y.folio - x.folio)); },
    async cobra(c) {
      if (!c.conceptos || !c.conceptos.length) throw new Error("Un cobro lleva conceptos.");
      if (/\d{13,}/.test(c.referencia || "")) throw new Error("No escribas el número de la tarjeta. Basta con el folio del voucher o de la transferencia.");
      const cita = c.cita_id ? D.citas.find((x) => x.id === c.cita_id) : null, m = c.membresia_id ? D.membresias.find((x) => x.id === c.membresia_id) : null;
      const r = cobraDemo({ ...c, paciente_id: (cita && cita.paciente_id) || (m && m.paciente_id) || c.paciente_id, profesional_id: cita ? cita.profesional_id : null }, null);
      if (r.metodo === "efectivo" && r.recibido < r.total) { D.cobros.pop(); D.folio--; throw new Error("Lo recibido no cubre el total."); }
      return espera({ id: r.id, folio: r.folio, total: r.total, cambio: r.cambio }); },
    async cancelaCobro(cid, motivo) { const c = D.cobros.find((x) => x.id === cid);
      if (c.estado === "cancelado") throw new Error("Ese cobro ya está cancelado."); if (facturado(cid)) throw new Error("Este cobro tiene factura. Primero cancela la factura y luego el cobro."); if (!motivo || motivo.trim().length < 5) throw new Error("Escribe por qué se cancela.");
      if (rol() !== "admin" && !(c.creado_por === D.yo.id && c.creado.slice(0, 10) === new Date().toISOString().slice(0, 10))) throw new Error("Sólo el dueño cancela un cobro de otro día.");
      Object.assign(c, { estado: "cancelado", motivo_cancela: motivo.trim(), cancelado_en: new Date().toISOString() }); return espera(); },
    async recibo(cid) { const c = D.cobros.find((x) => x.id === cid); if (!c) return espera(null); const p = D.pacientes.find((x) => x.id === c.paciente_id), pr = D.equipo.find((x) => x.id === c.profesional_id);
      return espera({ negocio: "Centro Raíz · Salud y Movimiento", folio: c.folio, fecha: c.creado, para: p ? p.nombre : "Público en general", atendio: pr ? pr.nombre : "", conceptos: c.conceptos.map((x) => ({ concepto: x.concepto, cant: x.cant, precio: x.precio, iva: x.iva || "16" })), total: c.total, iva: c.iva, metodo: c.metodo, recibido: c.recibido, cambio: c.cambio, referencia: c.referencia, estado: c.estado, motivo_cancela: c.motivo_cancela, cancelado_en: c.cancelado_en }); },
    async corte(dia) { if (!veCajaD()) throw new Error("El corte lo ven el dueño y recepción."); const a = new Date(dia + "T00:00:00-06:00").toISOString(), b = new Date(suma(dia, 1) + "T00:00:00-06:00").toISOString(), L = D.cobros.filter((c) => c.creado >= a && c.creado < b), V = L.filter((c) => c.estado === "pagado"), s = (m) => V.filter((c) => !m || c.metodo === m).reduce((t, c) => t + c.total, 0);
      return espera({ dia, cobros: V.length, cancelados: L.length - V.length, total: s(), efectivo: s("efectivo"), tarjeta: s("tarjeta"), transferencia: s("transferencia") }); },
    async clases() { return espera(D.clases); },
    async guardaClase(c) { if (rol() !== "admin") throw new Error("Sólo el dueño cambia las clases."); if (!D.equipo.some((p) => p.id === c.coach_id && p.da_clases && p.activo)) throw new Error("Elige a alguien del equipo que dé clases.");
      if (c.id) Object.assign(D.clases.find((x) => x.id === c.id), c); else D.clases.push({ ...c, id: id("cl") }); return espera(); },
    async reservas(desde, hasta) { return espera(D.reservas.filter((r) => r.fecha >= desde && r.fecha < hasta)); },
    async reserva(r) { const c = D.clases.find((x) => x.id === r.clase_id), hoyD = H;
      if (new Date(r.fecha + "T12:00:00Z").getUTCDay() !== c.dia) throw new Error("Esa clase no es ese día."); if (r.fecha < hoyD) throw new Error("No se reserva una clase que ya pasó.");
      if (D.reservas.some((x) => x.clase_id === r.clase_id && x.fecha === r.fecha && x.paciente_id === r.paciente_id && x.estado !== "cancelada")) throw new Error("Esa persona ya reservó esta clase.");
      if (D.reservas.filter((x) => x.clase_id === r.clase_id && x.fecha === r.fecha && x.estado !== "cancelada").length >= c.cupo) throw new Error("La clase ya está llena.");
      if (r.membresia_id) { const m = D.membresias.find((x) => x.id === r.membresia_id); if (m.clases_total != null && usadasD(m) >= m.clases_total) throw new Error("A esa membresía ya no le quedan clases."); }
      const nid = id("rs"); D.reservas.push({ id: nid, ...r, estado: "reservada", origen: "nuvoor" }); return espera(nid); },
    async estadoReserva(rid, estado) { const r = D.reservas.find((x) => x.id === rid); if (r.estado === "cancelada") throw new Error("Esa reserva ya está cancelada."); if (["asistio", "falto"].includes(estado) && r.fecha > H) throw new Error("La asistencia se marca el día de la clase."); r.estado = estado; return espera(); },
    async planes() { return espera(D.planes); },
    async cobroClaves(cid) { if (!veCajaD()) throw new Error("Sólo el dueño o recepción facturan."); const k = D.cobros.find((x) => x.id === cid); if (!k) throw new Error("No encuentro ese cobro."); const g = D.cobrosFiscal[cid] || [];
      return espera({ estado: k.estado, facturado: facturado(cid), conceptos: k.conceptos.map((x, i) => { const s = D.clavesSat[llaveConcepto(x.concepto)];
        return { concepto: x.concepto, clave: (g[i] && g[i].clave) || x.clave || (s ? s.clave : ""), unidad: (g[i] && g[i].unidad) || x.unidad || (s ? s.unidad : "E48"), recordada: !g[i] && !x.clave && !!s }; }) }); },
    async ponClaves(cid, lista) { if (!veCajaD()) throw new Error("Sólo el dueño o recepción facturan."); const k = D.cobros.find((x) => x.id === cid); if (!k) throw new Error("No encuentro ese cobro.");
      if (k.estado !== "pagado") throw new Error("Ese cobro está cancelado."); if (facturado(cid)) throw new Error("Ese cobro ya tiene factura: sus claves ya no se cambian.");
      if (!Array.isArray(lista) || lista.length !== k.conceptos.length) throw new Error("Pon una clave por cada concepto.");
      const L = lista.map((c) => { const clave = String(c.clave || "").trim(), unidad = c.unidad || "E48"; if (!/^\d{8}$/.test(clave)) throw new Error("La clave SAT lleva 8 números."); if (!["E48", "H87", "ACT"].includes(unidad)) throw new Error("Unidad no válida."); return { clave, unidad }; });
      D.cobrosFiscal[cid] = L; k.conceptos.forEach((x, i) => { D.clavesSat[llaveConcepto(x.concepto)] = L[i]; }); return this.cobroClaves(cid); },
    _fiscal: { doc: docFiscal, facturas: D.facturas, puede: () => veCajaD() },
    async guardaPlan(p) { if (rol() !== "admin") throw new Error("Sólo el dueño cambia los planes."); if (p.id) Object.assign(D.planes.find((x) => x.id === p.id), p); else D.planes.push({ ...p, id: id("pl") }); return espera(); },
    async membresias() { return espera(D.membresias.map((m) => ({ ...m, usadas: usadasD(m) }))); },
    async vendeMembresia(m) { const p = D.planes.find((x) => x.id === m.plan_id); if (!p || !p.activo) throw new Error("Ese plan no está disponible.");
      const x = { id: id("mb"), paciente_id: m.paciente_id, plan_id: p.id, nombre: p.nombre, precio: p.precio, inicia: m.inicia, vence: suma(m.inicia, p.dias - 1), clases_total: p.clases, estado: "activa", creado: new Date().toISOString() }; D.membresias.push(x); return espera({ id: x.id }); },
    /* ---------- la IA de Nuvoor CRM (SQL 102) ---------- */
    async crmLiga() { return espera(D.liga); },
    async crmMisNegocios() { return espera(rol() === "admin" ? D.negociosCrm : []); },
    async crmLigar(neg, on) { if (rol() !== "admin") throw new Error("Sólo el dueño del consultorio liga su Nuvoor CRM."); D.liga = { cuenta_id: "demo", negocio_id: neg, encendida: !!on, ligada_en: D.liga && !D.liga.desligada_en ? D.liga.ligada_en : new Date().toISOString(), desligada_en: null }; return espera(D.liga); },
    async crmDesliga() { if (rol() !== "admin") throw new Error("Sólo un dueño desliga."); if (D.liga) Object.assign(D.liga, { encendida: false, desligada_en: new Date().toISOString() }); return espera(); },
    async salir() { location.reload(); }
  };
})();
