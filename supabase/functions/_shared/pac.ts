// Interfaz común de PAC. Hoy sólo Facturapi está implementado y probado (ambiente TEST).
// Facturama, SW sapien, Finkok y Prodigia quedan "próximamente" hasta tener su adaptador y su prueba real.
// Rutas verificadas en la especificación oficial de Facturapi (api-es.yaml):
//  DELETE /v2/invoices/{id}?motive=01..04&substitution=<id|uuid>  (substitution obligatoria en 01 y 04)
//  GET    /v2/invoices/{id}/cancellation_receipt/{pdf|xml}
//  POST   /v2/invoices/{id}/email  {email: string | string[] (máx. 10)}
//  related_documents: [{relationship:'04', documents:[uuid]}]
export class PacError extends Error{status:number;constructor(m:string,s=400){super(m);this.status=s;}}
export const MOTIVOS=['01','02','03','04'];
export interface PacAdapter{
 id:string;
 organizacion():Promise<any>;
 emitir(body:any):Promise<any>;
 obtener(id:string):Promise<any>;
 descargar(id:string,formato:'pdf'|'xml'):Promise<ArrayBuffer>;
 cancelar(id:string,motivo:string,sustituto?:string):Promise<any>;
 acuse(id:string,formato:'pdf'|'xml'):Promise<ArrayBuffer>;
 enviarCorreo(id:string,correos:string[]):Promise<void>;
}
export const PACS:Record<string,{nombre:string;disponible:boolean}>={
 facturapi:{nombre:'Facturapi',disponible:true},
 facturama:{nombre:'Facturama',disponible:false},
 sw:{nombre:'SW sapien',disponible:false},
 finkok:{nombre:'Finkok',disponible:false},
 prodigia:{nombre:'Prodigia',disponible:false},
};
const oculta=(t:string,key:string)=>t.split(key).join('[oculta]').replace(/sk_(?:test|live|user)_[A-Za-z0-9_-]+/g,'[oculta]');
async function http(key:string,metodo:string,ruta:string,cuerpo?:any,consulta?:Record<string,string>):Promise<Response>{
 const q=consulta?'?'+new URLSearchParams(consulta).toString():'';
 const r=await fetch('https://www.facturapi.io/v2/'+ruta+q,{method:metodo,headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','Accept-Language':'es'},body:cuerpo?JSON.stringify(cuerpo):undefined,signal:AbortSignal.timeout(20000)});
 if(!r.ok){
  const d=[400,409,422].includes(r.status)?await r.json().catch(()=>({})):{};
  const detalle=oculta(String(d.message||''),key).slice(0,150);
  throw new PacError(r.status===401?'El proveedor no aceptó la conexión de prueba. Revisa el emisor en Ajustes':'El proveedor no completó la operación. '+detalle+' El comprobante conserva su seguimiento para reintentar',503);
 }
 return r;
}
export function facturapi(key:string):PacAdapter{
 return {
  id:'facturapi',
  organizacion:async()=>(await http(key,'GET','organizations/me')).json(),
  emitir:async b=>(await http(key,'POST','invoices',b)).json(),
  obtener:async id=>(await http(key,'GET','invoices/'+encodeURIComponent(id))).json(),
  descargar:async(id,f)=>(await http(key,'GET','invoices/'+encodeURIComponent(id)+'/'+f)).arrayBuffer(),
  cancelar:async(id,motivo,sustituto)=>(await http(key,'DELETE','invoices/'+encodeURIComponent(id),undefined,sustituto?{motive:motivo,substitution:sustituto}:{motive:motivo})).json(),
  acuse:async(id,f)=>(await http(key,'GET','invoices/'+encodeURIComponent(id)+'/cancellation_receipt/'+f)).arrayBuffer(),
  enviarCorreo:async(id,correos)=>{await http(key,'POST','invoices/'+encodeURIComponent(id)+'/email',{email:correos.length===1?correos[0]:correos});},
 };
}
export function crearPac(nombre:string,key:string):PacAdapter{
 const p=PACS[nombre];if(!p)throw new PacError('Proveedor fiscal desconocido');
 if(!p.disponible)throw new PacError(p.nombre+' estará disponible próximamente. Hoy la facturación usa Facturapi',409);
 return facturapi(key);
}
// Convierte la respuesta del PAC al estado que guarda Nuvoor.
export function estadoCancelacion(d:any):'cancelada'|'pendiente'|'rechazada'|'expirada'|null{
 if(d?.status==='canceled')return 'cancelada';
 if(d?.status==='valid'){
  const c=d.cancellation_status;
  if(c==='pending'||c==='verifying')return 'pendiente';
  if(c==='rejected')return 'rechazada';
  if(c==='expired')return 'expirada';
 }
 return null;
}
