/* Check-in con QR (pantallas): sin el SQL 61 no bloquea nada; con él, el escáner, el GPS, la selfie, el éxito y la pantalla del negocio. */
import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
const aqui=path.dirname(fileURLToPath(import.meta.url)),pub=path.join(aqui,'../public');
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'../tmp/categorias/playwright/package/index.mjs');
const js=fs.readFileSync(path.join(pub,'personal/checkin.js'),'utf8');
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--use-fake-ui-for-media-stream']});
const errs=[];
async function pagina(){
  const ctx=await browser.newContext({viewport:{width:390,height:800},geolocation:{latitude:19.7008,longitude:-101.1844,accuracy:15},permissions:['geolocation']});
  const page=await ctx.newPage();page.on('pageerror',e=>errs.push(e.message));
  await page.route('https://qa.test/vendor/*',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(pub,'vendor',new URL(r.request().url()).pathname.split('/').pop()))}));
  await page.route('https://qa.test/',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body><main id="pos">Herramientas del negocio</main></body>'}));await page.goto('https://qa.test/');
  await page.addInitScript(()=>{});
  await page.addScriptTag({content:js});
  await page.evaluate(()=>{
    NuvoorCheckin.libBase='https://qa.test/vendor/';
    window.__llamadas=[];window.__escaneado='';
    /* cámara falsa: un canvas como flujo de video */
    const c=document.createElement('canvas');c.width=320;c.height=320;const x=c.getContext('2d');setInterval(()=>{x.fillStyle='#'+Math.floor(Math.random()*0xffffff).toString(16).padStart(6,'0');x.fillRect(0,0,320,320);},100);
    navigator.mediaDevices.getUserMedia=async()=>c.captureStream(5);
    window.BarcodeDetector=class{static async getSupportedFormats(){return['qr_code'];}async detect(){return window.__escaneado?[{rawValue:window.__escaneado}]:[];}};
  });
  return page;
}
const cliente=(page,respuestas)=>page.evaluate(r=>{window.__rsp=r;window.__cli={rpc:async(n,a)=>{window.__llamadas.push([n,a]);const v=window.__rsp[n];return typeof v==='function'?v(a):(v||{data:null,error:{code:'PGRST202'}});}};},respuestas);
/* funciones no se serializan: se definen dentro de la página */
async function conRpc(page,def){await page.evaluate(d=>{window.__llamadas=[];const m=new Function('return '+d)();window.__cli={rpc:async(n,a)=>{window.__llamadas.push([n,JSON.parse(JSON.stringify(a))]);return m(n,a)||{data:null,error:{code:'PGRST202'}};}};},def);}
const estado={ok:true,activo:true,requiere:true,opciones:['entrada'],racha:0,selfie:true,persona:'p1',nombre:'Ana'};

/* 1) sin el SQL 61: no bloquea nada */
let p=await pagina();
await conRpc(p,"(n)=>n==='nuvoor_qr_estado'?{data:null,error:{code:'PGRST202',message:'Could not find the function'}}:null");
await p.evaluate(()=>NuvoorCheckin.guardia({client:__cli,cuenta:'c1',aparato:'a1'}));
await p.waitForTimeout(500);
assert.equal(await p.locator('.qrOv,.qrChk').count(),0,'sin SQL no hay bloqueo ni botón');
/* sin conexión tampoco bloquea */
await p.evaluate(()=>{NuvoorCheckin._cierra();window.__cli={rpc:async()=>{throw new TypeError('Failed to fetch');}};return NuvoorCheckin.guardia({client:__cli,cuenta:'c2',aparato:'a1'});});
await p.waitForTimeout(300);assert.equal(await p.locator('.qrOv').count(),0,'sin internet no bloquea');
/* QR apagado, home office, ya marcó, dueño: nada */
for(const e of [{ok:true,activo:false,requiere:false},{ok:true,activo:true,dueno:true,requiere:false}]){
  await p.evaluate(x=>{NuvoorCheckin._cierra();window.__cli={rpc:async()=>({data:x})};return NuvoorCheckin.guardia({client:__cli,cuenta:'c3'+Math.random(),aparato:'a1'});},e);
  await p.waitForTimeout(250);assert.equal(await p.locator('.qrOv,.qrChk').count(),0);
}
await p.context().close();

