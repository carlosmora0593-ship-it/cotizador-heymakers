/* Los ajustes del PIN único en la Imprenta nueva: checador, largo, cámara, PIN de cada quien, persona nueva y bloqueo solo. SIN=1: la base todavía sin el SQL 100. Correr como vista.mjs. */
import {psql,DB} from '../pin-unico/negocios.mjs';
import * as A from './app.mjs';
const {T,zz,hasta,doc,docs,I,q,x}=A,W=+(process.env.W||1366),H=+(process.env.H||860),FO=process.env.FO||'',SIN=!!process.env.SIN;
const EQ=[{id:A.dI,nombre:'Dueña Demo',rol:'admin',activo:true,pin:'4826'},{id:A.vend,nombre:'Rosa Ventas',rol:'ventas',activo:true,pin:'1357'},{id:A.V2,nombre:'Beto Ventas',rol:'ventas',activo:true,pin:'1357'},{id:A.TAL,nombre:'Tomás Taller',rol:'produccion',activo:true,pin:'7788'},{id:A.DIS,nombre:'Dana Diseño',rol:'diseno',activo:true}];
x(`update documentos set cuerpo='${JSON.stringify({equipo:EQ})}' where cuenta_id='${I}' and coleccion='config' and doc_id='equipo';delete from rest_personal_terminales where cuenta_id='${I}';`);
if(!SIN)psql(DB,['-f','sql/100-pin-unico.sql']);if(!process.env.SOLO)psql(DB,['-f','sql/120-permisos-por-puesto.sql']);
const Z=await A.entra(A.dI,{W,H,camara:true}),e=Z.e,modo=m=>Z.espera(m=>document.querySelector('.npk:not([hidden])')?.dataset.f===m,m),libre=()=>Z.espera(()=>document.querySelector('#acceso').hidden);
const pin=async v=>{for(const k of v)await e(k=>document.querySelector('.npk .tec [data-x="'+k+'"]').click(),k);if(await e(()=>!!document.querySelector('.npk [data-a=listo]')))await e(()=>document.querySelector('.npk [data-a=listo]').click());await zz(500);};
const cuando=async(fn,ms=12000)=>{const t=Date.now();while(Date.now()-t<ms){if(await fn())return true;await zz(200);}return false;};
const hs=p=>q(`select left(hash,10) h from nuvoor_imprenta_pines where cuenta_id='${I}' and persona='${p}'`)[0]?.h||'';
const vista=async()=>{await e(()=>{document.querySelectorAll('.pdFondo,.pdBanner').forEach(m=>m.remove());NuvoorVista.abre({vista:'hoy'});});let f;await cuando(async()=>{f=Z.p.frames().find(f=>/imprenta\/index/.test(f.url()));return f&&await f.evaluate(()=>!!window.IM&&!!document.querySelector('#navs')).catch(()=>0);});await zz(900);return f;};
let f;const v=(fn,...a)=>f.evaluate(fn,...a),toca=async(a,x)=>{const r=await v((a,x)=>{const b=[...document.querySelectorAll('[data-a="'+a+'"]')].find(b=>b.offsetParent&&(x==null||b.dataset.x===String(x)));if(!b)return 0;b.click();return 1;},a,x??null);await zz(500);return r;},dice=()=>v(()=>document.body.innerText),foto=async n=>{if(FO){await zz(500);await Z.p.screenshot({path:FO+n+'.png'});}};
const desborda=()=>v(()=>document.documentElement.scrollWidth-innerWidth);
if(SIN){
  T('sin la actualización se queda la puerta de siempre',await e(()=>!document.querySelector('.npk')&&!NuvoorCandado.activo()));
  await Z.espera(()=>!document.querySelector('#acceso').hidden,null,8000);T('y pide el PIN como hoy',await e(()=>!document.querySelector('#acceso').hidden&&getComputedStyle(document.querySelector('#acceso')).display!=='none'));await foto('sin-puerta');
  await e(()=>{const i=document.querySelector('#accesoPass');i.value='4826';i.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#accesoEntrar').click();});await zz(2500);
  if(await e(()=>!document.querySelector('#acceso').hidden))console.log('  puerta:',await e(()=>document.querySelector('#acceso').innerText.slice(0,300)));
  await libre();f=await vista();await v(()=>IM.va('ajustes',{t:'seg'}));await zz(900);let t=await dice();T('Ajustes no ofrece lo que todavía no hay',!/Largo del PIN|Checar en este aparato/.test(t)&&/Bloquear si nadie la toca/.test(t),t.slice(0,400));
  const P=(k,...a)=>e(async(k,a)=>{const r=await NuvoorVista.eq.perm[k](...a);return {ok:!!r.ok,error:r.error||''}},k,a);
  let h0=hs(A.TAL),r=await P('pin',A.TAL,'8462');T('cambiar un PIN que ya existe dice la verdad: no se pudo',!r.ok&&/le falta una actualización/.test(r.error)&&hs(A.TAL)===h0,[r,h0,hs(A.TAL)]);
  r=await P('quitaPin',A.TAL);T('quitarlo también',!r.ok&&!!hs(A.TAL),r);
  r=await P('pin',A.DIS,'6031');T('ponerlo por primera vez sí funciona',r.ok&&!!hs(A.DIS),r);
}else{
  await modo('pin');await pin('4826');await modo('ofrece');await e(()=>[...document.querySelectorAll('.npk [data-a]')].find(b=>/Ahora no/.test(b.innerText)).click());await libre();f=await vista();
  await v(()=>IM.va('ajustes',{t:'seg'}));await Z.espera(()=>1);await cuando(async()=>/PIN repetido/.test(await dice()));let t=await dice();
  T('Ajustes: checador, cámara y largo del PIN',/Checar en este aparato/.test(t)&&/Si la cámara no abre/.test(t)&&/Largo del PIN/.test(t),t.slice(0,600));T('avisa quién tiene el PIN repetido',/Beto Ventas, Rosa Ventas tienen un PIN repetido/.test(t),t.slice(0,900));T('sin desbordarse',await desborda()<=0,await desborda());await foto('7-ajustes');
  await toca('cn-ap',1);await zz(900);T('este aparato queda como checador',await e(()=>NuvoorCandado.estado().terminal)&&/Dejar de checar aquí/.test(await dice()),await e(()=>NuvoorCandado.estado()));
  await toca('cn-ca','exigir');await zz(900);T('se puede exigir la cámara',q(`select sin_camara s from nuvoor_pin_config where cuenta_id='${I}'`)[0]?.s==='exigir');await toca('cn-ca','revisar');await zz(700);
  await v(()=>IM.va('equipo',{t:'gente'}));await zz(1200);t=await dice();T('Equipo dice a quién le falta y quién lo repite',/Sin PIN/.test(t)&&/PIN repetido/.test(t),t.slice(0,700));await foto('8-equipo');
  await toca('exp',A.V2);await toca('exp-v',A.V2);await v(id=>IM.A['exp-v'](id,'permisos'),A.V2);await zz(900);t=await dice();T('en su ficha dice con quién lo repite',/mismo que el de Rosa Ventas/.test(t),t.slice(-900));
  await toca('cn-lib');await zz(900);const nuevo=await v(()=>document.querySelector('[data-s="pin"]').p.value);T('busca uno libre',/^\d{4}$/.test(nuevo),nuevo);await v(()=>document.querySelector('[data-s="pin"]').scrollIntoView({block:'center'}));await foto('9-su-pin');
  let h0=hs(A.V2);await v(()=>document.querySelector('[data-s="pin"]').requestSubmit());await zz(2200);T('y se guarda',hs(A.V2)!==h0,[h0,hs(A.V2),(await dice()).slice(-300)]);await cuando(async()=>/Ya tiene PIN/.test(await dice()));T('ya no sale repetido',!/mismo que el de/.test(await dice()),(await dice()).slice(-500));
  await v(()=>document.querySelector('[data-c="cnch"]').click());await zz(1200);T('se puede marcar que alguien no checa',q(`select no_checan n from nuvoor_pin_config where cuenta_id='${I}'`)[0]?.n?.includes(A.V2),q(`select no_checan n from nuvoor_pin_config where cuenta_id='${I}'`));
  await v(()=>IM.A.cierra&&IM.A.cierra());await zz(500);
  const nu=d=>e(async d=>{const r=await NuvoorVista.eq.perm.guarda(null,d);return {ok:!!r.ok,error:r.error||'',t:r.t||''}},d),gente=()=>doc('config','equipo').equipo;
  let r=await nu({nombre:'Memo Nuevo',rol:'ventas',extra:[],cotiza:true,activo:true,pin:'4826'});T('persona nueva con PIN ajeno: entra al equipo y dice qué falta',r.ok&&/sin PIN/.test(r.t)&&gente().filter(u=>u.nombre==='Memo Nuevo').length===1,r);
  r=await nu({nombre:'Lola Nueva',rol:'produccion',extra:[],cotiza:true,activo:true,pin:'9274'});const lola=gente().find(u=>u.nombre==='Lola Nueva');T('persona nueva con su PIN',r.ok&&lola&&!!hs(lola.id)&&!JSON.stringify(doc('config','equipo')).includes('9274'),[r,lola]);
  r=await nu({nombre:'Otra',rol:'ventas',extra:[],cotiza:true,activo:true,pin:'92'});T('un PIN corto no se acepta',!r.ok&&/4 números/.test(r.error)&&!gente().some(u=>u.nombre==='Otra'),r);
  /* bloqueo solo, por no tocarla */
  await e(()=>{P.bloqueoMin=0.03;reiniciaInactividad();});await zz(3500);T('se bloquea sola a los minutos que escogiste',await modo('pin'));await pin('9274');await modo('op');T('la persona nueva entra con su PIN',await e(()=>/Hola, Lola/.test(document.querySelector('.npk').innerText)));
  await e(()=>{P.bloqueoMin=10;[...document.querySelectorAll('.npk [data-a=entrar]')][0].click();});await libre();T('y con su puesto',await e(()=>rolActual()==='produccion'));
  /* largo de 6: cada quien escoge el nuevo al entrar */
  await e(()=>bloqueaPantalla(true));await modo('pin');await pin('4826');await modo('op');await e(()=>document.querySelector('.npk [data-a=entrar]').click());await libre();await zz(900);
  await v(()=>IM.va('ajustes',{t:'seg'}));await zz(1500);await toca('cn-la',6);await toca('preg-si');await zz(1500);T('el PIN pasa a seis números',await e(()=>NuvoorCandado.estado().largo===6)&&/Ahora el PIN lleva 6|6 números/.test(await dice()),await e(()=>NuvoorCandado.estado()));
  await e(()=>bloqueaPantalla(true));await modo('pin');await pin('7788');await zz(600);T('entra con el de siempre y se le pide uno nuevo',await e(()=>/6 números|nuevo/.test(document.querySelector('.npk').innerText)),await e(()=>document.querySelector('.npk').innerText));await foto('10-largo');
}
T('sin errores de la app',!Z.er.length,Z.er);
console.log('  rechazos de la base:',[...new Set(A.pedidos.filter(p=>p.error&&!/PGRST202/.test(p.error.code)&&p.o.rpc!=='nuvoor_ventas_tablero').map(p=>[p.o.rpc||p.o.t,p.error.message.slice(0,90)].join(' ')))].join(' · ')||'ninguno');
await Z.b.close();A.fin();
