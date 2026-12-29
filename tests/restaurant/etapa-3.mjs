/* Etapa 3 de Restaurant 2027: mesas, comanda, cobro y caja dentro de la app real, contra un Postgres de verdad.
   node tests/restaurant/etapa-3.mjs cobro|partes|folios|mesero [carpeta]. Cada grupo usa su propia base: se pueden correr a la vez. */
import assert from 'node:assert/strict';import fs from 'node:fs';
const grupo=process.argv[2]||'cobro',CAP=process.argv[3];process.env.PIN_DB='rest_e3_'+grupo;
const M=await import('./local.mjs'),{q,x,R,TR}=M;let n=0;
const caso=async(t,f)=>{try{await f();n++;console.log('  ok '+t);}catch(e){console.log('  MAL '+t+'\n'+String(e.stack||e).slice(0,1100));process.exitCode=1;for(const p of vivas)await p.screenshot({path:'/tmp/etapa3-'+grupo+'-'+p.t+'.png'}).catch(()=>{});}};
const vivas=[],espera=(p,ms)=>p.waitForTimeout(ms),toast=p=>p.locator('#toast').innerText(),dinero=s=>Number(String(s).replace(/[^0-9.-]/g,''));
const docs=c=>q(`select doc_id,cuerpo from documentos where cuenta_id='${R}' and coleccion='${c}' order by creado_en`.replace(' order by creado_en','')).map(d=>d.cuerpo);
const terminal=`localStorage.setItem('makersrest_v1_c_${R}_terminal39','${TR}')`;
M.sqlDespues(['100-pin-unico.sql']);const a=await M.local();
async function entra(t,pin='4826'){
  const p=await a.abre(t,{antes:terminal});vivas.push(p);await p.waitForSelector('.npk:not([hidden]) .bol',{timeout:25000});await p.keyboard.type(pin);await p.keyboard.press('Enter');
  await p.waitForFunction("document.querySelector('.npk').hidden||document.querySelector('.npk').dataset.f==='op'");
  if(!await p.evaluate("document.querySelector('.npk').hidden")){await p.locator('.npk [data-a=entrar]').first().click();await p.waitForFunction("document.querySelector('.npk').hidden");}
  await espera(p,1200);return p;
}
const ir=async(p,k)=>{await p.evaluate(k=>document.querySelector('#tabs [data-tab="'+k+'"]').click(),k);await espera(p,250);};
async function abreCaja(p){await ir(p,'caja');await p.locator('#cajaCuerpo button').first().click();await espera(p,400);const b=p.locator('.modal:not([hidden]) .btn.primary').last();if(await b.count())await b.click();await p.waitForFunction("/Debe haber/.test(document.querySelector('#tab-caja').innerText)");}
async function mesa(p,nombre,gente){await ir(p,'mesas');await p.evaluate(()=>document.querySelector('#mesaVista [data-mv=croquis]').click());await espera(p,150);await p.locator('#mesaCroquis .cmesa',{hasText:nombre}).first().click();
  await p.waitForSelector('#modalComensales:not([hidden])');for(let i=0;i<20&&dinero(await p.locator('#modalComensales .body').innerText().then(t=>(/(\d+)\s*\n?\s*comensal/.exec(t)||[])[1]))!==gente;i++){const h=dinero((/(\d+)\s*\n?\s*comensal/.exec(await p.locator('#modalComensales .body').innerText())||[])[1]);await p.click(h<gente?'#mesaComensalesMas':'#mesaComensalesMenos');}
  await p.click('#mesaComensalesAbrir');await p.waitForSelector('#tab-comanda:not([hidden])');await p.waitForFunction("/CTA-/.test(document.querySelector('#comFolio').textContent)");}
async function pide(p,nombre,comensal){if(comensal!=null)await p.locator(`#comComensales [data-comen="${comensal}"]`).click();const antes=await p.locator('#comLineas .lin').count();await p.locator('#comPlatillos .plat',{hasText:nombre}).first().click();await espera(p,150);
  if(await p.locator('#modalMods:not([hidden])').count()){await p.locator('#modalMods .modChip').first().click();await p.locator('#modalMods .btn.primary').last().click();}await p.waitForFunction(k=>document.querySelectorAll('#comLineas .lin').length>k,antes);}
