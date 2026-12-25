/* Nexus · ajustes de producto en UN solo lugar (22 dic 2026).
   El nombre del agente puede cambiar (por ejemplo a «Torio» después de revisar la marca en el IMPI):
   se cambia aquí y toda la página de Nexus lo toma. Precios decididos por Carlos, todos más IVA. */
window.NEXUS_AJUSTES = {
  NOMBRE: "Nuvoor CRM",     // Carlos, 24 dic 2026: «creo que lo mejor será llamarlo nuvoor CRM» (antes Nuvoor IA y, antes, Nexus)
  ASISTENTE: "Nuvoor IA",   // el asistente que contesta dentro de Nuvoor CRM, si el negocio no le pone otro nombre
  SIGLAS: "ia",            // letras de respaldo si no carga el logo
  // Logo de Carlos (22 dic 2026), dentro del recuadro animado. Rutas desde /ia/.
  // El GIF original pesaba 17 MB; este WebP animado pesa unos 110 KB.
  LOGO: "img/nuvoor-ia.webp",
  LOGO_QUIETO: "img/nuvoor-ia-quieto.webp",  // para quien pide menos movimiento
  PLANES: {
    pro:     { nombre: "Pro",     precio: 899,  usuarios: 1, texto: "Bandeja, clientes, cotizaciones, citas y campañas en tus redes y tu correo." },
    empresa: { nombre: "Empresa", precio: 2500, usuarios: 6, extra: 250, texto: "Bandeja por áreas, permisos por persona y tablero del jefe." },
    nuvoor:  { nombre: "Incluido en Nuvoor", precio: 0, texto: "Si ya usas Nuvoor, viene con tu plan: 300 pláticas al mes en Maker y 1,000 en Pro." }
  },
  // Pláticas extra: se ofrecen sólo cuando el uso llega al 90% del límite. Duran 12 meses.
  PAQUETES: [[100, 49], [300, 129], [1000, 399]],
  AVISO_PAQUETES: 0.9,
  VIGENCIA_PAQUETES_MESES: 12,
  // Envíos masivos: lo que Meta cobra aprox. por cada promoción entregada en México (MX$0.7298 desde el 1 de octubre de 2026,
  // según la tabla de Meta). Lo cobra Meta a la forma de pago del WhatsApp de cada negocio, no Nuvoor.
  PRECIO_PROMO_MX: 0.73
};
