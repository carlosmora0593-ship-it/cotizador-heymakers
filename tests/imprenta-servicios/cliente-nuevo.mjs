import {abre,zz} from './rl.mjs';import fs from 'fs';
const O='/tmp/cn/';fs.mkdirSync(O,{recursive:true});let ok=0,mal=0;const T=(n,c,x)=>{c?ok++:(mal++,console.log('MAL',n,JSON.stringify(x??'')))};
for(const [W,H] of [[390,844],[834,1112],[1366,900]]){const A=await abre(W,H);await A.p.evaluate(()=>NuvoorVista.abre({nueva:true}));const f=await A.marco();await zz(500);
const ent=()=>f.evaluate(()=>{const e=document.querySelector('.hoja');return {hoja:!document.querySelector('#velo').hidden,sel:document.querySelector('#cotCli [aria-pressed=true]')?.innerText,q:[IM.ui&&1],cli:NI.S.clientes.length,flujo:!document.querySelector('#flujo').hidden,bus:document.querySelector('[data-c=cot-cli]')?.value,ancho:document.documentElement.scrollWidth<=innerWidth}});
await f.evaluate(async()=>{const z=ms=>new Promise(r=>setTimeout(r,ms));NI.S.clientes.push(Object.assign(NIM&&{}, {id:'cx1',nombre:'Cliente nuevo',persona:'',tel:'',mail:'',rfc:''}));IM.A.cotizar();await z(250);document.querySelector('[data-a=cot-que][data-x=impresion]').click();await z(400)});
const e0=await ent();T('botón a la vista sin escribir nada',await f.evaluate(()=>{const b=document.querySelector('[data-a=cot-cli-alta]'),r=b.getBoundingClientRect();return r.width>0&&r.top<innerHeight}));T('sin desborde',e0.ancho);await A.p.screenshot({path:O+W+'-1.png'});
await f.click('[data-a=cot-cli-alta]');await zz(600);await A.p.screenshot({path:O+W+'-2.png'});
const pon=(k,v)=>f.evaluate((k,v)=>{const i=document.querySelector('.hoja [data-k='+k+']');i.value=v;i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}))},k,v);
await f.click('[data-a=cli-ok]');await zz(200);T('sin nombre no guarda',(await ent()).cli===e0.cli);
await pon('nombre','Papelería El Faro');await pon('tel','4430000001');await pon('persona','Encargada');await f.click('[data-a=cli-ok]');await zz(900);let r=await ent();
T('guarda y regresa a la cotización con él',!r.hoja&&r.flujo&&/Papelería El Faro/.test(r.sel||'')&&r.cli===e0.cli+1&&r.bus==='Papelería El Faro',r);await A.p.screenshot({path:O+W+'-3.png'});
T('queda guardado en la app',await A.p.evaluate(()=>clientes.filter(c=>c.nombre==='Papelería El Faro'&&c.tel==='4430000001').length===1));
// mismo nombre
await f.click('[data-a=cot-cli-alta]');await zz(500);await pon('nombre','papelería el faro');await f.click('[data-a=cli-ok]');await zz(500);T('avisa del repetido',await f.evaluate(()=>/Ya tienes a Papelería/.test(document.querySelector('.hoja').innerText)));await A.p.screenshot({path:O+W+'-4.png'});await f.click('[data-a=preg-si]');await zz(500);r=await ent();T('usa la misma',r.cli===e0.cli+1&&!r.hoja&&/Papelería/.test(r.sel||''),r);
// «Cliente nuevo» sigue siendo una ficha
T('la ficha «Cliente nuevo» sigue',await f.evaluate(()=>NI.S.clientes.some(c=>c.id==='cx1')));
// escribir un nombre
await f.evaluate(()=>{const i=document.querySelector('[data-c=cot-cli]');i.value='Taller Luna';i.dispatchEvent(new Event('input',{bubbles:true}))});await zz(300);T('tarjeta de agregar por nombre',await f.evaluate(()=>/Agregar «Taller Luna»/.test(document.querySelector('[data-a=cot-cli-nuevo]').innerText)));await f.click('[data-a=cot-cli-alta]');await zz(400);T('trae el nombre',await f.evaluate(()=>document.querySelector('.hoja [data-k=nombre]').value==='Taller Luna'));await f.click('[data-a=cli-ok]');await zz(800);
await f.evaluate(async()=>{const z=ms=>new Promise(r=>setTimeout(r,ms));IM.A['cot-sig']();await z(300)});T('sigue la cotización',await f.evaluate(()=>/¿Qué servicio/i.test(document.querySelector('#flujo').innerText)));
// desde Clientes sigue igual
await f.evaluate(async()=>{const z=ms=>new Promise(r=>setTimeout(r,ms));IM.A['cot-tira']();await z(300);IM.va('clientes');await z(300);IM.A['cli-nuevo']();await z(300)});await pon('nombre','Desde clientes');await f.click('[data-a=cli-ok]');await zz(700);T('en Clientes abre su ficha',await f.evaluate(()=>IM.ui.vista==='clientes'&&/Desde clientes/i.test(document.querySelector('#main h1').innerText)));
T('sin errores',!A.er.length,A.er);await A.b.close();}
console.log({ok,mal});
