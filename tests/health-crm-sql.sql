-- Pruebas de sql/102 (la IA de Nuvoor CRM agenda en Health). Después de las de cobros: tests/health-sql.sh
\set QUIET on
\set ON_ERROR_STOP 1
reset role;
-- Dos Nuvoor CRM: uno de Ana (dueña del consultorio) y otro de alguien más.
insert into public.nexus_negocios(id,nombre) values ('f2010000-0000-0000-0000-000000000001','CRM de Ana'),('f2010000-0000-0000-0000-000000000002','CRM ajeno');
insert into public.nexus_miembros values ('f2010000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-00000000000a','dueno'),
 ('f2010000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-00000000000b','equipo'),
 ('f2010000-0000-0000-0000-000000000002','a0000000-0000-0000-0000-000000000010','dueno');
update public.salud_servicios set en_linea = true where id='d0000000-0000-0000-0000-000000000001';
insert into public.salud_horarios(cuenta_id,profesional_id,dia,desde,hasta)
 select 'b0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001',d,'09:00','19:00' from generate_series(0,6) d;
select ((public.salud_hoy()+2)::text || ' 10:00:00-06')::timestamptz as a_las_10 \gset
select public.salud_hoy()+2 as dia2 \gset

-- ===== Sin liga, la IA no ve nada =====
set role service_role; select set_config('test.uid','',false) \g /dev/null
select public.t_igual((select (public.salud_crm_servicios('f2010000-0000-0000-0000-000000000001')->>'ligado')::boolean::int),0,'sin liga no hay servicios');
select public.t_falla(format($f$select * from public.salud_crm_libres('f2010000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000001','%s')$f$, :'dia2'),'sin liga no hay horarios');
select public.t_igual((select (public.salud_crm_agenda('f2010000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001',:'a_las_10','Laura Gil','4431234567')->>'motivo')='sin_liga')::int,1,'sin liga no agenda');

