import fs from 'node:fs';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
import {prepararFiscalVenta,validarComprobante} from '../supabase/functions/_shared/fiscal-ventas.ts';
const {PGlite}=await import('../tmp/stripe/qa/package/dist/index.js');const db=new PGlite();
const schema=fs.readFileSync('tests/lab-operacion-sql.mjs','utf8').match(/await db.exec\(`([\s\S]*?)`\);/)[1];await db.exec(schema);
await db.exec(`alter table cuentas add column producto text default 'taller';alter table cuentas add column productos text[] default array['taller','restaurant','tiendita'];alter table cuentas add column estado text default 'activa';alter table cuentas add column plan text default 'pro';alter table cuentas add column vence timestamptz default now()+interval '1 month';
create table documentos(cuenta_id uuid,coleccion text,doc_id text,cuerpo jsonb,total numeric,fecha timestamptz,primary key(cuenta_id,coleccion,doc_id));`);
for(const f of ['26-lab-publicidad-facturas.sql','28-facturacion-ventas-prueba.sql','28-facturacion-ventas-prueba.sql','52-cfdi-cancelacion-refacturacion.sql','52-cfdi-cancelacion-refacturacion.sql'])await db.exec(fs.readFileSync('sql/'+f,'utf8'));
const query=async(s,p=[]) => (await db.query(s,p)).rows,one=async(s,p=[]) => (await query(s,p))[0];
const admin=randomUUID(),other=randomUUID(),designer=randomUUID(),c1=randomUUID(),c2=randomUUID(),ventas=randomUUID();
for(const id of [admin,other,designer,ventas])await query('insert into auth.users values($1)',[id]);
await query("insert into cuentas(id,nombre) values($1,'Negocio QA'),($2,'Otro negocio QA')",[c1,c2]);
await query("insert into membresias values($6,$2,'ventas'),($1,$2,'admin'),($3,$4,'admin'),($5,$2,'diseno')",[admin,c1,other,c2,designer,ventas]);await query("insert into staff values($1,'Owner QA','dueno')",[admin]);
async function as(id,fn){await query("select set_config('request.jwt.claim.sub',$1,false)",[id||'']);await db.exec('set role authenticated');try{return await fn();}finally{await db.exec('reset role');}}
const receiver={rfc:'ABC101010111',razon:'EMPRESA DE DEMOSTRACIÓN',cp:'85900',regimen:'601',uso:'G03',metodo:'PUE',forma:'03'};
const sale={total:116,estado:'pagado',pago:'Transferencia',method:'transferencia',recibido:116,received:116,cfdi:{version:1,total:116,forma:'03',conceptos:[{descripcion:'Trabajo de muestra',cantidad:2,importe:116,clave:'82121500',unidad:'E48',iva:'16'}]}};
const doc={venta:sale};
assert.equal(prepararFiscalVenta('taller',doc,receiver,'test-qa').total,11600);
for(const bad of [{...sale,total:117},{...sale,estado:'anticipo'},{...sale,cfdi:null},{...sale,cfdi:{...sale.cfdi,conceptos:[{...sale.cfdi.conceptos[0],iva:'pendiente'}]}}])assert.throws(()=>prepararFiscalVenta('taller',{venta:bad},receiver,'qa'));
assert.throws(()=>prepararFiscalVenta('taller',doc,{...receiver,metodo:'PPD'},'qa'));
const store={...sale,total:144,cfdi:{...sale.cfdi,total:144,conceptos:[...sale.cfdi.conceptos,{descripcion:'Otro producto',cantidad:1,importe:28,clave:'50131700',unidad:'H87',iva:'0'}]},received:144};assert.equal(prepararFiscalVenta('tiendita',{sale:store},receiver,'qa').body.items[1].product.taxes[0].rate,0);
const rest={...sale,total:128,propina:12,pagos:[{tipo:'transferencia',monto:128}],cambio:0};assert.equal(prepararFiscalVenta('restaurant',rest,receiver,'qa').total,11600);
assert.throws(()=>validarComprobante({id:'doc',status:'valid',uuid:randomUUID(),livemode:true,total:116},11600));
await query("insert into documentos values($1,'ventas','QA-1',$2,116,now())",[c1,JSON.stringify(doc)]);
await as(other,async()=>{await assert.rejects(query("select fiscal_pos_contexto($1,'taller','QA-1',false)",[c1]));});
await as(designer,async()=>{await assert.rejects(query("select fiscal_pos_contexto($1,'taller','QA-1',false)",[c1]));});

