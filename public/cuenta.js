/* ============================================================
   Cuentas, sesión, planes y puente con Supabase.
   Este archivo se carga ANTES del cotizador y le da a la app un
   objeto `window.claude` con la misma forma que usaba dentro de
   Claude, para que el cotizador no tenga que cambiar por dentro:
   guarda en Supabase en vez de en la nube de Claude.
   ============================================================ */
"use strict";

const q = s => document.querySelector(s);
const VERSION_SITIO = window.BUILD || "sin sello";
console.log("Cotizador Nuvoor · versión " + VERSION_SITIO);

/* El arreglo de roles, tal cual viene en sql/03-arreglo-roles.sql, para
   poder ponerlo en el portapapeles sin que nadie busque el archivo. */
const SQL_ARREGLO_ROLES = "-- ============================================================\n--  Arreglo de roles — córrelo si entraste y te quedaste como\n--  \"ventas\" aunque seas el dueño de la cuenta.\n--  Es seguro repetirlo las veces que quieras.\n-- ============================================================\n\n-- ¿Por qué pasa? Si se corrió 01-esquema.sql DESPUÉS de 02-roles.sql,\n-- el disparador de alta volvió a la versión vieja y los usuarios nuevos\n-- nacieron con el rol por defecto, que es 'ventas'.\n\n-- 1. Vuelve a dejar el disparador correcto: quien abre la cuenta es admin.\ncreate or replace function public.al_crear_usuario()\nreturns trigger\nlanguage plpgsql security definer set search_path = public\nas $$\ndeclare nueva uuid;\nbegin\n  insert into public.cuentas (nombre)\n    values (coalesce(new.raw_user_meta_data->>'negocio', 'Mi taller'))\n    returning id into nueva;\n  insert into public.perfiles (id, cuenta_id, nombre, correo, rol)\n    values (new.id, nueva, new.raw_user_meta_data->>'nombre', new.email, 'admin');\n  return new;\nend $$;\n\n-- 2. Toda cuenta que se haya quedado sin administrador: el primero que\n--    entró pasa a serlo.\nupdate public.perfiles p\n   set rol = 'admin'\n where not exists (\n         select 1 from public.perfiles q\n          where q.cuenta_id = p.cuenta_id and q.rol = 'admin')\n   and p.creado = (\n         select min(r.creado) from public.perfiles r\n          where r.cuenta_id = p.cuenta_id);\n\n-- 3. Revisa cómo quedó tu equipo (esto solo muestra, no cambia nada).\nselect c.nombre as cuenta, p.correo, p.rol, p.creado\n  from public.perfiles p\n  join public.cuentas c on c.id = p.cuenta_id\n order by c.nombre, p.creado;\n";

/* La dirección del editor SQL del proyecto, sacada de la misma URL de Supabase */
function urlEditorSQL(){
  const m = String((window.CONFIG && CONFIG.SUPABASE_URL) || "").match(/https:\/\/([a-z0-9-]+)\.supabase\./i);
  return m ? "https://supabase.com/dashboard/project/" + m[1] + "/sql/new" : "https://supabase.com/dashboard";
}

/* Roles que la base todavía no conoce. Pasa cuando se corrió 01-esquema.sql
   después de 02-roles.sql: el dueño se queda con un rol viejo y la base le
   niega cosas aunque la pantalla se las muestre. Se arregla corriendo
   sql/03-arreglo-roles.sql una vez. */
function rolRaro(){
  const r = (PERFIL && PERFIL.rol) || "";
  return !!PERFIL && ["admin","ventas","diseno","produccion"].indexOf(r) < 0;
}

/* ---------- Revisión de la configuración ----------
   La causa número uno de "Failed to fetch" es que config.js se subió
   sin editar, o con la dirección mal escrita. Lo revisamos antes de
   intentar nada, para dar un mensaje que sí diga qué arreglar. */
function revisaConfig(){
  if(!window.CONFIG) return "No se cargó config.js. Revisa que el archivo esté junto a index.html.";
  const u = String(CONFIG.SUPABASE_URL||"").trim(), k = String(CONFIG.SUPABASE_ANON_KEY||"").trim();
  if(!u || u.indexOf("TU-PROYECTO")>=0)
    return "Falta pegar la dirección de tu proyecto de Supabase en config.js (SUPABASE_URL).";
  if(!k || k.indexOf("PEGA-AQUI")>=0)
    return "Falta pegar tu llave pública de Supabase en config.js (SUPABASE_ANON_KEY).";
  if(!/^https:\/\/[a-z0-9-]+\.supabase\.(co|in)$/i.test(u.replace(/\/+$/,"")))
    return "La dirección de Supabase no tiene la forma correcta. Debe verse así: https://abcdefgh.supabase.co (sin diagonal al final). Ahora dice: " + u;
  if(k.length < 100)
    return "La llave de Supabase se ve incompleta: debe ser un texto muy largo. Copia otra vez la llave anon public desde Project Settings → API.";
  return null;
}

/* ---------- ¿Este sitio tiene funciones de servidor? ----------
   El cotizador entero vive entre el navegador y Supabase, así que corre en
   cualquier lado. Pero tres cosas necesitan un servidor que guarde la llave
   de servicio en secreto: crear el cobro en Mercado Pago, recibir el aviso
   de pago, y dar de alta a alguien del equipo.

   Esas tres viven en Supabase, al lado de la base, como funciones de
   borde. Antes vivían en Netlify y eso ataba el cotizador a un plan que
   daba veinte publicaciones al mes: el 23 de octubre de 2026 se acabaron
   y las suscripciones se quedaron sin servidor. Desde que están en
   Supabase da igual de dónde se sirva la página —GitHub Pages, Netlify o
   una carpeta en tu máquina—: siempre llama al mismo lugar.

   La dirección sale de la misma que ya está en config.js, así que no hay
   un dato más que mantener. Si las funciones todavía no se han subido,
   abajo se detecta y se dice con todas sus letras en vez de tronar. */
const FUNCIONES = String((window.CONFIG && CONFIG.SUPABASE_URL) || "")
  .trim().replace(/\/+$/, "") + "/functions/v1/";
const SIN_SERVIDOR = "SIN_SERVIDOR";

/* Preguntar de antemano "¿hay servidor?" sale mal: cada hosting contesta
   distinto a una petición a la nada (404, 405, 501, una página de error).
   Así que no adivinamos: hacemos la llamada de verdad y miramos QUÉ
   contestó. Una función siempre contesta JSON; un sitio de puros archivos
   contesta su página de error en HTML. Eso no falla en ningún lado. */
async function leeJson(r){
  const tipo = (r.headers.get("content-type") || "").toLowerCase();
  if(tipo.indexOf("json") < 0){
    const e = new Error(SIN_SERVIDOR); e.code = SIN_SERVIDOR; throw e;
  }
  let d;
  try{ d = await r.json(); }
  catch(err){ const e = new Error(SIN_SERVIDOR); e.code = SIN_SERVIDOR; throw e; }
  /* Supabase contesta en JSON aunque la función no exista todavía, así que
     el truco del content-type no alcanza: un "no encontrada" también es
     "no hay servidor", y se avisa igual de claro. */
  if(r.status === 404 && /not found|no encontrad/i.test(String((d && (d.message || d.msg)) || ""))){
    const e = new Error(SIN_SERVIDOR); e.code = SIN_SERVIDOR; throw e;
  }
  return d;
}

const PROBLEMA_CONFIG = revisaConfig();
const URL_SB = String((window.CONFIG && CONFIG.SUPABASE_URL) || "").trim().replace(/\/+$/,"");
const SB = PROBLEMA_CONFIG ? null : window.supabase.createClient(URL_SB, CONFIG.SUPABASE_ANON_KEY);
let SESION = null, CUENTA = null, PERFIL = null;
let EMPRESAS = [];      // todas las empresas a las que pertenece este correo
let SOY_STAFF = false;  // ¿es alguien de Nuvoor? lo decide la base, no la pantalla

/* Prueba directa contra Supabase: dice si el problema es la dirección,
   la llave, o si todo está bien y el error viene de otro lado. */
async function pruebaConexion(){
  if(PROBLEMA_CONFIG) return {ok:false, msg:PROBLEMA_CONFIG};
  try{
    const r = await fetch(URL_SB + "/auth/v1/settings", {headers:{apikey: CONFIG.SUPABASE_ANON_KEY}});
    if(r.status === 200) return {ok:true, msg:"Conexión correcta con Supabase. Si aun así no puedes entrar, revisa Authentication → Providers → Email en tu proyecto."};
    if(r.status === 401 || r.status === 403)
      return {ok:false, msg:"Supabase contesta, pero rechaza la llave. Vuelve a copiar la llave anon public desde Project Settings → API."};
    return {ok:false, msg:"Supabase contestó con el código "+r.status+". Revisa que el proyecto no esté pausado."};
  }catch(e){
    return {ok:false, msg:"No se pudo contactar a "+URL_SB+". Puede ser que la dirección esté mal escrita, que el proyecto de Supabase esté pausado, o que una extensión del navegador esté bloqueando la conexión."};
  }
}
const plan = () => (CUENTA && CUENTA.plan) || "prueba";
const vigente = () => !!(CUENTA && CUENTA.plan !== "ninguno" &&
  CUENTA.estado === "activa" && new Date(CUENTA.vence) > new Date());
window.__estadoLicenciaNuvoor=()=>({cargada:!!CUENTA,cuenta:CUENTA?CUENTA.id:null,suspendida:!!CUENTA&&!vigente()});
/* 1 dic 2026 · El asistente de Imprenta toma de aquí el nombre que se escribió al crear la cuenta. */
window.__nombreCuentaNuvoor=()=>CUENTA&&CUENTA.nombre||"";
window.__personalSesionImprenta=()=>CUENTA&&SESION ? {cuenta:CUENTA.id,usuario:SESION.user.id,cliente:SB,admin:rol()==='admin'} : null;
function exigeEscrituraNuvoor(){
  if(!CUENTA||!vigente())throw {code:"vencida",message:"Tu plan está suspendido. Actualiza tu pago para guardar cambios."};
}

/* Los planes van en escalera: lo que abre uno sigue abierto en los de
   arriba. La prueba abre todo para que el cliente vea qué está comprando.
     1 Básico · 2 Maker · 3 Pro                                          */
/* 'ninguno' es la cuenta recién creada sin código: existe, entra y mira,
   pero no guarda nada hasta contratar. 'prueba' queda por compatibilidad
   con las cuentas viejas. */
const NIVEL = {ninguno:0, basico:1, maker:2, pro:3, prueba:3};
const PLANES_NUVOOR = {
  basico:{nombre:"Imprenta · Básico", mensual:199, anual:1990, para:"Cotiza e imprime sin complicaciones.", incluye:["1 usuario","Cotizaciones e impresión"]},
  maker:{nombre:"Imprenta · Maker", mensual:449, anual:4490, para:"Más herramientas para el trabajo diario.", incluye:["Hasta 3 usuarios","Compras e inventario"]},
  pro:{nombre:"Imprenta · Pro", mensual:899, anual:8990, para:"Control completo y hasta 4 sucursales.", incluye:["Usuarios sin límite","Caja, reportes y sucursales"]}
};
const nivelPlan = () => NIVEL[plan()] || 0;
const esPro   = () => vigente() && nivelPlan() >= 3;   // caja, ventas, utilidad
const esMaker = () => vigente() && nivelPlan() >= 2;   // compras, inventario, equipo
const sinPlan = () => plan() === "ninguno";
const esPrueba = () => !!(CUENTA && CUENTA.es_prueba) || plan() === "prueba";
const nombrePlan = () => {
  if(sinPlan()) return "Sin plan";
  const p = PLANES_NUVOOR[plan()];
  if(plan()==="maker" && CUENTA && ["restaurant","tiendita","store"].includes(CUENTA.producto)) return "Multiempresa · hasta 4 sucursales";
  return p ? p.nombre : plan() === "prueba" ? "Prueba" : plan();
};
const TOPE_USUARIOS = {basico:1, maker:3, pro:0, prueba:0};   // 0 = sin límite

/* ---------- Puente: almacén de documentos ---------- */
const TABLA = "documentos";
function partes(path){ const p = path.split("/"); return {col:p[0], id:p.slice(1).join("_")}; }

/* ---------- lo que cada puesto guarda por su propia puerta (27 dic 2026 · SQL 120) ----------
   La base sólo deja al administrador escribir ventas, caja y catálogo. Para los demás hay funciones
   que reciben lo suyo y nada más. Aquí se pregunta si ya están puestas: si no, todo sigue como antes y
   la app avisa que ese puesto no puede guardar. Se vuelve a preguntar cada pocos minutos, para que un
   aparato abierto las tome sin recargar. */
