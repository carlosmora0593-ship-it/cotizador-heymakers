import { abreLugares } from "./lugar.js";
import { desdeIA, quien } from "./quien.js";

const SITIOS = new Set(["https://nuvoor.mx", "https://www.nuvoor.mx"]);
const PUNTO = Uint8Array.from(atob("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"), (c) => c.charCodeAt(0));

const pagina = (p) => { const t = String(p || "/").split(/[?#]/)[0].slice(0, 80); return /^\/[\w\-./]*$/.test(t) ? t : "/"; };
const sitio = (o) => { const t = String(o || "").trim().toLowerCase().replace(/^www\./, "").slice(0, 80); return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(t) ? t : ""; };
const ficha = (t) => String(t).toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30);

/* La IP real la pone Cloudflare, que está enfrente de Supabase. En x-forwarded-for
   lo primero lo puede inventar quien llama, así que se lee de atrás para adelante. */
function direccion(h, lugares) {
  const lista = [h.get("cf-connecting-ip"), ...String(h.get("x-forwarded-for") || "").split(",").reverse()];
  for (const ip of lista) { const l = ip && lugares.busca(ip); if (l) return l; }
  return null;
}

export function atiende({ url, llave, lugares: b64, pide = fetch }) {
  let cargando = null;
  const lugares = () => (cargando ||= abreLugares(b64).catch((e) => { cargando = null; throw e; }));
  const raiz = url.replace(/\/+$/, "");

  return async (req) => {
    const origen = req.headers.get("origin") || "", deCasa = SITIOS.has(origen);
    const cab = { "Access-Control-Allow-Origin": deCasa ? origen : "https://nuvoor.mx", "Vary": "Origin", "Cache-Control": "no-store" };
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...cab, "Access-Control-Allow-Methods": "POST, GET", "Access-Control-Allow-Headers": "content-type, apikey, authorization" } });
    const imagen = req.method === "GET";
    const listo = (ok) => imagen ? new Response(PUNTO, { headers: { ...cab, "Content-Type": "image/gif" } }) : new Response(null, { status: ok ? 204 : 503, headers: cab });
    if (!imagen && req.method !== "POST") return new Response(null, { status: 405, headers: cab });

    try {
      let c = {};
      if (imagen) c = { p: new URL(req.url).searchParams.get("p") };
      else {
        if (!deCasa) return new Response(null, { status: 403, headers: cab });
        const texto = await req.text(); if (texto.length > 1000) return new Response(null, { status: 413, headers: cab });
        c = JSON.parse(texto) || {};
      }
      const l = direccion(req.headers, await lugares()) || { pais: "", region: "", ciudad: "", nube: false };
      const cf = (req.headers.get("cf-ipcountry") || "").toUpperCase();
      if (/^[A-Z]{2}$/.test(cf) && cf !== "XX" && cf !== l.pais) { l.pais = cf; l.region = l.ciudad = ""; }
      const q = quien({ ua: req.headers.get("user-agent"), firma: req.headers.get("signature-agent"), manejado: c.w === 1, nube: l.nube });
      const robot = q.tipo === "robot" || q.tipo === "robot_ia";
      /* Sin JavaScript no hay número de visitante: si no dijo ser robot, no hay cómo contarlo sin su IP. */
      if (imagen && !robot) return listo(true);
      const de = sitio(c.o), porLiga = !de && desdeIA(c.u) ? sitio(c.u) : "";
      const r = await pide(raiz + "/rest/v1/rpc/registra_visita", {
        method: "POST",
        headers: { "apikey": llave, "Authorization": "Bearer " + llave, "Content-Type": "application/json" },
        body: JSON.stringify({ p: {
          visitante: robot ? "robot-" + ficha(q.agente) : String(c.v || ""), pagina: pagina(c.p), origen: de || porLiga || null,
          pais: l.pais || null, region: l.region || null, ciudad: l.ciudad || null, tipo: q.tipo, agente: q.agente || null, senal: q.senal || null } }),
      });
      if (!r.ok) console.error("visita: la base contestó " + r.status);
      return listo(r.ok);
    } catch (e) {
      console.error("visita: " + ((e && e.message) || e));
      return listo(false);
    }
  };
}