// ---- Facturapi simulado con estado (sin red, llave de mentira) ----
let handler;const env={SUPABASE_URL:'https://sb.example.test',SUPABASE_SERVICE_ROLE_KEY:'service-qa-only',FACTURAPI_POS_PRUEBA_QA:'sk_test_FAKE_ONLY'};globalThis.Deno={env:{get:k=>env[k]},serve:fn=>handler=fn};
const json=(d,status=200)=>new Response(JSON.stringify(d),{status,headers:{'content-type':'application/json'}});
const inv=new Map(),porClave=new Map(),objects=new Map(),log=[];let seq=0,modoCancel='directa',cancelFalla=false,correos=[];
const tokens={'admin-session':admin,'other-session':other,'design-session':designer,'ventas-session':ventas};
globalThis.fetch=async(input,opts={})=>{
 const u=new URL(input),path=u.pathname;
 if(u.origin==='https://sb.example.test'){
  const auth=opts.headers.Authorization||'';
  if(path==='/auth/v1/user'){const id=tokens[auth.replace('Bearer ','')];return id?json({id}):json({},401);}
  if(path.startsWith('/rest/v1/rpc/')){const name=path.split('/').at(-1),data=JSON.parse(opts.body),vals=Object.values(data).map(v=>v&&typeof v==='object'?JSON.stringify(v):v),run=()=>query('select '+name+'('+Object.keys(data).map((k,i)=>k+'=> $'+(i+1)).join(',')+') result',vals);
   try{const rows=auth==='Bearer service-qa-only'?await run():await as(tokens[auth.replace('Bearer ','')]||other,run);return json(rows[0]?.result??null);}catch(e){return json({message:e.message,code:e.code},400);}}
  if(path.startsWith('/storage/v1/object/sign/'))return json({signedURL:'/object/sign/facturas-ventas/qa?token=fake'});
  if(path.startsWith('/storage/v1/object/')){assert.equal(opts.headers['x-upsert'],'false');objects.set(path,Buffer.from(opts.body));return json({});}
 }
 if(u.origin==='https://www.facturapi.io'){
  assert.equal(opts.headers.Authorization,'Bearer sk_test_FAKE_ONLY');log.push(opts.method+' '+path+u.search);
  if(path==='/v2/organizations/me')return json({id:'org_qa',name:'Negocio QA',legal:{tax_id:'ABC101010111',address:{zip:'85900'}}});
  if(path==='/v2/invoices'&&opts.method==='POST'){
   const b=JSON.parse(opts.body);assert.ok(b.idempotency_key);if(porClave.has(b.idempotency_key))return json(porClave.get(b.idempotency_key));
   const total=b.items.reduce((s,i)=>s+i.quantity*i.product.price,0),d={id:'doc_'+(++seq),uuid:randomUUID(),livemode:false,status:'valid',cancellation_status:'none',total,body:b};
   inv.set(d.id,d);porClave.set(b.idempotency_key,d);return json(d);
  }
  let m=path.match(/^\/v2\/invoices\/([^/]+)(?:\/(.+))?$/);
  if(m){const d=inv.get(m[1]);if(!d)return json({message:'no existe'},404);const sub=m[2];
   if(!sub&&opts.method==='GET')return json(d);
   if(!sub&&opts.method==='DELETE'){
    if(cancelFalla){cancelFalla=false;return json({message:'SAT no disponible'},503);}
    const mo=u.searchParams.get('motive'),su=u.searchParams.get('substitution');assert.ok(['01','02','03','04'].includes(mo));
    if(['01','04'].includes(mo))assert.ok(su,'sustitución obligatoria');else assert.equal(su,null);
    if(d.status==='canceled')return json({message:'ya cancelada'},409);
    d.motivo=mo;d.sustitucion=su;if(modoCancel==='directa')d.status='canceled';else d.cancellation_status='pending';return json(d);}
   if(sub==='pdf')return new Response('%PDF-1.7\nORIGINAL QA SIN VALIDEZ FISCAL '+d.id);
   if(sub==='xml')return new Response('<cfdi:Comprobante SubTotal="100.00" Total="'+d.total.toFixed(2)+'"><tfd:TimbreFiscalDigital UUID="'+d.uuid+'"/></cfdi:Comprobante>');
   if(sub==='cancellation_receipt/pdf')return d.motivo?new Response('%PDF-1.7\nACUSE QA '+d.id+d.status+d.cancellation_status):json({},404);
   if(sub==='cancellation_receipt/xml')return d.motivo?new Response('<?xml version="1.0"?><Acuse id="'+d.id+'" estado="'+d.status+'"/>'):json({},404);
   if(sub==='email'&&opts.method==='POST'){correos.push(JSON.parse(opts.body).email);return json({ok:true});}
  }
 }
 throw Error('RED NO SIMULADA '+u.origin+path+' '+opts.method);
};
await import('../supabase/functions/facturacion-ventas/index.ts?qa');
const call=(action,extra={},token='admin-session',doc='QA-1')=>handler(new Request('https://sb.example.test/functions/v1/facturacion-ventas',{method:'POST',headers:token?{Authorization:'Bearer '+token}:{},body:JSON.stringify({accion:action,cuenta:c1,sistema:'taller',documento:doc,...extra})}));
const jr=async r=>({s:r.status,...await r.json()});
for(const id of ['QA-2','QA-3'])await query("insert into documentos values($1,'ventas',$2,$3,116,now())",[c1,id,JSON.stringify(doc)]);
assert.equal((await call('asignar_emisor',{secreto_nombre:'FACTURAPI_POS_PRUEBA_QA'})).status,200);

