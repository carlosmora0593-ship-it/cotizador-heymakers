-- ============================================================
--  82 · NUVOOR IA: EMBUDO CON DINERO Y FICHA DEL CLIENTE
--  23 dic 2026. Correr después del 81. Es seguro repetirlo.
--  No agregues aquí correos, nombres de clientes ni llaves.
-- ============================================================
--  Decisiones de Carlos (23 dic 2026, «Voy con las 6»):
--   1. Un solo Cliente con su etapa (no «prospectos» y «clientes» aparte).
--   2. Etapas: Nuevo, Cotizado, Negociación, Ganado y Perdido. El dueño
--      puede cambiarles el nombre.
--   3. Cada columna del embudo suma el dinero: la última cotización de cada
--      cliente o el valor que escriba el equipo.
--  La plática pasa sola a Cotizado cuando se le manda una cotización.
--  Cualquiera del equipo mueve una tarjeta; sólo el dueño renombra etapas.
-- ============================================================

begin;

-- ---------- 1. Columnas nuevas ----------
alter table public.nexus_negocios add column if not exists etapas jsonb not null default '{}'::jsonb;   -- {"nuevo":"Nuevo", …} sólo si el dueño las renombra
alter table public.nexus_platicas add column if not exists etapa text not null default 'nuevo';
alter table public.nexus_platicas add column if not exists etapa_cambio timestamptz;
alter table public.nexus_platicas add column if not exists correo text not null default '';
alter table public.nexus_platicas add column if not exists empresa text not null default '';
alter table public.nexus_platicas add column if not exists notas text not null default '';
alter table public.nexus_platicas add column if not exists valor numeric(12,2);
do $$ begin
  alter table public.nexus_platicas add constraint nexus_platicas_etapa_chk check (etapa in ('nuevo','cotizado','negociacion','ganado','perdido'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.nexus_platicas add constraint nexus_platicas_ficha_chk check (length(correo) <= 120 and length(empresa) <= 80 and length(notas) <= 1000 and (valor is null or valor between 0 and 100000000));
exception when duplicate_object then null; end $$;
create index if not exists nexus_platicas_etapa_idx on public.nexus_platicas(negocio_id, etapa, ultimo_mensaje desc);

-- Lo que ya estaba marcado como cotizado o cliente.
update public.nexus_platicas set etapa = 'cotizado' where etapa = 'nuevo' and etiqueta = 'cotizado';
update public.nexus_platicas set etapa = 'ganado'   where etapa = 'nuevo' and etiqueta = 'cliente';
update public.nexus_platicas p set etapa = 'cotizado' where etapa = 'nuevo' and exists (select 1 from public.nexus_cotizaciones c where c.platica_id = p.id);

create or replace function public.nuvoor_ia_embudo_disponible()
returns boolean language sql immutable as $$ select true $$;

-- Nombres de las etapas: los del dueño o los de siempre.
create or replace function public.nexus_ia_etapas_de(p_negocio uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('nuevo', 'Nuevo', 'cotizado', 'Cotizado', 'negociacion', 'Negociación', 'ganado', 'Ganado', 'perdido', 'Perdido')
         || coalesce((select etapas from public.nexus_negocios where id = p_negocio), '{}'::jsonb)
$$;

-- ---------- 2. Pasa sola a Cotizado ----------
create or replace function public.nexus_ia_cotizada()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.platica_id is not null then
    update public.nexus_platicas set etapa = 'cotizado', etapa_cambio = now()
     where id = new.platica_id and etapa = 'nuevo';
  end if;
  return new;
end $$;
drop trigger if exists nexus_cotizaciones_etapa on public.nexus_cotizaciones;
create trigger nexus_cotizaciones_etapa after insert on public.nexus_cotizaciones
  for each row execute function public.nexus_ia_cotizada();

-- ---------- 3. El embudo ----------
create or replace function public.nexus_ia_embudo(p_negocio uuid, p_red text default 'todas')
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_mes timestamptz := date_trunc('month', now() at time zone 'America/Mexico_City') at time zone 'America/Mexico_City';
begin
  if public.nexus_rol(p_negocio) is null then raise exception 'No tienes acceso a ese negocio.' using errcode = '42501'; end if;
  return (
    with p as (
      select x.*, c.red,
             (select q.total from public.nexus_cotizaciones q where q.platica_id = x.id order by q.creado desc limit 1) as cot_total,
             (select q.folio from public.nexus_cotizaciones q where q.platica_id = x.id order by q.creado desc limit 1) as cot_folio
        from public.nexus_platicas x join public.nexus_canales c on c.id = x.canal_id
       where x.negocio_id = p_negocio and (coalesce(p_red, 'todas') = 'todas' or c.red = p_red)),
    m as (select p.*, coalesce(p.valor, p.cot_total, 0) as monto from p)
    select jsonb_build_object(
      'etapas', public.nexus_ia_etapas_de(p_negocio),
      'columnas', (select jsonb_agg(jsonb_build_object('etapa', e.k, 'cuenta', coalesce(s.n, 0), 'total', coalesce(s.t, 0),
                     'platicas', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'nombre', m.nombre, 'empresa', m.empresa, 'red', m.red,
                                   'ultimo_texto', m.ultimo_texto, 'ultimo_mensaje', m.ultimo_mensaje, 'monto', m.monto, 'folio', coalesce(m.cot_folio, ''),
                                   'valor_propio', m.valor is not null, 'necesita_persona', m.necesita_persona, 'ia_activa', m.ia_activa,
                                   'asignada_a', m.asignada_a) order by m.ultimo_mensaje desc)
                         from (select * from m where m.etapa = e.k order by m.ultimo_mensaje desc limit 100) m), '[]'::jsonb))
                   order by e.o)
                   from (values ('nuevo',1),('cotizado',2),('negociacion',3),('ganado',4),('perdido',5)) e(k,o)
                   left join (select etapa, count(*) as n, sum(monto) as t from m group by etapa) s on s.etapa = e.k),
      'resumen', jsonb_build_object(
        'abierto', (select coalesce(sum(monto), 0) from m where etapa in ('cotizado','negociacion')),
        'ganado_mes', (select coalesce(sum(monto), 0) from m where etapa = 'ganado' and etapa_cambio >= v_mes),
        'ganados_mes', (select count(*) from m where etapa = 'ganado' and etapa_cambio >= v_mes),
        'perdidos_mes', (select count(*) from m where etapa = 'perdido' and etapa_cambio >= v_mes),
        'nuevos_mes', (select count(*) from m where creado >= v_mes),
        'cotizaciones_mes', (select count(*) from public.nexus_cotizaciones q where q.negocio_id = p_negocio and q.creado >= v_mes),
        'cotizado_mes', (select coalesce(sum(q.total), 0) from public.nexus_cotizaciones q where q.negocio_id = p_negocio and q.creado >= v_mes))));
