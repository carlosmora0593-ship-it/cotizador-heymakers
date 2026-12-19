-- ============================================================
--  71 · ENTRAR Y CREAR CUENTA CON GOOGLE (SIN SALTARSE EL ALTA SEGURA)
--  19 dic 2026. Correr después de 63 (alta segura). No depende del 70 (folios). Es seguro repetirlo.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  Qué pide Carlos (19 dic): que en la entrada nueva se pueda crear cuenta
--  e iniciar sesión con Google.
--
--  Qué pasaría sin este SQL: quien ya tiene cuenta con el mismo correo
--  entra con Google sin problema. Pero una persona nueva no podría crear
--  su cuenta: Google no manda el aviso de privacidad ni el nombre del
--  negocio, y la regla del SQL 63 rechaza el alta («Database error saving
--  new user»).
--
--  Qué cambia:
--   1. Quien llega por Google (u otro proveedor) sin el aviso aceptado queda
--      sólo como usuario, SIN negocio y sin prueba. No puede ver ni guardar
--      nada.
--   2. Para tener su negocio llama a alta_con_google(), que revisa en la base
--      lo mismo que el alta con correo: cuentas nuevas abiertas o código de
--      invitación vigente, aviso de privacidad vigente aceptado, su nombre y
--      el del negocio. Nace igual: prueba de 15 días, sin timbres (SQL 69) y
--      con alta_completa = false, así que todavía tiene que capturar
--      teléfono, ciudad y estado (completar_alta del SQL 63).
--   3. crear_negocio() («Agregar un negocio») ya no le sirve a quien entró
--      por Google y todavía no tiene negocio: así no puede saltarse el paso 2.
--
--  Lo que NO cambia: el alta con correo y contraseña, los invitados del
--  equipo y del personal de Restaurant, y los negocios que ya existen.
-- ============================================================

begin;

-- ---------- 1. Al crear un usuario: los que llegan por Google no crean negocio ----------
-- Es la misma función del SQL 63 con un solo cambio (el bloque «Google»).
create or replace function public.al_crear_usuario()
returns trigger language plpgsql security definer set search_path = public
as $$
declare
  negocio uuid; sistema text;
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  proveedor text := coalesce(new.raw_app_meta_data->>'provider', 'email');
  vigente text; clave text; con_codigo boolean := false;
begin
  -- Invitados (equipo de Imprenta, personal de Restaurant): no crean negocio.
  if new.invited_at is not null
     or meta->>'nuvoor_personal_invitado' = 'true'
     or meta->>'invitado' = 'true' then
    return new;
  end if;

  -- Google (SQL 71): sin aviso ni datos del negocio. Sólo queda el usuario;
  -- el negocio se pide después con alta_con_google(), que revisa todo.
  if proveedor <> 'email' and nullif(btrim(coalesce(meta->>'aviso_privacidad', '')), '') is null then
    return new;
  end if;

  -- Interruptor del Lab: cerradas, sólo con código vigente.
  clave := upper(btrim(coalesce(meta->>'codigo', '')));
  if clave <> '' then
    con_codigo := coalesce((public.revisa_codigo(clave)->>'ok')::boolean, false);
  end if;
  if not public.altas_abiertas() and not con_codigo then
    raise exception 'ALTAS_CERRADAS' using errcode = '42501',
      hint = 'Las cuentas nuevas están cerradas. Usa un código de invitación.';
  end if;

  -- Aviso de privacidad en su versión vigente.
  select version into vigente from public.legal_versiones where documento = 'aviso_privacidad';
  if vigente is null or btrim(coalesce(meta->>'aviso_privacidad', '')) <> vigente then
    raise exception 'FALTA_AVISO_PRIVACIDAD' using errcode = '22023',
      hint = 'Acepta el aviso de privacidad para crear tu cuenta.';
  end if;

  -- Nombre de quien la abre y del negocio.
  if char_length(btrim(coalesce(meta->>'nombre', ''))) < 3
     or char_length(btrim(coalesce(meta->>'negocio', ''))) < 2 then
    raise exception 'FALTAN_DATOS' using errcode = '22023',
      hint = 'Escribe tu nombre y el nombre de tu negocio.';
  end if;

  sistema := coalesce(meta->>'producto', 'taller');
  if sistema not in ('taller','restaurant','tiendita') then sistema := 'taller'; end if;

  if exists (select 1 from pg_attribute
              where attrelid = 'public.cuentas'::regclass and attname = 'productos' and not attisdropped) then
    insert into public.cuentas (nombre, producto, productos, plan, estado, vence, es_prueba, alta_completa)
      values (left(btrim(meta->>'negocio'), 100), sistema, array[sistema],
              'prueba', 'activa', now() + interval '15 days', true, false)
      returning id into negocio;
  else
    insert into public.cuentas (nombre, producto, plan, estado, vence, es_prueba, alta_completa)
      values (left(btrim(meta->>'negocio'), 100), sistema,
              'prueba', 'activa', now() + interval '15 days', true, false)
      returning id into negocio;
  end if;
  insert into public.perfiles (id, cuenta_id, cuenta_activa, nombre, correo, rol)
    values (new.id, negocio, negocio, left(btrim(meta->>'nombre'), 100), new.email, 'admin');
  insert into public.membresias (usuario_id, cuenta_id, rol)
    values (new.id, negocio, 'admin');
  insert into public.aceptaciones_legales (usuario_id, cuenta_id, documento, version, origen)
    values (new.id, negocio, 'aviso_privacidad', vigente, 'alta')
    on conflict (usuario_id, documento, version) do nothing;
  return new;