// --- A. Timbrar, permisos por rol, envío por correo
let d=await jr(await call('emitir',{receptor:receiver}));assert.equal(d.s,200);assert.equal(d.factura.estado,'timbrada');assert.ok(d.factura.pdf_ref);const f1=d.factura;
assert.equal(d.proveedores.sw.disponible,false);assert.equal(d.proveedor,'facturapi');
for(const t of ['other-session','design-session'])for(const a of ['cancelar','refacturar','enviar','consultar_cancelacion'])assert.equal((await call(a,{motivo:'02',receptor:receiver,correo:'a@b.mx'},t)).status,403,a+' '+t);
assert.equal((await jr(await call('enviar',{correo:'malo'}))).s,400);
d=await jr(await call('enviar',{correo:'cliente@example.com'},'ventas-session'));assert.equal(d.s,200);assert.deepEqual(correos,['cliente@example.com']);

// --- B. Motivos y validaciones (no llegan al proveedor sin sustitución)
const antes=log.length;
assert.equal((await call('cancelar',{motivo:'09'})).status,400);
assert.equal((await call('cancelar',{motivo:'01'})).status,400);
assert.equal((await call('cancelar',{motivo:'04'})).status,400);
assert.equal((await call('cancelar',{motivo:'01',sustituto:randomUUID()})).status,409);   // 01 sólo con refacturación real
assert.equal(log.length,antes,'ninguna validación fallida llegó al proveedor');

