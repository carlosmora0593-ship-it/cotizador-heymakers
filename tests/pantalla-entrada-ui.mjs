/* Pantalla de entrada (SQL 66): QR con liga, reloj grande, teclado de número + PIN + foto, salida con PIN de gerencia
   y la sección del dueño. Sin el SQL 66 todo sigue como antes. Corre con jsdom (sin navegador). */
import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import {fileURLToPath,pathToFileURL} from 'node:url';
const aqui=path.dirname(fileURLToPath(import.meta.url)),pub=path.join(aqui,'../public');
const {JSDOM}=await import(process.env.JSDOM_MODULE||'../tmp/jsdom/node_modules/jsdom/lib/api.js');
const js=fs.readFileSync(path.join(pub,'personal/checkin.js'),'utf8');
const espera=ms=>new Promise(r=>setTimeout(r,ms));
async function hasta(fn,ms=4000){const t0=Date.now();for(;;){const v=fn();if(v)return v;if(Date.now()-t0>ms)throw Error('No llegó a tiempo: '+fn);await espera(30);}}
const TOKEN='NQ1.c1.principal.1796000000.'+'a'.repeat(32)+'.'+'b'.repeat(32);
const TERM='t'.repeat(36);
function pagina(hash='',{gps=true}={}){
  const dom=new JSDOM('<!doctype html><body><main id="pos">Herramientas</main><section id="asis"></section></body>',{url:'https://app.nuvoor.mx/index.html'+hash,runScripts:'dangerously',resources:'usable',pretendToBeVisual:true});
  const w=dom.window;
  w.HTMLMediaElement.prototype.play=function(){return Promise.resolve();};
  Object.defineProperty(w.HTMLVideoElement.prototype,'videoWidth',{get(){return this.srcObject?640:0;}});
  Object.defineProperty(w.HTMLVideoElement.prototype,'videoHeight',{get(){return this.srcObject?480:0;}});
  w.HTMLCanvasElement.prototype.getContext=function(){return {drawImage(){},getImageData(){return {data:[]};}};};
  w.HTMLCanvasElement.prototype.toDataURL=function(){return 'data:image/jpeg;base64,QUFB';};
  const pista={stop(){w.__camaraParada=(w.__camaraParada||0)+1;}};
  Object.defineProperty(w.navigator,'mediaDevices',{value:{getUserMedia:async c=>{w.__camaras=(w.__camaras||[]).concat([c.video&&c.video.facingMode&&c.video.facingMode.ideal]);return {getTracks:()=>[pista]};}}});
  Object.defineProperty(w.navigator,'geolocation',{value:{getCurrentPosition:(ok,no)=>gps?ok({coords:{latitude:19.7,longitude:-101.18,accuracy:10}}):no({code:1}),watchPosition:()=>1,clearWatch(){}}});
  w.BarcodeDetector=class{static async getSupportedFormats(){return ['qr_code'];}async detect(){return w.__escaneado?[{rawValue:w.__escaneado}]:[];}};
  /* para leer qué texto lleva el QR */
  let envuelto=null;Object.defineProperty(w,'qrcode',{configurable:true,set(real){envuelto=(...a)=>{const c=real(...a),ad=c.addData;c.addData=(t,m)=>{w.__qrTexto=t;return ad.call(c,t,m);};return c;};Object.setPrototypeOf(envuelto,real);},get(){return envuelto;}});
  const s=w.document.createElement('script');s.textContent=js;w.document.body.append(s);
  w.NuvoorCheckin.libBase=pathToFileURL(path.join(pub,'vendor'))+'/';
  w.__llamadas=[];w.__mensajes=[];
  return w;
}
const cliente=(w,fn)=>({rpc:async(n,a)=>{w.__llamadas.push([n,a&&JSON.parse(JSON.stringify(a))]);const r=await fn(n,a);return r||{data:null,error:{code:'PGRST202',message:'Could not find the function'}};}});
const llamadas=(w,n)=>w.__llamadas.filter(x=>x[0]===n);
const texto=el=>(el&&el.textContent||'').replace(/\s+/g,' ').trim();
const click=(w,el)=>{assert.ok(el,'falta el botón');el.dispatchEvent(new w.MouseEvent('click',{bubbles:true}));};
const $=(w,s)=>w.document.querySelector(s);
const tecla=(w,k)=>w.document.dispatchEvent(new w.KeyboardEvent('keydown',{key:k,bubbles:true,cancelable:true}));
const estado=(extra={})=>({ok:true,activo:true,requiere:true,opciones:['entrada'],racha:0,selfie:true,ultima:null,...extra});

