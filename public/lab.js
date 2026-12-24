/* ============================================================
   Nuvoor Lab · puente con Supabase
   ------------------------------------------------------------
   Nuvoor Lab por dentro no cambia: sigue pidiendo sus datos con
   window.claude.use("db"), igual que cuando era un artefacto de
   prueba. Lo que cambia es de dónde salen.

   Y salen de dos lugares distintos, a propósito:

   · Las CUENTAS y los TICKETS salen de vistas de solo lectura que
     traen números y fechas —cuántas cotizaciones hizo un taller,
     cuándo entró por última vez, en qué plan está— y nunca el
     contenido de lo que cotizó. Esa promesa no vive en esta
     pantalla: vive en la forma de las vistas, en la base.

   · Tu EQUIPO, tus ALIANZAS y tus CITAS son tuyas, de Nuvoor,
     así que viven en tu propio cuaderno (la tabla lab_datos) y las
     escribes con toda libertad.
   ============================================================ */
"use strict";

const q = s => document.querySelector(s);

/* ---------- Revisión de la configuración ---------- */
function revisaConfig(){
  if(!window.CONFIG) return "No se cargó config.js. Revisa que el archivo esté junto a lab.html.";
  const u = String(CONFIG.SUPABASE_URL||"").trim(), k = String(CONFIG.SUPABASE_ANON_KEY||"").trim();
  if(!u || u.indexOf("TU-PROYECTO")>=0) return "Falta la dirección de Supabase en config.js.";
  if(!k || k.indexOf("PEGA-AQUI")>=0)   return "Falta la llave pública de Supabase en config.js.";
  return null;
}
const PROBLEMA_CONFIG = revisaConfig();
const URL_SB = String((window.CONFIG && CONFIG.SUPABASE_URL) || "").trim().replace(/\/+$/,"");
const SB = PROBLEMA_CONFIG ? null : window.supabase.createClient(URL_SB, CONFIG.SUPABASE_ANON_KEY);

let SESION = null, SOY = null;          // SOY = mi renglón de staff
const VERSION_LAB = window.BUILD || "sin sello";

/* ============================================================
   1. La puerta
   ============================================================
   No es una dirección secreta: eso no protege nada, porque quien
   la adivine entra. Aquí quien decide es la base de datos. Si tu
   correo no está en la tabla `staff`, las vistas de abajo te
   contestan cero renglones, pidas lo que pidas y desde donde lo
   pidas. Esta pantalla solo se ahorra el mal rato de enseñarte
   un tablero vacío. */

async function quienSoy(){
  const {data, error} = await SB.from("staff").select("*").eq("id", SESION.user.id).maybeSingle();
  if(!error) return data || null;

  /* La tabla no se dejó leer. Antes de darte con la puerta en las narices
     preguntamos por la función, que es la que manda: si resulta que sí eres
     del equipo, te dejamos pasar y avisamos que hay una regla mal puesta.
     Cerrarle a quien sí tiene permiso, por un error de configuración, es
     peor que enseñar el tablero. */
  try{
    const r = await SB.rpc("es_staff");
    if(r.data === true){
      console.warn("La tabla staff no se deja leer (" + error.message + "). Corre el arreglo de la política staff_ver.");
      return {id: SESION.user.id, correo: SESION.user.email, nombre: SESION.user.email, rol: "soporte", parcial: true};
    }
  }catch(e){}
  return null;
}

async function arranca(){
  if(PROBLEMA_CONFIG){ portazo("Falta configurar el sitio", PROBLEMA_CONFIG); return; }

  const {data} = await SB.auth.getSession();
  SESION = data.session;
  if(!SESION){ pideEntrar(); return; }

  SOY = await quienSoy();
  if(!SOY){
    portazo("Esta parte no es para esta cuenta",
      "Nuvoor Lab es la consola interna de Nuvoor. Tu sesión (" + SESION.user.email +
      ") no está dada de alta como parte del equipo, así que aquí no hay nada que enseñarte. " +
      "Si buscabas tu cotizador, está en la página principal.", true);
    return;
  }

  q("#labPuerta").hidden = true;
  document.body.classList.remove("sin-sesion");
  pintaQuienSoy();
  if(window.__arranca) window.__arranca();
}

function pintaQuienSoy(){
  const chip = q("#labQuien");
  if(chip) chip.textContent = (SOY.nombre || SESION.user.email) +
    " · " + (SOY.rol === "dueno" ? "Dueño" : SOY.rol === "ventas" ? "Ventas" : "Soporte");
  const v = q("#labVersion");
  if(v) v.textContent = "Versión " + VERSION_LAB;
  /* Presentar demo: sólo el super administrador (rol «dueno» confirmado por la base). */
  const d = q("#labDemo");
  if(d){
    d.hidden = SOY.rol !== "dueno";
    d.onclick = () => {
      try{ sessionStorage.setItem("nuvoor_demo_ok", String(Date.now())); sessionStorage.setItem("nuvoor_demo","1"); }catch(e){}
      location.href = "demo.html?demo=1";
    };
  }
}

