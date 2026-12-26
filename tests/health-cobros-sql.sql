-- Pruebas de sql/101 (cobros, recibos, clases y membresías). Van después de las de menús,
-- sobre los mismos datos: tests/health-sql.sh
\set QUIET on
\set ON_ERROR_STOP 1
reset role;
-- Una cita de hoy de Nora con Fernanda, para cobrarla.
insert into public.salud_citas(id,cuenta_id,paciente_id,profesional_id,servicio_id,inicia,termina,precio) values
 ('f1010000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000001',now()+interval '3 days',now()+interval '3 days 1 hour',650);
-- Un paciente del otro consultorio.
insert into public.salud_pacientes(id,cuenta_id,nombre) values ('e0000000-0000-0000-0000-0000000000f2','b0000000-0000-0000-0000-000000000002','De otro lado');
set role authenticated;

-- ===== Recepción cobra =====
select set_config('test.uid','a0000000-0000-0000-0000-00000000000b',false);
insert into public.salud_cobros(id,cuenta_id,cita_id,conceptos,metodo,recibido) values
 ('f1020000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000001','f1010000-0000-0000-0000-000000000001',
  '[{"concepto":"Primera consulta","cant":1,"precio":650,"iva":"exento"}]','efectivo',700);
select public.t_igual((select folio from public.salud_cobros where id='f1020000-0000-0000-0000-000000000001'),1,'el primer cobro lleva el folio 1');
select public.t_igual((select (cambio*100)::int from public.salud_cobros where id='f1020000-0000-0000-0000-000000000001'),5000,'el cambio se calcula: 50 pesos');
select public.t_igual((select count(*) from public.salud_cobros where id='f1020000-0000-0000-0000-000000000001' and paciente_id='e0000000-0000-0000-0000-000000000001' and profesional_id='c0000000-0000-0000-0000-000000000001'),1,'el cobro toma el paciente y el profesional de la cita');
insert into public.salud_cobros(id,cuenta_id,paciente_id,conceptos,metodo,referencia) values
 ('f1020000-0000-0000-0000-000000000002','b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000002',
  '[{"concepto":"Sesión","cant":2,"precio":580,"iva":"16"},{"concepto":"Libro de ejercicios","cant":1,"precio":116}]','tarjeta','Voucher 004512');
