-- Pruebas de sql/73. Correr en un Postgres local, no en Supabase:
--   psql -v ON_ERROR_STOP=1 -f tests/salud-sql-stub.sql -f sql/73-nuvoor-salud.sql -f sql/73-nuvoor-salud.sql -f tests/salud-sql.sql
\set QUIET on
\set ON_ERROR_STOP 1
insert into auth.users(id,email) values
 ('00000000-0000-0000-0000-00000000000a','dueno@x'),('00000000-0000-0000-0000-00000000000b','recepcion@x'),
 ('00000000-0000-0000-0000-00000000000c','nutriologa@x'),('00000000-0000-0000-0000-00000000000d','extrano@x');
insert into public.cuentas(id,nombre,producto) values ('10000000-0000-0000-0000-000000000001','Imprenta','taller'),
                                                      ('10000000-0000-0000-0000-000000000002','Nutrición Raíz','salud');
insert into public.membresias values
 ('00000000-0000-0000-0000-00000000000a','10000000-0000-0000-0000-000000000001','admin'),
 ('00000000-0000-0000-0000-00000000000a','10000000-0000-0000-0000-000000000002','admin'),
 ('00000000-0000-0000-0000-00000000000b','10000000-0000-0000-0000-000000000002','ventas'),
 ('00000000-0000-0000-0000-00000000000c','10000000-0000-0000-0000-000000000002','ventas');

