/* Diseño, Producción, y las compras y vales de cada puesto, en la app contra la base de prueba. SIN=1: antes del SQL 120. */
import {psql,DB} from '../pin-unico/negocios.mjs';
import * as A from './app.mjs';
const {T,zz,hasta,HOY,doc,I}=A,SIN=!!process.env.SIN;
if(!SIN)psql(DB,['-f','sql/120-permisos-por-puesto.sql']);
const cat=()=>doc('config','catalogo').cat,F=A.q(`select doc_id f from documentos where cuenta_id='${I}' and coleccion='cotizaciones' and cuerpo->'cot'->>'estado'='confirmada' and jsonb_array_length(cuerpo->'cot'->'apps')>0 order by doc_id desc`)[0].f,cot=()=>doc('cotizaciones',F).cot;
A.x(`update documentos set cuerpo=jsonb_set(jsonb_set(cuerpo,'{cot,op,estatus}','"Pendiente"'),'{cot,op,diseno}','null') where cuenta_id='${I}' and coleccion='cotizaciones' and doc_id='${F}';
 update documentos set cuerpo=jsonb_set(cuerpo,'{cat}',(cuerpo->'cat')||'{"proveedores":[{"id":"pv1","nombre":"Telas del Centro","tel":"4430000000"}],"herramienta":[{"id":"h1","nombre":"Taladro","tipo":"presta","hay":1,"min":0,"costo":900,"uni":"pza"}],"vales":[],"compras":[{"folio":"REQ-A","fecha":"${HOY}","provId":"pv1","estado":"autorizada","partidas":[{"id":"p","artId":"tz","desc":"Taza","cant":10,"costo":20}],"bitacora":[],"autoriza":{"necesita":true,"estado":"autorizada","quien":"Dueña"}}],"solicitudes":[]}'::jsonb) where cuenta_id='${I}' and doc_id='catalogo';`);
const [D,P,V,ADM]=await Promise.all([A.entra(A.DIS),A.entra(A.TAL),A.entra(A.vend),A.entra(A.dI)]);
const av=z=>z.e(()=>__av.splice(0));
/* ---- diseño ---- */
T('Diseño entra con su nombre y sin precios',await D.e(()=>usuarioActual().nombre+rolActual()+veCostos())==='Dani Diseñodisenofalse',await D.e(()=>[usuarioActual(),veCostos()]));
const arte=await D.e(async f=>{const g=guardadas.find(g=>g.folio===f);for(const a of g.apps)a.art={id:'r'+a.id,url:'x',nombre:'arte.png',tipo:'image/png',version:1,ok:false};await guardaOrden(f);for(const a of g.apps)await marcaRevisado(f,a.id,true);window.NuvoorPliegoDis=null;await liberaDiseno(f);return estadoDiseno(guardadas.find(g=>g.folio===f));},F);
const a1=await av(D);
if(SIN)T('sin el SQL, liberar avisa y la pantalla no lo da por hecho',arte==='listo'&&!(cot().op.diseno||{}).liberado&&/Diseño solo puede/.test(a1.join()),[arte,a1]);
else{T('Diseño sube, revisa y libera',arte==='liberado'&&cot().op.diseno.liberado===HOY&&cot().apps.every(a=>a.art.ok),[arte,a1,cot().op.diseno]);
  await D.e(async f=>{const g=guardadas.find(g=>g.folio===f);g.op.pliego={v:1,buyCm:90,rects:[[1,2,3,4]]};await guardaOrden(f);},F);T('guarda el pliego en la orden',cot().op.pliego&&cot().op.pliego.buyCm===90,[cot().op.pliego,await av(D)]);}
