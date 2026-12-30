/* Adaptadores de Imprenta y Store. La base confirma los permisos y las checadas. */
(function(){
  'use strict';
  const safe=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const tabs={resumen:'Resumen',equipo:'Equipo y acceso',asistencias:'Asistencias',horarios:'Horarios',prenomina:'Nómina',sucursales:'Sucursales'};
  /* 19 dic 2026 (Carlos): «quiero que sean botones más prácticos… después en esta área se pagarán nóminas directas».
     Las pestañas de texto en dos renglones se cambian por botones grandes con ícono, agrupados por lo que se hace:
     tu día (todos), tu equipo (administración) y pagos. «Pagar nómina» queda reservado, sin construir el pago.
     Cada botón conserva data-np-tab, así las guías y los atajos de otras pantallas siguen funcionando. */
  const svg=d=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+d+'</svg>';
  const ICONO={
    jornada:'<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 1.5M9 2h6"/>',
    checador:'<rect x="4" y="3" width="16" height="18" rx="2.5"/><path d="M8 8h3v3H8zM13 8h3M13 11h3M8 15h8M8 18h5"/>',
    equipo:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M17 5a3.2 3.2 0 0 1 0 6M21.5 20a5.5 5.5 0 0 0-3.5-5"/>',
    horarios:'<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    asistencias:'<path d="M9 11l3 3 8-8"/><path d="M20 12v6a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 18V6.5A2.5 2.5 0 0 1 6.5 4H15"/>',
    sucursales:'<path d="M3 21V9l9-6 9 6v12"/><path d="M9 21v-7h6v7"/>',
    prenomina:'<path d="M6 3h12v18l-3-2-3 2-3-2-3 2Z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
    pagar:'<rect x="2.5" y="6" width="19" height="13" rx="2"/><path d="M2.5 10h19M6.5 15h4"/>'
  };
  /* Carlos (19 dic, segunda vuelta): «Puedes hacerlo mejor visualmente». Arriba va un encabezado de color con lo
     importante del día (quién está en turno, turnos, nómina estimada) y las dos acciones del día; abajo, cada botón
     con su color. Paleta Nuvoor: índigo, cielo, tinta y lima, como la nueva entrada con ola. */
  const GRUPOS=[
    {id:'equipo',titulo:'Tu equipo',botones:[
      {tab:'equipo',titulo:'Equipo y acceso',nota:'Personas, PIN y permisos',icono:'equipo',tono:'indigo'},
      {tab:'horarios',titulo:'Horarios',nota:'Arma y publica la semana',icono:'horarios',tono:'cielo'},
      {tab:'asistencias',titulo:'Asistencias',nota:'Entradas y salidas',icono:'asistencias',tono:'menta'},
      {tab:'sucursales',titulo:'Sucursales',nota:'Tu negocio y tu plan',icono:'sucursales',tono:'tinta'}]},
    {id:'pagos',titulo:'Pagos',botones:[
      {tab:'prenomina',titulo:'Nómina',nota:'Cuánto toca pagar esta semana',icono:'prenomina',tono:'lavanda'},
      {pronto:true,titulo:'Pagar nómina',nota:'Paga a cada persona directo desde Nuvoor, con lo que marca su nómina.',icono:'pagar',tono:'lima'}]}
  ];
  function boton(b){
    const cuerpo='<span class="npTileIco">'+svg(ICONO[b.icono])+'</span><span class="npTileTxt"><b>'+b.titulo+'</b><small'+(b.tab?' data-np-meta="'+b.tab+'"':'')+'>'+b.nota+'</small></span>';
    if(b.pronto)return '<div class="npTile npPronto" data-tono="'+b.tono+'" data-np-pronto aria-disabled="true">'+cuerpo+'<span class="npTileAviso npTileAvisoPronto">Próximamente</span></div>';
    return '<button type="button" class="npTile" data-tono="'+b.tono+'" data-np-tab="'+b.tab+'" aria-controls="np-'+b.tab+'" aria-current="false">'+cuerpo+'<span class="npTileAviso" data-np-aviso="'+b.tab+'" hidden></span></button>';
  }
  const OLA='<svg class="npOla" viewBox="0 0 400 160" preserveAspectRatio="none" aria-hidden="true"><path d="M0 110C60 80 110 140 180 112S300 60 400 92V160H0Z"/><path d="M0 132C80 104 140 156 220 130S330 96 400 118V160H0Z"/></svg>';
  const zone='America/Mexico_City';
  const currency=new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'});
  const date=format=>new Intl.DateTimeFormat('es-MX',{timeZone:zone,...format});
  function hoy(){
    const parts=date({year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
    return ['year','month','day'].map(type=>parts.find(x=>x.type===type).value).join('-');
  }
  function stored(storage,key,make){
    try{
      const current=storage.getItem(key);
      if(current)return current;
      const next=make();
      storage.setItem(key,next);
      return next;
    }catch(_){return make();}
  }
  function records(headers,rows){
    if(!rows.length)return '<p class="npHint">Todavía no hay registros para esta semana.</p>';
    return '<div class="npTable"><table><thead><tr>'+headers.map(x=>'<th scope="col">'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  }
  function crear(api){
    const root=api.root;
    const config=NuvoorSemana.producto(api.producto);
    let token=null,controller=null,activacion=null,capacidad=null,schedule=null,activity=null,editor=null,lastLoad=0,lastState=null,timer=null,epoch=0,currentTab='resumen';
    let status,invitation,buttons,panels,gerenteServidor=false;let pinPedido=false;
    const namespace=()=>[api.usuario(),api.cuenta()].join('_');
    const scope=()=>!!(token&&api.cuenta()&&api.usuario()&&token.llave===namespace());
    const current=()=>scope()?capacidad:null;
    const active=()=>!!current();
    const admin=()=>Boolean(api.admin()&&gerenteServidor);
    const permMissing=e=>['PGRST202','42883'].includes(e?.code);
    function notify(message){
      if(status)status.textContent=message;
      api.notifica?.(message);
    }
    async function call(client,name,args){
      let r;
      try{
        /* 12 dic 2026: en el celular «Cargando Personal…» se quedaba para siempre si la respuesta nunca llegaba. */
        r=await Promise.race([client.rpc(name,args),new Promise((_,no)=>setTimeout(()=>{const e=Error('La conexión tardó demasiado.');e.sinConexion=true;no(e);},25000))]);
      }
      catch(error){error.sinConexion=error.sinConexion||error instanceof TypeError;throw error;}
      if(r.error){
        const e=Error(r.error.message||'No se pudo conectar con Personal.');
        e.missing=permMissing(r.error);
        e.sinConexion=!r.error.code||r.error.code==='PGRST000'||r.error.code==='PGRST001';
        throw e;
      }
      return r.data;
    }
    async function rpc(accion,datos={},name='rest_personal_fase1'){
      if(!scope())throw Error('La sesión cambió. Abre Personal de nuevo.');
      const use=token,generation=epoch;
      const r=await call(api.client(),name,{p_cuenta:use.cuenta,p_aparato:use.aparato,p_accion:accion,p_datos:{terminal:use.terminal,...datos}});
      if(token!==use||!scope()||epoch!==generation)throw Error('La sesión del negocio cambió.');
      if(name==='rest_personal_fase1'&&r?.semana)gerenteServidor=r.gerente===true;
      if(r&&typeof r.sinPin==='boolean'&&capacidad)capacidad.sinPin=r.sinPin;
      return r;
    }
    function limpiar(){
      epoch++;api.restaurarLegado?.();
      clearInterval(timer);controller?.abort();editor?.close();
      gerenteServidor=false;lastLoad=0;lastState=null;controller=null;schedule=null;activity=null;invitation=null;status=null;
      root.replaceChildren();
    }
    function reset(){
      limpiar();
      token=null;capacidad=null;activacion=null;
      root.hidden=true;api.alternar?.(false);
    }
    async function activar({actualizar=false}={}){
      const client=api.client(),cuenta=api.cuenta(),usuario=api.usuario();
      if(!client||!cuenta||!usuario){if(token)reset();return false;}
      const llave=namespace();
      if(token?.llave!==llave){
        reset();
        const aparato=stored(localStorage,'nuvoor_personal_device_'+llave,()=>crypto.randomUUID());
        const claveTerminal=stored(localStorage,'nuvoor_personal_terminal_'+llave,()=>crypto.randomUUID());
        token={cuenta,usuario,llave,aparato,terminal:claveTerminal,comprobado:false};
      }
      const use=token;
      if(activacion)return activacion;
      if(use.comprobado&&!actualizar)return active();
      const pending=(async()=>{
        try{
          const disponible=await call(client,'nuvoor_personal_disponible',{p_cuenta:cuenta});
          if(token!==use||!scope())return false;
          if(disponible!==true){use.comprobado=true;return false;}
          const preparado=(api.puedeChecar||api.admin)()?await call(client,'nuvoor_personal_preparar',{p_cuenta:cuenta,p_aparato:use.aparato}):{ok:true};
          if(token!==use||!scope()||preparado?.ok!==true)return false;
          use.comprobado=true;
          /* 12 dic 2026 (SQL 61): si el negocio usa el QR y hoy no has marcado entrada, se abre el escáner. Sin el SQL no hace nada. */
          try{if(window.NuvoorCheckin)NuvoorCheckin.guardia({client,cuenta,aparato:use.aparato,mensaje:api.notifica,negocio:api.negocio?.(),terminal:(api.puedeChecar||api.admin)()?use.terminal:null});}catch(_){}
          capacidad=preparado;
          root.hidden=false;
          api.alternar?.(true);
          return true;
        }catch(e){
          if(token===use&&e.missing)use.comprobado=true;
          return active();
        }
      })();
      activacion=pending;
      try{return await pending;}finally{if(activacion===pending)activacion=null;}
    }
    function statusFor(el,text){el.textContent=text;}
    function mount(){
      const signals=new AbortController();controller=signals;
      root.classList.add('npPersonal','personalHub');
      root.innerHTML='<header class="npHero">'+OLA+'<div class="npHeroTop"><div class="npHeroNegocio" data-np-negocio></div><h1>Tu equipo hoy</h1><p data-np-fecha></p></div>'+
        '<div class="npHeroDatos"><div><small>En turno ahora</small><strong data-np-dato="turno">—</strong></div><div><small>Turnos publicados</small><strong data-np-dato="turnos">—</strong></div><div data-np-dato-nomina hidden><small>Nómina estimada</small><strong data-np-dato="nomina">—</strong></div></div>'+
        '<div class="npHeroAcciones"><button type="button" class="npHeroBtn npHeroBtnFuerte" data-np="abrirPuerta" hidden>'+svg(ICONO.checador)+'<span>Abrir checador</span></button><a class="npHeroBtn" data-np-jornada>'+svg(ICONO.jornada)+'<span>Mi jornada</span></a></div></header>'+
        '<div class="npVolverFila"><button type="button" class="npVolver" data-np-tab="resumen">'+svg('<path d="M15 5l-7 7 7 7"/>')+'<span>Personal</span></button><b data-np-donde></b></div>'+
        '<nav class="npInicio" aria-label="Secciones de Personal">'+GRUPOS.map(g=>'<section class="npGrupo" data-np-grupo="'+g.id+'"><h2>'+g.titulo+'</h2><div class="npTiles">'+g.botones.map(boton).join('')+'</div></section>').join('')+'</nav>'+
        Object.keys(tabs).map(id=>'<section class="personalHubPanel" id="np-'+id+'" aria-label="'+tabs[id]+'" hidden><div data-np-content></div></section>').join('')+
        '<p class="personalHubFooter" role="status"></p>';
      buttons=[...root.querySelectorAll('[data-np-tab]')];
      panels=[...root.querySelectorAll('.personalHubPanel')];
      status=root.querySelector('[role=status]');
      root.querySelector('[data-np-negocio]').textContent=api.negocio?.()||'';
      const fecha=date({weekday:'long',day:'numeric',month:'long'}).format(new Date());
      root.querySelector('[data-np-fecha]').textContent=fecha.charAt(0).toUpperCase()+fecha.slice(1);
      const link=root.querySelector('[data-np-jornada]');
      link.href='/restaurante/jornada.html?cuenta='+encodeURIComponent(token.cuenta);
      link.addEventListener('click',()=>sessionStorage.setItem('nuvoor_jornada_aparato_'+token.cuenta,token.aparato));
      const actions={args:()=>schedule.args(),hoy,equipo:()=>lastState?.equipo||[],gerente:admin,producto:api.producto,mensaje:notify,client:api.client,rpc:(a,d)=>rpc(a,{...d,solo_mio:!admin()},'rest_actividades_rpc')};
      activity=NuvoorActividades.crear(actions);
      schedule=NuvoorSemanaUI.crear({
        root:root.querySelector('#np-horarios'),producto:api.producto,hoy,gerente:admin,
        mensaje:notify,rpc,cambio:paint,extra:(_s,el)=>activity.mount(el),
        falla(e){if(lastState||!status)return;status.innerHTML='';const t=document.createElement('span');
          if(/Confirma tu PIN/i.test(e.message||'')){
            /* 12 dic 2026: con PIN en el equipo, cada aparato nuevo pide el PIN; sin uno propio el administrador quedaba atorado sin explicación. */
            t.textContent='Este aparato todavía no sabe quién eres. Escribe tu mismo PIN de siempre (no hay que crear otro); se pide una sola vez por aparato. ';
            status.append(t);
            if(!pinPedido){pinPedido=true;try{api.pinRequerido?.();}catch(x){}}
            if(api.abrirPuerta){const o=document.createElement('button');o.type='button';o.className='btn primary';o.dataset.np='abrirPuerta';o.textContent='Poner mi PIN';status.append(o);}
            const r=document.createElement('button');r.type='button';r.className='btn';r.dataset.np='actualizar';r.textContent='Reintentar';status.append(r);
            if(window.NuvoorPinDueno&&window.NuvoorPinDueno.recuperar){const o=document.createElement('button');o.type='button';o.className='btn';o.textContent='Olvidé mi PIN';o.addEventListener('click',()=>window.NuvoorPinDueno.recuperar());status.append(o);}
            return;
          }
          t.textContent=(e.sinConexion?'Sin conexión con Personal. ':'No se pudo cargar Personal: '+(e.message||'error')+'. ');const b=document.createElement('button');b.type='button';b.className='btn';b.dataset.np='actualizar';b.textContent='Reintentar';status.append(t,b);}
      });
      root.addEventListener('click',click,{signal:signals.signal});
      currentTab='resumen';select(currentTab);
      timer=setInterval(()=>{
        if(document.hidden||!active()||!api.visible()||editor?.open||document.querySelector('dialog[open]'))return;
        mostrar({forzar:true});
      },30000);
    }
    function btn(action,text,id=''){
      return '<button class="btn" type="button" data-np="'+action+'" data-np-persona="'+safe(id)+'">'+text+'</button>';
    }
    function select(id,focus=false){
      if(id==='equipo'&&!admin())id='resumen';
      currentTab=id;
      /* Inicio = los botones y el resumen. Una sección = «‹ Personal» arriba y su contenido. */
      root.dataset.vista=id==='resumen'?'inicio':'seccion';
      const donde=root.querySelector('[data-np-donde]');if(donde)donde.textContent=id==='resumen'?'':tabs[id];
      for(const b of buttons){
        if(b.classList.contains('npTile'))b.setAttribute('aria-current',b.dataset.npTab===id?'page':'false');
      }
      if(focus)(id==='resumen'?root.querySelector('.npInicio [data-np-tab]:not([hidden])'):root.querySelector('.npVolver'))?.focus();
      for(const el of panels)el.hidden=el.id!=='np-'+id;
      if(id==='equipo'&&admin()&&invitation?.childElementCount===0)loadInvitations();
      if(id==='horarios')activity?.load();
      api.mostrarLegado?.(id,admin());
    }
    function paint(state){
      if(!scope()||!controller||!state?.ok)return;
      lastState=state;pinPedido=false;
      status.textContent='';
      for(const b of buttons)b.hidden=b.dataset.npTab==='equipo'&&!admin();
      if(currentTab==='equipo'&&!admin())select('resumen');
      const door=root.querySelector('[data-np=abrirPuerta]');
      door.hidden=!(api.abrirPuerta&&(api.puedeChecar||api.admin)()&&state.terminal);
      const pronto=root.querySelector('[data-np-pronto]');if(pronto)pronto.hidden=!admin();
      api.mostrarLegado?.(currentTab,admin());
      const people=state.equipo||[],attendance=state.checadas||[],period=schedule.args().semana;
      try{const G=window.NuvoorPersonalGuias;if(G)G.estado({producto:api.producto,personas:people.filter(p=>p.activo).length,sinPin:capacidad?capacidad.sinPin:null,turnos:(state.semana?.publicado||[]).length,checadas:attendance.length,terminal:!!state.terminal,cobertura:G.cobertura(state.semana?.publicado,hoy())});}catch(e){console.warn('Guías de Personal:',e&&e.message);}
      const time=date({day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
      const name=id=>safe(people.find(p=>p.id===id)?.nombre||'Perfil anterior');
      const role=p=>safe(config.puestos[config.rolPuesto(p.rol)]||p.rol);
      const present=new Map(attendance.map(x=>[x.persona,x.tipo]));
      const pending=(state.solicitudes||[]).filter(x=>['Pendiente','Esperando al compañero'].includes(x.estado)).length;
      const sinPin=people.some(p=>typeof p.tienePin==='boolean')?people.filter(p=>p.activo&&p.tienePin===false).length:null;
      pintaBotones({people,present,pending,sinPin,turnos:state.semana.publicado.length,nomina:state.prenomina||[]});
      root.querySelector('#np-resumen > [data-np-content]').innerHTML='<section class="npBlock"><h2>Turnos y cobertura</h2><p class="npHint">Versión publicada '+state.semana.version+' · Semana del '+safe(period.split('-').slice(1).reverse().join('/'))+'</p><div class="npPosts">'+Object.entries(config.puestos).map(([id,label])=>'<div><strong>'+safe(label)+'</strong><small>Mínimo de referencia por día: '+safe(config.minimos[id]??1)+'</small></div>').join('')+'</div></section>';
      try{if(admin()&&window.NuvoorDisputas)NuvoorDisputas.dueno(root.querySelector('#np-resumen > [data-np-content]'),{client:api.client(),cuenta:token.cuenta,activo:true,mensaje:notify,despues:()=>mostrar({forzar:true})});}catch(e){console.warn('Disputas:',e&&e.message);}
      const equipo=root.querySelector('#np-equipo > [data-np-content]');
      if(admin()){
        const currentInvite=invitation;
        equipo.innerHTML='<div class="npBar"><div><h2>Equipo y acceso</h2><p class="npHint">Perfiles, PIN y acceso desde el celular.</p></div><div class="pfBotones">'+(api.producto==='tiendita'?btn('persona','Agregar persona'):(api.botonesEquipo?.()||'')+btn('legado',api.textoLegado||'Administrar PIN y permisos'))+'</div></div>'+
          records(['Persona','Puesto','Horas por semana','Acciones'],people.map(p=>[safe(p.nombre)+(p.activo?'':' · Inactivo')+(p.activo&&p.tienePin===false?' <span class="npSinPin">Sin PIN</span>':''),role(p),safe(p.horasSemana)+' h',btn('expediente','Expediente',p.id)+(api.accionesPersona?.(p)||'')+(api.producto==='tiendita'&&p.activo?btn('pin','Cambiar PIN',p.id):'')]))+
          '<section class="npBlock"><h2>Acceso por correo</h2><div data-np-invitations></div></section>';
        invitation=equipo.querySelector('[data-np-invitations]');
        if(currentInvite?.hasChildNodes()){invitation.replaceWith(currentInvite);invitation=currentInvite;}
        if(currentTab==='equipo'&&!invitation.childElementCount)loadInvitations();
      }else{equipo.replaceChildren();invitation=null;}
      root.querySelector('#np-asistencias > [data-np-content]').innerHTML='<div class="npBar"><div><h2>Asistencias</h2><p class="npHint">'+(admin()?'Entradas y salidas del negocio.':'Tus entradas y salidas.')+'</p></div><div class="pfBotones">'+btn('actualizar','Actualizar')+((api.puedeChecar||api.admin)()&&admin()?btn('terminal',state.terminal?'Quitar checador de este aparato':'Usar este aparato como checador'):'')+(api.historial&&admin()?btn('historial','Traer historial anterior'):'')+'</div></div>'+
        records(['Persona','Movimiento','Fecha y hora'],attendance.filter(a=>!a.anulada_por).slice().reverse().slice(0,200).map(a=>[name(a.persona),safe(a.tipo)+({comida_salida:' (a comer)',comida_regreso:' (regreso de comer)'}[a.momento]||'')+(a.origen==='qr-selfie'?' <span class="npSinPin">Selfie sin GPS</span>':''),safe(time.format(new Date(a.instante)))]));
      /* 12 dic 2026 (SQL 61): reloj con QR que cambia cada 20 segundos; sólo la administración lo ve. */
      try{if(admin()&&window.NuvoorCheckin)NuvoorCheckin.admin(root.querySelector('#np-asistencias > [data-np-content]'),{client:api.client(),cuenta:token.cuenta,negocio:api.negocio?.(),equipo:()=>lastState?.equipo||[],abrirPuerta:(api.abrirPuerta&&state.terminal)?api.abrirPuerta:null,terminal:state.terminal?token.terminal:null,mensaje:notify});}catch(_){}
      root.querySelector('#np-prenomina > [data-np-content]').innerHTML='<div class="npBar"><div><h2>Nómina de la semana</h2><p class="npHint">Estimación a partir de las checadas y el sueldo guardado. Revísala antes de pagar.</p></div>'+(admin()?'<div class="pfBotones">'+btn('csv','Exportar CSV (Excel)')+'</div>':'')+'</div>'+
        records(['Persona','Horas','Días asistidos','Estimado'],(state.prenomina||[]).map(p=>[name(p.persona),safe(p.horas),safe(p.dias),currency.format(p.importe||0)+(p.pendiente?' · Pendiente':'')]))+
        (admin()?'<section class="npProximo" aria-label="Pagar nómina"><span class="npTileIco">'+svg(ICONO.pagar)+'</span><div><b>Pagar nómina <span class="npTileAviso npTileAvisoPronto">Próximamente</span></b><p>Cuando esté listo, desde aquí le pagarás a cada persona lo que marca esta nómina, sin salir de Nuvoor. Por ahora puedes exportarla y pagar como siempre.</p></div></section>':'');
      root.querySelector('#np-sucursales > [data-np-content]').innerHTML='<h2>Negocio actual</h2><div class="npPosts"><div><strong>'+safe(api.negocio?.()||'Mi negocio')+'</strong><small>Los datos de Personal pertenecen a esta cuenta.</small></div></div>';
    }
    /* Lo que dice cada botón debajo de su nombre, con los datos de esta semana. */
    function pintaBotones({people,present,pending,sinPin,turnos,nomina}){
      const meta=(id,texto)=>{const el=root.querySelector('[data-np-meta="'+id+'"]');if(el)el.textContent=texto;};
      const aviso=(id,texto)=>{const el=root.querySelector('[data-np-aviso="'+id+'"]');if(el){el.textContent=texto||'';el.hidden=!texto;}};
      const activos=people.filter(p=>p.activo).length,enTurno=[...present.values()].filter(x=>x==='entrada').length;
      meta('equipo',activos===1?'1 persona':activos+' personas');
      aviso('equipo',sinPin?(sinPin===1?'1 sin PIN':sinPin+' sin PIN'):'');
      meta('horarios',turnos?(turnos===1?'1 turno publicado':turnos+' turnos publicados'):'Semana sin publicar');
      aviso('horarios',pending?(pending===1?'1 solicitud':pending+' solicitudes'):'');
      meta('asistencias',enTurno===1?'1 en turno ahora':enTurno?enTurno+' en turno ahora':'Nadie en turno ahora');
      const total=nomina.reduce((s,p)=>s+Number(p.importe||0),0);
      meta('prenomina',admin()?currency.format(total)+' estimado esta semana':'Tus horas y tu pago');
      aviso('prenomina',admin()&&nomina.some(p=>p.pendiente)?'Falta sueldo':'');
      meta('sucursales',api.negocio?.()||'Tu negocio y tu plan');
      const dato=(id,texto)=>{const el=root.querySelector('[data-np-dato="'+id+'"]');if(el)el.textContent=texto;};
      dato('turno',enTurno+' de '+activos);dato('turnos',String(turnos));dato('nomina',currency.format(total).replace(/\.00$/,''));
      const nom=root.querySelector('[data-np-dato-nomina]');if(nom)nom.hidden=!admin();
      for(const g of root.querySelectorAll('.npGrupo'))g.hidden=![...g.querySelectorAll('.npTile')].some(t=>!t.hidden);
    }
    function exportaCsv(){
      const filas=lastState?.prenomina||[],gente=lastState?.equipo||[];
      const celda=v=>{v=String(v??'');return /[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;};
      const nombre=id=>gente.find(p=>p.id===id)?.nombre||'Perfil anterior';
      const csv=['Persona,Horas,Días asistidos,Estimado,Estado'].concat(filas.map(p=>[nombre(p.persona),p.horas,p.dias,Number(p.importe||0).toFixed(2),p.pendiente?'Pendiente':'Listo'].map(celda).join(','))).join('\r\n');
      const url=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));
      const a=document.createElement('a');a.href=url;a.download='prenomina-'+hoy()+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
      notify('Prenómina descargada.');
    }
    function loadInvitations(){
      if(!admin()||!invitation||!window.NuvoorPersonalAdmin)return;
      NuvoorPersonalAdmin.mount(invitation,api.client(),token.cuenta,{producto:api.producto})
        .catch(e=>statusFor(invitation,e.message||'No se pudo cargar el acceso.'));
    }
    function edit(action,title,markup,data,after){
      if(!admin()||editor?.open)return;
      const dialog=document.createElement('dialog');
      dialog.className='pfDialog npPersonal';
      dialog.innerHTML='<form><header><h2>'+safe(title)+'</h2><button type="button" class="btn" data-cerrar>Cerrar</button></header>'+markup+'<p class="pfError" role="status"></p><footer><button type="submit" class="btn primary">Guardar cambios</button></footer></form>';
      editor=dialog;document.body.append(dialog);
      dialog.querySelector('[data-cerrar]').onclick=()=>dialog.close();
      dialog.addEventListener('close',()=>{editor=null;dialog.remove();},{once:true});
      dialog.querySelector('form').onsubmit=async e=>{
        e.preventDefault();
        const form=e.currentTarget,b=form.querySelector('[type=submit]');b.disabled=true;
        try{
          await rpc(action,data(new FormData(form)));
          dialog.close();await schedule.load();after?.();notify('Cambios guardados.');
        }catch(error){statusFor(form.querySelector('[role=status]'),error.message);}
        finally{b.disabled=false;}
      };
      dialog.showModal();
    }
    function persona(id){
      const p=lastState?.equipo.find(x=>x.id===id);
      const exp=lastState?.perfiles.find(x=>x.persona===id);
      if(!p)return;
      const pay=exp?.pago||{};
      edit('perfil','Expediente · '+p.nombre,
        '<label>Horas límite por semana<input name="horas" type="number" min="0" max="168" step=".5" required value="'+safe(p.horasSemana??48)+'"></label>'+
        '<label>Forma de pago<select name="forma">'+[['dia','Por día'],['hora','Por hora'],['semana','Por semana']].map(([v,text])=>'<option value="'+v+'"'+(pay.forma===v?' selected':'')+'>'+text+'</option>').join('')+'</select></label>'+
        '<label>Importe<input type="number" name="monto" min="0" step=".01" required value="'+safe(pay.monto||0)+'"></label>',
        fd=>({persona:p.id,horas:Number(fd.get('horas')),pago:{...pay,forma:fd.get('forma'),monto:Number(fd.get('monto'))},horario:exp?.horario||{}}));
    }
    async function importHistory(){
      const use=token;
      const ids=new Set(lastState.equipo.map(p=>p.id));
      const valid=(api.historial?.()||[]).filter(r=>ids.has(r.uid)&&r.id&&r.fecha&&r.hora&&['entrada','salida'].includes(r.tipo));
      if(!valid.length){notify('El historial anterior sigue disponible en su sección. No hay checadas vinculadas para importar.');return;}
      for(let i=0;i<valid.length;i+=200){
        if(use!==token||!scope())return;
        await rpc('importar_asistencias',{registros:valid.slice(i,i+200)});
      }
      await schedule.load();notify('Historial vinculado al equipo.');
    }
    async function manage(action,id){
      if(!admin())return;
      if(action==='expediente')persona(id);
      else if(action==='legado')api.legacy?.();
      else if(action==='terminal'){
        await rpc('terminal',{activo:!lastState.terminal,nombre:'Checador '+(api.negocio?.()||'del negocio')});
        await schedule.load();
      }else if(action==='historial')await importHistory();
      else if(action==='pin')edit('guardar_pin','Cambiar PIN','<label>Nuevo PIN<input type="password" name="pin" inputmode="numeric" autocomplete="off" required pattern="[0-9]{4,12}" maxlength="12"></label>',fd=>({persona:id,pin:fd.get('pin')}));
      else if(action==='persona')edit('guardar_persona','Agregar persona','<label>Nombre<input name="nombre" required maxlength="120"></label><label>Puesto<select name="rol"><option value="mesero">Piso de venta</option><option value="cocina">Inventario</option><option value="cajero">Caja</option><option value="gerente">Gerencia</option></select></label>',fd=>({nombre:fd.get('nombre'),rol:fd.get('rol')}));
    }
    function click(e){
      const b=e.target.closest('[data-np],[data-np-tab]');
      if(!b)return;
      if(b.dataset.npTab){
        const antes=currentTab;select(b.dataset.npTab);
        if(antes!==currentTab&&root.getBoundingClientRect().top<0)root.scrollIntoView?.({block:'start'});
        return;
      }
      const action=b.dataset.np;
      if(action==='actualizar'){mostrar({forzar:true});return;}
      if(action==='abrirPuerta'){api.abrirPuerta?.();return;}
      if(action==='csv'){exportaCsv();return;}
      manage(action,b.dataset.npPersona).catch(e=>notify(e.message));
    }
    async function mostrar({forzar=false}={}){
      if(!active()||!api.visible())return;
      if(!controller)mount();
      if(!forzar&&Date.now()-lastLoad<1500)return;
      lastLoad=Date.now();
      if(!lastState)status.textContent='Cargando Personal…';
      await schedule.load();
      if(currentTab==='horarios')activity?.load();
    }
    function puerta(op){
      const door=op.raiz,$=s=>door.querySelector(s);
      const pin=$(op.pin),error=$(op.error),enter=$(op.entrar),check=$(op.checar),state=$(op.estado);
      if(!pin||!error||!enter||!check||!state)throw Error('Faltan los controles de acceso.');
      const text=check.textContent,auto=pin.autocomplete,max=pin.maxLength,mode=pin.inputMode;
      let running=false,enabled=false,waiting=Promise.resolve();
      const confirmation=document.createElement('div');confirmation.hidden=true;confirmation.className='npConfirm';state.after(confirmation);
      /* 12 dic 2026: «Es mi aparato» deja al gerente reconocido 30 días; sin marcar, 12 horas (aparato compartido). */
      const mio=document.createElement('label');mio.className='npMio';
      const mioCaja=document.createElement('input');mioCaja.type='checkbox';mioCaja.checked=localStorage.getItem('nuvoor_personal_mio')!=='0';
      mioCaja.addEventListener('change',()=>{try{localStorage.setItem('nuvoor_personal_mio',mioCaja.checked?'1':'0');}catch(e){}});
      mio.append(mioCaja,document.createTextNode(' Es mi aparato: recordarme 30 días (quítalo si es compartido)'));
      pin.after(mio);
      const olvide=document.createElement('button');olvide.type='button';olvide.className='pfLink npOlvide';olvide.textContent='Olvidé mi PIN';
      olvide.hidden=!(window.NuvoorPinDueno&&window.NuvoorPinDueno.recuperar&&(api.puedeChecar||api.admin)());
      olvide.addEventListener('click',()=>window.NuvoorPinDueno.recuperar());
      mio.after(olvide);
      const note=message=>{error.hidden=!message;error.textContent=message;};
      function abrir(){
        if(!active()||!(api.puedeChecar||api.admin)())return false;
        limpiar();enabled=true;confirmation.hidden=true;
        /* Si la puerta trae su teclado de números, el del aparato no se abre (5 dic 2026). */
        pin.autocomplete='off';pin.inputMode=door.querySelector('.pfTeclado')?'none':'numeric';pin.maxLength=12;pin.value='';
        check.textContent='Checar turno';note('');
        waiting=Promise.resolve(rpc('bloquear')).catch(e=>{if(scope())note(e.message);});
        return true;
      }
      function cerrar(){
        enabled=false;pin.autocomplete=auto;pin.inputMode=mode;
        if(max<0)pin.removeAttribute('maxlength');else pin.maxLength=max;
        check.textContent=text;note('');confirmation.hidden=true;pin.value='';
      }
      async function autenticar(code,persona){
        await waiting;
        const r=await rpc('identificar',{pin:code,persona,recordar:mioCaja.checked});
        if(!r.ok)throw Error(r.error||'PIN incorrecto.');
        return r;
      }
      async function act(checkOnly){
        if(running||!enabled)return;
        const code=pin.value;
        if(!/^[0-9]{4,12}$/.test(code)&&(code||!current()?.sinPin||checkOnly)){
          note(checkOnly?'Escribe tu PIN de 4 a 12 números para checar.':'Escribe tu PIN de 4 a 12 números.');return;
        }
        running=true;enter.disabled=true;check.disabled=true;confirmation.hidden=true;note('');
        try{
          if(!checkOnly){const p=await autenticar(code);if(enabled){cerrar();op.alEntrar(p);}return;}
          await waiting;
          const p=await rpc('identificar',{pin:code,solo_checar:true});
          if(!p.ok)throw Error(p.error||'PIN incorrecto.');
          if(!enabled)return;
          confirmation.hidden=false;
          confirmation.innerHTML='<p>Registrar checada de <strong>'+safe(p.nombre)+'</strong></p><div class="pfLockAcc"><button type="button" class="btn primary" data-np-confirmar>Registrar checada</button><button type="button" class="btn" data-np-cancelar>Cancelar</button></div>';
          confirmation.querySelector('[data-np-cancelar]').onclick=()=>{confirmation.hidden=true;pin.focus();};
          confirmation.querySelector('[data-np-confirmar]').onclick=async e=>{
            const button=e.currentTarget;
            button.disabled=true;
            async function registrar(foto=''){
              const r=await rpc('checar',{pin:code,foto});
              if(!r.ok)throw Error(r.error||'No se registró la checada.');
              confirmation.hidden=true;
              state.textContent=p.nombre+' · '+r.registro.tipo+' registrada a las '+date({hour:'2-digit',minute:'2-digit'}).format(new Date(r.registro.instante))+'.';
              api.checadaGuardada?.(r.registro,p);
              return r.registro;
            }
            try{
              confirmation.hidden=true;
              if(api.capturaChecada)api.capturaChecada(p,code,registrar);
              else{await registrar();pin.focus();}
            }catch(ex){note(ex.message);confirmation.hidden=false;}
            finally{button.disabled=false;}
          };
        }catch(e){
          if(checkOnly||!e.sinConexion||!await op.respaldo?.(code))note(e.message);
        }
        finally{running=false;enter.disabled=false;check.disabled=false;pin.value='';}
      }
      door.addEventListener('click',e=>{
        if(!enabled)return;
        const b=e.target.closest('button');
        if(!b||(b!==enter&&b!==check&&!b.dataset.pfkey))return;
        e.preventDefault();e.stopImmediatePropagation();
        if(b===enter||b===check){act(b===check);return;}
        const key=b.dataset.pfkey;
        pin.value=key==='borrar'?'':key==='←'?pin.value.slice(0,-1):(pin.value+key).slice(0,12);pin.focus();
      },true);
      door.addEventListener('keydown',e=>{
        if(!enabled||e.target!==pin||e.key!=='Enter')return;
        e.preventDefault();e.stopImmediatePropagation();act(false);
      },true);
      door.addEventListener('submit',e=>{
        if(!enabled)return;
        e.preventDefault();e.stopImmediatePropagation();act(false);
      },true);
      pin.addEventListener('input',()=>{if(enabled)pin.value=pin.value.replace(/\D/g,'').slice(0,12);});
      return {abrir,cerrar,autenticar};
    }
    const seleccionar=id=>{if(buttons&&controller&&Object.hasOwn(tabs,id))select(id);};
    const duenoPerfil=()=>{const eq=lastState?.equipo||[];return eq.find(x=>x.id===api.usuario()&&x.activo&&x.rol==='gerente')||eq.find(x=>x.activo&&x.rol==='gerente');};
    /* PIN obligatorio del dueño: ver pin-dueno.js. tienePin llega con el SQL 57; antes de él sólo se sabe si nadie tiene PIN. */
    const duenoSinPin=()=>{if(!lastState||!admin())return false;const yo=duenoPerfil();return capacidad?.sinPin===true||(!!yo&&yo.tienePin===false);};
    async function asignaPinDueno(pin){
      if(!lastState)await mostrar({forzar:true});
      const yo=duenoPerfil();if(!yo)throw Error('No encontré tu perfil de administración.');
      await rpc('guardar_pin',{persona:yo.id,pin,recordar:true});
      await mostrar({forzar:true});
    }
    return {estado:()=>lastState,llaves:()=>token?{cuenta:token.cuenta,aparato:token.aparato,terminal:token.terminal}:null,leer:semana=>rpc('leer',{semana,sucursal:'principal'}),lunes:()=>NuvoorSemana.monday(hoy()),activar,mostrar,seleccionar,reiniciar:reset,activo:active,porComprobar:()=>!!token&&!token.comprobado,duenoSinPin,asignaPinDueno,sinPin:()=>current()?.sinPin===true,compatibilidad:()=>current()?.compatibilidad,puerta};
  }
  window.NuvoorPersonalPanel={crear};
})();