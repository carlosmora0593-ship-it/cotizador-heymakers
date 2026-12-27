/* SQL 100: PIN único. Corre contra un Postgres de verdad con TODOS los SQL del proyecto puestos en orden (del 01 al 93), equipos con los
   PIN de hoy ya guardados, y DESPUÉS el 100: así se comprueba que nadie se queda fuera el día que se publique.
   Uso: PGHOST=… PGPORT=… PGUSER=postgres node tests/pin-unico-sql.mjs   (crea y tira su propia base de prueba) */
import assert from 'node:assert/strict';
import {DB,psql,sha,q,x,rpc,falla,uid,dR,dS,dI,ana,ajeno,vend,R,S,I,SAL,SALS,FOTO,doc,per,TR,TI,AP,CEL} from './pin-unico/negocios.mjs';
let n=0;const caso=(t,fn)=>{fn();n++;console.log('  ok '+t);};
const ident=(d,c,pin,ap,ex={})=>rpc(d,'rest_personal_fase1',{p_cuenta:c,p_aparato:ap,p_accion:'identificar',p_datos:{pin,...ex}});
const antes={r:ident(dR,R,'1357','viejo').persona,s:ident(dS,S,'6161','viejo').persona,i:rpc(dI,'nuvoor_imprenta_pin',{p_cuenta:I,p_persona:'i-pepe',p_pin:'taller7'}).ok};
assert.deepEqual(antes,{r:'r-ana',s:'s-luz',i:true},'así entran hoy');

/* ===== se corre el SQL 100 (dos veces: es seguro repetirlo) ===== */
psql(DB,['-f','sql/100-pin-unico.sql']);psql(DB,['-f','sql/100-pin-unico.sql']);
const pina=(pin,o={})=>rpc(o.quien??dR,'nuvoor_pin_entra',{p_cuenta:o.c||R,p_aparato:o.ap||AP,p_pin:pin,p_terminal:o.t===undefined?TR:o.t,p_quien:o.soy||null});
const checa=(pase,accion,o={})=>rpc(o.quien||dR,'nuvoor_pin_checa',{p_cuenta:o.c||R,p_aparato:o.ap||AP,p_pase:pase,p_accion:accion,p_terminal:o.t===undefined?TR:o.t,p_foto:o.foto===undefined?FOTO:o.foto});
const mueve=min=>x(`alter table rest_personal_checadas disable trigger nuvoor_checadas_guarda_64;update rest_personal_checadas set instante=instante-interval '${min} minutes';alter table rest_personal_checadas enable trigger nuvoor_checadas_guarda_64;`);