/* 2) le toca escanear: se bloquea, abre la cámara, valida con GPS y desbloquea */
p=await pagina();
await conRpc(p,`(n,a)=>{
  if(n==='nuvoor_qr_estado')return{data:window.__yaMarco?{ok:true,activo:true,requiere:false,opciones:['comida_salida','salida'],racha:3,ultima:{tipo:'entrada',momento:'entrada',instante:'2026-12-12T15:00:00Z'}}:${JSON.stringify(estado)}};
  if(n==='nuvoor_qr_canjear'){window.__yaMarco=true;return{data:{ok:true,nombre:'Ana',accion:'entrada',origen:'qr-gps',racha:3,requiere:false}};}
}`);
await p.evaluate(()=>{window.addEventListener('nuvoor:checkin',e=>{window.__evento=e.detail;});return NuvoorCheckin.guardia({client:__cli,cuenta:'c1',aparato:'a1'});});
await p.waitForSelector('.qrOv');
assert.match(await p.locator('.qrOv h2').innerText(),/Escanea el QR del negocio para hacer Check-in/);
assert.equal(await p.locator('.qrNo').isHidden(),true,'no se puede cerrar el bloqueo');
await p.keyboard.press('Escape');assert.equal(await p.locator('.qrOv').count(),1,'Escape no lo cierra');
await p.waitForSelector('.qrVisor:not([hidden])');
const TOKEN='NQ1.c1.principal.1796000000.'+'a'.repeat(32)+'.'+'b'.repeat(32);
await p.evaluate(t=>{window.__escaneado=t;},TOKEN);
await p.waitForSelector('.qrExito');
assert.match(await p.locator('.qrExito').innerText(),/Listo, Ana[\s\S]*Entrada registrada[\s\S]*3 días seguidos/);
const canje=(await p.evaluate(()=>__llamadas)).find(l=>l[0]==='nuvoor_qr_canjear')[1];
assert.equal(canje.p_token,TOKEN);assert.equal(canje.p_accion,'entrada');assert.equal(canje.p_selfie,null);
assert.ok(Math.abs(canje.p_geo.lat-19.7008)<0.001&&canje.p_geo.precision>0,'manda su ubicación');
assert.equal(canje.p_cuenta,'c1');assert.equal(canje.p_aparato,'a1');
await p.waitForSelector('.qrOv',{state:'detached'});
assert.equal((await p.evaluate(()=>__evento)).nombre,'Ana');
await p.waitForSelector('.qrChk.dentro');assert.match(await p.locator('.qrChk').innerText(),/En turno · 09:00/);
assert.equal(await p.locator('#pos').isVisible(),true);
/* chip: ahora ofrece salida a comer / salida */
await p.click('.qrChk');await p.waitForSelector('.qrElige [data-acc=comida_salida]');assert.equal(await p.locator('.qrElige [data-acc=salida]').count(),1);assert.equal(await p.locator('.qrIni').isVisible(),false);assert.equal(await p.locator('.qrNo').isVisible(),true,'este sí se puede cerrar');
await p.evaluate(()=>{window.__escaneado='';});await p.click('.qrElige [data-acc=salida]');await p.waitForSelector('.qrVisor:not([hidden])');assert.equal(await p.locator('.qrOv h2').innerText(),'Checar salida');assert.equal(await p.locator('.qrElige').count(),0,'al elegir se abre la cámara, sin otro toque');
await p.click('.qrNo');await p.waitForSelector('.qrOv',{state:'detached'});
await p.context().close();

/* 3) foto vieja: el mensaje de expirado se queda y sigue escaneando */
p=await pagina();
await conRpc(p,`(n)=>{if(n==='nuvoor_qr_estado')return{data:${JSON.stringify(estado)}};
  if(n==='nuvoor_qr_canjear')return{data:{ok:false,codigo:'expirado',error:'Código QR expirado. Escanea el código en vivo desde la pantalla del negocio.'}};}`);
await p.evaluate(()=>NuvoorCheckin.guardia({client:__cli,cuenta:'c1',aparato:'a1'}));
await p.waitForSelector('.qrVisor:not([hidden])');await p.evaluate(t=>{window.__escaneado=t;},TOKEN);
await p.waitForFunction(()=>/Código QR expirado\. Escanea el código en vivo desde la pantalla del negocio\./.test(document.querySelector('.qrMsg').textContent));
assert.equal(await p.locator('.qrMsg.mal').count(),1);assert.equal(await p.locator('.qrOv').count(),1,'sigue bloqueado');
await p.context().close();

