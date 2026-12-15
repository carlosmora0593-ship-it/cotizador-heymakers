/* Checador seguro (pantallas, SQL 64): por revisar en el celular, foto de testigo en la pantalla del negocio,
   «Seguridad del reloj» del dueño y «Mi semana» de la persona. Sin el SQL 64 no cambia nada.
   Corre con jsdom (sin navegador): JSDOM_MODULE apunta a jsdom si no está en tmp/. */
import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import {fileURLToPath,pathToFileURL} from 'node:url';
const aqui=path.dirname(fileURLToPath(import.meta.url)),pub=path.join(aqui,'../public');
const {JSDOM}=await import(process.env.JSDOM_MODULE||'../tmp/jsdom/node_modules/jsdom/lib/api.js');
const js=fs.readFileSync(path.join(pub,'personal/checkin.js'),'utf8');
const sumaHoy=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City'}).format(new Date());
const espera=ms=>new Promise(r=>setTimeout(r,ms));
async function hasta(fn,ms=4000){const t0=Date.now();for(;;){const v=fn();if(v)return v;if(Date.now()-t0>ms)throw Error('No llegó a tiempo: '+fn);await espera(30);}}

function pagina(){
  const dom=new JSDOM('<!doctype html><body><main id="pos">Herramientas</main><section id="asis"></section></body>',{url:pathToFileURL(path.join(pub,'index.html')).href,runScripts:'dangerously',resources:'usable',pretendToBeVisual:true});
  const w=dom.window;
  w.HTMLMediaElement.prototype.play=function(){return Promise.resolve();};
  Object.defineProperty(w.HTMLVideoElement.prototype,'videoWidth',{get(){return this.srcObject?640:0;}});
  Object.defineProperty(w.HTMLVideoElement.prototype,'videoHeight',{get(){return this.srcObject?480:0;}});
  w.HTMLCanvasElement.prototype.getContext=function(){return {drawImage(){},getImageData(){return {data:[]};}};};
  w.HTMLCanvasElement.prototype.toDataURL=function(){return 'data:image/jpeg;base64,QUFB';};
  w.URL.createObjectURL=()=>'blob:qa';w.URL.revokeObjectURL=()=>{};
  w.HTMLAnchorElement.prototype.click=function(){w.__descarga=this.download;};
  const pista={stop(){w.__camaraParada=(w.__camaraParada||0)+1;}};
  Object.defineProperty(w.navigator,'mediaDevices',{value:{getUserMedia:async c=>{w.__camaras=(w.__camaras||[]).concat([c.video&&c.video.facingMode&&c.video.facingMode.ideal]);return {getTracks:()=>[pista]};}}});
  Object.defineProperty(w.navigator,'geolocation',{value:{getCurrentPosition:(ok,no)=>no&&no({code:1}),watchPosition:()=>1,clearWatch(){}}});
  w.BarcodeDetector=class{static async getSupportedFormats(){return ['qr_code'];}async detect(){return w.__escaneado?[{rawValue:w.__escaneado}]:[];}};
  const s=w.document.createElement('script');s.textContent=js;w.document.body.append(s);
  w.NuvoorCheckin.libBase=pathToFileURL(path.join(pub,'vendor'))+'/';
  w.__llamadas=[];w.__mensajes=[];
  return w;
}
const cliente=(w,fn)=>({rpc:async(n,a)=>{w.__llamadas.push([n,a&&JSON.parse(JSON.stringify(a))]);const r=await fn(n,a);return r||{data:null,error:{code:'PGRST202',message:'Could not find the function'}};}});
const llamadas=(w,n)=>w.__llamadas.filter(x=>x[0]===n);
const texto=el=>(el&&el.textContent||'').replace(/\s+/g,' ').trim();
const click=(w,el)=>{assert.ok(el,'falta el botón');el.dispatchEvent(new w.MouseEvent('click',{bubbles:true}));};
const qrCfg={ok:true,activo:true,ubicado:true,lat:19.7,lng:-101.18,radio:60,selfie:true,remotos:[]};

