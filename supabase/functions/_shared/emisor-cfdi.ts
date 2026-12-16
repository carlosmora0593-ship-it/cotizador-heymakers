// Emisor CFDI en autoservicio: cada negocio sube sus sellos (CSD) y Nuvoor administra su
// organización en Facturapi con la User Key (FACTURAPI_USER_KEY). Ambiente TEST y, con el SQL 65, LIVE.
//
// Rutas tomadas del SDK oficial de Facturapi (paquete npm "facturapi" 6.1.0):
//  POST /v2/organizations                         {name}
//  GET  /v2/organizations/{id}                    → legal.tax_id, certificate{has_certificate,expires_at,serial_number}
//  PUT  /v2/organizations/{id}/legal              {name,legal_name,tax_system,address:{zip}}
//  PUT  /v2/organizations/{id}/certificate        multipart: cer, key, password
//  GET  /v2/organizations/{id}/apikeys/test       → "sk_test_…" (string JSON)
//  PUT  /v2/organizations/{id}/apikeys/live       → "sk_live_…" (string JSON; crea una llave nueva, sólo se ve esa vez)
//  GET  /v2/organizations/{id}/series-group       → [{series,next_folio,next_folio_test}]
//  POST /v2/organizations/{id}/series-group       {series,next_folio,next_folio_test}
//  PUT  /v2/organizations/{id}/series-group/{s}   {next_folio,next_folio_test}
//  PUT  /v2/organizations/{id}/series-group/default-series {type:'I',series}
//
// Nada de lo que pasa por aquí se guarda: ni el .cer, ni el .key, ni la contraseña, ni la llave TEST.
import {PacError} from './pac.ts';

export const AUTOSERVICIO='FACTURAPI_POS_PRUEBA_AUTOSERVICIO';
const BASE='https://www.facturapi.io/v2/';

// ---------- Errores en español ----------
export class EmisorError extends PacError{}
const limpia=(t:string,ocultar:string[]=[])=>{
 let s=String(t||'');for(const o of ocultar)if(o&&o.length>=3)s=s.split(o).join('[oculta]');
 return s.replace(/sk_(?:test|live|user)_[A-Za-z0-9_-]+/g,'[oculta]').replace(/\s+/g,' ').trim().slice(0,220);
};
const MSG={
 password:'La contraseña de la llave privada (.key) no es correcta. Es la que escribiste al tramitar tus sellos digitales, no la de tu e.firma ni la del portal del SAT.',
 fiel:'Ese archivo es de tu e.firma (FIEL), no de tus sellos digitales (CSD). Para facturar se usan los sellos: los tramitas gratis en el SAT con el programa Certifica.',
 vencido:'Tus sellos digitales (CSD) ya vencieron. Tramita unos nuevos en el SAT y vuelve a subirlos.',
 revocado:'El SAT tiene esos sellos como revocados o sin efecto. Tramita unos nuevos y vuelve a subirlos.',
 pareja:'Facturapi no aceptó la pareja .cer y .key. Casi siempre es la contraseña: debe ser la de la llave privada que creaste junto con tus sellos (no la de tu e.firma ni la del portal del SAT). Si estás seguro, vuelve a bajar los dos archivos del SAT.',
 archivo:'No pudimos leer el archivo .cer. Sube el archivo original que te dio el SAT (termina en .cer).',
};
// Convierte la respuesta de Facturapi en un mensaje que entienda el dueño del negocio.
export function errorFacturapi(status:number,mensaje:string,etapa:'organizacion'|'legal'|'certificado'|'serie'|'llave'|'prueba',ocultar:string[]=[]):EmisorError{
 const m=limpia(mensaje,ocultar),t=m.toLowerCase();
 // Modo real: Facturapi sólo da llaves LIVE si la cuenta de Nuvoor tiene un plan pagado activo.
 if(etapa==='llave'&&status>=400&&status<500&&/plan|suscrip|subscri|pago|payment|billing|factura(ci[oó]n)? (real|en vivo)|live/.test(t))return new EmisorError('Facturapi todavía no permite facturar en real con la cuenta de Nuvoor (falta su plan activo). Avísale a Nuvoor.',503);
 if(status===401||status===403)return new EmisorError('La conexión maestra de Nuvoor con Facturapi no está lista. Avísale a Nuvoor; tus sellos no se guardaron.',503);
 if(status===429)return new EmisorError('Facturapi pidió esperar un momento. Intenta de nuevo en un minuto.',503);
 if(status>=500||status===0)return new EmisorError('Facturapi no respondió. Intenta de nuevo en unos minutos; tus sellos no se guardaron.',503);
 if(etapa==='certificado'){
  if(/contrase|password|passphrase|descifr|decrypt|clave privada incorrecta/.test(t))return new EmisorError(MSG.password,422);
  if(/fiel|e\.firma|firma electr|efirma/.test(t))return new EmisorError(MSG.fiel,422);
  if(/venci|expir|caduc|vigencia/.test(t))return new EmisorError(MSG.vencido,422);
  if(/revoc|sin efecto/.test(t))return new EmisorError(MSG.revocado,422);
  if(/no corresponde|no coincide|pareja|match|pair/.test(t))return new EmisorError(MSG.pareja+(m?' Facturapi respondió: «'+m+'».':''),422);
  return new EmisorError('Facturapi no aceptó los sellos'+(m?': '+m:'. Revisa tus archivos .cer y .key y la contraseña.'),422);
 }
 if(etapa==='legal')return new EmisorError('Facturapi no aceptó los datos fiscales'+(m?': '+m:'. Revisa la razón social, el régimen y el código postal.'),422);
 if(etapa==='serie')return new EmisorError('Facturapi no aceptó la serie o el folio'+(m?': '+m:'.'),422);
 if(etapa==='prueba')return new EmisorError('El timbre de prueba no salió'+(m?': '+m:'. Revisa los datos fiscales.'),422);
 return new EmisorError('Facturapi no completó la operación'+(m?': '+m:'.'),status===404?409:422);
}

