-- ============================================================
--  73 · NUVOOR SALUD (fase 1: nutrición)
--  21 dic 2026. Correr después de 19 y 71. Es seguro repetirlo.
--  Si algún día vuelves a correr el 71, corre después otra vez el 73
--  (el 71 también reescribe crear_negocio y le quitaría «salud».)
--  No agregues aquí correos, nombres de pacientes ni llaves.
-- ============================================================
--  Pedido de Carlos (21 dic 2026): un Nuvoor para consultorios de salud y
--  bienestar. Empieza con nutriólogos.
--
--  Qué agrega:
--   1. El producto «salud» en las cuentas. Por ahora un negocio de Salud
--      sólo se crea con «Agregar un negocio» (crear_negocio) o desde el Lab;
--      el alta pública de Imprenta, Restaurant y Store no cambia.
--   2. Agenda: profesionales, servicios, horarios de trabajo y citas. Dos
--      citas del mismo profesional no se pueden encimar.
--   3. Pacientes: sólo datos de contacto y la fecha del consentimiento.
--   4. Expediente: notas, mediciones y planes de alimentación en una tabla
--      aparte. Sólo lo ven el dueño (admin) y los profesionales del negocio
--      que tengan usuario. Recepción (ventas) ve la agenda y los pacientes,
--      nunca el expediente.
--   5. Lo escrito en el expediente no se edita ni se borra (NOM-004): para
--      corregir se agrega una nota de corrección que apunta a la anterior.
--   6. Bitácora: cada vez que alguien abre un expediente queda anotado.
--
--  Lo que NO cambia: Imprenta, Restaurant, Store, planes, cobros y facturas.
-- ============================================================

begin;

-- ---------- 1. El producto «salud» ----------
alter table public.cuentas drop constraint if exists cuentas_producto_valido;
alter table public.cuentas add constraint cuentas_producto_valido
  check (producto in ('taller', 'restaurant', 'tiendita', 'salud'));

