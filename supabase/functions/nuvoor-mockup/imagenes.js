/* Nuvoor CRM · leer y escribir imágenes en el servidor, sin librerías nativas.
   Una imagen es { width, height, data } con data en RGBA.
   JPEG: jpeg.js. PNG: aquí mismo (todas las profundidades y el entrelazado). WebP, HEIC y GIF no se leen: los ve una persona. */
import { leeJPEG, escribeJPEG } from "./jpeg.js";

export class NoSeLee extends Error {}
const MAX_PX = 13e6;   // 13 megapixeles: más no cabe en la memoria de la función

export function tipoDe(b) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "png";
  const t = String.fromCharCode(...b.subarray(0, 12));
  if (t.startsWith("RIFF") && t.slice(8) === "WEBP") return "webp";
  if (t.startsWith("GIF8")) return "gif";
  if (t.slice(4, 8) === "ftyp") return "heic";
  return "";
}

// La orientación que guarda el celular: sin esto una foto vertical se vería acostada.
export function orientacion(b) {
  for (let i = 2; i + 4 < b.length && b[i] === 0xff;) {
    const m = b[i + 1], n = (b[i + 2] << 8) | b[i + 3];
    if (m === 0xda) break;
    if (m === 0xe1 && b[i + 4] === 0x45 && b[i + 5] === 0x78) {
      const o = i + 10, v = new DataView(b.buffer, b.byteOffset + o, Math.min(n - 8, b.length - o)), le = v.getUint16(0) === 0x4949;
      try { const d = v.getUint32(4, le), c = v.getUint16(d, le); for (let k = 0; k < c; k++) { const e = d + 2 + k * 12; if (v.getUint16(e, le) === 0x112) { const r = v.getUint16(e + 8, le); return r >= 1 && r <= 8 ? r : 1; } } } catch { return 1; }
      return 1;
    }
    i += 2 + n;
  }
  return 1;
}
export function endereza(im, o) {
  if (o < 2 || o > 8) return im;
  const { width: w, height: h } = im, S = new Uint32Array(im.data.buffer, im.data.byteOffset, w * h), gira = o > 4, W = gira ? h : w, H = gira ? w : h, D = new Uint32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [X, Y] = o === 2 ? [w - 1 - x, y] : o === 3 ? [w - 1 - x, h - 1 - y] : o === 4 ? [x, h - 1 - y] : o === 5 ? [y, x] : o === 6 ? [h - 1 - y, x] : o === 7 ? [h - 1 - y, w - 1 - x] : [y, w - 1 - x];
    D[Y * W + X] = S[y * w + x];
  }
  return { width: W, height: H, data: new Uint8ClampedArray(D.buffer) };
}

