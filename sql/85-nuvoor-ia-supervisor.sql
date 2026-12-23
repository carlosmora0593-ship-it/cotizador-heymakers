-- ============================================================
--  85 · NUVOOR IA: SUPERVISOR
--  23 dic 2026. Correr después del 84. Es seguro repetirlo.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  La maqueta «Supervisor» (dic 2026): el dueño ve qué hizo la IA, qué salió
--  solo, qué detuvo el revisor, qué pasó a una persona y qué falló, con las
--  reglas que revisa y las preguntas que la base todavía no contesta.
--  Se guarda una bitácora corta desde hoy; lo de antes no aparece.
--  Sólo lo ve el dueño.
-- ============================================================

begin;

create table if not exists public.nexus_bitacora (
  id         bigint      generated always as identity primary key,
  negocio_id uuid        not null references public.nexus_negocios(id) on delete cascade,
  platica_id uuid        references public.nexus_platicas(id) on delete cascade,
  tipo       text        not null check (tipo in ('salio','cotizo','detenida','persona','falla')),
  de         text        not null default '' check (length(de) <= 10),
  detalle    text        not null default '' check (length(detalle) <= 200),
  pregunta   text        not null default '' check (length(pregunta) <= 200),
  creado     timestamptz not null default now()
);
create index if not exists nexus_bitacora_negocio_idx on public.nexus_bitacora(negocio_id, creado desc);
alter table public.nexus_bitacora enable row level security;   -- sólo por funciones
revoke all on table public.nexus_bitacora from anon, authenticated;

create or replace function public.nuvoor_ia_supervisor_disponible()
returns boolean language sql immutable as $$ select true $$;

-- Lo que manda la IA (o su base o el filtro) queda en la bitácora.
create or replace function public.nexus_ia_bitacora_mensaje()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.de in ('ia','base','filtro') and new.estado <> 'retenido' then
    insert into public.nexus_bitacora(negocio_id, platica_id, tipo, de, detalle)
    values (new.negocio_id, new.platica_id,
            case when new.estado = 'fallo' then 'falla' when new.media ? 'cotizacion' then 'cotizo' else 'salio' end,
            new.de, left(case when new.estado = 'fallo' then coalesce(nullif(new.error, ''), 'Meta no lo aceptó') else new.texto end, 200));
  end if;
  return new;
end $$;
drop trigger if exists nexus_mensajes_bitacora on public.nexus_mensajes;
create trigger nexus_mensajes_bitacora after insert on public.nexus_mensajes
  for each row execute function public.nexus_ia_bitacora_mensaje();

-- Cuando una plática pasa a una persona, queda por qué y qué preguntó el cliente.
create or replace function public.nexus_ia_bitacora_persona()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.necesita_persona and not old.necesita_persona then
    insert into public.nexus_bitacora(negocio_id, platica_id, tipo, detalle, pregunta)
    values (new.negocio_id, new.id,
            case when new.motivo ~* '(no contestó|no dio una respuesta|no está conectada|no se pudo)' then 'falla'
                 when new.motivo ~* '(precio|liga|correo|teléfono|revisor|datos que no se piden|muy larga|no la aprobó)' then 'detenida'
                 else 'persona' end,
            left(new.motivo, 200),
            left(coalesce((select m.texto from public.nexus_mensajes m where m.platica_id = new.id and m.de = 'cliente' order by m.creado desc limit 1), ''), 200));
  end if;
  return new;
end $$;
drop trigger if exists nexus_platicas_bitacora on public.nexus_platicas;
create trigger nexus_platicas_bitacora after update of necesita_persona on public.nexus_platicas
  for each row execute function public.nexus_ia_bitacora_persona();

-- ---------- Lo que ve el dueño ----------
create or replace function public.nexus_ia_supervisor(p_negocio uuid, p_dias int default 1)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_dias int := greatest(1, least(coalesce(p_dias, 1), 90));
        v_desde timestamptz := case when coalesce(p_dias, 1) <= 1
                                    then date_trunc('day', now() at time zone 'America/Mexico_City') at time zone 'America/Mexico_City'
                                    else now() - make_interval(days => v_dias) end;
begin
  if not public.nexus_ia_soy_dueno(p_negocio) then raise exception 'Sólo el dueño ve el supervisor.' using errcode = '42501'; end if;
  return (
    with b as (select * from public.nexus_bitacora where negocio_id = p_negocio and creado >= v_desde)
    select jsonb_build_object('dias', v_dias,
      'cuentas', jsonb_build_object(
        'total', (select count(*) from b), 'platicas', (select count(distinct platica_id) from b),
        'salio', (select count(*) from b where tipo in ('salio','cotizo')), 'cotizo', (select count(*) from b where tipo = 'cotizo'),
        'detenida', (select count(*) from b where tipo = 'detenida'), 'persona', (select count(*) from b where tipo = 'persona'),
        'falla', (select count(*) from b where tipo = 'falla')),
      'eventos', coalesce((select jsonb_agg(jsonb_build_object('tipo', e.tipo, 'de', e.de, 'detalle', e.detalle, 'creado', e.creado,
                    'platica_id', e.platica_id, 'cliente', (select nullif(p.nombre, '') from public.nexus_platicas p where p.id = e.platica_id)) order by e.creado desc)
         from (select * from b order by creado desc limit 60) e), '[]'::jsonb),
      'sin_base', coalesce((select jsonb_agg(jsonb_build_object('pregunta', q.pregunta, 'veces', q.n) order by q.n desc, q.ult desc)
         from (select pregunta, count(*) as n, max(creado) as ult from public.nexus_bitacora
                where negocio_id = p_negocio and creado >= now() - interval '30 days' and pregunta <> '' and tipo <> 'detenida' and detalle ilike '%no está en tu base%'
                group by pregunta order by count(*) desc, max(creado) desc limit 8) q), '[]'::jsonb)));
end $$;

revoke all on function public.nexus_ia_bitacora_mensaje()       from public;
revoke all on function public.nexus_ia_bitacora_persona()       from public;
revoke all on function public.nexus_ia_supervisor(uuid, int)    from public;
grant execute on function public.nuvoor_ia_supervisor_disponible() to anon, authenticated;
grant execute on function public.nexus_ia_supervisor(uuid, int)    to authenticated;

notify pgrst, 'reload schema';
commit;

-- ---------- Comprobación (léela en el editor SQL) ----------
select '85 · Nuvoor IA: supervisor' as migracion, public.nuvoor_ia_supervisor_disponible() as listo,
       (select count(*) from public.nexus_bitacora) as eventos;
