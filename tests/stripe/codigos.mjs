/* Códigos de descuento (SQL 62): el navegador sólo manda el texto; la base decide; Stripe recibe el cupón exacto.
   Corre igual que revision.mjs: SQL real en PGlite y Stripe/Supabase simulados. `node codigos.mjs` */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHmac,randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const {PGlite}=await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
process.chdir(fileURLToPath(new URL('../../',import.meta.url)));
const db=new PGlite();
await db.exec(`create role anon; create role authenticated; create role service_role;
create schema auth; create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create table staff(id uuid primary key);
create function public.es_staff() returns boolean language sql as $$ select exists(select 1 from staff where id=auth.uid()) $$;
create table cuentas(id uuid primary key,producto text,nombre text,plan text default 'prueba',estado text default 'activa',vence timestamptz,ciclo text,principal_id uuid,sucursales_extra int not null default 0);
create table perfiles(id uuid,cuenta_id uuid,cuenta_activa uuid,rol text);
create table membresias(usuario_id uuid,cuenta_id uuid,rol text);`);
for(const f of ['18-stripe.sql','22-stripe-planes.sql','23-stripe-seguro.sql','62-codigos-de-descuento.sql','62-codigos-de-descuento.sql'])
  await db.exec(fs.readFileSync('sql/'+f,'utf8'));
console.log('SQL 18 → 22 → 23 → 62; 62 repetido: OK');

const USER=randomUUID(),STAFF=randomUUID(),API='https://fake.supabase.test';
let current,handler,seq=0,calls=[],sessions=new Map(),coupons=new Map(),idem=new Map(),rpcs=[],subs=new Map();
const env={SUPABASE_URL:API,SUPABASE_SERVICE_ROLE_KEY:'service-falso',STRIPE_LLAVE:'stripe-falso',STRIPE_WEBHOOK_SECRETO:'firma-falsa',SITIO_URL:'https://app.nuvoor.mx',DATOS_BANCO:'Banco de prueba',STRIPE_CUPON_MAKER:'cupon_maker_carlos',STRIPE_CUPON_PRO:'cupon_pro_carlos'};
globalThis.Deno={env:{get:k=>env[k]},serve:fn=>handler=fn};
/* Cupones de la promoción de apertura: los crea Carlos en Stripe; aquí ya existen. */
for(const [id,off] of [['cupon_maker_carlos',11600],['cupon_pro_carlos',34800]])coupons.set(id,{id,amount_off:off,currency:'mxn',duration:'repeating',duration_in_months:3,valid:true});
const json=(x,status=200)=>new Response(status===204?null:JSON.stringify(x),{status,headers:{'Content-Type':'application/json'}});
const query=async(sql,params=[])=>(await db.query(sql,params)).rows;
async function seed(producto='taller',extra={}){
  const id=randomUUID();current=id;
  await db.query(`insert into cuentas(id,producto,nombre,vence) values($1,$2,'Prueba',now()+interval '10 days')`,[id,producto]);
  await db.query('delete from perfiles');await db.query('insert into perfiles values($1,$2,$2,$3)',[USER,id,'admin']);
  await db.query('insert into membresias values($1,$2,$3)',[USER,id,'admin']);
  for(const [k,v] of Object.entries(extra))await db.query('update cuentas set '+k+'=$2 where id=$1',[id,v]);
  return id;
}
/* El Lab guarda como el equipo de Nuvoor. */
async function comoLab(sql,params=[]){
  await db.exec(`insert into staff values('${STAFF}') on conflict do nothing`);
  await db.query(`select set_config('request.jwt.claim.sub',$1,false)`,[STAFF]);
  try{return (await db.query(sql,params)).rows;}finally{await db.query(`select set_config('request.jwt.claim.sub','',false)`);}
}
const nuevo=d=>comoLab('select public.lab_descuento_guarda($1::jsonb) as r',[JSON.stringify(d)]).then(r=>r[0].r);

