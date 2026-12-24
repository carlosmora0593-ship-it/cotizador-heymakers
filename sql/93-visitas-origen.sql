-- ============================================================
--  93 · DE DÓNDE LLEGAN Y SI ES PERSONA, ROBOT O IA (nuvoor.mx)
--  Correr después de 36-altas-y-visitas.sql y 37-tiempo-y-uso.sql.
--  Es seguro repetirlo. No borra visitas ni toca cuentas, planes,
--  cotizaciones ni datos de ningún negocio.
-- ============================================================
--  Qué agrega a cada visita:
--   · pais, region, ciudad: lugar aproximado. Lo saca la función
--     «visita» de una base propia; la dirección IP NO se guarda.
--   · tipo: navegador, dudoso, robot o robot_ia.
--   · agente: el nombre del robot, si dijo ser uno (GPTBot, Google…).
--   · senal: por qué se clasificó así.
--   · movio: si tocó, deslizó o escribió en la página.
--
--  Las visitas de antes se quedan con «tipo» vacío: nadie anotó esos
--  datos y no se pueden recuperar.
--  Sólo el equipo de Nuvoor las puede leer (Lab › Uso y visitas).
-- ============================================================

begin;

alter table public.visitas_web add column if not exists pais   text;
alter table public.visitas_web add column if not exists region text;
alter table public.visitas_web add column if not exists ciudad text;
alter table public.visitas_web add column if not exists tipo   text;
alter table public.visitas_web add column if not exists agente text;
alter table public.visitas_web add column if not exists senal  text;
alter table public.visitas_web add column if not exists movio  boolean not null default false;

-- La llama sólo la función «visita», con la llave del servidor. Así nadie
-- puede mandar desde fuera un país o un tipo inventado.
create or replace function public.registra_visita(p jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
declare v text; pg text; tp text; hoy date;
begin
  v := left(regexp_replace(coalesce(p->>'visitante', ''), '[^A-Za-z0-9_-]', '', 'g'), 40);
  if length(v) < 8 then return; end if;
  pg := left(coalesce(nullif(btrim(p->>'pagina'), ''), '/'), 80);
  tp := case when p->>'tipo' in ('navegador', 'dudoso', 'robot', 'robot_ia') then p->>'tipo' end;
  hoy := (now() at time zone 'America/Mexico_City')::date;
  insert into public.visitas_web (dia, visitante, pagina, origen, pais, region, ciudad, tipo, agente, senal)
  values (hoy, v, pg, left(nullif(btrim(p->>'origen'), ''), 80),
          case when p->>'pais' ~ '^[A-Z]{2}$' then p->>'pais' end,
          left(nullif(btrim(p->>'region'), ''), 60), left(nullif(btrim(p->>'ciudad'), ''), 60),
          tp, left(nullif(btrim(p->>'agente'), ''), 40), left(nullif(btrim(p->>'senal'), ''), 20))
  on conflict (dia, visitante, pagina) do update
    set vistas = least(public.visitas_web.vistas + 1, 500), ultima = now(),
        pais   = coalesce(public.visitas_web.pais, excluded.pais),
        region = coalesce(public.visitas_web.region, case when public.visitas_web.pais is null then excluded.region end),
        ciudad = coalesce(public.visitas_web.ciudad, case when public.visitas_web.pais is null then excluded.ciudad end),
        tipo   = coalesce(public.visitas_web.tipo, excluded.tipo),
        agente = coalesce(public.visitas_web.agente, excluded.agente),
        senal  = coalesce(public.visitas_web.senal, excluded.senal);
end $$;
revoke all on function public.registra_visita(jsonb) from public, anon, authenticated;
grant execute on function public.registra_visita(jsonb) to service_role;

-- La página avisa que alguien tocó, deslizó o escribió. No dice qué.
create or replace function public.visita_movio(p_visitante text, p_pagina text default '/')
returns void
language plpgsql security definer set search_path = public
as $$
declare v text;
begin
  v := left(regexp_replace(coalesce(p_visitante, ''), '[^A-Za-z0-9_-]', '', 'g'), 40);
  if length(v) < 8 then return; end if;
  update public.visitas_web set movio = true, ultima = now()
   where dia = (now() at time zone 'America/Mexico_City')::date and visitante = v
     and pagina = left(coalesce(nullif(btrim(p_pagina), ''), '/'), 80) and not movio;
end $$;
revoke all on function public.visita_movio(text, text) from public;
grant execute on function public.visita_movio(text, text) to anon, authenticated;

-- «Personas» por día ya no cuenta robots; van en su propia columna al final.
create or replace view public.v_visitas_dia as
select dia,
       (count(distinct visitante) filter (where tipo is null or tipo not in ('robot', 'robot_ia')))::int as personas,
       coalesce(sum(vistas)   filter (where tipo is null or tipo not in ('robot', 'robot_ia')), 0)::int  as vistas,
       coalesce(sum(segundos) filter (where tipo is null or tipo not in ('robot', 'robot_ia')), 0)::int  as segundos,
       coalesce(sum(vistas)   filter (where tipo = 'robot'), 0)::int                                     as robots,
       coalesce(sum(vistas)   filter (where tipo = 'robot_ia'), 0)::int                                  as robots_ia
  from public.visitas_web
 where public.es_staff()
 group by dia;
grant select on public.v_visitas_dia to authenticated;

create or replace view public.v_visitas_origen as
select coalesce(origen, 'directo') as origen,
       count(distinct visitante)::int as personas
  from public.visitas_web
 where public.es_staff()
   and (tipo is null or tipo not in ('robot', 'robot_ia'))
   and dia >= (now() at time zone 'America/Mexico_City')::date - 29
 group by 1;
grant select on public.v_visitas_origen to authenticated;

-- Para que Lab › Base de datos sepa que ya está puesto.
create or replace function public.nuvoor_visitas_origen_disponible()
returns boolean language sql immutable as $$ select true $$;
revoke all on function public.nuvoor_visitas_origen_disponible() from public;
grant execute on function public.nuvoor_visitas_origen_disponible() to authenticated;

notify pgrst, 'reload schema';
commit;

select '93 · De dónde llegan y si es persona o IA' as migracion,
       (select count(*) from public.visitas_web) as visitas_guardadas;