/* 4) el navegador niega el GPS: primero una selfie, luego el escaneo, y se manda la selfie */
let ctx4=await browser.newContext({viewport:{width:390,height:800},permissions:[]});
p=await ctx4.newPage();p.on('pageerror',e=>errs.push(e.message));
await p.route('https://qa.test/vendor/*',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(pub,'vendor',new URL(r.request().url()).pathname.split('/').pop()))}));
await p.route('https://qa.test/',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body><main id="pos">x</main></body>'}));await p.goto('https://qa.test/');await p.addScriptTag({content:js});
await p.evaluate(()=>{NuvoorCheckin.libBase='https://qa.test/vendor/';window.__escaneado='';
  const c=document.createElement('canvas');c.width=320;c.height=320;const x=c.getContext('2d');setInterval(()=>{x.fillStyle='#'+Math.floor(Math.random()*0xffffff).toString(16).padStart(6,'0');x.fillRect(0,0,320,320);},100);navigator.mediaDevices.getUserMedia=async()=>c.captureStream(5);
  navigator.geolocation.getCurrentPosition=(ok,no)=>no({code:1});
  window.BarcodeDetector=class{static async getSupportedFormats(){return['qr_code'];}async detect(){return window.__escaneado?[{rawValue:window.__escaneado}]:[];}};});
await conRpc(p,`(n)=>{if(n==='nuvoor_qr_estado')return{data:${JSON.stringify(estado)}};if(n==='nuvoor_qr_canjear')return{data:{ok:true,nombre:'Ana',accion:'entrada',origen:'qr-selfie',racha:1,requiere:false}};}`);
await p.evaluate(()=>NuvoorCheckin.guardia({client:__cli,cuenta:'c1',aparato:'a1'}));
await p.waitForSelector('.qrFoto:not([hidden])');
assert.match(await p.locator('.qrMsg').innerText(),/selfie rápida/);
await p.waitForFunction(()=>{const v=document.querySelector('.qrOv video');return v&&v.videoWidth>0;});
await p.click('.qrFoto');await p.waitForSelector('.qrVisor:not([hidden])');
await p.waitForFunction(()=>/frente al código/.test(document.querySelector('.qrMsg').textContent));
await p.evaluate(t=>{window.__escaneado=t;},TOKEN);await p.waitForSelector('.qrExito');
const c4=(await p.evaluate(()=>__llamadas)).find(l=>l[0]==='nuvoor_qr_canjear')[1];
assert.equal(c4.p_geo,null);assert.match(c4.p_selfie,/^data:image\/jpeg;base64,/);
await ctx4.close();

/* 4b) al tocar «Checar» se abren de una vez la cámara frontal y la ubicación; se lee aunque el GPS tarde, y se puede usar la trasera */
p=await pagina();
await conRpc(p,`(n)=>{if(n==='nuvoor_qr_estado')return{data:{ok:true,activo:true,requiere:false,opciones:['comida_salida','salida'],selfie:true,persona:'p1',nombre:'Ana'}};if(n==='nuvoor_qr_canjear')return{data:{ok:true,nombre:'Ana',accion:'salida',racha:1,requiere:false}};}`);
await p.evaluate(()=>{window.__cam=[];const g=navigator.mediaDevices.getUserMedia;navigator.mediaDevices.getUserMedia=c=>{__cam.push(c.video.facingMode.ideal);return g(c);};
  const real=navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);window.__pidioGps=0;navigator.geolocation.getCurrentPosition=(ok,no,o)=>{__pidioGps++;setTimeout(()=>real(ok,no,o),1500);};
  return NuvoorCheckin.guardia({client:__cli,cuenta:'c1',aparato:'a1',bloquear:false});});
await p.waitForSelector('.qrChk');await p.evaluate(()=>NuvoorCheckin.escanear({client:__cli,cuenta:'c1',aparato:'a1'},'salida'));
await p.waitForSelector('.qrVisor:not([hidden])',{timeout:1400});assert.deepEqual(await p.evaluate(()=>[__cam,__pidioGps]),[['user'],1],'cámara frontal y ubicación a la vez');
assert.equal(await p.locator('.qrOv h2').innerText(),'Checar salida');assert.equal(await p.locator('.qrIni').isVisible(),false,'sin paso de más');assert.equal(await p.locator('.qrOpc').isVisible(),false);
await p.evaluate(t=>{window.__escaneado=t;},TOKEN);await p.waitForFunction(()=>/Confirmando tu ubicación/.test(document.querySelector('.qrMsg').textContent));
await p.waitForSelector('.qrExito');const c4b=(await p.evaluate(()=>__llamadas)).filter(l=>l[0]==='nuvoor_qr_canjear');assert.equal(c4b.length,1);assert.equal(c4b[0][1].p_accion,'salida');assert.equal(c4b[0][1].p_geo.lat,19.7008);
await p.waitForSelector('.qrOv',{state:'detached'});await p.evaluate(()=>{window.__escaneado='';NuvoorCheckin.escanear({client:__cli,cuenta:'c1',aparato:'a1'},'salida');});
await p.click('.qrVoltea');await p.waitForFunction(()=>__cam.length===3);assert.equal(await p.evaluate(()=>__cam[2]),'environment');await p.waitForFunction(()=>/frontal/.test(document.querySelector('.qrVoltea').textContent));
await p.click('.qrNo');await p.evaluate(()=>NuvoorCheckin.escanear({client:__cli,cuenta:'c1',aparato:'a1'},'salida'));await p.waitForFunction(()=>__cam.length===4);assert.equal(await p.evaluate(()=>__cam[3]),'environment','recuerda la que eligió');
await p.context().close();