globalThis.fetch=async(input,opts={})=>{
  const u=new URL(input),method=opts.method||'GET';
  if(u.origin===API){
    if(u.pathname==='/auth/v1/user')return json({id:USER,email:'qa@example.test'});
    const table=u.pathname.split('/').pop();
    if(u.pathname.includes('/rpc/')){
      const b=JSON.parse(opts.body);rpcs.push(table);
      if(table==='registra_pago_suscripcion')return json(b.p_referencia);
      assert.ok(['stripe_toma','stripe_suelta','stripe_aplica','stripe_intento','nuvoor_descuento_revisa','nuvoor_descuento_liga','nuvoor_descuento_confirma'].includes(table),'RPC inesperada '+table);
      try{const row=await query('select '+table+'('+Object.keys(b).map((k,i)=>k+'=> $'+(i+1)).join(',')+') as result',Object.values(b).map(x=>typeof x==='object'&&x!==null?JSON.stringify(x):x));return json(row[0].result);}
      catch(e){return json({error:e.message},500);}
    }
    if(method==='PATCH'){const id=u.searchParams.get('id').slice(3),b=JSON.parse(opts.body);for(const [k,v] of Object.entries(b))await db.query('update cuentas set '+k+'=$2 where id=$1',[id,v]);return json(null,204);}
    if(method==='POST'){const b=JSON.parse(opts.body),keys=Object.keys(b);await db.query('insert into '+table+'('+keys.join(',')+') values('+keys.map((_,i)=>'$'+(i+1)).join(',')+')',Object.values(b));return json(null,201);}
    let filters=[],params=[];for(const [k,v] of u.searchParams)if(v.startsWith('eq.')){filters.push(k+'=$'+(params.length+1));params.push(v.slice(3));}
    return json(await query('select '+(u.searchParams.get('select')||'*')+' from '+table+(filters.length?' where '+filters.join(' and '):'')+' limit 100',params));
  }
  if(u.origin==='https://api.stripe.com'){
    const path=u.pathname.slice(4),p=new URLSearchParams(opts.body||'');calls.push({path,method,p});
    if(method==='GET'&&path==='subscriptions')return json({data:[],has_more:false});
    if(method==='GET'&&path.startsWith('subscriptions/'))return subs.has(path.split('/')[1])?json(subs.get(path.split('/')[1])):json({error:{message:'missing'}},404);
    if(method==='GET'&&path.startsWith('coupons/'))return coupons.has(path.split('/')[1])?json(coupons.get(path.split('/')[1])):json({error:{message:'missing'}},404);
    if(path==='coupons'){const c={id:p.get('id'),amount_off:+p.get('amount_off'),currency:p.get('currency'),duration:p.get('duration'),duration_in_months:p.has('duration_in_months')?+p.get('duration_in_months'):null,name:p.get('name')};coupons.set(c.id,c);return json(c);}
    if(path==='customers')return json({id:'cus_'+p.get('metadata[cuenta_id]')});
    if(path.endsWith('/expire')){const s=sessions.get(path.split('/')[2]);s.status='expired';return json(s);}
    if(method==='GET'&&path.startsWith('checkout/sessions/'))return json(sessions.get(path.split('/')[2]));
    if(path==='checkout/sessions'){
      const key=opts.headers['Idempotency-Key'];if(idem.has(key))return json(idem.get(key));
      const sub=+p.get('line_items[0][price_data][unit_amount]'),cup=coupons.get(p.get('discounts[0][coupon]')),desc=cup?Math.min(sub,cup.amount_off):0;
      const meta={};for(const [k,v] of p)if(k.startsWith('metadata['))meta[k.slice(9,-1)]=v;
      const id='cs_'+(++seq),s={id,status:'open',url:'https://checkout.stripe.test/'+id,mode:p.get('mode'),customer:p.get('customer'),currency:'mxn',
        amount_subtotal:sub,amount_total:sub-desc,total_details:{amount_discount:desc},payment_status:'unpaid',metadata:meta,created:Math.floor(Date.now()/1000)};
      idem.set(key,s);sessions.set(id,s);return json(s);
    }
  }
  throw Error('RED NO SIMULADA: '+method+' '+u.href);
};
await import('../../supabase/functions/crear-pago/index.ts?codigos');const crear=handler;
await import('../../supabase/functions/webhook-stripe/index.ts?codigos');const webhook=handler;
async function pay(body={},id=current){return crear(new Request(API+'/crear',{method:'POST',headers:{authorization:'Bearer fake'},body:JSON.stringify({cuenta_id:id,producto:'taller',plan:'basico',forma:'tarjeta',ciclo:'mensual',...body})}));}
async function event(type,o){
  const t=Math.floor(Date.now()/1000),b=JSON.stringify({id:'evt_'+randomUUID(),type,created:t,data:{object:o}}),sig=createHmac('sha256',env.STRIPE_WEBHOOK_SECRETO).update(t+'.'+b).digest('hex');
  return webhook(new Request(API+'/webhook',{method:'POST',headers:{'stripe-signature':'t='+t+',v1='+sig},body:b}));
}
const ultimaSesion=()=>calls.filter(c=>c.path==='checkout/sessions').at(-1).p;
const usos=async codigo=>(await query(`select u.* from codigos_descuento_usos u join codigos_descuento c on c.id=u.codigo_id where c.codigo=$1 order by u.id`,[codigo]));