const manda=async p=>{await p.evaluate(()=>document.querySelector('#comEnviar').click());await p.waitForFunction("document.querySelector('#comEnviar').hidden");};
const cobra=async p=>{await p.waitForTimeout(3200);await p.evaluate(()=>document.querySelector('#comCobrar').click());await p.waitForSelector('#modalCobro:not([hidden])');};
const cb=(p,k)=>p.click(`#modalCobro [data-cb="${k}"]`),ok=p=>p.locator('#cobroOk'),fin=async p=>{await p.waitForSelector('#modalCobroFin:not([hidden])',{timeout:15000});const t=await p.locator('#modalCobroFin').innerText();await p.click('#cobroFinOk');return t;};
const suma=L=>Math.round(L.reduce((s,v)=>s+Number(v),0)*100)/100;
const ticket=folio=>docs('rest_tickets').filter(t=>t.folio===folio);

if(grupo==='cobro'){
  const p=await entra('l');await abreCaja(p);
  await caso('efectivo con cambio: guarda total, propina, cambio y lo que entró a la caja',async()=>{
    await mesa(p,'Mesa 1',1);assert.equal(await p.locator('#comComensales').isVisible(),false,'una persona: no pregunta para quién');assert.equal(await p.locator('#comCobrar').isDisabled(),true,'sin platillos no se cobra');
    await pide(p,'Guacamole');await pide(p,'Agua del día');await manda(p);const f=await p.locator('#comFolio').innerText();await cobra(p);
    await cb(p,'p:15');assert.equal(dinero(await p.locator('#cobroTotal').innerText()),157.55);await p.fill('#cobroRecibe','100');assert.equal(await ok(p).isEnabled(),true);assert.match(await ok(p).innerText(),/Recibir \$100/);
    await p.fill('#cobroRecibe','200');assert.equal(dinero(await p.locator('#cobroCambioV').innerText()),42.45);await ok(p).click();const t=await fin(p);assert.match(t,/Cambio\s+\$42\.45/);
    const [k,...mas]=ticket(f);assert.equal(mas.length,0);assert.deepEqual([k.total,k.propina,k.cambio,k.efectivoCaja,k.pagos],[157.55,20.55,42.45,157.55,[{tipo:'efectivo',monto:200}]]);
  });
  await caso('dos toques seguidos en Cobrar: un solo ticket y un solo ingreso en caja',async()=>{
    await mesa(p,'Mesa 2',1);await pide(p,'Queso fundido');await manda(p);const f=await p.locator('#comFolio').innerText();await cobra(p);await cb(p,'p:0');
    await p.evaluate(()=>{const b=document.querySelector('#cobroOk');b.click();b.click();b.dispatchEvent(new MouseEvent('click',{bubbles:true}));});await fin(p);await espera(p,1500);
    assert.equal(ticket(f).length,1);assert.equal(ticket(f)[0].pagos.length,1);await ir(p,'caja');const t=await p.locator('#tab-caja').innerText();assert.equal(dinero((/Debe haber en caja[\s\S]*?(\$[\d,.]+)/.exec(t)||[])[1]),suma([157.55,ticket(f)[0].total]));
  });
  await caso('parte con tarjeta y el resto en efectivo; la tarjeta no puede pasar de lo que falta',async()=>{
    await mesa(p,'Mesa 3',1);await pide(p,'Arrachera');await manda(p);const f=await p.locator('#comFolio').innerText();await cobra(p);await cb(p,'p:10');await cb(p,'f:tarjeta');
    await p.fill('#cobroRecibe','400');assert.equal(await ok(p).isDisabled(),true);await p.fill('#cobroRecibe','200');await ok(p).click();assert.match(await p.locator('#cobroPagos').innerText(),/Tarjeta/);
    await cb(p,'f:efectivo');assert.equal(Number(await p.inputValue('#cobroRecibe')),113.5);await p.fill('#cobroRecibe','120');await ok(p).click();await fin(p);const [k]=ticket(f);
    assert.deepEqual([k.total,k.cambio,k.efectivoCaja],[313.5,6.5,113.5]);assert.deepEqual(k.pagos.map(z=>z.tipo),['tarjeta','efectivo']);
  });
  await caso('pedir algo después de pedir la cuenta: la mesa vuelve a estar ocupada; con platillos sin mandar avisa',async()=>{
    await mesa(p,'Mesa 4',1);await pide(p,'Guacamole');await manda(p);await cobra(p);await p.locator('#modalCobro .btn',{hasText:'Volver'}).click();await ir(p,'mesas');assert.equal(await p.locator('#mesaCroquis .cmesa.cuenta').count(),1);
    await p.locator('#mesaCroquis .cmesa.cuenta').click();await pide(p,'Agua del día');let aviso='';p.once('dialog',d=>{aviso=d.message();d.dismiss();});await p.evaluate(()=>document.querySelector('#comCobrar').click());assert.match(aviso,/1 platillo sin mandar/);assert.equal(await p.locator('#modalCobro').isHidden(),true);
    await ir(p,'mesas');assert.equal(await p.locator('#mesaCroquis .cmesa.cuenta').count(),0);
  });
}
if(grupo==='partes'){
  const p=await entra('c');await abreCaja(p);
  await caso('por comensal: quien da de más recibe su cambio y no paga lo de los otros',async()=>{
    await mesa(p,'2',3);await pide(p,'Guacamole',1);await pide(p,'Arrachera',2);await pide(p,'Agua del día',3);await pide(p,'Queso fundido',0);await manda(p);const f=await p.locator('#comFolio').innerText();await cobra(p);await cb(p,'p:10');await cb(p,'m:comensal');
    const partes=(await p.locator('#cobroPagos button span').allInnerTexts()).map(dinero),total=dinero(await p.locator('#cobroTotal').innerText());assert.equal(suma(partes),total,'las partes suman el total al centavo');assert.equal(total,suma([(await p.locator('#cobroLineas div span:last-child').allTextContents()).reduce((z,v)=>z+dinero(v),0)*1.1]));
    await p.fill('#cobroRecibe','1000');await ok(p).click();await espera(p,300);assert.equal(await p.locator('#modalCobro').isVisible(),true,'no se cierra con lo del primero');assert.match(await ok(p).innerText(),/Comensal 2/);assert.equal(dinero(await ok(p).innerText().then(t=>t.split('·')[0])),partes[1]);
    await cb(p,'f:tarjeta');await ok(p).click();await espera(p,250);assert.match(await ok(p).innerText(),/Comensal 3/);await cb(p,'f:transferencia');await ok(p).click();await fin(p);
    const [k]=ticket(f);assert.equal(k.total,total);assert.equal(suma([suma(k.pagos.map(z=>z.monto)),-k.cambio]),total);assert.equal(k.efectivoCaja,partes[0]);assert.equal(k.cambio,suma([1000,-partes[0]]));
  });
  await caso('partes iguales: el centavo del redondeo no se pierde',async()=>{
    await mesa(p,'3',2);await pide(p,'Guacamole',1);await manda(p);const f=await p.locator('#comFolio').innerText();await cobra(p);await cb(p,'p:0');await cb(p,'m:iguales');while(dinero(await p.locator('#cobroPartes').innerText())<3)await cb(p,'n:1');
    const partes=(await p.locator('#cobroPagos button span').allInnerTexts()).map(dinero);assert.equal(partes.length,3);assert.equal(suma(partes),95);for(let i=0;i<3;i++){await ok(p).click();await espera(p,250);}await fin(p);const [k]=ticket(f);assert.deepEqual([k.total,k.cambio,k.pagos.length],[95,0,3]);
  });
  await caso('en 320 y 390 px nada se sale de la pantalla',async()=>{
    for(const w of [320,390]){await p.setViewportSize({width:w,height:700});for(const t of ['mesas','caja']){await ir(p,t);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),t+' '+w);}}
  });
}
if(grupo==='folios'){
  await caso('sin nube y sin letras, borrar una cuenta no repite un folio',async()=>{
    const s=fs.readFileSync('public/restaurante/index.html','utf8'),i=s.indexOf('function folioNuevo(tipo){'),f=s.slice(i,s.indexOf('\n}\n',i)+2);
    const hoy=new Date(),b='CTA-'+hoy.getFullYear()+String(hoy.getMonth()+1).padStart(2,'0')+String(hoy.getDate()).padStart(2,'0');
    const da=(...L)=>new Function('REST_NUBE','letrasFolio','COMANDAS','TURNOS','dos',f+';return folioNuevo("cta")')({enabled:false},()=>'',L.map(k=>({folio:b+'-'+k})),[],k=>String(k).padStart(2,'0'));
    assert.equal(da(),b+'-01');assert.equal(da('01','02'),b+'-03');assert.equal(da('01','03'),b+'-04');assert.equal(da('100'),b+'-101');
  });
  const P=[await entra('l')];await abreCaja(P[0]);await espera(P[0],1500);P.push(await entra('ta'));   /* el primero siembra el menú y las mesas de muestra */
 const abre=(p,L)=>L.reduce((s,m)=>s.then(()=>mesa(p,m,1)),Promise.resolve());
  const folios=()=>docs('rest_comandas').map(c=>c.folio);
  await caso('dos aparatos abriendo cuentas a la vez: ningún folio se repite',async()=>{
    await Promise.all([abre(P[0],['Mesa 1','Mesa 2','Mesa 3']),abre(P[1],['Mesa 5','Mesa 6','Mesa 7'])]);await espera(P[0],3500);const L=folios();assert.equal(L.length,6);assert.equal(new Set(L).size,6,L.join());assert.ok(L.every(f=>/^CTA-\d{8}-\d+$/.test(f)),L.join());
  });
  await caso('con letras, al día siguiente el folio sigue: no vuelve a empezar',async()=>{
    await Promise.all(P.map(p=>p.context().close()));vivas.length=0;
    x(`update documentos set cuerpo=jsonb_set(coalesce(cuerpo,'{}'),'{folios}','{"letras":"A","extra":"","digitos":5,"desde":{"cta":1,"tur":1}}') where cuenta_id='${R}' and coleccion='rest_config' and cuerpo ? 'folios';`);
    const F=docs('rest_comandas');F.forEach((c,i)=>x(`update documentos set cuerpo=cuerpo||'{"folio":"CTA-A${String(340+i).padStart(5,'0')}","fecha":"2026-01-02"}' where cuenta_id='${R}' and coleccion='rest_comandas' and cuerpo->>'id'='${c.id}';`));
    const Z=await Promise.all([entra('l'),entra('ta')]);await Promise.all([abre(Z[0],['Mesa 4']),abre(Z[1],['Mesa 8'])]);await espera(Z[0],3500);const L=folios();assert.equal(L.length,8);assert.equal(new Set(L).size,8,L.join());assert.deepEqual(L.slice().sort().slice(-2),['CTA-A00346','CTA-A00347']);
  });
}
if(grupo==='mesero'){
  const caja=await entra('l');await abreCaja(caja);const ana=await entra('c','1357');let f;
  await caso('la mesera pide la cuenta en su aparato, caja la ve por cobrar y la cobra',async()=>{
    await mesa(ana,'1',2);await pide(ana,'Guacamole',1);await manda(ana);f=await ana.locator('#comFolio').innerText();await ana.evaluate(()=>document.querySelector('#comCobrar').click());assert.match(await toast(ana),/pidió la cuenta/);assert.equal(await ana.locator('#modalCobro').isHidden(),true,'la mesera no cobra');assert.match(await ana.locator('#comCobrar').textContent(),/Seguir pidiendo/);
    await ir(caja,'mesas');await caja.waitForFunction("document.querySelectorAll('#mesaCroquis .cmesa.cuenta').length===1",null,{timeout:20000});if(CAP)await caja.screenshot({path:CAP+'/por-cobrar-l.png'});
    await caja.locator('#mesaCroquis .cmesa.cuenta').click();await cobra(caja);await ok(caja).click();await fin(caja);assert.equal(ticket(f).length,1);
    await ir(ana,'mesas');await ana.waitForFunction("document.querySelectorAll('#mesaCroquis .cmesa.ocupada,#mesaCroquis .cmesa.cuenta').length===0",null,{timeout:20000});
  });
}
console.log(grupo+': '+n+' bien',a.errores.slice(0,5));if(a.errores.length)process.exitCode=1;await a.cierra();
