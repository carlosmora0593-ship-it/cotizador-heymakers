-- Pruebas de sql/96 (Health & Fitness, etapa 1). Correr en un Postgres local, no en Supabase:
--   tests/health-sql.sh
\set QUIET on
\set ON_ERROR_STOP 1
reset role;
-- Personas: dueña (A), recepción (R), nutrióloga (N), dentista (D), psicólogo (P), coach (C),
-- alguien de otro consultorio (X) y alguien sin negocio (Z).
insert into auth.users(id,email) values
 ('a0000000-0000-0000-0000-00000000000a','a@x'),('a0000000-0000-0000-0000-00000000000b','r@x'),
 ('a0000000-0000-0000-0000-00000000000c','n@x'),('a0000000-0000-0000-0000-00000000000d','d@x'),
 ('a0000000-0000-0000-0000-00000000000e','p@x'),('a0000000-0000-0000-0000-00000000000f','c@x'),
 ('a0000000-0000-0000-0000-000000000010','x@x'),('a0000000-0000-0000-0000-000000000011','z@x');
insert into public.perfiles(id,nombre) values ('a0000000-0000-0000-0000-00000000000a','Ana'),('a0000000-0000-0000-0000-00000000000c','Nora');
insert into public.cuentas(id,nombre,producto) values
 ('b0000000-0000-0000-0000-000000000001','Centro Raíz','salud'),
 ('b0000000-0000-0000-0000-000000000002','Otro consultorio','salud'),
 ('b0000000-0000-0000-0000-000000000003','Una imprenta','taller');
insert into public.membresias values
 ('a0000000-0000-0000-0000-00000000000a','b0000000-0000-0000-0000-000000000001','admin'),
 ('a0000000-0000-0000-0000-00000000000b','b0000000-0000-0000-0000-000000000001','ventas'),
 ('a0000000-0000-0000-0000-00000000000c','b0000000-0000-0000-0000-000000000001','ventas'),
 ('a0000000-0000-0000-0000-00000000000d','b0000000-0000-0000-0000-000000000001','ventas'),
 ('a0000000-0000-0000-0000-00000000000e','b0000000-0000-0000-0000-000000000001','ventas'),
 ('a0000000-0000-0000-0000-00000000000f','b0000000-0000-0000-0000-000000000001','ventas'),
 ('a0000000-0000-0000-0000-000000000010','b0000000-0000-0000-0000-000000000002','admin'),
 ('a0000000-0000-0000-0000-00000000000a','b0000000-0000-0000-0000-000000000003','admin');

set role authenticated;
-- ===== Dueña configura =====
select set_config('test.uid','a0000000-0000-0000-0000-00000000000a',false);
insert into public.salud_negocio(cuenta_id,modo,areas) values ('b0000000-0000-0000-0000-000000000001','ambos',array['nutricion','odontologia','psicologia']);
select public.t_falla($$insert into public.salud_negocio(cuenta_id) values ('b0000000-0000-0000-0000-000000000003')$$,'no hay ajustes de salud en una imprenta');
select public.t_falla($$update public.salud_negocio set areas=array['astrologia'] where cuenta_id='b0000000-0000-0000-0000-000000000001'$$,'no acepta un área que no existe');
insert into public.salud_profesionales(id,cuenta_id,nombre,area,cargo,usuario_id,da_clases) values
 ('c0000000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000001','Lic. Nora','nutricion','profesional','a0000000-0000-0000-0000-00000000000c',false),
 ('c0000000-0000-0000-0000-000000000002','b0000000-0000-0000-0000-000000000001','Dra. Dalia','odontologia','profesional','a0000000-0000-0000-0000-00000000000d',false),
 ('c0000000-0000-0000-0000-000000000003','b0000000-0000-0000-0000-000000000001','Psic. Pablo','psicologia','profesional','a0000000-0000-0000-0000-00000000000e',false),
 ('c0000000-0000-0000-0000-000000000004','b0000000-0000-0000-0000-000000000001','Coach Caro','','coach','a0000000-0000-0000-0000-00000000000f',true),
 ('c0000000-0000-0000-0000-000000000005','b0000000-0000-0000-0000-000000000001','Rita','','recepcion','a0000000-0000-0000-0000-00000000000b',false);
