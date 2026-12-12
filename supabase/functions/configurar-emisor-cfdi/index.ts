// configurar-emisor-cfdi · Ajustes del negocio → Facturación electrónica (autoservicio).
// Exclusivamente ambiente TEST de Facturapi. Requiere el SQL 55.
//
// POST multipart/form-data (configurar):
//   negocio_id, rfc, razon_social, regimen, cp, serie, folio, cer (archivo), key (archivo), password
//   · cer/key/password son obligatorios la primera vez; después son opcionales (sólo cambian datos o folio).
// POST JSON {accion:'estado'|'prueba', negocio_id}
//
// Secretos: SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY (de Supabase) y FACTURAPI_USER_KEY (la pone Carlos).
// El .cer, el .key y la contraseña viajan en memoria directo a Facturapi: no se guardan ni se escriben en logs.
import {AUTOSERVICIO,EmisorError,REGIMENES,ajustaSerie,errorFacturapi,leeCer,llaveAutoservicio,olvidaLlave,organizaciones,revisaCer,userKey,validaDatos} from '../_shared/emisor-cfdi.ts';
import {PacError} from '../_shared/pac.ts';
const SB=(Deno.env.get('SUPABASE_URL')||'').replace(/\/+$/,''),SERVICE=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'';
const cab={apikey:SERVICE,Authorization:'Bearer '+SERVICE,'Content-Type':'application/json'};
const CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type,apikey,x-client-info','Access-Control-Allow-Methods':'POST,OPTIONS'};
const respuesta=(status:number,data:any)=>new Response(JSON.stringify(data),{status,headers:{...CORS,'Content-Type':'application/json','Cache-Control':'no-store'}});
const MAX_ARCHIVO=64*1024,MAX_CUERPO=256*1024;

async function rpc(name:string,data:any,token?:string){
 let r:Response;
 try{r=await fetch(SB+'/rest/v1/rpc/'+name,{method:'POST',headers:token?{...cab,Authorization:'Bearer '+token}:cab,body:JSON.stringify(data),signal:AbortSignal.timeout(12000)});}
 catch(_){throw new EmisorError('No pudimos consultar tu negocio. Intenta de nuevo.',503);}
 if(!r.ok){
  const d=await r.json().catch(()=>({}));
  if(d.code==='PGRST202'||/function .* does not exist|Could not find the function/i.test(String(d.message||'')))throw new EmisorError('Falta instalar el SQL 55 en Nuvoor. Avísale a Nuvoor.',503);
  throw new EmisorError(String(d.message||'No se pudo guardar la configuración').slice(0,240),r.status===401||r.status===403||d.code==='42501'?403:409);
 }
 return r.status===204?null:r.json();
}
const vigencia=(org:any,respaldo?:Date)=>{const v=org?.certificate?.expires_at?new Date(org.certificate.expires_at):respaldo;return v&&!isNaN(v.getTime())?v:null;};

