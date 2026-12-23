-- ============================================================
--  84 · NUVOOR IA: FORMA DE PAGO, PEDIDOS, SALDO Y FACTURA
--  23 dic 2026. Correr después del 83. Es seguro repetirlo.
--  No agregues aquí correos, nombres de clientes, cuentas ni llaves.
-- ============================================================
--  Decisiones de Carlos (21 dic 2026): con la cotización va la liga de pago;
--  pagada, nace el pedido para Producción; se recuerda la factura y el saldo.
--  «Por el momento no quiero pagar nada» (22 dic): no se conecta ningún
--  cobrador. El dueño escribe su propia liga de cobro (la que ya usa) y sus
--  datos de transferencia, y alguien del equipo marca cuándo se pagó.
--
--  1. Ajustes → Cobro: liga de pago y datos de transferencia (sólo el dueño).
--  2. Marcar pagada una cotización (todo o anticipo): nace el pedido OP-0001
--     y el cliente pasa a Ganado.
--  3. Pedidos: Por producir, En producción, Listo y Entregado, con saldo y
--     si pide factura. El equipo manda el recordatorio desde la Bandeja.
-- ============================================================

begin;

alter table public.nexus_negocios add column if not exists cobro jsonb not null default '{}'::jsonb;   -- {"liga": "https://…", "transferencia": "…"}
alter table public.nexus_cotizaciones add column if not exists pagada_el timestamptz;

create table if not exists public.nexus_pedidos (
  id               uuid          primary key default gen_random_uuid(),
  negocio_id       uuid          not null references public.nexus_negocios(id) on delete cascade,
  platica_id       uuid          references public.nexus_platicas(id) on delete set null,
  cotizacion_id    uuid          unique references public.nexus_cotizaciones(id) on delete set null,
  folio            text          not null,
  cliente          text          not null default '' check (length(cliente) <= 80),
  partidas         jsonb         not null default '[]'::jsonb,
  total            numeric(12,2) not null check (total >= 0),
  pagado           numeric(12,2) not null default 0 check (pagado >= 0),
  estado           text          not null default 'por_producir' check (estado in ('por_producir','en_produccion','listo','entregado')),
  pide_factura     boolean       not null default false,
  facturada        boolean       not null default false,
  notas            text          not null default '' check (length(notas) <= 500),
  creado_por       uuid,
  creado           timestamptz   not null default now(),
  actualizado      timestamptz   not null default now(),
  unique (negocio_id, folio)
);
create index if not exists nexus_pedidos_negocio_idx on public.nexus_pedidos(negocio_id, estado, creado desc);
alter table public.nexus_pedidos enable row level security;   -- nadie la lee directo: sólo por las funciones

create or replace function public.nuvoor_ia_pedidos_disponible()
returns boolean language sql immutable as $$ select true $$;

-- ---------- 1. Cobro ----------
create or replace function public.nexus_ia_cobro(p_negocio uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if public.nexus_rol(p_negocio) is null then raise exception 'No tienes acceso a ese negocio.' using errcode = '42501'; end if;
  return (select cobro from public.nexus_negocios where id = p_negocio);
end $$;

create or replace function public.nexus_ia_guarda_cobro(p_negocio uuid, p_liga text, p_transferencia text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_liga text := btrim(coalesce(p_liga, '')); v_tr text := btrim(coalesce(p_transferencia, ''));
begin
  if not public.nexus_ia_soy_dueno(p_negocio) then raise exception 'Sólo el dueño cambia la forma de pago.' using errcode = '42501'; end if;
  if v_liga <> '' and (v_liga !~ '^https://[^\s/]+\.[^\s]+$' or length(v_liga) > 300) then
    raise exception 'La liga de pago tiene que empezar con https://' using errcode = '22023'; end if;
  if length(v_tr) > 600 then raise exception 'Los datos de transferencia son muy largos.' using errcode = '22023'; end if;
  update public.nexus_negocios set cobro = jsonb_build_object('liga', v_liga, 'transferencia', v_tr) where id = p_negocio;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- 2. Pagada → pedido ----------
create or replace function public.nexus_ia_marca_pagada(p_cotizacion uuid, p_monto numeric)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c public.nexus_cotizaciones; p public.nexus_platicas; d public.nexus_pedidos; v_n int;
begin
  select * into c from public.nexus_cotizaciones where id = p_cotizacion;
  if c.id is null or public.nexus_rol(c.negocio_id) is null then raise exception 'No tienes acceso a esa cotización.' using errcode = '42501'; end if;
  if coalesce(p_monto, 0) <= 0 then raise exception 'Escribe cuánto pagó.' using errcode = '22023'; end if;
  select * into d from public.nexus_pedidos where cotizacion_id = c.id;
  if d.id is not null then
    if d.pagado + p_monto > d.total then raise exception 'Con ese pago se pasa del total del pedido.' using errcode = '22023'; end if;
    update public.nexus_pedidos set pagado = pagado + p_monto, actualizado = now() where id = d.id returning * into d;
    return jsonb_build_object('ok', true, 'pedido', d.id, 'folio', d.folio, 'saldo', d.total - d.pagado, 'nuevo', false);
  end if;
  if p_monto > c.total then raise exception 'El pago es mayor que la cotización.' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtext('nexus_pedidos:' || c.negocio_id::text));
  select coalesce(max(nullif(regexp_replace(folio, '\D', '', 'g'), '')::int), 0) + 1 into v_n from public.nexus_pedidos where negocio_id = c.negocio_id;
  if c.platica_id is not null then select * into p from public.nexus_platicas where id = c.platica_id; end if;
  insert into public.nexus_pedidos(negocio_id, platica_id, cotizacion_id, folio, cliente, partidas, total, pagado, creado_por)
  values (c.negocio_id, c.platica_id, c.id, 'OP-' || lpad(v_n::text, 4, '0'), left(coalesce(nullif(p.nombre, ''), c.cliente, ''), 80), c.partidas, c.total, p_monto, auth.uid())
  returning * into d;
  update public.nexus_cotizaciones set pagada_el = now() where id = c.id;
  if p.id is not null then
    update public.nexus_platicas set etapa = 'ganado', etapa_cambio = now(), etiqueta = 'cliente' where id = p.id and etapa <> 'ganado';
  end if;
  return jsonb_build_object('ok', true, 'pedido', d.id, 'folio', d.folio, 'saldo', d.total - d.pagado, 'nuevo', true);
end $$;

-- ---------- 3. Pedidos ----------
create or replace function public.nexus_ia_pedidos(p_negocio uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if public.nexus_rol(p_negocio) is null then raise exception 'No tienes acceso a ese negocio.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'pedidos', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'folio', d.folio, 'cliente', d.cliente, 'platica_id', d.platica_id,
                 'cotizacion', (select q.folio from public.nexus_cotizaciones q where q.id = d.cotizacion_id),
                 'red', (select c.red from public.nexus_platicas pl join public.nexus_canales c on c.id = pl.canal_id where pl.id = d.platica_id),
                 'partidas', d.partidas, 'total', d.total, 'pagado', d.pagado, 'saldo', d.total - d.pagado, 'estado', d.estado,
                 'pide_factura', d.pide_factura, 'facturada', d.facturada, 'notas', d.notas, 'creado', d.creado, 'actualizado', d.actualizado)
               order by d.creado desc)
       from (select * from public.nexus_pedidos where negocio_id = p_negocio
              and (estado <> 'entregado' or actualizado > now() - interval '30 days' or pagado < total or (pide_factura and not facturada))
              order by creado desc limit 300) d), '[]'::jsonb),
    'resumen', jsonb_build_object(
      'saldo', (select coalesce(sum(total - pagado), 0) from public.nexus_pedidos where negocio_id = p_negocio),
      'con_saldo', (select count(*) from public.nexus_pedidos where negocio_id = p_negocio and pagado < total),
      'por_facturar', (select count(*) from public.nexus_pedidos where negocio_id = p_negocio and pide_factura and not facturada),
      'en_taller', (select count(*) from public.nexus_pedidos where negocio_id = p_negocio and estado in ('por_producir','en_produccion'))));
