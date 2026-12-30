/* llegar a cancelar una factura desde la vista nueva, con el timbrado de ejemplo de la demo */
import {abre,zz} from './rl.mjs';
const O=process.env.FO||'/tmp/cp/';let ok=0,mal=0;const T=(n,c,x)=>{c?ok++:(mal++,console.log('MAL',n,JSON.stringify(x??'').slice(0,900)))};
const [W,H]=(process.env.TAM||'1366x900').split('x').map(Number);const A=await abre(W,H),p=A.p;await p.evaluate(()=>{NuvoorVista.ponTema(true);NuvoorVista.abre({vista:'pedidos'})});const f=await A.marco();await zz(500);
await p.evaluate(()=>{const f0=window.fetch;const U='00000000-0000-4000-8000-0000000000';let F={id:'f1',estado:'timbrada',uuid_sat:U+'11',receptor:{tax_id:'EKU9003173C9',legal_name:'ESCUELA KEMPER URGATE'},uso:'G03'},H=[];window.fetch=async(u,o)=>{if(!/facturacion-ventas/.test(String(u)))return f0(u,o);const b=JSON.parse(o.body);
 if(b.accion==='emitir'){F={id:'f1',estado:'timbrada',uuid_sat:U+'11',receptor:{tax_id:'EKU9003173C9',legal_name:'ESCUELA KEMPER URGATE'},uso:'G03'};}
 if(b.accion==='cancelar'){F={...F,estado:'cancelada',cancelacion:{motivo:b.motivo,acuse_pdf_ref:'x',acuse_xml_ref:'x'}};}
 return new Response(JSON.stringify({ambiente:'live',emisor:{razon:'Imprenta de Ejemplo',rfc:'EKU9003173C9'},factura:F,cancelacion:F&&F.cancelacion||null,historial:H}),{status:200,headers:{'content-type':'application/json'}});};});
const txt=()=>f.evaluate(()=>document.querySelector('#main').innerText),foto=async n=>{await zz(400);await p.screenshot({path:O+W+'-'+n+'.png'})};
const k=async s=>{const r=await f.evaluate(s=>{const e=[...document.querySelectorAll(s)].find(e=>e.offsetParent!==null&&!e.disabled);if(!e)return 0;e.click();return 1},s);if(!r)T('botón '+s,0,await txt());await zz(500);return r};
const D=await p.evaluate(()=>guardadas.find(g=>/-01$/.test(g.folio)).folio),fac=()=>p.evaluate(x=>ventas.find(v=>v.folio===x).factura,D);
await f.evaluate(x=>IM.va('pedido',{f:x,t:'dinero'}),D);await zz(500);await k('.tabs .tab[data-x=dinero]');T('dice que ahí se cancela',/aquí mismo se cancela/.test(await txt()));await k('[data-a=factura]');await zz(1200);await p.screenshot({path:'/tmp/f0.png'});
const bot=()=>p.evaluate(()=>[...document.querySelectorAll('#modalFactura [data-fiscal-accion]')].filter(b=>b.offsetParent!==null).map(b=>b.textContent+(b.disabled?' (no)':''))),est=()=>p.evaluate(()=>document.querySelector('#modalFactura .nvFiscalIntegrada')?.innerText);

T('ya timbrada ofrece «Cancelar factura»',(await bot()).includes('Cancelar factura'),[await bot(),await est()]);console.log(await fac());
await p.evaluate(()=>$('#fa_cancel').click());await zz(900);T('el pedido ya lo sabe',/Factura de prueba|Cancelar o corregir la factura/i.test(await txt()),await txt());
await k('[data-a=factura]');await zz(1500);await p.evaluate(()=>document.querySelector('#modalFactura [data-fiscal-accion=cancelar]')?.click());await zz(500);
await p.evaluate(()=>{const r=[...document.querySelectorAll('#modalFactura [name=nvMot]')];const m=r.find(x=>x.value==='02')||r[0];m.checked=true;m.dispatchEvent(new Event('change',{bubbles:true}));m.scrollIntoView({block:'center'})});await p.evaluate(()=>document.querySelector('#modalFactura [data-fiscal-confirma=cancelar]').scrollIntoView({block:'end'}));await foto('9-cancelar-factura');
await p.evaluate(()=>document.querySelector('#modalFactura [data-fiscal-confirma=cancelar]')?.click());await zz(2500);T('la factura queda cancelada',/Factura cancelada/.test(await est()||''),await est());console.log(await fac());await p.evaluate(()=>$('#fa_cancel').click());await zz(800);T('y el pedido también lo dice',!/Factura de prueba/i.test(await txt()),await txt());
T('sin errores',!A.er.length,A.er);await A.b.close();console.log({ok,mal});
