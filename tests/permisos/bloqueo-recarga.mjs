/* La pantalla de bloqueo anterior no se ve nunca: ni al recargar, ni al bloquear, ni si la nueva tarda o falla. Correr como candado.mjs. FO=prefijo de capturas, W y H. */
import {psql,DB} from '../pin-unico/negocios.mjs';
import * as A from './app.mjs';
const {T,zz,I,x}=A,W=+(process.env.W||1366),H=+(process.env.H||860),FO=process.env.FO||'';
const EQ=[{id:A.dI,nombre:'Dueña Demo',rol:'admin',activo:true,pin:'4826'},{id:A.vend,nombre:'Rosa Ventas',rol:'ventas',activo:true,pin:'1357'},{id:A.TAL,nombre:'Tomás Taller',rol:'produccion',activo:true,pin:'7788'}];
const equipo=L=>x(`update documentos set cuerpo='${JSON.stringify({equipo:L})}' where cuenta_id='${I}' and coleccion='config' and doc_id='equipo';`);
equipo(EQ);psql(DB,['-f','sql/100-pin-unico.sql']);psql(DB,['-f','sql/120-permisos-por-puesto.sql']);
const Z=await A.entra(A.dI,{W,H,camara:true}),e=Z.e,foto=async n=>{if(FO){await zz(350);await Z.p.screenshot({path:FO+n+'.png'});}};
/* apunta, cuadro por cuadro, qué pantalla se está viendo */
await Z.p.evaluateOnNewDocument(()=>{window.__vio=[];const ve=n=>n&&!n.hidden&&getComputedStyle(n).display!=='none'&&n.getBoundingClientRect().height>0;
 const mira=()=>{const d=document;if(d.body){const s=ve(d.querySelector('#acceso'))?'ANTERIOR':ve(d.querySelector('.npk'))||[...d.querySelectorAll('.npk')].some(ve)?'nueva':ve(d.querySelector('.nv-cortina'))||ve(d.querySelector('#nvTelon'))?'cortina':'app';if(__vio[__vio.length-1]!==s)__vio.push(s);}requestAnimationFrame(mira);};requestAnimationFrame(mira);
 const f0=window.fetch;window.fetch=async(u,o)=>{const m=window.sessionStorage.getItem('__pin');if(m&&o&&/nuvoor_pin_estado/.test(String(o.body||''))){if(m==='falla')return new Response(JSON.stringify({data:null,error:{code:'XX000',message:'falla'}}));await new Promise(r=>setTimeout(r,+m));}return f0(u,o);};});
const vio=()=>e(()=>__vio),modo=m=>Z.espera(m=>document.querySelector('.npk:not([hidden])')?.dataset.f===m,m),carga=()=>Z.p.reload({waitUntil:'domcontentloaded'}),texto=()=>e(()=>(document.querySelector('.nv-cortina')||document.querySelector('.npk:not([hidden])'))?.innerText||'');
const pin=async v=>{for(const k of v)await e(k=>document.querySelector('.npk .tec [data-x="'+k+'"]').click(),k);await e(()=>document.querySelector('.npk [data-a=listo]')?.click());await zz(600);};
const toca=q=>e(q=>{const b=document.querySelector(q);if(!b)return 0;b.click();return 1;},q),solo=async(n)=>{const v=await vio();T(n+': nunca se ve la anterior',!v.includes('ANTERIOR'),v);return v;};
/* 1. recargar con la pantalla puesta */
await modo('pin');await carga();await modo('pin');await zz(1500);let v=await solo('al recargar');T('pasa de «Abriendo» a la del PIN sin nada en medio',JSON.stringify(v)===JSON.stringify(['cortina','nueva'])||JSON.stringify(v)===JSON.stringify(['app','cortina','nueva']),v);await foto('1-recarga');
/* 2. primera vez en el aparato: no recuerda nada y la base tarda */
await e(()=>{Object.keys(localStorage).filter(k=>/nuvoor_pin_/.test(k)).forEach(k=>localStorage.removeItem(k));sessionStorage.setItem('__pin','5000');});await carga();await zz(4500);T('mientras tarda dice «Abriendo tu imprenta»',/Abriendo tu imprenta/.test(await texto()),await texto());await foto('2-tarda');await modo('pin');await zz(800);await solo('si la base tarda');
await e(()=>sessionStorage.removeItem('__pin'));
await pin('4826');await modo('ofrece').catch(()=>0);await toca('.npk [data-a=aqui]')||await toca('.npk [data-a=entrar]');T('entra la dueña',await Z.espera(()=>[...document.querySelectorAll('.npk')].every(n=>n.hidden)&&rolActual()==='admin'&&!document.body.classList.contains('sin-acceso')),await vio());
/* 3. bloquear y bloqueo por inactividad */
await zz(800);await e(()=>{__vio.length=0;bloqueaPantalla(true);});await modo('pin');await zz(800);await solo('al bloquear');
/* 4. la base falla */
await e(()=>{Object.keys(localStorage).filter(k=>/nuvoor_pin_/.test(k)).forEach(k=>localStorage.removeItem(k));sessionStorage.setItem('__pin','falla');});await carga();
T('si no abre, lo dice y deja volver a intentar',await Z.espera(()=>/No abrió la pantalla del PIN/.test(document.querySelector('.nv-cortina')?.innerText||'')),await texto());await foto('3-no-abrio');T('todavía sin la salida',!await e(()=>!!document.querySelector('[data-rel=lista]')));
await toca('[data-rel=otra]');await zz(3000);T('a la segunda da una salida',await Z.espera(()=>!!document.querySelector('[data-rel=lista]')),await texto());await solo('si la base falla');await foto('4-salida');
await toca('[data-rel=lista]');T('la salida enseña los nombres con el estilo nuevo',/Tomás/.test(await texto()),await texto());await foto('5-nombres');await toca('.npk [data-rel=soy][data-x="'+A.TAL+'"]');await zz(500);
if(await e(()=>!!document.querySelector('.npk .cl'))){await e(()=>{document.querySelector('.npk .cl').value='7788';document.querySelector('.npk form button').click();});await zz(500);}
T('y se puede trabajar',await e(()=>!document.body.classList.contains('sin-acceso')&&usuarioActual().nombre==='Tomás Taller'),await e(()=>[document.body.className,usuarioActual().nombre]));
await e(()=>{sessionStorage.removeItem('__pin');__vio.length=0;bloqueaPantalla(true);});await zz(1500);await solo('al bloquear sin la base');
/* 5. un negocio sin ningún PIN */
x(`delete from nuvoor_imprenta_pines where cuenta_id='${I}';`);equipo(EQ.map(({pin,...u})=>u));await e(()=>{localStorage.clear();sessionStorage.clear();localStorage.setItem('cotizador_tour','1');});await carga();
await Z.espera(()=>!!document.querySelector('.npk [data-rel=soy]'));await foto('6-sin-pin');T('sin PIN se escoge el nombre',/Rosa/.test(await texto()),await texto());await solo('sin PIN');await toca('.npk [data-rel=soy][data-x="'+A.dI+'"]');await zz(800);
T('entra con su perfil',await e(()=>!document.body.classList.contains('sin-acceso')&&usuarioActual().nombre==='Dueña Demo'),await e(()=>[document.body.className,usuarioActual().nombre]));
T('sin errores de la app',!Z.er.length,Z.er);await Z.b.close();A.fin();