// ---------- Validación de lo que escribe el usuario ----------
export const REGIMENES:Record<string,{nombre:string;moral:boolean;fisica:boolean}>={
 '601':{nombre:'General de Ley Personas Morales',moral:true,fisica:false},
 '603':{nombre:'Personas Morales con Fines no Lucrativos',moral:true,fisica:false},
 '606':{nombre:'Arrendamiento',moral:false,fisica:true},
 '608':{nombre:'Demás ingresos',moral:false,fisica:true},
 '612':{nombre:'Personas Físicas con Actividades Empresariales y Profesionales',moral:false,fisica:true},
 '620':{nombre:'Sociedades Cooperativas de Producción',moral:true,fisica:false},
 '621':{nombre:'Incorporación Fiscal',moral:false,fisica:true},
 '622':{nombre:'Actividades Agrícolas, Ganaderas, Silvícolas y Pesqueras',moral:true,fisica:false},
 '623':{nombre:'Opcional para Grupos de Sociedades',moral:true,fisica:false},
 '624':{nombre:'Coordinados',moral:true,fisica:false},
 '625':{nombre:'Actividades Empresariales con ingresos a través de Plataformas Tecnológicas',moral:false,fisica:true},
 '626':{nombre:'Régimen Simplificado de Confianza (RESICO)',moral:true,fisica:true},
};
const SOCIETARIO=/[\s,]+(S\.?\s?A\.?\s?P\.?\s?I\.?|S\.?\s?A\.?\s?B\.?|S\.?\s?A\.?|S\.?\s?DE\s?R\.?\s?L\.?|S\.?\s?C\.?|A\.?\s?C\.?|S\.?\s?A\.?\s?S\.?|S\.?\s?C\.?\s?P\.?)(\s+DE\s+C\.?\s?V\.?)?\.?\s*$/i;
export interface DatosEmisor{rfc:string;razon:string;regimen:string;cp:string;serie:string;folio:number}
export function validaDatos(x:any):DatosEmisor{
 const rfc=String(x?.rfc||'').trim().toUpperCase(),razon=String(x?.razon||'').trim().replace(/\s+/g,' ');
 const regimen=String(x?.regimen||'').trim(),cp=String(x?.cp||'').trim(),serie=String(x?.serie||'').trim().toUpperCase(),folioT=String(x?.folio??'').trim();
 if(!/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/.test(rfc))throw new EmisorError('Revisa el RFC: son 12 caracteres para empresas y 13 para personas físicas.');
 if(['XAXX010101000','XEXX010101000'].includes(rfc))throw new EmisorError('Ese RFC es genérico. Escribe el RFC de tu negocio.');
 if(razon.length<3||razon.length>300)throw new EmisorError('Escribe la razón social tal como aparece en tu Constancia de Situación Fiscal.');
 if(SOCIETARIO.test(razon))throw new EmisorError('Escribe la razón social sin el régimen societario (quita "S.A. de C.V.", "S. de R.L.", etc.). Así la pide el SAT desde CFDI 4.0.');
 const reg=REGIMENES[regimen];if(!reg)throw new EmisorError('Elige tu régimen fiscal.');
 const moral=rfc.length===12;
 if(moral&&!reg.moral)throw new EmisorError('El régimen '+regimen+' es para personas físicas y tu RFC es de empresa (persona moral).');
 if(!moral&&!reg.fisica)throw new EmisorError('El régimen '+regimen+' es para empresas (personas morales) y tu RFC es de persona física.');
 if(!/^\d{5}$/.test(cp))throw new EmisorError('El código postal de expedición lleva 5 números.');
 if(!/^[A-Z0-9]{1,10}$/.test(serie))throw new EmisorError('La serie lleva de 1 a 10 letras o números, sin espacios (por ejemplo A).');
 if(!/^\d{1,9}$/.test(folioT)||Number(folioT)<1)throw new EmisorError('El siguiente folio es un número entero desde 1.');
 return {rfc,razon,regimen,cp,serie,folio:Number(folioT)};
}

