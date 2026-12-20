// Capturas de Personal con datos de prueba (no son datos reales). Uso: node capturar.mjs <carpeta public> <prefijo> <salida>
import fs from 'node:fs';import http from 'node:http';import path from 'node:path';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE);
const [,,baseArg,prefijo,salida]=process.argv;const base=path.resolve(baseArg);fs.mkdirSync(salida,{recursive:true});
const ORIGEN=process.env.ORIGEN||'';
const hoy=new Date().toLocaleDateString('en-CA',{timeZone:'America/Mexico_City'});
const PAGINA=(admin,tema)=>`<!doctype html><html lang=es-MX data-theme="${tema}"><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Personal</title>
<link rel=stylesheet href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&display=swap">
<link rel=stylesheet href="${ORIGEN}/personal/panel.css?v=${Date.now()}"><link rel=stylesheet href="${ORIGEN}/personal/guias.css?v=${Date.now()}">
<style>:root{--bg:#EDF5FA;--surface:#fff;--surface-2:#F5FAFD;--line:#D6E0EC;--ink:#141824;--ink-2:#4E5A6B;--ink-3:#7E8B95;--accent:#4652A1;--accent-soft:#ECEEFA;--accent-ink:#fff;--warn:#96600A;--warn-soft:#FBEFD7;--white:#fff}
:root[data-theme=dark]{--bg:#0B1219;--surface:#141E27;--surface-2:#1A2731;--line:#2A3B47;--ink:#E9F0F5;--ink-2:#A6B5C0;--ink-3:#7A8894;--accent:#9AA6F0;--accent-soft:#23284A;--accent-ink:#0C1020;--warn:#F0BC62;--warn-soft:#2B2214;--white:#141E27}
body{font-family:'DM Sans',system-ui,sans-serif;margin:0;background:var(--bg);color:var(--ink)}
.barra{position:sticky;top:0;z-index:2;padding:16px 20px;background:var(--surface);border-bottom:1px solid var(--line);font:700 20px 'DM Sans',sans-serif;color:var(--accent)}
main{padding:12px;max-width:1180px;margin:0 auto}</style>
<div class=barra>Personal</div><main><div id=root hidden></div></main>
<script src="${ORIGEN}/personal/semana.js?v=${Date.now()}"></script><script src="${ORIGEN}/personal/semana-ui.js?v=${Date.now()}"></script><script src="${ORIGEN}/personal/actividades.js?v=${Date.now()}"></script><script src="${ORIGEN}/personal/admin.js?v=${Date.now()}"></script><script src="${ORIGEN}/personal/panel.js?v=${Date.now()}"></script><script src="${ORIGEN}/personal/guias.js?v=${Date.now()}"></script>
<script>
const eq=[{id:'a',nombre:'Ana Prueba',rol:'admin',activo:true,horasSemana:48,tienePin:true},{id:'b',nombre:'Beto Prueba',rol:'ventas',activo:true,horasSemana:48,tienePin:false},{id:'c',nombre:'Cris Prueba',rol:'cocina',activo:true,horasSemana:40,tienePin:true},{id:'d',nombre:'Dani Prueba',rol:'ventas',activo:true,horasSemana:30,tienePin:true}];
const pub=[{id:'t1',fecha:'${hoy}',puesto:'gerencia',persona:'a',entrada:'09:00',salida:'17:00'},{id:'t2',fecha:'${hoy}',puesto:'servicio',persona:'b',entrada:'10:00',salida:'18:00'},{id:'t3',fecha:'${hoy}',puesto:'cocina',persona:'c',entrada:'09:00',salida:'15:00'}];
const ahora=Date.now();
const client={rpc:async(n)=>{
 if(n==='nuvoor_personal_disponible')return{data:true,error:null};
 if(n==='nuvoor_personal_preparar')return{data:{ok:true,sinPin:false},error:null};
 if(n==='rest_personal_fase1')return{data:{ok:true,gerente:${admin},equipo:eq,perfiles:[],checadas:[{persona:'a',tipo:'entrada',instante:new Date(ahora-3*36e5).toISOString()},{persona:'c',tipo:'entrada',instante:new Date(ahora-2*36e5).toISOString()}],solicitudes:[{estado:'Pendiente'}],prenomina:[{persona:'a',horas:40,dias:5,importe:2600},{persona:'b',horas:32,dias:4,importe:0,pendiente:true},{persona:'c',horas:36,dias:5,importe:2100},{persona:'d',horas:24,dias:3,importe:1250}],terminal:${admin},semana:{borrador:pub,publicado:pub,version:2,historial:[]}},error:null};
 return{data:{ok:true,lista:[]},error:null};}};
window.__p=NuvoorPersonalPanel.crear({producto:'taller',root:document.getElementById('root'),client:()=>client,cuenta:()=>'C1',usuario:()=>'U1',negocio:()=>'Taller de prueba',admin:()=>${admin},puedeChecar:()=>true,visible:()=>true,notifica:()=>{},abrirPuerta:()=>{}});
__p.activar().then(()=>__p.mostrar({forzar:true}));
</script>`;
const mime={'.html':'text/html;charset=utf-8','.js':'text/javascript;charset=utf-8','.css':'text/css'};
const server=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');const m=u.pathname.match(/^\/p-(dueno|empleado)-(light|dark)\.html$/);if(m){r.writeHead(200,{'content-type':mime['.html']});return r.end(PAGINA(m[1]==='dueno',m[2]));}
 const f=path.join(base,decodeURIComponent(u.pathname));if(!f.startsWith(path.resolve(base))||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end('no');}
 r.writeHead(200,{'content-type':mime[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r);});
