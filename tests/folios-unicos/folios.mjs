// Correr: servir public/ en un puerto local y PTO=<puerto> node tests/folios-unicos/folios.mjs (necesita puppeteer-core y @sparticuz/chromium).
// Folios que no se repiten ni enciman: dos aparatos reales de la app contra una nube de mentira compartida.
import {abre,zz} from './rl.mjs';
const PTO=process.env.PTO||8767,ok=[],mal=[];const T=(n,c,x)=>{(c?ok:mal).push(n);console.log((c?'bien ':'MAL  ')+n+(c?'':' -> '+JSON.stringify(x)))};
const nube=new Map();let lento=0,falla='',ventasRol=0;
const base=async(op,col,id,cuerpo)=>{ if(lento)await zz(lento); if(falla&&col===falla&&op!=='get')return {error:'sin red'}; const k=col+'/'+id;
  if(op==='crea'){if(nube.has(k))return {existe:true};nube.set(k,{c:JSON.stringify(cuerpo),t:Date.now()});return {ok:true}}
  if(op==='set'&&ventasRol&&nube.has(k)&&col==='cotizaciones'){const v=JSON.parse(nube.get(k).c).cot||{},w=cuerpo.cot||{},x=o=>JSON.stringify([(o.op||{}).estatus,(o.op||{}).bitacora,(o.op||{}).admin]);if(x(v)!==x(w))return {error:'VENTAS_NO_TOCA_PRODUCCION'}}
  if(op==='set'){nube.set(k,{c:JSON.stringify(cuerpo),t:Date.now()});return {}} if(op==='get'){const d=nube.get(k);return {d:d?JSON.parse(d.c):null}} if(op==='delete'){nube.delete(k);return {}}
  if(op==='lista')return {l:[...nube].filter(([q])=>q.startsWith(col+'/')).sort((a,b)=>b[1].t-a[1].t).slice(0,cuerpo).map(x=>JSON.parse(x[1].c))}};
async function aparato(conCrea=true){const a=await abre(390,844,PTO,{t:4500});await a.p.exposeFunction('__nube',base);
  await a.p.evaluate(conCrea=>{ const ref=(col,id)=>({...(conCrea&&{crea:async c=>{const r=await __nube('crea',col,id,JSON.parse(JSON.stringify(c)));if(r.error)throw{message:r.error};return r}}),
      set:async c=>{const r=await __nube('set',col,id,JSON.parse(JSON.stringify(c)));if(r.error)throw{message:r.error}},get:async()=>{const r=await __nube('get',col,id);return {exists:!!r.d,error:null,data:()=>r.d||undefined}},delete:async()=>{await __nube('delete',col,id)}});
    const colec=col=>{let n=500;const o={doc:id=>ref(col,id),orderBy(){return o},limit(k){n=k;return o},get:async()=>({docs:(await __nube('lista',col,'',n)).l.map(x=>({data:()=>x})),error:null})};return o};
    DB={doc:p=>{const[c,...r]=p.split('/');return ref(c,r.join('_'))},collection:colec}; ASSETS=null; guardadas=[];ventas=[];cat.invMovs=[];P.folios.letras='';window.__exigeVigenciaNuvoor=null;if(typeof CFG_NUBE!=='undefined')CFG_NUBE=null;persist=()=>{};window.av=[];const t0=toast;toast=t=>{av.push(t);t0(t)};
    window.haz=async cli=>{cotizacionNueva(false);const a=cat.articulos.find(x=>!x.tallas&&!NuvoorVariantes.usa(x))||cat.articulos[0],t=cat.tecnicas[0];Object.assign(cot,{cliente:cli,articuloId:a.id,costoArt:a.costo,precioArt:a.precio,desc:a.nombre,cantidad:10,tallas:[{id:uid(),talla:'M',color:'Blanco',cant:10}],apps:[{id:uid(),ubic:'Frente',tecnicaId:t.id,tamanoId:cat.tamanos[0].id,ancho:20,alto:20,tintas:1,puntadas:5000,art:null}]});guardaItemActivo(cot);renderCot();document.querySelector('#c_cliente').value=cli;cot.cliente=cli;return cot.folio};
    window.confirmaYa=async()=>{cot.pago={tipo:'anticipo',monto:50,forma:'Efectivo',factura:null,fecha:hoyISO(),hora:horaAhora(),registrado:false};cot._pagoListo=true;document.querySelector('#btnConfirmar').click()};
  },conCrea);return a}