/* 1) la liga del QR: se guarda, se quita de la barra y registra sin abrir la cámara */
let w=pagina('#nqr='+encodeURIComponent(TOKEN));
assert.equal(w.location.hash,'','la liga ya no se ve en la barra');
let cli=cliente(w,(n,a)=>{
  if(n==='nuvoor_qr_estado')return {data:estado()};
  if(n==='nuvoor_qr_canjear')return {data:{ok:true,nombre:'Ana',accion:a.p_accion,origen:'qr-gps',racha:3,requiere:false}};
});
await w.NuvoorCheckin.guardia({client:cli,cuenta:'c1',aparato:'a1',mensaje:t=>w.__mensajes.push(t)});
await hasta(()=>$(w,'.qrExito'));
const c1=llamadas(w,'nuvoor_qr_canjear')[0][1];
assert.equal(c1.p_token,TOKEN);assert.equal(c1.p_accion,'entrada');assert.deepEqual(c1.p_geo,{lat:19.7,lng:-101.18,precision:10});
assert.equal(w.__camaras,undefined,'con la liga no hace falta la cámara');
assert.match(texto($(w,'.qrExito')),/¡Listo, Ana!.*Entrada registrada.*3 días seguidos/);
assert.equal(w.sessionStorage.getItem('nuvoor_nqr'),null,'la liga se usa una vez');
w.NuvoorCheckin._cierra();w.close();

/* 2) liga con dos opciones: pregunta qué marcar antes de registrar */
w=pagina('#vista&nqr='+encodeURIComponent(TOKEN));
assert.equal(w.location.hash,'#vista','respeta lo demás del hash');
cli=cliente(w,(n,a)=>{
  if(n==='nuvoor_qr_estado')return {data:estado({requiere:false,opciones:['comida_salida','salida'],ultima:{tipo:'entrada',momento:'entrada',instante:'2026-12-16T15:00:00Z'}})};
  if(n==='nuvoor_qr_canjear')return {data:{ok:true,nombre:'Ana',accion:a.p_accion,racha:1}};
});
await w.NuvoorCheckin.guardia({client:cli,cuenta:'c1',aparato:'a1'});
await hasta(()=>$(w,'.qrOv .qrIni:not([hidden])'));
assert.equal(texto($(w,'.qrIni')),'Registrar');assert.equal(llamadas(w,'nuvoor_qr_canjear').length,0);
const sal=$(w,'.qrOpc input[value="salida"]');sal.checked=true;sal.dispatchEvent(new w.Event('change',{bubbles:true}));
click(w,$(w,'.qrIni'));
await hasta(()=>$(w,'.qrExito'));
assert.equal(llamadas(w,'nuvoor_qr_canjear')[0][1].p_accion,'salida');
w.NuvoorCheckin._cierra();w.close();

/* 3) la liga ya cambió: avisa y deja escanear el de la pantalla; el escáner también entiende la liga */
w=pagina('#nqr='+encodeURIComponent(TOKEN));
let n3=0;
cli=cliente(w,(n,a)=>{
  if(n==='nuvoor_qr_estado')return {data:estado()};
  if(n==='nuvoor_qr_canjear'){n3++;return n3===1?{data:{ok:false,codigo:'expirado',error:'El código ya cambió.'}}:{data:{ok:true,nombre:'Ana',accion:'entrada',racha:1}};}
});
await w.NuvoorCheckin.guardia({client:cli,cuenta:'c1',aparato:'a1'});
await hasta(()=>/Escanea el código de la pantalla/.test(texto($(w,'.qrMsg'))));
assert.equal(texto($(w,'.qrIni')),'Abrir cámara');assert.equal($(w,'.qrIni').hidden,false);
click(w,$(w,'.qrIni'));
await hasta(()=>$(w,'.qrVisor:not([hidden])'));
const OTRO='NQ1.c1.principal.1796000020.'+'c'.repeat(32)+'.'+'d'.repeat(32);
w.__escaneado='https://app.nuvoor.mx/#nqr='+encodeURIComponent(OTRO);
await hasta(()=>$(w,'.qrExito'));
assert.equal(llamadas(w,'nuvoor_qr_canjear')[1][1].p_token,OTRO,'del QR con liga saca el código');
w.NuvoorCheckin._cierra();w.close();

/* 4) el dueño abre la liga: avisa y no registra nada */
w=pagina('#nqr='+encodeURIComponent(TOKEN));
cli=cliente(w,n=>n==='nuvoor_qr_estado'?{data:{ok:true,activo:true,dueno:true,requiere:false}}:null);
await w.NuvoorCheckin.guardia({client:cli,cuenta:'c1',aparato:'a1',mensaje:t=>w.__mensajes.push(t)});
await hasta(()=>w.__mensajes.length);
assert.match(w.__mensajes[0],/para el personal/);assert.equal(llamadas(w,'nuvoor_qr_canjear').length,0);assert.equal($(w,'.qrOv'),null);
w.NuvoorCheckin._cierra();w.close();

