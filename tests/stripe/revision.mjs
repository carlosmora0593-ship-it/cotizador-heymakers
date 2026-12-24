import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHmac,randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const {PGlite}=await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
process.chdir(fileURLToPath(new URL('../../',import.meta.url))); 
const db = new PGlite();
await db.exec(`create role anon; create role authenticated; create role service_role;
create schema auth; create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create function public.es_staff() returns boolean language sql as $$ select true $$;
create table cuentas(id uuid primary key,producto text,nombre text,plan text default 'prueba',estado text default 'activa',vence timestamptz,ciclo text,principal_id uuid,sucursales_extra int not null default 0);
create table perfiles(id uuid,cuenta_id uuid,cuenta_activa uuid,rol text);
create table membresias(usuario_id uuid,cuenta_id uuid,rol text);`);
for(const file of ['18-stripe.sql','22-stripe-planes.sql','23-stripe-seguro.sql','23-stripe-seguro.sql']) await db.exec(fs.readFileSync('sql/'+file,'utf8'));
// SQL 94 reemplaza la tabla de claves de transferencia; aquí se carga sólo esa parte.
{const t=fs.readFileSync('sql/94-planes-maker-pro.sql','utf8'),i=t.indexOf('create or replace function public.plan_interno_de'),fin='grant execute on function public.aplica_pago(bigint) to authenticated;';await db.exec(t.slice(i,t.indexOf(fin)+fin.length));
 // y el stripe_aplica de la sección 10, que guarda las sucursales pagadas.
 const j=t.indexOf('create or replace function public.stripe_aplica('),fin2='grant execute on function public.stripe_aplica(uuid,uuid,text,text,jsonb,text) to service_role;';await db.exec(t.slice(j,t.indexOf(fin2)+fin2.length));}