/* --- El Lab --- */
await assert.rejects(db.query(`select public.lab_descuento_guarda('{"codigo":"X1Y","tipo":"monto","valor":5}'::jsonb)`),/equipo de Nuvoor/,'sin sesión del equipo no se crea');
await assert.rejects(nuevo({codigo:'MAL',tipo:'porcentaje',valor:150}),/Revisa los datos/);
await assert.rejects(nuevo({codigo:'a b',tipo:'monto',valor:5}),/Revisa los datos/);
const prueba=await nuevo({codigo:'prueba10',tipo:'precio_final',valor:10,usos_max:2,nota:'Probar cobro real'});
assert.equal(prueba.codigo,'PRUEBA10');assert.equal(prueba.uno_por_negocio,true);
await assert.rejects(nuevo({codigo:'PRUEBA10',tipo:'monto',valor:5}),/Ya existe/);
await nuevo({codigo:'DIEZ',tipo:'porcentaje',valor:10,duracion:'meses',meses:3});
await nuevo({codigo:'GRATIS',tipo:'porcentaje',valor:100});
await nuevo({codigo:'CASI',tipo:'monto',valor:225});
await nuevo({codigo:'SOLOPRO',tipo:'monto',valor:50,niveles:['pro']});
await nuevo({codigo:'SOLOTARJETA',tipo:'monto',valor:50,formas:['tarjeta']});
await nuevo({codigo:'VENCIDO',tipo:'monto',valor:50,desde:'2026-01-01T00:00:00Z',hasta:'2026-02-01T00:00:00Z'});
const pausado=await nuevo({codigo:'PAUSADO',tipo:'monto',valor:50});
await comoLab('select public.lab_descuento_activo($1,false)',[pausado.id]);
console.log('Lab: crear, validar datos, mayúsculas, repetidos y pausar: OK');

