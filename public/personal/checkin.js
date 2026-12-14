/* Check-in con QR que cambia cada 20 segundos (12 dic 2026, SQL 61). Compartido por Imprenta, Restaurant y Store.
   estacion(): la pantalla del negocio muestra el QR (y deja la salida del PIN + foto).
   guardia(): en el celular de la persona; si hoy no ha marcado entrada, tapa las herramientas y abre el escáner.
   admin(): en Personal → Asistencias, el dueño activa el QR, fija la ubicación del local y marca quién trabaja desde casa.
   Todo lo valida la base (firma, 25 segundos, un solo uso, geocerca). Si el SQL 61 no está instalado, no hace nada y no bloquea nada. */
(function(){
  'use strict';
  const BASE=(document.currentScript&&document.currentScript.src)?new URL('../vendor/',document.currentScript.src).href:'/vendor/';
  const MARCA=(document.currentScript&&document.currentScript.src)?new URL('../marca/',document.currentScript.src).href:'/marca/';
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const falta=e=>!!e&&(e.code==='PGRST202'||e.code==='42883'||/could not find the function|does not exist/i.test(e.message||''));
  const ROTULO={entrada:'Entrada',comida_salida:'Salida a comer',comida_regreso:'Regreso de comer',salida:'Salida'};
  const CSS=`
.qrOv,.qrEst{position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(10,14,26,.82);color:var(--ink,#0a0e1a);font:15px/1.45 system-ui,sans-serif;overflow:auto}
.qrCard{width:min(440px,100%);background:var(--surface,#fff);border-radius:20px;padding:20px 18px;box-shadow:0 20px 60px rgba(0,0,0,.4)}
.qrCard h2{margin:0 0 6px;font-size:20px;line-height:1.25}
.qrSub{margin:0 0 12px;color:var(--ink-2,#44516b);font-size:14px}
.qrVisor{position:relative;aspect-ratio:1;background:#0a0e1a;border-radius:16px;overflow:hidden;margin:10px 0}
.qrVisor video{width:100%;height:100%;object-fit:cover}
.qrMarco{position:absolute;inset:14%;border:3px solid #79cce0;border-radius:18px;box-shadow:0 0 0 999px rgba(10,14,26,.35)}
.qrMsg{min-height:44px;margin:8px 0;font-weight:600}
.qrMsg.mal{color:var(--mal,#c62828)}.qrMsg.ok{color:var(--good,#0e7c57)}
.qrBot{display:flex;flex-wrap:wrap;gap:8px}
.qrBot button,.qrEst button,.qrAdm button,.qrChip{border:1px solid var(--line,#d9e1ef);background:var(--surface,#fff);color:inherit;border-radius:12px;padding:10px 14px;font:600 14px system-ui;cursor:pointer;min-height:44px}
.qrBot button.pri,.qrAdm button.pri{background:var(--accent,#4458a4);border-color:var(--accent,#4458a4);color:#fff}
.qrOpc{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 8px}
.qrOpc label{display:inline-flex;gap:6px;align-items:center;border:1px solid var(--line,#d9e1ef);border-radius:999px;padding:8px 14px;cursor:pointer;min-height:44px}
.qrOpc input:checked+span{font-weight:800}
.qrExito{text-align:center;padding:14px 4px}.qrExito b{display:block;font-size:22px;margin-bottom:4px}.qrExito .racha{display:inline-block;margin-top:8px;padding:6px 14px;border-radius:999px;background:var(--good-soft,#e2f1eb);color:var(--good,#0e7c57);font-weight:800}
.qrChk{display:inline-flex;align-items:center;gap:7px;border:1px solid var(--accent,var(--pine,#4458A4));background:var(--accent,var(--pine,#4458A4));color:var(--accent-ink,var(--on-pine,#fff));border-radius:11px;padding:7px 12px;min-height:36px;font:600 13px system-ui,sans-serif;cursor:pointer;flex:none;white-space:nowrap;margin-left:8px}
.qrChk svg{width:16px;height:16px;flex:none}
.qrChk.pend{animation:qrPl 1.8s infinite}
.qrChk.dentro{background:var(--good-soft,var(--ok-soft,#E2F1EB));border-color:var(--good,var(--ok,#0E7C57));color:var(--good,var(--ok,#0E7C57))}
@keyframes qrPl{0%{box-shadow:0 0 0 0 rgba(68,88,164,.45)}70%{box-shadow:0 0 0 9px rgba(68,88,164,0)}100%{box-shadow:0 0 0 0 rgba(68,88,164,0)}}
.n7Barra .qrChk{width:calc(100% - 24px);margin:8px 12px;justify-content:center}
.qrChip{position:fixed;left:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));z-index:5000;box-shadow:0 4px 14px rgba(0,0,0,.25);margin-left:0}
.qrLogo{display:flex;align-items:center;gap:8px;margin:0 0 10px}.qrLogo img{width:30px;height:30px;border-radius:8px}
.qrWm{display:block;height:13px;width:78px;background:var(--ink,#0A0E1A);-webkit-mask:var(--qrpal) center/contain no-repeat;mask:var(--qrpal) center/contain no-repeat}
.qrEst .qrWm{background:#fff}
.qrMarca{display:flex;align-items:center;gap:10px;text-align:left}.qrMarca img{width:34px;height:34px;border-radius:9px}.qrMarca small{display:block;opacity:.7;font-size:11px;letter-spacing:.12em;margin-top:3px;text-transform:uppercase}
.qrEst{flex-direction:column;background:#0a0e1a;color:#fff;padding:0;justify-content:space-between;overflow:hidden}
.qrEst header,.qrEst footer{width:100%;display:flex;gap:12px;align-items:center;justify-content:space-between;padding:14px 20px;box-sizing:border-box}
.qrEst header span{opacity:.7;font-size:14px}
.qrEst main{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;width:100%;padding:8px 20px;box-sizing:border-box;position:relative;min-height:0}
.qrCaja{width:min(78vmin,560px);text-align:center}
.qrQR{background:#fff;border-radius:18px;padding:10px;aspect-ratio:1;display:flex}
.qrQR svg{width:100%;height:100%}.qrQR.viejo{opacity:.25}
.qrBarra{height:10px;border-radius:99px;background:rgba(255,255,255,.18);margin:14px 0 8px;overflow:hidden}.qrBarra i{display:block;height:100%;width:100%;background:#79cce0;border-radius:99px}
.qrBarra.poco i{background:#f0b84a}
.qrPie{margin:0;color:rgba(255,255,255,.75);font-size:15px}
.qrFlash{position:absolute;left:50%;top:14px;transform:translateX(-50%);background:#0e7c57;color:#fff;border-radius:999px;padding:10px 20px;font-weight:800;font-size:18px;box-shadow:0 6px 24px rgba(0,0,0,.4)}
.qrEst button{background:rgba(255,255,255,.1);color:#fff;border-color:rgba(255,255,255,.25)}
.qrAdm{border:1px solid var(--line,#d9e1ef);background:var(--surface,#fff);border-radius:14px;padding:12px 14px;margin:0 0 14px}
.qrAdm h3{margin:0 0 4px;font-size:16px}.qrAdm p{margin:0 0 8px;font-size:13px;color:var(--ink-2,#44516b)}
.qrAdm .fila{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0}
.qrAdm .tag{border-radius:999px;padding:3px 10px;font:700 12px system-ui;background:var(--warn-soft,#f8eedc);color:var(--warn,#966019)}.qrAdm .tag.on{background:var(--good-soft,#e2f1eb);color:var(--good,#0e7c57)}
.qrAdm input[type=number]{width:84px;min-height:40px;border:1px solid var(--line,#d9e1ef);border-radius:10px;padding:0 8px;font:inherit}
.qrAdm .casa{display:grid;gap:4px;margin-top:6px}.qrAdm .casa label{display:flex;gap:8px;align-items:center;min-height:36px}
`;
  function estilo(){if(document.getElementById('qrEstilo'))return;const s=document.createElement('style');s.id='qrEstilo';s.textContent=CSS;document.head.append(s);}
  const libs={};
  function carga(nombre){
    if(libs[nombre])return libs[nombre];
    libs[nombre]=new Promise((ok,no)=>{const s=document.createElement('script');s.src=(api.libBase||BASE)+nombre;s.onload=ok;s.onerror=()=>{delete libs[nombre];no(Error('No se pudo cargar '+nombre));};document.head.append(s);});
    return libs[nombre];
  }
  const tecla=(el,fn)=>{const h=e=>{if(e.key==='Escape')fn(e);};document.addEventListener('keydown',h);return()=>document.removeEventListener('keydown',h);};
  const ubicacion=()=>new Promise(ok=>{
    if(!navigator.geolocation)return ok(null);
    navigator.geolocation.getCurrentPosition(p=>ok({lat:p.coords.latitude,lng:p.coords.longitude,precision:p.coords.accuracy,t:Date.now()}),()=>ok(null),{enableHighAccuracy:true,timeout:12000,maximumAge:0});
  });
  const detenCamara=v=>{try{const s=v&&v.srcObject;if(s)s.getTracks().forEach(t=>t.stop());if(v)v.srcObject=null;}catch(e){}};

  /* ================= la persona: guardia + escáner ================= */
  let G=null;
  function quitaGuardia(){
    if(!G)return;
    clearInterval(G.timer);document.removeEventListener('visibilitychange',G.vis);
    if(G.cierra)G.cierra();quitaBotones(G);G=null;
  }
  async function guardia(op){
    if(!op||!op.client||!op.cuenta||!op.aparato)return;
    estilo();
    const llave=op.cuenta+'|'+op.aparato;
    if(G&&G.llave===llave){G.op=op;return refresca();}
    quitaGuardia();
    const g=G={op,llave,estado:null,cierra:null,chip:null,timer:setInterval(()=>refresca(),60000),vis:()=>{if(!document.hidden)refresca();}};
    document.addEventListener('visibilitychange',g.vis);
    return refresca();
  }
  async function refresca(){
    const g=G;if(!g)return null;
    try{
      const r=await g.op.client.rpc('nuvoor_qr_estado',{p_cuenta:g.op.cuenta,p_aparato:g.op.aparato});
      if(g!==G)return null;
      if(r.error||!r.data||r.data.ok!==true){pinta(g,null);return null;}
      pinta(g,r.data);return r.data;
    }catch(e){return null;}   /* sin conexión: no se bloquea a nadie */
  }
  const ANCLAS=[['header.top .top-in','fin'],['.jCab','fin'],['.n7Slim','antesTema'],['.n7Barra','inicio']];
  const RELOJ='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
  const hora=iso=>{try{return new Date(iso).toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit',timeZone:'America/Mexico_City'});}catch(e){return '';}};
  function rotulo(est){
    if(est.requiere)return {t:'Checar entrada',c:'pend'};
    const u=est.ultima,h=u&&u.instante?hora(u.instante):'',sfx=h?' · '+h:'';
    if(u&&u.tipo==='salida'&&u.momento==='comida_salida')return {t:'Fuera a comer'+sfx,c:'dentro'};
    if(u&&u.tipo==='salida')return {t:'Salida'+sfx,c:'dentro'};
    return {t:'En turno'+sfx,c:'dentro'};
  }
  function quitaBotones(g){if(g.botones){g.botones.forEach(b=>b.remove());g.botones=null;}}
  function ponBotones(g){
    const lista=[];
    for(const [sel,modo] of ANCLAS){
      const host=document.querySelector(sel);if(!host)continue;
      const b=document.createElement('button');b.type='button';b.className='qrChk';b.dataset.qrChk='1';
      b.innerHTML=RELOJ+'<span class="t"></span>';b.onclick=()=>abreEscaner(g,false);
      if(modo==='antesTema'){const t=host.querySelector('.n7Tema');if(t)t.before(b);else host.append(b);}
      else if(modo==='inicio')host.prepend(b);else host.append(b);
      lista.push(b);
    }
    if(!lista.length){   /* sin barra conocida: botón flotante */
      const b=document.createElement('button');b.type='button';b.className='qrChk qrChip';b.dataset.qrChk='1';
      b.innerHTML=RELOJ+'<span class="t"></span>';b.onclick=()=>abreEscaner(g,false);document.body.append(b);lista.push(b);
    }
    g.botones=lista;
  }
  function pinta(g,est){
    g.estado=est;
    const activo=!!(est&&est.activo&&!est.dueno&&!est.sinSesion);
    if(!activo){quitaBotones(g);if(g.cierra&&g.bloqueo)g.cierra();return;}
    if(est.requiere&&g.op.bloquear!==false){
      if(!g.cierra)abreEscaner(g,true);
    }else if(g.cierra&&g.bloqueo)g.cierra();
    if(g.botones&&g.botones.some(b=>!b.isConnected))quitaBotones(g);
    if(!g.botones)ponBotones(g);
    const r=rotulo(est);
    g.botones.forEach(b=>{b.className=b.className.replace(/\b(pend|dentro)\b/g,'').trim()+' '+r.c;b.querySelector('.t').textContent=r.t;b.setAttribute('aria-label',est.requiere?'Checar entrada con el QR del negocio':'Tu asistencia de hoy: '+r.t+'. Toca para marcar salida a comer, regreso o salida');});
  }

  function abreEscaner(g,bloqueo){
    if(g.cierra)return;
    const op=g.op,est=g.estado||{};
    let opciones=(est.opciones&&est.opciones.length?est.opciones:['entrada']).slice(),accion=opciones[0];
    const ov=document.createElement('div');ov.className='qrOv';ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');ov.setAttribute('aria-labelledby','qrT');
    ov.innerHTML='<div class="qrCard"><div class="qrLogo"><img alt="" src="'+MARCA+'n-64.png"><span class="qrWm" role="img" aria-label="Nuvoor"></span></div><h2 id="qrT"></h2><p class="qrSub"></p><div class="qrOpc"></div><div class="qrVisor" hidden><video playsinline muted></video><div class="qrMarco"></div></div><p class="qrMsg" role="status" aria-live="polite"></p><div class="qrBot"><button type="button" class="pri qrIni">Abrir cámara</button><button type="button" class="qrFoto" hidden>Tomar selfie</button><button type="button" class="qrNo" hidden>Cerrar</button></div></div>';
    const q=s=>ov.querySelector(s),video=q('video'),visor=q('.qrVisor'),msg=q('.qrMsg'),ini=q('.qrIni'),foto=q('.qrFoto'),no=q('.qrNo'),card=q('.qrCard');
    q('#qrT').textContent=bloqueo?'Escanea el QR del negocio para hacer Check-in':'Marcar con el QR del negocio';
    q('.qrSub').textContent=bloqueo?'Tus herramientas se abren en cuanto escanees el código que aparece en la pantalla del local.':'Escanea el código que aparece en la pantalla del local.';
    const pintaOpc=()=>{
      const o=q('.qrOpc');o.hidden=opciones.length<2;
      o.innerHTML=opciones.map(v=>'<label><input type="radio" name="qrAcc" value="'+v+'"'+(v===accion?' checked':'')+'><span>'+esc(ROTULO[v]||v)+'</span></label>').join('');
      o.onchange=e=>{accion=e.target.value;};
    };
    pintaOpc();
    const dice=(t,tipo)=>{msg.textContent=t||'';msg.className='qrMsg'+(tipo?' '+tipo:'');};
    let vivo=true,pos=null,watch=null,selfie='',procesando=false,ultimo={t:'',en:0},timer=null,det=null,canvas=null,quitaTecla=null,flujoSelfie=false;
    const cierra=()=>{
      if(!vivo)return;vivo=false;clearInterval(timer);detenCamara(video);
      if(watch!=null&&navigator.geolocation)navigator.geolocation.clearWatch(watch);
      if(quitaTecla)quitaTecla();ov.remove();g.cierra=null;g.bloqueo=false;
    };
    g.cierra=cierra;g.bloqueo=bloqueo;
    if(!bloqueo){no.hidden=false;no.onclick=cierra;quitaTecla=tecla(ov,cierra);}
    ov.style.setProperty('--qrpal','url('+MARCA+'palabra-96.png)');
    document.body.append(ov);ini.focus();

    async function abreCamara(frente){
      detenCamara(video);
      if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)throw Error('Este navegador no deja usar la cámara. Abre Nuvoor desde Chrome o Safari.');
      const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:frente?'user':'environment'},width:{ideal:1280}},audio:false});
      video.srcObject=s;await Promise.race([video.play().catch(()=>{}),new Promise(ok=>setTimeout(ok,1500))]);visor.hidden=false;
    }
    const errCamara=e=>/Permission|NotAllowed|denied/i.test((e&&(e.name+' '+e.message))||'')?'Permite la cámara en tu navegador para escanear. Después toca «Abrir cámara».':(e&&e.message)||'No se pudo abrir la cámara.';

    async function arranca(){
      ini.hidden=true;dice('Confirmando tu ubicación…');
      if(!pos&&!selfie){
        const p=await ubicacion();if(!vivo)return;
        if(p)pos=p;
        else if(est.selfie!==false){await pideSelfie();return;}
        else{ini.hidden=false;ini.textContent='Reintentar';dice('Activa el GPS y permite la ubicación para marcar tu asistencia.','mal');return;}
      }
      if(navigator.geolocation&&pos&&watch==null)watch=navigator.geolocation.watchPosition(p=>{pos={lat:p.coords.latitude,lng:p.coords.longitude,precision:p.coords.accuracy,t:Date.now()};},()=>{},{enableHighAccuracy:true,maximumAge:5000,timeout:20000});
      try{await abreCamara(false);}catch(e){ini.hidden=false;ini.textContent='Abrir cámara';dice(errCamara(e),'mal');return;}
      dice('Apunta al código de la pantalla del negocio.');escanea();
    }
    async function pideSelfie(){
      flujoSelfie=true;dice('No pudimos usar tu GPS. Para confirmar que estás en el negocio, toma una selfie rápida.');
      try{await abreCamara(true);}catch(e){ini.hidden=false;ini.textContent='Abrir cámara';dice(errCamara(e),'mal');return;}
      foto.hidden=false;foto.focus();
    }
    foto.onclick=()=>{
      const c=document.createElement('canvas'),w=Math.min(480,video.videoWidth||480),h=Math.round(w*((video.videoHeight||480)/(video.videoWidth||480)));
      c.width=w;c.height=h;c.getContext('2d').drawImage(video,0,0,w,h);
      selfie=c.toDataURL('image/jpeg',.6);foto.hidden=true;flujoSelfie=false;detenCamara(video);visor.hidden=true;arranca();
    };
    ini.onclick=()=>{ini.hidden=true;(flujoSelfie?pideSelfie():arranca());};

    async function detector(){
      if(window.BarcodeDetector){try{const f=await window.BarcodeDetector.getSupportedFormats();if(f.includes('qr_code'))return new window.BarcodeDetector({formats:['qr_code']});}catch(e){}}
      await carga('jsQR-1.4.0.js');return null;
    }
    async function escanea(){
      try{det=await detector();}catch(e){dice('No se pudo preparar el lector de QR. Revisa tu conexión.','mal');return;}
      canvas=document.createElement('canvas');
      let ocupado=false;
      timer=setInterval(async()=>{
        if(!vivo||procesando||ocupado||!video.videoWidth)return;ocupado=true;
        try{
          let texto='';
          if(det){const r=await det.detect(video);texto=(r[0]&&r[0].rawValue)||'';}
          else{const w=Math.min(480,video.videoWidth),h=Math.round(w*video.videoHeight/video.videoWidth);canvas.width=w;canvas.height=h;const cx=canvas.getContext('2d',{willReadFrequently:true});cx.drawImage(video,0,0,w,h);const d=cx.getImageData(0,0,w,h);const r=window.jsQR(d.data,w,h,{inversionAttempts:'dontInvert'});texto=r?r.data:'';}
          if(texto&&!(texto===ultimo.t&&Date.now()-ultimo.en<4000)){ultimo={t:texto,en:Date.now()};await canjea(texto);}
        }catch(e){}finally{ocupado=false;}
      },250);
    }
    async function canjea(texto){
      procesando=true;dice('Validando…');
      let geo=null;
      if(pos){
        if(Date.now()-pos.t>30000){const p=await ubicacion();if(p)pos=p;}
        geo={lat:pos.lat,lng:pos.lng,precision:pos.precision};
      }
      let r;
      try{r=await op.client.rpc('nuvoor_qr_canjear',{p_cuenta:op.cuenta,p_aparato:op.aparato,p_token:texto,p_accion:accion,p_geo:geo,p_selfie:geo?null:(selfie||null)});}
      catch(e){procesando=false;dice('Sin conexión. Revisa tu internet y vuelve a escanear.','mal');return;}
      if(!vivo)return;
      if(r.error){procesando=false;dice(r.error.message||'No se pudo registrar. Intenta de nuevo.','mal');return;}
      const d=r.data||{};
      if(d.ok){exito(d);return;}
      dice(d.error||'No se pudo registrar.','mal');
      if(d.codigo==='accion'||d.codigo==='inactivo'||d.codigo==='dueno'){await refresca();if(G&&G.estado&&G.estado.opciones){opciones=G.estado.opciones.slice();accion=opciones[0];pintaOpc();}}
      if(d.codigo==='sin_ubicacion'&&d.necesitaSelfie&&!selfie){clearInterval(timer);detenCamara(video);visor.hidden=true;pos=null;procesando=false;await pideSelfie();return;}
      setTimeout(()=>{procesando=false;if(vivo)dice('Apunta al código de la pantalla del negocio.');},2500);
    }
    function exito(d){
      clearInterval(timer);detenCamara(video);
      card.innerHTML='<div class="qrExito" role="status"><b></b><span></span><br><span class="racha"></span></div>';
      card.querySelector('b').textContent='¡Listo, '+(d.nombre||'')+'!';
      card.querySelector('span').textContent=({entrada:'Entrada registrada.',comida_salida:'Salida a comer registrada.',comida_regreso:'Regreso de comer registrado.',salida:'Salida registrada.'})[d.accion]||'Registrado.';
      const n=Number(d.racha)||0;card.querySelector('.racha').textContent=n>1?'Racha de asistencia: '+n+' días seguidos':'Primer día de tu racha de asistencia';
      if(op.mensaje)try{op.mensaje('Check-in registrado.');}catch(e){}
      try{window.dispatchEvent(new CustomEvent('nuvoor:checkin',{detail:d}));}catch(e){}
      setTimeout(()=>{cierra();refresca();},2600);
    }
    if(bloqueo&&navigator.mediaDevices)arranca();   /* abre la cámara directo; si el navegador pide un toque, queda el botón */
    else if(bloqueo)ini.hidden=false;
  }

  /* ================= la pantalla del negocio ================= */
  async function estacion(op){
    estilo();
    try{await carga('qrcode-generator-1.4.4.js');}catch(e){if(op.mensaje)op.mensaje('No se pudo cargar el generador de QR. Revisa tu conexión.');return null;}
    const ov=document.createElement('div');ov.className='qrEst';ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');ov.setAttribute('aria-label','Reloj con QR');
    ov.innerHTML='<header><div class="qrMarca"><img alt="" src="'+MARCA+'n-64.png"><div><span class="qrWm" role="img" aria-label="Nuvoor"></span><small></small></div></div><div style="text-align:right"><b class="qrHora" style="font-size:20px"></b><br><span>Reloj checador</span></div><button type="button" class="qrX">Cerrar</button></header><main><div class="qrCaja"><div class="qrQR viejo" aria-live="off"></div><div class="qrBarra"><i></i></div><p class="qrPie">Escanea este código con tu celular dentro de Nuvoor. Cambia cada 20 segundos.</p></div><div class="qrFlash" hidden role="status"></div></main><footer><span class="qrEstado" role="status"></span><button type="button" class="qrPin">Checar con PIN y foto</button></footer>';
    ov.querySelector('small').textContent=op.negocio||'Mi negocio';ov.style.setProperty('--qrpal','url('+MARCA+'palabra-96.png)');
    const q=s=>ov.querySelector(s),caja=q('.qrQR'),barra=q('.qrBarra'),relleno=q('.qrBarra i'),flash=q('.qrFlash'),estado=q('.qrEstado');
    let vivo=true,cur=null,emitiendo=false,ultIntento=0,ultSonda=0,wl=null,cuentaAtras=null;
    const cierra=()=>{if(!vivo)return;vivo=false;clearInterval(cuentaAtras);quita();try{wl&&wl.release();}catch(e){}ov.remove();if(op.alCerrar)op.alCerrar();};
    const quita=tecla(ov,cierra);
    q('.qrX').onclick=cierra;
    q('.qrPin').onclick=()=>{cierra();if(op.abrirPuerta)op.abrirPuerta();};
    if(!op.abrirPuerta)q('.qrPin').hidden=true;
    document.body.append(ov);q('.qrX').focus();q('.qrHora').textContent=new Date().toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit'});
    try{if(navigator.wakeLock)wl=await navigator.wakeLock.request('screen');}catch(e){}
    function pintaQR(texto){
      const c=window.qrcode(0,'M');c.addData(texto,'Byte');c.make();
      const n=c.getModuleCount(),m=4;let d='';
      for(let r=0;r<n;r++)for(let k=0;k<n;k++)if(c.isDark(r,k))d+='M'+(k+m)+' '+(r+m)+'h1v1h-1z';
      caja.innerHTML='<svg viewBox="0 0 '+(n+2*m)+' '+(n+2*m)+'" shape-rendering="crispEdges" role="img" aria-label="Código QR de check-in"><rect width="100%" height="100%" fill="#fff"/><path d="'+d+'" fill="#000"/></svg>';
      caja.classList.remove('viejo');
    }
    async function emite(){
      if(emitiendo||!vivo)return;emitiendo=true;ultIntento=Date.now();
      try{
        const r=await op.client.rpc('nuvoor_qr_emitir',{p_cuenta:op.cuenta,p_sucursal:op.sucursal||'principal'});
        if(!vivo)return;
        if(r.error)throw r.error;
        cur={nonce:r.data.nonce,t:Date.now()};pintaQR(r.data.token);estado.textContent='';
      }catch(e){
        if(!vivo)return;
        estado.textContent=falta(e)?'Falta instalar el SQL 61 en Lab → Base de datos.':(e&&e.code==='42501'?(e.message||'El check-in con QR no está activo.'):'Sin conexión con el servidor; reintentando…');
      }finally{emitiendo=false;}
    }
    async function sonda(){
      if(!cur||!vivo)return;const mia=cur;
      try{
        const r=await op.client.rpc('nuvoor_qr_token_estado',{p_cuenta:op.cuenta,p_nonce:mia.nonce});
        if(!vivo||cur!==mia||r.error||!r.data||!r.data.usado)return;
        flash.textContent='✔ '+r.data.nombre+' marcó';flash.hidden=false;setTimeout(()=>{flash.hidden=true;},3000);
        cur=null;caja.classList.add('viejo');emite();
      }catch(e){}
    }
    cuentaAtras=setInterval(()=>{
      if(!vivo)return;const ahora=Date.now();
      const rl=q('.qrHora');if(rl)rl.textContent=new Date().toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit'});
      if(!cur){if(!emitiendo&&ahora-ultIntento>(ultIntento?4000:0))emite();relleno.style.width='0%';return;}
      const edad=ahora-cur.t;
      relleno.style.width=Math.max(0,100-edad/200)+'%';barra.classList.toggle('poco',edad>15000);
      if(edad>=20000&&!emitiendo)emite();
      if(edad>25000)caja.classList.add('viejo');
      if(ahora-ultSonda>=2000){ultSonda=ahora;sonda();}
    },200);
    emite();
    return {cierra};
  }

  /* ================= el dueño: activar, ubicar, home office ================= */
  const cache={};
  function admin(root,op){
    if(!root||!op||!op.client||!op.cuenta)return;
    estilo();
    const caja=document.createElement('section');caja.className='qrAdm';caja.setAttribute('aria-label','Reloj con QR');
    root.prepend(caja);
    let cfg=cache[op.cuenta]||null,fallo='',ocupado=false;
    const nota=t=>{if(op.mensaje)try{op.mensaje(t);}catch(e){}};
    async function leer(){
      try{
        const r=await op.client.rpc('nuvoor_qr_config_leer',{p_cuenta:op.cuenta});
        if(r.error){fallo=falta(r.error)?'sql':(r.error.message||'No se pudo leer.');cfg=null;}
        else{cfg=cache[op.cuenta]=r.data;fallo='';}
      }catch(e){fallo='red';}
      pinta();
    }
    async function guarda(datos,ok){
      if(ocupado)return;ocupado=true;pinta();
      try{
        const r=await op.client.rpc('nuvoor_qr_config_guardar',{p_cuenta:op.cuenta,p_datos:datos});
        if(r.error)throw r.error;cfg=cache[op.cuenta]=r.data;if(ok)nota(ok);
      }catch(e){nota(e.message||'No se pudo guardar.');}
      ocupado=false;pinta();
    }
    function pinta(){
      if(!caja.isConnected)return;
      if(fallo==='sql'){caja.innerHTML='<h3>Reloj con QR</h3><p>Falta instalar el SQL 61 en Lab → Base de datos para usar el check-in con QR.</p>';return;}
      if(fallo&&!cfg){caja.innerHTML='<h3>Reloj con QR</h3><p>'+esc(fallo==='red'?'Sin conexión. Intenta de nuevo en un momento.':fallo)+'</p>';return;}
      if(!cfg){caja.innerHTML='<h3>Reloj con QR</h3><p>Cargando…</p>';return;}
      const gente=(op.equipo?op.equipo():[]).filter(p=>p&&p.id&&p.activo!==false);
      const casa=new Set(cfg.remotos||[]);
      caja.innerHTML='<h3>Reloj con QR</h3><p>Muestra un código que cambia cada 20 segundos. Cada persona lo escanea con su celular, dentro del negocio, para marcar su asistencia.</p>'+
        '<div class="fila"><span class="tag'+(cfg.activo?' on':'')+'">'+(cfg.activo?'Activado':'Apagado')+'</span><span class="tag'+(cfg.ubicado?' on':'')+'">'+(cfg.ubicado?'Local ubicado':'Sin ubicación del local')+'</span></div>'+
        '<div class="fila"><button type="button" data-qr="ubicar"'+(ocupado?' disabled':'')+'>'+(cfg.ubicado?'Cambiar ubicación (estoy en el local)':'Fijar ubicación del local (estoy en el local)')+'</button>'+
        '<label>Radio permitido <input type="number" data-qr="radio" min="20" max="500" step="10" value="'+esc(cfg.radio)+'"> m</label></div>'+
        '<div class="fila"><label><input type="checkbox" data-qr="selfie"'+(cfg.selfie?' checked':'')+'> Si el celular no deja usar el GPS, pedir una selfie rápida (queda marcada para tu revisión)</label></div>'+
        '<div class="fila"><button type="button" class="pri" data-qr="activar"'+(ocupado||(!cfg.activo&&!cfg.ubicado)?' disabled':'')+'>'+(cfg.activo?'Apagar check-in con QR':'Activar check-in con QR')+'</button>'+
        '<button type="button" data-qr="abrir"'+(cfg.activo?'':' disabled')+'>Abrir reloj con QR en esta pantalla</button></div>'+
        (!cfg.ubicado?'<p>Primero fija la ubicación del local, estando ahí con este aparato.</p>':'')+
        (gente.length?'<details><summary>Trabajan desde casa (no tienen que escanear)</summary><div class="casa">'+gente.map(p=>'<label><input type="checkbox" data-qr-casa="'+esc(p.id)+'"'+(casa.has(p.id)?' checked':'')+'> '+esc(p.nombre||'Perfil')+'</label>').join('')+'</div></details>':'');
    }
    caja.addEventListener('click',async e=>{
      const b=e.target.closest('[data-qr]');if(!b||!cfg)return;
      const a=b.dataset.qr;
      if(a==='activar')guarda({activo:!cfg.activo},cfg.activo?'Check-in con QR apagado.':'Check-in con QR activado.');
      else if(a==='abrir')estacion(op);
      else if(a==='ubicar'){
        nota('Leyendo tu ubicación…');const p=await ubicacion();
        if(!p){nota('No pudimos leer tu ubicación. Permite el GPS en este aparato.');return;}
        guarda({lat:p.lat,lng:p.lng},'Ubicación guardada (precisión de unos '+Math.round(p.precision)+' m).');
      }
    });
    caja.addEventListener('change',async e=>{
      const t=e.target;
      if(t.dataset.qr==='radio')guarda({radio:String(Math.round(Number(t.value)))},'Radio guardado.');
      else if(t.dataset.qr==='selfie')guarda({selfie:t.checked},'Listo.');
      else if(t.dataset.qrCasa){
        try{const r=await op.client.rpc('nuvoor_qr_home_office',{p_cuenta:op.cuenta,p_persona:t.dataset.qrCasa,p_valor:t.checked});if(r.error)throw r.error;
          const s=new Set(cfg.remotos||[]);t.checked?s.add(t.dataset.qrCasa):s.delete(t.dataset.qrCasa);cfg.remotos=[...s];nota('Guardado.');}
        catch(err){t.checked=!t.checked;nota(err.message||'No se pudo guardar.');}
      }
    });
    pinta();leer();
    return caja;
  }

  const api={guardia,estacion,admin,refresca,libBase:null,_cierra:quitaGuardia};
  window.NuvoorCheckin=api;
})();
