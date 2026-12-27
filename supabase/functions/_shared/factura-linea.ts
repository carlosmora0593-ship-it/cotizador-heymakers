// Factura en línea de Restaurant (SQL 140): lo que se decide sin red ni base. La caja no usa este archivo.
import {centavos} from './fiscal-ventas.ts';
export const FORMAS:Record<string,string>={efectivo:'01',transferencia:'03',tarjeta:'04',debito:'28'};
export const LETRAS='23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export const limpiaCodigo=(c:any)=>String(c??'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,20);
// La última letra comprueba las otras once: así un dedazo se distingue de un ticket que todavía no sube.
// Campo de 32 elementos (x^5+x^2+1): detecta cualquier letra cambiada y cualquier par de letras volteado. La app arma el código con la misma cuenta.
export function letraControl(once:string){let s=0;for(const l of once){s=(s<<1)^LETRAS.indexOf(l);if(s&32)s^=37;}s<<=1;if(s&32)s^=37;return LETRAS[s];}
export const codigoValido=(c:string)=>c.length===12&&[...c].every(x=>LETRAS.includes(x))&&letraControl(c.slice(0,11))===c[11];

// Deja el ticket como lo pide el armado que ya usa la caja, con dos diferencias que sólo valen aquí:
//  · varias formas de pago → va la que cubrió más dinero (guía del Anexo 20), ya descontado el cambio en efectivo;
//  · los platillos en $0 (cortesías) no llevan renglón, porque un concepto sin importe no se timbra.
export function ticketParaFactura(v:any){
 const pagos=Array.isArray(v?.pagos)?v.pagos:[],por:Record<string,number>={};let pagado=0;
 for(const p of pagos){const m=centavos(p?.monto);pagado+=m;por[String(p?.tipo)]=(por[String(p?.tipo)]||0)+m;}
 const cambio=centavos(v?.cambio||0),total=centavos(v?.total);
 if(!pagos.length||pagado-cambio<total)throw Error('El pago no cubre la cuenta');
 if(por.efectivo)por.efectivo=Math.max(0,por.efectivo-cambio);
 const tipo=Object.keys(por).filter(t=>por[t]>0).sort((a,b)=>por[b]-por[a])[0];
 if(!tipo||!FORMAS[tipo])throw Error('La forma de pago no se puede facturar');
 const f=v?.cfdi;if(!f||!Array.isArray(f.conceptos))throw Error('La venta no conserva su desglose fiscal');
 return {...v,pagos:[{tipo,monto:total/100}],cambio:0,cfdi:{...f,forma:FORMAS[tipo],conceptos:f.conceptos.filter((x:any)=>centavos(x?.importe)>0)}};
}
// Lo que ve quien trae el ticket en la mano. Nunca lleva mesa, nombre del cliente, quién atendió ni datos del negocio que no estén en su papel.
export function resumenTicket(v:any){
 const total=centavos(v?.total||0),propina=centavos(v?.propina||0),con=(v?.cfdi?.conceptos||[]).filter((x:any)=>Number(x?.importe)>0);
 let iva=0;for(const x of con){const t=Number(x.iva);if(t>0)iva+=centavos(x.importe)/(1+t/100)*t/100;}
 iva=Math.round(iva);
 return {folio:String(v?.folio||''),hora:String(v?.cierra||'').slice(0,5),lineas:con.map((x:any)=>({c:Number(x.cantidad)||1,kg:x.unidad==='KGM',n:String(x.descripcion||'').slice(0,120),i:centavos(x.importe)/100})),
  consumo:(total-propina)/100,propina:propina/100,total:total/100,iva:iva/100};
}
// Por qué dijo que no el timbrador. campos: lo que el cliente puede corregir. definitivo: seguro que no se creó ninguna factura.
const CAMPO:Record<string,string>={legal_name_mismatch:'razon',tax_address_zip_mismatch:'cp',tax_id_not_found:'rfc',tax_system_not_allowed_for_tax_id:'regimen',tax_system_not_in_catalog:'regimen',
 CFDI40143:'rfc',CFDI40144:'razon',CFDI40145:'razon',CFDI40147:'cp',CFDI40148:'cp',CFDI40157:'regimen',CFDI40158:'regimen',CFDI40159:'regimen',CFDI40160:'uso',CFDI40161:'uso'};
const RUTA:[RegExp,string][]=[[/customer.*tax_id/,'rfc'],[/customer.*legal_name/,'razon'],[/customer.*zip/,'cp'],[/customer.*tax_system/,'regimen'],[/^use$/,'uso']];
const NO_DEFINITIVO=['idempotency_key_in_use','stamping_in_progress','conflict','invoice_stamping_failed','invoice_stamping_service_unavailable','internal_error','rate_limit_exceeded'];
export function motivoRechazo(status:number,d:any){
 const lista=[{code:d?.code,path:d?.path},...(Array.isArray(d?.errors)?d.errors:[])],campos=new Set<string>();
 for(const e of lista){const c=CAMPO[String(e?.code)]||RUTA.find(([r])=>r.test(String(e?.path||'')))?.[1];if(c)campos.add(c);}
 return {definitivo:[400,422].includes(status)&&!lista.some(e=>NO_DEFINITIVO.includes(String(e?.code))),ocupada:status===409,campos:[...campos],mensaje:String(d?.message||'').slice(0,200)};
}