let ACCESO120 = null;
const sinFuncion = e => !!e && (e.code === "PGRST202" || e.code === "42883" || /could not find the function|does not exist/i.test(e.message||""));
async function llama120(f, args){
  const {data,error} = await SB.rpc(f, Object.assign({p_cuenta:CUENTA.id}, args));
  if(error){ if(sinFuncion(error)) ACCESO120 = null; throw traduce(error); }
  return data || {};
}
async function acceso120(){
  if(!CUENTA || !PERFIL || rol() === "admin") return null;
  const de = CUENTA.id + "|" + rol();
  if(ACCESO120 && ACCESO120.de === de && Date.now() - ACCESO120.cuando < (ACCESO120.v ? 600000 : 180000)) return ACCESO120.v;
  const {data,error} = await SB.rpc("nuvoor_imprenta_acceso", {p_cuenta:CUENTA.id});
  if(error && !sinFuncion(error)){ if(ACCESO120 && ACCESO120.de === de) return ACCESO120.v; throw traduce(error); }
  ACCESO120 = {de, cuando:Date.now(), v: error ? null : data || null};
  return ACCESO120.v;
}
window.__acceso120 = () => ACCESO120 && CUENTA && ACCESO120.de === CUENTA.id + "|" + rol() ? ACCESO120.v : null;
window.__preguntaAcceso120 = () => acceso120().catch(()=>null);
/* La lista del equipo (con sus claves) sólo la lee el administrador, así que quien entraba con su correo
   trabajaba como «Administrador»: con ese nombre salían sus ventas y sus notas, sin comisión. Aquí se busca
   quién es con la función del SQL 46, que no trae claves. */
window.__personaNube = async () => {
  if(!CUENTA || !SESION || rol() === "admin") return null;
  let l = [];
  try{ const {data,error} = await SB.rpc("nuvoor_imprenta_equipo", {p_cuenta:CUENTA.id}); if(!error && Array.isArray(data)) l = data.filter(u=>u && u.activo !== false && u.rol === rol()); }catch(_){}
  const llano = t => String(t||"").trim().toLocaleLowerCase("es-MX").normalize("NFD").replace(/[\u0300-\u036f]/g,"");
  const mio = llano(PERFIL && PERFIL.nombre), porNombre = mio ? l.filter(u=>llano(u.nombre) === mio) : [];
  const u = l.find(u=>u.id === SESION.user.id) || (porNombre.length === 1 ? porNombre[0] : l.length === 1 && !mio ? l[0] : null);
  const r = {id: u ? u.id : SESION.user.id, nombre: (u && u.nombre) || (PERFIL && PERFIL.nombre) || ROLES_NOMBRE[rol()], rol: rol(), activo:true};
  if(u) ["veCostos","cotiza","comision"].forEach(k=>{ if(u[k] !== undefined && u[k] !== null) r[k] = u[k]; });
  return r;
};
window.__folioFactura120 = async () => (await llama120("nuvoor_imprenta_folio_factura", {})).folio;
/* Ventas y caja de un vendedor. Cada método pasa por la función de la base; sin ella, por donde siempre. */
function refVendedor(col, id, base){
  const puerta = async () => { const a = await acceso120(); return !!(a && a.ventas); };
  const guarda = async (cuerpo, nueva) => col === "ventas"
    ? llama120("nuvoor_imprenta_venta_guarda", {p_folio:id, p_venta:cuerpo.venta, p_nueva:!!nueva})
    : llama120("nuvoor_imprenta_caja_agrega", {p_fecha:id, p_caja:{cobros:(cuerpo.caja||{}).cobros||[], movs:(cuerpo.caja||{}).movs||[]}});
  return Object.assign({}, base, {
    async get(){
      let a; try{ a = await puerta(); }catch(e){ if(col === "caja") throw e; return {exists:false, error:e, version:null, data:()=>undefined}; }
      if(!a) return base.get();
      try{
        const r = col === "ventas" ? await llama120("nuvoor_imprenta_ventas", {p_folio:id}) : await llama120("nuvoor_imprenta_caja", {p_fecha:id});
        const d = col === "ventas" ? r.venta && {venta:r.venta} : r.caja && {caja:r.caja};
        return {exists:!!d, error:null, version:null, data:()=>d || undefined};
      }catch(e){ if(col === "caja") throw e; return {exists:false, error:e, version:null, data:()=>undefined}; }
    },
    async set(cuerpo){ if(!await puerta()) return base.set(cuerpo); exigeEscrituraNuvoor(); await guarda(cuerpo, false); },
    async crea(cuerpo){
      if(!await puerta()) return base.crea(cuerpo);
      exigeEscrituraNuvoor();
      const r = await guarda(cuerpo, true);
      return r.existe ? {existe:true} : {ok:true, folio:r.folio};
    }
  });
}
/* Un pedido lo tocan varios puestos a la vez, y la base no deja que uno cambie lo del otro. Quien no es
   administrador sube sólo lo que cambió sobre lo que hay ahora en la nube: si no, bastaba que otro puesto
   hubiera guardado después para que la base rechazara todo. */
const VISTO_COT = new WeakMap(), VISTO_FOLIO = new Map();
function apuntaVisto(id, cot, siFalta){
  if(!cot || typeof cot !== "object") return;      /* 1 ene 2027: también el administrador, que suele traer la app abierta en la laptop y en el teléfono */
  const t = JSON.stringify(cot); VISTO_COT.set(cot, t);
  if(!siFalta || !VISTO_FOLIO.has(id)) VISTO_FOLIO.set(id, t);
}
window.__apuntaBase = (cot, antes) => { if(cot && antes) VISTO_COT.set(cot, antes); };      /* con qué se abrió para editarla */
window.__apuntaVisto = cot => { if(cot && cot.folio) apuntaVisto(cot.folio, cot); };      /* la vista nueva relee el pedido antes de cada paso */
async function guardaPedidoDePuesto(id, cuerpo, base){
  const N = window.NuvoorConfigNube, visto = VISTO_COT.get(cuerpo.cot) || VISTO_FOLIO.get(id);
  if(!N || !visto || !cuerpo.cot){ await base.set(cuerpo); apuntaVisto(id, cuerpo.cot); return; }
  const antes = JSON.parse(visto);
  for(let i = 0; ; i++){
    const r = await base.get(); if(r.error) throw traduce(r.error);
    const nube = r.exists ? (r.data()||{}).cot : null;
    const sube = nube ? N.mezcla(antes, JSON.parse(JSON.stringify(cuerpo.cot)), nube) : cuerpo.cot;
    const s = await base.guarda(Object.assign({}, cuerpo, {cot:sube}), nube && r.version && i < 3 ? r.version : null);
    if(s && s.conflicto) continue;
    if(sube !== cuerpo.cot) N.aplicaEnSitio(cuerpo.cot, sube);
    apuntaVisto(id, cuerpo.cot);
    return;
  }
}
/* Lo último que la nube tenía de ese pedido, para regresar la pantalla si algo no se pudo guardar. */
window.__cotVista = cot => { const t = cot && (VISTO_COT.get(cot) || VISTO_FOLIO.get(cot.folio)); return t ? JSON.parse(t) : null; };

function refDoc(path){
  const {col,id} = partes(path), r = refBase(path);
  if(rol() === "admin" && col !== "cotizaciones") return r;
  if(rol() === "ventas" && (col === "ventas" || col === "caja")) return refVendedor(col, id, r);
  if(col === "cotizaciones") return Object.assign({}, r, {
    set: cuerpo => { exigeEscrituraNuvoor(); return guardaPedidoDePuesto(id, cuerpo, r); },
    async crea(cuerpo){ const x = await r.crea(cuerpo); if(!x.existe) apuntaVisto(id, cuerpo.cot); return x; }
  });
  if(path === "config/catalogo") return Object.assign({}, r, {
    /* config-nube.js: existencias, vales y requisiciones de quien no es administrador. */
    async guardaParte(parte, version){ return llama120("nuvoor_imprenta_catalogo_guarda", {p_version:version, p_parte:parte}); }
  });
  return r;
}
function refBase(path){
  const {col,id} = partes(path);
  return {
    id,
    path,
    async get(){
      const {data,error} = await SB.from(TABLA).select("cuerpo,actualizado")
        .eq("cuenta_id",CUENTA.id).eq("coleccion",col).eq("doc_id",id).maybeSingle();
      if(error&&col==="caja")throw traduce(error);
      /* `error` va aparte: quien carga el negocio necesita distinguir «no existe» de «no se pudo leer».
         `version` (5 dic 2026): cuándo se guardó por última vez, para no pisar lo de otro aparato. */
      return {exists: !!data, error: error||null, version: data ? data.actualizado || null : null, data: () => data ? data.cuerpo : undefined};
    },
    /* Sólo la fecha del último guardado: es una consulta mínima para saber si hay algo nuevo. */
    async version(){
      const {data,error} = await SB.from(TABLA).select("actualizado")
        .eq("cuenta_id",CUENTA.id).eq("coleccion",col).eq("doc_id",id).maybeSingle();
      return {error: error||null, version: data ? data.actualizado || null : null};
    },
    /* Igual que set(), pero regresa la versión que quedó guardada. Lo usan el catálogo y los ajustes.
       Con `siVersion` sólo escribe si nadie guardó desde esa versión; si alguien sí, regresa {conflicto:true}. */
    async guarda(cuerpo, siVersion){
      exigeEscrituraNuvoor();
      if(siVersion){
        const cambia = {cuerpo}; if(cuerpo.total != null) cambia.total = cuerpo.total; if(cuerpo.fecha) cambia.fecha = cuerpo.fecha;
        const {data,error} = await SB.from(TABLA).update(cambia)
          .eq("cuenta_id",CUENTA.id).eq("coleccion",col).eq("doc_id",id).eq("actualizado",siVersion).select("actualizado");
        if(error) throw traduce(error);
        const r = Array.isArray(data) ? data[0] : data;
        return r ? {version: r.actualizado || null} : {conflicto: true};
      }
      const fila = {cuenta_id:CUENTA.id, coleccion:col, doc_id:id, cuerpo,
                    fecha: cuerpo.fecha || null, total: cuerpo.total != null ? cuerpo.total : null};
      const {data,error} = await SB.from(TABLA).upsert(fila, {onConflict:"cuenta_id,coleccion,doc_id"}).select("actualizado");
      if(error) throw traduce(error);
      const r = Array.isArray(data) ? data[0] : data;
      return {version: r && r.actualizado || null};
    },
    async set(cuerpo){
      if(col!=="soporte")exigeEscrituraNuvoor();
      const fila = {cuenta_id:CUENTA.id, coleccion:col, doc_id:id, cuerpo,
                    fecha: cuerpo.fecha || (cuerpo.cot && cuerpo.cot.fecha) || (cuerpo.venta && cuerpo.venta.fecha) || null,
                    total: cuerpo.total != null ? cuerpo.total : null};
      const {error} = await SB.from(TABLA).upsert(fila, {onConflict:"cuenta_id,coleccion,doc_id"});
      if(error) throw traduce(error);
    },
    /* 26 dic 2026 · Crea sin encimar: si ese folio ya existe regresa {existe:true} y no toca lo que había. */
    async crea(cuerpo){
      exigeEscrituraNuvoor();
      const fila = {cuenta_id:CUENTA.id, coleccion:col, doc_id:id, cuerpo,
                    fecha: cuerpo.fecha || null, total: cuerpo.total != null ? cuerpo.total : null};
      const {error} = await SB.from(TABLA).insert(fila);
      if(error && error.code === "23505") return {existe:true};
      if(error) throw traduce(error);
      return {ok:true};
    },
    async delete(){
      if(col!=="soporte")exigeEscrituraNuvoor();
      await SB.from(TABLA).delete().eq("cuenta_id",CUENTA.id).eq("coleccion",col).eq("doc_id",id);
    }
  };
}
function refCol(col){
  const estado = {orden:null, dir:"asc", tope:500};
  const api = {
    doc: id => refDoc(col+"/"+id),
    orderBy(campo, dir){ estado.orden = campo; estado.dir = dir||"asc"; return api; },
    limit(n){ estado.tope = n; return api; },
    async get(){
      if(rol() === "ventas" && (col === "ventas" || col === "caja")){
        let a; try{ a = await acceso120(); }catch(e){ return {docs:[], error:e}; }
        if(a && a.ventas) try{
          if(col === "ventas"){ const r = await llama120("nuvoor_imprenta_ventas", {}); return {docs:(r.ventas||[]).map(v=>({data:()=>({venta:v})})), folios:r.folios||[], error:null}; }
          const r = await llama120("nuvoor_imprenta_caja", {p_fecha: typeof hoyISO === "function" ? hoyISO() : new Date().toISOString().slice(0,10)});
          return {docs: r.caja ? [{data:()=>({caja:r.caja})}] : [], error:null};
        }catch(e){ return {docs:[], error:e}; }
      }
      let c = SB.from(TABLA).select("cuerpo").eq("cuenta_id",CUENTA.id).eq("coleccion",col);
      if(estado.orden) c = c.order(estado.orden === "fecha" ? "fecha" : "actualizado", {ascending: estado.dir === "asc"});
      c = c.limit(estado.tope);
      const {data,error} = await c;
      if(col === "cotizaciones") (data||[]).forEach(r=>{ const k = r.cuerpo && r.cuerpo.cot; if(k) apuntaVisto(k.folio, k, true); });
      return {docs: (data||[]).map(r => ({data: () => r.cuerpo})), error: error||null};
    }
  };
  return api;
}
const PUENTE_DB = {doc: refDoc, collection: refCol};

