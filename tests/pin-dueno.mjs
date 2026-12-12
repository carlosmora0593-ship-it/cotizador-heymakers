/* PIN obligatorio del dueño: la pantalla compartida bloquea, valida y se cierra sólo con el PIN guardado. */
import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
const aqui=path.dirname(fileURLToPath(import.meta.url));
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'../tmp/categorias/playwright/package/index.mjs');
const js=fs.readFileSync(path.join(aqui,'../public/personal/pin-dueno.js'),'utf8');
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const page=await browser.newPage({viewport:{width:390,height:800}}),errs=[];
page.on('pageerror',e=>errs.push(e.message));page.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await page.setContent('<!doctype html><body><main id="app">Tablero</main></body>');
await page.evaluate(()=>{window.__falta=true;window.__guardado=null;});
await page.addScriptTag({content:js});
await page.evaluate(()=>{NuvoorPinDueno.montar({necesita:()=>window.__falta,guardar:async p=>{if(p==='5937')throw Error('Ese PIN ya lo usa otra persona. Elige otro.');window.__guardado=p;window.__falta=false;}});});
const f=page.locator('.pdFondo');await f.waitFor();
assert.ok(await page.locator('#pdTit').innerText()==='Crea tu PIN de dueño');
assert.equal(await page.locator('#pdGo').isDisabled(),true,'sin PIN ni casilla no guarda');
await page.keyboard.press('Escape');assert.equal(await f.count(),1,'Escape no cierra');
const llena=async(a,b,ok=true)=>{await page.fill('#pdPin',a);await page.fill('#pdPin2',b);if(ok&&!(await page.locator('#pdOk').isChecked()))await page.check('#pdOk');await page.click('#pdGo');};
await page.fill('#pdPin','12ab');assert.equal(await page.inputValue('#pdPin'),'12','solo números');
await llena('4821','4822');assert.match(await page.locator('#pdErr').innerText(),/no coinciden/);
await llena('1234','1234');assert.match(await page.locator('#pdErr').innerText(),/fácil de adivinar/);
await llena('0000','0000');assert.match(await page.locator('#pdErr').innerText(),/fácil de adivinar/);
await llena('5937','5937');assert.match(await page.locator('#pdErr').innerText(),/ya lo usa otra persona/);
assert.equal(await f.count(),1,'un error no cierra');
await llena('4821','4821');
await page.waitForFunction(()=>!document.querySelector('.pdFondo'));
assert.equal(await page.evaluate(()=>window.__guardado),'4821');
assert.equal(await page.evaluate(()=>NuvoorPinDueno.debil('2580')),true);
assert.equal(await page.evaluate(()=>NuvoorPinDueno.debil('4821')),false);
/* Olvidé mi PIN: código al correo, verificación y PIN nuevo. */
await page.evaluate(()=>{
  window.__log=[];
  const sb={auth:{getUser:async()=>({data:{user:{email:'duena@ejemplo.com'}}}),
    signInWithOtp:async a=>{window.__log.push(['otp',a.email,a.options.shouldCreateUser]);return{error:null};},
    verifyOtp:async a=>{window.__log.push(['verifica',a.token,a.type]);return a.token==='123456'?{error:null}:{error:{message:'Token has expired or is invalid'}};}}};
  NuvoorPinDueno.montar({necesita:()=>false,client:()=>sb,guardar:async p=>{window.__log.push(['guarda',p]);}});
  NuvoorPinDueno.recuperar();
});
await page.locator('.pdRec #rEnv').waitFor();await page.waitForFunction(()=>/•••/.test(document.querySelector('.pdRec').innerText));
assert.match(await page.locator('.pdRec').innerText(),/d•••@ejemplo\.com/,'correo enmascarado');
await page.click('#rEnv');await page.locator('#rCod').waitFor();
assert.equal(await page.locator('#rOk').isDisabled(),true);
await page.fill('#rCod','000000');await page.click('#rOk');
await page.waitForFunction(()=>/no es válido/.test(document.querySelector('#rErr')?.textContent||''));
await page.fill('#rCod','123456');await page.click('#rOk');await page.locator('#rP1').waitFor();
await page.fill('#rP1','1234');await page.fill('#rP2','1234');await page.click('#rGo');
assert.match(await page.locator('#rErr').innerText(),/fácil de adivinar/);
await page.fill('#rP1','7305');await page.fill('#rP2','7305');await page.click('#rGo');
await page.waitForFunction(()=>!document.querySelector('.pdRec'));
const log=await page.evaluate(()=>window.__log);
assert.deepEqual(log,[['otp','duena@ejemplo.com',false],['verifica','000000','email'],['verifica','123456','email'],['guarda','7305']]);
assert.deepEqual(errs,[]);
await browser.close();console.log('PIN del dueño: pantalla obligatoria, validaciones y cierre: OK');
