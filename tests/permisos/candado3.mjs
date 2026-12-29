/* Reporte del 28 dic 2026: «Tu pantalla no se bloquea en este aparato porque todavía no te reconoce», aunque su PIN sí entra. Reproduce con DE=carpeta con otra versión (por ejemplo, la publicada); SIN=1 sin el SQL 100. */
import {psql,DB} from '../pin-unico/negocios.mjs';
import * as A from './app.mjs';
const {T,zz,I,x}=A,SIN=!!process.env.SIN;
const EQ=[{id:A.dI,nombre:'Dueña Demo',rol:'admin',activo:true,pin:'4826'},{id:A.vend,nombre:'Rosa Ventas',rol:'ventas',activo:true,pin:'1357'}];
x(`update documentos set cuerpo='${JSON.stringify({equipo:EQ})}' where cuenta_id='${I}' and coleccion='config' and doc_id='equipo';`);
if(!SIN)psql(DB,['-f','sql/100-pin-unico.sql']);
const Z=await A.entra(A.dI,{W:1366,H:860}),e=Z.e;
const cerrada=()=>e(()=>!document.querySelector('#acceso').hidden),nueva=()=>e(()=>{const n=document.querySelector('.npk');return !!n&&!n.hidden;}),aviso=()=>e(()=>[...document.querySelectorAll('.toast,#toast')].map(t=>t.innerText).join(' '));
const cuando=async(fn,ms=9000)=>{const t=Date.now();while(Date.now()-t<ms){if(await fn())return true;await zz(150);}return false;};
async function pon(v){
  if(await nueva()){for(const k of v)await e(k=>document.querySelector('.npk .tec [data-x="'+k+'"]').click(),k);await e(()=>document.querySelector('.npk [data-a=listo]')?.click());await zz(900);await e(()=>{const n=document.querySelector('.npk');if(n.dataset.f==='ofrece')[...n.querySelectorAll('[data-a]')].find(b=>/Ahora no/.test(b.innerText)).click();else if(n.dataset.f==='op')n.querySelector('[data-a=entrar]').click();});}
  else await e(v=>{const i=document.querySelector('#accesoPass');i.value=v;i.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#accesoEntrar').click();},v);
  await zz(1800);
}
await zz(2500);if(!await cerrada())await e(()=>pideAcceso({bloqueo:true}));await zz(800);await pon('4826');T('entra con su PIN',!await cerrada(),await e(()=>document.querySelector('#acceso').innerText.slice(0,200)));
await e(()=>document.querySelectorAll('.pdFondo,.pdBanner').forEach(m=>m.remove()));
await e(()=>bloqueaPantalla(true));T('el candado bloquea',await cuando(cerrada,2500),await aviso());
if(await cerrada()){await pon('9999');T('un PIN equivocado no abre',await cerrada());if(await nueva())await zz(300);await pon('4826');T('el suyo sí',!await cerrada());}
await e(()=>{P.bloqueoMin=0.03;reiniciaInactividad();});T('se bloquea sola por tiempo',await cuando(cerrada,5000),await aviso());if(await cerrada())await pon('4826');await e(()=>{P.bloqueoMin=10;reiniciaInactividad();});
await Z.abre();await zz(3000);const pidio=await cerrada();console.log('  al recargar',pidio?'pide el PIN':'sigue adentro');if(pidio)await pon('4826');await e(()=>document.querySelectorAll('.pdFondo,.pdBanner').forEach(m=>m.remove()));
await e(()=>bloqueaPantalla(true));T('después de recargar, el candado bloquea',await cuando(cerrada,2500),await aviso());if(await cerrada())await pon('4826');T('y abre',!await cerrada());
/* sin internet: nadie se queda afuera */
await Z.red(false);await zz(500);await e(()=>bloqueaPantalla(true));await zz(900);const c=await cerrada();console.log('  sin internet',c?'sí bloquea':'no bloquea: '+await aviso());if(c)await pon('4826');T('sin internet no se queda afuera',!await cerrada());
if(!SIN){await e(()=>localStorage.removeItem('nv_pin_conoce'));await e(()=>bloqueaPantalla(true));await zz(700);T('si este aparato no lo puede revisar sin internet, no se bloquea',!await cerrada());}
await Z.red(true);await zz(900);await e(()=>bloqueaPantalla(true));await zz(700);T('al volver el internet, bloquea',await cerrada());await Z.red(false);await zz(400);if(!SIN){await pon('4826');T('y si se va con la pantalla bloqueada, abre',!await cerrada());}else{await pon('4826');console.log('  puerta de siempre, se fue el internet ya bloqueada:',await cerrada()?await e(()=>document.querySelector('#accesoError').innerText):'abre');}await Z.red(true);
T('sin errores',!Z.er.length,Z.er);await Z.b.close();A.fin();
