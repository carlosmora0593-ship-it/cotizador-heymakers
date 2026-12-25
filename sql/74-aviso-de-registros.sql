-- ============================================================
--  74 · AVISO POR CADA NEGOCIO NUEVO QUE SE REGISTRA EN NUVOOR
--  22 dic 2026. Correr después de 63 (alta segura). Es seguro repetirlo.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  Qué pide Carlos (21 dic): recibir una notificación por cada usuario
--  nuevo que se registre en Nuvoor.
--
--  Cómo funciona:
--   1. Cada vez que nace un negocio (alta con correo, alta con Google o
--      «Agregar un negocio»), la base apunta el aviso en avisos_altas.
--      Esto pasa en la base, así que ninguna alta se escapa aunque se
--      haga desde otra pantalla.
--   2. En el mismo momento la base llama a la función aviso-alta, que
--      manda el correo por Resend (el mismo de los correos de Nuvoor)
--      al correo que Carlos ponga en el secreto AVISO_ALTAS_PARA.
--   3. Si el correo falla, el aviso se queda pendiente y se reintenta con
--      el siguiente registro o con el botón «Reintentar» del Lab.
--   4. El Lab muestra la lista en Negocios → Registros nuevos, con un
--      contador de los que todavía no ves.
--
--  Importante: un problema con el aviso NUNCA detiene un registro. Si la
--  llamada falla, el negocio se crea igual y el aviso queda pendiente.
--
--  Datos que viajan en el correo: nombre del negocio, sistema, plan o
--  prueba, nombre y correo de quien lo abrió, cómo entró (correo, Google,
--  código de invitación) y la fecha. Nada de contraseñas, teléfonos ni
--  datos fiscales.
-- ============================================================

begin;

-- pg_net deja que la base haga una llamada a la función sin esperar la respuesta.
create extension if not exists pg_net;

-- ---------- 1. La lista de avisos ----------
create table if not exists public.avisos_altas (
  id         bigserial primary key,
  cuenta_id  uuid unique references public.cuentas(id) on delete cascade,
  creado     timestamptz not null default now(),
  quien      uuid,                                   -- quién lo creó (vacío en el alta con correo)
  por_lab    boolean not null default false,         -- lo creó alguien del equipo de Nuvoor
  estado     text not null default 'pendiente'
             check (estado in ('pendiente','enviando','enviado','error')),
  intentos   int not null default 0,
  tomado     timestamptz,
  enviado    timestamptz,
  error      text,
  visto      timestamptz                             -- cuándo lo vio el equipo en el Lab
);
create index if not exists avisos_altas_estado_idx on public.avisos_altas(estado) where estado <> 'enviado';
alter table public.avisos_altas enable row level security;
drop policy if exists avisos_altas_ver on public.avisos_altas;
create policy avisos_altas_ver on public.avisos_altas for select using (public.es_staff());
revoke insert, update, delete on public.avisos_altas from anon, authenticated;
grant select on public.avisos_altas to authenticated;

-- ---------- 2. A dónde llamar ----------
-- Es la dirección pública del proyecto de Supabase (la misma que trae config.js)
-- más /functions/v1/aviso-alta. No es una llave. «activo» apaga los avisos sin borrar nada.
create table if not exists public.avisos_altas_ajustes (
  id          boolean primary key default true check (id),
  funcion_url text,
  activo      boolean not null default true
);
alter table public.avisos_altas_ajustes enable row level security;
revoke all on public.avisos_altas_ajustes from anon, authenticated;
insert into public.avisos_altas_ajustes (id, funcion_url)
values (true, 'https://vgobhszuziyrrgfysenk.supabase.co/functions/v1/aviso-alta')
on conflict (id) do nothing;

-- Llama a la función. Si algo falla, sólo deja una advertencia.
create or replace function public.avisos_altas_despierta()
returns void language plpgsql security definer set search_path = public
as $$
declare url text; act boolean;
begin
  select funcion_url, activo into url, act from public.avisos_altas_ajustes where id;
  if coalesce(act, false) and url like 'https://%' then
    perform net.http_post(
      url := url,
      body := '{"motivo":"alta"}'::jsonb,
      headers := '{"Content-Type":"application/json"}'::jsonb,
      timeout_milliseconds := 10000);
  end if;
exception when others then
  raise warning 'Aviso de registro: no se pudo llamar a la función (%).', sqlerrm;
end $$;
revoke all on function public.avisos_altas_despierta() from public, anon, authenticated;

-- ---------- 3. Al nacer un negocio ----------
create or replace function public.avisa_alta_nueva()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  begin
    insert into public.avisos_altas (cuenta_id, quien, por_lab)
      values (new.id, auth.uid(), coalesce(public.es_staff(), false))
      on conflict (cuenta_id) do nothing;
    perform public.avisos_altas_despierta();
  exception when others then
    -- El registro sigue aunque el aviso falle.
    raise warning 'Aviso de registro: %', sqlerrm;
  end;
  return new;
