import {aparato,e,docs,vts,recarga,vende,stockNube,cajaNube,movsNube,zz,T,ok,mal} from './base.mjs';
const B=await aparato(1366,768),A=await aparato();
const art=await e(A,async()=>{const a=cat.articulos.find(q=>!NuvoorVariantes.usa(q)&&!q.tallas)||cat.articulos.find(q=>!NuvoorVariantes.usa(q));a.existencia=50;a.minimo_inv=5;persist();await new Promise(r=>setTimeout(r,2500));return [a.id,seVigila(a),DB?1:0,crCuentaId41()]});console.log(art);const id=art[0];await recarga(B);
for(const a of [A,B])await e(a,id=>{window.__art=id},id);
T('arranca con 50 en la nube',stockNube(id)===50,stockNube(id));
const n0=vts().length,c0=cajaNube().length,m0=movsNube().length;
// 0 con internet, igual que siempre
await vende(A,{precio:90});await zz(2500);T('con internet se guarda igual que siempre',vts().length===n0+1&&cajaNube().length===c0+1&&movsNube().length===m0+1&&stockNube(id)===49&&await e(A,()=>!colaVentas().length),[vts().length-n0,cajaNube().length-c0,movsNube().length-m0,stockNube(id)]);
// 1 sin internet
await A.red(false);const v1=await vende(A,{precio:111,cant:2});await vende(A,{precio:112,forma:'Transferencia'});await zz(1500);
T('sin internet no llega nada a la nube',vts().length===n0+1&&stockNube(id)===49,vts().length);
T('avisa que quedó guardada',(await e(A,()=>__av.join('|'))).includes('quedó guardado en este aparato'),await e(A,()=>__av));
T('quedan 2 en el aparato, con sus salidas de inventario',await e(A,()=>colaVentas().length===2&&invPorSubir().length===2&&!colaMem.length&&Object.keys(localStorage).some(k=>/ventasPorSubir/.test(k))),0);
T('siguen en Ventas con folios distintos',await e(A,()=>{const f=ventas.filter(v=>v.mostrador).map(v=>v.folio);return new Set(f).size===f.length}),0);
await e(A,()=>{ir('mostrador')}).catch(()=>{});
// 2 vuelve
await A.red(true);await zz(9000);
const rev=(n,et)=>{T(et+': suben una sola vez',vts().length===n0+n&&new Set(vts().map(v=>v.nid)).size===vts().length&&new Set(vts().map(v=>v.folio)).size===vts().length&&vts().every(v=>v.id===v.folio),vts().map(v=>[v.folio,v.total]));
 T(et+': la caja no se duplica y trae el mismo folio',cajaNube().length===c0+n&&vts().slice(-n).filter(v=>v.cobroId41).every(v=>cajaNube().filter(c=>c.id===v.cobroId41&&c.folio===v.folio).length===1),[cajaNube().length-c0,cajaNube().slice(-n).map(c=>c.folio),vts().map(v=>v.folio)])};
