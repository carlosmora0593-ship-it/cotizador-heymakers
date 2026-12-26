// Revisa la capa de datos de Health & Fitness (public/salud/js/nube.js) con un Supabase falso:
// que cada consulta vaya filtrada por el consultorio y que no escriba datos en el navegador.
//   node tests/health-nube.mjs
import fs from "fs";
const codigo = fs.readFileSync(new URL("../public/salud/js/nube.js", import.meta.url), "utf8");
const llamadas = [];
function consulta(tabla) {
  const q = { tabla, pasos: [] };
  const cadena = new Proxy({}, {
    get(_, k) {
      if (k === "then") return (res) => res({ data: tabla === "mis_empresas" ? [{ id: "c1", nombre: "Consultorio", producto: "salud", rol: "admin" }] : k === "single" ? { id: "nuevo" } : [], error: null });
      return (...a) => { q.pasos.push([k, ...a]); return cadena; };
    }
  });
  llamadas.push(q); return cadena;
}
const guardado = {};
globalThis.window = globalThis;
globalThis.localStorage = { setItem: (k, v) => (guardado[k] = v), getItem: () => null };
globalThis.location = { search: "", replace() {} };
globalThis.CONFIG = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_ANON_KEY: "anon" };
globalThis.supabase = { createClient: () => ({
  auth: { getSession: async () => ({ data: { session: { user: { id: "u1", email: "a@b" } } } }), signOut: async () => {} },
  from: consulta,
  rpc: async (f, a) => { llamadas.push({ rpc: f, a }); return { data: f === "salud_yo" ? {} : [], error: null }; },
  functions: { invoke: async (f, o) => { llamadas.push({ fn: f, o }); return { data: { ok: true }, error: null }; } }
}) };
new Function(codigo)();
const N = window.HFNube;
let fallas = 0; const ok = (c, q) => { if (c) console.log("ok · " + q); else { fallas++; console.log("FALLA · " + q); } };

const r = await N.inicia();
ok(r.cuenta && r.cuenta.id === "c1", "elige el único consultorio de salud");
N.usa(r.cuenta); llamadas.length = 0;
await N.catalogo(); await N.pacientes(); await N.citas("2026-12-26", "2026-12-27");
await N.crearCita({ paciente_id: "p", profesional_id: "x", servicio_id: "s", inicia: "a", termina: "b" });
await N.estadoCita("c", "confirmada"); await N.editaPaciente("p", { nombre: "N" }); await N.consentimiento("p", "papel");
await N.guarda("salud_servicios", { id: "s", nombre: "X" }); await N.borraHorario("h");
const tablas = llamadas.filter((q) => q.tabla);
ok(tablas.length >= 9, "hizo las consultas esperadas");
for (const q of tablas) {
  const filtro = q.pasos.some((p) => p[0] === "eq" && p[1] === "cuenta_id" && p[2] === "c1");
  const inserta = q.pasos.find((p) => p[0] === "insert" || p[0] === "upsert");
  const conCuenta = inserta && [].concat(inserta[1]).every((f) => f.cuenta_id === "c1");
  ok(filtro || conCuenta, q.tabla + " · " + q.pasos.map((p) => p[0]).join(">") + " va con su consultorio");
}
let rechazo = false; try { await N.guarda("salud_notas", { cuerpo: {} }); } catch (e) { rechazo = true; }
ok(rechazo, "no deja guardar en tablas que no son del catálogo");
await N.pinVerifica("4831");
const pinRpc = llamadas.find((x) => x.rpc === "salud_pin_verifica");
ok(pinRpc && pinRpc.a.p_cuenta === "c1", "el PIN se revisa en la base, con su consultorio");
ok(Object.keys(guardado).length === 0, "no guarda nada en el navegador");
console.log(fallas ? fallas + " FALLAS" : "LA CAPA DE DATOS PASÓ");
process.exit(fallas ? 1 : 0);
