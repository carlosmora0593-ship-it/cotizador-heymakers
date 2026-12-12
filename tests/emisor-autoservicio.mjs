// Autoservicio de sellos (CSD): SQL 55 + función configurar-emisor-cfdi + facturacion-ventas con la llave de la organización.
// Sin red: Supabase va a PGlite y Facturapi es un simulador. Certificados de prueba hechos aquí con openssl.
// Uso: node tests/emisor-autoservicio.mjs  (requiere tmp/stripe/qa/package de PGlite, como los demás).
import fs from 'node:fs';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';import {execFileSync} from 'node:child_process';import os from 'node:os';import path from 'node:path';
import {errorFacturapi,leeCer,revisaCer,validaDatos} from '../supabase/functions/_shared/emisor-cfdi.ts';
const {PGlite}=await import('../tmp/stripe/qa/package/dist/index.js');const db=new PGlite();
const schema=fs.readFileSync('tests/lab-operacion-sql.mjs','utf8').match(/await db.exec\(`([\s\S]*?)`\);/)[1];await db.exec(schema);
await db.exec(`alter table cuentas add column producto text default 'taller';alter table cuentas add column productos text[] default array['taller','restaurant','tiendita'];alter table cuentas add column estado text default 'activa';alter table cuentas add column plan text default 'pro';alter table cuentas add column vence timestamptz default now()+interval '1 month';
create table documentos(cuenta_id uuid,coleccion text,doc_id text,cuerpo jsonb,total numeric,fecha timestamptz,primary key(cuenta_id,coleccion,doc_id));`);
for(const f of ['26-lab-publicidad-facturas.sql','28-facturacion-ventas-prueba.sql','52-cfdi-cancelacion-refacturacion.sql','55-emisor-cfdi-autoservicio.sql','55-emisor-cfdi-autoservicio.sql'])await db.exec(fs.readFileSync('sql/'+f,'utf8'));
const query=async(s,p=[]) => (await db.query(s,p)).rows,one=async(s,p=[]) => (await query(s,p))[0];
const admin=randomUUID(),ventas=randomUUID(),designer=randomUUID(),other=randomUUID(),c1=randomUUID(),c2=randomUUID();
for(const id of [admin,ventas,designer,other])await query('insert into auth.users values($1)',[id]);
await query("insert into cuentas(id,nombre) values($1,'Negocio QA'),($2,'Otro negocio QA')",[c1,c2]);
await query("insert into membresias values($1,$2,'admin'),($3,$2,'ventas'),($4,$2,'diseno'),($5,$6,'admin')",[admin,c1,ventas,designer,other,c2]);
async function as(id,fn){await query("select set_config('request.jwt.claim.sub',$1,false)",[id||'']);await db.exec('set role authenticated');try{return await fn();}finally{await db.exec('reset role');}}