/* Ventas → Tablero (SQL 80): sumas de tres años del lado del servidor. Sin el SQL 80 regresa null y la app usa lo cargado. */
window.__ventasTablero={
  async resumen(anio){
    if(!SESION||!CUENTA)return null;
    const cuenta=CUENTA.id;
    const {data,error}=await SB.rpc("nuvoor_ventas_tablero",{p_cuenta:cuenta,p_anio:anio});
    if(error){ if(/PGRST202|Could not find the function|42883/i.test(String(error.message||"")+String(error.code||"")))return null; throw traduce(error); }
    if(!CUENTA||CUENTA.id!==cuenta)return null;
    return data;
  }
};

/* La búsqueda no depende de las primeras 500 fichas cargadas al abrir la app. */
window.__directorioClientes={
  async buscar(texto,pagina,cuenta){
    if(!SESION||!CUENTA||CUENTA.id!==cuenta)throw new Error("Cambió la cuenta. Vuelve a abrir el directorio.");
    const {data,error}=await SB.rpc("buscar_clientes_nuvoor",{p_cuenta:cuenta,p_busqueda:String(texto||""),p_pagina:pagina});
    if(error)throw traduce(error);
    if(!CUENTA||CUENTA.id!==cuenta)throw new Error("Cambió la cuenta. Vuelve a abrir el directorio.");
    return data;
  },
  async obtener(id,cuenta){
    if(!SESION||!CUENTA||CUENTA.id!==cuenta)throw new Error("Cambió la cuenta. Vuelve a elegir al cliente.");
    const {data,error}=await SB.from(TABLA).select("cuerpo").eq("cuenta_id",cuenta).eq("coleccion","clientes").eq("doc_id",id).maybeSingle();
    if(error)throw traduce(error);
    if(!CUENTA||CUENTA.id!==cuenta)throw new Error("Cambió la cuenta. Vuelve a elegir al cliente.");
    const c=data?.cuerpo?.cliente;
    if(!c)throw new Error("Esta ficha ya no está disponible. Actualiza la búsqueda.");
    if(c.id&&c.id!==id)throw new Error("La ficha tiene un identificador distinto. Revísala en Clientes.");
    return {...c,id};
  }
};

/* ---------- Puente: archivos ---------- */
const PUENTE_ASSETS = {
  async upload(file){
    exigeEscrituraNuvoor();
    const ext = (file.name.split(".").pop() || "bin").toLowerCase();
    const ruta = CUENTA.id + "/" + Date.now() + "-" + Math.random().toString(36).slice(2,8) + "." + ext;
    const {error} = await SB.storage.from("disenos").upload(ruta, file, {contentType:file.type||undefined, upsert:false});
    if(error) throw {code:"upload", message:error.message};
    const {data} = await SB.storage.from("disenos").createSignedUrl(ruta, 60*60*24*365);
    return {id: ruta, url: (data && data.signedUrl) || "", contentType: file.type, sizeBytes: file.size};
  },
  /* Vuelve a firmar una ruta que ya esta guardada. Una URL firmada vence;
     la ruta no. Por eso lo que se guarda es la ruta y la URL se pide otra
     vez cada que se abre la app. */
  async url(ref){
    if(!ref) return "";
    try{
      const {data} = await SB.storage.from("disenos").createSignedUrl(ref, 60*60*24*7);
      return (data && data.signedUrl) || "";
    }catch(e){ return ""; }
  },
  /* Varias de un golpe: una cuenta con cien articulos no puede hacer cien
     viajes al servidor uno por uno. */
  async urls(refs){
    const limpias = (refs||[]).filter(Boolean);
    if(!limpias.length) return {};
    try{
      const {data} = await SB.storage.from("disenos").createSignedUrls(limpias, 60*60*24*7);
      const m = {};
      (data||[]).forEach(x=>{ if(x && x.path && x.signedUrl) m[x.path] = x.signedUrl; });
      return m;
    }catch(e){ return {}; }
  },
  async list(){ return {assets:[], usage:{}}; },
  /* Cuánto lugar queda para archivos, en bytes. Con el SQL 122 lo dice la base, contando lo de todos; sin él
     se suma sólo la carpeta de este negocio, con un tope menor. */
  async espacio(){
    if(!CUENTA) return null;
    const r = await SB.rpc("nuvoor_espacio_archivos");
    if(!r.error && r.data && isFinite(r.data.queda)) return {queda:+r.data.queda, usado:+r.data.usado || 0};
    let usado = 0;
    for(let i = 0; i < 20; i++){
      const {data, error} = await SB.storage.from("disenos").list(CUENTA.id, {limit:1000, offset:i*1000});
      if(error) return null;
      (data||[]).forEach(x=>{ usado += +((x.metadata||{}).size) || 0; });
      if(!data || data.length < 1000) break;
    }
    return {queda: Math.max(0, 200*1048576 - usado), usado};
  },
  async delete(id){ exigeEscrituraNuvoor(); await SB.storage.from("disenos").remove([id]); }
};

function traduce(error){
  const m = (error && error.message) || "";
  if(m.indexOf("SIN_PLAN")>=0)           return {code:"sinplan", message:"Tu cuenta todavía no tiene plan"};
  if(m.indexOf("SUSCRIPCION_VENCIDA")>=0) return {code:"vencida", message:"Tu suscripción venció"};
  if(m.indexOf("FUNCION_PRO")>=0)        return {code:"pro",     message:"La caja y el registro de ventas son del plan Pro"};
  if(m.indexOf("FUNCION_MAKER")>=0)      return {code:"pro",     message:"Compras e inventario son del plan Maker en adelante"};
  if(m.indexOf("LIMITE_COTIZACIONES")>=0)return {code:"limite",  message:"Llegaste al límite de cotizaciones de tu plan"};
  if(m.indexOf("LIMITE_CLIENTES")>=0)   return {code:"limite",  message:"Llegaste al límite de clientes de tu plan"};
  if(m.indexOf("LIMITE_USUARIOS")>=0)   return {code:"limite",  message:"Llegaste al límite de usuarios de tu plan"};
  if(m.indexOf("PRODUCCION_SOLO_ESTATUS")>=0) return {code:"rol", message:"Producción solo puede mover el estatus, la bitácora y el checklist"};
  if(m.indexOf("VENTAS_NO_TOCA_PRODUCCION")>=0) return {code:"rol", message:"Ventas solo puede consultar la producción"};
  if(m.indexOf("VENTAS_PEDIDO_EMPEZADO")>=0) return {code:"rol", message:"El taller ya empezó este pedido: ya no se puede cancelar"};
  if(m.indexOf("CANCELA_CON_AUTORIZACION")>=0) return {code:"rol", message:"Un pedido confirmado sólo se cancela con autorización. Recarga la página y usa «Cancelar pedido»"};
  if(m.indexOf("PEDIDO_CANCELADO")>=0) return {code:"rol", message:"Este pedido está cancelado: ya no se puede cambiar"};
  if(m.indexOf("PEDIDO_NO_SE_BORRA")>=0) return {code:"rol", message:"Un pedido con folio no se borra: se cancela y se queda guardado"};
  if(m.indexOf("DISENO_SOLO_ARCHIVOS")>=0) return {code:"rol", message:"Diseño solo puede cambiar los archivos y dejar notas"};
  if(error && error.code === "42501") return {code:"42501", message:m || "Tu puesto no tiene permiso para guardar esto"};
  return {code:"error", message:m};
}

/* El cotizador pide sus servicios por aquí */
/* Descargas: en el sitio propio basta con un enlace normal. */
const PUENTE_DOWNLOADS = {
  async save({filename, data}){
    exigeEscrituraNuvoor();
    const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data]));
    const a = document.createElement("a"); a.href = url; a.download = filename || "archivo";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(url), 4000);
  }
};
window.claude = { use: async nombre =>
  nombre === "db" ? PUENTE_DB :
  nombre === "assets" ? PUENTE_ASSETS :
  nombre === "downloads" ? PUENTE_DOWNLOADS : null };


/* ---------- Permisos por rol ----------
   admin      : todo
   ventas     : cotizar, cotizaciones, clientes, catálogo, compras, ver producción
   diseno     : archivos de diseño y el tablero de órdenes
   produccion : el tablero de órdenes y la recepción de material              */
const ROLES_NOMBRE = {admin:"Administrador", ventas:"Ventas", diseno:"Diseño", produccion:"Producción"};
/* Nombres viejos que quedaron en bases ya instaladas: quien abrió la cuenta
   es su administrador, se llame como se llame en la tabla. */
const ALIAS_ROL = {dueno:"admin", owner:"admin", propietario:"admin", miembro:"ventas"};
const rolCrudo = () => (PERFIL && PERFIL.rol) || "";
const escTxt = t => String(t==null?"":t).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
function rol(){
  const r = ALIAS_ROL[rolCrudo()] || rolCrudo();
  return ROLES_NOMBRE[r] ? r : "admin";     // rol desconocido o sin perfil: no le escondemos nada
}
/* ESTA lista manda sobre la del cotizador. El cotizador reparte pestañas
   por rol, pero aquí se esconden las que la cuenta no trae, y una pestaña
   que no esté en esta tabla NO SE VE, aunque el cotizador la tenga.
   Fue justo lo que pasó con Asistencia, Nómina y Vales: estaban hechas y
   publicadas, y seguían invisibles porque nadie las dio de alta aquí.
   Si se agrega una sección nueva al cotizador, se agrega aquí también. */
const PERMISOS = {
  admin:      ["inicio","cot","mos","sav","pro","dis","cli","arc","caj","ven","cat","calc","inv","com","val","asi","nom","set"],
  /* Ventas no entra al catálogo: ahí viven los costos y las existencias, y
     tocarlos sin querer le cambia el precio a todas las cotizaciones. */
  ventas:     ["inicio","cot","mos","sav","pro","dis","cli","arc","com","val","asi"],
  diseno:     ["inicio","dis","pro","val","asi"],
  /* El taller sí ve el inventario, pero el suyo: existencias sin un peso. */
  produccion: ["inicio","pro","inv","com","val","asi"]
};
/* Secciones que no vienen en el plan Básico */
/* "costos" tampoco es una pestaña: es el control de quién del equipo ve los
   costos de producción. En Básico todo el equipo los ve, como siempre; desde
   Pro el administrador puede esconderlos. Se vende la privacidad, no se
   quita algo que ya tenían. */
const SOLO_PRO   = ["caj","ven","costos"];
/* "fac" no es una pestaña: es el bloque de datos fiscales y facturación
   que vive dentro de Ajustes. Se cuela en la misma lista porque el
   cotizador pregunta por el mismo lugar, y así hay UNA sola tabla de
   qué incluye cada plan en lugar de dos que se desincronizan. */
const SOLO_MAKER = ["com", "inv", "fac"];
function enElPlan(t){
  /* Quien nunca contrató no entra a trabajar. Antes esto dejaba pasar todo
     lo que no fuera Caja, Ventas o Compras, con la idea de que viera cómo
     funciona; el resultado real era que podía cotizar gratis para siempre
     y, peor, "confirmar pedidos" que le daban folio y no se guardaban en
     ningún lado. Prefiero una puerta cerrada y honesta que un recorrido
     que termina en un documento que no existe.

     Ojo con la diferencia: esto es para el que NUNCA tuvo plan. A quien
     se le venció conserva la consulta de lo suyo; sus acciones quedan
     suspendidas y la base también valida las escrituras. Quitarle la vista a quien ya pagó
     sería castigarlo por atrasarse un día. */
  if(sinPlan()) return false;
  // Conservar la consulta del plan contratado; las acciones vencidas se suspenden.
  if(SOLO_PRO.indexOf(t) >= 0)   return nivelPlan() >= 3;
  if(SOLO_MAKER.indexOf(t) >= 0) return nivelPlan() >= 2;
  return true;
}
function puede(seccion){
  return (PERMISOS[rol()] || PERMISOS.admin).indexOf(seccion) >= 0 && enElPlan(seccion);
}

/* ---------- el carrusel de anuncios ----------
   Los anuncios no son de ningún taller: son del Lab y los ve todo el mundo.
   La base ya filtra por vigencia y por "activo", así que aquí no hace falta
   repetir esa lógica: lo que llegue es lo que está al aire.

   Si algo falla —sin red, tabla todavía sin crear— se devuelve una lista
   vacía a propósito. Un anuncio que no carga no tiene por qué romperle el
   día a quien está cotizando. */
