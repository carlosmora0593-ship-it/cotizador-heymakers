// SQL 53 · Facturar desde la ficha del negocio: convive con el SQL 52 (CFDI) y se puede repetir.
// Correr: node tests/lab-facturar-ficha.mjs   (PGLITE=ruta/a/pglite/dist/index.js para otra copia de PGlite)
import fs from 'node:fs';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
const {PGlite}=await import(process.env.PGLITE||'../tmp/stripe/qa/package/dist/index.js');const db=new PGlite();
const schema=fs.readFileSync('tests/lab-operacion-sql.mjs','utf8').match(/await db.exec\(`([\s\S]*?)`\);/)[1];await db.exec(schema);
await db.exec(`alter table cuentas add column producto text default 'taller';alter table cuentas add column productos text[] default array['taller','restaurant','tiendita'];alter table cuentas add column estado text default 'activa';alter table cuentas add column plan text default 'pro';alter table cuentas add column vence timestamptz default now()+interval '1 month';
create table documentos(cuenta_id uuid,coleccion text,doc_id text,cuerpo jsonb,total numeric,fecha timestamptz,primary key(cuenta_id,coleccion,doc_id));
alter table lab_bitacora add column antes jsonb;alter table lab_bitacora add column cuenta_id uuid;`);
for(const f of ['26-lab-publicidad-facturas.sql','27-facturapi-pruebas.sql','28-facturacion-ventas-prueba.sql','51-lab-productos-y-anunciantes.sql',
  '52-cfdi-cancelacion-refacturacion.sql','53_lab_facturar_ficha.sql','53_lab_facturar_ficha.sql','52-cfdi-cancelacion-refacturacion.sql'])
  await db.exec(fs.readFileSync('sql/'+f,'utf8'));
const query=async(s,p=[]) => (await db.query(s,p)).rows,one=async(s,p=[]) => (await query(s,p))[0];
assert.equal((await one('select nuvoor_lab_facturar_disponible() a')).a,true);
assert.equal((await one('select nuvoor_cfdi_cancelacion_disponible() a')).a,true);
const owner=randomUUID(),other=randomUUID(),cuenta=randomUUID();
await query('insert into auth.users values($1),($2)',[owner,other]);await query("insert into staff values($1,'Owner QA','dueno')",[owner]);
await query("insert into cuentas(id,nombre,producto,plan) values($1,'Taller QA','taller','basico')",[cuenta]);
async function as(id,fn){await query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.exec('set role authenticated');try{return await fn();}finally{await db.exec('reset role');}}
await query("select registra_pago_suscripcion($1,'invoice:ficha-qa',9800,'mxn',now(),'basico','mensual',true)",[cuenta]);
await query("select registra_pago_suscripcion($1,'invoice:ficha-real',19900,'mxn',now(),'basico','mensual',false)",[cuenta]);
const pago=(await one("select id from pagos_suscripcion where referencia='invoice:ficha-qa'")).id;
const real=(await one("select id from pagos_suscripcion where referencia='invoice:ficha-real'")).id;
const receptor={rfc:'ABC101010111',razon:'Empresa de demostración',regimen:'601',cp:'58000',uso:'G03'};
const datos={receptor,forma_pago:'04',concepto:'imprenta_basico_mes',cantidad:1};
// Sin permiso no ve ni pide.
await as(other,async()=>{await assert.rejects(query('select lab_cuenta_pagos($1)',[cuenta]));await assert.rejects(query('select lab_factura_manual($1,$2,$3)',[cuenta,pago,datos]));});
let f,m;
await as(owner,async()=>{
  const r=(await one('select lab_cuenta_pagos($1) r',[cuenta])).r;
  assert.equal(r.puede_facturar,true);assert.equal(r.ambiente,'pruebas');assert.equal(r.filas.length,2);
  assert.equal(r.filas.find(x=>x.pago_id===pago).concepto,'imprenta_basico_mes');
  await assert.rejects(query('select lab_factura_manual($1,$2,$3)',[cuenta,pago,{...datos,receptor:{...receptor,rfc:'XAXX010101000'}}]),/global/);
  await assert.rejects(query('select lab_factura_manual($1,$2,$3)',[cuenta,real,datos]),/real/);
  f=(await one('select lab_factura_manual($1,$2,$3) r',[cuenta,pago,datos])).r;assert.equal(f.reanuda,false);
  // Cobro que no pasó por Stripe.
  const hoy=(await one("select to_char(now() at time zone 'America/Mexico_City','YYYY-MM-DD') d")).d;
  m=(await one('select lab_factura_manual($1,null,$2) r',[cuenta,{...datos,importe:'199',fecha:hoy,forma_pago:'03'}])).r;
});
const q=(await one('select solicitud from facturapi_cola where factura_id=$1',[f.factura_id])).solicitud;
assert.equal(q.customer.tax_id,'ABC101010111');assert.equal(q.items[0].discount,101);assert.equal(q.series,'N');assert.equal(q.payment_form,'04');
assert.equal((await one('select origen from pagos_suscripcion where id=$1',[m.pago_id])).origen,'manual');
console.log('SQL 53 · facturar desde la ficha: OK (junto con el 52, repetido)');
