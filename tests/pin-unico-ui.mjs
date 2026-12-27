/* Pantalla de bloqueo compartida (public/personal/pin-unico.js) en un navegador de verdad, hablando con el SQL 100 puesto en un Postgres de verdad.
   Uso: PGHOST=… PGPORT=… PGUSER=postgres PLAYWRIGHT_MODULE=… node tests/pin-unico-ui.mjs [carpeta de capturas] */
import assert from 'node:assert/strict';import fs from 'node:fs';import http from 'node:http';import os from 'node:os';import path from 'node:path';
process.env.PIN_DB=process.env.PIN_DB||'pin_unico_pantalla';
const N=await import('./pin-unico/negocios.mjs'),{psql,DB,q,x,rpc,dR,dI,ana,R,I,TR,TI}=N;
psql(DB,['-f','sql/100-pin-unico.sql']);
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'../tmp/categorias/playwright/package/index.mjs');
const CAP=process.argv[2]||'';if(CAP)fs.mkdirSync(CAP,{recursive:true});
let conSql=true;const TIPO={'.js':'text/javascript','.css':'text/css','.png':'image/png','.html':'text/html; charset=utf-8'};
const srv=http.createServer((r,s)=>{
  if(r.url.startsWith('/rpc/')){let b='';r.on('data',d=>b+=d);r.on('end',()=>{const f=r.url.slice(5);let o;
    if(!conSql&&f.startsWith('nuvoor_pin_'))o={data:null,error:{code:'PGRST202',message:'Could not find the function'}};
    else try{o={data:rpc(r.headers['x-quien'],f,JSON.parse(b)),error:null};}catch(e){const t=String(e.stderr||e);o={data:null,error:{code:/acceso|gerencia|checador|vigente|activo/.test(t)?'42501':'P0001',message:(/ERROR:\s+(.*)/.exec(t)||[])[1]||t}};}
    s.setHeader('content-type','application/json');s.end(JSON.stringify(o));});return;}
  const u=new URL(r.url,'http://x').pathname,f=u==='/'?'tests/pin-unico/pagina.html':path.join('public',path.normalize(u));if(!fs.existsSync(f)){s.statusCode=404;return s.end();}s.setHeader('content-type',TIPO[path.extname(f)]||'application/octet-stream');s.end(fs.readFileSync(f));
}).listen(0,'127.0.0.1');await new Promise(k=>srv.once('listening',k));const URL0='http://127.0.0.1:'+srv.address().port+'/';
const opc={args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--no-sandbox'],...(process.env.CHROME?{executablePath:process.env.CHROME}:{})};
const nav=await chromium.launch(opc);const errores=[];
const TAM={c:[390,844],k:[320,560],tp:[820,1180],ta:[1180,820],l:[1366,860]};
async function abre(o={},t='l',ctxo={},en=nav){
  const ctx=await en.newContext({viewport:{width:TAM[t][0],height:TAM[t][1]},timezoneId:'America/Mexico_City',locale:'es-MX',permissions:o.sinCam?[]:['camera'],deviceScaleFactor:t==='c'||t==='k'?2:1,...ctxo});
  if(o.sinCam)await ctx.addInitScript(()=>{Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:()=>Promise.reject(Object.assign(new Error('no hay'),{name:'NotFoundError'}))}});});
  const p=await ctx.newPage();p.setDefaultTimeout(7000);p.on('pageerror',e=>errores.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/ERR_INTERNET|404/.test(m.text()))errores.push(m.text());});
  await p.goto(URL0+'?c='+encodeURIComponent(JSON.stringify({quien:dR,cuenta:R,aparato:'ap-'+t,terminal:TR,negocio:'Fonda Doña Carmen',anuncio:true,...o})));await p.waitForFunction('window.candado!==undefined');p.t=t;return p;
}
const cap=async(p,n)=>{if(CAP)await p.screenshot({path:path.join(CAP,n+'-'+p.t+'.png')});const d=await p.evaluate(()=>{const o=document.querySelector('.npk');return o.scrollWidth-o.clientWidth;});assert.ok(d<=0,n+' se desborda '+d+' en '+p.t);};
const pin=async(p,v)=>{for(const k of v)await p.click(`.npk .tec [data-x="${k}"]`);const l=p.locator('.npk [data-a=listo]');if(await l.count())await l.click();};
const modo=(p,m)=>p.waitForFunction(v=>document.querySelector('.npk')?.dataset.f===v,m,{timeout:9000}),txt=p=>p.locator('.npk-t').innerText();
const mueve=min=>x(`alter table rest_personal_checadas disable trigger nuvoor_checadas_guarda_64;update rest_personal_checadas set instante=instante-interval '${min} minutes';alter table rest_personal_checadas enable trigger nuvoor_checadas_guarda_64;`);
const ult=()=>q(`select persona,momento,origen,revision,revision_motivo mot,length(foto)>100 foto,anulada_por is not null anulada from rest_personal_checadas order by instante desc limit 1`)[0];
let n=0;const caso=async(t,fn)=>{await fn();n++;console.log('  ok '+t);};
const dia=['dom','lun','mar','mie','jue','vie','sab'][new Date(new Date().toLocaleString('en-US',{timeZone:'America/Mexico_City'})).getDay()];
x(`insert into rest_personal_perfiles(cuenta_id,persona,horario) values('${R}','r-ana','{"${dia}":{"e":"09:00","s":"17:00","libre":false}}'),('${R}','r-dani','{"${dia}":{"e":"14:00","s":"22:00","libre":false}}');
insert into nuvoor_qr_config(cuenta_id,activo,lat,lng) values('${R}',true,19.7,-101.18);`);

