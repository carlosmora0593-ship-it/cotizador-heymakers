/* Nuvoor Imprenta · Mensajes (Nexus, fase 1). 21 dic 2026.
   Una sola bandeja para WhatsApp, Messenger e Instagram. Contesta el equipo; Nexus (empresa aparte, con su propia IA en NVIDIA)
   se conecta en la fase 2 y aparece aquí como otro agente con sus modos Apagado / Copiloto / Automático.
   · Lee las tablas del SQL 72 con la sesión de quien entró (Admin y Ventas).
   · Manda y abre archivos con la función de Supabase «nexus-meta»; las llaves de Meta nunca llegan al navegador.
   · Sin íconos ni colores de las marcas: íconos genéricos y la paleta del negocio.
   · Con ?demo=1 (o NuvoorMensajes.demo()) usa conversaciones de ejemplo en memoria, sin red. */
(function(){
'use strict';
if(window.NuvoorMensajes)return;

const TIPOS={whatsapp:'WhatsApp',messenger:'Messenger',instagram:'Instagram'};
const LIMITE={whatsapp:4096,messenger:2000,instagram:1000};
const ICO={
  whatsapp:'<path d="M5.5 18.5 4 21l3-1a8.5 8.5 0 1 0-1.5-1.5Z"/><path d="M9.2 8.6c.3-.6.9-.6 1.2 0l.6 1.3c.1.3 0 .6-.2.8l-.5.5c.5 1.1 1.4 2 2.5 2.5l.5-.5c.2-.2.5-.3.8-.2l1.3.6c.6.3.6.9 0 1.2-.8.6-1.8.7-2.7.3a7.5 7.5 0 0 1-3.8-3.8c-.4-.9-.3-1.9.3-2.7Z"/>',
  messenger:'<path d="M12 3.5c-4.7 0-8.5 3.4-8.5 7.7 0 2.4 1.2 4.5 3.1 5.9V20.5l3-1.6c.8.2 1.6.3 2.4.3 4.7 0 8.5-3.4 8.5-7.7S16.7 3.5 12 3.5Z"/><path d="M8 13.5l2.6-2.6 2.2 1.6 3.2-2.5"/>',
  instagram:'<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="3.8"/><circle cx="17" cy="7" r=".9" fill="currentColor" stroke="none"/>',
  todos:'<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 3.5V16h0A2.5 2.5 0 0 1 4 13.5Z"/>',
  ajustes:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
  atras:'<path d="M15 18l-6-6 6-6"/>',
  enviar:'<path d="M4 12 20 4l-4 16-4-6.5Z"/><path d="m12 13.5 8-9.5"/>',
  nexus:'<path d="M12 3c.6 3.9 2.1 5.4 6 6-3.9.6-5.4 2.1-6 6-.6-3.9-2.1-5.4-6-6 3.9-.6 5.4-2.1 6-6Z"/><path d="M18.5 15.5c.3 1.6.9 2.2 2.5 2.5-1.6.3-2.2.9-2.5 2.5-.3-1.6-.9-2.2-2.5-2.5 1.6-.3 2.2-.9 2.5-2.5Z"/>',
  foto:'<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m21 16-5-5-8 8"/>',
  archivo:'<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
  lugar:'<path d="M12 21s-6.5-5.6-6.5-11A6.5 6.5 0 0 1 18.5 10c0 5.4-6.5 11-6.5 11Z"/><circle cx="12" cy="10" r="2.3"/>',
  persona:'<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>',
  candado:'<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.8a4 4 0 0 1 8 0v2.7"/>'
};
const ico=(n,cl)=>'<svg class="nxmIco'+(cl?' '+cl:'')+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(ICO[n]||'')+'</svg>';
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const H=24*3600e3;
const soloDig=s=>String(s||'').replace(/\D/g,'');
const mismoTel=(a,b)=>{a=soloDig(a);b=soloDig(b);return a.length>=10&&b.length>=10&&a.slice(-10)===b.slice(-10);};
const iniciales=n=>{const p=String(n||'').trim().split(/\s+/).filter(w=>/\p{L}/u.test(w));return p.length?((p[0].match(/\p{L}/u)||[''])[0]+((p[1]||'').match(/\p{L}/u)||[''])[0]).toUpperCase():'';};
const avatar=c=>{const i=iniciales(nombreDe(c));return i?esc(i):ico('persona','nxmPersona');};
function nombreDe(c){
  if(c.nombre)return c.nombre;
  if(c.tipo==='whatsapp'&&c.telefono)return c.telefono;
  return 'Cliente de '+TIPOS[c.tipo]+' · '+String(c.contacto||'').slice(-4);
}
function hora(iso){const d=new Date(iso);return isNaN(d)?'':d.toLocaleTimeString('es-MX',{hour:'numeric',minute:'2-digit'});}
function cuando(iso,ahora){
  const d=new Date(iso);if(isNaN(d))return '';
  const n=ahora||new Date(),hoy=new Date(n.getFullYear(),n.getMonth(),n.getDate());
  if(d>=hoy)return hora(iso);
  if(d>=new Date(hoy-864e5))return 'Ayer';
  if(n-d<6*864e5)return d.toLocaleDateString('es-MX',{weekday:'short'}).replace('.','');
  return d.toLocaleDateString('es-MX',{day:'numeric',month:'short'}).replace('.','');
}
function dia(iso){
  const d=new Date(iso),n=new Date(),hoy=new Date(n.getFullYear(),n.getMonth(),n.getDate());
  if(d>=hoy)return 'Hoy';if(d>=new Date(hoy-864e5))return 'Ayer';
  return d.toLocaleDateString('es-MX',{weekday:'long',day:'numeric',month:'long'});
}
function ventana(c,ahora){
  const t=c.ultima_entrada?new Date(c.ultima_entrada).getTime():0,quedan=t+H-(ahora||Date.now());
  return {abierta:quedan>0,quedan,hace:t?(ahora||Date.now())-t:0};
}
function duracion(ms){
  const h=Math.floor(ms/36e5),m=Math.max(1,Math.round((ms%36e5)/6e4));
  if(ms>=2*H)return Math.round(ms/H)+' días';
  if(h>=1)return h+' h'+(m&&h<5?' '+m+' min':'');
  return m+' min';
}

/* ====================== Fuentes de datos ====================== */
function apiReal(o){
  const sb=()=>o.cliente();
  const ok=r=>{if(r.error)throw r.error;return r.data;};
  async function funcion(cuerpo,binario){
    const c=sb();const s=c&&c.auth?(await c.auth.getSession()).data.session:null;
    if(!s)throw Error('Inicia sesión otra vez.');
    const r=await fetch(o.funciones()+'/nexus-meta',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+s.access_token,apikey:o.anon()},body:JSON.stringify(cuerpo)});
    if(binario&&r.ok)return r.blob();
    const d=await r.json().catch(()=>({}));
    if(!r.ok||d.ok===false)throw Error(d.error||(r.status===404?'Falta subir la función nexus-meta a Supabase.':'No se pudo. Intenta otra vez.'));
    return d;
  }
  return {
    async disponible(){const c=sb();if(!c)return false;const r=await c.rpc('nuvoor_nexus_disponible');return !r.error&&r.data===true;},
    async todo(cuenta){
      const c=sb();
      const [cv,ca,aj]=await Promise.all([
        c.from('nexus_conversaciones').select('*').eq('cuenta_id',cuenta).order('ultimo_mensaje',{ascending:false}).limit(400),
        c.from('nexus_canales').select('id,tipo,id_externo,nombre,activo').eq('cuenta_id',cuenta),
        c.from('nexus_ajustes').select('*').eq('cuenta_id',cuenta).maybeSingle()]);
      return {conversaciones:ok(cv)||[],canales:ok(ca)||[],ajustes:ok(aj)||null};
    },
    async mensajes(conv){
      const r=await sb().from('nexus_mensajes').select('id,direccion,autor,autor_nombre,clase,texto,media,estado,error,creado').eq('conversacion_id',conv).order('creado',{ascending:false}).limit(300);
      return (ok(r)||[]).reverse();
    },
    async accion(conv,accion,dato){return ok(await sb().rpc('nexus_accion',{p_conv:conv,p_accion:accion,p_dato:dato==null?null:String(dato)}));},
    enviar:(conv,texto,nombre)=>funcion({accion:'enviar',conversacion:conv,texto,nombre}),
    media:(msj)=>funcion({accion:'media',mensaje:msj},true),
    llaves:()=>funcion({accion:'estado'}),
    async puedoConectar(){const r=await sb().rpc('nexus_puedo_conectar');return !r.error&&r.data===true;},
    async guardaAjustes(cuenta,a){return ok(await sb().rpc('nexus_guarda_ajustes',{p_cuenta:cuenta,p_modo:'apagado',p_aviso_fuera:a.aviso_fuera||'',p_archivar_dias:a.archivar_dias}));},
    async conecta(cuenta,tipo,id,nombre){return ok(await sb().rpc('nexus_conecta_canal',{p_cuenta:cuenta,p_tipo:tipo,p_id_externo:id,p_nombre:nombre}));},
    async quita(canal){return ok(await sb().rpc('nexus_quita_canal',{p_canal:canal}));}
  };
}

