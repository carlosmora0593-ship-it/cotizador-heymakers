-- 62 · Códigos de descuento para los cobros de Nuvoor (Stripe)
-- Los creas en Nuvoor Lab → Dinero → Códigos de descuento. El cliente escribe el código al
-- contratar y la función crear-pago lo revisa AQUÍ, en la base, antes de abrir Stripe:
-- el navegador nunca decide el monto. Stripe muestra el descuento en su pantalla de pago.
--
-- Tres tipos:
--   porcentaje    · 10 = 10 % menos.
--   monto         · 50 = $50 menos.
--   precio_final  · 10 = el cliente paga exactamente $10 (útil para probar cobros reales).
-- Stripe no cobra menos de $10 MXN: el total queda en $0 (sólo tarjeta) o en $10 o más.
--
-- Requiere los SQL 06 (staff), 18, 22 y 23 (Stripe). Se puede correr más de una vez.
-- No cambia cuentas, planes ni cobros que ya existen.

begin;

-- ---------- Tablas (el navegador no las lee directo) ----------
create table if not exists public.codigos_descuento (
  id            bigserial primary key,
  codigo        text not null unique check (codigo ~ '^[A-Z0-9][A-Z0-9-]{2,23}$'),
  tipo          text not null check (tipo in ('porcentaje','monto','precio_final')),
  valor         numeric(10,2) not null check (valor > 0),
  duracion      text not null default 'una_vez' check (duracion in ('una_vez','meses','siempre')),
  meses         int check (meses between 1 and 36),
  productos     text[] not null default '{}',              -- taller | restaurant | tiendita. Vacío = todos
  niveles       text[] not null default '{}',              -- basico | maker | pro. Vacío = todos
  ciclos        text[] not null default '{mensual,anual}',
  formas        text[] not null default '{tarjeta,oxxo}',
  desde         timestamptz not null default now(),
  hasta         timestamptz,
  usos_max      int not null default 0 check (usos_max >= 0),   -- 0 = sin tope
  uno_por_negocio boolean not null default true,
  activo        boolean not null default true,
  nota          text,
  creado        timestamptz not null default now(),
  creado_por    uuid,
  constraint codigos_descuento_porcentaje check (tipo <> 'porcentaje' or valor <= 100),
  constraint codigos_descuento_meses check ((duracion = 'meses') = (meses is not null)),
  constraint codigos_descuento_vigencia check (hasta is null or hasta > desde),
  constraint codigos_descuento_listas check (
    productos <@ array['taller','restaurant','tiendita']
    and niveles <@ array['basico','maker','pro']
    and ciclos <@ array['mensual','anual'] and cardinality(ciclos) > 0
    and formas <@ array['tarjeta','oxxo'] and cardinality(formas) > 0)
);
comment on table public.codigos_descuento is
  'Códigos de descuento para contratar Nuvoor. Se administran en el Lab; los revisa crear-pago con la llave de servicio.';

create table if not exists public.codigos_descuento_usos (
  id                 bigserial primary key,
  codigo_id          bigint not null references public.codigos_descuento(id) on delete cascade,
  cuenta_id          uuid not null references public.cuentas(id) on delete cascade,
  plan               text,
  ciclo              text,
  forma              text,
  centavos_original  int not null,
  centavos_descuento int not null,
  centavos_total     int not null,
  sesion             text unique,                           -- id de la sesión de Stripe Checkout
  estado             text not null default 'reservado' check (estado in ('reservado','pagado')),
  creado             timestamptz not null default now(),
  pagado             timestamptz
);
create index if not exists codigos_descuento_usos_codigo on public.codigos_descuento_usos(codigo_id, estado);
create index if not exists codigos_descuento_usos_cuenta on public.codigos_descuento_usos(cuenta_id, codigo_id);

alter table public.codigos_descuento enable row level security;
alter table public.codigos_descuento_usos enable row level security;
revoke all on public.codigos_descuento, public.codigos_descuento_usos from public, anon, authenticated;
grant all on public.codigos_descuento, public.codigos_descuento_usos to service_role;
grant usage, select on sequence public.codigos_descuento_id_seq, public.codigos_descuento_usos_id_seq to service_role;

