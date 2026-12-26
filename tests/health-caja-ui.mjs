// Pruebas de pantalla de la etapa 4 (cobros, recibo, clases, membresías y la IA de Nuvoor CRM) con datos de ejemplo (?demo=1).
//   (cd public && python3 -m http.server 8790) &
//   CHROME=/ruta/a/chromium node tests/health-caja-ui.mjs http://127.0.0.1:8790/salud/ [carpeta-de-capturas]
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
  const pin = { dueno: "4831" }[(q.match(/como=(\w+)/) || [])[1] || "dueno"] || "4831";
  await page.goto(BASE + "?demo=1&" + q, { waitUntil: "domcontentloaded" }); await espera(700);
  await page.evaluate(() => { const e = document.querySelector('#bloqueo [data-pin="acc:abrir"]'); if (e) e.click(); }); await espera(60);
  for (const d of [...pin, "listo"]) { await clic(page, '[data-pin="' + d + '"]').catch(() => {}); await espera(50); }
  await espera(300); page.errores = errores; return page;
}
const clic = (p, s) => p.evaluate((s) => { const L = [...document.querySelectorAll(s)]; const e = L.find((x) => x.offsetParent !== null) || L[0]; if (!e) throw new Error("no existe " + s); e.click(); }, s);
const txt = (p, s) => p.$eval(s, (e) => e.innerText).catch(() => "");
const cuenta = (p, s) => p.$$eval(s, (L) => L.filter((e) => e.offsetParent !== null).length);
const pon = (p, nombre, v) => p.evaluate((nombre, v) => { const e = document.querySelector('#hform [name="' + nombre + '"]'); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); }, nombre, v);
const desborda = (p) => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
async function foto(p, nombre, completo) { if (!FOTOS) return; await p.evaluate(() => { const t = document.querySelector("#toast"); if (t) t.hidden = true; }); await p.screenshot({ path: FOTOS + "/" + nombre + ".png", fullPage: !!completo }); }
const ir = async (p, v) => { await clic(p, '[data-ir="' + v + '"]'); await espera(500); };