/* 5) en Mi jornada no bloquea: sólo ofrece el botón */
p=await pagina();
await conRpc(p,`(n)=>{if(n==='nuvoor_qr_estado')return{data:${JSON.stringify(estado)}};}`);
await p.evaluate(()=>NuvoorCheckin.guardia({client:__cli,cuenta:'c1',aparato:'a1',bloquear:false}));
await p.waitForSelector('.qrChk.pend');assert.match(await p.locator('.qrChk').innerText(),/Checar entrada/);assert.equal(await p.locator('.qrOv').count(),0);
await p.context().close();

/* 6) la pantalla del negocio: QR real, cambia al usarse y deja el PIN con foto */
p=await pagina();
await conRpc(p,`(n,a)=>{
  if(n==='nuvoor_qr_emitir'){window.__n=(window.__n||0)+1;return{data:{ok:true,nonce:'n'+window.__n,vigenciaSeg:20,token:'NQ1.c1.principal.1796000000.'+('n'+window.__n).padEnd(32,'0')+'.'+'c'.repeat(32)}};}
  if(n==='nuvoor_qr_token_estado')return{data:a.p_nonce==='n1'?{usado:true,nombre:'Beto'}:{usado:false}};}`);
await p.evaluate(()=>{window.__pin=0;return NuvoorCheckin.estacion({client:__cli,cuenta:'c1',negocio:'Taller QA',abrirPuerta:()=>{window.__pin++;}});});
await p.waitForSelector('.qrQR svg path');
assert.ok((await p.locator('.qrQR path').getAttribute('d')).length>500,'dibuja el QR');
assert.equal(await p.locator('.qrEst small').textContent(),'Taller QA');
/* se decodifica el QR dibujado: tiene que contener el token */
const leido=await p.evaluate(async()=>{await new Promise((ok,no)=>{const s=document.createElement('script');s.src='https://qa.test/vendor/jsQR-1.4.0.js';s.onload=ok;s.onerror=no;document.head.append(s);});
  const svg=document.querySelector('.qrQR svg'),img=new Image();img.src='data:image/svg+xml;utf8,'+encodeURIComponent(new XMLSerializer().serializeToString(svg).replace('<svg ','<svg width="400" height="400" '));await img.decode();
  const c=document.createElement('canvas');c.width=c.height=400;const x=c.getContext('2d');x.drawImage(img,0,0,400,400);const d=x.getImageData(0,0,400,400);const r=jsQR(d.data,400,400);return r&&r.data;});