// ---------- 1. Datos y certificado (sin red) ----------
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'csdqa-'));
const cert=(nombre,subj)=>{const out=path.join(tmp,nombre+'.cer');execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-keyout',path.join(tmp,nombre+'.pem'),'-out',out,'-outform','DER','-days','400','-subj',subj],{stdio:'ignore'});return new Uint8Array(fs.readFileSync(out));};
const csd=cert('csd','/CN=NEGOCIO QA/x500UniqueIdentifier=ABC101010111 \\/ XEXX010101000/OU=Matriz');
const fiel=cert('fiel','/CN=NEGOCIO QA/x500UniqueIdentifier=ABC101010111 \\/ XEXX010101000');
const ajeno=cert('ajeno','/CN=OTRO/x500UniqueIdentifier=ZZZ101010111/OU=Matriz');
const llaveFalsa=new Uint8Array([0x30,0x82,0x01,0x00,...new Array(60).fill(7)]);
let info=leeCer(csd);assert.equal(info.rfc,'ABC101010111');assert.equal(info.esFiel,false);assert.ok(info.hasta>new Date());
assert.equal(leeCer(fiel).esFiel,true);
assert.throws(()=>revisaCer(leeCer(fiel),'ABC101010111'),/e\.firma \(FIEL\)/);
assert.throws(()=>revisaCer(info,'ABC101010111',new Date(Date.now()+500*86400000)),/ya vencieron/);
assert.throws(()=>revisaCer(leeCer(ajeno),'ABC101010111'),/RFC ZZZ101010111/);
assert.throws(()=>leeCer(new Uint8Array([1,2,3])),/No pudimos leer/);
assert.throws(()=>validaDatos({rfc:'abc',razon:'X',regimen:'601',cp:'85900',serie:'A',folio:1}),/RFC/);
assert.throws(()=>validaDatos({rfc:'ABC101010111',razon:'MI EMPRESA SA DE CV',regimen:'601',cp:'85900',serie:'A',folio:1}),/régimen societario/);
assert.throws(()=>validaDatos({rfc:'ABC101010111',razon:'MI EMPRESA',regimen:'612',cp:'85900',serie:'A',folio:1}),/personas físicas/);
assert.equal(validaDatos({rfc:'abc101010111',razon:' mi  empresa ',regimen:'626',cp:'85900',serie:'a',folio:'5'}).serie,'A');
for(const[txt,re]of [['La contraseña de la llave privada es incorrecta',/contraseña de la llave privada/],['The certificate is a FIEL, not a CSD',/e\.firma/],['El certificado ha expirado',/vencieron/],['Something weird',/Facturapi/]])assert.match(errorFacturapi(400,txt,'certificado').message,re,txt);
assert.match(errorFacturapi(401,'','organizacion').message,/Nuvoor/);assert.equal(errorFacturapi(502,'','prueba').status,503);
assert.ok(!errorFacturapi(400,'clave secreta123 mal','certificado',['secreta123']).message.includes('secreta123'),'la contraseña nunca vuelve en un error');

// ---------- 2. SQL: permisos ----------
let f=await as(admin,()=>one('select fiscal_emisor_ficha($1) r',[c1]));assert.equal(f.r.conectado,false);assert.equal(f.r.puede_editar,true);
f=await as(ventas,()=>one('select fiscal_emisor_ficha($1) r',[c1]));assert.equal(f.r.puede_editar,false);
for(const u of [designer,other])await as(u,async()=>assert.rejects(query('select fiscal_emisor_ficha($1)',[c1])));
for(const fn of ["fiscal_emisor_autoservicio_contexto($1,$2)","fiscal_emisor_autoservicio_reserva($1,$2,'org_x')","fiscal_emisor_autoservicio_guarda($1,$2,'org_x','{}'::jsonb)"])
 await as(admin,async()=>assert.rejects(query('select '+fn,[admin,c1]),/permission denied/,fn+' es sólo del servidor'));
await assert.rejects(query("select fiscal_emisor_autoservicio_contexto($1,$2)",[ventas,c1]),/administrador/);
await assert.rejects(query("select fiscal_emisor_autoservicio_contexto($1,$2)",[other,c1]),/administrador/);

// ---------- 3. Supabase + Facturapi simulados ----------
const handlers=[];const env={SUPABASE_URL:'https://sb.example.test',SUPABASE_SERVICE_ROLE_KEY:'service-qa-only',FACTURAPI_USER_KEY:'sk_user_FAKE_ONLY'};
globalThis.Deno={env:{get:k=>env[k]},serve:fn=>handlers.push(fn)};
const json=(d,status=200)=>new Response(JSON.stringify(d),{status,headers:{'content-type':'application/json'}});
const tokens={'admin-session':admin,'ventas-session':ventas,'design-session':designer,'other-session':other};
const orgs=new Map(),inv=new Map(),log=[];let nOrg=0,nInv=0,claveBuena='clave-correcta',vistos=[];
const orgDeLlave=a=>{const m=/^Bearer sk_test_ORG_(.+)$/.exec(a||'');return m?m[1]:null;};
globalThis.fetch=async(input,opts={})=>{
 const u=new URL(input),p=u.pathname,auth=opts.headers?.Authorization||'';
 if(u.origin==='https://sb.example.test'){
  if(p==='/auth/v1/user'){const id=tokens[auth.replace('Bearer ','')];return id?json({id}):json({},401);}
  if(p.startsWith('/rest/v1/rpc/')){const name=p.split('/').at(-1),data=JSON.parse(opts.body),vals=Object.values(data).map(v=>v&&typeof v==='object'?JSON.stringify(v):v),run=()=>query('select '+name+'('+Object.keys(data).map((k,i)=>k+'=> $'+(i+1)).join(',')+') result',vals);
   try{const rows=auth==='Bearer service-qa-only'?await run():await as(tokens[auth.replace('Bearer ','')]||other,run);return json(rows[0]?.result??null);}catch(e){return json({message:e.message,code:e.code},400);}}
  if(p.startsWith('/storage/v1/object/sign/'))return json({signedURL:'/object/sign/facturas-ventas/qa?token=fake'});
  if(p.startsWith('/storage/v1/object/'))return json({});
 }
 if(u.origin==='https://www.facturapi.io'){
  log.push((opts.method||'GET')+' '+p);
  const om=p.match(/^\/v2\/organizations(?:\/([^/]+))?(?:\/(.+))?$/);
  if(om&&om[1]!=='me'){
   assert.equal(auth,'Bearer sk_user_FAKE_ONLY','las rutas de organizaciones usan la User Key');
   assert.equal(opts.headers['Accept-Language'],'es');
   if(!om[1]&&opts.method==='POST'){const id='org'+(++nOrg);orgs.set(id,{id,name:JSON.parse(opts.body).name,legal:{},certificate:{has_certificate:false},series:[]});return json(orgs.get(id));}
   const o=orgs.get(om[1]);if(!o)return json({message:'Organization not found'},404);const sub=om[2]||'';
   if(!sub&&(opts.method||'GET')==='GET')return json(o);
   if(sub==='legal'&&opts.method==='PUT'){const b=JSON.parse(opts.body);assert.ok(b.name&&b.legal_name&&b.tax_system&&b.address?.zip);o.legal={...o.legal,...b};return json(o);}
   if(sub==='certificate'&&opts.method==='PUT'){
    assert.ok(opts.body instanceof FormData);const cer=opts.body.get('cer'),key=opts.body.get('key'),pw=opts.body.get('password');vistos.push(pw);
    assert.ok(cer instanceof Blob&&key instanceof Blob);
    if(pw!==claveBuena)return json({message:'La contraseña de la llave privada es incorrecta'},400);
    o.legal.tax_id='ABC101010111';o.certificate={has_certificate:true,updated_at:new Date().toISOString(),expires_at:new Date(Date.now()+20*86400000).toISOString(),serial_number:'30001000000500003416'};return json(o);}
   if(sub==='apikeys/test')return json('sk_test_ORG_'+o.id);
   if(sub==='series-group'&&(opts.method||'GET')==='GET')return json(o.series);
   if(sub==='series-group'&&opts.method==='POST'){const b=JSON.parse(opts.body);o.series.push({series:b.series,next_folio:b.next_folio,next_folio_test:b.next_folio_test});return json(o.series.at(-1));}
   if(sub==='series-group/default-series'&&opts.method==='PUT'){o.serie=JSON.parse(opts.body).series;return json({});}
   const sm=sub.match(/^series-group\/([^/]+)$/);if(sm&&opts.method==='PUT'){const s=o.series.find(x=>x.series===decodeURIComponent(sm[1]));Object.assign(s,JSON.parse(opts.body));return json(s);}
  }
  const org=orgDeLlave(auth);assert.ok(org,'las facturas usan la llave TEST de la organización: '+auth);
  if(p==='/v2/organizations/me')return json({id:org,legal:orgs.get(org).legal});
  if(p==='/v2/invoices'&&opts.method==='POST'){
   const b=JSON.parse(opts.body),o=orgs.get(org),s=o.series.find(x=>x.series===(b.series||o.serie));const folio=s?s.next_folio_test++:1;
   const total=b.items.reduce((t,i)=>t+i.quantity*i.product.price*(i.product.tax_included===false?1.16:1),0);
   const d={id:'doc_'+(++nInv),uuid:randomUUID(),livemode:false,status:'valid',cancellation_status:'none',total:Math.round(total*100)/100,series:s?.series,folio_number:folio,body:b,org};inv.set(d.id,d);return json(d);
  }
  const im=p.match(/^\/v2\/invoices\/([^/]+)(?:\/(.+))?$/);
  if(im){const d=inv.get(im[1]);if(!im[2])return json(d);if(im[2]==='pdf')return new Response('%PDF-1.7\nPRUEBA '+d.id);if(im[2]==='xml')return new Response('<cfdi:Comprobante SubTotal="100.00" Total="'+d.total.toFixed(2)+'"><tfd:TimbreFiscalDigital UUID="'+d.uuid+'"/></cfdi:Comprobante>');}
 }
 throw Error('RED NO SIMULADA '+u.origin+p+' '+opts.method);
};
await import('../supabase/functions/configurar-emisor-cfdi/index.ts?qa');
await import('../supabase/functions/facturacion-ventas/index.ts?qa');
const [conf,ventasFn]=handlers;
const URLF='https://sb.example.test/functions/v1/configurar-emisor-cfdi';
const jr=async r=>({s:r.status,...await r.json()});
const datos={rfc:'ABC101010111',razon_social:'NEGOCIO QA',regimen:'601',cp:'85900',serie:'A',folio:'1'};
function form(extra={},archivos={}){const fd=new FormData();fd.set('negocio_id',c1);for(const[k,v]of Object.entries({...datos,...extra}))fd.set(k,v);
 if(archivos.cer)fd.set('cer',new File([archivos.cer],archivos.cerNombre||'00001000000500003416.cer'));if(archivos.key)fd.set('key',new File([archivos.key],'Claveprivada_FIEL.key'));if(archivos.password!=null)fd.set('password',archivos.password);return fd;}
const configurar=(fd,token='admin-session')=>conf(new Request(URLF,{method:'POST',headers:token?{Authorization:'Bearer '+token}:{},body:fd}));
const accion=(accion,token='admin-session',cuenta=c1)=>conf(new Request(URLF,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({accion,negocio_id:cuenta})}));
const buenos={cer:csd,key:llaveFalsa,password:'clave-correcta'};

