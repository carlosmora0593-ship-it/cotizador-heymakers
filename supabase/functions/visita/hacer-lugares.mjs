/* ------------------------------------------------------------------
   hacer-lugares.mjs · arma lugares.ts para la función «visita».

   Qué hace: toma la base gratuita de DB-IP (ciudad), la reduce a lo que
   ocupa Nuvoor (país para todo el mundo; estado y ciudad sólo en México)
   y la guarda comprimida dentro de la función. Así el lugar se busca ahí
   mismo: la dirección IP no se guarda ni se manda a ningún tercero.

   La base cambia cada mes. Para renovarla (cada 2 o 3 meses está bien):
     mkdir -p tmp/lugares && cd tmp/lugares
     npm pack dbip-city-lite @ip-location-db/asn-mmdb @ip-location-db/iptoasn-asn-mmdb; npm i all-the-cities
     (descomprime los tres y el .mmdb.gz de adentro)
     node ../../supabase/functions/visita/hacer-lugares.mjs CIUDAD.mmdb ASN.mmdb ASN2.mmdb node_modules/all-the-cities/index.js

   Licencia: IP Geolocation by DB-IP (https://db-ip.com), CC BY 4.0. El Lab
   lleva la liga a DB-IP donde se ven los lugares; no se puede quitar.
   Los nombres de ciudad salen de GeoNames (https://www.geonames.org), CC BY 4.0:
   DB-IP pone muchas colonias como si fueran ciudad, y aquí se cambian por la
   ciudad de más de 15,000 habitantes a la que pertenecen.
   Las redes de centros de datos salen de dos listas (DB-IP/RouteViews e
   iptoasn) y sólo se usa lo que coincide en las dos.
   ------------------------------------------------------------------ */
import fs from "node:fs";
import zlib from "node:zlib";
import path from "node:path";
import { createRequire } from "node:module";

const [, , CIUDAD, ASN_A, ASN_B, GEONAMES] = process.argv;
if (!GEONAMES) { console.error("Uso: node hacer-lugares.mjs ciudad.mmdb asn.mmdb asn2.mmdb all-the-cities/index.js"); process.exit(1); }

/* ---------- lector mínimo de .mmdb (formato abierto de MaxMind) ---------- */
function abre(archivo) {
  const b = fs.readFileSync(archivo);
  const marca = Buffer.from("abcdef4d61784d696e642e636f6d", "hex"), m0 = b.lastIndexOf(marca) + marca.length;
  const lee = base => {
    const val = o => {
      let c = b[o++], t = c >> 5, s = c & 31;
      if (t === 1) {
        const n = (s >> 3) + 1, a = s & 7; let p = 0;
        for (let i = 0; i < n; i++) p = p * 256 + b[o + i];
        p += n === 1 ? a * 256 : n === 2 ? a * 65536 + 2048 : n === 3 ? a * 16777216 + 526336 : 0;
        return [val(base + p)[0], o + n];
      }
      if (t === 0) t = 7 + b[o++];
      if (s === 29) s = 29 + b[o++]; else if (s === 30) { s = 285 + b.readUInt16BE(o); o += 2; } else if (s === 31) { s = 65821 + b.readUIntBE(o, 3); o += 3; }
      if (t === 7) { const x = {}; for (let i = 0; i < s; i++) { let k, v; [k, o] = val(o); [v, o] = val(o); x[k] = v; } return [x, o]; }
      if (t === 11) { const x = []; for (let i = 0; i < s; i++) { let v; [v, o] = val(o); x.push(v); } return [x, o]; }
      if (t === 14) return [!!s, o];
      if (t === 2) return [b.toString("utf8", o, o + s), o + s];
      if (t === 3) return [b.readDoubleBE(o), o + 8];
      if (t === 15) return [b.readFloatBE(o), o + 4];
      let n = 0; for (let i = 0; i < s; i++) n = n * 256 + b[o + i]; return [n, o + s];
    };
    return val;
  };
  const meta = lee(m0)(m0)[0], N = meta.node_count, R = meta.record_size, B = R / 4, arbol = N * B, dat = arbol + 16;
  const hijo = (n, d) => {
    const o = n * B;
    if (R === 24) return b.readUIntBE(o + d * 3, 3);
    if (R === 28) return d ? (b[o + 3] & 15) * 16777216 + b.readUIntBE(o + 4, 3) : (b[o + 3] >> 4) * 16777216 + b.readUIntBE(o, 3);
    return b.readUInt32BE(o + d * 4);
  };
  const val = lee(dat);
  return { meta, N, hijo, dato: p => val(p - N - 16 + dat)[0] };
}