assert.match(leido,/^(?:https:\/\/[^#]+#nqr=)?NQ1\.c1\.principal\.1796000000\.n10{30}\.c{32}$/,'el QR dibujado se lee de vuelta con el mismo token');
await p.waitForFunction(()=>/Beto marcó/.test(document.querySelector('.qrFlash').textContent),null,{timeout:6000});
await p.waitForFunction(()=>(window.__n||0)>=2,null,{timeout:6000});   /* se usó: cambia de inmediato, sin esperar los 20 s */
assert.ok(await p.locator('.qrBarra i').evaluate(e=>parseFloat(e.style.width))>0);
await p.click('.qrPin');await p.waitForSelector('.qrEst',{state:'detached'});assert.equal(await p.evaluate(()=>__pin),1,'PIN y foto sigue disponible');
await p.context().close();

/* 7) tarjeta del dueño: sin SQL avisa; con SQL activa, fija ubicación y marca home office */
p=await pagina();
await conRpc(p,"(n)=>n==='nuvoor_qr_config_leer'?{data:null,error:{code:'PGRST202'}}:null");
await p.evaluate(()=>{document.body.insertAdjacentHTML('beforeend','<section id="r"></section>');NuvoorCheckin.admin(document.getElementById('r'),{client:__cli,cuenta:'c1',equipo:()=>[{id:'p1',nombre:'Ana'}]});});
await p.waitForFunction(()=>/SQL 61/.test(document.querySelector('#r .qrAdm').textContent));
await p.evaluate(()=>document.querySelector('#r').replaceChildren());
await conRpc(p,`(n,a)=>{
  if(n==='nuvoor_qr_config_leer')return{data:window.__cfg||{ok:true,activo:false,ubicado:false,radio:60,selfie:true,remotos:[]}};
  if(n==='nuvoor_qr_config_guardar'){window.__cfg={ok:true,activo:a.p_datos.activo===true,ubicado:true,radio:60,selfie:true,remotos:[]};return{data:window.__cfg};}
  if(n==='nuvoor_qr_home_office')return{data:{ok:true}};}`);
await p.evaluate(()=>{window.__msg=[];NuvoorCheckin.admin(document.getElementById('r'),{client:__cli,cuenta:'c9',mensaje:m=>__msg.push(m),equipo:()=>[{id:'p1',nombre:'Ana'}]});});
await p.waitForSelector('#r [data-qr=ubicar]');
assert.equal(await p.locator('#r [data-qr=activar]').isDisabled(),true,'no se activa sin ubicación');
await p.click('#r [data-qr=ubicar]');await p.waitForFunction(()=>__msg.some(m=>/Ubicación guardada/.test(m)));
const g=(await p.evaluate(()=>__llamadas)).find(l=>l[0]==='nuvoor_qr_config_guardar')[1].p_datos;assert.ok(Math.abs(g.lat-19.7008)<0.001);
await p.waitForSelector('#r [data-qr=activar]:not([disabled])');await p.click('#r [data-qr=activar]');
await p.waitForFunction(()=>/Apagar check-in con QR/.test(document.querySelector('#r [data-qr=activar]').textContent));
await p.click('#r summary');await p.check('#r [data-qr-casa=p1]');
await p.waitForFunction(()=>__llamadas.some(l=>l[0]==='nuvoor_qr_home_office'&&l[1].p_persona==='p1'&&l[1].p_valor===true));
await p.context().close();

/* 8) integrado en la barra de cada sistema: botón «Checar entrada» y logo en la pantalla del local */
p=await pagina();
await p.evaluate(()=>{document.body.insertAdjacentHTML('afterbegin','<header class="top"><div class="top-in"><span id="bm">marca</span></div></header><header class="n7Slim"><button class="n7Tema">t</button></header><aside class="n7Barra"><b>menu</b></aside>');});
await conRpc(p,`(n)=>{if(n==='nuvoor_qr_estado')return{data:${JSON.stringify({...estado,requiere:true})}};}`);
await p.evaluate(()=>NuvoorCheckin.guardia({client:__cli,cuenta:'c1',aparato:'a1',bloquear:false}));
await p.waitForSelector('header.top .top-in .qrChk');
assert.equal(await p.locator('.qrChip').count(),0,'con barra no hay botón flotante');
assert.equal(await p.locator('.n7Slim .qrChk').count()+await p.locator('.n7Barra .qrChk').count(),2,'Store: barra móvil y lateral');
assert.match(await p.locator('header.top .qrChk').innerText(),/Checar entrada/);assert.equal(await p.locator('header.top .qrChk svg').count(),1,'trae su reloj');
await p.click('header.top .qrChk');await p.waitForSelector('.qrOv .qrLogo img');assert.equal(await p.locator('.qrOv h2').innerText(),'Marcar con el QR del negocio');
await p.click('.qrNo');
await conRpc(p,`(n,a)=>{if(n==='nuvoor_qr_emitir')return{data:{ok:true,nonce:'z1',token:'NQ1.c1.principal.1796000000.'+'z'.repeat(32)+'.'+'c'.repeat(32)}};if(n==='nuvoor_qr_token_estado')return{data:{usado:false}};}`);
await p.evaluate(()=>NuvoorCheckin.estacion({client:__cli,cuenta:'c1',negocio:'Taller QA'}));
await p.waitForSelector('.qrEst .qrMarca img');assert.match(await p.locator('.qrEst .qrMarca img').getAttribute('src'),/n-64\.png$/);
assert.equal(await p.locator('.qrEst .qrWm').count(),1);assert.match(await p.locator('.qrEst .qrHora').innerText(),/\d{1,2}:\d{2}/);
await p.context().close();

assert.deepEqual(errs,[]);
await browser.close();console.log('Check-in con QR (pantallas): sin SQL no bloquea; escáner, GPS, selfie, éxito, estación y tarjeta del dueño: OK');
