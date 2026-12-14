// Personal · guías visuales compartidas (Imprenta, Store y Restaurant): monta el panel real con datos de prueba.
import assert from 'node:assert/strict';
import fs from 'node:fs';import http from 'node:http';import path from 'node:path';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'../tmp/categorias/playwright/package/index.mjs');
const base=path.resolve('public');
const mime={'.html':'text/html;charset=utf-8','.js':'text/javascript;charset=utf-8','.css':'text/css'};
const hoy=new Date().toLocaleDateString('en-CA',{timeZone:'America/Mexico_City'});
const PAGINA=(prod)=>`<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width"><title>x</title>
<link rel=stylesheet href="/personal/panel.css"><link rel=stylesheet href="/personal/guias.css"><style>body{font-family:system-ui;margin:20px;background:#f2f6fb}</style>
<div id=root hidden></div>
<script src="/personal/semana.js"></script><script src="/personal/semana-ui.js"></script><script src="/personal/actividades.js"></script><script src="/personal/admin.js"></script><script src="/personal/panel.js"></script><script src="/personal/guias.js"></script>
<script>
const eq=[{id:'a',nombre:'Ana',rol:'admin',activo:true,horasSemana:48},{id:'b',nombre:'Beto',rol:'${prod==='tiendita'?'vendedor':prod==='taller'?'ventas':'mesero'}',activo:true,horasSemana:48},{id:'c',nombre:'Cris',rol:'cocina',activo:true,horasSemana:48}];
const pub=[{id:'t1',fecha:'${hoy}',puesto:'gerencia',persona:'a',entrada:'09:00',salida:'17:00'},{id:'t2',fecha:'${hoy}',puesto:'servicio',persona:'',entrada:'12:00',salida:'20:00'}];
window.__rpcs=[];const client={rpc:async(n,a)=>{window.__rpcs.push(n+':'+JSON.stringify(a).slice(0,120));
 if(n==='nuvoor_personal_disponible')return{data:true,error:null};
 if(n==='nuvoor_personal_preparar')return{data:{ok:true,sinPin:false},error:null};
 if(n==='rest_personal_fase1')return{data:{ok:true,gerente:true,equipo:eq,perfiles:[],checadas:[{persona:'a',tipo:'entrada',instante:new Date().toISOString()}],solicitudes:[],prenomina:[{persona:'a',horas:8,dias:1,importe:500}],terminal:false,semana:{borrador:pub,publicado:pub,version:1,historial:[]}},error:null};
 return{data:{ok:true,lista:[]},error:null};}};
window.__p=NuvoorPersonalPanel.crear({producto:'${prod}',root:document.getElementById('root'),client:()=>client,cuenta:()=>'C1',usuario:()=>'U1',negocio:()=>'Negocio QA',admin:()=>true,puedeChecar:()=>true,visible:()=>true,notifica:()=>{}});
(()=>{const o=NuvoorPersonalGuias.estado;window.__est=[];NuvoorPersonalGuias.estado=function(x){window.__est.push(x);return o(x)}})();
__p.activar().then(()=>__p.mostrar({forzar:true}));
</script>`;
const server=http.createServer((q,r)=>{let p=decodeURIComponent(new URL(q.url,'http://x').pathname);const m=p.match(/^\/pagina-(\w+)\.html$/);if(m){r.writeHead(200,{'content-type':mime['.html']});return r.end(PAGINA(m[1]));}const f=path.join(base,p);if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end('no');}r.writeHead(200,{'content-type':mime[path.extname(f)]||'application/octet-stream'});if(f.endsWith('semana-ui.js')){return r.end(fs.readFileSync(f,'utf8').replace('}catch(e){if(!state){api.root','}catch(e){console.error("LOADERR "+e.stack);if(!state){api.root'));}fs.createReadStream(f).pipe(r);});
await new Promise(r=>server.listen(4281,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const esperados={taller:['Gerencia y caja','Ventas y mostrador','Diseño y producción'],tiendita:['Gerencia y caja','Piso de venta','Almacén'],restaurant:['Gerencia y caja','Salón y servicio','Cocina y barra']};
for(const prod of ['taller','tiendita','restaurant']){
 const ctx=await browser.newContext({viewport:{width:1100,height:900}});const page=await ctx.newPage(),errs=[];page.on('pageerror',e=>errs.push(e.message));page.on('console',m=>{if((m.type()==='error'||m.type()==='warning')&&!/404/.test(m.text()))errs.push(m.text())});
 await page.goto('http://127.0.0.1:4281/pagina-'+prod+'.html');
 await page.waitForSelector('#np-resumen .pgGuia',{timeout:6000});try{await page.waitForFunction(()=>window.__est&&window.__est.length>0,null,{timeout:4000});}catch(e){console.log('RPCS',JSON.stringify(await page.evaluate(()=>window.__rpcs)),'ST',await page.evaluate(()=>document.querySelector('[role=status]')?.textContent+'|'+document.querySelector('#np-horarios').innerText.slice(0,200)));console.log('ERRS',JSON.stringify(errs));throw e}await page.waitForTimeout(150);
 for(const t of ['resumen','equipo','asistencias','horarios','prenomina','sucursales'])assert.equal(await page.locator('#np-'+t+' > .pgGuia .pgBtn').count(),1,prod+' guía '+t);
 // Resumen: checklist con pasos y cobertura por giro
 const res=await page.locator('#np-resumen .pgGuia').innerText();
 assert.match(res,/Equipo y PIN/);assert.match(res,/Publicar horarios/);assert.match(res,/Reloj Checador/i);
 for(const n of esperados[prod])assert.match(res,new RegExp(n),prod+' área '+n);
 assert.match(res,/Cubierto/);assert.match(res,/Sin asignar/);
 assert.equal(await page.locator('#np-resumen .pgPasos li.hecho').count(),3,'los 3 pasos cumplidos se marcan');
 // alternar
 const card=page.locator('#np-resumen .pgCard');assert.equal(await card.isVisible(),true);
 await page.locator('#np-resumen .pgBtn').click();assert.equal(await card.isVisible(),false);
 await page.locator('#np-resumen .pgBtn').click();assert.equal(await card.isVisible(),true);
 // las otras pestañas
 await page.locator('[data-np-tab=asistencias]').click();await page.locator('#np-asistencias .pgBtn').click();
 assert.match(await page.locator('#np-asistencias .pgCard').innerText(),/Entrada[\s\S]*Salida/);
 await page.locator('[data-np-tab=horarios]').click();await page.locator('#np-horarios .pgBtn').click();
 assert.equal(await page.locator('#np-horarios .pgChip').count(),3);
 assert.equal(await page.locator('#np-horarios .pfPuesto[data-puesto]').count()>0,true,'colores por área en el horario');
 await page.locator('[data-np-tab=sucursales]').click();await page.locator('#np-sucursales .pgBtn').click();
 assert.match(await page.locator('#np-sucursales .pgCard').innerText(),/Maker[\s\S]*1 sucursal[\s\S]*Pro[\s\S]*4 sucursales/);
 await page.locator('#np-sucursales [data-pg-ir=resumen]').click();assert.equal(await page.locator('#np-resumen').isVisible(),true,'botón de acción navega');
 // prenómina: exportar CSV
 await page.locator('[data-np-tab=prenomina]').click();
 const [dl]=await Promise.all([page.waitForEvent('download'),page.locator('#np-prenomina [data-np=csv]').click()]);
 const csv=fs.readFileSync(await dl.path(),'utf8');assert.match(csv,/Persona,Horas,Días asistidos,Estimado/);assert.match(csv,/Ana,8,1,500\.00/);
 // la guía recuerda su estado
 await page.reload();await page.waitForSelector('#np-resumen .pgGuia');
 await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,prod+' sin desbordar en teléfono');
 
 assert.deepEqual(errs,[],prod+' errores de consola');
 console.log('Personal · guías visuales ('+prod+'): checklist, cobertura por giro, flujo, colores por área, plan y móvil: OK');await ctx.close();
}
await browser.close();server.close();
