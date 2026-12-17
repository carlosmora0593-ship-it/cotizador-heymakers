/* Ajustes del negocio → Facturación electrónica, en autoservicio (diseño 2026).
   Etapas: 1. Identidad Fiscal → 2. Bóveda CSD → 3. Timbrado Activo.
   El dueño o administrador captura sus datos fiscales, suelta sus sellos digitales (CSD .cer y .key),
   lee y acepta el Aviso de Privacidad y la Carta de Responsabilidad CSD, y activa. El navegador arma con
   pdf-lib la constancia PDF de la aceptación; el servidor (configurar-emisor-cfdi) la guarda en el
   expediente privado del negocio y manda los sellos directo a Facturapi (ambiente de PRUEBAS).
   Nuvoor no guarda los archivos ni la contraseña. Reemplaza NuvoorFiscal.emisor (facturacion-pos.js /
   facturacion-cfdi.js). Si la función todavía no está publicada, se queda la vista anterior. */
(()=>{'use strict';
 const F=window.NuvoorFiscal;if(!F||F.emisorAutoservicio)return;
 const anterior=F.emisor;
 const BASE=(document.currentScript&&document.currentScript.src)||location.href;
 const PDFLIB={src:new URL('vendor/pdf-lib-1.17.1.min.js',BASE).href,sri:'sha384-weMABwrltA6jWR8DDe9Jp5blk+tZQh7ugpCsF3JwSA53WZM9/14PjS5LAJNHNjAI'};
 const REGIMENES={'601':['General de Ley Personas Morales',1,0],'603':['Personas Morales con Fines no Lucrativos',1,0],'606':['Arrendamiento',0,1],'608':['Demás ingresos',0,1],'612':['Personas Físicas con Actividades Empresariales y Profesionales',0,1],'620':['Sociedades Cooperativas de Producción',1,0],'621':['Incorporación Fiscal',0,1],'622':['Actividades Agrícolas, Ganaderas, Silvícolas y Pesqueras',1,0],'623':['Opcional para Grupos de Sociedades',1,0],'624':['Coordinados',1,0],'625':['Actividades Empresariales con ingresos a través de Plataformas Tecnológicas',0,1],'626':['Régimen Simplificado de Confianza (RESICO)',1,1]};
 const SOCIETARIO=/[\s,]+(S\.?\s?A\.?\s?P\.?\s?I\.?|S\.?\s?A\.?\s?B\.?|S\.?\s?A\.?|S\.?\s?DE\s?R\.?\s?L\.?|S\.?\s?C\.?|A\.?\s?C\.?|S\.?\s?A\.?\s?S\.?|S\.?\s?C\.?\s?P\.?)(\s+DE\s+C\.?\s?V\.?)?\.?\s*$/i;
 const RFC_OK=/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/;
 const ICO={
  candado:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V7.8a4 4 0 0 1 8 0v2.7"/></svg>',
  ok:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7"/></svg>',
  sube:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg>',
  escudo:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l7 3v5.5c0 4.4-3 8-7 9.5-4-1.5-7-5.1-7-9.5V6z"/><path d="M9 12l2.2 2.2L15.5 10"/></svg>',
  doc:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/></svg>',
  id:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="9" cy="11" r="2.2"/><path d="M5.8 16c.6-1.6 1.8-2.4 3.2-2.4s2.6.8 3.2 2.4M14.5 10h4M14.5 13.5h3"/></svg>',
  rayo:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 3L5 13.5h6L10 21l8-10.5h-6z"/></svg>',
  ojo:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/></svg>'
 };
 const CSS=`
.nvCsd{--bg:#f8fafc;--card:#ffffff;--tx:#0f172a;--sub:#475569;--mute:#64748b;--line:#e2e8f0;--ac:#2563eb;--acs:#eff6ff;--ok:#10b981;--okd:#047857;--okbg:#ecfdf5;--warn:#b45309;--warnbg:#fffbeb;--bad:#b91c1c;--badbg:#fef2f2;--sh:0 4px 20px rgba(15,23,42,.04);--r:16px;
 container:nvcsd/inline-size;background:var(--bg);color:var(--tx);border:1px solid var(--line);border-radius:20px;padding:20px;margin-top:14px;font:14px/1.5 Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;text-align:left;-webkit-font-smoothing:antialiased}
.nvCsd *{box-sizing:border-box}
.nvCsd svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:none}
.nvCsd h3,.nvCsd h4,.nvCsd p{margin:0}
.nvCsd .nvSub{color:var(--sub);font-size:13px}
.nvCsd .nvHead{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-start;justify-content:space-between}
.nvCsd .nvHead h3{font-size:19px;font-weight:750;letter-spacing:-.01em}
.nvCsd .nvBadge{display:inline-flex;align-items:center;gap:7px;border-radius:999px;padding:5px 11px;font-size:12px;font-weight:700;white-space:nowrap}
.nvCsd .nvBadge.test{background:#eef2ff;color:#3730a3}
.nvCsd .nvBadge.test:before{content:"";width:7px;height:7px;border-radius:50%;background:#6366f1}
.nvCsd .nvBadge.live{background:var(--okbg);color:var(--okd)}
.nvCsd .nvBadge.live:before,.nvCsd .nvPulso{content:"";display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--ok);animation:nvPulso 2s infinite}
.nvCsd .nvBadge.borr{background:var(--warnbg);color:var(--warn);font-size:11px;padding:3px 9px}
@keyframes nvPulso{0%{box-shadow:0 0 0 0 rgba(16,185,129,.45)}70%{box-shadow:0 0 0 8px rgba(16,185,129,0)}100%{box-shadow:0 0 0 0 rgba(16,185,129,0)}}
.nvCsd .nvStep{display:flex;align-items:center;margin:18px 0 4px;list-style:none;padding:0}
.nvCsd .nvStep li{display:flex;align-items:center;gap:10px;flex:1;min-width:0}
.nvCsd .nvStep li:last-child{flex:none}
.nvCsd .nvStep li:not(:last-child):after{content:"";flex:1;height:3px;margin:0 12px;border-radius:3px;background:linear-gradient(90deg,var(--ac),var(--ac)) 0 0/var(--p,0%) 100% no-repeat,var(--line);transition:background-size .6s cubic-bezier(.2,.8,.2,1)}
.nvCsd .nvStep li.hecho:not(:last-child):after{background:linear-gradient(90deg,var(--ok),var(--ok)) 0 0/100% 100% no-repeat,var(--line)}
.nvCsd .nvStep .nvBola{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;font-size:13px;font-weight:750;background:var(--card);border:1.5px solid var(--line);color:var(--mute);transition:all .35s cubic-bezier(.2,.8,.2,1);flex:none}
.nvCsd .nvStep .nvBola svg{width:15px;height:15px;stroke-width:2.6}
.nvCsd .nvStep li.actual .nvBola{border-color:var(--ac);color:var(--ac);box-shadow:0 0 0 4px rgba(37,99,235,.12)}
.nvCsd .nvStep li.hecho .nvBola{background:var(--ok);border-color:var(--ok);color:#fff;transform:scale(1.04)}
.nvCsd .nvStep .nvEt{font-size:12.5px;font-weight:650;color:var(--mute);white-space:nowrap;transition:color .3s}
.nvCsd .nvStep li.actual .nvEt{color:var(--tx)}.nvCsd .nvStep li.hecho .nvEt{color:var(--okd)}
.nvCsd .nvCols{display:grid;grid-template-columns:minmax(0,65fr) minmax(0,35fr);gap:18px;margin-top:16px;align-items:start}
.nvCsd .nvCard{background:var(--card);border:1px solid var(--line);border-radius:var(--r);box-shadow:var(--sh);padding:18px;transition:border-color .3s,box-shadow .3s}
.nvCsd .nvCard+.nvCard,.nvCsd .nvMsg+.nvCard{margin-top:14px}
.nvCsd .nvCard.activa{border-color:#bfdbfe;box-shadow:0 4px 24px rgba(37,99,235,.08)}
.nvCsd .nvCardT{display:flex;align-items:center;gap:10px;margin-bottom:14px}
.nvCsd .nvCardT .nvIco{width:34px;height:34px;border-radius:10px;display:grid;place-items:center;background:var(--acs);color:var(--ac);flex:none}
.nvCsd .nvCardT h4{font-size:15px;font-weight:720}
.nvCsd .nvCardT p{font-size:12.5px;color:var(--mute)}
.nvCsd .nvGrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.nvCsd .nvGrid .ancho{grid-column:1/-1}
.nvCsd .nvF{position:relative}
.nvCsd .nvF input,.nvCsd .nvF select{width:100%;height:52px;border:1.5px solid var(--line);border-radius:12px;background:#fff;color:var(--tx);font:inherit;font-size:14.5px;padding:20px 40px 6px 13px;transition:border-color .2s,box-shadow .2s;-webkit-appearance:none;appearance:none;margin:0}
.nvCsd .nvF select{padding-right:34px;background-image:linear-gradient(45deg,transparent 50%,#64748b 50%),linear-gradient(135deg,#64748b 50%,transparent 50%);background-position:calc(100% - 18px) 24px,calc(100% - 13px) 24px;background-size:5px 5px;background-repeat:no-repeat;text-overflow:ellipsis}
.nvCsd .nvF label{position:absolute;left:14px;top:16px;font-size:14px;color:var(--mute);pointer-events:none;transition:all .18s ease}
.nvCsd .nvF input:focus+label,.nvCsd .nvF input:not(:placeholder-shown)+label,.nvCsd .nvF.sel label{top:7px;font-size:11px;font-weight:650;letter-spacing:.02em;color:var(--sub)}
.nvCsd .nvF input:focus,.nvCsd .nvF select:focus{outline:none;border-color:var(--ac);box-shadow:0 0 0 4px rgba(37,99,235,.12)}
.nvCsd .nvF input:focus+label{color:var(--ac)}
.nvCsd .nvF .nvFIco{position:absolute;right:12px;top:16px;color:#94a3b8;pointer-events:none}
.nvCsd .nvF.malo input,.nvCsd .nvF.malo select{border-color:#fca5a5}
.nvCsd .nvF.bien input{border-color:#a7f3d0}
.nvCsd .nvMay{text-transform:uppercase}
.nvCsd .nvAyuda{font-size:11.5px;color:var(--mute);margin:5px 2px 0}
.nvCsd .nvChip{display:inline-flex;align-items:center;gap:6px;margin-top:7px;border-radius:999px;padding:3px 10px;font-size:11.5px;font-weight:700;background:var(--acs);color:var(--ac);opacity:0;transform:translateY(-3px);transition:opacity .25s,transform .25s}
.nvCsd .nvChip.ver{opacity:1;transform:none}
.nvCsd .nvChip svg{width:14px;height:14px}
.nvCsd .nvSep{display:flex;align-items:center;gap:10px;margin:18px 0 12px;font-size:11.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--mute)}
.nvCsd .nvSep:after{content:"";flex:1;height:1px;background:var(--line)}
.nvCsd .nvDrops{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.nvCsd .nvDrop{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;min-height:128px;border:1.5px dashed #cbd5e1;border-radius:14px;background:var(--bg);padding:14px;text-align:center;cursor:pointer;transition:all .25s cubic-bezier(.2,.8,.2,1)}
.nvCsd .nvDrop:hover,.nvCsd .nvDrop.sobre{border-color:var(--ac);background:var(--acs);transform:translateY(-1px)}
.nvCsd .nvDrop:focus-within{box-shadow:0 0 0 4px rgba(37,99,235,.15);border-color:var(--ac)}
.nvCsd .nvDrop input{position:absolute;width:1px;height:1px;opacity:0}
.nvCsd .nvDrop .nvExt{font-size:11px;font-weight:800;letter-spacing:.05em;color:#fff;background:var(--tx);border-radius:7px;padding:4px 8px;transition:background .3s}
.nvCsd .nvDrop .nvDT{font-size:13px;font-weight:650;color:var(--tx);max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nvCsd .nvDrop .nvDS{font-size:11.5px;color:var(--mute)}
.nvCsd .nvDrop .nvSube{color:var(--mute)}
.nvCsd .nvDrop.lleno{border-style:solid;border-color:var(--ok);background:var(--okbg)}
.nvCsd .nvDrop.lleno .nvExt{background:var(--ok)}
.nvCsd .nvDrop.lleno .nvSube{color:var(--okd)}
.nvCsd .nvDrop .nvQuita{position:absolute;top:8px;right:8px;border:0;background:#fff;color:var(--sub);border-radius:8px;font:inherit;font-size:11.5px;font-weight:650;padding:3px 8px;cursor:pointer;box-shadow:0 1px 3px rgba(15,23,42,.08)}
.nvCsd .nvClave{margin-top:12px}
.nvCsd .nvClave .nvVer{position:absolute;right:8px;top:9px;width:34px;height:34px;border:0;border-radius:9px;background:transparent;color:var(--mute);display:grid;place-items:center;cursor:pointer}
.nvCsd .nvClave .nvVer[aria-pressed=true]{color:var(--ac);background:var(--acs)}
.nvCsd .nvSeguro{display:flex;gap:10px;align-items:flex-start;margin-top:14px;padding:12px 14px;border-radius:12px;background:linear-gradient(135deg,#eff6ff,#f8fafc);border:1px solid #dbeafe;color:#1e3a8a;font-size:12.5px}
.nvCsd .nvSeguro svg{color:var(--ac);margin-top:1px}
.nvCsd .nvValida{margin-top:12px;display:flex;flex-wrap:wrap;gap:10px;align-items:flex-start}
.nvCsd .nvRes{font-size:12.5px;border-radius:10px;padding:9px 12px;display:flex;gap:8px;align-items:flex-start;animation:nvEntra .3s ease}
.nvCsd .nvRes.ok{background:var(--okbg);color:var(--okd)}.nvCsd .nvRes.mal{background:var(--badbg);color:var(--bad)}
@keyframes nvEntra{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
.nvCsd .nvBtn{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:44px;border-radius:12px;border:1.5px solid var(--line);background:#fff;color:var(--tx);font:inherit;font-weight:650;font-size:14px;padding:0 16px;cursor:pointer;transition:transform .15s,box-shadow .2s,background .2s,opacity .2s}
.nvCsd .nvBtn:hover:not(:disabled){transform:translateY(-1px);box-shadow:0 6px 16px rgba(15,23,42,.08)}
.nvCsd .nvBtn:active:not(:disabled){transform:translateY(0)}
.nvCsd .nvBtn:focus-visible,.nvCsd .nvLink:focus-visible,.nvCsd summary:focus-visible{outline:none;box-shadow:0 0 0 4px rgba(37,99,235,.2)}
.nvCsd .nvBtn.pri{background:var(--ac);border-color:var(--ac);color:#fff;box-shadow:0 6px 18px rgba(37,99,235,.25)}
.nvCsd .nvBtn.chico{height:36px;font-size:13px;border-radius:10px;padding:0 12px}
.nvCsd .nvBtn:disabled{opacity:.45;cursor:not-allowed;box-shadow:none}
.nvCsd .nvBtn .nvGira{width:16px;height:16px;border-radius:50%;border:2px solid rgba(255,255,255,.4);border-top-color:#fff;animation:nvGira .8s linear infinite}
@keyframes nvGira{to{transform:rotate(360deg)}}
.nvCsd .nvAviso{border:1px solid var(--line);border-radius:14px;background:var(--bg);overflow:hidden}
.nvCsd .nvAviso summary{list-style:none;cursor:pointer;display:flex;align-items:center;gap:10px;padding:13px 14px;font-weight:650;font-size:13.5px}
.nvCsd .nvAviso summary::-webkit-details-marker{display:none}
.nvCsd .nvAviso summary:after{content:"";margin-left:auto;flex:none;width:8px;height:8px;border-right:2px solid var(--mute);border-bottom:2px solid var(--mute);transform:rotate(45deg);transition:transform .25s}
.nvCsd .nvAviso[open] summary:after{transform:rotate(-135deg)}
.nvCsd .nvTexto{max-height:260px;overflow:auto;padding:4px 16px 14px;font-size:12.5px;color:#334155;border-top:1px solid var(--line);background:#fff}
.nvCsd .nvTexto h5{margin:14px 0 6px;font-size:13px;color:var(--tx)}
.nvCsd .nvTexto p{margin:0 0 8px}
.nvCsd .nvAcepta{display:flex;gap:10px;align-items:flex-start;margin:14px 0 4px;font-size:13.5px;cursor:pointer}
.nvCsd .nvAcepta input{width:19px;height:19px;margin:1px 0 0;accent-color:var(--ac);flex:none;cursor:pointer}
.nvCsd .nvAcepta.bloq{opacity:.55;cursor:not-allowed}
.nvCsd .nvAcciones{display:flex;flex-wrap:wrap;gap:10px;margin-top:16px;align-items:center}
.nvCsd .nvPasos{margin:12px 0 0;padding:0;list-style:none;display:grid;gap:6px;font-size:12.5px}
.nvCsd .nvPasos li{display:flex;align-items:center;gap:8px;color:var(--mute)}
.nvCsd .nvPasos li:before{content:"";width:8px;height:8px;border-radius:50%;background:var(--line);transition:background .3s}
.nvCsd .nvPasos li.va{color:var(--tx)}.nvCsd .nvPasos li.va:before{background:var(--ac);animation:nvPulsoA 1.2s infinite}
.nvCsd .nvPasos li.listo{color:var(--okd)}.nvCsd .nvPasos li.listo:before{background:var(--ok)}
@keyframes nvPulsoA{50%{opacity:.35}}
.nvCsd .nvMsg{margin-top:12px;padding:11px 14px;border-radius:12px;font-size:13px;animation:nvEntra .3s ease}
.nvCsd .nvMsg.error{background:var(--badbg);color:var(--bad)}
.nvCsd .nvMsg.ok{background:var(--okbg);color:var(--okd)}
.nvCsd .nvMsg.info{background:#f1f5f9;color:var(--tx)}
.nvCsd .nvMsg.warn{background:var(--warnbg);color:var(--warn)}
.nvCsd .nvMsg a{color:inherit;font-weight:700}
.nvCsd .nvPrev{position:sticky;top:12px}
.nvCsd .nvPrevT{font-size:11.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--mute);margin:0 0 8px 2px;display:flex;align-items:center;gap:8px}
.nvCsd .nvCred{border-radius:18px;overflow:hidden;background:#fff;border:1px solid var(--line);box-shadow:0 14px 40px rgba(15,23,42,.10)}
.nvCsd .nvCredTop{background:linear-gradient(135deg,#0f172a 0%,#1e293b 55%,#1d4ed8 140%);color:#fff;padding:16px;position:relative;overflow:hidden}
.nvCsd .nvCredTop:after{content:"";position:absolute;right:-40px;top:-40px;width:140px;height:140px;border-radius:50%;background:radial-gradient(circle,rgba(37,99,235,.55),transparent 70%)}
.nvCsd .nvCredTop small{display:block;font-size:10.5px;letter-spacing:.12em;text-transform:uppercase;opacity:.7}
.nvCsd .nvCredTop b{display:block;font-size:15px;margin-top:2px}
.nvCsd .nvFolio{position:absolute;right:14px;top:14px;z-index:1;font:700 12px/1 ui-monospace,SFMono-Regular,Menlo,monospace;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.25);border-radius:8px;padding:6px 8px;transition:transform .2s}
.nvCsd .nvCredB{padding:14px 16px 16px}
.nvCsd .nvCredB .nvK{font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--mute);font-weight:700}
.nvCsd .nvCredB .nvRazon{font-size:15.5px;font-weight:750;line-height:1.3;margin:2px 0 10px;word-break:break-word}
.nvCsd .nvCredB dl{display:grid;grid-template-columns:auto 1fr;gap:5px 10px;margin:0;font-size:12.5px}
.nvCsd .nvCredB dt{color:var(--mute)}
.nvCsd .nvCredB dd{margin:0;font-weight:650;word-break:break-word}
.nvCsd .nvVacio{color:#cbd5e1!important;font-weight:500!important}
.nvCsd .nvSello{margin-top:12px;padding-top:12px;border-top:1px dashed var(--line);display:flex;gap:12px;align-items:center}
.nvCsd .nvQr{width:52px;height:52px;flex:none;border-radius:8px;background:conic-gradient(from 90deg at 50% 50%,#0f172a 0 25%,#fff 0 50%,#0f172a 0 75%,#fff 0) 0 0/13px 13px;opacity:.12;transition:opacity .4s}
.nvCsd .nvSello.ok .nvQr{opacity:.85}
.nvCsd .nvSello small{display:block;font-size:11px;color:var(--mute)}
.nvCsd .nvSello b{font-size:12.5px}
.nvCsd .nvCredPie{background:var(--bg);border-top:1px solid var(--line);padding:9px 16px;font-size:11px;color:var(--mute);display:flex;justify-content:space-between;gap:8px}
.nvCsd .nvNota{font-size:11.5px;color:var(--mute);margin:10px 2px 0}
.nvCsd .nvPremium{border-radius:20px;background:linear-gradient(135deg,#0f172a 0%,#172554 70%,#1d4ed8 160%);color:#fff;padding:22px;position:relative;overflow:hidden;box-shadow:0 18px 50px rgba(15,23,42,.18)}
.nvCsd .nvPremium:after{content:"";position:absolute;right:-60px;bottom:-80px;width:240px;height:240px;border-radius:50%;background:radial-gradient(circle,rgba(16,185,129,.35),transparent 70%);pointer-events:none}
.nvCsd .nvPremium>*{position:relative;z-index:1}
.nvCsd .nvPremium .nvEstado{display:inline-flex;align-items:center;gap:8px;font-size:12px;font-weight:700;background:rgba(16,185,129,.16);color:#a7f3d0;border:1px solid rgba(16,185,129,.35);border-radius:999px;padding:5px 11px}
.nvCsd .nvPremium h4{font-size:21px;font-weight:780;margin:12px 0 2px;letter-spacing:-.01em;word-break:break-word}
.nvCsd .nvPremium .nvRfc{font:600 13px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;opacity:.8}
.nvCsd .nvKpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin-top:18px}
.nvCsd .nvKpi{background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.12);border-radius:14px;padding:13px 14px}
.nvCsd .nvKpi small{display:block;font-size:11px;letter-spacing:.06em;text-transform:uppercase;opacity:.7}
.nvCsd .nvKpi b{display:block;font-size:20px;font-weight:780;margin-top:3px}
.nvCsd .nvKpi span{font-size:12px;opacity:.8}
.nvCsd .nvVida{height:8px;border-radius:999px;background:rgba(255,255,255,.14);overflow:hidden;margin-top:9px}
.nvCsd .nvVida i{display:block;height:100%;width:0;border-radius:999px;background:linear-gradient(90deg,#10b981,#34d399);transition:width 1.1s cubic-bezier(.2,.8,.2,1)}
.nvCsd .nvVida.amarilla i{background:linear-gradient(90deg,#f59e0b,#fbbf24)}
.nvCsd .nvVida.roja i{background:linear-gradient(90deg,#ef4444,#f87171)}
.nvCsd .nvPremium .nvBtn{border-color:rgba(255,255,255,.25);background:rgba(255,255,255,.08);color:#fff}
.nvCsd .nvPremium .nvBtn.pri{background:#fff;border-color:#fff;color:var(--tx);box-shadow:0 8px 22px rgba(0,0,0,.25)}
.nvCsd .nvPremium .nvBtn.pri .nvGira{border-color:rgba(15,23,42,.2);border-top-color:var(--tx)}
.nvCsd .nvPremium .nvMsg.ok{background:rgba(16,185,129,.18);color:#d1fae5}
.nvCsd .nvPremium .nvMsg.error{background:rgba(239,68,68,.2);color:#fee2e2}
.nvCsd .nvPremium .nvMsg.warn{background:rgba(245,158,11,.2);color:#fef3c7}
.nvCsd .nvPremium a{color:#fff}
.nvCsd .nvDatos{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px}
.nvCsd .nvDato small{display:block;font-size:11px;color:var(--mute);text-transform:uppercase;letter-spacing:.06em;font-weight:700}
.nvCsd .nvDato b{font-size:13.5px;word-break:break-word}
.nvCsd .nvLink{border:0;background:none;color:var(--ac);font:inherit;font-weight:650;font-size:13px;cursor:pointer;padding:0;display:inline-flex;gap:6px;align-items:center;border-radius:6px}
.nvCsd .nvEsq{border-radius:20px;height:180px;background:linear-gradient(90deg,#eef2f7 25%,#f8fafc 50%,#eef2f7 75%) 0 0/200% 100%;animation:nvBrilla 1.4s infinite}
@keyframes nvBrilla{to{background-position:-200% 0}}
@container nvcsd (max-width:780px){.nvCsd .nvCols{grid-template-columns:1fr}.nvCsd .nvPrev{position:static}}
@container nvcsd (max-width:520px){.nvCsd .nvGrid,.nvCsd .nvDrops{grid-template-columns:1fr}.nvCsd .nvStep .nvEt{display:none}.nvCsd .nvStep li.actual .nvEt{display:inline}}
@supports not (container-type:inline-size){@media (max-width:900px){.nvCsd .nvCols{grid-template-columns:1fr}.nvCsd .nvPrev{position:static}}}
@media (prefers-reduced-motion:reduce){.nvCsd *,.nvCsd *:before,.nvCsd *:after{animation:none!important;transition:none!important}}
.nvCsd .nvReal h4{margin:0 0 6px;font-size:15px}
.nvCsd .nvReal.on{border-color:color-mix(in srgb,var(--good,#16a34a) 45%,transparent)}
.nvCsd .nvRealOk{display:flex;gap:10px;align-items:flex-start;margin:12px 0 4px;font-size:14px;line-height:1.4;cursor:pointer}
.nvCsd .nvRealOk input{width:18px;height:18px;margin-top:1px;flex:none;accent-color:var(--accent,#4458a4)}
[data-nv-csd-oculto]{display:none!important}`;
 function estilo(){if(document.getElementById('nvCsdCss'))return;const s=document.createElement('style');s.id='nvCsdCss';s.textContent=CSS;document.head.append(s);}
 const el=(tag,props={},...hijos)=>{const n=document.createElement(tag);for(const[k,v]of Object.entries(props)){if(v==null||v===false)continue;if(k==='class')n.className=v;else if(k==='text')n.textContent=v;else if(k==='html')n.innerHTML=v;else if(k in n&&k!=='list')n[k]=v;else n.setAttribute(k,v===true?'':v);}n.append(...hijos.filter(h=>h!=null&&h!==false));return n;};
 const ico=(k,cls)=>el('span',{class:cls||'',html:ICO[k],'aria-hidden':'true',style:'display:inline-flex'});
 const tx=(v,alt='')=>v==null||v==='null'||v==='undefined'||String(v).trim()===''?alt:String(v);
 const fecha=s=>{const d=new Date(s);return s&&!isNaN(d)?d.toLocaleDateString('es-MX',{day:'numeric',month:'short',year:'numeric',timeZone:'America/Mexico_City'}):'';};
 const fechaHora=s=>{const d=new Date(s);return isNaN(d)?'':new Intl.DateTimeFormat('es-MX',{timeZone:'America/Mexico_City',day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).format(d);};
 const miles=n=>Number(n||0).toLocaleString('es-MX');
 const persona=rfc=>RFC_OK.test(rfc)?(rfc.length===12?'moral':'fisica'):'';

 class ErrorLlamada extends Error{constructor(m,status){super(m);this.status=status;}}
 async function llamar(getContext,cuerpo){
  const c=getContext();if(!c?.cliente||!c.cuenta)throw new ErrorLlamada('Conecta la cuenta de este negocio para configurar la facturación.',0);
  const {data,error}=await c.cliente.auth.getSession();if(error||!data?.session)throw new ErrorLlamada('Vuelve a iniciar sesión para configurar la facturación.',401);
  const url=String(window.CONFIG?.SUPABASE_URL||'').replace(/\/+$/,'');
  const form=cuerpo instanceof FormData;if(form)cuerpo.set('negocio_id',c.cuenta);
  const headers={Authorization:'Bearer '+data.session.access_token,apikey:window.CONFIG?.SUPABASE_ANON_KEY||''};if(!form)headers['Content-Type']='application/json';
  let r;
  try{r=await fetch(url+'/functions/v1/configurar-emisor-cfdi',{method:'POST',headers,body:form?cuerpo:JSON.stringify({...cuerpo,negocio_id:c.cuenta}),signal:AbortSignal.timeout(form?90000:45000)});}
  catch(_){throw new ErrorLlamada('No hubo respuesta. Revisa tu internet e intenta de nuevo.',0);}
  if(getContext()?.cuenta!==c.cuenta)throw new ErrorLlamada('La cuenta cambió. Vuelve a abrir Ajustes.',409);
  const d=await r.json().catch(()=>({}));
  if(!r.ok)throw new ErrorLlamada(d.error||'No se pudo completar. Intenta de nuevo.',r.status);
  return d;
 }

 // ----- Lectura del .cer en el navegador (sólo para avisar antes de enviar; el servidor vuelve a revisar) -----
 function tlv(b,o){if(o+2>b.length)throw Error('corto');const tag=b[o];let len=b[o+1],h=2;if(len&0x80){const n=len&0x7f;if(n<1||n>4||o+2+n>b.length)throw Error('largo');len=0;for(let i=0;i<n;i++)len=len*256+b[o+2+i];h=2+n;}const ini=o+h,fin=ini+len;if(fin>b.length)throw Error('fuera');return {tag,ini,fin};}
 function hijos(b,ini,fin){const r=[];let o=ini;while(o<fin){const t=tlv(b,o);r.push(t);o=t.fin;}return r;}
 function fechaDer(b,t){const s=new TextDecoder('ascii').decode(b.subarray(t.ini,t.fin));const m=t.tag===0x17?s.match(/^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})Z$/):s.match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})Z$/);if(!m)throw Error('fecha');let y=Number(m[1]);if(t.tag===0x17)y+=y<50?2000:1900;return new Date(Date.UTC(y,m[2]-1,+m[3],+m[4],+m[5],+m[6]));}
 function leeCer(bytes){
  let b=bytes;const ini=new TextDecoder('latin1').decode(b.subarray(0,40));
  if(ini.startsWith('-----BEGIN')){const pem=new TextDecoder('latin1').decode(b).replace(/-----[^-]+-----/g,'').replace(/\s+/g,'');b=Uint8Array.from(atob(pem),c=>c.charCodeAt(0));}
  if(b[0]!==0x30)throw Error('no');
  const cert=tlv(b,0),tbs=hijos(b,cert.ini,cert.fin)[0],c=hijos(b,tbs.ini,tbs.fin);let i=0;if(c[0].tag===0xa0)i=1;
  const serial=c[i],[nb,na]=hijos(b,c[i+3].ini,c[i+3].fin),suj=c[i+4];
  const s=b.subarray(serial.ini,serial.fin);let k=0;while(k<s.length-1&&s[k]===0)k++;const sb=s.subarray(k);
  const numero=sb.every(x=>x>=0x30&&x<=0x39)?new TextDecoder('ascii').decode(sb):[...sb].map(x=>x.toString(16).padStart(2,'0')).join('');
  const n={};for(const set of hijos(b,suj.ini,suj.fin))for(const atv of hijos(b,set.ini,set.fin)){const [oid,val]=hijos(b,atv.ini,atv.fin);if(oid&&val&&oid.tag===0x06)n[[...b.subarray(oid.ini,oid.fin)].join('.')]=new TextDecoder().decode(b.subarray(val.ini,val.fin));}
  const rfc=(String(n['85.4.45']||'').toUpperCase().match(/[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}/)||[''])[0];
  return {rfc,desde:fechaDer(b,nb),hasta:fechaDer(b,na),numero,esFiel:!String(n['85.4.11']||'').trim()};
 }

 // ----- pdf-lib bajo demanda (copia local en /vendor, con huella SRI) -----
 let pdfLib=null;
 function cargaPdfLib(){
  if(window.PDFLib)return Promise.resolve(window.PDFLib);
  if(pdfLib)return pdfLib;
  pdfLib=new Promise((ok,mal)=>{const s=document.createElement('script');s.src=PDFLIB.src;s.integrity=PDFLIB.sri;s.crossOrigin='anonymous';s.async=true;
   s.onload=()=>window.PDFLib?ok(window.PDFLib):mal(Error('pdf-lib'));s.onerror=()=>{pdfLib=null;s.remove();mal(Error('pdf-lib'));};document.head.append(s);});
  return pdfLib;
 }
 const winAnsi=s=>String(s??'').normalize('NFC').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/[–—]/g,'-').replace(/…/g,'...').replace(/[^\x20-\x7E -ÿ]/g,'?');
 async function armaPdf(aviso,a,datos){
  const {PDFDocument,StandardFonts,rgb}=await cargaPdfLib();
  const doc=await PDFDocument.create(),f=await doc.embedFont(StandardFonts.Helvetica),fb=await doc.embedFont(StandardFonts.HelveticaBold),fm=await doc.embedFont(StandardFonts.Courier);
  const W=612,H=792,M=54,ancho=W-2*M,tinta=rgb(15/255,23/255,42/255),gris=rgb(71/255,85/255,105/255),azul=rgb(37/255,99/255,235/255),linea=rgb(226/255,232/255,240/255);
  let p,y;
  const nueva=()=>{p=doc.addPage([W,H]);y=H-M;};
  const parte=(t,fuente,tam,max)=>{const out=[];let l='';for(const w of winAnsi(t).split(/\s+/)){const prueba=l?l+' '+w:w;if(fuente.widthOfTextAtSize(prueba,tam)>max&&l){out.push(l);l=w;}else l=prueba;}if(l)out.push(l);
   return out.flatMap(x=>{if(fuente.widthOfTextAtSize(x,tam)<=max)return [x];const r=[];let s='';for(const ch of x){if(fuente.widthOfTextAtSize(s+ch,tam)>max){r.push(s);s=ch;}else s+=ch;}if(s)r.push(s);return r;});};
  const escribe=(t,{fuente=f,tam=10,color=tinta,salto=4}={})=>{for(const l of parte(t,fuente,tam,ancho)){if(y<M+40)nueva();p.drawText(l,{x:M,y:y-tam,size:tam,font:fuente,color});y-=tam+salto;}};
  nueva();
  const etiqueta=aviso.borrador?'BORRADOR - MODO PRUEBAS':'MODO PRUEBAS';
  p.drawRectangle({x:0,y:H-86,width:W,height:86,color:tinta});
  p.drawText('NUVOOR LAB',{x:M,y:H-40,size:9,font:fb,color:rgb(.75,.8,.9)});
  p.drawText(winAnsi('Constancia de aceptación - Expediente legal'),{x:M,y:H-62,size:15,font:fb,color:rgb(1,1,1)});
  p.drawText(etiqueta,{x:W-M-fb.widthOfTextAtSize(etiqueta,9),y:H-40,size:9,font:fb,color:rgb(.99,.8,.4)});
  y=H-110;
  escribe(aviso.titulo,{fuente:fb,tam:12.5,salto:5});y-=4;
  const filas=[['Negocio',a.negocio||datos.negocio],['RFC del emisor',a.rfc||datos.rfc],['Razón social',a.razon||datos.razon],['Régimen fiscal',datos.regimen?datos.regimen+' - '+(REGIMENES[datos.regimen]?.[0]||''):''],
   ['Aceptado por (correo)',a.correo],['Fecha y hora de aceptación',fechaHora(a.aceptado_en)+' (hora de la Ciudad de México)'],['Hora del servidor (UTC)',new Date(a.aceptado_en).toISOString()],
   ['Versión del texto',a.version],['Huella SHA-256 del texto',a.hash],['Folio de aceptación',a.id]];
  for(const[k,v]of filas){if(y<M+60)nueva();const mono=/Huella|Folio/.test(k),fu=mono?fm:f;p.drawText(winAnsi(k),{x:M,y:y-9,size:8.5,font:fb,color:gris});const ls=parte(tx(v,'-'),fu,9,ancho-150);ls.forEach((l,i)=>p.drawText(l,{x:M+150,y:y-9-i*12,size:9,font:fu,color:tinta}));y-=Math.max(1,ls.length)*12+5;}
  y-=4;if(y<M+80)nueva();
  p.drawRectangle({x:M,y:y-46,width:ancho,height:46,color:rgb(239/255,246/255,1),borderColor:rgb(191/255,219/255,254/255),borderWidth:1});
  p.drawText(winAnsi('SELLO DE AUDITORÍA (SHA-256)'),{x:M+10,y:y-16,size:8,font:fb,color:azul});
  p.drawText(winAnsi(a.sello),{x:M+10,y:y-33,size:8.6,font:fm,color:tinta});
  y-=62;
  if(aviso.borrador){escribe('Este texto es un borrador pendiente de revisión legal. Se usa sólo en modo pruebas.',{tam:8.5,color:rgb(.7,.33,.03)});y-=4;}
  p.drawLine({start:{x:M,y},end:{x:W-M,y},thickness:1,color:linea});y-=14;
  for(const s of aviso.secciones){y-=4;escribe(s.titulo,{fuente:fb,tam:11,salto:6});for(const par of s.parrafos){escribe(par,{tam:9.5,salto:3.5});y-=5;}}
  y-=4;escribe('[X] '+aviso.casilla,{fuente:fb,tam:10});
  const paginas=doc.getPages();
  paginas.forEach((pg,i)=>{pg.drawLine({start:{x:M,y:M-14},end:{x:W-M,y:M-14},thickness:.6,color:linea});
   pg.drawText(winAnsi('Folio '+a.id+' - Sello '+String(a.sello).slice(0,16)+'...'),{x:M,y:M-28,size:7.5,font:f,color:gris});
   const t=winAnsi('Página '+(i+1)+' de '+paginas.length);pg.drawText(t,{x:W-M-f.widthOfTextAtSize(t,7.5),y:M-28,size:7.5,font:f,color:gris});});
  doc.setTitle(winAnsi('Constancia de aceptación del aviso CSD - '+(a.rfc||datos.rfc||'')));doc.setSubject(a.sello);doc.setKeywords([a.id,a.version,a.hash]);
  doc.setAuthor(winAnsi(a.correo||''));doc.setCreator('Nuvoor - app.nuvoor.mx');doc.setProducer('Nuvoor - pdf-lib');doc.setCreationDate(new Date(a.aceptado_en));doc.setModificationDate(new Date(a.aceptado_en));
  return new Blob([await doc.save({useObjectStreams:false})],{type:'application/pdf'});
 }

 // Oculta (sin borrar) los campos que antes sólo se guardaban en este dispositivo.
 function ocultaAnterior(host,root){
  const marcar=n=>{if(n&&n!==root&&!n.contains(root)){n.setAttribute('data-nv-csd-oculto','');}};
  const campos=host.querySelector('#timbradoCampos');
  if(campos){[...campos.children].forEach(marcar);return;}           // Imprenta / Taller
  if(host.closest('#restaurantFiscalSettings')){[...host.children].forEach(marcar);const h=host.closest('#restaurantFiscalSettings').querySelector('header .hint');if(h)h.textContent='tus sellos digitales y datos fiscales';return;}
  const ayuda=[...host.children].find(n=>n.classList.contains('subtleHelp'));            // Tienda
  if(ayuda)ayuda.textContent='Tus datos fiscales y tus sellos digitales (CSD) para timbrar con Facturapi.';
 }
 function muestraAnterior(host){host.querySelectorAll('[data-nv-csd-oculto]').forEach(n=>n.removeAttribute('data-nv-csd-oculto'));}

 function emisor(host,getContext,classes={secondary:'btn'}){
  if(!host||host.querySelector('[data-fiscal-emisor]'))return;
  estilo();
  const destino=host.querySelector('#timbradoCampos')||host;   // dentro de #timbradoCampos respeta el candado del plan
  const root=el('section',{class:'nvCsd','data-fiscal-emisor':'1','aria-label':'Facturación electrónica'});
  const cuerpo=el('div',{'aria-busy':'true'},el('div',{class:'nvEsq'}),el('p',{class:'nvSub',role:'status',style:'margin-top:10px',text:'Revisando tu facturación…'}));
  root.append(cuerpo);destino.append(root);
  const st={ficha:null,cuenta:null,cargando:false,editando:false,pdf:null,aceptacion:null,constancia:null,flash:null,flashPdf:null};

  const caer=()=>{root.remove();muestraAnterior(host);if(typeof anterior==='function')anterior(host,getContext,classes);};
  async function cargar(forzar){
   const c=getContext();
   if(!c?.cliente||!c.cuenta){pinta(el('p',{class:'nvSub',text:'Conecta la cuenta de este negocio para configurar la facturación.'}));return;}
   if(st.cargando||!forzar&&st.cuenta===c.cuenta&&st.ficha)return;
   st.cargando=true;
   try{const d=await llamar(getContext,{accion:'estado'});st.ficha=d;st.cuenta=c.cuenta;if(!forzar)st.editando=false;ocultaAnterior(host,root);if(!(forzar&&st.editando))dibuja();}
   catch(e){
    if(!st.ficha&&(e.status===404||e.status===503||e.status===0&&!/Conecta/.test(e.message))){caer();return;}
    if(!forzar)pinta(el('p',{class:'nvMsg error',role:'alert',text:e.status===403?'Sólo el dueño o el administrador del negocio puede ver la facturación electrónica.':e.message}));
   }finally{st.cargando=false;cuerpo.removeAttribute('aria-busy');}
  }
  const pinta=(...n)=>{cuerpo.replaceChildren(...n);};

  // ----- Encabezado ejecutivo: título, insignia de ambiente y stepper -----
  function encabezado(f){
   const live=f.ambiente==='live';
   const pasos=[['1','Identidad Fiscal'],['2','Bóveda CSD'],['3','Timbrado Activo']].map(([n,t])=>el('li',{'data-paso':n},el('span',{class:'nvBola',text:n}),el('span',{class:'nvEt',text:t})));
   const head=el('div',{},
    el('div',{class:'nvHead'},
     el('div',{},el('h3',{text:'Facturación electrónica'}),el('p',{class:'nvSub',text:f.conectado&&!st.editando?'Tu negocio ya timbra comprobantes CFDI 4.0.':'Conecta tu negocio con el SAT en tres pasos.'})),
     el('span',{class:'nvBadge '+(live?'live':'test'),text:live?'Producción SAT':'Modo Pruebas',title:live?'Los comprobantes tienen validez fiscal.':'Lo que timbres no tiene validez fiscal.'})),
    el('ol',{class:'nvStep','aria-label':'Avance de la configuración'},...pasos));
   const fija=hechos=>{let actual=false;pasos.forEach((li,i)=>{const h=!!hechos[i],esActual=!h&&!actual;if(esActual)actual=true;
    li.classList.toggle('hecho',h);li.classList.toggle('actual',esActual);if(esActual)li.setAttribute('aria-current','step');else li.removeAttribute('aria-current');
    const bola=li.firstChild;if(h){if(!bola.querySelector('svg'))bola.innerHTML=ICO.ok;}else if(bola.textContent!==String(i+1))bola.textContent=String(i+1);
    li.style.setProperty('--p',h?'100%':esActual?'45%':'0%');});};
   return {head,fija};
  }

  function dibuja(){
   const f=st.ficha||{};
   const {head,fija}=encabezado(f);
   if(f.conectado&&!st.editando){fija([true,true,true]);return pinta(head,...activo(f));}
   if(!f.puede_editar){fija([false,false,false]);return pinta(head,el('div',{class:'nvCard',style:'margin-top:16px'},el('p',{class:'nvSub',text:'Todavía no está activa. El dueño o el administrador del negocio puede conectarla aquí con sus sellos digitales.'})));}
   pinta(head,...formulario(f,fija));
  }

  // ----- Vista "Ya conectada" -----
  function activo(f){
   const out=[];
   if(st.flash){out.push(el('div',{class:'nvMsg ok',role:'status',style:'margin-top:16px'},st.flash.texto,st.flash.pdf?el('span',{},' ',el('a',{href:st.flash.pdf,download:'constancia-aviso-csd.pdf',text:'Descargar constancia PDF'})):null));}
   const dias=typeof f.dias_para_vencer==='number'?f.dias_para_vencer:null;
   const hasta=f.csd_vigencia_hasta?new Date(f.csd_vigencia_hasta):null;
   let desde=f.csd_vigencia_desde?new Date(f.csd_vigencia_desde):null,aprox=false;
   if(hasta&&(!desde||isNaN(desde))){desde=new Date(hasta);desde.setUTCFullYear(desde.getUTCFullYear()-4);aprox=true;} // los CSD duran 4 años
   const total=hasta&&desde?Math.max(1,(hasta-desde)/86400000):null;
   const pct=total&&dias!=null?Math.max(0,Math.min(100,dias/total*100)):0;
   const vida=el('div',{class:'nvVida'+(dias!=null&&dias<0?' roja':dias!=null&&dias<30?' amarilla':''),role:'progressbar','aria-valuemin':'0','aria-valuemax':'100','aria-valuenow':String(Math.round(pct)),'aria-label':'Vida útil del certificado'},el('i'));
   requestAnimationFrame(()=>requestAnimationFrame(()=>{vida.firstChild.style.width=pct.toFixed(1)+'%';}));
   const reg=REGIMENES[f.regimen];
   const kpis=[el('div',{class:'nvKpi'},el('small',{text:'Vida del sello digital'}),
    el('b',{text:dias==null?'Sin dato':dias<0?'Vencido':miles(dias)+(dias===1?' día':' días')}),
    el('span',{text:hasta?(dias!=null&&dias<0?'Venció el ':'Vence el ')+fecha(hasta)+(aprox?' · estimado a 4 años':''):'Renueva tus sellos para ver la vigencia'}),vida)];
   const t=f.timbres;
   if(t&&Number.isFinite(t.incluye)&&(t.incluye>0||t.saldo>0)){
    kpis.push(el('div',{class:'nvKpi'},el('small',{text:'Timbres disponibles'}),
     el('b',{text:t.incluye>0?miles(t.restantes)+' de '+miles(t.incluye):miles(t.saldo)}),
     el('span',{text:(t.incluye>0?'timbres este mes':'timbres de recarga')+(t.incluye>0&&t.saldo>0?' · +'+miles(t.saldo)+' de recarga':'')}),
     t.incluye>0?el('div',{class:'nvVida'+(t.restantes===0?' roja':t.restantes/t.incluye<.2?' amarilla':'')},el('i',{style:'width:'+Math.max(0,Math.min(100,t.restantes/t.incluye*100)).toFixed(1)+'%'})):null));
   }
   if(f.serie_cfdi)kpis.push(el('div',{class:'nvKpi'},el('small',{text:'Siguiente factura'}),el('b',{text:f.serie_cfdi+'-'+tx(f.folio_cfdi,'1')}),el('span',{text:'Serie y folio CFDI 4.0'})));
   const card=el('div',{class:'nvPremium',style:'margin-top:16px'},
    el('span',{class:'nvEstado'},el('span',{class:'nvPulso'}),'Timbrado activo'),
    el('h4',{text:tx(f.razon,'Razón social sin capturar')}),
    el('p',{class:'nvRfc',text:tx(f.rfc,'RFC sin capturar')+(reg?' · '+f.regimen+' '+reg[0]:'')}),
    el('div',{class:'nvKpis'},...kpis));
   if(dias!=null&&dias<0)card.append(el('p',{class:'nvMsg error',role:'alert',text:'Tus sellos digitales ya vencieron. Tramita unos nuevos en el SAT y súbelos con "Renovar sellos" para seguir facturando.'}));
   else if(dias!=null&&dias<30)card.append(el('p',{class:'nvMsg warn',role:'status',text:'Tus sellos digitales vencen en '+(dias===0?'menos de un día':dias===1?'1 día':dias+' días')+'. Tramita unos nuevos en el SAT y renuévalos aquí antes de esa fecha.'}));
   if(f.puede_editar){
    const msg=el('div',{'aria-live':'polite'});
    const ren=el('button',{type:'button',class:'nvBtn'},ico('escudo'),'Renovar sellos');
    const tim=el('button',{type:'button',class:'nvBtn pri'},ico('rayo'),'Emitir timbre de prueba');
    ren.addEventListener('click',()=>{st.editando=true;st.flash=null;dibuja();});
    tim.addEventListener('click',async()=>{
     tim.disabled=ren.disabled=true;tim.replaceChildren(el('span',{class:'nvGira'}),'Timbrando…');msg.replaceChildren();
     try{
      const d=await llamar(getContext,{accion:'prueba'});
      const linea=el('p',{class:'nvMsg ok',role:'status'},'Timbre de prueba listo'+(d.serie||d.folio?' · '+[d.serie,d.folio].filter(x=>x!=null&&x!=='').join('-'):'')+(d.uuid?' · UUID '+d.uuid:'')+'. No tiene validez fiscal. ');
      if(d.pdf_base64){if(st.pdf)URL.revokeObjectURL(st.pdf);const b=Uint8Array.from(atob(d.pdf_base64),ch=>ch.charCodeAt(0));st.pdf=URL.createObjectURL(new Blob([b],{type:'application/pdf'}));linea.append(el('a',{href:st.pdf,download:'timbre-prueba-'+(d.uuid||'nuvoor')+'.pdf',text:'Descargar PDF'}));}
      msg.replaceChildren(linea);
     }catch(e){msg.replaceChildren(el('p',{class:'nvMsg error',role:'alert',text:e.message}));}
     finally{tim.disabled=ren.disabled=false;tim.replaceChildren(ico('rayo'),'Emitir timbre de prueba');}
    });
    card.append(el('div',{class:'nvAcciones'},tim,ren),msg);
   }
   out.push(card);
   const real=modoReal(f);if(real)out.push(real);
   const datos=el('div',{class:'nvCard',style:'margin-top:14px'},
    el('div',{class:'nvDatos'},
     dato('C.P. de expedición',f.cp),
     dato('Sello vigente desde',f.csd_vigencia_desde?fecha(f.csd_vigencia_desde):'Sin dato'),
     dato('Última comprobación',f.comprobado?fecha(f.comprobado):'Sin dato'),
     f.aviso&&f.aviso.aceptado_en?dato('Aviso aceptado',fecha(f.aviso.aceptado_en)+(f.aviso.correo?' · '+f.aviso.correo:'')):null));
   if(f.puede_editar&&f.aviso&&f.aviso.pdf_path){
    const b=el('button',{type:'button',class:'nvLink',style:'margin-top:12px'},ico('doc'),'Descargar aviso aceptado (PDF)');
    b.addEventListener('click',async()=>{b.disabled=true;try{const c=getContext();const r=await c.cliente.storage.from('expedientes-legales').createSignedUrl(f.aviso.pdf_path,120);if(r.error||!r.data?.signedUrl)throw r.error||Error('x');window.open(r.data.signedUrl,'_blank','noopener');}
     catch(_){datos.append(el('p',{class:'nvMsg error',role:'alert',text:'No se pudo abrir el PDF. Intenta de nuevo en un momento.'}));}finally{b.disabled=false;}});
    datos.append(b);
   }
   if(!f.autoservicio&&f.puede_editar)datos.append(el('p',{class:'nvNota',text:'Esta conexión la hizo Nuvoor. Puedes renovar tus sellos aquí cuando lo necesites.'}));
   out.push(datos);
   return out;
  }
  const dato=(t,v)=>el('div',{class:'nvDato'},el('small',{text:t}),el('b',{text:tx(v,'—')}));

  // ----- Facturación real (SQL 65): pasar de facturas de prueba a facturas con validez fiscal -----
  function modoReal(f){
   const r=f.real||{ambiente:f.ambiente==='live'?'live':'test',disponible:false,listo:false};
   const live=r.ambiente==='live';
   const caja=el('div',{class:'nvCard nvReal'+(live?' on':''),style:'margin-top:14px'});
   const msg=el('div',{'aria-live':'polite'});
   caja.append(el('h4',{text:live?'Facturación real activa':'Facturación real'}));
   if(live){
    caja.append(el('p',{class:'nvSub',text:'Desde el '+(fecha(r.desde)||'día de hoy')+', las facturas nuevas de tus ventas tienen validez fiscal ante el SAT y se pueden mandar a tus clientes.'}));
    if(f.puede_editar){
     const volver=el('button',{type:'button',class:'nvBtn'},'Volver a modo pruebas');
     volver.addEventListener('click',async()=>{
      if(!await (window.nConfirma||confirm)('¿Volver a modo pruebas? Las facturas nuevas saldrán sin validez fiscal. Las que ya timbraste siguen vigentes.'))return;
      volver.disabled=true;msg.replaceChildren();
      try{await llamar(getContext,{accion:'volver_a_pruebas'});st.flash={texto:'Listo, las facturas nuevas vuelven a salir en modo pruebas.'};await cargar(true);dibuja();}
      catch(e){msg.replaceChildren(el('p',{class:'nvMsg error',role:'alert',text:e.message}));volver.disabled=false;}
     });
     caja.append(el('div',{class:'nvAcciones'},volver),msg);
    }
    return caja;
   }
   if(!f.puede_editar){caja.append(el('p',{class:'nvSub',text:'Hoy tus facturas salen en modo pruebas, sin validez fiscal. El dueño o el administrador puede activar la facturación real aquí.'}));return caja;}
   if(!f.autoservicio){caja.append(el('p',{class:'nvSub',text:'Esta conexión la administra Nuvoor. Para facturar en real, avísale a Nuvoor.'}));return caja;}
   if(!r.disponible){caja.append(el('p',{class:'nvSub',text:'Hoy tus facturas salen en modo pruebas, sin validez fiscal. Nuvoor está terminando de encender la facturación real; cuando esté lista, aquí podrás activarla con un clic.'}));return caja;}
   const dias=typeof f.dias_para_vencer==='number'?f.dias_para_vencer:null;
   if(dias!=null&&dias<0){caja.append(el('p',{class:'nvMsg error',role:'alert',text:'Renueva tus sellos digitales para poder activar la facturación real.'}));return caja;}
   const ok=el('input',{type:'checkbox',id:'nvRealOk'});
   const act=el('button',{type:'button',class:'nvBtn pri',disabled:true},ico('rayo'),'Activar facturación real');
   ok.addEventListener('change',()=>{act.disabled=!ok.checked;});
   act.addEventListener('click',async()=>{
    if(!ok.checked)return;
    act.disabled=ok.disabled=true;act.replaceChildren(el('span',{class:'nvGira'}),'Activando…');msg.replaceChildren();
    try{await llamar(getContext,{accion:'activar_real',confirmo:true});st.flash={texto:'Listo, la facturación real quedó activa. Las facturas nuevas de tus ventas tendrán validez fiscal ante el SAT.'};await cargar(true);dibuja();}
    catch(e){msg.replaceChildren(el('p',{class:'nvMsg error',role:'alert',text:e.message}));act.disabled=ok.disabled=false;ok.checked&&(act.disabled=false);act.replaceChildren(ico('rayo'),'Activar facturación real');}
   });
   caja.append(
    el('p',{class:'nvSub',text:'Hoy tus facturas salen en modo pruebas, sin validez fiscal. Al activar la facturación real, cada factura nueva se timbra ante el SAT con tus sellos, usa un timbre de tu plan y sólo se puede cancelar, no borrar.'}),
    el('label',{class:'nvRealOk',for:'nvRealOk'},ok,el('span',{text:'Entiendo que las facturas nuevas tendrán validez fiscal ante el SAT.'})),
    el('div',{class:'nvAcciones'},act),msg);
   return caja;
  }

  // ----- Formulario en 2 columnas con vista previa en vivo -----
  function formulario(f,fija){
   const actualizando=!!f.conectado;
   const aviso=f.aviso&&f.aviso.version&&Array.isArray(f.aviso.secciones)?f.aviso:null;
   const uid=k=>'nvCsd_'+k+'_'+Math.random().toString(36).slice(2,7);
   const campo=(label,input,{icono,ayuda,ancho,sel}={})=>{input.id=input.id||uid('c');if(!sel)input.placeholder=' ';
    const caja=el('div',{class:'nvF'+(sel?' sel':'')},input,el('label',{for:input.id,text:label}),icono?ico(icono,'nvFIco'):null);
    return {caja,nodo:el('div',{class:ancho?'ancho':''},caja,ayuda||null)};};
   const msg=el('div',{'aria-live':'polite'});
   const error=t=>{msg.replaceChildren(el('p',{class:'nvMsg error',role:'alert',text:t}));};
   // 1 · Identidad fiscal
   const rfc=el('input',{type:'text',class:'nvMay',maxLength:13,autocomplete:'off',spellcheck:false,value:tx(f.rfc)});
   const razon=el('input',{type:'text',class:'nvMay',maxLength:254,autocomplete:'organization',value:tx(f.razon)});
   const regimen=el('select',{});
   const cp=el('input',{type:'text',inputMode:'numeric',maxLength:5,autocomplete:'postal-code',value:tx(f.cp)});
   const serie=el('input',{type:'text',class:'nvMay',maxLength:10,value:tx(f.serie_cfdi,'A')});
   const folio=el('input',{type:'number',min:1,step:1,inputMode:'numeric',value:tx(f.folio_cfdi,'1')});
   const chip=el('span',{class:'nvChip','aria-live':'polite'});
   const cRfc=campo('RFC',rfc,{icono:'id',ayuda:chip}),cRaz=campo('Razón social',razon,{ayuda:el('p',{class:'nvAyuda',text:'Como en tu Constancia de Situación Fiscal, sin "S.A. de C.V.".'})}),
    cReg=campo('Régimen fiscal',regimen,{sel:true,ancho:true}),cCp=campo('C.P. de expedición',cp),
    cSer=campo('Serie',serie,{ayuda:el('p',{class:'nvAyuda',text:'Letras o números. Ejemplo: A'})}),cFol=campo('Siguiente folio',folio,{ayuda:el('p',{class:'nvAyuda',text:'No puede ser menor al último que usaste.'})});
   const llenaRegimen=()=>{
    const tipo=persona(rfc.value.trim()),actual=regimen.value||f.regimen||'';
    regimen.replaceChildren(el('option',{value:'',text:'Elige tu régimen'}));
    for(const[k,[n,m,fi]]of Object.entries(REGIMENES)){if(tipo==='moral'&&!m||tipo==='fisica'&&!fi)continue;regimen.append(el('option',{value:k,text:k+' · '+n}));}
    regimen.value=[...regimen.options].some(o=>o.value===actual)?actual:'';
   };
   // Lo capturado se conserva: si aún no hay emisor, se parte de lo que ya se guardó en Datos fiscales del negocio.
   if(!tx(f.rfc)&&typeof P!=='undefined'&&P&&P.empresa){const E=P.empresa;if(E.rfc)rfc.value=String(E.rfc).toUpperCase();if(E.razon)razon.value=E.razon;if(E.cpFiscal)cp.value=E.cpFiscal;if(E.regimen)regimen.append(el('option',{value:E.regimen,text:E.regimen}));if(E.regimen)regimen.value=E.regimen;if(E.serie)serie.value=E.serie;if(E.folioFactura)folio.value=E.folioFactura;}
   llenaRegimen();
   // 2 · Bóveda CSD
   const archivos={cer:null,key:null},info={cer:null,error:''};
   const res=el('div',{'aria-live':'polite',style:'flex:1;min-width:200px'});
   const zona=(ext,titulo,ayuda)=>{
    const input=el('input',{type:'file',accept:'.'+ext,'aria-label':titulo+' (.'+ext+')'});
    const t=el('span',{class:'nvDT',text:titulo}),sub=el('span',{class:'nvDS',text:ayuda});
    const quita=el('button',{type:'button',class:'nvQuita',text:'Quitar',hidden:true});
    const icono=ico('sube','nvSube');
    const caja=el('label',{class:'nvDrop'},icono,el('span',{class:'nvExt',text:'.'+ext.toUpperCase()}),t,sub,input,quita);
    const pon=a=>{
     if(a&&!new RegExp('\\.'+ext+'$','i').test(a.name)){error('Ese archivo no es un .'+ext+'. Suelta el archivo .'+ext+' de tus sellos.');return;}
     if(a&&a.size>64*1024){error('Ese archivo es demasiado grande para ser un .'+ext+' del SAT.');return;}
     archivos[ext]=a||null;caja.classList.toggle('lleno',!!a);quita.hidden=!a;
     t.textContent=a?a.name:titulo;sub.textContent=a?(a.size/1024).toFixed(1)+' KB · listo':ayuda;
     icono.innerHTML=a?ICO.ok:ICO.sube;
     if(ext==='cer'){info.cer=null;info.error='';res.replaceChildren();}
     msg.replaceChildren();refresca();
    };
    input.addEventListener('change',()=>pon(input.files?.[0]));
    quita.addEventListener('click',e=>{e.preventDefault();input.value='';pon(null);});
    ['dragenter','dragover'].forEach(n=>caja.addEventListener(n,e=>{e.preventDefault();caja.classList.add('sobre');}));
    ['dragleave','drop'].forEach(n=>caja.addEventListener(n,e=>{e.preventDefault();caja.classList.remove('sobre');}));
    caja.addEventListener('drop',e=>{const a=e.dataTransfer?.files?.[0];if(a)pon(a);});
    return {caja,limpia:()=>{input.value='';pon(null);}};
   };
   const zCer=zona('cer','Certificado','Arrastra tu .cer o haz clic'),zKey=zona('key','Llave privada','Arrastra tu .key o haz clic');
   const clave=el('input',{type:'password',autocomplete:'off',spellcheck:false,maxLength:256});
   const cClave=campo('Contraseña de la llave privada',clave);
   const ver=el('button',{type:'button',class:'nvVer','aria-pressed':'false','aria-label':'Mostrar contraseña',html:ICO.ojo});
   cClave.caja.append(ver);
   ver.addEventListener('click',()=>{const m=clave.type==='password';clave.type=m?'text':'password';ver.setAttribute('aria-pressed',String(m));ver.setAttribute('aria-label',m?'Ocultar contraseña':'Mostrar contraseña');});
   const validar=el('button',{type:'button',class:'nvBtn chico'},ico('escudo'),'Validar sellos');
   validar.addEventListener('click',async()=>{
    res.replaceChildren();
    if(!archivos.cer||!archivos.key)return res.replaceChildren(el('div',{class:'nvRes mal',role:'alert',text:'Carga los dos archivos: el .cer y el .key.'}));
    try{
     const i=leeCer(new Uint8Array(await archivos.cer.arrayBuffer()));const k=new Uint8Array(await archivos.key.slice(0,40).arrayBuffer());
     const R=rfc.value.trim(),ahora=new Date();
     let mal='';
     if(i.esFiel)mal='Ese certificado es de tu e.firma (FIEL). Usa tus sellos digitales (CSD).';
     else if(i.hasta<=ahora)mal='Ese certificado venció el '+fecha(i.hasta)+'. Tramita unos sellos nuevos en el SAT.';
     else if(i.rfc&&RFC_OK.test(R)&&i.rfc!==R)mal='Esos sellos son del RFC '+i.rfc+' y escribiste '+R+'.';
     else if(k[0]!==0x30&&!new TextDecoder('latin1').decode(k).startsWith('-----BEGIN'))mal='No pudimos leer el .key. Sube el archivo original que te dio el SAT.';
     info.cer=mal?null:i;info.error=mal;
     if(!mal&&!RFC_OK.test(R)&&i.rfc){rfc.value=i.rfc;llenaRegimen();}
     res.replaceChildren(mal?el('div',{class:'nvRes mal',role:'alert',text:mal}):el('div',{class:'nvRes ok',role:'status'},ico('ok'),el('span',{text:'Sello CSD de '+(i.rfc||'tu RFC')+' · No. '+i.numero+' · vigente hasta '+fecha(i.hasta)+'. La contraseña la comprueba el PAC al activar.'})));
    }catch(_){info.cer=null;info.error='No se pudo leer el .cer.';res.replaceChildren(el('div',{class:'nvRes mal',role:'alert',text:'No pudimos leer el .cer. Sube el archivo original que te dio el SAT.'}));}
    refresca();
   });
   // 3 · Aviso y activación
   const acepta=el('input',{type:'checkbox'});
   const detalles=aviso?el('details',{class:'nvAviso'},el('summary',{},ico('doc'),el('span',{text:aviso.titulo}),aviso.borrador?el('span',{class:'nvBadge borr',text:'Borrador'}):null),
    el('div',{class:'nvTexto',tabIndex:0,'aria-label':'Texto del aviso'},...aviso.secciones.flatMap(s=>[el('h5',{text:s.titulo}),...s.parrafos.map(p=>el('p',{text:p}))]))):null;
   const casilla=el('label',{class:'nvAcepta'},acepta,el('span',{text:aviso?aviso.casilla:'He leído y acepto el Aviso de Privacidad y los términos de uso de Sellos Digitales'}));
   const pasos=el('ul',{class:'nvPasos',hidden:true},el('li',{text:'Registrando tu aceptación'}),el('li',{text:'Generando tu constancia PDF'}),el('li',{text:'Conectando tus sellos con Facturapi'}));
   const enviar=el('button',{type:'button',class:'nvBtn pri'});
   const cancelar=actualizando?el('button',{type:'button',class:'nvBtn',text:'Cancelar'}):null;
   cancelar?.addEventListener('click',()=>{st.editando=false;dibuja();});

   // Vista previa en vivo
   const pv={folio:el('span',{class:'nvFolio'}),razon:el('p',{class:'nvRazon'}),rfc:el('dd'),reg:el('dd'),cp:el('dd'),tipo:el('dd'),sello:el('div',{class:'nvSello'}),selloT:el('b'),selloS:el('small')};
   pv.sello.append(el('div',{class:'nvQr','aria-hidden':'true'}),el('div',{},el('small',{text:'Sello digital (CSD)'}),pv.selloT,pv.selloS));
   const vista=el('aside',{class:'nvPrev','aria-label':'Vista previa del encabezado de tus facturas'},
    el('p',{class:'nvPrevT'},el('span',{class:'nvPulso'}),'Vista previa en vivo'),
    el('div',{class:'nvCred'},
     el('div',{class:'nvCredTop'},el('small',{text:'Factura electrónica'}),el('b',{text:'CFDI 4.0 · Ingreso'}),pv.folio),
     el('div',{class:'nvCredB'},el('span',{class:'nvK',text:'Emisor'}),pv.razon,
      el('dl',{},el('dt',{text:'RFC'}),pv.rfc,el('dt',{text:'Tipo'}),pv.tipo,el('dt',{text:'Régimen'}),pv.reg,el('dt',{text:'Lugar de exp.'}),pv.cp),pv.sello),
     el('div',{class:'nvCredPie'},el('span',{text:f.ambiente==='live'?'Producción SAT':'Modo Pruebas · sin validez fiscal'}),el('span',{text:'Nuvoor'}))),
    el('p',{class:'nvNota',text:'Así aparecerá el encabezado de tus facturas CFDI 4.0.'}));
   const pon=(n,v,vacio)=>{n.textContent=v||vacio;n.classList.toggle('nvVacio',!v);};

   const lee=()=>({R:rfc.value.trim(),Z:razon.value.trim().replace(/\s+/g,' '),G:regimen.value,P:cp.value.trim(),S:serie.value.trim(),N:Number(folio.value)});
   const datosOk=d=>RFC_OK.test(d.R)&&d.Z.length>=3&&!SOCIETARIO.test(d.Z)&&!!d.G&&/^\d{5}$/.test(d.P)&&/^[A-Z0-9]{1,10}$/.test(d.S)&&Number.isInteger(d.N)&&d.N>=1;
   let card1,card2,card3;
   function refresca(){
    if(!card3)return;
    const d=lee(),tipo=persona(d.R);
    chip.replaceChildren(...(tipo?[ico('id'),tipo==='moral'?'Persona Moral · 12 caracteres':'Persona Física · 13 caracteres']:[]));chip.classList.toggle('ver',!!tipo);
    cRfc.caja.classList.toggle('bien',!!tipo);cRfc.caja.classList.toggle('malo',d.R.length>=12&&!tipo);
    cRaz.caja.classList.toggle('malo',SOCIETARIO.test(d.Z));
    pon(pv.razon,d.Z,'Tu razón social');pon(pv.rfc,d.R,'XAXX010101000');pon(pv.tipo,tipo==='moral'?'Persona Moral':tipo==='fisica'?'Persona Física':'','Se detecta con tu RFC');
    pon(pv.reg,d.G&&REGIMENES[d.G]?d.G+' · '+REGIMENES[d.G][0]:'','Elige tu régimen');pon(pv.cp,d.P,'00000');
    pv.folio.textContent=(d.S||'A')+'-'+(Number.isInteger(d.N)&&d.N>0?d.N:1);
    const ci=info.cer,yaCargado=actualizando&&!archivos.cer&&f.csd_vigencia_hasta;
    pv.sello.classList.toggle('ok',!!ci||!!yaCargado);
    pv.selloT.textContent=ci?'No. '+ci.numero:archivos.cer?'Por validar':yaCargado?'Sello cargado':'Pendiente';
    pv.selloS.textContent=ci?'Vigente hasta '+fecha(ci.hasta):archivos.cer?'Pulsa «Validar sellos»':yaCargado?'Vigente hasta '+fecha(f.csd_vigencia_hasta):'Carga tu .cer y tu .key';
    const conSellos=!!(archivos.cer||archivos.key||clave.value);
    const boveda=!!(archivos.cer&&archivos.key&&clave.value.length>0&&!info.error);
    const necesitaAviso=!actualizando||conSellos;
    fija([datosOk(d),actualizando&&!conSellos?true:boveda,false]);
    card1.classList.toggle('activa',!datosOk(d));card2.classList.toggle('activa',datosOk(d)&&necesitaAviso&&!boveda);card3.classList.toggle('activa',datosOk(d)&&(boveda||!necesitaAviso));
    casilla.classList.toggle('bloq',!necesitaAviso||!aviso);acepta.disabled=!necesitaAviso||!aviso;if(!necesitaAviso)acepta.checked=false;
    if(detalles)detalles.hidden=!necesitaAviso;
    const listo=datosOk(d)&&(necesitaAviso?boveda&&acepta.checked&&!!aviso&&aviso.listo!==false:true)&&f.disponible!==false;
    enviar.disabled=!listo||enviar.dataset.ocupado==='1';
    if(enviar.dataset.ocupado!=='1')enviar.replaceChildren(ico(actualizando?'escudo':'rayo'),actualizando?(conSellos?'Renovar sellos':'Guardar cambios'):'Activar Facturación Electrónica');
   }
   [rfc,razon,cp,serie,folio,clave].forEach(i=>i.addEventListener('input',refresca));
   [regimen,acepta].forEach(i=>i.addEventListener('change',refresca));
   rfc.addEventListener('input',()=>{const p=rfc.selectionStart;rfc.value=rfc.value.toUpperCase().replace(/[^A-ZÑ&0-9]/g,'');try{rfc.setSelectionRange(p,p);}catch(_){}llenaRegimen();if(info.cer&&info.cer.rfc&&rfc.value!==info.cer.rfc){info.cer=null;res.replaceChildren();}refresca();});
   razon.addEventListener('input',()=>{const p=razon.selectionStart;razon.value=razon.value.toUpperCase();try{razon.setSelectionRange(p,p);}catch(_){}refresca();});
   cp.addEventListener('input',()=>{cp.value=cp.value.replace(/\D/g,'').slice(0,5);refresca();});
   serie.addEventListener('input',()=>{serie.value=serie.value.toUpperCase().replace(/[^A-Z0-9]/g,'');refresca();});

   const paso=(i,estado)=>{pasos.children[i].className=estado||'';};
   enviar.addEventListener('click',async()=>{
    const d=lee();
    if(!RFC_OK.test(d.R))return error('Revisa el RFC: son 12 caracteres para empresas y 13 para personas físicas.'),rfc.focus();
    if(d.Z.length<3)return error('Escribe tu razón social como aparece en tu Constancia de Situación Fiscal.'),razon.focus();
    if(SOCIETARIO.test(d.Z))return error('Escribe la razón social sin el régimen societario: quita "S.A. de C.V.", "S. de R.L.", etc.'),razon.focus();
    if(!d.G)return error('Elige tu régimen fiscal.'),regimen.focus();
    if(!/^\d{5}$/.test(d.P))return error('El código postal de expedición son 5 números.'),cp.focus();
    if(!/^[A-Z0-9]{1,10}$/.test(d.S))return error('La serie va en letras o números, sin espacios (ejemplo: A).'),serie.focus();
    if(!Number.isInteger(d.N)||d.N<1)return error('El siguiente folio debe ser un número entero desde 1.'),folio.focus();
    const ca=archivos.cer,ka=archivos.key,pw=clave.value,algo=!!(ca||ka||pw);
    if((!actualizando||algo)&&(!ca||!ka||!pw))return error(actualizando?'Para renovar tus sellos carga el .cer, el .key y escribe la contraseña de la llave privada.':'Carga tu .cer, tu .key y escribe la contraseña de la llave privada.');
    if(algo&&(!aviso||!acepta.checked))return error('Lee y acepta el Aviso de Privacidad y los términos de uso de Sellos Digitales.');
    const fd=new FormData();
    fd.set('rfc',d.R);fd.set('razon_social',d.Z);fd.set('regimen',d.G);fd.set('cp',d.P);fd.set('serie',d.S);fd.set('folio',String(d.N));
    enviar.dataset.ocupado='1';enviar.disabled=true;if(cancelar)cancelar.disabled=true;
    enviar.replaceChildren(el('span',{class:'nvGira'}),algo?'Activando…':'Guardando…');msg.replaceChildren();
    try{
     if(algo){
      pasos.hidden=false;[0,1,2].forEach(i=>paso(i,''));
      // 1) La base registra quién acepta, con la hora del servidor. Si sólo falló la contraseña, se reusa.
      paso(0,'va');
      const vigente=st.aceptacion&&st.aceptacion.version===aviso.version&&st.aceptacion.rfc===d.R&&Date.now()-new Date(st.aceptacion.aceptado_en).getTime()<100*60000;
      if(!vigente){const r=await llamar(getContext,{accion:'aceptar',version:aviso.version,hash:aviso.hash,rfc:d.R,razon:d.Z});st.aceptacion=r.aceptacion;st.constancia=null;}
      paso(0,'listo');
      // 2) Constancia PDF con pdf-lib.
      paso(1,'va');
      if(!st.constancia){try{st.constancia=await armaPdf(aviso,st.aceptacion,{negocio:f.negocio,rfc:d.R,razon:d.Z,regimen:d.G});}catch(_){throw new ErrorLlamada('No se pudo generar la constancia PDF. Revisa tu internet y vuelve a intentar.',0);}}
      paso(1,'listo');
      fd.set('cer',ca,'certificado.cer');fd.set('key',ka,'llave.key');fd.set('password',pw);
      fd.set('aceptacion_id',st.aceptacion.id);fd.set('aceptacion_pdf',st.constancia,'constancia.pdf');
      paso(2,'va');
     }
     const r=await llamar(getContext,fd);
     if(algo)paso(2,'listo');
     const constancia=algo?st.constancia:null;
     clave.value='';zCer.limpia();zKey.limpia();
     if(constancia){if(st.flashPdf)URL.revokeObjectURL(st.flashPdf);st.flashPdf=URL.createObjectURL(constancia);}
     st.flash={texto:algo?(actualizando?'Listo, tus sellos quedaron renovados.':'Listo, tu facturación electrónica quedó activa. Ya puedes emitir un timbre de prueba.')+' Tu constancia quedó en el expediente de tu negocio.':'Listo, tus cambios quedaron guardados.',pdf:constancia?st.flashPdf:null};
     st.aceptacion=null;st.constancia=null;
     st.ficha={...(st.ficha||{}),...(r.ficha||{})};st.editando=false;dibuja();
     cargar(true);
    }catch(e){
     const i=[...pasos.children].findIndex(li=>li.className==='va');if(i>=0)paso(i,'');
     error(e.status===401?'Tu sesión ya no está vigente. Vuelve a entrar e intenta de nuevo.':e.message);
     if(/aviso/i.test(e.message)){st.aceptacion=null;st.constancia=null;}
     clave.value='';delete enviar.dataset.ocupado;if(cancelar)cancelar.disabled=false;refresca();
    }
   });

   const guardaEstado=el('span',{class:'nvSub',role:'status','aria-live':'polite'});
   const guardaBtn=el('button',{type:'button',class:'nvBtn chico'},ico('ok'),'Guardar datos');
   const guardaFila=el('div',{style:'display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin-top:16px'},guardaBtn,guardaEstado);
   guardaBtn.addEventListener('click',()=>{
    if(typeof P==='undefined'||!P||!P.empresa||typeof persist!=='function'){guardaEstado.textContent='Aquí no se pudo guardar. Se guardan al activar.';return;}
    const E=P.empresa;E.rfc=rfc.value.trim().toUpperCase();E.razon=razon.value.trim();E.cpFiscal=cp.value.trim();if(regimen.value)E.regimen=regimen.value;E.serie=serie.value.trim().toUpperCase()||E.serie;E.folioFactura=Number(folio.value)||E.folioFactura;
    try{persist();guardaEstado.textContent='✓ Guardado. Estos datos ya aparecen en tus datos fiscales; tus sellos y contraseña nunca se guardan.';if(typeof toast==='function')toast('Datos fiscales guardados');}
    catch(e){guardaEstado.textContent='No se pudo guardar. Intenta de nuevo.';}
   });
   const avisos=[];
   if(f.disponible===false)avisos.push(el('p',{class:'nvMsg info',role:'status',style:'margin:0 0 14px',text:'La conexión de Nuvoor con Facturapi todavía no está lista. Puedes capturar tus datos, pero aún no se podrán activar.'}));
   if(!aviso||aviso.listo===false)avisos.push(el('p',{class:'nvMsg warn',role:'status',style:'margin:0 0 14px',text:'Falta que Nuvoor publique el Aviso de Privacidad para sellos digitales. Por ahora no se pueden cargar sellos.'}));
   card1=el('div',{class:'nvCard'},
    el('div',{class:'nvCardT'},el('span',{class:'nvIco',html:ICO.id}),el('div',{},el('h4',{text:'1 · Identidad fiscal'}),el('p',{text:'Tal como aparece en tu Constancia de Situación Fiscal.'}))),
    el('div',{class:'nvGrid'},cRfc.nodo,cCp.nodo,el('div',{class:'ancho'},cRaz.nodo),cReg.nodo),
    el('p',{class:'nvSep',text:'Folios de tus facturas'}),
    el('div',{class:'nvGrid'},cSer.nodo,cFol.nodo),
    guardaFila);
   card2=el('div',{class:'nvCard'},
    el('div',{class:'nvCardT'},el('span',{class:'nvIco',html:ICO.candado}),el('div',{},el('h4',{text:'2 · Bóveda CSD'}),el('p',{text:actualizando?'Carga tus sellos sólo si vas a renovarlos. Si sólo cambias datos o folios, déjalo vacío.':'Tus sellos digitales del SAT (no los de tu e.firma).'}))),
    el('div',{class:'nvDrops'},zCer.caja,zKey.caja),
    el('div',{class:'nvClave'},cClave.caja),
    el('div',{class:'nvValida'},validar,res),
    el('p',{class:'nvAyuda',style:'margin:12px 0 0;line-height:1.5'},el('b',{text:'¿Dónde consigo mis sellos y la contraseña? '}),'El .cer y el .key los obtienes gratis en el SAT con tu e.firma: generas la solicitud con el programa Certifica (ahí creas la contraseña de la llave privada) y descargas el .cer en CertiSAT Web. El SAT no guarda esa contraseña ni la puede recuperar: si la perdiste, tramita sellos nuevos. ',el('a',{href:'https://www.sat.gob.mx/gobmx/Paginas/SAT-07-010.html',target:'_blank',rel:'noopener noreferrer',text:'Ver el trámite oficial del SAT ↗',style:'font-weight:700;white-space:nowrap'})),
    el('p',{class:'nvSeguro'},ico('candado'),el('span',{text:'Tus archivos y tu contraseña viajan cifrados directo a Facturapi, el proveedor autorizado por el SAT para timbrar. Nuvoor no guarda tus llaves privadas ni tu contraseña.'})));
   card3=el('div',{class:'nvCard'},
    el('div',{class:'nvCardT'},el('span',{class:'nvIco',html:ICO.escudo}),el('div',{},el('h4',{text:'3 · Activación'}),el('p',{text:'Lee el aviso, acéptalo y activa. Guardamos una constancia PDF en tu expediente.'}))),
    detalles,casilla,
    el('div',{class:'nvAcciones'},enviar,cancelar),pasos,msg);
   const cols=el('div',{class:'nvCols'},el('div',{},...avisos,card1,card2,card3),vista);
   refresca();
   return [cols];
  }

  // Carga cuando la tarjeta se ve (las apps la montan antes de tener sesión).
  if(window.IntersectionObserver){new IntersectionObserver(es=>{if(es.some(x=>x.isIntersecting))cargar(false);}).observe(root);}
  else setTimeout(()=>cargar(false),0);
 }
 F.emisor=emisor;F.emisorAutoservicio=true;
 F._emisorCfdi={leeCer,armaPdf,winAnsi};
})();
