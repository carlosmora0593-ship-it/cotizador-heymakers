/* Sirve public/ con un Supabase de mentira para ver los mockups en un navegador (no toca nada real).
   import { sirve } from './nuvoor-crm-mockups-servidor.mjs'; const s = await sirve(w); s.url */
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { F, K } from './nuvoor-crm-mockups-mundo.mjs';
const RAIZ = new URL('../public/', import.meta.url).pathname, MIME = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', json: 'application/json', svg: 'image/svg+xml' };
export async function sirve(w, { sesion = '' } = {}) {
  let base = ''; const pone = (t) => t.replaceAll('https://sb.invalid', base + '/sb');
  const srv = http.createServer(async (q, r) => {
    try {
      const u = new URL(q.url, 'http://x'), trozos = []; for await (const c of q) trozos.push(c); const cuerpo = Buffer.concat(trozos), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
      if (q.method === 'OPTIONS') { r.writeHead(200, cors); return r.end(); }
      if (u.pathname === '/config.js') { r.writeHead(200, { 'content-type': MIME.js }); return r.end(`window.CONFIG={SUPABASE_URL:${JSON.stringify(base + '/sb')},SUPABASE_ANON_KEY:"anon"};`); }
      if (u.pathname.startsWith('/sb/storage/v1/object/sign/nuvoor-ia/')) { const b = w.storage.get(decodeURIComponent(u.pathname.split('/nuvoor-ia/')[1])); r.writeHead(b ? 200 : 404, { ...cors, 'content-type': b && b[0] === 0x89 ? 'image/png' : 'image/jpeg' }); return r.end(b ? Buffer.from(b) : ''); }
      const llave = (q.headers.authorization || '').replace('Bearer ', '');
      if (u.pathname.startsWith('/sb/functions/v1/')) { const x = await (u.pathname.endsWith('nuvoor-mockup') ? K : F).atiende(new Request('https://sb.invalid' + u.pathname.slice(3), { method: q.method, headers: { 'content-type': 'application/json', ...(llave ? { authorization: 'Bearer ' + llave } : {}) }, body: cuerpo })); const t = Buffer.from(await x.arrayBuffer()); r.writeHead(x.status, { ...cors, 'content-type': x.headers.get('content-type') || 'application/json' }); return r.end(/json/.test(x.headers.get('content-type')) ? pone(t.toString()) : t); }
      if (u.pathname.startsWith('/sb/rest/v1/rpc/')) { const x = await w.postgrest(u.pathname.split('/').pop(), JSON.parse(cuerpo.toString() || '{}'), llave && llave !== 'anon' ? llave : 'anon'); r.writeHead(x.status, { ...cors, 'content-type': 'application/json' }); return r.end(JSON.stringify(x.body)); }
      let p = path.join(RAIZ, decodeURIComponent(u.pathname)); if (!p.startsWith(RAIZ)) { r.writeHead(403); return r.end(); } if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!fs.existsSync(p)) { r.writeHead(404); return r.end(); }
      r.writeHead(200, { 'content-type': MIME[p.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(p));
    } catch (e) { r.writeHead(500); r.end(String(e.message)); }
  });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok)); base = 'http://127.0.0.1:' + srv.address().port; return { url: base, cierra: () => srv.close() };
}
