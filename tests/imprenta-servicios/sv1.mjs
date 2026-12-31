import {b,p,f,er,k,pone,sube,ver,tx,foto,rev,di,mal,zz,A1,A2,A3,A4,W,H,fin,recto,autoriza} from './sv.mjs';
try{
await f.evaluate(()=>document.querySelector('[data-a=cotizar]').click());await zz(300);await k('[data-a=cot-que][data-x=impresion]');
await pone('[data-c=cot-cli]','Café Naranjo');await k('[data-a=cot-sig]');await k('[data-a=cot-sec][data-x=digital]');await k('[data-a=cot-prod][data-x=tarjetas]');await rev('detalle');await zz(900);
const tot=()=>ver(()=>0).then(()=>f.evaluate(()=>IM.N.calcula(IM.ui.cot?IM.ui.cot():JSON.parse(parent.localStorage.nuvoor_vista_borrador).q).total));await zz(700);const t0=await tot();
di('pide el diseño',/Diseño del cliente/.test(await tx('#svArte')),await tx('#svArte'));
await f.evaluate(()=>document.querySelector('#svArte').scrollIntoView({block:'center'}));await foto('1-cotizar-sin');
await sube('#svArte .sv-cara:nth-child(1) input',A1);await sube('#svArte .sv-cara:nth-child(2) input',A2);await rev('con diseño');
await f.evaluate(()=>document.querySelector('#svArte').scrollIntoView({block:'center'}));await foto('2-cotizar-con');
console.log(await tx('#svArte'));await zz(500);di('el precio no cambia',t0>0&&t0===await tot(),t0);
await k('[data-a=cot-sig]');await k('[data-a=cot-sig]');await rev('revisa');await foto('3-revisa');di('dice el archivo',/frente\.jpg/.test(await tx('#flujo')));
await k('[data-a=cot-confirma]',900);await rev('confirma');await k('[data-a=pg-forma][data-x=Efectivo]',150);await k('[data-a=pg-ok]',3000);await rev('confirmado');await foto('4-confirmado');
const F=await ver(()=>guardadas[guardadas.length-1].folio);console.log(F,await ver(F=>{const g=guardadas.find(x=>x.folio===F);return JSON.stringify({ap:g.apps.map(a=>[a.id,a.ubic,a.ancho,a.alto,a.art&&a.art.px,!!(a.art||{}).orig,a.tecnicaId]),it:g.items[0].apps.length,est:estadoDiseno(g),op:g.op&&g.op.estatus})},F));
await k('[data-a=ve-pedido]');await rev('pedido');await foto('5-pedido');
di('le toca a Diseño',await f.evaluate(F=>IM.N.sigue(IM.N.de(F)).k==='preprensa',F));
await f.evaluate(()=>IM.va('diseno'));await zz(400);await rev('diseno');await foto('6-diseno');await k('[data-a=dis-f][data-x=pp]');di('filtro pre prensa',/Tarjetas|Café Naranjo/.test(await tx('#main')),await tx('#main'));
await f.evaluate(F=>IM.va('pedido',{f:F,t:'diseno'}),F);await zz(500);await rev('tab diseno');await foto('7-tab-diseno');
await k('[data-a=sigue]',700);await recto();await rev('pp');await foto('8-pp');console.log(await tx('#flujo'));
await k('[data-a=pp-ok]',1500);await rev('pp ok');await foto('9-pp-lista');console.log(await tx('#flujo'));
await k('#flujo [data-a=pp-abre]',600);await recto();await k('[data-a=pp-op][data-y=en][data-x=una]');await rev('una');await foto('10-pp-vuelta');await k('[data-a=pp-op][data-y=en][data-x=t1319]');await k('[data-a=pp-ok]',1500);
di('sigue el visto bueno',await f.evaluate(F=>IM.N.sigue(IM.N.de(F)).k==='visto',F));await autoriza(F);di('sigue liberar',await f.evaluate(F=>IM.N.sigue(IM.N.de(F)).k==='liberar',F),await f.evaluate(F=>IM.N.sigue(IM.N.de(F)),F));await f.evaluate(F=>IM.va('pedido',{f:F,t:'diseno'}),F);await zz(400);await k('[data-a=libera]',1500);
di('liberado',await ver(F=>estadoDiseno(guardadas.find(x=>x.folio===F))==='liberado',F));await f.evaluate(F=>IM.va('pedido',{f:F,t:'diseno'}),F);await zz(400);await rev('liberado');await foto('11-liberado');
await f.evaluate(F=>IM.va('pedido',{f:F,t:'taller'}),F);await zz(400);await rev('taller');await foto('12-taller');console.log(await tx('#main'));
const pd=await ver(async F=>{const g=guardadas.find(x=>x.folio===F),x=await NuvoorArteSvc.pdf(g,NuvoorArteSvc.lista(g));const b=new Uint8Array(await x.blob.arrayBuffer());let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return [x.nombre,x.esc,btoa(s)]},F);(await import('fs')).writeFileSync('/tmp/imprimir.pdf',Buffer.from(pd[2],'base64'));console.log(pd[0],pd[1],pd[2].length);
di('bitácora',await ver(F=>guardadas.find(x=>x.folio===F).op.bitacora.filter(b=>/Pre prensa lista/.test(b.texto)).length===2,F),await ver(F=>guardadas.find(x=>x.folio===F).op.bitacora.map(b=>b.texto),F));
}catch(e){mal.push(['EXC',e.stack.slice(0,400)]);await foto('exc')}
await fin();
