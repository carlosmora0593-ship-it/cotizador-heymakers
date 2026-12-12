// Imprenta real (vista previa sin red): sólo Administrador y Ventas ven/abren Facturar / Gestionar CFDI.
import fs from 'node:fs';import assert from 'node:assert/strict';import {abre} from './navegador.mjs';
const dir='tmp/stripe/preview/';if(!fs.existsSync(dir+'fiscal-imprenta.html'))throw Error('Corre antes tests/fiscal-ventas-ui.mjs para preparar la vista previa');
const b=await abre(dir,4198),{page}=b;const app=code=>page.evaluate(code=>__qaFiscal.eval(code),code);
await page.addInitScript(()=>{window.__fiscalApi={emisor:true,factura:null,calls:[]};});
await page.goto(b.url+'/fiscal-imprenta.html?producto=taller');await page.waitForFunction(()=>window.__qaFiscal&&typeof CUENTA!=='undefined'&&CUENTA);
await page.locator('#arranque').waitFor({state:'visible'});
await page.evaluate(()=>{Object.assign(CUENTA,{plan:'pro',estado:'activa',vence:new Date(Date.now()+86400000).toISOString()});Object.assign(PERFIL,{rol:'admin'});pintaCuenta();aplicaPlan();});
await app(`aplicaRol();__qaCategorias.seed();cierraArranque();cot.cliente='Cliente QA';guardaItemActivo(cot);guardadas=[cot];ventas=[{folio:cot.folio,total:calcDe(cot).total,estado:'pagado',pago:'Transferencia',cliente:cot.cliente}];0`);
for(const [rol,esperado] of [['admin',true],['ventas',true],['diseno',false],['produccion',false]]){
 await page.evaluate(r=>{PERFIL.rol=r;window.__rolServidor=()=>r;$('#modalFactura').hidden=true;},rol);
 assert.equal(await app('puedeFacturarCFDI()'),esperado,rol);
 await app(`abreGeneraFactura(cot.folio)`);assert.equal(await page.evaluate(()=>!$('#modalFactura').hidden),esperado,'modal '+rol);
 const menu=await app(`(()=>{const e=estadoCot(cot);const a=accionPrincipal(cot);return a.attr||''})()`);
 if(!esperado)assert.ok(!/data-facturar/.test(menu),'sin botón principal Facturar para '+rol);
}
assert.deepEqual(b.errors,[]);console.log('Roles: Administrador y Ventas abren Facturar / Gestionar CFDI; Diseño y Producción no: OK');await b.close();
