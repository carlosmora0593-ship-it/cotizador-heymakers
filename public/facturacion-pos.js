/* Facturación CFDI (modo pruebas o real, según el negocio) dentro de los formularios existentes. Sin llaves PAC,
   certificados, correos automáticos ni navegación a una sección nueva. */
(()=>{'use strict';
 const cajas=new WeakMap();
 async function pedir(getContext,accion,extra={}){
  const c=getContext();if(!c?.cliente||!c.cuenta)throw Error('Conecta la cuenta de este negocio para facturar');
  const {data,error}=await c.cliente.auth.getSession();if(error||!data?.session)throw Error('Vuelve a iniciar sesión para consultar la facturación');
  if(getContext()?.cuenta!==c.cuenta)throw Error('La cuenta cambió. Vuelve a abrir la venta');
  const url=String(window.CONFIG?.SUPABASE_URL||'').replace(/\/+$/,'');
  const r=await fetch(url+'/functions/v1/facturacion-ventas',{method:'POST',headers:{Authorization:'Bearer '+data.session.access_token,apikey:CONFIG.SUPABASE_ANON_KEY,'Content-Type':'application/json'},body:JSON.stringify({accion,cuenta:c.cuenta,sistema:c.sistema,documento:c.documento||'',...extra}),signal:AbortSignal.timeout(90000)});
  if(getContext()?.cuenta!==c.cuenta)throw Error('La cuenta cambió. Vuelve a abrir la venta');
  const d=await r.json().catch(()=>({}));if(!r.ok){const e=Error(d.error||'No se pudo consultar la facturación');e.codigo=d.codigo||'';throw e;}return d;
 }
 /* Timbres: el plan trae 30 (Maker) o 200 (Pro) al mes, más 30 por sucursal del complemento, y la
    base los cuenta antes de timbrar. Cuando se acaban se ofrecen los
    paquetes que el Lab tenga dados de alta; el precio lo pone el servidor. */
 async function ofrecerTimbres(box,context){
  let zona=box.root.querySelector('[data-fiscal-timbres]');
  if(!zona){zona=document.createElement('div');zona.dataset.fiscalTimbres='1';zona.style.cssText='display:flex;gap:8px;flex-wrap:wrap;margin-top:10px';box.root.append(zona);}
  zona.textContent='';
  let paquetes=[];
  try{const r=await context.cliente.rpc('timbres_estado',{p_cuenta:context.cuenta});if(!r.error&&Array.isArray(r.data?.paquetes))paquetes=r.data.paquetes;}catch(_){}
  if(!paquetes.length){const p=document.createElement('p');p.className='note';p.textContent='Pídele a Nuvoor un paquete de timbres para seguir facturando.';zona.append(p);return;}
  const classes=box.options.classes||{primary:'btn primary',secondary:'btn'};
  for(const pq of paquetes){
   const b=document.createElement('button');b.type='button';b.className=classes.secondary;
   b.textContent='Comprar '+Number(pq.cantidad)+' timbres · $'+(Number((pq.iva_aparte?pq.base_centavos:pq.precio_centavos)||0)/100).toLocaleString('es-MX')+(pq.iva_aparte?' + IVA ($'+(Number(pq.precio_centavos||0)/100).toLocaleString('es-MX',{minimumFractionDigits:2})+')':'');
   b.addEventListener('click',async()=>{b.disabled=true;try{
     const {data}=await context.cliente.auth.getSession();if(!data?.session)throw Error('Vuelve a iniciar sesión');
     const url=String(window.CONFIG?.SUPABASE_URL||'').replace(/\/+$/,'');
     const r=await fetch(url+'/functions/v1/crear-pago',{method:'POST',headers:{Authorization:'Bearer '+data.session.access_token,apikey:CONFIG.SUPABASE_ANON_KEY,'Content-Type':'application/json'},body:JSON.stringify({tipo:'timbres',paquete:pq.clave,forma:'tarjeta',producto:context.sistema,cuenta_id:context.cuenta,app:new URLSearchParams(location.search).get('app')||''})});
     const d=await r.json().catch(()=>({}));if(!r.ok||!d.url)throw Error(d.error||'No se pudo preparar el pago');location.assign(d.url);
    }catch(e){box.state.textContent=e.message;b.disabled=false;}});
   zona.append(b);
  }
 }
 // Cuentas gratis (curso o prueba): no incluyen facturas. Las facturas vienen con la suscripción pagada (SQL 69).
 // Si la base todavía no tiene el SQL 69 o la consulta falla, se deja pasar: el bloqueo real lo hace la base al timbrar.
 async function permiso(getContext){
  try{const c=getContext();if(!c?.cliente?.rpc||!c.cuenta)return {permitido:true};
   const {data,error}=await c.cliente.rpc('nuvoor_facturas_permitidas',{p_cuenta:c.cuenta});
   return error||!data||typeof data!=='object'?{permitido:true}:data;}catch(_){return {permitido:true};}
 }
 function enlaceSuscripcion(p,c){
  const producto=c&&c.sistema==='restaurant'?'restaurant':c&&c.sistema==='tiendita'?'tiendita':c&&c.sistema==='taller'?'taller':p.producto||'taller';
  const raiz=/\/(restaurante|tiendita)\//.test(location.pathname)?'../':'';
  return raiz+'acceso.html?planes=1&producto='+encodeURIComponent(producto)+(c&&c.cuenta?'&cuenta='+encodeURIComponent(c.cuenta):'');
 }
 function avisoSinFacturas(p,c,classes){
  const d=document.createElement('div');d.className='nvSinFacturas';d.dataset.sinFacturas='1';d.setAttribute('role','status');
  d.style.cssText='border:1px solid #f0d08a;background:#fbefd7;color:#5b3d06;border-radius:12px;padding:12px 14px;margin:6px 0;line-height:1.5';
  const t=document.createElement('b');t.style.display='block';t.textContent=p.titulo||'Tu cuenta gratis no incluye facturas';
  const m=document.createElement('p');m.style.margin='4px 0 10px';m.textContent=p.mensaje||'Para facturar, activa tu suscripción. Las facturas vienen incluidas con el pago.';
  const a=document.createElement('a');a.className=(classes&&classes.primary)||'btn primary';a.href=enlaceSuscripcion(p,c);a.textContent='Activar mi suscripción';a.style.display='inline-block';a.style.textDecoration='none';
  d.append(t,m,a);return d;
 }
 function boton(texto,action,primary,classes){const b=document.createElement('button');b.type='button';b.className=primary?classes.primary:classes.secondary;b.textContent=texto;b.dataset.fiscalAccion=action;return b;}
 function montar(host,options){
  if(!host)return;
  let box=cajas.get(host);
  if(!box){
   const root=document.createElement('div');root.className='nvFiscalIntegrada';root.style.cssText='border-top:1px solid var(--line-soft,var(--line,#ccd4df));margin-top:16px;padding-top:14px';
   const label=document.createElement('p');label.className='note nvFiscalModo';label.textContent='Comprobando el modo de facturación…';
   const state=document.createElement('p');state.className='note';state.setAttribute('role','status');state.setAttribute('aria-live','polite');state.style.margin='10px 0';
   const actions=document.createElement('div');actions.style.cssText='display:flex;gap:8px;flex-wrap:wrap';
   const classes=options.classes||{primary:'btn primary',secondary:'btn'};
   for(const [text,action,primary] of [['Generar factura de prueba','emitir',true],['Consultar','estado',false],['Reintentar','reintentar',false],['Ver PDF','pdf',false],['Descargar XML','xml',false]])actions.append(boton(text,action,primary,classes));
   root.append(label,state,actions);host.append(root);box={root,label,state,actions,options,busy:false,result:null,generation:0};cajas.set(host,box);
   actions.addEventListener('click',async ev=>{const b=ev.target.closest('[data-fiscal-accion]');if(!b||box.busy)return;
    const opt=box.options,generation=box.generation,context=opt.context(),action=b.dataset.fiscalAccion;if(!context)return;
    box.busy=true;box.error=false;pintar(box);
    try{
     if(action==='emitir'){await opt.preparar();if(generation!==box.generation||opt.context()?.cuenta!==context.cuenta)throw Error('La venta cambió. Vuelve a abrirla');}
     const extra=action==='emitir'?{receptor:opt.receptor()}:action==='pdf'||action==='xml'?{formato:action}:{};
     const d=await pedir(opt.context,action==='pdf'||action==='xml'?'archivo':action,extra);
     if(generation!==box.generation)return;
     if(action==='pdf'||action==='xml'){
      const expected=new URL(CONFIG.SUPABASE_URL);const target=new URL(d.url);if(target.origin!==expected.origin||!target.pathname.startsWith('/storage/v1/object/sign/facturas-ventas/'))throw Error('El enlace del original no es válido');
      const r=await fetch(target.href,{signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('El enlace caducó. Vuelve a solicitar el original');const blob=await r.blob();
      if(generation!==box.generation||opt.context()?.cuenta!==context.cuenta)throw Error('La cuenta cambió');
      const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=(box.result?.ambiente==='live'?'factura-':'factura-prueba-')+context.documento.replace(/[^a-zA-Z0-9_-]/g,'_')+'.'+action;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);
     }else{box.result=d;if(d.factura&&opt.resultado)await opt.resultado(d.factura);pintar(box);}
    }catch(e){if(generation===box.generation){box.error=true;box.state.textContent=e.name==='TimeoutError'?'La respuesta tardó. Usa Consultar antes de volver a intentar la misma factura.':e.message||'No se pudo completar la operación';if(e.codigo==='timbres_agotados')ofrecerTimbres(box,context);}}
    finally{if(generation===box.generation){box.busy=false;pintar(box,box.error);}}
   });
  }
  box.options=options;box.generation++;box.result=null;box.busy=false;bloqueo(box,null);pintar(box);const version=box.generation;
  permiso(options.context).then(p=>{if(version!==box.generation)return;if(p&&p.permitido===false){bloqueo(box,p);return;}
   pedir(options.context,'estado').then(d=>{if(version!==box.generation)return;box.result=d;pintar(box);}).catch(e=>{if(version===box.generation)box.state.textContent=e.message;});});
  return box;
 }
 // Cuenta gratis: se esconden las acciones y queda solo el aviso con el botón para activar la suscripción.
 function bloqueo(box,p){
  box.bloqueado=!!p;if(box.avisoEl){box.avisoEl.remove();box.avisoEl=null;}
  [box.label,box.state,box.actions].forEach(n=>{n.hidden=!!p;});
  // El aviso va arriba de la ventana de facturar, para que se vea antes que los datos del cliente.
  if(p){box.avisoEl=avisoSinFacturas(p,box.options.context(),box.options.classes||{primary:'btn primary'});(box.root.parentNode||box.root).prepend(box.avisoEl);}
 }
 function pintar(box,preservarTexto=false){
  const f=box.result?.factura,emisor=box.result?.emisor,real=box.result?.ambiente==='live';
  const tm=box.result?.timbres,quedan=real&&tm&&Number.isFinite(Number(tm.disponibles))?' Te quedan '+Number(tm.disponibles)+' timbres este mes.':'';
  box.label.textContent=!box.result?'Comprobando el modo de facturación…':real?'Facturación real · la factura tendrá validez fiscal ante el SAT.':'Modo pruebas · la factura no tiene validez fiscal.';
  if(!preservarTexto)box.state.textContent=box.busy?'Consultando el comprobante…':!box.result?'Comprobando conexión…':!emisor?'Emisor pendiente. Revísalo en Ajustes → Facturación electrónica.':!f?(real?'Todo listo para timbrar ante el SAT. Revisa los datos del cliente antes de timbrar.':'Emisor conectado en modo pruebas. Revisa los datos del cliente antes de generar.')+quedan:f.estado==='timbrada'?(real?'Factura timbrada ante el SAT':'Factura de prueba preparada, sin validez fiscal')+' · UUID '+f.uuid_sat+' · PDF y XML disponibles.':f.error||'El comprobante está en proceso. Consulta antes de reintentar.';
  box.actions.querySelectorAll('button').forEach(b=>{const a=b.dataset.fiscalAccion;b.hidden=a==='emitir'?!!f:a==='reintentar'?!f||f.estado==='timbrada':a==='pdf'||a==='xml'?!f||f.estado!=='timbrada':false;b.disabled=box.busy||a==='emitir'&&!emisor;if(a==='emitir')b.textContent=real?'Timbrar factura':'Generar factura de prueba';});
 }
 function emisor(host,getContext,classes={secondary:'btn'}){
  if(!host||host.querySelector('[data-fiscal-emisor]'))return;
  const wrap=document.createElement('div');wrap.dataset.fiscalEmisor='1';wrap.style.marginTop='14px';const p=document.createElement('p');p.className='note';p.setAttribute('role','status');p.textContent='Conexión de facturación de este negocio.';const b=boton('Comprobar conexión','estado',false,classes);wrap.append(p,b);host.append(wrap);
  permiso(getContext).then(r=>{if(r&&r.permitido===false&&!wrap.querySelector('[data-sin-facturas]'))wrap.prepend(avisoSinFacturas(r,getContext(),{primary:classes.primary||(classes.secondary==='btn'?'btn primary':'primary')}));});
  b.addEventListener('click',async()=>{b.disabled=true;p.textContent='Consultando…';try{const d=await pedir(getContext,'estado');p.textContent=d.emisor?'Emisor: '+(d.emisor.razon||'Configurado')+(d.emisor.rfc?' · '+d.emisor.rfc:'')+(d.ambiente==='live'?' · facturación real.':' · modo pruebas.'):'Emisor sin conectar. Conéctalo en Ajustes → Facturación electrónica con tus sellos digitales.';}catch(e){p.textContent=e.message;}finally{b.disabled=false;}});
 }
 window.NuvoorFiscal={montar,emisor};
})();
