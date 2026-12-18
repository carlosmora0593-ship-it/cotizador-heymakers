-- ============================================================
--  69 · EL MES GRATIS (Y CUALQUIER PRUEBA) NO INCLUYE FACTURAS
--  18 dic 2026. Correr después de 65 y 68. Es seguro repetirlo.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  Decisión de Carlos (18 dic 2026): las cuentas gratis que se regalan en
--  los cursos no incluyen facturas. Facturar sólo viene con el pago de la
--  suscripción.
--
--  Qué pasaba: la base sólo revisaba que la cuenta estuviera activa y sin
--  vencer. Una cuenta en prueba (15 días o código de curso) podía conectar
--  sus sellos y timbrar igual que una que paga.
--
--  Qué cambia:
--   1. Una cuenta "en prueba gratis" no puede generar facturas de venta
--      (Imprenta, Restaurant y Store), ni de prueba ni reales. Se revisa en
--      la base, aunque alguien se salte la pantalla.
--      En prueba gratis = plan 'prueba', o cortesía (es_prueba) sin ningún
--      pago registrado. En cuanto paga por Stripe (pago_previo) o el Lab le
--      pone un plan pagado, puede facturar sin hacer nada más.
--   2. La pantalla de facturar pregunta antes (nuvoor_facturas_permitidas)
--      y muestra el aviso con el botón para activar la suscripción.
--
--  Lo que NO cambia: cancelar o consultar facturas que ya existen, conectar
--  los sellos en Ajustes (pueden dejarlos listos) y las cuentas que pagan.
-- ============================================================

begin;

-- ---------- 1. ¿Esta cuenta está en prueba gratis? ----------
create or replace function public.nuvoor_en_prueba_gratis(p_cuenta uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select c.plan = 'prueba'
        or (coalesce(c.es_prueba, false)
            and not coalesce((to_jsonb(c)->>'pago_previo')::boolean, false))
      from public.cuentas c where c.id = p_cuenta), false)
$$;
revoke all on function public.nuvoor_en_prueba_gratis(uuid) from public, anon, authenticated;

-- ---------- 2. Lo que pregunta la pantalla de facturar ----------
create or replace function public.nuvoor_facturas_permitidas(p_cuenta uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  c public.cuentas%rowtype; dias int; titulo text;
begin
  if auth.uid() is null then return jsonb_build_object('permitido', true); end if;
  select * into c from public.cuentas where id = coalesce(p_cuenta, public.mi_cuenta());
  -- Si no es su negocio no damos detalles: la base decide al timbrar.
  if not found or not public.es_miembro(c.id) then return jsonb_build_object('permitido', true); end if;
  if not public.nuvoor_en_prueba_gratis(c.id) then
    return jsonb_build_object('permitido', true, 'cuenta', c.id);
  end if;
  if c.codigo is not null then select k.dias into dias from public.codigos k where k.codigo = c.codigo; end if;
  titulo := case when dias between 28 and 31 then 'Tu mes gratis no incluye facturas'
                 when dias is not null then 'Tus ' || dias || ' días gratis no incluyen facturas'
                 else 'Tu prueba gratis no incluye facturas' end;
  return jsonb_build_object(
    'permitido', false,
    'cuenta',    c.id,
    'producto',  coalesce(c.producto, 'taller'),
    'curso',     c.codigo is not null,
    'vence',     c.vence,
    'titulo',    titulo,
    'mensaje',   'Para facturar, activa tu suscripción. Las facturas vienen incluidas con el pago.');
end $$;
revoke all on function public.nuvoor_facturas_permitidas(uuid) from public, anon;
grant execute on function public.nuvoor_facturas_permitidas(uuid) to authenticated;

-- ---------- 3. El candado en la base ----------
-- Se revisa al crear una factura nueva (emitir o refacturar) y al tomar el
-- turno para timbrarla (reintentar). Cancelar y consultar no pasan por aquí.
create or replace function public.fiscal_sin_facturas_en_prueba()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and (new.turno is null or new.turno is not distinct from old.turno) then
    return new;
  end if;
  if public.nuvoor_en_prueba_gratis(new.cuenta_id) then
    raise exception 'Tu cuenta gratis no incluye facturas. Para facturar, activa tu suscripción.'
      using errcode = '42501', hint = 'PRUEBA_SIN_FACTURAS';
  end if;
  return new;
end $$;
drop trigger if exists aa_sin_facturas_en_prueba on public.fiscal_pos_facturas;
create trigger aa_sin_facturas_en_prueba
  before insert or update of turno on public.fiscal_pos_facturas
  for each row execute function public.fiscal_sin_facturas_en_prueba();

-- La pantalla del Lab pregunta si esta migración ya está puesta.
create or replace function public.nuvoor_prueba_sin_facturas_disponible()
returns boolean language sql immutable as $$ select true $$;
revoke all on function public.nuvoor_prueba_sin_facturas_disponible() from public, anon;
grant execute on function public.nuvoor_prueba_sin_facturas_disponible() to authenticated;

notify pgrst, 'reload schema';
commit;

-- ---------- Comprobación (léela en el editor SQL) ----------
select '69 · Prueba sin facturas' as migracion,
       (select count(*) from public.cuentas c where public.nuvoor_en_prueba_gratis(c.id)) as cuentas_en_prueba_gratis;

-- Negocios en prueba gratis que YA tienen sellos conectados: desde ahora no
-- podrán facturar hasta pagar. Revisa que no esté aquí ninguno que sí paga
-- (si aparece uno, ponle su plan pagado desde el Lab).
select c.id, c.nombre, c.plan, c.es_prueba, c.codigo, c.vence
  from public.cuentas c
  join public.fiscal_pos_emisores e on e.cuenta_id = c.id and e.activo
 where public.nuvoor_en_prueba_gratis(c.id)
 order by c.nombre;