select public.t_igual((select folio from public.salud_cobros where id='f1020000-0000-0000-0000-000000000002'),2,'el folio sigue: 2');
select public.t_igual((select (total*100)::int from public.salud_cobros where id='f1020000-0000-0000-0000-000000000002'),127600,'el total suma cantidades por precio');
select public.t_igual((select (iva*100)::int from public.salud_cobros where id='f1020000-0000-0000-0000-000000000002'),17600,'el IVA incluido se separa');
select public.t_falla($$insert into public.salud_cobros(cuenta_id,conceptos,metodo,recibido) values ('b0000000-0000-0000-0000-000000000001','[{"concepto":"Consulta","cant":1,"precio":500}]','efectivo',300)$$,'lo recibido tiene que cubrir el total');
select public.t_falla($$insert into public.salud_cobros(cuenta_id,conceptos,metodo,referencia) values ('b0000000-0000-0000-0000-000000000001','[{"concepto":"Consulta","cant":1,"precio":500}]','tarjeta','4111111111111111')$$,'no acepta el número de una tarjeta');
select public.t_falla($$insert into public.salud_cobros(cuenta_id,conceptos,metodo) values ('b0000000-0000-0000-0000-000000000001','[{"concepto":"Consulta","cant":1,"precio":500}]','paypal')$$,'sólo efectivo, tarjeta o transferencia');
select public.t_falla($$insert into public.salud_cobros(cuenta_id,conceptos,metodo) values ('b0000000-0000-0000-0000-000000000001','[]','efectivo')$$,'un cobro lleva conceptos');
select public.t_falla($$insert into public.salud_cobros(cuenta_id,conceptos,metodo) values ('b0000000-0000-0000-0000-000000000001','[{"concepto":"Gratis","cant":1,"precio":0}]','efectivo')$$,'un cobro tiene importe');
select public.t_falla($$insert into public.salud_cobros(cuenta_id,conceptos,metodo) values ('b0000000-0000-0000-0000-000000000001','[{"concepto":"Consulta","cant":1,"precio":500,"iva":"8"}]','efectivo')$$,'el IVA es 16, 0 o exento');
select public.t_falla($$insert into public.salud_cobros(cuenta_id,paciente_id,conceptos,metodo) values ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-0000000000f2','[{"concepto":"Consulta","cant":1,"precio":500}]','efectivo')$$,'no se cobra a un paciente de otro consultorio');
select public.t_falla($$insert into public.salud_cobros(cuenta_id,cita_id,paciente_id,conceptos,metodo) values ('b0000000-0000-0000-0000-000000000001','f1010000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000002','[{"concepto":"Consulta","cant":1,"precio":500}]','efectivo')$$,'la cita es de otro paciente');
select public.t_falla($$insert into public.salud_cobros(cuenta_id,conceptos,metodo) values ('b0000000-0000-0000-0000-000000000003','[{"concepto":"Lona","cant":1,"precio":500}]','efectivo')$$,'no hay cobros de Health en una imprenta');
select public.t_falla($$update public.salud_cobros set conceptos='[{"concepto":"Otra cosa","cant":1,"precio":1}]' where id='f1020000-0000-0000-0000-000000000001'$$,'un cobro no se cambia');
select public.t_falla($$update public.salud_cobros set folio=99 where id='f1020000-0000-0000-0000-000000000001'$$,'el folio no se cambia');
select public.t_falla($$update public.salud_cobros set estado='cancelado' where id='f1020000-0000-0000-0000-000000000001'$$,'cancelar pide un motivo');
select public.t_falla($$delete from public.salud_cobros where id='f1020000-0000-0000-0000-000000000001'$$,'un cobro no se borra');
update public.salud_cobros set estado='cancelado', motivo_cancela='Se cobró dos veces' where id='f1020000-0000-0000-0000-000000000002';
select public.t_igual((select count(*) from public.salud_cobros where id='f1020000-0000-0000-0000-000000000002' and cancelado_por='a0000000-0000-0000-0000-00000000000b' and cancelado_en is not null),1,'queda quién canceló y cuándo');
select public.t_falla($$update public.salud_cobros set estado='pagado' where id='f1020000-0000-0000-0000-000000000002'$$,'un cobro cancelado no vuelve');
select public.t_igual((select (public.salud_corte('b0000000-0000-0000-0000-000000000001',public.salud_hoy())->>'efectivo')::numeric::int),650,'el corte suma el efectivo del día');
select public.t_igual((select (public.salud_corte('b0000000-0000-0000-0000-000000000001',public.salud_hoy())->>'cancelados')::int),1,'el corte cuenta los cancelados');

-- ===== El recibo no lleva nada clínico =====
select public.t_igual((select count(*) from jsonb_object_keys(public.salud_recibo('f1020000-0000-0000-0000-000000000001')) k
  where k in ('nota','notas','motivo','diagnostico','alergias','area','servicio_area','expediente')),0,'el recibo no trae campos clínicos');
select public.t_igual((select (public.salud_recibo('f1020000-0000-0000-0000-000000000001')->>'para')='Fernanda Torres')::int,1,'el recibo dice a quién');
select public.t_igual((select (public.salud_recibo('f1020000-0000-0000-0000-000000000002')->>'estado')='cancelado')::int,1,'el recibo de un cancelado lo dice');

-- ===== Quién ve los cobros =====
select set_config('test.uid','a0000000-0000-0000-0000-00000000000c',false); -- Nora, nutrióloga
select public.t_igual((select count(*) from public.salud_cobros),1,'la nutrióloga ve sólo el cobro de su cita');
select public.t_falla($$select public.salud_corte('b0000000-0000-0000-0000-000000000001',public.salud_hoy())$$,'la nutrióloga no ve el corte');
select public.t_igual((select count(*) from public.salud_cobros where cuenta_id='b0000000-0000-0000-0000-000000000001' and id='f1020000-0000-0000-0000-000000000002'),0,'no ve el cobro de otra área');
select set_config('test.uid','a0000000-0000-0000-0000-00000000000e',false); -- Pablo, psicólogo
select public.t_igual((select count(*) from public.salud_cobros),0,'el psicólogo no ve los cobros de otros');
select public.t_igual((select coalesce(public.salud_recibo('f1020000-0000-0000-0000-000000000001'),'null'::jsonb)='null'::jsonb)::int,1,'ni su recibo');
select set_config('test.uid','a0000000-0000-0000-0000-000000000010',false); -- otro consultorio
select public.t_igual((select count(*) from public.salud_cobros),0,'otro consultorio no ve nada');
select public.t_falla($$insert into public.salud_cobros(cuenta_id,conceptos,metodo) values ('b0000000-0000-0000-0000-000000000001','[{"concepto":"Consulta","cant":1,"precio":500}]','efectivo')$$,'ni cobra en este');
select set_config('test.uid','a0000000-0000-0000-0000-000000000010',false);
insert into public.salud_cobros(cuenta_id,conceptos,metodo) values ('b0000000-0000-0000-0000-000000000002','[{"concepto":"Consulta","cant":1,"precio":300}]','transferencia');
select public.t_igual((select folio from public.salud_cobros where cuenta_id='b0000000-0000-0000-0000-000000000002'),1,'cada consultorio tiene sus folios');

-- ===== Cancelar de otro día: sólo el dueño =====
reset role;
set session_replication_role = replica;
update public.salud_cobros set creado = creado - interval '2 days' where id='f1020000-0000-0000-0000-000000000001';
set session_replication_role = origin;
set role authenticated;
select set_config('test.uid','a0000000-0000-0000-0000-00000000000b',false);
select public.t_falla($$update public.salud_cobros set estado='cancelado', motivo_cancela='Error de captura' where id='f1020000-0000-0000-0000-000000000001'$$,'recepción no cancela un cobro de otro día');
select set_config('test.uid','a0000000-0000-0000-0000-00000000000a',false);
update public.salud_cobros set estado='cancelado', motivo_cancela='Error de captura' where id='f1020000-0000-0000-0000-000000000001';
select public.t_igual((select count(*) from public.salud_cobros where id='f1020000-0000-0000-0000-000000000001' and estado='cancelado'),1,'el dueño sí lo cancela');

-- ===== Planes y membresías =====
insert into public.salud_membresia_planes(id,cuenta_id,nombre,precio,dias,clases) values
 ('f1030000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000001','8 clases al mes',1200,30,8),
 ('f1030000-0000-0000-0000-000000000002','b0000000-0000-0000-0000-000000000001','Ilimitado mensual',1800,30,null);
select set_config('test.uid','a0000000-0000-0000-0000-00000000000b',false);
select public.t_falla($$insert into public.salud_membresia_planes(cuenta_id,nombre,precio,dias) values ('b0000000-0000-0000-0000-000000000001','Barato',1,30)$$,'recepción no crea planes');
update public.salud_membresia_planes set precio=1 where id='f1030000-0000-0000-0000-000000000001';
select public.t_igual((select precio::int from public.salud_membresia_planes where id='f1030000-0000-0000-0000-000000000001'),1200,'ni cambia precios');
insert into public.salud_membresias(id,cuenta_id,paciente_id,plan_id,precio,clases_total) values
 ('f1040000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000002','f1030000-0000-0000-0000-000000000001',1,999);
select public.t_igual((select (precio)::int*1000+clases_total from public.salud_membresias where id='f1040000-0000-0000-0000-000000000001'),1200008,'la membresía copia precio y clases del plan, no lo que mande la pantalla');
select public.t_igual((select (vence-inicia) from public.salud_membresias where id='f1040000-0000-0000-0000-000000000001'),29,'vence a los 30 días contando el primero');
select public.t_falla($$update public.salud_membresias set clases_total=50 where id='f1040000-0000-0000-0000-000000000001'$$,'una membresía vendida no se cambia');
select public.t_falla($$update public.salud_membresias set estado='cancelada', motivo_cancela='Ya no viene' where id='f1040000-0000-0000-0000-000000000001'$$,'recepción no cancela membresías');
insert into public.salud_cobros(id,cuenta_id,membresia_id,conceptos,metodo) values
 ('f1020000-0000-0000-0000-000000000003','b0000000-0000-0000-0000-000000000001','f1040000-0000-0000-0000-000000000001','[{"concepto":"8 clases al mes","cant":1,"precio":1200}]','transferencia');
select public.t_igual((select count(*) from public.salud_cobros where id='f1020000-0000-0000-0000-000000000003' and paciente_id='e0000000-0000-0000-0000-000000000002'),1,'el cobro de la membresía va a su dueña');

-- ===== Clases y cupo =====
select set_config('test.uid','a0000000-0000-0000-0000-00000000000a',false);
select public.t_falla($$insert into public.salud_clases(cuenta_id,nombre,coach_id,dia,hora,minutos,cupo) values ('b0000000-0000-0000-0000-000000000001','Yoga','c0000000-0000-0000-0000-000000000001',1,'08:00',60,10)$$,'la nutrióloga no da clases: no se le asigna una');
insert into public.salud_clases(id,cuenta_id,nombre,coach_id,dia,hora,minutos,cupo,sala) values
 ('f1050000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000001','Pilates reformer','c0000000-0000-0000-0000-000000000004',extract(dow from public.salud_hoy()+7)::int,'19:00',50,2,'Sala 1');
select public.salud_hoy()+7 as dia_clase \gset
select set_config('test.uid','a0000000-0000-0000-0000-00000000000f',false); -- Caro, coach
update public.salud_clases set cupo=50 where id='f1050000-0000-0000-0000-000000000001';
select public.t_igual((select cupo from public.salud_clases where id='f1050000-0000-0000-0000-000000000001'),2,'la coach no cambia el cupo');
select set_config('test.uid','a0000000-0000-0000-0000-00000000000b',false);
insert into public.salud_reservas(cuenta_id,clase_id,fecha,paciente_id,membresia_id) values
 ('b0000000-0000-0000-0000-000000000001','f1050000-0000-0000-0000-000000000001',:'dia_clase','e0000000-0000-0000-0000-000000000002','f1040000-0000-0000-0000-000000000001');
select public.t_falla(format($f$insert into public.salud_reservas(cuenta_id,clase_id,fecha,paciente_id) values ('b0000000-0000-0000-0000-000000000001','f1050000-0000-0000-0000-000000000001','%s','e0000000-0000-0000-0000-000000000002')$f$, :'dia_clase'),'la misma persona no reserva dos veces la misma clase');
insert into public.salud_reservas(id,cuenta_id,clase_id,fecha,paciente_id) values
 ('f1060000-0000-0000-0000-000000000002','b0000000-0000-0000-0000-000000000001','f1050000-0000-0000-0000-000000000001',:'dia_clase','e0000000-0000-0000-0000-000000000001');
select public.t_falla(format($f$insert into public.salud_reservas(cuenta_id,clase_id,fecha,paciente_id) values ('b0000000-0000-0000-0000-000000000001','f1050000-0000-0000-0000-000000000001','%s','e0000000-0000-0000-0000-000000000009')$f$, :'dia_clase'),'con 2 lugares, la tercera reserva no entra');
select public.t_falla(format($f$insert into public.salud_reservas(cuenta_id,clase_id,fecha,paciente_id) values ('b0000000-0000-0000-0000-000000000001','f1050000-0000-0000-0000-000000000001','%s','e0000000-0000-0000-0000-000000000009')$f$, (:'dia_clase')::date+1),'la clase no es ese día');
select public.t_falla(format($f$insert into public.salud_reservas(cuenta_id,clase_id,fecha,paciente_id) values ('b0000000-0000-0000-0000-000000000001','f1050000-0000-0000-0000-000000000001','%s','e0000000-0000-0000-0000-000000000009')$f$, (:'dia_clase')::date-14),'no se reserva una clase que ya pasó');
select public.t_falla($$update public.salud_reservas set estado='asistio' where id='f1060000-0000-0000-0000-000000000002'$$,'la asistencia se marca el día de la clase');
update public.salud_reservas set estado='cancelada' where id='f1060000-0000-0000-0000-000000000002';
insert into public.salud_reservas(cuenta_id,clase_id,fecha,paciente_id) values
 ('b0000000-0000-0000-0000-000000000001','f1050000-0000-0000-0000-000000000001',:'dia_clase','e0000000-0000-0000-0000-000000000009');
select public.t_igual((select count(*) from public.salud_reservas where clase_id='f1050000-0000-0000-0000-000000000001' and estado<>'cancelada'),2,'al cancelar se libera el lugar');
select public.t_falla($$update public.salud_reservas set fecha=fecha+7 where id='f1060000-0000-0000-0000-000000000002'$$,'una reserva no se mueve de fecha');
select public.t_falla($$delete from public.salud_reservas$$,'las reservas no se borran');
select public.t_igual((select public.salud_membresia_usadas('f1040000-0000-0000-0000-000000000001')),1,'la membresía lleva una clase usada');

-- Membresía sin clases: la 9.ª reserva de un plan de 8 no entra
reset role;
insert into public.salud_clases(id,cuenta_id,nombre,coach_id,dia,hora,minutos,cupo) values
 ('f1050000-0000-0000-0000-000000000002','b0000000-0000-0000-0000-000000000001','Funcional','c0000000-0000-0000-0000-000000000004',extract(dow from public.salud_hoy()+1)::int,'07:00',45,30);
set role authenticated;
select set_config('test.uid','a0000000-0000-0000-0000-00000000000b',false);
do $$ declare i int; begin
  for i in 0..3 loop
    insert into public.salud_reservas(cuenta_id,clase_id,fecha,paciente_id,membresia_id) values
      ('b0000000-0000-0000-0000-000000000001','f1050000-0000-0000-0000-000000000002',public.salud_hoy()+1+7*i,'e0000000-0000-0000-0000-000000000002','f1040000-0000-0000-0000-000000000001');
  end loop;
end $$;
insert into public.salud_reservas(cuenta_id,clase_id,fecha,paciente_id,membresia_id) values
 ('b0000000-0000-0000-0000-000000000001','f1050000-0000-0000-0000-000000000001',(:'dia_clase')::date+7,'e0000000-0000-0000-0000-000000000002','f1040000-0000-0000-0000-000000000001'),
 ('b0000000-0000-0000-0000-000000000001','f1050000-0000-0000-0000-000000000001',(:'dia_clase')::date+14,'e0000000-0000-0000-0000-000000000002','f1040000-0000-0000-0000-000000000001');
select public.t_falla(format($f$insert into public.salud_reservas(cuenta_id,clase_id,fecha,paciente_id,membresia_id) values ('b0000000-0000-0000-0000-000000000001','f1050000-0000-0000-0000-000000000001','%s','e0000000-0000-0000-0000-000000000002','f1040000-0000-0000-0000-000000000001')$f$, (:'dia_clase')::date+28),'la membresía no cubre esa fecha (ya venció)');
select public.t_igual((select public.salud_membresia_usadas('f1040000-0000-0000-0000-000000000001')),7,'lleva 7 de 8');
reset role;
insert into public.salud_clases(id,cuenta_id,nombre,coach_id,dia,hora,minutos,cupo) values
 ('f1050000-0000-0000-0000-000000000003','b0000000-0000-0000-0000-000000000001','Yoga','c0000000-0000-0000-0000-000000000004',extract(dow from public.salud_hoy()+2)::int,'08:00',60,30);
set role authenticated;
select set_config('test.uid','a0000000-0000-0000-0000-00000000000b',false);
insert into public.salud_reservas(cuenta_id,clase_id,fecha,paciente_id,membresia_id) values
 ('b0000000-0000-0000-0000-000000000001','f1050000-0000-0000-0000-000000000003',public.salud_hoy()+2,'e0000000-0000-0000-0000-000000000002','f1040000-0000-0000-0000-000000000001');
select public.t_falla($$insert into public.salud_reservas(cuenta_id,clase_id,fecha,paciente_id,membresia_id) values ('b0000000-0000-0000-0000-000000000001','f1050000-0000-0000-0000-000000000003',public.salud_hoy()+9,'e0000000-0000-0000-0000-000000000002','f1040000-0000-0000-0000-000000000001')$$,'a la membresía de 8 ya no le quedan clases');
select set_config('test.uid','a0000000-0000-0000-0000-000000000010',false);
select public.t_igual((select count(*) from public.salud_reservas),0,'otro consultorio no ve las reservas');
select public.t_igual((select count(*) from public.salud_membresias),0,'ni las membresías');
select public.t_igual((select count(*) from public.salud_clases),0,'ni las clases');
select set_config('test.uid','a0000000-0000-0000-0000-00000000000a',false);
update public.salud_membresias set estado='cancelada', motivo_cancela='Se mudó de ciudad' where id='f1040000-0000-0000-0000-000000000001';
select public.t_igual((select count(*) from public.salud_membresias where estado='cancelada'),1,'el dueño cancela una membresía con motivo');
reset role;
