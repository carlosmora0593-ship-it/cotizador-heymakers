-- ============================================================
--  89 · NUVOOR IA: CITAS SIN LIGAS iCAL Y PREGUNTA EN PRIMEROS PASOS
--  23 dic 2026. Correr después del 88. Es seguro repetirlo.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  Carlos (23 dic 2026): las ligas privadas en formato iCal «se ven
--  sospechosas para cualquier usuario». Por ahora:
--   1. Se apagan las ligas iCal del SQL 88 (de salida y de entrada).
--   2. En los primeros pasos se pregunta si el negocio agenda citas.
--  La conexión con Google Calendar con el botón normal de Google queda
--  para antes del lanzamiento (tarea aparte).
-- ============================================================

begin;

create or replace function public.nuvoor_ia_citas_sin_ligas_disponible()
returns boolean language sql immutable as $$ select true $$;

-- Se apagan las ligas iCal del SQL 88.
update public.nexus_negocios set cal_url = null, cal_token = null, cal_sincronizado = null, cal_error = ''
 where cal_url is not null or cal_token is not null;
delete from public.nexus_cal_ocupado;
drop function if exists public.nexus_ia_guarda_calendario(uuid, text);
drop function if exists public.nexus_ia_liga_calendario(uuid);
drop function if exists public.nexus_ia_cal_feed(text);
drop function if exists public.nexus_ia_cal_de(uuid);

-- «decidido» dice si el dueño ya contestó si agenda citas.
create or replace function public.nexus_ia_citas_config(p_negocio uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if public.nexus_rol(p_negocio) is null then raise exception 'No tienes acceso a ese negocio.' using errcode = '42501'; end if;
  return (select jsonb_build_object('activo', coalesce((citas->>'activo')::boolean, false), 'decidido', citas ? 'activo',
                  'minutos', coalesce((citas->>'minutos')::int, 30), 'anticipacion', coalesce((citas->>'anticipacion')::int, 2),
                  'servicios', coalesce(citas->>'servicios', ''), 'horario', horario, 'horario_activo', horario_activo)
            from public.nexus_negocios where id = p_negocio);
end $$;

-- Primeros pasos: ahora también pregunta si el negocio agenda citas.
create or replace function public.nexus_ia_primeros_pasos(p_negocio uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare n public.nexus_negocios;
begin
  if not public.nexus_ia_soy_dueno(p_negocio) then raise exception 'Sólo el dueño ve los primeros pasos.' using errcode = '42501'; end if;
  select * into n from public.nexus_negocios where id = p_negocio;
  return jsonb_build_object(
    'canal', exists (select 1 from public.nexus_canales where negocio_id = p_negocio and estado = 'activo'),
    'base', (select count(*) from public.nexus_base where negocio_id = p_negocio and activo and tipo <> 'saludo') >= 3,
    'precios', exists (select 1 from public.nexus_base where negocio_id = p_negocio and activo and precio is not null),
    'personalidad', n.personalidad <> '{}'::jsonb,
    'horario', n.horario_activo,
    'cobro', coalesce(n.cobro->>'liga', '') <> '' or coalesce(n.cobro->>'transferencia', '') <> '',
    'equipo', (select count(*) from public.nexus_miembros where negocio_id = p_negocio) > 1
           or exists (select 1 from public.nexus_invitaciones where negocio_id = p_negocio),
    'citas', n.citas ? 'activo',
    'platicas', exists (select 1 from public.nexus_platicas where negocio_id = p_negocio));
end $$;

grant execute on function public.nuvoor_ia_citas_sin_ligas_disponible() to anon, authenticated;
grant execute on function public.nexus_ia_citas_config(uuid)            to authenticated;
grant execute on function public.nexus_ia_primeros_pasos(uuid)          to authenticated;

notify pgrst, 'reload schema';
commit;

-- ---------- Comprobación (léela en el editor SQL) ----------
select '89 · Nuvoor IA: citas sin ligas iCal' as migracion, public.nuvoor_ia_citas_sin_ligas_disponible() as listo,
       (select count(*) from public.nexus_negocios where cal_url is not null or cal_token is not null) as ligas_activas;
