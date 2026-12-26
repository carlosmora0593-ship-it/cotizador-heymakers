// Pruebas de pantalla: checar turno desde la pantalla de bloqueo (SQL 98) con ?demo=1.
//   (cd public && python3 -m http.server 8790) & node tests/health-turno-ui.mjs
import puppeteer from "puppeteer-core";
const exe = process.env.CHROME || (await import("@sparticuz/chromium").then((m) => m.default.executablePath()).catch(() => null));
const b = await puppeteer.launch({ executablePath: exe, headless: true, args: ["--no-sandbox"] });
let fallas = 0, n = 0; const ok = (c, q) => { n++; console.log((c ? "ok · " : "FALLA · ") + q); if (!c) fallas++; };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
async function abre(q, w = 390) { const p = await b.newPage(); p.err = []; p.on("pageerror", (e) => p.err.push(e.message)); p.on("dialog", (d) => d.accept());
  await p.emulateTimezone("America/Mexico_City"); await p.setViewport({ width: w, height: 860 }); await p.setRequestInterception(true);
  p.on("request", (r) => (/127\.0\.0\.1/.test(r.url()) ? r.continue() : r.abort())); await p.goto("http://127.0.0.1:8790/salud/?demo=1&" + q); await espera(900); return p; }
const clic = (p, s) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) throw new Error("no " + s); e.click(); }, s);
const txt = (p, s) => p.$eval(s, (e) => e.textContent).catch(() => "");
const pin = async (p, d) => { for (const x of d) { await clic(p, '[data-pin="' + x + '"]'); await espera(40); } };
{
  const p = await abre("como=dueno");
  ok(/Checa tu entrada/.test(await txt(p, "#bloqueo .franja-t")), "la pantalla de bloqueo pide checar la entrada");
  ok(/Checar entrada/.test(await txt(p, '#bloqueo [data-pin="listo"]')) && await p.$eval('#bloqueo [data-pin="listo"]', (e) => e.classList.contains("pri")), "«Checar entrada» es la acción principal");
  ok(/Entrar sin checar/.test(await txt(p, "#bloqueo .bq-x")), "se puede entrar sin checar");
  await clic(p, '[data-pin="listo"]'); await espera(200);
  ok(/Escribe tu PIN para checar/.test(await txt(p, "#bloqueo")), "sin PIN pide escribirlo");
  await pin(p, "0000"); await clic(p, '[data-pin="listo"]'); await espera(250);
  ok(/PIN incorrecto/.test(await txt(p, "#bloqueo")), "con PIN equivocado no checa");
  await pin(p, "4831"); await clic(p, '[data-pin="listo"]'); await espera(250);
  ok(/Buen turno, Ana/.test(await txt(p, "#bloqueo .bq-fin")) && /Entrada a las/.test(await txt(p, "#bloqueo .bq-fin")), "con su PIN registra la entrada y lo confirma");
  await clic(p, '[data-pin="entrar-ya"]'); await espera(400);
  ok(await p.$eval("#bloqueo", (e) => e.hidden), "«Entrar a Nuvoor» abre sin repetir el PIN");
  await p.evaluate(() => window.__hf.bloquea()); await espera(400);
  ok(/Ya estás en turno/.test(await txt(p, "#bloqueo .franja-t")), "ya adentro, el bloqueo dice que está en turno");
  ok(/Salir a comer/.test(await txt(p, "#bloqueo .bq-x")) && /Checar salida/.test(await txt(p, "#bloqueo .bq-x")), "y ofrece salir a comer o checar salida");
  await pin(p, "4831"); await clic(p, '[data-pin="listo"]'); await espera(400);
  ok(await p.$eval("#bloqueo", (e) => e.hidden), "en turno, el PIN abre la pantalla");
  ok(!(await p.$(".turno-aviso")), "ya checado, Hoy no pide checar");
  await clic(p, '[data-ir="ajustes"]'); await espera(300); await clic(p, '[data-a="tab-aj"][data-v="equipo"]'); await espera(500);
  const eq = await txt(p, "#main");
  ok(/Entró 8:52/.test(eq) && /Sin checar hoy/.test(eq), "en Equipo el dueño ve quién entró y quién no ha checado");
  ok(p.err.length === 0, "sin errores " + p.err.join(" | "));
  await p.close();
}
{
  const p = await abre("como=psico");
  await clic(p, '[data-pin="acc:abrir"]'); await espera(100);
  ok(/Escribe tu PIN para entrar/.test(await txt(p, "#bloqueo .bq-p")), "«Entrar sin checar» cambia a entrar");
  await pin(p, "4831"); await clic(p, '[data-pin="listo"]'); await espera(400);
  ok(/Todavía no checas tu entrada de hoy/.test(await txt(p, ".turno-aviso")), "quien abrió sin checar ve el aviso en Hoy");
  await clic(p, '[data-a="checar-turno"]'); await espera(300);
  ok(!(await p.$eval("#bloqueo", (e) => e.hidden)) && /Checar entrada/.test(await txt(p, '#bloqueo [data-pin="listo"]')), "el botón del aviso lleva a checar en la pantalla de bloqueo");
  ok(await p.evaluate(() => document.querySelector("#bloqueo").scrollHeight <= innerHeight + 400), "la pantalla de bloqueo cabe o se desliza en el celular");
  await p.close();
}
{
  const p = await abre("como=dueno", 1366);
  ok(/Equipo de hoy/.test(await txt(p, "#bloqueo .eq-hoy")) && /falta/.test(await txt(p, "#bloqueo .eq-hoy")), "en laptop el dueño ve el equipo de hoy y quién falta");
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "el bloqueo cabe en laptop");
  await p.close();
}
{
  const p = await abre("como=recepcion");
  ok(/Ya estás en turno/.test(await txt(p, "#bloqueo .franja-t")) && /8:30/.test(await txt(p, "#bloqueo .franja-t")), "recepción, que ya entró, ve su turno en el bloqueo");
  await p.close();
}
await b.close(); console.log(fallas ? fallas + " de " + n + " FALLARON" : "LAS " + n + " PRUEBAS DEL TURNO PASARON"); process.exit(fallas ? 1 : 0);
