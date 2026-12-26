/* SQL 103: Health & Fitness con el PIN único del SQL 100. Corre contra un Postgres de verdad con TODOS los SQL del proyecto en orden
   (del 01 al 99, Health incluido), los negocios de Restaurant, Store e Imprenta de las pruebas del PIN único, el 100 y luego 101, 102 y 103.
   Prueba que Health entra, checa y ve su turno con un solo PIN, y que nada de Health se ve ni cambia en los demás productos.
   Uso: PGHOST=… PGPORT=… PGUSER=postgres node tests/health-pin-sql.mjs */
import assert from 'node:assert/strict';
import {DB,psql,q,x,rpc,falla,uid,dR,dS,dI,ajeno,R,S,I,FOTO,TR,TI,AP} from './pin-unico/negocios.mjs';
let n=0;const caso=(t,fn)=>{fn();n++;console.log('  ok '+t);};

psql(DB,['-f','sql/100-pin-unico.sql']);
const foto=c=>JSON.stringify(q(`select persona,nombre,rol from nuvoor_pin_activos('${c}') order by persona`));
const antes={R:foto(R),S:foto(S),I:foto(I)};
const pinRantes=rpc(dR,'nuvoor_pin_entra',{p_cuenta:R,p_aparato:AP,p_pin:'1357',p_terminal:TR}).persona;
x(`create table salud_pines(cuenta_id uuid,usuario_id uuid,sal text,hash text);create function salud_checar(uuid,text,text) returns jsonb language sql as 'select null::jsonb';`);   // como en una base donde se corrió la versión de antes
for(const f of ['101-health-fitness-cobros.sql','102-health-fitness-crm-agenda.sql','103-health-fitness-pin-unico.sql','103-health-fitness-pin-unico.sql'])psql(DB,['-f','sql/'+f]);

/* ===== un consultorio de Health ===== */
const H=uid(),H2=uid(),dH=uid(),rec=uid(),coa=uid(),nut=uid(),dH2=uid(),TH='h'.repeat(40),CELR='cel-rita',CELC='cel-caro';
x('alter table auth.users disable trigger user;'+[dH,rec,coa,nut,dH2].map((u,i)=>`insert into auth.users(id,email) values('${u}','h${i}@ejemplo.test');`).join('')+
 `insert into cuentas(id,nombre,plan,estado,vence,producto,productos,alta_completa) values('${H}','Centro QA','maker','activa',now()+interval '1 year','salud','{taller}',true),('${H2}','Otro QA','maker','activa',now()+interval '1 year','salud','{taller}',true);
  insert into membresias(usuario_id,cuenta_id,rol) values('${dH}','${H}','admin'),('${rec}','${H}','ventas'),('${coa}','${H}','ventas'),('${nut}','${H}','ventas'),('${dH2}','${H2}','admin');
  insert into salud_profesionales(cuenta_id,nombre,area,cargo,usuario_id,da_clases) values
   ('${H}','Dra. Ana','nutricion','profesional','${dH}',false),('${H}','Rita','','recepcion','${rec}',false),('${H}','Coach Caro','','coach','${coa}',true),
   ('${H}','Lic. Nora','nutricion','profesional','${nut}',false),('${H}','Sin usuario','nutricion','profesional',null,false),('${H2}','Dr. Otro','nutricion','profesional','${dH2}',false);`);
const hoy=Number(q(`select extract(dow from (now() at time zone 'America/Mexico_City'))::int d`)[0].d);
x(`insert into salud_horarios(cuenta_id,profesional_id,dia,desde,hasta) select '${H}',id,${hoy},'09:00','13:00' from salud_profesionales where usuario_id='${coa}';
   insert into salud_horarios(cuenta_id,profesional_id,dia,desde,hasta) select '${H}',id,${hoy},'15:00','19:00' from salud_profesionales where usuario_id='${coa}';
   insert into salud_horarios(cuenta_id,profesional_id,dia,desde,hasta) select '${H}',id,${(hoy+1)%7},'08:00','12:00' from salud_profesionales where usuario_id='${rec}';`);
const pina=(quien,pin,o={})=>rpc(quien,'nuvoor_pin_entra',{p_cuenta:o.c||H,p_aparato:o.ap||AP,p_pin:pin,p_terminal:o.t===undefined?TH:o.t});
const abre=(quien,pase,o={})=>rpc(quien,'nuvoor_pin_abre',{p_cuenta:o.c||H,p_aparato:o.ap||AP,p_pase:pase});
const guarda=(quien,persona,pin,o={})=>rpc(quien,'nuvoor_pin_guarda',{p_cuenta:o.c||H,p_aparato:o.ap||AP,p_persona:persona,p_pin:pin});
const checa=(quien,pase,accion,o={})=>rpc(quien,'nuvoor_pin_checa',{p_cuenta:o.c||H,p_aparato:o.ap||AP,p_pase:pase,p_accion:accion,p_terminal:o.t===undefined?TH:o.t,p_foto:o.foto===undefined?FOTO:o.foto});
const quita=(quien,persona,o={})=>rpc(quien,'nuvoor_pin_quita',{p_cuenta:H,p_aparato:o.ap||AP,p_persona:persona});