/* Datos de ejemplo (Estampados del Centro). Todo vive en memoria: no sale nada a la red. */
function apiDemo(){
  const ahora=Date.now(),m=min=>new Date(ahora-min*6e4).toISOString();
  let n=0;const id=()=>'demo-'+(++n);
  const canales=[{id:'k1',tipo:'whatsapp',id_externo:'100200300400',nombre:'443 000 0000',activo:true},{id:'k2',tipo:'messenger',id_externo:'555000111',nombre:'Estampados del Centro',activo:true},{id:'k3',tipo:'instagram',id_externo:'17841400000000001',nombre:'@estampadosdelcentro',activo:true}];
  const conv=[],msjs={};
  function agrega(c,lista){
    c.id=id();c.cuenta_id='demo';c.creado=m(5000);c.archivada=!!c.archivada;c.estado=c.estado||'humano';c.motivo=c.motivo||'';c.asignado_nombre=c.asignado_nombre||'';c.cliente_id=null;
    msjs[c.id]=lista.map(x=>({id:id(),direccion:x[0]==='c'?'entra':'sale',autor:x[0]==='c'?'cliente':'persona',autor_nombre:x[0]==='c'?'':(x[3]||'Mariana'),clase:x[4]||'texto',texto:x[2],media:x[5]||{},estado:x[0]==='c'?'recibido':(x[6]||'leido'),error:'',creado:m(x[1])}));
    const ult=msjs[c.id][msjs[c.id].length-1],entradas=msjs[c.id].filter(x=>x.direccion==='entra');
    c.ultimo_mensaje=ult.creado;c.ultimo_texto=ult.texto||({imagen:'Foto',audio:'Nota de voz',ubicacion:'Ubicación',documento:'Archivo'}[ult.clase]||'Mensaje');c.ultimo_de=ult.autor;
    c.ultima_entrada=entradas.length?entradas[entradas.length-1].creado:null;conv.push(c);
  }
  agrega({tipo:'whatsapp',contacto:'5214431112233',nombre:'Laura Méndez',telefono:'+52 1 443 111 2233',sin_leer:2},[
    ['c',58,'Hola buenas tardes 👋'],['p',55,'¡Hola Laura! Gracias por escribir a Estampados del Centro. ¿En qué te ayudo?'],
    ['c',12,'Quiero 50 playeras blancas con el logo de mi cafetería al frente, a una tinta'],
    ['c',11,'',null,'imagen',{id:'1',mime:'image/jpeg'}],['c',10,'¿Para el viernes se puede?']]);
  agrega({tipo:'instagram',contacto:'7000001',nombre:'Diego Ruiz',sin_leer:1,estado:'te_necesita',motivo:'Pide descuento'},[
    ['c',95,'Vi sus tazas personalizadas en una publicación'],['c',94,'Si me llevo 30, ¿me hacen descuento?']]);
  agrega({tipo:'messenger',contacto:'6000002',nombre:'Papelería La Estrella',sin_leer:0,asignado_nombre:'Luis'},[
    ['c',300,'¿Tienen lona de 13 oz? Necesito una de 3×1 m con ojillos'],['p',290,'Sí, la tenemos. Te mando la cotización en un momento.','Luis'],
    ['p',285,'Lona 3×1 m, 13 oz, bastilla y 16 ojillos: $534.76 con IVA. ¿Te la aparto?','Luis'],['c',240,'Sí, va. Paso mañana a dejar el anticipo 👍']]);
  agrega({tipo:'whatsapp',contacto:'5214437778899',nombre:'',telefono:'+52 1 443 777 8899',sin_leer:0,asignado_nombre:'Mariana'},[
    ['c',1600,'Buenas, ¿cuánto cuestan 1,000 volantes media carta?'],['p',1590,'Hola, a una cara en couché de 150 g salen en $1,450. ¿Los necesitas a dos caras?'],['c',1580,'A una cara está bien, luego te confirmo']]);
  agrega({tipo:'messenger',contacto:'6000003',nombre:'Ana Torres',sin_leer:0},[
    ['c',3100,'¿Hasta qué hora abren el sábado?'],['p',3090,'De 10 a 2. ¡Te esperamos!']]);
  agrega({tipo:'instagram',contacto:'7000004',nombre:'Mariano Sport',sin_leer:0,archivada:true},[
    ['c',20000,'¿Hacen uniformes de futbol?'],['p',19990,'Sí, con sublimación completa. ¿Cuántos ocupas?']]);
  const ajustes={cuenta_id:'demo',modo:'apagado',aviso_fuera:'Gracias por escribir. Te contestamos de lunes a sábado de 9 a 7.',archivar_dias:7};
  const espera=ms=>new Promise(r=>setTimeout(r,ms));
  return {
    demo:true,
    async disponible(){return true;},
    async todo(){return {conversaciones:conv.map(c=>({...c})),canales:canales.map(c=>({...c})),ajustes:{...ajustes}};},
    async mensajes(c){return (msjs[c]||[]).map(x=>({...x}));},
    async accion(cid,accion,dato){
      const c=conv.find(x=>x.id===cid);if(!c)throw Error('No encontré la conversación.');
      if(accion==='leida')c.sin_leer=0;
      if(accion==='tomar'){c.asignado_nombre=String(dato||'');c.estado='humano';c.motivo='';c.archivada=false;}
      if(accion==='soltar')c.asignado_nombre='';
      if(accion==='cerrar'){c.estado='cerrada';c.sin_leer=0;}
      if(accion==='reabrir'){c.estado='humano';c.archivada=false;}
      if(accion==='archivar'){c.archivada=true;c.sin_leer=0;}
      if(accion==='desarchivar')c.archivada=false;
      if(accion==='nexus')throw Error('Nexus está apagado en este negocio: la conversación sigue con tu equipo.');
      return {...c};
    },
    async enviar(cid,texto,nombre){
      const c=conv.find(x=>x.id===cid);if(!ventana(c).abierta)throw Error('Pasaron más de 24 horas desde el último mensaje del cliente. Meta sólo deja escribirle con una plantilla aprobada.');
      const x={id:id(),direccion:'sale',autor:'persona',autor_nombre:nombre||'',clase:'texto',texto:String(texto).trim(),media:{},estado:'enviado',error:'',creado:new Date().toISOString()};
      msjs[cid].push(x);c.ultimo_mensaje=x.creado;c.ultimo_texto=x.texto;c.ultimo_de='persona';c.sin_leer=0;c.estado='humano';if(!c.asignado_nombre)c.asignado_nombre=nombre||'';
      await espera(250);return {ok:true,mensaje_id:x.id,estado:'enviado'};
    },
    async media(){
      const svg='<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360"><rect width="480" height="360" rx="24" fill="#4458a4"/><circle cx="240" cy="160" r="70" fill="#79cce0"/><text x="240" y="300" font-family="sans-serif" font-size="30" fill="#fff" text-anchor="middle">Logo de ejemplo</text></svg>';
      return new Blob([svg],{type:'image/svg+xml'});
    },
    async llaves(){return {ok:true,puede_conectar:true,llaves:{app_secret:true,verify_token:true,whatsapp:true,messenger:true,instagram:false}};},
    async puedoConectar(){return true;},
    async guardaAjustes(_c,a){Object.assign(ajustes,{aviso_fuera:a.aviso_fuera,archivar_dias:a.archivar_dias});return {ok:true};},
    async conecta(_c,tipo,idx,nombre){canales.push({id:id(),tipo,id_externo:idx,nombre,activo:true});return {ok:true};},
    async quita(k){const c=canales.find(x=>x.id===k);if(c)c.activo=false;return {ok:true};}
  };
}