/* --- Revisar antes de pagar (no aparta ni abre Stripe) --- */
await seed('taller');
let r=await pay({codigo:'prueba10',revisar_codigo:true});let d=await r.json();
assert.equal(r.status,200);assert.equal(d.ok,true);assert.equal(d.original,230.84);assert.equal(d.total,10);assert.equal(d.descuento,220.84);
assert.equal(calls.filter(c=>c.path==='checkout/sessions').length,0,'revisar no abre Stripe');assert.equal((await usos('PRUEBA10')).length,0,'revisar no aparta');
for(const [codigo,motivo,extra] of [['NOEXISTE',/no existe/],['PAUSADO',/no existe/],['VENCIDO',/venció/],['CASI',/menos de \$10/],
  ['SOLOPRO',/no aplica a este plan/],['GRATIS',/sólo funciona con tarjeta/,{forma:'oxxo',ciclo:'mensual'}],['SOLOTARJETA',/no aplica con OXXO/,{forma:'oxxo'}],['<script>',/no existe/]]){
  d=await (await pay({codigo,revisar_codigo:true,...(extra||{})})).json();assert.equal(d.ok,false,codigo);assert.match(d.motivo,motivo,codigo);
}
r=await pay({codigo:'PRUEBA10',forma:'transferencia'});assert.equal(r.status,400);assert.match((await r.json()).error,/tarjeta u OXXO/);
d=await (await pay({codigo:'SOLOPRO',plan:'pro',revisar_codigo:true})).json();assert.equal(d.ok,true);assert.equal(d.total,528.84);
console.log('Revisar: total, motivos claros, mínimo de $10, plan, forma, vigencia y transferencia: OK');

/* --- Cobro con tarjeta: el monto lo pone el servidor, Stripe recibe un cupón exacto --- */
r=await pay({codigo:'prueba10',monto:1});assert.equal(r.status,200,await r.clone().text());let cs=sessions.get((await r.json()).id);
let p=ultimaSesion();
assert.equal(+p.get('line_items[0][price_data][unit_amount]'),23084,'el precio del plan ($199 + IVA) no cambia');
assert.equal(p.get('discounts[0][coupon]'),'nvd-prueba10-22084-once');assert.equal(coupons.get('nvd-prueba10-22084-once').amount_off,22084);
assert.equal(p.get('metadata[codigo]'),'PRUEBA10');assert.equal(p.get('subscription_data[metadata][codigo]'),'PRUEBA10');
assert.equal(p.has('subscription_data[trial_end]'),false,'con código se cobra hoy');
assert.equal(cs.amount_total,1000);
let u=await usos('PRUEBA10');assert.equal(u.length,1);assert.equal(u[0].estado,'reservado');assert.equal(u[0].sesion,cs.id);
/* Mismo intento: reusa la misma página de Stripe; sin código: otra sesión y sin cupón. */
r=await pay({codigo:'PRUEBA10'});assert.equal((await r.json()).id,cs.id);
const sinCodigo=await seed('taller');r=await pay();assert.equal(ultimaSesion().get('discounts[0][coupon]'),'cupon_maker_carlos','sin código sigue la promoción con el cupón que creó Carlos');
console.log('Tarjeta: cupón exacto de Stripe, precio del plan intacto, sin prueba gratis, apartado y reuso: OK');

/* --- Pago confirmado por el aviso de Stripe --- */
current=cs.metadata.cuenta_id;
subs.set('sub_1',{id:'sub_1',customer:cs.customer,status:'active',current_period_end:Math.floor(Date.now()/1000)+30*86400,metadata:{cuenta_id:cs.metadata.cuenta_id,plan:'imprenta_basico',ciclo:'mensual',codigo:'PRUEBA10'},latest_invoice:{status:'paid'}});
const comp={...cs,status:'complete',payment_status:'paid',client_reference_id:cs.metadata.cuenta_id,subscription:'sub_1'};
r=await event('checkout.session.completed',comp);assert.equal(r.status,200,await r.clone().text());
u=await usos('PRUEBA10');assert.equal(u[0].estado,'pagado');
await event('checkout.session.completed',comp);assert.equal((await usos('PRUEBA10')).length,1,'el aviso repetido no cuenta doble');
d=await (await pay({codigo:'PRUEBA10',revisar_codigo:true},cs.metadata.cuenta_id)).json();assert.match(d.motivo,/ya usó/,'una vez por negocio');
console.log('Aviso: marca pagado, repetido no suma y una vez por negocio: OK');