window.__anuncios = async function(){
  if(!SB) return [];
  try{
    const {data, error} = await SB.from("anuncios")
      .select("id,titulo,imagen,enlace,alt,lugar,interna,giros,estados")
      .order("orden", {ascending:true}).order("id", {ascending:true});
    if(error) return [];
    return data || [];
  }catch(e){ return []; }
};
/* ---------- los tips del tablero ----------
   Igual que los anuncios: son del Lab y los lee todo el mundo. La base ya
   filtra los apagados.

   Si algo falla —sin red, tabla todavía sin crear— se devuelve lista vacía
   a propósito: el cotizador trae doce tips de fábrica y usa esos. */
window.__tips = async function(){
  if(!SB) return [];
  try{
    const {data, error} = await SB.from("tips")
      .select("id,titulo,texto,rol,orden")
      .order("orden", {ascending:true}).order("id", {ascending:true});
    if(error) return [];
    return data || [];
  }catch(e){ return []; }
};

/* Contar es lo ÚNICO que el navegador puede hacerle a un anuncio: del otro
   lado hay una función que sólo sabe sumar de uno en uno.

   El .then() de abajo NO es adorno. Las consultas de Supabase son perezosas:
   arman la petición y no la mandan hasta que alguien pide el resultado —el
   fetch vive dentro de then()—. Sin él, esta llamada se construía y se iba a
   la basura, y por eso el Lab enseñaba 0 vistas y 0 clics aunque la gente sí
   estuviera viendo y picando los anuncios.

   Se encadena en vez de esperarse porque a quien está cotizando no le importa
   si el contador subió: que no se note, pero que llegue. Y si falla —sin red,
   función todavía sin crear— se traga el error a propósito. */
window.__anuncioMarca = function(id, tipo){
  if(!SB || !id) return;
  try{
    const evento=crypto.randomUUID();
    SB.rpc("anuncio_registra", {p_id:id,p_tipo:tipo,p_cuenta:CUENTA?.id||null,p_evento:evento}).then(
      r => { if(r && r.error) console.warn("No se pudo contar el anuncio", id, r.error.message); },
      e => { console.warn("No se pudo contar el anuncio", id, e && e.message); }
    );
  }catch(e){}
};

/* El cotizador reparte sus pestañas por rol y no sabe de planes. Le
   dejamos esta puerta para que pregunte antes de mostrar una sección que
   la suscripción no incluye. */
window.__enElPlan = enElPlan;

/* El cotizador pregunta por aquí qué rol tiene quien está adentro, y con eso
   decide quién autoriza una requisición, quién ve la caja y todo lo demás.
   Va el rol YA normalizado: si la base todavía dice "dueno", aquí sale
   "admin". Si devolviéramos el texto crudo, el cotizador no reconocería el
   rol y le negaría al dueño hasta autorizar sus propias compras. */
window.__rolServidor = () => PERFIL ? rol() : null;
function aplicaPermisos(){
  const permitidas = (PERMISOS[rol()] || PERMISOS.admin).filter(enElPlan);
  document.querySelectorAll('#tabs [data-tab]').forEach(b=>{
    b.hidden = permitidas.indexOf(b.dataset.tab) < 0;
  });
  // Si está parado en una sección que ya no le toca, lo mandamos a la primera suya.
  const actual = document.querySelector('#tabs [data-tab][aria-selected="true"]');
  if(!actual || actual.hidden){
    const primera = document.querySelector('#tabs [data-tab]:not([hidden])');
    if(primera) primera.click();
  }
  // Ventas no edita precios del catálogo; producción no ve dinero.
  document.body.classList.toggle("rol-ventas", rol()==="ventas");
  document.body.classList.toggle("rol-diseno", rol()==="diseno");
  document.body.classList.toggle("rol-produccion", rol()==="produccion");
  window.__aplicaPerfilPersonal?.();
  /* Sin acceso a Ajustes no tiene sentido ofrecerlos: un menú que enseña
     puertas cerradas hace perder el tiempo. */
  const hayAjustes = permitidas.indexOf("set") >= 0;
  const bAj = q("#btnAjustes"); if(bAj) bAj.hidden = !hayAjustes;

  const chip = q("#cuentaRol");
  if(chip){
    chip.textContent = (ROLES_NOMBRE[rol()] || "Sin rol asignado") + (rolRaro() ? " ⚠" : "");
    chip.title = rolRaro()
      ? 'Tu perfil dice "' + rolCrudo() + '", que no es un rol válido. Corre sql/03-arreglo-roles.sql en Supabase. · Versión ' + VERSION_SITIO
      : "Versión " + VERSION_SITIO;
  }
}

/* ---------- Equipo ---------- */
async function cargaEquipo(){
  if(!SB) return [];
  const {data} = await SB.from("mi_equipo").select("*").order("creado");
  return data || [];
}
async function renderEquipo(){
  const caja = q("#equipoCaja"); if(!caja) return;
  const manda = rol() === "admin";                 // quién puede cambiar roles y dar de baja
  const gente = await cargaEquipo();
  const alta = q("#equipoAlta");
  if(alta) alta.hidden = !manda;                   // el formulario de alta sí es solo del admin

  caja.innerHTML = (gente || []).map(u=>{
    const yo = u.id === SESION.user.id;
    const nombre = u.nombre || u.correo || "Sin nombre";
    const selector = manda
      ? '<select data-rol="'+u.id+'" style="width:auto"'+(yo?" disabled":"")+'>'+
          Object.keys(ROLES_NOMBRE).map(r=>'<option value="'+r+'"'+(r===u.rol?" selected":"")+'>'+
            ROLES_NOMBRE[r]+'</option>').join("")+
        '</select>'
      : '<span class="pill">'+(ROLES_NOMBRE[u.rol] || "Sin rol asignado")+'</span>';
    return '<div class="saved-item"><div class="meta"><b>'+nombre+'</b>'+
      '<small>'+(u.correo||"")+'</small></div>'+ selector +
      (yo ? '<span class="pill good">Eres tú</span>'
          : (manda ? '<button class="btn sm icon" data-quitar="'+u.id+'" title="Quitar del equipo">✕</button>' : ''))+
      '</div>';
  }).join("") || '<div class="empty">Solo estás tú.</div>';

  const alarma = q("#equipoAlarma");
  if(alarma){
    alarma.hidden = !rolRaro();
    if(rolRaro()) alarma.innerHTML =
      'Tu perfil en la base dice el rol <b>' + escTxt(rolCrudo() || "(vacío)") + '</b>, que no es ninguno de los cuatro. ' +
      'Por eso no puedes dar de alta a nadie ni ver a tu equipo: la base de datos te lo niega, aunque la pantalla te deje pasar. ' +
      'Se arregla una sola vez, con este SQL.' +
      '<span style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">' +
        '<button class="btn sm primary" id="rolCopiar" type="button">Copiar el SQL</button>' +
        '<button class="btn sm" id="rolAbrir" type="button">Abrir el editor de Supabase</button>' +
      '</span>';
  }

  const copiar = q("#rolCopiar");
  if(copiar) copiar.addEventListener("click", ()=>{
    const listo = ()=>{ copiar.textContent = "Copiado ✓"; setTimeout(()=>copiar.textContent = "Copiar el SQL", 2500); };
    if(navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(SQL_ARREGLO_ROLES).then(listo, ()=>(window.nAvisa||alert)(SQL_ARREGLO_ROLES));
    } else (window.nAvisa||alert)(SQL_ARREGLO_ROLES);
  });
  const abrir = q("#rolAbrir");
  if(abrir) abrir.addEventListener("click", ()=>{
    const v = window.open(urlEditorSQL(), "_blank", "noopener");
    if(!v) (window.nAvisa||alert)("Tu navegador bloqueó la ventana. Entra a mano a Supabase → SQL Editor.");
  });

  const nota = q("#equipoNota");
  if(nota){
    const tope = TOPE_USUARIOS[plan()];
    nota.hidden = false;
    nota.textContent = (!manda
      ? "La lista completa del equipo la ve el administrador de la cuenta."
      : tope
        ? "Tu plan "+nombrePlan()+" permite "+tope+" usuario(s). Ahora van "+(gente||[]).length+"."
        : "Tu plan "+nombrePlan()+" no tiene límite de usuarios. Ahora van "+(gente||[]).length+".")
      + "  ·  Versión " + VERSION_SITIO;
  }
}
async function llamaEquipo(cuerpo){
  exigeEscrituraNuvoor();
  let r;
  try{r = await fetch(FUNCIONES + "invitar-usuario", {
    method:"POST",
    headers:{"Content-Type":"application/json","Authorization":"Bearer "+SESION.access_token},
    body: JSON.stringify(cuerpo)
  });
  }catch(err){throw new Error("No se pudo conectar con el servicio del equipo. Revisa tu conexión y vuelve a intentarlo.");}
  const data = await leeJson(r);
  if(!r.ok) throw new Error(r.status===404?"El servicio del equipo todavía no está disponible. Inténtalo más tarde.":(data.error || "No se pudo completar"));
  return data;
}
document.addEventListener("click", async e=>{
  if(e.target.closest("#equipoInvitar")){
    const correo = (q("#equipoCorreo").value||"").trim();
    const nombre = (q("#equipoNombre").value||"").trim();
    const rolNuevo = q("#equipoRol").value;
    const b = e.target.closest("#equipoInvitar");

    /* Errores que se ven antes de molestar al servidor */
    const mio = String((PERFIL && PERFIL.correo) || (SESION && SESION.user && SESION.user.email) || "").toLowerCase();
    if(!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(correo)){ (window.nAvisa||alert)("Escribe un correo válido, sin espacios ni comas al final."); q("#equipoCorreo").focus(); return; }
    if(correo.toLowerCase() === mio){
      (window.nAvisa||alert)("Ese es tu propio correo. Cada persona del equipo entra con el suyo: ponle a "+(nombre||"esta persona")+" un correo distinto.");
      return;
    }
    if(rolRaro()){
      (window.nAvisa||alert)("Antes de dar de alta a nadie hay que arreglar tu rol en la base: corre el SQL que aparece arriba en rojo. Mientras tanto la base de datos va a rechazar el alta.");
      return;
    }

    b.disabled = true; b.textContent = "Dando de alta…";
    try{
      const d = await llamaEquipo({accion:"invitar", correo, nombre, rol:rolNuevo});
      q("#equipoCorreo").value = ""; q("#equipoNombre").value = "";
      q("#equipoAviso").hidden = false;
      q("#equipoAviso").innerHTML = "Listo. Pásale estos datos a <b>"+d.correo+"</b>:<br>"+
        "Contraseña temporal: <b style='font-family:monospace;font-size:15px'>"+d.temporal+"</b><br>"+
        "<span style='font-size:12px'>Que entre y la cambie desde “Olvidé mi contraseña”. Este aviso no se vuelve a mostrar.</span>";
      await renderEquipo();
    }catch(err){
      const m = String(err.message||"");
      if(err.code === SIN_SERVIDOR){
        (window.nAvisa||alert)("Dar de alta a alguien necesita un servidor, y esta publicación no lo tiene.\n\n" +
              "Mientras tanto se hace desde Supabase: Authentication → Users → Add user con su " +
              "correo, y luego agregas su renglón en la tabla membresias con el rol que le toca.");
        return;
      }
      (window.nAvisa||alert)(m.indexOf("administrador") >= 0
        ? "La base de datos dice que no eres administrador de esta cuenta. Es el mismo problema del aviso rojo: corre sql/03-arreglo-roles.sql y vuelve a intentarlo."
        : m);
    }
    finally{ b.disabled = false; b.textContent = "Dar de alta"; }
    return;
  }
  const quitar = e.target.closest("[data-quitar]");
  if(quitar){
    if(!await (window.nConfirma||confirm)("¿Quitar a esta persona del equipo? Pierde el acceso de inmediato.")) return;
    try{ await llamaEquipo({accion:"quitar", usuario_id:quitar.dataset.quitar}); await renderEquipo(); }
    catch(err){ (window.nAvisa||alert)(err.message); }
  }
});
document.addEventListener("change", async e=>{
  const sel = e.target.closest("[data-rol]");
  if(!sel) return;
  try{ await llamaEquipo({accion:"rol", usuario_id:sel.dataset.rol, rol:sel.value}); }
  catch(err){ (window.nAvisa||alert)(err.message); await renderEquipo(); }
});

