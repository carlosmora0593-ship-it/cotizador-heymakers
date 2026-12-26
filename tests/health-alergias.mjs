// Revisa que la pantalla (public/salud/js/alergias.js) y la base (salud_grupos_de del SQL 97)
// reconozcan las mismas familias en los mismos nombres. Necesita la base de pruebas de
// tests/health-sql.sh:  PGHOST=… PGPORT=… PGUSER=postgres node tests/health-alergias.mjs
import fs from "fs"; import { execFileSync } from "child_process";
globalThis.window = globalThis;
new Function(fs.readFileSync(new URL("../public/salud/js/alergias.js", import.meta.url), "utf8"))();
const NOMBRES = ["Amoxicilina 500 mg", "Amoxicilina con ácido clavulánico", "Augmentin 12h", "Dicloxacilina", "Penicilina benzatínica", "Ampicilina",
  "Cefalexina 500 mg", "Ceftriaxona 1 g", "Cefuroxima", "Keflex", "Trimetoprima con sulfametoxazol", "Bactrim F", "Azitromicina", "Claritromicina",
  "Ciprofloxacino 500", "Levofloxacino", "Doxiciclina", "Ibuprofeno 400", "Advil", "Flanax", "Ácido acetilsalicílico", "Aspirina", "Ketorolaco", "Diclofenaco",
  "Voltaren", "Celecoxib", "Metamizol", "Neo-Melubrina", "Paracetamol", "Loratadina", "Omeprazol", "Dalacin C", "Clindamicina", "Nitrofurantoína", "Losartán"];
let fallas = 0;
for (const n of NOMBRES) {
  const js = window.HFAlergias.grupos({ clave: "", nombre: n }, []).sort().join(",");
  const sql = execFileSync("psql", ["-d", "salud_pruebas", "-Atc", "select array_to_string(array(select x from unnest(public.salud_grupos_de('', $q$" + n + "$q$)) x order by 1), ',')"], { encoding: "utf8" }).trim();
  if (js !== sql) { fallas++; console.log("FALLA · " + n + " · pantalla [" + js + "] base [" + sql + "]"); } else console.log("ok · " + n + " · " + (js || "sin familia"));
}
console.log(fallas ? fallas + " DIFERENCIAS" : "PANTALLA Y BASE RECONOCEN LO MISMO EN " + NOMBRES.length + " NOMBRES");
process.exit(fallas ? 1 : 0);
