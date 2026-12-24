-- ============================================================
--  94 · Dos planes, Maker y Pro, y el complemento Multisucursal
--  Para Imprenta, Restaurant y Store. Va DESPUÉS de todos los SQL
--  hasta el 93 (en especial 51, 52, 62, 63, 65, 67 y 69).
--  Se puede correr más de una vez.
--  Antes se llamaba 54; se renumeró el 24 dic 2026 porque el 67
--  reescribe aplica_pago y, corrido en orden, borraba los planes nuevos.
--
--  Qué hace:
--  1. Pasa las cuentas viejas a los planes nuevos UNA sola vez
--     (queda anotado en planes_v2_cambios; correrlo otra vez no
--     vuelve a mover a nadie):
--       Imprenta  Básico → Maker · Maker → Maker · Pro → Pro
--       Restaurant/Store  Estándar (basico) → Maker
--                         Multiempresa (maker o multiempresa) → Pro
--  2. Maker abre el 100 % de los módulos: ya no hay FUNCION_PRO,
--     FUNCION_MAKER ni topes de cotizaciones y clientes.
--  3. Códigos de curso (Hey Makers): todos activan Maker completo.
--  4. Timbres al mes: Maker 30, Pro 200, más 30 por cada sucursal
--     del complemento (plan_timbres.por_sucursal), en una sola bolsa
--     para la principal y sus sucursales. Se revisan ANTES de timbrar; si se
--     acabaron, se usa el saldo de paquetes de recarga y si tampoco
--     hay, la base no deja reservar la factura (TIMBRES_AGOTADOS).
--  5. Paquetes de recarga: salen de Productos y servicios del Lab
--     (tipo «timbres», precio con IVA). El saldo no caduca.
--  6. Ajusta los mapas de transferencia (aplica_pago), conceptos de
--     factura, personal con PIN y el cambio de plan desde el Lab.
--
--  NO toca el SQL 52 ni el 65 (fiscal_pos_reserva sigue igual: el tope
--  es un disparador aparte) ni la función facturacion-suscripcion.
--  Sólo las facturas reales (ambiente 'live', SQL 65) gastan timbres;
--  las de prueba no cuentan.
-- ============================================================
begin;

-- ---------- 0. Bitácora de la migración ----------
create table if not exists public.planes_v2_cambios (
  cuenta_id   uuid primary key references public.cuentas(id) on delete cascade,
  producto    text,
  plan_antes  text not null,
  plan_nuevo  text not null,
  cambiado    timestamptz not null default now()
);
alter table public.planes_v2_cambios enable row level security;
revoke all on public.planes_v2_cambios from anon, authenticated;
drop policy if exists planes_v2_staff on public.planes_v2_cambios;
create policy planes_v2_staff on public.planes_v2_cambios for select to authenticated using (public.es_staff());
grant select on public.planes_v2_cambios to authenticated;

create table if not exists public.planes_v2_corrida (
  id       boolean primary key default true check (id),
  corrida  timestamptz not null default now()
);
revoke all on public.planes_v2_corrida from anon, authenticated;

-- ---------- 1. Pasar las cuentas viejas (una sola vez) ----------
do $$
declare r record; nuevo text; ya boolean;
begin
  select exists(select 1 from public.planes_v2_corrida) into ya;
  if ya then return; end if;   -- ya se corrió: los planes que haya hoy son de los nuevos
  perform set_config('makers.cambio_autorizado', 'si', true);
  for r in select id, coalesce(producto,'taller') producto, plan from public.cuentas
            where plan in ('basico','maker','multiempresa') for update loop
    nuevo := case
      when r.plan = 'basico' then 'maker'
      when r.plan = 'multiempresa' then 'pro'
      when r.plan = 'maker' and r.producto in ('restaurant','tiendita') then 'pro'
      else r.plan end;
    if nuevo is distinct from r.plan then
      update public.cuentas set plan = nuevo where id = r.id;
      insert into public.planes_v2_cambios(cuenta_id, producto, plan_antes, plan_nuevo)
      values (r.id, r.producto, r.plan, nuevo) on conflict (cuenta_id) do nothing;
    end if;
  end loop;
  perform set_config('makers.cambio_autorizado', '', true);
  insert into public.planes_v2_corrida default values;
end $$;

-- ---------- 2. Maker abre todo ----------
--  Mismo disparador de siempre sobre documentos; sólo cambia el nivel.
--  'basico' y 'multiempresa' quedan como alias por si llega un aviso viejo.
create or replace function public.limite_del_plan()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare c record; nivel int;
begin
  select * into c from public.cuentas where id = new.cuenta_id;

  if new.coleccion = 'soporte' then
    new.actualizado := now();
    return new;
  end if;

  nivel := case c.plan
             when 'maker' then 2
             when 'basico' then 2
             when 'pro' then 3
             when 'multiempresa' then 3
             when 'prueba' then 3
             else 0
           end;
  if nivel = 0 then raise exception 'SIN_PLAN'; end if;
  if c.estado <> 'activa' or c.vence < now() then
    raise exception 'SUSCRIPCION_VENCIDA';
  end if;

  new.actualizado := now();
  return new;
end $$;

-- ---------- 3. Códigos de curso: siempre Maker ----------
update public.codigos set plan = 'maker' where plan is distinct from 'maker';
alter table public.codigos drop constraint if exists codigos_plan_check;
alter table public.codigos add constraint codigos_plan_check check (plan = 'maker');
alter table public.codigos alter column plan set default 'maker';

-- Un Lab viejo todavía en caché podría mandar 'basico' o 'pro': se vuelve Maker.
create or replace function public.codigos_solo_maker()
returns trigger language plpgsql set search_path = public as $$
begin new.plan := 'maker'; return new; end $$;
drop trigger if exists aa_codigos_solo_maker on public.codigos;
create trigger aa_codigos_solo_maker before insert or update of plan on public.codigos
  for each row execute function public.codigos_solo_maker();

-- Quien ya canjeó un código Básico y sigue en su prueba, pasa a Maker.
do $$
begin
  perform set_config('makers.cambio_autorizado', 'si', true);
  update public.cuentas set plan = 'maker'
   where plan = 'basico' and es_prueba and codigo is not null;
  perform set_config('makers.cambio_autorizado', '', true);
end $$;

create or replace function public.nuevo_codigo(
  p_curso text,
  p_lugares int default 0,
  p_dias int default 15,
  p_plan text default 'maker',      -- se conserva por compatibilidad; siempre es Maker
  p_valido_dias int default 60
)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare nuevo text; intentos int := 0;
begin
  if not public.es_staff() then
    raise exception 'Solo el equipo de Hey Makers genera códigos';
  end if;
  loop
    nuevo := 'HM-' || string_agg(
      substr('ABCDEFGHJKLMNPQRTUVWXYZ2346789', (random()*29)::int + 1, 1), '')
      from generate_series(1, 6);
    exit when not exists (select 1 from public.codigos where codigo = nuevo);
    intentos := intentos + 1;
    if intentos > 20 then raise exception 'No pude generar un código libre'; end if;
  end loop;

  insert into public.codigos (codigo, curso, plan, dias, usos_max, vence)
    values (nuevo, p_curso, 'maker', p_dias, greatest(0, p_lugares),
            now() + (greatest(1, p_valido_dias) || ' days')::interval);

  return jsonb_build_object('codigo', nuevo, 'curso', p_curso, 'plan', 'maker',
                            'dias', p_dias, 'lugares', p_lugares);
end $$;
grant execute on function public.nuevo_codigo(text, int, int, text, int) to authenticated;

