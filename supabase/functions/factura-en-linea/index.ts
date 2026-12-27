// Factura en línea (SQL 140): el cliente de un restaurante factura su ticket con el código que trae impreso.
// Es pública: no hay sesión. Lo que protege es el código (55 bits al azar), el freno por intentos y que nunca se
// enseña quién facturó ni nada del negocio que no esté en el papel. Las dos acciones del restaurante sí piden sesión.
// El candado para no facturar dos veces es el mismo de la caja y vive en la base; aquí no se decide.
import {prepararFiscalVenta,validarComprobante,receptorFiscal,centavos} from '../_shared/fiscal-ventas.ts';
import {crearPac,type PacAdapter} from '../_shared/pac.ts';
import {AUTOSERVICIO,llaveAutoservicio,realActivada} from '../_shared/emisor-cfdi.ts';
import {codigoValido,limpiaCodigo,motivoRechazo,resumenTicket,ticketParaFactura} from '../_shared/factura-linea.ts';
const SB=(Deno.env.get('SUPABASE_URL')||'').replace(/\/+$/,''),SERVICE=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'';
const cab={apikey:SERVICE,Authorization:'Bearer '+SERVICE,'Content-Type':'application/json'};
const CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type,apikey,x-client-info','Access-Control-Allow-Methods':'POST,OPTIONS'};
const respuesta=(status:number,data:any)=>new Response(JSON.stringify(data),{status,headers:{...CORS,'Content-Type':'application/json','Cache-Control':'no-store'}});
class Aviso extends Error{datos:any;status:number;constructor(datos:any,status=200){super(datos.error||datos.estado||'');this.datos=datos;this.status=status;}}
const amb=(a:any):'test'|'live'=>a==='live'?'live':'test';
const sinLlaves=(t:any)=>String(t||'').replace(/sk_(?:test|live|user)_[A-Za-z0-9_-]+/g,'[oculta]').slice(0,240);
const CORREO=/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const hex=async(b:ArrayBuffer|Uint8Array)=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',b as any))].map(x=>x.toString(16).padStart(2,'0')).join('');

