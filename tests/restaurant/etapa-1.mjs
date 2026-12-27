/* Etapa 1 de Restaurant 2027: la pantalla de bloqueo común dentro de la app real, contra un Postgres de verdad.
   node tests/restaurant/etapa-1.mjs [turno|equipo|orillas] [carpeta para capturas]. Cada grupo usa su propia base: se pueden correr a la vez. */
import assert from 'node:assert/strict';
const grupo=process.argv[2]||'turno',CAP=process.argv[3];process.env.PIN_DB='rest_e1_'+grupo;
let ap0;const M=await import('./local.mjs'),{q,x,R,TR,ana,rpc,dR}=M;let n=0;
const caso=async(t,f)=>{try{await f();n++;console.log('  ok '+t);}catch(e){console.log('  MAL '+t+'\n'+String(e.stack||e).slice(0,900));process.exitCode=1;}};
const cap=async(p,k)=>{if(CAP)await p.screenshot({path:CAP+'/'+k+'-'+p.t+'.png'});};
const puesta=p=>p.waitForSelector('.npk:not([hidden]) .bol',{timeout:20000}),quita=p=>p.waitForFunction("document.querySelector('.npk')?.hidden===true"),modo=(p,m)=>p.waitForSelector('.npk[data-f="'+m+'"]:not([hidden])');
const pin=async(p,k)=>{await puesta(p);for(const c of k)await p.locator('.npk [data-a=k][data-x="'+c+'"]').click();await p.locator('.npk [data-a=listo]').click();};
const ir=async(p,k)=>{await p.evaluate(k=>document.querySelector('#tabs [data-tab="'+k+'"]').click(),k);await p.waitForTimeout(250);};
const candado=p=>p.evaluate(()=>document.getElementById('btnBloquea').click()),toast=p=>p.locator('#toast').innerText();
const terminal=`localStorage.setItem('makersrest_v1_c_${R}_terminal39','${TR}')`;
if(grupo!=='orillas')M.sqlDespues(['100-pin-unico.sql']);const a=await M.local();
const checadas=()=>q("select persona,cuerpo->>'momento' m,tipo,(foto is not null and foto<>'') f from rest_personal_checadas order by instante");
if(grupo==='turno'){
  let p;
  await caso('tableta del trabajo: un PIN, su horario, checa con foto y entra a lo suyo',async()=>{
    x(`insert into rest_personal_perfiles(cuenta_id,persona,horario) values('${R}','r-ana','{}') on conflict do nothing`);
    p=await a.abre('ta',{antes:terminal});await puesta(p);await p.waitForTimeout(700);await cap(p,'1-bloqueo');await pin(p,'1357');await modo(p,'op');await p.waitForTimeout(300);await cap(p,'2-hola');
    assert.match(await p.locator(".npk-t").innerText(),/Hola, Ana/);await p.locator('.npk [data-a=haz]').first().click();await modo(p,'foto');await p.waitForTimeout(700);await cap(p,'3-foto');await modo(p,'listo');await p.waitForTimeout(500);await cap(p,'4-listo');
    const c=q("select count(*)::int n,bool_and(coalesce(foto,'')<>'') f from rest_personal_checadas where persona='r-ana'")[0];assert.equal(c.n,1);assert.equal(c.f,true);
    await p.locator('.npk [data-a=entrar]').first().click();await quita(p);assert.equal(await p.evaluate("document.querySelector('#tab-mesas').hidden"),false);
    assert.deepEqual(await p.evaluate("[...document.querySelectorAll('#tabs [data-tab]')].map(b=>b.dataset.tab)"),['mesas','cocina'],'sólo ve lo de su puesto');
  });
  await caso('bloquear no borra la cuenta que estaba abierta, y otra persona entra con su PIN',async()=>{
    await p.locator('#mesaCroquis .cmesa').first().click();await p.waitForSelector('#modalComensales:not([hidden])');await p.locator('#modalComensales .btn.primary').first().click();
    await p.waitForSelector('#tab-comanda:not([hidden])');await p.locator('[data-lp-cat]').nth(2).click();await p.waitForTimeout(500);await p.locator('#comPlatillos [data-plat]:visible').first().click();await p.waitForTimeout(400);if(await p.locator('#modalMods:not([hidden])').count()){await p.locator('#modalMods .modChip').first().click();await p.locator('#modalMods .btn.primary').first().click();}
    const lineas=async()=>(await p.locator('#tab-comanda').innerText());const antes=await lineas();assert.doesNotMatch(antes,/Nada pedido/);await candado(p);await puesta(p);assert.equal(await p.evaluate("document.querySelector('.wrap').inert||getComputedStyle(document.querySelector('.wrap')).display==='none'"),true);
    await pin(p,'1357');await modo(p,'op');assert.match(await p.locator('.npk-t').innerText(),/Trabajado/);await p.locator('.npk [data-a=entrar]').first().click();await quita(p);assert.equal((await lineas()).replace(/\d+ min/g,''),antes.replace(/\d+ min/g,''));
    await candado(p);await pin(p,'90210');await modo(p,'op');await p.locator('.npk [data-a=entrar]').last().click();await quita(p);assert.match(await toast(p),/Dani Mora/);assert.ok((await p.evaluate("[...document.querySelectorAll('#tabs [data-tab]')].map(b=>b.dataset.tab)")).includes('caja'));
    assert.equal(q(`select persona from rest_personal_operadores where cuenta_id='${R}'`)[0].persona,'r-dani');
  });
  await caso('la actualización de cada 5 segundos no borra el PIN que se está escribiendo',async()=>{
    await candado(p);await puesta(p);x(`update rest_personal_operadores set vence=now()-interval '1 hour' where cuenta_id='${R}'`);await p.locator('.npk [data-x="4"]').click();await p.waitForTimeout(6500);assert.equal(await p.locator('.npk .bol .si').count(),1);await p.locator('.npk [data-x="b"]').click();
  });
  await caso('desde Personal, quien usa el aparato checa sin repetir su PIN',async()=>{
    await pin(p,'4826');await modo(p,'op');await p.locator('.npk .x [data-a=entrar]').click();await quita(p);await ir(p,'personal');await p.click('#personalTab_asistencias');await p.waitForTimeout(500);const b=p.locator('[data-checa="r-dueno"]').first();await b.scrollIntoViewIfNeeded();await b.click();await modo(p,'op');assert.match(await p.locator('.npk-t').innerText(),/Hola, Carmen/);
    await p.locator('.npk [data-a=haz]').first().click();await modo(p,'listo');assert.equal(q("select count(*)::int n from rest_personal_checadas where persona='r-dueno'")[0].n,1);await p.locator('.npk [data-a=entrar]').first().click();await quita(p);
  });
  await caso('sin internet: entra quien ya había entrado, la checada se guarda y llega sola',async()=>{
    const antes=q('select count(*)::int n from rest_personal_checadas')[0].n;await candado(p);await puesta(p);await p.context().setOffline(true);await p.waitForTimeout(300);await pin(p,'1357');await modo(p,'op');await p.locator('.npk [data-x=salida]').click();await modo(p,'listo');await p.waitForTimeout(300);await cap(p,'5-sin-internet');
    assert.equal(q('select count(*)::int n from rest_personal_checadas')[0].n,antes);await p.context().setOffline(false);/* espera 65 segundos por si la persona la deshace: aquí se le quitan dos minutos a la hora guardada */
    await p.evaluate(()=>new Promise(ok=>{const o=indexedDB.open('nuvoor-pin');o.onsuccess=()=>{const t=o.result.transaction('cola','readwrite'),c=t.objectStore('cola'),k=c.openCursor();k.onsuccess=()=>{const q=k.result;if(!q)return;q.update({...q.value,instante:new Date(Date.parse(q.value.instante)-12e4).toISOString()});q.continue();};t.oncomplete=()=>ok();};}));await p.evaluate(()=>window.dispatchEvent(new Event('online')));for(let i=0;i<20&&q('select count(*)::int n from rest_personal_checadas')[0].n===antes;i++)await p.waitForTimeout(400);assert.equal(q('select count(*)::int n from rest_personal_checadas')[0].n,antes+1);
  });
}
if(grupo==='equipo'){
  let p;const guarda=async k=>{await p.fill('#clavePersonalPin',k);await p.click('#clavePersonalGuardar');};
  const abrePin=async id=>{await p.locator('#t_equipo [data-usr="'+id+'"] [data-cambiar-pin]').click();await p.waitForSelector('#modalClavePersonal:not([hidden])');};
  await caso('en un aparato que no es checador el PIN entra directo, y gerencia ve quién repite y quién no tiene',async()=>{
    p=await a.abre('l');await pin(p,'4826');await quita(p);await ir(p,'personal');await p.click('#personalTab_equipo');await p.waitForSelector('#t_equipo .pinEdo');await p.waitForTimeout(400);await cap(p,'6-equipo');
    const t=await p.locator('#t_equipo').innerText();assert.match(t,/PIN repetido con Caro Peña/);assert.match(t,/PIN repetido con Beto Lara/);assert.match(t,/Sin PIN/);assert.match(await p.locator('#pinReglas').innerText(),/3 personas/);
  });
  await caso('un PIN que ya tiene otra persona no se guarda; uno libre sí, y queda igual en la app y en el servidor',async()=>{
    await abrePin('r-eli');await guarda('1357');await p.waitForSelector('#clavePersonalError:not([hidden])');assert.match(await p.locator('#clavePersonalError').innerText(),/no se puede usar/);await guarda('1234');await p.waitForFunction("/fácil/.test(document.querySelector('#clavePersonalError').innerText)");
    await p.click('#pinLibre');await p.waitForFunction("document.querySelector('#clavePersonalPin').value.length===4&&document.querySelector('#clavePersonalPin').value!=='1234'");await cap(p,'7-uno-libre');const libre=await p.inputValue('#clavePersonalPin');await p.click('#clavePersonalGuardar');await p.waitForSelector('#modalClavePersonal',{state:'hidden'});await p.waitForTimeout(1500);
    const h=()=>q(`select cuerpo->>'pin_hash' h from documentos where cuenta_id='${R}' and doc_id='persona_r-eli'`)[0].h;assert.equal(h(),M.sha('sal-r'+libre));await candado(p);await pin(p,libre);await quita(p);assert.match(await toast(p),/Eli Paz/);await p.waitForTimeout(1200);assert.equal(h(),M.sha('sal-r'+libre),'la app no lo regresa al de antes');await candado(p);await pin(p,'4826');await quita(p);
  });
  await caso('persona nueva: se agrega con su PIN; si está ocupado, se queda en el equipo y sólo falta el PIN',async()=>{
    await ir(p,'personal');await p.click('#personalTab_equipo');await p.locator('#userNuevo').click();await p.fill('#clavePersonalNombre','Gil Nava');await guarda('4826');await p.waitForSelector('#clavePersonalError:not([hidden])');assert.match(await p.locator('#clavePersonalError').innerText(),/Gil Nava ya está en el equipo/);assert.equal(await p.locator('#clavePersonalAlta').isVisible(),false);await guarda('3951');await p.waitForSelector('#modalClavePersonal',{state:'hidden'});
    assert.equal(q(`select count(*)::int n from documentos where cuenta_id='${R}' and cuerpo->>'nombre'='Gil Nava' and cuerpo->>'_eliminado' is null`)[0].n,1);await candado(p);await pin(p,'3951');await quita(p);assert.match(await toast(p),/Gil Nava/);await candado(p);await pin(p,'4826');await quita(p);
  });
  await caso('gerencia activa el aparato como checador y marca que no lleva asistencia: entra directo; los demás ven su página',async()=>{
    await ir(p,'personal');await p.click('#personalTab_equipo');await p.waitForSelector('#t_equipo .pinEdo');await p.locator('#pfEsTerminal').check();await p.waitForFunction("/puede registrar/.test(document.querySelector('#toast').innerText)");await p.locator('#t_equipo [data-usr="r-dueno"] [data-pincheca]').uncheck();await p.waitForTimeout(700);await cap(p,'8-checador');
    assert.deepEqual(q(`select no_checan n from nuvoor_pin_config where cuenta_id='${R}'`)[0].n,['r-dueno']);await candado(p);await pin(p,'4826');await quita(p);await candado(p);await pin(p,'1357');await modo(p,'op');assert.equal(await p.locator('.npk [data-x=entrada]').count(),1);await p.click('.npk .x [data-a=otra]');await pin(p,'4826');await quita(p);
  });
  await caso('dos con el mismo PIN: escoge su nombre, elige otro ahí mismo y la app se entera',async()=>{
    await candado(p);await pin(p,'7788');await modo(p,'quien');await cap(p,'9-quien-eres');await p.locator('.npk [data-x="r-beto"]').click();await modo(p,'op');await p.click('.npk [data-a=nuevo]');await modo(p,'nuevo');for(let i=0;i<2;i++){for(const c of '5296')await p.locator('.npk [data-a=k][data-x="'+c+'"]').click();await p.waitForTimeout(400);}
    await modo(p,'op');await p.click('.npk .x [data-a=entrar]');await quita(p);await p.waitForTimeout(1500);assert.equal(q(`select cuerpo->>'pin_hash' h from documentos where cuenta_id='${R}' and doc_id='persona_r-beto'`)[0].h,M.sha('sal-r5296'));await candado(p);await pin(p,'7788');await modo(p,'op');assert.match(await p.locator('.npk-t').innerText(),/Hola, Caro/);await p.click('.npk .x [data-a=otra]');
  });
  await caso('cambiar a 6 números: nadie se queda fuera',async()=>{
    await pin(p,'4826');await modo(p,'op').catch(()=>{});if(!(await p.evaluate("document.querySelector('.npk').hidden")))await p.click('.npk .x [data-a=entrar]');await quita(p);await ir(p,'personal');await p.click('#personalTab_equipo');await p.click('[data-pinlargo="6"]');await p.waitForFunction("document.querySelector('[data-pinlargo=\"6\"]').getAttribute('aria-pressed')==='true'");await candado(p);await puesta(p);await pin(p,'4826');await modo(p,'op');assert.match(await p.locator('.npk-t').innerText(),/6 números/);
  });
  await caso('se ve bien de noche, en celular y en tableta',async()=>{for(const [t,o] of [['c',false],['c',true],['tp',false],['ta',true],['k',false]]){const p2=await a.abre(t,{oscuro:o,antes:terminal});await puesta(p2);await p2.waitForTimeout(600);await cap(p2,'1-bloqueo');assert.ok(await p2.evaluate("document.querySelector('.npk').scrollWidth<=innerWidth+1"));if(t==='c'&&!o){await pin(p2,'1357');await modo(p2,'op');await p2.waitForTimeout(300);await cap(p2,'2-hola');}await p2.context().close();}});
}
if(grupo==='orillas'){
  await caso('sin el SQL 100 se queda la pantalla de antes y se entra igual',async()=>{const p=await a.abre('l');await p.waitForSelector('#pfPin',{timeout:20000});await p.waitForTimeout(1200);assert.equal(await p.locator('.npk').count(),0);await p.keyboard.type('4826');await p.keyboard.press('Enter');await p.waitForFunction("document.querySelector('#acceso').hidden");await ir(p,'personal');await p.click('#personalTab_equipo');assert.equal(await p.locator('.pinEdo,#pinReglas').count(),0);assert.equal(await p.locator('#t_equipo [data-cambiar-pin]').count(),7);await p.context().close();});
  M.sqlDespues(['100-pin-unico.sql']);
  await caso('empleada con su propio celular: el candado pide su PIN ahí mismo',async()=>{
    const ap=await (async()=>{const p=await a.abre('c',{quien:ana});await p.waitForURL(/personal\.html/,{timeout:15000}).catch(()=>{});const d=await p.evaluate(u=>localStorage.getItem('nuvoor_personal_device_'+u),ana+'_'+R);await p.context().storageState().then(s=>{ap0=s;});await p.context().close();return d;})();
    assert.ok(ap,'tiene aparato');const r=rpc(ana,'nuvoor_pin_entra',{p_cuenta:R,p_aparato:ap,p_pin:'1357'});assert.ok(r.ok,JSON.stringify(r));rpc(ana,'nuvoor_pin_abre',{p_cuenta:R,p_aparato:ap,p_pase:r.pase,p_recordar:true});
    const p=await a.abre('c',{quien:ana,storage:ap0});await p.waitForFunction("document.body.classList.contains('nvListo')",null,{timeout:20000});await p.waitForTimeout(800);await p.evaluate(()=>document.getElementById('btnBloquea').click());await puesta(p);assert.match(await p.locator('.npk-t').innerText(),/abres Nuvoor/);await p.waitForTimeout(400);await cap(p,'10-celular-propio');await pin(p,'1357');await p.waitForTimeout(700);if(!(await p.evaluate("document.querySelector('.npk').hidden")))await p.click('.npk [data-a=entrar]');await quita(p);await p.context().close();
  });
  await caso('PIN equivocado: el dueño puede recuperarlo con su correo desde ahí',async()=>{const p=await a.abre('l');await pin(p,'0909');await p.waitForSelector('.npk [data-a=olvide]');await p.click('.npk [data-a=olvide]');await p.waitForSelector('.pdRec');assert.match(await p.locator('.pdRec').innerText(),/Recupera tu PIN/);await p.context().close();});
  await caso('negocio nuevo sin ningún PIN: entra y le pide crear el suyo',async()=>{x(`delete from nuvoor_pines where cuenta_id='${R}';update documentos set cuerpo=cuerpo||'{"pin_hash":""}' where cuenta_id='${R}' and coleccion='rest_equipo'`);x(`delete from nuvoor_pin_intentos`);const p=await a.abre('l');await puesta(p);await p.click('.npk [data-a=listo]');await quita(p);await p.waitForSelector('.pdFondo',{timeout:9000});await p.context().close();});
}

assert.deepEqual(a.errores,[],'errores de la página');await a.cierra();console.log(grupo+': '+n+' comprobaciones bien');
