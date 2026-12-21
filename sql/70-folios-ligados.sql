-- ============================================================
--  70 · NOTA DE VENTA Y FOLIOS LIGADOS (Imprenta)
--  19 dic 2026. Correr después de 19 y 38. Es seguro repetirlo.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  Pedido de Carlos (19 dic 2026): cada trabajo lleva una nota de venta
--  al dejar el anticipo, con o sin factura, y la nota liga por folio la
--  cotización, la orden de producción y las órdenes de compra al
--  proveedor. Sirve para las auditorías: saber a qué trabajo se destinó
--  cada cosa.
--
--  Qué agrega:
--   1. Un registro de folios emitidos (notas de venta NV y órdenes de
--      compra OC). Cada folio se reparte una sola vez, aunque dos aparatos
--      cobren al mismo tiempo, y queda con su fecha, quién lo sacó y a qué
--      documento pertenece. Ese registro no se puede editar ni borrar desde
--      la app: si alguien quita una venta, el folio sigue apuntado.
--   2. La función nuvoor_emite_folio, que es la única manera de apuntar un
--      folio. Si el documento ya tenía folio, regresa el mismo (no se
--      duplica ni se salta).
--
--  Lo que NO cambia: cotizaciones, órdenes de producción, requisiciones y
--  facturas siguen igual. Sin este SQL la pantalla funciona: reparte el
--  folio con lo que ve en ese aparato, como ya lo hace con los demás.
-- ============================================================

begin;

-- ---------- 1. El registro ----------
create table if not exists public.folios_emitidos (
  cuenta_id  uuid        not null references public.cuentas(id) on delete cascade,
  tipo       text        not null check (tipo in ('nv','oc')),
  folio      text        not null,
  documento  text        not null,                -- nv: folio de la cotización · oc: folio de la requisición
  ligas      jsonb       not null default '{}'::jsonb,
  por        uuid                 default auth.uid(),
  creado     timestamptz not null default now(),
  primary key (cuenta_id, tipo, folio),
  unique (cuenta_id, tipo, documento)
);
comment on table public.folios_emitidos is
  'Folios de notas de venta (NV) y órdenes de compra (OC) que ya se repartieron. Sólo se escribe con nuvoor_emite_folio.';

alter table public.folios_emitidos enable row level security;
revoke insert, update, delete, truncate on public.folios_emitidos from public, anon, authenticated;
grant select on public.folios_emitidos to authenticated;

drop policy if exists folios_emitidos_leer on public.folios_emitidos;
create policy folios_emitidos_leer on public.folios_emitidos
  for select using (public.rol_en(cuenta_id) in ('admin','ventas'));

-- ---------- 2. Repartir un folio ----------
-- p_prefijo es lo que va antes del número (NV-COM, OC-COM o NV-20261219-),
-- p_minimo el número que ese aparato ya iba a usar: nunca se regresa por
-- debajo de él, para no repetir uno que ya se imprimió sin este SQL.
create or replace function public.nuvoor_emite_folio(
  p_cuenta uuid, p_tipo text, p_prefijo text, p_digitos int,
  p_minimo int, p_documento text, p_ligas jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_rol text; v_prev text; v_alto bigint; v_n bigint; v_folio text;
begin
  if auth.uid() is null then raise exception 'Inicia sesión.' using errcode = '42501'; end if;
  v_rol := public.rol_en(p_cuenta);
  if v_rol is null or v_rol not in ('admin','ventas') then
    raise exception 'No tienes permiso para sacar folios en este negocio.' using errcode = '42501';
  end if;
  if p_tipo not in ('nv','oc') then raise exception 'Tipo de folio desconocido.' using errcode = '22023'; end if;
  if p_prefijo !~ ('^' || upper(p_tipo) || '-[A-Z0-9-]{0,16}$') then
    raise exception 'El prefijo del folio no es válido.' using errcode = '22023';
  end if;
  if p_digitos is null or p_digitos < 2 or p_digitos > 9 then
    raise exception 'Los dígitos del folio van de 2 a 9.' using errcode = '22023';
  end if;
  if coalesce(length(btrim(p_documento)), 0) not between 1 and 80 then
    raise exception 'Falta el documento del folio.' using errcode = '22023';
  end if;

  -- Uno a la vez por negocio y tipo de folio.
  perform pg_advisory_xact_lock(hashtextextended(p_cuenta::text || ':' || p_tipo, 70));

  select folio into v_prev from public.folios_emitidos
   where cuenta_id = p_cuenta and tipo = p_tipo and documento = btrim(p_documento);
  if found then return jsonb_build_object('ok', true, 'folio', v_prev, 'nuevo', false); end if;

  select max(substr(folio, length(p_prefijo) + 1)::bigint) into v_alto
    from public.folios_emitidos
   where cuenta_id = p_cuenta and tipo = p_tipo
     and left(folio, length(p_prefijo)) = p_prefijo
     and substr(folio, length(p_prefijo) + 1) ~ '^[0-9]{1,12}$';

  v_n := greatest(coalesce(p_minimo, 1), coalesce(v_alto, 0) + 1, 1);
  if v_n > power(10, p_digitos)::bigint - 1 then
    return jsonb_build_object('ok', false, 'motivo', 'agotado');
  end if;
  v_folio := p_prefijo || lpad(v_n::text, p_digitos, '0');

  insert into public.folios_emitidos (cuenta_id, tipo, folio, documento, ligas)
  values (p_cuenta, p_tipo, v_folio, btrim(p_documento),
          case when jsonb_typeof(p_ligas) = 'object' then p_ligas else '{}'::jsonb end);

  return jsonb_build_object('ok', true, 'folio', v_folio, 'nuevo', true);
end $$;
revoke all on function public.nuvoor_emite_folio(uuid, text, text, int, int, text, jsonb) from public, anon;
grant execute on function public.nuvoor_emite_folio(uuid, text, text, int, int, text, jsonb) to authenticated;

-- La pantalla del Lab pregunta si esta migración ya está puesta.
create or replace function public.nuvoor_folios_ligados_disponible()
returns boolean language sql immutable as $$ select true $$;
revoke all on function public.nuvoor_folios_ligados_disponible() from public, anon;
grant execute on function public.nuvoor_folios_ligados_disponible() to authenticated;

notify pgrst, 'reload schema';
commit;

-- ---------- Comprobación (léela en el editor SQL) ----------
select '70 · Nota de venta y folios ligados' as migracion,
       (select count(*) from public.folios_emitidos) as folios_apuntados;
