-- Pruebas de sql/97 (expediente por área). Se corre después de tests/health-base-sql.sql,
-- sobre los mismos datos: tests/health-sql.sh
\set QUIET on
\set ON_ERROR_STOP 1
reset role;
-- Un paciente nuevo de medicina y otro de odontología, y un médico con usuario.
insert into auth.users(id,email) values ('a0000000-0000-0000-0000-000000000012','m@x');
insert into public.membresias values ('a0000000-0000-0000-0000-000000000012','b0000000-0000-0000-0000-000000000001','ventas');
set role authenticated;
select set_config('test.uid','a0000000-0000-0000-0000-00000000000a',false);
update public.salud_negocio set areas = array['nutricion','odontologia','psicologia','medicina'] where cuenta_id='b0000000-0000-0000-0000-000000000001';
insert into public.salud_profesionales(id,cuenta_id,nombre,area,cargo,usuario_id) values
 ('c0000000-0000-0000-0000-000000000006','b0000000-0000-0000-0000-000000000001','Dr. Mario','medicina','profesional','a0000000-0000-0000-0000-000000000012');
insert into public.salud_pacientes(id,cuenta_id,nombre) values ('e0000000-0000-0000-0000-000000000003','b0000000-0000-0000-0000-000000000001','Héctor Ibarra');
insert into public.salud_paciente_areas(cuenta_id,paciente_id,area) values
 ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000003','medicina'),
 ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001','odontologia');

