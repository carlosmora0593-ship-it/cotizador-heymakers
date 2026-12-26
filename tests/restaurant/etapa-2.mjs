/* Etapa 2 de Restaurant 2027: el estilo institucional en toda la app real, de día y de noche.
   node tests/restaurant/etapa-2.mjs c|k|tp|ta|l dia|noche [carpeta]. Recorre todas las pantallas y mide desbordes, contraste, sombras y degradados. */
import assert from 'node:assert/strict';import fs from 'node:fs';
const [t='l',luz='dia',CAP]=process.argv.slice(2);process.env.PIN_DB='rest_e2_'+t+luz;
const M=await import('./local.mjs'),{R}=M;let n=0;M.sqlDespues(['100-pin-unico.sql']);const a=await M.local();
const caso=async(k,f)=>{try{await f();n++;console.log('  ok '+k);}catch(e){console.log('  MAL '+k+'\n'+String(e.stack||e).slice(0,1500));process.exitCode=1;}};
const p=await a.abre(t,{oscuro:luz==='noche'}),chico=M.TAM[t][0]<1000,cel=M.TAM[t][0]<760;
const mira=async k=>{await p.waitForTimeout(450);if(CAP)await p.screenshot({path:CAP+'/'+k+'-'+p.t+'.png'});return (await p.evaluate(revisa)).map(x=>k+': '+x);};
function revisa(){
  const r=[],W=innerWidth,ve=e=>{const b=e.getBoundingClientRect();return e.checkVisibility({opacityProperty:true,visibilityProperty:true})&&b.width>1&&b.height>1;};
  if(document.documentElement.scrollWidth>W+1)r.push('se desborda '+(document.documentElement.scrollWidth-W)+' px');
  const cv=revisa.cv||(revisa.cv=document.createElement('canvas').getContext('2d',{willReadFrequently:true})),rgb=c=>{cv.clearRect(0,0,1,1);cv.fillStyle='#000';cv.fillStyle=c;cv.fillRect(0,0,1,1);const d=cv.getImageData(0,0,1,1).data;return [d[0],d[1],d[2],d[3]/255];};
  const L=c=>{const f=c.slice(0,3).map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4;});return .2126*f[0]+.7152*f[1]+.0722*f[2];},sobre=(a,b)=>[0,1,2].map(i=>a[i]*a[3]+b[i]*(1-a[3])).concat(1);
  const vistos=new Set(),raiz=[...document.querySelectorAll('.modal:not([hidden])')].filter(ve).pop()||document.body;
  for(const e of raiz.querySelectorAll('*')){
    if(!ve(e)||e.closest('svg,.nvAdImage,.lpAnunPieza,.npk,canvas,#red47,.decor'))continue;const c=getComputedStyle(e),b=e.getBoundingClientRect(),de=e=>e.tagName.toLowerCase()+(e.id?'#'+e.id:'')+(typeof e.className==='string'&&e.className?'.'+e.className.trim().split(/\s+/).slice(0,3).join('.'):''),q=(e.id||e.className?'':de(e.parentElement)+'>')+de(e);
    const flota=e.closest('.modal,.lpPop,#toast,#barra,.lpSheet');
    if(!flota&&/\d{2,}px/.test(c.boxShadow.replace(/rgba?\([^)]*\)/g,''))&&!/inset/.test(c.boxShadow)&&!/, 0\)$/.test(c.boxShadow))r.push('sombra en '+q);
    if(/gradient/.test(c.backgroundImage)&&b.width>60&&b.height>30&&!/croquis|nvEsq/.test(q))r.push('degradado en '+q);
    if(c.animationName!=='none'&&!/r27|nvp|npk/.test(c.animationName))r.push('animación '+c.animationName+' en '+q);
    const txt=[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim());if(!txt||e.disabled||e.closest(':disabled,[aria-disabled=true],[inert]'))continue;
    if(b.right>W+2&&!e.closest('.tbl-wrap,.personalHubTabs,.lpSubnav,.pfDias,[style*=overflow],.lpCatsFila'))  {let s=e.parentElement,corre=false;while(s&&s!==document.body){if(/auto|scroll|hidden/.test(getComputedStyle(s).overflowX)){corre=true;break;}s=s.parentElement;}if(!corre)r.push('se sale '+q);}
    let fondo=null,capas=[],s=e,op=1;while(s){const k=getComputedStyle(s);op*=+k.opacity;if(/gradient|url/.test(k.backgroundImage)&&s!==document.body&&s!==document.documentElement){fondo='img';break;}const g=rgb(k.backgroundColor);if(g[3]>0){capas.push(g);if(g[3]>=.99)break;}s=s.parentElement;}
    if(fondo==='img')continue;let f=[255,255,255,1];for(const g of capas.reverse())f=sobre(g,f);let col=rgb(c.color);col[3]*=op;col=sobre(col,f);const l1=L(col),l2=L(f),ra=(Math.max(l1,l2)+.05)/(Math.min(l1,l2)+.05),px=parseFloat(c.fontSize),min=px>=24||(px>=18.6&&+c.fontWeight>=700)?3:4.5;
    if(!e.matches('option')&&/[\p{L}\d]/u.test(e.textContent)&&ra<min-.05){const id=q+e.textContent.trim().slice(0,20);if(!vistos.has(id)){vistos.add(id);r.push('contraste '+ra.toFixed(1)+' en '+q+' «'+e.textContent.trim().slice(0,24)+'»');}}
    if(px<11.5&&!e.closest('.croquis,.menuPhotoPick'))r.push('letra de '+px+' px en '+q);
  }
  return [...new Set(r)].slice(0,60);
}
await p.addInitScript(()=>{});const ir=async k=>{await p.evaluate(k=>document.querySelector('#tabs [data-tab="'+k+'"]').click(),k);};
await p.waitForSelector('.npk:not([hidden]) .bol',{timeout:25000});await p.keyboard.type('4826');await p.keyboard.press('Enter');await p.waitForFunction("document.querySelector('.npk').hidden");await p.waitForTimeout(2500);
await caso('armazón: menú, marca, título, persona, candado y día/noche en su lugar',async()=>{
  const e=await p.evaluate(()=>{const v=q=>{const e=document.querySelector(q);if(!e)return null;const b=e.getBoundingClientRect();return e.checkVisibility({visibilityProperty:true})&&b.right>4&&b.width>4?[Math.round(b.left),Math.round(b.top),Math.round(b.right),Math.round(b.bottom)]:null;};
    return {riel:v('#barra'),marca:v('#barra .r27Marca img'),menu:v('#lpMenuBtn'),nueva:v('#barra .r27Nueva'),dn:v('#barra .r27Dn'),quien:v('#lpQuien'),cand:v('#lpCandado'),bar:v('.lpBar'),abajo:v('.nbAbajo'),h1:document.querySelector('#lpTitulo').textContent,fuente:getComputedStyle(document.querySelector('#lpTitulo')).fontFamily,carga:document.fonts.check('italic 800 34px "Barlow Condensed"')};});
  assert.ok(e.carga,'la letra del título vive en la app');assert.match(e.h1,/cosa|orden/);
  if(chico)assert.equal(e.riel,null,'en chico el menú se guarda');else{assert.deepEqual([e.riel[0],e.riel[2]],[0,236]);for(const k of ['marca','nueva','dn','quien','cand'])assert.ok(e[k]&&e[k][3]<=M.TAM[t][1],k+' '+JSON.stringify(e[k]));assert.equal(e.menu,null);assert.equal(e.bar[0],236);}
  assert.equal(!!e.abajo,cel);
});
const mal=[];
await caso('día y noche cambian desde el menú y se recuerdan',async()=>{
  if(chico&&!cel)await p.click('#lpMenuBtn');const b=cel?p.locator('.lpBar .r27Dn'):p.locator('#barra .r27Dn');if(chico&&!cel)await p.waitForTimeout(400);const antes=await p.evaluate(()=>document.documentElement.dataset.theme==='dark');
  await b.click();await p.waitForTimeout(150);assert.equal(await p.evaluate(()=>document.documentElement.dataset.theme==='dark'),!antes);await b.click();await p.waitForTimeout(150);assert.equal(await p.evaluate(()=>document.documentElement.dataset.theme==='dark'),antes);
  if(chico&&!cel){mal.push(...await mira('00-cajon'));await p.keyboard.press('Escape');await p.waitForTimeout(400);}
});
await caso('todas las pantallas',async()=>{
  for(const [i,k] of ['inicio','mesas','caja','eventos','cocina','menu','ventas','costos'].entries()){await ir(k);mal.push(...await mira('0'+(i+1)+'-'+k));}
  await ir('menu');for(const b of [1,2]){await p.locator('#lpMenuNav button').nth(b).click();mal.push(...await mira('06-menu-'+b));}
  await ir('costos');await p.locator('#costVista button').nth(1).click();mal.push(...await mira('08-costos-pro'));
});
await caso('Personal: sus seis partes, y sus botones a la vista sin encimarse',async()=>{
  await ir('personal');for(const k of ['resumen','equipo','asistencias','horarios','prenomina','sucursales']){await p.click('#personalTab_'+k);mal.push(...await mira('11-personal-'+k));}
  const e=await p.evaluate(()=>['#userNuevo','[data-save-config=personal]','.personalHubTabs'].map(q=>{const b=document.querySelector(q).getBoundingClientRect();return [b.left,b.top,b.right,b.bottom].map(Math.round);}));
  assert.ok(e[0][2]<=e[1][0]&&e[0][3]<=e[2][1]+1&&e[0][0]>=0&&e[1][2]<=M.TAM[t][0],JSON.stringify(e));
  await p.click('#personalTab_equipo');assert.match(await p.evaluate(()=>document.querySelector('#pfTerminal')?.textContent||''),/escaneando el código/);
  await p.locator('#userNuevo').click();await p.waitForSelector('#modalClavePersonal:not([hidden])');mal.push(...await mira('12-persona'));await p.keyboard.press('Escape');await p.waitForTimeout(200);
});
await caso('Ajustes: cada tarjeta',async()=>{
  await ir('set');mal.push(...await mira('13-ajustes'));const N=await p.locator('#ajustesMenu .ajusteTarjeta').count();for(let i=1;i<N;i++){await p.evaluate(i=>document.querySelectorAll('#ajustesMenu .ajusteTarjeta')[i].click(),i);mal.push(...await mira('14-ajuste-'+String(i).padStart(2,'0')));await p.evaluate(()=>{const b=document.querySelector('#ajustesRegreso:not([hidden]) #ajustesVolver');if(b)b.click();});}
});
await caso('abrir caja, tomar una cuenta y llegar al cobro',async()=>{
  await ir('caja');await p.locator('#cajaCuerpo button').first().click();await p.waitForTimeout(400);mal.push(...await mira('15-abrir-turno'));const f=p.locator('.modal:not([hidden]) .btn.primary').last();if(await f.count())await f.click();await p.waitForTimeout(700);mal.push(...await mira('16-caja-abierta'));
  await ir('mesas');await p.waitForTimeout(300);await p.locator(cel?'#tab-mesas .mesa:visible, #mesaCroquis .cmesa:visible':'#mesaCroquis .cmesa').first().click();await p.waitForSelector('#modalComensales:not([hidden])');mal.push(...await mira('17-comensales'));await p.locator('#modalComensales .btn.primary').first().click();
  await p.waitForSelector('#tab-comanda:not([hidden])');mal.push(...await mira('18-comanda'));await p.locator('[data-lp-cat]').nth(2).click();await p.waitForTimeout(500);await p.locator('#comPlatillos [data-plat]:visible').first().click();await p.waitForTimeout(500);const m=p.locator('.modal:not([hidden]) .btn.primary').last();if(await m.count()){mal.push(...await mira('19-opciones'));await m.click();}
  mal.push(...await mira('20-comanda-con-platillo'));
  const tt=await p.evaluate(()=>{const e=document.querySelector('#toast'),b=e.getBoundingClientRect();return {b:b.bottom,v:e.checkVisibility({opacityProperty:true})};});if(tt.v)assert.ok(tt.b<120,'el aviso sale arriba');
  await ir('cocina');mal.push(...await mira('21-cocina'));await ir('inicio');mal.push(...await mira('22-inicio-con-cuenta'));
});
await caso('nada se desborda, se lee bien y no hay sombras, degradados ni movimientos de adorno',async()=>{if(CAP)fs.writeFileSync(CAP+'/mal-'+t+luz+'.txt',mal.join('\n'));assert.equal(mal.length,0,'\n'+mal.join('\n'));});
await caso('un mesero no ve los botones de gerencia',async()=>{
  await p.evaluate(()=>document.getElementById('btnBloquea').click());await p.waitForSelector('.npk:not([hidden]) .bol');await p.keyboard.type('1357');await p.keyboard.press('Enter');await p.waitForFunction("document.querySelector('.npk').hidden||document.querySelector('.npk').dataset.f==='op'");await p.waitForTimeout(500);
  const o=p.locator('.npk:not([hidden]) [data-a=entrar]');if(await o.count())await o.first().click();await p.waitForTimeout(600);assert.deepEqual(await p.evaluate(()=>['#userNuevo','[data-save-config=personal]'].map(q=>document.querySelector(q).checkVisibility())),[false,false]);if(CAP)await p.screenshot({path:CAP+'/23-mesero-'+p.t+'.png'});
});
if(a.errores.length){console.log('errores',a.errores.slice(0,5));process.exitCode=1;}
await a.cierra();console.log((process.exitCode?'CON FALLAS':'TODO BIEN')+' · etapa 2 '+t+' '+luz+' · '+n);
