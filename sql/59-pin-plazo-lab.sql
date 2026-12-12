-- 59 · Plazo del PIN del dueño, editable desde el Lab
-- Hasta la fecha del plazo, a los dueños sin PIN sólo se les avisa; desde esa fecha no se puede usar
-- Nuvoor sin PIN. Antes la fecha estaba escrita en el código (19 de diciembre de 2026). Ahora la
-- cambia el equipo de Nuvoor en Lab → Seguridad, sin publicar nada. Se puede correr más de una vez.
-- Si este SQL no está corrido, las apps usan el 19 de diciembre de 2026.

begin;

create table if not exists public.plataforma_ajustes(
  clave text primary key,
  valor jsonb not null,
  actualizado timestamptz not null default now(),
  actualizado_por uuid
);
alter table public.plataforma_ajustes enable row level security;
revoke all on public.plataforma_ajustes from public, anon, authenticated;

-- Lo leen las apps de cualquier negocio con sesión: sólo devuelve la fecha.
create or replace function public.nuvoor_pin_plazo() returns date
language sql stable security definer set search_path = pg_catalog, public as $$
  select coalesce((select (valor->>'fecha')::date from public.plataforma_ajustes where clave = 'pin_plazo'), date '2026-12-19');
$$;
revoke all on function public.nuvoor_pin_plazo() from public, anon;
grant execute on function public.nuvoor_pin_plazo() to authenticated;

-- Lo lee el Lab: la fecha vigente y si es la de origen.
create or replace function public.staff_pin_plazo_leer() returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, public as $$
declare v jsonb;
begin
  if not coalesce(public.es_staff(), false) then
    raise exception 'Sólo el equipo de Nuvoor puede ver el plazo del PIN.' using errcode = '42501';
  end if;
  select valor into v from public.plataforma_ajustes where clave = 'pin_plazo';
  return jsonb_build_object('fecha', public.nuvoor_pin_plazo(), 'propia', v is not null, 'origen', '2026-12-19');
end $$;
revoke all on function public.staff_pin_plazo_leer() from public, anon;
grant execute on function public.staff_pin_plazo_leer() to authenticated;

-- Lo cambia el Lab. Una fecha pasada o de hoy significa «obligatorio ya».
create or replace function public.staff_pin_plazo_guardar(p_fecha date) returns jsonb
language plpgsql volatile security definer set search_path = pg_catalog, public as $$
declare antes date;
begin
  if not coalesce(public.es_staff(), false) then
    raise exception 'Sólo el equipo de Nuvoor puede cambiar el plazo del PIN.' using errcode = '42501';
  end if;
  if p_fecha is null or p_fecha < date '2026-12-01' or p_fecha > (now() at time zone 'America/Mexico_City')::date + 365 then
    raise exception 'Elige una fecha entre el 1 de diciembre de 2026 y dentro de un año.' using errcode = '22023';
  end if;
  antes := public.nuvoor_pin_plazo();
  insert into public.plataforma_ajustes(clave, valor, actualizado, actualizado_por)
  values ('pin_plazo', jsonb_build_object('fecha', p_fecha), now(), auth.uid())
  on conflict (clave) do update set valor = excluded.valor, actualizado = now(), actualizado_por = auth.uid();
  begin
    perform public.seguridad_anota('plazo_pin', 'aviso', 'Cambió el plazo del PIN obligatorio del dueño', 'plataforma_ajustes', 'update', null,
      jsonb_build_object('antes', antes, 'despues', p_fecha));
  exception when others then null;   -- si el monitor (SQL 45) no está, el cambio se hace igual
  end;
  return jsonb_build_object('ok', true, 'fecha', p_fecha);
end $$;
revoke all on function public.staff_pin_plazo_guardar(date) from public, anon;
grant execute on function public.staff_pin_plazo_guardar(date) to authenticated;

-- Marca para que el Lab sepa que este SQL ya está instalado.
create or replace function public.nuvoor_pin_plazo_disponible() returns boolean language sql immutable as $$select true$$;
revoke all on function public.nuvoor_pin_plazo_disponible() from public;
grant execute on function public.nuvoor_pin_plazo_disponible() to authenticated, service_role;

notify pgrst, 'reload schema';
commit;
