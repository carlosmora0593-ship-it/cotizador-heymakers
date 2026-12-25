-- ============================================================
--  81 · NUVOOR IA: PERSONALIDAD Y REINTENTO DESPUÉS DE UN ERROR
--  23 dic 2026. Correr después del 79. Es seguro repetirlo.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  1. Personalidad: el dueño elige cómo habla la IA (Cercano, Formal,
--     Divertido o Como tú) y la afina con cuatro barras: formalidad, humor,
--     largo de respuesta e iniciativa para vender. También escribe palabras
--     que sí usa, lo que nunca dice y cuándo le pasa la plática a alguien.
--     La regla «siempre dice que es el asistente» no se puede apagar.
--  2. Reintento: si una plática quedó en «Necesita a una persona» porque la
--     IA falló (por ejemplo el error 410), cuando el cliente vuelva a
--     escribir la IA lo intenta otra vez. Si la plática se quedó para una
--     persona por otra razón, todo sigue igual.
--
--  Después de correrlo hay que volver a publicar la función nuvoor-ia.
-- ============================================================

begin;

-- ---------- 1. Columnas nuevas ----------
alter table public.nexus_negocios add column if not exists personalidad jsonb not null default '{}'::jsonb;
alter table public.nexus_platicas add column if not exists persona_por_falla boolean not null default false;

create or replace function public.nuvoor_ia_personalidad_disponible()
returns boolean language sql immutable as $$ select true $$;

-- ---------- 2. Personalidad ----------
-- Deja sólo lo permitido: estilo conocido, barras de 0 a 100 y textos cortos.
create or replace function public.nexus_ia_limpia_personalidad(p jsonb)
returns jsonb language plpgsql immutable set search_path = public as $$
declare v jsonb := coalesce(p, '{}'::jsonb); e text; k text; n numeric; o jsonb;
begin
  if jsonb_typeof(v) <> 'object' then raise exception 'La personalidad no es válida.' using errcode = '22023'; end if;
  e := coalesce(v->>'estilo', 'cercano');
  if e not in ('cercano','formal','divertido','propio') then raise exception 'Elige un estilo de la lista.' using errcode = '22023'; end if;
  o := jsonb_build_object('estilo', e);
  foreach k in array array['formalidad','humor','largo','iniciativa'] loop
    if v ? k then
      if jsonb_typeof(v->k) <> 'number' then raise exception 'Las barras van de 0 a 100.' using errcode = '22023'; end if;
      n := (v->>k)::numeric;
      if n < 0 or n > 100 then raise exception 'Las barras van de 0 a 100.' using errcode = '22023'; end if;
      o := o || jsonb_build_object(k, round(n)::int);
    end if;
  end loop;
  foreach k in array array['usa','nunca','pasa'] loop
    if v ? k then o := o || jsonb_build_object(k, left(btrim(coalesce(v->>k, '')), 300)); end if;
  end loop;
  if v ? 'ejemplos' then o := o || jsonb_build_object('ejemplos', left(btrim(coalesce(v->>'ejemplos', '')), 800)); end if;
  return o;
end $$;