// ---------- 4. Validaciones y permisos antes de Facturapi ----------
assert.equal((await configurar(form({},buenos),null)).status,401);
let d=await jr(await configurar(form({},buenos),'design-session'));assert.equal(d.s,403);assert.match(d.error,/administrador/);
d=await jr(await configurar(form({},buenos),'ventas-session'));assert.equal(d.s,403);
d=await jr(await configurar(form({},buenos),'other-session'));assert.equal(d.s,403,'un admin de otro negocio no configura éste');
d=await jr(await configurar(form({rfc:'XYZ'},buenos)));assert.equal(d.s,400);assert.match(d.error,/RFC/);
d=await jr(await configurar(form({razon_social:'NEGOCIO QA S.A. DE C.V.'},buenos)));assert.equal(d.s,400);assert.match(d.error,/régimen societario/);
d=await jr(await configurar(form({},{cer:csd})));assert.equal(d.s,400);assert.match(d.error,/\.cer, el archivo \.key y escribe la contraseña/);
d=await jr(await configurar(form({},{...buenos,cer:fiel})));assert.equal(d.s,422);assert.match(d.error,/e\.firma \(FIEL\)/);
d=await jr(await configurar(form({},{...buenos,cer:ajeno})));assert.equal(d.s,422);assert.match(d.error,/RFC ZZZ101010111/);
assert.equal(log.length,0,'ningún error de captura llegó a Facturapi');
d=await jr(await configurar(form()));assert.equal(d.s,422,'la primera vez se piden los sellos');assert.match(d.error,/Sube tus sellos/);
assert.equal(nOrg,1);let fila=await one('select * from fiscal_pos_emisores where cuenta_id=$1',[c1]);assert.equal(fila.activo,false,'la reserva no activa la facturación');assert.equal(fila.org_autoservicio,'org1');

