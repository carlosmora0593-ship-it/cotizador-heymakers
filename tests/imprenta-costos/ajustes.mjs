/* Una cotización guardada conserva su cuenta «ya con todo» aunque después cambien IVA, merma, precios de material, técnicas o servicios.
   La pantalla de Costos sí toma lo que hoy cuesta. node tests/imprenta-costos/ajustes.mjs */
import assert from 'node:assert/strict';import {abre} from './rl.mjs';const a=await abre(),f=a.f;
const r=await f.evaluate(()=>{const C=IM.cos,M=NIM,S=NI.S,N=NI,cp=x=>JSON.parse(JSON.stringify(x)),r2=x=>Math.round(x*100)/100;M.svDefs();
 /* gastos, tiempo y máquina para todos los trabajos guardados */
 S.cat.costeo=S.cat.costeo||{};const k=S.cat.costeo.guia={gastos:{yo:14000,renta:9000},hora:160,gente:{taller:{mes:13000,hrs:160}},quien:'taller',com:3.5,tarj:5,tr:{},ins:{}};
 const G=S.guardadas.filter(g=>g.estado!=='cancelada').map(g=>{const q=cp(g);NIP.congela(q);const r=M.calcDe(q);q._total=r.total;return q;});
 G.forEach(q=>M.calcDe(q).partes.forEach(x=>{try{k.tr[C.idC(x.it)]={min:6,quien:'taller',p:1,f:N.hoy()};}catch(e){}}));
 const txt=q=>{const d=document.createElement('div');d.innerHTML=C.realC(q,M.calcDe(q));return d.innerText.replace(/\s+/g,' ');};
 /* a mano: lo que costó según el cotizador, sin la mano de obra fija, más tiempo, renta y comisión */
 const mano=q=>{const r=M.calcDe(q);let t=r.subtotal;const iva=r.ivaPct||0;r.partes.forEach(x=>{const mo=C.suyoC(q,()=>(x.r.detalle||[]).reduce((z,d)=>{const ap=(x.q.apps||[]).find(k=>k.id===d.id);return z+C.moC(S.cat.tecnicas.find(t=>t.id===(ap||{}).tecnicaId));},0)*(1+S.P.merma/100));const u=x.r.qty;t-=x.r.costoTotal-mo*u+u*6/60*(13000/160+23000/160)+x.r.subtotal*(1+iva/100)*.035*.5;});return t;};
 const num=s=>+((s.match(/\$([\d,.]+)/)||[])[1]||'NaN').replace(/,/g,'')*(/faltan/.test(s)?-1:1);
 const antes=G.map(q=>({f:q.folio,t:txt(q),m:mano(q),n:M.calcDe(q).partes.length,u:M.calcDe(q).partes.reduce((s,x)=>s+x.r.qty,0)}));
 const hoy0=C.negocioC(G),mat=b=>b.items.filter(i=>i.cot).map(i=>[i.id,i.mats.reduce((s,m)=>s+(b.ins[m.i].paga/(b.ins[m.i].trae||1))*m.c,0)]);const m0=mat(hoy0);
 /* cambian los ajustes y los precios de compra */
 S.P.iva=8;S.P.merma=(S.P.merma||0)+20;S.P.margen=(S.P.margen||0)+40;S.cat.tecnicas.forEach(t=>{['costoCm2','costoTinta','costoPuntada','costoMin','costoMO','setup'].forEach(c=>{if(t[c])t[c]*=2;});});S.cat.articulos.forEach(x=>x.costo*=1.5);S.cat.servicios.forEach(x=>x.costo*=3);
 const P=M.svCat().productos;Object.values(P).forEach(p=>(p.grupos||[]).forEach(g=>{if(g.c)g.c*=2;(g.ops||[]).forEach(o=>{if(o.c)o.c*=2;});}));
 const des=G.map(q=>({t:txt(q),m:mano(q)})),m1=mat(C.negocioC(G));
 return {antes,des,num:antes.map(x=>num(x.t)),m0,m1,er:0};});
let n=0;r.antes.forEach((x,i)=>{const d=Math.abs(r.num[i]-x.m),tol=.02*x.u+.05;console.log(x.f,x.t.slice(0,60),'· a mano',x.m.toFixed(2),x.t===r.des[i].t?'· igual después':'· CAMBIÓ '+r.des[i].t);assert.ok(d<=tol,'cuenta '+x.f+' '+r.num[i]+' '+x.m);assert.equal(r.des[i].t,x.t);n++;});
console.log('Costos hoy, material:',r.m0.map((x,i)=>x[1].toFixed(2)+'→'+(r.m1[i]||[])[1]?.toFixed(2)).join(' · '));assert.ok(n>5);assert.ok(r.m0.every((x,i)=>r.m1[i][1]>x[1]*(i?1.3:1.05)));assert.equal(a.er.length,0);await a.b.close();