/* ====================== La pantalla ====================== */
function crear(o){
  const root=o.root;
  const E={api:null,listo:false,falta:'',conv:[],canales:[],ajustes:null,abierta:null,msjs:[],filtro:'todos',busca:'',ver:'bandeja',solo:'',
    cargando:false,enviando:false,ultimaCarga:0,timer:null,fotos:{},llaves:null,puedeConectar:false,cuentaVista:null,error:''};
  const api=()=>E.api||(E.api=(o.demo&&o.demo())?apiDemo():apiReal(o));
  const admin=()=>o.rol()==='admin';
  const persona=()=>String(o.persona()||'').slice(0,60);

  function filtradas(){
    const q=E.busca.trim().toLowerCase(),dias=(E.ajustes&&E.ajustes.archivar_dias)||7,ahora=Date.now();
    const vieja=c=>!c.sin_leer&&c.estado!=='te_necesita'&&ahora-new Date(c.ultimo_mensaje).getTime()>dias*H;
    return E.conv.filter(c=>{
      const arch=c.archivada||vieja(c);
      if(E.solo==='archivadas'?!arch:arch)return false;
      if(E.filtro!=='todos'&&c.tipo!==E.filtro)return false;
      if(E.solo==='sinleer'&&!c.sin_leer)return false;
      if(E.solo==='mias'&&c.asignado_nombre!==persona())return false;
      if(E.solo==='tenecesita'&&c.estado!=='te_necesita')return false;
      if(q&&!(nombreDe(c)+' '+(c.telefono||'')+' '+(c.ultimo_texto||'')).toLowerCase().includes(q))return false;
      return true;
    });
  }
  const noLeidos=()=>E.conv.filter(c=>!c.archivada&&c.sin_leer>0).length;

  /* ---------- carga ---------- */
  async function carga(silencio){
    const cuenta=o.cuenta();
    if(!api().demo&&(!o.cliente()||!cuenta)){E.falta='sesion';pinta();return;}
    if(E.cargando)return;E.cargando=true;
    try{
      if(!E.listo){
        if(!await api().disponible()){E.falta='sql';pinta();return;}
        E.listo=true;E.falta='';
      }
      if(E.cuentaVista!==cuenta){E.cuentaVista=cuenta;E.abierta=null;E.msjs=[];}
      const d=await api().todo(cuenta);
      const antes=E.abierta&&E.conv.find(c=>c.id===E.abierta);
      E.conv=d.conversaciones;E.canales=d.canales;E.ajustes=d.ajustes||{modo:'apagado',aviso_fuera:'',archivar_dias:7};E.error='';
      E.ultimaCarga=Date.now();
      const ahora=E.abierta&&E.conv.find(c=>c.id===E.abierta);
      if(ahora&&(!antes||antes.ultimo_mensaje!==ahora.ultimo_mensaje||!E.msjs.length))await cargaMensajes(true);
      o.badge&&o.badge(noLeidos());
    }catch(e){E.error=e.message||'No se pudieron leer los mensajes.';if(!silencio)o.toast&&o.toast(E.error);}
    finally{E.cargando=false;}
    pinta();
  }
  async function cargaMensajes(sinPintar){
    if(!E.abierta)return;
    const id=E.abierta;const l=await api().mensajes(id);if(E.abierta!==id)return;
    E.msjs=l;const c=E.conv.find(x=>x.id===id);
    if(c&&c.sin_leer){c.sin_leer=0;api().accion(id,'leida').catch(()=>{});o.badge&&o.badge(noLeidos());}
    if(!sinPintar)pinta();
  }

  /* ---------- pintar ---------- */
  function cabecera(){
    const modo=(E.ajustes&&E.ajustes.modo)||'apagado';
    return '<header class="nxmCab"><div class="nxmTit"><h2>'+(E.ver==='ajustes'?'Ajustes de Mensajes':'Mensajes')+'</h2>'+
      '<small>'+(E.ver==='ajustes'?'Canales, Nexus y cuándo se archiva':'WhatsApp, Messenger e Instagram en una sola bandeja')+'</small></div>'+
      '<span class="nxmNexus" title="Nexus es un agente aparte que se conecta a Nuvoor. Por ahora contesta tu equipo.">'+ico('nexus')+'Nexus · '+({apagado:'Apagado',copiloto:'Copiloto',automatico:'Automático'}[modo])+'</span>'+
      (E.ver==='ajustes'?'<button class="btn sm" type="button" data-nxm="bandeja">'+ico('atras')+'Bandeja</button>':
       (admin()?'<button class="btn sm" type="button" data-nxm="ajustes">'+ico('ajustes')+'Ajustes</button>':''))+'</header>';
  }
  function aviso(t,d,extra){return '<div class="nxmAviso card"><div class="body"><b>'+t+'</b><p>'+d+'</p>'+(extra||'')+'</div></div>';}
  function pinta(){
    if(!root)return;
    root.classList.add('nxm');
    if(E.falta==='sesion'){root.innerHTML=cabecera()+aviso('Inicia sesión para ver tus mensajes','Mensajes vive en la nube del negocio: entra con tu cuenta.');return;}
    if(E.falta==='sql'){root.innerHTML=cabecera()+aviso('Falta un paso para encender Mensajes','Hay que correr el SQL 72 («Mensajes: WhatsApp, Messenger e Instagram») en Nuvoor Lab → Base de datos. Después, esta pantalla se llena sola.');return;}
    if(E.ver==='ajustes'){root.innerHTML=cabecera()+pintaAjustes();return;}
    const lista=filtradas(),c=E.abierta&&E.conv.find(x=>x.id===E.abierta);
    root.dataset.vista=c?'chat':'lista';
    root.innerHTML=cabecera()+
      (!E.canales.some(k=>k.activo)?aviso('Todavía no hay canales conectados','Cuando Nuvoor conecte el WhatsApp, la página de Facebook o el Instagram de tu negocio, los mensajes van a llegar aquí.'+(admin()?' Revisa el estado en <b>Ajustes</b>.':''),''):'')+
      '<div class="nxmCaja"><aside class="nxmLista" aria-label="Conversaciones">'+pintaFiltros()+
      '<div class="nxmFilas" role="list">'+(lista.length?lista.map(fila).join(''):'<div class="empty">'+(E.conv.length?'Nada con ese filtro.':'Sin conversaciones todavía.')+'</div>')+'</div></aside>'+
      '<section class="nxmChat" aria-label="Conversación">'+(c?pintaChat(c):'<div class="nxmVacio">'+ico('todos')+'<b>Escoge una conversación</b><span>Las que tienen un número esperan respuesta.</span></div>')+'</section></div>';
    const cuerpo=root.querySelector('.nxmHilo');if(cuerpo)cuerpo.scrollTop=cuerpo.scrollHeight;
  }
  function pintaFiltros(){
    const cuenta=t=>E.conv.filter(c=>!c.archivada&&(t==='todos'||c.tipo===t)&&c.sin_leer>0).length;
    const chip=(t,et)=>{const n=cuenta(t);return '<button type="button" class="nxmChip'+(E.filtro===t?' on':'')+'" data-nxm-filtro="'+t+'" aria-pressed="'+(E.filtro===t)+'">'+ico(t)+'<span>'+et+'</span>'+(n?'<i>'+n+'</i>':'')+'</button>';};
    const solo=(t,et)=>'<button type="button" class="nxmSolo'+(E.solo===t?' on':'')+'" data-nxm-solo="'+t+'" aria-pressed="'+(E.solo===t)+'">'+et+'</button>';
    return '<div class="nxmCanales" role="group" aria-label="Canal">'+chip('todos','Todos')+chip('whatsapp','WhatsApp')+chip('messenger','Messenger')+chip('instagram','Instagram')+'</div>'+
      '<input class="nxmBusca" type="search" placeholder="Buscar nombre, teléfono o mensaje" aria-label="Buscar conversación" value="'+esc(E.busca)+'" data-nxm-busca>'+
      '<div class="nxmSolos">'+solo('sinleer','Sin leer')+solo('tenecesita','Te necesitan')+solo('mias','Mías')+solo('archivadas','Archivadas')+'</div>';
  }
  function fila(c){
    const tu=c.ultimo_de!=='cliente'?'<span class="nxmTu">'+(c.ultimo_de==='nexus'?'Nexus: ':'Tú: ')+'</span>':'';
    return '<button type="button" role="listitem" class="nxmFila'+(c.id===E.abierta?' on':'')+(c.sin_leer?' nueva':'')+'" data-nxm-abre="'+esc(c.id)+'">'+
      '<span class="nxmAv">'+avatar(c)+'<span class="nxmAvCanal" title="'+TIPOS[c.tipo]+'">'+ico(c.tipo)+'</span></span>'+
      '<span class="nxmFilaTxt"><span class="nxmFilaArr"><b>'+esc(nombreDe(c))+'</b><time>'+esc(cuando(c.ultimo_mensaje))+'</time></span>'+
      '<span class="nxmFilaAbj"><span class="nxmPrev">'+tu+esc(c.ultimo_texto||'')+'</span>'+(c.sin_leer?'<i class="nxmNum" aria-label="'+c.sin_leer+' sin leer">'+c.sin_leer+'</i>':'')+'</span>'+
      '<span class="nxmEtiq">'+(c.estado==='te_necesita'?'<em class="nxmTe">Te necesita'+(c.motivo?' · '+esc(c.motivo):'')+'</em>':'')+
      (c.estado==='cerrada'?'<em>Cerrada</em>':'')+(c.asignado_nombre?'<em>'+esc(c.asignado_nombre)+'</em>':'')+'</span></span></button>';
  }
  function clienteDe(c){
    const l=(o.clientes&&o.clientes())||[];
    return (c.cliente_id&&l.find(x=>x.id===c.cliente_id))||(c.telefono&&l.find(x=>mismoTel(x.tel,c.telefono)))||null;
  }
  function pintaChat(c){
    const v=ventana(c),cli=clienteDe(c),lim=LIMITE[c.tipo];
    let ult='',html='';
    for(const m of E.msjs){
      const d=dia(m.creado);if(d!==ult){html+='<div class="nxmDia"><span>'+esc(d)+'</span></div>';ult=d;}
      html+=burbuja(m,c);
    }
    const sub=[TIPOS[c.tipo],c.tipo==='whatsapp'?c.telefono:'',cli?'Cliente: '+(cli.nombre||cli.razon||''):''].filter(Boolean).join(' · ');
    const asignado=c.asignado_nombre?'<span class="nxmQuien">Atiende <b>'+esc(c.asignado_nombre)+'</b></span>':'<span class="nxmQuien">Sin asignar</span>';
    return '<header class="nxmChatCab"><button type="button" class="nxmAtras" data-nxm="lista" aria-label="Regresar a la bandeja">'+ico('atras')+'</button>'+
      '<span class="nxmAv">'+avatar(c)+'<span class="nxmAvCanal">'+ico(c.tipo)+'</span></span>'+
      '<span class="nxmChatTit"><b>'+esc(nombreDe(c))+'</b><small>'+esc(sub)+'</small></span>'+
      '<span class="nxmAcc">'+asignado+
        (c.asignado_nombre!==persona()?'<button type="button" class="btn sm" data-nxm-acc="tomar">Tomar</button>':'<button type="button" class="btn sm" data-nxm-acc="soltar">Soltar</button>')+
        '<button type="button" class="btn sm primary" data-nxm="cotizar">Cotizar</button>'+
        (c.estado==='cerrada'?'<button type="button" class="btn sm" data-nxm-acc="reabrir">Reabrir</button>':'<button type="button" class="btn sm" data-nxm-acc="cerrar">Cerrar</button>')+
        (c.archivada?'<button type="button" class="btn sm" data-nxm-acc="desarchivar">Sacar del archivo</button>':'<button type="button" class="btn sm" data-nxm-acc="archivar">Archivar</button>')+
      '</span></header>'+
      (c.estado==='te_necesita'?'<div class="nxmBanda te">'+ico('nexus')+'<span><b>Te necesita</b>'+(c.motivo?' · '+esc(c.motivo):'')+'. Toma la conversación para contestar.</span></div>':'')+
      '<div class="nxmHilo" aria-live="polite">'+(html||'<div class="empty">Cargando…</div>')+'</div>'+
      (v.abierta?
        '<form class="nxmEscribe" data-nxm-form><textarea rows="1" maxlength="'+lim+'" placeholder="Escribe tu respuesta" aria-label="Respuesta" data-nxm-texto></textarea>'+
        '<button class="btn primary nxmEnviar" type="submit"'+(E.enviando?' disabled':'')+' aria-label="Mandar">'+ico('enviar')+'<span>Mandar</span></button>'+
        '<small class="nxmVentana">Puedes contestar durante '+esc(duracion(v.quedan))+' más · '+TIPOS[c.tipo]+' acepta hasta '+lim.toLocaleString('es-MX')+' letras</small></form>':
        '<div class="nxmCerrada">'+ico('candado')+'<span><b>'+(c.ultima_entrada?'Pasaron '+esc(duracion(v.hace))+' desde su último mensaje.':'El cliente todavía no te ha escrito por aquí.')+'</b> '+TIPOS[c.tipo]+' sólo deja contestar en las 24 horas que siguen al mensaje del cliente. Para escribirle después hace falta una plantilla aprobada por Meta (llega en la fase de seguimiento).</span></div>');
  }
  function burbuja(m){
    const sale=m.direccion==='sale';
    let cuerpo='';
    if(m.clase==='imagen'||m.clase==='sticker'){
      const f=E.fotos[m.id];
      cuerpo=f&&f.url?'<img class="nxmFoto" src="'+esc(f.url)+'" alt="Foto que mandó el cliente">':
        '<button type="button" class="nxmMedia" data-nxm-media="'+esc(m.id)+'">'+ico('foto')+(f&&f.cargando?'Abriendo…':f&&f.error?esc(f.error):(m.clase==='sticker'?'Ver sticker':'Ver foto'))+'</button>';
    }else if(m.clase==='documento'||m.clase==='audio'||m.clase==='video'){
      const et={documento:'Abrir archivo',audio:'Escuchar nota de voz',video:'Ver video'}[m.clase];
      cuerpo='<button type="button" class="nxmMedia" data-nxm-media="'+esc(m.id)+'">'+ico('archivo')+esc((m.media&&m.media.nombre)||et)+'</button>';
    }else if(m.clase==='ubicacion'){
      const la=Number(m.media&&m.media.lat),lo=Number(m.media&&m.media.lng);
      cuerpo=(isFinite(la)&&isFinite(lo)&&(la||lo))?'<a class="nxmMedia" target="_blank" rel="noopener" href="https://www.google.com/maps?q='+la+','+lo+'">'+ico('lugar')+'Ver ubicación en el mapa</a>':'<span class="nxmMedia">'+ico('lugar')+'Ubicación</span>';
    }else if(m.clase==='reaccion'){
      cuerpo='<span class="nxmReac">Reaccionó '+esc(m.texto)+'</span>';
    }else if(m.clase==='otro'){
      cuerpo='<span class="nxmOtro">Mandó algo que todavía no se puede ver aquí. Revísalo en el teléfono.</span>';
    }
    const txt=m.clase!=='reaccion'&&m.texto?'<p>'+esc(m.texto).replace(/\n/g,'<br>')+'</p>':'';
    const marca=sale?{enviando:'<i class="nxmEst">Mandando…</i>',enviado:'<i class="nxmEst" title="Enviado">✓</i>',entregado:'<i class="nxmEst" title="Entregado">✓✓</i>',leido:'<i class="nxmEst leido" title="Leído">✓✓</i>',fallo:'<i class="nxmEst fallo">No se mandó</i>'}[m.estado]||'':'';
    const quien=sale&&m.autor_nombre?'<span class="nxmAutor">'+(m.autor==='nexus'?ico('nexus')+'Nexus':esc(m.autor_nombre))+'</span>':'';
    return '<div class="nxmB '+(sale?'sale':'entra')+(m.estado==='fallo'?' falla':'')+'">'+quien+cuerpo+txt+
      (m.estado==='fallo'&&m.error?'<small class="nxmErr">'+esc(m.error)+'</small>':'')+
      '<span class="nxmPie"><time>'+esc(hora(m.creado))+'</time>'+marca+'</span></div>';
  }
  function pintaAjustes(){
    const k=t=>E.canales.find(x=>x.tipo===t&&x.activo);
    const L=E.llaves&&E.llaves.llaves,ll=(b,t)=>'<li class="'+(b?'si':'no')+'">'+(b?'✓ ':'○ ')+t+'</li>';
    const urlFn=(o.funciones&&o.funciones()?o.funciones()+'/nexus-meta':'');
    const modo=(E.ajustes&&E.ajustes.modo)||'apagado';
    const op=(v,t,d,dis)=>'<label class="nxmModo'+(modo===v?' on':'')+(dis?' off':'')+'"><input type="radio" name="nxmModo" value="'+v+'"'+(modo===v?' checked':'')+(dis?' disabled':'')+'><b>'+t+'</b><small>'+d+'</small></label>';
    return '<div class="nxmAjustes">'+
      '<div class="card"><header><h2>'+ico('nexus')+'Nexus, el agente</h2></header><div class="body">'+
        '<p class="hint">Nexus es un servicio aparte, con su propia inteligencia, que se conecta a Nuvoor y aparece como otro integrante del equipo. Por ahora está apagado: los mensajes los contesta tu equipo.</p>'+
        '<div class="nxmModos">'+op('apagado','Apagado','Sólo personas contestan.')+op('copiloto','Copiloto','Nexus sugiere y una persona manda.',true)+op('automatico','Automático','Nexus contesta solo y te avisa cuando te necesita.',true)+'</div>'+
        '<small class="hint">Copiloto y Automático se prenden cuando el servicio de Nexus esté conectado a tu negocio (fase 2).</small></div></div>'+
      '<div class="card"><header><h2>Canales</h2></header><div class="body"><ul class="nxmCanalLista">'+
        ['whatsapp','messenger','instagram'].map(t=>{const c=k(t);return '<li>'+ico(t)+'<span><b>'+TIPOS[t]+'</b><small>'+(c?esc(c.nombre||'Conectado')+' · '+esc(c.id_externo):'Sin conectar')+'</small></span>'+
          (c?'<em class="si">Conectado</em>'+(E.puedeConectar?'<button type="button" class="btn sm" data-nxm-quita="'+esc(c.id)+'">Desconectar</button>':''):'<em>Pendiente</em>')+'</li>';}).join('')+'</ul>'+
        (E.puedeConectar?
          '<form class="nxmConecta" data-nxm-conecta><b>Conectar un canal (sólo Nuvoor)</b><div class="nxmFila3"><select data-nxm-ctipo aria-label="Canal"><option value="whatsapp">WhatsApp</option><option value="messenger">Messenger</option><option value="instagram">Instagram</option></select>'+
          '<input data-nxm-cid inputmode="numeric" placeholder="Identificador que da Meta (sólo números)" aria-label="Identificador del canal">'+
          '<input data-nxm-cnombre maxlength="80" placeholder="Cómo se llama (ej. 443 000 0000)" aria-label="Nombre del canal"></div>'+
          '<small class="hint">WhatsApp: «Identificador del número de teléfono». Messenger: el identificador de la página. Instagram: el de la cuenta profesional.</small>'+
          '<button class="btn sm primary" type="submit">Conectar</button></form>'+
          '<div class="nxmLlaves"><b>Llaves en los secretos de Supabase</b>'+(L?'<ul>'+ll(L.app_secret,'META_APP_SECRET')+ll(L.verify_token,'META_VERIFY_TOKEN')+ll(L.whatsapp,'WHATSAPP_TOKEN')+ll(L.messenger,'PAGE_TOKEN')+ll(L.instagram,'INSTAGRAM_TOKEN (o PAGE_TOKEN)')+'</ul>':'<p class="hint">'+(E.llavesError?esc(E.llavesError):'Revisando…')+'</p>')+
          (urlFn?'<p class="hint">Dirección del webhook para Meta: <code>'+esc(urlFn)+'</code></p>':'')+'</div>':
          '<p class="hint">Nuvoor conecta los canales de tu negocio. Escríbenos y lo hacemos contigo.</p>')+
      '</div></div>'+
      '<form class="card" data-nxm-ajustes><header><h2>Cómo se acomoda la bandeja</h2></header><div class="body">'+
        '<label class="f">Mensaje fuera de horario (Nexus lo usará cuando esté encendido)<textarea maxlength="600" rows="2" data-nxm-fuera>'+esc((E.ajustes&&E.ajustes.aviso_fuera)||'')+'</textarea></label>'+
        '<label class="f">Archivar las conversaciones sin movimiento después de<span class="nxmDias"><input type="number" min="1" max="90" value="'+((E.ajustes&&E.ajustes.archivar_dias)||7)+'" data-nxm-dias aria-label="Días"> días</span></label>'+
        '<small class="hint">Las que te necesitan o tienen mensajes sin leer nunca se archivan solas.</small>'+
        '<div><button class="btn primary" type="submit">Guardar</button></div></div></form>'+
    '</div>';
  }

  /* ---------- acciones ---------- */
  async function abre(id){
    E.abierta=id;E.msjs=[];pinta();
    try{await cargaMensajes();}catch(e){o.toast&&o.toast(e.message||'No se pudo abrir la conversación.');}
    const t=root.querySelector('[data-nxm-texto]');if(t&&window.innerWidth>=900)t.focus();
  }
  async function accion(a){
    const c=E.conv.find(x=>x.id===E.abierta);if(!c)return;
    try{
      const r=await api().accion(c.id,a,a==='tomar'?persona():null);
      if(r&&r.id)Object.assign(c,r);
      if(a==='archivar'||a==='cerrar')E.abierta=window.innerWidth<900?null:E.abierta;
      o.toast&&o.toast({tomar:'Ahora la atiendes tú',soltar:'Quedó sin asignar',cerrar:'Conversación cerrada',reabrir:'Conversación abierta',archivar:'Se fue al archivo',desarchivar:'Regresó a la bandeja'}[a]||'Listo');
    }catch(e){o.toast&&o.toast(e.message||'No se pudo.');}
    pinta();carga(true);
  }
  async function manda(form){
    const c=E.conv.find(x=>x.id===E.abierta),t=form.querySelector('[data-nxm-texto]'),txt=String(t.value||'').trim();
    if(!c||!txt||E.enviando)return;
    if(txt.length>LIMITE[c.tipo]){o.toast&&o.toast(TIPOS[c.tipo]+' acepta hasta '+LIMITE[c.tipo]+' letras.');return;}
    E.enviando=true;
    const tmp={id:'tmp',direccion:'sale',autor:'persona',autor_nombre:persona(),clase:'texto',texto:txt,media:{},estado:'enviando',error:'',creado:new Date().toISOString()};
    E.msjs.push(tmp);t.value='';pinta();
    try{
      const r=await api().enviar(c.id,txt,persona());
      if(r&&r.ok===false)throw Error(r.error||'Meta no aceptó el mensaje.');
      if(r&&r.error){o.toast&&o.toast(r.error);}
    }catch(e){tmp.estado='fallo';tmp.error=e.message||'No se mandó.';o.toast&&o.toast(tmp.error);const nt=root.querySelector('[data-nxm-texto]');if(nt&&!nt.value)nt.value=txt;}
    finally{E.enviando=false;}
    if(tmp.estado!=='fallo'){await cargaMensajes(true).catch(()=>{});await carga(true);}else pinta();
  }
  async function verMedia(id){
    const f=E.fotos[id]||(E.fotos[id]={});if(f.cargando)return;
    const m=E.msjs.find(x=>x.id===id);f.cargando=true;f.error='';pinta();
    try{
      const b=await api().media(id),url=URL.createObjectURL(b);
      if(m&&(m.clase==='imagen'||m.clase==='sticker')&&/^image\//.test(b.type))f.url=url;else window.open(url,'_blank','noopener');
    }catch(e){f.error=e.message||'No se pudo abrir.';}
    f.cargando=false;pinta();
  }
  async function abreAjustes(){
    E.ver='ajustes';pinta();
    try{E.puedeConectar=await api().puedoConectar();}catch(e){E.puedeConectar=false;}
    if(E.puedeConectar){try{E.llaves=await api().llaves();E.llavesError='';}catch(e){E.llavesError=e.message;}}
    pinta();
  }
  function cotizar(){
    const c=E.conv.find(x=>x.id===E.abierta);if(!c||!o.cotizar)return;
    const cli=clienteDe(c);
    o.cotizar({nombre:cli?(cli.nombre||cli.razon):nombreDe(c),tel:cli?cli.tel:(c.telefono||''),clienteId:cli?cli.id:null,ref:'Mensaje de '+TIPOS[c.tipo]});
  }

  root.addEventListener('click',e=>{
    const b=e.target.closest('[data-nxm],[data-nxm-filtro],[data-nxm-solo],[data-nxm-abre],[data-nxm-acc],[data-nxm-media],[data-nxm-quita]');if(!b)return;
    if(b.dataset.nxmFiltro){E.filtro=b.dataset.nxmFiltro;pinta();return;}
    if(b.dataset.nxmSolo){E.solo=E.solo===b.dataset.nxmSolo?'':b.dataset.nxmSolo;pinta();return;}
    if(b.dataset.nxmAbre){abre(b.dataset.nxmAbre);return;}
    if(b.dataset.nxmAcc){accion(b.dataset.nxmAcc);return;}
    if(b.dataset.nxmMedia){verMedia(b.dataset.nxmMedia);return;}
    if(b.dataset.nxmQuita){api().quita(b.dataset.nxmQuita).then(()=>carga(true)).then(()=>{pinta();o.toast&&o.toast('Canal desconectado');}).catch(er=>o.toast&&o.toast(er.message));return;}
    const a=b.dataset.nxm;
    if(a==='lista'){E.abierta=null;E.msjs=[];pinta();}
    if(a==='ajustes')abreAjustes();
    if(a==='bandeja'){E.ver='bandeja';pinta();}
    if(a==='cotizar')cotizar();
  });
  root.addEventListener('input',e=>{
    if(e.target.matches('[data-nxm-busca]')){E.busca=e.target.value;const pos=e.target.selectionStart;pinta();const n=root.querySelector('[data-nxm-busca]');if(n){n.focus();try{n.setSelectionRange(pos,pos);}catch(_){}}}
    if(e.target.matches('[data-nxm-texto]')){const t=e.target;t.style.height='auto';t.style.height=Math.min(t.scrollHeight,160)+'px';}
  });
  root.addEventListener('keydown',e=>{
    if(e.target.matches('[data-nxm-texto]')&&e.key==='Enter'&&!e.shiftKey&&window.innerWidth>=900){e.preventDefault();manda(e.target.form);}
  });
  root.addEventListener('submit',async e=>{
    const f=e.target;e.preventDefault();
    if(f.matches('[data-nxm-form]'))return manda(f);
    if(f.matches('[data-nxm-ajustes]')){
      try{await api().guardaAjustes(o.cuenta(),{aviso_fuera:f.querySelector('[data-nxm-fuera]').value,archivar_dias:Number(f.querySelector('[data-nxm-dias]').value)||7});o.toast&&o.toast('Ajustes guardados');await carga(true);}
      catch(er){o.toast&&o.toast(er.message||'No se pudo guardar.');}
    }
    if(f.matches('[data-nxm-conecta]')){
      const tipo=f.querySelector('[data-nxm-ctipo]').value,id=soloDig(f.querySelector('[data-nxm-cid]').value),nom=f.querySelector('[data-nxm-cnombre]').value.trim();
      if(id.length<5){o.toast&&o.toast('El identificador son sólo números (lo da Meta).');return;}
      try{await api().conecta(o.cuenta(),tipo,id,nom);o.toast&&o.toast(TIPOS[tipo]+' conectado');await carga(true);}
      catch(er){o.toast&&o.toast(er.message||'No se pudo conectar.');}
    }
  });

  /* ---------- vida ---------- */
  function visible(){return !!root&&!root.hidden&&!root.closest('[hidden]')&&!document.hidden;}
  function late(){
    clearTimeout(E.timer);
    E.timer=setTimeout(async()=>{
      if(E.listo&&(visible()||Date.now()-E.ultimaCarga>60000))await carga(true);
      late();
    },visible()?8000:60000);
  }
  return {
    async mostrar(){E.ver=E.ver==='ajustes'?'ajustes':'bandeja';pinta();await carga();late();},
    refresca:()=>carga(true),
    noLeidos,
    estado:()=>E,
    _abre:abre
  };
}

window.NuvoorMensajes={crear,_util:{ventana,duracion,mismoTel,nombreDe,apiDemo}};
})();
