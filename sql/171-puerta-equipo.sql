-- ============================================================
--  171 · PUERTA ÚNICA: CADA TRABAJADOR ENTRA CON SU PROPIO CORREO
--  2 ene 2027. Correr después de 170. Es seguro repetirlo. No borra nada.
--  Todavía no lo corras: espera a que se publique la puerta única.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  Qué pide Carlos (2 ene): el dueño da de alta el correo de su trabajador;
--  al entrar con ese correo se abre solo el menú de esa empresa.
--
--  Restaurant y el personal que sólo checa (Imprenta y Store) ya tienen su
--  invitación por correo (SQL 38 y 42) y siguen igual. Aquí se agrega la del
--  equipo que abre el sistema con permisos: los cuatro puestos de Imprenta y
--  los administradores de Store. Antes recibían una contraseña temporal que
--  veía el dueño; ahora nadie más conoce su llave.
-- ============================================================

begin;

create table if not exists public.puerta_invitaciones (
  id         uuid primary key default gen_random_uuid(),
  cuenta_id  uuid not null references public.cuentas(id) on delete cascade,
  correo     text not null,
  nombre     text not null default '',
  rol        text not null check (rol in ('admin','ventas','diseno','produccion')),
  estado     text not null default 'pendiente' check (estado in ('pendiente','aceptada','cancelada')),
  creada     timestamptz not null default now(),
  creada_por uuid references auth.users(id) on delete set null,
  vence      timestamptz not null default now() + interval '7 days',
  enviada    timestamptz,
  usuario_id uuid references auth.users(id) on delete set null,
  aceptada   timestamptz
);
create unique index if not exists puerta_invitaciones_una on public.puerta_invitaciones(cuenta_id, correo) where estado = 'pendiente';
create index if not exists puerta_invitaciones_correo on public.puerta_invitaciones(correo) where estado = 'pendiente';
alter table public.puerta_invitaciones enable row level security;
revoke all on public.puerta_invitaciones from anon, authenticated;

-- Cuántas personas caben: los mismos topes de hoy. 0 = sin límite.
create or replace function public.puerta_cupo(p_cuenta uuid)
returns jsonb language sql stable security definer set search_path = public
as $$
  select jsonb_build_object('limite', case c.plan when 'basico' then 1 when 'maker' then 3 else 0 end,
    'usados', (select count(*) from public.membresias where cuenta_id = c.id),
    'pendientes', (select count(*) from public.puerta_invitaciones where cuenta_id = c.id and estado = 'pendiente' and vence > now()),
    'vigente', c.estado = 'activa' and c.plan <> 'ninguno' and (c.vence is null or c.vence > now()))
  from public.cuentas c where c.id = p_cuenta
$$;
revoke all on function public.puerta_cupo(uuid) from public, anon, authenticated;

