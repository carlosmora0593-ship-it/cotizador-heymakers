-- ============================================================
--  102 · NUVOOR HEALTH & FITNESS · etapa 4: la IA de Nuvoor CRM agenda en el consultorio
--  26 dic 2026. Correr después del 96 y del 75 (Nuvoor CRM). Es seguro repetirlo.
--  No agregues aquí correos, nombres de pacientes ni llaves.
-- ============================================================
--  Pedido de Carlos (26 dic 2026): «Sí, como opción».
--   - Apagada de inicio. La enciende el dueño cuando liga su Nuvoor CRM con
--     su consultorio (tiene que ser dueño de los dos).
--   - La IA sólo ve horarios libres y crea la cita. Nunca lee expedientes,
--     notas, alergias ni el motivo de nadie: estas funciones no los tocan.
--   - Si se desliga o se apaga, la IA deja de ver y de agendar al momento.
--   - Dos citas a la misma hora: la base no lo deja (la misma regla del 73);
--     la IA recibe «ocupado» y ofrece otra hora.
--   - Queda escrito que la agendó la IA (agendada_por = 'ia').
--   - Sólo agenda servicios marcados «se agenda en línea».
--
--  Lo que NO cambia: las tablas de Nuvoor CRM (nexus_*). Aquí sólo se leen
--  nexus_negocios y nexus_miembros para saber quién es dueño. Cobrar junto o
--  separado no está decidido; Google Calendar es otra tarea.
--  Quién llama: la función de Nuvoor CRM (llave de servicio), nunca el navegador.
-- ============================================================

begin;

-- ---------- Quién agendó la cita ----------
alter table public.salud_citas add column if not exists agendada_por text not null default 'persona';
alter table public.salud_citas drop constraint if exists salud_citas_agendada_por_valida;
alter table public.salud_citas add constraint salud_citas_agendada_por_valida check (agendada_por in ('persona','ia'));
comment on column public.salud_citas.agendada_por is 'persona: alguien del consultorio. ia: la IA de Nuvoor CRM (sólo desde salud_crm_agenda).';

-- Desde la app nadie se hace pasar por la IA, y lo que agendó la IA no se cambia a «persona».
create or replace function public.salud_cita_quien_agenda()
returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if new.agendada_por = 'ia' and auth.uid() is not null then
      raise exception 'Sólo la IA de Nuvoor CRM marca una cita como suya.' using errcode = '42501';
    end if;
  elsif new.agendada_por is distinct from old.agendada_por then
    raise exception 'No se cambia quién agendó la cita.' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists salud_cita_quien_agenda on public.salud_citas;
create trigger salud_cita_quien_agenda before insert or update on public.salud_citas
  for each row execute function public.salud_cita_quien_agenda();

-- ---------- La liga ----------
create table if not exists public.salud_crm_ligas (
  cuenta_id     uuid        primary key references public.cuentas(id) on delete cascade,
  negocio_id    uuid        not null unique,          -- nexus_negocios.id (sin llave foránea: Nuvoor CRM se puede llevar aparte)
  encendida     boolean     not null default false,
  ligada_por    uuid        not null,
  ligada_en     timestamptz not null default now(),
  cambiada_por  uuid,
  cambiada_en   timestamptz,
  desligada_en  timestamptz
);
comment on table public.salud_crm_ligas is
  'Qué Nuvoor CRM puede agendar en qué consultorio. Apagada de inicio. Se cambia sólo con salud_crm_liga / salud_crm_desliga.';
alter table public.salud_crm_ligas enable row level security;
drop policy if exists salud_crm_ligas_ver on public.salud_crm_ligas;
create policy salud_crm_ligas_ver on public.salud_crm_ligas for select using (public.salud_ve_agenda(cuenta_id));
grant select on public.salud_crm_ligas to authenticated;

-- Bitácora de lo que hizo la IA (sin datos del paciente).
create table if not exists public.salud_crm_bitacora (
  id         bigint      generated always as identity primary key,
  cuenta_id  uuid        not null references public.cuentas(id) on delete cascade,
  negocio_id uuid        not null,
  accion     text        not null check (accion in ('ligar','encender','apagar','desligar','libres','agendar','ocupado','rechazo')),
  cita_id    uuid,
  usuario_id uuid,
  creado     timestamptz not null default now()
);
create index if not exists salud_crm_bitacora_idx on public.salud_crm_bitacora(cuenta_id, creado desc);
alter table public.salud_crm_bitacora enable row level security;
drop policy if exists salud_crm_bitacora_ver on public.salud_crm_bitacora;
create policy salud_crm_bitacora_ver on public.salud_crm_bitacora for select using (public.rol_en(cuenta_id) = 'admin');
grant select on public.salud_crm_bitacora to authenticated;

