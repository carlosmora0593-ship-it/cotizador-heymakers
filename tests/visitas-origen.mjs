/* SQL 93 y función «visita»: lugar, persona/robot/IA y qué NO se guarda.
   PGLITE_MODULE apunta a @electric-sql/pglite. Todas las direcciones son de prueba. */
import fs from 'node:fs';import assert from 'node:assert/strict';
import {abreLugares,numero} from '../supabase/functions/visita/lugar.js';import {quien,desdeIA} from '../supabase/functions/visita/quien.js';import {atiende} from '../supabase/functions/visita/atiende.js';
const {PGlite}=await import(process.env.PGLITE_MODULE||'../tmp/stripe/qa/package/dist/index.js');
const lee=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8');
const LUGARES=lee('supabase/functions/visita/lugares.ts').match(/"([A-Za-z0-9+/=]+)"/)[1];

// ---- 1. Direcciones y lugares
for(const x of ['10.0.0.1','127.0.0.1','192.168.1.1','100.70.1.1','::1','fe80::1','hola','','1.2.3','300.1.1.1','2806::1::2'])assert.equal(numero(x),null,x);
assert.deepEqual(numero('::ffff:187.190.0.1'),numero('187.190.0.1'));
let t0=performance.now();const L=await abreLugares(LUGARES);const ms=performance.now()-t0;assert.ok(ms<1500,'abre rápido');
const mx=L.busca('187.190.0.1');assert.equal(mx.pais,'MX');assert.ok(mx.region);assert.equal(mx.nube,false);
assert.equal(L.busca('2806:103e:1::1').pais,'MX');assert.equal(L.busca('8.8.8.8').pais,'US');assert.equal(L.busca('8.8.8.8').ciudad,'','fuera de México sólo país');
assert.equal(L.busca('52.1.1.1').nube,true,'Amazon');assert.equal(L.busca('20.15.240.64').nube,true,'Azure');

// ---- 2. Quién es
const CH='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';
const caso=(ua,tipo,agente,x={})=>{const q=quien({ua,...x});assert.equal(q.tipo,tipo,ua);if(agente)assert.equal(q.agente,agente);};
caso(CH,'navegador');caso('Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/500.0]','navegador');
caso('Mozilla/5.0 (Linux; Android 13; CUBOT NOTE 21) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Mobile Safari/537.36','navegador');
caso('Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.3; +https://openai.com/gptbot)','robot_ia','GPTBot');
caso('Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot','robot_ia','ChatGPT-User');
caso('Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)','robot_ia','ClaudeBot');
caso('Mozilla/5.0 (compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)','robot_ia','PerplexityBot');
caso('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)','robot','Google');caso('WhatsApp/2.23.20.0','robot','Vista previa de WhatsApp');
caso('facebookexternalhit/1.1','robot','Vista previa de Facebook');caso('curl/8.5','robot','Programa');caso('','robot');caso('Mozilla/5.0 (compatible; RaroBot/1.0)','robot','Otro robot');
caso(CH,'dudoso','',{manejado:true});caso(CH,'dudoso','',{nube:true});caso(CH,'robot_ia','Agente de ChatGPT',{firma:'"https://chatgpt.com"',nube:true});
for(const [h,n] of [['chatgpt.com','ChatGPT'],['www.perplexity.ai','Perplexity'],['gemini.google.com','Gemini'],['copilot.microsoft.com','Copilot'],['claude.ai','Claude'],['google.com',''],['nochatgpt.com',''],['',"" ]])assert.equal(desdeIA(h),n,h);

// ---- 3. La función
const mandado=[];let falla=false;
const f=atiende({url:'https://x.supabase.co/',llave:'llave-de-prueba',lugares:LUGARES,pide:async(u,o)=>{mandado.push({u,...JSON.parse(o.body).p});return {ok:!falla,status:falla?404:204};}});
const manda=(c,h={},m='POST')=>f(new Request('https://x.supabase.co/functions/v1/visita',{method:m,headers:{origin:'https://nuvoor.mx','user-agent':CH,'cf-connecting-ip':'187.190.0.1',...h},body:typeof c==='string'?c:JSON.stringify(c)}));
let r=await manda({v:'abc123456789',p:'/?correo=ana@ejemplo.mx',o:'www.google.com',u:'',w:0});assert.equal(r.status,204);assert.equal(r.headers.get('access-control-allow-origin'),'https://nuvoor.mx');
let u=mandado.pop();assert.deepEqual([u.visitante,u.pagina,u.origen,u.pais,u.tipo],['abc123456789','/','google.com','MX','navegador']);
assert.ok(!/187\.190|Mozilla|ejemplo/.test(JSON.stringify(u)),'ni IP, ni navegador, ni datos en la dirección');
await manda({v:'abc123456789',p:'/',o:'',u:'chatgpt.com'});assert.equal(mandado.pop().origen,'chatgpt.com','ChatGPT avisa en la liga');
await manda({v:'abc123456789',p:'/',o:'',u:'ana@ejemplo.mx'});assert.equal(mandado.pop().origen,null);
await manda({v:'abc123456789',p:'/'},{'cf-ipcountry':'ES'});u=mandado.pop();assert.deepEqual([u.pais,u.ciudad],['ES',null],'manda el país de Cloudflare');
await manda({v:'abc123456789',p:'/'},{'cf-connecting-ip':'','x-forwarded-for':'8.8.8.8, 187.190.0.1, 10.0.0.1'});assert.equal(mandado.pop().pais,'MX','no cree la IP inventada');
await manda({v:'abc123456789',p:'/'},{'user-agent':'Mozilla/5.0 (compatible; Googlebot/2.1)'});assert.equal(mandado.pop().visitante,'robot-google');
assert.equal((await manda({v:'abc123456789'},{origin:'https://otro.example'})).status,403);assert.equal(mandado.length,0);
falla=true;assert.equal((await manda({v:'abc123456789',p:'/'})).status,503,'sin SQL 93 avisa para usar el contador de antes');falla=false;mandado.length=0;
assert.equal((await manda('no es json')).status,503);assert.equal((await manda('x'.repeat(2000))).status,413);
const img=ua=>f(new Request('https://x.supabase.co/functions/v1/visita?p=/',{headers:{'user-agent':ua,'x-forwarded-for':'52.1.1.1'}}));
r=await img('Mozilla/5.0 (compatible; ClaudeBot/1.0)');assert.equal(r.headers.get('content-type'),'image/gif');assert.equal(mandado.pop().agente,'ClaudeBot');await img(CH);assert.equal(mandado.length,0);