/* --- Tope de usos (con apartados vivos) --- */
const b=await seed('taller');r=await pay({codigo:'PRUEBA10'});assert.equal(r.status,200);
await seed('taller');d=await (await pay({codigo:'PRUEBA10',revisar_codigo:true})).json();assert.match(d.motivo,/lugares/,'1 pagado + 1 apartado = 2');
console.log('Tope de usos con apartados de 2 horas: OK');

/* --- OXXO con código: pago suelto, cupón de una vez y el aviso acepta el total con descuento --- */
const ox=await seed('taller');r=await pay({codigo:'DIEZ',forma:'oxxo'});assert.equal(r.status,200,await r.clone().text());cs=sessions.get((await r.json()).id);
p=ultimaSesion();assert.equal(p.get('mode'),'payment');assert.equal(p.get('discounts[0][coupon]'),'nvd-diez-2308-once');assert.equal(cs.amount_total,20776);
const pagado={...cs,status:'complete',payment_status:'paid',client_reference_id:ox};sessions.set(cs.id,pagado);
r=await event('checkout.session.completed',pagado);assert.equal(r.status,200,await r.clone().text());
assert.equal((await query('select plan from cuentas where id=$1',[ox]))[0].plan,'maker','el plan Básico de antes entra como Maker');
assert.equal((await usos('DIEZ'))[0].estado,'pagado');
/* Un total que no cuadra con lo que calculó el servidor se rechaza. */
const ox2=await seed('taller');r=await pay({codigo:'DIEZ',forma:'oxxo'});cs=sessions.get((await r.json()).id);
const alterado={...cs,amount_total:100,status:'complete',payment_status:'paid',client_reference_id:ox2};sessions.set(cs.id,alterado);r=await event('checkout.session.completed',alterado);assert.equal(r.status,503);
console.log('OXXO: cupón de una vez, licencia activada, total alterado rechazado: OK');

/* --- Varios meses con tarjeta --- */
await seed('taller');r=await pay({codigo:'DIEZ'});assert.equal(ultimaSesion().get('discounts[0][coupon]'),'nvd-diez-2308-repeating3');
assert.equal(coupons.get('nvd-diez-2308-repeating3').duration_in_months,3);
/* 100 %: total $0 con tarjeta. */
await seed('taller');r=await pay({codigo:'GRATIS'});assert.equal(r.status,200);assert.equal(sessions.get((await r.json()).id).amount_total,0);
console.log('Tarjeta: varios meses y 100 % de descuento: OK');

/* --- Lista del Lab --- */
const lista=(await comoLab('select public.lab_descuentos_lista() as r'))[0].r;
const fila=lista.find(x=>x.codigo==='PRUEBA10');assert.equal(fila.pagados,1);assert.equal(fila.apartados,1);assert.equal(+fila.descontado,22084);
await assert.rejects(db.query('select public.lab_descuentos_lista()'),/equipo de Nuvoor/);
/* Privilegios: el navegador no toca las tablas ni las funciones del cobro. */
for(const t of ['codigos_descuento','codigos_descuento_usos'])for(const rol of ['anon','authenticated'])
  assert.equal((await query(`select has_table_privilege($1,$2,'select') as x`,[rol,'public.'+t]))[0].x,false,rol+' '+t);
for(const f of ['nuvoor_descuento_revisa(text,uuid,text,text,text,text,text,int,boolean)','nuvoor_descuento_confirma(text,text,uuid,int,int)'])
  assert.equal((await query(`select has_function_privilege('authenticated',$1,'execute') as x`,['public.'+f]))[0].x,false,f);
console.log('Lab: lista con pagados, apartados y descontado; privilegios cerrados: OK');
console.log('Códigos de descuento: todo OK');
