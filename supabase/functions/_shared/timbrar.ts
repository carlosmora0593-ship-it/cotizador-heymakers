// Mandar una factura a Facturapi sin hacerla dos veces. Lo usan la caja (facturacion-ventas) y la factura en línea.
// Según su documentación (revisada el 27 dic 2026):
//  · idempotency_key acepta 100 letras como máximo, y el filtro external_id de la lista también;
//  · si la llave ya se usó contesta 409 «idempotency_key_in_use» y NO repite la respuesta: hay que buscar qué pasó;
//  · un intento que no creó factura suelta la llave; uno interrumpido la suelta a los 10 minutos.
import {motivoRechazo} from './factura-linea.ts';
const API='https://www.facturapi.io/v2/';
export const TOPE=100;
// Mismo número de siempre si cabe; si no, uno corto que sale del largo, así cada intento de la misma venta da el mismo.
export async function numeroCorto(id:string){
 if(id.length<=TOPE)return id;
 const h=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(id)))].map(x=>x.toString(16).padStart(2,'0')).join('');
 return 'nuvoor-pos-'+(id.startsWith('nuvoor-pos-live-')?'live':'test')+'-'+h.slice(0,48);
}
export const sinLlaves=(t:any)=>String(t||'').replace(/sk_(?:test|live|user)_[A-Za-z0-9_-]+/g,'[oculta]').slice(0,240);
const vigente=(x:any)=>['valid','pending'].includes(x?.status);
async function lista(key:string,q:Record<string,string>){
 const r=await fetch(API+'invoices?'+new URLSearchParams(q),{headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error('El timbrador no contestó');
 const d=await r.json();if(!Array.isArray(d?.data))throw Error('El timbrador no contestó');return d;
}
// ¿Esta solicitud ya creó una factura? Si no se puede saber, truena: nunca se vuelve a timbrar a ciegas.
export async function buscaEmitida(key:string,f:any):Promise<any>{
 const largo=String(f.solicitud?.external_id||'');if(!largo)return null;
 const corto=await numeroCorto(largo),ids=[largo,corto],mia=(d:any)=>(d.data||[]).find((x:any)=>ids.includes(x.external_id)&&vigente(x));
 const a=mia(await lista(key,{external_id:corto,limit:'10'}));if(a||largo===corto)return a||null;
 // El número largo no cabe en el filtro: se busca por el RFC del cliente y se compara completo.
 const rfc=String(f.solicitud?.customer?.tax_id||''),desde=new Date(Date.parse(f.creado||'')-864e5);
 const q:Record<string,string>={q:rfc,limit:'100',...(Number.isNaN(+desde)?{}:{'date[gte]':desde.toISOString()})};
 for(let page=1;page<=30;page++){
  const d=await lista(key,{...q,page:String(page)}),x=mia(d);if(x)return x;
  if(page>=Number(d.total_pages||1)||!d.data.length)return null;
 }
 throw Error('No se pudo comprobar si la factura ya se timbró');
}
const muyLargo=(d:any)=>[{path:d?.path},...(Array.isArray(d?.errors)?d.errors:[])].some((e:any)=>/^(idempotency_key|external_id)$/.test(String(e?.path||'')))||/idempotency_key|external_id/.test(String(d?.message||''));
// Timbra. Un «no» seguro (datos, sellos) sale con e.rechazo; lo demás se puede reintentar.
export async function emite(key:string,f:any):Promise<any>{
 const manda=async(solicitud:any)=>{const r=await fetch(API+'invoices',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','Accept-Language':'es'},body:JSON.stringify(solicitud),signal:AbortSignal.timeout(25000)});return {r,d:await r.json().catch(()=>({}))};};
 let {r,d}=await manda(f.solicitud);const largo=String(f.solicitud?.idempotency_key||'');
 // Solicitudes guardadas antes con el número largo: sólo si el timbrador lo rechaza por eso se manda con el corto.
 if([400,422].includes(r.status)&&largo.length>TOPE&&muyLargo(d)){const id=await numeroCorto(largo);({r,d}=await manda({...f.solicitud,external_id:id,idempotency_key:id}));}
 if(r.ok)return d;
 const m=motivoRechazo(r.status,d);
 if(m.ocupada){const ya=await buscaEmitida(key,f);if(ya)return ya;throw Error('El timbrador sigue trabajando con esta factura. Reintenta en unos minutos');}
 if(m.definitivo){const e:any=Error(m.mensaje||'El SAT no aceptó los datos');e.rechazo=m;throw e;}
 throw Error('El timbrador no completó la factura. '+sinLlaves(m.mensaje));
}