/* Recorre la base y regresa rangos [inicio, valor] en bloques: IPv4 de /24 e IPv6 de /48. */
function rangos(archivo, familia, etiqueta) {
  const m = abre(archivo), cache = new Map(), W = familia === 4 ? 24 : 48, S = [], L = [];
  const et = p => { let c = cache.get(p); if (c === undefined) cache.set(p, c = etiqueta(m.dato(p))); return c; };
  const pon = (s, l) => { if (!L.length || L[L.length - 1] !== l) { S.push(s); L.push(l); } };
  const baja = (n, bit, pre) => {
    if (n === m.N) return pon(pre, "");
    if (n > m.N) return pon(pre, et(n));
    if (bit >= W) {                      // más fino que el bloque: se queda con el primer dato que haya
      const pila = [n]; while (pila.length) { const x = pila.pop(); if (x > m.N) return pon(pre, et(x)); if (x < m.N) pila.push(m.hijo(x, 1), m.hijo(x, 0)); }
      return pon(pre, "");
    }
    baja(m.hijo(n, 0), bit + 1, pre); baja(m.hijo(n, 1), bit + 1, pre + 2 ** (W - 1 - bit));
  };
  let raiz = 0;
  if (familia === 4 && m.meta.ip_version === 6) for (let i = 0; i < 96 && raiz < m.N; i++) raiz = m.hijo(raiz, 0);
  if (familia === 6) {
    if (m.meta.ip_version !== 6) return { S: [0], L: [""] };
    let n = 0; for (const d of [0, 0, 1]) n = m.hijo(n, d);      // 2000::/3, lo único público
    pon(0, ""); baja(n, 3, 2 ** 45);
  } else baja(raiz, 0, 0);
  return { S, L, fecha: new Date(m.meta.build_epoch * 1000).toISOString().slice(0, 10) };
}

/* ---------- lugares ---------- */
const ESTADOS = { "Mexico City": "Ciudad de México", "México": "Estado de México", "Mexico": "Estado de México" };
/* GeoNames numera los estados en el orden del INEGI. */
const CLAVES = ["Aguascalientes", "Baja California", "Baja California Sur", "Campeche", "Chiapas", "Chihuahua", "Coahuila", "Colima", "Ciudad de México", "Durango", "Guanajuato", "Guerrero", "Hidalgo", "Jalisco", "Estado de México", "Michoacán",
  "Morelos", "Nayarit", "Nuevo León", "Oaxaca", "Puebla", "Querétaro", "Quintana Roo", "San Luis Potosí", "Sinaloa", "Sonora", "Tabasco", "Tamaulipas", "Tlaxcala", "Veracruz", "Yucatán", "Zacatecas"];
/* Como le dice la gente, no el nombre oficial. */
const APODOS = { "Santiago de Querétaro": "Querétaro", "Santa María Chimalhuacán": "Chimalhuacán", "Tuxtla": "Tuxtla Gutiérrez", "Victoria de Durango": "Durango", "Ciudad López Mateos": "Atizapán", "Juárez": "Ciudad Juárez", "Ciudad Lázaro Cárdenas": "Lázaro Cárdenas",
  "Ciudad Apodaca": "Apodaca", "Ciudad General Escobedo": "Escobedo", "Ciudad Nezahualcoyotl": "Nezahualcóyotl", "Zacapú": "Zacapu", "Jiquílpan de Juárez": "Jiquilpan", "San Miguel de Cozumel": "Cozumel", "Los Reyes de Salgado": "Los Reyes", "San Pedro Garza García": "San Pedro" };