// ---------- 5. Contraseña incorrecta → mensaje claro, no se crea otra organización ----------
d=await jr(await configurar(form({},{...buenos,password:'clave-mala-123'})));assert.equal(d.s,422);assert.match(d.error,/contraseña de la llave privada \(\.key\) no es correcta/);
assert.ok(!JSON.stringify(d).includes('clave-mala-123'));assert.equal(nOrg,1,'reintentar no deja organizaciones huérfanas');

// ---------- 6. Conexión correcta ----------
d=await jr(await configurar(form({folio:'5'},buenos)));assert.equal(d.s,200,d.error);
assert.equal(d.ficha.conectado,true);assert.equal(d.ficha.autoservicio,true);assert.equal(d.ficha.rfc,'ABC101010111');assert.equal(d.ficha.serie_cfdi,'A');assert.equal(d.ficha.folio_cfdi,5);assert.ok(d.ficha.dias_para_vencer<30,'avisa vencimiento cercano');
assert.equal(orgs.get('org1').serie,'A');assert.equal(orgs.get('org1').series[0].next_folio_test,5);assert.equal(orgs.get('org1').legal.legal_name,'NEGOCIO QA');
fila=await one('select * from fiscal_pos_emisores where cuenta_id=$1',[c1]);
assert.equal(fila.activo,true);assert.equal(fila.organizacion,'org1');assert.equal(fila.secreto_nombre,'FACTURAPI_POS_PRUEBA_AUTOSERVICIO');assert.equal(fila.regimen,'601');assert.ok(fila.csd_vigencia_hasta);
const todo=JSON.stringify(await query('select * from fiscal_pos_emisores'));for(const secreto of ['clave-correcta','sk_test_','sk_user_'])assert.ok(!todo.includes(secreto),'nada secreto en la tabla: '+secreto);
assert.deepEqual([...new Set(vistos)],['clave-mala-123','clave-correcta'],'la contraseña sólo fue a Facturapi');