function portazo(titulo, texto, conSalida){
  q("#labPuerta").hidden = false;
  document.body.classList.add("sin-sesion");
  q("#puertaTitulo").textContent = titulo;
  q("#puertaTexto").textContent = texto;
  q("#puertaForm").hidden = true;
  q("#puertaSalir").hidden = !conSalida;
  q("#puertaInicio").hidden = !conSalida;
}
function pideEntrar(msg){
  q("#labPuerta").hidden = false;
  document.body.classList.add("sin-sesion");
  q("#puertaTitulo").textContent = "Nuvoor Lab";
  q("#puertaTexto").textContent = msg || "Entra con tu correo de Nuvoor.";
  q("#puertaForm").hidden = false;
  q("#puertaSalir").hidden = true;
  q("#puertaInicio").hidden = true;
}

/* ============================================================
   2. Traducción: la base de datos → lo que Nuvoor Lab espera
   ============================================================ */

/* La base habla en UTC y con milésimas; Nuvoor Lab habla en la hora del
   reloj de quien está mirando, con el formato AAAA-MM-DDTHH:MM que usan
   todos sus cálculos de tiempo. Sin esta traducción un ticket que entró
   a las 9 de la mañana aparecería a las 3 de la tarde. */
function aSello(ts){
  if(!ts) return null;
  const d = new Date(ts);
  if(isNaN(d)) return null;
  const dd = n => String(n).padStart(2,"0");
  return d.getFullYear() + "-" + dd(d.getMonth()+1) + "-" + dd(d.getDate()) +
         "T" + dd(d.getHours()) + ":" + dd(d.getMinutes());
}

/* Los dos programas le dicen distinto a lo mismo. El cotizador habla
   desde el cliente ("lo envié", "ya lo cerré"); Nuvoor Lab habla desde
   soporte ("nadie lo ha tomado", "está en curso"). Es el mismo ticket
   visto desde los dos lados del mostrador, y aquí se traduce. */
const TK_A_LAB  = {enviado:"abierto", contestado:"encurso", esperando:"esperando", cerrado:"resuelto"};
const TK_A_BASE = {abierto:"enviado", encurso:"contestado", esperando:"esperando", resuelto:"cerrado"};

/* Supabase guarda plan y estado por separado; Nuvoor Lab los junta
   en un solo estado, que es como se habla del negocio: "está en
   prueba", "ya venció". Esta función traduce de uno al otro. */
function estadoDe(r){
  const viva = r.estado === "activa" && r.plan !== "ninguno" && new Date(r.vence) > new Date();
  if(r.estado === "cancelada")            return "baja";
  if(r.plan === "ninguno")                return "vencida";   // nunca contrató
  if(!viva)                               return "vencida";
  if(r.es_prueba || r.plan === "prueba")  return "prueba";
  return "activa";
}

/* Un renglón de v_cuentas, con la forma que Nuvoor Lab sabe pintar.
   Los números son los de verdad; los campos comerciales (de dónde
   llegó, quién la atiende, su RFC) los pones tú y viven aparte. */
function cuentaDeVista(r, nota){
  const base = {
    id: r.id,
    producto: r.producto || "taller",
    taller: r.taller || "Sin nombre",
    correo: r.correo_dueno || "",
    /* El plan que se muestra es el que la cuenta tiene de verdad.
       Disfrazar un "sin plan" de "Básico" inflaba el ingreso del mes y
       hacía que soporte le hablara de un plan que nadie contrató. */
    plan: r.plan || "ninguno",
    planReal: r.plan,
    esPrueba: !!r.es_prueba,
    codigo: r.codigo || null,
    periodo: r.ciclo || "mensual",
    estado: estadoDe(r),
    alta: String(r.creada || "").slice(0,10),
    vence: String(r.vence || "").slice(0,10),
    ultimo: String(r.ultima_actividad || r.creada || "").slice(0,10),
    baja: (r.estado === "cancelada") ? String(r.vence || "").slice(0,10) : null,
    cotizaciones: Number(r.cotizaciones || 0),
    clientesDelTaller: Number(r.clientes || 0),
    ventasDelTaller: Number(r.ventas || 0),
    comprasDelTaller: Number(r.compras || 0),
    usuarios: Number(r.usuarios || 0),
    tickets: Number(r.tickets || 0),
    diasRestantes: Number(r.dias_restantes || 0)
  };
  /* Lo que tú anotaste encima. Nunca pisa un número real: si tu nota
     dijera que hizo 40 cotizaciones y la base dice 12, manda la base. */
  const mio = nota || {};
  ["sitio","contacto","tel","origen","alianza","cerradoPor","requiereFactura",
   "rfc","razon","cp","regimen","uso","apoyo","historial","nota",
   "pais","estadoGeo","ciudad","direccion","zona"].forEach(k=>{
    if(mio[k] !== undefined) base[k] = mio[k];
  });
  base.historial = base.historial || [{f: base.alta, t: "Se abrió la cuenta."}];
  base.origen = base.origen || "organico";
  return base;
}

