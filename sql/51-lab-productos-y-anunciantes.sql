-- 51 · Lab: Productos y servicios de Nuvoor y Anunciantes (7 dic 2026)
-- Lo que cobra Nuvoor (planes, promoción, timbres, publicidad y la global) con su concepto,
-- su clave SAT, su unidad, su precio y su serie, para que la facturación lo lea de aquí y no
-- del código. Cambiar una clave es editar el renglón; aplica a las facturas que salgan después.
-- Anunciantes: datos comerciales y fiscales, tarifa (lanzamiento o lista), giros donde salen,
-- tope de 10 anunciantes activos por giro y un solo anunciante por categoría en cada giro.
-- Requiere el SQL 26 (lab_puede_facturar). Repetible: no pisa lo que ya se editó en el Lab.
begin;

-- ---------- Productos y servicios ----------
create table if not exists public.lab_conceptos (
  id                 bigserial primary key,
  clave              text not null unique check (clave ~ '^[a-z0-9_]{3,60}$'),
  tipo               text not null check (tipo in ('suscripcion','promocion','timbres','publicidad','global','otro')),
  concepto           text not null check (length(btrim(concepto)) between 3 and 1000),
  clave_sat          text not null check (clave_sat ~ '^[0-9]{8}$'),
  unidad_sat         text not null default 'E48' check (unidad_sat ~ '^[A-Z0-9]{1,3}$'),
  unidad_nombre      text not null default 'Unidad de servicio',
  precio_centavos    bigint not null default 0 check (precio_centavos between 0 and 100000000),
  precio_incluye_iva boolean not null default true,
  iva                numeric(5,4) not null default 0.16 check (iva in (0, 0.08, 0.16)),
  serie              text not null check (serie ~ '^[A-Z]{1,5}$'),
  activo             boolean not null default true,
  orden              int not null default 0,
  nota               text not null default '',
  actualizado        timestamptz not null default now(),
  actualizado_por    uuid
);
alter table public.lab_conceptos enable row level security;
revoke all on public.lab_conceptos from anon, authenticated;

-- Lo aprobado por la contadora de Carlos el 7 dic 2026 (muestras N1–N7 y T1 en modo de prueba).
-- on conflict do nothing: si alguien ya lo cambió en el Lab, repetir este SQL no lo regresa.
insert into public.lab_conceptos (clave, tipo, concepto, clave_sat, unidad_sat, precio_centavos, precio_incluye_iva, serie, orden, nota) values
 ('imprenta_basico_mes',   'suscripcion', 'Suscripción mensual Nuvoor Imprenta - Plan Básico',                          '81112106','E48', 19900, true,  'N', 10, ''),
 ('imprenta_maker_mes',    'suscripcion', 'Suscripción mensual Nuvoor Imprenta - Plan Maker',                           '81112106','E48', 44900, true,  'N', 20, ''),
 ('imprenta_pro_mes',      'suscripcion', 'Suscripción mensual Nuvoor Imprenta - Plan Pro, incluye hasta 4 sucursales', '81112106','E48', 89900, true,  'N', 30, ''),
 ('restaurant_mes',        'suscripcion', 'Suscripción mensual Nuvoor Restaurant - Plan Estándar',                      '81112106','E48', 19900, true,  'N', 40, ''),
 ('store_mes',             'suscripcion', 'Suscripción mensual Nuvoor Store - Plan Estándar',                           '81112106','E48', 19900, true,  'N', 50, ''),
 ('multi_restaurant_mes',  'suscripcion', 'Suscripción mensual Nuvoor Multiempresa Restaurant, hasta 4 sucursales',     '81112106','E48', 89900, true,  'N', 60, ''),
 ('multi_store_mes',       'suscripcion', 'Suscripción mensual Nuvoor Multiempresa Store, hasta 4 sucursales',          '81112106','E48', 89900, true,  'N', 70, ''),
 ('promocion_apertura',    'promocion',   'Promoción de apertura, meses 1 a 3',                                         '81112106','E48',  9800, true,  'N', 80, 'Se factura como el plan de $199 con descuento hasta $98, como la muestra N7.'),
 ('timbres_100',           'timbres',     'Paquete de 100 timbres adicionales de facturación electrónica Nuvoor',       '84111506','E48', 15000, true,  'T', 90, ''),
 ('publicidad_lanzamiento','publicidad',  'Espacio publicitario en Nuvoor: carrusel del tablero y pantalla de bloqueo', '82101603','E48',150000, false, 'P',100, 'Precio de lanzamiento por giro y por mes; se respeta 6 meses.'),
 ('publicidad_lista',      'publicidad',  'Espacio publicitario en Nuvoor: carrusel del tablero y pantalla de bloqueo', '82101603','E48',500000, false, 'P',110, 'Precio de lista por giro y por mes.'),
 ('global_mensual',        'global',      'Venta',                                                                      '01010101','ACT',     0, true,  'G',120, 'Un concepto por cada pago del mes sin factura; el importe es el de cada pago.')
