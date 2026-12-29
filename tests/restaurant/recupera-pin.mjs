/* Restaurant: «olvidé mi PIN» desde el bloqueo con un código de 8. node tests/restaurant/recupera-pin.mjs */
import assert from 'node:assert/strict';
process.env.PIN_DB=process.env.PIN_DB||'rest_recupera';const M=await import('./local.mjs'),{q,x,R}=M;M.sqlDespues(['100-pin-unico.sql']);const a=await M.local();
const p=await a.abre('ta',{});await p.waitForSelector('.npk:not([hidden]) .bol',{timeout:20000});
const pin=async k=>{for(const c of k)await p.locator('.npk [data-a=k][data-x="'+c+'"]').click();await p.locator('.npk [data-a=listo]').click();await p.waitForTimeout(900);};
await pin('9999');await p.locator('.npk [data-a=olvide]').click();await p.locator('#rEnv').click();await p.locator('#rCod').fill('12345678');assert.equal(await p.locator('#rCod').inputValue(),'12345678');await p.locator('#rOk').click();
await p.locator('#rP1').fill('7305');await p.locator('#rP2').fill('7305');await p.locator('#rGo').click();await p.waitForTimeout(4000);
assert.equal(await p.locator('.pdRec').count(),0,'se guardó');await p.waitForTimeout(3000);
await pin('7305');assert.equal(await p.locator('.npk').isVisible(),false,'el PIN nuevo abre');assert.equal(q(`select persona from rest_personal_operadores where cuenta_id='${R}' and vence>now()`)[0]?.persona,'r-dueno');console.log('ok recupera con un código de 8 y entra con el PIN nuevo');process.exit(0);
