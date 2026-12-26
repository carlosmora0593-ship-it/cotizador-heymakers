// Pruebas de pantalla de la etapa 3 (menús, alimentos, alergias y PDF) con datos de ejemplo (?demo=1).
//   (cd public && python3 -m http.server 8790) &
//   CHROME=/ruta/a/chromium node tests/health-menus-ui.mjs http://127.0.0.1:8790/salud/ [carpeta-de-capturas]
import puppeteer from "puppeteer-core"; import fs from "fs";
const BASE = process.argv[2] || "http://127.0.0.1:8790/salud/", FOTOS = process.argv[3] || "";
const exe = process.env.CHROME || (await import("@sparticuz/chromium").then((m) => m.default.executablePath()).catch(() => null));
const browser = await puppeteer.launch({ executablePath: exe, headless: true, args: ["--no-sandbox"] });
let fallas = 0, n = 0;
const ok = (cond, que) => { n++; if (cond) console.log("ok · " + que); else { fallas++; console.log("FALLA · " + que); } };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
if (FOTOS) fs.mkdirSync(FOTOS, { recursive: true });
async function abre(q, ancho = 390, tema = "claro") {
  const page = await browser.newPage(), errores = [];
  page.on("pageerror", (e) => errores.push(e.message)); page.on("dialog", (d) => d.accept());
  await page.emulateTimezone("America/Mexico_City");
  await page.setViewport({ width: ancho, height: ancho < 700 ? 844 : ancho < 1000 ? 1112 : 900, deviceScaleFactor: ancho < 1000 ? 2 : 1 });
  await page.setRequestInterception(true);
  page.on("request", (r) => (/^https?:\/\/(127\.0\.0\.1|localhost)/.test(r.url()) ? r.continue() : r.abort()));
  await page.evaluateOnNewDocument((tema) => { try { localStorage.setItem("nuvoor-hf-tema", tema); } catch (e) {} }, tema);
  await page.goto(BASE + "?demo=1&" + q, { waitUntil: "domcontentloaded" }); await espera(700);
  await page.evaluate(() => { const e = document.querySelector('#bloqueo [data-pin="acc:abrir"]'); if (e) e.click(); }); await espera(60);
  for (const d of ["4", "8", "3", "1", "listo"]) { await clic(page, '[data-pin="' + d + '"]'); await espera(50); }
  await espera(300); page.errores = errores; return page;
}
const clic = (p, s) => p.evaluate((s) => { const L = [...document.querySelectorAll(s)]; const e = L.find((x) => x.offsetParent !== null) || L[0]; if (!e) throw new Error("no existe " + s); e.click(); }, s);
const txt = (p, s) => p.$eval(s, (e) => e.innerText).catch(() => "");
const cuenta = (p, s) => p.$$eval(s, (L) => L.length);
const ficha = async (p, id) => { await clic(p, '[data-ir="pacientes"]'); await espera(250); await clic(p, '[data-a="abre-pac"][data-id="' + id + '"]'); await espera(600); };
const busca = async (p, q) => { await p.evaluate((q) => { const e = document.querySelector('#hform [name="m-q"]'); e.value = q; e.dispatchEvent(new Event("input", { bubbles: true })); }, q); await espera(120); };
const desborda = (p) => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll("#menued .tarjeta")].some((e) => e.scrollWidth > e.clientWidth + 1));
// Foto de la pantalla, o del editor completo (que vive en una capa fija con su propio desplazamiento).
async function foto(p, nombre, completo) {
  if (!FOTOS) return;
  await p.evaluate(() => { const t = document.querySelector("#toast"); if (t) t.hidden = true; });
  if (completo) { await p.addStyleTag({ content: "body>*:not(#menued){display:none!important}.menued{position:absolute!important;inset:0 0 auto 0!important;min-height:100vh;height:auto!important}.menued .flujo-cuerpo{overflow:visible!important;flex:none}" }); await espera(150); }
  await p.screenshot({ path: FOTOS + "/" + nombre + ".png", fullPage: !!completo });
  if (completo) { await p.evaluate(() => { const s = [...document.querySelectorAll("style")].pop(); s.remove(); }); await espera(80); }
}

