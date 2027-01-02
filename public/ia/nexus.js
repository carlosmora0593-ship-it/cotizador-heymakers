/* Nexus · producto aparte, alojado y probado dentro de Nuvoor (22 dic 2026). Privado: sólo entran los
   correos que Carlos autoriza en Lab → Nexus privado y el equipo de Nuvoor (SQL 75).
   Usa el mismo Supabase que Nuvoor, pero sus propias tablas (nexus_*), para poder llevarlo aparte después.
   El nombre del agente sale de ajustes.js. Con ?demo=1 todo vive en memoria con datos de ejemplo.
   Versión completa (22 dic 2026, SQL 76 y función nuvoor-ia): bandeja real de WhatsApp, Messenger e Instagram,
   filtro de prospectos, IA con revisor, cotización con PDF y conexión con Meta desde Canales y plan. */
(function () {
  "use strict";
  const A = window.NEXUS_AJUSTES || { NOMBRE: "Nexus", PLANES: {}, PAQUETES: [], AVISO_PAQUETES: 0.9 };
  const R = window.NexusRespuestas;
  const MK = window.NuvoorMockups || null;   // mockups con foto real (SQL 180); si no cargó, queda el mockup dibujado
  const NOMBRE = A.NOMBRE || "Nuvoor CRM";
  // El producto se llama Nuvoor CRM; quien contesta es su asistente (Nuvoor IA, o el nombre que le ponga el negocio).
  const ASIS = A.ASISTENTE || "Nuvoor IA";
  // El ejemplo (?demo=1) sólo abre en una copia local o de pruebas: en app.nuvoor.mx Nexus es privado.
  const LOCAL = location.protocol === "file:" || /^(localhost|127\.0\.0\.1|qa\.invalid)$/.test(location.hostname);
  const DEMO = LOCAL && /[?&]demo=1\b/.test(location.search);
  const raiz = document.getElementById("nexus");
  const TIPOS = [
    ["producto", "Productos"], ["servicio", "Servicios"], ["paquete", "Paquetes"], ["fecha", "Fechas y sedes"],
    ["regla", "Reglas"], ["respuesta", "Respuestas frecuentes"], ["saludo", "Saludo del filtro"]];
  const NOMBRE_TIPO = Object.fromEntries(TIPOS);
  const CON_PRECIO = new Set(["producto", "servicio", "paquete"]);

  const S = { modo: "cargando", vista: "bandeja", negocios: [], negocio: null, base: [], uso: null,
              tipo: "todo", editando: null, msg: "", mal: false, chat: [], ocupado: false, usoDemo: 0,
              sub: "platicas", bandeja: null, filtro: "todas", red: "todas", equipo: null, falta78: false, personas: null, abierta: null, hilo: null, falta76: false,
              borrador: "", cotizando: false, cot: {}, notasCot: "", canales: null, meta: null, enviando: false,
              ajuste: "canales", horario: null, resumen: null, dias: 30, medidor: null, falta79: false,
              personalidad: null, falta81: false, pruebaTono: null, embudo: null, falta82: false, ficha: null, renombrando: false,
              pedidos: null, falta84: false, cobro: null, pago: null, supervisor: null, falta85: false, diasSup: 1, pasos: null,
              sonido: (() => { try { return localStorage.getItem("nuvoor-ia-sonido") !== "no"; } catch (e) { return true; } })() };
  // Por qué contestó la IA (SQL 79).
  const MOTIVO = { fuera_horario: "fuera de horario", sin_respuesta: "nadie contestó a tiempo", nadie_hoy: "nadie trabaja hoy" };
  // Pedidos (SQL 84).
  const ESTADOS_PED = { por_producir: "Por producir", en_produccion: "En producción", listo: "Listo", entregado: "Entregado" };
  const COLOR_PED = { por_producir: "#4458a4", en_produccion: "#c77700", listo: "#0b8fa8", entregado: "#1f9d6b" };
  // Archivos (SQL 83): clases de mensaje que traen archivo.
  const ARCHIVO = new Set(["imagen", "documento", "audio", "video", "sticker"]);
  const QUE_ARCHIVO = { imagen: "Foto", documento: "Documento", audio: "Audio", video: "Video", sticker: "Sticker", mockup: "Mockup" };
  // Mockup con logo: productos dibujados aquí mismo (sin imágenes de terceros) y colores de la prenda.
  const PRODUCTOS = { playera: "Playera", taza: "Taza", gorra: "Gorra", tarjeta: "Tarjeta", lona: "Lona" };
  const COLORES = { "#ffffff": "Blanco", "#1d1f27": "Negro", "#9aa0ad": "Gris", "#1f2d5c": "Azul marino", "#b3261e": "Rojo" };
  // Embudo (SQL 82): etapas fijas; el dueño puede cambiarles el nombre.
  const ETAPAS = ["nuevo", "cotizado", "negociacion", "ganado", "perdido"];
  const ETAPA_NOMBRE = { nuevo: "Nuevo", cotizado: "Cotizado", negociacion: "Negociación", ganado: "Ganado", perdido: "Perdido" };
  const ETAPA_COLOR = { nuevo: "#4458a4", cotizado: "#3f8fd0", negociacion: "#c77700", ganado: "#1f9d6b", perdido: "#6b7290" };
  // Personalidad (SQL 81): estilos base y sus barras [formalidad, humor, largo, iniciativa].
  const TONOS = {
    cercano: { nombre: "Cercano", desc: "Tutea, cálido y breve", v: { formalidad: 35, humor: 30, largo: 40, iniciativa: 60 } },
    formal: { nombre: "Formal", desc: "Habla de usted, sin bromas", v: { formalidad: 85, humor: 5, largo: 55, iniciativa: 40 } },
    divertido: { nombre: "Divertido", desc: "Bromea con buen gusto", v: { formalidad: 20, humor: 80, largo: 45, iniciativa: 70 } },
    propio: { nombre: "Como tú", desc: "Copia tu forma de escribir", v: { formalidad: 40, humor: 50, largo: 50, iniciativa: 60 } },
  };
  const BARRAS = [["formalidad", "Formalidad", "Relajado", "Formal"], ["humor", "Humor", "Serio", "Bromista"], ["largo", "Largo de respuesta", "Corto", "Detallado"], ["iniciativa", "Iniciativa para vender", "Sólo contesta", "Propone"]];
  const nivelTono = (n) => (n < 34 ? "bajo" : n < 67 ? "medio" : "alto");
  const tonoCompleto = (p) => { const e = p && TONOS[p.estilo] ? p.estilo : "cercano"; return Object.assign({ nombre: "", usa: "", nunca: "", pasa: "", ejemplos: "" }, TONOS[e].v, p || {}, { estilo: e }); };
  let demoTono = {};
  // Nombre que el negocio le pone a su asistente (SQL 88); sin nombre se llama como la app.
  const nombreIA = (p) => String((p && p.nombre) || "").replace(/\s+/g, " ").trim().slice(0, 40) || ASIS;
  // Vista previa sin IA: frases de ejemplo sin precios, para ver el tono al instante.
  const FRASES = {
    cercano: ["¡Hola!", "Sí hacemos tarjetas de presentación.", "Las hacemos en varios papeles, con acabado mate o brillante.", "¿Cuántas necesitas?", "Si quieres, te armo la cotización en PDF ahorita.",
      (n, y) => `Soy ${y}, el asistente automático de ${n}. Si prefieres hablar con alguien del equipo, te paso.`],
    formal: ["Buenas tardes.", "Con gusto le informo que sí elaboramos tarjetas de presentación.", "Contamos con distintos papeles y acabado mate o brillante.", "¿Cuántas piezas requiere?", "Si lo desea, le envío la cotización en PDF.",
      (n, y) => `Le atiende ${y}, el asistente automático de ${n}. Con gusto le comunico con alguien del equipo.`],
    divertido: ["¡Hola, hola!", "Claro que sí, las tarjetas son lo nuestro.", "Hay papeles para todos los gustos, mate o brillante: tú eliges el look.", "¿Cuántas te imprimimos?", "Dime y te mando la cotización volando.",
      (n, y) => `Soy ${y}, el asistente automático de ${n}, no una persona. Si quieres, te paso con alguien del equipo.`],
  };
  function muestraTono(p, pregunta) {
    const f = FRASES[p.estilo] || FRASES.cercano;
    const propio = p.estilo === "propio" && String(p.ejemplos || "").trim() ? String(p.ejemplos).trim().split(/\n+/)[0].slice(0, 160) : "";
    if (pregunta && /persona|humano|due[ñn]o|hablo con/i.test(pregunta)) return f[5](S.negocio ? S.negocio.nombre : "tu negocio", nombreIA(p));
    const partes = [];
    if (p.largo >= 34 && !propio) partes.push(f[0]);
    partes.push(propio || f[1]);
    if (p.largo >= 67) partes.push(f[2]);
    partes.push(f[3]);
    if (p.iniciativa >= 67) partes.push(f[4]);
    return partes.join(" ");
  }
  function vistaTono(p) {
    const n = S.negocio ? S.negocio.nombre : "tu negocio", f = FRASES[p.estilo] || FRASES.cercano;
    const ia = (t) => `<div class="burb ia"><small>${esc(nombreIA(p))} · asistente de ${esc(n)}</small>${esc(t)}</div>`;
    return `<div class="burb cli">Hola, ¿hacen tarjetas de presentación?</div>${ia(muestraTono(p, ""))}<div class="burb cli">¿Hablo con una persona?</div>${ia(f[5](n, nombreIA(p)))}`;
  }
  const DIAS = [["1", "Lunes"], ["2", "Martes"], ["3", "Miércoles"], ["4", "Jueves"], ["5", "Viernes"], ["6", "Sábado"], ["7", "Domingo"]];
  const RED = { whatsapp: ["WhatsApp", "WA", "#1f9d6b"], messenger: ["Messenger", "MS", "#2f6fe4"], instagram: ["Instagram", "IG", "#c2367a"], tiktok: ["TikTok", "TT", "#0a0e1a"] };
  // Íconos propios y genéricos (teléfono, globo, cámara, video): no usamos logotipos de otras marcas.
  const GLIFO = { whatsapp: "M8.5 4h2l1.5 4-2 1.3a10 10 0 0 0 4.7 4.7L16 12l4 1.5v2.2a2 2 0 0 1-2.1 2A14 14 0 0 1 6.3 6.1 2 2 0 0 1 8.5 4z",
    messenger: "M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 4v-4A2.5 2.5 0 0 1 4 13.5zM8 9h8M8 12h5",
    instagram: "M4 8.5A2.5 2.5 0 0 1 6.5 6H8l1.5-2h5L16 6h1.5A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5zM12 9.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
    tiktok: "M5 6.5A2.5 2.5 0 0 1 7.5 4h9A2.5 2.5 0 0 1 19 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 5 17.5zM10 9l5 3-5 3z" };
  const glifo = (red) => GLIFO[red] ? `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${GLIFO[red]}"/></svg>` : "?";
  const ETIQUETA = { nueva: "Nueva", solo_info: "Sólo info", prospecto: "Prospecto", cotizado: "Cotizado", cliente: "Cliente" };
  let sb = null;
  let ultimaVista = null;            // para animar la entrada sólo al cambiar de pantalla
  const vistos = new Set();          // mensajes ya pintados: sólo los nuevos entran con animación
  let vistosDe = null;               // de qué plática son

  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const dinero = (n) => "$" + Number(n).toLocaleString("es-MX", { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 });   // $214.60, no $214.6
  const FECHA = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "long", timeZone: "America/Mexico_City" });
  const esDueno = () => S.negocio && S.negocio.rol === "dueno";
  const aviso = (m, mal) => { S.msg = m || ""; S.mal = !!mal; pinta(); };
  const leeError = (e) => {
    const t = (e && (e.message || e.details)) || String(e || "");
    if (/nexus_mis_negocios|Could not find the function|42883|PGRST202/i.test(t + (e && e.code))) return "falta_sql";
    return t || "Algo salió mal. Intenta de nuevo.";
  };

  /* ---------- datos de ejemplo (sólo ?demo=1) ---------- */
  const DEMO_BASE = [
    { tipo: "producto", titulo: "Stand 3x3", categoria: "Stands", detalle: "Incluye mampara, antepecho con tu nombre, 1 contacto, mesa, 2 sillas y 2 gafetes.", precio: 18000, claves: "stand chico" },
    { tipo: "producto", titulo: "Stand 3x6", categoria: "Stands", detalle: "Lo mismo que el 3x3, con el doble de espacio.", precio: 32000, claves: "stand mediano doble" },
    { tipo: "producto", titulo: "Isla 6x6", categoria: "Stands", detalle: "Cuatro frentes abiertos. Montaje propio.", precio: 58000, claves: "isla grande" },
    { tipo: "servicio", titulo: "Contacto eléctrico extra", categoria: "Extras para tu stand", precio: 850, claves: "luz electricidad enchufe contacto" },
    { tipo: "servicio", titulo: "Gafete adicional", categoria: "Extras para tu stand", precio: 250, claves: "gafete gafetes credencial" },
    { tipo: "paquete", titulo: "Patrocinio", categoria: "Patrocinios", detalle: "Lo ve Mariana, de ventas, contigo.", claves: "patrocinio patrocinador" },
    { tipo: "fecha", titulo: "Expo Hogar y Diseño", detalle: "12 al 14 de marzo, Morelia" },
    { tipo: "fecha", titulo: "Expo Negocio Verde", detalle: "4 al 6 de junio, Querétaro" },
    { tipo: "regla", titulo: "Anticipo para apartar", detalle: "Se aparta con 30% y se liquida 30 días antes de la expo.", claves: "anticipo apartar liquidar pagar" },
    { tipo: "regla", titulo: "Cancelaciones", detalle: "El anticipo no se devuelve; se puede pasar a otra expo del mismo año.", claves: "cancelar cancelacion devolucion reembolso" },
    { tipo: "respuesta", titulo: "¿Hay estacionamiento?", detalle: "Sí, en la puerta 2, sin costo para expositores.", claves: "estacionamiento estacionar coche carro" },
    { tipo: "respuesta", titulo: "¿Puedo meter mi camioneta?", detalle: "Sí, por la puerta 4, de 7 a 10 de la mañana el día de montaje. Hay que registrar las placas.", claves: "camioneta descargar carga descarga vehiculo" },
    { tipo: "respuesta", titulo: "¿Hay wifi?", detalle: "Sí, hay wifi gratis para expositores. La clave te llega con tus gafetes.", claves: "wifi internet red" },
    { tipo: "saludo", titulo: "Saludo para quien sólo pide información", detalle: "¡Hola! Vendemos stands para Expo Hogar y Diseño y Expo Negocio Verde, desde $18,000 + IVA. ¿Qué te gustaría saber?", claves: "¿Qué tamaño?|¿Para qué expo?|¿Cuántos stands?" }
  ].map((p, i) => Object.assign({ id: "d" + i, activo: true, orden: i, precio: null, detalle: "", claves: "" }, p));

  const hace = (min) => new Date(Date.now() - min * 60000).toISOString();
  // Citas de ejemplo (SQL 88): horas del negocio, relativas a hoy.
  const diaLocal = (n) => { const d = new Date(Date.now() + n * 864e5); return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(d); };
  const demoCitasCfg = /[?&]citas=0\b/.test(location.search) ? { activo: false, decidido: false, minutos: 30, anticipacion: 2, servicios: "", horario_activo: true, horario: { 1: {}, 2: {} } } : { activo: true, decidido: true, minutos: 30, anticipacion: 2, servicios: "Revisar tu diseño o ver muestras", horario_activo: true, horario: { 1: {}, 2: {} } };
  const DEMO_CITAS = [
    { id: "ct1", platica_id: "p1", cliente: "Laura (ejemplo)", inicio: diaLocal(1) + "T10:00", minutos: 30, servicio: "Ver muestras de lona", notas: "", estado: "confirmada", hecha_por: "ia", red: "whatsapp" },
    { id: "ct2", platica_id: "p3", cliente: "Jorge (ejemplo)", inicio: diaLocal(1) + "T12:30", minutos: 30, servicio: "Revisar diseño del stand", notas: "Trae su logo", estado: "agendada", hecha_por: "persona", red: "messenger" },
    { id: "ct3", platica_id: "p2", cliente: "Sofía (ejemplo)", inicio: diaLocal(2) + "T17:00", minutos: 30, servicio: "Medir el local", notas: "", estado: "agendada", hecha_por: "ia", red: "instagram" },
    { id: "ct4", platica_id: "p1", cliente: "Laura (ejemplo)", inicio: diaLocal(3) + "T11:30", minutos: 60, servicio: "Entrega e instalación", notas: "", estado: "confirmada", hecha_por: "persona", red: "whatsapp" },
    { id: "ct5", platica_id: null, cliente: "Mostrador (ejemplo)", inicio: diaLocal(4) + "T09:30", minutos: 45, servicio: "Prueba de color", notas: "", estado: "agendada", hecha_por: "persona", red: "" }];
  function demoLibres() {
    const out = [], horas = ["10:00", "11:00", "13:00", "16:00", "17:30"];
    for (let d = 1; d <= 14; d++) for (const h of horas) { const x = diaLocal(d) + "T" + h;
      if ((d + horas.indexOf(h)) % 3 && !DEMO_CITAS.some((c) => c.inicio.slice(0, 10) === x.slice(0, 10) && Math.abs(minDe(c.inicio) - minDe(x)) < 60 && c.estado !== "cancelada")) out.push(x); }
    return out;
  }
  const DEMO_PLATICAS = [
    { id: "p1", red: "whatsapp", nombre: "Laura (ejemplo)", telefono: "+52 443 000 0001", etiqueta: "cotizado", ia_activa: true, necesita_persona: false, motivo: "", no_leidos: 0, ultimo_texto: "Cotización COT-0001 por $42,920 con IVA", ultimo_mensaje: hace(4), ultimo_cliente: hace(6),
      mensajes: [["cliente", "Hola, quiero más información", 9], ["filtro", "¡Hola! Vendemos stands para Expo Hogar y Diseño y Expo Negocio Verde, desde $18,000 + IVA. ¿Qué te gustaría saber?", 9, { botones: ["¿Qué tamaño?", "¿Para qué expo?", "¿Cuántos stands?"] }, "leido"],
        ["cliente", "Necesito 2 stands chicos y 4 gafetes extra, ¿me cotizas?", 6], ["cliente", "Este es mi logo para la mampara", 6, { id: "1", mime: "image/png" }, "recibido", "imagen"], ["ia", "Claro. 2 stands de 3x3 y 4 gafetes suman $37,000 + IVA. Te mando la cotización.", 5, {}, "leido", "texto", "", "sin_respuesta"],
        ["ia", "Cotización COT-0001 por $42,920 con IVA", 4, { cotizacion: "c1", folio: "COT-0001", total: 42920 }, "leido", "documento", "", "sin_respuesta"]] },
    { id: "p5", red: "whatsapp", nombre: "Pedro (ejemplo)", telefono: "+52 443 000 0005", etiqueta: "prospecto", ia_activa: true, necesita_persona: false, motivo: "", no_leidos: 1, ultimo_texto: "¿Tienen stands para Querétaro?", ultimo_mensaje: hace(2), ultimo_cliente: hace(2), espera_hasta: new Date(Date.now() + 3 * 60000).toISOString(),
      mensajes: [["cliente", "¿Tienen stands para Querétaro?", 2]] },
    { id: "p2", red: "instagram", nombre: "Sofía (ejemplo)", telefono: "", etiqueta: "prospecto", ia_activa: true, necesita_persona: true, motivo: "La IA dio un precio que no está en tu base ($12,000)", no_leidos: 1, ultimo_texto: "¿Hacen descuento a escuelas?", ultimo_mensaje: hace(12), ultimo_cliente: hace(12),
      mensajes: [["cliente", "¿Hacen descuento a escuelas?", 12], ["ia", "Para escuelas el stand queda en $12,000 + IVA.", 12, { propuesta: true }, "retenido"]] },
    { id: "p3", red: "messenger", nombre: "Jorge (ejemplo)", telefono: "", etiqueta: "solo_info", ia_activa: true, necesita_persona: false, motivo: "", no_leidos: 0, ultimo_texto: "¡Hola! Vendemos stands…", ultimo_mensaje: hace(40), ultimo_cliente: hace(41),
      mensajes: [["cliente", "info", 41], ["filtro", "¡Hola! Vendemos stands para Expo Hogar y Diseño y Expo Negocio Verde, desde $18,000 + IVA. ¿Qué te gustaría saber?", 40, { botones: ["¿Qué tamaño?", "¿Para qué expo?", "¿Cuántos stands?"] }, "entregado", "texto", "", "fuera_horario"]] },
    { id: "p4", red: "whatsapp", nombre: "Marta (ejemplo)", telefono: "+52 443 000 0004", etiqueta: "prospecto", ia_activa: false, necesita_persona: false, motivo: "", no_leidos: 0, ultimo_texto: "Te espero el jueves en la puerta 4", ultimo_mensaje: hace(95), ultimo_cliente: hace(100),
      mensajes: [["cliente", "¿Puedo meter mi camioneta para descargar?", 100], ["base", "Sí, por la puerta 4, de 7 a 10 de la mañana el día de montaje. Hay que registrar las placas.", 100, {}, "leido"],
        ["persona", "Te espero el jueves en la puerta 4", 95, {}, "leido", "texto", "Ana"]] },
    ...(window.NuvoorMockups ? [window.NuvoorMockups.demoPlatica(hace)] : [])
  ].map((p) => Object.assign({ espera_hasta: null }, p, { mensajes: p.mensajes.map(([de, texto, min, media, estado, clase, autor, motivo], i) => ({ id: p.id + "m" + i, de, texto, creado: hace(min), media: media || {}, estado: estado || "recibido", clase: clase || "texto", autor_nombre: autor || "", motivo_ia: motivo || "", error: "" })) }));
  // Horario de ejemplo: lunes a viernes de 9 a 6 y sábado de 10 a 2.
  const DEMO_HORARIO = { activo: true, espera: 5, zona: "America/Mexico_City", modo: "en_horario",
    horario: { 1: { de: "09:00", a: "18:00" }, 2: { de: "09:00", a: "18:00" }, 3: { de: "09:00", a: "18:00" }, 4: { de: "09:00", a: "18:00" }, 5: { de: "09:00", a: "18:00" }, 6: { de: "10:00", a: "14:00" } },
    hoy: { u1: true, u2: true, u3: false } };
  const DEMO_RESUMEN = { dias: 30, filas: [
    { quien: "u1", nombre: "Ana (ejemplo)", es_ia: false, platicas: 18, mensajes: 54, respuesta_min: 3.2, cotizaciones: 6 },
    { quien: "u2", nombre: "Jorge (ejemplo)", es_ia: false, platicas: 11, mensajes: 30, respuesta_min: 9.4, cotizaciones: 2 },
    { quien: "ia", nombre: "Nuvoor IA", es_ia: true, platicas: 27, mensajes: 61, respuesta_min: 0.1, cotizaciones: 9 }] };
  const DEMO_MEDIDOR = { mes: "2026-12-01", gratis: 1000, usd: 0.0085, numeros: [{ canal: "k1", nombre: "Expos Lumen (ejemplo) · +52 443 000 0000", prueba: false, enviadas: 846, por_ia: 512, por_equipo: 334 }] };
  const demoModo = () => !DEMO_HORARIO.activo ? "siempre" : DEMO_EQUIPO.miembros.some((m) => DEMO_HORARIO.hoy[m.usuario] !== false) ? "en_horario" : "nadie_hoy";
  const DEMO_CANALES = [
    { id: "k1", red: "whatsapp", cuenta: "100200300400", nombre: "Expos Lumen (ejemplo) · +52 443 000 0000", prueba: false, estado: "activo", error: "", con_llave: true, ultimo_evento: new Date(Date.now() - 4 * 6e4).toISOString() },
    { id: "k2", red: "messenger", cuenta: "5550001", nombre: "Expos Lumen (ejemplo)", prueba: false, estado: "activo", error: "", con_llave: true, ultimo_evento: new Date(Date.now() - 50 * 6e4).toISOString() },
    { id: "k3", red: "instagram", cuenta: "1784000", nombre: "@expos.lumen.ejemplo", prueba: false, estado: "pausado", error: "", con_llave: true, ultimo_evento: new Date(Date.now() - 2 * 864e5).toISOString() }];
  let demoIaSola = true;
  // Foto de ejemplo dibujada aquí mismo (no es de nadie).
  function demoFoto(a, b) {
    return "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="64" height="64" fill="url(#g)"/><circle cx="32" cy="25" r="11" fill="#fff" opacity=".9"/><path d="M12 60c2-12 10-18 20-18s18 6 20 18z" fill="#fff" opacity=".9"/></svg>`);
  }
  function demoBandeja(filtro) {
    const lista = DEMO_PLATICAS.filter((p) => filtro === "todas" || (filtro === "prospecto" && ["prospecto", "cotizado"].includes(p.etiqueta)) || (filtro === "solo_info" && p.etiqueta === "solo_info") || (filtro === "persona" && p.necesita_persona));
    return { ia_sola: demoIaSola, canales: DEMO_CANALES.filter((c) => c.estado === "activo").length,
      horario: { activo: DEMO_HORARIO.activo, modo: demoModo(), espera: DEMO_HORARIO.espera, trabajo_hoy: DEMO_HORARIO.hoy.u1 !== false },
      cuentas: { todas: DEMO_PLATICAS.length, prospecto: DEMO_PLATICAS.filter((p) => ["prospecto", "cotizado"].includes(p.etiqueta)).length, solo_info: DEMO_PLATICAS.filter((p) => p.etiqueta === "solo_info").length, persona: DEMO_PLATICAS.filter((p) => p.necesita_persona).length },
      platicas: lista.map(({ mensajes, ...p }) => p) };
  }
  function demoFuncion(accion, d) {
    if (accion === "plantilla_manda") { const t = DEMO_ENV.plantillas.find((x) => x.id === d.plantilla); if (t) t.estado = "revision"; return { ok: true, estado: "revision" }; }
    if (accion === "plantilla_revisa") { const t = DEMO_ENV.plantillas.find((x) => x.id === d.plantilla); if (t && t.estado === "revision") t.estado = "aprobada"; return { ok: true, estado: t ? t.estado : "" }; }
    if (accion === "envio_manda") { const e = DEMO_ENV.envios.find((x) => x.id === d.envio); const cupo = Math.max(0, DEMO_ENV.envios_dia - DEMO_ENV.enviados_hoy);
      const k = Math.min(40, e.pendientes, cupo); e.pendientes -= k; e.enviados += k; e.entregados += Math.round(k * 0.95); DEMO_ENV.enviados_hoy += k; e.estado = e.pendientes ? "enviando" : "terminado";
      return { ok: true, enviados: k, fallidos: 0, quedan: e.pendientes, cupo: cupo - k }; }
    const p = DEMO_PLATICAS.find((x) => x.id === d.platica);
    if (accion === "estado") return { ok: true, app_id: "", config_id: "", version: "v26.0", webhook: "https://<tu-proyecto>.supabase.co/functions/v1/nuvoor-ia", listo: { app: false, webhook: false, whatsapp: false, cifrado: true, ia: false, prueba: false }, ejemplo: true };
    if (accion === "enviar") { p.mensajes.push({ id: "n" + Date.now(), de: "persona", texto: d.texto, creado: new Date().toISOString(), media: {}, estado: "enviado", clase: "texto", autor_nombre: "Tú", error: "" }); p.ia_activa = false; p.necesita_persona = false; p.ultimo_texto = d.texto; return { ok: true }; }
    if (accion === "cotizar") {
      const sub = (d.partidas || []).reduce((a, x) => a + Number((S.base.find((b) => b.id === x.id) || {}).precio || 0) * x.cantidad, 0);
      const total = Math.round(sub * 116) / 100, folio = "COT-" + String(1 + DEMO_PLATICAS.reduce((a, x) => a + x.mensajes.filter((m) => m.media.cotizacion).length, 0)).padStart(4, "0");
      p.mensajes.push({ id: "n" + Date.now(), de: "persona", texto: "Te mando la cotización " + folio + " por " + dinero(total) + " con IVA.", creado: new Date().toISOString(), media: { cotizacion: "c" + Date.now(), folio }, estado: "enviado", clase: "texto", autor_nombre: "Tú", error: "" });
      p.etiqueta = "cotizado"; return { ok: true, folio, total };
    }
    if (accion === "vencidas") return { ok: true, contestadas: 0 };
    if (accion === "modelos") return { ok: true, modelo: "z-ai/glm-5.3-flash (ejemplo)", configurado: "", prueba: "listo", candidatos: ["z-ai/glm-5.3-flash", "minimaxai/minimax-m3.1-flash"], ejemplo: true };
    if (accion === "probar" && d.personalidad) {
      const g = { formal: "Buenas tardes. Con gusto le apoyamos. ¿Cuántas piezas requiere y para qué fecha?", divertido: "¡Va! Eso lo sacamos. ¿Cuántas y para cuándo las ocupas?" }[d.personalidad.estilo] || "¡Hola! Claro, con gusto te ayudo. ¿Cuántas necesitas y para cuándo?";
      return { ok: true, de: "ia", texto: /persona|humano|due[ñn]o|hablo con/i.test(d.texto) ? muestraTono(d.personalidad, d.texto) : g, botones: [], ejemplo: true };
    }
    if (accion === "probar") return { ok: true, retener: true, motivo: "No está en tu base. En el ejemplo la IA no está conectada", propuesta: "" };
    if (accion === "pdf") throw new Error("En el ejemplo no hay PDF. Con tus datos se abre la cotización.");
    throw new Error("En el ejemplo no se conecta Meta. Con tu cuenta se abre la ventana de Meta.");
  }

  // Equipo de ejemplo (correos de example.com, inventados).
  const DEMO_EQUIPO = {
    miembros: [
      { usuario: "u1", nombre: "Ana (ejemplo)", correo: "ana@example.com", rol: "dueno", soy_yo: true, platicas: 2 },
      { usuario: "u2", nombre: "Jorge (ejemplo)", correo: "jorge@example.com", rol: "equipo", soy_yo: false, platicas: 1 },
      { usuario: "u3", nombre: "Sofía (ejemplo)", correo: "sofia@example.com", rol: "equipo", soy_yo: false, platicas: 0 }],
    invitaciones: [{ id: "i1", correo: "luis@example.com", nombre: "Luis (ejemplo)", rol: "equipo" }] };
  const DEMO_ASIGNADAS = { p1: "u1", p2: "u1", p4: "u2" };
  // Anuncios, mensajes programados y reparto de ejemplo (SQL 95).
  const DEMO_ANUNCIOS = [
    { anuncio: "120201", titulo: "Stands para Expo Hogar (ejemplo)", red: "facebook", prospectos: 64, ventas: 9, vendido: 162000 },
    { anuncio: "120202", titulo: "Video de montaje en 1 día (ejemplo)", red: "instagram", prospectos: 41, ventas: 7, vendido: 118500 },
    { anuncio: "120203", titulo: "Promo escuelas (ejemplo)", red: "facebook", prospectos: 52, ventas: 3, vendido: 36000 },
    { anuncio: "120204", titulo: "Reel de mamparas (ejemplo)", red: "instagram", prospectos: 18, ventas: 2, vendido: 24800 },
    { anuncio: null, titulo: "", red: null, prospectos: 35, ventas: 6, vendido: 71200 }];
  const DEMO_PROG = [];
  const DEMO_REPARTO = { auto: true, modo: "turnos", no: ["u3"] };
  // Embudo de ejemplo (SQL 82): etapa, valor y datos de la ficha. Clientes y montos inventados.
  const DEMO_FICHA = {
    p1: { etapa: "cotizado", folio: "COT-0001", monto: 42920, empresa: "Muebles Laura (ejemplo)", correo: "laura@example.com", notas: "Quiere el stand junto a la entrada." },
    p5: { etapa: "nuevo", folio: "", monto: 0 }, p2: { etapa: "nuevo", folio: "", monto: 0 }, p3: { etapa: "nuevo", folio: "", monto: 0 },
    p4: { etapa: "negociacion", folio: "COT-0003", monto: 21460, empresa: "Diseño Marta (ejemplo)", notas: "Pidió pagar en dos partes." } };
  const DEMO_EXTRA = [
    { id: "x1", red: "whatsapp", nombre: "Colegio Morelos (ejemplo)", empresa: "", ultimo_texto: "Revisando con dirección la cotización", etapa: "negociacion", folio: "COT-0002", monto: 61500 },
    { id: "x2", red: "instagram", nombre: "Grupo Alfa (ejemplo)", empresa: "", ultimo_texto: "Listo, ya pagamos el anticipo", etapa: "ganado", folio: "COT-0004", monto: 36540 },
    { id: "x3", red: "messenger", nombre: "Café Raíces (ejemplo)", empresa: "", ultimo_texto: "Por ahora no, gracias", etapa: "perdido", folio: "COT-0005", monto: 18560 },
    { id: "x4", red: "tiktok", nombre: "Andrea (ejemplo)", empresa: "", ultimo_texto: "¿Hacen stands para expo de bodas?", etapa: "nuevo", folio: "", monto: 0 }];
  let demoEtapas = {};
  let demoCobro = { liga: "https://pago.example.com/expos-lumen", transferencia: "Transferencia a Expos Lumen (ejemplo). Banco y CLABE de ejemplo." };
  const DEMO_PEDIDOS = [
    { id: "op1", folio: "OP-0007", cliente: "Grupo Alfa (ejemplo)", platica_id: "x2", cotizacion: "COT-0004", red: "instagram", total: 36540, pagado: 18270, estado: "en_produccion", pide_factura: true, facturada: false, creado: hace(60 * 30) },
    { id: "op2", folio: "OP-0006", cliente: "Marta (ejemplo)", platica_id: "p4", cotizacion: "COT-0003", red: "whatsapp", total: 21460, pagado: 21460, estado: "por_producir", pide_factura: false, facturada: false, creado: hace(60 * 50) },
    { id: "op3", folio: "OP-0005", cliente: "Café Norte (ejemplo)", platica_id: null, cotizacion: "COT-0006", red: "messenger", total: 9280, pagado: 4640, estado: "listo", pide_factura: true, facturada: true, creado: hace(60 * 90) },
    { id: "op4", folio: "OP-0004", cliente: "Taller Ruiz (ejemplo)", platica_id: null, cotizacion: "COT-0007", red: "whatsapp", total: 4640, pagado: 4640, estado: "entregado", pide_factura: true, facturada: false, creado: hace(60 * 200) }];
  function demoEmbudo(red) {
    const todas0 = DEMO_PLATICAS.map((p) => Object.assign({ id: p.id, red: p.red, nombre: p.nombre, ultimo_texto: p.ultimo_texto, ultimo_mensaje: p.ultimo_mensaje, necesita_persona: p.necesita_persona, empresa: "" }, DEMO_FICHA[p.id] || { etapa: "nuevo", monto: 0, folio: "" }))
      .concat(DEMO_EXTRA.map((x, i) => Object.assign({ ultimo_mensaje: hace(30 + i * 20), necesita_persona: false }, x)));
    const todas = !red || red === "todas" ? todas0 : todas0.filter((x) => x.red === red);
    const cols = ETAPAS.map((k) => { const ps = todas.filter((x) => x.etapa === k); return { etapa: k, cuenta: ps.length, total: ps.reduce((a, x) => a + (x.monto || 0), 0), platicas: ps }; });
    const suma = (ks) => cols.filter((c) => ks.includes(c.etapa)).reduce((a, c) => a + c.total, 0);
    return { etapas: Object.assign({}, ETAPA_NOMBRE, demoEtapas), columnas: cols,
      resumen: { abierto: suma(["cotizado", "negociacion"]), ganado_mes: suma(["ganado"]), ganados_mes: cols[3].cuenta, perdidos_mes: cols[4].cuenta, nuevos_mes: 6, cotizaciones_mes: 5, cotizado_mes: 180980 } };
  }
  function demoFichaDe(id) {
    const p = DEMO_PLATICAS.find((x) => x.id === id), x = DEMO_EXTRA.find((y) => y.id === id), f = DEMO_FICHA[id] || x || {};
    const b = p || x;
    return { id, nombre: b.nombre, telefono: b.telefono || "", correo: f.correo || "", empresa: f.empresa || "", notas: f.notas || "", valor: f.valor == null ? null : f.valor,
      etapa: f.etapa || "nuevo", etapas: Object.assign({}, ETAPA_NOMBRE, demoEtapas), red: b.red, atiende: id === "p4" ? "Jorge (ejemplo)" : id === "p1" ? "Ana (ejemplo)" : null,
      mensajes: p ? p.mensajes.length : 6, cotizado: f.monto || 0, creado: hace(60 * 24 * 3),
      cotizaciones: f.folio ? [{ id: "c-" + id, folio: f.folio, total: f.monto, estado: "enviada", creado: hace(200), hecha_por: id === "p1" ? "ia" : "persona" }] : [] };
  }

  /* ---------- servidor ---------- */
  async function rpc(nombre, args) {
    if (DEMO) return demoRpc(nombre, args || {});
    const { data, error } = await sb.rpc(nombre, args || {});
    if (error) throw error;
    return data;
  }
  // Envíos de ejemplo (SQL 92).
  const DEMO_ENV = { plantillas: [
      { id: "t1", titulo: "Promo de enero (ejemplo)", texto: "Hola {{nombre}}, en enero tu stand para Expo Hogar sale con 15% menos si apartas antes del 31. ¿Te mando la cotización?", estado: "aprobada", motivo: "", creado: new Date(Date.now() - 3 * 864e5).toISOString() },
      { id: "t2", titulo: "Recordatorio de expo (ejemplo)", texto: "Hola {{nombre}}, faltan 2 semanas para Expo Negocio Verde. Quedan 6 lugares.", estado: "revision", motivo: "", creado: new Date(Date.now() - 36e5).toISOString() }],
    envios: [{ id: "e1", nombre: "Clientes que cotizaron en diciembre", mensaje: "Promo de enero (ejemplo)", estado: "terminado", total: 48, enviados: 46, entregados: 44, leidos: 31, respondieron: 9, fallidos: 2, omitidos: 0, pendientes: 0,
      error: "Ese número no puede recibir mensajes de WhatsApp", creado: new Date(Date.now() - 2 * 864e5).toISOString() }],
    envios_dia: 250, enviados_hoy: 46, bajas: 3, whatsapp: true };
  const demoAudiencia = (f) => { const base = { nuevo: 120, cotizado: 48, negociacion: 15, ganado: 64, perdido: 22 };
    const et = (f.etapas || []).length ? f.etapas : Object.keys(base);
    let n = et.reduce((a, k) => a + (base[k] || 0), 0);
    if ((f.etiquetas || []).length) n = Math.round(n * Math.min(1, f.etiquetas.length * 0.35));
    if (f.dias) n = Math.round(n * (f.dias <= 30 ? 0.3 : f.dias <= 90 ? 0.6 : 0.85));
    return { total: n, bajas: Math.min(3, n), muestra: ["Laura (ejemplo)", "Pedro (ejemplo)", "Sofía (ejemplo)"].slice(0, Math.min(3, n)) }; };
  function demoRpc(n, a) {
    if (n === "nexus_mis_negocios") return { acceso: true, negocios: S.negocios.length ? S.negocios : [{ id: "demo", nombre: "Expos Lumen (ejemplo)", giro: "Organizador de expos", plan: "pro", estado: "prueba", rol: /[?&]rol=equipo\b/.test(location.search) ? "equipo" : "dueno" }] };
    if (n === "nexus_base_de") return S.base.length ? S.base : DEMO_BASE.map((p) => Object.assign({}, p));
    if (n === "nexus_uso_de") { const tope = 1500; const p = [0.4, 0.9, 1][S.usoDemo] || 0.4; return { plan: "pro", tope, platicas: Math.round(tope * p), filtro: 184, reinicia: "2027-01-01", ejemplo: true }; }
    if (n === "nexus_guarda_pieza") {
      const p = { id: a.p_id || "n" + Date.now(), tipo: a.p_tipo, titulo: a.p_titulo, detalle: a.p_detalle || "", precio: a.p_precio, claves: a.p_claves || "", activo: true };
      S.base = a.p_id ? S.base.map((x) => (x.id === a.p_id ? Object.assign(p, { categoria: x.categoria || "" }) : x)) : S.base.concat(p); return { ok: true, id: p.id };
    }
    if (n === "nexus_ia_pieza_categoria") { const x = S.base.find((y) => y.id === a.p_id); if (x) x.categoria = a.p_categoria; return { ok: true };
    }
    if (n === "nexus_ia_importa_base") {
      let nuevos = 0, actualizados = 0;
      for (const x of a.p || []) { const y = S.base.find((b) => b.titulo.toLowerCase() === String(x.titulo).toLowerCase());
        if (y) { Object.assign(y, { precio: x.precio != null ? x.precio : y.precio, detalle: x.detalle || y.detalle, claves: x.claves || y.claves }); actualizados++; }
        else { S.base.push({ id: "c" + Date.now() + nuevos, tipo: "producto", titulo: x.titulo, detalle: x.detalle || "", precio: x.precio, claves: x.claves || "", activo: true }); nuevos++; } }
      return { ok: true, nuevos, actualizados };
    }
    if (n === "nexus_borra_pieza") { S.base = S.base.filter((x) => x.id !== a.p_id); return { ok: true }; }
    if (n === "nexus_ia_bandeja") return demoBandeja(a.p_filtro || "todas");
    if (n === "nexus_ia_envios") return Object.assign({}, DEMO_ENV, { cupo: Math.max(0, DEMO_ENV.envios_dia - DEMO_ENV.enviados_hoy) });
    if (n === "nexus_ia_audiencia") return demoAudiencia(a.p_filtros || {});
    if (n === "nexus_ia_guarda_plantilla") { const id = "t" + Date.now(); DEMO_ENV.plantillas.unshift({ id, titulo: a.p_titulo, texto: a.p_texto, estado: "borrador", motivo: "", creado: new Date().toISOString() }); return { id }; }
    if (n === "nexus_ia_crea_envio") { const id = "e" + Date.now(), t = DEMO_ENV.plantillas.find((x) => x.id === a.p_plantilla), total = demoAudiencia(a.p_filtros || {}).total;
      DEMO_ENV.envios.unshift({ id, nombre: a.p_nombre || "Envío de ejemplo", mensaje: t ? t.titulo : "", estado: "listo", total, enviados: 0, entregados: 0, leidos: 0, respondieron: 0, fallidos: 0, omitidos: 0, pendientes: total, creado: new Date().toISOString() });
      return { id, total }; }
    if (n === "nexus_ia_envio_pausa") { const e = DEMO_ENV.envios.find((x) => x.id === a.p_envio); if (e) e.estado = a.p_estado; return null; }
    if (n === "nexus_ia_guarda_envios_dia") { DEMO_ENV.envios_dia = a.p_dia; return null; }
    // SQL 95 de ejemplo: anuncios, programados y reparto.
    if (n === "nexus_ia_anuncios") {
      const mes = (a.p_mes || new Date().toISOString().slice(0, 7) + "-01").slice(0, 7) + "-01", red = a.p_red || "todas", ant = mes < new Date().toISOString().slice(0, 7);
      const filas = DEMO_ANUNCIOS.filter((x) => red === "todas" || x.red === red).map((x) => ant ? Object.assign({}, x, { prospectos: Math.max(1, Math.round(x.prospectos * 0.7)), ventas: Math.round(x.ventas * 0.6), vendido: Math.round(x.vendido * 0.6) }) : Object.assign({}, x));
      const hoy = new Date(); const m0 = hoy.toISOString().slice(0, 7) + "-01", h = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1), m1 = h.getFullYear() + "-" + String(h.getMonth() + 1).padStart(2, "0") + "-01";
      return { mes, red, meses: [m0, m1], filas };
    }
    if (n === "nexus_ia_programados") { const pl = DEMO_PLATICAS.find((x) => x.id === a.p_platica), cl = pl.mensajes.filter((m) => m.de === "cliente").map((m) => Date.parse(m.creado)).pop();
      return { limite: cl ? new Date(cl + 864e5 - 12e4).toISOString() : null, programados: DEMO_PROG.filter((x) => x.platica === a.p_platica).map((x) => Object.assign({}, x)) }; }
    if (n === "nexus_ia_programa") { const lim = demoRpc("nexus_ia_programados", { p_platica: a.p_platica }).limite;
      if (!String(a.p_texto || "").trim()) throw new Error("Escribe el mensaje que quieres programar.");
      if (Date.parse(a.p_cuando) < Date.now() + 60e3) throw new Error("Elige una hora que todavía no pase.");
      if (!lim || Date.parse(a.p_cuando) > Date.parse(lim)) throw new Error("Para esa hora ya habrán pasado 24 horas del último mensaje del cliente. Meta sólo deja mandar un mensaje aprobado (en Envíos).");
      const id = "g" + Date.now(); DEMO_PROG.push({ id, platica: a.p_platica, texto: String(a.p_texto).trim(), cuando: a.p_cuando, estado: "pendiente", error: "", autor: "Ana (ejemplo)" }); return { ok: true, id }; }
    if (n === "nexus_ia_programado_cancela") { const x = DEMO_PROG.find((y) => y.id === a.p_id); if (!x || x.estado !== "pendiente") throw new Error("Ese mensaje ya salió o ya no estaba programado."); x.estado = "cancelado"; return { ok: true }; }
    if (n === "nexus_ia_reparto") return { auto: DEMO_REPARTO.auto, modo: DEMO_REPARTO.modo, abierto: true, esperan: 0,
      personas: DEMO_EQUIPO.miembros.map((m, i) => ({ usuario: m.usuario, nombre: m.nombre, recibe: !DEMO_REPARTO.no.includes(m.usuario), hoy: i < 2, abiertas: Object.values(DEMO_ASIGNADAS).filter((u) => u === m.usuario).length + [3, 1, 0][i] })) };
    if (n === "nexus_ia_guarda_reparto") { DEMO_REPARTO.auto = !!a.p_auto; DEMO_REPARTO.modo = a.p_modo; return { ok: true }; }
    if (n === "nexus_ia_recibe_chats") { DEMO_REPARTO.no = DEMO_REPARTO.no.filter((u) => u !== a.p_usuario).concat(a.p_recibe ? [] : [a.p_usuario]); return { ok: true }; }
    if (n === "nexus_ia_fotos") return { p2: demoFoto("#f4a7c0", "#c13584"), p3: demoFoto("#a9c4ff", "#2f6bed") };
    if (n === "nexus_ia_mensajes") { const p = DEMO_PLATICAS.find((x) => x.id === a.p_platica); p.no_leidos = 0; const { mensajes, ...pl } = p;
      return { platica: pl, mensajes: mensajes.map((m) => Object.assign({}, m)), cotizaciones: mensajes.filter((m) => m.media.cotizacion).map((m) => ({ id: m.media.cotizacion, folio: m.media.folio, total: m.media.total || 0 })) }; }
    if (n === "nexus_ia_toma") { const p = DEMO_PLATICAS.find((x) => x.id === a.p_platica); p.ia_activa = !!a.p_ia; p.necesita_persona = false; p.motivo = ""; return { ok: true }; }
    if (n === "nexus_ia_etiqueta") { DEMO_PLATICAS.find((x) => x.id === a.p_platica).etiqueta = a.p_etiqueta; return { ok: true }; }
    if (n === "nexus_ia_canales") return { ia_sola: demoIaSola, es_equipo_nuvoor: true, canales: DEMO_CANALES.map((c) => Object.assign({}, c)) };
    if (n === "nexus_ia_ajusta") { demoIaSola = !!a.p_ia_sola; return { ok: true }; }
    if (n === "nexus_ia_canal_estado") { const c = DEMO_CANALES.find((x) => x.id === a.p_canal); if (a.p_estado === "quitar") DEMO_CANALES.splice(DEMO_CANALES.indexOf(c), 1); else c.estado = a.p_estado; return { ok: true }; }
    if (n === "nexus_ia_equipo") return JSON.parse(JSON.stringify(DEMO_EQUIPO));
    if (n === "nexus_ia_personas") return { personas: DEMO_EQUIPO.miembros.map((m) => ({ usuario: m.usuario, nombre: m.nombre, soy_yo: m.soy_yo })), asignadas: Object.assign({}, DEMO_ASIGNADAS) };
    if (n === "nexus_ia_asigna") { if (a.p_usuario) DEMO_ASIGNADAS[a.p_platica] = a.p_usuario; else delete DEMO_ASIGNADAS[a.p_platica];
      DEMO_EQUIPO.miembros.forEach((m) => { m.platicas = Object.values(DEMO_ASIGNADAS).filter((u) => u === m.usuario).length; }); return { ok: true }; }
    if (n === "nexus_ia_invita") {
      const correo = String(a.p_correo || "").trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo)) throw new Error("Escribe un correo válido.");
      if (DEMO_EQUIPO.miembros.some((m) => m.correo === correo)) throw new Error("Esa persona ya está en tu equipo.");
      DEMO_EQUIPO.invitaciones = DEMO_EQUIPO.invitaciones.filter((i) => i.correo !== correo).concat({ id: "i" + Date.now(), correo, nombre: a.p_nombre || "", rol: a.p_rol === "dueno" ? "dueno" : "equipo" });
      return { ok: true, estado: "invitado" };
    }
    if (n === "nexus_ia_cancela_invitacion") { DEMO_EQUIPO.invitaciones = DEMO_EQUIPO.invitaciones.filter((i) => i.id !== a.p_id); return { ok: true }; }
    if (n === "nexus_ia_cambia_rol") {
      const m = DEMO_EQUIPO.miembros.find((x) => x.usuario === a.p_usuario);
      if (a.p_rol !== "dueno" && !DEMO_EQUIPO.miembros.some((x) => x !== m && x.rol === "dueno")) throw new Error("El negocio necesita al menos un dueño.");
      m.rol = a.p_rol === "dueno" ? "dueno" : "equipo"; return { ok: true };
    }
    if (n === "nexus_ia_quita_miembro") {
      const m = DEMO_EQUIPO.miembros.find((x) => x.usuario === a.p_usuario);
      if (m.rol === "dueno" && DEMO_EQUIPO.miembros.filter((x) => x.rol === "dueno").length <= 1) throw new Error("El negocio necesita al menos un dueño.");
      DEMO_EQUIPO.miembros = DEMO_EQUIPO.miembros.filter((x) => x !== m); return { ok: true };
    }
    if (n === "nexus_ia_mi_nombre") { DEMO_EQUIPO.miembros.find((x) => x.soy_yo).nombre = a.p_nombre; return { ok: true }; }
    if (n === "nexus_ia_horario") return { activo: DEMO_HORARIO.activo, horario: JSON.parse(JSON.stringify(DEMO_HORARIO.horario)), espera: DEMO_HORARIO.espera, zona: DEMO_HORARIO.zona, modo: demoModo(),
      personas: DEMO_EQUIPO.miembros.map((m) => ({ usuario: m.usuario, nombre: m.nombre, rol: m.rol, soy_yo: m.soy_yo, trabaja_hoy: DEMO_HORARIO.hoy[m.usuario] !== false })) };
    if (n === "nexus_ia_guarda_horario") {
      if (a.p_activo && !Object.keys(a.p_horario || {}).length) throw new Error("Marca al menos un día abierto.");
      for (const v of Object.values(a.p_horario || {})) if (v.de >= v.a) throw new Error("La hora de cierre va después de la de apertura.");
      Object.assign(DEMO_HORARIO, { activo: !!a.p_activo, horario: a.p_horario || {}, espera: a.p_espera }); return { ok: true, modo: demoModo() };
    }
    if (n === "nexus_ia_trabajo_hoy") { DEMO_HORARIO.hoy[a.p_usuario || "u1"] = !!a.p_trabaja; return { ok: true, modo: demoModo() }; }
    if (n === "nexus_ia_resumen") return Object.assign(JSON.parse(JSON.stringify(DEMO_RESUMEN)), { dias: a.p_dias || 30 });
    if (n === "nexus_ia_medidor") return JSON.parse(JSON.stringify(DEMO_MEDIDOR));
    if (n === "nexus_ia_embudo") return demoEmbudo(a.p_red);
    if (n === "nexus_ia_cobro") return Object.assign({}, demoCobro);
    if (n === "nexus_ia_primeros_pasos") return { canal: true, base: true, precios: true, personalidad: Object.keys(demoTono).length > 0, horario: DEMO_HORARIO.activo, cobro: !!(demoCobro.liga || demoCobro.transferencia), equipo: true, citas: !!demoCitasCfg.decidido, platicas: true };
    if (n === "nexus_ia_supervisor") return { dias: a.p_dias, cuentas: { total: 46, platicas: 14, salio: 38, cotizo: 6, detenida: 2, persona: 4, falla: 2 },
      eventos: [{ tipo: "cotizo", detalle: "Cotización COT-0001 por $42,920 con IVA", creado: hace(4), cliente: "Laura (ejemplo)" },
        { tipo: "detenida", detalle: "La IA dio un precio que no está en tu base ($14,400)", creado: hace(18), cliente: "Sofía (ejemplo)" },
        { tipo: "salio", detalle: "El stand de 3x3 cuesta $18,000 + IVA. ¿Para qué expo lo quieres?", creado: hace(35), cliente: "Pedro (ejemplo)" },
        { tipo: "persona", detalle: "El cliente pidió hablar con alguien", creado: hace(62), cliente: "Marta (ejemplo)" },
        { tipo: "falla", detalle: "La IA no contestó (410: NVIDIA retiró el modelo)", creado: hace(140), cliente: "C (ejemplo)" },
        { tipo: "salio", detalle: "¡Hola! Vendemos stands para Expo Hogar y Diseño…", creado: hace(160), cliente: "Jorge (ejemplo)" }],
      sin_base: [{ pregunta: "¿Tienen estacionamiento para expositores?", veces: 4 }, { pregunta: "¿Puedo pagar en dos partes?", veces: 2 }] };
    if (n === "nexus_ia_guarda_cobro") { if (a.p_liga && !/^https:\/\/[^\s/]+\.[^\s]+$/.test(a.p_liga)) throw new Error("La liga de pago tiene que empezar con https://"); demoCobro = { liga: a.p_liga, transferencia: a.p_transferencia }; return { ok: true }; }
    if (n === "nexus_ia_pedidos") { const ps = DEMO_PEDIDOS.map((x) => Object.assign({}, x, { saldo: x.total - x.pagado }));
      return { pedidos: ps, resumen: { saldo: ps.reduce((a2, x) => a2 + x.saldo, 0), con_saldo: ps.filter((x) => x.saldo > 0).length, por_facturar: ps.filter((x) => x.pide_factura && !x.facturada).length, en_taller: ps.filter((x) => ["por_producir", "en_produccion"].includes(x.estado)).length } }; }
    if (n === "nexus_ia_pedido_cambia") { const x = DEMO_PEDIDOS.find((y) => y.id === a.p_pedido);
      if (a.p_pago && x.pagado + a.p_pago > x.total) throw new Error("Con ese pago se pasa del total del pedido.");
      if (a.p_estado) x.estado = a.p_estado; if (a.p_pide_factura != null) x.pide_factura = a.p_pide_factura; if (a.p_facturada != null) x.facturada = a.p_facturada && x.pide_factura; if (a.p_pago) x.pagado += a.p_pago; return { ok: true }; }
    if (n === "nexus_ia_marca_pagada") { const f = DEMO_FICHA.p1; if (a.p_monto > 42920) throw new Error("El pago es mayor que la cotización.");
      DEMO_PEDIDOS.unshift({ id: "op" + Date.now(), folio: "OP-00" + (10 + DEMO_PEDIDOS.length), cliente: "Laura (ejemplo)", platica_id: "p1", cotizacion: "COT-0001", red: "whatsapp", total: 42920, pagado: a.p_monto, estado: "por_producir", pide_factura: false, facturada: false, creado: hace(0) });
      f.etapa = "ganado"; return { ok: true, folio: DEMO_PEDIDOS[0].folio, saldo: 42920 - a.p_monto, nuevo: true }; }
    if (n === "nexus_ia_ficha") return demoFichaDe(a.p_platica);
    if (n === "nexus_ia_archivos") { const p = DEMO_PLATICAS.find((x) => x.id === a.p_platica);
      return { archivos: p ? p.mensajes.filter((m) => ARCHIVO.has(m.clase) && !m.media.cotizacion).map((m) => ({ id: m.id, clase: m.clase, nombre: m.media.nombre || "", de: m.de, texto: m.texto, creado: m.creado })) : [], cotizaciones: [] }; }
    if (n === "nexus_ia_mueve_etapa") {
      if (!ETAPAS.includes(a.p_etapa)) throw new Error("Esa etapa no existe.");
      const x = DEMO_EXTRA.find((y) => y.id === a.p_platica); if (x) x.etapa = a.p_etapa; else DEMO_FICHA[a.p_platica] = Object.assign(DEMO_FICHA[a.p_platica] || { monto: 0, folio: "" }, { etapa: a.p_etapa });
      return { ok: true };
    }
    if (n === "nexus_ia_guarda_ficha") {
      if (a.p_correo && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(a.p_correo)) throw new Error("Escribe un correo válido.");
      const x = DEMO_EXTRA.find((y) => y.id === a.p_platica), f = x || (DEMO_FICHA[a.p_platica] = DEMO_FICHA[a.p_platica] || { etapa: "nuevo", monto: 0, folio: "" });
      Object.assign(f, { empresa: a.p_empresa, correo: a.p_correo, notas: a.p_notas, valor: a.p_valor }); if (a.p_valor != null) f.monto = a.p_valor;
      return { ok: true };
    }
    if (n === "nexus_ia_guarda_etapas") { for (const v of Object.values(a.p || {})) if (!String(v).trim() || String(v).length > 24) throw new Error("Cada etapa lleva un nombre de 1 a 24 letras."); demoEtapas = Object.assign({}, a.p); return { ok: true }; }
    if (n === "nexus_ia_citas_config") return Object.assign({}, demoCitasCfg);
    if (n === "nexus_ia_citas") return { zona: "America/Mexico_City", libres: demoLibres(), citas: DEMO_CITAS.slice().sort((x, y) => (x.inicio < y.inicio ? -1 : 1)) };
    if (n === "nexus_ia_guarda_citas") { Object.assign(demoCitasCfg, { decidido: true, activo: !!a.p_activo, minutos: a.p_minutos, anticipacion: a.p_anticipacion, servicios: a.p_servicios }); return { ok: true }; }
    if (n === "nexus_ia_agenda") {
      if (DEMO_CITAS.some((c) => c.inicio === a.p_inicio && c.estado !== "cancelada")) throw new Error("Ya hay una cita a esa hora.");
      const pl = DEMO_PLATICAS.find((x) => x.id === a.p_platica);
      DEMO_CITAS.push({ id: "ct" + Date.now(), platica_id: a.p_platica, cliente: a.p_cliente || (pl && pl.nombre) || "", inicio: a.p_inicio, minutos: demoCitasCfg.minutos, servicio: a.p_servicio, notas: a.p_notas, estado: "agendada", hecha_por: "persona", red: pl ? pl.red : "" });
      return { ok: true };
    }
    if (n === "nexus_ia_cita_estado") { const c = DEMO_CITAS.find((x) => x.id === a.p_cita); if (c) c.estado = a.p_estado; return { ok: true }; }
    if (n === "nexus_ia_mis_mensajes") return ["Holaaa, claro que sí las tenemos", "Va que va, te las dejo listas para el viernes", "Sale, cualquier cosa aquí ando"];
    if (n === "nexus_ia_personalidad") return { personalidad: JSON.parse(JSON.stringify(demoTono)), nombre: S.negocio.nombre, giro: S.negocio.giro };
    if (n === "nexus_ia_guarda_personalidad") {
      const v = a.p || {};
      if (!TONOS[v.estilo]) throw new Error("Elige un estilo de la lista.");
      demoTono = JSON.parse(JSON.stringify(v)); return { ok: true, personalidad: demoTono };
    }
    if (n === "nexus_crea_negocio") { S.negocios = [{ id: "n1", nombre: a.p_nombre, giro: a.p_giro, plan: "pro", rol: "dueno" }]; return { ok: true, id: "n1" }; }
    return null;
  }

  // La función nuvoor-ia (Supabase): mandar, cotizar, PDF, conectar Meta y probar la IA.
  async function funcion(accion, datos) {
    if (DEMO) return demoFuncion(accion, datos || {});
    const { data } = await sb.auth.getSession();
    const tok = data && data.session && data.session.access_token;
    let r;
    try {
      r = await fetch(String(window.CONFIG.SUPABASE_URL).replace(/\/+$/, "") + "/functions/v1/nuvoor-ia", { method: "POST",
        headers: { "Content-Type": "application/json", apikey: window.CONFIG.SUPABASE_ANON_KEY, Authorization: "Bearer " + tok },
        body: JSON.stringify(Object.assign({ accion }, datos || {})) });
    } catch (e) { throw new Error("No pude hablar con la función nuvoor-ia. Revisa que esté publicada en Supabase."); }
    if (r.status === 404) throw new Error("Falta publicar la función nuvoor-ia en Supabase.");
    if (accion === "pdf" && r.ok) return r.blob();
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || j.message || "Algo falló. Intenta de nuevo.");
    return j;
  }
  const esFalta76 = (e) => /nexus_ia_|PGRST202|Could not find the function|42883/i.test(String((e && (e.message || e.code)) || "") + (e && e.code || ""));

  // Aviso con sonido cuando escribe un cliente (decisión 6: sólo en la Bandeja).
  let ultimoCliente = null, audio = null;
  function suena() {
    if (!S.sonido) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      [[880, 0], [1320, 0.13]].forEach(([f, t]) => { const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = f; o.type = "sine";
        g.gain.setValueAtTime(0.0001, audio.currentTime + t); g.gain.exponentialRampToValueAtTime(0.18, audio.currentTime + t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + t + 0.18);
        o.connect(g); g.connect(audio.destination); o.start(audio.currentTime + t); o.stop(audio.currentTime + t + 0.2); });
    } catch (e) { /* sin audio */ }
  }
  function revisaNuevos() {
    const t = Math.max(0, ...((S.bandeja && S.bandeja.platicas) || []).map((p) => (p.ultimo_cliente ? Date.parse(p.ultimo_cliente) : 0)));
    if (ultimoCliente != null && t > ultimoCliente) suena();
    ultimoCliente = t;
  }
  async function cargaBandeja(silencio) {
    if (!S.negocio) return;
    try {
      S.bandeja = await rpc("nexus_ia_bandeja", { p_negocio: S.negocio.id, p_filtro: S.filtro });
      // Fotos de perfil de Messenger e Instagram (SQL 91). Sin ese SQL se queda la inicial.
      try { S.fotos = (await rpc("nexus_ia_fotos", { p_negocio: S.negocio.id })) || {}; } catch (e) { S.fotos = S.fotos || {}; }
      revisaNuevos();
      S.falta76 = false;
      if (S.abierta) { S.hilo = await rpc("nexus_ia_mensajes", { p_platica: S.abierta }); await cargaProgramados(); if (MK) await MK.cargaHilo(S.abierta); }
    } catch (e) {
      if (esFalta76(e)) { S.falta76 = true; S.bandeja = null; } else if (!silencio) { S.msg = leeError(e); S.mal = true; }
    }
  }
  async function cargaEquipo() {
    try { S.equipo = await rpc("nexus_ia_equipo", { p_negocio: S.negocio.id }); S.falta78 = false; }
    catch (e) { if (esFalta76(e)) S.falta78 = true; else aviso(leeError(e), true); }
    if (esDueno()) await cargaReparto();
  }
  async function cargaPersonas() {
    try { S.personas = await rpc("nexus_ia_personas", { p_negocio: S.negocio.id }); } catch (e) { S.personas = null; }
  }
  async function cargaHorario() {
    try { S.horario = await rpc("nexus_ia_horario", { p_negocio: S.negocio.id }); S.falta79 = false; }
    catch (e) { if (esFalta76(e)) S.falta79 = true; else aviso(leeError(e), true); }
  }
  async function cargaResumen() {
    try { S.resumen = await rpc("nexus_ia_resumen", { p_negocio: S.negocio.id, p_dias: S.dias }); S.falta79 = false; }
    catch (e) { if (esFalta76(e)) S.falta79 = true; else aviso(leeError(e), true); }
  }
  async function cargaMedidor() {
    if (!esDueno()) { S.medidor = null; return; }
    try { S.medidor = await rpc("nexus_ia_medidor", { p_negocio: S.negocio.id }); } catch (e) { S.medidor = null; }
  }
  async function cargaPasos() {
    if (!esDueno() || pasosOcultos()) { S.pasos = null; return; }
    try { S.pasos = await rpc("nexus_ia_primeros_pasos", { p_negocio: S.negocio.id }); } catch (e) { S.pasos = null; }
  }
  const llavePasos = () => "nuvoor-ia-pasos-" + (S.negocio && S.negocio.id);
  const pasosOcultos = () => { try { return localStorage.getItem(llavePasos()) === "no"; } catch (e) { return false; } };
  const probado = () => { try { return localStorage.getItem(llavePasos() + "-probado") === "si"; } catch (e) { return false; } };
  async function cargaSupervisor() {
    try { S.supervisor = await rpc("nexus_ia_supervisor", { p_negocio: S.negocio.id, p_dias: S.diasSup }); S.falta85 = false; }
    catch (e) { if (esFalta76(e)) S.falta85 = true; else aviso(leeError(e), true); }
  }
  async function cargaEnvios() {
    try { S.envios = await rpc("nexus_ia_envios", { p_negocio: S.negocio.id }); S.falta92 = false; }
    catch (e) { if (esFalta76(e)) S.falta92 = true; else aviso(leeError(e), true); }
    if (!S.envNuevo) S.envNuevo = { paso: 1, etapas: [], etiquetas: [], dias: 0, plantilla: "", nombre: "" };
    if (!S.falta92 && !S.envNuevo.aud) await cuentaAudiencia();
  }
  async function cuentaAudiencia() {
    const n = S.envNuevo; try { n.aud = await rpc("nexus_ia_audiencia", { p_negocio: S.negocio.id, p_filtros: { etapas: n.etapas, etiquetas: n.etiquetas, dias: n.dias } }); } catch (e) { n.aud = null; }
  }
  // Manda por grupos mientras la página siga abierta y quede cupo del día.
  async function correEnvio(id) {
    if (S.corriendo) return; S.corriendo = id; pinta();
    try {
      for (let i = 0; i < 200; i++) {
        const r = await funcion("envio_manda", { envio: id });
        await cargaEnvios(); pinta();
        if (r.error && /forma de pago/.test(r.error)) { aviso(r.error, true); break; }
        if (!r.quedan) { aviso("Listo, el envío terminó."); break; }
        if (!r.cupo) { aviso("Llegaste al tope de hoy. Los demás salen cuando vuelvas a abrir este envío mañana."); break; }
        if (!r.enviados && !r.fallidos) break;
      }
    } catch (e) { aviso(leeError(e), true); }
    S.corriendo = null; await cargaEnvios(); pinta();
  }
  async function cargaPedidos() {
    try { S.pedidos = await rpc("nexus_ia_pedidos", { p_negocio: S.negocio.id }); S.falta84 = false; }
    catch (e) { if (esFalta76(e)) S.falta84 = true; else aviso(leeError(e), true); }
  }
  async function cargaCobro() {
    try { S.cobro = await rpc("nexus_ia_cobro", { p_negocio: S.negocio.id }) || {}; S.falta84 = false; }
    catch (e) { if (esFalta76(e)) S.falta84 = true; S.cobro = null; }
  }
  async function cargaEmbudo() {
    try { S.embudo = await rpc("nexus_ia_embudo", { p_negocio: S.negocio.id, p_red: S.redEmbudo || "todas" }); S.falta82 = false; }
    catch (e) { if (esFalta76(e)) S.falta82 = true; else aviso(leeError(e), true); }
    await cargaAnuncios();
  }
  // SQL 95 (Nuvoor CRM). Sin ese SQL se avisa al dueño y lo demás sigue igual.
  async function cargaAnuncios() {
    try { S.anuncios = await rpc("nexus_ia_anuncios", { p_negocio: S.negocio.id, p_mes: S.anunMes || null, p_red: S.anunRed || "todas" }); S.falta95 = false; }
    catch (e) { S.anuncios = null; if (esFalta76(e)) S.falta95 = true; }
  }
  async function cargaProgramados() {
    if (!S.abierta) { S.prog = null; return; }
    try { S.prog = await rpc("nexus_ia_programados", { p_platica: S.abierta }); S.falta95 = false; }
    catch (e) { S.prog = null; if (esFalta76(e)) S.falta95 = true; }
  }
  async function cargaReparto() {
    try { S.reparto = await rpc("nexus_ia_reparto", { p_negocio: S.negocio.id }); S.falta95 = false; }
    catch (e) { S.reparto = null; if (esFalta76(e)) S.falta95 = true; }
  }
  async function abreFicha(id) {
    try { S.ficha = await rpc("nexus_ia_ficha", { p_platica: id }); S.falta82 = false;
      try { S.ficha.archivos = (await rpc("nexus_ia_archivos", { p_platica: id }) || {}).archivos || []; } catch (e) { S.ficha.archivos = null; } }
    catch (e) { if (esFalta76(e)) { S.falta82 = true; S.ficha = null; aviso("Falta correr el SQL 82 en Lab → Base de datos para ver la ficha del cliente.", true); } else aviso(leeError(e), true); }
  }
  async function cargaPersonalidad() {
    try { const r = await rpc("nexus_ia_personalidad", { p_negocio: S.negocio.id }); S.personalidad = tonoCompleto(r && r.personalidad); S.falta81 = false; S.pruebaTono = null; }
    catch (e) { if (esFalta76(e)) S.falta81 = true; else aviso(leeError(e), true); }
  }
  // Citas (SQL 88). Sin el SQL no se ve el menú de Citas.
  async function cargaCitasCfg() {
    try { S.citasCfg = await rpc("nexus_ia_citas_config", { p_negocio: S.negocio.id }); S.falta88 = false; }
    catch (e) { S.citasCfg = null; if (esFalta76(e)) S.falta88 = true; }
  }
  async function cargaCitas() {
    await cargaCitasCfg();
    const r = rangoCal();
    try { S.citas = await rpc("nexus_ia_citas", { p_negocio: S.negocio.id, p_desde: r.desde, p_dias: r.dias }); }
    catch (e) { S.citas = null; if (!esFalta76(e)) aviso(leeError(e), true); }
  }
  async function cargaAjuste() {
    if (S.ajuste === "canales" || S.ajuste === "nuvoor") return cargaCanales();
    if (S.ajuste === "citas") return cargaCitasCfg();
    if (S.ajuste === "horarios") return cargaHorario();
    if (S.ajuste === "personalidad") return cargaPersonalidad();
    if (S.ajuste === "cobro") return cargaCobro();
    if (S.ajuste === "mockups") return MK && MK.cargaAjuste();
    if (S.ajuste === "supervisor") return cargaSupervisor();
    if (S.ajuste === "resumen") return cargaResumen();
    return cargaEquipo();
  }
  async function cargaCanales() {
    try { S.canales = await rpc("nexus_ia_canales", { p_negocio: S.negocio.id }); S.falta76 = false; }
    catch (e) { if (esFalta76(e)) S.falta76 = true; else { S.msg = leeError(e); S.mal = true; } }
    await cargaMedidor();
    try { S.meta = await funcion("estado", { negocio: S.negocio.id }); } catch (e) { S.meta = { error: e.message }; }
  }
  let reloj = null, ultimaVencida = 0;
  // Con horario: si ya pasó la espera de alguna plática, pide a la función que conteste (como mucho cada minuto).
  async function revisaVencidas() {
    const b = S.bandeja; if (!b || !b.horario || !b.horario.activo) return false;
    const ya = (b.platicas || []).some((p) => p.espera_hasta && Date.parse(p.espera_hasta) <= Date.now());
    if (!ya || Date.now() - ultimaVencida < 55000) return false;
    ultimaVencida = Date.now();
    try { const r = await funcion("vencidas", { negocio: S.negocio.id }); return !!(r && r.contestadas); } catch (e) { return false; }
  }
  function vigila() {
    clearInterval(reloj);
    if (DEMO) return;   // el ejemplo vive en memoria: no hay nada que revisar
    reloj = setInterval(async () => {
      if (DEMO || S.modo !== "app" || S.vista !== "bandeja" || S.sub !== "platicas" || document.hidden || S.enviando) return;
      const antes = JSON.stringify([S.bandeja, S.hilo]);
      if (await revisaVencidas()) await cargaBandeja(true);
      await cargaBandeja(true);
      if (JSON.stringify([S.bandeja, S.hilo]) !== antes) pinta();
    }, 7000);
  }

  // Ventana oficial de Meta (SDK de Facebook): registro integrado de WhatsApp e inicio para Messenger e Instagram.
  function cargaFB(appId, version) {
    if (window.FB) return Promise.resolve();
    return new Promise((ok, mal) => {
      window.fbAsyncInit = () => { window.FB.init({ appId, autoLogAppEvents: true, xfbml: false, version: version || "v26.0" }); ok(); };
      const s = document.createElement("script");
      s.src = "https://connect.facebook.net/es_LA/sdk.js"; s.async = true; s.defer = true; s.crossOrigin = "anonymous";
      s.onerror = () => mal(new Error("No pude abrir la ventana de Meta. Revisa tu internet o el bloqueador de anuncios."));
      document.head.appendChild(s);
    });
  }
  async function conectaMeta(cual) {
    const m = S.meta || {};
    if (!m.app_id) return aviso("Falta configurar la app de Meta en Supabase (META_APP_ID y META_APP_SECRET).", true);
    if (cual === "whatsapp" && !m.config_id) return aviso("Falta el registro integrado de WhatsApp en Supabase (META_ES_CONFIG_ID).", true);
    try { await cargaFB(m.app_id, m.version); } catch (e) { return aviso(e.message, true); }
    let wa = null;
    const oye = (ev) => {
      if (!/^https:\/\/([a-z0-9-]+\.)?facebook\.com$/.test(ev.origin)) return;
      try {
        const d = typeof ev.data === "string" ? JSON.parse(ev.data) : ev.data;
        // Registro v5: FINISH (número nuevo) o FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING (el número que ya usa en su celular).
        if (d && d.type === "WA_EMBEDDED_SIGNUP") wa = /^FINISH/.test(d.event) ? Object.assign({}, d.data || {}, { coexistencia: d.event === "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING" }) : { cancelado: true };
      } catch (e) { /* otros avisos de Meta */ }
    };
    const termina = (fn) => setTimeout(async () => {
      window.removeEventListener("message", oye);
      S.ocupado = true; pinta();
      try { aviso(await fn()); } catch (e) { aviso(e.message, true); }
      S.ocupado = false; await cargaCanales(); pinta();
    }, 500);
    if (cual === "whatsapp") {
      window.addEventListener("message", oye);
      window.FB.login((resp) => termina(async () => {
        const code = resp && resp.authResponse && resp.authResponse.code;
        if (!code || !wa || wa.cancelado || !(wa.phone_number_id || (wa.phone_number_ids || []).length)) throw new Error("No se terminó la conexión con WhatsApp. Puedes intentar otra vez.");
        const r = await funcion("conectar_whatsapp", { negocio: S.negocio.id, code, waba_id: wa.waba_id || "", messaging_account_ids: wa.messaging_account_ids || [],
          phone_number_id: wa.phone_number_id || (wa.phone_number_ids || [])[0], coexistencia: !!wa.coexistencia });
        return "Listo, conecté WhatsApp: " + r.nombre + "." + (r.aviso ? " " + r.aviso : "");
      }), { config_id: m.config_id, response_type: "code", override_default_response_type: true, extras: { version: "v5" } });
    } else {
      const ig = cual === "instagram";
      const opciones = m.login_config_id ? { config_id: m.login_config_id, response_type: "code", override_default_response_type: true }
        : { scope: "pages_show_list,pages_messaging,pages_manage_metadata,business_management" + (ig ? ",instagram_basic,instagram_manage_messages" : "") };
      window.FB.login((resp) => termina(async () => {
        const a = resp && resp.authResponse;
        if (!a) throw new Error("No se terminó la conexión con " + (ig ? "Instagram" : "Messenger") + ". Puedes intentar otra vez.");
        const r = await funcion("conectar_paginas", { negocio: S.negocio.id, token: a.accessToken || "", code: a.code || "", solo: cual });
        return "Listo, conecté: " + r.conectados.join(", ") + ".";
      }), opciones);
    }
  }

  async function arranca() {
    document.title = NOMBRE;
    if (DEMO) { S.sesion = { user: { email: "demo" } }; return abre(); }
    if (!window.supabase || !window.CONFIG) { S.modo = "sin_conexion"; return pinta(); }
    sb = window.supabase.createClient(window.CONFIG.SUPABASE_URL, window.CONFIG.SUPABASE_ANON_KEY);
    const { data } = await sb.auth.getSession();
    S.sesion = data && data.session;
    if (!S.sesion) { S.modo = "entrar"; return pinta(); }
    return abre();
  }

  async function abre() {
    try {
      // Si alguien te invitó a su equipo (SQL 78), entras a su negocio. Sin el SQL 78 no pasa nada.
      if (!DEMO) { try { await rpc("nexus_ia_acepta_invitaciones"); } catch (e) { /* sin SQL 78 */ } }
      const r = await rpc("nexus_mis_negocios");
      if (!r || !r.acceso) { S.modo = "sin_acceso"; return pinta(); }
      S.negocios = r.negocios || [];
      if (!S.negocios.length) { S.modo = "crear"; return pinta(); }
      S.negocio = S.negocios[0];
      S.modo = "app";
      await cargaNegocio();
    } catch (e) { const t = leeError(e); S.modo = t === "falta_sql" ? "falta_sql" : "error"; S.error = t; pinta(); }
  }

  async function cargaNegocio() {
    try {
      S.base = await rpc("nexus_base_de", { p_negocio: S.negocio.id }) || [];
      S.uso = esDueno() ? await rpc("nexus_uso_de", { p_negocio: S.negocio.id }) : null;
    } catch (e) { aviso(leeError(e), true); return; }
    if (!esDueno() && (S.vista === "plan" || S.vista === "ajustes")) S.vista = "bandeja";
    await cargaCitasCfg();
    await cargaBandeja();
    await cargaPersonas();
    await cargaMedidor();
    await cargaPasos();
    if (S.vista === "plan") await cargaCanales();
    if (S.vista === "ajustes") await cargaAjuste();
    if (S.vista === "citas") await cargaCitas();
    vigila();
    pinta();
  }

  /* ---------- pantallas ---------- */
  const figura = () => A.LOGO
    ? `<picture>${A.LOGO_QUIETO ? `<source srcset="${esc(A.LOGO_QUIETO)}" media="(prefers-reduced-motion: reduce)">` : ""}<img src="${esc(A.LOGO)}" alt="" width="128" height="128" decoding="async"></picture>`
    : `<span>${esc(A.SIGLAS || NOMBRE.slice(0, 2).toLowerCase())}</span>`;
  const logo = () => `<div class="marca"><div class="orb" aria-hidden="true">${figura()}</div><div><b>${esc(NOMBRE)}</b><small>${esc(S.negocio ? S.negocio.nombre : "Privado")}</small></div></div>`;

  function puerta(cuerpo) { return `<div class="puerta"><div class="tarj">${logo()}${cuerpo}</div></div>`; }

  function vEntrar() {
    return puerta(`<h1>Entra a ${esc(NOMBRE)}</h1>
      <div class="sub">${esc(NOMBRE)} es privado mientras lo probamos. Entra con el correo que tiene acceso.</div>
      ${S.msg ? `<div class="msg${S.mal ? " mal" : ""}">${esc(S.msg)}</div>` : ""}
      <form data-f="entrar" style="display:flex;flex-direction:column;gap:10px">
        <label class="campo">Correo<input name="correo" type="email" autocomplete="email" required></label>
        <label class="campo">Contraseña<input name="clave" type="password" autocomplete="current-password" required></label>
        <button class="btn pri" ${S.ocupado ? "disabled" : ""}>${S.ocupado ? "Entrando…" : "Entrar"}</button>
      </form>
      <div class="sub">Es la misma cuenta de Nuvoor. Si todavía no tienes una, <a href="../acceso.html">créala en Nuvoor</a>.</div>`);
  }

  function vCrear() {
    return puerta(`<h1>Tu negocio en ${esc(NOMBRE)}</h1>
      <div class="sub">Con el nombre y el giro, ${esc(NOMBRE)} sabe qué preguntarte para armar la base de tu negocio.</div>
      ${S.msg ? `<div class="msg${S.mal ? " mal" : ""}">${esc(S.msg)}</div>` : ""}
      <form data-f="crear" style="display:flex;flex-direction:column;gap:10px">
        <label class="campo">Nombre del negocio<input name="nombre" maxlength="80" required></label>
        <label class="campo">¿A qué se dedica?<input name="giro" maxlength="60" placeholder="Por ejemplo: organizador de expos, nutrióloga, imprenta"></label>
        <label class="campo">Tu nombre<input name="minombre" maxlength="60"></label>
        <button class="btn pri" ${S.ocupado ? "disabled" : ""}>Crear mi negocio</button>
      </form>`);
  }

  const vSinAcceso = () => puerta(`<h1>${esc(NOMBRE)} todavía es privado</h1>
    <div class="sub">Por ahora sólo entran las cuentas que autoriza Nuvoor. Si te invitaron, pide que agreguen tu correo.</div>
    <button class="btn" data-a="salir">Salir</button>`);
  const vFaltaSql = () => puerta(`<h1>Falta un paso en la base de datos</h1>
    <div class="sub">Para abrir ${esc(NOMBRE)} hay que correr el SQL 75 en Lab → Base de datos.</div>`);
  const vError = () => puerta(`<h1>No pude abrir ${esc(NOMBRE)}</h1><div class="msg mal">${esc(S.error || "")}</div><button class="btn" data-a="recarga">Intentar de nuevo</button>`);

  function vApp() {
    const nav = [["bandeja", "Bandeja"], ["embudo", "Embudo"]].concat(S.citasCfg && S.citasCfg.activo ? [["citas", "Citas"]] : [], [["pedidos", "Pedidos"]], esDueno() ? [["envios", "Envíos"]] : [], [["negocio", "Mi negocio"]], esDueno() ? [["plan", "Plan"], ["ajustes", "Ajustes"]] : []);
    // En el celular la barra de abajo lleva 4 botones y «Más»; el resto va en la hoja de «Más».
    const masLista = nav.length > 5 ? nav.slice(4) : [];
    const cuerpo = S.vista === "citas" ? vCitas() : S.vista === "pedidos" ? vPedidos() : S.vista === "embudo" ? vEmbudo() : S.vista === "negocio" ? vNegocio() : S.vista === "plan" ? vPlan() : S.vista === "ajustes" ? vAjustes() : S.vista === "envios" ? vEnvios() : vBandeja();
    // La entrada animada sólo cuando cambia de pantalla (no cada vez que llega un mensaje).
    const entra = S.vista !== ultimaVista; ultimaVista = S.vista;
    const iconos = { envios: "M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1zM15 9a3 3 0 0 1 0 6M18 6a7 7 0 0 1 0 12", citas: "M5 6h14v14H5zM5 10h14M9 4v4M15 4v4M9 14h2", pedidos: "M5 7h14l-1.5 12h-11zM9 7V5a3 3 0 0 1 6 0v2", embudo: "M4 5h16l-6 7v6l-4 2v-8z", bandeja: "M4 13h4l2 3h4l2-3h4M4 13l2.5-7h11L20 13v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z", negocio: "M4 20V9l8-5 8 5v11M9 20v-6h6v6", plan: "M8 12h8M12 8v8M4 12a8 8 0 1 0 16 0 8 8 0 0 0-16 0",
      ajustes: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" };
    return `<div class="nx"><nav class="lado" aria-label="Menú de ${esc(NOMBRE)}">${logo()}
      <div class="menu">${nav.map(([v, t], i) => `<button class="nav${masLista.length && i >= 4 ? " extra" : ""}" data-v="${v}" ${S.vista === v ? 'aria-current="page"' : ""}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${iconos[v]}"/></svg><span>${t}</span>${v === "bandeja" && S.bandeja && S.bandeja.cuentas && S.bandeja.cuentas.persona ? `<i class="cuenta">${S.bandeja.cuentas.persona}</i>` : ""}</button>`).join("")}${masLista.length ? `<button class="nav mas" data-a="mas" aria-expanded="${S.masAbierto ? "true" : "false"}" ${masLista.some(([v]) => v === S.vista) ? 'aria-current="page"' : ""}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 11a1 1 0 1 1 0 2a1 1 0 1 1 0-2zM12 11a1 1 0 1 1 0 2a1 1 0 1 1 0-2zM19 11a1 1 0 1 1 0 2a1 1 0 1 1 0-2z"/></svg><span>Más</span></button>` : ""}</div>
      <div class="privado"><b>Privado.</b> Sólo lo ven las cuentas que autoriza Nuvoor mientras lo probamos.${DEMO ? " Datos de ejemplo." : ""}
        ${DEMO ? "" : '<br><button class="salir" data-a="salir">Salir</button>'}</div>
      <div class="olas" aria-hidden="true"><svg viewBox="0 0 440 120" preserveAspectRatio="none"><path class="o1" d="M0 60 C55 30 110 30 165 60 S275 90 330 60 S440 30 440 60 V120 H0Z"/><path class="o2" d="M0 75 C55 50 110 100 165 75 S275 50 330 75 S440 100 440 75 V120 H0Z"/></svg></div>
    </nav><main class="${entra ? "entra" : ""}">${S.msg ? `<div class="msg${S.mal ? " mal" : ""}" role="status">${esc(S.msg)}</div>` : ""}${cuerpo}</main>${S.ficha ? vFicha() : ""}${S.masAbierto && masLista.length ? vMas(masLista, iconos) : ""}</div>`;
  }

  function vMas(lista, iconos) {
    return `<div class="mas-fondo" data-a="mas-cierra"></div><div class="mas-hoja" role="dialog" aria-label="Más opciones">
      ${lista.map(([v, t]) => `<button class="mas-op" data-v="${v}" ${S.vista === v ? 'aria-current="page"' : ""}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${iconos[v]}"/></svg><span>${t}</span></button>`).join("")}
      ${DEMO ? "" : '<button class="mas-op salir" data-a="salir"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/></svg><span>Salir</span></button>'}
    </div>`;
  }

  const HORA = new Intl.DateTimeFormat("es-MX", { hour: "numeric", minute: "2-digit", timeZone: "America/Mexico_City" });
  const DIA = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", timeZone: "America/Mexico_City" });
  const cuando = (t) => { if (!t) return ""; const d = new Date(t); return Date.now() - d < 864e5 ? HORA.format(d) : DIA.format(d); };
  const iniciales = (n) => { const w = String(n || "").replace(/\(.*?\)/g, "").trim().split(/\s+/).filter(Boolean);
    const largas = w.filter((x) => x.length > 2 || /^\+?\d/.test(x));
    return ((largas.length ? largas : w).map((x) => x.replace(/^\+/, "")[0] || "").join("").slice(0, 2) || "?").toUpperCase(); };
  const fotoDe = (id) => { const f = S.fotos && S.fotos[id]; return typeof f === "string" && (/^https:\/\//.test(f) || (DEMO && /^data:image\/svg\+xml,/.test(f))) ? f : ""; };
  const avatar = (id, red, nombre, clase) => { const f = fotoDe(id);
    return `<span class="av${clase ? " " + clase : ""}" style="background:${(RED[red] || [])[2] || "#6b7290"}">${esc(iniciales(nombre))}${f ? `<img class="foto" src="${esc(f)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ""}${icono(red, "mini")}</span>`; };
  // El cliente escribió después de lo último que se le contestó y la IA está en pausa en esa plática: nadie le va a contestar solo.
  const teEspera = (p) => p && !p.ia_activa && p.ultimo_cliente && Date.parse(p.ultimo_cliente) >= Date.parse(p.ultimo_mensaje || 0) - 1000;
  const icono = (red, extra) => { const r = RED[red] || ["", "?", "#6b7290"]; return `<span class="ic${extra ? " " + extra : ""}" style="background:${r[2]}" title="${esc(r[0])}" aria-label="${esc(r[0])}">${glifo(red)}</span>`; };
  const fuente = (red) => RED[red] ? `<span class="pill fuente" style="--rc:${RED[red][2]}">${glifo(red)}${RED[red][0]}</span>` : "";

  /* ---------- Primeros pasos (SQL 87) ---------- */
  function vPasos() {
    const p = S.pasos; if (!p || S.sub === "probar") return "";
    const pasos = [
      [p.canal, "Conecta WhatsApp, Messenger o Instagram", "aj-canales", "Conectar"],
      [p.base && p.precios, "Llena tu base con al menos 3 respuestas y tus precios", "negocio", "Abrir mi base"],
      [probado(), "Pruébalo como cliente", "probar", "Probar"],
      [p.personalidad, "Elige cómo habla " + ASIS, "aj-personalidad", "Elegir"],
      [p.horario, "Pon el horario de tu equipo", "aj-horarios", "Poner horario"],
      [p.citas || (S.citasCfg && S.citasCfg.decidido), "¿Tu negocio agenda citas?", "citas", ""],
      [p.cobro, "Escribe tu forma de pago", "aj-cobro", "Escribir"],
      [p.equipo, "Invita a tu equipo", "aj-usuarios", "Invitar"]];
    const listos = pasos.filter((x) => x[0]).length;
    if (listos === pasos.length) return "";
    return `<section class="tarj pasos" aria-label="Primeros pasos"><div class="cabtarj"><h2>Primeros pasos</h2><span class="sub">${listos} de ${pasos.length} listos</span>
        <button class="btn mini" data-a="pasos-oculta">Ocultar</button></div>
      <div class="barra-pasos" role="progressbar" aria-valuemin="0" aria-valuemax="${pasos.length}" aria-valuenow="${listos}"><i style="width:${Math.round(listos / pasos.length * 100)}%"></i></div>
      <ol>${pasos.map(([ok, t, ir, b]) => `<li class="${ok ? "hecho" : ""}"><span class="pmarca" aria-hidden="true">${ok ? "✓" : ""}</span><span>${esc(ok && ir === "citas" ? (S.citasCfg && S.citasCfg.activo ? "Agendas citas: ya aparecen en el menú" : "No agendas citas") : t)}${ok ? '<span class="sr"> (listo)</span>' : ""}</span>${ok ? "" : ir === "citas" ? `<span class="si-no"><button class="btn mini pri" data-a="pasos-citas" data-si="1">Sí</button><button class="btn mini" data-a="pasos-citas" data-si="0">No</button></span>` : `<button class="btn mini" data-ir="${ir}">${b}</button>`}</li>`).join("")}</ol></section>`;
  }

  function vBandeja() {
    const b = S.bandeja;
    const sub = S.falta76 ? `Falta correr el SQL 76 en Lab → Base de datos para recibir mensajes de Meta.`
      : b && b.canales ? `${b.canales} ${b.canales === 1 ? "canal conectado" : "canales conectados"}. ${b.ia_sola ? esc(ASIS) + " contesta sola y te pasa lo que no sabe." : esc(ASIS) + " propone y alguien de tu equipo manda."}`
      : `Todavía no hay canales conectados. ${esDueno() ? "Conéctalos en Ajustes → Conectar redes sociales." : "El dueño los conecta en Ajustes → Conectar redes sociales."}`;
    const tabs = `<div class="chips" role="group" aria-label="Bandeja">${[["platicas", "Pláticas"], ["probar", "Pruébalo como cliente"]].map(([k, t]) => `<button class="chip" data-sub="${k}" aria-pressed="${S.sub === k}">${t}</button>`).join("")}</div>`;
    return `<div class="cab"><div><h1>Bandeja</h1><div class="sub">${sub}</div></div>${tabs}</div>${vTurno()}${vAvisoWA()}${vPasos()}${S.sub === "probar" ? vProbar() : vPlaticas()}`;
  }

  // La barra del turno: en horario o no, «Hoy trabajo» y el sonido.
  function vTurno() {
    const h = S.bandeja && S.bandeja.horario;
    const son = `<button class="chip" data-a="sonido" aria-pressed="${S.sonido}" title="Suena cuando escribe un cliente">${S.sonido ? "Sonido encendido" : "Sonido apagado"}</button>`;
    if (!h || !h.activo) return `<div class="turno"><span class="sub">${h ? `Sin horario: ${esc(ASIS)} contesta de inmediato.${esDueno() ? " Puedes poner tu horario en Ajustes." : ""}` : ""}</span>${son}</div>`;
    const t = { en_horario: [`Si nadie contesta en ${h.espera} min, ${esc(ASIS)} contesta lo que está en tu base.`, "ok"],
                fuera_horario: [`${esc(ASIS)} contesta y cotiza con los precios de tu base.`, "ia"],
                nadie_hoy: [`Nadie marcó que trabaja hoy. ${esc(ASIS)} contesta como fuera de horario.`, "aviso"] }[h.modo] || ["", ""];
    return `<div class="turno"><span class="pill ${t[1]}">${{ en_horario: "En horario", fuera_horario: "Fuera de horario", nadie_hoy: "Nadie trabaja hoy" }[h.modo] || ""}</span><span class="sub">${t[0]}</span>
      <button class="chip" data-a="hoy" aria-pressed="${h.trabajo_hoy}">${h.trabajo_hoy ? "Hoy trabajo" : "Hoy no trabajo"}</button>${son}</div>`;
  }

  // Al 80% y al 100% de las respuestas gratis de WhatsApp (decisión 7): sólo avisa, no corta nada.
  const usoWA = (n) => { const g = (S.medidor && S.medidor.gratis) || 1000; return { pct: Math.round(n.enviadas / g * 100), extra: Math.max(0, n.enviadas - g), gratis: g }; };
  function vAvisoWA() {
    const m = S.medidor; if (!m || !esDueno()) return "";
    const n = (m.numeros || []).filter((x) => !x.prueba && usoWA(x).pct >= 80); if (!n.length) return "";
    return n.map((x) => { const u = usoWA(x); return `<div class="msg aviso">${u.pct >= 100
      ? `${esc(x.nombre || "Tu número de WhatsApp")} ya pasó las ${u.gratis.toLocaleString("es-MX")} respuestas gratis del mes. Meta cobra cada respuesta extra a la tarjeta de tu negocio; no cortamos nada.`
      : `${esc(x.nombre || "Tu número de WhatsApp")} lleva ${x.enviadas.toLocaleString("es-MX")} de ${u.gratis.toLocaleString("es-MX")} respuestas gratis del mes (${u.pct}%).`} Míralo en Ajustes → Conectar redes sociales.</div>`; }).join("");
  }

  function vPlaticas() {
    if (S.falta76) return `<div class="tarj sub">Cuando corras el SQL 76, aquí llegan las pláticas de WhatsApp, Messenger e Instagram. Mientras, usa «Pruébalo como cliente».</div>`;
    const b = S.bandeja; if (!b) return `<div class="tarj sub">Abriendo la bandeja…</div>`;
    const c = b.cuentas || {};
    const filtros = [["todas", "Todas", c.todas], ["prospecto", "Prospectos", c.prospecto], ["solo_info", "Sólo info", c.solo_info], ["persona", "Necesitan persona", c.persona]];
    const todas = b.platicas || [];
    const porRed = (k) => todas.filter((p) => p.red === k).length;
    if (S.red !== "todas" && !RED[S.red]) S.red = "todas";
    const redes = `<div class="redes" role="group" aria-label="Filtrar por red social"><button class="red" data-red="todas" aria-pressed="${S.red === "todas"}"><span class="nom">Todas las redes</span><span class="cor">Todas</span> <b>${todas.length}</b></button>${
      Object.keys(RED).map((k) => k === "tiktok" ? `<button class="red" style="--rc:${RED[k][2]}" disabled title="${RED[k][0]}: pronto" aria-label="${RED[k][0]}: pronto">${icono(k)}<span class="nom">${RED[k][0]}</span> <small>Pronto</small></button>`
        : `<button class="red" data-red="${k}" style="--rc:${RED[k][2]}" aria-pressed="${S.red === k}" aria-label="${RED[k][0]}: ${porRed(k)}">${icono(k)}<span class="nom">${RED[k][0]}</span> <b>${porRed(k)}</b></button>`).join("")}</div>`;
    const lista = todas.filter((p) => S.red === "todas" || p.red === S.red).map((p) => `<button class="pl${S.abierta === p.id ? " sel" : ""}" data-pl="${esc(p.id)}">
        ${avatar(p.id, p.red, p.nombre || p.telefono)}
        <span class="tx"><b>${esc(p.nombre || p.telefono || "Cliente de " + ((RED[p.red] || [])[0] || ""))}</b><small>${esc(p.ultimo_texto)}</small>
          <span class="et">${fuente(p.red)}${atiende(p.id) ? `<span class="pill quien">${atiende(p.id) === "tú" ? "La atiendes tú" : "Atiende " + esc(atiende(p.id))}</span>` : ""}${p.necesita_persona ? '<span class="pill aviso">Necesita persona</span>' : teEspera(p) ? '<span class="pill aviso">Te espera</span>' : ""}<span class="pill${p.etiqueta === "solo_info" ? "" : p.etiqueta === "cotizado" ? " ia" : " ok"}">${ETIQUETA[p.etiqueta] || p.etiqueta}</span>${p.ia_activa ? "" : '<span class="pill">La tomó tu equipo</span>'}${espera(p)}</span></span>
        <span class="hr">${esc(cuando(p.ultimo_mensaje))}${p.no_leidos ? `<i>${p.no_leidos}</i>` : ""}</span></button>`).join("");
    return `<div class="cifras" role="group" aria-label="Filtro de prospectos">${filtros.map(([k, t, n]) => `<button class="cifra c-${k}" data-fil="${k}" aria-pressed="${S.filtro === k}"><b>${n || 0}</b><span>${t}</span></button>`).join("")}</div>${redes}
      <div class="bandeja${S.hilo ? " abierta" : ""}"><section class="tarj lista" aria-label="Pláticas">${lista || `<div class="sub">${S.red !== "todas" && S.filtro === "todas" ? "Todavía no hay pláticas de " + RED[S.red][0] + "." : S.filtro === "todas" ? "Cuando te escriban por WhatsApp, Messenger o Instagram, las pláticas aparecen aquí." : "No hay pláticas con este filtro."}</div>`}</section>
      <section class="tarj hilo" aria-label="Plática">${S.hilo ? vHilo() : '<div class="sub vacio">Elige una plática para verla y contestar.</div>'}</section></div>`;
  }

  // Cuánto falta para que entre la IA (SQL 79).
  function espera(p) {
    if (!p.espera_hasta) return "";
    const min = Math.ceil((Date.parse(p.espera_hasta) - Date.now()) / 60000);
    return `<span class="pill espera">${min > 0 ? `${esc(ASIS)} en ${min} min` : `${esc(ASIS)} contesta ya`}</span>`;
  }

  function vMensaje(m, animar) {
    const nuevo = animar && !vistos.has(m.id) ? " nuevo" : "";
    vistos.add(m.id);
    const t = esc(m.texto);
    const que = { imagen: "Foto", audio: "Audio", video: "Video", documento: "Archivo", ubicacion: "Ubicación", sticker: "Sticker", contacto: "Contacto", reaccion: "Reacción", otro: "Mensaje" }[m.clase];
    const estado = m.de === "cliente" ? "" : m.estado === "fallo" ? `<em class="mal">No se mandó: ${esc(m.error || "Meta no lo aceptó")}</em>`
      : { pendiente: "<em>Mandando…</em>", enviado: "<em>Enviado</em>", entregado: "<em>Entregado</em>", leido: "<em>Leído</em>" }[m.estado] || "";
    const hora = `<em>${esc(cuando(m.creado))}</em>`;
    const conArchivo = !(m.media && m.media.cotizacion) && (ARCHIVO.has(m.clase) || (m.media && (m.media.ruta || m.media.mockup)));
    const ver = conArchivo ? `<button class="btn mini" data-a="archivo" data-id="${esc(m.id)}">Ver${m.media && m.media.mockup ? " mockup" : ""}</button>` : "";
    const mkr = MK && MK.enMensaje(m);   // con el SQL 180: foto real y link
    const mock = mkr ? mkr.boton : m.de === "cliente" && m.clase === "imagen" ? `<button class="btn mini" data-a="mockup" data-id="${esc(m.id)}">Hacer mockup con este logo</button>` : "";
    if (m.de === "cliente") return `<div class="m cli${nuevo}">${que && m.clase !== "texto" ? `<span class="pill">${que}</span> ` : ""}${t}${ver || mock ? `<div class="archivo-acc">${ver}${mock}</div>` : ""}<div class="pie">${hora}</div></div>`;
    if (m.estado === "retenido") return `<div class="m ret${nuevo}"><small>${m.media && m.media.propuesta ? "Propuesta de la IA · no se mandó" : "No se mandó"}</small>${t}
      <div class="pie"><button class="btn" data-a="usar" data-id="${esc(m.id)}">Usar esta respuesta</button>${hora}</div></div>`;
    const porque = MOTIVO[m.motivo_ia] ? " · " + MOTIVO[m.motivo_ia] : "";
    const quien = m.de === "persona" ? esc(m.autor_nombre || "Tu equipo") : m.de === "filtro" ? `${esc(ASIS)}${porque} · filtro, no cuenta en tu límite` : m.de === "base" ? `${esc(ASIS)}${porque} · desde tu base, sin IA` : `${esc(ASIS)}${porque} · IA revisada`;
    const botones = m.media && m.media.botones && m.media.botones.length ? `<div class="botones">${m.media.botones.map((x) => `<span>${esc(x)}</span>`).join("")}</div>` : "";
    const pdf = m.media && m.media.cotizacion ? `<button class="btn pdf" data-a="pdf" data-id="${esc(m.media.cotizacion)}">Ver PDF ${esc(m.media.folio || "")}</button><div class="archivo-acc"><button class="btn mini" data-a="cobra" data-id="${esc(m.media.cotizacion)}">Mandar forma de pago</button><button class="btn mini" data-a="pagada" data-id="${esc(m.media.cotizacion)}">Marcar pagada</button></div>` : "";
    return `<div class="m ${m.de === "persona" ? "per" : "nexo"}${nuevo}"><small>${quien}</small>${t}${mkr ? "" : botones}${pdf}${mkr ? `${mkr.foto}<div class="archivo-acc">${mkr.boton}</div>` : ver ? `<div class="archivo-acc">${ver}</div>` : ""}<div class="pie">${estado}${hora}</div></div>`;
  }

  function vHilo() {
    const p = S.hilo.platica, red = RED[p.red] || ["", "", ""];
    const animar = vistosDe === p.id; if (!animar) { vistos.clear(); vistosDe = p.id; }
    const viejo = p.ultimo_cliente && Date.now() - new Date(p.ultimo_cliente) > 864e5;
    const per = S.personas && S.personas.personas;
    const asig = per ? `<select data-asigna="1" aria-label="Quién atiende esta plática"><option value="">Sin asignar</option>${per.map((x) => `<option value="${esc(x.usuario)}" ${(S.personas.asignadas || {})[p.id] === x.usuario ? "selected" : ""}>${esc(x.soy_yo ? "Yo" : x.nombre || "Sin nombre")}</option>`).join("")}</select>` : "";
    const etiqueta = asig + `<select data-et="1" aria-label="Etiqueta">${Object.entries(ETIQUETA).map(([k, t]) => `<option value="${k}" ${p.etiqueta === k ? "selected" : ""}>${t}</option>`).join("")}</select>`;
    return `<div class="hcab"><button class="btn atras" data-a="cierra" aria-label="Volver a las pláticas">‹</button>${avatar(p.id, p.red, p.nombre || p.telefono, "chico")}<div><b>${esc(p.nombre || p.telefono || "Cliente de " + red[0])}</b><small>${esc(red[0])}${p.telefono ? " · " + esc(p.telefono) : ""}</small></div>
        ${etiqueta}<button class="btn" data-ficha="${esc(p.id)}">Ficha</button><button class="btn" data-a="toma">${p.ia_activa ? "La tomo yo" : "Que siga " + esc(ASIS)}</button></div>
      ${p.necesita_persona ? `<div class="msg aviso">Necesita a una persona: ${esc(p.motivo || "la IA no estaba segura")}.</div>` : ""}
      ${!p.necesita_persona && teEspera({ ...p, ultimo_mensaje: (S.hilo.mensajes[S.hilo.mensajes.length - 1] || {}).creado }) ? `<div class="msg aviso pausa-ia"><b>El cliente te escribió ${esc(cuando(p.ultimo_cliente))} y nadie le ha contestado.</b> ${esc(ASIS)} está en pausa en esta plática (alguien del equipo la tomó o le contestó). Contéstale tú o pulsa «Que siga ${esc(ASIS)}». <button class="enlace" data-a="toma">Que siga ${esc(ASIS)}</button></div>` : ""}
      ${p.espera_hasta && p.ia_activa ? `<div class="msg espera">Si nadie contesta, ${esc(ASIS)} contesta a las ${esc(HORA.format(new Date(p.espera_hasta)))} con lo que está en tu base.</div>` : ""}
      ${viejo ? '<div class="sub" style="color:#7a4300">Pasaron más de 24 horas desde el último mensaje del cliente: Meta no deja contestar hasta que vuelva a escribir.</div>' : ""}
      <div class="msgs">${(S.hilo.mensajes || []).map((m) => vMensaje(m, animar)).join("") || '<div class="sub">Sin mensajes.</div>'}</div>
      ${MK ? MK.vTira() : ""}${S.cotizando ? vCotiza() : ""}${S.mockup ? vMockup() : ""}${S.pago ? vPago() : ""}${vProgramados()}${S.progAbierto ? vProgramar() : ""}
      <div class="compone"><textarea data-k="borrador" rows="${Math.min(7, Math.max(2, (S.borrador.match(/\n/g) || []).length + 2))}" maxlength="4096" placeholder="Escribe tu respuesta…" aria-label="Respuesta">${esc(S.borrador)}</textarea>
        <div class="acc"><button class="btn" data-a="prog" aria-pressed="${!!S.progAbierto}">Programar</button><button class="btn" data-a="cotizar" aria-pressed="${S.cotizando}">Cotizar</button><button class="btn pri" data-a="enviar" ${S.enviando ? "disabled" : ""}>${S.enviando ? "Mandando…" : "Enviar"}</button></div></div>
      <div class="sub">${S.bandeja && S.bandeja.horario && S.bandeja.horario.activo
        ? `Con horario, ${esc(ASIS)} espera ${S.bandeja.horario.espera} min a que alguien conteste. Si la tomas tú, deja de contestar esta plática hasta que pulses «Que siga ${esc(ASIS)}».`
        : `Si contestas tú, ${esc(ASIS)} deja de contestar esta plática hasta que pulses «Que siga ${esc(ASIS)}».`}</div>`;
  }

  const vendibles = () => S.base.filter((p) => CON_PRECIO.has(p.tipo) && p.precio != null && p.precio !== "" && p.activo !== false);
  const totalCot = () => { const sub = vendibles().reduce((a, p) => a + Number(p.precio) * (Number(S.cot[p.id]) || 0), 0); return { sub, iva: Math.round(sub * 16) / 100, total: sub + Math.round(sub * 16) / 100 }; };
  function vCotiza() {
    const v = vendibles(), t = totalCot();
    return `<div class="cotiza"><b>Cotización</b><div class="sub">Precios de tu base, más IVA. El folio y el PDF los hace ${esc(NOMBRE)}.</div>
      ${v.map((p) => `<label class="fila"><span>${esc(p.titulo)} <small>${dinero(p.precio)}</small></span><input type="number" min="0" step="1" inputmode="numeric" data-k="cant-${esc(p.id)}" value="${esc(S.cot[p.id] || "")}" aria-label="Cantidad de ${esc(p.titulo)}"></label>`).join("") || '<div class="sub">Agrega productos con precio en Mi negocio.</div>'}
      <input data-k="notascot" maxlength="500" placeholder="Notas (opcional): vigencia, entrega…" value="${esc(S.notasCot)}" aria-label="Notas">
      <div class="fila"><span>Total con IVA</span><b data-total>${dinero(t.total)}</b></div>
      <button class="btn pri" data-a="manda-cot" ${S.enviando ? "disabled" : ""}>Mandar cotización en PDF</button></div>`;
  }

  function vProbar() {
    const piezas = S.base.filter((p) => p.activo !== false).length;
    const chat = S.chat.map((m) => m.de === "cli"
      ? `<div class="burb cli"><small>Tú, como cliente</small>${esc(m.texto)}</div>`
      : m.tipo === "sin_ia"
        ? `<div class="burb nexo"><small>${esc(ASIS)} · sin IA, desde tu base${m.filtro ? " · no cuenta en tu límite" : ""}</small>${esc(m.texto)}${m.botones && m.botones.length ? `<div class="botones">${m.botones.map((b) => `<span>${esc(b)}</span>`).join("")}</div>` : ""}</div>`
        : m.tipo === "ia_ok"
          ? `<div class="burb nexo"><small>${esc(ASIS)} · IA revisada</small>${esc(m.texto)}</div>`
          : `<div class="burb ia"><small>Pasaría a una persona</small>${esc(m.motivo || "Esta pregunta no está en tu base.")}${m.propuesta ? `<br><i>La IA proponía: «${esc(m.propuesta)}»</i>` : ""}<br>Si se repite, agrégala en Mi negocio como respuesta frecuente.</div>`).join("");
    return `<div class="dos">
        <section class="tarj" aria-label="Prueba como cliente"><h2>Pruébalo como cliente</h2>
          <div class="sub" style="margin-bottom:10px">Escribe lo que preguntaría un cliente. No se le manda nada a nadie. <span class="pill">${piezas} piezas en tu base</span></div>
          <div class="chat">${chat || '<div class="sub">Por ejemplo: «quiero más información», «¿cuánto cuesta el stand de 3x3?» o «¿hay estacionamiento?».</div>'}</div>
          <form data-f="prueba" class="escribe" style="margin-top:10px"><input name="texto" maxlength="400" placeholder="Escribe como cliente…" aria-label="Pregunta del cliente"><button class="btn pri">Enviar</button></form>
          ${S.chat.length ? '<button class="btn" data-a="limpia" style="margin-top:8px">Empezar de nuevo</button>' : ""}
        </section>
        <section class="tarj" aria-label="Cómo contesta"><h2>Cómo contesta ${esc(ASIS)}</h2>
          <div class="sub">1. Si sólo piden información, manda tu saludo con botones y la plática queda como «Sólo info». Esas respuestas no cuentan en tu límite.<br>
          2. Si vuelven a escribir, ya son prospectos. Lo que está en tu base (precios, fechas, reglas, respuestas frecuentes) lo contesta sin IA.<br>
          3. Lo demás lo contesta la IA y un revisor la checa antes de mandarla: si da un precio, una liga o un dato que no está en tu base, no se manda y te la pasa.<br>
          4. Si piden cotización con cantidades, arma el PDF con folio y precios de tu base.</div>
        </section>
      </div>`;
  }

  function vNegocio() {
    const base = S.base || [], venta = base.filter((p) => CON_PRECIO.has(p.tipo));
    const sinPrecio = venta.filter((p) => p.precio == null || p.precio === "").length;
    const cuenta = { todo: base.length, catalogo: venta.length, respuesta: base.filter((p) => p.tipo === "respuesta").length,
      regla: base.filter((p) => p.tipo === "regla").length, fecha: base.filter((p) => p.tipo === "fecha").length, saludo: base.filter((p) => p.tipo === "saludo").length };
    const filtros = [["todo", "Todo"], ["catalogo", "Catálogo"], ["respuesta", "Respuestas"], ["regla", "Reglas"], ["fecha", "Fechas y sedes"], ["saludo", "Saludo"]];
    const q = normaliza(S.busca || "");
    const pasa = (p) => (S.tipo === "todo" || (S.tipo === "catalogo" ? CON_PRECIO.has(p.tipo) : p.tipo === S.tipo))
      && (!q || normaliza(p.titulo + " " + (p.detalle || "") + " " + (p.categoria || "") + " " + (p.claves || "")).includes(q));
    const lista = base.filter(pasa);
    const orden = S.orden || "nombre";
    const ordena = (l) => l.slice().sort((x, y) => orden === "precio-asc" ? (Number(x.precio) || 0) - (Number(y.precio) || 0)
      : orden === "precio-desc" ? (Number(y.precio) || 0) - (Number(x.precio) || 0) : orden === "recientes" ? String(y.actualizado || "").localeCompare(String(x.actualizado || ""))
      : x.titulo.localeCompare(y.titulo, "es"));
    const cat = lista.filter((p) => CON_PRECIO.has(p.tipo)), otros = lista.filter((p) => !CON_PRECIO.has(p.tipo));
    const grupos = {}; for (const p of cat) { const k = catDe(p) || "Sin categoría"; (grupos[k] = grupos[k] || []).push(p); }
    const nombresGrupo = Object.keys(grupos).sort((x, y) => (x === "Sin categoría") - (y === "Sin categoría") || x.localeCompare(y, "es"));
    const tablaCat = cat.length ? `<section class="tarj catalogo-tabla" aria-label="Catálogo"><div class="cabtarj"><h2>Catálogo</h2><span class="sub">${cat.length} ${cat.length === 1 ? "artículo" : "artículos"} en ${nombresGrupo.length} ${nombresGrupo.length === 1 ? "categoría" : "categorías"}</span></div>
        <div class="cat-tabla" role="table"><div class="cat-th" role="row"><span>Artículo</span><span class="largo">Tipo</span><span class="der">Precio</span><span></span></div>
        ${nombresGrupo.map((g) => `<div class="cat-grupo" role="rowgroup"><div class="cat-gcab"><b>${esc(g)}</b><span>${grupos[g].length}</span></div>${ordena(grupos[g]).map(vPieza).join("")}</div>`).join("")}</div></section>` : "";
    const POR = [["respuesta", "Respuestas frecuentes", "Las contesta al instante, sin gastar IA."], ["regla", "Reglas", "Lo que siempre debe respetar."], ["fecha", "Fechas y sedes", "Cuándo y dónde."], ["saludo", "Saludo del filtro", "Lo primero que ve un cliente nuevo."]];
    const bloques = POR.map(([t, n, d]) => { const l = ordena(otros.filter((p) => p.tipo === t)); return l.length ? `<section class="tarj bloque-base" aria-label="${n}"><div class="cabtarj"><h2>${n}</h2><span class="sub">${d}</span></div><div class="tarjetas">${l.map(vPieza).join("")}</div></section>` : ""; }).join("");
    const vacio = !base.length ? `<section class="tarj vacio-base"><h2>Enséñale a ${esc(nombreIA(S.personalidad))} lo que vendes</h2><div class="sub">Empieza por lo que más te preguntan. Lo puedes cambiar cuando quieras.</div>
        <div class="opciones">${[["cat-abre", "Subir mi lista en Excel", "Tus productos con precio, de una vez."], ["nueva", "Agregar un producto", "Nombre, precio y para qué sirve."], ["nueva-resp", "Agregar una respuesta", "Horario, envíos, formas de pago."]].map(([a2, t, d]) => `<button class="opcion" data-a="${a2}"><b>${t}</b><span>${d}</span></button>`).join("")}</div></section>` : "";
    return `<div class="cab"><div><h1>Mi negocio</h1><div class="sub">Lo que ${esc(nombreIA(S.personalidad))} sabe para atender y venderle a tus clientes${S.negocio.giro ? " · " + esc(S.negocio.giro) : ""}.</div></div>
        ${esDueno() ? '<div class="acc-cab"><button class="btn" data-a="cat-abre">Cargar catálogo con Excel</button><button class="btn pri" data-a="nueva">Agregar</button></div>' : '<span class="pill">Sólo el dueño cambia la base</span>'}</div>
      ${base.length ? `<div class="resumen-base">
        <button class="stat" data-t="catalogo"><b>${cuenta.catalogo}</b><span>artículos en tu catálogo</span></button>
        <button class="stat${sinPrecio ? " aviso" : ""}" data-t="catalogo"><b>${venta.length - sinPrecio}</b><span>${sinPrecio ? `con precio · ${sinPrecio} sin precio no se cotizan` : "con precio, listos para cotizar"}</span></button>
        <button class="stat" data-t="respuesta"><b>${cuenta.respuesta}</b><span>respuestas frecuentes</span></button>
        <button class="stat" data-t="regla"><b>${cuenta.regla + cuenta.fecha}</b><span>reglas, fechas y sedes</span></button></div>
      <div class="barra-base"><label class="busca"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4"/></svg><input data-k="neg-busca" value="${esc(S.busca || "")}" placeholder="Buscar en tu base" aria-label="Buscar en tu base"></label>
        <div class="seg" role="group" aria-label="Qué ver">${filtros.map(([t, n]) => cuenta[t] || t === "todo" ? `<button data-t="${t}" aria-pressed="${S.tipo === t}">${n}<small>${cuenta[t]}</small></button>` : "").join("")}</div>
        <select data-orden aria-label="Ordenar"><option value="nombre" ${orden === "nombre" ? "selected" : ""}>A a Z</option><option value="precio-asc" ${orden === "precio-asc" ? "selected" : ""}>Precio menor</option><option value="precio-desc" ${orden === "precio-desc" ? "selected" : ""}>Precio mayor</option><option value="recientes" ${orden === "recientes" ? "selected" : ""}>Recientes</option></select></div>` : ""}
      <div class="rejilla">${vacio}${tablaCat}${bloques}${base.length && !lista.length ? `<section class="tarj sub">Nada coincide con «${esc(S.busca || "")}».</section>` : ""}</div>
      ${S.editando && esDueno() ? vForm(S.editando) : ""}${S.catalogo && esDueno() ? vCatalogo() : ""}`;
  }
  // La categoría de una pieza: su campo (SQL 88) o, en piezas viejas, «Categoría: …» al inicio del detalle.
  const catDe = (p) => p.categoria || ((/^Categoría: ([^.]{1,60})\./.exec(p.detalle || "") || [])[1] || "");
  const detalleLimpio = (p) => String(p.detalle || "").replace(/^Categoría: [^.]{1,60}\.\s*/, "");
  const normaliza = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const TIPO_UNO = { producto: "Producto", servicio: "Servicio", paquete: "Paquete", fecha: "Fecha o sede", regla: "Regla", respuesta: "Respuesta", saludo: "Saludo" };

  /* ---------- Catálogo desde Excel (SQL 88) ---------- */
  const PLANTILLA = "../descargas/plantilla-articulos-nuvoor.xlsx";
  function vCatalogo() {
    const c = S.catalogo, C = window.NuvoorIACatalogo;
    const paso = c.paso === "elige" ? 1 : 2;
    const pasos = `<ol class="pasos-imp">${["Elige tu archivo", "Revisa", "Listo"].map((t, i) => `<li class="${i + 1 < paso ? "hecho" : i + 1 === paso ? "actual" : ""}"><i>${i + 1 < paso ? "✓" : i + 1}</i>${t}</li>`).join("")}</ol>`;
    const cab = `<div class="ficha-cab"><div><h2>Cargar catálogo con Excel</h2><small>Sólo sube lo que sirve para vender.</small></div><button class="btn" data-a="cat-cierra" aria-label="Cerrar">✕</button></div>`;
    if (c.paso === "elige") return `<div class="capa" data-a="cat-cierra"><section class="ficha ancha catalogo" role="dialog" aria-modal="true" aria-label="Cargar catálogo">${cab}${pasos}
      <label class="soltar"><input type="file" accept=".xlsx,.xls,.csv" data-k="cat-archivo" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M5 20h14"/></svg>
        <b>Elige tu lista de precios</b><span>Excel o CSV: la tuya, la de tu proveedor o la plantilla de Nuvoor. ${esc(NOMBRE)} encuentra las columnas.</span><span class="btn pri">Elegir archivo</span></label>
      <div class="cat-privado"><b>Tus costos no se suben</b><span>Sólo nombre, categoría, precio de venta y detalles como medidas, materiales o colores. Costos, compras, márgenes, existencias y claves fiscales se quedan en tu computadora.</span></div>
      <div class="fila-btn"><a class="btn" href="${PLANTILLA}" download>Descargar la plantilla</a><span class="sub">Es la misma de «Importar artículos» en Nuvoor.</span></div></section></div>`;
    const r = c.res || {}, cols = c.plan.columnas, total = (r.piezas || []).length;
    const opc = (col) => col.bloqueada ? `<option selected>No se sube</option>` : C.DESTINOS.map(([k, t]) => `<option value="${k}" ${col.destino === k ? "selected" : ""}>${t}</option>`).join("");
    const filas = cols.map((col) => `<tr class="${col.bloqueada ? "privada" : ""}"><td><b>${esc(col.titulo || "Columna " + col.letra)}</b><small>${col.bloqueada ? "Se queda en tu computadora" : esc((col.muestras || []).join(" · "))}</small></td>
        <td><select data-catcol="${col.i}" ${col.bloqueada ? "disabled" : ""} aria-label="Qué es ${esc(col.titulo || col.letra)}">${opc(col)}</select>${col.porque ? `<small class="${col.bloqueada ? "candado" : ""}">${esc(col.porque)}</small>` : ""}</td></tr>`).join("");
    const usa = cols.filter((x) => x.destino !== "no" && !x.bloqueada).map((x) => `<span class="pill ok">${esc(x.titulo || "Columna " + x.letra)} → ${esc((C.DESTINOS.find((d) => d[0] === x.destino) || [0, ""])[1])}</span>`).join("");
    const vista = (r.piezas || []).slice(0, 8).map((x) => `<tr><td><b>${esc(x.titulo)}</b>${detalleLimpio(x) ? `<small>${esc(detalleLimpio(x))}</small>` : ""}</td><td>${esc(x.categoria || "—")}</td><td class="der">${x.precio != null ? dinero(x.precio) : '<span class="pill gris">sin precio</span>'}</td></tr>`).join("");
    return `<div class="capa" data-a="cat-cierra"><section class="ficha ancha catalogo" role="dialog" aria-modal="true" aria-label="Revisa el catálogo">${cab}${pasos}
      <div class="archivo-sel"><b>${esc(c.archivo)}</b>${c.plan.hojas && c.plan.hojas.length > 1 ? `<span class="sub">hoja «${esc(c.plan.hoja)}»</span>` : ""}<label class="btn mini archivo">Cambiar archivo<input type="file" accept=".xlsx,.xls,.csv" data-k="cat-archivo" hidden></label></div>
      ${r.error ? `<div class="msg mal">${esc(r.error)}</div>` : `<div class="cat-cuentas"><div><b>${total}</b><span>artículos</span></div><div><b>${r.nuevos}</b><span>nuevos</span></div><div><b>${r.actualiza}</b><span>se actualizan</span></div>${r.sinPrecio ? `<div class="aviso"><b>${r.sinPrecio}</b><span>sin precio</span></div>` : ""}</div>`}
      <div class="usa">${usa}</div>
      ${r.fuera && r.fuera.length ? `<div class="cat-privado"><b>No se suben</b><span>${esc(r.fuera.join(", "))}</span></div>` : ""}
      <h3>Así lo va a conocer ${esc(nombreIA(S.personalidad))}</h3>
      <div class="tablaw"><table class="tabla cat-prev"><thead><tr><th>Artículo</th><th>Categoría</th><th class="der">Precio + IVA</th></tr></thead><tbody>${vista || '<tr><td colspan="3" class="sub">Nada que subir todavía.</td></tr>'}</tbody></table></div>
      ${total > 8 ? `<div class="sub">y ${total - 8} más.</div>` : ""}
      ${r.repetidos && r.repetidos.length ? `<div class="sub">Se brincan ${r.repetidos.length} repetidos (${esc(r.repetidos.slice(0, 3).join(", "))}${r.repetidos.length > 3 ? "…" : ""}).</div>` : ""}
      <details class="ajusta"><summary>Ajustar columnas</summary><div class="tablaw"><table class="tabla cat-cols"><thead><tr><th>Columna de tu archivo</th><th>Va a</th></tr></thead><tbody>${filas}</tbody></table></div></details>
      <div class="pie-ficha"><button class="btn pri" data-a="cat-sube" ${S.ocupado || !total ? "disabled" : ""}>Subir ${total} artículos</button><span class="sub">Si ya tienes un artículo con el mismo nombre, sólo cambia su precio y detalle. Nada se borra.</span></div></section></div>`;
  }
  function cargaXLSX() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    return new Promise((ok, mal) => { const sc = document.createElement("script"); sc.src = A.XLSX_URL || "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js";
      sc.onload = () => (window.XLSX ? ok(window.XLSX) : mal(new Error("No pude abrir el lector de Excel."))); sc.onerror = () => mal(new Error("No pude abrir el lector de Excel. Revisa tu internet o sube un CSV.")); document.head.appendChild(sc); });
  }
  async function leeCatalogo(file) {
    const C = window.NuvoorIACatalogo;
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) return aviso("El archivo pesa más de 10 MB. Guarda sólo la hoja de precios y vuelve a intentar.", true);
    try {
      let hojas;
      if (/\.(csv|txt)$/i.test(file.name)) hojas = C.leeCSV(await file.text());
      else { const X = await cargaXLSX(); hojas = window.NuvoorImporta.hojasDeLibro(X.read(new Uint8Array(await file.arrayBuffer()), { type: "array", cellDates: true }), X); }
      if (!hojas.length || !hojas.some((h) => h.filas.length)) return aviso("El archivo viene vacío.", true);
      const plan = C.plan(hojas);
      S.catalogo = { paso: "revisa", archivo: file.name, hojas, plan };
      S.catalogo.res = C.arma(hojas[plan.indice], plan, S.base);
      pinta();
    } catch (er) { aviso(er && er.message ? er.message : "No pude leer ese archivo.", true); }
  }

  function vPieza(p) {
    const acc = esDueno() ? `<div class="acc"><button class="btn mini" data-a="edita" data-id="${esc(p.id)}">Cambiar</button><button class="btn mini mal" data-a="borra" data-id="${esc(p.id)}" aria-label="Borrar ${esc(p.titulo)}">Borrar</button></div>` : "";
    if (CON_PRECIO.has(p.tipo)) {
      const precio = p.precio != null && p.precio !== "" ? `<b>${dinero(p.precio)}</b><small>+ IVA</small>` : '<span class="pill aviso">Sin precio</span>';
      return `<div class="pieza fila-cat" role="row"><div class="nom"><b>${esc(p.titulo)}</b>${detalleLimpio(p) ? `<small>${esc(detalleLimpio(p))}</small>` : ""}</div>
        <span class="largo"><span class="pill">${TIPO_UNO[p.tipo]}</span></span><div class="der precio">${precio}</div>${acc}</div>`;
    }
    const botones = p.tipo === "saludo" && p.claves ? `<div class="botones">${String(p.claves).split("|").filter(Boolean).map((x) => `<span>${esc(x.trim())}</span>`).join("")}</div>` : "";
    return `<article class="pieza tarjeta-base ${p.tipo}">${p.tipo === "respuesta" ? `<span class="q">Cliente pregunta</span>` : ""}<h3>${esc(p.titulo)}</h3>${p.detalle ? `<p>${p.tipo === "respuesta" ? `<span class="q">${esc(nombreIA(S.personalidad))} contesta</span>` : ""}${esc(p.detalle)}</p>` : ""}${botones}
      <div class="pie">${["respuesta", "regla", "saludo"].includes(p.tipo) ? '<span class="pill ok">sin IA</span>' : "<span></span>"}${acc}</div></article>`;
  }

  const AYUDA_TIPO = { producto: "Algo que vendes, con precio.", servicio: "Un trabajo que haces, con precio.", paquete: "Varias cosas juntas por un precio.",
    respuesta: "Una pregunta que te hacen seguido y cómo la contestas.", regla: "Algo que siempre debe respetar, como «no hacemos envíos».", fecha: "Una fecha, horario o sede.", saludo: "Lo primero que ve un cliente nuevo, con botones." };
  function vForm(p) {
    const tipo = p.tipo || (S.tipo !== "todo" && S.tipo !== "catalogo" ? S.tipo : "producto"), venta = CON_PRECIO.has(tipo);
    const cats = [...new Set((S.base || []).map(catDe).filter(Boolean))].sort((x, y) => x.localeCompare(y, "es"));
    const ph = { producto: ["Lona front 13 oz", "Para exterior, ojillos cada 50 cm, entrega en 24 horas."], servicio: ["Diseño de logotipo", "Tres propuestas y dos cambios. Entrega en 5 días."],
      paquete: ["Paquete arranque de negocio", "500 tarjetas, 1 lona de 1 x 2 m y 100 volantes."], respuesta: ["¿Hacen envíos?", "Sí, a todo México por paquetería. Llega en 2 a 4 días."],
      regla: ["No damos crédito", "Todo trabajo se paga al 50% para empezar."], fecha: ["Horario de tienda", "Lunes a viernes de 9 a 7, sábado de 9 a 2."], saludo: ["Saludo", "¡Hola! Gracias por escribir. ¿Qué te gustaría cotizar?"] }[tipo] || ["", ""];
    return `<div class="capa" data-a="cancela"><section class="ficha" role="dialog" aria-modal="true" aria-label="${p.id ? "Cambiar" : "Agregar"}">
      <div class="ficha-cab"><div><h2>${p.id ? "Cambiar " + esc(TIPO_UNO[tipo].toLowerCase()) : "Agregar a tu base"}</h2><small>${esc(AYUDA_TIPO[tipo] || "")}</small></div><button class="btn" data-a="cancela" aria-label="Cerrar">✕</button></div>
      <form class="ficha-forma" data-f="pieza" aria-label="Pieza">
      <label class="campo ancho">¿Qué es?<select name="tipo">${Object.keys(TIPO_UNO).map((t) => `<option value="${t}" ${t === tipo ? "selected" : ""}>${TIPO_UNO[t]}</option>`).join("")}</select></label>
      <label class="campo ancho">${tipo === "respuesta" ? "Lo que pregunta el cliente" : "Nombre"}<input name="titulo" maxlength="120" required value="${esc(p.titulo || "")}" placeholder="${esc(ph[0])}"></label>
      ${venta ? `<label class="campo">Precio sin IVA<span class="con-suf"><span>$</span><input name="precio" type="number" min="0" step="0.01" inputmode="decimal" value="${p.precio != null ? esc(p.precio) : ""}" placeholder="0.00"><span>+ IVA</span></span></label>
        <label class="campo">Categoría<input name="categoria" maxlength="60" list="cats-base" value="${esc(catDe(p))}" placeholder="Por ejemplo: Lonas"><datalist id="cats-base">${cats.map((x) => `<option value="${esc(x)}">`).join("")}</datalist></label>` : ""}
      <label class="campo ancho">${tipo === "respuesta" ? "Cómo lo contestas" : venta ? "Para qué sirve y qué incluye" : "Detalle"}<textarea name="detalle" maxlength="1000" placeholder="${esc(ph[1])}">${esc(venta ? detalleLimpio(p) : p.detalle || "")}</textarea></label>
      ${tipo === "saludo" ? `<label class="campo ancho">Botones (sepáralos con |)<input name="claves" maxlength="300" value="${esc(p.claves || "")}" placeholder="Cotizar | Ver precios | Hablar con alguien"></label>`
        : `<details class="ancho mas-op"${p.claves ? " open" : ""}><summary>Más opciones</summary><label class="campo">Otras palabras con las que te lo piden (opcional)<input name="claves" maxlength="300" value="${esc(p.claves || "")}" placeholder="${venta ? "manta, banner, pendón" : "envío, paquetería, mandan"}"></label></details>`}
      <div class="acc ancho"><button class="btn pri" ${S.ocupado ? "disabled" : ""}>Guardar</button><button class="btn" type="button" data-a="cancela">Cancelar</button></div>
    </form></section></div>`;
  }

  function vPlan() {
    const u = S.uso || {}; const tope = u.tope || 0; const pct = tope ? Math.min(100, Math.round((u.platicas || 0) / tope * 100)) : 0;
    const cerca = tope && pct >= A.AVISO_PAQUETES * 100;
    const color = pct >= 100 ? "var(--rojo)" : cerca ? "var(--naranja)" : "var(--indigo)";
    const reinicia = u.reinicia ? FECHA.format(new Date(u.reinicia + "T12:00:00")) : "";
    const planes = ["pro", "empresa"].map((k) => { const p = A.PLANES[k] || {}; return `<div class="tarj plan" aria-current="${S.negocio.plan === k}">
        <span class="sub">${k === "pro" ? "Un negocio" : "Muchos empleados"}</span><h2>${esc(NOMBRE)} ${esc(p.nombre || k)}</h2>
        <div class="precio">${dinero(p.precio || 0)} al mes + IVA</div>
        <div class="sub">${k === "empresa" ? `Hasta ${p.usuarios} usuarios; ${dinero(p.extra || 0)} por usuario extra. ` : ""}${esc(p.texto || "")}</div>
        <span class="pill">${S.negocio.plan === k ? "Tu plan" : "Disponible al lanzar"}</span></div>`; }).join("");
    const medidor = tope
      ? `<div class="uso"><div class="fila"><b>Pláticas del mes</b><span>${pct}% usado</span></div><div class="barra"><i style="width:${pct}%;background:${color}"></i></div><small>${reinicia ? "Se reinicia el " + esc(reinicia) : ""}</small></div>`
      : `<div class="uso"><div class="fila"><b>Pláticas del mes</b><span>${u.platicas || 0}</span></div><small>Tu plan todavía no tiene tope de pláticas.</small></div>`;
    const paquetes = cerca ? `<div class="msg" style="background:#fff4e5;color:#7a4300">Vas en ${pct}% de tus pláticas del mes. Si quieres, compra más sin cambiar de plan:</div>
        <div class="paquetes">${A.PAQUETES.map(([n, p]) => `<button class="paquete" data-a="paquete"><b>${n.toLocaleString("es-MX")} pláticas</b><span>${dinero(p)}</span></button>`).join("")}</div>
        <small class="sub">Más IVA. Duran ${A.VIGENCIA_PAQUETES_MESES || 12} meses y se usan sólo cuando se acaban las de tu plan.</small>`
      : tope ? `<small class="sub">Al llegar a ${Math.round(A.AVISO_PAQUETES * 100)}% te ofrecemos pláticas extra.</small>` : "";
    return `<div class="cab"><div><h1>Plan</h1><div class="sub">Precios más IVA. Los mensajes de WhatsApp que cobra Meta van aparte, al costo. Tus canales están en Ajustes → Conectar redes sociales.</div></div></div>
      <div class="planes">${planes}</div>
      <div class="dos">
        <div class="col">
        <section class="tarj" aria-label="Tu uso" style="display:flex;flex-direction:column;gap:9px"><h2>Tu uso</h2>${medidor}
          <div class="fila uso"><div class="fila"><b>Respuestas del filtro</b><span class="pill ok">No cuentan</span></div><small>${u.filtro || 0} este mes</small></div>
          ${paquetes}
          ${u.ejemplo ? `<div class="chips" role="group" aria-label="Uso de ejemplo">${["40%", "90%", "100%"].map((t, i) => `<button class="chip" data-u="${i}" aria-pressed="${S.usoDemo === i}">${t}</button>`).join("")}</div><small class="sub">Tope de ejemplo: el de ${esc(NOMBRE)} Pro todavía está por decidir.</small>` : ""}
        </section></div>
        <div class="col">${vMedidorWA()}</div>
      </div>`;
  }

  function vMedidorWA() {
    const m = S.medidor; if (!m) return "";
    const n = m.numeros || [];
    const uno = (x) => { const u = usoWA(x); const pct = Math.min(100, u.pct);
      const color = u.pct >= 100 ? "var(--rojo)" : u.pct >= 80 ? "var(--naranja)" : "var(--verde)";
      return `<div class="uso"><div class="fila"><b>${esc(x.nombre || "Número de WhatsApp")}</b><span>${x.enviadas.toLocaleString("es-MX")} de ${u.gratis.toLocaleString("es-MX")} gratis</span></div>
        <div class="barra"><i style="width:${pct}%;background:${color}"></i></div>
        <small>${x.prueba ? "Número de prueba: Meta no lo cobra. " : ""}${esc(ASIS)}: ${x.por_ia.toLocaleString("es-MX")} · Tu equipo: ${x.por_equipo.toLocaleString("es-MX")}${u.extra && !x.prueba ? ` · ${u.extra.toLocaleString("es-MX")} se cobran, unos ${(u.extra * m.usd).toLocaleString("es-MX", { style: "currency", currency: "USD" })} dólares` : ""}</small>
        ${!x.prueba && u.pct >= 80 ? `<div class="msg aviso">${u.pct >= 100 ? "Ya pasaste las respuestas gratis de este mes. Meta cobra cada respuesta extra; no cortamos nada." : `Vas en ${u.pct}% de las respuestas gratis del mes.`}</div>` : ""}</div>`; };
    return `<section class="tarj" aria-label="Respuestas de WhatsApp" style="display:flex;flex-direction:column;gap:9px"><h2>Respuestas de WhatsApp del mes</h2>
      ${n.length ? n.map(uno).join("") : '<div class="sub">Cuando conectes un número de WhatsApp, aquí ves cuántas respuestas lleva.</div>'}
      <small class="sub">Meta da 1,000 respuestas gratis al mes por número y cobra unos 0.0085 dólares por cada una después, a la tarjeta de tu negocio. Cuentan las de tu equipo y las de ${esc(ASIS)}. Messenger e Instagram no cobran por mensaje.</small></section>`;
  }

  // Quién atiende una plática (nombre corto), si el SQL 78 ya corrió.
  function atiende(id) {
    const a = S.personas && S.personas.asignadas && S.personas.asignadas[id]; if (!a) return "";
    const x = (S.personas.personas || []).find((y) => y.usuario === a); if (!x) return "";
    return x.soy_yo ? "tú" : String(x.nombre || "").replace(/\s*\(ejemplo\)/, "").split(" ")[0];
  }

  const ROL = { dueno: ["Dueño", "Administra todo: canales, plan, usuarios y la base."], equipo: ["Equipo", "Atiende pláticas, contesta, cotiza y ve Mi negocio."] };

  // Ajustes como pantalla de configuración: secciones con ícono, título y una línea que las explica.
  const SECCIONES = [
    ["canales", "Conectar redes sociales", "WhatsApp, Messenger e Instagram: dónde te escriben tus clientes.", "M8 12a4 4 0 1 0 8 0 4 4 0 0 0-8 0zM4 12h4M16 12h4M12 4v4M12 16v4"],
    ["usuarios", "Equipo y permisos", "Quién entra a tu cuenta y qué puede hacer.", "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20a6 6 0 0 1 12 0M16 5a3 3 0 0 1 0 6M18 20a6 6 0 0 0-3-5"],
    ["horarios", "Horario de atención", "Cuándo contesta tu equipo y cuándo tu asistente.", "M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z"],
    ["citas", "Citas", "Si agendas citas: cuánto duran y con cuánta anticipación.", "M5 6h14v14H5zM5 10h14M9 4v4M15 4v4"],
    ["personalidad", "Tu asistente", "Su nombre y cómo les habla a tus clientes.", "M12 3l1.8 4.2L18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8zM18 15l.9 2.1L21 18l-2.1.9L18 21l-.9-2.1L15 18l2.1-.9z"],
    ...(MK ? [["mockups", "Mockups", "Las fotos de tus prendas para enseñar el diseño puesto.", "M8 4 3 7l2 4 2-1v10h10V10l2 1 2-4-5-3a4 4 0 0 1-8 0z"]] : []),
    ["cobro", "Cobros", "Tu liga de pago o tus datos para transferencia.", "M3 7h18v10H3zM3 11h18M7 15h3"],
    ["supervisor", "Qué hizo tu asistente", "Lo que contestó solo y lo que te pasó a ti.", "M4 19V5M4 19h16M8 15l4-4 3 3 5-6"],
    ["resumen", "Desempeño del equipo", "Quién atendió, qué tan rápido y cuánto cotizó.", "M5 20V10M12 20V4M19 20v-7"]];
  function vAjustes() {
    const staff = S.canales && S.canales.es_equipo_nuvoor;
    const lista = SECCIONES.concat(staff ? [["nuvoor", "Equipo Nuvoor", "Configuración interna. Tus clientes no la ven.", "M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z"]] : []);
    const sel = lista.find((x) => x[0] === S.ajuste) || lista[0];
    const item = ([k, t, d, ic]) => `<button class="aj-item${k === sel[0] ? " activo" : ""}${k === "nuvoor" ? " interno" : ""}" data-aj="${k}" aria-current="${k === sel[0]}"><span class="aj-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ic}"/></svg></span><span class="aj-tx"><b>${t}</b><small>${d}</small></span><span class="aj-fl" aria-hidden="true">›</span></button>`;
    const menu = `<nav class="aj-menu" aria-label="Secciones de Ajustes">${lista.filter((x) => x[0] !== "nuvoor").map(item).join("")}${staff ? `<div class="aj-grupo">Sólo equipo Nuvoor</div>${item(lista.at(-1))}` : ""}</nav>`;
    return `<div class="cab"><div><h1>Ajustes</h1><div class="sub">Todo lo de ${esc(S.negocio.nombre)} en un lugar. Elige una sección.</div></div></div>
      <div class="ajustes${S.ajusteAbierto ? " abierto" : ""}">${menu}
        <div class="aj-cont"><button class="aj-volver" data-a="aj-menu">‹ Ajustes</button>
          <div class="aj-cab"><span class="aj-ic grande"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${sel[3]}"/></svg></span><div><h2>${sel[1]}</h2><div class="sub">${sel[2]}</div></div></div>
          ${vAjusteCuerpo()}</div></div>`;
  }
  function vAjusteCuerpo() {
    const cab = "";
    if (S.ajuste === "canales") return cab + `${vCanales()}<div class="dos">${vComo()}${vMedidorWA()}</div>`;
    if (S.ajuste === "citas") return cab + vCitasAjuste();
    if (S.ajuste === "nuvoor") return cab + vEquipoNuvoor();
    if (S.ajuste === "horarios") return cab + vHorarios();
    if (S.ajuste === "resumen") return cab + vResumen();
    if (S.ajuste === "personalidad") return cab + vPersonalidad();
    if (S.ajuste === "cobro") return cab + vCobro();
    if (S.ajuste === "mockups") return cab + `<div id="mkAjuste" class="aj-cont"></div>`;
    if (S.ajuste === "supervisor") return cab + vSupervisor();
    if (S.falta78) return cab + `<section class="tarj"><h2>Usuarios</h2><div class="sub">Falta correr el SQL 78 en Lab → Base de datos para administrar usuarios.</div></section>` + vMiCuenta(null);
    const e = S.equipo; if (!e) return cab + `<section class="tarj sub">Abriendo…</section>`;
    const duenos = (e.miembros || []).filter((m) => m.rol === "dueno").length;
    const tarjeta = (m) => `<div class="persona${m.soy_yo ? " yo" : ""}">
        <span class="avg">${esc(iniciales(m.nombre || m.correo))}</span>
        <b>${esc(m.nombre || "Sin nombre")}${m.soy_yo ? ' <span class="pill">Tú</span>' : ""}</b><small>${esc(m.correo || "")}</small>
        <select data-rol="${esc(m.usuario)}" aria-label="Rol de ${esc(m.nombre || m.correo)}" ${m.rol === "dueno" && duenos <= 1 ? "disabled" : ""}>${Object.entries(ROL).map(([k, [t]]) => `<option value="${k}" ${m.rol === k ? "selected" : ""}>${t}</option>`).join("")}</select>
        <div class="cuantas"><b>${m.platicas || 0}</b><span>${m.platicas === 1 ? "plática asignada" : "pláticas asignadas"}</span></div>
        <button class="btn mal" data-a="quita-u" data-id="${esc(m.usuario)}" ${m.rol === "dueno" && duenos <= 1 ? 'disabled title="El negocio necesita al menos un dueño"' : ""}>Quitar acceso</button></div>`;
    const pend = (e.invitaciones || []).map((i) => `<div class="pend"><span class="avg chico">${esc(iniciales(i.nombre || i.correo))}</span>
        <div><b>${esc(i.nombre || i.correo)}</b><small>${esc(i.correo)} · ${ROL[i.rol] ? ROL[i.rol][0] : ""} · entra sola cuando inicie sesión con ese correo</small></div>
        <button class="btn" data-a="cancela-inv" data-id="${esc(i.id)}">Cancelar</button></div>`).join("");
    return cab + `
      <section class="tarj" aria-label="Usuarios"><div class="cabtarj"><h2>Usuarios</h2><span class="sub">${(e.miembros || []).length} con acceso${(e.invitaciones || []).length ? " · " + e.invitaciones.length + " por entrar" : ""}</span></div>
        <form data-f="invita" class="invita">
          <input name="correo" type="email" required maxlength="160" placeholder="Correo de su cuenta de Nuvoor" aria-label="Correo">
          <input name="nombre" maxlength="60" placeholder="Nombre (opcional)" aria-label="Nombre">
          <select name="rol" aria-label="Rol"><option value="equipo">Equipo</option><option value="dueno">Dueño</option></select>
          <button class="btn pri" ${S.ocupado ? "disabled" : ""}>Añadir usuario</button></form>
        <div class="sub" style="margin:-2px 0 12px">Si ya tiene cuenta de Nuvoor entra de inmediato. Si no, entra sola la primera vez que inicie sesión con ese correo. No mandamos correo de invitación: avísale tú.</div>
        <div class="personas">${(e.miembros || []).map(tarjeta).join("")}</div>
        ${pend ? `<h3>Por entrar</h3>${pend}` : ""}
      </section>${vReparto()}
      <div class="dos">
        <section class="tarj" aria-label="Roles"><h2>Qué puede hacer cada rol</h2>
          ${Object.entries(ROL).map(([k, [t, d]]) => `<div class="paso"><span class="pill${k === "dueno" ? " ia" : ""}">${t}</span><div><div class="sub">${d}</div></div></div>`).join("")}
          <div class="sub" style="margin-top:6px">El equipo no ve Plan ni Ajustes. Cada negocio siempre tiene al menos un dueño.</div></section>
        ${vMiCuenta(e)}
      </div>`;
  }

  const falta79 = () => `<section class="tarj"><div class="sub">Falta correr el SQL 79 en Lab → Base de datos para usar horarios, el resumen y el medidor.</div></section>`;

  function vHorarios() {
    if (S.falta79) return falta79();
    const h = S.horario; if (!h) return `<section class="tarj sub">Abriendo…</section>`;
    const fila = ([d, n]) => { const x = (h.horario || {})[d]; return `<div class="dia${x ? "" : " cerrado"}">
        <label class="abre"><input type="checkbox" name="d${d}" ${x ? "checked" : ""}> <b>${n}</b></label>
        <input type="time" name="de${d}" value="${esc(x ? x.de : "09:00")}" aria-label="${n}: abre">
        <span class="sub">a</span>
        <input type="time" name="a${d}" value="${esc(x ? x.a : "18:00")}" aria-label="${n}: cierra"></div>`; };
    const modo = { siempre: ["Sin horario", ""], en_horario: ["En horario ahora", "ok"], fuera_horario: ["Fuera de horario ahora", "ia"], nadie_hoy: ["Nadie trabaja hoy", "aviso"] }[h.modo] || ["", ""];
    const persona = (x) => `<div class="hoy"><span class="avg chico">${esc(iniciales(x.nombre))}</span><div><b>${esc(x.nombre || "Sin nombre")}${x.soy_yo ? ' <span class="pill">Tú</span>' : ""}</b><small>${x.rol === "dueno" ? "Dueño" : "Equipo"}</small></div>
        <button class="chip" data-hoyde="${esc(x.usuario)}" data-trabaja="${!x.trabaja_hoy}" aria-pressed="${x.trabaja_hoy}">${x.trabaja_hoy ? "Trabaja hoy" : "Hoy no"}</button></div>`;
    return `<div class="dos">
      <form class="tarj horas" data-f="horario" aria-label="Horario del negocio">
        <div class="cabtarj"><h2>Horario del negocio</h2><span class="pill ${modo[1]}">${modo[0]}</span></div>
        <label class="usar"><input type="checkbox" name="activo" ${h.activo ? "checked" : ""}> Usar horario</label>
        <div class="dias">${DIAS.map(fila).join("")}</div>
        <label class="campo">Dentro del horario, la IA espera<select name="espera">${[3, 5, 10].concat([3, 5, 10].includes(h.espera) ? [] : [h.espera]).map((m) => `<option value="${m}" ${h.espera === m ? "selected" : ""}>${m} minutos</option>`).join("")}</select></label>
        <button class="btn pri" ${S.ocupado ? "disabled" : ""}>Guardar horario</button>
        <div class="sub">Horas de ${esc((h.zona || "America/Mexico_City").replace("America/Mexico_City", "la Ciudad de México"))}.</div>
      </form>
      <div class="col">
        <section class="tarj" aria-label="Quién trabaja hoy"><h2>Quién trabaja hoy</h2>
          <div class="sub" style="margin-bottom:8px">Cada quien lo marca en su Bandeja. Tú puedes cambiarlo aquí.</div>
          ${(h.personas || []).map(persona).join("")}</section>
        <section class="tarj" aria-label="Quién contesta"><h2>Quién contesta</h2>
          <div class="paso"><span class="pill ok">En horario</span><div class="sub">Contesta tu equipo. Si nadie contesta en ${h.espera} minutos, ${esc(ASIS)} contesta sólo lo que está en tu base y cotiza con tus precios. Lo demás se queda para tu equipo.</div></div>
          <div class="paso"><span class="pill ia">Fuera de horario</span><div class="sub">Contesta ${esc(ASIS)} y cotiza con los precios de tu base.</div></div>
          <div class="paso"><span class="pill aviso">Nadie trabaja hoy</span><div class="sub">Contesta ${esc(ASIS)}, como fuera de horario.</div></div>
          <div class="sub" style="margin-top:6px">Cada mensaje dice quién lo mandó y por qué entró la IA. Una plática nueva queda con quien la conteste primero.</div></section>
      </div></div>`;
  }

  /* ---------- Supervisor (SQL 85) ---------- */
  const TIPO_SUP = { salio: ["Salió sola", "ok"], cotizo: ["Cotizó", "ok"], detenida: ["Detenida", "mal"], persona: ["A tu equipo", "aviso"], falla: ["Falló", "aviso"] };
  const REGLAS_SUP = ["Sólo contesta con lo que está en tu base: precios, fechas y datos.", "Los precios salen tal cual de tu base y siempre con «+ IVA».",
    "Una liga, teléfono o correo que no está en tu base no sale.", "Nunca pide tarjeta, contraseña ni códigos.", "Un segundo revisor con IA aprueba cada respuesta antes de mandarla.",
    "Si el cliente se molesta, pide hablar con alguien o pregunta algo fuera de tu base, pasa a tu equipo.", "Siempre dice que es tu asistente, nunca se hace pasar por una persona.",
    "En horario espera a tu equipo; fuera de horario contesta y cotiza con tu base."];
  function vSupervisor() {
    if (S.falta85) return `<section class="tarj"><div class="sub">Falta correr el SQL 85 en Lab → Base de datos para ver el supervisor.</div></section>`;
    const v = S.supervisor; if (!v) return `<section class="tarj sub">Abriendo…</section>`;
    const c = v.cuentas || {};
    const kpi = (t, n, x, cls) => `<div class="kpi${cls ? " " + cls : ""}"><span>${t}</span><b>${n}</b><small>${x}</small></div>`;
    const dias = `<div class="chips" role="group" aria-label="Periodo">${[[1, "Hoy"], [7, "7 días"], [30, "30 días"]].map(([d, t]) => `<button class="chip" data-diassup="${d}" aria-pressed="${S.diasSup === d}">${t}</button>`).join("")}</div>`;
    const ev = (e) => `<div class="ev"><span class="hr">${esc(cuando(e.creado))}</span><div><b>${esc(e.cliente || "Cliente")}</b><div class="sub">${esc(e.detalle || "")}</div></div><span class="pill ${TIPO_SUP[e.tipo][1]}">${TIPO_SUP[e.tipo][0]}</span></div>`;
    return `<div class="kpis">${kpi("Acciones de " + esc(ASIS), c.total || 0, `en ${c.platicas || 0} ${c.platicas === 1 ? "plática" : "pláticas"}`)}${kpi("Salieron solas", c.salio || 0, `${c.cotizo || 0} con cotización`)}
        ${kpi("Detenidas por el revisor", c.detenida || 0, "no salieron")}${kpi("Pasaron a tu equipo", (c.persona || 0) + (c.falla || 0), `${c.falla || 0} por una falla`)}</div>
      <div class="dos"><section class="tarj" aria-label="Lo que hizo"><div class="cabtarj"><h2>Lo que hizo</h2>${dias}</div>
          ${(v.eventos || []).length ? `<div class="evs">${v.eventos.map(ev).join("")}</div>` : '<div class="sub">Todavía no hay movimientos en este periodo. Se cuentan desde que corriste el SQL 85.</div>'}</section>
        <div class="col"><section class="tarj" aria-label="Reglas que revisa"><h2>Reglas que revisa</h2>${REGLAS_SUP.map((r) => `<div class="paso"><span class="pill ok">✓</span><div class="sub">${r}</div></div>`).join("")}</section>
          <section class="tarj aprende" aria-label="Lo que tu base no contesta"><h2>Lo que tu base no contesta</h2>
            ${(v.sin_base || []).length ? v.sin_base.map((q) => `<div class="fila-q"><div><b>${esc(q.pregunta)}</b><small>${q.veces} ${q.veces === 1 ? "vez" : "veces"} en 30 días</small></div><button class="btn mini" data-a="a-base" data-q="${esc(q.pregunta)}">Agregar a mi base</button></div>`).join("")
              : '<div class="sub">Por ahora tu base contesta todo lo que preguntan.</div>'}</section></div></div>`;
  }

  /* ---------- Cobro, pedidos, saldo y factura (SQL 84) ---------- */
  function vCobro() {
    if (S.falta84) return `<section class="tarj"><div class="sub">Falta correr el SQL 84 en Lab → Base de datos para guardar tu forma de pago.</div></section>`;
    const c = S.cobro; if (!c) return `<section class="tarj sub">Abriendo…</section>`;
    return `<div class="dos"><form class="tarj" data-f="cobro" aria-label="Forma de pago"><h2>Forma de pago</h2>
        <label class="campo">Tu liga de pago<input name="liga" type="url" maxlength="300" placeholder="https://…" value="${esc(c.liga || "")}"></label>
        <div class="sub" style="margin:-4px 0 10px">La que ya usas para cobrar, por ejemplo la de tu terminal o tu banco.</div>
        <label class="campo">Datos para transferencia<textarea name="transferencia" maxlength="600" placeholder="A nombre de…, banco y CLABE">${esc(c.transferencia || "")}</textarea></label>
        <div class="acc" style="margin-top:10px"><button class="btn pri" ${S.ocupado ? "disabled" : ""}>Guardar forma de pago</button></div></form>
      <section class="tarj" aria-label="Cómo se usa"><h2>Cómo se usa</h2>
        <div class="paso"><span class="pill">1</span><div class="sub">En una cotización de la plática pulsa «Mandar forma de pago». El mensaje queda listo para que lo revises y lo mandes.</div></div>
        <div class="paso"><span class="pill">2</span><div class="sub">Cuando el cliente pague, pulsa «Marcar pagada» y escribe cuánto pagó. Nace el pedido y el cliente pasa a Ganado.</div></div>
        <div class="paso"><span class="pill">3</span><div class="sub">En Pedidos ves lo que está en el taller, el saldo y quién pidió factura.</div></div>
        <div class="sub" style="margin-top:6px">${esc(NOMBRE)} no cobra ni guarda tarjetas. Nunca pide datos de tarjeta por mensaje.</div></section></div>`;
  }
  function vPago() {
    const k = S.pago;
    return `<form class="tarj pago" data-f="pago" aria-label="Marcar pagada"><h2>Marcar pagada ${esc(k.folio || "")}</h2>
      <div class="sub">Total ${dinero(k.total || 0)}. Escribe cuánto pagó: todo o el anticipo.</div>
      <div class="pago-c"><label class="campo">Pagó<input name="monto" type="number" min="1" step="0.01" inputmode="decimal" required value="${esc(k.total || "")}"></label>
        <button class="btn pri" ${S.ocupado ? "disabled" : ""}>Guardar pago y crear pedido</button><button type="button" class="btn" data-a="pago-cierra">Cancelar</button></div></form>`;
  }
  // ---------- Envíos masivos (SQL 92) ----------
  const PRECIO_PROMO = () => Number((window.NEXUS_AJUSTES || {}).PRECIO_PROMO_MX || 0.73);
  const ESTADO_PL = { borrador: ["Sin mandar a Meta", ""], revision: ["Meta lo está revisando", "ia"], aprobada: ["Aprobado por Meta", "ok"], rechazada: ["Meta no lo aprobó", "aviso"], pausada: ["Meta lo pausó", "aviso"] };
  const ESTADO_ENV = { listo: ["Listo para salir", ""], enviando: ["Enviando", "ia"], pausado: ["En pausa", "aviso"], terminado: ["Terminado", "ok"], cancelado: ["Cancelado", ""] };
  const conNombre = (t) => esc(String(t || "")).replaceAll("{{nombre}}", '<span class="env-var">nombre</span>');
  const burbuja = (texto, nombre) => `<div class="env-tel"><div class="env-burb">${esc(String(texto || "").replaceAll("{{nombre}}", nombre || "Sofía"))}<span class="env-boton">Ya no quiero promociones</span></div></div>`;
  function vEnvios() {
    const cab = `<div class="cab"><div><h1>Envíos</h1><div class="sub">Manda una promoción a muchos clientes a la vez por WhatsApp. Meta revisa el mensaje antes y cobra cada mensaje entregado.</div></div></div>`;
    if (S.falta92) return cab + `<section class="tarj"><div class="sub">Falta correr el SQL 92 en Lab → Base de datos para usar Envíos.</div></section>`;
    const d = S.envios, n = S.envNuevo; if (!d || !n) return cab + `<section class="tarj sub">Abriendo…</section>`;
    if (!d.whatsapp) return cab + `<section class="tarj"><h2>Primero conecta WhatsApp</h2><div class="sub">Los envíos salen por tu WhatsApp. Messenger e Instagram no dejan mandar promociones a quien no te escribió en las últimas 24 horas.</div><button class="btn pri" data-v="ajustes">Ir a Ajustes</button></section>`;
    const pasos = [["1", "A quién"], ["2", "Mensaje"], ["3", "Revisa y manda"]];
    const barra = `<ol class="env-pasos">${pasos.map(([k, t], i) => `<li class="${n.paso === i + 1 ? "act" : n.paso > i + 1 ? "hecho" : ""}"><button data-envpaso="${i + 1}" ${i + 1 > n.paso ? "disabled" : ""}><b>${k}</b>${t}</button></li>`).join("")}</ol>`;
    const aud = n.aud || { total: 0, bajas: 0, muestra: [] };
    const chip = (tipo, k, t, on) => `<button class="env-chip" data-envchip="${tipo}" data-k="${k}" aria-pressed="${on}">${t}</button>`;
    const etNombres = (S.embudo && S.embudo.etapas) || ETAPA_NOMBRE;
    const aprobadas = (d.plantillas || []).filter((t) => t.estado === "aprobada");
    const sel = (d.plantillas || []).find((t) => t.id === n.plantilla);
    let cuerpo = "";
    if (n.paso === 1) {
      cuerpo = `<section class="tarj"><h2>¿A quién le mandas?</h2><div class="sub">Si no eliges nada, va a todos los clientes de WhatsApp.</div>
        <div class="env-grupo"><span>Etapa del embudo</span><div>${ETAPAS.map((k) => chip("etapas", k, nombreEtapa(k, etNombres), n.etapas.includes(k))).join("")}</div></div>
        <div class="env-grupo"><span>Etiqueta</span><div>${Object.entries(ETIQUETA).map(([k, t]) => chip("etiquetas", k, t, n.etiquetas.includes(k))).join("")}</div></div>
        <div class="env-grupo"><span>Que te escribieron</span><select data-envdias="1" aria-label="Que te escribieron">${[[0, "Cuando sea"], [30, "En los últimos 30 días"], [90, "En los últimos 3 meses"], [365, "En el último año"]].map(([v, t]) => `<option value="${v}" ${n.dias === v ? "selected" : ""}>${t}</option>`).join("")}</select></div>
        <div class="env-cuenta"><b>${aud.total.toLocaleString("es-MX")}</b><span>${aud.total === 1 ? "persona recibe" : "personas reciben"} este envío${aud.muestra.length ? ": " + esc(aud.muestra.join(", ")) + (aud.total > aud.muestra.length ? " y más" : "") : ""}.</span>
          ${aud.bajas ? `<small>${aud.bajas} ${aud.bajas === 1 ? "pidió" : "pidieron"} no recibir promociones y no ${aud.bajas === 1 ? "entra" : "entran"}.</small>` : ""}</div>
        <div class="fila-btn"><button class="btn pri" data-a="env-sig" ${aud.total ? "" : "disabled"}>Siguiente: el mensaje</button></div></section>`;
    } else if (n.paso === 2) {
      const otras = (d.plantillas || []).filter((t) => t.estado !== "aprobada");
      cuerpo = `<section class="tarj"><h2>¿Qué les mandas?</h2>
        <div class="sub">Fuera de las 24 horas WhatsApp sólo deja mandar mensajes que Meta ya aprobó. Meta los revisa en minutos o hasta un día.</div>
        ${aprobadas.length ? `<div class="env-plantillas">${aprobadas.map((t) => `<button class="env-pl" data-envpl="${esc(t.id)}" aria-pressed="${n.plantilla === t.id}"><b>${esc(t.titulo)}</b><small>${conNombre(t.texto)}</small><span class="pill ok">Aprobado por Meta</span></button>`).join("")}</div>`
          : `<div class="msg">Todavía no tienes mensajes aprobados. Escribe uno abajo y mándalo a revisión.</div>`}
        ${otras.length ? `<h3 class="env-sub">En camino</h3><ul class="env-otras">${otras.map((t) => `<li><div><b>${esc(t.titulo)}</b><small>${conNombre(t.texto)}</small>${t.motivo ? `<small class="mal">Meta dijo: ${esc(t.motivo)}</small>` : ""}</div>
            <span class="pill ${ESTADO_PL[t.estado][1]}">${ESTADO_PL[t.estado][0]}</span>${t.estado === "borrador" || t.estado === "rechazada" ? `<button class="btn mini" data-envmeta="${esc(t.id)}">Mandar a revisión</button>` : t.estado === "revision" ? `<button class="btn mini" data-envrevisa="${esc(t.id)}">Ver si ya lo aprobó</button>` : ""}</li>`).join("")}</ul>` : ""}
        <details class="env-nuevo" ${aprobadas.length ? "" : "open"}><summary>Escribir un mensaje nuevo</summary>
          <form data-f="env-plantilla" class="form1"><label>Nombre para ti<input name="titulo" maxlength="60" required placeholder="Por ejemplo: Promo de enero"></label>
            <label>Mensaje<textarea name="texto" maxlength="1000" rows="4" required placeholder="Hola {{nombre}}, este mes tu pedido sale con 15% menos…"></textarea></label>
            <small class="sub">Escribe {{nombre}} donde quieras el nombre de cada cliente. Abajo va solo el botón «Ya no quiero promociones», que Meta pide en las promociones.</small>
            <button class="btn pri">Guardar y mandar a revisión de Meta</button></form></details>
        <div class="fila-btn"><button class="btn" data-envpaso="1">Atrás</button><button class="btn pri" data-a="env-sig" ${sel && sel.estado === "aprobada" ? "" : "disabled"}>Siguiente: revisar</button></div></section>`;
    } else {
      const cupo = d.cupo != null ? d.cupo : d.envios_dia, hoy = Math.min(cupo, aud.total);
      const costo = aud.total * PRECIO_PROMO();
      cuerpo = `<section class="tarj env-revisa"><h2>Revisa y manda</h2><div class="env-2">
          <div>${burbuja(sel ? sel.texto : "", (aud.muestra[0] || "").split(" ")[0])}<small class="sub">Así lo ve ${esc((aud.muestra[0] || "tu cliente"))}.</small></div>
          <div class="env-datos">
            <div><span>Personas</span><b>${aud.total.toLocaleString("es-MX")}</b></div>
            <div><span>Salen hoy</span><b>${hoy.toLocaleString("es-MX")}</b>${aud.total > hoy ? `<small>Tu tope es de ${d.envios_dia.toLocaleString("es-MX")} al día. Los demás salen cuando abras este envío otro día.</small>` : ""}</div>
            <div><span>Meta cobra aprox.</span><b>${dinero(costo)}</b><small>Unos ${dinero(PRECIO_PROMO())} por mensaje entregado. Lo cobra Meta a la forma de pago de tu WhatsApp, no Nuvoor.</small></div>
            <form data-f="env-crea" class="form1"><label>Nombre del envío<input name="nombre" maxlength="80" placeholder="Por ejemplo: Promo de enero a cotizados" value="${esc(n.nombre || "")}"></label>
              <button class="btn pri" ${S.corriendo ? "disabled" : ""}>Enviar a ${aud.total.toLocaleString("es-MX")} ${aud.total === 1 ? "persona" : "personas"}</button></form>
          </div></div>
        <div class="fila-btn"><button class="btn" data-envpaso="2">Atrás</button></div></section>`;
    }
    const pct = (a, b) => (b ? Math.round(a / b * 100) : 0);
    const hechos = (d.envios || []).length ? `<section class="tarj"><h2>Tus envíos</h2><div class="env-lista">${d.envios.map((e) => `<article class="env-item">
        <div class="env-it-cab"><div><b>${esc(e.nombre)}</b><small>${esc(e.mensaje || "")} · ${esc(DIA.format(new Date(e.creado)))}</small></div><span class="pill ${ESTADO_ENV[e.estado][1]}">${S.corriendo === e.id ? "Enviando…" : ESTADO_ENV[e.estado][0]}</span></div>
        <div class="barra"><i style="width:${pct(e.enviados + e.fallidos + e.omitidos, e.total)}%"></i></div>
        <div class="env-met">${[["Enviados", e.enviados], ["Entregados", e.entregados], ["Leídos", e.leidos], ["Respondieron", e.respondieron], ["Fallaron", e.fallidos]].map(([t, v]) => `<div><b>${v}</b><span>${t}</span></div>`).join("")}</div>
        ${e.error ? `<small class="sub">Último error: ${esc(e.error)}</small>` : ""}
        ${e.pendientes && e.estado !== "cancelado" ? `<div class="fila-btn"><button class="btn pri mini" data-envcorre="${esc(e.id)}" ${S.corriendo ? "disabled" : ""}>${e.estado === "listo" ? "Empezar" : "Seguir enviando"} (${e.pendientes} faltan)</button>
          ${e.estado === "enviando" && !S.corriendo ? "" : ""}<button class="btn mini" data-envcancela="${esc(e.id)}">Cancelar</button></div>` : ""}</article>`).join("")}</div></section>` : "";
    const ajuste = `<section class="tarj env-ajuste"><h2>Reglas de Meta</h2><ul class="env-reglas">
        <li>Meta deja escribir a ${d.envios_dia.toLocaleString("es-MX")} personas nuevas al día al empezar, y sube el tope solo cuando tus mensajes tienen buena calidad.</li>
        <li>Sólo mándale a quien ya te escribió o te dio su número. Si muchos bloquean o reportan, Meta baja tu tope o pausa el mensaje.</li>
        <li>${d.bajas || 0} ${d.bajas === 1 ? "cliente pidió" : "clientes pidieron"} no recibir promociones; nunca entran en un envío.</li></ul>
      <form data-f="env-dia" class="env-dia"><label>Tope por día<input name="dia" type="number" min="1" max="1000000" value="${d.envios_dia}"></label><button class="btn mini">Guardar</button><small class="sub">Súbelo sólo cuando Meta te suba el tuyo.</small></form></section>`;
    return cab + barra + cuerpo + hechos + ajuste;
  }

  function vPedidos() {
    const cab = `<div class="cab"><div><h1>Pedidos</h1><div class="sub">Lo que ya pagaron, en el taller, con su saldo y si pidieron factura.</div></div></div>`;
    if (S.falta84) return cab + `<section class="tarj"><div class="sub">Falta correr el SQL 84 en Lab → Base de datos para usar Pedidos.</div></section>`;
    const d = S.pedidos; if (!d) return cab + `<section class="tarj sub">Abriendo…</section>`;
    const r = d.resumen || {};
    const kpi = (t, v, x) => `<div class="kpi"><span>${t}</span><b>${v}</b><small>${x}</small></div>`;
    const card = (p) => `<article class="tcli ped">
        <span class="tcli-n">${p.red ? icono(p.red, "chico") : ""}<b>${esc(p.folio)} · ${esc(p.cliente || "Cliente")}</b></span>
        <span class="tcli-t">${esc((p.partidas || []).map((x) => (x.cantidad ? x.cantidad + " " : "") + (x.titulo || x.nombre || "")).filter((x) => x.trim()).join(", ") || ("Cotización " + (p.cotizacion || "")))}</span>
        <span class="tcli-m">${dinero(p.total)}${p.saldo > 0 ? ` <span class="pill aviso">Saldo ${dinero(p.saldo)}</span>` : ' <span class="pill ok">Pagado</span>'}</span>
        <span>${p.pide_factura ? (p.facturada ? '<span class="pill ok">Facturada</span>' : '<span class="pill ia">Por facturar</span>') : ""}</span>
        <select data-pedest="${esc(p.id)}" aria-label="Estado del pedido">${Object.entries(ESTADOS_PED).map(([k, t]) => `<option value="${k}" ${p.estado === k ? "selected" : ""}>${t}</option>`).join("")}</select>
        <div class="ped-checks"><label><input type="checkbox" data-pedfac="${esc(p.id)}" ${p.pide_factura ? "checked" : ""}> Pide factura</label>${p.pide_factura ? `<label><input type="checkbox" data-pedfacd="${esc(p.id)}" ${p.facturada ? "checked" : ""}> Ya se facturó</label>` : ""}</div>
        <div class="archivo-acc">${p.saldo > 0 ? `<button class="btn mini" data-a="ped-pago" data-id="${esc(p.id)}" data-saldo="${esc(p.saldo)}">Registrar pago</button>` : ""}
          ${p.platica_id && !String(p.platica_id).startsWith("x") ? `${p.saldo > 0 ? `<button class="btn mini" data-a="ped-msg" data-tipo="saldo" data-id="${esc(p.id)}">Recordar saldo</button>` : ""}
          ${p.pide_factura && !p.facturada ? `<button class="btn mini" data-a="ped-msg" data-tipo="factura" data-id="${esc(p.id)}">Pedir datos de factura</button>` : ""}
          ${p.estado === "listo" ? `<button class="btn mini" data-a="ped-msg" data-tipo="listo" data-id="${esc(p.id)}">Avisar que está listo</button>` : ""}` : ""}</div>
        ${S.pagoPed === p.id ? `<form class="pago-c" data-f="pedpago" data-id="${esc(p.id)}"><label class="campo">Pagó<input name="monto" type="number" min="1" step="0.01" max="${esc(p.saldo)}" required value="${esc(p.saldo)}"></label><button class="btn pri">Guardar</button></form>` : ""}
      </article>`;
    const cols = Object.keys(ESTADOS_PED).map((k) => { const ps = (d.pedidos || []).filter((p) => p.estado === k);
      return `<section class="ecol" style="--ec:${COLOR_PED[k]}" aria-label="${ESTADOS_PED[k]}"><header><span class="punto"></span><b>${ESTADOS_PED[k]}</b><span class="cuenta">${ps.length}</span></header>
        <div class="ecol-cards">${ps.map(card).join("") || '<div class="sub vacio">Nada aquí.</div>'}</div></section>`; }).join("");
    return cab + `<div class="kpis">${kpi("Saldo por cobrar", dinero(r.saldo || 0), `${r.con_saldo || 0} ${r.con_saldo === 1 ? "pedido" : "pedidos"} con saldo`)}${kpi("En el taller", String(r.en_taller || 0), "por producir y en producción")}
      ${kpi("Por facturar", String(r.por_facturar || 0), "pidieron factura y falta")}${kpi("Pedidos a la vista", String((d.pedidos || []).length), "entregados de los últimos 30 días")}</div>
      <div class="embudo ped4">${cols}</div>
      <div class="sub embudo-pie">Los recordatorios dejan el mensaje listo en la plática para que lo revises y lo mandes. Meta sólo deja contestar dentro de las 24 horas del último mensaje del cliente.</div>`;
  }
  // Textos de cobro y recordatorios: quedan en el borrador de la plática para revisarlos.
  async function borradorEn(platica, texto) {
    S.vista = "bandeja"; S.sub = "platicas"; S.ficha = null; S.abierta = platica; S.mockup = null; S.pago = null; S.cotizando = false; S.borrador = texto;
    await cargaBandeja(); pinta(); const t = raiz.querySelector('[data-k="borrador"]'); if (t) t.focus();
    aviso("Revisa el mensaje y pulsa Enviar.");
  }
  async function textoCobro(cot) {
    if (!S.cobro) await cargaCobro();
    const c = S.cobro || {};
    if (!c.liga && !c.transferencia) return null;
    return [`Para confirmar tu pedido de la cotización ${cot.folio} por ${dinero(cot.total)} con IVA, puedes pagar así:`,
      c.liga ? "Liga de pago: " + c.liga : "", c.transferencia || "", "Cuando pagues, mándanos tu comprobante por aquí. ¡Gracias!"].filter(Boolean).join("\n");
  }

  /* ---------- Mockup con el logo del cliente (SQL 83) ---------- */
  function vMockup() {
    const k = S.mockup;
    const chips = (obj, campo) => Object.entries(obj).map(([v, t]) => `<button type="button" class="chip" data-mk="${campo}" data-val="${v}" aria-pressed="${k[campo] === v}">${t}</button>`).join("");
    const barra = (campo, t, min, max) => `<label class="tbarra"><span class="top"><b>${t}</b></span><input type="range" min="${min}" max="${max}" value="${k[campo]}" data-k="mk-${campo}" aria-label="${t}"></label>`;
    return `<section class="mockup" aria-label="Mockup con el logo del cliente">
      <div class="mockup-lienzo"><canvas id="mkLienzo" width="640" height="640" role="img" aria-label="Mockup de ${esc(PRODUCTOS[k.producto])} con el logo del cliente"></canvas>${k.cargando ? '<div class="sub mk-cargando">Bajando el logo…</div>' : ""}</div>
      <div class="mockup-ctl">
        <div class="chips" role="group" aria-label="Producto">${chips(PRODUCTOS, "producto")}</div>
        <div class="chips" role="group" aria-label="Color">${chips(COLORES, "color")}</div>
        ${barra("escala", "Tamaño del logo", 15, 95)}${barra("x", "Mover a los lados", 0, 100)}${barra("y", "Mover arriba o abajo", 0, 100)}
        <label class="campo">Mensaje para el cliente<input data-k="mk-texto" maxlength="300" value="${esc(k.texto)}"></label>
        <div class="acc"><button class="btn pri" data-a="mk-manda" ${S.enviando || k.cargando || k.error ? "disabled" : ""}>${S.enviando ? "Mandando…" : "Mandar al cliente"}</button>
          <button class="btn" data-a="mk-baja" ${k.cargando || k.error ? "disabled" : ""}>Descargar</button><button class="btn" data-a="mk-cierra">Cerrar</button></div>
        <div class="sub">${k.error ? esc(k.error) : "Es una vista aproximada: los colores y la medida final se confirman antes de producir."}</div>
      </div></section>`;
  }
  // El logo de ejemplo (sin datos reales).
  const LOGO_EJEMPLO = "data:image/svg+xml;charset=utf-8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><circle cx="200" cy="200" r="180" fill="#4c4780"/><circle cx="200" cy="200" r="120" fill="#79cce0"/><text x="200" y="228" font-family="Arial" font-size="92" font-weight="700" text-anchor="middle" fill="#120f33">LM</text></svg>');
  let mkImg = null;
  async function abreMockup(id) {
    S.cotizando = false; S.mockup = { mensaje: id, producto: "playera", color: "#ffffff", escala: 70, x: 50, y: 40, texto: "Te mando el mockup con tu logo.", cargando: true, error: "" }; mkImg = null; pinta();
    try {
      const url = DEMO ? LOGO_EJEMPLO : (await funcion("archivo", { mensaje: id })).url;
      await new Promise((ok, mal) => { const im = new Image(); im.crossOrigin = "anonymous"; im.onload = () => { mkImg = im; ok(); }; im.onerror = () => mal(new Error("No pude abrir la imagen del cliente.")); im.src = url; });
    } catch (e) { S.mockup.error = leeError(e); }
    S.mockup.cargando = false; pinta(); dibujaMockup();
  }
  function dibujaMockup() {
    const cv = raiz.querySelector("#mkLienzo"); if (!cv || !S.mockup) return;
    const k = S.mockup, c = cv.getContext("2d"), W = cv.width, H = cv.height;
    c.clearRect(0, 0, W, H); c.fillStyle = "#eef1f8"; c.fillRect(0, 0, W, H);
    const tela = k.color, borde = "rgba(20,24,40,.35)";
    c.lineWidth = 3; c.strokeStyle = borde; c.fillStyle = tela;
    let area;   // zona donde va el logo: x, y, ancho, alto
    c.save(); c.shadowColor = "rgba(20,24,60,.25)"; c.shadowBlur = 24; c.shadowOffsetY = 10;
    if (k.producto === "playera") {
      c.beginPath(); c.moveTo(220, 90); c.quadraticCurveTo(320, 140, 420, 90); c.lineTo(560, 160); c.lineTo(510, 260); c.lineTo(460, 235); c.lineTo(460, 570);
      c.lineTo(180, 570); c.lineTo(180, 235); c.lineTo(130, 260); c.lineTo(80, 160); c.closePath(); c.fill(); c.shadowColor = "transparent"; c.stroke();
      c.beginPath(); c.moveTo(220, 90); c.quadraticCurveTo(320, 160, 420, 90); c.stroke();
      area = [215, 175, 210, 240];
    } else if (k.producto === "taza") {
      c.beginPath(); c.roundRect(150, 170, 290, 340, 26); c.fill(); c.shadowColor = "transparent"; c.stroke();
      c.lineWidth = 34; c.strokeStyle = tela; c.beginPath(); c.arc(450, 330, 70, -Math.PI / 2.4, Math.PI / 2.4); c.stroke();
      c.lineWidth = 3; c.strokeStyle = borde; c.beginPath(); c.arc(450, 330, 88, -Math.PI / 2.4, Math.PI / 2.4); c.stroke(); c.beginPath(); c.arc(450, 330, 52, -Math.PI / 2.4, Math.PI / 2.4); c.stroke();
      c.beginPath(); c.ellipse(295, 170, 145, 18, 0, 0, Math.PI * 2); c.fillStyle = "rgba(0,0,0,.12)"; c.fill(); c.stroke();
      area = [185, 220, 220, 250];
    } else if (k.producto === "gorra") {
      c.beginPath(); c.moveTo(140, 400); c.bezierCurveTo(140, 170, 500, 170, 500, 400); c.closePath(); c.fill(); c.shadowColor = "transparent"; c.stroke();
      c.beginPath(); c.moveTo(120, 400); c.quadraticCurveTo(320, 470, 560, 410); c.quadraticCurveTo(600, 440, 560, 460); c.quadraticCurveTo(320, 520, 110, 430); c.closePath(); c.fill(); c.stroke();
      c.beginPath(); c.arc(320, 215, 9, 0, Math.PI * 2); c.stroke();
      area = [235, 260, 170, 120];
    } else if (k.producto === "tarjeta") {
      c.beginPath(); c.roundRect(110, 200, 420, 240, 14); c.fill(); c.shadowColor = "transparent"; c.stroke();
      area = [130, 220, 380, 200];
    } else {
      c.beginPath(); c.rect(50, 190, 540, 270); c.fill(); c.shadowColor = "transparent"; c.stroke();
      c.fillStyle = "#c9ced9"; [[64, 204], [576, 204], [64, 446], [576, 446], [320, 204], [320, 446]].forEach(([x, y]) => { c.beginPath(); c.arc(x, y, 7, 0, Math.PI * 2); c.fill(); c.stroke(); });
      area = [80, 215, 480, 220];
    }
    c.restore();
    if (mkImg) {
      const [ax, ay, aw, ah] = area, prop = mkImg.width / mkImg.height || 1;
      let w = aw * k.escala / 100, h = w / prop; if (h > ah * k.escala / 100) { h = ah * k.escala / 100; w = h * prop; }
      const x = ax + (aw - w) * k.x / 100, y = ay + (ah - h) * k.y / 100;
      c.save(); if (k.producto === "taza") { c.beginPath(); c.roundRect(150, 170, 290, 340, 26); c.clip(); } c.drawImage(mkImg, x, y, w, h); c.restore();
    }
  }

  /* ---------- Embudo y ficha del cliente (SQL 82) ---------- */
  const nombreEtapa = (k, et) => esc((et || ETAPA_NOMBRE)[k] || ETAPA_NOMBRE[k] || k);
  // ---------- Nuvoor CRM (SQL 95): anuncios, mensajes programados y reparto automático ----------
  const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  const nombreMes = (d) => { const [y, m] = String(d).slice(0, 7).split("-").map(Number); return MESES[m - 1] ? MESES[m - 1].replace(/^./, (c) => c.toUpperCase()) + " " + y : String(d); };
  function vAnuncios() {
    if (S.falta95) return esDueno() ? `<section class="tarj mq-anuncios"><h2>¿Qué anuncio te trae clientes?</h2><div class="sub">Falta correr el SQL 95 en Lab → Base de datos para ver qué anuncio vende más.</div></section>` : "";
    const a = S.anuncios; if (!a) return "";
    const orden = S.anunOrden || "ventas";
    const fil = (a.filas || []).slice().sort((x, y) => (orden === "prospectos" ? y.prospectos - x.prospectos : (y.vendido - x.vendido) || (y.ventas - x.ventas)));
    const max = Math.max(1, ...fil.map((x) => (orden === "prospectos" ? x.prospectos : Number(x.vendido) || 0)));
    const ic = (r) => r === "facebook" ? icono("messenger", "chico") : r === "instagram" ? icono("instagram", "chico") : '<span class="mq-sin" aria-hidden="true">·</span>';
    const meses = (a.meses || []).length ? a.meses : [a.mes];
    const conAnuncio = fil.some((x) => x.anuncio);
    const fila = (x, i) => { const v = orden === "prospectos" ? x.prospectos : Number(x.vendido) || 0;
      return `<li><span class="mq-pos">${i + 1}</span>${ic(x.red)}<div class="mq-an"><b>${x.anuncio ? esc(x.titulo || "Anuncio " + x.anuncio) : "Sin anuncio: te escribieron directo"}</b>
        <small>${x.prospectos} ${x.prospectos === 1 ? "prospecto" : "prospectos"} · ${x.ventas} ${x.ventas === 1 ? "venta" : "ventas"} · ${x.prospectos ? Math.round(x.ventas / x.prospectos * 100) : 0}% cierra</small>
        <div class="barra"><i style="width:${Math.round(v / max * 100)}%"></i></div></div><b class="mq-v">${orden === "prospectos" ? x.prospectos : dinero(v)}</b></li>`; };
    return `<section class="tarj mq-anuncios"><div class="cabtarj"><h2>¿Qué anuncio te trae clientes?</h2>
        <select data-anunmes="1" aria-label="Mes">${meses.map((m) => `<option value="${esc(m)}" ${String(m).slice(0, 7) === String(a.mes).slice(0, 7) ? "selected" : ""}>${esc(nombreMes(m))}</option>`).join("")}</select></div>
      <div class="chips">${[["todas", "Todos"], ["facebook", "Facebook"], ["instagram", "Instagram"]].map(([k, t]) => `<button class="chip" data-anunred="${k}" aria-pressed="${(a.red || "todas") === k}">${t}</button>`).join("")}
        <span class="mq-sep"></span>${[["ventas", "Más vende"], ["prospectos", "Más prospectos"]].map(([k, t]) => `<button class="chip" data-anunorden="${k}" aria-pressed="${orden === k}">${t}</button>`).join("")}</div>
      ${fil.length ? `<ol class="mq-rank">${fil.map(fila).join("")}</ol>` : `<div class="sub vacio">Nadie llegó en ${esc(nombreMes(a.mes).toLowerCase())}${(a.red || "todas") !== "todas" ? " por anuncios de esta red" : ""}.</div>`}
      <div class="sub">${conAnuncio ? "" : "Todavía nadie llegó por un anuncio. "}Cuenta a los clientes que tocan un anuncio de «Enviar mensaje» en Facebook o Instagram: Meta dice de qué anuncio vienen. Una venta es Ganado en el embudo o una cotización pagada.</div></section>`;
  }
  // Mensaje programado. Las horas se eligen en la hora de México (sin horario de verano).
  const MX = 6 * 36e5;
  const horaMX = (h, dias) => { const d = new Date(Date.now() - MX); d.setUTCDate(d.getUTCDate() + dias); d.setUTCHours(h, 0, 0, 0); return new Date(d.getTime() + MX); };
  const opcionHora = (k) => { if (k === "1h") return new Date(Date.now() + 36e5); if (k === "hoy6") return horaMX(18, 0); if (k === "man9") return horaMX(9, 1);
    if (k === "lun9") { const hoy = new Date(Date.now() - MX).getUTCDay(); return horaMX(9, (8 - hoy) % 7 || 7); }
    const t = Date.parse(String(k || "") + ":00-06:00"); return isNaN(t) ? null : new Date(t); };
  const aLocalMX = (d) => new Date(d.getTime() - MX).toISOString().slice(0, 16);
  function vProgramados() {
    const lista = ((S.prog && S.prog.programados) || []).filter((x) => x.estado === "pendiente" || x.estado === "enviando" || x.estado === "vencido" || x.estado === "fallo");
    if (!lista.length) return "";
    const est = { pendiente: "Programado", enviando: "Saliendo", vencido: "No salió: pasaron 24 horas", fallo: "No salió" };
    return `<div class="prog-lista">${lista.map((x) => { const d = new Date(x.cuando);
      return `<div class="msg ${x.estado === "pendiente" || x.estado === "enviando" ? "espera" : "aviso"}"><b>${est[x.estado]} · ${esc(DIA.format(d) + " " + HORA.format(d))}</b> · ${esc(x.texto)}${x.error && x.estado === "fallo" ? ` <small>(${esc(x.error)})</small>` : ""}
        ${x.estado === "pendiente" ? ` <button class="enlace" data-progcancela="${esc(x.id)}">Cancelar</button>` : ""}</div>`; }).join("")}</div>`;
  }
  function vProgramar() {
    if (S.falta95) return `<div class="mq-prog"><div class="cabtarj"><b>¿Cuándo sale?</b><button class="btn mini" data-a="prog-cierra">Cerrar</button></div><div class="sub">Falta correr el SQL 95 en Lab → Base de datos para programar mensajes.</div></div>`;
    const limite = S.prog && S.prog.limite ? new Date(S.prog.limite) : null;
    const op = [["1h", "En 1 hora"], ["hoy6", "Hoy a las 6 p.m."], ["man9", "Mañana 9 a.m."], ["lun9", "El lunes 9 a.m."]];
    const sel = S.progCuando ? opcionHora(S.progCuando) : null;
    const pasada = sel && sel.getTime() < Date.now() + 60e3, fuera = sel && (!limite || sel > limite);
    const red = S.hilo && S.hilo.platica && S.hilo.platica.red;
    return `<div class="mq-prog"><div class="cabtarj"><b>¿Cuándo sale?</b><button class="btn mini" data-a="prog-cierra">Cerrar</button></div>
      <div class="chips">${op.map(([k, t]) => `<button class="chip" data-progcuando="${k}" aria-pressed="${S.progCuando === k}">${t}</button>`).join("")}
        <input type="datetime-local" data-progfecha="1" aria-label="Otra fecha y hora" class="mq-fecha" value="${S.progCuando && S.progCuando.includes("T") ? esc(S.progCuando) : ""}" min="${aLocalMX(new Date(Date.now() + 2 * 60e3))}"></div>
      ${sel ? `<div class="msg${pasada || fuera ? " aviso" : ""}">${pasada ? "Esa hora ya pasó. Elige otra."
        : fuera ? `Para esa hora ya habrán pasado 24 horas del último mensaje del cliente${limite ? ` (se cumplen el ${esc(DIA.format(limite) + " a las " + HORA.format(limite))})` : ""}. ${red === "whatsapp" ? `WhatsApp sólo deja mandar un mensaje aprobado por Meta, desde Envíos, que cuesta unos ${dinero(PRECIO_PROMO())} si es de promoción.` : "Messenger e Instagram no dejan escribirle hasta que vuelva a escribir."}`
        : "Sale dentro de las 24 horas del último mensaje del cliente: va tal cual lo escribiste y no cuesta."}</div>` : ""}
      <div class="sub">Escribe el mensaje abajo y pulsa programar. Sale una sola vez, aunque nadie tenga abierto ${esc(NOMBRE)}.</div>
      <div class="acc"><button class="btn pri" data-a="prog-ok" ${sel && !pasada && !fuera && !S.ocupado ? "" : "disabled"}>${sel && !pasada && !fuera ? "Programar para el " + esc(DIA.format(sel) + " " + HORA.format(sel)) : "Elige cuándo"}</button></div></div>`;
  }
  function vReparto() {
    if (!esDueno()) return "";
    if (S.falta95) return `<section class="tarj mq-reparto"><h2>Reparto de chats nuevos</h2><div class="sub">Falta correr el SQL 95 en Lab → Base de datos para repartir los chats solos.</div></section>`;
    const r = S.reparto; if (!r) return "";
    return `<section class="tarj mq-reparto"><div class="cabtarj"><h2>Reparto de chats nuevos</h2>
        <label class="interruptor"><input type="checkbox" data-repauto="1" ${r.auto ? "checked" : ""}><span></span>${r.auto ? "Automático" : "Manual"}</label></div>
      ${r.auto ? `<div class="mq-modos">${[["turnos", "Por turnos", "Uno a cada quien, en orden."], ["menos", "Al que tiene menos", "Al que tiene menos chats abiertos ahora."]].map(([k, t, d]) => `<button class="mq-modo" data-repmodo="${k}" aria-pressed="${r.modo === k}"><b>${t}</b><small>${d}</small></button>`).join("")}</div>
        <ul class="mq-reglas"><li>Sólo entre quien trabaja hoy y tiene «Recibe» encendido.</li><li>Si el cliente ya habló con alguien, vuelve con esa misma persona, también si escribe por otra red con el mismo teléfono.</li><li>Fuera de horario contesta ${esc(ASIS)} y el chat se reparte al abrir.${r.esperan ? ` Ahora esperan ${r.esperan}.` : ""}</li></ul>`
      : `<div class="sub">Los chats nuevos esperan a que alguien los tome o se los asignes.</div>`}
      <div class="mq-gente">${(r.personas || []).map((p) => `<div class="mq-p"><span class="avg chico">${esc(iniciales(p.nombre || "?"))}</span><div><b>${esc(p.nombre || "Sin nombre")}</b><small>${p.hoy ? p.abiertas + (p.abiertas === 1 ? " chat abierto" : " chats abiertos") : "No trabaja hoy"}</small></div>
          <button class="pill${p.recibe ? " ok" : ""}" data-reprecibe="${esc(p.usuario)}" data-v2="${p.recibe ? "0" : "1"}" aria-pressed="${p.recibe}" title="${p.recibe ? "Recibe chats nuevos. Pulsa para quitarlo." : "No recibe chats nuevos. Pulsa para que reciba."}">${p.recibe ? "Recibe" : "No recibe"}</button></div>`).join("")}</div></section>`;
  }

  function vEmbudo() {
    const cab = (sub) => `<div class="cab"><div><h1>Embudo</h1><div class="sub">${sub}</div></div>
      <div class="chips" role="group" aria-label="Red">${[["todas", "Todas"], ["whatsapp", "WhatsApp"], ["messenger", "Messenger"], ["instagram", "Instagram"]].map(([k, t]) => `<button class="chip" data-redemb="${k}" aria-pressed="${(S.redEmbudo || "todas") === k}">${t}</button>`).join("")}</div></div>`;
    if (S.falta82) return cab("") + `<section class="tarj"><div class="sub">Falta correr el SQL 82 en Lab → Base de datos para usar el embudo y la ficha del cliente.</div></section>`;
    const e = S.embudo; if (!e) return cab("") + `<section class="tarj sub">Abriendo…</section>`;
    const r = e.resumen || {}, et = e.etapas;
    const kpi = (t, v, d) => `<div class="kpi"><span>${t}</span><b>${v}</b><small>${d}</small></div>`;
    const opciones = (k) => ETAPAS.map((x) => `<option value="${x}" ${x === k ? "selected" : ""}>${nombreEtapa(x, et)}</option>`).join("");
    const tarjeta = (p, k) => `<article class="tcli" draggable="true" data-drag="${esc(p.id)}">
        <button class="tcli-abre" data-ficha="${esc(p.id)}" aria-label="Abrir ficha de ${esc(p.nombre || "cliente")}">
          <span class="tcli-n">${icono(p.red, "chico")}<b>${esc(p.nombre || "Cliente")}</b></span>
          <span class="tcli-t">${esc(p.empresa || p.ultimo_texto || "")}</span>
          ${p.monto ? `<span class="tcli-m">${dinero(p.monto)}${p.folio ? ` <small>${esc(p.folio)}</small>` : ""}</span>` : ""}
          ${p.necesita_persona ? '<span class="pill aviso">Pasó a persona</span>' : ""}</button>
        <select data-mueve="${esc(p.id)}" aria-label="Mover a otra etapa">${opciones(k)}</select></article>`;
    const col = (c) => `<section class="ecol" data-col="${c.etapa}" aria-label="${nombreEtapa(c.etapa, et)}" style="--ec:${ETAPA_COLOR[c.etapa]}">
        <header><span class="punto"></span><b>${nombreEtapa(c.etapa, et)}</b><span class="cuenta">${c.cuenta}</span></header>
        <div class="ecol-total">${dinero(c.total || 0)}</div>
        <div class="ecol-cards">${(c.platicas || []).map((p) => tarjeta(p, c.etapa)).join("") || '<div class="sub vacio">Nadie aquí todavía.</div>'}</div></section>`;
    const renombra = S.renombrando ? `<form class="tarj renombra" data-f="etapas"><h2>Nombres de las etapas</h2><div class="renombra-c">${ETAPAS.map((k) => `<label class="campo">${ETAPA_NOMBRE[k]}<input name="${k}" maxlength="24" required value="${nombreEtapa(k, et)}"></label>`).join("")}</div>
        <div class="acc"><button class="btn pri">Guardar nombres</button><button type="button" class="btn" data-a="renombra-no">Cancelar</button></div></form>` : "";
    return cab("Cada cliente en su etapa, con lo que vale. Pasa sola a Cotizado cuando le mandas una cotización.")
      + `<div class="kpis">${kpi("Por cerrar", dinero(r.abierto || 0), `en ${nombreEtapa("cotizado", et)} y ${nombreEtapa("negociacion", et)}`)}${kpi("Ganado este mes", dinero(r.ganado_mes || 0), `${r.ganados_mes || 0} ${r.ganados_mes === 1 ? "cliente" : "clientes"}`)}
        ${kpi("Cotizaciones del mes", String(r.cotizaciones_mes || 0), dinero(r.cotizado_mes || 0) + " cotizado")}${kpi("Clientes nuevos del mes", String(r.nuevos_mes || 0), `${r.perdidos_mes || 0} ${r.perdidos_mes === 1 ? "perdido" : "perdidos"} este mes`)}</div>`
      + vAnuncios()
      + renombra
      + `<div class="embudo">${(e.columnas || []).map(col).join("")}</div>
      <div class="sub embudo-pie">El monto es el valor que escribes en la ficha o, si no hay, la última cotización. Arrastra una tarjeta o usa «Mover» para cambiarla de etapa.${esDueno() && !S.renombrando ? ' <button class="enlace" data-a="renombra">Cambiar nombres de las etapas</button>' : ""}</div>`;
  }

  function vFicha() {
    const f = S.ficha, et = f.etapas, red = RED[f.red] || ["", "", ""];
    return `<div class="capa" data-a="ficha-cierra"><section class="ficha" role="dialog" aria-modal="true" aria-label="Ficha de ${esc(f.nombre || "cliente")}">
      <div class="ficha-cab">${avatar(f.platica_id || f.id, f.red, f.nombre, "chico")}<div><h2>${esc(f.nombre || "Cliente")}</h2><small>${esc(red[0])}${f.telefono ? " · " + esc(f.telefono) : ""}${f.atiende ? " · atiende " + esc(f.atiende) : ""}</small></div>
        <button class="btn" data-a="ficha-cierra" aria-label="Cerrar ficha">✕</button></div>
      <div class="ficha-datos"><div><span>Etapa</span><select data-mueve="${esc(f.id)}" aria-label="Etapa">${ETAPAS.map((x) => `<option value="${x}" ${x === f.etapa ? "selected" : ""}>${nombreEtapa(x, et)}</option>`).join("")}</select></div>
        <div><span>Cotizado</span><b>${dinero(f.cotizado || 0)}</b></div><div><span>Mensajes</span><b>${f.mensajes || 0}</b></div><div><span>Desde</span><b>${esc(DIA.format(new Date(f.creado)))}</b></div></div>
      <form data-f="ficha" class="ficha-forma">
        <label class="campo">Nombre<input name="nombre" maxlength="80" value="${esc(f.nombre || "")}"></label>
        <label class="campo">Empresa<input name="empresa" maxlength="80" value="${esc(f.empresa || "")}"></label>
        <label class="campo">Correo<input name="correo" type="email" maxlength="120" value="${esc(f.correo || "")}"></label>
        <label class="campo">Valor de la venta (opcional)<input name="valor" type="number" min="0" step="1" inputmode="decimal" value="${f.valor == null ? "" : esc(f.valor)}" placeholder="Vacío: cuenta la última cotización"></label>
        <label class="campo ancho">Notas<textarea name="notas" maxlength="1000">${esc(f.notas || "")}</textarea></label>
        <div class="acc ancho"><button class="btn pri" ${S.ocupado ? "disabled" : ""}>Guardar ficha</button>${String(f.id).startsWith("x") ? "" : `<button type="button" class="btn" data-pl="${esc(f.id)}" data-desde-ficha="1">Abrir plática</button>`}${S.citasCfg && S.citasCfg.activo && !String(f.id).startsWith("x") ? `<button type="button" class="btn" data-a="cita-de" data-id="${esc(f.id)}" data-nombre="${esc(f.nombre || "")}">Agendar cita</button>` : ""}</div>
      </form>
      <h3>Archivos</h3>
      ${f.archivos == null ? '<div class="sub">Falta correr el SQL 83 en Lab → Base de datos para ver los archivos de la plática.</div>'
        : f.archivos.length ? `<div class="ficha-cots">${f.archivos.map((x) => `<div class="fila"><b>${QUE_ARCHIVO[x.clase] || "Archivo"}</b><span>${esc(x.nombre || x.texto || (x.de === "cliente" ? "lo mandó el cliente" : "lo mandaste tú"))}</span><small>${esc(DIA.format(new Date(x.creado)))}</small><button class="btn mini" data-a="archivo" data-id="${esc(x.id)}">Ver</button></div>`).join("")}</div>`
        : '<div class="sub">Todavía no hay fotos ni documentos en esta plática.</div>'}
      <h3>Cotizaciones</h3>
      ${(f.cotizaciones || []).length ? `<div class="ficha-cots">${f.cotizaciones.map((c) => `<div class="fila"><b>${esc(c.folio)}</b><span>${dinero(c.total)}</span><small>${esc(DIA.format(new Date(c.creado)))}${c.hecha_por === "ia" ? " · por " + esc(ASIS) : ""}</small><button class="btn mini" data-a="pagada" data-id="${esc(c.id)}" data-folio="${esc(c.folio)}" data-total="${esc(c.total)}">Marcar pagada</button></div>`).join("")}</div>${S.pago && S.ficha ? vPago() : ""}` : '<div class="sub">Todavía no le mandas cotización.</div>'}
    </section></div>`;
  }

  /* ---------- Citas (SQL 88) ---------- */
  const DUR = [15, 20, 30, 45, 60, 90, 120];
  const ESTADO_CITA = { agendada: "Agendada", confirmada: "Confirmada", asistio: "Asistió", no_vino: "No vino", cancelada: "Cancelada" };
  const SEM = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"], MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  // «2026-12-24T10:30» (hora del negocio) → partes para mostrar, sin cambiar de zona.
  const partesHora = (x) => { const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(x || "")); if (!m) return null;
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); return { dia: m[1] + m[2] + m[3], texto: SEM[d.getUTCDay()] + " " + (+m[3]) + " " + MES[+m[2] - 1], hora: (+m[4] % 12 || 12) + ":" + m[5] + (+m[4] < 12 ? " a. m." : " p. m.") }; };
  const horaCita = (x) => { const p = partesHora(x); return p ? p.texto + ", " + p.hora : ""; };
  const haceRato = (t) => { if (!t) return ""; const m = Math.round((Date.now() - Date.parse(t)) / 60000); return m < 1 ? "hace un momento" : m < 60 ? `hace ${m} min` : `hace ${Math.round(m / 60)} h`; };
  // Fechas del calendario: «AAAA-MM-DD» en la hora del negocio, sin cambiar de zona.
  const fD = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);
  const sumaDias = (x, n) => { const [y, m, d] = x.split("-").map(Number); return fD(y, m, d + n); };
  const diaSem = (x) => { const [y, m, d] = x.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };
  const lunesDe = (x) => sumaDias(x, -((diaSem(x) + 6) % 7));
  const hoyCal = () => new Intl.DateTimeFormat("en-CA", { timeZone: (S.citas && S.citas.zona) || "America/Mexico_City" }).format(new Date());
  const MESES_L = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  const DIAS_C = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
  const minDe = (x) => { const m = /T(\d{2}):(\d{2})/.exec(x || ""); return m ? +m[1] * 60 + +m[2] : 0; };
  const hhmm = (min) => (Math.floor(min / 60) % 12 || 12) + ":" + String(min % 60).padStart(2, "0") + (min < 720 ? " a. m." : " p. m.");
  function rangoCal() {
    const c = S.cal || (S.cal = { vista: window.innerWidth < 760 ? "dia" : "semana", dia: hoyCal() });
    if (c.vista === "mes") { const [y, m] = c.dia.split("-").map(Number); const ini = lunesDe(fD(y, m, 1)); return { desde: ini, dias: 42 }; }
    return { desde: lunesDe(c.dia), dias: 7 };
  }
  function tituloCal() {
    const c = S.cal, [y, m, d] = c.dia.split("-").map(Number);
    if (c.vista === "mes") return MESES_L[m - 1].charAt(0).toUpperCase() + MESES_L[m - 1].slice(1) + " " + y;
    if (c.vista === "dia") return DIAS[(diaSem(c.dia) + 6) % 7][1] + " " + d + " de " + MESES_L[m - 1];
    const l = lunesDe(c.dia), f = sumaDias(l, 6), [, m1, d1] = l.split("-").map(Number), [y2, m2, d2] = f.split("-").map(Number);
    return d1 + (m1 !== m2 ? " " + MES[m1 - 1] : "") + " – " + d2 + " " + MES[m2 - 1] + " " + y2;
  }
  // Horas que se ven: el horario del negocio (sin horario, de 9 a 6) y cualquier cita fuera de él.
  function horasCal(citas) {
    let a = 24 * 60, z = 0; const h = (S.citasCfg && S.citasCfg.horario) || {};
    for (const k of Object.keys(h)) { const x = h[k] || {}; if (x.de && x.a) { a = Math.min(a, minDe("T" + x.de)); z = Math.max(z, minDe("T" + x.a)); } }
    if (z <= a) { a = 9 * 60; z = 18 * 60; }
    for (const c of citas) { a = Math.min(a, minDe(c.inicio)); z = Math.max(z, minDe(c.inicio) + c.minutos); }
    return [Math.floor(a / 60), Math.ceil(z / 60)];
  }
  const PX_HORA = 84;
  function colDia(dia, citas, libres, [h0, h1], hoy) {
    const del = citas.filter((c) => c.inicio.slice(0, 10) === dia), lib = libres.filter((x) => x.slice(0, 10) === dia);
    const dur = (S.citasCfg && S.citasCfg.minutos) || 30, top = (min) => ((min - h0 * 60) / 60) * PX_HORA;
    const bloques = del.map((c) => { const r = RED[c.red] || ["", "", "#4458a4"];
      const alto = Math.max(26, (c.minutos / 60) * PX_HORA - 3), corta = alto < 50;
      return `<button class="cal-cita ${c.estado}${corta ? " corta" : ""}" data-cita="${esc(c.id)}" style="top:${top(minDe(c.inicio))}px;height:${alto}px;--rc:${r[2]}" aria-label="${esc(c.cliente)} a las ${esc(hhmm(minDe(c.inicio)))}">
        <b>${c.hecha_por === "ia" ? '<i class="ia" title="La agendó la IA">IA</i>' : ""}${esc(String(c.cliente || "Cita").replace(/\s*\(ejemplo\)/, ""))}</b><span>${esc(hhmm(minDe(c.inicio)))}${c.servicio ? " · " + esc(c.servicio) : ""}</span></button>`; }).join("");
    const huecos = lib.map((x) => `<button class="cal-libre" data-a="cita-nueva" data-hora="${esc(x)}" style="top:${top(minDe(x))}px;height:${(dur / 60) * PX_HORA - 3}px" aria-label="Agendar a las ${esc(hhmm(minDe(x)))}"><span>+ ${esc(hhmm(minDe(x)))}</span></button>`).join("");
    let ahora = "";
    if (dia === hoy) { const n = new Date(), m = Number(new Intl.DateTimeFormat("en-GB", { timeZone: (S.citas && S.citas.zona) || "America/Mexico_City", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(n).replace(":", "")); const mm = Math.floor(m / 100) * 60 + m % 100;
      if (mm >= h0 * 60 && mm <= h1 * 60) ahora = `<i class="cal-ahora" style="top:${top(mm)}px"></i>`; }
    return `<div class="cal-col${dia === hoy ? " hoy" : ""}" style="height:${(h1 - h0) * PX_HORA}px">${huecos}${bloques}${ahora}</div>`;
  }
  function vCitas() {
    const cf = S.citasCfg, c = S.citas;
    if (!cf) return `<section class="tarj sub">${S.falta88 ? "Falta correr el SQL 88 en Lab → Base de datos para usar citas." : "Abriendo…"}</section>`;
    rangoCal();
    const cal = S.cal, hoy = hoyCal(), citas = (c && c.citas) || [], libres = (c && c.libres) || [];
    const vivas = citas.filter((x) => x.estado !== "cancelada");
    const seg = `<div class="seg" role="group" aria-label="Vista">${[["dia", "Día"], ["semana", "Semana"], ["mes", "Mes"]].map(([k, t]) => `<button data-calv="${k}" aria-pressed="${cal.vista === k}">${t}</button>`).join("")}</div>`;
    const barra = `<div class="cal-barra"><div class="cal-nav"><button class="btn icono" data-cal="prev" aria-label="Anterior">‹</button><button class="btn" data-cal="hoy">Hoy</button><button class="btn icono" data-cal="next" aria-label="Siguiente">›</button><h2>${esc(tituloCal())}</h2></div>${seg}</div>`;
    const estadoCal = "";
    let cuerpo = "";
    if (cal.vista === "mes") {
      const { desde } = rangoCal(), mes = cal.dia.slice(0, 7);
      const celdas = Array.from({ length: 42 }, (_, i) => { const d = sumaDias(desde, i), del = vivas.filter((x) => x.inicio.slice(0, 10) === d);
        return `<button class="cal-dia${d.slice(0, 7) !== mes ? " fuera" : ""}${d === hoy ? " hoy" : ""}" data-caldia="${d}"><span class="n">${+d.slice(8)}</span>
          ${del.slice(0, 3).map((x) => `<span class="mini" style="--rc:${(RED[x.red] || [0, 0, "#4458a4"])[2]}">${esc(hhmm(minDe(x.inicio)).replace(/ [ap]\. m\./, ""))} ${esc(String(x.cliente || "").replace(/\s*\(ejemplo\)/, "").split(" ")[0])}</span>`).join("")}
          ${del.length > 3 ? `<span class="mas">+${del.length - 3} más</span>` : ""}</button>`; }).join("");
      cuerpo = `<div class="cal-mes"><div class="cal-mes-cab">${["lun", "mar", "mié", "jue", "vie", "sáb", "dom"].map((x) => `<span>${x}</span>`).join("")}</div><div class="cal-mes-rej">${celdas}</div></div>`;
    } else {
      const { desde } = rangoCal(), dias = cal.vista === "dia" ? [cal.dia] : Array.from({ length: 7 }, (_, i) => sumaDias(desde, i));
      const [h0, h1] = horasCal(vivas.filter((x) => dias.includes(x.inicio.slice(0, 10))));
      const horas = Array.from({ length: h1 - h0 }, (_, i) => `<span style="top:${i * PX_HORA}px">${hhmm((h0 + i) * 60).replace(":00", "")}</span>`).join("");
      const tira = cal.vista === "dia" ? `<div class="cal-tira">${Array.from({ length: 7 }, (_, i) => { const d = sumaDias(desde, i), n = vivas.filter((x) => x.inicio.slice(0, 10) === d).length;
          return `<button data-caldia="${d}" aria-pressed="${d === cal.dia}" class="${d === hoy ? "hoy" : ""}"><small>${DIAS_C[diaSem(d)]}</small><b>${+d.slice(8)}</b><i class="${n ? "" : "vacio"}">${n ? n + (n === 1 ? " cita" : " citas") : "libre"}</i></button>`; }).join("")}</div>` : "";
      const cab = cal.vista === "semana" ? `<div class="cal-cab"><span></span>${dias.map((d) => `<button data-caldia="${d}" class="${d === hoy ? "hoy" : ""}"><small>${DIAS_C[diaSem(d)]}</small><b>${+d.slice(8)}</b></button>`).join("")}</div>` : "";
      cuerpo = `${tira}<div class="cal-sem ${cal.vista}">${cab}<div class="cal-cuerpo" style="--cols:${dias.length}"><div class="cal-horas" style="height:${(h1 - h0) * PX_HORA}px">${horas}</div>
        ${dias.map((d) => colDia(d, citas.filter((x) => x.estado !== "cancelada"), libres, [h0, h1], hoy)).join("")}</div></div>`;
    }
    const proximas = vivas.filter((x) => x.inicio.slice(0, 10) >= hoy).length;
    return `<div class="cab"><div><h1>Citas</h1><div class="sub">${proximas ? `${proximas} ${proximas === 1 ? "cita" : "citas"} por venir. ` : ""}Los cuadros punteados son horas libres: tócalos para agendar. Nadie puede empalmar dos citas.</div></div>
        <div class="acc-cab">${estadoCal}<button class="btn pri" data-a="cita-nueva">Agendar cita</button></div></div>
      <section class="tarj cal">${barra}${cuerpo}
        <div class="cal-ley"><span><i style="--rc:#1f9d6b"></i>WhatsApp</span><span><i style="--rc:#2f6fe4"></i>Messenger</span><span><i style="--rc:#c2367a"></i>Instagram</span><span><i class="lib"></i>Libre</span><span><b class="ia">IA</b>La agendó ${esc(nombreIA(S.personalidad))}</span></div></section>
      ${S.citaSel ? vCitaDetalle(citas.find((x) => x.id === S.citaSel)) : ""}${S.citaNueva ? vCitaNueva(c) : ""}`;
  }
  function vCitaDetalle(x) {
    if (!x) return "";
    const r = RED[x.red] || ["Sin red", "", "#6b7290"];
    return `<div class="capa" data-a="cita-cierra"><section class="ficha cita-ficha" role="dialog" aria-modal="true" aria-label="Cita de ${esc(x.cliente)}">
      <div class="ficha-cab">${x.red ? icono(x.red) : ""}<div><h2>${esc(x.cliente || "Cita")}</h2><small>${esc(r[0])}${x.hecha_por === "ia" ? " · la agendó " + esc(nombreIA(S.personalidad)) : ""}</small></div><button class="btn" data-a="cita-cierra" aria-label="Cerrar">✕</button></div>
      <div class="ficha-datos"><div><span>Cuándo</span><b>${esc(horaCita(x.inicio))}</b></div><div><span>Dura</span><b>${x.minutos} min</b></div><div><span>Servicio</span><b>${esc(x.servicio || "—")}</b></div></div>
      ${x.notas ? `<div class="tarj sub">${esc(x.notas)}</div>` : ""}
      <label class="campo">Estado<select data-citaest="${esc(x.id)}">${Object.entries(ESTADO_CITA).map(([k, t]) => `<option value="${k}" ${x.estado === k ? "selected" : ""}>${t}</option>`).join("")}</select></label>
      ${x.platica_id ? `<div class="fila-btn"><button class="btn pri" data-a="cita-recuerda" data-id="${esc(x.id)}">Mandar recordatorio</button><button class="btn" data-pl="${esc(x.platica_id)}" data-desde-ficha="1">Abrir plática</button></div>
        <div class="sub">El recordatorio queda escrito en la plática para que lo revises y lo mandes.</div>` : ""}
    </section></div>`;
  }
  function vCitaNueva(c) {
    const n = S.citaNueva, libres = ((c && c.libres) || []).slice(0, 40);
    return `<div class="capa" data-a="cita-cancela"><section class="ficha" role="dialog" aria-modal="true" aria-label="Agendar cita">
      <div class="ficha-cab"><div><h2>Agendar cita</h2><small>Dura ${S.citasCfg.minutos} min. Si ya hay algo a esa hora, no te deja agendar.</small></div><button class="btn" data-a="cita-cancela" aria-label="Cerrar">✕</button></div>
      <form class="ficha-forma" data-f="cita" aria-label="Agendar cita">
      <label class="campo ancho">Horario libre<select name="libre">${libres.map((x) => `<option value="${esc(x)}" ${n.hora === x ? "selected" : ""}>${esc(horaCita(x))}</option>`).join("")}<option value="otra" ${!libres.length ? "selected" : ""}>Otra hora…</option></select></label>
      <label class="campo ancho">Otra hora (opcional)<input name="otra" type="datetime-local" step="900" aria-label="Otra hora"></label>
      <label class="campo ancho">Cliente<input name="cliente" maxlength="80" value="${esc(n.cliente || "")}" ${n.platica ? "readonly" : ""} placeholder="Nombre del cliente"></label>
      <label class="campo ancho">Servicio<input name="servicio" maxlength="120" value="${esc(n.servicio || "")}" placeholder="${esc(S.citasCfg.servicios || "Qué viene a hacer")}"></label>
      <label class="campo ancho">Notas<input name="notas" maxlength="500" placeholder="Opcional"></label>
      <input type="hidden" name="platica" value="${esc(n.platica || "")}">
      <div class="acc ancho"><button class="btn pri" ${S.ocupado ? "disabled" : ""}>Agendar</button><button type="button" class="btn" data-a="cita-cancela">Cancelar</button></div></form></section></div>`;
  }
  function vCitasAjuste() {
    if (S.falta88) return `<section class="tarj"><div class="sub">Falta correr el SQL 88 en Lab → Base de datos para usar citas.</div></section>`;
    const cf = S.citasCfg; if (!cf) return `<section class="tarj sub">Abriendo…</section>`;
    return `<div class="dos"><div class="col">
      <form class="tarj" data-f="citas" aria-label="Citas"><h2>Citas</h2>
        <label class="interruptor"><input type="checkbox" name="activo" ${cf.activo ? "checked" : ""}><span>Mi negocio agenda citas</span></label>
        <div class="sub">Sirve para cualquier giro: consultas, visitas, pruebas de vestido, citas de diseño. ${esc(nombreIA(S.personalidad))} ofrece sólo horarios libres dentro de tu horario${cf.horario_activo || (cf.horario && Object.keys(cf.horario).length) ? "" : " (sin horario: lunes a sábado de 9 a 6)"}, por WhatsApp, Messenger o Instagram.</div>
        <div class="dos-campos"><label class="campo">Cada cita dura<select name="minutos">${DUR.map((m) => `<option value="${m}" ${cf.minutos === m ? "selected" : ""}>${m < 60 ? m + " min" : m / 60 + (m === 60 ? " hora" : " horas")}</option>`).join("")}</select></label>
          <label class="campo">Con anticipación de<select name="anticipacion">${[0, 1, 2, 4, 12, 24, 48].map((h) => `<option value="${h}" ${cf.anticipacion === h ? "selected" : ""}>${h ? h + (h === 1 ? " hora" : " horas") : "sin anticipación"}</option>`).join("")}</select></label></div>
        <label class="campo">Para qué son las citas<input name="servicios" maxlength="300" value="${esc(cf.servicios || "")}" placeholder="Por ejemplo: revisar tu diseño, medir tu local, probarte la playera"></label>
        <button class="btn pri" ${S.ocupado ? "disabled" : ""}>Guardar citas</button></form></div>
      <div class="col"><section class="tarj pronto-cal" aria-label="Google Calendar"><h2>Google Calendar</h2>
        <div class="sub">Muy pronto podrás conectar tu Google Calendar con el botón de Google: tus citas aparecerán ahí y ${esc(nombreIA(S.personalidad))} no ofrecerá horas que ya tengas ocupadas.</div>
        <span class="pill">Próximamente</span></section></div>      </div></div>`;
  }

  /* ---------- Personalidad (SQL 81) ---------- */
  function vPersonalidad() {
    if (S.falta81) return `<section class="tarj"><div class="sub">Falta correr el SQL 81 en Lab → Base de datos para elegir la personalidad.</div></section>`;
    const p = S.personalidad; if (!p) return `<section class="tarj sub">Abriendo…</section>`;
    const estilos = Object.entries(TONOS).map(([k, x]) => `<button type="button" class="estilo" data-estilo="${k}" aria-pressed="${p.estilo === k}"><b>${x.nombre}</b><small>${x.desc}</small></button>`).join("");
    const barra = ([k, t, a, b]) => `<label class="tbarra"><span class="top"><b>${t}</b><span data-nivel="${k}">${nivelTono(p[k])}</span></span>
        <input type="range" min="0" max="100" step="5" name="${k}" value="${p[k]}" data-k="pz-${k}" aria-label="${t}">
        <span class="ext"><span>${a}</span><span>${b}</span></span></label>`;
    const campo = (k, t, ph) => `<label class="campo">${t}<textarea name="${k}" maxlength="300" data-k="pz-${k}" placeholder="${ph}">${esc(p[k] || "")}</textarea></label>`;
    const prueba = S.pruebaTono;
    return `<form class="tono" data-f="personalidad" aria-label="Personalidad">
      <div class="col">
        <section class="tarj" aria-label="Nombre del asistente"><h2>Nombre de tu asistente</h2>
          <label class="campo">Así se presenta con tus clientes<input name="nombre" maxlength="40" data-k="pz-nombre" value="${esc(p.nombre || "")}" placeholder="${esc(ASIS)}"></label>
          <div class="sub">Por ejemplo «Sofi» o «Asistente de ${esc(S.negocio ? S.negocio.nombre : "tu negocio")}». Lo cambias cuando quieras.</div></section>
        <section class="tarj" aria-label="Estilo base"><h2>Estilo base</h2><div class="estilos" role="group" aria-label="Estilo base">${estilos}</div>
          ${p.estilo === "propio" ? `<div class="como-tu"><b>Cómo copia tu forma de escribir</b>
            <span>Lee los mensajes de ejemplo y escribe con tus saludos, tus palabras, tus emojis y el largo de tus frases. No copia datos: precios, productos y fechas salen sólo de tu base.</span></div>
            <label class="campo" style="margin-top:12px">Mensajes como tú los escribes (2 a 4)<textarea name="ejemplos" maxlength="800" data-k="pz-ejemplos" placeholder="Por ejemplo: Holaaa, sí las tenemos. ¿Cuántas ocupas?">${esc(p.ejemplos || "")}</textarea></label>
            <div class="fila-btn"><button type="button" class="btn" data-a="mis-mensajes" ${S.ocupado ? "disabled" : ""}>Tomar de mis mensajes</button>
            <span class="sub">Trae los últimos que mandaste desde la Bandeja. Quita nombres, teléfonos o precios de clientes antes de guardar.</span></div>` : ""}</section>
        <section class="tarj" aria-label="Ajustes finos"><h2>Ajustes finos</h2><div class="barras">${BARRAS.map(barra).join("")}</div></section>
        <section class="tarj" aria-label="Reglas"><h2>Reglas</h2><div class="reglas">
          ${campo("usa", "Palabras que sí usa", "«con gusto», «te lo aparto», «queda listo hoy»")}
          ${campo("nunca", "Nunca dice", "Precios que no están en tu lista, «garantizado»")}
          ${campo("pasa", "Te pasa la plática cuando", "Piden descuento, se quejan o piden hablar contigo")}
          <div class="fija"><b>Siempre dice que es un asistente automático</b><span>Esta regla no se apaga. Puede escribir como tú, pero si un cliente pregunta en serio si habla con una persona, ${esc(nombreIA(p))} dice que es el asistente automático de tu negocio y ofrece pasarlo con tu equipo. Nunca dice que es humano.</span></div>
        </div></section>
      </div>
      <aside class="tarj vista-tono" aria-label="Vista previa">
        <h2>Vista previa</h2><div class="sub">Así contestaría a un mensaje nuevo.</div>
        <div class="msgs-tono" data-vista-tono>${vistaTono(p)}</div>
        ${prueba ? `<div class="prueba-tono"><div class="sub">Prueba con la IA${prueba.ejemplo ? " (ejemplo)" : ""}:</div>
          <div class="burb cli">${esc(prueba.pregunta)}</div>
          ${prueba.texto ? `<div class="burb ia"><small>${esc(nombreIA(p))} · asistente de ${esc(S.negocio.nombre)}</small>${esc(prueba.texto)}</div>` : `<div class="msg">${esc(prueba.motivo || "La IA prefirió que conteste una persona.")}</div>`}</div>` : ""}
        <label class="campo">Escribe una pregunta de cliente<input name="pregunta" maxlength="300" data-k="pz-pregunta" value="${esc(S.preguntaTono || "")}" placeholder="¿Hacen lonas para mañana?"></label>
        <div class="botones-tono"><button class="btn pri" ${S.ocupado ? "disabled" : ""}>Guardar personalidad</button><button type="button" class="btn" data-a="prueba-tono" ${S.ocupado ? "disabled" : ""}>Probar con la IA</button></div>
        <div class="sub">La prueba usa lo que ves aquí aunque no lo hayas guardado. Tus clientes ven la personalidad guardada.</div>
      </aside></form>`;
  }

  const minutos = (m) => m == null ? "—" : m < 1 ? "al instante" : m < 60 ? `${Math.round(m)} min` : `${Math.floor(m / 60)} h ${Math.round(m % 60)} min`;
  function vResumen() {
    if (S.falta79) return falta79();
    const r = S.resumen; if (!r) return `<section class="tarj sub">Abriendo…</section>`;
    const filas = r.filas || [];
    const dias = `<div class="chips" role="group" aria-label="Periodo">${[[7, "7 días"], [30, "30 días"]].map(([d, t]) => `<button class="chip" data-dias="${d}" aria-pressed="${S.dias === d}">${t}</button>`).join("")}</div>`;
    return `<section class="tarj" aria-label="Resumen por colaborador"><div class="cabtarj"><h2>Resumen por colaborador</h2>${dias}</div>
      ${filas.length ? `<div class="tablaw"><table class="tabla"><thead><tr><th>Quién</th><th><span class="largo">Pláticas</span><span class="corto">Plát.</span></th><th><span class="largo">Contesta en</span><span class="corto">Tarda</span></th><th class="largo">Mensajes</th><th><span class="largo">Cotizaciones</span><span class="corto">Cotiz.</span></th></tr></thead><tbody>
        ${filas.map((f) => `<tr class="${f.es_ia ? "es-ia" : ""}"><td><span class="quien"><span class="avg chico">${f.es_ia ? "IA" : esc(iniciales(f.nombre))}</span>${esc(f.nombre)}</span></td><td>${f.platicas}</td><td>${minutos(f.respuesta_min)}</td><td class="largo">${f.mensajes}</td><td>${f.cotizaciones}</td></tr>`).join("")}
      </tbody></table></div>` : `<div class="sub">Todavía no hay respuestas en estos ${r.dias} días.</div>`}
      <div class="sub" style="margin-top:8px">Últimos ${r.dias} días. «Contesta en» es el promedio entre el mensaje del cliente y la respuesta. ${esc(ASIS)} incluye lo que contestó desde tu base y el filtro.</div></section>`;
  }

  function vMiCuenta(e) {
    const yo = e && (e.miembros || []).find((m) => m.soy_yo);
    const correo = DEMO ? (yo && yo.correo) || "" : (S.sesion && S.sesion.user && S.sesion.user.email) || "";
    return `<section class="tarj" aria-label="Tu cuenta"><h2>Tu cuenta</h2>
        ${yo ? `<form data-f="minombre" class="minombre"><label>Tu nombre<input name="nombre" maxlength="60" value="${esc(yo.nombre || "")}" aria-label="Tu nombre"></label><button class="btn">Guardar</button></form>
          <div class="sub">Así te ve tu equipo cuando contestas o asignas una plática.</div>` : ""}
        <div class="fila"><span class="sub">Correo</span><b>${esc(correo || "—")}</b></div>
        <div class="fila"><span class="sub">Rol</span><b>${esc((ROL[S.negocio.rol] || [""])[0])}</b></div>
        ${DEMO ? "" : '<button class="btn" data-a="salir">Salir</button>'}</section>`;
  }

  function vCanales() {
    if (S.falta76) return `<section class="tarj" aria-label="Canales"><h2>Tus redes</h2><div class="sub">Falta correr el SQL 76 en Lab → Base de datos para conectar WhatsApp, Messenger e Instagram.</div></section>`;
    const k = S.canales; if (!k) return `<section class="tarj" aria-label="Canales"><h2>Tus redes</h2><div class="sub">Abriendo…</div></section>`;
    const m = S.meta || {};
    const lista = (k.canales || []).map((c) => `<div class="canal">${icono(c.red)}<div><b>${esc(c.nombre || (RED[c.red] || [])[0])}</b>
        <div class="sub">${esc((RED[c.red] || [])[0])}${c.prueba ? " · número de prueba de Meta" : ""}${c.error ? " · " + esc(c.error) : ""}</div>
        <div class="sub canal-ult">${c.ultimo_evento ? "Último aviso de Meta: " + esc(cuando(c.ultimo_evento)) : "Meta todavía no avisa de ningún mensaje"}</div></div>
        <span class="pill${c.estado === "activo" ? " ok" : c.estado === "error" ? " aviso" : ""}">${{ activo: "Conectado", pausado: "En pausa", error: "Revisar" }[c.estado] || c.estado}</span>
        <button class="btn" data-a="canal" data-id="${esc(c.id)}" data-estado="${c.estado === "activo" ? "pausado" : "activo"}">${c.estado === "activo" ? "Pausar" : "Activar"}</button>
        <button class="btn mal" data-a="canal" data-id="${esc(c.id)}" data-estado="quitar">Quitar</button></div>`).join("");
    const puede = !!m.app_id && !m.error;
    // A los clientes no se les muestra lo técnico: eso queda en Ajustes → Equipo Nuvoor.
    const pista = m.error || !m.app_id ? "La conexión con Meta todavía no está lista en tu cuenta. Escríbenos y la activamos." : "";
    return `<section class="tarj" aria-label="Canales"><h2>Tus redes</h2>
        ${lista || '<div class="sub" style="margin-bottom:6px">Todavía no conectas canales.</div>'}
        <div class="conecta">
          <button class="btn pri" data-a="con-wa" ${puede && m.config_id && !S.ocupado ? "" : "disabled"}>Conectar WhatsApp</button>
          <button class="btn pri con-ms" data-a="con-ms" ${puede && !S.ocupado ? "" : "disabled"}>Conectar Messenger</button>
          <button class="btn pri con-ig" data-a="con-ig" ${puede && !S.ocupado ? "" : "disabled"}>Conectar Instagram</button></div>
        <div class="sub">${pista || "Se abre la ventana oficial de Meta. Para Messenger eliges tu página de Facebook; para Instagram, la página que tiene tu Instagram profesional vinculado."}</div>
        <div class="wa-mismo"><b>WhatsApp con tu mismo número</b><span class="sub">En la ventana de Meta elige el número que ya usas en la app WhatsApp Business: sigues contestando desde tu celular, ${esc(ASIS)} ve las mismas pláticas y trae hasta 180 días de historial. Necesitas la app 2.24.17 o más nueva. Los grupos no se pasan.</span></div>
        ${[["TikTok", "TT", "#0a0e1a"], ["Correo", "@", "#7a5af8"]].map(([n, kk, c]) => `<div class="canal"><span class="ic" style="background:${c}">${kk}</span><div><b>${n}</b><div class="sub">Después de Meta</div></div><span class="pill">Pronto</span></div>`).join("")}
      </section>`;
  }

  function vComo() {
    const k = S.canales; if (!k) return "";
    return `
      <section class="tarj" aria-label="Cómo contesta"><h2>Cómo contesta ${esc(ASIS)}</h2>
        <div class="chips" role="group" aria-label="Cómo contesta">${[[true, "Contesta sola"], [false, "Sólo propone"]].map(([v, t]) => `<button class="chip" data-iasola="${v}" aria-pressed="${k.ia_sola === v}">${t}</button>`).join("")}</div>
        <div class="sub" style="margin-top:8px">${k.ia_sola ? "Contesta sola lo que sabe y te pasa lo que no. El saludo del filtro no cuenta en tu límite." : "Deja la respuesta lista en la bandeja y alguien de tu equipo la manda."}</div></section>
`;
  }

  // Sólo el equipo de Nuvoor: lo que falta en Supabase y el número de prueba de Meta.
  function vEquipoNuvoor() {
    const k = S.canales; if (!k) return `<section class="tarj sub">Abriendo…</section>`;
    if (!k.es_equipo_nuvoor) return `<section class="tarj sub">Esta pestaña es sólo para el equipo de Nuvoor.</section>`;
    const m = S.meta || {}, l = m.listo || {};
    const pasos = [[l.app, "App de Meta", "META_APP_ID y META_APP_SECRET"], [l.webhook, "Aviso de mensajes (webhook)", "META_VERIFY_TOKEN y la dirección de abajo en Meta"],
      [l.whatsapp, "Registro de WhatsApp", "META_ES_CONFIG_ID"], [l.cifrado, "Llave para guardar las llaves", "NUVOOR_IA_LLAVE"], [l.ia, "IA de NVIDIA", "NVIDIA_API_KEY"]];
    return `<div class="dos"><section class="tarj" aria-label="Lo que falta"><h2>Lo que falta en Supabase</h2>${m.error ? `<div class="msg mal">${esc(m.error)}</div>` : ""}
        ${pasos.map(([ok, t, d]) => `<div class="paso"><span class="pill${ok ? " ok" : " aviso"}">${ok ? "Listo" : "Falta"}</span><div><b>${t}</b><div class="sub">${d}</div></div></div>`).join("")}
        ${m.webhook ? `<div class="sub" style="margin-top:6px">Dirección del webhook para Meta:<br><code>${esc(m.webhook)}</code></div>` : ""}</section>
      <div class="col"><section class="tarj" aria-label="IA de NVIDIA"><h2>IA de NVIDIA</h2>
        ${S.modelos ? (S.modelos.ok ? `<div class="msg">Contesta con <b>${esc(S.modelos.modelo)}</b>${S.modelos.configurado && S.modelos.configurado !== S.modelos.modelo ? ` (IA_MODELO dice ${esc(S.modelos.configurado)} y ya no sirve)` : ""}.</div>` : `<div class="msg mal">${esc(S.modelos.error || "La IA no contestó")}</div>`)
          + (S.modelos.candidatos && S.modelos.candidatos.length ? `<div class="sub">Modelos de chat que NVIDIA ofrece hoy: ${S.modelos.candidatos.map(esc).join(", ")}.</div>` : "") : '<div class="sub">Prueba qué modelo está usando la IA. Si NVIDIA retiró el que tenías, busca uno que siga vivo.</div>'}
        <button class="btn" data-a="prueba-modelo" ${S.ocupado ? "disabled" : ""}>Probar la IA</button></section>
      <section class="tarj"><form data-f="prueba-wa" class="pruebawa"><b>Número de prueba de Meta</b><span class="sub">Usa la llave WHATSAPP_TOKEN de los secretos.</span>
          <input name="cuenta" inputmode="numeric" pattern="[0-9]{5,30}" placeholder="Phone number ID" aria-label="Phone number ID" required><input name="nombre" maxlength="80" placeholder="Nombre (opcional)" aria-label="Nombre del número">
          <button class="btn" ${S.ocupado ? "disabled" : ""}>Conectar número de prueba</button></form></section></div></div>`;
  }

  function pinta() {
    const v = { cargando: () => puerta('<div class="sub">Abriendo…</div>'), entrar: vEntrar, crear: vCrear, sin_acceso: vSinAcceso,
                falta_sql: vFaltaSql, error: vError, sin_conexion: () => puerta('<div class="msg mal">No pude cargar la conexión. Revisa tu internet.</div>'), app: vApp }[S.modo];
    const a = document.activeElement, k = a && raiz.contains(a) && a.dataset ? a.dataset.k : null;
    let pos = null; try { pos = k ? a.selectionStart : null; } catch (e) { pos = null; }
    raiz.innerHTML = (v || vError)();
    if (k) { const n = raiz.querySelector(`[data-k="${k}"]`); if (n) { n.focus(); try { if (pos != null) n.setSelectionRange(pos, pos); } catch (e) { /* número */ } } }
    const h = raiz.querySelector(".msgs"); if (h) h.scrollTop = h.scrollHeight;
    if (S.mockup) dibujaMockup();
    if (MK) MK.trasPintar(raiz);
  }

  /* ---------- acciones ---------- */
  if (MK) {
    MK.inicia({ S, DEMO, rpc, esc, dinero, aviso, leeError, pinta, cargaBandeja, funcion, esDueno, vendibles: () => vendibles(),
      sesion: async () => { const { data } = await sb.auth.getSession(); return (data && data.session && data.session.access_token) || ""; } });
    raiz.addEventListener("change", (e) => { if (e.target.id === "mkSube" || (e.target.dataset && e.target.dataset.mkcfg)) MK.cambia(e.target); });
  }
  raiz.addEventListener("click", async (e) => {
    if (e.target.classList && e.target.classList.contains("mas-fondo")) { S.masAbierto = false; return pinta(); }
    if (e.target.classList && e.target.classList.contains("capa")) { S.ficha = null; S.citaSel = null; S.citaNueva = null; S.catalogo = null; S.editando = null; return pinta(); }
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.mkx && MK) return MK.toca(b);
    if (b.dataset.a === "mas") { S.masAbierto = !S.masAbierto; return pinta(); }
    if (b.dataset.anunred) { S.anunRed = b.dataset.anunred; await cargaAnuncios(); return pinta(); }
    if (b.dataset.anunorden) { S.anunOrden = b.dataset.anunorden; return pinta(); }
    if (b.dataset.a === "prog") { S.progAbierto = !S.progAbierto; S.progCuando = null; return pinta(); }
    if (b.dataset.a === "prog-cierra") { S.progAbierto = false; return pinta(); }
    if (b.dataset.progcuando) { S.progCuando = b.dataset.progcuando; return pinta(); }
    if (b.dataset.a === "prog-ok") {
      const t = (S.borrador || "").trim(), cuando = opcionHora(S.progCuando);
      if (!t) return aviso("Escribe primero el mensaje que quieres programar.", true);
      if (!cuando) return aviso("Elige cuándo sale.", true);
      S.ocupado = true; pinta();
      try { await rpc("nexus_ia_programa", { p_platica: S.abierta, p_texto: t, p_cuando: cuando.toISOString() });
        S.borrador = ""; S.progAbierto = false; S.progCuando = null; await cargaProgramados();
        aviso("Listo, sale el " + DIA.format(cuando) + " a las " + HORA.format(cuando) + "."); }
      catch (er) { aviso(leeError(er), true); }
      S.ocupado = false; return pinta();
    }
    if (b.dataset.progcancela) {
      try { await rpc("nexus_ia_programado_cancela", { p_id: b.dataset.progcancela }); await cargaProgramados(); aviso("Listo, ese mensaje ya no sale."); }
      catch (er) { await cargaProgramados(); aviso(leeError(er), true); }
      return pinta();
    }
    if (b.dataset.repmodo) {
      try { await rpc("nexus_ia_guarda_reparto", { p_negocio: S.negocio.id, p_auto: true, p_modo: b.dataset.repmodo }); await cargaReparto(); aviso("Listo, guardé cómo se reparten."); }
      catch (er) { aviso(leeError(er), true); }
      return pinta();
    }
    if (b.dataset.reprecibe) {
      try { await rpc("nexus_ia_recibe_chats", { p_negocio: S.negocio.id, p_usuario: b.dataset.reprecibe, p_recibe: b.dataset.v2 === "1" }); await cargaReparto(); aviso("Listo."); }
      catch (er) { aviso(leeError(er), true); }
      return pinta();
    }
    if (b.dataset.envchip) { const n = S.envNuevo, l = n[b.dataset.envchip], k = b.dataset.k; const i = l.indexOf(k); if (i >= 0) l.splice(i, 1); else l.push(k); await cuentaAudiencia(); return pinta(); }
    if (b.dataset.envpaso) { S.envNuevo.paso = Number(b.dataset.envpaso); return pinta(); }
    if (b.dataset.a === "env-sig") { S.envNuevo.paso = Math.min(3, S.envNuevo.paso + 1); return pinta(); }
    if (b.dataset.envpl) { S.envNuevo.plantilla = b.dataset.envpl; return pinta(); }
    if (b.dataset.envmeta || b.dataset.envrevisa) {
      const id = b.dataset.envmeta || b.dataset.envrevisa;
      try { const r = await funcion(b.dataset.envmeta ? "plantilla_manda" : "plantilla_revisa", { plantilla: id });
        aviso(r.estado === "aprobada" ? "Meta ya aprobó el mensaje." : r.estado === "rechazada" ? "Meta no aprobó el mensaje" + (r.motivo ? ": " + r.motivo : ".") : "Listo, Meta lo está revisando. Suele tardar de minutos a un día.");
        if (r.estado === "aprobada") S.envNuevo.plantilla = id; } catch (er) { aviso(leeError(er), true); }
      await cargaEnvios(); return pinta();
    }
    if (b.dataset.envcorre) return correEnvio(b.dataset.envcorre);
    if (b.dataset.envcancela) { if (!confirm("¿Cancelar este envío? Los que ya salieron no se pueden regresar.")) return;
      try { await rpc("nexus_ia_envio_pausa", { p_envio: b.dataset.envcancela, p_estado: "cancelado" }); } catch (er) { aviso(leeError(er), true); } await cargaEnvios(); return pinta(); }
    if (b.dataset.ficha) { await abreFicha(b.dataset.ficha); return pinta(); }
    if (b.dataset.a === "archivo") {
      if (DEMO) return aviso("En el ejemplo no hay archivos reales. Con tus pláticas se abre la foto o el documento.");
      const w = window.open("", "_blank");
      try { const r = await funcion("archivo", { mensaje: b.dataset.id }); if (w) w.location = r.url; else location.href = r.url; }
      catch (er) { if (w) w.close(); aviso(/PGRST202|nexus_ia_archivo/.test(String(er.message)) ? "Falta correr el SQL 83 en Lab → Base de datos para abrir archivos." : leeError(er), true); }
      return;
    }
    if (b.dataset.a === "mockup") return abreMockup(b.dataset.id);
    if (b.dataset.a === "cobra") {
      const cot = ((S.hilo && S.hilo.cotizaciones) || []).find((x) => x.id === b.dataset.id) || {};
      const t = await textoCobro({ folio: cot.folio || "", total: cot.total || 0 });
      if (t == null) return aviso(S.falta84 ? "Falta correr el SQL 84 en Lab → Base de datos para mandar la forma de pago." : esDueno() ? "Primero escribe tu liga de pago o tus datos de transferencia en Ajustes → Cobro." : "El dueño todavía no escribe la forma de pago en Ajustes → Cobro.", true);
      S.borrador = t; pinta(); const ta = raiz.querySelector('[data-k="borrador"]'); if (ta) ta.focus(); return aviso("Revisa el mensaje de cobro y pulsa Enviar.");
    }
    if (b.dataset.a === "pagada") {
      const cot = ((S.hilo && S.hilo.cotizaciones) || []).find((x) => x.id === b.dataset.id) || { folio: b.dataset.folio, total: Number(b.dataset.total) };
      S.pago = { cotizacion: b.dataset.id, folio: cot.folio || "", total: Number(cot.total) || 0 }; return pinta();
    }
    if (b.dataset.a === "pago-cierra") { S.pago = null; return pinta(); }
    if (b.dataset.a === "prueba-modelo") {
      S.ocupado = true; pinta();
      try { S.modelos = await funcion("modelos", { negocio: S.negocio.id }); } catch (er) { S.modelos = { ok: false, error: leeError(er) }; }
      S.ocupado = false; return pinta();
    }
    if (b.dataset.a === "pasos-citas") {
      const si = b.dataset.si === "1", cf = S.citasCfg || {};
      try { await rpc("nexus_ia_guarda_citas", { p_negocio: S.negocio.id, p_activo: si, p_minutos: cf.minutos || 30, p_anticipacion: cf.anticipacion != null ? cf.anticipacion : 2, p_servicios: cf.servicios || "" });
        await cargaCitasCfg(); if (S.citasCfg) S.citasCfg.decidido = true; await cargaPasos(); pinta();
        return aviso(si ? "Listo. Agregué Citas al menú: " + nombreIA(S.personalidad) + " ya puede ofrecer tus horarios libres. Ajusta la duración en Ajustes → Citas." : "Listo, no se agendan citas. Lo puedes cambiar en Ajustes → Citas."); }
      catch (er) { return aviso(esFalta76(er) ? "Para las citas falta correr el SQL 88 en Lab." : leeError(er), true); }
    }
    if (b.dataset.a === "pasos-oculta") { try { localStorage.setItem(llavePasos(), "no"); } catch (er) { /* sin almacenamiento */ } S.pasos = null; return pinta(); }
    if (b.dataset.ir) {
      const ir = b.dataset.ir; S.msg = "";
      if (ir === "probar") { S.vista = "bandeja"; S.sub = "probar"; try { localStorage.setItem(llavePasos() + "-probado", "si"); } catch (er) { /* sin almacenamiento */ } return pinta(); }
      if (ir.startsWith("aj-")) { S.vista = "ajustes"; S.ajuste = ir.slice(3); pinta(); await cargaAjuste(); return pinta(); }
      S.vista = ir; pinta(); if (ir === "plan") await cargaCanales(); return pinta();
    }
    if (b.dataset.diassup) { S.diasSup = Number(b.dataset.diassup); await cargaSupervisor(); return pinta(); }
    if (b.dataset.a === "a-base") { S.vista = "negocio"; S.msg = ""; S.editando = { tipo: "respuesta", titulo: b.dataset.q, detalle: "", claves: "" }; pinta(); const t = raiz.querySelector('form[data-f="pieza"] [name="detalle"]'); if (t) t.focus(); return aviso("Escribe la respuesta y guárdala: desde ahí " + ASIS + " ya la contesta."); }
    if (b.dataset.a === "ped-pago") { S.pagoPed = S.pagoPed === b.dataset.id ? null : b.dataset.id; return pinta(); }
    if (b.dataset.a === "ped-msg") {
      const p = ((S.pedidos && S.pedidos.pedidos) || []).find((x) => x.id === b.dataset.id); if (!p) return;
      if (!S.cobro) await cargaCobro();
      const liga = S.cobro && S.cobro.liga ? " Puedes pagar aquí: " + S.cobro.liga : "";
      const t = { saldo: `Hola, te recuerdo que tu pedido ${p.folio} tiene un saldo de ${dinero(p.saldo)}.${liga} ¡Gracias!`,
        factura: `Hola, para tu factura del pedido ${p.folio} necesito tu RFC, razón social, régimen fiscal, código postal, uso del CFDI y el correo donde la quieres recibir.`,
        listo: `Hola, tu pedido ${p.folio} ya está listo.${p.saldo > 0 ? ` Queda un saldo de ${dinero(p.saldo)}.` : ""} ¿Cuándo pasas por él?` }[b.dataset.tipo];
      return borradorEn(p.platica_id, t);
    }
    if (b.dataset.mk && S.mockup) { S.mockup[b.dataset.mk] = b.dataset.val; pinta(); return; }
    if (b.dataset.a === "mk-cierra") { S.mockup = null; return pinta(); }
    if (b.dataset.a === "mk-baja") { const cv = raiz.querySelector("#mkLienzo"); if (!cv) return; const a = document.createElement("a"); a.download = "mockup.png"; a.href = cv.toDataURL("image/png"); a.click(); return; }
    if (b.dataset.a === "mk-manda") {
      const cv = raiz.querySelector("#mkLienzo"); if (!cv || !S.mockup) return;
      if (DEMO) { S.mockup = null; return aviso("En el ejemplo no se manda nada. Con tu cuenta el cliente recibe la imagen en su chat."); }
      S.enviando = true; pinta();
      try { const r = await funcion("manda_mockup", { platica: S.abierta, png: cv.toDataURL("image/png"), texto: S.mockup.texto });
        S.enviando = false; S.mockup = null; await cargaBandeja(); aviso(r.ok ? "Listo, le mandé el mockup." : "No se mandó: " + r.error, !r.ok); }
      catch (er) { S.enviando = false; aviso(leeError(er), true); }
      return;
    }
    if (b.dataset.a === "ficha-cierra") { S.ficha = null; return pinta(); }
    if (b.dataset.redemb) { S.redEmbudo = b.dataset.redemb; await cargaEmbudo(); return pinta(); }
    if (b.dataset.a === "renombra" || b.dataset.a === "renombra-no") { S.renombrando = b.dataset.a === "renombra"; return pinta(); }
    if (b.dataset.v) { S.masAbierto = false; S.vista = b.dataset.v; S.msg = ""; S.editando = null; S.ficha = null; if (S.vista === "embudo") { pinta(); await cargaEmbudo(); } else if (S.vista === "pedidos") { pinta(); await cargaPedidos(); } else if (S.vista === "citas") { pinta(); await cargaCitas(); } else if (S.vista === "plan") { pinta(); await cargaCanales(); } else if (S.vista === "envios") { pinta(); await cargaEnvios(); } else if (S.vista === "ajustes") { pinta(); await cargaAjuste(); } else if (S.vista === "bandeja") { await cargaBandeja(true); await cargaPasos(); } return pinta(); }
    if (b.dataset.sub) { S.sub = b.dataset.sub; return pinta(); }
    if (b.dataset.a === "aj-menu") { S.ajusteAbierto = false; return pinta(); }
    if (b.dataset.aj) { S.ajuste = b.dataset.aj; S.ajusteAbierto = true; S.msg = ""; pinta(); await cargaAjuste(); return pinta(); }
    if (b.dataset.dias) { S.dias = Number(b.dataset.dias); await cargaResumen(); return pinta(); }
    if (b.dataset.estilo && S.personalidad) { S.personalidad = Object.assign({}, S.personalidad, TONOS[b.dataset.estilo].v, { estilo: b.dataset.estilo }); return pinta(); }
    if (b.dataset.calv) { S.cal.vista = b.dataset.calv; S.citaSel = null; pinta(); await cargaCitas(); return pinta(); }
    if (b.dataset.cal) { const c = S.cal, paso = c.vista === "mes" ? 0 : c.vista === "semana" ? 7 : 1;
      if (b.dataset.cal === "hoy") c.dia = hoyCal();
      else if (c.vista === "mes") { const [y, m] = c.dia.split("-").map(Number); c.dia = fD(y, m + (b.dataset.cal === "next" ? 1 : -1), 1); }
      else c.dia = sumaDias(c.dia, b.dataset.cal === "next" ? paso : -paso);
      pinta(); await cargaCitas(); return pinta(); }
    if (b.dataset.caldia) { S.cal.dia = b.dataset.caldia; if (S.cal.vista !== "dia" || window.innerWidth >= 760) S.cal.vista = "dia"; pinta(); await cargaCitas(); return pinta(); }
    if (b.dataset.cita) { S.citaSel = b.dataset.cita; return pinta(); }
    if (b.dataset.a === "cita-cierra") { S.citaSel = null; return pinta(); }
    if (b.dataset.a === "cita-nueva") { S.citaSel = null; S.citaNueva = { hora: b.dataset.hora || "" }; pinta(); const x = raiz.querySelector('form[data-f="cita"] [name="cliente"]'); if (x) x.focus(); return; }
    if (b.dataset.a === "cita-de") { S.ficha = null; S.vista = "citas"; S.citaNueva = { platica: b.dataset.id, cliente: b.dataset.nombre }; pinta(); await cargaCitas(); return pinta(); }
    if (b.dataset.a === "cita-cancela") { S.citaNueva = null; return pinta(); }
    if (b.dataset.a === "cita-recuerda") {
      const x = ((S.citas && S.citas.citas) || []).find((y) => y.id === b.dataset.id); if (!x) return;
      S.citaSel = null; const nom = String(x.cliente || "").replace(/\s*\(.*?\)/g, "").split(" ")[0];
      return borradorEn(x.platica_id, `Hola${nom ? " " + nom : ""}, te recuerdo tu cita${x.servicio ? " para " + x.servicio : ""} el ${horaCita(x.inicio)}. ¿Nos confirmas que vienes?`);
    }
    if (b.dataset.a === "cat-abre") { S.catalogo = { paso: "elige" }; S.editando = null; return pinta(); }
    if (b.dataset.a === "cat-cierra") { S.catalogo = null; return pinta(); }
    if (b.dataset.a === "cat-sube" && S.catalogo && S.catalogo.res) {
      const pz = S.catalogo.res.piezas || []; let nuevos = 0, act = 0;
      S.ocupado = true; pinta();
      try { for (let i = 0; i < pz.length; i += 500) { const r = await rpc("nexus_ia_importa_base", { p_negocio: S.negocio.id, p: pz.slice(i, i + 500) }); nuevos += (r && r.nuevos) || 0; act += (r && r.actualizados) || 0; }
        S.ocupado = false; S.catalogo = null; S.base = await rpc("nexus_base_de", { p_negocio: S.negocio.id }) || []; pinta();
        return aviso(`Listo. Subí ${nuevos} artículos nuevos${act ? " y actualicé " + act : ""}. Desde ahora ${nombreIA(S.personalidad)} los conoce.`); }
      catch (er) { S.ocupado = false; pinta(); return aviso(esFalta76(er) ? "Para cargar el catálogo falta correr el SQL 88 en Lab." : leeError(er), true); }
    }
    if (b.dataset.a === "mis-mensajes" && S.personalidad) {
      try { const r = await rpc("nexus_ia_mis_mensajes", { p_negocio: S.negocio.id }); const l = (Array.isArray(r) ? r : []).map((t) => String(t).replace(/\s+/g, " ").trim()).filter(Boolean);
        if (!l.length) return aviso("Todavía no mandas mensajes desde la Bandeja. Pega 2 o 3 a mano.");
        let t = ""; for (const x of l) { if ((t + x).length > 780 || t.split("\n").length > 4) break; t += (t ? "\n" : "") + x; }
        S.personalidad.ejemplos = t; pinta(); return aviso("Listo. Revisa que no queden nombres, teléfonos ni precios de clientes y guarda."); }
      catch (er) { return aviso(esFalta76(er) ? "Para tomar tus mensajes falta correr el SQL 88." : leeError(er), true); }
    }
    if (b.dataset.a === "prueba-tono") {
      const pregunta = String(S.preguntaTono || "").trim() || "¿Hablo con una persona? ¿Cuánto cuestan 100 tarjetas?";
      S.ocupado = true; pinta();
      try { const r = await funcion("probar", { negocio: S.negocio.id, texto: pregunta, historial: [], personalidad: S.personalidad });
        S.pruebaTono = { pregunta, texto: r.retener ? (r.propuesta || "") : r.texto, motivo: r.retener ? r.motivo : "", ejemplo: !!r.ejemplo }; }
      catch (er) { aviso(leeError(er), true); }
      S.ocupado = false; return pinta();
    }
    if (b.dataset.hoyde) {
      try { await rpc("nexus_ia_trabajo_hoy", { p_negocio: S.negocio.id, p_trabaja: b.dataset.trabaja === "true", p_usuario: b.dataset.hoyde }); await cargaHorario(); await cargaBandeja(true); aviso("Listo."); }
      catch (er) { aviso(leeError(er), true); }
      return;
    }
    if (b.dataset.red) { S.red = b.dataset.red; return pinta(); }
    if (b.dataset.fil) { S.filtro = b.dataset.fil; await cargaBandeja(); return pinta(); }
    if (b.dataset.pl && b.dataset.desdeFicha) { S.ficha = null; S.vista = "bandeja"; S.sub = "platicas"; }
    if (b.dataset.pl) { S.abierta = b.dataset.pl; S.progAbierto = false; S.progCuando = null; S.mockup = null; S.cotizando = false; S.cot = {}; S.notasCot = ""; S.borrador = ""; S.msg = ""; await cargaBandeja(); return pinta(); }
    if (b.dataset.iasola) { try { await rpc("nexus_ia_ajusta", { p_negocio: S.negocio.id, p_ia_sola: b.dataset.iasola === "true" }); await cargaCanales(); aviso("Listo."); } catch (er) { aviso(leeError(er), true); } return; }
    if (b.dataset.t) { S.tipo = b.dataset.t; return pinta(); }
    if (b.dataset.u) { S.usoDemo = Number(b.dataset.u); S.uso = await rpc("nexus_uso_de", { p_negocio: S.negocio.id }); return pinta(); }
    const a = b.dataset.a; if (!a) return;
    if (a === "nueva") { S.editando = { tipo: S.tipo !== "todo" && S.tipo !== "catalogo" ? S.tipo : "producto" }; S.catalogo = null; S.msg = ""; return pinta(); }
    if (a === "nueva-resp") { S.editando = { tipo: "respuesta" }; S.msg = ""; return pinta(); }
    if (a === "cancela") { S.editando = null; return pinta(); }
    if (a === "edita") { S.editando = Object.assign({}, S.base.find((p) => String(p.id) === b.dataset.id)); return pinta(); }
    if (a === "borra") {
      const p = S.base.find((x) => String(x.id) === b.dataset.id); if (!p) return;
      if (!DEMO && !window.confirm(`¿Borrar «${p.titulo}» de tu base?`)) return;
      try { await rpc("nexus_borra_pieza", { p_id: p.id }); S.base = S.base.filter((x) => x !== p); aviso("Listo, la borré."); } catch (er) { aviso(leeError(er), true); }
      return;
    }
    if (a === "limpia") { S.chat = []; return pinta(); }
    if (a === "sonido") { S.sonido = !S.sonido; try { localStorage.setItem("nuvoor-ia-sonido", S.sonido ? "si" : "no"); } catch (er) { /* privado */ } if (S.sonido) suena(); return pinta(); }
    if (a === "hoy") {
      const h = S.bandeja && S.bandeja.horario; if (!h) return;
      try { await rpc("nexus_ia_trabajo_hoy", { p_negocio: S.negocio.id, p_trabaja: !h.trabajo_hoy, p_usuario: null }); await cargaBandeja(true);
            aviso(h.trabajo_hoy ? `Listo, hoy no trabajas. Si nadie más trabaja, contesta ${ASIS}.` : "Listo, hoy trabajas. Te suena cuando escriba un cliente."); }
      catch (er) { aviso(leeError(er), true); }
      return;
    }
    if (a === "toma") { try { await rpc("nexus_ia_toma", { p_platica: S.abierta, p_ia: !S.hilo.platica.ia_activa }); await cargaBandeja(); aviso(S.hilo.platica.ia_activa ? `Listo, ${ASIS} sigue con esta plática.` : "Listo, la tomas tú. La IA ya no contesta esta plática."); } catch (er) { aviso(leeError(er), true); } return; }
    if (a === "usar") { const m = (S.hilo.mensajes || []).find((x) => String(x.id) === b.dataset.id); S.borrador = m ? m.texto : S.borrador; pinta(); const t = raiz.querySelector('[data-k="borrador"]'); if (t) t.focus(); return; }
    if (a === "cotizar") { S.cotizando = !S.cotizando; return pinta(); }
    if (a === "cierra") { S.abierta = null; S.hilo = null; S.cotizando = false; S.mockup = null; return pinta(); }
    if (a === "enviar" || a === "manda-cot") {
      const datos = a === "enviar" ? { platica: S.abierta, texto: S.borrador.trim() }
        : { platica: S.abierta, partidas: vendibles().filter((p) => Number(S.cot[p.id]) > 0).map((p) => ({ id: p.id, cantidad: Number(S.cot[p.id]) })), notas: S.notasCot };
      if (a === "enviar" && !datos.texto) return aviso("Escribe la respuesta.", true);
      if (a === "manda-cot" && !datos.partidas.length) return aviso("Pon la cantidad de al menos un producto.", true);
      datos.nombre = (S.negocio && S.negocio.mi_nombre) || "";
      S.enviando = true; S.msg = ""; pinta();
      try {
        const r = await funcion(a === "enviar" ? "enviar" : "cotizar", datos);
        if (a === "enviar") S.borrador = ""; else { S.cotizando = false; S.cot = {}; S.notasCot = ""; }
        S.enviando = false; await cargaBandeja();
        aviso(r.ok === false ? "No se mandó: " + (r.error || "Meta no lo aceptó") : a === "enviar" ? "Mandado." : `Mandé la cotización ${r.folio} por ${dinero(r.total)} con IVA.`, r.ok === false);
      } catch (er) { S.enviando = false; aviso(er.message, true); }
      return;
    }
    if (a === "pdf") {
      const w = DEMO ? null : window.open("", "_blank");
      try { const blob = await funcion("pdf", { cotizacion: b.dataset.id }); const url = URL.createObjectURL(blob); if (w) w.location.href = url; else window.open(url, "_blank"); }
      catch (er) { if (w) w.close(); aviso(er.message, true); }
      return;
    }
    if (a === "con-wa" || a === "con-ms" || a === "con-ig") return conectaMeta({ "con-wa": "whatsapp", "con-ms": "messenger", "con-ig": "instagram" }[a]);
    if (a === "canal") {
      if (b.dataset.estado === "quitar" && !DEMO && !window.confirm("¿Quitar este canal? Se borran sus pláticas en " + NOMBRE + ".")) return;
      try { await rpc("nexus_ia_canal_estado", { p_canal: b.dataset.id, p_estado: b.dataset.estado }); await cargaCanales(); aviso("Listo."); } catch (er) { aviso(leeError(er), true); }
      return;
    }
    if (a === "paquete") return aviso(`Las compras se activan cuando lancemos ${NOMBRE}. Por ahora es una prueba.`);
    if (a === "recarga") { S.modo = "cargando"; pinta(); return abre(); }
    if (a === "quita-u") {
      const m = ((S.equipo && S.equipo.miembros) || []).find((x) => x.usuario === b.dataset.id);
      if (!m || !confirm("¿Quitar el acceso de " + (m.nombre || m.correo) + "? Sus pláticas asignadas quedan sin asignar.")) return;
      try { await rpc("nexus_ia_quita_miembro", { p_negocio: S.negocio.id, p_usuario: m.usuario }); await cargaEquipo(); await cargaPersonas(); return aviso("Listo, quitaste el acceso de " + (m.nombre || m.correo) + "."); }
      catch (er) { return aviso(leeError(er), true); }
    }
    if (a === "cancela-inv") {
      try { await rpc("nexus_ia_cancela_invitacion", { p_id: b.dataset.id }); await cargaEquipo(); return aviso("Listo, cancelaste la invitación."); }
      catch (er) { return aviso(leeError(er), true); }
    }
    if (a === "salir") { if (sb) await sb.auth.signOut(); S.modo = "entrar"; S.negocio = null; S.msg = ""; return pinta(); }
  });

  raiz.addEventListener("input", (e) => {
    const k = e.target.dataset && e.target.dataset.k; if (!k) return;
    if (k === "borrador") S.borrador = e.target.value;
    else if (k === "notascot") S.notasCot = e.target.value;
    else if (k === "pz-pregunta") S.preguntaTono = e.target.value;
    else if (k === "neg-busca") { S.busca = e.target.value; pinta(); }
    else if (k.startsWith("mk-") && S.mockup) { const c = k.slice(3); S.mockup[c] = c === "texto" ? e.target.value : Number(e.target.value); if (c !== "texto") dibujaMockup(); }
    else if (k.startsWith("pz-") && S.personalidad) {
      const c = k.slice(3); S.personalidad[c] = e.target.type === "range" ? Number(e.target.value) : e.target.value;
      const n = raiz.querySelector(`[data-nivel="${c}"]`); if (n) n.textContent = nivelTono(S.personalidad[c]);
      const v = raiz.querySelector("[data-vista-tono]"); if (v) v.innerHTML = vistaTono(S.personalidad);
    }
    else if (k.startsWith("cant-")) { S.cot[k.slice(5)] = e.target.value; const t = raiz.querySelector("[data-total]"); if (t) t.textContent = dinero(totalCot().total); }
  });

  raiz.addEventListener("change", async (e) => {
    if (e.target.dataset && e.target.dataset.repauto) {
      try { await rpc("nexus_ia_guarda_reparto", { p_negocio: S.negocio.id, p_auto: e.target.checked, p_modo: (S.reparto && S.reparto.modo) || "turnos" }); await cargaReparto();
        aviso(e.target.checked ? "Listo, los chats nuevos se reparten solos." : "Listo, los chats nuevos esperan a que alguien los tome."); }
      catch (er) { await cargaReparto(); aviso(leeError(er), true); }
      return pinta();
    }
    if (e.target.dataset && e.target.dataset.progfecha) { S.progCuando = e.target.value || null; return pinta(); }
    if (e.target.dataset && e.target.dataset.anunmes) { S.anunMes = e.target.value; await cargaAnuncios(); return pinta(); }
    if (e.target.dataset && e.target.dataset.envdias) { S.envNuevo.dias = Number(e.target.value) || 0; await cuentaAudiencia(); return pinta(); }
    if (e.target.dataset && e.target.dataset.asigna) {
      try { await rpc("nexus_ia_asigna", { p_platica: S.abierta, p_usuario: e.target.value || null }); await cargaPersonas(); aviso(e.target.value ? "Listo, quedó asignada." : "Listo, quedó sin asignar."); } catch (er) { aviso(leeError(er), true); }
      return;
    }
    if (e.target.dataset && e.target.dataset.mueve) { await mueveEtapa(e.target.dataset.mueve, e.target.value); return; }
    if (e.target.dataset && (e.target.dataset.pedest || e.target.dataset.pedfac || e.target.dataset.pedfacd)) {
      const ds = e.target.dataset, id = ds.pedest || ds.pedfac || ds.pedfacd;
      try { await rpc("nexus_ia_pedido_cambia", { p_pedido: id, p_estado: ds.pedest ? e.target.value : null, p_pide_factura: ds.pedfac ? e.target.checked : null, p_facturada: ds.pedfacd ? e.target.checked : null, p_pago: null });
        await cargaPedidos(); aviso(ds.pedest ? "Listo, el pedido está " + ESTADOS_PED[e.target.value].toLowerCase() + "." : "Listo."); }
      catch (er) { await cargaPedidos(); aviso(leeError(er), true); }
      return;
    }
    if (e.target.dataset && e.target.dataset.rol) {
      try { await rpc("nexus_ia_cambia_rol", { p_negocio: S.negocio.id, p_usuario: e.target.dataset.rol, p_rol: e.target.value }); await cargaEquipo(); aviso("Listo, cambié el rol."); }
      catch (er) { await cargaEquipo(); aviso(leeError(er), true); }
      return;
    }
    if (e.target.dataset && e.target.dataset.et) {
      try { await rpc("nexus_ia_etiqueta", { p_platica: S.abierta, p_etiqueta: e.target.value }); await cargaBandeja(); aviso("Listo."); } catch (er) { aviso(leeError(er), true); }
      return;
    }
    if (e.target.dataset && e.target.dataset.orden !== undefined) { S.orden = e.target.value; return pinta(); }
    if (e.target.dataset && e.target.dataset.citaest) {
      try { await rpc("nexus_ia_cita_estado", { p_cita: e.target.dataset.citaest, p_estado: e.target.value }); await cargaCitas(); pinta(); aviso("Listo, la cita está " + ESTADO_CITA[e.target.value].toLowerCase() + "."); }
      catch (er) { await cargaCitas(); pinta(); aviso(leeError(er), true); }
      return;
    }
    if (e.target.dataset && e.target.dataset.k === "cat-archivo") { const fl = e.target.files && e.target.files[0]; e.target.value = ""; return leeCatalogo(fl); }
    if (e.target.dataset && e.target.dataset.catcol != null && S.catalogo && S.catalogo.plan) {
      const i = Number(e.target.dataset.catcol), v = e.target.value, cols = S.catalogo.plan.columnas;
      for (const c of cols) { if (c.i === i) c.destino = v; else if (["nombre", "precio", "cat"].includes(v) && c.destino === v) c.destino = "no"; }
      S.catalogo.res = window.NuvoorIACatalogo.arma(S.catalogo.hojas[S.catalogo.plan.indice], S.catalogo.plan, S.base);
      return pinta();
    }
    const f = e.target.closest('form[data-f="pieza"]');
    if (f && e.target.name === "tipo") { S.editando = Object.assign({}, S.editando, leeForm(f), { tipo: e.target.value }); pinta(); }
  });

  async function mueveEtapa(id, etapa) {
    try {
      await rpc("nexus_ia_mueve_etapa", { p_platica: id, p_etapa: etapa });
      if (S.ficha && S.ficha.id === id) await abreFicha(id);
      if (S.vista === "embudo") await cargaEmbudo();
      aviso("Listo, pasó a " + ((S.embudo && S.embudo.etapas) || ETAPA_NOMBRE)[etapa] + ".");
    } catch (er) { aviso(leeError(er), true); }
  }
  // Arrastrar una tarjeta a otra columna (computadora). En celular se usa «Mover».
  raiz.addEventListener("dragstart", (e) => { const t = e.target.closest && e.target.closest("[data-drag]"); if (t) { e.dataTransfer.setData("text/plain", t.dataset.drag); e.dataTransfer.effectAllowed = "move"; } });
  raiz.addEventListener("dragover", (e) => { const c = e.target.closest && e.target.closest("[data-col]"); if (c) { e.preventDefault(); c.classList.add("sobre"); } });
  raiz.addEventListener("dragleave", (e) => { const c = e.target.closest && e.target.closest("[data-col]"); if (c && !c.contains(e.relatedTarget)) c.classList.remove("sobre"); });
  raiz.addEventListener("drop", async (e) => { const c = e.target.closest && e.target.closest("[data-col]"); if (!c) return; e.preventDefault(); c.classList.remove("sobre");
    const id = e.dataTransfer.getData("text/plain"); if (id) await mueveEtapa(id, c.dataset.col); });

  const leeForm = (f) => Object.fromEntries(new FormData(f).entries());

  raiz.addEventListener("submit", async (e) => {
    const f = e.target.closest("form"); if (!f) return; e.preventDefault();
    const d = leeForm(f);
    if (f.dataset.f === "env-plantilla") {
      try { const r = await rpc("nexus_ia_guarda_plantilla", { p_negocio: S.negocio.id, p_titulo: d.titulo, p_texto: d.texto });
        const m = await funcion("plantilla_manda", { plantilla: r.id });
        aviso(m.estado === "aprobada" ? "Meta ya aprobó el mensaje." : "Listo, mandé el mensaje a revisión de Meta. Suele tardar de minutos a un día."); }
      catch (er) { aviso(leeError(er), true); }
      await cargaEnvios(); return pinta();
    }
    if (f.dataset.f === "env-crea") {
      const n = S.envNuevo, tot = (n.aud || {}).total || 0;
      if (!confirm("¿Enviar la promoción a " + tot + " personas? Meta cobra cada mensaje entregado a la forma de pago de tu WhatsApp.")) return;
      try { const r = await rpc("nexus_ia_crea_envio", { p_negocio: S.negocio.id, p_nombre: d.nombre, p_plantilla: n.plantilla, p_filtros: { etapas: n.etapas, etiquetas: n.etiquetas, dias: n.dias } });
        S.envNuevo = { paso: 1, etapas: [], etiquetas: [], dias: 0, plantilla: "", nombre: "" }; await cargaEnvios(); await correEnvio(r.id); }
      catch (er) { aviso(leeError(er), true); await cargaEnvios(); }
      return pinta();
    }
    if (f.dataset.f === "env-dia") {
      try { await rpc("nexus_ia_guarda_envios_dia", { p_negocio: S.negocio.id, p_dia: Number(d.dia) }); aviso("Listo, guardé el tope por día."); } catch (er) { aviso(leeError(er), true); }
      await cargaEnvios(); return pinta();
    }
    if (f.dataset.f === "entrar") {
      S.ocupado = true; S.msg = ""; pinta();
      const { data, error } = await sb.auth.signInWithPassword({ email: String(d.correo || "").trim(), password: d.clave || "" });
      S.ocupado = false;
      if (error) return aviso("El correo o la contraseña no coinciden.", true);
      S.sesion = data.session; S.msg = ""; return abre();
    }
    if (f.dataset.f === "invita") {
      S.ocupado = true; pinta();
      try {
        const r = await rpc("nexus_ia_invita", { p_negocio: S.negocio.id, p_correo: d.correo, p_nombre: d.nombre || "", p_rol: d.rol });
        S.ocupado = false; await cargaEquipo(); await cargaPersonas();
        return aviso(r && r.estado === "agregado" ? "Listo, ya tiene acceso. Avísale que entre a " + NOMBRE + "." : "Listo, quedó invitado. Entra solo cuando inicie sesión con ese correo; avísale tú.");
      } catch (er) { S.ocupado = false; return aviso(leeError(er), true); }
    }
    if (f.dataset.f === "horario") {
      const horario = {};
      for (const [k] of DIAS) if (d["d" + k]) horario[k] = { de: d["de" + k] || "", a: d["a" + k] || "" };
      S.ocupado = true; pinta();
      try {
        await rpc("nexus_ia_guarda_horario", { p_negocio: S.negocio.id, p_activo: !!d.activo, p_horario: horario, p_espera: Number(d.espera) || 5 });
        S.ocupado = false; await cargaHorario(); await cargaBandeja(true);
        return aviso(d.activo ? "Listo, guardé tu horario." : `Listo. Sin horario, ${ASIS} contesta de inmediato.`);
      } catch (er) { S.ocupado = false; return aviso(leeError(er), true); }
    }
    if (f.dataset.f === "cobro") {
      try { await rpc("nexus_ia_guarda_cobro", { p_negocio: S.negocio.id, p_liga: (d.liga || "").trim(), p_transferencia: (d.transferencia || "").trim() }); await cargaCobro(); return aviso("Listo, guardé tu forma de pago."); }
      catch (er) { return aviso(leeError(er), true); }
    }
    if (f.dataset.f === "pago") {
      S.ocupado = true; pinta();
      try { const r = await rpc("nexus_ia_marca_pagada", { p_cotizacion: S.pago.cotizacion, p_monto: Number(d.monto) });
        S.ocupado = false; S.pago = null; if (S.ficha) await abreFicha(S.ficha.id); await cargaBandeja(true);
        return aviso(r.nuevo ? `Listo, nació el pedido ${r.folio}${r.saldo > 0 ? ` con saldo de ${dinero(r.saldo)}` : ""}. Lo ves en Pedidos.` : `Listo, registré el pago del pedido ${r.folio}.`); }
      catch (er) { S.ocupado = false; return aviso(/PGRST202|nexus_ia_marca/.test(String(er.message)) ? "Falta correr el SQL 84 en Lab → Base de datos." : leeError(er), true); }
    }
    if (f.dataset.f === "pedpago") {
      try { await rpc("nexus_ia_pedido_cambia", { p_pedido: f.dataset.id, p_estado: null, p_pide_factura: null, p_facturada: null, p_pago: Number(d.monto) }); S.pagoPed = null; await cargaPedidos(); return aviso("Listo, registré el pago."); }
      catch (er) { return aviso(leeError(er), true); }
    }
    if (f.dataset.f === "ficha") {
      const valor = d.valor === undefined || String(d.valor).trim() === "" ? null : Number(d.valor);
      S.ocupado = true; pinta();
      try { await rpc("nexus_ia_guarda_ficha", { p_platica: S.ficha.id, p_nombre: d.nombre || "", p_correo: d.correo || "", p_empresa: d.empresa || "", p_notas: d.notas || "", p_valor: valor });
        S.ocupado = false; await abreFicha(S.ficha.id); if (S.vista === "embudo") await cargaEmbudo(); return aviso("Listo, guardé la ficha."); }
      catch (er) { S.ocupado = false; return aviso(leeError(er), true); }
    }
    if (f.dataset.f === "etapas") {
      const v = {}; for (const k of ETAPAS) v[k] = String(d[k] || "").trim();
      try { await rpc("nexus_ia_guarda_etapas", { p_negocio: S.negocio.id, p: v }); S.renombrando = false; await cargaEmbudo(); return aviso("Listo, cambié los nombres."); }
      catch (er) { return aviso(leeError(er), true); }
    }
    if (f.dataset.f === "personalidad") {
      const p = S.personalidad, v = { estilo: p.estilo };
      for (const [k] of BARRAS) v[k] = Number(p[k]);
      for (const k of ["usa", "nunca", "pasa"]) v[k] = String(p[k] || "").trim();
      v.nombre = String(p.nombre || "").replace(/\s+/g, " ").trim().slice(0, 40);   // sin el SQL 88 la base lo ignora
      if (p.estilo === "propio") v.ejemplos = String(p.ejemplos || "").trim();
      S.ocupado = true; pinta();
      try { await rpc("nexus_ia_guarda_personalidad", { p_negocio: S.negocio.id, p: v }); S.ocupado = false; await cargaPersonalidad(); return aviso(`Listo. Desde el próximo mensaje ${nombreIA(v)} habla así.`); }
      catch (er) { S.ocupado = false; return aviso(leeError(er), true); }
    }
    if (f.dataset.f === "minombre") {
      try { await rpc("nexus_ia_mi_nombre", { p_negocio: S.negocio.id, p_nombre: d.nombre || "" }); await cargaEquipo(); await cargaPersonas(); return aviso("Listo, guardé tu nombre."); }
      catch (er) { return aviso(leeError(er), true); }
    }
    if (f.dataset.f === "crear") {
      S.ocupado = true; pinta();
      try { await rpc("nexus_crea_negocio", { p_nombre: d.nombre, p_giro: d.giro || "", p_mi_nombre: d.minombre || "" }); S.ocupado = false; S.msg = ""; return abre(); }
      catch (er) { S.ocupado = false; return aviso(leeError(er), true); }
    }
    if (f.dataset.f === "pieza") {
      const precio = d.precio === undefined || d.precio === "" ? null : Number(d.precio);
      S.ocupado = true; pinta();
      try {
        const r = await rpc("nexus_guarda_pieza", { p_negocio: S.negocio.id, p_id: S.editando && S.editando.id || null, p_tipo: d.tipo,
          p_titulo: d.titulo, p_detalle: d.detalle || "", p_precio: precio, p_claves: d.claves || "" });
        if (d.categoria !== undefined && r && r.id && String(d.categoria).trim() !== catDe(S.editando || {})) await rpc("nexus_ia_pieza_categoria", { p_id: r.id, p_categoria: String(d.categoria).trim() }).catch(() => null);
        S.ocupado = false; S.editando = null;
        S.base = await rpc("nexus_base_de", { p_negocio: S.negocio.id }) || [];
        aviso(r && r.ok ? "Listo, la guardé." : "Guardado.");
      } catch (er) { S.ocupado = false; aviso(leeError(er), true); }
      return;
    }
    if (f.dataset.f === "cita") {
      const ini = d.otra ? String(d.otra).slice(0, 16) : d.libre !== "otra" ? d.libre : "";
      if (!ini) return aviso("Elige un horario o escribe otra hora.", true);
      S.ocupado = true; pinta();
      try { await rpc("nexus_ia_agenda", { p_negocio: S.negocio.id, p_platica: d.platica || null, p_inicio: ini, p_minutos: null, p_servicio: d.servicio || "", p_notas: d.notas || "", p_cliente: d.cliente || "" });
        S.ocupado = false; S.citaNueva = null; await cargaCitas(); pinta(); return aviso("Listo, quedó la cita del " + horaCita(ini) + "."); }
      catch (er) { S.ocupado = false; pinta(); return aviso(leeError(er), true); }
    }
    if (f.dataset.f === "citas") {
      S.ocupado = true; pinta();
      try { await rpc("nexus_ia_guarda_citas", { p_negocio: S.negocio.id, p_activo: !!d.activo, p_minutos: Number(d.minutos), p_anticipacion: Number(d.anticipacion), p_servicios: d.servicios || "" });
        S.ocupado = false; await cargaCitasCfg(); pinta(); return aviso(d.activo ? "Listo. Ya aparece Citas en el menú y " + nombreIA(S.personalidad) + " puede agendar." : "Listo, las citas están apagadas."); }
      catch (er) { S.ocupado = false; pinta(); return aviso(leeError(er), true); }
    }
    if (f.dataset.f === "prueba-wa") {
      S.ocupado = true; pinta();
      try { await funcion("conectar_prueba", { negocio: S.negocio.id, cuenta: String(d.cuenta || "").trim(), nombre: d.nombre || "" }); S.ocupado = false; await cargaCanales(); aviso("Listo, conecté el número de prueba. Escríbele desde un número que agregaste en Meta."); }
      catch (er) { S.ocupado = false; aviso(er.message, true); }
      return;
    }
    if (f.dataset.f === "prueba") {
      const t = String(d.texto || "").trim(); if (!t) return;
      const r = R.responde(t, S.base);
      let resp = Object.assign({ de: "nx" }, r);
      if (r.tipo === "ia") {
        try {
          const historial = S.chat.map((m) => ({ de: m.de === "cli" ? "cliente" : "ia", texto: m.texto || "" }));
          const x = await funcion("probar", { negocio: S.negocio.id, texto: t, historial });
          resp = x.retener ? { de: "nx", tipo: "ia", motivo: x.motivo, propuesta: x.propuesta } : { de: "nx", tipo: x.de === "ia" ? "ia_ok" : "sin_ia", texto: x.texto, botones: x.botones, filtro: x.de === "filtro" };
        } catch (er) { resp = { de: "nx", tipo: "ia", motivo: "Esta pregunta no está en tu base y la IA no está disponible (" + er.message + ")" }; }
      }
      S.chat = S.chat.concat({ de: "cli", texto: t }, resp).slice(-12);
      pinta();
      const i = raiz.querySelector('form[data-f="prueba"] input'); if (i) i.focus();
    }
  });

  window.NexusApp = { estado: S, pinta, cargaBandeja, cargaCanales };
  arranca().catch((e) => { S.modo = "error"; S.error = leeError(e); pinta(); });
})();
