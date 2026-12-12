/* Nuvoor Lab · Facturar a mano desde la ficha del negocio (SQL 52).
   Negocios y cuentas → abrir negocio → Plan y pagos: botón «Facturar» y
   bloque «Pagos y facturas». La base revisa permisos, importes y el mes;
   el servidor (facturacion-suscripcion) timbra lo que quedó en la cola.
   Por ahora sólo MODO PRUEBA. */
(function(){
'use strict';
const w=window,d=document;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pesos=c=>'$'+(Number(c||0)/100).toLocaleString('es-MX',{minimumFractionDigits:2,maximumFractionDigits:2});
const REG={'601':'General de Ley Personas Morales','603':'Personas Morales con Fines no Lucrativos','605':'Sueldos y Salarios','606':'Arrendamiento','608':'Demás ingresos','612':'Personas Físicas con Actividades Empresariales y Profesionales','616':'Sin obligaciones fiscales','621':'Incorporación Fiscal','625':'Plataformas Tecnológicas','626':'Régimen Simplificado de Confianza (RESICO)'};
const USO={'G03':'Gastos en general','G01':'Adquisición de mercancías','S01':'Sin efectos fiscales'};
const FORMA={'04':'Tarjeta de crédito','28':'Tarjeta de débito','03':'Transferencia electrónica de fondos','01':'Efectivo (OXXO o en mano)'};
const VIA={invoice:'Tarjeta · Stripe',checkout:'OXXO · Stripe',manual:'Registrado a mano'};
const MES=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
const fecha=t=>{const x=new Date(t);if(isNaN(x))return '';const p=new Intl.DateTimeFormat('es-MX',{timeZone:'America/Mexico_City',day:'numeric',month:'numeric',year:'numeric'}).formatToParts(x),g=k=>p.find(y=>y.type===k)?.value;return g('day')+' '+MES[Number(g('month'))-1]+' '+g('year');};
const hoyMx=()=>{const p=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());return p;};
const ICONO='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/></svg>';
const s={c:null,datos:null,error:'',f:null};
let foco=null;

function mensaje(e){
 const m=String(e?.message||e||'');
 if(/lab_cuenta_pagos|lab_factura_manual/.test(m)&&/could not find|does not exist|schema cache/i.test(m)||e?.code==='PGRST202')return 'Falta instalar el SQL 52 (Base de datos → 52-lab-facturar-desde-ficha.sql).';
 if(/Failed to fetch|NetworkError|network/i.test(m))return 'Sin conexión. Revisa tu internet y vuelve a intentar.';
 return m||'No se pudo completar. Vuelve a intentar.';
}
function concepto(clave){return (s.datos?.conceptos||[]).find(c=>c.clave===clave)||null;}
function sugiere(c){const p=String(c?.planReal||c?.plan||''),m=/(multi|pro)/.test(p);if(c?.producto==='restaurant')return m?'multi_restaurant_mes':'restaurant_mes';if(c?.producto==='tiendita')return m?'multi_store_mes':'store_mes';return /pro/.test(p)?'imprenta_pro_mes':/maker/.test(p)?'imprenta_maker_mes':'imprenta_basico_mes';}
function fiscalFicha(c){return c&&c.rfc?{rfc:c.rfc||'',razon:c.razon||'',regimen:c.regimen||'601',cp:c.cp||'',uso:c.uso||'G03'}:null;}

/* ---------- en la ficha ---------- */
function inserta(cont,c){
 if(!cont||!c)return;
 s.c=c;s.datos=null;s.error='';
 const sus=[...cont.querySelectorAll('.bloque')].find(b=>(b.querySelector('h3')?.textContent||'').trim()==='Suscripción');
 const fila=sus?.querySelector('.fila');
 if(fila&&!fila.querySelector('[data-lf="abrir"]')){
  const b=d.createElement('button');b.type='button';b.className='btn sm p lfBoton';b.dataset.lf='abrir';b.disabled=true;b.innerHTML=ICONO+'Facturar';
  const baja=fila.querySelector('[data-acc="baja"]');baja?fila.insertBefore(b,baja):fila.append(b);
 }
 const bloque=d.createElement('div');bloque.className='bloque lfBloque';bloque.id='lfBloque';
 bloque.innerHTML='<div class="lfTit"><h3>Pagos y facturas</h3><span class="sitio" id="lfResumen"></span></div><div id="lfLista"><p class="sitio">Cargando los pagos…</p></div>';
 if(sus)sus.after(bloque);else cont.prepend(bloque);
 carga();
}
async function carga(){
 const id=s.c?.id;
 try{const r=await w.__labFacturar.pagos(id);if(s.c?.id!==id)return;s.datos=r;s.error='';}
 catch(e){if(s.c?.id!==id)return;s.datos=null;s.error=mensaje(e);}
 pintaLista();
}
function estadoFila(f){
 if(f.uuid_sat&&f.estado==='timbrada')return {chip:'<span class="chip '+(f.prueba?'info':'bien')+'">'+(f.prueba?'Prueba ':'Factura ')+esc((f.serie||'')+(f.folio||''))+'</span>',acc:(f.pdf?'<button class="btn sm" type="button" data-lf="archivo" data-id="'+esc(f.factura_id)+'" data-formato="pdf">PDF</button>':'')+(f.xml?'<button class="btn sm" type="button" data-lf="archivo" data-id="'+esc(f.factura_id)+'" data-formato="xml">XML</button>':'')};
 if(f.en_cola)return {chip:'<span class="chip info">Timbrando…</span>',acc:'<button class="btn sm" type="button" data-lf="recarga">Actualizar</button>'};
 if(f.moneda!=='mxn')return {chip:'<span class="chip gris">En otra moneda</span>',acc:''};
 if(f.mes_cerrado)return {chip:'<span class="chip gris">Mes cerrado</span>',acc:'<small class="sitio">Va en la factura global; ya no se factura aparte</small>'};
 if(!f.prueba)return {chip:'<span class="chip gris">Pago real</span>',acc:'<small class="sitio">La facturación real se prende con la llave Live</small>'};
 return {chip:'<span class="chip aviso">Por facturar</span>',acc:'<button class="btn sm p" type="button" data-lf="abrir" data-pago="'+esc(f.pago_id)+'">Facturar</button>'};
}
function pintaLista(){
 const lista=d.getElementById('lfLista'),res=d.getElementById('lfResumen'),boton=d.querySelector('#ficha [data-lf="abrir"].lfBoton');
 if(!lista)return;
 if(s.error){lista.innerHTML='<p class="lfError" role="alert">'+esc(s.error)+' <button class="btn sm" type="button" data-lf="recarga">Reintentar</button></p>';if(boton)boton.hidden=true;return;}
 const r=s.datos;if(!r)return;
 if(!r.puede_facturar){lista.innerHTML='<p class="sitio">Sólo el dueño de Nuvoor o quien tenga permiso de facturación ve y factura los pagos.</p>';if(boton)boton.hidden=true;if(res)res.textContent='';return;}
 if(boton){boton.hidden=false;boton.disabled=false;}
 const filas=r.filas||[],pend=filas.filter(f=>estadoFila(f).acc.includes('data-pago')).length;
 if(res)res.textContent=filas.length?(pend?pend+' por facturar':'Nada pendiente'):'';
 lista.innerHTML=(filas.length?filas.map(f=>{const e=estadoFila(f),con=concepto(f.concepto);
  return '<div class="lfPago"><time>'+esc(fecha(f.pagado))+'</time><div class="lfDet"><b>'+esc(con?con.concepto:(f.plan||'Pago'))+'</b><small>'+esc(VIA[f.via]||f.via||'')+(f.prueba?' · prueba':'')+'</small> '+e.chip+(f.motivo&&!f.uuid_sat&&!f.en_cola&&f.factura_id&&!/^En cola/.test(f.motivo)&&!/Falta configurar/.test(f.motivo)?'<small class="lfMotivo">Último intento: '+esc(f.motivo)+'</small>':'')+'</div><span class="lfMonto">'+pesos(f.importe_centavos)+'</span><div class="lfAcc">'+e.acc+'</div></div>';}).join(''):'<p class="sitio">Este negocio todavía no tiene pagos registrados. Si te pagó por fuera de Stripe, usa «Facturar» → «Otro cobro».</p>')+
  '<p class="sitio lfNota">Pagos de Stripe de este negocio y cobros anotados a mano. '+(r.conexion&&!r.conexion.disponible?'<b>Facturapi: '+esc(r.conexion.mensaje)+'</b> ':'')+'Ambiente de <b>prueba</b>: las facturas no tienen validez ante el SAT y no se le mandan al cliente. Cada una queda en la bitácora y en Dinero → Pagos y facturas.</p>';
}

/* ---------- diálogo ---------- */
function abre(pago){
 const r=s.datos;if(!r?.puede_facturar)return;
 const pend=(r.filas||[]).filter(f=>estadoFila(f).acc.includes('data-pago'));
 const sel=pago||(pend[0]?.pago_id)||'otro';
 const fila=(r.filas||[]).find(f=>f.pago_id===sel);
 const fis=fiscalFicha(s.c);
 const sug=fila?.concepto||sugiere(s.c);
 s.f={sel,concepto:concepto(sug)?sug:(r.conceptos||[])[0]?.clave,cantidad:fila?.ciclo==='anual'?12:1,forma:fila?.forma_pago||'03',
  rec:fis||{rfc:'',razon:'',regimen:'601',cp:'',uso:'G03'},edita:!fis,tenia:!!fis,guardar:!fis,
  otro:{importe:'',fecha:hoyMx()},err:'',paso:'forma',res:null};
 if(sel==='otro'){const c=concepto(s.f.concepto);s.f.otro.importe=c?(c.precio_centavos/100).toFixed(2):'';}
 let m=d.getElementById('lfModal');
 if(!m){m=d.createElement('div');m.id='lfModal';d.body.append(m);}
 foco=d.activeElement;m.hidden=false;d.body.classList.add('lfAbierto');pinta();
}
function cierra(){const m=d.getElementById('lfModal');if(m){m.hidden=true;m.innerHTML='';}d.body.classList.remove('lfAbierto');const guardo=s.f?.res&&s.f.guardoFicha;s.f=null;if(guardo&&typeof w.abreFicha==='function'&&s.c)w.abreFicha(s.c.id);if(foco?.isConnected)foco.focus();}
function partida(){
 const f=s.f,r=s.datos,c=concepto(f.concepto);if(!c)return null;
 const fila=(r.filas||[]).find(x=>x.pago_id===f.sel);
 const cant=Math.max(1,Math.min(24,parseInt(f.cantidad,10)||1));
 const pagado=fila?Number(fila.importe_centavos):Math.round(Number(String(f.otro.importe).replace(/[$,\s]/g,''))*100)||0;
 const precio=c.precio_centavos*cant,desc=Math.max(0,precio-pagado),total=precio-desc,sub=Math.round(total/(1+Number(c.iva))),iva=total-sub;
 return {c,fila,cant,pagado,precio,desc,total,sub,iva,mayor:pagado>precio};
}
function lee(){
 const f=s.f,v=id=>d.getElementById(id);if(!f)return;
 if(v('lfCon'))f.concepto=v('lfCon').value;
 if(v('lfCant'))f.cantidad=v('lfCant').value;
 if(v('lfForma'))f.forma=v('lfForma').value;
 if(v('lfImporte'))f.otro.importe=v('lfImporte').value;
 if(v('lfFecha'))f.otro.fecha=v('lfFecha').value;
 if(v('lfRfc'))f.rec={rfc:v('lfRfc').value.trim().toUpperCase(),razon:v('lfRazon').value.trim().replace(/\s+/g,' ').toUpperCase(),regimen:v('lfReg').value,cp:v('lfCp').value.trim(),uso:v('lfUso').value};
 if(v('lfGuardar'))f.guardar=v('lfGuardar').checked;
}
function valida(){
 const f=s.f,x=f.rec,p=partida();
 if(['XAXX010101000','XEXX010101000'].includes(x.rfc))return 'Público en general no se factura aparte: va en la factura global del mes.';
 if(!/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/.test(x.rfc))return 'Revisa el RFC: 12 o 13 caracteres, como en su constancia.';
 if(!x.razon)return 'Falta la razón social, igual que en su constancia.';
 if(!/^\d{5}$/.test(x.cp))return 'El código postal lleva 5 números.';
 if(!p)return 'Elige un producto o servicio.';
 if(f.sel==='otro'){if(!(p.pagado>0))return 'Escribe el importe que cobraste, con IVA.';const h=hoyMx();if(!f.otro.fecha||f.otro.fecha>h||f.otro.fecha.slice(0,7)!==h.slice(0,7))return 'La fecha del cobro tiene que ser de este mes y no puede ser futura.';}
 if(p.mayor)return 'Lo cobrado ('+pesos(p.pagado)+') es mayor que el precio ('+pesos(p.precio)+'). Revisa el concepto o la cantidad.';
 return '';
}
const opts=(o,v)=>Object.keys(o).map(k=>'<option value="'+k+'"'+(k===v?' selected':'')+'>'+k+' · '+esc(o[k])+'</option>').join('');
function pinta(){
 const m=d.getElementById('lfModal'),f=s.f;if(!m||!f)return;
 const nombre=s.c?.taller||'el negocio';
 let cuerpo='',pie='';
 if(f.paso==='timbrando'){
  cuerpo='<div class="lfFin"><div class="lfGira" aria-hidden="true"></div><h3>Timbrando…</h3><p class="sitio">Facturapi está sellando la factura. Tarda unos segundos.</p></div>';
 }else if(f.paso==='listo'){
  const x=f.res;
  cuerpo='<div class="lfFin"><div class="lfOk" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div><h3>Prueba '+esc((x.serie||'')+(x.folio||''))+' timbrada</h3><p class="sitio">'+pesos(x.importe_centavos)+' a '+esc(x.receptor?.razon||'')+'</p><p class="lfUuid">Folio fiscal (UUID) '+esc(x.uuid_sat)+'</p><p class="sitio">Es de prueba: no tiene validez ante el SAT y no se le mandó al cliente.'+(f.guardoFicha?' Los datos fiscales quedaron en su ficha.':'')+'</p></div>';
  pie=(x.pdf?'<button class="btn" type="button" data-lf="archivo" data-id="'+esc(x.factura_id)+'" data-formato="pdf">Descargar PDF</button>':'')+(x.xml?'<button class="btn" type="button" data-lf="archivo" data-id="'+esc(x.factura_id)+'" data-formato="xml">Descargar XML</button>':'')+'<button class="btn p" type="button" data-lf="cerrar">Listo</button>';
 }else{
  const r=s.datos,p=partida(),pend=(r.filas||[]).filter(x=>estadoFila(x).acc.includes('data-pago')),x=f.rec;
  cuerpo='<div class="lfAmb"><b>Modo prueba.</b> No tiene validez ante el SAT, no gasta timbres y no se le manda al cliente.</div>';
  cuerpo+='<section class="lfSec"><h4>Qué se factura</h4>'+pend.map(y=>'<label class="lfOpc"><input type="radio" name="lfQue" value="'+esc(y.pago_id)+'"'+(f.sel===y.pago_id?' checked':'')+'><span><b>'+esc(fecha(y.pagado))+'</b> · '+esc(concepto(y.concepto)?.concepto||y.plan||'Pago')+'<small>'+esc(VIA[y.via]||y.via||'')+'</small></span><em>'+pesos(y.importe_centavos)+'</em></label>').join('')+
   '<label class="lfOpc"><input type="radio" name="lfQue" value="otro"'+(f.sel==='otro'?' checked':'')+'><span><b>Otro cobro que no pasó por Stripe</b><small>Efectivo o transferencia. Se anota como pago de este negocio; no cambia su plan ni su vencimiento.</small></span></label>'+
   (f.sel==='otro'?'<div class="lfDos"><div><label class="f" for="lfImporte">Importe cobrado con IVA</label><input id="lfImporte" inputmode="decimal" value="'+esc(f.otro.importe)+'"></div><div><label class="f" for="lfFecha">Fecha del cobro</label><input id="lfFecha" type="date" value="'+esc(f.otro.fecha)+'" max="'+hoyMx()+'"></div></div>':'')+'</section>';
  cuerpo+='<section class="lfSec"><h4>Concepto · de Productos y servicios</h4><div class="lfDos"><div class="lfAncho"><label class="f" for="lfCon">Producto o servicio</label><select id="lfCon">'+(r.conceptos||[]).map(c=>'<option value="'+esc(c.clave)+'"'+(c.clave===f.concepto?' selected':'')+'>'+esc(c.concepto)+' · '+pesos(c.precio_centavos)+'</option>').join('')+'</select></div><div><label class="f" for="lfCant">Cantidad</label><input id="lfCant" type="number" min="1" max="24" inputmode="numeric" value="'+esc(f.cantidad)+'"></div></div>'+
   (p?'<dl class="lfKv"><dt>Clave SAT</dt><dd>'+esc(p.c.clave_sat)+'</dd><dt>Unidad</dt><dd>'+esc(p.c.unidad_sat+' · '+p.c.unidad_nombre)+'</dd><dt>Serie</dt><dd>'+esc(p.c.serie)+'</dd>'+(p.desc>0?'<dt>Descuento</dt><dd>'+pesos(p.desc)+' (se cobró menos que el precio, como la promoción)</dd>':'')+'</dl>':'')+'</section>';
  cuerpo+='<section class="lfSec"><h4>A nombre de</h4>'+(f.edita?
   (f.tenia?'':'<p class="lfAviso">Este negocio no tiene datos fiscales. Captúralos como vienen en su constancia.</p>')+'<div class="lfDos"><div><label class="f" for="lfRfc">RFC</label><input id="lfRfc" value="'+esc(x.rfc)+'" autocapitalize="characters" spellcheck="false"></div><div><label class="f" for="lfCp">Código postal</label><input id="lfCp" inputmode="numeric" maxlength="5" value="'+esc(x.cp)+'"></div><div class="lfAncho"><label class="f" for="lfRazon">Razón social, sin «SA de CV»</label><input id="lfRazon" value="'+esc(x.razon)+'"></div><div><label class="f" for="lfReg">Régimen fiscal</label><select id="lfReg">'+opts(REG,x.regimen)+'</select></div><div><label class="f" for="lfUso">Uso del CFDI</label><select id="lfUso">'+opts(USO,x.uso)+'</select></div></div><label class="lfChk"><input type="checkbox" id="lfGuardar"'+(f.guardar?' checked':'')+'> Guardar estos datos en su ficha</label>'
   :'<dl class="lfKv"><dt>RFC</dt><dd>'+esc(x.rfc)+'</dd><dt>Razón social</dt><dd>'+esc(x.razon)+'</dd><dt>Régimen</dt><dd>'+esc(x.regimen+' · '+(REG[x.regimen]||''))+'</dd><dt>Código postal</dt><dd>'+esc(x.cp)+'</dd><dt>Uso</dt><dd>'+esc(x.uso+' · '+(USO[x.uso]||''))+'</dd></dl><div><button class="btn sm" type="button" data-lf="edita">Corregir datos</button></div>')+'</section>';
  cuerpo+='<section class="lfSec"><h4>Pago</h4><div class="lfDos"><div><label class="f" for="lfForma">Forma de pago</label><select id="lfForma">'+Object.keys(FORMA).map(k=>'<option value="'+k+'"'+(k===f.forma?' selected':'')+'>'+k+' · '+esc(FORMA[k])+'</option>').join('')+'</select></div><div><label class="f">Método</label><input value="PUE · Una sola exhibición" disabled></div></div></section>';
  if(p)cuerpo+='<dl class="lfSumas"><dt>Precio'+(p.cant>1?' ('+p.cant+' × '+pesos(p.c.precio_centavos)+')':'')+'</dt><dd>'+pesos(p.precio)+'</dd>'+(p.desc>0?'<dt>Descuento</dt><dd>−'+pesos(p.desc)+'</dd>':'')+'<dt>Subtotal sin IVA</dt><dd>'+pesos(p.sub)+'</dd><dt>IVA '+Math.round(Number(p.c.iva)*100)+'%</dt><dd>'+pesos(p.iva)+'</dd><dt class="lfTot">Total</dt><dd class="lfTot">'+pesos(p.total)+'</dd></dl><p class="sitio">Los importes finales los calcula Facturapi; el total es lo cobrado.</p>';
  cuerpo+='<label class="lfChk lfApagado"><input type="checkbox" disabled> Mandarle PDF y XML a '+esc(s.c?.correo||'su correo')+' <small>(en prueba no se le manda nada)</small></label>';
  if(f.err)cuerpo+='<p class="lfError" role="alert">'+esc(f.err)+'</p>';
  pie='<button class="btn" type="button" data-lf="cerrar">Cancelar</button><button class="btn p" type="button" data-lf="timbra">Timbrar prueba</button>';
 }
 m.innerHTML='<section class="lfDlg" role="dialog" aria-modal="true" aria-labelledby="lfTitulo"><header><div><h2 id="lfTitulo">Facturar a '+esc(nombre)+'</h2></div><button class="btn sm" type="button" data-lf="cerrar">Cerrar</button></header><div class="lfCuerpo">'+cuerpo+'</div>'+(pie?'<footer>'+pie+'</footer>':'')+'</section>';
}
const espera=ms=>new Promise(r=>setTimeout(r,ms));
async function timbra(){
 const f=s.f;lee();f.err=valida();if(f.err){pinta();d.querySelector('#lfModal .lfError')?.scrollIntoView({block:'nearest'});return;}
 const c=s.c,datos={receptor:f.rec,forma_pago:f.forma,concepto:f.concepto,cantidad:String(parseInt(f.cantidad,10)||1)};
 if(f.sel==='otro'){datos.importe=String(f.otro.importe).replace(/[$,\s]/g,'');datos.fecha=f.otro.fecha;}
 f.paso='timbrando';pinta();
 let pedido;
 try{pedido=await w.__labFacturar.solicita(c.id,f.sel==='otro'?null:f.sel,datos);}
 catch(e){f.paso='forma';f.err=mensaje(e);pinta();return;}
 if(f.guardar&&f.edita&&typeof w.__labFichaFiscal==='function'){try{await w.__labFichaFiscal(c.id,f.rec);f.guardoFicha=true;}catch(_){/* la factura sigue; la ficha se corrige a mano */}}
 let fila=null;
 for(let i=0;i<8;i++){
  if(i<3){try{await w.__labFacturar.procesar();}catch(e){if(i===2){f.paso='forma';f.err='Se pidió la factura, pero el servidor no respondió: '+mensaje(e)+' Usa «Actualizar» en la lista en un momento.';await carga();pinta();return;}}}
  try{const r=await w.__labFacturar.pagos(c.id);s.datos=r;fila=(r.filas||[]).find(x=>x.factura_id===pedido.factura_id);}catch(_){}
  if(fila&&(fila.uuid_sat&&fila.estado==='timbrada'&&fila.pdf&&fila.xml||!fila.en_cola))break;
  await espera(1500);
 }
 pintaLista();
 if(fila&&fila.uuid_sat&&fila.estado==='timbrada'){f.res=fila;f.paso='listo';pinta();return;}
 f.paso='forma';
 f.err=fila&&!fila.en_cola?'Facturapi no la timbró: '+(fila.motivo||'sin detalle')+'. Corrige y vuelve a intentar.':'La factura sigue en cola. Ciérralo y usa «Actualizar» en un momento.';
 if(fila&&!fila.en_cola&&f.sel==='otro'){f.sel=fila.pago_id;} /* el cobro ya quedó anotado: el reintento es sobre ese pago */
 pinta();
}
async function archivo(b){
 b.disabled=true;
 try{const u=await w.__labFacturar.archivo(b.dataset.id,b.dataset.formato);const a=d.createElement('a');a.href=u;a.target='_blank';a.rel='noopener noreferrer';d.body.append(a);a.click();a.remove();}
 catch(e){if(typeof w.aviso==='function')w.aviso(mensaje(e));else alert(mensaje(e));}
 finally{b.disabled=false;}
}
d.addEventListener('click',e=>{
 const m=d.getElementById('lfModal');
 if(m&&e.target===m&&s.f?.paso!=='timbrando'){cierra();return;}
 const b=e.target.closest('[data-lf]');if(!b)return;
 const a=b.dataset.lf;
 if(a==='abrir'){e.preventDefault();abre(b.dataset.pago||null);}
 else if(a==='recarga'){carga();}
 else if(a==='archivo'){archivo(b);}
 else if(a==='cerrar'){if(s.f?.paso!=='timbrando')cierra();}
 else if(a==='edita'){lee();s.f.edita=true;s.f.guardar=false;pinta();}
 else if(a==='timbra'){b.disabled=true;timbra();}
});
d.addEventListener('change',e=>{
 if(!s.f||!e.target.closest('#lfModal'))return;
 if(e.target.name==='lfQue'){lee();s.f.sel=e.target.value;const fila=(s.datos.filas||[]).find(x=>x.pago_id===s.f.sel);if(fila){s.f.concepto=concepto(fila.concepto)?fila.concepto:s.f.concepto;s.f.forma=fila.forma_pago||s.f.forma;s.f.cantidad=fila.ciclo==='anual'?12:1;}else{const c=concepto(s.f.concepto);s.f.otro.importe=c?(c.precio_centavos/100).toFixed(2):'';s.f.forma='03';}s.f.err='';pinta();}
 else if(['lfCon','lfCant','lfImporte'].includes(e.target.id)){const antes=s.f.concepto;lee();if(e.target.id==='lfCon'&&s.f.sel==='otro'&&antes!==s.f.concepto){const c=concepto(s.f.concepto);s.f.otro.importe=c?(c.precio_centavos/100).toFixed(2):'';}pinta();}
});
d.addEventListener('keydown',e=>{if(e.key==='Escape'&&s.f&&s.f.paso!=='timbrando')cierra();});
w.NuvoorLabFacturar={inserta,abre,_estado:s};
})();
