// Pedidos viejos, varios conceptos, copias, cancelar, repetir, reemplazar, quitar la liberación y archivo borroso
import {b,p,f,er,k,pone,sube,ver,tx,foto,rev,di,mal,zz,A1,A2,A3,A4,fin,recto,autoriza} from './sv.mjs';
const S=(F)=>f.evaluate(F=>{const N=IM.N,g=N.de(F),s=N.sigue(g);return {k:s.k,t:s.t,s:s.s,lleva:N.llevaArte(g),est:N.estDiseno(g),e:g.op&&g.op.estatus,sig:g.op&&N.sigEst(g)}},F);
const hace=(pid,o={})=>f.evaluate(async(pid,o)=>{const N=IM.N,M=N.M,q=N.nueva();q.cliente='Ejemplo';q.modo='impresion';q.svc={pid,st:M.svStDefault(pid)};Object.assign(q.svc.st,o.st||{});if(o.sel)Object.assign(q.svc.st.sel,o.sel);q.desc=M.svDesc(pid,q.svc.st);M.guardaItemActivo(q);for(const x of o.mas||[]){const it=N.itemBlanco('impresion');it.svc={pid:x,st:M.svStDefault(x)};it.desc=M.svDesc(x,it.svc.st);q.items.push(it)}
 const g=N.guarda(q);await N.asegura(N.de(q.folio));if(o.no)return q.folio;const r=await N.confirma(q.folio,{tipo:'anticipo',monto:10,forma:'Efectivo'});return r.error?'ERR '+r.error:r.folio},pid,o);