-- ---------- 4. Cambio de plan desde el Lab ----------
create or replace function public.staff_cambia_plan(
  p_cuenta    uuid,
  p_plan      text default null,
  p_vence     timestamptz default null,
  p_estado    text default null,
  p_ciclo     text default null,
  p_es_prueba boolean default null,
  p_motivo    text default null
)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare antes public.cuentas%rowtype; despues public.cuentas%rowtype; mi_correo text; v_plan text;
begin
  if not public.es_staff() then
    raise exception 'Solo el equipo de Hey Makers puede cambiar un plan';
  end if;

  select * into antes from public.cuentas where id = p_cuenta;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'Esa cuenta no existe.');
  end if;

  -- Un Lab viejo en caché puede mandar los nombres anteriores.
  v_plan := case p_plan when 'basico' then 'maker' when 'multiempresa' then 'pro' else p_plan end;
  if v_plan is not null and v_plan not in ('ninguno','maker','pro','prueba') then
    return jsonb_build_object('ok', false, 'motivo', 'Plan desconocido: ' || p_plan);
  end if;
  if p_estado is not null and p_estado not in ('activa','vencida','cancelada') then
    return jsonb_build_object('ok', false, 'motivo', 'Estado desconocido: ' || p_estado);
  end if;

  perform set_config('makers.cambio_autorizado', 'si', true);
  update public.cuentas
     set plan      = coalesce(v_plan, plan),
         vence     = coalesce(p_vence, vence),
         estado    = coalesce(p_estado, estado),
         ciclo     = coalesce(p_ciclo, ciclo),
         es_prueba = coalesce(p_es_prueba, es_prueba)
   where id = p_cuenta
   returning * into despues;
  perform set_config('makers.cambio_autorizado', '', true);

  select u.email into mi_correo from auth.users u where u.id = auth.uid();

  insert into public.lab_bitacora (cuenta_id, quien, correo, que, antes, despues)
  values (p_cuenta, auth.uid(), mi_correo,
          coalesce(p_motivo, 'Cambio de suscripción desde Makers Lab'),
          jsonb_build_object('plan', antes.plan,   'estado', antes.estado,
                             'vence', antes.vence, 'ciclo', antes.ciclo, 'es_prueba', antes.es_prueba),
          jsonb_build_object('plan', despues.plan, 'estado', despues.estado,
                             'vence', despues.vence,'ciclo', despues.ciclo,'es_prueba', despues.es_prueba));

  return jsonb_build_object('ok', true, 'plan', despues.plan, 'estado', despues.estado,
                            'vence', despues.vence);
end $$;
grant execute on function public.staff_cambia_plan(uuid, text, timestamptz, text, text, boolean, text) to authenticated;

-- ---------- 5. Transferencias: claves viejas y nuevas ----------
create or replace function public.plan_interno_de(p_clave text)
returns text language sql immutable set search_path = public as $$
  select case p_clave
    when 'imprenta_maker_v2' then 'maker'
    when 'imprenta_pro_v2' then 'pro'
    when 'restaurant_maker_v2' then 'maker'
    when 'restaurant_pro_v2' then 'pro'
    when 'store_maker_v2' then 'maker'
    when 'store_pro_v2' then 'pro'
    -- Claves anteriores: se respetan con el plan nuevo que les toca.
    when 'imprenta_basico' then 'maker'
    when 'imprenta_maker' then 'maker'
    when 'imprenta_pro' then 'pro'
    when 'restaurant_estandar' then 'maker'
    when 'restaurant_multi' then 'pro'
    when 'store_estandar' then 'maker'
    when 'store_multi' then 'pro'
    when 'taller_basico' then 'maker'
    when 'taller_maker' then 'maker'
    when 'taller_pro' then 'pro'
    when 'rest_normal' then 'maker'
    when 'rest_multi' then 'pro'
    when 'tienda_normal' then 'maker'
    when 'tienda_multi' then 'pro'
    else null end
$$;
grant execute on function public.plan_interno_de(text) to authenticated, service_role;

alter table public.pagos_pendientes add column if not exists sucursales int not null default 0;
alter table public.pagos_pendientes drop constraint if exists pagos_pendientes_sucursales_check;
alter table public.pagos_pendientes add constraint pagos_pendientes_sucursales_check check (sucursales between 0 and 4);
create or replace function public.aplica_pago(p_id bigint)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  p public.pagos_pendientes%rowtype;
  v timestamptz;
  plan_interno text;
  permiso_anterior text;
begin
  if not public.es_staff() then
    raise exception 'Sólo el staff del Lab puede aplicar un pago';
  end if;

  select * into p from public.pagos_pendientes where id = p_id and estado = 'esperando' for update;
  if not found then
    raise exception 'Ese pago no existe o ya se había aplicado';
  end if;

  plan_interno := public.plan_interno_de(p.plan);
  if plan_interno is null then
    raise exception 'El plan de esta transferencia no se reconoce';
  end if;

  select greatest(coalesce(vence, now()), now()) into v
    from public.cuentas where id = p.cuenta_id for update;
  v := v + (case when p.ciclo = 'anual' then interval '1 year' else interval '1 month' end) + interval '1 day';

  -- Como el 67: guarda y regresa el permiso que ya traía la transacción.
  permiso_anterior := current_setting('makers.cambio_autorizado', true);
  perform set_config('makers.cambio_autorizado', 'si', true);
  update public.cuentas
     set plan = plan_interno,
         estado = 'activa',
         ciclo = p.ciclo,
         vence = v,
         forma_pago = p.forma,
         cobro_fallido = null,
         sucursales_extra = least(greatest(coalesce(p.sucursales, 0), 0), 4)
   where id = p.cuenta_id;
  perform set_config('makers.cambio_autorizado', coalesce(permiso_anterior, ''), true);

  update public.pagos_pendientes
     set estado = 'pagado', aplicado = now(), aplicado_por = auth.uid()
   where id = p_id;
end $$;
revoke all on function public.aplica_pago(bigint) from public, anon;
grant execute on function public.aplica_pago(bigint) to authenticated;

-- ---------- 6. Personal con PIN (meseros, cajeros, producción) ----------
--  Maker conserva su tope de 15 perfiles con PIN; Pro queda sin tope
--  práctico (999). El tope de 5 usuarios de Maker es de cuentas con
--  correo y contraseña (equipo), no de PIN.
create or replace function public.nuvoor_personal_limite(p_producto text, p_plan text)
returns integer language sql immutable set search_path = public as $$
  select case
    when coalesce(p_plan,'ninguno') = 'ninguno' then 0
    when p_plan in ('pro','multiempresa','prueba') then 999
    else 15 end;
$$;
revoke all on function public.nuvoor_personal_limite(text,text) from public;

create or replace function public.rest_personal_cupo(p_cuenta uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_plan text; v_producto text; v_owner uuid; v_ids uuid[]; v_n integer;
begin
  select plan, producto into v_plan, v_producto from public.cuentas where id = p_cuenta;
  if v_producto in ('restaurant','tiendita','taller') and v_plan in ('pro','multiempresa') then
    select usuario_id into v_owner from public.membresias where cuenta_id = p_cuenta and rol = 'admin' order by creado, usuario_id limit 1;
    select array_agg(c.id) into v_ids from public.cuentas c where c.producto = v_producto and c.plan in ('pro','multiempresa') and
      (c.id = p_cuenta or v_owner = (select m.usuario_id from public.membresias m where m.cuenta_id = c.id and m.rol = 'admin' order by m.creado, m.usuario_id limit 1));
  else v_ids := array[p_cuenta]; end if;
  select count(*) into v_n from public.rest_personal_accesos where cuenta_id = any(v_ids) and activo;
  return jsonb_build_object('cuentas', to_jsonb(v_ids), 'limite', public.nuvoor_personal_limite(v_producto, v_plan),
    'usados', v_n, 'bloqueo', coalesce(v_owner::text, p_cuenta::text));
end $$;

create or replace function public.rest_personal_listar(p_cuenta uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_cuenta public.cuentas%rowtype; v_lista jsonb;
begin
  if not public.rest_personal_admin(p_cuenta) then raise exception 'No puedes administrar este equipo.' using errcode = '42501'; end if;
  select * into v_cuenta from public.cuentas where id = p_cuenta;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', d.cuerpo->>'id', 'nombre', d.cuerpo->>'nombre', 'rol', d.cuerpo->>'rol',
    'activo', coalesce((d.cuerpo->>'activo')::boolean, true),
    'pinConfigurado', coalesce(d.cuerpo->>'pin_hash','') <> '',
    'accesoId', a.id, 'correo', a.correo, 'estado', coalesce(a.estado, 'sin_acceso'),
    'enviada', a.enviada, 'aceptada', a.aceptada
  ) order by lower(d.cuerpo->>'nombre')), '[]') into v_lista
  from public.documentos d left join public.rest_personal_accesos a on a.cuenta_id = d.cuenta_id and a.persona_id = d.cuerpo->>'id'
  where d.cuenta_id = p_cuenta and d.coleccion = 'rest_equipo' and coalesce(d.cuerpo->>'eventoId','') = ''
    and d.cuerpo->>'_eliminado' is distinct from 'true';
  return jsonb_build_object('personas', v_lista, 'cuenta', p_cuenta, 'nombre', v_cuenta.nombre,
    'limite', (public.rest_personal_cupo(p_cuenta)->>'limite')::integer,
    'usados', (public.rest_personal_cupo(p_cuenta)->>'usados')::integer,
    'plan', case v_cuenta.plan when 'pro' then 'Pro' when 'multiempresa' then 'Pro'
                               when 'prueba' then 'Prueba' when 'ninguno' then 'Sin plan' else 'Maker' end);
