/* Check-in con QR que cambia cada 20 segundos (12 dic 2026, SQL 61). Compartido por Imprenta, Restaurant y Store.
   estacion(): la pantalla del negocio muestra el QR (y deja la salida del PIN + foto).
   guardia(): en el celular de la persona; si hoy no ha marcado entrada, tapa las herramientas y abre el escáner.
   admin(): en Personal → Asistencias, el dueño activa el QR, fija la ubicación del local y marca quién trabaja desde casa.
   Todo lo valida la base (firma, 25 segundos, un solo uso, geocerca). Si el SQL 61 no está instalado, no hace nada y no bloquea nada.
   Con el SQL 64 (15 dic 2026, checador seguro): la checada dudosa (otra red sin GPS, celular nuevo o ajeno) se guarda «por revisar»,
   la pantalla del negocio toma una foto de testigo, el dueño revisa y verifica la bitácora sellada, y cada persona confirma su semana.
   Sin el SQL 64 todo sigue como con el 61.
   Con el SQL 66 (16 dic 2026, pantalla de entrada): el QR lleva una liga, así que la cámara normal del celular abre Nuvoor y registra;
   la pantalla del negocio muestra un reloj grande y, en un aparato autorizado como checador, un teclado para checar con número de
   empleado + PIN + foto. El dueño puede dejar el aparato como pantalla de entrada (para salir se pide el PIN de gerencia).
   Sin el SQL 66 el teclado no aparece y la liga se escanea igual que antes. */