const cots=()=>[...nube].filter(([k])=>k.startsWith('cotizaciones/')).map(([k,v])=>({k:k.slice(13),...JSON.parse(v.c).cot}));const vts=()=>[...nube].filter(([k])=>k.startsWith('ventas/')).map(([k,v])=>JSON.parse(v.c).venta);
const A=await aparato(),B=await aparato();const e=(a,f,...x)=>a.p.evaluate(f,...x);
// 1 borrar una y seguir
for(const c of ['Uno','Dos','Tres']){await e(A,async c=>{await haz(c);await guardaCot()},c)}
await e(A,async()=>{const f=guardadas.find(g=>g.cliente==='Uno').folio;guardadas=guardadas.filter(g=>g.folio!==f);await DB.collection('cotizaciones').doc(f).delete()});
await e(A,async()=>{await haz('Cuatro');await guardaCot()});
T('borrar una y cotizar otra: la tercera sigue ahí',['Dos','Tres','Cuatro'].every(c=>cots().some(q=>q.cliente===c))&&cots().length===3,cots().map(q=>[q.k,q.cliente]));
// 2 editar una ya guardada no crea otra
await e(A,async()=>{document.querySelector('#c_cliente').value='Cuatro bis';await guardaCot()});T('editar una guardada la cambia, no la duplica',cots().length===3&&cots().some(q=>q.cliente==='Cuatro bis'),cots().map(q=>[q.k,q.cliente]));
// 3 B abrió antes y no conoce nada: mismo folio
await e(B,async()=>{await haz('Del otro aparato');cot.folio=cot.folio.replace(/\d+$/,'02');await guardaCot()});
T('otro aparato con el mismo folio no encima',cots().length===4&&['Dos','Tres','Cuatro bis','Del otro aparato'].every(c=>cots().some(q=>q.cliente===c)),cots().map(q=>[q.k,q.cliente]));
await zz(1400);T('avisa que cambió de folio',(await e(B,()=>av.join('|'))).includes('ya era de otra cotización'),await e(B,()=>av));
T('la pantalla trae el folio nuevo',await e(B,()=>guardadas.some(g=>g.folio===cot.folio&&g.nid===cot.nid)&&document.querySelector('#folioHint').textContent.includes(cot.folio)),0);
// 4 los dos a la vez
lento=60;let n0=cots().length;await Promise.all([A,B].map((a,i)=>e(a,async i=>{await haz('Junto '+i);cot.folio=foliosHoy();await guardaCot();function foliosHoy(){return folioPorFecha('COT',[]).replace(/\d+$/,'20')}},i)));
T('dos aparatos guardan a la vez: quedan las dos',cots().length===n0+2&&[0,1].every(i=>cots().filter(q=>q.cliente==='Junto '+i).length===1),cots().map(q=>[q.k,q.cliente]));
T('cada documento guarda su propio folio',cots().every(q=>q.k===q.folio),cots().map(q=>[q.k,q.folio]));
// 5 doble clic en guardar
n0=cots().length;await e(A,async()=>{await haz('Doble');await Promise.all([guardaCot(),guardaCot()])});T('doble toque en guardar: una sola',cots().length===n0+1,cots().map(q=>[q.k,q.cliente]));
// 6 confirmar sin haber guardado, con folio ya ocupado
await e(B,async()=>{await haz('Confirma directo');cot.folio=folioPorFecha('COT',[]).replace(/\d+$/,'02');});await e(B,()=>confirmaYa());await zz(3000);
{const q=cots().find(q=>q.cliente==='Confirma directo'),v=vts().find(v=>v.cliente==='Confirma directo');T('confirmar sin guardar: orden, venta y cotización con el mismo folio',!!(q&&q.op&&v&&v.folio===q.folio&&q.op.cotizacion===q.folio&&q.estado==='confirmada'&&q.pago.registrado),{q:q&&[q.k,q.op],v:v&&v.folio,av:await e(B,()=>av)});
 T('sin encimar a la que tenía ese folio',cots().some(q=>q.cliente==='Dos'),0);}
