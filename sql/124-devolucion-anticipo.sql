-- ============================================================
--  124 · REGRESAR EL ANTICIPO DE UN PEDIDO CANCELADO (Imprenta)
--  29 dic 2026. Correr después de 100, 120 y 123. Es seguro repetirlo.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  Qué hace:
--   · Al cancelar un pedido, o después, se registra que se le regresó al
--     cliente todo o una parte de lo que pagó. Sirve también para los
--     pedidos que ya estaban cancelados.
--   · Lo autoriza el PIN del dueño, un administrador o el gerente, igual
--     que cancelar. Lo revisa la base, no la pantalla.
--   · No se puede regresar más de lo que pagó ni dos veces lo mismo, aunque
--     lo hagan dos aparatos a la vez o se vaya el internet a medio camino.
--   · Sólo lo que se regresa en efectivo sale del cajón. Transferencia,
--     tarjeta y depósito se anotan en el día, sin tocar el efectivo.
--   · Si la caja de hoy ya se cerró, no se registra nada hasta abrirla.
--   · Si se cancela y se regresa dinero en un solo paso, se guardan las dos
--     cosas o ninguna.
--
--  Qué NO cambia: no toca nada de lo ya guardado y no mueve dinero de
--  verdad: anota lo que el negocio regresó. No cancela facturas.
-- ============================================================

begin;

do $$ begin
  if to_regprocedure('public.nuvoor_imprenta_cancela_pedido(uuid,text,text,text,text,text,text,boolean)') is null then
    raise exception 'Corre primero el SQL 123 (cancelar un pedido con autorización).';
  end if;
end $$;

-- ---------- 1. ¿De quién es el PIN? ----------
-- Las mismas reglas que al cancelar. Regresa {ok, id, nombre} o el motivo.
create or replace function public.nuvoor124_pin(p_cuenta uuid, p_rol text, p_aparato text, p_pin text, p_quien text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v text[]; v_esp integer; v_nom text;
begin
  if coalesce(p_aparato, '') !~ '^[a-zA-Z0-9_-]{1,120}$' then raise exception 'Dispositivo inválido.' using errcode = '22023'; end if;
  if coalesce(btrim(p_pin), '') = '' then
    if p_rol = 'admin' and not public.nuvoor123_hay_pin(p_cuenta) then
      select nombre into v_nom from public.perfiles where id = auth.uid();
      return jsonb_build_object('ok', true, 'id', auth.uid(), 'nombre', left(coalesce(nullif(btrim(v_nom), ''), 'Administración'), 120));
    end if;
    return jsonb_build_object('ok', false, 'codigo', 'falta_pin', 'error', 'Falta el PIN del dueño, un administrador o el gerente.');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('personal39:' || p_cuenta::text, 0));
  v_esp := public.nuvoor_pin_espera(p_cuenta, p_aparato);
  if v_esp > 0 then return jsonb_build_object('ok', false, 'codigo', 'espera', 'espera', v_esp, 'error', 'Demasiados intentos. Espera ' || v_esp || ' segundos.'); end if;
  v := case when length(btrim(p_pin)) between 1 and 64 then public.nuvoor_pin_busca(p_cuenta, btrim(p_pin)) else '{}'::text[] end;
  if cardinality(v) = 0 then
    v_esp := public.nuvoor_pin_falla(p_cuenta, p_aparato);
    return jsonb_build_object('ok', false, 'codigo', case when v_esp > 0 then 'espera' else 'pin' end, 'espera', v_esp, 'error', 'Ese PIN no es correcto.');
  end if;
  v := array(select x from unnest(v) x where public.nuvoor123_autoriza(p_cuenta, x) and (p_quien is null or x = p_quien));
  if cardinality(v) = 0 then
    return jsonb_build_object('ok', false, 'codigo', 'puesto', 'error', 'Esa persona no puede autorizarlo. Pide el PIN del dueño, un administrador o el gerente.');
  end if;
  if cardinality(v) > 1 then
    return jsonb_build_object('ok', false, 'codigo', 'quien', 'quienes', (select jsonb_agg(jsonb_build_object('persona', a.persona, 'nombre', a.nombre) order by a.nombre) from public.nuvoor_pin_activos(p_cuenta) a where a.persona = any(v)));
  end if;
  update public.nuvoor_pin_intentos set seguidos = 0 where cuenta_id = p_cuenta and lugar = 'a:' || p_aparato;
  select nombre into v_nom from public.nuvoor_pin_activos(p_cuenta) where persona = v[1] limit 1;
  return jsonb_build_object('ok', true, 'id', v[1], 'nombre', left(coalesce(nullif(btrim(v_nom), ''), 'Administración'), 120));