/* Un ticket de v_soporte con la forma de Nuvoor Lab. */
function ticketDeVista(r, nota){
  const t = {
    id: r.ticket_id,
    cuentaId: r.cuenta_id,
    taller: r.taller,
    plan: r.plan || "ninguno",
    folio: r.folio,
    asunto: r.asunto,
    /* El estado traducido, y la prioridad sacada de lo que el cliente
       contestó cuando pidió ayuda: si dijo que no puede seguir
       trabajando, esto es urgente y no hay que adivinarlo. */
    estado: TK_A_LAB[r.estado] || "abierto",
    prioridad: r.bloquea ? "alta" : "normal",
    bloquea: !!r.bloquea,
    origen: "widget",
    pantalla: r.pantalla,
    version: r.version,
    navegador: r.navegador,
    reaperturas: Number(r.reaperturas || 0),
    /* Los nombres que Nuvoor Lab usa para el reloj. Los sellos los puso
       la base, no el navegador del cliente: no se pueden maquillar. */
    creado:     aSello(r.entro),
    primeraResp: aSello(r.contestado),
    resuelto:   aSello(r.resuelto),
    confirmado: aSello(r.confirmado),
    horasEnContestar: r.horas_en_contestar,
    horasEnResolver: r.horas_en_resolver,
    contexto: r.contexto || {},
    errores: (r.errores || []).map(e => ({
      hora: e.hora || e.cuando || "",
      pantalla: e.pantalla || r.pantalla || "",
      msg: e.msg || e.mensaje || String(e),
      donde: e.donde || ""
    })),
    /* El cotizador guarda la hora del mensaje en "hora"; Nuvoor Lab la
       busca en "f". Se rellenan las dos para que ninguno de los dos se
       quede mirando un hueco. */
    mensajes: (r.mensajes || []).map(m => ({
      de: m.de === "soporte" ? "soporte" : "cliente",
      txt: m.txt || "",
      f: m.f || (m.hora && String(m.hora).length > 5 ? m.hora
                 : (aSello(r.entro) || "").slice(0,10) + "T" + String(m.hora || "00:00").slice(0,5)),
      hora: m.hora || null
    })),
    atiende: null,
    fallaId: null
  };
  /* Quién lo lleva y si es una falla del programa son cosas TUYAS: no
     tienen por qué viajar al documento del cliente. Viven en tu
     cuaderno y se le montan encima al ticket al leerlo. */
  const mio = nota || {};
  ["atiende","fallaId","prioridad","nota"].forEach(k=>{
    if(mio[k] !== undefined && mio[k] !== null) t[k] = mio[k];
  });
  return t;
}

/* ============================================================
   3. El puente
   ============================================================
   Misma forma que usaba el artefacto: collection(), doc(), get(),
   set(), delete(), onSnapshot(). Por dentro cada colección sabe si
   es de solo lectura o del cuaderno. */

/* De solo lectura quiere decir "no se borra desde aquí". Los tickets sí
   se contestan —eso es su razón de ser— pero borrar el reporte de un
   cliente no es algo que Nuvoor Lab deba poder hacer. */
const SOLO_LECTURA = {cuentas: true, tickets: true, errores: true, codigos: true, diagnosticos: true};

/* La vista de soporte es la última pieza que se instala, y si falta, lo
   que aparece es "no existe la tabla v_soporte": cierto y perfectamente
   inútil. Aquí se traduce a la instrucción de qué correr, una sola vez,
   y el resto de Nuvoor Lab sigue funcionando en lugar de caerse entero.

   Los reportes no se pierden mientras eso pasa: están guardados en la
   cuenta de cada taller, esperando que la vista exista. */