end $$;

-- ---------- 2. Crear el negocio de quien entró con Google ----------
-- p_datos: {"nombre","negocio","producto","aviso_privacidad","codigo"}
create or replace function public.alta_con_google(p_datos jsonb)
returns uuid language plpgsql security definer set search_path = public
as $$
declare
  yo uuid := auth.uid();
  d jsonb := coalesce(p_datos, '{}'::jsonb);
  correo text; proveedor text;
  nombre text := btrim(coalesce(d->>'nombre', ''));
  nom_negocio text := btrim(coalesce(d->>'negocio', ''));
  sistema text := lower(btrim(coalesce(d->>'producto', 'taller')));
  clave text := upper(btrim(coalesce(d->>'codigo', '')));
  con_codigo boolean := false; vigente text; negocio uuid;
begin
  if yo is null then raise exception 'Inicia sesión para continuar.' using errcode = '42501'; end if;
  select u.email, coalesce(u.raw_app_meta_data->>'provider', 'email') into correo, proveedor
    from auth.users u where u.id = yo;
  if proveedor = 'email' then
    raise exception 'Esta cuenta se creó con correo; su negocio se crea al registrarse.' using errcode = '42501';
  end if;
  -- Un negocio por alta: quien ya tiene uno usa «Agregar un negocio».
  if exists (select 1 from public.membresias m where m.usuario_id = yo)
     or exists (select 1 from public.perfiles p where p.id = yo and p.cuenta_id is not null) then
    raise exception 'Tu cuenta ya tiene un negocio.' using errcode = '42501';
  end if;

  if clave <> '' then
    con_codigo := coalesce((public.revisa_codigo(clave)->>'ok')::boolean, false);
    if not con_codigo then raise exception 'Ese código de invitación ya no sirve.' using errcode = '22023'; end if;
  end if;
  if not public.altas_abiertas() and not con_codigo then
    raise exception 'ALTAS_CERRADAS' using errcode = '42501',
      hint = 'Las cuentas nuevas están cerradas. Usa un código de invitación.';
  end if;

  select version into vigente from public.legal_versiones where documento = 'aviso_privacidad';
  if vigente is null or btrim(coalesce(d->>'aviso_privacidad', '')) <> vigente then
    raise exception 'Acepta el aviso de privacidad para crear tu cuenta.' using errcode = '22023';
  end if;
  if char_length(nombre) not between 3 and 100 then raise exception 'Escribe tu nombre completo.' using errcode = '22023'; end if;
  if char_length(nom_negocio) not between 2 and 100 then raise exception 'Escribe el nombre de tu negocio.' using errcode = '22023'; end if;
  if sistema not in ('taller','restaurant','tiendita') then sistema := 'taller'; end if;

  if exists (select 1 from pg_attribute
              where attrelid = 'public.cuentas'::regclass and attname = 'productos' and not attisdropped) then
    insert into public.cuentas (nombre, producto, productos, plan, estado, vence, es_prueba, alta_completa)
      values (left(nom_negocio, 100), sistema, array[sistema],
              'prueba', 'activa', now() + interval '15 days', true, false)
      returning id into negocio;
  else
    insert into public.cuentas (nombre, producto, plan, estado, vence, es_prueba, alta_completa)
      values (left(nom_negocio, 100), sistema,
              'prueba', 'activa', now() + interval '15 days', true, false)
      returning id into negocio;
  end if;
  insert into public.perfiles (id, cuenta_id, cuenta_activa, nombre, correo, rol)
    values (yo, negocio, negocio, left(nombre, 100), correo, 'admin')
    on conflict (id) do update
      set cuenta_id = excluded.cuenta_id, cuenta_activa = excluded.cuenta_activa,
          nombre = excluded.nombre, correo = excluded.correo, rol = 'admin';
  insert into public.membresias (usuario_id, cuenta_id, rol)
    values (yo, negocio, 'admin');
  insert into public.aceptaciones_legales (usuario_id, cuenta_id, documento, version, origen)
    values (yo, negocio, 'aviso_privacidad', vigente, 'alta')
    on conflict (usuario_id, documento, version) do nothing;
  return negocio;
