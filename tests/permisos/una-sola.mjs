/* Una sola Imprenta (29 dic 2026): nadie llega a la pantalla de antes y lo que sólo se hacía ahí se abre desde la nueva, con una sola forma de volver. */
import * as A from './app.mjs';
const {T,zz,hasta,I}=A,W=+(process.env.W||1366),H=+(process.env.H||900),FO=process.env.FO||'';
const marco=async z=>{for(let i=0;i<120;i++){const f=z.p.frames().find(f=>/imprenta\/index/.test(f.url()));if(f){try{if(await f.evaluate(()=>!!document.querySelector('#main')?.innerText&&!!window.IM))return f;}catch(e){}}await zz(150);}throw Error('no abrió la vista');};
const arriba=z=>z.e(()=>{const e=document.elementFromPoint(innerWidth/2,innerHeight/2);return e?(e.closest('[class^=pd],#vistaNueva,#nvPrestado,#nvTelon,.nv-cortina,.npk,.modal,#acceso,#auth,dialog')||{id:'CLASICA '+e.tagName+e.id}).id||'modal':'nada'});
const foto=async(z,n)=>FO&&z.p.screenshot({path:FO+'/'+n+'.png'});
const PUESTOS=[['administrador',A.dI],['ventas',A.vend],['diseño',A.DIS],['producción',A.TAL]].filter(x=>x[1]);
const Z=await Promise.all(PUESTOS.map(async([n,u])=>{const z=await A.entra(u,{W,H});z.n=n;/* el dueño de ejemplo no tiene PIN: se quita esa ventana, que tiene sus propias pruebas */T(n+': antes de entrar no se asoma el cotizador',!/CLASICA/.test(await arriba(z)),await arriba(z));await z.p.addStyleTag({content:'.pdFondo,.pdBanner{display:none!important}'});await z.espera(()=>!document.querySelector('.nv-cortina'));if(await z.e(()=>!!document.querySelector('.npk [data-rel=soy]')))console.log('  '+n+' escoge su nombre');await z.e(u=>{const b=document.querySelector('.npk [data-rel=soy][data-x="'+u+'"]');if(b)b.click();},u);return z;}));
for(const z of Z){
  z.f=await marco(z);T(z.n+': al entrar se ve la vista nueva, sola',(await arriba(z))==='vistaNueva',await arriba(z));
  const r=await z.f.evaluate(async()=>{const mal=[],V=['hoy','pedidos','taller','diseno','vender','clientes','dinero','materiales','equipo','catalogo','archivo','ajustes','ayuda'];let k=0;
    const rev=d=>{document.querySelectorAll('button,a,h1,h2,p,span,small,label').forEach(b=>{if(!b.children.length&&b.offsetParent&&/de siempre|pantalla de antes|versi[oó]n (pasada|anterior de Nuvoor)|cl[aá]sic/i.test(b.textContent))mal.push(d+': '+b.textContent.trim().slice(0,60));});k++;};
    for(const v of V){try{IM.va(v,{});}catch(e){mal.push(v+' '+e.message);continue;}await new Promise(r=>setTimeout(r,120));rev(v);const n=document.querySelectorAll('#main .tabs .tab').length;for(let i=0;i<n;i++){const t=document.querySelectorAll('#main .tabs .tab')[i];if(!t)break;t.click();await new Promise(r=>setTimeout(r,90));rev(v+' '+t.textContent);}}
    for(const g of parent.NuvoorVista.guardadas.slice(0,6))for(const t of ['resumen','diseno','taller','dinero','papeles','bitacora']){IM.va('pedido',{f:g.folio,t});await new Promise(r=>setTimeout(r,60));rev('pedido '+t);}
    return {mal:[...new Set(mal)],k};});
  T(z.n+': '+r.k+' pantallas sin botones ni textos de la versión pasada',!r.mal.length,r.mal);
  T(z.n+': y en todas sigue la vista nueva al frente',(await arriba(z))==='vistaNueva',await arriba(z));
}
const D=Z[0],f=D.f,ve=(...a)=>f.evaluate(...a);
/* las piezas prestadas */
await ve(()=>IM.va('equipo',{t:'asistencia'}));await zz(900);
const partes=await ve(()=>[...document.querySelectorAll('[data-a=asi-ab]')].map(b=>[b.dataset.x,b.textContent.trim()]));
T('Equipo ofrece las partes de Personal',partes.length>=3,partes);
for(const [k,t] of partes){await ve(k=>document.querySelector('[data-a=asi-ab][data-x="'+k+'"]').click(),k);await zz(1500);
  const r=await D.e(()=>({id:NuvoorVista.prestado()?.id,t:document.querySelector('#npTit').textContent,txt:document.querySelector('.npCuerpo').innerText.replace(/\s+/g,' ').trim().slice(0,160),vuelve:[...document.querySelectorAll('.npCuerpo button')].filter(b=>b.offsetParent&&/^(‹ )?(volver|personal)$/i.test(b.innerText.trim())).length}));
  await foto(D,'personal-'+k);T('Personal «'+t+'» se abre dentro, con contenido y una sola forma de volver',r.id==='tab-asi'&&r.txt.length>20&&!r.vuelve&&(await arriba(D))==='nvPrestado',[await arriba(D),await D.e(()=>document.elementFromPoint(innerWidth/2,innerHeight/2).outerHTML.slice(0,200)),r]);
  await D.p.click('#npVuelve');await zz(250);T('y «Volver» regresa a Equipo',(await arriba(D))==='vistaNueva'&&await ve(()=>IM.ui.vista)==='equipo'&&await D.e(()=>!!document.querySelector('main #tab-asi, #tab-asi')&&!document.querySelector('.npCuerpo #tab-asi')),await arriba(D));}
