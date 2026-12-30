/* La pantalla de bloqueo común (pin-unico.js, SQL 100) puesta en Imprenta (28 dic 2026).
   El PIN se pone una vez: dice quién es, a qué hora le toca y qué sigue, checar o entrar. Es la misma de Restaurant.
   29 dic 2026: la pantalla anterior ya no sale nunca. Mientras se decide si hay PIN se ve «Abriendo tu imprenta…»;
   sin PIN en la base (o en el modo de ejemplo) la lista de perfiles usa este mismo estilo; y si la base no contesta,
   se dice, se vuelve a intentar y queda una salida para no dejar a nadie afuera.
   Va después de personal/imprenta.js. */
(function(){
  'use strict';
  const PI=()=>window.__personalImprenta,$=s=>document.querySelector(s);
  if(!window.NuvoorPin||!PI())return;
  let candado=null,montando=null,cuentaDe='';
  const de=id=>equipo.find(u=>u.id===id&&u.activo!==false);
  const antes={pide:pideAcceso,cierra:cierraAcceso,checa:abreCheca,entra:entraPerfil,equipo:guardaEquipo,pin:guardaPinEquipo,clave:tieneClave,reinicia:reiniciaInactividad};
  const vivo=()=>{const k=PI().permisoBase()&&PI().llaves();return !!candado&&!!k&&k.cuenta===cuentaDe;};

  /* ---- la publicidad es la misma caja de siempre, que cuenta sus vistas ---- */
  const anuncio=$('#anunBloq'),casaAnuncio=anuncio&&document.createComment('Publicidad del bloqueo');
  if(anuncio)anuncio.before(casaAnuncio);
  const regresaAnuncio=()=>{if(anuncio&&anuncio.parentNode!==casaAnuncio.parentNode)casaAnuncio.after(anuncio);};

  function horario(p){
    const e=typeof expedientes!=='undefined'&&expedientes[p.persona];if(!e||!e.horario)return null;
    const h=horarioDe(p.persona);if(!DIAS_SEM.some(([k])=>h[k]&&h[k].entra))return null;   /* nadie le ha puesto horario: no se inventa un descanso */
    const k=['dom','lun','mar','mie','jue','vie','sab'][new Date(hoyISO()+'T12:00').getDay()],d=h[k]||{};
    return d.libre||!d.entra?{libre:true}:{entrada:d.entra,salida:d.sale||''};
  }

  /* ---- lo que se checa aquí también cuenta en la nómina de siempre, que lee «asistencia» ---- */
  const PEND='nv_checadas_por_copiar';
  const pend=()=>{try{return JSON.parse(localStorage.getItem(PEND)||'[]');}catch(e){return [];}},ponPend=l=>{try{localStorage.setItem(PEND,JSON.stringify(l.slice(-60)));}catch(e){}};
  const idDe=(persona,t)=>'personal-pin-'+persona+'-'+Date.parse(t);
  let ultima=null,copiando=false;
  async function copia(){
    if(copiando||!vivo())return;copiando=true;
    try{
      for(const q of pend()){
        if(q.cuenta!==cuentaDe)continue;
        const t=new Date(q.instante),tz={timeZone:'America/Mexico_City'};
        if(!asistencias.some(a=>a.id===q.id)){
          let foto=null;try{if(q.foto)foto=await guardaFotoCheca(await (await fetch(q.foto)).blob());}catch(e){foto=null;}
          const ok=await PI().guardaRegistro({id:q.id,uid:q.persona,nombre:q.nombre||'',fecha:new Intl.DateTimeFormat('en-CA',{...tz,year:'numeric',month:'2-digit',day:'2-digit'}).format(t),
            hora:new Intl.DateTimeFormat('es-MX',{...tz,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(t),tipo:q.tipo,foto,desde:{id:q.persona,nombre:'Pantalla de bloqueo'},ts:t.getTime()});
          if(!ok)break;
        }
        ponPend(pend().filter(x=>x.id!==q.id));
      }
    }finally{copiando=false;}
  }
  function checo(p){
    const t=new Date(p.instante).toISOString(),q={id:idDe(p.persona,t),cuenta:cuentaDe,persona:p.persona,nombre:p.nombre,instante:t,tipo:p.accion==='entrada'||p.accion==='comida_regreso'?'entrada':'salida',foto:p.foto||''};
    ultima=q;ponPend(pend().concat([q]));if(pend().length&&pend().slice(-1)[0].id!==q.id)ponPend(pend().concat([{...q,foto:''}]));   /* sin espacio para la foto: que no se pierda la hora */
    setTimeout(copia,9000);   /* deja pasar «Deshacer» */
    setTimeout(()=>PI().refresca(),1500);
  }
  function deshizo(p){
    if(!ultima||ultima.persona!==p.persona)return;const id=ultima.id;ultima=null;ponPend(pend().filter(x=>x.id!==id));
    if(asistencias.some(a=>a.id===id))borraChecada(id);
  }

  /* ---- entrar ---- */
  const LS='nv_pin_puesto';
  const recuerda=id=>{try{sessionStorage.setItem(LS,JSON.stringify({id,cuenta:cuentaDe,t:Date.now()}));}catch(e){}},olvida=()=>{try{sessionStorage.removeItem(LS);}catch(e){}};
  /* recargar la página no pide el PIN otra vez si esa persona lo acaba de poner en esta misma pestaña */
  function sigue(){try{const o=JSON.parse(sessionStorage.getItem(LS)||'null'),m=minutosBloqueo()||12*60;return o&&o.cuenta===cuentaDe&&Date.now()-o.t<Math.min(m,12*60)*6e4&&de(o.id)?o.id:'';}catch(e){return '';}}
  async function entra(p){
    let u=de(p.persona);
    if(!u&&DB){try{const r=await DB.doc('config/equipo').get(),s=r&&r.exists&&r.data()&&r.data().equipo;if(Array.isArray(s)&&s.length){equipo=s;u=de(p.persona);}}catch(e){}}
    if(!u){toast('Tu perfil todavía no llega a este aparato. Inténtalo en un momento.');pideAcceso({bloqueo:true});return;}
    PI().entraConPin(u.id);recuerda(u.id);if(navigator.onLine!==false)apuntaConoce(u.id);copia();
  }

  function monta(){
    const k=PI().permisoBase()&&PI().llaves();if(!k)return Promise.resolve(null);
    if(candado&&k.cuenta===cuentaDe)return Promise.resolve(candado);
    if(candado){candado.quita();candado=null;}
    if(montando)return montando;cuentaDe=k.cuenta;
    montando=NuvoorPin.montar({
      client:()=>PI().cliente(),cuenta:k.cuenta,aparato:()=>(PI().llaves()||k).aparato,terminal:()=>(PI().llaves()||k).terminal,
      negocio:()=>({nombre:String(P.empresa&&P.empresa.nombre||'').trim()||'Mi imprenta',lema:'Tu imprenta, en orden'}),
      puesto:p=>{const u=equipo.find(x=>x.id===p.persona);return u&&ROLES[u.rol]?ROLES[u.rol].nombre:'';},
      lugar:'en Ajustes, Bloqueo',
      oscuro:()=>{const v=window.NuvoorVista;return v&&v.activa&&v.activa()?!v.temaClaro():document.documentElement.dataset.theme==='dark';},
      fondo:()=>[...document.body.children].filter(n=>!n.matches('.npk,script,style,link,.pdFondo,#toast,.toast')),
      anuncio:anuncio?el=>{if(!anunciosDe('bloqueo').length)throw Error('sin anuncio');el.append(anuncio);if(typeof pintaAnuncioBloqueo==='function')pintaAnuncioBloqueo();}:null,
      horario,equipo:()=>equipo.map(u=>({id:u.id,nombre:u.nombre||'Sin nombre',rol:u.rol==='admin'?'gerente':'mesero',rolPos:u.rol,activo:u.activo!==false})),
      sinPin:()=>{const a=equipo.find(u=>u.rol==='admin'&&u.activo!==false);if(a)PI().entraConPin(a.id);},
      olvide:()=>window.NuvoorPinDueno&&NuvoorPinDueno.recuperar(),
      alEntrar:entra,mensaje:toast,alChecar:checo,alDeshacer:deshizo
    }).then(c=>{candado=c;return c;}).catch(e=>{console.warn('Pantalla de bloqueo:',e&&e.message);return null;}).finally(()=>{montando=null;});
    return montando;
  }

  /* ---- mientras no está el PIN: la cortina, el aviso de que no abrió y la lista de perfiles ---- */
  const FALLAS='nv_candado_fallas',fallas=()=>{try{return +sessionStorage.getItem(FALLAS)||0;}catch(e){return 0;}},ponFallas=v=>{try{v?sessionStorage.setItem(FALLAS,v):sessionStorage.removeItem(FALLAS);}catch(e){}};
  let fase='sin',pedido=null,rel=null,relojEspera=0,relojRel=0,quien='';
  const osc=()=>{const v=window.NuvoorVista;return v&&v.activa&&v.activa()?!v.temaClaro():document.documentElement.dataset.theme==='dark';};
  const iniciales=n=>String(n||'').trim().split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase()||'?';
  function quitaRel(){clearInterval(relojRel);if(rel){regresaAnuncio();rel.remove();rel=null;}document.documentElement.classList.remove('npk-abierta');}
  const cortina=html=>{if(!rel){rel=document.createElement('div');document.body.append(rel);rel.addEventListener('click',toca);rel.addEventListener('submit',e=>{e.preventDefault();entraLista();});}rel.innerHTML=html;};
  function tapa(){$('#acceso').hidden=false;document.body.classList.add('sin-acceso','con-candado');}
  function espera_(){tapa();cortina('<img src="marca/n-192.png" alt="" width="72" height="72"><p>Abriendo tu imprenta…</p>');rel.className='nv-cortina'+(osc()?' osc':'');}
  function fallo(){tapa();const otra=fallas()>1;
    cortina('<img src="marca/n-192.png" alt="" width="72" height="72"><h2>No abrió la pantalla del PIN</h2><p>Revisa tu internet. En cuanto vuelva se intenta sola.</p><button type="button" class="pri" data-rel="otra">Volver a intentar</button>'+(otra?'<button type="button" data-rel="lista">Entrar escogiendo mi nombre</button>':''));
    rel.className='nv-cortina'+(osc()?' osc':'');}
  function perfiles(opc){
    tapa();bloqueado=!!(opc&&opc.bloqueo)||bloqueado;const yo=usuarioActual();quien=bloqueado&&yo&&String(yo.pin||'').trim()?yo.id:'';pintaLista();
    clearInterval(relojRel);relojRel=setInterval(relojito,5000);
  }
  function relojito(){const b=rel&&rel.querySelector('.npk-h b');if(!b)return;const D=new Date(),h=D.toLocaleTimeString('es-MX',{hour:'numeric',minute:'2-digit',hour12:true}).replace(/\s?([ap])\.?\s?m\.?/i,(m,x)=>' '+x+'m').split(' ');b.innerHTML=h[0]+'<i>'+(h[1]||'')+'</i>';const f=D.toLocaleDateString('es-MX',{weekday:'long',day:'numeric',month:'long'}).replace(',','');rel.querySelector('.npk-h span').textContent=f[0].toUpperCase()+f.slice(1);}
  function pintaLista(mal){
    const n=esc(String(P.empresa&&P.empresa.nombre||'').trim()||'Mi imprenta'),u=quien&&de(quien),L=equipo.filter(x=>x.activo!==false),an=!!anuncio&&typeof anunciosDe==='function'&&anunciosDe('bloqueo').length>0;
    regresaAnuncio();
    cortina('<div class="npk-in"><header><img src="marca/n-192.png" alt=""><div><i class="pal" role="img" aria-label="Nuvoor"></i><small>Tu imprenta, en orden</small></div><span class="corta">'+n+'</span></header><div class="npk-g"><section class="npk-l"><div class="npk-h"><strong class="corta">'+n+'</strong><b></b><span></span></div></section><section class="npk-t">'+
      (u?'<div class="tt"><h2>Hola, '+esc(String(u.nombre||'').split(' ')[0])+'</h2><small>Escribe tu contraseña</small></div><form style="display:grid;gap:12px"><input class="cl" type="password" autocomplete="current-password" aria-label="Contraseña"><p class="m'+(mal?' mal':'')+'" role="status">'+(mal||'')+'</p><button class="b pri todo" type="submit">Entrar</button></form><button type="button" class="b todo" data-rel="volver">No soy yo</button>'
        :'<div class="tt"><h2>'+(bloqueado?'¿Quién sigue?':'¿Quién va a usarla?')+'</h2><small>Toca tu nombre</small></div><div class="li">'+L.map(x=>'<button type="button" data-rel="soy" data-x="'+esc(x.id)+'"><i class="av">'+esc(iniciales(x.nombre))+'</i><span><b>'+esc(x.nombre||'Sin nombre')+'</b><small style="display:block">'+esc((ROLES[x.rol]||{}).nombre||'')+'</small></span></button>').join('')+'</div>')+
      '</section>'+(an?'<aside class="npk-an" aria-label="Publicidad"></aside>':'')+'</div></div>');
    rel.className='npk'+(an?'':' sin-an')+(osc()?' osc':'');rel.setAttribute('role','dialog');rel.setAttribute('aria-modal','true');rel.setAttribute('aria-label','Pantalla de entrada');
    rel.style.setProperty('--npk-pal','url("'+new URL('marca/palabra-96.png',document.baseURI).href+'")');document.documentElement.classList.add('npk-abierta');
    if(an){rel.querySelector('.npk-an').append(anuncio);if(typeof pintaAnuncioBloqueo==='function')pintaAnuncioBloqueo();}
    relojito();const i=rel.querySelector('.cl');if(i)setTimeout(()=>i.focus(),60);
  }
  function entraLista(){const u=de(quien),v=rel.querySelector('.cl').value;if(!u)return;if(v!==String(u.pin))return pintaLista('Contraseña incorrecta');const id=u.id;quitaRel();antes.entra(id,true);}
  function toca(e){const b=e.target.closest('[data-rel]');if(!b)return;const a=b.dataset.rel;
    if(a==='otra')return location.reload();
    if(a==='lista'){fase='sin';ponFallas(0);return perfiles(pedido);}
    if(a==='volver'){quien='';return pintaLista();}
    if(a==='soy'){const u=de(b.dataset.x);if(!u)return;if(String(u.pin||'').trim()){quien=u.id;return pintaLista();}quitaRel();antes.entra(u.id,true);}}
  /* la app empieza a abrir: hasta saber si hay PIN, sólo la cortina */
  function empieza(){fase='espera';pedido=null;clearTimeout(relojEspera);relojEspera=setTimeout(()=>{if(fase==='espera')noAbrio();},20000);}
  /* ¿la base no tiene el PIN único (sin SQL 100 o sin permiso) o sólo falló? */
  async function sinSql(){
    if(navigator.onLine===false)return false;const k=PI().llaves(),c=PI().cliente();if(!k||!c)return false;
    try{const r=await Promise.race([c.rpc('nuvoor_pin_estado',{p_cuenta:k.cuenta,p_aparato:String(k.aparato),p_terminal:k.terminal||null}),new Promise(ok=>setTimeout(()=>ok({}),6000))]);return !!(r&&r.error&&/^(PGRST202|42883|42501)$/.test(r.error.code||''));}catch(e){return false;}
  }
  function noAbrio(){clearTimeout(relojEspera);fase='falla';ponFallas(fallas()+1);if(pedido)fallo();}
  function decide(si){clearTimeout(relojEspera);fase=si?'lista':'sin';ponFallas(0);const p=pedido;pedido=null;if(si||!p)return quitaRel();perfiles(p);}
  pideAcceso=function(opc){
    const nadie=vivo()&&candado.estado().sinPin;   /* nadie tiene PIN todavía: pedirlo no llevaría a ningún lado */
    if(!vivo()||(!candado.abierta()&&(fase==='espera'||nadie))){
      if(fase==='sin'||(nadie&&fase!=='espera'))return perfiles(opc);
      pedido=opc||{};bloqueado=!!(opc&&opc.bloqueo)||bloqueado;return fase==='falla'?fallo():espera_();
    }
    bloqueado=!!(opc&&opc.bloqueo)||bloqueado;if(candado.abierta())return;   /* ya está puesta: no se borra lo que alguien va escribiendo */
    olvida();$('#acceso').hidden=false;document.body.classList.add('sin-acceso','con-candado');
    if(typeof ANUN_TODOS!=='undefined'&&!ANUN_TODOS.length&&typeof cargaAnuncios==='function')cargaAnuncios();
    candado.bloquea({accion:opc&&opc.accion||''});quitaRel();
  };
  cierraAcceso=function(){document.body.classList.remove('con-candado');if(candado&&candado.abierta())candado.cierra();quitaRel();pedido=null;regresaAnuncio();antes.cierra();};
  /* checar desde Equipo: quien usa el aparato no repite su PIN; para otra persona se abre la pantalla y pone el suyo */
  abreCheca=function(id){
    if(!vivo())return antes.checa(id);
    if(!candado.estado().terminal){toast('Este aparato todavía no es checador. Se activa en Ajustes, Bloqueo.');return;}
    const mia=id===usuarioActual().id;pideAcceso({bloqueo:true});if(mia)candado.checar();
  };
  /* La base ya no manda los PIN: que alguien tenga uno se sabe por «pinConfigurado». La app sólo veía el PIN escrito en este aparato,
     y por eso al recargar decía «todavía no te reconoce» y ya no se bloqueaba, ni con el candado ni sola (reporte del 28 dic 2026).
     Sin internet no se bloquea a quien este aparato no puede revisar: se quedaría afuera de su propio taller. */
  const CONOCE='nv_pin_conoce',conoce=()=>{try{const o=JSON.parse(localStorage.getItem(CONOCE)||'{}');return o.cuenta===cuentaDe&&Array.isArray(o.ids)?o.ids:[];}catch(e){return [];}};
  function apuntaConoce(id){try{localStorage.setItem(CONOCE,JSON.stringify({cuenta:cuentaDe,ids:[...new Set(conoce().concat([id]))].slice(-80)}));}catch(e){}}
  tieneClave=function(u){
    if(!vivo())return antes.clave(u)||(tienePinNube(u)&&PI().activo()&&PI().permisoBase()&&navigator.onLine!==false);
    return tienePinNube(u)&&(navigator.onLine!==false||conoce().includes(u.id));
  };
  let ultimoToque=0;
  reiniciaInactividad=function(){antes.reinicia();if(vivo()&&!bloqueado&&Date.now()-ultimoToque>20000){ultimoToque=Date.now();const o=sigue();if(o&&o===usuarioActual().id)recuerda(o);}};

  /* la publicidad puede llegar con la pantalla ya puesta, sobre todo al abrir la app */
  const cargaAntes=cargaAnuncios;
  cargaAnuncios=async function(){
    await cargaAntes();if(!vivo()||!candado.abierta()||!anuncio||!anunciosDe('bloqueo').length)return;
    const g=$('.npk .npk-g');if(!g||g.querySelector('.npk-an'))return;
    const a=document.createElement('aside');a.className='npk-an';a.setAttribute('aria-label','Publicidad');g.append(a);g.closest('.npk').classList.remove('sin-an');a.append(anuncio);pintaAnuncioBloqueo();
  };

  /* ---- poner, cambiar y quitar un PIN: lo revisa la base, que sabe si otra persona ya lo tiene ---- */
  async function ponPin(id,pin){
    const u=equipo.find(x=>x.id===id);if(!u)throw Error('No encontré a esa persona.');pin=String(pin||'').trim();
    let r=await candado.guarda(id,pin);
    if(r.codigo==='persona'){u.pin='';await antes.equipo({estricto:true});r=await candado.guarda(id,pin);}
    if(!r.ok)throw Error(r.error||'No se pudo guardar el PIN.');
    u.pin='';u.pinConfigurado=true;await antes.equipo({estricto:true});candado.refresca().catch(()=>{});return true;
  }
  async function quitaPin(id){const u=equipo.find(x=>x.id===id),r=await candado.quitaPin(id);if(!r.ok)throw Error(r.error||'No se pudo quitar el PIN.');if(u){u.pin='';u.pinConfigurado=false;}await antes.equipo({estricto:true});candado.refresca().catch(()=>{});return true;}
  const enLinea=()=>vivo()&&navigator.onLine!==false;
  guardaPinEquipo=function(id,pin){return enLinea()?ponPin(id,pin):antes.pin(id,pin);};
  /* las pantallas de siempre escriben el PIN en la ficha y guardan el equipo: aquí se saca de la ficha y se manda a la base */
  guardaEquipo=async function(opc){
    if(!enLinea())return antes.equipo(opc);
    const L=equipo.filter(u=>String(u.pin||'').trim()).map(u=>[u,String(u.pin).trim()]),largo=candado.estado().largo||4;
    L.forEach(([u])=>{u.pin='';});let r;
    try{r=await antes.equipo(opc);}finally{L.forEach(([u,p])=>{if(!u.pin)u.pin=p;});}
    if(r===false)return r;
    for(const [u,pin] of L){
      if(pin.length<largo&&/^\d+$/.test(pin)&&!(opc&&opc.estricto))continue;   /* todavía lo está escribiendo */
      try{await ponPin(u.id,pin);}catch(e){u.pin='';const t=(u.nombre||'Esta persona')+' se quedó sin cambiar de PIN. '+e.message;if(opc&&opc.estricto)throw Error(t);setTimeout(()=>toast(t),1200);}
    }
    return true;
  };
  const lista=$('#clvLista');
  if(lista)lista.addEventListener('click',async e=>{
    const f=e.target.closest('[data-clv]');if(!f||!e.target.closest('[data-clvsw]')||!enLinea())return;
    const u=equipo.find(x=>x.id===f.dataset.clv);if(!u||!tienePinNube(u))return;
    e.stopImmediatePropagation();
    if(!await nConfirma('¿Quitarle el PIN a '+(u.nombre||'esta persona')+'?\n\nSin PIN no va a poder entrar ni checar.'))return;
    try{await quitaPin(u.id);toast((u.nombre||'Esta persona')+' ya no tiene PIN');}catch(x){toast(x.message);}
    renderClaves();pintaNotaBloqueo();
  },true);

  window.addEventListener('online',()=>{setTimeout(async()=>{if(!candado&&PI().permisoBase()){if(fase==='falla'&&pedido){await window.NuvoorCandado.arranca();return;}monta();}copia();},2500);});
  window.NuvoorCandado={
    empieza,sin:()=>decide(false),
    /* al abrir la app: si el negocio ya tiene PIN, se pide; regresa false cuando la base no tiene el PIN único */
    async arranca(){
      const base=PI().permisoBase()&&PI().llaves();if(!base){decide(false);return false;}
      const c=await Promise.race([monta(),new Promise(ok=>setTimeout(()=>ok(null),12000))]);if(!c){if(await sinSql()){decide(false);return false;}noAbrio();return true;}
      /* sin internet y sin nadie conocido en este aparato, el PIN no se puede revisar: se escoge el nombre */
      if(navigator.onLine===false&&!conoce().length){decide(false);return false;}
      const e=c.estado(),s=sigue();copia();   /* al bloquear se olvida quién estaba: si sigue apuntado, nadie bloqueó */
      if(e.sinPin){decide(false);return false;}
      clearTimeout(relojEspera);fase='lista';ponFallas(0);
      if(s){pedido=null;PI().entraConPin(s);recuerda(s);quitaRel();return true;}
      $('#acceso').hidden=true;pideAcceso({bloqueo:true});pedido=null;return true;
    },
    activo:vivo,estado:()=>vivo()?candado.estado():null,equipo:()=>candado.equipo(),libre:()=>candado.libre(),ajustes:d=>candado.ajustes(d),refresca:()=>candado.refresca().catch(()=>{}),
    registra:si=>candado.registra(si,'Checador '+(String(P.empresa&&P.empresa.nombre||'').trim()||'del negocio')),pendientes:()=>candado.pendientes(),
    /* el dueño confirmó su correo con un código: guarda su PIN nuevo y entra */
    async recupera(id,pin){
      const k=PI().llaves();
      try{await ponPin(id,pin);}
      catch(e){
        if(!/gerencia/i.test(e.message||''))throw e;
        await PI().cliente().rpc('rest_personal_fase1',{p_cuenta:k.cuenta,p_aparato:k.aparato,p_accion:'bloquear',p_datos:{}});await ponPin(id,pin);
      }
      try{await candado.refresca();}catch(e){}
      PI().entraConPin(id);recuerda(id);
    },
    ponPin,quitaPin,checar(){if(!vivo())return;pideAcceso({bloqueo:true});candado.checar();},_copia:copia
  };
})();