console.log('El día que se publica');
caso('todos los PIN de hoy quedaron copiados, y ninguno se cambió',()=>{
  assert.equal(q(`select 1 from nuvoor_pines where cuenta_id='${R}'`).length,6);assert.equal(q(`select 1 from nuvoor_pines where cuenta_id='${I}'`).length,3);
  assert.equal(q(`select cuerpo->>'pin_hash' h from documentos where cuenta_id='${R}' and cuerpo->>'id'='r-ana'`)[0].h,sha(SAL+'1357'));
});
caso('las pantallas de hoy siguen igual: Restaurant, Store, Imprenta y la pantalla de entrada',()=>{
  assert.equal(ident(dR,R,'1357','viejo').persona,'r-ana');assert.equal(ident(dS,S,'6161','viejo').persona,'s-luz');
  assert.equal(rpc(dI,'nuvoor_imprenta_pin',{p_cuenta:I,p_persona:'i-pepe',p_pin:'taller7'}).ok,true);assert.equal(rpc(dI,'nuvoor_imprenta_pin',{p_cuenta:I,p_persona:'i-rosa',p_pin:'3141'}).ok,true);
  const num=rpc(dR,'nuvoor_entrada_numeros',{p_cuenta:R}).find(k=>k.persona==='r-dani').numero;
  assert.equal(rpc(dR,'nuvoor_entrada_checar',{p_cuenta:R,p_terminal:TR,p_numero:num,p_pin:'90210',p_foto:FOTO}).ok,true);
});
caso('con el puro PIN de hoy se sabe quién es, y pasa solo al formato nuevo',()=>{
  const r=pina('1357');assert.equal(r.ok,true);assert.equal(r.persona,'r-ana');assert.equal(r.nombre,'Ana Solís');assert.equal(r.turno.estado,'fuera');assert.deepEqual(r.turno.opciones,['entrada']);assert.equal(r.cambiar,null);
  const f=q(`select clave,largo from nuvoor_pines where persona='r-ana'`)[0];assert.match(f.clave,/^[0-9a-f]{64}$/);assert.equal(f.largo,4);
  assert.notEqual(f.clave,sha(SAL+'1357'));assert.equal(pina('1357').persona,'r-ana','y vuelve a entrar');
  assert.equal(ident(dR,R,'1357','viejo').persona,'r-ana','la pantalla vieja lo sigue reconociendo después de pasarse');
});
caso('un PIN de 5 números entra igual y se le sugiere cambiarlo',()=>{const r=pina('90210');assert.equal(r.persona,'r-dani');assert.equal(r.cambiar,'largo');});
caso('un PIN viejo de Imprenta con letras también entra',()=>{assert.equal(rpc(dI,'nuvoor_pin_estado',{p_cuenta:I,p_aparato:AP}).letras,true);const r=pina('taller7',{quien:dI,c:I,t:TI});assert.equal(r.persona,'i-pepe');assert.equal(rpc(dI,'nuvoor_pin_estado',{p_cuenta:I,p_aparato:AP}).letras,true,'y se puede seguir escribiendo con letras hasta que lo cambie');assert.equal(r.cambiar,'largo');});
caso('dos con el mismo PIN: les pregunta quién es y los dos entran',()=>{
  const r=pina('7788');assert.equal(r.codigo,'quien');assert.deepEqual(r.quienes.map(k=>k.nombre),['Beto Lara','Caro Peña']);
  const b=pina('7788',{soy:'r-beto'});assert.equal(b.persona,'r-beto');assert.equal(b.cambiar,'repetido');assert.equal(pina('7788',{soy:'r-caro'}).persona,'r-caro');
  assert.equal(pina('7788',{soy:'r-ana'}).ok,false,'no sirve para entrar como otra persona');
  assert.deepEqual(pina('3141',{quien:dI,c:I,t:TI}).quienes.map(k=>k.persona).sort(),['i-dueno','i-rosa']);
});
caso('quien se dio de baja ya no entra',()=>assert.equal(pina('2468').codigo,'pin'));
x('delete from nuvoor_pin_intentos');