end $$;
revoke all on function public.avisa_alta_nueva() from public, anon, authenticated;
drop trigger if exists avisa_alta_nueva on public.cuentas;
create trigger avisa_alta_nueva after insert on public.cuentas
  for each row execute function public.avisa_alta_nueva();

-- ---------- 4. Los datos de un aviso (sólo para la función y el Lab) ----------
create or replace function public.avisos_altas_datos(p_cuenta uuid)
returns jsonb language plpgsql stable security definer set search_path = public
as $$
declare
  c jsonb; dueno uuid; nom text; otros int := 0;
  correo text; u_creado timestamptz; proveedor text; codigo text;
  sistemas text[]; reg jsonb;
begin
  select to_jsonb(x) into c from public.cuentas x where x.id = p_cuenta;
  if c is null then return null; end if;

  select m.usuario_id into dueno from public.membresias m
   where m.cuenta_id = p_cuenta and m.rol = 'admin' order by m.creado limit 1;
  if dueno is null then
    select p.id into dueno from public.perfiles p where p.cuenta_id = p_cuenta and p.rol = 'admin' limit 1;
  end if;
  if dueno is not null then
    select au.email, au.created_at,
           coalesce(au.raw_app_meta_data->>'provider', 'email'),
           nullif(upper(btrim(coalesce(au.raw_user_meta_data->>'codigo', ''))), '')
      into correo, u_creado, proveedor, codigo
      from auth.users au where au.id = dueno;
    select nullif(btrim(p.nombre), '') into nom from public.perfiles p where p.id = dueno;
    select count(*) into otros from public.membresias m
     where m.usuario_id = dueno and m.cuenta_id <> p_cuenta;
  end if;

  sistemas := coalesce(
    (select array_agg(value) from jsonb_array_elements_text(case when jsonb_typeof(c->'productos') = 'array' then c->'productos' else '[]'::jsonb end)),
    array[]::text[]);
  if coalesce(array_length(sistemas, 1), 0) = 0 then sistemas := array[coalesce(c->>'producto', 'taller')]; end if;

  -- Ciudad y estado sólo si ya terminó su registro (SQL 63).
  if to_regclass('public.cuentas_registro') is not null then
    execute 'select jsonb_build_object(''ciudad'', ciudad, ''estado'', estado, ''giro'', giro)
               from public.cuentas_registro where cuenta_id = $1' into reg using p_cuenta;
  end if;

  return jsonb_build_object(
    'cuenta', p_cuenta,
    'negocio', c->>'nombre',
    'sistemas', to_jsonb(sistemas),
    'plan', c->>'plan',
    'es_prueba', coalesce((c->>'es_prueba')::boolean, c->>'plan' = 'prueba'),
    'vence', c->>'vence',
    'creada', c->>'creada',
    'alta_completa', coalesce((c->>'alta_completa')::boolean, true),
    'nombre', nom,
    'correo', correo,
    'proveedor', proveedor,
    'codigo', codigo,
    -- Usuario nuevo: su usuario nació junto con este negocio y no tiene otros.
    'usuario_nuevo', (u_creado is not null and otros = 0
                      and abs(extract(epoch from ((c->>'creada')::timestamptz - u_creado))) < 86400),
    'otros_negocios', otros,
    'registro', reg
  );
end $$;
revoke all on function public.avisos_altas_datos(uuid) from public, anon, authenticated;
grant execute on function public.avisos_altas_datos(uuid) to service_role;

-- ---------- 5. Para la función aviso-alta (sólo con la llave de servicio) ----------
-- Toma hasta p_max avisos pendientes y los aparta para que no salgan dos veces.
create or replace function public.avisos_altas_toma(p_max int default 10)
returns jsonb language plpgsql security definer set search_path = public
as $$
declare r record; salida jsonb := '[]'::jsonb;
begin
  for r in
    select a.id, a.cuenta_id, a.por_lab from public.avisos_altas a
     where a.cuenta_id is not null
       and a.intentos < 5
       and (a.estado in ('pendiente','error')
            or (a.estado = 'enviando' and a.tomado < now() - interval '5 minutes'))
     order by a.id
     limit greatest(1, least(coalesce(p_max, 10), 25))
     for update skip locked
  loop
    update public.avisos_altas
       set estado = 'enviando', tomado = now(), intentos = intentos + 1
     where id = r.id;
    salida := salida || jsonb_build_array(
      coalesce(public.avisos_altas_datos(r.cuenta_id), '{}'::jsonb)
        || jsonb_build_object('aviso', r.id, 'por_lab', r.por_lab));
  end loop;
  return salida;