/* ---------- Sesión ---------- */
function productosEmpresa(e){const xs=Array.isArray(e&&e.productos)?e.productos:[];return xs.length?xs:(e&&e.producto?[e.producto]:[]);}
async function cargaCuenta(){
  const res = await SB.from("mis_empresas").select("*");
  let filas = res.error ? [] : (res.data || []);
  EMPRESAS = filas.map(e=>Object.assign({},e));

  // En SQL 19, mis_empresas ya incluye el sistema. En bases anteriores
  // intentamos completar la fila por su id explícito; la RLS vieja puede
  // dejar disponible sólo el negocio activo y entonces mostramos el aviso.
  for(const empresa of EMPRESAS){
    if(productosEmpresa(empresa).length) continue;
    try{
      const r = await SB.from("cuentas").select("*").eq("id",empresa.id).maybeSingle();
      if(!r.error && r.data) Object.assign(empresa,r.data);
    }catch(_){}
  }

  if(!EMPRESAS.length){
    const {data: perfil} = await SB.from("perfiles").select("id,cuenta_id,cuenta_activa,nombre,correo,rol").eq("id",SESION.user.id).maybeSingle();
    if(perfil){
      const id=perfil.cuenta_activa||perfil.cuenta_id;
      const {data: cuenta} = await SB.from("cuentas").select("*").eq("id",id).maybeSingle();
      if(cuenta) EMPRESAS=[Object.assign({},cuenta,{activa:true,rol:perfil.rol})];
    }
  }

  const imprentas=EMPRESAS.filter(e=>productosEmpresa(e).includes("taller"));
  if(!imprentas.length){
    location.replace("acceso.html?producto=taller");
    return false;
  }
  const activa=EMPRESAS.find(e=>e.activa)||null;
  const solicitada=new URLSearchParams(location.search).get("cuenta");
  const elegida=(solicitada&&imprentas.find(e=>e.id===solicitada))||imprentas.find(e=>activa&&e.id===activa.id)||imprentas[0];
  /* El regreso de Stripe selecciona esta cuenta sólo para mostrar su plan.
     No cambia el negocio activo de la persona ni la sesión de otros aparatos. */
  if(!elegida.activa&&!solicitada){
    const {error}=await SB.rpc("cambiar_empresa",{destino:elegida.id});
    if(error) throw new Error("No se pudo abrir Nuvoor Imprenta: "+error.message);
    location.reload();
    return false;
  }

  const {data: perfil} = await SB.from("perfiles").select("*").eq("id",SESION.user.id).maybeSingle();
  const {data: cuenta, error} = await SB.from("cuentas").select("*").eq("id",elegida.id).maybeSingle();
  if(error) throw error;
  CUENTA = cuenta || elegida;
  PERFIL = Object.assign({},perfil||{id:SESION.user.id,cuenta_id:elegida.id,nombre:SESION.user.user_metadata&&SESION.user.user_metadata.nombre,correo:SESION.user.email}, {rol:elegida.rol||perfil&&perfil.rol||"ventas"});
  return !!CUENTA;
}


/* ---------- ¿Eres de Nuvoor? ----------
   La puerta de Nuvoor Lab no es una dirección secreta: quien la adivinara
   entraría igual. Quien decide es la base. Si tu correo no está en `staff`,
   las vistas de Nuvoor Lab te contestan cero renglones aunque las pidas a
   mano; esto solo se ahorra enseñarte un botón que no lleva a ningún lado. */
async function revisaStaff(){
  SOY_STAFF = false;
  /* Primero la pregunta directa. Si la base contesta un error —una regla
     mal puesta, por ejemplo— no nos quedamos con "no eres del equipo":
     volvemos a preguntar por la función, que es la que de verdad manda.
     Un error de configuración no debe verse igual que un "no". */
  try{
    const {data, error} = await SB.from("staff").select("rol").eq("id", SESION.user.id).maybeSingle();
    if(!error){ SOY_STAFF = !!data; }
    else {
      const r = await SB.rpc("es_staff");
      SOY_STAFF = r.data === true;
      if(r.data === true) console.warn("La tabla staff no se deja leer (" + error.message + "). Revisa la política staff_ver.");
    }
  }catch(e){
    try{ const r = await SB.rpc("es_staff"); SOY_STAFF = r.data === true; }catch(e2){ SOY_STAFF = false; }
  }
  const b = q("#btnLab");
  if(b) b.hidden = !SOY_STAFF;
}

/* ---------- El selector de empresa ---------- */
function pintaEmpresas(){
  const sel=q("#empresaSel"), caja=q("#perfilEmpresas"), link=q("#otrosNegocios");
  if(!sel) return;
  const imprentas=EMPRESAS.filter(e=>productosEmpresa(e).includes("taller"));
  const otros=EMPRESAS.some(e=>productosEmpresa(e).some(p=>p!=="taller"));
  const mostrar=(imprentas.length>1)||otros||SOY_STAFF;
  if(caja) caja.hidden=!mostrar;
  if(link) link.hidden=!otros;
  if(!mostrar) return;
  sel.innerHTML=imprentas.map(e=>'<option value="'+escTxt(e.id)+'"'+(e.activa?' selected':'')+'>'+escTxt(e.nombre||"Sin nombre")+'</option>').join("");
}

async function cambiaEmpresa(destino){
  const sel=q("#empresaSel");
  if(!EMPRESAS.some(e=>e.id===destino&&productosEmpresa(e).includes("taller"))){
    if(sel) pintaEmpresas();
    return;
  }
  if(sel) sel.disabled=true;
  const {error}=await SB.rpc("cambiar_empresa",{destino});
  if(error){
    (window.nAvisa||alert)(String(error.message).indexOf("NO_ERES_DE_ESA_EMPRESA")>=0?"No perteneces a ese negocio de Imprenta.":error.message);
    if(sel) sel.disabled=false;
    pintaEmpresas();
    return;
  }
  location.reload();
}

async function arrancaSesion(){
  if(PROBLEMA_CONFIG){
    muestraAcceso();
    avisoAuth("Falta configurar el sitio · " + PROBLEMA_CONFIG);
    q("#authOk").disabled = true;
    return;
  }
  const {data} = await SB.auth.getSession();
  SESION = data.session;
  if(!SESION){ muestraAcceso(); return; }
  // El alta de la cuenta la hace un disparador; si aún no existe, esperamos un momento.
  let ok = await cargaCuenta();
  if(!ok){ await new Promise(r=>setTimeout(r,1200)); ok = await cargaCuenta(); }
  if(!ok){ muestraAcceso("No pudimos abrir tu cuenta. Vuelve a entrar en un momento."); return; }
  q("#auth").hidden = true;
  document.body.classList.remove("sin-sesion");
  pintaCuenta();
  pintaEmpresas();
  revisaStaff();
  aplicaPlan();
  aplicaPermisos();
  renderEquipo();
  escuchaCuenta();
  await window.__preguntaAcceso120();      /* antes de cargar: decide por dónde se leen las ventas */
  if(window.__arranca) window.__arranca();
}

function muestraAcceso(msg){
  q("#auth").hidden = false;
  document.body.classList.add("sin-sesion");
  if(msg) avisoAuth(msg);
}
function avisoAuth(m, bien){
  const el = q("#authMsg"); el.textContent = m || ""; el.hidden = !m;
  el.style.color = bien ? "var(--good)" : "var(--accent)";
}

/* ---------- Pantalla de acceso ---------- */
q("#authTabs").addEventListener("click", e=>{
  const b = e.target.closest("[data-modo]"); if(!b) return;
  [...q("#authTabs").children].forEach(x=>x.setAttribute("aria-pressed", x===b));
  const alta = b.dataset.modo === "alta";
  q("#authAlta").hidden = !alta;
  q("#authOk").textContent = alta ? "Crear mi cuenta" : "Entrar";
  avisoAuth("");
});

q("#authForm").addEventListener("submit", async e=>{
  e.preventDefault();
  const alta = !q("#authAlta").hidden;
  const correo = q("#authMail").value.trim(), pass = q("#authPass").value;
  if(!correo || pass.length < 6){ avisoAuth("Escribe tu correo y una contraseña de al menos 6 caracteres"); return; }
  q("#authOk").disabled = true;
  try{
    if(alta){
      /* El código se revisa antes de nada: si no sirve, no creamos el
         correo. Así puede corregirlo y volver a intentar con el mismo. */
      const escrito = (q("#authCodigo").value || "").trim();
      if(escrito){
        const bueno = await revisaCodigo(true);
        if(!bueno){ avisoAuth("Revisa el código del curso, o bórralo para crear tu cuenta sin él."); return; }
      }

      /* El producto va en los metadatos del alta: el disparador de la base lo
         lee y marca la cuenta. Cada edición pone el suyo en window.PRODUCTO
         antes de cargar este archivo; sin eso, taller, que es lo que había. */
      const edicion = (window.PRODUCTO && window.PRODUCTO.clave) || "taller";
      const {error} = await SB.auth.signUp({email:correo, password:pass, options:{data:{
        nombre: q("#authNombre").value.trim(),
        negocio: q("#authNegocio").value.trim() || (edicion === "restaurant" ? "Mi restaurante" : "Mi taller"),
        producto: edicion}}});
      if(error) throw error;
      const {data} = await SB.auth.getSession();
      if(!data.session){ avisoAuth("Te mandamos un correo para confirmar tu cuenta. Ábrelo y regresa a entrar.", true); return; }

      if(CODIGO_OK){
        try{
          const r = await SB.rpc("canjear_codigo", {p_codigo: CODIGO_OK});
          if(!(r.data && r.data.ok)) console.warn("El código no se pudo canjear:", r.data);
        }catch(e){ console.warn("El código no se pudo canjear:", e.message); }
      }
    } else {
      const {error} = await SB.auth.signInWithPassword({email:correo, password:pass});
      if(error) throw error;
    }
    await arrancaSesion();
  }catch(err){
    const m = String(err.message||"");
    if(/Failed to fetch|NetworkError|Load failed/i.test(m)){
      const d = await pruebaConexion();
      avisoAuth("No se pudo conectar · " + d.msg);
    } else {
      avisoAuth(m.indexOf("Invalid login")>=0 ? "Correo o contraseña incorrectos"
              : m.indexOf("already registered")>=0 ? "Ese correo ya tiene cuenta, entra con tu contraseña"
              : m.indexOf("Email not confirmed")>=0 ? "Falta confirmar tu correo. Abre el mensaje que te mandamos."
              : m);
    }
  }finally{ q("#authOk").disabled = false; }
});

/* ---------- El código del curso ----------
   Se revisa ANTES de crear la cuenta. Dejar a alguien con el correo ya
   registrado y un código que no servía es la peor manera de empezar: no
   puede volver a intentarlo con ese correo y no entiende por qué. */
let CODIGO_OK = null;

async function revisaCodigo(mostrar){
  const campo = q("#authCodigo"), avi = q("#authCodMsg");
  if(!campo) return null;
  const txt = (campo.value || "").trim().toUpperCase();
  CODIGO_OK = null;
  if(!txt){ if(avi) avi.hidden = true; return null; }

  try{
    const {data, error} = await SB.rpc("revisa_codigo", {p_codigo: txt});
    if(error) throw error;
    if(data && data.ok){
      CODIGO_OK = txt;
      if(mostrar && avi){
        avi.hidden = false; avi.className = "authCodMsg bien";
        avi.textContent = "Código válido" + (data.curso ? " · " + data.curso : "") +
          ". Empiezas con plan " + (data.plan === "pro" ? "Pro" : data.plan === "basico" ? "Básico" : "Maker") +
          " por " + data.dias + " días.";
      }
      return data;
    }
    if(mostrar && avi){
      avi.hidden = false; avi.className = "authCodMsg mal";
      avi.textContent = (data && data.motivo) || "Ese código no sirve.";
    }
  }catch(e){
    /* Si la base todavía no tiene la parte de códigos, no estorbamos:
       quien no traiga código se registra igual. */
    if(mostrar && avi){ avi.hidden = false; avi.className = "authCodMsg mal";
      avi.textContent = "No pude revisar el código ahora mismo. Puedes crear tu cuenta y usarlo después."; }
  }
  return null;
}

const campoCod = q("#authCodigo");
if(campoCod){
  let reloj = null;
  campoCod.addEventListener("input", ()=>{
    clearTimeout(reloj);
    const avi = q("#authCodMsg"); if(avi) avi.hidden = true;
    reloj = setTimeout(()=> revisaCodigo(true), 500);
  });
  campoCod.addEventListener("blur", ()=> revisaCodigo(true));
}

q("#authProbar").addEventListener("click", async ()=>{
  avisoAuth("Probando la conexión con Supabase…", true);
  const d = await pruebaConexion();
  avisoAuth(d.msg, d.ok);
});

q("#authOlvide").addEventListener("click", async ()=>{
  const correo = q("#authMail").value.trim();
  if(!correo){ avisoAuth("Escribe tu correo arriba y vuelve a darle"); return; }
  /* De vuelta a ESTA página, no a la raíz del dominio: en GitHub Pages el
     sitio vive en una subcarpeta y la raíz es de otro. */
  const aqui = location.origin + location.pathname.replace(/[^/]*$/, "");
  await SB.auth.resetPasswordForEmail(correo, {redirectTo: aqui});
  avisoAuth("Te mandamos un correo para cambiar tu contraseña", true);
});