-- La misma función del SQL 71; sólo se agrega 'salud' a la lista.
create or replace function public.crear_negocio(nombre text, producto text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare nueva uuid; prod text;
begin
  if auth.uid() is null then raise exception 'SIN_SESION'; end if;
  if not exists (select 1 from public.membresias m where m.usuario_id = auth.uid())
     and exists (select 1 from auth.users u
                  where u.id = auth.uid()
                    and coalesce(u.raw_app_meta_data->>'provider', 'email') <> 'email') then
    raise exception 'Primero termina tu alta: acepta el aviso de privacidad y escribe los datos de tu negocio.'
      using errcode = '42501';
  end if;
  prod := lower(trim(coalesce(producto, '')));
  if prod not in ('taller','restaurant','tiendita','salud') then
    raise exception 'PRODUCTO_NO_VALIDO';
  end if;

  insert into public.cuentas (nombre, producto, plan, estado, vence)
    values (
      coalesce(nullif(trim(nombre),''), 'Mi negocio'),
      prod,
      'prueba',
      'activa',
      now() + interval '15 days'
    )
    returning id into nueva;
  insert into public.membresias (usuario_id, cuenta_id, rol)
    values (auth.uid(), nueva, 'admin');
  return nueva;
end $$;
revoke all on function public.crear_negocio(text,text) from public;
revoke execute on function public.crear_negocio(text,text) from anon;
grant execute on function public.crear_negocio(text,text) to authenticated;

-- ---------- 2. Agenda ----------
create table if not exists public.salud_profesionales (
  id           uuid        primary key default gen_random_uuid(),
  cuenta_id    uuid        not null references public.cuentas(id) on delete cascade,
  nombre       text        not null check (char_length(btrim(nombre)) between 2 and 80),
  especialidad text        not null default '' check (char_length(especialidad) <= 80),
  color        text        not null default '#4458A4' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  usuario_id   uuid                 references auth.users(id) on delete set null,
  activo       boolean     not null default true,
  creado       timestamptz not null default now(),
  unique (id, cuenta_id)
);
create index if not exists salud_profesionales_cuenta_idx on public.salud_profesionales(cuenta_id);

create table if not exists public.salud_servicios (
  id         uuid          primary key default gen_random_uuid(),
  cuenta_id  uuid          not null references public.cuentas(id) on delete cascade,
  nombre     text          not null check (char_length(btrim(nombre)) between 2 and 80),
  minutos    int           not null check (minutos between 5 and 480),
  precio     numeric(10,2) not null default 0 check (precio >= 0),
  iva_tasa   numeric(4,2)  not null default 0.16 check (iva_tasa in (0, 0.16)),
  en_linea   boolean       not null default false,
  activo     boolean       not null default true,
  orden      int           not null default 0,
  creado     timestamptz   not null default now(),
  unique (id, cuenta_id)
);
create index if not exists salud_servicios_cuenta_idx on public.salud_servicios(cuenta_id);

-- dia: 0 domingo … 6 sábado. Horas en la hora de Ciudad de México.
create table if not exists public.salud_horarios (
  id              uuid     primary key default gen_random_uuid(),
  cuenta_id       uuid     not null references public.cuentas(id) on delete cascade,
  profesional_id  uuid     not null,
  dia             smallint not null check (dia between 0 and 6),
  desde           time     not null,
  hasta           time     not null,
  check (desde < hasta),
  foreign key (profesional_id, cuenta_id) references public.salud_profesionales(id, cuenta_id) on delete cascade
);
create index if not exists salud_horarios_prof_idx on public.salud_horarios(profesional_id, dia);

-- ---------- 3. Pacientes (sin datos de salud) ----------
create table if not exists public.salud_pacientes (
  id                      uuid        primary key default gen_random_uuid(),
  cuenta_id               uuid        not null references public.cuentas(id) on delete cascade,
  nombre                  text        not null check (char_length(btrim(nombre)) between 2 and 120),
  telefono                text        not null default '' check (char_length(telefono) <= 30),
  correo                  text        not null default '' check (char_length(correo) <= 160),
  nacimiento              date,
  consentimiento_en       timestamptz,
  consentimiento_version  text        not null default '' check (char_length(consentimiento_version) <= 40),
  consentimiento_medio    text        not null default '' check (consentimiento_medio in ('', 'papel', 'firma_electronica', 'whatsapp')),
  creado                  timestamptz not null default now(),
  creado_por              uuid                 default auth.uid(),
  unique (id, cuenta_id)
);
create index if not exists salud_pacientes_cuenta_idx on public.salud_pacientes(cuenta_id, nombre);
comment on table public.salud_pacientes is
  'Contacto del paciente. Aquí NO van diagnósticos, medidas ni notas: eso vive en salud_notas.';

-- ---------- Citas ----------
create table if not exists public.salud_citas (
  id              uuid          primary key default gen_random_uuid(),
  cuenta_id       uuid          not null references public.cuentas(id) on delete cascade,
  paciente_id     uuid          not null,
  profesional_id  uuid          not null,
  servicio_id     uuid          not null,
  inicia          timestamptz   not null,
  termina         timestamptz   not null,
  estado          text          not null default 'agendada'
                  check (estado in ('agendada','confirmada','llego','atendida','cancelada','falto')),
  origen          text          not null default 'nuvoor' check (origen in ('nuvoor','nexus','reserva')),
  precio          numeric(10,2) not null default 0 check (precio >= 0),
  nota            text          not null default '' check (char_length(nota) <= 280),
  creado          timestamptz   not null default now(),
  creado_por      uuid                   default auth.uid(),
  check (termina > inicia and termina - inicia <= interval '8 hours'),
  foreign key (paciente_id, cuenta_id)    references public.salud_pacientes(id, cuenta_id) on delete cascade,
  foreign key (profesional_id, cuenta_id) references public.salud_profesionales(id, cuenta_id),
  foreign key (servicio_id, cuenta_id)    references public.salud_servicios(id, cuenta_id)
);
create index if not exists salud_citas_agenda_idx on public.salud_citas(cuenta_id, inicia);
create index if not exists salud_citas_prof_idx on public.salud_citas(profesional_id, inicia);
comment on column public.salud_citas.nota is
  'Nota de agenda que ve recepción (por ejemplo: trae estudios). Nada clínico.';

-- Dos citas vivas del mismo profesional no se enciman.
create or replace function public.salud_cita_sin_choque()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.estado in ('cancelada','falto') then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended(new.profesional_id::text, 73));
  if exists (select 1 from public.salud_citas c
              where c.profesional_id = new.profesional_id
                and c.id <> new.id
                and c.estado not in ('cancelada','falto')
                and tstzrange(c.inicia, c.termina) && tstzrange(new.inicia, new.termina)) then
    raise exception 'Ese horario ya está ocupado para ese profesional.' using errcode = '23P01';
  end if;
  return new;
