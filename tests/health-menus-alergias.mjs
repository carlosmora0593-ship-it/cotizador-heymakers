// Revisa que la pantalla (alergenos.js + menus-catalogo.js) y la base (SQL 99) decidan lo mismo
// para cada alimento de las dos bases y cada alergia. Corre después de tests/health-sql.sh,
// sobre la base salud_pruebas: PGHOST=/tmp/pg PGPORT=5544 PGUSER=postgres node tests/health-menus-alergias.mjs
import fs from "fs"; import vm from "vm"; import { execFileSync } from "child_process";
const w = {}; const ctx = vm.createContext({ window: w });
for (const f of ["datos/alimentos-usda.js", "datos/alimentos-base.js", "menus-catalogo.js", "alergenos.js"]) vm.runInContext(fs.readFileSync("public/salud/js/" + f, "utf8"), ctx);
const C = w.HFCatalogo, A = w.HFAlergenos, todos = C.todos();
const psql = (sql) => execFileSync("psql", ["-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1", "-d", "salud_pruebas"], { input: sql, encoding: "utf8", maxBuffer: 1 << 28 });
const q = (t) => "'" + String(t).replace(/'/g, "''") + "'";
let casos = 0, fallas = [], choques = 0;
const caso = (ok, que) => { casos++; if (!ok) fallas.push(que); };

// 1. El nombre: los mismos grupos en la pantalla y en la base, para cada alimento y cada grupo.
const nombres = [...new Set(todos.map((a) => a.nombre))];
const res = psql("select public.salud_alergenos_de(n)::text from unnest(array[" + nombres.map(q).join(",") + "]) with ordinality as x(n, i) order by i;").trim().split("\n");
nombres.forEach((n, i) => { const s = new Set(res[i].replace(/[{}]/g, "").split(",").filter(Boolean)), j = new Set(A.porNombre(n));
  A.CLAVES.forEach((k) => caso(s.has(k) === j.has(k), "nombre «" + n + "» · " + k)); });

// 2. Cada alimento contra una paciente con una sola alergia: ¿choca igual en la base que en la pantalla?
const ALERGIAS = A.CLAVES.map((k) => [k, A.nombre(k)]).concat([["fresa", "Fresa"], ["ajonjoli", "Ajonjolí"], ["mango", "Mango"]]);
let setup = "set role authenticated; do $u$ begin perform set_config('test.uid','a0000000-0000-0000-0000-00000000000c',false); end $u$;\n";
const pid = (i) => "e1000000-0000-0000-0000-" + String(i + 1).padStart(12, "0");
let pre = "reset role; select set_config('test.uid','a0000000-0000-0000-0000-00000000000c',false);\n";
ALERGIAS.forEach(([k, n], i) => { pre += "insert into public.salud_pacientes(id,cuenta_id,nombre,consentimiento_en,consentimiento_medio) values ('" + pid(i) + "','b0000000-0000-0000-0000-000000000001','Prueba " + k + "',now(),'papel') on conflict do nothing;\n" +
  "insert into public.salud_paciente_areas(cuenta_id,paciente_id,area) values ('b0000000-0000-0000-0000-000000000001','" + pid(i) + "','nutricion') on conflict do nothing;\n" +
  "insert into public.salud_alergias(cuenta_id,paciente_id,tipo,clave,nombre) select 'b0000000-0000-0000-0000-000000000001','" + pid(i) + "','alimento'," + q(k) + "," + q(n) + " where not exists (select 1 from public.salud_alergias where paciente_id='" + pid(i) + "');\n"; });
psql(pre);
const items = todos.map((a) => ({ t: "a", ref: a.ref, nombre: a.nombre + " #" + a.ref, g: a.gr || 100 }));
const dias = JSON.stringify([[items, [], [], [], []]]);
let sql = setup;
ALERGIAS.forEach((_, i) => { sql += "select coalesce(string_agg(x->>'item', '|'), '') from jsonb_array_elements(public.salud_menu_prueba('b0000000-0000-0000-0000-000000000001','" + pid(i) + "'," + q(dias) + "::jsonb)) x;\n"; });
const out = psql(sql).split("\n").filter((l, i, L) => i < L.length - 1 || l);
ALERGIAS.forEach(([k, n], i) => {
  const s = new Set((out[i] || "").split("|").filter(Boolean)), al = [{ tipo: "alimento", clave: k, nombre: n }];
  todos.forEach((a) => { const nom = a.nombre + " #" + a.ref, j = A.choca({ nombre: nom, alergenos: a.alergenos }, al).length > 0;
    if (j) choques++; caso(s.has(nom) === j, "alergia " + k + " · " + a.ref + " " + a.nombre + " · base " + s.has(nom) + " pantalla " + j); });
});

// 3. Un platillo hereda las alergias de cada ingrediente (uno por alimento con alérgeno de la base Nuvoor).
const cur = todos.filter((a) => a.origen === "nuvoor");
let ps = "set role authenticated; select set_config('test.uid','a0000000-0000-0000-0000-00000000000c',false);\n";
cur.forEach((a, i) => { ps += "insert into public.salud_platillos(id,cuenta_id,nombre,ingredientes) values ('f9300000-0000-0000-0000-" + String(i + 1).padStart(12, "0") + "','b0000000-0000-0000-0000-000000000001','Platillo " + i + "'," + q(JSON.stringify([{ ref: "c:tortilla", nombre: "Tortilla de maíz", g: 26 }, { ref: a.ref, nombre: a.nombre, g: a.gr }])) + ") on conflict do nothing;\n"; });
psql(ps);
const pits = cur.map((a, i) => ({ t: "p", ref: "q:f9300000-0000-0000-0000-" + String(i + 1).padStart(12, "0"), nombre: "Platillo " + i, g: 100 }));
sql = setup; ALERGIAS.forEach((_, i) => { sql += "select coalesce(string_agg(x->>'item', '|'), '') from jsonb_array_elements(public.salud_menu_prueba('b0000000-0000-0000-0000-000000000001','" + pid(i) + "'," + q(JSON.stringify([[pits, [], [], [], []]])) + "::jsonb)) x;\n"; });
const out2 = psql(sql).split("\n");
ALERGIAS.forEach(([k, n], i) => { const s = new Set((out2[i] || "").split("|").filter(Boolean)), al = [{ tipo: "alimento", clave: k, nombre: n }];
  cur.forEach((a, j) => { const e = A.choca({ nombre: "Platillo " + j, alergenos: a.alergenos.concat(C.de("c:tortilla").alergenos), nombres: [a.nombre, "Tortilla de maíz"] }, al).length > 0;
    caso(s.has("Platillo " + j) === e, "platillo con " + a.nombre + " · " + k); }); });

// 4. La base no deja guardar ninguno de los que chocan (muestra: 3 por alergia de los 8 grupos).
let g = setup, esperados = 0;
A.CLAVES.forEach((k, i) => { todos.filter((a) => A.choca({ nombre: a.nombre, alergenos: a.alergenos }, [{ tipo: "alimento", clave: k }]).length).slice(0, 3).forEach((a) => { esperados++;
  g += "do $x$ begin begin insert into public.salud_menus(cuenta_id,paciente_id,nombre,dias) values ('b0000000-0000-0000-0000-000000000001','" + pid(i) + "','x'," + q(JSON.stringify([[[{ t: "a", ref: a.ref, nombre: a.nombre, g: 50 }], [], [], [], []]])) + "); raise notice 'SE GUARDO'; exception when others then raise notice 'bloqueado'; end; end $x$;\n"; }); });
let r = ""; try { r = execFileSync("sh", ["-c", "psql -X -q -d salud_pruebas 2>&1"], { input: g, encoding: "utf8" }); } catch (e) { r = String(e.stdout || ""); }
const bloq = (r.match(/bloqueado/g) || []).length; for (let i = 0; i < esperados; i++) caso(i < bloq && !/SE GUARDO/.test(r), "guardar bloquea " + bloq + " de " + esperados);

console.log(casos, "casos ·", fallas.length, "fallas ·", choques, "alimentos que chocan con alguna alergia ·", bloq, "menús bloqueados al guardar");
if (fallas.length) { const cu = {}; fallas.forEach((f) => { const k = f.split(" · ").slice(0, 1)[0]; cu[k] = (cu[k] || 0) + 1; }); console.log(cu); console.log(fallas.slice(0, 5).join("\n")); process.exit(1); }
console.log("LA PANTALLA Y LA BASE DECIDEN IGUAL EN TODAS LAS ALERGIAS");