/* ---------- Encabezado de cuenta ---------- */
/* El nombre que se enseña: el que pusiste al registrarte y, si no hay,
   la parte del correo antes de la arroba. "carlosmora0593" se lee mejor
   que un correo completo cortado a la mitad. */
function nombreCorto(){
  const empleado=window.__nombrePerfilPersonal?.();
  if(empleado)return empleado;
  const n = (PERFIL && PERFIL.nombre || "").trim();
  if(n) return n;
  const c = (PERFIL && PERFIL.correo) || (SESION && SESION.user && SESION.user.email) || "";
  return c.split("@")[0] || "Mi perfil";
}

function pintaPerfil(){
  const nom = nombreCorto();
  const ini = nom.trim().charAt(0) || "·";
  [["#perfilNombre", nom], ["#perfilNombre2", nom], ["#perfilAv", ini], ["#perfilAv2", ini]]
    .forEach(([sel, txt]) => { const el = q(sel); if(el) el.textContent = txt; });
  const v = q("#perfilVersion");
  if(v) v.textContent = VERSION_SITIO;
}

function abrePerfil(abrir){
  const m = q("#perfilMenu"), b = q("#perfilBtn");
  if(!m || !b) return;
  const va = abrir === undefined ? m.hidden : abrir;
  m.hidden = !va;
  b.setAttribute("aria-expanded", va ? "true" : "false");

  /* En teléfono el encabezado se parte en dos renglones y el botón acaba a
     la izquierda; colgar el menú de su borde derecho lo sacaba de la
     pantalla. Aquí lo pegamos a la pantalla y solo tomamos del botón la
     altura a la que empieza, que es lo único que de verdad varía. */
  const angosta = window.matchMedia("(max-width:620px)").matches;
  if(va && angosta){
    const r = b.getBoundingClientRect();
    const alto = Math.max(160, window.innerHeight - r.bottom - 24);
    m.style.cssText = "position:fixed;left:12px;right:12px;width:auto;top:" +
      Math.round(r.bottom + 8) + "px;max-height:" + Math.round(alto) + "px;overflow:auto";
  } else {
    m.style.cssText = "";
  }
}

/* Si gira el teléfono con el menú abierto, la posición calculada deja de
   valer. Más simple cerrarlo que recalcularlo. */
window.addEventListener("resize", ()=>{
  const m = q("#perfilMenu");
  if(m && !m.hidden) abrePerfil(false);
});

function pintaCuenta(){
  const dias = Math.max(0, Math.ceil((new Date(CUENTA.vence) - new Date())/86400000));
  /* Las cuentas viejas tienen plan 'prueba' a secas; las nuevas traen el
     plan real más la marca de cortesía. "Prueba Prueba" no se lo decimos
     a nadie. */
  const etiqueta = sinPlan()          ? "Sin plan"
                 : plan() === "prueba" ? "Prueba · " + dias + " día(s)"
                 : esPrueba()          ? "Prueba " + nombrePlan() + " · " + dias + " día(s)"
                 : "Plan " + nombrePlan();
  const chip = q("#cuentaPlan");
  chip.textContent = etiqueta;
  chip.style.color = vigente() ? "" : "var(--warn)";
  pintaPerfil();
  q("#cuentaMail").textContent = (PERFIL && PERFIL.correo) || SESION.user.email;
  q("#avisoPago").hidden = vigente();
  if(sinPlan()){
    q("#avisoPagoTxt").textContent =
      "Tu cuenta está lista, pero todavía no tiene plan. Puedes moverte y ver cómo funciona; " +
      "para guardar tu trabajo elige uno. Si tomaste un curso Hey Makers y traes código, escríbenos y te lo activamos.";
  } else if(!vigente()){
    q("#avisoPagoTxt").textContent =
      "Tu plan está suspendido. Puedes consultar tus cotizaciones y reportes; actualiza tu pago para cotizar, vender, guardar o exportar.";
  } else if(esPrueba() && dias <= 5){
    q("#avisoPago").hidden = false;
    q("#avisoPagoTxt").textContent = "Te quedan " + dias + " día(s) de prueba. Elige un plan para no perder tu información.";
  }
  q("#avisoPagoBtn").textContent=!vigente()?(CUENTA.stripe_cliente?"Actualizar método de pago":"Renovar plan"):"Ver planes";
  if(window.__aplicaSuspensionNuvoor)window.__aplicaSuspensionNuvoor();
}
window.__avisoSuspensionNuvoor=()=>{
  if(!CUENTA)return;
  pintaCuenta();q("#avisoPago").hidden=false;
  q("#avisoPago").scrollIntoView({behavior:"smooth",block:"nearest"});
  q("#avisoPagoBtn").focus({preventScroll:true});
};
window.__cambioSuspensionNuvoor=()=>{if(CUENTA)pintaCuenta();};
/* El muro: lo único que ve una cuenta sin plan. No es una pantalla de
   castigo — es la que le dice cómo empezar, con las dos puertas que
   tiene: pagar, o traer el código de su curso. */
