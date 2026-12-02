-- 50 · Cuenta nueva con 15 días de prueba (1 dic 2026)
-- Recorrido «Primer día en Imprenta»: nuvoor.mx y la pantalla de alta prometen «15 días gratis,
-- sin tarjeta», pero el alta sin código (SQL 43 y 46) dejaba la cuenta con plan «ninguno» y
-- vencida desde ese momento: la persona caía en «Activa una licencia para seguir».
-- Desde aquí, la cuenta nace en prueba por 15 días con todo abierto. El código de invitación
-- sigue funcionando igual: canjear_codigo acepta negocios en prueba.
-- También rescata a quienes se registraron en los últimos 15 días sin código y se quedaron sin
-- plan: les da su prueba contada desde el día en que abrieron la cuenta.
-- Los invitados de Personal no cambian: no crean negocio. Se puede repetir. Después de 43 y 46.
begin;

create or replace function public.al_crear_usuario()
returns trigger language plpgsql security definer set search_path=public
as $$
declare negocio uuid; sistema text;
begin
  if new.invited_at is not null or new.raw_user_meta_data->>'nuvoor_personal_invitado'='true' then
    return new;
  end if;
  sistema := coalesce(new.raw_user_meta_data->>'producto', 'taller');
  if sistema not in ('taller','restaurant','tiendita') then sistema := 'taller'; end if;
  if exists (select 1 from pg_attribute
              where attrelid='public.cuentas'::regclass and attname='productos' and not attisdropped) then
    insert into public.cuentas (nombre, producto, productos, plan, estado, vence, es_prueba)
      values (coalesce(nullif(btrim(new.raw_user_meta_data->>'negocio'), ''), 'Mi negocio'),
              sistema, array[sistema], 'prueba', 'activa', now() + interval '15 days', true)
      returning id into negocio;
  else
    insert into public.cuentas (nombre, producto, plan, estado, vence, es_prueba)
      values (coalesce(nullif(btrim(new.raw_user_meta_data->>'negocio'), ''), 'Mi negocio'),
              sistema, 'prueba', 'activa', now() + interval '15 days', true)
      returning id into negocio;
  end if;
  insert into public.perfiles (id, cuenta_id, cuenta_activa, nombre, correo, rol)
    values (new.id, negocio, negocio, new.raw_user_meta_data->>'nombre', new.email, 'admin');
  insert into public.membresias (usuario_id, cuenta_id, rol)
    values (new.id, negocio, 'admin');
  return new;
end $$;

-- Quienes se registraron en los últimos 15 días sin código, sin pagar y sin ser invitados.
update public.cuentas c
   set plan='prueba', es_prueba=true, vence=c.creada + interval '15 days'
 where c.plan='ninguno' and not coalesce(c.es_prueba,false)
   and to_jsonb(c)->>'codigo' is null and to_jsonb(c)->>'stripe_cliente' is null and to_jsonb(c)->>'mp_preapproval_id' is null
   and c.creada > now() - interval '15 days'
   and exists (select 1 from public.membresias m join auth.users u on u.id=m.usuario_id
               where m.cuenta_id=c.id and m.rol='admin' and u.invited_at is null
                 and coalesce(u.raw_user_meta_data->>'nuvoor_personal_invitado','')<>'true');

create or replace function public.nuvoor_prueba_15_dias_disponible()
returns boolean language sql immutable as $$ select true $$;
revoke all on function public.nuvoor_prueba_15_dias_disponible() from public,anon;
grant execute on function public.nuvoor_prueba_15_dias_disponible() to authenticated;
notify pgrst,'reload schema';
commit;
select '50 · Cuenta nueva con 15 días de prueba' as migracion;