on conflict (clave) do nothing;
update public.lab_conceptos set unidad_nombre='Actividad' where clave='global_mensual' and unidad_sat='ACT' and unidad_nombre='Unidad de servicio';

create or replace function public.lab_conceptos_lista()
returns jsonb language plpgsql stable security definer set search_path=public as $$
begin
  if not public.es_staff() then raise exception 'Sólo el equipo de Nuvoor ve los productos y servicios' using errcode='42501'; end if;
  return jsonb_build_object(
    'puede_editar', public.lab_puede_facturar(),
    'filas', coalesce((select jsonb_agg(to_jsonb(c) - 'actualizado_por' order by c.orden, c.id) from public.lab_conceptos c), '[]'::jsonb));
end $$;
revoke all on function public.lab_conceptos_lista() from public, anon;
grant execute on function public.lab_conceptos_lista() to authenticated;

create or replace function public.lab_concepto_guarda(p_id bigint, p_datos jsonb, p_revision timestamptz default null)
returns jsonb language plpgsql security definer set search_path=public as $$
declare
  antes public.lab_conceptos%rowtype; nuevo public.lab_conceptos%rowtype;
  v_concepto text := btrim(coalesce(p_datos->>'concepto',''));
  v_clave_sat text := btrim(coalesce(p_datos->>'clave_sat',''));
  v_unidad text := upper(btrim(coalesce(p_datos->>'unidad_sat','E48')));
  v_unidad_nombre text := btrim(coalesce(p_datos->>'unidad_nombre',''));
  v_serie text := upper(btrim(coalesce(p_datos->>'serie','')));
  v_tipo text := coalesce(nullif(p_datos->>'tipo',''),'otro');
  v_precio bigint; v_iva numeric;
begin
  if not public.lab_puede_facturar() then raise exception 'Necesitas permiso de facturación del dueño de Nuvoor' using errcode='42501'; end if;
  if p_datos is null or jsonb_typeof(p_datos) <> 'object' then raise exception 'Faltan los datos del concepto'; end if;
  if length(v_concepto) < 3 then raise exception 'Escribe el concepto tal como debe salir en la factura'; end if;
  if length(v_concepto) > 1000 then raise exception 'El concepto no puede pasar de 1000 caracteres'; end if;
  if v_clave_sat !~ '^[0-9]{8}$' then raise exception 'La clave SAT lleva 8 números, por ejemplo 81112106'; end if;
  if v_unidad !~ '^[A-Z0-9]{1,3}$' then raise exception 'La unidad SAT es una clave corta, por ejemplo E48'; end if;
  if v_serie !~ '^[A-Z]{1,5}$' then raise exception 'La serie lleva de 1 a 5 letras, por ejemplo N'; end if;
  if v_tipo not in ('suscripcion','promocion','timbres','publicidad','global','otro') then raise exception 'Tipo de concepto no válido'; end if;
  begin
    v_precio := round(coalesce(nullif(p_datos->>'precio_centavos','')::numeric, 0));
    v_iva := coalesce(nullif(p_datos->>'iva','')::numeric, 0.16);
  exception when others then raise exception 'Revisa el precio y el IVA';
  end;
  if v_precio < 0 or v_precio > 100000000 then raise exception 'El precio debe estar entre $0 y $1,000,000'; end if;
  if v_iva not in (0, 0.08, 0.16) then raise exception 'El IVA puede ser 0 %%, 8 %% o 16 %%'; end if;
  if v_unidad_nombre = '' then v_unidad_nombre := case v_unidad when 'E48' then 'Unidad de servicio' when 'ACT' then 'Actividad' when 'H87' then 'Pieza' else v_unidad end; end if;

  if p_id is null then
    insert into public.lab_conceptos (clave, tipo, concepto, clave_sat, unidad_sat, unidad_nombre, precio_centavos, precio_incluye_iva, iva, serie, activo, orden, nota, actualizado, actualizado_por)
    values ('concepto_' || to_char(clock_timestamp(),'YYYYMMDDHH24MISSUS'), v_tipo, v_concepto, v_clave_sat, v_unidad, v_unidad_nombre, v_precio,
            coalesce((p_datos->>'precio_incluye_iva')::boolean, true), v_iva, v_serie, coalesce((p_datos->>'activo')::boolean, true),
            coalesce((p_datos->>'orden')::int, (select coalesce(max(orden),0)+10 from public.lab_conceptos)), left(coalesce(p_datos->>'nota',''),500), clock_timestamp(), auth.uid())
    returning * into nuevo;
    insert into public.lab_bitacora (quien, que, despues) values (auth.uid(), 'Agregó un concepto de facturación', to_jsonb(nuevo) - 'actualizado_por');
  else
    select * into antes from public.lab_conceptos where id = p_id for update;
    if not found then raise exception 'Ese concepto ya no existe'; end if;
    if p_revision is not null and antes.actualizado is distinct from p_revision then
      raise exception 'Alguien más cambió este concepto mientras lo editabas. Ciérralo y vuelve a abrirlo.' using errcode='40001';
    end if;
    update public.lab_conceptos set tipo=v_tipo, concepto=v_concepto, clave_sat=v_clave_sat, unidad_sat=v_unidad, unidad_nombre=v_unidad_nombre,
      precio_centavos=v_precio, precio_incluye_iva=coalesce((p_datos->>'precio_incluye_iva')::boolean, antes.precio_incluye_iva), iva=v_iva, serie=v_serie,
      activo=coalesce((p_datos->>'activo')::boolean, antes.activo), orden=coalesce((p_datos->>'orden')::int, antes.orden),
      nota=left(coalesce(p_datos->>'nota', antes.nota),500), actualizado=clock_timestamp(), actualizado_por=auth.uid()
    where id = p_id returning * into nuevo;
    insert into public.lab_bitacora (quien, que, antes, despues) values (auth.uid(), 'Cambió un concepto de facturación', to_jsonb(antes) - 'actualizado_por', to_jsonb(nuevo) - 'actualizado_por');
  end if;
  return to_jsonb(nuevo) - 'actualizado_por';
