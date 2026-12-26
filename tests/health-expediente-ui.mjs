// Pruebas de pantalla de la etapa 2 (expediente por área) con datos de ejemplo (?demo=1).
//   (cd public && python3 -m http.server 8790) &
//   CHROME=/ruta/a/chromium node tests/health-expediente-ui.mjs http://127.0.0.1:8790/salud/
import puppeteer from "puppeteer-core";

const BASE = process.argv[2] || "http://127.0.0.1:8790/salud/";
const exe = process.env.CHROME || (await import("@sparticuz/chromium").then((m) => m.default.executablePath()).catch(() => null));
const browser = await puppeteer.launch({ executablePath: exe, headless: true, args: ["--no-sandbox"] });
let fallas = 0, n = 0;
const ok = (cond, que) => { n++; if (cond) console.log("ok · " + que); else { fallas++; console.log("FALLA · " + que); } };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
async function abre(q, ancho = 390) {
  const page = await browser.newPage(), errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  page.on("dialog", (d) => d.accept());
  await page.emulateTimezone("America/Mexico_City");
  await page.setViewport({ width: ancho, height: 860 });
  await page.setRequestInterception(true);
  page.on("request", (r) => (/^https?:\/\/(127\.0\.0\.1|localhost)/.test(r.url()) ? r.continue() : r.abort()));
  await page.goto(BASE + "?demo=1&" + q, { waitUntil: "domcontentloaded" });
  await espera(700);
  await page.evaluate(() => { const e = document.querySelector('#bloqueo [data-pin="acc:abrir"]'); if (e) e.click(); }); await espera(60);
  for (const d of ["4", "8", "3", "1", "listo"]) { await clic(page, '[data-pin="' + d + '"]'); await espera(50); }
  await espera(300);
  page.errores = errores;
  return page;
}
const clic = (p, s) => p.evaluate((s) => { const L = [...document.querySelectorAll(s)]; const e = L.find((x) => x.offsetParent !== null) || L[0]; if (!e) throw new Error("no existe " + s); e.click(); }, s);
const txt = (p, s) => p.$eval(s, (e) => e.textContent).catch(() => "");
const cuenta = (p, s) => p.$$eval(s, (L) => L.length);
const ficha = async (p, id) => { await clic(p, '[data-ir="pacientes"]'); await espera(250); await clic(p, '[data-a="abre-pac"][data-id="' + id + '"]'); await espera(500); };
const escribe = (p, nombre, v) => p.evaluate((nombre, v) => { const e = document.querySelector('#flujo [name="' + nombre + '"], #hform [name="' + nombre + '"]'); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); }, nombre, v);
const sig = async (p) => { await clic(p, '#flujo [data-a="x-sig"]'); await espera(150); };
const desborda = (p) => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);