try{
await caso('un PIN, una foto sola, checa y entra',async()=>{
  const p=await abre();await modo(p,'pin');await p.waitForSelector('.npk-qr .q svg');await cap(p,'1-pin');
  await pin(p,'1357');await modo(p,'op');const t=await txt(p);assert.match(t,/Hola, Ana/);assert.match(t,/Mesera/);assert.match(t,/9 am a 5 pm/);assert.match(t,/Checar entrada/);await cap(p,'2-que-haces');
  await p.click('[data-a=haz]');await modo(p,'foto');await p.waitForTimeout(500);await cap(p,'3-foto');await modo(p,'listo');assert.match(await txt(p),/Buen turno, Ana/);await cap(p,'4-listo');
  assert.deepEqual(ult(),{persona:'r-ana',momento:'entrada',origen:'terminal',revision:null,mot:null,foto:true,anulada:false});
  await p.waitForFunction('entradas.length===1',null,{timeout:8000});assert.equal(await p.evaluate('entradas[0].persona'),'r-ana');assert.equal(await p.evaluate('candado.abierta()'),false);assert.equal(await p.evaluate("document.getElementById('app').inert"),false);
  await p.click('#lock');await modo(p,'pin');await p.keyboard.type('1357');await p.keyboard.press('Enter');await modo(p,'op');assert.match(await txt(p),/Entrar a Nuvoor/);assert.match(await txt(p),/Salir a comer/);await cap(p,'5-en-turno');await p.context().close();
});
await caso('deshacer quita lo que se acaba de marcar',async()=>{mueve(120);const p=await abre({},'ta');await pin(p,'1357');await modo(p,'op');await p.click('[data-a=haz][data-x=comida_salida]');await modo(p,'listo');assert.match(await txt(p),/Provecho, Ana/);await cap(p,'6-comida');await p.click('[data-a=deshacer]');await modo(p,'pin');assert.match(await txt(p),/Se quitó la salida a comer/);assert.equal(ult().anulada,true);await p.context().close();});
await caso('dos con el mismo PIN de antes: escoge su nombre y elige uno nuevo ahí mismo',async()=>{
  const p=await abre({},'c');await pin(p,'7788');await modo(p,'quien');assert.match(await txt(p),/Beto Lara/);await cap(p,'7-quien-eres');await p.click('[data-a=soy][data-x=r-beto]');await modo(p,'op');assert.match(await txt(p),/Alguien más tiene tu mismo PIN/);await cap(p,'8-pin-repetido');
  await p.click('[data-a=nuevo]');await modo(p,'nuevo');await cap(p,'9-pin-nuevo');await pin(p,'1234');await pin(p,'1234');await p.waitForFunction("/fácil/.test(document.querySelector('.npk-t').innerText)");await pin(p,'1357');await pin(p,'1357');await p.waitForFunction("/no se puede usar/.test(document.querySelector('.npk-t').innerText)");
  await pin(p,'5296');await pin(p,'5296');await modo(p,'op');assert.doesNotMatch(await txt(p),/mismo PIN/);assert.equal(rpc(dR,'nuvoor_pin_entra',{p_cuenta:R,p_aparato:'zz',p_pin:'5296'}).persona,'r-beto');assert.equal(rpc(dR,'nuvoor_pin_entra',{p_cuenta:R,p_aparato:'zz',p_pin:'7788'}).persona,'r-caro');await p.context().close();
});
await caso('sin cámara se checa igual y lo dice',async()=>{const p=await abre({sinCam:1},'tp');await pin(p,'90210');await modo(p,'op');await p.click('[data-a=haz]');await modo(p,'listo');assert.match(await txt(p),/sin foto/);await cap(p,'10-sin-camara');assert.equal(ult().persona,'r-dani');await p.context().close();});
await caso('Imprenta sin cámara: si el negocio exige la foto no pasa; si no, queda por revisar',async()=>{
  const o={quien:dI,cuenta:I,terminal:TI,negocio:'Taller QA',sinCam:1};x(`insert into nuvoor_pin_config(cuenta_id,sin_camara) values('${I}','exigir')`);let p=await abre(o);await p.click('[data-a=letras]');await p.fill('.cl','taller7');await cap(p,'11-clave-con-letras');await p.keyboard.press('Enter');await modo(p,'op');await p.click('[data-a=haz]');await p.waitForFunction("/No se pudo tomar la foto/.test(document.querySelector('.npk-t').innerText)");await p.context().close();
  x(`update nuvoor_pin_config set sin_camara=null where cuenta_id='${I}'`);p=await abre(o);await p.click('[data-a=letras]');await p.fill('.cl','taller7');await p.click('[data-a=listo]');await modo(p,'op');await p.click('[data-a=haz]');await modo(p,'listo');assert.match(await txt(p),/Gerencia la va a revisar/);assert.equal(ult().revision,'pendiente');await p.context().close();
});
await caso('PIN equivocado: avisa, y a los 5 espera',async()=>{x('delete from nuvoor_pin_intentos');const p=await abre({aparato:'ap-mal'},'c');for(let i=0;i<5;i++){await pin(p,'9998');await p.waitForFunction("/no es correcto|Espera/.test(document.querySelector('.npk .m').innerText)&&!document.querySelector('.npk .bol .si')&&!document.querySelector('.npk[aria-busy]')");}assert.match(await txt(p),/Espera \d+ segundos/);await cap(p,'12-espera');await p.click('[data-a=olvide]');assert.equal(await p.evaluate('window.olvido'),1);await p.context().close();});
await caso('sin internet: reconoce a quien ya entró aquí, guarda la checada y la manda sola',async()=>{
  mueve(700);const p=await abre({aparato:'ap-red'},'ta');await pin(p,'1357');await modo(p,'op');await p.click('.npk .x [data-a=otra]');await modo(p,'pin');
  await p.context().setOffline(true);await p.waitForFunction("/Sin internet/.test(document.querySelector('.npk-red').innerText)");await pin(p,'1357');await modo(p,'op');assert.match(await txt(p),/Hola, Ana/);await cap(p,'13-sin-internet');
  const antes=q('select count(*)::int n from rest_personal_checadas')[0].n;await p.locator('[data-a=haz]').last().click();await modo(p,'listo');assert.match(await txt(p),/se guardó aquí/);assert.equal(await p.evaluate('candado.pendientes()'),1);await cap(p,'14-guardada-aqui');
  await p.click('.npk .x [data-a=otra]').catch(()=>{});await p.waitForTimeout(200);if(await p.evaluate('candado.abierta()')===false)await p.evaluate('candado.bloquea()');await modo(p,'pin');
  await pin(p,'8037');await p.waitForFunction("/no reconozco/.test(document.querySelector('.npk-t').innerText)");assert.equal(await p.locator('[data-a=aval]').count(),1);
  const crudo=await p.evaluate(()=>new Promise(ok=>{const r=indexedDB.open('nuvoor-pin',1);r.onsuccess=()=>{const t=r.result.transaction(['gente','llave']),g=t.objectStore('gente').getAll(),k=t.objectStore('llave').get('k');t.oncomplete=async()=>{let sale=true;try{await crypto.subtle.exportKey('raw',k.result);}catch(e){sale=false;}ok({g:JSON.stringify(g.result),sale});};};}));assert.doesNotMatch(crudo.g,/1357/);assert.equal(crudo.sale,false,'la llave del aparato no se puede sacar');
  await p.evaluate(()=>new Promise(ok=>{const r=indexedDB.open('nuvoor-pin',1);r.onsuccess=()=>{const t=r.result.transaction('cola','readwrite'),s=t.objectStore('cola'),g=s.getAll();g.onsuccess=()=>g.result.forEach(q=>s.put({...q,instante:new Date(Date.now()-70000).toISOString()},q.id));t.oncomplete=ok;};}));
  await p.context().setOffline(false);await p.waitForFunction('candado.pendientes().then(n=>n===0)',null,{timeout:9000});assert.equal(q('select count(*)::int n from rest_personal_checadas')[0].n,antes+1);const u=q(`select revision,revision_motivo mot,origen from rest_personal_checadas where origen='sin-internet'`)[0];assert.deepEqual(u,{revision:'pendiente',mot:'sin_internet',origen:'sin-internet'});await p.context().close();
});
await caso('checa y se va el internet: al volver a poner su PIN ya sabe que está adentro',async()=>{
  mueve(900);const p=await abre({aparato:'ap-red2'},'ta');await pin(p,'1357');await modo(p,'op');const toca=await p.locator('[data-a=haz]').first().getAttribute('data-x');await p.locator('[data-a=haz]').first().click();await modo(p,'listo');await p.waitForTimeout(300);await p.context().setOffline(true);await p.evaluate('candado.cierra();candado.bloquea()');await modo(p,'pin');await pin(p,'1357');await modo(p,'op');
  assert.notEqual(await p.locator('[data-a=haz]').first().getAttribute('data-x'),toca);await p.context().close();
});
await caso('sin internet, gerencia le abre a quien no ha entrado en ese aparato: nadie se queda fuera',async()=>{
  const p=await abre({aparato:'ap-aval'},'c');await pin(p,'4826');await modo(p,'op');await p.click('.npk .x [data-a=otra]');await p.context().setOffline(true);await pin(p,'8037');await p.waitForSelector('[data-a=aval]');await p.click('[data-a=aval]');await modo(p,'aval');await pin(p,'4826');await modo(p,'lista');await cap(p,'15-gerencia-abre');await p.click('[data-a=abrele][data-x=r-eli]');await modo(p,'op');assert.match(await txt(p),/Hola, Eli/);await p.click('.npk .x [data-a=entrar]');await p.waitForFunction('entradas.length===1');assert.deepEqual(await p.evaluate('({p:entradas[0].persona,a:entradas[0].aval})'),{p:'r-eli',a:'r-dueno'});await p.context().close();
});
await caso('celular propio: el PIN abre y para checar se escanea',async()=>{const p=await abre({quien:ana,aparato:'cel-ana',terminal:null,anuncio:false},'c');await modo(p,'pin');assert.match(await txt(p),/Escanear código para checar/);await cap(p,'16-celular');await pin(p,'1357');await modo(p,'op');assert.match(await txt(p),/escaneas el código/);await cap(p,'17-celular-que-haces');await p.locator('[data-a=haz]').first().click();await p.waitForSelector('.qrOv');assert.match(await p.locator('.qrOv h2').innerText(),/Salir a comer/);assert.equal(await p.locator('.qrIni').isVisible(),false);await p.context().close();});
await caso('celular: al tocar Checar se abren solas la cámara frontal y la ubicación, y lee el código que está en la tablet',async()=>{
  /* La cámara del celular «ve» la tablet: su pantalla de verdad, con el código vigente, se le da a Chrome como video. */
  mueve(3);
  const T=await abre({},'ta');await T.waitForSelector('.npk-qr .q svg');await T.waitForTimeout(300);
  const c=await T.locator('.npk-qr .q').boundingBox(),m=Math.floor(Math.min(120,c.x,820-c.y-c.height));
  const foto=await T.screenshot({type:'jpeg',quality:90,clip:{x:Math.max(0,c.x-m),y:Math.max(0,Math.min(c.y-m,820-c.height-2*m)),width:c.width+2*m,height:c.height+2*m}});
  const video=path.join(os.tmpdir(),'pin-unico-'+process.pid+'.mjpeg');fs.writeFileSync(video,Buffer.concat([foto,foto,foto,foto]));
  const cel=await chromium.launch({...opc,args:[...opc.args,'--use-file-for-fake-video-capture='+video]});
  try{
    const p=await abre({quien:ana,aparato:'cel-ana',terminal:null,anuncio:false},'c',{permissions:['camera','geolocation'],geolocation:{latitude:19.7,longitude:-101.18,accuracy:12}},cel);
    await pin(p,'1357');await modo(p,'op');await cap(p,'17b-celular-checar');
    await p.evaluate(()=>{const g=navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);navigator.geolocation.getCurrentPosition=(ok,no,o)=>setTimeout(()=>g(ok,no,o),900);});
    const b=p.locator('[data-a=haz]').first(),va=await b.getAttribute('data-x');await b.click();
    await p.waitForFunction(()=>(document.querySelector('.qrOv video')||{}).videoWidth>0);if(CAP)await p.screenshot({path:path.join(CAP,'18-celular-camara-c.png')});
    await p.waitForSelector('.qrExito',{timeout:15000});if(CAP)await p.screenshot({path:path.join(CAP,'19-celular-listo-c.png')});
    assert.match(await p.locator('.qrExito').innerText(),/Listo, Ana/);const u=ult();assert.equal(u.persona,'r-ana');assert.equal(u.momento,va);assert.notEqual(u.origen,'terminal');
  }finally{await cel.close();fs.rmSync(video,{force:true});await T.context().close();}
});
await caso('quien entra con su correo (Health): desde su celular sólo con el código; en el checador registrado, con PIN y foto',async()=>{
  const H=N.uid(),d1=N.uid(),d2=N.uid(),TH='h'.repeat(40);x(`alter table cuentas drop constraint cuentas_producto_valido;alter table cuentas drop constraint cuentas_productos_validos;insert into auth.users(id,email) values('${d1}','h1@ejemplo.test'),('${d2}','h2@ejemplo.test');insert into cuentas(id,nombre,plan,estado,vence,producto,productos,alta_completa) values('${H}','Clínica QA','maker','activa',now()+interval '1 year','salud','{salud}',true);
   create table qa_prof(cuenta uuid,usuario uuid,nombre text,rol text);insert into qa_prof values('${H}','${d1}','Dra. Vega','gerente'),('${H}','${d2}','Dr. Luna','mesero');
   create or replace function nuvoor_pin_activos_extra(p_cuenta uuid) returns table(persona text,nombre text,rol text) language sql stable security definer set search_path=public as 'select usuario::text,nombre,rol from qa_prof where cuenta=p_cuenta';
   create or replace function nuvoor_pin_modo_extra(p_cuenta uuid) returns text language sql stable security definer set search_path=public as 'select ''propio'' from qa_prof where cuenta=p_cuenta and usuario=auth.uid()';
   create or replace function nuvoor_pin_gerencia_extra(p_cuenta uuid,p_aparato text) returns boolean language sql stable security definer set search_path=public as 'select exists(select 1 from qa_prof where cuenta=p_cuenta and usuario=auth.uid() and rol=''gerente'')';`);
  for(const [d,k] of [[d1,'4826'],[d2,'6048']])assert.equal(rpc(d,'nuvoor_pin_guarda',{p_cuenta:H,p_aparato:'x',p_persona:d,p_pin:k}).ok,true);const hay=()=>q(`select persona,origen from rest_personal_checadas where cuenta_id='${H}'`);
  let p=await abre({quien:d2,cuenta:H,aparato:'cel-luna',terminal:null,anuncio:false,negocio:'Clínica QA'},'c');await pin(p,'6048');await p.waitForFunction('entradas.length===1');await p.evaluate(()=>candado.checar('entrada'));await p.waitForFunction("/código de la pantalla/.test(document.querySelector('.npk-t').innerText)");assert.equal(await p.locator('.npk [data-a=haz]').count(),0);assert.deepEqual(hay(),[]);await p.context().close();
  x(`insert into nuvoor_qr_config(cuenta_id,activo,lat,lng) values('${H}',true,19.7,-101.18)`);p=await abre({quien:d2,cuenta:H,aparato:'cel-luna2',terminal:null,anuncio:false,negocio:'Clínica QA'},'c');await pin(p,'6048');await modo(p,'op');assert.match(await txt(p),/escaneas el código/);await cap(p,'22-correo-celular');await p.locator('[data-a=haz]').first().click();await p.waitForSelector('.qrOv');assert.deepEqual(hay(),[]);await p.context().close();
  p=await abre({quien:d1,cuenta:H,aparato:'recepcion',terminal:TH,negocio:'Clínica QA'},'ta');assert.equal((await p.evaluate(()=>candado.registra(true,'Recepción'))).terminal,true);await p.evaluate('candado.cierra();candado.bloquea()');await modo(p,'pin');assert.match(await txt(p),/Con él checas tu turno\./);assert.doesNotMatch(await txt(p),/entras/);await pin(p,'6048');await modo(p,'op');assert.equal(await p.locator('.npk [data-a=entrar]').count(),0,'no abre la cuenta de otra persona');assert.match(await txt(p),/Hola, Dr. Luna/);await cap(p,'23-correo-checador');await p.locator('[data-a=haz]').first().click();await modo(p,'listo');assert.equal(await p.locator('.npk [data-a=entrar]').count(),0);assert.deepEqual(hay(),[{persona:d2,origen:'terminal'}]);await p.context().close();
});
await caso('sin ningún checador, a gerencia se le ofrece usar este aparato; se puede dejar para después',async()=>{
  x(`update rest_personal_terminales set activo=false where cuenta_id='${R}'`);const T2='n'.repeat(40);
  let p=await abre({aparato:'ap-nuevo',terminal:T2},'ta');await pin(p,'1357');await p.waitForFunction('entradas.length===1');await p.evaluate('candado.bloquea()');await pin(p,'4826');await modo(p,'ofrece');assert.match(await txt(p),/cuando quieras\./,'sin lugar, texto neutro');await cap(p,'24-usar-este-aparato');await p.click('.npk [data-a=luego]');await p.waitForFunction('entradas.length===2');await p.evaluate('candado.bloquea()');await pin(p,'4826');await p.waitForFunction('entradas.length===3');await p.context().close();
  p=await abre({aparato:'ap-nuevo2',terminal:T2,lugar:'en Ajustes, PIN y checador'},'c');await pin(p,'4826');await modo(p,'ofrece');assert.match(await txt(p),/cuando quieras en Ajustes, PIN y checador\./);await cap(p,'24-usar-este-aparato');await p.click('.npk [data-a=aqui]');await p.waitForFunction('entradas.length===1');assert.equal(await p.evaluate('candado.estado().terminal'),true);await p.evaluate('candado.bloquea()');await pin(p,'1357');await modo(p,'op');assert.ok(await p.locator('[data-a=haz]').count());await p.context().close();
  x(`update rest_personal_terminales set activo=(token_hash='${N.sha(TR)}') where cuenta_id='${R}'`);
});
await caso('PIN de 6 números: ya que todos lo tienen, no hay que tocar «Listo»',async()=>{
  const g=rpc(dR,'nuvoor_pin_entra',{p_cuenta:R,p_aparato:'adm',p_pin:'4826'});rpc(dR,'nuvoor_pin_abre',{p_cuenta:R,p_aparato:'adm',p_pase:g.pase});rpc(dR,'nuvoor_pin_ajustes',{p_cuenta:R,p_aparato:'adm',p_datos:{largo:6}});
  [['r-dueno','482615'],['r-ana','135790'],['r-beto','529614'],['r-caro','778801'],['r-dani','902107']].forEach(([a,b])=>assert.equal(rpc(dR,'nuvoor_pin_guarda',{p_cuenta:R,p_aparato:'adm',p_persona:a,p_pin:b}).ok,true,a));
  const p=await abre({aparato:'ap-6',oscuro:1},'c');assert.equal(await p.locator('[data-a=listo]').count(),0);assert.equal(await p.locator('.bol i').count(),6);await cap(p,'18-seis-numeros');await pin(p,'135790');await modo(p,'op');await cap(p,'19-oscuro');await p.context().close();
});
await caso('aparato sólo para checar: no abre Nuvoor y gerencia lo quita',async()=>{const p=await abre({aparato:'ap-kio'},'tp');await p.evaluate(()=>{window.kiosco=true;candado.cierra();candado.bloquea();});await pin(p,'135790');await modo(p,'op');assert.doesNotMatch(await txt(p),/Entrar/);await cap(p,'20-solo-checar');await p.click('.npk .x [data-a=otra]');await pin(p,'482615');await modo(p,'op');await p.click('[data-a=usar]');await p.waitForFunction('entradas.length===1');await p.context().close();});
await caso('desde adentro checa sin volver a poner el PIN, y el dueño que no lleva asistencia entra directo',async()=>{
  mueve(900);const p=await abre({aparato:'ap-dentro',horario:{entrada:'10:00',salida:'18:00'}},'ta');await pin(p,'529614');await modo(p,'op');assert.match(await txt(p),/10 am a 6 pm/);await p.locator('[data-a=entrar]').first().click();await p.waitForFunction('entradas.length===1');
  const toca=rpc(dR,'nuvoor_pin_adentro',{p_cuenta:R,p_aparato:'ap-dentro'}).turno.opciones.at(-1);await p.evaluate(a=>candado.checar(a),toca);await modo(p,'listo');assert.equal(ult().persona,'r-beto');await p.evaluate('candado.cierra()');await p.waitForTimeout(100);
  await p.evaluate(()=>candado.checar());await modo(p,'op');assert.match(await txt(p),/Hola, Beto/);await p.click('.npk .x [data-a=otra]');
  rpc(dR,'nuvoor_pin_ajustes',{p_cuenta:R,p_aparato:'adm',p_datos:{noCheca:{persona:'r-dueno',valor:true}}});await pin(p,'482615');await p.waitForFunction('entradas.length===2');assert.equal(await p.evaluate('entradas[1].persona'),'r-dueno');await p.context().close();
});
await caso('en un aparato que no es checador, el PIN entra directo como siempre',async()=>{const p=await abre({aparato:'ap-caja',terminal:null},'l');await pin(p,'135790');await p.waitForFunction('entradas.length===1');await p.context().close();});
await caso('se ve bien en todos los tamaños, de día y de noche',async()=>{for(const t of Object.keys(TAM))for(const oscuro of [0,1]){const p=await abre({aparato:'ap-v',oscuro},t);await modo(p,'pin');await cap(p,'21-'+(oscuro?'noche':'dia'));await pin(p,'135790');await modo(p,'op');await cap(p,'22-'+(oscuro?'noche':'dia'));await p.context().close();}});
await caso('si el SQL 100 no se ha corrido, se queda la pantalla de antes',async()=>{conSql=false;const p=await abre();assert.equal(await p.evaluate('candado'),null);assert.equal(await p.locator('.npk').count(),0);conSql=true;await p.context().close();});
assert.deepEqual(errores,[]);console.log(n+' comprobaciones, todas bien');
}finally{await nav.close();srv.close();}
