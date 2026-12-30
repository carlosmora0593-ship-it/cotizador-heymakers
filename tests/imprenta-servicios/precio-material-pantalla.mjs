import {abre,zz} from './rl.mjs';import fs from 'fs';
const O='/tmp/pm/';fs.mkdirSync(O,{recursive:true});let ok=0,mal=0;const T=(n,c,x)=>{c?ok++:(mal++,console.log('MAL',n,x??''))};
for(const [W,H] of [[390,844],[834,1112],[1366,900]]){
const A=await abre(W,H);await A.p.evaluate(()=>NuvoorVista.abre({nueva:true}));const f=await A.marco();await zz(500);
const R=await f.evaluate(async()=>{const z=ms=>new Promise(r=>setTimeout(r,ms)),N=NI,$=s=>document.querySelector(s),A=IM.A,o={};
A.cotizar();await z(200);A['cot-que']('impresion');await z(200);A['cot-cli-ok'](N.S.clientes[0].id);await z(700);A['cot-prod']('vinil');await z(300);
const pon=(k,v)=>{const i=$(k);i.value=v;i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}))};
pon('#flujo [data-c=sv-m][data-k=w]','0.05');pon('#flujo [data-c=sv-m][data-k=h]','0.05');pon('#flujo [data-c=sv-q]','110');await z(900);
o.on=$('[data-c=sv-rollo]').checked;o.t=$('#cotT').textContent;o.txt=$('#svCob').textContent;o.lam=[...document.querySelectorAll('#flujo .chip[aria-pressed=true]')].map(x=>x.textContent);$('.cob-m').scrollIntoView({block:'center'});return o});
console.log(W,JSON.stringify(R));T('nace prendido',R.on);await zz(300);await A.p.screenshot({path:O+W+'-on.png'});
const R2=await f.evaluate(async()=>{const z=ms=>new Promise(r=>setTimeout(r,ms)),$=s=>document.querySelector(s),o={};$('[data-c=sv-rollo]').click();await z(900);o.on=$('[data-c=sv-rollo]').checked;o.t=$('#cotT').textContent;o.txt=$('#svCob').textContent;$('.cob-m').scrollIntoView({block:'center'});o.ancho=document.documentElement.scrollWidth<=innerWidth;return o});
console.log(JSON.stringify(R2));T('apaga',!R2.on);T('no se sale',R2.ancho);await zz(200);await A.p.screenshot({path:O+W+'-off.png'});
const R3=await f.evaluate(async()=>{const z=ms=>new Promise(r=>setTimeout(r,ms)),N=NI,$=s=>document.querySelector(s),A=IM.A,o={};$('[data-c=sv-rollo]').click();await z(300);A['cot-cuenta']();await z(500);o.cuenta=$('.hoja')?.innerText.slice(0,400);o.q=N.S.guardadas.length;return o});
console.log(R3.cuenta);await A.p.screenshot({path:O+W+'-cuenta.png'});
const R4=await f.evaluate(async()=>{const z=ms=>new Promise(r=>setTimeout(r,ms)),N=NI,A=IM.A,$=s=>document.querySelector(s),o={};document.querySelector('[data-a=cierra-hoja]')?.click();await z(300);
// una guardada de antes: sin el dato conserva su cuenta, la copia nace con la nueva
const q=N.nueva();q.cliente='Cliente de ejemplo';q.modo='impresion';const st=NIM.svStDefault('vinil');delete st.cobroM2;st.w=st.h=.05;st.q=110;st.sel.lam='mate';q.svc={pid:'vinil',st};q.items=[NIM.itemDeCot(q)];q.itemId=q.items[0].id;N.guarda(q);await z(600);const g=N.de(q.folio)||N.S.guardadas[N.S.guardadas.length-1];o.antes=N.totalDe(g);
A['ped-edita'](g.folio);await z(400);A['cot-paso']('detalle');await z(700);o.edita=$('#svCob').textContent;o.chk=$('[data-c=sv-rollo]').checked;o.t=$('#cotT').textContent;
A['cot-tira']();await z(400);A['ped-copia'](g.folio);await z(600);A['cot-paso']('detalle');await z(700);o.copia=$('#cotT').textContent;o.cchk=$('[data-c=sv-rollo]').checked;o.sigue=N.totalDe(N.de(g.folio));return o});
console.log(JSON.stringify(R4));T('vieja',Math.abs(R4.antes-7656)<.01||R4.antes===6600,R4.antes);T('vieja no marcada',!R4.chk);T('copia nueva',R4.cchk);T('sigue',R4.sigue===R4.antes);T('sin errores',!A.er.length,A.er);await A.b.close();}
console.log({ok,mal});