// ---------- 7. Estado: admin en vivo, ventas sólo lectura ----------
d=await jr(await accion('estado'));assert.equal(d.s,200);assert.equal(d.en_vivo,true);assert.equal(d.disponible,true);assert.equal(d.puede_editar,true);assert.ok(!('organizacion' in d)&&!('secreto_nombre' in d));
d=await jr(await accion('estado','ventas-session'));assert.equal(d.s,200);assert.equal(d.puede_editar,false);assert.equal(d.conectado,true);assert.equal(d.en_vivo,undefined);
d=await jr(await accion('estado','design-session'));assert.equal(d.s,403);
d=await jr(await accion('prueba','ventas-session'));assert.equal(d.s,403,'sólo el admin emite el timbre de prueba');

// ---------- 8. Facturar una venta con la organización de autoservicio ----------
const receiver={rfc:'EKU9003173C9',razon:'ESCUELA KEMPER URGATE',cp:'42501',regimen:'601',uso:'G03',metodo:'PUE',forma:'03'};
const sale={total:116,estado:'pagado',pago:'Transferencia',method:'transferencia',recibido:116,received:116,cfdi:{version:1,total:116,forma:'03',conceptos:[{descripcion:'Trabajo de muestra',cantidad:2,importe:116,clave:'82121500',unidad:'E48',iva:'16'}]}};
await query("insert into documentos values($1,'ventas','QA-1',$2,116,now())",[c1,JSON.stringify({venta:sale})]);
const vcall=(a,extra={})=>ventasFn(new Request('https://sb.example.test/functions/v1/facturacion-ventas',{method:'POST',headers:{Authorization:'Bearer admin-session'},body:JSON.stringify({accion:a,cuenta:c1,sistema:'taller',documento:'QA-1',...extra})}));
d=await jr(await vcall('estado'));assert.equal(d.emisor.rfc,'ABC101010111');
d=await jr(await vcall('emitir',{receptor:receiver}));assert.equal(d.s,200,d.error);assert.equal(d.factura.estado,'timbrada');
assert.equal([...inv.values()].at(-1).org,'org1');assert.equal(orgs.get('org1').series[0].next_folio_test,6);
assert.equal(Number((await one('select count(*) n from fiscal_pos_facturas where cuenta_id=$1',[c1])).n),1);
// facturacion-ventas no acepta el nombre de autoservicio como secreto manual
d=await jr(await vcall('asignar_emisor',{secreto_nombre:'FACTURAPI_POS_PRUEBA_AUTOSERVICIO'}));assert.notEqual(d.s,200);

