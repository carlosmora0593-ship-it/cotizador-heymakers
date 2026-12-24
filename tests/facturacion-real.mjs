// Facturación real (SQL 65): el mismo recorrido de tests/emisor-autoservicio.mjs y, al final, el paso a modo real:
// interruptor FACTURACION_REAL, plan de Facturapi, llave LIVE guardada en Vault (simulado), timbrado real,
// facturas de prueba que no estorban, cancelación con la llave correcta y regreso a pruebas.
// Sin red: Supabase va a PGlite y Facturapi es un simulador. Uso: node tests/facturacion-real.mjs
import fs from 'node:fs';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';import {execFileSync} from 'node:child_process';import os from 'node:os';import path from 'node:path';
import {errorFacturapi,leeCer,revisaCer,validaDatos} from '../supabase/functions/_shared/emisor-cfdi.ts';
import {AVISO_VERSION,avisoParaPantalla,hexUtf16} from '../supabase/functions/_shared/aviso-legal.ts';
import {createRequire} from 'node:module';
const {PDFDocument,StandardFonts}=createRequire(import.meta.url)('../public/vendor/pdf-lib-1.17.1.min.js');
const {PGlite}=await import('../tmp/stripe/qa/package/dist/index.js');const db=new PGlite();
const schema=fs.readFileSync('tests/lab-operacion-sql.mjs','utf8').match(/await db.exec\(`([\s\S]*?)`\);/)[1];await db.exec(schema);
await db.exec(`alter table cuentas add column producto text default 'taller';alter table cuentas add column productos text[] default array['taller','restaurant','tiendita'];alter table cuentas add column estado text default 'activa';alter table cuentas add column plan text default 'pro';alter table cuentas add column vence timestamptz default now()+interval '1 month';
alter table auth.users add column if not exists email text;
create table documentos(cuenta_id uuid,coleccion text,doc_id text,cuerpo jsonb,total numeric,fecha timestamptz,primary key(cuenta_id,coleccion,doc_id));`);
// Vault de Supabase, simulado: guarda en claro, pero sólo lo lee el servidor (como el real).
await db.exec(`create schema if not exists vault;create table vault.secrets(id uuid primary key default gen_random_uuid(),secret text,name text unique,description text);
create function vault.create_secret(s text,n text default null,d text default '') returns uuid language sql as $$insert into vault.secrets(secret,name,description) values(s,n,d) returning id$$;
create function vault.update_secret(i uuid,s text) returns void language sql as $$update vault.secrets set secret=s where id=i$$;
create view vault.decrypted_secrets as select id,name,description,secret as decrypted_secret from vault.secrets;
revoke all on schema vault from public;`);
for(const f of ['26-lab-publicidad-facturas.sql','28-facturacion-ventas-prueba.sql','52-cfdi-cancelacion-refacturacion.sql','55-emisor-cfdi-autoservicio.sql','56-aviso-legal-csd.sql','65-facturacion-real.sql','65-facturacion-real.sql'])await db.exec(fs.readFileSync('sql/'+f,'utf8'));
const query=async(s,p=[]) => (await db.query(s,p)).rows,one=async(s,p=[]) => (await query(s,p))[0];
const admin=randomUUID(),ventas=randomUUID(),designer=randomUUID(),other=randomUUID(),lab=randomUUID(),c1=randomUUID(),c2=randomUUID();
for(const id of [admin,ventas,designer,other,lab])await query('insert into auth.users(id,email) values($1,$2)',[id,'qa-'+id.slice(0,8)+'@example.test']);
await query("insert into staff(id,nombre,rol) values($1,'Lab QA','soporte')",[lab]);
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
const handlers=[];const env={SUPABASE_URL:'https://sb.example.test',SUPABASE_SERVICE_ROLE_KEY:'service-qa-only',FACTURAPI_USER_KEY:'sk_user_FAKE_ONLY',FACTURACION_REAL:''};let planActivo=false,livePuts=0;
globalThis.Deno={env:{get:k=>env[k]},serve:fn=>handlers.push(fn)};
const json=(d,status=200)=>new Response(JSON.stringify(d),{status,headers:{'content-type':'application/json'}});
const tokens={'lab-session':lab,'admin-session':admin,'ventas-session':ventas,'design-session':designer,'other-session':other};
const orgs=new Map(),inv=new Map(),log=[],subidos=new Map();let nOrg=0,nInv=0,claveBuena='clave-correcta',vistos=[];
const orgDeLlave=a=>{const m=/^Bearer sk_(?:test|live)_ORG_([^_]+)/.exec(a||'');return m?m[1]:null;},esLive=a=>/^Bearer sk_live_/.test(a||'');
globalThis.fetch=async(input,opts={})=>{
 const u=new URL(input),p=u.pathname,auth=opts.headers?.Authorization||'';
 if(u.origin==='https://sb.example.test'){
  if(p==='/auth/v1/user'){const id=tokens[auth.replace('Bearer ','')];return id?json({id}):json({},401);}
  if(p.startsWith('/rest/v1/rpc/')){const name=p.split('/').at(-1),data=JSON.parse(opts.body),vals=Object.values(data).map(v=>v&&typeof v==='object'?JSON.stringify(v):v),run=()=>query('select '+name+'('+Object.keys(data).map((k,i)=>k+'=> $'+(i+1)).join(',')+') result',vals);
   try{const rows=auth==='Bearer service-qa-only'?await run():await as(tokens[auth.replace('Bearer ','')]||other,run);return json(rows[0]?.result??null);}catch(e){return json({message:e.message,code:e.code},400);}}
  if(p.startsWith('/storage/v1/object/sign/'))return json({signedURL:'/object/sign/facturas-ventas/qa?token=fake'});
  if(p.startsWith('/storage/v1/object/expedientes-legales/')){
   assert.equal(auth,'Bearer service-qa-only','el PDF lo sube el servidor');assert.equal(opts.headers['x-upsert'],'false');assert.equal(opts.headers['Content-Type'],'application/pdf');
   const ruta=p.slice('/storage/v1/object/expedientes-legales/'.length);if(subidos.has(ruta))return json({message:'The resource already exists'},409);subidos.set(ruta,Buffer.from(opts.body));return json({Key:'expedientes-legales/'+ruta});}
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
   if(sub==='apikeys/live'&&opts.method==='PUT'){livePuts++;if(!planActivo)return json({message:'Necesitas un plan activo para usar el modo live'},403);return json('sk_live_ORG_'+o.id+'_K3yQA0nly');}
   if(sub==='series-group'&&(opts.method||'GET')==='GET')return json(o.series);
   if(sub==='series-group'&&opts.method==='POST'){const b=JSON.parse(opts.body);o.series.push({series:b.series,next_folio:b.next_folio,next_folio_test:b.next_folio_test});return json(o.series.at(-1));}
   if(sub==='series-group/default-series'&&opts.method==='PUT'){o.serie=JSON.parse(opts.body).series;return json({});}
   const sm=sub.match(/^series-group\/([^/]+)$/);if(sm&&opts.method==='PUT'){const s=o.series.find(x=>x.series===decodeURIComponent(sm[1]));Object.assign(s,JSON.parse(opts.body));return json(s);}
  }
  const org=orgDeLlave(auth);assert.ok(org,'las facturas usan la llave TEST de la organización: '+auth);
  if(p==='/v2/organizations/me')return json({id:org,legal:orgs.get(org).legal});
  if(p==='/v2/invoices'&&opts.method==='POST'){
   const b=JSON.parse(opts.body),o=orgs.get(org),s=o.series.find(x=>x.series===(b.series||o.serie)),live=esLive(auth);const folio=s?(live?s.next_folio++:s.next_folio_test++):1;
   const total=b.items.reduce((t,i)=>t+i.quantity*i.product.price*(i.product.tax_included===false?1.16:1),0);
   const d={id:'doc_'+(++nInv),uuid:randomUUID(),livemode:live,status:'valid',cancellation_status:'none',total:Math.round(total*100)/100,series:s?.series,folio_number:folio,body:b,org};inv.set(d.id,d);return json(d);
  }
  const im=p.match(/^\/v2\/invoices\/([^/]+)(?:\/(.+))?$/);
  if(im){const d=inv.get(im[1]);assert.equal(d.livemode,esLive(auth),'cada factura se consulta con la llave de su ambiente');
   if(!im[2]&&opts.method==='DELETE'){d.status='canceled';d.cancellation_status='accepted';d.cancelada_con=auth;return json(d);}
   if(im[2]==='cancellation_receipt/pdf')return new Response('%PDF-1.7\nACUSE '+d.id);if(im[2]==='cancellation_receipt/xml')return new Response('<?xml version="1.0"?><Acuse UUID="'+d.uuid+'"/>');
   if(!im[2])return json(d);if(im[2]==='pdf')return new Response('%PDF-1.7\nPRUEBA '+d.id);if(im[2]==='xml')return new Response('<cfdi:Comprobante SubTotal="100.00" Total="'+d.total.toFixed(2)+'"><tfd:TimbreFiscalDigital UUID="'+d.uuid+'"/></cfdi:Comprobante>');}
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
const acepta=async(extra={},token='admin-session',cuenta=c1)=>jr(await conf(new Request(URLF,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json','x-forwarded-for':'203.0.113.7, 10.0.0.1','user-agent':'QA'},body:JSON.stringify({accion:'aceptar',negocio_id:cuenta,version:aviso.version,hash:aviso.hash,rfc:'abc101010111',razon:'NEGOCIO QA',...extra})})));
// Constancia como la arma el navegador (emisor-cfdi.js): pdf-lib con el sello y el folio en los metadatos.
async function constancia(a,{sello=a.sello,id=a.id}={}){const pdf=await PDFDocument.create(),pg=pdf.addPage([612,792]),f=await pdf.embedFont(StandardFonts.Helvetica);
 pg.drawText('Constancia de aceptacion - Nuvoor Lab',{x:50,y:740,size:14,font:f});pdf.setSubject(sello);pdf.setKeywords([id,a.version,a.hash]);return new Uint8Array(await pdf.save({useObjectStreams:false}));}
const conAviso=(a,pdf)=>({aceptacion_id:a.id,...(pdf?{aceptacion_pdf:new File([pdf],'aviso.pdf',{type:'application/pdf'})}:{})});
const aviso=await avisoParaPantalla();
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
// ---------- 4b. Aviso de Privacidad y Carta de Responsabilidad CSD (SQL 56) ----------
d=await jr(await accion('estado'));assert.equal(d.s,200);assert.equal(d.aviso.version,AVISO_VERSION);assert.equal(d.aviso.listo,true);assert.match(d.aviso.hash,/^[0-9a-f]{64}$/);assert.ok(d.aviso.secciones.length>=2);
assert.ok(!('timbres' in d),'sin SQL 94 el cupo de timbres no aparece (ni como null)');assert.ok(!JSON.stringify(d).includes('null,"aviso"'));
d=await jr(await configurar(form({},buenos)));assert.equal(d.s,422,'sin aviso aceptado no se cargan sellos');assert.match(d.error,/Acepta el Aviso de Privacidad/);
d=await acepta({hash:'0'.repeat(64)});assert.equal(d.s,409);assert.match(d.error,/aviso se actualizó/);
d=await acepta({},'ventas-session');assert.notEqual(d.s,200,'ventas no acepta por el negocio');
d=await acepta({},'other-session');assert.notEqual(d.s,200,'un admin de otro negocio no acepta por éste');
d=await acepta();assert.equal(d.s,200,d.error);const ac=d.aceptacion;
assert.match(ac.id,/^[0-9a-f-]{36}$/);assert.match(ac.sello,/^[0-9a-f]{64}$/);assert.equal(ac.correo,'qa-'+admin.slice(0,8)+'@example.test');assert.equal(ac.rfc,'ABC101010111');assert.equal(ac.version,AVISO_VERSION);assert.equal(ac.hash,aviso.hash);
let fa=await one('select * from fiscal_aceptaciones_legales where id=$1',[ac.id]);assert.equal(fa.ip,'203.0.113.7');assert.equal(fa.usuario_id,admin);assert.equal(fa.cuenta_id,c1);assert.equal(fa.pdf_path,null);
await as(admin,async()=>assert.rejects(query('select * from fiscal_aceptaciones_legales'),/permission denied/,'la tabla no se lee directo desde el navegador'));
for(const fn of ["fiscal_aviso_registra($1,$2,'{}'::jsonb)","fiscal_aviso_para_sellos($1,$2,gen_random_uuid(),'x')","fiscal_aviso_adjunta_pdf($1,$2,gen_random_uuid(),'x','x')","fiscal_emisor_aviso_vincula($1,$2,gen_random_uuid(),null)"])
 await as(admin,async()=>assert.rejects(query('select '+fn,[admin,c1]),/permission denied/,fn+' es sólo del servidor'));
const pdfBueno=await constancia(ac);
d=await jr(await configurar(form(conAviso(ac,await constancia(ac,{sello:'f'.repeat(64)})),buenos)));assert.equal(d.s,422,'PDF con otro sello');assert.match(d.error,/no corresponde/);
d=await jr(await configurar(form(conAviso(ac,new TextEncoder().encode('no soy pdf')),buenos)));assert.equal(d.s,422);
d=await jr(await configurar(form(conAviso(ac),buenos)));assert.equal(d.s,422,'falta el PDF la primera vez');assert.match(d.error,/No llegó el PDF/);
const otraAc=(await acepta({},'other-session',c2)).aceptacion;assert.ok(otraAc?.id,'el admin del otro negocio sí acepta el suyo');
d=await jr(await configurar(form(conAviso(otraAc,await constancia(otraAc)),buenos)));assert.equal(d.s,409,'no se usa la aceptación de otro negocio');assert.match(d.error,/Acepta el Aviso/);
assert.equal(subidos.size,0,'nada se subió con aceptaciones inválidas');
assert.equal(log.length,0,'ningún error de captura llegó a Facturapi');
d=await jr(await configurar(form()));assert.equal(d.s,422,'la primera vez se piden los sellos');assert.match(d.error,/Sube tus sellos/);
assert.equal(nOrg,1);let fila=await one('select * from fiscal_pos_emisores where cuenta_id=$1',[c1]);assert.equal(fila.activo,false,'la reserva no activa la facturación');assert.equal(fila.org_autoservicio,'org1');

// ---------- 5. Contraseña incorrecta → mensaje claro, no se crea otra organización ----------
d=await jr(await configurar(form(conAviso(ac,pdfBueno),{...buenos,password:'clave-mala-123'})));assert.equal(d.s,422);assert.match(d.error,/contraseña de la llave privada \(\.key\) no es correcta/);
assert.ok(!JSON.stringify(d).includes('clave-mala-123'));assert.equal(nOrg,1,'reintentar no deja organizaciones huérfanas');

// ---------- 6. Conexión correcta ----------
assert.equal(subidos.size,1,'la constancia se guardó antes de hablar con Facturapi');
const ruta=c1+'/aviso-csd-'+ac.id+'.pdf';assert.ok(subidos.has(ruta),'ruta privada por negocio');assert.ok(subidos.get(ruta).toString('latin1').toUpperCase().includes(hexUtf16(ac.sello)));
d=await jr(await configurar(form({folio:'5',...conAviso(ac)},buenos)));assert.equal(d.s,200,d.error);assert.equal(subidos.size,1,'el reintento no vuelve a subir el PDF');
fa=await one('select * from fiscal_aceptaciones_legales where id=$1',[ac.id]);assert.equal(fa.pdf_path,ruta);assert.match(fa.pdf_sha256,/^[0-9a-f]{64}$/);assert.ok(fa.usado_en);

assert.equal(d.ficha.conectado,true);assert.equal(d.ficha.autoservicio,true);assert.equal(d.ficha.rfc,'ABC101010111');assert.equal(d.ficha.serie_cfdi,'A');assert.equal(d.ficha.folio_cfdi,5);assert.ok(d.ficha.dias_para_vencer<30,'avisa vencimiento cercano');
assert.equal(orgs.get('org1').serie,'A');assert.equal(orgs.get('org1').series[0].next_folio_test,5);assert.equal(orgs.get('org1').legal.legal_name,'NEGOCIO QA');
fila=await one('select * from fiscal_pos_emisores where cuenta_id=$1',[c1]);
assert.equal(fila.activo,true);assert.equal(fila.organizacion,'org1');assert.equal(fila.aviso_aceptacion_id,ac.id);assert.equal(fila.aviso_pdf_path,ruta);assert.ok(fila.csd_vigencia_desde);assert.equal(fila.secreto_nombre,'FACTURAPI_POS_PRUEBA_AUTOSERVICIO');assert.equal(fila.regimen,'601');assert.ok(fila.csd_vigencia_hasta);
const todo=JSON.stringify(await query('select * from fiscal_pos_emisores'))+JSON.stringify(await query('select * from fiscal_aceptaciones_legales'));for(const secreto of ['clave-correcta','sk_test_','sk_user_'])assert.ok(!todo.includes(secreto),'nada secreto en la tabla: '+secreto);
assert.deepEqual([...new Set(vistos)],['clave-mala-123','clave-correcta'],'la contraseña sólo fue a Facturapi');

// ---------- 7. Estado: admin en vivo, ventas sólo lectura ----------
d=await jr(await accion('estado'));assert.equal(d.s,200);assert.equal(d.en_vivo,true);assert.equal(d.disponible,true);assert.equal(d.puede_editar,true);assert.ok(!('organizacion' in d)&&!('secreto_nombre' in d));
d=await jr(await accion('estado','ventas-session'));assert.equal(d.s,200);assert.equal(d.puede_editar,false);assert.equal(d.conectado,true);assert.equal(d.en_vivo,undefined);
assert.equal(d.aviso.aceptado_en!=null,true);assert.equal(d.aviso.correo,undefined,'ventas no ve el correo de quien aceptó');assert.equal(d.aviso.pdf_path,undefined);
d=await jr(await accion('estado'));assert.equal(d.aviso.pdf_path,ruta,'el admin ve la ruta para descargar');assert.ok(d.aviso.correo);assert.ok(d.csd_vigencia_desde);
d=await jr(await accion('estado','design-session'));assert.equal(d.s,403);
// Expediente en Lab: sólo el equipo de Nuvoor; el bucket lo leen staff y el admin del negocio.
let ex=await as(lab,()=>one('select lab_expediente_lista($1) r',[c1]));assert.equal(ex.r.length,1);assert.equal(ex.r[0].id,ac.id);assert.equal(ex.r[0].tiene_pdf,true);assert.equal(ex.r[0].en_uso,true);
assert.equal((await as(lab,()=>one('select lab_expediente_archivo($1) r',[ac.id]))).r,ruta);
for(const u of [admin,ventas,other])await as(u,async()=>{await assert.rejects(query('select lab_expediente_lista($1)',[c1]));await assert.rejects(query('select lab_expediente_archivo($1)',[ac.id]));});
for(const[u,ok]of [[lab,true],[admin,true],[ventas,false],[designer,false],[other,false]])assert.equal((await as(u,()=>one('select expediente_legal_puede_ver($1) r',[ruta]))).r,ok,'lectura del bucket para '+u);
assert.equal((await as(other,()=>one('select expediente_legal_puede_ver($1) r',['../'+ruta]))).r,false);
// Una aceptación vieja (más de 2 horas) ya no sirve para cargar sellos.
const vieja=(await acepta()).aceptacion;await query("update fiscal_aceptaciones_legales set aceptado_en=now()-interval '3 hours' where id=$1",[vieja.id]);
d=await jr(await configurar(form(conAviso(vieja,await constancia(vieja)),buenos)));assert.equal(d.s,409);assert.match(d.error,/más de 2 horas/);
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

// ---------- 12. Cupo de timbres del plan (SQL 94) si está instalado ----------
await db.exec(`create function timbres_cupo(p_cuenta uuid,p_excluir uuid default null) returns jsonb language sql as $$select jsonb_build_object('plan','maker','mes','2026-12','incluye',30,'usados',2,'restantes',28,'saldo',0,'disponibles',28)$$;`);
d=await jr(await accion('estado'));assert.deepEqual([d.timbres.restantes,d.timbres.incluye],[28,30]);

// ---------- 13. Facturación real (SQL 65) ----------
const accionCon=(a,extra={},token='admin-session')=>conf(new Request(URLF,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({accion:a,negocio_id:c1,...extra})}));
// 13a. Permisos de las funciones nuevas y nada de Vault desde el navegador.
for(const[fn,ps]of [["fiscal_emisor_live_activa($1,$2,'org1',null)",[admin,c1]],["fiscal_emisor_live_desactiva($1,$2)",[admin,c1]],["fiscal_emisor_live_llave($1,'org1')",[c1]]])
 await as(admin,async()=>assert.rejects(query('select '+fn,ps),/permission denied/,fn+' es sólo del servidor'));
await as(admin,async()=>assert.rejects(query('select * from vault.decrypted_secrets'),/permission denied/,'Vault no se lee desde el navegador'));
await assert.rejects(query("select fiscal_emisor_live_activa($1,$2,'org1','sk_live_ORG_org1')",[ventas,c1]),/administrador/,'ventas no activa el modo real');
await assert.rejects(query("update fiscal_pos_emisores set ambiente='live' where cuenta_id=$1",[c1]),/ambiente_check/,'no hay modo real sin llave guardada');
// 13b. Interruptor general apagado: se ve, pero no se puede activar.
d=await jr(await accion('estado'));assert.equal(d.s,200);assert.equal(d.ambiente,'test');assert.deepEqual([d.real.disponible,d.real.ambiente,d.real.listo],[false,'test',false]);
d=await jr(await accionCon('activar_real',{confirmo:true}));assert.equal(d.s,503);assert.match(d.error,/todavía no está encendida/);assert.equal(livePuts,0);
env.FACTURACION_REAL='activada';
d=await jr(await accion('estado'));assert.equal(d.real.disponible,true);
d=await jr(await accionCon('activar_real',{}));assert.equal(d.s,422,'pide confirmación explícita');assert.match(d.error,/Confirma/);
d=await jr(await accionCon('activar_real',{confirmo:true},'ventas-session'));assert.equal(d.s,403);
d=await jr(await accionCon('activar_real',{confirmo:true},'other-session'));assert.equal(d.s,403,'el admin de otro negocio no activa éste');
assert.equal(livePuts,0,'sin permiso no se toca Facturapi');
// 13c. Sin plan en Facturapi: mensaje claro, nada cambia.
d=await jr(await accionCon('activar_real',{confirmo:true}));assert.equal(d.s,503);assert.match(d.error,/plan activo/);assert.equal(livePuts,1);
assert.equal((await one('select ambiente from fiscal_pos_emisores where cuenta_id=$1',[c1])).ambiente,'test');
// 13d. Con plan: llave LIVE creada una vez y guardada sólo en Vault.
planActivo=true;
d=await jr(await accionCon('activar_real',{confirmo:true}));assert.equal(d.s,200,d.error);assert.equal(d.ficha.real.ambiente,'live');assert.equal(d.ficha.real.listo,true);assert.equal(livePuts,2);
fila=await one('select * from fiscal_pos_emisores where cuenta_id=$1',[c1]);assert.equal(fila.ambiente,'live');assert.ok(fila.live_secreto);assert.ok(fila.live_desde);assert.equal(fila.live_por,admin);
assert.equal((await one('select secret from vault.secrets where id=$1',[fila.live_secreto])).secret,'sk_live_ORG_org1_K3yQA0nly');
assert.ok(!JSON.stringify(await query('select * from fiscal_pos_emisores')).includes('sk_live_'),'la llave real no queda en la tabla');
assert.ok(!JSON.stringify(d).includes('sk_live_'),'la llave real no regresa al navegador');
d=await jr(await accion('estado','ventas-session'));assert.equal(d.ambiente,'live');assert.equal(d.real.ambiente,'live');assert.ok(!JSON.stringify(d).includes('sk_live_'));
// 13e. La venta QA-1 ya tenía factura de prueba: no estorba, se timbra de verdad.
const antes=inv.size;
d=await jr(await vcall('estado'));assert.equal(d.ambiente,'live');assert.equal(d.factura,null,'la factura de prueba no se muestra en modo real');assert.equal(d.real_activada,true);
d=await jr(await vcall('emitir',{receptor:receiver}));assert.equal(d.s,200,d.error);assert.equal(d.factura.estado,'timbrada');assert.equal(d.factura.ambiente,'live');assert.equal(d.ambiente,'live');
const real=[...inv.values()].at(-1);assert.equal(inv.size,antes+1);assert.equal(real.livemode,true);assert.ok(!('pdf_custom_section' in real.body),'la factura real no lleva la leyenda de prueba');
assert.match(real.body.external_id,/^nuvoor-pos-live-/);assert.equal(real.folio_number,5,'usa el folio real de la serie');
let fr=await one("select * from fiscal_pos_facturas where cuenta_id=$1 and ambiente='live'",[c1]);assert.match(fr.xml_ref,new RegExp('/'+fr.id+'/live/'));assert.match(fr.pdf_ref,/\/live\//);
assert.equal(Number((await one('select count(*) n from fiscal_pos_facturas where cuenta_id=$1',[c1])).n),2,'la de prueba sigue ahí');
d=await jr(await vcall('archivo',{formato:'pdf'}));assert.equal(d.s,200,d.error);
// 13f. Interruptor apagado: no se timbra en real, pero lo ya timbrado se consulta.
await query("insert into documentos values($1,'ventas','QA-2',$2,116,now())",[c1,JSON.stringify({venta:sale})]);
const vcall2=(a,extra={})=>ventasFn(new Request('https://sb.example.test/functions/v1/facturacion-ventas',{method:'POST',headers:{Authorization:'Bearer admin-session'},body:JSON.stringify({accion:a,cuenta:c1,sistema:'taller',documento:'QA-2',...extra})}));
env.FACTURACION_REAL='';
d=await jr(await vcall2('emitir',{receptor:receiver}));assert.equal(d.s,503);assert.match(d.error,/apagada/);assert.equal(inv.size,antes+1,'nada llegó a Facturapi');
env.FACTURACION_REAL='activada';
// 13g. Cancelar la real usa la llave real y guarda el acuse en /live/acuse/.
d=await jr(await vcall('cancelar',{motivo:'02'}));assert.equal(d.s,200,d.error);assert.equal(d.factura?.estado??d.historial.at(-1).estado,'cancelada');
assert.match(real.cancelada_con,/^Bearer sk_live_ORG_org1_K3yQA0nly$/);
const kc=await one("select k.* from fiscal_pos_cancelaciones k join fiscal_pos_facturas f on f.id=k.factura_id where f.ambiente='live'");assert.match(kc.acuse_xml_ref,/\/live\/acuse\//);
// 13h. Volver a pruebas: la llave se conserva y reactivar no crea otra; la real cancelada sigue en el historial.
d=await jr(await accionCon('volver_a_pruebas'));assert.equal(d.s,200,d.error);assert.equal(d.ficha.real.ambiente,'test');assert.equal(d.ficha.real.listo,true);
d=await jr(await vcall('estado'));assert.equal(d.ambiente,'test');assert.ok(d.historial.some(x=>x.ambiente==='live'),'la factura real se sigue viendo en pruebas');
d=await jr(await accionCon('activar_real',{confirmo:true}));assert.equal(d.s,200,d.error);assert.equal(livePuts,2,'reactivar reutiliza la llave guardada');
// 13i. Restaurant y Store: los mismos textos siguen funcionando sin la ventana nueva.
const pos=fs.readFileSync('public/facturacion-pos.js','utf8'),cfdi=fs.readFileSync('public/facturacion-cfdi.js','utf8');
for(const t of [pos,cfdi]){assert.ok(!t.includes('Facturapi · Pruebas'));assert.match(t,/Timbrar factura/);assert.match(t,/Modo pruebas · la factura no tiene validez fiscal/);}
fs.rmSync(tmp,{recursive:true,force:true});
console.log('OK facturacion-real: SQL 65 dos veces, interruptor, plan, llave LIVE en Vault, timbrado y cancelación reales, pruebas que no estorban y regreso a pruebas');

