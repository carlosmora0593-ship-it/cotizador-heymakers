/* Pantalla de pedidos y aviso de platillos listos (30 nov 2026).
   - Pantalla grande (tele o tableta de cocina): sólo lectura. «En cocina» a un lado y «Listo para
     servir» al otro; en el celular son dos pestañas. Lo que sólo sale en papel no aparece. No se bloquea y para salir pide el PIN de gerencia.
   - Aviso de listo: sólo en el teléfono de quien mandó el pedido (vibración, sonido corto
     y una franja arriba). Nadie más recibe el aviso.
   Recibe los datos de la página en inicia(); no guarda comandas ni cambia nada. */
(function(){
  'use strict';
  const LLAVE_TV='nuvoor_pantalla_cocina';
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let D=null,tv=null,pintaTimer=0,despierto=0,wake=null,sonido=true,listosTV=new Set(),primeraTV=true,porHacerTV=0;
  const ico=d=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+d+'</svg>';
  const CAMPANA='<path d="M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15zM10 21h4"/>',CRUZ='<path d="m6 6 12 12M18 6 6 18"/>';
  const lapso=m=>m<60?m+' min':Math.floor(m/60)+' h '+String(m%60).padStart(2,'0')+' min';
  let vistos=null,avisoTimer=0;

  /* ---------- quién mandó cada platillo ---------- */
  const envio=(c,l)=>l.enviadaPor||c.meseroId||'';
  const enCocina=l=>l.enviada&&!l.cancelada&&(l.estado==='pedido'||l.estado==='preparando'||!l.estado)&&!(D.papel&&D.papel(l));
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
      a.innerHTML='<span aria-hidden="true">'+ico(CAMPANA)+'</span><span><b id="pcAvisoTxt"></b><small>Pasa al pase de cocina · toca para cerrar</small></span>';
      a.addEventListener('click',()=>{a.hidden=true;});
      document.body.appendChild(a);
    }
    document.getElementById('pcAvisoTxt').textContent=texto;a.hidden=false;
    clearTimeout(avisoTimer);avisoTimer=setTimeout(()=>{a.hidden=true;},15000);
  }

  /* ---------- pantalla para TV ---------- */
  function titulo(c){
    if(c.mesaId==='llevar'&&!c.appId)return D.cliente(c);
    return c.mesaNombre||'Mesa';
  }
  const clase=c=>c.appId?'Reparto':c.mesaId==='llevar'?'Para llevar':String(c.mesero||'').trim().split(/\s+/)[0];
  /* La pantalla sólo se vuelve a dibujar si algo cambió: así no brinca mientras alguien la recorre con el dedo. */
  const pon=(id,h)=>{const e=tv.querySelector(id),k=h+'|'+innerWidth;if(e._h!==k){const y=e.scrollTop;e._h=k;e.innerHTML=h;if(id==='#pcCocina')acomoda(e);e.scrollTop=y;}return e;};
  /* cada pedido a la columna más corta, empezando por el que más ha esperado */
  function acomoda(g){
    const L=[...g.querySelectorAll('.pcCard')],n=innerWidth<700?1:Math.max(1,Math.floor((g.clientWidth+14)/Math.min(474,Math.max(314,innerWidth*.27+14))));
    g.classList.toggle('cols',n>1&&L.length>1);if(!g.classList.contains('cols'))return;
    const al=L.map(e=>e.offsetHeight),C=Array.from({length:n},()=>document.createElement('div')),h=C.map(()=>0);
    L.forEach((e,i)=>{const k=i<n?i:h.indexOf(Math.min(...h));C[k].append(e);h[k]+=al[i]+14;});g.replaceChildren(...C);
  }
  const abajo=id=>{const e=tv.querySelector(id),m=tv.querySelector(id+'Mas'),B=e.getBoundingClientRect(),n=e.offsetParent?[...e.querySelectorAll('.pcCard,.pcListo')].filter(x=>x.getBoundingClientRect().top>B.bottom-40).length:0;m.hidden=!n||getComputedStyle(e).overflowY==='visible';m.textContent=n===1?'1 pedido más abajo':n+' pedidos más abajo';};
  function pintaTV(){
    if(!tv)return;
    const cocina=[],listas=[];let faltan=0,hechos=0;
    D.comandas().filter(c=>c.estado!=='cerrada').forEach(c=>{
      const vivas=(c.lineas||[]).filter(l=>l.enviada&&!l.cancelada),pend=vivas.filter(enCocina),ya=vivas.filter(listo);
      faltan+=pend.length;hechos+=ya.length;
      if(pend.length)cocina.push({c,L:pend,min:Math.max(...pend.map(D.minutos))});
      if(ya.length)listas.push({c,L:ya,hace:Math.max(...ya.map(l=>Number(l.listoTs)>0?Math.max(0,Math.floor((Date.now()-l.listoTs)/60000)):l.listoA?D.haceMin(l.listoA):0))});
    });
    cocina.sort((a,b)=>b.min-a.min);listas.sort((a,b)=>b.hace-a.hace);
    const claves=listas.flatMap(x=>x.L.map(l=>l.id)),nuevos=claves.filter(k=>!listosTV.has(k));
    if(!primeraTV&&sonido&&(nuevos.length||faltan>porHacerTV))campana();
    primeraTV=false;listosTV=new Set(claves);porHacerTV=faltan;
    pon('#pcTitulo',faltan?'<b>'+faltan+'</b> <span>'+(faltan===1?'platillo':'platillos')+'</span> por hacer':'Cocina al corriente');
    pon('#pcTabHacer','Por hacer · '+faltan);pon('#pcTabListo','Listo para servir · '+hechos);
    pon('#pcCocina',cocina.map(({c,L,min})=>'<article class="pcCard '+D.color(min)+'"><header><div><b>'+esc(titulo(c))+'</b><small>'+esc(clase(c))+'</small></div><span class="pcMin">'+lapso(min)+'</span></header>'+
      L.map(l=>{const d=(l.mods||[]).map(m=>esc(m.nombre||m)).concat(l.nota?['<b>'+esc(l.nota)+'</b>']:[]).join(' · ');return '<div class="pcLin'+(l.estado==='preparando'?' prep':'')+'"><b>'+esc(D.cantidad(l).replace(/[×x]$/,''))+'</b><span>'+esc(l.nombre)+(d?'<small>'+d+'</small>':'')+'</span>'+(l.estado==='preparando'?'<em>Preparando</em>':'')+'</div>';}).join('')+'</article>').join('')||'<p class="pcVacio">Nada pendiente. Los pedidos aparecen aquí en cuanto los mandan.</p>');
    pon('#pcListo',listas.map(({c,L,hace})=>'<article class="pcListo"><div><b>'+esc(titulo(c))+'</b><span>'+esc(L.map(l=>D.cantidad(l)+' '+l.nombre).join(', '))+'</span></div><em>'+(hace?lapso(hace):'ahora')+'</em></article>').join('')||'<p class="pcVacio">Nada esperando.</p>');
    tv.querySelector('#pcReloj').textContent=D.hora();
    const s=D.sincronia();tv.querySelector('#pcSync').textContent=s;tv.querySelector('#pcSync').hidden=!/internet/i.test(s);
    abajo('#pcCocina');abajo('#pcListo');
  }
  async function pideDespierto(){
    try{if('wakeLock' in navigator&&document.visibilityState==='visible')wake=await navigator.wakeLock.request('screen');}catch(_){wake=null;}
  }
  function abre(){
    if(!D||tv)return;
    tv=document.createElement('section');tv.id='pantallaCocina';tv.className='pcTv';tv.setAttribute('aria-label','Pantalla de pedidos');
    tv.innerHTML='<header class="pcBarra"><img src="../marca/n-512.png" alt=""><h1 id="pcTitulo"></h1><time class="pcReloj" id="pcReloj"></time>'+
      '<button type="button" class="pcBtn" id="pcSonido"></button><button type="button" class="pcBtn" id="pcSalir">'+ico(CRUZ)+'<span>Salir</span></button></header>'+
      '<div class="pcTab" role="group" aria-label="Qué se ve"><button type="button" id="pcTabHacer" data-t="hacer" aria-pressed="true"></button><button type="button" id="pcTabListo" data-t="listo" aria-pressed="false"></button></div>'+
      '<p class="pcSync" id="pcSync" role="status" hidden></p>'+
      '<div class="pcCols" data-t="hacer"><section class="pcCol"><h2>En cocina</h2><div class="pcLista" id="pcCocina"></div><p class="pcMas" id="pcCocinaMas" hidden></p></section>'+
      '<section class="pcCol pcColListo"><h2>Listo para servir</h2><div class="pcLista" id="pcListo"></div><p class="pcMas" id="pcListoMas" hidden></p></section></div>'+
      '<form class="pcSalida" id="pcSalida" hidden><b>Salir de la pantalla</b><span>PIN de gerencia</span><input id="pcPin" inputmode="numeric" autocomplete="off" maxlength="12" type="password" aria-label="PIN de gerencia"><p id="pcPinMsg" role="status"></p><div><button type="button" class="pcBtn" id="pcCancelar">Cancelar</button><button type="submit" class="pcBtn pcBtnSi">Salir</button></div></form>';
    document.body.appendChild(tv);document.body.classList.add('pcActiva');
    try{localStorage.setItem(LLAVE_TV,'1');}catch(_){}
    primeraTV=true;listosTV=new Set();
    const son=tv.querySelector('#pcSonido'),pintaSon=()=>{son.innerHTML=ico(CAMPANA+(sonido?'':'<path d="M4 4l16 16"/>'))+'<span>'+(sonido?'Sonido puesto':'Poner sonido')+'</span>';son.setAttribute('aria-label',sonido?'Quitar el sonido':'Poner sonido');};pintaSon();
    son.addEventListener('click',()=>{sonido=!sonido;pintaSon();if(sonido)campana();});
    tv.querySelector('.pcTab').addEventListener('click',e=>{const b=e.target.closest('[data-t]');if(!b)return;tv.querySelector('.pcCols').dataset.t=b.dataset.t;tv.querySelectorAll('.pcTab button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));tv.querySelector('.pcCols').scrollTop=0;abajo('#pcCocina');abajo('#pcListo');});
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
