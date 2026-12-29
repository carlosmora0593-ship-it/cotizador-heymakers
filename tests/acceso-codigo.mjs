/* Entrar con el código del correo (acceso.html) acepta códigos de 6 y de 8. Uso: PLAYWRIGHT_MODULE=… node tests/acceso-codigo.mjs [captura.png] */
import assert from 'node:assert/strict';import fs from 'node:fs';import http from 'node:http';import path from 'node:path';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'../tmp/categorias/playwright/package/index.mjs');
const T={html:'text/html; charset=utf-8',js:'text/javascript',css:'text/css',json:'application/json',png:'image/png',svg:'image/svg+xml',woff2:'font/woff2'};
const srv=http.createServer((q,s)=>{const f=path.join('public',decodeURIComponent(q.url.split('?')[0]));if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){s.statusCode=404;return s.end();}s.setHeader('content-type',T[f.split('.').pop()]||'application/octet-stream');s.end(fs.readFileSync(f));});await new Promise(r=>srv.listen(0,'127.0.0.1',r));
const U='http://127.0.0.1:'+srv.address().port,b=await chromium.launch({headless:true});
const LIB=`window.__v=[];window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:null}}),getUser:async()=>({data:{user:null}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signInWithOtp:async()=>({error:null}),verifyOtp:async o=>{window.__v.push(o.token);return {data:null,error:{message:'no'}};},signOut:async()=>({})},rpc:async()=>({data:null,error:{code:'PGRST202'}}),from:()=>({select(){return this},eq(){return this},maybeSingle:async()=>({data:null})}),functions:{invoke:async()=>({})}})};`;
for(const cod of ['123456','12345678','1234 5678']){
  const p=await b.newPage({viewport:{width:390,height:844}}),er=[];p.on('pageerror',e=>er.push(e.message));
  await p.route('**/*',r=>{const u=r.request().url();return /supabase/.test(u)&&!u.startsWith(U)?r.fulfill({contentType:'text/javascript',body:LIB}):u.startsWith(U)||/^(data|blob):/.test(u)?r.continue():r.abort();});
  await p.goto(U+'/acceso.html');await p.waitForFunction(()=>!!window.supabase);await p.waitForTimeout(2500);
  await p.evaluate(()=>document.querySelector('#useEmailCode').click());await p.fill('#codeEmail','duena@ejemplo.test');await p.evaluate(()=>document.querySelector('#emailCodeForm').requestSubmit());
  await p.waitForFunction(()=>!document.querySelector('#emailCodeField').hidden);assert.ok(!/6 (n|d)/.test(await p.locator('#emailCodeForm').innerText()),'no dice cuántos son');
  await p.fill('#emailCode','12345');await p.evaluate(()=>document.querySelector('#emailCodeForm').requestSubmit());assert.equal(await p.evaluate(()=>window.__v.length),0,'con cinco no se manda');
  await p.fill('#emailCode',cod);if(process.argv[2]&&cod==='12345678')await p.screenshot({path:process.argv[2]});await p.evaluate(()=>document.querySelector('#emailCodeForm').requestSubmit());await p.waitForFunction(()=>window.__v.length===1);
  assert.equal(await p.evaluate(()=>window.__v[0]),cod.replace(/\D/g,''),'llega completo');assert.deepEqual(er,[]);console.log('ok código',cod);await p.close();
}
await b.close();srv.close();
