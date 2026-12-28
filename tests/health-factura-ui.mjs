// Pantalla de la factura de un cobro de Health (SQL 104) con datos de ejemplo (?demo=1). No sale a internet: la demo contesta
// como la función facturacion-ventas (public/salud/js/demo-factura.js) y nada se timbra de verdad.
//   (cd public && python3 -m http.server 8790) &
//   CHROME=/ruta/a/chromium node tests/health-factura-ui.mjs http://127.0.0.1:8790/salud/ [carpeta-de-capturas]
import puppeteer from "puppeteer-core";
import { ponPin } from "./health-candado.mjs";
import fs from "fs";
const BASE = process.argv[2] || "http://127.0.0.1:8790/salud/", FOTOS = process.argv[3] || "";
const exe = process.env.CHROME || (await import("@sparticuz/chromium").then((m) => m.default.executablePath()).catch(() => null));
const browser = await puppeteer.launch({ executablePath: exe, headless: true, args: ["--no-sandbox"] });
let fallas = 0, n = 0;
const ok = (cond, que) => { n++; if (cond) console.log("ok · " + que); else { fallas++; console.log("FALLA · " + que); } };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
if (FOTOS) fs.mkdirSync(FOTOS, { recursive: true });
const afuera = [];
async function abre(q, ancho = 390, tema = "claro") {
  const page = await browser.newPage(), errores = [];
  page.on("pageerror", (e) => errores.push(e.message)); page.on("dialog", (d) => d.accept());
  await page.emulateTimezone("America/Mexico_City");
  await page.setViewport({ width: ancho, height: ancho < 700 ? 844 : ancho < 1000 ? 1112 : 900, deviceScaleFactor: ancho < 1000 ? 2 : 1 });
  await page.setRequestInterception(true);
  page.on("request", (r) => { const u = r.url(); if (/^https?:\/\/(127\.0\.0\.1|localhost)/.test(u) || /^(data|blob):/.test(u)) return r.continue(); if (/functions\/v1|storage\/v1/.test(u)) afuera.push(u); r.abort(); });
  await page.evaluateOnNewDocument((tema) => { try { localStorage.setItem("nuvoor-hf-tema", tema); } catch (e) {} }, tema);
  await page.goto(BASE + "?demo=1&" + q, { waitUntil: "domcontentloaded" }); await espera(700);
  await ponPin(page, "4831"); await espera(300); page.errores = errores; return page;
}
const clic = (p, s) => p.evaluate((s) => { const L = [...document.querySelectorAll(s)]; const e = L.find((x) => x.offsetParent !== null) || L[0]; if (!e) throw new Error("no existe " + s); e.click(); }, s);
const txt = (p, s) => p.$eval(s, (e) => e.innerText).catch(() => "");
const visible = (p, s) => p.$$eval(s, (L) => L.filter((e) => e.offsetParent !== null && !e.hidden).length);
const pon = (p, nombre, v) => p.evaluate((nombre, v) => { const e = document.querySelector('#hform [name="' + nombre + '"]'); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); }, nombre, v);
const ir = async (p, v) => { await clic(p, '[data-ir="' + v + '"]'); await espera(500); };
const estado = (p) => txt(p, "#k-fac .nvFiscalIntegrada [role=status]");
const fiscal = (p, a) => clic(p, '#k-fac [data-fiscal-accion="' + a + '"]').then(() => p.waitForFunction(() => !/Consultando/.test((document.querySelector("#k-fac [role=status]") || {}).innerText || ""), { timeout: 8000 }));
const foto = async (p, nombre) => { if (FOTOS) await p.evaluate(() => { const t = document.querySelector("#toast"); if (t) t.hidden = true; }); if (FOTOS) await p.screenshot({ path: FOTOS + "/" + nombre + ".png" }); };
const hojaArriba = (p) => p.evaluate(() => { const h = document.querySelector("#hoja"); if (h) h.scrollTop = 0; });
const hojaAbajo = (p) => p.evaluate(() => { const h = document.querySelector("#hoja"); if (h) h.scrollTop = h.scrollHeight; });
const abreCobro = async (p, i = 0) => { await ir(p, "cobros"); await p.evaluate((i) => [...document.querySelectorAll('[data-a="k-ver"]')].filter((b) => b.offsetParent !== null && !b.getAttribute("style"))[i].click(), i); await espera(250); };
const receptor = async (p) => { await pon(p, "f_rfc", "lomr850412ab3"); await pon(p, "f_razon", "Mariana López Ruiz"); await pon(p, "f_cp", "58020"); await pon(p, "f_regimen", "605"); };