let avisoSoporte = false;
async function leeSoporte(){
  const r = await SB.from("v_soporte").select("*").order("entro", {ascending:false});
  if(r.error){
    const m = String(r.error.message || "");
    if(m.indexOf("v_soporte") >= 0 || m.indexOf("schema cache") >= 0){
      if(!avisoSoporte){
        avisoSoporte = true;
        if(window.aviso) setTimeout(()=> window.aviso(
          "Falta correr CORRER-6-soporte.sql en Supabase: sin eso los reportes de los talleres no llegan aqu\u00ed."), 800);
        console.warn("v_soporte no existe todav\u00eda:", m);
      }
      return {data: []};
    }
    throw new Error(r.error.message);
  }
  return {data: r.data || []};
}

async function leeColeccion(col){
  if(col === "cuentas"){
    const [rFilas, rNotas] = await Promise.all([
      SB.from("v_cuentas").select("*").order("creada", {ascending:false}),
      SB.from("lab_datos").select("doc_id,cuerpo,actualizado").eq("coleccion","notas_cuenta")
    ]);
    if(rFilas.error) throw new Error(rFilas.error.message);
    if(rNotas.error) throw new Error(rNotas.error.message);
    const filas=rFilas.data, notas=rNotas.data;
    const porId = {};
    (notas||[]).forEach(n=> porId[n.doc_id] = {...n.cuerpo,fichaRevision:n.actualizado});
    /* Nos quedamos con el renglón tal cual viene de la base. Al guardar,
       comparamos contra esto para mandar solo lo que de verdad cambió. */
    window.__cuentasCrudas = {};
    (filas||[]).forEach(r=> window.__cuentasCrudas[r.id] = r);
    return (filas||[]).map(r=>Object.assign(cuentaDeVista(r, porId[r.id]),{fichaRevision:porId[r.id]?.fichaRevision||null}));
  }

  if(col === "tickets"){
    const [{data}, {data: notas}] = await Promise.all([
      leeSoporte(),
      SB.from("lab_datos").select("doc_id,cuerpo").eq("coleccion","notas_ticket")
    ]);
    const porId = {};
    (notas||[]).forEach(n=> porId[n.doc_id] = n.cuerpo);
    return (data||[]).map(r=> ticketDeVista(r, porId[r.ticket_id]));
  }

  /* Los errores no son una tabla: son lo que el cotizador capturó
     dentro de cada reporte. Se sacan de ahí y se aplanan. */
  if(col === "errores"){
    const {data} = await leeSoporte();
    const fuera = [];
    (data||[]).forEach(t=>{
      (t.errores||[]).forEach((e,i)=> fuera.push({
        id: t.ticket_id + "-" + i,
        cuentaId: t.cuenta_id, taller: t.taller, ticketId: t.ticket_id,
        mensaje: e.mensaje || e.msg || String(e), donde: e.donde || t.pantalla,
        version: t.version, navegador: t.navegador, cuando: e.cuando || t.entro,
        estado: t.estado === "cerrado" ? "resuelto" : "abierto"
      }));
    });
    return fuera;
  }

  if(col === "diagnosticos"){
    const {data, error} = await SB.from("v_diagnosticos").select("*").limit(200);
    if(error){
      /* Si todavía no se corre el SQL, el Lab no se cae: enseña la
         sección vacía y sigue. */
      console.warn("v_diagnosticos no existe todavía:", error.message);
      return [];
    }
    return (data||[]).map(r=> Object.assign({id: String(r.id)}, r));
  }

  if(col === "codigos"){
    const {data} = await SB.from("v_codigos").select("*");
    return (data||[]).map(r=> Object.assign({id: r.codigo}, r));
  }

  const {data} = await SB.from("lab_datos").select("doc_id,cuerpo").eq("coleccion", col);
  return (data||[]).map(r=> Object.assign({id: r.doc_id}, r.cuerpo));
}

function refDoc(ruta){
  const p = ruta.split("/"), col = p[0], id = p.slice(1).join("_");
  return {
    id, path: ruta,
    async get(){
      const {data} = await SB.from("lab_datos").select("cuerpo")
        .eq("coleccion", col).eq("doc_id", id).maybeSingle();
      return {exists: !!data, data: ()=> data ? data.cuerpo : undefined};
    },
    async set(cuerpo){
      /* Guardar una cuenta guarda TUS notas, no sus números: los
         números son de la base y no se editan desde aquí. */
      if(col === "cuentas"){
        const mio = {};
        ["sitio","contacto","tel","origen","alianza","cerradoPor","requiereFactura",
         "rfc","razon","cp","regimen","uso","apoyo","historial","nota",
         "pais","estadoGeo","ciudad","direccion","zona"].forEach(k=>{
          if(cuerpo[k] !== undefined) mio[k] = cuerpo[k];
        });
        const {error}=await SB.from("lab_datos").upsert(
          {coleccion:"notas_cuenta", doc_id:id, cuerpo:mio}, {onConflict:"coleccion,doc_id"});
        if(error) throw new Error(error.message);
        return;
      }
      if(col === "tickets"){ await contestaTicket(id, cuerpo); return; }
      if(col === "errores") return;      // los escribe el cotizador, no nosotros
      await SB.from("lab_datos").upsert(
        {coleccion:col, doc_id:id, cuerpo}, {onConflict:"coleccion,doc_id"});
    },
    async delete(){
      if(SOLO_LECTURA[col]) return;
      await SB.from("lab_datos").delete().eq("coleccion", col).eq("doc_id", id);
    },
    /* El candado de la siembra: aquí no sembramos nada, los datos son
       de verdad. Contestamos que no hay que hacerlo. */
    async acquire(){ return {acquired: false}; }
  };
}