async function configurar(user:any,form:FormData){
 const cuenta=String(form.get('negocio_id')||'');
 if(!/^[a-f0-9-]{36}$/i.test(cuenta))throw new EmisorError('Negocio incorrecto');
 const datos=validaDatos({rfc:form.get('rfc'),razon:form.get('razon_social'),regimen:form.get('regimen'),cp:form.get('cp'),serie:form.get('serie'),folio:form.get('folio')});
 const cerF=form.get('cer'),keyF=form.get('key'),password=String(form.get('password')||'');
 const conArchivos=cerF instanceof File&&cerF.size>0||keyF instanceof File&&keyF.size>0||password!=='';
 let cer:Uint8Array|null=null,llave:Uint8Array|null=null,info:any=null;
 if(conArchivos){
  if(!(cerF instanceof File)||!cerF.size||!(keyF instanceof File)||!keyF.size||!password)throw new EmisorError('Para cambiar los sellos sube el archivo .cer, el archivo .key y escribe la contraseña de la llave privada.');
  if(!/\.cer$/i.test(cerF.name||'x.cer'))throw new EmisorError('El primer archivo debe ser el .cer de tus sellos.');
  if(!/\.key$/i.test(keyF.name||'x.key'))throw new EmisorError('El segundo archivo debe ser el .key de tus sellos.');
  if(cerF.size>MAX_ARCHIVO||keyF.size>MAX_ARCHIVO)throw new EmisorError('Esos archivos son demasiado grandes para ser sellos del SAT. Revisa que sean el .cer y el .key.');
  if(password.length>256)throw new EmisorError('La contraseña es demasiado larga.');
  cer=new Uint8Array(await cerF.arrayBuffer());llave=new Uint8Array(await keyF.arrayBuffer());
  if(llave[0]!==0x30&&!new TextDecoder('latin1').decode(llave.subarray(0,20)).startsWith('-----BEGIN'))throw new EmisorError('No pudimos leer el archivo .key. Sube el archivo original que te dio el SAT (termina en .key).',422);
  info=leeCer(cer);revisaCer(info,datos.rfc);
 }
 // Permiso (sólo admin del negocio) y estado actual, antes de tocar Facturapi.
 const ctx=await rpc('fiscal_emisor_autoservicio_contexto',{p_actor:user.id,p_cuenta:cuenta});
 const api=organizaciones(userKey());
 let org:string=ctx.org_autoservicio||'';
 if(!org&&ctx.organizacion&&ctx.activo&&!ctx.autoservicio){
  // Emisor que Nuvoor conectó a mano: si la organización es de la misma cuenta de Facturapi, se reutiliza.
  try{await api.obtener(ctx.organizacion);org=ctx.organizacion;}catch(e){if(e instanceof EmisorError&&e.status===503)throw e;}
 }
 const conFacturas:string[]=Array.isArray(ctx.orgs_con_facturas)?ctx.orgs_con_facturas:[];
 if(!org&&conFacturas.length)throw new EmisorError('Este negocio ya tiene facturas con un emisor que conectó Nuvoor. Pide a Nuvoor que cambie los sellos para no perder el seguimiento.',409);
 if(org&&conFacturas.some(o=>o!==org))throw new EmisorError('Este negocio ya tiene facturas con otro emisor. Pide a Nuvoor que revise la conexión antes de cambiarla.',409);
 if(!org){const nueva=await api.crear(ctx.negocio||datos.razon);org=nueva.id;}
 await rpc('fiscal_emisor_autoservicio_reserva',{p_actor:user.id,p_cuenta:cuenta,p_org:org});
 await api.legal(org,datos,ctx.negocio||'');
 if(cer&&llave)await api.certificado(org,cer,llave,password);
 let o=await api.obtener(org);
 if(!o?.certificate?.has_certificate)throw new EmisorError(cer?'Facturapi no registró los sellos. Intenta de nuevo.':'Sube tus sellos digitales (.cer y .key) y la contraseña para activar la facturación.',422);
 const rfcOrg=String(o?.legal?.tax_id||'').toUpperCase();
 if(rfcOrg&&rfcOrg!==datos.rfc)throw new EmisorError('Los sellos que tiene Facturapi son del RFC '+rfcOrg+' y escribiste '+datos.rfc+'. Sube los sellos de este negocio o corrige el RFC.',422);
 const vence=vigencia(o,info?.hasta);
 if(!vence||vence.getTime()<=Date.now())throw new EmisorError('Tus sellos digitales (CSD) ya vencieron. Tramita unos nuevos en el SAT y vuelve a subirlos.',422);
 await ajustaSerie(api,org,datos.serie,datos.folio);
 olvidaLlave(org);await api.llaveTest(org); // comprueba que facturacion-ventas podrá timbrar con esta organización
 const numero=String(o?.certificate?.serial_number||info?.numero||'').replace(/\D/g,'').slice(0,40)||null;
 await rpc('fiscal_emisor_autoservicio_guarda',{p_actor:user.id,p_cuenta:cuenta,p_org:org,p_datos:{...datos,csd_vigencia_hasta:vence.toISOString(),csd_numero:numero}});
 return {ok:true,ficha:await ficha(user,cuenta,null)};
}