/* ---- producción, con la app abierta desde antes de que Diseño guardara ---- */
await P.e(async f=>{const g=guardadas.find(g=>g.folio===f);g.op.estatus='En impresión';(g.op.historial=g.op.historial||[]).push({estatus:'En impresión',fecha:hoyISO(),hora:horaAhora()});g.checklist={2:true};await guardaOrden(f);await agregaNota(f,'Falta film');},F);
const c1=cot();T('Producción mueve el estatus aunque Diseño haya guardado después (antes la base lo rechazaba todo)',c1.op.estatus==='En impresión'&&c1.checklist[2]&&c1.op.bitacora.some(b=>b.texto==='Falta film')&&c1.apps.every(a=>a.art),[c1.op.estatus,await av(P)]);
if(!SIN)T('y lo de Diseño se queda',c1.op.diseno.liberado===HOY&&c1.op.pliego.buyCm===90,c1.op);
T('Ventas no puede cancelar lo que ya empezó',await V.e(async f=>{const al=await opAlDia(f,guardadas.find(g=>g.folio===f).op,{});return !!opEmpezada(al.op,al.checklist);},F));
/* ---- inventario del taller ---- */
const tz0=cat().articulos.find(a=>a.id==='tz').existencia;
await P.e(async()=>{await moverInventario('tz','entrada',6,'Llegó material',true,{folio:'R-1'});mueveInsumo('i2',-14,'Merma','');persist();});await zz(2200);
if(SIN)T('sin el SQL, el inventario del taller no se guarda',cat().articulos.find(a=>a.id==='tz').existencia===tz0);
else{T('Producción mueve existencias e insumos',cat().articulos.find(a=>a.id==='tz').existencia===tz0+6&&cat().insumos.find(i=>i.id==='i2').existencia===1900,[tz0,cat().articulos.find(a=>a.id==='tz').existencia,await av(P)]);
  await P.e(()=>{const a=cat.articulos.find(a=>a.id==='tz');a.costo=1;a.precio=1;persist();});await zz(1500);T('pero no costos ni precios',cat().articulos.find(a=>a.id==='tz').costo===22);
  /* vales */
  await D.e(async()=>{vaATab('val');valClase='caja';pintaFormVale();document.querySelector('#vlConcepto').value='Taxi';document.querySelector('#vlMonto').value=80;await levantaVale();});
  await P.e(async()=>{vaATab('val');valClase='herr';pintaFormVale();document.querySelector('#vlQue').value='h1';await levantaVale();});await hasta(()=>cat().vales.length===2);
  T('Diseño y Producción levantan vales y le llegan al administrador',cat().vales.length===2&&cat().vales.every(v=>v.estado==='pedido'),[cat().vales,await av(D),await av(P)]);
  await ADM.e(async()=>{await cfgNube().revisa(true);for(const v of valesPend())await entregaVale(v.id);});await hasta(()=>cat().vales.every(v=>v.estado==='entregado'));
  T('el administrador los entrega',cat().vales.every(v=>v.estado==='entregado')&&cat().herramienta[0].hay===0,[cat().vales.map(v=>v.estado),await av(ADM)]);
  await P.e(async()=>{await cfgNube().revisa(true);await devuelveVale(vales().find(v=>v.clase==='herr').id);});await zz(2000);
  T('Producción devuelve lo prestado al almacén',cat().herramienta[0].hay===1&&cat().vales.find(v=>v.clase==='herr').estado==='devuelto',[cat().herramienta,await av(P)]);
  /* requisiciones */
  await P.e(()=>{solicitudes().push({folio:folioSol(),fecha:hoyISO(),quien:'Tito Taller',rol:'produccion',partidas:[{id:'a',artId:'tz',desc:'Taza',cant:12}],estado:'pendiente',nota:'',urge:'urge',req:''});persist();});await zz(2000);
  await V.e(async()=>{await cfgNube().revisa(true);vaATab('com');solAReq(solicitudes()[0].folio);await new Promise(r=>setTimeout(r,200));document.querySelector('#reqGuardar').click();});await hasta(()=>cat().compras.length===2);
  const r=cat().compras.find(r=>r.folio!=='REQ-A');T('la solicitud del taller la convierte Ventas en requisición y espera autorización',!!r&&r.estado==='porAutorizar'&&cat().solicitudes[0].estado==='atendida'&&cat().solicitudes[0].req===r.folio,[r,cat().solicitudes,await av(V)]);
  const bot=await V.e(()=>{document.querySelectorAll('.modal').forEach(m=>m.hidden=true);renderCompras();const t=[...document.querySelectorAll('#t_compras [data-folio="REQ-A"]')].map(b=>b.dataset.racc).join();abreDetalleReq('REQ-A');return t+'|'+[...document.querySelectorAll('#modalReq [data-racc]')].map(b=>b.dataset.racc).join();});
  T('de una ya autorizada, a Ventas no se le enseña cancelar, recibir, pagar ni su factura',!/cancela|recibe|paga|guardaFac|sube|edita/.test(bot)&&/wa|copia/.test(bot)&&/comenta/.test(bot),bot);
  await V.e(async()=>{document.querySelector('#comTexto').value='Ya quedó de llegar mañana';await accionReq('comenta','REQ-A');});await zz(1800);T('pero sí la comenta',cat().compras.find(r=>r.folio==='REQ-A').comentarios.length===1,await av(V));
  await ADM.e(async f=>{await cfgNube().revisa(true);await accionReq('autoriza',f);},r.folio);await zz(2200);T('el administrador la autoriza como siempre',cat().compras.find(x=>x.folio===r.folio).estado==='autorizada',await av(ADM));
  /* el ajuste */
  await ADM.e(()=>{const s=document.querySelector('#p_vendedorVe');s.value='todas';s.dispatchEvent(new Event('change',{bubbles:true}));});await zz(1800);
  T('Ajustes → Equipo guarda qué ventas ve un vendedor',doc('config','parametros').P.vendedorVe==='todas',await av(ADM));
  T('Inventario, vales y compras quedan con el historial de quién lo hizo',cat().invMovs.slice(-1)[0].quien==='Tito Taller',cat().invMovs.slice(-1)[0]);
}
T('sin errores de la app',![D,P,V,ADM].some(z=>z.er.length),[D.er,P.er,V.er,ADM.er]);
const malos=A.pedidos.filter(p=>p.error&&!/PGRST202/.test(p.error.code)&&p.o.rpc!=='nuvoor_ventas_tablero').map(p=>[p.quien===A.DIS?'diseño':p.quien===A.TAL?'taller':p.quien===A.vend?'ventas':'admin',p.o.rpc||p.o.t,p.o.op||'',p.error.message.slice(0,80)].join(' '));
if(!SIN)T('la base no rechazó nada de lo que la app mandó',!malos.length,[...new Set(malos)]);else console.log('  rechazos sin el SQL:',[...new Set(malos)].join(' · '));
A.fin();
