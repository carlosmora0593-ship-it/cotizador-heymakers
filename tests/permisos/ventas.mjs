/* Un vendedor con su propio correo, en la app y contra la base de prueba. SIN=1: antes de correr el SQL 120. PARTE=1 mostrador, PARTE=2 pedidos. */
import {psql,DB} from '../pin-unico/negocios.mjs';
import * as A from './app.mjs';
const {T,zz,HOY,doc,docs,q,I}=A;
const sql=()=>psql(DB,['-f','sql/120-permisos-por-puesto.sql']);
if(!process.env.SIN)sql();
const vende=(z,o={})=>z.e(async o=>{const a=cat.articulos.find(x=>x.id==='tz');
  mosTicket={lineas:[{id:uid(),artId:a.id,nombre:a.nombre,precio:o.precio||100,cant:o.cant||1,costo:10}],clienteId:''};mosForma=o.forma||'Efectivo';const r=document.querySelector('#mp_recibe');if(r)r.value='';await cobraMostrador(false);const v=ventas.filter(v=>v.mostrador).slice(-1)[0];
  return {folio:v.folio,nid:v.nid,art:a.id,vigila:seVigila(a),hay:a.existencia,cola:colaVentas().length,vend:v.vendedor};},o);
const stock=id=>doc('config','catalogo').cat.articulos.find(a=>a.id===id).existencia;
const caja=()=>(doc('caja',HOY)||{}).caja||{},aviso=z=>z.e(()=>{pintaSinSubir();return document.querySelector('#tab-mos [data-sinsubir]').textContent;});
const listas=()=>docs('ventas').map(d=>d.cuerpo.venta);
const R=await A.entra(A.vend);
T('entra con su nombre, no como Administrador',await R.e(()=>usuarioActual().nombre+'|'+usuarioActual().rol)==='Rosa Ventas|ventas',await R.e(()=>equipo));
if(process.env.SIN){
  const s=await vende(R);await zz(1500);const inicial=stock(s.art);
  T('sin el SQL la venta no se pierde y dice por qué',s.cola===1&&listas().length===0&&/avísale al administrador/.test(await aviso(R)),[s,await aviso(R)]);
  await R.abre();T('sigue ahí al recargar, y no se enseña «Mis ventas» a medias',(await R.e(()=>colaVentas().length))===1&&await R.e(()=>{vaATab('mos');renderMostrador();return document.querySelector('#misVentas').hidden;}));
  /* confirmar un pedido guardado */
  const f=await R.e(async()=>{const g=guardadas.find(g=>!g.op);cot=JSON.parse(JSON.stringify(g));normalizaItems(cot);cot._pagoListo=true;cot.pago=null;window.__av=[];window.toastV=toast;toast=t=>{__av.push(t);};document.querySelector('#btnConfirmar').click();return g.folio;});await zz(4000);
  T('sin el SQL, confirmar avisa y el pedido regresa a borrador con su material',await R.e(()=>cot.estado==='borrador'&&!cot.op&&!guardadas.find(g=>g.folio===cot.folio).op)&&!doc('cotizaciones',f).cot.op,await R.e(()=>[cot.estado,cot.op,__av]));
  /* ahora sí se corre */
  sql();await R.e(()=>{window.__acceso120=window.__acceso120;});await R.abre();await R.espera(()=>!colaVentas().length);await zz(3500);
  T('con el permiso, la venta atorada sube una sola vez',listas().length===1&&listas()[0].nid===s.nid&&listas()[0].autorUid===A.vend,listas().map(v=>v.folio));
  T('su dinero llega a la caja una sola vez',(caja().cobros||[]).length===1&&(caja().movs||[]).length===1&&caja().movs[0].monto===116,caja());
  T('y su existencia baja una sola vez',!s.vigila||stock(s.art)===inicial-1,[s.vigila,inicial,stock(s.art)]);
  await R.abre();await zz(4000);T('volver a abrir no repite nada',listas().length===1&&(caja().cobros||[]).length===1&&(!s.vigila||stock(s.art)===inicial-1)&&(await aviso(R))==='',[listas().length,stock(s.art),await aviso(R)]);
  T('sin errores de la app',!R.er.length,R.er);A.fin();
}
let B;
if(process.env.PARTE!=='2'){
const s1=await vende(R),antes=s1.hay+1;await zz(3000);
T('su venta queda en la nube con su nombre',listas().length===1&&s1.cola===0&&listas()[0].vendedor.nombre==='Rosa Ventas',[s1,listas()]);
T('el dinero entra a la caja del día',(caja().movs||[]).length===1&&(caja().cobros||[]).length===1,caja());
T('la existencia baja en la nube',s1.vigila&&stock(s1.art)===antes-1,[s1,stock(s1.art)]);
/* otro vendedor al mismo tiempo */
B=await A.entra(A.V2);
T('el otro vendedor no ve esa venta, pero sabe que el folio ya se usó',await B.e(f=>!ventas.some(v=>v.folio===f&&!v.ajena)&&foliosOcupados.has(f),s1.folio),await B.e(()=>ventas));
const [a,b]=await Promise.all([vende(R,{precio:60}),vende(B,{precio:70,forma:'Tarjeta'})]);await zz(3500);
T('dos vendedores cobran a la vez: dos ventas, dos folios',listas().length===3&&new Set(listas().map(v=>v.folio)).size===3,listas().map(v=>[v.folio,v.total]));
T('las tres existencias bajaron y los cobros están en caja',stock(s1.art)===antes-3&&caja().cobros.length===3&&caja().movs.length===2,[stock(s1.art),antes,caja().cobros.length,caja().movs.length]);
await R.abre();await R.e(()=>{vaATab('mos');renderMostrador();});await zz(800);
const t=await R.e(()=>document.querySelector('#misVentas').innerText);
T('«Mis ventas de hoy» trae sólo las suyas',/2 ventas · \$185\.60/.test(t)&&!t.includes(b.folio),t);
T('no llegan costos, utilidad ni comisión a su aparato',!/costo"|utilidad"|comisionPct/.test(await R.e(()=>JSON.stringify(ventas.map(v=>Object.assign({},v,{}))))),0);
/* sin internet */
await R.red(false);const s2=await vende(R,{precio:33});T('sin internet cobra y avisa',s2.cola===1&&/No hay internet/.test(await aviso(R)),await aviso(R));await R.red(true);await R.espera(()=>{vaciaCola();return !colaVentas().length;});await zz(3500);
T('al volver sube sola: venta, caja y existencia',listas().length===4&&caja().cobros.length===4&&stock(s1.art)===antes-4,[listas().length,caja().cobros.length,stock(s1.art),antes]);
}
/* pedido: confirmar con anticipo, abonar otro vendedor, cancelar */
if(process.env.PARTE!=='1'){
if(!B)B=await A.entra(A.V2);
const C=await R.e(async()=>{const g=guardadas.find(g=>!g.op);cot=JSON.parse(JSON.stringify(g));normalizaItems(cot);const t=Math.round(calcDe(cot).total*100)/100;cot.pago={tipo:'anticipo',monto:100,forma:'Efectivo',fecha:hoyISO(),registrado:false};cot._pagoListo=true;if(!cot.cliente)cot.cliente='Ana';document.querySelector('#btnConfirmar').click();return {f:g.folio,t};});await zz(6000);
const p1=doc('cotizaciones',C.f).cot,v1=(doc('ventas',C.f)||{}).venta;
T('confirma un pedido guardado y su anticipo queda registrado',p1.estado==='confirmada'&&!!p1.op&&v1&&v1.recibido===100&&v1.total===C.t,[p1.estado,p1.op,v1,await R.e(()=>__av)]);
T('la nota de venta sale con folio de la nube',!!(v1&&v1.nota&&v1.nota.folio),v1&&v1.nota);
await B.abre();T('el otro vendedor ve cuánto falta de ese pedido, no el detalle',await B.e((f,t)=>{const v=ventas.find(v=>v.folio===f);return !!v&&v.ajena&&saldoDe(v)===Math.round((t-100)*100)/100&&!v.partidas;},C.f,C.t),await B.e(f=>ventas.find(v=>v.folio===f),C.f));
await B.e(async f=>{abreAbono(f);document.querySelector('#ab_monto').value=50;document.querySelector('#ab_pago').value='Efectivo';document.querySelector('#ab_ok').click();},C.f);await zz(3500);
const v2=doc('ventas',C.f).venta;T('le abona y se suma a lo que ya había',v2.recibido===150&&v2.abonos.length===2&&v2.costo===v1.costo,v2);
T('su lista no cuenta el pedido del otro',await B.e(f=>{renderMostrador();return !document.querySelector('#misVentas').innerText.includes(f);},C.f));
/* el taller avanza mientras el vendedor tiene la app abierta */
A.x(`update documentos set cuerpo=jsonb_set(jsonb_set(cuerpo,'{cot,op,estatus}','"Lista para entregar"'),'{cot,op,bitacora}','[{"id":"tt","texto":"quedó listo","rol":"produccion"}]') where cuenta_id='${I}' and doc_id='${C.f}' and coleccion='cotizaciones'`);
await R.e(async f=>{await notaAviso(f,'WhatsApp');},C.f);await zz(1500);
const p2=doc('cotizaciones',C.f).cot;T('avisa al cliente aunque el taller haya guardado después: se quedan las dos cosas',p2.op.estatus==='Lista para entregar'&&p2.op.bitacora.length===2&&!!p2.op.avisado&&await R.e(f=>guardadas.find(g=>g.folio===f).op.estatus,C.f)==='Lista para entregar',p2.op);
await R.e(async f=>{abreAbono(f);document.querySelector('#ab_ok').click();},C.f);await zz(3000);
await R.e(async f=>{document.querySelectorAll('.modal').forEach(m=>m.hidden=true);abreEntrega(f);entFotos=[{id:'e1',nombre:'foto.jpg',url:'x',tipoMime:'image/jpeg'}];document.querySelector('#enQuien').value='Luis';await cierraEntrega();},C.f);await zz(1500);
const p3=doc('cotizaciones',C.f).cot;T('liquida y entrega con evidencia',p3.op.estatus==='Entregada'&&p3.entregaReal.recibe==='Luis'&&doc('ventas',C.f).venta.estado==='pagado',[p3.op.estatus,doc('ventas',C.f).venta,await R.e(()=>__av.slice(-4))]);
const D=await R.e(async()=>{document.querySelectorAll('.modal').forEach(m=>m.hidden=true);const g=guardadas.find(g=>!g.op);cot=JSON.parse(JSON.stringify(g));normalizaItems(cot);cot.pago=null;cot._pagoListo=true;if(!cot.cliente)cot.cliente='Eva';window.__c0=JSON.stringify(cat.articulos.map(a=>a.existencia).concat(cat.insumos.map(i=>i.existencia)));document.querySelector('#btnConfirmar').click();return g.folio;});await zz(4500);
const conf=!!doc('cotizaciones',D).cot.op;await R.e(()=>{document.querySelectorAll('.modal').forEach(m=>m.hidden=true);document.querySelector('#btnConfirmar').click();});await zz(4500);
T('cancela un pedido sin empezar y el material regresa',conf&&!doc('cotizaciones',D).cot.op&&await R.e(()=>JSON.stringify(cat.articulos.map(a=>a.existencia).concat(cat.insumos.map(i=>i.existencia)))===__c0),[conf,doc('cotizaciones',D).cot.op,await R.e(()=>[__c0,JSON.stringify(cat.articulos.map(a=>a.existencia).concat(cat.insumos.map(i=>i.existencia))),__av.slice(-4)])]);
{const c=doc('config','catalogo').cat;T('en la nube también regresó',await R.e(x=>x===__c0,JSON.stringify(c.articulos.map(a=>a.existencia).concat(c.insumos.map(i=>i.existencia)))));}
/* la caja la cierra el administrador */
A.x(`update documentos set cuerpo=jsonb_set(cuerpo,'{caja,cierre}','{"id":"k1","hora":"20:00","contado":500,"esperado":500}') where cuenta_id='${I}' and coleccion='caja' and doc_id='${HOY}';`);
await R.e(()=>crRecargaCajas());await zz(1200);T('si el administrador cierra la caja, al vendedor se lo dice y no cobra',await R.e(()=>!crPuedeCobrar(hoyISO())));
}
T('sin errores de la app',!R.er.length&&!B.er.length,[R.er,B.er]);
const malos=A.pedidos.filter(p=>p.error&&!/PGRST202/.test(p.error.code)).map(p=>[p.o.rpc||p.o.t,p.o.op,p.error.message.slice(0,80)].join(' '));T('la base no rechazó nada de lo que la app mandó',!malos.length,[...new Set(malos)]);
A.fin();