console.log('Health con el PIN único');
caso('el equipo de Health aparece con su rol: dueña gerencia, recepción caja, los demás equipo; sin usuario o de otro consultorio no',()=>{
  assert.deepEqual(q(`select nombre,rol from nuvoor_pin_activos('${H}') order by nombre`),[{nombre:'Coach Caro',rol:'mesero'},{nombre:'Dra. Ana',rol:'gerente'},{nombre:'Lic. Nora',rol:'mesero'},{nombre:'Rita',rol:'cajero'}]);
});
caso('cada quien entra con su propio correo, también la dueña; un extraño no entra',()=>{
  assert.equal(rpc(dH,'nuvoor_pin_estado',{p_cuenta:H,p_aparato:AP}).modo,'propio');
  assert.equal(rpc(rec,'nuvoor_pin_estado',{p_cuenta:H,p_aparato:CELR}).modo,'propio');
  falla(()=>rpc(ajeno,'nuvoor_pin_estado',{p_cuenta:H,p_aparato:AP}),/No tienes acceso/);
  falla(()=>rpc(dH2,'nuvoor_pin_estado',{p_cuenta:H,p_aparato:AP}),/No tienes acceso/);
});
caso('la dueña pone su PIN y el de recepción; los demás crean el suyo pero no el de otro, y no se repite',()=>{
  assert.equal(guarda(dH,dH,'4826').ok,true);
  const r=pina(dH,'4826',{t:null});assert.equal(r.persona,dH);assert.equal(r.rol,'gerente');assert.equal(abre(dH,r.pase).ok,true);
  assert.equal(guarda(dH,rec,'1357').ok,true,'gerencia es la dueña con su sesión');
  assert.equal(guarda(coa,coa,'4826',{ap:CELC}).codigo,'ocupado','el de la dueña no');
  {const g=guarda(coa,coa,'6194',{ap:CELC});assert.equal(g.ok,true,JSON.stringify(g));}
  falla(()=>guarda(coa,nut,'9182',{ap:CELC}),/gerencia/i);
  falla(()=>guarda(rec,rec,'7531',{ap:CELR}),/gerencia/i);   // ya tiene: cambiarlo pide su PIN (pase) o gerencia
});
caso('la pantalla sabe quién ya tiene PIN, y el PIN propio de antes ya no existe',()=>{
  assert.equal(rpc(dH,'salud_yo',{p_cuenta:H}).con_pin,true);assert.equal(rpc(rec,'salud_yo',{p_cuenta:H}).con_pin,true);assert.equal(rpc(nut,'salud_yo',{p_cuenta:H}).con_pin,false);
  const m=JSON.parse(psql(DB,[],`select set_config('request.jwt.claim.sub','${dH}',false);set role authenticated;\n\\echo ===\nselect coalesce(json_agg(json_build_object('u',usuario_id,'p',con_pin)),'[]') from salud_miembros('${H}');`).split('===\n')[1].trim());
  const P=Object.fromEntries(m.map(k=>[k.u,k.p]));assert.equal(P[dH],true);assert.equal(P[rec],true);assert.equal(P[nut],false);
  assert.equal(q(`select count(*)::int c from pg_class where relname in ('salud_pines','salud_pin_intentos')`)[0].c,0);
  assert.equal(q(`select count(*)::int c from pg_proc where proname in ('salud_checar','salud_pin_verifica','salud_pin_cambia','salud_pin_quita','salud_checador_registra')`)[0].c,0);
});
caso('regla de Carlos: desde un celular sólo se checa con el código, ni aunque ponga bien su PIN',()=>{
  const r=pina(coa,'6194',{ap:CELC,t:null});assert.equal(r.persona,coa);assert.equal(r.terminal,false);
  assert.equal(checa(coa,r.pase,'entrada',{ap:CELC,t:null,foto:''}).codigo,'qr');
  assert.equal(checa(coa,r.pase,'entrada',{ap:CELC,t:'x'.repeat(40),foto:FOTO}).codigo,'qr','una clave inventada tampoco');
  assert.equal(q(`select count(*)::int n from rest_personal_checadas where cuenta_id='${H}'`)[0].n,0);
});
caso('sólo la dueña registra la tableta de recepción como checador, con la función común',()=>{
  const reg=(u,a)=>rpc(u,'nuvoor_pin_terminal',{p_cuenta:H,p_aparato:AP,p_terminal:TH,p_activo:a,p_nombre:'Tableta de recepción'});
  falla(()=>reg(rec,true),/gerencia/i);assert.equal(reg(dH,true).terminal,true);
  assert.deepEqual(rpc(dH,'salud_checadores',{p_cuenta:H}),[{nombre:'Tableta de recepción',activo:true}]);
  falla(()=>rpc(rec,'salud_checadores',{p_cuenta:H}),/Sólo el dueño/);
  assert.equal(q(`select usuario from rest_personal_terminales where cuenta_id='${H}'`)[0].usuario,dH);
});
caso('en la tableta: Rita pone su PIN una vez, ve su horario y checa con foto, pero no abre la cuenta de la dueña',()=>{
  const r=pina(dH,'1357');assert.equal(r.persona,rec);assert.equal(r.nombre,'Rita');assert.equal(r.terminal,true);assert.equal(r.soloCheca,true);assert.deepEqual(r.turno.horario,{libre:true},'hoy no le toca');
  assert.equal(abre(dH,r.pase).codigo,'otro');
  const c=checa(dH,r.pase,'entrada');assert.equal(c.ok,true,JSON.stringify(c));
  assert.deepEqual(q(`select origen,tipo,length(foto)>0 f from rest_personal_checadas where cuenta_id='${H}' and persona='${rec}'`),[{origen:'terminal',tipo:'entrada',f:true}]);
});
caso('Caro checa con el código de la tableta desde su celular, ve su horario del día y no desde su casa',()=>{
  assert.ok(rpc(dH,'nuvoor_qr_config_guardar',{p_cuenta:H,p_datos:{activo:true,lat:19.7,lng:-101.19,radio:100,selfie:false}}));
  falla(()=>rpc(rec,'nuvoor_qr_emitir',{p_cuenta:H}),/administración/);
  const cod=rpc(dH,'nuvoor_qr_emitir',{p_cuenta:H}),can=(geo)=>rpc(coa,'nuvoor_qr_canjear',{p_cuenta:H,p_aparato:CELC,p_token:cod.token,p_accion:'entrada',p_geo:geo});
  assert.equal(can({lat:'20.7',lng:'-101.19',precision:'10'}).codigo,'lejos');
  const b=can({lat:'19.7',lng:'-101.19',precision:'10'});assert.equal(b.ok,true,JSON.stringify(b));
  assert.equal(rpc(dH,'nuvoor_qr_token_estado',{p_cuenta:H,p_nonce:cod.nonce}).nombre,'Coach Caro');
  const t=rpc(coa,'salud_turno',{p_cuenta:H});assert.equal(t.dentro,true);assert.deepEqual(t.horario,{entrada:'09:00',salida:'19:00'});
});
caso('la dueña ve quién ya checó hoy; los demás no',()=>{
  const v=rpc(dH,'salud_turnos_hoy',{p_cuenta:H});assert.equal(v.length,4);
  const porU=Object.fromEntries(v.map(k=>[k.usuario_id,k]));assert.equal(porU[rec].dentro,true);assert.equal(porU[coa].dentro,true);assert.equal(porU[nut].dentro,false);
  assert.deepEqual(porU[coa].horario,{entrada:'09:00',salida:'19:00'});
  falla(()=>rpc(rec,'salud_turnos_hoy',{p_cuenta:H}),/Sólo el dueño/);
  assert.equal(q(`select nuvoor_seguro_nombre('${H}','${coa}') n`)[0].n,'Coach Caro','la revisión de checadas dice el nombre de quien checó');
  falla(()=>rpc(ajeno,'salud_turno',{p_cuenta:H}),/No tienes acceso/);
});
caso('quitar un PIN: sólo gerencia, y nunca el último de gerencia',()=>{
  falla(()=>quita(rec,coa,{ap:CELR}),/gerencia/i);
  assert.equal(abre(dH,pina(dH,'1357').pase).codigo,'otro','Rita en la tableta no se vuelve gerencia');
  const ger=(u,ap)=>psql(DB,[],`select set_config('request.jwt.claim.sub','${u}',false);select nuvoor_pin_gerencia_extra('${H}','${ap}');`).trim().split('\n').pop();
  assert.equal(ger(dH,''),'t','sin aparato responde por la sesión');assert.equal(ger(rec,''),'f');assert.equal(ger(dH2,''),'f');
  assert.equal(quita(dH,coa).ok,true);assert.equal(pina(coa,'6194',{ap:CELC,t:null}).ok,false);
  assert.equal(quita(dH,dH).codigo,'ultimo');assert.equal(pina(dH,'4826').persona,dH);
});
caso('quien se da de baja o sale del consultorio ya no entra',()=>{
  x(`update salud_profesionales set activo=false where usuario_id='${rec}'`);assert.equal(pina(dH,'1357').ok,false);
  x(`update salud_profesionales set activo=true where usuario_id='${rec}';delete from membresias where usuario_id='${rec}' and cuenta_id='${H}'`);assert.equal(pina(dH,'1357').ok,false);
  x(`insert into membresias(usuario_id,cuenta_id,rol) values('${rec}','${H}','ventas')`);assert.equal(pina(dH,'1357').persona,rec);
});
caso('un consultorio no ve el equipo ni los checadores de otro',()=>{
  assert.equal(q(`select 1 from nuvoor_pin_activos('${H2}') where persona in ('${dH}','${rec}','${coa}','${nut}')`).length,0);
  falla(()=>rpc(dH2,'nuvoor_pin_terminal',{p_cuenta:H,p_aparato:AP,p_terminal:'w'.repeat(40),p_activo:true,p_nombre:'Robada'}),/No tienes acceso/);
  falla(()=>rpc(dH,'salud_checadores',{p_cuenta:H2}),/Sólo el dueño/);
});

