-- SQL 72 (Mensajes · Nexus fase 1) contra un Postgres vacío con un doble mínimo de Supabase.
-- Correr en una base DE PRUEBA, nunca en la real:
--   createdb nexus72 && psql -v ON_ERROR_STOP=1 -d nexus72 -f tests/nexus-mensajes-sql.sql
-- Si todo sale bien, termina con «72 · TODO OK».
\set ON_ERROR_STOP 1
set client_min_messages = warning;

-- ---------- Doble de Supabase ----------
do $$ begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
  if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role; end if;
end $$;
create schema if not exists auth;
create table if not exists auth.users(id uuid primary key);
create or replace function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth, public to anon, authenticated, service_role;
grant execute on all functions in schema auth to anon, authenticated, service_role;
create table if not exists public.cuentas(id uuid primary key default gen_random_uuid(), nombre text);
create table if not exists public.membresias(usuario_id uuid, cuenta_id uuid, rol text);
create table if not exists public.staff(id uuid primary key, rol text);
create or replace function public.rol_en(cuenta uuid) returns text language sql stable security definer set search_path=public as $$select rol from membresias where usuario_id=auth.uid() and cuenta_id=cuenta limit 1$$;
create or replace function public.es_super() returns boolean language sql stable security definer set search_path=public as $$select exists(select 1 from staff where id=auth.uid() and rol='dueno')$$;
grant execute on function public.rol_en(uuid), public.es_super() to anon, authenticated, service_role;
grant select on public.cuentas to authenticated;

insert into public.cuentas values ('11111111-1111-1111-1111-111111111111','Imprenta A'),('22222222-2222-2222-2222-222222222222','Imprenta B');
insert into public.membresias values
  ('aaaaaaaa-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111','admin'),
  ('aaaaaaaa-0000-0000-0000-000000000002','11111111-1111-1111-1111-111111111111','ventas'),
  ('aaaaaaaa-0000-0000-0000-000000000003','11111111-1111-1111-1111-111111111111','produccion'),
  ('bbbbbbbb-0000-0000-0000-000000000001','22222222-2222-2222-2222-222222222222','admin');
insert into public.staff values ('ffffffff-0000-0000-0000-000000000001','dueno');

-- ---------- El SQL 72, dos veces (debe poderse repetir) ----------
\i sql/72-nexus-mensajes.sql
\i sql/72-nexus-mensajes.sql

