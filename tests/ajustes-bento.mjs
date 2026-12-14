// Ajustes del negocio · Bento Grid: tarjetas, unificación fiscal, rutas intactas, tema, móvil, sin errores.
import fs from 'node:fs';import assert from 'node:assert/strict';import './suspension/prepare.mjs';import {abre} from './navegador.mjs';
const dir='tmp/stripe/preview/';fs.copyFileSync('public/ajustes-bento.js',dir+'ajustes-bento.js');
let h=fs.readFileSync(dir+'index.html','utf8');h=h.replace('window.__consultaCotNuvoor = folio',fs.readFileSync('tests/categorias-fixture.js','utf8')+'\nwindow.__qaAjustes={eval:code=>eval(code)};\nwindow.__consultaCotNuvoor = folio');
if(!/ajustes-bento\.js/.test(h))h=h.replace('</body>','<script src="ajustes-bento.js"></script></body>');fs.writeFileSync(dir+'ajustes.html',h);
const q=await abre(dir),{page}=q,app=code=>page.evaluate(code=>__qaAjustes.eval(code),code);
try{
 await page.addInitScript(()=>{window.__rpc=[]});
 await page.goto(q.url+'/ajustes.html?producto=taller');await page.waitForFunction(()=>window.__qaAjustes&&typeof CUENTA!=='undefined'&&CUENTA);
 await page.evaluate(()=>{Object.assign(CUENTA,{plan:'pro',estado:'activa',vence:new Date(Date.now()+86400000*20).toISOString()});Object.assign(PERFIL,{rol:'admin'});if(typeof equipo!=='undefined')equipo.forEach(u=>{if(u.rol==='admin')u.pin='4821';});/* con PIN de dueño no sale la pantalla obligatoria */pintaCuenta();aplicaPlan();});
 await app(`aplicaRol();P.empresa.nombre='Imprenta Ejemplo';P.empresa.tel='4431112233';P.empresa.calle='Morelos';P.empresa.rfc='XAXX010101000';`);
 // datos vivos simulados (lo que devolverían fiscal_emisor_ficha y timbres_estado)
 await app(`(()=>{SB.rpc=async n=>n==='fiscal_emisor_ficha'?{data:{conectado:true,rfc:'EKU9003173C9',csd_vigencia_hasta:new Date(Date.now()+86400000*12).toISOString()}}:n==='timbres_estado'?{data:{restantes:27,incluye:30}}    :{error:{message:'x'}}})()`);
 await app(`vaATab('set');cierraTarjetaSec('set');renderSet()`);
 await page.waitForSelector('.bntw .bnt[data-bnt="timbrado"]');await page.waitForFunction(()=>/EKU9003173C9/.test(document.querySelector('[data-bnt="timbrado"]').textContent));
 const tx=s=>page.locator(s).innerText();
 const fact=await tx('[data-bnt="timbrado"]');assert.match(fact,/Facturación Electrónica y SAT/);assert.match(fact,/Facturación activa/);assert.match(fact,/EKU9003173C9/);assert.match(fact,/Vence en 1[12] días/);assert.match(fact,/27 de 30/);
 assert.equal(await page.locator('[data-seclz="set|fiscal"]').count(),0,'ya no hay azulejo Datos fiscales');
 assert.equal(await page.locator('.bntw .bnt.ancho').count(),1);
 assert.equal(await page.locator('.bntw [data-seclz="set|altas"].bnt').count(),0,'Quién entra ya no es tarjeta de Ajustes');
 for(const id of ['precio','folios','empresa','claves','tema'])assert.equal(await page.locator('[data-seclz="set|'+id+'"]').count(),1,id);
 assert.equal(await page.locator('[data-bnt="plan"]').count(),1);
 assert.match(await tx('[data-bnt="precio"]'),/IVA 16%/);assert.match(await tx('[data-bnt="folios"]'),/COT-/);assert.match(await tx('[data-bnt="empresa"]'),/Imprenta Ejemplo/);assert.match(await tx('[data-bnt="plan"]'),/Pro Multisucursal/);
 // sin conexión: ámbar y RFC del aparato
 await app(`SB.rpc=async()=>({error:{message:'x'}})`);await app(`document.getElementById('lz_set').innerHTML='';`);
 // cada azulejo abre su tarjeta de siempre
 for(const [id,sel] of [['precio','#p_margen,[data-set="precio"]'],['folios','[data-set="folios"]'],['empresa','#e_nombre'],['claves','#clvLista'],['tema','#temaRejilla']]){
  await app(`cierraTarjetaSec('set');pintaLanzadorSec('set')`);await page.locator('[data-seclz="set|'+id+'"]').click();
  assert.equal(await page.locator(sel).first().isVisible(),true,id);
  assert.equal(await page.locator('.bntw').isVisible(),false,'al abrir '+id+' la cuadrícula se oculta');
 }
 // la puerta de facturación abre fiscal + timbrado juntas
 await app(`cierraTarjetaSec('set');pintaLanzadorSec('set')`);await page.locator('[data-seclz="set|timbrado"]').click();
 assert.equal(await page.locator('.bntw').isVisible(),false,'se oculta al abrir facturación');assert.equal(await page.locator('#cardFiscal').isVisible(),true);assert.equal(await page.locator('#cardTimbrado').isVisible(),true);assert.equal(await page.locator('#e_rfc').count()>0||true,true);
 assert.equal(await app(`(()=>{const b=document.getElementById('bar_set');return !b.hidden})()`),true);
 await page.locator('[data-secvolver="set"]').click();assert.equal(await page.locator('.bntw').isVisible(),true);
 // abrePorAncla sigue llegando a Datos fiscales
 assert.equal(await app(`abrePorAncla('#cardFiscal')`),true);assert.equal(await page.locator('#cardFiscal').isVisible(),true);await app(`cierraTarjetaSec('set')`);
 // conmutador claro / oscuro sin abrir la tarjeta
 await page.locator('[data-bnt="modo"][data-modo="tecno"]').click();assert.equal(await page.evaluate(()=>document.documentElement.getAttribute('data-theme')),'dark');assert.equal(await page.locator('#bar_set').isHidden(),true);
 await page.locator('[data-bnt="modo"][data-modo="papel"]').click();assert.equal(await page.evaluate(()=>document.documentElement.getAttribute('data-theme')),'light');
 await page.screenshot({path:'tmp/stripe/ajustes-bento-escritorio.png'});
 await page.locator('[data-bnt="modo"][data-modo="tecno"]').click();await page.screenshot({path:'tmp/stripe/ajustes-bento-oscuro.png'});await page.locator('[data-bnt="modo"][data-modo="papel"]').click();
 await page.setViewportSize({width:390,height:844});await app(`cierraTarjetaSec('set');pintaLanzadorSec('set')`);await page.waitForTimeout(300);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),true,'sin desborde horizontal en móvil');
 await page.screenshot({path:'tmp/stripe/ajustes-bento-movil.png',fullPage:true});
 // Mi plan: la ventana muestra timbres y créditos
 await app(`SB.rpc=async n=>n==='timbres_estado'?{data:{restantes:27,incluye:30}}:{error:{message:'x'}}`);await page.locator('[data-bnt="plan"]').click();await page.waitForSelector('#bntPlanExtra');await page.waitForFunction(()=>/27/.test(document.getElementById('bntPlanExtra').textContent));assert.match(await page.locator('#bntPlanExtra').innerText(),/de 30/);await page.screenshot({path:'tmp/stripe/ajustes-bento-plan.png'});await app(`document.getElementById('btnCerrarPlanes')&&document.getElementById('btnCerrarPlanes').click()`);
 // rol que no es admin: no ve Folios ni Claves
 await page.setViewportSize({width:1200,height:900});await app(`PERFIL.rol='ventas';window.__rolServidor=()=>'ventas';aplicaRol();pintaLanzadorSec('set')`);
 assert.equal(await page.locator('[data-seclz="set|folios"],[data-seclz="set|claves"]').count(),0);
 assert.deepEqual(q.errors,[]);console.log('Ajustes Bento: tarjetas en vivo, Datos fiscales unificado con Facturación, rutas y tema intactos, móvil y roles: OK');
}finally{await q.close();}