/* 1) dueño sin SQL 64: el reloj con QR sigue igual y sólo avisa que falta el SQL */
let w=pagina();
w.NuvoorCheckin.admin(w.document.getElementById('asis'),{client:cliente(w,n=>n==='nuvoor_qr_config_leer'?{data:qrCfg}:null),cuenta:'c1',mensaje:t=>w.__mensajes.push(t),equipo:()=>[]});
await hasta(()=>/SQL 64/.test(texto(w.document.querySelector('.qrSeg'))));
assert.match(texto(w.document.querySelector('.qrAdm')),/Activado/);
assert.equal(w.document.querySelectorAll('[data-sg]').length,0);
w.close();

/* 2) dueño con SQL 64: ajustes, por revisar, fotos, anular con motivo, celular, reclamo y bitácora */
w=pagina();
const rev={ok:true,checadas:[{id:'k1',persona:'p-beto',nombre:'Beto',instante:'2026-12-15T15:02:00Z',tipo:'entrada',momento:'entrada',origen:'qr-selfie',motivos:['sin_gps','otra_red'],foto:true,testigo:true}],
  celulares:[{id:'m1',persona:'p-ana',nombre:'Ana',motivo:'celular_nuevo',creado:'2026-12-15T14:00:00Z'}],
  reclamos:[{id:'a1',persona:'p-lety',nombre:'Lety',semana:'2026-12-07',nota:'El martes salí a las 6',instante:'2026-12-14T20:00:00Z'}]};
