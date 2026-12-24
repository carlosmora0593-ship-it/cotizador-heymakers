-- ============================================================
--  68 · SEÑAL DEL LAB PARA EL SQL 67
--  18 dic 2026. Correr después de 67. Es seguro repetirlo.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  Qué hace:
--   Agrega una revisión para que Lab → Base de datos marque «puesta»
--   el SQL 67 (Refuerzo de seguridad). La revisión mira la base de
--   verdad: si algo del 67 falta, sigue diciendo que falta.
--   No cambia datos, permisos de nadie ni lo que ve la app.
--
--  Los SQL 61, 63, 64 y 66 ya traían su señal; el Lab sólo no la
--  estaba preguntando. Eso se arregló en la pantalla del Lab.
-- ============================================================
begin;

-- ¿Está puesto el SQL 67? Sólo responde sí o no.
create or replace function public.nuvoor_refuerzo_seguridad_disponible()
returns boolean
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
declare
  f regprocedure;
  nombre text;
begin
  -- 1. La protección de cobro y plan es la versión del 67.
  f := to_regprocedure('public.protege_suscripcion()');
  if f is null or position('pago_previo' in pg_get_functiondef(f)) = 0 then
    return false;
  end if;

  -- 2. La ficha del negocio sólo la edita su administrador.
  if not exists (
    select 1 from pg_catalog.pg_policies
     where schemaname = 'public' and tablename = 'cuentas'
       and policyname = 'cuentas_editar'
       and coalesce(qual, '') like '%rol_en%'
       and coalesce(with_check, '') like '%rol_en%'
  ) then
    return false;
  end if;

  -- 3. Aplicar una transferencia desde el Lab activa el plan.
  f := to_regprocedure('public.aplica_pago(bigint)');
  if f is null or position('cambio_autorizado' in pg_get_functiondef(f)) = 0 then
    return false;
  end if;

  -- 4. Las funciones internas ya no se llaman desde la app.
  foreach nombre in array array[
    'public.rest_personal_prenomina(uuid,text,date,date)',
    'public.rest_personal_revisar(uuid,date,jsonb,text)',
    'public.rest_actividad_asignada(uuid,text,text,text,date)',
    'public.rest_objetivo_asignado(uuid,text,text,text,date,date)',
    'public.rest_personal_cupo(uuid)',
    'public.nuvoor_personal_rol_perfil(uuid,jsonb)'
  ] loop
    f := to_regprocedure(nombre);
    if f is not null and (has_function_privilege('authenticated', f, 'execute')
                          or has_function_privilege('anon', f, 'execute')) then
      return false;
    end if;
  end loop;

  return true;
end $function$;
revoke all on function public.nuvoor_refuerzo_seguridad_disponible() from public, anon;
grant execute on function public.nuvoor_refuerzo_seguridad_disponible() to authenticated, service_role;

-- La señal de este mismo SQL.
create or replace function public.nuvoor_senales_lab_disponible()
returns boolean language sql immutable as $$ select true $$;
revoke all on function public.nuvoor_senales_lab_disponible() from public, anon;
grant execute on function public.nuvoor_senales_lab_disponible() to authenticated, service_role;

notify pgrst, 'reload schema';
commit;
