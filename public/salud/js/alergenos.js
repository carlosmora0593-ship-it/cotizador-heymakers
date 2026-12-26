/* Nuvoor Health & Fitness · alérgenos de los alimentos (etapa 3).
   Ocho grupos, los mismos del SQL 99 (salud_alergenos_de): la base es la que decide al
   guardar un menú y antes de cada PDF; esto sólo avisa antes en la pantalla.
   Un alimento lleva un alérgeno si: la base de alimentos lo marca, quien dio de alta el
   alimento propio lo marcó, o el nombre lo dice (por ejemplo «pan», «queso», «camarón»).
   Una alergia fuera de estos ocho grupos (por ejemplo ajonjolí o fresa) sólo se reconoce si
   el nombre del alimento o de un ingrediente la contiene. No es una lista completa. */
(function () {
  "use strict";
  const B = "(?:^|_)", F = "(?:_|$)";
  const GRUPOS = {
    gluten: ["Gluten (trigo, avena, cebada, centeno)", "gluten", "trigo|harinas?(?!_(?:de_)?(?:maiz|arroz|almendras?|coco|garbanzos?|soya|nixtamal|yuca|papa))|pan(?:es)?|panque(?:s|cillos?)?|pastas?|espagueti|spaghetti|macarron(?:es)?|fideos?|tallarin(?:es)?|lasana|ravioles|cuscus|couscous|bulgur|semola|seitan|avena|cebada|centeno|galletas?|bolillos?|teleras?|baguettes?|pizzas?|hot_?cakes|waffles?|crepas?|pasteles|pastel|donas?|croissants?|cervezas?|malta|salvado|empanizad[oa]s?|capead[oa]s?"],
    lacteos: ["Leche y lácteos", "lácteos", "leches?(?!_(?:de_)?(?:almendras?|soya|coco|arroz|avena|cacahuate|nuez))|lacteos?|quesos?|quesillo|panela|requeson|yogur(?:t|th)?s?|jocoque|cremas?(?!_(?:de_)?(?:cacahuate|mani|almendras?|avellanas?|coco))|mantequillas?(?!_(?:de_)?(?:cacahuate|mani|almendras?|nuez))|lactosa|caseina(?:to)?s?|kefir|helados?|natas?|cajetas?|ghee|mozzarella|cheddar|parmesano|chongos|flan(?:es)?|natillas?"],
    huevo: ["Huevo", "huevo", "huevos?|claras?|yemas?|mayonesas?|merengues?|albumina|flan(?:es)?|rompope"],
    pescado: ["Pescado", "pescado", "pescados?|atun|salmon|sardinas?|bacalao|tilapia|mojarras?|truchas?|robalo|huachinango|merluza|anchoas?|arenques?|caballa|macarela|mero|lenguado|bagre|surimi|charales?|pez|peces"],
    mariscos: ["Mariscos", "mariscos", "mariscos?|camaron(?:es)?|langostas?|langostinos?|cangrejos?|jaibas?|ostion(?:es)?|ostras?|almejas?|mejillon(?:es)?|pulpos?|calamar(?:es)?|callos?_de_hacha|vieiras?|abulon(?:es)?|caracol(?:es)?|crustaceos?|moluscos?"],
    cacahuate: ["Cacahuate", "cacahuate", "cacahuates?|cacahuetes?|mani(?:es)?"],
    nueces: ["Nueces y almendras", "nueces", "nuez(?!_moscada)|nueces|almendras?|pistaches?|pistachos?|avellanas?|anacardos?|macadamias?|pinon(?:es)?|pecanas?|castanas?|maranon(?:es)?"],
    soya: ["Soya", "soya", "soyas?|soja|tofu|edamames?|tempeh|miso|tamari"]
  };
  const RE = Object.fromEntries(Object.entries(GRUPOS).map(([k, [, , p]]) => [k, new RegExp(B + "(?:" + p + ")" + F)]));
  // Misma normalización que el SQL (salud_texto): minúsculas, sin acentos, todo lo demás a «_».
  const DE = "áéíóúüñàèìòùâêîôûäëïöç", A = "aeiouunaeiouaeiouaeioc";
  const texto = (t) => String(t || "").toLowerCase().replace(/[áéíóúüñàèìòùâêîôûäëïöç]/g, (c) => A[DE.indexOf(c)]).replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  const porNombre = (n) => { const t = texto(n); return Object.keys(RE).filter((k) => RE[k].test(t)); };
  const CLAVES = Object.keys(GRUPOS);
  const nombre = (k) => (GRUPOS[k] || [k])[0], corto = (k) => (GRUPOS[k] || [, k])[1];
  /* Con qué alergias vivas (a alimentos) choca algo del menú.
     item: { nombre, alergenos: [...], nombres: [nombres de sus ingredientes] } */
  function choca(item, alergias) {
    const g = new Set((item.alergenos || []).concat(porNombre(item.nombre)));
    (item.nombres || []).forEach((n) => porNombre(n).forEach((x) => g.add(x)));
    const ts = [item.nombre].concat(item.nombres || []).map(texto);
    return (alergias || []).filter((a) => a.tipo === "alimento" && !a.retirada_en &&
      (g.has(a.clave) || (!GRUPOS[a.clave] && a.clave.length >= 4 && ts.some((t) => t.includes(a.clave)))));
  }
  window.HFAlergenos = { GRUPOS, CLAVES, texto, porNombre, choca, nombre, corto, conocido: (k) => !!GRUPOS[k] };
})();