create or replace function public.puerta_invita(p_cuenta uuid, p_correo text, p_nombre text, p_rol text)
returns jsonb language plpgsql security definer set search_path = public
as $$
declare c public.cuentas%rowtype; co text := lower(btrim(coalesce(p_correo, ''))); q jsonb; i public.puerta_invitaciones%rowtype;
begin
  if auth.uid() is null or public.rol_en(p_cuenta) is distinct from 'admin' then raise exception 'Sólo un administrador puede invitar al equipo.' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('puerta-equipo:' || p_cuenta::text, 0));
  select * into c from public.cuentas where id = p_cuenta;
  if char_length(co) > 254 or co !~ '^[^[:space:]@,;<>]+@[^[:space:]@,;<>]+\.[^[:space:]@,;<>]+$' then raise exception 'Escribe un correo válido.' using errcode = '22023'; end if;
  if c.producto = 'restaurant' then raise exception 'En Restaurant se invita desde Personal, con su puesto y su PIN.' using errcode = '22023'; end if;
  if not (p_rol in ('admin','ventas','diseno','produccion')) then raise exception 'Elige su puesto.' using errcode = '22023'; end if;
  if c.producto = 'tiendita' and p_rol <> 'admin' then raise exception 'En Store, quien atiende la caja se da de alta en Personal y usa su PIN.' using errcode = '22023'; end if;
  if exists (select 1 from public.membresias m join auth.users u on u.id = m.usuario_id where m.cuenta_id = p_cuenta and lower(u.email) = co) then raise exception 'Esa persona ya está en tu equipo.' using errcode = '22023'; end if;
  q := public.puerta_cupo(p_cuenta);
  if not (q->>'vigente')::boolean then raise exception 'Tu plan está suspendido. Actualiza tu pago para invitar.' using errcode = '42501'; end if;
  if (select count(*) from public.puerta_invitaciones where cuenta_id = p_cuenta and creada > now() - interval '1 hour') >= 30 then raise exception 'Ya mandaste muchas invitaciones. Intenta en una hora.' using errcode = '22023'; end if;
  update public.puerta_invitaciones set nombre = left(btrim(coalesce(p_nombre, '')), 100), rol = p_rol, vence = now() + interval '7 days' where cuenta_id = p_cuenta and correo = co and estado = 'pendiente' returning * into i;
  if i.id is not null and i.enviada > now() - interval '60 seconds' then raise exception 'Espera un minuto antes de reenviar.' using errcode = '22023'; end if;
  if i.id is null then
    if (q->>'limite')::int > 0 and (q->>'usados')::int + (q->>'pendientes')::int >= (q->>'limite')::int then raise exception 'Tu plan permite % persona(s) y ya están ocupadas.', q->>'limite' using errcode = '42501'; end if;
    insert into public.puerta_invitaciones (cuenta_id, correo, nombre, rol, creada_por) values (p_cuenta, co, left(btrim(coalesce(p_nombre, '')), 100), p_rol, auth.uid()) returning * into i;
  end if;
  return jsonb_build_object('id', i.id, 'correo', i.correo, 'nombre', i.nombre, 'rol', i.rol, 'negocio', c.nombre, 'sistema', c.producto);
end $$;
revoke all on function public.puerta_invita(uuid, text, text, text) from public, anon;
grant execute on function public.puerta_invita(uuid, text, text, text) to authenticated;

create or replace function public.puerta_equipo(p_cuenta uuid)
returns jsonb language plpgsql stable security definer set search_path = public
as $$
begin
  if auth.uid() is null or public.rol_en(p_cuenta) is distinct from 'admin' then raise exception 'Sólo un administrador puede ver al equipo.' using errcode = '42501'; end if;
  return public.puerta_cupo(p_cuenta) || jsonb_build_object(
    'equipo', coalesce((select jsonb_agg(jsonb_build_object('usuario', m.usuario_id, 'nombre', coalesce(nullif(p.nombre, ''), split_part(u.email, '@', 1)), 'correo', u.email, 'rol', m.rol, 'yo', m.usuario_id = auth.uid(), 'ultimo', u.last_sign_in_at) order by m.creado)
      from public.membresias m join auth.users u on u.id = m.usuario_id left join public.perfiles p on p.id = m.usuario_id where m.cuenta_id = p_cuenta), '[]'::jsonb),
    'invitados', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'nombre', nombre, 'correo', correo, 'rol', rol, 'vence', vence, 'vencida', vence <= now(), 'enviada', enviada) order by creada) from public.puerta_invitaciones where cuenta_id = p_cuenta and estado = 'pendiente'), '[]'::jsonb));
end $$;
revoke all on function public.puerta_equipo(uuid) from public, anon;
grant execute on function public.puerta_equipo(uuid) to authenticated;

create or replace function public.puerta_invitacion_cancela(p_id uuid)
returns boolean language plpgsql security definer set search_path = public
as $$
begin
  update public.puerta_invitaciones set estado = 'cancelada' where id = p_id and estado = 'pendiente' and public.rol_en(cuenta_id) = 'admin';
  if not found then raise exception 'Esa invitación ya no está pendiente.' using errcode = '42501'; end if;
  return true;
end $$;
revoke all on function public.puerta_invitacion_cancela(uuid) from public, anon;
grant execute on function public.puerta_invitacion_cancela(uuid) to authenticated;

-- Sólo ve invitaciones quien ya comprobó que ese correo es suyo.
create or replace function public.puerta_invitaciones_mias()
returns jsonb language sql stable security definer set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'negocio', c.nombre, 'sistema', c.producto, 'rol', i.rol, 'nombre', i.nombre) order by i.creada), '[]'::jsonb)
    from public.puerta_invitaciones i join public.cuentas c on c.id = i.cuenta_id join auth.users u on u.id = auth.uid()
   where i.estado = 'pendiente' and i.vence > now() and u.email_confirmed_at is not null and i.correo = lower(u.email)
