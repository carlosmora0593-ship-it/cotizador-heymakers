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
  functions: { invoke: async (f, o) => { llamadas.push({ fn: f, o }); return { data: { ok: true }, error: null }; } },
  storage: { from: (b) => ({
    upload: async (ruta, archivo, o) => { llamadas.push({ sube: b, ruta, o }); return { data: {}, error: null }; },
    createSignedUrl: async (ruta, seg) => { llamadas.push({ firma: b, ruta, seg }); return { data: { signedUrl: "https://x/firmado" }, error: null }; } }) }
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
// Expediente (etapa 2)
llamadas.length = 0;
await N.escribeNota({ paciente_id: "p", area: "medicina", tipo: "receta", cuerpo: { medicamentos: [] } });
await N.agregaAlergia("p", { tipo: "medicamento", clave: "penicilina", nombre: "Penicilina" }); await N.retiraAlergia("a", "error");
await N.alergias("p");
const ex = llamadas.filter((q) => q.tabla);
for (const q of ex) {
  const filtro = q.pasos.some((p) => p[0] === "eq" && p[1] === "cuenta_id" && p[2] === "c1");
  const inserta = q.pasos.find((p) => p[0] === "insert");
  ok(filtro || (inserta && inserta[1].cuenta_id === "c1"), q.tabla + " · " + q.pasos.map((p) => p[0]).join(">") + " va con su consultorio");
}
ok(!ex.some((q) => q.pasos.some((p) => p[0] === "delete")), "el expediente nunca borra");
llamadas.length = 0;
await N.subeArchivo("p", "medicina", { name: "estudio.pdf", type: "application/pdf", size: 1000 });
const iReg = llamadas.findIndex((q) => q.tabla === "salud_archivos"), iSube = llamadas.findIndex((q) => q.sube);
ok(iReg >= 0 && iSube > iReg, "primero registra el archivo (la base revisa el área) y luego lo sube");
const sube = llamadas[iSube], reg = llamadas[iReg].pasos.find((p) => p[0] === "insert")[1];
ok(sube.sube === "salud-expedientes" && sube.ruta === reg.ruta && reg.ruta.startsWith("c1/p/medicina/"), "lo sube al espacio privado con la ruta de su consultorio, paciente y área");
const url = await N.abreArchivo("p", "medicina", "c1/p/medicina/x");
const firma = llamadas.find((q) => q.firma);
ok(url === "https://x/firmado" && firma.seg === 300, "el enlace del archivo vence a los 5 minutos");
ok(llamadas.some((q) => q.rpc === "salud_registra" && q.a.p_accion === "archivo"), "abrir un archivo queda en la bitácora");
let rechazo = false; try { await N.guarda("salud_notas", { cuerpo: {} }); } catch (e) { rechazo = true; }
ok(rechazo, "no deja guardar en tablas que no son del catálogo");
// Menús (etapa 3)
llamadas.length = 0;
await N.menus("p"); await N.menus(null); await N.guardaMenu({ paciente_id: "p", nombre: "M", dias: [] }); await N.guardaMenu({ id: "m", nombre: "M", dias: [] }); await N.archivaMenu("m");
await N.alimentosPropios(); await N.altaAlimento({ nombre: "A", gramos: 10, fuente: "propio" }); await N.platillos(); await N.guardaPlatillo({ nombre: "P", ingredientes: [] }); await N.guardaPlatillo({ id: "q", nombre: "P", ingredientes: [] });
await N.pruebaMenu("p", []); await N.revisaMenu("m");
for (const q of llamadas.filter((x) => x.tabla)) {
  const filtro = q.pasos.some((p) => p[0] === "eq" && p[1] === "cuenta_id" && p[2] === "c1"), inserta = q.pasos.find((p) => p[0] === "insert");
  ok(filtro || (inserta && inserta[1].cuenta_id === "c1"), q.tabla + " · " + q.pasos.map((p) => p[0]).join(">") + " va con su consultorio");
}
ok(!llamadas.some((q) => q.pasos && q.pasos.some((p) => p[0] === "delete")), "los menús nunca se borran");
ok(llamadas.some((q) => q.rpc === "salud_menu_revisa" && q.a.p_menu === "m"), "el PDF le pide a la base que revise el menú");
ok(llamadas.some((q) => q.rpc === "salud_menu_prueba" && q.a.p_cuenta === "c1"), "la prueba de alergias va con su consultorio");
await N.pinEntra("hf-aparato-1", "4831"); await N.pinGuarda("hf-aparato-1", "u1", "5920", "pase-1");
const pinRpc = llamadas.find((x) => x.rpc === "nuvoor_pin_entra"), pinG = llamadas.find((x) => x.rpc === "nuvoor_pin_guarda");
ok(pinRpc && pinRpc.a.p_cuenta === "c1" && pinRpc.a.p_aparato === "hf-aparato-1", "el PIN se revisa en la base con el PIN único, con su consultorio y su aparato");
ok(pinG && pinG.a.p_pase === "pase-1" && pinG.a.p_persona === "u1", "cambiar el PIN usa el pase del PIN actual");
ok(!llamadas.some((x) => /^salud_pin|^salud_checar/.test(x.rpc || "")), "ya no usa el PIN propio de antes");
ok(Object.keys(guardado).length === 0, "no guarda nada en el navegador");
console.log(fallas ? fallas + " FALLAS" : "LA CAPA DE DATOS PASÓ");
process.exit(fallas ? 1 : 0);