end $$;
revoke all on function public.avisos_altas_toma(int) from public, anon, authenticated;
grant execute on function public.avisos_altas_toma(int) to service_role;

create or replace function public.avisos_altas_marca(p_aviso bigint, p_ok boolean, p_error text default null)
returns void language sql security definer set search_path = public
as $$
  update public.avisos_altas
     set estado  = case when p_ok then 'enviado' else 'error' end,
         enviado = case when p_ok then now() else enviado end,
         error   = case when p_ok then null else left(coalesce(p_error, 'No se pudo mandar.'), 300) end
   where id = p_aviso;
$$;
revoke all on function public.avisos_altas_marca(bigint, boolean, text) from public, anon, authenticated;
grant execute on function public.avisos_altas_marca(bigint, boolean, text) to service_role;

-- ---------- 6. Para el Lab (sólo el equipo de Nuvoor) ----------
create or replace function public.lab_altas_lista(p_limite int default 50)
returns jsonb language plpgsql stable security definer set search_path = public
as $$
declare filas jsonb; sin_ver int; act boolean;
begin
  if not public.es_staff() then raise exception 'Sólo el equipo de Nuvoor.' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(f order by (f->>'avisado') desc), '[]'::jsonb) into filas from (
    select public.avisos_altas_datos(a.cuenta_id)
           || jsonb_build_object('aviso', a.id, 'avisado', a.creado, 'estado_aviso', a.estado,
                                 'enviado', a.enviado, 'error', a.error, 'visto', a.visto,
                                 'por_lab', a.por_lab) as f
      from public.avisos_altas a
     where a.cuenta_id is not null
     order by a.creado desc
     limit greatest(1, least(coalesce(p_limite, 50), 200))
  ) t where f is not null;
  select count(*) into sin_ver from public.avisos_altas where visto is null and cuenta_id is not null;
  select activo into act from public.avisos_altas_ajustes where id;
  return jsonb_build_object('filas', filas, 'sin_ver', sin_ver, 'activo', coalesce(act, false));
end $$;
revoke all on function public.lab_altas_lista(int) from public, anon;
grant execute on function public.lab_altas_lista(int) to authenticated;

create or replace function public.lab_altas_visto()
returns int language plpgsql security definer set search_path = public
as $$
declare n int;
begin
  if not public.es_staff() then raise exception 'Sólo el equipo de Nuvoor.' using errcode = '42501'; end if;
  update public.avisos_altas set visto = now() where visto is null;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.lab_altas_visto() from public, anon;
grant execute on function public.lab_altas_visto() to authenticated;

-- Vuelve a intentar los avisos que no salieron.
create or replace function public.lab_altas_reintenta()
returns int language plpgsql security definer set search_path = public
as $$
declare n int;
begin
  if not public.es_staff() then raise exception 'Sólo el equipo de Nuvoor.' using errcode = '42501'; end if;
  update public.avisos_altas set estado = 'pendiente', intentos = 0
   where estado in ('error','enviando') and cuenta_id is not null;
  get diagnostics n = row_count;
  perform public.avisos_altas_despierta();
  return n;
end $$;
revoke all on function public.lab_altas_reintenta() from public, anon;
grant execute on function public.lab_altas_reintenta() to authenticated;

-- Prender o apagar los avisos por correo (la lista del Lab sigue llenándose).
create or replace function public.lab_altas_activo(p_activo boolean)
returns boolean language plpgsql security definer set search_path = public
as $$
begin
  if not public.es_staff() then raise exception 'Sólo el equipo de Nuvoor.' using errcode = '42501'; end if;
  update public.avisos_altas_ajustes set activo = coalesce(p_activo, true) where id;
  return coalesce(p_activo, true);
end $$;
revoke all on function public.lab_altas_activo(boolean) from public, anon;
grant execute on function public.lab_altas_activo(boolean) to authenticated;

-- ---------- 7. Señal para Lab → Base de datos ----------
create or replace function public.nuvoor_aviso_altas_disponible()
returns boolean language sql immutable as $$ select true $$;
revoke all on function public.nuvoor_aviso_altas_disponible() from public, anon;
grant execute on function public.nuvoor_aviso_altas_disponible() to authenticated, service_role;

notify pgrst, 'reload schema';
commit;

-- ---------- Comprobación (léela en el editor SQL) ----------
select '74 · Aviso de registros' as migracion,
       public.nuvoor_aviso_altas_disponible() as listo,
       (select activo from public.avisos_altas_ajustes where id) as avisos_prendidos,
       (select count(*) from pg_trigger where tgname = 'avisa_alta_nueva') as disparador;
