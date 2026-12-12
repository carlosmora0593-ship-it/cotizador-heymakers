-- ============================================================
--  53 · Facturar a mano desde la ficha del negocio (Nuvoor Lab)
--  Después de 26, 27 y 51. Se puede correr más de una vez.
--  Antes se llamaba 52-lab-facturar-desde-ficha.sql; se renumeró
--  porque el 52 ya es la cancelación y refacturación de CFDI.
--  No toca nada del SQL 52 (fiscal_pos_*) ni la función
--  facturacion-suscripcion: sólo le deja trabajo en su cola.
--
--  Negocios y cuentas → abrir negocio → Plan y pagos → «Facturar».
--  · Lista los pagos del negocio con su estado fiscal.
--  · Arma la factura con el concepto de Productos y servicios, los
--    datos fiscales que captura el equipo y la forma de pago, y la
--    deja en la cola que ya atiende la función facturacion-suscripcion.
--  · Por ahora SÓLO MODO PRUEBA: pagos de prueba en pesos. El modo real
--    se prende en otro paso, con la llave Live y el OK de Carlos.
--  · Un pago de un mes que ya cerró no se factura aparte: va en la global.
--  · Sólo el dueño o quien tenga permiso de facturación. Todo a la bitácora.
-- ============================================================
begin;

alter table public.pagos_suscripcion add column if not exists origen text not null default 'stripe';
alter table public.pagos_suscripcion add column if not exists forma_pago text;
alter table public.pagos_suscripcion add column if not exists registro uuid references auth.users(id);
alter table public.facturas_suscripcion add column if not exists receptor jsonb;
alter table public.facturas_suscripcion add column if not exists concepto_clave text;
alter table public.facturas_suscripcion add column if not exists forma_pago text;
alter table public.facturas_suscripcion add column if not exists manual boolean not null default false;

-- Mes fiscal en hora de Ciudad de México.
create or replace function public.nuvoor_mes_mx(p timestamptz)
returns date language sql stable set search_path=public as $$
  select date_trunc('month', p at time zone 'America/Mexico_City')::date
$$;
revoke all on function public.nuvoor_mes_mx(timestamptz) from public, anon;
grant execute on function public.nuvoor_mes_mx(timestamptz) to authenticated, service_role;

-- El concepto que le toca a un plan de Stripe (sólo sugerencia: el equipo lo puede cambiar).
create or replace function public.facturacion_concepto_de_plan(p_plan text, p_producto text)
returns text language sql immutable set search_path=public as $$
  select case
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

-- Los pagos de un negocio, con su factura. Lo ve quien puede facturar.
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
               'precio_centavos', precio_centavos, 'iva', iva, 'serie', serie) order by orden, id)
        from public.lab_conceptos
       where activo and precio_incluye_iva and precio_centavos > 0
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

-- Pide la factura de un pago (o de un cobro que no pasó por Stripe).
-- Deja el cuerpo exacto para Facturapi en la cola; la función del servidor
-- lo timbra tal cual y no lo puede cambiar en un reintento.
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
   where clave = p_datos ->> 'concepto' and activo and precio_incluye_iva and precio_centavos > 0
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

-- Igual que en 27; sólo cambia la nota: con datos reales del cliente ya no es «receptor ficticio».
create or replace function public.facturapi_anota(p_factura bigint,p_token uuid,p_datos jsonb,p_final boolean default false)
returns void language plpgsql security definer set search_path=public as $$
declare q public.facturapi_cola%rowtype;f public.facturas_suscripcion%rowtype;
begin
 select * into strict q from public.facturapi_cola where factura_id=p_factura for update;
 if p_token is null or q.token is distinct from p_token or q.hasta is null or q.hasta<now() then raise exception 'El turno de la factura caducó'; end if;
 select * into strict f from public.facturas_suscripcion where id=p_factura for update;
 if p_datos ? 'solicitud' then
  if q.solicitud is not null and q.solicitud is distinct from p_datos->'solicitud' then raise exception 'No se puede cambiar el cuerpo de un reintento'; end if;
  update public.facturapi_cola set solicitud=p_datos->'solicitud' where factura_id=p_factura;
 end if;
 if p_datos ? 'proveedor_id' then
  if f.proveedor_id is not null and f.proveedor_id<>p_datos->>'proveedor_id' then raise exception 'Otro documento ya fue asignado al pago'; end if;
  update public.facturas_suscripcion set proveedor_id=p_datos->>'proveedor_id',proveedor_organizacion=q.organizacion,
   proveedor_estado=p_datos->>'proveedor_estado',uuid_sat=coalesce(p_datos->>'uuid_sat',uuid_sat),
   serie=coalesce(p_datos->>'serie',serie),folio=coalesce(p_datos->>'folio',folio) where id=p_factura;
 end if;
 if p_datos ? 'pdf_ref' then
  if f.proveedor_estado is distinct from 'valid' or f.uuid_sat is null or p_datos->>'xml_ref' is null then raise exception 'El documento o sus originales todavía no están completos'; end if;
  if coalesce(p_datos->>'pdf_sha256','')!~'^[a-f0-9]{64}$' or coalesce(p_datos->>'xml_sha256','')!~'^[a-f0-9]{64}$' then raise exception 'Falta verificar los originales'; end if;
  update public.facturas_suscripcion set pdf_ref=p_datos->>'pdf_ref',xml_ref=p_datos->>'xml_ref',
   pdf_sha256=p_datos->>'pdf_sha256',xml_sha256=p_datos->>'xml_sha256',subtotal=(p_datos->>'subtotal')::numeric,iva=(p_datos->>'iva')::numeric,
   estado='timbrada',motivo=case when f.manual then 'Comprobante de prueba. Sin validez fiscal.' else 'Comprobante de prueba. Sin validez fiscal; receptor ficticio.' end where id=p_factura;
 end if;
 if p_datos ? 'error' then update public.facturas_suscripcion set motivo=left(p_datos->>'error',240) where id=p_factura; end if;
 if p_final then
  update public.facturapi_cola set solicitada=false,token=null,hasta=null,actualizada=clock_timestamp() where factura_id=p_factura;
  insert into public.lab_bitacora(quien,que,despues) values(q.solicitante,'Resultado de factura de prueba',jsonb_build_object('factura',p_factura,'archivos',p_datos ? 'pdf_ref','pendiente',p_datos->>'error'));
 end if;
end $$;
revoke all on function public.facturapi_anota(bigint,uuid,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.facturapi_anota(bigint,uuid,jsonb,boolean) to service_role;

-- Para que el Lab sepa si este SQL ya está instalado.
create or replace function public.nuvoor_lab_facturar_disponible()
returns boolean language sql stable set search_path=public as $$ select true $$;
grant execute on function public.nuvoor_lab_facturar_disponible() to authenticated;

notify pgrst, 'reload schema';
commit;
select '53 · Facturar desde la ficha del negocio' as migracion;
