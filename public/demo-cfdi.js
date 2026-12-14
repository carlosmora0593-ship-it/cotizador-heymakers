/* Nuvoor · Modo Demo · facturación CFDI 4.0 hipotética.
   Simula `configurar-emisor-cfdi` y `facturacion-ventas`. No habla con Facturapi ni con el SAT:
   los sellos, el UUID y el PDF son de demostración y llevan la marca de agua DOCUMENTO DE DEMOSTRACIÓN. */
(function(){
'use strict';
if(window.__demoCfdi)return;
const cs=document.currentScript;
const BASE=cs&&cs.src?cs.src.replace(/[^\/]*$/,''):location.origin+'/';
const RFC_DEMO='NME210315K82',RAZON_DEMO='NEGOCIO MORELIA EXPRESS',CP_DEMO='58000',REG_DEMO='601';
const uuid=()=>(crypto.randomUUID?crypto.randomUUID():'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.random()*16|0;return(c==='x'?r:(r&3|8)).toString(16);}));
const ahora=()=>new Date().toISOString();
const dinero=n=>'$'+Number(n||0).toLocaleString('es-MX',{minimumFractionDigits:2,maximumFractionDigits:2});

/* ---------- Aviso de privacidad de demostración ---------- */
const AVISO={
  version:'demo-2026-12',hash:'d3m0'+'a1b2c3d4e5f60718293a4b5c6d7e8f90112233445566778899aabbccddeeff00'.slice(0,60),
  titulo:'Aviso de Privacidad y Términos de Uso de Sellos Digitales (demostración)',borrador:false,listo:true,
  casilla:'He leído y acepto el Aviso de Privacidad y los términos de uso de Sellos Digitales.',
  secciones:[
    {titulo:'1. Qué son tus sellos digitales',parrafos:['El Certificado de Sello Digital (CSD) y su llave privada sirven para firmar tus facturas. Son distintos de tu e.firma (FIEL).','En esta demostración los archivos son de prueba y no pertenecen a ningún contribuyente real.']},
    {titulo:'2. Qué hace Nuvoor con ellos',parrafos:['Nuvoor entrega tus sellos al proveedor de timbrado únicamente para firmar los comprobantes que tú emitas. No los guarda en el navegador ni los muestra después.','Aquí no se envía nada a ningún servidor: todo ocurre en la memoria de este navegador.']},
    {titulo:'3. Tu constancia',parrafos:['Al aceptar se genera una constancia en PDF con la fecha, la hora y la versión de este texto, que queda en el expediente de tu negocio.']}
  ]
};
const REG_NOMBRES={'601':'General de Ley Personas Morales','612':'Personas Físicas con Actividades Empresariales'};

/* ---------- Ficha del emisor ---------- */
function ficha(cfg,neg){
  const e=cfg&&cfg.emisor,f={
    puede_editar:true,disponible:true,negocio:neg&&neg.nombre||'Mi negocio',ambiente:'test',autoservicio:true,
    serie_cfdi:e?e.serie:'A',folio_cfdi:e?e.folio:1,aviso:Object.assign({},AVISO)
  };
  if(!e)return Object.assign(f,{conectado:false});
  const hasta=new Date(Date.now()+4*365*864e5);
  return Object.assign(f,{conectado:true,rfc:e.rfc,razon:e.razon,regimen:e.regimen,cp:e.cp,
    csd_vigencia_desde:new Date(Date.now()-864e5).toISOString(),csd_vigencia_hasta:hasta.toISOString(),dias_para_vencer:Math.round((hasta-Date.now())/864e5),
    comprobado:e.activado,timbres:{incluye:50,restantes:50-(cfg.timbrados||0),saldo:0},
    aviso:Object.assign({},AVISO,{aceptado_en:e.aceptado_en,correo:cfg.usuario.email,pdf_path:null})});
}

/* ---------- pdf-lib bajo demanda ---------- */
let libP=null;
function pdfLib(){
  if(window.PDFLib)return Promise.resolve(window.PDFLib);
  if(libP)return libP;
  libP=new Promise((ok,mal)=>{const s=document.createElement('script');s.src=BASE+'vendor/pdf-lib-1.17.1.min.js';s.onload=()=>window.PDFLib?ok(window.PDFLib):mal(Error('pdf-lib'));s.onerror=()=>{libP=null;mal(Error('pdf-lib'));};document.head.append(s);});
  return libP;
}
const w=s=>String(s==null?'':s).normalize('NFC').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/[–—]/g,'-').replace(/…/g,'...').replace(/[^\x20-\x7E -ÿ]/g,'?');
function hash(s){let h=2166136261;for(const c of String(s)){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return h>>>0;}
function aleatorio(sem){let x=hash(sem)||1;return()=>{x^=x<<13;x>>>=0;x^=x>>>17;x^=x<<5;x>>>=0;return x/4294967296;};}
function cadena(sem,n){const r=aleatorio(sem),A='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';let s='';for(let i=0;i<n;i++)s+=A[(r()*A.length)|0];return s;}

/* ---------- Datos de la venta (se busca lo que haya cobrado el POS; si no, un consumo de ejemplo) ---------- */
function buscaVenta(cfg,doc){
  let hallada=null;
  const visita=(o,d)=>{
    if(hallada||!o||typeof o!=='object'||d>4)return;
    if(!Array.isArray(o)&&(String(o.id)===String(doc)||String(o.folio)===String(doc))&&(o.total!=null||o.items||o.lineas||o.articulos||o.lines))hallada=o;
    else for(const k in o)visita(o[k],d+1);
  };
  try{
    const dbs=JSON.parse(localStorage.getItem('__d_db')||'{}');
    (dbs.documentos||[]).forEach(r=>{if(!hallada&&String(r.doc_id)===String(doc))hallada=r.cuerpo&&(r.cuerpo.venta||r.cuerpo);});
    for(let i=0;i<localStorage.length&&!hallada;i++){const k=localStorage.key(i);if(/^__d_/.test(k))continue;try{visita(JSON.parse(localStorage.getItem(k)),0);}catch(e){}}
  }catch(e){}
  const lista=hallada&&(hallada.items||hallada.lineas||hallada.articulos||hallada.lines||hallada.detalle);
  const cons=Array.isArray(lista)?lista.map(x=>({desc:x.nombre||x.name||x.concepto||x.desc||x.descripcion||'Artículo',cant:Number(x.cant||x.qty||x.cantidad||1)||1,pu:Number(x.precio||x.price||x.pu||x.unitario||0)||0})).filter(x=>x.desc):[];
  let total=Number(hallada&&(hallada.total||hallada.importe))||cons.reduce((s,x)=>s+x.cant*x.pu,0);
  if(!cons.length||!total){return {conceptos:[{desc:'Consumo de demostración',cant:1,pu:348/1.16}],total:348};}
  return {conceptos:cons.map(x=>({desc:x.desc,cant:x.cant,pu:x.pu/1.16})),total};
}

/* ---------- PDF de la factura de demostración ---------- */
async function pdfFactura(cfg,f){
  const {PDFDocument,StandardFonts,rgb,degrees}=await pdfLib();
  const doc=await PDFDocument.create(),fo=await doc.embedFont(StandardFonts.Helvetica),fb=await doc.embedFont(StandardFonts.HelveticaBold),fm=await doc.embedFont(StandardFonts.Courier);
  const W=612,H=792,M=40,p=doc.addPage([W,H]),tinta=rgb(.04,.055,.1),gris=rgb(.35,.4,.5),azul=rgb(.27,.35,.64),linea=rgb(.85,.88,.93);
  const t=(s,x,y,o)=>p.drawText(w(s),Object.assign({x,y,size:9,font:fo,color:tinta},o||{}));
  const dr=(s,x,y,o)=>{const sz=(o&&o.size)||9,f=(o&&o.font)||fo;t(s,x-f.widthOfTextAtSize(w(s),sz),y,o);};
  p.drawRectangle({x:0,y:H-78,width:W,height:78,color:tinta});
  t('NUVOOR',M,H-34,{font:fb,size:16,color:rgb(1,1,1)});t('Factura electrónica · CFDI 4.0',M,H-54,{size:10,color:rgb(.75,.8,.92)});
  dr('FACTURA',W-M,H-34,{font:fb,size:16,color:rgb(1,1,1)});dr('Serie '+f.serie+'  Folio '+f.folio,W-M,H-54,{size:10,color:rgb(.75,.8,.92)});
  let y=H-104;
  const bloque=(tit,filas,x,ancho)=>{t(tit,x,y,{font:fb,size:8,color:azul});let yy=y-13;filas.forEach(([a,b])=>{t(a,x,yy,{size:7.5,color:gris});t(b,x+68,yy,{size:8.5,font:fb});yy-=12;});return yy;};
  const e=cfg.emisor||{rfc:RFC_DEMO,razon:RAZON_DEMO,cp:CP_DEMO,regimen:REG_DEMO};
  const r=f.receptor||{};
  const y1=bloque('EMISOR',[['Razón social',e.razon],['RFC',e.rfc],['Régimen',e.regimen+' · '+(REG_NOMBRES[e.regimen]||'')],['Lugar de exp.',e.cp]],M,W/2-10);
  bloque('RECEPTOR',[['Nombre',r.razon||r.nombre||'PUBLICO EN GENERAL'],['RFC',r.rfc||'XAXX010101000'],['Uso CFDI',r.uso||'S01 · Sin efectos fiscales'],['C.P.',r.cp||e.cp]],W/2+10,W/2-10);
  y=Math.min(y1,y-70)-8;
  p.drawLine({start:{x:M,y},end:{x:W-M,y},thickness:.6,color:linea});y-=14;
  t('Fecha de emisión: '+new Date(f.fecha).toLocaleString('es-MX',{timeZone:'America/Mexico_City'}),M,y,{size:8.5});
  t('Método de pago: PUE · Forma: 01 Efectivo · Moneda: MXN',W/2+10,y,{size:8.5});y-=22;
  /* tabla */
  p.drawRectangle({x:M,y:y-4,width:W-2*M,height:17,color:rgb(.93,.95,.98)});
  t('Cant.',M+4,y,{font:fb,size:8});t('Clave',M+44,y,{font:fb,size:8});t('Descripción',M+110,y,{font:fb,size:8});dr('P. unitario',W-M-90,y,{font:fb,size:8});dr('Importe',W-M-4,y,{font:fb,size:8});y-=18;
  let sub=0;
  f.conceptos.slice(0,14).forEach(c=>{const imp=c.cant*c.pu;sub+=imp;t(String(c.cant),M+4,y);t('01010101',M+44,y,{font:fm,size:8});t(c.desc.slice(0,50),M+110,y);dr(dinero(c.pu),W-M-90,y);dr(dinero(imp),W-M-4,y);y-=14;p.drawLine({start:{x:M,y:y+9},end:{x:W-M,y:y+9},thickness:.3,color:linea});});
  const iva=sub*.16,total=sub+iva;y-=8;
  [['Subtotal',sub],['IVA 16%',iva],['Total',total]].forEach(([a,b],i)=>{t(a,W-M-170,y,{font:i===2?fb:fo,size:i===2?11:9});dr(dinero(b),W-M-4,y,{font:i===2?fb:fo,size:i===2?11:9});y-=i===2?0:14;});
  y-=26;
  /* QR y sellos */
  const lado=82,q=aleatorio(f.uuid_sat),N=25,cel=lado/N,x0=M,y0=y-lado;
  p.drawRectangle({x:x0-4,y:y0-4,width:lado+8,height:lado+8,borderColor:linea,borderWidth:.6});
  for(let i=0;i<N;i++)for(let j=0;j<N;j++){
    const buscador=(a,b)=>(a<7&&b<7)||(a<7&&b>=N-7)||(a>=N-7&&b<7);
    let on=q()>.5;
    if(buscador(i,j)){const a=i%(N-7+0)<7?i:i-(N-7),b=j<7?j:j-(N-7);const ii=i<7?i:i-(N-7),jj=j<7?j:j-(N-7);on=ii===0||ii===6||jj===0||jj===6||(ii>=2&&ii<=4&&jj>=2&&jj<=4);}
    if(on)p.drawRectangle({x:x0+j*cel,y:y0+lado-(i+1)*cel,width:cel,height:cel,color:tinta});
  }
  const xs=x0+lado+18;let ys=y-6;
  t('Folio fiscal (UUID)',xs,ys,{size:7,color:gris});ys-=10;t(f.uuid_sat.toUpperCase(),xs,ys,{font:fm,size:8.5});ys-=14;
  t('No. de certificado del emisor: 30001000000500003416   ·   Fecha de timbrado: '+new Date(f.fecha).toISOString().slice(0,19),xs,ys,{size:7,color:gris});ys-=14;
  t('Cadena original del complemento de certificación digital',xs,ys,{size:7,color:gris});ys-=10;
  const co='||1.1|'+f.uuid_sat+'|'+f.fecha+'|DEMO|'+cadena(f.uuid_sat+'co',60)+'||';
  for(let i=0;i<co.length;i+=88){t(co.slice(i,i+88),xs,ys,{font:fm,size:6});ys-=8;}
  y=y0-22;
  [['Sello digital del emisor',cadena(f.uuid_sat+'e',230)],['Sello digital del SAT',cadena(f.uuid_sat+'s',230)]].forEach(([a,b])=>{t(a,M,y,{size:7,color:gris});y-=9;for(let i=0;i<b.length;i+=118){t(b.slice(i,i+118),M,y,{font:fm,size:6});y-=8;}y-=6;});
  t('Este documento es una representación impresa de un CFDI de DEMOSTRACIÓN. No tiene validez fiscal.',M,48,{size:8,font:fb,color:rgb(.7,.15,.15)});
  t('Generado en el Modo Demo de Nuvoor · nada de esto se envió al SAT ni a un proveedor de timbrado.',M,36,{size:7.5,color:gris});
  /* marca de agua */
  p.drawText('DOCUMENTO DE DEMOSTRACION'.replace('CION','CIÓN'),{x:70,y:190,size:38,font:fb,color:rgb(.78,.1,.1),opacity:.16,rotate:degrees(35)});
  p.drawText('DOCUMENTO DE DEMOSTRACIÓN',{x:30,y:560,size:30,font:fb,color:rgb(.78,.1,.1),opacity:.1,rotate:degrees(35)});
  doc.setTitle('Factura de demostración '+f.serie+'-'+f.folio);doc.setSubject('DOCUMENTO DE DEMOSTRACIÓN');
  return doc.save();
}
function xmlFactura(cfg,f){
  const e=cfg.emisor||{rfc:RFC_DEMO,razon:RAZON_DEMO,regimen:REG_DEMO,cp:CP_DEMO},sub=f.conceptos.reduce((s,c)=>s+c.cant*c.pu,0);
  const x=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
  return '<?xml version="1.0" encoding="UTF-8"?>\n<!-- DOCUMENTO DE DEMOSTRACIÓN · sin validez fiscal -->\n<cfdi:Comprobante Version="4.0" Serie="'+x(f.serie)+'" Folio="'+x(f.folio)+'" Fecha="'+f.fecha.slice(0,19)+'" SubTotal="'+sub.toFixed(2)+'" Total="'+(sub*1.16).toFixed(2)+'" Moneda="MXN" TipoDeComprobante="I" LugarExpedicion="'+x(e.cp)+'">\n  <cfdi:Emisor Rfc="'+x(e.rfc)+'" Nombre="'+x(e.razon)+'" RegimenFiscal="'+x(e.regimen)+'"/>\n  <cfdi:Receptor Rfc="'+x((f.receptor&&f.receptor.rfc)||'XAXX010101000')+'" UsoCFDI="S01"/>\n  <cfdi:Conceptos>\n'+f.conceptos.map(c=>'    <cfdi:Concepto Cantidad="'+c.cant+'" Descripcion="'+x(c.desc)+'" ValorUnitario="'+c.pu.toFixed(2)+'"/>').join('\n')+'\n  </cfdi:Conceptos>\n  <cfdi:Complemento><tfd:TimbreFiscalDigital UUID="'+f.uuid_sat+'" SelloCFD="'+cadena(f.uuid_sat+'e',60)+'"/></cfdi:Complemento>\n</cfdi:Comprobante>\n';
}
const b64=u8=>{let s='';for(let i=0;i<u8.length;i+=0x8000)s+=String.fromCharCode.apply(null,u8.subarray(i,i+0x8000));return btoa(s);};

/* ---------- configurar-emisor-cfdi ---------- */
async function emisor(cfg,cuerpo,ctx){
  const neg=cfg.negocios[cfg.giro];
  if(typeof FormData!=='undefined'&&cuerpo instanceof FormData){
    const g=k=>String(cuerpo.get(k)||'');
    const ya=cfg.emisor||{};
    cfg.emisor={rfc:g('rfc')||ya.rfc,razon:g('razon_social')||ya.razon,regimen:g('regimen')||ya.regimen,cp:g('cp')||ya.cp,serie:g('serie')||ya.serie||'A',folio:Number(g('folio'))||ya.folio||1,
      activado:ahora(),aceptado_en:ya.aceptado_en||(cfg.aceptacion&&cfg.aceptacion.aceptado_en)||ahora()};
    ctx.guarda();return {datos:{ok:true,ficha:ficha(cfg,neg)}};
  }
  switch(cuerpo&&cuerpo.accion){
    case 'estado':return {datos:ficha(cfg,neg)};
    case 'aceptar':{
      const a={id:uuid(),version:cuerpo.version||AVISO.version,hash:cuerpo.hash||AVISO.hash,rfc:cuerpo.rfc,razon:cuerpo.razon,correo:cfg.usuario.email,aceptado_en:ahora(),negocio:neg.nombre,sello:'DEMO-'+cadena(cuerpo.rfc||'x',24)};
      cfg.aceptacion=a;ctx.guarda();return {datos:{ok:true,aceptacion:a}};
    }
    case 'prueba':{
      if(!cfg.emisor)return {status:409,error:'Primero activa tus sellos digitales.'};
      const f={uuid_sat:uuid(),serie:cfg.emisor.serie,folio:cfg.emisor.folio,fecha:ahora(),conceptos:[{desc:'Timbre de prueba',cant:1,pu:100}],receptor:null};
      const pdf=await pdfFactura(cfg,f);
      return {datos:{ok:true,serie:f.serie,folio:f.folio,uuid:f.uuid_sat,pdf_base64:b64(pdf)}};
    }
    default:return {status:400,error:'Acción no reconocida en la demo.'};
  }
}

/* ---------- facturacion-ventas ---------- */
async function ventas(cfg,cuerpo,ctx){
  const doc=String((cuerpo&&cuerpo.documento)||'');cfg.facturas=cfg.facturas||{};
  const em=cfg.emisor?{razon:cfg.emisor.razon,rfc:cfg.emisor.rfc}:null;
  const act=cuerpo&&cuerpo.accion;
  if(act==='estado')return {datos:{ok:true,emisor:em,factura:cfg.facturas[doc]||null}};
  if(act==='emitir'||act==='reintentar'){
    if(!cfg.emisor)return {status:409,error:'Emisor pendiente. Carga tus sellos en Ajustes → Facturación electrónica.'};
    if(!cfg.facturas[doc]){
      const v=buscaVenta(cfg,doc),folio=cfg.emisor.folio;
      cfg.facturas[doc]={estado:'timbrada',uuid_sat:uuid(),serie:cfg.emisor.serie,folio,fecha:ahora(),receptor:(cuerpo.receptor&&typeof cuerpo.receptor==='object')?cuerpo.receptor:null,conceptos:v.conceptos,total:v.total,demo:true};
      cfg.emisor.folio=folio+1;cfg.timbrados=(cfg.timbrados||0)+1;ctx.guarda();ctx.hito('factura');
    }
    return {datos:{ok:true,emisor:em,factura:cfg.facturas[doc]}};
  }
  if(act==='archivo'){
    const f=cfg.facturas[doc];if(!f)return {status:404,error:'Esa venta todavía no tiene factura.'};
    const raiz=String(window.CONFIG&&window.CONFIG.SUPABASE_URL||'https://demo.supabase.co').replace(/\/+$/,'');
    return {datos:{ok:true,url:raiz+'/storage/v1/object/sign/facturas-ventas/'+encodeURIComponent(doc)+'.'+(cuerpo.formato==='xml'?'xml':'pdf')+'?token=demo'}};
  }
  return {status:400,error:'Acción no reconocida en la demo.'};
}
async function archivo(cfg,ruta,ext){
  const doc=decodeURIComponent((ruta.match(/facturas-ventas\/([^\/]+)\.(pdf|xml)$/)||[])[1]||''),f=cfg&&cfg.facturas&&cfg.facturas[doc];
  if(!f)return new Blob(['Sin factura'],{type:'text/plain'});
  if(ext==='xml')return new Blob([xmlFactura(cfg,f)],{type:'application/xml'});
  return new Blob([await pdfFactura(cfg,f)],{type:'application/pdf'});
}

/* ---------- Sellos CSD de prueba (.cer / .key válidos en forma, sin valor fiscal) ---------- */
const der=(tag,c)=>{const n=c.length,l=n<128?[n]:n<256?[0x81,n]:[0x82,n>>8,n&255];return [tag,...l,...c];};
const cat=(...a)=>[].concat(...a);
const ascii=s=>Array.from(new TextEncoder().encode(s));
const OID=(...b)=>der(0x06,b);
function utc(d){const p=n=>String(n).padStart(2,'0');return der(0x17,ascii(p(d.getUTCFullYear()%100)+p(d.getUTCMonth()+1)+p(d.getUTCDate())+p(d.getUTCHours())+p(d.getUTCMinutes())+p(d.getUTCSeconds())+'Z'));}
function csd(rfc,razon){
  rfc=rfc||RFC_DEMO;razon=razon||RAZON_DEMO;
  const alg=der(0x30,cat(OID(0x2a,0x86,0x48,0x86,0xf7,0x0d,0x01,0x01,0x0b),[5,0]));
  const nombre=(oid,val)=>der(0x31,der(0x30,cat(OID(...oid),der(0x0c,ascii(val)))));
  const emisor=der(0x30,nombre([0x55,4,3],'AC DEMOSTRACION NUVOOR'));
  const suj=der(0x30,cat(nombre([0x55,4,3],razon),nombre([0x55,4,0x2d],rfc+' / DEMO010101HMNXXX00'),nombre([0x55,4,0x0b],'Matriz')));
  const desde=new Date(Date.now()-864e5),hasta=new Date(Date.now()+4*365*864e5);
  const spki=der(0x30,cat(der(0x30,cat(OID(0x2a,0x86,0x48,0x86,0xf7,0x0d,0x01,0x01,0x01),[5,0])),der(0x03,[0,...Array.from({length:40},(_,i)=>(i*37+11)&255)])));
  const tbs=der(0x30,cat(der(0xa0,[2,1,2]),der(2,ascii('30001000000500003416')),alg,emisor,der(0x30,cat(utc(desde),utc(hasta))),suj,spki));
  const cer=Uint8Array.from(der(0x30,cat(tbs,alg,der(0x03,[0,...Array.from({length:64},(_,i)=>(i*91+5)&255)]))));
  const key=Uint8Array.from(der(0x30,Array.from({length:96},(_,i)=>(i*53+7)&255)));
  return {cer:new File([cer],'CSD_Demo_'+rfc+'.cer',{type:'application/x-x509-ca-cert'}),key:new File([key],'CSD_Demo_'+rfc+'.key',{type:'application/octet-stream'}),password:'Demo12345',rfc,razon,cp:CP_DEMO,regimen:REG_DEMO};
}

window.__demoCfdi={ficha,emisor,ventas,archivo,csd,AVISO};
})();