let verif={ok:true,total:42,ultimoSello:'ab12cd34ef56ab12cd34ef56ab12cd34ef56ab12cd34ef56ab12cd34ef56ab12'};
w.NuvoorCheckin.admin(w.document.getElementById('asis'),{client:cliente(w,(n,a)=>{
  if(n==='nuvoor_qr_config_leer')return {data:qrCfg};
  if(n==='nuvoor_seguro_config')return {data:Object.assign({ok:true,testigo:true,redLocal:true,celularUnico:true,pendientes:3},a.p_datos||{})};
  if(n==='nuvoor_seguro_revisar')return {data:rev};
  if(n==='nuvoor_seguro_fotos')return {data:{ok:true,selfie:'data:image/jpeg;base64,U0VMRklF',testigo:'data:image/jpeg;base64,VEVTVElHTw=='}};
  if(n==='nuvoor_seguro_resolver'||n==='nuvoor_seguro_celular'||n==='nuvoor_seguro_reclamo_atendido')return {data:{ok:true}};
  if(n==='nuvoor_seguro_verificar')return {data:verif};
  if(n==='nuvoor_seguro_bitacora')return {data:a.p_antes?[]:[{n:2,evento:'alta',instante:'2026-12-15T15:02:01Z',nombre:'Beto',tipo:'entrada',momento:'entrada',hora:'2026-12-15T15:02:00Z',origen:'qr-selfie',revision:'pendiente',sello:'ff'},{n:1,evento:'alta',instante:'2026-12-15T14:00:01Z',nombre:'Ana',tipo:'entrada',momento:'entrada',hora:'2026-12-15T14:00:00Z',origen:'qr-gps',revision:null,sello:'ee'}]};
}),cuenta:'c1',mensaje:t=>w.__mensajes.push(t),equipo:()=>[]});
await hasta(()=>w.document.querySelector('[data-sg="aprobar"]'));
const seg=()=>w.document.querySelector('.qrSeg');
assert.match(texto(seg()),/Por revisar ?3/);
assert.match(texto(seg()),/Beto · Entrada/);assert.match(texto(seg()),/no se pudo usar el GPS, no estaba en el wifi del local/);
assert.match(texto(seg()),/Ana · Celular nuevo/);assert.match(texto(seg()),/Lety dice que su semana .* no cuadra: «El martes salí a las 6»/);
assert.equal(w.document.querySelector('[data-sg-opt="testigo"]').checked,true);
/* ver fotos */
click(w,w.document.querySelector('[data-sg="fotos"]'));
await hasta(()=>w.document.querySelectorAll('.qrSeg .fotos img').length===2);
assert.deepEqual(llamadas(w,'nuvoor_seguro_fotos')[0][1],{p_cuenta:'c1',p_checada:'k1'});
/* anular pide motivo */
click(w,w.document.querySelector('[data-sg="anular1"]'));
await hasta(()=>w.document.querySelector('[data-sg-motivo="k1"]'));
assert.equal(w.document.activeElement,w.document.querySelector('[data-sg-motivo="k1"]'),'el motivo queda listo para escribir');
click(w,w.document.querySelector('[data-sg="anular"]'));await espera(50);
assert.equal(llamadas(w,'nuvoor_seguro_resolver').length,0);assert.match(w.__mensajes.at(-1),/por qué la anulas/);
w.document.querySelector('[data-sg-motivo="k1"]').value='No estaba en el local';
click(w,w.document.querySelector('[data-sg="anular"]'));
await hasta(()=>llamadas(w,'nuvoor_seguro_resolver').length===1);
assert.deepEqual(llamadas(w,'nuvoor_seguro_resolver')[0][1],{p_cuenta:'c1',p_checada:'k1',p_accion:'anular',p_motivo:'No estaba en el local'});
await hasta(()=>w.__mensajes.includes('Checada anulada.'));
/* aprobar celular y reclamo atendido */
await hasta(()=>w.document.querySelector('[data-sg="celOk"]:not([disabled])'));
click(w,w.document.querySelector('[data-sg="celOk"]'));
await hasta(()=>llamadas(w,'nuvoor_seguro_celular').length===1);assert.deepEqual(llamadas(w,'nuvoor_seguro_celular')[0][1],{p_cuenta:'c1',p_id:'m1',p_accion:'aprobar'});
await hasta(()=>w.document.querySelector('[data-sg="reclamo"]:not([disabled])'));
click(w,w.document.querySelector('[data-sg="reclamo"]'));
await hasta(()=>llamadas(w,'nuvoor_seguro_reclamo_atendido').length===1);
/* apagar la foto de testigo */
await hasta(()=>w.document.querySelector('[data-sg-opt="testigo"]:not([disabled])'));
const chk=w.document.querySelector('[data-sg-opt="testigo"]');chk.checked=false;chk.dispatchEvent(new w.Event('change',{bubbles:true}));
await hasta(()=>llamadas(w,'nuvoor_seguro_config').some(x=>x[1].p_datos&&x[1].p_datos.testigo===false));
/* verificar la bitácora: completa y rota */
await hasta(()=>w.document.querySelector('[data-sg="verificar"]:not([disabled])'));
click(w,w.document.querySelector('[data-sg="verificar"]'));
await hasta(()=>/La bitácora está completa: 42 renglones/.test(texto(seg())));assert.match(texto(seg()),/ab12cd34ef56ab12…/);
verif={ok:false,total:7,rotaEn:8,instante:'2026-12-15T16:00:00Z'};
click(w,w.document.querySelector('[data-sg="verificar"]'));
await hasta(()=>/no cuadra desde el renglón 8/.test(texto(seg())));
/* descargar CSV */
click(w,w.document.querySelector('[data-sg="csv"]'));
await hasta(()=>w.__descarga);assert.match(w.__descarga,/^bitacora-asistencias-\d{4}-\d{2}-\d{2}\.csv$/);
await hasta(()=>w.__mensajes.some(m=>/Bitácora descargada \(2 renglones\)/.test(m)));
/* el personal no ve nada de esto: sólo el dueño abre admin() y la base lo vuelve a revisar */
w.close();

/* 3) Mi semana: horas, confirmar y «algo no cuadra» */
w=pagina();
let acuse=null;
const semana={ok:true,semana:'2026-12-14',nombre:'Ana',checadas:[
  {id:'1',instante:'2026-12-14T14:58:00Z',tipo:'entrada',momento:'entrada'},{id:'2',instante:'2026-12-14T23:00:00Z',tipo:'salida',momento:'salida'},
  {id:'3',instante:'2026-12-15T15:02:00Z',tipo:'entrada',momento:'entrada',revision:'pendiente'},{id:'4',instante:'2026-12-15T19:00:00Z',tipo:'salida',momento:'comida_salida'},
  {id:'5',instante:'2026-12-15T20:00:00Z',tipo:'entrada',momento:'comida_regreso'},{id:'6',instante:'2026-12-15T23:30:00Z',tipo:'salida',momento:'salida'},
  {id:'7',instante:'2026-12-16T15:00:00Z',tipo:'entrada',momento:'entrada',anulada:true}]};
