/* «Esta no fui yo»: la persona marca una checada suya y el dueño la confirma o la anula (SQL 60). */
import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
const aqui=path.dirname(fileURLToPath(import.meta.url));
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'../tmp/categorias/playwright/package/index.mjs');
const js=fs.readFileSync(path.join(aqui,'../public/personal/disputas.js'),'utf8');
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const errs=[];
const page=await browser.newPage({viewport:{width:390,height:800}});page.on('pageerror',e=>errs.push(e.message));page.on('dialog',d=>d.accept());
await page.setContent('<!doctype html><body><div id="r"><ul><li data-checada="c1">entrada · lun 9:02</li><li data-checada="c2">salida · lun 18:05</li></ul></div><div id="d"><p>Resumen</p></div></body>');
await page.evaluate(()=>{
  window.__log=[];window.__mias=[{checada:'c2',estado:'abierta'}];window.__duenas=[{id:'d1',persona:'p1',nombre:'Luis',tipo:'entrada',instante:new Date().toISOString(),origen:'terminal'}];
  window.__rpc=async(n,a)=>{__log.push([n,a.p_checada||a.p_id||'',a.p_accion||'']);
    if(n==='nuvoor_personal_mis_disputas')return{data:__mias};
    if(n==='nuvoor_personal_disputar'){__mias.push({checada:a.p_checada,estado:'abierta'});return{data:{ok:true}};}
    if(n==='nuvoor_personal_disputas_dueno')return{data:__duenas};
    if(n==='nuvoor_personal_disputa_resolver'){__duenas=[];return{data:{ok:true}};}
    return{data:null,error:{code:'PGRST202'}};};
});
await page.addScriptTag({content:js});
/* persona */
await page.evaluate(()=>NuvoorDisputas.persona(document.getElementById('r'),{rpc:(f,a)=>__rpc(f,a),mensaje:m=>(window.__msg=m)}));
await page.waitForSelector('li[data-checada=c1] .dpNo');
assert.equal(await page.locator('li[data-checada=c2] .dpNo').count(),0,'la ya marcada no repite el botón');
assert.match(await page.locator('li[data-checada=c2] .dpTag').innerText(),/Avisado al dueño/);
await page.click('li[data-checada=c1] .dpNo');
await page.waitForSelector('li[data-checada=c1] .dpTag');
assert.ok((await page.evaluate(()=>__log)).some(l=>l[0]==='nuvoor_personal_disputar'&&l[1]==='c1'));
assert.match(await page.evaluate(()=>__msg),/avisamos/i);
/* si la lista se vuelve a pintar, los botones regresan solos */
await page.evaluate(()=>{document.getElementById('r').innerHTML='<ul><li data-checada="c3">entrada · mar 8:55</li></ul>';});
await page.waitForSelector('li[data-checada=c3] .dpNo');
/* sin el SQL 60 no se ofrece nada */
const p2=await browser.newPage();p2.on('pageerror',e=>errs.push(e.message));
await p2.setContent('<!doctype html><body><div id="r"><ul><li data-checada="x">entrada</li></ul></div></body>');
await p2.addScriptTag({content:js});
await p2.evaluate(()=>NuvoorDisputas.persona(document.getElementById('r'),{rpc:async()=>({data:null,error:{code:'PGRST202'}})}));
await p2.waitForTimeout(600);assert.equal(await p2.locator('.dpNo').count(),0);await p2.close();
/* dueño */
await page.evaluate(()=>{window.__op={client:{rpc:(f,a)=>__rpc(f,a)},cuenta:'c-1',activo:true,mensaje:m=>(window.__msg=m)};return NuvoorDisputas.dueno(document.getElementById('d'),__op);});
await page.waitForSelector('#d .dpDueno');
assert.match(await page.locator('#d .dpDueno').innerText(),/1 checada disputada[\s\S]*Luis[\s\S]*Aparato checador/);
await page.evaluate(()=>{document.getElementById('d').innerHTML='<p>Resumen otra vez</p>';return NuvoorDisputas.dueno(document.getElementById('d'),__op);});
await page.waitForSelector('#d .dpDueno');   /* se repinta el Resumen: la alerta vuelve sin otra consulta */
await page.click('[data-dp-acc=anular]');
await page.waitForFunction(()=>!document.querySelector('#d .dpDueno'));
assert.ok((await page.evaluate(()=>__log)).some(l=>l[0]==='nuvoor_personal_disputa_resolver'&&l[1]==='d1'&&l[2]==='anular'));
assert.deepEqual(errs,[]);
await browser.close();console.log('Esta no fui yo: marcar, repintar, sin SQL, y el dueño anula: OK');
