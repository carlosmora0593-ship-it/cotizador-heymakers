/* Nuvoor Lab · Códigos de descuento (SQL 62) · 14 dic 2026.
   El equipo de Nuvoor crea códigos (porcentaje, monto o precio final) que el cliente escribe al pagar.
   El precio con descuento lo calcula y lo aparta la base (crear-pago); esta pantalla sólo los administra.
   Lee lab_descuentos_lista(), guarda con lab_descuento_guarda() y pausa con lab_descuento_activo(). */
(function(){
"use strict";
const PRODUCTOS = [["taller", "Imprenta"], ["restaurant", "Restaurant"], ["tiendita", "Tiendita"]];
const NIVELES = [["basico", "Básico"], ["maker", "Maker"], ["pro", "Pro"]];
const CICLOS = [["mensual", "Mensual"], ["anual", "Anual"]];
const FORMAS = [["tarjeta", "Tarjeta"], ["oxxo", "OXXO"]];
const TIPOS = [["porcentaje", "Porcentaje"], ["monto", "Monto fijo"], ["precio_final", "Precio final"]];
const DURACION = [["una_vez", "Sólo el primer cobro"], ["meses", "Varios meses"], ["siempre", "Siempre"]];
const EJEMPLO = 230.84; // precio de muestra para la vista previa (Maker mensual: $199 + IVA)

const nuevo = () => ({codigo:"", tipo:"porcentaje", valor:"", duracion:"una_vez", meses:"3",
  productos:[], niveles:[], ciclos:["mensual", "anual"], formas:["tarjeta", "oxxo"],
  desde:"", hasta:"", usos_max:"0", uno_por_negocio:true, nota:""});
const S = {lista:null, error:"", cargando:null, f:nuevo(), msg:"", msgMal:false, guardando:false, editando:null};

const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const repinta = () => { if(typeof pinta === "function") pinta(); };
const hayCliente = () => { try{ return typeof SB !== "undefined" && SB && typeof SB.rpc === "function"; }catch(_){ return false; } };
const pesos = n => "$" + Number(n || 0).toLocaleString("es-MX", {minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2});
const FECHA = new Intl.DateTimeFormat("es-MX", {day:"numeric", month:"short", year:"numeric", timeZone:"America/Mexico_City"});
const fecha = t => { const d = new Date(t); return isNaN(d) ? "" : FECHA.format(d); };
const nombres = (lista, valores, todos) => !valores || !valores.length ? todos : lista.filter(x => valores.includes(x[0])).map(x => x[1]).join(", ");

/* El mismo cálculo que nuvoor_descuento_calcula en la base, sólo para mostrar. La base decide. */
function calcula(tipo, valor, precio, forma){
  const v = Number(valor), c = Math.round(precio * 100);
  if(!(v > 0)) return null;
  let d = tipo === "porcentaje" ? Math.round(c * Math.min(v, 100) / 100) : tipo === "monto" ? Math.round(v * 100) : c - Math.round(v * 100);
  d = Math.max(0, Math.min(d, c));
  const total = c - d;
  if(d <= 0) return {mal:"Con este valor el precio no baja."};
  if(total === 0 && forma !== "tarjeta") return {mal:"Gratis sólo funciona con tarjeta."};
  if(total > 0 && total < 1000) return {mal:"Stripe no cobra menos de $10 MXN. Sube el precio final a $10 o más."};
  return {descuento:d / 100, total:total / 100};
}
function textoDescuento(c){
  const v = Number(c.valor);
  return c.tipo === "porcentaje" ? v + "% menos" : c.tipo === "monto" ? pesos(v) + " menos" : "Paga " + pesos(v);
}
function textoDuracion(c){
  return c.duracion === "meses" ? "por " + c.meses + " meses" : c.duracion === "siempre" ? "en cada cobro" : "en el primer cobro";
}

async function carga(){
  if(S.cargando) return S.cargando;
  if(!hayCliente()){ S.error = "conexion"; repinta(); return; }
  S.cargando = (async () => {
    try{
      const {data, error} = await SB.rpc("lab_descuentos_lista");
      if(error) throw error;
      S.lista = Array.isArray(data) ? data : []; S.error = "";
    }catch(err){
      S.error = err && err.code === "PGRST202" ? "sql" : err && err.code === "42501" ? "permiso" : "conexion";
    }finally{ S.cargando = null; repinta(); }
  })();
  return S.cargando;
}

async function guarda(){
  const f = S.f;
  const codigo = String(f.codigo || "").trim().toUpperCase();
  if(!S.editando && !/^[A-Z0-9][A-Z0-9-]{2,23}$/.test(codigo)){ return aviso("El código lleva de 3 a 24 letras, números o guiones, sin espacios.", true); }
  if(!(Number(f.valor) > 0)) return aviso("Escribe cuánto descuenta.", true);
  if(f.tipo === "porcentaje" && Number(f.valor) > 100) return aviso("El porcentaje no puede pasar de 100.", true);
  if(!f.ciclos.length) return aviso("Elige al menos mensual o anual.", true);
  if(!f.formas.length) return aviso("Elige al menos tarjeta u OXXO.", true);
  const datos = {tipo:f.tipo, valor:Number(f.valor), duracion:f.duracion, meses:f.duracion === "meses" ? String(f.meses) : "",
    productos:f.productos, niveles:f.niveles, ciclos:f.ciclos, formas:f.formas,
    desde:f.desde ? f.desde + "T00:00:00-06:00" : "", hasta:f.hasta ? f.hasta + "T23:59:59-06:00" : "",
    usos_max:String(Number(f.usos_max) || 0), uno_por_negocio:!!f.uno_por_negocio, nota:f.nota};
  if(S.editando) datos.id = String(S.editando); else datos.codigo = codigo;
  S.guardando = true; repinta();
  try{
    const {error} = await SB.rpc("lab_descuento_guarda", {p_datos:datos});
    if(error) throw error;
    aviso((S.editando ? "Se guardaron los cambios de " : "Listo, ya funciona el código ") + (S.editando ? codigoDe(S.editando) : codigo) + ".", false);
    S.f = nuevo(); S.editando = null;
    await carga();
  }catch(err){
    aviso(err && err.code === "PGRST202" ? "Primero ejecuta el SQL 62 en Base de datos." : (err && err.message) || "No se pudo guardar. Intenta otra vez.", true);
  }finally{ S.guardando = false; repinta(); }
}
const codigoDe = id => ((S.lista || []).find(c => String(c.id) === String(id)) || {}).codigo || "";
function aviso(t, mal){ S.msg = t; S.msgMal = !!mal; repinta(); }

async function activa(id, activo){
  try{
    const {error} = await SB.rpc("lab_descuento_activo", {p_id:Number(id), p_activo:activo});
    if(error) throw error;
    aviso(codigoDe(id) + (activo ? " vuelve a funcionar." : " quedó pausado. Nadie lo puede usar hasta que lo actives."), false);
    await carga();
  }catch(err){ aviso((err && err.message) || "No se pudo cambiar. Intenta otra vez.", true); }
}

function edita(id){
  const c = (S.lista || []).find(x => String(x.id) === String(id)); if(!c) return;
  const dia = t => { const d = new Date(t); return isNaN(d) ? "" : new Date(d.getTime() - 6 * 3600e3).toISOString().slice(0, 10); };
  S.editando = c.id;
  S.f = {codigo:c.codigo, tipo:c.tipo, valor:String(c.valor), duracion:c.duracion, meses:String(c.meses || 3),
    productos:c.productos || [], niveles:c.niveles || [], ciclos:c.ciclos || [], formas:c.formas || [],
    desde:c.desde ? dia(c.desde) : "", hasta:c.hasta ? dia(c.hasta) : "", usos_max:String(c.usos_max || 0),
    uno_por_negocio:c.uno_por_negocio !== false, nota:c.nota || ""};
  S.msg = ""; repinta();
  const el = document.getElementById("ldForm"); if(el && el.scrollIntoView) el.scrollIntoView({behavior:"smooth", block:"start"});
}

function prueba(){
  const h = new Date(Date.now() + 7 * 864e5 - 6 * 3600e3).toISOString().slice(0, 10);
  S.editando = null;
  S.f = Object.assign(nuevo(), {codigo:"PRUEBA10", tipo:"precio_final", valor:"10", ciclos:["mensual"], formas:["tarjeta"],
    usos_max:"1", hasta:h, nota:"Prueba de cobro real. Reembolsar y cancelar la suscripción en Stripe al terminar."});
  S.msg = ""; repinta();
}

const marcas = (nombre, lista, valores, nota) => '<div class="campo"><span class="f ldEt">' + nombre + '</span><div class="ldMarcas">' +
  lista.map(x => '<label class="ldMarca"><input type="checkbox" data-ld-lista="' + nombre + '" data-ld-k="' + x[0] + '"' +
    (valores.includes(x[0]) ? ' checked' : '') + '> ' + x[1] + '</label>').join("") + '</div>' +
  (nota ? '<small class="ldPista">' + nota + '</small>' : '') + '</div>';
const opciones = (lista, v) => lista.map(x => '<option value="' + x[0] + '"' + (x[0] === v ? ' selected' : '') + '>' + x[1] + '</option>').join("");

function vistaPrevia(){
  const f = S.f;
  const forma = f.formas.includes("tarjeta") ? "tarjeta" : "oxxo";
  const r = calcula(f.tipo, f.valor, EJEMPLO, forma);
  if(!r) return '<div class="ldPrevia"><span>Escribe el valor para ver cómo queda.</span></div>';
  if(r.mal) return '<div class="ldPrevia mal"><span>' + esc(r.mal) + '</span></div>';
  return '<div class="ldPrevia"><span>Un plan de ' + pesos(EJEMPLO) + ' queda así</span>' +
    '<div class="ldCuenta"><s>' + pesos(EJEMPLO) + '</s><b>' + pesos(r.total) + '</b><small>' + pesos(r.descuento) + ' de descuento ' +
    esc(textoDuracion(f)) + '</small></div></div>';
}

function vForm(){
  const f = S.f, ed = !!S.editando;
  return '<div class="tarjeta ldDesc" id="ldForm"><header><h2>' + (ed ? 'Cambiar ' + esc(f.codigo) : 'Nuevo código de descuento') + '</h2>' +
    (ed ? '<button class="btn sm" data-ld-cancela>Cancelar cambios</button>' : '<button class="btn sm" data-ld-prueba>Llenar código de prueba de $10</button>') +
    '</header><div class="cuerpo ldCuerpo"><div class="ldGrid">' +
      '<div class="campo"><label class="f" for="ldCodigo">Código</label><input id="ldCodigo" data-ld="codigo" value="' + esc(f.codigo) + '"' +
        (ed ? ' disabled' : '') + ' placeholder="BIENVENIDO20" autocomplete="off" spellcheck="false" style="text-transform:uppercase;font-family:ui-monospace,monospace"></div>' +
      '<div class="campo"><label class="f" for="ldTipo">Tipo</label><select id="ldTipo" data-ld="tipo">' + opciones(TIPOS, f.tipo) + '</select></div>' +
      '<div class="campo"><label class="f" for="ldValor">' + (f.tipo === "porcentaje" ? "Porcentaje" : f.tipo === "monto" ? "Pesos que descuenta" : "Pesos que paga") + '</label>' +
        '<input id="ldValor" data-ld="valor" type="number" min="0" step="' + (f.tipo === "porcentaje" ? "1" : "0.01") + '" value="' + esc(f.valor) + '" placeholder="' + (f.tipo === "porcentaje" ? "20" : "10") + '"></div>' +
      '<div class="campo"><label class="f" for="ldDuracion">Cuánto dura</label><select id="ldDuracion" data-ld="duracion">' + opciones(DURACION, f.duracion) + '</select></div>' +
      (f.duracion === "meses" ? '<div class="campo"><label class="f" for="ldMeses">Meses</label><input id="ldMeses" data-ld="meses" type="number" min="1" max="36" value="' + esc(f.meses) + '"></div>' : '') +
    '</div>' + vistaPrevia() + '<div class="ldGrid ldGrid2">' +
      marcas("Sistemas", PRODUCTOS, f.productos, "Sin marcar = todos") +
      marcas("Planes", NIVELES, f.niveles, "Sin marcar = todos") +
      marcas("Cobro", CICLOS, f.ciclos) +
      marcas("Forma de pago", FORMAS, f.formas, "Transferencia no lleva códigos") +
    '</div><div class="ldGrid">' +
      '<div class="campo"><label class="f" for="ldDesde">Sirve desde</label><input id="ldDesde" data-ld="desde" type="date" value="' + esc(f.desde) + '"></div>' +
      '<div class="campo"><label class="f" for="ldHasta">Sirve hasta</label><input id="ldHasta" data-ld="hasta" type="date" value="' + esc(f.hasta) + '"></div>' +
      '<div class="campo"><label class="f" for="ldUsos">Usos máximos</label><input id="ldUsos" data-ld="usos_max" type="number" min="0" value="' + esc(f.usos_max) + '">' +
        '<small class="ldPista">0 = sin tope</small></div>' +
      '<div class="campo"><span class="f ldEt">Por negocio</span><label class="ldMarca"><input type="checkbox" data-ld-uno' + (f.uno_por_negocio ? ' checked' : '') + '> Una vez por negocio</label></div>' +
    '</div>' +
    '<div class="campo"><label class="f" for="ldNota">Nota (sólo la ve el equipo)</label><input id="ldNota" data-ld="nota" value="' + esc(f.nota) + '" placeholder="Para qué es este código"></div>' +
    (S.msg ? '<div class="ldMsg' + (S.msgMal ? ' mal' : '') + '" role="status">' + esc(S.msg) + '</div>' : '') +
    '<div class="ldAcciones"><button class="btn p" data-ld-guarda' + (S.guardando ? ' disabled' : '') + '>' +
      (S.guardando ? 'Guardando…' : ed ? 'Guardar cambios' : 'Crear código') + '</button>' +
    '<p class="nota">El cliente lo escribe al pagar con tarjeta u OXXO y Stripe le muestra el precio con descuento. ' +
      'Stripe no cobra menos de $10 MXN, así que un código de prueba paga $10 y luego lo reembolsas en Stripe.</p></div>' +
  '</div></div>';
}

function estadoDe(c){
  const ahora = Date.now();
  if(!c.activo) return '<span class="chip gris">Pausado</span>';
  if(c.hasta && new Date(c.hasta) < ahora) return '<span class="chip gris">Venció</span>';
  if(c.desde && new Date(c.desde) > ahora) return '<span class="chip info">Empieza ' + esc(fecha(c.desde)) + '</span>';
  if(c.usos_max && c.pagados >= c.usos_max) return '<span class="chip aviso">Agotado</span>';
  return '<span class="chip bien">Funciona</span>';
}

function vLista(){
  const l = S.lista;
  let cuerpo;
  if(S.error){
    const t = S.error === "sql" ? "Para usar códigos de descuento, ejecuta el SQL 62 en Base de datos."
      : S.error === "permiso" ? "Sólo el equipo de Nuvoor puede ver los códigos de descuento."
      : "No se pudieron traer los códigos. Pulsa Actualizar para volver a intentar.";
    cuerpo = '<div class="cuerpo"><div class="vacio">' + t + (S.error === "sql" ? ' <button type="button" class="btn sm" data-nlgo="base">Abrir Base de datos</button>' : '') + '</div></div>';
  }else if(!l){
    cuerpo = '<div class="cuerpo"><div class="vacio">Cargando…</div></div>';
  }else if(!l.length){
    cuerpo = '<div class="cuerpo"><div class="vacio">Todavía no hay códigos. Crea el primero arriba.</div></div>';
  }else{
    cuerpo = '<div class="ldTabla"><table class="tabla"><thead><tr><th>Código</th><th>Descuento</th><th>Aplica a</th><th>Vigencia</th>' +
      '<th>Usos</th><th>Estado</th><th></th></tr></thead><tbody>' +
      l.map(c => '<tr' + (c.activo ? '' : ' class="ldApagado"') + '>' +
        '<td><b class="ldCodigo">' + esc(c.codigo) + '</b>' + (c.nota ? '<small class="ldPista">' + esc(c.nota) + '</small>' : '') + '</td>' +
        '<td>' + esc(textoDescuento(c)) + '<small class="ldPista">' + esc(textoDuracion(c)) + '</small></td>' +
        '<td>' + esc(nombres(PRODUCTOS, c.productos, "Todos los sistemas")) + ' · ' + esc(nombres(NIVELES, c.niveles, "todos los planes")) +
          '<small class="ldPista">' + esc(nombres(CICLOS, c.ciclos, "")) + ' · ' + esc(nombres(FORMAS, c.formas, "")) + '</small></td>' +
        '<td>' + (c.hasta ? 'Hasta ' + esc(fecha(c.hasta)) : 'Sin fecha') + '</td>' +
        '<td><b>' + (c.pagados || 0) + '</b>' + (c.usos_max ? ' de ' + c.usos_max : '') +
          (c.apartados ? '<small class="ldPista">' + c.apartados + ' pagando ahora</small>' : '') +
          (c.descontado ? '<small class="ldPista">' + pesos(c.descontado / 100) + ' descontados</small>' : '') + '</td>' +
        '<td>' + estadoDe(c) + '</td>' +
        '<td class="ldBotones"><button class="btn sm" data-ld-edita="' + c.id + '">Cambiar</button>' +
          '<button class="btn sm' + (c.activo ? ' mal' : '') + '" data-ld-activa="' + c.id + '" data-ld-a="' + (c.activo ? '0' : '1') + '">' +
          (c.activo ? 'Pausar' : 'Activar') + '</button></td></tr>').join("") +
      '</tbody></table></div>';
  }
  const vivos = (l || []).filter(c => c.activo && !(c.hasta && new Date(c.hasta) < Date.now())).length;
  return '<div class="tarjeta ldDesc"><header><h2>Tus códigos de descuento</h2><span class="pista">' + (l ? vivos + ' funcionando de ' + l.length : '') + '</span>' +
    '<button class="btn sm" data-ld-refresca>Actualizar</button></header>' + cuerpo + '</div>';
}

function vista(){
  if(!S.lista && !S.error && !S.cargando) setTimeout(carga, 0);
  return vForm() + vLista();
}

document.addEventListener("input", e => {
  const c = e.target.closest("[data-ld]"); if(!c || !c.closest(".ldDesc")) return;
  S.f[c.dataset.ld] = c.dataset.ld === "codigo" ? c.value.toUpperCase() : c.value;
  if(c.dataset.ld === "valor"){ const p = document.querySelector(".ldPrevia"); if(p) p.outerHTML = vistaPrevia(); }
});
document.addEventListener("change", e => {
  const c = e.target.closest("[data-ld],[data-ld-lista],[data-ld-uno]"); if(!c || !c.closest(".ldDesc")) return;
  if(c.hasAttribute("data-ld-uno")) S.f.uno_por_negocio = c.checked;
  else if(c.hasAttribute("data-ld-lista")){
    const k = {Sistemas:"productos", Planes:"niveles", Cobro:"ciclos", "Forma de pago":"formas"}[c.dataset.ldLista];
    const v = new Set(S.f[k]); if(c.checked) v.add(c.dataset.ldK); else v.delete(c.dataset.ldK); S.f[k] = [...v];
  }else S.f[c.dataset.ld] = c.value;
  if(c.dataset.ld === "tipo" || c.dataset.ld === "duracion" || c.hasAttribute("data-ld-lista")) repinta();
});
document.addEventListener("click", e => {
  const b = e.target.closest("[data-ld-guarda],[data-ld-prueba],[data-ld-cancela],[data-ld-edita],[data-ld-activa],[data-ld-refresca]");
  if(!b || !b.closest(".ldDesc")) return;
  if(b.hasAttribute("data-ld-guarda")) guarda();
  else if(b.hasAttribute("data-ld-prueba")) prueba();
  else if(b.hasAttribute("data-ld-cancela")){ S.editando = null; S.f = nuevo(); S.msg = ""; repinta(); }
  else if(b.hasAttribute("data-ld-edita")) edita(b.dataset.ldEdita);
  else if(b.hasAttribute("data-ld-activa")){
    const on = b.dataset.ldA === "1";
    if(!on && !confirm("¿Pausar " + codigoDe(b.dataset.ldActiva) + "? Quien lo escriba verá que ya no sirve.")) return;
    activa(b.dataset.ldActiva, on);
  }
  else { S.msg = ""; carga(); }
});
window.NuvoorDescuentos = {carga, vista, estado:S, calcula};
})();