function muroSinPlan(){
  const muro = q("#sinPlanMuro");
  if(!muro) return;
  const lg = q("#muroLogo");
  if(lg && !lg.getAttribute('src')) lg.src = (/\/(restaurante|tiendita)\//.test(location.pathname) ? '../' : '') + 'marca/n-192.png';   // 26 dic 2026: Nuvoor, no Hey Makers
  const cerrado = sinPlan();
  muro.hidden = !cerrado;
  document.body.classList.toggle("sin-plan", cerrado);
}

function aplicaPlan(){
  if(typeof aplicaPermisos === "function") aplicaPermisos();
  muroSinPlan();
  document.querySelectorAll("[data-solo-pro]").forEach(el=> el.hidden = !esPro());
  document.querySelectorAll("[data-solo-maker]").forEach(el=> el.hidden = !esMaker());
  /* Los datos fiscales no son una pestaña que se pueda esconder con un
     atributo: son dos bloques dentro de Ajustes que el cotizador pinta.
     Cuando tu equipo le sube el plan a alguien desde Nuvoor Lab, esto tiene
     que abrirse en el momento, sin recargar. */
  if(typeof window.__candadoFiscal === "function") window.__candadoFiscal();
  if(window.__aplicaSuspensionNuvoor)window.__aplicaSuspensionNuvoor();
}

q("#btnSalir").addEventListener("click", async ()=>{ await SB.auth.signOut(); location.reload(); });

const selEmp = q("#empresaSel");
if(selEmp) selEmp.addEventListener("change", e=> cambiaEmpresa(e.target.value));

const btnLab = q("#btnLab");
if(btnLab) btnLab.addEventListener("click", ()=>{ location.href = "lab.html"; });

/* ---------- El menú de perfil ---------- */
const btnPerfil = q("#perfilBtn");
if(btnPerfil) btnPerfil.addEventListener("click", e=>{ e.stopPropagation(); abrePerfil(); });

/* Se cierra al hacer clic fuera, con Escape, y al elegir cualquier cosa:
   un menú que se queda abierto tapando la pantalla es una molestia. */
document.addEventListener("click", e=>{
  const m = q("#perfilMenu");
  if(m && !m.hidden && !e.target.closest(".perfilBox")) abrePerfil(false);
});
document.addEventListener("keydown", e=>{
  if(e.key === "Escape"){ const m = q("#perfilMenu"); if(m && !m.hidden) abrePerfil(false); }
});
const listaPerfil = q("#perfilMenu");
if(listaPerfil) listaPerfil.addEventListener("click", e=>{
  if(e.target.closest("#perfilEmpresas")) return;      // elegir empresa no debe cerrarlo
  if(e.target.closest("button")) abrePerfil(false);
});

/* Llevar a una pestaña y, si hace falta, a una tarjeta dentro de ella.
   Ajustes está al pie del menú y también en el perfil. Se utiliza el mismo
   botón, cuya disponibilidad ya valida el rol y el plan de la cuenta. */
function vaA(pestana, ancla){
  const b = document.querySelector('#tabs [data-tab="' + pestana + '"]');
  if(!b){ (window.nAvisa||alert)("Esa sección no está disponible con tu plan o tu rol."); return; }
  b.click();
  /* Las secciones con azulejos nacen tapadas: hay que abrir la tarjeta
     que contiene el ancla antes de bajar a ella. */
  if(ancla) try{ if(typeof window.abrePorAncla === "function") window.abrePorAncla(ancla); }catch(e){}
  if(ancla) setTimeout(()=>{
    const el = q(ancla);
    if(el) el.scrollIntoView({behavior:"smooth", block:"center"});
  }, 320);
}
const btnEquipo = q("#btnEquipo");
if(btnEquipo) btnEquipo.addEventListener("click", ()=> vaA("set", "#equipoCaja"));
const btnAjustes = q("#btnAjustes");
if(btnAjustes) btnAjustes.addEventListener("click", ()=> vaA("set"));
q("#btnPlanes").addEventListener("click", ()=> abrePlanes());
q("#avisoPagoBtn").addEventListener("click", ()=>{
  if(CUENTA&&!vigente()&&CUENTA.stripe_cliente&&puedeGestionarPlan())abrirPortalStripe();
  else abrePlanes();
});

/* ---------- Los botones del muro ---------- */
/* El muro abre el diagnóstico, no la lista de precios. Quien llega aquí
   casi nunca sabe cuál plan le toca, y tres columnas de características
   no se lo van a decir. Si prefiere ver precios y ya, el cuestionario
   tiene su salida en cada pantalla. */
if(q("#muroPlanes")) q("#muroPlanes").addEventListener("click", ()=>{
  if(typeof diagAbre === "function") diagAbre(); else abrePlanes();
});

if(q("#muroCodigo")) q("#muroCodigo").addEventListener("click", ()=>{
  const caja = q("#muroCanje");
  caja.hidden = !caja.hidden;
  if(!caja.hidden) q("#muroCodigoTxt").focus();
});

async function canjeaDesdeMuro(){
  const campo = q("#muroCodigoTxt"), msg = q("#muroMsg");
  const txt = (campo.value || "").trim().toUpperCase();
  const di = (t, clase)=>{ msg.hidden = false; msg.className = "muroMsg " + clase; msg.textContent = t; };
  if(txt.length < 4){ di("Escribe el código que te dieron en el curso.", "mal"); return; }
  di("Revisando…", "");
  try{
    const {data, error} = await SB.rpc("canjear_codigo", {p_codigo: txt});
    if(error) throw error;
    if(!data || !data.ok){ di((data && data.motivo) || "Ese código no se pudo usar.", "mal"); return; }
    di("¡Listo! Tu prueba quedó activa.", "bien");
    /* No recargamos la página: refrescamos la cuenta y el muro se quita
       solo. Quien acaba de activar su curso no tiene por qué ver cómo se
       reinicia todo. */
    setTimeout(async ()=>{ await refrescaCuenta(false); if(typeof toast==="function") toast("Tu prueba quedó activa"); }, 600);
  }catch(e){
    di((e && e.message) || "No se pudo activar. Intenta de nuevo.", "mal");
  }
}
if(q("#muroCanjea")) q("#muroCanjea").addEventListener("click", canjeaDesdeMuro);
if(q("#muroCodigoTxt")) q("#muroCodigoTxt").addEventListener("keydown", e=>{ if(e.key === "Enter") canjeaDesdeMuro(); });

/* ---------- Planes y cobro ---------- */
const fechaLarga = d => {
  try{ return new Date(d).toLocaleDateString("es-MX", {day:"numeric", month:"long", year:"numeric"}); }
  catch(e){ return String(d).slice(0,10); }
};

/* ---------- Tu suscripción ----------
   Lo que se puede decir con certeza va primero; lo que depende de un
   servidor que aquí no existe se dice tal cual, sin botones que no llevan
   a ningún lado. Prometer un "cambiar tarjeta" que no funciona es peor que
   explicar por qué todavía no está. */
function pintaSuscripcion(){
  const caja = q("#suscResumen"); if(!caja) return;
  const dias = Math.max(0, Math.ceil((new Date(CUENTA.vence) - new Date())/86400000));
  const enPrueba = esPrueba();
  const viva = vigente();

  /* Una cuenta sin plan no es una suscripción vencida: nunca empezó.
     Decirle "se terminó" a quien acaba de registrarse confunde. */
  if(sinPlan()){
    caja.className = "suscResumen";
    caja.innerHTML =
      '<div><span class="grande">Sin plan</span>' +
      '<div style="font-size:13px;color:var(--ink-2);margin-top:2px">' +
      'Tu cuenta existe y puedes moverte por ella. Para guardar tu trabajo hace falta contratar.' +
      '</div></div>';
    q("#suscPago").innerHTML = '<div class="suscFila">Todavía no hay nada que cobrar. ' +
      'Elige un plan en la pestaña de al lado y ahí se define la forma de pago.</div>';
    q("#suscFactura").innerHTML = '<div class="suscFila">Cuando contrates, las facturas salen con ' +
      'los datos fiscales que cargues en Ajustes.</div>';
    q("#suscBaja").innerHTML = '<div class="suscFila">No hay nada que dar de baja. ' +
      'Tu cuenta y tu información se quedan donde están.</div>';
    return;
  }

  caja.className = "suscResumen" + (viva ? "" : " vencida");
  caja.innerHTML =
    '<div><span class="grande">' + escTxt(nombrePlan()) + '</span>' +
      '<div style="font-size:13px;color:var(--ink-2);margin-top:2px">' +
        (viva
          ? (enPrueba ? "Prueba de cortesía · sin cargo" : "Suscripción activa")
          : "Se terminó. Puedes seguir consultando lo que ya tienes, pero no guardar cambios.") +
      '</div></div>' +
    '<div class="aLado">' + (viva ? (enPrueba ? "Te quedan" : "Se renueva el") : "Terminó el") +
      '<b>' + (viva && enPrueba ? dias + " día(s)" : fechaLarga(CUENTA.vence)) + '</b></div>';

  /* --- Forma de pago --- */
  const conMP = !!(CUENTA.mp_preapproval_id), conStripe = !!CUENTA.stripe_cliente;
  const puedeAdministrar = puedeGestionarPlan();
  q("#suscPago").innerHTML = '<div class="suscFila">' + (
    conStripe
      ? "Tu suscripción se administra con Stripe. Puedes cambiar tu tarjeta, ver recibos o cancelar al final del periodo." +
        (puedeAdministrar ? '<button class="btn sm" id="suscStripe" type="button">Administrar mi suscripción</button>' : "")
      : conMP
      ? "Pagas por Mercado Pago, con cargo automático " +
        (CUENTA.ciclo === "anual" ? "cada año" : "cada mes") + ". La tarjeta y los recibos se " +
        "cambian desde tu propia cuenta de Mercado Pago: entra a Suscripciones y busca Nuvoor." +
        '<button class="btn sm" id="suscMP" type="button">Abrir Mercado Pago</button>'
      : enPrueba
        ? "Todavía no hay nada que cobrar: estás en la prueba y no pediste tarjeta. " +
          "Cuando elijas un plan te pedimos la forma de pago en ese momento."
        : "Esta cuenta no tiene un cargo automático dado de alta. El plan lo activó " +
          "Nuvoor a mano, así que la renovación también se hace hablando con ellos."
  ) + '</div>';

  /* --- Facturación --- */
  const par = (typeof P !== "undefined" && P) ? P : {};
  const f = !!par.rfc;
  q("#suscFactura").innerHTML = '<div class="suscFila">' + (
    f ? "Tus datos fiscales están cargados en Ajustes, así que las facturas salen a nombre de <b>" +
        escTxt(par.razon || par.rfc) + "</b>."
      : "Todavía no cargas tus datos fiscales. Ponlos en Ajustes → Datos de tu empresa y las " +
        "facturas salen con ellos."
  ) + '<button class="btn sm" id="suscDatos" type="button">Ir a Ajustes</button></div>';

  /* --- Baja --- */
  q("#suscBaja").innerHTML = '<div class="suscFila">' + (
    conStripe
      ? "Para cancelar, abre Administrar mi suscripción y elige cancelar al final del periodo. Tu cuenta sigue activa hasta la fecha ya pagada."
      : conMP
      ? "Para dar de baja la suscripción, cancélala en Mercado Pago. Tu plan sigue funcionando " +
        "hasta que termine el periodo que ya pagaste, y tu información se queda donde está."
      : "No hay ningún cargo automático corriendo, así que no hay nada que cancelar. " +
        "Al vencer, la cuenta pasa a solo consulta y tus datos se quedan intactos."
  ) + '</div>';

  const mp = q("#suscMP");
  if(mp) mp.addEventListener("click", ()=>{
    const v = window.open("https://www.mercadopago.com.mx/subscriptions", "_blank", "noopener");
    if(!v) (window.nAvisa||alert)("Tu navegador bloqueó la ventana. Entra a mercadopago.com.mx → Suscripciones.");
  });
  const stripeBtn = q("#suscStripe");
  if(stripeBtn) stripeBtn.addEventListener("click", abrirPortalStripe);
  const dt = q("#suscDatos");
  if(dt) dt.addEventListener("click", ()=>{ q("#modalPlanes").hidden = true; vaA("set"); });
}

function puedeGestionarPlan(){return !!PERFIL&&["admin","dueno","owner"].includes(String(PERFIL.rol||"").toLowerCase());}
let pagoStripeElegido=null;
function agregaModalStripe(){
  if(q("#modalPagoStripe"))return;
  const css=document.createElement("style");css.id="nuvoorStripeCss";css.textContent=`
    .nuvoorStripeFondo{position:fixed;inset:0;z-index:10000;display:grid;place-items:center;padding:18px;background:rgba(4,10,22,.64);backdrop-filter:blur(9px)}
    .nuvoorStripeFondo[hidden]{display:none}.nuvoorStripeCaja{position:relative;width:min(100%,520px);max-height:90vh;overflow:auto;padding:26px;border:1px solid var(--line,var(--field-border,#d8dce5));border-radius:22px;background:var(--surface,var(--card,#fff));color:var(--ink,var(--text,#152033));box-shadow:0 24px 80px rgba(0,0,0,.3)}
    .nuvoorStripeCaja h2{margin:5px 40px 8px 0}.nuvoorStripeCaja p{color:var(--muted,var(--ink-2,#657083));font-size:13px;line-height:1.5}.nuvoorStripeCerrar{position:absolute;right:15px;top:13px;width:36px;height:36px;border:1px solid var(--line,var(--field-border,#d8dce5));border-radius:50%;background:var(--surface-2,var(--bg,#f4f6f8));color:inherit;font-size:22px;cursor:pointer}
    .nuvoorStripeOpciones{display:grid;gap:10px}.nuvoorStripeOpciones button{display:grid;gap:5px;text-align:left;padding:14px;border:1px solid var(--line,var(--field-border,#d8dce5));border-radius:14px;background:var(--surface-2,var(--bg,#f4f6f8));color:inherit;cursor:pointer}.nuvoorStripeOpciones button:hover{border-color:var(--accent,#5866ad)}.nuvoorStripeOpciones small{color:var(--muted,var(--ink-2,#657083));line-height:1.4}.nuvoorStripeAviso{padding:12px;border-left:3px solid var(--accent,#5866ad);border-radius:8px;background:var(--surface-2,var(--bg,#f4f6f8))}.nuvoorStripeTransfer{display:grid;gap:8px;padding:14px;border:1px solid var(--line,var(--field-border,#d8dce5));border-radius:14px;background:var(--surface-2,var(--bg,#f4f6f8))}.nuvoorStripeTransfer code{overflow-wrap:anywhere;padding:9px;border-radius:8px;background:var(--surface,var(--card,#fff))}
    .nuvoorCodigo{margin:0 0 14px}.nuvoorCodigoAbre{padding:0;border:0;background:none;color:var(--accent,#5866ad);font:inherit;font-size:13px;font-weight:600;cursor:pointer;text-decoration:underline;text-underline-offset:3px}.nuvoorCodigoCaja{display:flex;gap:8px;margin-top:8px}.nuvoorCodigoCaja input{flex:1;min-width:0;padding:10px 12px;border:1px solid var(--line,var(--field-border,#d8dce5));border-radius:10px;background:var(--surface-2,var(--bg,#f4f6f8));color:inherit;font:inherit;font-family:ui-monospace,monospace;text-transform:uppercase;letter-spacing:.04em}.nuvoorCodigoCaja button{padding:10px 14px;border:1px solid var(--accent,#5866ad);border-radius:10px;background:var(--accent,#5866ad);color:#fff;font:inherit;font-weight:600;cursor:pointer}.nuvoorCodigoCaja button:disabled{opacity:.6}.nuvoorCodigoRes{margin:8px 0 0;padding:10px 12px;border-radius:10px;font-size:13px;background:var(--surface-2,var(--bg,#f4f6f8))}.nuvoorCodigoRes.bien{border-left:3px solid #1f9d62}.nuvoorCodigoRes.mal{border-left:3px solid #d14343}.nuvoorCodigoRes s{opacity:.65}
    @media(max-width:520px){.nuvoorStripeCaja{padding:22px 17px;border-radius:19px}}
  `;document.head.appendChild(css);
  const d=document.createElement("div");d.id="modalPagoStripe";d.className="nuvoorStripeFondo";d.hidden=true;d.innerHTML='<section class="nuvoorStripeCaja" role="dialog" aria-modal="true" aria-labelledby="nuvoorStripeTitulo"><button class="nuvoorStripeCerrar" id="nuvoorStripeCerrar" type="button" aria-label="Cerrar">×</button><small>FORMA DE PAGO</small><h2 id="nuvoorStripeTitulo">Elige cómo pagar</h2><p id="nuvoorStripePrecio"></p><div class="nuvoorCodigo"><button type="button" class="nuvoorCodigoAbre" id="nuvoorCodigoAbre">¿Tienes un código de descuento?</button><div class="nuvoorCodigoCaja" id="nuvoorCodigoCaja" hidden><input id="nuvoorCodigoTxt" maxlength="24" autocomplete="off" spellcheck="false" aria-label="Código de descuento" placeholder="Código"><button type="button" id="nuvoorCodigoAplica">Aplicar</button></div><p class="nuvoorCodigoRes" id="nuvoorCodigoRes" role="status" hidden></p></div><div class="nuvoorStripeOpciones" id="nuvoorStripeOpciones"><button type="button" data-forma-stripe="tarjeta"><b>Tarjeta · recomendada</b><small>Se cobra sola cada mes. Cancelas cuando quieras.</small></button><button type="button" data-forma-stripe="oxxo"><b>Efectivo en OXXO</b><small>Pagas un mes a la vez en cualquier OXXO.</small></button><button type="button" data-forma-stripe="transferencia"><b>Transferencia</b><small>Pago anual, sin comisión.</small></button></div><p class="nuvoorStripeAviso" id="nuvoorStripeAviso" role="status" hidden></p><div class="nuvoorStripeTransfer" id="nuvoorStripeTransfer" hidden><p id="nuvoorStripeBanco"></p><b>Referencia</b><code id="nuvoorStripeReferencia"></code><b>Monto</b><strong id="nuvoorStripeMonto"></strong><button class="btn" id="nuvoorStripeCopiar" type="button">Copiar referencia</button></div></section>';
  document.body.appendChild(d);
  q("#nuvoorStripeCerrar").addEventListener("click",()=>d.hidden=true);
  d.addEventListener("click",e=>{if(e.target===d)d.hidden=true;});
  q("#nuvoorStripeOpciones").addEventListener("click",e=>{const b=e.target.closest("[data-forma-stripe]");if(b)iniciaPagoStripe(b.dataset.formaStripe);});
  q("#nuvoorCodigoAbre").addEventListener("click",()=>{q("#nuvoorCodigoCaja").hidden=false;q("#nuvoorCodigoAbre").hidden=true;q("#nuvoorCodigoTxt").focus();});
  q("#nuvoorCodigoTxt").addEventListener("input",()=>{if(pagoStripeElegido)pagoStripeElegido.codigo="";q("#nuvoorCodigoRes").hidden=true;});
  q("#nuvoorCodigoTxt").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();revisaCodigoStripe();}});
  q("#nuvoorCodigoAplica").addEventListener("click",revisaCodigoStripe);
  q("#nuvoorStripeCopiar").addEventListener("click",async()=>{const t=q("#nuvoorStripeReferencia").textContent;try{await navigator.clipboard.writeText(t);}catch(_){const a=document.createElement("textarea");a.value=t;document.body.appendChild(a);a.select();document.execCommand("copy");a.remove();}q("#nuvoorStripeCopiar").textContent="Referencia copiada";});
}
function abrePagoStripe(planElegido,ciclo){
  if(!puedeGestionarPlan()){(window.nAvisa||alert)("Pídele al dueño del negocio que contrate.");return;}
  pagoStripeElegido={plan:planElegido,ciclo,cuenta_id:CUENTA.id};agregaModalStripe();
  const p=PLANES_NUVOOR[planElegido],promo=planElegido==="basico"&&ciclo==="mensual";
  q("#nuvoorStripeTitulo").textContent="Contratar "+p.nombre;
  q("#nuvoorStripePrecio").textContent=promo?"$98 MXN al mes durante 3 meses; después $199 al mes.":"$"+(ciclo==="anual"?p.anual:p.mensual).toLocaleString("es-MX")+" MXN / "+(ciclo==="anual"?"año":"mes");
  q("#nuvoorStripeOpciones").hidden=false;q("#nuvoorStripeTransfer").hidden=true;q("#nuvoorStripeAviso").hidden=true;q("#nuvoorStripeAviso").textContent="";
  q("#nuvoorCodigoAbre").hidden=false;q("#nuvoorCodigoCaja").hidden=true;q("#nuvoorCodigoTxt").value="";q("#nuvoorCodigoRes").hidden=true;
  q("#modalPagoStripe").hidden=false;
}
/* El código lo revisa crear-pago en la base; aquí sólo se muestra lo que respondió. El precio final lo decide el servidor al cobrar. */
const pesosCodigo=n=>"$"+Number(n||0).toLocaleString("es-MX",{minimumFractionDigits:Number(n)%1?2:0,maximumFractionDigits:2});
async function revisaCodigoStripe(){
  if(!pagoStripeElegido)return;
  const txt=q("#nuvoorCodigoTxt"),res=q("#nuvoorCodigoRes"),b=q("#nuvoorCodigoAplica");
  const codigo=String(txt.value||"").trim().toUpperCase();pagoStripeElegido.codigo="";
  if(!codigo){txt.focus();return;}
  b.disabled=true;b.textContent="Revisando…";res.hidden=true;
  try{
    const r=await fetch(FUNCIONES+"crear-pago",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+SESION.access_token,"apikey":CONFIG.SUPABASE_ANON_KEY},body:JSON.stringify({plan:pagoStripeElegido.plan,ciclo:pagoStripeElegido.ciclo,forma:"tarjeta",producto:"taller",cuenta_id:pagoStripeElegido.cuenta_id,codigo,revisar_codigo:true})});
    const d=await leeJson(r);if(!r.ok)throw new Error(d.error||"No se pudo revisar el código.");
    res.hidden=false;
    if(!d.ok){res.className="nuvoorCodigoRes mal";res.textContent=d.motivo||"Ese código no aplica.";return;}
    pagoStripeElegido.codigo=d.codigo;res.className="nuvoorCodigoRes bien";
    const cuando=d.duracion==="meses"?" durante "+d.meses+" "+(d.ciclo==="anual"?"cobros":"meses"):d.duracion==="siempre"?" en cada cobro":" en el primer cobro";
    res.innerHTML="<b>"+escTxt(d.codigo)+"</b> aplicado: pagas <b>"+pesosCodigo(d.total)+"</b> en lugar de <s>"+pesosCodigo(d.original)+"</s>"+cuando+". Stripe te muestra el descuento antes de pagar.";
  }catch(err){res.hidden=false;res.className="nuvoorCodigoRes mal";res.textContent=err.message||"No se pudo revisar el código.";}
  finally{b.disabled=false;b.textContent="Aplicar";}
}
async function iniciaPagoStripe(forma){
  if(!pagoStripeElegido||!puedeGestionarPlan())return;
  const nota=q("#nuvoorStripeAviso"),opciones=[...q("#nuvoorStripeOpciones").querySelectorAll("button")];opciones.forEach(b=>b.disabled=true);nota.hidden=false;nota.textContent="Preparando el pago…";
  const precioPlan=PLANES_NUVOOR[pagoStripeElegido.plan];
  if(forma==="oxxo")q("#nuvoorStripePrecio").textContent="$"+precioPlan.mensual.toLocaleString("es-MX")+" MXN / mes con OXXO. La promoción es sólo para tarjeta.";
  else if(forma==="transferencia")q("#nuvoorStripePrecio").textContent="$"+precioPlan.anual.toLocaleString("es-MX")+" MXN / año por transferencia.";
  try{
    const r=await fetch(FUNCIONES+"crear-pago",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+SESION.access_token,"apikey":CONFIG.SUPABASE_ANON_KEY},body:JSON.stringify({plan:pagoStripeElegido.plan,ciclo:forma==="transferencia"?"anual":forma==="oxxo"?"mensual":pagoStripeElegido.ciclo,forma,producto:"taller",cuenta_id:pagoStripeElegido.cuenta_id,codigo:pagoStripeElegido.codigo||undefined,app:new URLSearchParams(location.search).get("app")||""})});
    const data=await leeJson(r);if(!r.ok)throw new Error(data.error||"No se pudo preparar el pago.");
    if(typeof window.__diagEligio==="function"){try{await window.__diagEligio(pagoStripeElegido.plan);}catch(_){}}
    if(forma==="transferencia"){
      q("#nuvoorStripeOpciones").hidden=true;nota.textContent=data.aviso||"Haz la transferencia y espera la confirmación del Lab.";
      q("#nuvoorStripeBanco").textContent=data.banco||"Los datos bancarios aparecerán aquí cuando estén configurados.";q("#nuvoorStripeReferencia").textContent=data.referencia||"—";q("#nuvoorStripeMonto").textContent="$"+Number(data.monto||0).toLocaleString("es-MX")+" MXN";q("#nuvoorStripeTransfer").hidden=false;return;
    }
    if(!data.url)throw new Error("Stripe no devolvió el enlace de pago.");location.assign(data.url);
  }catch(err){nota.textContent=err.message||"No se pudo iniciar el pago.";}
  finally{opciones.forEach(b=>b.disabled=false);}
}
async function abrirPortalStripe(){
  if(!puedeGestionarPlan())return;
  try{const r=await fetch(FUNCIONES+"portal-suscripcion",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+SESION.access_token,"apikey":CONFIG.SUPABASE_ANON_KEY},body:JSON.stringify({cuenta_id:CUENTA.id,app:new URLSearchParams(location.search).get("app")||""})});const data=await leeJson(r);if(!r.ok||!data.url)throw new Error(data.error||"No se pudo abrir la administración.");location.assign(data.url);}catch(e){(window.nAvisa||alert)("No se pudo abrir la administración: "+e.message);}
}
function abrePlanes(){
  pintaSuscripcion();
  const ciclo=q("#cicloSel").value,admin=puedeGestionarPlan();
  q("#planesGrid").innerHTML=Object.keys(PLANES_NUVOOR).map(k=>{
    const p=PLANES_NUVOOR[k],precio=ciclo==="anual"?p.anual:p.mensual,actual=plan()===k&&vigente();
    return '<div class="planCard'+(k==="pro"?" destacado":"")+'" data-plan="'+k+'">'+
      '<h3>'+p.nombre+'</h3><p class="para">'+p.para+'</p>'+ '<div class="precio">$'+precio.toLocaleString("es-MX")+'<span> MXN / '+(ciclo==="anual"?"año":"mes")+'</span></div>'+
      '<ul>'+p.incluye.map(i=>"<li>"+i+"</li>").join("")+(k==="basico"&&ciclo==="mensual"?"<li>Promoción: $98 los primeros 3 meses con tarjeta</li>":"")+'</ul>'+
      '<button class="btn '+(k==="pro"?"primary":"")+'" data-contratar="'+k+'"'+(actual||!admin?" disabled":"")+'>'+
      (actual?"Es tu plan actual":admin?"Elegir forma de pago":"Pídele al dueño del negocio que contrate")+'</button></div>';
  }).join("");
  q("#modalPlanes").hidden=false;
}
q("#cicloSel").addEventListener("change",abrePlanes);