end $$;

create or replace function public.nexus_ia_pedido_cambia(p_pedido uuid, p_estado text, p_pide_factura boolean, p_facturada boolean, p_pago numeric)
returns jsonb language plpgsql security definer set search_path = public as $$
declare d public.nexus_pedidos;
begin
  select * into d from public.nexus_pedidos where id = p_pedido;
  if d.id is null or public.nexus_rol(d.negocio_id) is null then raise exception 'No tienes acceso a ese pedido.' using errcode = '42501'; end if;
  if p_estado is not null and p_estado not in ('por_producir','en_produccion','listo','entregado') then
    raise exception 'Ese estado no existe.' using errcode = '22023'; end if;
  if coalesce(p_pago, 0) < 0 then raise exception 'El pago no es válido.' using errcode = '22023'; end if;
  if d.pagado + coalesce(p_pago, 0) > d.total then raise exception 'Con ese pago se pasa del total del pedido.' using errcode = '22023'; end if;
  update public.nexus_pedidos set
     estado = coalesce(p_estado, estado),
     pide_factura = coalesce(p_pide_factura, pide_factura),
     facturada = coalesce(p_facturada, facturada) and coalesce(p_pide_factura, pide_factura),
     pagado = pagado + coalesce(p_pago, 0),
     actualizado = now()
   where id = d.id returning * into d;
  return jsonb_build_object('ok', true, 'saldo', d.total - d.pagado, 'estado', d.estado);
end $$;

revoke all on table public.nexus_pedidos from anon, authenticated;
revoke all on function public.nexus_ia_cobro(uuid)                                          from public;
revoke all on function public.nexus_ia_guarda_cobro(uuid, text, text)                        from public;
revoke all on function public.nexus_ia_marca_pagada(uuid, numeric)                           from public;
revoke all on function public.nexus_ia_pedidos(uuid)                                         from public;
revoke all on function public.nexus_ia_pedido_cambia(uuid, text, boolean, boolean, numeric)  from public;
grant execute on function public.nuvoor_ia_pedidos_disponible()                               to anon, authenticated;
grant execute on function public.nexus_ia_cobro(uuid)                                         to authenticated;
grant execute on function public.nexus_ia_guarda_cobro(uuid, text, text)                       to authenticated;
grant execute on function public.nexus_ia_marca_pagada(uuid, numeric)                          to authenticated;
grant execute on function public.nexus_ia_pedidos(uuid)                                        to authenticated;
grant execute on function public.nexus_ia_pedido_cambia(uuid, text, boolean, boolean, numeric) to authenticated;

notify pgrst, 'reload schema';
commit;

-- ---------- Comprobación (léela en el editor SQL) ----------
select '84 · Nuvoor IA: forma de pago, pedidos, saldo y factura' as migracion,
       public.nuvoor_ia_pedidos_disponible() as listo,
       (select count(*) from public.nexus_pedidos) as pedidos;
