/* Cancelar un pedido en la app de verdad contra la base: con y sin el SQL 123 (SIN=1), el dueño en el aparato y un vendedor con su propia cuenta.
   Correr como candado.mjs. PAG=index.html o taller.html. */
import {psql,DB} from '../pin-unico/negocios.mjs';
import * as A from './app.mjs';
const {T,zz,I,x,doc}=A,SIN=!!process.env.SIN,W=+(process.env.W||1366),H=+(process.env.H||900);
const L=v=>"'"+(typeof v==='string'?v:JSON.stringify(v)).replace(/'/g,"''")+"'";
const EQ=[{id:A.dI,nombre:'Dueña Demo',rol:'admin',activo:true,pin:'4826'},{id:A.vend,nombre:'Rosa Ventas',rol:'ventas',activo:true,pin:'1357'},{id:A.V2,nombre:'Beto Ventas',rol:'ventas',activo:true,pin:'4826'},{id:A.TAL,nombre:'Tomás Taller',rol:'produccion',activo:true,pin:'7788'}];
x(`update documentos set cuerpo=${L({equipo:EQ})} where cuenta_id='${I}' and coleccion='config' and doc_id='equipo';`);
psql(DB,['-f','sql/100-pin-unico.sql']);psql(DB,['-f','sql/120-permisos-por-puesto.sql']);if(!SIN)psql(DB,['-f','sql/123-cancelar-pedido.sql']);
/* tres pedidos con anticipo: uno sin empezar, uno en impresión y uno entregado */
const base=A.docs('cotizaciones').find(d=>!d.cuerpo.cot.op).cuerpo.cot,insumo=(doc('config','catalogo').cat.insumos||[])[0];
const hist=e=>[{estatus:'Pendiente',fecha:A.HOY,hora:'09:00'}].concat(e==='Pendiente'?[]:[{estatus:e,fecha:A.HOY,hora:'10:00'}]);
const pedido=(n,e,vend=A.vend)=>{const f='COT-CAN-'+n,op={folio:'OP-CAN-'+n,fecha:A.HOY,cotizacion:f,estatus:e,historial:hist(e),salidas:{arts:[{id:'tz',nom:'Taza blanca 11 oz',cant:5,variante:null}],ins:[]}};
  x(`insert into documentos(cuenta_id,coleccion,doc_id,cuerpo,fecha,total) values('${I}','cotizaciones','${f}',${L({cot:{...base,folio:f,cliente:'Cliente de Ejemplo',estado:'confirmada',_total:1000,op,vendedor:{id:vend,nombre:'Rosa Ventas'}},fecha:A.HOY,cliente:'Cliente de Ejemplo',total:1000})},'${A.HOY}',1000);
   insert into documentos(cuenta_id,coleccion,doc_id,cuerpo,fecha,total) values('${I}','ventas','${f}',${L({venta:{folio:f,fecha:A.HOY,cliente:'Cliente de Ejemplo',total:1000,costo:400,utilidad:600,recibido:600,estado:'anticipo',pago:'Efectivo',piezas:5,articulo:'Tazas',vendedor:{id:vend,nombre:'Rosa Ventas'},abonos:[{id:'a1',fecha:A.HOY,hora:'09:00',monto:600,pago:'Efectivo',nota:'Anticipo'}],nota:{folio:'NV-'+n,fecha:A.HOY}},fecha:A.HOY,total:1000})},'${A.HOY}',1000);`);return f;};
const P1=pedido(1,'Pendiente'),P2=pedido(2,'En impresión'),P3=pedido(3,'Entregada'),P4=pedido(4,'Pendiente'),P5=pedido(5,'Pendiente');
x(`update documentos set cuerpo=jsonb_set(cuerpo,'{cat,invMovs}',coalesce(cuerpo->'cat'->'invMovs','[]'::jsonb)||'[{"id":"m5","artId":"tz","delta":-5,"cantidad":5,"tipo":"Salida","nota":"Salida por pedido confirmado","req":{"folio":"OP-CAN-5"}}]'::jsonb) where cuenta_id='${I}' and doc_id='catalogo';`);
const c=f=>doc('cotizaciones',f).cot,v=f=>doc('ventas',f).venta,taza=()=>doc('config','catalogo').cat.articulos.find(a=>a.id==='tz').existencia;
const abre=async(quien,pin)=>{const Z=await A.entra(quien,{W,H,camara:true}),e=Z.e;
  if(pin){await Z.espera(()=>document.querySelector('.npk:not([hidden])')?.dataset.f==='pin');for(const k of pin)await e(k=>document.querySelector('.npk .tec [data-x="'+k+'"]').click(),k);await e(()=>document.querySelector('.npk [data-a=listo]')?.click());await zz(900);
    await e(()=>{const q=[...document.querySelectorAll('.npk [data-x]')].find(b=>/Dueña/.test(b.innerText));if(q)q.click();});await zz(900);await e(()=>{const b=[...document.querySelectorAll('.npk [data-a]')].find(b=>/Ahora no|Entrar a Nuvoor/.test(b.innerText));if(b)b.click();});}
  await Z.espera(()=>[...document.querySelectorAll('.npk')].every(n=>n.hidden)&&!document.body.classList.contains('sin-acceso')&&window.guardadas!==null);await zz(1500);await e(()=>NuvoorVista.abre({vista:'pedidos'}));await zz(1200);
  const f=()=>Z.p.frames().find(f=>/imprenta\/index/.test(f.url())),vw=(g,...a)=>f().evaluate(g,...a);
  const hoja=async(fo)=>{await vw(fo=>{IM.va('pedido',{f:fo,t:'resumen'});},fo);await zz(500);const hay=await vw(()=>{const b=document.querySelector('[data-a=ped-cancela]');if(!b)return 0;b.click();return 1;});await zz(500);return hay;};
  const manda=async(motivo,pin)=>{await vw((m,p)=>{const F=document.querySelector('[data-s=cancela]'),t=F.querySelector('textarea');t.value=m;t.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('[data-a=cn-d][data-x=no]')?.click();if(F.pin)F.pin.value=p;F.requestSubmit();},motivo,pin);await zz(2500);return vw(()=>{const x=document.querySelector('.cn-err');return x&&!x.hidden?x.textContent:'';});};
  return {Z,e,vw,hoja,manda};};

/* el dueño en el aparato del negocio */
let D=await abre(A.dI,'4826');const t0=taza();
T('entregado: no se ofrece cancelar',!await D.hoja(P3));
T('se ofrece cancelar',await D.hoja(P1));
let er=await D.manda('Se capturó mal','9999');T('PIN que no es de nadie',/no es correcto/.test(er)&&c(P1).estado==='confirmada',er);
er=await D.manda('Se capturó mal','7788');T('el PIN del taller no autoriza',/no puede autorizarlo/.test(er)&&c(P1).estado==='confirmada',er);
er=await D.manda('Se capturó mal','4826');T('PIN repetido con un vendedor: cuenta la dueña',c(P1).estado==='cancelada'&&c(P1).cancelado.autorizo==='Dueña Demo',[er,c(P1).cancelado]);
T('queda en la base con su folio y motivo',c(P1).op.folio==='OP-CAN-1'&&c(P1).cancelado.motivo==='Se capturó mal'&&c(P1).op.bitacora.some(b=>/Se canceló el pedido/.test(b.texto)),c(P1));
T('la venta: lo pagado se queda, sin deuda y sin costo',v(P1).recibido===600&&v(P1).total===600&&v(P1).costo===0&&v(P1).cancelada.totalAntes===1000&&v(P1).abonos.length===1,v(P1));
await A.hasta(()=>taza()===t0+5);T('el material regresa al inventario',taza()===t0+5,[t0,taza()]);
T('la pantalla dice cancelado',/Pedido cancelado/.test(await D.vw(()=>document.querySelector('#main').innerText)));
await D.hoja(P2);await D.manda('El cliente ya no lo quiso','4826');T('en impresión: se cancela, el material se queda como usado',c(P2).estado==='cancelada'&&c(P2).cancelado.usado===true&&v(P2).costo===400&&taza()===t0+5,[c(P2).cancelado,v(P2).costo,taza()]);
await D.vw(f=>{IM.va('pedido',{f,t:'bitacora'});},P1);await zz(400);T('se le puede agregar una nota',await D.vw(async f=>{const r=await NI.nota(f,'Se le avisó al cliente');return !r.error;},P1)&&c(P1).op.bitacora.some(b=>b.texto==='Se le avisó al cliente'));
const sig=await D.e(()=>folioOP());T('el folio no se reutiliza',!['OP-CAN-1','OP-CAN-2'].includes(sig),sig);
/* gerente: se marca en Equipo y su PIN ya autoriza */
const r=await D.e(async id=>{const u=equipo.find(u=>u.id===id);return NuvoorVista.eq.perm.guarda(id,{nombre:u.nombre,rol:u.rol,extra:[],cotiza:true,activo:true,gerente:true});},A.TAL);await zz(1500);
T('se marca gerente en Equipo',r.ok&&doc('config','equipo').equipo.find(u=>u.id===A.TAL).gerente===true,[r,doc('config','equipo').equipo.find(u=>u.id===A.TAL)]);
await D.hoja(P4);er=await D.manda('No hay material','7788');T('y su PIN ya autoriza',c(P4).estado==='cancelada'&&c(P4).cancelado.autorizo==='Tomás Taller',[er,c(P4).cancelado]);
if(!SIN){const m=await D.e(async f=>{const g=JSON.parse(JSON.stringify(guardadas.find(g=>g.folio===f)));g.estado='confirmada';delete g.cancelado;try{await DB.collection('cotizaciones').doc(f).set({cot:g});return 'pasó';}catch(e){return e.message;}},P1);T('nadie lo reabre por fuera, y el aviso se entiende',/cancelado/.test(m)&&c(P1).estado==='cancelada',m);
  const b=await D.e(async f=>{try{await DB.collection('cotizaciones').doc(f).delete();return 'pasó';}catch(e){return e.message;}},P5);T('ni borra un pedido con folio',!!doc('cotizaciones',P5),b);}
T('sin errores (dueña)',!D.Z.er?.length,D.Z.er);await D.Z.p.close();
/* un vendedor con su propia cuenta */
const V=await abre(A.vend);T('el vendedor también lo ve',await V.hoja(P5));er=await V.manda('No dejó su anticipo','1357');
if(SIN)T('sin el SQL 123 le dice que se hace en el aparato del negocio',/aparato del negocio/.test(er)&&c(P5).estado==='confirmada',er);
else{T('su propio PIN no basta',/no puede autorizarlo/.test(er)&&c(P5).estado==='confirmada',er);er=await V.manda('No dejó su anticipo','4826');T('con el PIN de la dueña sí, y queda quién lo pidió',c(P5).estado==='cancelada'&&c(P5).cancelado.por==='Rosa Ventas'&&c(P5).cancelado.autorizo==='Dueña Demo',[er,c(P5).cancelado]);}
if(!SIN){await A.hasta(()=>taza()===t0+15);T('y el material que canceló el vendedor regresa en la base',taza()===t0+15,[t0,taza()]);}
await V.Z.p.close();
console.log({bien:A.bien.length,mal:A.mal});process.exit(A.mal.length?1:0);
