/* Imprenta › Personal › Equipo y acceso · Permisos de cada persona (1 dic 2026).
   Antes vivía en Ajustes, en «Quién entra a la cuenta» y «Permisos y costos». Aquí el
   administrador cambia el puesto de cada quien, le da secciones extra además de las de su
   puesto (permisos especiales) y decide quién ve costos, quién cotiza y su comisión.
   Todo se guarda en config/equipo, el mismo documento de siempre: Personal lo vuelve a
   leer al guardar. Los permisos especiales valen para quien entra con su PIN. */
(function(){
  'use strict';
  const root=document.querySelector('#personalNuvoor');
  if(!root||typeof equipo==='undefined'||typeof ROLES==='undefined')return;
  const safe=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const SEC={cot:'Cotizar',mos:'Vender',sav:'Cotizaciones y pedidos',pro:'Producción',dis:'Diseño y archivos',
    cli:'Clientes',arc:'Archivo',caj:'Caja',ven:'Ventas y reportes',cat:'Catálogo',inv:'Inventario de producción',
    com:'Compras',val:'Vales y préstamos',inicio:'Inicio',asi:'Personal',nom:'Nómina',set:'Ajustes'};
  const ORDEN_ROL=['admin','ventas','diseno','produccion'];
  const lista=()=>typeof EXTRAS_SEC!=='undefined'?EXTRAS_SEC:Object.keys(SEC).filter(t=>!['inicio','asi','nom','set'].includes(t));
  function nombreSec(t){
    try{
      const orig=typeof NOMBRES_ORIG!=='undefined'&&NOMBRES_ORIG&&NOMBRES_ORIG[t];
      if(orig&&typeof etiquetaSec==='function')return etiquetaSec(t,orig)[0]||SEC[t]||t;
    }catch(_){}
    return SEC[t]||t;
  }
  function existe(t){
    try{if(typeof cfgGiro==='function'&&cfgGiro().sin.indexOf(t)>=0)return false;}catch(_){}
    try{if(window.__enElPlan&&!window.__enElPlan(t))return false;}catch(_){}
    return true;
  }
  const extras=u=>(Array.isArray(u?.extra)?u.extra:[]).filter(t=>lista().includes(t)&&!(ROLES[u.rol]||ROLES.admin).ve.includes(t));
  const persona=id=>equipo.find(u=>u.id===id);
  /* 1 dic 2026: el primer PIN del negocio cambia la puerta: desde ahí todos entran con PIN.
     Si el administrador no tiene el suyo, al bloquearse la pantalla se queda fuera. Por eso,
     mientras ningún administrador tenga PIN, el alta con PIN pide también el del administrador. */
  const adminConPin=()=>equipo.some(x=>x.rol==='admin'&&x.activo!==false&&(String(x.pin||'').trim()||x.pinConfigurado===true));
  const adminSinPin=()=>{const yo=persona(usuarioId);return yo&&yo.rol==='admin'&&yo.activo!==false?yo:equipo.find(x=>x.rol==='admin'&&x.activo!==false);};
  const gestor=()=>!!window.__personalImprenta?.gestor?.();
  let abierto=null;

  function boton(p){
    const u=persona(p?.id);if(!u||!gestor())return '';
    const n=u.rol==='admin'?0:extras(u).filter(existe).length;
    return '<button class="btn" type="button" data-imp-permisos="'+safe(u.id)+'">Permisos'+(n?' <span class="impPermN">+'+n+'</span>':'')+'</button>';
  }
  function botonNueva(){return gestor()?'<button class="btn" type="button" data-imp-nueva>Agregar persona</button>':'';}

  function opciones(rol,marcadas){
    const base=(ROLES[rol]||ROLES.admin).ve;
    const libres=lista().filter(existe).filter(t=>!base.includes(t));
    if(!libres.length)return '<p class="impPermNota">Su puesto ya incluye todo lo que se puede prestar.</p>';
    return '<div class="impPermRejilla">'+libres.map(t=>'<label class="impPermOpc"><input type="checkbox" name="extra" value="'+t+'"'+
      (marcadas.includes(t)?' checked':'')+'><span>'+safe(nombreSec(t))+'</span></label>').join('')+'</div>';
  }
  function chips(rol){
    const base=(ROLES[rol]||ROLES.admin).ve.filter(t=>t!=='inicio'&&existe(t));
    return base.map(t=>'<span class="impPermChip">'+safe(nombreSec(t))+'</span>').join('');
  }
  function costosHtml(u,rol){
    if(rol==='admin')return '<p class="impPermNota">El administrador siempre ve costos y utilidad.</p>';
    let hay=true;try{hay=typeof hayControlDeCostos!=='function'||hayControlDeCostos();}catch(_){}
    if(!hay)return '<p class="impPermNota">El control de costos viene desde el plan Pro. Mientras tanto, todo el equipo los ve.</p>';
    return '<label class="sw"><input type="checkbox" name="veCostos"'+(u.veCostos?' checked':'')+'> Ve el costo de producción y la utilidad</label>';
  }
  function pintaSecciones(dlg,u){
    const rol=dlg.querySelector('[name=rol]').value;
    const marcadas=[...dlg.querySelectorAll('[name=extra]:checked')].map(x=>x.value);
    const previas=dlg.dataset.pintado?marcadas:extras(u);
    dlg.dataset.pintado='1';
    const admin=rol==='admin';
    dlg.querySelector('[data-imp-secciones]').hidden=admin;
    dlg.querySelector('[data-imp-todo]').hidden=!admin;
    dlg.querySelector('[data-imp-puesto]').textContent=(ROLES[rol]||ROLES.admin).nombre;
    dlg.querySelector('.impPermChips').innerHTML=admin?'':chips(rol);
    dlg.querySelector('[data-imp-extra]').innerHTML=admin?'':opciones(rol,previas);
    dlg.querySelector('[data-imp-costos]').innerHTML=costosHtml(u,rol);
  }

  function abre(id){
    if(!gestor()||abierto?.open)return;
    const nueva=!id;
    const u=nueva?{id:(typeof uid==='function'?uid():'p'+Date.now().toString(36)),nombre:'',rol:'ventas',pin:'',activo:true}:persona(id);
    if(!u)return;
    const yo=!nueva&&u.id===usuarioId;
    const dlg=document.createElement('dialog');
    dlg.className='impPerm';dlg.setAttribute('aria-labelledby','impPermTitulo');
    dlg.innerHTML='<form novalidate><header><div><small>'+(nueva?'Agregar persona':'Permisos')+'</small><h2 id="impPermTitulo">'+safe(nueva?'Nueva persona':u.nombre||'Sin nombre')+'</h2></div>'+
      '<button type="button" class="btn" data-cerrar>Cerrar</button></header>'+
      '<div class="impPermCuerpo">'+
        '<div class="impPermFila">'+
          '<div><label class="f" for="impPermNombre">Nombre</label><input id="impPermNombre" name="nombre" maxlength="80" autocomplete="off" value="'+safe(u.nombre)+'"></div>'+
          '<div><label class="f" for="impPermRol">Puesto</label><select id="impPermRol" name="rol"'+(yo?' disabled':'')+'>'+
            ORDEN_ROL.filter(r=>ROLES[r]).map(r=>'<option value="'+r+'"'+(r===u.rol?' selected':'')+'>'+safe(ROLES[r].nombre)+'</option>').join('')+'</select></div>'+
        '</div>'+
        (yo?'<p class="impPermNota">Es tu propio perfil: tu puesto lo cambia otro administrador.</p>':'')+
        (nueva?'<div class="impPermFila"><div><label class="f" for="impPermPin">PIN para entrar y checar</label><input id="impPermPin" name="pin" type="password" inputmode="numeric" autocomplete="new-password" maxlength="12" placeholder="4 a 12 números"></div>'+
          '<p class="impPermNota" style="align-self:end">Puedes dejarlo vacío y ponérselo después en Claves de entrada.</p></div>'+
          (adminConPin()?'':'<div class="impPermFila impPermPrimer" data-imp-primer hidden><div><label class="f" for="impPermPinAdmin">Tu PIN de administrador</label>'+
            '<input id="impPermPinAdmin" name="pinAdmin" type="password" inputmode="numeric" autocomplete="new-password" maxlength="12" placeholder="4 a 12 números"></div>'+
            '<p class="impPermNota" style="align-self:end">Es el primer PIN del negocio: desde que lo guardes, todos entran con PIN, tú también. Sin el tuyo te quedarías fuera.</p></div>'):'')+
        '<section class="impPermSec" data-imp-todo hidden><h3>Ve todo el negocio</h3><p>Caja, ventas, compras, nómina y ajustes incluidos.</p></section>'+
        '<section class="impPermSec" data-imp-secciones><h3>Qué puede abrir</h3>'+
          '<p>Por su puesto de <b data-imp-puesto></b> ya abre:</p><div class="impPermChips"></div>'+
          '<h4>Permisos especiales</h4><p>Palomea lo que le quieras dar además de su puesto.</p>'+
          '<div data-imp-extra></div></section>'+
        '<section class="impPermSec"><h3>Dinero</h3><div class="impPermDinero">'+
          '<div data-imp-costos></div>'+
          '<label class="sw"><input type="checkbox" name="cotiza"'+(u.cotiza!==false?' checked':'')+'> Puede cotizar</label>'+
          '<label class="sw" data-imp-gerente><input type="checkbox" name="gerente"'+(u.gerente===true?' checked':'')+'> Es gerente: su PIN autoriza cancelar pedidos</label>'+
          '<div class="impPermCom"><label class="f" for="impPermCom">Comisión</label><span><input id="impPermCom" name="comision" type="number" min="0" max="100" step="0.5" placeholder="—" value="'+(Number(u.comision)>0?safe(u.comision):'')+'"> %</span></div>'+
        '</div></section>'+
        '<label class="sw"><input type="checkbox" name="activo"'+(u.activo!==false?' checked':'')+(yo?' disabled':'')+'> Activo: puede entrar y checar</label>'+
        '<p class="impPermNota">Estos permisos ordenan lo que ve quien entra con su PIN en tus aparatos.</p>'+
      '</div>'+
      '<p class="impPermError" role="alert" hidden></p>'+
      '<footer><button type="button" class="btn" data-cerrar>Cancelar</button><button type="submit" class="btn primary">'+(nueva?'Agregar':'Guardar cambios')+'</button></footer></form>';
    document.body.append(dlg);abierto=dlg;
    pintaSecciones(dlg,u);
    dlg.querySelector('[name=rol]').addEventListener('change',()=>pintaSecciones(dlg,u));
    const pinNuevo=dlg.querySelector('[name=pin]'),primer=dlg.querySelector('[data-imp-primer]');
    if(pinNuevo&&primer)pinNuevo.addEventListener('input',()=>{primer.hidden=!pinNuevo.value.trim();});
    dlg.querySelectorAll('[data-cerrar]').forEach(b=>b.onclick=()=>dlg.close());
    dlg.addEventListener('close',()=>{if(abierto===dlg)abierto=null;dlg.remove();},{once:true});
    dlg.querySelector('form').onsubmit=e=>{e.preventDefault();guarda(dlg,u,nueva).catch(err=>falla(dlg,err.message||'No se pudo guardar.'));};
    dlg.showModal();
    if(nueva)dlg.querySelector('[name=nombre]').focus();
  }
  function falla(dlg,texto){const p=dlg.querySelector('.impPermError');p.textContent=texto;p.hidden=!texto;}

  async function guarda(dlg,u,nueva){
    const f=dlg.querySelector('form'),v=n=>f.elements[n];
    const nombre=String(v('nombre').value||'').trim().slice(0,80);
    if(!nombre){falla(dlg,'Escribe el nombre de la persona.');v('nombre').focus();return;}
    const rol=ROLES[v('rol').value]?v('rol').value:u.rol;
    const activo=v('activo').disabled?u.activo!==false:v('activo').checked;
    const base=(ROLES[rol]||ROLES.admin).ve;
    const extra=rol==='admin'?[]:[...f.querySelectorAll('[name=extra]:checked')].map(x=>x.value).filter(t=>lista().includes(t)&&!base.includes(t));
    const comision=Number(v('comision').value);
    if(v('comision').value!==''&&(!(comision>=0)||comision>100)){falla(dlg,'La comisión va de 0 a 100 %.');return;}
    let pin='';
    if(nueva&&v('pin')){
      pin=String(v('pin').value||'').trim();
      if(pin&&!/^[0-9]{4,12}$/.test(pin)){falla(dlg,'El PIN lleva de 4 a 12 números.');return;}
      if(pin&&equipo.some(x=>x.activo!==false&&String(x.pin||'')===pin)){falla(dlg,'Ese PIN ya lo usa otra persona. Escoge otro.');return;}
    }
    let pinAdmin='';const jefe=pin&&!adminConPin()?adminSinPin():null;
    if(jefe&&rol!=='admin'){
      pinAdmin=String(f.elements.pinAdmin?.value||'').trim();
      if(!pinAdmin){falla(dlg,'Pon también tu PIN de administrador: desde este alta todos entran con PIN y sin el tuyo te quedarías fuera.');f.elements.pinAdmin?.focus();return;}
      if(!/^[0-9]{4,12}$/.test(pinAdmin)){falla(dlg,'Tu PIN de administrador lleva de 4 a 12 números.');return;}
      if(pinAdmin===pin){falla(dlg,'Tu PIN y el de '+nombre+' tienen que ser distintos.');return;}
    }
    const despues=equipo.filter(x=>x.id!==u.id).concat([{...u,rol,activo}]);
    if(!despues.some(x=>x.rol==='admin'&&x.activo!==false)){falla(dlg,'Tiene que quedar al menos un administrador activo.');return;}
    if(typeof DB!=='undefined'&&DB&&(window.__cargaIncompleta||window.__cargaLista===false)){
      falla(dlg,'El negocio todavía no termina de cargar. Espera un momento y vuelve a guardar.');return;
    }
    const b=f.querySelector('[type=submit]');b.disabled=true;falla(dlg,'');
    try{
      const destino=nueva?u:persona(u.id);
      if(!destino)throw Error('Esa persona ya no está en el equipo. Actualiza Personal.');
      destino.nombre=nombre;destino.rol=rol;destino.activo=activo;
      if(extra.length)destino.extra=extra;else delete destino.extra;
      if(rol!=='admin'&&f.elements.veCostos)destino.veCostos=f.elements.veCostos.checked;
      destino.cotiza=v('cotiza').checked;
      if(rol!=='admin'&&v('gerente').checked)destino.gerente=true;else delete destino.gerente;
      if(v('comision').value===''||comision===0)delete destino.comision;else destino.comision=comision;
      if(nueva){destino.pin=pin;equipo.push(destino);}
      if(jefe&&pinAdmin)jefe.pin=pinAdmin;
      await guardaEquipo();
      try{aplicaRol();}catch(_){}
      try{if(typeof renderClaves==='function')renderClaves();}catch(_){}
      try{if(typeof renderResumen==='function')renderResumen();}catch(_){}
      dlg.close();
      /* Personal sólo vuelve a pintar si cambió algo que el servidor conoce (nombre, puesto,
         activo). Los permisos especiales no viajan allá: el botón se repinta aquí. */
      repintaBotones();
      window.__personalImprenta?.refresca();
      if(jefe&&pinAdmin){
        /* Con el primer PIN la puerta cambia: se bloquea para que el administrador entre con el suyo
           y siga administrando el equipo. */
        if(typeof toast==='function')toast(nombre+' ya está en tu equipo. Desde ahora se entra con PIN: entra con el tuyo.');
        if(typeof bloqueaPantalla==='function')setTimeout(()=>bloqueaPantalla(true),900);
      }else if(typeof toast==='function')toast(nueva?nombre+' ya está en tu equipo':'Permisos de '+nombre+' guardados');
    }finally{b.disabled=false;}
  }

  function repintaBotones(){
    root.querySelectorAll('[data-imp-permisos]').forEach(x=>{
      const html=boton({id:x.dataset.impPermisos});
      if(html)x.outerHTML=html;
    });
  }
  root.addEventListener('click',e=>{
    const p=e.target.closest('[data-imp-permisos]');
    if(p){abre(p.dataset.impPermisos);return;}
    if(e.target.closest('[data-imp-nueva]'))abre(null);
  });
  window.__impPermisos={boton,botonNueva,abre};
})();