(function(){
  'use strict';
  const BASE=(document.currentScript&&document.currentScript.src)?new URL('../vendor/',document.currentScript.src).href:'/vendor/';
  const MARCA=(document.currentScript&&document.currentScript.src)?new URL('../marca/',document.currentScript.src).href:'/marca/';
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const falta=e=>!!e&&(e.code==='PGRST202'||e.code==='42883'||/could not find the function|does not exist/i.test(e.message||''));
  const ROTULO={entrada:'Entrada',comida_salida:'Salida a comer',comida_regreso:'Regreso de comer',salida:'Salida'};
  const MOTIVO={sin_gps:'no se pudo usar el GPS',gps_impreciso:'el GPS no fue preciso',otra_red:'no estaba en el wifi del local',gps_lejos:'el GPS marcó lejos del local',celular_nuevo:'checó desde un celular nuevo',celular_ajeno:'checó desde el celular de otra persona'};
  const motivos=l=>(l||[]).filter(Boolean).map(m=>MOTIVO[m]||m).join(', ');
  const CSS=`
.qrOv,.qrEst{position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(10,14,26,.82);color:var(--ink,#0a0e1a);font:15px/1.45 system-ui,sans-serif;overflow:auto}
.qrCard{width:min(440px,100%);background:var(--surface,#fff);border-radius:14px;padding:20px 18px;box-shadow:0 20px 60px rgba(0,0,0,.4)}
.qrCard h2{margin:0 0 6px;font-size:20px;line-height:1.25}
.qrSub{margin:0 0 12px;color:var(--ink-2,#44516b);font-size:14px}
.qrVisor{position:relative;aspect-ratio:1;background:#0a0e1a;border-radius:10px;overflow:hidden;margin:10px 0}
.qrVisor video{width:100%;height:100%;object-fit:cover}
.qrMarco{position:absolute;inset:14%;border:3px solid #79cce0;border-radius:10px;box-shadow:0 0 0 999px rgba(10,14,26,.35)}
.qrVoltea{position:absolute;left:50%;bottom:12px;transform:translateX(-50%);z-index:2;min-height:40px;padding:0 14px;border:0;border-radius:8px;background:rgba(10,14,26,.72);color:#fff;font:600 13.5px system-ui,sans-serif;cursor:pointer;white-space:nowrap}
.qrAct{display:flex;gap:6px 18px;flex-wrap:wrap;margin:10px 0 0;font-size:13.5px;color:var(--ink-2,#44516b)}.qrAct[hidden],.qrVoltea[hidden],.qrOpc[hidden]{display:none}.qrAct span{display:inline-flex;align-items:center;gap:7px}.qrAct span::before{content:"";width:8px;height:8px;border-radius:50%;background:#9aa6bd}.qrAct .si::before{background:var(--good,#0e7c57)}.qrAct .no::before{background:var(--mal,#c62828)}
.qrMsg{min-height:44px;margin:8px 0;font-weight:600}
.qrMsg.mal{color:var(--mal,#c62828)}.qrMsg.ok{color:var(--good,#0e7c57)}
.qrBot{display:flex;flex-wrap:wrap;gap:8px}
.qrBot button,.qrEst button,.qrAdm button,.qrChip{border:1px solid var(--line,#d9e1ef);background:var(--surface,#fff);color:inherit;border-radius:8px;padding:10px 14px;font:600 14px system-ui;cursor:pointer;min-height:44px}
.qrBot button.pri,.qrAdm button.pri{background:var(--accent,#4458a4);border-color:var(--accent,#4458a4);color:#fff}
.qrOpc{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 8px}
.qrOpc label{display:inline-flex;gap:6px;align-items:center;border:1px solid var(--line,#d9e1ef);border-radius:999px;padding:8px 14px;cursor:pointer;min-height:44px}
.qrOpc input:checked+span{font-weight:800}
.qrElige{display:grid;gap:10px;margin:4px 0 10px}.qrElige button{min-height:54px;padding:0 16px;border:1px solid var(--line,#d9e1ef);border-radius:8px;background:var(--surface,#fff);color:inherit;font:600 16px system-ui,sans-serif;text-align:left;cursor:pointer}.qrElige button:hover,.qrElige button:focus-visible{border-color:var(--accent,#4458a4)}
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
.qrExito.rev b{color:var(--warn,#8a5100)}.qrExito .aviso{display:block;margin:10px auto 0;max-width:340px;padding:10px 12px;border-radius:12px;background:var(--warn-soft,#fdf1df);color:var(--warn,#8a5100);font-size:14px;font-weight:600}
.qrSem h3{margin:0 0 2px;font-size:18px}.qrSem .nav{display:flex;justify-content:space-between;align-items:center;gap:8px;margin:6px 0 10px}
.qrSem .nav button{min-height:36px;padding:6px 10px}
.qrSem ul{list-style:none;margin:0 0 10px;padding:0;border:1px solid var(--line,#d9e1ef);border-radius:12px}
.qrSem li{display:flex;justify-content:space-between;gap:10px;padding:8px 12px;border-top:1px solid var(--line,#d9e1ef);font-size:14px}.qrSem li:first-child{border-top:0}
.qrSem li span:last-child{text-align:right;color:var(--ink-2,#44516b)}.qrSem li.rev span:last-child{color:var(--warn,#8a5100)}
.qrSem .total{font-weight:800;margin:0 0 10px}.qrSem textarea{width:100%;box-sizing:border-box;min-height:70px;border:1px solid var(--line,#d9e1ef);border-radius:10px;padding:8px;font:inherit}
.qrSem .estado{padding:8px 12px;border-radius:10px;background:var(--good-soft,#e2f1eb);color:var(--good,#0e7c57);font-weight:700;margin:0 0 10px}.qrSem .estado.rec{background:var(--warn-soft,#fdf1df);color:var(--warn,#8a5100)}
.qrTest{position:absolute;right:16px;bottom:12px;display:flex;align-items:center;gap:8px;font-size:12px;color:rgba(255,255,255,.75)}
.qrTest span{max-width:86px;line-height:1.25;text-align:right}.qrTest video{width:72px;height:54px;object-fit:cover;border-radius:8px;transform:scaleX(-1);background:#000}
.qrSeg{border-top:1px solid var(--line,#d9e1ef);margin-top:12px;padding-top:10px}
.qrSeg h4{margin:12px 0 6px;font-size:14px}.qrSeg .cont{display:inline-block;min-width:22px;padding:1px 7px;border-radius:99px;background:var(--warn-soft,#fdf1df);color:var(--warn,#8a5100);font:800 12px system-ui;text-align:center;margin-left:6px}
.qrSeg .rv{border:1px solid var(--line,#d9e1ef);border-radius:12px;padding:8px 10px;margin:0 0 8px;font-size:13px}
.qrSeg .rv b{font-size:14px}.qrSeg .rv .mot{color:var(--warn,#8a5100);font-weight:600}
.qrSeg .rv .acc{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}.qrSeg .rv .acc button{min-height:36px;padding:6px 10px;font-size:13px}
.qrSeg .rv .acc input{flex:1;min-width:160px;min-height:36px;border:1px solid var(--line,#d9e1ef);border-radius:10px;padding:0 8px;font:inherit}
.qrSeg .fotos{display:flex;gap:8px;margin-top:6px}.qrSeg .fotos figure{margin:0;font-size:12px;color:var(--ink-2,#44516b)}.qrSeg .fotos img{display:block;width:120px;border-radius:8px}
.qrSeg .sello{font:12px ui-monospace,monospace;word-break:break-all;color:var(--ink-2,#44516b)}
.qrSeg .vacio{color:var(--ink-2,#44516b);font-size:13px;margin:0 0 6px}
.qrEst.conReloj main{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:clamp(16px,3vw,44px);align-items:center;justify-items:center;overflow:auto}
.qrEst.conPad main{grid-template-columns:minmax(0,1.1fr) auto minmax(0,1fr)}
.qrEst.conReloj .qrCaja{width:min(36vw,62vh,520px)}
.qrReloj{align-self:stretch;justify-self:stretch;display:flex;flex-direction:column;justify-content:center;min-width:0;text-align:left}
.qrDia{margin:0 0 4px;font-size:clamp(16px,2.2vw,26px);color:rgba(255,255,255,.8)}
.qrEst .qrHora{display:block;font:800 clamp(46px,8.5vw,120px)/1 system-ui,sans-serif;font-variant-numeric:tabular-nums;letter-spacing:-.02em}
.qrRec h3{margin:22px 0 6px;font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:rgba(255,255,255,.6)}
.qrRec ul{list-style:none;margin:0;padding:0}.qrRec li{display:flex;gap:12px;padding:7px 0;border-top:1px solid rgba(255,255,255,.12);font-size:15px}
.qrRec li b{min-width:54px;font-variant-numeric:tabular-nums}.qrRec li span:last-child{margin-left:auto;color:rgba(255,255,255,.7)}
.qrColT{margin:0 0 10px;font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:rgba(255,255,255,.7);text-align:center}
.qrModo{font-size:14px;color:rgba(255,255,255,.75)}
.qrEst footer .qrNota{font-size:13px;color:rgba(255,255,255,.6)}
.qrPad{background:#fff;color:#0a0e1a;border-radius:20px;padding:16px;width:min(100%,340px);box-sizing:border-box;outline:none}
.qrPad .qrColT{color:#44516b}
.qrCampo{display:flex;justify-content:space-between;align-items:center;border:2px solid #d9e1ef;border-radius:14px;padding:6px 14px;margin:0 0 8px;min-height:52px}
.qrCampo.act{border-color:#4458a4;box-shadow:0 0 0 3px rgba(68,88,164,.15)}
.qrCampo span{font-size:13px;color:#44516b}.qrCampo b{font:800 26px/1 system-ui,sans-serif;letter-spacing:.14em;font-variant-numeric:tabular-nums}
.qrPadMsg{min-height:20px;margin:2px 0 8px;font-weight:600;font-size:14px}.qrPadMsg.mal{color:#c62828}
.qrTeclas{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.qrEst .qrTeclas button{background:#f2f5fa;color:#0a0e1a;border:1px solid #d9e1ef;font:700 24px system-ui,sans-serif;min-height:58px;border-radius:14px;padding:6px}
.qrEst .qrTeclas button[data-k=borrar],.qrEst .qrTeclas button[data-k=ok]{font-size:15px}
.qrEst .qrTeclas button.pri,.qrEst .qrElegir button{background:#4458a4;border-color:#4458a4;color:#fff}
.qrElegir{display:grid;gap:8px}.qrElT{margin:0 0 4px;font-weight:700;font-size:16px}
.qrEst .qrElegir button{font-size:18px;min-height:60px}.qrEst .qrElegir button.no{background:#f2f5fa;border-color:#d9e1ef;color:#0a0e1a;font-size:15px}
.qrEst footer .qrTest{position:static}
.qrEst.conPad .qrFlash{font-size:22px;padding:14px 28px}
.qrSalir{position:absolute;inset:0;z-index:2;display:flex;align-items:center;justify-content:center;background:rgba(10,14,26,.86)}
.qrSalir>div{background:#fff;color:#0a0e1a;border-radius:18px;padding:18px;width:min(340px,90%)}
.qrSalir h3{margin:0 0 4px;font-size:18px}.qrSalir p{margin:0 0 6px;color:#44516b;font-size:14px}
.qrSalir input{width:100%;box-sizing:border-box;min-height:50px;border:1px solid #d9e1ef;border-radius:12px;padding:0 12px;font:700 22px system-ui;letter-spacing:.2em;margin:6px 0}
.qrEst .qrSalir button{background:#f2f5fa;color:#0a0e1a;border-color:#d9e1ef}.qrEst .qrSalir button.pri{background:#4458a4;border-color:#4458a4;color:#fff}
@media (orientation:portrait){.qrEst.conReloj main,.qrEst.conPad main{grid-template-columns:1fr 1fr;align-content:center}.qrEst .qrReloj{grid-column:1/-1;text-align:center}.qrEst.conReloj .qrCaja{width:min(42vw,44vh,460px)}}
@media (max-width:640px){.qrEst.conReloj main,.qrEst.conPad main{grid-template-columns:1fr}.qrEst.conReloj .qrCaja{width:min(78vw,52vh)}.qrEst .qrHora{font-size:52px}}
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
    const pide=otra=>navigator.geolocation.getCurrentPosition(p=>ok({lat:p.coords.latitude,lng:p.coords.longitude,precision:p.coords.accuracy,t:Date.now()}),e=>otra&&e&&e.code===3?pide(false):ok(null),{enableHighAccuracy:true,timeout:12000,maximumAge:0});
    pide(true);   /* si sólo se tardó, se intenta otra vez: el aviso de permiso de la cámara pudo tapar el de la ubicación */
  });
  /* Se abre la cámara frontal; si la persona prefiere la trasera, su celular lo recuerda. */
  const camFrente=()=>{try{return localStorage.getItem('nuvoor_checar_cam')!=='trasera';}catch(e){return true;}};
  const detenCamara=v=>{try{const s=v&&v.srcObject;if(s)s.getTracks().forEach(t=>t.stop());if(v)v.srcObject=null;}catch(e){}};
  const TZ='America/Mexico_City';

  /* ===== QR con liga (SQL 66): la cámara normal del celular abre Nuvoor con #nqr=<código> ===== */
  const LIGA='nuvoor_nqr';
  const tokenDe=t=>{t=String(t||'').trim();const m=/[#&?]nqr=([^&#\s]+)/.exec(t);if(!m)return t;try{return decodeURIComponent(m[1]);}catch(e){return m[1];}};
  const ligaDe=token=>location.origin+location.pathname+'#nqr='+encodeURIComponent(token);
  function leeLiga(){
    try{
      const h=location.hash||'',m=/(?:^#|&)nqr=([^&]*)/.exec(h);if(!m)return;
      let t='';try{t=decodeURIComponent(m[1]);}catch(e){}
      if(/^NQ1\./.test(t)&&t.length<=400)sessionStorage.setItem(LIGA,JSON.stringify({t,en:Date.now()}));
      const resto=h.replace(/(^#|&)nqr=[^&]*/,'$1').replace(/^#&/,'#').replace(/&$/,'');
      history.replaceState(history.state,'',location.pathname+location.search+(resto.length>1?resto:''));
    }catch(e){}
  }
  function tomaLiga(){
    try{const v=JSON.parse(sessionStorage.getItem(LIGA)||'null');if(!v||!v.t)return null;
      if(Date.now()-v.en>180000){sessionStorage.removeItem(LIGA);return null;}return v.t;}catch(e){return null;}
  }
  const sueltaLiga=()=>{try{sessionStorage.removeItem(LIGA);}catch(e){}};
  leeLiga();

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
    /* SQL 66: si este aparato quedó como pantalla de entrada, se vuelve a abrir sola al recargar */
    if(op.terminal&&esKiosco(op.cuenta)&&!EST)estacion(Object.assign({},op,{kiosco:true}));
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
    const liga=tomaLiga();
    if(liga&&est&&est.dueno){sueltaLiga();if(g.op.mensaje)try{g.op.mensaje('Ese código es para el personal: cada persona lo abre con su propia sesión.');}catch(e){}}
    if(!activo){quitaBotones(g);if(g.cierra&&g.bloqueo)g.cierra();return;}
    if(liga&&!g.cierra){sueltaLiga();abreEscaner(g,!!est.requiere&&g.op.bloquear!==false,liga);}
    else if(est.requiere&&g.op.bloquear!==false){
      if(!g.cierra)abreEscaner(g,true);
    }else if(g.cierra&&g.bloqueo)g.cierra();
    if(g.botones&&g.botones.some(b=>!b.isConnected))quitaBotones(g);
    if(!g.botones)ponBotones(g);
    const r=rotulo(est);
    g.botones.forEach(b=>{b.className=b.className.replace(/\b(pend|dentro)\b/g,'').trim()+' '+r.c;b.querySelector('.t').textContent=r.t;b.setAttribute('aria-label',est.requiere?'Checar entrada con el QR del negocio':'Tu asistencia de hoy: '+r.t+'. Toca para marcar salida a comer, regreso o salida');});
  }

  function abreEscaner(g,bloqueo,preset,pide){
    if(g.cierra)return;
    const op=g.op,est=g.estado||{};
    let opciones=(est.opciones&&est.opciones.length?est.opciones:['entrada']).slice(),accion=opciones.includes(pide)?pide:opciones[0];let elegida=opciones.includes(pide)&&!preset;const elige=!elegida&&!preset&&!bloqueo&&opciones.length>1;   /* varias cosas por marcar: se toca una y ya */
    const HAZ={entrada:'Checar entrada',comida_salida:'Salir a comer',comida_regreso:'Regresar de comer',salida:'Checar salida'};
    const ov=document.createElement('div');ov.className='qrOv';ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');ov.setAttribute('aria-labelledby','qrT');
    ov.innerHTML='<div class="qrCard"><div class="qrLogo"><img alt="" src="'+MARCA+'n-64.png"><span class="qrWm" role="img" aria-label="Nuvoor"></span></div><h2 id="qrT"></h2><p class="qrSub"></p><div class="qrOpc"></div><div class="qrVisor" hidden><video playsinline muted></video><div class="qrMarco"></div><button type="button" class="qrVoltea" hidden>Usar la otra cámara</button></div><div class="qrAct" hidden><span data-k="cam">Abriendo cámara…</span><span data-k="gps">Buscando ubicación…</span></div><p class="qrMsg" role="status" aria-live="polite"></p><div class="qrBot"><button type="button" class="pri qrIni">Abrir cámara</button><button type="button" class="qrFoto" hidden>Tomar selfie</button><button type="button" class="qrSemB" hidden>Mi semana</button><button type="button" class="qrNo" hidden>Cerrar</button></div></div>';
    const q=s=>ov.querySelector(s),video=q('video'),visor=q('.qrVisor'),msg=q('.qrMsg'),ini=q('.qrIni'),foto=q('.qrFoto'),no=q('.qrNo'),card=q('.qrCard');
    q('#qrT').textContent=preset?'Registrar con el código del negocio':bloqueo?'Escanea el QR del negocio para hacer Check-in':'Marcar con el QR del negocio';
    q('.qrSub').textContent=preset?(opciones.length>1?'Elige qué vas a marcar y toca «Registrar».':'Confirmamos tu ubicación y listo.'):bloqueo?'Tus herramientas se abren en cuanto escanees el código que aparece en la pantalla del local.':'Escanea el código que aparece en la pantalla del local.';
    const pintaOpc=()=>{
      const o=q('.qrOpc');o.hidden=opciones.length<2;
      o.innerHTML=opciones.map(v=>'<label><input type="radio" name="qrAcc" value="'+v+'"'+(v===accion?' checked':'')+'><span>'+esc(ROTULO[v]||v)+'</span></label>').join('');
      o.onchange=e=>{accion=e.target.value;};
    };
    pintaOpc();
    const ya=()=>{q('#qrT').textContent=HAZ[accion]||'Checar';q('.qrSub').textContent='Escanea el código que aparece en la pantalla del negocio.';q('.qrOpc').hidden=true;};
    if(elegida)ya();
    else if(elige){
      const o=q('.qrOpc');o.onchange=null;o.className='qrOpc qrElige';q('#qrT').textContent='¿Qué vas a checar?';q('.qrSub').textContent='Al tocar se abren la cámara y la ubicación para leer el código de la pantalla del negocio.';ini.hidden=true;
      o.innerHTML=opciones.map(v=>'<button type="button" data-acc="'+v+'">'+esc(HAZ[v]||v)+'</button>').join('');
      o.onclick=e=>{const b=e.target.closest('[data-acc]');if(!b||elegida)return;accion=b.dataset.acc;elegida=true;o.onclick=null;o.className='qrOpc';ya();arranca();};
    }
    /* Se ve de un vistazo que la cámara y la ubicación ya están activas. */
    const activo=(k,si,t)=>{const e=q('.qrAct [data-k="'+k+'"]');if(!e)return;q('.qrAct').hidden=false;e.className=si===true?'si':si===false?'no':'';e.textContent=t;};
    const dice=(t,tipo)=>{msg.textContent=t||'';msg.className='qrMsg'+(tipo?' '+tipo:'');};
    let vivo=true,ubica=null,frente=camFrente(),pos=null,watch=null,selfie='',procesando=false,ultimo={t:'',en:0},timer=null,det=null,canvas=null,quitaTecla=null,flujoSelfie=false;
    const cierra=()=>{
      if(!vivo)return;vivo=false;clearInterval(timer);detenCamara(video);
      if(watch!=null&&navigator.geolocation)navigator.geolocation.clearWatch(watch);
      if(quitaTecla)quitaTecla();ov.remove();g.cierra=null;g.bloqueo=false;
    };
    g.cierra=cierra;g.bloqueo=bloqueo;
    if(!bloqueo){
      no.hidden=false;no.onclick=cierra;quitaTecla=tecla(ov,cierra);
      seguroDisponible(op).then(si=>{if(si&&vivo){const b=q('.qrSemB');b.hidden=false;b.onclick=()=>{cierra();miSemana(op);};}});
    }
    ov.style.setProperty('--qrpal','url('+MARCA+'palabra-96.png)');
    document.body.append(ov);(elige?q('.qrElige button'):ini).focus();

    let vezCam=0;
    async function abreCamara(frontal){
      const vez=++vezCam;detenCamara(video);
      if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)throw Error('Este navegador no deja usar la cámara. Abre Nuvoor desde Chrome o Safari.');
      const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:frontal?'user':'environment'},width:{ideal:1280}},audio:false});
      if(!vivo||vez!==vezCam){s.getTracks().forEach(t=>t.stop());return;}   /* se cerró o ya se pidió otra cámara */
      video.srcObject=s;video.style.transform=frontal?'scaleX(-1)':'';await Promise.race([video.play().catch(()=>{}),new Promise(ok=>setTimeout(ok,1500))]);visor.hidden=false;
    }
    const errCamara=e=>/Permission|NotAllowed|denied/i.test((e&&(e.name+' '+e.message))||'')?'Permite la cámara en tu navegador para escanear. Después toca «Abrir cámara».':(e&&e.message)||'No se pudo abrir la cámara.';

    async function arranca(){
      ini.hidden=true;
      if(!preset&&!selfie&&!pos){   /* cámara y ubicación a la vez: nadie espera al GPS para empezar a escanear */
        activo('gps',null,'Buscando ubicación…');
        ubica=ubicacion().then(p=>{if(p)pos=p;activo('gps',!!p,p?'Ubicación activa':'Sin ubicación');if(!p&&vivo&&!procesando&&est.selfie!==false){clearInterval(timer);pideSelfie();}return p;});
        try{await abreCamara(frente);}catch(e){activo('cam',false,'Sin cámara');ini.hidden=false;ini.textContent='Abrir cámara';dice(errCamara(e),'mal');return;}
        if(!vivo){detenCamara(video);return;}if(flujoSelfie)return;
        activo('cam',true,'Cámara activa');voltea();dice(guia());escanea();ubica.then(p=>{if(p&&vivo)sigue();});return;
      }
      dice('Confirmando tu ubicación…');
      if(!pos&&!selfie){
        const p=await ubicacion();if(!vivo)return;
        if(p)pos=p;
        else if(est.selfie!==false){await pideSelfie();return;}
        else{ini.hidden=false;ini.textContent='Reintentar';dice('Activa el GPS y permite la ubicación para marcar tu asistencia.','mal');return;}
      }
      if(preset){await canjea(preset);return;}   /* SQL 66: llegó con la liga del QR, no hace falta la cámara */
      sigue();
      try{await abreCamara(frente);}catch(e){ini.hidden=false;ini.textContent='Abrir cámara';dice(errCamara(e),'mal');return;}
      activo('cam',true,'Cámara activa');voltea();dice(guia());escanea();
    }
    function sigue(){if(navigator.geolocation&&pos&&watch==null)watch=navigator.geolocation.watchPosition(p=>{pos={lat:p.coords.latitude,lng:p.coords.longitude,precision:p.coords.accuracy,t:Date.now()};},()=>{},{enableHighAccuracy:true,maximumAge:5000,timeout:20000});}
    const guia=()=>frente?'Pon la pantalla de tu celular frente al código del negocio.':'Apunta al código de la pantalla del negocio.';
    const voltea=()=>{const b=q('.qrVoltea');b.hidden=false;b.textContent=frente?'Usar la cámara trasera':'Usar la cámara frontal';};
    q('.qrVoltea').onclick=async()=>{
      if(procesando)return;const antes=frente;frente=!frente;
      try{await abreCamara(frente);}catch(e){frente=antes;try{await abreCamara(frente);}catch(x){dice(errCamara(x),'mal');return;}}
      if(!vivo)return detenCamara(video);
      try{localStorage.setItem('nuvoor_checar_cam',frente?'frontal':'trasera');}catch(e){}
      voltea();dice(guia());
    };
    async function pideSelfie(){
      flujoSelfie=true;q('.qrVoltea').hidden=true;dice('No pudimos confirmar que estás en el negocio. Toma una selfie rápida; tu checada quedará para que la revise tu encargado.');
      try{await abreCamara(true);}catch(e){ini.hidden=false;ini.textContent='Abrir cámara';dice(errCamara(e),'mal');return;}
      activo('cam',true,'Cámara activa');foto.hidden=false;foto.focus();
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
      texto=tokenDe(texto);procesando=true;try{if(!preset&&navigator.vibrate)navigator.vibrate(80);}catch(e){}
      if(!pos&&!selfie&&ubica){dice('Código leído. Confirmando tu ubicación…');await ubica;if(!vivo)return;
        if(!pos){procesando=false;clearInterval(timer);if(est.selfie!==false){await pideSelfie();return;}detenCamara(video);visor.hidden=true;q('.qrVoltea').hidden=true;ini.hidden=false;ini.textContent='Reintentar';dice('Activa el GPS y permite la ubicación para marcar tu asistencia.','mal');return;}}
      dice('Validando…');
      let geo=null;
      if(pos){
        if(Date.now()-pos.t>30000){const p=await ubicacion();if(p)pos=p;}
        geo={lat:pos.lat,lng:pos.lng,precision:pos.precision};
      }
      let r;
      try{r=await op.client.rpc('nuvoor_qr_canjear',{p_cuenta:op.cuenta,p_aparato:op.aparato,p_token:texto,p_accion:accion,p_geo:geo,p_selfie:geo?null:(selfie||null)});}
      catch(e){procesando=false;dice('Sin conexión. Revisa tu internet y vuelve a escanear.','mal');if(preset){ini.hidden=false;ini.textContent='Reintentar';}return;}
      if(!vivo)return;
      if(r.error){procesando=false;dice(r.error.message||'No se pudo registrar. Intenta de nuevo.','mal');if(preset){preset=null;ini.hidden=false;ini.textContent='Abrir cámara';}return;}
      const d=r.data||{};
      if(d.ok){exito(d);return;}
      dice(d.error||'No se pudo registrar.','mal');
      if(d.codigo==='accion'||d.codigo==='inactivo'||d.codigo==='dueno'){await refresca();if(G&&G.estado&&G.estado.opciones){opciones=G.estado.opciones.slice();accion=opciones[0];pintaOpc();if(elegida){q('#qrT').textContent=opciones.length>1?'Elige qué vas a checar':HAZ[accion]||'Checar';}}}
      if(d.codigo==='sin_ubicacion'&&d.necesitaSelfie&&!selfie){clearInterval(timer);detenCamara(video);visor.hidden=true;pos=null;procesando=false;await pideSelfie();return;}
      if(preset){   /* la liga ya no sirve (cambió el código, se usó o está lejos): se escanea el de la pantalla */
        preset=null;procesando=false;dice((d.error||'No se pudo registrar.')+' Escanea el código de la pantalla.','mal');
        ini.hidden=false;ini.textContent='Abrir cámara';return;
      }
      setTimeout(()=>{procesando=false;if(vivo)dice(guia());},2500);
    }
    function exito(d){
      clearInterval(timer);detenCamara(video);
      card.innerHTML='<div class="qrExito" role="status"><b></b><span></span><br><span class="racha"></span></div>';
      card.querySelector('b').textContent='¡Listo, '+(d.nombre||'')+'!';
      card.querySelector('span').textContent=({entrada:'Entrada registrada.',comida_salida:'Salida a comer registrada.',comida_regreso:'Regreso de comer registrado.',salida:'Salida registrada.'})[d.accion]||'Registrado.';
      const n=Number(d.racha)||0;card.querySelector('.racha').textContent=n>1?'Racha de asistencia: '+n+' días seguidos':'Primer día de tu racha de asistencia';
      const rev=d.revision==='pendiente';
      if(rev){   /* SQL 64: cuenta, pero el encargado la revisa */
        const x=card.querySelector('.qrExito');x.classList.add('rev');
        const a=document.createElement('span');a.className='aviso';
        a.textContent='Quedó registrada y tu encargado la va a revisar porque '+(motivos(d.motivos)||'no se pudo confirmar que estabas en el local')+'.'+(d.celular==='pendiente'?' Tu encargado también tiene que aprobar este celular.':'');
        x.append(a);
      }
      if(op.mensaje)try{op.mensaje(rev?'Check-in registrado, por revisar.':'Check-in registrado.');}catch(e){}
      try{window.dispatchEvent(new CustomEvent('nuvoor:checkin',{detail:d}));}catch(e){}
      setTimeout(()=>{cierra();refresca();},rev?6000:2600);
    }
    if(preset){if(opciones.length<2)arranca();else{ini.hidden=false;ini.textContent='Registrar';}}
    else if((bloqueo||elegida||opciones.length<2)&&navigator.mediaDevices)arranca();   /* abre la cámara directo; si el navegador pide un toque, queda el botón */
    else if(bloqueo)ini.hidden=false;
  }

  /* ================= SQL 64: mi semana (la persona) ================= */
  const disp={};
  function seguroDisponible(op){
    const k=op.cuenta;if(disp[k]!=null)return Promise.resolve(disp[k]);
    return op.client.rpc('nuvoor_seguro_disponible').then(r=>(disp[k]=!r.error&&r.data===true)).catch(()=>false);
  }
  const diaDe=iso=>new Intl.DateTimeFormat('en-CA',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(iso));
  const fechaCorta=iso=>{try{return new Date(iso).toLocaleString('es-MX',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:TZ});}catch(e){return '';}};
  const sumaDias=(ymd,n)=>{const d=new Date(ymd+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
  const nomDia=ymd=>new Date(ymd+'T12:00:00Z').toLocaleDateString('es-MX',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'});
  function horasDe(lista){
    let ms=0,ini=null;
    for(const c of lista){if(c.anulada)continue;const t=Date.parse(c.instante);
      if(c.tipo==='entrada')ini=t;else if(ini!=null){if(t-ini<18*3600e3)ms+=t-ini;ini=null;}}
    return Math.round(ms/360e3)/10;
  }
  function miSemana(op,semana){
    estilo();
    const ov=document.createElement('div');ov.className='qrOv';ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');ov.setAttribute('aria-labelledby','qrSemT');
    ov.innerHTML='<div class="qrCard qrSem"><h3 id="qrSemT">Mi semana</h3><div class="cuerpo"><p class="qrMsg">Cargando…</p></div></div>';
    ov.style.setProperty('--qrpal','url('+MARCA+'palabra-96.png)');
    const cuerpo=ov.querySelector('.cuerpo');let dato=null,reclamo=false,ocupado=false,aviso='';
    const quita=tecla(ov,()=>cierra());
    function cierra(){quita();ov.remove();}
    document.body.append(ov);
    async function carga(s){
      cuerpo.innerHTML='<p class="qrMsg">Cargando…</p>';
      try{const r=await op.client.rpc('nuvoor_seguro_mi_semana',{p_cuenta:op.cuenta,p_aparato:op.aparato,p_semana:s||null});if(r.error)throw r.error;dato=r.data;aviso='';reclamo=false;}
      catch(e){cuerpo.innerHTML='<p class="qrMsg mal">'+esc(falta(e)?'Esta función todavía no está activa en tu negocio.':(e.message||'Sin conexión. Intenta de nuevo.'))+'</p><div class="qrBot"><button type="button" data-s="cerrar">Cerrar</button></div>';return;}
      pinta();
    }
    function pinta(){
      const d=dato,lunes=d.semana,hoy=diaDe(new Date().toISOString()),actual=sumaDias(lunes,7)>hoy;
      const lista=(d.checadas||[]).slice().sort((a,b)=>Date.parse(a.instante)-Date.parse(b.instante));
      const filas=[];
      for(let i=0;i<7;i++){
        const dia=sumaDias(lunes,i),del=lista.filter(c=>diaDe(c.instante)===dia&&!c.anulada);
        if(!del.length)continue;
        const rev=del.some(c=>c.revision==='pendiente');
        filas.push('<li'+(rev?' class="rev"':'')+'><span>'+esc(nomDia(dia))+'</span><span>'+del.map(c=>esc((ROTULO[c.momento]||(c.tipo==='entrada'?'Entrada':'Salida'))+' '+hora(c.instante))).join(' · ')+(rev?' · por revisar':'')+'</span></li>');
      }
      const a=d.acuse;
      cuerpo.innerHTML='<div class="nav"><button type="button" data-s="ant" aria-label="Semana anterior">‹ Anterior</button><b>Del '+esc(nomDia(lunes))+' al '+esc(nomDia(sumaDias(lunes,6)))+'</b><button type="button" data-s="sig"'+(actual?' disabled':'')+' aria-label="Semana siguiente">Siguiente ›</button></div>'+
        (filas.length?'<ul>'+filas.join('')+'</ul>':'<p class="qrSub">No tienes checadas esta semana.</p>')+
        '<p class="total">Total: '+horasDe(lista)+' h</p>'+
        (a?'<p class="estado'+(a.estado==='reclamada'?' rec':'')+'">'+esc(a.estado==='confirmada'?'Confirmaste esta semana el '+fechaCorta(a.instante)+'.':'Avisaste que algo no cuadra: «'+(a.nota||'')+'»'+(a.atendido?' Tu encargado ya lo vio.':''))+'</p>':'')+
        (reclamo?'<label for="qrSemNota">¿Qué no cuadra?</label><textarea id="qrSemNota" maxlength="500" placeholder="Ej.: el martes salí a las 6 y no aparece"></textarea>':'')+
        '<p class="qrMsg'+(aviso?' mal':'')+'" role="status">'+esc(aviso)+'</p>'+
        '<div class="qrBot">'+(reclamo?'<button type="button" class="pri" data-s="enviar"'+(ocupado?' disabled':'')+'>Enviar a mi encargado</button><button type="button" data-s="volver">Volver</button>'
          :'<button type="button" class="pri" data-s="confirmar"'+(ocupado||!filas.length?' disabled':'')+'>Confirmo mi semana</button><button type="button" data-s="reclamar">Algo no cuadra</button>')+
        '<button type="button" data-s="cerrar">Cerrar</button></div>';
      const n=cuerpo.querySelector('textarea');if(n)n.focus();
    }
    async function acuse(estado,nota){
      if(ocupado)return;ocupado=true;pinta();
      try{const r=await op.client.rpc('nuvoor_seguro_acuse',{p_cuenta:op.cuenta,p_aparato:op.aparato,p_semana:dato.semana,p_estado:estado,p_nota:nota||null});if(r.error)throw r.error;
        ocupado=false;if(op.mensaje)try{op.mensaje(estado==='confirmada'?'Semana confirmada.':'Le avisamos a tu encargado.');}catch(e){}
        await carga(dato.semana);}
      catch(e){ocupado=false;aviso=e.message||'No se pudo guardar.';pinta();}
    }
    ov.addEventListener('click',e=>{
      const b=e.target.closest('[data-s]');if(!b)return;const s=b.dataset.s;
      if(s==='cerrar')cierra();
      else if(s==='ant')carga(sumaDias(dato.semana,-7));
      else if(s==='sig')carga(sumaDias(dato.semana,7));
      else if(s==='confirmar')acuse('confirmada');
      else if(s==='reclamar'){reclamo=true;aviso='';pinta();}
      else if(s==='volver'){reclamo=false;aviso='';pinta();}
      else if(s==='enviar'){const t=(cuerpo.querySelector('textarea')||{}).value||'';if(t.trim().length<3){aviso='Cuéntanos qué no cuadra.';pinta();return;}acuse('reclamada',t.trim());}
    });
    carga(semana||null);
    return {cierra};
  }

  /* ================= la pantalla del negocio (reloj grande, QR y, con el SQL 66, teclado de número + PIN) ================= */
  const entDisp={};
  function entradaDisponible(op){
    const k=op.cuenta;if(entDisp[k]!=null)return Promise.resolve(entDisp[k]);
    return Promise.resolve(op.client.rpc('nuvoor_entrada_disponible')).then(r=>(entDisp[k]=!r.error&&r.data===true)).catch(()=>false);
  }
  const KIOSCO=c=>'nuvoor_entrada_'+c;
  function esKiosco(c){try{return localStorage.getItem(KIOSCO(c))==='1';}catch(e){return false;}}
  function marcaKiosco(c,si){try{if(si)localStorage.setItem(KIOSCO(c),'1');else localStorage.removeItem(KIOSCO(c));}catch(e){}}
  const ACCION_TXT={entrada:'Entrada',comida_salida:'Salida a comer',comida_regreso:'Regreso de comer',salida:'Salida'};
  let EST=null;
  async function estacion(op){
    if(EST)return EST.h;
    EST={h:null};
    estilo();
    try{await carga('qrcode-generator-1.4.4.js');}catch(e){EST=null;if(op.mensaje)op.mensaje('No se pudo cargar el generador de QR. Revisa tu conexión.');return null;}
    const pad=!!op.terminal&&await entradaDisponible(op);
    const kiosco=!!op.kiosco&&pad;
    if(op.kiosco&&!pad){marcaKiosco(op.cuenta,false);EST=null;return null;}
    const ov=document.createElement('div');ov.className='qrEst conReloj'+(pad?' conPad':'');ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');ov.setAttribute('aria-label',kiosco?'Pantalla de entrada':'Reloj con QR');
    ov.innerHTML='<header><div class="qrMarca"><img alt="" src="'+MARCA+'n-64.png"><div><span class="qrWm" role="img" aria-label="Nuvoor"></span><small></small></div></div><span class="qrModo"></span><button type="button" class="qrX"></button></header>'+
      '<main><section class="qrReloj"><p class="qrDia"></p><b class="qrHora" aria-live="off"></b><div class="qrRec" hidden><h3>Últimos registros</h3><ul></ul></div></section>'+
      '<section class="qrCol"><h3 class="qrColT">Con tu celular</h3><div class="qrCaja"><div class="qrQR viejo" aria-live="off"></div><div class="qrBarra"><i></i></div><p class="qrPie">Escanéalo con la cámara de tu celular o dentro de Nuvoor. Cambia cada 20 segundos.</p></div></section>'+
      '<section class="qrPad" hidden aria-label="Checar con número de empleado y PIN"><h3 class="qrColT">Sin celular</h3>'+
        '<div class="qrCampo" data-campo="numero"><span>Tu número</span><b class="qrNumV"></b></div><div class="qrCampo" data-campo="pin"><span>Tu PIN</span><b class="qrPinV"></b></div>'+
        '<p class="qrPadMsg" role="status" aria-live="polite"></p>'+
        '<div class="qrTeclas">'+[1,2,3,4,5,6,7,8,9].map(n=>'<button type="button" data-k="'+n+'">'+n+'</button>').join('')+'<button type="button" data-k="borrar">Borrar</button><button type="button" data-k="0">0</button><button type="button" class="pri" data-k="ok">Siguiente</button></div>'+
        '<div class="qrElegir" hidden></div></section>'+
      '<div class="qrFlash" hidden role="status"></div></main>'+
      '<footer><span class="qrEstado" role="status"></span><span class="qrNota"></span><button type="button" class="qrPin">Checar con PIN y foto</button></footer>';
    ov.querySelector('small').textContent=op.negocio||'Mi negocio';ov.style.setProperty('--qrpal','url('+MARCA+'palabra-96.png)');
    const q=s=>ov.querySelector(s),caja=q('.qrQR'),barra=q('.qrBarra'),relleno=q('.qrBarra i'),flash=q('.qrFlash'),estado=q('.qrEstado'),colQR=q('.qrCol');
    q('.qrModo').textContent=kiosco?'Pantalla de entrada':'Reloj checador';
    q('.qrX').textContent=kiosco?'Salir':'Cerrar';
    let vivo=true,cur=null,emitiendo=false,ultIntento=0,espera=4000,ultSonda=0,wl=null,cuentaAtras=null,testigo=null,flashT=null;
    const recientes=[];
    const cierra=()=>{
      if(!vivo)return;vivo=false;clearInterval(cuentaAtras);clearTimeout(flashT);quita();document.removeEventListener('keydown',teclado);
      try{wl&&wl.release();}catch(e){}if(testigo&&testigo.video)detenCamara(testigo.video);ov.remove();EST=null;if(op.alCerrar)op.alCerrar();
    };
    const quita=tecla(ov,()=>{if(kiosco)return;cierra();});
    q('.qrX').onclick=()=>{if(kiosco)pideSalida();else cierra();};
    q('.qrPin').onclick=()=>{cierra();if(op.abrirPuerta)op.abrirPuerta();};
    if(!op.abrirPuerta||pad)q('.qrPin').hidden=true;
    if(kiosco)q('.qrNota').textContent='Nuvoor elige solo si es entrada, comida o salida.';
    document.body.append(ov);q('.qrX').focus();
    function reloj(){
      const d=new Date();
      q('.qrHora').textContent=d.toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit',second:'2-digit',timeZone:TZ});
      const dia=d.toLocaleDateString('es-MX',{weekday:'long',day:'numeric',month:'long',timeZone:TZ});
      q('.qrDia').textContent=dia.charAt(0).toUpperCase()+dia.slice(1);
    }
    reloj();
    try{if(navigator.wakeLock)wl=await navigator.wakeLock.request('screen');}catch(e){}
    function pintaQR(token){
      /* SQL 66: el QR lleva una liga a esta misma app, así lo abre la cámara normal del celular; el escáner de Nuvoor también la entiende */
      const c=window.qrcode(0,'M');c.addData(ligaDe(token),'Byte');c.make();
      const n=c.getModuleCount(),m=4;let d='';
      for(let r=0;r<n;r++)for(let k=0;k<n;k++)if(c.isDark(r,k))d+='M'+(k+m)+' '+(r+m)+'h1v1h-1z';
      caja.innerHTML='<svg viewBox="0 0 '+(n+2*m)+' '+(n+2*m)+'" shape-rendering="crispEdges" role="img" aria-label="Código QR de check-in"><rect width="100%" height="100%" fill="#fff"/><path d="'+d+'" fill="#000"/></svg>';
      caja.classList.remove('viejo');
    }
    function registro(nombre,accion,instante){
      const h=instante?hora(instante):hora(new Date().toISOString());
      recientes.unshift({nombre,accion,h});recientes.length=Math.min(recientes.length,5);
      const box=q('.qrRec');box.hidden=false;
      box.querySelector('ul').innerHTML=recientes.map(x=>'<li><b>'+esc(x.h)+'</b><span>'+esc(x.nombre||'')+'</span><span>'+esc(ACCION_TXT[x.accion]||'')+'</span></li>').join('');
      flash.textContent=accion?'✔ '+nombre+' · '+(ACCION_TXT[accion]||'Registrado'):'✔ '+nombre+' marcó';
      flash.hidden=false;clearTimeout(flashT);flashT=setTimeout(()=>{flash.hidden=true;},accion?4000:3000);
    }
    /* SQL 64: foto de testigo con la cámara frontal de esta pantalla. Si no hay cámara o no la dejan usar, se sigue sin foto.
       SQL 66: con el teclado la cámara queda encendida, porque cada checada con PIN lleva foto. */
    async function iniciaTestigo(delQR){
      if(delQR)q('.qrPie').textContent='Escanéalo con la cámara de tu celular o dentro de Nuvoor. Cambia cada 20 segundos. Al checar, esta pantalla toma una foto de testigo.';
      if(testigo)return;testigo={video:null};
      try{
        if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){if(pad)padMsg('Esta pantalla no tiene cámara: no se puede checar con PIN.','mal');return;}
        const st=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'user'},width:{ideal:640}},audio:false});
        if(!vivo){st.getTracks().forEach(t=>t.stop());return;}
        const box=document.createElement('div');box.className='qrTest';box.innerHTML='<span></span><video playsinline muted aria-hidden="true"></video>';
        box.querySelector('span').textContent=pad?'Cámara encendida: toma tu foto al checar':'Foto de testigo al checar';
        const v=box.querySelector('video');v.srcObject=st;v.play().catch(()=>{});(pad?q('footer'):q('main')).append(box);testigo.video=v;
      }catch(e){testigo=null;if(pad)padMsg('Permite la cámara en esta pantalla para checar con PIN.','mal');}
    }
    function foto(){
      const v=testigo&&testigo.video;if(!v||!v.videoWidth)return '';
      try{const c=document.createElement('canvas'),w=Math.min(480,v.videoWidth),h=Math.round(w*v.videoHeight/v.videoWidth);
        c.width=w;c.height=h;c.getContext('2d').drawImage(v,0,0,w,h);return c.toDataURL('image/jpeg',.6);}catch(e){return '';}
    }
    function fotoTestigo(nonce){
      const f=foto();if(!f)return;
      Promise.resolve(op.client.rpc('nuvoor_qr_testigo',{p_cuenta:op.cuenta,p_nonce:nonce,p_foto:f})).catch(()=>{});
    }
    async function emite(){
      if(emitiendo||!vivo)return;emitiendo=true;ultIntento=Date.now();
      try{
        const r=await op.client.rpc('nuvoor_qr_emitir',{p_cuenta:op.cuenta,p_sucursal:op.sucursal||'principal'});
        if(!vivo)return;
        if(r.error)throw r.error;
        cur={nonce:r.data.nonce,t:Date.now()};pintaQR(r.data.token);estado.textContent='';colQR.hidden=false;espera=4000;
        if(r.data.testigo===true)iniciaTestigo(true);
      }catch(e){
        if(!vivo)return;
        const apagado=falta(e)||(e&&e.code==='42501');
        if(pad&&apagado){colQR.hidden=true;espera=60000;estado.textContent='';}   /* sin QR activo queda sólo el teclado */
        else estado.textContent=falta(e)?'Falta instalar el SQL 61 en Lab → Base de datos.':(e&&e.code==='42501'?(e.message||'El check-in con QR no está activo.'):'Sin conexión con el servidor; reintentando…');
      }finally{emitiendo=false;}
    }
    async function sonda(){
      if(!cur||!vivo)return;const mia=cur;
      try{
        const r=await op.client.rpc('nuvoor_qr_token_estado',{p_cuenta:op.cuenta,p_nonce:mia.nonce});
        if(!vivo||cur!==mia||r.error||!r.data||!r.data.usado)return;
        fotoTestigo(mia.nonce);registro(r.data.nombre,null,null);
        cur=null;caja.classList.add('viejo');emite();
      }catch(e){}
    }

    /* ----- SQL 66: teclado de número de empleado + PIN + foto ----- */
    const P={fase:'numero',num:'',pin:'',enviando:false,elegir:false,inact:0};
    const padEl=q('.qrPad');
    function padMsg(t,tipo){const m=q('.qrPadMsg');m.textContent=t||'';m.className='qrPadMsg'+(tipo?' '+tipo:'');}
    function pintaPad(){
      q('.qrNumV').textContent=P.num||'—';
      q('.qrPinV').textContent=P.pin?'•'.repeat(P.pin.length):(P.fase==='pin'?'—':'');
      padEl.querySelectorAll('.qrCampo').forEach(c=>c.classList.toggle('act',c.dataset.campo===P.fase));
      q('[data-k="ok"]').textContent=P.fase==='numero'?'Siguiente':'Checar';
      q('.qrTeclas').hidden=P.elegir;q('.qrElegir').hidden=!P.elegir;
    }
    function limpia(){P.fase='numero';P.num='';P.pin='';P.elegir=false;P.inact=0;q('.qrElegir').innerHTML='';pintaPad();}
    function teclea(k){
      if(!pad||P.enviando||P.elegir)return;
      P.inact=Date.now();
      if(/^[0-9]$/.test(k)){
        if(P.fase==='numero'){if(P.num.length<4)P.num+=k;}else if(P.pin.length<12)P.pin+=k;
        padMsg('');
      }else if(k==='borrar'){
        if(P.fase==='pin'){if(P.pin)P.pin=P.pin.slice(0,-1);else P.fase='numero';}else P.num=P.num.slice(0,-1);
        padMsg('');
      }else if(k==='ok'){
        if(P.fase==='numero'){if(!P.num){padMsg('Escribe tu número de empleado.','mal');return;}P.fase='pin';padMsg('');}
        else{if(P.pin.length<4){padMsg('Tu PIN tiene de 4 a 12 números.','mal');return;}enviar(null);return;}
      }
      pintaPad();
    }
    async function enviar(accion){
      const f=foto();
      if(!f){padMsg('Enciende la cámara de esta pantalla para checar con PIN.','mal');iniciaTestigo(false);return;}
      P.enviando=true;padMsg('Registrando…');
      let r;
      try{r=await op.client.rpc('nuvoor_entrada_checar',{p_cuenta:op.cuenta,p_terminal:op.terminal,p_numero:Number(P.num),p_pin:P.pin,p_foto:f,p_accion:accion});}
      catch(e){r={error:{message:'Sin conexión. Revisa el internet e intenta de nuevo.'}};}
      P.enviando=false;if(!vivo)return;
      if(r.error){limpia();padMsg(falta(r.error)?'Falta instalar el SQL 66 en Lab → Base de datos.':(r.error.message||'No se pudo registrar.'),'mal');return;}
      const d=r.data||{};
      if(d.ok){limpia();padMsg('');registro(d.nombre,d.accion,d.instante);return;}
      if(d.codigo==='elegir'&&Array.isArray(d.elegir)){
        P.elegir=true;P.inact=Date.now();
        const el=q('.qrElegir');
        el.innerHTML='<p class="qrElT"></p>'+d.elegir.map(a=>'<button type="button" data-elige="'+esc(a)+'">'+esc(ACCION_TXT[a]||a)+'</button>').join('')+'<button type="button" class="no" data-elige="">Cancelar</button>';
        el.querySelector('.qrElT').textContent='Hola, '+(d.nombre||'')+'. ¿Qué vas a marcar?';
        padMsg('');pintaPad();const b=el.querySelector('button');if(b)b.focus();return;
      }
      limpia();padMsg(d.error||'No se pudo registrar.','mal');
    }
    padEl.addEventListener('click',e=>{
      const k=e.target.closest('[data-k]');if(k){teclea(k.dataset.k);return;}
      const a=e.target.closest('[data-elige]');if(!a||P.enviando)return;
      if(!a.dataset.elige){limpia();padMsg('');return;}
      P.elegir=false;pintaPad();enviar(a.dataset.elige);
    });
    function teclado(e){
      if(!pad||!vivo||q('.qrSalir'))return;
      const t=e.target;if(t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'))return;
      if(/^[0-9]$/.test(e.key)){teclea(e.key);e.preventDefault();}
      else if(e.key==='Backspace'){teclea('borrar');e.preventDefault();}
      else if(e.key==='Enter'){if(t&&t.closest&&t.closest('.qrElegir,.qrX,.qrSalir'))return;teclea('ok');e.preventDefault();}
    }
    document.addEventListener('keydown',teclado);

    /* ----- salir de la pantalla de entrada: PIN de gerencia ----- */
    function pideSalida(){
      if(q('.qrSalir'))return;
      const m=document.createElement('div');m.className='qrSalir';
      m.innerHTML='<div role="dialog" aria-modal="true" aria-labelledby="qrSalT"><h3 id="qrSalT">Salir de la pantalla de entrada</h3><p>Escribe el PIN de alguien de gerencia.</p><input type="password" inputmode="numeric" autocomplete="off" maxlength="12" aria-label="PIN de gerencia"><p class="qrPadMsg" role="status"></p><div class="qrBot"><button type="button" class="pri" data-s="si">Salir</button><button type="button" data-s="no">Cancelar</button></div></div>';
      ov.append(m);const inp=m.querySelector('input'),msg=m.querySelector('.qrPadMsg');inp.focus();
      let ocupado=false;
      const fuera=()=>{marcaKiosco(op.cuenta,false);cierra();if(op.mensaje)try{op.mensaje('Este aparato ya no es pantalla de entrada.');}catch(e){}};
      async function intenta(){
        if(ocupado)return;ocupado=true;msg.textContent='Revisando…';msg.className='qrPadMsg';
        let r;try{r=await op.client.rpc('nuvoor_entrada_salir',{p_cuenta:op.cuenta,p_pin:inp.value});}catch(e){r={error:{message:'Sin conexión. Intenta de nuevo.'}};}
        ocupado=false;
        if(r.error&&(falta(r.error)||r.error.code==='42501')){fuera();return;}   /* sin SQL o sin la sesión del negocio: aquí no hay nada que cuidar */
        if(!r.error&&r.data&&r.data.ok){fuera();return;}
        msg.textContent=(r.error&&r.error.message)||(r.data&&r.data.error)||'PIN de gerencia incorrecto.';msg.className='qrPadMsg mal';inp.value='';inp.focus();
      }
      m.addEventListener('click',e=>{const b=e.target.closest('[data-s]');if(!b)return;if(b.dataset.s==='no')m.remove();else intenta();});
      inp.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();intenta();}else if(e.key==='Escape'){e.stopPropagation();m.remove();}});
    }

    if(pad){padEl.hidden=false;pintaPad();iniciaTestigo(false);padEl.tabIndex=-1;if(kiosco)padEl.focus();}
    cuentaAtras=setInterval(()=>{
      if(!vivo)return;const ahora=Date.now();
      reloj();
      if(pad&&P.inact&&ahora-P.inact>(P.elegir?20000:25000)&&!P.enviando&&(P.num||P.pin||P.elegir)){limpia();padMsg('');}
      if(!cur){if(!emitiendo&&ahora-ultIntento>(ultIntento?espera:0))emite();relleno.style.width='0%';return;}
      const edad=ahora-cur.t;
      relleno.style.width=Math.max(0,100-edad/200)+'%';barra.classList.toggle('poco',edad>15000);
      if(edad>=20000&&!emitiendo)emite();
      if(edad>25000)caja.classList.add('viejo');
      if(ahora-ultSonda>=(testigo&&testigo.video?1000:2000)){ultSonda=ahora;sonda();}
    },200);
    emite();
    EST.h={cierra,kiosco};
    return EST.h;
  }

  /* ================= el dueño: activar, ubicar, home office ================= */
  const cache={};
  function admin(root,op){
    if(!root||!op||!op.client||!op.cuenta)return;
    estilo();
    const caja=document.createElement('section');caja.className='qrAdm';caja.setAttribute('aria-label','Reloj con QR');
    root.prepend(caja);
    let cfg=cache[op.cuenta]||null,fallo='',ocupado=false;
    /* SQL 64: seguridad del reloj */
    const seg={cfg:null,rev:null,fallo:'',abierto:{},fotos:{},verif:null,ocupado:false,cargado:false};
    /* SQL 66: pantalla de entrada y números del personal (sólo donde el panel sabe si este aparato es checador) */
    const ent={lista:null,fallo:'',cargado:false,ocupado:false,usa:op.terminal!==undefined};
    const nota=t=>{if(op.mensaje)try{op.mensaje(t);}catch(e){}};
    async function leer(){
      try{
        const r=await op.client.rpc('nuvoor_qr_config_leer',{p_cuenta:op.cuenta});
        if(r.error){fallo=falta(r.error)?'sql':(r.error.message||'No se pudo leer.');cfg=null;}
        else{cfg=cache[op.cuenta]=r.data;fallo='';}
      }catch(e){fallo='red';}
      pinta();
      if(cfg&&!fallo){leerSeg();if(ent.usa)leerEnt();}
    }
    async function leerEnt(){
      try{const r=await op.client.rpc('nuvoor_entrada_numeros',{p_cuenta:op.cuenta});
        if(r.error)ent.fallo=falta(r.error)?'sql':(r.error.message||'No se pudo leer.');else{ent.lista=r.data||[];ent.fallo='';}}
      catch(e){ent.fallo='red';}
      ent.cargado=true;pinta();
    }
    function entHTML(){
      if(!ent.usa||!ent.cargado)return '';
      const t='<div class="qrSeg qrEnt"><h3>Pantalla de entrada</h3>';
      if(ent.fallo==='sql')return t+'<p>Falta instalar el SQL 66 en Lab → Base de datos para checar con número de empleado y PIN.</p></div>';
      if(ent.fallo)return t+'<p>'+esc(ent.fallo==='red'?'Sin conexión. Intenta de nuevo en un momento.':ent.fallo)+'</p></div>';
      const l=ent.lista||[],dis=ent.ocupado?' disabled':'',sinPin=l.filter(p=>!p.tienePin).length;
      return t+'<p>Una tablet o compu en la entrada con un reloj grande, el QR y un teclado: quien no trae celular marca con su número y su PIN, y la cámara le toma una foto. Nuvoor decide solo si es entrada, comida o salida.</p>'+
        (op.terminal?'<div class="fila"><button type="button" class="pri" data-ent="kiosco"'+dis+'>Dejar este aparato como pantalla de entrada</button></div><p>Se abre sola cada vez que entras en este aparato. Para salir se pide el PIN de alguien de gerencia.</p>'
          :'<p>Primero toca «Usar este aparato como checador» en el aparato de la entrada; después aparece aquí el botón para dejarlo como pantalla de entrada.</p>')+
        (sinPin?'<p class="mot">'+sinPin+(sinPin===1?' persona no tiene PIN':' personas no tienen PIN')+' todavía: sin PIN sólo pueden checar con su celular.</p>':'')+
        '<details><summary>Números del personal ('+l.length+')</summary><div class="casa">'+l.map(p=>'<label><input type="number" min="1" max="9999" data-ent-num="'+esc(p.persona)+'" value="'+esc(p.numero)+'" aria-label="Número de '+esc(p.nombre)+'"'+dis+'> '+esc(p.nombre)+(p.tienePin?'':' <span class="tag">Sin PIN</span>')+'</label>').join('')+'</div></details></div>';
    }
    async function leerSeg(){
      try{
        const [a,b]=await Promise.all([op.client.rpc('nuvoor_seguro_config',{p_cuenta:op.cuenta,p_datos:null}),op.client.rpc('nuvoor_seguro_revisar',{p_cuenta:op.cuenta})]);
        const e=a.error||b.error;
        if(e){seg.fallo=falta(e)?'sql':(e.message||'No se pudo leer.');}
        else{seg.cfg=a.data;seg.rev=b.data;seg.fallo='';}
      }catch(e){seg.fallo='red';}
      seg.cargado=true;pinta();
    }
    async function accionSeg(nombre,args,ok){
      if(seg.ocupado)return false;seg.ocupado=true;pinta();
      try{const r=await op.client.rpc(nombre,Object.assign({p_cuenta:op.cuenta},args));if(r.error)throw r.error;if(ok)nota(ok);seg.ocupado=false;await leerSeg();return r.data||true;}
      catch(e){nota(e.message||'No se pudo guardar.');seg.ocupado=false;pinta();return false;}
    }
    function segHTML(){
      if(!seg.cargado)return '<div class="qrSeg"><h3>Seguridad del reloj</h3><p>Cargando…</p></div>';
      if(seg.fallo==='sql')return '<div class="qrSeg"><h3>Seguridad del reloj</h3><p>Falta instalar el SQL 64 en Lab → Base de datos para revisar checadas dudosas, aprobar celulares y sellar la bitácora.</p></div>';
      if(seg.fallo)return '<div class="qrSeg"><h3>Seguridad del reloj</h3><p>'+esc(seg.fallo==='red'?'Sin conexión. Intenta de nuevo en un momento.':seg.fallo)+'</p></div>';
      const c=seg.cfg||{},rv=seg.rev||{},dis=seg.ocupado?' disabled':'';
      const ch=rv.checadas||[],ce=rv.celulares||[],re=rv.reclamos||[],total=ch.length+ce.length+re.length;
      const opc=(k,t)=>'<div class="fila"><label><input type="checkbox" data-sg-opt="'+k+'"'+(c[k]?' checked':'')+dis+'> '+t+'</label></div>';
      let h='<div class="qrSeg"><h3>Seguridad del reloj</h3><p>Lo dudoso no se rechaza: se guarda y te toca revisarlo. Las checadas no se pueden borrar ni cambiar de hora; sólo anular con motivo.</p>'+
        opc('redLocal','Red del local: si el celular está en el wifi del local, cuenta aunque falle el GPS')+
        opc('celularUnico','Un celular por persona: si alguien checa desde un celular nuevo o de otra persona, queda por revisar')+
        opc('testigo','Foto de testigo: esta pantalla toma una foto a quien escanea (se borra sola a los 90 días)')+
        '<h4>Por revisar'+(total?'<span class="cont">'+total+'</span>':'')+'</h4>';
      if(!total)h+='<p class="vacio">Nada por revisar.</p>';
      for(const x of ch){
        const f=seg.fotos[x.id],ab=seg.abierto[x.id];
        h+='<div class="rv"><b>'+esc(x.nombre)+'</b> · '+esc(ROTULO[x.momento]||(x.tipo==='entrada'?'Entrada':'Salida'))+' · '+esc(fechaCorta(x.instante))+'<br><span class="mot">'+esc(motivos(x.motivos)||'Por revisar')+'</span>'+
          (f?'<div class="fotos">'+(f.selfie?'<figure><img alt="Selfie de la persona" src="'+esc(f.selfie)+'">Selfie</figure>':'')+(f.testigo?'<figure><img alt="Foto de testigo de la pantalla" src="'+esc(f.testigo)+'">Testigo</figure>':'')+(!f.selfie&&!f.testigo?'<span>Sin fotos.</span>':'')+'</div>':'')+
          '<div class="acc">'+((x.foto||x.testigo)&&!f?'<button type="button" data-sg="fotos" data-id="'+esc(x.id)+'"'+dis+'>Ver fotos</button>':'')+
          '<button type="button" class="pri" data-sg="aprobar" data-id="'+esc(x.id)+'"'+dis+'>Sí fue esa persona</button>'+
          (ab?'<input data-sg-motivo="'+esc(x.id)+'" maxlength="300" placeholder="Motivo para anular (obligatorio)" aria-label="Motivo para anular"><button type="button" data-sg="anular" data-id="'+esc(x.id)+'"'+dis+'>Anular checada</button>'
            :'<button type="button" data-sg="anular1" data-id="'+esc(x.id)+'"'+dis+'>Anular…</button>')+'</div></div>';
      }
      for(const k of ce)h+='<div class="rv"><b>'+esc(k.nombre)+'</b> · '+esc(k.motivo==='celular_ajeno'?'Usó el celular de otra persona':'Celular nuevo')+' · '+esc(fechaCorta(k.creado))+
        '<div class="acc"><button type="button" class="pri" data-sg="celOk" data-id="'+esc(k.id)+'"'+dis+'>Aprobar celular</button><button type="button" data-sg="celNo" data-id="'+esc(k.id)+'"'+dis+'>Rechazar</button></div></div>';
      for(const a of re)h+='<div class="rv"><b>'+esc(a.nombre)+'</b> dice que su semana del '+esc(nomDia(a.semana))+' no cuadra: «'+esc(a.nota||'')+'»'+
        '<div class="acc"><button type="button" data-sg="reclamo" data-id="'+esc(a.id)+'"'+dis+'>Ya lo atendí</button></div></div>';
      h+='<h4>Bitácora sellada</h4><p>Cada checada, anulación y revisión queda encadenada con un sello. Si alguien cambia o borra un renglón, la verificación lo detecta.</p>'+
        '<div class="fila"><button type="button" data-sg="verificar"'+dis+'>Verificar la bitácora</button><button type="button" data-sg="csv"'+dis+'>Descargar bitácora (CSV)</button></div>';
      const v=seg.verif;
      if(v)h+=v.ok?'<p>✔ La bitácora está completa: '+esc(v.total)+' renglones.'+(v.ultimoSello?' Último sello: <span class="sello">'+esc(String(v.ultimoSello).slice(0,16))+'…</span>':'')+'</p>'
        :'<p class="mot">La bitácora no cuadra desde el renglón '+esc(v.rotaEn)+' ('+esc(fechaCorta(v.instante))+'). Alguien la cambió por fuera de Nuvoor: avísale a soporte.</p>';
      return h+'</div>';
    }
    async function bajaCSV(){
      const filas=[];let antes=null;
      for(let i=0;i<20;i++){
        const r=await op.client.rpc('nuvoor_seguro_bitacora',{p_cuenta:op.cuenta,p_antes:antes,p_limite:1000});
        if(r.error)throw r.error;const d=r.data||[];if(!d.length)break;filas.push(...d);antes=d[d.length-1].n;if(d.length<1000)break;
      }
      const cel=v=>'"'+String(v==null?'':v).replace(/"/g,'""')+'"';
      const EV={alta:'Checada',anulada:'Anulada',revisada:'Revisada',restaurada:'Restaurada'};
      const csv=[['Renglón','Evento','Registrado','Persona','Qué marcó','Hora de la checada','Cómo','Revisión','Nota','Sello'].map(cel).join(',')]
        .concat(filas.slice().reverse().map(b=>[b.n,EV[b.evento]||b.evento,fechaCorta(b.instante),b.nombre,ROTULO[b.momento]||b.tipo,fechaCorta(b.hora),b.origen,b.revision,b.nota,b.sello].map(cel).join(','))).join('\r\n');
      const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));
      a.download='bitacora-asistencias-'+new Date().toISOString().slice(0,10)+'.csv';document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},1000);
      return filas.length;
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
        (gente.length?'<details><summary>Trabajan desde casa (no tienen que escanear)</summary><div class="casa">'+gente.map(p=>'<label><input type="checkbox" data-qr-casa="'+esc(p.id)+'"'+(casa.has(p.id)?' checked':'')+'> '+esc(p.nombre||'Perfil')+'</label>').join('')+'</div></details>':'')+
        entHTML()+segHTML();
      const mot=Object.keys(seg.abierto).find(k=>seg.abierto[k]==='foco');if(mot){seg.abierto[mot]=true;const i=caja.querySelector('[data-sg-motivo="'+mot+'"]');if(i)i.focus();}
    }
    caja.addEventListener('click',async e=>{
      const sb=e.target.closest('[data-sg]');
      if(sb&&!seg.ocupado){
        const a=sb.dataset.sg,id=sb.dataset.id;
        if(a==='fotos'){
          try{const r=await op.client.rpc('nuvoor_seguro_fotos',{p_cuenta:op.cuenta,p_checada:id});if(r.error)throw r.error;seg.fotos[id]=r.data||{};pinta();}
          catch(err){nota(err.message||'No se pudieron abrir las fotos.');}
        }
        else if(a==='aprobar')accionSeg('nuvoor_seguro_resolver',{p_checada:id,p_accion:'aprobar',p_motivo:null},'Checada aprobada.');
        else if(a==='anular1'){seg.abierto[id]='foco';pinta();}
        else if(a==='anular'){
          const i=caja.querySelector('[data-sg-motivo="'+id+'"]'),m=(i&&i.value||'').trim();
          if(m.length<3){nota('Escribe por qué la anulas.');if(i)i.focus();return;}
          if(await accionSeg('nuvoor_seguro_resolver',{p_checada:id,p_accion:'anular',p_motivo:m},'Checada anulada.'))delete seg.abierto[id];
        }
        else if(a==='celOk')accionSeg('nuvoor_seguro_celular',{p_id:id,p_accion:'aprobar'},'Celular aprobado. El anterior de esa persona ya no sirve para checar.');
        else if(a==='celNo')accionSeg('nuvoor_seguro_celular',{p_id:id,p_accion:'rechazar'},'Celular rechazado.');
        else if(a==='reclamo')accionSeg('nuvoor_seguro_reclamo_atendido',{p_id:id},'Listo.');
        else if(a==='verificar'){
          seg.ocupado=true;pinta();
          try{const r=await op.client.rpc('nuvoor_seguro_verificar',{p_cuenta:op.cuenta});if(r.error)throw r.error;seg.verif=r.data;}
          catch(err){nota(err.message||'No se pudo verificar.');}
          seg.ocupado=false;pinta();
        }
        else if(a==='csv'){
          seg.ocupado=true;pinta();
          try{const n=await bajaCSV();nota(n?'Bitácora descargada ('+n+' renglones).':'La bitácora todavía está vacía.');}
          catch(err){nota(err.message||'No se pudo descargar.');}
          seg.ocupado=false;pinta();
        }
        return;
      }
      const eb=e.target.closest('[data-ent]');
      if(eb&&eb.dataset.ent==='kiosco'&&op.terminal){
        marcaKiosco(op.cuenta,true);
        const h=await estacion(Object.assign({},op,{kiosco:true}));
        if(!h||!h.kiosco){marcaKiosco(op.cuenta,false);nota('No se pudo abrir la pantalla de entrada.');}
        return;
      }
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
      if(t.dataset.entNum){
        const n=Math.round(Number(t.value));if(ent.ocupado)return;ent.ocupado=true;
        try{const r=await op.client.rpc('nuvoor_entrada_cambiar_numero',{p_cuenta:op.cuenta,p_persona:t.dataset.entNum,p_numero:n});if(r.error)throw r.error;
          nota(r.data&&r.data.ok?'Número guardado.':((r.data&&r.data.error)||'No se pudo guardar.'));}
        catch(err){nota(err.message||'No se pudo guardar.');}
        ent.ocupado=false;await leerEnt();return;
      }
      if(t.dataset.sgOpt){const k=t.dataset.sgOpt,v=t.checked;
        await accionSeg('nuvoor_seguro_config',{p_datos:{[k]:v}},'Guardado.');return;}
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

  /* Para la pantalla de bloqueo compartida (pin-unico.js): abre el lector ya con lo que la persona escogió. */
  async function escanear(op,accion){await guardia(op);const g=G;if(!g||!g.estado||!g.estado.activo||g.estado.sinSesion||g.estado.dueno)return false;if(g.cierra)g.cierra();abreEscaner(g,false,null,accion);return true;}
  const api={guardia,estacion,admin,refresca,miSemana,escanear,libBase:null,_cierra:quitaGuardia};
  window.NuvoorCheckin=api;
})();