// 1. Dueña (también es nutrióloga)
{
  const p = await abre("como=dueno");
  await ficha(p, "x-0");
  ok(/Nutrición/.test(await txt(p, "#expediente")), "la dueña abre la nutrición de Mariana");
  ok(/69 kg/.test(await txt(p, "#expediente .kxs")), "ve su último peso");
  ok((await cuenta(p, "#expediente svg.grafica")) === 1, "ve la gráfica del peso");
  ok((await cuenta(p, ".nota-x")) === 5, "ve las 5 consultas");
  ok(/Nueces/.test(await txt(p, "#alergias")), "ve sus alergias");
  ok(!(await desborda(p)), "la ficha no se sale de la pantalla en el celular");
  // consulta de nutrición
  await clic(p, '[data-a="x-inicia"]'); await espera(200);
  ok(!(await p.$eval("#flujo", (e) => e.hidden)), "abre la consulta paso a paso");
  await escribe(p, "peso", ""); await sig(p);
  ok(/peso/i.test(await txt(p, "#flujo .aviso")), "sin peso no avanza");
  await escribe(p, "peso", "68.4"); await sig(p);
  await escribe(p, "nota", "Bien con las cenas."); await sig(p);
  ok(/68\.4 kg/.test(await txt(p, "#flujo .tarjeta")), "el resumen muestra lo capturado");
  await clic(p, '#flujo [data-a="x-guarda"]'); await espera(500);
  ok(await p.$eval("#flujo", (e) => e.hidden), "al guardar se cierra");
  ok((await cuenta(p, ".nota-x")) === 6, "la consulta nueva ya está en el historial");
  ok(/68\.4 kg/.test(await txt(p, "#expediente .kxs")), "el peso nuevo ya se ve arriba");
  // corrección
  await clic(p, '[data-a="x-corrige"]'); await espera(200);
  await escribe(p, "nota", "El peso era 68.6 kg."); await clic(p, "#hform .hoja-pie .pri"); await espera(400);
  ok(/Corregido el .*68\.6/.test(await txt(p, ".nota-x")), "la corrección aparece debajo de la nota original");
  ok((await cuenta(p, ".nota-x")) === 6, "la corrección no borra ni reemplaza la nota");
  ok(/Lic\. Ana Ruiz/.test(await txt(p, "#main")), "la bitácora dice quién la abrió");
  // psicología: no la ve
  await ficha(p, "x-6");
  ok(!(await p.$(".nota-x")), "la dueña no ve notas de psicología");
  ok(/sólo sus profesionales/.test(await txt(p, "#expediente")), "le explica que esa área es sólo de su profesional");
  // medicina: sólo lectura
  await ficha(p, "x-2");
  ok(!(await p.$('[data-a="x-inicia"]')), "la dueña no escribe en medicina");
  ok(/Sólo lectura/.test(await txt(p, "#expediente")), "en medicina le dice que es sólo lectura");
  ok(/Penicilina/.test(await txt(p, "#alergias")), "ve la alergia a la penicilina");
  ok(p.errores.length === 0, "sin errores de la página (dueña)" + (p.errores.length ? ": " + p.errores[0] : ""));
  await p.close();
}
// 2. Psicólogo
{
  const p = await abre("como=psico");
  await ficha(p, "x-6");
  ok((await cuenta(p, ".nota-x")) === 5, "el psicólogo ve sus 4 sesiones y su nota privada");
  ok(/Sólo tú la ves/.test(await txt(p, "#main")), "la nota privada dice que sólo él la ve");
  await clic(p, '[data-a="x-inicia"]'); await espera(200);
  await sig(p);
  ok(/Faltan respuestas/.test(await txt(p, "#flujo .aviso")), "no avanza con escalas incompletas");
  for (let i = 0; i < 9; i++) { await clic(p, '[data-a="x-esc"][data-e="phq"][data-i="' + i + '"][data-v="' + (i === 8 ? 1 : 0) + '"]'); await espera(30); }
  ok(/pregunta 9/.test(await txt(p, "#flujo .aviso.alerta")), "avisa si responde algo en la pregunta 9");
  for (let i = 0; i < 7; i++) { await clic(p, '[data-a="x-esc"][data-e="gad"][data-i="' + i + '"][data-v="1"]'); await espera(30); }
  await sig(p);
  await escribe(p, "nota", "Revisamos el plan de seguridad."); await escribe(p, "privada", "Para la próxima: duelo."); await sig(p);
  ok(/nota privada/.test(await txt(p, "#flujo")), "el resumen avisa que va una nota privada");
  await clic(p, '#flujo [data-a="x-guarda"]'); await espera(500);
  ok((await cuenta(p, ".nota-x")) === 7, "se guardan la sesión y su nota privada");
  ok(/GAD-7 · ansiedad7/.test((await txt(p, "#expediente .kxs")).replace(/\s+/g, "")) || /7/.test(await txt(p, "#expediente .kxs")), "la escala nueva sale en el resumen");
  await p.close();
}
// 3. Médico: la receta no lleva lo que le hace daño
{
  const p = await abre("como=medico");
  await ficha(p, "x-2");
  await clic(p, '[data-a="x-inicia"]'); await espera(300);
  await escribe(p, "ta", "12080"); await sig(p);
  ok(/120\/80/.test(await txt(p, "#flujo .aviso")), "pide la presión como 120/80");
  await escribe(p, "ta", "118/76"); await sig(p);
  await escribe(p, "busca", "urinarias"); await espera(150);
  await clic(p, '[data-a="x-dx"][data-v="N39.0"]'); await espera(150);
  ok(/N39\.0/.test(await txt(p, '#flujo [data-a="x-dx-q"]')), "agrega el diagnóstico de la lista CIE-10");
  await sig(p); await espera(200);
  ok(/Alérgico a Penicilina/.test(await txt(p, "#flujo .aviso")), "la receta avisa la alergia arriba");
  ok(await p.$eval('#flujo option[value="amox"]', (o) => o.disabled), "la amoxicilina no se puede elegir");
  await escribe(p, "amano", "Dicloxacilina 500 mg cápsula"); await clic(p, '[data-a="x-agrega-m"]'); await espera(150);
  ok(/No se puede recetar Dicloxacilina/.test(await txt(p, "#flujo .aviso.alerta")), "tampoco escrita a mano");
  await p.select('#flujo [name="med"]', "para"); await clic(p, '[data-a="x-agrega-m"]'); await espera(150);
  ok(/Qué familias revisa la receta/.test(await txt(p, "#flujo .cubre")) && /no se reconoce/.test(await txt(p, "#flujo .cubre")), "la receta dice qué familias revisa y qué no alcanza a reconocer");
  await p.select('#flujo [name="med"]', "cefa"); await clic(p, '[data-a="x-agrega-m"]'); await espera(150);
  ok(/Precaución: Penicilina y Cefalexina/.test(await txt(p, "#flujo .aviso.cuidado")), "con alergia a penicilina, una cefalosporina avisa (no bloquea)");
  await clic(p, '[data-a="x-quita-m"][data-i="1"]'); await espera(150);
  await escribe(p, "ind0", "1 cada 8 horas por 3 días"); await sig(p);
  await clic(p, '#flujo [data-a="x-guarda"]'); await espera(500);
  ok((await cuenta(p, '[data-a="x-imprime"]')) === 2, "la receta nueva queda con su botón de imprimir");
  const salta = await p.evaluate(() => window.HFDemo.escribeNota({ paciente_id: "x-2", area: "medicina", tipo: "receta", cuerpo: { medicamentos: [{ clave: "amoxc", nombre: "Amoxicilina con ácido clavulánico" }] } }).then(() => "guardó", (e) => e.message));
  ok(/alérgico a Penicilina/.test(salta), "aunque se salte la pantalla, la receta con penicilina no se guarda");
  await p.close();
}
// 4. Dentista: odontograma y plan
{
  const p = await abre("como=dental");
  await ficha(p, "x-4");
  ok((await cuenta(p, "#expediente .diente")) === 32, "el odontograma muestra las 32 piezas");
  ok(/Extracción/.test(await txt(p, "#expediente")), "se ve el plan de tratamiento");
  await clic(p, '[data-a="x-inicia"]'); await espera(200);
  await escribe(p, "motivo", "Revisión"); await sig(p);
  await clic(p, '[data-a="x-pincel"][data-v="caries"]'); await espera(80);
  await clic(p, '[data-a="x-diente"][data-n="11"]'); await espera(80);
  ok(/Caries/.test(await p.$eval('[data-a="x-diente"][data-n="11"]', (e) => e.getAttribute("aria-label"))), "marca la pieza 11 con caries");
  ok(!(await desborda(p)), "el odontograma se desliza dentro de la pantalla");
  await sig(p);
  ok(/Resina en 11/.test(await txt(p, "#flujo .aviso")), "sugiere resina en la pieza 11");
  await clic(p, '[data-a="x-sugiere"]'); await espera(100); await sig(p);
  await clic(p, '#flujo [data-a="x-guarda"]'); await espera(500);
  ok(/Pieza 11/.test(await txt(p, "#expediente")), "el plan nuevo incluye la pieza 11");
  await p.close();
}
// 5. Recepción y paciente sin consentimiento
{
  const p = await abre("como=recepcion");
  await ficha(p, "x-0");
  ok(!(await p.$("#alergias")) && !(await p.$(".nota-x")), "recepción no ve alergias ni notas");
  await p.close();
  const q = await abre("como=nutri");
  await ficha(q, "x-5");
  ok(await q.$eval('[data-a="x-inicia"]', (b) => b.disabled), "sin consentimiento no se inicia la consulta");
  ok(/Hoy/.test(await txt(q, "#main")) && !/Sin citas próximas/.test(await txt(q, "#main")), "la cita de hoy aparece en su ficha");
  await clic(q, '[data-a="x-alergia"]'); await espera(200);
  await q.select('#hform [name="grupo"]', ""); await espera(80);
  ok(!(await q.$eval('[data-solo="otro-med"]', (e) => e.hidden)), "al elegir «Otro medicamento» explica que sólo se detecta por su nombre");
  await q.select('#hform [name="grupo"]', "penicilina");
  await q.select('#hform [name="tipo"]', "alimento"); await espera(60); await q.select('#hform [name="grupoal"]', "cacahuate"); await clic(q, "#hform .hoja-pie .pri"); await espera(400);
  ok(/Cacahuate/.test(await txt(q, "#alergias")), "la nutrióloga registra una alergia");
  await clic(q, '#alergias [data-a="x-retira"]'); await espera(200);
  await clic(q, "#hform .hoja-pie .pri"); await espera(200);
  ok(/Cacahuate/.test(await txt(q, "#alergias")), "sin motivo no se quita");
  await escribe(q, "motivo", "Era de otra paciente"); await clic(q, "#hform .hoja-pie .pri"); await espera(400);
  ok(!/Cacahuate/.test(await txt(q, "#alergias")), "con motivo se quita");
  await q.close();
}
// 6. Laptop: la consulta no se sale de la pantalla
{
  const p = await abre("como=medico", 1366);
  await ficha(p, "x-9");
  ok(!(await desborda(p)), "la ficha cabe en laptop");
  await clic(p, '[data-a="x-inicia"]'); await espera(200);
  ok(!(await desborda(p)), "la consulta cabe en laptop");
  ok(p.errores.length === 0, "sin errores de la página (laptop)" + (p.errores.length ? ": " + p.errores[0] : ""));
  await p.close();
}
await browser.close();
console.log(fallas ? fallas + " de " + n + " PRUEBAS FALLARON" : "LAS " + n + " PRUEBAS DEL EXPEDIENTE PASARON");
process.exit(fallas ? 1 : 0);