-- Los Nuvoor CRM de los que soy dueño (para elegir cuál ligar). Sólo nombre.
create or replace function public.salud_crm_mis_negocios()
returns table (id uuid, nombre text) language sql stable security definer set search_path = public as $$
  select n.id, n.nombre from public.nexus_negocios n
    join public.nexus_miembros m on m.negocio_id = n.id and m.usuario_id = auth.uid() and m.rol = 'dueno'
   order by n.nombre
$$;
revoke all on function public.salud_crm_mis_negocios() from public, anon;
grant execute on function public.salud_crm_mis_negocios() to authenticated;

-- Ligar (o encender y apagar): dueño del consultorio y dueño del Nuvoor CRM.
create or replace function public.salud_crm_liga(p_cuenta uuid, p_negocio uuid, p_encendida boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare l public.salud_crm_ligas%rowtype;
begin
  if coalesce(public.rol_en(p_cuenta), '') <> 'admin'
     or not exists (select 1 from public.cuentas c where c.id = p_cuenta and c.producto = 'salud') then
    raise exception 'Sólo el dueño del consultorio liga su Nuvoor CRM.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.nexus_miembros m where m.negocio_id = p_negocio and m.usuario_id = auth.uid() and m.rol = 'dueno') then
    raise exception 'Tienes que ser dueño de ese Nuvoor CRM.' using errcode = '42501';
  end if;
  if exists (select 1 from public.salud_crm_ligas x where x.negocio_id = p_negocio and x.cuenta_id <> p_cuenta and x.desligada_en is null) then
    raise exception 'Ese Nuvoor CRM ya está ligado a otro consultorio.' using errcode = '23505';
  end if;
  select * into l from public.salud_crm_ligas where cuenta_id = p_cuenta for update;
  if l.cuenta_id is null then
    insert into public.salud_crm_ligas(cuenta_id, negocio_id, encendida, ligada_por) values (p_cuenta, p_negocio, coalesce(p_encendida, false), auth.uid());
    insert into public.salud_crm_bitacora(cuenta_id, negocio_id, accion, usuario_id) values (p_cuenta, p_negocio, 'ligar', auth.uid());
  else
    update public.salud_crm_ligas set negocio_id = p_negocio, encendida = coalesce(p_encendida, false), cambiada_por = auth.uid(), cambiada_en = now(),
           desligada_en = null, ligada_por = case when l.desligada_en is not null or l.negocio_id <> p_negocio then auth.uid() else l.ligada_por end,
           ligada_en = case when l.desligada_en is not null or l.negocio_id <> p_negocio then now() else l.ligada_en end
     where cuenta_id = p_cuenta;
  end if;
  insert into public.salud_crm_bitacora(cuenta_id, negocio_id, accion, usuario_id)
    values (p_cuenta, p_negocio, case when coalesce(p_encendida, false) then 'encender' else 'apagar' end, auth.uid());
  return (select to_jsonb(x) from public.salud_crm_ligas x where x.cuenta_id = p_cuenta);
end $$;
revoke all on function public.salud_crm_liga(uuid, uuid, boolean) from public, anon;
grant execute on function public.salud_crm_liga(uuid, uuid, boolean) to authenticated;

-- Desligar: el dueño del consultorio o el dueño del Nuvoor CRM. Queda el registro.
create or replace function public.salud_crm_desliga(p_cuenta uuid)
returns void language plpgsql security definer set search_path = public as $$
declare l public.salud_crm_ligas%rowtype;
begin
  select * into l from public.salud_crm_ligas where cuenta_id = p_cuenta for update;
  if l.cuenta_id is null or l.desligada_en is not null then return; end if;
  if coalesce(public.rol_en(p_cuenta), '') <> 'admin'
     and not exists (select 1 from public.nexus_miembros m where m.negocio_id = l.negocio_id and m.usuario_id = auth.uid() and m.rol = 'dueno') then
    raise exception 'Sólo un dueño desliga.' using errcode = '42501';
  end if;
  update public.salud_crm_ligas set encendida = false, desligada_en = now(), cambiada_por = auth.uid(), cambiada_en = now() where cuenta_id = p_cuenta;
  insert into public.salud_crm_bitacora(cuenta_id, negocio_id, accion, usuario_id) values (p_cuenta, l.negocio_id, 'desligar', auth.uid());
end $$;
revoke all on function public.salud_crm_desliga(uuid) from public, anon;
grant execute on function public.salud_crm_desliga(uuid) to authenticated;

-- El consultorio ligado y encendido de un Nuvoor CRM (o nada).
create or replace function public.salud_crm_cuenta_de(p_negocio uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select l.cuenta_id from public.salud_crm_ligas l
    join public.cuentas c on c.id = l.cuenta_id and c.producto = 'salud'
   where l.negocio_id = p_negocio and l.encendida and l.desligada_en is null
$$;
revoke all on function public.salud_crm_cuenta_de(uuid) from public, anon, authenticated;

-- ---------- Lo que ve la IA: servicios en línea y horarios libres ----------
create or replace function public.salud_crm_servicios(p_negocio uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_cuenta uuid := public.salud_crm_cuenta_de(p_negocio);
begin
  if v_cuenta is null then return jsonb_build_object('ligado', false); end if;
  return jsonb_build_object('ligado', true, 'servicios', coalesce((
    select jsonb_agg(jsonb_build_object('id', s.id, 'nombre', s.nombre, 'minutos', s.minutos, 'precio', s.precio,
             'con', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nombre', p.nombre) order by p.nombre), '[]'::jsonb)
                       from public.salud_profesionales p
                      where p.cuenta_id = v_cuenta and p.activo and p.da_consultas and p.cargo = 'profesional'
                        and (s.area = '' or p.area = s.area))) order by s.orden, s.nombre)
      from public.salud_servicios s where s.cuenta_id = v_cuenta and s.activo and s.en_linea), '[]'::jsonb));
end $$;
revoke all on function public.salud_crm_servicios(uuid) from public, anon, authenticated;
grant execute on function public.salud_crm_servicios(uuid) to service_role;

create or replace function public.salud_crm_libres(p_negocio uuid, p_servicio uuid, p_dia date, p_profesional uuid default null)
returns table (profesional_id uuid, profesional text, inicia timestamptz, termina timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare v_cuenta uuid := public.salud_crm_cuenta_de(p_negocio); v_min int; v_area text; zona text := 'America/Mexico_City';
begin
  if v_cuenta is null then raise exception 'SIN_LIGA' using errcode = '42501'; end if;
  select s.minutos, s.area into v_min, v_area from public.salud_servicios s
   where s.id = p_servicio and s.cuenta_id = v_cuenta and s.activo and s.en_linea;
  if v_min is null then raise exception 'Ese servicio no se agenda en línea.' using errcode = '22023'; end if;
  if p_dia is null or p_dia < (now() at time zone zona)::date or p_dia > (now() at time zone zona)::date + 60 then
    raise exception 'Se agenda de hoy a 60 días.' using errcode = '22023';
  end if;
  return query
  with pros as (
    select p.id, p.nombre from public.salud_profesionales p
     where p.cuenta_id = v_cuenta and p.activo and p.da_consultas and p.cargo = 'profesional'
       and (v_area = '' or p.area = v_area) and (p_profesional is null or p.id = p_profesional)
  ), bloques as (
    select pr.id, pr.nombre, (p_dia + h.desde) at time zone zona as ini, (p_dia + h.hasta) at time zone zona as fin
      from pros pr join public.salud_horarios h on h.profesional_id = pr.id and h.cuenta_id = v_cuenta
     where h.dia = extract(dow from p_dia)::int
  ), candidatos as (
    select b.id, b.nombre, g as ini, g + make_interval(mins => v_min) as fin
      from bloques b, generate_series(b.ini, b.fin - make_interval(mins => v_min), interval '30 minutes') g
  )
  select c.id, c.nombre, c.ini, c.fin from candidatos c
   where c.ini > now() + interval '30 minutes'
     and not exists (select 1 from public.salud_citas x
                      where x.profesional_id = c.id and x.estado not in ('cancelada','falto')
                        and tstzrange(x.inicia, x.termina) && tstzrange(c.ini, c.fin))
   order by c.ini, c.nombre
   limit 40;
end $$;
revoke all on function public.salud_crm_libres(uuid, uuid, date, uuid) from public, anon, authenticated;
grant execute on function public.salud_crm_libres(uuid, uuid, date, uuid) to service_role;

-- ---------- La IA agenda ----------
-- Busca a la persona por su teléfono en el consultorio; si no está, la da de alta sólo con nombre y teléfono.
-- Devuelve la cita o el motivo: sin_liga, servicio, hora, ocupado o datos. Nunca devuelve nada del expediente.
create or replace function public.salud_crm_agenda(p_negocio uuid, p_servicio uuid, p_profesional uuid, p_inicia timestamptz,
                                                   p_nombre text, p_telefono text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_cuenta uuid := public.salud_crm_cuenta_de(p_negocio); s public.salud_servicios%rowtype; v_pac uuid; v_tel text; v_cita uuid; v_pro text;
begin
  if v_cuenta is null then return jsonb_build_object('ok', false, 'motivo', 'sin_liga'); end if;
  select * into s from public.salud_servicios x where x.id = p_servicio and x.cuenta_id = v_cuenta and x.activo and x.en_linea;
  if s.id is null then
    insert into public.salud_crm_bitacora(cuenta_id, negocio_id, accion) values (v_cuenta, p_negocio, 'rechazo');
    return jsonb_build_object('ok', false, 'motivo', 'servicio');
  end if;
  v_tel := regexp_replace(coalesce(p_telefono, ''), '\D', '', 'g');
  if char_length(btrim(coalesce(p_nombre, ''))) not between 2 and 120 or char_length(v_tel) not between 10 and 13 then
    return jsonb_build_object('ok', false, 'motivo', 'datos');
  end if;
  -- La hora tiene que ser una de las libres (dentro del horario y en el futuro).
  if not exists (select 1 from public.salud_crm_libres(p_negocio, p_servicio, (p_inicia at time zone 'America/Mexico_City')::date, p_profesional) l
                  where l.profesional_id = p_profesional and l.inicia = p_inicia) then
    insert into public.salud_crm_bitacora(cuenta_id, negocio_id, accion) values (v_cuenta, p_negocio, 'ocupado');
    return jsonb_build_object('ok', false, 'motivo', 'hora');
  end if;
  select p.id into v_pac from public.salud_pacientes p
   where p.cuenta_id = v_cuenta and right(regexp_replace(p.telefono, '\D', '', 'g'), 10) = right(v_tel, 10)
   order by p.creado limit 1;
  if v_pac is null then
    insert into public.salud_pacientes(cuenta_id, nombre, telefono) values (v_cuenta, btrim(p_nombre), v_tel) returning id into v_pac;
  end if;
  if s.area <> '' then
    insert into public.salud_paciente_areas(cuenta_id, paciente_id, area) values (v_cuenta, v_pac, s.area) on conflict do nothing;
  end if;
  begin
    insert into public.salud_citas(cuenta_id, paciente_id, profesional_id, servicio_id, inicia, termina, estado, origen, precio, nota, agendada_por)
    values (v_cuenta, v_pac, p_profesional, s.id, p_inicia, p_inicia + make_interval(mins => s.minutos), 'agendada', 'nexus', s.precio, '', 'ia')
    returning id into v_cita;
  exception when exclusion_violation or sqlstate '23P01' then
    insert into public.salud_crm_bitacora(cuenta_id, negocio_id, accion) values (v_cuenta, p_negocio, 'ocupado');
    return jsonb_build_object('ok', false, 'motivo', 'ocupado');
  end;
  insert into public.salud_crm_bitacora(cuenta_id, negocio_id, accion, cita_id) values (v_cuenta, p_negocio, 'agendar', v_cita);
  select p.nombre into v_pro from public.salud_profesionales p where p.id = p_profesional;
  return jsonb_build_object('ok', true, 'cita_id', v_cita, 'inicia', p_inicia, 'termina', p_inicia + make_interval(mins => s.minutos),
                            'servicio', s.nombre, 'con', v_pro, 'precio', s.precio);
end $$;
revoke all on function public.salud_crm_agenda(uuid, uuid, uuid, timestamptz, text, text) from public, anon, authenticated;
grant execute on function public.salud_crm_agenda(uuid, uuid, uuid, timestamptz, text, text) to service_role;

-- ---------- Señal para el Lab ----------
create or replace function public.nuvoor_health_crm_agenda_disponible()
returns boolean language sql immutable as $$ select true $$;
revoke all on function public.nuvoor_health_crm_agenda_disponible() from public, anon;
grant execute on function public.nuvoor_health_crm_agenda_disponible() to authenticated;

commit;