const cli=cliente(w,(n,a)=>{
  if(n==='nuvoor_seguro_mi_semana')return {data:Object.assign({},semana,{semana:a.p_semana||semana.semana,checadas:a.p_semana&&a.p_semana!==semana.semana?[]:semana.checadas,acuse})};
  if(n==='nuvoor_seguro_acuse'){acuse={estado:a.p_estado,nota:a.p_nota,instante:'2026-12-15T23:40:00Z',atendido:false};return {data:{ok:true}};}
});
w.NuvoorCheckin.miSemana({client:cli,cuenta:'c1',aparato:'a1',mensaje:t=>w.__mensajes.push(t)});
await hasta(()=>w.document.querySelector('.qrSem [data-s="confirmar"]'));
const sem=()=>texto(w.document.querySelector('.qrSem'));
assert.match(sem(),/Total: 15\.5 h/,'8 h el lunes + 4 h y 3.5 h el martes; la anulada no cuenta');
assert.match(sem(),/por revisar/);assert.doesNotMatch(sem(),/mié/i,'la anulada no se lista');
assert.equal(w.document.querySelector('.qrSem [data-s="sig"]').disabled,sumaHoy()<'2026-12-21','no hay semana siguiente si es la actual');
click(w,w.document.querySelector('.qrSem [data-s="reclamar"]'));
await hasta(()=>w.document.querySelector('.qrSem textarea'));
click(w,w.document.querySelector('.qrSem [data-s="enviar"]'));
await hasta(()=>/Cuéntanos qué no cuadra/.test(sem()));assert.equal(llamadas(w,'nuvoor_seguro_acuse').length,0);
w.document.querySelector('.qrSem textarea').value='El martes salí a las 6';
click(w,w.document.querySelector('.qrSem [data-s="enviar"]'));
await hasta(()=>/Avisaste que algo no cuadra: «El martes salí a las 6»/.test(sem()));
assert.deepEqual(llamadas(w,'nuvoor_seguro_acuse')[0][1],{p_cuenta:'c1',p_aparato:'a1',p_semana:'2026-12-14',p_estado:'reclamada',p_nota:'El martes salí a las 6'});
click(w,w.document.querySelector('.qrSem [data-s="ant"]'));
await hasta(()=>/No tienes checadas esta semana/.test(sem()));assert.equal(llamadas(w,'nuvoor_seguro_mi_semana').at(-1)[1].p_semana,'2026-12-07');
assert.equal(w.document.querySelector('.qrSem [data-s="confirmar"]').disabled,true,'sin checadas no hay qué confirmar');
w.document.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape'}));assert.equal(w.document.querySelector('.qrSem'),null,'Escape cierra');
/* sin SQL 64 avisa y no truena */
w.NuvoorCheckin.miSemana({client:cliente(w,()=>null),cuenta:'c1',aparato:'a1'});
await hasta(()=>/todavía no está activa/.test(sem()));
w.close();