end $$;
drop trigger if exists salud_cita_sin_choque on public.salud_citas;
create trigger salud_cita_sin_choque
  before insert or update of inicia, termina, profesional_id, estado on public.salud_citas
  for each row execute function public.salud_cita_sin_choque();

-- ---------- 4. Expediente ----------
create table if not exists public.salud_notas (
  id              uuid        primary key default gen_random_uuid(),
  cuenta_id       uuid        not null references public.cuentas(id) on delete cascade,
  paciente_id     uuid        not null,
  tipo            text        not null check (tipo in ('nota','medicion','plan','correccion')),
  cuerpo          jsonb       not null check (jsonb_typeof(cuerpo) = 'object' and pg_column_size(cuerpo) <= 20000),
  cita_id         uuid                 references public.salud_citas(id) on delete set null,
  corrige_a       uuid                 references public.salud_notas(id),
  autor           uuid        not null default auth.uid(),
  autor_nombre    text        not null default '' check (char_length(autor_nombre) <= 120),
  creado          timestamptz not null default now(),
  check ((tipo = 'correccion') = (corrige_a is not null)),
  foreign key (paciente_id, cuenta_id) references public.salud_pacientes(id, cuenta_id) on delete cascade
);
create index if not exists salud_notas_paciente_idx on public.salud_notas(paciente_id, creado);
comment on table public.salud_notas is
  'Expediente: notas de evolución, mediciones y planes. Datos sensibles. No se editan ni se borran desde la app.';

-- ---------- 6. Bitácora de acceso ----------
create table if not exists public.salud_accesos (
  id          bigint      generated always as identity primary key,
  cuenta_id   uuid        not null references public.cuentas(id) on delete cascade,
  paciente_id uuid        not null,
  usuario_id  uuid        not null,
  accion      text        not null check (accion in ('abrir','escribir')),
  creado      timestamptz not null default now()
);
create index if not exists salud_accesos_paciente_idx on public.salud_accesos(paciente_id, creado desc);

-- ---------- Quién ve el expediente ----------
create or replace function public.salud_es_profesional(p_cuenta uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.salud_profesionales p
                  where p.cuenta_id = p_cuenta and p.usuario_id = auth.uid() and p.activo)
$$;
-- Las tres regresan true o false, nunca null: un null en «if not …» dejaría pasar.
create or replace function public.salud_ve_expediente(p_cuenta uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.rol_en(p_cuenta) = 'admin', false) or public.salud_es_profesional(p_cuenta)
$$;
-- Agenda y pacientes: dueño, recepción (ventas) y profesionales del negocio.
create or replace function public.salud_ve_agenda(p_cuenta uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.rol_en(p_cuenta) in ('admin','ventas'), false) or public.salud_es_profesional(p_cuenta)
$$;
revoke all on function public.salud_es_profesional(uuid) from public, anon;
revoke all on function public.salud_ve_expediente(uuid) from public, anon;
revoke all on function public.salud_ve_agenda(uuid) from public, anon;
grant execute on function public.salud_es_profesional(uuid) to authenticated;
grant execute on function public.salud_ve_expediente(uuid) to authenticated;
grant execute on function public.salud_ve_agenda(uuid) to authenticated;

-- ---------- Permisos por tabla ----------
alter table public.salud_profesionales enable row level security;
alter table public.salud_servicios     enable row level security;
alter table public.salud_horarios      enable row level security;
alter table public.salud_pacientes     enable row level security;
alter table public.salud_citas         enable row level security;
alter table public.salud_notas         enable row level security;
alter table public.salud_accesos       enable row level security;

revoke all on public.salud_profesionales, public.salud_servicios, public.salud_horarios,
              public.salud_pacientes, public.salud_citas, public.salud_notas, public.salud_accesos
  from public, anon;
