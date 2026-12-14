/* Ajustes del negocio · Bento Grid (diseño 2026).
   Sólo cambia CÓMO SE VEN los azulejos de Ajustes. Cada azulejo sigue llevando data-seclz="set|id",
   así que abrir una tarjeta, volver, abrePorAncla() y los render de siempre funcionan igual.
   Los datos en vivo (facturación, timbres, plan) se piden aparte y, si algo falla o falta,
   el azulejo muestra lo que sí se sabe en el aparato; nunca bloquea la pantalla. */
(()=>{'use strict';
 if(window.NuvoorAjustesBento)return;
 const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const G=n=>{try{return (0,eval)(n)}catch(e){return undefined}};          /* lee un global declarado con let/const */
 const ICO={
  sat:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/><path d="M8.5 15l2.2 2.2L15.5 12.5"/>',
  precio:'<path d="M12 2v20"/><path d="M17 6.5c0-1.9-2.2-3-5-3s-5 1.1-5 3 2.2 2.8 5 3.3 5 1.4 5 3.4-2.2 3.3-5 3.3-5-1.4-5-3.3"/>',
  folios:'<path d="M4 4h16v16H4z"/><path d="M8 9h8M8 13h8M8 17h4"/>',
  empresa:'<path d="M3 21V7l9-4 9 4v14"/><path d="M9 21v-6h6v6"/><path d="M7 11h.01M17 11h.01"/>',
  claves:'<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15.5" r="1.3"/>',
  tema:'<circle cx="12" cy="12" r="4.2"/><path d="M12 2v2.4M12 19.6V22M2 12h2.4M19.6 12H22M5 5l1.7 1.7M17.3 17.3 19 19M19 5l-1.7 1.7M6.7 17.3 5 19"/>',
  plan:'<path d="M12 3l2.6 5.4 5.9.8-4.3 4.2 1 5.9L12 16.4 6.8 19.3l1-5.9L3.5 9.2l5.9-.8Z"/>',
  altas:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M16 11h6"/>',
  pliegos:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/>',
  flecha:'<path d="M5 12h14M13 6l6 6-6 6"/>'
 };
 const svg=d=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+d+'</svg>';
 const CSS=`
#lz_set.bntHost{display:block!important;padding:0!important;gap:0!important;grid-template-columns:none!important}
#lz_set.bntHost[hidden]{display:none!important}
.bntw{--b-bg:#f8fafc;--b-card:#ffffff;--b-tx:#0f172a;--b-sub:#475569;--b-mute:#64748b;--b-line:#e2e8f0;--b-ac:#2563eb;--b-acs:#eff6ff;--b-ok:#10b981;--b-okd:#047857;--b-okbg:#ecfdf5;--b-warn:#b45309;--b-warnbg:#fffbeb;--b-bad:#b91c1c;--b-badbg:#fef2f2;
 container:bnt/inline-size;color:var(--b-tx);font:14px/1.45 Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;margin-top:4px}
:root[data-theme="dark"] .bntw{--b-bg:#0b1220;--b-card:#111a2e;--b-tx:#e2e8f0;--b-sub:#b6c2d4;--b-mute:#8fa0b8;--b-line:#243049;--b-ac:#79cce0;--b-acs:#12233b;--b-ok:#34d399;--b-okd:#6ee7b7;--b-okbg:#0f2a24;--b-warn:#fbbf24;--b-warnbg:#2b2108;--b-bad:#fca5a5;--b-badbg:#2f1214}
.bntw *{box-sizing:border-box}
.bntOculta,html body #tab-set #ajustesMenu .ajusteGrupo.bntOculta,html body #tab-set #ajustesMenu .ajusteTarjeta.bntOculta{display:none!important}
.bntFlash{outline:3px solid var(--accent,#2563eb);outline-offset:3px;transition:outline-color .4s}
.bntPlanX{margin:16px 0;padding:18px;border:1px solid var(--b-line);border-radius:14px;background:var(--b-card)}
.bntPlanX h3{margin:0 0 12px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--b-mute)}
.bntPlanG{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:18px}
.bntPlanG span{display:block;font-size:12px;font-weight:650;color:var(--b-mute);text-transform:uppercase;letter-spacing:.04em}
.bntPlanG b{display:block;font-size:30px;font-weight:800;line-height:1.15;margin-top:2px}
.bntPlanG b small{font-size:14px;font-weight:600;color:var(--b-sub)}
.bntPlanG p{margin:6px 0 0;font-size:12.5px;color:var(--b-sub)}
.bntBar{height:8px;border-radius:99px;background:var(--b-line);overflow:hidden;margin-top:8px}.bntBar i{display:block;height:100%;background:var(--b-ok);border-radius:99px}
.bntw svg{width:20px;height:20px;flex:none}
.bntBloque{margin:0 0 40px}
.bntBloque>h3{margin:0 0 4px;font-size:12px;font-weight:750;letter-spacing:.08em;text-transform:uppercase;color:var(--b-mute)}
.bntBloque>p{margin:0 0 18px;font-size:13px;color:var(--b-sub)}
.bntGrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:20px}
.bnt{position:relative;display:flex;flex-direction:column;gap:14px;min-width:0;text-align:left;cursor:pointer;color:inherit;font:inherit;
 background:var(--b-card);border:1px solid var(--b-line);border-radius:14px;padding:22px;
 transition:transform .18s ease,box-shadow .18s ease,border-color .18s ease}
.bnt:hover,.bnt:focus-visible{transform:translateY(-2px);box-shadow:0 10px 24px -12px rgba(15,23,42,.28);border-color:#cbd5e1;outline:none}
.bnt:focus-visible{border-color:var(--b-ac);box-shadow:0 0 0 3px rgba(37,99,235,.25)}
.bnt.ancho{grid-column:span 2;grid-row:span 2;justify-content:space-between;gap:20px;background:linear-gradient(135deg,var(--b-card) 0%,var(--b-acs) 100%)}
.bntCab{display:flex;align-items:center;gap:10px}
.bnt{--c:var(--b-ac)}
.bntIco{display:grid;place-items:center;width:36px;height:36px;border-radius:10px;background:color-mix(in srgb,var(--c) 15%,transparent);color:var(--c);flex:none}
.bnt.ancho .bntIco{background:var(--c);color:#fff}
.bntT{font-weight:750;font-size:15px;letter-spacing:-.01em;line-height:1.2;min-width:0;flex:1}
.bntT small{display:block;font-weight:500;font-size:12px;color:var(--b-mute);margin-top:2px}
.bntIr{margin-left:auto;color:var(--b-mute);width:18px;height:18px;opacity:.7}
.bnt:hover .bntIr{opacity:1;color:var(--b-ac)}
.bntFilas{display:flex;flex-wrap:wrap;gap:8px 10px;align-items:center}
.bntDatos{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:16px}
.bntDato{min-width:0}
.bntDato span{display:block;font-size:11px;font-weight:650;letter-spacing:.04em;text-transform:uppercase;color:var(--b-mute)}
.bntDato b{display:block;font-size:15px;font-weight:750;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bntPill{display:inline-flex;align-items:center;gap:6px;border-radius:999px;padding:3px 10px;font-size:12px;font-weight:700;white-space:nowrap;background:var(--b-acs);color:var(--b-ac)}
.bntPill.ok{background:var(--b-okbg);color:var(--b-okd)}
.bntPill.ok:before{content:"";width:7px;height:7px;border-radius:50%;background:var(--b-ok)}
.bntPill.warn{background:var(--b-warnbg);color:var(--b-warn)}
.bntPill.warn:before{content:"";width:7px;height:7px;border-radius:50%;background:#f59e0b}
.bntPill.bad{background:var(--b-badbg);color:var(--b-bad)}
.bntPill.gris{background:var(--b-bg);color:var(--b-sub);border:1px solid var(--b-line)}
.bntMini{font-size:12px;color:var(--b-sub);margin:0}
.bntFolio{display:flex;justify-content:space-between;gap:8px;font-size:13px;border-top:1px dashed var(--b-line);padding-top:6px}
.bntFolio:first-of-type{border-top:0;padding-top:0}
.bntFolio span{color:var(--b-sub)}
.bntFolio code{font:600 12px/1.4 "IBM Plex Mono",ui-monospace,Consolas,monospace;color:var(--b-tx)}
.bntEnc{display:flex;gap:10px;align-items:center;border:1px solid var(--b-line);border-radius:10px;background:var(--b-bg);padding:8px 10px;min-width:0}
.bntEnc img{width:40px;height:40px;object-fit:contain;border-radius:8px;background:#fff;border:1px solid var(--b-line);flex:none}
.bntEnc i{display:grid;place-items:center;width:40px;height:40px;border-radius:8px;background:var(--b-acs);color:var(--b-ac);font-style:normal;font-weight:800;flex:none}
.bntEnc div{min-width:0}
.bntEnc b{display:block;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bntEnc small{display:block;font-size:11.5px;color:var(--b-mute);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bntSw{display:inline-flex;border:1px solid var(--b-line);border-radius:999px;padding:3px;background:var(--b-bg);gap:2px}
.bntSw button{border:0;background:transparent;color:var(--b-sub);font:700 12px/1 inherit;padding:7px 12px;border-radius:999px;cursor:pointer}
.bntSw button[aria-pressed="true"]{background:var(--b-ac);color:#fff}
.bntSw button:focus-visible{outline:2px solid var(--b-ac);outline-offset:1px}
.bntAcento{width:22px;height:22px;border-radius:50%;border:2px solid var(--b-card);box-shadow:0 0 0 1px var(--b-line);flex:none}
.bntLink{align-self:flex-start;border:0;background:none;padding:0;color:var(--b-ac);font:700 12.5px/1.2 inherit;cursor:pointer;text-decoration:underline;text-underline-offset:2px}
.bntNum{position:absolute;top:20px;right:48px;min-width:20px;height:20px;border-radius:10px;padding:0 6px;background:var(--b-warn);color:#fff;font:700 11px/20px inherit;text-align:center}
@container bnt (max-width:760px){.bntGrid{grid-template-columns:repeat(2,minmax(0,1fr))}.bnt.ancho{grid-row:auto}}
@container bnt (max-width:480px){.bntGrid{grid-template-columns:minmax(0,1fr)}.bnt.ancho{grid-column:auto;grid-row:auto}}
@media (prefers-reduced-motion:reduce){.bnt{transition:none}.bnt:hover{transform:none}}
`;
 const st=document.createElement('style');st.id='bntCss';st.textContent=CSS;document.head.appendChild(st);

 /* ---------- datos en vivo (sin bloquear nada) ---------- */
 const VIVO={ficha:null,timbres:null,t:0,pidiendo:false};
 async function carga(){
  if(VIVO.pidiendo||Date.now()-VIVO.t<45000)return;
  const SB=G('SB'),C=G('CUENTA');if(!SB||!C||!C.id)return;
  VIVO.pidiendo=true;VIVO.t=Date.now();
  let cambio=false;
  try{const r=await SB.rpc('fiscal_emisor_ficha',{p_cuenta:C.id});if(!r.error&&r.data){VIVO.ficha=r.data;cambio=true}}catch(e){}
  try{let r=await SB.rpc('timbres_estado',{p_cuenta:C.id});if(r.error||!r.data)r=await SB.rpc('mis_timbres');if(!r.error&&r.data&&typeof r.data==='object'){VIVO.timbres=r.data;cambio=true}}catch(e){}
  VIVO.pidiendo=false;
  if(cambio&&typeof window.pintaLanzadorSec==='function'){const w=document.getElementById('lz_set');if(w&&!w.hidden)window.pintaLanzadorSec('set')}
 }
 const fecha=d=>{try{return new Date(d).toLocaleDateString('es-MX',{day:'numeric',month:'short',year:'numeric'})}catch(e){return ''}};
 const dias=d=>Math.ceil((new Date(d)-new Date())/86400000);
 const rolAdmin=()=>{try{return typeof rolActual!=='function'||rolActual()==='admin'}catch(e){return true}};

 /* ---------- cada azulejo ---------- */
 const COL={pliegos:'#0F766E',timbrado:'#8B5CF6',precio:'#0680AB',folios:'#B26A00',empresa:'#64748B',claves:'#D6127F',tema:'#14B8A6',plan:'#D2541F'};
 const cab=(ico,t,sub)=>'<div class="bntCab"><span class="bntIco">'+svg(ICO[ico])+'</span><span class="bntT">'+esc(t)+(sub?'<small>'+esc(sub)+'</small>':'')+'</span><span class="bntIr">'+svg(ICO.flecha)+'</span></div>';
 const dato=(k,v)=>'<div class="bntDato"><span>'+esc(k)+'</span><b>'+esc(v)+'</b></div>';
 const pill=(t,c)=>'<span class="bntPill'+(c?' '+c:'')+'">'+esc(t)+'</span>';

 function tFactura(){
  const f=VIVO.ficha,P=G('P')||{},E=P.empresa||{};
  const on=!!(f&&f.conectado),rfc=(f&&f.rfc)||E.rfc||'';
  let venc='—',vp='';
  if(f&&f.csd_vigencia_hasta){const n=dias(f.csd_vigencia_hasta);venc=fecha(f.csd_vigencia_hasta);if(n<0)vp=pill('Sello vencido','bad');else if(n<=30)vp=pill('Vence en '+n+' días','warn')}
  const T=VIVO.timbres,rest=T&&Number.isFinite(+T.restantes)&&+T.incluye>0?String(T.restantes)+' de '+T.incluye:'—';
  return '<div class="bnt ancho" role="button" tabindex="0" data-seclz="set|timbrado" data-bnt="timbrado" style="--c:'+(COL['timbrado'])+'">'+cab('sat','Facturación Electrónica y SAT','CFDI 4.0 · datos fiscales y sellos')+
   '<div class="bntFilas">'+(on?pill('Facturación activa','ok'):pill('Sin conectar','warn'))+vp+'</div>'+
   '<div class="bntDatos">'+dato('RFC vinculado',rfc||'Sin capturar')+dato('Vence tu sello (CSD)',venc)+dato('Timbres restantes',rest)+'</div>'+
   '<p class="bntMini">'+(on?'Tus datos fiscales, sellos, folios y aviso de privacidad están en un solo lugar.':'Captura tus datos, sube tus sellos y acepta el aviso: en minutos facturas desde aquí.')+'</p></div>';
 }
 function tPrecio(){
  const P=G('P')||{};const ivaOn=P.ivaOn!==false,red=Number(P.redondeo)||0;
  const util=(P.origen==='utilidad'||P.origen==null)?(Number(P.margen)||0)+'% de utilidad':'Utilidad por costo';
  return '<div class="bnt" role="button" tabindex="0" data-seclz="set|precio" data-bnt="precio" style="--c:'+(COL['precio'])+'">'+cab('precio','Parámetros de precio','utilidad, IVA y redondeo')+
   '<div class="bntFilas">'+pill(util)+pill(ivaOn?'IVA '+(Number(P.iva)||0)+'%':'IVA apagado',ivaOn?'':'gris')+pill(red>0?'Redondeo a $'+red:'Sin redondeo','gris')+'</div></div>';
 }
 function tFolios(){
  let filas='';
  try{
   const sig=t=>{const c=foliosCfg();const n=Math.max(Number((c.desde||{})[t])||1,ultimoFolio(t)+1);return armaFolio(t,n)};
   filas=[['Cotizaciones','cot'],['Órdenes','op'],['Ventas','mos']].map(([n,t])=>{let v='—';try{v=sig(t)}catch(e){}return '<div class="bntFolio"><span>'+n+'</span><code>'+esc(v)+'</code></div>'}).join('');
  }catch(e){filas='<p class="bntMini">Elige las letras de tus documentos.</p>'}
  return '<div class="bnt" role="button" tabindex="0" data-seclz="set|folios" data-bnt="folios" style="--c:'+(COL['folios'])+'">'+cab('folios','Folios internos','el siguiente de cada uno')+'<div>'+filas+'</div>'+
   '<p class="bntMini">Aparte del folio fiscal de tus facturas.</p></div>';
 }
 function tEmpresa(){
  const P=G('P')||{},E=P.empresa||{};let logo='';try{logo=typeof logoSrc==='function'?logoSrc():E.logo||''}catch(e){}
  const dir=[E.calle,E.numExt,E.colonia,E.municipio].filter(Boolean).join(' ');
  const nom=E.nombre||'Tu negocio',ini=esc((nom.trim()[0]||'N').toUpperCase());
  return '<div class="bnt" role="button" tabindex="0" data-seclz="set|empresa" data-bnt="empresa" style="--c:'+(COL['empresa'])+'">'+cab('empresa','Identidad de empresa','lo que sale impreso')+
   '<div class="bntEnc">'+(logo?'<img src="'+esc(logo)+'" alt="Logo de '+esc(nom)+'">':'<i>'+ini+'</i>')+'<div><b>'+esc(nom)+'</b><small>'+esc([E.tel,E.mail].filter(Boolean).join(' · ')||'Sin teléfono ni correo')+'</small><small>'+esc(dir||'Sin dirección')+'</small></div></div>'+
   '<p class="bntMini">Así se ve el encabezado de tus cotizaciones.</p></div>';
 }
 function tClaves(sinClave,conAltas){
  let pins=0,min=0;try{pins=(G('equipo')||[]).filter(u=>u.activo!==false&&String(u.pin||'').trim()).length}catch(e){}
  try{min=typeof minutosBloqueo==='function'?minutosBloqueo():0}catch(e){}
  const per=[...document.querySelectorAll('[data-tab]')].some(b=>/^\s*Personal\b/i.test(b.textContent||''));
  return '<div class="bnt" role="button" tabindex="0" data-seclz="set|claves" data-bnt="claves" style="--c:'+(COL['claves'])+'">'+cab('claves','Claves, PIN y bloqueo','el PIN para checar y entrar')+
   (sinClave?'<span class="bntNum" title="Personas sin clave">'+esc(sinClave)+'</span>':'')+
   '<div class="bntFilas">'+pill(pins+(pins===1?' PIN activo':' PINs activos'),pins?'':'gris')+pill(min>0?'Bloqueo a los '+min+' min':'Sin bloqueo automático',min>0?'':'gris')+'</div>'+
   (per?'<button type="button" class="bntLink" data-bnt="personal">Altas y permisos en Personal →</button>':conAltas?'<button type="button" class="bntLink" data-seclz="set|altas">Quién entra a la cuenta →</button>':'')+'</div>';
 }
 function tPliegos(){
  const on=!!(G('P')||{}).pliegoSilueta;
  return '<div class="bnt" role="button" tabindex="0" data-seclz="set|pliegos" data-bnt="pliegos" style="--c:'+(COL['pliegos'])+'">'+cab('pliegos','Armado por pliegos','acomoda tus diseños en el rollo')+
   '<div class="bntFilas"><button type="button" class="pliTog" data-pli-sw role="switch" aria-checked="'+on+'"><i aria-hidden="true"></i><span>'+(on?'Prendido':'Apagado')+'</span></button></div></div>';
 }
 function tTema(){
  const T=G('TEMA')||{},M=G('TEMAS')||{};const oscuro=(M[T.preset]||{}).modo==='dark';
  let ac='';try{ac=getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()}catch(e){}
  return '<div class="bnt" role="button" tabindex="0" data-seclz="set|tema" data-bnt="tema" style="--c:'+(COL['tema'])+'">'+cab('tema','Apariencia y marca','paletas, vidrio y esquinas')+
   '<div class="bntFilas"><div class="bntSw" role="group" aria-label="Modo de color">'+
   '<button type="button" data-bnt="modo" data-modo="papel" aria-pressed="'+(!oscuro)+'">Claro</button>'+
   '<button type="button" data-bnt="modo" data-modo="tecno" aria-pressed="'+oscuro+'">Oscuro</button></div>'+
   (ac?'<span class="bntAcento" style="background:'+esc(ac)+'" title="Color de acento"></span>':'')+'</div></div>';
 }
 function tPlan(){
  const C=G('CUENTA')||{},PL=G('PLANES_NUVOOR')||{};
  const k=String(C.plan||'prueba');
  const nom={pro:'Pro Multisucursal',maker:'Maker',basico:'Maker',prueba:'Prueba gratis',ninguno:'Sin plan'}[k]||((PL[k]&&PL[k].nombre)||k);
  const T=VIVO.timbres,rest=T&&Number.isFinite(+T.restantes)&&+T.incluye>0?String(T.restantes):'—';
  const ia=C.creditos_ia!=null?C.creditos_ia:(C.ia_creditos!=null?C.ia_creditos:null);
  const vence=C.vence?fecha(C.vence):'';
  return '<div class="bnt" role="button" tabindex="0" data-bnt="plan" style="--c:'+(COL['plan'])+'">'+cab('plan','Mi plan y créditos',vence?'vigente hasta '+vence:'')+
   '<div class="bntFilas">'+pill('Plan '+nom)+'</div>'+
   '<div class="bntDatos">'+dato('Timbres CFDI del mes',rest)+dato('Créditos de IA',ia!=null?String(ia):'Próximamente')+'</div></div>';
 }

 /* Devuelve true si pintó. Respeta visible()/soloAdmin de cada azulejo, igual que el lanzador de siempre. */
 function pinta(w,cfg){
  const ok=t=>{if(t.visible){try{return !!t.visible()}catch(e){return true}}if(!t.soloAdmin)return true;return rolAdmin()};
  const hay={};cfg.tarjetas.filter(ok).forEach(t=>{hay[t.id]=t});
  let sinClave=0;try{sinClave=hay.claves&&hay.claves.cuenta?+hay.claves.cuenta()||0:0}catch(e){}
  const A=[hay.timbrado&&tFactura(),hay.precio&&tPrecio(),hay.folios&&tFolios(),hay.pliegos&&tPliegos()].filter(Boolean).join('');
  const B=[hay.empresa&&tEmpresa(),hay.claves&&tClaves(sinClave,!!hay.altas),hay.tema&&tTema(),tPlan()].filter(Boolean).join('');
  w.classList.add('bntHost');
  w.innerHTML='<div class="bntw">'+
   (A?'<section class="bntBloque"><h3>Operación y finanzas</h3><p>Lo que cobras, cómo facturas y cómo se numera.</p><div class="bntGrid">'+A+'</div></section>':'')+
   '<section class="bntBloque"><h3>Empresa, seguridad y cuenta</h3><p>Tu negocio, quién entra y tu suscripción.</p><div class="bntGrid">'+B+'</div></section></div>';
  carga();
  return true;
 }

/* ---------- «Mi plan»: bloque de timbres y créditos dentro de la ventana ---------- */
 function planExtra(refresca){
  const caja=document.getElementById('suscResumen');if(!caja)return;
  let b=document.getElementById('bntPlanExtra');
  if(!b){b=document.createElement('section');b.id='bntPlanExtra';b.className='bntw bntPlanX';caja.insertAdjacentElement('afterend',b)}
  const T=VIVO.timbres,inc=T&&+T.incluye>0?+T.incluye:0,rest=T&&Number.isFinite(+T.restantes)?+T.restantes:null,usados=inc&&rest!=null?inc-rest:0;
  const C=G('CUENTA')||{},ia=C.creditos_ia!=null?C.creditos_ia:(C.ia_creditos!=null?C.ia_creditos:null);
  const pct=inc?Math.max(0,Math.min(100,Math.round(rest/inc*100))):0;
  b.innerHTML='<h3>Tus timbres y créditos</h3><div class="bntPlanG"><div><span>Timbres CFDI de este mes</span><b>'+(inc?rest+' <small>de '+inc+'</small>':'—')+'</b>'+
   (inc?'<div class="bntBar"><i style="width:'+pct+'%"></i></div><p>'+usados+' usados · se renuevan cada mes</p>':'<p>Se muestran cuando tu plan trae timbres incluidos.</p>')+'</div>'+
   '<div><span>Créditos de IA</span><b>'+(ia!=null?esc(ia):'Próximamente')+'</b><p>Para Pre-Prensa y Photo IA.</p></div></div>';
  if(refresca!==false){VIVO.t=0;carga().then(()=>{if(document.getElementById('bntPlanExtra')&&VIVO.timbres)planExtra(false)})}
 }
 document.addEventListener('click',e=>{if(e.target.closest&&e.target.closest('#btnPlanes,[data-bnt="plan"]'))setTimeout(()=>planExtra(),80)},true);

 /* ---------- acciones propias (no abren tarjeta) ---------- */
 document.addEventListener('click',e=>{
  const w=e.target.closest&&e.target.closest('.bntw');if(!w)return;
  const modo=e.target.closest('[data-bnt="modo"]');
  if(modo){
   e.stopPropagation();
   try{TEMA.preset=modo.dataset.modo;TEMA.acento='';guardaTema();aplicaTema();if(typeof renderTema==='function')renderTema()}catch(err){}
   if(typeof window.pintaLanzadorSec==='function')window.pintaLanzadorSec('set');return;
  }
  const per=e.target.closest('[data-bnt="personal"]');
  if(per){e.stopPropagation();const b=[...document.querySelectorAll('[data-tab]')].find(x=>/^\s*Personal\b/i.test(x.textContent||''));if(b)b.click();return}
  const plan=e.target.closest('[data-bnt="plan"]');
  if(plan){e.stopPropagation();const b=document.getElementById('btnPlanes');if(b)b.click()}
 },true);
 document.addEventListener('keydown',e=>{
  if((e.key==='Enter'||e.key===' ')&&e.target.matches&&e.target.matches('.bnt[role="button"]')){e.preventDefault();e.target.click()}
 });


 /* ---------- Restaurant y Store: los MISMOS azulejos, con los datos que cada página entrega ----------
    La página define window.NuvoorAjustesDatos() y llama NuvoorAjustesBento.montarPlano(). Aquí sólo se dibuja:
    cada azulejo abre la tarjeta que ya existía (ids o selectores que da la página). Nada se quita. */
 const PLANO={host:null,ficha:null,timbres:null,t:0,cuenta:null,timer:0};
 async function cargaPlano(D){
  const c=D&&D.ctx;if(!c||!c.cliente||!c.cuenta)return;
  if(PLANO.cuenta===c.cuenta&&Date.now()-PLANO.t<45000)return;
  PLANO.cuenta=c.cuenta;PLANO.t=Date.now();let cambio=false;
  try{const r=await c.cliente.rpc('fiscal_emisor_ficha',{p_cuenta:c.cuenta});if(!r.error&&r.data){PLANO.ficha=r.data;cambio=true}}catch(e){}
  try{let r=await c.cliente.rpc('timbres_estado',{p_cuenta:c.cuenta});if(r.error||!r.data)r=await c.cliente.rpc('mis_timbres');if(!r.error&&r.data&&typeof r.data==='object'){PLANO.timbres=r.data;cambio=true}}catch(e){}
  if(cambio)pintaPlano();
 }
 function pintaPlano(){
  const h=PLANO.host;if(!h||!h.isConnected)return;
  let D=null;try{D=typeof window.NuvoorAjustesDatos==='function'?window.NuvoorAjustesDatos():null}catch(e){}
  if(!D)return;
  const ab=(k)=>D.abre&&D.abre[k]?'data-bnt-abre="'+k+'"':'';
  const f=PLANO.ficha,N=D.negocio||{},T=PLANO.timbres;
  const rest=T&&Number.isFinite(+T.restantes)&&+T.incluye>0?String(T.restantes)+' de '+T.incluye:'—';
  const A=[],B=[];
  if(D.abre&&D.abre.factura){
   const on=!!(f&&f.conectado);let venc='—',vp='';
   if(f&&f.csd_vigencia_hasta){const n=dias(f.csd_vigencia_hasta);venc=fecha(f.csd_vigencia_hasta);if(n<0)vp=pill('Sello vencido','bad');else if(n<=30)vp=pill('Vence en '+n+' días','warn')}
   A.push('<div class="bnt ancho" role="button" tabindex="0" '+ab('factura')+' style="--c:'+COL.timbrado+'">'+cab('sat','Facturación Electrónica y SAT','CFDI 4.0 · datos fiscales y sellos')+
    '<div class="bntFilas">'+(on?pill('Facturación activa','ok'):pill('Sin conectar','warn'))+vp+'</div>'+
    '<div class="bntDatos">'+dato('RFC vinculado',(f&&f.rfc)||'Sin capturar')+dato('Vence tu sello (CSD)',venc)+dato('Timbres restantes',rest)+'</div>'+
    '<p class="bntMini">'+(on?'Tus datos fiscales, sellos y aviso de privacidad están en un solo lugar.':'Captura tus datos, sube tus sellos y acepta el aviso: en minutos facturas desde aquí.')+'</p></div>');
  }
  if(D.impuestos&&D.abre.impuestos)A.push('<div class="bnt" role="button" tabindex="0" '+ab('impuestos')+' style="--c:'+COL.precio+'">'+cab('precio',D.impuestos.titulo||'Impuestos y servicio','IVA, propina y cargo por servicio')+'<div class="bntFilas">'+D.impuestos.pills.map(x=>pill(x[0],x[1]||'')).join('')+'</div></div>');
  if(D.folios&&D.abre.folios)A.push('<div class="bnt" role="button" tabindex="0" '+ab('folios')+' style="--c:'+COL.folios+'">'+cab('folios','Folios internos','prefijo y formato')+'<div>'+D.folios.map(x=>'<div class="bntFolio"><span>'+esc(x[0])+'</span><code>'+esc(x[1])+'</code></div>').join('')+'</div><p class="bntMini">Aparte del folio fiscal de tus facturas.</p></div>');
  if(D.abre.negocio){
   const nom=N.nombre||'Tu negocio',ini=esc((nom.trim()[0]||'N').toUpperCase());
   B.push('<div class="bnt" role="button" tabindex="0" '+ab('negocio')+' style="--c:'+COL.empresa+'">'+cab('empresa','Identidad de empresa','lo que sale impreso')+
    '<div class="bntEnc">'+(N.logo?'<img src="'+esc(N.logo)+'" alt="Logo de '+esc(nom)+'">':'<i>'+ini+'</i>')+'<div><b>'+esc(nom)+'</b><small>'+esc(N.tel||'Sin teléfono')+'</small><small>'+esc(N.dir||'Sin dirección')+'</small></div></div></div>');
  }
  if(D.abre.claves){
   const pins=+D.pins||0,min=+D.bloqueoMin||0;
   B.push('<div class="bnt" role="button" tabindex="0" '+ab('claves')+' style="--c:'+COL.claves+'">'+cab('claves','Claves, PIN y bloqueo','el PIN para checar y entrar')+
    '<div class="bntFilas">'+pill(pins+(pins===1?' PIN activo':' PINs activos'),pins?'':'gris')+pill(min>0?'Bloqueo a los '+min+' min':'Sin bloqueo automático',min>0?'':'gris')+'</div>'+
    (D.abre.personal?'<button type="button" class="bntLink" data-bnt-abre="personal">Altas y permisos en Personal →</button>':'')+'</div>');
  }
  if(D.alternaTema){
   B.push('<div class="bnt" role="button" tabindex="0" data-bnt-abre="tema" style="--c:'+COL.tema+'">'+cab('tema','Apariencia y marca','tema claro u oscuro')+
    '<div class="bntFilas"><div class="bntSw" role="group" aria-label="Modo de color"><button type="button" data-bnt-modo="claro" aria-pressed="'+(!D.oscuro)+'">Claro</button><button type="button" data-bnt-modo="oscuro" aria-pressed="'+(!!D.oscuro)+'">Oscuro</button></div></div></div>');
  }
  const ia=D.creditosIA;
  B.push('<div class="bnt" role="button" tabindex="0" '+(D.abre.plan?ab('plan'):'')+' style="--c:'+COL.plan+'">'+cab('plan','Mi plan y créditos',D.vence?'vigente hasta '+D.vence:'')+
   '<div class="bntFilas">'+pill('Plan '+(D.plan||'Prueba gratis'))+'</div><div class="bntDatos">'+dato('Timbres CFDI del mes',rest)+dato('Créditos de IA',ia!=null?String(ia):'Próximamente')+'</div></div>');
  const html='<div class="bntw">'+(A.length?'<section class="bntBloque"><h3>Operación y finanzas</h3><p>Lo que cobras, cómo facturas y cómo se numera.</p><div class="bntGrid">'+A.join('')+'</div></section>':'')+
   '<section class="bntBloque"><h3>Empresa, seguridad y cuenta</h3><p>Tu negocio, quién entra y tu suscripción.</p><div class="bntGrid">'+B.join('')+'</div></section></div>';
  if(h.__h!==html){h.__h=html;h.innerHTML=html}
  if(typeof D.despues==='function'){try{D.despues()}catch(e){}}
  cargaPlano(D);
 }
 function montarPlano(){
  const D0=typeof window.NuvoorAjustesDatos==='function'?window.NuvoorAjustesDatos():null;if(!D0)return;
  let h=document.getElementById('bntPlano');
  if(!h){h=document.createElement('div');h.id='bntPlano';h.className='bntPlanoHost';
   const ancla=document.getElementById('ajustesMenu')||document.querySelector('#view-ajustes .settingsGrid');
   if(!ancla)return;ancla.parentNode.insertBefore(h,ancla)}
  PLANO.host=h;pintaPlano();
  if(!PLANO.timer){PLANO.timer=1;
   document.addEventListener('click',()=>setTimeout(pintaPlano,150),true);
   document.addEventListener('change',()=>setTimeout(pintaPlano,150),true)}
 }
 document.addEventListener('click',e=>{
  const w=e.target.closest&&e.target.closest('#bntPlano');if(!w)return;
  let D=null;try{D=window.NuvoorAjustesDatos()}catch(x){}if(!D)return;
  const m=e.target.closest('[data-bnt-modo]');
  if(m){e.stopPropagation();try{D.alternaTema(m.dataset.bntModo==='oscuro')}catch(x){}setTimeout(pintaPlano,150);return}
  const a=e.target.closest('[data-bnt-abre]');if(!a)return;
  e.stopPropagation();const k=a.dataset.bntAbre;
  if(k==='tema')return;
  try{D.abre[k]&&D.abre[k]()}catch(x){}
  pintaPlano();
 },true);

 window.NuvoorAjustesBento={pinta,montarPlano,refresca:()=>{VIVO.t=0;carga();PLANO.t=0}};
})();
