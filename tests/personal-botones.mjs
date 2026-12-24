/* Personal con botones grandes (19 dic 2026): encabezado con lo del día y botones agrupados (Tu equipo, Pagos),
   cada sección con «‹ Personal» para regresar y el lugar reservado para «Pagar nómina».
   Corre con jsdom (sin navegador): JSDOM_MODULE apunta a jsdom si no está en tmp/. Datos de prueba, no reales. */
import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
const aqui=path.dirname(fileURLToPath(import.meta.url)),pub=path.join(aqui,'../public');
const {JSDOM}=await import(process.env.JSDOM_MODULE||'../tmp/jsdom/node_modules/jsdom/lib/api.js');
const espera=ms=>new Promise(r=>setTimeout(r,ms));
async function hasta(fn,ms=5000){const t0=Date.now();for(;;){const v=fn();if(v)return v;if(Date.now()-t0>ms)throw Error('No llegó a tiempo: '+fn);await espera(30);}}
const hoy=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City'}).format(new Date());
async function pagina({admin}){
  const dom=new JSDOM('<!doctype html><body><div id=root hidden></div></body>',{url:'https://qa.invalid/index.html',runScripts:'dangerously',pretendToBeVisual:true});
  const w=dom.window;
  for(const f of ['semana.js','semana-ui.js','actividades.js','admin.js','panel.js','guias.js']){const s=w.document.createElement('script');s.textContent=fs.readFileSync(path.join(pub,'personal',f),'utf8');w.document.body.append(s);}
  await hasta(()=>w.NuvoorPersonalPanel&&w.NuvoorPersonalGuias);
  const eq=[{id:'a',nombre:'Ana Prueba',rol:'admin',activo:true,horasSemana:48,tienePin:true},{id:'b',nombre:'Beto Prueba',rol:'ventas',activo:true,horasSemana:48,tienePin:false},{id:'c',nombre:'Cris Prueba',rol:'cocina',activo:true,horasSemana:48,tienePin:true}];
  const pub2=[{id:'t1',fecha:hoy,puesto:'gerencia',persona:'a',entrada:'09:00',salida:'17:00'},{id:'t2',fecha:hoy,puesto:'servicio',persona:'b',entrada:'12:00',salida:'20:00'}];
  const client={rpc:async(n)=>{
    if(n==='nuvoor_personal_disponible')return{data:true,error:null};
    if(n==='nuvoor_personal_preparar')return{data:{ok:true,sinPin:false},error:null};
    if(n==='rest_personal_fase1')return{data:{ok:true,gerente:admin,equipo:eq,perfiles:[],checadas:[{persona:'a',tipo:'entrada',instante:new Date().toISOString()}],solicitudes:[{estado:'Pendiente'}],prenomina:[{persona:'a',horas:8,dias:1,importe:500},{persona:'b',horas:6,dias:1,importe:0,pendiente:true}],terminal:false,semana:{borrador:pub2,publicado:pub2,version:1,historial:[]}},error:null};
    return{data:{ok:true,lista:[]},error:null};}};
  const p=w.NuvoorPersonalPanel.crear({producto:'taller',root:w.document.getElementById('root'),client:()=>client,cuenta:()=>'C1',usuario:()=>'U1',negocio:()=>'Negocio de prueba',admin:()=>admin,puedeChecar:()=>true,visible:()=>true,notifica:()=>{}});
  await p.activar();await p.mostrar({forzar:true});
  const d=w.document;
  await hasta(()=>d.querySelector('[data-np-meta="equipo"]')?.textContent.includes('personas'));
  return {w,d};
}
const visible=(el)=>!!el&&!el.hidden&&!el.closest('[hidden]');
const vista=d=>d.getElementById('root').dataset.vista;