end $$;
revoke all on function public.lab_concepto_guarda(bigint, jsonb, timestamptz) from public, anon;
grant execute on function public.lab_concepto_guarda(bigint, jsonb, timestamptz) to authenticated;

-- La facturación automática (Edge Functions) lee el concepto por su clave interna.
create or replace function public.facturacion_concepto(p_clave text)
returns jsonb language sql stable security definer set search_path=public as $$
  select to_jsonb(c) - 'actualizado_por' from public.lab_conceptos c where c.clave = p_clave and c.activo
$$;
revoke all on function public.facturacion_concepto(text) from public, anon, authenticated;
grant execute on function public.facturacion_concepto(text) to service_role;

-- ---------- Anunciantes ----------
create table if not exists public.anunciantes (
  id               bigserial primary key,
  nombre           text not null check (length(btrim(nombre)) between 2 and 120),
  categoria        text not null default '',
  giros            text[] not null default '{}',
  contacto         text not null default '',
  correo           text not null default '',
  telefono         text not null default '',
  pide_factura     boolean not null default true,
  razon_social     text not null default '',
  rfc              text not null default '',
  regimen          text not null default '',
  cp               text not null default '',
  uso_cfdi         text not null default 'G03',
  tarifa           text not null default 'lanzamiento' check (tarifa in ('lanzamiento','lista','cortesia')),
  precio_centavos  bigint not null default 0 check (precio_centavos between 0 and 100000000),
  desde            date,
  hasta            date,
  precio_hasta     date,
  activo           boolean not null default true,
  notas            text not null default '',
  creado           timestamptz not null default now(),
  actualizado      timestamptz not null default now(),
  actualizado_por  uuid
);
alter table public.anunciantes enable row level security;
revoke all on public.anunciantes from anon, authenticated;

create or replace function public.giro_nombre(p_giro text)
returns text language sql immutable set search_path=public as $$
  select case p_giro when 'taller' then 'Imprenta' when 'restaurant' then 'Restaurant' when 'tiendita' then 'Store'
                     else initcap(replace(coalesce(p_giro,''),'_',' ')) end
$$;

