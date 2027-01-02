/* País, región, moneda, idioma e impuesto. Cada región trae de dónde salió su regla y qué día se leyó.
   En México el precio ya trae el IVA; en Canadá el impuesto se suma al final y puede tener dos renglones. */
"use strict";
const FUENTES = {
  cra: ["Agencia de Ingresos de Canadá (CRA): tasas de GST/HST por provincia, vigentes desde el 1 abr 2025", "https://www.canada.ca/en/revenue-agency/services/tax/businesses/topics/gst-hst-businesses/charge-collect-which-rate/calculator.html"],
  cra4: ["CRA, memorando 4-3: la comida preparada que vende un restaurante sí paga impuesto", "https://www.canada.ca/en/revenue-agency/services/forms-publications/publications/4-3/basic-groceries.html"],
  on4: ["CRA, GI-064: en Ontario, comida preparada de hasta $4 paga sólo 5%", "https://www.canada.ca/en/revenue-agency/services/forms-publications/publications/gi-064/harmonized-sales-tax-ontario-point-sale-rebate-on-prepared-food-beverages.html"],
  cent: ["CRA, boletín 86: el efectivo se redondea a 5 centavos después del impuesto", "https://www.canada.ca/en/revenue-agency/services/forms-publications/publications/news86/excise-gst-hst-news-no-86-fall-2012.html"],
  qc: ["Revenu Québec: GST 5% y QST 9.975%", "https://www.revenuquebec.ca/en/businesses/consumption-taxes/gsthst-and-qst/basic-rules-for-applying-the-gsthst-and-qst/tables-of-gst-and-qst-rates/"],
  qcf: ["Revenu Québec: facturación obligatoria con sistema certificado para restaurantes", "https://www.revenuquebec.ca/en/businesses/sector-specific-measures/mandatory-billing/mandatory-billing-restaurant-sector/"],
  qcd: ["Revenu Québec: lo que debe hacer quien programa un punto de venta", "https://www.revenuquebec.ca/en/partners/product-developers/fields-of-activity/developers-mandatory-billing-cloud-solution/developers-restaurant-sector-cloud-solution/"],
  qcl: ["Gobierno de Québec: facturas y recibos al cliente en francés", "https://www.quebec.ca/culture/langue-francaise/exercer-droits-langue-francaise/obligations"],
  bc: ["Columbia Británica: comida sin PST, refresco con gas 7%, alcohol 10%", "https://www2.gov.bc.ca/gov/content/taxes/sales-taxes/pst/publications/food-beverage-service-providers-retail-liquor-sellers"],
  sk: ["Saskatchewan, PST-33: comida preparada 6%, alcohol 10% aparte", "https://sets.saskatchewan.ca/rptp/wcm/connect/fe32a5ce-78af-440b-b801-24522674e7ae/PST.033+Restaurants.pdf?MOD=AJPERES&CACHEID=ROOTWORKSPACE-fe32a5ce-78af-440b-b801-24522674e7ae-oVsAacw"],
  mb: ["Manitoba, aviso RST 26-01: los restaurantes siguen cobrando RST", "https://www.gov.mb.ca/finance/taxation/pubs/bulletins/noticerst2601.pdf"],
  iva: ["Ley del IVA, arts. 1 y 2-A: 16%, también para comida preparada para llevar", "https://www.diputados.gob.mx/LeyesBiblio/ref/liva.htm"],
  front: ["SAT: municipios de la frontera que pueden aplicar 8%, con aviso", "https://www.sat.gob.mx/minisitio/EstimulosFiscalesFronteraNorteSur/documentos/PreguntasFrecuentes.pdf"]
};
const ESTADOS = ["Aguascalientes", "Baja California", "Baja California Sur", "Campeche", "Chiapas", "Chihuahua", "Ciudad de México", "Coahuila", "Colima", "Durango", "Estado de México", "Guanajuato", "Guerrero", "Hidalgo", "Jalisco", "Michoacán", "Morelos", "Nayarit", "Nuevo León", "Oaxaca", "Puebla", "Querétaro", "Quintana Roo", "San Luis Potosí", "Sinaloa", "Sonora", "Tabasco", "Tamaulipas", "Tlaxcala", "Veracruz", "Yucatán", "Zacatecas"];
/* municipios de la lista del SAT que la gente escribe como ciudad */
const FRONTERA = { "Baja California": "ensenada|rosarito|tijuana|tecate|mexicali|san felipe|san quintin", Sonora: "san luis rio colorado|puerto penasco|sonoyta|caborca|altar|nogales|cananea|naco|agua prieta", Chihuahua: "juarez|ojinaga|ascension|janos", Coahuila: "acuna|piedras negras|nava|zaragoza", "Nuevo León": "anahuac", Tamaulipas: "nuevo laredo|reynosa|matamoros|rio bravo|valle hermoso|miguel aleman|camargo", "Quintana Roo": "chetumal|othon", Chiapas: "tapachula|palenque|ocosingo|comitan de|motozintla|suchiate|ciudad hidalgo", Campeche: "calakmul|candelaria", Tabasco: "tenosique|balancan" };
/* [clave, nombre español|inglés|francés, federal, provincial: {nombre, tasa por clase}] clases: f comida · s refresco con gas · a alcohol · g mercancía · v servicio · b despensa */
const PROV = {
  ON: ["Ontario", { hst: 13 }, ["cra", "cra4", "on4", "cent"]], QC: ["Québec", { gst: 5, pr: ["QST", { f: 9.975, s: 9.975, a: 9.975, g: 9.975, v: 9.975 }] }, ["cra", "qc", "qcf", "qcl", "cent"]],
  BC: ["Columbia Británica|British Columbia|Colombie-Britannique", { gst: 5, pr: ["PST", { s: 7, a: 10, g: 7 }] }, ["cra", "bc", "cent"]], AB: ["Alberta", { gst: 5 }, ["cra", "cra4", "cent"]],
  MB: ["Manitoba", { gst: 5, pr: ["RST", { f: 7, s: 7, a: 7, g: 7 }] }, ["cra", "mb", "cent"]], SK: ["Saskatchewan", { gst: 5, pr: ["PST", { f: 6, s: 6, g: 6 }], lic: 10 }, ["cra", "sk", "cent"]],
  NS: ["Nueva Escocia|Nova Scotia|Nouvelle-Écosse", { hst: 14 }, ["cra", "cra4", "cent"]], NB: ["Nuevo Brunswick|New Brunswick|Nouveau-Brunswick", { hst: 15 }, ["cra", "cra4", "cent"]], NL: ["Terranova y Labrador|Newfoundland and Labrador|Terre-Neuve-et-Labrador", { hst: 15 }, ["cra", "cra4", "cent"]], PE: ["Isla del Príncipe Eduardo|Prince Edward Island|Île-du-Prince-Édouard", { hst: 15 }, ["cra", "cra4", "cent"]],
  YT: ["Yukón|Yukon|Yukon", { gst: 5 }, ["cra", "cra4", "cent"]], NT: ["Territorios del Noroeste|Northwest Territories|Territoires du Nord-Ouest", { gst: 5 }, ["cra", "cra4", "cent"]], NU: ["Nunavut", { gst: 5 }, ["cra", "cra4", "cent"]]
};
const llano = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""), r2 = (v) => Math.sign(v) * Math.round(Math.abs(v) * 100 + 1e-6) / 100;
const enFrontera = (a) => a.pais === "MX" && !!FRONTERA[a.region] && new RegExp("\\b(" + FRONTERA[a.region] + ")\\b").test(llano(a.ciudad));
/* nombres de los impuestos en el idioma del ticket */
const NOMIMP = { hst: ["HST", "HST", "TVH", "HST"], gst: ["GST", "GST", "TPS", "GST"], QST: ["QST", "QST", "TVQ", "QST"], PST: ["PST", "PST", "TVP", "PST"], RST: ["RST", "RST", "TVD", "RST"], lic: ["Impuesto al alcohol", "Liquor tax", "Taxe sur l’alcool", "Imposto sobre álcool"] };
/* líneas: [{c: clase, v: importe del menú}] → lo que se cobra */
function cobra(a, L, efectivo) {
  const S = r2(L.reduce((s, x) => s + x.v, 0)), T = [];
  if (a.pais !== "CA") { const M = {}, den = PAISES[a.pais].imp[2]; L.forEach((x) => { const [n, q] = tasaDe(a, x.c); if (q) (M[n + "#" + q] = M[n + "#" + q] || [n, q, 0])[2] += x.v; }); const I = Object.values(M).map(([n, q, v]) => [n, q, r2(den ? v - v / (1 + q / 100) : v * q / 100)]), sum = r2(I.reduce((s, x) => s + x[2], 0)), tot = den ? S : r2(S + sum); return { dentro: den, sub: den ? r2(S - sum) : S, imp: I, total: tot, paga: tot, redondeo: 0 }; }
  const R = PROV[a.region][1], grav = L.filter((x) => x.c !== "b"), base = grav.reduce((s, x) => s + x.v, 0);
  if (R.hst) { const cal = L.filter((x) => x.c === "f" || x.c === "s").reduce((s, x) => s + x.v, 0), chico = a.region === "ON" && cal > 0 && cal <= 4 && L.some((x) => x.c === "f"), b5 = chico ? cal : 0; if (b5) T.push(["hst", 5, r2(b5 * .05)]); if (base - b5 > .001) T.push(["hst", R.hst, r2((base - b5) * R.hst / 100)]); }
  else { if (base) T.push(["gst", 5, r2(base * .05)]); if (R.pr) { const M = {}; L.forEach((x) => { const q = R.pr[1][x.c]; if (q) M[q] = (M[q] || 0) + x.v; }); Object.keys(M).forEach((q) => T.push([R.pr[0], +q, r2(M[q] * q / 100)])); } if (R.lic) { const al = L.filter((x) => x.c === "a").reduce((s, x) => s + x.v, 0); if (al) T.push(["lic", R.lic, r2(al * R.lic / 100)]); } }
  const total = r2(S + T.reduce((s, x) => s + x[2], 0)), paga = efectivo ? r2(Math.round(r2(total) * 20) / 20) : total; return { dentro: 0, sub: S, imp: T, total, paga, redondeo: r2(paga - total) };
}
/* nombre del impuesto en el idioma i */
const impN = (k, i) => NOMIMP[k] ? NOMIMP[k][i] : String(k).split("|")[i] ?? String(k).split("|")[0];
if (typeof module !== "undefined") module.exports = { cobra, PROV, enFrontera };
