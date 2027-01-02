/* Un Supabase y un Meta de mentira para probar los mockups (SQL 180) de punta a punta: la base es Postgres real (PGlite),
   y corren las dos funciones de verdad, nuvoor-ia y nuvoor-mockup, hablándose entre ellas. Datos inventados. */
import fs from 'node:fs'; import crypto from 'node:crypto'; import zlib from 'node:zlib';
const { PGlite } = await import(process.env.PGLITE_MODULE || '../tmp/stripe/qa/package/dist/index.js');
export const ENV = { SUPABASE_URL: 'https://sb.invalid', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'servicio', META_APP_ID: '111', META_APP_SECRET: 'secreto-app',
  META_VERIFY_TOKEN: 'verifica', NUVOOR_IA_LLAVE: 'una-llave-de-prueba-de-32-letras-o-mas!!', WHATSAPP_TOKEN: 'EAAprueba' };
globalThis.__NUVOOR_IA_ENV = ENV;
export const F = await import('../supabase/functions/nuvoor-ia/index.ts');
export const K = await import('../supabase/functions/nuvoor-mockup/index.ts');
export const I = await import('../supabase/functions/nuvoor-mockup/imagenes.js');
export const M = globalThis.NuvoorMotor;

export async function mundo({ con180 = true, liga } = {}) {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role;
create schema auth; create table auth.users(id uuid primary key default gen_random_uuid(), email text);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth, public to anon, authenticated, service_role;
grant execute on all functions in schema auth to anon, authenticated, service_role;
create table staff(id uuid primary key, rol text);
create function es_staff() returns boolean language sql stable security definer as $$select exists(select 1 from staff where id=auth.uid())$$;
create function es_super() returns boolean language sql stable security definer as $$select exists(select 1 from staff where id=auth.uid() and rol='dueno')$$;`);
  for (const f of ['75-nexus-producto', '76-nuvoor-ia-canales', '77-nuvoor-ia-numeros', '78-nuvoor-ia-equipo', '79-nuvoor-ia-horarios', '81-nuvoor-ia-personalidad', '82-nuvoor-ia-embudo', '83-nuvoor-ia-archivos',
    '84-nuvoor-ia-pedidos', '88-nuvoor-ia-catalogo-citas', '95-nuvoor-crm-ventas', ...(con180 ? ['180-nuvoor-crm-mockups'] : [])]) await db.exec(fs.readFileSync(new URL('../sql/' + f + '.sql', import.meta.url), 'utf8'));
  const uno = async (q, p) => { await db.exec('reset role'); return (await db.query(q, p)).rows[0]; };
  const usuario = async (e) => (await uno('insert into auth.users(email) values($1) returning id', [e])).id;
  const ana = await usuario('ana@taller.invalid'), jorge = await usuario('jorge@taller.invalid'), otra = await usuario('otra@otro.invalid');
  await db.query("insert into nexus_acceso(correo) values('ana@taller.invalid'),('jorge@taller.invalid'),('otra@otro.invalid')");
  let cola = Promise.resolve();
  const postgrest = (nombre, args, token) => { const p = cola.then(async () => {
    await db.exec('reset role'); await db.exec('reset request.jwt.claim.sub');
    if (token === 'servicio') await db.exec('set role service_role'); else if (token === 'anon') await db.exec('set role anon'); else { await db.exec(`set request.jwt.claim.sub='${token}'`); await db.exec('set role authenticated'); }
    const ks = Object.keys(args || {}), vals = ks.map((k) => (args[k] !== null && typeof args[k] === 'object' ? JSON.stringify(args[k]) : args[k]));
    try { return { status: 200, body: (await db.query(`select public.${nombre}(${ks.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as r`, vals)).rows[0].r }; }
    catch (e) { return { status: 400, body: { message: e.message, code: /permission denied/.test(e.message) ? '42501' : /does not exist/.test(e.message) ? 'PGRST202' : 'P0001' } }; }
    finally { await db.exec('reset role'); } }); cola = p.catch(() => {}); return p; };
  const w = { db, uno, ana, jorge, otra, postgrest, storage: new Map(), enviados: [], media: new Map(), metaFalla: null, fallaMockup: 0, llamadas: [] };
  const resp = (status, body, tipo = 'application/json') => new Response(body instanceof Uint8Array ? body : JSON.stringify(body), { status, headers: { 'Content-Type': tipo } });
  const red = globalThis.__redDeVerdad || (globalThis.__redDeVerdad = globalThis.fetch); let n = 0;
  globalThis.fetch = async (url, o = {}) => {
    const u = new URL(String(url)), h = new Headers(o.headers || {}), auth = (h.get('authorization') || '').replace('Bearer ', '');
    if (u.host === 'sb.invalid') {
      if (u.pathname.startsWith('/rest/v1/rpc/')) { const r = await postgrest(u.pathname.split('/').pop(), JSON.parse(o.body || '{}'), auth); return resp(r.status, r.body); }
      if (u.pathname === '/auth/v1/user') return resp(200, { id: auth });
      if (u.pathname.startsWith('/functions/v1/')) { const q = u.pathname.split('/').pop(), cuerpo = String(o.body); w.llamadas.push([q, cuerpo.slice(0, 200)]);
        if (q === 'nuvoor-mockup' && /"pinta"/.test(cuerpo) && w.fallaMockup-- > 0) return resp(546, { message: 'CPU' });
        return (q === 'nuvoor-mockup' ? K : F).atiende(new Request(url, { method: o.method, headers: o.headers, body: o.body })); }
      const p = decodeURIComponent(u.pathname);
      if (p.startsWith('/storage/v1/object/sign/')) { if (o.method === 'POST') { const r = p.split('/sign/')[1]; if (!w.storage.has(r.replace('nuvoor-ia/', ''))) return resp(400, { error: 'not found' }); return resp(200, { signedURL: '/object/sign/' + r + '?token=firmado' }); } }
      if (p === '/storage/v1/object/nuvoor-ia' && o.method === 'DELETE') { for (const r of JSON.parse(o.body).prefixes) w.storage.delete(r); return resp(200, []); }
      if (p.startsWith('/storage/v1/object/nuvoor-ia/')) { const r = p.split('/nuvoor-ia/')[1]; if (auth !== 'servicio') return resp(403, {}); if (o.method === 'POST') { w.storage.set(r, new Uint8Array(o.body)); return resp(200, {}); } return w.storage.has(r) ? resp(200, w.storage.get(r), 'image/jpeg') : resp(404, {}); }
    }
    if (u.host === 'graph.facebook.com') {
      const ruta = u.pathname.replace(/^\/v\d+\.\d\//, '');
      if (/messages$/.test(ruta)) { const body = JSON.parse(o.body); w.enviados.push(body); if (w.metaFalla) { const e = w.metaFalla(body); if (e) return resp(400, { error: e }); } n++; return resp(200, ruta.startsWith('me/') ? { recipient_id: body.recipient.id, message_id: 'm_' + n } : { messages: [{ id: 'wamid.out' + n }] }); }
      if (/^\d+$/.test(ruta) && w.media.has(ruta)) return resp(200, { url: 'https://lookaside.fbsbx.com/whatsapp/' + ruta, mime_type: 'image/jpeg', file_size: w.media.get(ruta).length });
      if (/^\d+$/.test(ruta)) return resp(200, { name: 'Laura' });
    }
    if (u.host === 'lookaside.fbsbx.com') { const b = w.media.get(u.pathname.split('/').pop()); return b ? resp(200, b, 'image/jpeg') : resp(404, {}); }
    if (/^(127\.0\.0\.1|localhost)$/.test(u.hostname)) return red(url, o);
    throw new Error('fetch inesperado ' + url);
  };
  const firma = (c) => 'sha256=' + crypto.createHmac('sha256', ENV.META_APP_SECRET).update(c).digest('hex');
  const aviso = (d) => { const c = JSON.stringify(d); return F.atiende(new Request('https://sb.invalid/functions/v1/nuvoor-ia', { method: 'POST', headers: { 'x-hub-signature-256': firma(c) }, body: c })); };
  let k = 0;
  // Un mensaje del cliente, como lo manda Meta. foto = bytes; documento = true lo manda como archivo.
  w.llega = (red2, de, texto = '', foto = null, documento = false) => { k++; const idm = String(900000 + k); if (foto) w.media.set(idm, foto); const mime = foto && foto[0] === 0x89 ? 'image/png' : 'image/jpeg';
    if (red2 === 'whatsapp') return aviso({ object: 'whatsapp_business_account', entry: [{ id: '9', changes: [{ field: 'messages', value: { metadata: { phone_number_id: '700800900' }, contacts: [{ profile: { name: 'Laura' }, wa_id: de }],
      messages: [{ from: de, id: 'wamid.in' + k, timestamp: '1798800000', ...(foto ? documento ? { type: 'document', document: { id: idm, mime_type: mime, filename: 'logo.png', ...(texto ? { caption: texto } : {}) } } : { type: 'image', image: { id: idm, mime_type: mime, ...(texto ? { caption: texto } : {}) } } : { type: 'text', text: { body: texto } }) }] } }] }] });
    const ev = { sender: { id: de }, recipient: { id: red2 === 'instagram' ? '1784000' : '5550001' }, timestamp: 1798800000000 + k, message: { mid: 'mid.' + k, ...(foto ? { attachments: [{ type: 'image', payload: { url: 'https://lookaside.fbsbx.com/x/' + idm } }] } : { text: texto }) } };
    return aviso({ object: red2 === 'instagram' ? 'instagram' : 'page', entry: [{ id: red2 === 'instagram' ? '1784000' : '5550001', messaging: [ev] }] }); };
  const llama = (X) => async (token, d) => { const r = await X.atiende(new Request('https://sb.invalid/functions/v1/x', { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(d) })); return { status: r.status, ...(await r.json().catch(() => ({}))) }; };
  w.app = llama(F); w.mockup = llama(K);
  w.como = async (token, f, a) => { const r = await postgrest(f, a, token); if (r.status !== 200) throw new Error(r.body.message); return r.body; };
  // Negocio, catálogo y los tres canales
  w.neg = (await w.como(ana, 'nexus_crea_negocio', { p_nombre: 'Taller Lumen', p_giro: 'imprenta', p_mi_nombre: 'Ana' })).id;
  await db.exec('reset role'); await db.query('delete from nexus_base where negocio_id=$1', [w.neg]); await db.query("insert into nexus_miembros(negocio_id, usuario_id, rol, nombre) values($1,$2,'equipo','Jorge')", [w.neg, jorge]);
  const pieza = async (tipo, titulo, precio) => (await uno('insert into nexus_base(negocio_id,tipo,titulo,precio) values($1,$2,$3,$4) returning id', [w.neg, tipo, titulo, precio])).id;
  w.piezas = { negra: await pieza('producto', 'Playera negra estampada', 220), sudadera: await pieza('producto', 'Sudadera gris estampada', 420), propia: await pieza('servicio', 'Estampado en tu prenda', 95) };
  for (const [r, c] of [['whatsapp', '700800900'], ['messenger', '5550001'], ['instagram', '1784000']]) await db.query("insert into nexus_canales(negocio_id, red, cuenta, nombre, estado, prueba) values($1,$2,$3,'Canal','activo',true)", [w.neg, r, c]);
  w.platica = (de) => uno('select * from nexus_platicas where contacto=$1', [de]);
  w.mensajes = async (de) => { await db.exec('reset role'); return (await db.query('select m.* from nexus_mensajes m join nexus_platicas p on p.id=m.platica_id where p.contacto=$1 order by m.creado', [de])).rows; };
  w.espera = async () => { for (let i = 0; i < 40; i++) await new Promise((r) => setTimeout(r, 1)); };
  return w;
}

/* ---------- imágenes de prueba, dibujadas aquí ---------- */
export function png(im) { // RGBA de 8 bits
  const t = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; }), crc = (b) => { let c = ~0; for (const x of b) c = t[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
  const ch = (n, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(n, 4, 'latin1'); Buffer.from(d).copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + d.length)), 8 + d.length); return b; };
  const h = Buffer.alloc(13); h.writeUInt32BE(im.width, 0); h.writeUInt32BE(im.height, 4); h[8] = 8; h[9] = 6; const f = Buffer.alloc((im.width * 4 + 1) * im.height); for (let y = 0; y < im.height; y++) Buffer.from(im.data.buffer, im.data.byteOffset + y * im.width * 4, im.width * 4).copy(f, y * (im.width * 4 + 1) + 1);
  return new Uint8Array(Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ch('IHDR', h), ch('IDAT', zlib.deflateSync(f)), ch('IEND', Buffer.alloc(0))]));
}
export function logo(fondo = null, w = 600, h = 400) { // un círculo y dos barras, con o sin fondo
  const im = M.nueva(w, h), d = im.data; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, c = Math.hypot(x - w * .3, y - h * .5) < h * .32, b = x > w * .55 && x < w * .92 && ((y > h * .3 && y < h * .42) || (y > h * .58 && y < h * .7)), p = c ? [226, 74, 51] : b ? [30, 92, 200] : fondo; if (p) { d[i] = p[0]; d[i + 1] = p[1]; d[i + 2] = p[2]; d[i + 3] = 255; } } return im;
}
export function playera(tela = [232, 232, 228], piso = [70, 92, 110], w = 760, h = 900) { // silueta con pliegues y grano, sobre un piso
  const im = M.nueva(w, h), d = im.data; let s = 7; const az = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = x / w, v = y / h, cu = u > .28 && u < .72 && v > .16 && v < .9, ma = v > .16 && v < .42 && u > .1 + (v - .16) * .25 && u < .9 - (v - .16) * .25 && v - .16 < .3, cuello = Math.hypot((u - .5) / .1, (v - .155) / .05) < 1, t = (cu || ma) && !cuello, k = t ? 1 - .1 * Math.sin(u * 21 + v * 9) * Math.sin(v * 5) + (az() - .5) * .05 : 1 + (az() - .5) * .16, p = t ? tela : piso, i = (y * w + x) * 4; d[i] = p[0] * k; d[i + 1] = p[1] * k; d[i + 2] = p[2] * k; d[i + 3] = 255; } return im;
}
export const jpg = (im, q = 88) => new Uint8Array(I.aJPEG(im, q));
// Conecta la foto del negocio como lo hace la página: se crea la prenda y se sube la foto.
export async function prendaDelNegocio(w, nombre, base, foto, extra = {}) {
  const r = await w.como(w.ana, 'nexus_mockup_guarda_prenda', { p_negocio: w.neg, p_id: null, p: { nombre, base_id: base, ...extra } });
  const s = await w.mockup(w.ana, { accion: 'sube_foto', prenda: r.id, foto: 'data:image/jpeg;base64,' + Buffer.from(foto).toString('base64'), medidas: M.medidas(M.analiza(await I.lee(foto), { max: 720 })) }); if (!s.ok) throw new Error(s.error); return r.id;
}