console.log('Checar');
let pase;
caso('checar no abre Nuvoor; entrar sí',()=>{
  x(`delete from rest_personal_operadores where aparato='${AP}'`);pase=pina('1357').pase;const r=checa(pase,'entrada');assert.equal(r.ok,true);assert.equal(r.turno.estado,'dentro');assert.equal(r.sinFoto,false);
  assert.equal(q(`select 1 from rest_personal_operadores where aparato='${AP}'`).length,0);
  assert.equal(rpc(dR,'nuvoor_pin_abre',{p_cuenta:R,p_aparato:AP,p_pase:pase}).persona,'r-ana');assert.equal(q(`select persona from rest_personal_operadores where aparato='${AP}' and vence>now()`)[0].persona,'r-ana');
});
caso('no se checa dos veces por error, ni lo que no toca',()=>{assert.equal(checa(pase,'salida').codigo,'reciente');mueve(1);assert.equal(checa(pase,'entrada').codigo,'accion');});
caso('comida, regreso y salida, con los minutos bien',()=>{
  mueve(239);assert.equal(checa(pase,'comida_salida').turno.estado,'comida');mueve(30);const r=checa(pase,'comida_regreso');assert.equal(r.turno.estado,'dentro');mueve(60);
  const s=checa(pase,'salida');assert.equal(s.ok,true);assert.ok(Math.abs(s.turno.minutos-300)<=1,'minutos '+s.turno.minutos);
});
caso('deshacer: queda anulada, no borrada, y sólo un minuto',()=>{
  const r=rpc(dR,'nuvoor_pin_deshace',{p_cuenta:R,p_aparato:AP,p_pase:pase});assert.equal(r.ok,true);assert.equal(r.turno.estado,'dentro');
  assert.equal(q(`select 1 from rest_personal_checadas where persona='r-ana' and anulada_por is not null and revision_motivo='deshecha_en_pantalla'`).length,1);
  assert.equal(rpc(dR,'nuvoor_pin_deshace',{p_cuenta:R,p_aparato:AP,p_pase:pase}).codigo,'pase');
  checa(pase,'salida');mueve(2);assert.equal(rpc(dR,'nuvoor_pin_deshace',{p_cuenta:R,p_aparato:AP,p_pase:pase}).codigo,'tarde');
  assert.equal(rpc(dR,'nuvoor_seguro_verificar',{p_cuenta:R}).ok,true,'la bitácora sellada sigue íntegra');
});
caso('turno de noche: cuenta desde la entrada de ayer',()=>{const p=pina('7788',{soy:'r-beto'}).pase;checa(p,'entrada');mueve(600);const t=pina('7788',{soy:'r-beto'}).turno;assert.equal(t.estado,'dentro');assert.ok(Math.abs(t.minutos-600)<=1,'minutos '+t.minutos);});
caso('sin cámara: pasa y queda por revisar en todos; el negocio puede exigir la foto',()=>{
  const p=pina('90210').pase;mueve(1200);let r=checa(p,'entrada',{foto:''});assert.equal(r.ok,true,JSON.stringify(r));assert.equal(r.sinFoto,true);assert.equal(q(`select revision from rest_personal_checadas order by instante desc limit 1`)[0].revision,'pendiente');
  x(`insert into nuvoor_pin_config(cuenta_id,sin_camara) values('${I}','exigir')`);const i=pina('taller7',{quien:dI,c:I,t:TI}).pase;assert.equal(checa(i,'entrada',{quien:dI,c:I,t:TI,foto:''}).codigo,'foto');
  x(`update nuvoor_pin_config set sin_camara='revisar' where cuenta_id='${I}'`);r=checa(i,'entrada',{quien:dI,c:I,t:TI,foto:''});assert.equal(r.ok,true);
  assert.equal(q(`select revision from rest_personal_checadas where cuenta_id='${I}' and persona='i-pepe'`)[0].revision,'pendiente');
});
caso('equipo de más de 10: el PIN pide 6 números, los de antes siguen abriendo, y no regresa a 4 si baja la gente',()=>{
  const L=()=>rpc(dS,'nuvoor_pin_estado',{p_cuenta:S,p_aparato:'tope',p_terminal:null}).largo;assert.equal(L(),4);
  for(let i=0;i<9;i++)per(S,SALS,'s-x'+i,'Extra '+i,'cajero','',{fuente42:'personal'});assert.equal(L(),6);assert.equal(rpc(dS,'nuvoor_pin_entra',{p_cuenta:S,p_aparato:'tope',p_pin:'6161',p_terminal:null}).ok,true,'el de 4 sigue abriendo');
  x(`insert into nuvoor_pines(cuenta_id,persona,clave,largo,origen) values('${S}','s-x0','prueba-de-largo',6,'nuvoor')`);for(let i=1;i<9;i++)x(`delete from documentos where cuenta_id='${S}' and coleccion='rest_equipo' and doc_id='persona_s-x${i}'`);assert.equal(L(),6);
  x(`delete from nuvoor_pines where cuenta_id='${S}' and persona='s-x0';delete from documentos where cuenta_id='${S}' and doc_id='persona_s-x0'`);assert.equal(L(),4);
});
caso('un aparato que no es checador no checa, pero sí deja entrar',()=>{const r=pina('1357',{ap:'otra',t:null});assert.equal(r.ok,true);assert.equal(r.terminal,false);assert.equal(checa(r.pase,'entrada',{ap:'otra',t:null}).codigo,'terminal');});
caso('el pase es de ese aparato y dura 3 minutos',()=>{const p=pina('1357').pase;assert.equal(checa(p,'entrada',{ap:'otra'}).codigo,'pase');x(`update nuvoor_pin_pases set vence=now()-interval '1 second' where id='${p}'`);assert.equal(checa(p,'entrada').codigo,'pase');});
caso('sin internet: llegan con su hora, por revisar, y no se duplican',()=>{
  const lista=[{id:uid(),persona:'r-caro',accion:'entrada',instante:new Date(Date.now()-5*36e5).toISOString(),foto:FOTO},{id:uid(),persona:'r-caro',accion:'salida',instante:new Date(Date.now()-36e5).toISOString()},{id:uid(),persona:'nadie',accion:'salida',instante:new Date().toISOString()},{id:uid(),persona:'r-caro',accion:'salida',instante:new Date(Date.now()+864e5).toISOString()}];
  const r=rpc(dR,'nuvoor_pin_atrasadas',{p_cuenta:R,p_aparato:AP,p_terminal:TR,p_lista:lista});assert.equal(r.guardadas,2);assert.equal(r.rechazadas.length,2);assert.equal(rpc(dR,'nuvoor_pin_atrasadas',{p_cuenta:R,p_aparato:AP,p_terminal:TR,p_lista:lista}).guardadas,0);
  const f=q(`select revision,revision_motivo m,momento from rest_personal_checadas where persona='r-caro' order by instante`);assert.deepEqual(f.map(k=>k.revision),['pendiente','pendiente']);assert.equal(f[1].m,'sin_internet,sin_foto');
});

