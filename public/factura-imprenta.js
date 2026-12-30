/* Facturar venta · Nuvoor Imprenta (dic 2026)
   Arma la ventana #modalFactura en 3 pasos (Cliente → Pago → Revisar y timbrar),
   valida RFC, razón social, C.P., régimen y uso del CFDI antes de timbrar, y le dice
   a facturacion-cfdi.js cuándo puede emitir. No guarda nada por sí misma: los datos
   siguen en los mismos campos (#fa_rfc, #fa_razon, …) que ya leía la Imprenta.
   El modo (pruebas o real) lo decide el servidor; aquí sólo se muestra y, en real,
   se pide una confirmación antes de timbrar. */
(()=>{'use strict';
 const $=s=>document.querySelector(s);
 const esc=t=>String(t==null?'':t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
 const pesos=n=>(Number(n)||0).toLocaleString('es-MX',{style:'currency',currency:'MXN'});
 const cent=n=>Math.round((Number(n)||0)*100);

 // ---------- Reglas del SAT (CFDI 4.0) que se revisan aquí ----------
 const RFC_RE=/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/;
 const MORAL=new Set(['601','603','610','620','622','623','624','626']);
 const FISICA=new Set(['605','606','607','608','610','611','612','614','615','616','621','625','626']);
 const USO_GI=new Set(['601','603','606','612','620','621','622','623','624','625','626']);
 const USO_D=new Set(['605','606','607','608','611','612','614','615','625']);
 const FORMAS={Efectivo:'01',Transferencia:'03',Tarjeta:'04','Depósito':'03'};
 const SOCIETARIO=/[\s,.]+(S\.?\s*A\.?\s*P\.?\s*I\.?(\s*DE\s*C\.?\s*V\.?)?|S\.?\s*A\.?\s*B\.?(\s*DE\s*C\.?\s*V\.?)?|S\.?\s*A\.?\s*S\.?|S\.?\s*A\.?(\s*DE\s*C\.?\s*V\.?)?|S\.?\s*DE\s*R\.?\s*L\.?(\s*DE\s*C\.?\s*V\.?)?|S\.?\s*C\.?(\s*DE\s*R\.?\s*L\.?)?|A\.?\s*C\.?|S\.?\s*C\.?\s*P\.?)\s*$/i;

 const persona=rfc=>RFC_RE.test(rfc)?(rfc.length===12?'moral':'fisica'):'';
 function fechaRfc(rfc){const m=rfc.match(/^[A-ZÑ&]{3,4}(\d{2})(\d{2})(\d{2})/);if(!m)return false;const mes=+m[2],dia=+m[3];return mes>=1&&mes<=12&&dia>=1&&dia<=31;}
 function usoValido(uso,reg,per){
  if(uso==='S01')return true;
  if(uso==='CP01')return reg!=='607'&&reg!=='615';
  if(uso==='CN01')return reg==='605';
  if(/^[GI]/.test(uso))return USO_GI.has(reg);
  if(/^D/.test(uso))return per!=='moral'&&USO_D.has(reg);
  return true;
 }
 function revisaRfc(v){
  if(!v)return 'Escribe el RFC de tu cliente.';
  if(v==='XAXX010101000'||v==='XEXX010101000')return 'Por ahora se factura a clientes con RFC propio. La factura al público en general llegará después.';
  if(!RFC_RE.test(v))return v.length<12?'Al RFC le faltan caracteres: son 12 para empresa y 13 para persona.':v.length>13?'El RFC tiene de más: son 12 para empresa y 13 para persona.':'Revisa el RFC: 3 o 4 letras, 6 números de la fecha y 3 caracteres al final.';
  if(!fechaRfc(v))return 'La fecha dentro del RFC no es válida. Revisa los 6 números.';
  return '';
 }
 function revisaRazon(v,per){
  const t=v.trim();
  if(t.length<3)return 'Escribe el nombre o razón social tal como viene en su Constancia de Situación Fiscal.';
  if(t.length>300)return 'La razón social es demasiado larga.';
  if(per==='moral'&&SOCIETARIO.test(t))return 'Quita «'+t.match(SOCIETARIO)[1].trim()+'» del final: el CFDI 4.0 pide la razón social sin el tipo de sociedad.';
  return '';
 }
 const revisaCp=v=>!v?'Escribe el código postal de su domicilio fiscal.':!/^\d{5}$/.test(v)||v==='00000'?'El código postal son 5 números.':'';

 // ---------- Estado de la ventana ----------
 const st={paso:1,venta:null,folio:'',cat:{reg:[],uso:[]},ambiente:'',factura:null,emisor:null,tocado:{},host:null,cliente:''};
 let listo=false;

 function marca(campo,msg,ayuda){
  const c=document.querySelector('[data-campo="'+campo+'"]');if(!c)return;
  const a=c.querySelector('.nvFacAyuda');const mostrar=!!st.tocado[campo];
  c.classList.toggle('mal',!!msg&&mostrar);c.classList.toggle('bien',!msg&&mostrar);
  if(a)a.innerHTML=msg&&mostrar?esc(msg):ayuda||'';
 }
 function datos(){
  return {rfc:($('#fa_rfc').value||'').trim().toUpperCase(),razon:$('#fa_razon').value||'',cp:($('#fa_cp').value||'').trim(),regimen:$('#fa_regimen').value,uso:$('#fa_uso').value};
 }
 // Régimen y uso: sólo se ofrecen los que corresponden a una empresa o a una persona.
 function opciones(sel,pares,valido,actual){
  const ok=pares.filter(p=>valido(p[0]));
  sel.innerHTML=ok.map(p=>'<option value="'+esc(p[0])+'"'+(p[0]===actual?' selected':'')+'>'+esc(p[0])+' · '+esc(p[1])+'</option>').join('');
  if(!ok.some(p=>p[0]===actual)&&ok.length)sel.value=ok[0][0];
  return ok.some(p=>p[0]===actual);
 }
 function filtra(){
  const d=datos(),per=persona(d.rfc);
  const regAntes=d.regimen,usoAntes=d.uso;
  const regOk=opciones($('#fa_regimen'),st.cat.reg,k=>!per||(per==='moral'?MORAL:FISICA).has(k),regAntes);
  const reg=$('#fa_regimen').value;
  const usoOk=opciones($('#fa_uso'),st.cat.uso,k=>usoValido(k,reg,per),usoAntes);
  const tipo=$('#nvFacTipo');if(tipo)tipo.textContent=per==='moral'?'Empresa':per==='fisica'?'Persona':'';if(tipo)tipo.hidden=!per;
  return {regCambio:!regOk&&!!per,usoCambio:!usoOk};
 }
 function errores1(){
  const d=datos(),per=persona(d.rfc);
  return {rfc:revisaRfc(d.rfc),razon:revisaRazon(d.razon,per),cp:revisaCp(d.cp),
   regimen:!d.regimen?'Elige el régimen fiscal de tu cliente.':'',uso:!d.uso?'Elige el uso del CFDI.':''};
 }
 function pinta1(){
  const e=errores1(),per=persona(datos().rfc);
  marca('rfc',e.rfc,per?'RFC de '+(per==='moral'?'empresa (12 caracteres).':'persona (13 caracteres).'):'12 caracteres si es empresa, 13 si es persona.');
  marca('razon',e.razon,'Igual que en su Constancia de Situación Fiscal'+(per==='moral'?', sin «S.A. de C.V.».':'.'));
  marca('cp',e.cp,'El del domicilio fiscal de tu cliente.');
  marca('regimen',e.regimen,per?'Sólo se muestran los regímenes de '+(per==='moral'?'empresas.':'personas.'):'Escribe el RFC y se ajusta la lista.');
  marca('uso',e.uso,'Sólo se muestran los usos que van con ese régimen.');
  return e;
 }

 // ---------- Paso 2: ¿se puede timbrar esta venta? ----------
 function revisaVenta(){
  const v=st.venta,out=[];
  const add=(ok,txt,det)=>out.push({ok,txt,det});
  if(!v){add(false,'Primero cobra la venta','Esta cotización todavía no es venta. Para timbrar hay que registrar el cobro completo.');return out;}
  const total=cent(v.total),recibido=cent(v.recibido);
  add(v.estado==='pagado'&&recibido>=total,'Venta pagada por completo',v.estado==='pagado'&&recibido>=total?'Se cobró '+pesos(v.recibido)+' de '+pesos(v.total)+'.':'Se ha cobrado '+pesos(v.recibido)+' de '+pesos(v.total)+'. Por ahora sólo se facturan ventas pagadas al 100%.');
  const forma=FORMAS[v.pago];
  add(!!forma,'Forma de pago aceptada',forma?v.pago+' (clave SAT '+forma+').':'La venta se cobró con «'+(v.pago||'sin dato')+'». Por ahora se factura efectivo, transferencia, depósito o tarjeta.');
  const f=v.cfdi,con=f&&Array.isArray(f.conceptos)?f.conceptos:[];
  add(!!f&&f.version===1&&con.length>0,'Desglose fiscal guardado',f&&con.length?con.length+(con.length===1?' concepto.':' conceptos.'):'Esta venta es anterior al desglose fiscal. Usa «¿La timbras en otro sistema?» abajo.');
  if(f&&con.length){
   const sinIva=con.filter(x=>!['0','8','16','exento'].includes(String(x.iva)));
   add(!sinIva.length,'IVA confirmado',sinIva.length?'La venta se registró con el IVA apagado en Ajustes. Enciéndelo y vuelve a registrar la venta.':'IVA '+[...new Set(con.map(x=>String(x.iva)==='exento'?'exento':x.iva+'%'))].join(', ')+'.');
   const sinClave=con.filter(x=>!/^\d{8}$/.test(String(x.clave||''))||!/^[A-Z0-9]{2,3}$/.test(String(x.unidad||'')));
   add(!sinClave.length,'Claves SAT de producto y unidad',sinClave.length?'Falta la clave en: '+sinClave.slice(0,3).map(x=>x.descripcion).join(', ')+(sinClave.length>3?' y '+(sinClave.length-3)+' más':'')+'. Agrégala en el catálogo.':'Todos los conceptos la tienen.');
   const coincide=cent(f.total)===cent(v.total);
   add(coincide,'El desglose cuadra con el total',coincide?'Total '+pesos(v.total)+'.':'El desglose suma '+pesos(f.total)+' y la venta '+pesos(v.total)+'.');
  }
  if(($('#fa_folioFiscal').value||'').trim())add(false,'Sin folio fiscal externo','Ya capturaste un UUID de otro sistema. Conserva ese comprobante; no generes otro.');
  return out;
 }
 function pinta2(){
  const v=st.venta,lista=revisaVenta();
  const cobro=$('#nvFacCobro');
  if(cobro)cobro.innerHTML=v?'<div><b>'+esc(v.pago||'Sin forma de pago')+'</b><small>Así se cobró la venta. La factura usa la misma forma de pago.</small></div><div class="monto"><b>'+esc(pesos(v.total))+'</b><small>'+(v.estado==='pagado'?'Pagada':'Pendiente de pago')+'</small></div>':'<div><b>Sin cobro registrado</b><small>Esta cotización todavía no es venta.</small></div>';
  $('#nvFacListo').innerHTML=lista.map(x=>'<li class="'+(x.ok?'si':'no')+'"><div>'+esc(x.txt)+'<small>'+esc(x.det||'')+'</small></div></li>').join('');
  return lista.every(x=>x.ok);
 }

 // ---------- Paso 3: revisar ----------
 function pinta3(){
  const d=datos(),v=st.venta,per=persona(d.rfc);
  const reg=st.cat.reg.find(p=>p[0]===d.regimen),uso=st.cat.uso.find(p=>p[0]===d.uso);
  $('#nvFacRev').innerHTML=
   '<div class="nvFacBloque"><small>Cliente</small><b>'+esc(d.razon.trim()||'—')+'</b><span>'+esc(d.rfc)+(per?' · '+(per==='moral'?'Empresa':'Persona'):'')+' · C.P. '+esc(d.cp)+'</span><span>'+esc(d.regimen+' '+(reg?reg[1]:''))+'</span><button type="button" data-ir="1">Cambiar</button></div>'+
   '<div class="nvFacBloque"><small>Pago y uso</small><b>'+esc(v?v.pago:'—')+' · PUE</b><span>Pago en una sola exhibición</span><span>'+esc(d.uso+' '+(uso?uso[1]:''))+'</span><button type="button" data-ir="2">Ver pago</button></div>';
  const con=v&&v.cfdi&&Array.isArray(v.cfdi.conceptos)?v.cfdi.conceptos:[];
  let base=0,iva=0;
  const filas=con.map(x=>{
   const imp=cent(x.importe),r=String(x.iva)==='exento'?0:Number(x.iva)/100||0,b=Math.round(imp/(1+r));base+=b;iva+=imp-b;
   return '<tr><td>'+esc(x.descripcion)+'<small>Clave '+esc(x.clave||'—')+' · '+esc(x.unidad||'—')+'</small></td><td class="n ocultaCel">'+esc(x.cantidad)+'</td><td class="n ocultaCel">'+esc(String(x.iva)==='exento'?'Exento':x.iva+'%')+'</td><td class="n">'+esc(pesos(imp/100))+'</td></tr>';
  }).join('');
  $('#nvFacConceptos').innerHTML=con.length?'<div class="nvFacTablaCaja"><table class="nvFacTabla"><thead><tr><th>Concepto</th><th class="n ocultaCel">Cant.</th><th class="n ocultaCel">IVA</th><th class="n">Importe</th></tr></thead><tbody>'+filas+'</tbody></table></div>'+
   '<div class="nvFacTotales"><div><span>Subtotal</span><span>'+esc(pesos(base/100))+'</span></div><div><span>IVA</span><span>'+esc(pesos(iva/100))+'</span></div><div class="t"><span>Total</span><span>'+esc(pesos(v.total))+'</span></div></div>':
   '<p class="nvFacAviso warn">Esta venta no tiene desglose fiscal. Puedes guardar sus datos para timbrarla en otro sistema.</p>';
  confirma();
 }
 function confirma(){
  const live=st.ambiente==='live',caja=$('#nvFacConfirma');
  if(caja)caja.hidden=!(live&&!st.factura);
  const aviso=$('#nvFacAvisoModo');
  if(aviso){
   aviso.hidden=!st.ambiente||!!st.factura;
   aviso.className='nvFacAviso '+(live?'live':'warn');
   aviso.innerHTML=live?'<div><b>Factura real.</b> Al timbrar, la factura queda registrada ante el SAT con validez fiscal y usa un timbre de tu plan. Después sólo se puede cancelar, no borrar.</div>':
    '<div><b>Modo pruebas.</b> La factura sale marcada como prueba y no tiene validez fiscal. No la mandes a tu cliente.</div>';
  }
 }

 // ---------- Navegación ----------
 function irA(n){
  st.paso=n;
  document.querySelectorAll('#modalFactura .nvFacPaso').forEach(s=>{s.hidden=Number(s.dataset.paso)!==n;});
  document.querySelectorAll('#nvFacPasos li').forEach(li=>{const p=Number(li.dataset.paso);li.classList.toggle('actual',p===n);li.classList.toggle('hecho',p<n);if(p===n)li.setAttribute('aria-current','step');else li.removeAttribute('aria-current');});
  const sig=$('#fa_sig'),atras=$('#fa_atras');
  sig.hidden=n===3;sig.textContent=n===1?'Continuar':'Revisar factura';atras.hidden=n===1;
  if(n===2)pinta2();
  if(n===3){pinta3();refresca();}
  const body=$('#modalFactura .nvFacBody');if(body)body.scrollTop=0;
  const foco=n===1?$('#fa_rfc'):n===2?$('#nvFacPaso2Titulo'):$('#nvFacPaso3Titulo');if(foco)try{foco.focus({preventScroll:true});}catch(_){}
 }
 function siguiente(){
  if(st.paso===1){
   ['rfc','razon','cp','regimen','uso'].forEach(k=>st.tocado[k]=true);
   const e=pinta1(),primero=Object.keys(e).find(k=>e[k]);
   if(primero){const i=$('#fa_'+primero);if(i)i.focus();return;}
   // Se guarda sin espacios de sobra y en mayúsculas el RFC; la razón social se respeta como la escribió.
   $('#fa_rfc').value=datos().rfc;$('#fa_razon').value=$('#fa_razon').value.trim().replace(/\s+/g,' ');
   return irA(2);
  }
  if(st.paso===2)return irA(3);
 }
 function refresca(){if(st.host&&window.NuvoorFiscal&&NuvoorFiscal.refresca)NuvoorFiscal.refresca(st.host);}

 // Lo que facturacion-cfdi.js pregunta antes de habilitar «Timbrar».
 function puedeEmitir(real){
  if(!listo)return '';
  const e=errores1(),c=Object.keys(e).find(k=>e[k]);if(c)return 'Revisa los datos del cliente: '+e[c];
  const malo=revisaVenta().find(x=>!x.ok);if(malo)return malo.txt+': '+malo.det;
  if(real&&!$('#fa_confirmaReal').checked)return 'Marca la casilla de confirmación para timbrar la factura real.';
  return '';
 }
 // Cuenta gratis (curso o prueba): la ventana solo muestra que las facturas vienen con la suscripción pagada.
 function sinFacturas(p,enlace){
  const m=$('#modalFactura');if(!m)return;
  let d=$('#nvFacSinFacturas');if(d)d.remove();
  const pasos=$('#nvFacPasos'),body=m.querySelector('.nvFacBody'),cancel=$('#fa_cancel'),chip=$('#nvFacModo');
  if(pasos)pasos.hidden=!!p;if(body)body.hidden=!!p;if(cancel)cancel.textContent=p?'Cerrar':'Cancelar';
  if(!p)return;
  ['#fa_sig','#fa_atras'].forEach(id=>{const b=$(id);if(b)b.hidden=true;});
  if(chip){chip.dataset.ambiente='gratis';chip.textContent='Cuenta gratis';chip.title='';}
  d=document.createElement('section');d.id='nvFacSinFacturas';d.className='nvFacSinFacturas';d.setAttribute('role','status');
  const ico=document.createElement('div');ico.className='nvFacSinIco';ico.setAttribute('aria-hidden','true');ico.textContent='🧾';
  const h=document.createElement('h3');h.textContent=p.titulo||'Tu cuenta gratis no incluye facturas';
  const t=document.createElement('p');t.textContent=p.mensaje||'Para facturar, activa tu suscripción. Las facturas vienen incluidas con el pago.';
  const t2=document.createElement('p');t2.className='nvFacSinNota';t2.textContent='Mientras tanto puedes seguir cotizando, vendiendo y cobrando con normalidad.';
  const a=document.createElement('a');a.className='nvFacSuscribir';a.href=enlace||'acceso.html?planes=1&producto=taller';a.textContent='Activar mi suscripción';
  d.append(ico,h,t,a,t2);
  if(pasos)pasos.after(d);else m.querySelector('.nvFacCard').prepend(d);
 }
 function alCambiar(info){
  if(info&&info.bloqueo){sinFacturas(info.bloqueo,info.suscripcion);return;}
  st.ambiente=info.ambiente||'';st.factura=info.factura&&info.factura.estado!=='cancelada'?info.factura:null;st.emisor=info.emisor;
  const chip=$('#nvFacModo');
  if(chip){chip.dataset.ambiente=st.ambiente;chip.textContent=!st.ambiente?'Revisando…':st.ambiente==='live'?'Factura real · SAT':'Modo pruebas';
   const h=$('#modalFactura .nvFacHead h2');if(h)h.textContent=st.factura?'Factura de esta venta':'Facturar venta';const c=$('#fa_cancel');if(c&&!$('#nvFacSinFacturas'))c.textContent=st.factura?'Cerrar':'Cancelar';$('#modalFactura').classList.toggle('nvYaFac',!!st.factura);
   chip.title=st.ambiente==='live'?'Las facturas tienen validez fiscal ante el SAT.':st.ambiente?'Las facturas no tienen validez fiscal.':'';}
  if(st.paso===3)confirma();
  // Si la venta ya tiene una factura (timbrada, en proceso o cancelada), se abre directo en el paso 3, donde están sus acciones.
  if((st.factura||info.factura)&&st.paso===1&&!st.saltado){st.saltado=true;irA(3);}
 }

 let armado=false;
 function arma(){
  if(armado)return;armado=true;
  const m=$('#modalFactura');
  const al=(id,ev,fn)=>{const n=$(id);if(n)n.addEventListener(ev,fn);};
  ['rfc','razon','cp'].forEach(k=>{
   al('#fa_'+k,'input',()=>{if(k==='rfc'){const i=$('#fa_rfc'),p=i.selectionStart;i.value=i.value.toUpperCase().replace(/\s/g,'');try{i.setSelectionRange(p,p);}catch(_){}filtra();}if(k==='cp')$('#fa_cp').value=$('#fa_cp').value.replace(/\D/g,'').slice(0,5);if(st.tocado[k])pinta1();refresca();});
   al('#fa_'+k,'blur',()=>{if(($('#fa_'+k).value||'').trim()){st.tocado[k]=true;pinta1();}});
  });
  al('#fa_regimen','change',()=>{filtra();st.tocado.regimen=true;pinta1();refresca();});
  al('#fa_uso','change',()=>{st.tocado.uso=true;pinta1();refresca();});
  al('#fa_confirmaReal','change',refresca);
  al('#fa_folioFiscal','input',()=>{if(st.paso===2)pinta2();refresca();});
  al('#fa_sig','click',siguiente);
  al('#fa_atras','click',()=>irA(Math.max(1,st.paso-1)));
  al('#fa_x','click',()=>{const c=$('#fa_cancel');if(c)c.click();});
  m.addEventListener('click',e=>{const b=e.target.closest('[data-ir]');if(b)irA(Number(b.dataset.ir));});
  m.addEventListener('keydown',e=>{
   if(e.key==='Escape'){const c=$('#fa_cancel');if(c)c.click();}
   if(e.key==='Enter'&&st.paso<3&&e.target.matches('input:not([type=checkbox])')){e.preventDefault();siguiente();}
  });
 }

 // La Imprenta llama esto después de llenar los campos con lo que ya sabía del cliente.
 function abre(o){
  arma();
  listo=false;
  st.venta=o.venta||null;st.folio=o.folio||'';st.cat={reg:o.regimenes||[],uso:o.usos||[]};st.tocado={};st.ambiente='';st.factura=null;st.saltado=false;
  st.host=$('#fa_timbrado');sinFacturas(null);
  // Forma de pago: la de la venta, sin cambiarla. Método: PUE (PPD llegará después).
  const pago=$('#fa_pago');if(pago){if(st.venta&&st.venta.pago){if(![...pago.options].some(x=>x.value===st.venta.pago))pago.append(new Option(st.venta.pago,st.venta.pago));pago.value=st.venta.pago;}pago.disabled=!!st.venta;}
  const met=$('#fa_metodo');if(met){met.value='PUE';[...met.options].forEach(x=>{if(x.value==='PPD'){x.disabled=true;x.textContent='PPD · Pago en parcialidades (próximamente)';}});met.disabled=true;}
  const conf=$('#fa_confirmaReal');if(conf)conf.checked=false;
  const otro=$('#nvFacOtro');if(otro)otro.open=!!($('#fa_folioFiscal').value||'').trim();
  filtra();
  ['rfc','razon','cp'].forEach(k=>{if(($('#fa_'+k).value||'').trim())st.tocado[k]=true;});
  pinta1();alCambiar({ambiente:'',factura:null,emisor:null});
  listo=true;
  irA(1);
 }
 window.NuvoorFacturaUI={abre,puedeEmitir,alCambiar,persona,revisaRfc,revisaRazon,revisaCp,usoValido};
})();