rev(3,'al volver');T('inventario: baja 3 más, una vez',stockNube(id)===46,stockNube(id));T('la fila queda vacía',await e(A,()=>!colaVentas().length&&!invPorSubir().length),await e(A,()=>[colaVentas(),invPorSubir()]));
await zz(22000);T('pasa otra vuelta y nada se repite',vts().length===n0+3&&stockNube(id)===46&&cajaNube().length===c0+3,[vts().length,stockNube(id)]);
// 3 sin internet, se cierra la app y se abre ya con internet
await A.red(false);await vende(A,{precio:121,cant:3});await zz(1200);await A.red(true);
await e(A,()=>{window.__modo='caida'});await A.p.goto('about:blank');T('se cerró antes de subir',vts().length===n0+3,0);
await A.p.goto('http://127.0.0.1:'+(process.env.PTO||8769)+'/index.html?demo=1',{waitUntil:'domcontentloaded'});await zz(1500);console.log(A.p.url());
await zz(9000);rev(4,'tras cerrar y abrir');T('inventario tras cerrar y abrir: baja 3, una vez',stockNube(id)===43,stockNube(id));T('caja: efectivo una vez',movsNube().length===m0+3,movsNube().length-m0);
await recarga(A);await zz(4000);T('otra recarga no repite nada',vts().length===n0+4&&stockNube(id)===43&&cajaNube().length===c0+4,[vts().length,stockNube(id),cajaNube().length]);
await e(A,id=>{window.__art=id},id);
// 4 se pierde la respuesta: la nube sí la guardó
await e(A,()=>{window.__modo='pierde'});const p=vende(A,{precio:131});await zz(3000);T('la nube sí la recibió',vts().length===n0+5,vts().length-n0);await p;await e(A,()=>{window.__modo=''});await zz(500);T('mientras tanto se cobra sin trabarse',await e(A,()=>!mosTicket.lineas.length&&__q===1),await e(A,()=>__q));
await e(A,()=>vaciaCola());await zz(4000);rev(5,'respuesta perdida');T('inventario con respuesta perdida',stockNube(id)===42,stockNube(id));
// 5 las dos cajas sin internet usan el mismo folio
await recarga(B);await e(B,id=>{window.__art=id},id);await A.red(false);await B.red(false);const a5=await vende(A,{precio:141}),b5=await vende(B,{precio:142});T('las dos dieron el mismo folio',a5.folio===b5.folio,[a5.folio,b5.folio]);
await A.red(true);await zz(6000);await B.red(true);await zz(9000);rev(7,'mismo folio en dos cajas');T('ninguna encima a la otra',vts().some(v=>v.total>=141&&v.nid===a5.nid)&&vts().some(v=>v.nid===b5.nid),0);T('inventario: las dos restan',stockNube(id)===40,stockNube(id));
{const x=await e(B,()=>document.querySelector('[data-sinsubir]').textContent);T('avisa qué folio cambió',/ahora es/.test(x),x);const v=vts().find(v=>v.nid===b5.nid);T('el movimiento de efectivo e inventario siguen al folio nuevo',movsNube().some(m=>m.id===v.movCaja&&m.folio===v.folio)&&docs('config').find(d=>d.doc_id==='catalogo').cuerpo.cat.invMovs.some(m=>m.nota.endsWith(v.folio)),movsNube().slice(-2));
 await e(B,()=>document.querySelector('[data-folioOK]').click());T('Entendido lo quita',await e(B,()=>document.querySelector('[data-sinsubir]').hidden),0);}
// 6 abono de una venta a crédito sin internet, y el otro aparato abona también
const k=await e(A,async()=>{const v={nid:uid()+uid(),folio:folioMostrador(),fecha:hoyISO(),hora:'10:00',cliente:'Cliente a crédito',articulo:'Lona',piezas:1,total:1000,costo:100,utilidad:900,pago:'Crédito',estado:'pendiente',recibido:0,mostrador:true,abonos:[]};ventas.push(v);await subeVenta(v);return v.folio});
await recarga(B);const abona=(a,m)=>e(a,async([f,m])=>{abreAbono(f);document.querySelector('#ab_monto').value=m;document.querySelector('#ab_pago').value='Efectivo';document.querySelector('#ab_ok').click();await new Promise(r=>setTimeout(r,1500))},[k,m]);
await A.red(false);await abona(A,300);await abona(A,300);await abona(B,150);await zz(1500);await A.red(true);await zz(9000);{const v=vts().find(v=>v.folio===k);T('abonos de los dos aparatos se suman una vez',v.recibido===750&&v.abonos.length===3&&v.estado==='anticipo',[v.recibido,v.abonos]);T('sus cobros llegan a caja una vez',v.abonos.every(x=>cajaNube().filter(c=>c.id===x.id).length===1),0);}
// 7 dos ventanas en el mismo aparato
if(0){const p2=await A.b.newPage();await p2.setRequestInterception(true);p2.on('request',r=>/demo-sandbox/.test(r.url())?r.respond({contentType:'text/javascript',body:''}):r.continue());await p2.close();}
// 8 borrar una venta que no ha subido
await A.red(false);await vende(A,{precio:151});await e(A,()=>{const v=ventas.filter(v=>v.mostrador).slice(-1)[0];const b=document.createElement('button');b.dataset.delven=v.folio;document.querySelector('#tab-ven').append(b);b.click();b.remove()});const n8=vts().length;await A.red(true);await zz(6000);T('una venta borrada antes de subir no reaparece',vts().length===n8&&await e(A,()=>!colaVentas().length),0);
// 9 sin espacio
await A.red(false);await e(A,()=>{window.__si=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(/ventasPorSubir/.test(k))throw new DOMException('q','QuotaExceededError');return __si.call(this,k,v)}});await vende(A,{precio:161});T('sin espacio lo dice claro',(await e(A,()=>__av.slice(-1)[0])).includes('No cierres la app'),await e(A,()=>__av.slice(-2)));await e(A,()=>{Storage.prototype.setItem=__si});await A.red(true);await zz(7000);T('y sube al volver',vts().some(v=>v.lineas&&v.lineas[0].precio===161),0);
T('sin errores',!A.er.length&&!B.er.length,[A.er,B.er]);console.log(ok.length+' bien, '+mal.length+' mal');await A.b.close();await B.b.close();process.exit(0);
