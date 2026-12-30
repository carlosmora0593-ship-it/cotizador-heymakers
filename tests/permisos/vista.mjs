/* La vista nueva de Imprenta con cada puesto y su propio acceso, contra la base de prueba. SIN=1: antes del SQL 120. PARTE=1 ventas y administrador, PARTE=2 diseño y producción. PARTE=3 Hoy, caja, ventas y clientes. PARTE=4 mostrador, materiales, vales, equipo, catálogo, ajustes y ayuda. El PIN único va en candado.mjs. */
import {psql,DB} from '../pin-unico/negocios.mjs';
import * as A from './app.mjs';
const {T,zz,hasta,HOY,doc,docs,I}=A,SIN=!!process.env.SIN,PARTE=process.env.PARTE||'1';
if(!SIN){psql(DB,['-f','sql/120-permisos-por-puesto.sql']);psql(DB,['-f','sql/121-soporte-para-el-equipo.sql']);}
const cot=f=>doc('cotizaciones',f).cot,ven=f=>(doc('ventas',f)||{}).venta;
const F=A.q(`select doc_id f from documentos where cuenta_id='${I}' and coleccion='cotizaciones' and cuerpo->'cot'->>'estado'='confirmada' and jsonb_array_length(cuerpo->'cot'->'apps')>0 order by doc_id desc`)[0].f;
A.x(`update documentos set cuerpo=jsonb_set(jsonb_set(cuerpo,'{cot,op,estatus}','"Pendiente"'),'{cot,op,diseno}','null') where cuenta_id='${I}' and coleccion='cotizaciones' and doc_id='${F}';`);
/* abre la vista nueva como en la pestaña de siempre */
const vista=async z=>{await z.e(()=>{localStorage.removeItem('hm_vista');NuvoorVista.abre({vista:'pedidos'});});for(let i=0;i<120;i++){const f=z.p.frames().find(f=>/imprenta\/index/.test(f.url()));if(f&&await f.evaluate(()=>!!document.querySelector('#main')?.innerText).catch(()=>0)){z.f=f;break;}await zz(200);}
  await z.f.evaluate(()=>{window.__e=[];addEventListener('error',e=>__e.push(e.message));addEventListener('unhandledrejection',e=>__e.push('p '+(e.reason&&e.reason.message)));});return z;};