const COLA = / de (Juárez|Soto|los Aldama|Morelos|Enríquez|Hidalgo|Ocampo|Ruiz|Codallos|Núñez|Verduzco|Ramos|la Independencia|Zaragoza|Guerrero|los Bravo|Galeana|Arista|Degollado|Alatorre|Rodríguez|Mier|Allende|Camargo|Herrera|Porfirio Díaz|Carranza|Obregón)$/;
const sin = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const limpia = c => String(c || "").replace(/\s*[(\[].*$/, "").replace(/\s+City$/, "").replace(/\d+$/, "").trim();
const bonito = n => APODOS[n] || (/^(Dolores Hidalgo|San Miguel de Allende)/.test(n) ? n : n.replace(/^Her[oó]ica (Ciudad de )?/, "").replace(/^Ciudad de /, "").replace(COLA, "")).replace(/ (Cuna de la|de Alzate|de Fabela|de Mora|de Villada|de Mirafuentes|de Mariano Escobedo|de Felipe Villanueva|de Figueroa|de Alarcón|de Navarro|de Zúñiga|de Gordiano|de Espinosa).*$/, "");
/* Fraccionamientos grandes que GeoNames lista como ciudad: se usa la ciudad de junto. */
const FRACC = /^(Fraccionamiento|Colonia|Centro (Familiar|Habitacional)|Jardines|Hacienda|Villas? del|Terrazas|Pórticos|Parques?|Mitras|Las Pintas|Rodolfo S)|[(]|Sección|Siglo XXI/i;
const REALES = {};
createRequire(import.meta.url)(path.resolve(GEONAMES)).forEach(c => {
  if (c.country !== "MX" || c.population < 15000 || FRACC.test(c.name)) return;
  const e = CLAVES[+c.adminCode - 1]; if (!e) return;
  (REALES[e] ||= []).push({ n: bonito(c.name), hab: c.population, lat: c.loc.coordinates[1], lon: c.loc.coordinates[0], llave: [sin(c.name), sin(bonito(c.name))] });
});
const km = (a, b, c, d) => Math.hypot((a - c) * 111, (b - d) * 111 * Math.cos(a * Math.PI / 180));
const PUNTOS = { "MX|Ciudad de México|": [19.41, -99.15] };   // dónde va cada ciudad en el mapa del Lab
function lugar(d) {
  const p = d.country?.iso_code || "";
  if (p !== "MX") return p;
  const crudo = d.subdivisions?.[0]?.names?.en || "", est = ESTADOS[crudo] || crudo, nom = limpia(d.city?.names?.en), lat = d.location?.latitude, lon = d.location?.longitude;
  /* La alcaldía exacta no es confiable por IP: en la capital sólo se dice Ciudad de México. */
  if (est === "Ciudad de México" || !lat || !lon) return "MX|" + est + "|";
  const cerca = (REALES[est] || []).map(c => ({ c, k: km(lat, lon, c.lat, c.lon) })).sort((a, b) => a.k - b.k);
  const x = cerca.find(o => o.k < 40 && (o.c.llave.includes(sin(nom)) || o.c.llave.includes(sin(bonito(nom))))) || cerca.find(o => o.k < 12 && o.c.hab >= 50000) || cerca.find(o => o.k < 4);
  if (!x) return "MX|" + est + "|";
  const l = "MX|" + est + "|" + x.c.n; PUNTOS[l] = [x.c.lat, x.c.lon];
  return l;
}
const v4 = rangos(CIUDAD, 4, lugar), v6 = rangos(CIUDAD, 6, lugar);
/* Fuera de México sólo importa el país, y los cachitos de menos de 1,024 direcciones se pegan al bloque de junto. */
const alisa = (r, min) => {
  const S = [], L = [];
  for (let i = 0; i < r.S.length; i++) {
    const largo = (r.S[i + 1] ?? Infinity) - r.S[i], l = r.L[i];
    if (L.length && largo < min && !l.startsWith("MX") && !L[L.length - 1].startsWith("MX")) continue;
    if (!L.length || L[L.length - 1] !== l) { S.push(r.S[i]); L.push(l); }
  }
  return { S, L };
};
const c4 = alisa(v4, 4), c6 = alisa(v6, 256);

/* ---------- centros de datos ---------- */
/* Nubes y hospedajes. No van Cloudflare, Akamai ni Fastly: por ahí sale gente real (Relay privado de Apple, WARP). */
const NUBES = new Set([16509, 14618, 8987, 396982, 8075, 14061, 16276, 24940, 213230, 212317, 63949, 31898, 20473, 45102, 37963, 134963, 132203,
  45090, 51167, 40021, 141995, 12876, 60781, 28753, 30633, 36351, 136907, 55990, 396986, 138699, 9009, 60068, 212238, 53667, 62567, 29802, 19871, 26496, 46606, 32475]);
const nube = d => NUBES.has(d.autonomous_system_number) ? "1" : "";
const en = (r, x) => { let a = 0, z = r.S.length - 1; while (a < z) { const m = (a + z + 1) >> 1; if (r.S[m] <= x) a = m; else z = m - 1; } return r.L[a]; };
function coincide(fam) {
  const A = rangos(ASN_A, fam, nube), B = rangos(ASN_B, fam, nube), cortes = [...new Set([...A.S, ...B.S])].sort((x, y) => x - y), S = [], L = [];
  cortes.forEach(s => { const l = en(A, s) && en(B, s) ? "1" : ""; if (!L.length || L[L.length - 1] !== l) { S.push(s); L.push(l); } });
  return { S, L };
}
const d4 = coincide(4), d6 = coincide(6);

/* ---------- a comprimir ---------- */
const tabla = [""], idx = new Map([["", 0]]);
const num = l => { let n = idx.get(l); if (n === undefined) { idx.set(l, n = tabla.length); tabla.push(l); } return n; };
const partes = [];
const varint = (o, n) => { while (n >= 128) { o.push(n % 128 + 128); n = Math.floor(n / 128); } o.push(n); };
for (const [r, conValor] of [[c4, 1], [c6, 1], [d4, 0], [d6, 0]]) {
  const o = []; let ant = 0; varint(o, r.S.length);
  r.S.forEach((s, i) => { varint(o, s - ant); ant = s; if (conValor) varint(o, num(r.L[i])); else if (i === 0) o.push(r.L[0] ? 1 : 0); });
  partes.push(Buffer.from(o));
}
const cab = Buffer.from(JSON.stringify({ fecha: v4.fecha, tabla, largos: partes.map(p => p.length) }), "utf8");
const largo = Buffer.alloc(4); largo.writeUInt32BE(cab.length);
const gz = zlib.gzipSync(Buffer.concat([largo, cab, ...partes]), { level: 9 });
fs.writeFileSync(new URL("./lugares.ts", import.meta.url),
  "// Lo arma hacer-lugares.mjs; no se edita a mano. Base de DB-IP (https://db-ip.com), CC BY 4.0, del " + v4.fecha + ".\n" +
  "export const LUGARES_GZ = \"" + gz.toString("base64") + "\";\n");
/* El mapa del Lab necesita saber dónde poner cada ciudad: sale de la misma base, para que siempre coincidan. */
const ciudades = tabla.filter(t => /^MX\|.*\|.+/.test(t) || t === "MX|Ciudad de México|").filter(t => PUNTOS[t]).sort()
  .map(t => t.slice(3) + ":" + PUNTOS[t].map(n => n.toFixed(2)).join(",")).join(";");
fs.writeFileSync(new URL("../../../public/lab-ciudades.js", import.meta.url), "/* Lo arma supabase/functions/visita/hacer-lugares.mjs. Base de DB-IP (https://db-ip.com), CC BY 4.0, del " + v4.fecha + "; nombres de GeoNames, CC BY 4.0. */\nwindow.NUVOOR_CIUDADES=" + JSON.stringify(ciudades) + ";\n");
console.log({ fecha: v4.fecha, lugares: tabla.length, ciudadesMX: tabla.filter(t => /^MX\|.*\|.+/.test(t)).length, v4: c4.S.length, v6: c6.S.length, nubes4: d4.S.length, nubes6: d6.S.length, KB: Math.round(gz.length / 1024) });
if (process.env.VER) console.log(tabla.filter(t => t.startsWith("MX")).join("\n"));
