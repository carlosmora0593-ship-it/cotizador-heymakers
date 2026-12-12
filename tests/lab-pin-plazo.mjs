/* Lab → Seguridad: el equipo de Nuvoor cambia la fecha desde la que el PIN del dueño es obligatorio (SQL 59),
   y las apps la leen del servidor. */
import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
const aqui=path.dirname(fileURLToPath(import.meta.url));
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'../tmp/categorias/playwright/package/index.mjs');
const lab=fs.readFileSync(path.join(aqui,'../public/lab-seguridad.js'),'utf8');
const pin=fs.readFileSync(path.join(aqui,'../public/personal/pin-dueno.js'),'utf8');
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const errs=[];
/* 1 · Lab */
let page=await browser.newPage({viewport:{width:1100,height:900}});page.on('pageerror',e=>errs.push(e.message));
page.on('dialog',d=>d.accept());
await page.setContent('<!doctype html><body><div id="v"></div></body>');
await page.evaluate(()=>{
  window.__llamadas=[];window.listo=true;window.__plazo='2026-12-19';window.__propia=false;
  window.SB={rpc:async(n,a)=>{__llamadas.push([n,a&&a.p_fecha]);
    if(n==='staff_pin_plazo_leer')return{data:{fecha:__plazo,propia:__propia,origen:'2026-12-19'}};
    if(n==='staff_pin_plazo_guardar'){__plazo=a.p_fecha;__propia=true;return{data:{ok:true,fecha:a.p_fecha}};}
    return{data:null,error:{code:'PGRST202'}};}};
  window.pinta=()=>{document.getElementById('v').innerHTML=NuvoorSeguridad.vista();};
});
await page.addScriptTag({content:lab});
await page.evaluate(()=>NuvoorSeguridad.carga());
await page.waitForSelector('.lsPlazo [data-lp-fecha]');
let txt=await page.locator('.lsPlazo').innerText();
assert.match(txt,/PIN obligatorio del dueño/);assert.match(txt,/19 de diciembre de 2026/);assert.match(txt,/el de origen/);
await page.fill('#lpFecha','2026-12-31');await page.dispatchEvent('#lpFecha','change');
await page.click('[data-lp-guardar]');
await page.waitForFunction(()=>/31 de diciembre de 2026/.test(document.querySelector('.lsPlazo').innerText)&&/Listo/.test(document.querySelector('.lsPlazo').innerText));
assert.ok((await page.evaluate(()=>__llamadas)).some(l=>l[0]==='staff_pin_plazo_guardar'&&l[1]==='2026-12-31'));
assert.doesNotMatch(await page.locator('.lsPlazo').innerText(),/el de origen/);
await page.click('[data-lp-origen]');
await page.waitForFunction(()=>__plazo==='2026-12-19');
await page.click('[data-lp-hoy]');
const hoy=new Date().toLocaleDateString('en-CA',{timeZone:'America/Mexico_City'});
await page.waitForFunction(h=>__plazo===h,hoy);
await page.waitForFunction(()=>/Ya es obligatorio/.test(document.querySelector('.lsPlazo').innerText));
/* sin el SQL 59 */
await page.evaluate(()=>{window.SB.rpc=async()=>({data:null,error:{code:'PGRST202'}});NuvoorSeguridad.estado.plazo=null;return NuvoorSeguridad.carga();});
await page.waitForFunction(()=>/ejecuta el SQL 59/.test(document.querySelector('.lsPlazo')?.innerText||''));
await page.close();
/* 2 · Apps: leen el plazo del servidor */
async function app(hoyFecha,respuesta){
  const p=await browser.newPage();p.on('pageerror',e=>errs.push(e.message));
  await p.setContent('<!doctype html><body><main>Tablero</main></body>');
  await p.evaluate(([resp])=>{window.__resp=resp;},[respuesta]);
  await p.addScriptTag({content:pin});
  await p.evaluate(h=>NuvoorPinDueno.montar({hoy:()=>h,necesita:()=>true,guardar:async()=>{},
    client:()=>({rpc:async n=>{if(n!=='nuvoor_pin_plazo')return{data:null};return window.__resp==='falla'?{data:null,error:{code:'PGRST202'}}:{data:window.__resp};}})}),hoyFecha);
  await p.waitForSelector('.pdFondo',{timeout:7000});
  const r={suave:!!(await p.locator('#pdLuego').count()),banner:await p.locator('.pdBanner').count()};
  await p.close();return r;
}
assert.deepEqual(await app('2026-12-15','2026-12-10'),{suave:false,banner:0},'el Lab adelantó el plazo: bloquea ya');
assert.deepEqual(await app('2026-12-25','2027-01-15'),{suave:true,banner:1},'el Lab lo alargó: sólo avisa');
assert.deepEqual(await app('2026-12-15','falla'),{suave:true,banner:1},'sin SQL 59: se queda el 19 de diciembre');
assert.deepEqual(await app('2026-12-20','falla'),{suave:false,banner:0},'sin SQL 59 y pasado el 19: bloquea');
assert.deepEqual(errs,[]);
await browser.close();console.log('Lab → plazo del PIN del dueño: cambiar, volver al origen, bloquear hoy, sin SQL y lectura en las apps: OK');