console.log('SQL real PostgreSQL embebido: 18 → 22 → 23; 23 repetido: OK');
const USER=randomUUID(), API='https://fake.supabase.test';
let current, handler, faults={}, seq=0, calls=[], sessions=new Map(), subscriptions=new Map(), invoices=new Map(), fiscal=new Map(), idem=new Map(), coupons=new Map(), recargas=new Map();
const env={SUPABASE_URL:API,SUPABASE_SERVICE_ROLE_KEY:'service-falso',STRIPE_LLAVE:'stripe-falso',STRIPE_WEBHOOK_SECRETO:'firma-falsa',SITIO_URL:'https://app.nuvoor.mx',DATOS_BANCO:'Banco de prueba',STRIPE_CUPON_MAKER:'cupon_maker_carlos',STRIPE_CUPON_PRO:'cupon_pro_carlos'};
globalThis.Deno={env:{get:k=>env[k]},serve:fn=>handler=fn};
const json=(x,status=200)=>new Response(status===204?null:JSON.stringify(x),{status,headers:{'Content-Type':'application/json'}});
const query=async(sql,params=[]) => (await db.query(sql,params)).rows;
async function seed(producto='restaurant',extra={}) {
 const id=randomUUID();current=id;
 await db.query(`insert into cuentas(id,producto,nombre,vence) values($1,$2,'Prueba',now()+interval '10 days')`,[id,producto]);
 await db.query('delete from perfiles');await db.query('insert into perfiles values($1,$2,$2,$3)',[USER,id,'admin']);
 await db.query('insert into membresias values($1,$2,$3)',[USER,id,'admin']);
 await patch(id,extra); return id;
}
async function patch(id,data) {
 const keys=Object.keys(data);if(!keys.length)return;
 await db.query('update cuentas set '+keys.map((k,i)=>k+'=$'+(i+2)).join(',')+' where id=$1',[id,...keys.map(k=>data[k])]);
}
const account=async(id=current)=>JSON.parse(JSON.stringify((await query('select * from cuentas where id=$1',[id]))[0]));
globalThis.fetch=async(input,opts={})=>{
 const u=new URL(input),method=opts.method||'GET';
 if(u.origin===API) {
  if(u.pathname==='/auth/v1/user')return json({id:USER,email:'qa@example.test'});
  const table=u.pathname.split('/').pop();
  if((faults.apply && table==='stripe_aplica') || (faults.db && (table==='stripe_aplica'||table==='cuentas'))) return json({error:'base caída'},503);
  if(u.pathname.includes('/rpc/')){
   const b=JSON.parse(opts.body),args=Object.values(b);
   if(table==='registra_pago_suscripcion'){if(faults.fiscal){faults.fiscal=false;return json({error:'fiscal temporal'},503);}fiscal.set(b.p_referencia,b);return json(b.p_referencia);}
   if(table==='timbres_paquetes')return json([{clave:'timbres_100',cantidad:100,precio_centavos:17400,base_centavos:15000,iva_aparte:true,concepto:'Paquete de 100 timbres'},{clave:'timbres_500',cantidad:500,precio_centavos:69600,base_centavos:60000,iva_aparte:true,concepto:'Paquete de 500 timbres'}]);
   if(table==='timbres_acredita'){const prev=recargas.get(b.p_referencia);if(prev&&(prev.p_cuenta!==b.p_cuenta||prev.p_cantidad!==b.p_cantidad))return json({message:'La referencia ya corresponde a otro paquete'},400);recargas.set(b.p_referencia,b);return json({saldo:b.p_cantidad});}
   if(!['stripe_toma','stripe_suelta','stripe_aplica','stripe_intento'].includes(table))throw Error('RPC inesperada '+table);
   try {const row=await query('select '+table+'('+Object.keys(b).map((k,i)=>k+'=> $'+(i+1)).join(',')+') as result',args.map(x=>typeof x==='object'&&x!==null?JSON.stringify(x):x));return json(row[0].result);}
   catch(e){return json({error:e.message},500);}
  }
  assert.ok(['cuentas','perfiles','membresias','pagos_pendientes','stripe_control','stripe_entregas'].includes(table),'tabla permitida');
  if(method==='PATCH') {if(faults.saveCustomer)return json({},500);const id=u.searchParams.get('id').slice(3);await patch(id,JSON.parse(opts.body));return json(null,204);}
  if(method==='POST') {const b=JSON.parse(opts.body);const keys=Object.keys(b);await db.query('insert into '+table+'('+keys.join(',')+') values('+keys.map((_,i)=>'$'+(i+1)).join(',')+')',Object.values(b));return json(null,201);}
  let filters=[],params=[];for(const [k,v] of u.searchParams)if(v.startsWith('eq.')){filters.push(k+'=$'+(params.length+1));params.push(v.slice(3));}
  const select=u.searchParams.get('select')||'*';assert.match(select,/^[a-z_,*]+$/);
  return json(await query('select '+select+' from '+table+(filters.length?' where '+filters.join(' and '):'')+' limit 100',params));
 }
 if(u.origin==='https://api.stripe.com'){
  const path=u.pathname.slice(4),p=new URLSearchParams(opts.body||'');calls.push({path,method,p,headers:opts.headers});
  if(method==='GET'&&path==='subscriptions')return json({data:[...subscriptions.values()].filter(s=>s.customer===u.searchParams.get('customer')),has_more:false});
  if(method==='GET'&&path.startsWith('invoices/'))return invoices.has(path.split('/')[1])?json(invoices.get(path.split('/')[1])):json({error:{message:'missing invoice'}},404);
  if(method==='GET'&&path.startsWith('subscriptions/')){const s=subscriptions.get(path.split('/')[1]);return s?json(s):json({error:{message:'missing sub'}},404);}
  if(method==='GET'&&path.startsWith('coupons/'))return coupons.has(path.split('/')[1])?json(coupons.get(path.split('/')[1])):json({error:{message:'missing coupon'}},404);
  if(path==='coupons'){const c={id:p.get('id'),amount_off:+p.get('amount_off'),currency:p.get('currency'),duration:p.get('duration'),duration_in_months:+p.get('duration_in_months')};coupons.set(c.id,c);return json(c);}
  if(path==='customers'){assert.ok(opts.headers['Idempotency-Key']);return json({id:'cus_'+p.get('metadata[cuenta_id]')});}
  if(path==='billing_portal/sessions')return json({url:'https://billing.stripe.test/fake'});
  if(path.startsWith('checkout/sessions/')&&path.endsWith('/expire')){sessions.get(path.split('/')[2]).status='expired';return json(sessions.get(path.split('/')[2]));}
  if(method==='GET'&&path.startsWith('checkout/sessions/'))return json(sessions.get(path.split('/')[2]));
  if(path==='checkout/sessions'){
   assert.equal([...p.keys()].some(k=>k.startsWith('subscription_data[discounts]')),false,'Stripe rechaza discounts anidado');
   if(!idem.has(opts.headers['Idempotency-Key'])) assert.ok(p.get('expires_at')>Date.now()/1000+1800-5);
   const key=opts.headers['Idempotency-Key'];assert.ok(key);
   if(idem.has(key)){assert.equal(idem.get(key).body,opts.body,'reintento con cuerpo exacto');return json(idem.get(key).response);}
   const id='cs_'+(++seq),s={id,status:'open',url:'https://checkout.stripe.test/'+id,mode:p.get('mode'),customer:p.get('customer'),currency:'mxn',amount_total:[0,1,2].reduce((t,i)=>t+(+p.get('line_items['+i+'][price_data][unit_amount]')||0)*(+p.get('line_items['+i+'][quantity]')||(i?0:1)),0),payment_status:'unpaid',metadata:Object.fromEntries([...p].filter(([k])=>/^metadata\[/.test(k)).map(([k,v])=>[k.slice(9,-1),v]))};
   idem.set(key,{body:opts.body,response:s});sessions.set(id,s);
   if(faults.lostResponse){faults.lostResponse=false;throw Error('Respuesta perdida después de crear Checkout');}
   return json(s);
  }
 }
 throw Error('RED NO SIMULADA BLOQUEADA: '+method+' '+u.href);
};
await import('../../supabase/functions/crear-pago/index.ts?revision');const crear=handler;
await import('../../supabase/functions/webhook-stripe/index.ts?revision');const webhook=handler;
await import('../../supabase/functions/portal-suscripcion/index.ts?revision');const portal=handler;
async function pay(body={},id=current){return crear(new Request(API+'/crear',{method:'POST',headers:{authorization:'Bearer fake'},body:JSON.stringify({cuenta_id:id,producto:(await account(id)).producto,plan:'basico',forma:'tarjeta',ciclo:'mensual',...body})}));}
async function event(type,o,{id='evt_'+randomUUID(),timestamp=Math.floor(Date.now()/1000),bad=false}={}){
 const b=JSON.stringify({id,type,created:timestamp,data:{object:o}}),sig=createHmac('sha256',env.STRIPE_WEBHOOK_SECRETO).update(timestamp+'.'+b).digest('hex');
 return webhook(new Request(API+'/webhook',{method:'POST',headers:{'stripe-signature':'t='+timestamp+',v1='+(bad?'0'.repeat(64):sig)},body:b}));
}
// Planes 2026 MÁS IVA: Maker $199 + IVA = $230.84 (promo $99 + IVA x3) y Pro Multisucursal $499 + IVA = $578.84
// (promo $199 + IVA x3). Las claves viejas llegan al plan nuevo. Los cupones los crea Carlos en Stripe; aquí ya existen.
const MK=['cupon_maker_carlos',11600],PR=['cupon_pro_carlos',34800];
const cuponCarlos=(id,off)=>coupons.set(id,{id,amount_off:off,currency:'mxn',duration:'repeating',duration_in_months:3,valid:true});
cuponCarlos(...MK);cuponCarlos(...PR);
const plans=[['taller','imprenta_maker_v2','imprenta_maker_v2',23084,230840,MK],['taller','imprenta_pro_v2','imprenta_pro_v2',57884,578840,PR],
 ['restaurant','restaurant_maker_v2','restaurant_maker_v2',23084,230840,MK],['restaurant','restaurant_pro_v2','restaurant_pro_v2',57884,578840,PR],
 ['tiendita','store_maker_v2','store_maker_v2',23084,230840,MK],['tiendita','store_pro_v2','store_pro_v2',57884,578840,PR],
 ['taller','basico','imprenta_maker_v2',23084,230840,MK],['taller','imprenta_pro','imprenta_pro_v2',57884,578840,PR],
 ['restaurant','restaurant_multi','restaurant_pro_v2',57884,578840,PR],['restaurant','multiempresa','restaurant_pro_v2',57884,578840,PR],
 ['restaurant','maker','restaurant_maker_v2',23084,230840,MK],['tiendita','store_estandar','store_maker_v2',23084,230840,MK],['tiendita','pro','store_pro_v2',57884,578840,PR]];
for(const [prod,plan,clave,m,a,[cupon,desc]] of plans)for(const ciclo of ['mensual','anual']){
 await seed(prod);const r=await pay({plan,ciclo,monto:1});assert.equal(r.status,200,await r.clone().text());
 const c=calls.filter(c=>c.path==='checkout/sessions').at(-1);assert.equal(+c.p.get('line_items[0][price_data][unit_amount]'),ciclo==='mensual'?m:a,plan);
 assert.equal(c.p.get('metadata[plan]'),clave);
 assert.equal(c.p.has('discounts[0][coupon]'),ciclo==='mensual');
 if(c.p.has('discounts[0][coupon]')){assert.equal(c.p.get('discounts[0][coupon]'),cupon);assert.equal(coupons.get(cupon).amount_off,desc);}
 assert.ok(+c.p.get('subscription_data[trial_end]')>Date.now()/1000+48*3600);
}
assert.equal(calls.filter(c=>c.path==='coupons'&&c.method!=='GET').length,0,'nunca crea cupones');assert.equal(coupons.size,2);
console.log('26 precios más IVA en servidor (Maker y Pro en 3 sistemas, claves viejas), cupones de Carlos sin crear nada y prueba restante: OK');
// Complemento Multisucursal: segunda línea, $149 + IVA (Maker) o $298 + IVA (Pro) por sucursal, hasta 4.
for(const [plan,ciclo,unidad,intervalo] of [['maker','mensual',17284,'month'],['pro','mensual',34568,'month'],['maker','anual',172840,'year'],['pro','anual',345680,'year']]){
 await seed('taller');const r=await pay({plan,ciclo,sucursales:3});assert.equal(r.status,200,await r.clone().text());
 const c=calls.filter(c=>c.path==='checkout/sessions').at(-1);
 assert.equal(+c.p.get('line_items[1][price_data][unit_amount]'),unidad,plan+' '+ciclo);assert.equal(+c.p.get('line_items[1][quantity]'),3);
 assert.equal(c.p.get('line_items[1][price_data][recurring][interval]'),intervalo);assert.equal(c.p.get('metadata[sucursales]'),'3');
 assert.equal(c.p.get('subscription_data[metadata][sucursales]'),'3');
}
await seed('taller');assert.equal((await pay({plan:'maker',sucursales:5})).status,400,'más de 4 no');
await seed('taller');assert.equal((await pay({plan:'maker',sucursales:-1})).status,400);
await seed('taller');assert.equal((await pay({plan:'maker',sucursales:1.5})).status,400);
{const principal=current;await seed('taller',{principal_id:principal});assert.equal((await pay({plan:'maker',sucursales:1})).status,409,'una sucursal no paga su propio plan');}
await seed('taller');let rs=await pay({plan:'maker',sucursales:2,forma:'oxxo'});let bs=await rs.json();let css=sessions.get(bs.id);
let cx=calls.filter(c=>c.path==='checkout/sessions').at(-1);assert.equal(cx.p.has('line_items[1][price_data][recurring][interval]'),false,'OXXO cobra una vez');
assert.equal(css.amount_total,23084+2*17284);css.status='complete';css.payment_status='paid';
assert.equal((await event('checkout.session.completed',css)).status,200);assert.equal((await account()).sucursales_extra,2,'OXXO deja pagadas 2 sucursales');
{const t={...css,id:'cs_suc_trucado',amount_total:23084+17284};sessions.set(t.id,t);assert.equal((await event('checkout.session.completed',t)).status,503,'una sucursal pagada no da dos');}
await seed('taller',{stripe_cliente:'cus_suc'});
{const sub={id:'sub_suc',customer:'cus_suc',created:100,status:'active',current_period_end:Math.floor(Date.now()/1000)+30*86400,metadata:{cuenta_id:current,plan:'imprenta_pro_v2',ciclo:'mensual',sucursales:'4'},latest_invoice:{status:'paid'}};subscriptions.set(sub.id,sub);
 assert.equal((await event('customer.subscription.created',sub)).status,200);assert.equal((await account()).sucursales_extra,4,'tarjeta deja pagadas 4');}
console.log('Multisucursal: segunda línea por sucursal en mensual y anual, tope 4, sucursal no paga, OXXO y tarjeta guardan lo pagado: OK');
await seed('restaurant',{plan:'maker'});await pay({plan:'pro'});assert.equal(calls.filter(c=>c.path==='checkout/sessions').at(-1).p.has('discounts[0][coupon]'),false,'quien ya tuvo plan no repite promoción');
await seed();coupons.get('cupon_maker_carlos').amount_off=1;
assert.equal((await pay()).status,500,'cupón incorrecto se bloquea');coupons.get('cupon_maker_carlos').amount_off=11600;
await seed();delete env.STRIPE_CUPON_MAKER;let sinCupon=calls.length;assert.equal((await pay()).status,500,'sin cupón configurado no cobra');
assert.equal(calls.slice(sinCupon).filter(c=>c.path==='checkout/sessions'||c.path==='coupons').length,0,'sin cupón no abre cobro ni crea cupón');env.STRIPE_CUPON_MAKER='cupon_maker_carlos';
await seed();coupons.delete('cupon_pro_carlos');assert.equal((await pay({plan:'pro'})).status,500,'cupón borrado en Stripe no se vuelve a crear');assert.equal(coupons.has('cupon_pro_carlos'),false);cuponCarlos(...PR);
for(const [producto,alias] of [['taller','taller_basico'],['restaurant','rest_normal'],['tiendita','tienda_normal']]){await seed(producto);assert.equal((await pay({plan:alias,forma:'oxxo'})).status,200);}
await seed('restaurant',{pago_previo:true,plan:'prueba'});await pay();assert.equal(calls.filter(c=>c.path==='checkout/sessions').at(-1).p.has('discounts[0][coupon]'),false);
await seed('tiendita',{vence:new Date(Date.now()+86400000).toISOString()});await pay();assert.equal(calls.filter(c=>c.path==='checkout/sessions').at(-1).p.has('subscription_data[trial_end]'),false);
await seed('taller');let r=await pay({app:'android'});assert.equal(r.status,200);let body=await r.json();let cs=sessions.get(body.id);assert.match(calls.filter(c=>c.path==='checkout/sessions').at(-1).p.get('success_url'),/app=android/);
let again=await pay({app:'android'});assert.equal((await again.json()).id,body.id,'reutiliza Checkout');
await pay({plan:'pro',app:'android'});assert.equal(cs.status,'expired','cambio expira intento previo');
await seed();faults.lostResponse=true;r=await pay();assert.equal(r.status,500);again=await pay();assert.equal(again.status,200,'recupera Checkout creado aunque se perdió respuesta');
await seed();faults.saveCustomer=true;r=await pay();assert.equal(r.status,500);faults.saveCustomer=false;
assert.equal((await account()).stripe_cliente,null,'no guardó cliente y no abre cobro');
await seed();const token=randomUUID();await db.query('select stripe_toma($1,$2)',[current,token]);r=await pay();assert.equal(r.status,409);await db.query('select stripe_suelta($1,$2)',[current,token]);
console.log('Checkout: Android, reuso, cambio de intento, respuesta perdida, guardado fallido, turno ocupado: OK');
await seed();r=await pay({forma:'transferencia',ciclo:'mensual'});assert.equal(r.status,200);body=await r.json();assert.equal(body.monto,2308.4);
const p=(await query('select id from pagos_pendientes where cuenta_id=$1',[current]))[0];await db.query('select aplica_pago($1)',[p.id]);assert.equal((await account()).pago_previo,true);
const vencida=(await account()).vence;await assert.rejects(db.query('select aplica_pago($1)',[p.id]));assert.equal((await account()).vence,vencida);
console.log('Transferencia anual real SQL, marcador de pago y doble aplicación rechazada: OK');
await seed();r=await pay({forma:'oxxo'});body=await r.json();cs=sessions.get(body.id);cs.status='complete';cs.payment_status='paid';
let old=(await account()).vence;
r=await event('checkout.session.completed',cs);assert.equal(r.status,200);let paid=(await account()).vence;assert.ok(new Date(paid)>new Date(old));
r=await event('checkout.session.async_payment_succeeded',cs);assert.equal(r.status,200);assert.equal((await account()).vence,paid,'distintos eventos misma sesión no suman');
const events=await Promise.all([event('checkout.session.completed',cs),event('checkout.session.completed',cs)]);assert.ok(events.every(r=>[200,503].includes(r.status)));assert.equal((await account()).vence,paid);
// Dos pagos diferentes, mismo negocio: se acumulan sin perder un periodo.
const cs2={...cs,id:'cs_otro'};sessions.set(cs2.id,cs2);await event('checkout.session.completed',cs2);assert.ok(new Date((await account()).vence)>new Date(paid));
// Caída SQL, sin acuse exitoso ni registro que impida volver a intentarlo.
const cs3={...cs,id:'cs_falla'};sessions.set(cs3.id,cs3);faults.db=true;r=await event('checkout.session.completed',cs3,{id:'evt_retry'});assert.equal(r.status,503);faults.db=false;
r=await event('checkout.session.completed',cs3,{id:'evt_retry'});assert.equal(r.status,200);
const cs4={...cs,id:'cs_aplica_falla'};sessions.set(cs4.id,cs4);faults.apply=true;
r=await event('checkout.session.completed',cs4,{id:'evt_apply_retry'});assert.equal(r.status,503);faults.apply=false;
assert.equal((await query("select * from stripe_entregas where evento='evt_apply_retry'")).length,0);
r=await event('checkout.session.completed',cs4,{id:'evt_apply_retry'});assert.equal(r.status,200);
const parallelA={...cs,id:'cs_concurrent_a'},parallelB={...cs,id:'cs_concurrent_b'};
sessions.set(parallelA.id,parallelA);sessions.set(parallelB.id,parallelB);
const outcomes=await Promise.all([event('checkout.session.completed',parallelA),event('checkout.session.completed',parallelB)]);
for(const [ix,response] of outcomes.entries()) if(response.status===503) assert.equal((await event('checkout.session.completed',[parallelA,parallelB][ix])).status,200);
assert.equal((await query("select * from stripe_entregas where sesion in ('cs_concurrent_a','cs_concurrent_b')")).length,2,'concurrencia dos pagos distintos conserva ambos');
r=await event('checkout.session.completed',cs,{bad:true});assert.equal(r.status,400);
r=await event('checkout.session.completed',cs,{timestamp:Math.floor(Date.now()/1000)-301});assert.equal(r.status,400);
console.log('OXXO: repetido, eventos distintos, simultáneos, dos pagos, base caída/reintento y firma: OK');
await seed('restaurant',{stripe_cliente:'cus_sub'});
let sub={id:'sub_actual',customer:'cus_sub',created:100,status:'active',current_period_end:Math.floor(Date.now()/1000)+30*86400,cancel_at_period_end:true,metadata:{cuenta_id:current,plan:'restaurant_multi',ciclo:'mensual'},latest_invoice:{status:'paid'}};subscriptions.set(sub.id,sub);
r=await event('customer.subscription.created',sub);assert.equal(r.status,200);assert.equal((await account()).plan,'pro','Multiempresa de antes queda en Pro');
sub.status='past_due';sub.latest_invoice={status:'open'};r=await event('customer.subscription.updated',sub);assert.equal(r.status,200);assert.equal((await account()).estado,'vencida','cancelar al final no resucita past_due');
sub.status='unpaid';await event('customer.subscription.updated',sub);assert.equal((await account()).estado,'vencida');
sub.status='active';sub.latest_invoice={status:'paid'};sub.items={data:[{current_period_end:sub.current_period_end+86400}]};delete sub.current_period_end;
await event('customer.subscription.updated',{...sub,status:'past_due'});assert.equal((await account()).estado,'activa','snapshot atrasado se reconcilia contra Stripe actual');
sub.status='canceled';old=(await account()).vence;await event('customer.subscription.deleted',sub);assert.equal((await account()).estado,'cancelada');assert.equal((await account()).vence,old);
const newer={...sub,id:'sub_nueva',created:200,status:'active'};subscriptions.set(newer.id,newer);await event('customer.subscription.created',newer);
await event('customer.subscription.deleted',sub);assert.equal((await account()).stripe_suscripcion,'sub_nueva');assert.equal((await account()).estado,'activa');
await event('invoice.payment_failed',{id:'in_old',parent:{subscription_details:{subscription:'sub_nueva',metadata:newer.metadata}}});assert.equal((await account()).cobro_fallido,null,'factura atrasada no marca fallo resuelto');
invoices.set('in_legacy',{id:'in_legacy',customer:'cus_sub',subscription:'sub_nueva',status:'paid',amount_paid:9800,currency:'mxn',livemode:false});
assert.equal((await event('invoice.paid',{id:'in_legacy',subscription:'sub_nueva',subscription_details:{metadata:newer.metadata}})).status,200);
assert.equal(fiscal.get('invoice:in_legacy').p_centavos,9800,'monto pagado exacto con promoción');
faults.fiscal=true;assert.equal((await event('invoice.paid',{id:'in_legacy',subscription:'sub_nueva',subscription_details:{metadata:newer.metadata}},{id:'evt_fiscal_repara'})).status,503);
assert.equal((await event('invoice.paid',{id:'in_legacy',subscription:'sub_nueva',subscription_details:{metadata:newer.metadata}},{id:'evt_fiscal_repara'})).status,200,'repara pago fiscal aun con licencia aplicada');
invoices.set('in_gratis',{id:'in_gratis',customer:'cus_sub',subscription:'sub_nueva',status:'paid',amount_paid:0,currency:'mxn'});
await event('invoice.paid',{id:'in_gratis',subscription:'sub_nueva',subscription_details:{metadata:newer.metadata}});assert.equal(fiscal.has('invoice:in_gratis'),false);
invoices.set('in_pasada',{id:'in_pasada',customer:'cus_sub',subscription:'sub_actual',status:'paid',amount_paid:19900,currency:'mxn',livemode:false});
assert.equal((await event('invoice.paid',{id:'in_pasada',subscription:'sub_actual',subscription_details:{metadata:sub.metadata}})).status,200);assert.ok(fiscal.has('invoice:in_pasada'),'pago atrasado de suscripción vieja conserva seguimiento sin degradar plan');
await event('invoice.paid',{id:'in_legacy',subscription:'sub_nueva',subscription_details:{metadata:newer.metadata}});assert.equal((await account()).estado,'activa');
const completed={id:'cs_sub_confirmada',mode:'subscription',subscription:'sub_nueva',metadata:newer.metadata};
assert.equal((await event('checkout.session.completed',completed)).status,200);
assert.equal((await query("select * from stripe_entregas where sesion='cs_sub_confirmada'")).length,1,'confirma esa sesión de tarjeta');
await db.query("select set_config('request.jwt.claim.sub',$1,false)",[USER]);
await db.exec('set role authenticated');
assert.equal((await query('select stripe_confirmado($1,$2) as ok',[current,'cs_sub_confirmada']))[0].ok,true);
assert.equal((await query('select stripe_confirmado($1,$2) as ok',[current,'cs_no_aplicada']))[0].ok,false);
await db.exec('reset role');
await db.query("select set_config('request.jwt.claim.sub',$1,false)",[randomUUID()]);
await db.exec('set role authenticated');
assert.equal((await query('select stripe_confirmado($1,$2) as ok',[current,'cs_sub_confirmada']))[0].ok,false,'otra cuenta no puede confirmar este pago');
await db.exec('reset role');
r=await pay();assert.equal(r.status,409,'bloquea segunda suscripción aunque no haya llegado otro webhook');
console.log('Suscripciones: API antigua/nueva, cancelación, deuda, recuperación, snapshots atrasados, factura nueva y bloqueo doble cobro: OK');
await seed('taller',{stripe_cliente:'cus_portal'});
r=await portal(new Request(API+'/portal',{method:'POST',headers:{authorization:'Bearer fake'},body:JSON.stringify({cuenta_id:current,app:'android'})}));assert.equal(r.status,200);assert.match(calls.at(-1).p.get('return_url'),/app=android/);
await db.query('update membresias set rol=$1 where cuenta_id=$2',['ventas',current]);r=await pay();assert.equal(r.status,403);
console.log('Portal Android y rol ventas rechazado: OK');
// Paquetes de timbres: pago suelto, precio de la base, abono único.
await seed('taller',{plan:'maker',vence:new Date(Date.now()+20*86400000).toISOString()});
r=await pay({tipo:'timbres',paquete:'timbres_100'});assert.equal(r.status,200,await r.clone().text());body=await r.json();cs=sessions.get(body.id);
let ck=calls.filter(c=>c.path==='checkout/sessions').at(-1);assert.equal(ck.p.get('mode'),'payment');assert.equal(+ck.p.get('line_items[0][price_data][unit_amount]'),17400,'100 timbres: $150 + IVA');
assert.equal(ck.p.get('metadata[tipo]'),'timbres');assert.equal(ck.p.get('payment_method_types[0]'),'card');
assert.equal((await pay({tipo:'timbres',paquete:'timbres_1'})).status,400,'paquete inventado');
let r500=await pay({tipo:'timbres',paquete:'timbres_500'});assert.equal(r500.status,200);assert.equal(+calls.filter(c=>c.path==='checkout/sessions').at(-1).p.get('line_items[0][price_data][unit_amount]'),69600,'500 timbres: $600 + IVA');
cs.status='complete';cs.payment_status='paid';const planAntes=(await account()).plan,venceAntes=(await account()).vence;
assert.equal((await event('checkout.session.completed',cs)).status,200);assert.equal((await event('checkout.session.completed',cs)).status,200);
assert.equal(recargas.get('checkout:'+cs.id).p_cantidad,100);assert.equal(recargas.size,1);assert.ok(fiscal.has('checkout:'+cs.id));
assert.equal((await account()).plan,planAntes);assert.equal((await account()).vence,venceAntes,'un paquete no toca el plan');
const trucado={...cs,id:'cs_trucado',amount_total:100};sessions.set(trucado.id,trucado);assert.equal((await event('checkout.session.completed',trucado)).status,503,'importe distinto se rechaza');
await seed('taller',{plan:'ninguno'});assert.equal((await pay({tipo:'timbres',paquete:'timbres_100'})).status,409,'sin plan no compra timbres');
await db.query('update membresias set rol=$1 where cuenta_id=$2',['ventas',current]);assert.equal((await pay({tipo:'timbres',paquete:'timbres_100'})).status,403);
console.log('Timbres: paquete con precio del servidor, abono único, importe trucado rechazado, sin plan y rol ventas: OK');
// Probar privilegios y atomicidad sobre PostgreSQL, no una imitación JS.
await db.exec('set role authenticated');await assert.rejects(db.query('select stripe_toma($1,$2)',[current,randomUUID()]));await db.exec('reset role');
const t=randomUUID();await db.query('select stripe_toma($1,$2)',[current,t]);
await assert.rejects(db.query('select stripe_aplica($1,$2,$3,$4,$5,$6)',[current,t,'evt_rollback','cs_rollback',JSON.stringify({vence:'no-es-fecha'}),null]));
assert.equal((await query("select * from stripe_entregas where evento='evt_rollback'")).length,0,'error revierte recibo y licencia juntos');
await db.query("update stripe_control set hasta=now()-interval '1 minute' where cuenta_id=$1",[current]);
await assert.rejects(db.query('select stripe_aplica($1,$2,$3,$4,$5,$6)',[current,t,'evt_lease_expired','cs_expired','{}',null]));
await db.query('select stripe_suelta($1,$2)',[current,t]);
console.log('RLS/privilegios y rollback transaccional: OK');
await db.close();