end $$;

-- ---------- 7. Timbres incluidos ----------
-- Complemento Multisucursal (sección 10): la principal de cada sucursal.
alter table public.cuentas add column if not exists principal_id uuid references public.cuentas(id) on delete set null;
alter table public.cuentas add column if not exists sucursales_extra int not null default 0;
create or replace function public.sucursal_principal(p_cuenta uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select coalesce((select principal_id from public.cuentas where id = p_cuenta), p_cuenta)
$$;
revoke all on function public.sucursal_principal(uuid) from public, anon, authenticated;
-- Timbres que suma cada sucursal del complemento. Se cambia aquí, por plan.
alter table public.plan_timbres add column if not exists por_sucursal int not null default 30;
insert into public.plan_timbres (plan, incluye, sobre) values
  ('maker', 30, 0), ('pro', 200, 0), ('basico', 30, 0), ('multiempresa', 200, 0)
on conflict (plan) do update set incluye = excluded.incluye, sobre = excluded.sobre;

-- Saldo de paquetes: lo que entra (recargas) y lo que se gasta (consumos).
create table if not exists public.timbres_recargas (
  id              bigserial primary key,
  cuenta_id       uuid not null references public.cuentas(id) on delete cascade,
  cantidad        int not null check (cantidad between 1 and 100000),
  paquete         text,
  importe_centavos bigint not null default 0 check (importe_centavos >= 0),
  origen          text not null default 'stripe' check (origen in ('stripe','lab','ajuste')),
  referencia      text not null unique check (length(referencia) between 4 and 220),
  prueba          boolean not null default true,
  creado          timestamptz not null default now()
);
create index if not exists timbres_recargas_cuenta on public.timbres_recargas(cuenta_id);
create table if not exists public.timbres_consumos (
  factura_id  uuid primary key references public.fiscal_pos_facturas(id) on delete cascade,
  cuenta_id   uuid not null references public.cuentas(id) on delete cascade,
  creado      timestamptz not null default now()
);
create index if not exists timbres_consumos_cuenta on public.timbres_consumos(cuenta_id);
alter table public.timbres_recargas enable row level security;
alter table public.timbres_consumos enable row level security;
revoke all on public.timbres_recargas, public.timbres_consumos from anon, authenticated;
grant select, insert on public.timbres_recargas to service_role;
grant select, insert on public.timbres_consumos to service_role;

-- Las cuentas que comparten timbres: la principal y las sucursales ligadas
-- a ella con el complemento Multisucursal (sección 10). La principal va primero.
create or replace function public.timbres_grupo(p_cuenta uuid)
returns uuid[] language plpgsql stable security definer set search_path = public as $$
declare v_p uuid := public.sucursal_principal(p_cuenta); v_ids uuid[];
begin
  select array_agg(c.id order by (c.id <> v_p), c.creado, c.id) into v_ids
    from public.cuentas c where c.id = v_p or c.principal_id = v_p;
  return coalesce(v_ids, array[p_cuenta]);
end $$;
revoke all on function public.timbres_grupo(uuid) from public, anon, authenticated;

-- Cuántos van y cuántos quedan este mes (hora de Ciudad de México).
-- p_excluir: la factura que se está reservando, para no contarla dos veces.
create or replace function public.timbres_cupo(p_cuenta uuid, p_excluir uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_plan text; v_extra int; v_grupo uuid[]; v_incluye int; v_mes date; v_plan_usados int; v_extra_mes int; v_saldo int;
begin
  perform 1 from public.cuentas where id = p_cuenta;
  if not found then raise exception 'No se encontró el negocio'; end if;
  -- El plan y las sucursales pagadas son los de la principal.
  select plan, sucursales_extra into v_plan, v_extra from public.cuentas where id = public.sucursal_principal(p_cuenta);
  v_grupo := public.timbres_grupo(p_cuenta);
  select coalesce(incluye, 0) + coalesce(por_sucursal, 0) * least(greatest(coalesce(v_extra, 0), 0), 4)
    into v_incluye from public.plan_timbres where plan = coalesce(v_plan, 'ninguno');
  v_incluye := coalesce(v_incluye, 0);
  v_mes := date_trunc('month', now() at time zone 'America/Mexico_City')::date;
  select count(*) filter (where k.factura_id is null), count(*) filter (where k.factura_id is not null)
    into v_plan_usados, v_extra_mes
    from public.fiscal_pos_facturas f left join public.timbres_consumos k on k.factura_id = f.id
   where f.cuenta_id = any(v_grupo)
     and f.ambiente = 'live'                      -- las de prueba no gastan timbres (SQL 65)
     and date_trunc('month', f.creado at time zone 'America/Mexico_City')::date = v_mes
     and f.id is distinct from p_excluir;
  select coalesce((select sum(cantidad) from public.timbres_recargas where cuenta_id = any(v_grupo)), 0)
       - coalesce((select count(*) from public.timbres_consumos where cuenta_id = any(v_grupo)), 0)
    into v_saldo;
  return jsonb_build_object(
    'plan', coalesce(v_plan, 'ninguno'),
    'mes', to_char(v_mes, 'YYYY-MM'),
    'incluye', v_incluye,
    'usados', v_plan_usados,
    'restantes', greatest(0, v_incluye - v_plan_usados),
    'extra_usados_mes', v_extra_mes,
    'saldo', greatest(0, v_saldo),
    'disponibles', greatest(0, v_incluye - v_plan_usados) + greatest(0, v_saldo),
    'sucursales', coalesce(array_length(v_grupo, 1), 1),
    'sucursales_pagadas', coalesce(v_extra, 0));
end $$;
revoke all on function public.timbres_cupo(uuid, uuid) from public, anon, authenticated;
grant execute on function public.timbres_cupo(uuid, uuid) to service_role;

-- El candado: corre al reservar una factura nueva (original o refacturación),
-- antes de que se llame al proveedor. No modifica fiscal_pos_reserva.
create or replace function public.timbres_revisa()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_grupo uuid[]; v jsonb;
begin
  if new.ambiente is distinct from 'live' then
    return new;                                         -- factura de prueba: no gasta timbres
  end if;
  v_grupo := public.timbres_grupo(new.cuenta_id);
  perform pg_advisory_xact_lock(hashtextextended('timbres:' || v_grupo[1]::text, 0));
  v := public.timbres_cupo(new.cuenta_id, new.id);
  if (v->>'restantes')::int > 0 then
    return new;                                         -- lo cubre el plan
  end if;
  if (v->>'saldo')::int > 0 then
    insert into public.timbres_consumos(factura_id, cuenta_id) values (new.id, new.cuenta_id)
      on conflict (factura_id) do nothing;              -- sale del paquete
    return new;
  end if;
  raise exception 'TIMBRES_AGOTADOS: ya usaste los % timbres de tu plan este mes. Compra un paquete de timbres para seguir facturando.', v->>'incluye'
    using errcode = 'P0001', hint = 'timbres_agotados';
end $$;
drop trigger if exists zz_timbres_revisa on public.fiscal_pos_facturas;
create trigger zz_timbres_revisa after insert on public.fiscal_pos_facturas
  for each row execute function public.timbres_revisa();

-- Abona un paquete pagado. Idempotente por referencia (sesión de Stripe).
create or replace function public.timbres_acredita(p_cuenta uuid, p_cantidad int, p_paquete text,
  p_centavos bigint, p_referencia text, p_prueba boolean default true, p_origen text default 'stripe')
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.timbres_recargas%rowtype;
begin
  if p_cantidad is null or p_cantidad < 1 or length(coalesce(p_referencia,'')) < 4 then
    raise exception 'Datos del paquete inválidos';
  end if;
  insert into public.timbres_recargas(cuenta_id, cantidad, paquete, importe_centavos, origen, referencia, prueba)
  values (p_cuenta, p_cantidad, p_paquete, coalesce(p_centavos,0), coalesce(p_origen,'stripe'), p_referencia, coalesce(p_prueba,true))
  on conflict (referencia) do nothing;
  select * into strict r from public.timbres_recargas where referencia = p_referencia;
  if r.cuenta_id <> p_cuenta or r.cantidad <> p_cantidad then
    raise exception 'La referencia ya corresponde a otro paquete';
  end if;
  return public.timbres_cupo(p_cuenta);
end $$;
revoke all on function public.timbres_acredita(uuid,int,text,bigint,text,boolean,text) from public, anon, authenticated;
grant execute on function public.timbres_acredita(uuid,int,text,bigint,text,boolean,text) to service_role;

-- Los paquetes que se venden: los conceptos activos de tipo «timbres».
-- La cantidad sale de la clave (timbres_100) o del texto («100 timbres»).
-- precio_centavos es lo que se cobra (con IVA); base_centavos e iva_aparte sirven
-- para enseñar «$150 + IVA» en pantalla.
create or replace function public.timbres_paquetes()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('clave', clave, 'cantidad', cantidad,
           'precio_centavos', total, 'base_centavos', precio_centavos, 'iva_aparte', not precio_incluye_iva,
           'concepto', concepto) order by cantidad, total), '[]'::jsonb)
    from (select clave, concepto, precio_centavos, precio_incluye_iva,
                 case when precio_incluye_iva then precio_centavos
                      else round(precio_centavos * (1 + iva))::bigint end as total,
                 coalesce(substring(clave from '^timbres_([0-9]{1,6})$'),
                          substring(concepto from '([0-9]{1,6}) timbres'))::int as cantidad
            from public.lab_conceptos
           where tipo = 'timbres' and activo and precio_centavos > 0) x
   where cantidad > 0
