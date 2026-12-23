-- ============================================================
--  87 · NUVOOR IA: PRIMEROS PASOS
--  23 dic 2026. Correr después del 86. Es seguro repetirlo.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  Decisión de Carlos (23 dic 2026, «Voy con las 6», orden: … → primeros
--  pasos): el dueño de un negocio nuevo ve en la Bandeja qué le falta para
--  que Nuvoor IA trabaje sola, y cada paso lo lleva a la pantalla correcta.
--  Sólo lee: no cambia nada.
-- ============================================================

begin;

create or replace function public.nuvoor_ia_primeros_pasos_disponible()
returns boolean language sql immutable as $$ select true $$;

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
    'platicas', exists (select 1 from public.nexus_platicas where negocio_id = p_negocio));
end $$;

revoke all on function public.nexus_ia_primeros_pasos(uuid) from public;
grant execute on function public.nuvoor_ia_primeros_pasos_disponible() to anon, authenticated;
grant execute on function public.nexus_ia_primeros_pasos(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;

-- ---------- Comprobación (léela en el editor SQL) ----------
select '87 · Nuvoor IA: primeros pasos' as migracion, public.nuvoor_ia_primeros_pasos_disponible() as listo;