-- ===== Nutrióloga =====
select set_config('test.uid','a0000000-0000-0000-0000-00000000000c',false);
select set_config('test.uid','a0000000-0000-0000-0000-00000000000e',false);
select public.t_falla($$insert into public.salud_notas(cuenta_id,paciente_id,area,tipo,cuerpo) values ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000002','psicologia','consulta','{"nota":"x"}')$$,'sin consentimiento no se escribe en el expediente');
select set_config('test.uid','a0000000-0000-0000-0000-00000000000c',false);
update public.salud_pacientes set consentimiento_en=now(), consentimiento_medio='papel' where id in ('e0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000002','e0000000-0000-0000-0000-000000000003');
insert into public.salud_notas(cuenta_id,paciente_id,area,tipo,cuerpo) values ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001','nutricion','consulta','{"peso":61.5}');
select public.t_falla($$insert into public.salud_notas(cuenta_id,paciente_id,area,tipo,cuerpo) values ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001','odontologia','consulta','{"x":1}')$$,'la nutrióloga no escribe en odontología');
select public.t_falla($$insert into public.salud_notas(cuenta_id,paciente_id,area,tipo,cuerpo) values ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000003','nutricion','consulta','{"x":1}')$$,'no escribe en un área en la que el paciente no está');
select public.t_falla($$select public.salud_expediente_area('e0000000-0000-0000-0000-000000000002','psicologia')$$,'la nutrióloga no abre psicología');
select public.t_igual((select jsonb_array_length(public.salud_expediente_area('e0000000-0000-0000-0000-000000000001','nutricion')->'notas')),2,'abre la nutrición de Fernanda');
select public.t_igual((select count(*) from public.salud_notas where area='psicologia'),0,'no ve notas de psicología');
select public.t_falla($$update public.salud_notas set cuerpo='{"peso":50}' where area='nutricion'$$,'una nota no se edita');
select public.t_falla($$delete from public.salud_notas where area='nutricion'$$,'una nota no se borra');

-- ===== Psicólogo =====
select set_config('test.uid','a0000000-0000-0000-0000-00000000000e',false);
insert into public.salud_notas(cuenta_id,paciente_id,area,tipo,cuerpo,privada) values
 ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000002','psicologia','consulta','{"nota":"sesion"}',false),
 ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000002','psicologia','nota','{"nota":"proceso"}',true);
select public.t_igual((select count(*) from public.salud_notas where area='psicologia'),2,'el psicólogo ve sus notas, también la privada');
select public.t_falla($$insert into public.salud_notas(cuenta_id,paciente_id,area,tipo,cuerpo,privada) values ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001','nutricion','nota','{}',true)$$,'sólo psicología tiene notas privadas');

-- ===== Dueña =====
select set_config('test.uid','a0000000-0000-0000-0000-00000000000a',false);
select public.t_igual((select count(*) from public.salud_notas where area='psicologia'),0,'la dueña no ve psicología');
select public.t_falla($$select public.salud_expediente_area('e0000000-0000-0000-0000-000000000002','psicologia')$$,'la dueña no abre psicología');
select public.t_igual((select count(*) from public.salud_notas where area='nutricion'),2,'la dueña ve nutrición');
select public.t_falla($$insert into public.salud_notas(cuenta_id,paciente_id,area,tipo,cuerpo) values ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000003','medicina','consulta','{}')$$,'la dueña no escribe en un área que no es la suya');
select public.t_igual((select cardinality(public.salud_areas_que_veo('e0000000-0000-0000-0000-000000000002'))),0,'a la dueña no le sale psicología de Andrea');

-- ===== Recepción y coach =====
select set_config('test.uid','a0000000-0000-0000-0000-00000000000b',false);
select public.t_igual((select count(*) from public.salud_notas),0,'recepción no ve notas');
select public.t_igual((select count(*) from public.salud_accesos),0,'recepción no ve la bitácora');
select public.t_falla($$select public.salud_expediente_area('e0000000-0000-0000-0000-000000000001','nutricion')$$,'recepción no abre expedientes');
select set_config('test.uid','a0000000-0000-0000-0000-00000000000f',false);
select public.t_igual((select count(*) from public.salud_notas),0,'el coach no ve notas');

-- ===== Médico: alergias y receta =====
select set_config('test.uid','a0000000-0000-0000-0000-000000000012',false);
insert into public.salud_alergias(cuenta_id,paciente_id,tipo,clave,nombre) values
 ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000003','medicamento','penicilina','Penicilina');
select public.t_falla($$insert into public.salud_notas(cuenta_id,paciente_id,area,tipo,cuerpo) values ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000003','medicina','receta','{"medicamentos":[{"clave":"amox","nombre":"Amoxicilina 500 mg"}]}')$$,'la receta con amoxicilina choca con la penicilina');
select public.t_falla($$insert into public.salud_notas(cuenta_id,paciente_id,area,tipo,cuerpo) values ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000003','medicina','receta','{"medicamentos":[{"clave":"","nombre":"Dicloxacilina 500 mg a mano"}]}')$$,'también si se escribe a mano');
insert into public.salud_notas(cuenta_id,paciente_id,area,tipo,cuerpo) values
 ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000003','medicina','receta','{"medicamentos":[{"clave":"azit","nombre":"Azitromicina 500 mg"}]}');
select public.t_igual((select count(*) from public.salud_notas where tipo='receta'),1,'la receta sin alergias se guarda');
select public.t_falla($$insert into public.salud_notas(cuenta_id,paciente_id,area,tipo,cuerpo) values ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000003','medicina','receta','{"medicamentos":[]}')$$,'una receta vacía no se guarda');
select public.t_falla($$update public.salud_alergias set nombre='Otra' where paciente_id='e0000000-0000-0000-0000-000000000003'$$,'una alergia no se edita');
select public.t_falla($$update public.salud_alergias set retirada_en=now() where paciente_id='e0000000-0000-0000-0000-000000000003'$$,'para retirarla pide motivo');
select public.t_falla($$delete from public.salud_alergias where paciente_id='e0000000-0000-0000-0000-000000000003'$$,'una alergia no se borra');
update public.salud_alergias set retirada_en=now(), motivo_retiro='Era otra persona' where paciente_id='e0000000-0000-0000-0000-000000000003';
insert into public.salud_notas(cuenta_id,paciente_id,area,tipo,cuerpo) values
 ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000003','medicina','receta','{"medicamentos":[{"clave":"amox","nombre":"Amoxicilina 500 mg"}]}');
select public.t_igual((select count(*) from public.salud_notas where tipo='receta'),2,'retirada la alergia (con motivo), la receta ya se guarda');
-- Más familias y nombres comerciales; y lo que no alcanza a reconocer
insert into public.salud_alergias(cuenta_id,paciente_id,tipo,clave,nombre) values
 ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000003','medicamento','cefalosporina','Cefalosporinas'),
 ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000003','medicamento','aines','Antiinflamatorios (AINE)'),
 ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000003','medicamento','clindamicina','Clindamicina');
select public.t_falla($$insert into public.salud_notas(cuenta_id,paciente_id,area,tipo,cuerpo) values ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000003','medicina','receta','{"medicamentos":[{"clave":"","nombre":"Ceftriaxona 1 g inyectable"}]}')$$,'una cefalosporina choca con la alergia a cefalosporinas');
select public.t_falla($$insert into public.salud_notas(cuenta_id,paciente_id,area,tipo,cuerpo) values ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000003','medicina','receta','{"medicamentos":[{"clave":"","nombre":"Flanax 550"}]}')$$,'un nombre comercial conocido (Flanax) choca con AINE');
select public.t_falla($$insert into public.salud_notas(cuenta_id,paciente_id,area,tipo,cuerpo) values ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000003','medicina','receta','{"medicamentos":[{"clave":"","nombre":"Clindamicina 300 mg"}]}')$$,'una alergia fuera de las familias choca si el nombre la lleva');
insert into public.salud_notas(cuenta_id,paciente_id,area,tipo,cuerpo) values ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000003','medicina','receta','{"medicamentos":[{"clave":"","nombre":"Dalacin C 300 mg"}]}');
select public.t_igual((select count(*) from public.salud_notas where cuerpo->'medicamentos'->0->>'nombre'='Dalacin C 300 mg'),1,'LÍMITE conocido: un nombre comercial que no está en la lista (Dalacin C) no se reconoce');
reset role;
select public.t_igual((select count(*) from unnest(public.salud_grupos_de('','Amoxicilina con ácido clavulánico')) g where g='penicilina'),1,'reconoce la familia con acentos');
set role authenticated;
select public.t_igual((select count(*) from public.salud_alergias where retirada_en is not null and retirada_por='a0000000-0000-0000-0000-000000000012'),1,'queda quién la retiró');
select public.t_igual((select count(*) from public.salud_accesos where area='medicina' and accion='escribir'),3,'cada receta guardada queda en la bitácora con su área');

-- Archivos: la ruta lleva consultorio, paciente, área y su id
insert into public.salud_archivos(id,cuenta_id,paciente_id,area,ruta,nombre,tipo,bytes) values
 ('f0000000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000003','medicina',
  'b0000000-0000-0000-0000-000000000001/e0000000-0000-0000-0000-000000000003/medicina/f0000000-0000-0000-0000-000000000001','estudios.pdf','application/pdf',2048);
select public.t_falla($$insert into public.salud_archivos(cuenta_id,paciente_id,area,ruta,nombre,tipo,bytes) values ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000003','medicina','otra/ruta','x.pdf','application/pdf',10)$$,'la ruta del archivo no se inventa');
select public.t_falla($$insert into public.salud_archivos(id,cuenta_id,paciente_id,area,ruta,nombre,tipo,bytes) values ('f0000000-0000-0000-0000-000000000002','b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000003','medicina','b0000000-0000-0000-0000-000000000001/e0000000-0000-0000-0000-000000000003/medicina/f0000000-0000-0000-0000-000000000002','x.exe','application/x-msdownload',10)$$,'sólo PDF e imágenes');
select public.t_falla($$delete from public.salud_archivos$$,'un archivo no se borra');
select set_config('test.uid','a0000000-0000-0000-0000-00000000000c',false);
select public.t_igual((select count(*) from public.salud_archivos),0,'la nutrióloga no ve archivos de medicina');
select public.t_igual((select count(*) from public.salud_alergias),4,'la nutrióloga sí ve las alergias de los pacientes');

-- ===== Otro consultorio =====
select set_config('test.uid','a0000000-0000-0000-0000-000000000010',false);
select public.t_igual((select count(*) from public.salud_notas),0,'otro consultorio no ve notas');
select public.t_igual((select count(*) from public.salud_alergias),0,'otro consultorio no ve alergias');
select public.t_igual((select count(*) from public.salud_archivos),0,'otro consultorio no ve archivos');
select public.t_igual((select count(*) from public.salud_accesos),0,'otro consultorio no ve la bitácora');
select public.t_falla($$select public.salud_expediente_area('e0000000-0000-0000-0000-000000000001','nutricion')$$,'otro consultorio no abre expedientes');

-- ===== Nada se borra, ni el negocio completo =====
reset role;
-- Si se borra la cita, la nota se queda (sólo pierde la liga)
select set_config('test.uid','a0000000-0000-0000-0000-000000000012',false);
insert into public.salud_servicios(id,cuenta_id,nombre,minutos,area) values ('d0000000-0000-0000-0000-0000000000b1','b0000000-0000-0000-0000-000000000001','Consulta médica',30,'medicina');
insert into public.salud_citas(id,cuenta_id,paciente_id,profesional_id,servicio_id,inicia,termina) values ('d0000000-0000-0000-0000-0000000000a1','b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000003','c0000000-0000-0000-0000-000000000006','d0000000-0000-0000-0000-0000000000b1',now()+interval '3 day',now()+interval '3 day 30 min');
insert into public.salud_notas(cuenta_id,paciente_id,area,tipo,cuerpo,cita_id) values ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000003','medicina','consulta','{"motivo":"tos"}','d0000000-0000-0000-0000-0000000000a1');
delete from public.salud_citas where id='d0000000-0000-0000-0000-0000000000a1';
select public.t_igual((select count(*) from public.salud_notas where cuerpo->>'motivo'='tos' and cita_id is null),1,'al borrar la cita, la nota se conserva');
select public.t_falla($$delete from public.cuentas where id='b0000000-0000-0000-0000-000000000001'$$,'borrar el negocio no borra su expediente');
select public.t_igual((select count(*) from public.salud_notas where cuenta_id='b0000000-0000-0000-0000-000000000001'),8,'las 8 notas del consultorio siguen ahí');
select 'TODAS LAS PRUEBAS DE LA ETAPA 2 PASARON' as resultado;
