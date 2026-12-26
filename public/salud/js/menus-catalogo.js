/* Nuvoor Health & Fitness · catálogo de alimentos para los menús (etapa 3).
   Tres fuentes, y cada alimento dice la suya:
   · Base Nuvoor (40 alimentos revisados, con la medida casera y su ficha USDA SR28).
   · Base USDA SR28 (2,264 alimentos, dominio público). El nombre en español se tradujo
     automáticamente: los alérgenos se marcaron solos y conviene revisarlos.
   · Alimentos propios del consultorio, con la fuente que escribió quien los dio de alta.
   Los alérgenos de las dos bases también están en el SQL 99 (salud_alimentos_base): al
   guardar, la base usa los suyos, no los que mande la pantalla. */
(function () {
  "use strict";
  const w = window;
  // Alérgenos de la base Nuvoor (los mismos en salud_alimentos_base con ref «c:…»).
  const ALERG_CUR = { avena: ["gluten"], panint: ["gluten"], leche: ["lacteos"], yogur: ["lacteos"], panela: ["lacteos"], huevo: ["huevo"], claras: ["huevo"], atun: ["pescado"], salmon: ["pescado"], crema_c: ["cacahuate"], almendra: ["nueces"], nuez: ["nueces"], tofu: ["soya"] };
  const FUENTE = { etiqueta: "Etiqueta del producto", tabla: "Tabla de composición", propio: "Receta o medición propia" };
  let MAPA = null, PROPIOS = [];
  function curado(a) {
    return { ref: "c:" + a.id, id: a.id, nombre: a.nombre, compra: a.compraNombre || a.nombre, grupo: a.grupo, porcion: a.porcion, gr: a.gr, kcal: a.kcal, p: a.p, c: a.c, g: a.g, alergenos: ALERG_CUR[a.id] || [], origen: "nuvoor",
      fuente: "Base Nuvoor · USDA SR28" + (a.usda ? " (ndb " + a.usda.ndb + ")" : ""), revisado: true, arte: a.id, compraDe: a.compra || { u: "kg" } };
  }
  function mapa() {
    if (MAPA) return MAPA; MAPA = new Map();
    (w.HF_ALIMENTOS || []).forEach((a) => MAPA.set("c:" + a.id, curado(a)));
    const K = w.HF_BASE_ALERG || [];
    (w.HF_BASE || []).forEach((r) => MAPA.set("u" + r[0], { ref: "u" + r[0], nombre: r[1], compra: r[1], grupo: r[2], porcion: r[3], gr: r[4], kcal: r[5], p: r[6], c: r[7], g: r[8],
      alergenos: K.filter((_, i) => r[9] & (1 << i)), origen: "usda", fuente: "USDA SR28 (ndb " + r[0] + ") · nombre traducido automáticamente", orig: r[10], revisado: false, compraDe: { u: "kg" } }));
    // Un alimento de USDA toma el dibujo del de la base Nuvoor que se llama igual al inicio («Jitomate maduro» → jitomate).
    const claves = [...MAPA.values()].filter((a) => a.origen === "nuvoor").map((a) => [sin(a.nombre).split(/[ ,]/)[0], a.arte]).filter(([k]) => k.length >= 4);
    MAPA.forEach((a) => { if (a.origen !== "usda") return; const k = sin(a.nombre).split(/[ ,]/)[0], m = claves.find(([c]) => c === k || (k.length >= 5 && c.startsWith(k.slice(0, -1)))); if (m) a.arte = m[1]; });
    return MAPA;
  }
  function propio(x) {
    return { ref: "p:" + x.id, id: x.id, nombre: x.nombre, compra: x.nombre, grupo: x.grupo, porcion: x.porcion, gr: Number(x.gramos), kcal: Number(x.kcal), p: Number(x.prot), c: Number(x.carb), g: Number(x.grasa),
      alergenos: x.alergenos || [], arte: x.dibujo || "", origen: "propio", fuente: (FUENTE[x.fuente] || "Propio") + (x.fuente_detalle ? " · " + x.fuente_detalle : ""), revisado: true, compraDe: { u: "kg" } };
  }
  const ponPropios = (L) => { PROPIOS = (L || []).filter((x) => !x.retirado_en).map(propio); };
  const de = (ref) => (ref && ref.startsWith("p:") ? PROPIOS.find((a) => a.ref === ref) : mapa().get(ref)) || null;
  const todos = () => [...mapa().values(), ...PROPIOS];
  const sin = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  function busca(q, grupo, max) {
    const ws = sin(q).split(/\s+/).filter(Boolean), out = [];
    const orden = (a) => (a.origen === "usda" ? 2 : a.origen === "propio" ? 0 : 1);
    for (const a of [...PROPIOS, ...mapa().values()]) { if (grupo && a.grupo !== grupo) continue; const n = sin(a.nombre); if (ws.every((x) => n.includes(x))) out.push(a); }
    out.sort((x, y) => orden(x) - orden(y) || (sin(y.nombre).startsWith(ws[0] || "") ? 1 : 0) - (sin(x.nombre).startsWith(ws[0] || "") ? 1 : 0) || x.nombre.length - y.nombre.length);
    return out.slice(0, max || 40);
  }
  const GRUPOS = ["Cereales", "Leguminosas", "Origen animal", "Lácteos", "Verduras", "Frutas", "Grasas", "Azúcares", "Bebidas", "Preparados", "Botanas", "Libres"];
  w.HFCatalogo = { ALERG_CUR, FUENTE, GRUPOS, de, todos, busca, ponPropios, propios: () => PROPIOS };
})();
