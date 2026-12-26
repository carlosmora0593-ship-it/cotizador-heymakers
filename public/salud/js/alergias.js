/* Nuvoor Health & Fitness · familias de medicamentos para revisar alergias en la receta.
   La misma lista está en el SQL 97 (salud_grupos_de): la base es la que decide al guardar;
   esto sólo avisa antes en la pantalla. No es una lista completa: reconoce nombres
   genéricos y algunos comerciales. Una alergia fuera de estas familias sólo se reconoce
   si el nombre del medicamento la contiene. */
(function () {
  "use strict";
  const FAMILIAS = {
    penicilina: ["Penicilinas", /penicil|amoxicil|ampicil|dicloxacil|oxacil|piperacil|bencilpenic|augmentin|amoxil|clavulin|pentrexyl/],
    cefalosporina: ["Cefalosporinas", /(^|[^a-z])cef|keflex/],
    sulfas: ["Sulfas", /sulfa|bactrim|septrin/],
    macrolido: ["Macrólidos", /azitromic|claritromic|eritromic/],
    quinolona: ["Quinolonas", /floxacin|ciproxina/],
    tetraciclina: ["Tetraciclinas", /tetraciclin|doxiciclin|minociclin/],
    aines: ["Antiinflamatorios (AINE)", /ibuprof|naprox|diclofen|ketorol|aspirin|acetilsalic|meloxic|indomet|ketoprof|piroxic|celecox|nimesul|advil|motrin|flanax|dolac|voltaren|cataflam/],
    metamizol: ["Metamizol", /metamizol|dipiron|melubrina|prodolina/]
  };
  // Una alergia a una familia, aparte de bloquear la suya, avisa por otra que a veces cruza.
  const CRUZA = { penicilina: ["cefalosporina"], cefalosporina: ["penicilina"] };
  const norma = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const slug = (t) => norma(t).replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40);
  function grupos(m, catalogo) {
    const g = new Set(((catalogo || []).find((x) => x.clave === m.clave) || {}).grupos || []), n = norma(m.nombre);
    Object.entries(FAMILIAS).forEach(([k, [, re]]) => { if (re.test(n)) g.add(k); });
    return [...g];
  }
  // Las alergias (vivas, a medicamentos) con las que choca un medicamento.
  function choca(m, alergias, catalogo) {
    const g = grupos(m, catalogo), s = slug(m.nombre);
    return (alergias || []).filter((a) => a.tipo === "medicamento" && !a.retirada_en &&
      (g.includes(a.clave) || (!FAMILIAS[a.clave] && a.clave.length >= 4 && s.includes(a.clave))));
  }
  // Las familias que a veces cruzan: no bloquean, sólo avisan.
  function precaucion(m, alergias, catalogo) {
    const g = grupos(m, catalogo);
    return (alergias || []).filter((a) => a.tipo === "medicamento" && !a.retirada_en && (CRUZA[a.clave] || []).some((x) => g.includes(x)));
  }
  window.HFAlergias = { FAMILIAS, grupos, choca, precaucion, slug, conocida: (clave) => !!FAMILIAS[clave] };
})();