-- ===== Ligar =====
set role authenticated;
select set_config('test.uid','a0000000-0000-0000-0000-00000000000b',false); -- recepción
select public.t_falla($$select public.salud_crm_liga('b0000000-0000-0000-0000-000000000001','f2010000-0000-0000-0000-000000000001',true)$$,'recepción no liga');
select public.t_falla($$select * from public.salud_crm_servicios('f2010000-0000-0000-0000-000000000001')$$,'desde la app nadie llama a lo de la IA');
select public.t_falla($$insert into public.salud_citas(cuenta_id,paciente_id,profesional_id,servicio_id,inicia,termina,agendada_por) values ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000001',now()+interval '20 days',now()+interval '20 days 1 hour','ia')$$,'nadie se hace pasar por la IA');
select set_config('test.uid','a0000000-0000-0000-0000-00000000000a',false); -- Ana
select public.t_falla($$select public.salud_crm_liga('b0000000-0000-0000-0000-000000000001','f2010000-0000-0000-0000-000000000002',true)$$,'no se liga un CRM del que no eres dueño');
select public.t_igual((select count(*) from public.salud_crm_mis_negocios()),1,'Ana ve su Nuvoor CRM para ligar');
select public.salud_crm_liga('b0000000-0000-0000-0000-000000000001','f2010000-0000-0000-0000-000000000001',false);
select public.t_igual((select count(*) from public.salud_crm_ligas where not encendida),1,'ligada y apagada de inicio');
reset role; set role service_role; select set_config('test.uid','',false) \g /dev/null
select public.t_igual((select (public.salud_crm_servicios('f2010000-0000-0000-0000-000000000001')->>'ligado')::boolean::int),0,'apagada, la IA no ve nada');
reset role; set role authenticated;
select set_config('test.uid','a0000000-0000-0000-0000-00000000000a',false);
select public.salud_crm_liga('b0000000-0000-0000-0000-000000000001','f2010000-0000-0000-0000-000000000001',true);

-- ===== La IA ve sólo lo necesario =====
reset role; set role service_role; select set_config('test.uid','',false) \g /dev/null
select public.t_igual((select jsonb_array_length(public.salud_crm_servicios('f2010000-0000-0000-0000-000000000001')->'servicios')),1,'sólo los servicios que se agendan en línea');
select public.t_igual((select count(*) from jsonb_object_keys(public.salud_crm_servicios('f2010000-0000-0000-0000-000000000001')->'servicios'->0) k where k not in ('id','nombre','minutos','precio','con')),0,'del servicio sólo nombre, duración, precio y con quién');
select public.t_igual((select (count(*) > 0)::int from public.salud_crm_libres('f2010000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000001',:'dia2')),1,'ve horarios libres');
select public.t_falla($$select * from public.salud_crm_libres('f2010000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000002',public.salud_hoy()+2)$$,'un servicio que no es en línea no se ofrece');
select public.t_falla($$select count(*) from public.salud_notas$$,'la IA no lee expedientes');
select public.t_falla($$select count(*) from public.salud_pacientes$$,'ni pacientes');
select public.t_falla($$select count(*) from public.salud_alergias$$,'ni alergias');

-- ===== Agenda =====
select (public.salud_crm_agenda('f2010000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001',:'a_las_10','Laura Gil','443 123 4567')) as r1 \gset
select public.t_igual(((:'r1')::jsonb->>'ok')::boolean::int,1,'la IA agenda en una hora libre');
select public.t_igual((select count(*) from jsonb_object_keys((:'r1')::jsonb) k where k not in ('ok','cita_id','inicia','termina','servicio','con','precio')),0,'la respuesta no trae nada del paciente');
select public.t_igual(((public.salud_crm_agenda('f2010000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001',:'a_las_10','Otra Persona','4439999999'))->>'motivo' in ('hora','ocupado'))::int,1,'dos citas a la misma hora no');
select public.t_igual((((public.salud_crm_agenda('f2010000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001',(:'a_las_10')::timestamptz + interval '12 hours','Laura Gil','4431234567'))->>'motivo')='hora')::int,1,'fuera de horario no');
select public.t_igual((((public.salud_crm_agenda('f2010000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001',(:'a_las_10')::timestamptz + interval '2 hours','L','12'))->>'motivo')='datos')::int,1,'sin nombre y teléfono no');
reset role;
select public.t_igual((select count(*) from public.salud_citas where agendada_por='ia' and origen='nexus' and nota=''),1,'queda que la agendó la IA, sin nota');
select public.t_igual((select count(*) from public.salud_pacientes where telefono='4431234567' and cuenta_id='b0000000-0000-0000-0000-000000000001'),1,'la persona nueva queda sólo con nombre y teléfono');
set role service_role; select set_config('test.uid','',false) \g /dev/null
select public.t_igual(((public.salud_crm_agenda('f2010000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001',(:'a_las_10')::timestamptz + interval '3 hours','Laura G.','+52 443 123 4567'))->>'ok')::boolean::int,1,'segunda cita');
reset role;
select public.t_igual((select count(*) from public.salud_pacientes where telefono like '%4431234567'),1,'con el mismo teléfono no se duplica la persona');
set role authenticated;
select set_config('test.uid','a0000000-0000-0000-0000-00000000000b',false);
select public.t_falla($$update public.salud_citas set agendada_por='persona' where agendada_por='ia'$$,'no se cambia quién agendó');
update public.salud_citas set estado='confirmada' where agendada_por='ia';
select public.t_igual((select count(*) from public.salud_citas where agendada_por='ia' and estado='confirmada'),2,'recepción sí confirma las citas de la IA');
select public.t_igual((select count(*) from public.salud_crm_bitacora),0,'recepción no ve la bitácora de la IA');

-- ===== Desligar =====
select set_config('test.uid','a0000000-0000-0000-0000-00000000000a',false);
select public.t_igual((select (count(*) >= 3)::int from public.salud_crm_bitacora where accion in ('ligar','encender','agendar')),1,'la dueña ve la bitácora');
select public.salud_crm_desliga('b0000000-0000-0000-0000-000000000001');
reset role; set role service_role; select set_config('test.uid','',false) \g /dev/null
select public.t_igual((((public.salud_crm_agenda('f2010000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001',(:'a_las_10')::timestamptz + interval '4 hours','Laura Gil','4431234567'))->>'motivo')='sin_liga')::int,1,'desligada, deja de agendar al momento');
reset role;
select public.t_igual((select count(*) from public.salud_crm_ligas where desligada_en is not null),1,'queda registro de la liga');
select public.t_igual((select count(*) from public.salud_citas where agendada_por='ia'),2,'las citas que ya agendó se quedan');
set role authenticated;
select set_config('test.uid','a0000000-0000-0000-0000-000000000010',false);
select public.t_falla($$select public.salud_crm_liga('b0000000-0000-0000-0000-000000000002','f2010000-0000-0000-0000-000000000001',true)$$,'otro no liga el CRM de Ana');
select public.t_igual((select count(*) from public.salud_crm_ligas),0,'otro consultorio no ve la liga');
reset role;
