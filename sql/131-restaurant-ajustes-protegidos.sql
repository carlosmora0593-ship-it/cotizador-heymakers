-- ============================================================
--  131 · RESTAURANT: LOS AJUSTES DE FÁBRICA NO ENCIMAN LOS DEL NEGOCIO
--  27 dic 2026. Correr después de 20. Es seguro repetirlo.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  Por qué: un aparato que no alcanzaba a leer los ajustes subía los de fábrica
--  («Mi restaurante», sin teléfono ni dirección) con otra llave de los PIN, y
--  desde ese momento ningún PIN servía. La app nueva ya no lo hace; esto cuida a
--  los aparatos que todavía traen la versión anterior.
--  Qué hace: si llegan ajustes de fábrica con otra llave, se quedan los que ya
--  tenía el negocio. No cambia nada más: guardar ajustes o restaurar un respaldo
--  siguen igual.
-- ============================================================
begin;

create or replace function public.nuvoor131_protege_ajustes()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
begin
  if coalesce(old.cuerpo->>'pinSalt','') <> ''
     and coalesce(new.cuerpo->>'pinSalt','') is distinct from old.cuerpo->>'pinSalt'
     and coalesce(new.cuerpo->>'nombre','Mi restaurante') = 'Mi restaurante'
     and coalesce(new.cuerpo->>'tel','') = ''
     and coalesce(new.cuerpo->>'dir','') = ''
     and exists (select 1 from public.cuentas where id = new.cuenta_id and producto = 'restaurant') then
    new.cuerpo := old.cuerpo;
  end if;
  return new;
end $function$;

revoke all on function public.nuvoor131_protege_ajustes() from public, anon, authenticated;

drop trigger if exists nuvoor131_protege_ajustes on public.documentos;
create trigger nuvoor131_protege_ajustes
  before update on public.documentos
  for each row when (new.coleccion = 'rest_config')
  execute function public.nuvoor131_protege_ajustes();

-- El Lab detecta con esto si ya quedó puesto.
create or replace function public.nuvoor_rest_ajustes_protegidos_disponible()
returns boolean language sql stable security definer set search_path to 'public'
as $$ select exists (select 1 from pg_trigger where tgname = 'nuvoor131_protege_ajustes' and not tgisinternal) $$;
revoke all on function public.nuvoor_rest_ajustes_protegidos_disponible() from public;
grant execute on function public.nuvoor_rest_ajustes_protegidos_disponible() to anon, authenticated;

commit;
select public.nuvoor_rest_ajustes_protegidos_disponible() as ajustes_protegidos;