// Ficha para la pantalla. Si es autoservicio y lo ve el admin, la vigencia y el folio se leen en vivo.
async function ficha(user:any,cuenta:string,token:string|null){
 const f=token?await rpc('fiscal_emisor_ficha',{p_cuenta:cuenta},token):null;
 let ctx:any=null;
 if(!f||f.puede_editar){try{ctx=await rpc('fiscal_emisor_autoservicio_contexto',{p_actor:user.id,p_cuenta:cuenta});}catch(e){if(!f)throw e;}}
 const out:any=f?{...f}:{conectado:!!ctx?.activo,autoservicio:!!ctx?.autoservicio,rfc:ctx?.rfc||'',razon:ctx?.razon||'',regimen:ctx?.regimen||'',cp:ctx?.cp||'',serie_cfdi:ctx?.serie_cfdi,folio_cfdi:ctx?.folio_cfdi,puede_editar:true,negocio:ctx?.negocio,ambiente:'test'};
 out.disponible=(Deno.env.get('FACTURAPI_USER_KEY')||'').startsWith('sk_user_');
 out.regimenes=Object.fromEntries(Object.entries(REGIMENES).map(([k,v])=>[k,{nombre:v.nombre,moral:v.moral,fisica:v.fisica}]));
 if(ctx?.activo&&ctx?.autoservicio&&ctx.organizacion&&out.disponible){
  try{
   const api=organizaciones(userKey()),o=await api.obtener(ctx.organizacion),v=vigencia(o);
   if(v)out.csd_vigencia_hasta=v.toISOString();
   out.sellos_cargados=!!o?.certificate?.has_certificate;
   const s=(await api.series(ctx.organizacion)).find((x:any)=>String(x?.series||'').toUpperCase()===String(ctx.serie_cfdi||''));
   if(s&&Number(s.next_folio_test)>0)out.folio_cfdi=Number(s.next_folio_test);
   out.en_vivo=true;
  }catch(_){out.en_vivo=false;}
 }
 if(out.csd_vigencia_hasta){const dias=Math.floor((new Date(out.csd_vigencia_hasta).getTime()-Date.now())/86400000);out.dias_para_vencer=dias;}
 return out;
}