end $$;
revoke all on function public.alta_con_google(jsonb) from public, anon;
grant execute on function public.alta_con_google(jsonb) to authenticated;

-- ---------- 3. «Agregar un negocio» no sirve para saltarse el paso 2 ----------
-- La misma función del SQL 21 con un candado al principio.
create or replace function public.crear_negocio(nombre text, producto text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare nueva uuid; prod text;
begin
  if auth.uid() is null then raise exception 'SIN_SESION'; end if;
  if not exists (select 1 from public.membresias m where m.usuario_id = auth.uid())
     and exists (select 1 from auth.users u
                  where u.id = auth.uid()
                    and coalesce(u.raw_app_meta_data->>'provider', 'email') <> 'email') then
    raise exception 'Primero termina tu alta: acepta el aviso de privacidad y escribe los datos de tu negocio.'
      using errcode = '42501';
  end if;
  prod := lower(trim(coalesce(producto, '')));
  if prod not in ('taller','restaurant','tiendita') then
    raise exception 'PRODUCTO_NO_VALIDO';
  end if;

  insert into public.cuentas (nombre, producto, plan, estado, vence)
    values (
      coalesce(nullif(trim(nombre),''), 'Mi negocio'),
      prod,
      'prueba',
      'activa',
      now() + interval '15 days'
    )
    returning id into nueva;
  insert into public.membresias (usuario_id, cuenta_id, rol)
    values (auth.uid(), nueva, 'admin');
  return nueva;
end $$;
revoke all on function public.crear_negocio(text,text) from public;
revoke execute on function public.crear_negocio(text,text) from anon;
grant execute on function public.crear_negocio(text,text) to authenticated;

-- ---------- 4. Señal para la pantalla de entrada y el Lab ----------
create or replace function public.nuvoor_google_disponible()
returns boolean language sql immutable as $$ select true $$;
revoke all on function public.nuvoor_google_disponible() from public;
grant execute on function public.nuvoor_google_disponible() to anon, authenticated;

notify pgrst, 'reload schema';
commit;

-- ---------- Comprobación (léela en el editor SQL) ----------
select '71 · Entrar con Google' as migracion,
       public.nuvoor_google_disponible() as listo,
       (select count(*) from auth.users u
         where coalesce(u.raw_app_meta_data->>'provider','email') <> 'email'
           and not exists (select 1 from public.membresias m where m.usuario_id = u.id)) as usuarios_google_sin_negocio;