-- ---------- Cálculo (una sola regla para el Lab y para el cobro) ----------
-- Devuelve el descuento en centavos, o un motivo si el total no se puede cobrar.
create or replace function public.nuvoor_descuento_calcula(p_tipo text, p_valor numeric, p_centavos int, p_forma text)
returns jsonb language plpgsql immutable set search_path=public as $$
declare d int; t int;
begin
  if p_centavos is null or p_centavos <= 0 then return jsonb_build_object('ok', false, 'motivo', 'Precio del plan desconocido.'); end if;
  d := case p_tipo
         when 'porcentaje'   then round(p_centavos * least(p_valor, 100) / 100.0)::int
         when 'monto'        then least(p_centavos, round(p_valor * 100)::int)
         when 'precio_final' then p_centavos - round(p_valor * 100)::int
         else 0 end;
  if d <= 0 then
    return jsonb_build_object('ok', false, 'motivo', 'Este código no baja el precio de este plan.');
  end if;
  t := p_centavos - d;
  if t = 0 and p_forma <> 'tarjeta' then
    return jsonb_build_object('ok', false, 'motivo', 'Con este código el total queda en $0. Ese caso sólo funciona con tarjeta.');
  end if;
  if t > 0 and t < 1000 then
    return jsonb_build_object('ok', false, 'motivo', 'Stripe no cobra menos de $10 MXN. Este código dejaría el total en $' || to_char(t / 100.0, 'FM990.00') || '.');
  end if;
  return jsonb_build_object('ok', true, 'descuento', d, 'total', t, 'original', p_centavos);
end $$;

-- ---------- Revisar y apartar (sólo la función crear-pago, con la llave de servicio) ----------
-- p_reservar=false: sólo contesta si sirve y cuánto queda (para enseñarlo antes de pagar).
-- p_reservar=true : aparta un lugar para este negocio mientras paga (2 horas).
create or replace function public.nuvoor_descuento_revisa(
  p_codigo text, p_cuenta uuid, p_producto text, p_nivel text, p_plan text,
  p_ciclo text, p_forma text, p_centavos int, p_reservar boolean default false)
returns jsonb language plpgsql security definer set search_path=public as $$
declare
  c public.codigos_descuento%rowtype;
  clave text := upper(btrim(coalesce(p_codigo, '')));
  calc jsonb; ocupados int; reserva bigint;
  nada constant text := 'Ese código no existe o ya no está disponible.';
begin
  if clave = '' then return jsonb_build_object('ok', false, 'motivo', 'Escribe el código.'); end if;
  if p_reservar then
    select * into c from public.codigos_descuento where codigo = clave for update;
  else
    select * into c from public.codigos_descuento where codigo = clave;
  end if;
  if not found or not c.activo then return jsonb_build_object('ok', false, 'motivo', nada); end if;
  if c.desde > now() then return jsonb_build_object('ok', false, 'motivo', 'Ese código todavía no empieza.'); end if;
  if c.hasta is not null and c.hasta <= now() then return jsonb_build_object('ok', false, 'motivo', 'Ese código ya venció.'); end if;
  if cardinality(c.productos) > 0 and not (p_producto = any(c.productos)) then
    return jsonb_build_object('ok', false, 'motivo', 'Ese código no aplica a este sistema.'); end if;
  if cardinality(c.niveles) > 0 and not (p_nivel = any(c.niveles)) then
    return jsonb_build_object('ok', false, 'motivo', 'Ese código no aplica a este plan.'); end if;
  if not (p_ciclo = any(c.ciclos)) then
    return jsonb_build_object('ok', false, 'motivo', case when p_ciclo = 'anual' then 'Ese código no aplica al pago anual.' else 'Ese código sólo aplica al pago anual.' end); end if;
  if not (p_forma = any(c.formas)) then
    return jsonb_build_object('ok', false, 'motivo', case when p_forma = 'oxxo' then 'Ese código no aplica con OXXO. Paga con tarjeta.' else 'Ese código sólo aplica con OXXO.' end); end if;
  if c.uno_por_negocio and exists (select 1 from public.codigos_descuento_usos u
       where u.codigo_id = c.id and u.cuenta_id = p_cuenta and u.estado = 'pagado') then
    return jsonb_build_object('ok', false, 'motivo', 'Este negocio ya usó ese código.'); end if;
  if c.usos_max > 0 then
    select count(*) into ocupados from public.codigos_descuento_usos u
     where u.codigo_id = c.id and u.cuenta_id <> p_cuenta
       and (u.estado = 'pagado' or u.creado > now() - interval '2 hours');
    if ocupados >= c.usos_max then return jsonb_build_object('ok', false, 'motivo', 'Ese código ya no tiene lugares disponibles.'); end if;
  end if;

  calc := public.nuvoor_descuento_calcula(c.tipo, c.valor, p_centavos, p_forma);
  if not (calc->>'ok')::boolean then return calc; end if;

  if p_reservar then
    -- Un solo apartado por negocio y código: si vuelve a intentar, se reemplaza.
    delete from public.codigos_descuento_usos
     where codigo_id = c.id and cuenta_id = p_cuenta and estado = 'reservado';
    insert into public.codigos_descuento_usos(codigo_id, cuenta_id, plan, ciclo, forma, centavos_original, centavos_descuento, centavos_total)
    values (c.id, p_cuenta, p_plan, p_ciclo, p_forma, p_centavos, (calc->>'descuento')::int, (calc->>'total')::int)
    returning id into reserva;
  end if;

  return calc || jsonb_build_object('codigo', c.codigo, 'tipo', c.tipo, 'valor', c.valor,
    'duracion', c.duracion, 'meses', c.meses, 'reserva', reserva);
