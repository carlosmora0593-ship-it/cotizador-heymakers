'use strict';

const $=id=>document.getElementById(id);
const pantalla=$('pantalla'), pie=$('pie'), dialogo=$('opciones');
const codigo=new URLSearchParams(location.search).get('c')||'';
const money=new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'});
let estado=null, vista='pin', mesaId='', categoria='', borradores=new Map(), cola=[], enviando=false;
let personas=1, mensaje='', error='', ocupado=false;

function el(tag,text='',clase=''){
  const node=document.createElement(tag);
  if(text)node.textContent=text;
  if(clase)node.className=clase;
  return node;
}
function boton(text,accion,clase=''){
  const b=el('button',text,clase);
  b.type='button';
  b.addEventListener('click',accion);
  return b;
}
function uid(){
  return 'mov-'+Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
}
function etiqueta(text,campo){
  const label=el('label',text);
  label.append(campo);
  return label;
}
function entrada(tipo,nombre,atributos={}){
  const campo=el('input');
  campo.type=tipo;
  campo.name=nombre;
  Object.assign(campo,atributos);
  return campo;
}
async function api(path,data){
  const control=new AbortController();
  const timer=setTimeout(()=>control.abort(),8500);
  try{
    const params={cache:'no-store',credentials:'same-origin',signal:control.signal};
    if(data)Object.assign(params,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
    const respuesta=await fetch('/m/api/'+path,params);
    const body=await respuesta.json();
    return {status:respuesta.status,body};
  }finally{clearTimeout(timer);}
}
const mesaActual=()=>estado?.mesas?.find(m=>m.id===mesaId);
const abierta=id=>estado?.abiertas?.find(c=>c.mesaId===id);
const carrito=()=>borradores.get(mesaId)||[];
const entradaCola=()=>estado?'nuvoor-comandas:'+estado.cuenta+':'+estado.persona:'';
function guarda(nueva){
  try{localStorage.setItem(entradaCola(),JSON.stringify(nueva));cola=nueva;return true;}
  catch(_){error='Falta espacio para guardar el pedido. Pide ayuda en la caja.';return false;}
}
function aviso(){ $('aviso').textContent=error||mensaje;$('aviso').classList.toggle('error',!!error); }
function ir(paso){
  vista=paso;
  error='';
  muestra();
  window.scrollTo(0,0);
}
function muestra(){
  pantalla.replaceChildren();
  pie.replaceChildren();
  pie.hidden=true;
  $('volver').hidden=vista==='pin'||vista==='mesas';
  if(vista==='pin')pintaPin();
  else if(vista==='mesas')pintaMesas();
  else if(vista==='menu')pintaMenu();
  else pintaPedido();
  aviso();
}
function accionFinal(texto,accion,primary=true){
  pie.hidden=false;
  pie.append(boton(texto,accion,primary?'primario':''));
}
function pintaPin(){
  $('titulo').textContent='Comanda';
  pantalla.append(el('p','Si el teléfono pregunta, elige mantenerte conectado a esta red aunque no tenga internet.','nota redLocal'));
  pantalla.append(el('p','En Android, si no carga, apaga un momento los datos móviles.','nota'));
  const form=el('form','','tarjeta');
  form.append(el('h2','Escribe tu PIN'),el('p','Usa el mismo PIN de la puerta. Sólo entran meseros y gerentes.'));
  const pin=entrada('password','pin',{id:'pin',inputMode:'numeric',minLength:4,maxLength:12,pattern:'[0-9]{4,12}',required:true,autocomplete:'off'});
  const entrar=el('button','Entrar','primario');
  entrar.type='submit';
  entrar.disabled=ocupado;
  form.append(etiqueta('PIN',pin),entrar);
  form.addEventListener('submit',async ev=>{
    ev.preventDefault();
    if(ocupado)return;
    ocupado=true;
    entrar.disabled=true;
    error='';
    const clave=pin.value;
    pin.value='';
    try{
      const res=await api('entrar',{codigo,pin:clave});
      if(res.status===200){
        history.replaceState(null,'','/m');
        await cargar(true);
      }else error=({
        403:'PIN incorrecto o perfil sin acceso.',
        410:'Pide un código nuevo en caja y vuelve a escanear el QR 2.',
        429:'Espera 5 minutos antes de volver a intentar.',
        503:'La caja todavía no puede revisar el PIN. Intenta otra vez.'
      })[res.status]||'No se pudo entrar. Revisa la conexión con la caja.';
    }catch(_){error='La caja no respondió. Mantente conectado a su Wi-Fi y vuelve a intentar.';}
    finally{ocupado=false;entrar.disabled=false;aviso();}
  });
  pantalla.append(form);
}
function pintaMesas(){
  $('titulo').textContent='Mesas · '+estado.nombre;
  const grid=el('div','','mesas');
  for(const m of estado.mesas){
    const cuenta=abierta(m.id);
    const ocupada=estado.ocupadas?.includes(m.id);
    const b=boton('',()=>{
      mesaId=m.id;
      personas=cuenta?.personas||1;
      categoria=estado.menu.cats.find(c=>estado.menu.plats.some(p=>p.catId===c.id&&p.activo!==false))?.id||'';
      ir('menu');
    },'mesa'+(cuenta?' mia':''));
    b.append(el('strong',m.nombre),el('small',ocupada?'Ocupada':cuenta?'Tu mesa · '+money.format(cuenta.total||0):'Libre'));
    b.disabled=ocupada;
    grid.append(b);
  }
  pantalla.append(grid);
  if(!estado.mesas.length)pantalla.append(el('p','La caja todavía está cargando las mesas.','nota'));
  pantalla.append(el('p','Cobra o cancela desde la caja.','nota'));
}
function pintaMenu(){
  $('titulo').textContent=mesaActual()?.nombre||'Platillos';
  const cats=el('div','','acciones'), plats=el('div','','platos');
  for(const c of estado.menu.cats){
    const b=boton(c.nombre,()=>{categoria=c.id;muestra();});
    b.setAttribute('aria-pressed',String(c.id===categoria));
    cats.append(b);
  }
  for(const p of estado.menu.plats.filter(p=>p.catId===categoria&&p.activo!==false)){
    const b=boton('',()=>opciones(p),'plato');
    const descripcion=el('span',p.nombre);
    descripcion.append(el('small',p.agotado?'Agotado':p.mods?.length?'Con opciones':'Sin opciones'));
    b.append(descripcion,el('span',money.format(p.precio)+(p.unidadVenta==='kg'?' / kg':'')));
    b.disabled=!!p.agotado;
    plats.append(b);
  }
  pantalla.append(cats,plats);
  if(!plats.children.length)pantalla.append(el('p','No hay platillos disponibles en esta categoría.','nota'));
  if(carrito().length||cola.some(p=>p.mesa===mesaId))accionFinal('Ver pedido',()=>ir('pedido'));
}
function opciones(p){
  dialogo.replaceChildren();
  const head=el('header'), name=el('h2',p.nombre);
  name.id='nombrePlatillo';
  head.append(name,boton('Cerrar',()=>dialogo.close()));
  const form=el('form'), grupos=[];
  for(const g of estado.menu.grupos.filter(g=>p.mods?.includes(g.id))){
    const min=Number(g.min)||0,max=Number(g.max??99),campo=el('fieldset');
    const opciones=[];
    campo.append(el('legend',g.nombre),el('small',min?'Obligatorio · elige '+min+(max>min?' a '+max:''):'Opcional · hasta '+max));
    for(const o of g.ops.filter(o=>o.activo!==false&&String(o.nombre||'').trim())){
      const check=entrada(min===1&&max===1?'radio':'checkbox',g.id,{value:o.id});
      const fila=el('label');
      fila.append(check,el('span',o.nombre+(o.extra?' '+money.format(o.extra):'')));
      campo.append(fila);
      opciones.push({check,opcion:o});
    }
    form.append(campo);
    grupos.push({id:g.id,min,max,opciones});
  }
  const kg=p.unidadVenta==='kg';
  const cant=entrada('number','cantidad',{required:true,inputMode:kg?'decimal':'numeric',min:kg?'0.001':'1',max:'999',step:kg?'0.001':'1',value:kg?'1.000':'1'});
  const comensal=entrada('number','comensal',{required:true,inputMode:'numeric',min:'0',max:String(abierta(mesaId)?.personas||Math.max(1,mesaActual()?.lugares||4)),step:'1',value:'1'});
  const doble=el('div','','campoDoble');
  doble.append(etiqueta(kg?'Kilos':'Cantidad',cant),etiqueta('Comensal (0 para compartir)',comensal));
  const nota=entrada('text','nota',{maxLength:200,placeholder:'Ej. sin cebolla'});
  const agregar=el('button','Agregar','primario');
  agregar.type='submit';
  const seleccion=()=>grupos.map(g=>({...g,seleccion:g.opciones.filter(o=>o.check.checked)}));
  const total=mods=>(Number(p.precio)+mods.flatMap(g=>g.seleccion).reduce((sum,o)=>sum+(Number(o.opcion.extra)||0),0))*Number(cant.value);
  const valida=()=>{
    const mods=seleccion();
    agregar.disabled=mods.some(g=>g.seleccion.length<g.min||g.seleccion.length>g.max);
    agregar.textContent='Agregar · '+money.format(total(mods)||0);
  };
  form.addEventListener('input',valida);
  form.addEventListener('submit',e=>{
    e.preventDefault();
    const mods=seleccion();
    if(agregar.disabled||!form.reportValidity())return;
    personas=Math.max(personas,Number(comensal.value));
    const line={id:uid(),platId:p.id,nombre:p.nombre,cant:Number(cant.value),nota:nota.value,
      comensal:Number(comensal.value),mods:mods.flatMap(g=>g.seleccion.map(o=>[g.id,o.opcion.id])),
      detalle:mods.flatMap(g=>g.seleccion.map(o=>o.opcion.nombre)).join(' · '),total:total(mods)};
    borradores.set(mesaId,[...carrito(),line]);
    dialogo.close();
    muestra();
  });
  form.append(doble,etiqueta('Nota para cocina',nota),agregar);
  dialogo.append(head,form);
  valida();
  dialogo.showModal();
}
function pintaPedido(){
  $('titulo').textContent='Pedido · '+(mesaActual()?.nombre||'Mesa');
  const pendientes=cola.filter(p=>p.mesa===mesaId);
  const list=el('div','','lista');
  list.append(el('h2','Pedido para cocina'));
  for(const lote of [{lineas:carrito()},...pendientes]){
    for(const l of lote.lineas){
      const row=el('div','','linea'), nombre=el('span',l.cant+' × '+l.nombre);
      if(l.detalle||l.nota)nombre.append(el('small',[l.detalle,l.nota].filter(Boolean).join(' · ')));
      const estadoTexto=lote.guardado?'En la caja ✓':lote.error?'Revisar en caja':lote.id?'Enviando…':money.format(l.total);
      row.append(nombre,el('span',estadoTexto,lote.error?'estado error':lote.id?'estado'+(lote.guardado?'':' espera'):''));
      list.append(row);
    }
  }
  if(!carrito().length&&!pendientes.length)list.append(el('p','Todavía no hay platillos.'));
  pantalla.append(list,el('p','Cobra o cancela desde la caja.','nota'));
  if(carrito().length)accionFinal('Enviar a cocina',envia);
  else accionFinal('Agregar más',()=>ir('menu'),false);
}
function envia(){
  if(!carrito().length)return;
  const prev=cola.find(p=>p.mesa===mesaId&&!p.error&&!p.guardado);
  const cuenta=abierta(mesaId);
  const pedido={id:uid(),mesa:mesaId,comanda:cuenta?.id||prev?.comanda||uid(),personas:cuenta?.personas||personas,lineas:carrito()};
  if(guarda([...cola.filter(p=>!p.guardado).concat(cola.filter(p=>p.guardado).slice(-20)),pedido])){
    borradores.delete(mesaId);
    mensaje='';
    muestra();
    reintenta();
  }else aviso();
}
async function cargar(entrada=false){
  const res=await api('estado');
  if(res.status===401){
    if(vista!=='pin'){estado=null;ir('pin');error='La sesión cerró. Escanea un QR 2 nuevo en caja.';aviso();}
    return;
  }
  if(res.status!==200)throw Error('La caja todavía no respondió.');
  estado={mesas:[],menu:{cats:[],grupos:[],plats:[]},...res.body};
  const inicio=entrada||vista==='pin';
  if(inicio){
    try{cola=JSON.parse(localStorage.getItem(entradaCola())||'[]');if(!Array.isArray(cola))cola=[];}catch(_){cola=[];}
  }
  const vigentes=cola.filter(p=>!p.guardado||abierta(p.mesa));
  if(vigentes.length!==cola.length)guarda(vigentes);
  if(inicio){
    ir('mesas');
    reintenta();
  }else if(vista==='mesas')muestra();
}
async function reintenta(){
  if(!estado||enviando)return;
  const pedido=cola.find(p=>!p.guardado&&!p.error);
  if(!pedido)return;
  enviando=true;
  try{
    const res=await api('pedido',{...pedido,lineas:pedido.lineas.map(({id,platId,cant,mods,nota,comensal})=>({id,platId,cant,mods,nota,comensal}))});
    if(res.status===200&&res.body.guardado){
      guarda(cola.map(p=>p.id===pedido.id?{...p,guardado:true}:p));
      mensaje='Pedido recibido en la caja.';
      error='';
      cargar().catch(()=>{});
    }else if(res.status===401){
      estado=null;
      ir('pin');
      error='La sesión cerró. Escanea un QR 2 nuevo en caja. Tu pedido sigue guardado en este teléfono.';
    }else if(res.status===422){
      error=res.body.mensaje||'La caja pidió revisar este pedido.';
      guarda(cola.map(p=>p.id===pedido.id?{...p,error:true}:p));
    }else mensaje='Esperando a la caja. El teléfono volverá a intentar.';
  }catch(_){mensaje='Esperando a la caja. El teléfono volverá a intentar.';}
  finally{enviando=false;if(vista==='pedido')muestra();else aviso();}
}
$('volver').addEventListener('click',()=>ir(vista==='pedido'?'menu':'mesas'));
window.addEventListener('online',reintenta);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)reintenta();});
setInterval(()=>{if(estado){reintenta();if(vista==='mesas')cargar().catch(()=>{});}},12000);
muestra();
cargar(true).catch(()=>{mensaje='Conéctate al Wi-Fi de la caja para abrir la comanda.';aviso();});
