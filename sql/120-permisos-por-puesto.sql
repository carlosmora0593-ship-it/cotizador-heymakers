-- ============================================================
--  120 · CADA PUESTO GUARDA LO SUYO (Imprenta)
--  27 dic 2026. Correr después de 19, 41 y 70. Es seguro repetirlo.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  Qué arregla: quien entraba con su propio correo como Ventas, Diseño o
--  Producción veía botones que la base rechazaba. Lo más grave: la venta de
--  un vendedor no llegaba a la nube, tampoco su dinero a la caja, ni bajaba
--  la existencia.
--
--  Qué puede hacer cada quien desde ahora:
--   Ventas      · Crear ventas y agregar abonos. Ve sólo las suyas del día
--                 (se cambia en Ajustes → Equipo, o con el ajuste vendedorVe)
--                 y, de los demás pedidos, sólo cuánto falta por pagar.
--               · Sumar esos cobros a la caja del día, sin ver la caja.
--               · Confirmar un pedido, cancelarlo si el taller no ha
--                 empezado, avisar al cliente y entregarlo.
--               · Bajar existencia por una venta o un pedido.
--   Diseño      · Además de los archivos: guardar el pliego y liberar.
--   Producción  · Además del estatus: mover la existencia del taller.
--   Los tres    · Levantar vales. Ventas y Producción, también requisiciones
--                 y solicitudes, que siempre esperan autorización.
--
--  Qué NO puede nadie que no sea administrador, ni llamando a la base por
--  fuera de la app: ver costos, utilidad o comisiones de las ventas, ver las
--  ventas de otro día, cambiar o borrar algo ya cobrado, bajar lo recibido,
--  ver cuánto hay en caja, cambiar precios o costos del catálogo, autorizar
--  compras o vales, ni recibir o pagar una compra.
--
--  El administrador trabaja exactamente igual que antes: sus permisos no
--  cambian. No borra ni modifica nada de lo ya guardado.
-- ============================================================

begin;