// 1. Nutrióloga dueña: menú de Fernanda (alérgica a lácteos y ajonjolí) desde una plantilla
{
  const p = await abre("como=dueno");
  await ficha(p, "x-10");
  ok(/Menús/.test(await txt(p, "#menus")), "la ficha de nutrición trae la tarjeta de menús");
  await clic(p, '[data-a="m-nuevo"]'); await espera(1500);
  ok((await cuenta(p, '#hoja [data-a="m-desde"]')) === 3, "ofrece empezar de cero o desde las 2 plantillas");
  await clic(p, '[data-a="m-desde"][data-id="m-1"]'); await espera(700);
  const ed = await txt(p, "#menued");
  ok(/Se quitó de la plantilla/.test(ed) && /Avena con fruta/.test(ed) && /Yogur natural/.test(ed), "de la plantilla se quita lo que lleva leche, y dice qué");
  ok(/Alergias a alimentos: Leche y lácteos, Ajonjolí/.test(ed), "arriba van sus alergias a alimentos");
  ok(/Ajonjolí no es de los 8 grupos/.test(ed), "dice que el ajonjolí sólo se reconoce por el nombre");
  ok(/Menú de Fernanda · 1,600 kcal/.test(await p.$eval('[name="m-nombre"]', (e) => e.value)), "el menú se llama como la paciente");
  await foto(p, "cel-01-menu-desde-plantilla", true);
  // Agregar al desayuno
  await clic(p, '[data-a="m-agrega"][data-t="0"]'); await espera(300);
  await busca(p, "leche");
  ok(await p.evaluate(() => [...document.querySelectorAll(".m-r.choca")].some((b) => b.disabled && /Leche descremada/.test(b.innerText) && /Choca con su alergia a Leche y lácteos/.test(b.innerText))), "la leche sale tachada y no se puede elegir");
  await foto(p, "cel-02-buscar-leche-bloqueada");
  await busca(p, "queso");
  ok(await p.evaluate(() => [...document.querySelectorAll(".m-r")].filter((b) => /queso/i.test(b.querySelector("b").innerText)).every((b) => b.disabled)), "todo lo que se llama queso choca, también los de USDA");
  ok(/USDA · traducido/.test(await txt(p, "#m-res")), "cada alimento dice de qué base viene");
  await busca(p, "huevo");
  await clic(p, '.m-r[data-ref="c:huevo"]'); await espera(300);
  ok(/Huevo/.test(await txt(p, "#menued .m-tiempo:nth-of-type(1)")) || /Huevo/.test(await txt(p, "#menued")), "el huevo entra al desayuno");
  // Gramos → medida casera
  await p.evaluate(() => { const e = document.querySelector('[data-a="m-gramos"][data-t="0"][data-i="0"]'); e.value = "150"; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); }); await espera(200);
  ok(/3 piezas/.test(await txt(p, "#menued")), "150 g de huevo se leen como 3 piezas");
  // Alta de un alimento propio con su fuente
  await clic(p, '[data-a="m-agrega"][data-t="1"]'); await espera(250);
  await clic(p, '[data-a="m-alta"]'); await espera(250);
  await p.evaluate(() => { const f = document.querySelector("#hform"); f.elements.nombre.value = "Palomitas naturales"; f.elements.grupo.value = "Botanas"; f.elements.porcion.value = "2 tazas"; f.elements.gramos.value = "16"; f.elements.kcal.value = "62"; f.elements.prot.value = "2"; f.elements.carb.value = "12"; f.elements.grasa.value = "0.7"; f.elements.fuente.value = "etiqueta"; f.elements.detalle.value = "Empaque de la marca"; });
  await foto(p, "cel-03-alta-alimento-con-fuente");
  await p.evaluate(() => document.querySelector("#hform").requestSubmit()); await espera(500);
  ok(/Palomitas naturales/.test(await txt(p, "#m-res")) && /Del consultorio/.test(await txt(p, "#m-res")) && /Etiqueta del producto · Empaque de la marca/.test(await txt(p, "#m-res")), "el alimento nuevo sale en la búsqueda con su fuente");
  await clic(p, '.m-r:not([disabled])'); await espera(300);
  // Platillo nuevo con ajonjolí: choca por el nombre de un ingrediente
  await clic(p, '[data-a="m-agrega"][data-t="2"]'); await espera(250);
  await clic(p, '[data-a="m-plat-nuevo"]'); await espera(250);
  await p.evaluate(() => { document.querySelector('#hform [name="p-nombre"]').value = "Pollo con verduras"; });
  for (const [q, ref] of [["pollo", "c:pollo"], ["brocoli", "c:brocoli"], ["arroz", "c:arroz"]]) { await clic(p, '[data-a="p-agrega"]'); await espera(200); await busca(p, q); await clic(p, '.m-r[data-ref="' + ref + '"]'); await espera(200); }
  const prep = (v) => p.evaluate((v) => { const e = document.querySelector('#hform [name="p-prep"]'); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); }, v);
  await prep("Asa el pollo con cebolla y sirve con queso."); await espera(100);
  const av = await txt(p, "#p-falta");
  ok(/cebolla/.test(av) && /queso/.test(av), "avisa que la preparación nombra cebolla y queso, que no están en los ingredientes");
  await p.evaluate(() => document.querySelector("#p-falta").scrollIntoView({ block: "center" })); await espera(100);
  await foto(p, "cel-04b-preparacion-nombra-lo-que-falta");
  await prep("Asa el pollo, cuece el brócoli al vapor y sirve con el arroz."); await espera(100);
  ok(!(await txt(p, "#p-falta")).trim(), "con todo en los ingredientes ya no avisa");
  await foto(p, "cel-04-platillo-nuevo");
  await p.evaluate(() => document.querySelector("#hform").requestSubmit()); await espera(500);
  ok(/Pollo con verduras/.test(await txt(p, "#m-res")), "el platillo nuevo sale en Platillos del consultorio");
  await p.evaluate(() => [...document.querySelectorAll('.m-r[data-ref^="q:"]')].find((b) => /Pollo con verduras/.test(b.innerText)).click()); await espera(300);
  ok((await p.evaluate(() => [...document.querySelectorAll('#menued .m-tiempo')][2].innerText.includes('Pollo con verduras'))), "el platillo entra a la comida, donde se pidió");
  await foto(p, "cel-05-menu-armado", true);
  ok(!(await desborda(p)), "el editor no se sale de la pantalla en el celular");
  await clic(p, '#menued .flujo-cab [data-a="m-guarda"]'); await espera(500);
  ok(/versión 1/.test(await txt(p, "#menued .flujo-cab")), "se guarda el menú (versión 1)");
  // PDF
  await clic(p, '#menued [data-a="m-pdf"]'); await espera(2500);
  const pdf = await p.evaluate(() => window.__hfMenus.estado.ultimoPdf);
  ok(pdf && /^Menu-Fernanda-Torres\.pdf$/.test(pdf.nombre) && pdf.paginas >= 2, "sale el PDF (" + (pdf ? pdf.paginas : 0) + " páginas)");
  if (pdf && FOTOS) fs.writeFileSync(FOTOS + "/menu-fernanda.pdf", Buffer.from(pdf.datos.split(",")[1], "base64"));
  // Después le registran alergia al huevo: el PDF ya no sale
  await p.evaluate(() => window.HFDemo.agregaAlergia("x-10", { tipo: "alimento", clave: "huevo", nombre: "Huevo" }));
  await clic(p, '#menued [data-a="m-cierra"]'); await espera(300);
  await clic(p, '#menus [data-a="m-pdf"]'); await espera(800);
  ok(/El PDF no sale todavía/.test(await txt(p, "#hoja")) && /Huevo/.test(await txt(p, "#hoja")), "si después le registran alergia al huevo, el PDF no sale y dice por qué");
  await foto(p, "cel-06-pdf-bloqueado-por-alergia-nueva");
  ok(!p.errores.length, "sin errores en la página" + (p.errores.length ? ": " + p.errores[0] : ""));
  await p.close();
}
// 2. Registrar una alergia a un alimento: los 8 grupos
{
  const p = await abre("como=nutri");
  await ficha(p, "x-1");
  await clic(p, '[data-a="x-alergia"]'); await espera(200);
  await p.evaluate(() => { const f = document.querySelector("#hform"); f.elements.tipo.value = "alimento"; f.elements.tipo.dispatchEvent(new Event("change", { bubbles: true })); }); await espera(100);
  ok(await p.evaluate(() => !document.querySelector('#hform [data-solo="alimento"]').hidden && document.querySelectorAll('#hform [name="grupoal"] option').length === 9), "a un alimento le ofrece los 8 grupos y «otro»");
  await foto(p, "cel-07-alergia-a-alimento");
  await p.evaluate(() => { const f = document.querySelector("#hform"); f.elements.grupoal.value = "mariscos"; f.requestSubmit(); }); await espera(400);
  ok(/Mariscos/.test(await txt(p, "#alergias")), "queda registrada la alergia a mariscos");
  await p.close();
}
// 3. Quien no es de nutrición no ve menús
{
  const p = await abre("como=psico"); await ficha(p, "x-6");
  ok(!(await cuenta(p, "#menus")), "el psicólogo no ve menús"); await p.close();
  const r = await abre("como=recepcion"); await ficha(r, "x-0");
  ok(!(await cuenta(r, "#menus")), "recepción no ve menús"); await r.close();
}
// 4. Mariana (alérgica a nueces) con su menú; tableta, laptop y noche
for (const [ancho, pre, tema] of [[834, "tab", "claro"], [1440, "lap", "claro"], [390, "noche-cel", "oscuro"], [1440, "noche-lap", "oscuro"]]) {
  const p = await abre("como=dueno", ancho, tema); await ficha(p, "x-0");
  await foto(p, pre + "-01-ficha-con-menus");
  await clic(p, '#menus [data-a="m-abre"]'); await espera(1500);
  ok(/Alergias a alimentos: Nueces y almendras/.test(await txt(p, "#menued")), pre + ": abre el menú de Mariana con su alergia arriba");
  await foto(p, pre + "-02-editor", true);
  await clic(p, '[data-a="m-agrega"][data-t="1"]'); await espera(250); await busca(p, "almendra");
  ok(await p.evaluate(() => [...document.querySelectorAll(".m-r")].filter((b) => /almendra/i.test(b.querySelector("b").innerText)).every((b) => b.disabled)), pre + ": todo lo que lleva almendra choca");
  await foto(p, pre + "-03-buscar-almendra");
  ok(!(await desborda(p)), pre + ": nada se sale de la pantalla");
  ok(!p.errores.length, pre + ": sin errores" + (p.errores.length ? ": " + p.errores[0] : ""));
  await p.close();
}
await browser.close();
console.log(n + " revisiones, " + fallas + " fallas");
if (fallas) process.exit(1);
console.log("LAS PANTALLAS DE MENÚS PASARON");