grant select, insert, update, delete on public.salud_profesionales, public.salud_servicios,
  public.salud_horarios, public.salud_pacientes, public.salud_citas to authenticated;
-- Expediente: sólo leer y agregar. Bitácora: sólo leer (se escribe con salud_expediente).
grant select, insert on public.salud_notas to authenticated;
revoke update, delete, truncate on public.salud_notas from authenticated;
grant select on public.salud_accesos to authenticated;

-- Catálogos (profesionales, servicios, horarios): ver con la agenda, cambiar sólo el dueño.
do $$
declare t text;
begin
  foreach t in array array['salud_profesionales','salud_servicios','salud_horarios'] loop
    execute format('drop policy if exists %1$s_ver on public.%1$s', t);
    execute format('drop policy if exists %1$s_cambiar on public.%1$s', t);
    execute format('create policy %1$s_ver on public.%1$s for select using (public.salud_ve_agenda(cuenta_id))', t);
    execute format($p$create policy %1$s_cambiar on public.%1$s for all
                    using (public.rol_en(cuenta_id) = 'admin')
                    with check (public.rol_en(cuenta_id) = 'admin'
                                and exists (select 1 from public.cuentas c where c.id = cuenta_id and c.producto = 'salud'))$p$, t);
  end loop;
end $$;

-- Pacientes y citas: dueño, recepción y profesionales; borrar sólo el dueño.
do $$
declare t text;
begin
  foreach t in array array['salud_pacientes','salud_citas'] loop
    execute format('drop policy if exists %1$s_ver on public.%1$s', t);
    execute format('drop policy if exists %1$s_crear on public.%1$s', t);
    execute format('drop policy if exists %1$s_editar on public.%1$s', t);
    execute format('drop policy if exists %1$s_borrar on public.%1$s', t);
    execute format('create policy %1$s_ver on public.%1$s for select using (public.salud_ve_agenda(cuenta_id))', t);
    execute format($p$create policy %1$s_crear on public.%1$s for insert
                    with check (public.salud_ve_agenda(cuenta_id)
                                and exists (select 1 from public.cuentas c where c.id = cuenta_id and c.producto = 'salud'))$p$, t);
    execute format('create policy %1$s_editar on public.%1$s for update using (public.salud_ve_agenda(cuenta_id)) with check (public.salud_ve_agenda(cuenta_id))', t);
    execute format($p$create policy %1$s_borrar on public.%1$s for delete using (public.rol_en(cuenta_id) = 'admin')$p$, t);
  end loop;
end $$;

-- Las columnas de la cita que no cambian nunca.
create or replace function public.salud_cita_fija()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.cuenta_id is distinct from old.cuenta_id or new.paciente_id is distinct from old.paciente_id
     or new.creado is distinct from old.creado or new.creado_por is distinct from old.creado_por then
    raise exception 'Esa parte de la cita no se cambia.' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists salud_cita_fija on public.salud_citas;
create trigger salud_cita_fija before update on public.salud_citas
  for each row execute function public.salud_cita_fija();

-- Expediente: sólo quien lo puede ver, y firmando con su propio usuario.
drop policy if exists salud_notas_ver on public.salud_notas;
drop policy if exists salud_notas_crear on public.salud_notas;
create policy salud_notas_ver on public.salud_notas
  for select using (public.salud_ve_expediente(cuenta_id));
create policy salud_notas_crear on public.salud_notas
  for insert with check (public.salud_ve_expediente(cuenta_id) and autor = auth.uid());

-- Una corrección apunta a una nota del mismo paciente.
create or replace function public.salud_nota_valida()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.creado := now();
  new.autor := auth.uid();
  if new.corrige_a is not null and not exists (
       select 1 from public.salud_notas n where n.id = new.corrige_a and n.paciente_id = new.paciente_id) then
    raise exception 'La corrección debe apuntar a una nota del mismo paciente.' using errcode = '22023';
  end if;
  insert into public.salud_accesos (cuenta_id, paciente_id, usuario_id, accion)
    values (new.cuenta_id, new.paciente_id, auth.uid(), 'escribir');
  return new;
end $$;
drop trigger if exists salud_nota_valida on public.salud_notas;
create trigger salud_nota_valida before insert on public.salud_notas
  for each row execute function public.salud_nota_valida();

