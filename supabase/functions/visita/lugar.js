/* Busca el lugar de una dirección IP en la base que va dentro de la función
   (lugares.ts). La IP sólo se usa aquí, en memoria: no se guarda ni sale. */

async function infla(b64) {
  const crudo = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const flujo = new Blob([crudo]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(flujo).arrayBuffer());
}

export async function abreLugares(b64) {
  const b = await infla(b64), largo = new DataView(b.buffer).getUint32(0);
  const cab = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + largo)));
  let ini = 4 + largo;
  const [c4, c6, d4, d6] = cab.largos.map((n, k) => {
    const p = b.subarray(ini, ini + n); ini += n;
    let o = 0;
    const v = () => { let x = 0, m = 1, y; do { y = p[o++]; x += (y & 127) * m; m *= 128; } while (y & 128); return x; };
    const cuantos = v(), S = new Float64Array(cuantos), L = k < 2 ? new Uint16Array(cuantos) : null;
    let ant = 0, primero = 0;
    for (let i = 0; i < cuantos; i++) { S[i] = ant += v(); if (L) L[i] = v(); else if (i === 0) primero = p[o++]; }
    return { S, L, primero };
  });
  const donde = (S, x) => { let a = 0, z = S.length - 1; if (z < 0 || x < S[0]) return -1; while (a < z) { const m = (a + z + 1) >> 1; if (S[m] <= x) a = m; else z = m - 1; } return a; };
  return {
    fecha: cab.fecha,
    busca(ip) {
      const n = numero(ip); if (!n) return null;
      const c = n.v === 4 ? c4 : c6, d = n.v === 4 ? d4 : d6;
      const i = donde(c.S, n.x), j = donde(d.S, n.x);
      const [pais, region, ciudad] = (i < 0 ? "" : cab.tabla[c.L[i]] || "").split("|");
      return { pais: pais || "", region: region || "", ciudad: ciudad || "", nube: j >= 0 && (j % 2 === 0 ? d.primero === 1 : d.primero === 0) };
    },
  };
}

/* IPv4 a bloque /24, IPv6 a bloque /48. Regresa null si no es una dirección pública. */
export function numero(ip) {
  let t = String(ip || "").trim().toLowerCase().replace(/^\[|\]$/g, "").replace(/%.*$/, "");
  const m = t.match(/^(?:::ffff:)?(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (m) {
    const [a, b, c, d] = m.slice(1).map(Number);
    if ([a, b, c, d].some((x) => x > 255) || a === 0 || a === 10 || a === 127 || a >= 224 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b < 32) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b < 128)) return null;
    return { v: 4, x: a * 65536 + b * 256 + c };
  }
  if (!/^[0-9a-f:]+$/.test(t) || !t.includes(":")) return null;
  const [izq, der, sobra] = t.split("::"); if (sobra !== undefined) return null;
  const A = izq ? izq.split(":") : [], Z = der ? der.split(":") : [];
  if (der === undefined ? A.length !== 8 : A.length + Z.length > 7) return null;
  const g = [...A, ...Array(8 - A.length - Z.length).fill("0"), ...Z].map((x) => parseInt(x, 16));
  if (g.some((x) => !(x >= 0 && x <= 65535)) || g[0] < 0x2000 || g[0] > 0x3fff) return null;
  return { v: 6, x: g[0] * 2 ** 32 + g[1] * 65536 + g[2] };
}