/* Contestar un ticket escribe en dos lados, y la diferencia importa:

     · Lo que el cliente tiene que ver —tu respuesta y en qué va— se
       escribe en SU documento. La base solo nos deja tocar la colección
       'soporte', así que no hay forma de que esto se desvíe a una
       cotización o a un precio de nadie.
     · Lo que es asunto tuyo —quién lo lleva, si es una falla del
       programa, tus notas— se queda en tu cuaderno. El cliente no
       necesita ver el nombre de quién lo está atendiendo por dentro.

   Y una regla que no se negocia: un ticket lo cierra el cliente. Si
   soporte marca "resuelto", del lado del cliente queda 'esperando' y él
   decide. La base además lo impide, pero es mejor que aquí ni se
   intente y se diga por qué. */
async function contestaTicket(id, t){
  const cuenta = t.cuentaId;
  if(!cuenta) throw new Error("Ese ticket no trae cuenta.");

  /* Primero tu cuaderno: nunca se pierde por un problema del otro lado. */
  const mio = {};
  ["atiende","fallaId","prioridad","nota"].forEach(k=>{
    if(t[k] !== undefined) mio[k] = t[k];
  });
  const {error: e1} = await SB.from("lab_datos").upsert(
    {coleccion:"notas_ticket", doc_id:id, cuerpo:mio}, {onConflict:"coleccion,doc_id"});
  if(e1) throw new Error(e1.message);

  const {data: actual, error: e0} = await SB.from("documentos").select("cuerpo")
    .eq("cuenta_id", cuenta).eq("coleccion","soporte").eq("doc_id", id).maybeSingle();
  if(e0) throw new Error(e0.message);
  if(!actual) throw new Error("Ese reporte ya no está en la cuenta del cliente.");

  const antes = actual.cuerpo || {};

  /* Los mensajes se mandan como los guarda el cotizador: con "hora". Se
     deja también "f" para que Nuvoor Lab los pinte igual sin recargar. */
  const mensajes = (t.mensajes || antes.mensajes || []).map(m=>{
    const f = m.f || m.hora || "";
    return {de: m.de, txt: m.txt,
            hora: (m.hora && String(m.hora).length <= 5) ? m.hora : String(f).slice(11,16) || String(f).slice(0,5),
            f: f};
  });

  let estado = TK_A_BASE[t.estado] || antes.estado || "enviado";
  let recado = null;
  if(estado === "cerrado" && antes.estado !== "cerrado"){
    estado = "esperando";
    recado = "Queda en espera: el cierre lo confirma el cliente desde su cotizador.";
  }
  /* Si soporte contestó, el cliente tiene algo nuevo que leer. */
  const hayRespuestaNueva = mensajes.length > (antes.mensajes || []).length &&
                            mensajes[mensajes.length-1].de === "soporte";

  const cuerpo = Object.assign({}, antes, {
    mensajes: mensajes,
    estado:   estado,
    sinLeer:  hayRespuestaNueva ? true : !!antes.sinLeer
  });

  const {error} = await SB.from("documentos").update({cuerpo})
    .eq("cuenta_id", cuenta).eq("coleccion","soporte").eq("doc_id", id);
  if(error) throw new Error(error.message);
  /* Se guardó bien; esto no es un fallo, es una aclaración. Va como
     recado y no como error, porque el error diría "no se guardó". */
  if(recado && window.aviso) setTimeout(()=> window.aviso(recado), 400);
}

function refCol(col){
  const api = {
    doc: id => refDoc(col + "/" + id),
    orderBy(){ return api; },
    limit(){ return api; },
    async get(){
      const filas = await leeColeccion(col);
      return {docs: filas.map(f=> ({id: f.id, data: ()=> f}))};
    },
    /* Nuvoor Lab escucha cambios. Los de soporte llegan solos por
       Realtime; los demás se refrescan cada minuto, que para un
       tablero de suscripciones sobra. */
    onSnapshot(fn, falla){
      let vivo = true;
      const tira = async ()=>{
        try{
          const filas = await leeColeccion(col);
          if(vivo) fn({docs: filas.map(f=> ({id: f.id, data: ()=> f}))});
        }catch(e){ if(vivo && falla) falla(e); }
      };
      tira();
      const cada = setInterval(tira, 60000);
      if(col === "tickets" || col === "errores"){
        SB.channel("lab-" + col)
          .on("postgres_changes",
              {event:"*", schema:"public", table:"documentos", filter:"coleccion=eq.soporte"},
              tira)
          .subscribe();
      }
      return ()=>{ vivo = false; clearInterval(cada); };
    }
  };
  return api;
}

