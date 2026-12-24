-- ============================================================
--  67 · REFUERZO DE SEGURIDAD
--  18 dic 2026. Correr después de 66. Es seguro repetirlo.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  Qué hace:
--   1. Los datos de cobro y de plan de cada negocio sólo los cambia el
--      servidor (Stripe, Mercado Pago o el Lab), nunca el navegador.
--   2. Sólo el administrador de un negocio puede editar la ficha del negocio.
--   3. Aplicar una transferencia desde el Lab ahora sí activa el plan pagado.
--   4. Algunas funciones internas dejan de poder llamarse desde la app;
--      las siguen usando las funciones que ya las revisan.
--
--  Nada de esto cambia lo que ve o hace una persona con su sesión normal.
-- ============================================================
begin;

-- 1. Datos de cobro y de plan: sólo el servidor o el staff del Lab.
create or replace function public.protege_suscripcion()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
begin
  -- staff_cambia_plan y canjear_codigo levantan esta bandera sólo durante su transacción.
  if coalesce(current_setting('makers.cambio_autorizado', true), '') = 'si' then
    return new;
  end if;

  if auth.role() = 'authenticated' then
    new.plan              := old.plan;
    new.estado            := old.estado;
    new.vence             := old.vence;
    new.ciclo             := old.ciclo;
    new.mp_preapproval_id := old.mp_preapproval_id;
    new.producto          := old.producto;

    if not public.es_staff() then
      new.productos          := old.productos;
      new.es_prueba          := old.es_prueba;
      new.codigo             := old.codigo;
      new.stripe_cliente     := old.stripe_cliente;
      new.stripe_suscripcion := old.stripe_suscripcion;
      new.forma_pago         := old.forma_pago;
      new.cobro_fallido      := old.cobro_fallido;
      new.creada             := old.creada;
      -- Sólo puede pasar de "no ha pagado" a "ya pagó", nunca al revés.
      new.pago_previo        := coalesce(old.pago_previo, false) or coalesce(new.pago_previo, false);
    end if;
  end if;
  return new;
end $function$;

-- 2. La ficha del negocio la edita sólo su administrador.
drop policy if exists cuentas_editar on public.cuentas;
create policy cuentas_editar on public.cuentas
  for update
  using (public.rol_en(id) = 'admin')
  with check (public.rol_en(id) = 'admin');

-- 3. Aplicar una transferencia desde el Lab.
create or replace function public.aplica_pago(p_id bigint)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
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

  plan_interno := case p.plan
    when 'imprenta_basico' then 'basico'
    when 'imprenta_maker' then 'maker'
    when 'imprenta_pro' then 'pro'
    when 'restaurant_estandar' then 'basico'
    when 'restaurant_multi' then 'maker'
    when 'store_estandar' then 'basico'
    when 'store_multi' then 'maker'
    when 'taller_basico' then 'basico'
    when 'taller_maker' then 'maker'
    when 'taller_pro' then 'pro'
    when 'rest_normal' then 'basico'
    when 'rest_multi' then 'maker'
    when 'tienda_normal' then 'basico'
    when 'tienda_multi' then 'maker'
    else null
  end;
  if plan_interno is null then
    raise exception 'El plan de esta transferencia no se reconoce';
  end if;

  -- Si todavía le queda tiempo, se le suma; si ya venció, cuenta desde hoy.
  select greatest(coalesce(vence, now()), now()) into v
    from public.cuentas where id = p.cuenta_id for update;
  v := v + (case when p.ciclo = 'anual' then interval '1 year' else interval '1 month' end) + interval '1 day';

  permiso_anterior := current_setting('makers.cambio_autorizado', true);
  perform set_config('makers.cambio_autorizado', 'si', true);
  update public.cuentas
     set plan = plan_interno,
         estado = 'activa',
         ciclo = p.ciclo,
         vence = v,
         forma_pago = p.forma,
         cobro_fallido = null
   where id = p.cuenta_id;
  perform set_config('makers.cambio_autorizado', coalesce(permiso_anterior, ''), true);

  update public.pagos_pendientes
     set estado = 'pagado', aplicado = now(), aplicado_por = auth.uid()
   where id = p_id;
end $function$;
revoke all on function public.aplica_pago(bigint) from public, anon;
grant execute on function public.aplica_pago(bigint) to authenticated;

-- 4. Funciones internas: sólo las llaman otras funciones del servidor.
do $$
declare
  nombre text;
  f regprocedure;
begin
  foreach nombre in array array[
    'public.rest_personal_prenomina(uuid,text,date,date)',
    'public.rest_personal_revisar(uuid,date,jsonb,text)',
    'public.rest_actividad_asignada(uuid,text,text,text,date)',
    'public.rest_objetivo_asignado(uuid,text,text,text,date,date)',
    'public.rest_personal_cupo(uuid)',
    'public.nuvoor_personal_rol_perfil(uuid,jsonb)'
  ] loop
    f := to_regprocedure(nombre);
    if f is not null then
      execute format('revoke all on function %s from public, anon, authenticated', f);
    end if;
  end loop;
end $$;

commit;