const paso=(z,k,...a)=>z.e(async(k,a)=>{const r=await NuvoorVista.pedido[k](...a);return {ok:!!r.ok,error:r.error||'',cambio:!!r.cambio};},k,a);
const ve=(z,f,t='resumen')=>z.f.evaluate(async(f,t)=>{IM.va('pedido',{f,t});await new Promise(r=>setTimeout(r,500));return {t:document.querySelector('#main').innerText,b:[...document.querySelectorAll('#main button')].filter(b=>b.offsetParent&&!b.disabled).map(b=>b.innerText.trim().replace(/\s+/g,' ')).filter(Boolean),tabs:[...document.querySelectorAll('.tabs .tab')].map(x=>x.innerText.trim())};},f,t);
const entra=async u=>vista(await A.entra(u,{W:390,H:844}));
let Z=[];
if(PARTE==='1'){
  const [V,ADM]=Z=await Promise.all([entra(A.vend),entra(A.dI)]);
  const C=await V.e(()=>guardadas.filter(g=>!g.op).map(g=>g.folio)),f=C[0],tot=cot(f)._total;
  const r=await paso(V,'confirma',f,{tipo:'anticipo',monto:100,forma:'Efectivo'});
  if(SIN){
    T('sin el SQL, confirmar en la vista nueva dice por qué y el pedido regresa a cotización',!r.ok&&/Ventas solo puede|administrador|permiso/i.test(r.error)&&!cot(f).op&&await V.e(f=>!guardadas.find(g=>g.folio===f).op,f),[r,cot(f).op]);
    T('y no se queda un cobro suelto por subir',(await V.e(()=>colaVentas().length))===0&&!ven(f),await V.e(()=>colaVentas()));
  }else{
    await hasta(()=>ven(f)&&(doc('caja',HOY)||{}).caja);
    T('Ventas confirma con anticipo desde la vista nueva',r.ok&&cot(f).estado==='confirmada'&&!!cot(f).op.folio&&ven(f)?.recibido===100,[r,ven(f)]);
    T('la venta queda a nombre de quien la cotizó, con su registro, y entra a la caja una vez',ven(f).vendedor.nombre===cot(f).vendedor.nombre&&ven(f).autorUid===A.vend&&doc('caja',HOY).caja.movs.filter(m=>m.folio===f).length===1,[ven(f).vendedor,doc('caja',HOY)]);
    const s=await ve(V,f);T('la lista de pedidos se abre con los entregados y los que cobró otro',await V.f.evaluate(async()=>{for(const g of parent.NuvoorVista.guardadas)if(g.op)for(const t of ['resumen','dinero','papeles']){IM.va('pedido',{f:g.folio,t});await new Promise(r=>setTimeout(r,60));if(!document.querySelector('#main').innerText.trim())return false;}return true;}).catch(e=>e.message)===true);T('ve su pedido con su saldo, sin utilidad ni costos',!/utilidad|costo/i.test(s.t)&&/falta|debe|saldo|resta/i.test(s.t),s.t.slice(0,500));
    const c=await paso(V,'cobra',f,Math.round((tot-100)*100)/100,'Transferencia');await hasta(()=>ven(f).estado==='pagado');
    T('cobra lo que falta una sola vez',c.ok&&ven(f).estado==='pagado'&&ven(f).abonos.length===2,[c,ven(f)]);
    const m=await paso(V,'cobra',f,10,'Efectivo');T('y no deja cobrar de más',!m.ok,m);
    /* el taller lo termina; Ventas avisa y entrega */
    A.x(`update documentos set cuerpo=jsonb_set(cuerpo,'{cot,op,estatus}','"Lista para entregar"'),actualizado=now() where cuenta_id='${I}' and coleccion='cotizaciones' and doc_id='${f}';`);
    const a=await paso(V,'avisado',f,'Llamada'),e=await paso(V,'entrega',f,'Ana Ríos','',[{id:'e1',ref:'x',nombre:'entrega.jpg',tipo:'image/jpeg',url:'/marca/n-64.png'}]);
    T('Ventas avisa y entrega',a.ok&&e.ok&&cot(f).op.estatus==='Entregada'&&cot(f).entregaReal.recibe==='Ana Ríos',[a,e,cot(f).op]);
    /* sin el SQL 123, un vendedor con su propia cuenta no cancela: se hace en el aparato del negocio (con él: cancelar.mjs) */
    const f2=C[1];await paso(V,'confirma',f2,{tipo:'credito'}).then(async r=>{const x=await paso(V,'cancela',f2,{motivo:'Prueba de ejemplo',pin:'0000'});T('confirma otro a crédito; cancelarlo pide el aparato del negocio y el folio se queda',r.ok&&!x.ok&&/aparato del negocio/.test(x.error)&&!!cot(f2).op,[r,x,cot(f2).op]);});
    const x=await paso(V,'estatus',F,'En impresión');T('Ventas no mueve el taller: dice por qué y se queda como estaba',!x.ok&&/Ventas solo puede/.test(x.error)&&cot(F).op.estatus==='Pendiente'&&await V.e(F=>guardadas.find(g=>g.folio===F).op.estatus,F)==='Pendiente',[x,cot(F).op.estatus]);
  }
  const g=await ADM.e(()=>guardadas.filter(g=>!g.op).map(g=>g.folio).pop());const y=await paso(ADM,'confirma',g,{tipo:'anticipo',monto:50,forma:'Efectivo'});await hasta(()=>ven(g));
  T('el administrador confirma como siempre',y.ok&&!!cot(g).op&&ven(g).recibido===50&&ven(g).utilidad!==undefined,[y,ven(g)]);
}else if(PARTE==='3'){
  const [V,D,P,ADM]=Z=await Promise.all([entra(A.vend),entra(A.DIS),entra(A.TAL),entra(A.dI)]);
  const pan=(z,v,q)=>z.f.evaluate(async(v,q)=>{IM.va(v,q||{});await new Promise(r=>setTimeout(r,500));return {v:IM.ui.vista,t:document.querySelector('#main').innerText,m:[...document.querySelectorAll('#navs [data-a=ir],#tabbar [data-a=ir]')].map(b=>b.dataset.x)}},v,q);
  for(const [n,z] of [['Diseño',D],['Producción',P]]){const r=await pan(z,'hoy');T(n+' abre Hoy sin ver dinero',r.v==='hoy'&&r.t.length>60&&!/\$\s?\d/.test(r.t)&&!r.m.includes('dinero')&&!r.m.includes('clientes'),r);const w=await z.f.evaluate(()=>{IM.ui.vista='dinero';IM.pinta();return IM.ui.vista});T(n+' no llega a Dinero',w!=='dinero',w);}
  const h=await pan(V,'hoy');T('Ventas abre Hoy con lo que cobró hoy y sin los totales del negocio',h.v==='hoy'&&/Cobrado hoy/.test(h.t)&&!/Vendido en|Por cobrar/.test(h.t)&&!h.m.includes('dinero'),h);
  await V.f.evaluate(()=>IM.A['mov-visto']&&IM.A['mov-visto']());await zz(500);
  const guarda=(z,d)=>z.e(async d=>{let c=d.id?clienteDe(d.id):nuevoCliente();Object.assign(c,d);if(!d.id)clientes.push(c);const r=await NuvoorVista.cliente.guarda(c);return {ok:!!r.ok,error:r.error||'',id:c.id}},d);
  if(!SIN){const g=await guarda(V,{nombre:'Taller Ejemplo',tel:'4430000001'});await hasta(()=>doc('clientes',g.id));T('Ventas guarda un cliente',g.ok&&doc('clientes',g.id).cliente.nombre==='Taller Ejemplo',g);
    const f=await pan(V,'clientes',{c:g.id});T('y ve su ficha sin lo que ha comprado',/Taller Ejemplo/i.test(f.t)&&!/Te ha comprado/.test(f.t)&&!/Autorizar/.test(f.t),f.t.slice(0,300));
    const x=await V.e(async()=>[(await NuvoorVista.ponMeta(2026,5,[])).error||'',(await NuvoorVista.quitaVenta('x')).error||'',(await NuvoorVista.cliente.autoriza('x')).error||'']);T('meta, quitar ventas y autorizar crédito son del administrador',x.every(e=>/administrador/.test(e)),x);}
  /* el administrador lleva la caja, la meta y el crédito */
  const C=(k,...a)=>ADM.e(async(k,a)=>{const r=await NuvoorVista.caja[k](...a);return {ok:!!r.ok,error:r.error||''}},k,a),caj=()=>(doc('caja',HOY)||{}).caja;
  const a=caj()&&(caj().abierta||caj().cierre)?{ok:true}:await C('abre',300);await hasta(()=>caj()&&caj().abierta);const s0=await ADM.e(()=>saldoCaja(cajaDe(hoyISO())));
  const g1=await C('mueve','salida','Cinta de ejemplo',50);await hasta(()=>caj().movs.some(m=>m.concepto==='Cinta de ejemplo'));T('abre la caja y anota un gasto, y queda en la base',a.ok&&g1.ok&&caj().movs.filter(m=>m.concepto==='Cinta de ejemplo').length===1,[a,g1,caj()]);
  const ci=await C('cierra',s0-50,'');await hasta(()=>caj().cierre);T('el corte cuadra y queda en la base',ci.ok&&Math.abs(caj().cierre.contado-caj().cierre.esperado)<.01,[ci,caj()?.cierre]);
  const no=await ADM.e(async()=>{const v=ventas.find(v=>saldoDe(v)>1);return v?(await NuvoorVista.pedido.cobra(v.folio,1,'Efectivo')):{error:'caja cerrada'}});T('con la caja cerrada no cobra',!!no.error&&/caja/i.test(no.error),no);
  const re=await C('reabre');await hasta(()=>caj().abierta&&!caj().cierre);T('la vuelve a abrir',re.ok&&caj().abierta,re);
  const y=+HOY.slice(0,4),me=await ADM.e(async y=>{const r=await NuvoorVista.ponMeta(y,120000,new Array(12).fill(10000));return {ok:!!r.ok,error:r.error||''}},y);T('la meta del año queda en la base',me.ok&&doc('metas',String(y)).total===120000,[me,doc('metas',String(y))]);
  const tb=await pan(ADM,'dinero',{t:'ventas',v:'tablero'});await zz(700);const t2=await pan(ADM,'dinero',{t:'ventas',v:'tablero'}),su=await ADM.e(y=>{const t=NuvoorVista.tablero(y);return {c:t.completo,n:t.nota,s:t.r.meses.filter(m=>m.k.startsWith(String(y))).reduce((s,m)=>s+m.total,0),l:ventas.filter(v=>v.fecha.startsWith(String(y))).reduce((s,v)=>s+v.total,0)}},y);
  T('el tablero abre con lo que dice la base',/Meta/.test(t2.t)&&(su.c?Math.abs(su.s-su.l)<.05:!!su.n),su);
  for(const q of [{t:'cobrar'},{t:'facturas'},{t:'ventas',v:'clientes'},{t:'ventas',v:'corte'},{t:'ventas',v:'analisis'},{t:'ventas',v:'anio'}]){const r=await pan(ADM,'dinero',q);if(r.v!=='dinero'||/undefined|NaN/.test(r.t))T('abre '+JSON.stringify(q),false,r.t.slice(0,300));}
}else if(PARTE==='4'){
  const [V,D,P,ADM]=Z=await Promise.all([entra(A.vend),entra(A.DIS),entra(A.TAL),entra(A.dI)]);
  const pan=(z,v,q)=>z.f.evaluate(async(v,q)=>{IM.va(v,q||{});await new Promise(r=>setTimeout(r,500));return {v:IM.ui.vista,t:document.querySelector('#main').innerText,m:[...document.querySelectorAll('#navs [data-a=ir]')].map(b=>b.dataset.x)}},v,q);
  const C=(z,g,k,...a)=>z.e(async(g,k,a)=>{const r=await NuvoorVista[g][k](...a);return r&&typeof r==='object'?{ok:!!r.ok,error:r.error||'',id:r.id||(r.v&&r.v.folio)||'',t:r.t||r.nota||''}:{ok:true}},g,k,a);
  const caT=()=>doc('config','catalogo').cat,pa=()=>doc('config','parametros').P;
  /* qué ve cada quien */
  for(const [n,z,no] of [['Ventas',V,['ajustes','catalogo','dinero']],['Diseño',D,['ajustes','catalogo','dinero','vender','clientes']],['Producción',P,['ajustes','catalogo','dinero','vender','clientes']]]){const r=await pan(z,'hoy');T(n+' no tiene en su menú lo del administrador',!r.m.some(x=>no.includes(x)),r.m);
    const y=await pan(z,'ayuda');const eq=await pan(z,'equipo');T(n+' en Equipo sólo checa: sin nómina ni sueldos',!/\$\s?\d/.test(eq.t)&&!/Nómina|Expedientes/.test(eq.t),eq.t.slice(0,300));T(n+' abre Ayuda',y.v==='ayuda'&&/soporte/i.test(y.t),y.t.slice(0,200));}
  /* mostrador */
  await V.e(()=>{mosTicket={lineas:[],clienteId:''}});await C(V,'mos','agrega','tz',2);const h0=caT().articulos.find(a=>a.id==='tz').existencia,mo=await C(V,'mos','cobra','Transferencia');await hasta(()=>ven(mo.id));
  if(SIN)T('sin el SQL, la venta de mostrador de Ventas no queda en la base',!ven(mo.id),mo);
  else{await hasta(()=>caT().articulos.find(a=>a.id==='tz').existencia===h0-2);T('Ventas vende en mostrador: queda la venta y bajan las piezas',mo.ok&&ven(mo.id).mostrador===true&&ven(mo.id).autorUid===A.vend&&caT().articulos.find(a=>a.id==='tz').existencia===h0-2,[mo,ven(mo.id),caT().articulos.find(a=>a.id==='tz')]);}
  /* material y vales, desde el taller */
  if(!SIN){
    const m=await pan(P,'materiales');T('Producción abre Materiales sin ver costos',m.v==='materiales'&&!/\$\s?\d/.test(m.t),m.t.slice(0,300));
    const pi=await P.e(async()=>{const L=NuvoorVista.inv.otros().slice(0,1).map(x=>({k:x.k,cant:3,pide:3}));const r=await NuvoorVista.inv.pide(L,'Se ocupa el lunes',false);return {ok:!!r.ok,error:r.error||'',L}});T('Producción pide material',pi.ok,pi);
    const va=await P.e(async()=>{const r=await NuvoorVista.val.pide('dinero',{tipo:NuvoorVista.val.tipos()[0].id||NuvoorVista.val.tipos()[0][0],para:'Cinta para el taller',monto:80});return {ok:!!r.ok,error:r.error||'',n:NuvoorVista.val.lista().length}});T('Producción pide un vale',va.ok,va);
  }
  /* catálogo, ajustes y equipo: sólo el administrador */
  for(const [n,z] of [['Ventas',V],['Producción',P]]){const r=await z.e(async()=>{const a=cat.articulos.find(a=>a.id==='tz'),x=await NuvoorVista.catalogo.guarda('tz',Object.assign({},a,{precio:1}),{});return {ok:!!x.ok,error:x.error||''}});T(n+' no cambia precios del catálogo',!r.ok&&caT().articulos.find(a=>a.id==='tz').precio===90,[r,caT().articulos.find(a=>a.id==='tz').precio]);
    await z.e(()=>{P.empresa.nombre='Otro nombre';NuvoorVista.ajustes.guarda()});await zz(1500);T(n+' no cambia los ajustes en la base',pa().empresa.nombre!=='Otro nombre',pa().empresa.nombre);}
  const g=await ADM.e(async()=>{const a=cat.articulos.find(a=>a.id==='tz'),x=await NuvoorVista.catalogo.guarda('tz',Object.assign({},a,{precio:95}),{});return {ok:!!x.ok,error:x.error||''}});await hasta(()=>caT().articulos.find(a=>a.id==='tz').precio===95);const tz=caT().articulos.find(a=>a.id==='tz');T('el administrador cambia un precio y no regresa las piezas que ya vendió Ventas',g.ok&&tz.precio===95&&(SIN||tz.existencia===h0-2),[g,tz]);
  await ADM.f.evaluate(async()=>{IM.va('ajustes',{t:'neg'});await new Promise(r=>setTimeout(r,300));const e=document.querySelector('[data-c=emp][data-k=eslogan]');e.value='Imprimimos tu idea';e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))});await hasta(()=>pa().empresa.eslogan==='Imprimimos tu idea');T('el administrador guarda Ajustes',pa().empresa.eslogan==='Imprimimos tu idea',pa().empresa);
  await C(ADM,'ajustes','ponMinutos',20);await hasta(()=>pa().bloqueoMin===20);T('y los minutos del bloqueo',pa().bloqueoMin===20,pa().bloqueoMin);
  for(const q of [['equipo',{t:'asistencia'}],['equipo',{t:'nomina'}],['equipo',{t:'gente'}],['catalogo',{t:'tec'}],['ajustes',{t:'fac'}],['ajustes',{t:'plan'}],['archivo',{}]]){const r=await pan(ADM,...q);if(r.v!==q[0]||/undefined|NaN/.test(r.t))T('abre '+JSON.stringify(q),false,r.t.slice(0,300));}
  /* soporte: cualquiera puede pedir ayuda */
  for(const [n,z] of [['Ventas',V],['Diseño',D],['Producción',P],['Administrador',ADM]]){const r=await C(z,'ayuda','manda',{donde:'Pedidos',texto:'Reporte de ejemplo de '+n,detenido:false});const hay=docs('soporte').some(d=>d.cuerpo.asunto==='Reporte de ejemplo de '+n);T(SIN&&z!==ADM?n+' sin el SQL 121: la vista dice que su reporte no salió':n+' manda su reporte',SIN&&z!==ADM?!r.ok&&!hay:r.ok&&hay,[r,hay]);}
}else{
  const [D,P,D2]=Z=await Promise.all([entra(A.DIS),entra(A.TAL),entra(A.DIS)]);
  const s=await ve(D,F,'diseno');T('Diseño ve el pedido sin precios',!/\$\s?\d/.test(s.t)&&s.tabs.includes('Diseño'),s.t.slice(0,400));
  const ap=await D.e(F=>appsDelPedido(guardadas.find(g=>g.folio===F)).map(a=>a.id),F);
  await D.e(async F=>{const g=guardadas.find(g=>g.folio===F);for(const a of appsDelPedido(g))a.art={id:'r'+a.id,url:'x',nombre:'arte.png',tipo:'image/png',version:1,ok:false};await guardaOrden(F);},F);
  const rv=[];for(const id of ap)rv.push(await paso(D,'revisado',F,id,true));
  const li=await paso(D,'libera',F);
  if(SIN){T('sin el SQL, liberar desde la vista nueva dice por qué y no lo da por hecho',!li.ok&&/Diseño solo puede/.test(li.error)&&!(cot(F).op.diseno||{}).liberado&&await D.e(F=>estadoDiseno(guardadas.find(g=>g.folio===F))!=='liberado',F),[rv,li]);}
  else{
    T('Diseño revisa y libera',rv.every(r=>r.ok)&&li.ok&&cot(F).op.diseno.liberado===HOY,[rv,li,cot(F).op.diseno]);
    const no=await paso(D,'estatus',F,'Entregada');T('Diseño no entrega ni mueve lo que es del taller',!no.ok&&cot(F).op.estatus!=='Entregada',[no,cot(F).op.estatus]);
    /* otro diseñador y el taller, con la app abierta desde antes */
    const n=await Promise.all([paso(D2,'nota',F,'Falta confirmar el tono'),paso(P,'estatus',F,'En impresión')]);
    T('dos puestos guardan a la vez y se quedan las dos cosas',n.every(r=>r.ok)&&cot(F).op.estatus==='En impresión'&&cot(F).op.bitacora.some(b=>b.texto==='Falta confirmar el tono')&&cot(F).op.diseno.liberado===HOY,[n,cot(F).op.estatus,cot(F).op.bitacora]);
  }
  const k=await paso(P,'revisa',F,1,true),t=await paso(P,'estatus',F,'En aplicación');
  T('Producción palomea y avanza el pedido',k.ok&&t.ok&&cot(F).checklist[1]===true&&cot(F).op.estatus==='En aplicación',[k,t,cot(F).op.estatus]);
  const w=await ve(P,F,'taller');T('Producción no ve dinero',!/\$\s?\d/.test(w.t),w.t.slice(0,300));
  const co=await paso(P,'entrega',F,'x','',[]);T('Producción no entrega',!co.ok,co);
  /* sin internet: no se pierde ni se da por hecho */
  await P.red(false);const off=await paso(P,'nota',F,'Nota sin internet');await P.red(true);
  T('sin internet dice que no se guardó y no lo da por hecho',!off.ok&&/internet/.test(off.error)&&!(cot(F).op.bitacora||[]).some(b=>b.texto==='Nota sin internet'),off);
}
for(const z of Z)z.e2=await z.f.evaluate(()=>__e);
T('sin errores de la app',!Z.some(z=>z.er.length||z.e2.length),Z.map(z=>[z.er,z.e2]));
const malos=[...new Set(A.pedidos.filter(p=>p.error&&!/PGRST202/.test(p.error.code)&&p.o.rpc!=='nuvoor_ventas_tablero').map(p=>[p.o.rpc||p.o.t,p.o.op||'',p.error.message.slice(0,90)].join(' ')))];
console.log('  rechazos de la base:',malos.join(' · ')||'ninguno');
await Promise.all(Z.map(z=>z.b.close()));A.fin();
