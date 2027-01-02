/* Motor de mockups: la copia del servidor y la de la página son iguales; lee PNG y JPG; las medidas guardadas dan lo mismo.
   Correr: node --no-warnings tests/nuvoor-crm-mockups-motor.mjs */
import fs from 'node:fs'; import assert from 'node:assert/strict'; import zlib from 'node:zlib';
const lee = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
assert.equal(lee('supabase/functions/nuvoor-mockup/motor.js'), lee('public/ia/mockup-motor.js'), 'Las dos copias del motor deben ser idénticas: copia la que cambiaste encima de la otra');
await import('../supabase/functions/nuvoor-mockup/motor.js'); const M = globalThis.NuvoorMotor, I = await import('../supabase/functions/nuvoor-mockup/imagenes.js');
// PNG de todos los tipos que usa la gente, hechos a mano
const crcT = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; }), crc = (b) => { let c = ~0; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
const ch = (n, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length); b.write(n, 4, 'latin1'); Buffer.from(d).copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + d.length)), 8 + d.length); return b; };
const haz = (w, h, bits, col, filas, extra = []) => { const H = Buffer.alloc(13); H.writeUInt32BE(w); H.writeUInt32BE(h, 4); H[8] = bits; H[9] = col; return new Uint8Array(Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ch('IHDR', H), ...extra, ch('IDAT', zlib.deflateSync(Buffer.from(filas.flat()))), ch('IEND', Buffer.alloc(0))])); };
const px = async (b) => [...(await I.lee(b)).data];
assert.deepEqual(await px(haz(2, 1, 8, 2, [[0, 10, 20, 30, 40, 50, 60]])), [10, 20, 30, 255, 40, 50, 60, 255]);
assert.deepEqual(await px(haz(2, 2, 8, 6, [[1, 10, 20, 30, 255, 5, 5, 5, 0], [2, 1, 1, 1, 0, 1, 1, 1, 0]])), [10, 20, 30, 255, 15, 25, 35, 255, 11, 21, 31, 255, 16, 26, 36, 255]);
assert.deepEqual(await px(haz(4, 1, 2, 3, [[0, 0b00011011]], [ch('PLTE', [0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255]), ch('tRNS', [0])])), [0, 0, 0, 0, 255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255]);
assert.deepEqual(await px(haz(1, 1, 16, 4, [[0, 128, 0, 64, 0]])), [128, 128, 128, 64]); assert.deepEqual(await px(haz(8, 1, 1, 0, [[0, 0b10000001]])).then((a) => a.filter((_, i) => i % 4 === 0)), [255, 0, 0, 0, 0, 0, 0, 255]);
for (const [b, re] of [[new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]), /no es una foto/], [haz(9000, 9000, 8, 6, [[0]]), /demasiado grande/], [new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3, 4, 5, 6, 7, 8, 9]), /dañada/], [new Uint8Array([0, 0, 0, 24, ...Buffer.from('ftypheic'), 0, 0]), /HEIC/]]) await assert.rejects(I.lee(b), re);
// Foto vertical del celular: la orientación se respeta
const im = M.nueva(40, 24); for (let i = 0; i < im.data.length; i += 4) { im.data[i] = i / 4 % 40 < 8 ? 250 : 10; im.data[i + 3] = 255; } const j = I.aJPEG(im, 95), exif = [0xff, 0xe1, 0, 34, ...Buffer.from('Exif\0\0MM'), 0, 42, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0];
const g = await I.lee(new Uint8Array([0xff, 0xd8, ...exif, ...j.subarray(2)])); assert.deepEqual([g.width, g.height], [24, 40]); assert.ok(g.data[12 * 4] > 200 && g.data[(39 * 24 + 12) * 4] < 60, 'lo de la izquierda queda arriba');
// Cambiar de tamaño no inventa orillas oscuras en lo transparente
const t = M.nueva(4, 4); for (let i = 0; i < 64; i += 4) { const s = i < 32; t.data[i] = s ? 200 : 0; t.data[i + 3] = s ? 255 : 0; } const r = M.escala(t, 2, 1); assert.equal(r.data[0], 200); assert.ok(Math.abs(r.data[3] - 128) < 2);
console.log('Motor y lectura de imágenes: OK');