-- ---------- 0. Piezas chicas ----------
create or replace function public.nuvoor120_n(v jsonb)
returns numeric language sql immutable set search_path = public as $$
  select case when v is null then 0
              when jsonb_typeof(v) = 'number' then (v #>> '{}')::numeric
              when jsonb_typeof(v) = 'string' and (v #>> '{}') ~ '^-?[0-9]{1,12}(\.[0-9]{1,8})?$' then (v #>> '{}')::numeric
              else 0 end
$$;
create or replace function public.nuvoor120_lista(v jsonb)
returns jsonb language sql immutable set search_path = public as $$
  select case when jsonb_typeof(v) = 'array' then v else '[]'::jsonb end
$$;
create or replace function public.nuvoor120_obj(v jsonb)
returns boolean language sql immutable set search_path = public as $$
  select coalesce(jsonb_typeof(v) = 'object', false)
$$;
-- ¿La lista nueva es la vieja con renglones agregados? `tope` es cuántos guarda la app:
-- al llegar ahí tira los más viejos, y eso no cuenta como borrar.
create or replace function public.nuvoor120_solo_agrega(vieja jsonb, nueva jsonb, tope int)
returns boolean language sql immutable set search_path = public as $$
  with v as (select value x from jsonb_array_elements(public.nuvoor120_lista(vieja))),
       n as (select value x from jsonb_array_elements(public.nuvoor120_lista(nueva))),
       falta as (select count(*) c from v where not exists (select 1 from n where n.x = v.x)),
       mas as (select count(*) c from n where not exists (select 1 from v where v.x = n.x))
  select (select c from falta) <= greatest(0, (select count(*) from v) + (select c from mas) - tope)
$$;
create or replace function public.nuvoor120_hoy()
returns date language sql stable set search_path = public as $$
  select (now() at time zone 'America/Mexico_City')::date
$$;
-- «Hoy» para mostrar: en Tijuana todavía es hoy cuando en el centro ya es mañana.
create or replace function public.nuvoor120_dia_visible()
returns text language sql stable set search_path = public as $$
  select (now() at time zone 'America/Tijuana')::date::text
$$;
-- El puesto de quien llama, sólo en un negocio de Imprenta. Sin permiso, se detiene.
create or replace function public.nuvoor120_puesto(p_cuenta uuid, p_puestos text[])
returns text language plpgsql stable security definer set search_path = public as $$
declare v text;
begin
  if auth.uid() is null then raise exception 'Inicia sesión.' using errcode = '42501'; end if;
  v := public.rol_en(p_cuenta);
  if v is null or not (v = any(p_puestos)) then
    raise exception 'Tu puesto no tiene permiso para esto.' using errcode = '42501';
  end if;
  return v;
end $$;

-- Lo que ya se aplicó al inventario. Si un aparato manda dos veces el mismo
-- movimiento (se fue el internet antes de la respuesta), sólo cuenta uno.
create table if not exists public.nuvoor_imprenta_movs (
  cuenta_id uuid        not null references public.cuentas(id) on delete cascade,
  mov_id    text        not null,
  por       uuid,
  creado    timestamptz not null default now(),
  primary key (cuenta_id, mov_id)
);
alter table public.nuvoor_imprenta_movs enable row level security;
revoke all on public.nuvoor_imprenta_movs from public, anon, authenticated;

-- ---------- 1. Qué puede hacer quien entró ----------
create or replace function public.nuvoor_imprenta_vendedor_ve(p_cuenta uuid)
returns text language sql stable security definer set search_path = public as $$
  select case when (select cuerpo->'P'->>'vendedorVe' from public.documentos
                     where cuenta_id = p_cuenta and coleccion = 'config' and doc_id = 'parametros') = 'todas'
              then 'todas' else 'suyas' end
$$;
create or replace function public.nuvoor_imprenta_acceso(p_cuenta uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v text;
begin
  v := public.nuvoor120_puesto(p_cuenta, array['admin','ventas','diseno','produccion']);
  return jsonb_build_object('version', 120, 'rol', v,
    'ventas', v = 'ventas', 'pedido', true, 'catalogo', v <> 'admin',
    've', case when v = 'ventas' then public.nuvoor_imprenta_vendedor_ve(p_cuenta) end);
end $$;

-- ---------- 2. Ventas: leer ----------
-- Una venta como la puede ver un vendedor: sin costo, utilidad ni comisión.
create or replace function public.nuvoor120_sin_costos(v jsonb)
returns jsonb language sql immutable set search_path = public as $$
  select (v - 'costo' - 'utilidad' - 'comisionPct' - 'comision' - 'autorUid')
    || case when jsonb_typeof(v->'lineas') = 'array' then jsonb_build_object('lineas',
         (select coalesce(jsonb_agg(case when jsonb_typeof(x) = 'object' then x - 'costo' - 'utilidad' - 'costoUni' else x end order by n), '[]')
            from jsonb_array_elements(v->'lineas') with ordinality t(x, n))) else '{}'::jsonb end
    || case when jsonb_typeof(v->'partidas') = 'array' then jsonb_build_object('partidas',
         (select coalesce(jsonb_agg(case when jsonb_typeof(x) = 'object' then x - 'costo' - 'utilidad' - 'costoUni' else x end order by n), '[]')
            from jsonb_array_elements(v->'partidas') with ordinality t(x, n))) else '{}'::jsonb end
$$;
-- De la venta de otro sólo sale lo necesario para no cobrar dos veces.
create or replace function public.nuvoor120_saldo(v jsonb)
returns jsonb language sql immutable set search_path = public as $$
  select jsonb_build_object('folio', v->'folio', 'fecha', v->'fecha', 'cliente', v->'cliente', 'clienteId', v->'clienteId',
    'total', public.nuvoor120_n(v->'total'), 'recibido', public.nuvoor120_n(v->'recibido'), 'estado', v->'estado', 'pago', v->'pago',
    'nota', case when v->'nota'->>'folio' is not null then jsonb_build_object('folio', v->'nota'->'folio', 'fecha', v->'nota'->'fecha') end,
    'factura', case when public.nuvoor120_obj(v->'factura') then v->'factura' else '{"requiere":false}'::jsonb end,
    'ajena', true)
$$;
create or replace function public.nuvoor120_ve_venta(v jsonb, p_ve text)
returns jsonb language sql stable set search_path = public as $$
  select case when (p_ve = 'todas' or v->>'autorUid' = auth.uid()::text)
               and left(v->>'fecha', 10) >= public.nuvoor120_dia_visible()
              then public.nuvoor120_sin_costos(v)
              else public.nuvoor120_saldo(v) end
$$;
-- p_folio vacío: lo que se carga al abrir. Con folio: esa venta, o nada.
create or replace function public.nuvoor_imprenta_ventas(p_cuenta uuid, p_folio text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_ve text; v_hoy text := public.nuvoor120_dia_visible(); r jsonb;
begin
  perform public.nuvoor120_puesto(p_cuenta, array['ventas']);
  v_ve := public.nuvoor_imprenta_vendedor_ve(p_cuenta);
  if p_folio is not null then
    select public.nuvoor120_ve_venta(cuerpo->'venta', v_ve) into r from public.documentos
     where cuenta_id = p_cuenta and coleccion = 'ventas' and doc_id = p_folio;
    return jsonb_build_object('venta', r);
  end if;
  return jsonb_build_object(
    've', v_ve,
    'ventas', (select coalesce(jsonb_agg(public.nuvoor120_ve_venta(d.cuerpo->'venta', v_ve) order by d.fecha desc, d.doc_id desc), '[]')
      from public.documentos d
      where d.cuenta_id = p_cuenta and d.coleccion = 'ventas' and public.nuvoor120_obj(d.cuerpo->'venta')
        and ((left(d.cuerpo->'venta'->>'fecha', 10) >= v_hoy
              and (v_ve = 'todas' or d.cuerpo->'venta'->>'autorUid' = auth.uid()::text))
          or public.nuvoor120_n(d.cuerpo->'venta'->'total') - public.nuvoor120_n(d.cuerpo->'venta'->'recibido') > 0.004
          or exists (select 1 from public.documentos c where c.cuenta_id = p_cuenta and c.coleccion = 'cotizaciones' and c.doc_id = d.doc_id
                       and c.cuerpo->'cot'->>'estado' = 'confirmada' and coalesce(c.cuerpo->'cot'->'op'->>'estatus', '') <> 'Entregada'))),
    -- Los folios de hoy que ya son de otra venta: sólo el número, para no repetirlo.
    'folios', (select coalesce(jsonb_agg(d.doc_id), '[]') from public.documentos d
      where d.cuenta_id = p_cuenta and d.coleccion = 'ventas'
        and (d.actualizado > now() - interval '36 hours' or left(d.fecha, 10) >= v_hoy)));
end $$;

-- ---------- 3. Ventas: guardar ----------
-- Crea la venta o le agrega lo que falta. Nunca quita, nunca baja lo recibido
-- y nunca cambia el importe de una venta de mostrador ya cobrada.
create or replace function public.nuvoor_imprenta_venta_guarda(p_cuenta uuid, p_folio text, p_venta jsonb, p_nueva boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_ve text; f text; fila public.documentos%rowtype; v jsonb; n jsonb; a jsonb; hay jsonb; suma numeric := 0; m numeric; tot numeric; cot jsonb;
  nuevos jsonb := '[]'; hoy date := public.nuvoor120_hoy(); fecha date;
begin
  perform public.nuvoor120_puesto(p_cuenta, array['ventas']);
  v_ve := public.nuvoor_imprenta_vendedor_ve(p_cuenta);
  f := btrim(coalesce(p_folio, ''));
  if length(f) not between 3 and 60 or f ~ '[/\\]' then raise exception 'El folio de la venta no es válido.' using errcode = '22023'; end if;
  if not public.nuvoor120_obj(p_venta) or length(p_venta::text) > 400000 then raise exception 'La venta no se puede leer.' using errcode = '22023'; end if;
  tot := round(public.nuvoor120_n(p_venta->'total'), 2);
  if tot < 0 or tot > 99999999 or public.nuvoor120_n(p_venta->'recibido') < 0 or public.nuvoor120_n(p_venta->'recibido') > 99999999 then
    raise exception 'El importe de la venta no es válido.' using errcode = '22023';
  end if;

  -- Un solo guardado a la vez por negocio: dos aparatos no estrenan el mismo folio.
  perform pg_advisory_xact_lock(hashtextextended(p_cuenta::text || ':ventas', 120));

  -- La misma venta ya había subido y se perdió la respuesta.
  if p_nueva and coalesce(p_venta->>'nid', '') <> '' then
    select * into fila from public.documentos where cuenta_id = p_cuenta and coleccion = 'ventas'
       and cuerpo->'venta'->>'nid' = p_venta->>'nid' limit 1;
    if found then return jsonb_build_object('ok', true, 'ya', true, 'folio', fila.doc_id); end if;
  end if;

  select * into fila from public.documentos where cuenta_id = p_cuenta and coleccion = 'ventas' and doc_id = f for update;

  if not found then
    begin fecha := left(p_venta->>'fecha', 10)::date; exception when others then fecha := null; end;
    if fecha is null or fecha > hoy + 1 or fecha < hoy - 90 then raise exception 'La fecha de la venta no es válida.' using errcode = '22023'; end if;
    v := (p_venta - 'ajena' - 'autorUid') || jsonb_build_object('folio', f, 'total', tot,
           'recibido', round(public.nuvoor120_n(p_venta->'recibido'), 2), 'autorUid', auth.uid(), 'guardada', now());
    insert into public.documentos (cuenta_id, coleccion, doc_id, cuerpo, fecha, total)
    values (p_cuenta, 'ventas', f, jsonb_build_object('venta', v, 'fecha', v->'fecha', 'total', v->'total'), v->>'fecha', tot);
    return jsonb_build_object('ok', true, 'nueva', true, 'folio', f, 'venta', public.nuvoor120_ve_venta(v, v_ve));
  end if;

  if p_nueva then return jsonb_build_object('existe', true); end if;

  -- ---- Ya existe: sólo se agrega ----
  v := fila.cuerpo->'venta';
  if coalesce(v->>'nid', '') <> '' and coalesce(p_venta->>'nid', '') <> '' and v->>'nid' <> p_venta->>'nid' then
    raise exception 'Ese folio ya es de otra venta.' using errcode = '23505';
  end if;
  hay := public.nuvoor120_lista(v->'abonos');
  for a in select value from jsonb_array_elements(public.nuvoor120_lista(p_venta->'abonos')) loop
    m := round(public.nuvoor120_n(a->'monto'), 2);
    if coalesce(a->>'id', '') = '' or m <= 0 or m > 99999999 then continue; end if;
    if a->>'id' = coalesce(v->>'cobroId41', '') or exists (select 1 from jsonb_array_elements(hay || nuevos) x where x->>'id' = a->>'id') then continue; end if;
    nuevos := nuevos || jsonb_build_array((a - 'autorUid') || jsonb_build_object('monto', m, 'autorUid', auth.uid()));
    suma := suma + m;
  end loop;
  -- El cobro de un pedido que se registró entero (sin lista de abonos) desde otro aparato.
  if jsonb_array_length(public.nuvoor120_lista(p_venta->'abonos')) = 0 and coalesce(p_venta->>'cobroId41', '') <> ''
     and coalesce(v->>'cobroId41', '') <> p_venta->>'cobroId41' and coalesce(p_venta->>'mostrador', '') <> 'true'
     and not exists (select 1 from jsonb_array_elements(hay) x where x->>'id' = p_venta->>'cobroId41') then
    m := round(public.nuvoor120_n(p_venta->'recibido'), 2);
    if m > 0 then
      nuevos := nuevos || jsonb_build_array(jsonb_build_object('id', p_venta->'cobroId41', 'fecha', p_venta->'fecha', 'monto', m, 'pago', p_venta->'pago', 'autorUid', auth.uid()));
      suma := suma + m;
    end if;
  end if;

  n := v;
  -- El importe de un pedido sigue a su cotización, si ésa ya cambió.
  if coalesce(v->>'mostrador', '') <> 'true' and abs(tot - public.nuvoor120_n(v->'total')) > 0.004 then
    select cuerpo->'cot' into cot from public.documentos where cuenta_id = p_cuenta and coleccion = 'cotizaciones' and doc_id = f;
    if cot is not null and abs(round(public.nuvoor120_n(cot->'_total'), 2) - tot) < 0.02 then
      n := n || jsonb_build_object('total', tot);
      for a in select to_jsonb(k) from unnest(array['costo','utilidad','piezas','articulo','partidas','cfdi']) k loop
        if p_venta ? (a #>> '{}') then n := n || jsonb_build_object(a #>> '{}', p_venta->(a #>> '{}')); end if;
      end loop;
    end if;
  end if;
  if suma > 0 then
    n := n || jsonb_build_object('abonos', hay || nuevos, 'recibido', round(public.nuvoor120_n(v->'recibido') + suma, 2));
  end if;
  if n is distinct from v then
    m := public.nuvoor120_n(n->'total') - public.nuvoor120_n(n->'recibido');
    n := n || jsonb_build_object('estado', case when m <= 0.004 then 'pagado' when public.nuvoor120_n(n->'recibido') > 0 then 'anticipo' else 'pendiente' end);
  end if;
  if coalesce(v->'nota'->>'folio', '') = '' and coalesce(p_venta->'nota'->>'folio', '') <> '' then n := n || jsonb_build_object('nota', p_venta->'nota'); end if;
  if coalesce(v->'factura'->>'estado', '') <> 'facturada' and p_venta->'factura'->>'requiere' = 'true' then n := n || jsonb_build_object('factura', p_venta->'factura'); end if;
  if coalesce(v->>'turnoId', '') = '' and coalesce(p_venta->>'turnoId', '') <> '' then n := n || jsonb_build_object('turnoId', p_venta->'turnoId'); end if;
  if n is distinct from v then
    update public.documentos set cuerpo = fila.cuerpo || jsonb_build_object('venta', n, 'total', n->'total'), total = public.nuvoor120_n(n->'total')
     where cuenta_id = p_cuenta and coleccion = 'ventas' and doc_id = f;
  end if;
  return jsonb_build_object('ok', true, 'folio', f, 'venta', public.nuvoor120_ve_venta(n, v_ve));
end $$;

-- El siguiente folio de factura, apartado: dos vendedores no usan el mismo. Es
-- el único dato de Ajustes que un vendedor mueve, y sólo hacia adelante.
create or replace function public.nuvoor_imprenta_folio_factura(p_cuenta uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare b jsonb; n numeric;
begin
  perform public.nuvoor120_puesto(p_cuenta, array['ventas']);
  select cuerpo into b from public.documentos where cuenta_id = p_cuenta and coleccion = 'config' and doc_id = 'parametros' for update;
  if not public.nuvoor120_obj(b->'P'->'empresa') then return jsonb_build_object('folio', null); end if;
  n := greatest(1, floor(public.nuvoor120_n(b->'P'->'empresa'->'folioFactura')));
  update public.documentos set cuerpo = jsonb_set(b, '{P,empresa,folioFactura}', to_jsonb(n + 1)) where cuenta_id = p_cuenta and coleccion = 'config' and doc_id = 'parametros';
  return jsonb_build_object('folio', n);
end $$;

-- ---------- 4. Caja: el vendedor suma, no ve ----------
-- Sale sólo si está abierta o cerrada y de quién es el turno. Sin fondo, sin
-- movimientos, sin lo que debe haber.
create or replace function public.nuvoor_imprenta_caja(p_cuenta uuid, p_fecha text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c jsonb;
begin
  perform public.nuvoor120_puesto(p_cuenta, array['ventas']);
  select cuerpo->'caja' into c from public.documentos where cuenta_id = p_cuenta and coleccion = 'caja' and doc_id = p_fecha;
  if not public.nuvoor120_obj(c) then return jsonb_build_object('caja', null); end if;
  return jsonb_build_object('caja', jsonb_strip_nulls(jsonb_build_object('fecha', p_fecha, 'abierta', c->'abierta' = 'true'::jsonb,
      'aperturaRevision', c->'aperturaRevision', 'reabreDe', c->'reabreDe'))
    || jsonb_build_object('hora', coalesce(c->>'hora', ''), 'fondo', 0, 'movs', '[]'::jsonb, 'cobros', '[]'::jsonb,
      'cierre', case when public.nuvoor120_obj(c->'cierre') then jsonb_strip_nulls(jsonb_build_object('id', c->'cierre'->'id', 'hora', c->'cierre'->'hora', 'cerradoDesde', c->'cierre'->'cerradoDesde')) end,
      'turnos', (select coalesce(jsonb_agg(jsonb_build_object('id', t->'id', 'cajero', t->'cajero', 'abre', t->'abre', 'fondo', 0,
          'cierre', case when public.nuvoor120_obj(t->'cierre') then jsonb_build_object('hora', t->'cierre'->'hora') end)), '[]')
        from jsonb_array_elements(public.nuvoor120_lista(c->'turnos')) t)));
end $$;
create or replace function public.nuvoor_imprenta_caja_agrega(p_cuenta uuid, p_fecha text, p_caja jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare fila public.documentos%rowtype; c jsonb; x jsonb; cob jsonb := '[]'; mov jsonb := '[]'; m numeric; hoy date := public.nuvoor120_hoy(); f date; borr jsonb;
begin
  perform public.nuvoor120_puesto(p_cuenta, array['ventas']);
  begin f := p_fecha::date; exception when others then f := null; end;
  if f is null or p_fecha <> f::text or f > hoy + 1 or f < hoy - 90 then raise exception 'La fecha de la caja no es válida.' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_cuenta::text || ':caja', 120));
  select * into fila from public.documentos where cuenta_id = p_cuenta and coleccion = 'caja' and doc_id = p_fecha for update;
  c := case when found and public.nuvoor120_obj(fila.cuerpo->'caja') then fila.cuerpo->'caja' end;
  borr := public.nuvoor120_lista(c->'movsBorrados');
  for x in select value from jsonb_array_elements(public.nuvoor120_lista(p_caja->'cobros')) loop
    m := round(public.nuvoor120_n(x->'total'), 2);
    if coalesce(x->>'id', '') = '' or coalesce(x->>'folio', '') = '' or m <= 0 or m > 99999999 then continue; end if;
    if exists (select 1 from jsonb_array_elements(public.nuvoor120_lista(c->'cobros') || cob) y where y->>'id' = x->>'id') then continue; end if;
    cob := cob || jsonb_build_array(jsonb_build_object('id', x->'id', 'folio', x->'folio', 'fecha', p_fecha, 'total', m, 'method', coalesce(x->'method', '""'),
             'shiftId', coalesce(x->'shiftId', '""'), 'aperturaRevision', public.nuvoor120_n(x->'aperturaRevision'), 'autorUid', auth.uid()));
  end loop;
  for x in select value from jsonb_array_elements(public.nuvoor120_lista(p_caja->'movs')) loop
    m := round(public.nuvoor120_n(x->'monto'), 2);
    -- Sólo dinero que entró por una venta: sacar dinero, retirar o corregir es del administrador.
    if coalesce(x->>'id', '') = '' or x->>'tipo' is distinct from 'venta' or coalesce(x->>'folio', '') = '' or m <= 0 or m > 99999999 then continue; end if;
    if borr @> jsonb_build_array(x->>'id') or exists (select 1 from jsonb_array_elements(public.nuvoor120_lista(c->'movs') || mov) y where y->>'id' = x->>'id') then continue; end if;
    mov := mov || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('id', x->'id', 'hora', x->'hora', 'tipo', 'venta', 'concepto', left(coalesce(x->>'concepto', 'Venta'), 160),
             'folio', x->'folio', 'monto', m, 'turnoId', x->'turnoId', 'quien', x->'quien', 'antesDeAbrir', x->'antesDeAbrir', 'autorUid', auth.uid())));
  end loop;
  if jsonb_array_length(cob) + jsonb_array_length(mov) = 0 then return jsonb_build_object('ok', true, 'agregados', 0); end if;
  c := coalesce(c, jsonb_build_object('fecha', p_fecha, 'abierta', false, 'fondo', 0, 'hora', '', 'cierre', null));
  c := c || jsonb_build_object('cobros', public.nuvoor120_lista(c->'cobros') || cob, 'movs', public.nuvoor120_lista(c->'movs') || mov);
  if fila.doc_id is null then
    insert into public.documentos (cuenta_id, coleccion, doc_id, cuerpo, fecha) values (p_cuenta, 'caja', p_fecha, jsonb_build_object('caja', c, 'fecha', p_fecha), p_fecha);
  else
    update public.documentos set cuerpo = fila.cuerpo || jsonb_build_object('caja', c) where cuenta_id = p_cuenta and coleccion = 'caja' and doc_id = p_fecha;
  end if;
  return jsonb_build_object('ok', true, 'agregados', jsonb_array_length(cob) + jsonb_array_length(mov));
end $$;

-- ---------- 5. Existencias, vales y requisiciones ----------
-- La app manda sólo las partes que ese puesto usa. De ahí se toma lo permitido
-- y todo lo demás del catálogo (precios, costos, servicios) queda como estaba.
create or replace function public.nuvoor120_texto(t text)
returns text language sql immutable set search_path = public as $$
  select translate(lower(btrim(coalesce(t, ''))), 'áéíóúüñàèìòù', 'aeiouunaeiou')
$$;
create or replace function public.nuvoor120_solo(o jsonb, llaves text[])
returns jsonb language sql immutable set search_path = public as $$
  select coalesce(jsonb_object_agg(key, value), '{}') from jsonb_each(case when jsonb_typeof(o) = 'object' then o else '{}'::jsonb end) where key = any(llaves)
$$;
create or replace function public.nuvoor120_catalogo_parte(c jsonb)
returns jsonb language sql immutable set search_path = public as $$
  select jsonb_build_object(
    'articulos', (select coalesce(jsonb_agg(public.nuvoor120_solo(a, array['id','existencia','invVariantes','invVariantesRevisar'])), '[]') from jsonb_array_elements(public.nuvoor120_lista(c->'articulos')) a),
    'insumos', (select coalesce(jsonb_agg(public.nuvoor120_solo(a, array['id','existencia','rollos','suelto'])), '[]') from jsonb_array_elements(public.nuvoor120_lista(c->'insumos')) a),
    'herramienta', (select coalesce(jsonb_agg(public.nuvoor120_solo(a, array['id','hay'])), '[]') from jsonb_array_elements(public.nuvoor120_lista(c->'herramienta')) a),
    'invMovs', public.nuvoor120_lista(c->'invMovs'), 'insumoMovs', public.nuvoor120_lista(c->'insumoMovs'),
    'vales', public.nuvoor120_lista(c->'vales'), 'compras', public.nuvoor120_lista(c->'compras'), 'solicitudes', public.nuvoor120_lista(c->'solicitudes'))
$$;
create or replace function public.nuvoor_imprenta_catalogo_guarda(p_cuenta uuid, p_version timestamptz, p_parte jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  rol text; fila public.documentos%rowtype; c jsonb; antes jsonb; x jsonb; y jsonb; z jsonb; e jsonb; fuera int := 0; i int; j int; d numeric; q numeric; n numeric;
  arts jsonb; ins jsonb; herr jsonb; movs jsonb; imovs jsonb; vales jsonb; comp jsonb; sols jsonb; ids text[]; ver timestamptz; ok boolean; dejo text;
begin
  rol := public.nuvoor120_puesto(p_cuenta, array['ventas','produccion','diseno']);
  if not public.nuvoor120_obj(p_parte) or length(p_parte::text) > 6000000 then raise exception 'El cambio no se puede leer.' using errcode = '22023'; end if;
  select * into fila from public.documentos where cuenta_id = p_cuenta and coleccion = 'config' and doc_id = 'catalogo' for update;
  if not found or not public.nuvoor120_obj(fila.cuerpo->'cat') then raise exception 'El negocio todavía no tiene catálogo.' using errcode = '22023'; end if;
  -- Alguien más guardó desde que este aparato leyó: que vuelva a mezclar.
  if p_version is not null and fila.actualizado is distinct from p_version then return jsonb_build_object('conflicto', true); end if;
  c := fila.cuerpo->'cat'; antes := c;
  arts := public.nuvoor120_lista(c->'articulos'); ins := public.nuvoor120_lista(c->'insumos'); herr := public.nuvoor120_lista(c->'herramienta');
  movs := public.nuvoor120_lista(c->'invMovs'); imovs := public.nuvoor120_lista(c->'insumoMovs');
  vales := public.nuvoor120_lista(c->'vales'); comp := public.nuvoor120_lista(c->'compras'); sols := public.nuvoor120_lista(c->'solicitudes');

  -- 5a. Artículos: la existencia sale de sus movimientos, no del número que mande el aparato.
  select coalesce(array_agg(value->>'id'), '{}') into ids from jsonb_array_elements(movs);
  for x in select value from jsonb_array_elements(public.nuvoor120_lista(p_parte->'invMovs')) loop
    if coalesce(x->>'id', '') = '' or x->>'id' = any(ids) then continue; end if;
    if exists (select 1 from public.nuvoor_imprenta_movs where cuenta_id = p_cuenta and mov_id = 'a:' || (x->>'id')) then continue; end if;
    d := public.nuvoor120_n(x->'delta'); q := public.nuvoor120_n(x->'cantidad');
    select (o - 1)::int, v into i, y from jsonb_array_elements(arts) with ordinality t(v, o) where v->>'id' = x->>'artId' limit 1;
    ok := found and abs(d) <= 1000000 and rol <> 'diseno';
    if ok and rol = 'ventas' then
      if d > 0 then   -- sólo regresa lo que ese mismo pedido había sacado
        ok := coalesce(x->'req'->>'folio', '') <> '' and x->>'nota' like 'Regreso por cancelación%'
          and d + (select coalesce(sum(public.nuvoor120_n(v->'delta')), 0) from jsonb_array_elements(movs) v where v->>'artId' = x->>'artId' and v->'req'->>'folio' = x->'req'->>'folio') <= 0.0005;
      else ok := d < 0 and x->>'tipo' = 'Salida'; end if;
    end if;
    if not ok then fuera := fuera + 1; continue; end if;
    n := public.nuvoor120_n(y->'existencia') + d;
    y := y || jsonb_build_object('existencia', n);
    if public.nuvoor120_obj(x->'variante') then
      e := public.nuvoor120_lista(y->'invVariantes');
      select (o - 1)::int, v into j, z from jsonb_array_elements(e) with ordinality t(v, o)
       where public.nuvoor120_texto(v->>'talla') = public.nuvoor120_texto(x->'variante'->>'talla') and public.nuvoor120_texto(v->>'color') = public.nuvoor120_texto(x->'variante'->>'color') limit 1;
      if not found then j := jsonb_array_length(e); z := jsonb_build_object('talla', coalesce(x->'variante'->>'talla', ''), 'color', coalesce(x->'variante'->>'color', ''), 'existencia', 0); e := e || jsonb_build_array(z); end if;
      z := z || jsonb_build_object('existencia', public.nuvoor120_n(z->'existencia') + case when x->>'tipo' = 'Clasificación' then q else d end);
      y := y || jsonb_build_object('invVariantes', jsonb_set(e, array[j::text], z));
      x := x || jsonb_build_object('quedaVariante', z->'existencia');
    elsif jsonb_array_length(public.nuvoor120_lista(y->'invVariantes')) > 0 and x->>'tipo' <> 'Entrada'
      and n < (select coalesce(sum(public.nuvoor120_n(v->'existencia')), 0) from jsonb_array_elements(y->'invVariantes') v) then
      y := y || '{"invVariantesRevisar":true}';
    end if;
    arts := jsonb_set(arts, array[i::text], y);
    movs := movs || jsonb_build_array(x || jsonb_build_object('queda', n, 'autorUid', auth.uid()));
    insert into public.nuvoor_imprenta_movs (cuenta_id, mov_id, por) values (p_cuenta, 'a:' || (x->>'id'), auth.uid()) on conflict do nothing;
  end loop;

  -- 5b. Insumos y rollos.
  select coalesce(array_agg(value->>'id'), '{}') into ids from jsonb_array_elements(imovs);
  for x in select value from jsonb_array_elements(public.nuvoor120_lista(p_parte->'insumoMovs')) loop
    if coalesce(x->>'id', '') = '' or x->>'id' = any(ids) then continue; end if;
    if exists (select 1 from public.nuvoor_imprenta_movs where cuenta_id = p_cuenta and mov_id = 'i:' || (x->>'id')) then continue; end if;
    d := public.nuvoor120_n(x->'delta');
    select (o - 1)::int, v into i, y from jsonb_array_elements(ins) with ordinality t(v, o) where v->>'id' = x->>'insumoId' limit 1;
    ok := found and abs(d) <= 1000000 and rol <> 'diseno';
    if ok and rol = 'ventas' and d > 0 then
      ok := coalesce(x->>'folio', '') <> '' and x->>'nota' like 'Regreso por cancelación%'
        and d + (select coalesce(sum(public.nuvoor120_n(v->'delta')), 0) from jsonb_array_elements(imovs) v where v->>'insumoId' = x->>'insumoId' and v->>'folio' = x->>'folio') <= 0.0005;
    end if;
    if not ok then fuera := fuera + 1; continue; end if;
    y := y || jsonb_build_object('existencia', round(public.nuvoor120_n(y->'existencia') + d, 4));
    select value into z from jsonb_array_elements(public.nuvoor120_lista(p_parte->'insumos')) where value->>'id' = y->>'id' limit 1;
    if found and jsonb_typeof(z->'rollos') = 'array' then
      y := y || jsonb_build_object('rollos', z->'rollos');
      if z ? 'suelto' then y := y || jsonb_build_object('suelto', z->'suelto'); end if;
    end if;
    ins := jsonb_set(ins, array[i::text], y);
    imovs := imovs || jsonb_build_array(x || jsonb_build_object('queda', y->'existencia', 'autorUid', auth.uid()));
    insert into public.nuvoor_imprenta_movs (cuenta_id, mov_id, por) values (p_cuenta, 'i:' || (x->>'id'), auth.uid()) on conflict do nothing;
  end loop;

  -- 5c. Vales: levantarlos, y devolver al almacén lo prestado. Autorizar es del administrador.
  for x in select value from jsonb_array_elements(public.nuvoor120_lista(p_parte->'vales')) loop
    if coalesce(x->>'id', '') = '' then continue; end if;
    select (o - 1)::int, v into i, y from jsonb_array_elements(vales) with ordinality t(v, o) where v->>'id' = x->>'id' limit 1;
    if not found then
      if x->>'estado' is distinct from 'pedido' or x->>'clase' not in ('herr','caja') then fuera := fuera + 1; continue; end if;
      if exists (select 1 from jsonb_array_elements(vales) v where v->>'clase' = x->>'clase' and public.nuvoor120_n(v->'folioN') = public.nuvoor120_n(x->'folioN')) then
        x := x || jsonb_build_object('folioN', (select max(public.nuvoor120_n(v->'folioN')) + 1 from jsonb_array_elements(vales) v where v->>'clase' = x->>'clase'));
      end if;
      vales := vales || jsonb_build_array((x - 'autorizo' - 'entregado' - 'gastado') || jsonb_build_object('autorUid', auth.uid()));
    elsif x is distinct from y then
      select (o - 1)::int, v into j, z from jsonb_array_elements(herr) with ordinality t(v, o) where v->>'id' = y->>'herrId' limit 1;
      if found and y->>'clase' = 'herr' and y->>'estado' = 'entregado' and x->>'estado' = 'devuelto' and z->>'tipo' = 'presta' then
        herr := jsonb_set(herr, array[j::text], z || jsonb_build_object('hay', public.nuvoor120_n(z->'hay') + public.nuvoor120_n(y->'cant')));
        vales := jsonb_set(vales, array[i::text], y || jsonb_build_object('estado', 'devuelto', 'devuelto', x->'devuelto', 'devolvioUid', auth.uid()));
      else fuera := fuera + 1; end if;
    end if;
  end loop;

  if rol in ('ventas','produccion') then
    -- 5d. Requisiciones: crear y corregir mientras nadie las autoriza; después, sólo comentar o avisar de un problema.
    for x in select value from jsonb_array_elements(public.nuvoor120_lista(p_parte->'compras')) loop
      if coalesce(x->>'folio', '') = '' then continue; end if;
      select (o - 1)::int, v into i, y from jsonb_array_elements(comp) with ordinality t(v, o) where v->>'folio' = x->>'folio' limit 1;
      ok := found;
      if not ok or y->>'estado' in ('borrador','porAutorizar','rechazada') then
        if ok and x is not distinct from y then continue; end if;
        dejo := case when x->>'estado' in ('borrador','cancelada') then x->>'estado' when ok and x->>'estado' = 'rechazada' then 'rechazada' else 'porAutorizar' end;
        if dejo = 'cancelada' and not ok then fuera := fuera + 1; continue; end if;
        z := (x - 'pagada' - 'recibida' - 'factura' - 'oc' - 'autoriza') || jsonb_build_object('estado', dejo, 'pagada', null, 'recibida', null,
               'autoriza', case when dejo = 'rechazada' then y->'autoriza' else jsonb_build_object('necesita', true, 'estado', 'pendiente', 'quien', '', 'fecha', '', 'motivo', '') end,
               'autorUid', coalesce(y->'autorUid', to_jsonb(auth.uid())),
               'partidas', (select coalesce(jsonb_agg(case when jsonb_typeof(p) = 'object' then p || '{"recibido":0}' else p end order by o), '[]') from jsonb_array_elements(public.nuvoor120_lista(x->'partidas')) with ordinality t(p, o)));
        if ok then comp := jsonb_set(comp, array[i::text], z); else comp := comp || jsonb_build_array(z); end if;
      elsif x is distinct from y then
        z := y;
        if public.nuvoor120_solo_agrega(y->'comentarios', x->'comentarios', 100000) then z := z || jsonb_build_object('comentarios', public.nuvoor120_lista(x->'comentarios')); end if;
        if public.nuvoor120_solo_agrega(y->'bitacora', x->'bitacora', 100000) then z := z || jsonb_build_object('bitacora', public.nuvoor120_lista(x->'bitacora')); end if;
        if public.nuvoor120_obj(x->'aviso') and x->'aviso'->>'atendido' = 'false' then z := z || jsonb_build_object('aviso', x->'aviso'); end if;
        if y->>'estado' = 'autorizada' and x->>'estado' = 'enviada' then z := z || '{"estado":"enviada"}'; end if;
        -- La orden de compra nace al abrirla ya autorizada: se guarda la primera, no se cambia.
        if not public.nuvoor120_obj(y->'oc') and coalesce(x->'oc'->>'folio', '') <> '' then z := z || jsonb_build_object('oc', x->'oc'); end if;
        if x->>'estado' is distinct from z->>'estado' or x->'partidas' is distinct from y->'partidas' or x->'pagada' is distinct from y->'pagada'
           or x->'recibida' is distinct from y->'recibida' or x->'factura' is distinct from y->'factura' or x->'provId' is distinct from y->'provId' then
          fuera := fuera + 1; z := y;
        end if;
        comp := jsonb_set(comp, array[i::text], z);
      end if;
    end loop;
    -- 5e. Solicitudes de material a Compras.
    for x in select value from jsonb_array_elements(public.nuvoor120_lista(p_parte->'solicitudes')) loop
      if coalesce(x->>'folio', '') = '' then continue; end if;
      select (o - 1)::int, v into i, y from jsonb_array_elements(sols) with ordinality t(v, o) where v->>'folio' = x->>'folio' limit 1;
      if not found then
        if x->>'estado' not in ('pendiente','atendida') then fuera := fuera + 1; continue; end if;
        sols := sols || jsonb_build_array(x || jsonb_build_object('autorUid', auth.uid()));
      elsif x is distinct from y then
        if y->>'estado' = 'pendiente' and (x->>'estado' = 'cancelada'
           or (x->>'estado' = 'atendida' and exists (select 1 from jsonb_array_elements(comp) r where r->>'folio' = x->>'req'))) then
          sols := jsonb_set(sols, array[i::text], y || jsonb_build_object('estado', x->'estado', 'req', coalesce(x->'req', '""'), 'nota', coalesce(x->'nota', '""')));
        else fuera := fuera + 1; end if;
      end if;
    end loop;
  end if;

  -- El historial guarda los últimos 400, igual que la app.
  if jsonb_array_length(movs) > 400 then select jsonb_agg(v order by o) into movs from jsonb_array_elements(movs) with ordinality t(v, o) where o > (select count(*) - 400 from jsonb_array_elements(movs)); end if;
  if jsonb_array_length(imovs) > 400 then select jsonb_agg(v order by o) into imovs from jsonb_array_elements(imovs) with ordinality t(v, o) where o > (select count(*) - 400 from jsonb_array_elements(imovs)); end if;
  c := c || case when arts <> public.nuvoor120_lista(c->'articulos') then jsonb_build_object('articulos', arts) else '{}' end
         || case when ins <> public.nuvoor120_lista(c->'insumos') then jsonb_build_object('insumos', ins) else '{}' end
         || case when herr <> public.nuvoor120_lista(c->'herramienta') then jsonb_build_object('herramienta', herr) else '{}' end
         || case when movs <> public.nuvoor120_lista(c->'invMovs') then jsonb_build_object('invMovs', movs) else '{}' end
         || case when imovs <> public.nuvoor120_lista(c->'insumoMovs') then jsonb_build_object('insumoMovs', imovs) else '{}' end
         || case when vales <> public.nuvoor120_lista(c->'vales') then jsonb_build_object('vales', vales) else '{}' end
         || case when comp <> public.nuvoor120_lista(c->'compras') then jsonb_build_object('compras', comp) else '{}' end
         || case when sols <> public.nuvoor120_lista(c->'solicitudes') then jsonb_build_object('solicitudes', sols) else '{}' end;
  ver := fila.actualizado;
  if c is distinct from antes then
    update public.documentos set cuerpo = fila.cuerpo || jsonb_build_object('cat', c)
     where cuenta_id = p_cuenta and coleccion = 'config' and doc_id = 'catalogo' returning actualizado into ver;
  end if;
  return jsonb_build_object('version', ver, 'parte', public.nuvoor120_catalogo_parte(c), 'fuera', fuera);
end $$;

-- ---------- 6. Lo que cada puesto cambia dentro de un pedido ----------
create or replace function public.nuvoor120_sin_arte(q jsonb)
returns jsonb language sql immutable set search_path = public as $$
  select (q - 'apps' - '_apps' - 'op')
    || case when jsonb_typeof(q->'items') = 'array' then jsonb_build_object('items',
         (select coalesce(jsonb_agg(case when jsonb_typeof(i) = 'object' then i - 'apps' - '_apps' else i end order by n), '[]')
            from jsonb_array_elements(q->'items') with ordinality t(i, n))) else '{}'::jsonb end
$$;
create or replace function public.produccion_solo_estatus()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare rol text; o jsonb; n jsonb; op0 jsonb; op1 jsonb; est text;
begin
  if new.cuenta_id is distinct from old.cuenta_id then
    raise exception 'NO_CAMBIAR_CUENTA_DOCUMENTO';
  end if;
  rol := public.rol_en(old.cuenta_id);

  if new.coleccion = 'cotizaciones' then
    o := old.cuerpo->'cot'; n := new.cuerpo->'cot';
    if rol = 'diseno' then
      -- Los archivos (también en un pedido de varios artículos), el pliego y la liberación.
      if public.nuvoor120_sin_arte(n) is distinct from public.nuvoor120_sin_arte(o)
         or (n->'op') - 'bitacora' - 'archivosCambiados' - 'diseno' - 'pliego'
            is distinct from (o->'op') - 'bitacora' - 'archivosCambiados' - 'diseno' - 'pliego' then
        raise exception 'DISENO_SOLO_ARCHIVOS';
      end if;
    end if;

    if rol = 'produccion' then
      if n - 'op' - 'checklist' is distinct from o - 'op' - 'checklist' then
        raise exception 'PRODUCCION_SOLO_ESTATUS';
      end if;
      if (n->'op') - 'estatus' - 'historial' - 'bitacora'
         is distinct from (o->'op') - 'estatus' - 'historial' - 'bitacora' then
        raise exception 'PRODUCCION_SOLO_ESTATUS';
      end if;
    end if;

    if rol = 'ventas' then
      op0 := case when public.nuvoor120_obj(o->'op') then o->'op' end;
      op1 := case when public.nuvoor120_obj(n->'op') then n->'op' end;
      if op0 is null and op1 is not null then
        -- Confirmar: la orden nace pendiente.
        if coalesce(op1->>'estatus', 'Pendiente') <> 'Pendiente' or public.nuvoor120_obj(op1->'admin')
           or n->'checklist' is distinct from o->'checklist' then
          raise exception 'VENTAS_NO_TOCA_PRODUCCION';
        end if;
      elsif op0 is not null and op1 is null then
        -- Cancelar: sólo si el taller no ha empezado.
        est := coalesce(op0->>'estatus', 'Pendiente');
        if est not in ('Pendiente','Detenida')
           or exists (select 1 from jsonb_array_elements(public.nuvoor120_lista(op0->'historial')) h where coalesce(h->>'estatus', 'Pendiente') not in ('Pendiente','Detenida'))
           or exists (select 1 from jsonb_each(case when public.nuvoor120_obj(o->'checklist') then o->'checklist' else '{}'::jsonb end) k where k.key ~ '^[0-9]+$' and k.key::int >= 2 and k.value = 'true'::jsonb) then
          raise exception 'VENTAS_PEDIDO_EMPEZADO';
        end if;
      else
        if n->'checklist' is distinct from o->'checklist' or op1->'admin' is distinct from op0->'admin'
           or not public.nuvoor120_solo_agrega(op0->'bitacora', op1->'bitacora', 60) then
          raise exception 'VENTAS_NO_TOCA_PRODUCCION';
        end if;
        -- Entregar: de «Lista para entregar» a «Entregada», con quién recibió.
        if op1->>'estatus' is distinct from op0->>'estatus'
           and not (op0->>'estatus' = 'Lista para entregar' and op1->>'estatus' = 'Entregada' and coalesce(n->'entregaReal'->>'recibe', '') <> '') then
          raise exception 'VENTAS_NO_TOCA_PRODUCCION';
        end if;
      end if;
    end if;
  end if;
  return new;
end $$;

-- ---------- 7. Quién puede llamar a qué ----------
revoke all on function public.nuvoor120_n(jsonb), public.nuvoor120_lista(jsonb), public.nuvoor120_obj(jsonb), public.nuvoor120_solo_agrega(jsonb, jsonb, int),
  public.nuvoor120_hoy(), public.nuvoor120_dia_visible(), public.nuvoor120_puesto(uuid, text[]), public.nuvoor_imprenta_vendedor_ve(uuid), public.nuvoor120_sin_costos(jsonb), public.nuvoor120_saldo(jsonb),
  public.nuvoor120_ve_venta(jsonb, text), public.nuvoor120_texto(text), public.nuvoor120_solo(jsonb, text[]), public.nuvoor120_catalogo_parte(jsonb), public.nuvoor120_sin_arte(jsonb),
  public.nuvoor_imprenta_acceso(uuid), public.nuvoor_imprenta_ventas(uuid, text), public.nuvoor_imprenta_venta_guarda(uuid, text, jsonb, boolean),
  public.nuvoor_imprenta_folio_factura(uuid), public.nuvoor_imprenta_caja(uuid, text), public.nuvoor_imprenta_caja_agrega(uuid, text, jsonb), public.nuvoor_imprenta_catalogo_guarda(uuid, timestamptz, jsonb)
  from public, anon, authenticated;
grant execute on function public.nuvoor_imprenta_acceso(uuid), public.nuvoor_imprenta_ventas(uuid, text), public.nuvoor_imprenta_venta_guarda(uuid, text, jsonb, boolean),
  public.nuvoor_imprenta_folio_factura(uuid), public.nuvoor_imprenta_caja(uuid, text), public.nuvoor_imprenta_caja_agrega(uuid, text, jsonb), public.nuvoor_imprenta_catalogo_guarda(uuid, timestamptz, jsonb)
  to authenticated;

-- La pantalla del Lab pregunta si esta migración ya está puesta.
create or replace function public.nuvoor_permisos_puesto_disponible()
returns boolean language sql immutable as $$ select true $$;
revoke all on function public.nuvoor_permisos_puesto_disponible() from public, anon;
grant execute on function public.nuvoor_permisos_puesto_disponible() to authenticated;

notify pgrst, 'reload schema';
commit;

-- ---------- Comprobación (léela en el editor SQL) ----------
select '120 · Cada puesto guarda lo suyo' as migracion,
       public.nuvoor_permisos_puesto_disponible() as puesta;
