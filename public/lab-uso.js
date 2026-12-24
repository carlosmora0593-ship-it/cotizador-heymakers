/* Nuvoor Lab · Uso y visitas · 24 dic 2026 (SQL 36, 37 y 93).
   Un tablero para toda la sección: quién entró a nuvoor.mx, desde dónde, si parece
   persona, robot o inteligencia artificial, cuánto se queda, y cuánto se usan
   Imprenta, Restaurant y Store.

   Rápido a propósito: hace dos consultas al abrir (visitas y uso de 30 días), guarda
   lo leído, cada minuto sólo vuelve a pedir el día de hoy, y redibuja sólo lo que
   cambió. Los mapas y las gráficas son SVG hecho aquí: no baja nada de fuera.

   Usa de lab.html: esc, aviso, vista, sbLab, rvHoy, rvSuma, rvFecha, fSeg, leeTodo, faltaSql.
   PARA AGREGAR UNA PESTAÑA: suma un objeto a PESTANAS; recibe los datos ya agrupados. */
(function(){
"use strict";
const VER = "20261224-1545", ZONA = "America/Mexico_City", INICIO = "2026-11-10", TOPE = 20000, CADA = 60000;
const HORA = new Intl.DateTimeFormat("es-MX", {timeZone: ZONA, hour: "numeric", minute: "2-digit"});
const H24 = new Intl.DateTimeFormat("en-US", {timeZone: ZONA, hour: "numeric", hourCycle: "h23"});
const PAIS = (() => { try { return new Intl.DisplayNames(["es-MX", "es"], {type: "region"}); } catch (_) { return null; } })();
const hora = t => { const d = new Date(t); return isNaN(d) ? "—" : HORA.format(d); };
const horaNum = t => { const d = new Date(t); return isNaN(d) ? null : parseInt(H24.format(d), 10) % 24; };
const horaEt = h => (h % 12 || 12) + (h < 12 ? " a.m." : " p.m.");
const fNum = n => Number(n || 0).toLocaleString("es-MX");
const pl = (n, uno, varios) => fNum(n) + " " + (n === 1 ? uno : varios);
const pct = (n, t) => t ? Math.round(n / t * 100) + "%" : "—";
const idCorto = v => "#" + String(v || "").slice(0, 6);
const pagina = p => (!p || p === "/" || p === "/index.html") ? "Inicio" : p;
const nomPais = p => { if (!p) return "Sin dato"; try { return PAIS ? PAIS.of(p) : p; } catch (_) { return p; } };

/* ---------- quién es ---------- */
const CLASES = {
  persona: {n: "Personas probables", uno: "Persona probable", c: "#3f9fe0", seguro: "Muy probable", como: "Navegador normal y además tocó, deslizó o se quedó a leer."},
  desdeia: {n: "Llegaron desde una IA", uno: "Llegó desde una IA", c: "#7fae1e", seguro: "Muy probable", como: "Persona probable que dio clic en una respuesta de ChatGPT, Gemini u otra IA."},
  duda:    {n: "Sin confirmar", uno: "Sin confirmar", c: "#7f8da8", seguro: "No se sabe", como: "Puede ser persona o robot: entró y salió sin tocar nada, usa VPN o la maneja un programa."},
  ia:      {n: "Robots de IA", uno: "Robot de IA", c: "#b06cf0", seguro: "Él mismo lo dijo", como: "Se presentó con su nombre, como GPTBot o ClaudeBot. Lee tu página para una inteligencia artificial."},
  robot:   {n: "Otros robots", uno: "Otro robot", c: "#cf7a22", seguro: "Él mismo lo dijo", como: "Buscadores como Google y vistas previas de ligas en WhatsApp o Facebook."},
  antes:   {n: "Antes de medirse", uno: "Sin dato", c: "#3d4a66", seguro: "Sin dato", como: "Visitas de antes de este cambio: nadie anotó quién era ni desde dónde."}
};
const ORDEN = ["persona", "desdeia", "duda", "antes", "ia", "robot"], ROBOT = {ia: 1, robot: 1};
const DUDAS = {nube: "Sale de un centro de datos: robot o alguien con VPN", manejado: "Navegador manejado por un programa"};
const IAS = [["ChatGPT", /(^|\.)(chatgpt\.com|openai\.com)$/], ["Claude", /(^|\.)(claude\.ai|claude\.com)$/], ["Perplexity", /(^|\.)perplexity\.ai$/], ["Gemini", /^(gemini|bard)\.google\.com$/],
  ["Copilot", /^copilot\.(microsoft\.com|cloud\.microsoft)$/], ["Grok", /(^|\.)(grok\.com|x\.ai)$/], ["DeepSeek", /(^|\.)deepseek\.com$/], ["Meta AI", /(^|\.)meta\.ai$/], ["Mistral", /(^|\.)mistral\.ai$/], ["You.com", /(^|\.)you\.com$/], ["Poe", /(^|\.)poe\.com$/]];
const SITIOS = [[/(^|\.)google\./, "Google"], [/facebook\.com$|(^|\.)fb\.(com|me)$/, "Facebook"], [/instagram\.com$/, "Instagram"], [/(^|\.)t\.co$|(^|\.)x\.com$|twitter\.com$/, "X (Twitter)"],
  [/linkedin\.com$|lnkd\.in$/, "LinkedIn"], [/youtube\.com$|youtu\.be$/, "YouTube"], [/tiktok\.com$/, "TikTok"], [/bing\.com$/, "Bing"], [/duckduckgo\.com$/, "DuckDuckGo"], [/whatsapp\.com$|(^|\.)wa\.me$/, "WhatsApp"], [/nuvoor\.mx$/, "La app de Nuvoor"]];
const deIA = o => { const h = String(o || "").toLowerCase(); for (const [n, re] of IAS) if (re.test(h)) return n; return ""; };
const sitio = o => { const h = String(o || "").toLowerCase(); if (!h) return "Directo"; const i = deIA(h); if (i) return i; for (const [re, n] of SITIOS) if (re.test(h)) return n; return h; };
function clase(g) {
  if (g.tipo === "robot_ia") return "ia";
  if (g.tipo === "robot") return "robot";
  if (!g.tipo) return "antes";
  if (g.tipo !== "navegador" || !(g.movio || g.seg >= 10)) return "duda";
  return deIA(g.origen) ? "desdeia" : "persona";
}
const porQue = g => g.cl === "duda" ? (DUDAS[g.senal] || "Entró y salió sin tocar nada") : ROBOT[g.cl] ? "Se presentó como " + (g.agente || "robot") : CLASES[g.cl].como;

/* ---------- mapas (Natural Earth, dominio público) ---------- */
const MAPA = {
  mx: {x: -118, X: -86.4, y: 14.2, Y: 32.9, dx: .62, dy: .52, r: 5.2, f: ".7c.1b8.19e0e.0cfff8.08fff8.0e7ffc2.077ffef.033ffff8.0b1ffff8.078ffffc.038ffffc.00c3fffe.0063ffff.0021ffffc.0070ffff8.00307fff8.00183fff8.00041fff8.00001fff8.00000fff8.00000fff8.000007ffc000e.00000fff8007c.00000fffc007e.00000fffe00f8.000007fff00f8.000001fff01f8.000000fffcff.0000003ffffe.0000000ffff.00000007fff.00000000fff8.0000000021c.00000000004.00000000004"},
  mu: {x: -168, X: 180, y: -55, Y: 74, dx: 4, dy: 3.4, r: 4.6, f: "0018000ff8000080fc08.30032f8ff800c017ffffc.ffffffffffffc.3fffecc7040efffffffffe.7bffe1c1000ebfffffff9.207ff1e0000dfffffff86.007ffde0008ffffffffc4.003fff80003ffffffff8.001fffc0003ffefffff8.001fff0000b38dfffff4.001fff0000f37effff44.000ffe0000987fffff08.0007fe0000f81fffff8.0003f40000fffdffff.0003c00001ffee7fff.0003c40003ffef9ffe.0000c88003fff78738.0000700003fff60c388.0000040003fffc060c4.000001e001fffe0408.000001f000effe.000001f8000ffc0032.000003fe0007f800039.000003ff0007f000008c.000001ffc003f0000606.000001ff8007f.000001ff8003fa00001.000000ff0007e400007e02.0000007f0003e60001ff.000000fc0003e40003ff.0000007c0003e00001ff8.000000f80003800001ff.000000f8000000000007.000000f000000000000602.000000c000000000000104.0000018000000000000008.000000c.0000008"}
};
const EDO = {}, PAI = {};
"Aguascalientes:21.9,-102.3;Baja California Sur:24.1,-109.9;Baja California:32.5,-117.0;Campeche:19.0,-90.4;Chiapas:16.8,-93.0;Chihuahua:31.7,-106.4;Coahuila:25.5,-101.0;Colima:19.2,-103.7;Durango:24.0,-104.7;Guanajuato:20.6,-101.2;Guerrero:17.7,-99.5;Hidalgo:20.1,-98.7;Jalisco:20.7,-103.4;Ciudad de México:19.4,-99.2;Michoacán:19.7,-101.2;Morelos:18.9,-99.1;Estado de México:19.6,-99.9;Nayarit:21.5,-104.9;Nuevo León:25.7,-100.3;Oaxaca:17.0,-96.7;Puebla:19.0,-98.2;Querétaro:20.6,-100.4;Quintana Roo:20.6,-86.9;San Luis Potosí:22.2,-100.9;Sinaloa:24.8,-107.4;Sonora:29.1,-110.9;Tabasco:18.0,-92.9;Tamaulipas:23.7,-97.9;Tlaxcala:19.3,-98.2;Veracruz:19.4,-96.8;Yucatán:21.0,-89.6;Zacatecas:22.8,-102.6".split(";").forEach(t => { const [n, c] = t.split(":"); EDO[n] = c.split(",").map(Number); });
"AD43,2;AE25,55;AF35,69;AG17,-62;AL41,20;AM40,45;AO-9,13;AR-35,-58;AS-14,-171;AT48,16;AU-34,151;AW13,-70;AX60,20;AZ40,50;BA44,18;BB13,-60;BD24,90;BE51,4;BF12,-2;BG43,23;BH26,51;BI-3,29;BJ6,2;BM32,-65;BN5,115;BO-17,-68;BQ12,-68;BR-23,-47;BS25,-77;BT27,90;BW-25,26;BY54,28;BZ17,-88;CA46,-76;CD-4,15;CG-4,15;CH47,8;CI5,-4;CL-33,-71;CM4,10;CN34,116;CO5,-74;CR10,-84;CU23,-82;CW12,-69;CY35,33;CZ50,14;DE50,9;DJ12,43;DK56,11;DM15,-61;DO18,-70;DZ37,3;EC-1,-79;EE59,25;EG30,31;ES40,-4;ET9,39;FI60,25;FJ-18,178;FK-52,-58;FM7,158;FO62,-7;FR49,2;GA0,9;GB52,-0;GD12,-62;GE42,45;GF5,-52;GG49,-3;GH6,-0;GI36,-5;GL64,-52;GM13,-17;GN10,-14;GP16,-62;GQ4,9;GR38,24;GT15,-91;GU14,145;GW12,-16;GY7,-58;HK22,114;HN14,-87;HR46,16;HT19,-72;HU47,19;ID-6,107;IE53,-6;IL32,35;IM54,-4;IN19,77;IQ33,44;IR36,51;IS64,-22;IT45,10;JE49,-2;JM18,-77;JO32,36;JP36,140;KE-1,37;KG43,75;KH12,105;KM-12,43;KN17,-63;KR37,127;KW29,48;KY19,-81;KZ43,77;LA18,103;LB34,36;LC14,-61;LI47,10;LK7,80;LR6,-11;LS-29,27;LT55,25;LU50,6;LV57,24;LY33,13;MA34,-7;MC44,7;MD47,29;ME42,19;MF18,-63;MG-19,48;MH7,171;MK42,21;ML13,-8;MM17,96;MN48,107;MO22,114;MQ15,-61;MR18,-16;MS17,-62;MT36,14;MU-20,57;MV4,74;MW-14,34;MX19,-99;MY3,102;MZ-26,33;NA-23,17;NC-22,166;NE14,2;NG6,3;NI12,-86;NL52,5;NO60,11;NP28,85;NR-1,167;NU-19,-170;NZ-37,175;OM24,58;PA9,-80;PE-12,-77;PF-18,-150;PG-9,147;PH15,121;PK34,73;PL52,21;PM47,-56;PR18,-66;PS32,35;PT39,-9;PW8,135;PY-25,-58;QA25,52;RE-21,55;RO44,26;RS45,20;RU56,38;RW-2,30;SA25,47;SB-9,160;SC-5,55;SD16,33;SE59,18;SG1,104;SI46,15;SK48,17;SL8,-13;SM44,12;SN15,-17;SO2,45;SR6,-55;SS5,32;ST0,7;SV14,-89;SX18,-63;SY34,36;SZ-26,31;TC22,-72;TD12,15;TG6,1;TH14,101;TJ39,69;TL-9,126;TM38,58;TN37,10;TR41,29;TT11,-62;TV-9,179;TW25,122;TZ-7,39;UA50,31;UG0,33;US40,-83;UY-35,-56;UZ41,69;VA42,12;VC13,-61;VE10,-67;VG18,-65;VI18,-65;VN21,106;VU-18,168;WS-14,-172;XK43,21;YE15,44;YT-13,45;ZA-26,28;ZM-15,28;ZW-18,31".split(";").forEach(t => { PAI[t.slice(0, 2)] = t.slice(2).split(",").map(Number); });
const MW = 640, MH = 410, ALTO = 128, ZMAX = 14;
/* Mesa inclinada: lo de abajo queda más cerca. «m» es la ventana que se está viendo. Regresa [x, y] en el dibujo. */
function pone(m, lat, lon) {
  const u = (lon - m.x) / (m.X - m.x), v = (m.Y - lat) / (m.Y - m.y), k = .84 + .16 * v;
  return [MW / 2 + (u - .5) * (MW + 16) * k, 74 + (MH - 92) * (v < 0 ? v * .7 : Math.pow(v, 1.08))];
}
/* La ventana según el acercamiento: centro y aumento. */
function ventana() {
  const m = MAPA[S.mapa], z = S.cam.z, w = (m.X - m.x) / z, h = (m.Y - m.y) / z;
  if (z <= 1) return {x: m.x, X: m.X, y: m.y, Y: m.Y};
  const cx = Math.max(m.x + w / 2, Math.min(m.X - w / 2, S.cam.x)), cy = Math.max(m.y + h / 2, Math.min(m.Y - h / 2, S.cam.y));
  S.cam.x = cx; S.cam.y = cy; return {x: cx - w / 2, X: cx + w / 2, y: cy - h / 2, Y: cy + h / 2};
}
const cabe = (w, lat, lon, a) => lon >= w.x - a && lon <= w.X + a && lat >= w.y - a && lat <= w.Y + a;
/* La cuadrícula de la mesa. */
const REJA = (() => { let d = ""; const f = (u, v) => { const [x, y] = pone({x: 0, X: 1, y: 0, Y: 1}, 1 - v, u); return x.toFixed(1) + " " + y.toFixed(1); };
  for (let i = 0; i <= 12; i++) d += "M" + f(i / 12, 0) + "L" + f(i / 12, 1); for (let i = 0; i <= 8; i++) d += "M" + f(0, i / 8) + "L" + f(1, i / 8); return d; })();

/* Orillas de los estados y sitio de cada ciudad: se bajan sólo al abrir esta sección. Sin ellos el mapa sigue sirviendo por estado. */
let GEO = null, CIU = null;
function traeMapa() {
  if (S.pideMapa) return; S.pideMapa = true;
  ["lab-mapa.js", "lab-ciudades.js"].forEach(f => { const e = document.createElement("script"); e.src = f + "?v=" + VER; e.onload = () => { if (window.NUVOOR_MAPA && window.NUVOOR_CIUDADES && !GEO) { armaMapa(); if (enUso() && !gesto.n) dibuja(); } }; document.head.appendChild(e); });
}
function armaMapa() {
  const arcos = NUVOOR_MAPA.a.split("|").map(t => { const n = t.split(" ").map(Number), p = []; let x = 0, y = 0; for (let i = 0; i < n.length; i += 2) { x += n[i]; y += n[i + 1]; p.push([x / 100, y / 100]); } return p; });
  CIU = {}; NUVOOR_CIUDADES.split(";").forEach(t => { const [n, c] = t.split(":"); CIU[n] = c.split(",").map(Number); });
  const edos = {}; Object.entries(NUVOOR_MAPA.e).forEach(([n, pol]) => {
    const p = pol.map(l => l.flatMap(i => i < 0 ? arcos[~i].slice().reverse() : arcos[i])), c = {x: 999, X: -999, y: 999, Y: -999}; p.forEach(r => r.forEach(([x, y]) => { c.x = Math.min(c.x, x); c.X = Math.max(c.X, x); c.y = Math.min(c.y, y); c.Y = Math.max(c.Y, y); })); edos[n] = {p, c}; });
  GEO = {arcos, edos, mallas: {}};
}
/* Puntos de tierra cada «paso» grados, con el estado al que pertenecen. Se calcula una vez por nivel. */
function malla(paso) {
  if (GEO.mallas[paso]) return GEO.mallas[paso];
  const l = [], alto = paso * .84;
  Object.entries(GEO.edos).forEach(([n, e]) => { let r = Math.floor(e.c.y / alto);
    for (; r * alto <= e.c.Y; r++) { const y = r * alto, cruces = [];
      e.p.forEach(an => { for (let i = 0, j = an.length - 1; i < an.length; j = i++) { const [a, b] = an[i], [c, d] = an[j]; if ((b > y) !== (d > y)) cruces.push((c - a) * (y - b) / (d - b) + a); } });
      cruces.sort((a, b) => a - b);
      for (let q = 0; q + 1 < cruces.length; q += 2) for (let k = Math.ceil((cruces[q] - (r & 1 ? paso / 2 : 0)) / paso); ; k++) { const x = k * paso + (r & 1 ? paso / 2 : 0); if (x > cruces[q + 1]) break; l.push([y, x, n]); } } });
  return GEO.mallas[paso] = l;
}
let SUELO = {};
/* Un punto redondo hecho con ocho lados: se pinta mucho más rápido que un trazo con punta redonda. */
const bola = g => { const r = g / 2, b = (r * .293).toFixed(1), c = (r * .707).toFixed(1); return "l" + [b, -c, c, -b, c, b, b, c, -b, c, -c, b, -c, -b].join(" ") + "z"; };
function suelo(w) {
  const m = MAPA[S.mapa], z = S.cam.z, mx = S.mapa === "mx", gr = mx && GEO && z > 1.6 ? Math.min(7.5, (z < 3.2 ? .3 : z < 7 ? .15 : .075) * z / 31.6 * MW * .4) : Math.min(9, m.r * Math.sqrt(z)), B = bola(gr), mitad = gr / 2, pt = (lat, lon) => { const [x, y] = pone(w, lat, lon); return "M" + (x - mitad).toFixed(1) + " " + y.toFixed(1) + B; };
  if (mx && GEO && z > 1.6) {
    const paso = z < 3.2 ? .3 : z < 7 ? .15 : .075; let a = "", b = "";
    malla(paso).forEach(p => { if (cabe(w, p[0], p[1], 0)) { if (p[2] === S.edo) b += pt(p[0], p[1]); else a += pt(p[0], p[1]); } });
    return '<path class="uvSuelo' + (S.edo ? " lejos" : "") + '" d="' + a + '"></path>' + (b ? '<path class="uvSuelo cerca" d="' + b + '"></path>' : "");
  }
  const k = S.mapa + z.toFixed(3) + w.x.toFixed(3) + w.y.toFixed(3); if (SUELO.k === k) return SUELO.h; let d = "";
  m.f.split(".").forEach((fila, r) => { let c = 0;
    for (const h of fila) { const bits = parseInt(h, 16);
      for (let i = 3; i >= 0; i--, c++) if (bits >> i & 1) { const lat = m.Y - r * m.dy, lon = m.x + (r % 2 ? m.dx / 2 : 0) + c * m.dx; if (cabe(w, lat, lon, 0)) d += pt(lat, lon); } } });
  SUELO = {k, h: '<path class="uvSuelo" d="' + d + '"></path>'}; return SUELO.h;
}
function orillas(w) {
  if (!GEO || S.mapa !== "mx") return ""; let d = "";
  GEO.arcos.forEach(a => { let sig = false; for (let i = 0; i < a.length; i++) { const en = cabe(w, a[i][1], a[i][0], .3 / S.cam.z), [x, y] = pone(w, a[i][1], a[i][0]); if (en) { d += (sig ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1); sig = true; } else { if (sig && i) d += "L" + x.toFixed(1) + " " + y.toFixed(1); sig = false; } } });
  return '<path class="uvOrilla" style="opacity:' + (S.cam.z > 1.6 ? .75 : .3) + '" d="' + d + '"></path>';
}

/* ---------- estado ---------- */
const S = {rango: "30", desde: "", hasta: "", tab: "dias", dia: null, mapa: "mx", cam: {x: -102, y: 23.5, z: 1}, edo: null, pideMapa: false, prod: "", todos: {},
  base: null, otra: null, uso: null, usoOtra: null, sinTiempo: false, sinLugar: false, error: "", usoError: "", falta: false, usoFalta: false,
  cargando: false, cargandoUso: false, cuando: 0, pide: 0, recortado: false, visto: false};
const enUso = () => { try { return vista === "uso" && !!document.getElementById("uv"); } catch (_) { return false; } };

function rango() {
  const hoy = rvHoy(); let d = hoy, h = hoy;
  switch (S.rango) {
    case "hoy": break;
    case "ayer": d = h = rvSuma(hoy, -1); break;
    case "7": d = rvSuma(hoy, -6); break;
    case "30": d = rvSuma(hoy, -29); break;
    case "mes": d = hoy.slice(0, 8) + "01"; break;
    case "mesPasado": h = rvSuma(hoy.slice(0, 8) + "01", -1); d = h.slice(0, 8) + "01"; break;
    case "todo": d = INICIO; break;
    default: d = S.desde || hoy; h = S.hasta || hoy;
  }
  if (d > h) { const x = d; d = h; h = x; }
  return {desde: d, hasta: h, hoy};
}

/* ---------- leer ---------- */
const COL = "dia,visitante,pagina,origen,vistas,primera,ultima", LUGAR = ",pais,region,ciudad,tipo,agente,senal,movio";
async function leeVisitas(desde, hasta) {
  for (;;) {
    const cols = COL + (S.sinTiempo ? "" : ",segundos") + (S.sinLugar ? "" : LUGAR);
    const r = await leeTodo(() => sbLab().from("visitas_web").select(cols).gte("dia", desde).lte("dia", hasta)
      .order("dia", {ascending: false}).order("visitante").order("pagina"), TOPE);
    if (r.error && /segundos/i.test(r.error) && !S.sinTiempo) { S.sinTiempo = true; continue; }
    if (r.error && /\b(pais|region|ciudad|tipo|agente|senal|movio)\b/i.test(r.error) && !S.sinLugar) { S.sinLugar = true; continue; }
    r.filas.forEach(f => { f.dia = String(f.dia).slice(0, 10); });
    return r;
  }
}
const leeUso = (desde, hasta) => leeTodo(() => sbLab().from("v_uso_apps").select("dia,cuenta_id,negocio,usuario_id,producto,segundos,ultima").gte("dia", desde).lte("dia", hasta)
  .order("dia", {ascending: false}).order("cuenta_id").order("usuario_id").order("producto"));

/* Trae lo que falte para el rango elegido. Con «forzar» vuelve a leer todo. */
async function carga(forzar) {
  if (!sbLab()) return;
  const {desde, hasta, hoy} = rango(), ini = rvSuma(hoy, -29), pide = ++S.pide;
  if (forzar) { S.sinLugar = S.sinTiempo = false; S.base = S.otra = S.uso = S.usoOtra = null; }
  if (S.base && S.base.hoy !== hoy) S.base = S.uso = null;
  const cabe = desde >= ini, llave = desde + "|" + hasta;
  const faltaBase = !S.base, faltaOtra = !cabe && !(S.otra && S.otra.llave === llave), faltaUso = !S.uso, faltaUsoOtra = !cabe && !(S.usoOtra && S.usoOtra.llave === llave);
  if (!faltaBase && !faltaOtra && !faltaUso && !faltaUsoOtra) { pintaTodo(); return; }
  S.cargando = true; pintaTodo();
  const red = p => p.catch(e => ({filas: [], error: (e && e.message) || "sin conexión"}));
  const visitas = (async () => {
    if (faltaBase) { const r = await red(leeVisitas(ini, hoy)); S.error = r.error || ""; S.falta = !!r.error && faltaSql(r.error); S.base = {hoy, filas: r.filas, recortado: r.recortado}; S.cuando = Date.now(); }
    if (faltaOtra) { const r = await red(leeVisitas(desde, hasta)); if (r.error) S.error = r.error; S.otra = {llave, filas: r.filas, recortado: r.recortado}; }
    if (pide === S.pide) { S.cargando = false; pintaVisitas(); }
  })();
  const uso = (async () => {
    if (faltaUso) { const r = await red(leeUso(ini, hoy)); S.usoError = r.error || ""; S.usoFalta = !!r.error && faltaSql(r.error); S.uso = {filas: r.filas}; }
    if (faltaUsoOtra) { const r = await red(leeUso(desde, hasta)); if (r.error) S.usoError = r.error; S.usoOtra = {llave, filas: r.filas}; }
    if (pide === S.pide) pintaUso();
  })();
  await Promise.all([visitas, uso]);
}
/* Cada minuto sólo pide el día de hoy. */
async function vivo() {
  if (!enUso() || document.hidden || S.cargando || S.refresca || !S.base || S.error) return;
  const hoy = rvHoy(); if (S.base.hoy !== hoy) { carga(); return; }
  S.refresca = true;
  try {
    const r = await leeVisitas(hoy, hoy);
    if (!r.error) {
      const antes = JSON.stringify(S.base.filas.filter(f => f.dia === hoy));
      S.cuando = Date.now();
      if (JSON.stringify(r.filas) !== antes) { S.base.filas = r.filas.concat(S.base.filas.filter(f => f.dia !== hoy)); agr = null; if (!escribiendo()) pintaVisitas(); }
      else pone1("uvVivo", vVivo());
    }
  } finally { S.refresca = false; }
}
const escribiendo = () => { const a = document.activeElement; return !!a && a.type === "date" && a.closest("#uv"); };

/* ---------- agrupar ---------- */
let agr = null, agrLlave = "";
function datos() {
  const {desde, hasta, hoy} = rango(), cabe = desde >= rvSuma(hoy, -29), fuente = cabe ? S.base : S.otra;
  const llave = desde + "|" + hasta + "|" + S.cuando + "|" + (fuente ? fuente.filas.length : "-");
  if (agr && agrLlave === llave) return agr;
  const filas = fuente ? (cabe ? fuente.filas.filter(f => f.dia >= desde && f.dia <= hasta) : fuente.filas) : [];
  agrLlave = llave; return agr = Object.assign(agrupa(filas, desde, hasta, hoy), {recortado: !!(fuente && fuente.recortado), filas});
}
function agrupa(filas, desde, hasta, hoy) {
  const dias = {}, personas = new Map(), origenes = {}, paginas = {}, horas = Array.from({length: 24}, () => ({})), lugares = {}, paises = {}, robots = {}, ias = {}, clases = {}, lecturas = {ia: 0, robot: 0};
  let vistas = 0, seg = 0;
  filas.forEach(f => {
    const n = +f.vistas || 1, sg = +f.segundos || 0, d = dias[f.dia] || (dias[f.dia] = {k: f.dia, gente: new Map(), maquinas: new Map(), vistas: 0, seg: 0, origenes: {}, cl: {}});
    const maq = f.tipo === "robot" || f.tipo === "robot_ia", grupo = maq ? d.maquinas : d.gente;
    let g = grupo.get(f.visitante);
    if (!g) { g = {v: f.visitante, primera: f.primera, ultima: f.ultima, origen: "", paginas: [], vistas: 0, seg: 0, movio: false, tipo: null, agente: "", senal: "", pais: "", region: "", ciudad: ""}; grupo.set(f.visitante, g); }
    if (f.primera <= g.primera) { g.primera = f.primera; if (f.origen) g.origen = f.origen; }
    if (f.ultima > g.ultima) g.ultima = f.ultima;
    if (!g.origen && f.origen) g.origen = f.origen;
    if (f.tipo && (!g.tipo || g.tipo === "dudoso")) { g.tipo = f.tipo; g.agente = f.agente || ""; g.senal = f.senal || ""; }
    if (f.pais && !g.pais) { g.pais = f.pais; g.region = f.region || ""; g.ciudad = f.ciudad || ""; }
    if (f.movio) g.movio = true;
    g.paginas.push({p: f.pagina, n}); g.vistas += n; g.seg += sg;
    if (maq) return;
    d.vistas += n; vistas += n; d.seg += sg; seg += sg;
    const p = personas.get(f.visitante) || {v: f.visitante, dias: new Set(), vistas: 0, primera: f.primera, ultima: f.ultima};
    p.dias.add(f.dia); p.vistas += n; if (f.ultima > p.ultima) p.ultima = f.ultima; personas.set(f.visitante, p);
    const pg = paginas[f.pagina] || (paginas[f.pagina] = {p: f.pagina, gente: new Set(), vistas: 0, seg: 0, visitas: 0});
    pg.gente.add(f.visitante); pg.vistas += n; pg.seg += sg; pg.visitas++;
  });
  let rapidos = 0, largos = 0, visitas = 0;
  const suma = (o, k, n) => { o[k] = (o[k] || 0) + (n || 1); };
  Object.values(dias).forEach(d => {
    d.gente.forEach(g => {
      g.cl = clase(g); suma(clases, g.cl); suma(d.cl, g.cl); visitas++;
      if (g.seg < 10) rapidos++; if (g.seg >= 60) largos++;
      const o = sitio(g.origen); suma(d.origenes, o);
      (origenes[o] || (origenes[o] = {o, ia: !!deIA(g.origen), gente: new Set(), visitas: 0})).gente.add(g.v); origenes[o].visitas++;
      const i = deIA(g.origen); if (i) { (ias[i] || (ias[i] = {n: i, gente: new Set(), visitas: 0})).gente.add(g.v); ias[i].visitas++; }
      const h = horaNum(g.primera); if (h != null) suma(horas[h], g.cl);
      if (g.cl !== "antes") {
        const kp = g.pais || "?", P = paises[kp] || (paises[kp] = {k: g.pais, visitas: 0}); P.visitas++;
        if (g.pais === "MX") { const e = g.region || "Sin estado", E = lugares[e] || (lugares[e] = {e, visitas: 0, ciudades: {}}); E.visitas++; suma(E.ciudades, g.ciudad || ""); }
      }
    });
    d.maquinas.forEach(g => {
      g.cl = clase(g); suma(clases, g.cl); suma(d.cl, g.cl); lecturas[g.cl] += g.vistas;
      const h = horaNum(g.primera); if (h != null) suma(horas[h], g.cl);
      const r = robots[g.agente] || (robots[g.agente] = {n: g.agente || "Robot", cl: g.cl, lecturas: 0, dias: 0, ultima: ""});
      r.lecturas += g.vistas; r.dias++; if (g.ultima > r.ultima) r.ultima = g.ultima;
    });
  });
  const conDatos = Object.keys(dias).sort(), suelo = conDatos.length && conDatos[0] < INICIO ? conDatos[0] : INICIO;
  const ini = desde < suelo ? suelo : desde, fin = hasta > hoy ? hoy : hasta, lista = [];
  for (let k = fin; k >= ini && lista.length < 4000; k = rvSuma(k, -1)) lista.push(dias[k] || {k, gente: new Map(), maquinas: new Map(), vistas: 0, seg: 0, origenes: {}, cl: {}});
  const mejor = lista.reduce((m, d) => (!m || d.gente.size > m.gente.size) ? d : m, null);
  return {desde, hasta, hoy, lista, personas, origenes, paginas, horas, lugares, paises, robots, ias, clases, lecturas, vistas, seg, visitas, rapidos, largos, mejor,
    medidas: visitas - (clases.antes || 0), regresan: [...personas.values()].filter(p => p.dias.size > 1)};
}
/* Hoy, ayer y 7 días salen siempre, sin importar las fechas elegidas. */
function corte() {
  const hoy = rvHoy(), sem = rvSuma(hoy, -6), ay = rvSuma(hoy, -1), a = {hoy: new Set(), vh: 0, ayer: new Set(), va: 0, sem: new Set(), ahora: new Set(), seg: 0};
  if (S.base) S.base.filas.forEach(f => {
    if (f.dia < sem || f.tipo === "robot" || f.tipo === "robot_ia") return;
    a.sem.add(f.dia + f.visitante); a.seg += +f.segundos || 0;
    if (f.dia === hoy) { a.hoy.add(f.visitante); a.vh += +f.vistas || 1; if (Date.now() - new Date(f.ultima) < 3 * 60000) a.ahora.add(f.visitante); }
    if (f.dia === ay) { a.ayer.add(f.visitante); a.va += +f.vistas || 1; }
  });
  return a;
}

/* ---------- piezas ---------- */
const tip = t => ' data-uvtip="' + esc(t) + '"';
const panel = (id, tit, sub, cuerpo, der, cls) => '<section class="uvP ' + (cls || "") + '" id="' + id + '"><header><div><h3>' + tit + '</h3>' + (sub ? '<p>' + sub + '</p>' : '') + '</div>' + (der || "") + '</header>' + cuerpo + '</section>';
const barra = (n, max, c) => '<span class="uvB"><i style="width:' + (n ? Math.max(2, Math.round(n / max * 100)) : 0) + '%' + (c ? ';background:' + c : '') + '"></i></span>';
const vacio = t => '<div class="uvVacio">' + t + '</div>';
const punto = c => '<i class="uvPt" style="background:' + CLASES[c].c + '"></i>';
const botones = (attr, lista, act, et) => '<div class="uvSeg" role="group" aria-label="' + et + '">' + lista.map(([k, n]) => '<button type="button" ' + attr + '="' + k + '" aria-pressed="' + (act === k) + '">' + n + '</button>').join("") + '</div>';
/* Una tabla que en el celular se vuelve fichas (cada celda lleva su nombre). */
function tabla(cols, filas, cls) {
  return '<div class="uvT ' + (cls || "") + '"><table><thead><tr>' + cols.map(c => '<th' + (c[1] ? ' class="' + c[1] + '"' : '') + '>' + c[0] + '</th>').join("") + '</tr></thead><tbody>' +
    filas.map(f => f.html || '<tr' + (f.attr || "") + '>' + f.c.map((x, i) => '<td' + (cols[i][1] ? ' class="' + cols[i][1] + '"' : '') + ' data-l="' + cols[i][0] + '">' + x + '</td>').join("") + '</tr>').join("") + '</tbody></table></div>';
}
/* Listas largas: enseña 60 y deja abrir el resto. */
const recorta = (id, l) => S.todos[id] || l.length <= 60 ? [l, ""] : [l.slice(0, 60), '<button type="button" class="uvMas" data-uv-todos="' + id + '">Ver las ' + fNum(l.length) + '</button>'];

function vVivo() {
  const c = corte(), n = c.ahora.size;
  return '<span class="uvLed' + (n ? " on" : "") + '"></span><b>' + (n ? pl(n, "visitante", "visitantes") + " en la página ahora" : "Nadie en la página ahora") + '</b><span class="uvLeido">Leído a las ' + (S.cuando ? hora(S.cuando) : "—") + '</span>';
}
function vCorte() {
  const c = corte(), t = (et, n, s) => '<div><span>' + et + '</span><b>' + fNum(n) + '</b><small>' + s + '</small></div>';
  return t("Hoy", c.hoy.size, pl(c.vh, "página vista", "páginas vistas")) + t("Ayer", c.ayer.size, pl(c.va, "página vista", "páginas vistas")) +
    t("Últimos 7 días", c.sem.size, S.sinTiempo || !c.sem.size ? "suma de cada día" : fSeg(c.seg / c.sem.size) + " por visita");
}
const RANGOS = [["hoy", "Hoy"], ["ayer", "Ayer"], ["7", "7 días"], ["30", "30 días"], ["mes", "Este mes"], ["mesPasado", "Mes pasado"], ["todo", "Todo"]];
function vMandos() {
  const {desde, hasta, hoy} = rango();
  return botones("data-uv-rango", RANGOS, S.rango, "Fechas") +
    '<div class="uvFechas"><label>Del <input type="date" id="uvDesde" value="' + desde + '" max="' + hoy + '"></label><label>al <input type="date" id="uvHasta" value="' + hasta + '" max="' + hoy + '"></label></div>' +
    '<div class="uvAcc"><button type="button" data-uv="lee">Actualizar</button><button type="button" data-uv="baja">Descargar</button></div>';
}

/* El anillo: de cada visita, quién era. */
function vQuien(d) {
  const tot = ORDEN.reduce((t, k) => t + (d.clases[k] || 0), 0), R = 86, C = 2 * Math.PI * R;
  const hay = ORDEN.filter(k => d.clases[k]); let a = 0, arcos = "";
  hay.forEach(k => { const l = d.clases[k] / tot * C, h = hay.length > 1 ? Math.min(3, l * .4) : 0;
    arcos += '<circle class="uvArco" r="' + R + '" cx="110" cy="110" stroke="' + CLASES[k].c + '" stroke-dasharray="' + Math.max(1, l - h).toFixed(2) + ' ' + C.toFixed(2) + '" stroke-dashoffset="' + (-a).toFixed(2) + '"' + tip(CLASES[k].n + "|" + pl(d.clases[k], "visita", "visitas") + " · " + pct(d.clases[k], tot) + "|" + CLASES[k].como) + '></circle>'; a += l; });
  let marcas = ""; for (let i = 0; i < 72; i++) { const x = i * 5 * Math.PI / 180, r = i % 6 ? 104 : 101; marcas += "M" + (110 + 107 * Math.cos(x)).toFixed(1) + " " + (110 + 107 * Math.sin(x)).toFixed(1) + "L" + (110 + r * Math.cos(x)).toFixed(1) + " " + (110 + r * Math.sin(x)).toFixed(1); }
  const gente = (d.clases.persona || 0) + (d.clases.desdeia || 0), medido = tot - (d.clases.antes || 0);
  const centro = medido ? '<b>' + fNum(gente) + '</b><span>' + (gente === 1 ? "visita de una persona probable" : "visitas de personas probables") + '</span>' : '<b>' + fNum(tot) + '</b><span>visitas sin clasificar</span>';
  return panel("uvQuien", "Quién entró", "Una visita por visitante cada día", tot ?
    '<div class="uvAnillo"><svg viewBox="0 0 220 220" role="img" aria-label="' + esc(hay.map(k => CLASES[k].n + " " + d.clases[k]).join(", ")) + '"><path class="uvMarcas" d="' + marcas + '"></path><circle class="uvAro" r="' + R + '" cx="110" cy="110"></circle><g transform="rotate(-90 110 110)">' + arcos + '</g></svg><div class="uvCentro">' + centro + '</div></div>' +
    '<ul class="uvLey">' + ORDEN.filter(k => k !== "antes" || d.clases.antes).map(k => '<li' + tip(CLASES[k].n + "|" + CLASES[k].seguro + "|" + CLASES[k].como) + ' tabindex="0">' + punto(k) + '<span>' + CLASES[k].n + '<small>' + CLASES[k].seguro + '</small></span><b>' + fNum(d.clases[k] || 0) + '</b></li>').join("") + '</ul>'
    : vacio("Nadie entró en estas fechas."));
}

/* La mesa: un haz de luz por lugar, más alto entre más visitas. De lejos son estados o países; de cerca, ciudades. */
const cerca = () => S.mapa === "mx" && S.cam.z > 1.6 && !!CIU;
function sitios(d) {
  if (S.mapa === "mu") return Object.values(d.paises).map(x => ({n: nomPais(x.k), v: x.visitas, c: PAI[x.k], ir: x.k === "MX" ? "MX" : ""}));
  if (!cerca()) return Object.values(d.lugares).map(x => ({n: x.e, v: x.visitas, c: EDO[x.e], ir: EDO[x.e] ? x.e : ""}));
  const l = [];
  Object.values(d.lugares).forEach(x => Object.entries(x.ciudades).forEach(([c, v]) => { const cdmx = x.e === "Ciudad de México", sin = !c && !cdmx;
    l.push({n: sin ? x.e + ", sin ciudad" : c || x.e, e: x.e, v, sin, c: sin ? centro(x.e) : CIU[x.e + "|" + c]}); }));
  return l;
}
/* Donde no se supo la ciudad, la marca va al centro del estado y se dibuja hueca. */
function centro(e) { const g = GEO && GEO.edos[e]; if (!g) return EDO[e]; if (g.m) return g.m; const l = malla(.15).filter(p => p[2] === e); if (!l.length) return EDO[e]; const y = l.reduce((t, p) => t + p[0], 0) / l.length, x = l.reduce((t, p) => t + p[1], 0) / l.length;
  return g.m = l.reduce((m, p) => Math.hypot(p[0] - y, p[1] - x) < Math.hypot(m[0] - y, m[1] - x) ? p : m).slice(0, 2); }
function escena(d) {
  const w = ventana(), z = S.cam.z, todos = sitios(d).sort((a, b) => b.v - a.v), tot = todos.reduce((t, x) => t + x.v, 0), max = Math.max(1, ...todos.map(x => x.v));
  const H = todos.filter(x => x.c && cabe(w, x.c[0], x.c[1], 0)).map((x, i) => { const [px, py] = pone(w, x.c[0], x.c[1]); return {...x, px, py, i, h: Math.min(py - 8, 12 + (ALTO - 12) * x.v / max)}; });
  const haces = H.slice().sort((a, b) => a.py - b.py).map(x => { const X = x.px.toFixed(1), Y = x.py.toFixed(1), T = (x.py - x.h).toFixed(1);
    return '<g class="uvHaz' + (x.sin ? " sin" : "") + (S.edo && x.e !== S.edo && cerca() ? " otro" : "") + '" style="--i:' + Math.min(x.i, 14) + '"' + (x.ir ? ' data-uv-ir="' + esc(x.ir) + '" role="button" tabindex="0" aria-label="' + esc("Acercar a " + x.n) + '"' : "") +
      tip(x.n + (x.e && !x.sin && x.n !== x.e ? ", " + x.e : "") + "|" + pl(x.v, "visita", "visitas") + " · " + pct(x.v, tot) + (x.sin ? "|Se supo el estado, pero no la ciudad" : x.ir ? "|Toca para acercarte" : cerca() ? "|Ciudad aproximada" : "")) + '><rect class="toca" x="' + (x.px - 15).toFixed(1) + '" y="' + (x.py - x.h - 10).toFixed(1) + '" width="30" height="' + (x.h + 24).toFixed(1) + '"></rect>' +
      '<ellipse cx="' + X + '" cy="' + Y + '" rx="13" ry="5.5"></ellipse>' + (x.sin ? "" : '<ellipse class="n" cx="' + X + '" cy="' + Y + '" rx="5" ry="2.2"></ellipse>') +
      '<path class="luz" d="M' + (x.px - 5).toFixed(1) + ' ' + Y + 'L' + (x.px - 1.6).toFixed(1) + ' ' + T + 'h3.2L' + (x.px + 5).toFixed(1) + ' ' + Y + 'z"></path><circle cx="' + X + '" cy="' + T + '" r="4"></circle></g>'; }).join("");
  /* Nombre sólo donde no tape otro haz ni otro nombre; primero los de más visitas. */
  const chico = innerWidth <= 760, tn = chico ? 24 : 21, tl = chico ? 19 : 15.5, porPx = MW / ((document.querySelector("#uvMesa svg") || {}).clientWidth || (chico ? 330 : 490)), bot = (chico ? 48 : 40) * porPx,
    ocupa = H.map(x => [x.px - 6, x.py - x.h - 5, 12, x.h + 8]).concat([[MW - bot, MH - 2 * bot - 6 * porPx, bot, 2 * bot + 6 * porPx]]), tope = cerca() ? (chico ? 6 : 12) : chico ? 3 : 4; let nombres = "", van = 0;
  const choca = c => c[0] < 2 || c[0] + c[2] > MW - 2 || c[1] < 0 || c[1] + c[3] > MH || ocupa.some(p => c[0] < p[0] + p[2] && p[0] < c[0] + c[2] && c[1] < p[1] + p[3] && p[1] < c[1] + c[3]);
  (S.edo && cerca() ? H.filter(x => x.e === S.edo).concat(H.filter(x => x.e !== S.edo)) : H).forEach(x => { if (van >= tope) return; const et = x.sin ? "Sin ciudad" : x.n, an = Math.max(et.length * tl * .56, String(x.v).length * tn * .62) + 4, al = tn + tl + 3, top = x.py - x.h;
    const op = [[x.px + 9, top - 8, "start"], [x.px - 9 - an, top - 8, "end"], [x.px - an / 2, top - al - 8, "middle"], [x.px + 9, top + 14, "start"], [x.px - 9 - an, top + 14, "end"], [x.px - an / 2, x.py + 8, "middle"]].find(o => !choca([o[0], o[1], an, al])); if (!op) return;
    ocupa.push([op[0], op[1], an, al]); van++; const tx = (op[2] === "start" ? op[0] : op[2] === "end" ? op[0] + an : op[0] + an / 2).toFixed(1);
    nombres += '<text class="uvNom" style="--i:' + Math.min(x.i, 14) + '" text-anchor="' + op[2] + '" x="' + tx + '" y="' + (op[1] + tn * .85).toFixed(1) + '"><tspan class="n">' + fNum(x.v) + '</tspan><tspan class="l" x="' + tx + '" dy="' + (tl + 2) + '">' + esc(et) + '</tspan></text>'; });
  return '<path class="uvReja" d="' + REJA + '"></path>' + suelo(w) + orillas(w) + haces + nombres;
}
/* La lista de abajo: estados, o las ciudades del estado (o de lo que se ve) al acercarse. */
function listaMapa(d) {
  const w = ventana(), n = innerWidth > 1320 ? 7 : 5, ce = cerca();
  let l = sitios(d); if (ce) l = l.filter(x => S.edo ? x.e === S.edo : x.c && cabe(w, x.c[0], x.c[1], 0)); l.sort((a, b) => (a.sin ? 1 : 0) - (b.sin ? 1 : 0) || b.v - a.v);
  const max = Math.max(1, ...l.map(x => x.v)), corta = ce ? Math.max(n, 12) : n, tit = S.cam.z > 1 ? '<div class="uvDonde"><p><b>' + esc(!ce ? (S.mapa === "mx" ? "Estados" : "Países") : S.edo || "A la vista") + '</b> ' + (ce ? pl(l.reduce((t, x) => t + x.v, 0), "visita", "visitas") : "") + '</p><button type="button" class="uvTodoMx" data-uv="lejos">' + (S.mapa === "mx" ? "Ver todo México" : "Ver todo el mundo") + '</button></div>' : "";
  if (!l.length) return tit + vacio(ce ? "Sin visitas de esta zona en estas fechas." : d.visitas ? (S.mapa === "mx" && Object.keys(d.paises).length ? "Nadie de México en estas fechas. Prueba con Mundo." : "Estas visitas son de antes de medir el lugar. Las nuevas aparecen aquí solas.") : "Nadie entró en estas fechas.");
  return tit + '<ol class="uvTop' + (ce ? " ciu" : "") + '">' + l.slice(0, corta).map(x => { const c = '<span>' + (x.sin ? '<i class="uvHueco"></i>Sin ciudad' : esc(x.n)) + '</span>' + barra(x.v, max, x.sin ? "#7f8da8" : "") + '<b>' + fNum(x.v) + '</b>';
    return '<li>' + (x.ir ? '<button type="button" data-uv-ir="' + esc(x.ir) + '" aria-label="' + esc(x.n + ", " + pl(x.v, "visita", "visitas") + ". Acercar") + '">' + c + '</button>' : '<div>' + c + '</div>') + '</li>'; }).join("") + '</ol>' + (l.length > corta ? '<p class="uvNota">Y ' + fNum(l.length - corta) + ' más en la pestaña Lugar.</p>' : "");
}
const notaMapa = () => (cerca() ? "<b>Ciudad aproximada.</b> Con datos del celular puede salir otra. «Sin ciudad» es cuando sólo se supo el estado. " : S.mapa === "mx" ? "Toca un estado para ver sus ciudades. " : "Toca México para acercarte. ") +
  '<a href="https://db-ip.com" target="_blank" rel="noopener">IP Geolocation by DB-IP</a> · Ciudades: <a href="https://www.geonames.org" target="_blank" rel="noopener">GeoNames</a>';
function vMapa(d) {
  const mx = S.mapa === "mx", l = sitios(d).sort((a, b) => b.v - a.v);
  const cuerpo = S.sinLugar ? vacio("Para ver el lugar falta correr <b>93-visitas-origen.sql</b> en Base de datos. Cuenta desde ese momento.")
    : '<div class="uvMesa' + (S.cam.z > 1 ? " cerca" : "") + '" id="uvMesa"><svg viewBox="0 0 ' + MW + ' ' + MH + '" role="group" tabindex="0" aria-label="' + esc("Mapa de " + (mx ? "México" : "el mundo") + ". " + (l.slice(0, 5).map(x => x.n + " " + x.v).join(", ") || "Sin datos") + ". Usa más y menos para acercar, y las flechas para moverte.") + '"><defs><linearGradient id="uvLuz" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#3f9fe0" stop-opacity=".15"></stop><stop offset="1" stop-color="#b9f1ff"></stop></linearGradient></defs><g id="uvEscena">' + escena(d) + '</g></svg>' +
      '<div class="uvZoom"><button type="button" data-uv="mas" aria-label="Acercar">+</button><button type="button" data-uv="menos" aria-label="Alejar"' + (S.cam.z > 1 ? "" : " disabled") + '>−</button></div></div><div id="uvListaM">' + listaMapa(d) + '</div>';
  return panel("uvMapa", "Desde dónde", "Lugar aproximado, sin contar robots", cuerpo + (S.sinLugar ? "" : '<p class="uvNota" id="uvNotaM">' + notaMapa() + '</p>'), botones("data-uv-mapa", [["mx", "México"], ["mu", "Mundo"]], S.mapa, "Mapa"), "uvMapaP");
}
/* Redibuja sólo el mapa y su lista. */
function dibuja(sinLista) {
  const e = document.getElementById("uvEscena"); if (!e) return; const d = datos(), z = S.cam.z, q = s => document.querySelector("#uvMesa " + s);
  e.innerHTML = escena(d); document.getElementById("uvMesa").classList.toggle("cerca", z > 1); q('[data-uv="menos"]').disabled = z <= 1; q('[data-uv="mas"]').disabled = z >= (S.mapa === "mx" ? ZMAX : 5);
  if (!sinLista) { pone1("uvListaM", listaMapa(d)); pone1("uvNotaM", notaMapa()); }
}
let vuela = 0, cuadro = 0;
const luego = () => { if (!cuadro) cuadro = requestAnimationFrame(() => { cuadro = 0; dibuja(true); }); };
function acerca(cam) {
  const tz = Math.max(1, Math.min(S.mapa === "mx" ? ZMAX : 5, cam.z)), a = {...S.cam}, b = {x: cam.x ?? a.x, y: cam.y ?? a.y, z: tz}, t0 = performance.now(), n = ++vuela, dura = matchMedia("(prefers-reduced-motion:reduce)").matches ? 0 : 480; globo(null);
  if (a.z <= 1.001) { a.x = (MAPA[S.mapa].x + MAPA[S.mapa].X) / 2; a.y = (MAPA[S.mapa].y + MAPA[S.mapa].Y) / 2; }
  const paso = t => { if (n !== vuela) return; const p = dura ? Math.min(1, (t - t0) / dura) : 1, k = 1 - Math.pow(1 - p, 3), z = a.z * Math.pow(b.z / a.z, k), f = a.z === b.z ? k : (1 / a.z - 1 / z) / (1 / a.z - 1 / b.z);
    S.cam = {x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z}; dibuja(p < 1); if (p < 1) requestAnimationFrame(paso); };
  requestAnimationFrame(paso);
}
function irA(e) {
  if (e === "MX") { S.mapa = "mx"; S.cam = {x: -102, y: 23.5, z: 1}; S.edo = null; pintaVisitas(); return; }
  const g = GEO && GEO.edos[e], m = MAPA.mx; S.edo = e;
  if (!g) { const c = EDO[e]; if (c) acerca({x: c[1], y: c[0], z: 5}); return; }
  const c = g.c; acerca({x: (c.x + c.X) / 2, y: (c.y + c.Y) / 2 + (c.Y - c.y) * .06, z: Math.min(ZMAX, .8 * Math.min((m.X - m.x) / (c.X - c.x), (m.Y - m.y) / (c.Y - c.y)))});
}
const lejos = () => { S.edo = null; acerca({z: 1}); };
const aumenta = (f, x, y) => { const z = S.cam.z * f; if (z <= 1.05) { lejos(); return; } if (f < 1 && z < 2.2) S.edo = null;
  /* Desde lejos, el botón va hacia donde está la gente, no al centro del mapa. */
  if (x == null && S.cam.z <= 1) { const l = sitios(datos()).filter(p => p.c), t = l.reduce((a, p) => a + p.v, 0); if (t) { x = l.reduce((a, p) => a + p.c[1] * p.v, 0) / t; y = l.reduce((a, p) => a + p.c[0] * p.v, 0) / t; } }
  acerca({x, y, z}); };

/* Dedos y ratón: arrastrar mueve, pellizcar acerca, doble toque acerca ahí. */
const gesto = {p: new Map(), n: 0, movio: false};
const enMapa = (svg, cx, cy) => { const r = svg.getBoundingClientRect(), w = ventana(), v = Math.max(0, Math.min(1, Math.pow(Math.max(0, ((cy - r.top) / r.height * MH - 74) / (MH - 92)), 1 / 1.08))), u = ((cx - r.left) / r.width * MW - MW / 2) / ((MW + 16) * (.84 + .16 * v)) + .5; return [w.x + u * (w.X - w.x), w.Y - v * (w.Y - w.y)]; };
const mesa = e => e.target.closest && e.target.closest("#uvMesa svg");
document.addEventListener("pointerdown", e => { const s = mesa(e); if (!s || (e.pointerType === "mouse" && e.button)) return; if (!gesto.p.size) gesto.movio = false; vuela++; gesto.p.set(e.pointerId, [e.clientX, e.clientY]); gesto.n = gesto.p.size; gesto.svg = s; });
document.addEventListener("pointermove", e => {
  const a = gesto.p.get(e.pointerId); if (!a || !gesto.svg.isConnected) return; const P = [...gesto.p.values()], r = gesto.svg.getBoundingClientRect(), w = ventana(), antes = P.length > 1 ? Math.hypot(P[0][0] - P[1][0], P[0][1] - P[1][1]) : 0;
  const dx = e.clientX - a[0], dy = e.clientY - a[1]; if (P.length === 1 && !gesto.movio && Math.hypot(dx, dy) < 6) return;
  if (P.length === 1 && S.cam.z <= 1) return;
  if (!gesto.movio) { gesto.movio = true; globo(null); try { gesto.svg.setPointerCapture(e.pointerId); } catch (_) {} if (S.cam.z <= 1) S.cam = {x: (w.x + w.X) / 2, y: (w.y + w.Y) / 2, z: 1}; }
  a[0] = e.clientX; a[1] = e.clientY; const q = P.length;
  S.cam.x -= dx / q / r.width * MW / (MW + 16) * (w.X - w.x); S.cam.y += dy / q / r.height * MH / (MH - 92) * (w.Y - w.y);
  if (q > 1) { const d = Math.hypot(P[0][0] - P[1][0], P[0][1] - P[1][1]); if (antes > 8) { /* acerca donde están los dedos, no al centro */
    const [x, y] = enMapa(gesto.svg, (P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2), z0 = S.cam.z; S.cam.z = Math.max(1, Math.min(S.mapa === "mx" ? ZMAX : 5, z0 * d / antes)); const k = 1 - z0 / S.cam.z; S.cam.x += (x - S.cam.x) * k; S.cam.y += (y - S.cam.y) * k; } }
  luego();
}, {passive: true});
const suelta = e => { if (!gesto.p.delete(e.pointerId)) return; gesto.n = gesto.p.size; if (!gesto.n && gesto.movio) { if (S.cam.z < 1.6) S.edo = null; if (S.cam.z <= 1.05) S.cam.z = 1; dibuja(); } };
document.addEventListener("pointerup", suelta); document.addEventListener("pointercancel", suelta);
document.addEventListener("dblclick", e => { const s = mesa(e); if (!s) return; e.preventDefault(); const [x, y] = enMapa(s, e.clientX, e.clientY); aumenta(2, x, y); });
document.addEventListener("wheel", e => { const s = mesa(e); if (!s || !(e.ctrlKey || e.metaKey)) return; e.preventDefault(); vuela++; const [x, y] = enMapa(s, e.clientX, e.clientY), z0 = S.cam.z, w = ventana(); if (z0 <= 1) { S.cam.x = (w.x + w.X) / 2; S.cam.y = (w.y + w.Y) / 2; }
  S.cam.z = Math.max(1, Math.min(S.mapa === "mx" ? ZMAX : 5, z0 * Math.exp(-e.deltaY / 180))); const k = 1 - z0 / S.cam.z; S.cam.x += (x - S.cam.x) * k; S.cam.y += (y - S.cam.y) * k; if (S.cam.z < 1.6) S.edo = null; luego(); clearTimeout(gesto.t); gesto.t = setTimeout(() => dibuja(), 160); }, {passive: false});
document.addEventListener("click", e => { const g = e.target.closest && e.target.closest("#uvEscena [data-uv-ir]"); if (g && !gesto.movio) irA(g.dataset.uvIr); });
document.addEventListener("keydown", e => {
  const s = mesa(e); if (!s) return; const g = e.target.closest("[data-uv-ir]"), z = S.cam.z, w = ventana(), px = (w.X - w.x) / 6, py = (w.Y - w.y) / 6;
  if (g && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); irA(g.dataset.uvIr); s.focus({preventScroll: true}); }
  else if (e.key === "+" || e.key === "=") aumenta(1.8); else if (e.key === "-") aumenta(1 / 1.8); else if (e.key === "Escape" && z > 1) lejos();
  else if (z > 1 && /^Arrow/.test(e.key)) { e.preventDefault(); acerca({x: S.cam.x + (e.key === "ArrowRight" ? px : e.key === "ArrowLeft" ? -px : 0), y: S.cam.y + (e.key === "ArrowUp" ? py : e.key === "ArrowDown" ? -py : 0), z}); }
});

function vCifras(d) {
  const n = d.lista.length, f = (et, v, s) => '<li><span>' + et + '<small>' + s + '</small></span><b>' + v + '</b></li>', st = S.sinTiempo;
  return panel("uvCifras", "En estas fechas", n === 1 ? esc(rvFecha(d.lista[0].k, true)) : pl(n, "día", "días"), '<ul class="uvTel">' +
    f("Visitantes distintos", fNum(d.personas.size), "sin robots") + f("Visitas", fNum(d.visitas), "una por visitante cada día") +
    f("Páginas vistas", fNum(d.vistas), d.visitas ? Math.round(d.vistas / d.visitas * 10) / 10 + " por visita" : "—") +
    f("Promedio al día", fNum(Math.round(d.visitas / Math.max(1, n) * 10) / 10), d.mejor && d.mejor.gente.size ? "mejor día: " + esc(rvFecha(d.mejor.k)) + ", " + d.mejor.gente.size : "sin visitas todavía") +
    f("Tiempo promedio", st || !d.visitas ? "—" : fSeg(d.seg / d.visitas), st ? "falta el SQL 37" : "por visita") +
    f("Se van rápido", st ? "—" : pct(d.rapidos, d.visitas), "menos de 10 segundos") + f("Se quedan a leer", st ? "—" : pct(d.largos, d.visitas), "más de 1 minuto") + '</ul>');
}

/* El pulso: gente hacia arriba, robots hacia abajo, con la misma escala. */
function vPulso(d) {
  const horas = d.lista.length === 1; let col;
  if (horas) col = d.horas.map((cl, h) => ({cl, et: h % 3 ? "" : h + "h", tit: horaEt(h) + " a " + horaEt((h + 1) % 24)}));
  else {
    const dias = d.lista.slice().reverse(), paso = dias.length > 92 ? 7 : 1; col = [];
    for (let i = 0; i < dias.length; i += paso) { const g = dias.slice(i, i + paso), cl = {}; g.forEach(x => Object.entries(x.cl).forEach(([k, n]) => { cl[k] = (cl[k] || 0) + n; })); col.push({cl, k: paso === 1 ? g[0].k : null, tit: paso === 1 ? rvFecha(g[0].k, true) : "Semana del " + rvFecha(g[0].k), dia: g[0].k}); }
    const cada = Math.max(1, Math.ceil(col.length / 8)); col.forEach((c, i) => { c.et = (col.length - 1 - i) % cada ? "" : c.dia === d.hoy ? "hoy" : rvFecha(c.dia).replace(/^\S+\s/, "").replace(" de ", " "); });
  }
  const ARR = ["persona", "desdeia", "duda", "antes"], ABA = ["ia", "robot"], s = (c, l) => l.reduce((t, k) => t + (c.cl[k] || 0), 0);
  const mA = Math.max(1, ...col.map(c => s(c, ARR))), mB = Math.max(0, ...col.map(c => s(c, ABA))), tot = mA + mB;
  const cols = col.map(c => { const a = s(c, ARR), b = s(c, ABA), trozo = l => l.filter(k => c.cl[k]).map(k => '<i style="flex:' + c.cl[k] + ';background:' + CLASES[k].c + '"></i>').join("");
    const t = c.tit + "|" + pl(a, "visita", "visitas") + (b ? " y " + pl(b, "robot", "robots") : "") + "|" + ORDEN.filter(k => c.cl[k]).map(k => CLASES[k].n + ": " + c.cl[k]).join("\n");
    return '<button type="button" class="uvCol' + (S.dia && c.k === S.dia ? " act" : "") + '"' + (c.k && a + b ? ' data-uv-dia="' + c.k + '"' : ' tabindex="-1"') + ' aria-label="' + esc(t.replace(/[|\n]/g, ". ")) + '"' + tip(t) + '><span class="ar" style="height:' + (a / mA * 100).toFixed(1) + '%">' + trozo(ARR.slice().reverse()) + '</span><span class="ab" style="height:' + (mB ? b / mB * 100 : 0).toFixed(1) + '%">' + trozo(ABA) + '</span><em>' + esc(c.et) + '</em></button>'; }).join("");
  const usa = ORDEN.filter(k => d.clases[k]);
  return panel("uvPulso", horas ? "El pulso, hora por hora" : "El pulso de la página", mB ? "Hacia arriba la gente, hacia abajo los robots" : horas ? "Hora en que llegó cada quien, del centro de México" : "Visitas de cada día",
    d.visitas || mB ? '<div class="uvGraf" style="--a:' + (mA / tot).toFixed(4) + ';--b:' + (mB / tot).toFixed(4) + '"><div class="uvEje"><span>' + fNum(mA) + '</span><span>0</span>' + (mB ? '<span>' + fNum(mB) + '</span>' : '') + '</div><div class="uvCols">' + cols + '</div></div>' : vacio("Nadie entró en estas fechas."),
    usa.length ? '<ul class="uvLeyF">' + usa.map(k => '<li>' + punto(k) + CLASES[k].n + '</li>').join("") + '</ul>' : "");
}

/* ---------- pestañas ---------- */
const lugarDe = g => g.cl === "antes" ? "—" : !g.pais ? "Sin dato" : g.pais === "MX" ? (g.ciudad ? g.ciudad + ", " + g.region : g.region || "México") : nomPais(g.pais);
function vDetalle(x, d) {
  const gente = [...x.gente.values(), ...x.maquinas.values()].sort((a, b) => String(b.primera).localeCompare(String(a.primera))), [l, mas] = recorta("d" + x.k, gente);
  return '<div class="uvDet"><p><b>' + esc(rvFecha(x.k, true)) + '</b> · ' + pl(x.gente.size, "visitante", "visitantes") + ' · ' + pl(x.vistas, "página vista", "páginas vistas") + (x.maquinas.size ? ' · ' + pl(x.maquinas.size, "robot", "robots") : '') + '</p>' +
    tabla([["Llegó"], ["Visitante"], ["Quién"], ["Lugar"], ["De dónde"], ["Qué vio"], ["Vistas", "r"], ["Se quedó", "r"]], l.map(g => { const p = d.personas.get(g.v), v = p ? p.dias.size : 0;
      return {c: [hora(g.primera), ROBOT[g.cl] ? '<span class="uvId">' + esc(g.agente || "robot") + '</span>' : '<span class="uvId">' + esc(idCorto(g.v)) + '</span>' + (v > 1 ? ' <span class="uvChip"' + tip("Entró " + v + " días distintos en estas fechas") + '>volvió</span>' : ''),
        '<span' + tip(CLASES[g.cl].uno + "|" + CLASES[g.cl].seguro + "|" + porQue(g)) + '>' + punto(g.cl) + CLASES[g.cl].uno + '</span>', esc(lugarDe(g)), ROBOT[g.cl] ? "—" : esc(sitio(g.origen)),
        g.paginas.map(q => esc(pagina(q.p)) + (q.n > 1 ? " ×" + q.n : "")).join(" · "), fNum(g.vistas), S.sinTiempo || ROBOT[g.cl] ? "—" : fSeg(g.seg)]}; }), "chica") + mas + '</div>';
}
const nada = () => vacio("Nadie entró en estas fechas.");
const PESTANAS = [
  {id: "dias", n: "Por día", p: d => {
    const max = Math.max(1, ...d.lista.map(x => x.gente.size));
    const cols = [["Día"], ["Visitantes", "b"], ["Robots", "r"], ["Páginas vistas", "r"], ["Tiempo prom.", "r"], ["De dónde llegaron"]];
    const corto = innerWidth <= 760 && !S.todos.dias && d.lista.length > 8, ver = corto ? d.lista.filter((x, i) => i < 7 || x.k === S.dia) : d.lista;
    return tabla(cols, ver.map(x => { const n = x.gente.size, hay = n + x.maquinas.size, ab = S.dia === x.k;
      const top = Object.entries(x.origenes).sort((a, b) => b[1] - a[1]).slice(0, 3).map(o => esc(o[0]) + " " + o[1]).join(" · ");
      const c = [hay ? '<button type="button" class="uvDia" data-uv-dia="' + x.k + '" aria-expanded="' + ab + '">' + esc(rvFecha(x.k)) + (x.k === d.hoy ? ' <span class="uvChip">hoy</span>' : '') + '</button>' : '<span class="uvDia">' + esc(rvFecha(x.k)) + '</span>',
        '<b>' + n + '</b>' + barra(n, max), x.maquinas.size || "—", x.vistas || "—", S.sinTiempo || !n ? "—" : fSeg(x.seg / n), top || "—"];
      return {html: '<tr class="' + (hay ? "" : "cero") + (ab ? " abierto" : "") + '" id="uvd-' + x.k + '">' + c.map((v, i) => '<td' + (cols[i][1] ? ' class="' + cols[i][1] + '"' : '') + ' data-l="' + cols[i][0] + '">' + v + '</td>').join("") + '</tr>' + (ab ? '<tr class="uvTrDet"><td colspan="6">' + vDetalle(x, d) + '</td></tr>' : '')}; }), "alta dias") + (corto ? '<button type="button" class="uvMas" data-uv-todos="dias">Ver los ' + fNum(d.lista.length) + ' días</button>' : '') +
      '<p class="uvNota">Toca un día para ver quién entró: a qué hora, desde dónde y qué vio.</p>'; }},
  {id: "quien", n: "Persona o IA", p: d => {
    const tot = ORDEN.reduce((t, k) => t + (d.clases[k] || 0), 0); if (!tot) return nada();
    const max = Math.max(1, ...ORDEN.map(k => d.clases[k] || 0)), rob = Object.values(d.robots).sort((a, b) => b.lecturas - a.lecturas), ias = Object.values(d.ias).sort((a, b) => b.visitas - a.visitas);
    const mr = Math.max(1, ...rob.map(r => r.lecturas)), mi = Math.max(1, ...ias.map(r => r.visitas));
    return (S.sinLugar ? '<p class="uvAviso">Para separar personas, robots e IA falta correr <b>93-visitas-origen.sql</b> en Base de datos.</p>' : '') +
      tabla([["Quién"], ["Visitas", "b"], ["Qué tan seguro"], ["Cómo se sabe", "t"]], ORDEN.filter(k => d.clases[k]).map(k => ({c: [punto(k) + '<b>' + CLASES[k].n + '</b>', '<b>' + fNum(d.clases[k]) + '</b>' + barra(d.clases[k], max, CLASES[k].c), CLASES[k].seguro, '<span class="uvTxt">' + CLASES[k].como + '</span>']}))) +
      '<div class="uvDos"><div><h4>Visitas que llegaron desde una IA, incluidas las sin confirmar</h4>' + (ias.length ? tabla([["IA"], ["Visitas", "b"], ["Visitantes", "r"]], ias.map(r => ({c: [esc(r.n), '<b>' + r.visitas + '</b>' + barra(r.visitas, mi, CLASES.desdeia.c), r.gente.size]}))) : vacio("Nadie llegó desde una IA en estas fechas.")) + '</div>' +
      '<div><h4>Robots que leyeron la página</h4>' + (rob.length ? tabla([["Robot"], ["Lecturas", "b"], ["Última vez", "r"]], rob.map(r => ({c: [punto(r.cl) + esc(r.n), '<b>' + fNum(r.lecturas) + '</b>' + barra(r.lecturas, mr, CLASES[r.cl].c), esc(rvFecha(r.ultima ? new Date(r.ultima).toLocaleDateString("en-CA", {timeZone: ZONA}) : d.hoy) + " · " + hora(r.ultima))]}))) : vacio("Ningún robot se ha dejado ver en estas fechas.")) + '</div></div>' +
      '<p class="uvNota">Aquí faltan robots. Los de ChatGPT, Claude y Perplexity casi siempre leen la página sin correr su código, y el contador no los alcanza a ver. También hay asistentes que manejan un navegador normal y pasan por persona.</p>'; }},
  {id: "lugar", n: "Lugar", p: d => {
    if (S.sinLugar) return '<p class="uvAviso">Para ver el lugar falta correr <b>93-visitas-origen.sql</b> en Base de datos.</p>';
    const edo = Object.values(d.lugares).sort((a, b) => b.visitas - a.visitas), pai = Object.values(d.paises).sort((a, b) => b.visitas - a.visitas); if (!pai.length) return vacio("Todavía no hay visitas con lugar en estas fechas.");
    const m1 = Math.max(1, ...edo.map(x => x.visitas)), m2 = pai[0].visitas;
    return '<div class="uvDos"><div><h4>Estados de México</h4>' + (edo.length ? tabla([["Estado"], ["Visitas", "b"], ["Ciudades", "t"]], edo.map(x => ({c: [esc(x.e), '<b>' + fNum(x.visitas) + '</b>' + barra(x.visitas, m1), x.e === "Ciudad de México" ? "—" : esc(Object.entries(x.ciudades).sort((a, b) => (b[0] ? 1 : 0) - (a[0] ? 1 : 0) || b[1] - a[1]).map(c => (c[0] || "sin ciudad") + " " + c[1]).join(" · "))]}))) : vacio("Nadie de México en estas fechas.")) + '</div>' +
      '<div><h4>Países</h4>' + tabla([["País"], ["Visitas", "b"], ["Del total", "r"]], pai.map(x => ({c: [esc(nomPais(x.k)), '<b>' + fNum(x.visitas) + '</b>' + barra(x.visitas, m2), pct(x.visitas, d.medidas)]}))) + '</div></div>' +
      '<p class="uvNota">El país casi siempre acierta. La ciudad es aproximada: con datos del celular a veces sale la ciudad de la compañía telefónica, y con VPN sale otro lugar. No se guarda la dirección IP.' + (d.clases.antes ? " " + pl(d.clases.antes, "visita es", "visitas son") + " de antes de medir el lugar." : "") + '</p>'; }},
  {id: "origen", n: "De dónde llegan", p: d => {
    const l = Object.values(d.origenes).sort((a, b) => b.gente.size - a.gente.size); if (!l.length) return nada(); const max = l[0].gente.size, [v, mas] = recorta("origen", l);
    return tabla([["Llegaron de"], ["Visitantes", "b"], ["Del total", "r"], ["Visitas", "r"]], v.map(o => ({c: ['<b>' + esc(o.o) + '</b>' + (o.ia ? ' <span class="uvChip ia">IA</span>' : ''), '<b>' + fNum(o.gente.size) + '</b>' + barra(o.gente.size, max, o.ia ? CLASES.desdeia.c : ""), pct(o.gente.size, d.personas.size), fNum(o.visitas)]}))) + mas +
      '<p class="uvNota"><b>Directo</b> = escribieron la dirección, la tenían guardada o la abrieron desde WhatsApp, que no dice de dónde viene la gente. Un mismo visitante puede llegar por dos caminos en días distintos.</p>'; }},
  {id: "paginas", n: "Páginas y tiempo", p: d => {
    const l = Object.values(d.paginas).sort((a, b) => b.gente.size - a.gente.size || b.vistas - a.vistas); if (!l.length) return nada(); const max = l[0].gente.size, t = S.sinTiempo;
    return tabla([["Página"], ["Visitantes", "b"], ["Visitas", "r"], ["Veces vista", "r"], ["Tiempo prom.", "r"], ["Tiempo total", "r"]], l.map(p => ({c: ['<b>' + esc(pagina(p.p)) + '</b>', '<b>' + fNum(p.gente.size) + '</b>' + barra(p.gente.size, max), fNum(p.visitas), fNum(p.vistas), t ? "—" : fSeg(p.seg / Math.max(1, p.visitas)), t ? "—" : fSeg(p.seg)]}))) +
      '<p class="uvNota">Sólo cuenta el tiempo con la pestaña al frente. Si alguien entró dos veces el mismo día, se suma. El tiempo se mide desde que se corrió el SQL 37; lo de antes sale en 0 s.</p>'; }},
  {id: "horas", n: "A qué hora llegan", p: d => {
    const G = d.horas.map(h => ["persona", "desdeia", "duda", "antes"].reduce((t, k) => t + (h[k] || 0), 0)), tot = G.reduce((a, b) => a + b, 0); if (!tot) return nada();
    const max = Math.max(...G), pico = G.indexOf(max);
    return '<p class="uvDato">Llegan más entre las <b>' + horaEt(pico) + '</b> y las <b>' + horaEt((pico + 1) % 24) + '</b>: ' + pl(max, "visita", "visitas") + '.</p><div class="uvHoras" role="img" aria-label="' + esc("Visitas por hora: " + G.map((n, h) => horaEt(h) + " " + n).join(", ")) + '">' +
      G.map((n, h) => '<span class="' + (h === pico ? "pico" : "") + '"' + tip(horaEt(h) + " a " + horaEt((h + 1) % 24) + "|" + pl(n, "visita", "visitas")) + '><i style="height:' + (n ? Math.max(3, n / max * 100) : 0).toFixed(1) + '%"></i><em>' + (h % 3 ? "" : h + "h") + '</em></span>').join("") + '</div>' +
      '<p class="uvNota">La hora en que cada visitante abrió la página por primera vez ese día, del centro de México. No cuenta robots.</p>'; }},
  {id: "regresan", n: "Quién regresa", c: d => d.regresan.length, p: d => {
    const l = d.regresan.slice().sort((a, b) => b.dias.size - a.dias.size || String(b.ultima).localeCompare(String(a.ultima))), tot = d.personas.size, [v, mas] = recorta("regresan", l);
    return '<p class="uvDato"><b>' + fNum(l.length) + ' de ' + fNum(tot) + '</b> entraron más de un día en estas fechas (' + pct(l.length, tot) + ').</p>' + (l.length ? tabla([["Visitante"], ["Días que entró", "r"], ["Primera vez"], ["Última vez"], ["Páginas vistas", "r"]], v.map(p => { const ds = [...p.dias].sort();
      return {c: ['<span class="uvId">' + esc(idCorto(p.v)) + '</span>', p.dias.size, esc(rvFecha(ds[0])), esc(rvFecha(ds[ds.length - 1]) + " · " + hora(p.ultima)), fNum(p.vistas)]}; })) + mas : vacio("Todavía nadie ha regresado en estas fechas.")); }}
];
function vExplora(d) {
  const t = PESTANAS.find(x => x.id === S.tab) || PESTANAS[0];
  return panel("uvExplora", "Registro de visitas", "", '<div class="uvTabs" role="tablist" aria-label="Qué ver">' + PESTANAS.map(x => { const c = x.c ? x.c(d) : 0; return '<button type="button" role="tab" data-uv-tab="' + x.id + '" aria-selected="' + (x === t) + '">' + x.n + (c ? ' <span>' + fNum(c) + '</span>' : '') + '</button>'; }).join("") + '</div><div class="uvHoja" role="tabpanel">' + t.p(d) + '</div>' +
    (d.desde < INICIO ? '<p class="uvNota">El contador empezó el ' + esc(rvFecha(INICIO, true)) + '; antes no hay datos.</p>' : '') +
    (d.recortado ? '<p class="uvAviso">Son muchas visitas: se muestran las primeras ' + fNum(TOPE) + ' filas. Elige menos días para verlas todas.</p>' : '') +
    (S.sinTiempo ? '<p class="uvNota">El tiempo en cada página aparece cuando se corra <b>37-tiempo-y-uso.sql</b>.</p>' : '') +
    '<p class="uvNota">Un visitante = un navegador, sin contar los robots que se identifican. No se guarda nombre, correo ni IP; el visitante es un número al azar, como #3f9a2c. La misma persona en celular y computadora cuenta como dos.</p>');
}

/* ---------- los sistemas ---------- */
const PROD = [["imprenta", "Imprenta", "#3f9fe0"], ["restaurant", "Restaurant", "#cf7a22"], ["store", "Store", "#b06cf0"]];
function vSistemas() {
  const {desde, hasta, hoy} = rango(), cabe = desde >= rvSuma(hoy, -29), F = cabe ? S.uso : S.usoOtra;
  if (S.usoFalta) return panel("uvSis", "Uso de los sistemas", "", vacio("Para medir cuánto usan los sistemas falta correr <b>37-tiempo-y-uso.sql</b> en Base de datos."));
  if (S.usoError) return panel("uvSis", "Uso de los sistemas", "", vacio("No se pudo leer (" + esc(S.usoError) + ")."));
  if (!F) return panel("uvSis", "Uso de los sistemas", "", vacio("Leyendo…"));
  const filas = F.filas.filter(f => { const k = String(f.dia).slice(0, 10); return k >= desde && k <= hasta; }), dias = []; for (let k = hasta > hoy ? hoy : hasta; k >= desde && dias.length < 400; k = rvSuma(k, -1)) dias.push(k);
  const por = {}, dd = {}; PROD.forEach(([k]) => { por[k] = {seg: 0, neg: new Set(), us: new Set(), nd: new Set(), d: {}}; });
  filas.forEach(f => { const p = por[f.producto], k = String(f.dia).slice(0, 10), s = +f.segundos || 0; if (!p) return; p.seg += s; p.neg.add(f.cuenta_id); p.us.add(f.usuario_id); p.nd.add(f.cuenta_id + k); p.d[k] = (p.d[k] || 0) + s; dd[k] = 1; });
  const primero = Object.keys(dd).sort()[0] || hoy, ver = dias.filter(k => k >= primero).reverse(), max = Math.max(1, ...PROD.flatMap(([k]) => ver.map(x => por[k].d[x] || 0)));
  const fichas = PROD.map(([k, n, c]) => { const p = por[k];
    return '<section class="uvP uvSisP" style="--c:' + c + '"><header><div><h3><i class="uvPt" style="background:' + c + '"></i>' + n + '</h3></div><b class="uvGran">' + (p.seg ? fSeg(p.seg) : "—") + '</b></header><p class="uvSub">' + pl(p.neg.size, "negocio", "negocios") + ' · ' + pl(p.us.size, "persona", "personas") + (p.nd.size ? ' · ' + fSeg(p.seg / p.nd.size) + ' por negocio al día' : '') + '</p>' +
      '<div class="uvMini" role="img" aria-label="' + esc(n + ": tiempo de uso por día. El detalle está en la tabla.") + '">' + ver.map(x => '<span' + tip(rvFecha(x, true) + "|" + (p.d[x] ? fSeg(p.d[x]) : "Sin uso")) + '><i style="height:' + ((p.d[x] || 0) / max * 100).toFixed(1) + '%"></i></span>').join("") + '</div><p class="uvPieM"><span>' + (ver.length ? esc(rvFecha(ver[0])) : "") + '</span><span>' + (ver.length > 1 ? (ver[ver.length - 1] === hoy ? "hoy" : esc(rvFecha(ver[ver.length - 1]))) : "") + '</span></p></section>'; }).join("");
  const neg = new Map(); filas.forEach(f => { if (S.prod && f.producto !== S.prod) return; const k = f.cuenta_id + "|" + f.producto, x = neg.get(k) || {n: f.negocio, p: f.producto, seg: 0, dias: new Set(), us: new Set(), u: ""}; x.seg += +f.segundos || 0; x.dias.add(String(f.dia).slice(0, 10)); x.us.add(f.usuario_id); if (String(f.ultima) > x.u) x.u = String(f.ultima); neg.set(k, x); });
  const l = [...neg.values()].sort((a, b) => b.seg - a.seg), mn = Math.max(1, ...l.map(x => x.seg)), P = k => PROD.find(p => p[0] === k) || [k, k, ""], [v, mas] = recorta("negocios", l);
  const ult = t => { const d = new Date(t); if (isNaN(d)) return "—"; const k = d.toLocaleDateString("en-CA", {timeZone: ZONA}); return (k === hoy ? "hoy" : rvFecha(k)) + " · " + hora(t); };
  return '<div class="uvTres">' + fichas + '</div>' +
    '<details class="uvP uvTablaD"' + (S.tablaDias ? " open" : "") + '><summary>Ver el uso día por día</summary>' + tabla([["Día"], ...PROD.map(p => [p[1], "b"])], ver.slice().reverse().map(x => ({c: [esc(rvFecha(x)) + (x === hoy ? ' <span class="uvChip">hoy</span>' : ''), ...PROD.map(([k, , c]) => '<b>' + (por[k].d[x] ? fSeg(por[k].d[x]) : "—") + '</b>' + barra(por[k].d[x] || 0, max, c))]})), "alta") + '</details>' +
    panel("uvNeg", "Qué negocios lo usan más", "", l.length ? tabla([["Negocio"], ["Sistema"], ["Tiempo", "b"], ["Días que entró", "r"], ["Personas", "r"], ["Último uso"]], v.map(x => ({c: ['<b>' + esc(x.n) + '</b>', '<i class="uvPt" style="background:' + P(x.p)[2] + '"></i>' + esc(P(x.p)[1]), '<b>' + fSeg(x.seg) + '</b>' + barra(x.seg, mn, P(x.p)[2]), x.dias.size, x.us.size, esc(ult(x.u))]}))) + mas : vacio("Nadie ha usado " + (S.prod ? esc(P(S.prod)[1]) : "los sistemas") + " en estas fechas."),
      botones("data-uv-prod", [["", "Todos"]].concat(PROD.map(p => [p[0], p[1]])), S.prod, "Sistema")) +
    '<p class="uvNota">Cuenta el tiempo con el sistema al frente y alguien moviéndose (clic, tecla o toque) en los últimos 3 minutos. Una pantalla prendida que nadie toca no suma. Sólo se guarda el tiempo: nada de lo que capturan, venden o cotizan sale de su cuenta.</p>';
}

/* ---------- pintar ---------- */
const pone1 = (id, html) => { const e = document.getElementById(id); if (e && e.__h !== html) { e.innerHTML = html; e.__h = html; } };
const bien = (id, html) => { const e = document.getElementById(id); if (!e) return; const m = e.querySelector(".uvT.alta"), y = m ? m.scrollTop : 0; pone1(id, html); const n = e.querySelector(".uvT.alta"); if (n && y) n.scrollTop = y; };
function pintaVisitas() {
  if (!enUso()) return;
  const raiz = document.getElementById("uv"), {desde, hoy} = rango(), lista = desde >= rvSuma(hoy, -29) ? S.base : S.otra;
  raiz.classList.toggle("leyendo", S.cargando);
  if (!escribiendo()) pone1("uvMandos", vMandos());
  if (!lista) { if (!S.pintado) pone1("uvCabina", vacio("Leyendo las visitas…")); return; }
  pone1("uvVivo", vVivo()); pone1("uvCorte", vCorte());
  if (S.error) { pone1("uvCabina", '<section class="uvP">' + vacio(S.falta ? "El contador empieza cuando corras <b>36-altas-y-visitas.sql</b> en Base de datos. Las visitas de antes no se pueden recuperar." : "No se pudo leer el registro (" + esc(S.error) + "). Toca Actualizar para intentarlo otra vez.") + '</section>'); S.pintado = false; return; }
  const d = datos();
  if (d.hasta < INICIO) { pone1("uvCabina", '<section class="uvP">' + vacio("El contador empezó el " + esc(rvFecha(INICIO, true)) + ". Antes de esa fecha nadie estaba contando.") + '</section>'); S.pintado = false; return; }
  if (!document.getElementById("uvZ1")) { pone1("uvCabina", ""); document.getElementById("uvCabina").innerHTML = '<div id="uvZ1"></div><div id="uvZ2"></div><div id="uvZ3"></div><div id="uvZ4"></div><div id="uvZ5"></div>'; }
  pone1("uvZ1", vQuien(d)); if (!gesto.n) pone1("uvZ2", vMapa(d)); pone1("uvZ3", vCifras(d)); pone1("uvZ4", vPulso(d)); bien("uvZ5", vExplora(d));
  S.pintado = true;
}
function pintaUso() { if (enUso()) bien("uvSistemas", vSistemas()); }
function pintaTodo() { pintaVisitas(); pintaUso(); }

function pantalla() {
  S.pintado = false; queueMicrotask(() => { if (!enUso()) return; traeMapa(); carga(); setTimeout(() => { const r = document.getElementById("uv"); if (r) r.classList.remove("entra"); }, 1600); });
  return '<div id="uv" class="entra"><div class="uvArriba"><div id="uvVivo" class="uvVivo" role="status"></div><div id="uvCorte" class="uvCorte"></div></div>' +
    '<div id="uvMandos" class="uvMandos">' + vMandos() + '</div>' +
    '<h2 class="uvH">nuvoor.mx</h2><div id="uvCabina" class="uvCabina">' + vacio("Leyendo las visitas…") + '</div>' +
    '<h2 class="uvH">Imprenta, Restaurant y Store</h2><div id="uvSistemas" class="uvSistemas">' + vacio("Leyendo…") + '</div><div id="uvTip" role="tooltip" hidden></div></div>';
}

function baja() {
  const {desde, hasta} = rango(), d = datos(); if (!d.filas.length) { aviso("No hay visitas en estas fechas."); return; }
  const cab = ["Fecha", "Llegó (hora)", "Visitante", "Página", "De dónde llegó", "Veces que la vio", "Última vez (hora)", "Segundos en la página", "Quién", "Robot", "País", "Estado", "Ciudad"];
  const quienEs = {}; d.lista.forEach(x => [x.gente, x.maquinas].forEach(m => m.forEach(g => { quienEs[x.k + g.v] = CLASES[g.cl].uno; })));
  const orig = o => { const n = sitio(o); return (!o || n === o) ? n : n + " (" + o + ")"; };
  const filas = d.filas.slice().sort((a, b) => (a.dia + a.primera).localeCompare(b.dia + b.primera)).map(f => [f.dia, hora(f.primera), /^robot/.test(f.tipo || "") ? "robot" : idCorto(f.visitante), pagina(f.pagina), orig(f.origen), f.vistas, hora(f.ultima), S.sinTiempo ? "" : (+f.segundos || 0), quienEs[f.dia + f.visitante] || "", f.agente, f.pais ? nomPais(f.pais) : "", f.region, f.ciudad]);
  /* Una celda que empieza con = + - @ podría correr como fórmula en Excel. */
  const celda = v => { let t = String(v == null ? "" : v); if (typeof v !== "number" && /^[=+\-@\t\r]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
  try {
    const url = URL.createObjectURL(new Blob(["\ufeff" + [cab].concat(filas).map(f => f.map(celda).join(",")).join("\r\n")], {type: "text/csv;charset=utf-8"})), a = document.createElement("a");
    a.href = url; a.download = "visitas-nuvoor-" + desde + "-a-" + hasta + ".csv"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
    aviso("Archivo listo: " + pl(filas.length, "fila", "filas"));
  } catch (_) { aviso("No se pudo descargar el archivo."); }
}

/* ---------- toques ---------- */
document.addEventListener("click", e => {
  const b = e.target.closest("#uv button, #uv summary"); if (!b) return; const t = b.dataset;
  if (t.uvRango != null) { S.rango = t.uvRango; S.dia = null; carga(); }
  else if (t.uvTab != null) { S.tab = t.uvTab; pintaVisitas(); const f = document.querySelector('#uv [data-uv-tab="' + S.tab + '"]'); if (f) f.focus({preventScroll: true}); }
  else if (t.uvMapa != null) { S.mapa = t.uvMapa; S.cam = {x: 0, y: 20, z: 1}; S.edo = null; pintaVisitas(); }
  else if (t.uvIr != null) irA(t.uvIr);
  else if (t.uv === "mas") aumenta(1.8); else if (t.uv === "menos") aumenta(1 / 1.8); else if (t.uv === "lejos") { lejos(); const m = document.querySelector("#uvMesa svg"); if (m) m.focus({preventScroll: true}); }
  else if (t.uvProd != null) { S.prod = t.uvProd; pintaUso(); }
  else if (t.uvTodos != null) { S.todos[t.uvTodos] = true; pintaTodo(); }
  else if (t.uvDia != null) {
    const graf = b.classList.contains("uvCol"); S.dia = S.dia === t.uvDia && !(graf && S.tab !== "dias") ? null : t.uvDia; if (graf) S.tab = "dias"; pintaVisitas();
    const fila = S.dia && document.getElementById("uvd-" + S.dia); if (fila && graf) fila.scrollIntoView({block: "center", behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth"});
    const f = document.querySelector((graf ? "#uv .uvCol" : "#uv .uvDia") + '[data-uv-dia="' + t.uvDia + '"]'); if (f) f.focus({preventScroll: true});
  }
  else if (t.uv === "lee") { S.pintado = true; carga(true); }
  else if (t.uv === "baja") baja();
  else if (b.tagName === "SUMMARY") S.tablaDias = !b.parentNode.open;
});
document.addEventListener("change", e => {
  if (e.target.id !== "uvDesde" && e.target.id !== "uvHasta") return;
  const r = rango(), a = document.getElementById("uvDesde"), z = document.getElementById("uvHasta");
  S.desde = a.value || r.desde; S.hasta = z.value || r.hasta; S.rango = "otro"; S.dia = null; carga();
});
/* Globito con el detalle: al pasar el cursor, al enfocar con el teclado o al tocar. */
function globo(el, x, y) {
  const g = document.getElementById("uvTip"); if (!g) return; if (!el) { g.hidden = true; return; }
  const [a, b, c] = el.dataset.uvtip.split("|"); g.textContent = "";
  [["span", a], ["b", b], ["small", c]].forEach(([t, v]) => { if (v) { const n = document.createElement(t); n.textContent = v; g.appendChild(n); } });
  g.hidden = false; const w = g.offsetWidth, h = g.offsetHeight; g.style.left = Math.max(8, Math.min(innerWidth - w - 8, x - w / 2)) + "px"; g.style.top = (y - h - 14 < 8 ? y + 18 : y - h - 14) + "px";
}
document.addEventListener("pointermove", e => { if (!document.getElementById("uvTip")) return; const el = e.target.closest && e.target.closest("#uv [data-uvtip]"); globo(el, e.clientX, e.clientY); }, {passive: true});
document.addEventListener("focusin", e => { const el = e.target.closest && e.target.closest("#uv [data-uvtip]"); if (el && el.matches(":focus-visible")) { const r = el.getBoundingClientRect(); globo(el, r.left + r.width / 2, r.top); } });
document.addEventListener("focusout", () => globo(null)); document.addEventListener("scroll", () => globo(null), {passive: true, capture: true});
document.addEventListener("keydown", e => { if (e.key === "Escape") globo(null); });
setInterval(vivo, CADA); document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - S.cuando > CADA) vivo(); });

window.NuvoorUso = {vista: pantalla, estado: S, vivo};
})();
