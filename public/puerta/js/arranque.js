/* Nuvoor · primer arranque. El alta deja una marca con lo que contestó la persona; el sistema la lee una sola vez,
   antes de cargar sus datos, y empieza con la carta, las mesas o los servicios de ese giro.
   No dibuja nada y nunca toca un negocio que ya tenga algo guardado, aquí o en la nube. */
(function (w) {
  "use strict";
  const LLAVE = "nuvoor_arranque", uid = () => "a" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const lee = () => { try { return JSON.parse(w.localStorage.getItem(LLAVE) || "null"); } catch (e) { return null; } };
  const quita = () => { const m = lee(); try { if (m) w.localStorage.setItem("nuvoor_tutorial_nuevo", String(m.cuenta)); w.localStorage.removeItem(LLAVE); } catch (e) { } };
  const marca = (cuenta, sis) => { const m = lee(); return m && String(m.cuenta) === String(cuenta) && m.sis === sis ? m : null; };
  /* ¿la nube de este negocio está vacía? Si no se puede saber, no se toca nada. */
  async function vacia(sb, cuenta, prefijo) { try { let q = sb.from("documentos").select("doc_id").eq("cuenta_id", cuenta); if (prefijo) q = q.like("coleccion", prefijo + "%"); const { data, error } = await q.limit(1); return !error && Array.isArray(data) && !data.length; } catch (e) { return false; } }
  const api = {
    marca, quita, vacia,
    /* Restaurant: carta del giro, mesas sólo si atiende en mesas, y los datos del negocio para el ticket */
    async restaurant(info, sb) {
      const m = marca(info.accountId, "restaurant"); if (!m || info.personal) return false;
      const LS = "makersrest_v1_c_" + String(info.accountId).replace(/[^a-zA-Z0-9_-]/g, ""), hay = (k) => w.localStorage.getItem(LS + "_" + k) !== null;
      if (["menu", "mesas", "comandas", "P"].some(hay) || !(await vacia(sb, info.accountId, "rest_"))) { quita(); return false; }
      const cats = [], plats = [];
      (m.carta || []).forEach((x) => { let c = cats.find((y) => y.nombre === x.c); if (!c) cats.push(c = { id: uid(), nombre: x.c, orden: (cats.length + 1) * 10 }); plats.push({ id: uid(), catId: c.id, nombre: x.n, precio: Number(x.p) || 0, costo: 0, mods: [], activo: true }); });
      const pon = (k, v) => w.localStorage.setItem(LS + "_" + k, JSON.stringify(v));
      try {
        if (plats.length) pon("menu", { cats, grupos: [], plats });
        if (!(m.atiende || []).includes("mesas")) { pon("mesas", []); pon("decor", []); }
        pon("P", { negocio: { nombre: m.nombre || info.accountName || "Mi restaurante", tel: m.tel || "", dir: m.dir || "", logo: "" }, iva: m.iva == null ? 16 : m.iva });
        w.localStorage.setItem(LS + "_nube_migracion_v1", "si"); /* ya se sabe que se empieza con esto: no se pregunta */
      } catch (e) { return false; }
      quita(); return true;
    },
    /* Store: catálogo del giro y, si atiende con cita, la agenda encendida. Los productos quedan como ejemplo hasta que la persona los edita. */
    async tiendita(cuenta, sb) {
      const m = marca(cuenta.id, "tiendita"); if (!m) return false;
      const k = "makers-tiendita-v1:" + cuenta.id;
      if (w.localStorage.getItem(k) !== null || !(await vacia(sb, cuenta.id))) { quita(); return false; }
      const g = m.giros || [], ya = new Date().toISOString(), cita = (m.atiende || []).includes("cita") || g.includes("citas");
      const products = (m.carta || []).map((x) => ({ id: uid(), name: x.n, code: "", category: x.c, price: Number(x.p) || 0, cost: 0, stock: m.ejemplo === false && !x.s ? 12 : 0, min: 0, unit: "pza", emoji: x.s ? "✂️" : "🛍️", kind: x.s ? "servicio" : "producto", ...(x.s ? { duration: 30 } : {}), sample: m.ejemplo !== false, updatedAt: ya }));
      try { w.localStorage.setItem(k, JSON.stringify({ ...(products.length ? { products } : {}), settings: { businessName: m.nombre || cuenta.name || "", businessType: cita ? (g.length > 1 ? "mixto" : "barberia") : "abarrotes", appointmentsEnabled: cita, bookingWhatsapp: m.tel || "" } })); } catch (e) { return false; }
      quita(); return true;
    },
    /* Imprenta: qué se marca en su asistente y qué secciones de cotizar se quedan a la vista. Las demás se guardan, no se borran. */
    taller(cuenta) {
      const m = marca(cuenta, "taller"); if (!m) return null; quita();
      const T = { textil: [["dtf", "sub", "seri", "vinil", "bordado", "dtg"], ["Textil", "Gorras", "Tazas"], ["subli", "seri", "dtf", "vinil"]], gran: [["gran", "vinil"], [], ["gran", "hibrido", "vinil", "rotul", "letras", "router"]], digital: [["papel"], ["Oficina"], ["digital", "caja"]], laser: [["laser", "uv", "sub"], ["Tazas", "Termos", "Promocional"], ["laser", "uv", "uvcama", "camauv", "subli"]] }, L = (m.giros || []).filter((g) => T[g]), une = (i) => [...new Set(L.flatMap((g) => T[g][i]))];
      return L.length ? { nombre: m.nombre, tel: m.tel, oficios: une(0), familias: une(1), secciones: une(2) } : null;
    },
  };
  w.NuvoorArranque = api;
})(window);