async function infla(partes, tope) {
  const ds = new DecompressionStream("deflate"), w = ds.writable.getWriter(), r = ds.readable.getReader();
  const entra = (async () => { for (const p of partes) await w.write(p); await w.close(); })(); entra.catch(() => {});
  const out = new Uint8Array(tope); let n = 0;
  for (;;) { let x; try { x = await r.read(); } catch { break; } if (x.done) break; const c = x.value.subarray(0, tope - n); out.set(c, n); n += c.length; if (n >= tope) { r.cancel().catch(() => {}); break; } }
  if (!n) throw new NoSeLee("El PNG está dañado");
  return out;
}
export async function leePNG(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength); let w = 0, h = 0, bits = 8, col = 6, ent = 0, pal = null, tr = null; const idat = [];
  for (let i = 8; i + 12 <= b.length;) {
    const n = v.getUint32(i), t = String.fromCharCode(b[i + 4], b[i + 5], b[i + 6], b[i + 7]), d = b.subarray(i + 8, i + 8 + n);
    if (t === "IHDR") { w = v.getUint32(i + 8); h = v.getUint32(i + 12); bits = b[i + 16]; col = b[i + 17]; ent = b[i + 20]; if (!w || !h || w * h > MAX_PX) throw new NoSeLee("La imagen es demasiado grande"); }
    else if (t === "PLTE") pal = d; else if (t === "tRNS") tr = d; else if (t === "IDAT") idat.push(d); else if (t === "IEND") break;
    i += 12 + n;
  }
  const can = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[col]; if (!w || !can || !idat.length) throw new NoSeLee("El PNG está dañado");
  const bpp = Math.max(1, can * bits >> 3), pasos = ent ? [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]] : [[0, 0, 1, 1]];
  const med = pasos.map(([x0, y0, dx, dy]) => { const pw = Math.ceil((w - x0) / dx), ph = Math.ceil((h - y0) / dy); return { x0, y0, dx, dy, pw, ph, fila: Math.ceil(pw * can * bits / 8) }; }).filter((p) => p.pw > 0 && p.ph > 0);
  const R = await infla(idat, med.reduce((a, p) => a + (p.fila + 1) * p.ph, 0)), O = new Uint8ClampedArray(w * h * 4); let o = 0;
  const tg = tr && (col === 0 || col === 2) ? Array.from({ length: can }, (_, k) => (tr[k * 2] << 8) | tr[k * 2 + 1]) : null, mx = (1 << Math.min(bits, 8)) - 1;
  for (const p of med) {
    let ant = new Uint8Array(p.fila);
    for (let y = 0; y < p.ph; y++) {
      const f = R[o], L = R.subarray(o + 1, o + 1 + p.fila); o += p.fila + 1;
      if (f === 1) for (let i = bpp; i < L.length; i++) L[i] += L[i - bpp];
      else if (f === 2) for (let i = 0; i < L.length; i++) L[i] += ant[i];
      else if (f === 3) for (let i = 0; i < L.length; i++) L[i] += ((i >= bpp ? L[i - bpp] : 0) + ant[i]) >> 1;
      else if (f === 4) for (let i = 0; i < L.length; i++) { const a = i >= bpp ? L[i - bpp] : 0, c = i >= bpp ? ant[i - bpp] : 0, q = ant[i], pa = Math.abs(q - c), pb = Math.abs(a - c), pc = Math.abs(a + q - 2 * c); L[i] += pa <= pb && pa <= pc ? a : pb <= pc ? q : c; }
      ant = L;
      if (bits === 8 && col === 6 && !ent) { O.set(L, y * w * 4); continue; }
      for (let x = 0; x < p.pw; x++) {
        const d = ((p.y0 + y * p.dy) * w + p.x0 + x * p.dx) * 4, s = (k) => { const i = x * can + k; if (bits === 8) return L[i]; if (bits === 16) return L[i * 2]; const q = i * bits; return (L[q >> 3] >> (8 - bits - (q & 7))) & mx; };
        if (col === 3) { const i = s(0); O[d] = pal[i * 3]; O[d + 1] = pal[i * 3 + 1]; O[d + 2] = pal[i * 3 + 2]; O[d + 3] = tr && i < tr.length ? tr[i] : 255; continue; }
        const e = bits < 8 ? 255 / mx : 1, a = s(0), g = can > 2; O[d] = a * e; O[d + 1] = (g ? s(1) : a) * e; O[d + 2] = (g ? s(2) : a) * e; O[d + 3] = can === 4 ? s(3) : can === 2 ? s(1) * e : 255;
        if (tg && tg.every((z, k) => (bits === 16 ? (L[(x * can + k) * 2] << 8) | L[(x * can + k) * 2 + 1] : s(k)) === z)) O[d + 3] = 0;
      }
    }
  }
  return { width: w, height: h, data: O };
}

export async function lee(b) {
  const t = tipoDe(b);
  if (t === "png") return await leePNG(b);
  if (t !== "jpg") throw new NoSeLee(t === "heic" ? "La foto está en HEIC, el formato del iPhone" : t === "webp" ? "La imagen está en WebP" : t === "gif" ? "La imagen es un GIF" : "Ese archivo no es una foto");
  let im;
  try { im = leeJPEG(b, { useTArray: true, formatAsRGBA: true, tolerantDecoding: true, maxResolutionInMP: MAX_PX / 1e6, maxMemoryUsageInMB: 170 }); }
  catch (e) { throw new NoSeLee(/maxResolution|maxMemory/.test(String(e?.message)) ? "La foto es demasiado grande" : "La foto está dañada"); }
  return endereza({ width: im.width, height: im.height, data: new Uint8ClampedArray(im.data.buffer, im.data.byteOffset, im.data.length) }, orientacion(b));
}
export const aJPEG = (im, calidad = 84) => escribeJPEG({ width: im.width, height: im.height, data: im.data }, calidad).data;
