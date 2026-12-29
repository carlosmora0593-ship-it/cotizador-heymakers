// Servidor de prueba: página estática + PostgREST real + auth y storage falsos. node srv.mjs PUERTO CARPETA_PUBLIC PUERTO_PGRST
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';
import {jwt,ses} from "./ses.mjs";const [,,PORT,PUB,PR]=process.argv;


const T={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.jpg':'image/jpeg','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};
const cors={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*','access-control-expose-headers':'*'};
const users=()=>JSON.parse(fs.readFileSync(process.env.USERS||'users.json','utf8'));
const S={modo:{}, log:[]}; // modo: {corta:/regex/ , lento}
http.createServer((q,r)=>{let d=[];q.on('data',c=>d.push(c));q.on('end',()=>{const body=Buffer.concat(d),u=new URL(q.url,'http://x');
 const J=(c,o)=>{r.writeHead(c,{...cors,'content-type':'application/json'});r.end(JSON.stringify(o));};
 if(q.method==='OPTIONS'){r.writeHead(204,cors);return r.end();}
 if(u.pathname==='/_modo'){S.modo=JSON.parse(body.toString()||'{}');return J(200,S.modo);} if(u.pathname==='/_log'){const l=S.log;S.log=[];return J(200,l);}
 if(u.pathname.startsWith('/rest/v1')){
  const linea=q.method+' '+decodeURIComponent(q.url)+' '+body.toString().slice(0,300);S.log.push(linea);
  if(S.modo.corta&&new RegExp(S.modo.corta).test(q.method+' '+q.url+(S.modo.cuerpo?body.toString():''))){if(S.modo.codigo)return J(S.modo.codigo,S.modo.error||{message:'falla de prueba'});return q.socket.destroy();}
  const h={...q.headers,host:'127.0.0.1:'+PR};if(!h.authorization||h.authorization==='Bearer '+h.apikey)h.authorization='Bearer '+jwt('','anon');delete h.apikey;
  if(h.authorization.length<40)delete h.authorization;
  const go=()=>{const p=http.request({host:'127.0.0.1',port:PR,method:q.method,path:q.url.replace('/rest/v1',''),headers:h},x=>{const o=[];x.on('data',c=>o.push(c));x.on('end',()=>{const z=Buffer.concat(o);if(S.modo.pierde&&new RegExp(S.modo.pierde).test(q.method+' '+q.url))return q.socket.destroy();if(x.statusCode>=400)S.log.push('  !! '+x.statusCode+' '+z.toString().slice(0,250));const hh={...x.headers,...cors};delete hh['transfer-encoding'];r.writeHead(x.statusCode,hh);r.end(z);});});p.on('error',e=>J(502,{message:String(e)}));p.end(body);};
  return S.modo.lento?setTimeout(go,S.modo.lento):go();
 }
 if(u.pathname.startsWith('/auth/v1/token')){const j=JSON.parse(body.toString()||'{}');const U=users();const x=j.refresh_token?U.find(z=>z.id===j.refresh_token):U.find(z=>z.email===j.email);if(!x)return J(400,{error:'invalid_grant',error_description:'Invalid login credentials'});return J(200,ses(x));}
 if(u.pathname==='/auth/v1/user'){const s=JSON.parse(Buffer.from((q.headers.authorization||'').split('.')[1]||'','base64url').toString()||'{}');const x=users().find(z=>z.id===s.sub);return x?J(200,ses(x).user):J(401,{message:'no'});}
 if(u.pathname==='/auth/v1/logout'){r.writeHead(204,cors);return r.end();} if(u.pathname==='/auth/v1/settings')return J(200,{external:{}});
 if(u.pathname.startsWith('/storage/v1'))return J(200,{Key:'x',signedURL:'/x',data:[]});
 if(u.pathname.startsWith('/functions/v1'))return J(404,{message:'Requested function was not found'});
 if(u.pathname.startsWith('/realtime')){r.writeHead(404);return r.end();}
 let f=path.join(PUB,decodeURIComponent(u.pathname));if(!f.startsWith(PUB)){r.writeHead(403);return r.end();}if(fs.existsSync(f)&&fs.statSync(f).isDirectory())f=path.join(f,'index.html');
 if(u.pathname.endsWith('/config.js')&&!fs.existsSync(f+'x')){r.writeHead(200,{'content-type':'text/javascript'});return r.end('window.CONFIG={SUPABASE_URL:location.origin,SUPABASE_ANON_KEY:"'+jwt('','anon')+'"+"x".repeat(0)};');}
 if(!fs.existsSync(f)){r.writeHead(404);return r.end('no');}
 r.writeHead(200,{'content-type':T[path.extname(f)]||'application/octet-stream','cache-control':'no-store'});r.end(fs.readFileSync(f));
});}).listen(PORT,()=>console.log('listo',PORT));