create or replace function public.lab_anunciantes_lista()
returns jsonb language plpgsql stable security definer set search_path=public as $$
begin
  if not public.es_staff() then raise exception 'Sólo el equipo de Nuvoor ve a los anunciantes' using errcode='42501'; end if;
  return jsonb_build_object(
    'tope', 10,
    'cupo', coalesce((select jsonb_object_agg(g, n) from (
              select g, count(*) n from public.anunciantes x, unnest(x.giros) g where x.activo group by g) t), '{}'::jsonb),
    'filas', coalesce((select jsonb_agg((to_jsonb(x) - 'actualizado_por') || jsonb_build_object(
               'anuncios', (select count(*) from public.anuncios a where lower(btrim(coalesce(a.anunciante,''))) = lower(btrim(x.nombre))),
               'al_aire', (select count(*) from public.anuncios a where lower(btrim(coalesce(a.anunciante,''))) = lower(btrim(x.nombre))
                             and a.activo and (a.desde is null or a.desde <= current_date) and (a.hasta is null or a.hasta >= current_date)))
             order by x.activo desc, x.nombre) from public.anunciantes x), '[]'::jsonb));
end $$;
revoke all on function public.lab_anunciantes_lista() from public, anon;
grant execute on function public.lab_anunciantes_lista() to authenticated;

create or replace function public.lab_anunciante_guarda(p_id bigint, p_datos jsonb, p_revision timestamptz default null)
returns jsonb language plpgsql security definer set search_path=public as $$
declare
  antes public.anunciantes%rowtype; nuevo public.anunciantes%rowtype;
  v_nombre text := btrim(coalesce(p_datos->>'nombre',''));
  v_categoria text := btrim(coalesce(p_datos->>'categoria',''));
  v_rfc text := upper(btrim(coalesce(p_datos->>'rfc','')));
  v_cp text := btrim(coalesce(p_datos->>'cp',''));
  v_regimen text := btrim(coalesce(p_datos->>'regimen',''));
  v_uso text := upper(btrim(coalesce(nullif(p_datos->>'uso_cfdi',''),'G03')));
  v_tarifa text := coalesce(nullif(p_datos->>'tarifa',''),'lanzamiento');
  v_activo boolean := coalesce((p_datos->>'activo')::boolean, true);
  v_pide boolean := coalesce((p_datos->>'pide_factura')::boolean, true);
  v_giros text[]; v_precio bigint; v_desde date; v_hasta date; v_precio_hasta date;
  g text; ocupados int; choque text;
