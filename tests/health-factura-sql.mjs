/* SQL 104: la factura de un cobro de Health & Fitness por el mismo camino que Imprenta, Store y Restaurant.
   Corre contra un Postgres de verdad con TODOS los SQL del proyecto en orden (del 01 al 99), el 100, 101, 102, 103, 140 y 104.
   No timbra nada: la parte del timbrador (Facturapi) se prueba aparte con health-factura-fiscal.mjs, sin red.
   Uso: PGHOST=… PGPORT=… PGUSER=postgres node tests/health-factura-sql.mjs */
import assert from 'node:assert/strict';
import {DB,psql,q,x,rpc,falla,uid,dR,R,doc} from './pin-unico/negocios.mjs';
let n=0;const caso=(t,fn)=>{fn();n++;console.log('  ok '+t);};
const L=v=>v===null||v===undefined?'null':"'"+(typeof v==='object'?JSON.stringify(v):String(v)).replace(/'/g,"''")+"'";

for(const f of ['100-pin-unico.sql','101-health-fitness-cobros.sql','102-health-fitness-crm-agenda.sql','103-health-fitness-pin-unico.sql','140-factura-en-linea.sql','104-health-fitness-factura.sql','104-health-fitness-factura.sql'])psql(DB,['-f','sql/'+f]);

/* ===== un consultorio de Health con su emisor de PRUEBAS ===== */
const H=uid(),H2=uid(),dH=uid(),rec=uid(),coa=uid(),dH2=uid();
x('alter table auth.users disable trigger user;'+[dH,rec,coa,dH2].map((u,i)=>`insert into auth.users(id,email) values('${u}','f${i}@ejemplo.test');`).join('')+
 `insert into cuentas(id,nombre,plan,estado,vence,producto,productos,alta_completa) values('${H}','Centro QA','maker','activa',now()+interval '1 year','salud','{taller}',true),('${H2}','Otro QA','maker','activa',now()+interval '1 year','salud','{taller}',true);
  insert into membresias(usuario_id,cuenta_id,rol) values('${dH}','${H}','admin'),('${rec}','${H}','ventas'),('${coa}','${H}','ventas'),('${dH2}','${H2}','admin');
  insert into salud_profesionales(cuenta_id,nombre,area,cargo,usuario_id,da_clases) values
   ('${H}','Dra. Ana','psicologia','profesional','${dH}',false),('${H}','Rita','','recepcion','${rec}',false),('${H}','Coach Caro','','coach','${coa}',true),('${H2}','Dr. Otro','nutricion','profesional','${dH2}',false);
  insert into fiscal_pos_emisores(cuenta_id,organizacion,secreto_nombre,razon,rfc,cp) values('${H}','org-prueba','FACTURAPI_POS_PRUEBA','CENTRO QA','EKU9003173C9','58000');`);
/* el SQL como lo manda el navegador, con la sesión de alguien */
const como=(quien,s)=>psql(DB,[],`select set_config('request.jwt.claim.sub','${quien}',false),set_config('request.jwt.claims','{"sub":"${quien}","role":"authenticated"}',false);set role authenticated;\n\\echo ===\n${s}`).split('===\n')[1].trim();
const cobra=(quien,conceptos,metodo='tarjeta')=>como(quien,`insert into salud_cobros(cuenta_id,conceptos,metodo,referencia) values('${H}',${L(conceptos)},'${metodo}','voucher 123') returning id;`);
const ctx=(quien,d,c=H)=>rpc(quien,'fiscal_pos_contexto',{p_cuenta:c,p_sistema:'salud',p_documento:d});
const claves=(quien,d,lista)=>rpc(quien,'salud_cobro_pon_claves',{p_cuenta:H,p_cobro:d,p_conceptos:lista});
const reserva=(actor,d,firma,o={})=>JSON.parse(psql(DB,[],`set role service_role;\n\\echo ===\nselect to_jsonb(fiscal_pos_reserva('${actor}','${o.c||H}','salud','${d}',${L(firma)},${L(o.solicitud||{customer:{tax_id:'XAXX'},use:'D01'})},${o.total||65000},'${uid()}'));`).split('===\n')[1].trim());

const K1=cobra(rec,[{concepto:'Terapia individual',cant:1,precio:650,iva:'exento'}]);
const K2=cobra(rec,[{concepto:'Consulta de nutrición',cant:1,precio:700,iva:'exento'},{concepto:'Báscula de bioimpedancia',cant:2,precio:174,iva:'16'}],'efectivo');

console.log('Factura de Health por el mismo camino');
caso('Health ya cabe en las facturas; un sistema inventado no',()=>{
  falla(()=>x(`insert into fiscal_pos_facturas(cuenta_id,sistema,documento,ambiente,organizacion,secreto_nombre,origen_firma,solicitud,total_centavos) values('${H}','otro','x','test','o','FACTURAPI_POS_PRUEBA','f','{}',1)`),/sistema_check/);
});
caso('recepción ve el cobro como documento: folio, total, forma de pago y conceptos, sin paciente ni expediente',()=>{
  const c=ctx(rec,K1);assert.equal(c.emisor.rfc,'EKU9003173C9');assert.equal(c.ambiente,'test');assert.equal(c.factura,null);
  assert.deepEqual(Object.keys(c.documento).sort(),['cancelada','cfdi','estado','faltan_claves','folio','id','metodo','recibido','total']);
  assert.equal(c.documento.cfdi.forma,'04');assert.equal(Number(c.documento.cfdi.total),650);assert.equal(c.documento.faltan_claves,1,'todavía sin clave SAT');
  assert.deepEqual(c.documento.cfdi.conceptos.map(k=>[k.descripcion,Number(k.importe),k.iva,k.unidad]),[['Terapia individual',650,'exento','E48']]);
  assert.match(c.firma,/^[a-f0-9]{32}$/);
  assert.ok(!/paciente|nota|expediente|diagn/i.test(JSON.stringify(c.documento)));
});
caso('la dueña también; el coach, otro consultorio o un documento ajeno no',()=>{
  assert.equal(ctx(dH,K2).documento.cfdi.forma,'01');
  falla(()=>ctx(coa,K1),/Sin permiso/);falla(()=>ctx(dH2,K1),/Sin permiso/);
  assert.equal(ctx(dH2,K1,H2).documento,null,'su propio negocio no ve el cobro de otro');
  falla(()=>rpc(dH,'fiscal_pos_contexto',{p_cuenta:H,p_sistema:'restaurant',p_documento:''}),/Sistema ajeno/);
});
caso('las claves SAT se ponen una por concepto, con 8 números, y sólo el dueño o recepción',()=>{
  falla(()=>claves(rec,K2,[{clave:'85121800'}]),/una clave por cada concepto/);
  falla(()=>claves(rec,K2,[{clave:'8512'},{clave:'42181500'}]),/8 números/);
  falla(()=>claves(rec,K2,[{clave:'85121800',unidad:'XX'},{clave:'42181500'}]),/Unidad/);
  falla(()=>claves(coa,K2,[{clave:'85121800'},{clave:'42181500'}]),/dueño o recepción/);
  const r=claves(rec,K2,[{clave:'85121800'},{clave:'42181500',unidad:'H87'}]);
  assert.deepEqual(r.conceptos.map(k=>[k.clave,k.unidad]),[['85121800','E48'],['42181500','H87']]);
  const c=ctx(rec,K2);assert.equal(c.documento.faltan_claves,0);assert.deepEqual(c.documento.cfdi.conceptos.map(k=>[k.clave,k.unidad,Number(k.importe)]),[['85121800','E48',700],['42181500','H87',348]]);
  assert.equal(Number(c.documento.cfdi.total),Number(c.documento.total));
});
caso('la siguiente vez se acuerda de la clave de ese concepto, aunque se escriba distinto',()=>{
  const K3=cobra(rec,[{concepto:'  consulta DE nutrición ',cant:1,precio:700,iva:'exento'}]);
  const r=rpc(rec,'salud_cobro_claves',{p_cuenta:H,p_cobro:K3});assert.equal(r.conceptos[0].clave,'85121800');assert.equal(r.conceptos[0].recordada,true);
  assert.equal(ctx(rec,K3).documento.faltan_claves,1,'recordada no es puesta: se confirma al facturar');
  falla(()=>rpc(coa,'salud_cobro_claves',{p_cuenta:H,p_cobro:K3}),/dueño o recepción/);
});
caso('nadie lee ni cambia las tablas de claves directo',()=>{
  falla(()=>como(rec,`select * from salud_cobros_fiscal`),/permission denied/);
  falla(()=>como(dH,`insert into salud_claves_sat(cuenta_id,concepto,clave) values('${H}','x','12345678')`),/permission denied/);
});
let firma2;
caso('la reserva del servidor revisa la firma: si cambian las claves, se vuelve a revisar',()=>{
  const viejo=ctx(rec,K2).firma;claves(rec,K2,[{clave:'85121801'},{clave:'42181500',unidad:'H87'}]);
  falla(()=>reserva(rec,K2,viejo),/La venta cambió/);
  firma2=ctx(rec,K2).firma;
  falla(()=>reserva(coa,K2,firma2),/Sin permiso/);
  const r=reserva(rec,K2,firma2,{total:104800});assert.equal(r.adquirido,true);assert.equal(r.factura.sistema,'salud');assert.equal(r.factura.ambiente,'test');
  assert.equal(ctx(rec,K2).factura.estado,'procesando');
});
caso('con factura en curso: las claves ya no se cambian y el cobro no se cancela',()=>{
  falla(()=>claves(rec,K2,[{clave:'85121800'},{clave:'42181500'}]),/ya tiene factura/);
  falla(()=>como(dH,`update salud_cobros set estado='cancelado',motivo_cancela='se equivocó de precio' where id='${K2}'`),/Primero cancela la factura/);
  x(`update fiscal_pos_facturas set estado='cancelada' where documento='${K2}'`);
  como(dH,`update salud_cobros set estado='cancelado',motivo_cancela='se equivocó de precio' where id='${K2}'`);
  const c=ctx(rec,K2);assert.equal(c.documento.cancelada,true);
  falla(()=>reserva(rec,K2,c.firma),/está cancelado/);
});
caso('un cobro cancelado no recibe claves; uno de otro consultorio no se reserva',()=>{
  falla(()=>claves(rec,K2,[{clave:'85121800'},{clave:'42181500'}]),/cancelado/);
  x(`insert into fiscal_pos_emisores(cuenta_id,organizacion,secreto_nombre) values('${H2}','org-otro','FACTURAPI_POS_PRUEBA')`);
  falla(()=>reserva(dH2,K1,ctx(rec,K1).firma,{c:H2}),/No encuentro ese cobro/);
  falla(()=>reserva(dH2,K1,ctx(rec,K1).firma),/Sin permiso/);
});
caso('Restaurant, Store e Imprenta siguen igual: el dueño del Restaurant ve su ticket y reserva como antes',()=>{
  doc(R,'rest_tickets','t-1',{id:'t-1',total:116});
  x(`insert into fiscal_pos_emisores(cuenta_id,organizacion,secreto_nombre) values('${R}','org-r','FACTURAPI_POS_PRUEBA') on conflict do nothing`);
  const c=rpc(dR,'fiscal_pos_contexto',{p_cuenta:R,p_sistema:'restaurant',p_documento:'t-1'});assert.equal(c.documento.total,116);
  const r=JSON.parse(psql(DB,[],`set role service_role;\n\\echo ===\nselect to_jsonb(fiscal_pos_reserva('${dR}','${R}','restaurant','t-1','${c.firma}','{"use":"G03"}',11600,'${uid()}'));`).split('===\n')[1].trim());
  assert.equal(r.adquirido,true);assert.equal(r.factura.sistema,'restaurant');
  falla(()=>rpc(dR,'fiscal_pos_contexto',{p_cuenta:R,p_sistema:'salud',p_documento:''}),/Sin permiso|Sistema ajeno/);
});
caso('las funciones internas no las llama nadie desde la app; la señal de Lab sí',()=>{
  for(const f of ['salud_cobro_fiscal(uuid,text)','salud_factura_puede(uuid,uuid)','salud_cobro_facturado(uuid,uuid)'])
    assert.equal(q(`select has_function_privilege('authenticated','public.${f}','execute') p`)[0].p,false,f);
  assert.equal(q(`select has_function_privilege('authenticated','public.fiscal_pos_reserva(uuid,uuid,text,text,text,jsonb,bigint,uuid)','execute') p`)[0].p,false);
  assert.equal(rpc(dH,'nuvoor_health_factura_disponible'),true);
});
console.log(n+' casos de la factura de Health, todos bien');
