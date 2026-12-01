/* Pantalla de pedidos y aviso de platillos listos (30 nov 2026).
   - Pantalla para TV: sólo lectura, como en el cine. «En cocina» a la izquierda y
     «Listo para servir» a la derecha. No se bloquea y para salir pide el PIN de gerencia.
   - Aviso de listo: sólo en el teléfono de quien mandó el pedido (vibración, sonido corto
     y una franja arriba). Nadie más recibe el aviso.
   Recibe los datos de la página en inicia(); no guarda comandas ni cambia nada. */
(function(){
  'use strict';
  const LLAVE_TV='nuvoor_pantalla_cocina';
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let D=null,tv=null,pintaTimer=0,despierto=0,wake=null,sonido=true,listosTV=new Set(),primeraTV=true;
  let vistos=null,avisoTimer=0;

  /* ---------- quién mandó cada platillo ---------- */
  const envio=(c,l)=>l.enviadaPor||c.meseroId||'';
  const enCocina=l=>l.enviada&&!l.cancelada&&(l.estado==='pedido'||l.estado==='preparando'||!l.estado);
  const listo=l=>l.enviada&&!l.cancelada&&l.estado==='listo';
  /* Sólo avisa lo que se terminó hace poco: si los datos llegan tarde de la nube
     (al abrir la app o tras perder señal), no suena por platillos de hace rato. */
  const reciente=l=>{const ts=Number(l.listoTs);if(ts>0)return Date.now()-ts<180000;return l.listoA?D.haceMin(l.listoA)<=3:true;};

  /* ---------- sonido corto (sin archivos) ---------- */
  let audio=null;
  function campana(){
    try{
      audio=audio||new (window.AudioContext||window.webkitAudioContext)();
      if(audio.state==='suspended')audio.resume();
      const t=audio.currentTime;
      [[880,0],[1318.5,.16]].forEach(([f,d])=>{
        const o=audio.createOscillator(),g=audio.createGain();
        o.type='sine';o.frequency.value=f;
        g.gain.setValueAtTime(.0001,t+d);g.gain.exponentialRampToValueAtTime(.22,t+d+.02);g.gain.exponentialRampToValueAtTime(.0001,t+d+.45);
        o.connect(g).connect(audio.destination);o.start(t+d);o.stop(t+d+.5);
      });
    }catch(_){}
  }

  /* ---------- aviso para quien mandó el pedido ---------- */
  function revisaListos(){
    if(!D||tv)return;
    const yo=D.yo();if(!yo||!yo.id)return;
    const ahora=new Set(),mios={};
    D.comandas().forEach(c=>(c.lineas||[]).forEach(l=>{
      if(!listo(l))return;
      ahora.add(l.id);
      if(vistos&&!vistos.has(l.id)&&envio(c,l)===yo.id&&reciente(l)){(mios[c.id]=mios[c.id]||{c,n:0}).n+=Number(l.cant)>0&&!l.unidadVenta?Number(l.cant):1;}
    }));
    const primera=!vistos;vistos=ahora;
    if(primera)return;           /* lo que ya estaba listo al abrir no avisa */
    const grupos=Object.values(mios);if(!grupos.length)return;
    const texto=grupos.map(({c,n})=>D.nombre(c)+': '+n+' platillo'+(n===1?'':'s')+' listo'+(n===1?'':'s')).join(' · ');
    muestraAviso(texto);
    try{navigator.vibrate&&navigator.vibrate([220,120,220]);}catch(_){}
    campana();
  }
  function muestraAviso(texto){
    let a=document.getElementById('pcAviso');
    if(!a){
      a=document.createElement('button');a.type='button';a.id='pcAviso';a.className='pcAviso';a.setAttribute('role','status');
      a.innerHTML='<span aria-hidden="true">🔔</span><span><b id="pcAvisoTxt"></b><small>Pasa al pase de cocina · toca para cerrar</small></span>';
      a.addEventListener('click',()=>{a.hidden=true;});
      document.body.appendChild(a);
    }
    document.getElementById('pcAvisoTxt').textContent=texto;a.hidden=false;
    clearTimeout(avisoTimer);avisoTimer=setTimeout(()=>{a.hidden=true;},15000);
  }

  /* ---------- pantalla para TV ---------- */
  function numeroLlevar(c){
    const m=String(c.folio||'').match(/(\d+)\s*$/);
    return m&&!c.folioPendiente?'#'+Number(m[1]):'';
  }
  function titulo(c){
    if(c.mesaId==='llevar'){const n=numeroLlevar(c);return n?'Para llevar '+n:D.nombre(c);}
    return c.mesaNombre||'Mesa';
  }
  function grande(c){
    if(c.mesaId==='llevar'){const n=numeroLlevar(c);return {et:'PEDIDO',v:n||'Llevar',sub:'Para llevar · '+D.cliente(c)};}
    const m=String(c.mesaNombre||'').match(/(\d+)\s*$/);
    return {et:'MESA',v:m?m[1]:String(c.mesaNombre||'Mesa'),sub:(c.mesaNombre||'Mesa')+(c.mesero?' · '+c.mesero:'')};
  }
  function pintaTV(){
    if(!tv)return;
    const cs=D.comandas().filter(c=>c.estado!=='cerrada');
    const cocina=[],listas=[];
    cs.forEach(c=>{
      const vivas=(c.lineas||[]).filter(l=>l.enviada&&!l.cancelada&&l.estado!=='entregada');
      if(!vivas.length)return;
      const pend=vivas.filter(enCocina);
      if(pend.length)cocina.push({c,vivas,min:Math.max(...pend.map(D.minutos))});
      else if(vivas.some(listo))listas.push({c,vivas,cuando:Math.max(...vivas.filter(listo).map(l=>D.minutosDe(l.listoA)*1e6+(Number(l.listoTs)||0)%1e6))});
    });
    cocina.sort((a,b)=>b.min-a.min);
    listas.sort((a,b)=>b.cuando-a.cuando);
    const nuevos=listas.filter(x=>!listosTV.has(x.c.id)).map(x=>x.c.id);
    if(!primeraTV&&nuevos.length&&sonido)campana();
    primeraTV=false;listosTV=new Set(listas.map(x=>x.c.id));
    tv.querySelector('#pcCuentaCocina').textContent=cocina.length?cocina.length+(cocina.length===1?' pedido':' pedidos'):'';
    tv.querySelector('#pcCuentaListo').textContent=listas.length||'';
    tv.querySelector('#pcCocina').innerHTML=cocina.map(({c,vivas,min})=>{
      const color=D.color(min);
      return '<article class="pcCard '+color+'"><header><b>'+esc(titulo(c))+'</b><small>'+esc(c.mesero||'')+'</small><span class="pcMin">'+min+'′</span></header><ul>'+
        vivas.map(l=>'<li class="'+(listo(l)?'ok':'')+'"><b>'+esc(D.cantidad(l))+'</b><span>'+esc(l.nombre)+'</span></li>').join('')+'</ul></article>';
    }).join('')||'<p class="pcVacio">Nada en cocina.</p>';
    tv.querySelector('#pcListo').innerHTML=listas.slice(0,6).map(({c,vivas})=>{
      const g=grande(c),hechos=vivas.filter(listo);
      return '<article class="pcListo'+(nuevos.includes(c.id)?' nuevo':'')+'"><span class="pcNum"><small>'+g.et+'</small>'+esc(g.v)+'</span><div><b>'+esc(g.sub)+'</b><span>'+
        esc(hechos.map(l=>D.cantidad(l)+' '+l.nombre).join(' · '))+'</span></div></article>';
    }).join('')||'<p class="pcVacio">Aquí aparecen los pedidos listos.</p>';
    const r=new Date();tv.querySelector('#pcReloj').textContent=r.toLocaleTimeString('es-MX',{hour:'numeric',minute:'2-digit'});
    tv.querySelector('#pcSync').textContent=D.sincronia();
  }
  async function pideDespierto(){
    try{if('wakeLock' in navigator&&document.visibilityState==='visible')wake=await navigator.wakeLock.request('screen');}catch(_){wake=null;}
  }
  function abre(){
    if(!D||tv)return;
    tv=document.createElement('section');tv.id='pantallaCocina';tv.className='pcTv';tv.setAttribute('aria-label','Pantalla de pedidos');
    tv.innerHTML='<header class="pcBarra"><span class="pcMarca">Nuvoor <span>Restaurant</span> · Pedidos</span><span class="pcLect">Sólo lectura</span>'+
      '<span class="pcReloj" id="pcReloj"></span><button type="button" class="pcBtn" id="pcSonido" aria-pressed="true">🔔 Sonido</button><button type="button" class="pcBtn" id="pcSalir">Salir</button></header>'+
      '<div class="pcCols"><section class="pcCol"><h2><i></i>En cocina <em id="pcCuentaCocina"></em></h2><div class="pcLista" id="pcCocina"></div></section>'+
      '<section class="pcCol pcColListo"><h2><i></i>Listo para servir <em id="pcCuentaListo"></em></h2><div class="pcLista" id="pcListo"></div></section></div>'+
      '<footer class="pcPie"><span id="pcSync"></span><span>Ámbar: '+esc(D.umbral().ambar)+' min · Rojo: '+esc(D.umbral().rojo)+' min</span><span>Los pedidos para llevar salen con su número.</span></footer>'+
      '<form class="pcSalida" id="pcSalida" hidden><b>Salir de la pantalla</b><span>PIN de gerencia</span><input id="pcPin" inputmode="numeric" autocomplete="off" maxlength="12" type="password"><p id="pcPinMsg" role="status"></p><div><button type="button" class="pcBtn" id="pcCancelar">Cancelar</button><button type="submit" class="pcBtn pcBtnSi">Salir</button></div></form>';
    document.body.appendChild(tv);document.body.classList.add('pcActiva');
    try{localStorage.setItem(LLAVE_TV,'1');}catch(_){}
    primeraTV=true;listosTV=new Set();
    tv.querySelector('#pcSonido').addEventListener('click',e=>{sonido=!sonido;e.currentTarget.setAttribute('aria-pressed',String(sonido));e.currentTarget.textContent=sonido?'🔔 Sonido':'🔕 Sin sonido';if(sonido)campana();});
    tv.querySelector('#pcSalir').addEventListener('click',()=>{
      if(!D.pinNecesario()){cierra();return;}
      const f=tv.querySelector('#pcSalida');f.hidden=false;tv.querySelector('#pcPinMsg').textContent='';const i=tv.querySelector('#pcPin');i.value='';i.focus();
    });
    tv.querySelector('#pcCancelar').addEventListener('click',()=>{tv.querySelector('#pcSalida').hidden=true;});
    tv.querySelector('#pcSalida').addEventListener('submit',async e=>{
      e.preventDefault();const i=tv.querySelector('#pcPin'),m=tv.querySelector('#pcPinMsg');
      m.textContent='Revisando…';
      const ok=await D.esPinGerencia(i.value).catch(()=>false);
      i.value='';
      if(ok)cierra();else m.textContent='Ese PIN no es de gerencia.';
    });
    pintaTV();
    pintaTimer=setInterval(pintaTV,2000);
    despierto=setInterval(()=>D.despierta(),30000);D.despierta();
    pideDespierto();
  }
  function cierra(){
    if(!tv)return;
    clearInterval(pintaTimer);clearInterval(despierto);
    try{wake&&wake.release();}catch(_){}wake=null;
    tv.remove();tv=null;document.body.classList.remove('pcActiva');
    try{localStorage.removeItem(LLAVE_TV);}catch(_){}
    vistos=null;   /* al volver, no avisa de lo que se hizo mientras estaba la pantalla */
    D.despierta();
  }
  document.addEventListener('visibilitychange',()=>{if(tv&&document.visibilityState==='visible')pideDespierto();});

  function inicia(datos){
    D=datos;
    setInterval(revisaListos,2500);revisaListos();
    const pide=new URLSearchParams(location.search).get('pantalla')==='cocina';
    let recordada=false;try{recordada=localStorage.getItem(LLAVE_TV)==='1';}catch(_){}
    if(!pide&&!recordada)return;
    /* Espera a que la app termine de arrancar y entre alguien de gerencia o caja. */
    const desde=Date.now(),espera=setInterval(()=>{
      if(tv||Date.now()-desde>600000){clearInterval(espera);return;}
      if(D.puedeAbrir()){clearInterval(espera);abre();}
    },1000);
  }
  window.NuvoorPantallaCocina={inicia,abre,cierra,abierta:()=>!!tv,revisa:revisaListos};
})();