/* 4) celular: checada por revisar y celular nuevo; el botón «Mi semana» sólo aparece con el SQL 64 */
w=pagina();
let marcado=false;
const TOKEN='NQ1.c1.principal.1796000000.'+'a'.repeat(32)+'.'+'b'.repeat(32);
const estado=()=>({ok:true,activo:true,requiere:!marcado,opciones:marcado?['comida_salida','salida']:['entrada'],racha:0,selfie:true,persona:'p1',nombre:'Ana',ultima:marcado?{tipo:'entrada',momento:'entrada',instante:'2026-12-15T15:00:00Z'}:null});
const celCli=cliente(w,(n,a)=>{
  if(n==='nuvoor_qr_estado')return {data:estado()};
  if(n==='nuvoor_seguro_disponible')return {data:true};
  if(n==='nuvoor_qr_canjear'){
    if(!a.p_selfie)return {data:{ok:false,codigo:'sin_ubicacion',necesitaSelfie:true,error:'No pudimos confirmar que estás en el negocio.'}};
    marcado=true;return {data:{ok:true,nombre:'Ana',accion:'entrada',origen:'qr-selfie',racha:1,requiere:false,revision:'pendiente',motivos:['sin_gps','otra_red','celular_nuevo'],celular:'pendiente'}};
  }
});
await w.NuvoorCheckin.guardia({client:celCli,cuenta:'c1',aparato:'a1',mensaje:t=>w.__mensajes.push(t)});
await hasta(()=>w.document.querySelector('.qrOv .qrFoto:not([hidden])'));   /* sin GPS: pide selfie con la cámara frontal */
assert.match(texto(w.document.querySelector('.qrMsg')),/selfie rápida; tu checada quedará para que la revise tu encargado/);
click(w,w.document.querySelector('.qrFoto'));
await hasta(()=>w.document.querySelector('.qrVisor:not([hidden])'));
w.__escaneado=TOKEN;
await hasta(()=>w.document.querySelector('.qrExito'));
const ex=texto(w.document.querySelector('.qrExito'));
assert.match(ex,/¡Listo, Ana!/);assert.match(ex,/Quedó registrada y tu encargado la va a revisar porque no se pudo usar el GPS, no estaba en el wifi del local, checó desde un celular nuevo\./);
assert.match(ex,/también tiene que aprobar este celular/);
assert.ok(w.document.querySelector('.qrExito.rev'));assert.equal(w.__mensajes.at(-1),'Check-in registrado, por revisar.');
assert.deepEqual(w.__camaras.slice(0,1),['user'],'la selfie usa la cámara frontal');
/* ya marcó: el botón de la barra abre el escáner sin bloqueo, con «Mi semana» */
await hasta(()=>!w.document.querySelector('.qrExito'),9000);
await hasta(()=>w.document.querySelector('.qrChip'));
click(w,w.document.querySelector('.qrChip'));
await hasta(()=>w.document.querySelector('.qrSemB:not([hidden])'));
click(w,w.document.querySelector('.qrSemB'));
await hasta(()=>w.document.querySelector('.qrSem'));
assert.equal(w.document.querySelector('.qrOv .qrVisor'),null,'se cerró el escáner');
w.NuvoorCheckin._cierra();w.close();

/* 5) pantalla del negocio: con testigo prendido abre la cámara frontal, avisa y manda la foto del código usado */
w=pagina();
let usado=false,emitidos=0;
const est=cliente(w,(n,a)=>{
  if(n==='nuvoor_qr_emitir'){emitidos++;return {data:{ok:true,nonce:'n'+emitidos,vigenciaSeg:20,testigo:true,token:'NQ1.c1.principal.1796000000.'+String(emitidos).padStart(32,'0')+'.'+'c'.repeat(32)}};}
  if(n==='nuvoor_qr_token_estado')return {data:usado&&a.p_nonce==='n1'?{usado:true,nombre:'Ana'}:{usado:false}};
  if(n==='nuvoor_qr_testigo')return {data:{ok:true}};
});
const h=await w.NuvoorCheckin.estacion({client:est,cuenta:'c1',negocio:'Taller QA'});
assert.ok(h,'la pantalla abrió (cargó el generador de QR)');
await hasta(()=>w.document.querySelector('.qrTest video'));
assert.match(texto(w.document.querySelector('.qrPie')),/esta pantalla toma una foto de testigo/);
assert.match(texto(w.document.querySelector('.qrTest')),/Foto de testigo al checar/);
usado=true;
await hasta(()=>llamadas(w,'nuvoor_qr_testigo').length===1,4000);
assert.deepEqual(llamadas(w,'nuvoor_qr_testigo')[0][1],{p_cuenta:'c1',p_nonce:'n1',p_foto:'data:image/jpeg;base64,QUFB'});
await hasta(()=>/Ana marcó/.test(texto(w.document.querySelector('.qrFlash'))));
await hasta(()=>emitidos>=2);
h.cierra();assert.ok(w.__camaraParada>=1,'al cerrar se apaga la cámara');
w.close();
/* sin testigo (o sin SQL 64): no se abre la cámara */
w=pagina();
const h2=await w.NuvoorCheckin.estacion({client:cliente(w,n=>n==='nuvoor_qr_emitir'?{data:{ok:true,nonce:'x',vigenciaSeg:20,token:'NQ1.c1.principal.1796000000.'+'d'.repeat(32)+'.'+'e'.repeat(32)}}:null),cuenta:'c1'});
await espera(400);assert.equal(w.document.querySelector('.qrTest'),null);assert.equal(w.__camaras,undefined);
h2.cierra();w.close();
console.log('Checador seguro (pantallas): por revisar, celular nuevo, Mi semana, foto de testigo y Seguridad del reloj: OK');
