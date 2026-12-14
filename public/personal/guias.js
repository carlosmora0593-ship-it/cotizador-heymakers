/* Personal · guías visuales (Imprenta, Restaurant y Store).
   Un solo archivo para los tres: pone, arriba de cada pestaña de Personal, el botón «? Guía visual» y una tarjeta
   que explica en palabras sencillas qué se hace ahí. Funciona con los dos paneles que existen hoy:
     · el compartido (personal/panel.js: #np-<pestaña>, Imprenta y Store);
     · el del Restaurant (restaurante/personal-panel.js: #personalPanel_<pestaña>).
   Los nombres de las áreas se toman del giro (NuvoorSemana.producto). Los paneles le avisan su estado con
   NuvoorPersonalGuias.estado({...}) para el checklist y la cobertura de hoy. No cambia datos ni permisos. */
(()=>{'use strict';
 if(window.NuvoorPersonalGuias)return;
 const TABS=['resumen','equipo','asistencias','horarios','prenomina','sucursales'];
 const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const clave=()=>ES.producto||(/\/restaurante\//.test(location.pathname)?'restaurant':/\/tiendita\//.test(location.pathname)?'tiendita':'taller');
 const puestos=()=>{try{return window.NuvoorSemana.producto(clave()).puestos}catch(e){return {gerencia:'Gerencia y caja',servicio:'Servicio',cocina:'Cocina'}}};
 const panelDe=t=>document.getElementById('np-'+t)||document.getElementById('personalPanel_'+t);
 const botonDe=t=>document.querySelector('[data-np-tab="'+t+'"]')||document.querySelector('[data-personal-tab="'+t+'"]');
 const va=t=>{const b=botonDe(t);if(b)b.click()};
 const ico=d=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+d+'</svg>';
 const IC={
  resumen:'<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  equipo:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M17 5a3.2 3.2 0 0 1 0 6M21.5 20a5.5 5.5 0 0 0-3.5-5"/>',
  asistencias:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  horarios:'<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  prenomina:'<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 12h.01M18 12h.01"/>',
  sucursales:'<path d="M3 21V9l9-6 9 6v12"/><path d="M9 21v-7h6v7"/>',
  ok:'<path d="M5 12.5l4.2 4.2L19 7"/>',flecha:'<path d="M5 12h14M13 6l6 6-6 6"/>'
 };
 const ES={producto:null,personas:null,sinPin:null,turnos:null,checadas:null,terminal:null,cobertura:null};
 function estado(x){Object.assign(ES,x||{});refresca()}

 /* ---------- contenido de cada pestaña ---------- */
 function contenido(t){
  const P=puestos(),giro=clave();
  const areas=Object.values(P).join(' · ');
  const C={
   resumen:{titulo:'Así empieza Personal',texto:'Tres pasos y tu equipo ya checa y ve sus horarios. Lo que ya hiciste se marca solo.',
    pasos:true,accion:null},
   equipo:{titulo:'Tu equipo y su acceso',texto:'Aquí das de alta a cada persona, le pones su puesto y su PIN. Con el PIN entra y checa; sin PIN no puede.',
    puntos:['Cada persona trabaja en un área: '+areas+'.','El PIN son 4 números que sólo ella sabe. Si lo olvida, le pones otro.','Puedes invitarla por correo para que entre desde su celular.'],
    accion:{txt:'Ir a Asistencias',ir:'asistencias'}},
   asistencias:{titulo:'Cómo checa tu gente',texto:'Cada día es igual de simple: la persona marca al llegar y al irse. Tú ves quién está dentro en el momento.',
    flujo:true,puntos:['Se checa con el PIN en el reloj checador.','Si alguien olvida marcar la salida, el día queda «abierto» hasta que lo corrijas.','Las checadas alimentan la prenómina.'],
    accion:{txt:'Ver Horarios',ir:'horarios'}},
   horarios:{titulo:'La semana de un vistazo',texto:'Cada área tiene su color. Publica la semana para que cada quien vea cuándo le toca.',
    colores:true,puntos:['Un turno necesita hora de entrada y de salida distintas: no se guardan turnos de 0 horas.','Una persona no puede tener dos turnos a la misma hora.','Cuando publicas, tu equipo ve su horario.'],
    accion:{txt:'Ir a Prenómina',ir:'prenomina'}},
   prenomina:{titulo:'Cuánto toca pagar esta semana',texto:'Se calcula con las horas que cada persona checó y el sueldo guardado en su perfil. Es una estimación para revisar, no un recibo oficial.',
    puntos:['Horas y días salen de las checadas cerradas.','Si falta el sueldo de alguien, aparece como pendiente.','Revísala antes de pagar y corrige lo que haga falta en Asistencias.'],
    accion:{txt:'Revisar Asistencias',ir:'asistencias'}},
   sucursales:{titulo:'Tus sucursales y tu plan',texto:'Cada sucursal es un negocio con su propio equipo y horarios. Tu plan decide cuántas puedes tener bajo el mismo RFC.',
    plan:true,puntos:['Los datos de Personal pertenecen a la sucursal que tienes abierta.','Cambia de sucursal desde el menú de tu cuenta.'],
    accion:{txt:'Volver al Resumen',ir:'resumen'}}
  };
  return C[t];
 }
 const PASOS=[['1','Equipo y PIN','Da de alta a tu gente y ponles su PIN.','equipo'],['2','Publicar horarios','Arma la semana y publícala.','horarios'],['3','Reloj checador','Que tu equipo marque entrada y salida.','asistencias']];
 const hechoPaso=i=>i===0?(ES.personas!=null?(ES.personas>0&&ES.sinPin!==true):null):i===1?(ES.turnos!=null?ES.turnos>0:null):(ES.checadas!=null?(ES.checadas>0||ES.terminal===true):null);

 function html(t){
  const c=contenido(t);if(!c)return '';
  const P=puestos();let extra='';
  if(c.pasos)extra='<ol class="pgPasos">'+PASOS.map(([n,tt,d,ir],i)=>{const h=hechoPaso(i);
   /* Sin datos todavía (p. ej. el celular aún no recibe la respuesta) no se afirma que falte algo. */
   if(h===null)return '<li><span class="pgBola">…</span><div><b>'+tt+'</b><small>Comprobando lo que ya tienes…</small></div><button type="button" class="pgIr" disabled>…</button></li>';
   return '<li class="'+(h?'hecho':'')+'"><span class="pgBola">'+(h?ico(IC.ok):n)+'</span><div><b>'+tt+'</b><small>'+d+'</small></div><button type="button" class="pgIr" data-pg-ir="'+ir+'">'+(h?'Revisar':'Hacer')+'</button></li>'}).join('')+'</ol>';
  if(c.flujo)extra='<div class="pgFlujo" aria-label="Flujo del día"><span class="pgPaso"><i>1</i>Entrada</span><span class="pgFl">'+ico(IC.flecha)+'</span><span class="pgPaso pgFut" title="Todavía no se registra"><i>·</i>Comida y regreso<small>próximamente</small></span><span class="pgFl">'+ico(IC.flecha)+'</span><span class="pgPaso"><i>2</i>Salida</span></div>';
  if(c.colores)extra='<div class="pgLeyenda">'+Object.entries(P).map(([k,v])=>'<span class="pgChip" data-puesto="'+k+'">'+esc(v)+'</span>').join('')+'</div>';
  if(c.plan)extra='<div class="pgPlanes"><div><b>Maker</b><span>1 sucursal</span></div><div><b>Pro Multisucursal</b><span>hasta 4 sucursales, mismo RFC</span></div></div>';
  return '<div class="pgCuerpo"><span class="pgIco">'+ico(IC[t])+'</span><div class="pgTxt"><h3>'+esc(c.titulo)+'</h3><p>'+esc(c.texto)+'</p>'+extra+
   (c.puntos?'<ul>'+c.puntos.map(p=>'<li>'+esc(p)+'</li>').join('')+'</ul>':'')+
   (c.accion?'<button type="button" class="pgAccion" data-pg-ir="'+c.accion.ir+'">'+esc(c.accion.txt)+ico(IC.flecha)+'</button>':'')+'</div></div>';
 }
 const clavLS=t=>'nuvoor_pg_guia_'+t;
 const abierta=t=>{try{const v=localStorage.getItem(clavLS(t));return v==null?t==='resumen':v==='1'}catch(e){return t==='resumen'}};
 const guarda=(t,v)=>{try{localStorage.setItem(clavLS(t),v?'1':'0')}catch(e){}};

 /* ---------- cobertura de hoy (Resumen) ---------- */
 function coberturaHtml(){
  const cb=ES.cobertura;if(!cb)return '';
  const P=puestos();
  return '<div class="pgCobertura" aria-label="Cobertura de hoy"><h4>Cobertura de hoy</h4><div class="pgCobGrid">'+Object.keys(P).map(k=>{
   const s=cb[k]||'sin turnos',cls=s==='cubierto'?'ok':s==='sin asignar'?'warn':'gris',txt=s==='cubierto'?'Cubierto':s==='sin asignar'?'Sin asignar':'Sin turnos';
   return '<div class="pgCob" data-puesto="'+k+'"><span>'+esc(P[k])+'</span><b class="'+cls+'">'+txt+'</b></div>'}).join('')+'</div></div>';
 }

 /* ---------- inserta o actualiza ---------- */
 function asegura(t){
  const p=panelDe(t);if(!p)return;
  let g=p.querySelector(':scope > .pgGuia');
  if(!g){
   g=document.createElement('section');g.className='pgGuia';g.dataset.pg=t;
   g.innerHTML='<div class="pgFila"><button type="button" class="pgBtn" data-pg-toggle aria-expanded="false"><b>?</b> Guía visual</button></div><div class="pgCard" role="region" aria-label="Guía visual" hidden></div>'+(t==='resumen'?'<div class="pgCobWrap"></div>':'');
   p.prepend(g);
   const card=g.querySelector('.pgCard');card.innerHTML=html(t);
   const o=abierta(t);card.hidden=!o;g.querySelector('.pgBtn').setAttribute('aria-expanded',String(o));
  }
  return g;
 }
 function refresca(){
  for(const t of TABS){
   const g=asegura(t);if(!g)continue;
   const card=g.querySelector('.pgCard');
   if(t==='resumen'){
    const h=html(t);if(card.__h!==h){card.__h=h;card.innerHTML=h}
    const w=g.querySelector('.pgCobWrap'),c=coberturaHtml();if(w&&w.__h!==c){w.__h=c;w.innerHTML=c}
   }
  }
  semaforo();
 }
 /* Semáforo del costo laboral contra ventas (hoy sólo donde el panel ya trae el porcentaje). */
 function semaforo(){
  const n=document.querySelector('#personalCostoComparado .personalBudgetNumber');if(!n)return;
  const v=parseFloat(String(n.textContent).replace(/[^0-9.,]/g,'').replace(',','.'));if(!Number.isFinite(v))return;
  const nivel=v<=30?'verde':v<=35?'ambar':'rojo';
  if(n.dataset.semaforo!==nivel){n.dataset.semaforo=nivel;n.classList.add('pgSem');
   let l=n.parentElement.querySelector('.pgSemTxt');if(!l){l=document.createElement('p');l.className='pgSemTxt';n.after(l)}
   l.textContent=nivel==='verde'?'Va bien: hasta 30% de las ventas.':nivel==='ambar'?'Atención: entre 30% y 35% de las ventas.':'Alto: más del 35% de las ventas se va en personal.';}
 }

 document.addEventListener('click',e=>{
  const tg=e.target.closest&&e.target.closest('[data-pg-toggle]');
  if(tg){const g=tg.closest('.pgGuia'),card=g.querySelector('.pgCard'),abre=card.hidden;card.hidden=!abre;tg.setAttribute('aria-expanded',String(abre));guarda(g.dataset.pg,abre);return}
  const ir=e.target.closest&&e.target.closest('[data-pg-ir]');if(ir)va(ir.dataset.pgIr);
 });
 let plan=0;
 const obs=new MutationObserver(()=>{if(plan)return;plan=requestAnimationFrame(()=>{plan=0;refresca()})});
 const arranca=()=>{refresca();obs.observe(document.body,{childList:true,subtree:true})};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',arranca);else arranca();
 function cobertura(turnos,hoy){const o={};for(const k of Object.keys(puestos())){const l=(turnos||[]).filter(x=>x.fecha===hoy&&x.puesto===k);o[k]=!l.length?'sin turnos':l.every(x=>x.persona)?'cubierto':'sin asignar'}return o}
 window.NuvoorPersonalGuias={estado,refresca,cobertura};
})();
