// Prueba del componente compartido public/facturacion-cfdi.js con un servidor simulado en la página.
import fs from 'node:fs';import assert from 'node:assert/strict';import {abre} from './navegador.mjs';
const dir='tmp/cfdi-ui/';fs.mkdirSync(dir,{recursive:true});fs.copyFileSync('public/facturacion-cfdi.js',dir+'facturacion-cfdi.js');
fs.writeFileSync(dir+'index.html',`<!doctype html><meta charset="utf-8"><style>[hidden]{display:none!important}.btn{padding:6px 10px;border:1px solid #999}</style><div id="host"></div>
<script>
window.CONFIG={SUPABASE_URL:'https://sb.example.test',SUPABASE_ANON_KEY:'anon'};
const U=()=>crypto.randomUUID().toUpperCase();
const S={calls:[],f:null,hist:[],ant:null,canc:null,modo:'directa',emisor:{razon:'QA'}};window.S=S;
const resp=()=>({emisor:S.emisor,factura:S.f,cancelacion:S.canc,historial:S.hist,anterior_vigente:S.ant,ambiente:'test'});
const nuevaF=(o={})=>({id:'f'+Math.random().toString(36).slice(2,6),estado:'timbrada',uuid_sat:U(),pdf_ref:'x/pdf',xml_ref:'x/xml',receptor:{tax_id:'ABC101010111',legal_name:'EMPRESA QA',tax_system:'601',address:{zip:'85900'}},uso:'G03',...o});
window.fetch=async(input,init)=>{
 const u=String(input);
 if(u.includes('/functions/v1/facturacion-ventas')){
  const b=JSON.parse(init.body);S.calls.push(b);const ok=d=>new Response(JSON.stringify(d),{status:200}),err=(m,s=400)=>new Response(JSON.stringify({error:m}),{status:s});
  if(b.accion==='estado')return ok(resp());
  if(b.accion==='emitir'){S.f=nuevaF();return ok(resp());}
  if(b.accion==='enviar'){return ok({enviado:true,correos:[].concat(b.correo)});}
  if(b.accion==='cancelar'){if(b.motivo==='04'&&!b.sustituto)return err('El motivo 04 necesita el UUID de la factura global');
   S.canc={motivo:b.motivo,estado:S.modo==='directa'?'cancelada':'pendiente',acuse_pdf_ref:'a/p',acuse_xml_ref:'a/x'};S.f.estado=S.modo==='directa'?'cancelada':'cancelacion_pendiente';return ok(resp());}
  if(b.accion==='consultar_cancelacion'){S.f.estado='cancelada';S.canc.estado='cancelada';return ok(resp());}
  if(b.accion==='refacturar'){const v=S.f;S.hist.push({...v,estado:'cancelada',cancelacion:{motivo:'01',acuse_pdf_ref:'a/p',acuse_xml_ref:'a/x'}});
   S.f=nuevaF({relacion:'04',receptor:{tax_id:b.receptor.rfc,legal_name:b.receptor.razon,tax_system:b.receptor.regimen,address:{zip:b.receptor.cp}},uso:b.receptor.uso});S.canc=null;return ok(resp());}
  if(b.accion==='archivo')return ok({url:'https://sb.example.test/storage/v1/object/sign/facturas-ventas/x?token=1'});
 }
 if(u.includes('/storage/v1/object/sign/'))return new Response(new Blob(['%PDF-1.7 qa']));
 return new Response('{}',{status:404});
};
window.__cl={auth:{getSession:async()=>({data:{session:{access_token:'t'}}})}};
</script><script src="facturacion-cfdi.js"></script>
<script>NuvoorFiscal.montar(document.getElementById('host'),{context:()=>({cliente:window.__cl,cuenta:'acct-1',sistema:'taller',documento:'OP-1'}),receptor:()=>({rfc:'ABC101010111',razon:'EMPRESA QA',cp:'85900',regimen:'601',uso:'G03',metodo:'PUE',forma:'03'}),preparar:async()=>{}});</script>`);
const b=await abre(dir,4197),{page}=b;await page.goto(b.url+'/index.html');
const vis=async()=>page.evaluate(()=>[...document.querySelectorAll('#host [data-fiscal-accion]')].filter(x=>!x.hidden&&x.closest('#host>div>div')).map(x=>x.dataset.fiscalAccion));
const st=()=>page.locator('#host p[role=status]').innerText();
const click=a=>page.locator(`#host > div > div:first-of-type + p + div [data-fiscal-accion="${a}"], #host [data-fiscal-accion="${a}"]`).first().click();
await page.waitForFunction(()=>/Emisor conectado/.test(document.querySelector('#host p[role=status]').textContent));
assert.deepEqual((await vis()).sort(),['emitir','estado'].sort());
await click('emitir');await page.waitForFunction(()=>/vigente/.test(document.querySelector('#host p[role=status]').textContent));
let v=await vis();for(const a of ['pdf','xml','correo','whatsapp','cancelar','refacturar'])assert.ok(v.includes(a),a);assert.ok(!v.includes('emitir')&&!v.includes('acuse_pdf'));
// correo
await click('correo');await page.locator('[data-fk=correo]').fill('mal');await page.locator('[data-fiscal-confirma=correo]').click();
await page.waitForFunction(()=>/Enviado|correo/i.test(document.querySelector('#host p[role=status]').textContent));
// cancelar: 01 no se puede elegir; 04 pide UUID
await click('cancelar');assert.equal(await page.locator('input[name=nvMot]').count(),3);assert.equal(await page.locator('[data-fiscal-confirma=cancelar]').isDisabled(),true);
await page.locator('input[name=nvMot][value="04"]').check();assert.equal(await page.locator('[data-fk=sustituto]').count(),1);
await page.locator('input[name=nvMot][value="03"]').check();await page.evaluate(()=>S.modo='pendiente');await page.locator('[data-fiscal-confirma=cancelar]').click();
await page.waitForFunction(()=>/Cancelación en proceso/.test(document.querySelector('#host p[role=status]').textContent));
v=await vis();assert.ok(v.includes('consultar_cancelacion')&&v.includes('acuse_pdf')&&v.includes('acuse_xml')&&!v.includes('cancelar')&&!v.includes('refacturar'));
const dl=page.waitForEvent('download');await click('acuse_pdf');assert.match((await dl).suggestedFilename(),/^acuse-OP-1\.pdf$/);
await click('consultar_cancelacion');await page.waitForFunction(()=>/Factura cancelada/.test(document.querySelector('#host p[role=status]').textContent));
assert.ok((await vis()).includes('emitir'),'puede emitir de nuevo');
// refacturar
await page.evaluate(()=>{S.f=null;S.hist=[];S.canc=null;});await click('estado');await click('emitir');await page.waitForFunction(()=>/vigente/.test(document.querySelector('#host p[role=status]').textContent));
await click('refacturar');await page.locator('[data-fk=rfc]').fill('def101010222');await page.locator('[data-fk=uso]').selectOption('G01');await page.locator('[data-fiscal-confirma=refacturar]').click();
await page.waitForFunction(()=>/relación 04/.test(document.querySelector('#host p[role=status]').textContent));
const call=await page.evaluate(()=>S.calls.filter(c=>c.accion==='refacturar').at(-1));assert.equal(call.receptor.rfc,'DEF101010222');assert.equal(call.receptor.uso,'G01');
assert.match(await page.locator('#host').innerText(),/Cancelada · motivo 01/);
assert.equal(await page.locator('#host [data-factura-id][data-fiscal-accion=acuse_pdf]').count(),1,'acuse de la anterior');
// no se manda ninguna llave ni dato fiscal de más
assert.equal(await page.evaluate(()=>JSON.stringify(S.calls).includes('sk_')),false);
assert.deepEqual(b.errors,[]);console.log('UI facturacion-pos: emitir, correo, cancelar (01 bloqueado, 04 pide UUID), acuse, consultar, refacturar, historial: OK');await b.close();