end $$;

-- ---------- 2. Cuánto pagó con cada forma y cuánto falta por regresar ----------
create or replace function public.nuvoor124_pagos(s jsonb)
returns table (de text, pagado numeric, queda numeric) language sql stable set search_path = public as $$
  with d as (select coalesce(x->>'de', x->>'forma', '') de, round(public.nuvoor120_n(x->'monto'), 2) m from jsonb_array_elements(public.nuvoor120_lista(s->'devoluciones')) x),
  a as (select coalesce(nullif(x->>'pago', ''), s->>'pago', '') de, round(public.nuvoor120_n(x->'monto'), 2) m from jsonb_array_elements(public.nuvoor120_lista(s->'abonos')) x),
  ini as (select coalesce(s->>'pago', '') de, round(public.nuvoor120_n(s->'recibido'), 2) + coalesce((select sum(m) from d), 0) - coalesce((select sum(m) from a), 0) m),
  p as (select z.de, sum(z.m) m from (select * from a union all select * from ini where ini.m > 0.004) z group by z.de)
  select p.de, p.m, p.m - coalesce((select sum(d.m) from d where d.de = p.de), 0) from p where p.m > 0.004
$$;

-- ---------- 3. Registrar la devolución ----------
-- p_partes: [{de: cómo lo pagó, forma: cómo se le regresa, monto}]
create or replace function public.nuvoor124_aplica(p_cuenta uuid, p_folio text, p_id text, p_partes jsonb, p_visto numeric, p_fecha text, p_hora text, p_por text, p_aut text, p_aut_id text, p_rol text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  fc public.documentos%rowtype; ven public.documentos%rowtype; cj public.documentos%rowtype; c jsonb; o jsonb; s jsonb; k jsonb; t jsonb; x jsonb; hoy date := public.nuvoor120_hoy(); f date; h text;
  m numeric; tot numeric := 0; efe numeric := 0; rec numeric; saldo numeric; n int := 0; filas jsonb := '[]'; movs jsonb := '[]'; cobs jsonb := '[]'; antes boolean := false; cli text; fila jsonb; idm text;
begin
  if coalesce(p_id, '') !~ '^[a-zA-Z0-9_-]{6,80}$' then raise exception 'Devolución inválida.' using errcode = '22023'; end if;
  begin f := coalesce(nullif(p_fecha, ''), hoy::text)::date; exception when others then f := null; end;
  if f is null or abs(f - hoy) > 1 then raise exception 'La fecha de la devolución no es válida.' using errcode = '22023'; end if;
  h := case when p_hora ~ '^([01]\d|2[0-3]):[0-5]\d$' then p_hora else to_char(now() at time zone 'America/Mexico_City', 'HH24:MI') end;

  -- El mismo orden de candados que al cobrar: venta, pedido y caja.
  select * into fc from public.documentos where cuenta_id = p_cuenta and coleccion = 'cotizaciones' and doc_id = p_folio for update;
  c := fc.cuerpo->'cot';
  if c->>'estado' is distinct from 'cancelada' then return jsonb_build_object('ok', false, 'codigo', 'cambio', 'error', 'Sólo se regresa dinero de un pedido cancelado.', 'cot', c); end if;
  select * into ven from public.documentos where cuenta_id = p_cuenta and coleccion = 'ventas' and doc_id = p_folio for update;
  s := ven.cuerpo->'venta';
  if not public.nuvoor120_obj(s) then return jsonb_build_object('ok', false, 'codigo', 'nada', 'error', 'Este pedido no dejó dinero registrado.'); end if;
  -- El mismo registro ya había llegado y se perdió la respuesta: no se repite.
  if exists (select 1 from jsonb_array_elements(public.nuvoor120_lista(s->'devoluciones')) y where y->>'reg' = p_id) then
    return jsonb_build_object('ok', true, 'ya', true, 'cot', c, 'venta', s);
  end if;
  rec := round(public.nuvoor120_n(s->'recibido'), 2);
  if rec <= 0.004 then return jsonb_build_object('ok', false, 'codigo', 'nada', 'error', case when jsonb_array_length(public.nuvoor120_lista(s->'devoluciones')) > 0 then 'Ya se le regresó todo lo que había pagado.' else 'Este pedido no dejó dinero registrado.' end, 'cambio', true, 'cot', c, 'venta', s); end if;
  if p_visto is null or abs(p_visto - rec) > 0.004 then
    return jsonb_build_object('ok', false, 'codigo', 'cambio', 'error', 'El dinero de este pedido cambió en otro aparato. Revísalo otra vez.', 'cambio', true, 'cot', c, 'venta', s);
  end if;

  -- Cada parte cabe en lo que pagó con esa forma
  if jsonb_typeof(p_partes) is distinct from 'array' or jsonb_array_length(p_partes) not between 1 and 12 then raise exception 'Devolución inválida.' using errcode = '22023'; end if;
  cli := left(coalesce(nullif(btrim(s->>'cliente'), ''), nullif(btrim(c->>'cliente'), ''), 'cliente'), 100);
  for x in select value from jsonb_array_elements(p_partes) loop
    m := round(public.nuvoor120_n(x->'monto'), 2);
    if m <= 0 then return jsonb_build_object('ok', false, 'codigo', 'monto', 'error', 'Escribe cuánto se le regresa.'); end if;
    if coalesce(x->>'forma', '') not in ('Efectivo', 'Transferencia', 'Tarjeta', 'Depósito') then return jsonb_build_object('ok', false, 'codigo', 'forma', 'error', 'Escoge cómo se le regresa.'); end if;
    n := n + 1; tot := tot + m; if x->>'forma' = 'Efectivo' then efe := efe + m; end if;
    filas := filas || jsonb_build_array(jsonb_build_object('id', p_id || '-' || n, 'reg', p_id, 'fecha', f::text, 'hora', h, 'monto', m, 'forma', x->>'forma', 'de', coalesce(x->>'de', ''),
      'por', p_por, 'autorizo', p_aut, 'autorizoId', p_aut_id, 'uid', auth.uid()));
  end loop;
  if tot > rec + 0.004 or exists (select 1 from (select q->>'de' de, sum(public.nuvoor120_n(q->'monto')) m from jsonb_array_elements(filas) q group by 1) z
       left join public.nuvoor124_pagos(s) p on p.de = z.de where z.m > coalesce(p.queda, 0) + 0.004) then
    return jsonb_build_object('ok', false, 'codigo', 'monto', 'error', 'Es más de lo que había pagado.');
  end if;

  -- La caja del día
  perform pg_advisory_xact_lock(hashtextextended(p_cuenta::text || ':caja', 120));
  select * into cj from public.documentos where cuenta_id = p_cuenta and coleccion = 'caja' and doc_id = f::text for update;
  k := case when public.nuvoor120_obj(cj.cuerpo->'caja') then cj.cuerpo->'caja' else jsonb_build_object('fecha', f::text, 'abierta', false, 'fondo', 0, 'hora', '', 'cierre', null) end;
  if public.nuvoor120_obj(k->'cierre') then
    return jsonb_build_object('ok', false, 'codigo', 'caja_cerrada', 'error', 'La caja de hoy ya está cerrada. Ábrela otra vez, o registra la devolución mañana.');
  end if;
  select value into t from jsonb_array_elements(public.nuvoor120_lista(k->'turnos')) where not public.nuvoor120_obj(value->'cierre') limit 1;
  antes := k->'abierta' is distinct from 'true'::jsonb;
  if efe > 0 and not antes then
    -- Con turnos cuenta el turno abierto (y lo que entró sin turno); sin turnos, el día.
    saldo := case when t is not null then public.nuvoor120_n(t->'fondo') when jsonb_array_length(public.nuvoor120_lista(k->'turnos')) > 0 then null else public.nuvoor120_n(k->'fondo') end
      + coalesce((select sum(case when y->>'tipo' in ('salida', 'retiro') then -1 else 1 end * public.nuvoor120_n(y->'monto')) from jsonb_array_elements(public.nuvoor120_lista(k->'movs')) y where t is null or coalesce(y->>'turnoId', t->>'id') = t->>'id'), 0);
    if saldo is not null and efe > saldo + 0.004 then
      return jsonb_build_object('ok', false, 'codigo', 'sin_efectivo', 'error', case when p_rol = 'admin' and t is null then 'En la caja sólo debe haber $' || btrim(to_char(greatest(saldo, 0), 'FM999,999,990.00')) || '. Regresa el resto por transferencia o anota la entrada de efectivo.'
        else 'No alcanza el efectivo de la caja. Regrésalo por transferencia o pide que metan efectivo.' end);
    end if;
  end if;
  for fila in select value from jsonb_array_elements(filas) loop
    idm := 'dev-' || (fila->>'id');
    cobs := cobs || jsonb_build_array(jsonb_build_object('id', idm, 'folio', p_folio, 'fecha', f::text, 'total', -public.nuvoor120_n(fila->'monto'), 'method', fila->'forma', 'shiftId', coalesce(t->>'id', ''), 'aperturaRevision', public.nuvoor120_n(k->'aperturaRevision'), 'dev', true));
    if fila->>'forma' = 'Efectivo' then
      movs := movs || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('id', idm, 'hora', h, 'tipo', 'salida', 'concepto', 'Devolución a ' || cli, 'folio', p_folio, 'monto', fila->'monto', 'dev', true,
        'turnoId', t->'id', 'quien', t->'cajero'->'nombre', 'antesDeAbrir', case when antes then true end)));
    end if;
  end loop;
  k := k || jsonb_build_object('cobros', public.nuvoor120_lista(k->'cobros') || cobs, 'movs', public.nuvoor120_lista(k->'movs') || movs);

  perform set_config('nuvoor123.cancela', '1', true);
  perform set_config('nuvoor124.devuelve', '1', true);
  if cj.doc_id is null then
    insert into public.documentos (cuenta_id, coleccion, doc_id, cuerpo, fecha) values (p_cuenta, 'caja', f::text, jsonb_build_object('caja', k, 'fecha', f::text), f::text);
  else
    update public.documentos set cuerpo = cj.cuerpo || jsonb_build_object('caja', k) where cuenta_id = p_cuenta and coleccion = 'caja' and doc_id = f::text;
  end if;

  -- La venta: lo recibido, lo vendido y lo que dejó bajan juntos
  rec := round(rec - tot, 2); if rec < 0 then rec := 0; end if;
  s := s || jsonb_build_object('devoluciones', public.nuvoor120_lista(s->'devoluciones') || filas, 'recibido', rec, 'total', rec, 'estado', 'pagado', 'utilidad', round(rec - public.nuvoor120_n(s->'costo'), 2));
  if rec <= 0.004 and s->'factura'->>'estado' is distinct from 'facturada' and public.nuvoor120_obj(s->'factura') then s := s || jsonb_build_object('factura', (s->'factura') || '{"requiere":false}'::jsonb); end if;
  update public.documentos set cuerpo = ven.cuerpo || jsonb_build_object('venta', s, 'total', rec), total = rec where cuenta_id = p_cuenta and coleccion = 'ventas' and doc_id = p_folio;

  -- El pedido: sus papeles dicen cuánto se regresó. La bitácora no lleva la cantidad: también la lee el taller.
  o := c->'op';
  o := o || jsonb_build_object('bitacora', public.nuvoor120_lista(o->'bitacora') || jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'texto', 'Se registró una devolución al cliente. La autorizó ' || p_aut || '.', 'autor', p_por, 'rol', p_rol, 'fecha', f::text, 'hora', h)));
  c := c || jsonb_build_object('op', o, 'cancelado', (c->'cancelado') || jsonb_build_object('devoluciones', public.nuvoor120_lista(c->'cancelado'->'devoluciones') || (select jsonb_agg(jsonb_build_object('fecha', q->'fecha', 'hora', q->'hora', 'monto', q->'monto', 'forma', q->'forma')) from jsonb_array_elements(filas) q), 'quedo', rec));
  update public.documentos set cuerpo = fc.cuerpo || jsonb_build_object('cot', c) where cuenta_id = p_cuenta and coleccion = 'cotizaciones' and doc_id = p_folio;
  perform set_config('nuvoor123.cancela', '', true);
  perform set_config('nuvoor124.devuelve', '', true);
  return jsonb_build_object('ok', true, 'cot', c, 'venta', s, 'monto', tot, 'efectivo', efe, 'antes', antes and efe > 0, 'fecha', f::text,
    'caja', (select cuerpo->'caja' from public.documentos where cuenta_id = p_cuenta and coleccion = 'caja' and doc_id = f::text));