create function public.t_falla(q text, que text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then raise notice 'ok, falla como debe · %: %', que, sqlerrm; return; end;
  raise exception 'DEBIA FALLAR: %', que;
end $$;
grant execute on function public.t_falla(text,text) to authenticated;
create function public.t_igual(a bigint, b bigint, que text) returns void language plpgsql as $$
begin if a is distinct from b then raise exception 'ESPERABA % Y SALIÓ % · %', b, a, que; end if; raise notice 'ok · %', que; end $$;
grant execute on function public.t_igual(bigint,bigint,text) to authenticated;

set role authenticated;
-- ===== Dueño =====
select set_config('test.uid','00000000-0000-0000-0000-00000000000a',false);
select public.crear_negocio('Otro consultorio','salud') as nuevo \gset
select public.t_igual((select count(*) from public.cuentas c where c.id = :'nuevo' and c.producto='salud'),1,'crear_negocio acepta salud');
select public.t_falla($$select public.crear_negocio('x','farmacia')$$,'crear_negocio rechaza otro producto');
insert into public.salud_profesionales(id,cuenta_id,nombre,especialidad,usuario_id) values
 ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','Lic. Ana Ruiz','Nutrición','00000000-0000-0000-0000-00000000000c'),
 ('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002','Lic. Diego Paz','Deportiva',null);
insert into public.salud_servicios(id,cuenta_id,nombre,minutos,precio) values
 ('30000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','Seguimiento',40,450);
-- Lunes de 9 a 14.
insert into public.salud_horarios(cuenta_id,profesional_id,dia,desde,hasta) values
 ('10000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000001',1,'09:00','14:00');
select public.t_falla($$insert into public.salud_servicios(cuenta_id,nombre,minutos) values ('10000000-0000-0000-0000-000000000001','Corte',30)$$,'no hay servicios de salud en una Imprenta');
select public.t_falla($$insert into public.salud_pacientes(cuenta_id,nombre) values ('10000000-0000-0000-0000-000000000001','Pac')$$,'no hay pacientes en una Imprenta');
insert into public.salud_pacientes(id,cuenta_id,nombre,telefono) values
 ('40000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','Jorge Medina','4430000000'),
 ('40000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002','Sofía Rangel','');

-- Próximo lunes a las 10:00 de CDMX.
create temp table dia as select (current_date + ((8 - extract(isodow from current_date)::int) % 7 + 7))::date d;
grant select on dia to authenticated;
insert into public.salud_citas(id,cuenta_id,paciente_id,profesional_id,servicio_id,inicia,termina,precio)
 select '50000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','40000000-0000-0000-0000-000000000001',
        '20000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001',
        (d + time '10:00') at time zone 'America/Mexico_City', (d + time '10:40') at time zone 'America/Mexico_City', 450 from dia;
select public.t_falla($$insert into public.salud_citas(cuenta_id,paciente_id,profesional_id,servicio_id,inicia,termina)
 select '10000000-0000-0000-0000-000000000002','40000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001',
 (d + time '10:20') at time zone 'America/Mexico_City',(d + time '11:00') at time zone 'America/Mexico_City' from dia$$,'dos citas no se enciman');
-- Otro profesional a la misma hora sí.
insert into public.salud_citas(cuenta_id,paciente_id,profesional_id,servicio_id,inicia,termina)
 select '10000000-0000-0000-0000-000000000002','40000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000001',
 (d + time '10:20') at time zone 'America/Mexico_City',(d + time '11:00') at time zone 'America/Mexico_City' from dia;
-- 9:00 a 14:00 en pasos de 20 con citas de 40: 9:00 … 13:20 son 14 horarios; la cita de 10:00 a 10:40 quita 9:40, 10:00 y 10:20.
select public.t_igual((select count(*) from dia, public.salud_horarios_libres('10000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001',d)),11,'horarios libres sin los que chocan');
select public.t_igual((select count(*) from dia, public.salud_horarios_libres('10000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001',d+1)),0,'el martes no trabaja');
-- Cancelada libera el horario.
update public.salud_citas set estado='cancelada' where id='50000000-0000-0000-0000-000000000001';
select public.t_igual((select count(*) from dia, public.salud_horarios_libres('10000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001',d)),14,'cancelar libera el horario');
update public.salud_citas set estado='agendada' where id='50000000-0000-0000-0000-000000000001';
select public.t_falla($$update public.salud_citas set paciente_id='40000000-0000-0000-0000-000000000002' where id='50000000-0000-0000-0000-000000000001'$$,'el paciente de la cita no se cambia');

insert into public.salud_notas(id,cuenta_id,paciente_id,tipo,cuerpo,autor_nombre) values
 ('60000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','40000000-0000-0000-0000-000000000001','medicion','{"peso":92.4,"grasa":31.2,"cintura":104,"talla":1.75}','Dueño');
select public.t_igual((select jsonb_array_length(public.salud_expediente('40000000-0000-0000-0000-000000000001')->'notas'))::bigint,1,'el dueño abre el expediente');

-- ===== Recepción (ventas, no es profesional) =====
select set_config('test.uid','00000000-0000-0000-0000-00000000000b',false);
select public.t_igual((select count(*) from public.salud_citas),2,'recepción ve la agenda');
select public.t_igual((select count(*) from public.salud_pacientes),2,'recepción ve los pacientes');
select public.t_igual((select count(*) from public.salud_notas),0,'recepción NO ve el expediente');
select public.t_falla($$select public.salud_expediente('40000000-0000-0000-0000-000000000001')$$,'recepción no abre el expediente');
select public.t_falla($$insert into public.salud_notas(cuenta_id,paciente_id,tipo,cuerpo) values ('10000000-0000-0000-0000-000000000002','40000000-0000-0000-0000-000000000001','nota','{"texto":"x"}')$$,'recepción no escribe en el expediente');
select public.t_falla($$insert into public.salud_servicios(cuenta_id,nombre,minutos) values ('10000000-0000-0000-0000-000000000002','Gratis',30)$$,'recepción no cambia el catálogo');
delete from public.salud_pacientes where id='40000000-0000-0000-0000-000000000002';
select public.t_igual((select count(*) from public.salud_pacientes),2,'recepción no borra pacientes');

-- ===== Nutrióloga (profesional con usuario) =====
select set_config('test.uid','00000000-0000-0000-0000-00000000000c',false);
select public.t_igual((select jsonb_array_length(public.salud_expediente('40000000-0000-0000-0000-000000000001')->'notas'))::bigint,1,'la profesional abre el expediente');
insert into public.salud_notas(id,cuenta_id,paciente_id,tipo,cuerpo,autor_nombre) values
 ('60000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002','40000000-0000-0000-0000-000000000001','nota','{"texto":"Duerme mejor."}','Lic. Ana Ruiz');
select public.t_igual((select count(*) from public.salud_notas where autor='00000000-0000-0000-0000-00000000000c'),1,'la nota queda firmada por quien la escribió');
select public.t_falla($$update public.salud_notas set cuerpo='{"texto":"otro"}' where id='60000000-0000-0000-0000-000000000002'$$,'una nota no se edita');
select public.t_falla($$delete from public.salud_notas where id='60000000-0000-0000-0000-000000000002'$$,'una nota no se borra');
select public.t_falla($$insert into public.salud_notas(cuenta_id,paciente_id,tipo,cuerpo,corrige_a) values ('10000000-0000-0000-0000-000000000002','40000000-0000-0000-0000-000000000002','correccion','{"texto":"x"}','60000000-0000-0000-0000-000000000002')$$,'la corrección es del mismo paciente');
insert into public.salud_notas(cuenta_id,paciente_id,tipo,cuerpo,corrige_a) values
 ('10000000-0000-0000-0000-000000000002','40000000-0000-0000-0000-000000000001','correccion','{"texto":"Duerme mejor desde noviembre."}','60000000-0000-0000-0000-000000000002');
select public.t_igual((select count(*) from public.salud_accesos where paciente_id='40000000-0000-0000-0000-000000000001'),5,'bitácora: 2 abrir y 3 escribir');

-- ===== Alguien de fuera =====
select set_config('test.uid','00000000-0000-0000-0000-00000000000d',false);
select public.t_igual((select count(*) from public.salud_pacientes)+(select count(*) from public.salud_citas)+(select count(*) from public.salud_notas),0,'alguien de fuera no ve nada');
select public.t_falla($$select public.salud_expediente('40000000-0000-0000-0000-000000000001')$$,'alguien de fuera no abre el expediente');
select public.t_falla($$select * from public.salud_horarios_libres('10000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001',current_date)$$,'alguien de fuera no consulta horarios');
reset role;
\echo TODAS LAS PRUEBAS PASARON