const tabsPlan = document.querySelector(".planTabs");
if(tabsPlan) tabsPlan.addEventListener("click", e=>{
  const b = e.target.closest("[data-plantab]"); if(!b) return;
  const cual = b.dataset.plantab;
  tabsPlan.querySelectorAll("[data-plantab]").forEach(x=>
    x.setAttribute("aria-selected", x === b ? "true" : "false"));
  document.querySelectorAll("[data-planpanel]").forEach(p=> p.hidden = p.dataset.planpanel !== cual);
});
q("#planesCerrar").addEventListener("click", ()=> q("#modalPlanes").hidden = true);

q("#planesGrid").addEventListener("click",e=>{
  const b=e.target.closest("[data-contratar]");if(!b)return;
  if(!puedeGestionarPlan()){(window.nAvisa||alert)("Pídele al dueño del negocio que contrate.");return;}
  abrePagoStripe(b.dataset.contratar,q("#cicloSel").value);
});

/* Al volver de Stripe, esperamos hasta 30 segundos a que llegue el webhook. */
async function revisaTrasPago(){
  if(new URLSearchParams(location.search).get("pago")!=="ok") return;
  q("#avisoPagoTxt").textContent = "Confirmando tu pago con Stripe…";
  q("#avisoPago").hidden = false;
  for(let i=0;i<10;i++){
    await new Promise(r=>setTimeout(r,3000));
    try { await cargaCuenta(); } catch (_) { continue; }
    const sesionPago=new URLSearchParams(location.search).get("sesion");
    let confirmado=false;
    if(sesionPago){try{const r=await SB.rpc("stripe_confirmado",{p_cuenta:CUENTA.id,p_sesion:sesionPago});confirmado=!r.error&&r.data===true;}catch(_){}}
    if(confirmado && vigente() && plan()!=="prueba" && plan()!=="ninguno"){
      const vuelta=new URL(location.href);vuelta.searchParams.delete("pago");vuelta.searchParams.delete("sesion");history.replaceState({},"",vuelta.pathname+vuelta.search+vuelta.hash);pintaCuenta();aplicaPlan();vaA("set","#suscResumen");
      q("#avisoPagoTxt").textContent="¡Listo! Tu plan quedó activo.";q("#avisoPago").hidden=false;return;
    }
  }
  pintaCuenta();q("#avisoPagoTxt").textContent="Tu pago se está confirmando; en unos minutos se activa.";q("#avisoPago").hidden=false;vaA("set","#suscResumen");
}

/* Si config.js todavía no tiene las llaves, SB no existe: no le pedimos nada,
   y dejamos que arrancaSesion pinte el aviso de qué falta configurar. */
/* ---------- Que los cambios del panel lleguen solos ----------
   Cuando Nuvoor cambia tu plan desde Nuvoor Lab, no tienes por qué
   recargar la página ni enterarte al día siguiente. Tres caminos, del más
   rápido al más terco, porque uno solo siempre falla en algún navegador:
     1. Tiempo real: la base avisa en cuanto cambia la fila.
     2. Al volver a la pestaña: el caso de "me lo activaron por teléfono
        mientras yo miraba otra cosa".
     3. Cada dos minutos, por si los dos anteriores no llegaron. */
function huella(){ return CUENTA ? [CUENTA.plan, CUENTA.estado, CUENTA.vence, CUENTA.es_prueba].join("|") : ""; }

async function refrescaCuenta(avisar){
  if(!SESION || !CUENTA) return;
  const antes = huella();
  try{ await cargaCuenta(); }catch(e){ return; }
  if(huella() === antes) return;

  pintaCuenta();
  pintaEmpresas();
  aplicaPlan();
  aplicaPermisos();

  if(avisar !== false && typeof toast === "function"){
    toast(sinPlan()      ? "Tu plan cambió: la cuenta quedó sin plan"
        : esPrueba()     ? "Tu cuenta quedó en prueba de " + nombrePlan()
        : "Tu plan cambió a " + nombrePlan());
  }
}

function escuchaCuenta(){
  if(!CUENTA) return;
  try{
    SB.channel("mi-cuenta")
      .on("postgres_changes",
          {event:"UPDATE", schema:"public", table:"cuentas", filter:"id=eq." + CUENTA.id},
          ()=> refrescaCuenta())
      .subscribe();
  }catch(e){ /* sin tiempo real seguimos con los otros dos caminos */ }

  document.addEventListener("visibilitychange", ()=>{ if(!document.hidden) refrescaCuenta(); });
  setInterval(()=> refrescaCuenta(), 120000);

  escuchaSoporte();
}

/* Cuando soporte contesta un reporte desde Nuvoor Lab, escribe en el
   documento de esta cuenta. Esto se entera en ese momento y le prende el
   punto rojo al botón de ayuda, sin que nadie recargue nada: el cliente
   pidió ayuda y le contestaron; enterarse media hora después, cuando
   vuelva a abrir el panel por su cuenta, es tarde.

   El botón de ayuda y el panel son del cotizador, no de este archivo, así
   que aquí solo se toca el timbre: quien sabe repintar es él. */
function escuchaSoporte(){
  if(!CUENTA) return;
  const timbre = ()=>{ if(typeof window.__recargaSoporte === "function") window.__recargaSoporte(); };
  try{
    SB.channel("mi-soporte")
      .on("postgres_changes",
          {event:"*", schema:"public", table:"documentos", filter:"cuenta_id=eq." + CUENTA.id},
          (m)=>{ const f = m.new || m.old || {}; if(f.coleccion === "soporte") timbre(); })
      .subscribe();
  }catch(e){ /* sin tiempo real, queda el de abajo */ }
  document.addEventListener("visibilitychange", ()=>{ if(!document.hidden) timbre(); });
}

if(SB) SB.auth.onAuthStateChange((evt)=>{ if(evt==="SIGNED_OUT") location.reload(); });
arrancaSesion().then(revisaTrasPago);
