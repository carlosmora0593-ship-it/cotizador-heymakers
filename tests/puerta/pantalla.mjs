/* La puerta en un navegador de verdad. Correr cada parte por separado (se pueden correr al mismo tiempo):
   PGHOST=/tmp PGPORT=5433 PGUSER=postgres PLAYWRIGHT_MODULE=… CHROME=… node tests/puerta/pantalla.mjs alta|otros|equipo|negocios|sin */
import assert from 'node:assert/strict';const parte=process.argv[2]||'alta';process.env.PIN_DB='puerta_pantalla_'+parte;if(parte==='sin')process.env.SIN_PUERTA='1';
const {mundo,abre,llena,sesionDe,q,x,rpc,CORREOS,CLAVES,M,dI,I,dR,uid}=await import('./mundo.mjs');
let n=0;const t=(c,m)=>{assert.ok(c,m);n++;},tx=(p,s='#main')=>p.innerText(s),va=(p,re)=>p.waitForURL(re,{timeout:15000}),est=p=>p.evaluate(()=>S.parte+(S.parte==='alta'?':'+paso():'')),espera=(p,e)=>p.waitForFunction(e=>S.parte+(S.parte==='alta'?':'+paso():'')===e,e);
const reg=c=>q(`select r.* from cuentas_registro r where correo='${c}' order by creado desc`),esc=s=>s.replace(/'/g,"''");
const S={
 async alta(){
  let p=await abre('c');await llena(p,{correo:'ana@ejemplo.test',hasta:'lugar'});
  /* a medias: otro aparato, mismo correo, sigue donde iba */
  await p.close();p=await abre('l');await p.click('[data-a=entrar]');await p.fill('#eMail','ana@ejemplo.test');await p.fill('#fPw','mala');await p.click('#bEnt');await p.waitForFunction(()=>/no coinciden/.test(document.querySelector('#e-ent').textContent));n++;
  await p.fill('#fPw','ejemplo-123');await p.click('#bEnt');await espera(p,'alta:lugar');t(await p.evaluate(()=>S.a.persona)==='Ana López','el avance pasa de un aparato a otro');
  t(!/ejemplo-123/.test(JSON.stringify(await p.evaluate(()=>[{...sessionStorage},{...localStorage}])))&&!/ejemplo-123/.test(JSON.stringify(q('select datos from puerta_borradores'))),'la contraseña no se guarda');
  /* errores junto a su casilla */
  await p.click('#bSig');t(/nombre de tu negocio/.test(await tx(p,'#e-fN'))&&/calle/.test(await tx(p,'#e-fCa'))&&/58000/.test(await tx(p,'#e-fCp')),'dice qué falta');
  await llena(p,{});await p.click('#bSig');await va(p,/restaurante\/.*cuenta=/);const r=reg('ana@ejemplo.test')[0];
  t(r.idioma==='es'&&r.pais==='MX'&&r.calle==='Calle 5 de Mayo 20'&&r.telefono==='4431234567'&&r.giros[0]==='taqueria'&&r.tipos.taqueria.length===2&&r.atiende[0]==='mesas'&&r.moneda==='MXN'&&r.entra_con==='email'&&r.plan_alta==='prueba','todo lo del alta queda guardado');
  t(q(`select mes,ano from usuarios_nacimiento`)[0].ano===1988&&q('select 1 from aceptaciones_legales').length===1,'edad y aviso');
  await p.waitForFunction(()=>/PIN de dueño/.test(document.body.innerText),{timeout:15000});await p.waitForTimeout(2500);
  const men=q(`select cuerpo from documentos where cuenta_id='${r.cuenta_id}' and coleccion='rest_config'`).map(d=>JSON.stringify(d.cuerpo)).join();t(/Taco al pastor/.test(men)||/Taco al pastor/.test(JSON.stringify(q(`select cuerpo from documentos where cuenta_id='${r.cuenta_id}'`))),'Restaurant abre con su carta');
  t(!await p.evaluate(()=>localStorage.getItem('nuvoor_arranque')),'la marca se usa una sola vez');
  /* la segunda vez entra directo */
  const p2=await abre('ta');await p2.click('[data-a=entrar]');await p2.fill('#eMail','ana@ejemplo.test');await p2.click('[data-a=modoE]');await p2.fill('#eMail','ana@ejemplo.test');await p2.click('#bEnt');await p2.fill('#eCod','123456');await p2.click('#bEnt');await va(p2,/restaurante\//);n++;
  /* correo repetido */
  const p3=await abre('c');await llena(p3,{hasta:'cuenta'});await p3.click('#v-correo');await p3.fill('#fMail','ana@ejemplo.test');await p3.fill('#fPw','otra-clave-1');await p3.click('#bSig');await p3.waitForSelector('#hoja:has-text("ya tiene cuenta")');n++;
  /* menor de edad: no se crea ni se guarda nada */
  const antes=q('select count(*) c from auth.users')[0].c,p4=await abre('c');await llena(p4,{hasta:'edad'});await p4.selectOption('#fMes','6');await p4.selectOption('#fAno',String(new Date().getFullYear()-15));await p4.click('#bSig');await p4.click('#bSi');await espera(p4,'alto');t(q('select count(*) c from auth.users')[0].c===antes&&!/"ano":(?!0)\d/.test(await p4.evaluate(()=>sessionStorage.nuvoor_puerta_1||'')),'menor de edad');
  /* sin internet */
  const p5=await abre('c');M.sinRed=true;await p5.click('[data-a=entrar]');await p5.fill('#eMail','ana@ejemplo.test');await p5.fill('#fPw','x');await p5.click('#bEnt');await p5.waitForFunction(()=>/No hay conexión/.test(document.querySelector('#e-ent').textContent));n++;M.sinRed=false;
 },
 async otros(){
  M.confirmar=false;
  for(const k of ['BR','US','CA','CO'])x(`update puerta_opciones set abierto=true where tipo='pais' and clave='${k}'`);x("update puerta_opciones set abierto=true where tipo='idioma'");
  for(const [pais,idi,sis,giro,ruta,ver] of [['BR',3,'store','regalos',/tiendita\//,/BRL/],['US',1,'imprenta','textil',/taller\.html/,/USD/],['CA',2,'restaurant','taqueria',/restaurante\//,/CAD/],['CO',0,'restaurant','polloAsado',/restaurante\//,/COP/]]){
   const c=pais.toLowerCase()+'@ejemplo.test',p=await abre(pais==='US'?'tp':'c',{oscuro:pais==='BR'});await p.evaluate(()=>{window.__falta=new Set();});
   const g=await p.evaluate(([s,g])=>G[g]&&(s==='store'?ORDEN.store:s==='imprenta'?ORDEN.imprenta:ordenR('MX')).includes(g)?g:(s==='store'?ORDEN.store:s==='imprenta'?ORDEN.imprenta:ordenR('MX'))[1],[sis,giro]);
   await llena(p,{pais,idi,sis,giro:g,correo:c,nombre:'Negocio '+pais});t(await est(p)==='alta:listo',pais+' llega al final');t(ver.test(await tx(p)),pais+' moneda');
   await p.click('#bSig');await va(p,ruta);const r=reg(c)[0];t(r.pais===pais&&r.idioma===['es','en','fr','pt'][idi],pais+' guardado');await p.waitForTimeout(1500);await p.ctx.close();
  }
  /* cerrado desde Lab: se dice «Pronto» y no se puede escoger */
  x("update puerta_opciones set abierto=false where tipo='pais' and clave<>'MX';update puerta_opciones set abierto=false where tipo='idioma' and clave<>'es'");
  const p=await abre('c');await llena(p,{hasta:'pais'});t(await p.$$eval('.op.pa',L=>L.length)===1&&/Pronto:.*Argentina.*Venezuela/.test(await tx(p)),'países cerrados');
  /* con código de invitación cuando las cuentas están cerradas */
  x("update ajustes_publicos set valor='{\"abiertas\":false}' where clave='altas'");const p2=await abre('c');await llena(p2,{hasta:'cuenta'});t(/código de invitación/i.test(await tx(p2)),'cerradas: pide código');await p2.click('#v-correo');await p2.fill('#fMail','z@ejemplo.test');await p2.fill('#fPw','ejemplo-123');await p2.click('#bSig');await p2.waitForFunction(()=>document.querySelector('#e-fCod').textContent);n++;t(!q("select 1 from auth.users where email='z@ejemplo.test'").length,'sin código no hay cuenta');
  /* Google aparece sólo cuando Supabase lo tiene encendido */
  t(!await p2.$('#v-google'),'sin Google');M.google=true;const p3=await abre('c');await p3.click('[data-a=entrar]');await p3.waitForSelector('#v-google',{timeout:5000});await p3.click('#v-google');await p3.waitForFunction(()=>window.__google&&window.__google.provider==='google'&&/puerta\/$/.test(window.__google.options.redirectTo));n++;
 },
 async equipo(){
  const due=q(`select email from auth.users where id='${dI}'`)[0].email;CLAVES[due]='dueno-123';
  const p=await abre('c',{sesion:sesionDe(due),ruta:'/puerta/index.html?elige=1'});await espera(p,'negocios');t(/Equipo/.test(await tx(p)),'mis negocios');await p.click('[data-a=equipo]');await espera(p,'equipo');
  await p.fill('#iMail','nada');await p.click('#bInvi');t(/correo completo/.test(await tx(p,'#e-iMail')),'correo malo');
  await p.fill('#iNom','Luis Mora');await p.fill('#iMail','luis@ejemplo.test');await p.selectOption('#iRol','produccion');await p.click('#bInvi');await p.waitForFunction(()=>/Pendiente/.test(document.querySelector('#main').innerText));
  t(CORREOS.length===1&&CORREOS[0].to[0]==='luis@ejemplo.test'&&!/contraseña temporal/i.test(CORREOS[0].html),'le llega a su correo');
  /* abre el enlace, crea su contraseña y entra a Imprenta */
  const vu=new URL(decodeURIComponent(/redirect_to=([^"&]*)/.exec(CORREOS[0].html)[1]));t(vu.pathname==='/puerta/'&&vu.searchParams.get('clave')==='1','enlace');
  const e1=await abre('c',{sesion:sesionDe('luis@ejemplo.test'),ruta:'/puerta/index.html'+vu.search});x("update auth.users set email_confirmed_at=now() where email='luis@ejemplo.test'");await e1.reload();await e1.waitForFunction(()=>S.parte==='invitado');t(/Producción/.test(await tx(e1)),'puesto');
  await e1.fill('#fPw','corta');await e1.click('#bInv');t(/8 caracteres/.test(await tx(e1,'#e-clave')),'clave corta');await e1.fill('#fPw','luis-clave-1');await e1.click('#bInv');await va(e1,/taller\.html/);n++;await e1.waitForTimeout(2500);
  const lu=q("select id from auth.users where email='luis@ejemplo.test'")[0].id;t(q(`select rol,cuenta_id from membresias where usuario_id='${lu}'`).length===1&&q(`select cuenta_activa from perfiles where id='${lu}'`)[0].cuenta_activa===I,'sólo su negocio');
  const e2=await abre('c');await e2.click('[data-a=entrar]');await e2.fill('#eMail','luis@ejemplo.test');await e2.fill('#fPw','luis-clave-1');await e2.click('#bEnt');await va(e2,/taller\.html/);n++;
  /* no ve datos ni equipo del dueño */
  const e3=await abre('c',{sesion:sesionDe('luis@ejemplo.test'),ruta:'/puerta/index.html?elige=1'});await espera(e3,'negocios');const m=await tx(e3);t(!/Mis datos|Equipo|Plan\b|otro negocio/.test(m),'el trabajador no administra: '+m);
  /* el dueño lo ve y una invitación se cancela */
  await p.reload();await espera(p,'negocios');await p.click('[data-a=equipo]');await espera(p,'equipo');t(/Luis Mora/.test(await tx(p)),'aparece en el equipo');
  await p.fill('#iMail','otra@ejemplo.test');await p.click('#bInvi');await p.waitForSelector('[data-a=cancelaE]');await p.click('[data-a=cancelaE]');await p.waitForFunction(()=>!document.querySelector('[data-a=cancelaE]'));n++;
  /* alguien que ya tenía cuenta: acepta sin contraseña nueva y conserva su negocio */
  const dr=q(`select email from auth.users where id='${dR}'`)[0].email;CLAVES[dr]='x-123456';await p.fill('#iMail',dr);await p.click('#bInvi');await p.waitForSelector('[data-a=cancelaE]');const c1=CORREOS[CORREOS.length-1];t(c1.to[0]===dr&&!/clave%3D1/.test(c1.html),'cuenta que ya existe');
  const d1=await abre('ta',{sesion:sesionDe(dr)});await espera(d1,'invitado');t(!await d1.$('#fPw'),'sin pedir contraseña');await d1.click('[data-a=invNo]');await va(d1,/restaurante\//);n++;
  const d2=await abre('ta',{sesion:sesionDe(dr)});await espera(d2,'invitado');await d2.click('#bInv');await va(d2,/taller\.html/);n++;const d3=await abre('ta',{sesion:sesionDe(dr)});await espera(d3,'negocios');t(await d3.$$eval('.neg',L=>L.length)===2,'ve sus dos negocios');
 },
 async negocios(){
  M.confirmar=false;const p=await abre('c');await llena(p,{correo:'eva@ejemplo.test',sis:'store',giro:'regalos',nombre:'Regalos Eva'});await p.click('#bSig');await va(p,/tiendita\//);await p.waitForTimeout(1500);await p.close();
  const c1=reg('eva@ejemplo.test')[0].cuenta_id,ses=sesionDe('eva@ejemplo.test');let z=await abre('c',{sesion:ses,ruta:'/puerta/index.html?elige=1'});await espera(z,'negocios');t(/Prueba: 15 días/.test(await tx(z)),'días de prueba');
  /* corrige sus datos */
  await z.click('[data-a=misDatos]');await espera(z,'alta:listo');await z.click('[data-a=ir][data-x=lugar]');await espera(z,'alta:lugar');t(await z.inputValue('#fCa')==='Calle 5 de Mayo 20','trae lo guardado');await z.fill('#fN','Regalos Eva Centro');await z.fill('#fCp','58060');await z.click('#bSig');await espera(z,'alta:listo');await z.click('#bSig');await espera(z,'negocios');
  const r=q(`select r.*,c.nombre from cuentas_registro r join cuentas c on c.id=r.cuenta_id where c.id='${c1}'`)[0];t(r.nombre==='Regalos Eva Centro'&&r.codigo_postal==='58060','se guarda');
  /* cambia de sistema en la prueba */
  await z.click('[data-a=misDatos]');await espera(z,'alta:listo');await z.evaluate(()=>{S.vuelve='listo';S.paso=camino(S.a).indexOf('que');pinta();});await z.click('#op-sis-imprenta');await z.click('#bSig');await espera(z,'alta:giro');await llena(z,{giro:'textil'});await espera(z,'alta:listo');await z.click('#bSig');await z.click('#hoja [data-a=cambiaSi]');await va(z,/taller\.html/);n++;
  t(q(`select pasa_a from cuentas_registro where cuenta_id='${c1}'`)[0].pasa_a&&q("select 1 from cuentas c join membresias m on m.cuenta_id=c.id join auth.users u on u.id=m.usuario_id where u.email='eva@ejemplo.test'").length===2,'lo anterior se guarda');
  const z2=await abre('c',{sesion:ses});await va(z2,/taller\.html/);n++;
  /* otro negocio con la misma cuenta: no repite idioma, edad ni documentos */
  z=await abre('c',{sesion:ses,ruta:'/puerta/index.html?elige=1'});await espera(z,'negocios');t(/Guardado/.test(await tx(z)),'el anterior se ve guardado');await z.click('[data-a=otroNeg]');await espera(z,'alta:pais');await llena(z,{nombre:'Tacos Eva'});await espera(z,'alta:listo');await z.click('#bSig');await va(z,/restaurante\//);n++;
  const z3=await abre('c',{sesion:ses});await espera(z3,'negocios');t(await z3.$$eval('.neg',L=>L.length)===2,'escoge negocio');
  /* entra a la entrada de siempre con el alta a medias: regresa a la puerta */
  const id=uid();x(`insert into auth.users(id,email,raw_user_meta_data,raw_app_meta_data,email_confirmed_at) values('${id}','media@ejemplo.test','{"puerta":"1","aviso_privacidad":"2026-12-15"}','{"provider":"email"}',now())`);const a=await abre('c',{sesion:sesionDe('media@ejemplo.test'),ruta:'/acceso.html'});await va(a,/\/puerta\//);await espera(a,'alta:idioma');n++;
 },
 /* sin el SQL 170 la puerta manda a la entrada de siempre, con todo y su código */
 async sin(){const p=await abre('c',{ruta:'/puerta/index.html?invitacion=QA-1'});await va(p,/acceso\.html\?invitacion=QA-1/);n++;}
};
try{await S[parte]();}catch(e){for(const c of mundo.nav.contexts())for(const p of c.pages()){await p.screenshot({path:`/tmp/falla-${parte}-${c.pages().indexOf(p)}-${mundo.nav.contexts().indexOf(c)}.png`}).catch(()=>0);console.log(p.url(),await p.evaluate(()=>typeof S!=='undefined'?S.parte+' '+(S.parte==='alta'?paso():'')+' '+document.querySelector('#hoja')?.innerText.slice(0,300):'').catch(()=>''));}console.error(String(e.stack||e).slice(0,1200));console.log('errores',mundo.errores);process.exitCode=1;}
if(!process.exitCode){assert.deepEqual(mundo.errores,[]);console.log('Puerta única, pantalla '+parte+': '+n+' revisiones bien');}await mundo.cierra();
