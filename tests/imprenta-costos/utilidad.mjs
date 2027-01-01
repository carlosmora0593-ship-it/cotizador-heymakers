// La utilidad por producto va sin IVA: la de todos los renglones de una venta suma la de la venta.
import {abre,zz} from './rl.mjs';
const a=await abre();
const R=await a.p.evaluate(()=>{const mal=[];let n=0,multi=0;
 const prueba=(v)=>{n++;const ps=partidasDe(v),u=ps.reduce((s,x)=>s+x.utilidad,0),t=ps.reduce((s,x)=>s+x.total,0);if(ps.length>1)multi++;if(Math.abs(u-v.utilidad)>.011*ps.length||Math.abs(t-v.total)>.011*ps.length)mal.push([v.folio,ps.length,u,v.utilidad,t,v.total]);};
 ventas.filter(v=>v.utilidad!=null).forEach(prueba);
 for(const iva of [0,.08,.16])for(const L of [[['A',3,100,40],['B',1,55.5,60]],[['C',7,12.35,3.1]],[['D',2,999.99,400],['E',10,8,2],['F',1,1,0]]]){const sub=L.reduce((s,x)=>s+x[1]*x[2],0),c=L.reduce((s,x)=>s+x[1]*x[3],0),r=x=>Math.round(x*100)/100;prueba({folio:'T'+iva,total:r(sub*(1+iva)),costo:r(c),utilidad:r(sub-c),lineas:L.map(x=>({nombre:x[0],cant:x[1],precio:x[2],costo:x[3]}))});}
 return {n,multi,mal};});
console.log(JSON.stringify(R),a.er.length);await a.b.close();process.exitCode=R.mal.length||a.er.length?1:0;