$$;
revoke all on function public.timbres_paquetes() from public, anon;
grant execute on function public.timbres_paquetes() to authenticated, service_role;

-- Lo que ve el negocio en su pantalla de facturar y en Mi plan.
create or replace function public.timbres_estado(p_cuenta uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_cuenta uuid := coalesce(p_cuenta, public.mi_cuenta());
begin
  if v_cuenta is null or (public.rol_en(v_cuenta) is null and not public.es_staff()) then
    raise exception 'Sin permiso en este negocio' using errcode = '42501';
  end if;
  return public.timbres_cupo(v_cuenta) || jsonb_build_object('paquetes', public.timbres_paquetes());
end $$;
revoke all on function public.timbres_estado(uuid) from public, anon;
grant execute on function public.timbres_estado(uuid) to authenticated;

-- mis_timbres (sql 09) contaba una tabla que nadie llena; ahora cuenta lo real.
create or replace function public.mis_timbres(p_periodo date default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  if public.mi_cuenta() is null then return jsonb_build_object('plan','ninguno','incluye',0,'usados',0,'restantes',0); end if;
  v := public.timbres_cupo(public.mi_cuenta());
  return v || jsonb_build_object('periodo', (v->>'mes') || '-01', 'excedente', 0, 'precio_extra', 0, 'por_cobrar', 0);
end $$;
grant execute on function public.mis_timbres(date) to authenticated;

-- ---------- 8. Conceptos de factura de los planes nuevos ----------
--  Mismo formato y claves SAT que los aprobados (81112106 / E48 / serie N).
--  Los de antes se quedan para los pagos viejos.
--  Precios 2026 MÁS IVA (decisión de Carlos, 14 dic 2026): $199 + IVA y $499 + IVA al
--  mes, promoción $99 + IVA y $199 + IVA, paquetes de timbres 100 por $150 + IVA y
--  500 por $600 + IVA. precio_incluye_iva = false: el IVA se suma al precio.
insert into public.lab_conceptos (clave, tipo, concepto, clave_sat, unidad_sat, precio_centavos, precio_incluye_iva, serie, orden, nota) values
 ('imprenta_maker_v2_mes',   'suscripcion', 'Suscripción mensual Nuvoor Imprenta - Plan Maker',                                  '81112106','E48', 19900, false, 'N', 11, 'Planes 2026: 1 sucursal, 5 usuarios, 30 timbres. Más IVA.'),
 ('imprenta_pro_v2_mes',     'suscripcion', 'Suscripción mensual Nuvoor Imprenta - Plan Pro',                                    '81112106','E48', 49900, false, 'N', 12, 'Planes 2026: usuarios sin límite, 200 timbres. Más IVA.'),
 ('restaurant_maker_v2_mes', 'suscripcion', 'Suscripción mensual Nuvoor Restaurant - Plan Maker',                                '81112106','E48', 19900, false, 'N', 13, 'Planes 2026. Más IVA.'),
 ('restaurant_pro_v2_mes',   'suscripcion', 'Suscripción mensual Nuvoor Restaurant - Plan Pro',                                  '81112106','E48', 49900, false, 'N', 14, 'Planes 2026. Más IVA.'),
 ('store_maker_v2_mes',      'suscripcion', 'Suscripción mensual Nuvoor Store - Plan Maker',                                     '81112106','E48', 19900, false, 'N', 15, 'Planes 2026. Más IVA.'),
 ('store_pro_v2_mes',        'suscripcion', 'Suscripción mensual Nuvoor Store - Plan Pro',                                       '81112106','E48', 49900, false, 'N', 16, 'Planes 2026. Más IVA.'),
 ('promocion_maker_v2',      'promocion',   'Promoción de apertura Plan Maker, meses 1 a 3',                                     '81112106','E48',  9900, false, 'N', 81, 'Se factura como el plan de $199 + IVA con descuento hasta $99 + IVA.'),
 ('promocion_pro_v2',        'promocion',   'Promoción de apertura Plan Pro, meses 1 a 3',                         '81112106','E48', 19900, false, 'N', 82, 'Se factura como el plan de $499 + IVA con descuento hasta $199 + IVA.'),
 ('sucursal_maker_v2_mes',   'suscripcion', 'Complemento Multisucursal Nuvoor, sucursal adicional del Plan Maker',              '81112106','E48', 14900, false, 'N', 17, 'Por sucursal, hasta 4 además de la principal. Más IVA.'),
 ('sucursal_pro_v2_mes',     'suscripcion', 'Complemento Multisucursal Nuvoor, sucursal adicional del Plan Pro',                '81112106','E48', 29800, false, 'N', 18, 'Por sucursal, hasta 4 además de la principal. Más IVA.'),
 ('timbres_500',             'timbres',     'Paquete de 500 timbres adicionales de facturación electrónica Nuvoor',              '84111506','E48', 60000, false, 'T', 91, 'Más IVA.')
on conflict (clave) do nothing;
-- Si una corrida anterior de este SQL ya los dejó con IVA incluido, se pasan a más IVA.
-- Sólo se tocan los renglones que siguen con el precio original: lo editado a mano en el Lab se respeta.
update public.lab_conceptos set precio_incluye_iva = false, actualizado = now()
 where precio_incluye_iva
   and ((clave in ('imprenta_maker_v2_mes','restaurant_maker_v2_mes','store_maker_v2_mes') and precio_centavos = 19900)
     or (clave in ('imprenta_pro_v2_mes','restaurant_pro_v2_mes','store_pro_v2_mes') and precio_centavos = 49900)
     or (clave = 'promocion_maker_v2' and precio_centavos = 9900)
     or (clave = 'promocion_pro_v2' and precio_centavos = 19900)
     or (clave = 'timbres_100' and precio_centavos = 15000));

create or replace function public.facturacion_concepto_de_plan(p_plan text, p_producto text)
returns text language sql immutable set search_path = public as $$
  select case
    when coalesce(p_plan,'') ~ '^timbres' then p_plan
    when coalesce(p_plan,'') ~ '_v2$' then
      case when coalesce(p_producto,'taller') = 'restaurant' then
             case when p_plan ~ 'pro' then 'restaurant_pro_v2_mes' else 'restaurant_maker_v2_mes' end
           when p_producto = 'tiendita' then
             case when p_plan ~ 'pro' then 'store_pro_v2_mes' else 'store_maker_v2_mes' end
           else case when p_plan ~ 'pro' then 'imprenta_pro_v2_mes' else 'imprenta_maker_v2_mes' end end
    when coalesce(p_producto,'taller') = 'restaurant' then
      case when coalesce(p_plan,'') ~ '(multi|pro)' then 'multi_restaurant_mes' else 'restaurant_mes' end
    when p_producto = 'tiendita' then
      case when coalesce(p_plan,'') ~ '(multi|pro)' then 'multi_store_mes' else 'store_mes' end
    when coalesce(p_plan,'') ~ 'pro' then 'imprenta_pro_mes'
    when coalesce(p_plan,'') ~ 'maker' then 'imprenta_maker_mes'
    when coalesce(p_plan,'') ~ 'basico' then 'imprenta_basico_mes'
    else null end
$$;
revoke all on function public.facturacion_concepto_de_plan(text,text) from public, anon;
grant execute on function public.facturacion_concepto_de_plan(text,text) to authenticated, service_role;

-- ---------- 10. Complemento Multisucursal (decisión de Carlos, 24 dic 2026) ----------
-- Maker y Pro son dos planes aparte. Multisucursal se suma a cualquiera y da
-- hasta 4 sucursales además de la principal: $149 + IVA al mes por sucursal en
-- Maker y $298 + IVA en Pro (el cobro lo pone crear-pago). La principal guarda
-- cuántas pagó (sucursales_extra); cada sucursal es un negocio con principal_id.
-- Las sucursales siguen el plan, el estado y el vencimiento de su principal, y
-- comparten la bolsa de timbres (sección 7).
alter table public.cuentas drop constraint if exists cuentas_sucursales_extra_check;
alter table public.cuentas add constraint cuentas_sucursales_extra_check check (sucursales_extra between 0 and 4);
alter table public.cuentas drop constraint if exists cuentas_principal_no_propia;
alter table public.cuentas add constraint cuentas_principal_no_propia check (principal_id is null or principal_id <> id);
create index if not exists cuentas_por_principal on public.cuentas(principal_id) where principal_id is not null;

-- Desde el navegador nadie cambia su principal ni las sucursales pagadas.
create or replace function public.protege_sucursales()
returns trigger language plpgsql set search_path = public as $$
begin
  if coalesce(current_setting('makers.cambio_autorizado', true), '') = 'si' then return new; end if;
  -- Rol de quien llama (PostgREST lo pone en la sesión; dentro de funciones
  -- security definer current_user ya no es el del navegador).
  if coalesce(nullif(current_setting('request.jwt.claim.role', true), ''),
              nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'role',
              current_user::text) in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.principal_id := null; new.sucursales_extra := 0;
    else
      new.principal_id := old.principal_id; new.sucursales_extra := old.sucursales_extra;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists protege_sucursales on public.cuentas;
create trigger protege_sucursales before insert or update on public.cuentas
  for each row execute function public.protege_sucursales();

-- Cuando cambia la principal, sus sucursales la siguen. Las que sobran (si
-- pagó menos de las que tiene) quedan vencidas hasta que se paguen o se desliguen.
create or replace function public.sucursales_siguen_principal()
returns trigger language plpgsql security definer set search_path = public as $$
declare permiso text;
begin
  if new.principal_id is not null then return null; end if;
  if (new.plan, new.estado, new.vence, new.ciclo, new.sucursales_extra)
     is not distinct from (old.plan, old.estado, old.vence, old.ciclo, old.sucursales_extra) then return null; end if;
  if not exists (select 1 from public.cuentas where principal_id = new.id) then return null; end if;
  permiso := current_setting('makers.cambio_autorizado', true);
  perform set_config('makers.cambio_autorizado', 'si', true);
  with s as (select id, row_number() over (order by creado, id) n from public.cuentas where principal_id = new.id)
  update public.cuentas c
     set plan = new.plan, ciclo = new.ciclo, vence = new.vence,
         estado = case when s.n <= new.sucursales_extra then new.estado else 'vencida' end
    from s where c.id = s.id;
  perform set_config('makers.cambio_autorizado', coalesce(permiso, ''), true);
  return null;
end $$;
drop trigger if exists zz_sucursales_siguen_principal on public.cuentas;
create trigger zz_sucursales_siguen_principal after update on public.cuentas
  for each row execute function public.sucursales_siguen_principal();

-- Lo que el webhook de Stripe aplica ahora también trae las sucursales pagadas.
create or replace function public.stripe_aplica(
 p_cuenta uuid,p_token uuid,p_evento text,p_sesion text,p_cambios jsonb,p_sumar text default null)
returns boolean language plpgsql security definer set search_path=public as $$
declare c public.cuentas%rowtype; v timestamptz;
begin
 perform 1 from public.stripe_control where cuenta_id=p_cuenta and token=p_token
 and hasta>clock_timestamp() for update;
 if not found then raise exception 'La operación de cobro perdió su turno'; end if;
 if p_evento is null or p_evento='' then raise exception 'Falta el evento'; end if;
 select * into strict c from public.cuentas where id=p_cuenta for update;
 insert into public.stripe_entregas(evento,cuenta_id,sesion)
 values(p_evento,p_cuenta,p_sesion) on conflict do nothing;
 if not found then return false; end if;
 if p_sumar is not null then
   if p_sumar not in ('mensual','anual') or p_sesion is null then raise exception 'Periodo inválido'; end if;
   v := greatest(coalesce(c.vence,now()),now())
      + case when p_sumar='anual' then interval '1 year' else interval '1 month' end + interval '1 day';
 end if;
 update public.cuentas set
   plan=coalesce(p_cambios->>'plan',plan),
   ciclo=coalesce(p_cambios->>'ciclo',ciclo),
   estado=coalesce(p_cambios->>'estado',estado),
   forma_pago=coalesce(p_cambios->>'forma_pago',forma_pago),
   stripe_suscripcion=coalesce(p_cambios->>'stripe_suscripcion',stripe_suscripcion),
   vence=coalesce(v,(p_cambios->>'vence')::timestamptz,vence),
   cobro_fallido=case when p_cambios ? 'cobro_fallido' then (p_cambios->>'cobro_fallido')::timestamptz else cobro_fallido end,
   pago_previo=pago_previo or coalesce((p_cambios->>'pago_previo')::boolean,false),
   sucursales_extra=case when p_cambios ? 'sucursales_extra'
     then least(greatest(coalesce((p_cambios->>'sucursales_extra')::int,0),0),4) else sucursales_extra end
 where id=p_cuenta;
 return true;
end $$;
revoke all on function public.stripe_aplica(uuid,uuid,text,text,jsonb,text) from public,anon,authenticated;
grant execute on function public.stripe_aplica(uuid,uuid,text,text,jsonb,text) to service_role;

-- El dueño agrega una sucursal desde su negocio principal. Nace con el plan
-- de la principal y pide sus datos de alta (SQL 63) antes de guardar nada.
create or replace function public.crear_sucursal(p_principal uuid, p_nombre text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare pr public.cuentas%rowtype; usadas int; nueva uuid; permiso text;
begin
  if auth.uid() is null then raise exception 'SIN_SESION'; end if;
  select * into pr from public.cuentas where id = p_principal for update;
  if not found then raise exception 'No se encontró el negocio principal'; end if;
  if pr.principal_id is not null then raise exception 'Agrega la sucursal desde el negocio principal'; end if;
  if not exists (select 1 from public.membresias where cuenta_id = p_principal and usuario_id = auth.uid() and rol = 'admin') then
    raise exception 'Sólo el administrador del negocio principal puede agregar sucursales' using errcode = '42501';
  end if;
  if pr.estado <> 'activa' or pr.plan not in ('maker','pro') or (pr.vence is not null and pr.vence <= now()) then
    raise exception 'Tu plan necesita estar activo para agregar sucursales';
  end if;
  select count(*) into usadas from public.cuentas where principal_id = p_principal;
  if usadas >= pr.sucursales_extra then
    raise exception 'SIN_SUCURSALES_LIBRES: ya usaste las % sucursales de tu complemento', pr.sucursales_extra
      using hint = 'Agrega sucursales al complemento Multisucursal desde Mi plan.';
  end if;
  permiso := current_setting('makers.cambio_autorizado', true);
  perform set_config('makers.cambio_autorizado', 'si', true);
  insert into public.cuentas (id, nombre, producto, plan, estado, vence, ciclo, es_prueba, principal_id, alta_completa)
    values (gen_random_uuid(), coalesce(nullif(left(trim(coalesce(p_nombre,'')), 120), ''), left(pr.nombre, 100) || ' · sucursal ' || (usadas + 2)),
            pr.producto, pr.plan, pr.estado, pr.vence, pr.ciclo, false, p_principal, false)
    returning id into nueva;
  insert into public.membresias (usuario_id, cuenta_id, rol) values (auth.uid(), nueva, 'admin');
  perform set_config('makers.cambio_autorizado', coalesce(permiso, ''), true);
  return nueva;
end $$;
revoke all on function public.crear_sucursal(uuid, text) from public, anon;
grant execute on function public.crear_sucursal(uuid, text) to authenticated;

-- Para Mi plan: sucursales pagadas, usadas y la lista, a quien es del negocio.
create or replace function public.sucursales_estado(p_cuenta uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_p uuid; pr public.cuentas%rowtype; v_lista jsonb; v_admin boolean;
begin
  if auth.uid() is null or not exists (select 1 from public.membresias where cuenta_id = p_cuenta and usuario_id = auth.uid()) then
    raise exception 'Sin permiso para este negocio' using errcode = '42501';
  end if;
  v_p := public.sucursal_principal(p_cuenta);
  select * into pr from public.cuentas where id = v_p;
  v_admin := exists (select 1 from public.membresias where cuenta_id = v_p and usuario_id = auth.uid() and rol = 'admin');
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'nombre', c.nombre, 'estado', c.estado) order by c.creado, c.id), '[]'::jsonb)
    into v_lista from public.cuentas c where c.principal_id = v_p;
  return jsonb_build_object(
    'principal', v_p, 'es_principal', v_p = p_cuenta, 'principal_nombre', pr.nombre,
    'pagadas', pr.sucursales_extra, 'usadas', jsonb_array_length(v_lista),
    'libres', greatest(pr.sucursales_extra - jsonb_array_length(v_lista), 0),
    'puede_agregar', v_admin and pr.plan in ('maker','pro') and pr.estado = 'activa' and (pr.vence is null or pr.vence > now())
                     and pr.sucursales_extra > jsonb_array_length(v_lista),
    'sucursales', v_lista);
end $$;
revoke all on function public.sucursales_estado(uuid) from public, anon;
grant execute on function public.sucursales_estado(uuid) to authenticated;

-- Lab: cuántas sucursales pagó un negocio (cortesía o arreglo manual) y ligar
-- o desligar un negocio que ya existía como sucursal de otro.
create or replace function public.lab_sucursales_extra(p_cuenta uuid, p_cantidad int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare antes int; permiso text;
begin
  if not public.es_staff() then raise exception 'Sólo el equipo de Nuvoor' using errcode = '42501'; end if;
  if p_cantidad is null or p_cantidad not between 0 and 4 then raise exception 'Las sucursales extra van de 0 a 4'; end if;
  select sucursales_extra into antes from public.cuentas where id = p_cuenta and principal_id is null for update;
  if not found then raise exception 'Elige un negocio principal, no una sucursal'; end if;
  permiso := current_setting('makers.cambio_autorizado', true);
  perform set_config('makers.cambio_autorizado', 'si', true);
  update public.cuentas set sucursales_extra = p_cantidad where id = p_cuenta;
  perform set_config('makers.cambio_autorizado', coalesce(permiso, ''), true);
  insert into public.lab_bitacora (cuenta_id, quien, que, antes, despues)
    values (p_cuenta, auth.uid(), 'Cambió las sucursales del complemento', jsonb_build_object('sucursales_extra', antes), jsonb_build_object('sucursales_extra', p_cantidad));
  return public.lab_sucursales(p_cuenta);
end $$;

create or replace function public.lab_liga_sucursal(p_sucursal uuid, p_principal uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.cuentas%rowtype; pr public.cuentas%rowtype; usadas int; permiso text;
begin
  if not public.es_staff() then raise exception 'Sólo el equipo de Nuvoor' using errcode = '42501'; end if;
  select * into s from public.cuentas where id = p_sucursal for update;
  if not found then raise exception 'No se encontró la sucursal'; end if;
  if p_principal is not null then
    select * into pr from public.cuentas where id = p_principal for update;
    if not found or pr.principal_id is not null then raise exception 'La principal debe ser un negocio principal'; end if;
    if p_principal = p_sucursal then raise exception 'Un negocio no puede ser su propia sucursal'; end if;
    if coalesce(pr.producto,'taller') <> coalesce(s.producto,'taller') then raise exception 'La sucursal debe ser del mismo sistema que la principal'; end if;
    if exists (select 1 from public.cuentas where principal_id = p_sucursal) then raise exception 'Ese negocio ya tiene sus propias sucursales'; end if;
    select count(*) into usadas from public.cuentas where principal_id = p_principal and id <> p_sucursal;
    if usadas >= pr.sucursales_extra then raise exception 'La principal ya usa las % sucursales que pagó', pr.sucursales_extra; end if;
  end if;
  permiso := current_setting('makers.cambio_autorizado', true);
  perform set_config('makers.cambio_autorizado', 'si', true);
  update public.cuentas set principal_id = p_principal where id = p_sucursal;
  if p_principal is not null then
    update public.cuentas set plan = pr.plan, estado = pr.estado, vence = pr.vence, ciclo = pr.ciclo where id = p_sucursal;
  end if;
  perform set_config('makers.cambio_autorizado', coalesce(permiso, ''), true);
  insert into public.lab_bitacora (cuenta_id, quien, que, antes, despues)
    values (p_sucursal, auth.uid(), case when p_principal is null then 'Desligó la sucursal' else 'Ligó la sucursal a su principal' end,
            jsonb_build_object('principal_id', s.principal_id), jsonb_build_object('principal_id', p_principal));
  return public.lab_sucursales(coalesce(p_principal, s.principal_id, p_sucursal));
end $$;

create or replace function public.lab_sucursales(p_cuenta uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_p uuid; pr public.cuentas%rowtype;
begin
  if not public.es_staff() then raise exception 'Sólo el equipo de Nuvoor' using errcode = '42501'; end if;
  v_p := public.sucursal_principal(p_cuenta);
  select * into pr from public.cuentas where id = v_p;
  return jsonb_build_object('principal', v_p, 'principal_nombre', pr.nombre, 'plan', pr.plan, 'pagadas', pr.sucursales_extra,
    'sucursales', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'nombre', c.nombre, 'estado', c.estado) order by c.creado, c.id)
                              from public.cuentas c where c.principal_id = v_p), '[]'::jsonb));