// ---------- Lectura del .cer (DER X.509) en memoria. Nunca se guarda. ----------
export interface InfoCer{rfc:string;desde:Date;hasta:Date;numero:string;esFiel:boolean}
function tlv(b:Uint8Array,o:number){
 if(o+2>b.length)throw Error('corto');
 const tag=b[o];let len=b[o+1],h=2;
 if(len&0x80){const n=len&0x7f;if(n<1||n>4||o+2+n>b.length)throw Error('largo');len=0;for(let i=0;i<n;i++)len=len*256+b[o+2+i];h=2+n;}
 const ini=o+h,fin=ini+len;if(fin>b.length)throw Error('fuera');return {tag,ini,fin};
}
function hijos(b:Uint8Array,ini:number,fin:number){const r=[];let o=ini;while(o<fin){const t=tlv(b,o);r.push(t);o=t.fin;}return r;}
const texto=(b:Uint8Array,t:{ini:number;fin:number})=>new TextDecoder('utf-8').decode(b.subarray(t.ini,t.fin));
function fecha(b:Uint8Array,t:{tag:number;ini:number;fin:number}){
 const s=new TextDecoder('ascii').decode(b.subarray(t.ini,t.fin));
 const m=t.tag===0x17?s.match(/^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})Z$/):s.match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})Z$/);
 if(!m)throw Error('fecha');let y=Number(m[1]);if(t.tag===0x17)y+=y<50?2000:1900;
 return new Date(Date.UTC(y,Number(m[2])-1,Number(m[3]),Number(m[4]),Number(m[5]),Number(m[6])));
}
function nombre(b:Uint8Array,t:{ini:number;fin:number}){
 const out:Record<string,string>={};
 for(const set of hijos(b,t.ini,t.fin))for(const atv of hijos(b,set.ini,set.fin)){
  const [oid,val]=hijos(b,atv.ini,atv.fin);if(!oid||!val||oid.tag!==0x06)continue;
  const id=[...b.subarray(oid.ini,oid.fin)].join('.');out[id]=texto(b,val);
 }
 return out;
}
export function aBytes(x:Uint8Array):Uint8Array{
 // Acepta DER (lo normal del SAT) o PEM.
 const s=new TextDecoder('latin1').decode(x.subarray(0,40));
 if(s.startsWith('-----BEGIN')){const pem=new TextDecoder('latin1').decode(x).replace(/-----[^-]+-----/g,'').replace(/\s+/g,'');const bin=atob(pem);return Uint8Array.from(bin,c=>c.charCodeAt(0));}
 return x;
}
export function leeCer(bytes:Uint8Array):InfoCer{
 try{
  const b=aBytes(bytes),cert=tlv(b,0);if(b[0]!==0x30)throw Error('no');
  const tbs=hijos(b,cert.ini,cert.fin)[0],c=hijos(b,tbs.ini,tbs.fin);let i=0;if(c[0].tag===0xa0)i=1;
  const serial=c[i],validez=c[i+3],sujeto=c[i+4];
  const [nb,na]=hijos(b,validez.ini,validez.fin);
  const s=b.subarray(serial.ini,serial.fin);let k=0;while(k<s.length-1&&s[k]===0)k++;const sb=s.subarray(k);
  const numero=sb.every(x=>x>=0x30&&x<=0x39)?new TextDecoder('ascii').decode(sb):[...sb].map(x=>x.toString(16).padStart(2,'0')).join('');
  const n=nombre(b,sujeto);
  // 2.5.4.45 (x500UniqueIdentifier) lleva "RFC / RFC o CURP del representante". 2.5.4.11 (OU) = sucursal:
  // los CSD la traen y la e.firma (FIEL) no. Es la regla que usan las librerías de CFDI (p. ej. phpcfdi/credentials).
  const uid=n['85.4.45']||'',rfc=(uid.toUpperCase().match(/[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}/)||[''])[0];
  return {rfc,desde:fecha(b,nb),hasta:fecha(b,na),numero,esFiel:!String(n['85.4.11']||'').trim()};
 }catch(_){throw new EmisorError(MSG.archivo,422);}
}
// Revisa el .cer antes de mandarlo: vencido, FIEL o de otro RFC se avisan sin llamar a Facturapi.
export function revisaCer(info:InfoCer,rfc:string,ahora=new Date()){
 if(info.esFiel)throw new EmisorError(MSG.fiel,422);
 if(info.hasta.getTime()<=ahora.getTime())throw new EmisorError(MSG.vencido,422);
 if(info.desde.getTime()>ahora.getTime()+86400000)throw new EmisorError('Ese certificado todavía no entra en vigor. Revisa que sea el archivo correcto.',422);
 if(info.rfc&&info.rfc!==rfc)throw new EmisorError('Esos sellos son del RFC '+info.rfc+' y escribiste '+rfc+'. Usa los sellos de este negocio o corrige el RFC.',422);
}

