/* La función de verdad contra un Postgres de verdad, con un Facturapi y un Storage simulados. Sin internet y sin llaves reales.
   Facturapi simulado según su documentación (26 dic 2026): idempotency_key de 100 letras como máximo, repetirla contesta 409 y no
   repite la respuesta, un rechazo no crea factura y suelta la llave, external_id se puede buscar, 202 = «pending». */
import {execFile} from 'node:child_process';import {randomUUID as uid} from 'node:crypto';import assert from 'node:assert/strict';import {pathToFileURL} from 'node:url';import path from 'node:path';
process.env.PIN_DB=process.env.PIN_DB||'fl_funcion';
const M=await import('../pin-unico/negocios.mjs');export const {DB,q,rpc,falla,doc,R,S,I,dR,dS,dI,ana,ajeno,vend,psql}=M;
/* los candados de «cuentas» regresan en silencio un cambio de plan hecho sin permiso: aquí se cambia como lo haría el Lab */
export const x=s=>M.x(/update cuentas/.test(s)?'set session_replication_role=replica;'+s:s);export {uid};
psql(DB,['-f','sql/140-factura-en-linea.sql']);
export const {LETRAS,letraControl,codigoValido,ticketParaFactura,resumenTicket,motivoRechazo}=await import('../../supabase/functions/_shared/factura-linea.ts');
export const codigo=()=>{let c='';for(const b of crypto.getRandomValues(new Uint8Array(11)))c+=LETRAS[b%32];return c+letraControl(c);};
const L=M.L||(v=>v===null||v===undefined?'null':"'"+(typeof v==='object'?JSON.stringify(v):String(v)).replace(/'/g,"''")+"'");
/* cada llamada es una conexión propia: así los candados se prueban con choques de verdad */
const corre=(sql,rol,quien)=>new Promise(ok=>{const p=execFile('psql',['-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-v','VERBOSITY=verbose','-d',DB],{maxBuffer:1e8},(e,o,err)=>{
 if(e){const m=/ERROR:\s+(\w{5}): (.*)/.exec(err)||[];return ok({error:{code:m[1]||'XX000',message:m[2]||err}});}const t=o.slice(o.indexOf('===\n')+4).trim();ok({data:t?JSON.parse(t):null});});
 p.stdin.end(`select set_config('request.jwt.claim.sub',${L(quien||'')},false),set_config('request.jwt.claims',${L({sub:quien||'',role:rol})},false);set role ${rol};\n\\echo ===\n${sql}`);});
export const F={aceptaLargos:false,ids:[],facturas:[],llaves:new Map(),llamadas:[],correos:[],modo:'bien',tarda:0,rechaza:null,org:'org_r',antes:null,despues:null};
const sat={ABC101010111:{legal_name:'EMPRESA DE DEMOSTRACIÓN',zip:'85900',tax_system:'601'},DEMO900215AB1:{legal_name:'MARIANA LÓPEZ DEMO',zip:'58000',tax_system:'612'}};
export const objetos=new Map();const espera=ms=>new Promise(r=>setTimeout(r,ms)),J=(d,s=200)=>new Response(JSON.stringify(d),{status:s,headers:{'content-type':'application/json'}});
export const env={SUPABASE_URL:'https://sb.example.test',SUPABASE_SERVICE_ROLE_KEY:'servicio-de-prueba',FACTURAPI_POS_PRUEBA_QA:'sk_test_DE_MENTIRA'};
const totalDe=b=>Math.round(b.items.reduce((s,i)=>s+i.quantity*i.product.price,0)*100)/100;
const cayo=()=>{throw Object.assign(new Error('La conexión se cortó'),{name:'TimeoutError'});};
async function facturapi(u,o){
 const key=(o.headers.Authorization||'').replace('Bearer ',''),live=key.startsWith('sk_live_');if(!/^sk_(test|live)_/.test(key))return J({message:'no autorizado',code:'unauthorized'},401);
 const p=u.pathname.replace('/v2/',''),m=o.method||'GET';F.llamadas.push(m+' '+p);
 if(F.modo==='caido')return J({message:'Servicio no disponible',code:'internal_error'},503);if(F.modo==='sinred')cayo();
 if(p==='organizations/me')return J({id:F.org,legal:{}});
 /* la lista: external_id exacto y de 100 letras como máximo, o texto (RFC exacto), de la más nueva a la más vieja y por páginas */
 if(p==='invoices'&&m==='GET'){if(F.modo==='sinlista')return J({},503);const e=u.searchParams.get('external_id'),t=u.searchParams.get('q'),n=+(u.searchParams.get('limit')||100),pg=+(u.searchParams.get('page')||1),d=u.searchParams.get('date[gte]');
  if(e&&e.length>100)return J({message:'external_id muy largo',code:'invalid_request',path:'external_id'},400);assert.ok(n<=100);
  const L=F.facturas.filter(f=>f.livemode===live&&(!e||f.external_id===e)&&(!t||f.cuerpo.customer.tax_id===t)&&(!d||!f.date||f.date>=d)).reverse();return J({page:pg,total_pages:Math.ceil(L.length/n),total_results:L.length,data:L.slice((pg-1)*n,pg*n)});}
 if(p==='invoices'){
  const b=JSON.parse(o.body),k=b.idempotency_key;F.ids.push(k);if(!F.aceptaLargos&&(k.length>100||b.external_id.length>100))return J({ok:false,message:'"idempotency_key" es muy largo',code:'invalid_request',path:'idempotency_key'},400);
  if(F.llaves.has(k))return J({status:409,code:'idempotency_key_in_use'},409);F.llaves.set(k,'trabajando');
  if(F.antes)await F.antes(b);if(F.tarda)await espera(F.tarda);
  if(F.modo==='cortaantes'){F.llaves.delete(k);cayo();}
  const s=sat[b.customer.tax_id],mal=F.rechaza||(!s?{code:'tax_id_not_found',path:'customer.tax_id'}:s.legal_name!==b.customer.legal_name?{code:'CFDI40145',source:'sat'}:s.zip!==b.customer.address.zip?{code:'tax_address_zip_mismatch',path:'customer.address.zip'}:s.tax_system!==b.customer.tax_system?{code:'tax_system_not_allowed_for_tax_id',path:'customer.tax_system'}:null);
  if(mal){F.llaves.delete(k);return J({ok:false,status:400,code:'invoice_stamping_validation_error',message:mal.message||'El SAT no aceptó los datos',errors:[mal]},mal.status||400);}
  const f={id:'fac_'+uid().replace(/-/g,'').slice(0,20),date:new Date().toISOString(),status:F.modo==='pendiente'?'pending':'valid',uuid:F.modo==='pendiente'?null:uid(),livemode:live,total:totalDe(b)+(F.descuadre||0),external_id:b.external_id,cuerpo:b};F.facturas.push(f);F.llaves.set(k,f.id);
  if(F.modo==='cortadespues')cayo();return J(f,f.status==='pending'?202:200);
 }
 const [,id,que]=p.split('/'),f=F.facturas.find(z=>z.id===id);if(!f)return J({},404);
 if(que==='email'){F.correos.push({id,...JSON.parse(o.body)});return J({ok:true});}
 if(que==='pdf'){if(F.modo==='sinpdf')return J({},500);return new Response('%PDF-1.4 factura de prueba '+id+' '.repeat(40));}
 if(que==='xml')return new Response(`<?xml version="1.0"?><cfdi:Comprobante Total="${f.total.toFixed(2)}"><tfd:TimbreFiscalDigital UUID="${f.uuid}"/></cfdi:Comprobante>`);
 if(m==='DELETE'){f.status='canceled';return J({...f,status:'canceled'});}
 return J(f);
}
const usuarios={};export const sesion=id=>{const t='tok-'+id;usuarios[t]=id;return t;};
globalThis.fetch=async(entrada,o={})=>{
 const u=new URL(String(entrada));
 if(u.hostname==='www.facturapi.io')return facturapi(u,o);
 if(u.origin!==env.SUPABASE_URL)throw Error('salió a internet: '+u.href);
 const auth=(o.headers.Authorization||'').replace('Bearer ',''),serv=auth===env.SUPABASE_SERVICE_ROLE_KEY;
 if(u.pathname==='/auth/v1/user')return usuarios[auth]?J({id:usuarios[auth]}):J({},401);
 if(u.pathname.startsWith('/rest/v1/rpc/')){const d=JSON.parse(o.body),n=u.pathname.split('/').at(-1);const r=await corre(`select to_jsonb(public.${n}(${Object.entries(d).map(([k,v])=>k+'=>'+(v===null?'null':typeof v==='boolean'?v:L(v))).join(',')}));`,serv?'service_role':usuarios[auth]?'authenticated':'anon',usuarios[auth]);
  return r.error?J(r.error,r.error.code==='42501'?403:400):J(r.data);}
 if(u.pathname==='/rest/v1/factura_linea_emitidas'){assert.ok(serv);return J(q(`select correo,enviados from factura_linea_emitidas where factura_id='${u.searchParams.get('factura_id').slice(3)}'`));}
 if(u.pathname.startsWith('/storage/v1/object/facturas-ventas/')){assert.ok(serv,'el bucket sólo lo toca el servidor');if(o.method==='POST'){if(objetos.has(u.pathname))return J({error:'Duplicate'},409);objetos.set(u.pathname,Buffer.from(o.body));return J({});}return objetos.has(u.pathname)?new Response(objetos.get(u.pathname)):J({},404);}
 if(u.pathname.startsWith('/storage/v1/object/sign/'))return J({signedURL:'/object/sign/facturas-ventas/qa'});
 throw Error('ruta sin simular '+u.pathname);
};
const manejadores={};let ultimo;globalThis.Deno={env:{get:k=>env[k]},serve:f=>{ultimo=f;}};
for(const f of ['factura-en-linea','facturacion-ventas']){await import(pathToFileURL(path.resolve('supabase/functions/'+f+'/index.ts')).href);manejadores[f]=ultimo;}
let nIp=1;export const otraIp=()=>'10.0.'+(nIp>>8)+'.'+(nIp++%256);
export async function linea(accion,d={},{ip=otraIp(),token}={}){const r=await manejadores['factura-en-linea'](new Request('https://sb.example.test/functions/v1/factura-en-linea',{method:'POST',headers:{'content-type':'application/json','x-forwarded-for':ip+', 10.9.9.9',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify({accion,...d})}));
 const t=r.headers.get('content-type')||'';return t.includes('json')?{s:r.status,...await r.json()}:{s:r.status,tipo:t,texto:await r.text(),nombre:r.headers.get('content-disposition')};}
export async function caja(accion,documento,d={},quien=dR,sistema='restaurant',cuenta=R){const r=await manejadores['facturacion-ventas'](new Request('https://sb.example.test/functions/v1/facturacion-ventas',{method:'POST',headers:{'content-type':'application/json',Authorization:'Bearer '+sesion(quien)},body:JSON.stringify({accion,cuenta,sistema,documento,...d})}));return {s:r.status,...await r.json()};}
/* ---- lo que hay en el negocio ---- */
export const hoy=q("select (now() at time zone 'America/Mexico_City')::date::text d")[0].d,mas=(f,n)=>new Date(Date.parse(f+'T12:00:00Z')+n*864e5).toISOString().slice(0,10);
export const EMP={rfc:'ABC101010111',razon:'EMPRESA DE DEMOSTRACIÓN',cp:'85900',regimen:'601',uso:'G03'},PER={rfc:'DEMO900215AB1',razon:'MARIANA LÓPEZ DEMO',cp:'58000',regimen:'612',uso:'G03'};
export const ajusta=(cuenta,a)=>x(`insert into factura_linea_ajustes(cuenta_id) values('${cuenta}') on conflict do nothing;update factura_linea_ajustes set ${Object.entries(a).map(([k,v])=>k+'='+L(v)).join(',')} where cuenta_id='${cuenta}';`);
export const emisor=(cuenta,ex='')=>x(`insert into fiscal_pos_emisores(cuenta_id,organizacion,secreto_nombre,razon,rfc,cp) values('${cuenta}','org_r','FACTURAPI_POS_PRUEBA_QA','FONDA QA','FON010101AB1','58000') on conflict(cuenta_id) do update set activo=true,csd_vigencia_hasta=null,ambiente='test'${ex};`);
/* un ticket cobrado como lo deja la app: lineas [[nombre, cantidad, importe, iva]] */
let nT=0;export function ticket(lineas,{propina=0,pagos,cambio=0,fecha=hoy,cuenta=R,codigo:c=codigo(),...ex}={}){
 const id='t'+(++nT)+'-'+uid(),con=Math.round(lineas.reduce((s,l)=>s+l[2],0)*100)/100,total=Math.round((con+propina)*100)/100,pg=pagos||[{tipo:'tarjeta',monto:total}],forma={efectivo:'01',tarjeta:'04',transferencia:'03'}[pg[0].tipo]||'99';
 const cuerpo={id,folio:'CTA-QA'+String(nT).padStart(5,'0'),fecha,cierra:'15:12',mesaId:'m1',mesaNombre:'Mesa 5',cliente:'',mesero:'Ana Solís',cobro:'Carmen Ríos',subtotal:con,servicio:0,propina,total,pagos:pg,cambio,appId:'',eventoId:'',analiticaVenta:{fecha,iva:0,costo:55},cfdi:{version:1,total:con,forma,codigo:c,conceptos:lineas.map(([n,k,i,iva='16'])=>({descripcion:n,cantidad:k,importe:i,clave:'90101500',unidad:'E48',iva}))},...ex};
 doc(cuenta,'rest_tickets','ticket_'+id,cuerpo);doc(cuenta,'rest_comandas','comanda_'+id,{id,estado:'cobrada',folio:cuerpo.folio});return {c,doc:'ticket_'+id,id,cuerpo};}
export const filas=(d,c=R)=>q(`select id,estado,ambiente,error,intentos,proveedor_id,total_centavos,solicitud->'customer'->>'tax_id' rfc,solicitud from fiscal_pos_facturas where cuenta_id='${c}' and documento='${d}' order by creado`);
export const vigentes=d=>F.facturas.filter(f=>f.status==='valid'&&f.external_id&&filas(d).some(z=>z.proveedor_id===f.id)).length;
export const venceTurno=()=>x("update fiscal_pos_facturas set hasta=now()-interval '1 second' where hasta is not null");
let n=0,mal=0;export async function caso(t,f){Object.assign(F,{aceptaLargos:false,modo:'bien',tarda:0,rechaza:null,antes:null,descuadre:0});try{await f();n++;console.log('  ok '+t);}catch(e){mal++;process.exitCode=1;console.log('  MAL '+t+'\n     '+String(e.stack||e).split('\n').slice(0,6).join('\n     '));}}
export const fin=g=>{console.log(`${g}: ${n} bien, ${mal} mal`);try{psql('postgres',['-c',`drop database if exists ${DB} with (force)`]);}catch{}};
emisor(R);ajusta(R,{activa:true,cierre:'no'});
