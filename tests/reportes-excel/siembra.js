/* Datos inventados para probar los reportes. Corre dentro de la página. */
(function(N){
let s=7; const az=n=>{s=(s*1103515245+12345)%2147483648;return Math.floor(s/65536)%n;};
const dias=n=>{const d=dmy(hoyISO());d.setDate(d.getDate()+n);return iso(d);};
const base=JSON.parse(JSON.stringify(guardadas.find(g=>g.estado==="confirmada")));
const clis=["Escuela Primaria Morelos","Café La Parroquia","Gimnasio Titán","Clínica Dental Sonríe","Constructora Valladolid","Panadería El Trigal","Colegio Bilingüe Las Américas de Morelia, Sección Secundaria","Ferretería Los Pinos","","Florería Bugambilia"];
const tr=["Playeras del equipo de atletismo, dos tintas frente y espalda","Lona de 3 × 2 m para fachada","Tazas sublimadas con logotipo","Tarjetas de presentación","Mandiles bordados","Etiquetas para bolsa de café de 250 g","Volantes media carta"];
for(let i=0;i<N;i++){
  const c=clis[az(clis.length)], f=dias(-(i*13)%430), fol="COT-"+f.replace(/-/g,"")+"-"+String(10+i), g=JSON.parse(JSON.stringify(base));
  const est=ESTATUS[az(ESTATUS.length)], docs=[];
  if(az(3)) docs.push({id:"d"+i,clase:"oc",nombre:"OC-"+(400+i)+".pdf",url:"about:blank"});
  if(!az(3)) docs.push({id:"f"+i,clase:"factura",nombre:"Factura A-"+(120+i)+".pdf",url:"about:blank"});
  if(!az(4)) docs.push({id:"o"+i,clase:"otro",nombre:"Croquis de instalación.jpg",url:"about:blank"});
  Object.assign(g,{folio:fol,fecha:f,cliente:c,ref:tr[az(tr.length)],desc:"Playera cuello redondo algodón — blanca",estado:i%5===4?"borrador":"confirmada",entrega:dias(-(i*13)%430+5+az(9)),entregaHora:["12:00","18:00","10:30"][az(3)],cantidad:10+az(90),tallas:[{talla:"M",color:"Negra",cant:5+az(9)},{talla:"G",color:"Blanca",cant:4+az(9)}],_total:Math.round((800+az(900000)/100)*100)/100,resp:["Luis Hernández","Marisol Torres",""][az(3)],notas:az(3)?"":"El cliente pasa por el pedido el viernes por la tarde; confirmar tono azul contra muestra física antes de imprimir."});
  if(g.apps&&g.apps[0]&&az(2)) g.apps[0].art={nombre:"diseño.pdf",url:"about:blank"};
  if(g.estado==="confirmada") g.op={folio:"OP-"+f.replace(/-/g,"")+"-"+String(10+i),fecha:f,cotizacion:fol,estatus:est,docs,historial:[{estatus:"Pendiente",fecha:f,hora:"09:15"},{estatus:est,fecha:f,hora:"12:40"}],bitacora:az(3)?[]:[{fecha:f,hora:"11:20",autor:"Marisol Torres",rol:"diseno",texto:"Falta el logotipo en curvas. Se pidió por correo."}],admin:{prioridad:["normal","alta","urgente"][az(3)],alerta:az(5)?"":"Cobrar antes de entregar",revisada:null}};
  else g.op=null;
  guardadas.push(g);
  if(g.estado==="confirmada"){ const t=g._total, rec=[t,Math.round(t/2*100)/100,0][az(3)];
    ventas.push({folio:fol,fecha:f,cliente:c,clienteId:(clientes[az(clientes.length)]||{}).id,articulo:g.desc,nota:i%2?{folio:"NV-"+String(100+i)}:undefined,piezas:g.cantidad,total:t,costo:Math.round(t*.58*100)/100,utilidad:Math.round(t*.42*100)/100,pago:["Efectivo","Transferencia","Tarjeta"][az(3)],estado:rec>=t?"pagado":rec?"anticipo":"crédito",recibido:rec,factura:{requiere:!!az(2),estado:az(2)?"facturada":""}}); }
}
/* textos que parecen fórmula y símbolos */
const k=guardadas.filter(g=>g.op).slice(-4);
if(k.length>3 && window.__raros){ k[0].cliente="=SUMA(1,1) Rótulos"; k[1].cliente="+52 Diseño & Arte <Sur>"; k[2].ref="-10% de descuento a \"mayoristas\""; k[3].cliente="@taller_ñandú"; k[3].ref="Línea 1\nLínea 2"; }
cat.proveedores=(cat.proveedores||[]).concat([{id:"pv1",nombre:"Textiles del Bajío",contacto:"Rosa Medina",tel:"4430000001",correo:"ventas@textiles.example",rfc:"XAXX010101000",credito:15,notas:"Playeras y polos"},{id:"pv2",nombre:"Tintas y Vinilos Centro",contacto:"",tel:"",correo:"",rfc:"",credito:0,notas:""}]);
cat.compras=(cat.compras||[]); const er=Object.keys(ESTADO_REQ);
for(let i=0;i<Math.min(N,18);i++){ const e=er[i%er.length], f=dias(-i*9);
  cat.compras.push({folio:"REQ-"+f.replace(/-/g,"")+"-"+String(i+1).padStart(2,"0"),fecha:f,provId:["pv1","pv2","no"][i%3],solicita:"Jorge Ramírez",estado:e,partidas:[{desc:"Playera algodón negra M",cant:50,recibido:e==="parcial"?30:e==="recibida"||e==="pagada"?50:0,costo:62.5,artId:"a1"},{desc:"Tinta cian 1 L",cant:2+i%3,recibido:e==="recibida"||e==="pagada"?2+i%3:0,costo:489.9,artId:null}],autoriza:["borrador","porAutorizar"].includes(e)?null:{quien:"Ana Martínez"},recibida:e==="recibida"||e==="pagada"?f+" 13:05":"",factura:e==="pagada"?{folio:"F-"+(80+i),total:3125+489.9*(2+i%3),pdf:{nombre:"f.pdf",url:"about:blank"},xml:null}:null,pagada:e==="pagada"?f+" 17:20":""}); }
cat.invMovs=(cat.invMovs||[]); for(let i=0;i<Math.min(N,30);i++) cat.invMovs.push({id:"m"+i,fecha:dias(-i)+" 1"+(i%9)+":20",articulo:cat.articulos[i%cat.articulos.length].nombre,tipo:i%2?"Salida":"Entrada",delta:i%2?-5:20,queda:40-i,nota:i%3?"Pedido de temporada":"",quien:"Jorge Ramírez",req:{folio:"REQ-"+i,archivo:i%2?{}:null}});
for(let i=1;i<Math.min(N,20);i++){ const f=dias(-i), v=500+az(400000)/100;
  const c={fecha:f,hora:"09:0"+(i%9),fondo:500,movs:[{tipo:"venta",hora:"11:15",concepto:"Anticipo de pedido",folio:"COT-"+i,monto:v},{tipo:"entrada",hora:"12:10",concepto:"Abono de cliente",monto:250},{tipo:"salida",hora:"16:45",concepto:"Compra de cinta y navajas",monto:180.5}],cierre:{hora:"19:0"+(i%9),contado:500+v+250-180.5-(i%4===0?20:0),nota:i%4===0?"Faltaron $20 de cambio":""}};
  cortes.push(c); cajas[f]=c; }
if(N){
equipo=[{id:"u1",nombre:"Ana Martínez",rol:"admin",activo:true},{id:"u2",nombre:"Luis Hernández",rol:"ventas",activo:true},{id:"u3",nombre:"Marisol Torres",rol:"diseno",activo:true},{id:"u4",nombre:"Jorge Ramírez",rol:"produccion",activo:true}]; usuarioId="u1";
[["u1","Dueña",0,"fijo"],["u2","Ventas",2800,"fijo"],["u3","Diseño",2600,"dias"],["u4","Producción",2400,"horas"]].forEach(x=>{const e=expDe(x[0]);e.puesto=x[1];e.sueldo={monto:x[2],periodo:"semana",modo:x[3]};e.jornada=8;if(x[2])e.retenciones=[{concepto:"IMSS",monto:85.35},{concepto:"Préstamo",monto:x[0]==="u4"?200:0}];expedientes[x[0]]=e;});
const R=rango("semana",hoyISO()); diasDelRango(R).filter(d=>d<=hoyISO()).forEach((d,i)=>["u2","u3","u4"].forEach((u,j)=>{ if(i===6)return; asistencias.push({id:"e"+i+u,uid:u,nombre:equipo.find(x=>x.id===u).nombre,fecha:d,hora:"0"+(8+j%2)+":"+(10+i),tipo:"entrada",foto:j?{url:"x"}:null,desde:{nombre:"Tablet del mostrador"}}); if(!(d===hoyISO()&&j===2)) asistencias.push({id:"s"+i+u,uid:u,nombre:equipo.find(x=>x.id===u).nombre,fecha:d,hora:(17+j)+":"+(20+i),tipo:"salida",foto:null}); }));
const R0=rango("semana",dias(-7)); nominas.push({folio:"NOM-01",ini:R0.ini,fin:R0.fin,etiqueta:etiquetaRango("semana",R0),renglones:renglonesDelPeriodo(R0),cerrada:R0.fin,pagada:R0.fin,cerroQuien:"Ana Martínez"});
nmBorradores[llaveNomina(R)]={u2:{percep:[{id:"p",concepto:"Comisión de ventas",monto:640.4}],deduc:[{id:"q",concepto:"IMSS",monto:85.35}]}};
clientes.forEach((c,i)=>{ if(i%2){Object.assign(c,{razon:c.nombre.toUpperCase()+" SA DE CV",rfc:"XAXX010101000",regimen:"601",uso:"G03",calle:"Av. Madero 12"+i,colonia:"Centro",ciudad:"Morelia",estado:"Michoacán",cp:"0580"+i,tel:"44300000"+i+i,mail:"compras"+i+"@cliente.example",docs:[{tipo:"Constancia de situación fiscal",nombre:"constancia.pdf",fecha:dias(-40),kb:182}]});} });
venPer="mes"; cat.articulos.forEach((a,i)=>{ if(i%4===0){a.minimo_inv=30;a.existencia=8+i;} });
}
if(N<0){ guardadas=[];ventas=[];cortes=[];cajas={};cat.compras=[];cat.proveedores=[];cat.invMovs=[];cat.articulos=[];clientes=[];asistencias=[];nominas=[]; }
aplicaRol(); if(typeof renderArchivo==="function") renderArchivo();
})