// ---------- 9. Timbre de prueba: no gasta timbres del plan ----------
d=await jr(await accion('prueba'));assert.equal(d.s,200,d.error);assert.ok(d.uuid);assert.equal(d.serie,'A');assert.equal(d.folio,6);assert.ok(Buffer.from(d.pdf_base64,'base64').toString().startsWith('%PDF-'));
const pr=[...inv.values()].at(-1).body;assert.equal(pr.customer.tax_id,'ABC101010111');assert.equal(pr.use,'S01');
assert.equal(Number((await one('select count(*) n from fiscal_pos_facturas where cuenta_id=$1',[c1])).n),1,'el timbre de prueba no se registra como factura');

// ---------- 10. Actualizar: sólo datos, folio no retrocede, otra organización bloqueada ----------
d=await jr(await configurar(form({folio:'3'})));assert.equal(d.s,422);assert.match(d.error,/ya va en el folio 7/);
d=await jr(await configurar(form({folio:'10',regimen:'626',razon_social:'NEGOCIO QA NUEVO'})));assert.equal(d.s,200,d.error);assert.equal(d.ficha.regimen,'626');assert.equal(orgs.get('org1').series[0].next_folio_test,10);
assert.equal(nOrg,1,'actualizar reutiliza la misma organización');
await query("update fiscal_pos_emisores set org_autoservicio=null where cuenta_id=$1",[c1]);
await assert.rejects(query("select fiscal_emisor_autoservicio_reserva($1,$2,'org_otra')",[admin,c1]).then(()=>query("select fiscal_emisor_autoservicio_guarda($1,$2,'org_otra',$3::jsonb)",[admin,c1,JSON.stringify({rfc:'ABC101010111',razon:'NEGOCIO QA',regimen:'601',cp:'85900',serie:'A',folio:1,csd_vigencia_hasta:new Date(Date.now()+86400000).toISOString()})])),/otro emisor|facturas/,'no cambia de organización si ya hay facturas con otra');
await query("update fiscal_pos_emisores set org_autoservicio='org1' where cuenta_id=$1",[c1]);

// ---------- 11. Sin FACTURAPI_USER_KEY ----------
delete env.FACTURAPI_USER_KEY;
d=await jr(await accion('estado'));assert.equal(d.s,200);assert.equal(d.disponible,false);
d=await jr(await configurar(form({folio:'10'})));assert.equal(d.s,503);assert.match(d.error,/Nuvoor/);
env.FACTURAPI_USER_KEY='sk_user_FAKE_ONLY';

fs.rmSync(tmp,{recursive:true,force:true});
console.log('OK emisor-autoservicio: SQL 55 dos veces, permisos, CSD/FIEL/RFC, contraseña, organización única, folios, facturación y timbre de prueba');
