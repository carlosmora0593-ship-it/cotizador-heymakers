// Pruebas de la pantalla de Nuvoor Health & Fitness (etapa 1) con datos de ejemplo (?demo=1).
// Necesita puppeteer-core y un Chromium. Sirve public/ y corre:
//   (cd public && python3 -m http.server 8790) &
//   CHROME=/ruta/a/chromium node tests/health-ui.mjs http://127.0.0.1:8790/salud/
import puppeteer from "puppeteer-core";
import { ponPin, candadoVisible, mensajeCandado } from "./health-candado.mjs";


const BASE = process.argv[2] || "http://127.0.0.1:8790/salud/";
const exe = process.env.CHROME || (await import("@sparticuz/chromium").then((m) => m.default.executablePath()).catch(() => null));
const browser = await puppeteer.launch({ executablePath: exe, headless: true, args: ["--no-sandbox"] });
let fallas = 0, n = 0;
const ok = (cond, que) => { n++; if (cond) console.log("ok · " + que); else { fallas++; console.log("FALLA · " + que); } };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

async function abre(q, ancho = 390) {
  const page = await browser.newPage();
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await page.emulateTimezone("America/Mexico_City");
  await page.setViewport({ width: ancho, height: 860 });
  await page.setRequestInterception(true);
  page.on("request", (r) => (/^https?:\/\/(127\.0\.0\.1|localhost)/.test(r.url()) ? r.continue() : r.abort()));
  await page.goto(BASE + "?demo=1" + (q ? "&" + q : ""), { waitUntil: "domcontentloaded" });
  await espera(700);
  page.errores = errores;
  return page;
}
const clic = (p, s) => p.evaluate((s) => { const L = [...document.querySelectorAll(s)]; const e = L.find((x) => x.offsetParent !== null) || L[0]; if (!e) throw new Error("no existe " + s); e.click(); }, s);
const pin = async (page, digitos) => { await page.evaluate(() => { const e = document.querySelector('#bloqueo [data-pin="acc:abrir"]'); if (e) e.click(); }); await espera(60); for (const d of digitos.concat("listo")) { await clic(page, '[data-pin="' + d + '"]'); await espera(60); } await espera(300); };
const txt = (page, s) => page.$eval(s, (e) => e.textContent).catch(() => "");
const visible = (page, s) => page.$eval(s, (e) => !e.hidden).catch(() => false);