end $$;

-- La sesión de Stripe queda ligada al apartado.
create or replace function public.nuvoor_descuento_liga(p_reserva bigint, p_sesion text)
returns boolean language plpgsql security definer set search_path=public as $$
begin
  update public.codigos_descuento_usos set sesion = p_sesion where id = p_reserva and estado = 'reservado';
  return found;
end $$;

-- El aviso de Stripe (webhook-stripe) confirma el uso cuando el pago entra. Repetible.
create or replace function public.nuvoor_descuento_confirma(p_sesion text, p_codigo text, p_cuenta uuid, p_original int, p_total int)
returns boolean language plpgsql security definer set search_path=public as $$
declare cid bigint;
begin
  update public.codigos_descuento_usos set estado = 'pagado', pagado = coalesce(pagado, now()) where sesion = p_sesion;
  if found then return true; end if;
  -- El apartado se reemplazó por otro intento, pero esta sesión sí se pagó: se registra igual.
  select id into cid from public.codigos_descuento where codigo = upper(btrim(coalesce(p_codigo, '')));
  if cid is null then return false; end if;
  insert into public.codigos_descuento_usos(codigo_id, cuenta_id, centavos_original, centavos_descuento, centavos_total, sesion, estado, pagado)
  values (cid, p_cuenta, coalesce(p_original, 0), greatest(coalesce(p_original, 0) - coalesce(p_total, 0), 0), coalesce(p_total, 0), p_sesion, 'pagado', now())
  on conflict (sesion) do update set estado = 'pagado', pagado = coalesce(codigos_descuento_usos.pagado, now());
  return true;
end $$;

-- ---------- Lab (sólo el equipo de Nuvoor) ----------
create or replace function public.lab_descuentos_lista()
returns jsonb language plpgsql stable security definer set search_path=public as $$
begin
  if not public.es_staff() then raise exception 'Sólo el equipo de Nuvoor.' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(to_jsonb(c) || jsonb_build_object(
      'pagados',  (select count(*) from public.codigos_descuento_usos u where u.codigo_id = c.id and u.estado = 'pagado'),
      'apartados',(select count(*) from public.codigos_descuento_usos u where u.codigo_id = c.id and u.estado = 'reservado' and u.creado > now() - interval '2 hours'),
      'descontado',(select coalesce(sum(u.centavos_descuento), 0) from public.codigos_descuento_usos u where u.codigo_id = c.id and u.estado = 'pagado'),
      'ultimo',   (select max(u.pagado) from public.codigos_descuento_usos u where u.codigo_id = c.id and u.estado = 'pagado'))
    order by c.activo desc, c.creado desc) from public.codigos_descuento c), '[]'::jsonb);
end $$;

