-- ============================================================
--  172 · INVITACIONES POR CORREO: QUE NADIE QUEDE A MEDIAS
--  2 ene 2027. Requiere los SQL 06 y 63. Es seguro repetirlo. No borra nada.
--  No necesita los SQL 170 y 171 (la puerta única) ni cambiar ninguna función.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  Qué pasaba: desde el SQL 63, al invitar a alguien por correo (Imprenta o
--  Store) se le daba permiso en el negocio pero no se le creaba su perfil:
--    · el dueño no lo veía en «Equipo», así que no podía cambiarle el puesto
--      ni quitarlo, aunque sí le ocupaba un lugar de su plan;
--    · si tenía dos negocios, no podía cambiarse de uno a otro;
--    · si era administrador, no podía invitar a nadie ni ver el plan.
--
--  Qué hace:
--    1. De hoy en adelante, a quien reciba permiso en un negocio y no tenga
--       perfil se le crea en ese momento. Sirve para cualquier camino que dé
--       permisos, sin tocar las funciones que ya están publicadas.
--    2. Les crea su perfil a los que ya quedaron a medias, con el puesto que
--       les diste. A quien ya tiene perfil no se le cambia nada.
-- ============================================================

begin;

create or replace function public.perfil_de_miembro()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if not exists (select 1 from public.perfiles p where p.id = new.usuario_id) then
    insert into public.perfiles (id, cuenta_id, cuenta_activa, nombre, correo, rol)
      select u.id, new.cuenta_id, new.cuenta_id,
             nullif(left(btrim(coalesce(u.raw_user_meta_data->>'nombre', u.raw_user_meta_data->>'full_name', '')), 100), ''),
             u.email, new.rol
        from auth.users u where u.id = new.usuario_id
      on conflict (id) do nothing;
  end if;
  return new;
end $$;
revoke all on function public.perfil_de_miembro() from public, anon, authenticated;

drop trigger if exists perfil_de_miembro on public.membresias;
create trigger perfil_de_miembro after insert on public.membresias
  for each row execute function public.perfil_de_miembro();

-- Los que ya quedaron a medias. Con varios negocios, abre el primero al que entró.
insert into public.perfiles (id, cuenta_id, cuenta_activa, nombre, correo, rol)
  select distinct on (u.id) u.id, m.cuenta_id, m.cuenta_id,
         nullif(left(btrim(coalesce(u.raw_user_meta_data->>'nombre', u.raw_user_meta_data->>'full_name', '')), 100), ''),
         u.email, m.rol
    from public.membresias m join auth.users u on u.id = m.usuario_id
   where not exists (select 1 from public.perfiles p where p.id = u.id)
   order by u.id, m.creado
  on conflict (id) do nothing;

notify pgrst, 'reload schema';
commit;

-- Comprobación: «a_medias» debe decir 0.
select '172 · Invitaciones' as migracion,
       (select count(*) from public.membresias m where not exists (select 1 from public.perfiles p where p.id = m.usuario_id)) as a_medias,
       exists (select 1 from pg_trigger where tgname = 'perfil_de_miembro' and tgrelid = 'public.membresias'::regclass and tgenabled <> 'D') as arreglo_puesto;
