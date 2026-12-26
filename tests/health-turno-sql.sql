-- Pruebas de sql/98 (checar turno desde la pantalla de bloqueo). Corre después de
-- health-base-sql.sql y health-expediente-sql.sql: tests/health-sql.sh
\set QUIET on
\set ON_ERROR_STOP 1
reset role;
update public.cuentas set estado = 'activa';
-- La nutrióloga (c) ya tiene PIN 5920 desde las pruebas de la etapa 1; si no, se lo ponemos.
set role authenticated;
select set_config('test.uid','a0000000-0000-0000-0000-00000000000c',false);
do $$ begin if not (select (public.salud_yo('b0000000-0000-0000-0000-000000000001')->>'con_pin')::boolean) then
  perform public.salud_pin_cambia('b0000000-0000-0000-0000-000000000001', null, '5920'); end if; end $$;
select public.t_igual((select (public.salud_turno('b0000000-0000-0000-0000-000000000001')->>'requiere')::boolean::int),1,'sin checar, la pantalla le pide checar entrada');
select public.t_igual((select case when public.salud_checar('b0000000-0000-0000-0000-000000000001','0000')->>'codigo'='pin' then 1 else 0 end),1,'con PIN equivocado no checa');
reset role;
select public.t_igual((select count(*) from public.rest_personal_checadas),0,'el intento fallido no deja checada');
set role authenticated;
select public.t_igual((select case when public.salud_checar('b0000000-0000-0000-0000-000000000001','5920')->>'accion'='entrada' then 1 else 0 end),1,'con su PIN checa entrada');
select public.t_igual((select case when public.salud_checar('b0000000-0000-0000-0000-000000000001','5920')->>'codigo'='reciente' then 1 else 0 end),1,'no duplica si toca dos veces seguidas');
reset role;
select public.t_falla($$update public.rest_personal_checadas set instante = instante - interval '3 hours'$$,'la hora de una checada no se cambia');
select public.t_falla($$delete from public.rest_personal_checadas$$,'una checada no se borra');
-- Para seguir, simulamos que la entrada fue hace 3 horas (lo hace la prueba, no la app).
alter table public.rest_personal_checadas disable trigger nuvoor_checadas_guarda_64;
update public.rest_personal_checadas set instante = clock_timestamp() - interval '3 hours';
alter table public.rest_personal_checadas enable trigger nuvoor_checadas_guarda_64;
set role authenticated;
select set_config('test.uid','a0000000-0000-0000-0000-00000000000c',false);
select public.t_igual((select (public.salud_turno('b0000000-0000-0000-0000-000000000001')->>'dentro')::boolean::int),1,'después de checar está en turno');
select public.t_igual((select (public.salud_turno('b0000000-0000-0000-0000-000000000001')->>'minutos_hoy')::int / 60),3,'lleva 3 horas');
select public.t_igual((select case when public.salud_checar('b0000000-0000-0000-0000-000000000001','5920')->>'codigo'='elegir' then 1 else 0 end),1,'adentro pregunta si sale a comer o termina');
select public.t_igual((select case when public.salud_checar('b0000000-0000-0000-0000-000000000001','5920','salida')->>'accion'='salida' then 1 else 0 end),1,'termina su jornada');
reset role;
select public.t_igual((select count(*) from public.rest_personal_checadas where origen='pantalla-bloqueo' and persona='a0000000-0000-0000-0000-00000000000c'),2,'quedan en el mismo checador de Personal');
set role authenticated;
-- Recepción también checa; el dueño ve a todos; los demás no
select set_config('test.uid','a0000000-0000-0000-0000-00000000000b',false);
select public.t_falla($$select public.salud_turnos_hoy('b0000000-0000-0000-0000-000000000001')$$,'recepción no ve el turno de los demás');
select set_config('test.uid','a0000000-0000-0000-0000-00000000000a',false);
select public.t_igual((select count(*) from jsonb_array_elements(public.salud_turnos_hoy('b0000000-0000-0000-0000-000000000001')) x where (x->>'entrada_hoy') is not null),1,'el dueño ve quién checó hoy');
-- Otro consultorio
select set_config('test.uid','a0000000-0000-0000-0000-000000000010',false);
select public.t_falla($$select public.salud_checar('b0000000-0000-0000-0000-000000000001','5920')$$,'alguien de otro consultorio no checa aquí');
select public.t_falla($$select public.salud_turno('b0000000-0000-0000-0000-000000000001')$$,'ni ve el turno');
select public.t_falla($$select * from public.rest_personal_checadas$$,'las checadas no se leen directo');
reset role;
select 'TODAS LAS PRUEBAS DEL TURNO PASARON' as resultado;
