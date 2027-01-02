/* De las respuestas al negocio armado. Aquí no hay pantallas: lo mismo sirve para la web, la app y el comparador. */
"use strict";
const nuevoA = (x) => Object.assign({ sis: "", giros: [], subs: {}, nombre: "", pais: "MX", region: "", ciudad: "", iva8: false, idioma: 0, tk: null, sirve: [], plan: "maker", otra: "", lb: false, tasa: "", tools: {} }, x || {});
const uno = (L) => [...new Set(L)];
function arma(a) {
  const sis = a.sis || "restaurant", sin = !a.giros.length, giros = a.giros.length ? a.giros : sis === "restaurant" ? ["otra"] : ORDEN[sis], pl = [], beb = [], ins = [], pe = [], subs = [], h = [];
  giros.forEach((g) => { const d = G[g], S = (a.subs[g] || []).filter((k) => d.sub && d.sub[k]), K = S.length ? S : d.sub ? [Object.keys(d.sub)[0]] : []; K.forEach((k) => { const b = d.sub[k]; subs.push(k); pl.push(...b[2]); ins.push(...b[3]); pe.push(...b[4]); }); const corto = sin && sis !== "restaurant"; pl.push(...(corto ? d.pl.slice(0, 1) : d.pl)); beb.push(...(d.beb || [])); ins.push(...(corto ? d.ins.slice(0, 1) : d.ins)); pe.push(...(corto ? [] : d.pe || [])); h.push(...(d.h || [])); });
  const alc = subs.includes("vin"), R = { a, sis, sin, giros, subs, pl: uno([...pl, ...beb]), ins: uno(ins), pe: uno(pe), lec: G[giros[0]].lec, sirve: a.sirve.length ? a.sirve : [Object.keys(SIRVE[sis])[0]] };
  if (!R.pe.length) R.pe = sis === "restaurant" ? ["general"] : sis === "imprenta" ? ["metroU"] : ["anaquel"];
  if (R.sirve.length === 1 && R.sirve[0] === "camion" && !alc) R.pl = R.pl.filter((k) => P[k][5] !== "a");
  if ((a.pais === "CA" || a.pais === "US") && !giros.some((g) => g === "taqueria" || g === "fonda")) R.pl = R.pl.filter((k) => k !== "agua");
  const D = H[sis]; R.tools = Object.keys(D).map((k) => { const auto = !!D[k][2](R), v = a.tools[k]; return { k, n: D[k][0], l: D[k][1], on: v == null ? auto : v, auto, hoy: D[k][3] }; });
  R.on = (k) => (R.tools.find((t) => t.k === k) || {}).on; R.tk = a.tk != null ? a.tk : a.region === "QC" ? 2 : a.pais === "CA" || a.pais === "US" ? (a.idioma || 1) : a.pais === "BR" ? 3 : 0; R.hueso = R.pe.some((k) => E[k][5] === 1) ? 1 : R.pe.some((k) => E[k][5] === 2) ? 2 : 0;
  return R;
}
const precio = (k, a) => precioEn(a, P[k][3], P[k][4]), clase = (k) => P[k][5] || "f";
if (typeof module !== "undefined") module.exports = { arma, nuevoA };