end $$;

create or replace function public.nexus_ia_mueve_etapa(p_platica uuid, p_etapa text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare p public.nexus_platicas := public.nexus_ia_platica_mia(p_platica);
begin
  if coalesce(p_etapa, '') not in ('nuevo','cotizado','negociacion','ganado','perdido') then
    raise exception 'Esa etapa no existe.' using errcode = '22023'; end if;
  update public.nexus_platicas set etapa = p_etapa, etapa_cambio = now(),
         etiqueta = case when p_etapa = 'ganado' then 'cliente' when p_etapa = 'cotizado' and etiqueta in ('nueva','prospecto','solo_info') then 'cotizado' else etiqueta end
   where id = p.id and etapa is distinct from p_etapa;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.nexus_ia_guarda_etapas(p_negocio uuid, p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare k text; v text; o jsonb := '{}'::jsonb;
begin
  if not public.nexus_ia_soy_dueno(p_negocio) then raise exception 'Sólo el dueño cambia los nombres de las etapas.' using errcode = '42501'; end if;
  if jsonb_typeof(coalesce(p, '{}'::jsonb)) <> 'object' then raise exception 'Los nombres no son válidos.' using errcode = '22023'; end if;
  for k, v in select key, btrim(value) from jsonb_each_text(coalesce(p, '{}'::jsonb)) loop
    if k not in ('nuevo','cotizado','negociacion','ganado','perdido') then raise exception 'Esa etapa no existe.' using errcode = '22023'; end if;
    if v = '' or length(v) > 24 then raise exception 'Cada etapa lleva un nombre de 1 a 24 letras.' using errcode = '22023'; end if;
    o := o || jsonb_build_object(k, v);
  end loop;
  update public.nexus_negocios set etapas = o where id = p_negocio;
  return jsonb_build_object('ok', true, 'etapas', public.nexus_ia_etapas_de(p_negocio));
end $$;

-- ---------- 4. Ficha del cliente ----------
create or replace function public.nexus_ia_ficha(p_platica uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare p public.nexus_platicas := public.nexus_ia_platica_mia(p_platica);
begin
  return jsonb_build_object(
    'id', p.id, 'nombre', p.nombre, 'telefono', p.telefono, 'correo', p.correo, 'empresa', p.empresa, 'notas', p.notas,
    'valor', p.valor, 'etapa', p.etapa, 'etapas', public.nexus_ia_etapas_de(p.negocio_id), 'creado', p.creado,
    'red', (select red from public.nexus_canales where id = p.canal_id),
    'atiende', (select nullif(m.nombre, '') from public.nexus_miembros m where m.negocio_id = p.negocio_id and m.usuario_id = p.asignada_a),
    'mensajes', (select count(*) from public.nexus_mensajes where platica_id = p.id),
    'cotizado', (select coalesce(sum(total), 0) from public.nexus_cotizaciones where platica_id = p.id),
    'cotizaciones', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'folio', c.folio, 'total', c.total, 'estado', c.estado, 'creado', c.creado,
                     'hecha_por', c.hecha_por) order by c.creado desc)
                 from (select * from public.nexus_cotizaciones where platica_id = p.id order by creado desc limit 20) c), '[]'::jsonb));
