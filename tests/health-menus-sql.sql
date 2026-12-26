-- Pruebas de sql/99 (menús, alimentos y alergias). Se corre después de las del turno,
-- sobre los mismos datos: tests/health-sql.sh
\set QUIET on
\set ON_ERROR_STOP 1
reset role;
-- Una paciente de nutrición sin consentimiento, para probar que se pide.
insert into public.salud_pacientes(id,cuenta_id,nombre) values ('e0000000-0000-0000-0000-000000000009','b0000000-0000-0000-0000-000000000001','Paula Sin Firma');
insert into public.salud_paciente_areas(cuenta_id,paciente_id,area) values ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000009','nutricion');
select ref as ref_cac from public.salud_alimentos_base where ref like 'u%' and alergenos @> '{cacahuate}' limit 1 \gset
select 'u11090' as ref_libre \gset
set role authenticated;

-- ===== Lo que reconoce por el nombre =====
select public.t_igual((select cardinality(public.salud_alergenos_de('Crema de cacahuate'))),1,'crema de cacahuate es sólo cacahuate');
select public.t_igual((select count(*) from unnest(public.salud_alergenos_de('Crema de cacahuate')) x where x='cacahuate'),1,'crema de cacahuate lleva cacahuate');
select public.t_igual((select cardinality(public.salud_alergenos_de('Harina de maíz'))),0,'harina de maíz no lleva gluten');
select public.t_igual((select cardinality(public.salud_alergenos_de('Nuez moscada'))),0,'nuez moscada no cuenta como nuez');
select public.t_igual((select cardinality(public.salud_alergenos_de('Pancita de res'))),0,'pancita no es pan');
select public.t_igual((select count(*) from unnest(public.salud_alergenos_de('Leche de almendra')) x where x in ('nueces','lacteos')),1,'leche de almendra lleva nuez y no lácteos');
select public.t_igual((select count(*) from unnest(public.salud_alergenos_de('Flan napolitano')) x where x in ('huevo','lacteos')),2,'el flan lleva huevo y lácteos');
select public.t_igual((select count(*) from unnest(public.salud_alergenos_de('CAMARONES al mojo')) x where x='mariscos'),1,'con mayúsculas y plural');

-- ===== Nutrióloga =====
select set_config('test.uid','a0000000-0000-0000-0000-00000000000c',false);
insert into public.salud_alergias(cuenta_id,paciente_id,tipo,clave,nombre) values
 ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001','alimento','cacahuate','Cacahuate'),
 ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001','alimento','ajonjoli','Ajonjolí'),
 ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001','medicamento','penicilina','Penicilina');
select count(*) as esc0 from public.salud_accesos where accion='escribir' and paciente_id='e0000000-0000-0000-0000-000000000001' \gset
-- Alimentos propios con su fuente
insert into public.salud_alimentos(id,cuenta_id,nombre,grupo,porcion,gramos,kcal,prot,carb,grasa,alergenos,fuente,fuente_detalle) values
 ('f9000000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000001','Barra de amaranto','Cereales','1 barra',30,120,3,22,2,'{}','etiqueta','Etiqueta, lote dic 2026'),
 ('f9000000-0000-0000-0000-000000000002','b0000000-0000-0000-0000-000000000001','Galletas de ajonjolí','Cereales','2 piezas',20,95,2,13,4,'{}','propio',''),
 ('f9000000-0000-0000-0000-000000000003','b0000000-0000-0000-0000-000000000001','Untable de la casa','Grasas','1 cda',15,90,4,3,7,'{cacahuate}','propio','Receta del consultorio');
