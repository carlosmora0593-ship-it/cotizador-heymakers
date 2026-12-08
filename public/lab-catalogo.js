/* Nuvoor Lab · Productos y servicios (lo que cobra Nuvoor y cómo sale en la factura)
   y Anunciantes (quién paga cada espacio de publicidad, dónde sale y sus datos fiscales).
   La base revisa permisos, cupo de 10 por giro y exclusividad por categoría (SQL 51);
   aquí sólo se avisa antes para no hacer esperar. Nada de llaves ni sellos pasa por aquí. */
(function(w){
 'use strict';
 const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const n=v=>Number.isFinite(Number(v))?Number(v):0;
 const doc=()=>typeof document==='undefined'?null:document;
 const q=sel=>doc()?.querySelector(sel);
 const pesos=c=>new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(n(c)/100);
 const fecha=f=>{if(!f)return '';const [a,m,d]=String(f).slice(0,10).split('-');return d&&m&&a?d+'/'+m+'/'+a:String(f);};
 const TOPE=10;
 const GIROS={taller:'Imprenta',restaurant:'Restaurant',tiendita:'Store'};
 const giroNombre=g=>GIROS[g]||String(g||'').replace(/_/g,' ').replace(/^./,c=>c.toUpperCase());
 const TIPOS={suscripcion:'Suscripción',promocion:'Promoción',timbres:'Timbres',publicidad:'Publicidad',global:'Factura global',otro:'Otro'};
 /* Claves revisadas en el catálogo del SAT (panel de Facturapi, 7 dic 2026). Otra clave se acepta,
    pero se marca para confirmarla antes de facturar. */
 const CLAVES={'81112106':'Proveedores de servicios de aplicación','84111506':'Servicios de facturación','82101603':'Publicidad en internet','01010101':'No existe en el catálogo (sólo para la factura global)'};
 const UNIDADES={E48:'Unidad de servicio',ACT:'Actividad',H87:'Pieza'};
 const REGIMENES={'601':'General de Ley Personas Morales','603':'Personas Morales con Fines no Lucrativos','605':'Sueldos y Salarios e Ingresos Asimilados a Salarios','606':'Arrendamiento','608':'Demás ingresos','612':'Personas Físicas con Actividades Empresariales y Profesionales','616':'Sin obligaciones fiscales','621':'Incorporación Fiscal','625':'Actividades Empresariales con ingresos a través de Plataformas Tecnológicas','626':'Régimen Simplificado de Confianza'};
 const USOS={G03:'Gastos en general',G01:'Adquisición de mercancías',S01:'Sin efectos fiscales'};
 const s={conceptos:null,anunciantes:null,filtro:'todos',anunFiltro:'activos',editando:null,tipoEdicion:null,guardando:false};
 let foco=null;

 const btn=(t,a,extra='',p=false)=>'<button type="button" class="btn '+(p?'p ':'')+'" data-lc="'+a+'" '+extra+'>'+t+'</button>';
 const tag=(t,c='')=>'<span class="loTag '+c+'">'+e(t)+'</span>';
 const raiz=(h,v)=>'<div id="lcRoot" class="loRoot lcRoot" data-view="'+v+'">'+h+'</div>';
 const vacio=t=>'<p class="loVacio">'+e(t)+'</p>';
 const error=err=>{const m=String(err?.message||err||'');if(/lab_conceptos_lista|lab_anunciantes_lista|lab_concepto_guarda|lab_anunciante_guarda|PGRST202|Could not find the function/i.test(m+' '+(err?.code||'')))return 'Falta instalar el SQL 51 en Base de datos. Mientras tanto no se guarda nada.';return m||'No se pudo completar. Intenta otra vez.';};
 function partes(precio,iva,incluye){const p=n(precio),t=n(iva);if(incluye){const sub=Math.round(p/(1+t));return {sub,iva:p-sub,total:p};}const i=Math.round(p*t);return {sub:p,iva:i,total:p+i};}
 function precioTexto(c){return pesos(c.precio_centavos)+(c.precio_incluye_iva?' IVA incluido':' + IVA');}

 /* ---------------- Productos y servicios ---------------- */
 function conceptos(){
  const d=s.conceptos?.data,puede=!!d?.puede_editar;
  let h='<div class="loHead"><div><h1>Productos y servicios</h1><p>Lo que cobra Nuvoor y cómo sale en cada factura. Facturapi sólo timbra lo que se manda desde aquí.</p></div><div class="loActions">'+(puede?btn('Nuevo concepto','concepto-nuevo','',true):'')+'</div></div>';
  if(!s.conceptos)return raiz(h+vacio('Cargando los conceptos…'),'conceptos');
  if(s.conceptos.error)return raiz(h+'<div class="loError" role="alert">'+e(s.conceptos.error)+' '+btn('Reintentar','conceptos-carga')+'</div>','conceptos');
  if(!puede)h+='<div class="loAviso">Puedes consultarlos. Para cambiar una clave, un concepto o un precio necesitas permiso de facturación del dueño de Nuvoor.</div>';
  const filas=d.filas||[];
  const grupos=[['todos','Todos',()=>true],['suscripcion','Suscripciones',c=>c.tipo==='suscripcion'||c.tipo==='promocion'],['timbres','Timbres',c=>c.tipo==='timbres'],['publicidad','Publicidad',c=>c.tipo==='publicidad'],['global','Factura global',c=>c.tipo==='global'],['otro','Otros',c=>c.tipo==='otro']].filter(g=>g[0]==='todos'||filas.some(g[2]));
  const g=grupos.find(x=>x[0]===s.filtro)||grupos[0];
  h+='<div class="loTabs">'+grupos.map(x=>'<button type="button" data-lc="filtro" data-f="'+x[0]+'" aria-pressed="'+(x===g)+'">'+e(x[1])+' <small>'+filas.filter(x[2]).length+'</small></button>').join('')+'</div>';
  const lista=filas.filter(g[2]);
  const cuerpo=lista.length?'<div class="lcTabla"><table><thead><tr><th>Concepto en la factura</th><th>Clave SAT</th><th>Unidad</th><th>Precio</th><th>Serie</th><th></th></tr></thead><tbody>'+lista.map(c=>{
   const nom=CLAVES[c.clave_sat];
   return '<tr class="'+(c.activo?'':'lcApagado')+'"><td data-et="Concepto"><b>'+e(c.concepto)+'</b><small>'+e(TIPOS[c.tipo]||c.tipo)+(c.activo?'':' · Inactivo')+(c.nota?' · '+e(c.nota):'')+'</small></td>'+
    '<td data-et="Clave SAT"><b class="lcNum">'+e(c.clave_sat)+'</b><small>'+(nom?e(nom):'<span class="lcRevisar">Confirmar en el catálogo del SAT</span>')+'</small></td>'+
    '<td data-et="Unidad"><b class="lcNum">'+e(c.unidad_sat)+'</b><small>'+e(c.unidad_nombre||UNIDADES[c.unidad_sat]||'')+'</small></td>'+
    '<td data-et="Precio"><b class="lcNum">'+(c.tipo==='global'?'Varía':e(pesos(c.precio_centavos)))+'</b><small>'+(c.tipo==='global'?'El de cada pago':c.precio_incluye_iva?'IVA incluido':'+ IVA '+Math.round(n(c.iva)*100)+' %')+'</small></td>'+
    '<td data-et="Serie"><b class="lcNum">'+e(c.serie)+'</b></td>'+
    '<td class="lcAccion">'+btn(puede?'Editar':'Ver','concepto','data-id="'+e(c.id)+'"')+'</td></tr>';
  }).join('')+'</tbody></table></div>':vacio('No hay conceptos en este grupo.');
  h+='<section class="loPanel">'+cuerpo+'</section>';
  h+='<p class="loNota">Un cambio aplica a las facturas que salgan después. Las ya emitidas no cambian: si alguna salió mal, se cancela y se vuelve a emitir. Cada cambio queda en la bitácora con quién lo hizo y cuándo. Aprobado por la contadora el 7 de diciembre de 2026; si el SAT pide algo distinto, se corrige aquí.</p>';
  return raiz(h,'conceptos');
 }
 function fichaConcepto(c,puede){
  const nuevo=!c.id,dis=puede?'':' disabled';
  const opt=(o,v)=>Object.entries(o).map(([k,t])=>'<option value="'+e(k)+'"'+(k===v?' selected':'')+'>'+e(t)+'</option>').join('');
  const unidad=c.unidad_sat||'E48',otraUnidad=!UNIDADES[unidad];
  return '<form class="lcForm" id="lcForm" novalidate>'+
   '<label class="lcAncho">Concepto en la factura<textarea id="lc_concepto" rows="2" maxlength="1000"'+dis+'>'+e(c.concepto||'')+'</textarea><small>Tal como lo verá tu cliente. La facturación le agrega el periodo (por ejemplo «diciembre 2026»).</small></label>'+
   '<label>Tipo<select id="lc_tipo"'+dis+'>'+opt(TIPOS,c.tipo||'suscripcion')+'</select></label>'+
   '<label>Serie<input id="lc_serie" maxlength="5" value="'+e(c.serie||'N')+'" autocomplete="off"'+dis+'><small>N suscripciones · T timbres · P publicidad · G global</small></label>'+
   '<label>Clave SAT del producto o servicio<input id="lc_clave_sat" inputmode="numeric" maxlength="8" value="'+e(c.clave_sat||'')+'" autocomplete="off"'+dis+'><small id="lc_clave_nombre"></small></label>'+
   '<label>Unidad SAT<select id="lc_unidad"'+dis+'>'+opt(Object.fromEntries(Object.entries(UNIDADES).map(([k,v])=>[k,k+' · '+v])),otraUnidad?'otra':unidad)+'<option value="otra"'+(otraUnidad?' selected':'')+'>Otra…</option></select><input id="lc_unidad_otra" maxlength="3" placeholder="Clave de unidad" value="'+(otraUnidad?e(unidad):'')+'"'+(otraUnidad?'':' hidden')+dis+'></label>'+
   '<label>Precio en pesos<input id="lc_precio" inputmode="decimal" value="'+e((n(c.precio_centavos)/100).toFixed(2))+'"'+dis+'></label>'+
   '<label>IVA<select id="lc_iva"'+dis+'>'+[['0.16','16 %'],['0.08','8 %'],['0','0 %']].map(([v,t])=>'<option value="'+v+'"'+(Number(v)===n(c.iva??0.16)?' selected':'')+'>'+t+'</option>').join('')+'</select></label>'+
   '<label class="lcCheck lcAncho"><input type="checkbox" id="lc_incluye"'+(c.precio_incluye_iva!==false?' checked':'')+dis+'> El precio ya incluye IVA</label>'+
   '<p class="lcAncho lcVista" id="lc_vista"></p>'+
   '<label class="lcAncho">Nota interna<input id="lc_nota" maxlength="500" value="'+e(c.nota||'')+'"'+dis+'></label>'+
   '<label class="lcCheck lcAncho"><input type="checkbox" id="lc_activo"'+(c.activo!==false?' checked':'')+dis+'> Activo: la facturación lo puede usar</label>'+
   '<div class="loActions lcAncho">'+(puede?btn(nuevo?'Agregar concepto':'Guardar cambios','concepto-guarda','',true):'')+btn(puede?'Cancelar':'Cerrar','cerrar')+'</div></form>';
 }
 function vistaConcepto(){
  const clave=(q('#lc_clave_sat')?.value||'').trim(),nom=q('#lc_clave_nombre');
  if(nom)nom.innerHTML=/^\d{8}$/.test(clave)?(CLAVES[clave]?'✓ '+e(CLAVES[clave]):'<span class="lcRevisar">No está en las claves revisadas: confírmala en el catálogo del SAT antes de facturar.</span>'):'Son 8 números, por ejemplo 81112106.';
  const un=q('#lc_unidad');if(un)q('#lc_unidad_otra').hidden=un.value!=='otra';
  const v=q('#lc_vista');if(!v)return;
  const cent=Math.round(Number(String(q('#lc_precio').value).replace(/[$,\s]/g,''))*100);
  if(!Number.isFinite(cent)||cent<0){v.textContent='Escribe el precio con números, por ejemplo 199 o 1500.';return;}
  const p=partes(cent,Number(q('#lc_iva').value),q('#lc_incluye').checked);
  v.textContent='Así sale en la factura: subtotal '+pesos(p.sub)+' · IVA '+pesos(p.iva)+' · total '+pesos(p.total)+'.';
 }
 function datosConcepto(){
  const precio=Number(String(q('#lc_precio').value).replace(/[$,\s]/g,''));
  const unidad=q('#lc_unidad').value==='otra'?q('#lc_unidad_otra').value.trim().toUpperCase():q('#lc_unidad').value;
  const d={concepto:q('#lc_concepto').value.trim(),tipo:q('#lc_tipo').value,serie:q('#lc_serie').value.trim().toUpperCase(),clave_sat:q('#lc_clave_sat').value.trim(),unidad_sat:unidad,unidad_nombre:UNIDADES[unidad]||unidad,precio_centavos:Math.round(precio*100),iva:Number(q('#lc_iva').value),precio_incluye_iva:q('#lc_incluye').checked,nota:q('#lc_nota').value.trim(),activo:q('#lc_activo').checked};
  if(d.concepto.length<3)throw new Error('Escribe el concepto tal como debe salir en la factura.');
  if(!/^\d{8}$/.test(d.clave_sat))throw new Error('La clave SAT lleva 8 números, por ejemplo 81112106.');
  if(!/^[A-Z0-9]{1,3}$/.test(d.unidad_sat))throw new Error('La unidad SAT es una clave corta, por ejemplo E48.');
  if(!/^[A-Z]{1,5}$/.test(d.serie))throw new Error('La serie lleva de 1 a 5 letras, por ejemplo N.');
  if(!Number.isFinite(precio)||precio<0||precio>1000000)throw new Error('Escribe el precio en pesos, entre 0 y 1,000,000.');
  return d;
 }

 /* ---------------- Anunciantes ---------------- */
 const tarifaTexto=a=>a.tarifa==='cortesia'?'Cortesía':(a.tarifa==='lista'?'Lista':'Lanzamiento')+' · '+pesos(a.precio_centavos)+' + IVA por giro al mes';
 const fiscalCompleto=a=>!!(a.razon_social&&a.rfc&&a.regimen&&a.cp);
 function precioDe(clave){const c=(s.conceptos?.data?.filas||[]).find(x=>x.clave===clave&&x.activo);return c?n(c.precio_centavos):null;}
 function anunciantes(){
  let h='<div class="loHead"><div><h1>Anunciantes</h1><p>Quién paga cada espacio, en qué sistemas sale, su tarifa y sus datos para facturar.</p></div><div class="loActions">'+btn('Nuevo anunciante','anunciante-nuevo','',true)+'</div></div>';
  if(!s.anunciantes)return raiz(h+vacio('Cargando a los anunciantes…'),'anunciantes');
  if(s.anunciantes.error)return raiz(h+'<div class="loError" role="alert">'+e(s.anunciantes.error)+' '+btn('Reintentar','anunciantes-carga')+'</div>','anunciantes');
  const d=s.anunciantes.data,filas=d.filas||[],activos=filas.filter(a=>a.activo),tope=n(d.tope)||TOPE,cupo=d.cupo||{};
  const mensual=activos.reduce((t,a)=>t+n(a.precio_centavos)*(a.giros||[]).length,0);
  const giros=[...new Set([...Object.keys(GIROS),...Object.keys(cupo)])];
  const libres=giros.reduce((t,g)=>t+Math.max(0,tope-n(cupo[g])),0);
  h+='<div class="loMetrics">'+[['Activos',activos.length,filas.length-activos.length?filas.length-activos.length+' en pausa':'Todos al corriente'],['Ingreso al mes',pesos(mensual),'Más IVA, con las tarifas pactadas'],['Lugares libres',libres,'De '+(tope*giros.length)+' en '+giros.length+' sistemas'],['Sin datos fiscales',activos.filter(a=>a.pide_factura&&!fiscalCompleto(a)).length,'Piden factura y les falta algo']].map(x=>'<div><span>'+e(x[0])+'</span><b>'+e(x[1])+'</b><small>'+e(x[2])+'</small></div>').join('')+'</div>';
  h+='<section class="loPanel"><header><h2>Lugares por sistema</h2><p>Hasta '+tope+' anunciantes activos en cada uno, y uno solo por categoría.</p></header><div class="lcCupos">'+giros.map(g=>{const o=n(cupo[g]);return '<div><span>'+e(giroNombre(g))+'</span><b class="lcNum">'+o+' de '+tope+'</b><i role="img" aria-label="'+o+' de '+tope+' lugares ocupados"><em style="width:'+Math.min(100,Math.round(o/tope*100))+'%"></em></i></div>';}).join('')+'</div></section>';
  h+='<div class="loTabs">'+[['activos','Activos',activos.length],['todos','Todos',filas.length]].map(x=>'<button type="button" data-lc="anun-filtro" data-f="'+x[0]+'" aria-pressed="'+(s.anunFiltro===x[0])+'">'+x[1]+' <small>'+x[2]+'</small></button>').join('')+'</div>';
  const lista=s.anunFiltro==='todos'?filas:activos;
  h+='<section class="loPanel">'+(lista.length?'<div class="lcAnunciantes">'+lista.map(a=>{
   const fiscal=!a.pide_factura?tag('No pide factura'):fiscalCompleto(a)?tag('Datos fiscales completos','loGood'):tag('Faltan datos fiscales','loWarn');
   const anun=n(a.anuncios)?tag(n(a.anuncios)+' anuncio'+(n(a.anuncios)===1?'':'s')+' · '+n(a.al_aire)+' al aire',n(a.al_aire)?'loGood':''):tag('Sin anuncios con este nombre','loWarn');
   return '<article class="'+(a.activo?'':'lcApagado')+'"><div class="loCrece"><h3>'+e(a.nombre)+(a.activo?'':' · en pausa')+'</h3><p>'+(a.categoria?e(a.categoria)+' · ':'')+e((a.giros||[]).map(giroNombre).join(', ')||'Sin sistema')+'</p><p class="lcNum">'+e(tarifaTexto(a))+(a.precio_hasta?' · precio respetado hasta '+e(fecha(a.precio_hasta)):'')+(a.desde||a.hasta?' · vigencia '+e(fecha(a.desde)||'…')+' al '+e(fecha(a.hasta)||'…'):'')+'</p><div class="loActions">'+fiscal+anun+'</div></div><div class="loActions">'+btn('Editar','anunciante','data-id="'+e(a.id)+'"')+'</div></article>';
  }).join('')+'</div>':vacio(s.anunFiltro==='todos'?'Todavía no hay anunciantes. Agrega el primero con «Nuevo anunciante».':'No hay anunciantes activos.'))+'</section>';
  h+='<p class="loNota">Un anuncio de Publicidad se liga a su anunciante cuando su campo «Anunciante» dice exactamente el mismo nombre. Tarifas: lanzamiento '+pesos(precioDe('publicidad_lanzamiento')??150000)+' y lista '+pesos(precioDe('publicidad_lista')??500000)+' más IVA, por sistema y por mes; se cambian en Productos y servicios.</p>';
  return raiz(h,'anunciantes');
 }
 function fichaAnunciante(a){
  const nuevo=!a.id,cupo=s.anunciantes?.data?.cupo||{},tope=n(s.anunciantes?.data?.tope)||TOPE;
  const giros=[...new Set([...Object.keys(GIROS),...Object.keys(cupo),...(a.giros||[])])];
  const opt=(o,v,vacio)=>(vacio?'<option value="">'+vacio+'</option>':'')+Object.entries(o).map(([k,t])=>'<option value="'+e(k)+'"'+(k===v?' selected':'')+'>'+e(k+' · '+t)+'</option>').join('');
  return '<form class="lcForm" id="lcForm" novalidate>'+
   '<h3 class="lcAncho">Datos comerciales</h3>'+
   '<label>Nombre<input id="la_nombre" maxlength="120" value="'+e(a.nombre||'')+'" autocomplete="off"><small>El mismo que pones en «Anunciante» de cada anuncio.</small></label>'+
   '<label>Categoría<input id="la_categoria" maxlength="60" value="'+e(a.categoria||'')+'" placeholder="Tintas, Playeras, Bebidas…"><small>Sólo un anunciante por categoría en cada sistema.</small></label>'+
   '<label>Contacto<input id="la_contacto" maxlength="120" value="'+e(a.contacto||'')+'"></label>'+
   '<label>Teléfono<input id="la_telefono" maxlength="40" inputmode="tel" value="'+e(a.telefono||'')+'"></label>'+
   '<label class="lcAncho">Correo<input id="la_correo" type="email" maxlength="160" value="'+e(a.correo||'')+'"></label>'+
   '<h3 class="lcAncho">Dónde sale</h3>'+
   '<div class="lcGiros lcAncho">'+giros.map(g=>{const mio=(a.giros||[]).includes(g)&&a.activo!==false,o=n(cupo[g])-(mio?1:0),lleno=o>=tope;return '<label class="lcCheck"><input type="checkbox" data-giro="'+e(g)+'"'+((a.giros||[]).includes(g)?' checked':'')+'> '+e(giroNombre(g))+' <small>'+(lleno&&!mio?'lleno':o+' de '+tope)+'</small></label>';}).join('')+'</div>'+
   '<h3 class="lcAncho">Tarifa</h3>'+
   '<label>Tarifa<select id="la_tarifa">'+[['lanzamiento','Lanzamiento'],['lista','Lista'],['cortesia','Cortesía']].map(([k,t])=>'<option value="'+k+'"'+(k===(a.tarifa||'lanzamiento')?' selected':'')+'>'+t+'</option>').join('')+'</select></label>'+
   '<label>Precio por sistema al mes, más IVA<input id="la_precio" inputmode="decimal" value="'+e((n(a.precio_centavos??precioDe('publicidad_lanzamiento')??150000)/100).toFixed(2))+'"></label>'+
   '<label>Desde<input id="la_desde" type="date" value="'+e(a.desde||'')+'"></label>'+
   '<label>Hasta<input id="la_hasta" type="date" value="'+e(a.hasta||'')+'"></label>'+
   '<label class="lcAncho" id="la_respeta_et">Precio respetado hasta<input id="la_precio_hasta" type="date" value="'+e(a.precio_hasta||'')+'"><small>En lanzamiento, 6 meses desde el inicio si lo dejas vacío.</small></label>'+
   '<p class="lcAncho lcVista" id="la_vista"></p>'+
   '<h3 class="lcAncho">Facturación</h3>'+
   '<label class="lcCheck lcAncho"><input type="checkbox" id="la_pide"'+(a.pide_factura!==false?' checked':'')+'> Pide factura (si no, su pago entra en la global del mes)</label>'+
   '<div class="lcFiscal lcAncho" id="la_fiscal">'+
    '<label class="lcAncho">Razón social, como en su constancia<input id="la_razon" maxlength="300" value="'+e(a.razon_social||'')+'" autocomplete="off"><small>Sin «S.A. de C.V.» ni otro régimen societario.</small></label>'+
    '<label>RFC<input id="la_rfc" maxlength="13" value="'+e(a.rfc||'')+'" autocomplete="off"></label>'+
    '<label>Código postal fiscal<input id="la_cp" maxlength="5" inputmode="numeric" value="'+e(a.cp||'')+'"></label>'+
    '<label>Régimen fiscal<select id="la_regimen">'+opt(REGIMENES,a.regimen||'','Elige el régimen')+'</select></label>'+
    '<label>Uso del CFDI<select id="la_uso">'+opt(USOS,a.uso_cfdi||'G03')+'</select></label>'+
   '</div>'+
   '<label class="lcAncho">Notas<textarea id="la_notas" rows="2" maxlength="1000">'+e(a.notas||'')+'</textarea></label>'+
   '<label class="lcCheck lcAncho"><input type="checkbox" id="la_activo"'+(a.activo!==false?' checked':'')+'> Activo: ocupa su lugar en los sistemas elegidos</label>'+
   '<div class="loActions lcAncho">'+btn(nuevo?'Agregar anunciante':'Guardar cambios','anunciante-guarda','',true)+btn('Cancelar','cerrar')+'</div></form>';
 }
 function vistaAnunciante(){
  const v=q('#la_vista');if(!v)return;
  const t=q('#la_tarifa').value,giros=[...doc().querySelectorAll('[data-giro]:checked')].length;
  q('#la_precio').disabled=t==='cortesia';q('#la_respeta_et').hidden=t!=='lanzamiento';
  q('#la_fiscal').hidden=!q('#la_pide').checked;
  const cent=t==='cortesia'?0:Math.round(Number(String(q('#la_precio').value).replace(/[$,\s]/g,''))*100);
  if(!Number.isFinite(cent)||cent<0){v.textContent='Escribe el precio con números, por ejemplo 1500.';return;}
  const sub=cent*giros,iva=Math.round(sub*0.16);
  v.textContent=giros?'Al mes: '+pesos(cent)+' × '+giros+' sistema'+(giros===1?'':'s')+' = '+pesos(sub)+' + IVA '+pesos(iva)+' = '+pesos(sub+iva)+'.':'Elige al menos un sistema donde saldrá.';
 }
 function datosAnunciante(){
  const precio=Number(String(q('#la_precio').value).replace(/[$,\s]/g,''));
  const d={nombre:q('#la_nombre').value.trim(),categoria:q('#la_categoria').value.trim(),contacto:q('#la_contacto').value.trim(),telefono:q('#la_telefono').value.trim(),correo:q('#la_correo').value.trim(),
   giros:[...doc().querySelectorAll('[data-giro]:checked')].map(x=>x.dataset.giro),tarifa:q('#la_tarifa').value,precio_centavos:Math.round(precio*100),
   desde:q('#la_desde').value||null,hasta:q('#la_hasta').value||null,precio_hasta:q('#la_precio_hasta').value||null,pide_factura:q('#la_pide').checked,
   razon_social:q('#la_razon').value.trim(),rfc:q('#la_rfc').value.trim().toUpperCase(),cp:q('#la_cp').value.trim(),regimen:q('#la_regimen').value,uso_cfdi:q('#la_uso').value,notas:q('#la_notas').value.trim(),activo:q('#la_activo').checked};
  if(d.nombre.length<2)throw new Error('Escribe el nombre del anunciante.');
  if(d.activo&&!d.giros.length)throw new Error('Elige al menos un sistema donde saldrá su publicidad.');
  if(d.tarifa!=='cortesia'&&(!Number.isFinite(precio)||precio<0||precio>1000000))throw new Error('Escribe el precio en pesos, entre 0 y 1,000,000.');
  if(d.desde&&d.hasta&&d.hasta<d.desde)throw new Error('La fecha de fin es antes de la de inicio.');
  if(d.correo&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.correo))throw new Error('Revisa el correo.');
  if(d.pide_factura){
   if(d.rfc&&!/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/.test(d.rfc))throw new Error('El RFC no tiene el formato correcto: 12 caracteres si es empresa, 13 si es persona.');
   if(d.cp&&!/^\d{5}$/.test(d.cp))throw new Error('El código postal lleva 5 números.');
   if(/\bS\.?\s?A\.?\s+DE\s+C\.?\s?V\.?/i.test(d.razon_social))throw new Error('Quita «S.A. de C.V.» de la razón social: en CFDI 4.0 va como en la constancia, sin el régimen societario.');
  }
  return d;
 }

 /* ---------------- ventana, carga y eventos ---------------- */
 function cierra(limpia=true){q('#lcModal')?.remove();doc()?.body.classList.remove('loModalAbierto');if(limpia){s.editando=null;if(foco?.isConnected)foco.focus();}}
 function abre(titulo,cuerpo){cierra(false);foco=doc().activeElement;const m=doc().createElement('div');m.id='lcModal';m.innerHTML='<section class="lcDialogo" role="dialog" aria-modal="true" aria-labelledby="lcTitulo"><header><h2 id="lcTitulo">'+e(titulo)+'</h2>'+btn('Cerrar','cerrar')+'</header><div class="lcCuerpo">'+cuerpo+'</div><p id="lcMensaje" role="alert"></p></section>';doc().body.append(m);doc().body.classList.add('loModalAbierto');(m.querySelector('input:not([disabled]),textarea:not([disabled])')||m.querySelector('button')).focus();}
 function mensaje(t){const p=q('#lcMensaje');if(p)p.textContent=t;else if(typeof w.aviso==='function')w.aviso(t);}
 function puente(){const p=w.__labCatalogo;if(!p)throw new Error('El Lab no tiene conexión con la base.');return p;}
 function repinta(v){const r=q('#lcRoot');if(!r||r.dataset.view!==v)return;r.outerHTML=v==='conceptos'?conceptos():anunciantes();}
 function cuentaNav(){const b=q('#n_anunciantes');if(b&&s.anunciantes?.data)b.textContent=(s.anunciantes.data.filas||[]).filter(a=>a.activo).length;}
 async function cargaConceptos(){try{s.conceptos={data:await puente().conceptos()};}catch(err){s.conceptos={error:error(err)};}repinta('conceptos');repinta('anunciantes');}
 async function cargaAnunciantes(){try{s.anunciantes={data:await puente().anunciantes()};}catch(err){s.anunciantes={error:error(err)};}cuentaNav();repinta('anunciantes');}
 async function montar(v){if(v==='conceptos'&&!s.conceptos)await cargaConceptos();if(v==='anunciantes'){if(!s.conceptos)cargaConceptos();if(!s.anunciantes)await cargaAnunciantes();}}
 function abreConcepto(id){
  const d=s.conceptos?.data;if(!d)return;const puede=!!d.puede_editar;
  const c=id?(d.filas||[]).find(x=>String(x.id)===String(id)):{tipo:'suscripcion',serie:'N',clave_sat:'81112106',unidad_sat:'E48',precio_centavos:0,iva:0.16,precio_incluye_iva:true,activo:true};if(!c)return;
  s.editando=c;s.tipoEdicion='concepto';abre(id?(puede?'Editar concepto':'Concepto'):'Nuevo concepto',fichaConcepto(c,puede));vistaConcepto();
 }
 function abreAnunciante(id){
  const d=s.anunciantes?.data;if(!d)return;
  const a=id?(d.filas||[]).find(x=>String(x.id)===String(id)):{tarifa:'lanzamiento',precio_centavos:precioDe('publicidad_lanzamiento')??150000,giros:[],activo:true,pide_factura:true,uso_cfdi:'G03'};if(!a)return;
  s.editando=a;s.tipoEdicion='anunciante';abre(id?'Editar anunciante':'Nuevo anunciante',fichaAnunciante(a));vistaAnunciante();
 }
 async function guarda(tipo,b){
  if(s.guardando)return;let datos;
  try{datos=tipo==='concepto'?datosConcepto():datosAnunciante();}catch(err){mensaje(err.message);return;}
  s.guardando=true;b.disabled=true;const texto=b.textContent;b.textContent='Guardando…';
  try{
   const ed=s.editando||{};
   if(tipo==='concepto'){await puente().guardaConcepto(ed.id||null,datos,ed.actualizado||null);cierra();await cargaConceptos();}
   else{await puente().guardaAnunciante(ed.id||null,datos,ed.actualizado||null);cierra();await cargaAnunciantes();}
   if(typeof w.aviso==='function')w.aviso(tipo==='concepto'?'Concepto guardado. Aplica a las facturas que salgan después.':'Anunciante guardado.');
  }catch(err){mensaje(error(err));if(b.isConnected){b.disabled=false;b.textContent=texto;}}
  finally{s.guardando=false;}
 }
 async function clic(ev){
  const b=ev.target.closest('[data-lc]');if(!b)return;ev.preventDefault();const a=b.dataset.lc;
  if(a==='cerrar')cierra();
  if(a==='filtro'){s.filtro=b.dataset.f;repinta('conceptos');}
  if(a==='anun-filtro'){s.anunFiltro=b.dataset.f;repinta('anunciantes');}
  if(a==='conceptos-carga'){s.conceptos=null;repinta('conceptos');await cargaConceptos();}
  if(a==='anunciantes-carga'){s.anunciantes=null;repinta('anunciantes');await cargaAnunciantes();}
  if(a==='concepto')abreConcepto(b.dataset.id);
  if(a==='concepto-nuevo')abreConcepto(null);
  if(a==='anunciante')abreAnunciante(b.dataset.id);
  if(a==='anunciante-nuevo')abreAnunciante(null);
  if(a==='concepto-guarda')await guarda('concepto',b);
  if(a==='anunciante-guarda')await guarda('anunciante',b);
 }
 if(doc()){
  doc().addEventListener('click',ev=>{if(ev.target===q('#lcModal')){cierra();return;}clic(ev).catch(err=>mensaje(error(err)));});
  doc().addEventListener('input',ev=>{if(!ev.target.closest('#lcModal'))return;if(s.tipoEdicion==='concepto')vistaConcepto();else vistaAnunciante();});
  doc().addEventListener('change',ev=>{
   if(!ev.target.closest('#lcModal'))return;
   if(ev.target.id==='la_tarifa'){const p=precioDe(ev.target.value==='lista'?'publicidad_lista':'publicidad_lanzamiento');if(p!=null&&ev.target.value!=='cortesia')q('#la_precio').value=(p/100).toFixed(2);}
   if(s.tipoEdicion==='concepto')vistaConcepto();else vistaAnunciante();
  });
  doc().addEventListener('submit',ev=>{if(ev.target.id==='lcForm')ev.preventDefault();});
  doc().addEventListener('keydown',ev=>{const m=q('#lcModal');if(!m)return;if(ev.key==='Escape'){ev.preventDefault();ev.stopPropagation();cierra();}if(ev.key==='Tab'){const nodes=[...m.querySelectorAll('button:not([disabled]),input:not([disabled]):not([hidden]),select:not([disabled]),textarea:not([disabled])')].filter(x=>x.getClientRects().length);const first=nodes[0],last=nodes.at(-1);if(ev.shiftKey&&doc().activeElement===first){ev.preventDefault();last?.focus();}else if(!ev.shiftKey&&doc().activeElement===last){ev.preventDefault();first?.focus();}}},true);
 }
 w.NuvoorLabCatalogo={conceptos,anunciantes,montar,partes,_estado:s};
})(typeof window==='undefined'?globalThis:window);