end $$;
revoke all on function public.lab_sucursales(uuid), public.lab_sucursales_extra(uuid, int), public.lab_liga_sucursal(uuid, uuid) from public, anon;
grant execute on function public.lab_sucursales(uuid), public.lab_sucursales_extra(uuid, int), public.lab_liga_sucursal(uuid, uuid) to authenticated;

-- ---------- 11. Facturar desde la ficha con precios más IVA ----------
-- Iguales a las del SQL 53, salvo que ahora aceptan conceptos con precio más
-- IVA (los de este SQL) y los facturan con su precio con IVA.
create or replace function public.lab_cuenta_pagos(p_cuenta uuid)
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare v_producto text;
begin
  if not public.es_staff() then
    raise exception 'Sólo el equipo de Nuvoor' using errcode = '42501';
  end if;
  if not public.lab_puede_facturar() then
    return jsonb_build_object('puede_facturar', false, 'filas', '[]'::jsonb);
  end if;
  select producto into v_producto from public.cuentas where id = p_cuenta;
  if not found then raise exception 'No se encontró el negocio'; end if;
  return jsonb_build_object(
    'puede_facturar', true,
    'ambiente', 'pruebas',
    'conexion', (select jsonb_build_object('disponible', disponible, 'mensaje', mensaje)
                   from public.facturapi_conexion where id),
    'mes', to_char(public.nuvoor_mes_mx(now()), 'YYYY-MM'),
    'conceptos', coalesce((
      select jsonb_agg(jsonb_build_object(
               'clave', clave, 'tipo', tipo, 'concepto', concepto, 'clave_sat', clave_sat,
               'unidad_sat', unidad_sat, 'unidad_nombre', unidad_nombre,
               'precio_centavos', case when precio_incluye_iva then precio_centavos
                                       else round(precio_centavos * (1 + iva))::bigint end,
               'iva', iva, 'serie', serie) order by orden, id)
        from public.lab_conceptos
       where activo and precio_centavos > 0
         and tipo in ('suscripcion','timbres','otro')), '[]'::jsonb),
    'filas', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.pagado desc) from (
        select p.id pago_id, split_part(p.referencia, ':', 1) via, p.importe_centavos, p.moneda,
               p.pagado, p.plan, p.ciclo, p.prueba, p.origen,
               coalesce(f.forma_pago, p.forma_pago,
                        case when p.referencia like 'checkout:%' then '01'
                             when p.referencia like 'invoice:%' then '04' end) forma_pago,
               coalesce(f.concepto_clave, public.facturacion_concepto_de_plan(p.plan, v_producto)) concepto,
               public.nuvoor_mes_mx(p.pagado) < public.nuvoor_mes_mx(now()) mes_cerrado,
               f.id factura_id, f.estado, f.uuid_sat, f.serie, f.folio, f.motivo, f.receptor,
               f.proveedor_id is not null documento,
               (f.pdf_ref is not null) pdf, (f.xml_ref is not null) xml,
               exists(select 1 from public.facturapi_cola q where q.factura_id = f.id and q.solicitada) en_cola
          from public.pagos_suscripcion p
          left join public.facturas_suscripcion f on f.pago_id = p.id
         where p.cuenta_id = p_cuenta
         order by p.pagado desc
         limit 24) x), '[]'::jsonb));