console.log('PIN único');
const guarda=(persona,pin,o={})=>rpc(o.quien||dR,'nuvoor_pin_guarda',{p_cuenta:o.c||R,p_aparato:o.ap||AP,p_persona:persona,p_pin:pin,p_pase:o.pase||null});
const gerente=(pin='4826',o={})=>{const r=pina(pin,o);rpc(o.quien||dR,'nuvoor_pin_abre',{p_cuenta:o.c||R,p_aparato:o.ap||AP,p_pase:r.pase});};
caso('sólo gerencia pone el de otros, aunque la tableta tenga la sesión del dueño',()=>{
  const a=pina('1357').pase;rpc(dR,'nuvoor_pin_abre',{p_cuenta:R,p_aparato:AP,p_pase:a});
  falla(()=>guarda('r-eli','8037'),/gerencia/);falla(()=>rpc(dR,'nuvoor_pin_equipo',{p_cuenta:R,p_aparato:AP}),/gerencia/);falla(()=>guarda('r-eli','8037',{ap:'nadie-entro'}),/gerencia/);
  gerente();assert.equal(guarda('r-eli','8037').ok,true);assert.equal(pina('8037').persona,'r-eli');assert.equal(ident(dR,R,'8037','viejo').persona,'r-eli','la pantalla vieja también lo reconoce');
});
caso('no deja repetir: ni uno nuevo, ni uno que nadie ha escrito desde el cambio, ni el de quien se fue',()=>{gerente();for(const p of ['8037','7788','2468'])assert.equal(guarda('r-ana',p).codigo,'ocupado',p);});
caso('ni fáciles ni de otro largo',()=>{assert.equal(guarda('r-ana','1234').codigo,'debil');assert.equal(guarda('r-ana','0000').codigo,'debil');assert.equal(guarda('r-ana','12345').codigo,'largo');});
caso('la base misma lo impide',()=>{const c=q(`select clave from nuvoor_pines where persona='r-ana'`)[0].clave;falla(()=>x(`update nuvoor_pines set clave='${c}' where persona='r-eli'`),/nuvoor_pines_unico/);});
caso('gerencia ve quién lo repite y nunca ve un PIN ni su huella',()=>{
  const r=rpc(dR,'nuvoor_pin_equipo',{p_cuenta:R,p_aparato:AP}),e=Object.fromEntries(r.personas.map(k=>[k.persona,k]));assert.equal(e['r-beto'].estado,'repetido');assert.deepEqual(e['r-beto'].con,['Caro Peña']);assert.equal(e['r-ana'].estado,'listo');assert.equal(e['r-dani'].estado,'largo');
  assert.doesNotMatch(JSON.stringify(r),/[0-9a-f]{64}|8037|7788/);
  const l=rpc(dR,'nuvoor_pin_libre',{p_cuenta:R,p_aparato:AP});assert.match(l.pin,/^\d{4}$/);assert.equal(guarda('r-caro',l.pin).ok,true);
  assert.equal(pina('7788').persona,'r-beto','al arreglar uno, el otro ya entra directo');
});
caso('cada quien puede cambiar el suyo después de escribirlo, y no el de otro',()=>{const p=pina('1357').pase;assert.equal(guarda('r-beto','6093',{pase:p}).codigo,'pase');assert.equal(guarda('r-ana','6093',{pase:p}).ok,true);assert.equal(pina('1357').ok,false);assert.equal(pina('6093').persona,'r-ana');});
caso('Imprenta: se pone desde aquí, desaparece el de letras y la pantalla vieja lo reconoce',()=>{
  const o={quien:dI,c:I,t:TI};const d=pina('3141',{...o,soy:'i-dueno'});rpc(dI,'nuvoor_pin_abre',{p_cuenta:I,p_aparato:AP,p_pase:d.pase});
  assert.equal(guarda('i-pepe','7294',o).ok,true);assert.equal(pina('7294',o).persona,'i-pepe');assert.equal(rpc(dI,'nuvoor_imprenta_pin',{p_cuenta:I,p_persona:'i-pepe',p_pin:'7294'}).ok,true);assert.equal(ident(dI,I,'7294','viejo').persona,'i-pepe');
  assert.equal(rpc(dI,'nuvoor_imprenta_cambia_pin',{p_cuenta:I,p_persona:'i-rosa',p_pin:'8520'}),true,'y al revés: cambiado en la pantalla vieja');assert.equal(pina('8520',o).persona,'i-rosa');assert.equal(pina('3141',o).persona,'i-dueno');
});
caso('Store: igual, con su propio equipo',()=>{const o={quien:dS,c:S,t:null};const r=pina('5050',o);assert.equal(r.persona,'s-dueno');rpc(dS,'nuvoor_pin_abre',{p_cuenta:S,p_aparato:AP,p_pase:r.pase});assert.equal(guarda('s-luz','9371',o).ok,true);assert.equal(pina('9371',o).persona,'s-luz');assert.equal(ident(dS,S,'9371','viejo').persona,'s-luz');});
caso('si la pantalla vieja de Restaurant cambia un PIN, el nuevo sirve de inmediato',()=>{per(R,SAL,'r-dani','Dani Mora','cajero','4415');assert.equal(pina('4415').persona,'r-dani');assert.equal(pina('90210').ok,false);per(R,SAL,'r-dani','Daniela Mora','cajero','4415');assert.ok(q(`select clave from nuvoor_pines where persona='r-dani'`)[0].clave,'cambiarle el nombre no lo regresa al formato viejo');});
caso('subir a 6 números no saca a nadie',()=>{gerente();assert.equal(rpc(dR,'nuvoor_pin_ajustes',{p_cuenta:R,p_aparato:AP,p_datos:{largo:6}}).largo,6);const r=pina('6093');assert.equal(r.persona,'r-ana');assert.equal(r.cambiar,'largo');assert.equal(rpc(dR,'nuvoor_pin_estado',{p_cuenta:R,p_aparato:AP}).solo,false);assert.equal(guarda('r-ana','609358').ok,true);assert.equal(pina('609358').cambiar,null);});