/* Descargas: en un sitio propio basta con un enlace normal. */
const PUENTE_DOWNLOADS = {
  async save({filename, data}){
    const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data]));
    const a = document.createElement("a"); a.href = url; a.download = filename || "archivo";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(url), 4000);
  }
};

/* ---------- el carrusel de publicidad ----------
   No pasa por el puente de documentos a propósito: esa tabla está amarrada a
   una cuenta, y un anuncio no es de ningún taller — es de Nuvoor y lo ven
   todos. Tiene su tabla propia, y del otro lado las políticas sólo dejan
   escribir al staff del Lab, así que esto no abre ninguna puerta nueva. */
window.__labAnuncios = {
  async lista(){
    if(!SB) return [];
    const [{data, error}, borradores] = await Promise.all([SB.from("v_anuncios").select("*"),SB.from("anuncios_borradores").select("id,cuerpo,actualizado")]);
    if(error) throw error;
    if(borradores.error) throw borradores.error;
    const porId=new Map((borradores.data||[]).map(b=>[String(b.id),b]));
    return (data||[]).map(a=>Object.assign({}, a, {
      borrador:porId.get(String(a.id))?.cuerpo||null,borradorRevision:porId.get(String(a.id))?.actualizado||null,
      desde: a.desde || "", hasta: a.hasta || "",
      enlace: a.enlace || "", alt: a.alt || "", nota: a.nota || "",
      anunciante: a.anunciante || "", titulo: a.titulo || "",
      lugar: a.lugar || "cotizador", interna: !!a.interna,
      giros: a.giros || [], estados: a.estados || []
    }));
  },
  async guarda(a){
    if(!SB) return null;
    const fila = {
      titulo: a.titulo || "", anunciante: a.anunciante || "",
      imagen: a.imagen, enlace: a.enlace || null, alt: a.alt || null,
      nota: a.nota || null, activo: a.activo !== false,
      orden: Number(a.orden) || 0,
      desde: a.desde || null, hasta: a.hasta || null,
      lugar: a.lugar || "cotizador", interna: !!a.interna,
      giros: a.giros || [], estados: a.estados || []
    };
    /* Un id que empieza con "nuevo-" lo inventó la pantalla para poder
       dibujar la ficha antes de que exista la fila. Ese no se manda: lo
       pone la base. */
    const esNuevo = String(a.id).indexOf("nuevo-") === 0;
    const {data, error} = await SB.rpc("lab_anuncio_guarda",{p_id:esNuevo?null:Number(a.id),p_datos:fila,p_modo:a._modo||(a.activo===false?"borrador":"publicar"),p_revision:a.actualizado||null,p_borrador:a.borradorRevision||null});
    if(error) throw error;
    return {id:data};
  },
  async borra(id){
    if(!SB || String(id).indexOf("nuevo-") === 0) return;
    const {error} = await SB.from("anuncios").delete().eq("id", id);
    if(error) throw error;
  },
  /* Sube la foto al almacén público de anuncios y devuelve su dirección.
     El bucket es público porque un anuncio se le enseña a todo el que entra:
     firmar la dirección no protegería nada y la dejaría caducar. */
  async sube(file){
    if(!SB) throw new Error("Sin conexión");
    const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
    const ruta = Date.now() + "-" + Math.random().toString(36).slice(2,8) + "." + ext;
    const {error} = await SB.storage.from("anuncios")
      .upload(ruta, file, {contentType: file.type || undefined, upsert: false});
    if(error) throw error;
    const {data} = SB.storage.from("anuncios").getPublicUrl(ruta);
    return (data && data.publicUrl) || "";
  }
};

