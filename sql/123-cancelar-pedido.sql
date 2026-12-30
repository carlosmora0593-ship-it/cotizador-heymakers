-- ============================================================
--  123 · CANCELAR UN PEDIDO CON AUTORIZACIÓN (Imprenta)
--  29 dic 2026. Correr después de 100 y 120. Es seguro repetirlo.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  Qué hace:
--   · Un pedido confirmado se cancela sólo con el PIN de alguien que pueda
--     autorizarlo: el dueño, un administrador o quien tenga marcado
--     «Gerente» en Personal. Lo revisa la base, no la pantalla.
--   · El folio del pedido no se borra, no se reemplaza y no se salta: el
--     pedido se queda guardado como cancelado, con el motivo, quién lo
--     canceló, quién lo autorizó, el día y la hora.
--   · Lo que el cliente ya había pagado se queda registrado tal cual. Lo que
--     faltaba por pagar deja de contarse como deuda.
--   · Un pedido cancelado ya no se puede cambiar, reabrir ni borrar.
--   · Un pedido confirmado tampoco se puede borrar ni regresar a cotización:
--     eso perdería su folio.
--
--  Qué NO cambia: no toca nada de lo ya guardado, ni precios, ni ventas, ni
--  facturas. Una factura timbrada se cancela aparte, ante el SAT.
--  Sin este SQL la app sí cancela pedidos, pero sólo desde el aparato del
--  negocio (la sesión del dueño), pidiendo el mismo PIN.
-- ============================================================

begin;

-- ---------- 1. ¿Esta persona puede autorizar? ----------
create or replace function public.nuvoor123_autoriza(p_cuenta uuid, p_persona text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.nuvoor_pin_activos(p_cuenta) a where a.persona = p_persona and a.rol = 'gerente')
      or exists (select 1 from public.documentos d, jsonb_array_elements(public.nuvoor120_lista(d.cuerpo->'equipo')) e
                  where d.cuenta_id = p_cuenta and d.coleccion = 'config' and d.doc_id = 'equipo'
                    and e->>'id' = p_persona and e->'gerente' = 'true'::jsonb and e->>'activo' is distinct from 'false')
$$;
-- ¿Hay alguien con PIN que pueda autorizar?
create or replace function public.nuvoor123_hay_pin(p_cuenta uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.nuvoor_pines p join public.nuvoor_pin_activos(p_cuenta) a on a.persona = p.persona
                  where p.cuenta_id = p_cuenta and public.nuvoor123_autoriza(p_cuenta, p.persona))
$$;