end $$;

-- Lo que cada puesto puede ver de la respuesta: un vendedor no ve costos ni la caja.
create or replace function public.nuvoor124_ve(p_cuenta uuid, p_rol text, r jsonb)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when p_rol = 'admin' then r else (r - 'caja')
    || case when public.nuvoor120_obj(r->'venta') then jsonb_build_object('venta', public.nuvoor120_ve_venta(r->'venta', public.nuvoor_imprenta_vendedor_ve(p_cuenta))) else '{}'::jsonb end end
$$;

-- ---------- 4. Lo que llama la app ----------
create or replace function public.nuvoor_imprenta_devuelve(p_cuenta uuid, p_folio text, p_id text, p_partes jsonb, p_visto numeric, p_aparato text, p_pin text default null, p_quien text default null, p_por text default null, p_fecha text default null, p_hora text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_rol text; a jsonb; v_por text;
begin
  v_rol := public.nuvoor120_puesto(p_cuenta, array['admin','ventas']);
  perform public.nuvoor_pin_vigente(p_cuenta);
  a := public.nuvoor124_pin(p_cuenta, v_rol, p_aparato, p_pin, p_quien);
  if a->'ok' is distinct from 'true'::jsonb then return a; end if;
  v_por := left(coalesce(nullif(btrim(p_por), ''), (select nombre from public.perfiles where id = auth.uid()), a->>'nombre'), 120);
  return public.nuvoor124_ve(p_cuenta, v_rol, public.nuvoor124_aplica(p_cuenta, p_folio, p_id, p_partes, p_visto, p_fecha, p_hora, v_por, a->>'nombre', a->>'id', v_rol));
end $$;

-- Cancelar y regresar en un solo paso: si algo no pasa, no se guarda nada.
create or replace function public.nuvoor_imprenta_cancela_devuelve(p_cuenta uuid, p_folio text, p_motivo text, p_id text, p_partes jsonb, p_visto numeric, p_aparato text, p_pin text default null, p_quien text default null, p_por text default null, p_usado boolean default null, p_fecha text default null, p_hora text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_rol text; r jsonb; d jsonb; k jsonb; y jsonb; t text;
begin
  v_rol := public.nuvoor120_puesto(p_cuenta, array['admin','ventas']);
  -- Ya había pasado y se perdió la respuesta
  select cuerpo->'cot' into y from public.documentos where cuenta_id = p_cuenta and coleccion = 'cotizaciones' and doc_id = p_folio;
  if y->>'estado' = 'cancelada' and exists (select 1 from public.documentos v, jsonb_array_elements(public.nuvoor120_lista(v.cuerpo->'venta'->'devoluciones')) q
       where v.cuenta_id = p_cuenta and v.coleccion = 'ventas' and v.doc_id = p_folio and q->>'reg' = p_id) then
    return public.nuvoor124_ve(p_cuenta, v_rol, jsonb_build_object('ok', true, 'ya', true, 'cot', y, 'usado', y->'cancelado'->'usado', 'empezado', y->'cancelado'->'empezado',
      'venta', (select cuerpo->'venta' from public.documentos where cuenta_id = p_cuenta and coleccion = 'ventas' and doc_id = p_folio)));
  end if;
  begin
    r := public.nuvoor_imprenta_cancela_pedido(p_cuenta, p_folio, p_motivo, p_aparato, p_pin, p_quien, p_por, p_usado);
    if r->'ok' is distinct from 'true'::jsonb then return r; end if;
    k := r->'cot'->'cancelado';
    d := public.nuvoor124_aplica(p_cuenta, p_folio, p_id, p_partes, p_visto, p_fecha, p_hora, k->>'por', k->>'autorizo', k->>'autorizoId', v_rol);
    if d->'ok' is distinct from 'true'::jsonb then raise exception using errcode = 'NV124', message = 'devolucion', detail = (d - 'cot' - 'venta')::text; end if;
  exception when sqlstate 'NV124' then
    get stacked diagnostics t = pg_exception_detail; return t::jsonb;
  end;
  return public.nuvoor124_ve(p_cuenta, v_rol, d || jsonb_build_object('empezado', r->'empezado', 'usado', r->'usado', 'autorizo', r->'autorizo'));
end $$;

-- ---------- 5. Lo que ya nadie puede hacer por fuera ----------
create or replace function public.nuvoor124_cuida()
returns trigger language plpgsql security definer set search_path = public as $$
declare a jsonb; b jsonb; suma numeric; dv jsonb;
begin
  if auth.uid() is null or current_setting('nuvoor124.devuelve', true) = '1' then return new; end if;
  if old.coleccion = 'caja' then
    -- La salida de una devolución no se quita de la caja: el dinero ya se entregó.
    select coalesce(jsonb_agg(m->>'id'), '[]') into dv from jsonb_array_elements(public.nuvoor120_lista(old.cuerpo->'caja'->'movs')) m where m->'dev' = 'true'::jsonb;
    if jsonb_array_length(dv) > 0 and jsonb_typeof(new.cuerpo->'caja'->'movsBorrados') = 'array' then
      new.cuerpo := jsonb_set(new.cuerpo, '{caja,movsBorrados}', (select coalesce(jsonb_agg(z), '[]') from jsonb_array_elements(new.cuerpo->'caja'->'movsBorrados') z where not dv @> jsonb_build_array(z)));
    end if;
    return new;
  end if;
  a := old.cuerpo->'venta'; b := new.cuerpo->'venta';
  if coalesce(b->'devoluciones', '[]') is distinct from coalesce(a->'devoluciones', '[]') then raise exception 'PEDIDO_CANCELADO'; end if;
  if jsonb_array_length(public.nuvoor120_lista(a->'devoluciones')) > 0 then
    -- Un pago que apenas sube se suma a lo que quedó, no a lo que había antes de devolver.
    select coalesce(sum(public.nuvoor120_n(x->'monto')), 0) into suma from jsonb_array_elements(public.nuvoor120_lista(b->'abonos')) x
     where not exists (select 1 from jsonb_array_elements(public.nuvoor120_lista(a->'abonos')) y where y = x);
    if abs(public.nuvoor120_n(b->'recibido') - public.nuvoor120_n(a->'recibido') - suma) > 0.004 then raise exception 'PEDIDO_CANCELADO'; end if;
  end if;
  return new;
end $$;
drop trigger if exists nuvoor124_cuida on public.documentos;
create trigger nuvoor124_cuida before update on public.documentos
  for each row when (old.coleccion in ('ventas', 'caja')) execute function public.nuvoor124_cuida();

-- ---------- 6. Quién puede llamar a qué ----------
revoke all on function public.nuvoor124_pin(uuid, text, text, text, text), public.nuvoor124_pagos(jsonb), public.nuvoor124_cuida(), public.nuvoor124_ve(uuid, text, jsonb),
  public.nuvoor124_aplica(uuid, text, text, jsonb, numeric, text, text, text, text, text, text),
  public.nuvoor_imprenta_devuelve(uuid, text, text, jsonb, numeric, text, text, text, text, text, text),
  public.nuvoor_imprenta_cancela_devuelve(uuid, text, text, text, jsonb, numeric, text, text, text, text, boolean, text, text) from public, anon, authenticated;
grant execute on function public.nuvoor_imprenta_devuelve(uuid, text, text, jsonb, numeric, text, text, text, text, text, text),
  public.nuvoor_imprenta_cancela_devuelve(uuid, text, text, text, jsonb, numeric, text, text, text, text, boolean, text, text) to authenticated;

-- La app y la pantalla del Lab preguntan si esta migración ya está puesta.
create or replace function public.nuvoor_devolucion_disponible()
returns boolean language sql immutable as $$ select true $$;
revoke all on function public.nuvoor_devolucion_disponible() from public, anon;
grant execute on function public.nuvoor_devolucion_disponible() to authenticated;

notify pgrst, 'reload schema';
commit;

-- ---------- Comprobación (léela en el editor SQL) ----------
select '124 · Regresar el anticipo de un pedido cancelado' as migracion,
       public.nuvoor_devolucion_disponible() as puesta;