-- La lee el dueño (Ajustes → Personalidad).
create or replace function public.nexus_ia_personalidad(p_negocio uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.nexus_ia_soy_dueno(p_negocio) then raise exception 'Sólo el dueño ve la personalidad.' using errcode = '42501'; end if;
  return (select jsonb_build_object('personalidad', n.personalidad, 'nombre', n.nombre, 'giro', n.giro) from public.nexus_negocios n where n.id = p_negocio);
end $$;

create or replace function public.nexus_ia_guarda_personalidad(p_negocio uuid, p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb;
begin
  if not public.nexus_ia_soy_dueno(p_negocio) then raise exception 'Sólo el dueño cambia la personalidad.' using errcode = '42501'; end if;
  v := public.nexus_ia_limpia_personalidad(p);
  update public.nexus_negocios set personalidad = v where id = p_negocio;
  return jsonb_build_object('ok', true, 'personalidad', v);
end $$;

-- La lee la función nuvoor-ia para armar cada respuesta.
create or replace function public.nexus_ia_personalidad_servicio(p_negocio uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select personalidad from public.nexus_negocios where id = p_negocio), '{}'::jsonb)
$$;

-- ---------- 3. Reintento después de un error de la IA ----------
-- La función marca la plática cuando la dejó para una persona por una falla técnica.
create or replace function public.nexus_ia_marca_falla(p_platica uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  update public.nexus_platicas set persona_por_falla = true where id = p_platica and necesita_persona;
  return jsonb_build_object('ok', found);
end $$;

-- Cuando la plática vuelve a necesitar persona por otra razón, o ya no la necesita, se quita la marca.
create or replace function public.nexus_ia_quita_marca_falla()
returns trigger language plpgsql set search_path = public as $$
begin
  if not new.necesita_persona or (new.necesita_persona and not old.necesita_persona) then
    new.persona_por_falla := false;
  end if;
  return new;
end $$;
drop trigger if exists nexus_platicas_marca_falla on public.nexus_platicas;
create trigger nexus_platicas_marca_falla before update of necesita_persona on public.nexus_platicas
  for each row execute function public.nexus_ia_quita_marca_falla();

-- El cliente vuelve a escribir: si la plática esperaba a una persona sólo por una falla, la IA lo intenta otra vez.
create or replace function public.nexus_ia_reintenta_tras_falla()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.de = 'cliente' then
    update public.nexus_platicas set necesita_persona = false, motivo = '', persona_por_falla = false
     where id = new.platica_id and necesita_persona and persona_por_falla;
  end if;
  return new;
end $$;
drop trigger if exists nexus_mensajes_reintenta on public.nexus_mensajes;
create trigger nexus_mensajes_reintenta after insert on public.nexus_mensajes
  for each row execute function public.nexus_ia_reintenta_tras_falla();

-- Las pláticas que ya se quedaron trabadas por el error de antes.
update public.nexus_platicas set persona_por_falla = true
 where necesita_persona and not persona_por_falla
   and (motivo like 'La IA no contestó%' or motivo in ('El revisor no contestó', 'La IA no dio una respuesta clara'));

revoke all on function public.nexus_ia_limpia_personalidad(jsonb)           from public;
revoke all on function public.nexus_ia_personalidad(uuid)                   from public;
revoke all on function public.nexus_ia_guarda_personalidad(uuid, jsonb)     from public;
revoke all on function public.nexus_ia_personalidad_servicio(uuid)          from public;
revoke all on function public.nexus_ia_marca_falla(uuid)                    from public;
revoke all on function public.nexus_ia_quita_marca_falla()                  from public;
revoke all on function public.nexus_ia_reintenta_tras_falla()               from public;
grant execute on function public.nuvoor_ia_personalidad_disponible()         to anon, authenticated;
grant execute on function public.nexus_ia_personalidad(uuid)                 to authenticated;
grant execute on function public.nexus_ia_guarda_personalidad(uuid, jsonb)   to authenticated;
-- Sólo la función nuvoor-ia (llave de servicio):
grant execute on function public.nexus_ia_personalidad_servicio(uuid)        to service_role;
grant execute on function public.nexus_ia_marca_falla(uuid)                  to service_role;

notify pgrst, 'reload schema';
commit;

-- ---------- Comprobación (léela en el editor SQL) ----------
select '81 · Nuvoor IA: personalidad y reintento' as migracion,
       public.nuvoor_ia_personalidad_disponible() as listo,
       (select count(*) from public.nexus_negocios where personalidad <> '{}'::jsonb) as negocios_con_personalidad,
       (select count(*) from public.nexus_platicas where persona_por_falla) as platicas_que_reintentan;