console.log('Nada de Health se ve ni cambia en Restaurant, Store e Imprenta');
caso('el equipo de cada negocio es el mismo de antes del 103',()=>{assert.equal(foto(R),antes.R);assert.equal(foto(S),antes.S);assert.equal(foto(I),antes.I);});
caso('los enchufes de Health no responden para otros productos',()=>{
  for(const c of [R,S,I]){
    assert.equal(q(`select 1 from nuvoor_pin_activos_extra('${c}')`).length,0);
    assert.equal(q(`select nuvoor_pin_horario_extra('${c}','r-ana') h`)[0].h,null);
  }
  const m=c=>psql(DB,[],`select set_config('request.jwt.claim.sub','${dR}',false);select coalesce(nuvoor_pin_modo_extra('${c}'),'vacío'),nuvoor_pin_gerencia_extra('${c}','${AP}');`).trim().split('\n').pop();
  assert.equal(m(R),'vacío|f');
});
caso('Restaurant sigue entrando y checando igual, y su gerencia igual',()=>{
  assert.equal(rpc(dR,'nuvoor_pin_estado',{p_cuenta:R,p_aparato:AP}).modo,'negocio');assert.equal(pinRantes,'r-ana');
  const r=rpc(dR,'nuvoor_pin_entra',{p_cuenta:R,p_aparato:AP,p_pin:'1357',p_terminal:TR});assert.equal(r.persona,'r-ana');assert.equal(r.turno.horario,null);
  assert.equal(rpc(dS,'nuvoor_pin_estado',{p_cuenta:S,p_aparato:AP}).modo,'negocio');assert.equal(rpc(dI,'nuvoor_pin_estado',{p_cuenta:I,p_aparato:AP}).modo,'negocio');
});
caso('un PIN de Health no abre otro negocio, y la dueña de Health no entra a uno ajeno',()=>{
  assert.equal(rpc(dR,'nuvoor_pin_entra',{p_cuenta:R,p_aparato:'otro',p_pin:'4826',p_terminal:TR}).persona,'r-dueno','el 4826 de Restaurant es de Carmen, no de Health');
  assert.equal(q(`select 1 from nuvoor_pines where cuenta_id in ('${R}','${S}','${I}') and persona in ('${dH}','${rec}','${coa}')`).length,0);
  falla(()=>rpc(dH,'nuvoor_pin_estado',{p_cuenta:R,p_aparato:AP}),/No tienes acceso/);
});
caso('la lista de checadores de Health no toca ni muestra los de otros productos',()=>{
  assert.equal(q(`select activo from rest_personal_terminales where cuenta_id='${R}'`)[0].activo,true);
  assert.deepEqual(rpc(dR,'salud_checadores',{p_cuenta:R}),[],'tampoco lista los de Restaurant');
});
caso('las funciones nuevas no se pueden llamar sin sesión, y los enchufes no desde el navegador',()=>{
  for(const f of ['nuvoor_pin_activos_extra(uuid)','nuvoor_pin_modo_extra(uuid)','nuvoor_pin_gerencia_extra(uuid,text)','nuvoor_pin_horario_extra(uuid,text)','salud_turno_de(uuid,text)'])
    assert.equal(q(`select has_function_privilege('authenticated','public.${f}','execute') p`)[0].p,false,f);
  for(const f of ['salud_checadores(uuid)','salud_turnos_hoy(uuid)','salud_turno(uuid)'])assert.equal(q(`select has_function_privilege('anon','public.${f}','execute') p`)[0].p,false,f);
});
console.log(`\n${n} casos bien.`);