-- ---------- 2. Cancelar ----------
create or replace function public.nuvoor_imprenta_cancela_pedido(p_cuenta uuid, p_folio text, p_motivo text, p_aparato text, p_pin text default null, p_quien text default null, p_por text default null, p_usado boolean default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_rol text; v_motivo text := btrim(regexp_replace(coalesce(p_motivo, ''), '\s+', ' ', 'g')); v text[]; v_esp integer; v_aut text; v_aut_nom text; v_por text;
  fila public.documentos%rowtype; ven public.documentos%rowtype; c jsonb; o jsonb; s jsonb; empezo boolean; usado boolean; ahora timestamp := now() at time zone 'America/Mexico_City'; f text; h text; canc jsonb; rec numeric;
begin
  v_rol := public.nuvoor120_puesto(p_cuenta, array['admin','ventas']);
  perform public.nuvoor_pin_vigente(p_cuenta);
  if length(v_motivo) < 4 then return jsonb_build_object('ok', false, 'codigo', 'motivo', 'error', 'Escribe por qué se cancela.'); end if;
  v_motivo := left(v_motivo, 300);
  if coalesce(p_aparato, '') !~ '^[a-zA-Z0-9_-]{1,120}$' then raise exception 'Dispositivo inválido.' using errcode = '22023'; end if;

  -- Quién autoriza
  if coalesce(btrim(p_pin), '') <> '' then
    perform pg_advisory_xact_lock(hashtextextended('personal39:' || p_cuenta::text, 0));
    v_esp := public.nuvoor_pin_espera(p_cuenta, p_aparato);
    if v_esp > 0 then return jsonb_build_object('ok', false, 'codigo', 'espera', 'espera', v_esp, 'error', 'Demasiados intentos. Espera ' || v_esp || ' segundos.'); end if;
    v := case when length(btrim(p_pin)) between 1 and 64 then public.nuvoor_pin_busca(p_cuenta, btrim(p_pin)) else '{}'::text[] end;
    if cardinality(v) = 0 then
      v_esp := public.nuvoor_pin_falla(p_cuenta, p_aparato);
      return jsonb_build_object('ok', false, 'codigo', case when v_esp > 0 then 'espera' else 'pin' end, 'espera', v_esp, 'error', 'Ese PIN no es correcto.');
    end if;
    -- Un PIN repetido: sólo cuentan las personas que pueden autorizar.
    v := array(select x from unnest(v) x where public.nuvoor123_autoriza(p_cuenta, x) and (p_quien is null or x = p_quien));
    if cardinality(v) = 0 then
      return jsonb_build_object('ok', false, 'codigo', 'puesto', 'error', 'Esa persona no puede autorizarlo. Pide el PIN del dueño, un administrador o el gerente.');
    end if;
    if cardinality(v) > 1 then
      return jsonb_build_object('ok', false, 'codigo', 'quien', 'quienes', (select jsonb_agg(jsonb_build_object('persona', a.persona, 'nombre', a.nombre) order by a.nombre) from public.nuvoor_pin_activos(p_cuenta) a where a.persona = any(v)));
    end if;
    update public.nuvoor_pin_intentos set seguidos = 0 where cuenta_id = p_cuenta and lugar = 'a:' || p_aparato;
    v_aut := v[1];
    select nombre into v_aut_nom from public.nuvoor_pin_activos(p_cuenta) where persona = v_aut limit 1;
  elsif v_rol = 'admin' and not public.nuvoor123_hay_pin(p_cuenta) then
    -- Un negocio donde todavía nadie que pueda autorizar tiene PIN: basta la sesión de administración.
    v_aut := auth.uid()::text;
    select nombre into v_aut_nom from public.perfiles where id = auth.uid();
  else
    return jsonb_build_object('ok', false, 'codigo', 'falta_pin', 'error', 'Falta el PIN del dueño, un administrador o el gerente.');
  end if;
  v_aut_nom := left(coalesce(nullif(btrim(v_aut_nom), ''), 'Administración'), 120);
  v_por := left(coalesce(nullif(btrim(p_por), ''), (select nombre from public.perfiles where id = auth.uid()), v_aut_nom), 120);

  -- El pedido
  select * into fila from public.documentos where cuenta_id = p_cuenta and coleccion = 'cotizaciones' and doc_id = p_folio for update;
  c := fila.cuerpo->'cot'; o := c->'op';
  if c->>'estado' = 'cancelada' then return jsonb_build_object('ok', false, 'codigo', 'ya', 'error', 'Este pedido ya estaba cancelado.', 'cot', c); end if;
  if not public.nuvoor120_obj(o) or c->>'estado' is distinct from 'confirmada' then return jsonb_build_object('ok', false, 'codigo', 'cambio', 'error', 'Este pedido cambió en otro equipo.', 'cot', c); end if;
  if coalesce(o->>'estatus', '') = 'Entregada' then return jsonb_build_object('ok', false, 'codigo', 'entregada', 'error', 'Este pedido ya se entregó: ya no se puede cancelar.', 'cot', c); end if;
  empezo := coalesce(o->>'estatus', 'Pendiente') not in ('Pendiente','Detenida')
    or exists (select 1 from jsonb_array_elements(public.nuvoor120_lista(o->'historial')) x where coalesce(x->>'estatus', 'Pendiente') not in ('Pendiente','Detenida'))
    or exists (select 1 from jsonb_each(case when public.nuvoor120_obj(c->'checklist') then c->'checklist' else '{}'::jsonb end) k where k.key ~ '^[0-9]+$' and k.key::int >= 2 and k.value = 'true'::jsonb);
  usado := coalesce(p_usado, empezo);   -- si el material ya se gastó, su costo se queda en la venta
  f := to_char(ahora, 'YYYY-MM-DD'); h := to_char(ahora, 'HH24:MI');

  select * into ven from public.documentos where cuenta_id = p_cuenta and coleccion = 'ventas' and doc_id = p_folio for update;
  s := ven.cuerpo->'venta'; rec := case when public.nuvoor120_obj(s) then round(public.nuvoor120_n(s->'recibido'), 2) else 0 end;

  canc := jsonb_build_object('fecha', f, 'hora', h, 'motivo', v_motivo, 'por', v_por, 'autorizo', v_aut_nom, 'autorizoId', v_aut, 'etapa', coalesce(o->>'estatus', 'Pendiente'), 'empezado', empezo, 'usado', usado, 'dejo', rec, 'uid', auth.uid());
  o := o || jsonb_build_object(
    'historial', public.nuvoor120_lista(o->'historial') || jsonb_build_array(jsonb_build_object('estatus', 'Cancelado', 'fecha', f, 'hora', h, 'por', v_por)),
    'bitacora', public.nuvoor120_lista(o->'bitacora') || jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'texto', 'Se canceló el pedido: ' || rtrim(v_motivo, '. ') || '. Lo autorizó ' || v_aut_nom || '.', 'autor', v_por, 'rol', v_rol, 'fecha', f, 'hora', h)));
  c := c || jsonb_build_object('estado', 'cancelada', 'cancelado', canc, 'op', o);

  perform set_config('nuvoor123.cancela', '1', true);
  update public.documentos set cuerpo = fila.cuerpo || jsonb_build_object('cot', c) where cuenta_id = p_cuenta and coleccion = 'cotizaciones' and doc_id = p_folio;
  if public.nuvoor120_obj(s) then
    s := s || jsonb_build_object('total', rec, 'estado', 'pagado', 'costo', case when usado then public.nuvoor120_n(s->'costo') else 0 end,
           'utilidad', round(rec - case when usado then public.nuvoor120_n(s->'costo') else 0 end, 2),
           'cancelada', jsonb_build_object('fecha', f, 'hora', h, 'motivo', v_motivo, 'autorizo', v_aut_nom, 'totalAntes', round(public.nuvoor120_n(s->'total'), 2)));
    if s->'factura'->>'estado' is distinct from 'facturada' and rec <= 0 then s := s || jsonb_build_object('factura', '{"requiere":false}'::jsonb); end if;
    update public.documentos set cuerpo = ven.cuerpo || jsonb_build_object('venta', s, 'total', rec), total = rec where cuenta_id = p_cuenta and coleccion = 'ventas' and doc_id = p_folio;
  end if;
  perform set_config('nuvoor123.cancela', '', true);
  return jsonb_build_object('ok', true, 'cot', c, 'empezado', empezo, 'usado', usado, 'autorizo', v_aut_nom,
    'venta', case when not public.nuvoor120_obj(s) then null when v_rol = 'admin' then s else public.nuvoor120_ve_venta(s, public.nuvoor_imprenta_vendedor_ve(p_cuenta)) end);