$$;
revoke all on function public.puerta_invitaciones_mias() from public, anon;
grant execute on function public.puerta_invitaciones_mias() to authenticated;

create or replace function public.puerta_invitacion_acepta(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public
as $$
declare i public.puerta_invitaciones%rowtype; u record; q jsonb; c public.cuentas%rowtype;
begin
  if auth.uid() is null then raise exception 'Inicia sesión para continuar.' using errcode = '42501'; end if;
  select lower(email) as correo, email_confirmed_at into u from auth.users where id = auth.uid();
  select * into i from public.puerta_invitaciones where id = p_id for update;
  if not found or u.email_confirmed_at is null or i.correo <> u.correo then raise exception 'Esta invitación es para otro correo.' using errcode = '42501'; end if;
  select * into c from public.cuentas where id = i.cuenta_id;
  if i.estado = 'aceptada' and exists (select 1 from public.membresias where cuenta_id = i.cuenta_id and usuario_id = auth.uid()) then return jsonb_build_object('ok', true, 'cuenta', c.id, 'sistema', c.producto, 'negocio', c.nombre, 'rol', i.rol); end if;
  if i.estado <> 'pendiente' or i.vence <= now() then raise exception 'Esta invitación ya no sirve. Pide otra a tu negocio.' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('puerta-equipo:' || i.cuenta_id::text, 0));
  q := public.puerta_cupo(i.cuenta_id);
  if (q->>'limite')::int > 0 and (q->>'usados')::int >= (q->>'limite')::int then raise exception 'El plan de este negocio ya no tiene lugar. Avísale al dueño.' using errcode = '42501'; end if;
  perform set_config('nuvoor.puerta', 'si', true);
  insert into public.membresias (usuario_id, cuenta_id, rol) values (auth.uid(), i.cuenta_id, i.rol) on conflict (usuario_id, cuenta_id) do nothing;
  insert into public.perfiles (id, cuenta_id, cuenta_activa, nombre, correo, rol) values (auth.uid(), i.cuenta_id, i.cuenta_id, nullif(i.nombre, ''), u.correo, i.rol)
    on conflict (id) do update set cuenta_activa = excluded.cuenta_activa, cuenta_id = coalesce(public.perfiles.cuenta_id, excluded.cuenta_id), nombre = coalesce(nullif(public.perfiles.nombre, ''), excluded.nombre);
  perform set_config('nuvoor.puerta', '', true);
  update public.puerta_invitaciones set estado = 'aceptada', aceptada = now(), usuario_id = auth.uid() where id = p_id;
  return jsonb_build_object('ok', true, 'cuenta', c.id, 'sistema', c.producto, 'negocio', c.nombre, 'rol', i.rol);
end $$;
revoke all on function public.puerta_invitacion_acepta(uuid) from public, anon;
grant execute on function public.puerta_invitacion_acepta(uuid) to authenticated;

-- Sólo el servidor: apunta que el correo salió.
create or replace function public.puerta_invitacion_enviada(p_id uuid)
returns boolean language sql security definer set search_path = public
as $$ update public.puerta_invitaciones set enviada = now() where id = p_id and estado = 'pendiente' returning true $$;
revoke all on function public.puerta_invitacion_enviada(uuid) from public, anon, authenticated;
grant execute on function public.puerta_invitacion_enviada(uuid) to service_role;

-- Desde el SQL 63, a quien se invitaba al equipo no se le creaba su perfil: tenía permiso, pero Imprenta no sabía qué negocio abrirle
-- y no salía en la lista del equipo. Se les crea a los que les falte; a los demás no se les toca nada.
insert into public.perfiles (id, cuenta_id, cuenta_activa, nombre, correo, rol)
  select distinct on (u.id) u.id, m.cuenta_id, m.cuenta_id, nullif(u.raw_user_meta_data->>'nombre', ''), u.email, m.rol
    from public.membresias m join auth.users u on u.id = m.usuario_id
   where not exists (select 1 from public.perfiles p where p.id = u.id) order by u.id, m.creado
  on conflict (id) do nothing;

notify pgrst, 'reload schema';
commit;

select '171 · Equipo por correo' as migracion, (select count(*) from public.membresias m where not exists (select 1 from public.perfiles p where p.id = m.usuario_id)) as sin_perfil;
