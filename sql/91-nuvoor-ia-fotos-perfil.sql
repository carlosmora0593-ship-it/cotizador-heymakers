-- ============================================================
--  91 · NUVOOR IA: FOTO Y NOMBRE DEL CLIENTE EN MESSENGER E INSTAGRAM
--  23 dic 2026. Correr después del 90. Es seguro repetirlo.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  Carlos (23 dic 2026): «estaría padre que mostrara las fotos de perfiles
--  de las redes sociales».
--   - Messenger e Instagram dan el nombre y la foto de quien escribió
--     (API de perfil de usuario de Meta). La función nuvoor-ia los pide
--     cuando llega un mensaje y los guarda en la plática.
--   - La liga de la foto vence en unos días: se vuelve a pedir si la
--     última vez fue hace más de 2 días y el cliente vuelve a escribir.
--   - WhatsApp sólo manda el nombre del perfil, no la foto: ahí se queda
--     la inicial con el ícono de la red.
-- ============================================================

begin;

create or replace function public.nuvoor_ia_fotos_perfil_disponible()
returns boolean language sql immutable as $$ select true $$;

alter table public.nexus_platicas add column if not exists foto    text not null default '';
alter table public.nexus_platicas add column if not exists foto_al timestamptz;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'nexus_platicas_foto_valida') then
    alter table public.nexus_platicas add constraint nexus_platicas_foto_valida
      check (foto = '' or (foto ~ '^https://' and length(foto) <= 2000));
  end if;
end $$;

-- ¿Hay que pedir nombre y foto de este cliente? Sólo la función (service_role).
create or replace function public.nexus_ia_perfil_falta(p_red text, p_canal text, p_contacto text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r record;
begin
  if p_red not in ('messenger','instagram') then return null; end if;
  select pl.id, c.id as canal_id, c.prueba into r
    from public.nexus_platicas pl join public.nexus_canales c on c.id = pl.canal_id
   where c.red = p_red and c.cuenta = p_canal and pl.contacto = p_contacto and c.estado = 'activo'
     and (pl.foto_al is null or pl.foto_al < now() - interval '2 days');
  if not found then return null; end if;
  return jsonb_build_object('platica_id', r.id, 'canal_id', r.canal_id, 'prueba', r.prueba);
end $$;

create or replace function public.nexus_ia_guarda_perfil(p_platica uuid, p_nombre text, p_foto text)
returns void language plpgsql security definer set search_path = public as $$
declare v_foto text := btrim(coalesce(p_foto, '')); v_nombre text := left(btrim(coalesce(p_nombre, '')), 80);
begin
  if v_foto !~ '^https://' or length(v_foto) > 2000 then v_foto := ''; end if;
  update public.nexus_platicas
     set foto = v_foto, foto_al = now(),
         nombre = case when nombre = '' and v_nombre <> '' then v_nombre else nombre end
   where id = p_platica;
end $$;

-- Las fotos de las pláticas de un negocio, para la bandeja y la ficha.
create or replace function public.nexus_ia_fotos(p_negocio uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if public.nexus_rol(p_negocio) is null then
    raise exception 'No tienes acceso a este negocio.' using errcode = '42501';
  end if;
  return coalesce((select jsonb_object_agg(pl.id, pl.foto) from public.nexus_platicas pl
                    where pl.negocio_id = p_negocio and pl.foto <> ''), '{}'::jsonb);
end $$;

revoke all on function public.nexus_ia_perfil_falta(text, text, text)   from public;
revoke all on function public.nexus_ia_guarda_perfil(uuid, text, text)  from public;
revoke all on function public.nexus_ia_fotos(uuid)                      from public;
grant execute on function public.nexus_ia_perfil_falta(text, text, text)  to service_role;
grant execute on function public.nexus_ia_guarda_perfil(uuid, text, text) to service_role;
grant execute on function public.nexus_ia_fotos(uuid)                     to authenticated;
grant execute on function public.nuvoor_ia_fotos_perfil_disponible() to anon, authenticated;

commit;

select '91 · Nuvoor IA: fotos de perfil' as migracion, public.nuvoor_ia_fotos_perfil_disponible() as listo;