/* ===== recepción factura un cobro, en el celular ===== */
{
  const p = await abre("como=recepcion");
  await abreCobro(p, 0);
  ok(await visible(p, '[data-a="k-factura"]') === 1, "recepción ve Facturar en el cobro");
  await foto(p, "cel-01-cobro");
  await clic(p, '[data-a="k-factura"]'); await espera(500);
  ok(/Factura del cobro/.test(await txt(p, "#hoja h2")), "se abre la hoja de factura");
  ok(/Modo pruebas/.test(await txt(p, "#k-fac")), "dice que es modo pruebas: sin validez fiscal");
  ok(/Emisor conectado en modo pruebas/.test(await estado(p)), "el emisor del negocio ya está conectado");
  const forma = await txt(p, "#hoja .k-fac:nth-of-type(2) .mini");
  ok(/Forma de pago: 0[134]/.test(forma), "la forma de pago es con la que se cobró");
  await foto(p, "cel-02-factura-vacia");
  await fiscal(p, "emitir");
  ok(/RFC/.test(await estado(p)), "sin datos del cliente no sale: pide el RFC");
  await receptor(p); await fiscal(p, "emitir");
  ok(/clave SAT/.test(await estado(p)), "sin clave SAT no sale y lo dice");
  await pon(p, "f_clave0", "85121"); await fiscal(p, "emitir");
  ok(/8 números/.test(await estado(p)), "una clave corta tampoco");
  await pon(p, "f_clave0", "85121800"); await hojaArriba(p); await foto(p, "cel-03-factura-llena");
  await fiscal(p, "emitir");
  const e = await estado(p);
  ok(/Factura de prueba preparada, sin validez fiscal/.test(e), "sale la factura de prueba: " + e.slice(0, 60));
  ok(await visible(p, '#k-fac [data-fiscal-accion="pdf"]') === 1 && await visible(p, '#k-fac [data-fiscal-accion="xml"]') === 1, "se puede bajar el PDF y el XML");
  ok(await p.$eval('[name="f_clave0"]', (x) => x.disabled), "ya facturado, la clave ya no se cambia");
  ok(await visible(p, '[data-a="k-fac-cancela"]') === 0, "recepción no cancela facturas");
  await hojaAbajo(p); await foto(p, "cel-04-factura-lista");
  const nombre = await p.evaluate(async () => new Promise((ok) => { const viejo = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { HTMLAnchorElement.prototype.click = viejo; fetch(this.href).then((r) => r.blob()).then((b) => b.slice(0, 5).text()).then((t) => ok([this.download, t])); }; document.querySelector('#k-fac [data-fiscal-accion="pdf"]').click(); }));
  ok(/^factura-prueba-.*\.pdf$/.test(nombre[0]) && nombre[1] === "%PDF-", "el PDF baja como factura de prueba (" + nombre[0] + ")");
  // el mismo concepto en otro cobro: ya trae la clave que usó
  const servicio = await p.evaluate(() => window.HFDemo._fiscal.doc(Object.keys(window.HFDemo._fiscal.facturas)[0]).cfdi.conceptos[0].descripcion);
  await clic(p, '[data-a="cierra"]').catch(() => {}); await p.evaluate(() => { document.querySelector("#velo").hidden = true; });
  await p.evaluate((s) => window.HFDemo.cobra({ conceptos: [{ concepto: s, cant: 1, precio: 650, iva: "exento" }], metodo: "transferencia", referencia: "SPEI 1" }), servicio);
  await ir(p, "agenda"); await ir(p, "cobros");
  const otro = await p.evaluate((s) => { const b = [...document.querySelectorAll('[data-a="k-ver"]')].filter((b) => b.offsetParent !== null && !b.getAttribute("style")).find((b) => b.innerText.includes(s)); if (b) { b.click(); return true; } return false; }, servicio);
  if (otro) { await espera(250); await clic(p, '[data-a="k-factura"]'); await espera(500);
    ok(await p.$eval('[name="f_clave0"]', (x) => x.value) === "85121800" && /última vez/.test(await txt(p, "#k-fac-claves")), "otro cobro de «" + servicio + "» ya trae la clave que usó"); }
  else ok(false, "hay otro cobro del mismo servicio");
  ok(p.errores.length === 0, "sin errores de la página " + p.errores.join(" | "));
  await p.close();
}

