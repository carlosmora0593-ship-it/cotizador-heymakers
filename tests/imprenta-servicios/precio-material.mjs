import {abre} from './rl.mjs';
// [nombre, servicio, w, h, q, sel, num, esperado con ancho de material, esperado sólo piezas] calculados a mano
const C=[
['110 etiquetas 5x5, vinil sin laminar','vinil',.05,.05,110,{lam:'sin'},{},.5343*175,.275*175],
['110 etiquetas 5x5, vinil con laminado mate','vinil',.05,.05,110,{lam:'mate'},{},.5343*240,.275*240],
['110 etiquetas 5x5, laminado y corte a contorno','vinil',.05,.05,110,{lam:'mate',corte:'cont'},{},.5343*285,.275*285],
['110 etiquetas 5x5, vinil en hibrido','hibVinil',.05,.05,110,{lam:'sin'},{},.5343*175,.275*175],
['1 etiqueta 5x5','vinil',.05,.05,1,{lam:'sin'},{},.25*175,.25*175],
['1 etiqueta 5x5 con laminado','vinil',.05,.05,1,{lam:'mate'},{},.25*175+1.06*.15*65,.25*175+.0025*65],
['Vinil 1.2x0.6','vinil',1.2,.6,1,{lam:'sin'},{},1.27*.7*175,.72*175],
['Vinil 1.2x0.6 con laminado','vinil',1.2,.6,1,{lam:'mate'},{},1.27*.7*240,.72*240],
['Lona 3x1 sola','lona',3,1,1,{bast:'no'},{ojillos:0},3.2*1.1*95,3*95],
['Lona 3x1 bastilla y 16 ojillos','lona',3,1,1,{bast:'todo'},{ojillos:16},3.2*1.1*95+8*14+64,285+112+64],
['Lona 0.5x0.5 sola','lona',.5,.5,1,{bast:'no'},{ojillos:0},95,95],
['10 lonas 0.5x0.5','lona',.5,.5,10,{bast:'no'},{ojillos:0},null,2.5*95],
['Lona 3x1 en hibrido','hibLona',3,1,1,{bast:'no'},{ojillos:0},null,285],
['Rotulado 1.2x0.6 x2','rotVinil',1.2,.6,2,{lam:'sin',inst:'no',retiro:'no'},{},1.27*1.3*260,1.44*260],
['Rotulado x2, laminado e instalacion plana','rotVinil',1.2,.6,2,{lam:'mate',inst:'plana',retiro:'no'},{},1.27*1.3*350+1.44*120,1.44*470],
['Vinil de corte 25x20 x30','vinCorte',25,20,30,{},{},null,330],
['UV rigido 60x40','uvRigido',60,40,1,{},{},null,null],
['Hibrido rigido 60x40','hibRigido',60,40,1,{},{},null,null]];
const corre=async(P,modo)=>{const A=await abre(1366,900,P);const r=await A.p.evaluate((C,modo)=>C.map(c=>{const st=svStDefault(c[1]);st.w=c[2];st.h=c[3];st.q=c[4];Object.assign(st.sel,c[5]);Object.assign(st.num,c[6]);const pr=svProd(c[1]);if(pr.rollos)st.sel.rollo=String(svMejorRollo(pr,st));const nace=st.cobroM2;if(modo)st.cobroM2=modo;const r=svCalc(c[1],st);return {t:r.total,nace,c:r.costo,ren:r.ren.map(x=>x.t+' = '+x.m.toFixed(2)),lam:svStDefault(c[1]).sel.lam}}),C,modo||'');await A.b.close();return r};
const [a,b,p]=[await corre(8766),await corre(8765),await corre(8765,'pieza')];let mal=0,ok=0;
C.forEach((c,i)=>{const e=[[b[i].t,c[7]],[p[i].t,c[8]]];e.forEach(([x,y],k)=>{if(y==null)return;Math.abs(x-y)<.005?ok++:(mal++,console.log('MAL',c[0],k,x,y))});console.log([c[0],a[i].t.toFixed(2),b[i].t.toFixed(2),p[i].t.toFixed(2),b[i].nace,'costo '+b[i].c.toFixed(2)].join(' | '))});
console.log(b[0].ren,b[5].ren,b[14].ren,p[1].ren,'lam nace',b[0].lam);console.log({ok,mal});