// ---- 4. La base
const db=new PGlite();
await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table staff(id uuid primary key);create function es_staff() returns boolean language sql stable security definer as $$select exists(select 1 from staff where id=auth.uid())$$;
create table lab_bitacora(quien uuid,que text,antes jsonb,despues jsonb);create table cuentas(id uuid primary key,nombre text);
create function es_miembro(uuid) returns boolean language sql as $$select false$$;create function mi_cuenta() returns uuid language sql as $$select null::uuid$$;
grant usage on schema auth,public to anon,authenticated,service_role;`);
await db.exec(lee('sql/36-altas-y-visitas.sql'));await db.exec(lee('sql/37-tiempo-y-uso.sql'));
await db.query(`select cuenta_visita('vieja123456','/','google.com')`);
const sql=lee('sql/93-visitas-origen.sql');await db.exec(sql);await db.exec(sql);
const uno=async(q,p)=>(await db.query(q,p)).rows[0],reg=p=>db.query(`select registra_visita($1)`,[JSON.stringify(p)]);
await reg({visitante:'nueva1234567',pagina:'/',origen:'chatgpt.com',pais:'MX',region:'Michoacán',ciudad:'Morelia',tipo:'navegador'});
await reg({visitante:'nueva1234567',pagina:'/',pais:'US',tipo:'dudoso'});await reg({visitante:'robot-gptbot',pagina:'/',pais:'US',tipo:'robot_ia',agente:'GPTBot',senal:'nombre'});await reg({visitante:'robot-gptbot',pagina:'/',tipo:'robot_ia'});
await reg({visitante:'raro12345678',pagina:'/',pais:"x'; drop",tipo:'jefe'});await reg({visitante:'corto'});
let v=await uno(`select * from visitas_web where visitante='nueva1234567'`);assert.deepEqual([v.vistas,v.pais,v.ciudad,v.tipo,v.movio],[2,'MX','Morelia','navegador',false],'se queda lo primero que se supo');
v=await uno(`select * from visitas_web where visitante='raro12345678'`);assert.deepEqual([v.pais,v.tipo],[null,null]);assert.equal((await uno(`select count(*)::int n from visitas_web`)).n,4);
await db.exec(`set role anon`);await db.query(`select visita_movio('nueva1234567','/')`);await db.query(`select suma_tiempo_visita('nueva1234567','/',40)`);
await assert.rejects(reg({visitante:'falso1234567',pagina:'/',pais:'MX'}),/permission denied/,'desde fuera no se puede inventar');await assert.rejects(db.query(`select * from v_visitas_dia`),/permission denied/);
await db.query(`select cuenta_visita('respaldo12345','/',null)`);await db.exec(`reset role`);
assert.equal((await uno(`select movio from visitas_web where visitante='nueva1234567'`)).movio,true);
assert.equal((await db.query(`select * from v_visitas_dia`)).rows.length,0,'sin ser del equipo no se ve nada');
await db.exec(`insert into staff values('00000000-0000-0000-0000-000000000001');set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001'`);
v=await uno(`select * from v_visitas_dia`);assert.deepEqual([v.personas,v.vistas,v.segundos,v.robots,v.robots_ia],[4,5,40,0,2]);
assert.ok(!(await db.query(`select origen from v_visitas_origen`)).rows.some(o=>/bot/.test(o.origen)));
const cols=(await db.query(`select column_name c from information_schema.columns where table_name='visitas_web'`)).rows.map(x=>x.c);assert.ok(!cols.some(c=>/ip$|navegador|user_agent/.test(c)));

// ---- 5. El Lab trae el mismo SQL
const lab=lee('public/lab.html'),tag=lab.match(/<script data-sql93>window\.__MIGRACIONES\.push\(([\s\S]*?)\);<\/script>/);
if(tag)assert.equal(JSON.parse(tag[1]).sql.trim(),sql.trim());else if(!process.env.SIN_LAB)assert.fail('falta el SQL 93 en el Lab');
console.log('SQL 93 + función visita: OK · abre la base de lugares en '+Math.round(ms)+' ms');
