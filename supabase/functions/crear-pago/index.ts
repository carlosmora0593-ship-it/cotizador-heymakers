/* ------------------------------------------------------------------
   Lo mismo en las tres funciones. Va copiado adentro de cada archivo
   a propósito: cada función se pega sola en el tablero de Supabase y
   no debe depender de que exista otro archivo al lado.

   No se importa NADA. Ni la librería de Supabase. Todo se hace con
   fetch contra las direcciones que Supabase ya expone, porque una
   dependencia menos es una cosa menos que se rompa el día que algo
   cambie de versión.

   SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY las pone Supabase sola:
   no se escriben en ningún lado. La llave de servicio nunca sale de
   aquí, nunca viaja al navegador y nunca se pega en un archivo.
   ------------------------------------------------------------------ */

const SB = (Deno.env.get("SUPABASE_URL") || "").replace(/\/+$/, "");
const LLAVE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
  || Deno.env.get("SUPABASE_SERVICE_KEY")
  || "";

/* El cotizador se sirve desde GitHub Pages y la función vive en
   supabase.co: son dos direcciones distintas, así que el navegador
   pregunta primero "¿me dejas?". Esto es ese permiso. */
const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
};

function resp(code: number, cuerpo: unknown) {
  return new Response(JSON.stringify(cuerpo), {
    status: code,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

const CAB = {
  apikey: LLAVE,
  Authorization: "Bearer " + LLAVE,
  "Content-Type": "application/json",
};

const esc = (v: unknown) => encodeURIComponent(String(v ?? ""));

async function pide(ruta: string, opc: RequestInit & { prefer?: string } = {}) {
  const { prefer, ...resto } = opc;
  return await fetch(SB + "/rest/v1/" + ruta, {
    signal: AbortSignal.timeout(10000),
    ...resto,
    headers: { ...CAB, ...(prefer ? { Prefer: prefer } : {}) },
  });
}

async function filas(ruta: string): Promise<any[]> {
  const r = await pide(ruta);
  if (!r.ok) throw new Error("No se pudo consultar la cuenta de cobro");
  return await r.json();
}

async function una(ruta: string): Promise<any | null> {
  const f = await filas(ruta + (ruta.includes("?") ? "&" : "?") + "limit=1");
  return f.length ? f[0] : null;
}

/* Contar sin traerse las filas: PostgREST lo dice en la cabecera
   content-range, que viene como "0-4/5". El total es lo de después
   de la diagonal. */
async function cuantas(ruta: string): Promise<number> {
  const r = await pide(ruta, { prefer: "count=exact" });
  const n = Number((r.headers.get("content-range") || "").split("/")[1]);
  return Number.isFinite(n) ? n : 0;
}

async function graba(ruta: string, metodo: string, cuerpo?: unknown) {
  const r = await pide(ruta, {
    method: metodo,
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  if (!r.ok) {
    const t = await r.text();
    console.error("escritura", metodo, ruta, r.status, t);
    return { error: t };
  }
  return { error: null };
}

/* ¿Quién llama? El token de sesión que manda el navegador se lo
   preguntamos a Supabase: si contesta con un usuario, es válido; si
   no, no hay nada que hacer. Esta es la única autenticación que
   importa, y por eso estas funciones NO necesitan "Verify JWT"
   prendido: lo revisan ellas mismas. */
async function quienEres(token: string): Promise<any | null> {
  const r = await fetch(SB + "/auth/v1/user", {
    signal: AbortSignal.timeout(10000),
    headers: { apikey: LLAVE, Authorization: "Bearer " + token },
  });
  if (!r.ok) return null;
  try { const u = await r.json(); return u && u.id ? u : null; } catch { return null; }
}

/* ---------- Stripe, sin librería ----------
   La API de Stripe habla formularios, no JSON. Así que se arma el cuerpo
   como un formulario y se manda con fetch. Una dependencia menos.

   La llave secreta vive en los secretos de Supabase y no sale de aquí. */
const STRIPE = Deno.env.get("STRIPE_LLAVE") || "";

/* Stripe recibe objetos anidados como a[b][c]=valor. Esto aplana. */
function aForm(obj: any, prefijo = "", fuera: string[] = []): string[] {
  for (const [k, v] of Object.entries(obj).sort(([a], [b]) => a.localeCompare(b))) {
    if (v === undefined || v === null) continue;
    const llave = prefijo ? prefijo + "[" + k + "]" : k;
    if (typeof v === "object" && !Array.isArray(v)) aForm(v, llave, fuera);
    else if (Array.isArray(v)) v.forEach((x, i) => {
      if (typeof x === "object") aForm(x, llave + "[" + i + "]", fuera);
      else fuera.push(encodeURIComponent(llave + "[" + i + "]") + "=" + encodeURIComponent(String(x)));
    });
    else fuera.push(encodeURIComponent(llave) + "=" + encodeURIComponent(String(v)));
  }
  return fuera;
}

async function stripe(ruta: string, cuerpo?: any, metodo = "POST", idempotencia?: string) {
  const r = await fetch("https://api.stripe.com/v1/" + ruta, {
    signal: AbortSignal.timeout(10000),
    method: metodo,
    headers: {
      "Authorization": "Bearer " + STRIPE,
      "Content-Type": "application/x-www-form-urlencoded",
      /* Stripe fija la versión de su API por cuenta. Pedirla aquí evita que
         un cambio suyo nos mueva el piso sin avisar. */
      "Stripe-Version": "2024-06-20",
      ...(idempotencia ? { "Idempotency-Key": idempotencia } : {}),
    },
    body: cuerpo ? aForm(cuerpo).join("&") : undefined,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) {
    console.error("Stripe", ruta, r.status, d && d.error && d.error.message);
    const e = new Error((d && d.error && d.error.message) || "Stripe rechazó la petición") as Error & { status?: number };
    e.status = r.status;
    throw e;
  }
  return d;
}

/* Promoción de apertura: los primeros 3 meses con tarjeta. Los precios
   son más IVA (16 %), así que el descuento también lo lleva:
     Maker  $99 + IVA ($114.84) en vez de $199 + IVA ($230.84) → descuento $116.00
     Pro   $199 + IVA ($230.84) en vez de $499 + IVA ($578.84) → descuento $348.00
   Los cupones NO se crean desde aquí: Stripe está en modo real y cada cupón
   lo crea Carlos en su panel. Su id se guarda en los secretos de Supabase
   STRIPE_CUPON_MAKER y STRIPE_CUPON_PRO. Sin cupón configurado no se cobra
   la promoción: se avisa y no se abre ningún pago. */
const PROMO_MAKER = { secreto: "STRIPE_CUPON_MAKER", descuento: 11600, nombre: "Apertura Maker: $99 + IVA los primeros 3 meses" };
const PROMO_PRO = { secreto: "STRIPE_CUPON_PRO", descuento: 34800, nombre: "Apertura Pro: $199 + IVA los primeros 3 meses" };

/* Los precios viven AQUÍ, en el servidor, y no se leen de lo que manda el
   navegador: si el monto viniera del navegador, cualquiera contrataría el
   plan Pro por un peso.

   Van en centavos porque así los pide Stripe. */
/* Dos planes, iguales en Imprenta, Restaurant y Store (planes 2026):
     Maker            $199 + IVA al mes ($230.84) · anual $1,990 + IVA ($2,308.40) · 1 sucursal · 5 usuarios · 30 timbres
     Pro              $499 + IVA al mes ($578.84) · anual $4,990 + IVA ($5,788.40) · 1 sucursal · usuarios sin tope · 200 timbres
     Multisucursal se suma a cualquiera de los dos (SUCURSAL_EXTRA, abajo).
   Lo que se cobra (y lo que está aquí) es el total con IVA.
   Las claves llevan _v2 para no confundirlas con los precios anteriores en
   los recibos viejos. El anual sigue la regla de antes: diez meses. */
const PLANES: Record<string, { nombre: string; mensual: number; anual: number; promo: { secreto: string; descuento: number; nombre: string } }> = {
  imprenta_maker_v2:   { nombre: "Nuvoor Imprenta · Maker", mensual: 23084, anual: 230840, promo: PROMO_MAKER },
  imprenta_pro_v2:     { nombre: "Nuvoor Imprenta · Pro", mensual: 57884, anual: 578840, promo: PROMO_PRO },
  restaurant_maker_v2: { nombre: "Nuvoor Restaurant · Maker", mensual: 23084, anual: 230840, promo: PROMO_MAKER },
  restaurant_pro_v2:   { nombre: "Nuvoor Restaurant · Pro", mensual: 57884, anual: 578840, promo: PROMO_PRO },
  store_maker_v2:      { nombre: "Nuvoor Store · Maker", mensual: 23084, anual: 230840, promo: PROMO_MAKER },
  store_pro_v2:        { nombre: "Nuvoor Store · Pro", mensual: 57884, anual: 578840, promo: PROMO_PRO },
};
/* Lo que mandaba una pantalla vieja (todavía en caché) se lleva al plan
   nuevo que le corresponde. Estándar → Maker; Multiempresa → Pro. */
const ALIAS_PLAN: Record<string, string> = {
  imprenta_basico: "imprenta_maker_v2", imprenta_maker: "imprenta_maker_v2", imprenta_pro: "imprenta_pro_v2",
  taller_basico: "imprenta_maker_v2", taller_maker: "imprenta_maker_v2", taller_pro: "imprenta_pro_v2",
  restaurant_estandar: "restaurant_maker_v2", restaurant_multi: "restaurant_pro_v2",
  rest_normal: "restaurant_maker_v2", rest_multi: "restaurant_pro_v2",
  store_estandar: "store_maker_v2", store_multi: "store_pro_v2",
  tienda_normal: "store_maker_v2", tienda_multi: "store_pro_v2",
};
const PLAN_PRODUCTO: Record<string, Record<string, string>> = {
  taller: { maker: "imprenta_maker_v2", pro: "imprenta_pro_v2", basico: "imprenta_maker_v2" },
  restaurant: { maker: "restaurant_maker_v2", pro: "restaurant_pro_v2", basico: "restaurant_maker_v2", multiempresa: "restaurant_pro_v2" },
  tiendita: { maker: "store_maker_v2", pro: "store_pro_v2", basico: "store_maker_v2", multiempresa: "store_pro_v2" },
};
const PRODUCTO_PLAN: Record<string, string> = {
  imprenta_maker_v2: "taller", imprenta_pro_v2: "taller",
  restaurant_maker_v2: "restaurant", restaurant_pro_v2: "restaurant",
  store_maker_v2: "tiendita", store_pro_v2: "tiendita",
};
function productoCanonico(v: string) {
  const x = String(v || "").toLowerCase();
  return x === "imprenta" ? "taller" : x === "store" ? "tiendita" : x;
}
function urlVuelta(sitio: string, cuentaId: string, producto: string, app: string, pago: string) {
  if (producto === "taller") {
    const u = new URL("/", sitio);
    u.searchParams.set("pago", pago); u.searchParams.set("cuenta", cuentaId); u.searchParams.set("producto", "taller");
    u.hash = "suscResumen";
    if (app === "android") u.searchParams.set("app", "android");
    return u.toString();
  }
  const u = new URL("/acceso.html", sitio);
  u.searchParams.set("planes", "1"); u.searchParams.set("gestion", "1");
  u.searchParams.set("producto", producto); u.searchParams.set("cuenta", cuentaId); u.searchParams.set("pago", pago);
  if (app === "android") u.searchParams.set("app", "android");
  return u.toString();
}
/* Lee el cupón que Carlos creó en Stripe. Nunca lo crea ni lo cambia. */
/* Complemento Multisucursal (24 dic 2026): hasta 4 sucursales además de la
   principal. Por sucursal, más IVA: Maker $149 al mes ($1,490 al año) y Pro
   $298 ($2,980 al año). Aquí va el total con IVA, como en PLANES. El anual
   sigue la regla de 10 meses de los planes. */
const SUCURSAL_EXTRA: Record<"maker" | "pro", { mensual: number; anual: number }> = {
  maker: { mensual: 17284, anual: 172840 },
  pro: { mensual: 34568, anual: 345680 },
};
const MAX_SUCURSALES = 4;
function nivelSucursal(clave: string): "maker" | "pro" | null {
  if (/_pro_v2$/.test(clave)) return "pro";
  if (/_maker_v2$/.test(clave)) return "maker";
  return null;
}
function leeSucursales(v: unknown): number | null {
  if (v === undefined || v === null || v === "") return 0;
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 && n <= MAX_SUCURSALES ? n : null;
}

async function leeCupon(promo: { secreto: string; descuento: number; nombre: string }) {
  const id = (Deno.env.get(promo.secreto) || "").trim();
  if (!id) throw new Error("La promoción de apertura todavía no está lista. Intenta más tarde o elige el pago anual.");
  const c = await stripe("coupons/" + encodeURIComponent(id), undefined, "GET");
  if (c.amount_off !== promo.descuento || c.currency !== "mxn" || c.duration !== "repeating" || c.duration_in_months !== 3 || c.valid === false)
    throw new Error("El cupón de apertura requiere revisión antes de cobrar.");
  return c;
}

/* ---------- Códigos de descuento (SQL 62, se crean en el Lab) ----------
   El navegador sólo manda el texto del código. Si sirve, cuánto descuenta y
   si el total se puede cobrar lo decide la base (nuvoor_descuento_revisa).
   Aquí sólo se crea en Stripe el cupón con ese monto exacto, para que su
   pantalla de pago enseñe el descuento y la factura lo traiga. */
function nivelDe(clave: string) {
  if (/_pro(_v2)?$|_multi$/.test(clave)) return "pro";
  if (/_maker(_v2)?$/.test(clave)) return "maker";
  return "basico";
}
function limpiaCodigo(v: unknown) {
  const c = String(v ?? "").trim().toUpperCase();
  return /^[A-Z0-9][A-Z0-9-]{2,23}$/.test(c) ? c : c ? "?" : "";
}
async function revisaCodigo(codigo: string, cuentaId: string, producto: string, clave: string,
                            periodo: string, metodo: string, monto: number, reservar: boolean) {
  if (codigo === "?") return { ok: false, motivo: "Ese código no existe o ya no está disponible." };
  const r = await pide("rpc/nuvoor_descuento_revisa", { method: "POST", body: JSON.stringify({
    p_codigo: codigo, p_cuenta: cuentaId, p_producto: producto, p_nivel: nivelDe(clave), p_plan: clave,
    p_ciclo: periodo, p_forma: metodo, p_centavos: monto, p_reservar: reservar,
  }) });
  if (r.status === 404) return { ok: false, motivo: "Los códigos de descuento todavía no están activos." };
  if (!r.ok) throw new Error("No se pudo revisar el código de descuento.");
  return await r.json();
}
async function aseguraCuponCodigo(d: any, recurrente: boolean) {
  const descuento = Number(d.descuento);
  if (!Number.isInteger(descuento) || descuento <= 0) throw new Error("Descuento inválido");
  const duracion = !recurrente || d.duracion === "una_vez" ? "once" : d.duracion === "meses" ? "repeating" : "forever";
  const meses = duracion === "repeating" ? Number(d.meses) : undefined;
  const id = ("nvd-" + d.codigo + "-" + descuento + "-" + duracion + (meses ? meses : "")).toLowerCase().replace(/[^a-z0-9-]/g, "");
  const valida = (c: any) => {
    if (c.amount_off !== descuento || c.currency !== "mxn" || c.duration !== duracion ||
        (meses ? c.duration_in_months !== meses : false) || c.valid === false)
      throw new Error("El cupón del código requiere revisión antes de cobrar.");
    return c;
  };
  try { return valida(await stripe("coupons/" + id, undefined, "GET")); }
  catch (e) { if ((e as Error & {status?:number}).status !== 404) throw e; }
  const nombre = d.tipo === "porcentaje" ? "Código " + d.codigo + " (" + Number(d.valor) + "%)" : "Código " + d.codigo;
  try {
    return valida(await stripe("coupons", {
      id, amount_off: descuento, currency: "mxn", duration: duracion,
      duration_in_months: meses, name: nombre.slice(0, 40),
    }));
  } catch (e) {
    try { return valida(await stripe("coupons/" + id, undefined, "GET")); }
    catch (_) { throw e; }
  }
}

/* ==================================================================
   crear-pago
   Devuelve la dirección de la página de cobro de Stripe. Tres formas:

     tarjeta       suscripción de verdad: se guarda la tarjeta y se cobra
                   sola cada mes. Esto es lo que se siente como Netflix.
     oxxo          un pago suelto, en efectivo, que suma un mes.
     transferencia no pasa por Stripe: se le enseñan los datos bancarios
       y lo registra el equipo de Nuvoor. Un año de golpe, sin
                   comisión de nadie.
   ================================================================== */

async function rpc(nombre: string, datos: any) {
  const r = await pide("rpc/" + nombre, { method: "POST", body: JSON.stringify(datos) });
  if (!r.ok) throw new Error("No se pudo guardar la operación de cobro. Revisa las migraciones 18, 22 y 23.");
  return r.status === 204 ? null : await r.json();
}


/* ==================================================================
   Paquetes de timbres
   El precio y la cantidad salen de la base (Productos y servicios del
   Lab, tipo «timbres»), nunca del navegador. Se cobra una vez; el aviso
   de Stripe (webhook-stripe) abona el saldo, que no caduca.
   ================================================================== */
async function vendeTimbres(cuentaId: string, clave: string, metodo: "tarjeta" | "oxxo", productoSolicitado: string, app: string) {
  const cuenta = await una("cuentas?select=producto,plan,estado,vence,stripe_cliente&id=eq." + esc(cuentaId));
  if (!cuenta) return resp(404, { error: "No se encontró el negocio elegido" });
  if (cuenta.estado !== "activa" || !cuenta.plan || cuenta.plan === "ninguno" || (cuenta.vence && new Date(cuenta.vence) <= new Date()))
    return resp(409, { error: "Tu plan necesita estar activo para comprar timbres." });
  const productoCuenta = productoCanonico(cuenta.producto || "taller");
  if (productoSolicitado && productoCanonico(productoSolicitado) !== productoCuenta)
    return resp(400, { error: "El producto elegido no corresponde a este negocio" });
  const paquetes = await rpc("timbres_paquetes", {});
  const paq = (Array.isArray(paquetes) ? paquetes : []).find((x: any) => x && x.clave === clave);
  if (!paq || !(paq.cantidad > 0) || !(paq.precio_centavos > 0)) return resp(400, { error: "Ese paquete de timbres no está disponible." });

  const sitio = (Deno.env.get("SITIO_URL") || "https://app.nuvoor.mx").replace(/\/+$/, "");
  if (sitio !== "https://app.nuvoor.mx") return resp(500, { error: "SITIO_URL debe ser https://app.nuvoor.mx" });
  let cliente = cuenta.stripe_cliente;
  if (!cliente) {
    const c = await stripe("customers", { metadata: { cuenta_id: cuentaId } }, "POST", "nuvoor-cliente-" + cuentaId);
    cliente = c.id;
    const guardado = await graba("cuentas?id=eq." + esc(cuentaId), "PATCH", { stripe_cliente: cliente });
    if (guardado.error) throw new Error("No se pudo guardar el cliente de Stripe. No se abrió ningún cobro.");
  }
  const meta = { cuenta_id: cuentaId, tipo: "timbres", paquete: paq.clave, cantidad: String(paq.cantidad), centavos: String(paq.precio_centavos) };
  const sesion = await stripe("checkout/sessions", {
    customer: cliente,
    locale: "es-419",
    mode: "payment",
    payment_method_types: [metodo === "oxxo" ? "oxxo" : "card"],
    success_url: urlVuelta(sitio, cuentaId, productoCuenta, app, "timbres").replace(/(#|$)/, "&sesion={CHECKOUT_SESSION_ID}$1"),
    cancel_url: urlVuelta(sitio, cuentaId, productoCuenta, app, "cancelado"),
    client_reference_id: cuentaId,
    metadata: meta,
    payment_intent_data: { metadata: meta },
    line_items: [{
      quantity: 1,
      price_data: { currency: "mxn", unit_amount: paq.precio_centavos, product_data: { name: "Nuvoor · " + paq.cantidad + " timbres adicionales" } },
    }],
    expires_at: Math.floor(Date.now() / 1000) + 3600,
  }, "POST", "nuvoor-timbres-" + crypto.randomUUID());
  return resp(200, { forma: metodo, url: sesion.url, id: sesion.id });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return resp(405, { error: "Método no permitido" });

  let turno: { p_cuenta: string; p_token: string } | null = null;
  try {
    const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    if (!token) return resp(401, { error: "Falta la sesión" });

    let datos: any = {};
    try { datos = await req.json(); } catch { datos = {}; }
    const { plan: planSolicitado, ciclo, forma, producto: productoSolicitado, cuenta_id: cuentaSolicitada, app } = datos;
    const codigo = limpiaCodigo(datos.codigo);
    const soloRevisar = datos.revisar_codigo === true;
    const metodo = ["tarjeta", "oxxo", "transferencia"].includes(forma) ? forma : "tarjeta";

    const user = await quienEres(token);
    if (!user) return resp(401, { error: "Sesión no válida" });

    const perfil = await una("perfiles?select=cuenta_id,cuenta_activa,rol&id=eq." + esc(user.id));
    if (!perfil) return resp(404, { error: "La cuenta no existe todavía" });
    const cuentaId = cuentaSolicitada || perfil.cuenta_activa || perfil.cuenta_id;
    if (!cuentaId) return resp(404, { error: "La cuenta no existe todavía" });

    /* Contratar no es cualquier cosa: sólo el administrador de ESA empresa. */
    const mem = await una("membresias?select=rol&usuario_id=eq." + esc(user.id) + "&cuenta_id=eq." + esc(cuentaId));
    if (!mem && perfil.cuenta_id !== cuentaId)
      return resp(403, { error: "No tienes acceso a este negocio" });
    const miRol = (mem && mem.rol) || perfil.rol || "";
    if (miRol !== "admin" && miRol !== "dueno") {
      return resp(403, { error: "Solo un administrador puede contratar o cambiar el plan" });
    }

    /* ---- Paquete de timbres: un pago suelto, no una suscripción ---- */
    if (datos.tipo === "timbres") return await vendeTimbres(cuentaId, String(datos.paquete || ""), forma === "oxxo" ? "oxxo" : "tarjeta", productoSolicitado, app || "");

    const llaveTurno = { p_cuenta: cuentaId, p_token: crypto.randomUUID() };
    if (!await rpc("stripe_toma", llaveTurno)) return resp(409, { error: "Hay un cobro en proceso. Espera unos segundos e intenta de nuevo." });
    turno = llaveTurno;
    const cuenta = await una("cuentas?select=producto,plan,vence,stripe_cliente,stripe_suscripcion,nombre,pago_previo,principal_id&id=eq." + esc(cuentaId));
    if (!cuenta) return resp(404, { error: "No se encontró el negocio elegido" });
    const productoCuenta = productoCanonico(cuenta.producto || "");
    const productoPedido = productoCanonico(productoSolicitado || productoCuenta);
    if (!productoCuenta || productoPedido !== productoCuenta)
      return resp(400, { error: "El producto elegido no corresponde a este negocio" });
    const clave = PLANES[planSolicitado] ? planSolicitado :
      ALIAS_PLAN[planSolicitado] || (PLAN_PRODUCTO[productoCuenta] || {})[planSolicitado] || "";
    const P = PLANES[clave];
    if (!P || PRODUCTO_PLAN[clave] !== productoCuenta) return resp(400, { error: "Plan desconocido para este negocio" });
    /* Transferencia es anual según la opción comercial; el navegador no
       puede convertirla en un cobro mensual ni alterar el monto. */
    const periodo = metodo === "transferencia" ? "anual" :
      metodo === "oxxo" ? "mensual" : (ciclo === "anual" ? "anual" : "mensual");
    const monto = periodo === "anual" ? P.anual : P.mensual;
    /* Sucursales del complemento: sólo en los planes 2026 y desde la principal. */
    const sucursales = leeSucursales(datos.sucursales);
    if (sucursales === null) return resp(400, { error: "Elige de 0 a 4 sucursales adicionales." });
    const nivel = nivelSucursal(clave);
    if (sucursales > 0 && !nivel) return resp(400, { error: "El complemento Multisucursal es para los planes Maker y Pro." });
    if (sucursales > 0 && cuenta.principal_id) return resp(409, { error: "Esta es una sucursal: contrata el complemento desde el negocio principal." });
    const porSucursal = nivel ? SUCURSAL_EXTRA[nivel][periodo === "anual" ? "anual" : "mensual"] : 0;
    const extra = sucursales * porSucursal;
    const total = monto + extra;

    if (codigo && metodo === "transferencia")
      return resp(400, { error: "Los códigos de descuento aplican con tarjeta u OXXO." });
    /* Sólo enseñar cuánto quedaría, sin abrir Stripe ni apartar el código. */
    if (soloRevisar) {
      if (!codigo) return resp(400, { error: "Escribe el código." });
      const d = await revisaCodigo(codigo, cuentaId, productoCuenta, clave, periodo, metodo, monto, false);
      if (!d.ok) return resp(200, { ok: false, motivo: d.motivo });
      return resp(200, { ok: true, codigo: d.codigo, original: total / 100, descuento: d.descuento / 100, total: (d.total + extra) / 100,
        duracion: metodo === "oxxo" ? "una_vez" : d.duracion, meses: d.meses, ciclo: periodo });
    }

    // Incluso si el webhook tarda, Stripe impide contratar otra suscripción.
    if (cuenta.stripe_cliente) {
      const subs = await stripe("subscriptions?customer=" + esc(cuenta.stripe_cliente) + "&status=all&limit=100", undefined, "GET");
      if (!Array.isArray(subs.data)) throw new Error("No se pudo comprobar la suscripción actual");
      if (subs.has_more || (subs.data || []).some((s: any) => !["canceled", "incomplete_expired"].includes(s.status)))
        return resp(409, { error: "Ya tienes una suscripción. Usa Administrar mi suscripción para actualizar tu tarjeta o cancelarla; para cambiar de plan o sumar sucursales contacta a Nuvoor." });
    }

    const control = await una("stripe_control?select=intento&cuenta_id=eq." + esc(cuentaId));
    const huella = [clave, periodo, metodo, app === "android" ? "android" : "web", codigo, sucursales].join(":");
    let intento = control && control.intento;
    if (intento) {
      // Recuperar la respuesta perdida con el mismo cuerpo y clave antes de permitir otro intento.
      let anterior = intento.sesion ? await stripe("checkout/sessions/" + esc(intento.sesion), undefined, "GET") : null;
      if (!anterior) {
        if (Date.now() - intento.creado > 23 * 3600000) return resp(409, { error: "Hay un intento pendiente de revisar. Contacta a Nuvoor antes de volver a pagar." });
        anterior = await stripe("checkout/sessions", intento.cuerpo, "POST", intento.clave);
        intento.sesion = anterior.id;
        await rpc("stripe_intento", { ...turno, p_intento: intento });
      }
      if (!["open", "complete", "expired"].includes(anterior.status)) throw new Error("No se pudo comprobar el intento de pago anterior");
      if (anterior.status === "complete") {
        const aplicado = await una("stripe_entregas?select=evento&sesion=eq." + esc(anterior.id));
        const suscripcionTerminada = anterior.mode === "subscription" && !!cuenta.stripe_suscripcion;
        let ticketVencido = false;
        if (anterior.mode === "payment" && anterior.payment_status !== "paid" && anterior.payment_intent) {
          const pi = await stripe("payment_intents/" + esc(typeof anterior.payment_intent === "string" ? anterior.payment_intent : anterior.payment_intent.id), undefined, "GET");
          ticketVencido = ["canceled", "requires_payment_method"].includes(pi.status);
        }
        if (!aplicado && !suscripcionTerminada && !ticketVencido) return resp(409, { error: "El pago anterior se está confirmando. No vuelvas a pagar mientras llega el aviso." });
      }
      if (anterior.status === "open" && intento.huella === huella)
        return resp(200, { forma: metodo, url: anterior.url, id: anterior.id });
      if (anterior.status === "open") await stripe("checkout/sessions/" + esc(anterior.id) + "/expire");
      await rpc("stripe_intento", { ...turno, p_intento: null });
    }

    /* ---- transferencia: ni Stripe se entera ---- */
    if (metodo === "transferencia") {
      const banco = String(Deno.env.get("DATOS_BANCO") || "").trim();
      if (!banco) return resp(503, { error: "La transferencia todavía no está configurada. Elige tarjeta u OXXO." });
      const ref = "NV-" + String(cuentaId).slice(0, 6).toUpperCase() + "-" + crypto.randomUUID().slice(0, 6).toUpperCase();
      const guardado = await graba("pagos_pendientes", "POST", {
        cuenta_id: cuentaId, plan: clave, ciclo: periodo, monto: total / 100, sucursales,
        referencia: ref, forma: "transferencia", estado: "esperando",
      });
      if (guardado.error) return resp(500, { error: "No pudimos registrar la transferencia. Intenta de nuevo." });
      return resp(200, {
        forma: "transferencia",
        referencia: ref,
        monto: total / 100,
        banco,
        aviso: "Haz la transferencia y mándanos el comprobante. En cuanto entre, tu cuenta queda activa por " +
               (periodo === "anual" ? "un año" : "un mes") + ".",
      });
    }

    const sitio = (Deno.env.get("SITIO_URL") || "https://app.nuvoor.mx").replace(/\/+$/, "");
    if (sitio !== "https://app.nuvoor.mx") return resp(500, { error: "SITIO_URL debe ser https://app.nuvoor.mx" });

    /* El cliente de Stripe se crea una sola vez por cuenta y se guarda: así
       la tarjeta que registre hoy sigue sirviendo el año que entra, y el
       portal de abajo sabe de quién es. */
    let cliente = cuenta && cuenta.stripe_cliente;
    if (!cliente) {
      const c = await stripe("customers", {
        metadata: { cuenta_id: cuentaId },
      }, "POST", "nuvoor-cliente-" + cuentaId);
      cliente = c.id;
      const guardado = await graba("cuentas?id=eq." + esc(cuentaId), "PATCH", { stripe_cliente: cliente });
      if (guardado.error) throw new Error("No se pudo guardar el cliente de Stripe. No se abrió ningún cobro.");
    }

    /* El código se revisa otra vez y se aparta justo antes de abrir Stripe. */
    let conCodigo: any = null;
    if (codigo) {
      conCodigo = await revisaCodigo(codigo, cuentaId, productoCuenta, clave, periodo, metodo, monto, true);
      if (!conCodigo.ok) return resp(400, { error: conCodigo.motivo || "Ese código no se puede usar." });
    }
    const metaCodigo = conCodigo ? { codigo: conCodigo.codigo, original: String(monto), total_codigo: String(conCodigo.total) } : {};

    const comun = {
      customer: cliente,
      locale: "es-419",
      success_url: urlVuelta(sitio, cuentaId, productoCuenta, app || "", "ok").replace(/(#|$)/, "&sesion={CHECKOUT_SESSION_ID}$1"),
      cancel_url: urlVuelta(sitio, cuentaId, productoCuenta, app || "", "cancelado"),
      client_reference_id: cuentaId,
      metadata: { cuenta_id: cuentaId, plan: clave, ciclo: periodo, sucursales: String(sucursales), ...metaCodigo },
    };
    const lineaSucursales = (recurrente: boolean) => sucursales > 0 ? [{
      quantity: sucursales,
      price_data: {
        currency: "mxn",
        unit_amount: porSucursal,
        ...(recurrente ? { recurring: { interval: periodo === "anual" ? "year" : "month" } } : {}),
        product_data: { name: "Nuvoor · Multisucursal, sucursal adicional" + (recurrente ? "" : " · " + (periodo === "anual" ? "un año" : "un mes")) },
      },
    }] : [];

    let cuerpo: any;
    if (metodo === "oxxo") {
      /* OXXO no sabe cobrar solo cada mes: es un pago suelto. Suma un
         periodo y se acabó. Por eso el de tarjeta es el bueno. */
      cuerpo = {
        ...comun,
        mode: "payment",
        payment_method_types: ["oxxo"],
        line_items: [{
          quantity: 1,
          price_data: {
            currency: "mxn",
            unit_amount: monto,
            product_data: { name: P.nombre + " · " + (periodo === "anual" ? "un año" : "un mes") },
          },
        }, ...lineaSucursales(false)],
        payment_intent_data: { metadata: { cuenta_id: cuentaId, plan: clave, ciclo: periodo, suelto: "si", sucursales: String(sucursales), ...metaCodigo } },
      };
      if (conCodigo) cuerpo.discounts = [{ coupon: (await aseguraCuponCodigo(conCodigo, false)).id }];
    } else {
      const suscripcion: Record<string, unknown> = {
        metadata: { cuenta_id: cuentaId, plan: clave, ciclo: periodo, sucursales: String(sucursales), ...(conCodigo ? { codigo: conCodigo.codigo } : {}) },
      };
      /* Sólo la primera vez que el negocio paga: si ya pagó antes o ya tuvo
         un plan de paga, no vuelve a tocarle la promoción. */
      const esPromo = periodo === "mensual" &&
        !cuenta.pago_previo && !cuenta.stripe_suscripcion && !["basico", "maker", "pro", "multiempresa"].includes(cuenta.plan || "");
      let descuentos;
      /* Stripe acepta un solo cupón: si el cliente trae código, ése sustituye a la promoción. */
      if (conCodigo) descuentos = [{ coupon: (await aseguraCuponCodigo(conCodigo, true)).id }];
      else if (esPromo) {
        const cupon = await leeCupon(P.promo);
        descuentos = [{ coupon: cupon.id }];
      }
      const vencePrueba = cuenta.plan === "prueba" && cuenta.vence ? new Date(cuenta.vence) : null;
      const quedan = vencePrueba ? Math.floor((vencePrueba.getTime() - Date.now()) / 1000) : 0;
      /* Con código se cobra hoy: un cupón «sólo el primer cobro» se gastaría en la
         factura de $0 de la prueba. */
      if (!conCodigo && quedan >= 48 * 60 * 60 + 120) suscripcion.trial_end = Math.floor(vencePrueba!.getTime() / 1000);
      cuerpo = {
        ...comun,
        mode: "subscription",
        payment_method_types: ["card"],
        line_items: [{
          quantity: 1,
          price_data: {
            currency: "mxn",
            unit_amount: monto,
            recurring: { interval: periodo === "anual" ? "year" : "month" },
            product_data: { name: P.nombre },
          },
        }, ...lineaSucursales(true)],
        subscription_data: suscripcion,
        discounts: descuentos,
      };
    }

    // Caduca antes del límite de 24 h de las claves idempotentes de Stripe.
    cuerpo.expires_at = Math.floor(Date.now() / 1000) + 3600;
    intento = { clave: "nuvoor-checkout-" + crypto.randomUUID(), huella, creado: Date.now(), cuerpo };
    await rpc("stripe_intento", { ...turno, p_intento: intento });
    const sesion = await stripe("checkout/sessions", cuerpo, "POST", intento.clave);
    intento.sesion = sesion.id;
    await rpc("stripe_intento", { ...turno, p_intento: intento });
    if (conCodigo && conCodigo.reserva) {
      try { await rpc("nuvoor_descuento_liga", { p_reserva: conCodigo.reserva, p_sesion: sesion.id }); }
      catch (e) { console.error("no se ligó el código a la sesión", (e as Error).message); }
    }

    return resp(200, { forma: metodo, url: sesion.url, id: sesion.id });
  } catch (e) {
    console.error(e);
    return resp(500, { error: (e && (e as Error).message) || "Error inesperado al crear el cobro" });
  } finally {
    if (turno) try { await rpc("stripe_suelta", turno); } catch (_) { /* vence solo a los 2 minutos */ }
  }
});