await new Promise(r=>server.listen(4291,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true});
const errores=[];
async function toma(nombre,{w,h,url,antes,completa=true}){
  const ctx=await browser.newContext({viewport:{width:w,height:h},deviceScaleFactor:2,locale:'es-MX',timezoneId:'America/Mexico_City'});
  const page=await ctx.newPage();page.on('pageerror',e=>errores.push(nombre+': '+e.message));page.on('console',m=>{if(m.type()==='error')errores.push(nombre+' consola: '+m.text())});
  await page.goto('http://127.0.0.1:4291'+url);
  try{await page.waitForSelector('#root:not([hidden]) #np-resumen',{timeout:15000,state:'attached'});}
  catch(e){console.log('FALLA',nombre,errores,await page.evaluate(()=>document.getElementById('root').outerHTML.slice(0,1500)));throw e;}
  await page.waitForFunction(()=>!/Cargando/.test(document.querySelector('[role=status]')?.textContent||''),null,{timeout:15000});
  await page.waitForTimeout(600);
  if(antes){await antes(page);await page.evaluate(()=>scrollTo(0,0));}
  await page.waitForTimeout(400);
  await page.screenshot({path:path.join(salida,prefijo+'-'+nombre+'.png'),fullPage:completa});
  await ctx.close();
}
const clic=sel=>async p=>{await p.locator(sel).first().click();};
const tel={w:390,h:844},pc={w:1280,h:860};
await toma('telefono-inicio',{...tel,url:'/p-dueno-light.html'});
await toma('telefono-inicio-pantalla',{...tel,url:'/p-dueno-light.html',completa:false});
if(prefijo==='despues'||prefijo==='publicado'){
  await toma('telefono-equipo',{...tel,url:'/p-dueno-light.html',antes:clic('[data-np-tab=equipo]')});
  await toma('telefono-nomina',{...tel,url:'/p-dueno-light.html',antes:clic('[data-np-tab=prenomina]')});
  await toma('telefono-oscuro',{...tel,url:'/p-dueno-dark.html',completa:false});
  await toma('telefono-empleado',{...tel,url:'/p-empleado-light.html',completa:false});
  await toma('computadora-inicio',{...pc,url:'/p-dueno-light.html',completa:false});
  await toma('computadora-nomina',{...pc,url:'/p-dueno-light.html',antes:clic('[data-np-tab=prenomina]'),completa:false});
  await toma('computadora-horarios',{...pc,url:'/p-dueno-light.html',antes:clic('[data-np-tab=horarios]'),completa:false});
}
await browser.close();server.close();
fs.writeFileSync(path.join(salida,prefijo+'-errores.txt'),errores.join('\n')||'sin errores');
console.log(prefijo,'listo',errores);