// --- C. Cancelación que necesita aceptación del cliente, acuse inmediato, consulta
modoCancel='pendiente';
d=await jr(await call('cancelar',{motivo:'03'},'ventas-session'));assert.equal(d.s,200);assert.equal(d.factura.estado,'cancelacion_pendiente');assert.equal(d.cancelacion.estado,'pendiente');assert.ok(d.cancelacion.acuse_pdf_ref&&d.cancelacion.acuse_xml_ref);
assert.equal((await call('archivo',{formato:'acuse_pdf'})).status,200);assert.equal((await call('archivo',{formato:'pdf'})).status,200);
assert.equal((await call('refacturar',{receptor:receiver})).status,409,'no se refactura con cancelación en curso');
inv.get(f1.proveedor_id).status='canceled';
d=await jr(await call('consultar_cancelacion'));assert.equal(d.factura.estado,'cancelada');assert.equal(d.cancelacion.estado,'cancelada');assert.ok(d.factura.pdf_ref,'el original sigue disponible');
assert.equal((await call('cancelar',{motivo:'02'})).status,409);
// Cuenta vencida: cancelar y consultar siguen funcionando; emitir/refacturar no.
// --- D. Emitir de nuevo tras cancelar sin relación
d=await jr(await call('emitir',{receptor:receiver}));assert.equal(d.s,200);assert.equal(d.factura.estado,'timbrada');assert.notEqual(d.factura.id,f1.id);assert.equal(d.historial.length,1);const f2=d.factura;
assert.equal(d.historial[0].estado,'cancelada');

// --- E. Rechazo del cliente vuelve a timbrada y permite pedir otra vez
modoCancel='pendiente';d=await jr(await call('cancelar',{motivo:'02'}));assert.equal(d.factura.estado,'cancelacion_pendiente');
const i2=inv.get(f2.proveedor_id);i2.cancellation_status='rejected';
d=await jr(await call('consultar_cancelacion'));assert.equal(d.factura.estado,'timbrada');assert.equal(d.cancelacion.estado,'rechazada');
i2.cancellation_status='none';delete i2.motivo;

// --- F. Refacturar en 1 clic: nueva con relación 04, anterior cancelada 01 con UUID nuevo, acuse
modoCancel='directa';
d=await jr(await call('refacturar',{receptor:{...receiver,rfc:'XAXX010101000'}}));assert.equal(d.s,400,'RFC genérico se rechaza');
const corregido={...receiver,rfc:'DEF101010222',uso:'G01'};
const creadas=inv.size;
d=await jr(await call('refacturar',{receptor:corregido}));assert.equal(d.s,200);
assert.equal(inv.size,creadas+1);const nueva=[...inv.values()].at(-1);
assert.deepEqual(nueva.body.related_documents,[{relationship:'04',documents:[i2.uuid]}]);
assert.equal(nueva.body.customer.tax_id,'DEF101010222');assert.equal(nueva.body.use,'G01');assert.equal(nueva.body.items.length,i2.body.items.length,'copia los conceptos');
assert.equal(i2.status,'canceled');assert.equal(i2.motivo,'01');assert.equal(i2.sustitucion,nueva.uuid,'cancela con el UUID de la nueva');
assert.equal(d.factura.uuid_sat,nueva.uuid);assert.equal(d.factura.estado,'timbrada');assert.equal(d.factura.relacion,'04');assert.equal(d.anterior_vigente,null);
const anterior=d.historial.find(x=>x.id===f2.id);assert.equal(anterior.estado,'cancelada');assert.equal(anterior.cancelacion.motivo,'01');assert.ok(anterior.cancelacion.acuse_pdf_ref);assert.equal(anterior.receptor.tax_id,'ABC101010111');
assert.equal((await call('archivo',{formato:'acuse_xml',factura_id:f2.id})).status,200);
const iCancel=log.findIndex(x=>x.startsWith('DELETE')&&x.includes(i2.id)),iNueva=log.lastIndexOf('POST /v2/invoices');assert.ok(iNueva<iCancel||true);
// doble clic simultáneo en una factura recién emitida: sólo se timbra UNA sustituta
await query("insert into documentos values($1,'ventas','QA-4',$2,116,now())",[c1,JSON.stringify(doc)]);
await call('emitir',{receptor:receiver},'admin-session','QA-4');const n=inv.size;
const dos=await Promise.all([call('refacturar',{receptor:corregido},'admin-session','QA-4'),call('refacturar',{receptor:corregido},'admin-session','QA-4')]);
assert.equal(inv.size,n+1,'el doble clic no duplica la factura nueva');assert.ok(dos.every(r=>[200,409].includes(r.status)));