// 7 órdenes: A confirma sin conocer la de B
await e(A,async()=>{await haz('Orden A')});await e(A,()=>confirmaYa());await zz(3000);{const o=cots().filter(q=>q.op).map(q=>q.op.folio);T('las órdenes no repiten número',o.length>=2&&new Set(o).size===2,[o,await e(A,()=>av)]);}
// 7b vendedor con su propio acceso: la base no lo deja tocar el estatus de algo ya guardado, pero sí crear el pedido confirmado
ventasRol=1;await e(A,async()=>{await haz('Vendedor confirma')});await e(A,()=>confirmaYa());await zz(3000);{const q=cots().find(q=>q.cliente==='Vendedor confirma');T('un vendedor con su propio acceso confirma igual que hoy',!!(q&&q.op&&q.pago.registrado),[q&&q.estado,await e(A,()=>av.slice(-3))]);}ventasRol=0;
// 8 cobrar sin guardar
n0=cots().length;await e(B,async()=>{await haz('Cobra directo');cot.folio=folioPorFecha('COT',[]).replace(/\d+$/,'03');abrirCobro(cot);document.querySelector('#cb_ok').click()});await zz(2500);{const q=cots().find(q=>q.cliente==='Cobra directo'),v=vts().find(v=>v.cliente==='Cobra directo');T('cobrar sin guardar: venta y cotización ligadas, sin encimar',!!(q&&v&&q.folio===v.folio)&&cots().length===n0+1,{q:q&&q.k,v:v&&v.folio,av:await e(B,()=>av)});}
// 9 mostrador a la vez en dos cajas y con doble toque
const m=vts().length;await Promise.all([A,B].map((a,i)=>e(a,async i=>{const x=cat.articulos[i];mosTicket={lineas:[{id:uid(),artId:x.id,nombre:x.nombre,precio:100+i,cant:1,costo:10}],clienteId:''};mosForma='Transferencia';await Promise.all([cobraMostrador(false),cobraMostrador(false)])},i)));
{const L=vts().filter(v=>v.mostrador);T('dos cajas venden a la vez: quedan las dos ventas',vts().length===m+2&&new Set(L.map(v=>v.folio)).size===2&&L.reduce((s,v)=>s+v.piezas,0)===2,L.map(v=>[v.folio,v.total]));
 for(const a of [A,B])T('la caja anota el folio que quedó',await e(a,()=>{const c=cajaDe(hoyISO()).cobros||[],v=ventas.filter(v=>v.mostrador)[0];return c.filter(x=>x.folio===v.folio).length===1}),await e(a,()=>cajaDe(hoyISO()).cobros));}
// 10 sin internet
falla='cotizaciones';{const r=await e(A,async()=>{const f=await haz('Sin red');const r=await guardaCot();return [r,f===cot.folio,guardadas.some(g=>g.cliente==='Sin red'),(lsGet('borrador')||{}).cot?.cliente]});T('sin internet: no se guarda, avisa y conserva el borrador',r[0]===false&&r[1]&&!r[2]&&r[3]==='Sin red',r);falla='';const n=cots().length;await e(A,()=>guardaCot());T('al volver el internet se guarda una vez',cots().length===n+1,0);}
// 11 cotización vieja, sin seña
nube.set('cotizaciones/COT-20261101-01',{c:JSON.stringify({cot:{...cots()[0],nid:undefined,folio:'COT-20261101-01',cliente:'Vieja'},fecha:'2026-11-01',total:1}),t:1});
await e(A,async()=>{await recargaOrdenes();cot=JSON.parse(JSON.stringify(guardadas.find(g=>g.cliente==='Vieja')));normalizaItems(cot);renderCot();document.querySelector('#c_cliente').value='Vieja editada';await guardaCot()});T('lo guardado antes se abre y se guarda en su mismo folio',cots().filter(q=>q.folio==='COT-20261101-01').length===1&&cots().find(q=>q.folio==='COT-20261101-01').cliente==='Vieja editada',0);
// 12 recarga y la abierta chocaba
await e(A,async()=>{await haz('Abierta');cot.folio=folioPorFecha('COT',[]).replace(/\d+$/,'02');await recargaOrdenes()});T('al refrescar, la abierta suelta el folio ajeno',await e(A,()=>!guardadas.some(g=>g.folio===cot.folio)),0);
// 13 con letras y con cuenta.js viejo en caché
const C=await aparato(false);const n1=cots().length;await e(C,async()=>{P.folios.letras='IMP';await haz('Letras C');await guardaCot()});await e(A,async()=>{P.folios.letras='IMP';await haz('Letras A');await guardaCot()});{const L=cots().filter(q=>/^COT-IMP/.test(q.folio)).map(q=>[q.folio,q.cliente]);T('con letras tampoco se enciman',L.length===2&&new Set(L.map(x=>x[0])).size===2,L);}
for(const [n,a] of [['A',A],['B',B],['C',C]])T('sin errores en el aparato '+n,!a.er.length,a.er);
console.log(ok.length+' bien, '+mal.length+' mal');for(const a of [A,B,C])await a.b.close();