end $$;

-- ---------- 3. Lo que ya nadie puede hacer por fuera ----------
create or replace function public.nuvoor123_num(v jsonb)
returns numeric language sql immutable set search_path = public as $$
  select case when jsonb_typeof(v) = 'number' then (v #>> '{}')::numeric else 0 end
$$;
create or replace function public.nuvoor123_cuida_pedido()
returns trigger language plpgsql security definer set search_path = public as $$
declare a jsonb; b jsonb;
begin
  -- Quien administra la base, y el borrado de un negocio completo, pasan.
  if auth.uid() is null or current_setting('nuvoor123.cancela', true) = '1' then return case when tg_op = 'DELETE' then old else new end; end if;

  if old.coleccion = 'ventas' then
    a := old.cuerpo->'venta';
    if not public.nuvoor120_obj(a->'cancelada') then return case when tg_op = 'DELETE' then old else new end; end if;
    if tg_op = 'DELETE' then
      if exists (select 1 from public.cuentas where id = old.cuenta_id) then raise exception 'PEDIDO_CANCELADO'; end if;
      return old;
    end if;
    b := new.cuerpo->'venta';
    if b->'cancelada' is distinct from a->'cancelada' then raise exception 'PEDIDO_CANCELADO'; end if;
    if b->'total' is distinct from a->'total' or b->'recibido' is distinct from a->'recibido' or b->'abonos' is distinct from a->'abonos' then
      -- Sólo se acepta un pago que se cobró sin internet y apenas sube: se suma, no se quita, y no vuelve a haber deuda.
      if jsonb_typeof(b->'abonos') is distinct from 'array' or jsonb_array_length(b->'abonos') <= jsonb_array_length(public.nuvoor120_lista(a->'abonos'))
         or not (b->'abonos' @> public.nuvoor120_lista(a->'abonos'))
         or public.nuvoor123_num(b->'recibido') < public.nuvoor123_num(a->'recibido') or public.nuvoor123_num(b->'total') <> public.nuvoor123_num(b->'recibido') then raise exception 'PEDIDO_CANCELADO'; end if;
    end if;
    return new;
  end if;

  a := old.cuerpo->'cot';
  if tg_op = 'DELETE' then
    if (a->>'estado' = 'cancelada' or (a->>'estado' = 'confirmada' and public.nuvoor120_obj(a->'op')))
       and exists (select 1 from public.cuentas where id = old.cuenta_id) then raise exception 'PEDIDO_NO_SE_BORRA'; end if;
    return old;
  end if;
  b := new.cuerpo->'cot';
  if a->>'estado' = 'cancelada' then
    -- Sólo se le pueden agregar notas y papeles.
    if b - 'op' is distinct from a - 'op' or (b->'op') - 'bitacora' - 'docs' is distinct from (a->'op') - 'bitacora' - 'docs' then raise exception 'PEDIDO_CANCELADO'; end if;
  elsif b->>'estado' = 'cancelada' then raise exception 'CANCELA_CON_AUTORIZACION';
  elsif a->>'estado' = 'confirmada' and public.nuvoor120_obj(a->'op')
        and (b->>'estado' is distinct from 'confirmada' or b->'op'->>'folio' is distinct from a->'op'->>'folio') then raise exception 'CANCELA_CON_AUTORIZACION';
  end if;
  return new;
end $$;
drop trigger if exists nuvoor123_cuida_pedido on public.documentos;
create trigger nuvoor123_cuida_pedido before update or delete on public.documentos
  for each row when (old.coleccion in ('cotizaciones', 'ventas')) execute function public.nuvoor123_cuida_pedido();

-- ---------- 4. Quién puede llamar a qué ----------
revoke all on function public.nuvoor123_autoriza(uuid, text), public.nuvoor123_hay_pin(uuid), public.nuvoor123_num(jsonb), public.nuvoor123_cuida_pedido(),
  public.nuvoor_imprenta_cancela_pedido(uuid, text, text, text, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.nuvoor_imprenta_cancela_pedido(uuid, text, text, text, text, text, text, boolean) to authenticated;

-- La pantalla del Lab pregunta si esta migración ya está puesta.
create or replace function public.nuvoor_cancelar_pedido_disponible()
returns boolean language sql immutable as $$ select true $$;
revoke all on function public.nuvoor_cancelar_pedido_disponible() from public, anon;
grant execute on function public.nuvoor_cancelar_pedido_disponible() to authenticated;

notify pgrst, 'reload schema';
commit;

-- ---------- Comprobación (léela en el editor SQL) ----------
select '123 · Cancelar un pedido con autorización' as migracion,
       public.nuvoor_cancelar_pedido_disponible() as puesta;