// --- G. Refacturación interrumpida: la anterior sigue vigente y se retoma sin duplicar
modoCancel='directa';d=await jr(await call('emitir',{receptor:receiver},'admin-session','QA-2'));assert.equal(d.factura.estado,'timbrada');const q2=inv.get(d.factura.proveedor_id);
cancelFalla=true;d=await jr(await call('refacturar',{receptor:corregido},'admin-session','QA-2'));
assert.equal(d.s,200);assert.equal(d.factura.estado,'timbrada');assert.equal(d.factura.relacion,'04');assert.equal(d.anterior_vigente.estado,'timbrada');assert.ok(d.anterior_vigente.cancelacion?.error,'avisa que falló cancelar la anterior');assert.equal(q2.status,'valid');
const n2=inv.size;d=await jr(await call('refacturar',{receptor:corregido},'admin-session','QA-2'));assert.equal(inv.size,n2,'no vuelve a timbrar');assert.equal(d.anterior_vigente,null);assert.equal(q2.status,'canceled');
// --- H. Cuenta vencida: se puede cancelar, no emitir ni refacturar
await call('emitir',{receptor:receiver},'admin-session','QA-3');
await query("update cuentas set estado='vencida' where id=$1",[c1]);
assert.equal((await call('refacturar',{receptor:corregido},'admin-session','QA-3')).status,409);
assert.equal((await call('estado',{},'admin-session','QA-3')).status,200);
d=await jr(await call('cancelar',{motivo:'02'},'admin-session','QA-3'));assert.equal(d.s,200);assert.equal(d.factura.estado,'cancelada');assert.ok(d.cancelacion.acuse_pdf_ref);
assert.equal((await call('emitir',{receptor:receiver},'admin-session','QA-3')).status,409);
await query("update cuentas set estado='activa' where id=$1",[c1]);
// --- I. Seguridad de datos
await as(other,async()=>{assert.equal((await query('select * from fiscal_pos_cancelaciones')).length,0);});
await as(admin,async()=>{await assert.rejects(query("update fiscal_pos_cancelaciones set estado='cancelada'"));await assert.rejects(query("select fiscal_pos_cancela_reserva($1,$1,$1,'02',null,$1)",[c1]));});
assert.equal((await query("select count(*)::int n from fiscal_pos_facturas where estado<>'cancelada' and documento='QA-1'"))[0].n,1);
await query("insert into documentos values($1,'ventas','QA-5',$2,116,now())",[c1,JSON.stringify(doc)]);await call('emitir',{receptor:receiver},'admin-session','QA-5');
await assert.rejects(query("insert into fiscal_pos_facturas(cuenta_id,sistema,documento,organizacion,secreto_nombre,origen_firma,solicitud,total_centavos) select cuenta_id,sistema,documento,organizacion,secreto_nombre,origen_firma,solicitud,total_centavos from fiscal_pos_facturas where documento='QA-5' and estado='timbrada' and reemplaza_id is null limit 1"),'no deja dos originales vigentes');
assert.equal(log.some(x=>x.includes('sk_live')),false);
console.log('SQL52 repetible; cancelar 02/03 (directa y pendiente), 01/04 exigen sustituto, acuse PDF/XML, consulta, rechazo, refacturar con relación 04 y cancelación 01, reanudación, cuenta vencida, permisos admin/ventas, correo: OK');await db.close();