-- Ayudantes para cambiar de persona.
create or replace function pg_temp.como(u text, r text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', coalesce(u,''), false); execute 'set role '||r; end $$;
create or replace function pg_temp.falla(sql text, esperado text) returns void language plpgsql as $$
begin
  begin execute sql; exception when others then
    if position(esperado in sqlerrm) = 0 then raise exception 'Error inesperado: % (esperaba %)', sqlerrm, esperado; end if;
    return; end;
  raise exception 'Debió fallar: % (esperaba %)', sql, esperado;
end $$;
grant execute on all functions in schema pg_temp to public;

-- 1. Sólo el staff dueño conecta canales.
select pg_temp.como('aaaaaaaa-0000-0000-0000-000000000001','authenticated');
select pg_temp.falla($q$select public.nexus_conecta_canal('11111111-1111-1111-1111-111111111111','whatsapp','100200300400','Prueba')$q$, 'Sólo Nuvoor');
reset role;
select pg_temp.como('ffffffff-0000-0000-0000-000000000001','authenticated');
select public.nexus_conecta_canal('11111111-1111-1111-1111-111111111111','whatsapp','100200300400','Imprenta A · WhatsApp');
select public.nexus_conecta_canal('11111111-1111-1111-1111-111111111111','messenger','555000111','Página Imprenta A');
select pg_temp.falla($q$select public.nexus_conecta_canal('22222222-2222-2222-2222-222222222222','whatsapp','100200300400','robo')$q$, 'otro negocio');
select pg_temp.falla($q$select public.nexus_conecta_canal('11111111-1111-1111-1111-111111111111','whatsapp','abc','x')$q$, 'sólo números');
select pg_temp.falla($q$select public.nexus_conecta_canal('11111111-1111-1111-1111-111111111111','telegram','123456','x')$q$, 'Escoge');
reset role;

-- 2. Nadie desde la app puede escribir directo ni llamar las del servidor.
select pg_temp.como('aaaaaaaa-0000-0000-0000-000000000001','authenticated');
select pg_temp.falla($q$insert into public.nexus_canales(cuenta_id,tipo,id_externo) values ('11111111-1111-1111-1111-111111111111','instagram','999999')$q$, 'permission denied');
select pg_temp.falla($q$select public.nexus_recibe('{}'::jsonb)$q$, 'permission denied');
select pg_temp.falla($q$select public.nexus_resultado_envio(gen_random_uuid(),'x','')$q$, 'permission denied');
select pg_temp.falla($q$select public.nexus_estado_envio('x','leido','')$q$, 'permission denied');
reset role;

-- 3. Llega un mensaje (servidor), y llega repetido.
set role service_role;
do $$ declare r jsonb; begin
  r := public.nexus_recibe(('{"tipo":"whatsapp","canal":"100200300400","contacto":"5214430000001","nombre":"Laura Prueba","telefono":"+52 1 443 000 0001","id_meta":"wamid.A1","clase":"texto","texto":"Hola, ¿cuánto cuestan 100 tarjetas?","instante":"' || floor(extract(epoch from now()))::bigint || '"}')::jsonb);
  if not (r->>'ok')::boolean then raise exception 'No se guardó: %', r; end if;
  r := public.nexus_recibe('{"tipo":"whatsapp","canal":"100200300400","contacto":"5214430000001","id_meta":"wamid.A1","clase":"texto","texto":"Hola, ¿cuánto cuestan 100 tarjetas?"}');
  if not coalesce((r->>'repetido')::boolean,false) then raise exception 'El repetido no se detectó: %', r; end if;
  r := public.nexus_recibe('{"tipo":"whatsapp","canal":"100200300400","contacto":"5214430000001","id_meta":"wamid.A2","clase":"imagen","media":{"id":"777","mime":"image/jpeg"}}');
  r := public.nexus_recibe('{"tipo":"whatsapp","canal":"999","contacto":"1","id_meta":"wamid.X"}');
  if (r->>'motivo') <> 'sin_canal' then raise exception 'Un canal desconocido debió ignorarse: %', r; end if;
  -- Eco de Messenger: lo mandó el negocio desde la app de Meta.
  r := public.nexus_recibe('{"tipo":"messenger","canal":"555000111","contacto":"6000001","id_meta":"m_eco1","texto":"Te contesto en un rato","eco":true}');
end $$;
reset role;

-- 4. Admin y Ventas ven su bandeja; Producción y el otro negocio no.
select pg_temp.como('aaaaaaaa-0000-0000-0000-000000000002','authenticated');
do $$ declare n int; c record; begin
  select count(*) into n from public.nexus_conversaciones; if n <> 2 then raise exception 'Ventas debía ver 2 conversaciones, ve %', n; end if;
  select * into c from public.nexus_conversaciones where tipo='whatsapp';
  if c.sin_leer <> 2 or c.nombre <> 'Laura Prueba' or c.ultimo_texto <> 'Foto' or c.estado <> 'humano' then raise exception 'Conversación mal armada: %', row_to_json(c); end if;
  select count(*) into n from public.nexus_mensajes where conversacion_id=c.id; if n <> 2 then raise exception 'Debía haber 2 mensajes, hay %', n; end if;
  select * into c from public.nexus_conversaciones where tipo='messenger';
  if c.sin_leer <> 0 or c.ultima_entrada is not null or c.ultimo_de <> 'persona' then raise exception 'El eco no debe contar como no leído ni abrir la ventana: %', row_to_json(c); end if;
end $$;
reset role;
select pg_temp.como('aaaaaaaa-0000-0000-0000-000000000003','authenticated');
do $$ begin if (select count(*) from public.nexus_conversaciones) <> 0 then raise exception 'Producción no debe ver Mensajes'; end if; end $$;
reset role;
select pg_temp.como('bbbbbbbb-0000-0000-0000-000000000001','authenticated');
do $$ begin if (select count(*) from public.nexus_mensajes) <> 0 then raise exception 'Otro negocio no debe ver estos mensajes'; end if; end $$;
select pg_temp.falla($q$select public.nexus_accion((select id from public.nexus_conversaciones limit 1),'leida')$q$, 'No tienes acceso');
reset role;

-- 5. Ventas toma la conversación, contesta dentro de 24 h y Meta confirma.
select pg_temp.como('aaaaaaaa-0000-0000-0000-000000000002','authenticated');
do $$ declare c uuid; r jsonb; m record; begin
  select id into c from public.nexus_conversaciones where tipo='whatsapp';
  r := public.nexus_accion(c,'tomar','Beto');
  if r->>'asignado_nombre' <> 'Beto' then raise exception 'Tomar falló: %', r; end if;
  r := public.nexus_prepara_envio(c,'  Claro, 100 tarjetas a una cara son $250.  ','Beto');
  if r->>'contacto' <> '5214430000001' or r->>'canal' <> '100200300400' or r->>'texto' <> 'Claro, 100 tarjetas a una cara son $250.' then raise exception 'Preparar envío: %', r; end if;
  perform set_config('nx.msj', r->>'mensaje_id', false);
  perform public.nexus_accion(c,'leida');
  if (select sin_leer from public.nexus_conversaciones where id=c) <> 0 then raise exception 'No quedó leída'; end if;
  perform pg_temp.falla(format('select public.nexus_prepara_envio(%L,%L)', c, '   '), 'Escribe el mensaje');
  perform pg_temp.falla(format('select public.nexus_accion(%L,%L)', c, 'nexus'), 'Nexus está apagado');
  perform pg_temp.falla(format('select public.nexus_accion(%L,%L)', c, 'borrar'), 'Acción desconocida');
end $$;
reset role;
set role service_role;
select public.nexus_resultado_envio(current_setting('nx.msj')::uuid, 'wamid.S1', '');
select public.nexus_estado_envio('wamid.S1','leido','');
select public.nexus_estado_envio('wamid.S1','entregado','');   -- llega tarde: no debe regresar de «leído»
reset role;
do $$ declare m record; begin
  select * into m from public.nexus_mensajes where id = current_setting('nx.msj')::uuid;
  if m.estado <> 'leido' or m.id_meta <> 'wamid.S1' or m.autor_nombre <> 'Beto' then raise exception 'Estado del envío: %', row_to_json(m); end if;
end $$;

-- 6. Pasadas 24 horas ya no se puede escribir sin plantilla.
update public.nexus_conversaciones set ultima_entrada = now() - interval '25 hours' where tipo='whatsapp';
select pg_temp.como('aaaaaaaa-0000-0000-0000-000000000001','authenticated');
select pg_temp.falla($q$select public.nexus_prepara_envio((select id from public.nexus_conversaciones where tipo='whatsapp'),'hola')$q$, '24 horas');
-- El eco de Messenger nunca abrió ventana.
select pg_temp.falla($q$select public.nexus_prepara_envio((select id from public.nexus_conversaciones where tipo='messenger'),'hola')$q$, '24 horas');
-- 7. Ajustes: sólo admin, y sólo «apagado» en esta fase.
select public.nexus_guarda_ajustes('11111111-1111-1111-1111-111111111111','apagado','Te contestamos de 9 a 7.',10);
select pg_temp.falla($q$select public.nexus_guarda_ajustes('11111111-1111-1111-1111-111111111111','automatico','',7)$q$, 'no está conectado');
reset role;
select pg_temp.como('aaaaaaaa-0000-0000-0000-000000000002','authenticated');
select pg_temp.falla($q$select public.nexus_guarda_ajustes('11111111-1111-1111-1111-111111111111','apagado','',7)$q$, 'Sólo el administrador');
reset role;

-- 8. Una conversación cerrada se reabre sola cuando el cliente vuelve a escribir.
update public.nexus_conversaciones set estado='cerrada' where tipo='whatsapp';
set role service_role;
select public.nexus_recibe('{"tipo":"whatsapp","canal":"100200300400","contacto":"5214430000001","id_meta":"wamid.A3","texto":"¿Siguen ahí?"}');
reset role;
do $$ declare c record; begin
  select * into c from public.nexus_conversaciones where tipo='whatsapp';
  if c.estado <> 'humano' or c.ultima_entrada < now() - interval '1 minute' then raise exception 'No se reabrió: %', row_to_json(c); end if;
end $$;

-- 9. Medios: sólo quien es del negocio.
select pg_temp.como('bbbbbbbb-0000-0000-0000-000000000001','authenticated');
select pg_temp.falla($q$select public.nexus_media_de((select id from public.nexus_mensajes where id_meta='wamid.A2'))$q$, 'No tienes acceso');
reset role;
select pg_temp.como('aaaaaaaa-0000-0000-0000-000000000001','authenticated');
do $$ declare r jsonb; begin
  r := public.nexus_media_de((select id from public.nexus_mensajes where id_meta='wamid.A2'));
  if r->'media'->>'id' <> '777' or r->>'tipo' <> 'whatsapp' then raise exception 'Medio: %', r; end if;
end $$;
reset role;

select '72 · TODO OK' as resultado;
