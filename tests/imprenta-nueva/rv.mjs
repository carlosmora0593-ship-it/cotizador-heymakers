// permisos, sin internet, borrador, abrir desde Pedidos, bloqueo encima
import {abre,zz} from './rl.mjs';const {b,p,er,marco}=await abre(390,844);let ok=0;const va=(n,x,d)=>{x?ok++:console.log('MAL',n,d===undefined?'':JSON.stringify(d))};
await p.evaluate(()=>{document.documentElement.classList.remove('nvdOn');document.querySelector('#nvdBar')?.remove();window.__rolServidor=()=>'ventas';window.__v0=NuvoorVista.abre({nueva:true})});const f=await marco();await zz(400);
const k=(s,ms=200)=>f.evaluate(s=>{const e=document.querySelector(s);if(!e)return false;e.click();return true},s).then(async r=>{await zz(ms);return r});
const arma=async(i=2)=>{await k('[data-a=borr-no]');await k('[data-a=cot-que][data-x=impresion]');await f.evaluate(i=>{const c=NI.S.clientes[i];const x=document.querySelector('#flujo input');x.value=c.nombre.slice(0,5);x.dispatchEvent(new Event('input',{bubbles:true}))},i);await zz(150);await k('#flujo [data-a=cot-cli-ok]');await k('[data-a=cot-sig]');await k('[data-a=cot-sec][data-x=gran]');await k('[data-a=cot-prod][data-x=lona]',300)};
await arma();let t=await f.evaluate(()=>document.querySelector('#flujo').innerText);va('ventas no ve costo',!/te cuesta|ganas/i.test(t),t.slice(0,300));va('ventas no cambia precio',!/Cambiar precio/.test(t));va('ventas sin catálogo',await f.evaluate(()=>!NI.ve('cat')));
va('ventas no aplica precio',await f.evaluate(()=>!!NIP.aplica(IM.N.S.guardadas[0],'total',5,'cot').error));
// borrador tras recargar
await zz(700);await f.evaluate(()=>location.reload());await zz(300);let f2=await marco();await zz(800);await p.evaluate(()=>{NuvoorVista.cierra();NuvoorVista.abre({nueva:true})});await zz(500);
const g2=async()=>p.frames().find(x=>/imprenta\/index/.test(x.url()));const F=await g2();va('ofrece borrador',/a medias/.test(await F.evaluate(()=>document.body.innerText)),await F.evaluate(()=>document.body.innerText.slice(0,200)));
await F.evaluate(()=>document.querySelector('[data-a=borr-si]')?.click());await zz(400);va('sigue el borrador',/Lona/i.test(await F.evaluate(()=>document.querySelector('#flujo').innerText)));
// falla la nube
await p.evaluate(()=>{window.__c=DB.collection;DB.collection=n=>{const c=__c.call(DB,n);return n!=='cotizaciones'?c:{...c,doc:i=>({set:async()=>{throw {code:'red',message:'Failed to fetch'}},get:c.doc(i).get})}}});
await F.evaluate(()=>{document.querySelector('[data-a=cot-sig]').click();document.querySelector('[data-a=cot-sig]').click()});await zz(300);await F.evaluate(()=>document.querySelector('[data-a=cot-guarda]').click());await zz(700);
va('avisa que no subió',/No se guardó en la nube/.test(await F.evaluate(()=>document.body.innerText)),await F.evaluate(()=>document.body.innerText.slice(0,200)));await p.screenshot({path:'im/rv-falla.png'});
const fol=await p.evaluate(()=>{DB.collection=__c;return guardadas[guardadas.length-1].folio});await F.evaluate(()=>document.querySelector('[data-a=preg-si]')?.click());await zz(900);va('reintenta y sube',await p.evaluate(async f=>(await DB.collection('cotizaciones').doc(f).get()).exists,fol));
// desde Pedidos
await p.evaluate(()=>{window.__rolServidor=()=>'admin';NuvoorVista.cierra('sav')});await zz(300);
const ab=await p.evaluate(f=>{const e=document.querySelector('[data-load="'+f+'"]');if(!e)return 'no hay botón';e.click();return 'ok'},fol);await zz(500);va('abre desde Pedidos '+ab,await F.evaluate(f=>document.querySelector('#flujo').innerText.includes(f),fol),await F.evaluate(()=>document.querySelector('#flujo').innerText.slice(0,100)));
const con=await p.evaluate(()=>{const g=guardadas.find(g=>g.estado==='confirmada');NuvoorVista.cierra('sav');if(!g)return null;const e=document.querySelector('[data-load="'+g.folio+'"]');e&&e.click();return [!!e,NuvoorVista.abierta()]});await zz(200);va('confirmada va a la de siempre',con&&con[0]&&!con[1],con);
// el número total de cotizaciones no se dobla al reguardar
const n1=await p.evaluate(()=>guardadas.length);await p.evaluate(f=>NuvoorVista.abre({cot:f}),fol);await zz(300);await F.evaluate(()=>document.querySelector('[data-a=cot-guarda]').click());await zz(500);va('no se duplica',await p.evaluate(n=>guardadas.length===n,n1));
// bloqueo encima
await p.evaluate(()=>{NuvoorVista.abre({nueva:true});const u=usuarioActual();u.pin=u.pin||'1234';});await zz(300);await p.evaluate(()=>NuvoorVista.bloquea());await zz(500);const arr=await p.evaluate(()=>{const e=document.elementFromPoint(195,400);return [e&&e.closest('#acceso')?'acceso':e&&(e.id||e.className),document.querySelector('#acceso').hidden]});va('bloqueo encima',arr[0]==='acceso',arr);await p.screenshot({path:'im/rv-bloq.png'});
console.log('bien',ok,er);await b.close();