drop policy if exists salud_accesos_ver on public.salud_accesos;
create policy salud_accesos_ver on public.salud_accesos
  for select using (public.salud_ve_expediente(cuenta_id));

-- ---------- Abrir un expediente (queda en la bitácora) ----------
create or replace function public.salud_expediente(p_paciente uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_cuenta uuid; v_notas jsonb; v_accesos jsonb;
begin
  select cuenta_id into v_cuenta from public.salud_pacientes where id = p_paciente;
  if v_cuenta is null or not public.salud_ve_expediente(v_cuenta) then
    raise exception 'Este expediente sólo lo ven el dueño y los profesionales del consultorio.' using errcode = '42501';
  end if;
  insert into public.salud_accesos (cuenta_id, paciente_id, usuario_id, accion)
    values (v_cuenta, p_paciente, auth.uid(), 'abrir');
  select coalesce(jsonb_agg(to_jsonb(n) order by n.creado), '[]'::jsonb) into v_notas
    from public.salud_notas n where n.paciente_id = p_paciente;
  select coalesce(jsonb_agg(jsonb_build_object('accion', a.accion, 'creado', a.creado,
           'quien', coalesce((select p.nombre from public.perfiles p where p.id = a.usuario_id), 'Usuario'))
           order by a.creado desc), '[]'::jsonb) into v_accesos
    from (select * from public.salud_accesos where paciente_id = p_paciente order by creado desc limit 10) a;
  return jsonb_build_object('notas', v_notas, 'accesos', v_accesos);
end $$;
revoke all on function public.salud_expediente(uuid) from public, anon;
grant execute on function public.salud_expediente(uuid) to authenticated;

-- ---------- Horarios libres de un día (también los usará Nexus) ----------
create or replace function public.salud_horarios_libres(
  p_cuenta uuid, p_profesional uuid, p_servicio uuid, p_dia date, p_paso int default 20)
returns table (inicia timestamptz, termina timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare v_min int; zona text := 'America/Mexico_City';
begin
  if not public.salud_ve_agenda(p_cuenta) then
    raise exception 'No tienes acceso a esta agenda.' using errcode = '42501';
  end if;
  select s.minutos into v_min from public.salud_servicios s
   where s.id = p_servicio and s.cuenta_id = p_cuenta and s.activo;
  if v_min is null then raise exception 'Ese servicio no existe.' using errcode = '22023'; end if;
  if p_paso is null or p_paso not between 5 and 120 then p_paso := 20; end if;

  return query
  with bloques as (
    select (p_dia + h.desde) at time zone zona as ini, (p_dia + h.hasta) at time zone zona as fin
      from public.salud_horarios h
      join public.salud_profesionales p on p.id = h.profesional_id and p.activo
     where h.profesional_id = p_profesional and h.cuenta_id = p_cuenta
       and h.dia = extract(dow from p_dia)::int
  ), candidatos as (
    select g as ini, g + make_interval(mins => v_min) as fin
      from bloques b,
           generate_series(b.ini, b.fin - make_interval(mins => v_min), make_interval(mins => p_paso)) g
  )
  select c.ini, c.fin from candidatos c
   where c.ini > now()
     and not exists (select 1 from public.salud_citas x
                      where x.profesional_id = p_profesional
                        and x.estado not in ('cancelada','falto')
                        and tstzrange(x.inicia, x.termina) && tstzrange(c.ini, c.fin))
   order by c.ini;
end $$;
revoke all on function public.salud_horarios_libres(uuid, uuid, uuid, date, int) from public, anon;
grant execute on function public.salud_horarios_libres(uuid, uuid, uuid, date, int) to authenticated;

-- ---------- Señal para el Lab ----------
create or replace function public.nuvoor_salud_disponible()
returns boolean language sql immutable as $$ select true $$;
revoke all on function public.nuvoor_salud_disponible() from public, anon;
grant execute on function public.nuvoor_salud_disponible() to authenticated;

notify pgrst, 'reload schema';
commit;

-- ---------- Comprobación (léela en el editor SQL) ----------
select '73 · Nuvoor Salud' as migracion,
       public.nuvoor_salud_disponible() as listo,
       (select count(*) from public.cuentas where producto = 'salud') as negocios_de_salud;