async function rpc(name:string,data:any,token?:string){
 const r=await fetch(SB+'/rest/v1/rpc/'+name,{method:'POST',headers:token?{...cab,Authorization:'Bearer '+token}:cab,body:JSON.stringify(data),signal:AbortSignal.timeout(12000)});
 if(!r.ok){const d=await r.json().catch(()=>({}));const e:any=Error(String(d.message||'La base no respondió').slice(0,240));e.code=d.code;e.http=r.status;throw e;}
 return r.status===204?null:r.json();
}
// ---------- timbrador: la misma conexión que usa la caja ----------
async function pacDe(f:any){
 let key='';
 if(amb(f.ambiente)==='live'){
  if(!realActivada())throw Error('La facturación real está apagada');
  key=String(await rpc('fiscal_emisor_live_llave',{p_cuenta:f.cuenta_id,p_org:f.organizacion})||'');
  if(!key.startsWith('sk_live_'))throw Error('La conexión real de este negocio está incompleta');
 }else if(f.secreto_nombre===AUTOSERVICIO)key=await llaveAutoservicio(f.organizacion);
 else{if(!/^FACTURAPI_POS_PRUEBA(_[A-Z0-9_]{1,48})?$/.test(f.secreto_nombre))throw Error('Falta configurar el emisor');key=Deno.env.get(f.secreto_nombre)||'';if(!key.startsWith('sk_test_'))throw Error('La conexión de prueba está pendiente');}
 const pac=crearPac('facturapi',key),org=await pac.organizacion();
 if(org.id!==f.organizacion)throw Error('La conexión pertenece a otro emisor');
 return {pac,key};
}
const API='https://www.facturapi.io/v2/';
// La llave de idempotencia de Facturapi no repite la respuesta anterior: contesta 409. Por eso, antes de insistir, se busca.
async function buscaEmitida(key:string,f:any){
 const ext=String(f.solicitud?.external_id||'');if(!ext)return null;
 const r=await fetch(API+'invoices?'+new URLSearchParams({external_id:ext,limit:'10'}),{headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error('El timbrador no contestó');
 const d=await r.json();return (d.data||[]).find((x:any)=>x.external_id===ext&&['valid','pending'].includes(x.status))||null;
}
async function emite(key:string,f:any){
 const r=await fetch(API+'invoices',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','Accept-Language':'es'},body:JSON.stringify(f.solicitud),signal:AbortSignal.timeout(25000)});
 const d=await r.json().catch(()=>({}));
 if(r.ok)return d;
 const m=motivoRechazo(r.status,d);
 if(m.ocupada){const ya=await buscaEmitida(key,f);if(ya)return ya;throw Error('El timbrador sigue trabajando con esta factura');}
 if(m.definitivo){const e:any=Error(m.mensaje||'El SAT no aceptó los datos');e.rechazo=m;throw e;}
 throw Error('El timbrador no completó la factura. '+sinLlaves(m.mensaje));
}
async function guarda(pac:PacAdapter,f:any,format:'pdf'|'xml',uuid:string){
 const bytes=await pac.descargar(f.proveedor_id,format),txt=new TextDecoder().decode(bytes);
 if(bytes.byteLength<20||bytes.byteLength>10485760||format==='pdf'&&!txt.startsWith('%PDF-'))throw Error('El archivo no está listo todavía');
 if(format==='xml'){
  const total=(txt.match(/<(?:\w+:)?Comprobante\b([^>]*)>/)?.[1]||'').match(/\bTotal=["']([\d.]+)["']/)?.[1],u=txt.match(/<(?:\w+:)?TimbreFiscalDigital\b[^>]*\bUUID=["']([^"']+)["']/)?.[1];
  if(!total||centavos(total)!==Number(f.total_centavos)||u?.toLowerCase()!==uuid.toLowerCase())throw Error('El XML no coincide con la factura esperada');
 }
 const sha=await hex(bytes),ref=f.cuenta_id+'/'+f.id+'/'+amb(f.ambiente)+'/'+f.proveedor_id+'/'+sha+'.'+format;
 const up=await fetch(SB+'/storage/v1/object/facturas-ventas/'+ref.split('/').map(encodeURIComponent).join('/'),{method:'POST',headers:{...cab,'Content-Type':format==='pdf'?'application/pdf':'application/xml','x-upsert':'false'},body:bytes,signal:AbortSignal.timeout(18000)});
 if(!up.ok){const d=await up.json().catch(()=>({}));if(up.status!==409&&d.error!=='Duplicate'&&d.statusCode!=='409')throw Error('No se pudo guardar el archivo');}
 return {ref,sha};
}
// Timbra (o termina lo que quedó a medias) con el turno ya tomado. Devuelve el rechazo si el SAT no aceptó los datos.
async function procesa(f:any,turno:string){
 const anota=(datos:any,final:boolean)=>rpc('fiscal_pos_resultado',{p_id:f.id,p_token:turno,p_datos:datos,p_final:final});
 try{
  const {pac,key}=await pacDe(f);
  const d=f.proveedor_id?await pac.obtener(f.proveedor_id):(Number(f.intentos)>1?await buscaEmitida(key,f):null)||await emite(key,f);
  if(d.status==='failed'){if(await rpc('factura_linea_suelta',{p_id:f.id,p_token:turno,p_fallida:true}))return {definitivo:true,campos:[],mensaje:'El SAT no respondió y la factura no se timbró'};throw Error('El timbrador no pudo timbrarla');}
  const v=validarComprobante(d,Number(f.total_centavos),amb(f.ambiente));
  await anota({proveedor_id:v.id,uuid_sat:v.uuid},false);f.proveedor_id=v.id;
  if(!v.uuid)throw Error('El SAT está tardando. La factura sigue en proceso');
  const pdf=await guarda(pac,f,'pdf',v.uuid),xml=await guarda(pac,f,'xml',v.uuid);
  await anota({pdf_ref:pdf.ref,xml_ref:xml.ref,pdf_sha256:pdf.sha,xml_sha256:xml.sha},true);
  return null;
 }catch(e){
  const r=(e as any).rechazo;
  // Un «no» del SAT no crea factura ni gasta timbre: se suelta el ticket para que corrija sus datos.
  if(r&&await rpc('factura_linea_suelta',{p_id:f.id,p_token:turno}).catch(()=>false))return r;
  await anota({error:sinLlaves((e as Error).message)},true).catch(()=>{});return null;
 }
}
// El correo sale una sola vez al terminar, y nunca de una factura de prueba. Que falle no estropea la factura.
async function mandaCorreo(f:any,correo:string){
 if(!CORREO.test(correo)||amb(f.ambiente)!=='live'||!f.proveedor_id)return false;
 try{if(!await rpc('factura_linea_correo',{p_id:f.id}))return false;const {pac}=await pacDe(f);await pac.enviarCorreo(f.proveedor_id,[correo]);return true;}catch{return false;}
}
// ---------- lo que se enseña ----------
// Un ticket que no se puede armar (falta una clave, un impuesto) o un interruptor apagado se sabe desde el principio, no después de pedir los datos.
const MUESTRA={rfc:'ABC101010111',razon:'MUESTRA',cp:'58000',regimen:'601',uso:'G03',metodo:'PUE'};
function revisa(x:any){
 if(x.estado!=='libre')return x;
 if(amb(x.ambiente)==='live'&&!realActivada())return {...x,estado:'restaurante',motivo:'La facturación real está apagada'};
 try{const v=ticketParaFactura(x.cuerpo);prepararFiscalVenta('restaurant',v,{...MUESTRA,forma:v.cfdi.forma},'revision',amb(x.ambiente));return x;}
 catch(e){return {...x,estado:'restaurante',motivo:sinLlaves((e as Error).message)};}
}
function publico(x:any,mia=false){
 if(!x||x.estado==='no_existe')return {estado:'no_existe'};
 const base:any={estado:x.estado,negocio:{nombre:x.negocio,telefono:String(x.telefono||'').slice(0,30)},folio:String(x.cuerpo?.folio||''),fecha:x.fecha,prueba:amb(x.ambiente)!=='live'};
 if(['libre','vencida','global','anio','restaurante'].includes(x.estado)){base.ticket=resumenTicket(x.cuerpo);base.limite=x.limite;base.pedida=!!x.solicitud;}
 if(mia&&x.factura){const s=x.factura.solicitud||{};base.factura={estado:['timbrada','cancelacion_pendiente'].includes(x.factura.estado)?'lista':'proceso',total:Number(x.factura.total_centavos)/100,uuid:x.factura.uuid_sat||'',fecha:x.factura.creado,razon:s.customer?.legal_name,rfc:s.customer?.tax_id};}
 return base;
}
const mismoRfc=(x:any,rfc:any)=>!!x.factura&&String(x.factura.solicitud?.customer?.tax_id||'')===String(rfc||'').trim().toUpperCase();

Deno.serve(async(req:Request)=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:CORS});
 if(req.method!=='POST')return respuesta(405,{error:'Método no permitido'});
 try{
  const texto=await req.text();if(texto.length>8000)return respuesta(413,{error:'Solicitud demasiado grande'});
  let b:any;try{b=JSON.parse(texto);}catch{return respuesta(400,{error:'Solicitud no válida'});}
  const accion=String(b?.accion||''),codigo=limpiaCodigo(b?.codigo);
  if(!['buscar','generar','consulta','archivo','correo','pedir','atender','reintentar'].includes(accion))return respuesta(400,{error:'Acción no válida'});
  if(!codigoValido(codigo))return respuesta(200,{estado:'mal_escrito'});
  // La dirección de quien consulta no se guarda: sólo una huella que no se puede revertir sin la llave del servidor.
  const ip=(req.headers.get('cf-connecting-ip')||req.headers.get('x-forwarded-for')||'').split(',')[0].trim();
  const huella='ip:'+(await hex(new TextEncoder().encode(ip+'|'+SERVICE))).slice(0,32);
  const freno=(clave:string,tope:number,minutos:number,suma=false)=>rpc('factura_linea_freno',{p_clave:clave,p_tope:tope,p_minutos:minutos,p_suma:suma});
  const contexto=async()=>revisa(await rpc('factura_linea_contexto',{p_codigo:codigo}));

  // ---- el restaurante atiende una solicitud o reintenta una que se quedó a medias ----
  if(accion==='atender'||accion==='reintentar'){
   const token=(req.headers.get('Authorization')||'').replace(/^Bearer\s+/i,'');
   const u=token?await fetch(SB+'/auth/v1/user',{headers:{apikey:SERVICE,Authorization:'Bearer '+token},signal:AbortSignal.timeout(10000)}):null;
   if(!u?.ok)return respuesta(401,{error:'Tu sesión ya no está vigente'});
   const user=await u.json(),x=await contexto();
   if(x.estado==='no_existe'||x.cuenta!==b.cuenta)return respuesta(404,{error:'No encontramos ese ticket en tu negocio'});
   const lista=await rpc('factura_linea_lista',{p_cuenta:x.cuenta},token).catch(()=>null);     // con su sesión: sólo administración y ventas
   if(!lista)return respuesta(403,{error:'Sin permiso en este negocio'});
   if(amb(x.ambiente)==='live'&&!realActivada())return respuesta(200,{error:'La facturación real de Nuvoor está apagada en este momento. Avísale a Nuvoor.'});
   const s=(lista.solicitudes||[]).find((z:any)=>z.id===b.solicitud);
   if(accion==='atender'&&!s)return respuesta(409,{error:'Esa solicitud ya no está pendiente'});
   const r=await reserva(x,codigo,accion==='atender'?{...s.receptor}:null,accion==='atender'?s.contacto:'',user.id);
   if(r.rechazo)return respuesta(200,{estado:'datos',campos:r.rechazo.campos,error:r.rechazo.campos.length?'':'El timbrador no la aceptó: '+sinLlaves(r.rechazo.mensaje)});
   const y=await contexto();
   if(accion==='atender'&&y.estado==='facturada'&&!r.ajena)await rpc('factura_linea_atiende',{p_cuenta:x.cuenta,p_id:s.id,p_estado:'hecha'},token).catch(()=>{});
   return respuesta(200,{estado:y.estado,error:y.estado==='proceso'?String(y.factura?.error||''):r.error||''});
  }

  const espera=await freno(huella,12,15);if(espera)return respuesta(200,{estado:'espera',minutos:espera});
  let x=await contexto();
  if(x.estado==='no_existe'||b.total!==undefined&&b.total!==null&&b.total!==''&&!totalIgual(b.total,x)){const m=await freno(huella,12,15,true);return respuesta(200,m?{estado:'espera',minutos:m}:{estado:'no_existe'});}
  if(accion==='buscar')return respuesta(200,publico(x));

  // Lo de una factura que ya existe sólo se abre con el RFC completo de quien la hizo.
  const abre=async()=>{
   const m=await freno('rfc:'+codigo,6,30);if(m)throw new Aviso({estado:'espera',minutos:m});
   if(!mismoRfc(x,b.rfc??b.receptor?.rfc)){const k=await freno('rfc:'+codigo,6,30,true);await freno(huella,12,15,true);throw new Aviso(k?{estado:'espera',minutos:k}:{...publico(x),ajena:true});}
  };
  // Termina sola la que se quedó a medias (se cortó la conexión, el SAT tardó). Si alguien más la está timbrando, no estorba.
  const continua=async()=>{
   if(x.estado!=='proceso'||!x.en_linea)return null;
   const turno=crypto.randomUUID(),r=await rpc('factura_linea_reserva',{p_codigo:codigo,p_firma:null,p_solicitud:null,p_total:0,p_token:turno}).catch(()=>null);
   let rech=null;if(r?.adquirido){rech=await procesa(r.factura,turno);if(!rech)await alTerminar();}
   x=await contexto();return rech;
  };
  const alTerminar=async()=>{const y=await contexto();if(y.estado==='facturada'&&y.en_linea&&y.factura.estado==='timbrada'){const c=await correoDe(y.factura.id);if(c)await mandaCorreo(y.factura,c);}};

  if(accion==='consulta'){
   if(!['facturada','proceso'].includes(x.estado))return respuesta(200,publico(x));
   await abre();const rech=await continua();
   if(rech)return respuesta(200,{...publico(x),estado:'datos',campos:rech.campos});
   return respuesta(200,publico(x,['facturada','proceso'].includes(x.estado)));
  }
  if(accion==='archivo'){
   const base=b.formato;if(!['pdf','xml'].includes(base)||x.estado!=='facturada')return respuesta(409,{error:'El archivo todavía no está listo'});
   await abre();
   const ref=x.factura[base+'_ref'];if(!ref)return respuesta(409,{error:'El archivo todavía no está listo'});
   const r=await fetch(SB+'/storage/v1/object/facturas-ventas/'+ref.split('/').map(encodeURIComponent).join('/'),{headers:{apikey:SERVICE,Authorization:'Bearer '+SERVICE},signal:AbortSignal.timeout(20000)});
   if(!r.ok)return respuesta(502,{error:'No se pudo abrir el archivo. Vuelve a intentar'});
   return new Response(await r.arrayBuffer(),{headers:{...CORS,'Content-Type':base==='pdf'?'application/pdf':'application/xml','Cache-Control':'no-store','Content-Disposition':'attachment; filename="factura-'+codigo.slice(0,4)+'.'+base+'"'}});
  }
  if(accion==='correo'){
   const correo=String(b.correo||'').trim();if(!CORREO.test(correo)||correo.length>200)return respuesta(200,{estado:'datos',campos:['correo']});
   if(x.estado!=='facturada')return respuesta(409,{error:'La factura todavía no está lista'});
   await abre();
   if(amb(x.ambiente)!=='live')return respuesta(200,{enviado:false,prueba:true});
   return respuesta(200,{enviado:await mandaCorreo(x.factura,correo)});
  }

  // ---- generar o pedir: los datos del cliente ----
  const rec={rfc:String(b.receptor?.rfc||'').trim().toUpperCase(),razon:String(b.receptor?.razon||'').trim().replace(/\s+/g,' ').toUpperCase(),cp:String(b.receptor?.cp||'').trim(),regimen:String(b.receptor?.regimen||''),uso:String(b.receptor?.uso||'')},correo=String(b.correo||'').trim();
  const malos=[!/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/.test(rec.rfc)||/^X[AE]XX010101000$/.test(rec.rfc)?'rfc':'',rec.razon.length<3||rec.razon.length>250?'razon':'',/^\d{5}$/.test(rec.cp)?'':'cp',/^\d{3}$/.test(rec.regimen)?'':'regimen',/^[A-Z]\d{2}$/.test(rec.uso)?'':'uso',correo&&(!CORREO.test(correo)||correo.length>200)?'correo':''].filter(Boolean);
  if(malos.length)return respuesta(200,{estado:'datos',campos:malos});
  if(accion==='pedir'){
   const contacto=correo||String(b.telefono||'').replace(/[^\d+ ]/g,'').slice(0,20);
   if(!correo&&contacto.replace(/\D/g,'').length<10)return respuesta(200,{estado:'datos',campos:['correo']});
   const m=await freno('pide:'+codigo,6,60,true);if(m)return respuesta(200,{estado:'espera',minutos:m});
   const r=await rpc('factura_linea_pide',{p_codigo:codigo,p_receptor:rec,p_contacto:contacto,p_motivo:x.estado==='restaurante'?'restaurante':'',p_detalle:String(x.motivo||'')});
   return respuesta(200,{...publico(x),pedida:r.pedida===true,otra:r.repetida===true&&r.pedida!==true});
  }
  if(accion==='generar'){
   if(['facturada','proceso'].includes(x.estado)){await abre();await continua();return respuesta(200,publico(x,['facturada','proceso'].includes(x.estado)));}
   if(x.estado!=='libre')return respuesta(200,publico(x));
   const m=await freno('datos:'+codigo,12,60);if(m)return respuesta(200,{estado:'espera',minutos:m});
   const r=await reserva(x,codigo,rec,correo);
   if(r.rechazo||r.falla){
    await freno('datos:'+codigo,12,60,true);
    if(r.rechazo?.campos.length)return respuesta(200,{estado:'datos',campos:r.rechazo.campos});
    // No es culpa de sus datos: se queda apuntada para que el restaurante la haga.
    await rpc('factura_linea_pide',{p_codigo:codigo,p_receptor:rec,p_contacto:correo,p_motivo:'falla',p_detalle:sinLlaves(r.rechazo?.mensaje||r.error)}).catch(()=>{});
    return respuesta(200,{...publico(x),estado:'falla',pedida:true});
   }
   if(r.timbrada)await alTerminar();
   x=await contexto();
   if(['facturada','proceso'].includes(x.estado)&&!mismoRfc(x,rec.rfc))return respuesta(200,{...publico(x),ajena:true});
   return respuesta(200,publico(x,true));
  }
  return respuesta(400,{error:'Acción no válida'});
 }catch(e){
  if(e instanceof Aviso)return respuesta(e.status,e.datos);
  console.error('factura-en-linea',sinLlaves((e as Error).message));
  return respuesta(503,{error:'No pudimos completar la consulta. Vuelve a intentar en un momento.'});
 }
});
const totalIgual=(t:any,x:any)=>{const n=Number(String(t).replace(/[$,\s]/g,''));if(!Number.isFinite(n))return false;const c=Math.round(n*100),v=x.cuerpo||{};return c===centavos(v.total||0)||c===centavos(v.total||0)-centavos(v.propina||0);};
async function correoDe(id:string){const r=await fetch(SB+'/rest/v1/factura_linea_emitidas?select=correo,enviados&factura_id=eq.'+id,{headers:cab,signal:AbortSignal.timeout(8000)}).catch(()=>null);const d=r?.ok?await r.json():[];return d[0]&&!d[0].enviados?String(d[0].correo||''):'';}
// Aparta con el candado de la caja y timbra. rec vacío = seguir con la que ya estaba.
async function reserva(x:any,codigo:string,rec:any,correo:string,atiende?:string):Promise<any>{
 const turno=crypto.randomUUID();let n:any=null;
 if(rec){
  // La llave es de esta solicitud: si el SAT la rechaza se suelta y la siguiente lleva otra. Cabe en los 100 caracteres de Facturapi.
  const llave='nuvoor-linea-'+amb(x.ambiente)+'-'+turno;
  try{const v=ticketParaFactura(x.cuerpo);receptorFiscal(rec);n=prepararFiscalVenta('restaurant',v,{...rec,metodo:'PUE',forma:v.cfdi.forma},llave,amb(x.ambiente));}
  catch(e){return {falla:true,error:(e as Error).message};}
 }
 let job:any;
 try{job=await rpc('factura_linea_reserva',{p_codigo:codigo,p_firma:x.firma,p_solicitud:n?.body||null,p_total:n?.total||0,p_token:turno,p_correo:correo||'',p_atiende:atiende||null});}
 catch(e){const m=String((e as Error).message);
  if(/TIMBRES_AGOTADOS|suscripci[oó]n|cuenta gratis/i.test(m))return {falla:true,error:/TIMBRES/.test(m)?'Ya no quedan timbres este mes. Compra un paquete para seguir facturando.':m};
  if(/ya está fijada/i.test(m))return {ajena:true};
  throw e;}
 if(!job.adquirido)return {ajena:job.estado!=='proceso'};
 const rechazo=await procesa(job.factura,turno);
 return rechazo?{rechazo}:{timbrada:true};
}
