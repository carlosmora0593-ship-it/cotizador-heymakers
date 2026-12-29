/* De corrido, como el dueño: abre la app, pone su PIN, llega solo a Hoy de la Imprenta nueva, se bloquea con el candado, otra persona entra con el suyo y ve lo que le toca, y recargar no pide el PIN. Con los SQL 100 y 120; SIN121 siempre. FO=capturas. */
import {psql,DB} from '../pin-unico/negocios.mjs';
import * as A from './app.mjs';
const {T,zz,I,x}=A,W=+(process.env.W||1366),H=+(process.env.H||860),FO=process.env.FO||'';
x(`update documentos set cuerpo='${JSON.stringify({equipo:[{id:A.dI,nombre:'Dueña Demo',rol:'admin',activo:true,pin:'4826'},{id:A.vend,nombre:'Rosa Ventas',rol:'ventas',activo:true,pin:'1357'},{id:A.TAL,nombre:'Tomás Taller',rol:'produccion',activo:true,pin:'7788'}]})}' where cuenta_id='${I}' and coleccion='config' and doc_id='equipo';`);
psql(DB,['-f','sql/100-pin-unico.sql']);psql(DB,['-f','sql/120-permisos-por-puesto.sql']);
const Z=await A.entra(A.dI,{W,H,camara:true}),e=Z.e,cuando=async(fn,ms=12000)=>{const t=Date.now();while(Date.now()-t<ms){if(await fn())return true;await zz(200);}return false;};
const foto=async n=>{if(FO){await zz(700);await e(()=>document.querySelectorAll('.toast.show').forEach(t=>t.classList.remove('show')));await Z.p.screenshot({path:FO+n+'.png'});}};
const puesta=()=>e(()=>{const n=document.querySelector('.npk');return !!n&&!n.hidden;}),pin=async v=>{for(const k of v)await e(k=>document.querySelector('.npk .tec [data-x="'+k+'"]').click(),k);await e(()=>document.querySelector('.npk [data-a=listo]')?.click());await zz(900);await e(()=>{const n=document.querySelector('.npk');if(n.dataset.f==='ofrece')[...n.querySelectorAll('[data-a]')].find(b=>/Ahora no/.test(b.innerText)).click();else if(n.dataset.f==='op')n.querySelector('[data-a=entrar]').click();});await zz(900);};
const marco=()=>Z.p.frames().find(f=>/imprenta\/index/.test(f.url())),vista=()=>cuando(async()=>{const f=marco();return f&&await e(()=>{const i=document.querySelector('iframe[src*="imprenta/index"]');return !!i&&i.offsetParent!==null||(i&&getComputedStyle(i).display!=='none');})&&await f.evaluate(()=>/Cobrado hoy/.test(document.body.innerText)).catch(()=>0);});
T('al abrir pide el PIN',await cuando(puesta));await zz(500);await foto('1-abre');await pin('4826');
await e(()=>document.querySelectorAll('.pdFondo,.pdBanner').forEach(m=>m.remove()));
T('entra y llega solo a la Imprenta nueva',await vista(),await e(()=>[...document.querySelectorAll('iframe')].map(i=>i.src)));await zz(1200);await foto('2-hoy');
const toca=a=>marco().evaluate(a=>{const b=[...document.querySelectorAll('[data-a="'+a+'"]')].find(b=>b.offsetParent);if(b)b.click();return !!b;},a);
T('el candado está a la vista y bloquea',await toca('bloquea')&&await cuando(puesta));await pin('1357');T('entra Rosa y ve lo de Ventas',await cuando(async()=>!await puesta())&&await e(()=>usuarioActual().nombre==='Rosa Ventas'&&rolActual()==='ventas')&&await marco().evaluate(()=>/Rosa/.test(document.body.innerText)||!!document.querySelector('.av')));await zz(1000);await foto('3-ventas');
await Z.abre();await zz(3500);T('recargar no le pide el PIN otra vez',!await puesta()&&await e(()=>usuarioActual().nombre==='Rosa Ventas'));T('y vuelve sola a la vista nueva',await vista());
T('sin errores',!Z.er.length,Z.er);await Z.b.close();A.fin();