select public.t_igual((select count(*) from public.salud_alimentos where id='f9000000-0000-0000-0000-000000000002' and alergenos @> '{gluten}'),1,'por el nombre «galletas» se marca gluten solo');
select public.t_falla($$insert into public.salud_alimentos(cuenta_id,nombre,gramos,fuente) values ('b0000000-0000-0000-0000-000000000001','Sin fuente',10,'internet')$$,'la fuente es de la lista');
select public.t_falla($$insert into public.salud_alimentos(cuenta_id,nombre,gramos,fuente,alergenos) values ('b0000000-0000-0000-0000-000000000001','Raro',10,'propio','{fresa}')$$,'sólo los 8 grupos se marcan');
select public.t_falla($$update public.salud_alimentos set alergenos='{}' where id='f9000000-0000-0000-0000-000000000003'$$,'un alérgeno marcado no se quita');
update public.salud_alimentos set alergenos='{cacahuate,soya}' where id='f9000000-0000-0000-0000-000000000003';
select public.t_igual((select count(*) from public.salud_alimentos where alergenos @> '{soya}'),1,'sí se puede agregar un alérgeno');
select public.t_falla($$delete from public.salud_alimentos$$,'un alimento propio no se borra');
-- Platillo con un ingrediente con cacahuate
insert into public.salud_platillos(id,cuenta_id,nombre,porciones,ingredientes) values
 ('f9100000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000001','Tostada dulce',1,'[{"ref":"c:tortilla","nombre":"Tortilla de maíz","g":26},{"ref":"c:crema_c","nombre":"Crema de cacahuate","g":16}]'),
 ('f9100000-0000-0000-0000-000000000002','b0000000-0000-0000-0000-000000000001','Bowl de frutas',1,'[{"ref":"c:papaya","nombre":"Papaya","g":140},{"ref":"c:fresa","nombre":"Fresa","g":150}]');
select public.t_falla($$insert into public.salud_platillos(cuenta_id,nombre,ingredientes) values ('b0000000-0000-0000-0000-000000000001','Vacío','[]')$$,'un platillo lleva ingredientes');
select public.t_falla($$insert into public.salud_platillos(cuenta_id,nombre,ingredientes) values ('b0000000-0000-0000-0000-000000000001','Malo','[{"ref":"c:avena","nombre":"Avena","g":0}]')$$,'cada ingrediente lleva gramos');
insert into public.salud_platillos(id,cuenta_id,nombre,porciones,ingredientes,preparacion) values
 ('f9100000-0000-0000-0000-000000000003','b0000000-0000-0000-0000-000000000001','Tacos de nopal',1,'[{"ref":"c:tortilla","nombre":"Tortilla de maíz","g":52},{"ref":"c:nopal","nombre":"Nopales cocidos","g":80}]','Sirve con queso rallado y unas semillas de ajonjolí.');
-- Plantilla (sin paciente): no se revisa contra nadie
insert into public.salud_menus(id,cuenta_id,nombre,kcal_meta,dias) values
 ('f9200000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000001','Plantilla 1,600',1600,'[[[{"t":"a","ref":"c:avena","nombre":"Avena en hojuela","g":40,"cant":"1/2 taza"},{"t":"a","ref":"c:crema_c","nombre":"Crema de cacahuate","g":16,"cant":"1 cda"}],[],[],[],[]]]');