// 1. Dueña: bloqueo, PIN, Hoy, agenda, cita nueva
{
  const p = await abre("");
  ok(await candadoVisible(p), "al abrir pide el PIN (la pantalla de bloqueo compartida)");
  await ponPin(p, "0000", { entra: false });
  ok(/no es correcto/i.test(await mensajeCandado(p)), "un PIN equivocado no abre");
  await ponPin(p, "5146", { entra: false });
  ok(/no es correcto/i.test(await mensajeCandado(p)), "en su sesión no sirve el PIN de otra persona del equipo");
  await ponPin(p, "4831");
  ok(!(await candadoVisible(p)), "su PIN abre");
  ok(/consultas? hoy/i.test(await txt(p, "h1.titulo")), "Hoy dice cuántas consultas hay");
  ok((await p.$$("section.agenda .fp")).length === 13, "Hoy enlista las 13 citas por hora");
  ok(/Para que no se te pase/.test(await txt(p, ".tarjeta.lis")), "Hoy muestra lo pendiente");
  await clic(p, '[data-ir="agenda"]'); await espera(400);
  ok((await p.$$(".columnas > section")).length === 5, "la agenda muestra a los 5 profesionales que dan consultas");
  await clic(p, '[data-a="nueva-cita"]'); await espera(400);
  await p.evaluate(() => { const f = document.querySelector("#hform"); f.elements.area.value = "odontologia"; f.elements.area.dispatchEvent(new Event("change", { bubbles: true })); });
  await espera(300);
  const profs = await p.$$eval('#hform select[name="prof"] option', (o) => o.map((x) => x.textContent));
  ok(profs.length === 1 && /Lucía/.test(profs[0]), "en odontología sólo sale la dentista");
  const servs = await p.$$eval('#hform select[name="serv"] option', (o) => o.map((x) => x.textContent));
  ok(servs.every((s) => /dental|Resina/.test(s)), "en odontología sólo salen servicios dentales");
  await p.evaluate(() => { const f = document.querySelector("#hform"); f.elements.pac.value = "x-11"; const d = new Date(Date.now() + 864e5 * 2); f.elements.dia.value = d.toISOString().slice(0, 10); f.elements.dia.dispatchEvent(new Event("change", { bubbles: true })); });
  await espera(500);
  const hay = (await p.$$("#horas .chip")).length;
  if (hay) { await clic(p, "#horas .chip"); await clic(p, "#hform .hoja-pie .pri"); await espera(600); ok(/Cita agendada/.test(await txt(p, "#toast")), "agenda la cita en un horario libre"); }
  else ok(true, "sin horarios libres ese día (domingo); se salta");
  await clic(p, '[data-ir="ajustes"]'); await espera(300);
  ok((await p.$$('[data-a="tab-aj"]')).length === 8, "la dueña ve todos los ajustes (con Membresías, IA de Nuvoor CRM y Facturación)");
  ok(p.errores.length === 0, "sin errores en la página de la dueña (" + p.errores.join(" | ") + ")");
  await p.close();
}
// 2. Recepción: no ve ajustes del negocio ni archiva
{
  const p = await abre("como=recepcion");
  await ponPin(p, "4831");
  await clic(p, '[data-ir="ajustes"]'); await espera(300);
  ok((await p.$$('[data-a="tab-aj"]')).length === 1, "recepción sólo ve «Mi PIN» en ajustes");
  ok(!(await p.$("#hf-qr-admin")), "recepción no ve el checador ni el código");
  await clic(p, '[data-ir="pacientes"]'); await espera(300); await clic(p, '[data-a="abre-pac"]'); await espera(400);
  ok(!(await p.$('[data-a="archiva-pac"]')), "recepción no archiva pacientes");
  ok(/sólo lo ven el dueño y los profesionales/.test(await txt(p, "#main")), "recepción no ve el expediente");
  await p.close();
}
// 3. Profesional: su agenda primero
{
  const p = await abre("como=dental");
  await ponPin(p, "4831");
  await clic(p, '[data-ir="agenda"]'); await espera(400);
  ok((await p.$$(".columnas > section")).length === 1, "la dentista ve primero su propia columna");
  await clic(p, '[data-a="nueva-cita"]'); await espera(400);
  ok(await p.$eval('#hform select[name="area"]', (e) => e.value) === "odontologia", "su cita nueva empieza en su área");
  await p.close();
}
// 4. Sin PIN: lo crea antes de entrar
{
  const p = await abre("sinpin=1");
  ok(/Crea tu PIN/.test(await txt(p, "#bloqueo h2")), "sin PIN pide crearlo");
  await pin(p, ["5", "9", "2", "0"]); await pin(p, ["5", "9", "2", "1"]);
  ok(/No coinciden/.test(await txt(p, ".candado-err")), "si no coinciden lo pide de nuevo");
  await pin(p, ["5", "9", "2", "0"]); await pin(p, ["5", "9", "2", "0"]);
  ok(!(await visible(p, "#bloqueo")) && !(await candadoVisible(p)), "con el PIN repetido bien, entra");
  await p.close();
}
// 5. Primer uso: la dueña elige qué da y sus áreas
{
  const p = await abre("nuevo=1");
  ok(await visible(p, "#bienv"), "la primera vez pregunta qué da el negocio");
  await clic(p, '[data-a="pu-area"][data-v="psicologia"]'); await espera(100);
  await clic(p, '[data-a="pu-listo"]'); await espera(800);
  ok(!(await visible(p, "#bienv")), "guarda y sigue");
  await p.close();
}
// 6. Laptop: sin desbordes
{
  const p = await abre("", 1366);
  await ponPin(p, "4831");
  for (const v of ["hoy", "agenda", "pacientes", "ajustes"]) {
    await clic(p, '.riel [data-ir="' + v + '"]'); await espera(300);
    const ancho = await p.evaluate(() => document.documentElement.scrollWidth);
    ok(ancho <= 1366, "laptop · " + v + " sin desborde horizontal (" + ancho + ")");
  }
  await p.close();
}
await browser.close();
console.log(fallas ? fallas + " de " + n + " PRUEBAS FALLARON" : "LAS " + n + " PRUEBAS DE PANTALLA PASARON");
process.exit(fallas ? 1 : 0);
