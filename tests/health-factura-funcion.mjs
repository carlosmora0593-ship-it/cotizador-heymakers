/* La factura de un cobro de Health & Fitness con la función de verdad (facturacion-ventas) contra un Postgres de verdad,
   con el Facturapi y el Storage simulados de las pruebas de la factura en línea. Sin internet y sin llaves reales: sólo llaves de PRUEBA.
   Uso: PGHOST=… PGPORT=… PGUSER=postgres node tests/health-factura-funcion.mjs */
process.env.PIN_DB='hf_factura';
const W=await import('./factura-en-linea/mundo.mjs'),{F,caja,caso,fin,EMP,PER,q,x,psql,DB,uid,emisor,filas,objetos}=W;
const assert=(await import('node:assert/strict')).default;
for(const f of ['100-pin-unico.sql','101-health-fitness-cobros.sql','102-health-fitness-crm-agenda.sql','103-health-fitness-pin-unico.sql','104-health-fitness-factura.sql'])psql(DB,['-f','sql/'+f]);
const L=v=>v===null||v===undefined?'null':"'"+(typeof v==='object'?JSON.stringify(v):String(v)).replace(/'/g,"''")+"'";

const H=uid(),dH=uid(),rec=uid(),coa=uid();
x('alter table auth.users disable trigger user;'+[dH,rec,coa].map((u,i)=>`insert into auth.users(id,email) values('${u}','hf${i}@ejemplo.test');`).join('')+
 `insert into cuentas(id,nombre,plan,estado,vence,producto,productos,alta_completa) values('${H}','Centro QA','maker','activa',now()+interval '1 year','salud','{taller}',true);
  insert into membresias(usuario_id,cuenta_id,rol) values('${dH}','${H}','admin'),('${rec}','${H}','ventas'),('${coa}','${H}','ventas');
  insert into salud_profesionales(cuenta_id,nombre,area,cargo,usuario_id,da_clases) values('${H}','Dra. Ana','psicologia','profesional','${dH}',false),('${H}','Rita','','recepcion','${rec}',false),('${H}','Coach Caro','','coach','${coa}',true);
  insert into salud_pacientes(cuenta_id,nombre) values('${H}','Paciente Secreta QA');`);
emisor(H);
const pac=q(`select id from salud_pacientes where cuenta_id='${H}'`)[0].id;
const como=(quien,s)=>psql(DB,[],`select set_config('request.jwt.claim.sub','${quien}',false),set_config('request.jwt.claims','{"sub":"${quien}","role":"authenticated"}',false);set role authenticated;\n\\echo ===\n${s}`).split('===\n')[1].trim();
const cobra=(conceptos,metodo='tarjeta')=>como(rec,`insert into salud_cobros(cuenta_id,paciente_id,conceptos,metodo,referencia) values('${H}','${pac}',${L(conceptos)},'${metodo}','voucher 88') returning id;`);
const claves=(d,lista)=>como(rec,`select salud_cobro_pon_claves('${H}','${d}',${L(lista)});`);
const factura=(accion,d,extra={},quien=rec)=>caja(accion,d,extra,quien,'salud',H);
const RECEPTOR={...PER,uso:'D01',metodo:'PUE',forma:'04'};

await caso('sin clave SAT no sale: dice cuál falta y no gasta timbre',async()=>{
  const d=cobra([{concepto:'Terapia individual',cant:1,precio:650,iva:'exento'}]),a0=F.facturas.length;
  const r=await factura('emitir',d,{receptor:RECEPTOR});assert.match(r.error||'',/clave SAT/);assert.equal(F.facturas.length,a0);assert.equal(filas(d,H).length,0);
});
await caso('camino completo: claves, factura de prueba, PDF y XML; el timbrador no recibe nada del expediente',async()=>{
  const d=cobra([{concepto:'Terapia individual',cant:1,precio:650,iva:'exento'},{concepto:'Libro de ejercicios',cant:1,precio:116,iva:'16'}]);
  claves(d,[{clave:'85121800'},{clave:'55101500',unidad:'H87'}]);
  const r=await factura('emitir',d,{receptor:RECEPTOR});assert.equal(r.factura?.estado,'timbrada',JSON.stringify(r));assert.equal(r.ambiente,'test');
  const b=F.facturas.at(-1).cuerpo;
  assert.deepEqual(b.items.map(i=>[i.product.description,i.product.product_key,i.product.unit_key,i.product.taxes[0].factor||i.product.taxes[0].rate]),[['Terapia individual','85121800','E48','Exento'],['Libro de ejercicios','55101500','H87',0.16]]);
  assert.equal(b.payment_form,'04');assert.equal(b.payment_method,'PUE');assert.equal(b.use,'D01');assert.equal(b.customer.tax_id,PER.rfc);
  assert.ok(b.pdf_custom_section,'en modo prueba el PDF dice que no vale');assert.ok(!JSON.stringify(b).includes('Paciente Secreta'),'ni el nombre del paciente');
  assert.ok(F.llamadas.length>0);
  const f=filas(d,H);assert.equal(f.length,1);assert.equal(f[0].ambiente,'test');assert.equal(f[0].total_centavos,76600);
  assert.equal(q(`select sistema from fiscal_pos_facturas where id='${f[0].id}'`)[0].sistema,'salud');
  for(const formato of ['pdf','xml'])assert.match((await factura('archivo',d,{formato})).url||'',/\/storage\/v1\/object\/sign\/facturas-ventas\//);
  assert.equal((await factura('emitir',d,{receptor:RECEPTOR})).factura.estado,'timbrada','otra vez: la misma, sin otro timbre');assert.equal(filas(d,H).length,1);
});
await caso('un cobro facturado no se cancela hasta cancelar la factura',async()=>{
  const d=q(`select documento from fiscal_pos_facturas where cuenta_id='${H}' and estado='timbrada' limit 1`)[0].documento;
  assert.throws(()=>como(dH,`update salud_cobros set estado='cancelado',motivo_cancela='prueba de cancelar' where id='${d}'`),/Primero cancela la factura/);
  const c=await factura('cancelar',d,{motivo:'02'},dH);assert.ok(!c.error,c.error);
  como(dH,`update salud_cobros set estado='cancelado',motivo_cancela='prueba de cancelar' where id='${d}'`);
  assert.equal(q(`select estado from salud_cobros where id='${d}'`)[0].estado,'cancelado');
});
await caso('la forma de pago debe ser con la que se cobró',async()=>{
  const d=cobra([{concepto:'Consulta de nutrición',cant:1,precio:700,iva:'exento'}],'efectivo');claves(d,[{clave:'85121800'}]);
  const r=await factura('emitir',d,{receptor:RECEPTOR});assert.match(r.error||'',/forma de pago/);
  const ok=await factura('emitir',d,{receptor:{...RECEPTOR,forma:'01'}});assert.equal(ok.factura?.estado,'timbrada',JSON.stringify(ok));
});
await caso('el coach no factura; recepción y la dueña sí',async()=>{
  const d=cobra([{concepto:'Clase de pilates',cant:1,precio:250,iva:'16'}]);claves(d,[{clave:'85121800'}]);
  const r=await factura('estado',d,{},coa);assert.match(r.error||'',/permiso/i);
  assert.equal((await factura('estado',d,{},dH)).emisor?.rfc,'FON010101AB1');
});
await caso('sólo llaves de prueba: el timbrador nunca vio una llave real',async()=>{
  assert.equal(q(`select count(*)::int n from fiscal_pos_facturas where cuenta_id='${H}' and ambiente='live'`)[0].n,0);
});
fin('Health factura');