// Timbre de prueba: una factura de $1.00 + IVA del negocio a sí mismo, en ambiente TEST (sin validez fiscal).
// No se guarda en fiscal_pos_facturas, así que no gasta timbres del plan.
async function prueba(user:any,cuenta:string){
 const ctx=await rpc('fiscal_emisor_autoservicio_contexto',{p_actor:user.id,p_cuenta:cuenta});
 if(!ctx.activo)throw new EmisorError('Primero conecta tus sellos digitales.',409);
 let key:string;
 if(ctx.autoservicio)key=await llaveAutoservicio(ctx.organizacion);
 else{const n=String(ctx.secreto_nombre||'');if(!/^FACTURAPI_POS_PRUEBA(_[A-Z0-9_]{1,48})?$/.test(n)||n===AUTOSERVICIO)throw new EmisorError('La conexión de este negocio la administra Nuvoor.',409);key=Deno.env.get(n)||'';if(!key.startsWith('sk_test_'))throw new EmisorError('La conexión de prueba de este negocio está pendiente. Avísale a Nuvoor.',409);}
 const h={Authorization:'Bearer '+key,'Content-Type':'application/json','Accept-Language':'es'};
 const ext='nuvoor-timbre-prueba-'+cuenta+'-'+Date.now();
 let r:Response;
 try{r=await fetch('https://www.facturapi.io/v2/invoices',{method:'POST',headers:h,signal:AbortSignal.timeout(30000),body:JSON.stringify({
  customer:{legal_name:ctx.razon,tax_id:ctx.rfc,tax_system:ctx.regimen,address:{zip:ctx.cp}},use:'S01',type:'I',payment_form:'01',payment_method:'PUE',currency:'MXN',
  series:ctx.serie_cfdi||undefined,external_id:ext,idempotency_key:ext,
  items:[{quantity:1,product:{description:'Timbre de prueba de Nuvoor',product_key:'01010101',unit_key:'E48',price:1,tax_included:false,taxes:[{type:'IVA',rate:0.16}]}}],
  pdf_custom_section:'TIMBRE DE PRUEBA NUVOOR. Ambiente de pruebas, sin validez fiscal.'})});}
 catch(_){throw errorFacturapi(0,'','prueba');}
 const d=await r.json().catch(()=>({}));
 if(!r.ok)throw errorFacturapi(r.status,String(d?.message||''),'prueba');
 if(d.livemode!==false)throw new EmisorError('La respuesta no fue de ambiente de pruebas. No se usará.',503);
 const uuid=d.uuid||d.stamp?.uuid||null;
 let pdf:string|null=null;
 if(d.id&&uuid){try{const p=await fetch('https://www.facturapi.io/v2/invoices/'+encodeURIComponent(d.id)+'/pdf',{headers:h,signal:AbortSignal.timeout(20000)});
  if(p.ok){const b=new Uint8Array(await p.arrayBuffer());if(b.byteLength>20&&b.byteLength<3*1024*1024&&new TextDecoder('latin1').decode(b.subarray(0,5))==='%PDF-'){let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));pdf=btoa(s);}}}catch(_){}}
 return {ok:true,uuid,serie:d.series||ctx.serie_cfdi||'',folio:d.folio_number??null,estado:d.status||'',pdf_base64:pdf,ambiente:'test'};
}

Deno.serve(async(req:Request)=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:CORS});
 if(req.method!=='POST')return respuesta(405,{error:'Método no permitido'});
 const token=(req.headers.get('Authorization')||'').replace(/^Bearer\s+/i,'');
 if(!token)return respuesta(401,{error:'Inicia sesión en tu negocio'});
 try{
  const largo=Number(req.headers.get('content-length')||0);if(largo>MAX_CUERPO)return respuesta(413,{error:'Los archivos son demasiado grandes para ser sellos del SAT.'});
  const u=await fetch(SB+'/auth/v1/user',{headers:{apikey:SERVICE,Authorization:'Bearer '+token},signal:AbortSignal.timeout(10000)});
  if(!u.ok)return respuesta(401,{error:'Tu sesión ya no está vigente. Vuelve a entrar.'});
  const user=await u.json();
  const tipo=req.headers.get('content-type')||'';
  if(tipo.startsWith('multipart/form-data')){
   const form=await req.formData().catch(()=>null);if(!form)throw new EmisorError('No llegaron los datos del formulario. Intenta de nuevo.');
   return respuesta(200,await configurar(user,form));
  }
  const body=await req.json().catch(()=>({}));
  const cuenta=String(body.negocio_id||body.cuenta||'');
  if(!/^[a-f0-9-]{36}$/i.test(cuenta))throw new EmisorError('Negocio incorrecto');
  if(body.accion==='estado')return respuesta(200,await ficha(user,cuenta,token));
  if(body.accion==='prueba')return respuesta(200,await prueba(user,cuenta));
  throw new EmisorError('Acción no válida');
 }catch(e){
  // Nunca se regresa ni se registra el contenido del formulario: sólo el mensaje ya preparado.
  if(e instanceof PacError)return respuesta(e.status||400,{error:e.message,ambiente:'test'});
  console.error('configurar-emisor-cfdi: error inesperado',(e as Error)?.name||'Error');
  return respuesta(500,{error:'No se pudo completar la configuración. Intenta de nuevo; tus sellos no se guardaron.',ambiente:'test'});
 }
});
