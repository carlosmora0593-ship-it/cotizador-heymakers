// Pantalla de bloqueo de Health con el PIN único compartido (public/personal/pin-unico.js) en la demo (?demo=1).
// Celular, tableta de recepción y laptop, de día y de noche. Guarda capturas en la carpeta que se pase como 2º argumento.
//   (cd public && python3 -m http.server 8790) &
//   node tests/health-pin-ui.mjs http://127.0.0.1:8790/salud/ /ruta/capturas
import puppeteer from "puppeteer-core";
import { ponPin, candadoVisible, mensajeCandado } from "./health-candado.mjs";
const BASE = process.argv[2] || "http://127.0.0.1:8790/salud/", DIR = process.argv[3] || "";
const exe = process.env.CHROME || (await import("@sparticuz/chromium").then((m) => m.default.executablePath()).catch(() => null));
const browser = await puppeteer.launch({ executablePath: exe, headless: true, args: ["--no-sandbox", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
let fallas = 0, n = 0;
const ok = (c, q) => { n++; if (c) console.log("ok · " + q); else { fallas++; console.log("FALLA · " + q); } };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const TAM = { cel: [390, 844, 2], tab: [820, 1180, 2], lap: [1366, 860, 1] };
async function abre(q, tam = "cel", tema = "claro") {
  const ctx = await browser.createBrowserContext(); await ctx.overridePermissions(new URL(BASE).origin, ["camera"]);
  const page = await ctx.newPage(), errores = [];
  page.on("pageerror", (e) => errores.push(e.message)); page.on("dialog", (d) => d.accept());
  await page.emulateTimezone("America/Mexico_City");
  const [w, h, s] = TAM[tam]; await page.setViewport({ width: w, height: h, deviceScaleFactor: s });
  await page.setRequestInterception(true);
  page.on("request", (r) => (/^https?:\/\/(127\.0\.0\.1|localhost)/.test(r.url()) ? r.continue() : r.abort()));
  await page.evaluateOnNewDocument((t) => { try { localStorage.setItem("nuvoor-hf-tema", t); } catch (e) {} }, tema);
  await page.goto(BASE + "?demo=1&" + q, { waitUntil: "domcontentloaded" }); await espera(1200);
  page.errores = errores; page.ctx = ctx; return page;
}
const foto = async (p, nombre) => { if (DIR) await p.screenshot({ path: DIR + "/" + nombre + ".png" }); };
const txtC = (p) => p.evaluate(() => (document.querySelector(".npk") || {}).innerText || "");
const clicA = (p, a, x) => p.evaluate((a, x) => { const b = [...document.querySelectorAll('.npk [data-a="' + a + '"]')].find((e) => e.offsetParent && (!x || e.dataset.x === x)); if (b) { b.click(); return true; } return false; }, a, x);
const clic = (p, s) => p.evaluate((s) => { const e = [...document.querySelectorAll(s)].find((x) => x.offsetParent !== null); if (!e) throw new Error("no existe " + s); e.click(); }, s);

// 1. La dueña en su celular: su PIN, se le ofrece este aparato como checador, Hoy con el equipo
{
  const p = await abre("", "cel");
  ok(await candadoVisible(p), "celular · al abrir sale la pantalla de bloqueo compartida"); await foto(p, "cel-01-bloqueo");
  ok(/Centro Raíz/.test(await txtC(p)), "celular · trae el nombre del consultorio");
  await ponPin(p, "4831", { entra: false });
  ok(/¿Aquí va a checar tu equipo\?/.test(await txtC(p)), "celular · la primera vez se le ofrece a la dueña usar este aparato para checar"); await foto(p, "cel-02-ofrece-checador");
  ok(/en Ajustes, PIN y checador/.test(await txtC(p)) && !/en Personal/.test(await txtC(p)), "celular · dice que se cambia en Ajustes, PIN y checador");
  await clicA(p, "luego"); await espera(600);
  ok(!(await candadoVisible(p)), "celular · «Ahora no» entra a Nuvoor");
  ok(/Equipo de hoy/.test(await p.evaluate(() => document.querySelector("#main").innerText)), "celular · la dueña ve en Hoy quién ya checó"); await foto(p, "cel-03-hoy-equipo");
  await clic(p, '[data-ir="ajustes"]'); await espera(300); await clic(p, '[data-a="tab-aj"][data-v="pin"]'); await espera(700);
  ok(/Este aparato no es checador/.test(await p.evaluate(() => document.querySelector("#main").innerText)), "celular · Ajustes dice que este aparato no es checador");
  await clic(p, '[data-a="checador-si"]'); await espera(700);
  { const m4 = await p.evaluate(() => document.querySelector("#main").innerText); ok(/Este aparato es el checador/.test(m4) && /ya quedó como checador/.test(m4), "celular · la dueña lo registra como checador desde Ajustes y el aviso queda junto al botón"); }
  ok(await p.evaluate(() => document.querySelector("#toast").hidden), "celular · ningún aviso flotante tapa «Dejar de usarlo»");
  ok(/Checar desde el celular/.test(await p.evaluate(() => document.querySelector("#main").innerText)), "celular · y ve dónde se enciende el código para el celular");
  await p.evaluate(() => document.querySelector(".chk-nota").scrollIntoView({ block: "center" })); await espera(200);
  await foto(p, "cel-04-ajustes-checador");
  ok(p.errores.length === 0, "celular · sin errores (" + p.errores.join(" | ") + ")"); await p.ctx.close();
}
// 2. Tableta de recepción (la sesión de la dueña): el Dr. Raúl pone su PIN, checa con foto y no abre la cuenta de la dueña
for (const tema of ["claro", "oscuro"]) {
  const p = await abre("checador=1", "tab", tema), pre = tema === "claro" ? "tab" : "noche-tab";
  ok(/Con él checas tu turno/.test(await txtC(p)), pre + " · en el checador la pantalla dice «Con él checas tu turno»"); await foto(p, pre + "-01-checador");
  await ponPin(p, "8024", { entra: false });
  const t = await txtC(p);
  ok(/Raúl/.test(t) && /Checar entrada/.test(t), pre + " · con su PIN sale el Dr. Raúl y «Checar entrada»");
  ok(!(await p.evaluate(() => !!document.querySelector('.npk [data-a="entrar"]'))), pre + " · no puede entrar a la cuenta de la dueña");
  await foto(p, pre + "-02-raul");
  await clicA(p, "haz", "entrada"); await espera(3500);
  ok(/Buen turno/.test(await txtC(p)), pre + " · checa su entrada (con la foto de la cámara)"); await foto(p, pre + "-03-buen-turno");
  ok(p.errores.length === 0, pre + " · sin errores (" + p.errores.join(" | ") + ")"); await p.ctx.close();
}
// 3. Celular del psicólogo (su propia sesión): con su PIN entra, y para checar sólo hay código
for (const tema of ["claro", "oscuro"]) {
  const p = await abre("como=psico&qr=1", "cel", tema), pre = tema === "claro" ? "cel" : "noche-cel";
  await ponPin(p, "5146", { entra: false });
  ok(/no es correcto/i.test(await mensajeCandado(p)), pre + " · en su celular no sirve el PIN de la dueña");
  await ponPin(p, "4831", { entra: false });
  const t = await txtC(p);
  ok(/escaneas el código/i.test(t) || /Escanear código/.test(t), pre + " · desde su celular checa escaneando el código");
  await foto(p, pre + "-05-celular-codigo");
  await clicA(p, "haz", "entrada"); await espera(1500);
  ok(!/Buen turno/.test(await txtC(p)), pre + " · con el puro PIN el celular no checa");
  ok(p.errores.length === 0, pre + " · sin errores (" + p.errores.join(" | ") + ")"); await p.ctx.close();
}
// 4. Laptop: bloqueo, y Ajustes › PIN y checador con el código y la revisión de checadas
for (const tema of ["claro", "oscuro"]) {
  const p = await abre("checador=1", "lap", tema), pre = tema === "claro" ? "lap" : "noche-lap";
  await foto(p, pre + "-01-bloqueo");
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= 1366), pre + " · sin desborde");
  await ponPin(p, "4831"); await espera(300);
  ok(!(await candadoVisible(p)), pre + " · la dueña entra con su PIN en el checador");
  await clic(p, '.riel [data-ir="ajustes"]'); await espera(300); await clic(p, '[data-a="tab-aj"][data-v="pin"]'); await espera(900);
  const m = await p.evaluate(() => document.querySelector("#main").innerText);
  ok(/Este aparato es el checador/.test(m), pre + " · Ajustes dice que este aparato es el checador");
  ok(/Lucía Méndez/.test(m), pre + " · la revisión de checadas muestra el nombre de quien checó");
  await foto(p, pre + "-02-ajustes-checador");
  ok(p.errores.length === 0, pre + " · sin errores (" + p.errores.join(" | ") + ")"); await p.ctx.close();
}
await browser.close();
console.log(fallas ? fallas + " de " + n + " PRUEBAS FALLARON" : "LAS " + n + " PRUEBAS DEL PIN ÚNICO EN HEALTH PASARON");
process.exit(fallas ? 1 : 0);
