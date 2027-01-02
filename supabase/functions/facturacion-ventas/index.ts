import {prepararFiscalVenta,validarComprobante,centavos,receptorFiscal,UUID} from '../_shared/fiscal-ventas.ts';
import {PacError as FiscalError,crearPac,estadoCancelacion,MOTIVOS,PACS,type PacAdapter} from '../_shared/pac.ts';
import {AUTOSERVICIO,llaveAutoservicio,realActivada} from '../_shared/emisor-cfdi.ts';
import {buscaEmitida,emite,numeroCorto} from '../_shared/timbrar.ts';
import {llaveServidor,fetch} from '../_shared/llaves.ts';
const SB=(Deno.env.get('SUPABASE_URL')||'').replace(/\/+$/,''),SERVICE=llaveServidor();
const cab={apikey:SERVICE,Authorization:'Bearer '+SERVICE,'Content-Type':'application/json'};
const CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type,apikey,x-client-info','Access-Control-Allow-Methods':'POST,OPTIONS'};
const respuesta=(status:number,data:any)=>new Response(JSON.stringify(data),{status,headers:{...CORS,'Content-Type':'application/json'}});
const PAC_ACTIVO='facturapi';
async function rpc(name:string,data:any,token?:string){
 const r=await fetch(SB+'/rest/v1/rpc/'+name,{method:'POST',headers:token?{...cab,Authorization:'Bearer '+token}:cab,body:JSON.stringify(data),signal:AbortSignal.timeout(12000)});
 if(!r.ok){const d=await r.json().catch(()=>({}));throw new FiscalError(String(d.message||'No se pudo consultar el seguimiento fiscal').slice(0,240),r.status===401||r.status===403||d.code==='42501'?403:409);}return r.status===204?null:r.json();
}
function llave(nombre:string){if(!/^FACTURAPI_POS_PRUEBA(_[A-Z0-9_]{1,48})?$/.test(nombre)||nombre===AUTOSERVICIO)throw new FiscalError('Falta configurar el emisor de este negocio',409);const k=Deno.env.get(nombre)||'';if(!k.startsWith('sk_test_'))throw new FiscalError('La conexión fiscal de prueba de este negocio está pendiente. Revísala en Ajustes',409);return k;}
const hex=async(b:ArrayBuffer)=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('');
async function subir(bytes:ArrayBuffer,ref:string,format:string){
 const up=await fetch(SB+'/storage/v1/object/facturas-ventas/'+ref.split('/').map(encodeURIComponent).join('/'),{method:'POST',headers:{...cab,'Content-Type':format==='pdf'?'application/pdf':'application/xml','x-upsert':'false'},body:bytes,signal:AbortSignal.timeout(18000)});
 if(!up.ok){const d=await up.json().catch(()=>({}));if(up.status!==409&&d.error!=='Duplicate'&&d.statusCode!=='409')throw Error('No se pudo conservar el archivo. Reintenta la descarga sin generar otra factura');}
}
async function guardarOriginal(pac:PacAdapter,f:any,format:'pdf'|'xml',uuid:string){
 const bytes=await pac.descargar(f.proveedor_id,format),txt=new TextDecoder().decode(bytes);
 if(bytes.byteLength<20||bytes.byteLength>10485760||format==='pdf'&&!txt.startsWith('%PDF-'))throw Error('El original PDF no está listo todavía');
 if(format==='xml'){
  const attrs=txt.match(/<(?:\w+:)?Comprobante\b([^>]*)>/)?.[1]||'',total=attrs.match(/\bTotal=["']([\d.]+)["']/)?.[1];
  const uuidXml=txt.match(/<(?:\w+:)?TimbreFiscalDigital\b[^>]*\bUUID=["']([^"']+)["']/)?.[1];
  if(!total||centavos(total)!==Number(f.total_centavos)||uuidXml?.toLowerCase()!==uuid.toLowerCase())throw Error('El XML no coincide con el comprobante esperado');
 }
 const sha=await hex(bytes),ref=f.cuenta_id+'/'+f.id+'/'+amb(f.ambiente)+'/'+f.proveedor_id+'/'+sha+'.'+format;
 await subir(bytes,ref,format);return {ref,sha};
}
async function guardarAcuse(pac:PacAdapter,f:any,format:'pdf'|'xml'){
 const bytes=await pac.acuse(f.proveedor_id,format),txt=new TextDecoder().decode(bytes);
 if(bytes.byteLength<20||bytes.byteLength>10485760||format==='pdf'&&!txt.startsWith('%PDF-')||format==='xml'&&!/^\s*(<\?xml|<)/.test(txt))throw Error('El acuse todavía no está listo');
 const sha=await hex(bytes),ref=f.cuenta_id+'/'+f.id+'/'+amb(f.ambiente)+'/acuse/'+sha+'.'+format;
 await subir(bytes,ref,format);return {ref,sha};
}
const limpio=(f:any)=>{if(!f)return null;const {solicitud,secreto_nombre,turno,hasta,...x}=f;return {...x,receptor:x.receptor||solicitud?.customer,uso:x.uso||solicitud?.use,forma:solicitud?.payment_form};};
const sinDatos=(r:string)=>String(r).replace(/sk_(?:test|live|user)_[A-Za-z0-9_-]+/g,'[oculta]').slice(0,240);
const mensaje=(e:unknown,defecto:string)=>e instanceof FiscalError?e.message:sinDatos(String((e as Error).message||defecto));
// 'live' sólo si el SQL 65 lo dijo explícitamente; cualquier otra cosa es prueba.
const amb=(a:any):'test'|'live'=>a==='live'?'live':'test';
// Llave LIVE (SQL 65): vive cifrada en Vault y sólo la lee el servidor. Se recuerda unos minutos en memoria.
const vivas=new Map<string,{k:string;hasta:number}>();
async function llaveReal(cuenta:string,organizacion:string){
 if(!realActivada())throw new FiscalError('La facturación real de Nuvoor está apagada en este momento. Avísale a Nuvoor.',503);
 const m=vivas.get(cuenta+'/'+organizacion);if(m&&m.hasta>Date.now())return m.k;
 const k=String(await rpc('fiscal_emisor_live_llave',{p_cuenta:cuenta,p_org:organizacion})||'');
 if(!k.startsWith('sk_live_'))throw new FiscalError('La conexión real de este negocio está incompleta. Revísala en Ajustes → Facturación electrónica',409);
 vivas.set(cuenta+'/'+organizacion,{k,hasta:Date.now()+5*60000});return k;
}
async function conexion(nombreSecreto:string,organizacion:string,ambiente:'test'|'live'='test',cuenta=''){
 // Real (SQL 65): la llave LIVE guardada del negocio. Prueba (SQL 55): la llave TEST que se pide con FACTURAPI_USER_KEY.
 const key=ambiente==='live'?await llaveReal(cuenta,organizacion):nombreSecreto===AUTOSERVICIO?await llaveAutoservicio(organizacion):llave(nombreSecreto);
 const pac=crearPac(PAC_ACTIVO,key),org=await pac.organizacion();
 if(org.id!==organizacion)throw Error('La conexión pertenece a otro emisor. Revisa Ajustes; no se operó con esta conexión');return {pac,key};
}
const pacDe=async(...a:Parameters<typeof conexion>)=>(await conexion(...a)).pac;
// Lo que se le dice a quien está en caja cuando el SAT dijo que no. No se timbró nada.
const CAMPO:Record<string,string>={rfc:'el RFC',razon:'el nombre o razón social',cp:'el código postal',regimen:'el régimen fiscal',uso:'el uso del CFDI'};
const textoRechazo=(r:any,f:any)=>(r.campos?.length?'El SAT no aceptó '+r.campos.map((c:string)=>CAMPO[c]).join(' ni ')+' del cliente. No se timbró nada: corrígelo como viene en su constancia y vuelve a generar la factura.':'No se timbró nada. '+sinDatos(r.mensaje||'El timbrador no aceptó la factura')+' Revisa los datos y vuelve a generarla.')+(f.reemplaza_id?' La factura anterior sigue vigente.':'');
// Suelta la venta para corregir los datos (SQL 140). Sin ese SQL todo queda como antes: la solicitud sigue fija.
const suelta=async(f:any,turno:string,fallida:boolean,r:any)=>{try{return await rpc('fiscal_pos_suelta',{p_id:f.id,p_token:turno,p_fallida:fallida,p_detalle:{campos:r.campos||[],mensaje:sinDatos(r.mensaje||'')}})===true;}catch{return false;}};
// Cuántas veces se soltó esta venta: cada vuelta lleva su propio número ante el timbrador.
const vueltas=async(cuenta:string,sistema:string,documento:string)=>{try{const n=Number(await rpc('fiscal_pos_vueltas',{p_cuenta:cuenta,p_sistema:sistema,p_documento:documento}));return n>0?'-r'+n:'';}catch{return '';}};
// Regresa el rechazo del SAT, si lo hubo y la venta quedó suelta para corregirla.
async function procesa(f:any,turno:string):Promise<any>{
 try{
  const {pac,key}=await conexion(f.secreto_nombre,f.organizacion,amb(f.ambiente),f.cuenta_id);
  const d=f.proveedor_id?await pac.obtener(f.proveedor_id):(Number(f.intentos)>1?await buscaEmitida(key,f):null)||await emite(key,f);
  if(d.status==='failed'){const r={campos:[],mensaje:'El SAT no la aceptó.'};if(await suelta(f,turno,true,r))return {campos:[],texto:textoRechazo(r,f)};throw Error('El SAT no aceptó la factura y no se timbró');}
  const v=validarComprobante(d,Number(f.total_centavos),amb(f.ambiente));
  await rpc('fiscal_pos_resultado',{p_id:f.id,p_token:turno,p_datos:{proveedor_id:v.id,uuid_sat:v.uuid},p_final:false});f.proveedor_id=v.id;
  if(!v.uuid)throw Error('El proveedor está preparando el comprobante. Consulta o reintenta el mismo documento');
  const pdf=await guardarOriginal(pac,f,'pdf',v.uuid),xml=await guardarOriginal(pac,f,'xml',v.uuid);
  await rpc('fiscal_pos_resultado',{p_id:f.id,p_token:turno,p_datos:{pdf_ref:pdf.ref,xml_ref:xml.ref,pdf_sha256:pdf.sha,xml_sha256:xml.sha},p_final:true});
 }catch(e){
  const r=(e as any).rechazo;if(r&&await suelta(f,turno,false,r))return {campos:r.campos,texto:textoRechazo(r,f)};
  await rpc('fiscal_pos_resultado',{p_id:f.id,p_token:turno,p_datos:{error:mensaje(e,'No se pudo completar el comprobante')},p_final:true});
 }
 return null;
}
// Cancela (o consulta) una factura y guarda el acuse. Idempotente: primero pregunta al proveedor el estado real.
async function procesaCancelacion(job:any,turno:string,pedida:boolean){
 const k=job.cancelacion;let estadoFinal:string|null=null;
 try{
  const pac=await pacDe(job.secreto_nombre,job.organizacion,amb(job.ambiente),job.factura_original?.cuenta_id||''),id=job.proveedor_id;
  let d=await pac.obtener(id),est=estadoCancelacion(d);
  if(!est&&pedida){d=await pac.cancelar(id,k.motivo,k.uuid_sustituto||undefined);est=estadoCancelacion(d);if(!est)throw Error('El proveedor no confirmó la solicitud de cancelación. Consulta el estado antes de reintentar');}
  if(!est)throw Error('La factura sigue vigente; no hay una cancelación en curso');
  estadoFinal=est;
  await rpc('fiscal_pos_cancela_resultado',{p_id:k.id,p_token:turno,p_datos:{estado:est},p_final:false});
  if((est==='cancelada'||est==='pendiente')&&!k.acuse_pdf_ref){
   try{const pdf=await guardarAcuse(pac,job.factura_original,'pdf'),xml=await guardarAcuse(pac,job.factura_original,'xml');
    await rpc('fiscal_pos_cancela_resultado',{p_id:k.id,p_token:turno,p_datos:{acuse_pdf_ref:pdf.ref,acuse_xml_ref:xml.ref,acuse_pdf_sha256:pdf.sha,acuse_xml_sha256:xml.sha},p_final:true});return;
   }catch(e){await rpc('fiscal_pos_cancela_resultado',{p_id:k.id,p_token:turno,p_datos:{error:'El acuse todavía no está listo. Usa Consultar para bajarlo. '+mensaje(e,'')},p_final:true});return;}
  }
  await rpc('fiscal_pos_cancela_resultado',{p_id:k.id,p_token:turno,p_datos:{},p_final:true});
 }catch(e){await rpc('fiscal_pos_cancela_resultado',{p_id:k.id,p_token:turno,p_datos:{error:mensaje(e,'No se pudo completar la cancelación')},p_final:true}).catch(()=>{});}
 return estadoFinal;
}
async function ejecutaCancelacion(user:any,cuenta:string,factura:any,motivo:string|null,sustituto:string|null){
 const turno=crypto.randomUUID(),job=await rpc('fiscal_pos_cancela_reserva',{p_actor:user.id,p_cuenta:cuenta,p_factura:factura.id,p_motivo:motivo,p_sustituto:sustituto,p_token:turno});
 if(!job.adquirido)return;
 job.factura_original={...factura,proveedor_id:job.proveedor_id,cuenta_id:cuenta,ambiente:amb(job.ambiente||factura.ambiente)};job.ambiente=job.factura_original.ambiente;
 await procesaCancelacion(job,turno,job.factura.estado==='timbrada');
}
const objetivo=(ctx:any,id?:string)=>{
 if(!id)return ctx.factura;
 const todas=[ctx.factura,ctx.anterior_vigente,...(ctx.historial||[])].filter(Boolean);
 const f=todas.find((x:any)=>x.id===id);if(!f)throw new FiscalError('Esa factura no pertenece a este documento',409);return f;
};
const ambienteDe=(ctx:any)=>amb(ctx?.ambiente||ctx?.emisor?.ambiente);
const RESPUESTA=(ctx:any)=>({emisor:ctx.emisor,factura:limpio(ctx.factura),cancelacion:ctx.cancelacion||null,historial:(ctx.historial||[]).map(limpio),anterior_vigente:limpio(ctx.anterior_vigente),ambiente:ambienteDe(ctx),real_activada:realActivada(),proveedor:PAC_ACTIVO,proveedores:PACS});
Deno.serve(async(req:Request)=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:CORS});if(req.method!=='POST')return respuesta(405,{error:'Método no permitido'});
 const token=(req.headers.get('Authorization')||'').replace(/^Bearer\s+/i,'');if(!token)return respuesta(401,{error:'Inicia sesión en tu negocio'});
 try{
  const u=await fetch(SB+'/auth/v1/user',{headers:{apikey:SERVICE,Authorization:'Bearer '+token},signal:AbortSignal.timeout(10000)});if(!u.ok)return respuesta(401,{error:'Tu sesión ya no está vigente'});const user=await u.json();
  const body=await req.json();if(!/^[a-f0-9-]{36}$/i.test(body.cuenta||'')||!['taller','restaurant','tiendita'].includes(body.sistema)||String(body.documento||'').length>200)throw new FiscalError('Cuenta o documento incorrectos');
  // El alta se hace desde Lab, verificando una llave TEST que el titular ya guardó.
  if(body.accion==='asignar_emisor'){
   if(await rpc('lab_puede_facturar',{},token)!==true)return respuesta(403,{error:'Sólo el equipo financiero de Nuvoor puede asociar emisores'});
   const key=llave(String(body.secreto_nombre||'')),org=await crearPac(PAC_ACTIVO,key).organizacion();if(!/^[a-zA-Z0-9_-]{1,100}$/.test(org.id||''))throw Error('Organización inválida');
   await rpc('fiscal_pos_emisor_asigna',{p_cuenta:body.cuenta,p_org:org.id,p_secreto:body.secreto_nombre,p_razon:org.legal?.name||org.name||'',p_rfc:org.legal?.tax_id||'',p_cp:org.legal?.address?.zip||''});
   return respuesta(200,{configurada:true,ambiente:'test'});
  }
  const ACCIONES=['estado','emitir','reintentar','archivo','enviar','cancelar','consultar_cancelacion','refacturar'];
  if(!ACCIONES.includes(body.accion))throw new FiscalError('Acción no válida');
  const write=['emitir','reintentar'].includes(body.accion),params={p_cuenta:body.cuenta,p_sistema:body.sistema,p_documento:String(body.documento||''),p_escritura:write};
  const ctx=await rpc('fiscal_pos_contexto',params,token);
  if(body.accion==='estado')return respuesta(200,RESPUESTA(ctx));
  if(body.accion==='archivo'){
   const f=objetivo(ctx,body.factura_id),format=body.formato,esAcuse=String(format).startsWith('acuse_'),base=esAcuse?String(format).slice(6):format;
   if(!['pdf','xml'].includes(base)||!f||!['timbrada','cancelacion_pendiente','cancelada'].includes(f.estado))throw new FiscalError('El original todavía no está disponible',409);
   const canc=f.id===ctx.factura?.id?ctx.cancelacion:f.cancelacion,ref=esAcuse?canc?.['acuse_'+base+'_ref']:f[base+'_ref'];
   if(!ref)throw new FiscalError(esAcuse?'El acuse todavía no está disponible. Usa Consultar':'El original todavía no está disponible',409);
   const r=await fetch(SB+'/storage/v1/object/sign/facturas-ventas/'+ref.split('/').map(encodeURIComponent).join('/'),{method:'POST',headers:cab,body:JSON.stringify({expiresIn:60}),signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error('No se pudo abrir el archivo');const d=await r.json();
   return respuesta(200,{url:SB+'/storage/v1'+d.signedURL});
  }
  if(!ctx.emisor)throw new FiscalError('Configura el emisor del negocio en Ajustes → Facturación electrónica antes de generar',409);
  if(!body.documento)throw new FiscalError('Elige una venta');
  let rechazo:any=null;
  const recarga=async()=>respuesta(200,{...RESPUESTA(await rpc('fiscal_pos_contexto',{...params,p_escritura:false},token)),...(rechazo?{rechazo}:{})});

  if(body.accion==='enviar'){
   const f=ctx.factura;if(!f||!['timbrada','cancelacion_pendiente'].includes(f.estado))throw new FiscalError('Primero timbra la factura',409);
   const correos=(Array.isArray(body.correo)?body.correo:[body.correo]).map((x:any)=>String(x||'').trim()).filter(Boolean);
   if(!correos.length||correos.length>10||correos.some((c:string)=>!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c)||c.length>200))throw new FiscalError('Escribe un correo válido');
   const prov=await rpc('fiscal_pos_proveedor',{p_cuenta:body.cuenta,p_factura:f.id}),pac=await pacDe(prov.secreto_nombre,prov.organizacion,amb(prov.ambiente),body.cuenta);
   await pac.enviarCorreo(prov.proveedor_id,correos);return respuesta(200,{enviado:true,correos,ambiente:amb(prov.ambiente)});
  }

  if(body.accion==='cancelar'||body.accion==='consultar_cancelacion'){
   const f=objetivo(ctx,body.factura_id);if(!f)throw new FiscalError('Todavía no hay una factura para cancelar',409);
   if(body.accion==='cancelar'){
    if(f.estado!=='timbrada')throw new FiscalError(f.estado==='cancelada'?'Esta factura ya está cancelada':'Esta factura no se puede cancelar en este momento',409);
    const motivo=String(body.motivo||''),sust=body.sustituto?String(body.sustituto).trim():null;
    if(!MOTIVOS.includes(motivo))throw new FiscalError('Elige el motivo de cancelación');
    if(motivo==='04'&&!UUID.test(sust||''))throw new FiscalError('El motivo 04 necesita el UUID de la factura global');
    if(motivo==='01'&&!UUID.test(sust||''))throw new FiscalError('El motivo 01 se usa desde Refacturar');
    await ejecutaCancelacion(user,body.cuenta,f,motivo,['01','04'].includes(motivo)?sust:null);
   }else{
    if(!['cancelacion_pendiente','cancelada'].includes(f.estado))throw new FiscalError('Esta factura no tiene una cancelación en curso',409);
    await ejecutaCancelacion(user,body.cuenta,f,null,null);
   }
   return recarga();
  }

  if(body.accion==='refacturar'){
   // Reanudable: si la nueva ya existe, sólo se completa lo que falte. Nunca se cancela la anterior antes de tener la nueva timbrada.
   const enCurso=ctx.anterior_vigente?ctx.factura:null,original=enCurso?ctx.anterior_vigente:ctx.factura;
   if(!original||!['timbrada','cancelacion_pendiente'].includes(original.estado))throw new FiscalError('Sólo se puede refacturar una factura vigente y timbrada',409);
   if(original.estado==='cancelacion_pendiente'&&!enCurso)throw new FiscalError('Espera a que termine la cancelación en curso',409);
   let nueva=enCurso;
   if(!nueva||nueva.estado!=='timbrada'){
    let solicitud:any=null;
    if(!nueva){
     let r;try{r=receptorFiscal(body.receptor);}catch(e){throw new FiscalError((e as Error).message);}
     if(!UUID.test(original.uuid_sat||''))throw new FiscalError('La factura anterior no tiene UUID para relacionar',409);
     const idNueva='nuvoor-pos-'+amb(original.ambiente)+'-refact-'+original.id+await vueltas(body.cuenta,body.sistema,body.documento),origen=original.solicitud;
     if(!origen)throw new FiscalError('No se encontró la solicitud original',409);
     solicitud={...origen,...r,external_id:idNueva,idempotency_key:idNueva,related_documents:[{relationship:'04',documents:[original.uuid_sat]}]};
    }
    const turno=crypto.randomUUID(),job=await rpc('fiscal_pos_refactura_reserva',{p_actor:user.id,p_cuenta:body.cuenta,p_original:original.id,p_solicitud:solicitud,p_token:turno});
    if(job.adquirido)rechazo=await procesa(job.factura,turno);
    if(rechazo)return recarga();
    nueva=(await rpc('fiscal_pos_contexto',{...params,p_escritura:false},token)).factura;
   }
   if(nueva?.estado==='timbrada'&&nueva.reemplaza_id===original.id&&original.estado==='timbrada')await ejecutaCancelacion(user,body.cuenta,original,'01',nueva.uuid_sat);
   return recarga();
  }

  const existing=ctx.factura?.estado==='cancelada'?null:ctx.factura;
  if(existing?.estado==='timbrada'||existing?.estado==='cancelacion_pendiente')return respuesta(200,RESPUESTA(ctx));
  if(body.accion==='emitir'&&existing)throw new FiscalError('Esta venta ya tiene una solicitud. Usa Consultar o Reintentar para conservar el mismo comprobante',409);
  if(body.accion==='reintentar'&&!existing)throw new FiscalError('Todavía no hay una solicitud para reintentar');
  const ambiente=ambienteDe(ctx);
  if(ambiente==='live'&&!realActivada())throw new FiscalError('La facturación real de Nuvoor está apagada en este momento. Avísale a Nuvoor.',503);
  const requestId='nuvoor-pos-'+ambiente+'-'+body.cuenta+'-'+body.sistema+'-'+body.documento+((ctx.historial||[]).length+(ctx.factura?.estado==='cancelada'?1:0)?'-n'+((ctx.historial||[]).length+(ctx.factura?.estado==='cancelada'?1:0)):'');
  // El número cabe en lo que acepta el timbrador. Los cortos salen igual que siempre; el de Restaurant medía 107 letras.
  let normalized:any=null;if(!existing)try{normalized=prepararFiscalVenta(body.sistema,ctx.documento,body.receptor,await numeroCorto(requestId+await vueltas(body.cuenta,body.sistema,body.documento)),ambiente);}catch(e){throw new FiscalError((e as Error).message);}
  const turno=crypto.randomUUID(),job=await rpc('fiscal_pos_reserva',{p_actor:user.id,p_cuenta:body.cuenta,p_sistema:body.sistema,p_documento:body.documento,p_firma:ctx.firma,p_solicitud:normalized?.body||null,p_total:normalized?.total||0,p_token:turno});
  if(job.adquirido)rechazo=await procesa(job.factura,turno);
  return recarga();
 }catch(e){const err=e as FiscalError;return respuesta(err.status||400,{error:err.status?err.message:'No se pudo preparar la factura. Revisa el desglose de la venta y los datos fiscales'});}
});