create or replace function public.lab_descuento_guarda(p_datos jsonb)
returns jsonb language plpgsql security definer set search_path=public as $$
declare r public.codigos_descuento%rowtype; v_id bigint := nullif(p_datos->>'id', '')::bigint;
begin
  if not public.es_staff() then raise exception 'Sólo el equipo de Nuvoor.' using errcode = '42501'; end if;
  if v_id is null then
    insert into public.codigos_descuento(codigo, tipo, valor, duracion, meses, productos, niveles, ciclos, formas,
                                         desde, hasta, usos_max, uno_por_negocio, activo, nota, creado_por)
    values (upper(btrim(p_datos->>'codigo')), p_datos->>'tipo', (p_datos->>'valor')::numeric,
            coalesce(p_datos->>'duracion', 'una_vez'), nullif(p_datos->>'meses', '')::int,
            case when jsonb_typeof(p_datos->'productos') = 'array' then array(select jsonb_array_elements_text(p_datos->'productos')) else '{}'::text[] end,
            case when jsonb_typeof(p_datos->'niveles') = 'array' then array(select jsonb_array_elements_text(p_datos->'niveles')) else '{}'::text[] end,
            case when jsonb_typeof(p_datos->'ciclos') = 'array' then array(select jsonb_array_elements_text(p_datos->'ciclos')) else '{mensual,anual}'::text[] end,
            case when jsonb_typeof(p_datos->'formas') = 'array' then array(select jsonb_array_elements_text(p_datos->'formas')) else '{tarjeta,oxxo}'::text[] end,
            coalesce(nullif(p_datos->>'desde', '')::timestamptz, now()), nullif(p_datos->>'hasta', '')::timestamptz,
            coalesce(nullif(p_datos->>'usos_max', '')::int, 0), coalesce((p_datos->>'uno_por_negocio')::boolean, true),
            coalesce((p_datos->>'activo')::boolean, true), nullif(btrim(coalesce(p_datos->>'nota', '')), ''), auth.uid())
    returning * into r;
  else
    update public.codigos_descuento set
      tipo = coalesce(p_datos->>'tipo', tipo), valor = coalesce((p_datos->>'valor')::numeric, valor),
      duracion = coalesce(p_datos->>'duracion', duracion),
      meses = case when p_datos ? 'meses' then nullif(p_datos->>'meses', '')::int else meses end,
      productos = case when jsonb_typeof(p_datos->'productos') = 'array' then array(select jsonb_array_elements_text(p_datos->'productos')) else productos end,
      niveles = case when jsonb_typeof(p_datos->'niveles') = 'array' then array(select jsonb_array_elements_text(p_datos->'niveles')) else niveles end,
      ciclos = case when jsonb_typeof(p_datos->'ciclos') = 'array' then array(select jsonb_array_elements_text(p_datos->'ciclos')) else ciclos end,
      formas = case when jsonb_typeof(p_datos->'formas') = 'array' then array(select jsonb_array_elements_text(p_datos->'formas')) else formas end,
      desde = coalesce(nullif(p_datos->>'desde', '')::timestamptz, desde),
      hasta = case when p_datos ? 'hasta' then nullif(p_datos->>'hasta', '')::timestamptz else hasta end,
      usos_max = coalesce(nullif(p_datos->>'usos_max', '')::int, usos_max),
      uno_por_negocio = coalesce((p_datos->>'uno_por_negocio')::boolean, uno_por_negocio),
      activo = coalesce((p_datos->>'activo')::boolean, activo),
      nota = case when p_datos ? 'nota' then nullif(btrim(coalesce(p_datos->>'nota', '')), '') else nota end
    where id = v_id returning * into r;
    if not found then raise exception 'Ese código ya no existe.'; end if;
  end if;
  return to_jsonb(r);
exception
  when unique_violation then raise exception 'Ya existe un código con ese nombre.' using errcode = '23505';
  when check_violation then raise exception 'Revisa los datos del código: %', sqlerrm using errcode = '23514';
end $$;

create or replace function public.lab_descuento_activo(p_id bigint, p_activo boolean)
returns boolean language plpgsql security definer set search_path=public as $$
begin
  if not public.es_staff() then raise exception 'Sólo el equipo de Nuvoor.' using errcode = '42501'; end if;
  update public.codigos_descuento set activo = p_activo where id = p_id;
  return found;
end $$;

-- Para que Lab → Base de datos sepa que este SQL ya corrió.
create or replace function public.nuvoor_descuentos_disponible()
returns boolean language sql immutable set search_path=public as $$ select true $$;

revoke all on function public.nuvoor_descuento_calcula(text, numeric, int, text) from public, anon;
revoke all on function public.nuvoor_descuento_revisa(text, uuid, text, text, text, text, text, int, boolean) from public, anon, authenticated;
revoke all on function public.nuvoor_descuento_liga(bigint, text) from public, anon, authenticated;
revoke all on function public.nuvoor_descuento_confirma(text, text, uuid, int, int) from public, anon, authenticated;
revoke all on function public.lab_descuentos_lista() from public, anon;
revoke all on function public.lab_descuento_guarda(jsonb) from public, anon;
revoke all on function public.lab_descuento_activo(bigint, boolean) from public, anon;
revoke all on function public.nuvoor_descuentos_disponible() from public, anon;
grant execute on function public.nuvoor_descuento_calcula(text, numeric, int, text) to authenticated, service_role;
grant execute on function public.nuvoor_descuento_revisa(text, uuid, text, text, text, text, text, int, boolean),
                          public.nuvoor_descuento_liga(bigint, text),
                          public.nuvoor_descuento_confirma(text, text, uuid, int, int) to service_role;
grant execute on function public.lab_descuentos_lista(), public.lab_descuento_guarda(jsonb),
                          public.lab_descuento_activo(bigint, boolean), public.nuvoor_descuentos_disponible() to authenticated;

notify pgrst, 'reload schema';
commit;
select '62 · Códigos de descuento' as migracion;