end $$;

create or replace function public.nexus_ia_guarda_ficha(p_platica uuid, p_nombre text, p_correo text, p_empresa text, p_notas text, p_valor numeric)
returns jsonb language plpgsql security definer set search_path = public as $$
declare p public.nexus_platicas := public.nexus_ia_platica_mia(p_platica); v_correo text := lower(btrim(coalesce(p_correo, '')));
begin
  if length(btrim(coalesce(p_nombre, ''))) > 80 then raise exception 'El nombre es muy largo.' using errcode = '22023'; end if;
  if v_correo <> '' and v_correo !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Escribe un correo válido.' using errcode = '22023'; end if;
  if p_valor is not null and (p_valor < 0 or p_valor > 100000000) then raise exception 'El valor no es válido.' using errcode = '22023'; end if;
  update public.nexus_platicas
     set nombre = case when btrim(coalesce(p_nombre, '')) <> '' then btrim(p_nombre) else nombre end,
         correo = left(v_correo, 120), empresa = left(btrim(coalesce(p_empresa, '')), 80),
         notas = left(btrim(coalesce(p_notas, '')), 1000), valor = p_valor
   where id = p.id;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.nexus_ia_etapas_de(uuid)                                       from public;
revoke all on function public.nexus_ia_cotizada()                                            from public;
revoke all on function public.nexus_ia_embudo(uuid, text)                                    from public;
revoke all on function public.nexus_ia_mueve_etapa(uuid, text)                               from public;
revoke all on function public.nexus_ia_guarda_etapas(uuid, jsonb)                            from public;
revoke all on function public.nexus_ia_ficha(uuid)                                           from public;
revoke all on function public.nexus_ia_guarda_ficha(uuid, text, text, text, text, numeric)   from public;
grant execute on function public.nuvoor_ia_embudo_disponible()                                 to anon, authenticated;
grant execute on function public.nexus_ia_embudo(uuid, text)                                   to authenticated;
grant execute on function public.nexus_ia_mueve_etapa(uuid, text)                              to authenticated;
grant execute on function public.nexus_ia_guarda_etapas(uuid, jsonb)                           to authenticated;
grant execute on function public.nexus_ia_ficha(uuid)                                          to authenticated;
grant execute on function public.nexus_ia_guarda_ficha(uuid, text, text, text, text, numeric)  to authenticated;

notify pgrst, 'reload schema';
commit;

-- ---------- Comprobación (léela en el editor SQL) ----------
select '82 · Nuvoor IA: embudo y ficha del cliente' as migracion,
       public.nuvoor_ia_embudo_disponible() as listo,
       (select count(*) from public.nexus_platicas where etapa <> 'nuevo') as platicas_con_etapa;
