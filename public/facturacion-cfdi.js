/* Facturación CFDI dentro de los formularios existentes. Sin llaves PAC,
   certificados, correos automáticos ni navegación a una sección nueva.
   El modo (pruebas o real) lo decide el servidor por negocio (SQL 65); aquí sólo se muestra. */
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
  const classes=box.classes||box.options.classes||{primary:'btn primary',secondary:'btn'};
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
 const esc=t=>String(t==null?'':t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
 const REG={601:'601 · General de Ley Personas Morales',603:'603 · Personas Morales con Fines no Lucrativos',605:'605 · Sueldos y Salarios',612:'612 · Personas Físicas con Actividad Empresarial',616:'616 · Sin obligaciones fiscales',621:'621 · Incorporación Fiscal',626:'626 · RESICO'};
 const USO={G01:'G01 · Adquisición de mercancías',G03:'G03 · Gastos en general',S01:'S01 · Sin efectos fiscales',D01:'D01 · Honorarios médicos'};
 const MOTIVOS={'02':['Con errores, sin relación','La factura estaba mal y no se va a emitir otra que la sustituya.'],'03':['No se llevó a cabo la operación','La venta o el servicio no se concretó.'],'04':['Operación ligada a una factura global','Necesita el UUID de la factura global que la incluye.']};
 const EDOS=['timbrada','cancelacion_pendiente','cancelada'];
 const ACCIONES=[['Generar factura','emitir',true],['Consultar','estado',false],['Reintentar','reintentar',false],['Ver PDF','pdf',false],['Descargar XML','xml',false],
  ['Enviar por correo','correo',false],['Compartir por WhatsApp','whatsapp',false],['Cancelar factura','cancelar',false],['Refacturar','refacturar',false],['Consultar cancelación','consultar_cancelacion',false],['Acuse PDF','acuse_pdf',false],['Acuse XML','acuse_xml',false]];
 // 'live' sólo cuando el servidor lo dice; mientras no hay respuesta se asume prueba.
 const esReal=box=>(box.result&&box.result.ambiente)==='live';
 const nombreBase=(box,doc)=>(esReal(box)?'factura-':'factura-prueba-')+String(doc||'').replace(/[^a-zA-Z0-9_-]/g,'_');
 function vista(box){
  const r=box.result||{},f=r.factura,canc=r.cancelacion,ant=r.anterior_vigente,hist=r.historial||[];
  const vig=f&&f.estado!=='cancelada';
  return {f,canc,ant,hist,emisor:r.emisor,vig,real:esReal(box),
   puedeBajar:!!f&&EDOS.includes(f.estado),
   puedeAcuse:!!canc&&!!canc.acuse_pdf_ref,
   pendienteAnterior:!!ant&&ant.estado==='cancelacion_pendiente'};
 }
 async function archivo(box,context,formato,facturaId){
  const d=await pedir(box.options.context,'archivo',{formato,...(facturaId?{factura_id:facturaId}:{})});
  const expected=new URL(CONFIG.SUPABASE_URL),target=new URL(d.url);if(target.origin!==expected.origin||!target.pathname.startsWith('/storage/v1/object/sign/facturas-ventas/'))throw Error('El enlace del original no es válido');
  const r=await fetch(target.href,{signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('El enlace caducó. Vuelve a solicitar el original');return r.blob();
 }
 function guarda(blob,nombre){const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=nombre;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);}
 function campos(r,uso){r=r||{};const z=r.address||{};
  return '<div class="nvFiscalGrid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin-top:10px">'+
   '<label>RFC<input data-fk="rfc" value="'+esc(r.tax_id)+'" maxlength="13" autocomplete="off"></label>'+
   '<label>Razón social<input data-fk="razon" value="'+esc(r.legal_name)+'"></label>'+
   '<label>Régimen<select data-fk="regimen">'+Object.keys(REG).map(k=>'<option value="'+k+'"'+(String(r.tax_system)===k?' selected':'')+'>'+esc(REG[k])+'</option>').join('')+'</select></label>'+
   '<label>C.P. fiscal<input data-fk="cp" value="'+esc(z.zip)+'" maxlength="5" inputmode="numeric"></label>'+
   '<label>Uso CFDI<select data-fk="uso">'+Object.keys(USO).map(k=>'<option value="'+k+'"'+(uso===k?' selected':'')+'>'+esc(USO[k])+'</option>').join('')+'</select></label></div>';
 }
 function panel(box){
  const ui=box.ui,p=box.panel;if(!ui){p.hidden=true;p.innerHTML='';return;}
  const v=vista(box);let h='';
  if(ui==='cancelar'){
   h='<b>Cancelar esta factura</b><div role="radiogroup" style="display:grid;gap:6px;margin-top:8px">'+
    '<label style="opacity:.6"><input type="radio" disabled> <b>01</b> · Con errores, con relación — se usa desde «Refacturar», que emite primero la nueva.</label>'+
    Object.keys(MOTIVOS).map(k=>'<label><input type="radio" name="nvMot" value="'+k+'"'+(box.motivo===k?' checked':'')+'> <b>'+k+'</b> · '+esc(MOTIVOS[k][0])+' <small>— '+esc(MOTIVOS[k][1])+'</small></label>').join('')+'</div>'+
    (box.motivo==='04'?'<label style="display:block;margin-top:8px">UUID de la factura global<input data-fk="sustituto" value="'+esc(box.sustituto||'')+'" autocomplete="off"></label>':'')+
    '<p class="note">Si el cliente debe aceptar, la factura sigue vigente hasta que responda. El acuse del SAT se guarda en cuanto esté disponible.</p>'+
    '<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="'+box.classes.primary+'" data-fiscal-confirma="cancelar"'+(box.motivo?'':' disabled')+'>Confirmar cancelación</button><button type="button" class="'+box.classes.secondary+'" data-fiscal-confirma="cerrar">Volver</button></div>';
  }else if(ui==='refacturar'){
   const f=v.f&&v.f.estado==='timbrada'?v.f:v.ant;
   h='<b>Refacturar en 1 clic</b><p class="note">Se copian los conceptos y el total. Corrige sólo el dato mal capturado: se timbra la nueva con relación 04 y, ya timbrada, se cancela la anterior con motivo 01.</p>'+
    (v.ant?'<p class="note">La refacturación quedó a medias. Al confirmar se completa sin timbrar otra vez.</p>':campos(f&&f.receptor,f&&f.uso))+
    '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button type="button" class="'+box.classes.primary+'" data-fiscal-confirma="refacturar">'+(v.ant?'Completar refacturación':'Refacturar')+'</button><button type="button" class="'+box.classes.secondary+'" data-fiscal-confirma="cerrar">Volver</button></div>';
  }else if(ui==='correo'){
   h='<b>Enviar por correo</b><label style="display:block;margin-top:8px">Correo del cliente<input data-fk="correo" type="email" value="'+esc(box.correo||'')+'" autocomplete="off"></label><p class="note">El proveedor envía el XML y el PDF. No se guarda este correo.</p>'+
    '<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="'+box.classes.primary+'" data-fiscal-confirma="correo">Enviar</button><button type="button" class="'+box.classes.secondary+'" data-fiscal-confirma="cerrar">Volver</button></div>';
  }
  p.hidden=false;p.innerHTML=h;p.style.cssText='border:1px solid var(--line,#e2e8f0);border-radius:12px;padding:12px 14px;margin-top:12px;background:var(--surface-2,transparent)';
 }
 function pintaHistorial(box){
  const v=vista(box),h=box.hist;if(!v.hist.length&&!v.ant){h.hidden=true;h.innerHTML='';return;}
  h.hidden=false;h.style.cssText='margin-top:12px;display:grid;gap:6px;font-size:12.5px';
  h.innerHTML=(v.ant?'<div class="note"><b>Anterior · '+(v.ant.estado==='cancelacion_pendiente'?'cancelación en proceso':'sigue vigente')+'</b> · UUID '+esc(String(v.ant.uuid_sat||'').slice(0,13))+'…'+(v.ant.cancelacion&&v.ant.cancelacion.error?'<br>'+esc(v.ant.cancelacion.error):'')+
    (v.pendienteAnterior?' <button type="button" class="'+box.classes.secondary+'" data-fiscal-accion="consultar_cancelacion" data-factura-id="'+esc(v.ant.id)+'">Consultar cancelación</button>':'')+'</div>':'')+
   v.hist.map(x=>'<div class="note"><b>Cancelada · motivo '+esc(x.cancelacion&&x.cancelacion.motivo||'—')+'</b> · UUID '+esc(String(x.uuid_sat||'').slice(0,13))+'…'+(x.receptor?' · '+esc(x.receptor.tax_id):'')+
    (x.cancelacion&&x.cancelacion.acuse_pdf_ref?' <button type="button" class="'+box.classes.secondary+'" data-fiscal-accion="acuse_pdf" data-factura-id="'+esc(x.id)+'">Acuse PDF</button> <button type="button" class="'+box.classes.secondary+'" data-fiscal-accion="acuse_xml" data-factura-id="'+esc(x.id)+'">Acuse XML</button>':'')+'</div>').join('');
 }
 function montar(host,options){
  if(!host)return;
  let box=cajas.get(host);
  if(!box){
   const root=document.createElement('div');root.className='nvFiscalIntegrada';if(!options.sinMarco)root.style.cssText='border-top:1px solid var(--line-soft,var(--line,#ccd4df));margin-top:16px;padding-top:14px';
   const label=document.createElement('p');label.className='note nvFiscalModo';label.textContent='Comprobando el modo de facturación…';
   const state=document.createElement('p');state.className='note';state.setAttribute('role','status');state.setAttribute('aria-live','polite');state.style.margin='10px 0';
   const actions=document.createElement('div');actions.style.cssText='display:flex;gap:8px;flex-wrap:wrap';
   const classes=options.classes||{primary:'btn primary',secondary:'btn'};
   for(const [text,action,primary] of ACCIONES)actions.append(boton(text,action,primary,classes));
   const panelEl=document.createElement('div'),histEl=document.createElement('div');panelEl.hidden=true;histEl.hidden=true;
   root.append(label,state,actions,panelEl,histEl);host.append(root);box={root,label,state,actions,panel:panelEl,hist:histEl,classes,options,busy:false,result:null,generation:0,ui:null,motivo:'',sustituto:'',correo:''};cajas.set(host,box);
   const ejecuta=async(action,extra,facturaId,ok)=>{
    const opt=box.options,generation=box.generation,context=opt.context();if(!context||box.busy)return;
    box.busy=true;box.error=false;pintar(box);
    try{
     const d=await pedir(opt.context,action,{...extra,...(facturaId?{factura_id:facturaId}:{})});
     if(generation!==box.generation)return;
     if(action==='enviar'){toast(box,'Enviado a '+(d.correos||[]).join(', '));box.ui=null;}
     else{box.result=d;if(d.factura&&opt.resultado)await opt.resultado(d.factura);box.ui=null;}
     if(ok)ok(d);
    }catch(e){if(generation===box.generation){box.error=true;box.state.textContent=e.name==='TimeoutError'?'La respuesta tardó. Usa Consultar antes de volver a intentar.':e.message||'No se pudo completar la operación';if(e.codigo==='timbres_agotados')ofrecerTimbres(box,context);}}
    finally{if(generation===box.generation){box.busy=false;pintar(box,box.error);}}
   };
   const leeCampos=()=>{const o={};box.panel.querySelectorAll('[data-fk]').forEach(i=>{o[i.dataset.fk]=i.value;});return o;};
   box.panel.addEventListener('input',e=>{const k=e.target.dataset&&e.target.dataset.fk;if(k==='sustituto')box.sustituto=e.target.value.trim();if(k==='correo')box.correo=e.target.value.trim();});
   box.panel.addEventListener('change',e=>{if(e.target.name==='nvMot'){box.motivo=e.target.value;panel(box);}});
   box.panel.addEventListener('click',e=>{const b=e.target.closest('[data-fiscal-confirma]');if(!b||box.busy)return;const c=b.dataset.fiscalConfirma;
    if(c==='cerrar'){box.ui=null;panel(box);return;}
    if(c==='cancelar')return ejecuta('cancelar',{motivo:box.motivo,sustituto:box.motivo==='04'?box.sustituto:undefined});
    if(c==='correo')return ejecuta('enviar',{correo:box.correo});
    if(c==='refacturar'){const r=leeCampos();return ejecuta('refacturar',vista(box).ant?{}:{receptor:{rfc:String(r.rfc||'').trim().toUpperCase(),razon:r.razon,cp:r.cp,regimen:r.regimen,uso:r.uso}});}
   });
   const accion=async b=>{
    const opt=box.options,generation=box.generation,context=opt.context(),action=b.dataset.fiscalAccion,facturaId=b.dataset.facturaId||'';if(!context||box.busy)return;
    if(['cancelar','refacturar','correo'].includes(action)){box.ui=box.ui===action?null:action;if(action==='cancelar'){box.motivo='';box.sustituto='';}panel(box);return;}
    if(action==='whatsapp'||action==='pdf'||action==='xml'||action==='acuse_pdf'||action==='acuse_xml'){
     box.busy=true;box.error=false;pintar(box);
     try{
      if(action==='whatsapp'){
       const f=box.result?.factura,pdf=await archivo(box,context,'pdf'),xml=await archivo(box,context,'xml'),nombre=nombreBase(box,context.documento);
       const files=[new File([pdf],nombre+'.pdf',{type:'application/pdf'}),new File([xml],nombre+'.xml',{type:'application/xml'})];
       if(navigator.canShare&&navigator.canShare({files})){await navigator.share({files,text:(esReal(box)?'Factura':'Factura de prueba (sin validez fiscal)')+' · UUID '+(f&&f.uuid_sat||'')});}
       else{window.open('https://wa.me/?text='+encodeURIComponent('Hola, te comparto tu factura. UUID '+(f&&f.uuid_sat||'')+'. Te mando el PDF y el XML por separado.'),'_blank','noopener');guarda(pdf,nombre+'.pdf');guarda(xml,nombre+'.xml');}
      }else{
       const blob=await archivo(box,context,action,facturaId);
       if(generation!==box.generation||opt.context()?.cuenta!==context.cuenta)throw Error('La cuenta cambió');
       const base=action.startsWith('acuse_')?'acuse-'+String(context.documento||'').replace(/[^a-zA-Z0-9_-]/g,'_'):nombreBase(box,context.documento);guarda(blob,base+'.'+action.replace('acuse_',''));
      }
     }catch(e){if(e&&e.name==='AbortError'){}else if(generation===box.generation){box.error=true;box.state.textContent=e.message||'No se pudo completar la operación';}}
     finally{if(generation===box.generation){box.busy=false;pintar(box,box.error);}}
     return;
    }
    if(action==='emitir'){const falta=typeof opt.puedeEmitir==='function'?opt.puedeEmitir(esReal(box)):'';if(falta){box.error=true;box.state.textContent=falta;pintar(box,true);return;}box.busy=true;box.error=false;pintar(box);try{await opt.preparar();if(generation!==box.generation||opt.context()?.cuenta!==context.cuenta)throw Error('La venta cambió. Vuelve a abrirla');}catch(e){box.busy=false;box.error=true;box.state.textContent=e.message||'No se pudo preparar la venta';pintar(box,true);return;}box.busy=false;await ejecuta('emitir',{receptor:opt.receptor()});return;}
    await ejecuta(action,{},facturaId);
   };
   root.addEventListener('click',ev=>{const b=ev.target.closest('[data-fiscal-accion]');if(b)accion(b);});
  }
  box.options=options;box.generation++;box.result=null;box.busy=false;box.ui=null;bloqueo(box,null);pintar(box);const version=box.generation;
  permiso(options.context).then(p=>{if(version!==box.generation)return;if(p&&p.permitido===false){bloqueo(box,p);return;}
   pedir(options.context,'estado').then(d=>{if(version!==box.generation)return;box.result=d;pintar(box);}).catch(e=>{if(version===box.generation)box.state.textContent=e.message;});});
  return box;
 }
 // Cuenta gratis: se esconden las acciones y queda solo el aviso con el botón para activar la suscripción.
 function bloqueo(box,p){
  box.bloqueado=!!p;const viejo=box.root.querySelector('[data-sin-facturas]');if(viejo)viejo.remove();
  [box.label,box.state,box.actions].forEach(n=>{n.hidden=!!p;});
  if(!p)return;
  box.panel.hidden=true;box.hist.hidden=true;const c=box.options.context();box.root.prepend(avisoSinFacturas(p,c,box.classes));
  if(typeof box.options.alCambiar==='function')try{box.options.alCambiar({ambiente:'',factura:null,emisor:null,busy:false,bloqueo:p,suscripcion:enlaceSuscripcion(p,c)});}catch(_){}
 }
 // Vuelve a pintar botones y textos (por ejemplo, cuando la pantalla de afuera cambia lo que falta para timbrar).
 function refresca(host){const box=cajas.get(host);if(box&&!box.busy&&!box.bloqueado)pintar(box,box.error);}
 function toast(box,t){box.aviso=t;}
 function pintar(box,preservarTexto=false){
  const v=vista(box),f=v.f,emisor=v.emisor;
  if(!preservarTexto){
   const mot=v.canc?v.canc.motivo:'';
   box.state.textContent=box.busy?'Consultando el comprobante…':box.aviso?box.aviso:!box.result?'Comprobando conexión…':!emisor?'Emisor pendiente. Revísalo en Ajustes → Facturación electrónica.':!f?(v.real?'Todo listo para timbrar ante el SAT.':'Emisor conectado en modo pruebas. Revisa los datos del cliente antes de generar.')+(v.real&&box.result?.timbres&&Number.isFinite(Number(box.result.timbres.disponibles))?' Te quedan '+Number(box.result.timbres.disponibles)+' timbres este mes.':''):
    f.estado==='timbrada'?(v.ant?'Factura nueva vigente · UUID '+f.uuid_sat+'. La anterior sigue vigente: completa la refacturación para cancelarla.':(v.real?'Factura timbrada ante el SAT':'Factura de prueba preparada, sin validez fiscal')+' · vigente · UUID '+f.uuid_sat+' · PDF y XML disponibles.'+(f.relacion==='04'?' Sustituye a una factura anterior (relación 04).':''))
    :f.estado==='cancelacion_pendiente'?'Cancelación en proceso (motivo '+mot+'). El cliente debe aceptarla; la factura sigue vigente hasta que responda. Usa Consultar cancelación.'
    :f.estado==='cancelada'?'Factura cancelada (motivo '+mot+').'+(v.puedeAcuse?' El acuse está disponible.':' El acuse todavía no está listo: usa Consultar cancelación.')+(v.canc&&v.canc.error?' '+v.canc.error:'')
    :f.error||'El comprobante está en proceso. Consulta antes de reintentar.';
   box.aviso='';
  }
  const mostrar={emitir:!f||f.estado==='cancelada',estado:true,reintentar:!!f&&['pendiente','procesando','archivos_pendientes'].includes(f.estado),pdf:v.puedeBajar,xml:v.puedeBajar,
   correo:!!f&&['timbrada','cancelacion_pendiente'].includes(f.estado),whatsapp:v.puedeBajar&&!!f&&['timbrada','cancelacion_pendiente'].includes(f.estado),
   cancelar:!!f&&f.estado==='timbrada'&&!v.ant,refacturar:(!!f&&f.estado==='timbrada')||!!v.ant,
   consultar_cancelacion:!!f&&(f.estado==='cancelacion_pendiente'||f.estado==='cancelada'&&!v.puedeAcuse),acuse_pdf:v.puedeAcuse,acuse_xml:v.puedeAcuse};
  const falta=box.result&&emisor&&typeof box.options.puedeEmitir==='function'?box.options.puedeEmitir(v.real):'';
  box.label.textContent=!box.result?'Comprobando el modo de facturación…':v.real?'Facturación real · la factura tendrá validez fiscal ante el SAT.':'Modo pruebas · la factura no tiene validez fiscal.';
  box.root.dataset.ambiente=!box.result?'':v.real?'live':'test';
  box.actions.querySelectorAll('button').forEach(b=>{const a=b.dataset.fiscalAccion;b.hidden=!mostrar[a];b.disabled=box.busy||a==='emitir'&&(!emisor||!!falta);if(a==='refacturar')b.textContent=v.ant?'Completar refacturación':'Refacturar';
   if(a==='emitir')b.textContent=v.real?'Timbrar factura':'Generar factura de prueba';});
  if(typeof box.options.alCambiar==='function')try{box.options.alCambiar({ambiente:!box.result?'':v.real?'live':'test',factura:f||null,emisor:emisor||null,busy:box.busy});}catch(_){}
  if(!f||!mostrar[box.ui])box.ui=null;
  panel(box);pintaHistorial(box);
 }
 function emisor(host,getContext,classes={secondary:'btn'}){
  if(!host||host.querySelector('[data-fiscal-emisor]'))return;
  const wrap=document.createElement('div');wrap.dataset.fiscalEmisor='1';wrap.style.marginTop='14px';const p=document.createElement('p');p.className='note';p.setAttribute('role','status');p.textContent='Conexión de facturación de este negocio.';const b=boton('Comprobar conexión','estado',false,classes);wrap.append(p,b);host.append(wrap);
  permiso(getContext).then(r=>{if(r&&r.permitido===false&&!wrap.querySelector('[data-sin-facturas]'))wrap.prepend(avisoSinFacturas(r,getContext(),{primary:classes.primary||(classes.secondary==='btn'?'btn primary':'primary')}));});
  b.addEventListener('click',async()=>{b.disabled=true;p.textContent='Consultando…';try{const d=await pedir(getContext,'estado');p.textContent=d.emisor?'Emisor: '+(d.emisor.razon||'Configurado')+(d.emisor.rfc?' · '+d.emisor.rfc:'')+(d.ambiente==='live'?' · facturación real.':' · modo pruebas.'):'Emisor sin conectar. Conéctalo en Ajustes → Facturación electrónica con tus sellos digitales.';}catch(e){p.textContent=e.message;}finally{b.disabled=false;}});
 }
 window.NuvoorFiscal={montar,emisor,refresca};
})();
