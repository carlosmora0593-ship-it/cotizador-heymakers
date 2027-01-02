/* Store: invitar a alguien por correo desde la pantalla. La app real contra un Postgres de verdad; la función del servidor se prueba en tests/invitaciones.mjs.
   node tests/store/invitar.mjs [l|c] [carpeta] */
import assert from 'node:assert/strict';const [T='l',CAP]=process.argv.slice(2);process.env.PIN_DB='store_inv_'+T;
const M=await import('../restaurant/local.mjs'),W=await import('./mundo.mjs'),{x,q,dS,S,uid}=M;M.sqlDespues(['100-pin-unico.sql','172-invitaciones-perfil.sql']);
x(`insert into perfiles(id,cuenta_id,cuenta_activa,nombre,correo,rol) values('${dS}','${S}','${S}','Sol Gil','sol@ejemplo.test','admin') on conflict do nothing`);
const a=await M.local({usuario:dS,cuenta:S,ruta:'tiendita',tema:'nuvoor_store_tema'}),p=await a.abre(T);p.on('dialog',d=>d.accept());let pidio=null,modo='bien';
await p.context().route('**/functions/v1/invitar-usuario',async r=>{const H={'access-control-allow-origin':'*','access-control-allow-headers':'*'};if(r.request().method()==='OPTIONS')return r.fulfill({status:200,headers:H});if(modo==='red')return r.abort();
  pidio={url:r.request().url(),...JSON.parse(r.request().postData())};if(modo==='lleno')return r.fulfill({status:402,headers:H,contentType:'application/json',body:JSON.stringify({error:'El plan Maker permite 3 usuario(s) y ya los tienes.'})});
  const u=uid();x(`insert into auth.users(id,email,raw_user_meta_data) values('${u}','${pidio.correo}','{"invitado":true,"nombre":"${pidio.nombre}"}');insert into membresias(usuario_id,cuenta_id,rol) values('${u}','${S}','${pidio.rol}')`);return r.fulfill({status:200,headers:H,contentType:'application/json',body:JSON.stringify({ok:true,correo:pidio.correo,temporal:'clave-de-prueba',rol:pidio.rol})});});
await W.teclea(p,'5050');await p.waitForTimeout(900);await W.ve(p,'usuarios');await p.waitForTimeout(900);
const manda=async(n,c)=>{await p.fill('#inviteName',n);await p.fill('#inviteEmail',c);await p.click('#inviteForm [type=submit]');await p.waitForTimeout(1400);return p.innerText('#inviteMsg');};
await p.click('#inviteUser');let m=await manda('Nora Gil','nora@ejemplo.test');assert.match(pidio.url,/supabase\.co\/functions\/v1\/invitar-usuario$/);assert.match(m,/Acceso creado para nora@ejemplo\.test/);assert.match(await p.innerText('#teamList'),/Nora Gil/,'sale en la lista en ese momento');if(CAP)await p.screenshot({path:CAP+'/invitar-'+T+'.png'});
assert.equal(q("select p.rol from perfiles p where p.correo='nora@ejemplo.test'")[0].rol,'ventas');
modo='lleno';assert.match(await manda('Leo','leo@ejemplo.test'),/Maker permite 3/);modo='red';assert.match(await manda('Leo','leo@ejemplo.test'),/No hay conexión/);assert.deepEqual(a.errores,[]);
console.log('Store, invitar '+T+': bien');await a.cierra();
