// los 10 reportes desde la vista nueva
import {abreD,zz} from './din0.mjs';const x=await abreD(1366,900);const {f,p,di,va,ver,k,fin}=x;try{await p.evaluate(()=>{window.__d=[];const c0=URL.createObjectURL;URL.createObjectURL=b=>{__d.push([b.type.slice(-20),b.size]);return c0.call(URL,b)}});
await va('dinero',{t:'ventas',v:'corte',per:'anio'});const pa=await ver(()=>[venPer,venRef]);
for(const t of ['ventas','caja','cotizaciones','produccion','clientes','inventario','compras','nomina','asistencia','archivo']){const a=await ver(()=>__d.length);await f.evaluate(t=>IM.A.xls(t),t);for(let i=0;i<30&&await ver(()=>__d.length)===a;i++)await zz(200);const d=await ver(()=>__d.at(-1));di('xls '+t,await ver(()=>__d.length)>a&&d[1]>3000,[d,await f.evaluate(()=>document.querySelector('#toast').textContent)])}
di('el periodo de la pantalla de siempre no cambió',JSON.stringify(await ver(()=>[venPer,venRef]))===JSON.stringify(pa));}catch(e){x.S.mal.push(['FALLO',e.message])}await fin();
