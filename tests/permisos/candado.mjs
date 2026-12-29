/* La pantalla de bloqueo con PIN único en Imprenta (personal/candado-imprenta.js), contra un Postgres con el SQL 100. Correr como vista.mjs. FO=prefijo de capturas, W y H. */
import {psql,DB} from '../pin-unico/negocios.mjs';
import * as A from './app.mjs';
const {T,zz,hasta,HOY,doc,docs,I,q,x}=A,W=+(process.env.W||1366),H=+(process.env.H||860),FO=process.env.FO||'';
/* los PIN como están hoy: dos personas lo repiten y a una le falta */
const EQ=[{id:A.dI,nombre:'Dueña Demo',rol:'admin',activo:true,pin:'4826'},{id:A.vend,nombre:'Rosa Ventas',rol:'ventas',activo:true,pin:'1357'},{id:A.V2,nombre:'Beto Ventas',rol:'ventas',activo:true,pin:'1357'},{id:A.TAL,nombre:'Tomás Taller',rol:'produccion',activo:true,pin:'7788'},{id:A.DIS,nombre:'Dana Diseño',rol:'diseno',activo:true}];
x(`update documentos set cuerpo='${JSON.stringify({equipo:EQ})}' where cuenta_id='${I}' and coleccion='config' and doc_id='equipo';`);
x(`delete from rest_personal_terminales where cuenta_id='${I}';`);psql(DB,['-f','sql/100-pin-unico.sql']);psql(DB,['-f','sql/120-permisos-por-puesto.sql']);
const Z=await A.entra(A.dI,{W,H,camara:true}),e=Z.e;
const modo=async m=>Z.espera(m=>document.querySelector('.npk:not([hidden])')?.dataset.f===m,m),txt=()=>e(()=>document.querySelector('.npk-t')?.innerText||''),foto=async n=>{if(FO){await zz(400);await Z.p.screenshot({path:FO+n+'.png'});}};
const da=async(a,x)=>{const r=await e((a,x)=>{const b=[...document.querySelectorAll('.npk [data-a="'+a+'"]')].find(b=>b.offsetParent&&(x==null||b.dataset.x===x));if(!b)return 0;b.click();return 1;},a,x??null);await zz(250);return r;};
const pin=async v=>{for(const k of v)await e(k=>document.querySelector('.npk .tec [data-x="'+k+'"]').click(),k);if(await e(()=>!!document.querySelector('.npk [data-a=listo]')))await da('listo');await zz(500);};
const ancho=()=>e(()=>{const o=document.querySelector('.npk');return o.scrollWidth-o.clientWidth;});
const chec=()=>q(`select persona,momento,origen,revision,length(foto)>100 foto,anulada_por is not null anulada from rest_personal_checadas where cuenta_id='${I}' order by instante`);
/* 1. al abrir */
T('al abrir pide el PIN en la pantalla nueva',await modo('pin')&&await e(()=>!document.querySelector('#acceso').hidden&&getComputedStyle(document.querySelector('#acceso')).display==='none'),await e(()=>[document.querySelector('.npk')?.outerHTML.slice(0,200),window.NuvoorCandado?.estado()]));
T('sin desbordarse',await ancho()<=0,await ancho());await foto('1-pin');
await pin('9999');T('un PIN que no es de nadie no entra',await modo('pin')&&/no es correcto/.test(await txt()),await txt());
await pin('4826');T('la dueña entra; se ofrece este aparato como checador',await modo('ofrece'),await txt());await foto('2-ofrece');
await da('aqui');T('queda como checador y entra',await Z.espera(()=>!document.querySelector('.npk')||document.querySelector('.npk').hidden)&&await e(()=>NuvoorCandado.estado().terminal&&rolActual()==='admin'),await e(()=>[NuvoorCandado.estado(),rolActual()]));
/* la vista nueva y el bloqueo */
await e(()=>{document.querySelectorAll('.pdFondo,.pdBanner').forEach(m=>m.remove());NuvoorVista.abre({vista:'hoy'});});await zz(2500);const f=Z.p.frames().find(f=>/imprenta\/index/.test(f.url()));
await f.evaluate(()=>{window.__e=[];addEventListener('error',e=>__e.push(e.message));addEventListener('unhandledrejection',e=>__e.push('p '+(e.reason&&e.reason.message)));IM.A.bloquea();});
T('se bloquea desde la vista nueva y tapa todo',await modo('pin')&&await e(()=>document.querySelector('iframe[src*="imprenta/index"]').inert===true),await e(()=>document.querySelector('.npk').hidden));
/* 2. PIN repetido: escoge quién es y cambia el suyo */
await pin('1357');T('dos con el mismo PIN: pregunta quién es',await modo('quien')&&/Rosa/.test(await txt())&&/Beto/.test(await txt()),await txt());await foto('3-quien');
await da('soy',A.V2);await modo('op');T('y le pide uno propio',/mismo PIN/.test(await txt()),await txt());await da('nuevo');await modo('nuevo');await pin('4826');await pin('4826');T('no deja poner el de otra persona',/no se puede usar/.test(await txt()),await txt());await pin('5296');await pin('5296');
T('PIN nuevo guardado',await modo('op')&&!/mismo PIN/.test(await txt()),await txt());await foto('4-que-sigue');
/* 3. checa y entra */
await da('haz','entrada');T('toma la foto sola y checa',await modo('listo')&&/Buen turno, Beto/.test(await txt()),await txt());await foto('5-listo');
let c=chec();T('la checada queda en la base con foto',c.length===1&&c[0].persona===A.V2&&c[0].momento==='entrada'&&c[0].origen==='terminal',c);
await Z.espera(()=>document.querySelector('.npk').hidden);T('entra con su puesto y la vista cambia a lo suyo',await e(()=>rolActual()==='ventas'&&usuarioActual().nombre==='Beto Ventas'),await e(()=>[rolActual(),usuarioActual().nombre]));
await zz(1200);T('sin lo del administrador en el menú',await f.evaluate(()=>![...document.querySelectorAll('#navs [data-a=ir]')].some(b=>['ajustes','catalogo'].includes(b.dataset.x))));
await hasta(()=>docs('asistencia').some(d=>d.cuerpo.uid===A.V2));T('cuenta una sola vez en la nómina de siempre',docs('asistencia').filter(d=>d.cuerpo.uid===A.V2).length===1&&docs('asistencia')[0].cuerpo.tipo==='entrada'&&docs('asistencia')[0].cuerpo.fecha===HOY,docs('asistencia'));
/* 4. recargar no vuelve a pedirlo; otro que llega sí */
await Z.abre();await zz(2500);T('recargar la página sigue con la misma persona, sin pedir el PIN',await e(()=>document.querySelector('#acceso').hidden&&rolActual()==='ventas'&&usuarioActual().nombre==='Beto Ventas'),await e(()=>[document.querySelector('#acceso').hidden,rolActual(),usuarioActual().nombre]));
await e(()=>bloqueaPantalla(true));await modo('pin');await Z.abre();await zz(2500);T('si estaba bloqueada, recargar no la abre',await modo('pin'),await e(()=>rolActual()));
/* 5. deshacer */
await pin('7788');await modo('op');await da('haz','entrada');await modo('listo');await da('deshacer');T('«No soy yo» quita la checada, también de la nómina',await modo('pin')&&chec().filter(k=>k.persona===A.TAL&&!k.anulada).length===0,chec());await zz(9500);T('y no se copia después',!docs('asistencia').some(d=>d.cuerpo.uid===A.TAL),docs('asistencia'));
/* 6. sin internet */
await pin('7788');await modo('op');await da('entrar');await Z.espera(()=>document.querySelector('.npk').hidden);await Z.red(false);await zz(400);await e(()=>bloqueaPantalla(true));await modo('pin');await pin('7788');T('sin internet reconoce a quien ya entró aquí',await modo('op')&&/Tomás/.test(await txt()),await txt());await foto('6-sin-internet');await da('entrar');T('y entra con su puesto',await Z.espera(()=>document.querySelector('.npk').hidden)&&await e(()=>rolActual()==='produccion'));
await Z.red(true);await zz(500);
/* 7. poner, cambiar y quitar PIN desde la vista nueva */
await e(()=>bloqueaPantalla(true));await modo('pin');await pin('4826');await modo('op');await da('entrar');await Z.espera(()=>document.querySelector('.npk').hidden);await zz(1500);
const P=(k,...a)=>e(async(k,a)=>{const r=await NuvoorVista.eq.perm[k](...a);return {ok:!!r.ok,error:r.error||''}},k,a),hs=p=>q(`select left(hash,10) h from nuvoor_imprenta_pines where cuenta_id='${I}' and persona='${p}'`)[0]?.h||'';
let r=await P('pin',A.DIS,'5296');T('el PIN de otra persona no se puede repetir',!r.ok&&/no se puede usar/.test(r.error)&&!hs(A.DIS),r);
r=await P('pin',A.DIS,'6031');T('a quien no tenía se le pone',r.ok&&!!hs(A.DIS)&&doc('config','equipo').equipo.find(u=>u.id===A.DIS).pinConfigurado===true&&!JSON.stringify(doc('config','equipo')).includes('6031'),[r,doc('config','equipo').equipo]);
const h0=hs(A.TAL);r=await P('pin',A.TAL,'8462');T('cambiar un PIN que ya existía sí lo cambia (hoy no se cambiaba)',r.ok&&hs(A.TAL)!==h0,[r,h0,hs(A.TAL)]);
r=await P('quitaPin',A.DIS);T('y se puede quitar',r.ok&&!hs(A.DIS)&&doc('config','equipo').equipo.find(u=>u.id===A.DIS).pinConfigurado===false,[r,hs(A.DIS)]);
r=await P('quitaPin',A.dI);T('el último PIN de administrador no se quita',!r.ok&&/único PIN/.test(r.error)&&!!hs(A.dI),r);
await e(()=>bloqueaPantalla(true));await modo('pin');await pin('7788');T('el PIN de antes ya no entra',/no es correcto/.test(await txt()),await txt());await pin('8462');T('el nuevo sí',await modo('op')&&/Tomás/.test(await txt()),await txt());
T('sin errores de la app',!Z.er.length,Z.er);
const malos=[...new Set(A.pedidos.filter(p=>p.error&&!/PGRST202/.test(p.error.code)&&p.o.rpc!=='nuvoor_ventas_tablero').map(p=>[p.o.rpc||p.o.t,p.error.message.slice(0,90)].join(' ')))];console.log('  rechazos de la base:',malos.join(' · ')||'ninguno');
await Z.b.close();A.fin();