/* Reportes y archivo de suscripciones: la base comprueba los permisos en cada RPC. */
window.__labOperacion={
 async conexion(){const r=await SB.rpc("lab_facturapi_estado",{});if(r.error)throw r.error;return r.data;},
 async facturapi(accion){const r=await SB.functions.invoke("facturacion-suscripcion",{body:{accion}});if(r.error)throw r.error;if(r.data?.error)throw new Error(r.data.error);return r.data;},
 async prueba(id){const r=await SB.rpc("lab_facturapi_solicita",{p_factura:Number(id)});if(r.error)throw r.error;return this.facturapi("procesar");},
 async reporte(desde,hasta,anuncio){const r=await SB.rpc("lab_reporte_publicidad",{p_desde:desde,p_hasta:hasta,p_anuncio:anuncio?Number(anuncio):null});if(r.error)throw r.error;return r.data;},
 async facturas(desde,hasta,busqueda){const r=await SB.rpc("lab_facturas_lista",{p_desde:desde,p_hasta:hasta,p_busqueda:busqueda||""});if(r.error)throw r.error;return r.data;},
 async archivo(id,formato){const r=await SB.rpc("lab_facturas_archivo",{p_id:Number(id),p_formato:formato});if(r.error)throw r.error;const a=await SB.storage.from("facturas-suscripcion").createSignedUrl(r.data,120);if(a.error)throw a.error;return a.data.signedUrl;},
 async permisos(usuario=null,permitir=null){const r=await SB.rpc("lab_facturas_permisos",{p_usuario:usuario,p_permitir:permitir});if(r.error)throw r.error;return r.data;},
 propietario(){return SOY?.rol==="dueno";}
};

/* Facturar a mano desde la ficha del negocio (SQL 53): la base revisa permiso, importes y mes. */
window.__labFacturar={
 async pagos(cuenta){const r=await SB.rpc("lab_cuenta_pagos",{p_cuenta:cuenta});if(r.error)throw r.error;return r.data;},
 async solicita(cuenta,pago,datos){const r=await SB.rpc("lab_factura_manual",{p_cuenta:cuenta,p_pago:pago||null,p_datos:datos});if(r.error)throw r.error;return r.data;},
 async procesar(){const r=await SB.functions.invoke("facturacion-suscripcion",{body:{accion:"procesar"}});if(r.error)throw r.error;if(r.data?.error)throw new Error(r.data.error);return r.data;},
 async archivo(id,formato){const r=await SB.rpc("lab_facturas_archivo",{p_id:Number(id),p_formato:formato});if(r.error)throw r.error;const a=await SB.storage.from("facturas-suscripcion").createSignedUrl(r.data,120);if(a.error)throw a.error;return a.data.signedUrl;}
};

/* Complemento Multisucursal (SQL 94): la base revisa que sea del equipo de Nuvoor y el tope de 4. */
window.__labSucursales={
 async estado(cuenta){const r=await SB.rpc("lab_sucursales",{p_cuenta:cuenta});if(r.error)throw r.error;return r.data;},
 async extra(cuenta,n){const r=await SB.rpc("lab_sucursales_extra",{p_cuenta:cuenta,p_cantidad:n});if(r.error)throw r.error;return r.data;},
 async liga(sucursal,principal){const r=await SB.rpc("lab_liga_sucursal",{p_sucursal:sucursal,p_principal:principal});if(r.error)throw r.error;return r.data;}
};

/* Expediente legal del negocio (SQL 56): la base revisa que sea del equipo de Nuvoor. */
window.__labExpediente={
 async lista(cuenta){const r=await SB.rpc("lab_expediente_lista",{p_cuenta:cuenta});if(r.error)throw r.error;return r.data;},
 async archivo(id){const r=await SB.rpc("lab_expediente_archivo",{p_id:id});if(r.error)throw r.error;const a=await SB.storage.from("expedientes-legales").createSignedUrl(r.data,120);if(a.error)throw a.error;return a.data.signedUrl;}
};

/* Productos y servicios y Anunciantes (SQL 51): la base revisa permisos, cupo y exclusividad. */
window.__labCatalogo={
 async conceptos(){const r=await SB.rpc("lab_conceptos_lista",{});if(r.error)throw r.error;return r.data;},
 async guardaConcepto(id,datos,revision){const r=await SB.rpc("lab_concepto_guarda",{p_id:id?Number(id):null,p_datos:datos,p_revision:revision||null});if(r.error)throw r.error;return r.data;},
 async anunciantes(){const r=await SB.rpc("lab_anunciantes_lista",{});if(r.error)throw r.error;return r.data;},
 async guardaAnunciante(id,datos,revision){const r=await SB.rpc("lab_anunciante_guarda",{p_id:id?Number(id):null,p_datos:datos,p_revision:revision||null});if(r.error)throw r.error;return r.data;}
};

/* ---------- los tips del tablero ----------
   Mismo trato que los anuncios: tabla propia, sin cuenta, y del otro lado
   las políticas sólo dejan escribir al staff del Lab. */