for (const [ancho, tag, tema] of [[390, "cel", "claro"], [1180, "tab", "claro"], [1440, "lap", "claro"], [390, "noche", "oscuro"]]) {
  const p = await abre("", ancho, tema);
  await ir(p, "cobros");
  ok((await txt(p, "#main")).includes("Cobros"), tag + ": abre Cobros");
  ok(/Cobrado/.test(await txt(p, ".franja")), tag + ": la dueña ve el corte del día");
  ok(!(await desborda(p)), tag + ": Cobros no se sale de la pantalla");
  await foto(p, tag + "-01-cobros", true);
  // cobrar una cita que llegó o se atendió
  const porCobrar = await cuenta(p, '#main [data-a="k-cobra"][data-cita]');
  ok(porCobrar > 0, tag + ": hay citas por cobrar");
  await clic(p, '#main [data-a="k-cobra"][data-cita]'); await espera(300);
  ok(/Cobrar la consulta/.test(await txt(p, "#hoja")), tag + ": la hoja cobra la consulta");
  await pon(p, "recibido", "1000"); await espera(150);
  ok(/Cambio/.test(await txt(p, "#k-cambio")), tag + ": calcula el cambio");
  await foto(p, tag + "-02-cobrar");
  const antes = await p.evaluate(() => window.__hfCaja.estado.cobros.length);
  await clic(p, "#hoja .hoja-pie .pri"); await espera(600);
  ok(await p.evaluate((a) => window.__hfCaja.estado.cobros.length === a + 1, antes), tag + ": queda el cobro");
  ok(/Cobro \d+/.test(await txt(p, "#hoja")), tag + ": abre el recibo con su folio");
  await foto(p, tag + "-03-recibo");
  if (tag === "cel") {
    // Recibo en PDF sin nada clínico
    await clic(p, '#hoja [data-a="k-pdf"]'); await espera(1500);
    const u = await p.evaluate(() => window.__hfCaja.estado.ultimoPdf);
    ok(u && u.paginas === 1, "cel: el recibo sale en PDF de una página");
    ok(u && !/nota|diagn|alergi|expediente|motivo de consulta/i.test(u.texto), "cel: el recibo no lleva nada clínico");
    if (FOTOS && u) fs.writeFileSync(FOTOS + "/recibo.pdf", Buffer.from(u.datos.split(",")[1], "base64"));
    // Cancelar con motivo
    await clic(p, '#hoja [data-a="k-cancela"]'); await espera(200);
    await pon(p, "motivo", "x"); await clic(p, "#hoja .hoja-pie .pri"); await espera(200);
    ok(/Escribe por qué/.test(await txt(p, "#toast")), "cel: cancelar pide motivo");
    await pon(p, "motivo", "Se cobró dos veces"); await clic(p, "#hoja .hoja-pie .pri"); await espera(500);
    ok(await p.evaluate(() => window.__hfCaja.estado.cobros.some((c) => c.estado === "cancelado" && c.motivo_cancela === "Se cobró dos veces")), "cel: queda cancelado con su motivo, no se borra");
    await foto(p, "cel-04-cancelado", true);
    // Un cobro libre con tarjeta: no acepta el número de la tarjeta
    await clic(p, '#main .cab [data-a="k-cobra"]'); await espera(250);
    await pon(p, "cc0", "Plan de ejercicios"); await pon(p, "cp0", "350");
    await clic(p, '#hoja [data-a="k-metodo"][data-v="tarjeta"]'); await espera(100);
    await pon(p, "referencia", "4111 1111 1111 1111"); await clic(p, "#hoja .hoja-pie .pri"); await espera(250);
    ok(/número de la tarjeta/.test(await txt(p, "#toast")), "cel: no acepta el número de una tarjeta");
    await pon(p, "referencia", "004533"); await clic(p, "#hoja .hoja-pie .pri"); await espera(600);
    ok(/Cobro \d+/.test(await txt(p, "#hoja")), "cel: el cobro con tarjeta se registra con el folio del voucher");
    await clic(p, '#hoja [data-a="cierra"]');
  }
  // Clases
  await ir(p, "clases");
  ok(/clases/i.test(await txt(p, "#main .titulo")), tag + ": abre Clases");
  ok(await p.$eval("#velo", (e) => e.hidden), tag + ": al cambiar de sección no se queda abierta la ventana anterior");
  ok((await cuenta(p, ".k-clase")) >= 6, tag + ": se ven las clases de la semana");
  ok(!(await desborda(p)), tag + ": Clases no se sale de la pantalla");
  await foto(p, tag + "-05-clases", true);
  // abre una clase de hoy o futura con lugar
  const abierta = await p.evaluate(() => { const L = [...document.querySelectorAll(".k-dia:not(.paso) .k-clase")].filter((b) => !/Llena/.test(b.innerText)); if (!L.length) return false; L[0].click(); return true; });
  await espera(300);
  ok(abierta && /lugares/.test(await txt(p, "#hoja")), tag + ": la clase dice cuántos lugares hay");
  await foto(p, tag + "-06-clase");
  if (tag === "cel") {
    const opc = await p.evaluate(() => { const s = document.querySelector('#hform [name="pac"]'); return s ? [...s.options].filter((o) => o.value).map((o) => o.value) : []; });
    if (opc.length) { await pon(p, "pac", opc[0]); await clic(p, "#hoja .hoja-pie .pri"); await espera(500); ok(/reservó/.test(await txt(p, "#toast")), "cel: reserva a una persona"); }
    // llenar una clase: la que sigue no entra
    const lleno = await p.evaluate(async () => { const K = window.__hfCaja.estado, c = K.clases.find((x) => x.cupo <= 8), API = window.HFDemo; const hoy = new Date(Date.now() - 6 * 36e5).toISOString().slice(0, 10);
      let d = hoy; for (let i = 0; i < 8; i++) { const x = new Date(d + "T12:00:00Z"); if (x.getUTCDay() === c.dia) break; x.setUTCDate(x.getUTCDate() + 1); d = x.toISOString().slice(0, 10); }
      const r = await API.reservas(d, d + "z"); let n = r.filter((x) => x.clase_id === c.id && x.fecha === d && x.estado !== "cancelada").length, err = "";
      const pac = (await API.pacientes()).pacientes.map((x) => x.id);
      for (const pid of pac) { if (n > c.cupo) break; try { await API.reserva({ clase_id: c.id, fecha: d, paciente_id: pid }); n++; } catch (e) { err = e.message; if (/llena/.test(err)) break; } }
      return err; });
    ok(/llena/.test(lleno), "cel: la clase no pasa su cupo");
    await clic(p, '#hoja [data-a="cierra"]');
    // vender membresía
    await clic(p, '#main [data-a="k-vende"]'); await espera(250);
    const pid = await p.evaluate(() => [...document.querySelectorAll('#hform [name="pac"] option')].map((o) => o.value).filter(Boolean)[5]);
    await pon(p, "pac", pid); await foto(p, "cel-07-vende"); await clic(p, "#hoja .hoja-pie .pri"); await espera(500);
    ok(/Cobrar la membresía/.test(await txt(p, "#hoja")), "cel: al vender la membresía sigue el cobro");
    await clic(p, "#hoja .hoja-pie .pri"); await espera(500);
    ok(/Cobro \d+/.test(await txt(p, "#hoja")), "cel: la membresía queda cobrada");
    await clic(p, '#hoja [data-a="cierra"]');
  }
  // Ajustes › Membresías e IA de Nuvoor CRM
  await ir(p, "ajustes"); await clic(p, '[data-a="tab-aj"][data-v="planes"]'); await espera(400);
  ok((await cuenta(p, '#main [data-a="k-plan"][data-id]')) === 3, tag + ": se ven los planes que puso el consultorio");
  await foto(p, tag + "-08-planes");
  await clic(p, '[data-a="tab-aj"][data-v="crm"]'); await espera(400);
  const crm = await txt(p, "#main");
  ok(/Nunca ve/.test(crm) && /expedientes/.test(crm), tag + ": dice lo que la IA nunca ve");
  ok((await p.$eval('[data-a="k-crm-on"]', (e) => e.getAttribute("aria-checked"))) === "true", tag + ": en la demo está encendida");
  await foto(p, tag + "-09-ia-crm");
  if (tag === "cel") {
    await clic(p, '[data-a="k-crm-on"]'); await espera(300);
    ok((await p.$eval('[data-a="k-crm-on"]', (e) => e.getAttribute("aria-checked"))) === "false", "cel: la dueña la apaga");
    await clic(p, '[data-a="k-crm-desliga"]'); await espera(400);
    ok(/Para encenderla, liga/.test(await txt(p, "#main")), "cel: desligada, explica cómo ligar");
    await clic(p, '[data-a="k-crm-liga"]'); await espera(400);
    ok((await p.$eval('[data-a="k-crm-on"]', (e) => e.getAttribute("aria-checked"))) === "false", "cel: al ligar queda apagada");
    await foto(p, "cel-10-ligada-apagada");
  }
  ok(!p.errores.length, tag + ": sin errores en la página" + (p.errores.length ? " · " + p.errores.join(" | ") : ""));
  await p.close();
}

// Recepción ve el corte; una nutrióloga sólo lo suyo y sin corte
{
  const p = await abre("como=recepcion", 390); await ir(p, "cobros");
  ok(/Cobrado/.test(await txt(p, ".franja")), "recepción ve el corte");
  ok(!/Membresías/.test(await p.evaluate(() => [...document.querySelectorAll('[data-a="tab-aj"]')].map((e) => e.innerText).join(" "))), "recepción no ve los ajustes del dueño");
  await p.close();
  const q = await abre("como=nutri", 390); await ir(q, "cobros");
  ok(!(await txt(q, ".franja")), "la nutrióloga no ve el corte");
  const vistos = await q.evaluate(() => window.__hfCaja.estado.cobros.map((c) => c.profesional_id));
  ok(vistos.every((x) => x === "p-diego"), "la nutrióloga sólo ve los cobros de sus citas");
  await q.close();
}

await browser.close();
console.log(n - fallas + " de " + n + " bien");
process.exit(fallas ? 1 : 0);