select public.t_falla($$insert into public.salud_profesionales(cuenta_id,nombre,area,cargo) values ('b0000000-0000-0000-0000-000000000001','Sin área','','profesional')$$,'un profesional necesita área');
select public.t_falla($$insert into public.salud_profesionales(cuenta_id,nombre,area,cargo,usuario_id) values ('b0000000-0000-0000-0000-000000000001','Intruso','nutricion','profesional','a0000000-0000-0000-0000-000000000010')$$,'no se liga a alguien de otro negocio');
select public.t_falla($$insert into public.salud_profesionales(cuenta_id,nombre,area,cargo,usuario_id) values ('b0000000-0000-0000-0000-000000000001','Dos veces','nutricion','profesional','a0000000-0000-0000-0000-00000000000c')$$,'una persona aparece una vez');
insert into public.salud_servicios(id,cuenta_id,nombre,minutos,precio,area) values
 ('d0000000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000001','Primera consulta',60,650,'nutricion'),
 ('d0000000-0000-0000-0000-000000000002','b0000000-0000-0000-0000-000000000001','Limpieza',40,600,'odontologia'),
 ('d0000000-0000-0000-0000-000000000003','b0000000-0000-0000-0000-000000000001','Sesión',50,700,'psicologia');
insert into public.salud_pacientes(id,cuenta_id,nombre) values
 ('e0000000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000001','Fernanda Torres'),
 ('e0000000-0000-0000-0000-000000000002','b0000000-0000-0000-0000-000000000001','Andrea Molina');
insert into public.salud_paciente_areas(cuenta_id,paciente_id,area) values
 ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001','nutricion'),
 ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000002','psicologia');