/* ===== la dueña: un cobro facturado no se cancela; primero la factura ===== */
{
  const p = await abre("como=dueno", 820);
  await abreCobro(p, 1); await clic(p, '[data-a="k-factura"]'); await espera(500);
  await receptor(p); await pon(p, "f_uso", "G03"); await pon(p, "f_clave0", "85121800"); await fiscal(p, "emitir");
  ok(/Factura de prueba preparada/.test(await estado(p)), "la dueña también factura (tableta)");
  ok(await visible(p, '[data-a="k-fac-cancela"]') === 1, "la dueña ve Cancelar la factura");
  await hojaAbajo(p); await foto(p, "tab-01-factura-lista");
  await clic(p, '#hoja [data-a="k-ver"]'); await espera(300); await clic(p, '#hoja [data-a="k-cancela"]'); await espera(200);
  await pon(p, "motivo", "Se cobró dos veces"); await p.evaluate(() => document.querySelector("#hform").requestSubmit()); await espera(500);
  { const t = await txt(p, "#toast"); ok(/Primero cancela la factura/.test(t), "con factura vigente, el cobro no se cancela (" + t + ")"); }
  await p.evaluate(() => { document.querySelector("#velo").hidden = true; }); await abreCobro(p, 1); await clic(p, '[data-a="k-factura"]'); await espera(800);
  await pon(p, "f_motivo", "03"); await clic(p, '[data-a="k-fac-cancela"]'); await espera(800);
  ok(/cancelada/i.test(await txt(p, "#toast")), "la factura se cancela con su motivo");
  await p.evaluate(() => { document.querySelector("#velo").hidden = true; }); await abreCobro(p, 1); await clic(p, '#hoja [data-a="k-cancela"]'); await espera(200);
  await pon(p, "motivo", "Se cobró dos veces"); await p.evaluate(() => document.querySelector("#hform").requestSubmit()); await espera(600);
  ok(/cancelado/.test(await txt(p, "#toast")), "después ya se cancela el cobro");
  // Ajustes → Facturación
  await p.evaluate(() => { document.querySelector("#velo").hidden = true; }); await ir(p, "ajustes"); await clic(p, '[data-a="tab-aj"][data-v="factura"]'); await espera(1500);
  ok(/mismo emisor/.test(await txt(p, "#main")), "Ajustes tiene Facturación para la dueña");
  ok(await p.$$eval("#hf-emisor > *", (L) => L.length) > 0, "ahí está el emisor del negocio (el mismo de Imprenta, Store y Restaurant)");
  await foto(p, "tab-02-ajustes-facturacion");
  ok(p.errores.length === 0, "sin errores de la página " + p.errores.join(" | "));
  await p.close();
}

/* ===== quién no factura ===== */
{
  const p = await abre("como=nutri");
  await ir(p, "cobros").catch(() => {});
  const hay = await p.evaluate(() => [...document.querySelectorAll('[data-a="k-ver"]')].filter((b) => b.offsetParent !== null).length);
  if (hay) { await abreCobro(p, 0); ok(await visible(p, '[data-a="k-factura"]') === 0, "un profesional no ve Facturar en su cobro"); }
  else ok(true, "un profesional no ve cobros para facturar");
  const r = await p.evaluate(() => window.HFDemo.cobroClaves("k-1").then(() => "si", (e) => e.message));
  ok(/dueño o recepción/.test(r), "y la demo lo niega igual que la base");
  await p.close();
}
{
  const p = await abre("como=dueno", 1280, "oscuro");
  await abreCobro(p, 0); await clic(p, '[data-a="k-factura"]'); await espera(500); await receptor(p); await pon(p, "f_clave0", "85121800");
  await hojaArriba(p); await foto(p, "lap-noche-01-factura");
  await fiscal(p, "emitir"); ok(/Factura de prueba preparada/.test(await estado(p)), "en laptop y de noche también");
  await hojaAbajo(p); await foto(p, "lap-noche-02-factura-lista");
  await p.close();
}
ok(afuera.length === 0, "nada salió a internet " + afuera.join(" "));
await browser.close();
console.log(n - fallas + " de " + n + " bien");
process.exit(fallas ? 1 : 0);