window.__labTips = {
  async lista(){
    if(!SB) return [];
    const {data, error} = await SB.from("v_tips").select("*");
    if(error) throw error;
    return (data||[]).map(t=>Object.assign({}, t, {
      titulo: t.titulo || "", texto: t.texto || "", rol: t.rol || ""
    }));
  },
  async guarda(t){
    if(!SB) return null;
    const fila = {
      titulo: t.titulo || "", texto: t.texto || "",
      rol: t.rol || "", activo: t.activo !== false,
      orden: Number(t.orden) || 0
    };
    const esNuevo = String(t.id).indexOf("nuevo-") === 0;
    const q = esNuevo
      ? SB.from("tips").insert(fila).select("id").single()
      : SB.from("tips").update(fila).eq("id", t.id).select("id").single();
    const {data, error} = await q;
    if(error) throw error;
    return data;
  },
  async borra(id){
    if(!SB || String(id).indexOf("nuevo-") === 0) return;
    const {error} = await SB.from("tips").delete().eq("id", id);
    if(error) throw error;
  }
};

/* ---------- revisar la base ----------
   Pedirle una columna a la base es la forma más barata de saber si una
   migración ya se corrió: si la columna no existe, PostgREST lo dice. */
window.__labBase = {
  async hay(tabla, col){
    if(!SB) return undefined;              // sin servidor: no se sabe
    try{
      const {error} = await SB.from(tabla).select(col || "*").limit(1);
      return !error;
    }catch(e){ return false; }
  }
};

window.claude = { use: async nombre =>
  nombre === "db" ? {doc: refDoc, collection: refCol} :
  nombre === "downloads" ? PUENTE_DOWNLOADS :
  null };          // 'sample' no existe fuera de Claude: Nuvoor Lab ya sabe vivir sin él


/* ============================================================
   4. Entrar y salir
   ============================================================ */
if(q("#puertaForm")) q("#puertaForm").addEventListener("submit", async e=>{
  e.preventDefault();
  const correo = q("#puertaMail").value.trim(), pass = q("#puertaPass").value;
  const aviso = q("#puertaMsg");
  aviso.hidden = false; aviso.textContent = "Entrando…";
  try{
    const {error} = await SB.auth.signInWithPassword({email:correo, password:pass});
    if(error) throw error;
    aviso.hidden = true;
    await arranca();
  }catch(err){
    aviso.textContent = String(err.message||"").indexOf("Invalid login") >= 0
      ? "Correo o contraseña incorrectos" : err.message;
  }
});
if(q("#puertaSalir")) q("#puertaSalir").addEventListener("click", async ()=>{
  await SB.auth.signOut(); location.reload();
});
/* El sitio puede estar publicado en una subcarpeta (GitHub Pages lo hace
   así: /cotizador-heymakers/). Mandar a "/" saldría del proyecto, así que
   siempre volvemos al index que está junto a esta página. */
const ALCOTIZADOR = "index.html";
if(q("#puertaInicio")) q("#puertaInicio").addEventListener("click", ()=>{ location.href = ALCOTIZADOR; });
if(q("#labSalir")) q("#labSalir").addEventListener("click", async ()=>{
  await SB.auth.signOut(); location.href = ALCOTIZADOR;
});
if(q("#labCotizador")) q("#labCotizador").addEventListener("click", ()=>{ location.href = ALCOTIZADOR; });

if(SB) SB.auth.onAuthStateChange(evt=>{ if(evt === "SIGNED_OUT") location.href = ALCOTIZADOR; });
/* Fichas privadas del Lab: Auth y membresías permanecen de consulta. */
window.__labPersonas={
  async lista(){
    const {data,error}=await SB.rpc("staff_usuarios");
    if(error) throw new Error(error.message);
    if(!Array.isArray(data)) throw new Error("La consulta de personas no devolvió una lista válida.");
    return data||[];
  },
  /* SQL 49: accesos del personal (empleados) con su negocio. null = todavía no se corre el SQL 49. */
  async accesos(){
    const {data,error}=await SB.rpc("staff_accesos_personal");
    if(error){ if(/PGRST202|42883/.test(error.code||"")||/staff_accesos_personal/.test(error.message||"")) return null; throw new Error(error.message); }
    return Array.isArray(data)?data:[];
  },
  async guarda(tipo,id,datos,revision){
    const {data,error}=await SB.rpc("staff_guarda_ficha",{p_tipo:tipo,p_id:id,p_datos:datos,p_revision:revision||null});
    if(error) throw new Error(error.message);
    if(!data?.ok) throw new Error("No se guardó la ficha");
    return data;
  },
  async cuenta(id){return (await leeColeccion("cuentas")).find(c=>c.id===id);}
};
arranca();

window.__labPersonalRestaurant={mount:(node,cuenta)=>window.NuvoorPersonalAdmin.mount(node,SB,cuenta)};
