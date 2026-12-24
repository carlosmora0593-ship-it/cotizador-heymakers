-- ============================================================
--  80 · VENTAS → TABLERO DEL AÑO
--  23 dic 2026. Es seguro repetirlo. Sólo agrega una función de lectura.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  Decisiones de Carlos (23 dic 2026, «Voy con las 6»): el tablero va
--  primero en Ventas, con la meta del año repartida en meses y la
--  comparación con el año pasado (y el antepasado si se elige).
--
--  La app sólo carga las 1,000 ventas más nuevas. Para comparar años
--  completos, esta función suma del lado del servidor:
--   · ventas por mes de los tres años (este, el pasado y el antepasado);
--   · lo vendido del 1 de enero a la fecha de hoy en cada año, para que
--     la comparación sea justa a mitad de año;
--   · clientes nuevos (su primera compra) a la misma fecha;
--   · quién vendió en el año.
--  La utilidad sólo la ve el administrador. Los abonos no cuentan dos veces.
--  Sólo la pueden usar el administrador y ventas de esa cuenta.
-- ============================================================

begin;

create or replace function public.nuvoor_ventas_tablero_disponible()
returns boolean language sql immutable as $$ select true $$;

create or replace function public.nuvoor_ventas_tablero(p_cuenta uuid, p_anio integer)
returns jsonb language plpgsql stable security invoker set search_path = public as $$
declare v_rol text := coalesce(public.rol_en(p_cuenta), ''); v_admin boolean; v_hoy text; v_anio int := coalesce(p_anio, extract(year from now())::int);
begin
  if auth.uid() is null or v_rol not in ('admin','ventas') then
    raise exception 'No tienes permiso para ver el tablero de ventas' using errcode = '42501';
  end if;
  if v_anio < 2000 or v_anio > 2100 then raise exception 'Año no válido' using errcode = '22023'; end if;
  v_admin := v_rol = 'admin';
  -- Hasta qué día del año se compara: hoy si es este año; el año completo si es uno pasado.
  v_hoy := case when v_anio = extract(year from (now() at time zone 'America/Mexico_City'))::int
                then to_char(now() at time zone 'America/Mexico_City', 'MM-DD') else '12-31' end;
  return (
    with w as (
      select left(x->>'fecha', 10) as f,
             nullif(x->>'clienteId', '') as cli,
             case when x->>'total' ~ '^-?[0-9]+(\.[0-9]+)?$' then (x->>'total')::numeric else 0 end as total,
             case when x->>'utilidad' ~ '^-?[0-9]+(\.[0-9]+)?$' then (x->>'utilidad')::numeric else 0 end as util,
             case when x->>'piezas' ~ '^-?[0-9]+(\.[0-9]+)?$' then (x->>'piezas')::numeric else 0 end as piezas,
             coalesce(nullif(btrim(x->'vendedor'->>'nombre'), ''), 'Sin asignar') as vnom
        from (select d.cuerpo->'venta' as x from public.documentos d
               where d.cuenta_id = p_cuenta and d.coleccion = 'ventas' and d.cuerpo ? 'venta') v
       where coalesce(x->>'fecha', '') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}'
         and coalesce(x->>'abonoDe', '') = '' and coalesce(x->>'esAbono', 'false') <> 'true'),
    t as (select w.*, left(f, 4)::int as y from w where left(f, 4)::int between v_anio - 2 and v_anio),
    primera as (select cli, min(f) as f from w where cli is not null group by cli)
    select jsonb_build_object(
      'anio', v_anio, 'hoy', v_hoy, 'utilidad', v_admin,
      'meses', coalesce((select jsonb_agg(jsonb_build_object('k', k, 'total', s, 'n', n, 'piezas', p,
                          'util', case when v_admin then u end) order by k)
                 from (select left(f, 7) as k, sum(total) as s, count(*) as n, sum(piezas) as p, sum(util) as u
                         from t group by 1) m), '[]'::jsonb),
      'al_dia', coalesce((select jsonb_object_agg(y::text, jsonb_build_object('total', s, 'n', n))
                 from (select y, sum(total) as s, count(*) as n from t where substr(f, 6, 5) <= v_hoy group by y) a), '{}'::jsonb),
      'nuevos', coalesce((select jsonb_object_agg(y::text, n)
                 from (select left(f, 4)::int as y, count(*) as n from primera
                        where left(f, 4)::int between v_anio - 2 and v_anio and substr(f, 6, 5) <= v_hoy group by 1) q), '{}'::jsonb),
      'vendedores', coalesce((select jsonb_agg(jsonb_build_object('nombre', vnom, 'total', s, 'n', n) order by s desc)
                 from (select vnom, sum(total) as s, count(*) as n from t where y = v_anio
                        group by vnom order by 2 desc limit 12) z), '[]'::jsonb)));
end $$;

revoke all on function public.nuvoor_ventas_tablero(uuid, integer) from public, anon;
grant execute on function public.nuvoor_ventas_tablero(uuid, integer) to authenticated;
grant execute on function public.nuvoor_ventas_tablero_disponible() to anon, authenticated;

notify pgrst, 'reload schema';
commit;

-- ---------- Comprobación (léela en el editor SQL) ----------
select '80 · Ventas: tablero del año' as migracion, public.nuvoor_ventas_tablero_disponible() as listo;