select public.t_igual((select count(*) from public.salud_menus where paciente_id is null),1,'una plantilla con cacahuate se guarda');
-- Menú de Fernanda: nada que choque
select public.t_falla($$insert into public.salud_menus(cuenta_id,paciente_id,nombre,dias) values ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001','Menú F','[[[{"t":"a","ref":"c:crema_c","nombre":"Crema de cacahuate","g":16}],[],[],[],[]]]')$$,'no se guarda un menú con crema de cacahuate para una alérgica');
select public.t_falla($$insert into public.salud_menus(cuenta_id,paciente_id,nombre,dias) values ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001','Menú F','[[[{"t":"a","ref":"c:crema_c","nombre":"Untable","g":16}],[],[],[],[]]]')$$,'aunque la pantalla le cambie el nombre: la base usa su lista');
select public.t_falla(format($$insert into public.salud_menus(cuenta_id,paciente_id,nombre,dias) values ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001','Menú F','[[[{"t":"a","ref":"%s","nombre":"Algo","g":30}],[],[],[],[]]]')$$, :'ref_cac'),'un alimento USDA con cacahuate choca por su ref');
select public.t_falla(format($$insert into public.salud_menus(cuenta_id,paciente_id,nombre,dias) values ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001','Menú F','[[[{"t":"a","ref":"%s","nombre":"Mantequilla de maní","g":30}],[],[],[],[]]]')$$, :'ref_libre'),'y también por el nombre');
select public.t_falla($$insert into public.salud_menus(cuenta_id,paciente_id,nombre,dias) values ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001','Menú F','[[[{"t":"a","ref":"p:f9000000-0000-0000-0000-000000000003","nombre":"Untable","g":15}],[],[],[],[]]]')$$,'un alimento propio marcado con cacahuate choca');
select public.t_falla($$insert into public.salud_menus(cuenta_id,paciente_id,nombre,dias) values ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001','Menú F','[[[{"t":"a","ref":"p:f9000000-0000-0000-0000-000000000002","nombre":"Galletas","g":20}],[],[],[],[]]]')$$,'una alergia escrita a mano (ajonjolí) choca por el nombre guardado del alimento');
select public.t_falla($$insert into public.salud_menus(cuenta_id,paciente_id,nombre,dias) values ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001','Menú F','[[[{"t":"p","ref":"q:f9100000-0000-0000-0000-000000000001","nombre":"Tostada dulce","g":42}],[],[],[],[]]]')$$,'un platillo con un ingrediente con cacahuate choca');
select public.t_falla($$insert into public.salud_menus(cuenta_id,paciente_id,nombre,dias) values ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001','Menú F','[[[],[],[],[],[]],[[],[],[{"t":"a","ref":"c:arroz","nombre":"Arroz con cacahuates","g":30}],[],[]]]')$$,'también el día 2, en la comida');
select public.t_falla($$insert into public.salud_menus(cuenta_id,paciente_id,nombre,dias) values ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001','Menú F','[[[{"t":"p","ref":"q:f9100000-0000-0000-0000-000000000003","nombre":"Tacos de nopal","g":132}],[],[],[],[]]]')$$,'lo que dice la preparación también cuenta (ajonjolí)');
insert into public.salud_menus(id,cuenta_id,paciente_id,nombre,kcal_meta,dias) values
 ('f9200000-0000-0000-0000-000000000002','b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001','Menú Fernanda',1600,
  '[[[{"t":"a","ref":"c:avena","nombre":"Avena en hojuela","g":40,"cant":"1/2 taza"},{"t":"a","ref":"c:leche","nombre":"Leche descremada","g":240,"cant":"1 taza"}],[{"t":"p","ref":"q:f9100000-0000-0000-0000-000000000002","nombre":"Bowl de frutas","g":290}],[{"t":"a","ref":"c:pollo","nombre":"Pechuga de pollo","g":90}],[],[{"t":"a","ref":"p:f9000000-0000-0000-0000-000000000001","nombre":"Barra de amaranto","g":30}]]]');
select public.t_igual((select version from public.salud_menus where id='f9200000-0000-0000-0000-000000000002'),1,'el menú sin choques se guarda');
select public.t_igual((select jsonb_array_length(alergias_vistas) from public.salud_menus where id='f9200000-0000-0000-0000-000000000002'),2,'guarda contra qué alergias de alimentos se revisó (no la de penicilina)');
update public.salud_menus set nombre='Menú Fernanda · semana 1' where id='f9200000-0000-0000-0000-000000000002';
select public.t_igual((select version from public.salud_menus where id='f9200000-0000-0000-0000-000000000002'),2,'cada cambio sube la versión');
select public.t_falla($$update public.salud_menus set dias='[[[{"t":"a","ref":"c:crema_c","nombre":"Crema de cacahuate","g":16}],[],[],[],[]]]' where id='f9200000-0000-0000-0000-000000000002'$$,'al editarlo también se revisa');
select public.t_igual((select count(*) from public.salud_accesos where accion='escribir' and area='nutricion' and paciente_id='e0000000-0000-0000-0000-000000000001' and usuario_id='a0000000-0000-0000-0000-00000000000c'),:esc0 + 2,'cada guardado queda en la bitácora');
-- Forma del menú
select public.t_falla($$insert into public.salud_menus(cuenta_id,nombre,dias) values ('b0000000-0000-0000-0000-000000000001','Vacío','[[[],[],[],[],[]]]')$$,'un menú vacío no se guarda');
select public.t_falla($$insert into public.salud_menus(cuenta_id,nombre,dias) values ('b0000000-0000-0000-0000-000000000001','Seis','[[[{"t":"a","ref":"c:avena","nombre":"Avena","g":40}],[],[],[],[],[]]]')$$,'cada día lleva 5 tiempos');
select public.t_falla($$insert into public.salud_menus(cuenta_id,nombre,dias) values ('b0000000-0000-0000-0000-000000000001','Ocho','[[[{"t":"a","ref":"c:avena","nombre":"Avena","g":40}],[],[],[],[]],[[],[],[],[],[]],[[],[],[],[],[]],[[],[],[],[],[]],[[],[],[],[],[]],[[],[],[],[],[]],[[],[],[],[],[]],[[],[],[],[],[]]]')$$,'de 1 a 7 días');
select public.t_falla($$insert into public.salud_menus(cuenta_id,nombre,dias) values ('b0000000-0000-0000-0000-000000000001','Cero','[[[{"t":"a","ref":"c:avena","nombre":"Avena","g":0}],[],[],[],[]]]')$$,'los gramos van');
select public.t_falla($$insert into public.salud_menus(cuenta_id,nombre,dias) values ('b0000000-0000-0000-0000-000000000001','Raro','[[[{"t":"a","ref":"http://x","nombre":"Avena","g":10}],[],[],[],[]]]')$$,'la ref es de las bases o del consultorio');
select public.t_falla($$insert into public.salud_menus(cuenta_id,paciente_id,nombre,dias) values ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000009','Sin firma','[[[{"t":"a","ref":"c:avena","nombre":"Avena","g":40}],[],[],[],[]]]')$$,'sin consentimiento no se guarda su menú');
select public.t_falla($$insert into public.salud_menus(cuenta_id,paciente_id,nombre,dias) values ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000003','Héctor','[[[{"t":"a","ref":"c:avena","nombre":"Avena","g":40}],[],[],[],[]]]')$$,'el paciente tiene que estar en nutrición');
-- No se borra ni cambia de paciente; se archiva
select public.t_falla($$delete from public.salud_menus$$,'un menú no se borra');
select public.t_falla($$update public.salud_menus set paciente_id='e0000000-0000-0000-0000-000000000002' where id='f9200000-0000-0000-0000-000000000002'$$,'un menú no cambia de paciente');
insert into public.salud_menus(id,cuenta_id,nombre,dias) values ('f9200000-0000-0000-0000-000000000003','b0000000-0000-0000-0000-000000000001','Para archivar','[[[{"t":"a","ref":"c:avena","nombre":"Avena","g":40}],[],[],[],[]]]');
update public.salud_menus set archivado_en=now() where id='f9200000-0000-0000-0000-000000000003';
select public.t_igual((select count(*) from public.salud_menus where archivado_en is not null),1,'un menú se archiva');
select public.t_falla($$update public.salud_menus set nombre='Revive' where id='f9200000-0000-0000-0000-000000000003'$$,'archivado ya no se edita');
-- PDF: se revisa otra vez contra las alergias de ahora
select public.t_igual((select (public.salud_menu_revisa('f9200000-0000-0000-0000-000000000002')->>'ok')::boolean::int),1,'el PDF del menú sin choques sale');
select public.t_igual((select count(*) from public.salud_accesos where accion='imprimir' and area='nutricion' and paciente_id='e0000000-0000-0000-0000-000000000001'),1,'y queda en la bitácora quién lo sacó');
insert into public.salud_alergias(cuenta_id,paciente_id,tipo,clave,nombre) values ('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001','alimento','lacteos','Leche y lácteos');
select public.t_igual((select (public.salud_menu_revisa('f9200000-0000-0000-0000-000000000002')->>'ok')::boolean::int),0,'si después le registran alergia a la leche, el PDF ya no sale');
select public.t_igual((select jsonb_array_length(public.salud_menu_revisa('f9200000-0000-0000-0000-000000000002')->'choques')),1,'y dice qué choca (la leche)');
select public.t_igual((select count(*) from public.salud_menu_revisa('f9200000-0000-0000-0000-000000000002') r where r ? 'menu'),0,'sin regresar el menú');
select public.t_igual((select count(*) from public.salud_accesos where accion='imprimir' and paciente_id='e0000000-0000-0000-0000-000000000001'),1,'un PDF que no sale no se anota');
select public.t_falla($$update public.salud_menus set nombre='Otro nombre' where id='f9200000-0000-0000-0000-000000000002'$$,'ni se puede guardar así: hay que cambiar la leche');
update public.salud_menus set dias='[[[{"t":"a","ref":"c:avena","nombre":"Avena en hojuela","g":40,"cant":"1/2 taza"}],[{"t":"p","ref":"q:f9100000-0000-0000-0000-000000000002","nombre":"Bowl de frutas","g":290}],[{"t":"a","ref":"c:pollo","nombre":"Pechuga de pollo","g":90}],[],[]]]' where id='f9200000-0000-0000-0000-000000000002';
select public.t_igual((select (public.salud_menu_revisa('f9200000-0000-0000-0000-000000000002')->>'ok')::boolean::int),1,'cambiada la leche, sale otra vez');
select public.t_igual((select jsonb_array_length(public.salud_menu_revisa('f9200000-0000-0000-0000-000000000002')->'platillos')),1,'con su platillo para el recetario del PDF');
select public.t_igual((select jsonb_array_length(public.salud_menu_prueba('b0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001','[[[{"t":"a","ref":"c:yogur","nombre":"Yogur natural","g":150}],[],[],[],[]]]'))),1,'la pantalla puede probar antes de guardar');

-- ===== Dueña: ve, no escribe =====
select set_config('test.uid','a0000000-0000-0000-0000-00000000000a',false);
select public.t_igual((select count(*) from public.salud_menus),3,'la dueña ve los menús');
select public.t_falla($$insert into public.salud_menus(cuenta_id,nombre,dias) values ('b0000000-0000-0000-0000-000000000001','D','[[[{"t":"a","ref":"c:avena","nombre":"Avena","g":40}],[],[],[],[]]]')$$,'la dueña no escribe menús');
select public.t_igual((select (public.salud_menu_revisa('f9200000-0000-0000-0000-000000000002')->>'ok')::boolean::int),1,'la dueña sí puede sacar el PDF');

-- ===== Recepción, coach, psicólogo, dentista =====
select set_config('test.uid','a0000000-0000-0000-0000-00000000000b',false);
select public.t_igual((select count(*) from public.salud_menus) + (select count(*) from public.salud_alimentos) + (select count(*) from public.salud_platillos),0,'recepción no ve menús, alimentos ni platillos');
select public.t_falla($$select public.salud_menu_revisa('f9200000-0000-0000-0000-000000000002')$$,'recepción no saca el PDF');
select public.t_falla($$select public.salud_menu_prueba('b0000000-0000-0000-0000-000000000001',null,'[]')$$,'recepción no prueba menús');
select set_config('test.uid','a0000000-0000-0000-0000-00000000000f',false);
select public.t_igual((select count(*) from public.salud_menus),0,'el coach no ve menús');
select set_config('test.uid','a0000000-0000-0000-0000-00000000000e',false);
select public.t_igual((select count(*) from public.salud_menus),0,'el psicólogo no ve menús');
select set_config('test.uid','a0000000-0000-0000-0000-00000000000d',false);
select public.t_falla($$insert into public.salud_alimentos(cuenta_id,nombre,gramos,fuente) values ('b0000000-0000-0000-0000-000000000001','Del dentista',10,'propio')$$,'el dentista no da de alta alimentos');

-- ===== Otro consultorio =====
select set_config('test.uid','a0000000-0000-0000-0000-000000000010',false);
select public.t_igual((select count(*) from public.salud_menus) + (select count(*) from public.salud_alimentos) + (select count(*) from public.salud_platillos),0,'otro consultorio no ve nada');
select public.t_falla($$select public.salud_menu_revisa('f9200000-0000-0000-0000-000000000002')$$,'otro consultorio no saca el PDF');
reset role;
-- Un nutriólogo de otro consultorio no usa alimentos ni platillos ajenos
insert into public.salud_negocio(cuenta_id, areas) values ('b0000000-0000-0000-0000-000000000002', array['nutricion']) on conflict (cuenta_id) do update set areas = excluded.areas;
insert into public.salud_profesionales(cuenta_id,nombre,area,cargo,usuario_id) values ('b0000000-0000-0000-0000-000000000002','Nut X','nutricion','profesional','a0000000-0000-0000-0000-000000000010');
set role authenticated;
select set_config('test.uid','a0000000-0000-0000-0000-000000000010',false);
select public.t_falla($$insert into public.salud_menus(cuenta_id,nombre,dias) values ('b0000000-0000-0000-0000-000000000002','Robo','[[[{"t":"a","ref":"p:f9000000-0000-0000-0000-000000000001","nombre":"Barra","g":30}],[],[],[],[]]]')$$,'no usa un alimento propio de otro consultorio');
select public.t_falla($$insert into public.salud_menus(cuenta_id,nombre,dias) values ('b0000000-0000-0000-0000-000000000002','Robo','[[[{"t":"p","ref":"q:f9100000-0000-0000-0000-000000000002","nombre":"Bowl","g":30}],[],[],[],[]]]')$$,'ni un platillo de otro consultorio');
insert into public.salud_menus(cuenta_id,nombre,dias) values ('b0000000-0000-0000-0000-000000000002','Suyo','[[[{"t":"a","ref":"c:avena","nombre":"Avena","g":40}],[],[],[],[]]]');
select public.t_igual((select count(*) from public.salud_menus),1,'y ve sólo el suyo');
reset role;
select 'TODAS LAS PRUEBAS DE MENÚS PASARON' as resultado;