select public.t_falla($$insert into public.salud_paciente_areas(cuenta_id,paciente_id,area) values ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001','podologia')$$,'el paciente sólo entra a áreas que da el consultorio');

-- Citas por área
insert into public.salud_citas(cuenta_id,paciente_id,profesional_id,servicio_id,inicia,termina) values
 ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000001',now()+interval '1 day',now()+interval '1 day 1 hour');
select public.t_falla($$insert into public.salud_citas(cuenta_id,paciente_id,profesional_id,servicio_id,inicia,termina) values ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000002',now()+interval '2 day',now()+interval '2 day 40 minutes')$$,'la nutrióloga no agenda limpiezas dentales');
select public.t_falla($$insert into public.salud_citas(cuenta_id,paciente_id,profesional_id,servicio_id,inicia,termina) values ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000005','d0000000-0000-0000-0000-000000000001',now()+interval '3 day',now()+interval '3 day 1 hour')$$,'recepción no da consultas');
insert into public.salud_citas(cuenta_id,paciente_id,profesional_id,servicio_id,inicia,termina) values
 ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000002','c0000000-0000-0000-0000-000000000003','d0000000-0000-0000-0000-000000000003',now()+interval '1 day',now()+interval '1 day 50 minutes');

-- salud_yo
select public.t_igual((select (public.salud_yo('b0000000-0000-0000-0000-000000000001')->>'ve_expediente')::boolean::int),1,'la dueña ve expedientes');
select public.t_falla($$select public.salud_yo('b0000000-0000-0000-0000-000000000003')$$,'salud_yo no abre una imprenta');
select public.t_igual((select count(*) from public.salud_miembros('b0000000-0000-0000-0000-000000000001')),6,'la dueña ve a las 6 personas del negocio');

-- ===== Recepción =====
select set_config('test.uid','a0000000-0000-0000-0000-00000000000b',false);
select public.t_igual((select count(*) from public.salud_citas),2,'recepción ve la agenda');
select public.t_igual((select count(*) from public.salud_pacientes),2,'recepción ve a los pacientes');
select public.t_igual((select (public.salud_yo('b0000000-0000-0000-0000-000000000001')->>'ve_expediente')::boolean::int),0,'recepción no ve expedientes');
select public.t_falla($$select public.salud_miembros('b0000000-0000-0000-0000-000000000001')$$,'recepción no ve la lista de personas');
update public.salud_negocio set modo='clases' where cuenta_id='b0000000-0000-0000-0000-000000000001';
select public.t_igual((select count(*) from public.salud_negocio where modo='ambos'),1,'los ajustes siguen igual');
select public.t_falla($$insert into public.salud_profesionales(cuenta_id,nombre,area) values ('b0000000-0000-0000-0000-000000000001','Nuevo','nutricion')$$,'recepción no da de alta al equipo');

-- ===== Coach =====
select set_config('test.uid','a0000000-0000-0000-0000-00000000000f',false);
select public.t_igual((select count(*) from public.salud_citas),2,'el coach ve la agenda');
select public.t_igual((select (public.salud_yo('b0000000-0000-0000-0000-000000000001')->>'ve_expediente')::boolean::int),0,'el coach no ve expedientes');

-- ===== Nutrióloga =====
select set_config('test.uid','a0000000-0000-0000-0000-00000000000c',false);
select public.t_igual((select (public.salud_yo('b0000000-0000-0000-0000-000000000001')->>'ve_expediente')::boolean::int),1,'la nutrióloga ve expedientes');
select public.t_igual((select count(*) from jsonb_array_elements_text(public.salud_yo('b0000000-0000-0000-0000-000000000001')->'mis_areas') a where a='nutricion'),1,'su área es nutrición');

-- PIN
select public.t_igual((select (public.salud_pin_cambia('b0000000-0000-0000-0000-000000000001',null,'1234')->>'ok')::boolean::int),0,'rechaza 1234');
select public.t_igual((select (public.salud_pin_cambia('b0000000-0000-0000-0000-000000000001',null,'7777')->>'ok')::boolean::int),0,'rechaza 7777');
select public.t_igual((select (public.salud_pin_cambia('b0000000-0000-0000-0000-000000000001',null,'12')->>'ok')::boolean::int),0,'rechaza un PIN corto');
select public.t_igual((select (public.salud_pin_cambia('b0000000-0000-0000-0000-000000000001',null,'4831')->>'ok')::boolean::int),1,'pone su PIN');
select public.t_igual((select (public.salud_pin_verifica('b0000000-0000-0000-0000-000000000001','4831')->>'ok')::boolean::int),1,'desbloquea con su PIN');
select public.t_igual((select (public.salud_pin_cambia('b0000000-0000-0000-0000-000000000001','0000','5920')->>'ok')::boolean::int),0,'para cambiarlo pide el actual');
select public.t_falla($$select * from public.salud_pines$$,'nadie lee la tabla de PIN');
select public.t_falla($$select * from public.salud_pin_intentos$$,'nadie lee los intentos');
select public.t_falla($$select public.salud_pin_hash('a','b')$$,'nadie llama la función que cifra');
do $$ begin for i in 1..4 loop perform public.salud_pin_verifica('b0000000-0000-0000-0000-000000000001','0000'); end loop; end $$;
select public.t_igual((select (public.salud_pin_verifica('b0000000-0000-0000-0000-000000000001','4831')->>'espera')::boolean::int),1,'después de 5 fallos espera, aunque ponga el bueno');
select public.t_falla($$select public.salud_pin_quita('b0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-00000000000c')$$,'sólo el dueño quita un PIN');

-- ===== Dueña quita el PIN olvidado =====
select set_config('test.uid','a0000000-0000-0000-0000-00000000000a',false);
select public.t_igual((select public.salud_pin_quita('b0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-00000000000c')::int),1,'la dueña quita el PIN');
select set_config('test.uid','a0000000-0000-0000-0000-00000000000c',false);
select public.t_igual((select (public.salud_pin_verifica('b0000000-0000-0000-0000-000000000001','4831')->>'sin_pin')::boolean::int),1,'sin PIN pide uno nuevo');
select public.t_igual((select (public.salud_pin_cambia('b0000000-0000-0000-0000-000000000001',null,'5920')->>'ok')::boolean::int),1,'pone uno nuevo sin el anterior');

-- Expediente: un paciente con notas no se borra
update public.salud_pacientes set consentimiento_en=now(), consentimiento_medio='papel' where id='e0000000-0000-0000-0000-000000000001';
insert into public.salud_notas(cuenta_id,paciente_id,tipo,cuerpo) values
 ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001','nota','{"texto":"Primera consulta"}');
select set_config('test.uid','a0000000-0000-0000-0000-00000000000a',false);
select public.t_falla($$delete from public.salud_pacientes where id='e0000000-0000-0000-0000-000000000001'$$,'un paciente con expediente no se borra');
update public.salud_pacientes set archivado_en=now() where id='e0000000-0000-0000-0000-000000000001';
select public.t_igual((select count(*) from public.salud_notas),1,'su expediente sigue ahí');

-- ===== Otro consultorio =====
select set_config('test.uid','a0000000-0000-0000-0000-000000000010',false);
select public.t_igual((select count(*) from public.salud_citas),0,'otro consultorio no ve las citas');
select public.t_igual((select count(*) from public.salud_pacientes),0,'otro consultorio no ve pacientes');
select public.t_igual((select count(*) from public.salud_paciente_areas),0,'otro consultorio no ve áreas de pacientes');
select public.t_igual((select count(*) from public.salud_profesionales),0,'otro consultorio no ve al equipo');
select public.t_igual((select count(*) from public.salud_negocio),0,'otro consultorio no ve los ajustes');
select public.t_igual((select count(*) from public.salud_notas),0,'otro consultorio no ve notas');
select public.t_falla($$select public.salud_yo('b0000000-0000-0000-0000-000000000001')$$,'otro consultorio no abre salud_yo ajeno');
select public.t_falla($$select public.salud_pin_verifica('b0000000-0000-0000-0000-000000000001','5920')$$,'otro consultorio no prueba PIN ajenos');
select public.t_falla($$insert into public.salud_pacientes(cuenta_id,nombre) values ('b0000000-0000-0000-0000-000000000001','Colado')$$,'otro consultorio no mete pacientes');

-- ===== Sin negocio =====
select set_config('test.uid','a0000000-0000-0000-0000-000000000011',false);
select public.t_igual((select count(*) from public.salud_pacientes),0,'alguien sin negocio no ve nada');
reset role;
select 'TODAS LAS PRUEBAS DE LA ETAPA 1 PASARON' as resultado;