/* 5) pantalla de entrada: reloj grande, QR con liga, teclado de número + PIN + foto */
w=pagina();
let emitidos=0,respuesta=null;
const kiosCli=(w,extra=()=>null)=>cliente(w,(n,a)=>{
  if(n==='nuvoor_entrada_disponible')return {data:true};
  if(n==='nuvoor_qr_emitir'){emitidos++;return {data:{ok:true,nonce:'n'+emitidos,vigenciaSeg:20,token:TOKEN}};}
  if(n==='nuvoor_qr_token_estado')return {data:{usado:false}};
  if(n==='nuvoor_entrada_checar')return {data:respuesta(a)};
  return extra(n,a);
});
let h=await w.NuvoorCheckin.estacion({client:kiosCli(w),cuenta:'c1',negocio:'Taller QA',terminal:TERM,abrirPuerta:()=>{}});
assert.ok(h);
await hasta(()=>w.__qrTexto);
assert.match(w.__qrTexto,/^https:\/\/app\.nuvoor\.mx\/index\.html#nqr=NQ1\.c1\.principal\./,'el QR lleva la liga a esta misma app');
assert.equal(decodeURIComponent(w.__qrTexto.split('#nqr=')[1]),TOKEN);
assert.match(texto($(w,'.qrHora')),/^\d{1,2}:\d{2}:\d{2}/,'reloj con segundos');
assert.ok(texto($(w,'.qrDia')).length>8);
assert.equal($(w,'.qrPad').hidden,false);assert.equal($(w,'.qrPin').hidden,true,'con teclado no hace falta el botón de PIN de la puerta');
assert.equal(texto($(w,'.qrModo')),'Reloj checador');assert.equal(texto($(w,'.qrX')),'Cerrar');
await hasta(()=>$(w,'footer .qrTest video'));assert.deepEqual(w.__camaras,['user'],'la cámara frontal queda encendida para las fotos');
assert.match(texto($(w,'.qrTest')),/toma tu foto al checar/);
/* número 12 con botones y PIN con el teclado físico */
const k=d=>click(w,$(w,'.qrTeclas [data-k="'+d+'"]'));
k('ok');assert.match(texto($(w,'.qrPadMsg')),/Escribe tu número/);
k('1');k('2');assert.equal(texto($(w,'.qrNumV')),'12');
k('ok');assert.ok($(w,'.qrCampo[data-campo="pin"]').classList.contains('act'));assert.equal(texto($(w,'[data-k="ok"]')),'Checar');
for(const d of '111')tecla(w,d);tecla(w,'Enter');assert.match(texto($(w,'.qrPadMsg')),/de 4 a 12/);
tecla(w,'1');assert.equal(texto($(w,'.qrPinV')),'••••');
respuesta=a=>({ok:true,nombre:'Zoe',accion:'entrada',instante:'2026-12-16T14:51:00Z'});
tecla(w,'Enter');
await hasta(()=>/Zoe · Entrada/.test(texto($(w,'.qrFlash'))));
assert.deepEqual(llamadas(w,'nuvoor_entrada_checar')[0][1],{p_cuenta:'c1',p_terminal:TERM,p_numero:12,p_pin:'1111',p_foto:'data:image/jpeg;base64,QUFB',p_accion:null});
assert.match(texto($(w,'.qrRec')),/8:51.*Zoe.*Entrada/);
assert.equal(texto($(w,'.qrNumV')),'—','se limpia para la siguiente persona');assert.equal(texto($(w,'.qrPinV')),'');
/* dos opciones: pregunta y manda la elegida */
respuesta=a=>a.p_accion?{ok:true,nombre:'Zoe',accion:a.p_accion,instante:'2026-12-16T19:02:00Z'}:{ok:false,codigo:'elegir',elegir:['comida_salida','salida'],nombre:'Zoe'};
k('1');k('2');k('ok');for(const d of '1111')k(d);k('ok');
await hasta(()=>!$(w,'.qrElegir').hidden);
assert.match(texto($(w,'.qrElegir')),/Hola, Zoe\. ¿Qué vas a marcar\?\s*Salida a comer\s*Salida\s*Cancelar/);
assert.equal($(w,'.qrTeclas').hidden,true);
click(w,$(w,'[data-elige="comida_salida"]'));
await hasta(()=>/Zoe · Salida a comer/.test(texto($(w,'.qrFlash'))));
assert.equal(llamadas(w,'nuvoor_entrada_checar').at(-1)[1].p_accion,'comida_salida');
assert.equal($(w,'.qrTeclas').hidden,false);
/* PIN equivocado: mensaje del servidor y se limpia */
respuesta=()=>({ok:false,codigo:'pin',error:'Número o PIN incorrecto.'});
k('5');k('ok');for(const d of '0000')k(d);k('ok');
await hasta(()=>/Número o PIN incorrecto/.test(texto($(w,'.qrPadMsg'))));assert.equal(texto($(w,'.qrNumV')),'—');
/* Borrar en el PIN vacío regresa al número */
k('7');k('ok');k('borrar');assert.ok($(w,'.qrCampo[data-campo="numero"]').classList.contains('act'));k('borrar');assert.equal(texto($(w,'.qrNumV')),'—');
/* fuera de la pantalla de entrada, Escape cierra */
tecla(w,'Escape');assert.equal($(w,'.qrEst'),null);assert.ok(w.__camaraParada>=1);
w.close();

/* 6) sin el check-in con QR activo: queda sólo el reloj y el teclado */
w=pagina();
h=await w.NuvoorCheckin.estacion({client:cliente(w,n=>n==='nuvoor_entrada_disponible'?{data:true}:n==='nuvoor_qr_emitir'?{data:null,error:{code:'42501',message:'El check-in con QR no está activo.'}}:null),cuenta:'c1',terminal:TERM});
await hasta(()=>$(w,'.qrCol')&&$(w,'.qrCol').hidden);
assert.equal($(w,'.qrPad').hidden,false);assert.equal(texto($(w,'.qrEstado')),'');
h.cierra();w.close();

/* 7) sin SQL 66 o sin checador autorizado: el reloj con QR de siempre, sin teclado y sin cámara */
w=pagina();
h=await w.NuvoorCheckin.estacion({client:cliente(w,n=>n==='nuvoor_qr_emitir'?{data:{ok:true,nonce:'x',token:TOKEN}}:null),cuenta:'c1',terminal:TERM,abrirPuerta:()=>{}});
await espera(300);assert.equal($(w,'.qrPad').hidden,true);assert.equal($(w,'.qrPin').hidden,false);assert.equal(w.__camaras,undefined);
h.cierra();
h=await w.NuvoorCheckin.estacion({client:kiosCli(w),cuenta:'c1'});
await espera(200);assert.equal($(w,'.qrPad').hidden,true);
assert.equal(llamadas(w,'nuvoor_entrada_disponible').length,1,'sin checador ni pregunta por el SQL 66');
h.cierra();w.close();

/* 8) modo pantalla de entrada: Escape no la cierra; salir pide el PIN de gerencia; al recargar se vuelve a abrir */
w=pagina();
w.localStorage.setItem('nuvoor_entrada_c1','1');
let pinBueno='9999';
const k8=kiosCli(w,(n,a)=>{
  if(n==='nuvoor_entrada_salir')return {data:a.p_pin===pinBueno?{ok:true}:{ok:false,error:'PIN de gerencia incorrecto.'}};
  if(n==='nuvoor_qr_estado')return {data:{ok:true,activo:true,dueno:true,requiere:false}};
});
await w.NuvoorCheckin.guardia({client:k8,cuenta:'c1',aparato:'a1',terminal:TERM,negocio:'Taller QA',mensaje:t=>w.__mensajes.push(t)});
await hasta(()=>$(w,'.qrEst .qrPad:not([hidden])'));
assert.equal(texto($(w,'.qrModo')),'Pantalla de entrada');assert.equal(texto($(w,'.qrX')),'Salir');
assert.match(texto($(w,'.qrNota')),/entrada, comida o salida/);
tecla(w,'Escape');assert.ok($(w,'.qrEst'),'Escape no la cierra');
/* teclear con Enter no abre «Salir» */
tecla(w,'3');tecla(w,'Enter');assert.equal($(w,'.qrSalir'),null);assert.ok($(w,'.qrCampo[data-campo="pin"]').classList.contains('act'));
click(w,$(w,'.qrX'));await hasta(()=>$(w,'.qrSalir input'));
$(w,'.qrSalir input').value='1234';click(w,$(w,'.qrSalir [data-s="si"]'));
await hasta(()=>/incorrecto/.test(texto($(w,'.qrSalir .qrPadMsg'))));assert.ok($(w,'.qrEst'));
assert.equal(w.localStorage.getItem('nuvoor_entrada_c1'),'1');
$(w,'.qrSalir input').value='9999';$(w,'.qrSalir input').dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
await hasta(()=>!$(w,'.qrEst'));
assert.equal(w.localStorage.getItem('nuvoor_entrada_c1'),null);assert.match(w.__mensajes.at(-1),/ya no es pantalla de entrada/);
/* sin la marca, guardia ya no la abre */
await w.NuvoorCheckin.guardia({client:k8,cuenta:'c1',aparato:'a2',terminal:TERM});await espera(200);assert.equal($(w,'.qrEst'),null);
w.NuvoorCheckin._cierra();w.close();

/* 9) el dueño: sección «Pantalla de entrada» con números; el botón deja el aparato como pantalla de entrada */
const qrCfg={ok:true,activo:true,ubicado:true,lat:19.7,lng:-101.18,radio:60,selfie:true,remotos:[]};
const lista=[{persona:'p-ana',nombre:'Ana',numero:1,tienePin:true},{persona:'p-beto',nombre:'Beto',numero:2,tienePin:false}];
w=pagina();
const adm=kiosCli(w,(n,a)=>{
  if(n==='nuvoor_qr_config_leer')return {data:qrCfg};
  if(n==='nuvoor_entrada_numeros')return {data:lista};
  if(n==='nuvoor_entrada_cambiar_numero')return {data:a.p_numero===1?{ok:false,error:'Ese número ya lo tiene otra persona.'}:{ok:true,numero:a.p_numero}};
});
w.NuvoorCheckin.admin($(w,'#asis'),{client:adm,cuenta:'c1',negocio:'Taller QA',terminal:TERM,mensaje:t=>w.__mensajes.push(t),equipo:()=>[]});
await hasta(()=>$(w,'.qrEnt'));
const ent=()=>texto($(w,'.qrEnt'));
assert.match(ent(),/Pantalla de entrada/);assert.match(ent(),/Números del personal \(2\)/);assert.match(ent(),/1 persona no tiene PIN/);
assert.match(ent(),/Beto Sin PIN/);
const inp=$(w,'[data-ent-num="p-beto"]');inp.value='15';inp.dispatchEvent(new w.Event('change',{bubbles:true}));
await hasta(()=>w.__mensajes.includes('Número guardado.'));
assert.deepEqual(llamadas(w,'nuvoor_entrada_cambiar_numero')[0][1],{p_cuenta:'c1',p_persona:'p-beto',p_numero:15});
const inp2=$(w,'[data-ent-num="p-beto"]');inp2.value='1';inp2.dispatchEvent(new w.Event('change',{bubbles:true}));
await hasta(()=>w.__mensajes.includes('Ese número ya lo tiene otra persona.'));
click(w,$(w,'[data-ent="kiosco"]'));
await hasta(()=>$(w,'.qrEst .qrPad:not([hidden])'));
assert.equal(texto($(w,'.qrModo')),'Pantalla de entrada');assert.equal(w.localStorage.getItem('nuvoor_entrada_c1'),'1');
w.close();
/* sin checador autorizado: explica el paso que falta; sin SQL 66: avisa; en Restaurante (sin dato de checador): no aparece */
w=pagina();
w.NuvoorCheckin.admin($(w,'#asis'),{client:kiosCli(w,n=>n==='nuvoor_qr_config_leer'?{data:qrCfg}:n==='nuvoor_entrada_numeros'?{data:lista}:null),cuenta:'c1',terminal:null,equipo:()=>[]});
await hasta(()=>$(w,'.qrEnt'));assert.match(texto($(w,'.qrEnt')),/Primero toca «Usar este aparato como checador»/);assert.equal($(w,'[data-ent="kiosco"]'),null);
w.close();
w=pagina();
w.NuvoorCheckin.admin($(w,'#asis'),{client:cliente(w,n=>n==='nuvoor_qr_config_leer'?{data:qrCfg}:null),cuenta:'c1',terminal:TERM,equipo:()=>[]});
await hasta(()=>/SQL 66/.test(texto($(w,'.qrEnt'))));
w.close();
w=pagina();
w.NuvoorCheckin.admin($(w,'#asis'),{client:kiosCli(w,n=>n==='nuvoor_qr_config_leer'?{data:qrCfg}:null),cuenta:'c1',equipo:()=>[]});
await hasta(()=>/SQL 64|Seguridad del reloj/.test(texto($(w,'.qrAdm'))));await espera(200);
assert.equal($(w,'.qrEnt'),null);assert.equal(llamadas(w,'nuvoor_entrada_numeros').length,0);
w.close();
console.log('Pantalla de entrada (pantallas): QR con liga, reloj grande, número + PIN + foto, salir con PIN y números del personal: OK');
