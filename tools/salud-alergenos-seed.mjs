// Genera la lista de alérgenos de la base de alimentos para el SQL 99.
// Uso: node tools/salud-alergenos-seed.mjs  (reescribe el bloque entre las marcas del SQL)
import fs from "fs"; import vm from "vm";
const w = {}; const ctx = vm.createContext({ window: w });
for (const f of ["alimentos-usda.js", "alimentos-base.js"]) vm.runInContext(fs.readFileSync("public/salud/js/datos/" + f, "utf8"), ctx);
vm.runInContext(fs.readFileSync("public/salud/js/menus-catalogo.js", "utf8"), ctx);
const filas = [];
for (const [id, al] of Object.entries(w.HFCatalogo.ALERG_CUR)) filas.push(["c:" + id, al]);
const K = w.HF_BASE_ALERG;
for (const r of w.HF_BASE) { const al = K.filter((_, i) => r[9] & (1 << i)); if (al.length) filas.push(["u" + r[0], al]); }
const sql = "insert into public.salud_alimentos_base (ref, alergenos) values\n" + filas.map(([r, a]) => " ('" + r + "','{" + a.join(",") + "}')").join(",\n") + "\non conflict (ref) do update set alergenos = excluded.alergenos;";
const p = "sql/99-health-fitness-menus.sql", s = fs.readFileSync(p, "utf8"), A = "-- >>> base de alimentos (generado)", Z = "-- <<< base de alimentos";
const i = s.indexOf(A), j = s.indexOf(Z); if (i < 0 || j < 0) throw new Error("faltan las marcas");
fs.writeFileSync(p, s.slice(0, i + A.length) + "\n" + sql + "\n" + s.slice(j));
console.log(filas.length, "alimentos con alérgenos");