await ve(()=>IM.va('ajustes',{t:'fac'}));await zz(400);await ve(()=>IM.A['fi-a']());await zz(900);await foto(D,'sat');
T('la conexión con el SAT se abre dentro',await D.e(()=>NuvoorVista.prestado()?.id==='cardTimbrado'&&document.querySelector('.npCuerpo').innerText.length>80));
await D.p.keyboard.press('Escape');await zz(250);T('Escape también regresa',(await arriba(D))==='vistaNueva'&&await D.e(()=>!!document.querySelector('#tab-set #cardTimbrado')));
await ve(()=>IM.A['pl-a']('cambiar'));await zz(500);T('«Ver los planes» abre encima',await D.e(()=>!document.querySelector('#modalPlanes').hidden));await D.e(()=>document.querySelector('#planesCerrar').click());
await ve(()=>IM.A.cuenta());await zz(300);await foto(D,'cuenta');const c=await ve(()=>document.querySelector('#hoja').innerText);T('Tu cuenta tiene cambiar de persona, plan y cerrar sesión',/Cambiar de persona/.test(c)&&/Mi plan/.test(c)&&/Cerrar sesión/.test(c),c);
T('un vendedor no ve el plan ni ajustes en su cuenta',!/Mi plan|Ajustes/.test(await Z[1].f.evaluate(()=>{IM.A.cuenta();return document.querySelector('#hoja').innerText;})));
/* respaldo: ida y vuelta sin cambiar nada */
const antes=await D.e(()=>JSON.stringify([cat.articulos.length,P.margen,guardadas.length]));
const imp=await D.e(async()=>{const t=JSON.stringify({cat,P});const f=new File([t],'r.json',{type:'application/json'});const r=await NuvoorVista.ajustes.importa(f);return [r,(await NuvoorVista.ajustes.importa(new File(['hola'],'x.json')))];});
T('subir un respaldo deja lo mismo y un archivo ajeno se rechaza',imp[0].ok&&!!imp[1].error&&antes===await D.e(()=>JSON.stringify([cat.articulos.length,P.margen,guardadas.length])),imp);
/* plan vencido: se consulta en la nueva, con el aviso arriba */
await D.e(()=>{CUENTA.vence='2025-01-01';window.__cambioSuspensionNuvoor();});await ve(()=>{const v=document.querySelector('#velo');if(!v.hidden)v.click();});
await ve(()=>IM.va('pedidos',{}));await zz(250);T('con el plan suspendido el aviso sale en la vista nueva',/suspendido/.test(await ve(()=>document.querySelector('#main').innerText)));await foto(D,'suspendido');
{const r=await D.e(async()=>{const g=guardadas.find(g=>!g.op);const a=await NuvoorVista.guardaCotizacion(g);return [a.error||'',NuvoorVista.ajustes.exporta().error||''];});T('suspendido: consulta, pero no guarda ni descarga',r.every(Boolean),r);T('y nunca aparece la pantalla de antes',(await arriba(D))==='vistaNueva',await arriba(D));}
for(const z of Z)T(z.n+': sin errores en la página',!z.er?.length,z.er);
A.fin?await A.fin(Z):await Promise.all(Z.map(z=>z.b?.close()));