console.log('Seguridad');
x('delete from nuvoor_pin_intentos');
caso('la espera crece: 30 segundos, 2 minutos, 10 minutos, y sólo en ese aparato',()=>{
  const seg=[];for(let v=0;v<3;v++){let r;for(let i=0;i<5;i++)r=pina('9999');seg.push(r.espera);assert.equal(pina('609358').codigo,'espera');x(`update nuvoor_pin_intentos set hasta=now()-interval '1 second' where hasta is not null`);}
  assert.ok(seg[0]>25&&seg[0]<=30&&seg[1]>110&&seg[1]<=120&&seg[2]>590&&seg[2]<=600,seg.join());for(let i=0;i<5;i++)pina('9999');assert.equal(pina('609358').codigo,'espera');assert.equal(pina('609358',{ap:'tableta-2'}).ok,true,'la otra tableta sigue trabajando');
});
caso('el celular propio usa su PIN y no checa sin el código de la pantalla',()=>{const r=pina('609358',{quien:ana,ap:CEL,t:null});assert.equal(r.ok,true);assert.equal(r.modo,'personal');assert.equal(checa(r.pase,'entrada',{quien:ana,ap:CEL,t:null}).codigo,'qr');assert.equal(pina('4826',{quien:ana,ap:CEL,t:null}).ok,false,'con el PIN de otro no');});
caso('nadie de fuera, y sin sesión tampoco',()=>{falla(()=>pina('609358',{quien:ajeno}),/No tienes acceso/);falla(()=>pina('609358',{quien:''}),/Inicia/);});
caso('las tablas y las funciones internas no se pueden leer desde el navegador',()=>{
  for(const t of ['nuvoor_pines','nuvoor_pin_llavero','nuvoor_pin_pases','nuvoor_pin_intentos','nuvoor_pin_config'])falla(()=>psql(DB,[],`set role authenticated;select * from ${t};`),/permission denied/);
  const abiertas=q(`select p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'nuvoor_pin%' and has_function_privilege('authenticated',p.oid,'execute')`).map(k=>k.proname).filter(k=>!['nuvoor_pin_plazo','nuvoor_pin_plazo_disponible','nuvoor_pin_plazo_guardar','nuvoor_pin_recuperacion_disponible'].includes(k)).sort();
  assert.deepEqual(abiertas,['nuvoor_pin_abre','nuvoor_pin_adentro','nuvoor_pin_ajustes','nuvoor_pin_atrasadas','nuvoor_pin_checa','nuvoor_pin_deshace','nuvoor_pin_disponible','nuvoor_pin_entra','nuvoor_pin_equipo','nuvoor_pin_estado','nuvoor_pin_guarda','nuvoor_pin_libre','nuvoor_pin_quita','nuvoor_pin_terminal']);
  assert.equal(q(`select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'nuvoor_pin%' and p.proname not like 'nuvoor_pin_plazo%' and p.proname not like 'nuvoor_pin_recup%' and has_function_privilege('anon',p.oid,'execute')`).length,0);
});
caso('un producto con su propia tabla de personas (Health) se conecta sólo con sus enchufes: personas, modo, gerencia y horario',()=>{
  const H=uid(),doc1=uid(),doc2=uid();x(`alter table cuentas drop constraint cuentas_producto_valido;alter table cuentas drop constraint cuentas_productos_validos;insert into auth.users(id,email) values('${doc1}','d1@ejemplo.test'),('${doc2}','d2@ejemplo.test');
   insert into cuentas(id,nombre,plan,estado,vence,producto,productos,alta_completa) values('${H}','Clínica QA','maker','activa',now()+interval '1 year','salud','{salud}',true);create table qa_prof(cuenta uuid,usuario uuid,nombre text,rol text);insert into qa_prof values('${H}','${doc1}','Dra. Vega','gerente'),('${H}','${doc2}','Dr. Luna','mesero');
   create or replace function nuvoor_pin_activos_extra(p_cuenta uuid) returns table(persona text,nombre text,rol text) language sql stable security definer set search_path=public as 'select usuario::text,nombre,rol from qa_prof where cuenta=p_cuenta';
   create or replace function nuvoor_pin_modo_extra(p_cuenta uuid) returns text language sql stable security definer set search_path=public as 'select ''propio'' from qa_prof where cuenta=p_cuenta and usuario=auth.uid()';`);
  psql(DB,['-f','sql/100-pin-unico.sql']);
  const o=u=>({quien:u,c:H,ap:'compu-'+u.slice(0,4),t:null});assert.equal(guarda(doc1,'4826',o(doc1)).ok,true,'crea el suyo');falla(()=>guarda(doc1,'5937',o(doc2)),/gerencia/);assert.equal(guarda(doc2,'4826',o(doc2)).codigo,'ocupado');assert.equal(guarda(doc2,'6048',o(doc2)).ok,true);
  const r=pina('4826',o(doc1));assert.equal(r.nombre,'Dra. Vega');assert.equal(r.modo,'propio');assert.equal(r.turno.horario,null,'sin enchufe de horario no se inventa');
  const hor=v=>{x(`create or replace function nuvoor_pin_horario_extra(p_cuenta uuid,p_persona text) returns jsonb language sql stable security definer set search_path=public as $$select ${v} from qa_prof where cuenta=p_cuenta and usuario::text=p_persona$$`);psql(DB,['-f','sql/100-pin-unico.sql']);return pina('4826',o(doc1)).turno.horario;};
  assert.deepEqual(hor(`'{"entrada":"08:30","salida":"14:00"}'::jsonb`),{entrada:'08:30',salida:'14:00'});assert.deepEqual(hor(`'{"libre":true}'::jsonb`),{libre:true});assert.equal(hor(`'{"otra":"cosa"}'::jsonb`),null);assert.equal(hor(`to_jsonb(1/(case when rol='gerente' then 0 else 1 end))`),null,'si su tabla falla, igual se entra');
  falla(()=>rpc(doc2,'nuvoor_pin_quita',{p_cuenta:H,p_aparato:'x',p_persona:doc1}),/gerencia/);assert.equal(pina('6048',o(doc1)).ok,false,'en su sesión sólo sirve el suyo');const cuantas=()=>q(`select count(*)::int n from rest_personal_checadas where cuenta_id='${H}'`)[0].n;
  /* regla de Carlos: desde un celular, siempre con el código; lo exige la base */
  for(const t of [null,'x'.repeat(40)])assert.equal(checa(r.pase,'entrada',{...o(doc1),t}).codigo,'qr','sin registrar no checa');const den=rpc(doc1,'nuvoor_pin_adentro',{p_cuenta:H,p_aparato:o(doc1).ap,p_terminal:null});assert.equal(den.terminal,false);assert.equal(checa(den.pase,'entrada',o(doc1)).codigo,'qr','ni desde adentro');assert.equal(cuantas(),0);
  assert.equal(rpc(doc1,'nuvoor_pin_abre',{p_cuenta:H,p_aparato:o(doc1).ap,p_pase:r.pase}).ok,true,'entrar sin checar sí');
  /* registrar el aparato: sólo gerencia. Ahí checa todo el equipo con PIN y foto, pero no se abre la cuenta de otro */
  const TH='h'.repeat(40),tab={quien:doc1,c:H,ap:'recepcion',t:TH},reg=(u,a)=>rpc(u,'nuvoor_pin_terminal',{p_cuenta:H,p_aparato:'recepcion',p_terminal:TH,p_activo:a});falla(()=>reg(doc2,true),/gerencia/);
  x(`create or replace function nuvoor_pin_gerencia_extra(p_cuenta uuid,p_aparato text) returns boolean language sql stable security definer set search_path=public as 'select exists(select 1 from qa_prof where cuenta=p_cuenta and usuario=auth.uid() and rol=''gerente'')'`);
  assert.equal(reg(doc1,true).terminal,true);assert.equal(rpc(doc1,'nuvoor_pin_estado',{p_cuenta:H,p_aparato:'recepcion',p_terminal:TH}).terminal,true);assert.equal(rpc(doc2,'nuvoor_pin_estado',{p_cuenta:H,p_aparato:'z',p_terminal:TH}).terminal,false,'la clave no sirve en otra cuenta');
  const l=pina('6048',tab);assert.equal(l.nombre,'Dr. Luna');assert.equal(l.soloCheca,true);assert.equal(rpc(doc1,'nuvoor_pin_abre',{p_cuenta:H,p_aparato:'recepcion',p_pase:l.pase}).codigo,'otro');const k=checa(l.pase,'entrada',tab);assert.equal(k.ok,true);assert.deepEqual(q(`select persona,origen,foto<>'' f from rest_personal_checadas where cuenta_id='${H}'`),[{persona:doc2,origen:'terminal',f:true}]);
  assert.equal(reg(doc1,false).terminal,false);assert.equal(checa(pina('4826',tab).pase,'entrada',tab).codigo,'qr','al quitarlo deja de checar');
  /* con el código: gerencia lo muestra, la persona lo escanea con su propia sesión */
  falla(()=>rpc(doc2,'nuvoor_qr_emitir',{p_cuenta:H}),/administración/);const cfg=rpc(doc1,'nuvoor_qr_config_guardar',{p_cuenta:H,p_datos:{activo:true,lat:19.7,lng:-101.19,radio:100,selfie:false}});assert.ok(cfg);
  const cod=rpc(doc1,'nuvoor_qr_emitir',{p_cuenta:H}),can=(u,tk,geo)=>rpc(u,'nuvoor_qr_canjear',{p_cuenta:H,p_aparato:'cel-'+u.slice(0,4),p_token:tk,p_accion:'entrada',p_geo:geo});
  assert.equal(rpc(doc1,'nuvoor_qr_estado',{p_cuenta:H,p_aparato:'c'}).persona,doc1);assert.equal(can(doc1,cod.token,{lat:'20.7',lng:'-101.19',precision:'10'}).codigo,'lejos','desde su casa no');const bien=can(doc1,cod.token,{lat:'19.7',lng:'-101.19',precision:'10'});assert.equal(bien.ok,true,JSON.stringify(bien));assert.equal(bien.nombre,'Dra. Vega');
  assert.equal(rpc(doc1,'nuvoor_qr_token_estado',{p_cuenta:H,p_nonce:cod.nonce}).nombre,'Dra. Vega');assert.deepEqual(q(`select nuvoor_seguro_nombre('${H}','${doc1}') a,nuvoor_seguro_nombre('${H}','nadie') b`)[0],{a:'Dra. Vega',b:'Sin nombre'},'la revisión de checadas dice su nombre');falla(()=>can(ajeno,cod.token,null),/acceso|PIN/);
});
caso('ninguna función de checar deja pasar un aparato sin registrar',()=>{
  /* todo lo que escribe checadas, en todos los SQL: o pide checador registrado, o el código, o es de gerencia */
  const f=q(`select p.proname n,p.prosrc s from pg_proc p join pg_namespace k on k.oid=p.pronamespace where k.nspname='public' and p.prosrc ~* 'insert into public\\.rest_personal_checadas'`);assert.ok(f.length>=5);
  assert.deepEqual(f.filter(k=>!/rest_personal_terminales|nuvoor_pin_terminal_ok|nuvoor_qr_tokens/.test(k.s)).map(k=>k.n),['nuvoor_checador_foto_registra'],'la única puerta vieja: pide la sesión del dueño y ninguna pantalla la usa');
});
caso('quitar un PIN: sólo gerencia, nunca el último de gerencia, y se va de los dos formatos',()=>{
  const Q=(per,o={})=>rpc(o.quien||dR,'nuvoor_pin_quita',{p_cuenta:o.c||R,p_aparato:o.ap||AP,p_persona:per}),hash=id=>q(`select cuerpo->>'pin_hash' h from documentos where cuenta_id='${R}' and doc_id='persona_${id}'`)[0].h;
  x(`delete from nuvoor_pin_intentos;delete from rest_personal_operadores where cuenta_id='${R}'`);falla(()=>Q('r-ana'),/gerencia/);gerente();
  assert.equal(guarda('r-eli','529614').ok,true);const v=pina('529614');assert.equal(v.persona,'r-eli');assert.notEqual(hash('r-eli'),'');assert.deepEqual(Q('r-eli'),{ok:true,quitado:true});assert.equal(hash('r-eli'),'');assert.equal(pina('529614').ok,false);assert.equal(checa(v.pase,'entrada').ok,false,'su pase ya no sirve');
  assert.equal(rpc(dR,'nuvoor_pin_equipo',{p_cuenta:R,p_aparato:AP}).personas.find(k=>k.persona==='r-eli').estado,'sin');assert.equal(Q('r-eli').quitado,false,'repetirlo no hace nada');
  const u=Q('r-dueno');assert.equal(u.codigo,'ultimo');assert.equal(pina('4826').persona,'r-dueno','sigue entrando');
  per(R,'sal-r','r-jefa','Jefa Dos','gerente','');assert.equal(Q('r-dueno').codigo,'ultimo','otra gerente sin PIN no cuenta');assert.equal(guarda('r-jefa','906317').ok,true);assert.equal(Q('r-jefa').ok,true);x(`delete from documentos where cuenta_id='${R}' and doc_id='persona_r-jefa'`);
  assert.equal(q(`select count(*)::int n from seguridad_eventos where cuenta_id='${R}' and tipo='pin_quitado'`)[0].n,2);
  const o={quien:dI,c:I,t:TI};gerente('3141',o);assert.deepEqual(Q('i-pepe',o),{ok:true,quitado:true});assert.equal(pina('7294',o).ok,false);assert.equal(rpc(dI,'nuvoor_imprenta_pin',{p_cuenta:I,p_persona:'i-pepe',p_pin:'7294'}).ok,false,'tampoco en la pantalla de hoy');
});
caso('la llave no está junto a los PIN; si se perdiera, los que siguen en el formato de antes entran',()=>{
  assert.equal(q('select respaldo from nuvoor_pin_llavero')[0].respaldo,null);x(`delete from nuvoor_pin_intentos;delete from vault.secrets where name='nuvoor_pin_llave'`);assert.equal(pina('609358').persona,'r-ana');
  psql(DB,['-f','sql/100-pin-unico.sql']);assert.equal(pina('609358').persona,'r-ana','y repetir el SQL no inventa otra llave');
});
caso('borrar un negocio completo sigue funcionando',()=>{x(`delete from cuentas where id='${S}'`);assert.equal(q(`select 1 from nuvoor_pines where cuenta_id='${S}'`).length,0);});
console.log(n+' comprobaciones, todas bien');