/* como quedaba antes: sin «apps» del servicio */
const viejo=async(pid,est,o)=>{const F=await hace(pid,o);await ver(async(F,est)=>{const g=guardadas.find(x=>x.folio===F);g.apps=[];(g.items||[]).forEach(i=>i.apps=[]);g.op.estatus=est;g.op.historial=[{estatus:'Pendiente'}].concat(est==='Pendiente'?[]:[{estatus:est}]);await guardaOrden(F)},F,est);return F};
const crudo=F=>ver(F=>{const g=guardadas.find(x=>x.folio===F);return JSON.stringify([g.apps.length,(g.items||[]).map(i=>i.apps.length),(g.op.bitacora||[]).map(b=>b.texto)])},F);
const subeA=async(F,id,a,ms)=>{await f.evaluate(F=>IM.va('pedido',{f:F,t:'diseno'}),F);await zz(300);await sube('[data-c=arte-sube][data-x="'+id+'"]',a,ms||1800)};
try{
// viejos
for(const e of ['Pendiente','En diseño']){const F=await viejo('lona',e),s=await S(F);di('viejo '+e+' pasa por Diseño',s.k==='artes'&&s.lleva&&s.est==='sin',s)}
for(const e of ['En impresión','En aplicación','Control de calidad','Empacada','Lista para entregar']){const F=await viejo('lona',e),s=await S(F);di('viejo '+e+' sigue igual',!s.lleva&&s.est==='noaplica'&&['producir','avisar'].includes(s.k),s);const c0=await crudo(F);if(e!=='Lista para entregar'){await f.evaluate((F,x)=>IM.N.produce(F,x),F,s.sig);const s2=await S(F);di('avanza '+e,s2.e===s.sig,s2);di('no escribió arte',(await crudo(F)).startsWith('[0,[0]'),c0)}}
{const F=await viejo('lona','En impresión');await ver(async F=>{const g=guardadas.find(x=>x.folio===F);g.op.estatus='Detenida';g.op.historial.push({estatus:'Detenida'});await guardaOrden(F)},F);const s=await S(F);di('detenida que ya imprimía',!s.lleva&&s.k==='producir',s)}
{const F=await viejo('lona','Pendiente'),s=await S(F);const r=await f.evaluate(F=>IM.N.sinLiberar(IM.N.de(F),'En impresión'),F);di('avisa sin liberar',r===true);await f.evaluate(F=>IM.N.produce(F,'En impresión'),F);const s2=await S(F);di('pasada así no se atora',s2.e==='En impresión'&&s2.k==='producir',s2)}
// copias
{const F=await hace('copias'),s=await S(F);di('copias directo a producción',!s.lleva&&s.k==='producir'&&s.sig==='En impresión',s);await f.evaluate(F=>IM.va('pedido',{f:F,t:'diseno'}),F);await zz(300);await rev('copias');di('dice no lleva',/No lleva diseño/.test(await tx('#main')));await k('[data-a=sv-nolleva]',900);const s2=await S(F);di('copias con diseño',s2.lleva&&s2.k==='artes',s2);await k('[data-a=sv-nolleva]',900);di('regresa',!(await S(F)).lleva,await S(F))}
// varios conceptos: lona + tarjetas + copias
{const F=await hace('lona',{mas:['tarjetas','copias']}),s=await S(F);console.log(JSON.stringify(s));di('varios: faltan 3',s.k==='artes'&&/lona/.test(s.s)&&/frente y vuelta/.test(s.s)&&!/copias/i.test(s.s),s);
 const ids=await f.evaluate(F=>IM.N.appsDe(IM.N.de(F)).map(a=>a.id),F);di('ids distintos',new Set(ids).size===3,ids);await subeA(F,ids[0],A3);await subeA(F,ids[1],A1);await subeA(F,ids[2],A2);let s2=await S(F);di('sigue pre prensa',s2.k==='preprensa',s2);await rev('varios');await foto('v-diseno');
 for(let i=0;i<3;i++){await f.evaluate(F=>{const N=IM.N;IM.va('pedido',{f:F,t:'diseno'});document.querySelector('[data-a=sigue]').click()},F);await zz(600);await recto();await rev('pp '+i);if(i===0)await foto('v-lona');await k('[data-a=pp-ok]',500);if(await f.evaluate(()=>!document.querySelector('#velo').hidden))await k('[data-a=preg-si]',900);await zz(900)}
 s2=await S(F);di('sigue el visto bueno',s2.k==='visto',s2);await autoriza(F);s2=await S(F);di('para liberar',s2.k==='liberar',s2);
 // guardar otra vez el pedido conserva la pre prensa
 let r=await f.evaluate(F=>IM.N.nota(F,'Nota de ejemplo'),F);di('nota',!r.error,r);s2=await S(F);di('conserva pre prensa',s2.k==='liberar',s2);
 r=await f.evaluate(F=>IM.N.libera(F),F);s2=await S(F);di('liberado',s2.est==='liberado'&&s2.k==='producir'&&s2.sig==='En impresión',s2);
 // reemplazar después de liberar
 await subeA(F,ids[0],A4);s2=await S(F);di('reemplazar quita liberación y pide pre prensa',s2.est==='revision'&&s2.k==='preprensa',s2);
 await f.evaluate(()=>document.querySelector('[data-a=sigue]').click());await zz(600);await recto();await foto('v-borrosa');di('dice borroso',/borroso/.test(await tx('#flujo')),await tx('#flujo'));await k('[data-a=pp-ok]',500);di('pregunta',/borroso/.test(await tx('#velo')));await foto('v-pregunta');await k('[data-a=preg-si]',1400);di('versión 2',await ver(F=>appsDelPedido(guardadas.find(x=>x.folio===F))[0].art.version===2,F));
 r=await f.evaluate(F=>IM.N.libera(F),F);await f.evaluate(F=>IM.va('pedido',{f:F,t:'taller'}),F);await zz(400);await rev('taller');await foto('v-taller');
 const doc=await ver(F=>htmlOrden(guardadas.find(x=>x.folio===F)),F);di('orden impresa dice el diseño',/Diseño<\/h3>/.test(doc)&&/por hoja de/.test(doc)&&!/undefined|NaN/.test(doc),doc.match(/undefined|NaN/));
 const z=await ver(async F=>{let n=null;const o=window.descargaBlob;descargaBlob=async(b,x)=>{const Z=await JSZip.loadAsync(b);n=[x,Object.keys(Z.files)]};if(typeof JSZip==='undefined')return 'sin JSZip';await zipDisenos(F);descargaBlob=o;return n},F);console.log('zip',JSON.stringify(z));
 // repetir pedido
 await f.evaluate(F=>IM.va('pedido',{f:F,t:'resumen'}),F);await zz(300);await rev('resumen');await k('[data-a=ped-copia]',900);await rev('repetido');const c=await f.evaluate(()=>{const t=document.querySelector('#flujo').innerText;return t.slice(0,900)});di('copia trae los archivos',/chica\.jpg|frente\.jpg/.test(c),c)}
}catch(e){mal.push(['EXC',e.stack.slice(0,500)]);await foto('exc')}
await fin();
