/* Un negocio nuevo, sin ningún PIN: el dueño crea el suyo, entra, y desde ahí la pantalla se bloquea y lo reconoce. */
import {psql,DB} from '../pin-unico/negocios.mjs';
import * as A from './app.mjs';
const {T,zz,I,x}=A;
x(`delete from nuvoor_imprenta_pines where cuenta_id='${I}';update documentos set cuerpo='${JSON.stringify({equipo:[{id:A.dI,nombre:'Dueña Demo',rol:'admin',activo:true}]})}' where cuenta_id='${I}' and coleccion='config' and doc_id='equipo';`);
psql(DB,['-f','sql/100-pin-unico.sql']);
const Z=await A.entra(A.dI,{W:+(process.env.W||390),H:+(process.env.H||844)}),e=Z.e;
T('pide crear el PIN',await Z.espera(()=>!!document.querySelector('.pdFondo #pdPin')&&!!window.NuvoorCandado?.estado()),await e(()=>[!!document.querySelector('.pdFondo'),window.NuvoorCandado?.estado(),!document.querySelector('#acceso').hidden]));
const pon=v=>e(v=>{for(const s of ['#pdPin','#pdPin2']){const i=document.querySelector(s);i.value=v;i.dispatchEvent(new Event('input',{bubbles:true}));}const k=document.querySelector('#pdOk');if(!k.checked)k.click();document.querySelector('#pdGo').click();},v);
await pon('482615');await zz(500);T('dice cuántos números lleva',await e(()=>/lleva 4 números/.test(document.querySelector('#pdErr').innerText)),await e(()=>document.querySelector('#pdErr').innerText));
await pon('4826');T('se guarda y queda adentro',await Z.espera(()=>!document.querySelector('.pdFondo #pdPin')&&document.querySelector('#acceso').hidden&&rolActual()==='admin'),await e(()=>document.querySelector('.pdFondo')?.innerText));
await e(()=>bloqueaPantalla(true));T('ya se bloquea',await Z.espera(()=>{const n=document.querySelector('.npk');return !!n&&!n.hidden&&n.dataset.f==='pin';}));
for(const k of '4826')await e(k=>document.querySelector('.npk .tec [data-x="'+k+'"]').click(),k);await e(()=>document.querySelector('.npk [data-a=listo]')?.click());await zz(900);T('y lo reconoce',await e(()=>document.querySelector('.npk').hidden||['ofrece','op'].includes(document.querySelector('.npk').dataset.f)),await e(()=>document.querySelector('.npk').innerText));
T('sin errores',!Z.er.length,Z.er);await Z.b.close();A.fin();