{ // Administración
  const {w,d}=await pagina({admin:true});
  assert.equal(d.querySelector('[role=tablist]'),null,'ya no hay pestañas de texto');
  assert.deepEqual([...d.querySelectorAll('.npGrupo h2')].map(h=>h.textContent),['Tu equipo','Pagos']);
  assert.equal(d.querySelector('.npHero h1').textContent,'Tu equipo hoy','el encabezado no repite «Personal»');
  assert.equal(d.querySelector('[data-np-dato="turno"]').textContent,'1 de 3');
  assert.equal(d.querySelector('[data-np-dato="turnos"]').textContent,'2');
  assert.match(d.querySelector('[data-np-dato="nomina"]').textContent,/\$500/);
  assert.ok(visible(d.querySelector('[data-np-dato-nomina]')),'el dueño ve la nómina estimada');
  assert.equal(vista(d),'inicio');assert.ok(visible(d.getElementById('np-resumen')),'el inicio muestra el resumen');
  for(const t of ['equipo','horarios','asistencias','sucursales','prenomina'])assert.ok(visible(d.querySelector('.npTile[data-np-tab="'+t+'"]')),'botón '+t);
  assert.ok(d.querySelector('.npHero [data-np-jornada]').getAttribute('href').includes('jornada.html?cuenta=C1'),'Mi jornada lleva a la jornada');
  assert.equal(d.querySelector('[data-np-meta="equipo"]').textContent,'3 personas');
  assert.equal(d.querySelector('[data-np-aviso="equipo"]').textContent,'1 sin PIN');
  assert.equal(d.querySelector('[data-np-meta="horarios"]').textContent,'2 turnos publicados');
  assert.equal(d.querySelector('[data-np-aviso="horarios"]').textContent,'1 solicitud');
  assert.equal(d.querySelector('[data-np-meta="asistencias"]').textContent,'1 en turno ahora');
  assert.match(d.querySelector('[data-np-meta="prenomina"]').textContent,/500\.00 estimado esta semana/);
  assert.equal(d.querySelector('[data-np-aviso="prenomina"]').textContent,'Falta sueldo');
  const pronto=d.querySelector('[data-np-pronto]');
  assert.ok(visible(pronto),'Pagar nómina reservado para el dueño');assert.equal(pronto.tagName,'DIV','Pagar nómina todavía no hace nada');
  assert.match(pronto.textContent,/Pagar nómina[\s\S]*Próximamente/);
  // Entrar a una sección y regresar
  d.querySelector('.npTile[data-np-tab="equipo"]').click();
  assert.equal(vista(d),'seccion');assert.ok(visible(d.getElementById('np-equipo')));assert.ok(!visible(d.getElementById('np-resumen')));
  assert.equal(d.querySelector('[data-np-donde]').textContent,'Equipo y acceso');
  assert.equal(d.querySelector('.npTile[data-np-tab="equipo"]').getAttribute('aria-current'),'page');
  d.querySelector('.npVolver').click();
  assert.equal(vista(d),'inicio');assert.ok(visible(d.getElementById('np-resumen')));
  // Nómina con el aviso de pago directo
  d.querySelector('.npTile[data-np-tab="prenomina"]').click();
  const nom=d.getElementById('np-prenomina');
  assert.match(nom.textContent,/Nómina de la semana/);assert.match(nom.querySelector('.npProximo').textContent,/Pagar nómina[\s\S]*Próximamente/);
  assert.ok(nom.querySelector('[data-np=csv]'),'sigue el CSV');
  // Las guías siguen navegando con sus botones
  d.querySelector('.npVolver').click();
  await hasta(()=>d.querySelector('#np-resumen .pgPasos [data-pg-ir="horarios"]'));
  d.querySelector('#np-resumen .pgPasos [data-pg-ir="horarios"]').click();
  assert.ok(visible(d.getElementById('np-horarios')),'«Hacer» de la guía abre Horarios');
  w.close();
  console.log('Personal · botones (administración): grupos, datos de cada botón, entrar y regresar, Pagar nómina reservado: OK');
}
{ // Empleado
  const {w,d}=await pagina({admin:false});
  assert.ok(!visible(d.querySelector('.npTile[data-np-tab="equipo"]')),'el empleado no ve Equipo y acceso');
  assert.ok(!visible(d.querySelector('[data-np-pronto]')),'el empleado no ve Pagar nómina');
  assert.equal(d.querySelector('[data-np-meta="prenomina"]').textContent,'Tus horas y tu pago');
  assert.ok(!visible(d.querySelector('[data-np-dato-nomina]')),'el empleado no ve la nómina de todos');
  d.querySelector('.npTile[data-np-tab="prenomina"]').click();
  assert.equal(d.querySelector('#np-prenomina .npProximo'),null);
  w.close();
  console.log('Personal · botones (empleado): sin Equipo ni Pagar nómina: OK');
}