end $$;
revoke all on function public.lab_cuenta_pagos(uuid) from public, anon;
grant execute on function public.lab_cuenta_pagos(uuid) to authenticated;

create or replace function public.lab_factura_manual(p_cuenta uuid, p_pago uuid, p_datos jsonb)
returns jsonb language plpgsql security definer set search_path=public as $$
declare
  v_rfc text := upper(btrim(coalesce(p_datos #>> '{receptor,rfc}', '')));
  v_razon text := upper(btrim(regexp_replace(coalesce(p_datos #>> '{receptor,razon}', ''), '\s+', ' ', 'g')));
  v_regimen text := btrim(coalesce(p_datos #>> '{receptor,regimen}', ''));
  v_cp text := btrim(coalesce(p_datos #>> '{receptor,cp}', ''));
  v_uso text := btrim(coalesce(p_datos #>> '{receptor,uso}', ''));
  v_forma text := btrim(coalesce(p_datos ->> 'forma_pago', ''));
  v_cant integer;
  v_con public.lab_conceptos%rowtype;
  v_pago public.pagos_suscripcion%rowtype;
  v_fac public.facturas_suscripcion%rowtype;
  v_importe bigint;
  v_fecha date;
  v_precio bigint;
  v_desc bigint;
  v_item jsonb;
  v_body jsonb;
begin
  if not public.lab_puede_facturar() then
    raise exception 'Necesitas permiso de facturación del dueño de Nuvoor' using errcode = '42501';
  end if;
  if not exists (select 1 from public.cuentas where id = p_cuenta) then
    raise exception 'No se encontró el negocio';
  end if;

  -- Receptor, como viene en su constancia.
  if v_rfc in ('XAXX010101000', 'XEXX010101000') then
    raise exception 'Público en general no se factura aparte: va en la factura global del mes.';
  end if;
  if v_rfc !~ '^[A-ZÑ&]{3,4}[0-9]{6}[A-Z0-9]{3}$' then
    raise exception 'Revisa el RFC: 12 o 13 caracteres, como en su constancia.';
  end if;
  if length(v_razon) not between 1 and 300 then
    raise exception 'Falta la razón social, igual que en su constancia.';
  end if;
  if v_regimen not in ('601','603','605','606','607','608','610','611','612','614','615','616','620','621','622','623','624','625','626') then
    raise exception 'Elige el régimen fiscal de su constancia.';
  end if;
  if v_cp !~ '^[0-9]{5}$' then
    raise exception 'El código postal lleva 5 números.';
  end if;
  if v_uso not in ('G01','G03','S01') then
    raise exception 'Elige el uso del CFDI.';
  end if;
  if v_forma not in ('01','03','04','28') then
    raise exception 'Elige la forma de pago.';
  end if;

  select * into v_con from public.lab_conceptos
   where clave = p_datos ->> 'concepto' and activo and precio_centavos > 0
     and tipo in ('suscripcion','timbres','otro');
  if not found then
    raise exception 'Elige un producto o servicio activo de Productos y servicios.';
  end if;
  begin
    v_cant := coalesce(nullif(p_datos ->> 'cantidad', '')::integer, 1);
  exception when others then
    raise exception 'La cantidad va de 1 a 24.';
  end;
  if v_cant not between 1 and 24 then
    raise exception 'La cantidad va de 1 a 24.';
  end if;

  if p_pago is null then
    -- Cobro que no pasó por Stripe: se anota como pago del negocio.
    begin
      v_importe := round((p_datos ->> 'importe')::numeric * 100)::bigint;
      v_fecha := (p_datos ->> 'fecha')::date;
    exception when others then
      raise exception 'Escribe el importe y la fecha del cobro.';
    end;
    if v_importe is null or v_importe <= 0 or v_importe > 10000000 then
      raise exception 'Escribe el importe que cobraste, con IVA.';
    end if;
    if v_fecha is null or v_fecha > (now() at time zone 'America/Mexico_City')::date
       or date_trunc('month', v_fecha)::date <> public.nuvoor_mes_mx(now()) then
      raise exception 'La fecha del cobro tiene que ser de este mes y no puede ser futura.';
    end if;
    insert into public.pagos_suscripcion
      (cuenta_id, referencia, importe_centavos, moneda, pagado, plan, ciclo, prueba, origen, forma_pago, registro)
    values
      (p_cuenta, 'manual:' || gen_random_uuid(), v_importe, 'mxn',
       (v_fecha + time '12:00') at time zone 'America/Mexico_City',
       v_con.clave, '', true, 'manual', v_forma, auth.uid())
    returning * into v_pago;
  else
    select * into v_pago from public.pagos_suscripcion
     where id = p_pago and cuenta_id = p_cuenta for update;
    if not found then raise exception 'Ese pago no es de este negocio.'; end if;
  end if;

  if v_pago.moneda <> 'mxn' then
    raise exception 'Sólo se facturan pagos en pesos.';
  end if;
  if not v_pago.prueba then
    raise exception 'Este pago es real y la facturación real todavía no está prendida. Se activa con la llave Live de Facturapi.';
  end if;
  if public.nuvoor_mes_mx(v_pago.pagado) < public.nuvoor_mes_mx(now()) then
    raise exception 'Ese pago es de un mes cerrado: va en la factura global y ya no se factura aparte.';
  end if;

  insert into public.facturas_suscripcion (cuenta_id, pago_id, periodo, concepto, total, estado, motivo)
  values (p_cuenta, v_pago.id, public.nuvoor_mes_mx(v_pago.pagado), v_con.concepto,
          v_pago.importe_centavos / 100.0, 'pendiente', 'En cola para timbrar')
  on conflict (pago_id) where pago_id is not null do nothing;
  select * into v_fac from public.facturas_suscripcion where pago_id = v_pago.id for update;

  if v_fac.estado = 'timbrada' and v_fac.uuid_sat is not null then
    raise exception 'Este pago ya tiene factura (%). Reenvía la misma; no se timbra otra.',
      coalesce(nullif(coalesce(v_fac.serie,'') || coalesce(v_fac.folio,''), ''), 'sin folio');
  end if;
  if v_fac.estado = 'cancelada' then
    raise exception 'La factura de este pago está cancelada.';
  end if;
  if exists (select 1 from public.facturapi_cola
              where factura_id = v_fac.id and solicitada and hasta is not null and hasta > now()) then
    raise exception 'Esta factura se está timbrando en este momento. Espera unos segundos.';
  end if;

  if v_fac.proveedor_id is not null then
    -- Facturapi ya tiene el documento: se reanuda el mismo, sin cambiar nada.
    update public.facturapi_cola set solicitada = true, solicitante = auth.uid(), actualizada = clock_timestamp()
     where factura_id = v_fac.id;
    insert into public.lab_bitacora (cuenta_id, quien, que, despues)
    values (p_cuenta, auth.uid(), 'Reanudó factura manual (prueba)', jsonb_build_object('factura', v_fac.id));
    return jsonb_build_object('factura_id', v_fac.id, 'pago_id', v_pago.id, 'reanuda', true);
  end if;

  -- Importes: precio con IVA × cantidad; si se cobró menos, la diferencia es descuento.
  -- Desde el SQL 94 hay precios más IVA: la factura lleva el precio con IVA.
  if not v_con.precio_incluye_iva then
    v_con.precio_centavos := round(v_con.precio_centavos * (1 + v_con.iva))::bigint;
  end if;
  v_precio := v_con.precio_centavos * v_cant;
  v_desc := v_precio - v_pago.importe_centavos;
  if v_desc < 0 then
    raise exception 'El pago (% pesos) es mayor que el precio del concepto (% pesos). Revisa el concepto o la cantidad.',
      to_char(v_pago.importe_centavos / 100.0, 'FM999G999D00'), to_char(v_precio / 100.0, 'FM999G999D00');
  end if;

  v_item := jsonb_build_object(
    'quantity', v_cant,
    'product', jsonb_build_object(
      'description', v_con.concepto, 'product_key', v_con.clave_sat,
      'unit_key', v_con.unidad_sat, 'unit_name', v_con.unidad_nombre,
      'price', round(v_con.precio_centavos / 100.0, 2), 'tax_included', true,
      'taxes', jsonb_build_array(jsonb_build_object('type', 'IVA', 'rate', v_con.iva)),
      'sku', v_con.clave));
  if v_desc > 0 then v_item := v_item || jsonb_build_object('discount', round(v_desc / 100.0, 2)); end if;

  v_body := jsonb_build_object(
    'type', 'I', 'series', v_con.serie,
    'payment_form', v_forma, 'payment_method', 'PUE', 'use', v_uso, 'currency', 'MXN',
    'customer', jsonb_build_object('legal_name', v_razon, 'tax_id', v_rfc, 'tax_system', v_regimen,
                                   'address', jsonb_build_object('zip', v_cp)),
    'items', jsonb_build_array(v_item),
    'external_id', 'nuvoor-' || v_fac.id,
    'idempotency_key', 'nuvoor-' || v_fac.id || '-' || floor(extract(epoch from clock_timestamp()))::bigint,
    'pdf_custom_section', 'PRUEBA. Sin validez fiscal. Pago del '
       || to_char(v_pago.pagado at time zone 'America/Mexico_City', 'DD/MM/YYYY') || '.');

  update public.facturas_suscripcion
     set receptor = jsonb_build_object('rfc', v_rfc, 'razon', v_razon, 'regimen', v_regimen, 'cp', v_cp, 'uso', v_uso),
         concepto_clave = v_con.clave, concepto = v_con.concepto, forma_pago = v_forma, manual = true,
         estado = 'pendiente', motivo = 'En cola para timbrar'
   where id = v_fac.id;

  insert into public.facturapi_cola (factura_id, solicitada, solicitante, solicitud)
  values (v_fac.id, true, auth.uid(), v_body)
  on conflict (factura_id) do update
    set solicitada = true, solicitante = excluded.solicitante, solicitud = excluded.solicitud,
        token = null, hasta = null, actualizada = clock_timestamp();

  insert into public.lab_bitacora (cuenta_id, quien, que, despues)
  values (p_cuenta, auth.uid(), 'Pidió factura manual (prueba)',
          jsonb_build_object('factura', v_fac.id, 'pago', v_pago.id, 'concepto', v_con.clave,
                             'total', round(v_pago.importe_centavos / 100.0, 2), 'rfc', v_rfc,
                             'forma_pago', v_forma, 'otro_cobro', p_pago is null));
  return jsonb_build_object('factura_id', v_fac.id, 'pago_id', v_pago.id, 'reanuda', false);
end $$;
revoke all on function public.lab_factura_manual(uuid, uuid, jsonb) from public, anon;
grant execute on function public.lab_factura_manual(uuid, uuid, jsonb) to authenticated;

-- ---------- 9. Para que el Lab sepa que ya está ----------
create or replace function public.nuvoor_planes_v2_disponible()
returns boolean language sql stable set search_path = public as $$ select true $$;
grant execute on function public.nuvoor_planes_v2_disponible() to authenticated;

-- Resumen para el Lab: quién cambió de plan con este SQL.
create or replace function public.lab_planes_v2_resumen()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.es_staff() then raise exception 'Sólo el equipo de Nuvoor' using errcode = '42501'; end if;
  return jsonb_build_object(
    'corrida', (select corrida from public.planes_v2_corrida),
    'cambios', coalesce((select jsonb_agg(jsonb_build_object('producto', producto, 'antes', plan_antes, 'nuevo', plan_nuevo, 'cuentas', n))
                           from (select producto, plan_antes, plan_nuevo, count(*) n from public.planes_v2_cambios group by 1,2,3) x), '[]'::jsonb));
end $$;
revoke all on function public.lab_planes_v2_resumen() from public, anon;
grant execute on function public.lab_planes_v2_resumen() to authenticated;

notify pgrst, 'reload schema';
commit;
select '94 · Planes Maker y Pro, complemento Multisucursal' as migracion;