begin
  if not public.es_staff() then raise exception 'Sólo el equipo de Nuvoor puede guardar anunciantes' using errcode='42501'; end if;
  if p_datos is null or jsonb_typeof(p_datos) <> 'object' then raise exception 'Faltan los datos del anunciante'; end if;
  if length(v_nombre) < 2 then raise exception 'Escribe el nombre del anunciante'; end if;
  if length(v_nombre) > 120 then raise exception 'El nombre no puede pasar de 120 caracteres'; end if;
  select coalesce(array_agg(distinct x), '{}') into v_giros
    from jsonb_array_elements_text(coalesce(p_datos->'giros','[]'::jsonb)) x;
  foreach g in array v_giros loop
    if g !~ '^[a-z_]{3,30}$' then raise exception 'Giro no válido: %', g; end if;
  end loop;
  if v_activo and cardinality(v_giros) = 0 then raise exception 'Elige al menos un giro donde saldrá su publicidad'; end if;
  if v_tarifa not in ('lanzamiento','lista','cortesia') then raise exception 'Tarifa no válida'; end if;
  begin
    v_precio := round(coalesce(nullif(p_datos->>'precio_centavos','')::numeric, 0));
    v_desde := nullif(p_datos->>'desde','')::date;
    v_hasta := nullif(p_datos->>'hasta','')::date;
    v_precio_hasta := nullif(p_datos->>'precio_hasta','')::date;
  exception when others then raise exception 'Revisa el precio y las fechas';
  end;
  if v_tarifa = 'cortesia' then v_precio := 0; end if;
  if v_precio < 0 or v_precio > 100000000 then raise exception 'El precio debe estar entre $0 y $1,000,000'; end if;
  if v_desde is not null and v_hasta is not null and v_hasta < v_desde then raise exception 'La fecha de fin es antes de la de inicio'; end if;
  if v_tarifa = 'lanzamiento' and v_precio_hasta is null then v_precio_hasta := (coalesce(v_desde, current_date) + interval '6 months')::date; end if;
  if v_tarifa <> 'lanzamiento' then v_precio_hasta := null; end if;
  if v_pide then
    if v_rfc <> '' and v_rfc !~ '^[A-ZÑ&]{3,4}[0-9]{6}[A-Z0-9]{3}$' then raise exception 'El RFC no tiene el formato correcto'; end if;
    if v_cp <> '' and v_cp !~ '^[0-9]{5}$' then raise exception 'El código postal lleva 5 números'; end if;
    if v_regimen <> '' and v_regimen !~ '^[0-9]{3}$' then raise exception 'El régimen fiscal es una clave de 3 números, por ejemplo 601'; end if;
    if v_uso !~ '^[A-Z][0-9]{2}$' then raise exception 'El uso del CFDI es una clave como G03'; end if;
  end if;

  -- Una sola revisión de cupo a la vez: dos personas no pueden meter al anunciante 11 al mismo tiempo.
  perform pg_advisory_xact_lock(hashtext('nuvoor_anunciantes_cupo'));
  if v_activo then
    foreach g in array v_giros loop
      select count(*) into ocupados from public.anunciantes x
        where x.activo and g = any(x.giros) and x.id is distinct from p_id;
      if ocupados >= 10 then
        raise exception '% ya tiene 10 anunciantes activos. Desactiva uno o elige otro giro.', public.giro_nombre(g);
      end if;
      if v_categoria <> '' then
        select x.nombre into choque from public.anunciantes x
          where x.activo and g = any(x.giros) and x.id is distinct from p_id
            and lower(btrim(x.categoria)) = lower(v_categoria) limit 1;
        if choque is not null then
          raise exception 'En % ya hay un anunciante de «%»: %. Solo va uno por categoría.', public.giro_nombre(g), v_categoria, choque;
        end if;
      end if;
    end loop;
  end if;

  if p_id is null then
    insert into public.anunciantes (nombre, categoria, giros, contacto, correo, telefono, pide_factura, razon_social, rfc, regimen, cp, uso_cfdi,
                                    tarifa, precio_centavos, desde, hasta, precio_hasta, activo, notas, actualizado, actualizado_por)
    values (v_nombre, v_categoria, v_giros, left(btrim(coalesce(p_datos->>'contacto','')),120), left(btrim(coalesce(p_datos->>'correo','')),160),
            left(btrim(coalesce(p_datos->>'telefono','')),40), v_pide, left(upper(btrim(coalesce(p_datos->>'razon_social',''))),300), v_rfc, v_regimen, v_cp, v_uso,
            v_tarifa, v_precio, v_desde, v_hasta, v_precio_hasta, v_activo, left(coalesce(p_datos->>'notas',''),1000), clock_timestamp(), auth.uid())
    returning * into nuevo;
    insert into public.lab_bitacora (quien, que, despues) values (auth.uid(), 'Agregó un anunciante', to_jsonb(nuevo) - 'actualizado_por');
  else
    select * into antes from public.anunciantes where id = p_id for update;
    if not found then raise exception 'Ese anunciante ya no existe'; end if;
    if p_revision is not null and antes.actualizado is distinct from p_revision then
      raise exception 'Alguien más cambió este anunciante mientras lo editabas. Ciérralo y vuelve a abrirlo.' using errcode='40001';
    end if;
    update public.anunciantes set nombre=v_nombre, categoria=v_categoria, giros=v_giros,
      contacto=left(btrim(coalesce(p_datos->>'contacto','')),120), correo=left(btrim(coalesce(p_datos->>'correo','')),160), telefono=left(btrim(coalesce(p_datos->>'telefono','')),40),
      pide_factura=v_pide, razon_social=left(upper(btrim(coalesce(p_datos->>'razon_social',''))),300), rfc=v_rfc, regimen=v_regimen, cp=v_cp, uso_cfdi=v_uso,
      tarifa=v_tarifa, precio_centavos=v_precio, desde=v_desde, hasta=v_hasta, precio_hasta=v_precio_hasta, activo=v_activo,
      notas=left(coalesce(p_datos->>'notas',''),1000), actualizado=clock_timestamp(), actualizado_por=auth.uid()
    where id = p_id returning * into nuevo;
    insert into public.lab_bitacora (quien, que, antes, despues) values (auth.uid(), 'Cambió un anunciante', to_jsonb(antes) - 'actualizado_por', to_jsonb(nuevo) - 'actualizado_por');
  end if;
  return to_jsonb(nuevo) - 'actualizado_por';
end $$;
revoke all on function public.lab_anunciante_guarda(bigint, jsonb, timestamptz) from public, anon;
grant execute on function public.lab_anunciante_guarda(bigint, jsonb, timestamptz) to authenticated;

create or replace function public.nuvoor_lab_catalogo_disponible()
returns boolean language sql immutable as $$ select true $$;
revoke all on function public.nuvoor_lab_catalogo_disponible() from public, anon;
grant execute on function public.nuvoor_lab_catalogo_disponible() to authenticated;

notify pgrst, 'reload schema';
commit;
select '51 · Productos y servicios y anunciantes del Lab' as migracion;