// ---------- Cliente de organizaciones con la User Key ----------
export function userKey():string{
 const k=Deno.env.get('FACTURAPI_USER_KEY')||'';
 if(!k.startsWith('sk_user_'))throw new EmisorError('Nuvoor todavía no activa la conexión con Facturapi para que subas tus sellos. Avísale a Nuvoor.',503);
 return k;
}
type Etapa='organizacion'|'legal'|'certificado'|'serie'|'llave'|'prueba';
async function llamada(key:string,metodo:string,ruta:string,etapa:Etapa,cuerpo?:any,ocultar:string[]=[]):Promise<any>{
 const esForm=typeof FormData!=='undefined'&&cuerpo instanceof FormData;
 let r:Response;
 try{
  r=await fetch(BASE+ruta,{method:metodo,headers:esForm?{Authorization:'Bearer '+key,'Accept-Language':'es'}:{Authorization:'Bearer '+key,'Content-Type':'application/json','Accept-Language':'es'},
   body:cuerpo===undefined?undefined:esForm?cuerpo:JSON.stringify(cuerpo),signal:AbortSignal.timeout(25000)});
 }catch(_){throw errorFacturapi(0,'',etapa,ocultar);}
 if(!r.ok){const d=await r.json().catch(()=>({}));throw errorFacturapi(r.status,String(d?.message||''),etapa,ocultar);}
 const t=await r.text();if(!t)return null;try{return JSON.parse(t);}catch(_){return t;}
}
const id=(o:string)=>{if(!/^[a-zA-Z0-9_-]{1,100}$/.test(o||''))throw new EmisorError('Organización inválida',409);return encodeURIComponent(o);};
export function organizaciones(key:string){
 return {
  crear:async(nombre:string)=>{const d=await llamada(key,'POST','organizations','organizacion',{name:nombre.slice(0,200)});if(!/^[a-zA-Z0-9_-]{1,100}$/.test(d?.id||''))throw new EmisorError('Facturapi no devolvió la organización. Intenta de nuevo.',503);return d;},
  obtener:(o:string)=>llamada(key,'GET','organizations/'+id(o),'organizacion'),
  legal:(o:string,d:DatosEmisor,comercial:string)=>llamada(key,'PUT','organizations/'+id(o)+'/legal','legal',{name:(comercial||d.razon).slice(0,200),legal_name:d.razon,tax_system:d.regimen,address:{zip:d.cp}}),
  certificado:(o:string,cer:Uint8Array,llave:Uint8Array,password:string)=>{
   const f=new FormData();f.append('cer',new Blob([cer],{type:'application/octet-stream'}),'cer.cer');f.append('key',new Blob([llave],{type:'application/octet-stream'}),'key.key');f.append('password',password);
   return llamada(key,'PUT','organizations/'+id(o)+'/certificate','certificado',f,[password]);
  },
  llaveTest:async(o:string)=>{const k=await llamada(key,'GET','organizations/'+id(o)+'/apikeys/test','llave');const s=typeof k==='string'?k:String(k?.key||k?.api_key||'');
   if(!s.startsWith('sk_test_'))throw new EmisorError('Facturapi no entregó la conexión de prueba de este negocio. Intenta de nuevo.',503);return s;},
  // Llave LIVE: Facturapi la entrega una sola vez al crearla (no se puede volver a leer). Se guarda cifrada en Vault.
  llaveLive:async(o:string)=>{const k=await llamada(key,'PUT','organizations/'+id(o)+'/apikeys/live','llave');const s=typeof k==='string'?k:String(k?.key||k?.api_key||'');
   if(!s.startsWith('sk_live_'))throw new EmisorError('Facturapi no entregó la conexión real de este negocio. Revisa que la cuenta de Nuvoor en Facturapi tenga un plan activo.',503);return s;},
  series:async(o:string)=>{const d=await llamada(key,'GET','organizations/'+id(o)+'/series-group','serie');return Array.isArray(d)?d:Array.isArray(d?.data)?d.data:[];},
  creaSerie:(o:string,serie:string,folio:number)=>llamada(key,'POST','organizations/'+id(o)+'/series-group','serie',{series:serie,next_folio:folio,next_folio_test:folio}),
  editaSerie:(o:string,serie:string,folio:number)=>llamada(key,'PUT','organizations/'+id(o)+'/series-group/'+encodeURIComponent(serie),'serie',{next_folio_test:folio}),
  seriePredeterminada:(o:string,serie:string)=>llamada(key,'PUT','organizations/'+id(o)+'/series-group/default-series','serie',{type:'I',series:serie}),
 };
}
// Deja la serie lista sin regresar el contador: un folio menor al que ya lleva Facturapi se rechaza.
export async function ajustaSerie(api:ReturnType<typeof organizaciones>,org:string,serie:string,folio:number){
 const lista=await api.series(org),s=lista.find((x:any)=>String(x?.series||'').toUpperCase()===serie);
 if(!s)await api.creaSerie(org,serie,folio);
 else{
  const actual=Number(s.next_folio_test||1);
  if(folio<actual)throw new EmisorError('La serie '+serie+' ya va en el folio '+actual+'. Escribe '+actual+' o un número mayor para no repetir folios.',422);
  if(folio>actual)await api.editaSerie(org,serie,folio);
 }
 await api.seriePredeterminada(org,serie);
 return folio;
}

// ---------- Interruptor general de la facturación real ----------
// Carlos lo enciende en los secretos de las funciones: FACTURACION_REAL=activada. Apagado, nadie timbra en real.
export const realActivada=()=>(Deno.env.get('FACTURACION_REAL')||'').trim().toLowerCase()==='activada';

// ---------- Llave TEST de una organización de autoservicio (para facturacion-ventas) ----------
// Se pide a Facturapi cada vez y se recuerda sólo unos minutos en la memoria de la función.
const memoria=new Map<string,{k:string;hasta:number}>();
export async function llaveAutoservicio(org:string):Promise<string>{
 const m=memoria.get(org);if(m&&m.hasta>Date.now())return m.k;
 const k=await organizaciones(userKey()).llaveTest(org);memoria.set(org,{k,hasta:Date.now()+5*60000});return k;
}
export function olvidaLlave(org:string){memoria.delete(org);}
